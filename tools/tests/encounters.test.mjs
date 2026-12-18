import assert from 'node:assert/strict';
import { Encounters, BOSSES } from '../../src/game/encounters.js';
import { Powers, FIRE } from '../../src/game/powers.js';
import { Player } from '../../src/game/player.js';
import { EV, E_CUT, K_SHAFT, V_TYPE, V_KIND, V_HALF, V_X0, V_Z0, V_Y } from '../../src/game/sword.js';

const map = { size: 3072, solidAt: () => 2, inside(x,z,r) { return x>r && z>r && x<this.size-r && z<this.size-r; } };
const dt = 1/30;
function scene(index, biome='prairie') {
  const p = new Player(), powers = new Powers(new Float32Array(96)), e = new Encounters();
  p.place(1000,2,1000);
  powers.setMap(map);
  assert.equal(e.start(biome,index,p,map),true);
  const input = { sel:-1,area:0.4,cast:{down:false,pressed:false,released:false,heldMs:0,dx:0,dy:0,hasDir:false,mag:1,peak:1} };
  const aim = {x:p.x, y:2, z:p.z-10, hit:true};
  function frame() {
    powers.update(dt,input,p,aim,0,map.size);
    e.update(dt,p,map,powers);
    assert.ok(Number.isFinite(e.boss?.x ?? 0));
    assert.ok(powers.sword.nFx<=8,'bounded attack visuals');
  }
  function until(cond) {
    for(let n=0;n<1200 && !cond();n++) frame();
    assert.ok(cond(),e.boss?.name);
  }
  return { p,powers,e,input,aim,frame,until };
}
assert.equal(new Encounters().start('test',0,{},map),false);
const names = new Set(), attacks = new Set();
for (const biome in BOSSES) for (const spec of BOSSES[biome]) {
  const {e,powers,until,frame} = scene(spec.index,biome);
  names.add(e.boss.id);
  until(()=>e.warning.active);
  assert.equal(e.playerHp,100);
  frame();
  assert.ok(powers.sword.nFx>=2);
  attacks.add(e.warning.kind);
  until(()=>e.hit);
  assert.ok(e.impact && e.playerHp<100);
  assert.equal(powers.b[7*12+3],spec.element);
  frame();
  assert.equal(e.hit,false);
  until(()=>e.warning.active);
  attacks.add(e.warning.kind);
  until(()=>!e.active);
  assert.equal(e.status,'lost');
  assert.equal(e.playerHp,0);
  assert.equal(e.boss.hp,e.boss.maxHp,'boss cannot damage itself');
  frame();
  assert.ok(!e.hit && !e.impact);
}
assert.equal(names.size,12);
assert.deepEqual(attacks,new Set(['stomp','meteor','dash','leap','beam','ring']));

// Dodging after the telegraph must work, including the swept dash.
for (const i of [0,1,2]) {
  const {e,p,until} = scene(i);
  until(()=>e.warning.active);
  const x = e.warning.x;
  p.x += 16;
  until(()=>e.boss.action==='recover');
  assert.equal(e.warning.x,x);
  assert.equal(e.playerHp,100);
}
{
  const {e,p,until,frame} = scene(1);
  until(()=>e.warning.active);
  const x = e.warning.x;
  e.shift(192,-192); p.x-=192; p.z+=192;
  assert.equal(e.warning.x,x-192);
  e.guard=1;
  until(()=>e.parry);
  assert.ok(e.boss.hp<e.boss.maxHp && !e.hit);
  assert.equal(e.playerHp,100);
  frame();
  assert.equal(e.parry,false);
  e.reset();
  assert.equal(e.status,'idle');
  assert.equal(e.guard,0);
  assert.equal(e.boss,null);
}
{
  const {e,p,powers,until} = scene(0);
  until(()=>e.boss.action==='attack');
  powers.b.fill(1);
  const before=powers.b.slice();
  for(let k=0;k<12;k++) e.update(dt,p,map,powers);
  assert.deepEqual(powers.b,before,'boss never overwrites occupied brush slots');
}
{
  const {e,p,powers} = scene(2);
  const b = e.boss;
  assert.equal(e.strike(b.x,2,b.z,0.1,30),0);
  assert.equal(e.strike(b.x,b.y,b.z,1,200),200);
  assert.equal(b.phase,2);
  assert.equal(e.strike(b.x,b.y,b.z,1,80),80);
  assert.equal(b.phase,3);
  assert.equal(e.strike(b.x,b.y,b.z,1,200),70);
  assert.equal(b.action,'defeated');
  assert.ok(e.active);
  assert.equal(e.strike(b.x,b.y,b.z,1,5),0);
  for(let i=0;i<25;i++)e.update(dt,p,map,powers);
  assert.equal(e.status,'won');
  assert.equal(b.progress,1);
  assert.equal(e.playerHp,100);
}
// A fatal spell on the same step as a lethal enemy beam wins before the
// beam lands. Repeated shots must never reset the fall animation.
{
  const {e,p,powers,until} = scene(2);
  until(()=>e.boss.action==='attack');
  e.playerHp=1;
  const b=e.boss;
  b.hp=0.1;
  powers._set(0,b.x,b.z,10,2,0,0,3200,1,b.x,b.z,b.y,1);
  for(let i=0;i<30;i++){
    e.update(dt,p,map,powers);
    assert.equal(e.strike(b.x,b.y,b.z,1,40),0);
    assert.ok(!e.hit && !e.impact);
  }
  assert.equal(e.status,'won');
  assert.equal(e.playerHp,1);
}
{
  const {e,until,frame}=scene(2);
  until(()=>e.boss.action==='attack');
  e.boss.hp=5; e.playerHp=1; e.guard=1;
  frame();
  assert.ok(e.parry && !e.hit);
  assert.equal(e.boss.action,'defeated');
  until(()=>e.status==='won');
  assert.equal(e.playerHp,1);
}
{
  const {e,p,powers} = scene(0);
  const b=e.boss,a=powers.sword.events;
  a[V_TYPE]=E_CUT; a[V_KIND]=K_SHAFT; a[V_Y]=50; a[V_HALF]=4;
  a[V_X0]=b.x; a[V_Z0]=b.z; powers.sword.nEvents=1;
  assert.ok(a.length>=EV);
  e.update(dt,p,map,powers);
  assert.equal(b.hp,b.maxHp-24);
  powers.sword.nEvents=0;
  e.playerHp=57;
  powers._set(0,p.x,p.z,5,9,0,0,1,4,p.x,p.z,2,0);
  e.update(dt,p,map,powers);
  assert.ok(e.playerHp>57,'Bloom heals');
}
{
  const {e,powers,input,aim,frame} = scene(0,'snow');
  input.sel=FIRE; input.cast.down=input.cast.pressed=true;
  for(let i=0;i<600 && e.active;i++) {
    input.cast.heldMs=i*dt*1000;
    aim.x=e.boss.x; aim.z=e.boss.z;
    frame();
    input.cast.pressed=false;
  }
  assert.equal(e.status,'won','regular aimed fire beats the frost giant');
  assert.equal(powers.b[3],2);
}
console.log('12 boss fights passed, including six attacks, guard, sidestep, sword, spell, loss and withdrawal.');
