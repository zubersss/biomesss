import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Arcana, DELAY, ordinaryInput} from '../../src/game/arcana.js';
import {Encounters} from '../../src/game/encounters.js';
import {Player} from '../../src/game/player.js';
import {Powers} from '../../src/game/powers.js';
import {MAX_STONES} from '../../src/game/keep.js';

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
