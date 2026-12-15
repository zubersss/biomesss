// The Costs run's arithmetic, without the game: the ABBA pairs (sign, mean, a drifting clock or scene cancelling),
// the line through the sharpness sweep, and a whole run of the Benchmark on made-up GPU timings: two parts with known
// costs, a GPU whose clock wanders, results that come back two frames late. Also: no info() per frame.
// Run: node tools/tests/bench-costs.test.mjs   (with node --expose-gc it also measures the bench path's garbage)
import { Benchmark, abba, fitLine, ABBA, BLOCK, DROP, PROBE, cloudCheck, CLOUD_GAP } from '../../src/core/bench.js';
import { costsScript, COST_PARTS, HEAVY_PARTS, FOREST_PARTS, checkScript, FlightPilot } from '../../src/game/benchscript.js';
import { BenchDriver, smallestStep } from '../../src/core/bench.js';
import { Player } from '../../src/game/player.js';
import { FollowCamera } from '../../src/game/camera.js';

let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;

// ---- abba: block means in the order on, off, off, on, on, off, off, on
{
  const blocks = (base, d, drift = 0) => ABBA.map((on, b) => base + (on ? d : 0) + drift * b);
  const r = abba(blocks(10, 1.5));
  check('abba: a part that costs 1.5 ms reads +1.5', r && near(r.ms, 1.5, 1e-9), r);
  const s = abba(blocks(10, -0.7));
  check('abba: a part that saves 0.7 ms reads -0.7 (sign kept)', s && near(s.ms, -0.7, 1e-9), s);
  const d = abba(blocks(10, 0.4, 0.9));           // the work creeps up by 0.9 ms per block (heat, a scene drifting)
  check('abba: a steady drift cancels exactly', d && near(d.ms, 0.4, 1e-9), d);
  check('abba: two quads, spread 0 when they agree', d && d.quads === 2 && near(d.spread, 0, 1e-9), d);
  const m = blocks(10, 1); m[4] += 0.6; m[7] += 0.6;   // the second quad's 'on' blocks read 0.6 higher
  const e = abba(m);
  check('abba: mean of the quads, spread half their gap', e && near(e.ms, 1.3, 1e-9) && near(e.spread, 0.3, 1e-9), e);
  const g = blocks(10, 1); g[1] = NaN;
  const h = abba(g);
  check('abba: a quad with a block missing is left out', h && h.quads === 1 && near(h.ms, 1, 1e-9) && Number.isNaN(h.spread), h);
  check('abba: no readings at all gives null', abba(new Array(8).fill(NaN)) === null);
}
// ---- fitLine
{
  const f = fitLine([0.4, 0.6, 1.0, 1.5], [3 + 8 * 0.4, 3 + 8 * 0.6, 3 + 8, 3 + 12]);
  check('fitLine: picture = 3 ms + 8 ms per MP', f && near(f.a, 3, 1e-9) && near(f.b, 8, 1e-9), f);
  check('fitLine: one point gives null', fitLine([1], [2]) === null);
}
// ---- the scripts
{
  const places = ['prairie', 'snow', 'desert', 'test'];
  for (const p of places) {
    const s = costsScript(p);
    check(`costsScript(${p}): a ground leg with the sweep and a 300 m hold, every part in both, no casts`,
      s.length === 4 && s[0].costs.sweep && !s[0].fly && s[1].fly && s[1].fly.hold && s[1].fly.hold.height === 300 && s[1].costs.wait &&
      s.slice(0, 2).every(x => x.costs.parts.length === COST_PARTS.length && !x.casts && !x.go), s.map(x => x.name));
    // the heavy leg: every power cast back on the ground, the storm last (a cast of any other ends the benchmark's
    // storms) and over the whole map, all done within the segment; then the parts off and on where it stands
    const c = s[2].casts || [], last = c[c.length - 1];
    check(`costsScript(${p}): the heavy leg casts eight powers on the ground, the storm last over the whole map, then measures where it stands`,
      !s[2].costs && s[2].at && !s[2].fly && c.length === 8 && new Set(c.map(x => x.power)).size === 8 && last.power === 5 && last.area === 1 &&
      c.every(x => x.t + x.hold < s[2].dur) && c.every((x, i) => i === 0 || x.t >= c[i - 1].t + c[i - 1].hold) &&
      s[3].costs && !s[3].at && !s[3].casts && !s[3].costs.sweep && s[3].costs.parts.join() === HEAVY_PARTS.join() && HEAVY_PARTS.every(q => COST_PARTS.includes(q)),
      { casts: c, seg: s[3] });
  }
  check('the quick check has no parts block any more', places.every(p => checkScript(p).every(x => !x.cost)));
  // the Jungle: under its roof, and the forest's layers weighed apart after the usual parts (16 parts a leg at most)
  {
    const s = costsScript('jungle'), all = [...COST_PARTS, ...FOREST_PARTS];
    check('costsScript(jungle): its own spot under the roof, the forest\'s layers after the usual parts in both calm legs, 16 at most',
      s.length === 4 && s[0].at.join() !== costsScript('test')[0].at.join() && s[0].costs.sweep && s[1].fly.hold.height === 300 &&
      s.slice(0, 2).every(x => x.costs.parts.join() === all.join()) && all.length <= 16 && new Set(all).size === all.length &&
      s[3].costs.parts.join() === HEAVY_PARTS.join(), s.map(x => x.costs && x.costs.parts));
  }
}

// ---- the 300 m hold, flown by the pilot over gently rolling land (and in a breeze)
for (const wind of [0, 6]) {
  const seg = costsScript('prairie')[1], heightAt = (x, z) => 20 + 15 * Math.sin(x / 300) * Math.cos(z / 250);
  const p = new Player(), c = new FollowCamera(), d = new BenchDriver(), pilot = new FlightPilot(seg), dt = 1 / 30;
  p.place(seg.at[0], heightAt(seg.at[0], seg.at[1]), seg.at[1], seg.yaw); c.yaw = seg.yaw; c.snap(p); c._fx = undefined; d.begin(seg);
  let heldAt = -1, lo = 1e9, hi = -1e9, x0 = 0, z0 = 0, yawSpread = 0, yaw0 = 0;
  for (let i = 0; i < 150 / dt; i++) {
    const t = i * dt;
    d.update(t, dt, p, c, t * 1000); pilot.drive(t, dt, d, p, c);
    const s0 = heightAt(p.x, p.z);
    const around = { solid: s0, water: 0, ice: 0, windX: wind, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, flowX: 0, flowZ: 0, shockX: 0, shockZ: 0, heightAt, top: 1400 };
    p.update(dt, d, c.yaw, around, c.pitch); c.update(dt, d.lookDX, d.lookDY, p, 16 / 7, heightAt); d.take(); d.flyPressed = false;
    if (heldAt < 0 && pilot.holding) { heldAt = t; x0 = p.x; z0 = p.z; yaw0 = c.yaw; }
    if (heldAt >= 0) { lo = Math.min(lo, p.altitude); hi = Math.max(hi, p.altitude); yawSpread = Math.max(yawSpread, Math.abs(c.yaw - yaw0)); }
  }
  const drift = Math.hypot(p.x - x0, p.z - z0);
  check(`hold (wind ${wind} m/s): climbs to 300 m and holds there within 30 s; then 280-320 m for ~2 min, the view turned less than 0.05 rad`,
    heldAt > 0 && heldAt < 30 && lo > 280 && hi < 320 && yawSpread < 0.05 && p.flying, { heldAt, lo, hi, yawSpread, flying: p.flying });
  check(`hold (wind ${wind} m/s): drifts little while held (${Math.round(drift)} m in ~2 min)`, drift < (wind ? 300 : 60), { drift });
}

// ---- a whole Costs run on made-up timings
const names = ['sim: wind', 'sim: water depth', 'pass: clouds', 'pass: picture', 'pass: to screen', 'load units', 'pass: cloud history'];
const RES = [1.0, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5], CANVAS_MP = 3.0;
const COST = { terrain: { slot: 3, ms: 2.0 }, rest: { slot: 1, ms: -0.5 }, sky: { slot: 3, ms: 0.25 } };   // work at full clock each adds when on
const unitRef = 0.09;
function run(parts, opts = {}) {
  const on = Object.fromEntries(parts.map(p => [p, true]));
  let res = 6, infoCalls = 0, n = 0;
  const hooks = {
    timerNames: names, clockSlot: 1, unitSlot: 5, pictureSlot: 3,
    setUnits: u => { hooks.units = u; }, units: 0, fixQuality() {}, freezeQuality() {},
    levels: () => [0, 1], setPart() {}, teleport() {}, mark() {},
    ref: () => 0.5, ready: () => true, resLevels: RES.length,
    setCostPart: (name, v) => { on[name] = v; },
    pictureInfo: () => 'scene 1122x554, canvas 1122x554, CSS 748x370, 1 to 1',
    setRes: l => { res = l >= 0 ? l : 6; },
    cloudProbe: opts.cloudProbe ? () => opts.cloudProbe(n) : undefined,
    info: () => { infoCalls++; return { title: 'COSTS', build: 'test', target: 33.4, refresh: 16.7, ref: 0.5, unitRef, cap: 11, lines: [], counts: 'c', census: 'none' }; },
  };
  const script = [{ name: 'ground', dur: 1, at: [0, 0], costs: { parts, leg: 'on the ground', sweep: true } }];
  const b = new Benchmark(script, hooks);
  const player = { x: 0, z: 0 }, camera = { yaw: 0, pitch: 0.2, sens: 0.004 }, events = { near: () => [] };
  b.start(); const afterStart = infoCalls;
  const lag = [];                                  // GPU results come back two frames late
  const ms = new Float32Array(names.length), ran = new Uint8Array(names.length).fill(1);
  let t = 0;
  while (b.running && n < 20000) {
    b.frame(1 / 30, t, player, camera); if (!b.running) break;
    // the GPU this frame: its clock wanders between 55 % and 100 % over ~20 s, the scene's own cost creeps up
    let clock = opts.clock ? opts.clock(n) : 0.775 + 0.225 * Math.sin(n / 95) + (opts.jitter ? 0.05 * Math.sin(n * 1.7) : 0);
    if (opts.pauseAt !== undefined && n === opts.pauseAt) b.interrupted('paused');
    if (opts.pauseAt !== undefined && n >= opts.pauseAt) clock *= 0.6;          // (the phone clocked down during the pause)
    const mp = RES[res] * RES[res] * CANVAS_MP;
    const work = new Float32Array(names.length);
    work[0] = 0.25; work[1] = 0.75 + n * 2e-5; work[2] = 1.3; work[3] = 3 + 8 * mp + n * 1e-4; work[4] = 0.67; work[6] = 0.28;
    for (const p of parts) if (on[p] && COST[p]) work[COST[p].slot] += COST[p].ms;
    work[5] = hooks.units * unitRef;
    const i = b.record(33.3, 1, mp, events, t, 0, null);
    lag.push([i, Float32Array.from(work, w => w / clock)]);
    if (lag.length > 2) { const [j, m] = lag.shift(); ms.set(m); let sum = 0; for (const v of m) sum += v; b.gpuTimes(j, ms, sum, ran); }
    n++; t += 33.3;
  }
  b.lastOn = on; b.lastRes = res;
  return { b, frames: n, infoPerFrame: (infoCalls - afterStart) / Math.max(1, n) };
}
{
  const { b, frames, infoPerFrame } = run(['terrain', 'sky', 'rest', 'clouds']);
  const tab = b.costTable(0), row = p => tab.rows.find(r => r.part === p);
  check('costs run: it ends, within the planned time', !b.running && frames > 0 && frames < 30 * 60, { frames });
  check('costs run: info() is not called per frame (read once at the start)', infoPerFrame === 0, { infoPerFrame });
  check('costs run: the land (2.0 ms in the picture) reads 2.0', near(row('terrain').ms, 2.0, 0.02), row('terrain'));
  check('costs run: ... and most of it in the picture pass', row('terrain').where === 'picture' && near(row('terrain').msWhere, 2.0, 0.02), row('terrain'));
  check('costs run: the sky (0.25 ms) reads 0.25', near(row('sky').ms, 0.25, 0.02), row('sky'));
  check('costs run: resting tiles that save 0.5 ms read -0.5, in the simulation', near(row('rest').ms, -0.5, 0.02) && row('rest').where === 'sim', row('rest'));
  check('costs run: a part with no switch behind it reads 0', near(row('clouds').ms, 0, 0.02), row('clouds'));
  check('costs run: the parts are left switched on, the probe off and the picture size given back', b.lastOn && Object.values(b.lastOn).every(v => v) && b.h.units === 0 && b.lastRes === 6, { on: b.lastOn, units: b.h.units, res: b.lastRes });
  const sw = b.sweepTable(0);
  check('costs run: the sweep holds every step of sharpness', sw.length === RES.length && sw.every((r, k) => near(r.mp, RES[k] * RES[k] * CANVAS_MP, 1e-6)), sw);
  const f = fitLine(sw.map(r => r.mp), sw.map(r => r.picture));
  // (3 ms fixed, plus the land's 2.0 and the sky's 0.25 that stay on through the sweep, plus the scene's creep)
  check('costs run: the sweep finds picture = 5.25 ms + 8 ms per MP (scene creep aside)', f && near(f.a, 5.25, 0.2) && near(f.b, 8, 0.15), f);
  const rep = b.report();
  check('Costs includes the actual scene and surface size before the sweep', rep.includes('scene 1122x554, canvas 1122x554, CSS 748x370, 1 to 1'));
  check('costs run: the report lists every part and the sweep, and ends with no errors', ['terrain', 'sky', 'rest', 'clouds'].every(p => rep.includes(`  ${p}: `)) && rep.includes('-- sharpness, on the ground') && rep.includes('picture pass = ') && rep.includes('errors: none'), rep);
  console.log(rep.split('\n').filter(l => l.startsWith('  ') || l.startsWith('--')).join('\n'));
  // the leg stage by stage, over its frames with everything on (the picture: 3 + 8 x 0.75 MP + the land's 2.0 + the
  // sky's 0.25 = 11.25, and the scene's creep; the water's stage with the resting tiles' saving: 0.25)
  const st = b.stageTable(0), stage = nm => st.find(r => r.name === nm);
  check('costs run: stage by stage, the picture pass with everything on reads 11.25 (creep aside)', stage('pass: picture') && near(stage('pass: picture').ms, 11.25, 0.25), stage('pass: picture'));
  check('costs run: ... the wind 0.25 a frame and a run, in every frame; the clouds 1.3; the probe is not listed', near(stage('sim: wind').ms, 0.25, 0.01) && near(stage('sim: wind').run, 0.25, 0.01) && stage('sim: wind').share === 1 && stage('sim: wind').sim && near(stage('pass: clouds').ms, 1.3, 0.03) && !stage('load units'), st);
  check('costs run: ... and the report prints it', rep.includes('-- stage by stage, on the ground, everything on') && rep.includes('sim: wind 0.25 | 0.25 in 100%'), rep.split('\n').filter(l => l.includes('stage')));
}
{
  // a part past the sixteen the tags have room for is said, not dropped without a word
  const many = Array.from({ length: 17 }, (_, k) => 'part' + k);
  const { b } = run(many);
  check('costs run: a seventeenth part is named in the errors', b.errors.some(e => e.includes('part16') && e.includes('left out')), b.errors);
}
{
  const { b } = run(['terrain'], { jitter: true });
  const r = b.costTable(0).rows[0];
  check('costs run: with frame-to-frame clock jitter the land still reads 2.0 ± 0.1', near(r.ms, 2.0, 0.1), r);
}
{
  // a GPU that never gets above 80 % of its clock: the scale stays linear (ms at the fastest clock seen, 0.8 here)
  const { b } = run(['terrain', 'sky'], { clock: n => 0.6 + 0.2 * Math.sin(n / 70) });
  const t = b.costTable(0), r = t.rows[0], sk = t.rows[1];
  check('costs run: a GPU held at 40-80 % clock reads at its fastest (0.8): the land 2.5, the sky 0.31, no cap bending it', near(r.ms, 2.0 / 0.8, 0.03) && near(sk.ms, 0.25 / 0.8, 0.02), { land: r.ms, sky: sk.ms });
}
{
  // paused in the middle of the land's blocks; the clock is 40 % lower afterwards
  const pauseAt = Math.round(1.5 * 30) + BLOCK * 3 + 12;
  const { b } = run(['terrain', 'sky'], { pauseAt, clock: () => 1 });
  const t = b.costTable(0), r = t.rows[0];
  const rep = b.report();
  check('costs run: a pause during a part measures it again, and the step in the clock does not bend it', near(r.ms, 2.0, 0.02) && rep.includes("note: paused during 'terrain'"), { r, notes: b.costNotes });
}
// ---- the clouds' history check (cloudCheck): two reads of it, CLOUD_GAP frames apart, while a leg settles
{
  // 100 pixels: 40 clear sky, 60 cloud; of the cloud 45 hold 16 frames, 15 only 2; 6 change by half, the rest not
  const probe = (k) => {
    const lum = new Float32Array(100), see = new Float32Array(100), held = new Float32Array(100);
    for (let i = 0; i < 100; i++) { see[i] = i < 40 ? 1 : 0.3; held[i] = i < 85 ? 16 : 2; lum[i] = i < 40 ? 0.5 : (i >= 94 && k ? 1.5 : 1.0); }
    return { w: 10, h: 10, lum, see, held };
  };
  const r = cloudCheck(probe(0), probe(1));
  check('cloudCheck: cloud over 60% of the view, 75% of it holding 12+ frames', r && near(r.cloud, 0.6, 1e-6) && near(r.held, 0.75, 1e-6), r);
  check('cloudCheck: 6 pixels of 60 changing by half: specks 10%, change 0.05 / 1.05 of the mean', r && near(r.specks, 0.1, 1e-6) && near(r.change, (6 * 0.5 / 60) / (1 + 6 * 0.5 / 60), 1e-6), r);
  check('cloudCheck: nothing when a read failed or the size changed', cloudCheck(null, probe(1)) === null && cloudCheck(probe(0), { ...probe(1), w: 9 }) === null);
  // in a whole run: read twice in the first leg's settle, CLOUD_GAP frames apart, and reported under the leg
  const asked = [];
  const { b } = run(['terrain'], { cloudProbe: n => { asked.push(n); return Promise.resolve(probe(asked.length - 1)); } });
  await new Promise(r => setTimeout(r, 0));
  const rep = b.report();
  check(`costs run: the clouds' history read twice, ${CLOUD_GAP} frames apart, once in the leg`, asked.length === 2 && asked[1] - asked[0] === CLOUD_GAP, asked);
  check("costs run: the report gives it under the leg", rep.includes("  clouds' history, held still: cloud over 60% of the view; 75% of it holds 12+ frames; it changes 4.8% in 8 frames; specks 10.0%"), rep.split('\n').filter(l => l.includes('clouds')));
  const { b: b2 } = run(['terrain']);
  check('costs run: without the hook, no line and no error', !b2.report().includes("clouds' history") && b2.report().includes('errors: none'));
}
{
  const s = costsScript('prairie', { settle: 15 });
  check('costsScript: with settle, the governor first works 15 s at the ground spot (no casts), then the three legs', s.length === 5 && s[0].dur === 15 && !s[0].costs && !s[0].casts && s[1].costs && s[2].fly && s[4].costs, s.map(x => x.name));
}
// ---- the timer's quantum (smallestStep) and the per-frame clock from the governor's mean (gov-knobs)
{
  // readings of a 0.16 ms stage between timestamps rounded down to q (stored as the report stores them: Float32Array)
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const readings = (q, n = 600) => Float32Array.from({ length: n }, () => { const d = 0.16 * (1 + 0.05 * (rnd() - 0.5)); if (!q) return d; const b = rnd() * 50 * q; return Math.floor((b + d) / q) * q - Math.floor(b / q) * q; });
  const a = smallestStep(readings(0.1)), b = smallestStep(readings(0.065536)), c = smallestStep(readings(0)), d = smallestStep([]);
  const e = smallestStep([0.2, 0, 0.2, 0.30000001, 0.1]);
  check('smallestStep: 0.1 ms timestamps read a 0.1 ms step', near(a.step, 0.1, 1e-5) && a.distinct <= 3 && a.n === 600, a);
  check('smallestStep: 65.5 us timestamps read a 65.536 us step', near(b.step, 0.065536, 1e-5) && b.distinct <= 3, b);
  check('smallestStep: an exact timer reads a step under 0.1 us, with hundreds of different readings', c.step > 0 && c.step < 1e-4 && c.distinct > 300, c);
  check('smallestStep: no readings: step 0; zeros left out, float noise is not a step', d.step === 0 && d.n === 0 && near(e.step, 0.1, 1e-6) && e.n === 4 && e.distinct === 3, { d, e });
  // the per-frame clock behind 'work at full clock': one reading of a stage two timer steps long jumps 0.4 / 0.6 ms
  // around its true 0.5; read alone each frame (capped at 1) that is 8 % low; from the governor's mean it is true
  const mk = gov => {
    const hooks = { timerNames: names, clockSlot: 1, unitSlot: 5, levels: () => [0, 1], ref: () => 0.5, setUnits() {}, teleport() {}, mark() {}, governor: gov,
      info: () => ({ target: 33.4, refresh: 16.7, unitRef, ref: 0.5, cap: 11, lines: [], counts: '' }) };
    const bm = new Benchmark([{ name: 'still', dur: 1e6 }], hooks); bm.start();
    const ms = new Float32Array(names.length), ran = new Uint8Array(names.length).fill(1), events = { near: () => [] };
    for (let q = 0; q < 400; q++) { bm.frame(1 / 30, q * 33, { x: 0, z: 0 }, { yaw: 0, pitch: 0.2, sens: 0.004 }); const i = bm.record(33.3, 1, 0.75, events, q * 33, 0, null); ms.fill(0); ms[1] = q % 2 ? 0.4 : 0.6; ms[3] = 5; bm.gpuTimes(i, ms, 5 + ms[1], ran); }
    return { k: bm.slotWork[3] / bm.slotSum[3], rep: bm.report() };
  };
  const alone = mk(null), mean = mk({ lastRef: 0.5 });
  check('bench clock: from the governor\'s 16-reading mean, not this frame\'s one reading', near(mean.k, 1, 1e-6) && alone.k < 0.95, { alone: alone.k, mean: mean.k });
  check('bench report: the reference stage\'s smallest step is printed (200 us here)', /reference stage's raw readings: \d+, 2 different; smallest step between two of them 200\.00 us/.test(mean.rep), mean.rep.split('\n').find(l => l.includes('raw readings')));
}

// ---- garbage on the bench path (frame, record, gpuTimes), when gc is exposed
if (globalThis.gc) {
  const hooks = { timerNames: names, clockSlot: 1, unitSlot: 5, levels: (a => () => a)([0, 1]), ref: () => 0.5, setUnits() {}, teleport() {}, mark() {},
    info: () => ({ target: 33.4, refresh: 16.7, unitRef, lines: [], counts: '' }) };
  const b = new Benchmark([{ name: 'still', dur: 1e6 }], hooks);
  const player = { x: 0, z: 0 }, camera = { yaw: 0, pitch: 0.2, sens: 0.004 }, events = { near: () => [] };
  const ms = new Float32Array(names.length).fill(0.5), ran = new Uint8Array(names.length).fill(1), split = new Float32Array(8);
  b.start();
  const step = k => { for (let q = 0; q < k; q++) { b.frame(1 / 30, q * 33, player, camera); const i = b.record(33.3, 1, 0.75, events, q * 33, 0, split); b.gpuTimes(i, ms, 3.5, ran); } };
  step(20000); gc(); const h0 = process.memoryUsage().heapUsed; step(300); const h1 = process.memoryUsage().heapUsed;
  const per = (h1 - h0) / 300;
  check(`bench path garbage: ${per.toFixed(0)} bytes per frame (under 64)`, per < 64, { per });
} else console.log('SKIP bench path garbage (run with node --expose-gc to measure it)');

console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
