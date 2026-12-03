// The benchmark: plays a scripted route by itself, records every frame, and writes a report to paste back.
//
// It measures in three ways:
//   - the route itself, with the quality governor at work: frame intervals, late frames, hitches, what quality
//     was held, minute by minute so that the heat shows;
//   - a "ladder", once at the start (cool) and once at the end (warm): with quality fixed, more and more pure
//     load is added every few seconds until frames come late. The phone clocks its GPU down when the load is
//     light, so ordinary timings cannot show how much it has in reserve; the ladder finds the real ceiling;
//   - what each part costs: the GPU's own stopwatch on every stage and pass of every frame, and (as a check)
//     each part switched off alone for a moment.
//
// The driver stands in for the thumbs: it offers the same fields as the touch controls, so the game cannot tell
// the difference. Frame records are fixed arrays made before the run starts.
import { summarize } from './stats.js';
import { wrapAngle } from './math.js';

const MAXF = 24000;                 // room for more than 13 minutes at 30 a second
const COST_SETTLE = 8, COST_MEASURE = 14;
const PLAY = 0, COSTING = 1, LADDER = 2;

export class BenchDriver {
  constructor() {
    this.moveX = 0; this.moveY = 0; this.sprint = false; this.jumpPressed = false; this.jumpHeld = false;
    this.lookDX = 0; this.lookDY = 0;
    // the powers, as the touch controls offer them: which, how big an area, and the cast pad
    this.sel = 0; this.area = 0.2;
    this.cast = { down: false, since: 0, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1 };
    this.wantPitch = 0.2; this.wp = 0; this.t = 0;
  }
  begin(segment) { this.seg = segment; this.wp = 0; this.t = 0; this.wantPitch = 0.2; const c = this.cast; c.down = false; c.pressed = false; c.released = false; this._casting = null; }
  take() { this.lookDX = 0; this.lookDY = 0; this.jumpPressed = false; this.cast.pressed = false; this.cast.released = false; }
  setCharge() {}
  releaseAll() { const c = this.cast; if (c.down) { c.down = false; c.released = true; } this._casting = null; this.moveX = this.moveY = 0; }

  // t: seconds into the segment. Sets this frame's "thumbs".
  // A cast: { t, power, hold (s; none = tap), area (0..1 on the size slider; 0.2 if none), dir: [right, up] on the pad (none: thumb stays put),
  //           str (how far it slides, 0..1; 1 if none),
  //           pitch, yaw, sweep, jump }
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
    const p = this.cast;
    if (holding !== this._casting) {
      if (p.down) { p.down = false; p.released = true; p.heldMs = nowMs - p.since; }
      else if (holding) {
        // choose the power and the size first, then press
        this.sel = holding.power; this.area = holding.area === undefined ? 0.2 : holding.area;
        p.down = true; p.pressed = true; p.since = nowMs; p.heldMs = 0;
        p.hasDir = !!holding.dir; p.dx = holding.dir ? holding.dir[0] : 0; p.dy = holding.dir ? holding.dir[1] : 0; p.mag = p.peak = holding.str === undefined ? 1 : holding.str;
        this._casting = holding;
      } else this._casting = null;
    }
    if (p.down) p.heldMs = nowMs - p.since;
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
  // hooks: { governor, parts: [names], setPart(name, on), teleport(x, z, yaw), mark(label), info() -> {...},
  //          timerNames, clockSlot, unitSlot, setUnits(n), fixQuality(on), levels() -> [particles level, simulation level] }
  constructor(script, hooks) {
    this.script = script; this.h = hooks;
    this.interval = new Float32Array(MAXF); this.js = new Float32Array(MAXF); this.total = new Float32Array(MAXF);
    this.res = new Float32Array(MAXF); this.seg = new Uint8Array(MAXF); this.mode = new Uint8Array(MAXF);
    this.busy = new Float32Array(MAXF);                      // the GPU's own measure of how long it worked on the frame
    this.refMs = new Float32Array(MAXF);                     // how long the reference stage took (tells the GPU's clock)
    this.unitMs = new Float32Array(MAXF);                    // how long the pure load took (ladder)
    this.lvP = new Uint8Array(MAXF); this.lvS = new Uint8Array(MAXF);
    this.cover = new Float32Array(MAXF);                     // see-through layers: how much of the picture the particle cards covered, in screens
    this.topSlot = new Uint8Array(MAXF); this.topMs = new Float32Array(MAXF);     // the part the GPU spent longest on, and how long
    const nt = (hooks.timerNames || []).length;
    this.slotSum = new Float64Array(nt); this.slotWork = new Float64Array(nt); this.slotRuns = new Uint32Array(nt); this.slotFrames = 0;
    this.n = 0; this.running = false; this.driver = new BenchDriver();
    this.hitches = []; this.costs = []; this.changes = []; this.errors = []; this.ladders = [];
    this.segIndex = -1; this.segStart = 0;
    this.cost = null;      // a parts-measuring block in progress
    this.ladder = null;    // a ladder in progress
  }
  get duration() { return this.script.reduce((a, s) => a + s.dur + (s.cost ? (s.parts ? s.parts.length * 1.6 + 1 : 21) : 0) + (s.ladder ? s.ladder.length * (s.rung || 4) : 0), 0); }

  start() {
    this.n = 0; this.running = true; this.elapsed = 0; this.segIndex = -1; this.segEnd = 0;
    this.hitches.length = 0; this.costs.length = 0; this.changes.length = 0; this.errors.length = 0; this.ladders.length = 0;
    this.cost = null; this.ladder = null;
    this.slotSum.fill(0); this.slotWork.fill(0); this.slotRuns.fill(0); this.slotFrames = 0;
    this._next();
  }
  _next() {
    this.segIndex++;
    if (this.segIndex >= this.script.length) { this.running = false; this.driver.releaseAll(); return; }
    const s = this.script[this.segIndex];
    this.segStart = this.elapsed; this.segEnd = this.elapsed + s.dur;
    this.driver.begin(s);
    if (s.at) this.h.teleport(s.at[0], s.at[1], s.yaw || 0);
    if (s.cost) this._beginCost(s.name, s.parts);
    if (s.ladder) this._beginLadder(s);
    this.h.mark('bench: ' + s.name);
  }
  get special() { return this.cost || this.ladder; }
  // The world's window moved by (dx, dz) metres: every place in the script is now that much nearer the corner.
  shift(dx, dz) {
    const m = q => q && [q[0] - dx, q[1] - dz, ...q.slice(2)];
    for (const s of this.script) {
      if (s.at) s.at = m(s.at);
      if (s.go) s.go = s.go.map(m);
      if (s.fly) s.fly = { ...s.fly, to: m(s.fly.to), back: m(s.fly.back) };
    }
  }

  // Call at the start of each frame; returns the driver to use as input.
  frame(dt, nowMs, player, camera) {
    this.elapsed += dt;
    if (this.elapsed >= this.segEnd && !this.special) this._next();
    if (!this.running) return null;
    this.driver.update(this.elapsed - this.segStart, dt, player, camera, nowMs);
    if (this.cost) this._stepCost();
    if (this.ladder) this._stepLadder(dt);
    return this.driver;
  }

  // Call at the end of each frame with what was measured. The GPU's numbers are filled in later.
  record(interval, js, megapixels, events, nowMs, cover = 0) {
    const i = this.n; if (i >= MAXF) return -1;
    this.cover[i] = cover; this.topMs[i] = 0;
    this.interval[i] = interval; this.js[i] = js; this.total[i] = 0; this.busy[i] = 0; this.refMs[i] = 0; this.unitMs[i] = 0; this.res[i] = megapixels;
    this.seg[i] = this.segIndex; this.mode[i] = this.cost ? COSTING : this.ladder ? LADDER : PLAY;
    const lv = this.h.levels(); this.lvP[i] = lv[0]; this.lvS[i] = lv[1];
    if (interval > 50 && i > 5 && !this.special) this.hitches.push({ t: this.elapsed, ms: interval, i, why: events.near(nowMs, 300).filter(e => !e.startsWith('bench:')).slice(-3).join('; ') || 'no event near it' });
    this.n++;
    return i;
  }
  gpuDone(i, total) { if (i >= 0 && i < MAXF) { this.total[i] = total; if (this.cost) this.cost.samples.push(total); } }
  // The GPU's own times for frame i: ms per slot (0 where a slot did not run) and their sum.
  gpuTimes(i, ms, busy) {
    if (i < 0 || i >= MAXF) return;
    this.busy[i] = busy; this.refMs[i] = ms[this.h.clockSlot] || 0; this.unitMs[i] = ms[this.h.unitSlot] || 0;
    let top = 0; for (let k = 1; k < ms.length; k++) if (ms[k] > ms[top]) top = k;
    this.topSlot[i] = top; this.topMs[i] = ms[top] || 0;
    if (this.mode[i] !== PLAY) return;
    // times are also added up as work at full clock (time x how fast the GPU was clocked on that frame)
    // (the reference stage takes turns with others: on a frame without it, its last reading stands. Build 25's report
    // counted such frames at full clock, which overstated every stage that runs on them.)
    if (this.refMs[i] > 0) this._lastRef = this.refMs[i];
    const ref = this.h.info().ref, clock = ref > 0 && this._lastRef > 0 ? Math.min(1, ref / this._lastRef) : 1;
    this.slotFrames++;
    for (let k = 0; k < this.slotSum.length; k++) if (ms[k] > 0) { this.slotSum[k] += ms[k]; this.slotWork[k] += ms[k] * clock; this.slotRuns[k]++; }
  }

  // ---- what each part costs: off alone for a moment, compared with everything on just before and after
  _beginCost(label, parts) {
    this.h.fixQuality(true);
    this.cost = { label, parts: (parts || this.h.parts).slice(), idx: -1, phase: 'base', frames: 0, samples: [], base: [], rows: [] };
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
      c.rows.push({ part: c.parts[c.idx], off: med });
      this.h.setPart(c.parts[c.idx], true); c.phase = 'base';
    }
    c.frames = 0; c.samples.length = 0;
  }
  _endCost() {
    const c = this.cost;
    const rows = c.rows.map((r, i) => ({ part: r.part, ms: ((c.base[i] + c.base[i + 1]) / 2) - r.off }));
    this.costs.push({ label: c.label, at: this.elapsed, base: median(c.base), rows });
    this.cost = null; this.h.fixQuality(false);
    this.segEnd = Math.min(this.segEnd, this.elapsed);       // carry on with the route at once
  }

  // ---- the ladder: fixed quality, more pure load every few seconds, until frames come late
  _beginLadder(seg) {
    this.h.fixQuality(true);
    this.ladder = { label: seg.name, at: this.elapsed, steps: seg.ladder, secs: seg.rung || 4, idx: 0, t: 0, i0: this.n, rungs: [], stopped: false };
    this.h.setUnits(seg.ladder[0]);
  }
  _stepLadder(dt) {
    const l = this.ladder; l.t += dt;
    if (l.t < l.secs) return;
    const rung = { units: l.steps[l.idx], i0: l.i0, i1: this.n };
    l.rungs.push(rung);
    // climbing further once a third of the frames come late would only cook the phone
    let late = 0, c = 0;
    for (let k = rung.i0 + 20; k < rung.i1; k++) { c++; if (this.interval[k] > this.h.info().target + 8) late++; }
    l.idx++; l.t = 0; l.i0 = this.n;
    if (l.idx >= l.steps.length || (c > 20 && late / c > 0.33)) {
      l.stopped = l.idx < l.steps.length;
      this.h.setUnits(0); this.h.fixQuality(false);
      this.ladders.push(l); this.ladder = null;
      this.segEnd = Math.min(this.segEnd, this.elapsed);
    } else this.h.setUnits(l.steps[l.idx]);
  }

  note(text) { this.changes.push({ t: this.elapsed, text }); }

  report() {
    const n = this.n, info = this.h.info();
    const pick = (arr, f) => { const out = []; for (let i = 10; i < n; i++) if (f(i)) out.push(arr[i]); return out; };
    const play = i => this.mode[i] === PLAY;
    const iv = summarize(pick(this.interval, play)), js = summarize(pick(this.js, play));
    const tot = summarize(pick(this.total, i => play(i) && this.total[i] > 0));
    const target = info.target, refresh = info.refresh, ref = info.ref, unitRef = info.unitRef;
    const isLate = v => v > target + refresh * 0.5;
    const lateIv = pick(this.interval, play).filter(isLate).length;
    const lateGpu = pick(this.total, i => play(i) && this.total[i] > target).length;
    const f1 = v => v.toFixed(1), f2 = v => v.toFixed(2), pc = v => Math.round(100 * v) + '%';
    const mmss = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
    // how fast the GPU was clocked over a run of frames, from the reference stage (1 = as fast as while loading)
    const clockOf = (a, b) => { const v = []; for (let k = a; k < b; k++) if (this.refMs[k] > 0) v.push(this.refMs[k]); return ref > 0 && v.length ? Math.min(1.2, ref / median(v)) : 0; };
    const L = [];
    L.push(`=== BIOMES ${info.title || 'BENCH'} build ${info.build} ${new Date().toISOString()} ===`);
    for (const l of info.lines) L.push(l);
    const secs = pick(this.interval, play).reduce((a, b) => a + b, 0) / 1000;
    L.push(`overall (the route, governor at work): ${f1(secs)} s, ${iv.n} frames, ${f2(iv.n / secs)} fps; late frames ${lateIv} (${f2(100 * lateIv / Math.max(1, iv.n))} %); ` +
      `GPU not done within ${f1(target)} ms: ${lateGpu} (${f2(100 * lateGpu / Math.max(1, tot.n))} %); hitches over 50 ms: ${this.hitches.length}`);
    L.push(`frame interval ms: p50 ${f1(iv.p50)} p95 ${f1(iv.p95)} p99 ${f1(iv.p99)} max ${f1(iv.max)}`);
    L.push(`start of frame to GPU finished, ms: p50 ${f1(tot.p50)} p95 ${f1(tot.p95)} p99 ${f1(tot.p99)} max ${f1(tot.max)}`);
    L.push(`page work ms: mean ${f2(js.mean)} p95 ${f2(js.p95)} max ${f1(js.max)}`);
    const bz = summarize(pick(this.busy, i => play(i) && this.busy[i] > 0));
    if (bz.n) {
      const ck = clockOf(10, n);
      L.push(`GPU at work per frame (its own stopwatch), ms: mean ${f1(bz.mean)} p50 ${f1(bz.p50)} p95 ${f1(bz.p95)} max ${f1(bz.max)} = ${pc(bz.mean / target)} of the frame`);
      L.push(`full-clock reference: stage ${f2(ref)} ms, one load unit ${unitRef ? unitRef.toFixed(3) : '?'} ms (learned in a burst while loading); governor's ceiling at the end: ${f1(info.cap)} ms of work`);
    }
    // quality held
    const hist = new Map(); let mpSum = 0, mpN = 0; const hp = [0, 0, 0], hs = [0, 0, 0];
    for (let i = 10; i < n; i++) if (play(i)) { const k = f2(this.res[i]); hist.set(k, (hist.get(k) || 0) + 1); mpSum += this.res[i]; mpN++; hp[this.lvP[i]]++; hs[this.lvS[i]]++; }
    L.push('resolution held (MP: share of time): ' + [...hist.entries()].sort((a, b) => b[0] - a[0]).map(([k, v]) => `${k}: ${Math.round(100 * v / mpN)}%`).join('  ') + `  (mean ${f2(mpSum / Math.max(1, mpN))} MP)`);
    L.push(`particles held (full / half / quarter): ${hp.map(v => pc(v / Math.max(1, mpN))).join(' / ')};  simulation held (every frame / in turns of 2 / in turns of 4): ${hs.map(v => pc(v / Math.max(1, mpN))).join(' / ')}`);
    // see-through layers
    const cv = summarize(pick(this.cover, play));
    L.push(`see-through layers (particle cards, in screens covered): mean ${f2(cv.mean)} p95 ${f2(cv.p95)} max ${f2(cv.max)}; frames over 3 screens: ${f2(100 * pick(this.cover, play).filter(v => v > 3).length / Math.max(1, cv.n))} %`);
    // minute by minute: does it hold when the phone is warm?
    L.push('-- minute by minute: fps | late % | GPU finished p50/p95 | GPU at work ms | clock | work at full clock ms | page ms | MP --');
    let acc = 0, start = 10, minute = 0;
    for (let i = 10; i <= n; i++) {
      if (i < n) acc += this.interval[i];
      if (acc >= 60000 || i === n) {
        const a = [], t = [], j = [], r = [], bw = [];
        for (let k = start; k < i; k++) if (play(k)) { a.push(this.interval[k]); if (this.total[k] > 0) t.push(this.total[k]); j.push(this.js[k]); r.push(this.res[k]); if (this.busy[k] > 0) bw.push(this.busy[k]); }
        minute++;
        if (a.length > 30) {
          const sa = summarize(a), st = summarize(t), sj = summarize(j), sr = summarize(r), sb = summarize(bw), ck = clockOf(start, i);
          L.push(`min ${minute}: ${f2(1000 / sa.mean)} | ${f2(100 * a.filter(isLate).length / a.length)} | ${f1(st.p50)}/${f1(st.p95)} | ${f1(sb.mean)} | ${ck ? pc(ck) : '-'} | ${ck ? f1(sb.mean * Math.min(1, ck)) : '-'} | ${f2(sj.mean)} | ${f2(sr.mean)}`);
        }
        acc = 0; start = i;
      }
    }
    // by segment of the route
    L.push('-- by part of the route: name | s | fps | late % | GPU finished p50/p95 | work at full clock ms: mean, busiest second | see-through screens, most --');
    for (let s = 0; s < this.script.length; s++) {
      const a = [], t = [], bw = []; let i0 = -1, i1 = 0, cmax = 0;
      for (let k = 10; k < n; k++) if (this.seg[k] === s && play(k)) { if (i0 < 0) i0 = k; i1 = k + 1; if (this.cover[k] > cmax) cmax = this.cover[k]; a.push(this.interval[k]); if (this.total[k] > 0) t.push(this.total[k]); if (this.busy[k] > 0) bw.push(this.busy[k]); }
      if (a.length < 20) continue;
      const sa = summarize(a), st = summarize(t), sb = summarize(bw), ck = clockOf(i0, i1);
      // the busiest second: work at full clock over any 30 frames in a row (each frame's time x the clock around it)
      let peak = 0;
      if (ref > 0) for (let k = i0; k + 30 <= i1; k += 10) { const c = clockOf(k, k + 30); let sum = 0, cnt = 0; for (let q = k; q < k + 30; q++) if (this.busy[q] > 0) { sum += this.busy[q]; cnt++; } if (cnt && c) peak = Math.max(peak, sum / cnt * Math.min(1, c)); }
      L.push(`${this.script[s].name}: ${Math.round(sa.mean * sa.n / 1000)} | ${f2(1000 / sa.mean)} | ${f2(100 * a.filter(isLate).length / a.length)} | ${f1(st.p50)}/${f1(st.p95)} | ${ck ? f1(sb.mean * Math.min(1, ck)) : '-'}, ${peak ? f1(peak) : '-'} | ${f2(cmax)}`);
    }
    // the ladders
    for (const l of this.ladders) {
      L.push(`-- ${l.label} at ${mmss(l.at)}: load units | unit ms | clock | GPU at work ms (share of frame) | work at full clock ms | GPU finished p50/p95 | late % | not done in ${f1(target)} ms % --`);
      for (const r of l.rungs) {
        const a = [], t = [], bw = [], u = []; const i0 = Math.min(r.i1, r.i0 + 20);
        for (let k = i0; k < r.i1; k++) { a.push(this.interval[k]); if (this.total[k] > 0) t.push(this.total[k]); if (this.busy[k] > 0) bw.push(this.busy[k]); if (this.unitMs[k] > 0 && r.units) u.push(this.unitMs[k] / r.units); }
        if (!a.length) continue;
        const st = summarize(t), sb = summarize(bw), ck = clockOf(i0, r.i1), um = u.length ? median(u) : 0;
        L.push(`  ${r.units} | ${um ? um.toFixed(3) : '-'} | ${ck ? pc(ck) : '-'} | ${f1(sb.mean)} (${pc(sb.mean / target)}) | ${ck ? f1(sb.mean * Math.min(1, ck)) : '-'} | ${f1(st.p50)}/${f1(st.p95)} | ${f1(100 * a.filter(isLate).length / a.length)} | ${f1(100 * t.filter(v => v > target).length / Math.max(1, t.length))}`);
      }
      if (l.stopped) L.push('  (stopped there: a third of the frames were late)');
    }
    // where lateness begins
    L.push('-- GPU finished at (ms after start of frame): share of frames | next frame late % (route only) --');
    const edges = [0, 16, 19, 22, 25, 28, 31, target, 1e9], row = [];
    for (let e = 0; e < edges.length - 1; e++) {
      let c = 0, late = 0, all = 0;
      for (let k = 10; k < n - 1; k++) if (play(k) && play(k + 1) && this.total[k] > 0) { all++; if (this.total[k] >= edges[e] && this.total[k] < edges[e + 1]) { c++; if (isLate(this.interval[k + 1])) late++; } }
      if (c) row.push(`${e === edges.length - 2 ? 'over ' + f1(target) : f1(edges[e]) + '-' + f1(edges[e + 1])}: ${f1(100 * c / Math.max(1, all))}% | ${f1(100 * late / c)}%`);
    }
    L.push('  ' + row.join('   '));
    // the GPU's own stopwatch
    const tn = this.h.timerNames || [];
    if (tn.length && this.slotFrames) {
      L.push('-- GPU time by part over the route, from its own stopwatch: ms per frame as it ran | as work at full clock --');
      const parts = []; let sum = 0, sumW = 0;
      for (let k = 0; k < tn.length; k++) if (this.slotRuns[k]) { parts.push(`${tn[k]} ${f2(this.slotSum[k] / this.slotFrames)} | ${f2(this.slotWork[k] / this.slotFrames)}`); sum += this.slotSum[k]; sumW += this.slotWork[k]; }
      L.push('  ' + parts.join('   '));
      L.push(`  all together: ${f2(sum / this.slotFrames)} | ${f2(sumW / this.slotFrames)}`);
    }
    // parts switched off alone
    for (const c of this.costs) {
      L.push(`-- ${c.label} at ${mmss(c.at)}: ms saved (start of frame to GPU finished) with each part switched off alone; everything on: ${f1(c.base)} ms --`);
      L.push('  ' + c.rows.map(r => `${r.part} ${r.ms >= 0 ? '' : '-'}${f1(Math.abs(r.ms))}`).join(' | '));
    }
    L.push('counts: ' + info.counts);
    L.push(`-- quality changes (${this.changes.length}) --`);
    for (const c of this.changes.slice(0, 40)) L.push(`${mmss(c.t)} ${c.text}`);
    if (this.changes.length > 40) L.push(`... and ${this.changes.length - 40} more`);
    L.push(`-- hitches over 50 ms (${this.hitches.length}) --`);
    // what held each one up: the page's own work, the GPU (and which part of its work), or neither
    const blame = h => {
      let b = 0, bi = -1, j = 0;
      for (let k = Math.max(0, h.i - 2); k <= h.i; k++) { if (this.busy[k] > b) { b = this.busy[k]; bi = k; } if (this.js[k] > j) j = this.js[k]; }
      const cov = Math.max(this.cover[h.i], this.cover[Math.max(0, h.i - 3)]);
      if (b > 28 && bi >= 0) return `GPU at work ${Math.round(b)} ms, most of it in ${tn[this.topSlot[bi]] || '?'} (${Math.round(this.topMs[bi])} ms); see-through ${f1(cov)} screens`;
      if (j > 20) return `page work ${Math.round(j)} ms`;
      return `neither the page (${f1(j)} ms) nor the GPU (${f1(b)} ms) was busy: from outside the game`;
    };
    for (const h of this.hitches.slice(0, 30)) L.push(`${mmss(h.t)} ${Math.round(h.ms)} ms: ${blame(h)}; near it: ${h.why}`);
    if (this.hitches.length > 30) L.push(`... and ${this.hitches.length - 30} more`);
    L.push('errors: ' + (this.errors.length ? this.errors.join(' | ') : 'none'));
    L.push('=== end ===');
    return L.join('\n');
  }
}

function median(a) { if (!a.length) return 0; const b = Float64Array.from(a).sort(); return b[b.length >> 1]; }
