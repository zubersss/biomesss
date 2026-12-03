// Pictures of the world far off: the player stood at the start (or ?at=x,z, window metres) and lifted to several
// heights, looking out level-ish each of several ways. For the shapes of the land at the scale of kilometres.
// node tools/phys.cjs tools/tests/views-far.js --url "?place=prairie&nogov&heights=2,300,1000&yaws=0.8,3.9" --out shots/far.png --w 1204 --h 540
// (?pitch=0.12 how far down it looks; pictures are named <height>m-<yaw>)
const prm = new URLSearchParams(location.search);
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const heights = (prm.get('heights') || '2,300,1000').split(',').map(Number);
const yaws = (prm.get('yaws') || String(g.map.meta.startYaw || 0)).split(',').map(Number);
const pitch = +(prm.get('pitch') || 0.12);
const out = {};
g.pause(true); await h.run(8);
for (const H of heights) {
  for (const yaw of yaws) {
    h.look(sx, sz, yaw, pitch, H < 10 ? 6 : 24);
    const ground = g.map.solidAt(sx, sz);
    g.player.y = ground + H; g.player.vy = 0;
    if (H >= 10) { g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; }
    g.camera._fx = undefined;
    g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
    await h.run(2);
    await h.shot(`${H}m-${yaw}`);
    out[`${H}m-${yaw}`] = { tris: g.engine.counts.tris };
  }
}
return out;
