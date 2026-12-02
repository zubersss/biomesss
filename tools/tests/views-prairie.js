// Screenshots of the prairie from a set of standpoints, for judging the picture.
// node tools/phys.cjs tools/tests/views-prairie.js --url "?place=prairie&nogov" --out shots/prairie.png --w 1204 --h 540
const only = (new URLSearchParams(location.search).get('views') || '').split(',').filter(Boolean);
const views = {
  start: [1536, 1560, 0.785, 0.08, 6.2],         // the opening view: from the hill over the flowers to the sunflowers
  feet: [1552, 1544, 0.785, 0.42, 4.0],          // flowers and grass at the feet
  tallgrass: [1250, 1560, -1.2, 0.10, 6.2],      // in the tall grass, looking west
  sunward: [1536, 1560, -2.3, 0.06, 6.2],        // into the sun, over the grass
  pond: [1480, 1838, 3.14, 0.14, 6.2],           // the pond and its reeds
  sunflowers: [1596, 1500, 0.785, 0.04, 6.0],    // at the edge of the sunflowers
  dandelions: [1752, 1662, 2.03, 0.08, 7.0],     // the dandelion field
  daisies: [1350, 1364, -0.75, 0.08, 7.0],       // the daisy field
  knoll: [1150, 1650, 1.2, 0.2, 9],              // from a knoll, over everything
};
const out = {};
await h.run(45);
if (new URLSearchParams(location.search).has('nograss')) g.engine.parts.grass = false;
for (const [name, v] of Object.entries(views)) {
  if (only.length && !only.includes(name)) continue;
  await h.stand(v[0], v[1], v[2], v[3], v[4]);
  await h.run(4); await h.shot(name);
  out[name] = { y: +g.player.y.toFixed(1), tris: g.engine.counts.tris, plants: g.engine.plants.tris, flora: g.engine.flowers.tris, tiles: [g.engine.flowers.count, g.engine.flowers.count2, g.engine.flowers.count3] };
}
return out;
