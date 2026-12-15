import assert from 'node:assert/strict';
import {costPacing} from '../../src/core/bench.js';
import {TREE_MESHES} from '../../src/gpu/plants.js';

// Original prairie prototypes. No replacement oak atlas or early tuft fade.
const near=TREE_MESHES.BUILD.oak(),far=TREE_MESHES.FAR.oak.build();
assert.equal(near.v.length/10,492);
assert.equal(far.v.length/10,115);
assert.equal(near.idx.length/3,473);
assert.equal(far.idx.length/3,170);
for(const m of [near,far]){
  assert.ok(m.v.every(Number.isFinite));
  assert.ok(m.idx.every(i=>i>=0 && i<m.v.length/10));
  assert.ok(m.trunk>0 && m.trunk<m.idx.length);
}
const run={_target:1000/30,_refresh:1000/60,n:12,
  costTag:[-1,0,0,0,1,1,128,128,128,128,512,512],
  interval:[100,77,33,34,80,76,99,33,33,50,33,33]};
assert.deepEqual(costPacing(run,0),{fps:2000/67,p95:34,n:2,late:0});
assert.deepEqual(costPacing(run,1),{fps:3000/116,p95:50,n:3,late:1});
assert.equal(costPacing(run,2),null);
console.log('Prairie and phone cadence checks passed');
