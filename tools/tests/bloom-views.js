// Pictures of the Bloom power as the owner casts it: held at full for a good while at a spot, then seen from the
// ground and from 100 m up. Also what the fields hold there afterwards (flowers, grass, fuel, crowns).
// node tools/phys.cjs tools/tests/bloom-views.js --url "?place=desert&nogov&spots=dune,764,2276;rock,710,2231" --out shots/bloom.png --w 1204 --h 540
// ?spots=name,x,z[,burn];...  (window metres; burn: the spot is burnt first)   &hold=180 steps held   &area=1 (the size slider)
// &form=held|slid|tap   &dist=30 how far ahead of the player the aim is   &high=100 the height of the second picture
// &whole=1: the player stands at the spot itself (a whole-map cast has no aim)   &after=20 steps after letting go
const prm = new URLSearchParams(location.search);
const spots = (prm.get('spots') || 'start,' + g.map.meta.start.join(',')).split(';').map(s => { const a = s.split(','); return { name: a[0], x: +a[1], z: +a[2], burn: a[3] === 'burn' }; });
const hold = +(prm.get('hold') || 180), area = +(prm.get('area') || 1), form = prm.get('form') || 'held', dist = +(prm.get('dist') || 30), high = +(prm.get('high') || 100), after = +(prm.get('after') || 20);
const warm = prm.get('warm') !== '0';
const yaw = +(prm.get('yaw') || 0.785), noGround = prm.has('noground'), noHigh = prm.has('nohigh');
const P = g.powers, E = g.engine, sim = E.sim, out = {}, BLOOM = 7, FIRE = 1;
const n = g.map.n, cell = g.map.cell;
const k4 = (x, z) => (Math.floor(z / cell) * n + Math.floor(x / cell)) * 4;
const idle = sel => ({ sel, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } });
async function cast(sel, x, z, steps, dir, a = area) {
  const input = { sel, area: a, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag: 1, peak: 1 } };
  const aim = { x, y: g.map.solidAt(x, z), z };
  // (the charge builds over two seconds: with &warm=0 those are simulated too; else the thumb is held that long first
  // without stepping the world, so the picture shows the power held at full)
  let ms = 0;
  if (warm) for (let i = 0; i < 80; i++) { input.cast.heldMs = ms; ms += 33.3; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; }
  for (let i = 0; i <= steps; i++) { input.cast.heldMs = ms; ms += 33.3; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; await h.run(1); }
  input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
  for (let i = 0; i < after; i++) { P.update(1 / 30, idle(sel), g.player, aim, g.camera.yaw, g.map.size); await h.run(1); }
}
const still = async name => { const u = P.update; P.update = () => P.hint; try { await h.shot(name); } finally { P.update = u; } };
// the fields over a disc round the spot: means, and the share of cells grown
async function fields(x, z, r) {
  const B = await h.read('B'), G = await h.read('Gr'), S = await h.read('S'), X = await h.read('X');
  let c = 0, fl = 0, gr = 0, fu = 0, cn = 0, flN = 0, grN = 0;
  for (let zz = z - r; zz <= z + r; zz += cell) for (let xx = x - r; xx <= x + r; xx += cell) {
    if (Math.hypot(xx - x, zz - z) > r || xx < 0 || zz < 0 || xx >= g.map.size || zz >= g.map.size) continue;
    const k = k4(xx, zz); c++; fl += B[k]; gr += G[k]; fu += S[k + 2]; cn += X[k + 1]; if (B[k] > 0.5) flN++; if (G[k] > 0.5) grN++;
  }
  return { cells: c, flowers: +(fl / c).toFixed(2), grass: +(gr / c).toFixed(2), fuel: +(fu / c).toFixed(2), crowns: +(cn / c).toFixed(2), flowersOver: +(flN / c).toFixed(2), grassOver: +(grN / c).toFixed(2), temp: +S[k4(x, z) + 1].toFixed(1), wet: +S[k4(x, z)].toFixed(2) };
}
g.pause(true); if (prm.has('sched')) sim.setSchedule(+prm.get('sched')); await h.run(12);
E.parts.figure = !prm.has('nofigure');
for (const s of spots) {
  sim.reset(); E.flowers.clearGrown(); P.reset(); await h.run(6);
  const px = prm.has('whole') ? s.x : s.x - Math.sin(yaw) * dist, pz = prm.has('whole') ? s.z : s.z + Math.cos(yaw) * dist;
  await h.stand(px, pz, yaw, 0.16, 9); await h.run(4);
  const o = out[s.name] = {};
  if (s.burn) { await cast(FIRE, s.x, s.z, 50, null, 0.75); await h.run(130); o.burnt = await fields(s.x, s.z, 20); if (prm.has('burnshot')) await still(s.name + '-burnt'); }
  o.before = await fields(s.x, s.z, 20);
  const t0 = performance.now();
  if (form === 'tap') { const input = { sel: BLOOM, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } }, aim = { x: s.x, y: g.map.solidAt(s.x, s.z), z: s.z };
    P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); input.cast.pressed = false; input.cast.down = false; input.cast.released = true; input.cast.heldMs = 100; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
    for (let i = 0; i < hold; i++) { P.update(1 / 30, idle(BLOOM), g.player, aim, g.camera.yaw, g.map.size); await h.run(1); } }
  else await cast(BLOOM, s.x, s.z, hold, form === 'slid' ? [0, 1] : null);
  o.msPerStep = +((performance.now() - t0) / (hold + after)).toFixed(0);
  o.after = await fields(s.x, s.z, 20); o.rim = await fields(s.x, s.z, Math.min(60, 1.2 * P.reticle.r || 60));
  o.hint = P.form; o.ring = P.reticle.r;
  if (!noGround) { await still(s.name + '-ground'); o.ground = { tris: E.counts.tris, draws: E.counts.draws, flowerTris: E.flowers.tris, flowerDraws: E.flowers.draws }; }
  if (!noHigh) {
    // from `high` m up, a little back, looking down at the spot
    const bx = s.x - Math.sin(yaw) * 45, bz = s.z + Math.cos(yaw) * 45;
    h.look(bx, bz, yaw, 0.95, 24); g.player.y = g.map.solidAt(s.x, s.z) + high; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
    await h.run(2); await still(s.name + '-high'); o.high = { tris: E.counts.tris, draws: E.counts.draws };
    if ('flying' in g.player) g.player.flying = false; g.player.onGround = true;
  }
}
return out;
