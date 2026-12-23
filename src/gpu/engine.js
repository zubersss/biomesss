// The engine: owns every GPU resource, steps the simulation and draws the picture.
// Resources are created during load. Only a surface resize replaces the picture targets.
import { texture2D, USE, uniformBuffer, L, layout, bindGroup, renderPipeline, computePipeline } from './util.js';
import { powderDraw, POWDER_DRAW_BINDING } from './wgsl/powder.js';
import { RESIDENT, BANK_DRAW_CAP, drawPowder } from './powder-clock.js';
import { PARTICLE_STRUCT as GRAIN_STRUCT } from './wgsl/sim.js';
import { particleDriverError, grainPipeline } from './particle-pipeline.js';
import { readbackPresent } from './device.js';
import { TerrainLOD, GRID } from './terrainlod.js';
import { PortalView } from './portal.js';
import { Sim } from './sim.js';
import { timeShown } from '../game/powers.js';
import { STAR, WALL, BOLT, FORK, BEAM, RUPTURE, DOME, BLUE, CRIMSON } from '../game/arcana.js';
import { SunLight } from '../game/light.js';
import { bendParams, bendAtPoint, bendMost } from '../game/bendwarp.js';
import { STORM_SLOTS, STORM_FLOATS, SIM_WHIRLS } from './wgsl/sim.js';
import { FRAME_FLOATS, GRAIN_FRAME, DYN_FRAME, CLOUD_DIP } from './wgsl/common.js';
import { WeatherBudget,weatherOn,windProfile } from '../core/weather.js';
import { WindWake, STRIDE as WAKE_STRIDE } from '../core/wake.js';
import { MoteField, MOTE_FLOATS } from '../core/motes.js';
import { motes } from '../core/mobile.js';
import { squallWeight } from '../core/valley.js';
import { ScatterBudget } from '../core/scatter.js';
import { scatter, lightPower, castShadow, grains, lantern, sward, dense, swarm, skyRelief, grainWork, meadowTone, sandboxV2 } from '../core/mobile.js';
import { tuftView } from './tufts.js';
import { grainBuffer, CARD_COMMAND } from './wgsl/grain-draw.js';
import { writeCaster } from './lamp-shadow.js';
import { skyRays } from '../game/daylight.js';
import { clearLight, crispGround } from '../core/mobile.js';
import {cappedDisplay,phoneScales,bypass,directPicture,skyScale,startResolution,phonePace,steadySky,boughs,orbit,stillClouds,skyfix,skyFit,smoothClouds,cloudHistoryWeight,performancePixels,performanceMode,ultra} from '../core/mobile.js';
import {depthPhase,reprojectCloud,skyCapacity,fitSky,SkyBudget} from '../core/cloud-phase.js';
import {spinWord} from '../core/orbit.js';
import { weatherShader } from './wgsl/weather.js';
import { TERRAIN, SKY_PASS, skyPass } from './wgsl/terrain.js';
import { terrainPainted } from './wgsl/painted.js';
import { makeNoise } from './noisetex.js';
import { Plants } from './plants.js';
import { Flowers } from './flowers.js';
import { DEVILS, HOLE, DEVIL_VERTS } from './wgsl/devils.js';
import { STREAKS, STREAK_SEG, STREAK_N } from './wgsl/streaks.js';
import { POST, GLOW, BLUR, SHAFTS_ON, GLOW_ON, exposureScale } from './wgsl/post.js';
import { buildFigure, FIGURE, SWING_KEYS, SWING_KEYS_VEC4, Robe } from './figure.js';
import { Traveller, travellerAsset } from './traveller.js';
import { SwordFx } from './swordfx.js';
import { WaterBallView } from './waterball.js';
import { FolkDraw } from './folk.js';
import { arcana } from '../core/mobile.js';
import { BossDraw } from './boss.js';
import { ArcanaDraw } from './arcana.js';
import { particleDrawShader, particleLookShader, PART_CARD_BYTES } from './wgsl/particles.js';
import { VOL_MARCH, VOL_SHADOW, CLOUD_RESOLVE, CLOUD_EDIT, CLOUD_RU_FLOATS, SHADOW_N, SHADOW_TEXEL, EDIT_N, EDIT_TEXEL, EDIT_STAMPS, EDIT_FLOATS } from './wgsl/clouds.js';
import { makeCloudNoise } from './cloudnoise.js';
import { loadAAAPacks } from './aaapacks.js';
import { CloudSeeds, SEED_COUNT, SEED_FLOATS, SEED_PERIOD } from './cloudseeds.js';
import { CloudBodies, FORCE_FLOATS, FORCE_MAX } from './cloudbodies.js';
import { VOL_SPAN, VOL_H, VOL_UNDER, CP_FLOATS, CLOUD_BASE, CLOUD_EXT, CLOUD_NEAR, LUMP_HIGH, HOLE_CLOUDS, CB } from './wgsl/cloudbody.js';
import { makeCloudGround, CLOUD_GROUND_EASE } from './cloudground.js';
import { GpuTimer } from './timer.js';
import { LoadUnit } from './unit.js';
import { FarLight } from './farlight.js';
import { Cuts } from './cuts.js';

// Steps of picture size, as a fraction of the canvas along each side.
export const RES_STEPS = cappedDisplay ? phoneScales : [1.0, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5];
// The clouds: steps along each ray at each quality level (the governor's 'clouds' knob), and their shadow map
// (texels a side, metres a texel).
// The clouds: steps through the band they stand in at each quality level (the governor's 'clouds' knob); the murk and
// the far sky take 4 and FAR_STEPS more, and the inside of a body takes no noise read. (VOL_MARCH in wgsl/clouds.js)
// (2026-12-06: 15, 12, 10, 8 for 18, 14, 12, 10. A solid body is lit at its skin, found by halving between two
// samples, so its look no longer hangs on where the samples fall; and the fuller sky made each step dearer: at the old
// counts the march and the history together cost a tenth to a third more than before it.)
// (FAR_STEPS 6, 5, 4, 3 for 8, 6, 5, 4: the far sky is columns of the seed map, lit as a whole, and with cloud in
// nearly every column a ray is used up in its first far step or two.)
export const VOL_STEPS = [15, 12, 10, 8], FAR_STEPS = [6, 5, 4, 3];
const CLOUD_DRIFT = 0.3;   // (the clouds' drift against the pace it had until build 885: see _skyPowers)
const VOL_FRESH = 20;      // (steps of the simulation the body is set afresh for, see _cloudBody)
const SUB_ORDER = [[0, 0], [1, 1], [1, 0], [0, 1]];
const mod = (a, m) => a - Math.floor(a / m) * m;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The powers' marks on the clouds (CLOUD_EDIT in wgsl/clouds.js). How they fade: a share a second (1/EDIT_TAU) and a
// little more besides (1/EDIT_LIN), taken every EDIT_TICK seconds. And the bound the engine keeps on the largest
// value in the map (b), put through a painting's own steps: what fades, what the stamps can add at most (`add`, the
// sum of their rates times the seconds painted: 1 - (1 - b)(1 - add) is never under what any texel gets), rounded
// down to the 2048ths the map is stored in (a hair over, for the GPU's own rounding). It is 0 only when the map is.
const EDIT_TAU = 300, EDIT_LIN = 1200, EDIT_TICK = 2;
// While the powers stamp, the map is painted once EDIT_EVERY seconds of stamping have gathered (every fourth frame at
// 30 fps: its one reader, the cloud body, sets each cell afresh only every fourth frame, in four slabs), the stamps'
// rates times those seconds, so the marks grow per second as they did when it was painted every other frame. One
// painting stands for EDIT_MOST seconds at the most (a hitch does not land as one big jump); it must stay above
// EDIT_EVERY, or a power held still would never be painted. (tools/tests/cloud-box.test.mjs)
export const EDIT_EVERY = 0.12, EDIT_MOST = 0.2;
// The Gather and the clouds (2026-12-06, the owner: "the clouds get pulled all over the sky by the gravity one rn fix
// that"; notes/clouds-small.md, step A2). Its mark was cloud gathered over 350 + 9 r metres, up to 800 m: at the
// full, in five seconds, one mass 840 m tall and 1.6 km wide over the player, which then stood for five minutes.
// Now the cloud within its reach (GATHER_REACH: metres, then a share of the power's own reach on the ground, at
// the least, at the most) is taken from where it stands (a burn) and stands as ONE clump over the point (a
// gather mark GATHER_CLUMP wide at the most, which settles at GATHER_FULL of a full mark: some 500 m tall, grey
// under); cloud beyond the reach is not touched. The clump follows the point; a place the point has left, and
// the place it is let go at, are healed (GATHER_HEAL a second, after GATHER_STAY seconds where it was let go):
// the clump stays, then thins, and the clouds it took stand again where they were: half way back half a minute
// after it is let go, all but gone after a minute and a half.
const GATHER_REACH = [260, 3.5, 300, 800], GATHER_CLUMP = 320, GATHER_FULL = 0.5, GATHER_HEAL = 0.04, GATHER_STAY = 8, GATHER_MEND = 100;
// The storms the storm power makes and the Water's wide rain, as the game hands them over (world.sky.storms:
// game/powers.js STORM_SLOTS slots of STORM_FLOATS numbers), and the mode of a storm's own wind brush (GUST there).
export const STORMS = STORM_SLOTS, STORM_GUST = 0.25;
export { STORM_FLOATS };
const editBound = (b, keep, lose, add) => {
  let v = b > 0 ? Math.max(0, b * keep - lose) : 0;
  if (add > 0) v += Math.min(1, add) * (1 - v);
  return v > 0 ? Math.min(1, Math.floor(v * 2048 + 0.01) / 2048) : 0;
};
const MAX_CANVAS_PIXELS = 3.0e6;
export function pixelRatio(dpr, width, height, mobile) {
  const budget = performancePixels && mobile ? 750000 : MAX_CANVAS_PIXELS;
  return Math.min(dpr || 1, mobile && !ultra ? 1.5 : 4, Math.sqrt(budget/(width*height)));
}
// The sky's colours under a storm's full gloom (_stormGloom): grey-blue, as a share of the open sky's brightness (its
// top, the band over the horizon, and the horizon and the haze). A real storm's underside lets through a few
// hundredths of the sun and a fraction of the open sky's light; these keep the land and the sky beyond readable on the
// phone. (Grey, not the open sky's own colours dimmed: the desert's orange horizon and haze, dimmed, made the gloom
// under a storm brown; the rig, round 2.)
const GLOOM_TOP = [0.36, 0.40, 0.50], GLOOM_MID = [0.40, 0.43, 0.52], GLOOM_LOW = [0.50, 0.53, 0.60];
const lumOf = (u, o) => 0.2126 * u[o] + 0.7152 * u[o + 1] + 0.0722 * u[o + 2];
const toGloom = (u, o, G, k) => { const l = lumOf(u, o); for (let c = 0; c < 3; c++) u[o + c] += (l * G[c] - u[o + c]) * k; };

// The Sword's seam (Engine._swordSeam): w of a point under viewProj M, and its screen uv (0, 0 top left) into
// s[o], s[o + 1] (false behind the eye). Plain functions: nothing made per frame.
const SEAM_EPS = 0.05;
// (the point is s[12..14]: numbers handed to a call that is not inlined would be boxed, garbage each frame)
const seamW = (M, s) => M[3] * s[12] + M[7] * s[13] + M[11] * s[14] + M[15];
function seamUV(M, s, o) {
  const x = s[12], y = s[13], z = s[14], w = M[3] * x + M[7] * y + M[11] * z + M[15]; if (w < SEAM_EPS) return false;
  s[o] = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w * 0.5 + 0.5; s[o + 1] = 0.5 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w * 0.5; return true;
}
// How far a power's mark on the clouds reaches (m): over its own circle and a little past it (a mark is full over the
// inner third of its reach), never under `least`; the whole map's (r = 100 km) covers the window and the sky seen from
// it. (Until build 946 every mark reached 300 to 400 m and more past a power whatever its size: a fire 10 m wide burnt
// a hole 390 m round in the clouds; the owner: the clouds should react "where they only need to be".)
const MARK = { k: 1.6, margin: 40, least: 70, most: 7500 };
const markReach = r => Math.min(MARK.most, Math.max(MARK.least, MARK.k * r + MARK.margin));

// Pre-compiles heavy map-independent Wave-1 shaders into util.js's per-device cache while map workers
// are still building the terrain, paced across animation frames so the WebGPU wire buffer never blocks
// main-thread UI painting, WebP decoding, or IndexedDB map reads.
export async function prewarmEngine(gpu, placeId, initialSchedule = 2, altCache = null, cloudNoiseP = null, aaaP = null, look = null, deferAlt = false, deferUnit = false, cancel = null) {
  const { device } = gpu;
  const stopped = () => !!(cancel && cancel.stop) || gpu.lost;
  const tick = () => new Promise(r => setTimeout(r, 12));
  const hdrFormat = gpu.features.has('rg11b10ufloat-renderable') ? 'rg11b10ufloat' : 'rgba16float';
  const usePbrTex = (gpu.texLimit || 16) >= 18;
  const depthState = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' };
  const lFrame = layout(device, 'frame', [L.ubo(0, 'vf'), L.tex(1, 'vf', 'float', '2d-array'), L.samp(2, 'vf')]);
  const lEdit = layout(device, 'cloud marks', [L.tex(0, 'f', 'unfilterable-float'), L.ubo(1, 'f')]);
  const lResolve = layout(device, 'cloud history', [L.tex(0, 'f', 'float', '2d-array'), L.ubo(1, 'f')]);
  const lMarchSub = layout(device, 'cloud march sub', [L.ubo(0, 'vf')]);
  const lVol = layout(device, 'cloud body march', [L.tex(0, 'vf', 'float', '3d'), L.tex(1, 'f'), L.tex(2, 'f', 'float', '3d'), L.tex(3, 'f'), L.samp(4, 'f'), L.samp(5, 'vf'), L.tex(6, 'f'), L.tex(7, 'f', 'float', '3d'), L.tex(8, 'f', 'float', '3d'), L.tex(9, 'f', 'float', '3d'), L.tex(10, 'f'), L.tex(11, 'f')]);
  const lShaft = layout(device, 'glow and sun beams', [L.ubo(0, 'c'), L.tex(1, 'c'), L.samp(2, 'c'), L.store(3, 'rgba16float')]);
  const lPost = layout(device, 'post', [L.ubo(0, 'vf'), L.tex(1, 'vf'), L.samp(2, 'f'), L.tex(3, 'f'), L.tex(4, 'f'), L.tex(5, 'f', 'float', '3d')]);
  const f16 = { format: 'rgba16float' }, none = { format: 'rgba16float', writeMask: 0 };
  const alphaBlend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
  const jobs = [];
  const kick = p => { if (p) jobs.push(p); };
  const stages = [
    () => kick(Sim.prewarm(gpu, initialSchedule, altCache, deferAlt, cancel)),
    () => {
      kick(renderPipeline(device, 'cloud marks', [lEdit], CLOUD_EDIT, { targets: [{ format: 'rg16float' }] }).catch(() => {}));
      kick(renderPipeline(device, 'cloud history', [lFrame, lResolve], CLOUD_RESOLVE, { targets: [f16, f16, none] }).catch(() => {}));
      kick(renderPipeline(device, 'cloud body march', [lFrame, lVol, lMarchSub], VOL_MARCH, { targets: [f16, f16] }).catch(() => {}));
      kick(renderPipeline(device, 'cloud body shadow', [lFrame, lVol, lResolve], VOL_SHADOW, { targets: [none, none, f16] }).catch(() => {}));
    },
    () => {
      kick(renderPipeline(device, 'bolts and portals', [lFrame], STREAKS, { topology: 'triangle-strip', targets: [{ format: hdrFormat, blend: alphaBlend }], depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } }).catch(() => {}));
      kick(computePipeline(device, 'glow and sun beams', [lShaft], GLOW).catch(() => {}));
      kick(computePipeline(device, 'glow spread', [lShaft], BLUR).catch(() => {}));
      kick(renderPipeline(device, 'post', [lPost], POST, { targets: [{ format: gpu.format }] }).catch(() => {}));
    },
    () => {
      kick(FarLight.prewarm(device));
      kick(Flowers.prewarm(device, lFrame, hdrFormat, depthState));
      kick(Traveller.prewarm(device, lFrame, hdrFormat, depthState));
      if (arcana) kick(ArcanaDraw.prewarm(device, lFrame, hdrFormat, depthState));
      if (!deferUnit) kick(LoadUnit.prewarm(device));
    },
    () => kick(FolkDraw.prewarm(device, lFrame, hdrFormat, depthState)),
  ];
  for (const step of stages) {
    if (stopped()) return;
    step();
    await tick();
  }
  if (!stopped() && aaaP && cloudNoiseP) {
    kick(Promise.all([cloudNoiseP, aaaP]).then(async ([cloudNoise, aaa]) => {
      if (stopped()) return;
      const sub = [];
      const paintedWorld = (look || 'painted') !== 'plain' && (placeId === 'prairie' || placeId === 'desert' || placeId === 'snow' || placeId === 'jungle');
      if (paintedWorld) {
        const lTerrain = layout(device, 'terrain fields', [
          L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v', 'unfilterable-float'), L.tex(2, 'f'),
          L.tex(3, 'f'), L.tex(4, 'f'), L.samp(5, 'vf'), L.tex(6, 'f'), L.tex(8, 'f'), L.samp(9, 'f'), L.tex(10, 'vf'),
          L.tex(11, 'f'), L.tex(12, 'f'), L.tex(13, 'vf'), L.samp(14, 'vf'), L.tex(15, 'f'), L.tex(16, 'f'), L.tex(17, 'f'), L.tex(18, 'f'), L.tex(19, 'f'), L.tex(20, 'vf', 'uint'), L.buf(21, 'f', true), L.ubo(22, 'v'),
          L.buf(23, 'v', true), L.buf(24, 'f', true), L.buf(25, 'f', true),
          ...(usePbrTex ? [L.tex(26, 'f', 'float', '2d-array'), L.tex(27, 'f', 'float', '2d-array')] : [])]);
        sub.push(renderPipeline(device, 'terrain', [lFrame, lTerrain], terrainPainted(usePbrTex, undefined, aaa.pine?.canopy, boughs && aaa.hasImpostors), {
          buffers: [
            { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] },
            { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x4' }] }],
          targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'back' }).catch(() => {}));
      }
      const profile = aaa.skyProfile;
      const edgeLight = !!((skyfix || clearLight) && profile && cloudNoise.packVer >= 4);
      const skyLayout = profile ? layout(device, 'atmosphere', [L.tex(0, 'f', 'float', '3d'), ...(edgeLight ? [L.tex(1, 'f', 'float', '3d'), L.samp(2, 'f')] : [])]) : null;
      sub.push(renderPipeline(device, 'sky', profile ? [lFrame, skyLayout] : [lFrame], profile ? skyPass(true, edgeLight) : SKY_PASS, {
        targets: [{ format: hdrFormat }], depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'equal' } }).catch(() => {}));
      await tick();
      if (stopped()) return;
      sub.push(Plants.prewarm(device, lFrame, hdrFormat, depthState, aaa));
      const hasFluidFx = !!aaa.hasFluidFx;
      const lParts = layout(device, 'particles draw', [L.buf(0, 'v', true), L.tex(1, 'f', 'float', '2d-array'), L.samp(2, 'f'), L.buf(3, 'v', true), ...(grains ? [L.buf(4, 'v', true)] : []), ...(swarm ? [L.tex(5, 'f', 'float', '2d-array')] : []), ...(BANK_DRAW_CAP ? [L.buf(POWDER_DRAW_BINDING, 'v', true)] : [])]);
      const particleDraw = { targets: [{ format: hdrFormat, blend: alphaBlend }], depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } };
      sub.push(renderPipeline(device, 'particles draw', [lFrame, lParts], particleDrawShader(hasFluidFx, aaa.fluidV2), { ...particleDraw, topology: 'triangle-strip' }).catch(() => {}));
      const lPartAirFrame = layout(device, 'particles air frame', [L.ubo(0, 'c'), L.tex(1, 'c', 'float', '2d-array'), L.samp(2, 'c')]);
      const lPartAir = layout(device, 'particles air', [L.buf(0, 'c', true), L.buf(1, 'c'), ...(grains ? [L.buf(2, 'c')] : []), ...(dense ? [L.buf(3, 'c', true)] : [])]);
      sub.push(computePipeline(device, 'particles air', [lPartAirFrame, lPartAir], particleLookShader(hasFluidFx, aaa.fluidV2)).catch(() => {}));
      if (weatherOn || lightPower) {
        const groups = [lFrame];
        if (aaa.fluidV2) groups.push(layout(device, 'fluid wake', [L.ubo(0, 'v'), L.tex(1, 'f', 'float', '2d-array'), L.samp(2, 'f'), L.tex(3, 'f'), L.samp(4, 'f')]));
        sub.push(renderPipeline(device, 'wind and precipitation', groups, weatherShader(windProfile(placeId), aaa.fluidV2 ? aaa.fxN : 0, aaa.corona), {
          topology: 'triangle-strip',
          buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
          targets: [{ format: hdrFormat, blend: alphaBlend }],
          depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' },
        }).catch(() => {}));
      }
      return Promise.all(sub);
    }).catch(() => {}));
  }
  return Promise.all(jobs);
}

export class Engine {
  constructor(gpu) {
    if (sandboxV2 && lantern) this.spellShadow = new SunLight();
    this.gpu = gpu; this.device = gpu.device;
    this.resLevel = cappedDisplay ? startResolution : 2;
    this.plantReach = 1;              // how far grass and scrub are drawn, as a share of their full reach
    this.counts = { passes: 0, draws: 0, tris: 0, instances: 0 };
    this.frameNo = 0;
    this.time = 0; this.shown = 0;
    this.onGpuDone = null;            // (frameNo, msSinceSubmit) => void
    this.parts = { sim: true, terrain: true, figure: true, sky: true, particles: true, clouds: true, plants: true, flowers: true, grass: true, folk: true, sword: true };
    this._afterSubmit = null;
  }

  async load(map, progress = () => {}, opts = null) {
    const { device, gpu } = this;
    this.map = map;
    progress(0.05, 'Sending the land to the graphics chip');

    // ---- canvas and picture targets
    this.hdrFormat = gpu.features.has('rg11b10ufloat-renderable') ? 'rg11b10ufloat' : 'rgba16float';
    this._pictureSize();
    this._fitCanvas();
    // the clouds' picture: marched at a quarter of the main one's size along each side (two layers: light and
    // see-through, distance), settled into one of two histories that take turns (three layers: the same two, and
    // the shadow map), which everything drawn afterwards reads. The histories are at half the size: each frame's
    // march takes one of the four half-size pixels in each of its own (a different one each frame, in turn), so
    // the clouds' edges come out twice as sharp for the march's cost.
    // (no bigger than at the resolution's third step, RES_STEPS[2]: above it, sharper pictures do not make the clouds
    // dearer (they cost 1.6-2.6x as much at full sharpness), and the targets are not cleared and stored whole for
    // the quarter of them used at the phone's floor; the clouds there come out a little softer than the land)
    // Budget the cloud work independently of the main scene's resolution.
    const historyScale = skyScale;
    this.halfW = Math.ceil(this.cw * historyScale); this.halfH = Math.ceil(this.ch * historyScale);
    this.cloudW = Math.ceil(this.halfW / 2); this.cloudH = Math.ceil(this.halfH / 2);
    if (skyFit && phonePace) skyCapacity(this,this.cw,this.ch,historyScale,SHADOW_N);
    this.histW = Math.max(this.halfW, SHADOW_N); this.histH = Math.max(this.halfH, SHADOW_N);
    const layered = (label, w, h, n, out = false) => {
      // (copied out by the tests, on the software GPU: tools/tests/cloud-history.js; the histories also by the Costs
      // run on any GPU: cloudProbe)
      const t = device.createTexture({ label, size: [w, h, n], format: 'rgba16float', usage: USE.target | (gpu.readback || out ? GPUTextureUsage.COPY_SRC : 0) });
      t.layers = []; for (let l = 0; l < n; l++) t.layers.push(t.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1 }));
      t.view = t.createView({ dimension: '2d-array' }); return t;
    };
    this.cloudMarch = layered('cloud march', this.cloudW, this.cloudH, 2);
    this.cloudHist = [layered('clouds a', this.histW, this.histH, 3, true), layered('clouds b', this.histW, this.histH, 3, true)];
    this.cloudCur = 0; this.cloudPrev = null; this.cloudQuality = 0;
    if (gpu.readback) this.presentTex = texture2D(device, 'present', this.cw, this.ch, 'rgba8unorm', USE.targetRead);

    // ---- the simulation and its fields
    this.sim = new Sim(gpu);
    // the powers' marks on the clouds (see CLOUD_EDIT) and 3D cumulus shape volume (cloudnoise.js):
    // loaded before the simulation so CLOUD_BODY can sculpt real 3D billowing clouds and fluid curl physics
    const editTex = label => { const t = device.createTexture({ label, size: [EDIT_N, EDIT_N], format: 'rg16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST }); t.view = t.createView(); return t; };
    this.editTex = editTex('cloud marks'); this.editNew = editTex('cloud marks new');
    const usePbrTex = (gpu.texLimit || 16) >= 18;
    const deferWave2 = !!(opts && opts.deferWave2);
    const initialSchedule = opts && opts.initialSchedule !== undefined ? opts.initialSchedule : null;
    const [cloudNoise, aaa, traveller] = await Promise.all([
      opts?.cloudNoisePromise || makeCloudNoise(device),
      opts?.aaaPromise || loadAAAPacks(device, map.meta.id, usePbrTex),
      opts?.travellerPromise || travellerAsset(),
    ]);
    this.cloudNoise = cloudNoise;
    this.aaa = aaa;
    this.aaaPacksLoaded = aaa.activeCount > 0;
    this.sim.cloudEditTex = this.editTex;
    this.sim.cloudShapeTex = this.cloudNoise.shape;
    this.sim.cloudAtlasTex = this.cloudNoise.heroAtlas;
    this.sim.windCfdBuf = this.aaa.windBuf;
    if (opts?.altCache) this.sim.altCache = opts.altCache;
    this.sim.prepare(map);
    const compileJobs = [];
    this._lazy = {};
    this._lazyPromises = {};
    let jobsDone = 0;
    const track = (label, p) => {
      const wrapped = Promise.resolve(p).then(v => {
        jobsDone++;
        progress(0.15 + 0.8 * (jobsDone / Math.max(1, compileJobs.length)), label);
        return v;
      });
      compileJobs.push(wrapped);
      return wrapped;
    };
    // Compile the active schedule + its unrolled alt twin in Wave 1 (overlapped during loadMap via prewarmEngine)
    // so S23 Ultra gets the 4.65 ms written-out `sand and snow` from Frame 1. Extra schedules compile on demand.
    const simDone = track('Preparing the world', this.sim.finish((f, text) => progress(0.10 + f * 0.45, text), { initialSchedule, deferAlt: false }));
    progress(0.2, 'Compiling shaders');

    // ---- shared uniforms and samplers
    this.frameUBO = uniformBuffer(device, 'frame', FRAME_FLOATS);
    this.sLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
    this.sLinClamp = this.sLin;
    this.sRep = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });
    // (the frame's group also carries the clouds' picture: one bind group for each of the two histories)
    this.sCloudPic = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
    this.lFrame = layout(device, 'frame', [L.ubo(0, 'vf'), L.tex(1, 'vf', 'float', '2d-array'), L.samp(2, 'vf')]);
    this.bgFrames = this.cloudHist.map((t, i) => bindGroup(device, 'frame ' + i, this.lFrame, [this.frameUBO, t.view, this.sCloudPic]));
    this.bgFrame = this.bgFrames[0];

    // ---- the colours of this place's bare land (the desert's, where a place names none), and of its storms
    const P = map.meta.palette || {}, dustC = (map.meta.sky && map.meta.sky.dust) || [0.80, 0.60, 0.40];
    const pal = [[...(P.rockDark || [0.50, 0.25, 0.14]), P.banding === undefined ? 1 : P.banding], P.rockLight || [0.72, 0.45, 0.27], P.rockPale || [0.80, 0.60, 0.40],
      P.earthDark || [0.36, 0.23, 0.15], P.earthLight || [0.50, 0.36, 0.24], P.sandDark || [0.62, 0.33, 0.15], P.sandLight || [0.78, 0.50, 0.25],
      P.gravelDark || [0.40, 0.31, 0.24], P.gravelLight || [0.52, 0.42, 0.33], P.turfDry || [0.52, 0.42, 0.20], P.turfGreen || [0.20, 0.30, 0.09], dustC];
    this.palette = new Float32Array(48); pal.forEach((c, i) => { this.palette[i * 4] = c[0]; this.palette[i * 4 + 1] = c[1]; this.palette[i * 4 + 2] = c[2]; this.palette[i * 4 + 3] = c[3] || 0; });
    // ---- this place's flowers: three petal colours, the head's middle, stems (every place has them: bloom grows them anywhere)
    const fw = map.meta.flowers || {};
    this.flora = new Float32Array(24);
    if (fw) {
      const fc = fw.colors || [[1.0, 0.72, 0.10], [0.80, 0.16, 0.50], [0.98, 0.93, 0.78]];
      for (let i = 0; i < 3; i++) this.flora.set(fc[i], i * 4);
      this.flora[3] = 1; this.flora[7] = fw.cup === undefined ? 0.2 : fw.cup; this.flora[11] = fw.head || 0.085;
      this.flora.set(fw.centre || [0.45, 0.25, 0.05], 12); this.flora[15] = fw.height || 0.34;
      this.flora.set(fw.stem || [0.20, 0.30, 0.10], 16);
    }
    // ---- seen from afar: the colour of this place's tree crowns, and the land beyond the map's edge (its height is
    // the mean of the map's rim, so that the hills beyond rise out of it)
    this.farView = new Float32Array(12);
    // (per place: crown colour; the hills beyond: how high, how wide, how sharp; what lies on them: sand, snow, growth, forest)
    // (the desert's: its date palms' fronds as the trees drawn one by one have them; until build 1077 nearly twice as
    // light, so that from high up a grove was a pale mint wash)
    { const id = map.meta.id, kinds = { desert: [[0.072, 0.118, 0.042], 70, 750, 0.25, [2.0, 0, 0, 0]], snow: [[0.030, 0.066, 0.036], 420, 1400, 0.85, [0, 1.5, 0.05, 1]], prairie: [[0.095, 0.130, 0.050], 45, 900, 0, [0, 0, 0.8, 1]], jungle: [[0.036, 0.092, 0.032], 60, 900, 0, [0, 0, 0.95, 1]] }, kd = kinds[id];
      if (kd) {
        const n = map.n, g = map.ground, ly = map.layers, band = Math.max(2, Math.round(n * 0.02)); let sum = 0, cnt = 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (i < band || j < band || i >= n - band || j >= n - band) { const k = j * n + i; sum += g[k] + ly[k * 4] + ly[k * 4 + 1]; cnt++; }
        this.farView.set(kd[0], 0); this.farView[3] = 1;
        this.farView[4] = sum / cnt; this.farView[5] = kd[1]; this.farView[6] = kd[2]; this.farView[7] = kd[3]; this.farView.set(kd[4], 8);
        // (a world draws its own land beyond the window, not hills made up for it)
        if (map.world) this.farView[6] = 0;
      } }
    // ---- this place's tall grass: green and dry (every place: bloom grows it anywhere)
    this.grass = new Float32Array(8);
    { const gs = map.meta.grass || {}; this.grass.set(gs.green || [0.16, 0.30, 0.07], 0); this.grass.set(gs.dry || [0.56, 0.50, 0.22], 4); this.grass[7] = 1; }
    // One prairie palette for blades, their ground cover and detached litter.
    if (meadowTone && map.meta.id==='prairie') this.grass.set([.043,.192,.058,1,.43,.308,.109,1]);
    // ---- terrain
    // (a place that is a world: map.world = { size, x0, z0: the window's corner in it, coarse: { n, data } the whole
    // world at a coarse grain, packed (see stream.js) })
    const W = map.world || null;
    this.lod = new TerrainLOD(map, W);
    { let lo = 1e9, hi = -1e9; const g = map.ground; for (let k = 0; k < g.length; k += 7) { if (g[k] < lo) lo = g[k]; if (g[k] > hi) hi = g[k]; }
      const gLo = lo, gHi = hi;
      if (W) { const f = new Float32Array(W.coarse.data.buffer); for (let k = 0; k < f.length; k += 4 * 5) { if (f[k] < lo) lo = f[k]; if (f[k] > hi) hi = f[k]; } }
      this.lod.yMin = lo - 30; this.lod.yMax = hi + 60;
      // (each piece's own height range and the eye's height over the land, for culling and 3D distance; ?lod3d=0: as before)
      this.lod.use3d = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('lod3d') === '0');
      this.lod.setHeights(map, W, gLo, gHi); this._lodHeights = [gLo, gHi]; }
    // the whole world, coarsely, for the land beyond the window (a single cell where the place is one map)
    { const cn = W ? W.coarse.n : 1;
      this.worldTex = texture2D(device, 'the world, coarsely', cn, cn, 'rgba32uint', USE.sampled);
      device.queue.writeTexture({ texture: this.worldTex }, W ? W.coarse.data : new Uint32Array(4), { bytesPerRow: cn * 16 }, [cn, cn]); }
    this.worldPos = new Float32Array([W ? W.x0 : 0, W ? W.z0 : 0, W ? W.size : 0, W ? 1 : 0]);
    this.sim.worldPos = this.worldPos;
    // light on the distant land: shadows cast by the whole world, the sky shut out of valleys (see farlight.js)
    this.farLight = new FarLight(this);
    track('Preparing distant light', this.farLight.load(W, this.worldTex));
    this.texLimit = this.gpu.texLimit || 16;       // (sampled textures a shader may use on this device; see device.js)
    const verts = new Float32Array((GRID + 1) * (GRID + 1) * 2);
    for (let j = 0, k = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) { verts[k++] = i; verts[k++] = j; }
    const idx = new Uint16Array(GRID * GRID * 6);
    for (let j = 0, k = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1;
      // alternate the diagonal so slopes do not show a grain
      if ((i + j) & 1) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
      else { idx[k++] = a; idx[k++] = c; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = b; }
    }
    this.gridVB = device.createBuffer({ label: 'grid', size: verts.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.gridVB, 0, verts);
    this.gridIB = device.createBuffer({ label: 'grid index', size: idx.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.gridIB, 0, idx);
    this.gridIndexCount = idx.length;
    this.instVB = device.createBuffer({ label: 'terrain instances', size: this.lod.inst.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    // ---- pictures that never change: what the bare ground is (from the map), and a small tiling noise
    this.painted = (this.look || map.meta.look || 'plain') !== 'plain';
    const pn = map.paint ? map.n : 1;
    this.paintTex = texture2D(device, 'ground kinds', pn, pn, 'rgba8unorm', USE.still);
    device.queue.writeTexture({ texture: this.paintTex }, map.paint || new Uint8Array(4), { bytesPerRow: pn * 4 }, [pn, pn]);
    const noise = makeNoise(256);
    this.noiseTex = device.createTexture({ label: 'noise', size: [256, 256], format: 'rgba8unorm', mipLevelCount: noise.length, usage: USE.sampled });
    noise.forEach((d, i) => device.queue.writeTexture({ texture: this.noiseTex, mipLevel: i }, d, { bytesPerRow: (256 >> i) * 4 }, [256 >> i, 256 >> i]));
    this.noiseTex.view = this.noiseTex.createView();
    this.sTri = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });
    this.sFol = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
    // (the land's own: a strip of ground up to four times as long as it is wide is read whole, see crisp in wgsl/painted.js.
    // Reads at a level named by hand, which are all its others, are as with sTri)
    const sLand = this.sLand = crispGround ? device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 4 }) : this.sTri;
    const terrEntries = [
      L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v', 'unfilterable-float'), L.tex(2, 'f'),
      L.tex(3, 'f'), L.tex(4, 'f'), L.samp(5, 'vf'), L.tex(6, 'f'), L.tex(8, 'f'), L.samp(9, 'f'), L.tex(10, 'vf'),
      L.tex(11, 'f'), L.tex(12, 'f'), L.tex(13, 'vf'), L.samp(14, 'vf'), L.tex(15, 'f'), L.tex(16, 'f'), L.tex(17, 'f'), L.tex(18, 'f'), L.tex(19, 'f'), L.tex(20, 'vf', 'uint'), L.buf(21, 'f', true), L.ubo(22, 'v'),
      L.buf(23, 'v', true), L.buf(24, 'f', true), L.buf(25, 'f', true),
      ...(usePbrTex ? [L.tex(26, 'f', 'float', '2d-array'), L.tex(27, 'f', 'float', '2d-array')] : [])];
    this.lTerrain = layout(device, 'terrain fields', terrEntries);
    // (22: the land's detail over the Sword's carved cuts, see LOD_WGSL in terrainlod.js; all zero while there are none)
    // (23: Colab AAA 4-bounce World GI + Bent Normals evaluated in vertex shader (~50x faster!);
    //  24/26/27: Colab AI Photorealistic PBR Terrain Materials via hardware mipmapped 2D texture arrays when texLimit >= 18, SSBO fallback on 16-tex devices;
    //  25: JONSWAP FFT Water + Photon Caustics)
    this.lodCutBuf = uniformBuffer(device, 'land over cuts', 4 + 8 * 8);
    // one per step of the simulation's cycle: the fields swap copies as they are stepped
    // (and one set per schedule of the simulation, since a coarser schedule swaps them at other times)
    this.bgTerrain = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.bgTerrain.push(bindGroup(device, `terrain fields ${k}.${c}`, this.lTerrain,
      [this.sim.viewAt('H', c, k), this.sim.viewAt('D', c, k), this.sim.viewAt('L', c, k), this.sim.viewAt('S', c, k), this.sim.viewAt('X', c, k), this.sLin,
        this.sim.viewAt('K', c, k), this.sim.viewAt('Fi', c, k), this.sRep, this.sim.viewAt('V', c, k),
        this.sim.viewAt('Sh', c, k), this.paintTex.view, this.noiseTex.view, sLand, this.sim.viewAt('wind', c, k), this.sim.viewAt('E', c, k), this.sim.viewAt('B', c, k), this.sim.tKind.view, this.sim.viewAt('Gr', c, k), this.worldTex.view, { buffer: this.farLight.buf }, this.lodCutBuf,
        this.aaa.giBuf, this.aaa.pbrBuf, this.aaa.waterBuf,
        ...(usePbrTex ? [this.aaa.pbrAlbTex.view, this.aaa.pbrNrmTex.view] : [])]));
    const depthState = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' };
    track('Preparing the land', renderPipeline(device, 'terrain', [this.lFrame, this.lTerrain], this.painted ? terrainPainted(usePbrTex, undefined, aaa.pine?.canopy, boughs && aaa.hasImpostors) : TERRAIN, {
      buffers: [
        { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] },
        { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x4' }] }],
      targets: [{ format: this.hdrFormat }], depth: depthState, cullMode: 'back' }).then(p => { this.pTerrain = p; }));
    // ---- plants & flowers (compiled in parallel with terrain, sky & sim!)
    this.plants = new Plants(this);
    track('Preparing trees', this.plants.load(map, this.hdrFormat, depthState, { deferWave2 }));
    this.flowers = new Flowers(this);
    track('Preparing flowers', this.flowers.load(map, this.hdrFormat, depthState));
    this._seen = (x, z, s) => this.lod._visibleNode(x, z, s);
    const profile=aaa.skyProfile;
    this.sRepTri = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
    const edgeLight=!!((skyfix || clearLight) && profile && cloudNoise.packVer>=4);
    const skyLayout=profile ? layout(device,'atmosphere',[L.tex(0,'f','float','3d'),
      ...(edgeLight ? [L.tex(1,'f','float','3d'),L.samp(2,'f')] : [])]) : null;
    this.skyGroup=profile ? bindGroup(device,'atmosphere',skyLayout,[profile.createView(),
      ...(edgeLight ? [cloudNoise.shape.view,this.sRepTri] : [])]) : null;
    track('Preparing the sky', renderPipeline(device,'sky',profile?[this.lFrame,skyLayout]:[this.lFrame],profile?skyPass(true,edgeLight):SKY_PASS,{
      targets: [{ format: this.hdrFormat }], depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'equal' } }).then(p => { this.pSky = p; }));
    // ---- clouds: the noise (loaded before sim), the march, the settling into the history, their shadow
    this.cloudGround = makeCloudGround(W, map.meta, this._windowGround());
    this.groundMean = this._cloudGroundAt(); this._groundAt = null;
    this.editUBO = uniformBuffer(device, 'cloud marks', EDIT_FLOATS);
    this.lEdit = layout(device, 'cloud marks', [L.tex(0, 'f', 'unfilterable-float'), L.ubo(1, 'f')]);
    this.bgEdit = bindGroup(device, 'cloud marks', this.lEdit, [this.editTex.view, this.editUBO]);
    track('Preparing clouds', renderPipeline(device, 'cloud marks', [this.lEdit], CLOUD_EDIT, { targets: [{ format: 'rg16float' }] }).then(p => { this.pEdit = p; }));
    this._editPass = { label: 'cloud marks', colorAttachments: [{ view: this.editNew.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] };
    this._editClearPass = { label: 'cloud marks cleared', colorAttachments: [{ view: this.editTex.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] };
    this.cloudEdit = { bx: 0, by: 0, acc: 0, fade: 0, n: 0, run: false, clear: true, live: false, sb: 0, sg: 0, sh: 0, ox: 0, oz: 0,
      has: false, box: new Float64Array(4), rx: new Int32Array(4), ry: new Int32Array(4), nx: 0, ny: 0 };
    this._editStamp = this._editStampAt.bind(this);
    this._gath = { on: false, mx: 0, mz: 0, lx: 0, lz: 0, R: 0, hole: false, hx: 0, hz: 0, heal: [0, 1, 2, 3].map(() => ({ mx: 0, mz: 0, R: 0, left: 0, wait: 0 })), next: 0 };
    this._editCopy = [];
    for (let i = 0; i < 4; i++) this._editCopy.push([{ texture: this.editNew, origin: { x: 0, y: 0, z: 0 } }, { texture: this.editTex, origin: { x: 0, y: 0, z: 0 } }, [EDIT_N, EDIT_N, 1]]);
    const cn = this.cloudNoise;
    const f16 = { format: 'rgba16float' }, none = { format: 'rgba16float', writeMask: 0 };
    this.cloudUBO = uniformBuffer(device, 'cloud history', CLOUD_RU_FLOATS);
    this.lResolve = layout(device, 'cloud history', [L.tex(0, 'f', 'float', '2d-array'), L.ubo(1, 'f')]);
    this.bgResolve = bindGroup(device, 'cloud history', this.lResolve, [this.cloudMarch.view, this.cloudUBO]);
    this.lMarchSub = layout(device, 'cloud march sub', [L.ubo(0, 'vf')]);
    this.bgMarchSub = bindGroup(device, 'cloud march sub', this.lMarchSub, [this.cloudUBO]);
    this.cloudPackBaked = !!cn.baked;
    this.lVol = layout(device, 'cloud body march', [L.tex(0, 'vf', 'float', '3d'), L.tex(1, 'f'), L.tex(2, 'f', 'float', '3d'), L.tex(3, 'f'), L.samp(4, 'f'), L.samp(5, 'vf'), L.tex(6, 'f'), L.tex(7, 'f', 'float', '3d'), L.tex(8, 'f', 'float', '3d'), L.tex(9, 'f', 'float', '3d'), L.tex(10, 'f'), L.tex(11, 'f')]);
    this.bgVol = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++)
      this.bgVol.push(bindGroup(device, `cloud body march ${k}.${c}`, this.lVol, [this.sim.viewAt('CV', c, k), this.sim.viewAt('CM', c, k), cn.detail.view, cn.weather.view, this.sLinClamp, this.sRepTri, cn.blue.view, cn.shape.view, cn.scatterLut.view, cn.scatterAmb.view, this.sim.viewAt('CK', c, k), this.sim.viewAt('CF', c, k)]));
    track('Preparing clouds', Promise.all([
      renderPipeline(device, 'cloud history', [this.lFrame, this.lResolve], CLOUD_RESOLVE, { targets: [f16, f16, none] }),
      renderPipeline(device, 'cloud body march', [this.lFrame, this.lVol, this.lMarchSub], VOL_MARCH, { targets: [f16, f16] }),
      renderPipeline(device, 'cloud body shadow', [this.lFrame, this.lVol, this.lResolve], VOL_SHADOW, { targets: [none, none, f16] }),
    ]).then(([a, b, c]) => { this.pResolve = a; this.pVol = b; this.pVolShadow = c; }));
    this.cloudSeeds = null; this._cpData = new Float32Array(CP_FLOATS); this.cloudBand = [0, 0]; this.cloudBase = 0;
    { const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null, b = q && +q.get('cloudbase'), x = q && +q.get('cloudext'), n = q && q.get('cloudnear');
      this.cloudBaseM = b > 0 ? b : CLOUD_BASE; this.cloudExt = x > 0 ? x : CLOUD_EXT; this.cloudNear = n !== null && n !== '' && +n >= 0 ? +n : CLOUD_NEAR; }
    this.cloudForces = new Float32Array(FORCE_MAX * FORCE_FLOATS); this.cloudForceN = 0; this._bodiesSent = 0;
    this.cloudCuts = new Float32Array(2 * 8);
    this._volFresh = -1; this._volShift = [0, 0, 0];
    this._cloudPass = { label: 'clouds', colorAttachments: this.cloudMarch.layers.map((v, l) => ({ view: v, loadOp: 'clear', storeOp: 'store', clearValue: l === 0 ? [0, 0, 0, 1] : [0, 0, 0, 0] })) };
    this._resolvePass = this.cloudHist.map(t => ({ label: 'cloud history', colorAttachments: t.layers.map((v, l) => ({ view: v, loadOp: 'clear', storeOp: 'store', clearValue: l === 0 ? [0, 0, 0, 1] : l === 1 ? [0, 0, 0, 0] : [1, 1, 1, 1] })) }));
    this.skyFx = { storm: new Float32Array(4), storms: new Float32Array(STORMS * STORM_FLOATS), green: new Float32Array(4) };
    this._prevVP = new Float32Array(16); this._prevCU = new Float32Array(4); this._prevWorld = [0, 0]; this._prevCam = [0, 0, 0]; this._prevFwd = [0, 0, -1]; this._viewMove = 0;
    this.cloudDrift = [0, 0]; this._driftV = [0, 0]; this.gloom = 0; this._heavyT = -1e9;

    // ---- the player's figure
    const fig = buildFigure();
    this.figVB = device.createBuffer({ label: 'figure', size: fig.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.figVB, 0, fig.vertices);
    this.figIB = device.createBuffer({ label: 'figure index', size: Math.ceil(fig.indices.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.figIB, 0, fig.indices);
    this.figCount = fig.indices.length;
    this.figAccessory = fig.accessoryFirst;
    this.figUBO = uniformBuffer(device, 'figure', 24);
    this.robe = new Robe();
    this.figKeys = uniformBuffer(device, 'figure swings', SWING_KEYS_VEC4 * 4); this.figKeys.data.set(SWING_KEYS); device.queue.writeBuffer(this.figKeys, 0, this.figKeys.data);
    this.lFig = layout(device, 'figure', [L.ubo(0, 'vf'), L.tex(1, 'f'), L.samp(2, 'f'), L.ubo(3, 'v'), L.tex(4, 'f', 'float', '2d-array'), L.tex(5, 'f', 'float', '2d-array'), L.samp(6, 'f')]);
    this.bgFig = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.bgFig.push(bindGroup(device, `figure ${k}.${c}`, this.lFig, [this.figUBO, this.sim.viewAt('Sh', c, k), this.sLin, this.figKeys, this.aaa.artAlbTex.view, this.aaa.artNrmTex.view, this.sTri]));
    const buildFig = () => renderPipeline(device, 'figure', [this.lFrame, this.lFig], FIGURE, {
      buffers: [{ arrayStride: 28, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] }],
      targets: [{ format: this.hdrFormat }], depth: depthState, cullMode: 'none' }).then(p => { if (!this._destroyed) this.pFig = p; });
    if (traveller) {
      this.traveller = new Traveller();
      track('Preparing figure', this.traveller.load(this, traveller, depthState).catch(err => {
        this.traveller.destroy(); this.traveller = null;
        console.warn('Traveller unavailable, using the original robe', err.message);
        return buildFig();
      }));
      if (deferWave2) this._lazy.fig = buildFig;
      else track('Preparing figure', buildFig());
    } else {
      track('Preparing figure', buildFig());
    }
    // ---- villagers, animals, houses and thrown weapons
    this.folk = new FolkDraw(this);
    track('Preparing villages', this.folk.load(map, this.hdrFormat, depthState, { deferWave2 }));
    if (arcana) {
      this.bossDraw = new BossDraw(this);
      this.arcanaDraw = new ArcanaDraw(this);
      if (deferWave2) {
        track('Preparing powers', this.arcanaDraw.load(this.hdrFormat, depthState).catch(error => {
          this.arcanaDraw?.destroy(); this.arcanaDraw = null;
          (this.gpuNotes ||= []).push('Arcana disabled · ' + String(error).slice(0,160));
          console.warn('Arcana disabled', error);
        }));
        this._lazy.boss = () => this.bossDraw?.load(this.hdrFormat, depthState).catch(error => {
          this.bossDraw?.destroy(); this.bossDraw = null;
          console.warn('Bosses disabled', error);
        });
      } else {
        track('Preparing powers', Promise.all([
          this.bossDraw.load(this.hdrFormat, depthState),
          this.arcanaDraw.load(this.hdrFormat, depthState),
        ]).catch(error => {
          this.bossDraw.destroy(); this.arcanaDraw.destroy();
          this.bossDraw = this.arcanaDraw = null;
          (this.gpuNotes ||= []).push('Arcana disabled · ' + String(error).slice(0,160));
          console.warn('Arcana disabled', error);
        }));
      }
    }
    // ---- the Sword's cuts (lazy-loaded on demand when the player equips the Sword)
    this.swordDetail = 0;
    this.cuts = new Cuts(this);
    if (deferWave2) {
      this._lazy.sword = async () => {
        const pause = async ms => {
          await new Promise(r => setTimeout(r, ms));
          if (!this._destroyed && !this.gpu.lost) await this.device.queue.onSubmittedWorkDone().catch(() => {});
        };
        if (this._lazy.fig) { const f = this._lazy.fig; this._lazy.fig = null; await f(); }
        if (this._destroyed) return;
        await this.swordfx?.load(this.hdrFormat, depthState).catch(err => {
          (this.gpuNotes ||= []).push('sword light left out (' + String(err && err.message || err).split('\n')[0].slice(0, 90) + ')'); this.swordfx = null;
        });
        if (this._destroyed) return;
        await this.plants?.loadWave2();
        if (this._destroyed) return;
        await this.folk?.loadWave2(pause);
        if (this._destroyed) return;
        await this.cuts?.load(this.hdrFormat, depthState, { gentle: true, pause });
      };
    } else track('Preparing destruction', this.cuts.load(this.hdrFormat, depthState));

    // ---- particles & 1M grains
    const hasFluidFx = !!this.aaa.hasFluidFx;
    this.scatter = scatter && cappedDisplay ? new ScatterBudget() : null;
    this.skyBudget = skyRelief ? new SkyBudget() : null;
    this.partCards = device.createBuffer({ label: 'particle cards', size: this.sim.maxParticles * PART_CARD_BYTES, usage: GPUBufferUsage.STORAGE });
    this.grainIds = grains ? grainBuffer(device,dense ? this.sim.maxParticles : 0) : null;
    const grainBinding=grains ? [this.grainIds] : [];
    this.lParts = layout(device, 'particles draw', [L.buf(0, 'v', true), L.tex(1, 'f', 'float', '2d-array'), L.samp(2, 'f'), L.buf(3, 'v', true), ...(grains ? [L.buf(4,'v',true)] : []), ...(swarm ? [L.tex(5,'f','float','2d-array')] : []), ...(this.sim.powderDrawBuf ? [L.buf(POWDER_DRAW_BINDING,'v',true)] : [])]);
    const tuft = swarm ? tuftView(device) : null;
    this.tuftTex = tuft?.texture || null;
    this.bgParts = bindGroup(device, 'particles draw', this.lParts, [this.sim.particleBuf, this.aaa.fluidFxTex.view, this.sFol, this.partCards,...grainBinding,...(tuft?[tuft]:[]),...(this.sim.powderDrawBuf?[this.sim.powderDrawBuf]:[])]);
    const particleDraw = {
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }],
      depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } };
    track('Preparing particles', renderPipeline(device, 'particles draw', [this.lFrame, this.lParts], particleDrawShader(hasFluidFx, aaa.fluidV2), {...particleDraw,topology:'triangle-strip'}).then(p => { this.pParts = p; }));
    track('Preparing particles', (async () => {
      if (this.sim.powderReady) await this.sim.powderReady;
      if (!this.sim.powderPipeline) return;
      try {
        const points = await grainPipeline(grainWork || this.sim.grainFlow, active =>
          renderPipeline(device,'individual grains',[this.lFrame,this.lParts],powderDraw(GRAIN_STRUCT,active && grainWork,active && this.sim.grainFlow),{...particleDraw,topology:'point-list'}));
        this.pPowder=points.pipeline;
        this.trimGrains=grainWork && points.optimized;
        this.grainFlow=this.sim.grainFlow && points.optimized;
        if(this.sim.grainFlow && !this.grainFlow){
          this.sim.grainFlow=false;
          if(this.sim.powderFallbackCompile){
            try{ this.sim.powderPipeline=await this.sim.powderFallbackCompile(); }catch(_){}
          }
        }
      } catch(error){
        if(!particleDriverError(error))throw error;
        this.sim.powderPipeline=null;
        console.warn('Point rendering unavailable on this adapter',error);
      }
    })());
    this.lPartAirFrame = layout(device, 'particles air frame', [L.ubo(0, 'c'), L.tex(1, 'c', 'float', '2d-array'), L.samp(2, 'c')]);
    this.lPartAir = layout(device, 'particles air', [L.buf(0, 'c', true), L.buf(1, 'c'), ...(grains ? [L.buf(2,'c')] : []), ...(dense ? [L.buf(3,'c',true)] : [])]);
    track('Preparing particles', computePipeline(device, 'particles air', [this.lPartAirFrame, this.lPartAir], particleLookShader(hasFluidFx, aaa.fluidV2)).then(p => { this.pPartAir = p; }));
    this.bgPartAirFrame = this.cloudHist.map((t, i) => bindGroup(device, 'particles air frame ' + i, this.lPartAirFrame, [this.frameUBO, t.view, this.sCloudPic]));
    this.bgPartAir = bindGroup(device, 'particles air', this.lPartAir, [this.sim.particleBuf, this.partCards,...grainBinding,...(dense?[this.sim.censusBuf]:[])]);

    // ---- dust devils, bolts/portals, weather, swordfx, waterballs, hole, portal
    this.lDevil = layout(device, 'devils', [L.tex(0, 'f'), L.samp(1, 'f')]);
    this.bgDevil = bindGroup(device, 'devils', this.lDevil, [this.noiseTex.view, this.sTri]);
    const buildDevil = () => renderPipeline(device, 'devils', [this.lFrame, this.lDevil], DEVILS, {
      topology: 'triangle-list',
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }],
      depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } }).then(p => { if (!this._destroyed) this.pDevil = p; });
    track('Preparing effects', buildDevil());
    track('Preparing effects', renderPipeline(device, 'bolts and portals', [this.lFrame], STREAKS, {
      topology: 'triangle-strip',
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }],
      depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } }).then(p => { this.pStreaks = p; }));
    this._rings = new Float32Array(16); this._times = new Float32Array(16);
    this._spin=new Float64Array(4);
    if (weatherOn || lightPower) {
      this.weatherBudget=new WeatherBudget();
      const seeds=new Float32Array(__WEATHER__);
      this.weatherVB=device.createBuffer({label:'weather instances',size:seeds.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
      device.queue.writeBuffer(this.weatherVB,0,seeds);
      const groups=[this.lFrame];
      if (aaa.fluidV2) {
        const lWake=layout(device,'fluid wake',[L.ubo(0,'v'),L.tex(1,'f','float','2d-array'),L.samp(2,'f'),
          L.tex(3,'f'),L.samp(4,'f')]);
        const fit=windProfile(map.meta.id);
        this.wake=new WindWake(map,this.sim,motes ? MOTE_FLOATS : 0);
        if(motes && fit)this.motes=new MoteField(seeds,fit,this.wake);
        this.wake.valley=aaa.valley;
        this.wakeBuffer=uniformBuffer(device,'wind volumes',this.wake.data.length);
        this.bgWake=bindGroup(device,'fluid wake',lWake,[this.wakeBuffer,aaa.fluidFxTex.view,this.sFol,this.noiseTex.view,this.sTri]);
        groups.push(lWake);
      }
      const airShader=weatherShader(windProfile(map.meta.id),aaa.fluidV2 ? aaa.fxN : 0,aaa.corona);
      track('Preparing weather', renderPipeline(device,'wind and precipitation',groups,airShader,{
        topology:'triangle-strip',
        buffers:[{arrayStride:16,stepMode:'instance',attributes:[{shaderLocation:0,offset:0,format:'float32x4'}]}],
        targets:[{format:this.hdrFormat,blend:{color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}],
        depth:{format:'depth32float',depthWriteEnabled:false,depthCompare:'greater'}
      }).then(p => { this.pWeather = p; }));
    }
    this.swordfx = new SwordFx(this);
    const loadSwordFx = () => this.swordfx?.load(this.hdrFormat, depthState).catch(err => {
      (this.gpuNotes ||= []).push('sword light left out (' + String(err && err.message || err).split('\n')[0].slice(0, 90) + ')'); this.swordfx = null;
    });
    this.waterBalls = new WaterBallView(this);
    const loadWaterBalls = () => this.waterBalls?.load(this.hdrFormat, depthState).catch(err => {
      (this.gpuNotes ||= []).push('water balls left out (' + String(err && err.message || err).split('\n')[0].slice(0, 90) + ')'); this.waterBalls = null;
    });
    const loadHole = () => renderPipeline(device, 'black hole', [this.lFrame, this.lDevil], HOLE, {
      topology: 'triangle-strip',
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }],
      depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } }).then(p => { if (!this._destroyed) this.pHole = p; });
    this.portal = new PortalView(this);
    track('Preparing effects', loadHole());
    if (deferWave2) {
      track('Preparing portals', this.portal.load(map, W, this._lodHeights, { deferWave2: true }));
      this._lazy.waterBalls = loadWaterBalls;
      this._lazy.portals = () => this.portal?.loadWave2();
    } else {
      track('Preparing effects', loadSwordFx());
      track('Preparing effects', loadWaterBalls());
      track('Preparing portals', this.portal.load(map, W, this._lodHeights));
    }

    // ---- final pass
    this.postUBO = uniformBuffer(device, 'post', 32);
    this.shaftUBO = uniformBuffer(device, 'glow and sun beams', 32);
    this.blurUBO = uniformBuffer(device, 'glow spread', 8);
    this.lShaft = layout(device, 'glow and sun beams', [L.ubo(0, 'c'), L.tex(1, 'c'), L.samp(2, 'c'), L.store(3, 'rgba16float')]);
    track('Preparing post', computePipeline(device, 'glow and sun beams', [this.lShaft], GLOW).then(p => { this.pShaft = p; }));
    track('Preparing post', computePipeline(device, 'glow spread', [this.lShaft], BLUR).then(p => { this.pBlur = p; }));
    this.parts.shafts = SHAFTS_ON; this.parts.glow = GLOW_ON; this._shaftOn = false; this._glowOn = false;
    this.lPost = layout(device, 'post', [L.ubo(0, 'vf'), L.tex(1, 'vf'), L.samp(2, 'f'), L.tex(3, 'f'), L.tex(4, 'f'), L.tex(5, 'f', 'float', '3d')]);
    this._pictureTargets();
    track('Preparing post', renderPipeline(device, 'post', [this.lPost], POST, { targets: [{ format: gpu.format }] }).then(p => { this.pPost = p; }));

    // pass descriptors, reused every frame
    this._mainPass = { label: 'picture', colorAttachments: [{ view: this.color.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: { view: this.depth.view, depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 } };
    this._finalPass = { label: 'to screen', colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
    // ---- pure load, for learning the GPU's full clock while loading and for the benchmark's ladder
    this.unit = new LoadUnit(device);
    if (deferWave2 && opts?.deferUnit) this._lazy.unit = () => this.unit?.load();
    else track('Finishing up', this.unit.load());
    this.loadUnits = 0;
    await Promise.all(compileJobs);
    this.bgReady = Promise.resolve();
    // ---- the GPU's own stopwatch, one slot per simulation stage and per drawing pass
    this.timer = null;
    if (gpu.features.has('timestamp-query') && !this.noTimer) {
      const names = [...this.sim.stages.map(st => 'sim: ' + st.name), 'pass: clouds', 'pass: picture', 'pass: to screen', 'load units', 'pass: cloud history', 'pass: far light', 'pass: flowers air', 'pass: cloud edits', 'pass: sword cuts', 'pass: portal view', 'pass: particles air', 'pass: glow and sun beams', 'pass: plant facts'];
      this.timer = new GpuTimer(device, names);
      const nS = this.sim.stages.length;
      this.timer.attach(this._cloudPass, nS); this.timer.attach(this._mainPass, nS + 1); this.timer.attach(this._finalPass, nS + 2);
      for (const d of this._resolvePass) this.timer.attach(d, nS + 4);
      this._tCloud = nS; this._tMain = nS + 1; this._tFinal = nS + 2; this._tUnit = nS + 3; this._tResolve = nS + 4;
      this._tFarLight = nS + 5;          // (far light: timed only on the frames it runs, after a window move or a sun turn)
      this._tAir = nS + 6;               // (the flowers' and grass's air, once per instance: only on frames with any drawn)
      this._tEdit = nS + 7; this.timer.attach(this._editPass, nS + 7);   // (the powers' marks on the clouds: only while there are any)
      this._tCuts = nS + 8;              // (the Sword's carve pass: only on frames with cut work)
      this._tPortal = nS + 9; this.timer.attach(this.portal._pass, nS + 9);   // (the view through a doorway: only while one is drawn)
      this._tPartAir = nS + 10;          // (the particles' look, once per particle: only on frames they are drawn)
      this._tShaft = nS + 11;            // (the glow round bright light, every frame (?glow=0 off), and the sun's beams when it is near the screen)
      this._tFacts = nS + 12;            // (the fields at each drawn plant's foot, read once a plant: only on frames with plants)
      // the stage whose time tells how fast the GPU is clocked: it does the same work whatever is on screen
      this.clockSlot = names.indexOf('sim: light');      // (light: every frame, a fixed sun, no powers; water depth now rests on dry tiles)
    }
    if (directPicture && !gpu.readback && typeof ResizeObserver === 'function') {
      // Chrome hides its bars over several events. Reallocate only at the final
      // size, before acquiring the next surface. The cloud budget stays fixed.
      this.watchSize = new ResizeObserver(() => { this.resizeAfter = performance.now() + 120; });
      this.watchSize.observe(gpu.canvas);
    }
    progress(1, 'Ready');
  }

  _pictureSize() {
    const cv = this.gpu.canvas, w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight);
    const ratio = pixelRatio(window.devicePixelRatio, w, h, cappedDisplay);
    const cw = Math.max(16, Math.round(w * ratio)), ch = Math.max(16, Math.round(h * ratio));
    if (cw === this.cw && ch === this.ch) return false;
    this.cw = cw; this.ch = ch;
    return true;
  }

  _pictureTargets() {
    const device = this.device;
    this.color?.destroy(); this.depth?.destroy(); this.shaftTex?.destroy(); this.glowTex?.destroy();
    this.color = texture2D(device, 'picture', this.cw, this.ch, this.hdrFormat, USE.target);
    this.depth = texture2D(device, 'depth', this.cw, this.ch, 'depth32float', GPUTextureUsage.RENDER_ATTACHMENT);
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING;
    this.shaftW = Math.ceil(this.cw / 4); this.shaftH = Math.ceil(this.ch / 4);
    this.shaftTex = texture2D(device, 'glow and sun beams', this.shaftW, this.shaftH, 'rgba16float', usage);
    this.glowW = Math.ceil(this.cw / 8); this.glowH = Math.ceil(this.ch / 8);
    this.glowTex = texture2D(device, 'glow spread', this.glowW, this.glowH, 'rgba16float', usage);
    this.bgShaft = bindGroup(device, 'glow and sun beams', this.lShaft, [this.shaftUBO, this.color.view, this.sLin, this.shaftTex.view]);
    this.bgBlur = bindGroup(device, 'glow spread', this.lShaft, [this.blurUBO, this.shaftTex.view, this.sLin, this.glowTex.view]);
    this.bgPost = bindGroup(device, 'post', this.lPost, [this.postUBO, this.color.view, this.sLin, this.shaftTex.view, this.glowTex.view, this.aaa.lutTex.view]);
    if (this._mainPass) {
      this._mainPass.colorAttachments[0].view = this.color.view;
      this._mainPass.depthStencilAttachment.view = this.depth.view;
    }
  }

  setResolution(level) { this.resLevel = Math.max(0, Math.min(RES_STEPS.length - 1, level)); this._canvasDirty = true; }
  // On phones and at the two lowest desktop steps, fit the canvas to the picture and let the browser scale it to the
  // screen: the pass to the screen then works 0.75 MP, not 3. (Only on a change of step, never per frame; this.cw/ch
  // and the targets stay as they are; not with the read-back presenter, which sizes the canvas itself. Done at the
  // start of the next frame, before its getCurrentTexture: resizing after a frame was submitted, in the same task,
  // would drop the frame being presented and show it black.)
  _fitCanvas() {
    const gpu = this.gpu; if (!gpu || gpu.readback || !this.cw) return;
    const fit = directPicture || (!cappedDisplay && this.resLevel >= 5);
    const w = fit ? this.renderW : this.cw, h = fit ? this.renderH : this.ch;
    if (w === this.canvasW && h === this.canvasH) return;
    this.canvasW = w; this.canvasH = h; gpu.canvas.width = w; gpu.canvas.height = h;
  }
  // The size of the picture being drawn: an even number of pixels each way, and never more than the targets hold.
  // (The phone's canvas is 2809 wide: rounding that to an even number upward asked for one pixel too many, and
  // the GPU refused every frame at full sharpness. Rounding is downward now, and capped.)
  get renderW() { return Math.min(this.cw, Math.max(8, Math.floor(this.cw * RES_STEPS[this.resLevel] / 2) * 2)); }
  get renderH() { return Math.min(this.ch, Math.max(8, Math.floor(this.ch * RES_STEPS[this.resLevel] / 2) * 2)); }
  megapixels() { return this.renderW * this.renderH / 1e6; }

  // Check before consuming input. A queued frame contains the old camera
  // and the previous thumb position. Bound that delay during slow casts.
  get queueFull() {
    return this._wave2Active ? this._inFlight >= 1 : (performanceMode || ultra) && this._inFlight >= 2;
  }

  // scene: { camera, player, dt, sky: { sunDir, sunColor, skyTop, skyHorizon, fog } }
  frame(scene) {
    const pm = this.pageMarks || (this.pageMarks = new Float64Array(5)); pm[0] = performance.now();   // (page-work marks for the benchmark: start, prepared, encoded, before and after the submit)
    const { device, gpu } = this;
    if (gpu.lost) return;
    if (this._wave2Active && (this._inFlight || 0) >= 1) return;
    if (this.resizeAfter && pm[0] >= this.resizeAfter) {
      this.resizeAfter = 0;
      if (this._pictureSize()) {
        this._pictureTargets();
        this._canvasDirty = true;
        this.onPictureResize?.();
      }
    }
    if (this._canvasDirty) { this._canvasDirty = false; this._fitCanvas(); }
    const cam = scene.camera, w = this.renderW, h = this.renderH;
    // (shown: the clock the picture sways, ripples and flickers by, F.cam.w: it runs at the pace of the world's one
    // clock, which time bent over a wide area slows, stops, hurries or turns back; Powers._clock)
    this.frameNo++; this.time += scene.dt; this.shown = Math.max(0, this.shown + scene.dt * (scene.pace ?? 1));

    // what of the land is in view (this also sets the edges of the view, which the flowers' tiles are tested against)
    this.lod.setDetail(Math.max(20, 44 * Math.min(1, Math.max(0.6, h / 875)) * (this.landDetail ?? 1)));
    if (this.cuts) this.cuts.lodCuts(scene.world.sword, this.lod, cam);      // (the land finer over carved cuts: before choosing its pieces)
    // the Space power's bend (game/bendwarp.js): the strongest lane, for the frame (slots 424..431). The world is drawn
    // moved by it, round the player: what lies outside the view may be drawn into it, so the view's edges are widened
    // for the land's pieces, the flowers and the folk by the most anything is moved (what the lane moves at most, and
    // what it moves the player by)
    const bp = this._bendP ??= new Float32Array(8);
    { let b = null, best = 0.01;
      for (const q of scene.world.bends || []) { const s = Math.abs(Math.log(q.k)) * q.on; if (s > best) { best = s; b = q; } }
      if (!b || !bendParams(b, bp)) bp.fill(0);
      this.lod.slack = bp[7] > 0 ? bendMost(bp) + Math.abs(bendAtPoint(bp, scene.player.x, scene.player.z, this._bendR ??= new Float32Array(3))[0]) + 10 : 0; }
    const nInst = this.parts.terrain ? this.lod.select(cam.viewProj, cam.x, cam.z, cam.y, this.parts.farLand === false) : 0;
    if (nInst) device.queue.writeBuffer(this.instVB, 0, this.lod.inst, 0, nInst * 4);
    this.flowers.markGrown(scene.world.brushes);
    if (!(this.parts.plants && nInst)) { this.flowers.fade = 0; this.flowers.fade2 = 0; this.flowers.fade3 = 0; }
    if (this.parts.plants && nInst) this.flowers.prepare(cam, scene.world.cam, this.lod._planes, this.plantReach); else { this.flowers.count = 0; this.flowers.count2 = 0; this.flowers.count3 = 0; this.sim.floraOn = false; this.sim.giantsOn = false; this.sim.grassOn = false; this.flowers.noRings(); }
    this.sim.setVillageRows(this.folk ? this.folk.ground : null, this.folk ? this.folk.nGround : 0, cam.x, cam.z, this.parts.folk !== false && (this.sim.floraOn || this.sim.grassOn || this.flowers.farCount > 0) && (this.plantReach ?? 1) > 0.36);   // (village yards, paths and crops for the grass: look-5; off at the plants knob's lowest level)
    const u = this.frameUBO.data, sky = scene.sky;
    const front=this.aaa.valley?.front;
    if(front?.prepare(scene.world.time,squallWeight(scene.world))){
      device.queue.writeBuffer(this.aaa.windBuf,this.aaa.windBuf.size-front.surface.byteLength,front.surface);
    }
    u.set(cam.viewProj, 0);
    if(steadySky)skyRays(u,cam);else u.set(cam.invViewProj, 16);
    u[39]=sky.twilight||0;
    u[32] = cam.x; u[33] = cam.y; u[34] = cam.z; u[35] = this.shown;
    u[36] = sky.sunDir[0]; u[37] = sky.sunDir[1]; u[38] = sky.sunDir[2];
    u[40] = sky.sunColor[0]; u[41] = sky.sunColor[1]; u[42] = sky.sunColor[2]; u[43] = sky.sunColor[3];
    u[44] = sky.skyTop[0]; u[45] = sky.skyTop[1]; u[46] = sky.skyTop[2];
    u[48] = sky.skyHorizon[0]; u[49] = sky.skyHorizon[1]; u[50] = sky.skyHorizon[2];
    u[52] = sky.fog[0]; u[53] = sky.fog[1]; u[54] = sky.fog[2]; u[55] = sky.fog[3];
    u[56] = this.map.size; u[57] = this.map.cell; u[58] = this.map.n; u[59] = this.map.meta.seaLevel;
    u[60] = w; u[61] = h; u[62] = 1 / w; u[63] = 1 / h;
    u[64] = this.lod.range0; u[65] = 0.7; u[66] = this.lod.hc; u[67] = 0;
    u[68] = scene.player.x; u[69] = scene.player.y; u[70] = scene.player.z; u[71] = scene.player.yaw;
    const pool = this.sim.particleBudget, requested = this.sim.particleCount;
    const visiblePool = pool.update(requested, this.scatter ? this.scatter.update(this.sim,scene) : requested, scene.playerDt || scene.dt || 1/30);
    u[251] = pool.edge;  // F.flora[6].w, last visible particle slot before workgroup rounding
    u[72] = smoothClouds || stillClouds ? depthPhase(this.frameNo) : this.frameNo;
    u[73] = scene.dt; u[74] = this.scatter ? this.scatter.pressure : 0; u[75] = 2 * Math.tan(cam.fov / 2) / h;
    // the camera's right and up, for cards that face the eye (rows of the view matrix)
    u[84] = 128; u[85] = (this.sim.fineOrigin[0] + 256) * 0.25; u[86] = (this.sim.fineOrigin[1] + 256) * 0.25;
    u[76] = cam.view[0]; u[77] = cam.view[4]; u[78] = cam.view[8]; u[80] = cam.view[1]; u[81] = cam.view[5]; u[82] = cam.view[9];
    this.plants.glide(this.plantReach * (this.groveReach ?? 1), this.treeLetGo ?? 1, scene.dt); u[83] = this.plants.groveR; u[87] = this.plants.letGo;   // (the far groves' reach, m; the trees' let-go scale)
    const wnd = scene.world.wind, wsp = Math.hypot(wnd[0], wnd[1]) || 1;
    // (the way the sand ripples lie is the prevailing wind's: they form over hours, not with each shift of the breeze)
    const wb = scene.world.windBase || wnd, wbl = Math.hypot(wb[0], wb[1]) || 1;
    u[88] = wb[0] / wbl; u[89] = wb[1] / wbl; u[90] = wsp; u[91] = scene.world.gust || 0;
    if (scene.world.drift) u.set(scene.world.drift, 364);
    u[92] = scene.storm || 0; u[93] = sky.hazeHeight || 260; u[94] = sky.hazeLow ?? sky.hazeFloor ?? 0; u[95] = this.plantReach;
    u[96] = sky.skyMid[0]; u[97] = sky.skyMid[1]; u[98] = sky.skyMid[2]; u[99] = sky.farHaze || 16000;
    if (scene.whirls) { u.set(scene.whirls, 100); u.set(scene.whirlY, 124);
      const on=scene.whirlOn,rf=scene.whirlRoof;
      for(let i=0;i<4;i++){
        const roof=rf?.[i]||0;
        u[128+i]=orbit ? spinWord(this._spin,i,scene.whirls,scene.dt*(scene.pace??1),on[i],roof) :
          on[i]+.25*Math.min(1,Math.max(0,roof));
      }
    }
    if (scene.reticle) u.set(scene.reticle, 116);
    const lf = sky.leaf || [0.80, 0.40, 0.08, 1]; u[132] = lf[0]; u[133] = lf[1]; u[134] = lf[2]; u[135] = lf[3];
    u.set(this.sim.streams, 136);
    if (scene.hole) u.set(scene.hole, 168);
    u.set(this.palette, 176);
    // the newer powers: bolts, mist and the height of its floors, a bolt's flash, rings of force and time bent (from
    // the brushes), the holes of space
    const fx = scene.fx;
    if (fx) { u.set(fx.bolts, 264); u.set(fx.fogs, 280); u.set(fx.fogY, 312); u[320] = fx.flash; u[321] = fx.linked || 0; u[322] = fx.anyFog || 0; u.set(fx.portals, 340); u[420] = fx.portalYaw ? fx.portalYaw[0] : 0; u[421] = fx.portalYaw ? fx.portalYaw[1] : 0; if (fx.mist) u.set(fx.mist, 432);
      if (fx.bolts2) { u.set(fx.bolts2, 476); u.set(fx.boltx, 492); u.set(fx.orb, 588); } }
    { const r = this._rings, t = this._times, b = scene.world.brushes; r.fill(0); t.fill(0); let n = 0, m = 0;
      for (let i = 0; i < 8; i++) {
        const k = i * 12;
        if (b[k + 3] === 15 && b[k + 6] > 0 && n < 4) { r[n * 4] = b[k]; r[n * 4 + 1] = b[k + 1]; r[n * 4 + 2] = b[k + 7]; r[n * 4 + 3] = Math.min(1, b[k + 6]) * (1 - Math.min(1, b[k + 7] / Math.max(b[k + 2], 1))); n++; }
        else if (b[k + 3] === 16 && b[k + 6] > 0 && m < 4 && b[k + 4] === 0 && b[k + 5] === 0) {   // (a half-plane time brush, the Sword's Time Cut, greys its side through the post seam instead)
          // how strongly it shows (see timeShown: by how much time is changed, less over a wide area, and as the power comes on)
          const md = Math.round(b[k + 7]);
          t[m * 4] = b[k]; t[m * 4 + 1] = b[k + 1]; t[m * 4 + 2] = b[k + 2]; t[m * 4 + 3] = (md === 3 ? 4 : md + 1) + Math.min(0.999, Math.max(0.001, timeShown(b[k + 6], md, b[k + 2], b[k + 11]))); m++;
        }
      }
      u.set(r, 324); u.set(t, 348);
      u[323] = m > 0 ? 1 : 0; }
    u.set(this.flora, 224); u[244] = this.flowers.mid[0]; u[245] = this.flowers.mid[1]; u[246] = this.flowers.fade;
    u[248] = this.flowers.mid2[0]; u[249] = this.flowers.mid2[1]; u[250] = this.flowers.fade2;
    if(sward){u[244]=u[248]=cam.x;u[245]=u[249]=cam.z;}
    u[252] = this.flowers.mid3[0]; u[253] = this.flowers.mid3[1]; u[254] = this.flowers.fade3; u.set(this.grass, 256);
    u[255] = BANK_DRAW_CAP * (this.sim.powderScale ?? 1);
    u.set(this.farView, 368);
    u.set(this.worldPos, 380);
    u[416] = this.farShape ?? 1;
    this.weatherCount=weatherOn && this.weatherBudget && this.parts.particles
      ? this.weatherBudget.prepare(u,scene,this.sim.probe[52],this.map.meta.id==='snow') : 0;
    if (this.wake) {
      if (this.parts.particles) {
        const scale=this.weatherBudget.scale*(1-.7*u[74]);
        const count=this.wake.update(scene.dt,scene.player,wnd,Math.abs(u[419]),scale,scene.whirls,this.sim.streams,this._rings,squallWeight(scene.world),scene.world.brushes);
        this.wake.data[0]=this.weatherCount;
        const extra=this.motes?.prepare(u,this.weatherCount,scene,this.sim.streams);
        this.weatherCount+=count;
        if(this.weatherCount)device.queue.writeBuffer(this.wakeBuffer,0,this.wake.data,0,extra || 4+WAKE_STRIDE*count);
      } else this.wake.reset();
    }
    if(this.aaa.bakeSun)u.set(this.aaa.bakeSun,596);
    if(this.aaa.micro)u[599]+=1;
    u[603]=0;
    if(lantern){
      u[867]=0;
      if(this.parts.lamp!==false && scene.light?.zone)u.set(scene.light.zone,864);
    }
    if(lightPower && scene.light?.power>0 && this.parts.lamp!==false){
      scene.light.write(u,this.frameUBO.u32,this.weatherCount);
      this.weatherCount+=10;
    }else if(!sandboxV2 && lightPower && (scene.arcana?.count || scene.arcana?.flash?.life>0 || scene.arcana?.burst?.life>0) && this.parts.lamp!==false){
      const spill=scene.arcana.spill(this.sim.map);
      if(spill)spill.write(u,this.frameUBO.u32,this.weatherCount);
    }
    if(sandboxV2){
      this._packDynLights(u,scene);
      // Reuse the terrain visibility grid for the lead spell while the
      // orb is idle. Keep the lamp itself off to avoid a second warm light.
      if(this.spellShadow){
        if(u[603]<=0 && u[DYN_FRAME+3]>0){
          this.spellShadow.traceSource(this.sim.map,u[DYN_FRAME],u[DYN_FRAME+1],u[DYN_FRAME+2],scene.dt);
          this.frameUBO.u32.set(this.spellShadow.visibility,608);
        }else this.spellShadow.fresh=true;
      }
    }
    u.set(bp, 424);                 // (the bend: see above)
    u.set(cam.viewProj, 460);       // (picVP: the clouds' picture is read through the main eye)
    if (skyFit && phonePace) fitSky(this,w,h,this.skyBudget?.update(scene));
    const hwv = skyFit && phonePace ? this.skyCols : Math.min(this.halfW, Math.max(8, Math.ceil(w / 2)));
    const hhv = skyFit && phonePace ? this.skyRows : Math.min(this.halfH, Math.max(8, Math.ceil(h / 2)));
    const cwv = Math.ceil(hwv / 2), chv = Math.ceil(hhv / 2);
    this.marchW = cwv; this.marchH = chv;
    this._cloudPix = h / (2 * hhv);         // (picture pixels to a half-size one: 1, or more over the cap)
    this._skyUniforms(u, scene, hwv, hhv, cwv, chv);

    const p = this.postUBO.data;
    const twilight = sky.twilight || 0;
    p[0] = w / this.cw; p[1] = h / this.ch; p[2] = (w - 0.5) / this.cw; p[3] = (h - 0.5) / this.ch;
    p[4] = (sky.exposure || 0.72) * exposureScale(twilight) * (1 + 0.9 * (scene.fx ? scene.fx.flash : 0));
    p[5] = scene.hurt || 0;
    this.sharpen ??= (q => q === null ? (clearLight ? .135 : .07) : +q || 0)(typeof location !== 'undefined' ? new URLSearchParams(location.search).get('sharpen') : null);
    // Use the existing contrast-limited filter only on reduced pictures.
    const sharpMix = phonePace ? ss(1, .86, RES_STEPS[this.resLevel]) :
      this.resLevel >= 5 ? ss(.9, .5, w / this.cw) : 0;
    p[6] = !bypass && this.sharpen > 0 ? this.sharpen * sharpMix : 0;
    this._swordSeam(scene.world.sword, cam, scene.player, p);
    p[15] = ss(.65, 1, twilight);
    this._sunGlare(sky, cam, w, h, p);
    this._glowAndBeams(sky, cam, w, h, p);
    p[31]=this.aaa.natural?1:0;
    device.queue.writeBuffer(this.postUBO, 0, p);

    const pl = scene.player, fu = this.figUBO.data;
    fu[0] = pl.x; fu[1] = pl.y; fu[2] = pl.z; fu[3] = pl.yaw; fu[4] = pl.stride; fu[5] = pl.flying ? (pl.airSpeed || 0) : pl.speed; fu[6] = pl.onGround ? 0 : 1; fu[7] = pl.flyBlend || 0;
    const sw = scene.world.sword; if (sw) fu.set(sw.pose, 8); else { fu[8] = 0; fu[9] = 0; fu[10] = 0; fu[11] = 0; }
    this.robe.step(scene.dt || 1 / 30, pl, fu);
    this.traveller?.step(this, scene, fu);
    if (castShadow && u[603]>0) writeCaster(u, this.parts.figure && this.traveller?.motion, pl.yaw);
    if(this.grainFlow)this.sim.powderClock.presentation(u,GRAIN_FRAME,this.sim.steps,
      this.parts.sim ? scene.world.particleBall : null,
      this.parts.sim ? scene.world.whirls : null, this.sim.ubo.data, SIM_WHIRLS);
    device.queue.writeBuffer(this.frameUBO, 0, u);
    // Prepare both views from the same animation sample.
    const portals = scene.world && scene.world.portals; this.portal.prepare(portals, u, cam, w, h);
    device.queue.writeBuffer(this.figUBO, 0, fu);
    this.swordfx?.prepare(sw, cam, scene.player);
    this.waterBalls?.prepare(scene.world.waterBalls);
    if (this.parts.folk) { this.folk.stones = scene.arcana?.keep || null; this.folk.prepare(cam, h); }
    this.bossDraw?.prepare(scene.arcana?.encounters, cam, scene.playerDt || 1/30);
    this.arcanaDraw?.prepare(scene.arcana, cam);
    pm[1] = performance.now();

    const c = this.counts; c.passes = 0; c.draws = 0; c.tris = 0; c.instances = nInst; c.stages = 0;
    const enc = device.createCommandEncoder();

    // ---- the world moves on by one step
    const timer = this.timer;
    if (timer) timer.begin();
    scene.world.viewW = w; scene.world.viewH = h; scene.world.pxAt1m = 2 * Math.tan(cam.fov / 2) / h;
    if (this.parts.sim) c.stages = this.sim.step(enc, scene.world, timer);
    if (this.cuts) this.cuts.encode(enc, scene.world.sword);
    if (this.parts.terrain) this.farLight.encode(enc, sky.sunDir, false, this.timer, this._tFarLight);
    if (this.loadUnits > 0) this.unit.run(enc, this.loadUnits, timer ? timer.compute(this._tUnit) : undefined);

    // ---- clouds: marched into their own small picture, then settled into this frame's history (with their shadow)
    const cur = this.cloudCur, prev = 1 - cur;
    const ed = this.cloudEdit;
    if (ed.clear) { enc.beginRenderPass(this._editClearPass).end(); ed.clear = false; }
    if (this.parts.clouds && ed.run) {
      const ep = enc.beginRenderPass(this._editPass); c.passes++; if (timer) timer.mark(this._tEdit);
      ep.setPipeline(this.pEdit); ep.setBindGroup(0, this.bgEdit);
      // (only the box anything was painted in: outside it the map is empty, and stays so)
      let m = 0;
      for (let i = 0; i < ed.nx; i++) for (let j = 0; j < ed.ny; j++, m++) {
        const x = ed.rx[i * 2], w = ed.rx[i * 2 + 1], y = ed.ry[j * 2], hh = ed.ry[j * 2 + 1];
        ep.setScissorRect(x, y, w, hh); ep.draw(3); c.draws++;
        const cp = this._editCopy[m]; cp[0].origin.x = cp[1].origin.x = x; cp[0].origin.y = cp[1].origin.y = y; cp[2][0] = w; cp[2][1] = hh;
      }
      ep.end();
      for (let i = 0; i < m; i++) { const cp = this._editCopy[i]; enc.copyTextureToTexture(cp[0], cp[1], cp[2]); }
    }
    if (this.parts.clouds) {
      const cp = enc.beginRenderPass(this._cloudPass); c.passes++; if (timer) timer.mark(this._tCloud);
      cp.setViewport(0, 0, cwv, chv, 0, 1); cp.setScissorRect(0, 0, cwv, chv);
      // (with the powers' marks only while there are any: otherwise the shaders the phone has always run)
      cp.setPipeline(this.pVol); cp.setBindGroup(0, this.bgFrames[prev]); cp.setBindGroup(1, this.bgVol[this.sim.schedule * Sim.CYCLE + this.sim.phase]);
      cp.setBindGroup(2, this.bgMarchSub); cp.draw(3); c.draws++; c.tris++;
      cp.end();
    }
    {
      // (switched off, the history is only cleared: no cloud, no shadow)
      const rp = enc.beginRenderPass(this._resolvePass[cur]); c.passes++; if (timer) timer.mark(this._tResolve);
      if (this.parts.clouds) {
        rp.setBindGroup(0, this.bgFrames[prev]);
        rp.setViewport(0, 0, hwv, hhv, 0, 1); rp.setScissorRect(0, 0, hwv, hhv);
        rp.setPipeline(this.pResolve); rp.setBindGroup(1, this.bgResolve); rp.draw(3); c.draws++;
        rp.setViewport(0, 0, SHADOW_N, SHADOW_N, 0, 1); rp.setScissorRect(0, 0, SHADOW_N, SHADOW_N);
        rp.setPipeline(this.pVolShadow); rp.setBindGroup(1, this.bgVol[this.sim.schedule * Sim.CYCLE + this.sim.phase]);
        rp.setBindGroup(2, this.bgResolve); rp.draw(3); c.draws++;
      }
      rp.end();
    }
    this.bgFrame = this.bgFrames[cur]; this.cloudCur = prev;
    // ---- the air in front of the flowers and grass, once per instance, from this frame's cloud picture
    if (this.parts.plants && nInst && (this.flowers.count || this.flowers.count2 || this.flowers.count3 || this.flowers.farCount)) this.flowers.encodeAir(enc, cur, this.parts, timer ? (this._airDesc ??= () => this.timer.compute(this._tAir)) : undefined);
    // ---- the look of every particle (its colour, lit and through the air, and its card's size and facing), once per
    // particle instead of once per corner, from this frame's cloud picture and the particles' step (the drawing's gate)
    if (this.parts.particles && this.parts.sim) {
      if (grains) { enc.clearBuffer(this.grainIds,4,4); enc.clearBuffer(this.grainIds,16,4); }
      if (dense) enc.clearBuffer(this.grainIds,4*(CARD_COMMAND+1),16);
      if (swarm) enc.clearBuffer(this.grainIds,this.grainIds.size-4,4);
      const ap = enc.beginComputePass(timer ? timer.compute(this._tPartAir) : undefined);
      ap.setPipeline(this.pPartAir); ap.setBindGroup(0, this.bgPartAirFrame[cur]); ap.setBindGroup(1, this.bgPartAir);
      ap.dispatchWorkgroups(Math.ceil(visiblePool / 64)); ap.end();
      if (grains) this.sim.countGrains(enc,this.grainIds);
    }

    // ---- the view through a doorway of space (from the eye carried through it), before the picture that shows it
    this.portal.encode(enc, this.bgFrames.indexOf(this.bgFrame), c);
    // ---- the picture
    if (this.cuts) this.cuts.prepare(cam, scene.world.sword, w, h); this.plants.cutTrees?.(scene.world.sword, this.map);
    // (which plants this frame draws, and the fields at the foot of each read once a plant, before the picture's pass)
    const plantsOn = this.parts.plants && this.plants.count && nInst;
    if (plantsOn) {
      this.plants.prepare(cam, this._seen, this.plantReach, Math.max(0, cam.y - this.map.solidAt(cam.x, cam.z)), this.parts);
      if (this.plants.encodeFacts(enc, timer ? (this._factDesc ??= () => this.timer.compute(this._tFacts)) : undefined)) c.passes++;
    }
    const mp = enc.beginRenderPass(this._mainPass); c.passes++; if (timer) timer.mark(this._tMain);
    mp.setViewport(0, 0, w, h, 0, 1); mp.setScissorRect(0, 0, w, h);
    mp.setBindGroup(0, this.bgFrame);
    // (the doorways first, writing depth: what stands behind one is then not painted at all)
    if (portals && portals[3] > 0) this.portal.drawOvals(mp, c);
    // (what stands on the land first, nearest first, and the land after it: the land's painting is the dearest
    // per pixel, and every pixel already covered by grass or a flower is then skipped)
    if (plantsOn) { this.plants.draw(mp, cam, this._seen, this.parts); c.draws += this.plants.draws; c.tris += this.plants.tris; }
    if (this.flowers.count || this.flowers.count2 || this.flowers.count3 || this.flowers.farCount) { this.flowers.draw(mp, this.parts); c.draws += this.flowers.draws; c.tris += this.flowers.tris; }
    // (villagers, animals and houses before the land too, for the same reason)
    if (this.parts.folk) this.folk.drawSolid(mp, c);
    this.bossDraw?.draw(mp,c);
    this.arcanaDraw?.solid(mp,c);
    if (this.parts.folk) this.folk.drawFar(mp, c);          // (villages afar, fences)
    // (the Sword: cut bodies and tree pieces, the figure, then the cuts' faces, all before the land, so that what
    // stands in a cut shows and the land fails over the opening: DESIGN.md 3.6)
    if (this.parts.sword !== false) { this.folk.drawCut?.(mp, c); this.plants.drawCut?.(mp, c); }
    if (this.parts.figure) this.drawFigure(mp, this.sim.schedule * Sim.CYCLE + this.sim.phase, c);
    if (this.cuts) this.cuts.draw(mp, c);
    this.waterBalls?.draw(mp, c);
    if (nInst) {
      mp.setPipeline(this.pTerrain); mp.setBindGroup(1, this.bgTerrain[this.sim.schedule * Sim.CYCLE + this.sim.phase]);
      mp.setVertexBuffer(0, this.gridVB); mp.setVertexBuffer(1, this.instVB); mp.setIndexBuffer(this.gridIB, 'uint16');
      mp.drawIndexed(this.gridIndexCount, nInst); c.draws++; c.tris += this.lod.tris;
    }
    if (this.parts.folk) this.folk.drawGround(mp, c);       // (fields, paths, roads round villages)
    if (this.parts.folk) this.folk.drawShadows(mp, c);
    this.bossDraw?.drawShadow(mp,c);
    // (the trees' shadows: noted as the trees were drawn above, none when they were not)
    if (this.parts.plants && this.plants.count && nInst && this.parts.trees !== false && this.parts.treeShadows !== false) this.plants.drawShadows(mp, c);
    // (alpha-cutout tree crowns, bushes, sword ferns, vines & distant TREE_FAR billboards draw AFTER terrain + shadows
    //  so Adreno 740 keeps full LRZ Early-Z for terrain, and hidden foliage behind hills/trunks is Early-Z culled!)
    if (this.parts.plants && this.plants.count && nInst) this.plants.drawCutout(mp, c, this.parts);
    if (this.parts.sky) {
      mp.setPipeline(this.pSky);
      if(this.skyGroup)mp.setBindGroup(1,this.skyGroup);
      mp.draw(3); c.draws++; c.tris++;
    }
    if (this.parts.particles && this.parts.sim) {
      mp.setPipeline(this.pParts); mp.setBindGroup(1, this.bgParts);
      if(dense)mp.drawIndirect(this.grainIds,4*CARD_COMMAND);
      else mp.draw(4,visiblePool);
      c.draws++; c.tris += (dense ? this.sim.drawnCards : visiblePool) * 2;
      if (grains) { mp.drawIndirect(this.grainIds,0); c.draws++; c.tris+=2*this.sim.census[0]; }
      if(this.pPowder && (this.sim.powderDrawBuf || RESIDENT || this.sim.powderTime>0)){
        mp.setPipeline(this.pPowder);
        drawPowder(mp,this.sim,this.sim.powderDrawBuf);
        c.draws += this.sim.powderDrawBuf ? 4 : 1;
      }
    }
    if (this.weatherCount) {
      mp.setPipeline(this.pWeather); mp.setVertexBuffer(0,this.weatherVB);
      if(this.bgWake)mp.setBindGroup(1,this.bgWake);
      mp.draw(8,this.weatherCount); c.draws++; c.tris+=this.weatherCount*6;
    }
    if (scene.fx && scene.fx.streaks) { mp.setPipeline(this.pStreaks); mp.draw(2 * (STREAK_SEG + 1), STREAK_N); c.draws++; c.tris += STREAK_N * STREAK_SEG * 2; }
    if (this.swordfx && this.parts.sword !== false) this.swordfx.draw(mp, c);
    this.arcanaDraw?.draw(mp,c);
    if (this.parts.figure) this.traveller?.drawLight(mp, this.sim.schedule * Sim.CYCLE + this.sim.phase, c);
    if (this.pHole && scene.hole && scene.hole[3] > 0) { mp.setPipeline(this.pHole); mp.setBindGroup(1, this.bgDevil); mp.draw(4); c.draws++; c.tris += 2; }
    const wl = scene.whirls;
    if (this.pDevil && wl && (wl[3] > 0 || wl[7] > 0 || wl[11] > 0 || wl[15] > 0)) { mp.setPipeline(this.pDevil); mp.setBindGroup(1, this.bgDevil); mp.draw(DEVIL_VERTS, 4); c.draws++; c.tris += DEVIL_VERTS / 3 * 4; }
    if (this.parts.folk) this.folk.drawSmoke(mp, c);        // (chimney smoke)
    if (this.parts.folk) this.folk.drawMarks(mp, c);
    mp.end();

    // ---- the glow round bright light and the sun's beams, from the picture (the beams only on frames the sun is on the
    // screen or near it)
    if (this._glowOn || this._shaftOn) {
      const sp = enc.beginComputePass(timer ? timer.compute(this._tShaft) : undefined); c.passes++;
      sp.setPipeline(this.pShaft); sp.setBindGroup(0, this.bgShaft);
      sp.dispatchWorkgroups(Math.ceil(this.shaftUBO.data[20] / 8), Math.ceil(this.shaftUBO.data[21] / 8));
      if (this._glowOn) { sp.setPipeline(this.pBlur); sp.setBindGroup(0, this.bgBlur); sp.dispatchWorkgroups(Math.ceil(this.blurUBO.data[0] / 8), Math.ceil(this.blurUBO.data[1] / 8)); }
      sp.end();
    }

    // ---- to the screen
    let after = null;
    pm[2] = performance.now();
    this._finalPass.colorAttachments[0].view = gpu.readback ? this.presentTex.view : gpu.context.getCurrentTexture().createView();
    const fp = enc.beginRenderPass(this._finalPass); c.passes++; if (timer) timer.mark(this._tFinal);
    fp.setPipeline(this.pPost); fp.setBindGroup(0, this.bgPost); fp.draw(3); c.draws++; c.tris++;
    fp.end();
    if (gpu.readback) after = readbackPresent(gpu, enc, this.presentTex, this.cw, this.ch);
    if (timer) timer.resolve(enc, this.frameNo);

    pm[3] = performance.now();
    device.queue.submit([enc.finish()]);
    pm[4] = performance.now();
    this._inFlight = (this._inFlight || 0) + 1;
    if (this.parts.sim) this.sim.afterSubmit();
    if (timer) timer.afterSubmit();
    if (after) after();
    {
      const t0 = performance.now(), no = this.frameNo;
      device.queue.onSubmittedWorkDone().then(() => {
        this._inFlight = Math.max(0, this._inFlight - 1);
        if (this.onGpuDone) this.onGpuDone(no, performance.now() - t0);
      }, () => { this._inFlight = Math.max(0, this._inFlight - 1); });
    }
  }

  // The window has moved through the world by (dx, dz) metres (the map's arrays are already moved along and
  // filled): everything on the GPU that is held in window coordinates moves along with it.
  shift(dx, dz) {
    const map = this.map, n = map.n, sim = this.sim;
    const tShift=performance.now();
    sim.shift(dx, dz);
    this.shiftSimMs=performance.now()-tShift;
    this.wake?.shift(dx,dz);
    // the ground's kinds, as the pictures that never change are moved (through the scratch picture of its format)
    if (map.paint) {
      const di = Math.round(dx / map.cell), dj = Math.round(dz / map.cell), enc = this.device.createCommandEncoder({ label: 'ground kinds move' }), sc = sim.scratch['rgba8unorm'];
      enc.copyTextureToTexture({ texture: this.paintTex, origin: [Math.max(di, 0), Math.max(dj, 0), 0] }, { texture: sc, origin: [Math.max(-di, 0), Math.max(-dj, 0), 0] }, [n - Math.abs(di), n - Math.abs(dj), 1]);
      enc.copyTextureToTexture({ texture: sc }, { texture: this.paintTex }, [n, n, 1]);
      this.device.queue.submit([enc.finish()]);
      const rects = [];
      if (di > 0) rects.push([n - di, 0, di, n]); else if (di < 0) rects.push([0, 0, -di, n]);
      if (dj > 0) rects.push([0, n - dj, n, dj]); else if (dj < 0) rects.push([0, 0, n, -dj]);
      for (const [i0, j0, w, h] of rects) {
        const d = new Uint8Array(w * h * 4);
        for (let j = 0; j < h; j++) d.set(map.paint.subarray(((j0 + j) * n + i0) * 4, ((j0 + j) * n + i0 + w) * 4), j * w * 4);
        this.device.queue.writeTexture({ texture: this.paintTex, origin: [i0, j0, 0] }, d, { bytesPerRow: w * 4 }, [w, h]);
      }
    }
    this.worldPos[0] += dx; this.worldPos[1] += dz;
    this.lod.setWindow(this.worldPos[2], this.worldPos[0], this.worldPos[1]);
    if (this.portal) this.portal.setWindow(this.worldPos[2], this.worldPos[0], this.worldPos[1]);
    const tPlants=performance.now();
    this.plants.reload(map.plants);
    this.shiftPlantsMs=performance.now()-tPlants;
    this.flowers.shift(dx, dz);
    // (pieces of the land kept while the window was away come back with their flowers and grass: mark them grown again)
    const gb = sim.grownBack;
    if (gb && gb.length) { const c = map.cell; for (let k = 0; k < gb.length; k += 3) this.flowers.markRect(gb[k] * c, gb[k + 1] * c, gb[k + 2] * c); gb.length = 0; }
    this.folk.shift(dx, dz);
    // (moves within 8 steps of each other add up: the strips of both are set afresh)
    // (the strips stay forced for 8 simulation steps: the body does a quarter a step, so 4 steps write every cell once
    // and 8 write both its copies; for fewer the wrapped clouds of the box's far side still showed at its near rim)
    if (this._volShift) { const ms = this._volShift, now = this.sim.steps; if (now < ms[2] && ms[2] - now <= 8) { ms[0] += dx; ms[1] += dz; } else { ms[0] = dx; ms[1] = dz; } ms[2] = now + 8; }
    this.cuts?.shift(dx, dz);
  }

  // The sun on the screen, for its glare in the last pass (wgsl/post.js): post[16..17] its place (uv, down the
  // screen), post[18] how far inside the screen it is (0 behind the eye or off the screen, eased in over the last 4 %
  // of the screen's height at the edges, so the glare comes and goes smoothly), post[19] its disc's light in the
  // picture unhidden (skyColor in common.js: 34 x the sun's colour at its middle); post[20..22] the glare's colour,
  // post[23] the screen's width over its height; post[24] the reach of the nine reads over the disc, in picture texels
  // (half the disc's radius, 1.09 degrees). No allocation.
  // Pack up to 8 colored dynamic world lights into Frame UBO [DYN_FRAME .. DYN_FRAME + 63]
  // (0 extra texture slots; zero heap allocation).
  _packDynLights(u, scene) {
    let n = 0;
    if (this.parts?.lamp === false) {
      u.fill(0, DYN_FRAME, DYN_FRAME + 64);
      return;
    }
    const add = (x, y, z, radius, r, g, b, power) => {
      if (n >= 8 || !(radius > 0.5) || !(power > 0.002)) return;
      // The same impact can appear as a flash, an arc and a heat brush.
      // Share one slot and smoothly hand off to the fading fire.
      for (let i = 0; i < n; i++) {
        const p = DYN_FRAME + i * 4, c = p + 32;
        const dx = x - u[p], dy = y - u[p+1], dz = z - u[p+2];
        if (dx*dx + dy*dy + dz*dz > 3.24) continue;
        const weight = power / (power + u[c+3]);
        u[p] += weight * dx; u[p+1] += weight * dy; u[p+2] += weight * dz;
        u[p+3] += weight * (1 / radius - u[p+3]);
        u[c] += weight * (r - u[c]); u[c+1] += weight * (g - u[c+1]); u[c+2] += weight * (b - u[c+2]);
        u[c+3] = Math.max(power, u[c+3]);
        return;
      }
      const po = DYN_FRAME + n * 4, co = DYN_FRAME + 32 + n * 4;
      u[po] = x; u[po + 1] = y; u[po + 2] = z; u[po + 3] = 1 / radius;
      u[co] = r; u[co + 1] = g; u[co + 2] = b; u[co + 3] = power;
      n++;
    };
    const ar = scene.arcana;
    if (ar) {
      const b = ar.burst;
      if (b && b.life > 0) {
        const k = b.life / 0.68, pw = 4.5 * b.power * k * k;
        if (b.sky || b.wet) add(b.x, b.y + 1.5, b.z, Math.max(14, b.r * 2.8), 0.62, 0.82, 1.10, pw);
        else add(b.x, b.y + 1.5, b.z, Math.max(16, b.r * 3.0), 1, 0.83, 0.62, pw);
      }
      const fl = ar.flash;
      if (fl && fl.life > 0) {
        const k = fl.life / 0.38;
        add(fl.x, fl.y + 1.0, fl.z, Math.max(10, fl.r * 1.4), 1, 0.88, 0.73, fl.power * k * k);
      }
      for (let i = 0; i < ar.count && n < 5; i++) {
        const e = ar.effects[i];
        if (!e || e.alpha <= 0) continue;
        // Scatter a less saturated version of the emitter colour. Direction
        // is a unit vector on stars and walls, a displacement on ribbons.
        const blue = e.tint === BLUE, red = e.tint === CRIMSON;
        const r = blue ? .48 : 1, g = blue ? .76 : red ? .34 : .83, b = blue ? 1.1 : red ? .28 : .62;
        if (e.type === STAR) add(e.x, e.y, e.z, 12 + e.r * 5.5, r, g, b, (.65 + .63 * e.r) * e.alpha);
        else if (e.type === WALL) add(e.x, e.y + 1.4, e.z, 12 + e.r * 1.6, 1, .61, .31, 2.2 * e.alpha);
        else if (e.type === BOLT || e.type === FORK || e.type === BEAM) {
          const t = e.type === BEAM ? .85 : .5;
          add(e.x + e.dx*t, e.y + e.dy*t, e.z + e.dz*t, 16, r, g, b, 1.7 * e.alpha);
        } else if (e.type === RUPTURE) add(e.x, e.y + 1, e.z, Math.max(10, e.r * 4.5), r, g, b, 1.25 * e.alpha);
        else if (e.type === DOME) add(e.x, e.y + 1, e.z, Math.max(10, e.r * 4.5), r, g, b, 1.25 * e.alpha);
      }
    }
    const br = scene.world?.brushes;
    if (br) {
      for (let i = 0; i < 8 && n < 7; i++) {
        const k = i * 12, kind = br[k + 3], s = br[k + 6];
        if (s <= 0) continue;
        const x = br[k], z = br[k + 1], r = br[k + 2], mode = br[k + 7], y = br[k + 10];
        if (kind === 2 && mode < 2.5) {
          // Fireballs (mode=2), active fire bursts & held flame
          const isBall = Math.abs(mode - 2) < 0.3;
          const rad = isBall ? Math.max(12, r * 6.5) : Math.max(10, Math.min(48, r * 2.2));
          const pw = isBall ? 2.1 : Math.min(2.6, s / 1850);
          // A swept fire wall writes opposite ends of its segment here.
          const cx = isBall ? x : .5 * (x + br[k+8]), cz = isBall ? z : .5 * (z + br[k+9]);
          add(cx, y + (isBall ? 0 : 1.6), cz, rad, 1, 0.58, 0.27, pw);
        } else if (kind === 6) {
          add(x, y + 2.0, z, Math.max(18, r * 4.5), 0.62, 0.84, 1.15, Math.min(3.5, s * 3.0));
        }
      }
    }
    const fx = scene.fx;
    if (fx?.portals && fx.portals[3] > 0.2 && n < 8) {
      add(fx.portals[0], fx.portals[1] + 2.2, fx.portals[2], Math.max(12, fx.portals[3] * 5.2), 0.56, 0.44, 1.35, 1.45);
      if (fx.portals[7] > 0.2 && n < 8) {
        add(fx.portals[4], fx.portals[5] + 2.2, fx.portals[6], Math.max(12, fx.portals[7] * 5.2), 0.48, 0.72, 1.35, 1.45);
      }
    }
    if (fx?.orb && fx.orb[3] > 0.05 && n < 8) {
      add(fx.orb[0], fx.orb[1], fx.orb[2], 18, 0.55, 0.68, 1.45, 2.2 * fx.orb[3]);
    }
    for (let i = n; i < 8; i++) {
      u[DYN_FRAME + i * 4 + 3] = 0;
      u[DYN_FRAME + 32 + i * 4 + 3] = 0;
    }
  }

  _sunGlare(sky, cam, w, h, p) {
    const M = cam.viewProj, d = sky.sunDir, sc = sky.sunColor;
    const cx = M[0] * d[0] + M[4] * d[1] + M[8] * d[2], cy = M[1] * d[0] + M[5] * d[1] + M[9] * d[2], cw = M[3] * d[0] + M[7] * d[1] + M[11] * d[2];
    p[16] = 0; p[17] = 0; p[18] = 0; p[19] = 0;
    const dayGlare = 1 - 0.84 * ss(0.62, 0.92, sky.twilight || 0);
    if (cw > 1e-4 && d[1] > -0.02) {
      const u = cx / cw * 0.5 + 0.5, v = 0.5 - cy / cw * 0.5, m = 0.04, a = h / w;
      const inside = Math.min(u / (m * a), (1 - u) / (m * a), v / m, (1 - v) / m);
      if (inside > 0) {
        p[16] = u; p[17] = v; p[18] = Math.min(1, inside) * Math.min(1, (d[1] + 0.02) / 0.06) * dayGlare;
        p[19] = 34 * (0.2126 * sc[0] + 0.7152 * sc[1] + 0.0722 * sc[2]);
      }
    }
    const k = 0.6 * (sc[3] || 1) * dayGlare;
    p[20] = sc[0] * k; p[21] = sc[1] * k; p[22] = sc[2] * k; p[23] = w / Math.max(h, 1);
    p[24] = Math.max(1, 0.55 * 0.019 * h / (2 * Math.tan(cam.fov * (cam.fovScale || 1) / 2)));
  }

  // The glow round bright light and the sun's beams (GLOW and BLUR in wgsl/post.js): whether to work each out this
  // frame (this._glowOn: every frame unless ?glow=0; this._shaftOn: below), and their uniforms. The glow: it starts
  // where the light, after the exposure, passes 1 (the tone curve's near-white), eased in over 0.35 below that, and is
  // held to 4 (the sun's disc and a speck of its glitter glow, not blaze); post[28..29] where the last pass reads its
  // eighth-size picture, post[30] its strength (0.12). The beams: the eye's inverse view-projection, the sun's place
  // on the screen (uv, off it too: beams reach in from a sun just past the edge), the sky's light round the sun to
  // measure the picture against (the place's horizon and mid-sky with a quarter of the sun's colour: the sky a few
  // degrees off the sun, before the exposure); post[27] their strength: 0.5, eased out as the sun sinks below the
  // horizon or goes off the screen by more than a third of its height (gone at 0.9), and behind the eye. post[25..26]
  // where the last pass reads the quarter-size picture (both). No allocation.
  _glowAndBeams(sky, cam, w, h, p) {
    p[25] = 0; p[26] = 0; p[27] = 0; p[28] = 0; p[29] = 0; p[30] = 0; p[31] = 0;
    this._shaftOn = false; this._glowOn = !!this.parts.glow;
    let k = 0;
    if (this.parts.shafts) {
      const M = cam.viewProj, d = sky.sunDir;
      const cx = M[0] * d[0] + M[4] * d[1] + M[8] * d[2], cy = M[1] * d[0] + M[5] * d[1] + M[9] * d[2], cw = M[3] * d[0] + M[7] * d[1] + M[11] * d[2];
      if (cw > 1e-4 && d[1] >= -0.02) {
        const u = cx / cw * 0.5 + 0.5, v = 0.5 - cy / cw * 0.5, a = w / Math.max(h, 1);
        const off = Math.max(0, -u * a, (u - 1) * a, -v, v - 1);          // (how far off the screen, in screen heights)
        const dayShaft = 1 - ss(0.62, 0.88, sky.twilight || 0);
        k = 0.5 * (1 - ss(0.33, 0.9, off)) * Math.min(1, (d[1] + 0.02) / 0.08) * dayShaft;
        if (k > 0.002) { this.shaftUBO.data[16] = u; this.shaftUBO.data[17] = v; } else k = 0;
      }
    }
    this._shaftOn = k > 0;
    if (!this._shaftOn && !this._glowOn) return;
    const sw = Math.max(1, Math.ceil(w / 4)), sh = Math.max(1, Math.ceil(h / 4));
    const q = this.shaftUBO.data, sc = sky.sunColor, H = sky.skyHorizon, Mi = sky.skyMid || H;
    const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    q.set(cam.invViewProj, 0);
    q[18] = this._shaftOn ? 1 : 0; q[19] = Math.max(0.05, 0.5 * (lum(H) + lum(Mi)) + 0.25 * lum(sc));
    q[20] = sw; q[21] = sh; q[22] = 1 / sw; q[23] = 1 / sh;
    q[24] = p[0]; q[25] = p[1]; q[26] = p[2]; q[27] = p[3];
    q[28] = p[4]; q[29] = 1.0; q[30] = 0.35; q[31] = 4.0;
    this.device.queue.writeBuffer(this.shaftUBO, 0, q);
    p[25] = sw / this.shaftW; p[26] = sh / this.shaftH; p[27] = k;
    if (this._glowOn) {
      const ew = Math.max(1, Math.ceil(sw / 2)), eh = Math.max(1, Math.ceil(sh / 2)), b = this.blurUBO.data;
      b[0] = ew; b[1] = eh; b[2] = 1 / ew; b[3] = 1 / eh;
      b[4] = sw / this.shaftW; b[5] = sh / this.shaftH; b[6] = (sw - 0.5) / this.shaftW; b[7] = (sh - 0.5) / this.shaftH;
      this.device.queue.writeBuffer(this.blurUBO, 0, b);
      p[28] = ew / this.glowW; p[29] = eh / this.glowH; p[30] = sandboxV2 ? 0.16 : 0.12;
    }
  }

  // The Sword's post seam (DESIGN.md 8.3) into the post uniform p: exposure x post[0], the grey post[1], and the seam
  // line (post[2..5] at height post[7], window m) as a line n.uv = c on the screen, its far side (away from the
  // player) at n.uv >= c; for a rift (shift post[6] > 0) its two ends as t0, t1 along it and the half-width of its
  // band (the 40 m sheet's height, projected). All 0 without the Sword: the picture as before.
  _swordSeam(sw, cam, pl, p) {
    p[7] = 0; p[8] = 0; p[9] = 0; p[10] = 0; p[11] = 0; p[12] = 0; p[13] = 0; p[14] = 0; p[15] = 0;
    if (!sw) return;
    const po = sw.post;
    p[4] *= po[0]; p[7] = po[1];
    const x0 = po[2], z0 = po[3], x1 = po[4], z1 = po[5], shift = po[6], y = po[7];
    p[12] = -1e3; p[13] = 1e3; p[14] = 1;
    const L = Math.sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0));
    if (L < 1e-3) return;                                         // no line: the whole screen
    const ux = (x1 - x0) / L, uz = (z1 - z0) / L, M = cam.viewProj, s = this._seamTmp ??= new Float64Array(16);
    // (the far side: for a stop, the stopped side the core's order of the ends names, n = (-(z1-z0), x1-x0), wherever
    // the player has walked since; for the rift, the side away from the player now: review show-1)
    let nx = -uz, nz = ux;
    if (shift > 0 && (pl.x - x0) * nx + (pl.z - z0) * nz > 0) { nx = -nx; nz = -nz; }
    const rift = shift > 0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, E = 2e4;
    let ax = rift ? x0 : mx - ux * E, az = rift ? z0 : mz - uz * E, bx = rift ? x1 : mx + ux * E, bz = rift ? z1 : mz + uz * E;
    const W = seamW, eps = SEAM_EPS;
    s[12] = ax; s[13] = y; s[14] = az; let wa = W(M, s); s[12] = bx; s[14] = bz; let wb = W(M, s);
    if (wa < eps && wb < eps) {                                   // the line is behind the eye: one side fills the screen
      const eyeFar = (cam.x - x0) * nx + (cam.z - z0) * nz > 0;
      p[8] = 1; p[9] = 0; p[10] = eyeFar && !rift ? -10 : 10; return;
    }
    // (an end behind the eye is brought to just in front of it: w = 2 eps, safely over the test below)
    if (wa < eps) { const f = Math.min(0.999, (2 * eps - wa) / (wb - wa)); ax += (bx - ax) * f; az += (bz - az) * f; }
    else if (wb < eps) { const f = Math.min(0.999, (2 * eps - wb) / (wa - wb)); bx += (ax - bx) * f; bz += (az - bz) * f; }
    (s[12] = ax, s[13] = y, s[14] = az, seamUV(M, s, 0)); (s[12] = bx, s[13] = y, s[14] = bz, seamUV(M, s, 2));
    let ex = s[2] - s[0], ey = s[3] - s[1]; const el = Math.sqrt(ex * ex + ey * ey);
    if (el < 1e-6) { p[8] = 1; p[9] = 0; p[10] = 10; return; }
    let snx = -ey / el, sny = ex / el, c = snx * s[0] + sny * s[1];
    // which side is the far one: a point beyond the line, or failing that one before it
    // (tested at the line's point nearest a point 20 m ahead of the eye, within the part in front of it: never near the
    // vanishing point, where the line and anything beside it meet on the screen)
    const ex2 = bx - ax, ez2 = bz - az, l2 = ex2 * ex2 + ez2 * ez2 || 1;
    const fwx = M[3], fwz = M[11], fl = Math.sqrt(fwx * fwx + fwz * fwz) || 1;          // (w grows ahead of the eye: its slope is the way it looks)
    const hx = cam.x + fwx / fl * 20, hz = cam.z + fwz / fl * 20;
    const tt = Math.min(1, Math.max(0, ((hx - ax) * ex2 + (hz - az) * ez2) / l2));
    const cx = ax + ex2 * tt, cz = az + ez2 * tt, D = 5 + 0.2 * Math.sqrt((cam.x - cx) * (cam.x - cx) + (cam.z - cz) * (cam.z - cz));
    if ((s[12] = cx + nx * D, s[13] = y, s[14] = cz + nz * D, seamUV(M, s, 4))) { if (snx * s[4] + sny * s[5] - c < 0) { snx = -snx; sny = -sny; c = -c; } }
    else if ((s[12] = cx - nx * D, s[13] = y, s[14] = cz - nz * D, seamUV(M, s, 4))) { if (snx * s[4] + sny * s[5] - c > 0) { snx = -snx; sny = -sny; c = -c; } }
    p[8] = snx; p[9] = sny; p[10] = c;
    if (!rift) return;
    p[11] = shift;
    const tx = -sny, ty = snx; let t0 = tx * s[0] + ty * s[1], t1 = tx * s[2] + ty * s[3];
    if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
    p[12] = t0; p[13] = t1;
    if ((s[12] = cx, s[13] = y, s[14] = cz, seamUV(M, s, 6)) && (s[12] = cx, s[13] = y + 40, s[14] = cz, seamUV(M, s, 8))) p[14] = Math.max(0.01, Math.abs(snx * (s[8] - s[6]) + sny * (s[9] - s[7])));
    else p[14] = 0.05;
  }

  // The clouds' and the sky's uniforms (F.sky, see the list at the top of wgsl/clouds.js), and the history's own.
  _skyUniforms(u, scene, hwv, hhv, cwv, chv) {
    const cam = scene.camera, sky = scene.sky, cl = sky.clouds || {}, wsky = scene.world.sky || {}, fx = this.skyFx;
    const W = this.histW, H = this.histH, wpos = this.worldPos, wx = wpos ? wpos[0] : u[380], wz = wpos ? wpos[1] : u[381];
    if (!this._groundAt || this._groundAt[0] !== wx || this._groundAt[1] !== wz) { this._groundTo = this._cloudGroundAt(); this._groundAt = [wx, wz]; }
    this.groundMean += (this._groundTo - this.groundMean) * Math.min(1, (scene.dt || 1 / 30) / CLOUD_GROUND_EASE);
    // 0: the part of the history in use
    u[384] = hwv / W; u[385] = hhv / H; u[386] = (hwv - 0.5) / W; u[387] = (hhv - 0.5) / H;
    // 1: the shadow map, round the point where the sun's ray from the eye meets the band the clouds stand in (on whole
    // texels: still). (`base` is that band's floor + CLOUD_DIP: what the readers take off again, see cloudShadow.)
    const driftX=this.cloudDrift[0], driftZ=this.cloudDrift[1];
    this._skyPowers(scene.world);
    this._cloudBody(scene, cl, wsky, wx, wz);
    this._stormGloom(u, scene, wx, wz);
    const base = this.cloudBand[0] + CLOUD_DIP, sd = sky.sunDir, k = Math.max(base - CLOUD_DIP - cam.y, 0) / Math.max(sd[1], 0.12);
    const half = SHADOW_N * SHADOW_TEXEL / 2;
    const ox = Math.floor((cam.x + wx + sd[0] * k - half) / SHADOW_TEXEL) * SHADOW_TEXEL, oz = Math.floor((cam.z + wz + sd[2] * k - half) / SHADOW_TEXEL) * SHADOW_TEXEL;
    u[388] = ox; u[389] = oz; u[390] = 1 / (W * SHADOW_TEXEL); u[391] = 1 / (H * SHADOW_TEXEL);
    // 2: how far the clouds have drifted (with the prevailing wind, faster up there: _skyPowers, above), how much sky
    // they cover, what kind
    // (the drift is kept whole; each noise that reads it gets it reduced by its own tile, see CLOUD_RU)
    const dr = this.cloudDrift;
    u[392] = mod(dr[0], 32768); u[393] = mod(dr[1], 32768);
    const cloudy = wsky.cloudiness === undefined ? 0.5 : wsky.cloudiness, squall = wsky.squall || 0;
    u[394] = Math.min(1, Math.max(0, (cl.cover === undefined ? 0.1 : cl.cover) + cloudy * (cl.coverK || 0.8)));
    u[395] = Math.min(1, Math.max(0, (cl.type === undefined ? 0.5 : cl.type) + 0.45 * squall));
    // 3: the band's floor (+ CLOUD_DIP), how thick heaped cloud grows, how dense, steps through the band
    u[396] = base; u[397] = cl.thick || 900; u[398] = this.cloudBaseHere || 0; u[399] = this.cloudStepsTest || VOL_STEPS[this.cloudQuality] || VOL_STEPS[0];      // (cloudStepsTest, and cloudFarTest for the far sky's: the tests' own counts, tools/tests/cloud-occlusion.js)
    // 4: the storm's one tower (for the readers that dip the band's floor under it, see cloudShadow)
    u[400] = fx.storm[0] - wx; u[401] = fx.storm[1] - wz; u[402] = fx.storm[2]; u[403] = fx.storm[3];
    // the history's own: last frame's camera, the window's move since, how much of each new march to take
    const r = this.cloudUBO.data;
    const moved = Math.hypot(cam.x - this._prevCam[0], cam.y - this._prevCam[1], cam.z - this._prevCam[2]);
    const shiftX = wx - this._prevWorld[0], shiftZ = wz - this._prevWorld[1];
    const fresh = !this.cloudPrev || moved > 400 + Math.hypot(shiftX, shiftZ);
    // (how far the view moved this frame, in half-size pixels of the history: the eye's turn, and its travel through
    // the world as seen at 500 m; eased down over a few frames once it stops. F.lod.w: the crisp outline curve is let
    // off while the view moves, cloudCrisp in wgsl/common.js. The travel is the world's, the window's own move taken
    // back out: `moved` above is in window metres, and on the frame the window follows the player the eye jumps back
    // by its whole step there, which read as a turn of a hundred pixels and more and let the outlines go soft and come
    // back over a third of a second at every move of the window, a walker's too.)
    { const vw = cam.view, pf = this._prevFwd, ex = -vw[2], ey = -vw[6], ez = -vw[10];
      const pxA = Math.max(u[75] * 2 * (this._cloudPix || 1), 1e-5), ca = ex * pf[0] + ey * pf[1] + ez * pf[2];
      const went = Math.hypot(cam.x + shiftX - this._prevCam[0], cam.y - this._prevCam[1], cam.z + shiftZ - this._prevCam[2]);
      const now = fresh ? 0 : Math.acos(Math.min(1, Math.max(-1, ca))) / pxA + went / (500 * pxA);
      this._viewMove = Math.max(Number.isFinite(now) ? Math.min(now, 1000) : 0, this._viewMove * 0.6);
      pf[0] = ex; pf[1] = ey; pf[2] = ez; u[67] = this._viewMove; }
    r.set(this._prevVP, 0); r.set(this._prevCU, 16);
    // (each half-size pixel gets a new march every fourth frame: once its history holds a few (it counts them, see
    // CLOUD_RESOLVE) it takes under a fifth of each; a pixel with fewer takes 1/(n+1), so it settles in four frames)
    r[20] = shiftX; r[21] = shiftZ; r[22] = cloudHistoryWeight; r[23] = fresh ? 0 : 1;
    // Track the drifting parcel on turns too. Only the old skyfix
    // experiment speeds up the blend with camera rotation.
    if (smoothClouds || skyfix) reprojectCloud(r,shiftX,shiftZ,dr[0]-driftX,dr[1]-driftZ,skyfix ? u[67] : 0);
    r[24] = W; r[25] = H; r[26] = cwv; r[27] = chv;
    r[28] = ox; r[29] = oz; r[30] = SHADOW_TEXEL; r[31] = cl.bounce === undefined ? 0.3 : cl.bounce;
    // which of the four half-size pixels in each of the march's this frame takes (in a turn that crosses), and the
    // half-size picture's own size
    const sub = SUB_ORDER[this.frameNo & 3];
    r[32] = sub[0]; r[33] = sub[1]; r[34] = hwv; r[35] = hhv;
    // steps through the far sky (by the same knob), how solid a cloud stays round the eye (CLOUD_NEAR), the floor of the
    // band the far sky's clouds stand in (its top is r[51]), whether any bolt is in flight
    r[36] = this.cloudFarTest || FAR_STEPS[this.cloudQuality] || FAR_STEPS[0]; r[37] = this.cloudNear; r[38] = this.cloudBandFar ? this.cloudBandFar[0] : this.cloudBand[0];
    let bolt = 0;
    for (let i = 0; i < 4; i++) {
      const w1 = u[264 + i * 4 + 3], w2 = u[476 + i * 4 + 3];
      if ((w1 > 0 && w1 < 1) || (w2 > 0 && w2 < 1)) bolt = 1;
    }
    if (sandboxV2 && !bolt && u[DYN_FRAME + 3] > 0 && u[DYN_FRAME + 35] > 1.8) bolt = 1;
    r[39] = bolt;
    // the drift for each noise (the fine noise; the altocumulus' weather and shape; the cirrus' weather, and along and
    // across the wind for its streaks)
    const WT = 32768 * 1.3, d16x = dr[0] * 1.6, d16z = dr[1] * 1.6, d24x = dr[0] * 2.4, d24z = dr[1] * 2.4;
    const wdl = Math.hypot(u[88] + 1e-4, u[89]) || 1, wdx = (u[88] + 1e-4) / wdl, wdz = u[89] / wdl;
    r[40] = mod(dr[0], 640); r[41] = mod(dr[1], 640); r[42] = mod(d16x, WT); r[43] = mod(d16z, WT);
    r[44] = mod(d16x, 2600); r[45] = mod(d16z, 2600); r[46] = mod(d24x, WT); r[47] = mod(d24z, WT);
    r[48] = mod(d24x * wdx + d24z * wdz, 16000); r[49] = mod(-d24x * wdz + d24z * wdx, 1500);
    // (how many picture pixels a half-size pixel spans: 1, or more where the clouds' picture is capped)
    r[50] = this._cloudPix || 1;
    this._cloudEdits(scene, u, wx, wz);
    r[51] = this.cloudBandFar ? this.cloudBandFar[1] : this.cloudBand[1];
    // (52..55, shd: the Sword's two cuts, each its half width and how open, set below; the shadow map is drawn whole
    // each frame, so no flag of its own is kept here any more)
    r[52] = r[53] = r[54] = r[55] = 0;
    // the cloud body: its drifting frame and floor, extinction | the seed map's offset, the layer's base, the box's
    // middle | the band the clouds stand in, the sun's height factor, whether any rain falls | the rain shafts
    const cp = this._cpData; r[56] = cp[0]; r[57] = cp[1]; r[58] = cp[4]; r[59] = cp[8]; r[60] = cp[2]; r[61] = cp[3]; r[62] = cp[5]; r[63] = cp[6];
    r[64] = this.cloudBand[0]; r[65] = this.cloudBand[1]; r[66] = 1 / Math.max(sd[1], 0.2);
    // (the rain shafts: from the storm power's list (engine.skyFx.storms, world m), or the one tower without one)
    let any = 0; const sl = fx.storms; r.fill(0, 68, 84);
    if (sl) { for (let k = 0; k < 4 && (k + 1) * 12 <= sl.length; k++) { const o = k * 12, rn = sl[o + 10]; if (!(sl[o + 3] > 0) || !(rn > 0)) continue;
      r[68 + k * 4] = sl[o] - wx; r[69 + k * 4] = sl[o + 1] - wz; r[70 + k * 4] = Math.min(Math.max(sl[o + 2], sl[o + 11] > 0 ? 60 : 200), 1e5); r[71 + k * 4] = rn; any = 1; } }
    else if (fx.storm[3] > 0.05) { r[68] = fx.storm[0] - wx; r[69] = fx.storm[1] - wz; r[70] = fx.storm[2] * 0.4; r[71] = fx.storm[3]; any = 1; }
    r[67] = any;
    // the storms' thunderclouds, for the far sky: as the body has them (_cloudBody)
    for (let k = 0; k < 12; k++) r[92 + k] = cp[40 + k];
    // the green of a big storm the rain has fed (_skyPowers, fx.green): its middle in window m, its reach, how green
    const gn = fx.green; r[104] = gn[0] - wx; r[105] = gn[1] - wz; r[106] = gn[2]; r[107] = gn[3];
    // (hv: 1 while a heavy seed or body stands near the window (CloudSeeds.bandNear, over 1.08: the march's heavy columns
    // start at 1.1), and for 3 s after, while the seed map, made from them over a few frames, may still hold it)
    if (this.cloudSeeds && this.cloudSeeds.heavyNear > 1.08) this._heavyT = this.time;
    r[108] = this.time - this._heavyT < 3 ? 1 : 0; r[109] = this.cloudTopDown ?? this.cloudBand[1]; r[110] = this.cloudRefNoCol ? 1 : 0; r[111] = 0;      // (cloudRefNoCol: the tests' reference picture, marched without the column map)
    // the Sword's cuts (cloudCut): segments in window m | half width, how open 0..1 (in shd)
    const cuts = this.cloudCuts;
    for (let k = 0; k < 2; k++) { const o = k * 8, open = cuts[o + 6] > 0 ? Math.min(1, cuts[o + 6] / Math.max(cuts[o + 7] * 0.3, 0.01)) : 0;
      r[84 + k * 4] = cuts[o] - wx; r[85 + k * 4] = cuts[o + 1] - wz; r[86 + k * 4] = cuts[o + 2] - wx; r[87 + k * 4] = cuts[o + 3] - wz;
      r[52 + k * 2] = cuts[o + 4]; r[53 + k * 2] = open; }
    this.device.queue.writeBuffer(this.cloudUBO, 0, r);
    this._prevVP.set(cam.viewProj); this._prevCU[0] = u[384]; this._prevCU[1] = u[385]; this._prevCU[2] = u[386]; this._prevCU[3] = u[387];
    this._prevWorld[0] = wx; this._prevWorld[1] = wz; this._prevCam[0] = cam.x; this._prevCam[1] = cam.y; this._prevCam[2] = cam.z;
    this.cloudPrev = true;
  }

  // How deep in a storm's gloom the eye stands, 0..1, and the sky's colours dimmed by it (round 2: the coordinator's
  // sb-under, under a storm in its rain, was a bright haze, the land in sunshine; build 950 the same). Under a storm's
  // tower (the Storm power's, as the body has them: _cloudBody), under any storm over the whole map, or under heavy cloud
  // (a soaked or charged cloud, the Gather's thunderhead: the seeds' water over 1, CloudSeeds.heavyOver) and not over
  // its top, the light of the sky is the storm's dark grey-blue underside: the sky's colours (which light the land, the
  // clouds' shaded sides and the haze, and are the sky seen past them) go down to about two fifths, grey-blue, and the dust
  // the storm's gusts raise is grey-brown, not sunlit (F.skyTop.w, airColor in wgsl/common.js). The land's own shade
  // is the clouds' shadow map's (wgsl/clouds.js STORM_FLOOR). Some multiplies a frame on the CPU, nothing on the GPU.
  _stormGloom(u, scene, wx, wz) {
    const cam = scene.camera, cp = this._cpData, fs = this.skyFx.storms, sd = this.cloudSeeds, base = this.cloudBase;
    let g = 0;
    for (let k = 0; k < 3; k++) {
      const o = 40 + k * 4, H = cp[o + 3];
      if (!(cp[o + 2] > 0) || !(H > 1)) continue;
      const Rt = Math.max(Math.min(Math.max(CB.r0 + CB.r * cp[o + 2], CB.rMin), CB.rMax), CB.wide * H);
      g = Math.max(g, Math.min(1, H / 1200) * (1 - ss(0.6 * Rt, Rt + 900, Math.hypot(cam.x - cp[o], cam.z - cp[o + 1]))) * (1 - ss(base + 0.8 * H, base + H, cam.y)));
    }
    for (let i = 0; i < STORMS; i++) {
      const j = i * STORM_FLOATS;
      if (fs[j + 3] > 0 && fs[j + 9] > 0 && !(fs[j + 11] > 0)) g = Math.max(g, 0.8 * Math.min(1, fs[j + 3] * 1.5) * (1 - ss(base + 1200, base + 2500, cam.y)));
    }
    if (sd) {
      const hs = sd.heavyOver(mod(cam.x + wx - this.cloudDrift[0], SEED_PERIOD), mod(cam.z + wz - this.cloudDrift[1], SEED_PERIOD), 250);
      if (hs > 1.05) g = Math.max(g, ss(1.05, 1.5, hs) * (1 - ss(base + sd.overTop - 60, base + sd.overTop + 80, cam.y)));
    }
    // (a reading that is not a number (a seed or a storm gone wrong) counts as none: kept, it would stay in the eased
    // gloom for good)
    this.gloom += ((g > 0 ? Math.min(g, 1) : 0) - this.gloom) * Math.min(1, (scene.dt || 1 / 30) / 0.7);
    const k = this.gloom > 0.002 ? this.gloom : 0;
    if (k > 0) { toGloom(u, 44, GLOOM_TOP, k); toGloom(u, 96, GLOOM_MID, k); toGloom(u, 48, GLOOM_LOW, k); toGloom(u, 52, GLOOM_LOW, k); }
    u[47] = k;
  }

  // The cloud body's numbers for this frame (see wgsl/cloudbody.js): the weather's seeds stepped and their changes sent
  // to the GPU, the volume's place (its drifting frame, its floor), the band the clouds stand in.
  _cloudBody(scene, cl, wsky, wx, wz) {
    let sd = this.cloudSeeds;
    const cloudy = wsky.cloudiness === undefined ? 0.5 : wsky.cloudiness, squall = wsky.squall || 0;
    // (new seeds, or the weather jumped: every seed worked out at the world's own weather, and the body set afresh
    // from them, counted in steps of the simulation: the seeds sent, 2 rounds of the seed map, a round of the body, and
    // some slack; Reset does the same)
    if (!sd || sd.place !== cl || Math.abs(cloudy - sd.env.cloudiness) > 0.05 || Math.abs(squall - sd.env.squall) > 0.1) {
      if (!sd || sd.place !== cl) { sd = this.cloudSeeds = new CloudSeeds(cl, scene.sky); new CloudBodies(sd); this._bodiesSent = 0; }
      // (each cloud's base follows the land under it, by as much as the place allows: see CloudSeeds.one)
      sd.landAt = this.cloudGround.landAt || null; sd.land0 = this.groundMean; sd.follow = cl.follow || [0, 0];
      // (and the lanes between its streets of cloud lie along the sun's bearing: see CloudSeeds.setSun)
      if (scene.sky && scene.sky.sunDir) sd.setSun(scene.sky.sunDir[0], scene.sky.sunDir[2]);
      sd.drift[0] = mod(this.cloudDrift[0], SEED_PERIOD); sd.drift[1] = mod(this.cloudDrift[1], SEED_PERIOD);
      sd.env.cloudiness = cloudy; sd.env.squall = squall; sd.all();
      this._volFresh = this.sim.steps + VOL_FRESH;
    }
    const dr = this.cloudDrift, fx = this.skyFx;
    sd.env.cloudiness = cloudy; sd.env.squall = squall; sd.land0 = this.groundMean;
    sd.setStorms(fx.storms, fx.storm);
    sd.step(scene.dt || 1 / 30, dr[0], dr[1]);
    // (the clouds the powers push about: stepped here, on the CPU; nothing when no force acts and none is out)
    const bd = sd.bodies; sd.baseM = this.cloudBaseM; bd.driftV = this._driftV;
    // (the flyer's height over the layer's base: the flyer moves only a cloud it is in, at its height: FLYER)
    bd.flyY = scene.player ? scene.player.y - (this.groundMean + this.cloudBaseM) : NaN;
    bd.step((scene.dt || 1 / 30) * Math.min(scene.pace ?? 1, 3), this.cloudForces, this.cloudForceN);
    const q = this.sim.device.queue, buf = this.sim.cloudSeedBuf, D = sd.data, a = sd.dirty0, b = sd.dirty1;
    if (b > a) {
      const e = Math.min(b, SEED_COUNT);
      q.writeBuffer(buf, a * SEED_FLOATS * 4, D.buffer, D.byteOffset + a * SEED_FLOATS * 4, (e - a) * SEED_FLOATS * 4);
      if (b > SEED_COUNT) q.writeBuffer(buf, 0, D.buffer, D.byteOffset, (b - SEED_COUNT) * SEED_FLOATS * 4);
      sd.dirty0 = sd.dirty1 = 0;
    }
    // (the seeds changed out of turn, and the bodies' own numbers after the grid's while any moves)
    if (sd.touched.length) { for (const t of sd.touched) q.writeBuffer(buf, t * SEED_FLOATS * 4, D.buffer, D.byteOffset + t * SEED_FLOATS * 4, SEED_FLOATS * 4); sd.touched.length = 0; }
    const nb2 = Math.max(bd.n, this._bodiesSent);
    if (nb2 > 0 && (bd.moved || bd.n !== this._bodiesSent)) { q.writeBuffer(buf, SEED_COUNT * SEED_FLOATS * 4, D.buffer, D.byteOffset + SEED_COUNT * SEED_FLOATS * 4, nb2 * SEED_FLOATS * 4); this._bodiesSent = bd.n; }
    // (the place's own figure moved its base a little until build 885, the desert's 10 m higher, the snow's 8 m
    // lower: "80 meters to 60 meters off the ground" is for every place, so the layer's base is CLOUD_BASE in all)
    // (the volume's floor: under the clouds' ground by as much as the place's low land needs, so that the clouds that
    // follow its valleys down have layers to stand in)
    const under = cl.under || VOL_UNDER;
    const gm = this.groundMean, base = gm + this.cloudBaseM, y0 = gm - under;
    const cp = this._cpData;
    cp[0] = mod(wx - dr[0], VOL_SPAN); cp[1] = mod(wz - dr[1], VOL_SPAN); cp[2] = mod(wx - dr[0], SEED_PERIOD); cp[3] = mod(wz - dr[1], SEED_PERIOD);
    cp[4] = y0; cp[5] = base; cp[6] = this.map.size / 2; cp[7] = this.sim.steps < this._volFresh ? 1 : 0;
    cp[8] = this.cloudExt; cp[9] = this._driftV[0]; cp[10] = this._driftV[1]; cp[11] = scene.player && scene.player.flying ? 1 : 0;
    cp[12] = mod(wx - dr[0], 32768); cp[13] = mod(wz - dr[1], 32768);
    const ms = this._volShift, shifting = this.sim.steps < ms[2] && ms[2] - this.sim.steps <= 8; cp[14] = shifting ? ms[0] : 0; cp[15] = shifting ? ms[1] : 0;   // (not stale: the steps start again from 0 at a reset)
    // the Sword's cuts: each burns its lane in the body while it is new (its first 3 s), then the lane fills in as the
    // body heals; the march's slit closes over the cut's life (cloudCut)
    const cuts = this.cloudCuts, cdt = scene.dt || 1 / 30;
    for (let k = 0; k < 2; k++) { const o = k * 8; if (cuts[o + 6] > 0) cuts[o + 6] = Math.max(0, cuts[o + 6] - cdt);
      cp[16 + k * 8] = cuts[o] - wx; cp[17 + k * 8] = cuts[o + 1] - wz; cp[20 + k * 8] = cuts[o + 2] - wx; cp[21 + k * 8] = cuts[o + 3] - wz;
      cp[32 + k * 4] = cuts[o + 4]; cp[33 + k * 4] = cuts[o + 6] > 0 && cuts[o + 6] > cuts[o + 7] - 3 ? cuts[o + 5] : 0; }
    this.cloudBase = base;          // (the layer's base, window y: each seed's own is this + its offset)
    // (the clouds near the window: the band the march steps through there, lowest base to highest top against the
    // layer's base; the far sky's band is every seed's. And the base as it is over the eye's land: main.js gives it
    // to the Sword, the air aim takes it for the open sky.)
    const half = this.map.size / 2, nb = sd.bandNear(mod(wx + half - dr[0], SEED_PERIOD), mod(wz + half - dr[1], SEED_PERIOD), VOL_SPAN / 2 + 700, this._bandNear ??= [0, 0]);
    const cam = scene.camera;
    sd.liftHere = sd.landAt && cam ? Math.min(sd.follow[1], Math.max(-sd.follow[0], sd.landAt(mod(cam.x + wx, SEED_PERIOD), mod(cam.z + wz, SEED_PERIOD)) - gm)) : 0;
    this.cloudBaseHere = base + sd.liftHere;
    cp[38] = under;
    cp[39] = bd.n + (bd.quick > 0 ? 0.5 : 0);     // (the bodies: how many the seed map looks at; + a half while the body follows fast)
    // (and where it follows fast: round the bodies that moved, CloudBodies.hot; 2 where a power pulls one down, which
    // lets the clouds there under the floor, 1 where only the wind, heat or the flyer moves them)
    for (let k = 0; k < 2; k++) { const o = k * 4; cp[52 + o] = bd.hot[o]; cp[53 + o] = bd.hot[o + 1]; cp[54 + o] = bd.hot[o + 2]; cp[55 + o] = bd.hot[o + 3] > 0 ? (bd.hotP[k] > 0 ? 2 : 1) : 0; }
    cp[34] = base + nb[0] - 60;                 // (the lowest base near the window, and)
    cp[35] = base + nb[1] * LUMP_HIGH + 60;     // (the top of the tallest heap there with its lumps: the body works no lumps out below and above them)
    // the storms' thunderclouds (CB in wgsl/cloudbody.js): each of the Storm power's (not the whole map's, nor the
    // Water's rain) stands one over its middle, CB.hMin to CB.hMax m tall by the storm's size and strength, grown from
    // CB.least of that over CB.grow s of its age, and sinking to it again as the storm weakens at its end. The march
    // draws them (_cloudUniforms: RU.cb, clouds.js cbMarch); the body lowers its deck round them.
    const fs = this.skyFx.storms;
    for (let k = 0; k < 3; k++) {
      const j = k * STORM_FLOATS, o = 40 + k * 4, st = fs[j + 3];
      if (!(st > 0.02) || fs[j + 9] > 0 || fs[j + 11] > 0) { cp[o] = cp[o + 1] = cp[o + 2] = cp[o + 3] = 0; continue; }
      const r = Math.max(fs[j + 2], 4), grown = Math.max(fs[j + 4], st, 0.05), size = 0.35 + 0.65 * Math.min(1, Math.max(0, (r - 4) / 296));
      const full = CB.hMin + (CB.hMax - CB.hMin) * size * grown, now = Math.max(CB.least, Math.min(ss(0, CB.grow, fs[j + 5]), st / grown));
      cp[o] = fs[j] - wx; cp[o + 1] = fs[j + 1] - wz; cp[o + 2] = r; cp[o + 3] = full * now;
    }
    q.writeBuffer(this.sim.cloudParamBuf, 0, cp);
    // (the band's top: the seeds' highest, or the most a gathering mark heaps up (see the body), or the whole volume
    // while a storm or called rain loads the air with cloud up high)
    let stormy = (wsky.rainCall || 0) > 0 || fx.storm[3] > 0.01;
    if (fx.storms) for (let i = 3; i < fx.storms.length; i += 12) if (fx.storms[i] > 0) stormy = true;
    this.cloudBand[0] = Math.max(y0 + 10, base + nb[0] - 40);
    // (the heaps' lumps stand up to LUMP_HIGH times as high as their seeds)
    this.cloudBand[1] = stormy ? y0 + VOL_H : Math.min(y0 + VOL_H, base + Math.max(nb[1], this.cloudEdit.by > 0 ? 220 : 0) * LUMP_HIGH + (this.cloudEdit.by > 0 ? 620 * Math.min(this.cloudEdit.by, 1) : 0) + 60);
    // (The top for a ray going DOWN from an eye over the clouds, R.hv.y: clouds.js lays that ray's few steps from the
    // band's top to its floor, and with the band the whole volume for a storm anywhere on the map, however far, the
    // steps were 160 m of height and more against fair heaps 60-130 m thick: the ray stepped over them and the land
    // showed through, as in the owner's report. Unless something gathers cloud within reach of the near box, or did
    // while its mark can still stand (_editStampAt), nothing stands over the seeds' own tops there but the box's
    // cloud, at most 120 m over a column's top (the body): those rays start there. Moved at 200 m a second at most, so
    // the steps do not jump the frame a storm comes within reach.)
    const dTop = stormy && this.time - (this._gatherNearT ?? -1e9) > EDIT_TAU ? Math.min(this.cloudBand[1], base + nb[1] * LUMP_HIGH + 120) : this.cloudBand[1];
    const dStep = 200 * Math.min(scene.world.dt || 1 / 30, 0.1), dNow = this.cloudTopDown ?? dTop;
    this.cloudTopDown = dNow + Math.max(-dStep, Math.min(dStep, dTop - dNow));
    // (the far sky's: every seed's, drawn from the seed map alone)
    this.cloudBandFar ??= [0, 0];
    this.cloudBandFar[0] = Math.min(this.cloudBand[0], base + sd.lowest - 40); this.cloudBandFar[1] = Math.max(this.cloudBand[1], base + sd.highest + 60);
  }

  // A cut through the clouds (the Sword, notes/sword-show.md "Interface for the clouds"): a straight lane along the
  // segment x0, z0 - x1, z1 (window metres at the call) of half width hw (m), burnt at `burn` a second over its first
  // 3 s; the march shows a clean slit that closes over `life` seconds while the body's lane heals (its cells are 48 m:
  // the lane in the body is at least a cell wide). Two at most: a new cut takes the place of the older.
  cloudCut(x0, z0, x1, z1, hw = 6, burn = 2, life = 20) {
    const c = this.cloudCuts, wx = this.worldPos ? this.worldPos[0] : 0, wz = this.worldPos ? this.worldPos[1] : 0;
    const o = c[6] <= c[14] ? 0 : 8;
    c[o] = x0 + wx; c[o + 1] = z0 + wz; c[o + 2] = x1 + wx; c[o + 3] = z1 + wz; c[o + 4] = hw; c[o + 5] = burn; c[o + 6] = life; c[o + 7] = life;
  }

  // The menu's Reset: the powers' work on the clouds goes too (a storm's tower, the marks). (The history is kept: started afresh it shows the start-up
  // grain for a few frames, while the old storm left in it fades within about four; tools/tests/reset-storm.js.)
  // The storms gone at once from the sky (the benchmark ends the powers' storms): their tower and list, not the
  // marks they left (those fade as they would).
  endStorms() { this.skyFx.storm.fill(0); this.skyFx.storms.fill(0); if (this.skyFx.green) this.skyFx.green.fill(0); }
  resetSky() {
    const fx = this.skyFx; fx.storm.fill(0); fx.storms.fill(0); if (fx.green) fx.green.fill(0);
    const ed = this.cloudEdit; ed.bx = ed.by = ed.acc = ed.fade = 0; ed.clear = true; ed.run = false; ed.live = false; ed.has = false;
    const G = this._gath; G.on = false; G.hole = false; for (const m of G.heal) m.left = 0;
    // (the cloud body: the weather's seeds worked out afresh, every cell set to what they want over the next 4 frames)
    if (this.cloudSeeds) this.cloudSeeds.reset();
    this._volFresh = this.sim.steps + VOL_FRESH;
    this.cloudCuts.fill(0);
  }

  // The powers' marks on the clouds (see CLOUD_EDIT in wgsl/clouds.js): a stamp for each power reaching the clouds
  // over it this frame, and whether the map is painted this frame: once EDIT_EVERY seconds of stamping have gathered
  // while a power is at it (what the stamps add; every fourth frame at 30 fps), every EDIT_TICK seconds while it holds
  // anything (what fades), never while it is empty. Returns whether the clouds read it this frame. Rates are per
  // second at a stamp's middle, made per painting by the seconds since the last one.
  _cloudEdits(scene, u, wx, wz) {
    const ed = this.cloudEdit, d = this.editUBO.data, b = scene.world.brushes;
    // (the last frame's stamps, still in the uniforms if they were not painted: see the end)
    const pn = ed.n, psb = ed.sb, psg = ed.sg, psh = ed.sh;
    ed.n = 0; ed.sb = 0; ed.sg = 0; ed.sh = 0; ed.run = false;
    if (!this.parts.clouds) return ed.live;
    // (a stamp's place in the map: window metres + the window's corner - the drift, as the clouds read it)
    ed.ox = wx - u[392]; ed.oz = wz - u[393];
    const stamp = this._editStamp;
    // (the eight brushes on the ground, then the sky brush: the held power aimed at the clouds, which only they read;
    // powers.skyB, main.js world.skyB)
    const skyB = scene.world.skyB, G = this._gath;
    let gOn = false, gx = 0, gz = 0, gr = 0, gs = 0, gm = 0;
    // (while the clouds are bodies, gravity moves the real clouds (gpu/cloudbodies.js): a Lift raises them, a Crush and
    // a Slam push them down and out. Its marks, cloud grown from nothing or cleared over hundreds of metres for five
    // minutes, are left out: they were the white over the whole sky)
    const bodies = !!(this.cloudSeeds && this.cloudSeeds.bodies);
    for (let i = 0; i < 9; i++) {
      const B = i === 8 ? skyB : b; if (!B) continue;
      const k = i === 8 ? 0 : i * 12, kind = B[k + 3], r = B[k + 2], s = B[k + 6], md = B[k + 7], last = B[k + 11], x = B[k], z = B[k + 1];
      if (s <= 0) continue;
      const still = B[k + 4] === 0 && B[k + 5] === 0;
      if (kind === 1) {
        // a gale tears the cloud over it thin (the whole map's: over the eye); a great whirl's rising air gathers it
        // at its middle (not a dust devil: as for the turn it gives the clouds, see cloudMove)
        if (md < 0.5) { if (s > 25) { const all = r > 1600; stamp(all ? u[32] : x, all ? u[34] : z, all ? 1600 : Math.min(1600, markReach(r)), 0.01 * (s - 25), 0, 0); } }
        else { const wk = Math.min(1, Math.max(0, (s * r - 400) / 2500)); if (wk > 0.2) stamp(x, z, Math.min(1200, markReach(r)), 0, 0.15 * wk, 0); }
      }
      // heat and flame burn the cloud over them away, a wide fire faster than an ember (a touch of heat hardly: as
      // it burns off the mist)
      else if (kind === 2) stamp(x, z, markReach(r), 0.6 * ss(0.05, 0.5, last) * (0.4 + 0.6 * Math.min(1, Math.max(0, (r - 4) / 30))), 0, 0);
      else if (kind === 4) {
        if (md > 2.5) { if (bodies) continue; if (last > 0.05) stamp(x, z, 400 + 10 * r, 0.12 * s * last, 0, 0); else if (last < -0.05) stamp(x, z, 350 + 9 * r, 0, 0.12 * s * -last, 0); }  // a crush's sinking air clears it, a lift gathers it
        // (the Mist aimed at the sky breeds cloud there, wide, as a gather did; the Gather itself: below)
        else if (md > 1.5) { if (i === 8 && scene.world.skyMist) stamp(x, z, markReach(r), 0, Math.min(0.2, 0.006 * s), 0); else { gOn = true; gx = x; gz = z; gr = r; gs = s; gm = Math.min(1, Math.max(0, last)); } }
        else if (md > 0.5 && !bodies) stamp(x, z, 400 + 10 * r, Math.min(0.5, 0.08 * s), 0, 0);       // a slam
      }
      // water poured still over a wide area is rain: a cloud gathers over it (the held power: a splash is no rain);
      // beyond 50 m it is rain from the sky (kind 7), and the cloud gathers the same way
      // (not the rain from the sky, kind 7: its mark, 1.6 times as wide as the rain and 7.5 km for the whole map's,
      // filled every cell under it from the base to 840 m for five minutes, and the far sky, drawn from the seeds
      // alone, had none of it: one grey slab ending in a straight square edge 2.6 to 3 km out (the owner on build
      // 950: "when I fill the clouds with rain and fly high above it the whole sky is a square of cloud make it
      // natural cloud shapes"). It soaks the weather's own clouds instead, over its own circle, near and far alike
      // (cloudseeds.js SOAK): heavier, wider, taller heaps with gaps between them.)
      else if (kind === 3 && i === 0 && md < 0.5 && still && r >= 12) stamp(x, z, markReach(r), 0, 0.25 * Math.min(1, last), 0);
      // a wide freeze seeds the cloud over it with ice, which falls out of it: a hole, slowly (the brush's mode is
      // how much of the power is used)
      else if (kind === 5 && still && r >= 12) stamp(x, z, markReach(r), 0.15 * Math.min(1, md), 0, 0);
      // time turned back heals the marks; where it runs fast they age faster
      else if (kind === 16 && still) { const m = Math.round(md); if (m === 2) stamp(x, z, markReach(r), 0, 0, 0.6 * Math.min(s, 16)); else if (m === 1) stamp(x, z, markReach(r), 0, 0, Math.min(s, 11) / 90); }
    }
    // the black hole swallows the clouds it winds in; every storm leaves its sky cloudier (cloud gathers over it,
    // as wide as its tower: the whole map's over the eye), and so does the sky's one rain call
    // the Gather: the cloud within its reach goes, and stands as one clump over the point (see GATHER_REACH). Not while
    // the clouds are bodies (gpu/cloudbodies.js): the Gather draws the real clouds in and squeezes them into one, and
    // this clump, as wide as the reach, grown from nothing, was the white that filled the sky (the owner, 2026-12-06
    // 19:15: "when i gather the whole sky turns white")
    if (gOn && !bodies) {
      const Rc = Math.min(GATHER_REACH[3], Math.max(GATHER_REACH[2], GATHER_REACH[0] + GATHER_REACH[1] * gr * (1.3 + 1.3 * gm))), burn = 0.15 + 0.3 * Math.min(1, gs / 60);
      const mx = gx + ed.ox, mz = gz + ed.oz;
      // (taken up again where a hold was let go: that place stops healing)
      if (!G.on) { G.mx = mx; G.mz = mz; for (const m of G.heal) if (m.left > 0 && Math.hypot(m.mx - mx, m.mz - mz) < 0.5 * m.R) m.left = 0; }
      else if (Math.hypot(mx - G.mx, mz - G.mz) > 0.6 * G.R) { this._gatherHeal(G.mx, G.mz, 2 * G.R, 0); G.mx = mx; G.mz = mz; }
      G.on = true; G.R = Rc; G.lx = mx; G.lz = mz;
      stamp(gx, gz, Rc, burn, 0, 0);
      stamp(gx, gz, Math.min(GATHER_CLUMP, 0.75 * Rc), 0, burn / (1 - GATHER_FULL), 0);
    } else if (G.on) { G.on = false; this._gatherHeal(G.lx, G.lz, 2 * G.R, GATHER_STAY); }
    // the black hole swallows the clouds it winds in (within HOLE_CLOUDS of it: the body winds them in so far); the
    // sky it emptied heals after it
    const hole = scene.hole;
    if (hole && hole[3] > 0) { stamp(hole[0], hole[2], HOLE_CLOUDS, 0.5 * hole[3], 0, 0); G.hole = true; G.hx = hole[0] + ed.ox; G.hz = hole[2] + ed.oz; }
    else if (G.hole) { G.hole = false; this._gatherHeal(G.hx, G.hz, 2 * HOLE_CLOUDS, GATHER_STAY); }
    const dtG = scene.world.dt || 1 / 30;
    for (let i = 0; i < 4; i++) {
      const m = G.heal[i]; if (m.left <= 0) continue;
      if (m.wait > 0) { m.wait -= dtG; continue; }
      m.left -= dtG; stamp(m.mx - ed.ox, m.mz - ed.oz, m.R, 0, 0, GATHER_HEAL);
    }
    const fs = this.skyFx.storms;
    for (let i = 0; i < STORMS; i++) {
      const j = i * STORM_FLOATS, s = fs[j + 3]; if (s <= 0.05 || fs[j + 11] > 0) continue;      // (a freeze's snow marks the clouds by its brush, above; the Water's rain soaks the weather's seeds instead, cloudseeds.js SOAK)
      const all = fs[j + 9] > 0;
      stamp(all ? u[32] : fs[j] - wx, all ? u[34] : fs[j + 1] - wz, all ? 3000 : Math.min(3000, 600 + fs[j + 2]), 0, 0.25 * s, 0);
    }
    const sk = scene.world.sky, rc = (sk && sk.rainCall) || 0; if (rc > 0.05) stamp(sk.rainX || 0, sk.rainZ || 0, Math.min(3000, 600 + (sk.rainRadius || 90)), 0, 0.08 * rc, 0);
    // the Sword's cuts up to the sky burn lanes (DESIGN.md 8.6): at most 4 of its stamps a frame, after every other
    // power's (so at least 8 of the 12 places stay theirs), taking turns; the turn moves on only on frames that paint,
    // and each is made as strong as its share of the turns, so the burn per second is the core's
    const sw = scene.world.sword, nS = sw ? Math.min(sw.nStamps | 0, sw.stamps.length >> 2) : 0;
    this._swordStamps = 0;
    if (nS > 0) {
      const m = Math.min(4, EDIT_STAMPS - ed.n, nS), sst = sw.stamps, k = nS / Math.max(m, 1);
      if ((this._swordTurn | 0) >= nS) this._swordTurn = 0;
      for (let j = 0; j < m; j++) { const o = (((this._swordTurn | 0) + j) % nS) * 4; stamp(sst[o], sst[o + 1], sst[o + 2], sst[o + 3] * k, 0, 0); }
      this._swordStamps = m; this._swordN = nS;
    }
    const dt = scene.world.dt || 1 / 30;
    // (every power let go before its last seconds were painted: the last frame's stamps are still in the uniforms,
    // as nothing stamped since, and are painted now for the seconds they were held, so a stamp held for less than
    // EDIT_EVERY still lands, and the end of a hold is not lost)
    const late = ed.n === 0 && pn > 0 && ed.acc > 0;
    if (late) { ed.n = pn; ed.sb = psb; ed.sg = psg; ed.sh = psh; }
    if (!ed.live && ed.sb + ed.sg <= 0) { ed.acc = 0; ed.fade = 0; ed.has = false; return false; }      // (empty, and nothing adds to it)
    // (the stamps' clock runs only while there are any: a power's first painting is not given the idle time before it)
    ed.acc = ed.n ? (late ? ed.acc : Math.min(ed.acc + dt, EDIT_MOST)) : 0; ed.fade = Math.min(ed.fade + dt, 4 * EDIT_TICK);
    const tick = ed.fade >= EDIT_TICK;
    if (!tick && !late && ed.acc < EDIT_EVERY) return ed.live;
    // paint: what fades (on its ticks only), what the stamps add; and the same steps to the bounds on the largest
    // burn and gather in the map, see editBound
    const a = ed.acc, keep = tick ? Math.exp(-ed.fade / EDIT_TAU) : 1, lose = tick ? ed.fade / EDIT_LIN : 0;
    d[0] = keep; d[1] = lose; d[2] = ed.n; d[3] = 0;
    for (let i = 0; i < ed.n; i++) { const k = 4 + i * 8; d[k + 4] *= a; d[k + 5] *= a; d[k + 6] *= a; }
    // (time turned back over the whole map heals every texel alike, so the bounds heal with them: the map empties
    // and the clouds go back to the shaders that do not read it. A heal of part of the map lowers no bound.)
    const left = 1 - Math.min(1, ed.sh * a);
    ed.bx = editBound(ed.bx, keep * left, lose * left, ed.sb * a); ed.by = editBound(ed.by, keep * left, lose * left, ed.sg * a);
    ed.acc = 0; if (tick) ed.fade = 0;
    ed.run = true;
    if (this._swordStamps) this._swordTurn = ((this._swordTurn | 0) + this._swordStamps) % this._swordN;
    ed.live = ed.bx > 0 || ed.by > 0;
    if (!ed.has) { ed.run = false; ed.live = false; return false; }      // (only heals, over an empty map)
    // the box's texel spans (a texel's margin round it), split where the map wraps
    const bx = ed.box, x0 = Math.floor(bx[0] / EDIT_TEXEL) - 1, z0 = Math.floor(bx[1] / EDIT_TEXEL) - 1;
    ed.nx = this._editSpans(ed.rx, x0, Math.ceil(bx[2] / EDIT_TEXEL) + 1 - x0);
    ed.ny = this._editSpans(ed.ry, z0, Math.ceil(bx[3] / EDIT_TEXEL) + 1 - z0);
    // (the painting that leaves the map empty drops the box too: it is painted over the whole box all the same)
    if (!ed.live) ed.has = false;
    this.device.queue.writeBuffer(this.editUBO, 0, d);
    return ed.live;
  }

  // A place the Gather or the black hole has left heals (see GATHER_REACH): x, z in the marks' own frame (window
  // metres + ed.ox, ed.oz), the radius healed, and how long it waits first (s). Four at a time: the oldest gives way.
  _gatherHeal(mx, mz, R, wait) {
    const G = this._gath, m = G.heal[G.next]; G.next = (G.next + 1) % 4;
    m.mx = mx; m.mz = mz; m.R = R; m.wait = wait; m.left = GATHER_MEND;
  }

  // One stamp of the powers' marks (see _cloudEdits): x, z window metres, R radius (m), burn, gather and heal per
  // second at its middle. (A method bound once, not a closure made each frame: no garbage per frame.)
  _editStampAt(x, z, R, burn, gather, heal) {
    const ed = this.cloudEdit, d = this.editUBO.data, T = EDIT_N * EDIT_TEXEL;
    if (ed.n >= EDIT_STAMPS || burn + gather + heal <= 0) return;
    const k = 4 + ed.n * 8;
    d[k] = mod(x + ed.ox, T); d[k + 1] = mod(z + ed.oz, T); d[k + 2] = R; d[k + 3] = 0;
    d[k + 4] = burn; d[k + 5] = gather; d[k + 6] = heal; d[k + 7] = 0;
    ed.sb += burn; ed.sg += gather; ed.n++;
    // (a mark that gathers cloud within reach of the near box, a wide margin for the mark's drift and the eye's flight:
    // while one may stand there the band keeps its whole height for every ray, see cloudTopDown)
    const mid = (this.map ? this.map.size : VOL_SPAN / 2) / 2;
    if (gather > 0 && Math.max(Math.abs(x - mid), Math.abs(z - mid)) < 2960 + 1.25 * R + 1500) this._gatherNearT = this.time;
    // (a heal that reaches every texel in full: the map is EDIT_N x EDIT_TEXEL m across and repeats, a stamp is full
    // within 0.3 of its radius; one such a painting is counted)
    if (heal > 0 && ed.sh === 0 && 0.3 * R >= EDIT_N * EDIT_TEXEL * 0.7072) ed.sh = heal;
    // (what it may add widens the box painted, by the most a stamp's rim reaches (see CLOUD_EDIT's lump); healing only
    // takes away, inside it)
    if (burn + gather <= 0) return;
    const bx = ed.box, Rm = R * 1.25;
    if (!ed.has) { bx[0] = d[k] - Rm; bx[1] = d[k + 1] - Rm; bx[2] = d[k] + Rm; bx[3] = d[k + 1] + Rm; ed.has = true; return; }
    const mx = d[k] + T * Math.round((0.5 * (bx[0] + bx[2]) - d[k]) / T), mz = d[k + 1] + T * Math.round((0.5 * (bx[1] + bx[3]) - d[k + 1]) / T);
    bx[0] = Math.min(bx[0], mx - Rm); bx[1] = Math.min(bx[1], mz - Rm); bx[2] = Math.max(bx[2], mx + Rm); bx[3] = Math.max(bx[3], mz + Rm);
  }

  // A span of the marks' map in texels (start s, length n, unwrapped) as at most two inside it, where it wraps
  // (start, length pairs into out); returns how many.
  _editSpans(out, s, n) {
    if (n >= EDIT_N) { out[0] = 0; out[1] = EDIT_N; return 1; }
    const a = ((s % EDIT_N) + EDIT_N) % EDIT_N;
    out[0] = a; out[1] = Math.min(n, EDIT_N - a);
    if (a + n <= EDIT_N) return 1;
    out[2] = 0; out[3] = n - (EDIT_N - a); return 2;
  }

  // The ground the clouds stand over, for the window where it is now (see cloudground.js).
  _cloudGroundAt() {
    const cg = this.cloudGround, wp = this.worldPos, half = this.map.size / 2;
    return cg.fixed ? cg.at() : cg.at(wp[0] + half, wp[1] + half);
  }

  // The mean height of the land in the window (not below the sea).
  _windowGround() {
    const g = this.map.ground; let sum = 0, n = 0;
    for (let k = 0; k < g.length; k += 13) { sum += g[k]; n++; }
    return Math.max(sum / Math.max(n, 1), this.map.meta.seaLevel || 0);
  }

  // The clouds' drift along the prevailing wind (faster aloft), and the storms (once a drawn frame). The powers' winds,
  // whirls and bent time act on the cloud body itself (wgsl/cloudbody.js).
  // The storms, for whatever draws the sky: fx.storms holds every storm there is, as the game hands them over
  // (world.sky.storms, see game/powers.js Powers.storms and notes/storm.md "Interface for the clouds") but with x, z
  // in world metres: STORMS slots of STORM_FLOATS numbers (x, z, radius, strength, grown, age, life left 0..1, life
  // left s, held, whole map, rain, kind). fx.storm (frame uniforms 400..403) is the one that counts most for the eye
  // (the whole map's; else the one being held; else the strongest and nearest), or the sky's one rain call: x, z world
  // m, the radius of its cloud, how far grown 0..1 (the readers of the clouds' shadow dip the band's floor under it).
  // (CLOUD_DRIFT: the clouds drift at three tenths of the pace they had until build 885, "make them slow down": in
  // a wind of 5 m/s at 2.9 m/s, was 9.5)
  _skyPowers(world) {
    const fx = this.skyFx, b = world.brushes, sk = world.sky || {}, st = fx.storm, dt = world.dt || 1 / 30;
    const wpos = this.worldPos, wx = wpos ? wpos[0] : this.frameUBO.data[380], wz = wpos ? wpos[1] : this.frameUBO.data[381];
    const wb = world.windBase || world.wind, wbl = Math.hypot(wb[0], wb[1]) || 1, sp = (Math.hypot(world.wind[0], world.wind[1]) * 1.6 + 1.5) * CLOUD_DRIFT;
    const dr = this.cloudDrift;
    // (kept whole, in doubles: each noise that reads it gets it reduced by its own tile, see _skyUniforms; wrapped at
    // one tile of the weather map, the fine noise and the high layers, which tile otherwise, jumped)
    // (at the pace of the world's one clock: time bent over a wide area holds the clouds' drift back, hurries it or
    // turns it round for the whole sky; a bubble's own lag below is then only what that has not done already)
    // (capped at 3: faster, the clouds would smear through the history the picture keeps of them)
    const pace = Math.min(world.pace ?? 1, 3);
    dr[0] += wb[0] / wbl * sp * dt * pace; dr[1] += wb[1] / wbl * sp * dt * pace;
    // (the drifting frame's own motion, which the cloud body's cells are carried by: at that same pace)
    const dv = this._driftV || (this._driftV = [0, 0]); dv[0] = wb[0] / wbl * sp * pace; dv[1] = wb[1] / wbl * sp * pace;
    const sts = sk.storms, fs = fx.storms, cam = world.cam;
    let tx = 0, tz = 0, tr = 0, ts = 0, score = 0, wholeT = false;
    for (let i = 0; i < STORMS; i++) {
      const j = i * STORM_FLOATS, s = sts && sts.length >= j + STORM_FLOATS ? sts[j + 3] : 0;
      if (!(s > 0)) { for (let k = 0; k < STORM_FLOATS; k++) fs[j + k] = 0; continue; }
      for (let k = 0; k < STORM_FLOATS; k++) fs[j + k] = sts[j + k];
      fs[j] += wx; fs[j + 1] += wz;
      const r = sts[j + 2], all = sts[j + 9] > 0, ex = cam ? sts[j] - cam.x : 0, ez = cam ? sts[j + 1] - cam.z : 0, d = Math.max(0, Math.sqrt(ex * ex + ez * ez) - r);
      const sc = all ? 10 * s : sts[j + 8] > 0 ? 1 + 3 * s : s / (1 + d / 1500);
      // (the whole map's: a tower of 2600 m round the eye at most 0.6 grown, as the old rain call made, not one over
      // the whole sky: the present clouds lower their base under a grown tower, and a sky-wide one buried a flyer in
      // cloud; the sky-wide dark is the dimmed light, the rain and the marks')
      if (sc > score) { score = sc; tx = all && cam ? cam.x + wx : fs[j]; tz = all && cam ? cam.z + wz : fs[j + 1]; tr = all ? 2600 : 1000 + 1.6 * r; ts = all ? 0.6 * s : s * (0.5 + 0.5 * ss(4, 300, r)); wholeT = all; }
    }
    // (the green deep in a big storm the Water's rain has fed: the owner on build 950, "or that green hue when its a big
    // storm thats been infused with the storm and rain". A storm of 150 m radius or more that the Water's rain falls
    // on (a slot of kind over 0 reaching it, or over the whole map) greens over half a minute while it is fed and
    // loses it over two minutes once the rain stops; fx.green: its middle x, z (world m), its radius, how green 0..1,
    // drawn deep in its heavy belly only (clouds.js shadeR, R.look))
    const gr = fx.green || (fx.green = new Float32Array(4)); let gb = -1, gsc = 0;
    for (let i = 0; i < STORMS; i++) { const j = i * STORM_FLOATS; if (!(fs[j + 3] > 0.02) || fs[j + 11] > 0 || !(fs[j + 2] >= 150)) continue;
      for (let k = 0; k < STORMS; k++) { const q = k * STORM_FLOATS; if (!(fs[q + 3] > 0.02) || !(fs[q + 11] > 0)) continue;
        const reach = fs[q + 9] > 0 || fs[q + 2] >= 5e4 ? 1e9 : fs[q + 2] + fs[j + 2];
        if (Math.hypot(fs[q] - fs[j], fs[q + 1] - fs[j + 1]) < reach && fs[j + 3] * fs[j + 2] > gsc) { gsc = fs[j + 3] * fs[j + 2]; gb = j; } } }
    // (at the clock's pace either way: rewound time, pace down to -1.5, turned the greening round, a fed storm's green
    // sinking to 0 and under it, and a fading one's growing without end, past 1 within half a minute and its red
    // under nothing within three)
    const gp = Math.abs(pace);
    if (gb >= 0) { const k = Math.min(1, dt * gp / 30); gr[3] += (Math.min(1, fs[gb + 3] * 1.5) - gr[3]) * k;
      if (gr[3] < 0.02) { gr[0] = fs[gb]; gr[1] = fs[gb + 1]; gr[2] = fs[gb + 2]; }
      else { const m = Math.min(1, dt * 0.5); gr[0] += (fs[gb] - gr[0]) * m; gr[1] += (fs[gb + 1] - gr[1]) * m; gr[2] += (fs[gb + 2] - gr[2]) * m; } }
    else gr[3] = gr[3] > 0.002 ? gr[3] * Math.exp(-dt * gp / 120) : 0;
    const rc = sk.rainCall || 0;
    if (rc > 0 && 2 * rc > score) { tx = (sk.rainX || 0) + wx; tz = (sk.rainZ || 0) + wz; tr = 2600; ts = rc; }
    // (far: the storm to show is not where the tower stands, or of quite another width)
    const far = ts > 0 && st[3] >= 0.01 && ((!wholeT && Math.sqrt((tx - st[0]) ** 2 + (tz - st[1]) ** 2) > 0.3 * Math.min(st[2], tr)) || tr > 3 * st[2] || st[2] > 3 * tr);
    if (wholeT && !far && st[3] >= 0.01) { st[0] = tx; st[1] = tz; }      // (the whole map's tower stays round the eye)
    if (ts > 0 && st[3] < 0.01) { st[0] = tx; st[1] = tz; st[2] = tr; }
    else if (ts > 0 && !far) { const k = Math.min(1, dt * 0.4); st[0] += (tx - st[0]) * k; st[1] += (tz - st[1]) * k; st[2] += (tr - st[2]) * k; }
    const want = far ? 0 : ts;
    st[3] = st[3] < want ? Math.min(want, st[3] + dt * 0.12) : Math.max(want, st[3] - dt * (far ? 0.5 : 1 / 40));
  }

  // Runs the simulation alone, without drawing (tests, and settling a map while loading).
  // The clouds' history as the last frame left it, for the Costs run's check of it on the phone itself (bench.js
  // cloudCheck): every other pixel of the part in use, each its light's brightness, how much of the sky shows through
  // it (0..1) and how many frames it holds (up to 16; see CLOUD_RESOLVE). The owner's pictures show the march's grain
  // that the history takes out on the test rig: this says whether it does on the phone. Resolves to null if the read
  // fails (the GPU lost, a size changed under it).
  async cloudProbe() {
    const dev = this.device, t = this.cloudHist[1 - this.cloudCur], W = this.histW, H = this.histH;
    const hw = Math.max(1, Math.min(W, Math.round(this.frameUBO.data[384] * W))), hh = Math.max(1, Math.min(H, Math.round(this.frameUBO.data[385] * H)));
    const bpr = Math.ceil(hw * 8 / 256) * 256;
    const bufs = [0, 1].map(() => dev.createBuffer({ size: bpr * hh, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }));
    try {
      const enc = dev.createCommandEncoder();
      for (let l = 0; l < 2; l++) enc.copyTextureToBuffer({ texture: t, origin: [0, 0, l] }, { buffer: bufs[l], bytesPerRow: bpr }, [hw, hh, 1]);
      dev.queue.submit([enc.finish()]);
      await Promise.all(bufs.map(b => b.mapAsync(GPUMapMode.READ)));
      const a = new Uint16Array(bufs[0].getMappedRange()), d = new Uint16Array(bufs[1].getMappedRange());
      const half = x => { const e = (x >> 10) & 31, m = x & 1023, v = e === 0 ? m / 1024 * 2 ** -14 : e === 31 ? 0 : (1 + m / 1024) * 2 ** (e - 15); return x >> 15 ? -v : v; };
      const nx = Math.ceil(hw / 2), ny = Math.ceil(hh / 2), lum = new Float32Array(nx * ny), see = new Float32Array(nx * ny), held = new Float32Array(nx * ny);
      for (let y = 0, i = 0; y < hh; y += 2) for (let x = 0; x < hw; x += 2, i++) {
        const o = y * bpr / 2 + x * 4;
        lum[i] = 0.3 * half(a[o]) + 0.59 * half(a[o + 1]) + 0.11 * half(a[o + 2]); see[i] = half(a[o + 3]); held[i] = half(d[o + 3]);
      }
      return { w: nx, h: ny, lum, see, held };
    } catch (e) { return null; } finally { for (const b of bufs) { try { b.unmap(); } catch (e) { /* not mapped */ } b.destroy(); } }
  }

  async simulate(steps, world) {
    for (let i = 0; i < steps; i++) {
      const enc = this.device.createCommandEncoder();
      world.time += world.dt;
      this.flowers.markGrown(world.brushes);
      this.sim.step(enc, world); this._skyPowers(world);
      this.device.queue.submit([enc.finish()]);
      this.sim.afterSubmit();
      if ((i & 7) === 7) await this.device.queue.onSubmittedWorkDone();
    }
    await this.device.queue.onSubmittedWorkDone();
  }

  _ensureLazy(name) {
    if (this._destroyed || this.gpu.lost) return Promise.resolve();
    if (this._lazyPromises?.[name]) return this._lazyPromises[name];
    const fn = this._lazy?.[name];
    if (!fn) return Promise.resolve();
    this._lazy[name] = null;
    this._wave2Active = true;
    const p = Promise.resolve().then(fn).catch(err => console.warn('lazy ' + name + ':', err?.message || err))
      .finally(() => {
        p._done = true;
        if (this._lazyPromises && Object.values(this._lazyPromises).every(q => q._done)) this._wave2Active = false;
      });
    this._lazyPromises[name] = p;
    return p;
  }
  ensureSword() { return this._ensureLazy('sword'); }
  ensureBoss() { return this._ensureLazy('boss'); }
  ensurePortals() { return this._ensureLazy('portals'); }
  ensureWaterBalls() { return this._ensureLazy('waterBalls'); }
  async loadAllLazy() {
    for (const k of ['boss', 'portals', 'waterBalls', 'unit', 'sword']) {
      if (this._destroyed || this.gpu.lost) return;
      await this._ensureLazy(k);
    }
    if (!this._destroyed && !this.gpu.lost && this.sim) {
      const pause = async ms => {
        await new Promise(r => setTimeout(r, ms));
        if (!this._destroyed && !this.gpu.lost) await this.device.queue.onSubmittedWorkDone().catch(() => {});
      };
      this._wave2Active = true;
      try { await this.sim.buildExtraSchedules(pause); } finally { this._wave2Active = false; }
    }
  }
  startWave2() { return this.bgReady; }

  drawFigure(pass, set, c) {
    let first = 0;
    if (this.traveller) {
      this.traveller.draw(pass, set, c);
      if (this.figUBO.data[8] <= 0) return;
      first = this.figAccessory;
    }
    if (!this.pFig) return;
    pass.setPipeline(this.pFig); pass.setBindGroup(1, this.bgFig[set]);
    pass.setVertexBuffer(0, this.figVB); pass.setIndexBuffer(this.figIB, 'uint16');
    pass.drawIndexed(this.figCount - first, 1, first); c.draws++; c.tris += (this.figCount - first) / 3;
  }

  destroy() {
    this._destroyed = true;
    this._wave2Steps = null;
    this.watchSize?.disconnect();
    this.onPictureResize = null;
    this.traveller?.destroy(); this.traveller = null;
    this.bossDraw?.destroy(); this.arcanaDraw?.destroy();
    this.cuts?.destroy(); this.swordfx?.destroy?.(); this.waterBalls?.destroy(); this.cuts = this.swordfx = this.waterBalls = null;
    this.sim?.destroy(); this.timer?.destroy(); this.unit?.destroy(); this.plants?.destroy(); this.flowers?.destroy(); this.folk?.destroy();
    this.farLight?.destroy(); this.portal?.destroy(); this.aaa?.destroy(); this.aaa = null;
    // (the clouds' histories are an array, their noise an object: not caught by the sweep below)
    for (const t of this.cloudHist || []) t.destroy();
    for (const t of Object.values(this.cloudNoise || {})) t?.destroy?.();
    for (const k of Object.keys(this)) { const v = this[k]; if (v && typeof v.destroy === 'function' && (v instanceof GPUTexture || v instanceof GPUBuffer)) v.destroy(); }
    // (and lets go of the old place's CPU side: the map's arrays, the simulation's kept pieces, the plants', flowers'
    // and folk's blocks, so they can be freed while the next place is built)
    this.map = null; this.sim = null; this.plants = null; this.flowers = null; this.folk = null;
    this.wake = null; this.bgWake = null;
  }
}
