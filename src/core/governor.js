// Adaptive quality governor.
//
// The one thing it protects is a steady 30 frames a second. It owns a set of knobs; each knob has levels from
// 0 (best looking) to n-1 (cheapest), a kind ('pixels', 'work' or 'page') and, per level, how much is lost to
// the eye by stepping down from it.
//
// What it steers on (learned the hard way from the phone's first benchmark):
//   The phone clocks its GPU down when the load is light, so "time until the GPU has finished the frame" sits
//   near 22 ms whether the frame is easy or twice as heavy. Steering on that time, the first governor gave up
//   every bit of quality and gained nothing. So this one uses the GPU's own stopwatch:
//     busy   how long the GPU worked on the frame (the sum of its passes), at whatever clock it was on
//     clock  how fast it was clocked, read off a stage that always does the same work: its time at full clock
//            (learned while loading) divided by its time now
//     work   busy x clock = the frame's work in "milliseconds at full clock": the one number that does not
//            move when the phone changes the GPU's clock
//   and it keeps `work` under a ceiling `cap`: the work per frame at which the phone runs out of clock.
//   The ceiling is learned: when the GPU is busy for most of the frame (it has no faster clock left) or a
//   frame comes late, the work at that moment is the ceiling now; it creeps back up slowly afterwards, which
//   is how a phone that has cooled gets its quality back.
//
// Rules it follows:
//   - Spare capacity is turned into quality one step at a time, and only when the step is predicted to fit.
//   - Trouble takes a step down at once, cheapest loss first.
//   - A saving is a trial: it is measured (in work, so the phone's clock cannot hide it), and if it saved
//     nothing it is put back and that knob is left alone for a while.
//   - If the page's own work is what is slow, pixel and GPU knobs are not touched.
//   - The physics is never a knob that can reach "off": its cheapest level is still a running simulation.
// Without a GPU stopwatch it falls back to the finish time, and learns the idle plateau from savings that
// saved nothing.

import { Ring } from './stats.js';

const SETTLE = 8;      // frames to ignore after a change
const MEASURE = 24;    // frames to measure a trial over (a multiple of 4: slow fields run every 4th frame)

export class Governor {
  constructor(opt = {}) {
    this.target = opt.target ?? 33.333;       // frame time aimed for
    // ---- steering on work (needs the GPU's stopwatch)
    // First guess of the ceiling: ms of work at full clock per frame. The first benchmark ran about 11.5 ms of work at
    // 45 % GPU use with clock to spare, so 14 is a cautious start; the benchmark's ladder is there to replace it.
    this.capCool = opt.cap ?? 14.0;
    this.cap = this.capCool;
    this.fill = opt.fill ?? 0.8;              // share of the ceiling to use
    this.satUtil = opt.satUtil ?? 0.62;       // GPU busy for more than this share of the frame: no faster clock left
    this.ref = 0;                             // time of the reference stage at full clock, ms (0 = not known)
    this.busy = new Ring(64); this.refNow = new Ring(64);
    this.clock = 0; this.work = 0; this.util = 0;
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
    this.lateRecent = 0;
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
      blockedUntil: 0, backoff: 150, uselessUntil: 0 };
    this.knobs.push(k);
    apply(level);
    return k;
  }
  knob(name) { return this.knobs.find(k => k.name === name); }

  // Sets a knob directly (benchmark, or a fixed setting). The governor leaves trials alone meanwhile.
  force(name, level) { const k = this.knob(name); if (k && k.level !== level) { k.level = level; k.apply(level); } this.trial = null; this.wait = SETTLE; }

  // Forgets recent readings (after the benchmark has been adding load of its own) and waits for fresh ones.
  settle() { this.busy.clear(); this.refNow.clear(); this.trial = null; this.wait = 30; this.lastTrouble = this.frame; }
  // The time of the reference stage with the GPU at full clock (measured during a burst of load while loading).
  setReference(ms) { if (ms > 0) this.ref = ms; }
  // Call when the GPU's stopwatch reports a frame: how long it worked, and how long the reference stage took (0 if it did not run).
  workSample(busy, refMs) { if (busy > 0) this.busy.push(busy); if (refMs > 0) this.refNow.push(refMs); }

  _work() {
    if (!(this.ref > 0) || this.busy.count < 16 || this.refNow.count < 8) return false;
    const now = this.refNow.quantile(0.5, 16);
    if (now < this.ref) this.ref += (now - this.ref) * 0.05;           // it can run faster than was learned: take that on, gently
    this.clock = Math.min(1, this.ref / now);
    const busy = this.busy.mean(16);
    this.util = busy / this.target; this.work = busy * this.clock;
    return true;
  }

  // Call once per drawn frame. total may be from a few frames ago: only windows of it are used.
  update(interval, js, total, refresh = 16.667) {
    this.frame++;
    this.interval.push(interval); this.js.push(js); this.total.push(total);
    const late = interval > this.target + refresh * 0.5 || total > this.target + 5;
    const byWork = this._work();
    if (!this.enabled || this.frame < 45) return;     // (the first second and a half after loading settles by itself)
    if (byWork) this._updateWork(late);
    else if (this.ref > 0) return;                    // a stopwatch is there: wait for its first readings
    else this._updateTime(late || total > this.target);
  }

  // ---------------------------------------------------------------- steering on work
  _updateWork(late) {
    if (this.cap < this.capCool) this.cap = Math.min(this.capCool, this.cap + 0.0005);    // about a millisecond in a minute
    const saturated = this.util > this.satUtil;
    if (late || saturated) this.lastTrouble = this.frame;
    if (this.trial) { this._trialWork(late, saturated); return; }
    if (this.wait > 0) { this.wait--; if (!late && !saturated) return; }

    if (saturated) {
      // The GPU is busy most of the frame: it is on its fastest clock (for how warm the phone is) and this is its limit.
      this.cap = Math.max(2, Math.min(this.cap, this.work));
      this._stepDown('the GPU has no faster clock left'); return;
    }
    if (late) { this._stepDown('late frame'); return; }
    if (this.work > this.cap * 0.9) { this._stepDown('over the work ceiling'); return; }
    if (this.frame - this.lastTrouble > 150) this._stepUpWork();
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
    if (t.dir > 0 && (late || saturated)) {
      // A step up that does not fit: take it back at once, remember the ceiling, wait longer before trying again.
      // (the ceiling is set so that where it was before the step still fits under it)
      if (saturated) this.cap = Math.max(2, Math.min(this.cap, Math.max(this.work, t.before / 0.88)));
      k.level = t.from; k.apply(t.from);
      k.blockedUntil = this.frame + k.backoff; k.backoff = Math.min(3600, k.backoff * 2);
      this.onChange(k, t.to, t.from, 'step up did not fit', { work: this.work });
      this.trial = null; this.wait = SETTLE + 10; this.changes++;
      return;
    }
    if (age < SETTLE + MEASURE) return;
    const after = this.work, idx = Math.min(t.from, t.to);
    if (t.dir < 0) {
      const gain = t.before - after;
      if (gain < Math.max(0.08, k.gainMs[idx] * 0.15)) {
        k.level = t.from; k.apply(t.from);
        k.uselessUntil = this.frame + 900;
        this.onChange(k, t.to, t.from, 'saved nothing, put back', { gain });
        this.changes++;
      } else {
        k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + gain * 0.5 : gain; k.gainKnown[idx] = 1;
        this.onChange(k, t.from, t.to, 'kept', { gain });
      }
    } else {
      const cost = Math.max(0.05, after - t.before);
      k.gainMs[idx] = k.gainKnown[idx] ? k.gainMs[idx] * 0.5 + cost * 0.5 : cost; k.gainKnown[idx] = 1;
      k.backoff = 150;
      this.onChange(k, t.from, t.to, 'kept', { cost });
    }
    this.trial = null; this.wait = 6;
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
      k.backoff = 150;
      this.onChange(k, t.from, t.to, 'kept', { cost });
    }
    this.trial = null; this.wait = 6;
  }

  // ---------------------------------------------------------------- shared
  _pageBound() {
    const js = this.js.quantile(0.9, 24), total = this.total.quantile(0.9, 24);
    return js > this.jsLimit && js > total * 0.4;
  }

  _stepDown(why, before = this.work) {
    const pageBound = this._pageBound();
    let best = null;
    for (const k of this.knobs) {
      if (k.level >= k.levels - 1) continue;
      if (pageBound !== (k.kind === 'page')) continue;            // slow page: only page knobs. Otherwise: never them.
      if (this.kindBlocked[k.kind] > this.frame) continue;
      if (k.uselessUntil > this.frame) continue;
      if (!best || k.loss[k.level] < best.loss[best.level]) best = k;
    }
    if (!best) {
      // Nothing left that is known to help: forget what was ruled out, so a later call can try again.
      this.kindBlocked.pixels = this.kindBlocked.work = this.kindBlocked.page = 0;
      for (const k of this.knobs) k.uselessUntil = 0;
      this.wait = 60; this.lastReason = why + ', nothing left to give up';
      return;
    }
    this._begin(best, best.level + 1, -1, why + (pageBound ? ' (page work is slow)' : ''), before);
  }

  _begin(knob, to, dir, why, before) {
    const from = knob.level;
    knob.level = to; knob.apply(to);
    this.trial = { knob, from, to, dir, before, start: this.frame, why, lateDuring: 0, peak: 0 };
    this.changes++;
    this.onChange(knob, from, to, why, null);
  }

  describe() { return this.knobs.map(k => `${k.name}=${k.level}`).join(' '); }
}
