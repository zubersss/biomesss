// What mist and time over a wide area cost the picture and the simulation, timed by the GPU's own stopwatch: the
// picture pass ('pass: picture', which draws the ground, plants, folk and the sky with their air) with no mist, with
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
const iP = names.indexOf('pass: picture'), sims = names.map((s, i) => s.startsWith('sim: ') ? i : -1).filter(i => i >= 0);
const onR = T.onResult;
const measure = async () => {
  const acc = { p: 0, s: 0, k: 0, ks: 0 };
  T.onResult = (f, ms) => { acc.p += ms[iP] || 0; acc.k++; let s = 0, any = false; for (const i of sims) { if (ms[i] > 0) any = true; s += ms[i] || 0; } if (any) { acc.s += s; acc.ks++; } };
  await h.show(n); T.onResult = onR;
  return { picture: +(acc.p / Math.max(acc.k, 1)).toFixed(3), sim: +(acc.s / Math.max(acc.ks, 1)).toFixed(3), frames: acc.k };
};
const u0 = P.update, hasBanks = !!P.banks;
const step = input => u0.call(P, 1 / 30, input, g.player, { x: sx + 40, y: g.map.solidAt(sx + 40, sz), z: sz }, g.camera.yaw, g.map.size);
const idle = { sel: 0, area: 0, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
const lay = area => { P.reset(); const input = { sel: MIST, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
  step(input); input.cast.pressed = false; for (let t = 33.3; t <= 8000; t += 33.3) { input.cast.heldMs = t; step(input); } };
const cases = {
  off: () => { P.reset(); step(idle); h.clearBrushes(); },
  whole: () => { if (hasBanks) lay(1); h.clearBrushes(); },
  bank300: () => { if (hasBanks) lay(0.95 * Math.log(300 / 4) / Math.log(375)); h.clearBrushes(); },
  rewindWhole: () => { P.reset(); step(idle); h.clearBrushes(); h.brush(0, { x: sx, z: sz, r: 1e5, kind: 16, s: 1, mode: 2, last: 1 }); },
};
const runs = [];
P.update = () => P.hint;
try {
  for (let r = 0; r < rounds; r++) for (const [name, set] of Object.entries(cases)) {
    P.update = u0; set(); P.update = () => P.hint; await h.show(3);
    runs.push({ name, ...(await measure()), banks: hasBanks ? Array.from(P.banks).slice(0, 4).map(v => +v.toFixed(2)) : null });
  }
} finally { P.update = u0; h.clearBrushes(); }
out.runs = runs;
const mean = (k, f) => { const r = runs.filter(x => x.name === k); return +(r.reduce((s, x) => s + x[f], 0) / r.length).toFixed(3); };
out.mean = Object.fromEntries(Object.keys(cases).map(k => [k, { picture: mean(k, 'picture'), sim: mean(k, 'sim') }]));
return out;
