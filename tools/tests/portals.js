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
const lookPitch = +(prm.get('pitch') || 0.05);
const dist = +(prm.get('dist') || 20), view = prm.get('view') || 'front', walk = prm.get('walk') === '1', frames = +(prm.get('frames') || 6);
const [sx, sz] = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true); await h.run(6);
// (nothing made on the GPU from here on: the doorways, their view and their passage use only what was made at load)
const dev = E.device, made = [], orig = {};
for (const n of ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createShaderModule',
  'createBindGroupLayout', 'createPipelineLayout', 'createBindGroup', 'createTexture', 'createBuffer', 'createSampler']) {
  orig[n] = dev[n]; dev[n] = function (desc) { made.push(n + ' ' + ((desc && desc.label) || '')); return orig[n].call(this, desc); };
}
if (prm.get('noplants')) { E.parts.plants = false; }      // (to compare the view through with the carried eye's land alone)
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
// views=front:10,front:40,side,behind,up: several pictures in one run (the pair made once), each named view-dist
const many = prm.get('views');
if (many) {
  out.views = {};
  for (const item of many.split(',')) {
    const [v, ds] = item.split(':'), d = +(ds || dist);
    let x, z, yw, pitch = lookPitch;
    if (v === 'front') { x = pt[0] + nA[0] * d; z = pt[1] + nA[1] * d; }
    else if (v === 'side') { x = pt[0] + Math.cos(ya) * d; z = pt[1] + Math.sin(ya) * d; }
    else if (v === 'behind') { x = pt[0] - nA[0] * d; z = pt[1] - nA[1] * d; }
    else if (v === 'up') { x = pt[0] + nA[0] * 60; z = pt[1] + nA[1] * 60; pitch = 0.9; }
    else continue;
    yw = yawTo(x, z, pt[0], pt[1]);
    g.player.flying = false; await put(x, z, yw, v === 'up' ? 0.05 : pitch);
    if (v === 'up') { g.player.flying = true; g.player.y = g.map.solidAt(x, z) + 100; g.camera.pitch = pitch; await h.run(2); }
    await still(v + (ds ? '-' + ds : ''));
    const pv = E.portal; out.views[item] = { drawn: pv.drawn, which: pv.which, view: pv.drawn ? [pv.w, pv.h] : 0, pieces: pv.pieces };
  }
  g.player.flying = false;
} else if (!walk) {
  let x, z, yw, pitch = lookPitch;
  if (view === 'front') { x = pt[0] + nA[0] * dist; z = pt[1] + nA[1] * dist; yw = yawTo(x, z, pt[0], pt[1]); }
  else if (view === 'side') { x = pt[0] + Math.cos(ya) * dist; z = pt[1] + Math.sin(ya) * dist; yw = yawTo(x, z, pt[0], pt[1]); }
  else if (view === 'behind') { x = pt[0] - nA[0] * dist; z = pt[1] - nA[1] * dist; yw = yawTo(x, z, pt[0], pt[1]); }
  else if (view === 'up') { x = pt[0] + nA[0] * 60; z = pt[1] + nA[1] * 60; yw = yawTo(x, z, pt[0], pt[1]); pitch = 0.9; }
  if (view === 'exit') {
    // the carried eye: the front view's eye carried through the pair (the camera's own place, carried)
    x = pt[0] + nA[0] * dist; z = pt[1] + nA[1] * dist; yw = yawTo(x, z, pt[0], pt[1]);
    await put(x, z, yw, pitch); await h.show(2);
    // carried as the game carries the player and the camera through the doorway (main.js portalPassage)
    const pl = g.player, cam = g.camera, c = P.portalCarry(0, pl.x, pl.y, pl.z, 0, 0);
    pl.x = c.x; pl.z = c.z; pl.y = Math.max(c.y, g.map.solidAt(c.x, c.z)); pl.yaw += c.turn;
    const f = P.portalCarry(0, cam._fx, cam._fy, cam._fz, 0, 0); cam.carry(f.turn, f.x, f.y, f.z);
    out.carried = [pl.x, pl.z, pl.yaw];
    // (the doorways hidden for this picture: the carried eye stands behind the way out, which would hide the view)
    // (and the eye pinned on the carried eye the view through was drawn from: the game's camera pulls its eye in
    // when a dune stands behind it, which is the camera's way and not the doorway's; pin=0 to see the game's own)
    const want = Array.from(E.portal._eye), up0 = cam.update;
    // (only the eye moves, yaw and pitch kept: the matrices shifted by the move d. view and viewProj: M T(-d);
    // invViewProj: T(d) M)
    const shift = (m, d) => { for (let i = 0; i < 4; i++) m[12 + i] -= m[i] * d[0] + m[4 + i] * d[1] + m[8 + i] * d[2]; };
    const shiftInv = (m, d) => { for (let c = 0; c < 4; c++) for (let i = 0; i < 3; i++) m[c * 4 + i] += d[i] * m[c * 4 + 3]; };
    if (prm.get('pin') !== '0') cam.update = function (...a) {
      up0.apply(this, a);
      const d = [want[0] - this.x, want[1] - this.y, want[2] - this.z];
      this.x = want[0]; this.y = want[1]; this.z = want[2];
      shift(this.view, d); shift(this.viewProj, d); shiftInv(this.invViewProj, d);
    };
    const open = P.portals[3]; P.portals[3] = 0;
    try { await still('exit'); } finally { P.portals[3] = open; cam.update = up0; }
    out.pinned = want.map(v => +v.toFixed(2)); out.camEye = [cam.x, cam.y, cam.z].map(v => +v.toFixed(2));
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
    // (along the player's own way: the doorway turns it, as it turns the player)
    const pl = g.player, vl = Math.hypot(pl.vx, pl.vz), dx = i && vl > 0.1 ? pl.vx / vl : -nA[0], dz = i && vl > 0.1 ? pl.vz / vl : -nA[1];
    pl.x += dx * 0.12; pl.z += dz * 0.12; pl.vx = dx * 3.6; pl.vz = dz * 3.6;
    await h.show(1);
    seen.push([+g.player.x.toFixed(1), +g.player.z.toFixed(1)]);
    if (i === 46) {
      await still('doorway');
      const cam = g.camera, pv = E.portal, ey = pv._eye, sx = (k, x, z) => +P.portalSide(k, x, z).toFixed(2);
      out.doorway = { player: [pl.x, pl.y, pl.z].map(v => +v.toFixed(1)), cam: [cam.x, cam.y, cam.z].map(v => +v.toFixed(1)), camSides: [sx(0, cam.x, cam.z), sx(1, cam.x, cam.z)],
        playerSides: [sx(0, pl.x, pl.z), sx(1, pl.x, pl.z)], drawn: pv.drawn, which: pv.which, box: Array.from(pv.box).map(v => +v.toFixed(2)),
        eye: Array.from(ey).map(v => +v.toFixed(1)), eyeGround: +g.map.solidAt(ey[0], ey[2]).toFixed(1), camGround: +g.map.solidAt(cam.x, cam.z).toFixed(1) };
    }
  }
  await still('after');
  out.path = seen.filter((v, i) => i % 10 === 0);
}
for (const n in orig) dev[n] = orig[n];
out.gpuCreated = made;
return out;
