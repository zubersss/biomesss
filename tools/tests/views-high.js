// Pictures from high up: the player lifted over the start (or ?at=x,z) to several heights, looking out and down.
// node tools/phys.cjs tools/tests/views-high.js --url "?place=desert&nogov" --out shots/high.png --w 1204 --h 540
// (?heights=60,250,700 picks the heights; ?yaw=0.8 the way it looks)
const prm = new URLSearchParams(location.search);
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const heights = (prm.get('heights') || '60,250,700').split(',').map(Number);
const yaw = +(prm.get('yaw') || g.map.meta.startYaw || 0);
const out = {};
g.pause(true); await h.run(10);
if (prm.has('noplants')) g.engine.parts.plants = false;
if (prm.has('noflowerpaint')) g.engine.flora[3] = 0;
if (prm.has('dbgflower')) g.engine.flora[3] = 2;
for (const H of heights) {
  for (const [name, pitch] of [['out', 0.25], ['down', 0.85]]) {
    h.look(sx, sz, yaw, pitch, 24);
    const ground = g.map.solidAt(sx, sz);
    g.player.y = ground + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined;
    g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
    await h.run(2);
    await h.shot(`${H}m-${name}`);
    out[`${H}m-${name}`] = { tris: g.engine.counts.tris, draws: g.engine.counts.draws };
  }
}
return out;
