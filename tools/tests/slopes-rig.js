// Slopes that hold and slip (round G3) on the lab: two giant bolts' craters 6 m apart on bare ground (dug capped, as
// the ground state digs them), then four seconds; and a Crushing field's hollow (4 g over 10 m for 4 s), then its edge.
//   steepest  the steepest rise between two cells where a power moved the ground (rise over run; the earth's angle
//             of rest is 0.8)
//   volume    how much the surface changed in all (the slide makes and loses nothing: dug = lip as for one crater)
// Before / after on the same build: add &slopes=0 for the ground before G3.
// node tools/phys.cjs tools/tests/slopes-rig.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/slopes.png --w 640 --h 360
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
if (!world.craters) throw Error('This build digs no craters');
const n = map.n, cell = map.cell, A = cell * cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes();
world.time = 0; world.dt = 1 / 30; world.wind = [0.5, 0.2]; world.rain = 0; world.gust = 0;
await h.run(16);
const H0 = await h.read('H');
world.craters.add(300, 420, 3e7); world.craters.add(306, 420, 3e7);
const look = async () => {
  const H = await h.read('H'), E = await h.read('E');
  let steep = 0, change = 0, dug = 0, bad = 0;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i;
    if (!Number.isFinite(H[k])) bad++;
    if (Math.hypot((i + 0.5) * cell - 304, (j + 0.5) * cell - 420) > 40) continue;
    const d = H[k] - H0[k]; change += d * A; if (d < 0) dug -= d * A;
    for (const m of [k + 1, k + n]) if (E[k * 4 + 1] !== 0 || E[m * 4 + 1] !== 0) steep = Math.max(steep, Math.abs(H[k] - H[m]) / cell);
  }
  return { steepest: +steep.toFixed(3), dug: +dug.toFixed(1), netChange: +change.toFixed(2), bad };
};
await h.run(12);
out.dug = await look();
await h.run(60);
out.twoSecondsOn = await look();
await h.run(60);
out.fourSecondsOn = await look();
h.look(304, 444, 0, 0.5, 16);
await h.shot('two-craters');
// a Crushing field's hollow on bare ground: pressed 4 s, let go, then 4 s
{
  const X = 420, Z = 320, H1 = await h.read('H');
  h.brush(1, { kind: 4, x: X, z: Z, r: 10, s: 4, mode: 1, last: 0 }); await h.run(120); h.clearBrushes();
  const steepAt = async () => { const H = await h.read('H'), E = await h.read('E'); let st = 0, ch = 0;
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (Math.hypot((i + 0.5) * cell - X, (j + 0.5) * cell - Z) > 30) continue;
      ch += (H[k] - H1[k]) * A; for (const m of [k + 1, k + n]) if (E[k * 4 + 1] !== 0 || E[m * 4 + 1] !== 0) st = Math.max(st, Math.abs(H[k] - H[m]) / cell); }
    return { steepest: +st.toFixed(3), change: +ch.toFixed(1) }; };
  out.crushPressed = await steepAt();
  await h.run(120);
  out.crushSettled = await steepAt();
  // (the crush presses its hollow by compaction, not by moving ground: its volume is not held; the slide's is)
  want('the crush\'s hollow slumps to the earth\'s angle (0.8, within 0.1)', out.crushSettled.steepest <= 0.9, out);
  want('and the slide makes and loses nothing (within 2 % of the hollow)', Math.abs(out.crushSettled.change - out.crushPressed.change) <= 0.02 * Math.abs(out.crushPressed.change) + 1, out);
}
want('the walls slump to the earth\'s angle of rest (0.8, within 0.1)', out.fourSecondsOn.steepest <= 0.9, out);
want('nothing made or lost (net change within 2 % of what was dug)', Math.abs(out.fourSecondsOn.netChange) <= 0.02 * out.fourSecondsOn.dug, out);
want('every value a number', !out.fourSecondsOn.bad, out.fourSecondsOn.bad);
out.errors = gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
