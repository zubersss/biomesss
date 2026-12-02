// What the player changes in a world is kept when the window leaves it and put back when the window returns: a
// patch is burnt and a pond poured near the west edge of the window, the player is carried two steps east (the patch
// leaves the window) and back, and the char and the water there are compared with how they were.
// node tools/phys.cjs tools/tests/world-keep.js --url "?place=proto&nogov" --out shots/keep.png --w 600 --h 300
const st = g.stream; if (!st) return 'no stream (not a world?)';
const sim = g.engine.sim, out = {};
g.pause(true); await h.run(8);
const fx = 200, fz = 1536, wx = 200, wz = 1700;
h.brush(0, { kind: 2, x: fx, z: fz, r: 30, s: 9000 });
h.brush(1, { kind: 3, x: wx, z: wz, r: 20, s: 4 });
await h.run(40); h.clearBrushes(); await h.run(10);
const take = async () => {
  const X = await h.read('X'), D = await h.read('D'), n = g.map.n;
  let char = 0, water = 0;
  for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
    char += X[(Math.floor(fz / 3) + j) * n * 4 + (Math.floor(fx / 3) + i) * 4];
    water += D[(Math.floor(wz / 3) + j) * n + Math.floor(wx / 3) + i];
  }
  return { char: +char.toFixed(2), water: +water.toFixed(2) };
};
out.before = await take();
const moveAndWait = async (dx, dz) => {
  const m0 = st.moves; g.player.x += dx; g.player.z += dz;
  const t0 = performance.now();
  while (st.moves === m0 && performance.now() - t0 < 120000) { g.follow(); await new Promise(r => setTimeout(r, 30)); }
  return [st.x0, st.z0, Math.round(performance.now() - t0)];
};
g.player.x = 1536; g.player.z = 1536;
out.go = [await moveAndWait(450, 0), await moveAndWait(450, 0)];
await new Promise(r => setTimeout(r, 500));
out.kept = [...sim.kept.keys()]; out.keptMB = +((sim.keptBytes || 0) / 1e6).toFixed(1);
out.away = await take();         // (the same window cells now hold other land)
out.back = [await moveAndWait(-560, 0), await moveAndWait(-560, 0)];
out.restored = sim.restored;
out.after = await take();
out.ok = Math.abs(out.after.char - out.before.char) < 0.05 * Math.max(1, out.before.char) && Math.abs(out.after.water - out.before.water) < 0.05 * Math.max(1, out.before.water) && out.before.char > 1;
return out;
