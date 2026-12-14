// A trodden path in snow (physics round F6), on the lab's snowy hill: a foot put down on snow 0.3-0.9 m deep makes a
// print 0.3 of the snow's depth (a boot packs it from 350 to 500 kg/m3; until F6 0.6), a second step on the same spot
// makes it no deeper (the packed snow bears the boot), and the probe reads the print under the player's feet back
// (pr[54]) for the player's going and the feet's sinking. And a walk of 3 m straight through fresh snow (the review of
// F6): the probe reads the print where the NEXT foot comes down, so a walker never reads its own fresh prints as a path
// (pr[54] stays under 10% of a stamp's depth all the way).
// node tools/phys.cjs tools/tests/snow-path.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
// Add &pack=0 for round 1's sink. Exits 1 when it fails.
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const sim = g.engine.sim, n = g.map.n, cell = g.map.cell, FC = 0.25, FN = 512, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0; h.clearBrushes();
const L = await h.read('L');
let spot = null;
const snowAt = (x, z) => L[(Math.floor(z / cell) * n + Math.floor(x / cell)) * 4 + 1];
const deep = (x, z) => snowAt(x, z) > 0.3 && snowAt(x, z) < 0.9;
// (and fresh snow beside it for the walk: 3 m along -z, 4 m to the side of the stamped spot)
for (let z = 120; z < 330 && !spot; z += 3) for (let x = 300; x < 470 && !spot; x += 3) if (deep(x, z) && deep(x + 4, z + 2) && deep(x + 4, z) && deep(x + 4, z - 2)) spot = { x, z, snow: snowAt(x, z) };
if (!spot) throw Error('no snow 0.3-0.9 m deep');
await h.stand(spot.x, spot.z + 2, 0, 0.6, 6); g.world.footX = g.world.footZ = -1e4; g.world.footDown = 0; await h.run(2);
const fineAt = (Fi, x, z) => { const cx = Math.floor(x / FC), cz = Math.floor(z / FC); return ((((cz % FN) + FN) % FN) * FN + (((cx % FN) + FN) % FN)) * 4; };
const step = async () => { g.player.onGround = true; g.world.footX = spot.x + 0.05; g.world.footZ = spot.z + 0.05; g.world.footDown = 1; g.world.footYaw = 0; await h.run(1); g.world.footDown = 0; g.world.footX = g.world.footZ = -1e4; await h.run(1); return (await h.read('Fi'))[fineAt(null, spot.x + 0.05, spot.z + 0.05)]; };
const snowNow = async () => { const l = await h.read('L'); const fx = (spot.x + 0.05) / cell - 0.5, fz = (spot.z + 0.05) / cell - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, at = (a, b) => l[((j + b) * n + i + a) * 4 + 1]; return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v; };
// (the snow is held still for the steps: on the hill's flank it slides in by centimetres a step)
sim.off.add('sand and snow');
// the walk, as main.js puts the feet down (the same stride, sides and next foot), at 1.2 m/s, facing -z (yaw 0)
{ const x0 = spot.x + 4, z0 = spot.z + 1.5, p = g.player, w = g.world; let stride = 0, last = -1, most = 0, deepest = 0;
  p.yaw = 0; p.onGround = true;
  for (let f = 0; f < 80; f++) {
    stride = f * 1.2 / 30; p.x = x0; p.z = z0 - stride; p.stride = stride;
    const stepNo = Math.floor(stride / 0.72), side = (stepNo & 1) ? 0.11 : -0.11, ahead = 0.72 - (stride - stepNo * 0.72), ns = (stepNo & 1) ? -0.11 : 0.11;
    w.footX = p.x + side; w.footZ = p.z; w.footYaw = 0; w.footDown = stepNo !== last ? 1 : 0; last = stepNo;
    w.nextFootX = p.x + ns; w.nextFootZ = p.z - ahead;
    await h.run(1);
    if (f > 6) most = Math.max(most, sim.probe[54] || 0);
  }
  w.footDown = 0; w.footX = w.footZ = -1e4; await h.run(2);
  // (the stamps the walk left: the deepest print along its line; and, as a control, the next foot set on it: the
  // probe must read it, or a zero above would prove nothing)
  const Fi = await h.read('Fi'); let at = null;
  for (let d = 0; d < 3.2; d += 0.05) for (const sx of [-0.11, 0.11]) { const v = Fi[fineAt(null, x0 + sx, z0 - d)]; if (v > deepest) { deepest = v; at = [x0 + sx, z0 - d]; } }
  if (at) { w.nextFootX = at[0]; w.nextFootZ = at[1]; await h.run(6); await new Promise(r => setTimeout(r, 100)); await h.run(2); }
  const control = sim.probe[54] || 0; w.nextFootX = w.nextFootZ = undefined;
  out.walk = { most: +most.toFixed(4), stamp: +deepest.toFixed(4), control: +control.toFixed(4), snow: +snowAt(x0, z0).toFixed(3) }; }
const s0 = await snowNow(); const first = await step(); const s1 = await snowNow(); const second = await step(); const s2 = await snowNow();
out.snowAt = [s0, s1, s2].map(v => +v.toFixed(4));
sim.off.delete('sand and snow');
// the probe: the player on the print
g.player.x = spot.x + 0.05; g.player.z = spot.z + 0.05; sim.probePoints[0] = g.player.x; sim.probePoints[1] = g.player.z;
await h.run(6); await new Promise(r => setTimeout(r, 100)); await h.run(2);
out.spot = { x: spot.x, z: spot.z, snow: +spot.snow.toFixed(3) };
out.first = +first.toFixed(4); out.second = +second.toFixed(4); out.expect = +(Math.min(0.3 * s0, 0.35) + 0.005).toFixed(4);      // (and the earth's 5 mm under it)
out.probe = +(sim.probe[54] || 0).toFixed(4);
want('the first step sinks 0.3 of the snow (within 15%)', Math.abs(out.first / out.expect - 1) < 0.15, out);
want('a second step on the packed snow makes it no deeper', out.second <= out.first + 1e-4, out);
want('walking through fresh snow, the next foot reads under 10% of a stamp', out.walk.stamp > 0.02 && Math.abs(out.walk.control / out.walk.stamp - 1) < 0.2 && out.walk.most < 0.1 * out.walk.stamp, out.walk);
want('the probe reads the print under the feet (within 20%)', Math.abs(out.probe / out.first - 1) < 0.2, out);
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
