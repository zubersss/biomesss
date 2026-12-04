// What the ground's picture costs at water and in a dry view, on the GPU's own stopwatch (water-look): the
// 'pass: picture' time over many frames, with the plants, the grass, the figure, the folk and the particles left out
// so the ground is most of the pass, and the simulation's stages switched off so every frame draws the same fields.
// Run it on the old build and the new (--port) and compare the medians; the software GPU's times say only which
// way a change goes, not what the phone will show.
// node tools/phys.cjs tools/tests/water-cost.js --url "?place=prairie&nogov&nofolk" --out shots/wc.png --w 602 --h 270
// (small: the software GPU takes about a second a pass at the phone's size, and the timer reads 0 past 1 s)
// (?views=pond,dry,...; ?frames=40)
const prm = new URLSearchParams(location.search);
const E = g.engine, sim = E.sim, frames = +(prm.get('frames') || 40);
if (!E.timer) return 'no GPU timer here';
const st = g.stream, home = g.map.meta.home || [0, 0];
const wx0 = st ? home[0] - st.x0 : 0, wz0 = st ? home[1] - st.z0 : 0;
const ms0 = g.map.meta.start;
const VIEWS = {
  prairie: { pond: [1480, 1838, 0, 3.14, 0.14, 6.2], pond60: [1479, 1840, 60, 3.14, 0.85, 24], dry: [ms0[0] - wx0, ms0[1] - wz0, 0, 0.785, 0.08, 6.2], dry300: [ms0[0] - wx0, ms0[1] - wz0, 300, 0, 0.25, 24] },
  desert: { oasis: [900, 2112, 0, 0.0, 0.15, 6.2], dry: [ms0[0] - wx0, ms0[1] - wz0, 0, 0, 0.08, 6.2] },
  snow: { dry: [ms0[0] - wx0, ms0[1] - wz0, 0, 0, 0.08, 6.2] },
}[g.map.meta.id] || {};
const only = (prm.get('views') || Object.keys(VIEWS).join(',')).split(',');
const P = E.parts; P.plants = P.flowers = P.grass = P.figure = P.folk = P.particles = false;
g.pause(true); await h.run(10);
const out = { build: document.title };
for (const name of only) {
  const v = VIEWS[name]; if (!v) continue;
  const [x, z, H, yaw, pitch, dist] = [v[0] + wx0, v[1] + wz0, v[2], v[3], v[4], v[5]];
  sim.off.clear();
  if (!H) { await h.stand(x, z, yaw, pitch, dist); await h.run(2); }
  else {
    h.look(x, z, yaw, pitch, dist);
    g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
    await h.run(2);
  }
  for (const s of sim.stages) sim.off.add(s.name);
  await h.show(6);
  const t = [];
  E.timer.onResult = (f, ms) => { if (ms[E._tMain] > 0) t.push(ms[E._tMain]); };          // (a time over 1 s reads 0: run it small)
  await h.show(frames);
  E.timer.onResult = null;
  t.sort((a, b) => a - b);
  out[name] = { median: +t[t.length >> 1].toFixed(3), p25: +t[t.length >> 2].toFixed(3), p75: +t[(t.length * 3) >> 2].toFixed(3), n: t.length };
  await h.shot(name);
}
sim.off.clear();
return out;
