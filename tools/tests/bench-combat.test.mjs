import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Benchmark } from '../../src/core/bench.js';
import { CombatRoute } from '../../src/game/bench-combat.js';
import { Arcana, ordinaryInput } from '../../src/game/arcana.js';
import { Encounters } from '../../src/game/encounters.js';
import { Player } from '../../src/game/player.js';
import { Powers } from '../../src/game/powers.js';
import { FollowCamera } from '../../src/game/camera.js';

function play(place,intervals,cancel=''){
  const map={cell:3,size:3072,meta:{id:place},inside:()=>true,
    solidAt:(x,z)=>3+.03*(x-z)};
  const p=new Player(),c=new FollowCamera(),pw=new Powers(new Float32Array(96));
  const magic=new Arcana(new Encounters()),route=new CombatRoute(place);
  const around={water:0,windX:0,windZ:0,gravity:1,pullX:0,pullY:0,pullZ:0};
  pw.setMap(map);
  const bench=new Benchmark(route.script,{
    teleport(x,z,yaw){p.place(x,map.solidAt(x,z),z,yaw);c.snap(p);},
    mark(){},info:()=>({target:33.33,refresh:60}),
  });
  assert.equal(bench.duration,27);
  assert.deepEqual(route.script[0].at,[1536,1536]);
  bench.start();
  let frames=0;
  while(bench.running){
    const dt=intervals[frames++%intervals.length];
    const input=bench.frame(dt,bench.elapsed*1000,p,c);
    if(!input)break;
    route.drive(bench,dt,input,p,c,map,magic);
    around.solid=map.solidAt(p.x,p.z);
    p.update(dt,input,c.yaw,around,c.pitch);
    c.shake=pw.shake;
    c.update(dt,input.lookDX,input.lookDY,p,2.1,map.solidAt);
    if(input.spell===cancel&&input.cast.released)input.cast.cancelled=true;
    if(cancel==='tower'&&bench.segIndex===3&&input.spell==='shear')input.cast.cancelled=true;
    pw.update(dt,ordinaryInput(input),p,c.aim,c.yaw,map.size,c);
    magic.update(dt,input,p,c,map,pw,null,null);
    route.observe(magic);
    input.cast.cancelled=false;
    input.take();
    assert.equal(pw.active,-1);
    assert.ok(Number.isFinite(c.x+c.y+c.z));
    assert.ok(frames<2000);
  }
  assert.equal(bench.driver.cast.down,false);
  return route;
}

test('Real camera, powers and encounters drive all three benchmark duels',()=>{
  const route=play('prairie',[1/30]);
  assert.deepEqual(route.issues(),[]);
  assert.equal(route.report().length,4);
  assert.ok(route.tower.raised>120&&route.tower.bonded>50);
  assert.ok(route.tower.cut&&route.tower.impact&&route.tower.settled>30);
  assert.ok(route.tower.active>=route.tower.bonded);
  for(const row of route.rows){
    assert.ok(row.started&&row.impact&&row.damage>0&&row.counter);
    assert.ok(row.peak>0&&row.peak<=36);
  }
  assert.ok(route.rows[0].solar&&route.rows[1].bolt&&route.rows[2].solar);
  assert.equal(route.rows[1].casts.wave,1);
  assert.equal(route.rows[1].casts.shear,1);
  assert.ok(route.rows[2].casts.lance>=3);
});

test('Input holds survive skipped frames and the maximum simulation step',()=>{
  for(const dt of [[.1],[1/60,1/30,.1,1/60]]){
    assert.deepEqual(play('desert',dt).issues(),[]);
  }
});

test('A missed cast is reported from actual game outcomes',()=>{
  const route=play('prairie',[1/30],'sun');
  assert.match(route.issues().join(' '),/Sunfall cast/);
  assert.equal(route.rows[0].casts.sun,0);
  assert.equal(route.rows[0].solar,false);
  assert.equal(route.rows[1].bolt,true);
});

test('Casting Keep without Sever reports a missing collapse',()=>{
  const route=play('prairie',[1/30],'tower');
  assert.match(route.issues().join(' '),/Sever did not separate/);
  assert.equal(route.tower.bonded,0);
  assert.equal(route.tower.impact,false);
});
