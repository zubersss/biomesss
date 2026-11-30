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
    this._tick = this._tick.bind(this);
  }
  // Measures the refresh period from a short run of animation frames.
  async calibrate(samples = 40) {
    const ts = [];
    for (let i = 0; i < samples; i++) ts.push(await new Promise(r => requestAnimationFrame(r)));
    const d = [];
    for (let i = 5; i < ts.length; i++) d.push(ts[i] - ts[i - 1]);
    d.sort((a, b) => a - b);
    const m = d[d.length >> 1];
    if (m > 3 && m < 40) this.refresh = m;
    // Draw on a whole number of refreshes, as close to 30 a second as the screen allows.
    this.target = Math.max(1, Math.round((1000 / 30) / this.refresh)) * this.refresh;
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
