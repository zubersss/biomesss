// What the powers' marks cost the clouds while the map holds anything: the clouds' march and the history pass (which
// draws the shadow) timed by the GPU's own stopwatch (or, without one, frames timed by the clock with everything but
// the clouds switched off), with the plain shaders (no marks) and with the marked ones (a mark 9 km away: the march
// reads the map at every sample all the same). Reported as ratios marked / plain, alternating runs of ?n frames
// (default 12) ?rounds times (default 3), the same view. Also the painting pass while a power is at it.
// node tools/phys.cjs tools/tests/cloud-marks-cost.js --url "?place=prairie&nogov&nofolk" --w 1204 --h 540
const prm = new URLSearchParams(location.search);
const E = g.engine, ed = E.cloudEdit, out = {}, n = +(prm.get('n') || 12), rounds = +(prm.get('rounds') || 3);
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
g.pause(true); await h.run(6);
await h.stand(sx, sz, yaw, -0.3, 9);
const T = E.timer, names = T ? T.names || [] : [], onR = T ? T.onResult : null;
const slot = s => names.indexOf(s);
const iC = slot('pass: clouds'), iR = slot('pass: cloud history'), iE = slot('pass: cloud edits');
out.timer = !!T && iC >= 0;
if (!out.timer) for (const k of Object.keys(E.parts)) if (k !== 'clouds') E.parts[k] = false;
const measure = async () => {
  const acc = { c: 0, r: 0, e: 0, k: 0, wall: 0 };
  if (T) T.onResult = (f, ms) => { acc.c += ms[iC] || 0; acc.r += ms[iR] || 0; acc.e += ms[iE] || 0; acc.k++; };
  const t0 = performance.now(); await h.show(n); acc.wall = (performance.now() - t0) / n;
  if (T) T.onResult = onR;
  return acc;
};
// a mark far off (the marked shaders drawn, every sample reads the map)
const mark = async on => {
  if (!on) { E.resetSky(); await h.show(2); return; }
  const st0 = E._editStamp; E._editStamp = (x, z, R, b) => st0(x < -4000 ? sx + 9000 : x, x < -4000 ? sz : z, 400, b, 0, 0);
  h.brush(0, { x: -9000, z: -9000, r: 30, kind: 2, s: 3500, mode: 1, last: 1 }); await h.show(4); h.clearBrushes(); E._editStamp = st0; await h.show(2);
};
const runs = [];
for (let r = 0; r < rounds; r++) for (const on of [false, true]) { await mark(on); const a = await measure(); runs.push({ marks: on, live: ed.live, ...a }); }
const tot = on => runs.filter(x => x.marks === on).reduce((s, x) => ({ c: s.c + x.c, r: s.r + x.r, k: s.k + x.k, wall: s.wall + x.wall }), { c: 0, r: 0, k: 0, wall: 0 });
const p = tot(false), m = tot(true);
out.runs = runs.map(x => ({ marks: x.marks, live: x.live, clouds: +(x.c / Math.max(x.k, 1)).toFixed(3), history: +(x.r / Math.max(x.k, 1)).toFixed(3), wall: +x.wall.toFixed(1) }));
if (out.timer && p.k && m.k) { out.marchRatio = +((m.c / m.k) / (p.c / p.k)).toFixed(3); out.historyRatio = +((m.r / m.k) / (p.r / p.k)).toFixed(3); }
out.wallRatio = +(m.wall / p.wall).toFixed(3);
// the painting pass while a power is at it (heat over the player: one mark's box)
E.resetSky(); await h.show(2);
const acc = { e: 0, k: 0 };
if (T) T.onResult = (f, ms) => { if (ms[iE] > 0) { acc.e += ms[iE]; acc.k++; } };
h.brush(0, { x: -9000, z: -9000, r: 40, kind: 2, s: 3500, mode: 1, last: 1 });
const st0 = E._editStamp; E._editStamp = (x, z, R, b) => st0(sx, sz, R, b, 0, 0);
await h.show(12); h.clearBrushes(); E._editStamp = st0;
if (T) T.onResult = onR;
out.paint = { passes: acc.k, msEach: acc.k ? +(acc.e / acc.k).toFixed(3) : null, box: Array.from(ed.rx).concat(Array.from(ed.ry)) };
return out;
