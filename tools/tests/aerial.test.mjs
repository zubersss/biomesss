import assert from 'node:assert/strict';
import {bladeShape,tuftWidth,outerReach,tuftVisibility} from '../../src/gpu/flowers.js';
import {TREE_MESHES} from '../../src/gpu/plants.js';
import {oakSpray} from '../../src/gpu/oakSpray.js';
import {costPacing} from '../../src/core/bench.js';

const blades=Array.from({length:9},(_,i)=>bladeShape(i,true));
assert.equal(new Set(blades.map(b=>b.len)).size,7);
assert.equal(new Set(blades.map(b=>b.out)).size,5);
assert.deepEqual(bladeShape(7,false),{out:.12,len:.50});
for(const count of [3,5,8])assert.ok(2*tuftWidth(.22,8,count,true)<=.30);
assert.ok(2*tuftWidth(.22,8,3,false)>1);
assert.equal(tuftVisibility(3,.004),1);
assert.equal(tuftVisibility(55,.004),0);
assert.ok(tuftVisibility(25,.002)>tuftVisibility(25,.004));
for(let y=0;y<160;y++){
  assert.ok(outerReach(y)>=.35 && outerReach(y)<=1);
  assert.ok(outerReach(y+1)<=outerReach(y));
}
const mesh=TREE_MESHES.BUILD.oak(), far=TREE_MESHES.FAR.oak.build();
for(const m of [mesh,far]){
  assert.ok(m.v.every(Number.isFinite));
  assert.ok(m.idx.every(i=>i>=0 && i<m.v.length/10));
  assert.ok(m.trunk>0 && m.trunk<m.idx.length);
}
assert.ok(mesh.idx.length<=473*3 && far.idx.length<=170*3);
const atlas=oakSpray(256),mask=atlas[2];
assert.deepEqual(atlas,oakSpray(256));
const coverage=mask.filter((v,i)=>i%4===0 && v>=128).length/(256*256);
assert.ok(coverage>.40 && coverage<.66);
const run={_target:1000/30,_refresh:1000/60,n:12,
  costTag:[-1,0,0,0,1,1,128,128,128,128,512,512],
  interval:[100,77,33,34,80,76,99,33,33,50,33,33]};
assert.deepEqual(costPacing(run,0),{fps:2000/67,p95:34,n:2,late:0});
assert.deepEqual(costPacing(run,1),{fps:3000/116,p95:50,n:3,late:1});
assert.equal(costPacing(run,2),null);
// Compare the switch independently of the quality controller.
globalThis.location={search:'?aerial=0'};
assert.equal((await import('../../src/core/mobile.js?off')).aerial,false);
globalThis.location.search='?phase=5';
assert.equal((await import('../../src/core/mobile.js?earlier')).aerial,false);
globalThis.location.search='?crisp=1';
assert.equal((await import('../../src/core/mobile.js?current')).aerial,true);
console.log('Aerial vegetation and phone cadence checks passed');
