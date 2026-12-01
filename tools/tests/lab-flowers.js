// Flowers and the powers, on the lab's meadow (around 200, 540): a breeze leaves the petals on, a storm strips
// them (and they fly), a touch of heat wilts, fire chars, water brings the wilted back, cold frosts, a lift and
// a crush tear petals off. Run: node tools/phys.cjs tools/tests/lab-flowers.js --url "?place=lab&nogov&look=desert"
const n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
// mean of petals / scorch / frost over the flower cells within r of a spot
const at = async (x, z, r) => { const B = await h.read('B'); let c = 0, p = 0, s = 0, f = 0, grow = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const dx = (i + 0.5) * cell - x, dz = (j + 0.5) * cell - z; if (dx * dx + dz * dz > r * r) continue; const k = (j * n + i) * 4; if (B[k] <= 0.004) continue; c++; grow += B[k]; p += B[k + 1]; s += B[k + 2]; f += B[k + 3]; }
  return { cells: c, grow: +(grow / Math.max(c, 1)).toFixed(3), petals: +(p / Math.max(c, 1)).toFixed(3), scorch: +(s / Math.max(c, 1)).toFixed(3), frost: +(f / Math.max(c, 1)).toFixed(3) }; };
const petalsInAir = () => g.engine.sim.census[11];
await h.stand(200, 596, 0, 0.32, 9);
await h.run(40);
out.start = await at(200, 540, 60); want('the meadow grows flowers with all their petals', out.start.cells > 500 && out.start.petals > 0.99 && out.start.scorch === 0, out.start);
await h.shot('1-calm');
// ---- a breeze: they sway and keep their petals
h.brush(0, { kind: 1, x: 200, z: 560, r: 40, s: 7, mode: 0, dx: 1, dz: 0, last: 0.1 });
await h.run(150);
out.breeze = await at(200, 560, 18); want('a breeze leaves the petals on', out.breeze.petals > 0.99, out.breeze);
await h.shot('2-breeze');
// ---- a storm: the petals are torn off and fly
h.brush(0, { kind: 1, x: 200, z: 560, r: 40, s: 38, mode: 0, dx: 1, dz: 0, last: 1 });
await h.run(20); await h.show(3); await h.run(8); await h.show(3);
out.flying = petalsInAir(); await h.shot('3-storm');
await h.run(150);
out.storm = await at(200, 560, 18); out.beside = await at(200, 480, 18);
want('a storm strips the petals where it blows', out.storm.petals < 0.1, out.storm);
want('... and not beside it', out.beside.petals > 0.95, out.beside);
want('petals are seen flying', out.flying > 150, out.flying);
h.clearBrushes(); await h.run(30); await h.shot('4-stripped');
// ---- a touch of heat wilts them and sets nothing alight; real heat burns them
h.brush(0, { kind: 2, x: 160, z: 520, r: 14, s: 45, mode: 1, last: 0.04 });
await h.run(240);
{ const S = await h.read('S'); const k = h.cell(160, 520) * 4; out.warm = { temp: +S[k + 1].toFixed(0), fire: +S[k + 3].toFixed(2), ...(await at(160, 520, 6)) }; }
want('a touch of heat warms and wilts, without fire', out.warm.fire < 0.02 && out.warm.temp > 60 && out.warm.temp < 280 && out.warm.scorch > 0.15 && out.warm.scorch <= 0.5, out.warm);
h.clearBrushes(); await h.run(60);
// water brings the wilted back
h.brush(0, { kind: 3, x: 160, z: 520, r: 14, s: 0.02, mode: 0, last: 0.3 });
await h.run(300); h.clearBrushes(); await h.run(450);
out.watered = await at(160, 520, 6); want('watered, the wilted recover', out.watered.scorch < out.warm.scorch * 0.5, out.watered);
// ---- cold: a touch of the ice power frosts them; they thaw afterwards
h.brush(0, { kind: 5, x: 200, z: 500, r: 16, s: 0.0006, mode: 0.08, last: 0.1 });
await h.run(200);
out.frosted = await at(200, 500, 7); want('a power\'s cold frosts them', out.frosted.frost > 0.5, out.frosted);
await h.shot('6-frost');
h.clearBrushes(); await h.run(600);
out.thawed = await at(200, 500, 7); want('... and they thaw', out.thawed.frost < out.frosted.frost * 0.5, out.thawed);
// ---- gravity: a lift pulls the petals up, a crush bursts them
h.brush(0, { kind: 4, x: 150, z: 570, r: 14, s: 2.4, mode: 3, last: -1 });
await h.run(40); await h.shot('7-lift'); await h.run(50); h.clearBrushes();
out.lifted = await at(150, 570, 6); want('a lift tears the petals off', out.lifted.petals < 0.3, out.lifted);
h.brush(0, { kind: 4, x: 250, z: 570, r: 14, s: 5.0, mode: 3, last: 1 });
await h.run(60); h.clearBrushes(); await h.run(20);
out.crushed = await at(250, 570, 6); want('a crush bursts them', out.crushed.petals < 0.3, out.crushed);
{ const E = await h.read('E'); out.crushedFlat = +E[h.cell(250, 570) * 4 + 2].toFixed(2); }
await h.stand(200, 600, 0, 0.5, 14); await h.run(8); await h.shot('8-after');
// ---- left alone they grow their petals back
await h.run(900);
out.regrown = await at(200, 560, 18); want('left alone, petals grow back', out.regrown.petals > out.storm.petals + 0.25, out.regrown);
// ---- fire, last of all (it spreads over the whole meadow): it chars them and takes their petals; the petals in the air burn up
await h.stand(200, 596, 0, 0.32, 9);
h.brush(0, { kind: 2, x: 200, z: 560, r: 14, s: 2500, mode: 1, last: 1 });
await h.run(60); await h.shot('5-fire'); await h.run(120); h.clearBrushes(); await h.run(240);
out.burnt = await at(200, 560, 6); want('fire chars them and takes their petals', out.burnt.scorch > 0.8 && out.burnt.petals < 0.1, out.burnt);
await h.shot('9-burnt');
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
