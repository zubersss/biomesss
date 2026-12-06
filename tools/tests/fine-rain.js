// Rain on a pond in the fine window (water-look, port 3): drops must not press the whole pond down onto the stop at
// -0.25 m. Rain of 1e-4 m/s (world.rain) over the prairie pond for 20 s (600 steps), every stage but the fine window
// switched off (they hand their fields on unchanged: the pond stays as it is), then the fine window read back:
// over the pond's open water cells, the mean ripple height and the share of cells on either stop (+-0.25 m).
// Pass: |mean| < 0.02 m and fewer than 2 % on the stops (before: -0.249 m and 98 %).
// node tools/phys.cjs tools/tests/fine-rain.js --url "?place=prairie&nogov&nofolk" --out shots/fr.png --w 1204 --h 540
// (?rain=1e-4 the rain, m/s; ?steps=600; ?shot=1 also a picture of the pond at the end)
const prm = new URLSearchParams(location.search);
const rain = +(prm.get('rain') || 1e-4), steps = +(prm.get('steps') || 600);
const E = g.engine, sim = E.sim;
const st = g.stream, home = g.map.meta.home || [0, 0];
const wx0 = st ? home[0] - st.x0 : 0, wz0 = st ? home[1] - st.z0 : 0;
g.pause(true); await h.run(10);
await h.stand(1487 + wx0, 1880 + wz0, 3.14, 0.3, 8); await h.run(4);
for (const s of sim.stages) if (s.name !== 'fine detail') sim.off.add(s.name);
const rain0 = g.world.rain;
g.world.rain = rain;
const t0 = performance.now();
for (let k = 0; k < steps; k += 50) await h.run(Math.min(50, steps - k));
const secs = (performance.now() - t0) / 1000;
const Fi = await h.read('Fi'), D = await h.read('D'), V = await h.read('V');
const N = 512, CELL = 0.25, n = g.map.n, cell = g.map.cell;
const o = [Math.floor(g.player.x / CELL) - N / 2, Math.floor(g.player.z / CELL) - N / 2];
const wrap = v => ((v % N) + N) % N;
let cnt = 0, sum = 0, stops = 0, curv = [];
for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
  const cx = o[0] + wrap(px - o[0]), cz = o[1] + wrap(py - o[1]);
  const qx = (cx + 0.5) * CELL, qz = (cz + 0.5) * CELL, k = Math.floor(qz / cell) * n + Math.floor(qx / cell);
  if (!(D[k] > 0.1) || V[k * 4 + 2] > 0.01) continue;                   // open water, a hand deep or more
  const hgt = Fi[(py * N + px) * 4 + 1];
  cnt++; sum += hgt; if (Math.abs(hgt) > 0.245) stops++;
  if (px > 0 && py > 0 && px < N - 1 && py < N - 1 && (px & 7) === 0 && (py & 7) === 0) {
    const l = Fi[(py * N + px - 1) * 4 + 1] + Fi[(py * N + px + 1) * 4 + 1] + Fi[((py - 1) * N + px) * 4 + 1] + Fi[((py + 1) * N + px) * 4 + 1] - 4 * hgt;
    curv.push(Math.abs(l) / (CELL * CELL));
  }
}
curv.sort((a, b) => a - b);
const out = { rain, steps, secs: +secs.toFixed(0), waterCells: cnt, meanHeight: +(sum / Math.max(cnt, 1)).toFixed(4), onStops: +(100 * stops / Math.max(cnt, 1)).toFixed(2),
  curvatureMedian: +(curv[curv.length >> 1] || 0).toFixed(2) };
out.pass = cnt > 1000 && Math.abs(out.meanHeight) < 0.02 && out.onStops < 2;
if (prm.get('shot')) { await h.show(2); await h.shot('pond'); }
g.world.rain = rain0; sim.off.clear();
return out;
