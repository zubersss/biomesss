// Frame pacing. The phone refreshes 60 times a second; the game draws on every second refresh so that every
// frame is shown for exactly two. A frame is drawn when at least (target - half a refresh) has passed since the
// last one, so after a slow frame the next one starts on the very next refresh instead of waiting for "its turn".
export class Pacer {
  constructor() {
    this.refresh = 1000 / 60;      // measured at start
    this.target = 1000 / 30;
    this.running = false;
    this.onFrame = null;           // (t, interval) => void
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
    // Draw on a whole number of refreshes, as close to 30 a second as the screen allows.
    this.target = Math.max(1, Math.round((1000 / 30) / this.refresh)) * this.refresh;
    this.calibrated = true;
    return this.refresh;
  }
  start(onFrame) {
    this.onFrame = onFrame; this.lastFrame = 0;
    if (!this.running) { this.running = true; requestAnimationFrame(this._tick); }
  }
  stop() { this.running = false; }
  _tick(t) {
    if (!this.running) return;
    requestAnimationFrame(this._tick);
    if (this.lastFrame === 0) { this.lastFrame = t - this.target; }
    const interval = t - this.lastFrame;
    if (interval < this.target - this.refresh * 0.5) return;       // the in-between refresh: draw nothing
    this.lastFrame = t; this.frames++;
    this.onFrame(t, interval);
  }
}
