// Pictures of the Space power's bend drawn in the world (game/bendwarp.js): a Fold cast from where the player stands
// to a spot ahead, seen from behind the player; the player inside it (some way along the lane); the lane seen from
// beside it; then a Stretch, from behind and from inside.
// node tools/phys.cjs tools/tests/bend-world.js --url "?place=prairie&nogov&dist=150" --out shots/bw.png --w 1204 --h 540
// &only=fold|stretch   &dist= how far ahead the aim is (m)   &yaw= the way the player looks (default the start's)   &pitch= (default 0.1)
const prm = new URLSearchParams(location.search);
const P = g.powers, SPACE = 9, out = {};
const [sx, sz] = g.map.meta.start;
const yaw = prm.has('yaw') ? +prm.get('yaw') : (g.map.meta.startYaw || 0), dist = +(prm.get('dist') || 150), pitch = +(prm.get('pitch') || 0.1);
const fx = Math.sin(yaw), fz = -Math.cos(yaw);
const idle = { sel: SPACE, area: 0.45, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
async function cast(steps, dir, mag = 1) {
  const aim = { x: 0, y: 0, z: 0, hit: true };
  // (the aim afresh every frame from where the player stands; not the sky: the test's eye may look at a cloud)
  const reaim = () => { aim.x = g.player.x + fx * dist; aim.z = g.player.z + fz * dist; aim.y = g.map.solidAt(aim.x, aim.z); if (P.air) P.air.on = false; };
  reaim();
  const input = { sel: SPACE, area: 0.45, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag, peak: mag } };
  let ms = 0;
  for (let i = 0; i < steps; i++) { reaim(); input.cast.heldMs = ms; ms += 33.3; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; await h.run(1); }
  const hint = P.hint;
  input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
  for (let i = 0; i < 20; i++) { reaim(); P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); }
  const b = P.bends[0];
  return { hint, k: b && +b.k.toFixed(2), w: b && +b.w.toFixed(1), L: b && +Math.hypot(b.bx - b.ax, b.bz - b.az).toFixed(1), on: b && +b.on.toFixed(2) };
}
// stand at t m along the lane and s m to its right, looking along it (turn: + to the right, radians)
async function at(t, s, turn = 0, p = pitch) {
  const b = P.bends[0], rx = -fz, rz = fx;
  await h.stand(b.ax + fx * t + rx * s, b.az + fz * t + rz * s, yaw + turn, p, 7);
  await h.show(6);
}
g.pause(true); g.world.bends = P.bends; await h.run(12);
await h.stand(sx, sz, yaw, pitch, 7);
await h.shot('none');
const only = prm.get('only');          // (&only=fold or &only=stretch: one of the two; the whole run is slow)
if (only !== 'stretch') {
  out.fold = await cast(90);
  await h.show(6); await h.shot('fold');
  await at(dist * 0.45, 0); await h.shot('fold-in');
  out.foldIn = { m: +P.bendAt(g.player.x, g.player.z).m.toFixed(2) };
  await at(dist * 0.5, -(P.bends[0].w + 25), Math.PI / 2, 0.2); await h.shot('fold-side');
  P.reset(); await h.stand(sx, sz, yaw, pitch, 7);
}
if (only === 'fold') return out;
out.stretch = await cast(60, [0, -1], 1);
await h.show(6); await h.shot('stretch');
await at(dist * 0.3, 0); await h.shot('stretch-in');
out.stretchIn = { m: +P.bendAt(g.player.x, g.player.z).m.toFixed(3) };
P.reset();
return out;
