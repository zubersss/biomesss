import { FX_RING, FX_SPARKS } from './sword.js';
import { Keep } from './keep.js';
import { SunLight } from './light.js';
import { wildPhysics } from '../core/mobile.js';

const TAU=2*Math.PI;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const DELAY = {guard:3.8,door:.28,loop:.75,keep:1.5,shear:1.3,sun:2.4,bolt:1.9,lance:.39,wave:2.1};
export const SIGIL=0, SHIELD=1, STAR=2, RUPTURE=3, FLARE=4;
export const WALL=5, BOLT=6, BEAM=7, SLASH=8, RIPOSTE=9, DOME=10, EMBERS=11, PRISM=12;
export const FORK=13, SPRAY=14;
export const DUST=15;
export const WARM=0, BLUE=1, CRIMSON=2;
const gesture={guard:3,door:9,loop:9,keep:7,shear:4,sun:11,bolt:5,lance:8,wave:1};
// Held casts share this neutral input with Powers. Existing fields, time,
// particles and sword events keep advancing without a second pad press.
const idle={sel:0,area:.35,cast:{pressed:false,down:false,released:false,heldMs:0,mag:0,dx:0,dy:0,peak:0,cancelled:false}};
export const ordinaryInput=input=>input.spell?idle:input;

export class Arcana {
  constructor(encounters,sound) {
    this.encounters=encounters; this.sound=sound;
    this.keep=new Keep();
    this.radiance=new SunLight();
    this.cool={}; this.effects=Array.from({length:36},()=>({}));
    // Timed strokes have fixed world endpoints. Always submit active cast
    // markers and enemy tells before spending spare slots on afterimages.
    this.trails=Array.from({length:24},()=>({}));
    this.clouds=Array.from({length:3},()=>({life:0}));
    this.dustAir=new Float32Array(2);
    this.loop={}; this.sun={}; this.aim={}; this.wave={}; this.burst={};
    this.relay={};this.flash={};
    this.reset();
  }
  reset() {
    this.keep.reset();this.encounters.reset();
    for(const d of this.clouds)d.life=0;
    this.radiance.reset();this.radiance.fresh=true;
    for(const k in DELAY)this.cool[k]=0;
    this.key=''; this.held=''; this.charge=0; this.count=0;
    this.streak=0;this.trailCount=0;
    this.loop.life=this.sun.life=this.wave.life=this.burst.life=this.time=0;
    this.relay.hops=this.flash.life=0;this.relay.enemy=null;
    this.message='';this.feedback=0;this.warped=false;this.tap=-1;this.quick=false;
  }
  shift(dx,dz) {
    this.encounters.shift(dx,dz);this.keep.shift(dx,dz);
    for(const d of this.clouds)if(d.life>0){d.x-=dx;d.z-=dz;}
    this.radiance.shift(dx,dz);
    for(const q of [this.loop,this.sun,this.wave,this.burst])if(q.life>0){q.x-=dx;q.z-=dz;}
    if(this.relay.hops){this.relay.x-=dx;this.relay.z-=dz;}
    if(this.flash.life>0){this.flash.x-=dx;this.flash.z-=dz;}
    if(this.sun.life>0){this.sun.ax-=dx;this.sun.az-=dz;}
    for(let i=0;i<this.trailCount;i++){
      this.trails[i].x-=dx;this.trails[i].z-=dz;
    }
  }
  _show(type,x,y,z,r,tint,alpha=1,flat=true,phase=0,dx=0,dy=0,dz=0) {
    if(this.count===this.effects.length)return;
    const o=this.effects[this.count++];
    o.type=type;o.x=x;o.y=y;o.z=z;o.r=r;o.tint=tint;o.alpha=alpha;o.flat=flat;
    o.phase=phase;o.dx=dx;o.dy=dy;o.dz=dz;
  }
  _stroke(type,seconds,x,y,z,r,tint,dx=0,dy=0,dz=0,delay=0,alpha=1) {
    if(this.trailCount===this.trails.length)return;
    const o=this.trails[this.trailCount++];
    o.type=type;o.x=x;o.y=y;o.z=z;o.r=r;o.tint=tint;o.alpha=alpha;
    o.seconds=seconds;o.age=-delay;o.dx=dx;o.dy=dy;o.dz=dz;
  }
  _traces(dt) {
    for(let i=this.trailCount-1;i>=0;i--){
      const o=this.trails[i];
      if(o.age>=0){
        const u=o.age/o.seconds;
        this._show(o.type,o.x,o.y,o.z,o.r,o.tint,o.alpha*Math.min(1,(1-u)*3),false,u,o.dx,o.dy,o.dz);
      }
      if((o.age+=dt)>=o.seconds){
        this.trails[i]=this.trails[--this.trailCount];
        this.trails[this.trailCount]=o;
      }
    }
  }
  // Three small, advected volumes. Depth-tested lobes are drawn in the
  // existing spell batch, after the player's aiming and combat cues.
  dust(m,x,y,z,r,force){
    if(r<1.9||force<.12)return;
    let d=this.clouds[0];
    for(const c of this.clouds)if(c.life<d.life)d=c;
    if(d.life>.8&&force<d.power*.7)return;
    const id=m.meta?.id;
    d.x=x;d.y=y+.16;d.z=z;d.r=Math.min(9,r);d.power=force;
    d.age=0;d.life=1.1+1.1*force;d.material=id==='snow'?2:id==='desert'?1:id==='jungle'?3:0;
    d.vx=0;d.vz=0;
  }
  _dust(dt,pw,m,cam){
    for(const d of this.clouds){
      if(d.life<=0)continue;
      const t=dt*clamp(pw.timeAt(d.x,d.z).scale,0,3);
      d.age+=t;d.life-=t;
      if(d.life<=0)continue;
      const wind=pw.windAt(d.x,d.z,this.dustAir)||this.dustAir;
      const k=Math.min(1,t*3);
      d.vx+=(clamp(wind[0],-24,24)*.6-d.vx)*k;
      d.vz+=(clamp(wind[1],-24,24)*.6-d.vz)*k;
      d.x+=d.vx*t;d.z+=d.vz*t;
      const phase=d.age/(d.age+d.life);
      d.y=Math.max(m.solidAt(d.x,d.z)+.14,d.y+(1.-2.35*phase)*t);
      const dist=Math.hypot(cam.x-d.x,cam.y-d.y,cam.z-d.z);
      const fade=clamp((dist/d.r-.34)*1.45,0,1)*clamp((130-dist)/25,0,1);
      if(fade>0)this._show(DUST,d.x,d.y,d.z,d.r,d.material,fade*(.48+.49*d.power),false,phase);
    }
  }
  _say(msg){ this.message=msg;this.feedback=1.45; }
  _sound(key,q=1) {this.sound?.spell(key,q,0);}
  _flash(x,y,z,r,power) {
    const f=this.flash;
    f.x=x;f.y=y;f.z=z;f.r=r;f.power=power;f.life=.38;
  }
  // A short return stroke can jump through wet ground or iron to the
  // guardian. Reacquire at discharge so it can dodge. Never hit a second
  // encounter, revisit an endpoint or duplicate the primary thunder hit.
  _relay(dt,pw,m) {
    const q=this.relay;
    if(!q.hops||(q.wait-=dt)>0)return;
    q.hops--;
    const en=this.encounters,b=en.boss,x=q.x,y=q.y,z=q.z;
    const wet=pw.waterAt(x,z)>.3;
    const reach=12+10*q.power+(wet?8:0);
    let tx,ty,tz,conductor='';
    if(en.active&&b===q.enemy&&b.hp>0&&Math.hypot(x-b.x,z-b.z,y-b.y-b.height*.45)<reach+b.radius){
      tx=b.x;ty=b.y+b.height*.45;tz=b.z;conductor='enemy';
    }else if(q.hops){
      // A single intermediate conductor, chosen for progress toward the
      // target. Both the tower scan and water probes run once per cast.
      let best=Infinity;
      const target=b&&b===q.enemy?b:null;
      for(let i=0;i<this.keep.n;i++){
        const stone=this.keep.blocks[i];
        if(stone.tint>=0||stone.state!==0)continue;
        const d=Math.hypot(x-stone.x,y-stone.y,z-stone.z);
        if(d<=q.r+1||d>reach)continue;
        const score=target?Math.hypot(stone.x-target.x,stone.z-target.z):d;
        if(score<best){best=score;tx=stone.x;ty=stone.y;tz=stone.z;conductor='iron';}
      }
      const angle=target?Math.atan2(target.z-z,target.x-x):q.power;
      for(let i=0;i<8;i++){
        const px=x+Math.cos(angle+i*.785398)*reach*.81,pz=z+Math.sin(angle+i*.785398)*reach*.81;
        if(px<1||pz<1||px>m.size-1||pz>m.size-1)continue;
        const depth=pw.waterAt(px,pz);
        if(!(depth>.3))continue;
        const score=target?Math.hypot(px-target.x,pz-target.z):reach-depth;
        if(score<best){best=score;tx=px;ty=m.solidAt(px,pz)+depth;tz=pz;conductor='water';}
      }
    }
    if(!conductor){q.hops=0;return;}
    q.power*=.72;
    const power=q.power,r=2.4+1.25*power;
    this._stroke(FORK,.32,x,y,z,.32+.18*power,BLUE,tx-x,ty-y,tz-z);
    this._stroke(SPRAY,.56,tx,ty,tz,r,BLUE);
    this.groundImpact?.(tx,ty,tz,r,.37*power,'bolt');
    if(conductor==='enemy'){
      en.strike(tx,ty,tz,r,power*(b.weak===6?27:19));
      q.hops=0;this._say('Chain lightning');
    }else if(conductor==='iron')this.keep.breakAt(tx,ty,tz,r);
    if(pw.pulses.some(slot=>slot.t<=0))pw._pulse(.16,tx,tz,r,6,0,0,power*.52,0,ty,1);
    this._sound('bolt',.4*power);
    q.x=tx;q.y=ty;q.z=tz;q.wait=.16;
  }
  // Lightning + Water synergy: branching surface electric arc chains skip across
  // connected wet lakes, flooded craters, wet houses and debris.
  chainWater(x,y,z,power,pw,m,folk){
    const reach=14+10*power;
    let cx=x,cy=y,cz=z,hops=0;
    const baseAng=(x*.17+z*.23)%(TAU);
    for(let h=0;h<3;h++){
      let bx=0,by=0,bz=0,found=false;
      for(let i=0;i<8;i++){
        const a=baseAng+h*1.9+i*.785398,dist=reach*(.55+.35*((i+h)%2));
        const px=cx+Math.cos(a)*dist,pz=cz+Math.sin(a)*dist;
        if(px<4||pz<4||px>m.size-4||pz>m.size-4)continue;
        const depth=pw.waterAt(px,pz);
        if(depth>.2){bx=px;by=m.solidAt(px,pz)+depth+.25;bz=pz;found=true;break;}
      }
      if(!found)break;
      const p=power*(.72-h*.16);
      this._stroke(FORK,.34,cx,cy,cz,.28+.18*p,BLUE,bx-cx,by-cy,bz-cz,.05*h);
      this._stroke(SPRAY,.52,bx,by,bz,2.4+2*p,BLUE,0,0,0,.05*h);
      if(folk?.houses)for(const hs of folk.houses){
        if(!hs.cut&&hs.damage<1&&Math.hypot(hs.x-bx,hs.z-bz)<hs.rad+5){
          hs.damage=Math.min(1,hs.damage+.22*p);
        }
      }
      if(pw.pulses.some(slot=>slot.t<=0))pw._pulse(.16,bx,bz,2.6,6,0,0,p*.45,0,by,1);
      cx=bx;cy=by;cz=bz;hops++;
    }
    return hops;
  }
  // Use the sight ray for masonry. A bounded cone around the reticle
  // accommodates the difference between the chase camera and the hand.
  _target(key,p,c,m,pw,folk,plants,area) {
    const a=this.aim, en=this.encounters,b=en.boss;
    const free=key==='door'||key==='keep'||key==='loop';
    const t=free?c.aim:pw.sword.aimAt(c,m,folk,plants);
    const max=key==='door'?260:key==='loop'?48:key==='keep'?64:240;
    const len=Math.hypot(c.dx,c.dz);
    a.ux=len>.0001?c.dx/len:Math.sin(c.yaw);
    a.uz=len>.0001?c.dz/len:-Math.cos(c.yaw);
    if(key==='lance'&&wildPhysics){
      const norm=Math.hypot(len,c.dy)||1;
      a.dx=c.dx/norm;a.dy=c.dy/norm;a.dz=c.dz/norm;
    }
    const range=t?.hit?Math.hypot(t.x-p.x,t.z-p.z):Infinity;
    const reach=Number.isFinite(range)?clamp(range,4,max):key==='loop'?7:key==='keep'?18:key==='door'?35:60+area*42;
    a.x=clamp(p.x+a.ux*reach,12,m.size-12);
    a.z=clamp(p.z+a.uz*reach,12,m.size-12);
    a.y=m.solidAt(a.x,a.z);
    // Keep the held star beside the sightline even when aiming steeply
    // from flight. Its last held pose is also its exact launch position.
    a.hx=p.x+7*c.dx-3.65*a.uz;
    a.hy=p.y+4.3+7*c.dy;
    a.hz=p.z+7*c.dz+3.65*a.ux;
    if(free)return;
    a.tree=false;
    if(t.hit&&range<=max){a.x=t.x;a.y=t.y;a.z=t.z;a.tree=t.what===3;}
    const limit=Math.min(max,t.hit?t.dist+.1:max);
    let hit=this.keep.ray(c,limit);
    if(this.strata?.visible.length){
      const rock=this.strata.ray(c,hit||limit);
      if(rock<(hit||limit))hit=rock;
    }
    if(hit){
      a.x=c.x+hit*c.dx;a.y=c.y+hit*c.dy;a.z=c.z+hit*c.dz;a.tree=false;
      return;
    }
    if(en.active){
      const x=b.x-c.x,z=b.z-c.z, y=b.y+b.height*.52-c.y;
      const along=x*c.dx+z*c.dz+y*c.dy,across=Math.abs(x*a.uz-z*a.ux);
      if(along>0&&along<max&&across<b.radius+1.3+along*.105&&
        Math.abs(y-along*c.dy)<b.height+along*.22&&(!t.hit||t.dist>along-b.radius-3)){
        a.x=b.x;a.y=b.y+b.height*.5;a.z=b.z;a.tree=false;
      }
    }
  }
  _rift(p,pw,m,a,area) {
    const list=pw._ends;
    if(list.length===2)list.length=0;
    let x=a.x,z=a.z,di=0,dj=0;
    const size=m.cell||1;
    if(list.length){
      const entry=list[0];
      di=Math.round((x-entry.x)/size);dj=Math.round((z-entry.z)/size);
      if(Math.hypot(di,dj)*size<6){this._say('Aim further from the first gate');return;}
      x=entry.x+di*size;z=entry.z+dj*size;
    }else pw._pr=1.8+2.5*area;
    const yaw=Math.atan2(p.x-x,z-p.z);
    list.push({x,z,yaw,open:0,di,dj});
    pw._plife=45;pw.portalGen++;pw._portals(0);
    this._say(list.length===1?'Aim at the exit and cast again':'Rift linked · walk through');
  }
  _fracture(x,y,z,r,blade,pw,m,folk,tree=false) {
    const stones=this.keep.breakAt(x,y,z,r,blade,this.aim.uz,-this.aim.ux);
    const ground=m.solidAt(x,z);
    // Use the same cut records as the sword for buildings, trees and props.
    let house=null;
    if(folk?.houses)for(const h of folk.houses){
      if(!h.cut&&h.damage<.7&&Math.hypot(h.x-x,h.z-z)<r+h.rad&&Math.abs(h.y-y)<r+h.hh){house=h;break;}
    }
    const cut=blade||tree||!!house;
    if(cut){
      const seam=blade?y:ground+clamp(y-ground,.95,3),sw=pw.sword,n=sw.nEvents;
      sw._level(x,z,r,seam,0,TAU,0,1,1,0);
      if(house&&sw.nEvents>n&&seam>house.y&&seam<house.y+house.hh+2.5)
        this.keep.splinters(house,seam);
    }
    if(stones||cut)this._sound('shatter',Math.min(1,.35+stones/75));
    return !!(stones||cut);
  }
  _impact(p,pw,m,folk,x,y,z,r,power,sky,tree) {
    if(sky){
      // Gravity wells and portals can redirect the actual bolt. Follow its
      // landing spot instead of also damaging the original target.
      pw._strike(x,z,power,0,.34,power>.8?'giant':null);
      const hit=pw.thunder[pw.thunder.length-1];
      if(hit.x!==x||hit.z!==z){
        x=hit.x;z=hit.z;y=m.solidAt(x,z);tree=false;
      }
    }
    const floor=m.solidAt(x,z),depth=wildPhysics?pw.waterAt(x,z):0;
    const wet=depth>.3&&y<=floor+depth+1.2,tint=sky||wet?BLUE:WARM;
    const surface=wet?floor+depth:floor;
    if(wildPhysics)this.groundImpact?.(x,y,z,r,power,sky?'bolt':'sun');
    // Direct damage once. The strike also conducts through the normal
    // lightning system, and Sunfall leaves a real, extinguishable fire.
    const direct=this.encounters.strike(x,y,z,r,power*(sky?48:62));
    if(sky){
      const h=36+power*24;
      this._stroke(BOLT,.5,x,y+h,z,.5+.7*power,BLUE,0,-h,0);
      for(let i=0;i<(power>.8?4:2);i++){
        const a=i*2.4,dx=Math.cos(a)*r,dz=Math.sin(a)*r;
        this._stroke(BOLT,.32,x,y+.9,z,.32+.21*power,BLUE,dx,
          m.solidAt(x+dx,z+dz)-y-.68,dz,.04+.025*i,.78);
      }
      if(wildPhysics&&power>=.68){
        const q=this.relay,b=this.encounters.boss;
        const limit=(pw.thunder[pw.thunder.length-1].hit||5)+(b?.radius||0);
        q.enemy=!direct&&b&&Math.hypot(x-b.x,z-b.z)>limit?b:null;
        q.x=x;q.y=wet?floor+depth+.3:y+.5;q.z=z;q.power=power;q.r=r;q.hops=2;q.wait=.14;
      }
    }else if(wet){
      // Water quenches the incendiary brush. The pressure front still
      // propagates and catches loose stones at the shoreline.
      y=surface;
      pw._pulse(.73,x,z,r*1.52,15,0,0,.68*power,0,y,0,undefined,undefined,2.24*r);
    }else{
      const heat=pw._pulse(1+1.15*power,x,z,r,2,0,0,7700*power,1,floor,1);
      heat.tag='burst';heat.ride=null;
      pw._pulse(.92,x,z,r*1.85,15,0,0,.94*power,0,floor,0,undefined,undefined,2.4*r);
    }
    this._fracture(x,y,z,r,false,pw,m,folk,tree);
    if(wildPhysics)this._stroke(SPRAY,.98,x,surface+.3,z,.82*r,tint);
    pw.sword._fxAdd(FX_RING,.72,sky||wet?1:2,1.45,x,surface+.45,z,1.75*r,0,0);
    pw.sword._fxAdd(FX_SPARKS,.65,2,1.2,x,y,z,x,y+r,z);
    this._stroke(DOME,.93,x,surface+.45,z,1.58*r,tint,0,0,0,.045,.81);
    this._stroke(EMBERS,1.24,x,y+.5,z,.54*r,tint);
    Object.assign(this.burst,{x,y:Math.max(y,surface+.8),z,r,life:.68,sky,wet,power});
    pw.shake=Math.max(pw.shake,.45*power*clamp(1-Math.hypot(x-p.x,z-p.z)/110,0,1));
    this._sound('impact',power);
  }
  _cast(key,p,pw,m,folk,area,q) {
    const a=this.aim,x=a.x,y=a.y,z=a.z,sw=pw.sword, en=this.encounters;
    this.cool[key]=DELAY[key];this.tap=gesture[key];this._sound(key,q);
    if(key==='guard'){en.guard=1.5;return;}
    if(key==='door'){this._rift(p,pw,m,a,area);return;}
    if(key==='loop'){
      Object.assign(this.loop,{life:30,x,y,z,r:1.6+area*1.45,top:y+8+8*area});
      this._say('Walk into the blue seal · steer out to escape');return;
    }
    if(key==='keep'){
      if(Math.hypot(p.x-x,p.z-z)<6||Math.abs(m.solidAt(x+2,z)-m.solidAt(x-2,z))>3){
        this._say('Aim at open ground at least 6 m away');this.cool.keep=0;return;
      }
      this.keep.raise(m,x,z,Math.atan2(-a.ux,-a.uz));
      this._stroke(DOME,.68,x,y+.3,z,5,WARM,0,0,0,0,.55);
      this._stroke(EMBERS,.85,x,y+.4,z,4,WARM);return;
    }
    if(key==='sun'){
      const span=Math.hypot(a.hx-x,a.hy-y,a.hz-z);
      const flight=clamp(.39+span/100,.48,1.65);
      Object.assign(this.sun,{ax:a.hx,ay:a.hy,az:a.hz,x,y,z,tree:a.tree,
        power:q,r:2+q*(12+5*area),size:1+3.4*this.charge,
        arc:Math.min(18,1.4+span*.077),flight,life:flight});
      this._stroke(EMBERS,.5,a.hx,a.hy,a.hz,1+q*2,WARM);
    }else if(key==='bolt'){
      this._impact(p,pw,m,folk,x,y,z,2.8+(8+3*area)*q,q,true,a.tree);
    }else if(key==='wave'){
      Object.assign(this.wave,{life:1.8,x:p.x,y:p.y,z:p.z,ux:a.ux,uz:a.uz,
        hit:false,area,breached:false,step:0,scorched:false,steamed:false});
    }else if(key==='shear'){
      const r=5+area*8,seam=Math.max(m.solidAt(x,z)+.95,y);
      this._stroke(SLASH,.41,x-a.uz*r,seam,z+a.ux*r,1.2,WARM,2*a.uz*r,0,-2*a.ux*r);
      this._stroke(EMBERS,.65,x,seam,z,.46*r,WARM,0,0,0,.09);
      sw._fxAdd(FX_SPARKS,.48,2,.9,x-a.uz*r,seam,z+a.ux*r,x+a.uz*r,seam,z-a.ux*r);
      if(wildPhysics){
        this.groundImpact?.(x,seam,z,.56*r,.52,'shear');
        this._flash(x,seam,z,1.8*r,2.8);
      }
      this._fracture(x,seam,z,r,true,pw,m,folk);
      en.strike(x,y,z,r,28);
    }else if(key==='lance'){
      const hx=p.x-a.uz*.39,hy=p.y+1.35,hz=p.z+a.ux*.39;
      const volley=++this.streak%3===0;
      this._stroke(BEAM,.25,hx,hy,hz,volley?.52:.32,CRIMSON,x-hx,y-hy,z-hz);
      if(volley)this._stroke(PRISM,.39,hx,hy,hz,.24,CRIMSON,x-hx,y-hy,z-hz);
      this._stroke(EMBERS,.36,x,y,z,volley?3:1.5,CRIMSON);
      sw._fxAdd(FX_SPARKS,.3,1,.6,x,y,z,x,y+1,z);
      if(wildPhysics){
        if(volley){
          // Let the existing third pulse of a held Lance cut a channel.
          const r=2+6*area;
          const length=this.bore?.(x,y,z,a.dx,a.dy,a.dz,r,q)||0;
          for(let d=6;d<length;d+=8){
            const tx=x+a.dx*d,tz=z+a.dz*d;
            this._stroke(SPRAY,.7,tx,m.solidAt(tx,tz)+.23,tz,r,CRIMSON,0,0,0,.008*d);
          }
          this._stroke(SPRAY,.55,x,y,z,4,CRIMSON);
          pw._pulse(.39,x,z,7,15,0,0,.52,0,y,0,undefined,undefined,24);
        }
      }
      en.strike(x,y,z,1.7+area,volley?17:10);
      if(volley)this._fracture(x,y,z,3.5+area,false,pw,m,folk,a.tree);
      else this.keep.breakAt(x,y,z,1.4,true);
      pw._pulse(.2,x,z,volley?3:1.6,6,0,0,volley?.66:.33,0,y,1);
    }
  }
  _front(w,dt,pw,m,folk) {
    const stride=Math.min(dt,w.life)*(33+9*w.area);
    w.life=Math.max(0,w.life-dt);
    w.x+=stride*w.ux;w.z+=stride*w.uz;
    if(w.x<1||w.z<1||w.x>=m.size-1||w.z>=m.size-1){w.life=0;return;}
    w.y=m.solidAt(w.x,w.z);
    const u=1-w.life/1.8,half=4+(5+5*w.area)*(2*u-u*u);
    const en=this.encounters,b=en.boss;
    if(wildPhysics&&!w.scorched&&u>=.21){
      w.scorched=true;
      this.groundImpact?.(w.x,w.y,w.z,half*.72,.45,'wave');
      this._stroke(SPRAY,.72,w.x,w.y+.35,w.z,half*.69,WARM);
    }
    // Firebreak sweeping across water/lakes triggers explosive steam detonation!
    if(wildPhysics&&!w.steamed){
      const wd=pw.waterAt(w.x,w.z);
      if(wd>.25){w.steamed=true;pw.steamDetonation?.(w.x,w.z,half*.85,.75,wd);}
    }
    this._show(WALL,w.x,w.y+.3,w.z,half,WARM,Math.min(1,w.life*5),false,u,w.ux,0,w.uz);
    // Sweep a strip between the old and new edges. Use the nearest point
    // rather than a sphere to avoid hitting a boss in front of the flames.
    if(!w.hit&&en.active){
      const x=b.x-w.x,z=b.z-w.z;
      const lateral=clamp(x*w.uz-z*w.ux,-half,half);
      const along=clamp(x*w.ux+z*w.uz,-stride,0);
      const cx=w.x+lateral*w.uz+along*w.ux,cz=w.z-lateral*w.ux+along*w.uz;
      w.hit=en.strike(cx,m.solidAt(cx,cz)+1.9,cz,2.35,39)>0;
    }
    // A transverse brush lights the whole moving wall at the same cost
    // as one round stroke. Only borrow a currently empty field slot.
    for(let j=7;j>0;j--)if(!pw.b[j*12+3]){
      const dx=half*w.uz,dz=-half*w.ux;
      pw._set(j,w.x+dx,w.z+dz,2.85,2,w.ux,w.uz,8500,1,w.x-dx,w.z-dz,w.y,1);
      break;
    }
    // One breach per wave. Check a few times along its path rather than
    // repeatedly kicking every stone in a collapsing building.
    w.step-=stride;
    if(!w.breached&&w.step<=0){
      w.step=4;
      w.breached=this._fracture(w.x,w.y+1.25,w.z,half*.84,false,pw,m,folk);
    }
  }
  _travel(dt,p,pw,m,folk) {
    if(wildPhysics)this._relay(dt,pw,m);
    const s=this.sun,w=this.wave,l=this.loop,b=this.burst;
    if(b.life>0){
      b.life-=dt;const k=Math.max(0,b.life/.68);
      this._show(FLARE,b.x,b.y,b.z,b.r*(1.08-k*.65),b.sky||b.wet?BLUE:WARM,k*k,false,1-k);
      pw.shake=Math.max(pw.shake,.32*b.power*k**6*clamp(1-Math.hypot(b.x-p.x,b.z-p.z)/110,0,1));
    }
    if(s.life>0){
      s.life=Math.max(0,s.life-dt);
      const t=1-s.life/s.flight,k=t*(.44+.56*t);
      const x=s.ax+(s.x-s.ax)*k,y=s.ay+(s.y-s.ay)*k+4*s.arc*k*(1-k),z=s.az+(s.z-s.az)*k;
      if(s.life>0){
        const dx=s.x-s.ax,dy=s.y-s.ay+4*s.arc*(1-2*k),dz=s.z-s.az;
        const d=Math.hypot(dx,dy,dz)||1;
        this._show(STAR,x,y,z,s.size*(1+.18*k),WARM,1,false,t,dx/d,dy/d,dz/d);
        this._show(SIGIL,s.x,m.solidAt(s.x,s.z)+.42,s.z,s.r*(1-.33*k),WARM,.7,true,t);
      }else this._impact(p,pw,m,folk,s.x,s.y,s.z,s.r,s.power,false,s.tree);
    }
    if(w.life>0){
      this._front(w,dt,pw,m,folk);
    }
    if(l.life>0){
      l.life=Math.max(0,l.life-dt);
      const alpha=Math.min(1,l.life*2);
      const phase=(30-l.life)%1;
      this._show(RUPTURE,l.x,l.y+.23,l.z,l.r,BLUE,alpha,true,phase);
      this._show(RUPTURE,l.x,l.top,l.z,l.r,BLUE,alpha,true,1-phase);
      // Tall prairie blades can hide the floor. A second, thin seal above
      // the blades and falling sparks mark the entrance from eye level.
      this._show(SIGIL,l.x,l.y+1.25,l.z,l.r*1.02,BLUE,alpha*.8);
      for(let j=0;j<6;j++){
        const k=(this.time*.55+j*.375)%1,angle=j*2.4+k*1.6;
        const x=l.x+Math.cos(angle)*l.r*.9,z=l.z+Math.sin(angle)*l.r*.9;
        this._show(FLARE,x,l.y+1.2+(1-k*k)*(l.top-l.y-1.2),z,.12+.11*k,BLUE,alpha,false);
      }
      if(!p.flying&&p.vy<=0&&(p.x-l.x)**2+(p.z-l.z)**2<l.r*l.r&&p.y<=l.y+.53&&p.y>=l.y-1){
        p.y=l.top-.14;p.vy=clamp(p.vy,-27,-2);p.onGround=false;
        this.warped=true;this._sound('loop',.48);
        this._stroke(EMBERS,.48,l.x,l.top,l.z,l.r,BLUE);
      }
    }
  }
  _charging(key,area,m,p) {
    const a=this.aim,u=this.charge,sky=key==='bolt',tint=sky?BLUE:WARM;
    const r=sky?2.8+(8+3*area)*(.4+.6*u):2+(12+5*area)*(.4+.6*u);
    this._show(SIGIL,a.x,m.solidAt(a.x,a.z)+.42,a.z,r,tint,.72,true,u);
    if(!sky){
      this._show(STAR,a.hx,a.hy,a.hz,1+3.4*u,WARM,1,false,u);
      // The upper rings narrow toward the falling star.
      if(u>.35)this._show(SIGIL,a.x,a.y+5*u,a.z,r*.74,WARM,(u-.35)*.88,true,u);
      if(u>.72)this._show(SIGIL,a.x,a.y+10*u,a.z,r*.52,WARM,(u-.72)*2,true,u);
    }else{
      const hx=p.x+1.6*a.ux-.69*a.uz,hy=p.y+1.6,hz=p.z+1.6*a.uz+.69*a.ux;
      this._show(SIGIL,hx,hy,hz,.61+u*.84,BLUE,.66,false,u,a.ux,0,a.uz);
      this._show(SIGIL,a.x,a.y+5+6*u,a.z,r*.64,BLUE,.72,true,u);
      this._show(BOLT,hx,hy,hz,.16+.15*u,BLUE,.5,false,u,a.x-hx,a.y+.5-hy,a.z-hz);
    }
  }
  _duel(p,pw) {
    const en=this.encounters,b=en.boss,w=en.warning;
    const faceY=b.y+b.height*.57,dx=w.x-b.x,dy=w.y-faceY,dz=w.z-b.z;
    const tint=b.element===2?WARM:b.element===5||b.element===3?BLUE:CRIMSON;
    if(w.active){
      const u=w.progress;
      this._show(SIGIL,w.x,w.y+.25,w.z,Math.min(9,w.r),CRIMSON,.55+.4*u,true,u);
      if(w.kind==='meteor'){
        // Build the projectile on the caster, then move to the already
        // marked spot. The descent still uses the combat clock.
        const k=u*u*(3-2*u);
        this._show(STAR,b.x+k*dx,faceY+k*(dy+10)+4*k*(1-k),b.z+k*dz,
          .65+2.25*u,tint,1,false,u);
      }else if(w.kind==='dash'||w.kind==='leap'){
        this._show(SLASH,b.x,b.y+.68,b.z,.57,CRIMSON,.28+.42*u,false,u,dx,w.y-b.y,dz);
      }else if(b.index===2){
        // The eye stays clear. Two distant seals cast converging arcs
        // towards the locked mark while the player still has time to dodge.
        for(let i=0;i<2;i++){
          const angle=i*Math.PI+this.time*.74;
          this._show(SIGIL,b.x+Math.cos(angle)*5,faceY+Math.sin(angle)*4,b.z,
            1.6+u*.9,CRIMSON,.84,false,u);
        }
        if(w.kind==='beam')this._show(PRISM,b.x,faceY,b.z,.22,CRIMSON,.56,false,u,dx,dy,dz);
      }
    }
    if(b.action==='attack'){
      const u=b.progress;
      if(w.kind==='meteor')this._show(STAR,w.x,w.y+10*(1-u*u),w.z,2.9,tint,1,false,u);
      if(w.kind==='beam')this._show(BEAM,b.x,faceY,b.z,.93,CRIMSON,1,false,u,dx,dy,dz);
      if(w.kind==='ring'){
        // The sword pass draws the expanding perimeter. Keep its interior
        // clear under the camera and let motes ride the moving edge.
        for(let i=0;i<6;i++){
          const a=i*TAU/6+u*2;
          this._show(FLARE,w.x+w.r*u*Math.cos(a),w.y+.65,w.z+w.r*u*Math.sin(a),
            .56+u*.62,CRIMSON,.78,false,u);
        }
      }
    }
    if(en.impact){
      // Dash contact can occur before its destination. Ring impacts are
      // already drawn around their true expanding front.
      const x=en._ix,y=en._iy,z=en._iz,r=Math.min(10,w.r+1.8);
      if(wildPhysics&&!en.parry&&w.kind!=='ring'){
        this.groundImpact?.(x,y,z,.88*r,w.kind==='meteor'||w.kind==='stomp'?.83:.42,'boss');
        this._stroke(SPRAY,.66,x,y+.17,z,.68*r,tint);
      }
      this.keep.breakAt(x,y,z,w.r);
      if(w.kind!=='ring'){
        this._stroke(DOME,.56,x,y+.38,z,r,tint,0,0,0,0,.58);
        this._stroke(EMBERS,.74,x,y+.5,z,r*.8,tint);
      }
    }
    if(en.parry){
      const x=b.x-p.x,y=faceY-p.y-1,z=b.z-p.z;
      this._stroke(PRISM,.32,p.x,p.y+1,p.z,.22,BLUE,x,y,z);
      this._stroke(RIPOSTE,.55,p.x,p.y+1,p.z,2.2,WARM,x,y,z,.08);
      this._stroke(EMBERS,.85,b.x,faceY,b.z,4.8,WARM,0,0,0,.21);
      this._stroke(DOME,.64,b.x,faceY,b.z,6,WARM,0,0,0,.24,.55);
      pw.shake=Math.max(pw.shake,.17);
      const perfect=wildPhysics&&en.guard>1.15;
      if(wildPhysics){
        this._flash(p.x,p.y+1,p.z,11,perfect?4:2);
        if(perfect){
          this.cool.guard=Math.min(this.cool.guard,1.7);
          this._stroke(SPRAY,.72,p.x,p.y+.12,p.z,3.7,WARM);
          pw._pulse(.4,p.x,p.z,9,15,0,0,.61,0,p.y,0,undefined,undefined,31);
        }
      }
      this._say(perfect?'Perfect counter · Guard recharges faster':'Counter');this._sound('parry');en.guard=0;
    }
  }
  update(dt,input,p,c,m,pw,folk,plants) {
    const key=input.spell||'',pad=input.cast,en=this.encounters;
    this.count=0;this.time+=dt;this.feedback-=dt;this.warped=false;this.tap=-1;
    if(this.flash.life>0)this.flash.life-=dt;
    this.keep.swordCuts(pw.sword,folk);
    for(const k in this.cool)if(this.cool[k]>0)this.cool[k]=Math.max(0,this.cool[k]-dt);
    en.guard=Math.max(0,en.guard-dt);
    if(this.quick && !this.cool.guard && en.active)this._cast('guard',p,pw,m,folk,0,1);
    this.quick=false;
    if(this.key!==key||pad.cancelled){this.held='';this.charge=0;this.key=key;this.feedback=0;}
    if(key!=='lance'||!pad.down||pad.cancelled)this.streak=0;
    if(key&&DELAY[key]&&!pad.cancelled){
      const area=clamp(input.area??.5,0,1);
      if((pad.pressed||(key==='lance'&&pad.down))&&!this.cool[key])this.held=key;
      if(this.held){
        this._target(key,p,c,m,pw,folk,plants,area);
        const charged=key==='sun'||key==='bolt';
        if(charged&&pad.down&&!pad.released){
          this.charge=Math.min(1,this.charge+dt/(key==='sun'?1.6:1.2));
          this._charging(key,area,m,p);
        }else{
          this._cast(key,p,pw,m,folk,area,charged?.4+.6*this.charge:1);
          this.held='';this.charge=0;
        }
      }
    }
    this._travel(dt,p,pw,m,folk);
    this.keep.step(dt,m,this.loop,p,pw,folk);
    const k=this.keep;
    if(k.impact>0){
      const floor=m.solidAt(k.ix,k.iz);
      pw.sword._fxAdd(FX_RING,.43,1,.6,k.ix,floor+.22,k.iz,3+3*k.impact,0,0);
      pw.sword._fxAdd(FX_SPARKS,.5,2,.7,k.ix-2,floor+.42,k.iz,k.ix+2,floor+.65,k.iz);
      pw.shake=Math.max(pw.shake,.26*k.impact*clamp(1-Math.hypot(k.ix-p.x,k.iz-p.z)/54,0,1));
      this._sound('shatter',k.impact*.8);
    }
    en.update(dt,p,m,pw);
    if(en.guard>0)this._show(SHIELD,p.x,p.y+1,p.z,1.8,WARM,Math.min(1,en.guard*4),false,1-en.guard/1.5);
    if(en.active)this._duel(p,pw);
    this._traces(dt);
    if(wildPhysics)this._dust(dt,pw,m,c);
    return this.feedback>0?this.message:'';
  }
  // Borrow the existing reflective light only when the player's own
  // lamp is idle. No new light buffers, passes or weather sprites.
  spill(map){
    const lamp=this.radiance,b=this.burst;
    let x,y,z,r,power=0;
    if(!b.sky && !b.wet && b.life>0){
      const k=b.life/.68;
      x=b.x;y=b.y+1.7;z=b.z;r=2.8*b.r;power=9*b.power*k*k;
    }
    const f=this.flash;
    if(f.life>0&&power<f.power*(f.life/.38)**2){
      power=f.power*(f.life/.38)**2;x=f.x;y=f.y;z=f.z;r=f.r;
    }
    for(let i=0;i<this.count;i++){
      const e=this.effects[i];
      if(e.tint!==WARM || (e.type!==STAR && e.type!==WALL))continue;
      const level=e.type===STAR?.27*e.r*e.r:1.4*e.alpha;
      if(level>power){
        power=level;x=e.x;y=e.y+(e.type===WALL?1.5:0);z=e.z;
        r=e.type===STAR?10+7*e.r:10+e.r*1.25;
      }
    }
    if(power<=.01){lamp.fresh=true;return null;}
    lamp.x=x;lamp.y=y;lamp.z=z;lamp.radius=r;
    lamp.charge=Math.min(1,power*.26);lamp.power=power;
    if(lamp.fresh || this.time-lamp.time>=1/12 || Math.abs(x-lamp.lastX)+Math.abs(z-lamp.lastZ)>6){
      lamp.time=this.time;
      lamp.trace(map);
    }
    return lamp;
  }
  get pose(){return this.held?gesture[this.held]:-1;}
}
