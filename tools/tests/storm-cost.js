// What a storm costs the GPU: the stages and passes it touches (the air's two stages, the clouds, their history
// and marks, the wind, the particles, the picture), timed by the GPU's own stopwatch over ?n frames (default 20),
// first with no storm, then with storms of the sizes in ?sizes (comma list of metres or `whole`; default 50,whole),
// each held to full strength and let go; ?three=1 adds three storms let go at once. Reported as mean ms per stage
// (stages that rest show their mean over all frames). Run the same script on an older build to compare.
// node tools/phys.cjs tools/tests/storm-cost.js --url "?place=prairie&nogov&nofolk&sizes=50,whole" --w 1204 --h 540
const prm = new URLSearchParams(location.search), P = g.powers, E = g.engine, out = {};
const n = +(prm.get('n') || 20), sizes = (prm.get('sizes') || '50,whole').split(',').filter(Boolean);
const T = E.timer, names = T ? T.names || [] : [];
out.timer = !!T;
if (!T) return out;
const want = names.map((s, i) => [s, i]).filter(([s]) => /air|cloud|rain|wind|particle|picture|screen|light|edits/.test(s));
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
g.pause(true); await h.run(8);
await h.stand(sx, sz, yaw, -0.12, 7);
const aim = { x: sx + Math.sin(yaw) * 60, y: 0, z: sz - Math.cos(yaw) * 60 }; aim.y = g.map.solidAt(aim.x, aim.z);
const input = { sel: 5, area: 0, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const step = () => P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
const areaOf = s => s === 'whole' ? 1 : 0.95 * Math.log(+s / 4) / Math.log(1500 / 4);
const measure = async () => {
  const acc = new Float64Array(names.length); let k = 0;
  const prev = T.onResult;
  T.onResult = (f, ms, ...rest) => { if (prev) prev(f, ms, ...rest); for (let i = 0; i < names.length; i++) acc[i] += ms[i] || 0; k++; };
  await h.show(n);                       // (the game runs: its own loop steps the powers and the simulation)
  T.onResult = prev;
  const o = {}; let sum = 0;
  for (const [s, i] of want) { o[s] = +(acc[i] / Math.max(k, 1)).toFixed(3); }
  for (let i = 0; i < names.length; i++) sum += acc[i] / Math.max(k, 1);
  o.total = +sum.toFixed(2); o.frames = k;
  return o;
};
const hold = async (area, ms) => {
  input.area = area; const c = input.cast; c.down = true; c.pressed = true;
  for (let t = 0; t <= ms; t += 33.3) { c.heldMs = t; step(); c.pressed = false; await h.run(1); }
  c.down = false; c.released = true; step(); c.released = false;
};
await h.show(6);
out.none = await measure();
for (const s of sizes) {
  P.reset();
  await hold(areaOf(s), 5300);
  await h.run(20);
  out[s] = await measure();
}
if (prm.get('three')) {
  P.reset();
  for (const d of [-300, 0, 300]) { aim.x = sx + Math.sin(yaw) * 60 + Math.cos(yaw) * d; aim.z = sz - Math.cos(yaw) * 60 + Math.sin(yaw) * d; await hold(areaOf('150'), 2500); }
  await h.run(20);
  out.three150 = await measure();
}
out.marks = E.cloudEdit ? { live: E.cloudEdit.live, n: E.cloudEdit.n } : null;
return out;
