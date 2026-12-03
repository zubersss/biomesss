// Pictures of a forest from afar and from the air: the densest stand of trees in the window is found from the map's
// canopy, and the eye is put at several heights and distances looking at it (the band where trees let go of being
// drawn one by one and the painted crowns take over is the one to judge).
// node tools/phys.cjs tools/tests/views-forest.js --url "?place=snow&nogov" --out shots/forest.png --w 1204 --h 540
// (?views=ground,low,mid,high,down,horizon picks views; ?from=<angle in radians> the side the eye comes from;
// ?at=x,z the forest's middle instead of the densest stand (window metres; ?atw=x,z in world metres); ?noplants leaves the drawn trees out)
const prm = new URLSearchParams(location.search);
const only = (prm.get('views') || '').split(',').filter(Boolean);
const m = g.map, n = m.n, B = 16;                     // blocks of 16 cells (48 m)
let fx, fz;
if (prm.get('at')) [fx, fz] = prm.get('at').split(',').map(Number);
else if (prm.get('atw')) { [fx, fz] = prm.get('atw').split(',').map(Number); fx -= g.engine.worldPos[0]; fz -= g.engine.worldPos[1]; }
else {
  // the block with the most canopy round it (3 x 3 blocks), away from the window's rim
  const nb = n / B, sum = new Float32Array(nb * nb);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sum[((j / B) | 0) * nb + ((i / B) | 0)] += m.soil[(j * n + i) * 4 + 3];
  let best = -1, bi = 0, bj = 0;
  for (let j = 4; j < nb - 4; j++) for (let i = 4; i < nb - 4; i++) {
    let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += sum[(j + b) * nb + i + a];
    if (s > best) { best = s; bi = i; bj = j; }
  }
  fx = (bi + 0.5) * B * m.cell; fz = (bj + 0.5) * B * m.cell;
}
const from = prm.has('from') ? +prm.get('from') : Math.atan2(m.size / 2 - fz, m.size / 2 - fx) + 0.4;
const views = {
  ground: [450, 2, 0.02],        // distance from the forest's middle, height above the ground, extra pitch
  low: [600, 60, 0],
  mid: [1000, 300, 0],
  high: [1700, 1000, 0],
  down: [250, 450, 0.75],
  horizon: [900, 700, -0.25],    // high, looking out over the forest to the land beyond
  far: [3200, 25, 0],            // low, a few kilometres off (with ?at= a forest beyond the window: the far groves)
  farhigh: [4500, 400, 0],
};
g.pause(true); await h.run(10);
if (prm.has('noplants')) g.engine.parts.plants = false;
if (prm.has('nocrown')) g.engine.farView[3] = 0;          // (no crowns painted from afar)
const out = { forest: [Math.round(fx), Math.round(fz)], from: +from.toFixed(2) };
for (const [name, [d, H, dp]] of Object.entries(views)) {
  if (only.length && !only.includes(name)) continue;
  const x = fx + Math.cos(from) * d, z = fz + Math.sin(from) * d;
  const ground = m.solidAt(x, z), tgt = m.solidAt(fx, fz);
  const yaw = Math.atan2(fx - x, -(fz - z));
  const pitch = Math.max(-0.2, Math.min(1.4, Math.atan2(ground + H - tgt, d) + dp));
  h.look(x, z, yaw, pitch, H > 10 ? 24 : 6);
  g.player.y = ground + H; g.player.vy = 0; g.player.onGround = H <= 2; if ('flying' in g.player) g.player.flying = H > 2;
  g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => m.solidAt(a, b));
  await h.run(2);
  await h.shot(name);
  out[name] = { tris: g.engine.counts.tris, draws: g.engine.counts.draws, plants: g.engine.plants.tris, groveDraws: g.engine.plants.groveDraws, groveCards: g.engine.plants.groveCards };
}
return out;
