// Start-up and the frame loop.
import { Shell } from './ui/shell.js';
import { TouchControls } from './ui/touch.js';
import { Pacer } from './core/pacer.js';
import { Ring, EventLog } from './core/stats.js';
import { Governor } from './core/governor.js';
import { loadMap } from './world/map.js';
import { Player } from './game/player.js';
import { FollowCamera } from './game/camera.js';
import { Powers } from './game/powers.js';
import { initGPU, Problem } from './gpu/device.js';
import { Engine, RES_STEPS } from './gpu/engine.js';
import { SCHEDULES } from './gpu/sim.js';
import { Benchmark } from './core/bench.js';
import { Sound } from './audio/sound.js';
import { testScript, quickScript, checkScript } from './game/benchscript.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('view');
const shell = new Shell();
const touch = new TouchControls(document.getElementById('touch'));
const pacer = new Pacer();
const events = new EventLog();
const player = new Player();
const camera = new FollowCamera();

const AVAILABLE = new Set(['test']);   // the 'lab' place is for tests: open it with ?place=lab
let gpu = null, engine = null, map = null, governor = null;
let playing = false, paused = false, lastHint = '', lastStep = 0;
let bench = null;
const gpuErrors = [];
const calibration = { ref: 0, unit: 0 };     // the reference stage and one load unit, timed with the GPU at full clock
const benchIdx = new Int32Array(64).fill(-1);
const benchLevels = [0, 0];
const seenForms = new Set();
const frameStart = new Float64Array(64);
const stat = { interval: new Ring(120), js: new Ring(120), total: new Ring(120), busy: new Ring(120), lastTotal: 20, late: 0, frames: 0 };
const around = { solid: 0, water: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0 };
const brushes = new Float32Array(8 * 12);
const world = { time: 0, dt: 1 / 30, brushes, cam: camera, player, footX: 0, footZ: 0, footDown: 0, wade: 0, wind: [3, 1], gust: 0.3, rain: 0, sunDir: null, sea: { tide: 0, swell: 0.0, period: 9, dir: 0.4 },
  sky: { cloudiness: 0.55, humidity: 0.72, rainCall: 0, rainRadius: 90, rainX: 0, rainZ: 0 } };
const powers = new Powers(brushes);
const sound = new Sound();
const heard = { wind: 0, fire: 0, water: 0, slide: 0, storm: 0, rain: 0, boil: 0, held: [0, 0, 0, 0], forms: ['', '', '', ''] };
const setCharge = (i, v) => touch.setCharge(i, v);
const scene = {
  camera, player, dt: 1 / 30, world,
  sky: { sunDir: norm([0.55, 0.42, 0.42]), sunColor: [1.0, 0.93, 0.80, 1.55], skyTop: [0.20, 0.38, 0.72], skyHorizon: [0.62, 0.72, 0.82], fog: [0.62, 0.72, 0.84, 0.00011] },
};
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }

function problem(e) {
  playing = false; pacer.stop();
  if (e instanceof Problem) window.showProblem(e.title, e.message, e.detail);
  else window.showProblem('Something went wrong', 'The game hit an error it could not recover from. Please copy the text below and send it to Claude.',
    String(e && e.stack || e) + '\nbuild ' + (window.BUILD ? window.BUILD.build + ' ' + window.BUILD.sha : '?'));
}

const heightAt = (x, z) => map.solidAt(x, z);

async function play(placeId) {
  try {
    bench = null; touch.setEnabled(true);
    shell.hideStart();
    shell.loading('Loading', 0.02, 'Starting the graphics');
    await shell.enterPlay();
    if (!gpu) {
      gpu = await initGPU(canvas, { present: params.get('present'), onError: (kind, text) => {
        events.mark('gpu ' + kind);
        if (bench) bench.errors.push('graphics ' + kind + ': ' + text.slice(0, 200));
        // The first error is the cause; what follows is usually only its echo. Keep the first on top.
        if (!gpuErrors.includes(text)) gpuErrors.push(text);
        const where = `\nbuild ${window.BUILD ? window.BUILD.build + ' ' + window.BUILD.sha : '?'}; picture ${engine ? engine.renderW + 'x' + engine.renderH + ' in ' + engine.cw + 'x' + engine.ch : '?'}; quality ${governor ? governor.describe() : '?'}`;
        problem(new Problem(kind === 'lost' ? 'The graphics stopped' : 'A graphics error', kind === 'lost'
          ? 'The phone took the graphics chip away from the page. Reload to carry on.' : 'The graphics chip reported an error. Please send the text below to Claude.',
          gpuErrors.map((t, i) => (i ? 'then: ' : 'first: ') + t.trim()).join('\n\n') + where));
      } });
    }
    await pacer.calibrate();
    shell.loading('Loading', 0.08, 'Building the land');
    map = await loadMap(placeId, f => shell.loading('Loading', 0.08 + f * 0.4, 'Building the land'));
    if (engine) engine.destroy();
    engine = new Engine(gpu);
    engine.noTimer = params.has('notimer');
    if (params.has('res')) engine.setResolution(+params.get('res'));
    // (for development: ?schedx=wind:1:0,ground state:2:1 changes when a stage takes its turn in the coarser schedules)
    if (params.has('schedx')) for (const part of params.get('schedx').split(',')) { const [name, period, phase] = part.split(':'); for (const s of SCHEDULES.slice(1)) s[name] = [+period, +phase]; }
    await engine.load(map, (f, text) => shell.loading('Loading', 0.5 + f * 0.5, text));
    engine.onGpuDone = (no, ms) => {
      const total = performance.now() - frameStart[no & 63];
      stat.lastTotal = total; stat.total.push(total);
      if (bench && bench.running) bench.gpuDone(benchIdx[no & 63], total);
    };
    governor = new Governor({ cap: params.has('cap') ? +params.get('cap') : undefined, onChange: (k, from, to, why, info) => {
      events.mark(`quality: ${k.name} ${from}>${to} (${why})`);
      if (bench && bench.running && why !== 'kept') bench.note(`${k.name} ${from} > ${to}: ${why}` + (info && info.gain !== undefined ? ` (${info.gain.toFixed(2)} ms of work)` : '') +
        `  [work ${governor.work.toFixed(1)} of ceiling ${governor.cap.toFixed(1)}, clock ${Math.round(governor.clock * 100)}%, GPU busy ${Math.round(governor.util * 100)}%]`);
    } });
    governor.addKnob({ name: 'resolution', kind: 'pixels', levels: RES_STEPS.length, level: engine.resLevel,
      loss: [1, 1.5, 2.5, 4, 6, 9], gain: 0.5, apply: l => engine.setResolution(l) });
    governor.addKnob({ name: 'particles', kind: 'work', levels: 3, level: 0, loss: [3, 6], gain: 0.3,
      apply: l => { engine.sim.particleCount = engine.sim.maxParticles >> l; } });
    // The simulation starts "in turns of 2": the eye cannot tell, and it is the last thing spare capacity is spent on.
    governor.addKnob({ name: 'simulation', kind: 'work', levels: 3, level: 1, loss: [0.6, 10], gain: 1.5, apply: l => engine.sim.setSchedule(l) });
    if (params.has('sched')) governor.force('simulation', +params.get('sched'));
    if (params.has('nogov')) governor.enabled = false;

    const m = map.meta;
    player.place(m.start[0], map.solidAt(m.start[0], m.start[1]), m.start[1], m.startYaw || 0);
    camera.snap(player);
    // Draw a few frames behind the loading screen, so that anything the graphics driver still wants to prepare
    // on first use happens now and not as a hitch in play.
    shell.loading('Loading', 0.99, 'Warming up');
    world.sunDir = scene.sky.sunDir; world.time = 0; powers.reset();
    camera.update(1 / 30, 0, 0, player, canvas.clientWidth / Math.max(1, canvas.clientHeight), heightAt);
    // The same frames carry a burst of pure load, which makes the phone clock its GPU right up: how long the
    // reference stage takes now is its time at full clock, the yardstick the governor reads the clock from later.
    const burst = engine.timer ? (gpu.software ? 2 : 160) : 0, calFrames = burst > 2 ? 28 : 5;
    const cal = { ref: [], unit: [] };
    if (engine.timer) engine.timer.onResult = (no, ms) => { if (ms[engine.clockSlot] > 0) cal.ref.push(ms[engine.clockSlot]); if (burst && ms[engine._tUnit] > 0) cal.unit.push(ms[engine._tUnit] / burst); };
    engine.loadUnits = burst;
    for (let i = 0; i < calFrames; i++) { engine.frame(scene); await gpu.device.queue.onSubmittedWorkDone(); }
    engine.loadUnits = 0;
    await new Promise(r => setTimeout(r, 80));
    const mid = a => { const b = a.slice(-12).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
    calibration.ref = mid(cal.ref); calibration.unit = mid(cal.unit);
    governor.setReference(calibration.ref);
    if (engine.timer) engine.timer.onResult = (no, ms, busy) => {
      stat.busy.push(busy); governor.workSample(busy, ms[engine.clockSlot]);
      if (bench && bench.running) bench.gpuTimes(benchIdx[no & 63], ms, busy);
    };
    shell.loaded(); shell.inGame(true); touch.layout();
    playing = true; paused = false; stat.frames = 0; stat.late = 0; sound.pause(false);
    pacer.start(frame);
  } catch (e) { problem(e); }
}

let clock = () => performance.now();        // tests may replace the clock to run the benchmark's script in fast motion
function frame(t, interval) {
  if (!playing || paused) return;
  // In the software test browser a frame takes far longer than a thirtieth of a second: wait for the last one.
  if (gpu.readback && gpu.readback.busy) return;
  const t0 = clock(), real0 = performance.now();
  const dt = Math.min(0.1, Math.max(0.001, interval / 1000));
  stat.frames++;
  frameStart[(engine.frameNo + 1) & 63] = t;

  // What is under and around the player, as the simulation had it a frame or two ago.
  // the thumbs, or the benchmark standing in for them
  let input = touch;
  if (bench) {
    if (bench.running) input = bench.frame(dt, t0, player, camera) || touch;
    if (!bench.running) { finishBenchmark(); return; }
  }
  const sim = engine.sim, pr = sim.probe;
  if (sim.coverFresh) { sim.coverFresh = false; map.setLive(sim.cover, sim.coverN); }
  if (sim.probeReady) {
    around.solid = pr[0]; around.water = pr[1]; around.windX = pr[4]; around.windZ = pr[5]; around.gravity = pr[6];
    around.pullX = pr[8]; around.pullY = pr[9]; around.pullZ = pr[10];
  } else { around.solid = map.solidAt(player.x, player.z); around.water = 0; }
  player.update(dt, input, camera.yaw, around);
  camera.update(dt, input.lookDX, input.lookDY, player, canvas.clientWidth / Math.max(1, canvas.clientHeight), heightAt);
  const hint = powers.update(dt, input, player, camera.aim, setCharge);
  if (hint !== lastHint) { lastHint = hint; shell.hint(hint); if (hint && !seenForms.has(hint)) { seenForms.add(hint); events.mark('first use: ' + hint); } }
  world.sky.rainCall = powers.sky.rain; world.sky.rainX = powers.sky.rainX; world.sky.rainZ = powers.sky.rainZ;
  // feet: a print each time one comes down, and a stir when wading
  const stepNo = Math.floor(player.stride / 0.72);
  const side = (stepNo & 1) ? 0.11 : -0.11, cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
  world.footX = player.x + cy * side; world.footZ = player.z + sy * side;
  world.footDown = (stepNo !== lastStep && player.onGround) ? 1 : (player.landed > 0 ? 1 : 0); lastStep = stepNo;
  world.wade = player.inWater > 0.05 ? Math.min(1, player.speed / 3) : 0;
  // what is heard: the surroundings as the simulation reports them
  if (sim.probeReady) {
    heard.wind = Math.hypot(pr[4], pr[5]); heard.fire = pr[48]; heard.water = pr[49]; heard.slide = pr[50]; heard.storm = pr[51]; heard.rain = pr[52]; heard.boil = pr[53];
    for (let i = 0; i < 4; i++) { const hd = powers.held[i]; heard.held[i] = hd.on && input.power[i].heldMs > 240 ? Math.max(0.05, hd.charge) : 0; heard.forms[i] = hd.form; if (input.power[i].released && input.power[i].heldMs <= 240) sound.tap(i); }
    sound.update(heard);
    if (world.footDown) sound.footstep(pr[1] > 0.04 ? 'water' : pr[13] > 0.03 ? 'snow' : pr[14] > 0.01 ? 'leaves' : pr[12] > 0.05 ? 'sand' : pr[7] > 0.5 ? 'wet' : 'ground', player.landed > 0 ? 1 : Math.min(1, player.speed / 6));
  }
  input.take(t0);
  sim.probePoints[0] = player.x; sim.probePoints[1] = player.z; sim.probePoints[2] = camera.aim.x; sim.probePoints[3] = camera.aim.z;

  scene.dt = 1 / 30; world.dt = 1 / 30; world.time += world.dt; world.sunDir = scene.sky.sunDir;
  engine.frame(scene);

  const js = performance.now() - real0;
  stat.interval.push(interval); stat.js.push(js);
  if (interval > pacer.target + pacer.refresh * 0.5 && stat.frames > 10) stat.late++;
  governor.update(interval, js, Math.max(stat.lastTotal, js), pacer.refresh);
  if (bench && bench.running) {
    benchIdx[engine.frameNo & 63] = bench.record(interval, js, engine.megapixels(), events, t0, engine.sim.seeThrough);
    if ((stat.frames % 30) === 0) { const e = bench.elapsed, d = bench.duration, mm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; shell.hint(`measuring ${mm(e)} of about ${mm(d)}`); }
  }
  if (shell.meterOn && (stat.frames % 15) === 0) {
    const c = engine.counts;
    shell.meter(`${(1000 / stat.interval.mean(30)).toFixed(1)} fps  late ${stat.late}\n` +
      `page ${stat.js.mean(30).toFixed(1)} ms  gpu done ${stat.total.mean(30).toFixed(1)} ms  at work ${stat.busy.mean(30).toFixed(1)} ms\n` +
      `clock ${Math.round(governor.clock * 100)}%  work ${governor.work.toFixed(1)} of ${governor.cap.toFixed(1)} ms\n` +
      `${engine.renderW}x${engine.renderH} (${engine.megapixels().toFixed(2)} MP)\n` +
      `passes ${c.passes}+${c.stages} draws ${c.draws} tris ${(c.tris / 1000).toFixed(0)}k  quality ${governor.describe()}`);
  }
}

shell.onChoose = id => { sound.start(); play(id); };
// ---- the benchmark
// kind: 'full' (ten minutes), 'check' (two minutes, no ladder), 'quick' (seconds, for trying the benchmark itself)
async function startBenchmark(kind) {
  if (kind === true) kind = 'quick'; else if (!kind) kind = 'full';
  const quick = kind === 'quick';
  await play(quick && params.get('place') ? params.get('place') : 'test');
  if (!playing) return;
  touch.setEnabled(false);
  const names = engine.sim.stages.map(s => s.name).filter(n => n !== 'probe');
  const drawParts = ['terrain', 'figure', 'sky', 'particles', 'clouds'];
  const script = quick ? quickScript(+(params.get('benchsecs') || 12)) : kind === 'check' ? checkScript() : testScript(+(params.get('benchsecs') || 600));
  bench = new Benchmark(script, {
    governor,
    parts: [...names.map(n => 'sim: ' + n), ...drawParts.map(n => 'draw: ' + n)].slice(0, +(params.get('benchparts') || 99)),
    timerNames: engine.timer ? engine.timer.names : [],
    clockSlot: engine.timer ? engine.clockSlot : -1, unitSlot: engine.timer ? engine._tUnit : -1,
    setUnits: n => { engine.loadUnits = n; },
    // for the ladder and the parts table: the governor stands aside and quality is put at its starting levels
    fixQuality: on => {
      if (on) { governor.enabled = false; governor.force('resolution', 2); governor.force('particles', 0); governor.force('simulation', 1); }
      else { governor.settle(); governor.enabled = !params.has('nogov'); }
    },
    levels: () => { benchLevels[0] = governor.knob('particles').level; benchLevels[1] = governor.knob('simulation').level; return benchLevels; },
    setPart: (name, on) => {
      if (name.startsWith('sim: ')) { const n = name.slice(5); if (on) engine.sim.off.delete(n); else engine.sim.off.add(n); }
      else engine.parts[name.slice(6)] = on;
    },
    teleport: (x, z, yaw) => { player.place(x, map.solidAt(x, z), z, yaw); camera.yaw = yaw; camera.snap(player); camera._fx = undefined; engine.sim.probeReady = false; },
    mark: label => events.mark(label),
    info: () => ({
      title: kind === 'check' ? 'QUICK CHECK' : 'BENCH', build: (window.BUILD ? window.BUILD.build + ' (' + window.BUILD.sha + ')' : '?'), target: pacer.target, refresh: pacer.refresh,
      ref: calibration.ref, unitRef: calibration.unit, cap: governor.cap,
      lines: [
        'ua: ' + navigator.userAgent,
        `gpu: ${gpu.describe()}; WebGPU; picture format ${engine.hdrFormat}; canvas ${engine.cw}x${engine.ch}; page ${innerWidth}x${innerHeight} css, dpr ${devicePixelRatio}`,
        `refresh ${(1000 / pacer.refresh).toFixed(1)} Hz, a frame every ${pacer.target.toFixed(1)} ms; map ${map.meta.id} ${map.n}x${map.n} cells of ${map.cell} m; particles up to ${engine.sim.maxParticles}`,
      ],
      counts: `drawing passes ${engine.counts.passes}, simulation stages this frame ${engine.counts.stages}, draw calls ${engine.counts.draws}, triangles ${(engine.counts.tris / 1000).toFixed(0)}k, ground pieces ${engine.counts.instances}`,
    }),
  });
  if (quick) for (const seg of script) if (seg.relative) seg.go = [[player.x + 40, player.z - 30, 'run']];
  bench.start();
}
function finishBenchmark() {
  const text = bench.report();
  bench = null; playing = false; pacer.stop(); touch.setEnabled(true); shell.hint(''); sound.pause(true);
  shell.leavePlay();
  shell.report('Benchmark finished', text);
  window.__benchReport = text;
}
shell.onBenchmark = kind => { sound.start(); startBenchmark(kind); };
shell.onMenu = act => {
  if (act === 'pause') { paused = true; touch.releaseAll(); sound.pause(true); }
  else if (act === 'sound') { sound.setEnabled(!sound.enabled); shell.setSoundLabel(sound.enabled); }
  else if (act === 'resume') { paused = false; pacer.lastFrame = 0; sound.pause(false); }
  else if (act === 'reset') { engine.sim.reset(); powers.reset(); paused = false; pacer.lastFrame = 0; shell.toast('The world is as it was.'); }
  else if (act === 'quit') { playing = false; pacer.stop(); sound.pause(true); shell.leavePlay(); shell.showStart(AVAILABLE); }
};
document.addEventListener('visibilitychange', () => {
  sound.pause(document.hidden || paused || !playing);
  if (document.hidden) { events.mark('page hidden'); if (bench && bench.running) bench.errors.push('the page was hidden during the run: timings after that are not to be trusted'); } else { pacer.lastFrame = 0; shell.rewake(); events.mark('page shown'); }
});

// For automated checks during development.
window.__game = { startBenchmark: q => startBenchmark(q), setClock(fn) { clock = fn; }, get bench() { return bench; }, powers, sound, heard, get engine() { return engine; }, pause(on) { paused = on; if (!on) pacer.lastFrame = 0; }, get map() { return map; }, world, brushes, get gpu() { return gpu; }, player, camera, touch, stat, events, pacer, get governor() { return governor; }, scene };

shell.showStart(AVAILABLE);
if (params.has('bench')) startBenchmark(params.get('bench') || 'full');
else if (params.has('place')) play(params.get('place'));
