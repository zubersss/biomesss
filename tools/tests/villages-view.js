// Villages from the ground and from the air: the village near the start, and villages further off (asleep, drawn
// from their layouts), with their fields, paths, fences and chimney smoke.
// node tools/phys.cjs tools/tests/villages-view.js --url "?place=prairie&nogov" --out shots/vil.png --w 1204 --h 540
// (?views=ground,home60,home300,air1000,far,near,plans picks the pictures; plans: one of each plan, from 120 m up)
const F = g.folk; if (!F) return 'no folk';
const sim = g.engine.sim, out = {}, P = new URLSearchParams(location.search);
const only = (P.get('views') || 'ground,home60,home300,air1000,far').split(',');
g.pause(true);
g.engine.parts.figure = false;            // (the player's figure would stand in front of what is looked at)
async function step(n) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world });
    await g.engine.simulate(1, g.world);
    if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
  }
}
const [ox, oz] = F.origin;
const home = F.villages.find(v => v.home);
out.plan = { villages: F.villages.length, home: home && [home.size, home.plan, Math.round(home.x - ox), Math.round(home.z - oz)] };
// the eye at (x, z), H m over the land, looking at (tx, tz)
const view = async (name, x, z, H, tx, tz, pitch, dist = 10) => {
  const yaw = Math.atan2(tx - x, -(tz - z));
  h.look(x, z, yaw, pitch, dist);
  if (H > 0) { g.player.y += H; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; }
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await step(3);
  await h.shot(name);
  out[name] = { far: g.engine.folk.nFar, ground: g.engine.folk.nGround, fences: g.engine.folk.nFences, smoke: g.engine.folk.nSmoke, houses: g.engine.folk.nHouses };
};
const st = g.map.meta.start, hx = home.x - ox, hz = home.z - oz;
await step(4);
if (only.includes('ground')) await view('ground', st[0], st[1], 0, hx, hz, 0.12, 6);
if (only.includes('home60')) { const a = Math.atan2(hz - st[1], hx - st[0]); await view('home60', hx - Math.cos(a) * 160, hz - Math.sin(a) * 160, 60, hx, hz, 0.35); }
if (only.includes('home300')) { const a = Math.atan2(hz - st[1], hx - st[0]); await view('home300', hx - Math.cos(a) * 500, hz - Math.sin(a) * 500, 300, hx, hz, 0.5); }
// the nearest village asleep (beyond 1.5 km)
const byDist = F.villages.filter(v => !v.home).map(v => [Math.hypot(v.x - ox - st[0], v.z - oz - st[1]), v]).sort((a, b) => a[0] - b[0]);
const far = byDist.find(p => p[0] > 1600 && g.map.inside(p[1].x - ox - (p[1].x - ox - st[0]) / p[0] * 700, p[1].z - oz - (p[1].z - oz - st[1]) / p[0] * 700, 100));
if (far) out.farVillage = [far[1].size, far[1].plan, Math.round(far[0])];
const any = byDist.find(p => p[0] > 1600);
if (only.includes('air1000') && any) { const v = any[1]; await view('air1000', st[0], st[1], 1000, v.x - ox, v.z - oz, 0.45); }
if (only.includes('far') && far) { const v = far[1], vx = v.x - ox, vz = v.z - oz, a = Math.atan2(vz - st[1], vx - st[0]); await view('far', vx - Math.cos(a) * 700, vz - Math.sin(a) * 700, 120, vx, vz, 0.22); }
if (only.includes('near')) { const a = Math.atan2(hz - st[1], hx - st[0]) + 0.6; await view('near', hx - Math.cos(a) * 70, hz - Math.sin(a) * 70, 28, hx, hz, 0.45, 6); }
if (only.includes('plans')) for (const plan of ['shore', 'road', 'square', 'scatter', 'farm']) {
  const v = F.villages.filter(v => v.plan === plan && !v.home && g.map.inside(v.x - ox - 160, v.z - oz + 160, 30) && g.map.inside(v.x - ox, v.z - oz, 0)).sort((a, b) => Math.hypot(a.x - ox - st[0], a.z - oz - st[1]) - Math.hypot(b.x - ox - st[0], b.z - oz - st[1]))[0];
  if (!v) continue;
  const vx = v.x - ox, vz = v.z - oz;
  await view('plan-' + plan, vx - 160, vz + 160, 120, vx, vz, 0.55, 6);
  out['plan-' + plan].size = v.size; out['plan-' + plan].awake = !!v.on;
}
return out;
