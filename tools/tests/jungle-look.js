// Pictures of the Jungle (world/places/jungle.js): from the start toward the lake, inside the forest, the home
// village close, and from 60 m and 250 m up.
// node tools/phys.cjs tools/tests/jungle-look.js --url "?place=jungle&nogov" --out shots/jungle.png --w 1204 --h 540
// (?sets=start,forest,village,up60,up250 picks the pictures)
const prm = new URLSearchParams(location.search);
const sets = (prm.get('sets') || 'start,forest,village,up60,up250').split(',');
const [sx, sz] = g.map.meta.start, Y = g.map.meta.startYaw || 0;
const out = {};
g.pause(true); await h.run(10);
const ground = (x, z) => g.map.solidAt(x, z);
const canopy = (x, z) => g.map.inside(x, z) ? g.map._bilinear(g.map.soil, x, z, 4, 3) : 0;
async function view(name, x, z, yaw, pitch, dist, up = 0) {
  h.look(x, z, yaw, pitch, dist);
  if (up) {
    g.player.y = ground(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  }
  await h.run(3);
  await h.shot(name);
  out[name] = { tris: g.engine.counts.tris, draws: g.engine.counts.draws, canopy: +canopy(x, z).toFixed(2) };
}
if (sets.includes('start')) await view('start', sx, sz, Y, 0.06, 6);
if (sets.includes('forest')) {
  // the thickest forest within 600 m of the start, on gentle ground
  let best = null;
  for (let r = 250; r <= 600; r += 50) for (let a = 0; a < 6.283; a += 0.3) {
    const x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r, c = canopy(x, z);
    if (!best || c > best.c) best = { x, z, c };
  }
  if (best) { await view('forest', best.x, best.z, Y + 1.2, 0.0, 5); await view('forest-up', best.x, best.z, Y + 1.2, -0.45, 5); }
}
if (sets.includes('village')) {
  const F = g.folk, v = F && F.villages.find(v => v.home);
  if (v) {
    const W = g.map.world, ox = W ? W.x0 : 0, oz = W ? W.z0 : 0, vx = v.x - ox, vz = v.z - oz;
    // wake it: stand there a few seconds
    h.look(vx, vz, Y, 0.2, 30); for (let i = 0; i < 6; i++) { g.pause(false); await h.show(10); g.pause(true); }
    await view('village', vx, vz, Y, 0.25, 26);
    out.village = { ...out.village, at: [Math.round(vx), Math.round(vz)], count: F.count() };
  } else out.village = 'none';
}
if (sets.includes('monkeys')) {
  // three monkeys at the canopy tree nearest the start's clearing edge: one climbing its trunk, one sitting out on a
  // bough, one on the ground; and a jaguar beside it (game/monkeys.js; the climb state set by hand, then the game runs)
  const P = g.map.plants; let best = null;
  for (const k of P.kinds) {
    if (k.name !== 'broadleaf') continue;
    for (let i = 0; i < k.chunks.length; i += 4) for (let j = k.chunks[i]; j < k.chunks[i] + k.chunks[i + 1]; j++) {
      const x = P.data[j * 4], z = P.data[j * 4 + 1], d = Math.hypot(x - sx, z - sz);
      if (d > 120 && (!best || d < best.d)) best = { x, z, s: P.data[j * 4 + 2], d };
    }
  }
  if (best) {
    const F = g.folk, a = Math.atan2(sz - best.z, sx - best.x), r = 0.3 * best.s, top = 7 * best.s, bough = 2.2 * best.s;
    const mk = (mode, h, u, v, t) => { const c = F.spawn(20, best.x + Math.cos(a) * 2, best.z + Math.sin(a) * 2); if (!c) return null; c.climb = { x: best.x, z: best.z, r, top, bough, a: a + (mode === 'sit' ? 0.9 : 0), h, u, v, mode, t, dur: t, scared: false, since: 0 }; c.t = 99; return c; };
    mk('up', 2.5, 0, 1, 99); mk('sit', top, 1, 0, 60);
    const gm = F.spawn(20, best.x + Math.cos(a) * 3.5 + Math.sin(a) * 1.5, best.z + Math.sin(a) * 3.5 - Math.cos(a) * 1.5); if (gm) gm.t = 30;
    const jg = F.spawn(11, best.x + Math.cos(a) * 6 - Math.sin(a) * 3, best.z + Math.sin(a) * 6 + Math.cos(a) * 3); if (jg) jg.t = 30;
    g.pause(false); await h.show(8); g.pause(true);
    const ex = best.x + Math.cos(a) * 9, ez = best.z + Math.sin(a) * 9;
    // (the figure and the glade's tall grass hidden, the eye 2 m up: from the ground the grass hid the tree)
    g.engine.parts.figure = false; g.engine.parts.grass = false;
    await view('monkeys', ex, ez, Math.atan2(best.x - ex, -(best.z - ez)), -0.2, 4, 2);
    g.engine.parts.figure = true; g.engine.parts.grass = true;
    out.monkeys = { ...out.monkeys, tree: [Math.round(best.x), Math.round(best.z), +best.s.toFixed(2)], climbers: F.creatures.filter(c => c.kind === 20).map(c => ({ mode: c.climb ? c.climb.mode : 'ground', y: +(c.y - g.map.solidAt(c.x, c.z)).toFixed(1) })) };
  } else out.monkeys = 'no tree';
}
if (sets.includes('up60')) await view('up60', sx, sz, Y, 0.2, 24, 60);
if (sets.includes('up250')) await view('up250', sx, sz, Y, 0.3, 24, 250);
out.errors = g.gpu.errors;
return out;
