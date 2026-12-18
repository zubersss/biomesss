import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Arcana, DELAY, ordinaryInput, BEAM, BOLT, DOME, EMBERS, PRISM, RIPOSTE, STAR, WALL} from '../../src/game/arcana.js';
import {Encounters} from '../../src/game/encounters.js';
import {Player} from '../../src/game/player.js';
import {Powers} from '../../src/game/powers.js';
import {MAX_STONES} from '../../src/game/keep.js';
import {QUADS} from '../../src/gpu/wgsl/arcana.js';

const map={cell:3,size:3072,solidAt:()=>2,inside:()=>true};
function game(){
  const p=new Player(),pw=new Powers(new Float32Array(96)),e=new Encounters(),a=new Arcana(e);
  p.place(600,2,600); pw.setMap(map);
  const cam={x:600,y:3.55,z:604,dx:0,dy:0,dz:-1,yaw:0,_d:4,aim:{x:600,y:2,z:582,dist:22,hit:true}};
  const pad={down:false,pressed:false,released:false,heldMs:0};
  const t={spell:'',area:.4,sel:3,cast:pad};
  function step(n=1){
    while(n-->0){
      pw.update(1/30,ordinaryInput(t),p,cam.aim,0,map.size,cam);
      a.update(1/30,t,p,cam,map,pw,null,null);
      pad.pressed=pad.released=false;
      assert.ok(a.count<=a.effects.length);
      assert.ok(pw.b.every(Number.isFinite));
      for(let i=0;i<a.count;i++){
        const f=a.effects[i];
        assert.ok(f.phase>=0&&f.phase<=1);
        assert.ok([f.x,f.y,f.z,f.r,f.dx,f.dy,f.dz,f.alpha].every(Number.isFinite));
      }
    }
  }
  function cast(key,frames=1){
    t.spell=key;pad.pressed=pad.down=true;step(frames);pad.down=false;pad.released=true;step();
    assert.equal(pw.active,-1,'no hidden legacy cast');
  }
  return {p,pw,e,a,cam,t,pad,step,cast};
}
test('Rift links two grid-aligned gates and preserves crossing velocity through a window shift',()=>{
  const {pw,a,cast,cam,step}=game();
  cast('door');step(12);assert.equal(pw.portalOpen(0),false);cam.aim.z-=25;
  cast('door');step(20);assert.equal(pw.portalOpen(0),true);assert.deepEqual(pw.portalCells,[0,-8]);
  const [x,z]=pw.portals;assert.ok(pw.portalCross(0,.2,-.2,x,3,z-.2));
  const end=pw.portalCarry(0,x,3,z,3,4);assert.ok(Math.abs(Math.hypot(end.vx,end.vz)-5)<1e-5);
  pw.shift(9,6);a.shift(9,6);step();assert.equal(pw.portals[0],x-9);
});
test('Freefall repeats until the player steers away, leaving flight untouched',()=>{
  const {a,p,cast,step}=game();
  cast('loop');const l=a.loop;p.x=l.x;p.z=l.z;
  assert.ok(a.effects.slice(0,a.count).some(f=>f.flat&&f.y>l.y+1&&f.y<l.y+2));
  step();assert.equal(a.warped,true);assert.ok(p.y>l.y+7&&p.vy<0);
  p.y=l.y;p.vy=-14;step();assert.equal(p.vy,-14);assert.ok(a.warped);
  p.x+=l.r+1;p.y=l.y;step();assert.equal(a.warped,false);
  p.x=l.x;p.flying=true;step();assert.equal(a.warped,false);
});
test('Keep uses bounded masonry. Sever hits the ray, splits actual objects, leaves a stump and loose stones settle',()=>{
  const {a,pw,cast,step}=game();
  cast('keep');const k=a.keep;assert.ok(k.n>120&&k.n<=MAX_STONES);
  cast('shear');assert.ok(pw.sword.count>0);assert.ok(k.bound>0&&k.bound<k.n);
  const top=k.blocks[k.n-1];const y=top.y;step(48);assert.notEqual(top.y,y);
  step(300);assert.equal(k.moving,0);
  const x=top.x;a.shift(6,12);assert.equal(top.x,x-6);
  a.reset();assert.equal(k.n,0);
});
test('Sunfall is delayed, impacts once and charges to greater strength. Skystrike creates real lightning',()=>{
  function fire(frames) {
    const {p,pw,a,e,cast,step}=game();e.start('prairie',0,p,map);
    cast('sun',frames);assert.equal(e.boss.hp,e.boss.maxHp);
    const power=a.sun.power;step(24);assert.ok(a.burst.life>0);assert.ok(e.boss.hp<e.boss.maxHp);
    assert.ok(pw.pulses.some(q=>q.t>0&&q.args[3]===2));
    return power;
  }
  assert.ok(fire(50)>fire(1));
  const {cast,pw}=game();cast('bolt',50);assert.ok(pw._bolts.length);assert.equal(pw.thunder.length,1);
});
test('Guard parries an impact, rapid lance and fire front can hit, cancel and cooldown are respected',()=>{
  const {a,p,e,cast,t,pad,step}=game();
  e.start('prairie',0,p,map);
  for(let i=0;i<130&&!(e.warning.active&&e.warning.progress>.85);i++)step();
  cast('guard');
  for(let i=0;i<60&&!e.parry;i++)step();
  assert.ok(e.parry);assert.equal(e.playerHp,100);assert.equal(e.guard,0);
  cast('guard');assert.equal(e.guard,0);
  const hp=e.boss.hp;cast('lance',25);assert.ok(e.boss.hp<hp-12);
  cast('wave');step(30);assert.equal(a.wave.hit,true);
  t.spell='sun';pad.down=pad.pressed=true;step(10);pad.cancelled=pad.released=true;pad.down=false;step();
  assert.equal(a.sun.life,0);
  assert.equal(Object.keys(DELAY).length,9);
});

const fx=(a,type)=>a.effects.slice(0,a.count).filter(f=>f.type===type);
test('Sunfall grows in the hand and carries its radius to launch, then breaks stone once',()=>{
  const {a,pw,p,cast,step,t,pad}=game();
  cast('keep');
  t.spell='sun';pad.pressed=pad.down=true;step();
  const seed=fx(a,STAR)[0].r;
  step(48);const held={...fx(a,STAR)[0]};
  assert.ok(held.r>seed*3);
  pad.released=true;pad.down=false;step();
  assert.equal(a.sun.ax,held.x);
  assert.equal(a.sun.ay,held.y);
  assert.equal(a.sun.az,held.z);
  assert.equal(a.sun.size,held.r);
  assert.ok(a.keep.bound===a.keep.n&&a.keep.bound>0);
  step(19);
  assert.equal(a.keep.bound,0);
  assert.equal(fx(a,DOME).length,1);
  assert.equal(pw.pulses.filter(q=>q.t>0&&q.tag==='burst').length,1);
  assert.equal(pw.pulses.filter(q=>q.t>0&&q.args[3]===4).length,0);
  assert.deepEqual([p.vx,p.vy,p.vz],[0,0,0]);
  step(48);assert.equal(a.trailCount,0);
});

test('A redirected Skystrike follows the actual landing spot and leaves no hit at the old target',()=>{
  const {a,e,p,cast,step,pw}=game();
  e.start('prairie',0,p,map);
  pw.portalPoint=()=>({x:711,z:433});
  cast('bolt',40);
  assert.deepEqual([a.burst.x,a.burst.z],[711,433]);
  assert.equal(e.boss.hp,e.boss.maxHp);
  assert.equal(pw.thunder.length,1);
  step(6);assert.ok(fx(a,BOLT).length>=4);
  a.shift(9,12);step();
  const hit=fx(a,BOLT)[0];
  assert.deepEqual([hit.x,hit.z],[702,421]);
});

test('Firebreak burns a widening strip over 60 m, with one direct boss hit',()=>{
  const {a,e,cast,pw,step,p,t}=game();
  e.start('prairie',0,p,map);
  let hits=0;
  const damage=e.strike.bind(e);
  e.strike=(...args)=>{const n=damage(...args);if(n)hits++;return n;};
  t.area=1;cast('wave');step(29);
  assert.equal(hits,1);
  const wall=fx(a,WALL)[0];assert.ok(wall.r>10);
  const slot=pw.b.subarray(84);
  assert.equal(slot[3],2);
  assert.ok(Math.abs(Math.hypot(slot[8]-slot[0],slot[9]-slot[1])-2*wall.r)<.01);
  step(30);
  assert.ok(p.z-a.wave.z>60);
  assert.equal(hits,1);
  assert.equal(fx(a,WALL).length,0);
});

test('Lance fires a third-shot volley and parry makes a timed cross without moving its caster',()=>{
  const {a,e,cast,step,p,pw}=game();
  cast('lance',26);
  assert.equal(fx(a,PRISM).length,1);
  assert.equal(fx(a,BEAM).length,1);
  assert.equal(pw.active,-1);
  e.start('prairie',0,p,map);
  for(let i=0;i<130&&!(e.warning.active&&e.warning.progress>.85);i++)step();
  cast('guard');for(let i=0;i<60&&!e.parry;i++)step();
  assert.ok(e.parry);step(4);
  assert.equal(fx(a,RIPOSTE).length,1);
  assert.equal(e.playerHp,100);
  assert.deepEqual([p.vx,p.vy,p.vz],[0,0,0]);
  step(5);assert.ok(fx(a,EMBERS).length);
});

test('An astral attack alongside Freefall, Skystrike and Riposte fits the mobile batch',()=>{
  const {a,p,e,cast,t,pad,step}=game();
  cast('loop');e.start('snow',2,p,map);
  const seen=new Set();
  for(let frame=0;frame<150;frame++){
    if(frame===53){t.spell='bolt';pad.down=pad.pressed=true;}
    if(frame===92){a.quick=true;pad.down=false;pad.released=true;}
    step();
    let quads=0;
    for(const effect of a.effects.slice(0,a.count)){
      quads+=QUADS[effect.type];
      seen.add(effect.type);
    }
    assert.ok(a.count<36&&quads<=512);
  }
  for(const type of [BOLT,PRISM,BEAM,RIPOSTE])assert.ok(seen.has(type));
});
