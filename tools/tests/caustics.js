// Caustics (water-look, port 4): the light the ripples gather on the bed of sunny shallows. Takes still pictures
// that two builds draw alike (the clock held, the wind's drift put back, the simulation's stages switched off after
// it has run), so the old build's and the new build's can be compared pixel by pixel afterwards (tools/
// caustics-ab.py, or by eye):
//   'knee'   standing knee-deep in the prairie pond, in sun and in its breeze, after 3 s of the simulation;
//   'shadow' the same spot, looking along the player's own shadow (nothing may change in it);
//   'dull'   the same as 'knee' with the sun's direct light on the ground taken away by the clouds' shadow
//            (world.sky.cloudiness held at 1 and the shadow map given time to fill);
//   'h300'   from 300 m over the pond (nothing may change);
//   'knee2'  'knee' again 1/30 s later (in rain: no flicker; ?rain=7e-4 sets the world's rain first).
// node tools/phys.cjs tools/tests/caustics.js --url "?place=prairie&nogov&nofolk" --out shots/ca.png --w 1204 --h 540
// (?shots=knee,shadow,... picks some)
const prm = new URLSearchParams(location.search);
const want = (prm.get('shots') || 'knee,knee2,shadow,h300,dull').split(',');
const E = g.engine, sim = E.sim;
let T = 40;
Object.defineProperty(E, 'time', { get: () => T, set: () => {}, configurable: true });
Object.defineProperty(E, 'shown', { get: () => T, set: () => {}, configurable: true });
const wt0 = 100; Object.defineProperty(g.world, 'time', { get: () => wt0, set: () => {}, configurable: true });
const P = E.parts; P.plants = P.flowers = P.grass = P.particles = P.folk = false;
let drift0 = null, cloud0 = null;
const hold = () => { drift0 = Float32Array.from(g.world.drift); cloud0 = E.cloudDrift ? Array.from(E.cloudDrift) : null; };
const put = () => { if (drift0) { g.world.drift.set(drift0); if (cloud0) for (let i = 0; i < cloud0.length; i++) E.cloudDrift[i] = cloud0[i]; } };
const allOff = () => { for (const s of sim.stages) sim.off.add(s.name); };
const shot = async name => { put(); await h.show(2); put(); await h.shot(name); };
const st = g.stream, home = g.map.meta.home || [0, 0];
const wx0 = st ? home[0] - st.x0 : 0, wz0 = st ? home[1] - st.z0 : 0;
const out = {};
g.pause(true); await h.run(10);
if (prm.get('rain')) g.world.rain = +prm.get('rain');
// a knee-deep spot (0.45-0.6 m) in the pond, nearest its deepest cell
const n = g.map.n, cell = g.map.cell, D = await h.read('D');
const bi = Math.floor((1487 + wx0) / cell), bj = Math.floor((1898 + wz0) / cell), r = Math.floor(60 / cell);
let spot = null;
for (let j = bj - r; j <= bj + r; j++) for (let i = bi - r; i <= bi + r; i++) {
  const d = D[j * n + i], d2 = (i - bi) ** 2 + (j - bj) ** 2;
  if (d > 0.45 && d < 0.6 && (!spot || d2 < spot.d2)) spot = { i, j, d, d2 };
}
const x = (spot.i + 0.5) * cell, z = (spot.j + 0.5) * cell;
out.spot = [Math.round(x - wx0), Math.round(z - wz0), +spot.d.toFixed(2)];
// look with the sun behind (so the bed in front is sunlit, the shadow behind the player out of the way)
const sun = g.scene.sky && g.scene.sky.sunDir ? g.scene.sky.sunDir : [0.5, 0.6, 0.5];
const yawAway = Math.atan2(-sun[0], -sun[2]);
const yawSun = Math.atan2(sun[0], sun[2]);
await h.stand(x, z, yawAway, 0.45, 6.2);
await h.run(90);
allOff(); await h.show(3); hold();
if (want.includes('knee')) await shot('knee');
if (want.includes('knee2')) { T += 1 / 30; await shot('knee2'); T -= 1 / 30; }
if (want.includes('shadow')) {
  sim.off.clear(); await h.stand(x, z, yawSun, 0.45, 6.2); allOff(); await h.show(3); hold();
  await shot('shadow');
}
if (want.includes('h300')) {
  h.look(x, z, yawAway, 0.85, 24);
  g.player.y = g.map.solidAt(x, z) + 300; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.show(3); hold();
  await shot('h300');
}
if (want.includes('dull')) {
  sim.off.clear();
  const sky = g.world.sky; Object.defineProperty(sky, 'cloudiness', { get: () => 1, set: () => {}, configurable: true });
  await h.stand(x, z, yawAway, 0.45, 6.2); await h.run(60);
  allOff(); await h.show(3); hold();
  await shot('dull');
}
out.sun = sun.map(v => +v.toFixed(3));
return out;
