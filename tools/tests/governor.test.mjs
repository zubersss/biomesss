// Simulated phone: checks that the governor finds a steady state, reacts to heat, and puts back useless savings.
// Run: node tools/tests/governor.test.mjs
import { Governor } from '../../src/core/governor.js';

function run({ name, frames, model, expect }) {
  const log = [];
  const g = new Governor({ limit: 28.5, budget: 25, comfort: 21, onChange: (k, from, to, why, info) => log.push(`${g.frame}: ${k.name} ${from}->${to} ${why}${info ? ' ' + JSON.stringify(info) : ''}`) });
  const scale = [1.0, 0.9, 0.8, 0.7, 0.6, 0.5];
  const st = { res: 0, clouds: 0, particles: 0, sim: 0 };
  g.addKnob({ name: 'resolution', kind: 'pixels', levels: 6, loss: [1, 1.5, 2.5, 4, 6], apply: l => (st.res = l) });
  g.addKnob({ name: 'clouds', kind: 'pixels', levels: 3, loss: [2, 5], apply: l => (st.clouds = l) });
  g.addKnob({ name: 'particles', kind: 'work', levels: 3, loss: [3, 7], apply: l => (st.particles = l) });
  g.addKnob({ name: 'sim', kind: 'work', levels: 3, loss: [8, 12], apply: l => (st.sim = l) });
  let late = 0, lateAfterWarm = 0, seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const totals = [];
  for (let f = 0; f < frames; f++) {
    const m = model(f, st, scale, rnd);
    const total = m.js + m.gpu;
    // a frame that is not finished in time takes a whole extra refresh (or more)
    const interval = total <= 31 ? 33.333 : 33.333 + 16.667 * Math.ceil((total - 31) / 16.667);
    if (interval > 34) { late++; if (f > 600) lateAfterWarm++; }
    g.update(interval, m.js, total);
    totals.push(total);
  }
  const tail = totals.slice(-300); const avg = tail.reduce((a, b) => a + b, 0) / tail.length;
  const res = { name, late, lateAfterWarm, changes: g.changes, final: g.describe(), tailAvg: +avg.toFixed(1) };
  const ok = expect(res, st);
  console.log((ok ? 'PASS ' : 'FAIL ') + JSON.stringify(res));
  if (!ok || process.argv.includes('-v')) console.log(log.slice(0, 60).join('\n'));
  return ok;
}

const pixelModel = heat => (f, st, scale, rnd) => {
  const h = heat ? 1 + 0.35 * Math.min(1, Math.max(0, (f - 3000) / 6000)) : 1;   // phone warms from frame 3000
  const px = scale[st.res] ** 2;
  const gpu = h * (4 + 14 * px + [5, 3, 1.5][st.clouds] * px + [3, 2, 1][st.particles] + [4, 2.5, 1.5][st.sim]) + rnd() * 1.2;
  return { js: 3 + rnd() * 0.6, gpu };
};
let ok = true;
// 1. Starts too heavy: must come down fast and then stay without late frames.
ok &= run({ name: 'heavy start', frames: 3000, model: pixelModel(false), expect: r => r.lateAfterWarm === 0 && r.tailAvg < 26 && r.tailAvg > 17 });
// 2. Heat: cost grows 35% over five minutes; no more than a handful of late frames on the way down.
ok &= run({ name: 'heat', frames: 12000, model: pixelModel(true), expect: r => r.lateAfterWarm <= 3 && r.tailAvg < 26 });
// 3. Cost that pixels cannot cure (work-bound): resolution must be put back, work knobs must go down.
ok &= run({ name: 'work-bound', frames: 3000,
  model: (f, st, scale, rnd) => ({ js: 3, gpu: 6 + 2 * scale[st.res] ** 2 + [14, 8, 4][st.particles] + [8, 5, 3][st.sim] + rnd() }),
  expect: (r, st) => st.particles > 0 && r.lateAfterWarm === 0 });
// 4. Slow page work: GPU knobs must stay where they are.
ok &= run({ name: 'page-bound', frames: 1500,
  model: (f, st, scale, rnd) => ({ js: 19 + rnd(), gpu: 8 + 3 * scale[st.res] ** 2 }),
  expect: (r, st) => st.res === 0 && st.clouds === 0 && st.particles === 0 && st.sim === 0 });
// 5. Light load: must climb back to full quality and sit there.
ok &= run({ name: 'light', frames: 3000,
  model: (f, st, scale, rnd) => ({ js: 2.5, gpu: 3 + 8 * scale[st.res] ** 2 + [3, 2, 1][st.clouds] + rnd() }),
  expect: (r, st) => st.res === 0 && st.clouds === 0 && r.late === 0 });
process.exit(ok ? 0 : 1);
