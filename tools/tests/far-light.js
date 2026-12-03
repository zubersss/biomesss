// Pictures for the light on distant land: from the ground looking out, and from 60, 300, 1000 and 1400 m looking
// out and down, so that cast shadows, valleys and slopes far off can be judged.
// node tools/phys.cjs tools/tests/far-light.js --url "?place=snow&nogov" --out shots/far.png --w 1204 --h 540
// (?views=ground,60-out,300-out,1000-out,1000-down,1400-down picks the views: <height>-<out|edge|down|far>; ?yaw=..;
// ?at=x,z; ?nofar switches the far light off for a before-and-after)
const prm = new URLSearchParams(location.search);
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const views = (prm.get('views') || 'ground,60-out,300-out,1000-out,1000-down,1400-down').split(',');
const yaw = +(prm.get('yaw') || g.map.meta.startYaw || 0);
if (prm.has('nofar') && g.engine.farLight) { g.engine.farLight.off = true; g.engine.farLight.clear(); }
const out = {};
g.pause(true); await h.run(12);
for (const v of views) {
  const [hs, kind] = v === 'ground' ? ['0', 'ground'] : v.split('-');
  const H = +hs, pitch = { ground: 0.02, out: 0.22, far: 0.12, edge: 0.55, down: 0.95 }[kind];
  h.look(sx, sz, yaw, pitch, kind === 'ground' ? 6 : 24);
  const ground = g.map.solidAt(sx, sz);
  if (H > 0) { g.player.y = ground + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; }
  g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
  await h.shot(v);
  out[v] = { tris: g.engine.counts.tris, above: Math.round(g.player.y - g.map.solidAt(g.player.x, g.player.z)), camAbove: Math.round(g.camera.y - g.map.solidAt(g.camera.x, g.camera.z)) };
}
return out;
