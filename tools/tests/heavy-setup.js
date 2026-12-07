// A heavy scene, for tools/prof-page.cjs: at the start, a whole-map storm, whole-map rain, wind, mist and slowed time,
// a wide fire, a wide freeze and a bloom, each held and let go (in big steps: the test's GPU is a slow software one).
// &calm=1 casts nothing (the same scene, to compare).
const prm = new URLSearchParams(location.search), P = g.powers;
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
g.pause(true); await h.run(4);
h.look(sx, sz, yaw, 0.05); await h.run(2);
const aim = { x: sx + Math.sin(yaw) * 60, y: 0, z: sz - Math.cos(yaw) * 60, hit: true }; aim.y = g.map.solidAt(aim.x, aim.z);
const input = { sel: -1, area: 0, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const up = dt => { if (P.air) P.air.on = false; P.update(dt, input, g.player, aim, g.camera.yaw, g.map.size); };
const hold = (sel, area, ms, dir) => {
  input.sel = sel; input.area = area; const c = input.cast; c.down = true; c.pressed = true; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0; c.hasDir = !!dir;
  for (let t = 0; t <= ms; t += 250) { c.heldMs = t; up(0.25); c.pressed = false; }
  c.down = false; c.released = true; up(1 / 30); c.released = false; input.sel = -1; up(1 / 30);
};
if (!prm.get('calm')) for (const [sel, area, ms, dir] of [[5, 1, 5300], [2, 1, 4000], [0, 1, 3000, [1, 0]], [6, 1, 3000], [8, 1, 2000], [1, 0.8, 3000], [4, 0.8, 3000], [7, 0.8, 2000]]) hold(sel, area, ms, dir);
await h.show(4);
return { storms: Array.from(P.storms.slice(0, 36)).filter((v, i) => i % 12 === 3).map(v => +v.toFixed(2)), hint: P.hint };
