// Pictures of water: near from the ground, and from the air at 60, 300 and 1000 m, the window's own lakes and rivers
// and the coarse world's beyond it, in each place.
// node tools/phys.cjs tools/tests/views-water.js --url "?place=prairie&nogov" --out shots/water.png --w 1204 --h 540
// (?views=a,b picks some of the views below; a view is [x, z, height above the ground (0 stands), yaw, pitch, camera distance])
const prm = new URLSearchParams(location.search);
const only = (prm.get('views') || '').split(',').filter(Boolean);
const place = g.map.meta.id;
const all = {
  prairie: {
    pond: [1480, 1838, 0, 3.14, 0.14, 6.2],            // the pond from its bank, the sky in it
    pondwest: [1530, 1896, 0, -1.57, 0.06, 6.2],        // across the pond toward the low sun
    pond60: [1479, 1840, 60, 3.14, 0.85, 24],           // looking down on it from 60 m
    creek300: [1300, 2200, 300, 3.14, 0.55, 24],        // the creek from 300 m: a ribbon
    lake300: [1000, 300, 300, -0.12, 0.10, 24],         // the far lake (4 km off, the coarse world) from 300 m
    north1000: [1200, 600, 1000, -0.12, 0.30, 24],      // from 1000 m, north over the lake
    river1000: [1500, 2800, 1000, 3.14, 0.45, 24],      // from 1000 m, south over the river
    lakesun: [1000, 300, 60, -1.2, 0.04, 24],           // low, west toward the sun (glitter on far water)
  },
  desert: {
    oasis: [820, 2000, 0, 2.29, 0.12, 6.2],
    oasis300: [900, 1830, 300, 3.14, 0.9, 24],
    lake1000: [500, 1500, 1000, -1.64, 0.22, 24],
    lake300: [300, 1700, 300, -1.64, 0.08, 24],
  },
  snow: {
    start: [1404, 1716, 0, 0.72, 0.10, 6.2],            // the frozen lake up the valley
    lake60: [1500, 1560, 60, 0.6, 0.7, 24],
    west1000: [1500, 1500, 1000, -1.165, 0.22, 24],     // open lakes far west
    lakeSW1000: [600, 2900, 1000, -2.234, 0.25, 24],    // an open lake 4 km south-west
    south1000: [1500, 2500, 1000, 2.84, 0.25, 24],      // frozen lakes far south
    lake300: [600, 1300, 300, -1.165, 0.12, 24],
  },
}[place] || {};
const out = {};
g.pause(true); await h.run(10);
for (const [name, v] of Object.entries(all)) {
  if (only.length && !only.includes(name)) continue;
  const [x, z, H, yaw, pitch, dist] = v;
  if (!H) { await h.stand(x, z, yaw, pitch, dist); await h.run(2); await h.shot(name); continue; }
  h.look(x, z, yaw, pitch, dist);
  g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
  await h.shot(name);
  out[name] = { y: +g.player.y.toFixed(1) };
}
return out;
