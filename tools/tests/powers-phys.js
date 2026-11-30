// The powers as the new controls cast them, measured in the fields: any size, any direction. On the small test map.
const n = g.map.n, cell = g.map.cell, size = g.map.size;
const idx = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const out = {};
g.world.wind = [3, 1]; g.world.gust = 0;
const windAt = async (x, z) => { const W = await h.read('wind'), nw = Math.round(Math.sqrt(W.length / 4)), k = (Math.floor(z / size * nw) * nw + Math.floor(x / size * nw)) * 4; return [+W[k].toFixed(1), +W[k + 1].toFixed(1)]; };
const massCentre = (a, ch, stride, x0, z0, r) => { let m = 0, mx = 0, mz = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (Math.hypot(x - x0, z - z0) > r) continue; const v = a[(j * n + i) * stride + ch]; m += v; mx += v * x; mz += v * z; } return { m: m * cell * cell, x: m ? mx / m : 0, z: m ? mz / m : 0 }; };

// ---- wind: a stream sent east over 40 m, a whirl, and the whole map
h.brush(0, { kind: 1, x: 400, z: 300, r: 40, dx: 1, dz: 0, s: 30, mode: 0 });
await h.run(90);
out.windStream = { inTheMiddle: await windAt(400, 300), atTheRim: await windAt(400, 262), outside: await windAt(400, 200) };
h.brush(0, { kind: 1, x: 400, z: 300, r: 60, s: 30, mode: 1 });
await h.run(90);
out.whirl = { east_of_middle: await windAt(420, 300), west_of_middle: await windAt(380, 300) };
h.brush(0, { kind: 1, x: size / 2, z: size / 2, r: 1e5, dx: 0, dz: -1, s: 25, mode: 0 });
await h.run(90);
out.windWholeMap = { a: await windAt(150, 150), b: await windAt(600, 620), c: await windAt(384, 384) };
h.clearBrushes(); await h.run(120);
out.windAfterwards = await windAt(384, 384);

// ---- water: poured on level ground, then the same sent east
const D0 = await h.read('D'); const w0 = massCentre(D0, 0, 1, 384, 470, 90);
h.brush(0, { kind: 3, x: 384, z: 470, r: 12, s: 2.0 }); await h.run(60); h.clearBrushes(); await h.run(60);
const D1 = await h.read('D'); const w1 = massCentre(D1, 0, 1, 384, 470, 90);
h.brush(0, { kind: 3, x: 384, z: 470, r: 12, s: 2.0, dx: 1, dz: 0 }); await h.run(60); h.clearBrushes(); await h.run(60);
const D2 = await h.read('D'); const w2 = massCentre(D2, 0, 1, 384, 470, 90);
out.water = { poured_m3: Math.round(w1.m - w0.m), centreAfterPour: [Math.round(w1.x), Math.round(w1.z)], centreAfterSurgeEast: [Math.round(w2.x), Math.round(w2.z)] };
// rain on the whole map
const land = idx(384, 300), before = D2[land];
h.brush(0, { kind: 3, x: size / 2, z: size / 2, r: 1e5, s: 0.002 }); await h.run(90); h.clearBrushes();
const D3 = await h.read('D');
out.rainWholeMap = { depthAddedOnAHillside_mm: +((D3[land] - before) * 1000).toFixed(1), wetCells: D3.filter(v => v > 0.001).length };

// ---- gravity on the dunes: pulled east, lifted, crushed
const sandAt = async () => { const L = await h.read('L'), A = await h.read('A'); const c = massCentre(L, 0, 4, 620, 400, 80); let air = 0; for (let k = 0; k < n * n; k++) air += A[k * 4]; let peak = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (Math.hypot(x - 620, z - 400) < 30) peak = Math.max(peak, L[(j * n + i) * 4]); } let all = 0; for (let k = 0; k < n * n; k++) all += L[k * 4]; return { centreX: +c.x.toFixed(1), deepest_m: +peak.toFixed(2), inAir_m3: Math.round(air * 0.001 * cell * cell), all_m3: Math.round(all * cell * cell) }; };
const s0 = await sandAt();
h.brush(0, { kind: 4, x: 620, z: 400, r: 40, dx: 14, dz: 0, s: 0, mode: 3, last: 0 }); await h.run(120); h.clearBrushes(); await h.run(30);
const s1 = await sandAt();
h.brush(0, { kind: 4, x: 620, z: 400, r: 40, dx: 0, dz: 0, s: 2.5, mode: 3, last: -1 }); await h.run(90);
const s2 = await sandAt();
h.clearBrushes(); await h.run(120);
h.brush(0, { kind: 4, x: 620, z: 400, r: 40, dx: 0, dz: 0, s: 3.2, mode: 3, last: 1 }); await h.run(120); h.clearBrushes(); await h.run(30);
const s3 = await sandAt();
out.gravity = { before: s0, pulledEast4s: s1, lifted3s: s2, crushed4s: s3, sandChange_pct: +((s3.all_m3 + s3.inAir_m3 - s0.all_m3 - s0.inAir_m3) / s0.all_m3 * 100).toFixed(3) };

// ---- fire on bare sand: heat, a scorch, and flames to be seen
await h.stand(600, 380, 1.57, 0.2, 6.2);
h.brush(0, { kind: 2, x: 620, z: 380, r: 8, s: 2500, mode: 1 }); await h.run(90);
const S = await h.read('S'), X = await h.read('X'); const k = idx(620, 380);
out.fireOnSand = { temperature: Math.round(S[k * 4 + 1]), scorch: +X[k * 4].toFixed(2), glass: +X[k * 4 + 2].toFixed(2), flamesInView: g.engine.sim.census[8] };
await h.shot('fire-on-sand');
h.clearBrushes();
return out;
