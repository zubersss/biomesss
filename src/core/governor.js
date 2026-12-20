// Adaptive quality governor.
//
// The one thing it protects is a steady 30 frames a second. It owns a set of knobs; each knob has levels from
// 0 (best looking) to n-1 (cheapest), a kind ('pixels', 'work' or 'page') and, per level, how much is lost to
// the eye by stepping down from it.
//
// What it steers on (learned the hard way from the phone's benchmarks):
//   The phone clocks its GPU down when the load is light, so "time until the GPU has finished the frame" sits
//   near 22 to 31 ms whether the frame is easy or three times as heavy. So this governor uses the GPU's own
//   stopwatch:
//     busy   how long the GPU worked on the frame (the sum of its passes), at whatever clock it was on
//     clock  how fast it was clocked, read off a stage that always does the same work: its time at full clock
//            (learned while loading) divided by its time now
//     work   busy x clock = the frame's work in "milliseconds at full clock": the one number that does not
//            move when the phone changes the GPU's clock
//   and it keeps `work` under a ceiling `cap`.
//   What the ladder of the build 15 benchmark showed about this phone:
//     - It keeps its GPU busy for 50 to 75 % of the frame at *every* clock, on purpose; it only clocks up when
//       the GPU is busier than that. So "busy 65 %" means nothing. Busier than about 80 % for a while means it
//       has no faster clock to give: that is saturation.
//     - Cool, frames first came late at about 27 ms of work per frame (fine at 25).
//     - After nine minutes it had halved its top clock: fine at 13 ms of work, late at 15.
//   The game is to ask for what the *warm* phone can keep giving, so the ceiling starts at 11 ms and is never
//   raised above that. It is lowered when the GPU saturates below it (a hotter phone), and creeps back slowly.
//
// Rules it follows:
//   - Spare capacity is turned into quality one step at a time, and only when the step is predicted to fit.
//   - Work over the ceiling, or a GPU with no faster clock left, takes a step down at once, cheapest loss first.
//   - One late frame is a hiccup and costs nothing. Late frames that keep coming (four in three seconds) while
//     the GPU has room: if the page's own work is slow, pixel and GPU knobs are not touched; otherwise a saving
//     is tried and judged by whether the late frames stopped.
//   - A saving is a trial: it is measured (in work, so the phone's clock cannot hide it; or in late frames),
//     and if it cured nothing it is put back and that knob is left alone for a while. When nothing cures the
//     late frames, it stops trying for longer and longer.
//   - A knob that went up and had to come down again soon waits twice as long before its next try.
//   - The physics is never a knob that can reach "off": its cheapest level is still a running simulation.
//   - Steps are chosen by look lost per ms saved (loss / learned saving): a knob found to save nothing sinks to
//     the end. Until a step's saving is measured, the order is the one designed by loss alone.
//   - A trial is judged only on a scene that held still enough (the eye moved less than max(40 m, half its height
//     over the land), turned less than 30 degrees, no cast began): otherwise it is kept and nothing is learned.
//   - Far over the ceiling (1.4 x) it does not walk down a step a second: the best knob jumps by up to 3 levels
//     (resolution straight to the level whose pixels fit), judged after 4 + 12 frames.
//   - The clock is read from the mean of the last 16 readings of the reference stage. A reading that says the
//     clock fell while the rest of the GPU's work did not grow (a power slowing that stage, not the phone) is held.
//     The full-clock time it is divided into follows down only a long mean (256 readings): the stage is short
//     (0.16-0.25 ms, a few timer steps), and the lowest of many noisy short means read the clock 4-14 % low.
//   - The levels it settles on are remembered per place (localStorage) and are where the next visit starts.
// Without a GPU stopwatch it falls back to the finish time, and learns the idle plateau from savings that
// saved nothing.

import { Ring } from './stats.js';
import { lateThreshold } from './pacer.js';

const SETTLE = 8;      // frames to ignore after a change
const MEASURE = 24;    // frames to measure a trial over (a multiple of 4: slow fields run every 4th frame)
const LATE_MEASURE = 120;   // and when the question is whether late frames stopped
const JUMP_SETTLE = 4, JUMP_MEASURE = 12;   // a jump out of a big overload is judged sooner
const OVERLOAD = 1.4;       // work over this many ceilings is a big overload: jump, and learn nothing from it
const RANK_GAIN = 1.0;      // the saving a step is ranked with until it has been measured (so the designed order holds)
const TURN = 30 * Math.PI / 180;
const HOLD_MAX = 240;       // a reference reading is held at most this many readings in a row (8 s)
const HOLD_FLOOR = 0.08;    // ms: a hold starts only if the reference stage's 4-mean also rose by more than this (timer steps of
                            // 0.065-0.1 ms on a 0.16 ms stage move a 4-mean by 0.075 by chance; a power slowing it 2.3x moves it
                            // 0.2 at full clock, more when clocked down); an ongoing hold needs half of it (and an eighth's rise)
const SE_K = 0.5;        // the calibration's lean: + half a standard error (ref only falls later, so a low start would stay)
const LONG = 256, LONG_MIN = 64;   // ref follows down only the mean of the last 256 accepted readings, once it holds 64

// The newest n values, with a mean and the newest taken back (pop). No allocation.
class Window {
  constructor(n) { this.a = new Float32Array(n); this.n = n; this.i = 0; this.count = 0; }
  push(v) { if (this.count < this.n) this.count++; this.a[this.i] = v; this.i = (this.i + 1) % this.n; }
  last() { return this.a[(this.i - 1 + this.n) % this.n]; }
  pop() { if (!this.count) return; this.i = (this.i - 1 + this.n) % this.n; this.count--; }
  mean() { if (!this.count) return 0; let s = 0; for (let j = 0; j < this.count; j++) s += this.a[(this.i - 1 - j + 2 * this.n) % this.n]; return s / this.count; }
  // the standard error of the mean (the spread of the values over the square root of their count)
  stderr(m) { if (this.count < 2) return 0; let s = 0; for (let j = 0; j < this.count; j++) { const d = this.a[(this.i - 1 - j + 2 * this.n) % this.n] - m; s += d * d; } return Math.sqrt(s / (this.count - 1) / this.count); }
  clear() { this.i = 0; this.count = 0; }
}

export class Governor {
  constructor(opt = {}) {
    this.target = opt.target ?? 33.333;       // frame time aimed for
    // ---- steering on work (needs the GPU's stopwatch)
    // The ceiling: ms of work at full clock per frame that the warm phone can sustain (from the benchmark's ladder).
    this.capCool = opt.cap ?? 11.0;
    this.cap = this.capCool;
    this.compactPixels = null;
    this.phonePixels = null;
    this.performancePixels = false;
    this.phoneLastDrop = -1000;
    this.fill = opt.fill ?? 0.8;              // share of the ceiling to use
    this.satUtil = opt.satUtil ?? 0.80;       // GPU busy for more than this share of the frame, for half a second: no faster clock left
    this.ref = 0;                             // time of the reference stage at full clock, ms (0 = not known)
    this.busy = new Ring(64); this.works = new Ring(64); this.lastRef = 0;
    this.work = 0; this.util = 0; this.utilLong = 0;
    this.refs = new Window(16);               // the last 16 accepted readings of the reference stage (lastRef is their mean)
    this.longRefs = new Window(LONG);         // the last 256 accepted readings (ref follows their mean down)
    this._raw = new Ring(8); this._rest = new Ring(8);   // the newest 8 readings, and busy minus the reference stage
    this.holdRef = 0; this.holdRest = 0; this.holdBase = 0;   // the reference stage and the rest of the work just before a hold began; what an ongoing hold is judged against
    this.held = 0; this.heldAt = -1e9; this.heldCount = 0;   // readings held in a row; the frame of the last one held; how many in all
    this.clockMax = 0; this._clkWin = 0; this._clkWins = new Ring(60);   // the highest clock over about the last minute
    // ---- steering on finish time (fallback)
    this.limit = opt.limit ?? 30.0;           // a total above this risks a late frame
    this.budget = opt.budget ?? 27.0;         // step down when the busy end of the window passes this
    this.comfort = opt.comfort ?? 24.0;       // step up only when the window sits below this
    this.plateau = 0;                         // finish time that savings did not move: the GPU idling along

    this.jsLimit = opt.jsLimit ?? 9.0;        // the page's own work is the problem above this
    this.onChange = opt.onChange || (() => {});   // (knob, from, to, why, info)
    this.enabled = true;
    this.knobs = [];
    this.total = new Ring(128); this.js = new Ring(128); this.interval = new Ring(128);
    this.frame = 0;
    this.lastTrouble = -1e9;   // frame number of the last late frame or saturation
    this.lateRecent = 0;       // late frames in about the last 90 (a fading count)
    this.lateHold = 0;         // frame number until which late frames are not acted on (nothing cured them)
    this.outsideUntil = 0;     // frame number until which late frames are taken as coming from outside the game
    this.lateBackoff = 300;
    this.lastSat = -1e9;       // frame number of the last time the GPU had no faster clock left
    this.wait = 0;             // frames to wait before deciding again
    this.trial = null;         // { knob, from, to, dir, before, start, why }
    this.kindBlocked = { pixels: 0, work: 0, page: 0 };   // frame number until which a kind is known not to help
    this.changes = 0;
    this.lastReason = '';
    // ---- what the eye is doing (from setContextSource; one object, filled in place every frame)
    this.ctx = { above: 0, x: 0, z: 0, yaw: 0, casting: false, place: '' };
    this._ctxFn = null;
    // ---- levels remembered per place
    this.memory = !!opt.memory;               // main decides (off under ?nogov, ?res, ?sched, software GPU; on with ?govmem=1)
    this.version = opt.version || 0;
    // (a page in a sandbox, such as the Claude artifact, may refuse storage outright: then nothing is remembered)
    let st = null; try { st = typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { st = null; }
    this.storage = opt.storage !== undefined ? opt.storage : st;
    this.benching = false;                    // a benchmark is running: nothing is remembered or loaded
    this.place = '';
    this._dirty = false; this._savedAt = 0;
    this._freshFrom = 0;                      // frame from which work readings are after the last change
    this._snapKind = ''; this._snapRef = 0; this._snapRest = 0;   // the last change ('up', 'down' or 'jump'), and the reference stage and the rest of the work just before it
  }

  // levels: number of levels. loss: array (length levels-1) of visual loss for stepping from level i to i+1.
  // apply(level): makes it so, without allocating or compiling anything.
  // gain: first guess of what one step saves (ms of work at full clock; ms of finish time in the fallback).
  // pixels (optional): per level, the share of the full picture's pixels it draws (a big overload jumps to the level that fits).
  // context(ctx, knob) (optional): called every frame after the context is filled (may swap knob.loss for another
  // array, or set knob.rankGain: the saving its steps are ranked with until measured, 1 by default).
  addKnob({ name, kind, levels, level = 0, loss, apply, gain = 1.0, min = 0, pixels = null, context = null, rankGain = RANK_GAIN }) {
    const k = { name, kind, levels, level, def: level, min, loss: loss || new Array(levels - 1).fill(1), apply, pixels, context,
      gainMs: new Float32Array(Math.max(1, levels - 1)).fill(gain), gainKnown: new Uint8Array(Math.max(1, levels - 1)),
      rankGain, blockedUntil: 0, backoff: 150, uselessUntil: 0, lastUp: -1e9, jumpedFrom: -1 };
    this.knobs.push(k);
    apply(level);
    return k;
  }
  knob(name) { return this.knobs.find(k => k.name === name); }

  // Sets a knob directly (benchmark, or a fixed setting). The governor leaves trials alone meanwhile.
  force(name, level) { const k = this.knob(name); if (k && k.level !== level) { k.level = level; k.apply(level); } this.trial = null; this.wait = SETTLE; }
  // fn(ctx) fills ctx = { above (m over the land), x, z (world m), yaw (rad), casting (bool), place (id) } in place, once a frame.
  setContextSource(fn) { this._ctxFn = fn; }
  // The clock the GPU runs at now, as a share of its full clock (from the reference stage).
  get clock() { return this.ref > 0 && this.lastRef > 0 ? Math.min(1, this.ref / this.lastRef) : 0; }

  // Forgets recent readings (after the benchmark has been adding load of its own) and waits for fresh ones.
  settle() {
    this.busy.clear(); this.works.clear(); this.trial = null; this.wait = 30; this.lastTrouble = this.frame;
    this.phoneLastDrop = this.frame; // ignore stale intervals from a resize or benchmark
  }
  // The time of the reference stage with the GPU at full clock (measured during a burst of load while loading).
  setReference(ms) { if (ms > 0) this.ref = ms; }
  // The full-clock time from the readings of the loading burst: the mean of those of the last 24 that are at most 1.5x
  // their median, or the median + 0.11 ms if more (the clock-up ramp's slow readings and slow strays left out; none
  // can be fast, the stage cannot run faster than full clock; every timer step a stepped reading takes kept, even in
  // float32, where 3 steps of 65.5 us read a hair above 1.5 x 2 steps:
  // a trim of the highest and lowest 4 dropped more of the lower step and read 0.1 ms steps on 0.16 ms 9 % high); with
  // fewer than 24 (the software GPU's few frames), the plain mean of what there is. Not a median: timer steps of
  // 0.065-0.1 ms on a 0.16-0.25 ms stage put a median on a step, up to a third off.
  static calibrate(readings) {
    const a = readings.filter(v => v > 0);
    if (a.length < 24) return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
    const b = a.slice(-24).sort((x, y) => x - y), med = b[12];
    let sum = 0, n = 0;
    const cut = Math.max(med * 1.5, med + 0.11) + 1e-6;     // (at least one 0.1 ms timer step above, and float32 readings' rounding)
    for (const v of b) if (v <= cut) { sum += v; n++; }
    const m = sum / n; let ss = 0;
    for (const v of b) if (v <= cut) ss += (v - m) * (v - m);
    return m + SE_K * Math.sqrt(ss / Math.max(1, n - 1) / n);
  }
  // Call when the GPU's stopwatch reports a frame: how long it worked, and how long the reference stage took (0 if it did not run).
  // (The reference stage may run only every other frame; its last reading stands in between.)
  workSample(busy, refMs) {
    if (refMs > 0) this._reading(refMs, busy);
    if (!(busy > 0) || !(this.lastRef > 0) || !(this.ref > 0)) return;
    const clock = this.clock;
    this.busy.push(busy); this.works.push(busy * clock);
    if (clock > this._clkWin) this._clkWin = clock;
  }

  // One reading of the reference stage. lastRef is the mean of the last 16 accepted readings (Chrome may round
  // timestamps to 0.1 ms, so a mean, not a median), and ref follows the mean of the last 256 down if the GPU runs
  // faster than was learned (not the 16-mean: the lowest of many of those sits at the noise's floor).
  // Readings are held (not accepted) while the newest 4 are more than a quarter slower than the 4 before them but the
  // rest of the GPU's work grew by less than 0.4 of that: a power (time, portals) slowing that one stage, not the
  // phone clocking down (which slows every stage alike); the readings that began it are taken back. Both are compared
  // with their level just before, not with medians of the last seconds: after a big saving the phone clocks down and
  // the rest of the work grows back to where it was, which a median of the heavier seconds before would take for no
  // growth. Just after a step down, the newest 4 are compared with the moment of the change instead (see below).
  // A hold starts only on a rise of more than HOLD_FLOOR ms too: on a stage of 2-3 timer steps, a quarter is one step of
  // noise. Once started it lasts while the rise is more than an eighth and HOLD_FLOOR / 2 (hysteresis).
  _reading(refMs, busy) {
    const P = this._raw, R = this._rest;
    P.push(refMs); R.push(Math.max(0, busy - refMs));
    if (this.held >= HOLD_MAX) { this.held = 0; this.refs.clear(); this.longRefs.clear(); }     // held too long to be a power: the stage really is slower now
    if (this.refs.count > 0 && P.count === P.n) {
      let ref = 0, refBefore = 0, now = 0, before = 0;
      for (let j = 0; j < 4; j++) { ref += P.last(j); refBefore += P.last(j + 4); now += R.last(j); before += R.last(j + 4); }
      let hold = false;
      if (this.held) {
        // (an ongoing hold lasts while the stage stays more than an eighth and more than HOLD_FLOOR / 2 slower: half
        // what starts one, so that one timer step of noise in the newest 4 does not end it; once ended it could not
        // start again, as the slow readings then fill the 4 before. Slower than holdBase: the 4 before it began or the
        // 16-mean then, whichever is more, so that a hold begun on 4 readings that were low by chance ends at once)
        const grew = ref / 4 / this.holdBase;
        hold = grew > 1.125 && ref / 4 - this.holdBase > HOLD_FLOOR / 2 && now / 4 < this.holdRest * (1 + 0.4 * (grew - 1));
      } else if (this.frame - this._freshFrom > P.n || this._snapKind === 'up') {
        // the newest 4 against the 4 before them (a step up adds work and makes the phone clock up: neither looks like a hold)
        this.holdRef = refBefore / 4; this.holdRest = before / 4;
        const grew = ref / 4 / this.holdRef;
        hold = grew > 1.25 && ref / 4 - this.holdRef > HOLD_FLOOR && now / 4 < this.holdRest * (1 + 0.4 * (grew - 1));
      } else if (this._snapKind === 'down' && this._snapRef > 0 && this._snapRest > 0) {
        // Just after a step down the rest of the work fell, so it is not compared with the 4 before. Instead, against
        // the moment of the change: the phone clocking down slows the stage and the rest alike (their ratio keeps,
        // less what the step saved), while a power slows the stage alone.
        const grew = ref / 4 / this._snapRef;
        if (grew > 1.25 && ref / 4 - this._snapRef > HOLD_FLOOR && (now / ref) < 0.75 * (this._snapRest / this._snapRef)) { this.holdRef = this._snapRef; this.holdRest = this._snapRest; hold = true; }
      }
      // (after a jump nothing is judged for a moment: the phone clocks down hard after it, and the rest of the work fell by half or more)
      if (hold) {
        if (!this.held) { for (let j = 0; j < 3 && this.refs.count > 1 && this.refs.last() > this.holdRef * 1.25; j++) { this.refs.pop(); this.longRefs.pop(); } this.lastRef = this.refs.mean(); this.holdBase = Math.max(this.holdRef, this.lastRef); }
        this.held++; this.heldAt = this.frame; this.heldCount++;
        return;
      }
    }
    this.held = 0;
    this.refs.push(refMs); this.longRefs.push(refMs);
    this.lastRef = this.refs.mean();
    // (to the long mean plus two of its standard errors: a fall that noise alone would rarely show. The lowest of many
    // noisy means sits a few standard errors under the truth, and with timer steps a reading's noise is up to a third.)
    if (this.longRefs.count >= LONG_MIN && this.ref > 0) { const m = this.longRefs.mean(), d = m + 2 * this.longRefs.stderr(m); if (d < this.ref) this.ref = d; }
  }

  _work() {
    if (!(this.ref > 0) || this.works.count < 16) return false;
    // (work is the mean of the last 24 readings, or of those since the last change settled, if fewer: a jump is judged
    // after 4 + 12 frames, and the next decision must not still see the frames before it)
    const since = this.frame - this._freshFrom;
    this.util = this.busy.mean(16) / this.target; this.utilLong = this.busy.mean(32) / this.target; this.work = this.works.mean(since > 0 ? Math.max(4, Math.min(24, since)) : 24);
    return true;
  }

  // Call once per drawn frame. total may be from a few frames ago: only windows of it are used.
  update(interval, js, total, refresh = 16.667) {
    this.frame++;
    this.interval.push(interval); this.js.push(js); this.total.push(total);
    if (this.frame % 30 === 0) { this._clkWins.push(this._clkWin); this._clkWin = 0; this.clockMax = this._clkWins.max(); }
    if (this._ctxFn) this._context();
    const lateAt = lateThreshold(this.target, refresh);
    const late = interval > lateAt;
    this.lateRecent = this.lateRecent * (1 - 1 / 90) + (late ? 1 : 0);
    const byWork = this._work();
    if (this._dirty && !this.trial && this.frame - this._savedAt > 300) this.saveLevels();
    if (!this.enabled || this.frame < 45) return;     // (the first second and a half after loading settles by itself)
    // A normalized timing trial can be rejected while GPU clocks are
    // changing. On a phone, real sustained misses take priority over a
    // failed estimate. Performance mode needs a shorter window when a
    // sustained effect pushes the GPU close to the end of its frame.
    const rp = this.phonePixels;
    const fast = this.performancePixels;
    const windowSize = fast ? 15 : 30;
    const pressure = fast && byWork && this.util > .90 && this.utilLong > .80;
    if (rp && rp.level < rp.levels-1 && !this.trial && this.frame-this.phoneLastDrop >= (fast ? 24 : 45) &&
        (late || pressure) && this.interval.count >= windowSize && this.js.mean(windowSize) < this.target*.5 &&
        (!byWork || (this.utilLong > .68 && (fast || rp !== this.compactPixels || this.work > this.cap * .9)))) {
      let misses=0;
      for (let i=0; i<windowSize; i++) if (this.interval.last(i)>lateAt) misses++;
      if (pressure || misses >= (fast ? 3 : 6)) {
        const from=rp.level;
        rp.level++; rp.apply(rp.level); this.phoneLastDrop=this.frame;
        if (rp.jumpedFrom < 0) rp.jumpedFrom = from;
        this.lastTrouble=this.frame;
        rp.blockedUntil=Math.max(rp.blockedUntil,this.frame+180);
        this._changed('down'); this.wait=SETTLE; this.changes++; this._dirty=true;
        this.onChange(rp,from,rp.level,pressure ? 'GPU close to frame budget' : 'sustained phone misses',null);
        return;
      }
    }
    if (byWork) this._updateWork(late);
    else if (this.ref > 0) return;                    // a stopwatch is there: wait for its first readings
    else this._updateTime(late || total > this.target);
  }

  // ---------------------------------------------------------------- what the eye is doing
  _context() {
    const c = this.ctx;
    this._ctxFn(c);
    for (let i = 0; i < this.knobs.length; i++) { const k = this.knobs[i]; if (k.context) k.context(c, k); }
    if (c.place !== this.place) {
      const was = this.place;
      if (was) this.saveLevels();
      this.place = c.place;
      // a new place starts from the defaults, or from what was settled on there last time
      if (was && this._memoryOn()) for (const k of this.knobs) if (k.level !== k.def) { k.level = k.def; k.apply(k.def); }
      this.loadLevels();
    }
    const t = this.trial;
    if (t) {
      const d = Math.hypot(c.x - t.x0, c.z - t.z0); if (d > t.moved) t.moved = d;
      let a = Math.abs(c.yaw - t.yaw0) % (2 * Math.PI); if (a > Math.PI) a = 2 * Math.PI - a; if (a > t.turned) t.turned = a;
      if (c.above > t.above) t.above = c.above;
      if (c.casting !== t.cast0) t.cast = true;
    }
  }
  // A knob changed: work readings are fresh from `settle` frames on; kind 'up' (more work), 'down' (less) or 'jump'.
  _changed(kind, settle = SETTLE) {
    const R = this._rest;
    this._freshFrom = this.frame + settle; this._snapKind = kind; this._snapRef = this.lastRef;
    let r = 0; const n = Math.min(4, R.count); for (let j = 0; j < n; j++) r += R.last(j); this._snapRest = n ? r / n : 0;
  }
  // Whether the scene changed too much during the trial to learn anything from it.
  _unsteady(t) { return t.moved > Math.max(40, 0.5 * t.above) || t.turned > TURN || t.cast; }

  // ---------------------------------------------------------------- levels remembered per place
  _memoryOn() { return this.memory && !this.benching && this.enabled && !!this.storage && !!this.place; }
  _key(place = this.place) { return `biomesss.levels.${place}.${this.version}`; }
  // Saves the current levels for this place (called at most every 10 s while they change, and on leaving a place).
  saveLevels() {
    this._dirty = false; this._savedAt = this.frame;
    if (!this._memoryOn()) return false;
    try {
      // (a knob under trial is saved at the level it came from: a step up not yet judged is not remembered)
      let s = '{'; for (let i = 0; i < this.knobs.length; i++) { const k = this.knobs[i]; s += (i ? ',' : '') + JSON.stringify(k.name) + ':' + (this.trial && this.trial.knob === k ? this.trial.from : k.level); }
      this.storage.setItem(this._key(), s + '}'); return true;
    } catch (e) { return false; }
  }
  // Starts from the levels last settled on in this place, each at most 3 steps below its default and never above it
  // (a remembered level never raises the starting cost).
  loadLevels() {
    if (!this._memoryOn()) return false;
    let saved = null;
    try { const s = this.storage.getItem(this._key()); saved = s ? JSON.parse(s) : null; } catch (e) { saved = null; }
    if (!saved || typeof saved !== 'object') return false;
    for (const k of this.knobs) {
      const v = saved[k.name]; if (typeof v !== 'number' || !isFinite(v)) continue;
      const l = Math.max(k.min, k.def, Math.min(k.levels - 1, k.def + 3, Math.round(v)));
      if (l !== k.level) { const from = k.level; k.level = l; k.apply(l); this.onChange(k, from, l, 'remembered from the last visit', null); }
      k.jumpedFrom = -1;
    }
    this.trial = null; this.wait = SETTLE;
    return true;
  }
  // Back to the default levels, and this place's remembered levels forgotten.
  resetLevels() {
    for (const k of this.knobs) { k.jumpedFrom = -1; if (k.level !== k.def) { k.level = k.def; k.apply(k.def); } }
    this.trial = null; this.wait = SETTLE; this._dirty = false;
    try { if (this.storage && this.place) this.storage.removeItem(this._key()); } catch (e) { /* storage may be blocked */ }
  }

  // ---------------------------------------------------------------- steering on work
  _updateWork(late) {
    // A lowered ceiling is held for three minutes (heat goes slowly), then creeps back: about a millisecond a minute.
    if (this.cap < this.capCool && this.frame - this.lastSat > 5400) this.cap = Math.min(this.capCool, this.cap + 0.0005);
    // Saturated: busy for nearly the whole frame, and still so after the phone has had a second to clock up.
    const saturated = this.util > this.satUtil && this.utilLong > this.satUtil;
    const lateOften = this.lateRecent >= 4;
    // While nothing has cured the late frames they are taken as coming from outside the game: they do not hold quality down.
    const outside = this.frame < this.outsideUntil;
    if ((late && !outside) || saturated) this.lastTrouble = this.frame;
    if (saturated) this.lastSat = this.frame;
    if (this.lateRecent < 0.5) this.lateBackoff = 300;
    if (this.trial) { this._trialWork(late, saturated); return; }
    if (this.wait > 0) { this.wait--; if (!saturated) return; }

    // Test the next denser pool after a busy spell. Actual headroom and
    // steady cadence can return before the long-run heat estimate moves,
    // while guarding against re-oscillating above the thermal cap.
    const pool=this.phoneParticles;
    // The initial work estimate can be lower than a phone actually sustains.
    // After eight seconds of clean pacing, allow one measured recovery step
    // even then. Respect a ceiling learned from actual saturation.
    const sustained = this.cap === this.capCool && this.frame - this.lastTrouble > 240 &&
      this.util < .80 && this.utilLong < .80;
    if(pool && pool.level>0 && this.frame>=pool.blockedUntil &&
        this.frame - this.lastTrouble > 90 && (this.work < this.cap * .88 || sustained) &&
        this.lateRecent<.5 && this.util<.86 && this.utilLong<.86){
      this._begin(pool,pool.level-1,+1,'recover phone particles',this.work);
      return;
    }

    // Normalized work can exceed the heat budget even when the GPU has
    // time left at the current clock. Shed optional detail first on a small
    // phone canvas. Saturation or repeated late frames can still lower it.
    const compact = this.compactPixels;
    if (compact && compact.level > compact.min && this.frame >= compact.blockedUntil &&
        this.frame - this.lastTrouble > 150 && this.lateRecent < 1 &&
        this.util < .65 && this.utilLong < .65) {
      this._begin(compact, compact.level-1, +1, 'recover phone resolution', this.work);
      return;
    }
    // Far over the ceiling (the start view, a take-off): jump, rather than a step a second.
    if (this.work > this.cap * OVERLOAD && this._jump()) return;
    if (saturated) {
      // The GPU is busy nearly all of the frame: it is on its fastest clock (for how warm the phone is) and this is its limit.
      this.cap = Math.max(3, Math.min(this.cap, this.work));
      this._stepDown('the GPU has no faster clock left', this.work, 'gpu'); return;
    }
    if (this.work > this.cap * 0.9) {
      this._stepDown('over the work ceiling', this.work, 'gpu', lateOften ? null : compact);
      return;
    }
    if (lateOften && this.frame >= this.lateHold) {
      // Late frames with room on the GPU: slow page work, bursts (a screen full of see-through layers), or something
      // outside the game. Try the cheapest saving; it is kept only if the late frames stop.
      const page = this.js.quantile(0.9, 24) > this.jsLimit;
      if (!this._stepDown(page ? 'late frames, page work is slow' : 'late frames', this.work, page ? 'page' : 'late')) this._lateGiveUp(!page);
      return;
    }
    if (this.frame - this.lastTrouble > 150 && (outside || this.lateRecent < 1)) this._stepUpWork();
  }

  // The clock is well under the highest it reached in the last minute: the phone has not caught up yet (DVFS lag).
  _lagging() { return this.clockMax > 0 && this.clock < 0.85 * this.clockMax; }
  // Look lost per ms saved by the step from level idx to idx+1 (a step not yet measured is ranked by its loss alone).
  _rank(k, idx) { return k.loss[idx] / Math.max(this._rankGain(k, idx), 0.05); }
  _rankGain(k, idx) { return k.gainKnown[idx] ? k.gainMs[idx] : k.rankGain; }

  _stepUpWork() {
    let best = null, bestLoss = -1;
    for (const k of this.knobs) {
      if (k.level <= k.min || k.kind === 'page') continue;
      if (k.blockedUntil > this.frame) continue;
      // (a knob that jumped down out of an overload may come back while it fits under the step-down line: its step
      // costs were never measured, and the first guess is pessimistic for resolution's low steps)
      const back = k.jumpedFrom >= 0 && k.level > k.jumpedFrom;
      if (this.work + k.gainMs[k.level - 1] * 1.2 > this.cap * (back ? 0.9 : this.fill)) continue;
      const loss = this._rank(k, k.level - 1);
      if (loss > bestLoss) { best = k; bestLoss = loss; }
    }
    if (best) this._begin(best, best.level - 1, +1, 'spare capacity', this.work);
    else this.wait = 30;
  }

  _trialWork(late, saturated) {
    const t = this.trial, k = t.knob, age = this.frame - t.start;
    if (age <= t.settle) return;
    if (late) t.lateDuring++;
    if (this.heldAt >= t.start) t.held = true;
    // A step up fits only if the phone answers it with a faster clock: still busier than 78 % of the frame at the end
    // of the trial means it had none to give.
    let full = t.dir>0 && k===this.phoneParticles ? this.util>.90 && this.utilLong>.88 :
      saturated || (t.dir > 0 && age >= t.settle + t.measure + t.ext && this.util > 0.78);
    const lateFail = t.lateDuring >= 2 + t.lateBefore * (age - t.settle) / 90 * 1.5;
    // The clock still well under its recent best: give the phone time to clock up (twice 30 frames at most).
    if (t.dir > 0 && full && !lateFail && this._lagging() && t.ext < 60) { if (age >= t.settle + t.measure + t.ext) t.ext += 30; full = false; }
    if (t.dir > 0 && (lateFail || full)) {
      // A step up that does not fit: take it back at once, remember the ceiling, wait longer before trying again.
      // (the ceiling is set so that where it was before the step still fits under it; never from a clock that was
      // still climbing, or from readings of the reference stage that were held)
      if (full && !t.held && !this._lagging()) { this.cap = Math.max(3, Math.min(this.cap, Math.max(this.work, t.before / 0.88))); this.lastSat = this.frame; }
      k.level = t.from; k.apply(t.from); this._changed('down');
      k.backoff = Math.min(7200, k.backoff * 2); k.blockedUntil = this.frame + k.backoff;
      this.onChange(k, t.to, t.from, 'step up did not fit', { work: this.work });
      this.trial = null; this.wait = SETTLE + 10; this.changes++; this._dirty = true;
      return;
    }
    const byLate = t.dir < 0 && t.mode !== 'gpu';
    if (age < t.settle + (byLate ? LATE_MEASURE : t.measure) + t.ext) return;
    const after = this.work, idx = Math.min(t.from, t.to);
    if (byLate) {
      // Judged by the late frames: kept only if clearly fewer came than before (t.lateBefore is a count per 90 frames).
      if (t.lateDuring > t.lateBefore * (LATE_MEASURE / 90) * 0.35) {
        k.level = t.from; k.apply(t.from); this._changed('up');
        k.uselessUntil = this.frame + 1800;
        this.onChange(k, t.to, t.from, 'late frames kept coming, put back', { late: t.lateDuring });
        this.changes++;
        // First time round every knob gets its try, straight away. After that, one try and then leave it be.
        if (this.lateBackoff > 300) this._lateGiveUp(true); else this.lateRecent = Math.max(this.lateRecent, 4);
      } else {
        this.onChange(k, t.from, t.to, 'kept', { late: t.lateDuring });
      }
    } else if (t.dir < 0 && (t.jump || t.before > this.cap * OVERLOAD) && (this._unsteady(t) || t.before - after >= Math.max(0.08, k.gainMs[idx] * 0.15))) {
      // Out of a big overload: kept; what it saved is not learned (the scene and the clock move too much to tell how
      // it splits over the steps). (One that clearly saved nothing in a steady scene is put back, below.)
      this.onChange(k, t.from, t.to, 'kept', { overload: true });
      if (t.jump) { this.trial = null; this.wait = 30; this._dirty = true; return; }   // (the phone clocks down after a big saving: let it settle)
    } else if (this._unsteady(t)) {
      // The eye moved or turned a lot, or a cast began: the before and after are different scenes, so nothing is
      // learned and the knob is not marked as useless. A step down is kept only if the work clearly fell (never if it
      // went up); otherwise it is put back and that knob rests (3 s, doubling while this repeats, at most a minute) so
      // the next step down tries another knob rather than pumping this one. A step up that did not fail is kept.
      if (t.dir < 0 && !(after < t.before - Math.max(0.08, k.gainMs[idx] * 0.15))) {
        k.level = t.from; k.apply(t.from); this._changed('up');
        k.unsteadyRest = Math.min(1800, (k.unsteadyRest || 45) * 2); k.uselessUntil = Math.max(k.uselessUntil, this.frame + k.unsteadyRest);
        this.onChange(k, t.to, t.from, 'scene changed, put back', { unsteady: true });
        this.changes++;
      } else this.onChange(k, t.from, t.to, 'kept', { unsteady: true });
    } else if (t.dir < 0) {
      const gain = t.before - after; k.unsteadyRest = 0;
      if (gain < Math.max(0.08, k.gainMs[idx] * 0.15)) {
        k.level = t.from; k.apply(t.from); this._changed('up');
        // What it saved is learned (so the knob sinks in the order), and it is left alone for half a minute, then a
        // minute, two... (the prairie's quick check tried the particles every three seconds for a minute, saving
        // nothing each time); a step that made things worse waits four times as long.
        const g = Math.max(0, gain);
        if (t.to - t.from === 1) { k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + g * 0.5 : g; k.gainKnown[idx] = 1; }
        k.uselessFor = Math.min(7200, (k.uselessFor || 450) * (gain <= 0 ? 4 : 2)); k.uselessUntil = this.frame + k.uselessFor;
        this.onChange(k, t.to, t.from, 'saved nothing, put back', { gain });
        this.changes++;
      } else {
        k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + gain * 0.5 : gain; k.gainKnown[idx] = 1;
        this.onChange(k, t.from, t.to, 'kept', { gain });
      }
    } else {
      const cost = Math.max(0.05, after - t.before);
      k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + cost * 0.5 : cost; k.gainKnown[idx] = 1;
      this.onChange(k, t.from, t.to, 'kept', { cost });
    }
    this.trial = null; this.wait = 6; this._dirty = true;
  }

  // Nothing cured the late frames: stop trying for a while, longer each time, and (unless the page's own work is
  // what is slow) take them as coming from outside the game meanwhile.
  _lateGiveUp(outside) {
    this.lateHold = this.frame + this.lateBackoff; if (outside) this.outsideUntil = this.lateHold;
    this.lateBackoff = Math.min(7200, this.lateBackoff * 2);
    for (const k of this.knobs) k.uselessUntil = 0;
  }

  // ---------------------------------------------------------------- steering on finish time (no stopwatch)
  _updateTime(late) {
    if (late) this.lastTrouble = this.frame;
    if (this.trial) { this._trialTime(late); return; }
    if (this.wait > 0) { this.wait--; if (!late) return; }
    if (this.total.count < 12) return;
    // thresholds sit above the plateau that savings could not move
    const budget = Math.min(this.target - 2, Math.max(this.budget, this.plateau + 2)), limit = Math.min(this.target - 1, Math.max(this.limit, this.plateau + 4));
    const busy = this.total.quantile(0.9, 24), peak = this.total.max(6);
    if (late || peak > limit || busy > budget) {
      this._stepDown(late ? 'late frame' : peak > limit ? 'near the limit' : 'over budget', busy);
      return;
    }
    if (this.frame - this.lastTrouble > 150 && this.total.count >= 90) {
      const p95 = this.total.quantile(0.95, 90), comfort = Math.max(this.comfort, this.plateau + 0.5);
      if (p95 >= comfort) return;
      let best = null, bestLoss = -1;
      for (const k of this.knobs) {
        if (k.level <= k.min || k.blockedUntil > this.frame) continue;
        if (p95 + k.gainMs[k.level - 1] * 1.25 > budget - 1.0) continue;
        if (k.loss[k.level - 1] > bestLoss) { best = k; bestLoss = k.loss[k.level - 1]; }
      }
      if (best) this._begin(best, best.level - 1, +1, 'spare time', p95); else this.wait = 30;
    }
  }

  _trialTime(late) {
    const t = this.trial, k = t.knob, age = this.frame - t.start;
    if (age <= SETTLE) return;
    const v = this.total.last(); if (v > t.peak) t.peak = v;
    if (late) t.lateDuring++;
    const limit = Math.min(this.target - 1, Math.max(this.limit, this.plateau + 4));
    if (t.dir > 0 && (t.lateDuring > 0 || t.peak > limit)) {
      k.level = t.from; k.apply(t.from);
      k.blockedUntil = this.frame + k.backoff; k.backoff = Math.min(3600, k.backoff * 2);
      this.onChange(k, t.to, t.from, 'step up did not fit', { peak: t.peak });
      this.trial = null; this.wait = SETTLE + 10; this.changes++;
      return;
    }
    if (age < SETTLE + MEASURE) return;
    const after = this.total.quantile(0.9, MEASURE), idx = Math.min(t.from, t.to);
    if (t.dir < 0) {
      const gain = t.before - after;
      if (gain < Math.max(0.5, k.gainMs[idx] * 0.2)) {
        // Cured nothing: put it back. A finish time that savings cannot move is the GPU idling along at a low
        // clock, not a sign of trouble: remember it as the plateau, so it is not chased again.
        k.level = t.from; k.apply(t.from);
        k.uselessUntil = this.frame + 600; this.kindBlocked[k.kind] = this.frame + 300;
        this.plateau = Math.max(this.plateau, Math.min(t.before, this.target - 5));
        this.onChange(k, t.to, t.from, 'saved nothing, put back', { gain });
        this.changes++;
      } else {
        k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + gain * 0.5 : gain; k.gainKnown[idx] = 1;
        this.onChange(k, t.from, t.to, 'kept', { gain });
      }
    } else {
      const cost = Math.max(0, after - t.before);
      k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + cost * 0.5 : Math.max(cost, 0.3); k.gainKnown[idx] = 1;
      this.onChange(k, t.from, t.to, 'kept', { cost });
    }
    this.trial = null; this.wait = 6;
  }

  // ---------------------------------------------------------------- shared
  _pageBound() {
    const js = this.js.quantile(0.9, 24), total = this.total.quantile(0.9, 24);
    return js > this.jsLimit && js > total * 0.4;
  }

  // cause: 'gpu' (too much GPU work: never page knobs), 'page' (only page knobs), 'late' (late frames with room on
  // the GPU: GPU knobs, judged by the late frames), or none (the fallback decides from the page's share of the time).
  // Returns false when there was nothing left to try.
  _stepDown(why, before = this.work, cause = '', spare = null) {
    const pageBound = cause ? cause === 'page' : this._pageBound();
    const best = this._pick(pageBound, spare);
    if (!best) {
      // Nothing left that is known to help: what was ruled out stays ruled out until its time is up (it was found
      // to save nothing), and the governor waits a while before looking again.
      this.kindBlocked.pixels = this.kindBlocked.work = this.kindBlocked.page = 0;
      this.wait = spare ? 15 : 240; this.lastReason = why + ', nothing left to give up';
      return false;
    }
    this._backoff(best);
    this._begin(best, best.level + 1, -1, why + (!cause && pageBound ? ' (page work is slow)' : ''), before, cause);
    return true;
  }
  // The knob to step down: the least look lost per ms saved.
  _pick(pageBound, spare = null) {
    let best = null, bestR = 0;
    for (const k of this.knobs) {
      if (k === spare || k.level >= k.levels - 1) continue;
      if (pageBound !== (k.kind === 'page')) continue;            // slow page: only page knobs. Otherwise: never them.
      if (this.kindBlocked[k.kind] > this.frame) continue;
      if (k.uselessUntil > this.frame) continue;
      const r = this._rank(k, k.level);
      if (!best || r < bestR) { best = k; bestR = r; }
    }
    return best;
  }
  // A knob that has to come down soon after it went up waits longer before it goes up again.
  _backoff(k) {
    if (this.frame - k.lastUp < 900) k.backoff = Math.min(7200, k.backoff * 2); else k.backoff = Math.max(150, k.backoff / 2);
    k.blockedUntil = this.frame + k.backoff;
  }
  // A big overload: a knob jumps by as many levels (up to 3) as its savings say are needed to get under the ceiling;
  // resolution goes straight to the level whose pixels fit (work taken as all per pixel, so it never cuts too far).
  // The knob is the one whose whole jump loses least look per ms it is expected to save.
  _jump() {
    const fit = this.cap * this.fill;
    let best = null, bestTo = 0, bestR = 0;
    for (const k of this.knobs) {
      if (k === this.compactPixels) continue; // Only allow a measured single step on this canvas.
      if (k.level >= k.levels - 1 || k.kind === 'page' || this.kindBlocked[k.kind] > this.frame || k.uselessUntil > this.frame) continue;
      let to = k.level + 1, loss = k.loss[k.level], save;
      if (k.pixels) {
        const want = k.pixels[k.level] * fit / this.work;
        while (to < k.levels - 1 && k.pixels[to] > want) { loss += k.loss[to]; to++; }
        save = this.work * (1 - k.pixels[to] / k.pixels[k.level]);
      } else {
        let need = this.work - fit - k.gainMs[k.level]; save = this._rankGain(k, k.level);
        const steps=k===this.phoneParticles ? 1 : 3;
        while (to < k.levels - 1 && to - k.level < steps && need > 0) { need -= k.gainMs[to]; loss += k.loss[to]; save += this._rankGain(k, to); to++; }
      }
      const r = loss / Math.max(save, 0.05);
      if (!best || r < bestR) { best = k; bestTo = to; bestR = r; }
    }
    if (!best) return false;
    // (not the usual back-off: when a short overload ends, the jumped knob may come back as soon as a step up fits,
    // in its turn by look per ms, so resolution is not left at the floor while the other knobs take the spare capacity)
    best.blockedUntil = this.frame + JUMP_SETTLE + JUMP_MEASURE + 30;
    if (!(best.jumpedFrom >= 0) || best.level < best.jumpedFrom) best.jumpedFrom = best.level;
    this._begin(best, bestTo, -1, 'far over the work ceiling', this.work, 'gpu');
    this.trial.jump = true; this.trial.settle = JUMP_SETTLE; this.trial.measure = JUMP_MEASURE; this._changed('jump', JUMP_SETTLE);
    return true;
  }

  _begin(knob, to, dir, why, before, mode = '') {
    const from = knob.level, c = this.ctx;
    if (knob === this.phonePixels && dir < 0) this.phoneLastDrop = this.frame;
    if (dir > 0 && knob.jumpedFrom >= 0 && to <= knob.jumpedFrom) knob.jumpedFrom = -1;
    knob.level = to; knob.apply(to);
    if (dir > 0) knob.lastUp = this.frame;
    this.trial = { knob, from, to, dir, before, start: this.frame, why, mode, lateDuring: 0, lateBefore: this.lateRecent, peak: 0,
      settle: SETTLE, measure: MEASURE, ext: 0, jump: false, held: false,
      x0: c.x, z0: c.z, yaw0: c.yaw, above: c.above, cast0: c.casting, moved: 0, turned: 0, cast: false };
    this.changes++; this._dirty = true; this._changed(dir > 0 ? 'up' : 'down');
    this.onChange(knob, from, to, why, null);
  }

  describe() { return this.knobs.map(k => `${k.name}=${k.level}`).join(' '); }
}
