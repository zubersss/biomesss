import assert from 'node:assert/strict';

globalThis.location = { search: '?dawn=1&grainwork=1' };
const [{particlePipelines, grainPipeline}, {PARTICLES, splitParticles, basicParticles, POWDER, directBankShader}] = await Promise.all([
  import('../../src/gpu/particle-pipeline.js'), import('../../src/gpu/wgsl/sim.js')
]);

const [move, spawn] = splitParticles();
assert.match(move, /alive: ride/);
assert.doesNotMatch(move, /may be born: look/);
assert.match(spawn, /may be born: look/);
assert.doesNotMatch(spawn, /alive: ride|atomicAdd\(&census/);
assert.match(move, /select\(-1.0, life/);
assert.match(spawn, /pt.life == -1.0/);

const phone = Object.assign(new Error('CreateComputePipelines failed with VK_ERROR_UNKNOWN'),
  { name: 'GPUPipelineError', reason: 'internal' });
async function trial(start, refusals, expected, order) {
  const seen = [], warnings = [];
  const result = await particlePipelines(start, PARTICLES, async (suffix, code) => {
    const label = suffix.trim() || 'single';
    seen.push(label);
    assert.equal(code, {single: PARTICLES, move, spawn, basic: basicParticles()}[label]);
    if (refusals.includes(label)) throw phone;
    return label;
  }, (_, error) => warnings.push(error));
  assert.deepEqual(seen, order);
  assert.equal(result.route, expected);
  assert.equal(result.pipeline, expected === 'split' ? 'move' : expected === 'off' ? null : expected);
  assert.equal(result.spawn, expected === 'split' ? 'spawn' : undefined);
  assert.equal(warnings.length, refusals.length);
}
await trial('single', [], 'single', ['single']);
await trial('single', ['single'], 'split', ['single','move','spawn']);
await trial('split', [], 'split', ['move','spawn']);
await trial('split', ['move'], 'basic', ['move','basic']);
await trial('split', ['spawn'], 'basic', ['move','spawn','basic']);
await trial('split', ['spawn','basic'], 'off', ['move','spawn','basic']);
await trial('basic', [], 'basic', ['basic']);
// The grain fallback must keep the banked pool, even on the basic
// particle path. Only retry native pipeline failures.
assert.match(POWDER,/var<workgroup> heightA/);
assert.match(POWDER,/fn grainStamp/);
assert.doesNotMatch(directBankShader(false),/grainStamp|heightA|heightB/);
const {powderDraw}=await import('../../src/gpu/wgsl/powder.js');
assert.match(powderDraw(''),/grainPosition\(p,F.grainStep/);
assert.doesNotMatch(powderDraw('',false,false),/grainPosition|F\.grainStep/);
assert.doesNotMatch(directBankShader(),/heightA|heightB/);
assert.match(directBankShader(),/let h=bil\(tH,w.xy\).x/);
const tries=[];
const fallback=await grainPipeline(true,async shared=>{
  tries.push(shared);
  if(shared)throw phone;
  return directBankShader();
},()=>{});
assert.deepEqual(tries,[true,false]);
assert.equal(fallback.pipeline,directBankShader());
assert.equal(fallback.optimized,false);
for(const enabled of [true,false]){
  const compiled=[];
  const selected=await grainPipeline(enabled,async flag=>compiled.push(flag));
  assert.deepEqual(compiled,[enabled]);
  assert.equal(selected.optimized,enabled);
}
for (const err of [new Error('shader error'), Object.assign(new Error('binding mismatch'),
  {name: 'GPUPipelineError', reason: 'validation'})]) {
  await assert.rejects(particlePipelines('single', PARTICLES, async () => {throw err;}), error => error === err);
  await assert.rejects(grainPipeline(true,async () => {throw err;}), error => error === err);
}

Object.defineProperty(globalThis, 'navigator', {value: {userAgent:'Android'}, configurable:true});
const mode = async search => {
  globalThis.location.search = search;
  return (await import('../../src/core/mobile.js?' + search)).particlePath;
};
assert.equal(await mode('dawn=1'), 'split');
assert.equal(await mode('particlepath=basic'), 'basic');
assert.equal(await mode('particlepath=single'), 'single');
assert.equal(await mode('particlepath=bad'), 'split');
for(const [params,enabled] of [['',false],['&grainwork=0',false],['&grainwork=1',true],['&grainwork=1&grainmotion=0',false]]) {
  globalThis.location.search = '?dawn=1&v=1226' + params;
  assert.equal((await import('../../src/core/mobile.js' + location.search)).grainWork,enabled);
}
