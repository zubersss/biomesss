// Wind pushes water (physics round W8): a 40 m/s Wind stream, 45 m in radius, held 20 s across the lab's pond at
// (420, 640) blowing east. The surface along the stream's line through the pond (the deep cells within 12 m of it):
// how far it stands higher at the east end than the west (the setup), the pond's volume before and after (kept,
// short of what the stream throws up as spray), and the lifted water in the air (spray). Then a breeze of 7 m/s for
// 20 s: its setup (the honest stress: under a centimetre).
// node tools/phys.cjs tools/tests/wind-water.js --url "?place=lab&nofolk&nogov&unroll=0" --out shots/ww.png --w 320 --h 180
// Run it with &windwater=0 for the build before; it exits 1 on NaN, or (with windwater) when the stream sets up
// under 0.15 m or the breeze over 0.02 m.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
g.pause(true);
const { world } = g, n = g.map.n, cell = g.map.cell, PX = 420, PZ = 640;
world.wind = [0.01, 0]; world.gust = 0; world.rain = 0; h.clearBrushes();
const ww = !/windwater=0/.test(location.search);
await h.run(150);
const sum = D => { let v = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot((i + 0.5) * cell - PX, (j + 0.5) * cell - PZ) < 75) v += D[j * n + i]; return v * cell * cell; };
let nan = 0;
// (the cells measured are fixed before the stream: those over 0.5 m deep then, west and east of the middle, within
// 12 m of the stream's line; the surface is H + D there, however shallow it has become)
let west = null, east = null;
const lean = async () => {
  const D = await h.read('D'), H = await h.read('H');
  if (!west) { west = []; east = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      if (Math.abs(z - PZ) > 12 || D[k] < 0.5 || Math.hypot(x - PX, z - PZ) > 75) continue;
      if (x < PX - 20) west.push(k); else if (x > PX + 20) east.push(k);
    } }
  for (const v of D) if (!Number.isFinite(v)) { nan++; break; }
  const m = ks => ks.reduce((a, k) => a + H[k] + D[k], 0) / Math.max(ks.length, 1);
  return { setup: +(m(east) - m(west)).toFixed(3), cells: [west.length, east.length], volume: sum(D) };
};
const before = await lean();
// (the level at the downwind bank: the east cells' surface against where it stood before; and how fast the water runs
// under the stream, the depth-mean current V of the cells the stream covers. The surface's own drift, the top
// centimetres, is game/windwater.js surfaceDrift: 1.5 m/s under a 40 m/s stream, the most it is held to)
const eastLevel = async () => { const D = await h.read('D'), H = await h.read('H'); return east.reduce((a, k) => a + H[k] + D[k], 0) / Math.max(east.length, 1); };
const east0 = await eastLevel();
for (let i = 0; i < 20; i++) { h.brush(0, { kind: 1, x: PX, z: PZ, r: 45, s: 40, dx: 1, dz: 0, mode: 0 }); await h.run(30); }
const held = await lean();
const eastHeld = await eastLevel();
const V = await h.read('V'), D2 = await h.read('D'); let vs = 0, vn = 0;
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (D2[k] > 0.3 && Math.hypot((i + 0.5) * cell - PX, (j + 0.5) * cell - PZ) < 30) { vs += Math.hypot(V[k * 4], V[k * 4 + 1]); vn++; } }
const A = await h.read('A'); let spray = 0; for (let k = 3; k < A.length; k += 4) if (Number.isFinite(A[k])) spray += A[k];
h.clearBrushes();
await h.run(450);
const after = await lean();
world.wind = [7, 0];
await h.run(600);
const breeze = await lean();
const out = { windwater: ww, stream: { setup: held.setup, cells: held.cells, downwindBankRiseCm: +((eastHeld - east0) * 100).toFixed(1), currentUnderStream: +(vs / Math.max(vn, 1)).toFixed(3) }, sprayInAir: +(spray * cell * cell).toFixed(2),
  volumeBefore: +before.volume.toFixed(1), volumeAfterStream: +after.volume.toFixed(1), settledSetup: after.setup, breezeSetup: breeze.setup, nan };
out.pass = nan === 0 && (!ww || (held.setup >= 0.15 && Math.abs(breeze.setup) <= 0.02));
return out;
