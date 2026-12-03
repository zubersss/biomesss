// Sand and snow's EMPTY tiles, counted from the fields themselves (no drawing): how many 8 x 8 tiles hold nothing
// with nothing round them, over a run with dry weather, then rain and a hard wind, then dry again; and how many the
// stage skipped (sim.tileCensus: sandSkipped). Also counts the tiles kept from EMPTY only by values within 2 f16 ulps
// of nought, and the bit-static tiles (L, A, M, H the same bit for bit in both copies, i.e. across the last two runs
// of sand and snow), which sizes a calm class for snow.
// node tools/phys.cjs tools/tests/gran-census.js --url "?place=prairie&nogov&nofolk&sched=2" --w 400 --h 200
// &gcn=N steps (default 600; rain and wind from 0.4 N to 0.6 N), &gce=K steps between censuses (default 60),
// &gcr=R the rain then (m/s of water, default 0.004: a downpour of 16 mm over the whole map, which takes minutes to
// soak away), &gcw=W the wind then (m/s, default 9).
const sim = g.engine.sim, n = g.map.n, T = n / 8;
const q = new URLSearchParams(location.search);
const N = +(q.get('gcn') || 600), every = +(q.get('gce') || 60), rainS = +(q.get('gcr') || 0.004), windS = +(q.get('gcw') || 9);
const BYTES = { rgba16float: 8, r32float: 4 };
const raw = async (tex, f) => {
  const bytes = BYTES[f.format], row = Math.ceil(f.n * bytes / 256) * 256;
  const buf = sim.device.createBuffer({ size: row * f.n, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = sim.device.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: row }, [f.n, f.n]);
  sim.device.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ);
  const ab = buf.getMappedRange().slice(0); buf.unmap(); buf.destroy();
  return { u16: new Uint16Array(ab), u32: new Uint32Array(ab), row: row / bytes };
};
const cur = name => { const f = sim.fields[name]; return { f, i: f.curAt(sim.steps, sim.schedule) }; };
const words = async w => {
  const b = w.buf[w.curAt(sim.steps, sim.schedule)];
  const buf = sim.device.createBuffer({ size: w.bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = sim.device.createCommandEncoder(); enc.copyBufferToBuffer(b, 0, buf, 0, w.bytes); sim.device.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ); const a = new Uint32Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy(); return a;
};
const census = async () => {
  // per cell: 0 empty, 1 only within 2 ulps of nought, 2 holds something; per tile the worst
  const cls = new Uint8Array(n * n), same = new Uint8Array(n * n).fill(1);
  for (const name of ['L', 'A', 'M']) {
    const { f, i } = cur(name), a = await raw(f.tex[i], f), b = await raw(f.tex[1 - i], f);
    for (let j = 0; j < n; j++) for (let x = 0; x < n; x++) {
      const o = (j * a.row + x) * 4, k = j * n + x;
      for (let e = 0; e < 4; e++) {
        const v = a.u16[o + e];
        if (v !== 0) cls[k] = Math.max(cls[k], (v & 0x7fff) <= 2 ? 1 : 2);
        if (v !== b.u16[o + e]) same[k] = 0;
      }
    }
  }
  {
    const h = cur('H'), gd = cur('G');
    const a = await raw(h.f.tex[h.i], h.f), b = await raw(h.f.tex[1 - h.i], h.f), G = await raw(gd.f.tex[gd.i], gd.f);
    for (let j = 0; j < n; j++) for (let x = 0; x < n; x++) { const o = j * a.row + x, k = j * n + x; if (a.u32[o] !== G.u32[o]) cls[k] = 2; if (a.u32[o] !== b.u32[o]) same[k] = 0; }
  }
  const s = cur('S'), S = await raw(s.f.tex[s.i], s.f);
  const ww = await words(sim.words.water);
  const tile = new Uint8Array(T * T), fire = new Uint8Array(T * T), stat = new Uint8Array(T * T);
  for (let ty = 0; ty < T; ty++) for (let tx = 0; tx < T; tx++) {
    let c = 0, st = 1, fi = 0;
    for (let j = ty * 8; j < ty * 8 + 8; j++) for (let x = tx * 8; x < tx * 8 + 8; x++) {
      const k = j * n + x; c = Math.max(c, cls[k]); st &= same[k]; if (S.u16[(j * S.row + x) * 4 + 3] !== 0) fi = 1;
    }
    tile[ty * T + tx] = c; stat[ty * T + tx] = st; fire[ty * T + tx] = fi;
  }
  let empty = 0, ulp = 0, tileOnly = 0, bitStatic = 0, staticMat = 0;
  for (let ty = 0; ty < T; ty++) for (let tx = 0; tx < T; tx++) {
    const ti = ty * T + tx;
    if (stat[ti]) { bitStatic++; if (tile[ti] === 2) staticMat++; }
    if ((ww[ti] & 1) === 0 || fire[ti]) continue;
    let worst = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const a = Math.min(T - 1, Math.max(0, tx + dx)), b = Math.min(T - 1, Math.max(0, ty + dy));
      worst = Math.max(worst, tile[b * T + a]);
    }
    if (tile[ti] === 0) tileOnly++;
    if (worst === 0) empty++; else if (worst === 1) ulp++;
  }
  const pc = v => +(100 * v / (T * T)).toFixed(2);
  const c = sim.tileCensus();
  return { step: sim.steps, empty: pc(empty), ulpOnly: pc(ulp), emptyTileNoHalo: pc(tileOnly), bitStatic: pc(bitStatic), bitStaticWithMaterial: pc(staticMat),
    skipped: c.sandTiles ? pc(c.sandSkipped) : null, wordEmpty: c.sandTiles ? pc(c.sandEmpty) : null };
};

const w0 = [...g.world.wind], r0 = g.world.rain || 0;
h.clearBrushes(); sim.reset();
const out = { place: g.map.meta.id, n, sched: sim.wantSchedule, steps: N, rain: rainS, windStorm: windS, wind0: w0.map(v => +v.toFixed(2)), course: [] };
const t0 = performance.now(); let simMs = 0;
for (let s = 0; s < N; s += 30) {
  const storm = s >= 0.4 * N && s < 0.6 * N;
  g.world.rain = storm ? rainS : r0;
  if (storm) { const l = Math.hypot(w0[0], w0[1]) || 1; g.world.wind = [w0[0] / l * windS, w0[1] / l * windS]; } else g.world.wind = [...w0];
  const k = Math.min(30, N - s), ts = performance.now();
  await h.run(k); simMs += performance.now() - ts;
  if ((s + k) % every === 0 || s + k >= N) { await new Promise(r => setTimeout(r, 50)); out.course.push({ ...(await census()), storm }); }
}
g.world.wind = w0; g.world.rain = r0;
out.stepsPerSecond = +(N / (simMs / 1000)).toFixed(2);
out.seconds = +((performance.now() - t0) / 1000).toFixed(0);
out.end = out.course[out.course.length - 1];
out.tiles = { ...sim.tileCensus() };
return out;
