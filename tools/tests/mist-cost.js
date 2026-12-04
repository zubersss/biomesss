// What mist and time over a wide area cost the picture and the simulation, timed by the GPU's own stopwatch: the
// drawing (the frame's wall time with the simulation and the clouds off: the software GPU stamps no render pass) with no mist, with
// a whole-map bank at full, and a 300 m bank; and the simulation's stages summed with no time brush and with time
// turned back over the whole map. Alternating runs of ?n frames (default 10), ?rounds times (default 2), one view.
// On an older build (no banks) only the 'off' and the time runs mean anything: the 'before' of the same view.
// node tools/phys.cjs tools/tests/mist-cost.js --url "?place=prairie&nogov&nofolk" --w 1204 --h 540
const prm = new URLSearchParams(location.search);
const E = g.engine, P = g.powers, out = {}, n = +(prm.get('n') || 10), rounds = +(prm.get('rounds') || 2);
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0.785;
const MIST = 6;
g.pause(true); await h.run(6);
await h.stand(sx, sz, yaw, +(prm.get('pitch') || 0.1), 9);
const T = E.timer, names = T ? T.names || [] : [];
out.timer = !!T;
if (!T) return { timer: false };
const sims = names.map((s, i) => s.startsWith('sim: ') ? i : -1).filter(i => i >= 0);
const onR = T.onResult;
// (the software GPU stamps no render pass: the picture is timed by the wall clock, the simulation and the clouds off,
// so that what is left is the drawing; the simulation by its own stages' stamps, each the mean of the frames it ran)
const measure = async pic => {
  const sum = new Float64Array(names.length), cnt = new Float64Array(names.length);
  for (const k of ['sim', 'clouds']) E.parts[k] = !pic;
  await h.show(2);
  T.onResult = (f, ms, busy, ran) => { for (const i of sims) if (ran[i]) { sum[i] += ms[i]; cnt[i]++; } };
  // (and the page's own work a frame: the whole frame, and the engine's part of it)
  const pf = g.pacer.onFrame, ef = E.frame; let cpu = 0, eng = 0, nf = 0;
  g.pacer.onFrame = function (...a) { const t = performance.now(); const r = pf.apply(this, a); cpu += performance.now() - t; nf++; return r; };
  E.frame = function (...a) { const t = performance.now(); const r = ef.apply(this, a); eng += performance.now() - t; return r; };
  const t0 = performance.now(); await h.show(n); const wall = (performance.now() - t0) / n;
  g.pacer.onFrame = pf; E.frame = ef;
  T.onResult = onR; E.parts.sim = true; E.parts.clouds = true;
  let sim = 0; const per = {}; for (const i of sims) if (cnt[i]) { sim += sum[i] / cnt[i]; per[names[i].slice(5)] = +(sum[i] / cnt[i]).toFixed(1); }
  const page = { cpu: +(cpu / Math.max(nf, 1)).toFixed(1), engine: +(eng / Math.max(nf, 1)).toFixed(1), calls: nf };
  return pic ? { wall: +wall.toFixed(1), ...page } : { sim: +sim.toFixed(1), per, ...page };
};
const u0 = P.update, hasBanks = !!P.banks;
const step = input => u0.call(P, 1 / 30, input, g.player, { x: sx + 40, y: g.map.solidAt(sx + 40, sz), z: sz }, g.camera.yaw, g.map.size);
const idle = { sel: 0, area: 0, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
const lay = area => { P.reset(); const input = { sel: MIST, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
  step(input); input.cast.pressed = false; for (let t = 33.3; t <= 8000; t += 33.3) { input.cast.heldMs = t; step(input); } };
const off = () => { P.reset(); step(idle); h.clearBrushes(); };
const cases = {
  off,
  whole: () => { if (hasBanks) lay(1); h.clearBrushes(); },
  bank300: () => { if (hasBanks) lay(0.95 * Math.log(300 / 4) / Math.log(375)); h.clearBrushes(); },
  simOff: off,
  simRewindWhole: () => { off(); h.brush(0, { x: sx, z: sz, r: 1e5, kind: 16, s: 1, mode: 2, last: 1 }); },
};
const runs = [];
P.update = () => P.hint;
try {
  for (let r = 0; r < rounds; r++) for (const [name, set] of Object.entries(cases)) {
    P.update = u0; set(); P.update = () => P.hint; await h.show(3);
    runs.push({ name, ...(await measure(!name.startsWith('sim'))), banks: hasBanks ? Array.from(P.banks).slice(0, 4).map(v => +v.toFixed(2)) : null });
  }
} finally { P.update = u0; h.clearBrushes(); }
out.runs = runs;
const mean = (k, f) => { const r = runs.filter(x => x.name === k && x[f] !== undefined); return r.length ? +(r.reduce((a, x) => a + x[f], 0) / r.length).toFixed(1) : null; };
out.mean = Object.fromEntries(Object.keys(cases).map(k => [k, k.startsWith('sim') ? mean(k, 'sim') : mean(k, 'wall')]));
out.cpu = Object.fromEntries(Object.keys(cases).map(k => [k, [mean(k, 'cpu'), mean(k, 'engine'), mean(k, 'calls')]]));
return out;
