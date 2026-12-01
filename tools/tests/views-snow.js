// Screenshots of the snow mountain from a set of standpoints, for judging the picture.
const only = (new URLSearchParams(location.search).get('views') || '').split(',').filter(Boolean);
const views = {
  start: [1392, 1716, 0.72, 0.04, 6.2],          // the opening view: from the moraine over the frozen lake to the peak
  lake: [1560, 1500, 0.9, 0.10, 6.2],            // on the ice
  down: [1392, 1716, 3.9, 0.12, 6.2],            // down the valley: the stream, the pines, the green mouth
  pines: [1010, 2240, 0.6, 0.05, 6.2],           // among the pines, looking up the valley
  ridge: [1900, 1500, -0.9, 0.16, 8],            // high on the eastern flank, looking across
  mouth: [520, 2780, 0.75, 0.03, 6.2],           // from the valley mouth
  flowers: [1392, 1716, 0.72, 0.40, 4.0],        // snow flowers at the feet on the moraine
  meadow: [700, 2700, 0.6, 0.14, 6.2],          // the alpine meadow in the low valley
};
const out = {};
await h.run(45);
for (const [name, v] of Object.entries(views)) {
  if (only.length && !only.includes(name)) continue;
  await h.stand(v[0], v[1], v[2], v[3], v[4]);
  await h.shot(name);
  out[name] = { y: +g.player.y.toFixed(1), tris: g.engine.counts.tris, draws: g.engine.counts.draws, plants: g.engine.plants.tris, flowers: g.engine.flowers.tris, tiles: g.engine.flowers.count };
}
return out;
