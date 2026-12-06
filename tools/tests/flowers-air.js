// The giant flower fields seen from the air (the owner, 2026-12-06: "the flowers look horrible flying above them they
// dont render till im close to them they should render and look good at least 200 meters to 300 meters above them").
// Finds the middle of a big field of each kind on the map and takes pictures of it from a few heights, looking down
// at it from behind (the field in the middle of the picture).
// node tools/phys.cjs tools/tests/flowers-air.js --url "?place=prairie&nogov&nofolk" --out shots/fa.png --w 1204 --h 540
//   ?kinds=3,1,2       which fields (1 dandelion, 2 daisy, 3 sunflower)
//   ?heights=6,25,80,200,300   the eye's height over the field (m)
//   ?frames=          frames drawn before each picture; ?noclouds leaves the clouds out
const prm = new URLSearchParams(location.search);
const kinds = (prm.get('kinds') || '3,1,2').split(',').map(Number);
const heights = (prm.get('heights') || '6,25,80,200,300').split(',').map(Number);
const frames = +(prm.get('frames') || 6);
const M = g.map, n = M.n, cell = M.cell, out = { fields: {} };
g.pause(true); await h.run(4);
if (prm.has('noclouds')) g.engine.parts.clouds = false;          // (?noclouds: the fields alone, no cloud in the way)
// the middle of the biggest field of a kind: the block of 24 x 24 cells holding most of it
const fieldOf = k => {
  const B = 24; let best = -1, bx = 0, bz = 0;
  for (let J = 0; J + B <= n; J += B / 2) for (let I = 0; I + B <= n; I += B / 2) {
    let c = 0, sx = 0, sz = 0;
    for (let j = J; j < J + B; j++) for (let i = I; i < I + B; i++) { const q = j * n + i; if (M.bloomKind[q] === k && M.bloom[q] > 40) { c++; sx += i; sz += j; } }
    if (c > best) { best = c; bx = (sx / Math.max(c, 1) + 0.5) * cell; bz = (sz / Math.max(c, 1) + 0.5) * cell; }
  }
  return { x: bx, z: bz, cells: best };
};
const yaw0 = M.meta.startYaw || 0;
for (const k of kinds) {
  const f = fieldOf(k); out.fields[k] = { x: Math.round(f.x), z: Math.round(f.z), cells: f.cells };
  if (f.cells <= 0) continue;
  for (const H of heights) {
    // (looking down at the field's middle from behind it: steeper the higher)
    const pitch = H <= 8 ? 0.16 : Math.min(0.75, 0.25 + H / 600), back = H <= 8 ? 30 : H / Math.tan(pitch);
    const x = f.x - Math.sin(yaw0) * back, z = f.z + Math.cos(yaw0) * back;
    h.look(x, z, yaw0, pitch, H > 8 ? 24 : 8);
    if (H > 8) {
      g.player.y = M.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
      g.camera._fx = undefined;
      g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => M.solidAt(a, b));
    }
    await h.run(1); await h.show(frames);
    const fl = g.engine.flowers;
    out[`k${k}-h${H}`] = { giants: fl.count2, tris: fl.tris, fade2: +fl.fade2.toFixed(1) };
    await h.shot(`k${k}-h${H}`);
  }
}
return out;
