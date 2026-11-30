// Snow: a slam of heavy gravity on the steep hill must set off a slide that runs down and stops; no snow is lost.
const n = g.map.n, cell = g.map.cell;
const snowVol = L => { let s = 0; for (let k = 1; k < L.length; k += 4) s += L[k]; return s * cell * cell; };
const centre = L => { let s = 0, sz = 0, sh = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, v = L[k * 4 + 1]; s += v; sz += v * (j + 0.5) * cell; sh += v * g.map.ground[k]; } return { z: sz / s, height: sh / s }; };
g.world.wind = [0, 0]; g.world.gust = 0; g.world.rain = 0;
await h.run(240);                         // let the first loose snow come down
const L0 = await h.read('L');
h.look(384, 300, 0, 0.1, 30);
await h.shot('0-settled');
const v0 = snowVol(L0), c0 = centre(L0);
await h.run(120);
const L1 = await h.read('L');
let drift = 0; for (let k = 1; k < L0.length; k += 4) drift += Math.abs(L1[k] - L0[k]);
const res = { snow_m3: Math.round(v0), restlessWhenLeftAlone_m3: Math.round(drift * cell * cell / 2), meanHeightBefore: +c0.height.toFixed(1) };
// slam the south face
h.brush(0, { kind: 4, x: 384, z: 185, r: 45, s: 4, mode: 1 });
await h.run(36);
h.clearBrushes();
await h.run(20);
await h.shot('1-sliding');
const M = await h.read('M');
const half = v => { const s = (v & 0x8000) ? -1 : 1, e = (v >> 10) & 31, m = v & 1023; return e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? NaN : s * 2 ** (e - 15) * (1 + m / 1024); };
let sliding = 0; for (let k = 1; k < M.length; k += 4) if (half(M[k]) > 0.3) sliding++;
res.cellsSlidingAfterSlam = sliding;
await h.run(300);
const L2 = await h.read('L');
const c2 = centre(L2);
let moved = 0; for (let k = 1; k < L0.length; k += 4) moved += Math.abs(L2[k] - L1[k]);
const M2 = await h.read('M'); let still = 0; for (let k = 1; k < M2.length; k += 4) if (half(M2[k]) > 0.3) still++;
res.movedBySlam_m3 = Math.round(moved * cell * cell / 2); res.meanHeightAfter = +c2.height.toFixed(1); res.cellsStillSliding10sLater = still;
res.snowAfter_m3 = Math.round(snowVol(L2)); res.change_pct = +(100 * (snowVol(L2) - snowVol(L1)) / v0).toFixed(3);
await h.shot('2-after');
return res;
