// Pictures of the desert's flowers under the powers: calm, a breeze, a storm, a whirl, a lift, fire.
// node tools/phys.cjs tools/tests/desert-bloom.js --url "?place=desert&nogov" --out shots/bloom.png --w 1204 --h 540
// (on the snow mountain: --url "?place=snow&nogov&at=snow")
const snow = g.map.meta.id === 'snow';
const [px, pz, yaw] = snow ? [1420, 1700, 0.72] : [1080, 2230, 1.2];
const ax = px + Math.sin(yaw) * 15, az = pz - Math.cos(yaw) * 15;          // where the powers are aimed: 15 m ahead
const out = {};
const petals = () => g.engine.sim.census[11];
await h.run(45);
await h.stand(px, pz, yaw, 0.16, 6.0);
await h.run(10); await h.shot('1-calm');
h.brush(0, { kind: 1, x: ax, z: az, r: 30, s: 9, mode: 0, dx: Math.cos(yaw), dz: Math.sin(yaw), last: 0.15 });
await h.run(60); await h.shot('2-breeze'); out.breeze = petals();
h.brush(0, { kind: 1, x: ax, z: az, r: 30, s: 45, mode: 0, dx: Math.cos(yaw), dz: Math.sin(yaw), last: 1 });
await h.run(14); await h.show(3); await h.run(6); await h.shot('3-storm'); out.storm = petals();
await h.run(40); await h.shot('4-storm-later'); out.later = petals();
h.clearBrushes(); await h.run(20);
// a whirl a little to the left, where the petals are still on
const wx = ax - Math.cos(yaw) * 26 + Math.sin(yaw) * 6, wz = az - Math.sin(yaw) * 26 - Math.cos(yaw) * 6;
g.forced.whirl = { x: wx, z: wz, r: 12, speed: 40 }; g.world.whirls.set([wx, wz, 12, 40], 0);
h.brush(0, { kind: 1, x: wx, z: wz, r: 12, s: 40, mode: 1, last: 1 });
await h.run(20); await h.show(3); await h.run(25); await h.shot('5-whirl'); out.whirl = petals();
g.forced.whirl = null; g.world.whirls.fill(0); h.clearBrushes(); await h.run(20);
// a lift to the right
const lx = ax + Math.cos(yaw) * 24 + Math.sin(yaw) * 4, lz = az + Math.sin(yaw) * 24 - Math.cos(yaw) * 4;
h.brush(0, { kind: 4, x: lx, z: lz, r: 12, s: 2.7, mode: 3, last: -1 });
await h.run(36); await h.shot('6-lift'); out.lift = petals();
h.clearBrushes(); await h.run(30);
return out;
