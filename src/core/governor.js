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
// Without a GPU stopwatch it falls back to the finish time, and learns the idle plateau from savings that
// saved nothing.

import { Ring } from './stats.js';

const SETTLE = 8;      // frames to ignore after a change
const MEASURE = 24;    // frames to measure a trial over (a multiple of 4: slow fields run every 4th frame)
const LATE_MEASURE = 120;   // and when the question is whether late frames stopped

export class Governor {
  constructor(opt = {}) {
    this.target = opt.target ?? 33.333;       // frame time aimed for
    // ---- steering on work (needs the GPU's stopwatch)
    // The ceiling: ms of work at full clock per frame that the warm phone can sustain (from the benchmark's ladder).
    this.capCool = opt.cap ?? 11.0;
    this.cap = this.capCool;
    this.fill = opt.fill ?? 0.8;              // share of the ceiling to use
    this.satUtil = opt.satUtil ?? 0.80;       // GPU busy for more than this share of the frame, for half a second: no faster clock left
    this.ref = 0;                             // time of the reference stage at full clock, ms (0 = not known)
    this.busy = new Ring(64); this.works = new Ring(64); this.lastRef = 0;
    this.clock = 0; this.work = 0; this.util = 0; this.utilLong = 0;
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
  }

  // levels: number of levels. loss: array (length levels-1) of visual loss for stepping from level i to i+1.
  // apply(level): makes it so, without allocating or compiling anything.
  // gain: first guess of what one step saves (ms of work at full clock; ms of finish time in the fallback).
  addKnob({ name, kind, levels, level = 0, loss, apply, gain = 1.0, min = 0 }) {
    const k = { name, kind, levels, level, min, loss: loss || new Array(levels - 1).fill(1), apply,
      gainMs: new Float32Array(Math.max(1, levels - 1)).fill(gain), gainKnown: new Uint8Array(Math.max(1, levels - 1)),
      blockedUntil: 0, backoff: 150, uselessUntil: 0, lastUp: -1e9 };
    this.knobs.push(k);
    apply(level);
    return k;
  }
  knob(name) { return this.knobs.find(k => k.name === name); }

  // Sets a knob directly (benchmark, or a fixed setting). The governor leaves trials alone meanwhile.
  force(name, level) { const k = this.knob(name); if (k && k.level !== level) { k.level = level; k.apply(level); } this.trial = null; this.wait = SETTLE; }

  // Forgets recent readings (after the benchmark has been adding load of its own) and waits for fresh ones.
  settle() { this.busy.clear(); this.works.clear(); this.trial = null; this.wait = 30; this.lastTrouble = this.frame; }
  // The time of the reference stage with the GPU at full clock (measured during a burst of load while loading).
  setReference(ms) { if (ms > 0) this.ref = ms; }
  // Call when the GPU's stopwatch reports a frame: how long it worked, and how long the reference stage took (0 if it did not run).
  // (The reference stage may run only every other frame; its last reading stands in between.)
  workSample(busy, refMs) {
    if (refMs > 0) { this.lastRef = this.lastRef > 0 ? this.lastRef * 0.7 + refMs * 0.3 : refMs; }
    if (!(busy > 0) || !(this.lastRef > 0) || !(this.ref > 0)) return;
    const clock = Math.min(1, this.ref / this.lastRef);
    if (this.lastRef < this.ref) this.ref += (this.lastRef - this.ref) * 0.02;      // it can run faster than was learned: take that on, gently
    this.busy.push(busy); this.works.push(busy * clock); this.clock = clock;
  }

  _work() {
    if (!(this.ref > 0) || this.works.count < 16) return false;
    this.util = this.busy.mean(16) / this.target; this.utilLong = this.busy.mean(32) / this.target; this.work = this.works.mean(24);
    return true;
  }

  // Call once per drawn frame. total may be from a few frames ago: only windows of it are used.
  update(interval, js, total, refresh = 16.667) {
    this.frame++;
    this.interval.push(interval); this.js.push(js); this.total.push(total);
    const late = interval > this.target + refresh * 0.5;
    this.lateRecent = this.lateRecent * (1 - 1 / 90) + (late ? 1 : 0);
    const byWork = this._work();
    if (!this.enabled || this.frame < 45) return;     // (the first second and a half after loading settles by itself)
    if (byWork) this._updateWork(late);
    else if (this.ref > 0) return;                    // a stopwatch is there: wait for its first readings
    else this._updateTime(late || total > this.target);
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

    if (saturated) {
      // The GPU is busy nearly all of the frame: it is on its fastest clock (for how warm the phone is) and this is its limit.
      this.cap = Math.max(3, Math.min(this.cap, this.work));
      this._stepDown('the GPU has no faster clock left', this.work, 'gpu'); return;
    }
    if (this.work > this.cap * 0.9) { this._stepDown('over the work ceiling', this.work, 'gpu'); return; }
    if (lateOften && this.frame >= this.lateHold) {
      // Late frames with room on the GPU: slow page work, bursts (a screen full of see-through layers), or something
      // outside the game. Try the cheapest saving; it is kept only if the late frames stop.
      const page = this.js.quantile(0.9, 24) > this.jsLimit;
      if (!this._stepDown(page ? 'late frames, page work is slow' : 'late frames', this.work, page ? 'page' : 'late')) this._lateGiveUp(!page);
      return;
    }
    if (this.frame - this.lastTrouble > 150 && (outside || this.lateRecent < 1)) this._stepUpWork();
  }

  _stepUpWork() {
    let best = null, bestLoss = -1;
    for (const k of this.knobs) {
      if (k.level <= k.min || k.kind === 'page') continue;
      if (k.blockedUntil > this.frame) continue;
      if (this.work + k.gainMs[k.level - 1] * 1.2 > this.cap * this.fill) continue;
      const loss = k.loss[k.level - 1];
      if (loss > bestLoss) { best = k; bestLoss = loss; }
    }
    if (best) this._begin(best, best.level - 1, +1, 'spare capacity', this.work);
    else this.wait = 30;
  }

  _trialWork(late, saturated) {
    const t = this.trial, k = t.knob, age = this.frame - t.start;
    if (age <= SETTLE) return;
    if (late) t.lateDuring++;
    // A step up fits only if the phone answers it with a faster clock: still busier than 78 % of the frame at the end
    // of the trial means it had none to give.
    const full = saturated || (t.dir > 0 && age >= SETTLE + MEASURE && this.util > 0.78);
    if (t.dir > 0 && (t.lateDuring >= 2 + t.lateBefore * (age - SETTLE) / 90 * 1.5 || full)) {
      // A step up that does not fit: take it back at once, remember the ceiling, wait longer before trying again.
      // (the ceiling is set so that where it was before the step still fits under it)
      if (full) { this.cap = Math.max(3, Math.min(this.cap, Math.max(this.work, t.before / 0.88))); this.lastSat = this.frame; }
      k.level = t.from; k.apply(t.from);
      k.backoff = Math.min(7200, k.backoff * 2); k.blockedUntil = this.frame + k.backoff;
      this.onChange(k, t.to, t.from, 'step up did not fit', { work: this.work });
      this.trial = null; this.wait = SETTLE + 10; this.changes++;
      return;
    }
    const byLate = t.dir < 0 && t.mode !== 'gpu';
    if (age < SETTLE + (byLate ? LATE_MEASURE : MEASURE)) return;
    const after = this.work, idx = Math.min(t.from, t.to);
    if (byLate) {
      // Judged by the late frames: kept only if clearly fewer came than before (t.lateBefore is a count per 90 frames).
      if (t.lateDuring > t.lateBefore * (LATE_MEASURE / 90) * 0.35) {
        k.level = t.from; k.apply(t.from);
        k.uselessUntil = this.frame + 1800;
        this.onChange(k, t.to, t.from, 'late frames kept coming, put back', { late: t.lateDuring });
        this.changes++;
        // First time round every knob gets its try, straight away. After that, one try and then leave it be.
        if (this.lateBackoff > 300) this._lateGiveUp(true); else this.lateRecent = Math.max(this.lateRecent, 4);
      } else {
        this.onChange(k, t.from, t.to, 'kept', { late: t.lateDuring });
      }
    } else if (t.dir < 0) {
      const gain = t.before - after;
      if (gain < Math.max(0.08, k.gainMs[idx] * 0.15)) {
        k.level = t.from; k.apply(t.from);
        // (left alone for half a minute, then a minute, two... : the prairie's quick check tried the particles every
        // three seconds for a minute, saving nothing each time)
        k.uselessFor = Math.min(7200, (k.uselessFor || 450) * 2); k.uselessUntil = this.frame + k.uselessFor;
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
    this.trial = null; this.wait = 6;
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
  _stepDown(why, before = this.work, cause = '') {
    const pageBound = cause ? cause === 'page' : this._pageBound();
    let best = null;
    for (const k of this.knobs) {
      if (k.level >= k.levels - 1) continue;
      if (pageBound !== (k.kind === 'page')) continue;            // slow page: only page knobs. Otherwise: never them.
      if (this.kindBlocked[k.kind] > this.frame) continue;
      if (k.uselessUntil > this.frame) continue;
      if (!best || k.loss[k.level] < best.loss[best.level]) best = k;
    }
    if (!best) {
      // Nothing left that is known to help: what was ruled out stays ruled out until its time is up (it was found
      // to save nothing), and the governor waits a while before looking again.
      this.kindBlocked.pixels = this.kindBlocked.work = this.kindBlocked.page = 0;
      this.wait = 240; this.lastReason = why + ', nothing left to give up';
      return false;
    }
    // A knob that has to come down soon after it went up waits longer before it goes up again.
    if (this.frame - best.lastUp < 900) best.backoff = Math.min(7200, best.backoff * 2); else best.backoff = Math.max(150, best.backoff / 2);
    best.blockedUntil = this.frame + best.backoff;
    this._begin(best, best.level + 1, -1, why + (!cause && pageBound ? ' (page work is slow)' : ''), before, cause);
    return true;
  }

  _begin(knob, to, dir, why, before, mode = '') {
    const from = knob.level;
    knob.level = to; knob.apply(to);
    if (dir > 0) knob.lastUp = this.frame;
    this.trial = { knob, from, to, dir, before, start: this.frame, why, mode, lateDuring: 0, lateBefore: this.lateRecent, peak: 0 };
    this.changes++;
    this.onChange(knob, from, to, why, null);
  }

  describe() { return this.knobs.map(k => `${k.name}=${k.level}`).join(' '); }
}
