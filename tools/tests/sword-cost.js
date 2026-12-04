// The Sword's costs on the GPU (DESIGN.md 10), through the engine's own timer (timestamp queries).
// node tools/phys.cjs tools/tests/sword-cost.js --url "?place=prairie&nogov&nofolk&sched=0&swc=stages" --out shots/swc.png --w 1204 --h 540
// &swc= one or more of:
//   stages  every simulation stage with no time brush, a round time brush (dx = dz = 0) and a half-plane one
//   main    the whole main pass ('pass: picture') with 0, 1, 10 and 100 records in view, and from inside a cleft
//   carve   the carve pass for strokes of 60, 300 and 1500 m, a whole-map line and a whole-window Leveller
// &swn=N frames a measure (default 30). Results are means in ms over the frames each slot ran.
// (The Sword measured is a plain object set on world.sword, which the engine reads, records written by hand.)
const prm = new URLSearchParams(location.search), E = g.engine, T = E.timer, want = (prm.get('swc') || 'stages,main,carve').split(',');
const N = +(prm.get('swn') || 30), out = { place: g.map.meta.id, n: N };
if (!T) return { error: 'no timestamp-query on this device' };
g.pause(true); await new Promise(r => setTimeout(r, 300));
const acc = new Float64Array(T.n), cnt = new Int32Array(T.n);
T.onResult = (no, ms, busy, ran) => { for (let i = 0; i < T.n; i++) if (ran[i]) { acc[i] += ms[i]; cnt[i]++; } };
const frames = async k => { for (let i = 0; i < k; i++) { E.frame(g.scene); await E.device.queue.onSubmittedWorkDone(); } await new Promise(r => setTimeout(r, 120)); };
// (the software GPU does not stamp render passes: the frame's whole time, submit to done, is kept as 'frame')
let fAcc = 0, fCnt = 0; E.onGpuDone = (no, ms) => { fAcc += ms; fCnt++; };
const measure = async (k = N) => { await frames(3); acc.fill(0); cnt.fill(0); fAcc = 0; fCnt = 0; await frames(k); const o = {}; for (let i = 0; i < T.n; i++) if (cnt[i]) o[T.names[i]] = +(acc[i] / cnt[i]).toFixed(3); o.frame = +(fAcc / Math.max(1, fCnt)).toFixed(1); return o; };
const st = g.map.meta.start, sy = g.map.meta.startYaw || 0;
const view = (x, z, yaw, pitch, dist, H = 0) => {
  h.look(x, z, yaw, pitch, dist);
  if (H > 0) { g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true; }
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); g.scene.dt = 1 / 30;
};

// ---- the stand-in Sword (sword-common.txt section 2): a plain object, records and events written by hand
const mkSword = () => ({ clock: 0, realm: 1, ability: 0, active: false, warm: 0, records: new Float32Array(512 * 16), count: 0, gen: 0,
  mitre: new Float32Array(1024), events: new Float32Array(16 * 24), nEvents: 0, stamps: new Float32Array(256), nStamps: 0, cloudBase: Infinity,
  fx: new Float32Array(64 * 16), nFx: 0, pose: new Float32Array([0, 0, 0, 1]), post: new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]),
  cam: new Float32Array([1, 0, 0, 0]), ward: new Float32Array(4), push: new Float32Array(2) });
const sw = mkSword();
const put = (k, o) => { const r = sw.records, b = k * 16; r.fill(0, b, b + 16); r[b] = o.x0; r[b + 1] = o.z0; r[b + 2] = o.x1 || 0; r[b + 3] = o.z1 || 0; r[b + 4] = o.half; r[b + 5] = o.depth || 0;
  r[b + 6] = o.y === undefined ? 1e4 : o.y; r[b + 7] = o.kind || 0; r[b + 8] = o.flags || 0; r[b + 9] = o.born === undefined ? sw.clock : o.born; r[b + 10] = o.hold === undefined ? 3 : o.hold;
  r[b + 11] = o.a0 === undefined ? 1e4 : o.a0; r[b + 12] = o.a1 || 0; r[b + 13] = o.gold || 0; r[b + 15] = k + 1; };
const ev = (k, type, rec) => { const e = sw.events, b = k * 24, r = sw.records, o = rec * 16; e.fill(0, b, b + 24); e[b] = type; e[b + 1] = rec; e[b + 2] = r[o + 7]; e[b + 3] = r[o + 13] ? 2 : 1;
  e[b + 4] = r[o]; e[b + 5] = r[o + 1]; e[b + 6] = r[o + 2]; e[b + 7] = r[o + 3]; e[b + 8] = r[o + 4]; e[b + 9] = r[o + 5]; e[b + 10] = r[o + 6]; e[b + 19] = r[o + 11]; e[b + 20] = r[o + 12]; e[b + 23] = r[o + 8]; };
const real = g.world.sword, setSword = on => { g.world.sword = on ? sw : real; };

if (want.includes('stages')) {
  view(st[0], st[1], sy, 0.3, 24);
  setSword(false); h.clearBrushes();
  const stage = o => { const r = {}; for (const k in o) if (k.startsWith('sim: ')) r[k.slice(5)] = o[k]; return r; };
  out.stagesNone = stage(await measure());
  h.brush(0, { kind: 16, x: g.player.x, z: g.player.z, r: 1e5, s: 0.6, mode: 0 });
  out.stagesRound = stage(await measure());
  h.brush(0, { kind: 16, x: g.player.x, z: g.player.z, r: 1e5, s: 0.98, mode: 3, dx: 1, dz: 0 });
  out.stagesHalf = stage(await measure());
  h.clearBrushes();
}
const ground = (x, z) => g.map.solidAt(Math.max(1, Math.min(g.map.size - 1, x)), Math.max(1, Math.min(g.map.size - 1, z)));
const fwd = yaw => [Math.sin(yaw), -Math.cos(yaw)];
const clearSword = () => { sw.count = 0; sw.gen++; sw.nEvents = 0; E.cuts.reset(); };
const strike = (k, o) => { put(k, o); sw.count = Math.max(sw.count, k + 1); sw.gen++; ev(sw.nEvents++, 1, k); };
const one = async () => { E.frame(g.scene); sw.nEvents = 0; sw.clock += 1 / 30; await E.device.queue.onSubmittedWorkDone(); };
if (want.includes('main')) {
  // the whole main pass with 0, 1, 10 and 100 records in view, and with the eye 3 m below the rim of a 600 m cleft
  setSword(true); clearSword(); E.sim.reset();
  const [fx, fz] = fwd(sy), px = st[0], pz = st[1], nx = -fz, nz = fx;
  view(px, pz, sy, 0.3, 8);
  const pic = o => ({ picture: o['pass: picture'] || 0, frame: o.frame, cuts: o['pass: sword cuts'] || 0 });
  out.main = { r0: pic(await measure()) };
  out.counts0 = { ...E.counts };
  // records: One Lines 12 m long fanned out ahead (in view), and a few wider cuts
  const line = (k, d, a, half = 0.15) => { const ax = px + fx * d + nx * a, az = pz + fz * d + nz * a; strike(k, { x0: ax, z0: az, x1: ax + fx * 12, z1: az + fz * 12, half, depth: 12, y: ground(ax, az) + 40 }); };
  line(0, 8, 0); await one(); out.main.r1 = pic(await measure()); out.counts1 = { ...E.counts, pieces: E.cuts.count };
  for (let k = 1; k < 10; k++) line(k, 8 + k * 6, ((k % 3) - 1) * 8, k % 4 === 0 ? 1.2 : 0.15);
  await one(); out.main.r10 = pic(await measure()); out.counts10 = { ...E.counts, pieces: E.cuts.count };
  for (let k = 10; k < 100; k++) { line(k, 10 + (k % 20) * 9, (Math.floor(k / 20) - 2.5) * 14, k % 7 === 0 ? 1.2 : 0.15); if (sw.nEvents >= 16) await one(); }
  await one(); out.main.r100 = pic(await measure()); out.counts100 = { ...E.counts, pieces: E.cuts.count };
  // inside a 600 m Heaven Splitter, 3 m below its rim
  clearSword(); E.sim.reset();
  const half = 7.5, s0 = half + 4, A = [px + fx * s0, pz + fz * s0];
  strike(0, { x0: A[0], z0: A[1], x1: A[0] + fx * 600, z1: A[1] + fz * 600, half, depth: 60, flags: 4, a0: -1e3 }); await one();
  const m = [px + fx * (s0 + 60), pz + fz * (s0 + 60)], gy = ground(m[0], m[1]);
  h.look(m[0], m[1], sy, -0.25, 4); const Pl = g.player, C = g.camera; Pl.x = m[0] + fx * 4; Pl.z = m[1] + fz * 4; Pl.y = gy - 3 - 1.72 + 0.99; Pl.flying = false; Pl.speed = 0;
  C.fly = 0; C._fx = undefined; C._d = 4; C.update(1 / 30, 0, 0, Pl, innerWidth / innerHeight, () => -1e4);
  out.main.inside = pic(await measure()); out.countsInside = { ...E.counts, pieces: E.cuts.count };
  // the same view with no cut (the land drawn where the cleft would be)
  clearSword(); out.main.insideNoCut = pic(await measure());
}
if (want.includes('carve')) {
  // the carve pass alone, on the frame of a cut: strokes of 60, 300 and 1500 m, a whole-map line, a whole-window
  // Leveller (four frames); each three times, from a reset
  setSword(true); E.sim.reset(); clearSword();
  const [fx, fz] = fwd(sy), px = st[0], pz = st[1];
  view(px, pz, sy, 0.3, 8);
  const S = g.map.size, slot = 'pass: sword cuts';
  const cases = {
    l60: () => strike(0, { x0: px + 5, z0: pz, x1: px + 5 + fx * 60, z1: pz + fz * 60, half: 3, depth: 60, flags: 4, a0: 1e4 }),
    l300: () => strike(0, { x0: px + 5, z0: pz, x1: px + 5 + fx * 300, z1: pz + fz * 300, half: 7.5, depth: 60, flags: 4, a0: -1e3 }),
    l1500: () => strike(0, { x0: S / 2 - fx * 750, z0: S / 2 - fz * 750, x1: S / 2 + fx * 750, z1: S / 2 + fz * 750, half: 7.5, depth: 60, flags: 4, a0: -1e3 }),
    whole: () => strike(0, { x0: px, z0: pz, x1: px + fx * 100, z1: pz + fz * 100, half: 7.5, depth: 60, flags: 4 | 8, a0: -1e3 }),
    leveller: () => strike(0, { x0: px, z0: pz, half: 1e5, kind: 1, y: ground(px, pz) - 5, a0: 0, a1: 6.2832, flags: 4 }),
  };
  out.carve = {};
  for (const [name, mk] of Object.entries(cases)) {
    const ms = [], picMs = [], fr = [], ref = {};
    for (let rep = 0; rep < 3; rep++) {
      E.sim.reset(); clearSword(); await one(); await new Promise(r => setTimeout(r, 150));
      acc.fill(0); cnt.fill(0);
      mk(); let n = 0; do { await one(); n++; } while (E.cuts.qCount && n < 8);
      await one(); await new Promise(r => setTimeout(r, 200));
      const i = T.index(slot), j = T.index('pass: picture');
      ms.push(+acc[i].toFixed(3)); fr.push(cnt[i]);
      // (known stages in the same frames, for a ratio to the phone: ground state 2.4 ms, light 0.2 ms, wind 0.2 ms there)
      for (const st of ['ground state', 'light', 'wind']) { const q = T.index('sim: ' + st); if (cnt[q]) (ref[st] ||= []).push(+(acc[q] / cnt[q]).toFixed(2)); }
      picMs.push(+(acc[j] / Math.max(1, cnt[j])).toFixed(2));
    }
    out.carve[name] = { msTotal: ms, frames: fr, ref, tiles: E.cuts.stats.tiles, rects: E.cuts.stats.rects, pictureMs: picMs };
  }
}
if (want.includes('fields')) {
  // the fields after a few scenarios with no cut (run on two builds and compare: the half-plane line must not change
  // a round time brush, and the cuts must change nothing while there are none)
  const sim = E.sim, flat = Object.values(sim.fields).filter(f => f.depth === 1), BY = { rgba16float: 8, r32float: 4, rgba32float: 16 };
  const hash = async () => { const o = {};
    for (const f of flat) for (let c = 0; c < 2; c++) {
      const bytes = BY[f.format], row = Math.ceil(f.n * bytes / 256) * 256, buf = sim.device.createBuffer({ size: row * f.n, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      const enc = sim.device.createCommandEncoder(); enc.copyTextureToBuffer({ texture: f.tex[c] }, { buffer: buf, bytesPerRow: row }, [f.n, f.n]); sim.device.queue.submit([enc.finish()]);
      await buf.mapAsync(GPUMapMode.READ); const w = new Uint32Array(buf.getMappedRange().slice(0)); buf.unmap(); buf.destroy();
      let a = 0x811c9dc5 | 0; for (let i = 0; i < w.length; i++) a = Math.imul(a ^ w[i], 16777619);
      o[f.name + 'ab'[c]] = (a >>> 0).toString(16);
    } return o; };
  const P = { x: g.player.x, z: g.player.z };
  const SC = {
    dry: async () => { await h.run(20); },
    slow: async () => { h.brush(0, { kind: 16, x: P.x, z: P.z, r: 60, s: 0.8, mode: 0 }); await h.run(10); h.clearBrushes(); await h.run(6); },
    stop: async () => { h.brush(0, { kind: 16, x: P.x, z: P.z, r: 1e5, s: 0.98, mode: 3 }); await h.run(10); h.clearBrushes(); await h.run(6); },
    rewind: async () => { h.brush(0, { kind: 3, x: P.x + 20, z: P.z, r: 12, s: 2 }); await h.run(8); h.brush(0, { kind: 16, x: P.x + 20, z: P.z, r: 25, s: 1, mode: 2 }); await h.run(8); h.clearBrushes(); await h.run(6); },
    frames: async () => { for (let i = 0; i < 6; i++) { E.frame(g.scene); await E.device.queue.onSubmittedWorkDone(); } },
  };
  out.fields = {};
  for (const k of Object.keys(SC)) {
    h.clearBrushes(); g.engine.flowers.clearGrown?.(); sim.reset(); E.time = 0; E.frameNo = 0; g.world.time = 0;
    await h.run(6); await SC[k](); out.fields[k] = await hash();
  }
}
T.onResult = null; E.onGpuDone = null;
return out;
