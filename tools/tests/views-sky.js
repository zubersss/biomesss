// The clouds from the ground and from the air: a tour of pictures for judging how dense and how deep they look.
// node tools/phys.cjs tools/tests/views-sky.js --url "?place=prairie&nogov" --out shots/sky.png --w 1204 --h 540
// ?views= any of: ground (looking out), groundup (looking up past the sun's side), sun (toward the sun), a60, a300, a600,
// a1000 (flying, looking out), down1000 (looking down from 1000 m), base (just under the clouds' base), inside
// (in the middle of the layer), above (over the tops, looking out and down), settle (a fresh history at frames 4,
// 12, 28). ?frames= frames drawn before each
// picture (the clouds settle over several). ?yaw= the way it looks (default the start's). ?cloudy=0..1 sets the
// weather's cloudiness. ?at=x,z stands somewhere else.
const prm = new URLSearchParams(location.search);
const only = (prm.get('views') || 'ground,groundup,a60,a300,a1000,down1000,inside,above').split(',').filter(Boolean);
const frames = +(prm.get('frames') || 12);
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const yaw0 = prm.has('yaw') ? +prm.get('yaw') : (g.map.meta.startYaw || 0);
const sd = g.scene.sky.sunDir, sunYaw = Math.atan2(sd[0], -sd[2]);
if (prm.has('cloudy')) g.world.sky.cloudiness = +prm.get('cloudy');
const out = {};
const still = async name => { await h.show(frames); await h.shot(name); };
// the eye put H metres over the ground (or at absolute height Y), looking along yaw, pitch (positive: down)
const fly = async (H, yaw, pitch, Y) => {
  h.look(sx, sz, yaw, pitch, 24);
  const ground = g.map.solidAt(sx, sz);
  g.player.y = Y !== undefined ? Y : ground + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
};
g.pause(true); await h.run(20);
const base = g.engine.frameUBO.data[396], thick = g.engine.frameUBO.data[397];
out.base = base; out.thick = thick; out.cover = g.engine.frameUBO.data[394]; out.kind = g.engine.frameUBO.data[395];
const views = {
  async ground() { await h.stand(sx, sz, yaw0, -0.10, 7); await still('ground'); },
  async groundup() { await h.stand(sx, sz, sunYaw + 1.6, -0.6, 7); await still('groundup'); },
  async sun() { await h.stand(sx, sz, sunYaw + 0.3, -0.12, 7); await still('sun'); },
  async a60() { await fly(60, yaw0, 0.15); await still('a60'); },
  async a300() { await fly(300, yaw0, 0.12); await still('a300'); },
  async a600() { await fly(600, yaw0, 0.25); await still('a600'); },     // (regression-439: was inside a flat grey cloud)
  async a1000() { await fly(1000, yaw0, 0.08); await still('a1000'); },
  async down1000() { await fly(1000, yaw0, 0.9); await still('down1000'); },
  async base() { await fly(0, yaw0, -0.05, base - 120); await still('base'); },
  async inside() { await fly(0, yaw0, 0.05, base + 200); await still('inside'); },
  // (as high as a flyer may go: 1400 m over the sea, or ?top=)
  async top() { const Y = +(prm.get('top') || 1395); await fly(0, yaw0, 1.45, Y); await still('top'); },
  // the clouds settling from nothing (a fresh history), as after a jump: pictures at frames 4, 12 and 28
  async settle() {
    await fly(0, sunYaw + 1.0, 0.0, base - 200); g.engine.cloudPrev = null;
    await h.show(2); await h.shot('settle-f4'); await h.show(6); await h.shot('settle-f12'); await h.show(14); await h.shot('settle-f28');
  },
  async above() { const Y = +(prm.get('top') || 1395); await fly(0, yaw0, 0.12, Y); await still('above'); await fly(0, sunYaw + 0.5, 0.45, Y); await still('above-down'); },
};
for (const v of only) { if (views[v]) await views[v](); }
return out;
