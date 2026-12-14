// A crush's hollow and its rim (round G4): on the lab's bare ground, a Crushing field of 4 g over 12 m held 5 s then let
// go 2 s; one slid 1 m/s and one dragged 9 m/s while held; and a Throw's landing (mode 3), its weight fading over 2 s.
// For each, the hollow's and the rim's volumes and what was lost from the ground (hollow less rim: the compaction, at
// most the first 0.5 m under each cell the load pressed); for the held one also the profile across it (surface change,
// m, every 3 m from the middle out to 30 m) and the rim over what was pushed out past the compaction.
// Before / after: add &powerground=0.
// node tools/phys.cjs tools/tests/crush-rim.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/cr.png --w 640 --h 360
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
const n = map.n, cell = map.cell, A = cell * cell, out = {}, fails = [], on = new URLSearchParams(location.search).get('powerground') !== '0';
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
const fresh = async () => { sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes(); world.time = 0; world.dt = 1 / 30; world.wind = [0.01, 0]; world.rain = 0; world.gust = 0; await h.run(16); };
// (drive(frame) sets the brush for that frame and says false once the load is gone; then 2 s more)
async function scene(name, drive, frames) {
  await fresh();
  const H0 = await h.read('H'), under = new Uint8Array(n * n), near = new Uint8Array(n * n);
  for (let f = 0; f < frames; f++) {
    const b = drive(f);
    if (b) { h.brush(1, b); const r = (b.r * 1.6 + 12) / cell + 1, ci = b.x / cell, cj = b.z / cell;
      for (let j = Math.max(0, Math.floor(cj - r)); j <= Math.min(n - 1, Math.ceil(cj + r)); j++) for (let i = Math.max(0, Math.floor(ci - r)); i <= Math.min(n - 1, Math.ceil(ci + r)); i++) {
        const d = Math.hypot((i + 0.5) * cell - b.x, (j + 0.5) * cell - b.z);
        if (d < b.r) under[j * n + i] = 1;
        if (d < b.r * 1.6 + 12) near[j * n + i] = 1; } }
    else h.clearBrushes();
    await h.run(1);
  }
  h.clearBrushes(); await h.run(60);
  const H1 = await h.read('H');
  let hollow = 0, rim = 0, compacted = 0, cells = 0;
  // (only round the load's path, within its rim's reach and 12 m more: elsewhere the lab's own sand and slopes settle)
  for (let k = 0; k < n * n; k++) { if (!near[k]) continue; const c = H1[k] - H0[k]; if (c < 0) { hollow -= c * A; compacted += Math.min(-c, 0.5) * A; } else rim += c * A; cells += under[k]; }
  const r = { hollowM3: +hollow.toFixed(1), rimM3: +rim.toFixed(1), lostM3: +(hollow - rim).toFixed(1), compactionCapM3: +(0.5 * cells * A).toFixed(1), compactedM3: +compacted.toFixed(1),
    rimOverPushed: +(rim / Math.max(hollow - compacted, 1e-6)).toFixed(3), H0, H1 };
  out[name] = r;
  return r;
}
const X = 440, Z = 420;
const held = await scene('held', f => f < 150 ? { kind: 4, x: X, z: Z, r: 12, s: 4, mode: 1, last: 0 } : null, 150);
const prof = []; for (let r = 0; r <= 30; r += 3) { const i = Math.floor((X + r) / cell), j = Math.floor(Z / cell), k = j * n + i; prof.push(+(held.H1[k] - held.H0[k]).toFixed(2)); }
held.profileEastM = prof;
h.look(X, Z + 28, 0, 0.5, 18); await h.shot('crush');
await scene('slid 1 m/s', f => f < 150 ? { kind: 4, x: X - 2.5 + f / 30, z: Z, r: 12, s: 4, mode: 1, last: 0 } : null, 150);
await scene('dragged 9 m/s', f => f < 150 ? { kind: 4, x: X - 22 + 0.3 * f, z: Z, r: 12, s: 4, mode: 1, last: 0 } : null, 150);
await scene('a Throw landing', f => f < 60 ? { kind: 4, x: X, z: Z, r: 12, s: 4, mode: 3, last: 1 - f / 60 } : null, 60);
for (const k of Object.keys(out)) { delete out[k].H0; delete out[k].H1; }
if (on) {
  // (a150854: 1.02 m in the middle on bare earth, 4 g x the soft factor 0.3 less 0.6; hollow 242 m3, its ring 122)
  want('the hollow is as deep as before (1.02 m in the middle on bare earth)', Math.abs(prof[0] + 1.02) < 0.05, held);
  want('held: the rim holds what was pushed out past the 0.5 m of compaction (within 10 %)', Math.abs(held.rimOverPushed - 1) <= 0.1, held);
  for (const [name, r] of Object.entries(out)) {
    if (!r.hollowM3) continue;
    want(name + ': the ground lost no more than the compaction can take (0.5 m under each cell pressed), and nothing was made', r.lostM3 >= -0.02 * r.hollowM3 && r.lostM3 <= r.compactionCapM3 * 1.02, r);
    want(name + ': a rim stands', r.rimM3 > 0.2 * r.hollowM3, r);
  }
}
out.errors = gpu.errors || 0; want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
