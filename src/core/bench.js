// The benchmark: plays a scripted route by itself, records every frame, and writes a report to paste back.
//
// It measures in three ways:
//   - the route itself, with the quality governor at work: frame intervals, late frames, hitches, what quality
//     was held, minute by minute so that the heat shows;
//   - a "ladder", once at the start (cool) and once at the end (warm): with quality fixed, more and more pure
//     load is added every few seconds until frames come late. The phone clocks its GPU down when the load is
//     light, so ordinary timings cannot show how much it has in reserve; the ladder finds the real ceiling;
//   - what each part costs: the GPU's own stopwatch on every stage and pass of every frame, and in the separate
//     Costs run (benchscript.js costsScript) each part switched off and on in alternating blocks of a second
//     (on, off, off, on, twice: drift cancels), timed as work at full clock, with the clock read from a small fixed
//     probe of pure load carried by every frame of the block. (The full benchmark keeps its older one-off
//     switch-off table, now also in work at full clock.)
//
// The driver stands in for the thumbs: it offers the same fields as the touch controls, so the game cannot tell
// the difference. Frame records are fixed arrays made before the run starts.
import { summarize } from './stats.js';
import { lateThreshold } from './pacer.js';
import { wrapAngle } from './math.js';

const MAXF = 24000;                 // room for more than 13 minutes at 30 a second
const COST_SETTLE = 8, COST_MEASURE = 14;
const PLAY = 0, COSTING = 1, LADDER = 2, COSTS = 3;
// The Costs run: blocks of a second (the first third of each left out: the switch, the GPU's results arriving a
// frame or two late, the clouds' history settling), on/off in the order below (two quads of A B B A), everything
// on for a moment first; the sharpness sweep holds each step of picture size for two seconds.
export const ABBA = [1, 0, 0, 1, 1, 0, 0, 1];
export const BLOCK = 30, DROP = 10, SETTLE_F = 45, SWEEP_F = 60, SWEEP_DROP = 20, PROBE = 8;
// The clouds' history read twice while a leg settles, CLOUD_GAP frames apart (the scene held still, every part on;
// Engine.cloudProbe): how much of the cloud in view holds a full history, and how much it changes between the two
// reads. On the test rig a still view's clouds hold 12 frames or more nearly everywhere and change by a few percent;
// grain the history does not take out shows as a large change and as specks (pixels that change by over a quarter).
export const CLOUD_GAP = 8;
// Wall-clock cadence, separate from clock-normalized GPU work. Compute this
// once when formatting Costs. Exclude transitions, warmup and the MP sweep.
export function costPacing(bench,leg){
  const intervals=[];
  const lateAt=lateThreshold(bench._target,bench._refresh);
  let elapsed=0,late=0;
  for(let i=1;i<bench.n;i++){
    const tag=bench.costTag[i],ms=bench.interval[i];
    if(tag<0 || tag>=SWEEP_TAG || (tag>>7)!==leg || !ABBA[tag&7] ||
       bench.costTag[i-1]!==tag || !(ms>0))continue;
    intervals.push(ms);
    elapsed+=ms;
    if(ms>lateAt)late++;
  }
  if(!intervals.length)return null;
  intervals.sort((a,b)=>a-b);
  const n=intervals.length;
  return {fps:1000*n/elapsed,p95:intervals[Math.ceil(n*.95)-1],n,late};
}
export function cloudCheck(a, b) {
  if (!a || !b || a.w !== b.w || a.h !== b.h) return null;
  let n = 0, held = 0, sum = 0, dif = 0;
  for (let i = 0; i < b.lum.length; i++) { if (!(b.see[i] < 0.9 && a.see[i] < 0.9)) continue; n++; if (b.held[i] >= 12) held++; sum += b.lum[i]; dif += Math.abs(b.lum[i] - a.lum[i]); }
  if (!n) return { cloud: 0, held: 0, change: 0, specks: 0 };
  const mean = sum / n; let specks = 0;
  for (let i = 0; i < b.lum.length; i++) if (b.see[i] < 0.9 && a.see[i] < 0.9 && Math.abs(b.lum[i] - a.lum[i]) > 0.25 * mean) specks++;
  return { cloud: n / b.lum.length, held: held / n, change: mean > 0 ? dif / n / mean : 0, specks: specks / n };
}
const LEGS = 4, PARTS_MAX = 16, LEVELS_MAX = 8, SWEEP_TAG = LEGS * 128;     // (a block's tag: under SWEEP_TAG; a step of the sweep's: from it)
// where the GPU's work goes, by timer slot: everything, the simulation, the picture, the clouds (march and history),
// the stretch to the screen, the rest (far light and anything newer). The probe's own load counts in none.
const GROUPS = ['all', 'sim', 'picture', 'clouds', 'to screen', 'other'], NG = GROUPS.length;
const groupOf = name => name === 'load units' ? -1 : name.startsWith('sim: ') ? 1 : name === 'pass: picture' || name === 'pass: portal view' || name === 'pass: plant facts' ? 2 : name === 'pass: clouds' || name === 'pass: cloud history' || name === 'pass: cloud edits' ? 3 : name === 'pass: to screen' ? 4 : 5;
// The page's work in a frame, by part (main.js frame() takes the marks). 'rest' is what is left of the frame's page
// work (the player, camera, powers, sound...); the governor runs after the page work is measured, so it is shown
// beside the rest and is not part of the mean page work. 'submit' includes the bookkeeping just after it.
export const PAGE_PARTS = ['window', 'folk', 'folk fill', 'engine prepare', 'engine encode', 'engine to screen', 'submit', 'rest', 'governor'];
const NP = PAGE_PARTS.length, IN_JS = 7;

// One part's cost from the means of its eight blocks (in ABBA's order; NaN for a block with no readings): per quad
// (A1 + A2 - B1 - B2) / 2, which a clock or a scene drifting at a steady rate cancels out of. Returns the mean of the
// quads that have all four blocks, and half the gap between the two (how far to trust it), or null.
export function abba(m) {
  const d = [];
  for (let q = 0; q + 4 <= m.length; q += 4) {
    const a1 = m[q], b1 = m[q + 1], b2 = m[q + 2], a2 = m[q + 3];
    if ([a1, b1, b2, a2].every(Number.isFinite)) d.push((a1 + a2 - b1 - b2) / 2);
  }
  if (!d.length) return null;
  const mean = d.reduce((x, y) => x + y, 0) / d.length;
  return { ms: mean, spread: d.length > 1 ? (Math.max(...d) - Math.min(...d)) / 2 : NaN, quads: d.length };
}
// A straight line through (x, y) points by least squares: y = a + b x. Null with fewer than two distinct x.
export function fitLine(xs, ys) {
  const n = xs.length; if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; }
  const den = n * sxx - sx * sx; if (Math.abs(den) < 1e-9) return null;
  const b = (n * sxy - sx * sy) / den; return { a: (sy - b * sx) / n, b };
}

const NONE = [];            // (a segment with no waypoints or casts: no new empty array every frame)

export class BenchDriver {
  constructor() {
    this.moveX = 0; this.moveY = 0; this.sprint = false; this.jumpPressed = false; this.jumpHeld = false;
    this.lookDX = 0; this.lookDY = 0;
    // the powers, as the touch controls offer them: which, how big an area, and the cast pad
    this.sel = 0; this.area = 0.2; this.areaOf = null;
    this.cast = { down: false, since: 0, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, cancelled: false, moved: false };
    // the Sword, as the touch controls offer it: chosen or not, its realm and ability, each ability's slider place
    this.sword = false; this.realm = 1; this.ability = 0; this.swordAreas = new Float32Array(10).fill(0.5);
    this.wantPitch = 0.2; this.wp = 0; this.t = 0;
  }
  begin(segment) { this.seg = segment; this.wp = 0; this.t = 0; this.wantPitch = 0.2; const c = this.cast; c.down = false; c.pressed = false; c.released = false; this._casting = null; }
  take() { this.lookDX = 0; this.lookDY = 0; this.jumpPressed = false; this.cast.pressed = false; this.cast.released = false; }
  setCharge() {}
  releaseAll() { const c = this.cast; if (c.down) { c.down = false; c.released = true; } this._casting = null; this.moveX = this.moveY = 0; }

  // t: seconds into the segment. Sets this frame's "thumbs".
  // A cast: { t, power, hold (s; none = tap), area (0..1 on the size slider; 0.2 if none), dir: [right, up] on the pad (none: thumb stays put),
  //           realm and ability (the Sword, power 10: area is that ability's own slider place),
  //           str (how far it slides, 0..1; 1 if none),
  //           slide (delay in seconds before moving the thumb), pitch, yaw, sweep, jump }
  update(t, dt, player, camera, nowMs) {
    const seg = this.seg; this.t = t;
    // ---- walking the waypoints
    let wantYaw = camera.yaw;
    const go = seg.go || NONE;
    if (this.wp < go.length) {
      const w = go[this.wp], dx = w[0] - player.x, dz = w[1] - player.z, d = Math.hypot(dx, dz);
      if (d < 6) this.wp++;
      wantYaw = Math.atan2(dx, -dz);
      const gait = w[2] || seg.gait || 'run';
      this.moveX = 0; this.moveY = gait === 'walk' ? 0.5 : 0.9; this.sprint = gait === 'sprint';
    } else { this.moveX = 0; this.moveY = 0; this.sprint = false; if (seg.face !== undefined) wantYaw = seg.face; }
    // ---- the powers
    const casts = seg.casts || NONE;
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
        // (areaOf, if set: the script's place on the slider turned into today's for that power: benchArea in powers.js)
        const a = holding.area === undefined ? 0.2 : holding.area;
        this.sel = holding.power;
        if (holding.power === 10) { this.sword = true; this.realm = holding.realm || 1; this.ability = holding.ability || 0; this.area = a; this.swordAreas[(this.realm - 1) * 5 + this.ability] = a; p.cancelled = false; p.moved = !!holding.sweep; }
        else { this.sword = false; this.area = this.areaOf ? this.areaOf(a, holding.power) : a; }
        p.down = true; p.pressed = true; p.since = nowMs; p.heldMs = 0;
        p.hasDir = !!holding.dir && !holding.slide; p.dx = p.hasDir ? holding.dir[0] : 0; p.dy = p.hasDir ? holding.dir[1] : 0; p.mag = p.peak = holding.str === undefined ? 1 : holding.str;
        this._casting = holding;
        if (this.onCast) this.onCast(holding.power);
      } else this._casting = null;
    }
    if (p.down) p.heldMs = nowMs - p.since;
    if(p.down && holding?.slide && holding.dir && t-holding.t>=holding.slide){
      p.hasDir=true; p.dx=holding.dir[0]; p.dy=holding.dir[1];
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
  // hooks: { governor, parts: [names], setPart(name, on), teleport(x, z, yaw), mark(label), info() -> {...},
  //          timerNames, clockSlot, unitSlot, setUnits(n), fixQuality(on), levels() -> [particles level, simulation level],
  //          ref() -> full-clock reference ms (the governor's), and for the Costs run: setCostPart(name, on),
  //          ready(segment) -> whether a flight has got where it holds, resLevels, setRes(level) (-1: back to the
  //          governor's level) }
  constructor(script, hooks) {
    this.script = script; this.h = hooks;
    this.interval = new Float32Array(MAXF); this.js = new Float32Array(MAXF); this.total = new Float32Array(MAXF);
    this.res = new Float32Array(MAXF); this.seg = new Uint8Array(MAXF); this.mode = new Uint8Array(MAXF);
    this.busy = new Float32Array(MAXF);                      // the GPU's own measure of how long it worked on the frame
    this.refMs = new Float32Array(MAXF);                     // how long the reference stage took (tells the GPU's clock)
    this.unitMs = new Float32Array(MAXF);                    // how long the pure load took (ladder)
    this.lvP = new Uint8Array(MAXF); this.lvS = new Uint8Array(MAXF);
    this.page = new Float32Array(MAXF * NP);                 // the page's work by part (PAGE_PARTS), ms
    this.costTag = new Int16Array(MAXF);                     // a Costs block's frame: leg*128 + part*8 + block; SWEEP_TAG + leg*8 + level in the sweep; -1 none
    this.cover = new Float32Array(MAXF);                     // see-through layers: how much of the picture the particle cards covered, in screens
    this.topSlot = new Uint8Array(MAXF); this.topMs = new Float32Array(MAXF);     // the part the GPU spent longest on, and how long
    const nt = (hooks.timerNames || []).length;
    this.slotSum = new Float64Array(nt); this.slotWork = new Float64Array(nt); this.slotRuns = new Uint32Array(nt); this.slotFrames = 0;
    // Frame timestamps arrive after the corresponding cast, sometimes in
    // the next leg. Accumulate against the leg recorded at submission.
    this.legGPU = new Float64Array(script.length * (nt + 1));
    this.slotGroup = Int8Array.from((hooks.timerNames || []).map(groupOf));
    // the Costs run's sums: work at full clock by group, per leg, part and block; and per leg and step of the sweep
    this.cAcc = new Float64Array(LEGS * PARTS_MAX * 8 * NG); this.cCnt = new Uint32Array(LEGS * PARTS_MAX * 8);
    // (and stage by stage, per leg, over the blocks with everything on: the stopwatch's own table of a Costs leg)
    this.lSlot = new Float64Array(LEGS * nt); this.lRuns = new Uint32Array(LEGS * nt); this.lFrames = new Uint32Array(LEGS);
    this.sAcc = new Float64Array(LEGS * LEVELS_MAX * 2); this.sCnt = new Uint32Array(LEGS * LEVELS_MAX);
    this.sMP = new Float64Array(LEGS * LEVELS_MAX); this.sFrames = new Uint32Array(LEGS * LEVELS_MAX);   // picture size held in the sweep (from the frames themselves)
    this.legs = []; this.costs = null; this.curTag = -1; this.costNotes = []; this._costCut = 0;
    this._target = 33.3; this._refresh = 16.7; this._unitRef = 0;
    this.n = 0; this.running = false; this.driver = new BenchDriver();
    this.hitches = []; this.costRows = []; this.changes = []; this.errors = []; this.ladders = [];
    this.segIndex = -1; this.segStart = 0;
    this.cost = null;      // a parts-measuring block in progress
    this.ladder = null;    // a ladder in progress
  }
  get duration() {
    const costsSecs = c => (c.wait ? 25 : 0) + (SETTLE_F + c.parts.length * 8 * BLOCK + (c.sweep ? (this.h.resLevels || 7) * SWEEP_F : 0)) / 30;
    return this.script.reduce((a, s) => a + s.dur + (s.cost ? (s.parts ? s.parts.length * 1.6 + 1 : 21) : 0) + (s.ladder ? s.ladder.length * (s.rung || 4) : 0) + (s.costs ? costsSecs(s.costs) : 0), 0);
  }

  start() {
    this.n = 0; this.running = true; this.elapsed = 0; this.segIndex = -1; this.segEnd = 0;
    this.hitches.length = 0; this.costRows.length = 0; this.changes.length = 0; this.errors.length = 0; this.ladders.length = 0; this.legs.length = 0; this.costNotes.length = 0; this._costCut = 0;
    this.cost = null; this.ladder = null; this.costs = null; this.curTag = -1;
    this.slotSum.fill(0); this.slotWork.fill(0); this.slotRuns.fill(0); this.slotFrames = 0;
    this.legGPU.fill(0);
    this.cAcc.fill(0); this.cCnt.fill(0); this.sAcc.fill(0); this.sCnt.fill(0); this.sMP.fill(0); this.sFrames.fill(0);
    this.lSlot.fill(0); this.lRuns.fill(0); this.lFrames.fill(0);
    // read once: the frame's length and the probe's full-clock time do not change during a run (bench.gpuTimes
    // used to build the whole info() on every GPU result just to read the reference)
    const info = this.h.info(); this._target = info.target; this._refresh = info.refresh; this._unitRef = info.unitRef || 0;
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
    if (s.costs) this._beginCosts(s);
    this.h.mark('bench: ' + s.name);
  }
  get special() { return this.cost || this.ladder || this.costs; }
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
    this.curTag = -1;
    if (this.costs) this._stepCosts();
    return this.driver;
  }

  // Call at the end of each frame with what was measured. The GPU's numbers are filled in later.
  // split: the page's work by part, ms: the first IN_JS of PAGE_PARTS, then the governor's; or none.
  record(interval, js, megapixels, events, nowMs, cover = 0, split = null) {
    const i = this.n; if (i >= MAXF) return -1;
    this.cover[i] = cover; this.topMs[i] = 0; this.costTag[i] = this.curTag;
    if (this.curTag >= SWEEP_TAG) { this.sMP[this.curTag - SWEEP_TAG] += megapixels; this.sFrames[this.curTag - SWEEP_TAG]++; }
    { const o = i * NP; let sum = 0; for (let k = 0; k < IN_JS; k++) { const v = split ? split[k] : 0; this.page[o + k] = v; sum += v; } this.page[o + IN_JS] = Math.max(0, js - sum); this.page[o + IN_JS + 1] = split ? split[IN_JS] : 0; }
    this.interval[i] = interval; this.js[i] = js; this.total[i] = 0; this.busy[i] = 0; this.refMs[i] = 0; this.unitMs[i] = 0; this.res[i] = megapixels;
    this.seg[i] = this.segIndex; this.mode[i] = this.cost ? COSTING : this.ladder ? LADDER : this.costs ? COSTS : PLAY;
    const lv = this.h.levels(); this.lvP[i] = lv[0]; this.lvS[i] = lv[1];
    if (interval > 50 && i > 5 && !this.special) this.hitches.push({ t: this.elapsed, ms: interval, i, why: events.near(nowMs, 300).filter(e => !e.startsWith('bench:')).slice(-3).join('; ') || 'no event near it' });
    this.n++;
    return i;
  }
  gpuDone(i, total) { if (i >= 0 && i < MAXF) this.total[i] = total; }
  // The GPU's own times for frame i: ms per slot (0 where a slot did not run), their sum, and which slots ran
  // (counted as runs even when their time read 0; without ran, a time above 0 counts as a run).
  gpuTimes(i, ms, busy, ran) {
    if (i < 0 || i >= MAXF) return;
    this.busy[i] = busy; this.refMs[i] = ms[this.h.clockSlot] || 0; this.unitMs[i] = ms[this.h.unitSlot] || 0;
    let top = 0; for (let k = 1; k < ms.length; k++) if (ms[k] > ms[top]) top = k;
    this.topSlot[i] = top; this.topMs[i] = ms[top] || 0;
    if (this.costTag[i] >= 0) this._costSample(i, this.costTag[i], ms, ran);
    // times are also added up as work at full clock (time x how fast the GPU was clocked on that frame)
    // (the reference stage takes turns with others: on a frame without it, its last reading stands. Build 25's report
    // counted such frames at full clock, which overstated every stage that runs on them.)
    // (the clock as the governor reads it: the mean of its last 16 accepted readings, not this frame's one reading,
    // which on a stage of a few timer steps is a step or two off; the single reading stands in without a governor)
    if (this.refMs[i] > 0) this._lastRef = this.refMs[i];
    const g = this.h.governor, lastRef = g && g.lastRef > 0 ? g.lastRef : this._lastRef;
    const ref = this.h.ref ? this.h.ref() : 0, clock = ref > 0 && lastRef > 0 ? Math.min(1, ref / lastRef) : 1;
    // (the full benchmark's switch-off table: work at full clock, no longer the time to the GPU's finish, which
    // follows the phone's clock and came out negative)
    if (this.mode[i] === COSTING && this.cost) { let w = 0; for (let k = 0; k < ms.length; k++) if (this.slotGroup[k] >= 0) w += ms[k]; this.cost.samples.push(w * clock); }
    if (this.mode[i] !== PLAY) return;
    this.slotFrames++;
    const row = this.seg[i] * (this.slotSum.length + 1);
    this.legGPU[row]++;
    for (let k = 0; k < this.slotSum.length; k++) if (ran ? ran[k] : ms[k] > 0) {
      this.slotSum[k] += ms[k]; this.slotWork[k] += ms[k] * clock; this.slotRuns[k]++;
      this.legGPU[row + 1 + k] += ms[k];
    }
  }
  // A frame of a Costs block: its work by group, in units of the probe it carried (slot ms / probe ms per unit: the
  // GPU's clock divides out of both). The tables turn these into ms at the fastest clock the probe was seen to run
  // at in this run (probeRef), the same factor for every block, so the scale stays linear and on and off blocks
  // compare like for like. Frames whose probe did not read are left out.
  _costSample(i, tag, ms, ran) {
    const per = this.unitMs[i] / PROBE; if (!(per > 0) || i < this._costCut) return;
    const clock = 1 / per;
    if (tag < SWEEP_TAG) {
      const o = tag * NG; this.cCnt[tag]++;
      for (let k = 0; k < ms.length; k++) { const g = this.slotGroup[k]; if (g < 0) continue; const w = ms[k] * clock; this.cAcc[o] += w; this.cAcc[o + g] += w; }
      // (the same frames stage by stage, where the block has everything on: what each stage of the simulation costs a
      // run and how often it runs, the clouds' march and history, the picture, glow and beams, each on its own; the
      // parts' table cannot tell these apart. No more work on the GPU: the stopwatch reads them every frame anyway)
      if (ABBA[tag & 7] === 1) {
        const leg = tag >> 7, nt = this.slotGroup.length, q = leg * nt; this.lFrames[leg]++;
        for (let k = 0; k < nt && k < ms.length; k++) if (this.slotGroup[k] >= 0 && (ran ? ran[k] : ms[k] > 0)) { this.lSlot[q + k] += ms[k] * clock; this.lRuns[q + k]++; }
      }
    } else {
      const t = tag - SWEEP_TAG, o = t * 2; this.sCnt[t]++;
      let w = 0; for (let k = 0; k < ms.length; k++) if (this.slotGroup[k] >= 0) w += ms[k];
      this.sAcc[o] += w * clock; this.sAcc[o + 1] += (ms[this.h.pictureSlot] || 0) * clock;
    }
  }

  // ---- the Costs run: each part on and off in blocks of a second, the scene held still, quality frozen
  _beginCosts(seg) {
    const parts = seg.costs.parts.slice(0, PARTS_MAX);
    // (said aloud: the tags have room for PARTS_MAX parts a leg, and a part past them was left out without a word)
    if (seg.costs.parts.length > PARTS_MAX) this.errors.push(`more parts than there is room for in ${seg.name}: ${seg.costs.parts.slice(PARTS_MAX).join(', ')} left out`);
    if (this.legs.length >= LEGS) { this.errors.push('more Costs legs than there is room for: ' + seg.name); return; }
    this.h.setUnits(PROBE);
    if (this.h.freezeQuality) this.h.freezeQuality(true);      // (quality held still from the first block on)
    this.costs = { seg, leg: this.legs.length, parts, phase: seg.costs.wait ? 'wait' : 'settle', f: 0, p: 0, b: 0, lv: 0, waited: 0, sweep: !!seg.costs.sweep };
    this.legs.push({ name: seg.costs.leg || seg.name, at: this.elapsed, parts, sweep: !!seg.costs.sweep });
  }
  // (called at the start of each frame: sets what this frame draws and how it counts)
  _stepCosts() {
    const c = this.costs;
    switch (c.phase) {
      case 'wait':           // a flight getting to where it holds (up to 45 s; then measured where it is)
        if (!this.h.ready || this.h.ready(c.seg)) { c.phase = 'settle'; c.f = 0; this.legs[c.leg].at = this.elapsed; }
        else if (++c.waited > 30 * 45) { this.errors.push(`${c.seg.name}: the flight did not get to its height in 45 s; measured where it was`); c.phase = 'settle'; c.f = 0; }
        return;
      case 'settle':
        // (the clouds' history, once a leg: see cloudCheck)
        if (!c.resume && !c.clouds && this.h.cloudProbe && c.f === SETTLE_F - CLOUD_GAP - 2) { const leg = this.legs[c.leg]; c.clouds = this.h.cloudProbe(); leg.cloudsA = c.clouds; }
        if (!c.resume && c.clouds && c.f === SETTLE_F - 2) { const leg = this.legs[c.leg], A = leg.cloudsA; leg.cloudsA = null; Promise.all([A, this.h.cloudProbe()]).then(([a, b]) => { leg.clouds = cloudCheck(a, b); }, () => { }); }
        if (++c.f >= SETTLE_F) { c.phase = c.resume || 'parts'; c.resume = null; c.f = 0; }
        return;
      case 'parts':
        if (!c.p && !c.b && !c.f) this.legs[c.leg].picture = this.h.pictureInfo?.();
        if (c.f === 0) this.h.setCostPart(c.parts[c.p], ABBA[c.b] === 1);
        if (c.f >= DROP) this.curTag = c.leg * 128 + c.p * 8 + c.b;
        if (++c.f >= BLOCK) {
          c.f = 0;
          if (++c.b >= ABBA.length) { this.h.setCostPart(c.parts[c.p], true); c.b = 0; if (++c.p >= c.parts.length) c.phase = c.sweep && this.h.setRes ? 'sweep' : 'end'; }
        }
        return;
      case 'sweep':
        if (c.f === 0) this.h.setRes(c.lv);
        if (c.f >= SWEEP_DROP) this.curTag = SWEEP_TAG + c.leg * LEVELS_MAX + c.lv;
        if (++c.f >= SWEEP_F) { c.f = 0; if (++c.lv >= Math.min(LEVELS_MAX, this.h.resLevels || 0)) { this.h.setRes(-1); c.phase = 'end'; } }
        return;
      default:
        this.h.setUnits(0); this.costs = null;
        this.segEnd = Math.min(this.segEnd, this.elapsed);     // carry on at once
    }
  }
  // The run was paused, or the page hidden: the GPU's clock falls meanwhile, a step that the blocks on either side of
  // it cannot cancel. The part (or the sweep) being measured is measured again from its first block, after a settle.
  interrupted(why) {
    const c = this.costs; if (!c || (c.phase !== 'parts' && c.phase !== 'sweep')) return;
    this._costCut = this.n;          // (results still on their way for frames before this are not counted)
    if (c.phase === 'parts') {
      for (let b = 0; b < ABBA.length; b++) { const t = c.leg * 128 + c.p * 8 + b; this.cCnt[t] = 0; this.cAcc.fill(0, t * NG, t * NG + NG); }
      this.h.setCostPart(c.parts[c.p], true); c.b = 0;
      this.costNotes.push(`${why} during '${c.parts[c.p]}' (${this.legs[c.leg].name}): that part was measured again`);
    } else {
      for (let lv = 0; lv < LEVELS_MAX; lv++) { const t = c.leg * LEVELS_MAX + lv; this.sCnt[t] = 0; this.sFrames[t] = 0; this.sMP[t] = 0; this.sAcc.fill(0, t * 2, t * 2 + 2); }
      this.h.setRes(-1); c.lv = 0;
      this.costNotes.push(`${why} during the sharpness sweep (${this.legs[c.leg].name}): it was measured again`);
    }
    c.resume = c.phase; c.phase = 'settle'; c.f = 0;
  }
  // The probe's ms per unit at the fastest clock seen over the Costs frames (the 2nd percentile, so that one odd
  // reading does not set it), or 0 with no readings.
  probeRef() {
    const v = []; for (let i = 0; i < this.n; i++) if (this.costTag[i] >= 0 && this.unitMs[i] > 0) v.push(this.unitMs[i] / PROBE);
    if (!v.length) return 0;
    v.sort((a, b) => a - b); return v[Math.floor(0.02 * (v.length - 1))];
  }
  // A leg stage by stage, over its frames with everything on: per stopwatch slot that ran { name, ms (a frame, at the
  // fastest clock seen), sim, run (ms each time it ran), share (of frames it ran in) }.
  stageTable(leg) {
    const tn = this.h.timerNames || [], nt = this.slotGroup.length, n = this.lFrames[leg], ref = this.probeRef(), rows = [];
    if (!n || !(ref > 0)) return rows;
    for (let k = 0; k < nt; k++) {
      const r = this.lRuns[leg * nt + k]; if (!r) continue;
      const w = this.lSlot[leg * nt + k] * ref;
      rows.push({ name: tn[k], ms: w / n, sim: tn[k].startsWith('sim: '), run: w / r, share: r / n });
    }
    return rows;
  }
  // The table of one leg: per part { part, ms, spread, where (the group most of it was in), msWhere }, and the mean
  // work with everything on.
  costTable(leg) {
    const L = this.legs[leg]; if (!L) return null;
    const ref = this.probeRef();
    let onSum = 0, onN = 0;
    const rows = L.parts.map((part, p) => {
      const m = new Array(8), g = [];
      for (let b = 0; b < 8; b++) {
        const t = leg * 128 + p * 8 + b, n = this.cCnt[t];
        m[b] = n ? this.cAcc[t * NG] / n * ref : NaN;
        if (n && ABBA[b]) { onSum += m[b]; onN++; }
      }
      const r = abba(m);
      let where = '', msWhere = 0;
      if (r) for (let k = 1; k < NG; k++) {
        const mk = new Array(8); for (let b = 0; b < 8; b++) { const t = leg * 128 + p * 8 + b, n = this.cCnt[t]; mk[b] = n ? this.cAcc[t * NG + k] / n * ref : NaN; }
        const rk = abba(mk); if (rk && Math.abs(rk.ms) > Math.abs(msWhere)) { msWhere = rk.ms; where = GROUPS[k]; }
      }
      return { part, ms: r ? r.ms : NaN, spread: r ? r.spread : NaN, where, msWhere };
    });
    return { name: L.name, at: L.at, rows, on: onN ? onSum / onN : NaN };
  }
  sweepTable(leg) {
    const out = [], ref = this.probeRef();
    for (let lv = 0; lv < LEVELS_MAX; lv++) {
      const t = leg * LEVELS_MAX + lv, n = this.sCnt[t], nf = this.sFrames[t];
      if (nf) out.push({ level: lv, all: n ? this.sAcc[t * 2] / n * ref : NaN, picture: n ? this.sAcc[t * 2 + 1] / n * ref : NaN, mp: this.sMP[t] / nf });
    }
    return out;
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
    this.costRows.push({ label: c.label, at: this.elapsed, base: median(c.base), rows });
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
    for (let k = rung.i0 + 20; k < rung.i1; k++) { c++; if (this.interval[k] > this._target + 8) late++; }
    l.idx++; l.t = 0; l.i0 = this.n;
    if (l.idx >= l.steps.length || (c > 20 && late / c > 0.33)) {
      l.stopped = l.idx < l.steps.length;
      this.h.setUnits(0); this.h.fixQuality(false);
      this.ladders.push(l); this.ladder = null;
      this.segEnd = Math.min(this.segEnd, this.elapsed);
    } else this.h.setUnits(l.steps[l.idx]);
  }

  note(text) { this.changes.push({ t: this.elapsed, text }); }

  // The page's work by part over the frames that pass f: 'part mean/p95' for each, in ms.
  pageSplit(f) {
    const out = [];
    for (let k = 0; k < NP; k++) { const v = []; for (let i = 10; i < this.n; i++) if (f(i)) v.push(this.page[i * NP + k]); const s = summarize(v); if (s.n) out.push(`${PAGE_PARTS[k]} ${s.mean.toFixed(2)}/${s.p95.toFixed(2)}`); }
    return out.join(' | ');
  }

  report() {
    if (this.legs.length) return this.costsReport();
    const n = this.n, info = this.h.info();
    const pick = (arr, f) => { const out = []; for (let i = 10; i < n; i++) if (f(i)) out.push(arr[i]); return out; };
    const play = i => this.mode[i] === PLAY;
    const iv = summarize(pick(this.interval, play)), js = summarize(pick(this.js, play));
    const tot = summarize(pick(this.total, i => play(i) && this.total[i] > 0));
    const target = info.target, refresh = info.refresh, ref = (this.h.ref && this.h.ref()) || info.ref, unitRef = info.unitRef;
    const lateAt = lateThreshold(target,refresh);
    const isLate = v => v > lateAt;
    const lateIv = pick(this.interval, play).filter(isLate).length;
    const lateGpu = pick(this.total, i => play(i) && this.total[i] > target).length;
    const f1 = v => v.toFixed(1), f2 = v => v.toFixed(2), pc = v => Math.round(100 * v) + '%';
    const mmss = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
    // how fast the GPU was clocked over a run of frames, from the reference stage (1 = as fast as while loading)
    // (one cap for the clock, as in gpuTimes: the reference is the fastest the stage was seen to run)
    // (a mean, not a median: a median of readings 2-3 timer steps long lands on a step)
    const clockOf = (a, b) => { let sum = 0, cnt = 0; for (let k = a; k < b; k++) if (this.refMs[k] > 0) { sum += this.refMs[k]; cnt++; } return ref > 0 && cnt ? Math.min(1, ref / (sum / cnt)) : 0; };
    const L = [];
    L.push(`=== BIOMES ${info.title || 'BENCH'} build ${info.build} ${new Date().toISOString()} ===`);
    for (const l of info.lines) L.push(l);
    const secs = pick(this.interval, play).reduce((a, b) => a + b, 0) / 1000;
    L.push(`overall (the route, governor at work): ${f1(secs)} s, ${iv.n} frames, ${f2(iv.n / secs)} fps; late frames ${lateIv} (${f2(100 * lateIv / Math.max(1, iv.n))} %); ` +
      `GPU not done within ${f1(target)} ms: ${lateGpu} (${f2(100 * lateGpu / Math.max(1, tot.n))} %); hitches over 50 ms: ${this.hitches.length}`);
    L.push(`frame interval ms: p50 ${f1(iv.p50)} p95 ${f1(iv.p95)} p99 ${f1(iv.p99)} max ${f1(iv.max)}`);
    L.push(`start of frame to GPU finished, ms: p50 ${f1(tot.p50)} p95 ${f1(tot.p95)} p99 ${f1(tot.p99)} max ${f1(tot.max)}`);
    L.push(`page work ms: mean ${f2(js.mean)} p95 ${f2(js.p95)} max ${f1(js.max)}`);
    L.push('page work by part (the governor after it), ms mean/p95: ' + this.pageSplit(play));
    const bz = summarize(pick(this.busy, i => play(i) && this.busy[i] > 0));
    if (bz.n) {
      const ck = clockOf(10, n);
      L.push(`GPU at work per frame (its own stopwatch), ms: mean ${f1(bz.mean)} p50 ${f1(bz.p50)} p95 ${f1(bz.p95)} max ${f1(bz.max)} = ${pc(bz.mean / target)} of the frame`);
      L.push(`full-clock reference: stage ${f2(ref)} ms, one load unit ${unitRef ? unitRef.toFixed(3) : '?'} ms (learned in a burst while loading); governor's ceiling at the end: ${f1(info.cap)} ms of work`);
      const qs = smallestStep(pick(this.refMs, i => play(i) && this.refMs[i] > 0));
      L.push(`reference stage's raw readings: ${qs.n}, ${qs.distinct} different; smallest step between two of them ${qs.step ? (qs.step * 1000).toFixed(2) + ' us' : '-'} (the timer's quantum if it has one: about 0.001 us means none)`);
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
    if (this.slotFrames && this.h.timerNames?.length && this.script.some(s => s.casts?.length)) {
      const timers = this.h.timerNames || [];
      const keys = ['sim: particles', 'pass: particles air', 'sim: sand and snow', 'pass: clouds', 'pass: picture'];
      const slots = keys.map(k => timers.indexOf(k));
      L.push('-- GPU ms per frame by cast, including skipped steps as zero | ' + keys.join(' | ') + ' --');
      for (let s = 0; s < this.script.length; s++) {
        const row = s * (timers.length + 1), frames = this.legGPU[row];
        if (frames) L.push(this.script[s].name + ' | ' + slots.map(k => k < 0 ? '-' : f2(this.legGPU[row + 1 + k] / frames)).join(' | '));
      }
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
      L.push('-- GPU time by part over the route, from its own stopwatch: ms per frame as it ran | as work at full clock (for the simulation, then: ms of work each time it runs, and in what share of frames) --');
      const parts = []; let sum = 0, sumW = 0;
      for (let k = 0; k < tn.length; k++) if (this.slotRuns[k]) {
        const perRun = tn[k].startsWith('sim: ') ? ` | ${f2(this.slotWork[k] / this.slotRuns[k])} in ${pc(this.slotRuns[k] / this.slotFrames)}` : '';
        parts.push(`${tn[k]} ${f2(this.slotSum[k] / this.slotFrames)} | ${f2(this.slotWork[k] / this.slotFrames)}${perRun}`); sum += this.slotSum[k]; sumW += this.slotWork[k];
      }
      L.push('  ' + parts.join('   '));
      L.push(`  all together: ${f2(sum / this.slotFrames)} | ${f2(sumW / this.slotFrames)}`);
    }
    // parts switched off alone
    for (const c of this.costRows) {
      L.push(`-- ${c.label} at ${mmss(c.at)}: ms of work at full clock saved with each part switched off alone; everything on: ${f1(c.base)} ms --`);
      L.push('  ' + c.rows.map(r => `${r.part} ${r.ms >= 0 ? '' : '-'}${f1(Math.abs(r.ms))}`).join(' | '));
    }
    L.push('counts: ' + info.counts);
    if (info.census) L.push('census: ' + info.census);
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

Benchmark.prototype.costsReport = function () {
  const info = this.h.info(), L = [], n = this.n;
  const f2 = v => Number.isFinite(v) ? (Math.abs(v) < 0.005 ? 0 : v).toFixed(2) : '-';
  const mmss = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  L.push(`=== BIOMES ${info.title || 'COSTS'} build ${info.build} ${new Date().toISOString()} ===`);
  for (const l of info.lines) L.push(l);
  if (info.quality) L.push('quality held still for the whole run: ' + info.quality);
  const pr = this.probeRef();
  if (info.qualityFrom) L.push('those levels: ' + info.qualityFrom);
  L.push(`how: each part off and on in blocks of 1 s (on, off, off, on, twice); ms of GPU work it adds, on minus off, at the fastest clock seen in the run. ± is half the gap between the two rounds. The clock is read from a fixed load of ${PROBE} units on every frame (one unit ${pr ? pr.toFixed(3) : '?'} ms at the fastest; ${this._unitRef ? this._unitRef.toFixed(3) : '?'} ms in the burst while loading). The probe follows the GPU's core clock, not its memory clock.`);
  for (const nt of this.costNotes) L.push('note: ' + nt);
  for (let g = 0; g < this.legs.length; g++) {
    const t = this.costTable(g);
    L.push(`-- ${t.name}, from ${mmss(t.at)}; everything on: ${f2(t.on)} ms of work --`);
    const pace=costPacing(this,g);
    if(pace)L.push(`  all-on game cadence ${f2(pace.fps)} fps, p95 ${f2(pace.p95)} ms, ${pace.late}/${pace.n} late frames`);
    if (this.legs[g].picture) L.push('  ' + this.legs[g].picture);
    const cl = this.legs[g].clouds;
    if (cl) L.push(`  clouds' history, held still: cloud over ${Math.round(100 * cl.cloud)}% of the view; ${Math.round(100 * cl.held)}% of it holds 12+ frames; it changes ${(100 * cl.change).toFixed(1)}% in ${CLOUD_GAP} frames; specks ${(100 * cl.specks).toFixed(1)}%`);
    for (const r of t.rows) L.push(`  ${(info.partNames && info.partNames[r.part]) || r.part}: ${f2(r.ms)} ± ${f2(r.spread)}${r.where && Math.abs(r.msWhere) >= 0.05 ? ` (most in ${r.where}: ${f2(r.msWhere)})` : ''}`);
    const st = this.stageTable(g);
    if (st.length) {
      L.push(`-- stage by stage, ${t.name}, everything on: ms of work a frame at the fastest clock (a stage of the simulation, then: ms each time it runs, and in what share of frames) --`);
      L.push('  ' + st.map(r => `${r.name} ${f2(r.ms)}${r.sim ? ` | ${f2(r.run)} in ${Math.round(100 * r.share)}%` : ''}`).join('   '));
    }
    const sw = this.sweepTable(g);
    if (sw.length) {
      L.push(`-- sharpness, ${t.name}: picture size MP: picture pass | all work, ms at the fastest clock seen --`);
      L.push('  ' + sw.map(r => `${r.mp.toFixed(2)}: ${f2(r.picture)} | ${f2(r.all)}`).join('   '));
      const ok = sw.filter(r => Number.isFinite(r.picture));
      const fp = fitLine(ok.map(r => r.mp), ok.map(r => r.picture)), fa = fitLine(ok.map(r => r.mp), ok.map(r => r.all));
      if (fp && fa) L.push(`  picture pass = ${f2(fp.a)} ms + ${f2(fp.b)} ms per MP; all work = ${f2(fa.a)} ms + ${f2(fa.b)} ms per MP`);
    }
  }
  const js = []; let hitches = 0; for (let i = 10; i < n; i++) { js.push(this.js[i]); if (this.interval[i] > 50) hitches++; }
  const sj = summarize(js);
  L.push(`page work ms: mean ${f2(sj.mean)} p95 ${f2(sj.p95)}; by part, mean/p95: ` + this.pageSplit(() => true));
  L.push(`frames ${n}, over 50 ms: ${hitches} (the climb's window moves among them)`);
  L.push('counts: ' + info.counts);
  if (info.census) L.push('census: ' + info.census);
  L.push('errors: ' + (this.errors.length ? this.errors.join(' | ') : 'none'));
  L.push('=== end ===');
  return L.join('\n');
};

// The smallest nonzero step between any two of a set of timer readings (ms): sorted, the smallest gap between
// neighbours that differ by more than float noise. A timer that rounds to a quantum q shows q (given enough readings);
// one that does not shows about 1 ns. Also how many readings, and how many different values. Pure, for the report.
export function smallestStep(readings) {
  const a = Float64Array.from(readings).filter(v => v > 0).sort();
  let step = 0, distinct = a.length ? 1 : 0;
  for (let k = 1; k < a.length; k++) { const d = a[k] - a[k - 1]; if (d > 5e-7) { distinct++; if (!step || d < step) step = d; } }
  return { step, distinct, n: a.length };
}
function median(a) { if (!a.length) return 0; const b = Float64Array.from(a).sort(); return b[b.length >> 1]; }
