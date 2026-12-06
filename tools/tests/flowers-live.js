// How much of the flowers' and the grass's vertex work is wasted: per draw (square and kind), the instances it hands
// to the GPU, how many of them are live (scale > 0 and of the draw's kind) and how many dead, and the vertex
// invocations (index count x instances) of each. Read back from the simulation's three instance buffers on the very
// frame that was drawn. Also: no pipeline or shader module may be made during play (30 frames counted), and the
// air pass's timer slot.
// node tools/phys.cjs tools/tests/flowers-live.js --url "?place=prairie&nogov&nofolk" --out shots/fl.png --w 1204 --h 540
// (?views=start,daisies,...: the views of tools/tests/still-ab.js; ?frames=4 frames per view)
const prm = new URLSearchParams(location.search), id = g.map.meta.id, st = g.map.meta.start, sy = g.map.meta.startYaw || 0;
const VIEWS = {
  prairie: { start: [1536, 1560, 0.785, 0.08, 6.2, 0], daisies: [1350, 1364, -0.75, 0.08, 7.0, 0], dandelions: [1752, 1662, 2.03, 0.08, 7.0, 0],
    h60: [st[0], st[1], sy, 0.3, 24, 60] },
};
const views = VIEWS[id] || { start: [st[0], st[1], sy, 0.08, 6.2, 0] };
const only = (prm.get('views') || '').split(',').filter(Boolean), frames = +(prm.get('frames') || 4);
const E = g.engine, F = E.flowers, sim = E.sim, device = E.device, out = {};

// ---- 1. nothing made during play: wrap every way to make a pipeline or a shader module, run 30 frames
const made = { createRenderPipeline: 0, createRenderPipelineAsync: 0, createComputePipeline: 0, createComputePipelineAsync: 0, createShaderModule: 0 };
const orig = {};
for (const n in made) { orig[n] = device[n]; device[n] = function (...a) { made[n]++; return orig[n].apply(this, a); }; }
await h.show(30);
for (const n in made) device[n] = orig[n];
out.madeDuringPlay = made;
out.timer = E.timer ? { names: E.timer.names || null, air: E._tAir, airName: E.timer.names ? E.timer.names[E._tAir] : null } : { none: 'no timestamp-query here', airSlotWouldBe: sim.stages.length + 6 };

// ---- 2. a copy of a storage buffer that cannot be copied itself (the instance buffers are STORAGE | VERTEX only)
const COPY = `@group(0) @binding(0) var<storage, read> src : array<vec4u>;
@group(0) @binding(1) var<storage, read_write> dst : array<vec4u>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id : vec3u) { let i = id.x + id.y * 65535u * 64u; if (i < arrayLength(&src)) { dst[i] = src[i]; } }`;
const mod = device.createShaderModule({ code: COPY });
const pipe = device.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } });
async function readBuf(buf) {
  const size = buf.size;
  const dst = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const rd = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const bg = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: buf } }, { binding: 1, resource: { buffer: dst } }] });
  const enc = device.createCommandEncoder(); const cp = enc.beginComputePass();
  cp.setPipeline(pipe); cp.setBindGroup(0, bg); cp.dispatchWorkgroups(Math.ceil(size / 16 / 64)); cp.end();
  enc.copyBufferToBuffer(dst, 0, rd, 0, size); device.queue.submit([enc.finish()]);
  await rd.mapAsync(GPUMapMode.READ); const a = new Float32Array(rd.getMappedRange().slice(0)); rd.unmap(); dst.destroy(); rd.destroy();
  return a;
}

// ---- 3. the flowers' draws of one frame, as made
const meshVerts = F.mesh.map((m, k) => (k + 1 < F.mesh.length ? F.mesh[k + 1].base : F.vb.size / 40) - m.base);
let rec = null, slot1 = null;
const sv = GPURenderPassEncoder.prototype.setVertexBuffer, di = GPURenderPassEncoder.prototype.drawIndexed;
const fd = F.draw;
F.draw = function (pass, show) {
  rec = [];
  pass.setVertexBuffer = function (s, b, ...r) { if (s === 1) slot1 = b; return sv.call(this, s, b, ...r); };
  pass.drawIndexed = function (ic, n = 1, fi = 0, bv = 0, first = 0) { rec.push({ buf: slot1, ic, n, fi, first }); return di.call(this, ic, n, fi, bv, first); };
  try { return fd.call(this, pass, show); } finally { delete pass.setVertexBuffer; delete pass.drawIndexed; }
};
const names = new Map([[sim.flowerBuf, 'small'], [sim.giantBuf, 'giants'], [sim.grassBuf, 'grass']]);
const KIND = ['small', 'dandelion', 'daisy', 'sunflower', 'grass'], DETAIL = ['near', 'mid', 'far'];

g.pause(true); await new Promise(r => setTimeout(r, 300));
for (const [name, v] of Object.entries(views)) {
  if (only.length && !only.includes(name)) continue;
  const [x, z, yaw, pitch, dist, H] = v;
  E.sim.reset(); E.time = 0; E.frameNo = 0; g.world.time = 0;
  h.look(x, z, yaw, pitch, dist);
  if (H > 0) { g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true; }
  g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  g.scene.dt = 1 / 30;
  for (let i = 0; i < frames; i++) { rec = null; E.frame(g.scene); await device.queue.onSubmittedWorkDone(); }
  await window.__shot(name);
  const draws = rec || [];
  const data = new Map();
  for (const d of draws) if (d.buf && !data.has(d.buf)) data.set(d.buf, await readBuf(d.buf));
  const per = {}, tot = { inst: 0, live: 0, dead: 0, vLive: 0, vDead: 0, draws: draws.length };
  for (const d of draws) {
    const mk = F.mesh.findIndex(m => m.first === d.fi); const kind = Math.floor(mk / 3), detail = mk % 3;
    const a = data.get(d.buf); let live = 0;
    for (let i = d.first; i < d.first + d.n; i++) { const o = i * 16; if (a[o + 3] > 0 && Math.floor(a[o + 14]) === kind) live++; }
    const key = `${names.get(d.buf)}:${KIND[kind]}:${DETAIL[detail]}`;
    const p = per[key] || (per[key] = { draws: 0, inst: 0, live: 0, dead: 0, vLive: 0, vDead: 0, idxPerInst: d.ic, vertsPerInst: meshVerts[mk] });
    p.draws++; p.inst += d.n; p.live += live; p.dead += d.n - live; p.vLive += live * d.ic; p.vDead += (d.n - live) * d.ic;
    tot.inst += d.n; tot.live += live; tot.dead += d.n - live; tot.vLive += live * d.ic; tot.vDead += (d.n - live) * d.ic;
  }
  tot.deadVertexShare = +(tot.vDead / Math.max(1, tot.vLive + tot.vDead)).toFixed(3);
  out[name] = { total: tot, perDraw: per, tiles: [F.count, F.count2, F.count3] };
}
F.draw = fd;
return out;
