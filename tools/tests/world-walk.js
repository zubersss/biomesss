// The window following the player through a world: the player is carried a step and a half east (and then north),
// the window moves, and the same spot is looked at before and after: the two pictures should be the same, and the
// simulation's fields should agree with the map where the window has moved.
// node tools/phys.cjs tools/tests/world-walk.js --url "?place=proto&nogov" --out shots/walk.png --w 1204 --h 540
const out = {};
const st = g.stream; if (!st) return 'no stream (not a world?)';
g.pause(true); await h.run(8);
const look = async (x, z, name) => {
  h.look(x, z, 1.57, 0.32, 24);
  g.player.y = g.map.solidAt(x, z) + 120; g.player.flying = true; g.player.onGround = false; g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2); await h.shot(name);
};
const moveAndWait = async (dx, dz) => {
  const m0 = st.moves, x0 = st.x0, z0 = st.z0;
  g.player.x += dx; g.player.z += dz;
  const t0 = performance.now();
  while (st.moves === m0 && performance.now() - t0 < 120000) { g.follow(); await new Promise(r => setTimeout(r, 50)); }
  return { moved: st.moves - m0, from: [x0, z0], to: [st.x0, st.z0], ms: Math.round(performance.now() - t0), built: st.built, avgTileMs: Math.round(st.buildMs / Math.max(1, st.built)) };
};
// a spot in world terms, looked at before and after the move
const wx = st.x0 + 1536 + 300, wz = st.z0 + 1536 - 100;   // near enough the middle that looking there moves nothing
await look(wx - st.x0, wz - st.z0, 'before');
out.east = await moveAndWait(450, 0);
await look(wx - st.x0, wz - st.z0, 'after');
// the fields against the map, in the strip that came in and in the middle
const H = await h.read('H'), n = g.map.n; let most = 0, at = null;
for (const [i, j] of [[1000, 500], [1020, 10], [900, 900], [512, 512], [100, 700]]) {
  const k = j * n + i, want = g.map.ground[k] + g.map.cover[k], d = Math.abs(H[k] - want);
  if (d > most) { most = d; at = [i, j, H[k], want]; }
}
out.fieldsAgree = { most, at };
out.north = await moveAndWait(0, -450);
await look(wx - st.x0, wz - st.z0, 'after2');
out.player = [g.player.x, g.player.z]; out.world = [g.map.world.x0, g.map.world.z0];
out.events = g.events.list ? g.events.list().slice(-6) : null;
return out;
