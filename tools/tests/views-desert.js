// Screenshots of the desert from a set of standpoints, for judging the picture.
// node tools/phys.cjs tools/tests/views-desert.js --url "?place=desert&nogov" --out shots/desert.png [--dpr 2]
const only = (new URLSearchParams(location.search).get('views') || '').split(',').filter(Boolean);
const views = {
  start: [734, 2236, 0.82, 0.16, 6.2],           // the opening view: from the rock, over the oasis to the dunes
  shore: [985, 2140, -1.0, 0.12, 6.2],           // on the shore, under the palms
  dunes: [1620, 1380, 1.15, 0.08, 6.2],          // on a crest, looking along the dune field to the great dune
  sunward: [1750, 1500, -1.15, 0.04, 6.2],       // into the low sun
  wadi: [1010, 1560, 2.75, 0.14, 6.2],           // down the dry riverbed
  canyon: [470, 735, -1.05, -0.05, 6.2],         // up into the canyon mouth and the cliffs
  playa: [2290, 2400, -0.75, 0.06, 6.2],         // across the cracked pan
  pool: [958, 2118, -0.95, 0.20, 6.2],           // at the water's edge
  mesa: [1560, 640, 3.1, 0.22, 9],               // from the top of the mesa, over everything
  near: [1400, 1250, 1.3, 0.55, 4.2],            // sand at the feet
  bloom: [1080, 2230, 1.2, 0.14, 6.2],           // in the flowers east of the oasis, looking to the dunes
  bloomfar: [1150, 2200, -1.9, 0.10, 6.2],       // back over the flowers to the palms
  bloomnear: [1090, 2236, 1.2, 0.45, 3.6],       // flowers at the feet
  trough: [1700, 1700, 0.9, 0.12, 6.2],          // flowers between the dunes
};
const out = {};
await h.run(45);        // let the shadows cross the map
for (const [name, v] of Object.entries(views)) {
  if (only.length && !only.includes(name)) continue;
  await h.stand(v[0], v[1], v[2], v[3], v[4]);
  await h.shot(name);
  out[name] = { y: +g.player.y.toFixed(1), tris: g.engine.counts.tris, pieces: g.engine.counts.instances, plants: g.engine.plants.tris, flowers: g.engine.flowers.tris, tiles: g.engine.flowers.count };
}
return out;
