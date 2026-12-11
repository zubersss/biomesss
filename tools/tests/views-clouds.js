// Pictures of the sky and the clouds, from the ground and from the air, and with the powers that act on them.
// node tools/phys.cjs tools/tests/views-clouds.js --url "?place=prairie&nogov&views=horizon,sunward" --out shots/clouds.png --w 1204 --h 540
// views: horizon (the start, looking out), sunward (toward the sun), up (looking up), high500, high1000, high2000 (flying), layer (in and just over the clouds),
// storm (the storm power held at 50 m, then let go: it lives on), fire (a grass fire and its smoke), hole (the black
// hole), whirl (a whirl of wind held), lift (gravity lifting a lake's air), sunset (the sun low; ?sun=elevation in
// degrees), stormflick (five pictures a few frames apart under a storm, for its sparkle)
const prm = new URLSearchParams(location.search);
const only = (prm.get('views') || 'horizon').split(',').filter(Boolean);
const frames = +(prm.get('frames') || 10);          // frames drawn before each picture (the clouds settle over a few)
const P = g.powers, out = {};
const [sx, sz] = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
const sd = g.scene.sky.sunDir, sunYaw = Math.atan2(sd[0], -sd[2]);
const WIND = 0, FIRE = 1, WATER = 2, GRAVITY = 3, LIGHTNING = 5;
const STORM50 = 0.95 * Math.log(50 / 4) / Math.log(1500 / 4);       // the storm's slider at 50 m (it runs on to the whole map)
// cast a power for ms, from where the player stands; a picture at shotAt ms (if given)
const cast = async (sel, x, z, area, ms, dir, str = 1, shotAt = -1, name = '', each = null) => {
  const input = { sel, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag: str, peak: str } };
  const aim = { x, y: g.map.solidAt(x, z), z };
  for (let t = 0; t <= ms; t += 33.3) {
    input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false;
    g.world.sky.rainCall = P.sky.rain; g.world.sky.rainX = P.sky.rainX; g.world.sky.rainZ = P.sky.rainZ; g.world.sky.rainRadius = P.sky.radius || 90;
    if (each) each();
    await h.run(1);
    if (shotAt >= 0 && Math.abs(t - shotAt) < 17) await still(name);
  }
  input.cast.down = false; input.cast.released = true; input.cast.heldMs = ms; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.released = false;
};
// a picture taken while the powers stand still (several frames, so that the clouds' picture settles)
const still = async name => {
  const u = P.update; P.update = () => P.hint;
  const rc = g.world.sky.rainCall;
  try { await h.show(frames); g.world.sky.rainCall = rc; await h.shot(name); } finally { P.update = u; }
};
const stand = async (x, z, yaw, pitch, dist = 7) => { await h.stand(x, z, yaw, pitch, dist); await h.run(2); };
const fly = async (x, z, H, yaw, pitch) => {
  h.look(x, z, yaw, pitch, 24);
  g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
};
const ahead = (x, z, yaw, d) => [x + Math.sin(yaw) * d, z - Math.cos(yaw) * d];
g.pause(true); await h.run(40);
const views = {
  async horizon() { await stand(sx, sz, yaw0, -0.10); await still('horizon'); },
  async sunward() { await stand(sx, sz, sunYaw + 0.35, -0.08); await still('sunward'); },
  async up() { await stand(sx, sz, yaw0 + 1.2, -0.75); await still('up'); },
  async high500() { await fly(sx, sz, 500, yaw0, 0.12); await still('high500'); await fly(sx, sz, 500, sunYaw + 0.4, 0.2); await still('high500-sun'); },
  // (from 1 km, looking down with the sun at the eye's back and then into it: the heaps' sunlit and shaded sides)
  async high1000() { out.sunElev = +(Math.asin(sd[1]) * 180 / Math.PI).toFixed(1); await fly(sx, sz, 1000, sunYaw + Math.PI, 0.55); await still('high1000'); await fly(sx, sz, 1000, sunYaw, 0.45); await still('high1000-sun'); },
  // (in the layer and just over it: 160 m and 300 m over the land, looking out level and a little down)
  async layer() { await fly(sx, sz, 160, yaw0 + 0.6, 0.02); await still('layer160'); await fly(sx, sz, 300, yaw0 + 0.6, 0.18); await still('layer300'); },
  async high2000() { await fly(sx, sz, 2000, yaw0, 0.25); await still('high2000'); await fly(sx, sz, 2000, yaw0, 0.9); await still('high2000-down'); },
  // the storm held over a spot a little way off, seen from the ground
  // (then, let go and living on by itself, seen from 1.5 km off, and from under it looking up)
  async storm() {
    const y = yaw0, [tx, tz] = ahead(sx, sz, y, 120); await stand(sx, sz, y, -0.22, 7);
    await cast(LIGHTNING, tx, tz, STORM50, 9000, null, 1, 8900, 'storm');
    const [fx, fz] = ahead(sx, sz, y, -1500); await stand(fx, fz, y, -0.12, 7); await still('storm-far');
    await stand(sx, sz, y + 0.6, -0.8, 7); await still('storm-up');
  },
  // the storm's flicker: the storm power held 6 s and let go, then from under the storm looking up, five pictures a
  // few frames apart (compare them: what changes from one to the next is the sparkle)
  async stormflick() {
    const y = yaw0, [tx, tz] = ahead(sx, sz, y, 120); await stand(sx, sz, y, -0.22, 7);
    await cast(LIGHTNING, tx, tz, STORM50, 6000, null, 1);
    await stand(sx, sz, y + 0.6, -0.8, 7); await still('flick-0');
    const u = P.update; P.update = () => P.hint;
    try { for (let i = 1; i < 5; i++) await h.shot('flick-' + i); } finally { P.update = u; }
  },
  // a grass fire, and its smoke rising and spreading
  async fire() {
    const y = yaw0, [tx, tz] = ahead(sx, sz, y, 160); await stand(sx, sz, y, -0.18, 7);
    await cast(FIRE, tx, tz, 1.0, 4000);
    for (let i = 0; i < 300; i++) await h.run(1);
    await still('fire');
  },
  // the black hole: a gather held on the smallest area collapses
  async hole() {
    const y = yaw0, [tx, tz] = ahead(sx, sz, y, 70); await stand(sx, sz, y, -0.25, 7);
    await cast(GRAVITY, tx, tz, 0.0, 6200, null, 1, 6000, 'hole');
    await stand(sx, sz, y, -0.75, 7); await still('hole-up');
  },
  // a whirl of wind held over the land ahead
  async whirl() {
    const y = yaw0, [tx, tz] = ahead(sx, sz, y, 350); await stand(sx, sz, y, -0.25, 7);
    const set = () => { const b = g.brushes; for (let i = 0; i < 8; i++) { const k = i * 12; if (b[k + 3] === 1 && b[k + 7] > 0.5 && b[k + 6] > 0) { g.forced.whirl = { x: b[k], z: b[k + 1], r: b[k + 2], speed: b[k + 6] }; const w = g.world.whirls; w[0] = b[k]; w[1] = b[k + 1]; w[2] = b[k + 2]; w[3] = b[k + 6]; } } };
    await cast(WIND, tx, tz, 0.8, 8000, null, 1, 7900, 'whirl', set);
    await stand(sx, sz, y, -0.7, 7); await still('whirl-up');
    g.forced.whirl = null;
  },
  // gravity lifting the air over the pond below the start
  async lift() {
    const y = yaw0, [tx, tz] = ahead(sx, sz, y, 120); await stand(sx, sz, y, -0.2, 7);
    await cast(GRAVITY, tx, tz, 1.0, 8000, [0, 1], 1, 7900, 'lift');
  },
  async sunset() {
    const el = +(prm.get('sun') || 3) * Math.PI / 180, az = sunYaw;
    if (g.setSun) g.setSun(el); else { sd[0] = Math.sin(az) * Math.cos(el); sd[1] = Math.sin(el); sd[2] = -Math.cos(az) * Math.cos(el); }
    await stand(sx, sz, sunYaw + 0.3, -0.06); await still('sunset');
    await stand(sx, sz, sunYaw + 3.14, -0.06); await still('sunset-away');
    await fly(sx, sz, 900, sunYaw + 0.25, 0.1); await still('sunset-high');
  },
};
for (const [name, fn] of Object.entries(views)) {
  if (!only.includes(name)) continue;
  const t0 = performance.now();
  g.engine.sim.reset(); P.reset(); g.brushes.fill(0); g.world.sky.rainCall = 0;
  if (g.engine.skyFx) for (const a of Object.values(g.engine.skyFx)) a.fill(0);
  await h.run(20);
  await fn(); out[name] = { s: +((performance.now() - t0) / 1000).toFixed(0) };
}
return out;
