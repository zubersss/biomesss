// A simulated phone built from what the real one did on the benchmark's ladder (build 15):
//   - its GPU has a handful of clock levels; it steps up when the GPU is busy for more than about 75 % of the
//     frame and down when it is busy for less than about 50 %; so finish times sit on a plateau whatever the load;
//   - frames come late when the page's work and the GPU's together take more than about 31 ms (the GPU alone:
//     busy for more than about 90 % of the frame);
//   - when warm, its top clock is capped (to about half after nine minutes).
// Checks that the governor is not fooled by the plateau, respects the ceiling, follows the heat, and leaves the
// GPU knobs alone when the page is what is slow. Run: node tools/tests/governor.test.mjs [-v]
import { Governor } from '../../src/core/governor.js';

const LEVELS = [0.31, 0.35, 0.42, 0.47, 0.53, 0.62, 0.73, 0.89, 1.0];
class Phone {
  constructor() { this.level = 3; this.top = LEVELS.length - 1; this.hold = 0; }
  frame(W, js, rnd) {
    if (this.level > this.top) this.level = this.top;
    const f = LEVELS[this.level];
    const busy = W / f * (1 + (rnd() - 0.5) * 0.06), util = busy / 33.333;
    if (this.hold > 0) this.hold--;
    else if (util > 0.75 && this.level < this.top) { this.level++; this.hold = 6; }
    else if (util < 0.5 && this.level > 0) { this.level--; this.hold = 6; }
    const total = js + busy + 7 + rnd() * 1.5;                        // 7 ms: queueing and the late "finished" signal
    const over = js + busy - (31.5 + rnd() * 2), late = over > 0;
    return { busy, total, interval: late ? 33.333 + 16.667 * Math.max(1, Math.ceil(over / 16.667)) : 33.333, refMs: 0.52 / f * (1 + (rnd() - 0.5) * 0.15) };
  }
}

function run({ name, frames, cap, extra = 0, js = 1.5, heat = -1, bursts = 0, hiccups = 0, stopwatch = true, expect }) {
  const log = [];
  const g = new Governor({ cap, onChange: (k, from, to, why, info) => log.push(`${g.frame}: ${k.name} ${from}->${to} ${why}  [work ${g.work.toFixed(1)} cap ${g.cap.toFixed(1)} clock ${g.clock.toFixed(2)} busy ${Math.round(g.util * 100)}%]`) });
  const scale = [1.0, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5];
  const st = { res: 0, particles: 0, sim: 0 };
  g.addKnob({ name: 'simulation', kind: 'work', levels: 3, level: 1, loss: [0.6, 10], gain: 1.5, apply: l => (st.sim = l) });
  g.addKnob({ name: 'resolution', kind: 'pixels', levels: 7, level: 1, loss: [1, 1.5, 2.5, 4, 6, 9], gain: 0.6, apply: l => (st.res = l) });
  g.addKnob({ name: 'particles', kind: 'work', levels: 3, loss: [3, 6], gain: 0.3, apply: l => (st.particles = l) });
  if (stopwatch) g.setReference(0.52);
  const phone = new Phone();
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let late = 0, lateWarm = 0, changesLate = 0, minCap = 99; const works = [], utils = [];
  for (let f = 0; f < frames; f++) {
    if (heat >= 0) phone.top = Math.round(8 - (8 - heat) * Math.min(1, Math.max(0, (f - 2000) / 4000)));     // the top clock level sinks with the heat
    // work at full clock, as measured on the phone: simulation by level, picture by megapixels, the rest
    let W = [3.5, 1.8, 1.1][st.sim] + 1.35 * 3.0 * scale[st.res] ** 2 + [0.5, 0.3, 0.2][st.particles] + 1.6 + extra;
    // bursts: every second or so, a few frames with a screen full of see-through layers, unless particles are turned down
    if (bursts && f % 37 < 3) W += st.particles >= 1 ? 1 : bursts;
    const r = phone.frame(W, js, rnd);
    if (hiccups && rnd() < hiccups) r.interval = 50;                      // something outside the game
    if (r.interval > 34) { late++; if (f > 400) lateWarm++; }
    if (stopwatch) g.workSample(r.busy, r.refMs);
    const c0 = g.changes;
    g.update(r.interval, js, r.total);
    if (f > frames - 1800 && g.changes !== c0) changesLate++;
    works.push(W); utils.push(r.busy / 33.333); if (g.cap < minCap) minCap = g.cap;
  }
  const tail = a => a.slice(-300).reduce((x, y) => x + y, 0) / 300;
  const res = { name, late, lateWarm, changes: g.changes, changesInLastMinute: changesLate, final: g.describe(), work: +tail(works).toFixed(1), busy: +tail(utils).toFixed(2), cap: +g.cap.toFixed(1), minCap: +minCap.toFixed(1), clock: +g.clock.toFixed(2) };
  const ok = expect(res, st);
  console.log((ok ? 'PASS ' : 'FAIL ') + JSON.stringify(res));
  if (!ok || process.argv.includes('-v')) console.log(log.slice(0, 60).join('\n'));
  return ok;
}

let ok = true;
// 1. The game as it is: must settle within the ceiling, near the top of quality, and then keep still.
ok &= run({ name: 'as built', frames: 4000, expect: (r, st) => r.late === 0 && r.work <= 11 * 0.9 + 0.3 && st.res <= 1 && r.changesInLastMinute <= 2 });
// 2. A heavier scene (4 ms more): gives up the cheap things first, stays under the ceiling, no late frames.
ok &= run({ name: 'heavier scene', frames: 4000, extra: 4, expect: (r, st) => r.late === 0 && r.work <= 11 * 0.9 + 0.3 && r.changesInLastMinute <= 2 });
// 3. Far too heavy: comes down to the floor without being late for long.
ok &= run({ name: 'far too heavy', frames: 3000, extra: 14, expect: r => r.lateWarm <= 20 });
// at the floor for minutes (the prairie of build 44): it must not keep trying the same useless savings over and over
ok &= run({ name: 'at the floor, nothing left', frames: 6000, extra: 9, expect: r => r.changesInLastMinute <= 4 });
// 4. Heat as the real phone showed it: the top clock halves. At the ceiling of 11 the game must still fit.
ok &= run({ name: 'heat, top clock halves', frames: 9000, heat: 4, expect: r => r.lateWarm === 0 && r.busy < 0.82 });
// 5. A hotter phone than the benchmark's (top clock down to 42 %): the ceiling must be learned downward.
ok &= run({ name: 'hotter still', frames: 12000, heat: 0, extra: 1, expect: r => r.lateWarm <= 30 && r.busy < 0.82 && r.minCap < 10 });
// 6. Slow page work: every frame is late, but GPU knobs stay where they are.
ok &= run({ name: 'page-bound', frames: 1500, js: 19, expect: (r, st) => st.res === 1 && st.particles === 0 && st.sim === 1 });
// 8. Bursts that only fewer particles cure: the dearer cure is found, the cheaper ones that cured nothing are put back.
ok &= run({ name: 'bursts', frames: 6000, bursts: 30, expect: (r, st) => st.particles >= 1 && st.res <= 1 && st.sim === 1 && r.late < 120 && r.changesInLastMinute <= 2 });
// 9. Late frames from outside the game that nothing cures (1 in 12): tried, put back, then left alone.
ok &= run({ name: 'hiccups nothing cures', frames: 9000, hiccups: 0.08, expect: (r, st) => st.res <= 1 && st.sim === 1 && st.particles === 0 && r.changes <= 40 });
// 10. A rare hiccup (1 in 300) costs nothing.
ok &= run({ name: 'rare hiccups', frames: 6000, hiccups: 0.0033, expect: (r, st) => st.res === 0 && r.changes <= 4 });
// 7. No stopwatch: the plateau must be recognised from savings that save nothing, not chased to the floor.
ok &= run({ name: 'no stopwatch', frames: 4000, stopwatch: false, expect: (r, st) => st.res < 6 && r.lateWarm <= 2 });
process.exit(ok ? 0 : 1);
