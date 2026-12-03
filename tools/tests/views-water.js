// Pictures of water: near from the ground, and from the air at 60, 300 and 1000 m, the window's own lakes and rivers
// and the coarse world's beyond it, in each place.
// node tools/phys.cjs tools/tests/views-water.js --url "?place=prairie&nogov" --out shots/water.png --w 1204 --h 540
// (?views=a,b picks some of the views below; a view is [x, z, height above the ground (0 stands), yaw, pitch, camera distance],
// x and z from the corner of the place's home map. ?go=dx,dz first carries the window that far through the world (m).)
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
    creekedge: [1290, 2650, 250, 3.0, 0.5, 24],         // the creek running out of the window into the far world's
    lakesun: [1000, 300, 60, -1.2, 0.04, 24],           // low, west toward the sun (glitter on far water)
    // (with ?go=0,-3840: the lake 4 km north lies across the window's edge)
    edge300: [600, -3400, 300, 0.0, 0.45, 24],
    edge60: [700, -3700, 60, -0.3, 0.30, 24],
    edgesun: [1300, -3900, 20, -1.5, 0.06, 24],
  },
  desert: {
    oasis: [900, 2112, 0, 0.0, 0.15, 6.2],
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
    north450: [1500, 0, 450, -0.205, 0.12, 24],         // a frozen lake 6 km north
    // (with ?go=0,4224: a frozen lake in the far world 1.5 km beyond the window's edge, from 300 and 800 m)
    frozen300: [2700, 7000, 300, 2.8, 0.22, 24],
    frozen800: [2400, 6800, 800, 2.75, 0.35, 24],
  },
}[place] || {};
const out = {};
g.pause(true); await h.run(10);
const st = g.stream, home = g.map.meta.home || [0, 0];
if (st && prm.get('go')) {
  const [gx, gz] = prm.get('go').split(',').map(Number), tx = st.x0 + gx, tz = st.z0 + gz;
  for (let k = 0; k < 40 && (Math.abs(st.x0 - tx) > 1 || Math.abs(st.z0 - tz) > 1); k++) {
    const m0 = st.moves, t0 = performance.now();
    g.player.x = 1536 + Math.sign(tx - st.x0) * 560; g.player.z = 1536 + Math.sign(tz - st.z0) * 560;
    while (st.moves === m0 && performance.now() - t0 < 120000) { g.follow(); await new Promise(r => setTimeout(r, 50)); }
  }
  await h.run(6);
  out.window = [st.x0, st.z0];
}
const wx0 = st ? home[0] - st.x0 : 0, wz0 = st ? home[1] - st.z0 : 0;
for (const [name, v] of Object.entries(all)) {
  if (only.length && !only.includes(name)) continue;
  const [x, z, H, yaw, pitch, dist] = [v[0] + wx0, v[1] + wz0, v[2], v[3], v[4], v[5]];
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
