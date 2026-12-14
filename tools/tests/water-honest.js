// Water that behaves (physics round 1b, build 1146): on the lab, three things the water got wrong until build 1145.
//   calm   the pond left to itself, settled 10 s and then measured for 20 s: it must keep its water (a built pond
//          sank some 0.2 to 0.7 m an hour)
//   breeze a steady 7 m/s wind over the pond for 30 s: the surface leans only a little, no film of water creeps up
//          the lee bank, and none of the pond is carried away (a breeze pumped lakes up and over their banks)
//   slope  water poured high on the hill's south flank runs down it as a stream: how fast it runs where it is
//          more than 10 cm deep (the flat drag held every river to some 3 cm/s)
// node tools/phys.cjs tools/tests/water-honest.js --url "?place=lab&nofolk&nogov&unroll=0" --out shots/wh.png
// Run it on the build before as well (the numbers, not the verdict, are what to compare); it exits 1 when it fails.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const n = g.map.n, cell = g.map.cell, A = cell * cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0;
h.clearBrushes();
await h.run(60);
// the pond: every cell within 75 m of its middle
const PX = 420, PZ = 640, box = [];
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const x = (i + 0.5) * cell, z = (j + 0.5) * cell;
  if (Math.hypot(x - PX, z - PZ) < 75) box.push(j * n + i);
}
const sum = (D, ks) => ks.reduce((s, k) => s + D[k], 0) * A;
const D0 = await h.read('D'), H0 = await h.read('H');
const wet0 = new Set(box.filter(k => D0[k] > 0.02));
const deep = box.filter(k => D0[k] > 0.3);
const level0 = deep.reduce((s, k) => s + H0[k] + D0[k], 0) / Math.max(deep.length, 1);
out.pond = { cells: wet0.size, deepCells: deep.length, volume: +sum(D0, box).toFixed(1), level: +level0.toFixed(3) };

// calm: settle 10 s (the pond's rim wets and its edges find their level: a few mm once), then 20 s measured
await h.run(300);
const Dc = await h.read('D'); const vStart = sum(Dc, box);
await h.run(600);
const D1 = await h.read('D');
const vCalm = sum(D1, box);
out.calm = { settledFrom: +vStart.toFixed(1), volume: +vCalm.toFixed(1), lostPct: +(100 * (1 - vCalm / vStart)).toFixed(3),
  metresPerHour: +(((vStart - vCalm) / Math.max(wet0.size * A, 1)) * 3600 / 20).toFixed(4) };
want('calm: the pond keeps its water (under 10 cm an hour)', out.calm.metresPerHour < 0.1, out.calm);

// breeze: 7 m/s for 30 s
g.world.wind = [6.7, 2.0];
await h.run(900);
const D2 = await h.read('D'), H2 = await h.read('H');
const surf = deep.filter(k => D2[k] > 0.1).map(k => H2[k] + D2[k]).sort((a, b) => a - b);
const pct = q => surf.length ? surf[Math.min(surf.length - 1, Math.floor(q * surf.length))] : 0;
let film = 0, filmVol = 0, filmHigh = 0;
for (const k of box) if (!wet0.has(k) && D2[k] > 0.005) { film++; filmVol += D2[k] * A; filmHigh = Math.max(filmHigh, H2[k] - level0); }
const vWind = sum(D2, box);
out.breeze = { volume: +vWind.toFixed(1), lostPct: +(100 * (1 - vWind / vCalm)).toFixed(3), lean: +(pct(0.95) - pct(0.05)).toFixed(3),
  filmCells: film, filmVolume: +filmVol.toFixed(2), filmAboveLevel: +filmHigh.toFixed(2) };
want('breeze: the surface leans under 5 cm', out.breeze.lean < 0.05, out.breeze);
want('breeze: no film up the banks', out.breeze.filmVolume < 1 && out.breeze.filmAboveLevel < 0.1, out.breeze);
want('breeze: the pond keeps its water', out.breeze.lostPct < 0.5, out.breeze);
g.world.wind = [0.01, 0];

// slope: pour high on the hill's south flank for 15 s, then read the running sheet
h.look(384, 300, 0, 0.3, 30);
h.brush(0, { kind: 3, x: 384, z: 222, r: 5, s: 6 });
await h.run(450);
const D3 = await h.read('D'), V3 = await h.read('V');
let nDeep = 0, sp = 0, spMax = 0, nAll = 0;
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const k = j * n + i, x = (i + 0.5) * cell, z = (j + 0.5) * cell;
  if (Math.abs(x - 384) > 90 || z < 228 || z > 420) continue;      // (downhill of the pour, not in the pour itself)
  if (D3[k] > 0.01) nAll++;
  if (D3[k] > 0.1) { const s = Math.hypot(V3[k * 4], V3[k * 4 + 1]); nDeep++; sp += s; spMax = Math.max(spMax, s); }
}
h.clearBrushes();
await h.shot('slope');
out.slope = { wetCells: nAll, deepCells: nDeep, meanSpeed: +(sp / Math.max(nDeep, 1)).toFixed(3), maxSpeed: +spMax.toFixed(2) };
want('slope: the stream runs at 0.3 m/s or more where it is deep', out.slope.meanSpeed >= 0.3, out.slope);
let bad = 0; for (const a of [D1, D2, D3]) for (let k = 0; k < a.length; k++) if (!Number.isFinite(a[k])) bad++;
want('every depth a number', bad === 0, { bad });
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
