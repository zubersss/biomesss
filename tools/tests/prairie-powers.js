// Pictures of the prairie under the powers: the flowers calm, in a breeze, in a storm, in a whirl, under a lift;
// the dandelions blown away; fire in the tall grass with a wind behind it.
// node tools/phys.cjs tools/tests/prairie-powers.js --url "?place=prairie&nogov" --out shots/prairie.png --w 1204 --h 540
const out = {};
const inAir = () => g.engine.sim.census[11];
const ahead = (x, z, yaw, d) => [x + Math.sin(yaw) * d, z - Math.cos(yaw) * d];
await h.run(45);
// ---- in the flowers by the start
{ const [px, pz, yaw] = [1552, 1544, 0.785]; const [ax, az] = ahead(px, pz, yaw, 15);
  await h.stand(px, pz, yaw, 0.16, 6.0);
  await h.run(10); await h.shot('1-calm');
  h.brush(0, { kind: 1, x: ax, z: az, r: 30, s: 45, mode: 0, dx: Math.cos(yaw), dz: Math.sin(yaw), last: 1 });
  await h.run(20); await h.show(3); await h.run(40); await h.shot('2-storm'); out.storm = inAir();
  h.clearBrushes(); await h.run(20);
  const wx = ax - Math.cos(yaw) * 26 + Math.sin(yaw) * 6, wz = az - Math.sin(yaw) * 26 - Math.cos(yaw) * 6;
  g.forced.whirl = { x: wx, z: wz, r: 12, speed: 40 }; g.world.whirls.set([wx, wz, 12, 40], 0);
  h.brush(0, { kind: 1, x: wx, z: wz, r: 12, s: 40, mode: 1, last: 1 });
  await h.run(20); await h.show(3); await h.run(25); await h.shot('3-whirl');
  g.forced.whirl = null; g.world.whirls.fill(0); h.clearBrushes(); await h.run(20);
  const lx = ax + Math.cos(yaw) * 24 + Math.sin(yaw) * 4, lz = az + Math.sin(yaw) * 24 - Math.cos(yaw) * 4;
  h.brush(0, { kind: 4, x: lx, z: lz, r: 12, s: 2.7, mode: 3, last: -1 });
  await h.run(36); await h.shot('4-lift'); h.clearBrushes(); await h.run(20); }
// ---- the dandelions: among them, then a moderate wind
{ const f = [1830, 1700], yaw = 2.03, dx = Math.sin(yaw), dz = -Math.cos(yaw);
  await h.stand(f[0] - dx * 34, f[1] - dz * 34, yaw, 0.10, 6.5);
  await h.run(8); await h.shot('5-dandelions');
  h.brush(0, { kind: 1, x: f[0], z: f[1], r: 70, s: 14, mode: 0, dx: Math.cos(yaw) * 0.6 + dx * 0.8, dz: Math.sin(yaw) * 0.6 + dz * 0.8, last: 0.3 });
  await h.run(26); await h.show(3); await h.run(10); await h.shot('6-blowing'); out.seeds = inAir();
  await h.run(90); await h.shot('7-blown'); h.clearBrushes(); await h.run(10); }
// ---- the tall grass: a fire, and a wind behind it
{ const [px, pz, yaw] = [1250, 1560, -1.2]; const [ax, az] = ahead(px, pz, yaw, 16);
  await h.stand(px, pz, yaw, 0.12, 6.5);
  await h.run(8); await h.shot('8-tallgrass');
  h.brush(0, { kind: 2, x: ax, z: az, r: 9, s: 2600, mode: 1, last: 1 });
  await h.run(60); h.clearBrushes();
  h.brush(0, { kind: 1, x: ax, z: az, r: 60, s: 16, mode: 0, dx: Math.sin(yaw), dz: -Math.cos(yaw), last: 0.4 });
  await h.run(60); await h.shot('9-grassfire'); await h.run(240); await h.shot('10-after-fire'); h.clearBrushes(); }
return out;
