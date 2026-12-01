// Giant flowers on the lab's meadow: dandelions at (130, 600), daisies at (270, 600), sunflowers at (200, 468).
// A moderate wind blows a dandelion's seeds away and leaves a daisy its petals; a storm strips daisies and
// sunflowers too; left alone they grow back. Run: node tools/phys.cjs tools/tests/lab-giants.js --url "?place=lab&nogov&look=desert"
const n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
const at = async (x, z, r) => { const B = await h.read('B'); let c = 0, p = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const dx = (i + 0.5) * cell - x, dz = (j + 0.5) * cell - z; if (dx * dx + dz * dz > r * r) continue; const k = (j * n + i) * 4; if (B[k] <= 0.004) continue; c++; p += B[k + 1]; }
  return { cells: c, left: +(p / Math.max(c, 1)).toFixed(3) }; };
const inAir = () => g.engine.sim.census[11];
await h.run(40);
// ---- dandelions
await h.stand(130, 640, 0, 0.16, 7);
await h.run(6); await h.shot('1-dandelions');
out.drawn = { tris: g.engine.flowers.tris, giantTiles: g.engine.flowers.count2 };
want('giants are drawn', out.drawn.giantTiles > 0 && out.drawn.tris > 1000, out.drawn);
out.dandelions = await at(130, 600, 16); want('the dandelion field stands full', out.dandelions.cells > 40 && out.dandelions.left > 0.99, out.dandelions);
h.brush(0, { kind: 1, x: 130, z: 600, r: 34, s: 6.5, mode: 0, dx: 1, dz: 0, last: 0.1 });
await h.run(120);
out.breeze = await at(130, 600, 16); want('a breeze leaves the down on', out.breeze.left > 0.99, out.breeze);
h.brush(0, { kind: 1, x: 130, z: 600, r: 34, s: 13, mode: 0, dx: 1, dz: 0, last: 0.25 });
await h.run(24); await h.show(3); await h.run(8); await h.shot('2-blowing'); out.seedsInAir = inAir();
await h.run(150);
out.blown = await at(130, 600, 16); want('a moderate wind blows the down away', out.blown.left < 0.15, out.blown);
want('seeds are seen flying', out.seedsInAir > 80, out.seedsInAir);
h.clearBrushes(); await h.run(10); await h.shot('3-blown');
// ---- daisies: the same wind leaves them most of their petals; a storm strips them
await h.stand(270, 640, 0, 0.16, 7);
await h.run(6); await h.shot('4-daisies');
h.brush(0, { kind: 1, x: 270, z: 600, r: 34, s: 13, mode: 0, dx: 1, dz: 0, last: 0.25 });
await h.run(180);
out.daisiesWind = await at(270, 600, 16); want('the same wind leaves a daisy most of its petals', out.daisiesWind.left > 0.55, out.daisiesWind);
h.brush(0, { kind: 1, x: 270, z: 600, r: 34, s: 42, mode: 0, dx: 1, dz: 0, last: 1 });
await h.run(30); await h.shot('5-daisies-storm'); await h.run(120);
out.daisiesStorm = await at(270, 600, 16); want('a storm strips the daisies', out.daisiesStorm.left < 0.1, out.daisiesStorm);
h.clearBrushes();
// ---- sunflowers: they hold on longest; a storm takes their petals in the end
await h.stand(200, 512, 0, 0.12, 8);
await h.run(6); await h.shot('6-sunflowers');
h.brush(0, { kind: 1, x: 200, z: 468, r: 34, s: 13, mode: 0, dx: 1, dz: 0, last: 0.25 });
await h.run(180);
out.sunflowersWind = await at(200, 468, 16); want('that wind hardly touches a sunflower', out.sunflowersWind.left > 0.8, out.sunflowersWind);
h.brush(0, { kind: 1, x: 200, z: 468, r: 34, s: 42, mode: 0, dx: 1, dz: 0, last: 1 });
await h.run(30); await h.shot('7-sunflowers-storm'); await h.run(150);
out.sunflowersStorm = await at(200, 468, 16); want('a storm strips the sunflowers', out.sunflowersStorm.left < 0.15, out.sunflowersStorm);
h.clearBrushes();
// ---- left alone, the dandelions grow their down back
await h.run(900);
out.regrown = await at(130, 600, 16); want('left alone, the down grows back', out.regrown.left > 0.5, out.regrown);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
