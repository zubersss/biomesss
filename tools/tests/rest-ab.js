// Tiles at rest change nothing: every scenario is run twice in the same page from the same start, once with
// sim.rest off (every tile worked in full) and once with it on, and every flat field (both of its copies, as raw
// bytes) must come out bit for bit the same. Also counts how many water tiles rest on a dry map, and how many sand
// and snow tiles each scenario skipped (sandSkipped: tile-runs summed over the scenario with rest on).
// node tools/phys.cjs tools/tests/rest-ab.js --url "?place=prairie&nogov&nofolk&sched=2" --out shots/ab.png --w 1204 --h 540
// Pick scenarios with &ab=dry,water,... (default: all that fit the place); &abn=N scales the steps (default 1).
// Timing (SwiftShader, two browsers at once): about 3-5 min a scenario (both passes), so the full set (22) takes about
// 1.5 h and does not fit one 45-55 min run. Run it in groups, e.g.
//   &ab=dry,water,pond,ice,fireSnow   &ab=burn,rain,rewind,slow,portal   &ab=lift,crush,weightless,rim,off
//   &ab=sched,shift,liftDrop,diagWind   &ab=shed,gravRelease   (the last four of these are sand and snow's EMPTY tiles)
// Each scenario's verdict is printed (console) as it finishes, so a run cut short still says what it found.
const sim = g.engine.sim, dev = g.device || sim.device, n = g.map.n, cell = g.map.cell, size = g.map.size;
const q = new URLSearchParams(location.search);
const scale = +(q.get('abn') || 1);
const steps = k => Math.max(1, Math.round(k * scale));
const P = { x: g.player.x, z: g.player.z };
const inMap = (x, z) => [Math.max(30, Math.min(size - 30, x)), Math.max(30, Math.min(size - 30, z))];
// a spot with water near the player, and one that is dry and warm (for the pours), from the map as built
const ly = g.map.layers;
const find = (want, r0 = 0) => {
  for (let r = r0; r < n / 2; r += 4) for (let a = 0; a < 16; a++) {
    const i = Math.floor(P.x / cell + r * Math.cos(a * 0.3927)), j = Math.floor(P.z / cell + r * Math.sin(a * 0.3927));
    if (i < 20 || j < 20 || i >= n - 20 || j >= n - 20) continue;
    if (want(j * n + i)) return [(i + 0.5) * cell, (j + 0.5) * cell];
  }
  return inMap(P.x, P.z);
};
const wetSpot = find(k => ly[k * 4 + 3] > 0.2);
const snowSpot = find(k => ly[k * 4 + 1] > 0.05);
const drySpot = find(k => ly[k * 4 + 3] === 0 && ly[k * 4 + 1] === 0, 10);

const world0 = { time: g.world.time, wind: [...g.world.wind], rain: g.world.rain || 0, portals: g.world.portals, gust: g.world.gust, shed: g.world.shed };
const restoreWorld = () => { g.world.time = world0.time; g.world.wind = [...world0.wind]; g.world.rain = world0.rain; g.world.portals = world0.portals; g.world.gust = world0.gust; g.world.shed = world0.shed; };

// sand and snow's skipped tiles: the simulation is stepped a run of that stage at a time, and after each run its
// rest words are read (bit 8: skipped). (Stepping in pieces changes nothing: each step is the same step.)
const sandW = sim.words.sandRest;
let sandSkips = 0, sandRuns = 0, counting = false;
const countSkipped = async () => {
  const b = sandW.buf[sandW.curAt(sim.steps, sim.schedule)];
  const buf = dev.createBuffer({ size: sandW.bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = dev.createCommandEncoder(); enc.copyBufferToBuffer(b, 0, buf, 0, sandW.bytes); dev.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ); const w = new Uint32Array(buf.getMappedRange()); let k = 0; for (let i = 0; i < w.length; i++) if (w[i] & 8) k++; buf.unmap(); buf.destroy();
  return k;
};
const stepAll = async k => {
  while (k > 0) {
    const st = sim.stages.find(s => s.name === 'sand and snow'), m = Math.min(k, st ? st.period : k), r0 = sim._tiles.sandRuns;
    await h.run(m); k -= m;
    if (counting && sandW && sim._tiles.sandRuns !== r0) { sandSkips += await countSkipped(); sandRuns++; }
  }
};

// ---- the scenarios: each starts from sim.reset(); `run` steps the simulation, `cast` sets brush 0
const B = (o) => { h.clearBrushes(); if (o) h.brush(0, o); };
const run = async k => { await stepAll(steps(k)); };
const SC = {
  dry: async () => { await run(26); },
  water: async () => { B({ kind: 3, x: drySpot[0], z: drySpot[1], r: 12, s: 2 }); await run(10); B(); await run(16); },
  pond: async () => { B({ kind: 3, x: wetSpot[0], z: wetSpot[1], r: 10, s: 1 }); await run(8); B(); await run(14); },
  ice: async () => { B({ kind: 5, x: drySpot[0], z: drySpot[1], r: 10, s: 1, mode: 0.5, y: 2 }); await run(10); B(); await run(14); },
  fireSnow: async () => { B({ kind: 2, x: snowSpot[0], z: snowSpot[1], r: 10, s: 3000, mode: 1 }); await run(12); B(); await run(14); },
  burn: async () => { g.world.wind = [6, 1]; B({ kind: 2, x: drySpot[0], z: drySpot[1], r: 10, s: 3000, mode: 1 }); await run(12); B(); await run(14); },
  rain: async () => { g.world.rain = 0.004; await run(10); g.world.rain = 0; await run(14); },
  rewind: async () => { B({ kind: 3, x: drySpot[0], z: drySpot[1], r: 12, s: 2 }); await run(8); B({ kind: 16, x: drySpot[0], z: drySpot[1], r: 25, s: 1, mode: 2 }); await run(8); B(); await run(10); },
  slow: async () => { B({ kind: 16, x: wetSpot[0], z: wetSpot[1], r: 25, s: 0.8, mode: 0 }); await run(8); B(); await run(12); },
  portal: async () => { const [x2, z2] = inMap(wetSpot[0] + 90, wetSpot[1]); g.world.portals = new Float32Array([wetSpot[0], wetSpot[1], 12, 1, x2, z2, 0, 1]); await run(10); g.world.portals = world0.portals; await run(14); },
  lift: async () => { B({ kind: 4, x: wetSpot[0], z: wetSpot[1], r: 20, s: 2.5, mode: 3, last: -1 }); await run(10); B(); await run(16); },
  crush: async () => { B({ kind: 4, x: drySpot[0], z: drySpot[1], r: 14, s: 4, mode: 3, last: 1 }); await run(10); B(); await run(14); },
  weightless: async () => { B({ kind: 4, x: drySpot[0], z: drySpot[1], r: 30, s: 2.4, mode: 0 }); await run(10); B(); await run(14); },
  rim: async () => { B({ kind: 3, x: 6, z: P.z, r: 20, s: 3 }); await run(10); B(); await run(14); },
  off: async () => { await run(6); sim.off.add('water depth'); sim.off.add('ground state'); await run(6); sim.off.delete('water depth'); sim.off.delete('ground state'); await run(14); },
  sched: async () => { const k0 = sim.wantSchedule; sim.setSchedule((k0 + 2) % 3); await run(12); B({ kind: 3, x: drySpot[0], z: drySpot[1], r: 12, s: 2 }); await run(6); B(); sim.setSchedule(k0); await run(14); },
  shift: async () => { await run(8); sim.shift(384, 0); await run(16); },
  // (sand and snow's EMPTY tiles: what could reach a tile that holds nothing)
  // a lift at level 0 (where the marks may already rest while the gravity field eases back), then let go
  liftDrop: async () => { const k0 = sim.wantSchedule; sim.setSchedule(0); await run(4); B({ kind: 4, x: drySpot[0], z: drySpot[1], r: 20, s: 2.5, mode: 3, last: -1 }); await run(8); B(); await run(16); sim.setSchedule(k0); await run(4); },
  // what a lift threw up, blown off diagonally at 9 m/s (M is read up wind, from a diagonal tile)
  diagWind: async () => { B({ kind: 4, x: drySpot[0], z: drySpot[1], r: 20, s: 2.5, mode: 3, last: -1 }); await run(8); B(); g.world.wind = [6.4, 6.4]; await run(20); },
  // a place whose crowns shed leaves in a calm (world.shed: places without a weather table)
  shed: async () => { g.world.shed = 1; await run(16); g.world.shed = world0.shed; await run(12); },
  // gravity turned upward, let go, and 10 frames after (the gravity field stays below nought for a few)
  gravRelease: async () => { B({ kind: 4, x: drySpot[0], z: drySpot[1], r: 30, s: 2.5, mode: 3, last: -1 }); await run(8); B(); await run(10); },
};
const want = (q.get('ab') || Object.keys(SC).join(',')).split(',').filter(s => SC[s]);
if (!g.stream) { const i = want.indexOf('shift'); if (i >= 0) want.splice(i, 1); }

// ---- every flat field, both copies, as raw bytes: a hash per copy (and kept whole when asked, to show where)
const BYTES = { rgba16float: 8, r32float: 4, rgba32float: 16 };
const flat = Object.values(sim.fields).filter(f => f.depth === 1);
const rawCopy = async tex => {
  const f = flat.find(f => f.tex.includes(tex)), bytes = BYTES[f.format], row = Math.ceil(f.n * bytes / 256) * 256;
  const buf = sim.device.createBuffer({ size: row * f.n, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = sim.device.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: row }, [f.n, f.n]);
  sim.device.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ);
  const w = new Uint32Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy();
  return { w, row: row / 4, per: bytes / 4, n: f.n };
};
const hashAll = async () => {
  const out = {};
  for (const f of flat) for (let c = 0; c < 2; c++) {
    const { w } = await rawCopy(f.tex[c]);
    let a = 0x811c9dc5 | 0, b = 0;
    for (let i = 0; i < w.length; i++) { a = Math.imul(a ^ w[i], 16777619); b = (b + Math.imul(w[i], (i << 1) | 1)) | 0; }
    out[f.name + 'ab'[c]] = (a >>> 0).toString(16) + ':' + (b >>> 0).toString(16);
  }
  return out;
};
// where two runs differ in one copy of a field: how many cells, the first few, and in which tiles
const diffAt = async (name, c, keep) => {
  const f = sim.fields[name], { w, row, per } = await rawCopy(f.tex[c]);
  if (!keep) return w;
  let cells = 0; const first = [];
  for (let j = 0; j < f.n; j++) for (let i = 0; i < f.n; i++) for (let e = 0; e < per; e++) {
    const k = j * row + i * per + e;
    if (w[k] !== keep[k]) { cells++; if (first.length < 6) first.push([i, j, e, keep[k].toString(16), w[k].toString(16)]); break; }
  }
  return { cells, first };
};

const res = { place: g.map.meta.id, n, sched: sim.wantSchedule, scenarios: {} };
const detail = q.get('abdetail');           // e.g. &abdetail=D.0 keeps that copy of rest-off's run to say where they differ
for (const name of want) {
  const one = {};
  let kept = null;
  for (const restOn of [false, true]) {
    restoreWorld(); h.clearBrushes(); g.engine.flowers.clearGrown();
    // (a window shift also moves the pictures that never change, which reset() leaves alone: lay them again)
    for (const st of sim.stills) { const r = { i0: 0, j0: 0, w: n, h: n }; sim.writeRect(st.tex, n, 1, st.bytes, sim.makeRect(st.name, n, 1, r), r); }
    sim.rest = restOn; sim.reset();
    const t0 = performance.now();
    // (first let the tiles come to rest: a reset works every tile in full for two runs, and the ground state counts
    // two quiet runs before its marks rest; what a scenario then brings must wake them)
    counting = restOn; sandSkips = 0; sandRuns = 0;
    await stepAll(12);
    await SC[name]();
    counting = false;
    h.clearBrushes(); restoreWorld();
    await g.device?.queue?.onSubmittedWorkDone?.();
    const t1 = performance.now();
    one[restOn ? 'on' : 'off'] = await hashAll();
    console.log(`${name} rest ${restOn ? 'on' : 'off'}: steps ${((t1 - t0) / 1000).toFixed(1)} s, hashing ${((performance.now() - t1) / 1000).toFixed(1)} s`);
    if (detail) { const [fn, c] = detail.split('.'); if (!restOn) kept = await diffAt(fn, +c, null); else one.detail = await diffAt(fn, +c, kept); }
    if (restOn && name === 'dry') { await run(60); await new Promise(r => setTimeout(r, 300)); await run(2); await new Promise(r => setTimeout(r, 300)); res.census = { ...sim.tileCensus() }; }
  }
  const bad = Object.keys(one.off).filter(k => one.off[k] !== one.on[k]);
  res.scenarios[name] = bad.length ? { differ: bad, detail: one.detail } : 'same';
  if (sandW) (res.sandSkipped || (res.sandSkipped = {}))[name] = sandSkips + ' in ' + sandRuns + ' runs';
  console.log(`verdict ${name}: ${bad.length ? 'DIFFER ' + bad.join(' ') : 'same'}${sandW ? ', sand tiles skipped ' + sandSkips + ' in ' + sandRuns + ' runs' : ''}`);
}
sim.rest = true; sim.reset();
res.allSame = Object.values(res.scenarios).every(v => v === 'same');
res.clockStage = g.engine.timer ? g.engine.timer.names?.[g.engine.clockSlot] : '(no timer)';
return res;
