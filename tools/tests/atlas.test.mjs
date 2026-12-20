import assert from 'node:assert/strict';
import test from 'node:test';
import { BIOMES, crossing, move, spawn, target, walkable } from '../../src/atlas/travel.js';
import { PLACES } from '../../src/ui/shell.js';

test('all four destinations correspond to real places',()=>{
  assert.deepEqual(BIOMES.map(b=>b.id).sort(),['desert','jungle','prairie','snow']);
  for(const {id} of BIOMES)assert.ok(PLACES.find(p=>p.id===id));
});

test('standing still never triggers travel, walking straight through the opening does',()=>{
  const p=spawn(),gate=target(p);
  assert.ok(gate.large);
  assert.ok(!crossing(p,gate));
  for(let i=0;i<60;i++){
    move(p,0,1,1/30);
    if(crossing(p,gate))return;
  }
  assert.fail('arch could not be crossed');
});

test('all three spaces are connected, with solid walls, worktops and balcony rails',()=>{
  const p={...spawn(),x:0,z:0,yaw:0};
  for(let i=0;i<150;i++)move(p,-1,0,1/30);
  assert.ok(p.x< -10&&p.x>=-10.58);
  for(let i=0;i<220;i++)move(p,1,0,1/30);
  assert.ok(p.x>12&&p.x<=12.52);
  assert.ok(!walkable(11.3,-1.74));
  assert.ok(!walkable(-5,3.4));
  assert.ok(!walkable(2.4,-3.7));
});

test('placement respects obstacles and can be reached from every bearing',()=>{
  let shots=0;
  for(const [x,z] of [[-8,0],[0,0],[0,2],[7,-2],[11,1]])for(let i=0;i<24;i++){
    const p={...spawn(),x,z,yaw:i*Math.PI/12};
    const gate=target(p);
    if(!gate)continue;
    shots++;
    assert.ok(walkable(gate.x,gate.z));
    assert.ok(!crossing(p,gate));
    assert.ok(crossing(gate,gate));
    for(let n=1;n<=25;n++)assert.ok(walkable(p.x+(gate.x-p.x)*n/25,p.z+(gate.z-p.z)*n/25));
  }
  assert.ok(shots>=95);
  assert.equal(target({...spawn(),x:12.4,z:0,yaw:-Math.PI/2}),null);
});

test('diagonals have the same speed as forward motion',()=>{
  const a=spawn(),b=spawn();
  assert.ok(Math.abs(move(a,0,1,.04)-move(b,1,1,.04))<1e-7);
});
