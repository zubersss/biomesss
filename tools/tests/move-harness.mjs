// The window move's page work, timed in plain node with a mock GPU (no browser, no phone): the prairie's home window
// is built as the game builds it, the simulation is loaded against a device that only records what it is asked to do
// (textures made, bytes written, copies, pipelines), the tiles round the window are built, and the window is moved
// back and forth (east, west, south, north, ...) as followWindow does: the prepare frame, then on the move frame
// stream.move and engine.shift (sim.shift with every makeRect and writeRect timed per field, the ground kinds,
// flowers.shift). Prints ms per part for every move, the cold first move and the warm average, and what the GPU
// was asked for on the move frame.
//
// Run: node tools/tests/move-harness.mjs [--from <folder with src/>] [--moves 12] [--place prairie] [--quiet] [--check] [--noahead] [--nowarm]
// (--from: time another copy of the sources, e.g. a worktree of the commit before, for before/after numbers;
//  --check: also compares, byte for byte, the map's arrays after every move, every strip written to the GPU and
//  the flowers' grown blocks with what the old way of moving (all at once) gives; exits 1 on any difference;
//  --noahead: nothing worked out ahead, all of it on the move frame: the fallback, and makeRect's own cost;
//  --plantprep: spread the plant rebuild across the same frames as the other preparation;
//  --nowarm: skip the harness's warm-up (stream.warm and sim.warmMove), for before/after)
// The mock device offers 'timestamp-query' and makes up time stamps (3 ms shifted, 5 ms back), so the move's copy
// timing (sim.moveCopyMs, read back after the move) runs here too.
//
// Node here runs about 2-4x faster than the phone's page thread; the numbers are for comparing, not phone ms.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const root = path.resolve(opt('from', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')));
const MOVES = +opt('moves', 12), PLACE = opt('place', 'prairie'), quiet = args.includes('--quiet'), CHECK = args.includes('--check'), NOAHEAD = args.includes('--noahead'), NOWARM = args.includes('--nowarm');
const AHEAD_MS = +opt('ahead', 2);       // page work a frame for the work ahead of the move (as main.js AHEAD_MS)
const imp = p => import(pathToFileURL(path.join(root, p)).href);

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
const passObj = d => { if (d && d.timestampWrites) rec.stamps++; return new Proxy({}, { get: () => () => {} }); };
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

// ---- the world: the home window and the tiles round it
const place = await imp(`src/world/places/${PLACE}.js`);
const { buildView, homeView } = await imp('src/world/build.js');
const { view, STEP } = await imp('src/world/region.js');
const { GameMap } = await imp('src/world/map.js');
const { WorldStream, TILE_CELLS } = await imp('src/world/stream.js');
const { Sim } = await imp('src/gpu/sim.js');
const { Engine } = await imp('src/gpu/engine.js');
const { Flowers } = await imp('src/gpu/flowers.js');
if (!place.meta.world) throw new Error(PLACE + ' is not a world');
let t = performance.now();
const hv = homeView(place.meta);
const map = new GameMap({ meta: place.meta, ...buildView(place, hv, 7, 64, false) });
map.world = { size: place.meta.world, x0: hv.x0, z0: hv.z0, coarse: null };
const say = s => { if (!quiet) console.log(s); };
say(`${PLACE} home window built in ${(performance.now() - t).toFixed(0)} ms (sources from ${root})`);
const stream = new WorldStream(map.meta, hv.x0, hv.z0, () => ({ postMessage() {}, terminate() {} }));
stream.workers = [];                       // (the tiles are built here, as they are needed)
const CH = ['ground', 'layers', 'soil', 'paint', 'ice', 'bloom', 'bloomKind', 'tall', 'damp'];
const tileFor = (ti, tj) => {
  let tile = stream.tile(ti, tj);
  if (tile && tile.state === 'ready') return;
  const d = buildView(place, view(ti * STEP, tj * STEP, TILE_CELLS, stream.cell), 7, 64, false), data = {};
  for (const k of CH) if (d[k]) data[k] = d[k];
  data.sources = d.sources || []; data.plants = d.plants || null;
  stream.tiles.set(ti + ',' + tj, { ti, tj, state: 'ready', data, used: 1e9, pri: 0 });
};

// ---- the simulation, loaded against the mock
const sim = new Sim({ device });
t = performance.now();
await sim.load(map, () => {});
// (anything the package makes behind the loading screen is made by now: load is awaited before play)
say(`sim loaded in ${(performance.now() - t).toFixed(0)} ms; pipelines made with the async call: ${rec.pipelines.length}, sync: ${rec.pipelinesSync.length}`);
const afterLoad = { scratch: Object.keys(sim.scratch || {}), moveRes: Object.keys(sim._moveRes || {}) };
// a warm-up of the move's slow first runs (WorldStream.warm, Sim.warmMove), so the first moves' numbers are steadier
// (the game does not run it: it saves about 2 ms once and would cost 0.1-0.5 s of every world's loading on the phone)
let warmMs = null;
if (!NOWARM && typeof stream.warm === 'function') {
  const t0 = performance.now(); stream.warm(map); if (typeof sim.warmMove === 'function') sim.warmMove(); warmMs = performance.now() - t0;
  say(`warm-up (stream.warm + sim.warmMove): ${warmMs.toFixed(0)} ms`);
}
resetRec();

// timing of sim.makeRect / writeRect per field
const acc = {};
const add = (k, ms) => { acc[k] = (acc[k] || 0) + ms; };
for (const m of ['makeRect', 'writeRect']) {
  const orig = sim[m];
  sim[m] = function (...a) { const t0 = performance.now(), r = orig.apply(this, a); add(m === 'makeRect' ? 'makeRect ' + a[0] : 'writeRect', performance.now() - t0); return r; };
}

// (--check) what writeRect is given during a move, and the old ways of moving, for comparing
const written = [], bad = [];
if (CHECK) {
  const orig = sim.writeRect, texName = new Map();
  for (const f of Object.values(sim.fields)) for (const tx of f.tex) texName.set(tx, f.name);
  for (const st of sim.stills) texName.set(st.tex, st.name);
  sim.writeRect = function (tex, fn, depth, bytes, data, r) { written.push({ name: texName.get(tex), r: { ...r }, data: data && data.slice() }); return orig.call(this, tex, fn, depth, bytes, data, r); };
}
const sameBytes = (a, b) => {
  if (!a || !b) return !a && !b;
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
};
const { shiftArray } = await imp('src/world/stream.js');
const CHS = { ground: 1, layers: 4, soil: 4, paint: 4, ice: 1, bloom: 1, bloomKind: 1, tall: 1, damp: 1 };
function oldMove(m, x0, z0) {         // stream.move as it was (build 231), on the arrays of m
  const n = stream.n, di = (x0 - stream.x0) / stream.cell, dj = (z0 - stream.z0) / stream.cell;
  for (const [k, ch] of Object.entries(CHS)) { const a = m[k]; if (a) shiftArray(a, n, ch, di, dj); }
  shiftArray(m.cover, n, 1, di, dj);
  for (const [ti, tj] of stream._incoming(x0, z0)) {
    const d = stream.tile(ti, tj).data, ci = (ti * STEP - x0) / stream.cell, cj = (tj * STEP - z0) / stream.cell;
    for (const [k, ch] of Object.entries(CHS)) { const a = m[k], b = d[k]; if (!a || !b) continue; for (let j = 0; j < TILE_CELLS; j++) a.set(b.subarray(j * TILE_CELLS * ch, (j + 1) * TILE_CELLS * ch), ((cj + j) * n + ci) * ch); }
    for (let j = 0; j < TILE_CELLS; j++) for (let i = 0; i < TILE_CELLS; i++) { const k = (cj + j) * n + ci + i; m.cover[k] = m.layers[k * 4] + m.layers[k * 4 + 1] + (m.ice ? m.ice[k] : 0); }
  }
}
function oldFlowersShift(fl, dx, dz) {    // flowers.shift as it was, on a copy
  const nb = fl.nb, g = fl.grown, di = Math.round(dx / fl.block), dj = Math.round(dz / fl.block), o = new Uint8Array(g.length);
  for (let j = 0; j < nb; j++) for (let i = 0; i < nb; i++) { const si = i + di, sj = j + dj; if (si >= 0 && sj >= 0 && si < nb && sj < nb) o[j * nb + i] = g[sj * nb + si]; }
  return o;
}

// a stand-in engine with the real shift(), the real flowers, and the parts this package does not own stubbed
const flowers = Object.create(Flowers.prototype);
flowers.block = 12; flowers.nb = Math.ceil(map.size / flowers.block); flowers.grown = new Uint8Array(flowers.nb * flowers.nb);
for (let k = 0; k < flowers.grown.length; k++) flowers.grown[k] = (k * 2654435761 >>> 27) & 3;
const eng = Object.create(Engine.prototype);
Object.assign(eng, { map, sim, device, paintTex: device.createTexture({ label: 'ground kinds', size: [map.n, map.n], format: 'rgba8unorm' }),
  worldPos: [hv.x0, hv.z0, 0], lod: { setWindow() {} }, plants: { reload() {} }, flowers, folk: { shift() {} } });
const timed = (k, fn) => { const t0 = performance.now(), r = fn(); add(k, performance.now() - t0); return r; };
const wrap = (obj, m, k) => { const orig = obj[m]; obj[m] = function (...a) { return timed(k, () => orig.apply(this, a)); }; };
wrap(flowers, 'shift', 'flowers.shift');
wrap(sim, '_shiftParticles', 'sim._shiftParticles');
wrap(sim, 'shift', 'sim.shift');

// the moves: as followWindow makes them (prepare on one frame, the work ahead over the next, keepReady, the move)
const pattern = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const rows = [], aheadFrames = [];
// (all the tiles the moves need, built first: in the game workers build them, off the page thread)
{ const x0 = stream.x0, z0 = stream.z0; let x = x0, z = z0;
  for (let m = 0; m < MOVES; m++) { const [a, b] = pattern[m % pattern.length]; const wx = x + a * STEP, wz = z + b * STEP; stream.x0 = x; stream.z0 = z; for (const [ti, tj] of stream._incoming(wx, wz)) tileFor(ti, tj); x = wx; z = wz; }
  stream.x0 = x0; stream.z0 = z0; }
await new Promise(r => setTimeout(r, 50));
for (let m = 0; m < MOVES; m++) {
  const [a, b] = pattern[m % pattern.length], wx = stream.x0 + a * STEP, wz = stream.z0 + b * STEP;
  for (const [ti, tj] of stream._incoming(wx, wz)) tileFor(ti, tj);
  if (!stream.ready(wx, wz)) throw new Error('tiles not ready');
  const pre0 = performance.now(); stream.prepare(map, wx, wz, args.includes('--plantprep')); const prepMs = performance.now() - pre0;
  // the frames between prepare and the move, as followWindow makes them (when the sources have them)
  let between = 0, betweenMax = 0, betweenN = 0;
  const tick = () => {
    if (typeof stream.ahead !== 'function' || NOAHEAD) return true;
    const t0 = performance.now(), until = t0 + AHEAD_MS;
    const done = stream.ahead(map, wx, wz, until) && sim.shiftAhead(stream.next, wx - stream.x0, wz - stream.z0, until);
    const d = performance.now() - t0; between += d; betweenMax = Math.max(betweenMax, d); betweenN++; if (m > 0) aheadFrames.push(d); return done;
  };
  // (--check, every other move: a few frames of a job that is then given up, its half-built arrays used again)
  if (CHECK && typeof stream.ahead === 'function' && m % 2) { const decoy = Object.assign(Object.create(Object.getPrototypeOf(map)), map); for (let f = 0; f < 3; f++) stream.ahead(decoy, wx, wz, 0); }
  for (let f = 0; f < 1000 && !tick(); f++);
  // keepReady last (the frame that finished the work ahead does not move; then a census, a frame or two)
  let k = 0; while (!sim.keepReady(wx, wz)) { await new Promise(r => setTimeout(r, 0)); if (++k > 100) throw new Error('keepReady never ready'); }
  // (--check: the old way, all at once, on copies)
  let ref = null;
  if (CHECK) {
    ref = { arrays: {}, grown: oldFlowersShift(flowers, wx - stream.x0, wz - stream.z0) };
    if(args.includes('--plantprep')){
      const pre=stream.prepared;
      ref.plants=stream.prepare(map,wx,wz).plants;
      stream.prepared=pre;
    }
    const copy = {}; for (const k of [...CH, 'cover']) if (map[k]) copy[k] = map[k].slice();
    oldMove(copy, wx, wz); ref.arrays = copy;
    written.length = 0;
  }
  for (const key of Object.keys(acc)) delete acc[key];
  resetRec();
  const t0 = performance.now();
  const [dx, dz] = timed('stream.move', () => stream.move(map, wx, wz));
  map.world.x0 = stream.x0; map.world.z0 = stream.z0;
  timed('engine.shift', () => eng.shift(dx, dz));
  const total = performance.now() - t0;
  if (CHECK) {
    for (const [k, a] of Object.entries(ref.arrays)) if (!sameBytes(a, map[k])) bad.push(`move ${m}: map.${k} differs from the old way`);
    if (!sameBytes(ref.grown, flowers.grown)) bad.push(`move ${m}: flowers' grown blocks differ`);
    if(ref.plants){
      const pl=map.plants;
      if(!sameBytes(ref.plants.data,pl.data)||ref.plants.kinds.length!==pl.kinds.length||
          ref.plants.kinds.some((k,i)=>pl.kinds[i]?.name!==k.name||!sameBytes(k.chunks,pl.kinds[i].chunks)))
        bad.push(`move ${m}: plant data or chunk order differs`);
    }
    // every strip written as makeRect gives it now, from the moved map (the old way worked them out after the move)
    const want = new Map(); for (const it of sim._shiftList(dx, dz)) want.set(it.name + ' ' + JSON.stringify(it.r), it);
    let n = 0;
    for (const w of written) {
      const it = want.get(w.name + ' ' + JSON.stringify(w.r)); if (!it) continue;
      n++; const fresh = sim.makeRect.call(Object.assign(Object.create(Object.getPrototypeOf(sim)), sim), it.name, it.fn, it.depth, it.r);
      if (!sameBytes(fresh, w.data)) bad.push(`move ${m}: strip ${w.name} ${JSON.stringify(w.r)} differs`);
    }
    if (n !== want.size) bad.push(`move ${m}: ${want.size} strips expected, ${n} seen`);
  }
  const mk = Object.entries(acc).filter(([k2]) => k2.startsWith('makeRect')).reduce((s, [, v]) => s + v, 0);
  // (the copy timing, read back a moment after the move, as the game reads it a few frames later)
  const seq0 = sim.moveCopySeq; await new Promise(r => setTimeout(r, 0));
  const copyMs = sim.moveCopySeq !== seq0 && sim.moveCopyMs ? sim.moveCopyMs.slice() : null;
  rows.push({ move: m, dir: a ? (a > 0 ? 'east' : 'west') : b > 0 ? 'south' : 'north', total, prepMs, between, betweenMax, betweenN, makeRect: mk, copyMs, parts: { ...acc }, gpu: { ...rec, textures: rec.textures.slice(), pipelinesSync: rec.pipelinesSync.slice() } });
  say(`move ${m} ${rows[m].dir}: ${total.toFixed(1)} ms on the move frame (makeRect ${mk.toFixed(1)}, stream.move ${acc['stream.move'].toFixed(1)}, writeRect ${(acc.writeRect || 0).toFixed(1)}, flowers.shift ${(acc['flowers.shift'] || 0).toFixed(2)}); prepare frame ${prepMs.toFixed(1)} ms` +
    (betweenN ? `; ahead: ${betweenN} frames, max ${betweenMax.toFixed(1)} ms, total ${between.toFixed(1)} ms` : ''));
}

const warm = rows.slice(1), avg = f => warm.reduce((s, r) => s + f(r), 0) / Math.max(1, warm.length), mx = f => Math.max(...warm.map(f));
const parts = {};
for (const r of warm) for (const [k, v] of Object.entries(r.parts)) parts[k] = (parts[k] || 0) + v / warm.length;
console.log(`\n== ${PLACE}, ${MOVES} moves (${root})`);
console.log(`cold first move: ${rows[0].total.toFixed(1)} ms (makeRect ${rows[0].makeRect.toFixed(1)}); textures made on it: ${rows[0].gpu.textures.join(', ') || 'none'}; sync pipelines: ${rows[0].gpu.pipelinesSync.join(', ') || 'none'}`);
console.log(`warm moves: move frame mean ${avg(r => r.total).toFixed(1)} ms, max ${mx(r => r.total).toFixed(1)}; makeRect mean ${avg(r => r.makeRect).toFixed(1)} ms; prepare frame mean ${avg(r => r.prepMs).toFixed(1)}, max ${mx(r => r.prepMs).toFixed(1)}` +
  (rows[0].betweenN ? `; frames ahead of the move: max ${mx(r => r.betweenMax).toFixed(1)} ms each, ${avg(r => r.betweenN).toFixed(0)} frames` : ''));
if (aheadFrames.length) { const a = aheadFrames.slice().sort((x, y) => x - y), q = f => a[Math.min(a.length - 1, Math.floor(f * a.length))].toFixed(1);
  console.log(`frames ahead of the move (warm, ${a.length}): median ${q(0.5)} ms, 90% ${q(0.9)}, 99% ${q(0.99)}, max ${a[a.length - 1].toFixed(1)}`); }
console.log('warm mean per part (ms):');
for (const [k, v] of Object.entries(parts).sort((x, y) => y[1] - x[1])) console.log(`  ${k.padEnd(22)} ${v.toFixed(2)}`);
const first = rows.slice(0, 3);
console.log(`first three moves${warmMs === null ? ' (no warm-up)' : ` (after a ${warmMs.toFixed(0)} ms warm-up)`}: prepare frames ${first.map(r => r.prepMs.toFixed(1)).join(', ')} ms; ` +
  `frames ahead max ${first.map(r => r.betweenMax.toFixed(1)).join(', ')} ms; move frames ${first.map(r => r.total.toFixed(1)).join(', ')} ms`);
const cm = rows.filter(r => r.copyMs);
console.log(`move copy timing (sim.moveCopyMs, mock stamps): ${cm.length} of ${rows.length} moves read back` + (cm.length ? `, last ${cm[cm.length - 1].copyMs.map(v => v.toFixed(1)).join(' ms shifted, ')} ms back; query sets made ${rec.querySets.length}` : ''));
const g = rows[rows.length - 1].gpu;
console.log(`move frame GPU calls (last move): ${g.writeTexture} writeTexture, ${(g.writeBytes / 1e6).toFixed(2)} MB; ${g.copies} copies; ${g.submits} submits; textures made ${g.textures.length}; time stamps ${g.stamps}, resolves ${g.resolves}`);
console.log(`after load: sim.scratch [${afterLoad.scratch.join(', ')}], sim._moveRes [${afterLoad.moveRes.join(', ')}]`);
const late = [...new Set(rows.flatMap(r => r.gpu.pipelinesSync))];
console.log(`sync pipelines made during the moves: ${late.join(', ') || 'none'}`);
if (CHECK) { console.log(bad.length ? `CHECK FAILED:\n  ${bad.slice(0, 20).join('\n  ')}` : `check: every move's arrays, strips and flowers are byte-identical to the old way`); process.exit(bad.length ? 1 : 0); }
