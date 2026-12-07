// A quick look at the Gather aimed at the clouds, tick by tick, with no pictures: does the force stay on while it is
// held, does the head stay held, when is it squeezed, and is a ball of water made and held at the aim.
// node tools/phys.cjs tools/tests/gather-probe.js --port 8094 --url "?place=prairie&nogov&nofolk" --out shots/gp.png
//   secs=  how long the Gather is held (20)    area=  its size, m (40)    send=1  slid away at the end, then let go
const prm = new URLSearchParams(location.search);
const P = g.powers, E = g.engine, C = g.cloudPush, out = { ticks: [] };
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0, AHEAD = 300;
const ahead = d => [sx + Math.sin(yaw) * d, sz - Math.cos(yaw) * d];
const narrow = r => Math.log(r / 4) / Math.log(50 / 4);
const SECS = +(prm.get('secs') || 20), AREA = narrow(+(prm.get('area') || 40));
g.pause(true);
for (const st of ['sand and snow', 'ground state', 'water depth', 'water flux', 'flowers', 'fine detail']) E.sim.off.add(st);
await h.stand(sx, sz, yaw, -0.12, 6.2); await h.run(20);
const [ax, az] = ahead(60), aim = { x: ax, y: g.map.solidAt(ax, az), z: az, hit: true };
const input = { sel: 3, area: AREA, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
let held = 0;
const tick = async () => {
  const a = g.airPoint, [x, z] = ahead(AHEAD); a.on = true; a.cloud = true; a.x = x; a.z = z; a.y = (E.cloudBaseHere || E.cloudBase || 900) + 20; a.dist = AHEAD;
  input.cast.heldMs = held;
  P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size, g.camera);
  input.cast.pressed = false; input.cast.released = false;
  C.update(1 / 30, P, g.world, E, g.camera, 6);
  await h.run(1);
  held += 1000 / 30;
};
const row = t => {
  const bd = E.cloudSeeds.bodies, H = bd.head, wb = P.wb;
  return { t: +t.toFixed(2), sky: P._sky, s6: +P.skyB[6].toFixed(1), F: E.cloudForceN, n: bd.n, head: H.on ? { n: +H.n.toFixed(1), held: H.held, sq: +H.sq.toFixed(2), idle: +H.idle.toFixed(1) } : null,
    balls: wb.list.map(b => ({ y: Math.round(b.y), r: +b.r.toFixed(1), n: +b.n.toFixed(1), held: b.held, sent: b.sent })), hint: P.form };
};
for (let i = 0; i < SECS * 30; i++) { await tick(); if (i % 15 === 0) out.ticks.push(row(i / 30)); }
if (prm.get('send') === '1') {
  input.cast.hasDir = true; input.cast.dx = 0; input.cast.dy = 1; input.cast.mag = 0.6;
  for (let i = 0; i < 10; i++) await tick();
  out.sent = row(SECS);
}
input.cast.down = false; input.cast.released = true; await tick();
for (let i = 0; i < 90; i++) { input.cast.released = false; await tick(); if (i % 15 === 0) out.ticks.push(row(SECS + i / 30)); }
out.last = P.wb.last; out.errors = g.gpu.errors;
E.sim.off.clear();
return out;
