// The animals' behaviour, run by the game (src/game/folk.js: _herd, _beast, _bird), with pictures along the way: a
// herd of horses and one of bison put down near the player graze and rest; the player walks up (they stop and
// stare, then start and bolt together, the way the herd runs); a flock of birds circles, lands, takes off.
// node tools/phys.cjs tools/tests/beasts-act.js --url "?place=prairie&nogov" --out shots/beasts-act.png --w 1204 --h 540
const F = g.folk; if (!F) return 'no folk';
const prm = new URLSearchParams(location.search);
const sim = g.engine.sim, out = {};
g.pause(true);
const k1 = +(prm.get('k1') || 15), k2 = +(prm.get('k2') || 14);
// the flattest dry ground near the start
const ground = (x, z) => g.map.solidAt(x, z);
const [sx0, sz0] = g.map.meta.start;
let best = [sx0, sz0], score = 1e9;
for (let a = -200; a <= 200; a += 25) for (let b = -200; b <= 200; b += 25) {
  const cx = sx0 + a, cz = sz0 + b; let lo = 1e9, hi = -1e9, wet = 0;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = cx + i * 15, z = cz + j * 15, y = ground(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); wet = Math.max(wet, g.map._bilinear(g.map.layers, x, z, 4, 3)); }
  const s = hi - lo + (wet > 0.02 ? 100 : 0) + Math.hypot(a, b) * 0.01; if (s < score) { score = s; best = [cx, cz]; }
}
const [px, pz] = best;
// clear what the game put about, keep the villages
F.creatures.filter(c => !c.K.person).forEach(c => { c.gone = true; });
F.herds.length = 0;
function herd(kind, x, z, n) {
  const hd = { kind, x, z, gx: x, gz: z, t: 0, members: [], scared: 0 };
  for (let i = 0; i < n; i++) { const c = F.spawn(kind, x + (Math.random() - 0.5) * 14, z + (Math.random() - 0.5) * 14, { herd: hd }); if (c) hd.members.push(c); }
  F.herds.push(hd); return hd;
}
g.player.place(px, ground(px, pz), pz, 0);
const H1 = herd(k1, px, pz - 45, 7), H2 = herd(k2, px + 50, pz - 70, 9), H3 = herd(18, px + 20, pz - 60, 6);
// (no new herds while this runs)
F._roam = () => {};
async function step(n) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world });
    await g.engine.simulate(1, g.world);
    if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
  }
}
const live = hd => hd.members.filter(c => !c.gone);
const acts = hd => { const o = {}; for (const c of live(hd)) { const k = c.state + ':' + c.action; o[k] = (o[k] || 0) + 1; } return o; };
// how much a herd runs one way: the mean of their headings' agreement with the herd's own (1 all one way)
const together = hd => { const L = live(hd); let mx = 0, mz = 0; for (const c of L) { const v = Math.hypot(c.vx, c.vz) || 1; mx += c.vx / v; mz += c.vz / v; } return +(Math.hypot(mx, mz) / L.length).toFixed(2); };
async function shot(name, x, z, yaw, pitch, dist, up) {
  g.camera._fx = undefined; g.camera.yaw = yaw; g.camera.pitch = pitch; g.camera.dist = dist;
  const keep = [g.player.x, g.player.y, g.player.z];
  if (up) { g.player.y = ground(g.player.x, g.player.z) + up; g.player.flying = true; }
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  F.fill(g.engine.folk, g.camera);
  await h.shot(name);
  if (up) { g.player.y = keep[1]; g.player.flying = false; }
}
g.engine.parts.figure = false; g.engine.parts.plants = false;
// time passes at a distance (more than 2.2 x 25 m)
H1.members.forEach(c => { c.t = Math.random() * 3; });
await step(80);
out.calm = { a: acts(H1), b: acts(H2), mode: [H1.mode, H2.mode] }; console.log(JSON.stringify(out));
await shot('calm', px, pz, 0, 0.25, 22);
// the player walks up to the horses: first they stare, then they bolt
g.player.place(px, ground(px, pz), pz - 45 + 48, 0);
await step(15);
out.near = acts(H1);
g.player.place(px, ground(px, pz), pz - 45 + 18, 0);
await step(10);
out.startle = acts(H1); console.log(JSON.stringify(out));
await shot('startle', px, pz, 0, 0.2, 14);
await step(25);
out.bolt = { a: acts(H1), together: together(H1) };
console.log(JSON.stringify(out.bolt));
await shot('bolt', px, pz, 0, 0.3, 30);
// a storm over the bison
h.brush(1, { kind: 1, x: H2.x - 25, z: H2.z, r: 40, s: 48, dx: 1, dz: 0 });
await step(20);
h.brush(1, { kind: 0, x: 0, z: 0, s: 0 });
out.storm = live(H2).map(c => c.state + (c.air ? '(air)' : '') + (c.limp > 0.5 ? '(limp)' : ''));
await shot('storm', px, pz, 0.6, 0.3, 35);
await step(50);
out.after = { b: live(H2).map(c => c.state + (c.rise > 0 ? '(rising)' : '') + ':' + c.tilt.toFixed(1)) };
out.birds = live(H3).map(c => Math.round(c.y - ground(c.x, c.z)) + (c.bmode ? c.bmode : ''));
await shot('later', px, pz, 0.3, 0.45, 40, 30);
return out;
