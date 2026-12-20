// Draw at the refresh nearest each 30 Hz deadline. Carry fractional
// refreshes on displays where 30 doesn't divide evenly into the rate.
export function lateThreshold(target, refresh) {
  // A 72 Hz display needs a mix of two- and three-refresh intervals.
  // Allow the longer one and a little timestamp rounding. Ignore small
  // calibration errors close to a whole multiple (60, 90, 120 Hz).
  const ticks = target / refresh;
  const nearest = Math.round(ticks);
  if (Math.abs(ticks-nearest) <= .08 || !(refresh > 0)) return target + refresh*.5;
  return Math.max(target + refresh*.5, Math.ceil(ticks)*refresh + 1);
}

export class Pacer {
  constructor() {
    this.refresh = 1000 / 60;      // measured at start
    this.target = 1000 / 30;
    this.running = false;
    this.onFrame = null;           // return false to defer a frame without consuming time
    this._raf = null;
    this._deadline = 0;
    this.lastFrame = 0;
    this.frames = 0;
    this.calibrated = false;
    this._tick = this._tick.bind(this);
  }
  // Measures the refresh period from a short run of animation frames.
  async calibrate(samples = 40, force = false) {
    if (this.calibrated && !force) return this.refresh;
    const ts = [];
    for (let i = 0; i < samples; i++) ts.push(await new Promise(r => requestAnimationFrame(r)));
    const d = [];
    const skip = samples > 12 ? 5 : 2;
    for (let i = skip; i < ts.length; i++) d.push(ts[i] - ts[i - 1]);
    d.sort((a, b) => a - b);
    let m = d[d.length >> 1];
    // Safari's clock ticks in whole milliseconds, so every interval there reads 16 or 17 (8 or 9 on a fast screen) and
    // the middle one is off by up to half a millisecond. There the mean of the intervals near the middle one is taken
    // instead (the rounding averages out), and a result within 3% of a usual screen rate is taken to be that rate.
    // (Chrome's finer clock, the Samsung's, is left exactly as measured.)
    if (ts.length > 5 && ts.every(t => Math.abs(t - Math.round(t)) < 1e-6)) {
      let sum = 0, n = 0; for (const v of d) if (Math.abs(v - m) <= Math.max(1.01, m * 0.2)) { sum += v; n++; }
      if (n) m = sum / n;
      for (const hz of [30, 48, 60, 72, 80, 90, 120, 144]) if (Math.abs(m - 1000 / hz) < (1000 / hz) * 0.03) { m = 1000 / hz; break; }
    }
    if (m > 3 && m < 40) this.refresh = m;
    this.target = 1000 / 30;
    this.calibrated = true;
    return this.refresh;
  }
  start(onFrame) {
    this.onFrame = onFrame; this.lastFrame = 0;
    if (!this.running) { this.running = true; this._raf = requestAnimationFrame(this._tick); }
  }
  stop() {
    this.running = false;
    if (this._raf !== null) cancelAnimationFrame(this._raf);
    this._raf = null;
  }
  _tick(t) {
    if (!this.running) return;
    this._raf = requestAnimationFrame(this._tick);
    if (this.lastFrame === 0) { this.lastFrame = t - this.target; this._deadline = t; }
    const half = this.refresh * .5;
    if (t < this._deadline - half) return;
    const interval = t - this.lastFrame;
    if (this.onFrame(t, interval) === false) return;
    // Never rush a second frame to pay back time lost to a stall.
    this._deadline = (t > this._deadline + half ? t : this._deadline) + this.target;
    this.lastFrame = t; this.frames++;
  }
}
