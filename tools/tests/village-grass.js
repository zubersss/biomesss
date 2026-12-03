// Tall grass and small flowers against the village's ground rows (look-5): in the prairie's home village, on the
// ground in a yard at 4 yaws, by a wheat field and from 60 m, then (in a world) after the window has moved to a
// village more than 400 m away. Each view is drawn twice, with the rows test forced off and with it on, and the
// clumps the grass and flower stages wrote are read back: which were culled (present off, gone on) and whether every
// culled clump lies on a row (the rows and the clumps are in the same frame: window coordinates), how many still
// stand on the bare middle of a path, crop or paddock (must be 0), how even and how tall the wheat stands and how
// short the pasture. Also counts the pipelines and shader modules made after load (must be 0).
// node tools/phys.cjs tools/tests/village-grass.js --url "?place=prairie&nogov" --out shots/vg.png --w 1204 --h 540
// (?views=yard,wheat,h60,move picks the views; &vgshots=0 takes no pictures. From 60 m up the grass and flower
// squares are off: nothing is tested there, and grassOn/floraOn say so)
const F = g.folk; if (!F) return 'no folk';
const E = g.engine, sim = E.sim, dev = E.device, out = {}, P = new URLSearchParams(location.search);
const only = (P.get('views') || 'yard,wheat,h60,move').split(','), shots = P.get('vgshots') !== '0';
g.pause(true);
E.parts.figure = false;
// (pipelines or shader modules made from here on: during play there must be none)
const made = { pipelines: 0, modules: 0 };
for (const k of ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createShaderModule']) {
  const f = dev[k].bind(dev); dev[k] = (...a) => { made[k === 'createShaderModule' ? 'modules' : 'pipelines']++; return f(...a); };
}
// the rows test forced off (false) or left as the engine sets it (null)
let force = null;
const setRows = sim.setVillageRows.bind(sim);
sim.setVillageRows = (r, n, x, z, on) => setRows(r, n, x, z, force === null ? on : force);
async function readBuf(buf, bytes) {
  const rb = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const e = dev.createCommandEncoder(); e.copyBufferToBuffer(buf, 0, rb, 0, bytes); dev.queue.submit([e.finish()]);
  await rb.mapAsync(GPUMapMode.READ); const f = new Float32Array(rb.getMappedRange().slice(0)); rb.unmap(); rb.destroy();
  return f;
}
// a row's rectangle in its own frame: along, across, how far inside (m); for a yard, the round patch's radius 0..1
const rel = (R, k, x, z) => {
  const dx = x - R[k], dz = z - R[k + 1], c = Math.cos(R[k + 2]), s = Math.sin(R[k + 2]);
  const al = c * dx + s * dz, ac = c * dz - s * dx;
  return { kind: Math.round(R[k + 3]), inside: Math.min(R[k + 4] - Math.abs(al), R[k + 5] - Math.abs(ac)), e: Math.hypot(al / Math.max(R[k + 4], 0.1), ac / Math.max(R[k + 5], 0.1)), str: R[k + 7] };
};
// what of the village is under a clump at (x, z), from the rows uploaded this frame (R: [count, -, -, -, rows...])
const under = (R, x, z) => {
  const o = { near: false, core: false, wheat: false, pasture: false };
  for (let i = 0, n = R[0]; i < n; i++) {
    const r = rel(R, 4 + i * 8, x, z);
    if (r.kind === 6) { if (r.e <= 1.06) o.near = true; continue; }
    if (r.inside > -0.95) o.near = true;
    if (r.inside >= 0.95 && r.str > 0.999) { if (r.kind === 1) o.wheat = true; else if (r.kind === 4) o.pasture = true; else o.core = true; }
  }
  return o;
};
const GRASS = sim.grassBuf, FLOW = sim.flowerBuf;
const stats = a => { if (!a.length) return null; const m = a.reduce((s, v) => s + v, 0) / a.length; return { n: a.length, mean: +m.toFixed(3), sd: +Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / a.length).toFixed(3) }; };
// one view: drawn off, then on; the clumps compared slot by slot
async function measure(name, pics) {
  force = false; await h.show(2);
  if (pics && shots) await window.__shot(name + '-off');
  const gOff = await readBuf(GRASS, GRASS.size), fOff = await readBuf(FLOW, FLOW.size);
  force = null; await h.show(1);
  const w0 = sim.villageRowsWrites; await h.show(2);
  if (pics && shots) await window.__shot(name);
  const gOn = await readBuf(GRASS, GRASS.size), fOn = await readBuf(FLOW, FLOW.size);
  const R = sim._vr.slice(0, 4 + sim._vr[0] * 8);
  const res = { rows: R[0], kinds: {}, grassOn: sim.grassOn, floraOn: sim.floraOn, uploadsWhileStill: sim.villageRowsWrites - w0 };   // (the eye still: the rows unchanged, so 0)
  for (let i = 0; i < R[0]; i++) { const k = Math.round(R[4 + i * 8 + 3]); res.kinds[k] = (res.kinds[k] || 0) + 1; }
  // (how even the wheat and how short the pasture: only clumps clear of the square's rim, where all of them fade)
  const sq3 = sim.flora3, mid = [(sq3[0] + 88) * sq3[2], (sq3[1] + 88) * sq3[2]];
  const clear = (x, z) => sq3[3] - Math.max(Math.abs(x - mid[0]), Math.abs(z - mid[1])) > 9;
  for (const [tag, A, B] of [['grass', gOff, gOn], ['flowers', fOff, fOn]]) {
    let off = 0, on = 0, culled = 0, culledOffRow = 0, added = 0, onCore = 0, offCore = 0;
    const wOff = [], wOn = [], wDry = [], pOff = [], pOn = [];
    for (let s = 0; s < A.length; s += 16) {
      const a = A[s + 3] > 0, b = B[s + 3] > 0;
      if (a) off++; if (b) on++;
      const x = (b ? B : A)[s], z = (b ? B : A)[s + 2];
      if (!a && !b) continue;
      const u = under(R, x, z);
      if (a && !b) { culled++; if (!u.near) culledOffRow++; }
      if (!a && b) added++;
      if (a && u.core) offCore++;
      if (b && u.core) onCore++;
      if (!clear(x, z)) continue;
      if (u.wheat) { if (a) wOff.push(A[s + 3]); if (b) { wOn.push(B[s + 3]); wDry.push(B[s + 12]); } }
      if (u.pasture) { if (a) pOff.push(A[s + 3]); if (b) pOn.push(B[s + 3]); }
    }
    res[tag] = { off, on, culled, culledOffRow, added, offCore, onCore };
    if (wOff.length || wOn.length) res[tag].wheat = { off: stats(wOff), on: stats(wOn), dry: stats(wDry) };
    if (pOff.length || pOn.length) res[tag].pasture = { off: stats(pOff), on: stats(pOn) };
  }
  out[name] = res;
  return R;
}
const place = (x, z, yaw, pitch, dist, H = 0) => {
  h.look(x, z, yaw, pitch, dist);
  if (H > 0) { g.player.y += H; g.player.onGround = false; g.player.flying = true; }
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
};
// rows of a kind, nearest (x, z) first, from what the village code wrote for the last frame drawn
const rowsOf = (kind, x, z) => {
  const Gr = E.folk.ground, list = [];
  for (let i = 0; i < E.folk.nGround; i++) { const k = i * 8; if (Math.round(Gr[k + 3]) === kind) list.push({ x: Gr[k], z: Gr[k + 1], yaw: Gr[k + 2], hl: Gr[k + 4], hw: Gr[k + 5], d: Math.hypot(Gr[k] - x, Gr[k + 1] - z) }); }
  return list.sort((a, b) => a.d - b.d);
};
const villageViews = async (v, tag) => {
  const vx = v.x - F.origin[0], vz = v.z - F.origin[1];
  // (the village's rows are written only once it is drawn: look at it first)
  place(vx - 40, vz - 40, Math.atan2(40, -40), 0.3, 6); await h.run(2); await h.show(2);
  const yard = rowsOf(6, vx, vz)[0];
  out[tag + 'Village'] = { at: [Math.round(vx), Math.round(vz)], size: v.size, plan: v.plan, ground: E.folk.nGround, yard: yard && [Math.round(yard.x), Math.round(yard.z), +yard.hl.toFixed(1), +yard.hw.toFixed(1)] };
  return { vx, vz, yard };
};
const home = F.villages.find(v => v.home);
if (!home) return 'no home village';
await h.run(4); await h.show(2);
if (only.includes('yard')) {
  const { yard } = await villageViews(home, 'home');
  if (yard) {
    // on the ground in the yard, turning: the rows picked (and so the grass) must not change with the yaw (the rows
    // within 50 m of the player; the eye circles 5 m round the player as it turns)
    const seen = [];
    for (const [i, yaw] of [0, Math.PI / 2, Math.PI, Math.PI * 1.5].entries()) {
      place(yard.x, yard.z, yaw, 0.12, 5); await h.run(2);
      const R = await measure('yard' + i, i === 0 || shots);
      const near = []; for (let k = 0; k < R[0]; k++) { const o = 4 + k * 8; if (Math.hypot(R[o] - g.player.x, R[o + 1] - g.player.z) < 50) near.push(R[o].toFixed(2) + ',' + R[o + 1].toFixed(2)); }
      seen.push(near.sort().join(';'));
    }
    out.yardRowsSameAtEveryYaw = seen.every(s => s === seen[0]);
  }
}
if (only.includes('wheat')) {
  const hx = home.x - F.origin[0], hz = home.z - F.origin[1];
  const w = rowsOf(1, hx, hz)[0];
  if (w) {
    // standing 5 m off its long side, looking across it
    const c = Math.cos(w.yaw), s = Math.sin(w.yaw), ax = -s, az = c;
    const ex = w.x + ax * (w.hw + 5), ez = w.z + az * (w.hw + 5);
    place(ex, ez, Math.atan2(w.x - ex, -(w.z - ez)), 0.1, 4); await h.run(2);
    await measure('wheat', true);
    out.wheat.field = [Math.round(w.x), Math.round(w.z), +w.hl.toFixed(1), +w.hw.toFixed(1)];
  } else out.wheat = 'no wheat field near the home village';
  const p = rowsOf(4, hx, hz)[0];
  if (p) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), ex = p.x - s * (p.hw + 5), ez = p.z + c * (p.hw + 5);
    place(ex, ez, Math.atan2(p.x - ex, -(p.z - ez)), 0.1, 4); await h.run(2);
    await measure('pasture', true);
  } else out.pasture = 'no pasture near the home village';
}
if (only.includes('h60')) {
  const hx = home.x - F.origin[0], hz = home.z - F.origin[1], st = g.map.meta.start, a = Math.atan2(hz - st[1], hx - st[0]);
  place(hx - Math.cos(a) * 60, hz - Math.sin(a) * 60, Math.atan2(Math.cos(a), -Math.sin(a)), 0.5, 8, 60); await h.run(2);
  await measure('h60', true);
}
if (only.includes('move')) {
  const S = g.stream;
  if (!S) out.move = 'no stream (not a world)';
  else {
    // the nearest village 450-2000 m off: the player is carried there and the window follows (one move or more)
    const px = g.player.x, pz = g.player.z;
    const cand = F.villages.filter(v => !v.none && !v.home).map(v => [Math.hypot(v.x - F.origin[0] - px, v.z - F.origin[1] - pz), v]).filter(p => p[0] > 450 && p[0] < 2000).sort((a, b) => a[0] - b[0]);
    if (!cand.length) out.move = 'no village 450-2000 m off';
    else {
      const v = cand[0][1], m0 = S.moves, o0 = [S.x0, S.z0];
      out.move = { villageAt: Math.round(cand[0][0]) };
      g.player.x = v.x - F.origin[0]; g.player.z = v.z - F.origin[1];
      const t0 = performance.now();
      for (let tries = 0; tries < 8; tries++) {
        const m1 = S.moves;
        while (S.moves === m1 && performance.now() - t0 < 240000) { g.follow(); await new Promise(r => setTimeout(r, 50)); }
        const [wx, wz] = S.wanted(g.player.x, g.player.z);
        if (wx === S.x0 && wz === S.z0) break;
      }
      out.move.moves = S.moves - m0; out.move.from = o0; out.move.to = [S.x0, S.z0]; out.move.ms = Math.round(performance.now() - t0);
      await h.run(4);
      const { yard } = await villageViews(v, 'moved');
      // (from 8 m outside the yard, looking across it: its middle is a house)
      if (yard) { const ex = yard.x - yard.hl - 8, ez = yard.z + 4; place(ex, ez, Math.atan2(yard.x - ex, -(yard.z - ez)), 0.12, 5); await h.run(2); await measure('moved', true); }
    }
  }
}
out.madeAfterLoad = made;
return out;
