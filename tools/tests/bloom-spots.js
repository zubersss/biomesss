// Finds spots to try the Bloom power on, nearest the start: by what the map holds there (sand, rock, cracked mud,
// snow, ice, water's edge, bare soil, meadow) and the home village. Prints window coordinates.
// node tools/phys.cjs tools/tests/bloom-spots.js --url "?place=desert&nogov"
const m = g.map, n = m.n, c = m.cell, [sx, sz] = m.meta.start, out = { start: [sx, sz], size: m.size, n, cell: c };
const L = m.layers, S = m.soil, P = m.paint, I = m.ice, T = m.tall, B = m.bloom;
const flat = (i, j) => { const k = j * n + i; return Math.max(Math.abs(m.ground[k + 1] - m.ground[k - 1]), Math.abs(m.ground[k + n] - m.ground[k - n])) / (2 * c); };
const tests = {
  dune: k => L[k * 4] > 1.5,
  thinSand: k => L[k * 4] > 0.05 && L[k * 4] < 0.3,
  rock: k => P && P[k * 4] > 220 && L[k * 4] < 0.02 && L[k * 4 + 1] < 0.02 && L[k * 4 + 3] < 0.01,
  gravel: k => P && P[k * 4 + 1] > 200 && L[k * 4] < 0.02,
  mud: k => P && P[k * 4 + 2] > 200 && L[k * 4 + 3] < 0.01,
  snow: k => L[k * 4 + 1] > 0.6 && !(I && I[k] > 0.01),
  ice: k => I && I[k] > 0.25,
  water: k => L[k * 4 + 3] > 0.5,
  bare: k => S[k * 4] < 0.04 && L[k * 4] < 0.02 && L[k * 4 + 1] < 0.02 && L[k * 4 + 3] < 0.01 && !(P && P[k * 4] > 60) && !(T && T[k] > 5),
  meadow: k => B && B[k] > 180,
  trees: k => S[k * 4 + 3] > 0.6,
};
for (const [name, f] of Object.entries(tests)) {
  let best = null, bd = 1e9, count = 0;
  for (let j = 8; j < n - 8; j++) for (let i = 8; i < n - 8; i++) {
    const k = j * n + i; if (!f(k)) continue; count++;
    // a patch of it: the cells 4 away too
    if (!(f(k + 4) && f(k - 4) && f(k + 4 * n) && f(k - 4 * n))) continue;
    const x = (i + 0.5) * c, z = (j + 0.5) * c, d = Math.hypot(x - sx, z - sz);
    if (d > 25 && d < bd) { bd = d; best = [Math.round(x), Math.round(z), Math.round(d), +flat(i, j).toFixed(2)]; }
  }
  out[name] = { count, nearest: best };
}
// the water's edge nearest the start: a dry cell with deep water 3 cells off
{ let best = null, bd = 1e9;
  for (let j = 8; j < n - 8; j++) for (let i = 8; i < n - 8; i++) { const k = j * n + i; if (L[k * 4 + 3] > 0.005) continue;
    if (!(L[(k + 3) * 4 + 3] > 0.4 || L[(k - 3) * 4 + 3] > 0.4 || L[(k + 3 * n) * 4 + 3] > 0.4 || L[(k - 3 * n) * 4 + 3] > 0.4)) continue;
    const x = (i + 0.5) * c, z = (j + 0.5) * c, d = Math.hypot(x - sx, z - sz); if (d > 25 && d < bd) { bd = d; best = [Math.round(x), Math.round(z), Math.round(d)]; } }
  out.shore = best; }
if (g.folk) { const [ox, oz] = g.folk.origin || [0, 0];
  out.villages = g.folk.villages.map(v => [Math.round(v.x - ox), Math.round(v.z - oz), Math.round(Math.hypot(v.x - ox - sx, v.z - oz - sz)), v.on ? 'on' : 'off']).sort((a, b) => a[2] - b[2]).slice(0, 3); }
out.meta = { flowers: !!m.meta.flowers, grass: m.meta.grass, bloom: !!B, tall: !!T, kind: !!m.bloomKind, airTemp: m.meta.airTemp };
return out;
