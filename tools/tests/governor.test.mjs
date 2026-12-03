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
  constructor(lag = 1) { this.level = 3; this.top = LEVELS.length - 1; this.hold = 0; this.lag = lag; this.hot = 0; }
  frame(W, js, rnd, refMul = 1, refBusy = 'grow') {
    if (this.level > this.top) this.level = this.top;
    const f = LEVELS[this.level];
    let busy = W / f * (1 + (rnd() - 0.5) * 0.06);
    const refMs = 0.52 / f * (1 + (rnd() - 0.5) * 0.15);
    if (refMul !== 1 && refBusy === 'grow') busy += refMs * (refMul - 1);      // the slowed stage is part of the GPU's work
    const util = busy / 33.333;
    if (this.hold > 0) this.hold--;
    else if (util > 0.75 && this.level < this.top) { if (++this.hot >= this.lag) { this.level++; this.hold = 6; this.hot = 0; } }
    else if (util < 0.5 && this.level > 0) { this.level--; this.hold = 6; this.hot = 0; }
    else this.hot = 0;
    const total = js + busy + 7 + rnd() * 1.5;                        // 7 ms: queueing and the late "finished" signal
    const over = js + busy - (31.5 + rnd() * 2), late = over > 0;
    return { busy, total, interval: late ? 33.333 + 16.667 * Math.max(1, Math.ceil(over / 16.667)) : 33.333, refMs: refMs * refMul };
  }
}

// The engine as the knobs see it: only the properties they set.
function stubEngine(resLevel) {
  return { resLevel, setResolution(l) { this.resLevel = Math.max(0, Math.min(RES_STEPS.length - 1, l)); },
    sim: { maxParticles: 1 << 16, particleCount: 1 << 16, sched: 1, setSchedule(l) { this.sched = l; } },
    cloudQuality: 0, plants: { count: 1 }, plantReach: 1, treeLetGo: 1, landDetail: 1, groveReach: 1, farFolk: 0 };
}
// Work at full clock, as measured on the phone: simulation by level, picture by megapixels, the rest. The knobs added
// since build 15 (clouds, plants, far) cost a little each.
const CLOUDS = [0.3, 0.2, 0.15], PLANTS = [0.3, 0.22, 0.17, 0.14], FAR = [0.3, 0.2, 0.15];
const lv = (g, n) => { const k = g.knob(n); return k ? k.level : 0; };
function baseWork(g, e, extra) {
  const s = RES_STEPS[e.resLevel];
  return [3.5, 1.8, 1.1][lv(g, 'simulation')] + 1.35 * 3.0 * s * s + [0.5, 0.3, 0.2][lv(g, 'particles')] + 1.6 + extra +
    CLOUDS[lv(g, 'clouds')] + PLANTS[lv(g, 'plants')] + FAR[lv(g, 'far')];
}

function run({ name, frames, cap, extra = 0, js = 1.5, heat = -1, bursts = 0, hiccups = 0, stopwatch = true, res0 = 1, lag = 1,
  model = null, refMul = null, refBusy = 'grow', ctx = null, watch = null, expect }) {
  const log = [];
  const g = new Governor({ cap, onChange: (k, from, to, why, info) => {
    log.push(`${g.frame}: ${k.name} ${from}->${to} ${why}${info ? ' ' + JSON.stringify(info) : ''}  [work ${g.work.toFixed(1)} cap ${g.cap.toFixed(1)} clock ${(+g.clock).toFixed(2)} busy ${Math.round(g.util * 100)}%]`);
    if (watch && watch.change) watch.change(g, k, from, to, why, info);
  } });
  const e = stubEngine(res0);
  addKnobs(g, e, { resSteps: RES_STEPS });
  if (ctx && g.setContextSource) g.setContextSource(c => ctx(g.frame, c));
  if (stopwatch) g.setReference(0.52);
  const phone = new Phone(lag);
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
  const st = { res: e.resLevel, particles: lv(g, 'particles'), sim: lv(g, 'simulation'), clouds: lv(g, 'clouds'), plants: lv(g, 'plants'), far: lv(g, 'far') };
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
    model: (g, e) => { const s = RES_STEPS[e.resLevel]; return 35 * s * s + [0.7, 0.5, 0.4][lv(g, 'simulation')] + [0.3, 0.2, 0.15][lv(g, 'particles')] + 0.4 + CLOUDS[lv(g, 'clouds')] + PLANTS[lv(g, 'plants')] + [0.2, 0.15, 0.1][lv(g, 'far')]; },
    watch: { w0: 0, frame(g, f, W) { if (f === 0) this.w0 = W; if (W < 11) { if (under < 0) under = f; } else under = -1; }, result() { return { startWork: +this.w0.toFixed(1), underCapFrom: under }; } },
    expect: r => r.startWork >= 24 && r.underCapFrom >= 0 && r.underCapFrom <= 90 && r.lateWarm === 0 });
}
// 16. Flight at 300 m, 30 to 77 m/s, turning gently: trials still conclude (the eye moves less than half its height
// per trial), and the far knob is stepped before resolution reaches its floor.
{
  let conclusive = 0, unsteady = 0, farAt = -1, floorAt = -1, x = 0, z = 0, yaw = 0;
  ok &= run({ name: 'flight at 300 m', frames: 4000, extra: 0,
    model: (g, e) => baseWork(g, e, 2.5) - FAR[lv(g, 'far')] + [2.5, 1.5, 1.0][lv(g, 'far')],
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
process.exit(ok ? 0 : 1);
