// A simulated phone built from what the real one did on the benchmark's ladder (build 15) and the Quick check of
// build 222:
//   - its GPU has a handful of clock levels; it steps up when the GPU is busy for more than about 75 % of the
//     frame and down when it is busy for less than about 50 %; so finish times sit on a plateau whatever the load;
//   - frames come late when the page's work and the GPU's together take more than about 31 ms (the GPU alone:
//     busy for more than about 90 % of the frame);
//   - when warm, its top clock is capped (to about half after nine minutes).
// The governor steers the game's real knob table (src/core/knobs.js) on a stub engine.
// Checks that the governor is not fooled by the plateau, respects the ceiling, follows the heat, leaves the GPU knobs
// alone when the page is what is slow, is not fooled by a power slowing its reference stage, jumps out of a big
// overload, judges trials in flight, and remembers levels per place.
// Run: node tools/tests/governor.test.mjs [-v]      (GOVERNOR=<path> runs it against another governor module)
import { addKnobs, memoryAllowed, KNOBS_VERSION } from '../../src/core/knobs.js';
import { RES_STEPS } from '../../src/gpu/engine.js';
const { Governor } = await import(process.env.GOVERNOR || '../../src/core/governor.js');

const LEVELS = [0.31, 0.35, 0.42, 0.47, 0.53, 0.62, 0.73, 0.89, 1.0];
class Phone {
  // stage: the reference stage's time at full clock (ms); q: the timer's step (ms; 0: exact)
  constructor(lag = 1, stage = 0.52, q = 0) { this.level = 3; this.top = LEVELS.length - 1; this.hold = 0; this.lag = lag; this.hot = 0; this.stage = stage; this.q = q; }
  frame(W, js, rnd, refMul = 1, refBusy = 'grow') {
    if (this.level > this.top) this.level = this.top;
    const f = LEVELS[this.level];
    let busy = W / f * (1 + (rnd() - 0.5) * 0.06);
    const refMs = this.stage / f * (1 + (rnd() - 0.5) * 0.15);
    if (refMul !== 1 && refBusy === 'grow') busy += refMs * (refMul - 1);      // the slowed stage is part of the GPU's work
    const util = busy / 33.333;
    if (this.hold > 0) this.hold--;
    else if (util > 0.75 && this.level < this.top) { if (++this.hot >= this.lag) { this.level++; this.hold = 6; this.hot = 0; } }
    else if (util < 0.5 && this.level > 0) { this.level--; this.hold = 6; this.hot = 0; }
    else this.hot = 0;
    const total = js + busy + 7 + rnd() * 1.5;                        // 7 ms: queueing and the late "finished" signal
    const over = js + busy - (31.5 + rnd() * 2), late = over > 0;
    let read = refMs * refMul;
    if (this.q) { const qn = Math.round(this.q * 1e6), b = Math.floor(rnd() * 50 * qn), d = Math.round(read * 1e6); read = (Math.floor((b + d) / qn) - Math.floor(b / qn)) * qn / 1e6; }
    read = Math.fround(read);     // (the game's readings are float32: GpuTimer.ms)
    return { busy, total, interval: late ? 33.333 + 16.667 * Math.max(1, Math.ceil(over / 16.667)) : 33.333, refMs: read };
  }
}

// The engine as the knobs see it: only the properties they set.
function stubEngine(resLevel) {
  return { resLevel, setResolution(l) { this.resLevel = Math.max(0, Math.min(RES_STEPS.length - 1, l)); },
    sim: { maxParticles: 1 << 16, particleCount: 1 << 16, sched: 1, setSchedule(l) { this.sched = l; } },
    cloudQuality: 0, plants: { count: 1 }, plantReach: 1, treeLetGo: 1, landDetail: 1, groveReach: 1, farFolk: 0, farShape: 1 };
}
// Work at full clock, as measured on the phone: simulation by level, picture by megapixels, the rest. The knobs added
// since build 15 (clouds, plants, far) cost a little each.
const CLOUDS = [0.3, 0.2, 0.15, 0.1], PLANTS = [0.3, 0.22, 0.17, 0.14], FAR = [0.3, 0.2, 0.15, 0.12];
const lv = (g, n) => { const k = g.knob(n); return k ? k.level : 0; };
function baseWork(g, e, extra) {
  const s = RES_STEPS[e.resLevel];
  return [3.5, 1.8, 1.1][lv(g, 'simulation')] + 1.35 * 3.0 * s * s + [0.5, 0.3, 0.2][lv(g, 'particles')] + 1.6 + extra +
    CLOUDS[lv(g, 'clouds')] + PLANTS[lv(g, 'plants')] + FAR[lv(g, 'far')];
}

function run({ name, frames, cap, extra = 0, js = 1.5, heat = -1, bursts = 0, hiccups = 0, stopwatch = true, res0 = 1, lag = 1,
  model = null, refMul = null, refBusy = 'grow', ctx = null, watch = null, stage = 0.52, q = 0, portal = false, expect }) {
  const log = [];
  const g = new Governor({ cap, onChange: (k, from, to, why, info) => {
    log.push(`${g.frame}: ${k.name} ${from}->${to} ${why}${info ? ' ' + JSON.stringify(info) : ''}  [work ${g.work.toFixed(1)} cap ${g.cap.toFixed(1)} clock ${(+g.clock).toFixed(2)} busy ${Math.round(g.util * 100)}%]`);
    if (watch && watch.change) watch.change(g, k, from, to, why, info);
  } });
  const e = stubEngine(res0);
  if (portal) e.portal = { scale: 0.75, coarse: 2, seen: false };
  addKnobs(g, e, { resSteps: RES_STEPS });
  if (ctx && g.setContextSource) g.setContextSource(c => ctx(g.frame, c));
  if (stopwatch) g.setReference(stage);
  const phone = new Phone(lag, stage, q);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let late = 0, lateWarm = 0, changesLate = 0, minCap = 99; const works = [], utils = [];
  for (let f = 0; f < frames; f++) {
    if (heat >= 0) phone.top = Math.round(8 - (8 - heat) * Math.min(1, Math.max(0, (f - 2000) / 4000)));     // the top clock level sinks with the heat
    let W = model ? model(g, e, f) : baseWork(g, e, extra);
    // bursts: every second or so, a few frames with a screen full of see-through layers, unless particles are turned down
    if (bursts && f % 37 < 3) W += lv(g, 'particles') >= 1 ? 1 : bursts;
    const r = phone.frame(W, js, rnd, refMul ? refMul(f) : 1, refBusy);
    if (hiccups && rnd() < hiccups) r.interval = 50;                      // something outside the game
    if (r.interval > 34) { late++; if (f > 400) lateWarm++; }
    if (stopwatch) g.workSample(r.busy, r.refMs);
    const c0 = g.changes;
    g.update(r.interval, js, r.total);
    if (watch && watch.frame) watch.frame(g, f, W);
    if (f > frames - 1800 && g.changes !== c0) changesLate++;
    works.push(W); utils.push(r.busy / 33.333); if (g.cap < minCap) minCap = g.cap;
  }
  const tail = a => a.slice(-300).reduce((x, y) => x + y, 0) / 300;
  const st = { res: e.resLevel, particles: lv(g, 'particles'), sim: lv(g, 'simulation'), clouds: lv(g, 'clouds'), plants: lv(g, 'plants'), far: lv(g, 'far'), portals: lv(g, 'portals') };
  const res = { name, late, lateWarm, changes: g.changes, changesInLastMinute: changesLate, final: g.describe(), work: +tail(works).toFixed(1), busy: +tail(utils).toFixed(2), cap: +g.cap.toFixed(1), minCap: +minCap.toFixed(1), clock: +(+g.clock).toFixed(2) };
  if (watch && watch.result) Object.assign(res, watch.result());
  const ok = expect(res, st, g);
  console.log((ok ? 'PASS ' : 'FAIL ') + JSON.stringify(res));
  if (!ok || process.argv.includes('-v')) console.log(log.slice(0, 80).join('\n'));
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
ok &= run({ name: 'page-bound', frames: 1500, js: 19, expect: (r, st) => st.res === 1 && st.particles === 0 && st.sim === 1 && st.clouds === 0 && st.far === 0 });
// 8. Bursts that only fewer particles cure: the dearer cure is found, the cheaper ones that cured nothing are put back.
ok &= run({ name: 'bursts', frames: 6000, bursts: 30, expect: (r, st) => st.particles >= 1 && st.res <= 1 && st.sim === 1 && r.late < 120 && r.changesInLastMinute <= 2 });
// 9. Late frames from outside the game that nothing cures (1 in 12): tried, put back, then left alone.
ok &= run({ name: 'hiccups nothing cures', frames: 9000, hiccups: 0.08, expect: (r, st) => st.res <= 1 && st.sim === 1 && st.particles === 0 && r.changes <= 50 });
// 10. A rare hiccup (1 in 300) costs nothing.
ok &= run({ name: 'rare hiccups', frames: 6000, hiccups: 0.0033, expect: (r, st) => st.res === 0 && r.changes <= 4 });
// 7. No stopwatch: the plateau must be recognised from savings that save nothing, not chased to the floor.
ok &= run({ name: 'no stopwatch', frames: 4000, stopwatch: false, expect: (r, st) => st.res < 6 && r.lateWarm <= 2 });

// 12. A doorway of space in view, its view through costing 2.4 ms at full size (1.1 at the smaller, 0 as a swirl), on a
// scene already near the ceiling: the view is shed (smaller, or a swirl) and nothing is late for long. With no doorway
// in view the same scene leaves the knob alone (its steps would save nothing).
{
  const PV = [2.4, 1.1, 0];
  const pv = seen => (g, e) => { e.portal.seen = seen; return baseWork(g, e, 2.5) + (seen && e.portal.scale > 0 ? PV[lv(g, 'portals')] : 0); };
  // (and shed first: the first step the governor keeps is the view's)
  let first = null;
  ok &= run({ name: 'a doorway in view', frames: 4000, portal: true, ctx: () => {}, model: pv(true),
    watch: { change(g, k, from, to, why) { if (!first && why === 'kept') first = k.name; }, result: () => ({ firstKept: first }) },
    expect: (r, st) => st.portals >= 1 && r.firstKept === 'portals' && r.lateWarm <= 5 && r.changesInLastMinute <= 2 });
  ok &= run({ name: 'no doorway in view', frames: 4000, portal: true, ctx: () => {}, model: pv(false), expect: (r, st) => st.portals === 0 && r.lateWarm <= 5 });
}

// ---- what the phone showed in build 222 (findings gov-1, gov-3, gov-5, gov-6, gov-8, cpu-4)
// 11. The time power slows the reference stage 2.3 times for 6 s while the rest of the GPU's work is unchanged (as the
// Quick check showed: 'clock 30 %, busy 69 %'): no step up, the ceiling unchanged, nothing learned. (With the slowed
// stage's time added to busy, the frame really did get heavier: steps down may come, but never a step up.)
for (const refBusy of ['grow', 'same']) {
  let t0 = -1, cap0 = 0, gains0 = '', ups = 0, startedIn = 0;
  const gains = g => g.knobs.map(k => k.name + Array.from(k.gainMs).map(v => v.toFixed(3)).join(',') + Array.from(k.gainKnown).join('')).join(' ');
  ok &= run({ name: 'time power slows the reference (busy ' + refBusy + ')', frames: 3600, extra: 4, refBusy,
    refMul: f => (t0 >= 0 && f >= t0 && f < t0 + 180 ? 2.3 : 1),
    watch: {
      frame(g, f) { if (t0 < 0 && f >= 3000 && !g.trial) { t0 = f + 1; cap0 = g.cap; gains0 = gains(g); } if (t0 >= 0 && f === t0 + 230) { this.capAfter = g.cap; this.gainsSame = gains(g) === gains0; } },
      change(g, k, from, to, why) { if (t0 >= 0 && g.frame >= t0 && g.frame < t0 + 230 && why !== 'kept' && !/put back|did not fit/.test(why)) { startedIn++; if (to < from) ups++; } },
      result() { return { stepsUp: ups, trialsBegun: startedIn, capBefore: +cap0.toFixed(2), capAfter: +this.capAfter.toFixed(2), learnedNothing: this.gainsSame }; },
    },
    expect: r => r.stepsUp === 0 && r.capAfter === r.capBefore && (r.learnedNothing || refBusy === 'grow') && r.lateWarm === 0 });
}
// 11b. The same on the short reference stage (0.16 ms, 'sim: light') read through a stepped timer, with a power that
// slows it only 1.4-1.6 times (review of gov-knobs: a hold must not be dropped on one timer step and then never come
// back, reading a phantom clock-down that steps quality up). Four start frames each: no step up during the power.
// (x1.4 on 0.1 ms steps may miss one start of four: at half clock the stage reads 0.3, the power makes it 0.42, which
// reads 0.4, and one stray 0.4 among the 4 readings before leaves a rise of 23 %, under the 25 % that starts a hold.
// The base governor misses the same start.)
for (const [mul, q] of (process.env.MULS ? JSON.parse(process.env.MULS) : [[1.4, 0.1], [1.4, 0.065536], [1.6, 0.065536], [2.3, 0.1]])) {
let missed = 0; const allowed = mul < 1.5 && q >= 0.1 ? 1 : 0;
for (const s0 of [3000, 3007, 3013, 3021]) {
  let ups = 0, changes = 0, clk = 0, n = 0;
  ok &= run({ name: `power x${mul} on 0.16 ms, ${(q * 1000).toFixed(1)} us steps, from ${s0}`, frames: 3500, extra: 4, refBusy: 'same', stage: 0.16, q,
    refMul: f => (f >= s0 && f < s0 + 180 ? mul : 1),
    watch: {
      frame(g, f) { if (f >= s0 + 30 && f < s0 + 180) { clk += g.clock; n++; } },
      change(g, k, from, to, why) { if (g.frame >= s0 && g.frame < s0 + 230 && why !== 'kept' && !/put back|did not fit/.test(why)) { changes++; if (to < from) ups++; } },
      result() { return { stepsUp: ups, changesInPower: changes, clockInPower: +(clk / n).toFixed(2) }; },
    },
    expect: r => (r.stepsUp === 0 || ++missed <= allowed) && r.lateWarm === 0 });
}
}
// 11d. A power every minute for 8 minutes (second review of gov-knobs): stage 0.16 ms through 65.5 us (and 0.1 ms)
// timer steps, a power slowing it 1.4-2.3 times for 6 s each minute. Knob changes over the 8 minutes must stay near
// what the same phone shows with no power at all (the hold must keep each power from reading as the phone clocking).
{
  const cases = process.env.EVERY ? JSON.parse(process.env.EVERY) : [[1.4, 0.065536, 4], [1.5, 0.065536, 4], [2.3, 0.065536, 4], [1.5, 0.1, 4], [1.7, 0.065536, 9]];
  const quiet = {};
  for (const [mul, q, extra] of cases) {
    const key = q + '/' + extra;
    if (!(key in quiet)) { quiet[key] = 0; run({ name: `no power, ${(q * 1000).toFixed(1)} us steps, extra ${extra}`, frames: 14400, extra, refBusy: 'same', stage: 0.16, q, expect: r => { quiet[key] = r.changes; return true; } }); }
    let held = 0, inPower = 0;
    ok &= run({ name: `power x${mul} every minute, ${(q * 1000).toFixed(1)} us steps, extra ${extra}`, frames: 14400, extra, refBusy: 'same', stage: 0.16, q,
      refMul: f => (f % 1800 >= 900 && f % 1800 < 1080 ? mul : 1),
      watch: { frame(g, f) { if (f % 1800 >= 920 && f % 1800 < 1080) { inPower++; if (g.heldAt === g.frame - 1) held++; } }, result: () => ({ quietChanges: quiet[key], heldInPower: +(held / inPower).toFixed(2) }) },
      expect: r => r.changes <= r.quietChanges + 12 && r.lateWarm <= 2 });
  }
}
// 11c. The review's exact sequence: at about half clock (0.3 ms on a 0.16 ms stage, 0.1 ms timer), a power slows the
// stage 1.5 times (readings 0.4 or 0.5) while the rest of the work stays flat: held from start to end, the clock kept.
{
  const g = new Governor(); g.enabled = false; g.setReference(0.16);
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 300; i++) { g.workSample(10.3, 0.3); g.update(33.3, 1.5, 25); }
  const clock0 = g.clock; let pattern = '', heldAll = 0;
  for (let i = 0; i < 120; i++) { const r = rnd() < 0.5 ? 0.4 : 0.5; const h0 = g.heldCount; g.workSample(10 + r, r); g.update(33.3, 1.5, 25); const held = g.heldCount > h0; pattern += held ? 'H' : '.'; if (i >= 8 && held) heldAll++; }
  const pass = heldAll >= 110 && Math.abs(g.clock - clock0) < 0.02;
  console.log((pass ? 'PASS ' : 'FAIL ') + JSON.stringify({ name: 'a 1.5x power at half clock on 0.1 ms steps stays held', clockBefore: +clock0.toFixed(3), clockAfter: +g.clock.toFixed(3), heldOf112: heldAll, pattern }));
  ok &= pass;
}
// 12. A fixed 7 ms part of the work that no knob reaches (build 222's picture: about 6-7 ms at the floor does not
// shrink with sharpness): settles under the ceiling without late frames and then keeps still.
ok &= run({ name: 'fixed 7 ms', frames: 6000, res0: 2,
  model: (g, e) => { const s = RES_STEPS[e.resLevel]; return 7 + [1.2, 0.8, 0.5][lv(g, 'simulation')] + 2.0 * 3.0 * s * s + [0.5, 0.3, 0.2][lv(g, 'particles')] + CLOUDS[lv(g, 'clouds')] + PLANTS[lv(g, 'plants')] + FAR[lv(g, 'far')]; },
  expect: r => r.lateWarm === 0 && r.work <= 11 * 0.9 + 0.3 && r.changesInLastMinute <= 2 });
// 13. A knob whose step makes things worse by 0.5 ms (the plants knob on the prairie: shorter grass handed its pixels
// to the dearer ground): tried at most twice in three minutes, and never kept.
{
  let tries = 0;
  ok &= run({ name: 'a knob that saves -0.5 ms', frames: 5445, extra: 9,
    model: (g, e) => baseWork(g, e, 9) - FAR[lv(g, 'far')] + 0.5 * lv(g, 'far'),
    watch: { change(g, k, from, to, why) { if (k.name === 'far' && to > from && why !== 'kept') tries++; }, result: () => ({ farTries: tries }) },
    expect: (r, st) => r.farTries <= 2 && st.far === 0 });
}
// 11b. The same power beginning 3 frames after a trial's step down (inside the frames just after a change, where the
// rest of the work has just fallen): still held. No step up, the ceiling unchanged, and that trial learns no false saving.
for (const refBusy of ['grow', 'same']) {
  let t0 = -1, ups = 0, learnedMax = 0, knob = null, idx = 0;
  ok &= run({ name: 'time power starting just after a step down (busy ' + refBusy + ')', frames: 3600, extra: 4, refBusy,
    model: (g, e, f) => baseWork(g, e, 4 + (f >= 3000 ? 1.2 : 0)),     // (at 3000 the scene gets heavier: a step down begins)
    refMul: f => (t0 >= 0 && f >= t0 && f < t0 + 180 ? 2.3 : 1),
    watch: {
      frame(g, f) {
        // after things settle, force a scene a little heavier so a step down begins; the power starts 3 frames into its trial
        if (t0 < 0 && f >= 3000 && g.trial && g.trial.dir < 0) { t0 = f + 3; knob = g.trial.knob; idx = Math.min(g.trial.from, g.trial.to); this.g0 = knob.gainMs[idx]; this.known0 = knob.gainKnown[idx]; }
      },
      change(g, k, from, to, why, info) {
        if (t0 >= 0 && g.frame >= t0 && g.frame < t0 + 230) {
          if (why !== 'kept' && !/put back|did not fit/.test(why) && to < from) ups++;
          if (info && info.gain !== undefined && info.gain > learnedMax) learnedMax = info.gain;
        }
      },
      result() { return { powerAt: t0, stepsUp: ups, largestSavingLearned: +learnedMax.toFixed(2) }; },
    },
    expect: r => r.powerAt > 0 && r.stepsUp === 0 && r.largestSavingLearned < 1.5 && r.minCap === 11 && r.lateWarm === 0 });
}
// 13b. The same, while the player looks about (turns 40 degrees and back every 60 or 120 frames, so trials are judged
// unsteady): a step that adds work is put back, not kept for minutes.
for (const every of [60, 120]) {
  let downFrames = 0;
  ok &= run({ name: 'a knob that saves -0.5 ms, looking about every ' + every, frames: 5445, extra: 9,
    model: (g, e) => baseWork(g, e, 9) - FAR[lv(g, 'far')] + 0.5 * lv(g, 'far'),
    ctx: (f, c) => { c.x = 0; c.z = 0; c.yaw = (Math.floor(f / every) % 2) * 0.7; c.above = 2; c.casting = false; c.place = 'prairie'; },
    watch: { frame(g) { if (lv(g, 'far') > 0) downFrames++; }, result: () => ({ farDownFrames: downFrames }) },
    expect: r => r.farDownFrames <= 300 && r.lateWarm === 0 });
}
// 15b. A short overload (2 s of work far over the ceiling) after the scene has settled: one jump out of it (resolution
// to its floor), and when it ends resolution comes back to where it was, in its turn by look per ms, before the
// simulation's turns are spent. (Late frames come from the 2 s of overload itself.)
{
  let res0 = -1, jumped = false, backAt = -1, simUpBefore = false;
  ok &= run({ name: 'a short overload, then back', frames: 3600, extra: 3,
    model: (g, e, f) => baseWork(g, e, 3 + (f >= 2400 && f < 2460 ? 12 : 0)),
    watch: {
      frame(g, f) { if (f === 2399) res0 = lv(g, 'resolution'); if (jumped && backAt < 0 && lv(g, 'resolution') <= res0) backAt = f; },
      change(g, k, from, to, why) {
        if (g.frame >= 2400 && why === 'far over the work ceiling' && k.name === 'resolution') jumped = true;
        if (jumped && backAt < 0 && k.name === 'simulation' && why === 'spare capacity') simUpBefore = true;
      },
      result() { return { resBefore: res0, jumped, resBackAt: backAt, simulationUpFirst: simUpBefore }; },
    },
    expect: r => r.jumped && r.resBackAt > 0 && r.resBackAt < 2460 + 600 && !r.simulationUpFirst && r.lateWarm <= 20 });
}
// 14. DVFS lag: the phone clocks up only after the GPU has been busy for 60 frames. A step up tried at a low clock
// must not lower the ceiling (it did not fit only because the phone had not answered yet).
ok &= run({ name: 'DVFS lag of 60 frames', frames: 4000, lag: 60, expect: (r, st) => r.minCap === 11 && st.res <= 1 && r.lateWarm <= 4 });
ok &= run({ name: 'DVFS lag, heavier scene', frames: 4000, lag: 60, extra: 3, expect: r => r.minCap === 11 && r.lateWarm <= 8 });
// (each step of a heavy picture adds about a fifth to the GPU's work: busy goes over 78 % until the phone answers)
ok &= run({ name: 'DVFS lag, a heavy picture', frames: 4000, lag: 60, res0: 5,
  model: (g, e) => { const s = RES_STEPS[e.resLevel]; return 1.5 + 10 * s * s + [0.5, 0.3, 0.2][lv(g, 'particles')] + CLOUDS[lv(g, 'clouds')] + PLANTS[lv(g, 'plants')] + FAR[lv(g, 'far')]; },
  expect: (r, st) => r.minCap === 11 && st.res <= 3 && r.lateWarm <= 4 });
// 15. The start view: work 2.2 times the ceiling at the default levels (resolution 2). Under the ceiling within 3 s
// (90 frames; the governor sleeps for the first 45), not a step a second.
{
  let under = -1;
  ok &= run({ name: 'start at 2.2 x the ceiling', frames: 1500, res0: 2,
    model: (g, e) => { const s = RES_STEPS[e.resLevel]; return 35 * s * s + [0.7, 0.5, 0.4][lv(g, 'simulation')] + [0.3, 0.2, 0.15][lv(g, 'particles')] + 0.4 + CLOUDS[lv(g, 'clouds')] + PLANTS[lv(g, 'plants')] + [0.2, 0.15, 0.1, 0.08][lv(g, 'far')]; },
    watch: { w0: 0, frame(g, f, W) { if (f === 0) this.w0 = W; if (W < 11) { if (under < 0) under = f; } else under = -1; }, result() { return { startWork: +this.w0.toFixed(1), underCapFrom: under }; } },
    expect: r => r.startWork >= 24 && r.underCapFrom >= 0 && r.underCapFrom <= 90 && r.lateWarm === 0 });
}
// 16. Flight at 300 m, 30 to 77 m/s, turning gently: trials still conclude (the eye moves less than half its height
// per trial), and the far knob is stepped before resolution reaches its floor.
{
  let conclusive = 0, unsteady = 0, farAt = -1, floorAt = -1, x = 0, z = 0, yaw = 0;
  ok &= run({ name: 'flight at 300 m', frames: 4000, extra: 0,
    model: (g, e) => baseWork(g, e, 2.5) - FAR[lv(g, 'far')] + [2.5, 1.5, 1.0, 0.8][lv(g, 'far')],
    ctx: (f, c) => { const v = (30 + 47 * (0.5 + 0.5 * Math.sin(f / 300))) / 30; yaw += 0.002; x += Math.sin(yaw) * v; z -= Math.cos(yaw) * v; c.x = x; c.z = z; c.yaw = yaw; c.above = 300; c.casting = false; c.place = 'prairie'; },
    watch: {
      change(g, k, from, to, why, info) { if (info && info.unsteady) unsteady++; else if (info && (info.gain !== undefined || info.cost !== undefined)) conclusive++; },
      frame(g, f) { if (farAt < 0 && lv(g, 'far') > 0) farAt = f; if (floorAt < 0 && lv(g, 'resolution') === 6) floorAt = f; },
      result: () => ({ conclusive, unsteady, farAt, resFloorAt: floorAt }),
    },
    expect: r => r.conclusive >= 2 && r.unsteady === 0 && r.farAt >= 0 && (r.resFloorAt < 0 || r.farAt < r.resFloorAt) && r.work <= 11 * 0.9 + 0.3 });
}
// 17. Walking on the ground, looking about: the far knob (dear to the eye there) stays at 0 while resolution has room.
{
  let bad = 0, x = 0, yaw = 0;
  ok &= run({ name: 'walking on the ground', frames: 4000, extra: 4.5,
    ctx: (f, c) => { x += 1.5 / 30; yaw = 0.15 * Math.sin(f / 90); c.x = x; c.z = 0; c.yaw = yaw; c.above = 2; c.casting = false; c.place = 'prairie'; },
    watch: { frame(g) { if (lv(g, 'far') > 0 && lv(g, 'resolution') < 6) bad++; }, result: () => ({ farWhileResHasRoom: bad }) },
    expect: (r, st) => r.farWhileResHasRoom === 0 && r.lateWarm === 0 && st.res > 1 });
}
// 18. A trial during which the eye swung round (or a cast began) teaches nothing and marks nothing useless.
{
  let learned = 0, unsteady = 0;
  ok &= run({ name: 'swinging round during trials', frames: 3000, extra: 4,
    ctx: (f, c) => { c.x = 0; c.z = 0; c.yaw = (f % 40) * 0.05; c.above = 2; c.casting = false; c.place = 'prairie'; },
    watch: { change(g, k, from, to, why, info) { if (info && info.unsteady) unsteady++; if (info && (info.gain !== undefined || info.cost !== undefined)) learned++; }, result: () => ({ learned, unsteady }) },
    expect: (r, st, g) => r.learned === 0 && r.unsteady >= 1 && g.knobs.every(k => !k.uselessFor) && r.lateWarm === 0 });
}

// ---- levels remembered per place
{
  const store = new Map(), storage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const mk = (place, opt = {}) => {
    const g = new Governor({ memory: true, storage, version: KNOBS_VERSION, ...opt }), e = stubEngine(2);
    addKnobs(g, e, { resSteps: RES_STEPS });
    const c = { place };
    g.setContextSource(ctx => { ctx.place = c.place; ctx.above = 2; });
    return { g, e, c };
  };
  const key = p => `biomesss.levels.${p}.${KNOBS_VERSION}`;
  const checks = [];
  // settled levels are saved on leaving a place, and the next visit starts from them
  let a = mk('prairie'); a.g.update(33.3, 1, 20); a.g.force('resolution', 4); a.g.force('clouds', 2); a.g._dirty = true;
  a.c.place = 'desert'; a.g.update(33.3, 1, 20);
  checks.push(['saved on leaving', store.has(key('prairie')) && JSON.parse(store.get(key('prairie'))).resolution === 4]);
  checks.push(['the new place starts from its defaults', a.e.resLevel === 2 && lv(a.g, 'clouds') === 0]);
  let b = mk('prairie'); b.g.update(33.3, 1, 20);
  checks.push(['loaded on the next visit', b.e.resLevel === 4 && lv(b.g, 'clouds') === 2]);
  // clamped: at most 3 steps below each knob's default, never past the knob's ends
  // clamped: at most 3 steps below each knob's default, never above the default (never a dearer start), never past the ends
  store.set(key('snow'), JSON.stringify({ resolution: 6, simulation: 0, particles: 9, far: -3, plants: 'x', clouds: 1 }));
  let c = mk('snow'); c.g.update(33.3, 1, 20);
  checks.push(['clamped', c.e.resLevel === 5 && lv(c.g, 'simulation') === 1 && lv(c.g, 'particles') === 2 && lv(c.g, 'far') === 0 && lv(c.g, 'plants') === 0 && lv(c.g, 'clouds') === 1]);
  // a step up still under trial is saved at the level it came from
  let u = mk('desert'); u.g.update(33.3, 1, 20); u.g.force('resolution', 4); u.g._begin(u.g.knob('resolution'), 3, +1, 'test', 5); u.g.saveLevels();
  checks.push(['a step up under trial is not remembered', JSON.parse(store.get(key('desert'))).resolution === 4 && u.e.resLevel === 3]);
  // a broken entry or a storage that throws changes nothing
  store.set(key('test'), '{oops'); let d = mk('test'); d.g.update(33.3, 1, 20);
  checks.push(['broken entry ignored', d.e.resLevel === 2]);
  const thrower = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  let t = mk('prairie', { storage: thrower }); t.g.update(33.3, 1, 20); t.g.force('resolution', 5); t.g._dirty = true;
  let threw = false; try { t.g.saveLevels(); t.g.resetLevels(); } catch (err) { threw = true; }
  checks.push(['storage that throws', !threw && t.e.resLevel === 2]);
  // skip list: off, benching or disabled: nothing loaded, nothing saved
  for (const [why, opt, set] of [['memory off', { memory: false }, null], ['benching', {}, g => { g.benching = true; }], ['governor off', {}, g => { g.enabled = false; }]]) {
    const before = store.get(key('prairie'));
    const m = mk('prairie', opt); if (set) set(m.g); m.g.update(33.3, 1, 20);
    const loaded = m.e.resLevel !== 2;
    m.g.force('resolution', 6); m.g._dirty = true; m.c.place = 'desert'; m.g.update(33.3, 1, 20); m.g.saveLevels();
    checks.push([why + ': nothing loaded or saved', !loaded && store.get(key('prairie')) === before]);
  }
  // which URLs remember at all (main.js passes this as the governor's memory option)
  const P = q => new URLSearchParams(q);
  checks.push(['skip list', memoryAllowed(P(''), false) && !memoryAllowed(P('nogov'), false) && !memoryAllowed(P('res=3'), false) && !memoryAllowed(P('sched=1'), false) &&
    !memoryAllowed(P('bench=check'), false) && !memoryAllowed(P(''), true) && memoryAllowed(P('nogov&govmem=1'), true)]);
  // reset: back to the defaults, and this place's entry forgotten
  let r = mk('prairie'); r.g.update(33.3, 1, 20); r.g.resetLevels();
  checks.push(['reset', r.e.resLevel === 2 && lv(r.g, 'clouds') === 0 && !store.has(key('prairie'))]);
  // saving while playing: at most every 10 s, and only after levels changed
  let s = mk('lab'); s.g.update(33.3, 1, 20); s.g.force('resolution', 3); s.g._dirty = true;
  for (let i = 0; i < 400; i++) s.g.update(33.3, 1, 20);
  checks.push(['saved while playing', store.has(key('lab')) && JSON.parse(store.get(key('lab'))).resolution === s.e.resLevel]);
  const failed = checks.filter(x => !x[1]).map(x => x[0]);
  console.log((failed.length ? 'FAIL ' : 'PASS ') + JSON.stringify({ name: 'remembered levels', checks: checks.length, failed }));
  ok &= !failed.length;
}
// ---- the clock's reading on a short reference stage (findings sim-2, integration-2)
// The reference stage ('sim: light') takes 0.16-0.25 ms at full clock: a few steps of a timer that may round its
// timestamps (0.1 ms, or Dawn's 65.536 us), with 5-10 % jitter of its own. The yardstick is calibrated from a
// loading burst whose first frames are the phone still clocking up, then the clock is read every frame. It must read
// 0.97-1.03 of the true clock from 8 s on, and timer steps must not set off the hold (which takes readings back and
// biases the clock). (GOVERNOR=<old governor.js> shows the old: the median of 12 and the ratchet on 16-reading means.)
{
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // one reading: the stage's time at this clock, with jitter, between two timestamps rounded down to the quantum
  // (as the game gets them: integer-ns timestamps, the difference in ms stored in a Float32Array, GpuTimer.ms)
  const read = (ms, jit, q) => {
    const d = Math.round(ms * Math.max(0.2, 1 + jit * gauss()) * 1e6); if (!q) return Math.fround(d / 1e6);
    const qn = Math.round(q * 1e6), b = Math.floor(rnd() * qn * 50); return Math.fround((Math.floor((b + d) / qn) - Math.floor(b / qn)) * qn / 1e6);
  };
  const oldMid = a => { const b = a.slice(-12).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
  const calib = a => (Governor.calibrate ? Governor.calibrate(a) : oldMid(a));
  function clockCase({ name, ms = 0.16, jit = 0.05, q = 0, frames = 9000, ramp = 18, spikes = 0, clockAt = () => 1, floor = 0.97, top = 1.03, heldMax = 0.01 }) {
    // the loading burst: 40 frames, the first `ramp` of them clocking up from 35 %; `spikes` stray slow readings among the rest
    const cal = [];
    for (let i = 0; i < 40; i++) {
      const c = i < ramp ? 0.35 + 0.65 * i / ramp : 1;
      let r = read(ms / c, jit, q);
      if (spikes && i >= ramp && i % 7 === 3 && cal.filter((_, j) => j >= ramp).length < 40) { r *= 1.8 + rnd(); spikes--; }
      cal.push(r);
    }
    const g = new Governor(); g.enabled = false; g.setReference(calib(cal));
    const calErr = g.ref / ms;
    let sum = 0, n = 0, lo = 9, sum8 = 0, n8 = 0, readings = 0;
    for (let f = 0; f < frames; f++) {
      const c = clockAt(f), r = read(ms / c, jit, q); readings++;
      g.workSample(10 / c * (1 + 0.03 * gauss()), r);
      g.update(33.3, 1.5, 25);
      if (f >= 240) { const k = g.clock / c; sum += k; n++; if (f % 30 === 0 && k < lo) lo = k; if (f < 540) { sum8 += k; n8++; } }
    }
    const res = { name, calibration: +calErr.toFixed(3), clock8s: +(sum8 / n8).toFixed(3), clock: +(sum / n).toFixed(3), lowest: +lo.toFixed(3), held: +(g.heldCount / readings).toFixed(4) };
    const pass = res.calibration > 0.9 && res.calibration < Math.max(1.12, top) && res.clock8s >= floor && res.clock8s <= top && res.clock >= floor && res.clock <= top && res.held < heldMax;
    console.log((pass ? 'PASS ' : 'FAIL ') + JSON.stringify(res));
    return pass;
  }
  ok &= clockCase({ name: 'clock: light 0.16 ms, 5 % jitter', jit: 0.05 });
  ok &= clockCase({ name: 'clock: light 0.16 ms, 10 % jitter', jit: 0.10 });
  ok &= clockCase({ name: 'clock: light 0.23 ms, 10 % jitter', ms: 0.23, jit: 0.10 });
  // (0.1 ms steps on 0.16 ms: one reading is 0.1 or 0.2, a third off; the yardstick itself ends within 2 %, but at full
  // clock the 16-reading mean's noise (8 %) is clipped at a clock of 1, which reads about 3 % low (and noise starts a short hold on 2 % of readings). The phone's raw
  // reading of 1.51 ms in build 222 rules this timer out; the Quick check's 'smallest step' line will say.)
  ok &= clockCase({ name: 'clock: light 0.16 ms, 3 % jitter, 0.1 ms timer steps', jit: 0.03, q: 0.1, floor: 0.95, heldMax: 0.03 });
  ok &= clockCase({ name: 'clock: light 0.16 ms, 3 % jitter, 65.5 us timer steps', jit: 0.03, q: 0.065536 });
  ok &= clockCase({ name: 'clock: light 0.23 ms, 3 % jitter, 0.1 ms timer steps', ms: 0.23, jit: 0.03, q: 0.1 });
  // a slow drift: the phone's clock sinks to 55 % over two minutes and comes back (the reading must follow, not lag)
  ok &= clockCase({ name: 'clock: slow drift 1 > 0.55 > 1, 5 % jitter, 65.5 us steps', jit: 0.05, q: 0.065536, clockAt: f => 1 - 0.45 * Math.sin(Math.PI * Math.min(1, f / 7200)) ** 2 });
  // a warm phone for 10 minutes (clock 0.6, never near full clock, so the long window never corrects the yardstick:
  // the clock reads as true as the calibration), four loading bursts each: within 0.9-1.1 (0.88-1.15 on 0.1 ms steps)
  for (const q of [0.065536, 0.1]) for (let k = 0; k < 4; k++)
    ok &= clockCase({ name: `clock: warm phone 10 min, light 0.16 ms, ${(q * 1000).toFixed(1)} us steps, burst ${k + 1}`, jit: 0.05, q, ramp: 6, frames: 18000, clockAt: () => 0.6, floor: q >= 0.1 ? 0.88 : 0.9, top: q >= 0.1 ? 1.15 : 1.1, heldMax: q >= 0.1 ? 0.02 : 0.01 });
  // the burst's ramp runs long (22 of 40 frames) and three stray slow readings land among the rest
  ok &= clockCase({ name: 'clock: calibration with ramp outliers', jit: 0.05, ramp: 22, spikes: 3 });
  // the calibration alone: past the ramp and stray readings, within 3 % (the median of 12 lands on a timer step)
  {
    const a = [0.5, 0.42, 0.33, 0.26, 0.2, 0.19, 0.4, 0.16, 0.2, 0.1, 0.2, 0.2, 0.1, 0.2, 0.2, 0.1, 0.2, 0.1, 0.45, 0.2, 0.1, 0.2, 0.2, 0.1, 0.2, 0.1, 0.2, 0.2, 0.1, 0.2, 0.6, 0.1, 0.2, 0.2];
    // (true 0.16 ms read with 0.1 ms steps: 60 % read 0.2, 40 % read 0.1; and slow strays at 0.4-0.6)
    const c = calib(a), soft = Governor.calibrate ? Governor.calibrate([0.2, 0.3]) : 0;
    // (a trim of the highest and lowest 4 read 0.175 here, 9 % high: it dropped more 0.1s than their share)
    const pass = Math.abs(c / 0.16 - 1) < 0.08 && Math.abs(c - 0.16) < Math.abs(oldMid(a) - 0.16) && Math.abs(soft - 0.25) < 1e-9;
    console.log((pass ? 'PASS ' : 'FAIL ') + JSON.stringify({ name: 'calibration: mean of the last 24 up to 1.5x their median', got: +c.toFixed(4), medianOf12: oldMid(a), softwareMean: soft }));
    ok &= pass;
  }
}

// ---- the calibration over many loading bursts (second review of gov-knobs): float32 readings of 65.5 us and 0.1 ms
// timer steps (and none) on 0.13 / 0.16 / 0.23 ms stages; 40 frames, the first 6 clocking up from 35 %, 5 % jitter.
// 200 bursts each: the mean within 0.95-1.05 of true, none under 0.9 (0.85 on 0.1 ms steps). (The trim of 4 high and 4 low, the first
// version's, is printed beside it.)
{
  let seed = 23; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const read = (ms, q) => { const d = Math.round(ms * (1 + 0.05 * gauss()) * 1e6); if (!q) return Math.fround(d / 1e6); const qn = Math.round(q * 1e6), b = Math.floor(rnd() * qn * 50); return Math.fround((Math.floor((b + d) / qn) - Math.floor(b / qn)) * qn / 1e6); };
  const trim = a => { const b = a.slice(-24).sort((x, y) => x - y).slice(4, 20); return b.reduce((x, y) => x + y, 0) / b.length; };
  const rows = [];
  let pass = true;
  for (const q of [0.065536, 0.1, 0]) for (const ms of [0.13, 0.16, 0.23]) {
    let sum = 0, lo = 9, hi = 0, tsum = 0, tlo = 9;
    for (let k = 0; k < 200; k++) {
      const cal = new Float32Array(40);
      for (let i = 0; i < 40; i++) cal[i] = read(ms / (i < 6 ? 0.35 + 0.65 * i / 6 : 1), q);
      const c = Governor.calibrate(Array.from(cal)) / ms, t = trim(Array.from(cal)) / ms;
      sum += c; lo = Math.min(lo, c); hi = Math.max(hi, c); tsum += t; tlo = Math.min(tlo, t);
    }
    const row = { q: q ? +(q * 1000).toFixed(1) + ' us' : 'none', ms, mean: +(sum / 200).toFixed(3), lowest: +lo.toFixed(3), highest: +hi.toFixed(3), trimMean: +(tsum / 200).toFixed(3), trimLowest: +tlo.toFixed(3) };
    // (on 0.1 ms steps one reading is 0.1 or 0.2: 30-35 % noise, and a mean of 24 swings 7 %: none under 0.85 there)
    rows.push(row); if (!(row.mean >= 0.95 && row.mean <= 1.05 && row.lowest >= (q >= 0.1 ? 0.85 : 0.9))) pass = false;
  }
  console.log((pass ? 'PASS ' : 'FAIL ') + JSON.stringify({ name: 'calibration over 200 bursts, float32 readings' }));
  for (const r of rows) console.log('     ' + JSON.stringify(r));
  ok &= pass;
}

// ---- the knob table's new levels (gov-knobs): clouds 4 levels (10 steps last), far 4 levels (worldShape off last)
{
  const g = new Governor(), e = stubEngine(2);
  addKnobs(g, e, { resSteps: RES_STEPS });
  const far = [], cl = [];
  for (let l = 0; l < 4; l++) { g.force('far', l); far.push([e.landDetail, e.groveReach, e.farFolk, e.farShape]); g.force('clouds', l); cl.push(e.cloudQuality); }
  const { VOL_STEPS: CLOUD_STEPS } = await import('../../src/gpu/engine.js');
  const pass = KNOBS_VERSION === 2 && g.knob('far').levels === 4 && g.knob('clouds').levels === 4 && g.knob('clouds').loss.length === 3 &&
    JSON.stringify(far) === JSON.stringify([[1, 1, 0, 1], [0.8, 0.6, 1, 1], [0.65, 0.35, 2, 1], [0.65, 0.35, 2, 0]]) &&
    JSON.stringify(cl) === '[0,1,2,3]' && CLOUD_STEPS[3] === 10 && CLOUD_STEPS.length === 4;
  console.log((pass ? 'PASS ' : 'FAIL ') + JSON.stringify({ name: 'knob table', far, clouds: cl.map(l => CLOUD_STEPS[l]) }));
  ok &= pass;
  // the doorways' knob (only with a portal view on the engine): smaller and coarser, then a swirl
  const g2 = new Governor(), e2 = stubEngine(2); e2.portal = { scale: 0.75, coarse: 2, seen: false };
  addKnobs(g2, e2, { resSteps: RES_STEPS });
  const pt = []; for (let l = 0; l < 3; l++) { g2.force('portals', l); pt.push([e2.portal.scale, e2.portal.coarse]); }
  const pass2 = !g.knob('portals') && g2.knob('portals').levels === 3 && JSON.stringify(pt) === JSON.stringify([[0.75, 2], [0.5, 3], [0, 3]]);
  console.log((pass2 ? 'PASS ' : 'FAIL ') + JSON.stringify({ name: 'knob table: portals', portals: pt }));
  ok &= pass2;
}
process.exit(ok ? 0 : 1);
