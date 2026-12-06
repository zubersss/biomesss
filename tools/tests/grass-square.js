// The owner's "tuft of grass that follows the screen": bloom held over sand, then the grown grass seen from the
// ground at the plants' full reach and at a phone's (the governor sheds the reach), looking two ways. Before the
// fix the tall clumps stood only in a square near the eye (sand hid the painted grass beyond it), so the square
// moved with the view.
// node tools/phys.cjs tools/tests/grass-square.js --url "?place=desert&nogov&nofolk&at=764,2276" --out shots/gs.png --w 1204 --h 540
// &at=x,z (window metres)  &hold=90 steps held  &area=1 the size slider  &reaches=1,0.4  &turn=0.7 (radians, the second view)
const prm = new URLSearchParams(location.search);
const at = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const hold = +(prm.get('hold') || 90), area = +(prm.get('area') || 1), turn = +(prm.get('turn') || 0.7);
const reaches = (prm.get('reaches') || '1,0.4').split(',').map(Number);
const P = g.powers, E = g.engine, sim = E.sim, BLOOM = 7, out = {};
const n = g.map.n, cell = g.map.cell, k4 = (x, z) => (Math.floor(z / cell) * n + Math.floor(x / cell)) * 4;
g.pause(true); await h.run(12);
sim.reset(); E.flowers.clearGrown(); P.reset(); await h.run(6);
const yaw = 0.785, px = at[0] - Math.sin(yaw) * 12, pz = at[1] + Math.cos(yaw) * 12;
await h.stand(px, pz, yaw, 0.16, 9); await h.run(4);
const input = { sel: BLOOM, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const aim = { x: at[0], y: g.map.solidAt(at[0], at[1]), z: at[1] };
let ms = 0;
for (let i = 0; i < 80; i++) { input.cast.heldMs = ms; ms += 33.3; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; }
for (let i = 0; i <= hold; i++) { input.cast.heldMs = ms; ms += 33.3; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); }
input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
const idle = { sel: 0, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
for (let i = 0; i < 10; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); }
// the grass and flowers over rings round the spot (means)
const G = await h.read('Gr'), B = await h.read('B');
for (const r of [10, 30, 60]) {
  let c = 0, gr = 0, fl = 0;
  for (let zz = at[1] - r; zz <= at[1] + r; zz += cell) for (let xx = at[0] - r; xx <= at[0] + r; xx += cell) {
    const d = Math.hypot(xx - at[0], zz - at[1]); if (d > r || d < r - 10 || xx < 0 || zz < 0 || xx >= g.map.size || zz >= g.map.size) continue;
    const k = k4(xx, zz); c++; gr += G[k]; fl += B[k];
  }
  out['ring' + r] = { grass: +(gr / c).toFixed(2), flowers: +(fl / c).toFixed(2) };
}
out.form = P.form; out.ring = P.reticle.r;
const still = async name => { const u = P.update; P.update = () => P.hint; try { await h.shot(name); } finally { P.update = u; } };
for (const rc of reaches) {
  E.plantReach = rc;
  for (const [nm, y] of [['a', yaw], ['b', yaw + turn]]) {
    await h.stand(px, pz, y, 0.16, 9); await h.run(2);
    await still(`r${rc}-${nm}`);
    out[`r${rc}-${nm}`] = { grassTiles: E.flowers.count3, flowerTiles: E.flowers.count, tris: E.counts.tris };
  }
}
return out;
