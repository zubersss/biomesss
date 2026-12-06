// The grass out to 200 m: no gap between the near clumps and the two rings of tufts, and nothing pops as the eye
// walks and turns. Reads the three instance buffers (near, ring 0, ring 1) back after each small move.
// node tools/phys.cjs tools/tests/grass-far-steady.js --url "?place=prairie&nogov" --w 1204 --h 540
// &at=x,z  &yaw=-1.2  &reach=0.36 (the plants knob)  &cost=1 also times frames with the rings off and on
// Checks: (1) along the view, every 10 m out to 170 m, where the map's grass stands tall something stands at least
// 0.4 m tall; (2) between two views 1 m or 0.1 rad apart no clump or tuft changes its height by more than 0.5 m
// (a jump of the round field by a tile, as before, changed many by their whole height at once); (3) no NaN.
const prm = new URLSearchParams(location.search);
const at = (prm.get('at') || '1250,1560').split(',').map(Number), yaw0 = +(prm.get('yaw') || -1.2);
const E = g.engine, sim = E.sim, dev = g.gpu.device, fails = [], out = {};
E.plantReach = +(prm.get('reach') || 0.36);
g.pause(true); await h.run(20);
g.world.sky.wind = [0, 0];
const read = async buf => {
  const rb = dev.createBuffer({ size: buf.size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(buf, 0, rb, 0, buf.size); dev.queue.submit([enc.finish()]);
  await rb.mapAsync(GPUMapMode.READ); const a = new Float32Array(rb.getMappedRange().slice(0)); rb.unmap(); rb.destroy(); return a;
};
// every clump and tuft standing: level, x, z -> height
const snap = async () => {
  const m = new Map(); let bad = 0; const n = [0, 0, 0];
  const bufs = [sim.grassBuf, ...sim.farBuf];
  for (let L = 0; L < bufs.length; L++) {
    const a = await read(bufs[L]);
    for (let k = 0; k < a.length; k += 16) {
      for (let f = 0; f < 16; f++) if (!Number.isFinite(a[k + f])) bad++;
      if (a[k + 3] > 0.03) { n[L]++; m.set(L + ':' + Math.round(a[k] * 16) + ':' + Math.round(a[k + 2] * 16), a[k + 3]); }
    }
  }
  return { m, bad, n };
};
const place = async (x, z, yaw) => { h.look(x, z, yaw, 0.12, 6.2); await h.show(2); g.pause(true); };
await place(at[0], at[1], yaw0);
const first = await snap();
out.standing = first.n; if (first.bad) fails.push(first.bad + ' numbers are not numbers');
// ---- (1) no gap along the view
const Gr = await h.read('Gr'), n = g.map.n, cell = g.map.cell, cam = g.world.cam;
const fl = Math.hypot(cam.dx, cam.dz) || 1, fx = cam.dx / fl, fz = cam.dz / fl, gaps = [], line = [];
const pts = [...first.m.entries()].map(([k, v]) => { const p = k.split(':'); return [+p[1] / 16, +p[2] / 16, v, +p[0]]; });
for (let d = 10; d <= 170; d += 10) {
  const cx = cam.x + fx * d, cz = cam.z + fz * d;
  let top = 0, lvl = -1, grass = 0, c = 0;
  for (const p of pts) if (Math.abs(p[0] - cx) < 5 && Math.abs(p[1] - cz) < 5 && p[2] > top) { top = p[2]; lvl = p[3]; }
  for (let zz = cz - 4; zz <= cz + 4; zz += cell) for (let xx = cx - 4; xx <= cx + 4; xx += cell) { if (xx < 0 || zz < 0 || xx >= g.map.size || zz >= g.map.size) continue; grass += Gr[(Math.floor(zz / cell) * n + Math.floor(xx / cell)) * 4]; c++; }
  grass = c ? grass / c : 0;
  line.push(d + 'm:' + top.toFixed(2) + (lvl >= 0 ? '/L' + lvl : ''));
  if (grass > 0.3 && top < 0.4) gaps.push(d);
}
out.tallestAlongTheView = line.join(' ');
if (gaps.length) fails.push('no grass standing at ' + gaps.join(', ') + ' m along the view');
// ---- (2) nothing pops
let prev = first.m, worst = 0, many = 0, moves = 0;
const compare = (a, b) => { let w = 0, c = 0; for (const [k, v] of a) { const d = Math.abs(v - (b.get(k) || 0)); if (d > w) w = d; if (d > 0.5) c++; } for (const [k, v] of b) if (!a.has(k)) { if (v > w) w = v; if (v > 0.5) c++; } return [w, c]; };
let x = at[0], z = at[1], yaw = yaw0;
for (let i = 0; i < 14; i++) {
  if (i < 9) { x += fx; z += fz; } else yaw += 0.1;
  await place(x, z, yaw);
  const s = await snap(); const [w, c] = compare(prev, s.m); prev = s.m; moves++;
  if (w > worst) worst = w; many += c; if (s.bad) fails.push(s.bad + ' numbers are not numbers');
}
out.biggestChangeOfHeight = +worst.toFixed(3); out.changedByOverHalfAMetre = many; out.moves = moves;
if (worst > 0.5) fails.push('a clump or tuft changed its height by ' + worst.toFixed(2) + ' m in one small move (' + many + ' did by over 0.5 m)');
// ---- what it costs: frames with the rings off and on, in turn (the test GPU: only the ratio means anything)
if (prm.has('cost')) {
  const frames = async () => { const t0 = performance.now(); await h.show(12); return (performance.now() - t0) / 12; };
  const off = [], on = [], counts = {};
  for (let r = 0; r < 3; r++) {
    E.flowers.farOff = true; await h.show(2); off.push(await frames()); counts.off = { tris: E.counts.tris, draws: E.counts.draws };
    E.flowers.farOff = false; await h.show(2); on.push(await frames()); counts.on = { tris: E.counts.tris, draws: E.counts.draws, far: E.flowers.farStats() };
  }
  g.pause(true);
  out.msAFrame = { ringsOff: off.map(v => Math.round(v)), ringsOn: on.map(v => Math.round(v)) }; out.counts = counts;
}
out.result = fails.length ? 'FAIL' : 'PASS'; out.fails = fails;
return out;
