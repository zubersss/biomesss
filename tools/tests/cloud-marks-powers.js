// The powers' marks on the clouds with the powers themselves (CLOUD_EDIT in wgsl/clouds.js): ?views=
//   hole: the black hole (a gather held on the smallest area), looked up at: the cloud it winds in and swallows
//   storm: the storm the lightning power calls, 1.2 km ahead, seen from the ground; then heat burns a hole in its middle
//          (no rain under the hole), seen again
//   gather: a lift held 1.2 km ahead, seen from ?H m up (default 150: under the cloud base, 370-490 m up)
// Marks are painted only on drawn frames, and the casts run the simulation without drawing, so after each cast the
// power's stamps are painted ?fast times faster (default 8) for ?paint drawn frames (default 16).
// node tools/phys.cjs tools/tests/cloud-marks-powers.js --url "?place=prairie&nogov&nofolk&views=hole,storm" --out shots/cmp.png --w 1204 --h 540
const prm = new URLSearchParams(location.search);
const only = (prm.get('views') || 'hole,storm').split(',');
const P = g.powers, E = g.engine, ed = E.cloudEdit, out = {}, fast = +(prm.get('fast') || 8), paint = +(prm.get('paint') || 16);
const [sx, sz] = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
const GRAVITY = 3, LIGHTNING = 5;
const ahead = (x, z, yaw, d) => [x + Math.sin(yaw) * d, z - Math.cos(yaw) * d];
const sky = () => { g.world.sky.rainCall = P.sky.rain; g.world.sky.rainX = P.sky.rainX; g.world.sky.rainZ = P.sky.rainZ; g.world.sky.rainRadius = P.sky.radius || 90; };
const cast = async (sel, x, z, area, ms) => {
  const input = { sel, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
  const aim = { x, y: g.map.solidAt(x, z), z };
  for (let t = 0; t <= ms; t += 33.3) { input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; sky(); await h.run(1); }
  input.cast.down = false; input.cast.released = true; input.cast.heldMs = ms; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.released = false;
};
// drawn frames with the powers held as they are (their stamps painted faster)
const hold = async (frames, map) => {
  const u = P.update; P.update = () => P.hint; const st0 = E._editStamp;
  E._editStamp = (x, z, R, b, ga, he) => { const m = map ? map(x, z) : null; st0(m ? m[0] : x, m ? m[1] : z, R, b * fast, ga * fast, he * fast); };
  const rc = g.world.sky.rainCall;
  try { for (let i = 0; i < frames; i++) { g.world.sky.rainCall = rc; await h.show(1); } } finally { P.update = u; E._editStamp = st0; }
};
const still = async name => { const u = P.update; P.update = () => P.hint; const rc = g.world.sky.rainCall; try { await h.show(10); g.world.sky.rainCall = rc; await h.shot(name); } finally { P.update = u; } };
const stand = async (x, z, yaw, pitch) => { await h.stand(x, z, yaw, pitch, 7); await h.run(2); };
const fly = async (x, z, H, yaw, pitch) => {
  h.look(x, z, yaw, pitch, 24);
  g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
};
g.pause(true); await h.run(6);
if (only.includes('hole')) {
  const [tx, tz] = ahead(sx, sz, yaw0, 70); await stand(sx, sz, yaw0, -0.75); await still('hole-before');
  await cast(GRAVITY, tx, tz, 0.0, 6200);
  await hold(paint);
  out.hole = { live: ed.live, boundB: +ed.bx.toFixed(3), hole: g.scene.hole ? Array.from(g.scene.hole, v => +v.toFixed(1)) : null };
  await stand(sx, sz, yaw0, -0.75); await still('hole-up');
  E.resetSky(); h.clearBrushes();
}
if (only.includes('storm')) {
  const [tx, tz] = ahead(sx, sz, yaw0, 1200);
  await cast(LIGHTNING, tx, tz, 1.0, 9000);
  g.world.sky.rainCall = 1; g.world.sky.rainX = tx; g.world.sky.rainZ = tz;
  await stand(sx, sz, yaw0, -0.12); await still('storm');
  // heat in the storm's middle (its brush off the map, its stamp moved there)
  h.clearBrushes(); h.brush(0, { x: -9000, z: -9000, r: 50, kind: 2, s: 3500, mode: 1, last: 1 });
  await hold(paint, (x, z) => x < -4000 ? [tx, tz] : null);
  h.clearBrushes();
  out.storm = { live: ed.live, boundB: +ed.bx.toFixed(3), boundG: +ed.by.toFixed(3) };
  await stand(sx, sz, yaw0, -0.12); await still('storm-burnt');
  E.resetSky();
}
if (only.includes('gather')) {
  const [tx, tz] = ahead(sx, sz, yaw0, 1200);
  const H = +(prm.get('H') || 150); await fly(sx, sz, H, yaw0, -0.05); await still('gather-before');
  h.clearBrushes(); h.brush(0, { x: -9000, z: -9000, r: 50, kind: 4, s: 3, mode: 3, last: -1 });
  await hold(paint, (x, z) => x < -4000 ? [tx, tz] : null);
  h.clearBrushes();
  out.gather = { live: ed.live, boundG: +ed.by.toFixed(3) };
  await fly(sx, sz, H, yaw0, -0.05); await still('gather-after');
}
return out;
