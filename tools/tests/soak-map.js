// A map left to itself: the simulation runs on (no powers, the player standing at the start) and every so often the
// whole map is measured: how much sand, snow, water and ice there is (made or lost?), how far the land has moved,
// what piles up at the rim, whether anything stands as a tower or is not a number.
// Run: node tools/phys.cjs tools/tests/soak-map.js --url "?place=desert&nogov&settle&steps=600"
const n = g.map.n, cell = g.map.cell, A2 = cell * cell, out = { place: g.map.meta.id, samples: [] }, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
const steps = +(new URLSearchParams(location.search).get('steps') || 600), every = Math.max(50, Math.round(steps / 4));
const rim = Math.round(n * 0.04);
const measure = async () => {
  const H = await h.read('H'), L = await h.read('L'), D = await h.read('D'), V = await h.read('V'), S = await h.read('S'), Am = await h.read('A');
  let sand = 0, snow = 0, water = 0, ice = 0, fuel = 0, airS = 0, airN = 0, wet = 0, nan = 0, rimSand = 0, rimSnow = 0, towers = 0, fire = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, k4 = k * 4;
    if (!Number.isFinite(H[k]) || !Number.isFinite(D[k]) || !Number.isFinite(L[k4]) || !Number.isFinite(L[k4 + 1])) { nan++; continue; }
    sand += L[k4]; snow += L[k4 + 1]; water += D[k]; ice += V[k4 + 2]; fuel += S[k4 + 2]; fire += S[k4 + 3]; airS += Am[k4]; airN += Am[k4 + 1];
    if (D[k] > 0.02) wet++;
    if (i < rim || j < rim || i >= n - rim || j >= n - rim) { rimSand += L[k4]; rimSnow += L[k4 + 1]; }
    if (i > 0 && j > 0 && i < n - 1 && j < n - 1) { const hh = H[k]; if (hh - H[k - 1] > 1.5 && hh - H[k + 1] > 1.5 && hh - H[k - n] > 1.5 && hh - H[k + n] > 1.5) towers++; }
  }
  return { H, m: { sand: Math.round(sand * A2), snow: Math.round(snow * A2), water: Math.round(water * A2), ice: Math.round(ice * A2), airSand: Math.round(airS * A2 / 1000), airSnow: Math.round(airN * A2 / 1000), fuel: Math.round(fuel), fire: +fire.toFixed(1), wetCells: wet, rimSand: Math.round(rimSand * A2), rimSnow: Math.round(rimSnow * A2), towers, nan } };
};
g.pause(true);
const [sx, sz] = g.map.meta.start;
await h.stand(sx, sz, g.map.meta.startYaw || 0, 0.25, 9);
const t0 = performance.now();
const first = await measure(); out.samples.push({ step: 0, ...first.m });
await h.shot('start');
let prevH = first.H;
for (let s = every; s <= steps; s += every) {
  await h.run(every);
  const cur = await measure();
  let moved = 0, most = 0, big = 0;
  for (let k = 0; k < n * n; k++) { const d = Math.abs(cur.H[k] - first.H[k]); if (!Number.isFinite(d)) continue; moved += d; if (d > most) most = d; if (d > 0.5) big++; }
  out.samples.push({ step: s, ...cur.m, landMovedMeanCm: +(moved / (n * n) * 100).toFixed(2), landMovedMostM: +most.toFixed(2), cellsMovedHalfMetre: big });
  prevH = cur.H;
}
await h.shot('end');
out.secondsPerStep = +((performance.now() - t0) / 1000 / steps).toFixed(2);
const a = out.samples[0], b = out.samples[out.samples.length - 1];
const rel = (x, y) => Math.abs(y - x) / Math.max(Math.abs(x), 1);
want('nothing that is not a number', b.nan === 0, b.nan);
want('no towers appear', b.towers <= a.towers, [a.towers, b.towers]);
want('sand is kept (within 2 % counting what is in the air; a map with next to none is not judged)', a.sand < 10000 || rel(a.sand + a.airSand, b.sand + b.airSand) < 0.02, [a.sand, b.sand, b.airSand]);
want('snow is kept within 5 % (some melts, some falls)', rel(a.snow + a.airSnow, b.snow + b.airSnow) < 0.05, [a.snow, b.snow, b.airSnow]);
want('the land settles: on average it moves under 5 cm', !b.landMovedMeanCm || b.landMovedMeanCm < 5, b.landMovedMeanCm);
// (judged after the first measure: water laid by the map in a stream bed first runs off to where it stays)
const a1 = out.samples[Math.min(2, out.samples.length - 1)];
want('the water bodies keep their size once settled (wet cells within 10 %, or 300 cells)', Math.abs(a1.wetCells - b.wetCells) < Math.max(300, 0.1 * a1.wetCells), [a.wetCells, a1.wetCells, b.wetCells]);
want('nothing piles up at the rim (sand within 5 %)', rel(a.rimSand, b.rimSand) < 0.05 || b.rimSand < 1000, [a.rimSand, b.rimSand]);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
