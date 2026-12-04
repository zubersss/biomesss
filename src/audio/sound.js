// Sound, made from noise and a few tones, driven by what the simulation reports around the player.
// Nothing is a recording: wind is filtered noise whose loudness and pitch follow the wind field at the player,
// running water follows the speed of the water nearby, fire its heat, rain the sky map, a slide the moving snow.
// Every voice is built once; playing a sound is only a change of a gain or a filter (no objects made per sound).

function noiseBuffer(ctx, seconds, kind) {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w * 0.5;
    else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12; }
    else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }           // brown
  }
  // make the loop seamless: fade the end into the start
  const f = Math.floor(ctx.sampleRate * 0.05);
  for (let i = 0; i < f; i++) { const t = i / f; d[n - f + i] = d[n - f + i] * (1 - t) + d[i] * t; }
  return buf;
}
function crackleBuffer(ctx, seconds) {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let i = 0;
  while (i < n) {
    i += Math.floor(ctx.sampleRate * (0.01 + Math.random() * Math.random() * 0.16));
    const len = Math.floor(ctx.sampleRate * (0.002 + Math.random() * 0.007)), amp = 0.25 + Math.random() * 0.75;
    for (let k = 0; k < len && i + k < n; k++) d[i + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / (len * 0.3));
  }
  return buf;
}

export class Sound {
  constructor() { this.ctx = null; this.enabled = true; this.v = {}; this._boomEnd = 0; this._boomK = 0; }      // (_boom: when the thunder now rolling ends, and how loud it began)

  // Must be called from a tap (browsers only let sound start from a touch).
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && this.enabled) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    const out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 6; out.attack.value = 0.005; out.release.value = 0.25;
    this.master = ctx.createGain(); this.master.gain.value = 0.7;
    out.connect(this.master); this.master.connect(ctx.destination);
    const bufs = { white: noiseBuffer(ctx, 3, 'white'), pink: noiseBuffer(ctx, 4, 'pink'), brown: noiseBuffer(ctx, 4, 'brown'), crackle: crackleBuffer(ctx, 4) };
    // a voice: looping source -> filter -> gain -> out
    const voice = (name, buf, type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = bufs[buf]; src.loop = true; src.playbackRate.value = 0.9 + Math.random() * 0.2;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(out); src.start();
      this.v[name] = { f, g, src }; return this.v[name];
    };
    voice('wind', 'pink', 'bandpass', 420, 0.7);
    voice('whistle', 'white', 'bandpass', 1700, 9);
    voice('water', 'white', 'bandpass', 1300, 0.8);
    voice('waterLow', 'brown', 'lowpass', 300, 0.5);
    voice('rain', 'white', 'highpass', 3200, 0.4);
    voice('fire', 'brown', 'lowpass', 520, 0.6);
    voice('crackle', 'crackle', 'highpass', 900, 0.5);
    voice('slide', 'brown', 'lowpass', 130, 0.8);
    voice('steam', 'white', 'bandpass', 5200, 1.2);
    voice('pWind', 'pink', 'bandpass', 700, 1.6);
    voice('pWater', 'white', 'bandpass', 800, 1.1);
    voice('pFire', 'white', 'bandpass', 2300, 0.9);
    voice('stepA', 'white', 'bandpass', 900, 1.0);
    voice('stepB', 'white', 'bandpass', 900, 1.0);
    voice('tap', 'pink', 'bandpass', 600, 1.0);
    voice('boom', 'brown', 'lowpass', 180, 0.7);           // thunder, a meteor's strike, a ring of force
    voice('crack', 'white', 'bandpass', 2600, 0.8);         // the crack of a bolt close by
    // gravity: a low hum of two tones a little apart
    const hum = ctx.createGain(); hum.gain.value = 0; hum.connect(out);
    this.humOsc = [55, 57.4, 110.6].map((hz, i) => { const o = ctx.createOscillator(); o.type = i === 2 ? 'triangle' : 'sine'; o.frequency.value = hz; const g = ctx.createGain(); g.gain.value = i === 2 ? 0.25 : 0.6; o.connect(g); g.connect(hum); o.start(); return o; });
    this.hum = hum; this.stepFlip = false;
  }
  setEnabled(on) { this.enabled = on; if (!this.ctx) return; if (on) this.ctx.resume(); else this.ctx.suspend(); }
  pause(on) { if (!this.ctx || !this.enabled) return; if (on) this.ctx.suspend(); else this.ctx.resume(); }

  _g(name, value, tc = 0.12) { this.v[name].g.gain.setTargetAtTime(value, this.ctx.currentTime, tc); }
  _f(name, hz, tc = 0.15) { this.v[name].f.frequency.setTargetAtTime(hz, this.ctx.currentTime, tc); }

  // s: { wind (m/s), fire, water, slide, storm, rain, boil, held: [charge or 0 x4], forms: [name x4] }
  update(s) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const w = Math.min(s.wind, 60);
    this._g('wind', Math.min(0.9, 0.035 + w * w * 0.0011 + s.storm * 0.01)); this._f('wind', 260 + w * 16);
    this._g('whistle', Math.min(0.12, Math.max(0, w - 14) * 0.006)); this._f('whistle', 1300 + w * 30);
    this._g('water', Math.min(0.5, s.water * 0.10)); this._g('waterLow', Math.min(0.5, s.water * 0.06));
    this._g('rain', Math.min(0.45, s.rain * 900));
    this._g('fire', Math.min(0.8, s.fire * 0.22)); this._g('crackle', Math.min(0.7, s.fire * 0.35));
    this._g('slide', Math.min(0.9, s.slide * 0.5));
    this._g('steam', Math.min(0.3, s.boil * 0.8));
    // the powers while held
    const h = s.held;
    this._g('pWind', h[0] > 0 ? 0.15 + 0.35 * h[0] : 0, 0.08); this._f('pWind', 500 + 900 * h[0]);
    this._g('pFire', h[1] > 0 ? 0.08 + 0.14 * h[1] : 0, 0.08);
    this._g('pWater', h[2] > 0 ? 0.12 + 0.28 * h[2] : 0, 0.08); this._f('pWater', 600 + 500 * h[2]);
    const t = this.ctx.currentTime;
    this.hum.gain.setTargetAtTime(h[3] > 0 ? 0.25 + 0.3 * h[3] : 0, t, 0.1);
    const lift = s.forms[3] === 'Gather' ? 0.75 : 1 + 0.5 * h[3];
    this.humOsc[0].frequency.setTargetAtTime(55 * lift, t, 0.2); this.humOsc[1].frequency.setTargetAtTime(57.4 * lift, t, 0.2); this.humOsc[2].frequency.setTargetAtTime(110.6 * lift, t, 0.2);
  }

  _hit(name, hz, q, peak, dur) {
    const v = this.v[name], t = this.ctx.currentTime;
    v.f.frequency.setValueAtTime(hz, t); v.f.Q.setValueAtTime(q, t);
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0.0001, t);
    v.g.gain.linearRampToValueAtTime(peak, t + 0.006); v.g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  // A foot comes down on: 'sand' | 'snow' | 'leaves' | 'water' | 'wet' | 'ground'
  footstep(material, strength = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.stepFlip = !this.stepFlip;
    const name = this.stepFlip ? 'stepA' : 'stepB', k = (0.35 + 0.65 * strength) * 0.45;
    if (material === 'snow') this._hit(name, 1900, 2.2, 0.30 * k, 0.16);
    else if (material === 'sand') this._hit(name, 520, 0.8, 0.22 * k, 0.11);
    else if (material === 'leaves') this._hit(name, 3400, 1.2, 0.26 * k, 0.12);
    else if (material === 'water') this._hit(name, 1200, 0.6, 0.38 * k, 0.26);
    else if (material === 'wet') this._hit(name, 800, 1.0, 0.24 * k, 0.12);
    else this._hit(name, 340, 1.4, 0.26 * k, 0.07);
  }
  // Thunder (and a meteor striking, a ring of force): a sharp crack when near, then a long low roll. It comes as late
  // as sound takes to cover the distance, and the further, the softer and the lower: beyond a kilometre it goes on
  // fading, to a far mutter at three (storms last minutes now and may stand anywhere on the map).
  // There is one voice for it: a clap much fainter than one still rolling is left out (it would cut the louder one
  // short and not be heard under it).
  thunder(dist, power = 1, roll = 2.4) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.v.boom) return;
    const far = Math.max(0, Math.min(1, (dist - 900) / 2100));
    const t = this.ctx.currentTime + Math.min(dist / 340, 3), near = Math.max(0, 1 - dist / 220), k = Math.min(1, power) * (0.35 + 0.65 * Math.max(0.15, 1 - dist / 900)) * (1 - 0.8 * far);
    const end = t + roll * (0.6 + 0.6 * (1 - near));
    if (t < this._boomEnd && k < 0.5 * this._boomK) return;
    this._boomEnd = end; this._boomK = k;
    const b = this.v.boom; b.f.frequency.setValueAtTime(90 + 260 * near, t); b.g.gain.cancelScheduledValues(t); b.g.gain.setValueAtTime(0.0001, t);
    b.g.gain.linearRampToValueAtTime(1.1 * k, t + 0.03 + 0.15 * (1 - near)); b.g.gain.exponentialRampToValueAtTime(0.0001, end);
    if (near > 0.2) { const c = this.v.crack; c.g.gain.cancelScheduledValues(t); c.g.gain.setValueAtTime(0.0001, t); c.g.gain.linearRampToValueAtTime(0.8 * near * k, t + 0.004); c.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); }
  }
  // The quick form of a power: 0 wind, 1 fire, 2 water, 3 gravity, 4 ice, 5 storm (a bolt), 6 mist, 7 bloom, 8 time, 9 space
  tap(i) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (i === 0) this._hit('tap', 900, 0.8, 0.7, 0.45);
    else if (i === 1) this._hit('tap', 2400, 0.7, 0.5, 0.3);
    else if (i === 2) this._hit('tap', 700, 0.9, 0.6, 0.5);
    else if (i === 4) this._hit('tap', 4200, 3.0, 0.5, 0.22);
    else if (i === 5) return;                                 // (the storm power: a bolt makes its own sound when it strikes)
    else if (i === 6) this._hit('tap', 1800, 0.6, 0.4, 0.6);  // a soft breath of mist
    else if (i === 7) this._hit('tap', 3000, 2.0, 0.35, 0.5); // bloom: a bright rustle
    else if (i === 8) { this._hit('tap', 5200, 9.0, 0.55, 0.09); const t = this.ctx.currentTime, v = this.v.stepA;   // time stops: a tick, and a tock
      v.f.frequency.setValueAtTime(3600, t + 0.32); v.f.Q.setValueAtTime(9, t + 0.32); v.g.gain.setValueAtTime(0.0001, t + 0.32); v.g.gain.linearRampToValueAtTime(0.4, t + 0.326); v.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42); }
    else if (i === 9) this.whoosh(0.7);
    else { this._hit('tap', 90, 2.0, 0.9, 0.7); const t = this.ctx.currentTime; this.hum.gain.cancelScheduledValues(t); this.hum.gain.setValueAtTime(0.7, t); this.hum.gain.exponentialRampToValueAtTime(0.0001, t + 0.8); }
  }
  // A blow that reaches the player (an arrow, a stone, a spear, a bite): a short dull thud.
  thud() { if (!this.ctx || this.ctx.state !== 'running') return; this._hit('tap', 170, 1.3, 0.95, 0.2); }
  // Something passing through space (a blink, a walk through a hole): a rising rush of air.
  whoosh(strength = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const v = this.v.tap, t = this.ctx.currentTime;
    v.f.frequency.cancelScheduledValues(t); v.f.frequency.setValueAtTime(260, t); v.f.frequency.exponentialRampToValueAtTime(2600, t + 0.38); v.f.Q.setValueAtTime(1.4, t);
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0.0001, t); v.g.gain.linearRampToValueAtTime(0.7 * strength, t + 0.12); v.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  }

}
