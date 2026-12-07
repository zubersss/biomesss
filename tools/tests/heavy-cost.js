// What a heavy scene costs: a whole-map storm, with whole-map rain, wind, mist and slowed time, a wide fire and a
// wide freeze cast on top (the owner, build 924: "things start to slow down when the storm and a bunch of abilities
// are used through out the whole map"). Over ?n frames (default 20) each: first with nothing cast, then after each
// power is added. Reported: the GPU's own stopwatch per stage and pass (mean ms; stages that rest count as 0), and the
// page's own work per part (mean ms: the powers, the folk, the engine's frame, the whole page).
// node tools/phys.cjs tools/tests/heavy-cost.js --url "?place=prairie&nogov&n=20" --w 1204 --h 540
// &only=storm,rain  the steps to take (default all)   &top=12  how many of the dearest stages to list
// &once=1  every power cast first, then one measure (calm, then all)   &passes=1  the drawing passes only (not the
// simulation's stages: on the test's software GPU those are dear out of all measure with the phone's)
const prm = new URLSearchParams(location.search), P = g.powers, E = g.engine, out = {};
const n = +(prm.get('n') || 20), top = +(prm.get('top') || 12), once = prm.get('once') === '1', passes = prm.get('passes') === '1';
const T = E.timer, names = T ? T.names || [] : [];
if (T) T.maxMs = 1e5;          // (the software GPU takes over a second over the picture pass)
out.timer = !!T;
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
g.pause(true); await h.run(8);
await h.stand(sx, sz, yaw, 0.05, 7);
const aim = { x: sx + Math.sin(yaw) * 60, y: 0, z: sz - Math.cos(yaw) * 60, hit: true }; aim.y = g.map.solidAt(aim.x, aim.z);
const input = { sel: 5, area: 0, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const step = () => { if (P.air) P.air.on = false; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); };
if (P.air) P.air.on = false;
// (the page's parts, timed by wrapping them: the game's own loop calls these)
const parts = { powers: [P, 'update'], folk: [g.folk, 'update'], folkFill: [g.folk, 'fill'], frame: [E, 'frame'] };
const pt = {};
for (const [k, [o, m]] of Object.entries(parts)) {
  if (!o || !o[m]) continue;
  const f = o[m]; pt[k] = 0;
  o[m] = function (...a) { const t = performance.now(); const r = f.apply(this, a); pt[k] += performance.now() - t; return r; };
}
const measure = async () => {
  const acc = new Float64Array(names.length); let k = 0;
  const prev = T ? T.onResult : null;
  if (T) T.onResult = (f, ms, ...rest) => { if (prev) prev(f, ms, ...rest); for (let i = 0; i < names.length; i++) acc[i] += ms[i] || 0; k++; };
  for (const key in pt) pt[key] = 0;
  const js0 = g.stat.js.length || 0;
  const t0 = performance.now(), f0 = g.gpu.framesShown || 0;
  await h.show(n);
  const frames = (g.gpu.framesShown || 0) - f0, wall = performance.now() - t0;
  if (T) T.onResult = prev;
  const o = { frames, wallPerFrame: +(wall / Math.max(frames, 1)).toFixed(1) };
  for (const key in pt) o['page ' + key] = +(pt[key] / Math.max(frames, 1)).toFixed(2);
  o['page all'] = +g.stat.js.mean(Math.min(n, 30)).toFixed(2);
  if (T) {
    const rows = names.map((s, i) => [s, acc[i] / Math.max(k, 1)]).filter(([s]) => !passes || !/^sim:/.test(s)).sort((a, b) => b[1] - a[1]);
    let sum = 0; for (const [, v] of rows) sum += v;
    o.gpuTotal = +sum.toFixed(2);
    o.gpu = Object.fromEntries(rows.slice(0, top).map(([s, v]) => [s, +v.toFixed(3)]));
  }
  o.particles = E.particles ? E.particles.count ?? null : null;
  return o;
};
const hold = async (sel, area, ms, dir) => {
  input.sel = sel; input.area = area; const c = input.cast; c.down = true; c.pressed = true;
  c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0; c.hasDir = !!dir;
  // (held in big steps, the simulation not stepped meanwhile: the test's GPU is a slow software one)
  for (let t = 0; t <= ms; t += 250) { c.heldMs = t; if (P.air) P.air.on = false; P.update(0.25, input, g.player, aim, g.camera.yaw, g.map.size); c.pressed = false; }
  c.down = false; c.released = true; step(); c.released = false;
  input.sel = -1; step();
};
const STEPS = [
  ['storm', 5, 1, 5300], ['rain', 2, 1, 4000], ['wind', 0, 1, 3000, [1, 0]], ['mist', 6, 1, 3000],
  ['time', 8, 1, 2000], ['fire', 1, 0.8, 3000], ['ice', 4, 0.8, 3000], ['bloom', 7, 0.8, 2000],
];
const only = prm.get('only') ? prm.get('only').split(',') : null;
await h.show(6);
out.none = await measure();
console.log('row none ' + JSON.stringify(out.none));       // (each step as it comes: the whole run is slow)
for (const [name, sel, area, ms, dir] of STEPS) {
  if (only && !only.includes(name)) continue;
  await hold(sel, area, ms, dir);
  if (once) continue;
  await h.run(2);
  out['+' + name] = await measure();
  console.log('row +' + name + ' ' + JSON.stringify(out['+' + name]));
}
if (once) { await h.run(2); out.all = await measure(); console.log('row all ' + JSON.stringify(out.all)); }
out.hint = P.hint;
out.governor = g.governor ? { level: g.governor.level ?? null } : null;
return out;
