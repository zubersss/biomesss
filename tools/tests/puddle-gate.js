// Puddles' ship gate (water-look, port 2): does the storm's rain leave thin water (3-22 mm) on the desert's playa,
// the depth band where the puddles show, for long enough to matter? A 300 m Storm is cast over the start and let go
// (it rains for about 2 minutes); every 10 s for 2 minutes, then every 30 s for 10 minutes after, the share of the
// window's cells within 60 m of the player whose depth is 3-22 mm (and 0.5-3 mm, and over 22 mm). Pictures at eye
// height at 15 s, 45 s and 2 min, and 3, 6 and 10 minutes after the storm.
// Only the stages the water needs run between pictures (the rest hand their fields on unchanged).
// node tools/phys.cjs tools/tests/puddle-gate.js --url "?place=desert&nogov&nofolk" --out shots/pg.png --w 1204 --h 540
// (?size=300 the storm's radius; ?after=600 seconds after the storm; ?shots=0 no pictures)
const prm = new URLSearchParams(location.search), P = g.powers, E = g.engine, sim = E.sim;
const size = +(prm.get('size') || 300), afterS = +(prm.get('after') || 600), pics = prm.get('shots') !== '0';
const area = 0.95 * Math.log(size / 4) / Math.log(1500 / 4);
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
const KEEP = new Set(['water flux', 'water depth', 'ground state', 'clouds', 'rain and shadow', 'probe']);
const lean = () => { for (const s of sim.stages) if (!KEEP.has(s.name)) sim.off.add(s.name); };
const full = () => sim.off.clear();
g.pause(true); await h.run(8);
await h.stand(sx, sz, yaw, 0.08, 6.2);
const input = { sel: 5, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const aim = { x: sx, y: g.map.solidAt(sx, sz), z: sz };
let steps = 0;
const tick = async (n = 1) => { for (let i = 0; i < n; i++) { P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); steps++; } };
const still = async name => { if (!pics) return; full(); const u = P.update; P.update = () => P.hint; try { await h.show(6); await h.shot(name); } finally { P.update = u; lean(); } };
const n = g.map.n, cell = g.map.cell, R = Math.ceil(60 / cell);
const ci = Math.floor(g.player.x / cell), cj = Math.floor(g.player.z / cell);
const sample = async label => {
  const D = await h.read('D'); let tot = 0, band = 0, thin = 0, deep = 0, sum = 0;
  for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
    if (i < 0 || j < 0 || i >= n || j >= n || (i - ci) ** 2 + (j - cj) ** 2 > R * R) continue;
    const d = D[j * n + i]; tot++; sum += d;
    if (d >= 0.003 && d <= 0.022) band++; else if (d >= 0.0005 && d < 0.003) thin++; else if (d > 0.022) deep++;
  }
  return { t: label, bandPct: +(100 * band / tot).toFixed(1), thinPct: +(100 * thin / tot).toFixed(1), deepPct: +(100 * deep / tot).toFixed(1), meanMm: +(1000 * sum / tot).toFixed(1), rainMmS: +(E.sim.probe[52] * 1000).toFixed(3) };
};
const out = { size, start: [sx, sz], series: [] };
lean();
const t0 = performance.now();
// the storm: held 5.2 s at full strength, then let go (it rains on by itself)
const c = input.cast; c.down = true; c.pressed = true;
for (let t = 0; t <= 5200; t += 33.3) { c.heldMs = t; await tick(); c.pressed = false; }
c.down = false; c.released = true; await tick(); c.released = false;
const shotsAt = { 15: '15s', 45: '45s', 120: '2min' };
for (let s = 10; s <= 120; s += 5) {
  await tick(Math.max(0, Math.round(s * 30) - steps));
  if (s % 10 === 0) out.series.push(await sample(s + 's'));
  if (shotsAt[s]) await still(shotsAt[s]);
}
const after = { 180: 'after3min', 360: 'after6min', 600: 'after10min' };
for (let a = 30; a <= afterS; a += 30) {
  await tick(Math.max(0, Math.round((120 + a) * 30) - steps));
  out.series.push(await sample('+' + a + 's'));
  if (after[a]) await still(after[a]);
}
full();
out.secs = Math.round((performance.now() - t0) / 1000); out.steps = steps;
out.bandSecondsOver5pct = out.series.reduce((acc, r, k) => acc + (r.bandPct > 5 ? (k < 12 ? 10 : 30) : 0), 0);
return out;
