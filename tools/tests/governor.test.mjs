// A simulated phone that behaves like the real one in the first benchmark: it clocks its GPU down when the load
// is light (so the finish time sits on a plateau), and its top clock drops when it is warm.
// Checks that the governor is not fooled by the plateau, finds the ceiling, follows the heat, and leaves the GPU
// knobs alone when the page is what is slow. Run: node tools/tests/governor.test.mjs [-v]
import { Governor } from '../../src/core/governor.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
class Phone {
  constructor() { this.f = 0.3; this.fmax = 1; }
  frame(W, js, rnd) {
    const want = clamp(W / (0.44 * 33.333), 0.3, this.fmax);          // the phone's own rule: busy for about 44 % of the frame
    this.f = Math.min(this.fmax, this.f + clamp(want - this.f, -0.04, 0.10));
    const busy = W / this.f * (1 + (rnd() - 0.5) * 0.06);
    const total = js + busy + 7 + rnd() * 1.5;                        // 7 ms: queueing and the late "finished" signal
    const interval = total <= 34.5 ? 33.333 : 33.333 + 16.667 * Math.ceil((total - 34.5) / 16.667);
    return { busy, total, interval, refMs: 0.6 / this.f * (1 + (rnd() - 0.5) * 0.1) };
  }
}

function run({ name, frames, cap, extra = 0, js = 1, heat = false, stopwatch = true, expect }) {
  const log = [];
  const g = new Governor({ cap, onChange: (k, from, to, why, info) => log.push(`${g.frame}: ${k.name} ${from}->${to} ${why}${info ? ' ' + JSON.stringify(info) : ''}`) });
  const scale = [1.0, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5];
  const st = { res: 0, particles: 0, sim: 0 };
  g.addKnob({ name: 'resolution', kind: 'pixels', levels: 7, level: 2, loss: [1, 1.5, 2.5, 4, 6, 9], gain: 0.5, apply: l => (st.res = l) });
  g.addKnob({ name: 'particles', kind: 'work', levels: 3, loss: [3, 6], gain: 0.4, apply: l => (st.particles = l) });
  g.addKnob({ name: 'simulation', kind: 'work', levels: 3, loss: [7, 10], gain: 1.3, apply: l => (st.sim = l) });
  if (stopwatch) g.setReference(0.6);
  const phone = new Phone();
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let late = 0, lateWarm = 0; const works = [], utils = [];
  for (let f = 0; f < frames; f++) {
    if (heat) phone.fmax = 1 - 0.45 * clamp((f - 2000) / 4000, 0, 1);
    const W = 2 + 4 * scale[st.res] ** 2 + [1.0, 0.6, 0.3][st.particles] + [4.2, 2.9, 1.2][st.sim] + extra;
    const r = phone.frame(W, js, rnd);
    if (r.interval > 34) { late++; if (f > 400) lateWarm++; }
    if (stopwatch) g.workSample(r.busy, r.refMs);
    g.update(r.interval, js, r.total);
    works.push(W); utils.push(r.busy / 33.333);
  }
  const tail = a => a.slice(-300).reduce((x, y) => x + y, 0) / 300;
  const res = { name, late, lateWarm, changes: g.changes, final: g.describe(), work: +tail(works).toFixed(1), util: +tail(utils).toFixed(2), cap: +g.cap.toFixed(1), clock: +g.clock.toFixed(2) };
  const ok = expect(res, st);
  console.log((ok ? 'PASS ' : 'FAIL ') + JSON.stringify(res));
  if (!ok || process.argv.includes('-v')) console.log(log.slice(0, 50).join('\n'));
  return ok;
}

let ok = true;
// 1. Light load on the plateau: must not give quality away; must climb to the best the ceiling allows and stay.
ok &= run({ name: 'plateau, roomy ceiling', frames: 3000, cap: 20, expect: (r, st) => st.res === 0 && st.particles === 0 && st.sim === 0 && r.late === 0 });
// 2. Ceiling guessed low: settles just under it, well above the floor, no flapping.
ok &= run({ name: 'plateau, cautious ceiling', frames: 3000, cap: 11, expect: (r, st) => r.work <= 11 * 0.9 + 0.2 && r.work > 7 && st.sim === 0 && r.late === 0 && r.changes < 12 });
// 3. Far too heavy: finds the real ceiling from the GPU running out of clock, and stops being late.
ok &= run({ name: 'too heavy', frames: 3000, cap: 30, extra: 16, expect: r => r.lateWarm <= 2 && r.util < 0.63 });
// 4. Heat: the top clock falls by 45 % over two minutes; quality follows it down with hardly a late frame.
ok &= run({ name: 'heat', frames: 9000, cap: 20, extra: 4, heat: true, expect: r => r.lateWarm <= 3 && r.util < 0.6 });
// 5. Slow page work: GPU knobs stay where they are.
ok &= run({ name: 'page-bound', frames: 1500, cap: 20, js: 19, expect: (r, st) => st.res <= 2 && st.particles === 0 && st.sim === 0 });
// 6. No stopwatch: the plateau must be recognised from savings that save nothing, not chased to the floor.
ok &= run({ name: 'no stopwatch', frames: 4000, cap: 20, stopwatch: false, extra: 6, expect: (r, st) => st.sim < 2 && st.res < 6 && r.lateWarm <= 2 });
process.exit(ok ? 0 : 1);
