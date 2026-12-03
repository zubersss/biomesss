// The land far off: from the ground looking toward the horizon and from the air (60, 300, 1000 m) looking out over it.
// node tools/phys.cjs tools/tests/far-land.js --url "?place=prairie&nogov" --out shots/far.png --w 1204 --h 540
// (?views=ground,60,300,1000,1000d picks the views; ?yaw=0.8 the way it looks; ?at=x,z where, in window metres)
const prm = new URLSearchParams(location.search);
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const views = (prm.get('views') || 'ground,60,300,1000,1000d').split(',');
const yaw = +(prm.get('yaw') || g.map.meta.startYaw || 0);
const counts = {};
g.pause(true); await h.run(6);
for (const v of views) {
  const down = v.endsWith('d'), H = v === 'ground' ? 0 : parseFloat(v);
  const pitch = v === 'ground' ? 0.04 : down ? 0.75 : H > 500 ? 0.22 : 0.15;
  h.look(sx, sz, yaw, pitch, v === 'ground' ? 6 : 24);
  const ground = g.map.solidAt(sx, sz);
  if (H > 0) { g.player.y = ground + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; }
  g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
  await h.shot(v);
  const lv = []; for (let i = 0; i < g.engine.lod.count; i++) { const l = g.engine.lod.inst[i * 4 + 3]; lv[l] = (lv[l] || 0) + 1; }
  counts[v] = { pieces: g.engine.lod.count, tris: g.engine.lod.tris, perLevel: lv.join(" ") };
}
return counts;
