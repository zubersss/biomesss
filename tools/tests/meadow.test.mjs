import assert from 'node:assert/strict';
import blossoms from '../../src/gpu/petals.json' with {type:'json'};
import {ScatterBudget} from '../../src/core/scatter.js';
import {PARTICLES} from '../../src/gpu/wgsl/sim.js';
import {particleLookShader,particleDrawShader} from '../../src/gpu/wgsl/particles.js';

assert.deepEqual(blossoms.map(f=>f.length),[4,4]);
for (const flower of blossoms) {
  assert.ok(flower.flat().length<=26);
  for (const petal of flower) {
    assert.ok(petal.length>=5);
    for (const face of petal) {
      assert.equal(face.length,9);
      assert.ok(face.every(x=>Number.isInteger(x)&&Math.abs(x)<1050));
      const [x,,z,u,,v,a,,b]=face;
      assert.ok(Math.abs((u-x)*(b-z)-(a-x)*(v-z))>18000);
    }
  }
}
assert.match(PARTICLES,/min\(20000u, groups.x \* 20u\)/);
assert.equal((PARTICLES.match(/if \(vegetation\)/g)||[]).length,5);
for(const fx of [false,true]){
  const look=particleLookShader(fx);
  const cs = look.slice(look.indexOf('@compute'));
  assert.ok(cs.indexOf('let centre = toClip(pt.pos)')>=0);
  assert.ok(cs.indexOf('let centre = toClip(pt.pos)') < cs.indexOf('switch kind'));
  assert.match(look,/fract\(own\*6.0\)<0.12/);
  assert.match(particleDrawShader(fx),/let axis = v.uv.x/);
}
for(const count of [16384,32768,65536]) {
  const b=new ScatterBudget(),sim={particleCount:count,census:new Uint32Array(32),seeThrough:0,puffs:0};
  const scene={playerDt:1/30,workSeconds:.012,frameTarget:1/30};
  assert.equal(b.update(sim,scene),count);
  sim.census[11]=5200;
  for(let i=0;i<30;i++)assert.equal(b.update(sim,scene),count);
  scene.workSeconds=.041;
  const reserved=Math.min(20000,count/64*20);
  let draw=count;
  for(let i=0;i<40;i++){
    const n=b.update(sim,scene);
    assert.ok(n<=draw && n%64===0);
    assert.ok(n-reserved>=(count-reserved)/2,'At least half of the plant slots must still be drawable');
    draw=n;
  }
  assert.ok(draw<=count*.69);
  assert.equal(sim.particleCount,count);
  scene.workSeconds=.012;
  for(let i=0;i<150;i++)draw=b.update(sim,scene);
  assert.equal(draw,count);
  sim.census.fill(0);scene.workSeconds=.045;
  assert.equal(b.update(sim,scene),count);
  sim.puffs=.75;
  assert.ok(b.update(sim,scene)<count);
}
