// Sound, made from noise and a few tones, driven by what the simulation reports around the player.
// Nothing is a recording: wind is filtered noise whose loudness and pitch follow the wind field at the player,
// running water follows the speed of the water nearby, fire its heat, rain the sky map, a slide the moving snow.
// Encounters and spells reuse the same filtered noise voices, including their stereo panners.

const mixKey = 'biomes.sound.mix';
const limit = (n,min,max) => Math.min(max,Math.max(min,n));
// Each transient sweeps two bands of noise. Values are start/end frequencies
// of the body and edge, peak, time to peak and total length.
const effects = {
  guard:   [680,180, 4200,1200, 0.87,0.012,0.50],
  door:    [160,490, 1100,3500, 0.84,0.22,0.92],
  loop:    [480,140, 5700,1300, 0.63,0.14,0.71],
  shear:   [260,960, 6400,2800, 0.93,0.023,0.32],
  sun:     [350,880, 2400,6800, 0.68,0.25,1.2],
  bolt:    [840,120, 6800,940, 1.04,0.005,0.25],
  lance:   [1450,180, 4900,730, 0.98,0.036,0.44],
  wave:    [190,650, 860,3300, 0.87,0.18,0.78],
  keep:    [230,125, 2300,620, 0.92,0.052,0.91],
  impact:  [430,92, 2350,590, 1.1,0.006,0.47],
  shatter: [980,265, 8400,2500, 1.05,0.007,0.81],
  parry:   [1750,500, 7300,1300, 1.12,0.004,0.41],
};
// Breath and rasp profiles. The last number controls irregular glottal
// closures in a growl, the chitter of a mandible or the swell of an astral.
const calls = {
  'cinder-sentinel': [270,106, 1200,380, 1.38,0.085,1.35,7],
  briarhart:         [580,215, 2010,710, 1.13,0.14,1.10,5],
  eclipse:           [190,610, 2640,800, 1.10,0.47,1.05,2],
  'sun-colossus':    [380,124, 1750,470, 1.31,0.16,1.25,5],
  'dune-reaver':     [620,265, 5430,2140, 1.05,0.024,0.78,11],
  'hollow-sun':      [870,184, 850,3600, 1.07,0.29,1.12,3],
  'rime-guardian':   [345,119, 4350,1270, 1.18,0.09,1.37,4],
  frostfang:         [320,715, 1230,2080, 1.22,0.22,1.18,3],
  'aurora-wraith':   [880,370, 2820,6200, 0.94,0.38,1.09,2],
  'moss-titan':      [236,92, 895,255, 1.41,0.105,1.43,9],
  'thorn-prowler':   [442,156, 1650,580, 1.26,0.041,1.02,8],
  'orchid-void':     [250,755, 3920,850, 1.02,0.32,1.08,4],
};
const rustleHz = { prairie: 1800, desert: 3050, jungle: 1250, snow: 3950 };

function sweep(v, t, pan, start, end, peak, rise, length, pulses, nyquist) {
  const freq = v.f.frequency, gain = v.g.gain;
  freq.cancelScheduledValues(t);
  freq.setValueAtTime(Math.min(start,nyquist),t);
  freq.exponentialRampToValueAtTime(Math.min(end,nyquist),t+length*0.82);
  if (v.pan) v.pan.setTargetAtTime(pan,t,0.009);
  gain.cancelScheduledValues(t);
  gain.setValueAtTime(Math.max(0.0001,gain.value),t);
  gain.linearRampToValueAtTime(peak,t+rise);
  if (pulses) {
    const span = (length-rise)*0.67;
    for (let j=1;j<=pulses;j++) {
      const at = t+rise+span*j/pulses, level = peak*(1-j*0.58/pulses);
      gain.linearRampToValueAtTime(level*0.25,at-span*(0.28+Math.random()*0.28)/pulses);
      gain.linearRampToValueAtTime(level,at);
    }
  }
  gain.exponentialRampToValueAtTime(0.0001,t+length);
  gain.linearRampToValueAtTime(0,t+length+0.01);
}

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
  constructor() {
    this.ctx = null; this.enabled = true; this.v = {};
    this._boomEnd = 0; this._boomK = 0; this._biome = 'desert'; this._aaa = null; this._aaaLoading = false;
    this.mix = {nature:1,monsters:1,spells:1};
    this._motion = this._growlAt = 0;
    try {
      const saved = JSON.parse(localStorage.getItem(mixKey));
      for (const k in this.mix) if (Number.isFinite(saved?.[k])) this.mix[k] = limit(saved[k],0,1);
    } catch {} // Private or blocked storage still allows mixing this session.
  }
  setMix(group, value) {
    if (!Object.hasOwn(this.mix,group) || !Number.isFinite(value)) return;
    this.mix[group] = limit(value,0,1);
    if (this.bus) this.bus[group].gain.setTargetAtTime(this.mix[group],this.ctx.currentTime,0.015);
    try { localStorage.setItem(mixKey,JSON.stringify(this.mix)); } catch {}
  }

  setBiome(id) {
    this._biome = id || 'desert';
    this._applyBiomeReverb();
  }

  _applyBiomeReverb() {
    if (!this.ctx || !this.reverb || !this._aaa) return;
    const idx = { desert: 0, prairie: 1, snow: 2, jungle: 3 }[this._biome];
    if (idx === undefined || !this._aaa.irs[idx]) { this.revWet.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2); return; }
    try {
      const impulse = this._aaa.irs[idx];
      if (this.reverb.buffer !== impulse) {
        // A convolver can accept its impulse only once. Biome changes are
        // infrequent, so replace this node only when the room changes.
        if (this.reverb.buffer) {
          this.compressor.disconnect(this.reverb);
          this.reverb.disconnect();
          this.reverb = this.ctx.createConvolver();
          this.compressor.connect(this.reverb);
          this.reverb.connect(this.revWet);
        }
        this.reverb.buffer = impulse;
      }
      const wet = { desert: 0.28, prairie: 0.16, snow: 0.30, jungle: 0.22 }[this._biome] || 0.2;
      this.revWet.gain.setTargetAtTime(wet, this.ctx.currentTime, 0.25);
    } catch (e) {}
  }

  async _loadAudioPack() {
    if (this._aaa || this._aaaLoading || typeof fetch !== 'function') return;
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('aaa') === '0') return;
    this._aaaLoading = true;
    try {
      const res = await fetch('./assets/aaa/audiopack_v1.bin.gz');
      if (!res.ok) return;
      let buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
        if (typeof DecompressionStream !== 'function') return;
        const ds = new DecompressionStream('gzip');
        buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer());
      }
      if (buf.byteLength < 64) return;
      const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      if (dv.getUint32(0, true) !== 0x55414D42 || dv.getUint32(4, true) !== 1) return; // 'BMAU' v1
      const sr = dv.getUint32(12, true), irLen = dv.getUint32(16, true), irCount = dv.getUint32(20, true);
      const loopLen = dv.getUint32(24, true), loopCount = dv.getUint32(28, true);
      const irBytes = irCount * irLen * 4, loopBytes = loopCount * loopLen * 2;
      if (irCount!==4 || loopCount!==3 || sr<8000 || sr>96000 || !irLen || irLen>sr*4 || !loopLen || loopLen>sr*30) return;
      if (buf.byteLength < 64 + irBytes + loopBytes || !this.ctx) return;
      const ctx = this.ctx;
      let off = 64;
      const irs = [];
      for (let k = 0; k < irCount; k++) {
        // The convolver needs the output device's rate. Source loops below
        // use native resampling in AudioBufferSourceNode.
        const n = Math.round(irLen*ctx.sampleRate/sr);
        const ab = ctx.createBuffer(2,n,ctx.sampleRate);
        const L = ab.getChannelData(0), R = ab.getChannelData(1);
        const pcm = new Int16Array(buf.buffer, buf.byteOffset + off, irLen * 2); off += irLen * 4;
        for (let i=0; i<n; i++) {
          const t=i*sr/ctx.sampleRate, u=Math.floor(t), f=t-u, a=2*u, b=2*Math.min(u+1,irLen-1);
          L[i]=(pcm[a]*(1-f)+pcm[b]*f)/32768;
          R[i]=(pcm[a+1]*(1-f)+pcm[b+1]*f)/32768;
        }
        irs.push(ab);
      }
      const loops = [];
      for (let k = 0; k < loopCount; k++) {
        const ab = ctx.createBuffer(1, loopLen, sr);
        const ch = ab.getChannelData(0);
        const pcm = new Int16Array(buf.buffer, buf.byteOffset + off, loopLen); off += loopLen * 2;
        for (let i = 0; i < loopLen; i++) ch[i] = pcm[i] / 32768;
        loops.push(ab);
      }
      this._aaa = { irs, thunder: loops[0] || null, wind: loops[1] || null, water: loops[2] || null };
      this._applyBiomeReverb();
      // Keep the existing environment filters and replace only their sources.
      const swapLoop = (name, audioBuf) => {
        const v = this.v[name]; if (!v || !audioBuf) return;
        const src = ctx.createBufferSource(); src.buffer = audioBuf; src.loop = true;
        src.connect(v.f); src.start();
        try { v.src.stop(); v.src.disconnect(); } catch (e) {}
        v.src = src;
      };
      swapLoop('wind', this._aaa.wind);
      swapLoop('water', this._aaa.water);
    } catch (e) {
      console.warn('audio pack skipped:', e?.message || e);
    }
  }

  // Must be called from a tap (browsers only let sound start from a touch).
  start() {
    if (this.ctx) { if (this.ctx.state !== 'running' && this.enabled && !this.held) this._run(true); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    const out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 6; out.attack.value = 0.005; out.release.value = 0.25;
    this.master = ctx.createGain(); this.master.gain.value = 0.7;
    this.bus = {};
    for (const name in this.mix) {
      const g = this.bus[name] = ctx.createGain();
      g.gain.value = this.mix[name]; g.connect(out);
    }
    this._out = this.bus.nature;
    out.connect(this.master); this.master.connect(ctx.destination);
    this.compressor = out;
    // Shared stereo biome response, with the original dry path always available.
    this.reverb = ctx.createConvolver();
    this.revWet = ctx.createGain(); this.revWet.gain.value = 0;
    out.connect(this.reverb); this.reverb.connect(this.revWet); this.revWet.connect(this.master);
    this._loadAudioPack();
    const bufs = { white: noiseBuffer(ctx, 3, 'white'), pink: noiseBuffer(ctx, 4, 'pink'), brown: noiseBuffer(ctx, 4, 'brown'), crackle: crackleBuffer(ctx, 4) };
    // a voice: looping source -> filter -> gain -> out
    const voice = (name, buf, type, freq, q, group = 'nature', spatial = false) => {
      const src = ctx.createBufferSource(); src.buffer = bufs[buf]; src.loop = true; src.playbackRate.value = 0.9 + Math.random() * 0.2;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      const stereo = spatial && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      src.connect(f); f.connect(g);
      if (stereo) { g.connect(stereo); stereo.connect(this.bus[group]); }
      else g.connect(this.bus[group]);
      src.start();
      this.v[name] = { f, g, src, pan:stereo?.pan }; return this.v[name];
    };
    voice('wind', 'pink', 'bandpass', 420, 0.7);
    voice('whistle', 'white', 'bandpass', 1700, 9);
    voice('water', 'white', 'bandpass', 1300, 0.8, 'nature', true);
    voice('waterLow', 'brown', 'lowpass', 300, 0.5);
    voice('rain', 'white', 'highpass', 3200, 0.4);
    voice('fire', 'brown', 'lowpass', 520, 0.6);
    voice('crackle', 'crackle', 'highpass', 900, 0.5);
    voice('slide', 'brown', 'lowpass', 130, 0.8);
    voice('steam', 'white', 'bandpass', 5200, 1.2);
    voice('rustle', 'pink', 'bandpass', 1600, 0.95, 'nature', true);
    voice('pWind', 'pink', 'bandpass', 700, 1.6, 'spells');
    voice('pWater', 'white', 'bandpass', 800, 1.1, 'spells');
    voice('pFire', 'white', 'bandpass', 2300, 0.9, 'spells');
    voice('stepA', 'white', 'bandpass', 900, 1.0);
    voice('stepB', 'white', 'bandpass', 900, 1.0);
    voice('tap', 'pink', 'bandpass', 600, 1.0, 'spells');
    voice('body', 'pink', 'bandpass', 350, 1.1, 'monsters', true);
    voice('rasp', 'pink', 'bandpass', 1600, 1.8, 'monsters', true);
    voice('swell', 'pink', 'bandpass', 550, 1.5, 'spells', true);
    voice('edge', 'white', 'bandpass', 2600, 1.3, 'spells', true);
    voice('boom', 'brown', 'lowpass', 180, 0.7);           // thunder, a meteor's strike, a ring of force
    voice('crack', 'white', 'bandpass', 2600, 0.8);         // the crack of a bolt close by
    // gravity: a low hum of two tones a little apart
    const hum = ctx.createGain(); hum.gain.value = 0; hum.connect(this.bus.spells);
    this.humOsc = [55, 57.4, 110.6].map((hz, i) => { const o = ctx.createOscillator(); o.type = i === 2 ? 'triangle' : 'sine'; o.frequency.value = hz; const g = ctx.createGain(); g.gain.value = i === 2 ? 0.25 : 0.6; o.connect(g); g.connect(hum); o.start(); return o; });
    this.hum = hum; this.stepFlip = false;
    // the Sword: a bell (partials at 1, 2.76 and 5.4 times its note), a second ringing voice, and a sub
    const ring = (type, hz, gain) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; const g = ctx.createGain(); g.gain.value = 0; o.connect(g); g.connect(this.bus.spells); o.start(); return { o, g }; };
    this.bell = [1, 2.76, 5.4].map((k, i) => ring('sine', 660 * k, 0));
    this.ring2 = ring('triangle', 1320, 0);
    this.sub = ring('sine', 46, 0);
    this.swordLoop = '';
    if (!this.enabled || this.held) this._run(false);
  }
  // (a refusal to start or stop is never an error: Safari refuses while a call or another app holds the sound)
  _run(on) { try { const p = on ? this.ctx.resume() : this.ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  setEnabled(on) { this.enabled = on; if (!this.ctx) return; this._run(on && !this.held); }
  pause(on) { this.held = on; if (!this.ctx || !this.enabled) return; this._run(!on); }
  // The iPhone stops a page's sound on its own (a call, the app switcher, the screen locked) and lets only a tap
  // start it again: called at every tap, it does nothing unless the sound should be running and is not.
  nudge() { if (this.ctx && this.enabled && !this.held && this.ctx.state !== 'running') this._run(true); }
  // The Sword's voices silenced at once, whatever the context's state (a Reset or a new place mid-hold): review core-02
  swordQuiet() {
    if (!this.bell) return;
    for (const v of [...this.bell, this.ring2, this.sub]) { v.g.gain.cancelScheduledValues(0); v.g.gain.value = 0; }
    this.swordLoop = '';
  }

  // (a value that is not a number is skipped, not passed on: the browser's audio throws on one, and a bad reading of
  // the surroundings (build 950 on the owner's S23: the rain near the player) stopped the whole game)
  _g(name, value, tc = 0.12) { if (Number.isFinite(value)) this.v[name].g.gain.setTargetAtTime(value, this.ctx.currentTime, tc); }
  _f(name, hz, tc = 0.15) { if (Number.isFinite(hz)) this.v[name].f.frequency.setTargetAtTime(hz, this.ctx.currentTime, tc); }
  _to(param, value, tc) { if (Number.isFinite(value)) param.setTargetAtTime(value, this.ctx.currentTime, tc); }

  // s: { wind (m/s), fire, water, slide, storm, rain, boil, held: [charge or 0 x4], forms: [name x4] }
  update(s) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const w = Math.min(s.wind, 60);
    // The high leaves and sand hiss pan past the slower, centred wind bed.
    // Smooth the drift at 5 Hz instead of writing more automation every frame.
    const t = this.ctx.currentTime;
    if (t >= this._motion) {
      this._motion = t + 0.2;
      const gust = 0.53 + 0.32*Math.sin(t*0.87) + 0.15*Math.sin(t*2.6);
      const pan = 0.58*Math.sin(t*0.47)+0.17*Math.sin(t*1.28);
      const wind = Number.isFinite(w) ? limit(w/14,0,1) : 0;
      this._g('rustle',wind*(0.02+0.105*gust),0.16);
      this._f('rustle',(rustleHz[this._biome] || 1800)*(0.72+0.48*gust),0.16);
      if (this.v.rustle.pan) this._to(this.v.rustle.pan,pan,0.2);
      if (this.v.water.pan) this._to(this.v.water.pan,-0.28*pan,0.35);
    }
    this._g('wind', Math.min(0.9, 0.035 + w * w * 0.0011 + s.storm * 0.01)); this._f('wind', 260 + w * 16);
    this._g('whistle', Math.min(0.12, Math.max(0, w - 14) * 0.006)); this._f('whistle', 1300 + w * 30);
    this._g('water', Math.min(0.5, s.water * 0.10)); this._g('waterLow', Math.min(0.5, s.water * 0.06));
    this._g('rain', Math.min(0.45, s.rain * 900));
    this._g('fire', Math.min(0.8, s.fire * 0.22)); this._g('crackle', Math.min(0.7, s.fire * 0.35));
    this._g('slide', Math.min(0.9, s.slide * 0.5));
    this._g('steam', Math.min(0.3, s.boil * 0.8));
    // the powers while held
    const h = s.held;
    // (s.over 0..1: a whirl held on into a tornado: its roar drops in pitch and swells)
    const ov = s.over || 0;
    this._g('pWind', h[0] > 0 ? 0.15 + 0.35 * h[0] + 0.25 * ov : 0, 0.08); this._f('pWind', (500 + 900 * h[0]) * (1 - 0.55 * ov));
    this._g('pFire', h[1] > 0 ? 0.08 + 0.14 * h[1] : 0, 0.08);
    this._g('pWater', h[2] > 0 ? 0.12 + 0.28 * h[2] : 0, 0.08); this._f('pWater', 600 + 500 * h[2]);
    // (a gather hums low, and lower and louder the longer it is held: s.might 0..1; a great gather is a gather too)
    const mt = s.might || 0, gather = (s.forms[3] || '').includes('ather');
    this._to(this.hum.gain, h[3] > 0 ? 0.25 + 0.3 * h[3] + 0.3 * mt : 0, 0.1);
    const lift = gather ? 0.75 - 0.22 * mt : 1 + 0.5 * h[3];
    this._to(this.humOsc[0].frequency, 55 * lift, 0.2); this._to(this.humOsc[1].frequency, 57.4 * lift, 0.2); this._to(this.humOsc[2].frequency, 110.6 * lift, 0.2);
  }

  _effect(body, edge, profile, strength, pan) {
    if (!this.enabled || this.held || this.ctx?.state !== 'running' || !profile ||
      !Number.isFinite(strength) || strength <= 0 || !Number.isFinite(pan)) return;
    const t = this.ctx.currentTime, top = this.ctx.sampleRate * 0.45;
    const k = limit(strength,0,1)*profile[4], side = limit(pan,-1,1);
    const scale = 0.95+Math.random()*0.1, rise = profile[5], length = profile[6];
    sweep(body,t,side,profile[0]*scale,profile[1]*scale,k,rise,length,profile[7],top);
    sweep(edge,t,side,profile[2]*scale,profile[3]*scale,k*0.42,rise*0.68,length*0.78,profile[7],top);
  }
  spell(key, strength=1, pan=0) {
    if (this.mix.spells && Object.hasOwn(effects,key))
      this._effect(this.v.swell,this.v.edge,effects[key],strength,pan);
  }
  // Only action edges schedule automation. Repeated frames of a charge do
  // not retrigger a growl. Keep stereo tied to the listener's current yaw.
  encounter(encounters, player, camera) {
    if (!this.enabled || this.held || this.ctx?.state !== 'running' || !this.mix.monsters) return;
    const b = encounters.boss;
    if (!b) { this._actor = null; return; }
    const fresh = b !== this._actor, changed = fresh || b.action !== this._action;
    const t = this.ctx.currentTime;
    const pain = !fresh && b.hp < this._health - 5 && t >= this._growlAt;
    this._actor = b; this._health = b.hp; this._action = b.action;
    if (!changed && !encounters.impact && !pain) return;
    const yaw = camera?.yaw ?? player.yaw ?? 0;
    const x = b.x-player.x, z = b.z-player.z;
    const distance = Math.hypot(x,b.y-player.y,z);
    const pan = (x*Math.cos(yaw)+z*Math.sin(yaw))/Math.max(distance,1);
    const level = 1/(1+distance/38);
    const call = calls[b.id];
    if (encounters.status==='won' || b.action==='defeated') {
      this._effect(this.v.body,this.v.rasp,effects.shatter,level,pan);
    } else if (encounters.impact) {
      const profile = b.attack==='beam' ? effects.bolt : b.attack==='ring' ? effects.wave : effects.impact;
      const mark = encounters.warning;
      const dx = mark.x-player.x, dz = mark.z-player.z, r = Math.hypot(dx,dz);
      this._effect(this.v.body,this.v.rasp,profile,encounters.hit ? 1 : 1/(1+r/24),
        (dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.max(r,2));
    } else if (fresh || b.action==='windup' && changed) {
      this._effect(this.v.body,this.v.rasp,call,fresh ? 0.75*level : level,pan);
      this._growlAt = t + 0.85;
    } else if (changed && b.action==='attack') {
      const profile = b.index===1 ? effects.shear : b.index===2 ? effects.lance : effects.keep;
      this._effect(this.v.body,this.v.rasp,profile,level,pan);
    } else if (pain) {
      this._effect(this.v.body,this.v.rasp,call,level*0.42,pan);
      this._growlAt = t + 0.7;
    }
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
    if (!Number.isFinite(strength)) strength = 1;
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
    if (!Number.isFinite(dist) || !Number.isFinite(power) || !Number.isFinite(roll)) return;
    const far = Math.max(0, Math.min(1, (dist - 900) / 2100));
    const t = this.ctx.currentTime + Math.min(dist / 340, 3), near = Math.max(0, 1 - dist / 220), k = Math.min(1, power) * (0.35 + 0.65 * Math.max(0.15, 1 - dist / 900)) * (1 - 0.8 * far);
    const end = t + roll * (0.6 + 0.6 * (1 - near));
    if (t < this._boomEnd && k < 0.5 * this._boomK) return;
    this._boomEnd = end; this._boomK = k;
    const b = this.v.boom; b.f.frequency.setValueAtTime(90 + 260 * near, t); b.g.gain.cancelScheduledValues(t); b.g.gain.setValueAtTime(0.0001, t);
    b.g.gain.linearRampToValueAtTime(1.1 * k, t + 0.03 + 0.15 * (1 - near)); b.g.gain.exponentialRampToValueAtTime(0.0001, end);
    if (near > 0.2) { const c = this.v.crack; c.g.gain.cancelScheduledValues(t); c.g.gain.setValueAtTime(0.0001, t); c.g.gain.linearRampToValueAtTime(0.8 * near * k, t + 0.004); c.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); }
    // A second layer adds a rolling tail to nearby thunder.
    if (this._aaa && this._aaa.thunder && this._out) {
      try {
        const src = this.ctx.createBufferSource(); src.buffer = this._aaa.thunder;
        src.playbackRate.value = 0.88 + Math.random() * 0.22;
        const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 280 + 1800 * near;
        const g = this.ctx.createGain(); g.gain.value = 0.78 * k;
        src.connect(lp); lp.connect(g); g.connect(this._out); src.start(t);
      } catch (e) {}
    }
  }
  // The quick form of a power: 0 wind, 1 fire, 2 water, 3 gravity, 4 ice, 5 storm (a bolt), 6 mist, 7 bloom, 8 time, 9 space,
  // 10 the Sword
  tap(i) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (i === 10) { this.sword('cut', 0.6); return; }
    if (i === 0) this._hit('tap', 900, 0.8, 0.7, 0.45);
    else if (i === 1) this._hit('tap', 2400, 0.7, 0.5, 0.3);
    else if (i === 2) this._hit('tap', 700, 0.9, 0.6, 0.5);
    else if (i === 4) this._hit('tap', 4200, 3.0, 0.5, 0.22);
    else if (i === 5) return;                                 // (the storm power: a bolt makes its own sound when it strikes)
    else if (i === 6) this._hit('tap', 1800, 0.6, 0.4, 0.6);  // a soft breath of mist
    else if (i === 7) this._hit('tap', 3000, 2.0, 0.35, 0.5); // bloom: a bright rustle
    else if (i === 8) { this._hit('tap', 5200, 9.0, 0.55, 0.09); const t = this.ctx.currentTime, v = this.v.tap;   // time stops: a tick, and a tock
      v.f.frequency.setValueAtTime(3600, t + 0.32); v.f.Q.setValueAtTime(9, t + 0.32); v.g.gain.setValueAtTime(0.0001, t + 0.32); v.g.gain.linearRampToValueAtTime(0.4, t + 0.326); v.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42); }
    else if (i === 9) this.whoosh(0.7);
    else { this._hit('tap', 90, 2.0, 0.9, 0.7); const t = this.ctx.currentTime; this.hum.gain.cancelScheduledValues(t); this.hum.gain.setValueAtTime(0.7, t); this.hum.gain.exponentialRampToValueAtTime(0.0001, t + 0.8); }
  }
  // A ringing voice struck: its note, how loud, how long it rings (s), and when (s from now)
  _ring(v, hz, peak, dur, at = 0) {
    const t = this.ctx.currentTime + at;
    v.o.frequency.cancelScheduledValues(t); v.o.frequency.setValueAtTime(hz, t);
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0.0001, t); v.g.gain.linearRampToValueAtTime(peak, t + 0.004); v.g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  _bell(hz, peak, dur) { const k = [1, 2.76, 5.4], g = [1, 0.5, 0.25]; for (let i = 0; i < 3; i++) this._ring(this.bell[i], hz * k[i], peak * g[i], dur / (1 + i * 0.6)); }
  // The Sword's sounds: 'draw', 'cut', 'heavy', 'thrust', 'sheath', 'parry', 'tick'; loops 'fly', 'ward', 'swarm' (power 0
  // stops them); 'rift', 'seal', 'stop', 'resume'. Nothing is made: the voices built in start are struck again.
  sword(what, power = 1) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.bell) return;
    const t = this.ctx.currentTime, p = Math.max(0, Math.min(1.5, power || 0));
    if (what === 'draw') this._ring(this.ring2, 2400, 0.08 * p, 0.25);
    else if (what === 'cut') { this._bell(1250, 0.22 * p, 0.9); this._hit('tap', 3200, 0.9, 0.5 * p, 0.18); }
    else if (what === 'heavy') { this._bell(392, 0.4 * p, 3.2); this._ring(this.sub, 41, 0.6 * p, 2.0); this.spell('impact', p); }
    else if (what === 'thrust') { this._bell(520, 0.3 * p, 1.4); this.spell('impact',0.8*p); }
    else if (what === 'sheath') this._hit('tap', 4200, 6, 0.6 * p, 0.06);
    else if (what === 'parry') { this._bell(1800, 0.25 * p, 0.6); this.spell('parry', 0.55*p); }
    else if (what === 'tick') this._hit('tap', 4800, 8, 0.12 * p, 0.04);
    else if (what === 'whoosh') this.whoosh(p);
    else if (what === 'fly' || what === 'ward' || what === 'swarm') {
      // a held ring: the second voice and (the swarm) the bell's partials detuned, while it lives
      const g = this.ring2.g.gain, hz = what === 'fly' ? 1760 : what === 'ward' ? 1480 : 990;
      g.cancelScheduledValues(t); this.ring2.o.frequency.setTargetAtTime(hz, t, 0.05);
      g.setTargetAtTime(p > 0 ? (what === 'swarm' ? 0.07 : 0.045) : 0, t, p > 0 ? 0.08 : 0.15);
      if (what === 'swarm') for (let i = 0; i < 3; i++) { const v = this.bell[i]; v.o.frequency.setTargetAtTime(990 * (1 + i * 0.013), t, 0.05); v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(p > 0 ? 0.03 : 0, t, 0.1); }
      this.swordLoop = p > 0 ? what : '';
    }
    else if (what === 'rift') { this._ring(this.sub, 33, 0.7 * p, 6); this._ring(this.ring2, 2960, 0.05 * p, 6); this.spell('door',0.8*p); }
    else if (what === 'seal') { this.spell('guard',p); this._bell(587, 0.35 * p, 2.4); }
    else if (what === 'stop') { const v = this.ring2; v.o.frequency.cancelScheduledValues(t); v.o.frequency.setValueAtTime(2600, t); v.o.frequency.exponentialRampToValueAtTime(330, t + 0.9); v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0.0001, t); v.g.gain.linearRampToValueAtTime(0.12 * p, t + 0.02); v.g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4); }
    else if (what === 'resume') { const v = this.ring2; v.o.frequency.cancelScheduledValues(t); v.o.frequency.setValueAtTime(330, t); v.o.frequency.exponentialRampToValueAtTime(2600, t + 0.7); v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0.0001, t); v.g.gain.linearRampToValueAtTime(0.1 * p, t + 0.02); v.g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0); }
  }
  // A blow that reaches the player (an arrow, a stone, a spear, a bite): a short dull thud.
  thud() { if (!this.ctx || this.ctx.state !== 'running') return; this._hit('tap', 170, 1.3, 0.95, 0.2); }
  // Something passing through space (a blink, a walk through a hole): a rising rush of air.
  whoosh(strength = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const v = this.v.tap, t = this.ctx.currentTime;
    if (!Number.isFinite(strength)) strength = 0.7;
    v.f.frequency.cancelScheduledValues(t); v.f.frequency.setValueAtTime(260, t); v.f.frequency.exponentialRampToValueAtTime(2600, t + 0.38); v.f.Q.setValueAtTime(1.4, t);
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(0.0001, t); v.g.gain.linearRampToValueAtTime(0.7 * strength, t + 0.12); v.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  }

}
