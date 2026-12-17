import assert from 'node:assert/strict';

globalThis.location = { search: '?dawn=1' };
const [{particlePipelines}, {PARTICLES, splitParticles, basicParticles}] = await Promise.all([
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
for (const err of [new Error('shader error'), Object.assign(new Error('binding mismatch'),
  {name: 'GPUPipelineError', reason: 'validation'})]) {
  await assert.rejects(particlePipelines('single', PARTICLES, async () => {throw err;}), error => error === err);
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
