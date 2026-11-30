// Adaptive quality governor.
//
// The one thing it protects is a steady 30 frames a second: every frame must be finished by the GPU well inside
// its 33.3 ms. It watches three numbers per frame:
//   interval : time since the previous drawn frame (33.3 when all is well)
//   js       : the page's own work for the frame
//   total    : from the start of the frame until the GPU has finished it
// and it owns a set of knobs. Each knob has levels from 0 (best looking) to n-1 (cheapest), a kind
// ('pixels', 'work' or 'page') and, per level, how much is lost to the eye by stepping down from it.
//
// Rules it follows:
//   - Spare time is turned into quality one step at a time, and only when the step is predicted to fit.
//   - Trouble (a late frame, or the total creeping to its limit) takes a step down at once, cheapest loss first.
//   - A saving is a trial: it is measured, and if it cured nothing it is put back and that kind of knob is
//     left alone for a while (lower resolution cures only slow pixels).
//   - If the page's own work is what is slow, pixel and GPU knobs are not touched.
//   - The physics is never a knob that can reach "off": its cheapest level is still a running simulation.

import { Ring } from './stats.js';

const SETTLE = 8;      // frames to ignore after a change
const MEASURE = 20;    // frames to measure a trial over

export class Governor {
  constructor(opt = {}) {
    // First guesses from the phone's probe, to be corrected from the benchmark's own table of when frames come late.
    // The phone clocks its GPU down when the load is light: even an easy frame is "finished" only about 20 ms
    // after it started (and the finished signal itself arrives about 4 ms late). So a total near 20 ms is the
    // GPU idling along, not a sign of trouble, and the thresholds sit above that plateau.
    this.target = opt.target ?? 33.333;       // frame time aimed for
    this.limit = opt.limit ?? 30.0;           // a total above this risks a late frame
    this.budget = opt.budget ?? 27.0;         // step down when the busy end of the window passes this
    this.comfort = opt.comfort ?? 24.0;       // step up only when the window sits below this
    this.jsLimit = opt.jsLimit ?? 9.0;        // the page's own work is the problem above this
    this.onChange = opt.onChange || (() => {});   // (knob, from, to, why, info)
    this.enabled = true;
    this.knobs = [];
    this.total = new Ring(128); this.js = new Ring(128); this.interval = new Ring(128);
    this.frame = 0;
    this.lastLate = -1e9;      // frame number of the last late frame
    this.wait = 0;             // frames to wait before deciding again
    this.trial = null;         // { knob, from, to, dir, before, start, why }
    this.kindBlocked = { pixels: 0, work: 0, page: 0 };   // frame number until which a kind is known not to help
    this.changes = 0;
    this.lastReason = '';
  }

  // levels: number of levels. loss: array (length levels-1) of visual loss for stepping from level i to i+1.
  // apply(level): makes it so, without allocating or compiling anything.
  // gain: optional first guess (ms) of what one step saves.
  addKnob({ name, kind, levels, level = 0, loss, apply, gain = 2.0, min = 0 }) {
    const k = { name, kind, levels, level, min, loss: loss || new Array(levels - 1).fill(1), apply,
      gainMs: new Float32Array(Math.max(1, levels - 1)).fill(gain), gainKnown: new Uint8Array(Math.max(1, levels - 1)),
      blockedUntil: 0, backoff: 150, uselessUntil: 0 };
    this.knobs.push(k);
    apply(level);
    return k;
  }
  knob(name) { return this.knobs.find(k => k.name === name); }

  // Sets a knob directly (benchmark part costing, or a fixed setting). The governor leaves trials alone meanwhile.
  force(name, level) { const k = this.knob(name); if (k && k.level !== level) { k.level = level; k.apply(level); } this.trial = null; this.wait = SETTLE; }

  // Call once per drawn frame. total may be an estimate from a few frames ago: only windows of it are used.
  update(interval, js, total, refresh = 16.667) {
    this.frame++;
    this.interval.push(interval); this.js.push(js); this.total.push(total);
    const late = interval > this.target + refresh * 0.5 || total > this.target;
    if (late) this.lastLate = this.frame;
    if (!this.enabled) return;

    if (this.trial) { this._runTrial(late); return; }
    if (this.wait > 0) { this.wait--; if (!late) return; }
    if (this.total.count < 12) return;

    const busy = this.total.quantile(0.9, 24);          // the busy end of the last 0.8 s
    const peak = this.total.max(6);
    if (late || peak > this.limit || busy > this.budget) {
      const why = late ? 'late frame' : peak > this.limit ? 'near the limit' : 'over budget';
      this._stepDown(why, busy, late || peak > this.limit);
      return;
    }
    // Spare time: only after a calm stretch.
    if (this.frame - this.lastLate > 150 && this.total.count >= 90) {
      const p95 = this.total.quantile(0.95, 90);
      if (p95 < this.comfort) this._stepUp(p95);
    }
  }

  _pageBound() {
    const js = this.js.quantile(0.9, 24), total = this.total.quantile(0.9, 24);
    return js > this.jsLimit && js > total * 0.4;
  }

  _stepDown(why, busy, urgent) {
    const pageBound = this._pageBound();
    let best = null;
    for (const k of this.knobs) {
      if (k.level >= k.levels - 1) continue;
      if (pageBound !== (k.kind === 'page')) continue;            // slow page: only page knobs. Otherwise: never them.
      if (this.kindBlocked[k.kind] > this.frame) continue;
      if (k.uselessUntil > this.frame) continue;
      const loss = k.loss[k.level];
      if (!best || loss < best.loss[best.level]) best = k;
    }
    if (!best) {
      // Nothing left that is known to help: forget what was ruled out, so the next call can try again.
      this.kindBlocked.pixels = this.kindBlocked.work = this.kindBlocked.page = 0;
      for (const k of this.knobs) k.uselessUntil = 0;
      this.wait = 30; this.lastReason = why + ', nothing left to give up';
      return;
    }
    this._begin(best, best.level + 1, -1, why + (pageBound ? ' (page work is slow)' : ''), busy);
  }

  _stepUp(p95) {
    // Give back first what cost the eye most to lose.
    let best = null, bestLoss = -1;
    for (const k of this.knobs) {
      if (k.level <= k.min) continue;
      if (k.blockedUntil > this.frame) continue;
      const predicted = p95 + k.gainMs[k.level - 1] * 1.25;
      if (predicted > this.budget - 1.0) continue;
      const loss = k.loss[k.level - 1];
      if (loss > bestLoss) { best = k; bestLoss = loss; }
    }
    if (best) this._begin(best, best.level - 1, +1, 'spare time', p95);
    else this.wait = 30;
  }

  _begin(knob, to, dir, why, before) {
    const from = knob.level;
    knob.level = to; knob.apply(to);
    this.trial = { knob, from, to, dir, before, start: this.frame, why, lateDuring: 0, peak: 0 };
    this.changes++;
    this.onChange(knob, from, to, why, null);
  }

  _runTrial(late) {
    const t = this.trial, k = t.knob;
    const age = this.frame - t.start;
    if (age <= SETTLE) return;
    const v = this.total.last();
    if (v > t.peak) t.peak = v;
    if (late) t.lateDuring++;
    if (t.dir > 0 && (t.lateDuring > 0 || t.peak > this.limit)) {
      // A step up that does not fit: take it back at once and wait longer before trying it again.
      k.level = t.from; k.apply(t.from);
      k.blockedUntil = this.frame + k.backoff; k.backoff = Math.min(3600, k.backoff * 2);
      this.onChange(k, t.to, t.from, 'step up did not fit', { peak: t.peak });
      this.trial = null; this.wait = SETTLE + 10; this.changes++;
      return;
    }
    if (age < SETTLE + MEASURE) return;
    const after = this.total.quantile(0.9, MEASURE);
    const idx = Math.min(t.from, t.to);                       // the step between level idx and idx+1
    if (t.dir < 0) {
      const gain = t.before - after;
      if (gain < Math.max(0.5, k.gainMs[idx] * 0.2)) {
        // Cured nothing: put it back, and leave this kind of saving alone for a while.
        k.level = t.from; k.apply(t.from);
        k.uselessUntil = this.frame + 600; this.kindBlocked[k.kind] = this.frame + 300;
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

  describe() { return this.knobs.map(k => `${k.name}=${k.level}`).join(' '); }
}
