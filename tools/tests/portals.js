// The doorways of space in the game: a pair (or one) made ahead of the eye through the real Powers (thumbs faked),
// opened in full, then pictures from where ?view says; and, with walk=1, the player walked through the way in.
// node tools/phys.cjs tools/tests/portals.js --url "?place=prairie&nogov&nofolk&form=pair&dist=10&view=front" --out shots/p.png --w 1204 --h 540
//   form   pair (default: slid straight away, the way out 15 + 135 x str m further) | turn (slid to the right: the way
//          out faces right) | one (one doorway, unlinked)
//   str    how far the pair is slid 0..1 (default 0.3: the way out about 55 m on)
//   area   the size slider (default 0.85: about 12 m half-width)
//   dist   how far ahead of the eye the way in stands, m (default 20)
//   view   front (default: the eye dist m in front of the way in, looking at it) | side | behind | up (100 m over it)
//          | exit (the carried eye: where the eye would be if it had already gone through, for the side by side)
//   walk   1: walk the player through the way in (pictures before, in the doorway, after)
//   frames frames drawn before each picture (default 6)
const prm = new URLSearchParams(location.search), P = g.powers, E = g.engine, out = {};
const form = prm.get('form') || 'pair', str = +(prm.get('str') || 0.3), area = +(prm.get('area') || 0.85);
const dist = +(prm.get('dist') || 20), view = prm.get('view') || 'front', walk = prm.get('walk') === '1', frames = +(prm.get('frames') || 6);
const [sx, sz] = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true); await h.run(6);
await h.stand(sx, sz, yaw0, 0.05, 7);
const fwd = [Math.sin(yaw0), -Math.cos(yaw0)];
const aimAt = [sx + fwd[0] * dist, sz + fwd[1] * dist];
const input = { sel: 9, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: form !== 'one', mag: str, peak: str } };
if (form === 'pair') { input.cast.dy = 1; } else if (form === 'turn') { input.cast.dx = 1; }
const aim = { x: aimAt[0], y: g.map.solidAt(aimAt[0], aimAt[1]), z: aimAt[1] };
const step = () => P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
for (let t = 0; t <= 2000; t += 33.3) { input.cast.heldMs = t; step(); input.cast.pressed = false; await h.run(1); }
input.cast.down = false; input.cast.released = true; step(); input.cast.released = false;
for (let i = 0; i < 30; i++) { step(); await h.run(1); }
out.portals = Array.from(P.portals).map(v => +v.toFixed(2));
const pt = P.portals, ya = pt[8], nA = [Math.sin(ya), -Math.cos(ya)], gA = pt[10];
// a picture with the powers held still
const still = async name => { const u = P.update; P.update = () => P.hint; try { await h.show(frames); await h.shot(name); } finally { P.update = u; } };
// put the eye: the player stands at (x, z) facing yaw, the camera behind them
const put = async (x, z, yaw, pitch) => { await h.stand(x, z, yaw, pitch, 7); };
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, -(tz - z));
if (!walk) {
  let x, z, yw, pitch = 0.05;
  if (view === 'front') { x = pt[0] + nA[0] * dist; z = pt[1] + nA[1] * dist; yw = yawTo(x, z, pt[0], pt[1]); }
  else if (view === 'side') { x = pt[0] + Math.cos(ya) * dist; z = pt[1] + Math.sin(ya) * dist; yw = yawTo(x, z, pt[0], pt[1]); }
  else if (view === 'behind') { x = pt[0] - nA[0] * dist; z = pt[1] - nA[1] * dist; yw = yawTo(x, z, pt[0], pt[1]); }
  else if (view === 'up') { x = pt[0] + nA[0] * 60; z = pt[1] + nA[1] * 60; yw = yawTo(x, z, pt[0], pt[1]); pitch = 0.9; }
  if (view === 'exit') {
    // the carried eye: the front view's eye carried through the pair (the camera's own place, carried)
    x = pt[0] + nA[0] * dist; z = pt[1] + nA[1] * dist; yw = yawTo(x, z, pt[0], pt[1]);
    await put(x, z, yw, pitch); await h.show(2);
    const cam = g.camera, c = P.portalCarry(0, cam._fx, cam._fy, cam._fz, 0, 0);
    const turn = c.turn, cx = c.x, cz = c.z;
    // stand the player where the camera's followed point lands, turned
    await put(cx, cz, yw + turn, pitch);
    out.carried = [cx, cz, yw + turn];
    await still('exit');
  } else {
    if (view === 'up') { await put(x, z, yw, 0.05); g.player.flying = true; g.player.y = g.map.solidAt(x, z) + 100; g.camera.pitch = pitch; await h.run(2); }
    else await put(x, z, yw, pitch);
    await still(view);
  }
  const pv = E.portal; out.view = { drawn: pv.drawn, which: pv.which, w: pv.w, h: pv.h, pieces: pv.pieces, box: Array.from(pv.box).map(v => +v.toFixed(3)), eye: Array.from(pv._eye).map(v => +v.toFixed(1)) };
} else {
  // walk in from 6 m in front of the way in, straight at it
  const x0 = pt[0] + nA[0] * 6, z0 = pt[1] + nA[1] * 6, yw = yawTo(x0, z0, pt[0], pt[1]);
  await put(x0, z0, yw, 0.05); await still('before');
  const seen = [];
  for (let i = 0; i < 90; i++) {
    g.player.x -= nA[0] * 0.12; g.player.z -= nA[1] * 0.12; g.player.vx = -nA[0] * 3.6; g.player.vz = -nA[1] * 3.6;
    await h.show(1);
    seen.push([+g.player.x.toFixed(1), +g.player.z.toFixed(1)]);
    if (i === 46) await still('doorway');
  }
  await still('after');
  out.path = seen.filter((v, i) => i % 10 === 0);
}
return out;
