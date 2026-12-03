// Pictures of the air: the haze between the eye and the far land, and the horizon, from the ground and from the air.
// node tools/phys.cjs tools/tests/views-air.js --url "?place=prairie&nogov" --out shots/air.png --w 1204 --h 540
// views (?views=...): ground (at the start looking out level), sun (toward the sun), away (away from it), h60, h300,
// h1000, h1400 (flying, looking out a little down), top (1400 m looking at the horizon); ?yaw= the way it looks;
// ?at=x,z where it stands (map metres); ?noclouds leaves the clouds out; ?frames= frames drawn before each picture (the clouds settle over a few)
const prm = new URLSearchParams(location.search);
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const yaw0 = prm.has('yaw') ? +prm.get('yaw') : (g.map.meta.startYaw || 0);
const frames = +(prm.get('frames') || 4);
const sd = g.scene.sky.sunDir, sunYaw = Math.atan2(sd[0], -sd[2]);
const only = (prm.get('views') || 'ground,sun,away,h300,h1000,top').split(',').filter(Boolean);
const V = {
  ground: [0, yaw0, 0.04], sun: [0, sunYaw, 0.04], away: [0, sunYaw + Math.PI, 0.04],
  h60: [60, yaw0, 0.2], h300: [300, yaw0, 0.2], h1000: [1000, yaw0, 0.22], h1400: [1400, yaw0, 0.3], top: [1400, yaw0, 0.06],
  topsun: [1400, sunYaw, 0.06], topaway: [1000, sunYaw + Math.PI, 0.1],
};
g.pause(true); await h.run(6);
if (prm.has('noclouds')) g.engine.parts.clouds = false;
const out = {};
for (const name of only) {
  const [H, yaw, pitch] = V[name];
  h.look(sx, sz, yaw, pitch, H > 0 ? 24 : 8);
  if (H > 0) {
    g.player.y = g.map.solidAt(sx, sz) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined;
    g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  }
  await h.run(1);
  await h.show(frames);
  await h.shot(name);
  out[name] = { eye: g.camera.eye ? Array.from(g.camera.eye).map(v => Math.round(v)) : null };
}
return out;
