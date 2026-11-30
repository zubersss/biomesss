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
let playing = false, paused = false, lastHint = '';
const frameStart = new Float64Array(64);
const stat = { interval: new Ring(120), js: new Ring(120), total: new Ring(120), lastTotal: 20, late: 0, frames: 0 };
const around = { solid: 0, water: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0 };
const brushes = new Float32Array(8 * 12);
const world = { time: 0, dt: 1 / 30, brushes, wind: [3, 1], gust: 0.3, rain: 0, sunDir: null, sea: { tide: 0, swell: 0.0, period: 9, dir: 0.4 } };
const powers = new Powers(brushes);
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
    shell.hideStart();
    shell.loading('Loading', 0.02, 'Starting the graphics');
    await shell.enterPlay();
    if (!gpu) {
      gpu = await initGPU(canvas, { present: params.get('present'), onError: (kind, text) => {
        events.mark('gpu ' + kind);
        problem(new Problem(kind === 'lost' ? 'The graphics stopped' : 'A graphics error', kind === 'lost'
          ? 'The phone took the graphics chip away from the page. Reload to carry on.' : 'The graphics chip reported an error. Please send the text below to Claude.', text));
      } });
    }
    await pacer.calibrate();
    shell.loading('Loading', 0.08, 'Building the land');
    map = await loadMap(placeId, f => shell.loading('Loading', 0.08 + f * 0.4, 'Building the land'));
    if (engine) engine.destroy();
    engine = new Engine(gpu);
    if (params.has('res')) engine.setResolution(+params.get('res'));
    await engine.load(map, (f, text) => shell.loading('Loading', 0.5 + f * 0.5, text));
    engine.onGpuDone = (no, ms) => {
      const total = performance.now() - frameStart[no & 63];
      stat.lastTotal = total; stat.total.push(total);
    };
    governor = new Governor({ onChange: (k, from, to, why) => events.mark(`governor: ${k.name} ${from}>${to} (${why})`) });
    governor.addKnob({ name: 'resolution', kind: 'pixels', levels: RES_STEPS.length, level: engine.resLevel,
      loss: [1, 1.5, 2.5, 4, 6, 9], apply: l => engine.setResolution(l) });
    if (params.has('nogov')) governor.enabled = false;

    const m = map.meta;
    player.place(m.start[0], map.solidAt(m.start[0], m.start[1]), m.start[1], m.startYaw || 0);
    camera.snap(player);
    shell.loaded(); shell.inGame(true); touch.layout();
    playing = true; paused = false; stat.frames = 0; stat.late = 0;
    pacer.start(frame);
  } catch (e) { problem(e); }
}

function frame(t, interval) {
  if (!playing || paused) return;
  const t0 = performance.now();
  const dt = Math.min(0.1, Math.max(0.001, interval / 1000));
  stat.frames++;
  frameStart[(engine.frameNo + 1) & 63] = t;

  // What is under and around the player, as the simulation had it a frame or two ago.
  const sim = engine.sim, pr = sim.probe;
  if (sim.probeReady) {
    around.solid = pr[0]; around.water = pr[1]; around.windX = pr[4]; around.windZ = pr[5]; around.gravity = pr[6];
    around.pullX = pr[8]; around.pullY = pr[9]; around.pullZ = pr[10];
  } else { around.solid = map.solidAt(player.x, player.z); around.water = 0; }
  player.update(dt, touch, camera.yaw, around);
  camera.update(dt, touch.lookDX, touch.lookDY, player, canvas.clientWidth / Math.max(1, canvas.clientHeight), heightAt);
  const hint = powers.update(dt, touch, player, camera.aim, setCharge);
  if (hint !== lastHint) { lastHint = hint; shell.hint(hint); }
  touch.take(t0);
  sim.probePoints[0] = player.x; sim.probePoints[1] = player.z; sim.probePoints[2] = camera.aim.x; sim.probePoints[3] = camera.aim.z;

  // In the software test browser a frame takes far longer than a thirtieth of a second: wait for the last one.
  if (gpu.readback && gpu.readback.busy) return;
  scene.dt = 1 / 30; world.dt = 1 / 30; world.time += world.dt; world.sunDir = scene.sky.sunDir;
  engine.frame(scene);

  const js = performance.now() - t0;
  stat.interval.push(interval); stat.js.push(js);
  if (interval > pacer.target + pacer.refresh * 0.5 && stat.frames > 10) stat.late++;
  governor.update(interval, js, Math.max(stat.lastTotal, js), pacer.refresh);
  if (shell.meterOn && (stat.frames % 15) === 0) {
    const c = engine.counts;
    shell.meter(`${(1000 / stat.interval.mean(30)).toFixed(1)} fps  late ${stat.late}\n` +
      `page ${stat.js.mean(30).toFixed(1)} ms  gpu done ${stat.total.mean(30).toFixed(1)} ms\n` +
      `${engine.renderW}x${engine.renderH} (${engine.megapixels().toFixed(2)} MP)\n` +
      `passes ${c.passes} draws ${c.draws} tris ${(c.tris / 1000).toFixed(0)}k`);
  }
}

shell.onChoose = id => play(id);
shell.onBenchmark = () => shell.toast('The benchmark comes with the next build.');
shell.onMenu = act => {
  if (act === 'pause') { paused = true; touch.releaseAll(); }
  else if (act === 'resume') { paused = false; pacer.lastFrame = 0; }
  else if (act === 'reset') { engine.sim.reset(); powers.reset(); paused = false; pacer.lastFrame = 0; shell.toast('The world is as it was.'); }
  else if (act === 'quit') { playing = false; pacer.stop(); shell.leavePlay(); shell.showStart(AVAILABLE); }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { events.mark('page hidden'); } else { pacer.lastFrame = 0; shell.rewake(); events.mark('page shown'); }
});

// For automated checks during development.
window.__game = { powers, get engine() { return engine; }, pause(on) { paused = on; if (!on) pacer.lastFrame = 0; }, get map() { return map; }, world, brushes, get gpu() { return gpu; }, player, camera, touch, stat, events, pacer, get governor() { return governor; }, scene };

shell.showStart(AVAILABLE);
if (params.has('place')) play(params.get('place'));
