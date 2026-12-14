// The sand and snow and ground state stages carry a second form of their shader with the neighbour loop written
// out (gpu/unroll.js); the simulation times both on the GPU's stopwatch while the game loads and keeps the faster
// (Sim._altRead). Here, against a mock GPU that records which pipeline each pass ran and a stopwatch that reports
// made-up times: the two forms take turns, each run's time goes to the form that ran, the faster is kept (the
// written-out one only when it saves a tenth), and without a stopwatch nothing changes.
// Run: node tools/tests/shader-forms.test.mjs
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const imp = p => import(pathToFileURL(path.join(root, p)).href);
const PLACE = 'prairie';
// ---- the mock GPU: records, does no work
const rec = { textures: [], pipelines: [], pipelinesSync: [], writeTexture: 0, writeBytes: 0, writeBuffer: 0, copies: 0, submits: 0, querySets: [], resolves: 0, stamps: 0 };
const resetRec = () => { rec.textures = []; rec.pipelines = []; rec.pipelinesSync = []; rec.writeTexture = 0; rec.writeBytes = 0; rec.writeBuffer = 0; rec.copies = 0; rec.submits = 0; rec.resolves = 0; rec.stamps = 0; };
globalThis.GPUBufferUsage = { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
globalThis.GPUTextureUsage = { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };
globalThis.GPUShaderStage = { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
globalThis.GPUMapMode = { READ: 1, WRITE: 2 };
class MockBuffer {}
globalThis.GPUBuffer = MockBuffer;
const wire = new Uint8Array(32 << 20);
const layoutObj = () => ({ label: 'layout' });
const pipeObj = d => ({ label: d.label, getBindGroupLayout: () => layoutObj() });
let ranPipes = [];
const passObj = d => { if (d && d.timestampWrites) rec.stamps++; return new Proxy({ setPipeline(p) { ranPipes.push(p.label); } }, { get: (o, k) => o[k] || (() => {}) }); };
// (time stamps: a query set holds made-up nanoseconds, a resolve puts them in the buffer, a copy carries them on)
let clockNs = 1000000n;
const encoder = () => new Proxy({
  copyTextureToTexture() { rec.copies++; },
  copyBufferToBuffer(a, ao, b, bo, size) { rec.copies++; if (a.store && b.store) new Uint8Array(b.store, bo, size).set(new Uint8Array(a.store, ao, size)); },
  copyTextureToBuffer() { rec.copies++; },
  resolveQuerySet(q, first, count, buf, off) { rec.resolves++; const t = new BigInt64Array(buf.store, off, count); for (let i = 0; i < count; i++) t[i] = q.at[first + i]; },
  clearBuffer() {}, beginComputePass: passObj, beginRenderPass: passObj, finish: () => ({}),
}, { get: (o, k) => o[k] || (() => {}) });
const querySet = d => {
  rec.querySets.push(d.label);
  // (stamps 0-1: the shifted copies, 3 ms; 2-3: the copies back, 5 ms)
  const at = []; for (let i = 0; i < d.count; i++) at.push(clockNs + BigInt([0, 3e6, 4e6, 9e6][i % 4] || 0));
  clockNs += 10000000n;
  return { ...d, at, destroy() { this.destroyed = true; } };
};
const device = {
  features: new Set(['timestamp-query']), createQuerySet: querySet,
  limits: { maxSampledTexturesPerShaderStage: 16, maxStorageTexturesPerShaderStage: 4, maxStorageBuffersPerShaderStage: 8, maxUniformBuffersPerShaderStage: 12, maxSamplersPerShaderStage: 16 },
  createTexture(d) { rec.textures.push(d.label); const t = { ...d, format: d.format, destroy() {}, createView: () => ({ label: d.label }) }; return t; },
  createBuffer(d) {
    // (small buffers keep what is put in them, for the time stamps; the rest hand back zeros)
    const store = d.size <= 4096 ? new ArrayBuffer(d.size) : null;
    return Object.assign(new MockBuffer(), { size: d.size, label: d.label, store, destroy() {}, mapAsync: async () => {}, getMappedRange: () => store ? store.slice(0) : new ArrayBuffer(d.size), unmap() {} });
  },
  createSampler: () => ({}), createBindGroupLayout: layoutObj, createPipelineLayout: layoutObj, createBindGroup: () => ({}),
  createShaderModule: d => ({ label: d.label, getCompilationInfo: async () => ({ messages: [] }) }),
  createComputePipeline(d) { rec.pipelinesSync.push(d.label); return pipeObj(d); },
  createComputePipelineAsync: async d => { rec.pipelines.push(d.label); return pipeObj(d); },
  createRenderPipeline: d => pipeObj(d), createRenderPipelineAsync: async d => pipeObj(d),
  createCommandEncoder: encoder, pushErrorScope() {}, popErrorScope: async () => null,
  queue: {
    // (Chrome's page copies the bytes into memory it shares with the GPU process: that copy is page work, kept here)
    writeTexture(dst, data) { rec.writeTexture++; rec.writeBytes += data.byteLength; wire.set(new Uint8Array(data.buffer, data.byteOffset, Math.min(data.byteLength, wire.length))); },
    writeBuffer() { rec.writeBuffer++; }, submit() { rec.submits++; }, onSubmittedWorkDone: async () => {},
  },
};


const place = await imp(`src/world/places/${PLACE}.js`);
const { buildView, homeView } = await imp('src/world/build.js');
const { GameMap } = await imp('src/world/map.js');
const { Sim } = await imp('src/gpu/sim.js');
const hv = homeView(place.meta);
const map = new GameMap({ meta: place.meta, ...buildView(place, hv, 7, 64, false) });
map.world = { size: place.meta.world, x0: hv.x0, z0: hv.z0, coarse: null };

async function loaded() {
  const sim = new Sim({ device });
  await sim.load(map, () => {});
  sim.writeUniforms = () => {};           // (the uniforms are not what is tested here)
  return sim;
}
const sim = await loaded();
assert.deepStrictEqual([...sim.alts.keys()].sort(), ['ground state', 'sand and snow'], 'both stages have a second form');
assert.ok(rec.pipelines.some(l => /sand and snow x\d.* written out/.test(l)) && rec.pipelines.some(l => /ground state x\d.* written out/.test(l)), 'the written-out forms were compiled');

// a stopwatch like GpuTimer: the result of a frame comes back one frame later, with its note
const n = sim.stages.length;
const timer = { ran: new Uint8Array(n), ms: new Float32Array(n), ranDone: new Uint8Array(n), note: 0, noteDone: 0, frame: 0,
  compute(i) { this.ran[i] = 1; return {}; } };
const slot = name => sim.sets[0].findIndex(st => st.name === name);
const S = slot('sand and snow'), Gs = slot('ground state');
// made-up times a run: the written-out sand twice as fast, the written-out ground state only 5 % faster
const cost = { [S]: [8.6, 4.3], [Gs]: [2.6, 2.47] };
const ranWith = [];
for (let f = 0; f < 60; f++) {
  timer.ran.fill(0); timer.note = 0; ranPipes = [];
  sim.step(encoder(), {}, timer);
  const sandB = ranPipes.some(l => /^sand and snow .*written out/.test(l)), sandA = ranPipes.some(l => /^sand and snow x\d(\.\d)?$/.test(l));
  if (sandA || sandB) ranWith.push(sandB ? 'b' : 'a');
  // the result of this frame arrives before the next one
  for (const k of [S, Gs]) { timer.ms[k] = timer.ran[k] ? cost[k][timer.note & sim.alts.get(sim.stages[k].name).bit ? 1 : 0] : 0; }
  timer.ranDone.set(timer.ran); timer.noteDone = timer.note; timer.frame = f + 1;
}
const sand = sim.alts.get('sand and snow'), gr = sim.alts.get('ground state');
assert.strictEqual(sand.use, 'b', 'the faster written-out sand and snow is kept');
assert.strictEqual(gr.use, 'a', 'the ground state keeps its loop: 5 % is not worth a change');
assert.ok(Math.abs(sand.ma - 8.6) < 1e-3 && Math.abs(sand.mb - 4.3) < 1e-3, 'each form got its own times');
assert.ok(ranWith.slice(0, 8).includes('a') && ranWith.slice(0, 8).includes('b'), 'the two forms took turns: ' + ranWith.slice(0, 8).join(''));
assert.ok(ranWith.slice(-5).every(x => x === 'b'), 'after the trial only the kept form runs');
assert.ok(/sand and snow loop written out \(a run: loop 8\.60 ms, written out 4\.30 ms/.test(sim.altText()), sim.altText());

// without a stopwatch: no trial, the loop as before
const sim2 = await loaded();
ranPipes = [];
for (let f = 0; f < 12; f++) sim2.step(encoder(), {}, null);
assert.ok(!ranPipes.some(l => /written out/.test(l)), 'no stopwatch: the loop form only');
assert.ok(/not timed yet/.test(sim2.altText()));
console.log('shader forms: ok;', sim.altText());

// Every switch form of the ground rounds' shaders (?memory, ?drift, ?slopes, ?powerground, ?wetsand, ?avalanche, alone
// and together) defines every function it calls: each form is its own module load, so each is its own process.
{
  const { execFileSync } = await import('node:child_process');
  const here = new URL('../../src/gpu/wgsl/sim.js', import.meta.url).href;
  const forms = ['', '?memory=0', '?drift=0', '?slopes=0', '?powerground=0', '?wetsand=0', '?avalanche=0', '?memory=0&powerground=1',
    '?memory=0&drift=0&slopes=0&powerground=0&wetsand=0&avalanche=0', '?memory=0&drift=0&slopes=0', '?slopes=0&powerground=0'];
  const probe = `globalThis.location = { search: process.argv[1] };
    const m = await import(process.argv[2]); const bad = [];
    for (const [k, v] of Object.entries(m)) { if (typeof v !== 'string' || !/fn /.test(v)) continue;
      const code = v.replace(/\\/\\*[\\s\\S]*?\\*\\//g, '').replace(/\\/\\/.*$/gm, '');
      const defined = new Set([...code.matchAll(/\\bfn (\\w+)\\(/g)].map(x => x[1]));
      for (const f of ['thawStep', 'frozenOf', 'craterAt', 'craterLay', 'craterPass', 'craterLipScale', 'avSpeed', 'owenFlux', 'loadEq', 'relaxOf', 'heavyAt', 'tanSand'])
        if (new RegExp('(?<!fn )\\\\b' + f + '\\\\(').test(code) && !defined.has(f)) bad.push(k + ':' + f); }
    console.log(JSON.stringify(bad));`;
  for (const q of forms) {
    const bad = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', probe, q, here], { encoding: 'utf8' }).trim().split('\n').pop());
    assert.deepStrictEqual(bad, [], `every function called is defined in form "${q || 'default'}"`);
  }
  console.log('shader forms: every switch form defines what it calls (' + forms.length + ' forms)');
}
