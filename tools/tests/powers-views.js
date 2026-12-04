// Pictures of the newer powers (the storm, view `lightning`; mist, bloom, time, space) at their best moment, on whatever place is open.
// node tools/phys.cjs tools/tests/powers-views.js --url "?place=desert&nogov" --out shots/powers.png --w 1204 --h 540
// (?views=mist,time picks some of them)
const P = g.powers, out = {};
const only = (new URLSearchParams(location.search).get('views') || '').split(',').filter(Boolean);
const cast = async (sel, x, z, area, ms, dir, str = 1, shotAt = -1, name = '') => {
  const input = { sel, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag: str, peak: str } };
  const aim = { x, y: g.map.solidAt(x, z), z };
  for (let t = 0; t <= ms; t += 33.3) {
    input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; await h.run(1);
    if (shotAt >= 0 && Math.abs(t - shotAt) < 17) await still(name);
  }
  input.cast.down = false; input.cast.released = true; input.cast.heldMs = ms; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.released = false;
  const idle = { sel, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
  return async (steps, shot) => { for (let i = 0; i < steps; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); } if (shot) await still(shot); };
};
// a picture taken while the powers stand still (the frames it takes to draw it would otherwise age a bolt away)
const still = async name => { const u = P.update; P.update = () => P.hint; try { await h.shot(name); } finally { P.update = u; } };
const [sx, sz] = g.map.meta.start;
// stand at a spot and look at a target `d` metres ahead
const at = async (x, z, yaw, pitch = 0.12, dist = 7) => { await h.stand(x, z, yaw, pitch, dist); await h.run(4); };
const ahead = (x, z, yaw, d) => [x + Math.sin(yaw) * d, z - Math.cos(yaw) * d];
g.pause(true); await h.run(45);
const WIND = 0, FIRE = 1, WATER = 2, LIGHTNING = 5, MIST = 6, BLOOM = 7, TIME = 8, SPACE = 9;
const views = {
  async lightning() { const y = 0.785, [tx, tz] = ahead(sx, sz, y, 40); await at(sx, sz, y, 0.02);
    const after = await cast(LIGHTNING, tx, tz, 0.324, 60); await after(1, 'lightning'); },   // (a 30 m storm: the slider runs to the whole map)
  // a bank of mist laid on the ground, then a wind sent through it tears it away
  async mist() { const y = 0.785, [tx, tz] = ahead(sx, sz, y, 45); await at(sx, sz, y, 0.1, 9);
    const after = await cast(MIST, tx, tz, 0.9, 2500); await after(10, 'mist');
    await cast(WIND, tx - 40, tz, 0.4, 2500, [1, 0], 1, 2400, 'mist-blown'); },
  // flowers and tall grass brought up on bare ground, then a hard wind tears the grass and the petals away
  async bloom() { const y = 0.785, [tx, tz] = ahead(sx, sz, y, 18); await at(sx, sz, y, 0.22, 8);
    const after = await cast(BLOOM, tx, tz, 0.6, 3500); await after(20, 'bloom');
    await cast(WIND, tx, tz, 0.35, 2000, [1, 0], 1, 1300, 'bloom-torn'); },
  // a fire, then time stopped over it (it freezes, grey); slowed; turned back (the burnt ground comes back)
  async time() { const y = 0.785, [tx, tz] = ahead(sx, sz, y, 16); await at(sx, sz, y, 0.3, 9);
    await cast(BLOOM, tx, tz, 0.6, 2500); const f = await cast(FIRE, tx, tz, 0.3, 2000); await f(40, 'time-fire');
    const stop = await cast(TIME, tx, tz, 0.6, 60); await stop(10, 'time-stopped'); await stop(80);
    await cast(TIME, tx, tz, 0.6, 1500, null, 1, 1400, 'time-slow');
    await cast(TIME, tx, tz, 0.6, 3000, [0, -1], 1, 2900, 'time-rewind'); },
  // a pair of holes on the dry lake (flat, so both are in view); water poured in at the way in comes out of the way out
  async space() { const y = 0.785, px = 2350, pz = 2440, x0 = px - Math.sin(y) * 25, z0 = pz + Math.cos(y) * 25; await at(x0, z0, y, 0.4, 14);
    const after = await cast(SPACE, px, pz, 0.5, 1500, [1, 0], 0.3); await after(20, 'portals');
    const pt = P.portals; const pour = await cast(WATER, pt[0], pt[1], 0.4, 2500); await pour(30, 'portal-water'); },
};
g.world.fogs = P.fogs; g.world.fogRise = P.fogRise; g.world.portals = P.portals;
for (const [name, fn] of Object.entries(views)) { if (only.length && !only.includes(name)) continue; g.engine.sim.reset(); g.engine.flowers.clearGrown(); P.reset(); await h.run(20); await fn(); out[name] = { tris: g.engine.counts.tris }; }
return out;
