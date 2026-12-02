// Pictures of the ten newer powers at their best moment, on whatever place is open (the prairie by default).
// node tools/phys.cjs tools/tests/powers-views.js --url "?place=prairie&nogov" --out shots/powers.png --w 1204 --h 540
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
const views = {
  async lightning() { const y = 0.785, [tx, tz] = ahead(sx, sz, y, 40); await at(sx, sz, y, 0.02);
    const after = await cast(5, tx, tz, 0.8, 1200); for (let i = 0; i < 40 && !(P.bolts[3] > 0 && P.bolts[3] < 0.35); i++) await after(1); await still('lightning'); },
  async meteor() { const y = 0.785, [tx, tz] = ahead(sx, sz, y, 45); await at(sx, sz, y, -0.05);
    const after = await cast(12, tx, tz, 0.9, 60); await after(24, 'meteor-falling'); await after(16, 'meteor-strike'); await after(60, 'meteor-crater'); },
  async lava() { const y = -0.4, [tx, tz] = ahead(sx, sz, y, 24); await at(sx, sz, y, 0.22);
    const after = await cast(7, tx, tz, 0.5, 5000, [0, -1], 0.8); await after(60, 'lava'); },
  async geyser() { const y = 2.4, [tx, tz] = ahead(sx, sz, y, 22); await at(sx, sz, y, 0.0);
    await cast(11, tx, tz, 0.5, 3500, null, 1, 3300, 'geyser'); },
  async mist() { const y = 3.6, [tx, tz] = ahead(sx, sz, y, 30); await at(sx, sz, y, 0.05);
    const after = await cast(13, tx, tz, 0.85, 3500); await after(60, 'mist'); },
  async shockwave() { const y = 1.4, [tx, tz] = ahead(sx, sz, y, 20); await at(sx, sz, y, 0.15);
    const after = await cast(14, tx, tz, 0.9, 60); await after(12, 'shockwave'); await after(40); },
  async earth() { const y = 5.2, [tx, tz] = ahead(sx, sz, y, 14); await at(sx, sz, y, 0.18);
    const after = await cast(6, tx, tz, 0.7, 3000, [1, 0], 1); await after(30, 'ridge');
    const a2 = await cast(6, tx - 10, tz + 6, 0.7, 60); await a2(45, 'chasm'); },
  async snow() { const y = 0.3, [tx, tz] = ahead(sx, sz, y, 20); await at(sx, sz, y, 0.1);
    await cast(9, tx, tz, 0.7, 4000, null, 1, 3900, 'snowfall'); },
  async sand() { const y = 2.0, [tx, tz] = ahead(sx, sz, y, 18); await at(sx, sz, y, 0.1);
    await cast(10, tx, tz, 0.6, 3000, [1, 0], 1, 2900, 'sandblast'); },
  async growth() { const y = 0.785, [tx, tz] = ahead(sx, sz, y, 16); await at(sx, sz, y, 0.2);
    const f = await cast(1, tx, tz, 0.6, 2500); await f(200, 'burnt'); await cast(8, tx, tz, 0.6, 5000, null, 1, 4800, 'growth'); },
};
for (const [name, fn] of Object.entries(views)) { if (only.length && !only.includes(name)) continue; g.engine.sim.reset(); P.reset(); await h.run(20); await fn(); out[name] = { tris: g.engine.counts.tris }; }
return out;
