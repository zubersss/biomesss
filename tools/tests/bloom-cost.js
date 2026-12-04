// What bloom costs the GPU: the flowers' stages (their field's own, and the near flowers and grass), the particles
// and the picture, timed by the GPU's own stopwatch over ?n frames (default 20): with no bloom, with a bloom of the
// size ?size (metres or `whole`; default whole) held at full, and after letting go. Mean ms per stage (stages that
// rest show their mean over all frames). Run the same script on an older build to compare.
// node tools/phys.cjs tools/tests/bloom-cost.js --url "?place=desert&nogov&nofolk&size=whole" --w 1204 --h 540
const prm = new URLSearchParams(location.search), P = g.powers, E = g.engine, out = {};
const n = +(prm.get('n') || 20), size = prm.get('size') || 'whole';
const T = E.timer, names = T ? T.names || [] : [];
out.timer = !!T;
if (!T) return out;
const want = names.map((s, i) => [s, i]).filter(([s]) => /flower|grass|particle|picture|screen|ground/.test(s));
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
g.pause(true); await h.run(8);
await h.stand(sx, sz, yaw, -0.12, 7);
const aim = { x: sx + Math.sin(yaw) * 30, y: 0, z: sz - Math.cos(yaw) * 30 }; aim.y = g.map.solidAt(aim.x, aim.z);
const measure = async () => {
  const acc = new Float64Array(names.length); let k = 0;
  const prev = T.onResult;
  T.onResult = (f, ms, ...rest) => { if (prev) prev(f, ms, ...rest); for (let i = 0; i < names.length; i++) acc[i] += ms[i] || 0; k++; };
  await h.show(n);
  T.onResult = prev;
  const o = {}; let sum = 0;
  for (const [s, i] of want) o[s] = +(acc[i] / Math.max(k, 1)).toFixed(3);
  for (let i = 0; i < names.length; i++) sum += acc[i] / Math.max(k, 1);
  o.total = +sum.toFixed(2); o.frames = k;
  return o;
};
out.none = await measure();
// held at full: after each step of the powers the bloom brush is put back in slot 0, as a thumb held down would keep it
const R = size === 'whole' ? 1e5 : +size, mx = size === 'whole' ? g.map.size / 2 : aim.x, mz = size === 'whole' ? g.map.size / 2 : aim.z;
const up = P.update;
P.update = function (...a) { const r = up.apply(this, a); this._set(0, mx, mz, R, 9, 0, 0, 1, 0, mx, mz, aim.y, 1); return r; };
P._set(0, mx, mz, R, 9, 0, 0, 1, 0, mx, mz, aim.y, 1);
for (let i = 0; i < 30; i++) await h.run(1);
out.held = await measure();
P.update = up; P._clear(0);
await h.run(30);
out.after = await measure();
out.place = g.map.meta.id; out.size = size;
return out;
