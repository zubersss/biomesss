import assert from 'node:assert/strict';
import {roofSnow} from '../../src/core/roof-snow.js';

globalThis.location={search:'?dawn=1'};
const {grainBuffer,GRAIN_LIMIT,GRAIN_BATCH,CARD_COMMAND}=await import('../../src/gpu/wgsl/grain-draw.js');
globalThis.GPUBufferUsage={INDIRECT:1,STORAGE:2,COPY_DST:4,COPY_SRC:8};
const [{Sim},w,p]=await Promise.all([import('../../src/gpu/sim.js'),import('../../src/gpu/wgsl/sim.js'),import('../../src/gpu/wgsl/particles.js')]);
assert.match(w.PARTICLES,/grainLatitude/);
assert.match(w.PARTICLES,/let kick=!flake/);
assert.match(w.GRANULAR,/room\*min/);
assert.match(w.GRANULAR,/facePull/);
for(const fx of [false,true]){
  const c=p.particleLookShader(fx,fx),v=p.particleDrawShader(fx,fx);
  assert.match(c,/atomicAdd\(&extraGrains/);
  assert.match(v,/grainVertex\(vi,ii\)/);
  if(fx)assert.match(c,/kind == 2 && pt.life<=9\./);
  assert.doesNotMatch(v,/\bdiscard;/);
}
const b=grainBuffer({createBuffer:v=>v,queue:{writeBuffer:(b,o,a)=>assert.deepEqual([...a],[4,0,4,0])}});
assert.equal(b.size,20+4*GRAIN_LIMIT);assert.equal(b.usage,15);
assert.equal(GRAIN_BATCH+1,10);
assert.equal(GRAIN_LIMIT*GRAIN_BATCH,18432);
const api=Object.create(Sim.prototype),calls=[];
const enc={copyBufferToBuffer:(...args)=>calls.push(args)};
const ids={size:4*(CARD_COMMAND+6+65536)};
api.countGrains(enc,ids);
assert.equal(calls.length,0);
api._pending={buf:2};api.probeBytes=256;api.censusBuf=3;
api.countGrains(enc,ids);
assert.equal(w.CENSUS_SLOTS,44); // 32 materials and four banks of live / bound / moving
const tail=api.probeBytes+4*w.CENSUS_SLOTS;
assert.deepEqual(calls,[[ids,4,2,256,4],[ids,16,2,320,4],
  [ids,4*(CARD_COMMAND+1),2,tail,16],[3,0,2,tail+4,4],[ids,ids.size-4,2,tail+8,4]]);
const commands=[];
const both=grainBuffer({createBuffer:v=>v,queue:{writeBuffer:(b,o,a)=>commands.push([o,...a])}},65536);
assert.equal(both.size,ids.size);
assert.deepEqual(commands,[[0,4,0,4,0],[4*CARD_COMMAND,4,0,0,0]]);
assert.equal(roofSnow(0,.1,-5,3,0,1,0,0),0);
assert(roofSnow(0,.1,-5,3,0,1,.7,0)>0);
for(const [temp,wind,hit,g] of [[10,0,0,1],[-8,35,0,1],[-8,3,1,1],[-8,1,0,-1]]) {
  const cover=roofSnow(1,.1,temp,wind,hit,g,1,0);assert(cover>=0&&cover<1);
}
globalThis.location.search='?dawn=1&packing=0&grains=0';
const off=await import('../../src/core/mobile.js?old');
assert(!off.packing&&!off.grains);
console.log('Packing, settling and companion draw budget checked.');
