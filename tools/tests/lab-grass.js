// Tall grass and the lift on the lab: grass is drawn where the map grows it; fire burns it away; a lift loosens
// small plants but leaves trees standing (its mark stops short of a half), heavy gravity fells them.
// Run: node tools/phys.cjs tools/tests/lab-grass.js --url "?place=lab&nogov&look=desert"
const n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
const cellOf = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
// a spot in the belt of tall grass round the meadow (the meadow's middle is 200, 540; the belt is about 140 m out)
let gx = 0, gz = 0; for (let d = 100; d < 175 && !gx; d += 3) { const k = cellOf(200 + d, 540); if (g.map.tall[k] > 120) { gx = 200 + d; gz = 540; } }
out.grassAt = [gx, gz]; want('the lab has a belt of tall grass', gx > 0, out.grassAt);
await h.run(30);
await h.stand(gx - 14, gz, 1.57, 0.2, 6);
await h.run(6); await h.shot('1-grass');
out.drawn = { grassTiles: g.engine.flowers.count3, tris: g.engine.flowers.tris }; want('tall grass is drawn', out.drawn.grassTiles > 5 && out.drawn.tris > 10000, out.drawn);
// ---- a storm lays it flat (picture only), then fire burns it away
h.brush(0, { kind: 1, x: gx, z: gz, r: 30, s: 40, mode: 0, dx: 0, dz: 1, last: 1 });
await h.run(20); await h.shot('2-storm'); h.clearBrushes(); await h.run(20);
{ const S = await h.read('S'); out.fuelBefore = +S[cellOf(gx, gz) * 4 + 2].toFixed(2); }
h.brush(0, { kind: 2, x: gx, z: gz, r: 10, s: 2500, mode: 1, last: 1 });
await h.run(60); await h.shot('3-burning'); h.clearBrushes(); await h.run(420);
{ const S = await h.read('S'), X = await h.read('X'); const k = cellOf(gx, gz) * 4; out.burnt = { fuel: +S[k + 2].toFixed(2), char: +X[k].toFixed(2) }; }
want('fire burns the grass away', out.fuelBefore > 0.3 && out.burnt.fuel < 0.08 && out.burnt.char > 0.5, [out.fuelBefore, out.burnt]);
await h.shot('4-burnt');
// ---- the lift and the trees: where the lab's grove stands (the meadow's crowns)
let tx = 0, tz = 0, best = 0; { const X = await h.read('X'); for (let j = 150; j < 215; j++) for (let i = 30; i < 110; i++) { const c = X[(j * n + i) * 4 + 1]; if (c > best) { best = c; tx = (i + 0.5) * cell; tz = (j + 0.5) * cell; } } }
out.grove = { x: tx, z: tz, crown: +best.toFixed(2) };
h.brush(0, { kind: 4, x: tx, z: tz, r: 14, s: 3.0, mode: 3, last: -1 });
await h.run(240); h.clearBrushes(); await h.run(30);
{ const E = await h.read('E'), X = await h.read('X'); const k = cellOf(tx, tz) * 4; out.lifted = { mark: +E[k + 2].toFixed(2), crown: +X[k + 1].toFixed(2) }; }
want('a lift held 8 s leaves the trees standing (its mark stops under a half, the crowns are whole)', out.lifted.mark > 0.3 && out.lifted.mark <= 0.46 && out.lifted.crown > best * 0.8, out.lifted);
h.brush(0, { kind: 4, x: tx, z: tz, r: 14, s: 5.5, mode: 3, last: 1 });
await h.run(120); h.clearBrushes(); await h.run(10);
{ const E = await h.read('E'), X = await h.read('X'); const k = cellOf(tx, tz) * 4; out.crushed = { mark: +E[k + 2].toFixed(2), crown: +X[k + 1].toFixed(2) }; }
want('heavy gravity fells them', out.crushed.mark > 0.9 && out.crushed.crown < 0.3, out.crushed);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
