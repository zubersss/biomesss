// H9: does the air of a power reach the hero's cloth? The Wind power cast from where the player stands, aimed ahead;
// each frame the PROBE lane at the player (wgsl/sim.js: what main.js hands the cloth as world.heroAir) is read:
// the horizontal wind and the plume's w. Then the same with a grass fire lit beside the player (the plume).
// node tools/phys.cjs tools/tests/hero-air.js --url "?place=prairie&nogov&nofolk" --out shots/ha.png --w 400 --h 300
const P = g.powers, WIND = 0, out = {};
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0, fx = Math.sin(yaw), fz = -Math.cos(yaw);
const pr = g.engine.sim.probe;
async function cast(sel, steps, dist = 12) {
  const aim = { x: g.player.x + fx * dist, y: 0, z: g.player.z + fz * dist, hit: true }; aim.y = g.map.solidAt(aim.x, aim.z);
  const input = { sel, area: 0.45, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
  const idle = { sel, area: 0.45, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
  const seen = []; let ms = 0;
  const look = () => seen.push([+Math.hypot(pr[4], pr[5]).toFixed(2), +(pr[54] || 0).toFixed(2), +(pr[9] || 0).toFixed(2)]);
  for (let i = 0; i < steps; i++) { input.cast.heldMs = ms; ms += 33.3; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; await h.run(1); look(); }
  input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
  for (let i = 0; i < 40; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); look(); }
  return seen;
}
g.pause(true); await h.run(12);
await h.stand(sx, sz, yaw, 0.1, 6);
out.before = [+Math.hypot(pr[4], pr[5]).toFixed(2), +(pr[54] || 0).toFixed(2)];
const w = await cast(WIND, 30);
out.wind = { most: Math.max(...w.map(r => r[0])), mostW: Math.max(...w.map(r => r[1])), trace: w.filter((_, i) => i % 5 === 0).map(r => r.join('/')).join(' ') };
await h.shot('after-wind');
return out;
