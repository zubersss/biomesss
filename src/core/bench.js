// The benchmark: plays a scripted route by itself, records every frame, measures what each part costs by
// switching it off alone for a moment, and writes a report to paste back.
//
// The driver stands in for the thumbs: it offers the same fields as the touch controls, so the game cannot tell
// the difference. Frame records are fixed arrays made before the run starts.
import { summarize } from './stats.js';
import { wrapAngle } from './math.js';

const MAXF = 24000;                 // room for more than 13 minutes at 30 a second
const COST_SETTLE = 8, COST_MEASURE = 14;

export class BenchDriver {
  constructor() {
    this.moveX = 0; this.moveY = 0; this.sprint = false; this.jumpPressed = false; this.jumpHeld = false;
    this.lookDX = 0; this.lookDY = 0;
    this.power = [0, 1, 2, 3].map(() => ({ down: false, since: 0, pressed: false, released: false, heldMs: 0, drag: 0 }));
    this.wantPitch = 0.2; this.wp = 0; this.castIdx = 0; this.t = 0;
  }
  begin(segment) { this.seg = segment; this.wp = 0; this.castIdx = 0; this.t = 0; this.wantPitch = 0.2; this.sweep = 0; for (const p of this.power) { p.down = false; p.pressed = false; p.released = false; } }
  take() { this.lookDX = 0; this.lookDY = 0; this.jumpPressed = false; for (const p of this.power) { p.pressed = false; p.released = false; } }
  setCharge() {}
  releaseAll() { for (const p of this.power) { if (p.down) { p.down = false; p.released = true; } } this.moveX = this.moveY = 0; }

  // t: seconds into the segment. Sets this frame's "thumbs".
  update(t, dt, player, camera, nowMs) {
    const seg = this.seg; this.t = t;
    // ---- walking the waypoints
    let wantYaw = camera.yaw;
    const go = seg.go || [];
    if (this.wp < go.length) {
      const w = go[this.wp], dx = w[0] - player.x, dz = w[1] - player.z, d = Math.hypot(dx, dz);
      if (d < 6) this.wp++;
      wantYaw = Math.atan2(dx, -dz);
      const gait = w[2] || seg.gait || 'run';
      this.moveX = 0; this.moveY = gait === 'walk' ? 0.5 : 0.9; this.sprint = gait === 'sprint';
    } else { this.moveX = 0; this.moveY = 0; this.sprint = false; if (seg.face !== undefined) wantYaw = seg.face; }
    // ---- the powers
    const casts = seg.casts || [];
    let holding = null;
    for (let i = 0; i < casts.length; i++) {
      const c = casts[i], end = c.t + (c.hold || 0.1);
      if (t >= c.t && t < end) holding = c;
    }
    for (let i = 0; i < 4; i++) {
      const p = this.power[i];
      const want = holding && holding.power === i;
      if (want && !p.down) { p.down = true; p.pressed = true; p.since = nowMs; p.heldMs = 0; }
      else if (!want && p.down) { p.down = false; p.released = true; p.heldMs = nowMs - p.since; }
      if (p.down) p.heldMs = nowMs - p.since;
    }
    if (holding) {
      this.wantPitch = holding.pitch !== undefined ? holding.pitch : 0.16;
      if (holding.yaw !== undefined) wantYaw = holding.yaw;
      if (holding.sweep) wantYaw += Math.sin((t - holding.t) * 1.6) * holding.sweep;     // sweeping the aim side to side
      if (holding.jump && Math.floor((t - holding.t) * 2) !== Math.floor((t - dt - holding.t) * 2)) this.jumpPressed = true;
    } else this.wantPitch = seg.pitch !== undefined ? seg.pitch : 0.2;
    if (seg.jumpEvery && Math.floor(t / seg.jumpEvery) !== Math.floor((t - dt) / seg.jumpEvery)) this.jumpPressed = true;
    // ---- turning the camera, through the same path a thumb would use
    const dy = wrapAngle(wantYaw - camera.yaw), dp = this.wantPitch - camera.pitch;
    const k = Math.min(1, dt * 3.5);
    this.lookDX = dy * k / camera.sens; this.lookDY = dp * k / camera.sens;
  }
}

export class Benchmark {
  // hooks: { setPart(name, on), parts: [names], teleport(x, z, yaw), governor, info() -> {lines}, resLabel() }
  constructor(script, hooks) {
    this.script = script; this.h = hooks;
    this.interval = new Float32Array(MAXF); this.js = new Float32Array(MAXF); this.total = new Float32Array(MAXF);
    this.res = new Float32Array(MAXF); this.seg = new Uint8Array(MAXF); this.costing = new Uint8Array(MAXF);
    this.busy = new Float32Array(MAXF);                      // the GPU's own measure of how long it worked on the frame
    const nt = (hooks.timerNames || []).length;
    this.slotSum = new Float64Array(nt); this.slotRuns = new Uint32Array(nt); this.slotFrames = 0;
    this.n = 0; this.running = false; this.driver = new BenchDriver();
    this.hitches = []; this.costs = []; this.changes = []; this.errors = [];
    this.segIndex = -1; this.segStart = 0; this.t0 = 0;
    this.cost = null;      // state of a costing block in progress
  }
  get duration() { return this.script.reduce((a, s) => a + s.dur, 0); }

  start(nowMs) {
    this.n = 0; this.running = true; this.t0 = nowMs; this.elapsed = 0; this.segIndex = -1; this.segEnd = 0;
    this.hitches.length = 0; this.costs.length = 0; this.changes.length = 0; this.errors.length = 0; this.cost = null;
    this.slotSum.fill(0); this.slotRuns.fill(0); this.slotFrames = 0;
    this._next();
  }
  _next() {
    this.segIndex++;
    if (this.segIndex >= this.script.length) { this.running = false; this.driver.releaseAll(); return; }
    const s = this.script[this.segIndex];
    this.segStart = this.elapsed; this.segEnd = this.elapsed + s.dur;
    this.driver.begin(s);
    if (s.at) this.h.teleport(s.at[0], s.at[1], s.yaw || 0);
    if (s.cost) this._beginCost(s.name);
    this.h.mark('bench: ' + s.name);
  }

  // Call at the start of each frame; returns the driver to use as input.
  frame(dt, nowMs, player, camera) {
    this.elapsed += dt;
    if (this.elapsed >= this.segEnd && !this.cost) this._next();
    if (!this.running) return null;
    this.driver.update(this.elapsed - this.segStart, dt, player, camera, nowMs);
    if (this.cost) this._stepCost();
    return this.driver;
  }

  // Call at the end of each frame with what was measured. total is filled in later by gpuDone().
  record(interval, js, megapixels, events, nowMs) {
    const i = this.n; if (i >= MAXF) return -1;
    this.interval[i] = interval; this.js[i] = js; this.total[i] = 0; this.busy[i] = 0; this.res[i] = megapixels; this.seg[i] = this.segIndex; this.costing[i] = this.cost ? 1 : 0;
    if (interval > 50 && i > 5 && !this.cost) this.hitches.push({ t: this.elapsed, ms: interval, why: events.near(nowMs, 300).filter(e => !e.startsWith('bench:')).slice(-3).join('; ') || 'no event near it' });
    this.n++;
    return i;
  }
  gpuDone(i, total) { if (i >= 0 && i < MAXF) { this.total[i] = total; if (this.cost) this.cost.samples.push(total); } }
  // The GPU's own times for frame i: ms per slot (0 where a slot did not run) and their sum.
  gpuTimes(i, ms, busy) {
    if (i < 0 || i >= MAXF) return;
    this.busy[i] = busy;
    if (this.costing[i]) return;
    this.slotFrames++;
    for (let k = 0; k < this.slotSum.length; k++) if (ms[k] > 0) { this.slotSum[k] += ms[k]; this.slotRuns[k]++; }
  }

  // ---- what each part costs: off alone for a moment, compared with everything on just before and after
  _beginCost(label) {
    this.h.governor.enabled = false;
    this.cost = { label, parts: this.h.parts.slice(), idx: -1, phase: 'base', frames: 0, samples: [], base: [], rows: [] };
  }
  _stepCost() {
    const c = this.cost; c.frames++;
    if (c.frames === COST_SETTLE) c.samples.length = 0;
    if (c.frames < COST_SETTLE + COST_MEASURE) return;
    const med = median(c.samples);
    if (c.phase === 'base') {
      c.base.push(med);
      c.idx++;
      if (c.idx >= c.parts.length) { this._endCost(); return; }
      this.h.setPart(c.parts[c.idx], false); c.phase = 'off';
    } else {
      c.rows.push({ part: c.parts[c.idx], off: med, before: c.base[c.base.length - 1] });
      this.h.setPart(c.parts[c.idx], true); c.phase = 'base';
    }
    c.frames = 0; c.samples.length = 0;
  }
  _endCost() {
    const c = this.cost;
    // each part's saving is measured against the average of the "everything on" runs before and after it
    const rows = c.rows.map((r, i) => ({ part: r.part, ms: ((c.base[i] + c.base[i + 1]) / 2) - r.off }));
    this.costs.push({ label: c.label, at: this.elapsed, base: median(c.base), rows });
    this.cost = null; this.h.governor.enabled = true;
    this.segEnd = Math.min(this.segEnd, this.elapsed);       // carry on with the route at once
  }

  note(text) { this.changes.push({ t: this.elapsed, text }); }

  report() {
    const n = this.n, info = this.h.info();
    const pick = (arr, f) => { const out = []; for (let i = 10; i < n; i++) if (f(i)) out.push(arr[i]); return out; };
    const play = i => !this.costing[i];
    const iv = summarize(pick(this.interval, play)), js = summarize(pick(this.js, play));
    const tot = summarize(pick(this.total, i => play(i) && this.total[i] > 0));
    const target = info.target, refresh = info.refresh;
    const lateIv = pick(this.interval, play).filter(v => v > target + refresh * 0.5).length;
    const lateGpu = pick(this.total, i => play(i) && this.total[i] > target).length;
    const f1 = v => v.toFixed(1), f2 = v => v.toFixed(2);
    const mmss = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
    const L = [];
    L.push(`=== BIOMES BENCH build ${info.build} ${new Date().toISOString()} ===`);
    for (const l of info.lines) L.push(l);
    const secs = pick(this.interval, play).reduce((a, b) => a + b, 0) / 1000;
    L.push(`overall: ${f1(secs)} s played, ${iv.n} frames, ${f2(iv.n / secs)} fps; late frames ${lateIv} (${f2(100 * lateIv / Math.max(1, iv.n))} %); ` +
      `GPU not done within ${f1(target)} ms: ${lateGpu} (${f2(100 * lateGpu / Math.max(1, tot.n))} %); hitches over 50 ms: ${this.hitches.length}`);
    L.push(`frame interval ms: p50 ${f1(iv.p50)} p95 ${f1(iv.p95)} p99 ${f1(iv.p99)} max ${f1(iv.max)}`);
    L.push(`start of frame to GPU finished, ms: p50 ${f1(tot.p50)} p95 ${f1(tot.p95)} p99 ${f1(tot.p99)} max ${f1(tot.max)}`);
    L.push(`page work ms: mean ${f2(js.mean)} p95 ${f2(js.p95)} max ${f1(js.max)}`);
    const bz = summarize(pick(this.busy, i => play(i) && this.busy[i] > 0));
    if (bz.n) L.push(`GPU at work per frame (its own stopwatch), ms: mean ${f1(bz.mean)} p50 ${f1(bz.p50)} p95 ${f1(bz.p95)} max ${f1(bz.max)} = ${Math.round(100 * bz.mean / target)} % of the frame`);
    // resolution held
    const hist = new Map(); let mpSum = 0, mpN = 0;
    for (let i = 10; i < n; i++) if (play(i)) { const k = f2(this.res[i]); hist.set(k, (hist.get(k) || 0) + 1); mpSum += this.res[i]; mpN++; }
    L.push('resolution held (MP: share of time): ' + [...hist.entries()].sort((a, b) => b[0] - a[0]).map(([k, v]) => `${k}: ${Math.round(100 * v / mpN)}%`).join('  ') + `  (mean ${f2(mpSum / Math.max(1, mpN))} MP)`);
    // minute by minute: does it hold when the phone is warm?
    L.push('-- minute by minute: fps | late % | GPU finished p50/p95 ms | GPU at work mean ms | page ms | MP --');
    let acc = 0, start = 10, minute = 0;
    for (let i = 10; i <= n; i++) {
      if (i < n) acc += this.interval[i];
      if (acc >= 60000 || i === n) {
        const a = [], t = [], j = [], r = [], bw = [];
        for (let k = start; k < i; k++) if (play(k)) { a.push(this.interval[k]); if (this.total[k] > 0) t.push(this.total[k]); j.push(this.js[k]); r.push(this.res[k]); if (this.busy[k] > 0) bw.push(this.busy[k]); }
        if (a.length > 30) {
          const sa = summarize(a), st = summarize(t), sj = summarize(j), sr = summarize(r), sb = summarize(bw);
          const late = a.filter(v => v > target + refresh * 0.5).length;
          L.push(`min ${++minute}: ${f2(1000 / sa.mean)} | ${f2(100 * late / a.length)} | ${f1(st.p50)}/${f1(st.p95)} | ${f1(sb.mean)} | ${f2(sj.mean)} | ${f2(sr.mean)}`);
        }
        acc = 0; start = i;
      }
    }
    // by segment of the route
    L.push('-- by part of the route: name | s | fps | late % | GPU finished p50/p95 ms --');
    for (let s = 0; s < this.script.length; s++) {
      const a = [], t = [];
      for (let k = 10; k < n; k++) if (this.seg[k] === s && play(k)) { a.push(this.interval[k]); if (this.total[k] > 0) t.push(this.total[k]); }
      if (a.length < 20) continue;
      const sa = summarize(a), st = summarize(t), late = a.filter(v => v > target + refresh * 0.5).length;
      L.push(`${this.script[s].name}: ${Math.round(sa.mean * sa.n / 1000)} | ${f2(1000 / sa.mean)} | ${f2(100 * late / a.length)} | ${f1(st.p50)}/${f1(st.p95)}`);
    }
    // where lateness begins: frames grouped by when the GPU finished them, and how often the next frame then came late
    L.push('-- GPU finished at (ms after start of frame): share of frames | next frame late % --');
    const edges = [0, 16, 19, 22, 25, 28, 31, target, 1e9], row = [];
    for (let e = 0; e < edges.length - 1; e++) {
      let c = 0, late = 0, all = 0;
      for (let k = 10; k < n - 1; k++) if (play(k) && play(k + 1) && this.total[k] > 0) { all++; if (this.total[k] >= edges[e] && this.total[k] < edges[e + 1]) { c++; if (this.interval[k + 1] > target + refresh * 0.5) late++; } }
      if (c) row.push(`${e === edges.length - 2 ? 'over ' + f1(target) : f1(edges[e]) + '-' + f1(edges[e + 1])}: ${f1(100 * c / Math.max(1, all))}% | ${f1(100 * late / c)}%`);
    }
    L.push('  ' + row.join('   '));
    // the GPU's own stopwatch
    const tn = this.h.timerNames || [];
    if (tn.length && this.slotFrames) {
      L.push('-- GPU time by part, from its own stopwatch: ms per frame on average (ms each time it runs) --');
      const parts = [];
      for (let k = 0; k < tn.length; k++) if (this.slotRuns[k]) parts.push(`${tn[k]} ${f2(this.slotSum[k] / this.slotFrames)} (${f2(this.slotSum[k] / this.slotRuns[k])})`);
      L.push('  ' + parts.join(' | '));
    }
    // parts
    L.push('-- what each part costs: ms saved (start of frame to GPU finished) when it alone is switched off --');
    for (const c of this.costs) {
      L.push(`[${c.label} at ${mmss(c.at)}, everything on: ${f1(c.base)} ms]`);
      L.push('  ' + c.rows.map(r => `${r.part} ${r.ms >= 0 ? '' : '-'}${f1(Math.abs(r.ms))}`).join(' | '));
    }
    L.push('counts: ' + info.counts);
    // governor
    L.push(`-- quality changes (${this.changes.length}) --`);
    for (const c of this.changes.slice(0, 40)) L.push(`${mmss(c.t)} ${c.text}`);
    if (this.changes.length > 40) L.push(`... and ${this.changes.length - 40} more`);
    L.push(`-- hitches over 50 ms (${this.hitches.length}) --`);
    for (const h of this.hitches.slice(0, 30)) L.push(`${mmss(h.t)} ${Math.round(h.ms)} ms: ${h.why}`);
    if (this.hitches.length > 30) L.push(`... and ${this.hitches.length - 30} more`);
    L.push('errors: ' + (this.errors.length ? this.errors.join(' | ') : 'none'));
    L.push('=== end ===');
    return L.join('\n');
  }
}

function median(a) { if (!a.length) return 0; const b = Float64Array.from(a).sort(); return b[b.length >> 1]; }
