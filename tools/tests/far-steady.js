// Is the far land steady as one flies? Shots from a height, each a few metres further along the way it looks: compare
// them (tools/diff: what changes besides the slow slide of the view is shimmer or popping).
// node tools/phys.cjs tools/tests/far-steady.js --url "?place=snow&nogov&H=300&step=6" --out shots/steady.png --w 1204 --h 540
const prm = new URLSearchParams(location.search);
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const H = +(prm.get('H') || 300), step = +(prm.get('step') || 6), n = +(prm.get('n') || 3);
const yaw = +(prm.get('yaw') || g.map.meta.startYaw || 0), pitch = +(prm.get('pitch') || 0.15);
g.pause(true); await h.run(6);
const ground = g.map.solidAt(sx, sz);
for (let i = 0; i < n; i++) {
  h.look(sx, sz, yaw, pitch, 24);
  // (forward is where the camera looks: the camera sits behind the player along its yaw)
  g.player.x = sx + Math.sin(yaw) * step * i; g.player.z = sz - Math.cos(yaw) * step * i;
  g.player.y = ground + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
  await h.shot('s' + i);
}
return 'ok';
