// Three duels followed by an isolated collapse. Benchmark owns the clock.
// Feed the normal player, camera, Powers and Arcana updates between drive()
// and observe(). No shortcuts to damage, cooldowns or combat states.
import { wrapAngle } from '../core/math.js';
import { DELAY, RIPOSTE } from './arcana.js';
import { BOSSES } from './encounters.js';

// Spell, press time, release time and pad area. Each hold leaves enough
// margin for 100 ms simulation steps and a normal pad release.
const casts = [
  [['sun', .5, 2.36, .86], ['lance', 4.34, 5.82, .52]],
  [['wave', .45, .67, .89], ['bolt', 1.67, 3.12, .79], ['shear', 5, 5.24, .62]],
  [['lance', .5, 1.7, .55], ['sun', 2.14, 4, .95]],
  [['keep', .54, .76, .5], ['shear', 1.62, 1.84, .7]],
];
const titles = ['Sunfall and Lance', 'Firebreak, Skystrike and Sever', 'Lance and Sunfall'];
const names = { sun:'Sunfall', lance:'Lance', wave:'Firebreak', bolt:'Skystrike', shear:'Sever' };

export class CombatRoute {
  constructor(place='prairie') {
    this.place=place;
    // Window-local coordinates, including when the previous flight
    // travelled far enough to move the streaming window.
    this.script=BOSSES[place].map((boss,i)=>({
      name:boss.name+' · '+titles[i], dur:i===0?7:6.5,
      ...(i===0?{at:[1536,1536],yaw:.785}:{}),
    }));
    this.script.push({name:'Destruction · Keep and Sever',dur:7});
    this.tower={raised:0,cut:false,groups:0,bonded:0,impact:false,active:0,rubble:0,settled:0};
    this.rows=BOSSES[place].map(b=>({
      name:b.name,started:false,damage:0,attack:'',parried:false,guarded:false,
      impact:false,peak:0,solar:false,bolt:false,counter:false,
      casts:{sun:0,lance:0,bolt:0,wave:0,shear:0},
    }));
    this.index=-1;
  }

  drive(bench,dt,input,p,c,map,magic) {
    if(!magic)return;
    const i=bench.segIndex,t=bench.elapsed-bench.segStart;
    const en=magic.encounters,row=this.rows[i],pad=input.cast;
    if(i!==this.index){
      this.index=i;this.next=0;this.down=false;
      if(row)row.started=en.start(this.place,i,p,map);
      else en.reset();
    }
    // Follow the actual spawn, including shoreline offsets and a beast
    // charging past the camera. Keep using the normal thumb sensitivity.
    if(!row){
      // Aiming above the horizon raises the Keep at the spell's normal
      // short range. Then aim through the standing wall.
      const tower=magic.keep,k=(1-Math.exp(-11*dt))/c.sens;
      let yaw=.785,pitch=-.32;
      if(tower.bound){
        const dx=tower.x-p.x,dz=tower.z-p.z;
        yaw=Math.atan2(dx,-dz);
        // Rise above the tall grass after the cut so the landing and
        // rolling stones remain visible all the way to rest.
        input.flyPressed=this.tower.cut && !p.flying;
        input.jumpHeld=this.tower.cut && t<3.1;
        const follow=Math.max(0,Math.min(1,(t-2.35)/1.6));
        pitch=Math.atan2(p.y+1.72-tower.y-4.14+3.5*follow,Math.hypot(dx,dz));
      }
      input.lookDX=wrapAngle(yaw-c.yaw)*k;
      input.lookDY=(pitch-c.pitch)*k;
    }else if(en.active){
      const b=en.boss,dx=b.x-p.x,dz=b.z-p.z;
      const pitch=Math.atan2(p.y+1.72-b.y-b.height*.48,Math.max(3,Math.hypot(dx,dz)));
      const k=(1-Math.exp(-10*dt))/c.sens;
      input.lookDX=wrapAngle(Math.atan2(dx,-dz)-c.yaw)*k;
      input.lookDY=(pitch-c.pitch)*k;
      if(en.warning.active&&en.warning.progress>=.7&&!row.guarded){
        magic.quick=true;
      }
    }
    const cue=casts[i][this.next];
    pad.pressed=pad.released=false;
    if(cue){
      input.spell=cue[0];input.area=cue[3];
      if(!this.down&&t>=cue[1]){
        pad.pressed=true;this.down=true;this.press=t;
      }else if(this.down&&t>=cue[2]){
        pad.released=true;this.down=false;this.next++;
      }
    }
    pad.down=this.down;
    pad.heldMs=(this.down||pad.released)?(t-this.press)*1000:0;
  }

  observe(magic) {
    if(!magic||this.index<0)return;
    const row=this.rows[this.index],en=magic.encounters;
    if(!row){
      const k=magic.keep,r=this.tower;
      if(magic.cool.keep===DELAY.keep)r.raised=k.bound;
      if(!r.raised)return;
      if(magic.cool.shear===DELAY.shear&&k.bound>0&&k.bound<r.raised)r.cut=true;
      let bonded=0,groups=0;
      for(let i=0;i<k.sections.length;i++){
        if(k.sections[i].n)groups++;
        bonded+=k.sections[i].n;
      }
      r.groups=Math.max(r.groups,groups);r.bonded=Math.max(r.bonded,bonded);
      r.active=Math.max(r.active,k.moving);
      if(k.impact>0)r.impact=true;
      if(r.impact){
        r.rubble=Math.max(r.rubble,k.n-k.bound-bonded);
        r.settled=Math.max(r.settled,k.n-k.bound-k.moving);
      }
      return;
    }
    if(!row.started)return;
    // Measure accepted casts, projectile arrival and enemy contact, not
    // the cues issued by the driver. A missed release remains detectable.
    const key=magic.key;
    if(names[key]&&magic.cool[key]===DELAY[key])row.casts[key]++;
    if(magic.cool.guard===DELAY.guard)row.guarded=true;
    if(en.boss){
      row.damage=Math.max(row.damage,en.boss.maxHp-en.boss.hp);
      // A second warning may be starting at the end of a segment. Only
      // name the attack whose impact was actually observed.
      if(en.impact)row.attack=en.boss.attack;
    }
    if(en.impact)row.impact=true;
    if(en.parry)row.parried=true;
    if(magic.burst.life>0&&magic.burst.power>=.98){
      if(magic.burst.sky)row.bolt=true;
      else row.solar=true;
    }
    row.peak=Math.max(row.peak,magic.count);
    if(row.parried&&!row.counter){
      for(let j=0;j<magic.count;j++)if(magic.effects[j].type===RIPOSTE)row.counter=true;
    }
  }

  issues() {
    const errors=[];
    for(const [i,r] of this.rows.entries()){
      if(!r.started){errors.push(r.name+' did not spawn');continue;}
      const misses=[];
      for(const [key] of casts[i]){
        if(!r.casts[key])misses.push(names[key]+' cast');
        else if(key==='lance'&&r.casts.lance<3)misses.push('Lance volley');
        else if(key==='sun'&&!r.solar)misses.push('charged Sunfall impact');
        else if(key==='bolt'&&!r.bolt)misses.push('charged Skystrike impact');
      }
      if(!r.guarded)misses.push('guard');
      if(!r.impact)misses.push('boss attack');
      if(!r.damage)misses.push('damage to boss');
      if(r.parried&&!r.counter)misses.push('counter effect');
      if(misses.length)errors.push(r.name+' · missing '+misses.join(', '));
    }
    const r=this.tower;
    if(!r.raised)errors.push('Keep did not rise');
    else if(!r.cut||!r.bonded)errors.push('Sever did not separate a bonded tower section');
    else if(!r.impact||!r.rubble||!r.active)errors.push('Falling section did not produce an impact and rubble');
    return errors;
  }

  report() {
    const lines=this.rows.map((r,i)=>{
      if(!r.started)return r.name+' · no encounter recorded';
      const spells=casts[i].map(([key])=>names[key]+' ×'+r.casts[key]).join(', ');
      const defense=r.parried?'parried':r.guarded?'guard raised':'unguarded';
      return r.name+' · '+spells+' · '+Math.round(r.damage)+' damage · '+
        (r.attack||'no attack')+' '+defense+' · peak '+r.peak+' spell effects';
    });
    const r=this.tower;
    lines.push('Keep · '+r.raised+' stones · Sever '+(r.cut?'connected':'missed')+
      ' · peak bonded sections '+r.groups+' / '+r.bonded+' stones · '+r.active+' peak moving blocks'+
      ' · impact '+(r.impact?'yes':'no')+' · '+r.rubble+' loose, '+r.settled+' settled');
    return lines;
  }
}
