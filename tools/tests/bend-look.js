// Pictures of the Space power's bend (BEND in src/game/powers.js): a Fold, then a Stretch, cast from where the player
// stands to a spot ahead, seen from behind the player; and the player running along the fold for a second, against the
// same run beside it (how far each went).
// node tools/phys.cjs tools/tests/bend-look.js --url "?place=prairie&nogov" --out shots/bend.png --w 1204 --h 540
// &dist=60 how far ahead the aim is (m)   &yaw= the way the player looks (default the start's)
const prm = new URLSearchParams(location.search);
const P = g.powers, SPACE = 9, out = {};
const [sx, sz] = g.map.meta.start;
const yaw = prm.has('yaw') ? +prm.get('yaw') : (g.map.meta.startYaw || 0), dist = +(prm.get('dist') || 60);
const fx = Math.sin(yaw), fz = -Math.cos(yaw);
const idle = { sel: SPACE, area: 0.45, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
// hold space for `steps` frames with the aim `dist` ahead (dir: the thumb slid; [0, -1] toward the eye: a stretch)
async function cast(steps, dir, mag = 1) {
  // (the aim is worked out afresh every frame from where the player stands, as the game's is from the eye: a fixed aim
  // was left behind when the window moved, and the lane grew to 360 m)
  const aim = { x: 0, y: 0, z: 0 };
  const reaim = () => { aim.x = g.player.x + fx * dist; aim.z = g.player.z + fz * dist; aim.y = g.map.solidAt(aim.x, aim.z); };
  reaim();
  const input = { sel: SPACE, area: 0.45, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag, peak: mag } };
  let ms = 0;
  for (let i = 0; i < steps; i++) { reaim(); input.cast.heldMs = ms; ms += 33.3; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; await h.run(1); }
  const hint = P.hint;
  input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
  for (let i = 0; i < 20; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); }
  return hint;
}
g.pause(true); g.world.bends = P.bends; await h.run(12);
await h.stand(sx, sz, yaw, -0.18, 7);
out.before = { x: g.player.x, z: g.player.z };
await h.shot('none');
out.fold = await cast(90);
out.bends = P.bends.map(b => ({ k: +b.k.toFixed(2), w: +b.w.toFixed(1), on: +b.on.toFixed(2), L: +Math.hypot(b.bx - b.ax, b.bz - b.az).toFixed(1) }));
await h.show(6); await h.shot('fold');
// how far a step along it goes: the powers' own answer at its middle
const mid = P.bendAt(sx + fx * dist / 2, sz + fz * dist / 2); out.foldMid = { m: +mid.m.toFixed(2) };
P.reset(); await h.stand(sx, sz, yaw, -0.18, 7);
out.stretch = await cast(60, [0, -1], 1);
await h.show(6); await h.shot('stretch');
out.stretchMid = { m: +P.bendAt(sx + fx * dist / 2, sz + fz * dist / 2).m.toFixed(3) };
P.reset();
return out;
