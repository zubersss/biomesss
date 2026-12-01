// Pictures of the giant flower fields on the desert or the snow mountain: each field calm, then the dandelions in a
// moderate wind and after it. node tools/phys.cjs tools/tests/giants-views.js --url "?place=desert&nogov" --out shots/giants.png --w 1204 --h 540
const snow = g.map.meta.id === 'snow';
// per field: where to stand, which way to look, and the field's middle
const F = snow
  ? { dandelions: [1355, 1813, -2.78, 1329, 1883], daisies: [1118, 2052, -2.25, 1060, 2099], sunflowers: [828, 2482, 1.035, 900, 2440] }
  : { dandelions: [900, 2562, 0, 900, 2470], daisies: [520, 2386, 0, 520, 2300], sunflowers: [1096, 1982, 1.57, 1190, 2010] };
const out = {};
await h.run(45);
for (const [name, v] of Object.entries(F)) {
  await h.stand(v[0], v[1], v[2], 0.10, 7.5);
  await h.run(8); await h.shot(name);
  out[name] = { tris: g.engine.counts.tris, flowers: g.engine.flowers.tris, giantTiles: g.engine.flowers.count2 };
}
// among the dandelions, and blowing them away
const d = F.dandelions, dx = Math.sin(d[2]), dz = -Math.cos(d[2]);
await h.stand(d[3] - dx * 30, d[4] - dz * 30, d[2], 0.12, 6.5);
await h.run(8); await h.shot('among-dandelions');
h.brush(0, { kind: 1, x: d[3], z: d[4], r: 70, s: 14, mode: 0, dx: Math.cos(d[2]) * 0.6 + dx * 0.8, dz: Math.sin(d[2]) * 0.6 + dz * 0.8, last: 0.3 });
await h.run(26); await h.show(3); await h.run(10); await h.shot('blowing'); out.seedsInAir = g.engine.sim.census[11];
await h.run(90); await h.shot('blown');
h.clearBrushes();
// among the sunflowers
const s = F.sunflowers, sx = Math.sin(s[2]), sz = -Math.cos(s[2]);
await h.stand(s[3] - sx * 46, s[4] - sz * 46, s[2], 0.02, 5.5);
await h.run(8); await h.shot('among-sunflowers');
return out;
