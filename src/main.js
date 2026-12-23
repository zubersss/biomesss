// Start-up and the frame loop.
import { Shell, screenMode } from './ui/shell.js';
import { TouchControls } from './ui/touch.js';
import { TerrainCollision } from './world/terrainCollision.js';
import { Pacer, lateThreshold } from './core/pacer.js';
import { Ring, EventLog } from './core/stats.js';
import { Governor } from './core/governor.js';
import { addKnobs, memoryAllowed, KNOBS_VERSION } from './core/knobs.js';
import { phonePace, mobileLand, dawn, lightPower, castShadow, twilight, wideLight, steadySky, fields, grains, packing, rooted, wild, skyfix, stillClouds, skyFit, lantern } from './core/mobile.js';
import { LIGHT } from './game/powers.js';
import { sward, shoots, breeze, classicClouds, smoothClouds, dense, casterSafe, swarm } from './core/mobile.js';
import { FLECKS, SAND_FLECKS } from './gpu/tufts.js';
import { surge, fastCast, flightTrails, sprigs, performanceMode, ultra } from './core/mobile.js';
import { lightModes } from './game/light.js';
import { Daylight } from './game/daylight.js';
import { tempest, windProfile } from './core/weather.js';
import { loadMap, mapWorker } from './world/map.js';
import { WorldStream } from './world/stream.js';
import { WORLD } from './world/region.js';
import { Player } from './game/player.js';
import { FollowCamera } from './game/camera.js';
import { Solids } from './game/solids.js';
import { Powers, NAMES, ABILITIES, newsLine, sizeLabel, benchArea, SWORD, MIST, SPACE, WIND, GRAVITY } from './game/powers.js';
import { CloudPush } from './game/cloudpush.js';
import { Splashes } from './game/splash.js';
import { ABILITY_NAMES, SWORD_HINTS, swordSlider } from './game/sword.js';
import { initGPU, Problem } from './gpu/device.js';
import { travellerAsset } from './gpu/traveller.js';
import { preloadCloudPack, makeCloudNoise } from './gpu/cloudnoise.js';
import { preloadAAAPacks, loadAAAPacks } from './gpu/aaapacks.js';
import { preloadVillage } from './gpu/homes.js';
import { homes, sameHomes } from './core/mobile.js';
import { Engine, RES_STEPS, prewarmEngine } from './gpu/engine.js';
import { SCHEDULES } from './gpu/sim.js';
import { STEAM_TAG } from './gpu/wgsl/common.js';
import { Benchmark } from './core/bench.js';
import { PhoneSuite } from './game/phone-suite.js';
import { Sound } from './audio/sound.js';
import { arcana, fieldTexture, houseTone, grainContact, wildPhysics } from './core/mobile.js';
import { connectImpacts } from './game/destruction.js';
import { Encounters } from './game/encounters.js';
import { Arcana, ordinaryInput } from './game/arcana.js';
import { ArcanaUI } from './ui/arcana.js';
import { testScript, quickScript, checkScript, costsScript, flowScript, FlightPilot, swordSegment } from './game/benchscript.js';
import { Folk } from './game/folk.js';
import { cityStart } from './game/city.js';
import { HazeFloor } from './game/air.js';
import { airAim, inCloud } from './game/airaim.js';
import { bendParams } from './game/bendwarp.js';
const BEND_P = new Float32Array(8);
import { FX_RING } from './game/sword.js';
import { clamp, smoothstep } from './core/math.js';

const params = new URLSearchParams(location.search);
// Chrome user timing marks for an opt-in Perfetto trace. No persistent
// PerformanceEntry list, observer or network upload.
const traceFrames = params.get('trace') === '1';
function traceMark(name) {
  performance.mark(name);
  performance.clearMarks(name);
}
const movement = params.get('physics') !== '0';
const canvas = document.getElementById('view');
const shell = new Shell();
if (performanceMode) {
  document.getElementById('start').classList.add('performance');
  document.getElementById('profile').textContent='Max performance · 30 FPS target';
  const check = document.getElementById('phoneCheck');
  const url = new URL(check.href);
  url.searchParams.set('performance','1');
  if (params.has('million')) url.searchParams.set('million',params.get('million'));
  check.href = url.href;
}
const touch = new TouchControls(document.getElementById('touch'));
const pacer = new Pacer();
const events = new EventLog();
const player = new Player();
const camera = new FollowCamera();
let grainView=null;

const AVAILABLE = new Set(['desert', 'snow', 'prairie', 'jungle', 'test']);   // the 'lab' place is for tests: open it with ?place=lab
let gpu = null, engine = null, map = null, governor = null, stream = null;
let playing = false, paused = false, lastHint = '', lastSaid = '', lastStep = 0;
let plungeIn = 0, plungeVy = 0;          // (the player's depth in water and fall speed a frame ago: a plunge splashes)
let bench = null;
let phoneSuite = null;
const gpuErrors = [];
const calibration = { ref: 0, unit: 0 };     // the reference stage and one load unit, timed with the GPU at full clock
const benchIdx = new Int32Array(64).fill(-1);
const benchLevels = [0, 0];
const pageW = new Float32Array(8);           // the page's work this frame by part, ms (bench.js PAGE_PARTS: window, folk, folk fill, engine prepare, encode, to screen, submit; governor)
const seenForms = new Set();
const frameStart = new Float64Array(64);
const stat = { interval: new Ring(120), js: new Ring(120), total: new Ring(120), busy: new Ring(120), lastTotal: 20, late: 0, frames: 0 };
const around = { solid: 0, water: 0, ice: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, flowX: 0, flowZ: 0, shockX: 0, shockZ: 0,
  heightAt: (x, z) => map.solidAt(x, z), top: 1400 };
const lifted = { gravity: 1, up: 0 };      // gravity and the pull upward as the simulation reported them (before the lift's ceiling)
const EDGE = 150;                 // metres from the map's rim where the storm wall begins
const SKY = 1400;                 // a flyer goes no higher than this over the sea (or over 0 m on a map without one)
let pilot = null, flown = false, cityTold = false;      // (cityTold: the word about the city has been said, once a visit to the page)
let folk = null, hurtSeen = 0;          // the people, animals and villages; how red the screen's rim is from a blow  // the quick check's flight flies itself; whether the player has flown yet
const devils = [{ life: 0, wait: 5, x: 0, z: 0, s: 0, T: 1, wob: 0 }, { life: 0, wait: 16, x: 0, z: 0, s: 0, T: 1, wob: 0 }];
// The weather turns: over minutes the wind strengthens and slackens and veers a little, and every five minutes or so
// a squall blows through (eight seconds building, twenty-five at full strength, fifteen easing). It follows the
// clock, not chance, so that a benchmark sees the same weather every time.
const weather = { clock: 0, gust: 0.3, cloud: 0.5, squall: 0, lull: true };
function turnWeather(dt) {
  const W = weather; W.clock += dt; const t = W.clock;
  const ph = (t - 200) % 300, sq = t < 200 ? 0 : ph < 8 ? ph / 8 : ph < 33 ? 1 : ph < 48 ? 1 - (ph - 33) / 15 : 0;
  const f = 1 + 0.15 * Math.sin(t / 47 + 1.1) + 0.08 * Math.sin(t / 17.3 + 4) + 0.25 * sq;
  const turn = 0.20 * Math.sin(t / 83 + 0.4) + 0.06 * Math.sin(t / 29) + 0.25 * sq;
  const b = world.windBase || world.wind, c = Math.cos(turn), s = Math.sin(turn);
  world.wind[0] = (b[0] * c - b[1] * s) * f; world.wind[1] = (b[0] * s + b[1] * c) * f;
  world.gust = W.gust * (1 + 0.6 * sq);
  world.sky.cloudiness = Math.max(0, Math.min(1, W.cloud + 0.12 * Math.sin(t / 61 + 2) + 0.2 * sq));
  W.squall = sq; W.lull = f < 1; world.sky.squall = sq;
  // how far the waves over grass and water, and the wind itself, have travelled (one pattern crossing the whole map)
  const wl = Math.hypot(world.wind[0], world.wind[1]) || 1, d = world.drift;
  d[0] += world.wind[0] / wl * (1.5 + 0.5 * wl) * dt; d[1] += world.wind[1] / wl * (1.5 + 0.5 * wl) * dt;
  d[2] += world.wind[0] * dt; d[3] += world.wind[1] * dt;
}
let stormSeen = 0, lastChange = -1e9;
const forced = { whirl: null, hole: null };
const brushes = new Float32Array(8 * 12);
const world = { time: 0, dt: 1 / 30, brushes, drift: new Float32Array(4), windBase: null, whirls: new Float32Array(16), hole: new Float32Array(8), cam: camera, player, footX: 0, footZ: 0, footDown: 0, wade: 0, wind: [3, 1], gust: 0.3, rain: 0, sunDir: null, sea: { tide: 0, swell: 0.0, period: 9, dir: 0.4 },
  sky: { cloudiness: 0.55, humidity: 0.72, rainCall: 0, rainRadius: 90, rainX: 0, rainZ: 0 } };
world.splashes = new Splashes();        // (what comes down into water splashes there: game/splash.js)
const powers = new Powers(brushes);
world.particleBall = powers.particleBall;
world.castPulses = powers.pulses;
const cloudPush = new CloudPush();      // (the powers' forces on the clouds as bodies: game/cloudpush.js)
world.sword = powers.sword;          // (the engine reads the Sword's records, events and light from here)
world.waterBalls = powers.wb.list;   // (and the balls of water the Gather makes of the clouds: gpu/waterball.js)
const sword = powers.sword;
// the first three uses of each of the Sword's ten abilities show a hint (counted across visits)
const swordHints = (() => { try { const a = JSON.parse(localStorage.getItem('swordHints') || '[]'); return Array.from({ length: 10 }, (_, i) => +a[i] || 0); } catch (e) { return new Array(10).fill(0); } })();
let dashWas = false;
// What is new for a power, in one line (game/powers.js newsLine: how the pad reaches each ability, "hold, then slide: a tornado walks off"),
// said the first time the power is chosen or cast in a visit to the page, and never during a benchmark. '' if there
// is nothing to say now.
const newsTold = new Set(); let newsSel = -1;
function newsFor(sel) {
  if (newsTold.has(sel)) return '';
  newsTold.add(sel); return newsLine(sel);
}
camera.portals = powers.portals;     // (the camera keeps in front of a doorway just come out of: see FollowCamera.wallK)
around.bends = powers;              // (the Space power's bends carry the player's moves: Player._move)
// the storms the storm power has made, for the simulation (their rain) and the sky (their cloud): the powers' own
// array, written afresh each frame (game/powers.js Powers.storms); they drift with the weather's wind
world.sky.storms = powers.storms; world.sky.falls = powers.falls; powers.skyWind = () => world.wind;
const sound = new Sound();
const encounters = new Encounters();
const magic = arcana ? new Arcana(encounters,sound) : null;
let impacts=null;
function challenge(index) {
  if (!map || !engine?.bossDraw || !encounters.start(map.meta.id,index,player,map)) return false;
  const b = encounters.boss;
  camera.yaw = Math.atan2(b.x-player.x,player.z-b.z);
  camera.pitch = Math.atan2(player.y+1.4-b.y-b.height*.48, Math.hypot(b.x-player.x,b.z-player.z));
  if (!touch.spell) touch.setSpell('lance');
  return true;
}
const arcanaUI = arcana ? new ArcanaUI({ touch,shell,encounters,sound,
  onStart:challenge,onWithdraw:()=>encounters.reset(),onGuard:()=>{magic.quick=true;} }) : null;
let soundErr = false;
const heard = { wind: 0, fire: 0, water: 0, slide: 0, storm: 0, rain: 0, boil: 0, over: 0, held: [0, 0, 0, 0], forms: ['', '', '', ''] };
// the mist is blown by the wind as the simulation last reported it (about half a second old)
powers.windAt = (x, z, out = [0, 0]) => { if (engine && engine.sim && engine.sim.coverWind) return engine.sim.windAt(x, z, out); out[0] = world.wind[0]; out[1] = world.wind[1]; return out; };
// (and the water standing at a spot, m, as the simulation last reported it, coarsely: for what the powers carry
// through the air and bring down somewhere: a fireball on a pond bursts into steam)
powers.waterAt = (x, z) => {
  const s = engine && engine.sim; if (!s || !s.coverWater || !s.map) return 0;
  const nw = s.coverN, c = s.map.cell * (s.n / nw);
  return s.coverWater[Math.max(0, Math.min(nw - 1, Math.floor(z / c))) * nw + Math.max(0, Math.min(nw - 1, Math.floor(x / c)))] || 0;
};
// what the newer powers show: bolts, mist (and the height of its floors), a bolt's flash, the holes of space
// (x, y, z, radius each; filled from the powers each frame)
let bankSeen = 0; const bankWhat = { x: 0, z: 0, r: 0, kind: 'mist', harm: 0, fromPlayer: false };
const fx = { bolts: powers.bolts, bolts2: powers.bolts2, boltx: powers.boltx, orb: powers.orbF, fogs: powers.fogs, flash: 0, fogY: new Float32Array(8), portals: new Float32Array(8), portalYaw: new Float32Array(2), linked: 0, anyFog: 0, streaks: false, mist: new Float32Array(28) };
let portalWait = 0;           // a moment after passing through a doorway of space before it can take the player again
// The player's side of each doorway (m in front of it; NaN: not known yet), and of the camera's eye; the doorways'
// count when they were taken. camVia: the doorway the player has gone through while the camera, behind them, has not
// yet (-1: none): it then follows where the player would be on its side (the player carried back), until its own eye
// crosses (or, failing that, a few seconds), and is carried then. viaT: how long it has waited.
const portalSide = [NaN, NaN], camSide = [NaN, NaN]; let portalGen = -1, camVia = -1, viaT = 0;
const airPoint = { on: false, cloud: false, x: 0, y: 0, z: 0, dist: 0 };      // (the aim in the air: game/airaim.js)
powers.air = airPoint; world.skyB = powers.skyB;     // (the aim in the air, and the sky brush the clouds read: air-aim)
const camPlayer = { x: 0, y: 0, z: 0, yaw: 0, flying: false, flyBlend: 0, airSpeed: undefined, speed: 0, altitude: 0 };   // (the player as the camera follows them meanwhile)
// What the folk are told of the player's leaps through space, on the frame of one: how ('blink', 'portal'; '' none)
// and where they left from. (That they fly, and what they cast, the folk read from the player and the powers.)
const leap = { how: '', x: 0, y: 0, z: 0 };
const scene = {
  arcana: magic,
  light: powers.light,
  camera, player, dt: 1 / 30, world, storm: 0, fx, whirls: world.whirls, whirlY: new Float32Array(4), whirlOn: new Float32Array(4), whirlRoof: new Float32Array(4), hole: new Float32Array(8), reticle: new Float32Array(8),
  sky: null,
};
// The light and weather of a place that names none (the test grounds).
const PLAIN_SKY = { sunDir: [0.55, 0.42, 0.42], sunColor: [1.0, 0.93, 0.80, 1.55], skyTop: [0.20, 0.38, 0.72], skyHorizon: [0.62, 0.72, 0.82], fog: [0.62, 0.72, 0.84, 0.00011] };
const PLAIN_WEATHER = { cloudiness: 0.55, humidity: 0.72, gust: 0.3 };
// The clouds of each place (a place may name its own as meta.clouds): how much of the sky they cover with no
// weather at all and how much more the weather's cloudiness adds; what kind (0 flat layers, 0.5 heaped fair-weather
// cumulus, 1 towers); the base over the land's mean height and how thick heaped ones grow (m); how dense.
// (2026-12-06, the owner on build 872: "still horrible, make them denser and closer to the ground": the cover is up
// again, the prairie's to 0.44 (0.06 until build 859, 0.24 until 874), and the seeds fill the sky far more for the
// same figure, see gpu/cloudseeds.js; ?cloudcover=x adds x more to all of them, for tools/tests/cloud-sweep.js)
// base: the layer's base against CLOUD_BASE (100 m over the land; 70 until build 950), 0.08 m per unit over 1150: the desert's 10 m higher.
// bounce: how brightly the land lights the clouds' undersides (its own brightness: grass, sand, snow).
// follow: how far a cloud's own base follows the land under it below and above the clouds' ground (m; over land
// higher still no cloud stands). In the snow world down into the valleys (its start lies 300 m under the mean of its
// window) and only 150 m up the slopes: a sea of cloud in the valleys, the peaks standing out of it.
// under: how far under the clouds' ground the cloud volume's floor lies (m; 120 where none is named).
// clock0: the hour the sky's clock opens at (s; gpu/cloudseeds.js: one whose weather shows the place well at its start).
const CLOUDS = {
  desert: { cover: 0.34, coverK: 0.9, type: 0.42, base: 1275, thick: 650, bounce: 0.45, follow: [80, 300] },
  prairie: { cover: 0.44, coverK: 0.9, type: 0.58, base: 1150, thick: 1250, bounce: 0.3, follow: [80, 300], clock0: 1050 },
  snow: { cover: 0.42, coverK: 0.9, type: 0.30, base: 1050, thick: 750, bounce: 0.75, follow: [300, 150], under: 340 },
  // (the jungle's: wet air, low heaped cloud over much of the sky, dark green land under it)
  jungle: { cover: 0.5, coverK: 0.9, type: 0.62, base: 1100, thick: 1100, bounce: 0.22, follow: [80, 300], clock0: 1050 },
  plain: { cover: 0.36, coverK: 0.9, type: 0.5, base: 1150, thick: 900, bounce: 0.3, follow: [0, 0] },
};
{ const add = +params.get('cloudcover') || 0; if (add) for (const k in CLOUDS) CLOUDS[k].cover += add; }
function setPlace(meta) {
  const s = meta.sky || PLAIN_SKY, w = meta.weather || PLAIN_WEATHER;
  const mid = s.skyMid || [0, 1, 2].map(i => s.skyHorizon[i] * 0.5 + s.skyTop[i] * 0.5);
  scene.sky = { sunDir: norm(s.sunDir), sunColor: s.sunColor.slice(), skyTop: s.skyTop.slice(), skyHorizon: s.skyHorizon.slice(), skyMid: mid, fog: s.fog.slice(), hazeHeight: s.hazeHeight || 260, hazeFloor: s.hazeFloor || 0, farHaze: s.farHaze || 16000, exposure: s.exposure || 0.72, leaf: s.leaf || null,
    clouds: meta.clouds || CLOUDS[meta.id] || CLOUDS.plain };
  hazeFloor.floor = null;
  const hour=params.get('hour');
  scene.daylight=dawn?new Daylight(scene.sky,setSun,hour==='dusk'||hour==='night',twilight,hour==='night',meta.id):null;
  sound.setBiome(meta.id);
  world.wind = [meta.wind[0], meta.wind[1]]; world.gust = w.gust;
  world.sky.cloudiness = w.cloudiness; world.sky.humidity = w.humidity; world.shed = w.shed === undefined ? 1 : w.shed;
  // the place's own weather, about which the day's weather turns
  world.windBase = [meta.wind[0], meta.wind[1]]; weather.gust = w.gust; weather.cloud = w.cloudiness; weather.clock = 0; world.drift.fill(0);
}
// The player as the camera follows them while it is still on the near side of a doorway they have gone through:
// carried back through it (one object, rewritten).
function viaPlayer() {
  const c = powers.portalCarry(1 - camVia, player.x, player.y, player.z, player.vx, player.vz), o = camPlayer;
  o.x = c.x; o.y = c.y; o.z = c.z; o.yaw = player.yaw + c.turn; o.flying = player.flying; o.flyBlend = player.flyBlend;
  o.airSpeed = player.airSpeed; o.speed = player.speed; o.altitude = player.altitude;
  return o;
}
// The doorways of space: whoever crosses one from its front, inside the oval, comes out of the front of the other,
// turned as the pair turns, going on as they were going (their speed kept, their height over the ground carried), and
// the camera after them: carried at once if it is near, or when its own eye crosses (the picture through the doorway
// showing the player meanwhile), so that the view goes on without a jump.
function portalPassage(dt) {
  const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
  // (doorways made anew, or gone, while the camera is still behind: it is put behind the player at once, facing as
  // they face, since the pair it would be carried by is no more)
  const gone = powers.portals[7] < 1 || powers.portals[3] <= 0;
  if (powers.portalGen !== portalGen || camVia >= 0 && gone) {
    portalGen = powers.portalGen; portalSide[0] = portalSide[1] = camSide[0] = camSide[1] = NaN;
    if (camVia >= 0) { camVia = -1; camera.snap(player); camera.update(0, 0, 0, player, aspect, heightAt); }
    camera.wallK = -1;
  }
  // (the eye kept in front of the doorway just come out of until the player is well away from it, or behind it)
  if (camera.wallK >= 0) { const sp = powers.portalSide(camera.wallK, player.x, player.z); if (sp > 12 || sp < -1) camera.wallK = -1; }
  // the camera still behind: carried when its eye crosses the doorway's plane (in the oval or over it: it is chasing
  // the player through), or when the doorway is shut, or after 4 s
  if (camVia >= 0) {
    viaT += dt;
    const k = camVia, s1 = powers.portalSide(k, camera.x, camera.z);
    if (camSide[k] > 0 && s1 <= 0 || !powers.portalOpen(k) && !powers._hold || viaT > 4 || s1 < -2) {
      const c = powers.portalCarry(k, camera._fx, camera._fy, camera._fz, 0, 0);
      camera.carry(c.turn, c.x, c.y, c.z); camVia = -1; camera.wallK = 1 - k;
      camera.update(0, 0, 0, player, aspect, heightAt);
    }
    camSide[k] = s1;
  }
  for (let k = 0; k < 2; k++) {
    const s1 = powers.portalSide(k, player.x, player.z), s0 = portalSide[k];
    portalSide[k] = s1;
    if (portalWait > 0 || camVia >= 0 || !powers.portalCross(k, s0, s1, player.x, player.y + 0.9, player.z)) continue;
    if (!leap.how) { leap.how = 'portal'; leap.x = player.x; leap.y = player.y; leap.z = player.z; }
    const c = powers.portalCarry(k, player.x, player.y, player.z, player.vx, player.vz);
    const x = Math.max(8, Math.min(map.size - 8, c.x)), z = Math.max(8, Math.min(map.size - 8, c.z)), g = map.solidAt(x, z);
    player.x = x; player.z = z; player.vx = c.vx; player.vz = c.vz; player.yaw += c.turn;
    player.y = Math.max(c.y, g); if (!player.flying && player.y < g + 0.5) { player.y = g; }
    engine.sim.jumpTo(x, z); sound.whoosh(1); events.mark('through a portal'); portalWait = 0.3;
    portalSide[0] = powers.portalSide(0, x, z); portalSide[1] = powers.portalSide(1, x, z);
    // the camera: already past the doorway's plane (the player turned to look back): carried with the player; still
    // in front of it, however near, it follows the player carried back until its own eye crosses (carried now, a
    // point in front of the way in would land behind the way out, looking at its back)
    const sc = powers.portalSide(k, camera.x, camera.z);
    if (sc <= 0) { const f = powers.portalCarry(k, camera._fx, camera._fy, camera._fz, 0, 0); camera.carry(f.turn, f.x, f.y, f.z); camera.wallK = 1 - k; camera.update(0, 0, 0, player, aspect, heightAt); }
    else { camVia = k; viaT = 0; camSide[k] = sc; }
    break;
  }
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
// The sun put at another height (el, radians; on the same bearing as the place's own): the light comes through more
// air the lower it is, so it dims and reddens, and the sky above dims a little while its horizon warms. (For tests
// and pictures of the evening; the place's own colours stay the starting point.)
function setSun(el) {
  const s = scene.sky, b = s.base || (s.base = { sunDir: s.sunDir.slice(), sunColor: s.sunColor.slice(), skyTop: s.skyTop.slice(), skyMid: s.skyMid.slice(), skyHorizon: s.skyHorizon.slice(), fog: s.fog.slice() });
  const az = Math.atan2(b.sunDir[0], -b.sunDir[2]), ce = Math.cos(el);
  s.sunDir[0] = Math.sin(az) * ce; s.sunDir[1] = Math.sin(el); s.sunDir[2] = -Math.cos(az) * ce;
  const mass = h => 1 / (Math.sin(Math.max(h, 0)) + 0.50572 * Math.pow(Math.max(h, 0) * 57.2958 + 6.07995, -1.6364));     // air the light crosses (Kasten and Young)
  const more = Math.max(0, mass(el) - mass(Math.asin(Math.min(1, b.sunDir[1])))), t = Math.min(1, more / 12);
  const tau = [0.018, 0.055, 0.13], warm = [1.0, 0.62, 0.36];
  for (let i = 0; i < 3; i++) {
    s.sunColor[i] = b.sunColor[i] * Math.exp(-tau[i] * more);
    s.skyTop[i] = b.skyTop[i] * (1 - 0.45 * t);
    s.skyMid[i] = b.skyMid[i] * (1 - 0.35 * t) * (1 - t * 0.4 * (1 - warm[i]));
    s.skyHorizon[i] = (b.skyHorizon[i] * (1 - 0.6 * t) + warm[i] * 0.85 * 0.6 * t) * (1 - 0.15 * t);
    s.fog[i] = (b.fog[i] * (1 - 0.6 * t) + warm[i] * 0.8 * 0.6 * t) * (1 - 0.2 * t);
  }
  s.sunColor[3] = b.sunColor[3] * (1 - 0.35 * t);
}

function problem(e) {
  playing = false; pacer.stop();
  if (phoneSuite) {
    const message = e instanceof Problem ? e.title+' · '+e.detail : String(e?.stack||e);
    endPhoneSuite('Stopped during '+phoneSuite.title+' · '+message);
    return;
  }
  if (e instanceof Problem) window.showProblem(e.title, e.message, e.detail);
  else window.showProblem('Something went wrong', 'The game hit an error it could not recover from. Please copy the text below and send it to Claude.',
    String(e && e.stack || e) + '\nbuild ' + (window.BUILD ? window.BUILD.build + ' ' + window.BUILD.sha : '?'));
}

function physicalFloor(x,z,base){
  return impacts?.strata.visible.length ? impacts.strata.floor(x,z,player.y,base) : base;
}
const heightAt = (x, z) => sword.floorAt(x, z, map.solidAt(x, z), true);
around.heightAt = heightAt;           // (flight's floor too: over a levelled hill, down into a cleft: review core-06)
// The camera and aim can pass below an arch. Flight needs the upper
// walking surface as well, selected by the character's side of the roof.
if(wildPhysics)around.heightAt = (x,z) => physicalFloor(x,z,heightAt(x,z));
around.movement = movement;
// Trunks, walls and the practice tower for the body and the eye. ?solids=0: as before.
const solids = params.get('solids') === '0' ? null : new Solids();
if (solids) camera.solids = (x,y,z,dx,dy,dz,length,pad) => solids.eye(folk,magic?.keep,x,y,z,dx,dy,dz,length,pad);
around.floorAt = (x,z) => physicalFloor(x,z,sword.floorAt(x,z,map.solidAt(x,z)+map.probeCorrection(x,z,engine.sim),false));
const hazeFloor = new HazeFloor();     // the haze lies on the low ground round the eye (game/air.js)

let compatibility = null;
let glMode = !navigator.gpu || params.get('webgl') === '1';
async function explore(placeId) {
  glMode = true;
  pacer.stop();
  compatibility?.dispose();
  around.collision?.destroy();
  camera.collision = around.collision = null;
  const [gl, asset, land] = await Promise.all([
    import('./gl/fallback.js'), travellerAsset(),
    loadMap(placeId,f=>shell.loading('Loading',0.1+.75*f,'Building the land'))
  ]);
  map = land;
  around.heightAt = around.floorAt = (x,z)=>map.solidAt(x,z);
  if (movement) {
    let worker = null;
    if (params.get('bvh') !== '0') {
      try {worker = new Worker(new URL(__WORKERS__.collision, import.meta.url), {type:'module'});} catch {}
    }
    camera.collision = around.collision = new TerrainCollision(map,around.heightAt,worker);
  }
  compatibility = gl.explore({canvas,map,asset,around,player,camera,touch,shell});
  shell.loaded(); shell.inGame(true); touch.layout();
  shell.toast(lantern?'Hold the large pad to brighten · Tap Orb to switch to Day, Night or Clear':lightPower?'WebGL2 · Tap the sun pad to cast Light. Hold to brighten.':'WebGL2 exploration · Walk, jump and fly. World powers require WebGPU.',8000);
  playing = true; paused = false;
  pacer.start((t,ms)=>{if(!paused && !document.hidden)compatibility.draw(t,ms);});
}
// A return to the picker can last minutes. Give back the world's GPU
// buffers and collision worker as soon as play ends. Keep the device and
// download cache for the next choice.
function releasePlace() {
  playing = false;
  pacer.stop();
  governor?.saveLevels();
  stream?.destroy(); stream = null;
  around.collision?.destroy(); around.collision = camera.collision = null;
  engine?.destroy();
  engine = null; map = null; folk = null; governor = null; powers.setMap(null);
  impacts=powers.massFlight=powers.groundImpact=powers.strata=null;
  if(magic)magic.groundImpact=magic.bore=magic.strata=null;
}

async function play(placeId) {
  try {
    arcanaUI?.enter(null); magic?.reset();
    bench = null; touch.setEnabled(true);
    shell.hideStart();
    shell.loading('Loading', 0.02, 'Starting the graphics');
    if (!phoneSuite || !phoneSuite.index) await shell.enterPlay();
    if (glMode) return await explore(placeId);
    releasePlace();

    // Kick off all network fetches & gzip decompression IMMEDIATELY while GPU initializes and workers build the map!
    preloadCloudPack();
    preloadAAAPacks(placeId);
    if (homes) preloadVillage(sameHomes);
    const travellerPromise = travellerAsset();
    const mapPromise = loadMap(placeId, f => shell.loading('Loading', 0.08 + f * 0.4, 'Building the land'));
    const calPromise = pacer.calibrate(18);

    if (!gpu) {
      try {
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
      } catch (err) {
        if (phoneSuite) throw err;
        if (!canvas.getContext('webgl2')) throw err;
        console.warn('WebGPU startup failed, entering exploration', err);
        return await explore(placeId);
      }
    }
    shell.loading('Loading', 0.12, 'Building the land');
    // Check cached GPU calibration & unroll winners right after initGPU so shader prewarming
    // and loadAAAPacks / makeCloudNoise overlap 100% with CPU map generation in workers!
    const wantLiveCal = !!(params.has('bench') || phoneSuite || params.has('unroll'));
    const deferWave2 = !wantLiveCal && !gpu.software && !params.has('nogov') && !params.has('boss') && !params.has('cutsrefuse') && !params.has('cutsline') && !params.has('schedx');
    const startSched = ultra ? 0 : params.has('sched') ? Math.max(0, Math.min(SCHEDULES.length - 1, +params.get('sched') || 0)) : (phonePace ? 2 : 1);
    const calKey = 'biomesss.cal.v1:' + (window.BUILD?.build || 0) + ':' + (gpu.adapter?.info?.device || gpu.adapter?.info?.architecture || (gpu.software ? 'sw' : 'hw'));
    let cachedCal = null;
    if (!wantLiveCal && !gpu.software) {
      if (calibration.ref > 0) cachedCal = calibration;
      else {
        try {
          const raw = localStorage.getItem(calKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.ref > 0) cachedCal = parsed;
          }
        } catch {}
      }
    }
    const usePbrTex = (gpu.texLimit || 16) >= 18;
    const deferUnit = deferWave2 && !!(cachedCal && !wantLiveCal);
    const cloudNoisePromise = makeCloudNoise(gpu.device);
    const aaaPromise = loadAAAPacks(gpu.device, placeId, usePbrTex);
    const prewarmCancel = { stop: false };
    if (!params.has('schedx')) {
      const prewarmAlt = cachedCal?.alts || null;
      setTimeout(() => { if (!prewarmCancel.stop) prewarmEngine(gpu, placeId, deferWave2 ? startSched : 0, prewarmAlt, cloudNoisePromise, aaaPromise, params.get('look'), false, deferUnit, prewarmCancel); }, 24);
    }
    const [loadedMap] = await Promise.all([mapPromise, calPromise]);
    prewarmCancel.stop = true;
    map = loadedMap;
    // (the city, for the owner and for tests: ?at=city opens the game on the bluff above it, ?at=square on its market
    // square. The home village is found on the home map as ever and handed to the folk of the window built there.)
    const far = map.world ? cityStart(placeId, params.get('at')) : null;
    if (far) {
      far.start = [map.meta.start[0] + map.world.x0, map.meta.start[1] + map.world.z0]; far.home = new Folk(map).homeVillage();
      map = await loadMap(placeId, f => shell.loading('Loading', 0.08 + f * 0.4, 'Building the land at the city'), far.corner);
    }
    powers.setMap(map); powers.reset();
    setPlace(map.meta);
    around.top = Math.max(0, map.meta.seaLevel) + SKY;
    // a place that is a world: the window follows the player through it (unless told to stay, for tests), the far
    // land is drawn to the world's edge, and a flyer may go well over its highest ground
    camera.far = map.world ? 60000 : 9000;
    if (map.world) {
      const f = new Float32Array(map.world.coarse.data.buffer); let hi = -1e9; for (let k = 0; k < f.length; k += 4) if (f[k] > hi) hi = f[k];
      around.top = Math.max(around.top, hi + 700);
      if (!params.has('nostream')) stream = new WorldStream(map.meta, map.world.x0, map.world.z0, mapWorker);
    }
    engine = new Engine(gpu);
    engine.noTimer = params.has('notimer');
    if (params.has('look')) engine.look = params.get('look');
    if (params.has('res')) engine.setResolution(+params.get('res'));
    // (for development: ?schedx=wind:1:0,ground state:2:1 changes when a stage takes its turn in the coarser schedules)
    if (params.has('schedx')) for (const part of params.get('schedx').split(',')) { const [name, period, phase] = part.split(':'); for (const s of SCHEDULES.slice(1)) s[name] = [+period, +phase]; }
    await engine.load(map, (f, text) => shell.loading('Loading', 0.5 + f * 0.5, text), {
      travellerPromise, cloudNoisePromise, aaaPromise,
      altCache: cachedCal?.alts || null,
      deferWave2, deferUnit,
      initialSchedule: deferWave2 ? startSched : null,
    });
    if(scene.daylight && engine.aaa?.indirectSky)scene.daylight.useScattering(engine.aaa.indirectSky);
    if (solids) { solids.snowPines = !!engine.aaa?.pine; solids.reset(); }
    const cTag = engine.cloudPackBaked ? (engine.cloudNoise?.packVer >= 4 ? 'v4' : engine.cloudNoise?.packVer >= 3 ? 'v3.5' : engine.cloudNoise?.packVer >= 2 ? 'v2' : 'v1') : '';
    const aTag = (engine.aaa?.hasWater && engine.aaa?.hasFluidFx) ? 'phys+forest' : engine.aaa?.hasWater ? 'water+forest' : (engine.aaa?.hasImpostors && engine.aaa?.folVer >= 3) ? 'forest-v3' : engine.aaa?.folVer >= 3 ? 'fol-v3' : engine.aaa?.hasFoliage ? 'forest-eco' : engine.aaa?.pbrVer >= 3 ? 'gnd-v3' : engine.aaa?.hasArt ? 'aaa-fnd' : engine.aaa?.hasPbr ? 'ai-pbr' : engine.aaaPacksLoaded ? 'part2' : '';
    const packTag = cTag && aTag ? `colab ${cTag}+${aTag}` : cTag ? `colab ${cTag}` : aTag ? `colab ${aTag}` : '';
    shell.setVersionTag([ultra && 'Ultra quality', performanceMode && 'Max performance · 30 FPS target', packTag, !engine.aaa?.hasPbr && 'basic ground', engine.aaa?.pine && (engine.aaa.pine.canopy ? 'snow canopy' : 'pine trial'),
      tempest && (engine.aaa?.fluidV2 ? 'Tempest' : 'fluid fallback'),
      engine.aaa?.radiance && 'Dawn'].filter(Boolean).join(' · '));
    folk = params.has('nofolk') ? null : new Folk(map, far);
    if (folk && folk.city) folk.city.valve = !ultra && !params.has('nogov');      // (the city's own valve stands still when the governor does)
    const loadedEngine=engine;
    engine.onGpuDone = (no, ms) => {
      if (engine!==loadedEngine || !frameStart[no & 63]) return;
      const total = performance.now() - frameStart[no & 63];
      stat.lastTotal = total; stat.total.push(total);
      if (bench && (bench.running || phoneSuite)) bench.gpuDone(benchIdx[no & 63], total);
    };
    governor = new Governor({ cap: params.has('cap') ? +params.get('cap') : undefined, version: KNOBS_VERSION,
      memory: memoryAllowed(params, gpu.software), onChange: (k, from, to, why, info) => {
      events.mark(`quality: ${k.name} ${from}>${to} (${why})`);
      if (traceFrames) traceMark(`Biomesss ${k.name} ${from} to ${to}`);
      if (bench && bench.running && why !== 'kept') bench.note(`${k.name} ${from} > ${to}: ${why}` + (info && info.gain !== undefined ? ` (${info.gain.toFixed(2)} ms of work)` : '') +
        `  [work ${governor.work.toFixed(1)} of ceiling ${governor.cap.toFixed(1)}, clock ${Math.round(governor.clock * 100)}%, GPU busy ${Math.round(governor.util * 100)}%]`);
    } });
    addKnobs(governor, engine, { params, resSteps: RES_STEPS });     // (the table is in core/knobs.js; ?sched is applied there)
    if (params.has('clouds')) governor.force('clouds', Math.max(0, Math.min(3, +params.get('clouds') || 0)));      // (pictures: the phone's clouds level)
    // what the eye is doing, for judging trials and remembering levels per place (one object, filled in place)
    { let casts = powers.casts; governor.setContextSource(c => {
      c.x = camera.x + (map.world ? map.world.x0 : 0); c.z = camera.z + (map.world ? map.world.z0 : 0); c.yaw = camera.yaw;
      c.above = Math.max(0, camera.y - map.solidAt(camera.x, camera.z));
      c.casting = powers.active >= 0 || powers.casts !== casts; casts = powers.casts;
      c.place = map.meta.id;
      if (bench) governor.benching = true;
    }); }
    if (params.has('nogov')) governor.enabled = false;

    const m = map.meta;
    closeGrain();
    const lake=lightPower && !params.has('bench') && params.get('demo')==='reflection' && m.id==='prairie' && !far;
    if(lake){
      const x=1507.5,z=1924.5;
      player.place(x,map.solidAt(x,z),z,0);
      camera.yaw=0;camera.pitch=.18;
    }
    else if(dawn && !params.has('bench') && params.get('at')==='grain' && (m.id==='snow'||m.id==='desert')){
      const x=m.id==='snow'?1008:1764,z=m.id==='snow'?2208:1572;
      grainView={x,z,y:0,near:camera.near};
      player.place(x+6,map.solidAt(x+6,z+6),z+6,0);
    }
    else if (far) { const sx = far.x - map.world.x0, sz = far.z - map.world.z0; player.place(sx, map.solidAt(sx, sz), sz, far.yaw); camera.yaw = far.yaw; }
    else if (m.id==='desert' && dawn && !params.has('bench') && params.get('at')==='palms'){
      // Flight across the palm stand at the former 66 m mesh change.
      const x=912,z=2026;
      player.place(x,map.solidAt(x,z),z,0);
      player.takeOff();
      player.y=map.solidAt(x,z)+6;player.altitude=6;
      player.vy=0;player.flyBlend=1;camera.yaw=0;camera.pitch=.16;
    }
    else if (m.id==='prairie' && dawn && !params.has('bench') && params.get('at')==='courtyard') {
      // On the village path. Leave the door and the ridge in view beside
      // the player, with normal movement and no staged buildings.
      const x=1684.96,z=1601.96;
      player.place(x,map.solidAt(x,z),z,1.615);
      camera.pitch=-.105;
    }
    else if (m.id === 'prairie' && dawn && !params.has('bench') && params.get('at')==='oak') {
      // An isolated prairie oak west of the usual start. Hover at the
      // lower canopy so a forward movement takes the eye to the twigs.
      const x=1488.21,z=1557.49;
      player.place(x,map.solidAt(x,z+5),z+5,0);
      player.takeOff();
      player.y=map.solidAt(x,z)+7.4;
      player.altitude=player.y-map.solidAt(x,z+5);
      player.vy=0;player.flyBlend=1;camera.yaw=0;camera.pitch=-.1;
    }
    else if (m.id === 'prairie' && dawn && !params.has('bench') && params.get('at')==='sunflowers') {
      // Approach the open edge of the first stand, facing the seed discs.
      const x=1582, z=1464;
      player.place(x,map.solidAt(x,z),z,1.41);
      camera.pitch=.095;
    }
    else if (m.id === 'jungle' && params.get('at') === 'woods' && !params.has('bench')) {
      // The same stand as the jungle performance route, under the canopy.
      player.place(1717, map.solidAt(1717, 2002), 2002, 1.8);
      camera.yaw=1.8; camera.pitch=.04;
    }
    else if (m.id === 'snow' && ['pines','canopy'].includes(params.get('at')) && !params.has('bench')) {
      player.place(1010, map.solidAt(1010, 2240), 2240, .6);
      camera.yaw = .6;
    }
    // The crest in tools/tests/sand-motion.js. Keep the normal start for benchmarks and the home village.
    else if (m.id === 'desert' && params.get('at') === 'dune' && !params.has('bench')) {
      const x = 1714, z = 1543;
      player.place(x, map.solidAt(x, z), z, 0.40);
    }
    // Facing the grove in the desert run of plant-motion.js, twenty metres from the gust.
    else if (m.id === 'desert' && params.get('at') === 'palms' && !params.has('bench')) {
      const x = 822, z = 2012;
      player.place(x, map.solidAt(x, z), z, 0);
    }
    else player.place(m.start[0], map.solidAt(m.start[0], m.start[1]), m.start[1], m.startYaw || 0);
    if (params.get('at')==='sunward' && dawn && !params.has('bench') && m.id==='prairie' && !far) {
      player.yaw=-1.29;camera.pitch=.14;
    }
    if (params.get('at')==='sky' && dawn && !params.has('bench') && m.id==='prairie') {
      // Look across two banks of cloud above the prairie lake. The
      // weather, phone governor and flight controls remain live.
      const rise=params.get('height')==='300' ? 300 : 64;
      player.takeOff();
      player.y+=rise;player.altitude=rise;player.vy=0;player.flyBlend=1;
      player.yaw=-2.77;camera.pitch=-.26;
    }
    if (params.get('at')==='canopy' && !params.has('bench') && (m.id==='snow' || (dawn && map.world))) {
      const metres=Number(params.get('height'));
      const floor=m.id==='prairie' ? 5 : 50;
      const rise=Number.isFinite(metres)&&metres>=floor&&metres<=400 ? metres : 200;
      player.takeOff();
      player.y+=rise;player.altitude=rise;player.vy=0;player.flyBlend=1;
      camera.pitch=rise<50 ? .39 : rise>300 ? .99 : rise===300 ? .81 : .61;
    }
    camera.snap(player);
    // A repeatable, short fly-by for the two phone comparison links.
    // Use the existing ground whirl and its simulation slot. No cutscene,
    // forced power, camera motion or persistent weather change.
    if (devils[0].demo) {
      devils[0].demo=false; devils[0].life=0; scene.whirlOn[1]=0;
    }
    if (params.get('demo')==='vortex' && !params.has('bench') &&
        ((m.id==='snow' && params.get('at')==='pines') || (m.id==='desert' && params.get('at')==='dune'))) {
      const v=devils[0];
      v.x=player.x+23*Math.sin(player.yaw)-8;
      v.z=player.z-23*Math.cos(player.yaw)-2;
      v.T=22; v.life=17; v.wob=3.1; v.s=.7; v.demo=true;
      scene.whirlOn[1]=m.id==='snow'?3:0;
    }
    if (movement) {
      let worker = null;
      if (params.get('bvh') !== '0') {
        try { worker = new Worker(new URL(__WORKERS__.collision, import.meta.url), {type:'module'}); }
        catch (err) { console.warn('Terrain worker unavailable', err.message); }
      }
      around.collision = camera.collision = new TerrainCollision(map,around.heightAt,worker,params.has('collisionDebug') || params.has('bench'));
      around.collision.update(player.x,player.z);
    }
    if(wildPhysics){
      impacts=connectImpacts(map,engine.sim,around.collision,stream,powers,engine.bossDraw?magic:null,folk,world.splashes);
      impacts.worldTex=engine.worldTex;
      powers.onTreeUproot=(x,z,r,f,dx,dz)=>engine.plants?.uprootAt?.(x,z,r,f,dx,dz,map);
    }
    // the simulation is asked about the player's own spot from the first step (not the map's corner)
    engine.sim.jumpTo(player.x, player.z); engine.sim.probeHold = 0;
    // Draw a few frames behind the loading screen, so that anything the graphics driver still wants to prepare
    // on first use happens now and not as a hitch in play.
    shell.loading('Loading', 0.99, 'Warming up');
    world.sunDir = scene.sky.sunDir; world.time = 0; powers.reset(); sword.warm = 3;
    if(powers.particleBall)powers.particleBall.enabled=!!engine.sim?.carryReady;
    if(lightPower && params.get('demo')==='light' && !params.has('bench')){
      touch.setSel(LIGHT);
      touch.setArea(.57);
      const a=camera.yaw;
      powers.light.place(map,player.x+3.6*Math.sin(a)+1.8*Math.cos(a),
        player.z-3.6*Math.cos(a)+1.8*Math.sin(a),17,.92);
    }
    const demo=params.get('demo');
    if(lake){
      touch.setSel(LIGHT);touch.setArea(.57);
      powers.light.place(map,player.x-5.8,player.z-15,17,1);
    }
    if(lantern && !params.has('bench') && (demo==='localday'||demo==='localnight')){
      touch.setSel(LIGHT);
      powers.light.setZone(demo==='localday'?1:2,player.x+25*Math.sin(camera.yaw),player.z-25*Math.cos(camera.yaw),72);
      powers.light.zone[3]=powers.light.phase;
    }
    if(dawn && !params.has('bench') && ['whirl','gather','throw','tornado','drift','great'].includes(demo)){
      const kind=demo==='whirl'||demo==='tornado' ? WIND : GRAVITY;
      const low=demo==='tornado'||demo==='drift';
      const d=low?13:25,x=player.x+d*Math.sin(camera.yaw),z=player.z-d*Math.cos(camera.yaw);
      const wide=demo==='great';
      powers.previewFlow(kind,x,z,map.solidAt(x,z),demo==='throw'||demo==='tornado',wide?50:15);
      if(!low && !wide && !player.flying){player.takeOff();player.y+=7;player.altitude=7;player.flyBlend=1;player.vy=0;}
      touch.setSel(kind);camera.pitch=low||wide?(kind===WIND?-.072:-.145):(kind===WIND?-.10:.12);
    }
    world.castKind = world.castTap = -1; world.castCharge = 0; scene.playerDt = 1 / 30;
    // let the world settle before it is seen: sand left too steep comes to rest, shadows cross the map
    world.viewW = world.viewW || 1280; world.viewH = world.viewH || 720; world.pxAt1m = world.pxAt1m || 0.0015;
    if (!gpu.software || params.has('settle')) { await engine.simulate(48, world); world.time = 0; }
    camera.update(1 / 30, 0, 0, player, canvas.clientWidth / Math.max(1, canvas.clientHeight), heightAt);
    if(grainView){
      // The cover can settle a few centimetres while loading. Read the four
      // cells touching this vertex once and aim from the settled surface.
      const a=grainView;
      a.y=await engine.sim.vertexHeight(a.x/map.cell,a.z/map.cell);
      showGrain(a);
    }
    // The same frames carry a burst of pure load, which makes the phone clock its GPU right up: how long the
    // reference stage takes now is its time at full clock, the yardstick the governor reads the clock from later.
    // On repeat loads and biome switches (non-bench), reuse the cached GPU clock & unroll winners and run just
    // 4 fast warmup frames so the loading screen disappears ~3 seconds sooner with zero quality loss!
    const fastWarm = !!(cachedCal && !wantLiveCal);
    const burst = fastWarm ? 0 : (engine.timer ? (gpu.software ? 2 : 160) : 0);
    const calFrames = fastWarm ? 2 : (wantLiveCal ? (burst > 2 ? 40 : 5) : (burst > 2 ? 28 : 5));
    const cal = { ref: [], unit: [] };
    if (engine.timer && !fastWarm) engine.timer.onResult = (no, ms) => { if (ms[engine.clockSlot] > 0) cal.ref.push(ms[engine.clockSlot]); if (burst && ms[engine._tUnit] > 0) cal.unit.push(ms[engine._tUnit] / burst); };
    engine.loadUnits = burst;
    if (folk) folk.warm(engine.folk, { dt: 1 / 30, player, cam: camera, powers, sim: engine.sim, world, leap });   // (the village life's first frame too)
    // Pipeline up to 2 frames in flight (GpuTimer holds 3 readback slots) instead of draining GPU to idle every frame.
    // On slow integrated GPUs during cold non-bench start, cap burst calibration at ~1.4s once >=8 readings arrive.
    const tCal = performance.now();
    let prevWork = null;
    for (let i = 0; i < calFrames; i++) {
      engine.frame(scene); sword.warm = Math.max(0, sword.warm - 1);
      const curWork = gpu.device.queue.onSubmittedWorkDone();
      if (prevWork) await prevWork;
      prevWork = curWork;
      if (!fastWarm && !wantLiveCal && i >= 9 && cal.ref.length >= 8 && performance.now() - tCal > 1400) break;
    }
    if (prevWork) await prevWork;
    engine.loadUnits = 0;
    if (fastWarm) {
      calibration.ref = cachedCal.ref; calibration.unit = cachedCal.unit;
      if (cachedCal.alts) calibration.alts = cachedCal.alts;
    } else {
      await new Promise(r => setTimeout(r, 24));
      // (the mean of the last 24 readings less slow ones past 1.5x their median: the clock-up ramp; the software GPU's few: their mean. See Governor.calibrate)
      calibration.ref = Governor.calibrate(cal.ref); calibration.unit = Governor.calibrate(cal.unit);
      if (!gpu.software && calibration.ref > 0) {
        let alts = null;
        if (engine.sim?.alts && engine.sim.alts.size) {
          const out = {}; let allTimed = true;
          for (const [name, t] of engine.sim.alts) { if (t.use) out[name] = t.use; else allTimed = false; }
          if (allTimed) alts = out;
        }
        if (alts) calibration.alts = alts;
        try { localStorage.setItem(calKey, JSON.stringify({ ref: calibration.ref, unit: calibration.unit, alts })); } catch {}
      }
    }
    if (!wantLiveCal && !gpu.software && engine.sim && !calibration.alts) {
      engine.sim.onAltsDone = alts => {
        calibration.alts = alts;
        if (calibration.ref > 0) try { localStorage.setItem(calKey, JSON.stringify({ ref: calibration.ref, unit: calibration.unit, alts })); } catch {}
      };
    }
    governor.setReference(calibration.ref);
    if (engine.timer) engine.timer.onResult = (no, ms, busy, ran) => {
      if (engine!==loadedEngine) return;
      stat.busy.push(busy); governor.workSample(busy, ms[engine.clockSlot]);
      if (bench && (bench.running || phoneSuite)) bench.gpuTimes(benchIdx[no & 63], ms, busy, ran);
    };
    shell.loaded(); shell.inGame(true); touch.layout();
    engine.startWave2();
    arcanaUI?.enter(engine.bossDraw && !params.has('bench') ? map.meta.id : null);
    if (magic && !params.has('bench') && /^[123]$/.test(params.get('boss'))) challenge(Number(params.get('boss'))-1);
    if(grainView)shell.toast('One inch above the ground · Move to return',5000);
    else if (!phoneSuite && !bench && !params.has('nogov') && !encounters.active) shell.toast('Choose a power · set its size on the right · hold the big button and slide your thumb to send it', 7000);
    // (once, as play starts where there is a city: that it is there, and which way)
    if (!phoneSuite && !bench && folk && folk.city && !far && !cityTold) { cityTold = true; setTimeout(() => { if (playing) shell.toast('A city lies 4 km down the creek, to the south', 7000); }, 9000); }
    // (graphics this phone's driver refused, left out instead of stopping the game: the player sends this text to Claude)
    if (engine.gpuQuiet && engine.gpuQuiet.length) console.info('gpu forms kept:', engine.gpuQuiet);
    if (engine.gpuNotes && engine.gpuNotes.length) { console.warn('gpu notes:', engine.gpuNotes); shell.toast('This phone refused some Sword graphics: ' + engine.gpuNotes.join(' | ') + ' · build ' + (window.BUILD ? window.BUILD.build + ' ' + window.BUILD.sha : '?'), 12000); }
    playing = true; paused = false; stat.frames = 0; stat.late = 0; sound.swordQuiet(); sound.pause(false);
    pacer.start(frame);
  } catch (e) { problem(e); }
}

// What a whirl stands on, from the probe that starts at o (wgsl/sim.js PROBE: depth 1, ice 2, heat 3, fire 11, sand 12,
// snow 13): 2 fire, 1 water, 3 snow or ice, 0 sand, 4 other ground (earth, grass, rock). (devils.js colours it so.)
// `was`: what it stood on last frame. Snow or sand under it stays so until hardly any is left: the Tornado scours its
// own foot bare, and what it whirls up is still the snow or sand round it (without it the column would flick between
// white or tan and brown-grey whenever what lies under the aim hovers at the threshold; round 2's review).
function whirlGround(pr, o, was) {
  if (pr[o + 11] > 0.15 || pr[o + 3] > 300) return 2;
  if (pr[o + 1] > 0.05) return 1;
  if (pr[o + 13] > (was === 3 ? 0.005 : 0.03) || pr[o + 2] > 0.05) return 3;
  return pr[o + 12] > (was === 0 ? 0.02 : 0.1) ? 0 : 4;
}
let whirlAimWas = 4, whirlWatchWas = 4;       // (4: no leaning either way yet)
// Dust devils: small whirls that come up on open sand ahead of the player, wander with the wind, swell and die away.
// They are a push on the wind field like any other (so they lift sand, bend plants and fan flames); the column
// that shows them from afar is drawn from the same numbers.
function updateWhirls(dt) {
  const on = !!map.meta.devils, sd = world.whirls, vy = scene.whirlY;
  for (let i = 0; i < 2; i++) {
    const v = devils[i];
    if (v.life <= 0) {
      v.wait -= dt;
      // (dust devils rise from hot ground in a lull, not while the wind blows hard)
      if (on && v.wait <= 0 && weather.lull) {
        v.wait = 2;
        const a = camera.yaw + (Math.random() - 0.5) * 2.0, r = 110 + Math.random() * 240;
        const x = player.x + Math.sin(a) * r, z = player.z - Math.cos(a) * r;
        if (map.inside(x, z, 260)) {
          const k = Math.floor(z / map.cell) * map.n + Math.floor(x / map.cell);
          if (map.layers[k * 4] > 0.4 && map.layers[k * 4 + 3] <= 0 && map.soil[k * 4 + 3] < 0.05) { v.x = x; v.z = z; v.T = 24 + Math.random() * 26; v.life = v.T; v.wob = Math.random() * 6.28; }
        }
      }
    } else {
      // (a dust devil lives and wanders at the pace time runs where it is)
      const vdt = dt * powers.timeAt(v.x, v.z).scale;
      v.life -= vdt;
      v.x += (world.wind[0] * 0.5 + Math.sin(world.time * 0.4 + v.wob) * 1.7) * vdt; v.z += (world.wind[1] * 0.5 + Math.cos(world.time * 0.33 + v.wob) * 1.7) * vdt;
      v.s = Math.pow(Math.max(0, Math.sin(Math.PI * (1 - v.life / v.T))), 0.6);
      // (a Sword cut through its core ends it, as when it dies)
      if (v.life <= 0 || !map.inside(v.x, v.z, 120) || (sword.nEvents && sword.cuts(v.x, map.solidAt(v.x, v.z), map.solidAt(v.x, v.z) + 200, v.z, 4))) { v.life = 0; v.wait = 10 + Math.random() * 30; }
    }
    const s = v.life > 0 ? v.s : 0;
    // (slots 1 and 2 of the whirls; slots 0 and 3 are the wind power's own)
    const k = (i + 1) * 4;
    if (v.demo && v.life<=0) { v.demo=false; scene.whirlOn[i+1]=0; }
    sd[k] = v.x; sd[k + 1] = v.z; sd[k + 2] = 9; sd[k + 3] = s * (v.demo?30:17); vy[i + 1] = s > 0 ? map.solidAt(v.x, v.z) : 0;
  }
  // the wind power's whirls: the one being held, and one let go that is still dying away (from the brushes)
  // (held0, held1: whether each is the one being held, at the aim, or one that goes by itself: a tornado sent)
  sd[3] = 0; sd[15] = 0;
  let slot = 0, held0 = true, held1 = false;
  for (let i = 0; i < 8 && slot < 2; i++) {
    const k = i * 12;
    if (brushes[k + 3] === 1 && brushes[k + 7] > 0.5 && brushes[k + 6] > 0) {
      const o = slot === 0 ? 0 : 12;
      sd[o] = brushes[k]; sd[o + 1] = brushes[k + 1]; sd[o + 2] = brushes[k + 2]; sd[o + 3] = brushes[k + 6]; vy[slot === 0 ? 0 : 3] = map.solidAt(brushes[k], brushes[k + 1]);
      if (slot === 0) held0 = i === 0; else held1 = i === 0;
      slot++;
    }
  }
  if (forced.whirl) { const w = forced.whirl; sd[0] = w.x; sd[1] = w.z; sd[2] = w.r; sd[3] = w.speed; vy[0] = map.solidAt(w.x, w.z); held0 = true; }     // (tests may hold a whirl in place)
  // what each whirl stands on: water, fire, snow or ice, sand, or other ground (earth, grass, rock). The one held: from
  // what the simulation reports at the aim; one that walks by itself: from what it reports at that whirl (powers.watch,
  // the third spot asked about). (Round 2 added snow, 3, and earth, 4: a whirl on the snow was drawn tan as sand.)
  const pr = engine.sim.probe;
  if (engine.sim.probeReady) {
    const onAim = whirlAimWas = whirlGround(pr, 16, whirlAimWas), onWatch = whirlWatchWas = whirlGround(pr, 32, whirlWatchWas);
    scene.whirlOn[0] = held0 ? onAim : onWatch; scene.whirlOn[3] = held1 ? onAim : onWatch;
  }
  // how much cloud hangs over each of the wind power's whirls, 0..1 (a Tornado reaches up to it only there: devils.js).
  // From the seeds the clouds are drawn from (airaim.js inCloud): the share of five points 60 m above the base, over
  // the whirl and 0.8 of its reach to each side (about where its widened top would meet the cloud), that lie in a
  // cloud; eased over a second or so as a cloud drifts over or away. (Round 2's review: under a clear sky the funnel
  // flared out into the blue. A seed's dome is wider than the cloud drawn in it, so one point over the middle still
  // said "cloud" beside a small heap, and the top flared out next to it on the rig.) Two whirls, at most ten looks at
  // nine seeds each a frame, no garbage.
  { const seeds = engine.cloudSeeds, wp = engine.worldPos, dr = engine.cloudDrift, by = engine.cloudBaseHere || 0, rf = scene.whirlRoof;
    const ox = (dr ? dr[0] : 0) - (wp ? wp[0] : 0), oz = (dr ? dr[1] : 0) - (wp ? wp[1] : 0);
    for (let q = 0; q < 2; q++) {
      const o = q * 12, R = 0.8 * Math.min(sd[o + 2], 400); let over = 0;
      if (seeds && by > 0 && sd[o + 3] > 0) for (let k = 0; k < 5; k++) {
        const dx = k === 1 ? R : k === 2 ? -R : 0, dz = k === 3 ? R : k === 4 ? -R : 0;
        if (inCloud(seeds, engine.cloudBase, ox, oz, sd[o] + dx, by + 60, sd[o + 1] + dz)) over += 0.2;
      }
      rf[q * 3] += (over - rf[q * 3]) * Math.min(1, dt * 1.5);
    } }
  // a whirl standing on a fire draws the flames into itself and becomes a fire whirl: tighter and faster (from the
  // brush's own size and speed, set afresh above each frame, so it does not grow frame on frame; a whirl as wide as a
  // storm is not drawn into one fire; a tornado already faster than a fire whirl's 60 m/s keeps its speed)
  if (!forced.whirl) for (let q = 0; q < 2; q++) { const o = q * 12; if (scene.whirlOn[q * 3] === 2 && sd[o + 3] > 0 && sd[o + 2] < 100) { sd[o + 2] *= 0.75; sd[o + 3] = Math.min(sd[o + 3] * 1.35, Math.max(60, sd[o + 3])); } }
  // the black hole, for the simulation (x, z, reach, pull | radius of no return, height, how far through, depth it leaves)
  // and for the picture (x, y, z, pull | radius of no return, reach, how far through, its last flash)
  const h = forced.hole || powers.hole, wh = world.hole, sh = scene.hole;
  wh[0] = h.x; wh[1] = h.z; wh[2] = h.reach; wh[3] = h.pull; wh[4] = h.eventR; wh[5] = h.y; wh[6] = Math.min(1, h.age / (h.life || 7.5)); wh[7] = h.deep;
  sh[0] = h.x; sh[1] = h.y; sh[2] = h.z; sh[3] = h.pull; sh[4] = h.eventR; sh[5] = h.reach; sh[6] = wh[6]; sh[7] = h.flash;
}

let clock = () => performance.now();        // tests may replace the clock to run the benchmark's script in fast motion

// The window the simulation holds moves a step through the world once the player is more than a step from its
// middle and the tiles coming in are built: on one frame the slow part (springs and plants sorted for the window
// as it will be), over the next frames the window's arrays and strips as they will be (AHEAD_MS of page work a
// frame, about 20-40 frames on the phone), then the move itself; everything held in window coordinates then moves
// the other way. What the player changed in the pieces about to leave is copied out last, a frame or two before the
// move, so nothing done in the frames before is lost; and the move is never on a frame that did work ahead.
function followWindow() {
  const AHEAD_MS = 2;
  stream.update(player.x, player.z);
  if (stream.error) { events.mark('tiles: ' + String(stream.error).slice(0, 120)); stream.error = null; }
  // (the GPU's time over the last move's copies arrives a few frames after it, where the device can time it)
  const sim = engine.sim;
  if (sim.moveCopySeq !== followWindow.copySeq) {
    followWindow.copySeq = sim.moveCopySeq;
    if (sim.moveCopySeq) events.mark(`move copies: ${sim.moveCopyMs[0].toFixed(1)} ms shifted, ${sim.moveCopyMs[1].toFixed(1)} ms back`);
  }
  const [wx, wz] = stream.wanted(player.x, player.z);
  if (wx === stream.x0 && wz === stream.z0) return;
  if (!stream.ready(wx, wz)) return;
  const pre = stream.prepared;
  if (!pre || pre.x0 !== wx || pre.z0 !== wz || pre.from !== map.plants) {
    stream.prepare(map,wx,wz,phonePace && params.get('plantprep')!=='0');
    return;
  }
  // (then, a couple of ms a frame, the window's arrays as they will be, and what the fields' strips coming in will
  // hold: the move frame itself then only swaps the arrays and writes the strips; once both are done, a call costs
  // nothing. The frame that finishes them does not move as well.)
  const key = stream.x0 + ',' + stream.z0 + '>' + wx + ',' + wz, until = performance.now() + AHEAD_MS;
  if (!stream.ahead(map, wx, wz, until) ||
      (phonePace && params.get('plantprep')!=='0' && params.get('indexprep')!=='0' && !engine.plants.prepareReload(pre.plants,until)) ||
      !engine.sim.shiftAhead(stream.next, wx - stream.x0, wz - stream.z0, until)) { followWindow.ahead = null; return; }
  if (followWindow.ahead !== key) { followWindow.ahead = key; return; }
  // (what the player changed in the pieces about to leave is copied out: a frame or two)
  if (!engine.sim.keepReady(wx, wz)) return;
  const t = performance.now();
  const [dx, dz] = stream.move(map, wx, wz);
  map.world.x0 = stream.x0; map.world.z0 = stream.z0;
  engine.shift(dx, dz);
  around.collision?.clear();
  impacts?.sync();
  player.x -= dx; player.z -= dz;
  camera.shift(dx, dz); powers.shift(dx, dz);
  magic?.shift(dx, dz);
  for (const v of devils) { v.x -= dx; v.z -= dz; }
  if (bench) bench.shift(dx, dz);
  if (folk) folk.shift(dx, dz);
  solids?.shift();
  for (let i = 0; i < 4; i++) { world.whirls[i * 4] -= dx; world.whirls[i * 4 + 1] -= dz; }
  world.splashes.shift(dx, dz);
  const move=`${(performance.now()-t).toFixed(1)} ms total, sim ${engine.shiftSimMs.toFixed(1)} ms, plants ${engine.shiftPlantsMs.toFixed(1)} ms`;
  events.mark(`the window moved to ${stream.x0}, ${stream.z0} (${move})`);
  if(bench?.running && (phoneSuite || params.get('bench')==='flow'))bench.note('window move · '+move);
}
function showGrain(a){
  camera.inspectGround(a.x,a.y,a.z,.0254,1.25,canvas.clientWidth/Math.max(1,canvas.clientHeight));
}
function closeGrain(){
  if(grainView){camera.near=grainView.near;grainView=null;}
}
function frame(t, interval) {
  if (!playing || paused || document.hidden) return;
  // Retry on the next refresh. Keep elapsed time so late frames still
  // count toward the governor, the phone benchmark and movement.
  if (gpu.readback?.busy || engine.queueFull) return false;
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
    // (a flight scene flies itself: the pilot takes over the driver's thumbs)
    const seg = bench.script[bench.segIndex];
    bench.combat?.drive(bench,dt,input,player,camera,map,magic);
    if (seg && seg.fly && input !== touch) { if (!pilot || pilot.seg !== seg) pilot = new FlightPilot(seg); pilot.drive(bench.elapsed - bench.segStart, dt, input, player, camera); }
  }
  const sim = engine.sim, pr = sim.probe;
  if (sim.coverFresh) { sim.coverFresh = false; map.setLive(sim.cover, sim.coverN); }
  if (sim.probeReady) {
    around.solid = sword.floorAt(player.x, player.z, pr[0], false); around.water = pr[1]; around.ice = pr[2]; around.windX = pr[4]; around.windZ = pr[5]; lifted.gravity = pr[6];
    around.pullX = pr[8]; lifted.up = pr[9]; around.pullZ = pr[10];
    // the water's current where the player is (m/s), and the push of a ring of force running past (0..1 or so)
    around.flowX = clamp(pr[56] || 0, -20, 20); around.flowZ = clamp(pr[57] || 0, -20, 20);
    around.shockX = clamp(pr[58] || 0, -2, 2); around.shockZ = clamp(pr[59] || 0, -2, 2);
  } else { around.solid = sword.floorAt(player.x, player.z, map.solidAt(player.x, player.z), false); around.water = 0; around.flowX = around.flowZ = around.shockX = around.shockZ = 0; }
  around.snow = sim.probeReady ? pr[13] : 0; around.sand = sim.probeReady ? pr[12] : 0;
  if(around.collision){
    around.collision.update(player.x,player.z); around.collision.frames++;
    around.solid=around.floorAt(player.x,player.z);
  }
  if (movement && sword.count) {
    around.slopeX = (heightAt(player.x+.7,player.z)-heightAt(player.x-.7,player.z))/1.4;
    around.slopeZ = (heightAt(player.x,player.z+.7)-heightAt(player.x,player.z-.7))/1.4;
  } else {
    around.slopeX = (map.solidAt(player.x + 0.7, player.z) - map.solidAt(player.x - 0.7, player.z)) / 1.4;
    around.slopeZ = (map.solidAt(player.x, player.z + 0.7) - map.solidAt(player.x, player.z - 0.7)) / 1.4;
  }
  // The lift has a ceiling: from 18 m to 28 m above the ground what lifts the player (light gravity, a whirl's
  // updraft) fades away, and the air there slows their rise and fall, so they come to float near the top instead of
  // flying off into the sky
  { const high = smoothstep(18, 28, player.y - around.solid), g = lifted.gravity, up = lifted.up;
    around.gravity = g < 1 ? g + (1 - g) * high : g;
    around.pullY = up > 0 ? up * (1 - high) : up;
    // (a flyer's own flight steadies them there; this is for those carried up)
    if (!player.flying && (g < 1 || up > 0) && high > 0) player.vy *= Math.exp(-2.5 * high * dt); }
  const wasFlying = player.flying, previousY=player.y;
  around.thermal=0;
  if (wasFlying && engine.aaa.valley) engine.aaa.valley.flight(player,around,world,engine.worldPos);
  // (while the camera is still on the far side of a doorway the player has gone through, the stick works the way
  // the camera looks carried through the doorway)
  player.update(dt, input, camera.yaw + (camVia >= 0 ? powers.portalCarry(camVia, 0, 0, 0, 0, 0).turn : 0), around, camera.pitch);
  if(impacts?.strata.visible.length)impacts.strata.ceiling(player,previousY);
  // a plunge into water from a jump, a fall or a dive in flight: a splash where the player went in (game/splash.js)
  world.splashes.step(dt);
  if (player.inWater > 0.05 && plungeIn <= 0.05 && plungeVy < -3) world.splashes.add(player.x, player.z, -plungeVy, 1);
  plungeIn = player.inWater; plungeVy = player.vy;
  if (player.flying !== wasFlying) {
    events.mark(player.flying ? 'take off' : 'stop flying');
    if (player.flying && !flown && !bench) { flown = true; shell.toast('Flying · the stick goes where you look · hold jump to rise · tap the wing again to fly 6x faster', 6000); }
  }
  if (player.fast !== frame.fast) { frame.fast = player.fast; if (player.fast && !bench) { events.mark('fast flight'); shell.toast('Fast flight · 6x · tap the wing again to land', 3500); } }
  touch.setFlying(player.flying, player.fast);
  // standing houses are solid
  if (folk) { const [ox, oz] = folk.pushOut(player.x, player.z, player.y); if (ox || oz) { player.x += ox; player.z += oz; } }
  // and so are the trunks of trees, up to where they branch (fast flight brushes past: it would only stutter)
  if (solids && !player.fast && !sword.dash.on && solids.trunks(map, player.x, player.z, player.y, 0.3)) {
    const [ox, oz] = solids.out, l = Math.hypot(ox, oz) || 1, into = (player.vx * ox + player.vz * oz) / l;
    player.x += ox; player.z += oz;
    if (into < 0) { player.vx -= into * ox / l; player.vz -= into * oz / l; }
  }
  // and inside a cut, its walls
  if (sword.count && sword.pushOut(player.x, player.z, player.y, 0.35)) { player.x += sword.push[0]; player.z += sword.push[1]; }
  // A world: the window the simulation holds follows the player.
  pageW.fill(0); const tWin = performance.now(); if (stream) followWindow(); pageW[0] = performance.now() - tWin;
  // The rim of the map (of a world: of the world) is a wall of storm: the air closes in and the wind there pushes
  // back, harder the further out.
  const edge = player.stormWall(dt, map.size, EDGE, stream ? [-stream.x0, -stream.z0, WORLD - stream.x0, WORLD - stream.z0] : null);
  // (should the builders fall behind a fast flyer, the window's own edge holds them until it catches up)
  if (stream && !map.inside(player.x, player.z, 160)) { player.x = Math.max(160, Math.min(map.size - 160, player.x)); player.z = Math.max(160, Math.min(map.size - 160, player.z)); }
  // dust in the air around the eye: a storm raised by the wind, or the wall at the rim
  const dust = Math.max(edge * 0.9, sim.probeReady ? Math.min(0.75, pr[51] / 40) : 0);
  stormSeen += (dust - stormSeen) * Math.min(1, dt * 2.5); scene.storm = stormSeen;
  camera.shake = Math.max(powers.shake, hurtSeen * 0.6, sword.cam[2]);
  camera.fovScale = sword.cam[0]; camera.pull = sword.cam[1];
  // (the Space power's bend: the eye keeps clear of the ground as it is drawn, and aims at it, except while the bend
  // itself is being cast; see camera.js)
  camera.bendP = powers.bends.length && bendParams(powers.bends[0], BEND_P) ? BEND_P : null; camera.bendAim = powers._hold !== 'bend';
  // (with the Space power chosen the aim looks as far as the eye does: a bend can be cast to anywhere in sight)
  camera.farAim = input.sel === SPACE && !input.sword;
  if(grainView && (input.lookDX||input.lookDY||input.moveX||input.moveY||input.jumpPressed||input.flyPressed||input.cast.pressed))closeGrain();
  if(grainView)showGrain(grainView);
  else camera.update(dt, input.lookDX, input.lookDY, camVia >= 0 ? viaPlayer() : player, canvas.clientWidth / Math.max(1, canvas.clientHeight), heightAt);
  // the aim in the air beside the ground aim: a cloud the middle of the picture meets (nearer than the ground), or,
  // looking up at open sky, the clouds' base (game/airaim.js; the drawn clouds' seeds, their drift and the window)
  { const a = camera.aim, wp = engine.worldPos, dr = engine.cloudDrift;
    airAim(engine.cloudSeeds, engine.cloudBand, engine.cloudBase, (dr ? dr[0] : 0) - (wp ? wp[0] : 0), (dr ? dr[1] : 0) - (wp ? wp[1] : 0),
      camera.x, camera.y, camera.z, camera.dx, camera.dy, camera.dz, a.hit ? a.dist : Infinity, a.hit, airPoint); }
  // (the Sword aims at folk, houses, trunks and carved ground too)
  const spell = input.spell || '';
  const swordOn = !spell && (input.sel === SWORD || sword.held);
  if (swordOn || sword.count > 0 || sword.nEvents > 0 || sword.nFx > 0) engine.ensureSword();
  if (encounters.active) engine.ensureBoss();
  if (input.sel === SPACE || (world.portals && world.portals.length > 0)) engine.ensurePortals();
  if (world.waterBalls && world.waterBalls.length > 0) engine.ensureWaterBalls();
  sword.cloudBase = engine.cloudBaseHere ?? engine.cloudBase ?? Infinity;
  let hint = powers.update(dt, ordinaryInput(input), player, swordOn ? sword.aimAt(camera, map, folk, engine.plants) : camera.aim, camera.yaw, map.size, camera);
  if (magic && engine.bossDraw && (!bench || bench.combat)) {
    const combat = encounters.active;
    hint = magic.update(dt,input,player,camera,map,powers,folk,engine.plants) || hint;
    bench?.combat?.observe(magic);
    if (magic.warped) camera.snap(player);
    if (encounters.hit) hurtSeen = 1;
    if (combat || encounters.active) sound.encounter(encounters,player,camera);
    if (!bench) arcanaUI.update(spell, magic.cool[spell] || 0, magic.cool.guard, interval);
  }
  world.castKind = powers.active; world.castTap = powers.tapped; world.castCharge = powers.charge;
  impacts?.update(powers,dt);
  if (magic && (!bench || bench.combat) && (magic.pose>=0 || magic.tap>=0)) {
    world.castKind=magic.pose; world.castTap=magic.tap; world.castCharge=magic.charge;
  }
  if(scene.daylight){
    if(powers.light.change)scene.daylight.toggle();
    scene.daylight.update(dt);
  }
  scene.playerDt = dt;      // match Player.update, including frames that took longer than the world step
  // GPU completion includes earlier queued frames. Measure this frame's
  // actual work for particle and sky budgets when timestamps are available.
  scene.workSeconds = (swarm && stat.busy.count ? stat.busy.last() : stat.lastTotal) * .001;
  scene.frameTarget = pacer.target * .001;
  scene.lateAt = lateThreshold(pacer.target,pacer.refresh) * .001;
  cloudPush.update(dt, powers, world, engine, camera, MIST, player);     // (what the clouds are pushed by this frame: right after the powers)
  world.skyMist = !!powers._sky && powers.active === 6;      // (the Mist aimed at the sky: its sky brush is a gather's, and breeds cloud; engine._cloudEdits)
  // (the aim in the air, marked: a ring of the Sword's light lying level at the point, as wide as the power's area; the
  // Sword's light pipeline, made at load, draws it, so nothing new is made)
  if (!spell && airPoint.on && sword._fxNow) sword._fxNow(FX_RING, 0.3, swordOn ? 2 : 1, 1.5, airPoint.x, airPoint.y, airPoint.z, Math.max(8, Math.min(400, powers.reticle.r || 30)), 0, 0);
  // (the meter fills to 100 % and stops, for every power)
  if (spell) touch.setCharge(magic.charge);
  else if (input.sel === SWORD) touch.setSwordMeter(sword.meter); else touch.setCharge(powers.charge);
  touch.swordBusy = sword.busy();
  // the Iaido dash carries the player along its path (up to 300 m, in 0.15 s and a second more for every 800 m), feet on
  // the ground, through anything
  if (sword.dash.on || dashWas) {
    const D = sword.dash, k = sword.dash.on ? Math.min(1, D.t / D.T) : 1, x = D.x0 + (D.x1 - D.x0) * k, z = D.z0 + (D.z1 - D.z0) * k;
    player.x = x; player.z = z; player.y = Math.max(player.y, sword.floorAt(x, z, map.solidAt(x, z), true)); player.vx = player.vz = 0;
    dashWas = sword.dash.on;
  }
  // the Sword's sounds this frame, its flash, and the hints of its first three uses
  for (let k = 0; k < sword.nSounds; k++) sound.sword(sword.sounds[k].what, sword.sounds[k].power);
  if (sword.used >= 0 && swordHints[sword.used] < 3) { swordHints[sword.used]++; try { localStorage.setItem('swordHints', JSON.stringify(swordHints)); } catch (e) { /* private window */ } }
  // (time bent over a wide area turns the world's one clock too: the weather, the waves over grass and water, what
  // the picture sways and ripples by, the clouds' drift; see Powers._clock)
  // (what the picture and the simulation animate by the clock goes no faster than three times, or a flicker of 13
  // turns a second would be drawn at 30 frames a second as something else; the weather and the drifts go the whole way)
  const pace = powers.clock.pace, shownPace = Math.max(-1.5, Math.min(3, pace)); world.pace = pace; scene.pace = shownPace;
  turnWeather(dt * pace);
  updateWhirls(dt);
  // (the black hole says how it is led, until the player has led one)
  if (powers.hole.born) { if (powers.found.has('steer') || bench) shell.toast('Black hole', 1800); else shell.toast('Black hole — keep holding and it follows your aim', 3600); events.mark('black hole'); }
  // the mark on the ground: where the power will act, how wide, which way (lit up while casting or just after a change)
  const rt = powers.reticle, rv = scene.reticle;
  rv[0] = rt.x; rv[1] = rt.z; rv[2] = rt.r; rv[3] = touch.enabled || bench ? rt.kind : 0;
  if(phoneSuite && (bench?.combat || bench?.script[bench.segIndex]?.hover>=200))rv[3]=0;
  rv[4] = rt.dx; rv[5] = rt.dz; rv[6] = rt.arrow; rv[7] = Math.max(rt.glow, t0 - (input.sizeChangedAt || -1e9) < 1600 ? 0.6 : 0);
  // a word on what was just chosen
  if (spell) { rv[3] = rv[7] = 0; lastChange = input.sizeChangedAt; }
  else if (input.sizeChangedAt !== lastChange && input.sizeChangedAt > 0) {
    lastChange = input.sizeChangedAt;
    if (input.sel === SWORD) {
      const R = input.realm || 1, A = input.ability || 0, u = (R - 1) * 5 + A;
      shell.toast('Sword · ' + ABILITY_NAMES[R - 1][A] + ' · ' + swordSlider(R, A, input.area).short + (swordHints[u] < 3 && !bench ? ' — ' + SWORD_HINTS[R - 1][A] : ''), swordHints[u] < 3 ? 4200 : 1400);
    } else {
      // (a power just chosen says in one line what is new for it, and how the pad reaches it: see newsFor)
      const tip = input.sel !== newsSel && !bench ? newsFor(input.sel) : '';
      const name=input.sel===LIGHT && input.lightMode ? lightModes[input.lightMode]+' · local sky' : NAMES[input.sel];
      shell.toast(input.sel===LIGHT && input.lightMode===3 ? 'Cast to clear the local sky' : name + ' · ' + sizeLabel(input.area, input.sel) + (tip ? ' — ' + tip : ''), tip ? 5200 : 1100);
    }
    newsSel = input.sel;
  }
  // (and a power cast without having been chosen in this visit, as the one the game opens with: at its first press)
  else if (input.cast.pressed && input.sel !== SWORD && !bench) { const tip = newsFor(input.sel); if (tip) shell.toast(NAMES[input.sel] + ' — ' + tip, 5200); }
  // (the line under the aim: what is being cast, the ability a gesture reached by its own name)
  const said = hint;
  if (said !== lastSaid) { lastSaid = said; shell.hint(said); }
  if (hint !== lastHint) { lastHint = hint; if (hint && !seenForms.has(hint)) { seenForms.add(hint); events.mark('first use: ' + hint); } }
  world.sky.rainCall = powers.sky.rain; world.sky.rainX = powers.sky.rainX; world.sky.rainZ = powers.sky.rainZ; world.sky.rainRadius = powers.sky.radius || 90;
  // space: a blink carries the player to where they aimed; walking (or falling) into the way in brings them out of
  // the way out. Either way they keep going as they were going (player.place stops them: their speed is put back)
  const moveTo = (x, z, how, y) => {
    camVia = -1; camera.wallK = -1;        // (a blink ends the camera's following through a doorway: it is snapped to the player below)
    x = Math.max(8, Math.min(map.size - 8, x)); z = Math.max(8, Math.min(map.size - 8, z));
    if (!leap.how) { leap.how = how; leap.x = player.x; leap.y = player.y; leap.z = player.z; }   // (a blink into a portal: the first leap, from where they stood)
    const vx = player.vx, vy = player.vy, vz = player.vz, flying = player.flying;
    player.place(x, map.solidAt(x, z), z, player.yaw); player.vx = vx; player.vy = vy; player.vz = vz;
    if (flying) { player.flying = true; player.onGround = false; }       // (a flyer keeps flying)
    // (a blink to a point in the air: there, flying)
    if (y !== undefined && y > player.y + 3) { player.flying = true; player.onGround = false; player.y = y; player.vy = 0; }
    camera.snap(player); engine.sim.jumpTo(x, z); sound.whoosh(1);
  };
  if (powers.blink) { moveTo(powers.blink.x, powers.blink.z, 'blink', powers.blink.y); events.mark('blink'); }
  // a fall of 8 m into the Sword's open rift: out at its far end, 10 m above the ground there
  { const out = sword.riftFall(player.x, player.y, player.z); if (out) { moveTo(out[0], out[1], 'portal'); player.y = map.solidAt(player.x, player.z) + 10; player.onGround = false; events.mark('through the rift'); } }
  portalWait = Math.max(0, portalWait - dt);
  portalPassage(dt);
  // what the newer powers show: bolts, mist (and the height of its floors: the ground, or as high as the lift has
  // carried it), a bolt's flash, the holes of space; and what is heard of them
  fx.bolts = powers.bolts; fx.bolts2 = powers.bolts2; fx.boltx = powers.boltx; fx.orb = powers.orbF; fx.fogs = powers.fogs; fx.flash = powers.flash;
  world.fogs = powers.fogs; world.fogRise = powers.fogRise; world.portals = powers.portals; world.bends = powers.bends;
  const fgs = powers.fogs, rise = powers.fogRise; fx.anyFog = 0;
  // (a puff of steam has STEAM_TAG added to its floor, which the shader takes off again: it is drawn white, not in the
  // mist's colour, wgsl/common.js fogBanks)
  const stm = powers.fogSteam;
  for (let i = 0; i < 8; i++) { const on = fgs[i * 4 + 3] > 0; fx.fogY[i] = on ? map.solidAt(fgs[i * 4], fgs[i * 4 + 1]) + (rise ? rise[i] : 0) + (stm && stm[i] ? STEAM_TAG : 0) : 0; if (on) fx.anyFog = 1; }
  // (mist over a wide area: banks of fog, drawn as a blanket over the ground; and time bent wide, for the sky's look)
  world.fogWide = powers.wide;
  if (powers.wideFog(fx.mist, camera.x, camera.y, camera.z, heightAt, dt)) fx.anyFog = 1;
  { const pt = powers.portals, o = fx.portals; o.fill(0);
    if (pt && pt[3] > 0) {
      const open = Math.min(1, pt[3]), r = pt[2] * (0.25 + 0.75 * open);
      o[0] = pt[0]; o[1] = pt[10]; o[2] = pt[1]; o[3] = r;
      if (pt[7] > 0) { o[4] = pt[4]; o[5] = pt[11]; o[6] = pt[5]; o[7] = r; }
      fx.portalYaw[0] = pt[8]; fx.portalYaw[1] = pt[9];
    }
    fx.linked = pt && pt[7] > 0 ? 1 : 0; }
  fx.streaks = powers.bolts[3] + powers.bolts[7] + powers.bolts[11] + powers.bolts[15] + fx.portals[3] + powers.orbF[3] > 0;
  try { for (const t of powers.thunder) sound.thunder(Math.hypot(t.x - player.x, t.z - player.z), t.power, t.roll); } catch (err) { if (!soundErr) { soundErr = true; console.warn('sound:', err); } }
  // feet: a print each time one comes down, and a stir when wading
  const stepNo = Math.floor(player.stride / 0.72);
  const side = (stepNo & 1) ? 0.11 : -0.11, cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
  world.footX = player.x + cy * side; world.footZ = player.z + sy * side;
  world.footDown = (stepNo !== lastStep && player.onGround) ? 1 : (player.landed > 0 ? 1 : 0); lastStep = stepNo;
  world.wade = player.inWater > 0.05 ? Math.min(1, player.speed / 3) : 0;
  // flying (or high in the air after it), the feet touch nothing: no prints, no stir, no grass pushed aside
  if (player.flying || player.y - around.solid > 2) { world.footX = world.footZ = -1e4; world.footDown = 0; world.wade = 0; }
  // what is heard: the surroundings as the simulation reports them
  if (sim.probeReady) {
    heard.wind = Math.max(Math.hypot(pr[4], pr[5]), player.flying ? (player.airSpeed || 0) * 0.6 : 0);   // (flying fast, the air rushes past)
    heard.fire = pr[48]; heard.water = pr[49]; heard.slide = pr[50]; heard.storm = pr[51]; heard.rain = pr[52]; heard.boil = pr[53];
    for (let i = 0; i < 4; i++) { heard.held[i] = powers.active === i && powers.charge > 0 ? Math.max(0.05, powers.charge) : 0; heard.forms[i] = powers.active === i ? powers.form : ''; }
    if (powers.active === 4 && powers.charge > 0) heard.held[0] = 0.4 * powers.charge;          // ice: a thin hiss of cold air
    // (a gather that has built past its full strength hums louder and deeper: `might`; the black hole is its far end)
    heard.might = powers.active === 3 ? powers.might : 0;
    heard.over = powers.active === 0 && powers.ability === 'tornado' ? powers.charge : 0;          // (a tornado spun up in the hand roars lower than a whirl)
    if (powers.hole.on) { heard.held[3] = Math.max(heard.held[3], powers.hole.pull); heard.forms[3] = 'Gather'; heard.might = Math.max(heard.might, powers.hole.pull); }
    // (the sound must never stop the game: an error in it is written to the console once and the frame goes on)
    try {
      if (powers.tapped >= 0) sound.tap(powers.tapped);
      sound.update(heard);
      if (world.footDown) sound.footstep(pr[1] > 0.04 ? 'water' : pr[13] > 0.03 ? 'snow' : pr[14] > 0.01 ? 'leaves' : pr[12] > 0.05 ? 'sand' : pr[7] > 0.5 ? 'wet' : 'ground', player.landed > 0 ? 1 : Math.min(1, player.speed / 6));
    } catch (err) { if (!soundErr) { soundErr = true; console.warn('sound:', err); } }
  }
  input.take(t0);
  if (input !== touch) input.flyPressed = false;          // (the benchmark's driver does not clear this itself)
  sim.probePoints[0] = player.x; sim.probePoints[1] = player.z; sim.probePoints[2] = camera.aim.x; sim.probePoints[3] = camera.aim.z;
  // (the third spot the simulation is asked about: the one the powers watch, a whirl walking by itself; and what it
  // says of the aim and of that spot, for the powers: water, heat, fire)
  { const w = powers.watch, a = powers.aimIs; sim.probePoints[4] = w.on ? w.x : player.x; sim.probePoints[5] = w.on ? w.z : player.z;
    if (sim.probeReady) { a.water = pr[17]; a.heat = pr[19]; a.fire = pr[27]; w.water = pr[33]; w.heat = pr[35]; w.fire = pr[43]; } }

  // the people and animals: they feel the powers, perceive what the player does (their flight and their casts from
  // the player and the powers; a leap through space told here) and answer; blows that reach the player knock them back
  if (folk) {
    const tFolk = performance.now(); folk.update({ dt, player, cam: camera, powers, sim: engine.sim, world, leap }); pageW[1] = performance.now() - tFolk;
    // (a new fog bank up to 400 m across: those near where it was cast (a sent one rolls in there) stop and puzzle at
    // it, once; wider is weather. Strange only,
    // never the player's doing: harm 0 and not from the player's body, so nobody blames the player for it)
    if (powers.bankNo !== bankSeen) { bankSeen = powers.bankNo; const p = powers.bankNew; if (p && p.r <= 400) { bankWhat.x = powers.reticle.x; bankWhat.z = powers.reticle.z; bankWhat.r = Math.min(p.r, 60); folk.happened(bankWhat); } }   // (the folk take anything wider than 60 m as weather and skip it: they puzzle at the part near the cast)
    for (const h of folk.hits) {
      player.vx += h.x * h.push; player.vz += h.z * h.push;
      if (!player.flying) { player.vy = Math.max(player.vy, h.up); player.onGround = false; }
      hurtSeen = Math.min(1, hurtSeen + h.hurt);
      sound.thud(); events.mark('hit by ' + h.what);
    }
    for (const t of folk.news) shell.toast(t, t.length > 40 ? 4200 : 2600);
    const tFill = performance.now(); folk.fill(engine.folk, camera); pageW[2] = performance.now() - tFill;
  }
  leap.how = '';
  hurtSeen = Math.max(0, hurtSeen - dt * 1.4); scene.hurt = hurtSeen;
  scene.dt = 1 / 30; world.dt = 1 / 30; world.time = Math.max(0, world.time + world.dt * shownPace); world.sunDir = scene.sky.sunDir;
  hazeFloor.update(scene.sky, heightAt, camera.x, camera.z, dt);
  if (traceFrames) traceMark('Biomesss encode start');
  const tEng = performance.now(); engine.frame(scene); { const m = engine.pageMarks; if (m && m[0] >= tEng) { pageW[3] = m[1] - m[0]; pageW[4] = m[2] - m[1]; pageW[5] = m[3] - m[2]; pageW[6] = performance.now() - m[3]; } }

  const js = performance.now() - real0;
  if (traceFrames) traceMark('Biomesss submitted');
  stat.interval.push(interval); stat.js.push(js);
  if (interval > lateThreshold(pacer.target,pacer.refresh) && stat.frames > 10) stat.late++;
  const tGov = performance.now(); governor.update(interval, js, Math.max(stat.lastTotal, js), pacer.refresh); pageW[7] = performance.now() - tGov;
  if (bench && bench.running) {
    benchIdx[engine.frameNo & 63] = bench.record(interval, js, engine.megapixels(), events, t0, engine.sim.seeThrough, pageW);
    if (phoneSuite) {
      phoneSuite.observe(bench,player,powers);
      const label=phoneSuite.progress(bench);
      if(label) shell.phoneProgress(label);
    } else if ((stat.frames % 30) === 0) { const e = bench.elapsed, d = bench.duration, mm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; shell.hint(`measuring ${mm(e)} of about ${mm(d)}`); }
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
// kind: 'full' (ten minutes), 'check' (a few minutes, no ladder), 'costs' (about five and a half minutes: what each part costs,
// quality held still), 'quick' (seconds, for trying the benchmark itself)
const PART_NAMES = { terrain: 'the land (plants and flowers go with it)', farLand: 'far land (beyond the window)', trees: 'trees', groves: 'far groves', plants: 'plants (all, trees too)',
  lamp: 'Light drawing only (same simulation)',
  flowers: 'flowers and grass squares', folkNear: 'folk and houses near', folkFar: 'villages afar', sky: 'sky', clouds: 'clouds (march and history)', particles: 'particles', rest: 'resting tiles (sim; negative: it saves)',
  leafCards: 'leaf cards, bushes, ferns (the land behind them shows instead)', farTrees: 'trees from afar (one card each)', treeShadows: "the trees' shadows" };
async function startBenchmark(kind) {
  if (kind!=='all') return runBenchmark(kind);
  if (phoneSuite) return;
  window.__benchReport = null;
  phoneSuite = new PhoneSuite();
  if (glMode) {
    endPhoneSuite('The phone check needs WebGPU. Open the test in a WebGPU browser. WebGL2 exploration is still available.');
    return;
  }
  await runBenchmark('flow',phoneSuite).catch(problem);
}
async function runBenchmark(kind, suite=null) {
  if (glMode) {shell.toast('The simulation benchmark requires WebGPU.',4000);return;}
  if (kind === true) kind = 'quick'; else if (!kind) kind = 'full';
  const quick = kind === 'quick', costs = kind === 'costs', flow = kind === 'flow';
  // the quick check and the Costs run go where the work is: the newest place (the full benchmark stays on the test ground for now)
  const where = suite?.leg.place || params.get('benchplace') || params.get('place') || (kind === 'check' || costs || flow ? 'prairie' : 'test');
  if(suite){
    shell.phoneProgress(suite.title);
    camera.pitch=.22; camera.fly=player.flyBlend=0; camera._level=0;
    camera._d=camera.dist; pilot=null; stormSeen=0;
    world.whirls.fill(0); scene.whirlOn.fill(0);
    for(const [i,v] of devils.entries()){v.life=0;v.wait=i?16:5;}
    frameStart.fill(0);
  }
  if(suite?.leg.combat){
    // The Prairie arena reuses the loaded terrain. Exclude cleanup and
    // GPU upload time from the next frame, just as for a map change.
    if(!magic || !engine.bossDraw || !engine.arcanaDraw){
      suite.issue='Combat unavailable on this device';
      suite.done+=suite.leg.script.reduce((t,s)=>t+s.dur,0);
      suite.index++;
      return runBenchmark('flow',suite);
    }
    impacts?.sync('reset');
    powers.reset(); engine.endStorms(); engine.sim.reset(); engine.wake?.reset();
    engine.flowers.clearGrown(); engine.resetSky();
    await gpu.device.queue.onSubmittedWorkDone();
    if(suite!==phoneSuite)return;
    playing=true; paused=false; pacer.start(frame);
  }else{
    await play(kind === 'full' ? 'test' : where);
    if(suite && suite!==phoneSuite)return;
  }
  if (glMode) return;
  if (!playing) return;
  if(suite){
    benchIdx.fill(-1); frameStart.fill(0);
    stat.total.clear(); stat.interval.clear(); stat.busy.clear(); stat.js.clear();
    stat.frames=stat.late=0; stat.lastTotal=20;
    shell.loaded(); shell.inGame(true);
  }
  touch.setEnabled(false);
  magic?.reset(); arcanaUI?.enter(null);
  // (the governor knows a benchmark is on: it remembers no levels from it; the full benchmark starts from the defaults)
  governor.benching = true;
  if (kind === 'full') governor.resetLevels?.();
  // The Costs run times the parts at the phone's own quality: the levels the governor last settled on in this place
  // (loaded now, before the benchmark flag stops it loading them), or else the levels it finds in a first 15 s at the
  // ground spot. Quality is then held still from the first block on (levels kept, nothing forced).
  const freezeQuality = on => { governor.enabled = !on && !params.has('nogov'); };
  let costsSettle = 0, qualityFrom = '';
  if (costs) {
    if (params.has('nogov')) qualityFrom = 'fixed by ?nogov (the starting levels)';
    else {
      governor.benching = false; governor.enabled = true;
      if (governor.loadLevels && map.meta.id) governor.place = map.meta.id;
      const loaded = governor.loadLevels?.();
      // (loadLevels keeps each knob within 3 steps of its default, a guard for play; to measure, the exact levels)
      if (loaded) try { const saved = JSON.parse(governor.storage.getItem(governor._key())); for (const k of governor.knobs) { const v = saved[k.name]; if (Number.isInteger(v) && v >= 0 && v < k.levels) governor.force(k.name, v); } } catch (e) { /* as loaded */ }
      governor.benching = true;
      if (loaded) qualityFrom = `remembered from the last visit to ${map.meta.id}`;
      else { costsSettle = 15; qualityFrom = `found by the governor in the first ${costsSettle} s at the ground spot (none remembered)`; }
    }
  }
  const names = engine.sim.stages.map(s => s.name).filter(n => n !== 'probe');
  engine.sim.peakCarried=engine.sim.peakDrawn=engine.sim.peakTufts=0;
  if(engine.skyBudget)engine.skyBudget.peak=engine.skyBudget.level;
  const drawParts = ['terrain', 'plants', 'figure', 'folk', 'sky', 'particles', 'clouds'];
  // Either optional test fills the fourth and final Costs slot.
  const testLight = lightPower && params.get('benchlight') === '1' && !params.has('benchsword');
  const script = suite ? suite.leg.script : flow ? flowScript(map.meta.id, lightPower, params.get('throws')==='1') :
    quick ? quickScript(+(params.get('benchsecs') || 12)) : kind === 'check' ? checkScript(map.meta.id) : costs ? costsScript(map.meta.id, { settle: costsSettle, light:testLight }) : testScript(+(params.get('benchsecs') || 600));
  if (!suite && params.has('benchsword')) script.push(...swordSegment([player.x, player.z], camera.yaw));
  const resKnob = governor.knob('resolution');
  let resKept = -1;
  bench = new Benchmark(script, {
    governor,
    ref: () => governor.ref ?? calibration.ref,
    freezeQuality,
    pictureInfo: () => `scene ${engine.renderW}x${engine.renderH}, canvas ${canvas.width}x${canvas.height}, CSS ${canvas.clientWidth}x${canvas.clientHeight}, ${engine.renderW === canvas.width && engine.renderH === canvas.height ? '1 to 1' : 'scaled'}, cloud rays ${engine.marchW}x${engine.marchH}, pace=${+phonePace} fastland=${+mobileLand} performance=${+performanceMode}` +
      (testLight && powers.light.power > 0 ? `, Light ${Math.round(100*powers.light.charge)}%, ${Math.hypot(powers.light.x-player.x,powers.light.z-player.z).toFixed(1)} m away, castshadow=${+(castShadow && !!engine.traveller)} spread=${+wideLight}` : ''),
    pictureSlot: engine.timer ? engine._tMain : -1,
    // the Costs run: a part's switch, whether a flight has got to where it holds, the steps of sharpness
    setCostPart: (name, on) => { if (name === 'rest') { if ('rest' in engine.sim) engine.sim.rest = on; } else engine.parts[name] = on; },
    cloudProbe: () => engine.cloudProbe(),
    ready: seg => !seg.fly || !!(pilot && pilot.seg === seg && pilot.holding),
    resLevels: RES_STEPS.length,
    setRes: l => {
      if (l >= 0) { if (resKept < 0) resKept = resKnob ? resKnob.level : engine.resLevel; governor.force('resolution', l); if (!resKnob) engine.setResolution(l); }
      else if (resKept >= 0) { governor.force('resolution', resKept); if (!resKnob) engine.setResolution(resKept); resKept = -1; }
    },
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
    teleport: (x, z, yaw) => {
      camVia = -1; camera.wallK = -1; powers.endStorms(); engine.endStorms();
      player.place(x, map.solidAt(x, z), z, yaw);
      const seg=bench.script[bench.segIndex];
      if(seg.hover){
        player.takeOff(); player.vy=0; player.y+=seg.hover; player.altitude=seg.hover;
        player.flyBlend=camera.fly=1; camera.pitch=seg.pitch; camera._level=0;
      }
      camera.yaw = yaw; camera.snap(player); camera._fx = undefined; engine.sim.jumpTo(x, z);
    },
    mark: label => events.mark(label),
    info: () => ({
      title: flow ? 'FLOW' : kind === 'check' ? 'QUICK CHECK' : costs ? 'COSTS' : 'BENCH', build: (window.BUILD ? window.BUILD.build + ' (' + window.BUILD.sha + ')' : '?'), target: pacer.target, refresh: pacer.refresh,
      ref: calibration.ref, unitRef: calibration.unit, cap: governor.cap,
      lines: [
        around.collision?.report() || 'terrain collision: legacy',
        'Particle pipeline · ' + engine.sim.particleRoute,
        ...(impacts ? [`Wild physics · cuts ${impacts.count} · fragments ${impacts.shards} · splashes ${impacts.splashes} · throw hits ${JSON.stringify(powers.massFlight.hits)}`] : []),
        ...(wildPhysics && engine.sim.grainFlow ? [`Grain motion · moving over 0.1 m/s ${engine.sim.powderMoving} · peak moving ${engine.sim.powderMovingPeak} · under force now ${engine.sim.powderHeld}`] : []),
        ...(flow ? [`Flow finish · ${Math.round(player.altitude)} m · ${engine.renderW}×${engine.renderH} scene · twilight ${(scene.sky.twilight||0).toFixed(2)}`,
          `Phone · plantprep=${+(phonePace && params.get('plantprep')!=='0')} startfit=${+(phonePace && params.get('startfit')!=='0')}`,
          `Pool recovery ${governor.phoneParticles?'on':'off'} · plant index ahead ${phonePace && params.get('plantprep')!=='0' && params.get('indexprep')!=='0'?'on':'off'}`] : []),
        'ua: ' + navigator.userAgent,
        `gpu: ${gpu.describe()}; WebGPU; picture format ${engine.hdrFormat}; canvas ${engine.cw}x${engine.ch}; page ${innerWidth}x${innerHeight} css, dpr ${devicePixelRatio}`,
        `screen: ${screenMode()}; GPU stopwatch ${engine.timer ? 'yes' : 'no'}`,
        `refresh ${(1000 / pacer.refresh).toFixed(1)} Hz, a frame every ${pacer.target.toFixed(1)} ms; map ${map.meta.id} ${map.n}x${map.n} cells of ${map.cell} m; particles up to ${engine.sim.powderPipeline ? engine.sim.particleSlots : engine.sim.maxParticles}; ground ${engine.aaa ? engine.aaa.groundPack : 'none'}`,
        `ground load: ${engine.aaa.groundStatus}, art packs ${engine.aaa.activeCount}/8, clouds ${engine.cloudPackBaked ? 'v' + engine.cloudNoise.packVer : 'procedural'}`,
        ...(map.meta.id === 'snow' ? [engine.aaa.pine?.canopy ? 'snow canopy v2' : engine.aaa.pine ? 'pine trial active' : 'standard pines'] : []),
        ...(fields ? [`Meadow · fields=1 rooted=${+rooted} wild=${+wild} sward=${+sward} shoots=${+(shoots && !!engine.aaa.shoots)} breeze=${+breeze} meadowtone=${engine.grass?.[3]||0} · flowers out to ${Math.round(engine.flowers?.fade||0)} m · tall heads ${Math.round(engine.flowers?.fade2||0)} m`] : []),
        ...(steadySky ? [`Clouds · smoothclouds=${+smoothClouds} classicclouds=${+classicClouds} skyfix=${+skyfix} balance=${+stillClouds} skyfit=${+skyFit}`] : []),
        ...(dawn ? [`Gather · carry=${+!!engine.sim.carryReady} packing=${+packing} grains=${+grains} · extra grains last sample ${engine.sim.census[0]}`] : []),
        ...(dawn ? [`Particle detail · dense=${+dense} selfgravity=${+!casterSafe}`] : []),
        ...(dense ? [`Peak carried · ${engine.sim.peakCarried} simulated · peak primary cards drawn ${engine.sim.peakDrawn} (all effects)`] : []),
        ...(engine.sim.powderPipeline ? [`Independent grains · limit ${engine.sim.particleSlots-engine.sim.maxParticles} · peak live ${engine.sim.powderPeak} · peak under force ${engine.sim.powderBound} · current ${engine.sim.powderAlive}${engine.sim.powderClock?' · 4 banks · 102400 points max · 30 s drift':''}`] : []),
        `Surfaces · fieldtexture=${+fieldTexture} housetone=${+houseTone}`,
        ...(engine.sim.powderPipeline && engine.sim.powderClock ? [`Grain shaders · shared Whirl heights ${+!!engine.sim.sharedWhirl} · skip transparent points ${+!!engine.trimGrains} · grainflow=${+!!engine.grainFlow} graincontact=${+(grainContact && !!engine.sim.grainFlow)}`] : []),
        ...(dense ? [`Gather and Whirl · swarm=${+swarm} surge=${+surge} fastcast=${+fastCast} flighttrails=${+flightTrails} sprigs=${+sprigs} · peak groups ${engine.sim.peakTufts} · ${FLECKS} flecks per texture${surge?' or '+SAND_FLECKS+' on sand':''} (shared motion)`] : []),
        ...(engine.skyBudget ? [`Cloud ray savings · peak level ${engine.skyBudget.peak}/2 · finish ${engine.skyBudget.level}/2`] : []),
        ...(engine.aaa.radiance ? ['Dawn · traced sun and bounce · 3 m home / 42 m world'] : []),
        ...(engine.aaa.valley ? [engine.aaa.valley.front ?
          'Moving fronts · fair and squall · 5/20/50/100/200/300 m' : 'Valley wind · fair and squall · 5/25/100/300 m'] : []),
        ...(engine.aaa.forestLight ? ['Forest light · 64 directions per tree'] : []),
        ...(engine.aaa.impBounds ? ['Distant trees · fitted to visible leaves'] : []),
        ...(engine.aaa.skyProfile ? ['Atmospheric scattering · dusk to moonlight'] : []),
        ...(engine.aaa.penumbra ? ['Penumbra files · '+engine.aaa.penumbra] : []),
        ...(dawn ? ['L4 lighting · '+(engine.aaa.colabLighting || 'previous')+' · natural grade '+(+engine.aaa.natural)] : []),
        ...(engine.aaa.corona ? [`Light · visual only · steady=${+steadySky} twilight=${+twilight}`] : []),
        ...(tempest || windProfile(map.meta.id) ? [
          `wind fit ${windProfile(map.meta.id)?'on':'off'}, fluids ${engine.aaa.fluidV2?'v2':engine.aaa.hasFluidFx?'v1':'off'} at ${engine.aaa.fxN}, wake ${engine.wake?.count||0}`
        ] : []),
        folk ? (c => `folk at the end: ${c.villages} villages awake, ${c.houses} houses, ${c.people} people, ${c.animals} animals, ${c.shots} things in flight; drawn ${engine.folk ? engine.folk.nCreatures + ' creatures, ' + engine.folk.nHouses + ' houses' : '-'}`)(folk.count()) : 'folk: off',
      ],
      counts: `drawing passes ${engine.counts.passes}, simulation stages this frame ${engine.counts.stages}, draw calls ${engine.counts.draws}, triangles ${(engine.counts.tris / 1000).toFixed(0)}k, ground pieces ${engine.counts.instances}`,
      census: (c => (c ? (c.looks !== undefined ? `water tiles at rest ${Math.round(c.dryShare * 100)} % on average over ${c.looks} looks (the last: ${c.waterDry} of ${c.waterTiles}); water depth worked every tile on ${c.waterRuns ? Math.round(c.waterFull / c.waterRuns * 100) : 0} % of its ${c.waterRuns} runs (powers, window moves); ground marks rested on ${c.groundRuns ? Math.round(c.marksRested / c.groundRuns * 100) : 0} % of ${c.groundRuns} runs` : `water tiles dry ${c.waterDry} of ${c.waterTiles}, ground marks quiet for ${c.marksQuiet} runs`) : 'no resting tiles in this build') +
        `; ground pieces ${engine.counts.instances}, draw calls ${engine.counts.draws}, triangles ${(engine.counts.tris / 1000).toFixed(0)}k; textures per shader allowed ${engine.texLimit ?? gpu.device.limits.maxSampledTexturesPerShaderStage}` +
        (engine.sim.altText ? '; ' + engine.sim.altText() : ''))(engine.sim.tileCensus?.()),
      quality: governor.describe(), qualityFrom,
      partNames: PART_NAMES,
    }),
  });
  suite?.begin(bench);
  bench.driver.areaOf = benchArea;      // (the scripts' sizes stay what they were in metres when a power becomes wide)
  // (a storm cast in the run ends when the next power is cast, and its sky with it: the old lightning was gone when
  // the thumb lifted, and the stages after it were measured without one)
  bench.driver.onCast = power => { if (power !== 5) { powers.endStorms(); engine.endStorms(); } };
  if (quick) for (const seg of script) if (seg.relative) seg.go = [[player.x + 40, player.z - 30, 'run']];
  bench.start();
}
function endPhoneSuite(issue=''){
  const suite=phoneSuite;
  if(!suite)return;
  playing=false; pacer.stop();
  if(bench && bench.n && suite.leg)suite.collect(bench);
  const text=suite.report(issue);
  phoneSuite=bench=pilot=null;
  magic?.reset(); powers.reset(); touch.setEnabled(true); sound.pause(true);
  shell.loaded(); shell.hint(''); shell.phoneProgress(''); shell.leavePlay();
  const partial=issue || suite.issue || suite.results.some(r=>r.partial);
  shell.report(partial?'Partial phone check':'Phone check finished',text);
  window.__benchReport=text;
}
async function nextPhoneLeg(suite){
  // Finish pending timestamps before releasing a world's buffers. Allow
  // the already queued animation callback to see the stopped pacer.
  playing=false; pacer.stop(); shell.hint('');
  await gpu.device.queue.onSubmittedWorkDone();
  await new Promise(requestAnimationFrame);
  if(suite!==phoneSuite)return;
  suite.collect(bench);
  bench=null;
  if(!suite.leg){endPhoneSuite(); return;}
  shell.inGame(false); shell.loading(suite.title,.01,'Preparing the next test');
  await runBenchmark('flow',suite);
}
function finishBenchmark() {
  if(phoneSuite){nextPhoneLeg(phoneSuite).catch(problem);return;}
  const text = bench.report();
  bench = null; playing = false; pacer.stop(); touch.setEnabled(true); shell.hint(''); sound.pause(true);
  shell.leavePlay();
  shell.report('Benchmark finished', text);
  window.__benchReport = text;
}
shell.onBenchmark = kind => { sound.start(); startBenchmark(kind); };
shell.onMenu = act => {
  if(phoneSuite && (act==='quit' || act==='reset')){
    endPhoneSuite('Stopped during '+phoneSuite.title);
    return;
  }
  if(phoneSuite && act==='pause' && bench?.running)bench.errors.push('Paused during '+bench.script[bench.segIndex].name);
  if (compatibility && act === 'reset') { compatibility.reset(); paused=false; return; }
  if (compatibility && act === 'quit') { compatibility.dispose(); compatibility=null; around.collision?.destroy(); camera.collision=around.collision=null; map=null; }
  if (act === 'pause') { paused = true; touch.releaseAll(); sound.pause(true); if (bench && bench.running) bench.interrupted('paused'); }
  else if (act === 'sound') { sound.setEnabled(!sound.enabled); shell.setSoundLabel(sound.enabled); }
  else if (act === 'resume') { paused = false; pacer.lastFrame = 0; sound.pause(false); }
  else if (act === 'reset' && engine) {
    impacts?.sync('reset');
    if(powers.massFlight)for(const kind of Object.keys(powers.massFlight.hits))powers.massFlight.hits[kind]=0;
    magic?.reset(); arcanaUI?.enter(engine.bossDraw ? map.meta.id : null); if (folk) folk.reset();
    engine.sim.reset(); engine.wake?.reset(); engine.flowers.clearGrown(); powers.reset(); engine.cuts?.reset();
    engine.plants?.clearCuts?.(); engine.resetSky(); paused = false; pacer.lastFrame = 0; sound.swordQuiet();
    sound.pause(false); shell.toast('The world is as it was.');
  }
  else if (act === 'quit') {
    arcanaUI?.enter(null); magic?.reset(); sound.pause(true);
    bench = pilot = null;
    releasePlace();
    shell.leavePlay();
    if (atlasMode) openStation();
    else shell.showStart(AVAILABLE);
  }
};
// (the iPhone lets only a tap start a page's sound again after it stopped it: sound.nudge)
// Direct game links bypass the place picker. Unlock the sound graph on the
// first real gesture here as well, including keyboard-only sessions.
function unlockSound() {
  if (playing && !bench && sound.enabled && !sound.ctx) sound.start();
  sound.nudge();
}
for (const n of ['pointerup','touchend','keydown']) document.addEventListener(n, unlockSound, true);
document.addEventListener('visibilitychange', () => {
  sound.pause(document.hidden || paused || !playing);
  if (document.hidden) { events.mark('page hidden'); if (bench && bench.running) { if (bench.costs) bench.interrupted('the page was hidden'); else bench.errors.push('the page was hidden during the run: timings after that are not to be trusted'); } } else { pacer.lastFrame = 0; shell.rewake(); events.mark('page shown'); }
});

// For automated checks during development.
window.__game = { magic, encounters, arcanaUI, cloudPush, play: id => { paused = true; return play(id); }, get folk() { return folk; }, get stream() { return stream; }, follow() { if (stream) followWindow(); }, devils, forced, setSun, startBenchmark: q => startBenchmark(q), setClock(fn) { clock = fn; }, get bench() { return bench; }, powers, sound, heard, weather, around, get engine() { return engine; }, pause(on) { paused = on; if (!on) pacer.lastFrame = 0; }, get map() { return map; }, world, brushes, get gpu() { return gpu; }, player, camera, touch, stat, events, pacer, get governor() { return governor; }, scene, airPoint };

const atlasMode=params.get('atlas')==='1'&&!params.has('bench')&&!params.has('place');
let lastDestination;
async function openStation() {
  shell.hideStart();
  shell.inGame(false);
  touch.setEnabled(false);
  shell.loading('Atlas Station',.35,'Opening the observatory');
  try {
    // Paint a loading frame before rebuilding the room, even on a cached
    // return. Let submitted biome draws finish before allocating a new GL context.
    const module=import('./atlas/station.js');
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(gpu?.device)await gpu.device.queue.onSubmittedWorkDone().catch(()=>{});
    const {station}=await module;
    document.querySelector('#menu [data-act="quit"]').textContent='Return to Atlas Station';
    window.__station=station(sound,lastDestination,id=>{
      lastDestination=id;
      window.__station=null;
      play(id);
    });
    shell.loaded();
  } catch(e) {
    console.warn('Station unavailable',e);
    shell.loaded();
    touch.setEnabled(true);
    shell.showStart(AVAILABLE);
  }
}
if (atlasMode) openStation();
else shell.showStart(AVAILABLE);
if (params.get('bench')==='all' || (params.has('bench') && navigator.gpu && params.get('webgl') !== '1')) startBenchmark(params.get('bench') || 'full');
else if (params.has('place')) play(params.get('place'));
else if (!atlasMode && navigator.gpu && params.get('webgl') !== '1') {
  preloadCloudPack();
  preloadAAAPacks(null);
  travellerAsset();
  if (homes) preloadVillage(sameHomes);
}
