// The engine: owns every GPU resource, steps the simulation and draws the picture.
// Everything is created in load(); a frame creates no resources and compiles nothing.
import { texture2D, USE, uniformBuffer, L, layout, bindGroup, renderPipeline } from './util.js';
import { readbackPresent } from './device.js';
import { TerrainLOD, GRID } from './terrainlod.js';
import { Sim } from './sim.js';
import { STORM_SLOTS, STORM_FLOATS } from './wgsl/sim.js';
import { FRAME_FLOATS, CLOUD_LIFT, CLOUD_BASE_K, CLOUD_DIP, CLOUD_STORM_DIP, CLOUD_HOLE_DIP } from './wgsl/common.js';
import { TERRAIN, SKY_PASS } from './wgsl/terrain.js';
import { TERRAIN_PAINTED } from './wgsl/painted.js';
import { makeNoise } from './noisetex.js';
import { Plants } from './plants.js';
import { Flowers } from './flowers.js';
import { DEVILS, HOLE } from './wgsl/devils.js';
import { STREAKS, STREAK_SEG } from './wgsl/streaks.js';
import { POST } from './wgsl/post.js';
import { buildFigure, FIGURE, SWING_KEYS, SWING_KEYS_VEC4 } from './figure.js';
import { SwordFx } from './swordfx.js';
import { FolkDraw } from './folk.js';
import { PARTICLE_DRAW } from './wgsl/particles.js';
import { CLOUD_MARCH, CLOUD_MARCH_MARKS, CLOUD_RESOLVE, CLOUD_SHADOW, CLOUD_SHADOW_MARKS, CLOUD_EDIT, CLOUD_RU_FLOATS, SHADOW_N, SHADOW_TEXEL, EDIT_N, EDIT_TEXEL, EDIT_STAMPS, EDIT_FLOATS } from './wgsl/clouds.js';
import { makeCloudNoise } from './cloudnoise.js';
import { makeCloudGround, CLOUD_GROUND_EASE } from './cloudground.js';
import { GpuTimer } from './timer.js';
import { LoadUnit } from './unit.js';
import { FarLight } from './farlight.js';
import { Cuts } from './cuts.js';

// Steps of picture size, as a fraction of the canvas along each side.
export const RES_STEPS = [1.0, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5];
// The clouds: steps along each ray at each quality level (the governor's 'clouds' knob), and their shadow map
// (texels a side, metres a texel).
export const CLOUD_STEPS = [30, 22, 15, 10];
const SUB_ORDER = [[0, 0], [1, 1], [1, 0], [0, 1]];
const mod = (a, m) => a - Math.floor(a / m) * m;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The powers' marks on the clouds (CLOUD_EDIT in wgsl/clouds.js). How they fade: a share a second (1/EDIT_TAU) and a
// little more besides (1/EDIT_LIN), taken every EDIT_TICK seconds. And the bound the engine keeps on the largest
// value in the map (b), put through a painting's own steps: what fades, what the stamps can add at most (`add`, the
// sum of their rates times the seconds painted: 1 - (1 - b)(1 - add) is never under what any texel gets), rounded
// down to the 2048ths the map is stored in (a hair over, for the GPU's own rounding). It is 0 only when the map is.
const EDIT_TAU = 300, EDIT_LIN = 1200, EDIT_TICK = 2;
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

// The Sword's seam (Engine._swordSeam): w of a point under viewProj M, and its screen uv (0, 0 top left) into
// s[o], s[o + 1] (false behind the eye). Plain functions: nothing made per frame.
const SEAM_EPS = 0.05;
// (the point is s[12..14]: numbers handed to a call that is not inlined would be boxed, garbage each frame)
const seamW = (M, s) => M[3] * s[12] + M[7] * s[13] + M[11] * s[14] + M[15];
function seamUV(M, s, o) {
  const x = s[12], y = s[13], z = s[14], w = M[3] * x + M[7] * y + M[11] * z + M[15]; if (w < SEAM_EPS) return false;
  s[o] = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w * 0.5 + 0.5; s[o + 1] = 0.5 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w * 0.5; return true;
}
// How far a wide power's mark on the clouds reaches (m): `k0 + k1 r` up to 50 m, as it always was; beyond, a little
// past the power's own area and not ten times it (a mark is full over the inner third of its reach: 1.7 r + 300 puts
// that over the power's inner half); the whole map's (r = 100 km) covers the window and the sky seen from it.
const markReach = (k0, k1, r) => Math.min(k0 + k1 * r, Math.max(k0 + k1 * 50, Math.min(1.7 * r + 300, 7500)));

export class Engine {
  constructor(gpu) {
    this.gpu = gpu; this.device = gpu.device;
    this.resLevel = 2;
    this.plantReach = 1;              // how far grass and scrub are drawn, as a share of their full reach
    this.counts = { passes: 0, draws: 0, tris: 0, instances: 0 };
    this.frameNo = 0;
    this.time = 0;
    this.onGpuDone = null;            // (frameNo, msSinceSubmit) => void
    this.parts = { sim: true, terrain: true, figure: true, sky: true, particles: true, clouds: true, plants: true, flowers: true, grass: true, folk: true, sword: true };
    this._afterSubmit = null;
  }

  async load(map, progress = () => {}) {
    const { device, gpu } = this;
    this.map = map;
    progress(0.05, 'Sending the land to the graphics chip');

    // ---- canvas and picture targets
    const cv = gpu.canvas;
    // The canvas holds at most about 3 megapixels; in full screen the phone would otherwise ask for 4.4, and the
    // benchmark showed the last pass alone costing 0.9 ms there. The browser stretches the rest, which costs nothing.
    let dpr = Math.min(window.devicePixelRatio || 1, 4);
    const cssW = Math.max(1, cv.clientWidth), cssH = Math.max(1, cv.clientHeight);
    if (cssW * cssH * dpr * dpr > MAX_CANVAS_PIXELS) dpr = Math.sqrt(MAX_CANVAS_PIXELS / (cssW * cssH));
    this.cw = Math.max(16, Math.round(cssW * dpr)); this.ch = Math.max(16, Math.round(cssH * dpr));
    if (!gpu.readback) { cv.width = this.cw; cv.height = this.ch; this.canvasW = this.cw; this.canvasH = this.ch; this._fitCanvas(); }
    this.hdrFormat = gpu.features.has('rg11b10ufloat-renderable') ? 'rg11b10ufloat' : 'rgba16float';
    this.color = texture2D(device, 'picture', this.cw, this.ch, this.hdrFormat, USE.target);
    this.depth = texture2D(device, 'depth', this.cw, this.ch, 'depth32float', GPUTextureUsage.RENDER_ATTACHMENT);
    // the clouds' picture: marched at a quarter of the main one's size along each side (two layers: light and
    // see-through, distance), settled into one of two histories that take turns (three layers: the same two, and
    // the shadow map), which everything drawn afterwards reads. The histories are at half the size: each frame's
    // march takes one of the four half-size pixels in each of its own (a different one each frame, in turn), so
    // the clouds' edges come out twice as sharp for the march's cost.
    // (no bigger than at the resolution's third step, RES_STEPS[2]: above it, sharper pictures do not make the clouds
    // dearer (they cost 1.6-2.6x as much at full sharpness), and the targets are not cleared and stored whole for
    // the quarter of them used at the phone's floor; the clouds there come out a little softer than the land)
    this.halfW = Math.ceil(this.cw * RES_STEPS[2] / 2); this.halfH = Math.ceil(this.ch * RES_STEPS[2] / 2);
    this.cloudW = Math.ceil(this.halfW / 2); this.cloudH = Math.ceil(this.halfH / 2);
    this.histW = Math.max(this.halfW, SHADOW_N); this.histH = Math.max(this.halfH, SHADOW_N);
    const layered = (label, w, h, n) => {
      // (copied out only by the tests, on the software GPU: tools/tests/cloud-history.js)
      const t = device.createTexture({ label, size: [w, h, n], format: 'rgba16float', usage: USE.target | (gpu.readback ? GPUTextureUsage.COPY_SRC : 0) });
      t.layers = []; for (let l = 0; l < n; l++) t.layers.push(t.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1 }));
      t.view = t.createView({ dimension: '2d-array' }); return t;
    };
    this.cloudMarch = layered('cloud march', this.cloudW, this.cloudH, 2);
    this.cloudHist = [layered('clouds a', this.histW, this.histH, 3), layered('clouds b', this.histW, this.histH, 3)];
    this.cloudCur = 0; this.cloudPrev = null; this.cloudQuality = 0;
    if (gpu.readback) this.presentTex = texture2D(device, 'present', this.cw, this.ch, 'rgba8unorm', USE.targetRead);

    // ---- the simulation and its fields
    this.sim = new Sim(gpu);
    await this.sim.load(map, (f, text) => progress(0.05 + f * 0.5, text));
    progress(0.6, 'Preparing the picture');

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
    { const id = map.meta.id, kinds = { desert: [[0.17, 0.27, 0.08], 70, 750, 0.25, [2.0, 0, 0, 0]], snow: [[0.05, 0.10, 0.05], 420, 1400, 0.85, [0, 1.5, 0.05, 1]], prairie: [[0.17, 0.22, 0.08], 45, 900, 0, [0, 0, 0.8, 1]] }, kd = kinds[id];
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
      this.lod.setHeights(map, W, gLo, gHi); }
    // the whole world, coarsely, for the land beyond the window (a single cell where the place is one map)
    { const cn = W ? W.coarse.n : 1;
      this.worldTex = texture2D(device, 'the world, coarsely', cn, cn, 'rgba32uint', USE.sampled);
      device.queue.writeTexture({ texture: this.worldTex }, W ? W.coarse.data : new Uint32Array(4), { bytesPerRow: cn * 16 }, [cn, cn]); }
    this.worldPos = new Float32Array([W ? W.x0 : 0, W ? W.z0 : 0, W ? W.size : 0, W ? 1 : 0]);
    this.sim.worldPos = this.worldPos;
    // light on the distant land: shadows cast by the whole world, the sky shut out of valleys (see farlight.js)
    this.farLight = new FarLight(this); await this.farLight.load(W, this.worldTex);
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
    this.lTerrain = layout(device, 'terrain fields', [
      L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v', 'unfilterable-float'), L.tex(2, 'f'),
      L.tex(3, 'f'), L.tex(4, 'f'), L.samp(5, 'vf'), L.tex(6, 'f'), L.tex(7, 'v', 'float', '3d'), L.tex(8, 'f'), L.samp(9, 'f'), L.tex(10, 'f'),
      L.tex(11, 'f'), L.tex(12, 'f'), L.tex(13, 'vf'), L.samp(14, 'vf'), L.tex(15, 'f'), L.tex(16, 'f'), L.tex(17, 'f'), L.tex(18, 'f'), L.tex(19, 'f'), L.tex(20, 'vf', 'uint'), L.buf(21, 'f', true), L.ubo(22, 'v')]);
    // (22: the land's detail over the Sword's carved cuts, see LOD_WGSL in terrainlod.js; all zero while there are none)
    this.lodCutBuf = uniformBuffer(device, 'land over cuts', 4 + 8 * 8);
    // one per step of the simulation's cycle: the fields swap copies as they are stepped
    // (and one set per schedule of the simulation, since a coarser schedule swaps them at other times)
    this.bgTerrain = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.bgTerrain.push(bindGroup(device, `terrain fields ${k}.${c}`, this.lTerrain,
      [this.sim.viewAt('H', c, k), this.sim.viewAt('D', c, k), this.sim.viewAt('L', c, k), this.sim.viewAt('S', c, k), this.sim.viewAt('X', c, k), this.sLin,
        this.sim.viewAt('K', c, k), this.sim.viewAt('C', c, k), this.sim.viewAt('Fi', c, k), this.sRep, this.sim.viewAt('V', c, k),
        this.sim.viewAt('Sh', c, k), this.paintTex.view, this.noiseTex.view, this.sTri, this.sim.viewAt('wind', c, k), this.sim.viewAt('E', c, k), this.sim.viewAt('B', c, k), this.sim.tKind.view, this.sim.viewAt('Gr', c, k), this.worldTex.view, { buffer: this.farLight.buf }, this.lodCutBuf]));
    const depthState = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' };
    this.pTerrain = await renderPipeline(device, 'terrain', [this.lFrame, this.lTerrain], this.painted ? TERRAIN_PAINTED : TERRAIN, {
      buffers: [
        { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] },
        { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x4' }] }],
      targets: [{ format: this.hdrFormat }], depth: depthState, cullMode: 'back' });
    // ---- plants
    this.plants = new Plants(this);
    await this.plants.load(map, this.hdrFormat, depthState);
    this.flowers = new Flowers(this);
    await this.flowers.load(map, this.hdrFormat, depthState);
    this._seen = (x, z, s) => this.lod._visibleNode(x, z, s);
    progress(0.8, 'Preparing the sky');
    this.pSky = await renderPipeline(device, 'sky', [this.lFrame], SKY_PASS, {
      targets: [{ format: this.hdrFormat }], depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'equal' } });
    // ---- clouds: the noise they are made of, the march, the settling into the history, their shadow
    this.cloudNoise = await makeCloudNoise(device);
    // (the ground the clouds' base stands over: fixed in the world, or in a world of high ranges and low valleys a weak
    // share of a very wide mean of the land, eased over 40 s: never the window's own mean, see cloudground.js)
    this.cloudGround = makeCloudGround(W, map.meta, this._windowGround());
    this.groundMean = this._cloudGroundAt(); this._groundAt = null;
    this.sRepTri = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
    // the powers' marks on the clouds (see CLOUD_EDIT): the map the clouds read, and the one each painting is made in
    // (then copied over it)
    const editTex = label => { const t = device.createTexture({ label, size: [EDIT_N, EDIT_N], format: 'rg16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST }); t.view = t.createView(); return t; };
    this.editTex = editTex('cloud marks'); this.editNew = editTex('cloud marks new');
    this.editUBO = uniformBuffer(device, 'cloud marks', EDIT_FLOATS);
    this.lEdit = layout(device, 'cloud marks', [L.tex(0, 'f', 'unfilterable-float'), L.ubo(1, 'f')]);
    this.bgEdit = bindGroup(device, 'cloud marks', this.lEdit, [this.editTex.view, this.editUBO]);
    this.pEdit = await renderPipeline(device, 'cloud marks', [this.lEdit], CLOUD_EDIT, { targets: [{ format: 'rg16float' }] });
    this._editPass = { label: 'cloud marks', colorAttachments: [{ view: this.editNew.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] };
    this._editClearPass = { label: 'cloud marks cleared', colorAttachments: [{ view: this.editTex.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] };
    // (bx, by: bounds on the largest burn and gather anywhere in the map; acc: seconds since it was last painted)
    this.cloudEdit = { bx: 0, by: 0, acc: 0, fade: 0, n: 0, run: false, clear: true, live: false, sb: 0, sg: 0, ox: 0, oz: 0,
      has: false, box: new Float64Array(4), rx: new Int32Array(4), ry: new Int32Array(4), nx: 0, ny: 0 };
    // (box: the part of the map anything has been painted in since it was last empty, map metres x0, z0, x1, z1,
    // unwrapped about its middle; only that is painted and copied: rx, ry its texel spans, split where the map wraps,
    // as start, length pairs, nx, ny how many)
    this._editStamp = this._editStampAt.bind(this);
    // (one copy for each painted rectangle, at most four where the box straddles the map's wrap both ways)
    this._editCopy = [];
    for (let i = 0; i < 4; i++) this._editCopy.push([{ texture: this.editNew, origin: { x: 0, y: 0, z: 0 } }, { texture: this.editTex, origin: { x: 0, y: 0, z: 0 } }, [EDIT_N, EDIT_N, 1]]);
    // (6: the march's blue noise; this group is the march's and the shadow's own, not the frame's. Twice over: as it
    // has always been, and with the powers' marks at 7, drawn with only while the marks hold anything: see `marks` in
    // wgsl/clouds.js. Both are built here, while loading; nothing is compiled when a power first touches the sky.)
    const lc = [L.tex(0, 'f', 'float', '3d'), L.tex(1, 'f', 'float', '3d'), L.tex(2, 'f', 'float', '3d'), L.tex(3, 'f'), L.samp(4, 'f'), L.samp(5, 'f'), L.tex(6, 'f')];
    this.lCloud = layout(device, 'cloud march', lc);
    this.lCloudM = layout(device, 'cloud march, marks', [...lc, L.tex(7, 'f')]);
    this.bgCloud = []; this.bgCloudM = [];
    const cn = this.cloudNoise;
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) {
      const e = [this.sim.viewAt('C', c, k), cn.shape.view, cn.detail.view, cn.weather.view, this.sLinClamp, this.sRepTri, cn.blue.view];
      this.bgCloud.push(bindGroup(device, `cloud march ${k}.${c}`, this.lCloud, e));
      this.bgCloudM.push(bindGroup(device, `cloud march, marks ${k}.${c}`, this.lCloudM, [...e, this.editTex.view]));
    }
    const f16 = { format: 'rgba16float' }, none = { format: 'rgba16float', writeMask: 0 };
    this.cloudUBO = uniformBuffer(device, 'cloud history', CLOUD_RU_FLOATS);
    this.lResolve = layout(device, 'cloud history', [L.tex(0, 'f', 'float', '2d-array'), L.ubo(1, 'f')]);
    this.bgResolve = bindGroup(device, 'cloud history', this.lResolve, [this.cloudMarch.view, this.cloudUBO]);
    // (the march reads the history's uniforms too: which of the four half-size pixels it takes this frame)
    this.lMarchSub = layout(device, 'cloud march sub', [L.ubo(0, 'f')]);
    this.bgMarchSub = bindGroup(device, 'cloud march sub', this.lMarchSub, [this.cloudUBO]);
    [this.pCloud, this.pCloudM, this.pResolve, this.pShadow, this.pShadowM] = await Promise.all([
      renderPipeline(device, 'cloud march', [this.lFrame, this.lCloud, this.lMarchSub], CLOUD_MARCH, { targets: [f16, f16] }),
      renderPipeline(device, 'cloud march, marks', [this.lFrame, this.lCloudM, this.lMarchSub], CLOUD_MARCH_MARKS, { targets: [f16, f16] }),
      renderPipeline(device, 'cloud history', [this.lFrame, this.lResolve], CLOUD_RESOLVE, { targets: [f16, f16, none] }),
      renderPipeline(device, 'cloud shadow', [this.lFrame, this.lCloud, this.lResolve], CLOUD_SHADOW, { targets: [none, none, f16] }),
      renderPipeline(device, 'cloud shadow, marks', [this.lFrame, this.lCloudM, this.lResolve], CLOUD_SHADOW_MARKS, { targets: [none, none, f16] }),
    ]);
    this._cloudPass = { label: 'clouds', colorAttachments: this.cloudMarch.layers.map(v => ({ view: v, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] })) };
    this._resolvePass = this.cloudHist.map(t => ({ label: 'cloud history', colorAttachments: t.layers.map((v, l) => ({ view: v, loadOp: 'clear', storeOp: 'store', clearValue: l === 0 ? [0, 0, 0, 1] : l === 1 ? [0, 0, 0, 0] : [1, 1, 1, 1] })) }));
    // (storms: every storm there is, see _skyPowers; storm: the one of them the clouds draw as a tower)
    this.skyFx = { storm: new Float32Array(4), storms: new Float32Array(STORMS * STORM_FLOATS), whirl: new Float32Array(4), push: new Float32Array(4), lag: new Float32Array(4) };
    this._prevVP = new Float32Array(16); this._prevCU = new Float32Array(4); this._prevWorld = [0, 0]; this._prevCam = [0, 0, 0];
    this.cloudDrift = [0, 0];

    // ---- the player's figure
    const fig = buildFigure();
    this.figVB = device.createBuffer({ label: 'figure', size: fig.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.figVB, 0, fig.vertices);
    this.figIB = device.createBuffer({ label: 'figure index', size: Math.ceil(fig.indices.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.figIB, 0, fig.indices);
    this.figCount = fig.indices.length;
    this.figUBO = uniformBuffer(device, 'figure', 12);         // (8..11: the Sword's pose, sword.pose)
    this.figKeys = uniformBuffer(device, 'figure swings', SWING_KEYS_VEC4 * 4); this.figKeys.data.set(SWING_KEYS); device.queue.writeBuffer(this.figKeys, 0, this.figKeys.data);   // (the Sword's swings, figure.js: written once)
    this.lFig = layout(device, 'figure', [L.ubo(0, 'vf'), L.tex(1, 'f'), L.samp(2, 'f'), L.ubo(3, 'v')]);
    this.bgFig = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.bgFig.push(bindGroup(device, `figure ${k}.${c}`, this.lFig, [this.figUBO, this.sim.viewAt('Sh', c, k), this.sLin, this.figKeys]));
    this.pFig = await renderPipeline(device, 'figure', [this.lFrame, this.lFig], FIGURE, {
      buffers: [{ arrayStride: 28, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] }],
      targets: [{ format: this.hdrFormat }], depth: depthState, cullMode: 'back' });
    // ---- villagers, animals, houses and thrown weapons (the game fills engine.folk's rows each frame)
    this.folk = new FolkDraw(this);
    await this.folk.load(map, this.hdrFormat, depthState);
    // ---- the Sword's cuts: the carve pass and the faces (see cuts.js)
    this.swordDetail = 0;
    this.cuts = new Cuts(this); await this.cuts.load(this.hdrFormat, depthState);

    // ---- particles
    this.lParts = layout(device, 'particles draw', [L.buf(0, 'v', true), L.tex(1, 'f'), L.samp(2, 'f')]);
    this.bgParts = bindGroup(device, 'particles draw', this.lParts, [this.sim.particleBuf, this.noiseTex.view, this.sTri]);
    this.pParts = await renderPipeline(device, 'particles draw', [this.lFrame, this.lParts], PARTICLE_DRAW, {
      topology: 'triangle-strip',
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }],
      depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } });

    // ---- dust devils
    this.lDevil = layout(device, 'devils', [L.tex(0, 'f'), L.samp(1, 'f')]);
    this.bgDevil = bindGroup(device, 'devils', this.lDevil, [this.noiseTex.view, this.sTri]);
    this.pDevil = await renderPipeline(device, 'devils', [this.lFrame, this.lDevil], DEVILS, {
      topology: 'triangle-strip',
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }],
      depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } });

    // ---- bolts of lightning and the rims of the holes of space: ribbons that face the eye, added to the picture
    this.pStreaks = await renderPipeline(device, 'bolts and portals', [this.lFrame], STREAKS, {
      topology: 'triangle-strip',
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }],
      depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } });
    this._rings = new Float32Array(16); this._times = new Float32Array(16);
    // ---- the Sword's light (swordfx.js): one pipeline, drawn only while there is any
    this.swordfx = new SwordFx(this); await this.swordfx.load(this.hdrFormat, depthState);

    // ---- the black hole: one card that faces the eye
    this.pHole = await renderPipeline(device, 'black hole', [this.lFrame, this.lDevil], HOLE, {
      topology: 'triangle-strip',
      targets: [{ format: this.hdrFormat, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }],
      depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } });

    // ---- final pass
    this.postUBO = uniformBuffer(device, 'post', 16);           // (7: grey, 8..15: the Sword's seam, see _swordSeam)
    this.lPost = layout(device, 'post', [L.ubo(0, 'f'), L.tex(1, 'f'), L.samp(2, 'f')]);
    this.bgPost = bindGroup(device, 'post', this.lPost, [this.postUBO, this.color.view, this.sLin]);
    this.pPost = await renderPipeline(device, 'post', [this.lPost], POST, { targets: [{ format: gpu.format }] });

    // pass descriptors, reused every frame
    this._mainPass = { label: 'picture', colorAttachments: [{ view: this.color.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: { view: this.depth.view, depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 } };
    this._finalPass = { label: 'to screen', colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
    // ---- pure load, for learning the GPU's full clock while loading and for the benchmark's ladder
    this.unit = new LoadUnit(device); await this.unit.load();
    this.loadUnits = 0;               // units of pure load added to each frame (0 in play)
    // ---- the GPU's own stopwatch, one slot per simulation stage and per drawing pass
    this.timer = null;
    if (gpu.features.has('timestamp-query') && !this.noTimer) {
      const names = [...this.sim.stages.map(st => 'sim: ' + st.name), 'pass: clouds', 'pass: picture', 'pass: to screen', 'load units', 'pass: cloud history', 'pass: far light', 'pass: flowers air', 'pass: cloud edits', 'pass: sword cuts'];
      this.timer = new GpuTimer(device, names);
      const nS = this.sim.stages.length;
      this.timer.attach(this._cloudPass, nS); this.timer.attach(this._mainPass, nS + 1); this.timer.attach(this._finalPass, nS + 2);
      for (const d of this._resolvePass) this.timer.attach(d, nS + 4);
      this._tCloud = nS; this._tMain = nS + 1; this._tFinal = nS + 2; this._tUnit = nS + 3; this._tResolve = nS + 4;
      this._tFarLight = nS + 5;          // (far light: timed only on the frames it runs, after a window move or a sun turn)
      this._tAir = nS + 6;               // (the flowers' and grass's air, once per instance: only on frames with any drawn)
      this._tEdit = nS + 7; this.timer.attach(this._editPass, nS + 7);   // (the powers' marks on the clouds: only while there are any)
      this._tCuts = nS + 8;              // (the Sword's carve pass: only on frames with cut work)
      // the stage whose time tells how fast the GPU is clocked: it does the same work whatever is on screen
      this.clockSlot = names.indexOf('sim: light');      // (light: every frame, a fixed sun, no powers; water depth now rests on dry tiles)
    }
    progress(1, 'Ready');
  }

  setResolution(level) { this.resLevel = Math.max(0, Math.min(RES_STEPS.length - 1, level)); this._canvasDirty = true; }
  // At the two lowest sharpness steps the canvas shrinks to the picture's size and the browser stretches it to the
  // screen: the pass to the screen then works 0.75 MP, not 3. (Only on a change of step, never per frame; this.cw/ch
  // and the targets stay as they are; not with the read-back presenter, which sizes the canvas itself. Done at the
  // start of the next frame, before its getCurrentTexture: resizing after a frame was submitted, in the same task,
  // would drop the frame being presented and show it black.)
  _fitCanvas() {
    const gpu = this.gpu; if (!gpu || gpu.readback || !this.cw) return;
    const fit = this.resLevel >= 5, w = fit ? this.renderW : this.cw, h = fit ? this.renderH : this.ch;
    if (w === this.canvasW && h === this.canvasH) return;
    this.canvasW = w; this.canvasH = h; gpu.canvas.width = w; gpu.canvas.height = h;
  }
  // The size of the picture being drawn: an even number of pixels each way, and never more than the targets hold.
  // (The phone's canvas is 2809 wide: rounding that to an even number upward asked for one pixel too many, and
  // the GPU refused every frame at full sharpness. Rounding is downward now, and capped.)
  get renderW() { return Math.min(this.cw, Math.max(8, Math.floor(this.cw * RES_STEPS[this.resLevel] / 2) * 2)); }
  get renderH() { return Math.min(this.ch, Math.max(8, Math.floor(this.ch * RES_STEPS[this.resLevel] / 2) * 2)); }
  megapixels() { return this.renderW * this.renderH / 1e6; }

  // scene: { camera, player, dt, sky: { sunDir, sunColor, skyTop, skyHorizon, fog } }
  frame(scene) {
    const pm = this.pageMarks || (this.pageMarks = new Float64Array(5)); pm[0] = performance.now();   // (page-work marks for the benchmark: start, prepared, encoded, before and after the submit)
    const { device, gpu } = this;
    if (gpu.lost) return;
    if (this._canvasDirty) { this._canvasDirty = false; this._fitCanvas(); }
    const cam = scene.camera, w = this.renderW, h = this.renderH;
    this.frameNo++; this.time += scene.dt;

    // what of the land is in view (this also sets the edges of the view, which the flowers' tiles are tested against)
    this.lod.setDetail(Math.max(20, 44 * Math.min(1, Math.max(0.6, h / 875)) * (this.landDetail ?? 1)));
    if (this.cuts) this.cuts.lodCuts(scene.world.sword, this.lod, cam);      // (the land finer over carved cuts: before choosing its pieces)
    const nInst = this.parts.terrain ? this.lod.select(cam.viewProj, cam.x, cam.z, cam.y, this.parts.farLand === false) : 0;
    if (nInst) device.queue.writeBuffer(this.instVB, 0, this.lod.inst, 0, nInst * 4);
    this.flowers.markGrown(scene.world.brushes);
    if (!(this.parts.plants && nInst)) { this.flowers.fade = 0; this.flowers.fade2 = 0; this.flowers.fade3 = 0; }
    if (this.parts.plants && nInst) this.flowers.prepare(cam, scene.world.cam, this.lod._planes, this.plantReach); else { this.flowers.count = 0; this.flowers.count2 = 0; this.flowers.count3 = 0; this.sim.floraOn = false; this.sim.giantsOn = false; this.sim.grassOn = false; }
    this.sim.setVillageRows(this.folk ? this.folk.ground : null, this.folk ? this.folk.nGround : 0, cam.x, cam.z, this.parts.folk !== false && (this.sim.floraOn || this.sim.grassOn) && (this.plantReach ?? 1) > 0.36);   // (village yards, paths and crops for the grass: look-5; off at the plants knob's lowest level)
    const u = this.frameUBO.data, sky = scene.sky;
    u.set(cam.viewProj, 0); u.set(cam.invViewProj, 16);
    u[32] = cam.x; u[33] = cam.y; u[34] = cam.z; u[35] = this.time;
    u[36] = sky.sunDir[0]; u[37] = sky.sunDir[1]; u[38] = sky.sunDir[2];
    u[40] = sky.sunColor[0]; u[41] = sky.sunColor[1]; u[42] = sky.sunColor[2]; u[43] = sky.sunColor[3];
    u[44] = sky.skyTop[0]; u[45] = sky.skyTop[1]; u[46] = sky.skyTop[2];
    u[48] = sky.skyHorizon[0]; u[49] = sky.skyHorizon[1]; u[50] = sky.skyHorizon[2];
    u[52] = sky.fog[0]; u[53] = sky.fog[1]; u[54] = sky.fog[2]; u[55] = sky.fog[3];
    u[56] = this.map.size; u[57] = this.map.cell; u[58] = this.map.n; u[59] = this.map.meta.seaLevel;
    u[60] = w; u[61] = h; u[62] = 1 / w; u[63] = 1 / h;
    u[64] = this.lod.range0; u[65] = 0.7; u[66] = this.lod.hc; u[67] = 0;
    u[68] = scene.player.x; u[69] = scene.player.y; u[70] = scene.player.z; u[71] = scene.player.yaw;
    u[72] = this.frameNo; u[73] = scene.dt; u[74] = 1; u[75] = 2 * Math.tan(cam.fov / 2) / h;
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
    if (scene.whirls) { u.set(scene.whirls, 100); u.set(scene.whirlY, 124); u.set(scene.whirlOn, 128); }
    if (scene.reticle) u.set(scene.reticle, 116);
    const lf = sky.leaf || [0.80, 0.40, 0.08, 1]; u[132] = lf[0]; u[133] = lf[1]; u[134] = lf[2]; u[135] = lf[3];
    u.set(this.sim.streams, 136);
    if (scene.hole) u.set(scene.hole, 168);
    u.set(this.palette, 176);
    // the newer powers: bolts, mist and the height of its floors, a bolt's flash, rings of force and time bent (from
    // the brushes), the holes of space
    const fx = scene.fx;
    if (fx) { u.set(fx.bolts, 264); u.set(fx.fogs, 280); u.set(fx.fogY, 312); u[320] = fx.flash; u[321] = fx.linked || 0; u[322] = fx.anyFog || 0; u.set(fx.portals, 340); }
    { const r = this._rings, t = this._times, b = scene.world.brushes; r.fill(0); t.fill(0); let n = 0, m = 0;
      for (let i = 0; i < 8; i++) {
        const k = i * 12;
        if (b[k + 3] === 15 && b[k + 6] > 0 && n < 4) { r[n * 4] = b[k]; r[n * 4 + 1] = b[k + 1]; r[n * 4 + 2] = b[k + 7]; r[n * 4 + 3] = Math.min(1, b[k + 6]) * (1 - Math.min(1, b[k + 7] / Math.max(b[k + 2], 1))); n++; }
        else if (b[k + 3] === 16 && b[k + 6] > 0 && m < 4 && b[k + 4] === 0 && b[k + 5] === 0) {   // (a half-plane time brush, the Sword's Time Cut, greys its side through the post seam instead)
          // how much: slowed or stopped 0..1 as it is; sped up up to eight times as fast, shown as a part of that; turned back as it is
          const md = Math.round(b[k + 7]), s = b[k + 6], how = md === 1 ? s / 7 : s;
          t[m * 4] = b[k]; t[m * 4 + 1] = b[k + 1]; t[m * 4 + 2] = b[k + 2]; t[m * 4 + 3] = (md === 3 ? 4 : md + 1) + Math.min(0.999, Math.max(0.001, how)); m++;
        }
      }
      u.set(r, 324); u.set(t, 348);
      u[323] = m > 0 || (fx && fx.portals && (fx.portals[3] > 0 || fx.portals[7] > 0)) ? 1 : 0; }
    u.set(this.flora, 224); u[244] = this.flowers.mid[0]; u[245] = this.flowers.mid[1]; u[246] = this.flowers.fade;
    u[248] = this.flowers.mid2[0]; u[249] = this.flowers.mid2[1]; u[250] = this.flowers.fade2;
    u[252] = this.flowers.mid3[0]; u[253] = this.flowers.mid3[1]; u[254] = this.flowers.fade3; u.set(this.grass, 256);
    u.set(this.farView, 368);
    u.set(this.worldPos, 380);
    u[416] = this.farShape ?? 1;
    const hwv = Math.min(this.halfW, Math.max(8, Math.ceil(w / 2))), hhv = Math.min(this.halfH, Math.max(8, Math.ceil(h / 2)));
    const cwv = Math.ceil(hwv / 2), chv = Math.ceil(hhv / 2);
    this._cloudPix = h / (2 * hhv);         // (picture pixels to a half-size one: 1, or more over the cap)
    this._skyUniforms(u, scene, hwv, hhv, cwv, chv);
    device.queue.writeBuffer(this.frameUBO, 0, u);

    const p = this.postUBO.data;
    p[0] = w / this.cw; p[1] = h / this.ch; p[2] = (w - 0.5) / this.cw; p[3] = (h - 0.5) / this.ch; p[4] = (sky.exposure || 0.72) * (1 + 0.9 * (scene.fx ? scene.fx.flash : 0)); p[5] = scene.hurt || 0;
    this.sharpen ??= (q => q === null ? 0.07 : +q || 0)(typeof location !== 'undefined' ? new URLSearchParams(location.search).get('sharpen') : null);
    p[6] = this.resLevel >= 5 && this.sharpen > 0 ? this.sharpen * ss(0.9, 0.5, w / this.cw) : 0;   // sharpen (?sharpen=0 off): only at levels 5-6, where the browser stretches
    this._swordSeam(scene.world.sword, cam, scene.player, p);
    device.queue.writeBuffer(this.postUBO, 0, p);

    const pl = scene.player, fu = this.figUBO.data;
    fu[0] = pl.x; fu[1] = pl.y; fu[2] = pl.z; fu[3] = pl.yaw; fu[4] = pl.stride; fu[5] = pl.flying ? (pl.airSpeed || 0) : pl.speed; fu[6] = pl.onGround ? 0 : 1; fu[7] = pl.flyBlend || 0;
    const sw = scene.world.sword; if (sw) fu.set(sw.pose, 8); else { fu[8] = 0; fu[9] = 0; fu[10] = 0; fu[11] = 0; }
    device.queue.writeBuffer(this.figUBO, 0, fu);
    this.swordfx?.prepare(sw, cam, scene.player);
    if (this.parts.folk) this.folk.prepare(cam, h);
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
      cp.setPipeline(ed.live ? this.pCloudM : this.pCloud); cp.setBindGroup(0, this.bgFrames[prev]); cp.setBindGroup(1, (ed.live ? this.bgCloudM : this.bgCloud)[this.sim.schedule * Sim.CYCLE + this.sim.phase]); cp.setBindGroup(2, this.bgMarchSub); cp.draw(3); c.draws++; c.tris++;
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
        rp.setPipeline(ed.live ? this.pShadowM : this.pShadow); rp.setBindGroup(1, (ed.live ? this.bgCloudM : this.bgCloud)[this.sim.schedule * Sim.CYCLE + this.sim.phase]); rp.setBindGroup(2, this.bgResolve); rp.draw(3); c.draws++;
      }
      rp.end();
    }
    this.bgFrame = this.bgFrames[cur]; this.cloudCur = prev;
    // ---- the air in front of the flowers and grass, once per instance, from this frame's cloud picture
    if (this.parts.plants && nInst && (this.flowers.count || this.flowers.count2 || this.flowers.count3)) this.flowers.encodeAir(enc, cur, this.parts, timer ? (this._airDesc ??= () => this.timer.compute(this._tAir)) : undefined);

    // ---- the picture
    if (this.cuts) this.cuts.prepare(cam, scene.world.sword, w, h); this.plants.cutTrees?.(scene.world.sword, this.map);
    const mp = enc.beginRenderPass(this._mainPass); c.passes++; if (timer) timer.mark(this._tMain);
    mp.setViewport(0, 0, w, h, 0, 1); mp.setScissorRect(0, 0, w, h);
    mp.setBindGroup(0, this.bgFrame);
    // (what stands on the land first, nearest first, and the land after it: the land's painting is the dearest
    // per pixel, and every pixel already covered by grass or a flower is then skipped)
    if (this.parts.plants && this.plants.count && nInst) {
      this.plants.draw(mp, cam, this._seen, this.plantReach, Math.max(0, cam.y - this.map.solidAt(cam.x, cam.z)), this.parts); c.draws += this.plants.draws; c.tris += this.plants.tris;
    }
    if (this.flowers.count || this.flowers.count2 || this.flowers.count3) { this.flowers.draw(mp, this.parts); c.draws += this.flowers.draws; c.tris += this.flowers.tris; }
    // (villagers, animals and houses before the land too, for the same reason)
    if (this.parts.folk) this.folk.drawSolid(mp, c);
    if (this.parts.folk) this.folk.drawFar(mp, c);          // (villages afar, fences)
    // (the Sword: cut bodies and tree pieces, the figure, then the cuts' faces, all before the land, so that what
    // stands in a cut shows and the land fails over the opening: DESIGN.md 3.6)
    if (this.parts.sword !== false) { this.folk.drawCut?.(mp, c); this.plants.drawCut?.(mp, c); }
    if (this.parts.figure) {
      mp.setPipeline(this.pFig); mp.setBindGroup(1, this.bgFig[this.sim.schedule * Sim.CYCLE + this.sim.phase]); mp.setVertexBuffer(0, this.figVB); mp.setIndexBuffer(this.figIB, 'uint16');
      mp.drawIndexed(this.figCount); c.draws++; c.tris += this.figCount / 3;
    }
    if (this.cuts) this.cuts.draw(mp, c);
    if (nInst) {
      mp.setPipeline(this.pTerrain); mp.setBindGroup(1, this.bgTerrain[this.sim.schedule * Sim.CYCLE + this.sim.phase]);
      mp.setVertexBuffer(0, this.gridVB); mp.setVertexBuffer(1, this.instVB); mp.setIndexBuffer(this.gridIB, 'uint16');
      mp.drawIndexed(this.gridIndexCount, nInst); c.draws++; c.tris += this.lod.tris;
    }
    if (this.parts.folk) this.folk.drawGround(mp, c);       // (fields, paths, roads round villages)
    if (this.parts.folk) this.folk.drawShadows(mp, c);
    if (this.parts.sky) { mp.setPipeline(this.pSky); mp.draw(3); c.draws++; c.tris++; }
    if (this.parts.particles && this.parts.sim) {
      mp.setPipeline(this.pParts); mp.setBindGroup(1, this.bgParts); mp.draw(4, this.sim.particleCount); c.draws++; c.tris += this.sim.particleCount * 2;
    }
    if (scene.fx && scene.fx.streaks) { mp.setPipeline(this.pStreaks); mp.draw(2 * (STREAK_SEG + 1), 12); c.draws++; c.tris += 12 * STREAK_SEG * 2; }
    if (this.swordfx && this.parts.sword !== false) this.swordfx.draw(mp, c);
    if (scene.hole && scene.hole[3] > 0) { mp.setPipeline(this.pHole); mp.setBindGroup(1, this.bgDevil); mp.draw(4); c.draws++; c.tris += 2; }
    const wl = scene.whirls;
    if (wl && (wl[3] > 0 || wl[7] > 0 || wl[11] > 0 || wl[15] > 0)) { mp.setPipeline(this.pDevil); mp.setBindGroup(1, this.bgDevil); mp.draw(26, 4); c.draws++; c.tris += 96; }
    if (this.parts.folk) this.folk.drawSmoke(mp, c);        // (chimney smoke)
    if (this.parts.folk) this.folk.drawMarks(mp, c);
    mp.end();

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
    if (this.parts.sim) this.sim.afterSubmit();
    if (timer) timer.afterSubmit();
    if (after) after();
    if (this.onGpuDone) {
      const t0 = performance.now(), no = this.frameNo;
      device.queue.onSubmittedWorkDone().then(() => this.onGpuDone(no, performance.now() - t0), () => {});
    }
  }

  // The window has moved through the world by (dx, dz) metres (the map's arrays are already moved along and
  // filled): everything on the GPU that is held in window coordinates moves along with it.
  shift(dx, dz) {
    const map = this.map, n = map.n, sim = this.sim;
    sim.shift(dx, dz);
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
    this.plants.reload(map.plants);
    this.flowers.shift(dx, dz);
    this.folk.shift(dx, dz);
    this.cuts?.shift(dx, dz);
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
    // 1: the shadow map, round the point where the sun's ray from the eye meets the cloud base (on whole texels: still)
    // (the heaped clouds' base: lower than each place names, so that a flyer, held under 1400 m over the sea, can fly
    // into them and over the decks; the place's own figure still sets which places have them higher)
    const base = this.groundMean + CLOUD_LIFT + CLOUD_BASE_K * (cl.base || 900), sd = sky.sunDir, k = Math.max(base - CLOUD_DIP - cam.y, 0) / Math.max(sd[1], 0.12);
    this.cloudBase = base;          // (main.js gives it to the Sword: a Leveller at this height burns the clouds)
    const half = SHADOW_N * SHADOW_TEXEL / 2;
    const ox = Math.floor((cam.x + wx + sd[0] * k - half) / SHADOW_TEXEL) * SHADOW_TEXEL, oz = Math.floor((cam.z + wz + sd[2] * k - half) / SHADOW_TEXEL) * SHADOW_TEXEL;
    u[388] = ox; u[389] = oz; u[390] = 1 / (W * SHADOW_TEXEL); u[391] = 1 / (H * SHADOW_TEXEL);
    // 2: how far the clouds have drifted (with the prevailing wind, faster up there), how much sky they cover, what kind
    this._skyPowers(scene.world);
    // (the drift is kept whole; each noise that reads it gets it reduced by its own tile, see CLOUD_RU)
    const dr = this.cloudDrift;
    u[392] = mod(dr[0], 32768); u[393] = mod(dr[1], 32768);
    const cloudy = wsky.cloudiness === undefined ? 0.5 : wsky.cloudiness, squall = wsky.squall || 0;
    u[394] = Math.min(1, Math.max(0, (cl.cover === undefined ? 0.1 : cl.cover) + cloudy * (cl.coverK || 0.8)));
    u[395] = Math.min(1, Math.max(0, (cl.type === undefined ? 0.5 : cl.type) + 0.45 * squall));
    // 3: the base, how thick heaped cloud grows, how dense, steps along a ray
    u[396] = base; u[397] = cl.thick || 900; u[398] = 1.5 * (cl.sigma || 0.03); u[399] = CLOUD_STEPS[this.cloudQuality] || CLOUD_STEPS[0];
    // 4..7: the powers: the storm, the whirls' turn, the winds' push, bent time's lag
    u[400] = fx.storm[0] - wx; u[401] = fx.storm[1] - wz; u[402] = fx.storm[2]; u[403] = fx.storm[3];
    u.set(fx.whirl, 404); u.set(fx.push, 408); u.set(fx.lag, 412);
    // the history's own: last frame's camera, the window's move since, how much of each new march to take
    const r = this.cloudUBO.data;
    const moved = Math.hypot(cam.x - this._prevCam[0], cam.y - this._prevCam[1], cam.z - this._prevCam[2]);
    const shiftX = wx - this._prevWorld[0], shiftZ = wz - this._prevWorld[1];
    const fresh = !this.cloudPrev || moved > 400 + Math.hypot(shiftX, shiftZ);
    r.set(this._prevVP, 0); r.set(this._prevCU, 16);
    // (each half-size pixel gets a new march every fourth frame: once its history holds a few (it counts them, see
    // CLOUD_RESOLVE) it takes under a fifth of each; a pixel with fewer takes 1/(n+1), so it settles in four frames)
    r[20] = shiftX; r[21] = shiftZ; r[22] = 0.18; r[23] = fresh ? 0 : 1;
    r[24] = W; r[25] = H; r[26] = cwv; r[27] = chv;
    r[28] = ox; r[29] = oz; r[30] = SHADOW_TEXEL; r[31] = 0;
    // which of the four half-size pixels in each of the march's this frame takes (in a turn that crosses), and the
    // half-size picture's own size
    const sub = SUB_ORDER[this.frameNo & 3];
    r[32] = sub[0]; r[33] = sub[1]; r[34] = hwv; r[35] = hhv;
    // the cloud layer's floor and top (as cloudFloor/cloudTopMax had them), whether any power moves the clouds over
    // it, whether any bolt is in flight
    const storm = u[403], hole = u[171];
    r[36] = base - CLOUD_DIP - Math.max(CLOUD_STORM_DIP * storm, CLOUD_HOLE_DIP * hole);
    r[37] = base + 140 + Math.max(Math.max(u[397], 2600 * ss(0.15, 0.6, u[395])), 600 + 3800 * storm) + 60;
    let moves = hole > 0;
    for (let i = 0; i < 4; i++) {
      if (u[100 + i * 4 + 3] * u[100 + i * 4 + 2] > 400 + 0.01 * 2500) moves = true;           // (a whirl big enough to turn them)
      if (u[136 + i * 8 + 3] > 0 && fx.push[i] !== 0) moves = true;
      if (u[323] > 0 && u[348 + i * 4 + 3] > 0 && fx.lag[i] !== 0) moves = true;
    }
    r[38] = moves ? 1 : 0;
    let bolt = 0; for (let i = 0; i < 4; i++) { const w = u[264 + i * 4 + 3]; if (w > 0 && w < 1) bolt = 1; }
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
    r[51] = this._cloudEdits(scene, u, wx, wz) ? 1 : 0;
    // the shadow map: its move since last frame (whole texels), this frame's band of 64 rows, and whether all of it
    // is marched afresh (a power moving the clouds, a storm changing, the weather's jump, no map last frame)
    const sh = this._shadowRef || (this._shadowRef = { ok: false, ox: 0, oz: 0, base: 0, cover: 0, kind: 0 });
    const jump = Math.abs(base - sh.base) > 15 || Math.abs(u[394] - sh.cover) > 0.01 || Math.abs(u[395] - sh.kind) > 0.01;
    // (a storm: while it builds, moves or goes fast; one that stands, drifting and weakening over minutes, changes
    // less in the four frames a band takes to come round than the clouds' own drift does)
    const sr = this._stormRef || (this._stormRef = new Float32Array(4)), sf = fx.storm;
    const stormy = Math.max(storm, sr[3]) > 0.002 && (Math.abs(storm - sr[3]) > 0.002 || Math.abs(sf[0] - sr[0]) + Math.abs(sf[1] - sr[1]) > 20 || Math.abs(sf[2] - sr[2]) > 0.01 * sr[2]);
    sr.set(sf);
    const full = !sh.ok || moves || stormy || jump || Math.abs(ox - sh.ox) >= SHADOW_N * SHADOW_TEXEL || Math.abs(oz - sh.oz) >= SHADOW_N * SHADOW_TEXEL;
    r[52] = Math.round((ox - sh.ox) / SHADOW_TEXEL); r[53] = Math.round((oz - sh.oz) / SHADOW_TEXEL);
    r[54] = (this.frameNo & 3) * (SHADOW_N / 4); r[55] = full ? 1 : 0;
    sh.ok = !!this.parts.clouds; sh.ox = ox; sh.oz = oz;
    if (full) { sh.base = base; sh.cover = u[394]; sh.kind = u[395]; }
    this.device.queue.writeBuffer(this.cloudUBO, 0, r);
    this._prevVP.set(cam.viewProj); this._prevCU[0] = u[384]; this._prevCU[1] = u[385]; this._prevCU[2] = u[386]; this._prevCU[3] = u[387];
    this._prevWorld[0] = wx; this._prevWorld[1] = wz; this._prevCam[0] = cam.x; this._prevCam[1] = cam.y; this._prevCam[2] = cam.z;
    this.cloudPrev = true;
  }

  // The menu's Reset: the powers' work on the clouds goes too (a storm's tower, whirls' turn, winds' push, bent time's
  // lag); the shadow map is marched afresh next frame. (The history is kept: started afresh it shows the start-up
  // grain for a few frames, while the old storm left in it fades within about four; tools/tests/reset-storm.js.)
  // The storms gone at once from the sky (the benchmark ends the powers' storms): their tower and list, not the
  // marks they left (those fade as they would).
  endStorms() { this.skyFx.storm.fill(0); this.skyFx.storms.fill(0); if (this._stormRef) this._stormRef.fill(0); if (this._shadowRef) this._shadowRef.ok = false; }
  resetSky() {
    const fx = this.skyFx; fx.storm.fill(0); fx.storms.fill(0); fx.whirl.fill(0); fx.push.fill(0); fx.lag.fill(0);
    const ed = this.cloudEdit; ed.bx = ed.by = ed.acc = ed.fade = 0; ed.clear = true; ed.run = false; ed.live = false; ed.has = false;
    if (this._shadowRef) this._shadowRef.ok = false;
  }

  // The powers' marks on the clouds (see CLOUD_EDIT in wgsl/clouds.js): a stamp for each power reaching the clouds
  // over it this frame, and whether the map is painted this frame: every other frame while a power is at it (what the
  // stamps add), every EDIT_TICK seconds while it holds anything (what fades), never while it is empty. Returns
  // whether the clouds read it this frame. Rates are per second at a stamp's middle, made per painting by the
  // seconds since the last one.
  _cloudEdits(scene, u, wx, wz) {
    const ed = this.cloudEdit, d = this.editUBO.data, b = scene.world.brushes;
    ed.n = 0; ed.sb = 0; ed.sg = 0; ed.run = false;
    if (!this.parts.clouds) return ed.live;
    // (a stamp's place in the map: window metres + the window's corner - the drift, as the clouds read it)
    ed.ox = wx - u[392]; ed.oz = wz - u[393];
    const stamp = this._editStamp;
    for (let i = 0; i < 8; i++) {
      const k = i * 12, kind = b[k + 3], r = b[k + 2], s = b[k + 6], md = b[k + 7], last = b[k + 11], x = b[k], z = b[k + 1];
      if (s <= 0) continue;
      const still = b[k + 4] === 0 && b[k + 5] === 0;
      if (kind === 1) {
        // a gale tears the cloud over it thin (the whole map's: over the eye); a great whirl's rising air gathers it
        // at its middle (not a dust devil: as for the turn it gives the clouds, see cloudMove)
        if (md < 0.5) { if (s > 25) { const all = r > 1600; stamp(all ? u[32] : x, all ? u[34] : z, Math.min(1600, Math.max(400, 1.5 * r)), 0.01 * (s - 25), 0, 0); } }
        else { const wk = Math.min(1, Math.max(0, (s * r - 400) / 2500)); if (wk > 0.2) stamp(x, z, Math.min(1200, Math.max(400, 1.2 * r)), 0, 0.15 * wk, 0); }
      }
      // heat and flame burn the cloud over them away, a wide fire faster than an ember (a touch of heat hardly: as
      // it burns off the mist)
      else if (kind === 2) stamp(x, z, 300 + 9 * r, 0.6 * ss(0.05, 0.5, last) * (0.4 + 0.6 * Math.min(1, Math.max(0, (r - 4) / 30))), 0, 0);
      else if (kind === 4) {
        if (md > 2.5) { if (last > 0.05) stamp(x, z, 400 + 10 * r, 0.12 * s * last, 0, 0); else if (last < -0.05) stamp(x, z, 350 + 9 * r, 0, 0.12 * s * -last, 0); }  // a crush's sinking air clears it, a lift gathers it
        else if (md > 1.5) stamp(x, z, 350 + 9 * r, 0, Math.min(0.2, 0.006 * s), 0);                   // a gather lifts the air too
        else if (md > 0.5) stamp(x, z, 400 + 10 * r, Math.min(0.5, 0.08 * s), 0, 0);                   // a slam
      }
      // water poured still over a wide area is rain: a cloud gathers over it (the held power: a splash is no rain);
      // beyond 50 m it is rain from the sky (kind 7), and the cloud gathers the same way
      else if ((kind === 3 || kind === 7) && i === 0 && md < 0.5 && still && r >= 12) stamp(x, z, markReach(400, 10, r), 0, 0.25 * Math.min(1, last), 0);
      // a wide freeze seeds the cloud over it with ice, which falls out of it: a hole, slowly (the brush's mode is
      // how much of the power is used)
      else if (kind === 5 && still && r >= 12) stamp(x, z, markReach(300, 8, r), 0.15 * Math.min(1, md), 0, 0);
      // time turned back heals the marks; where it runs fast they age faster
      else if (kind === 16 && still) { const m = Math.round(md); if (m === 2) stamp(x, z, 300 + 10 * r, 0, 0, 0.6 * s); else if (m === 1) stamp(x, z, 300 + 10 * r, 0, 0, s / 90); }
    }
    // the black hole swallows the clouds it winds in; every storm leaves its sky cloudier (cloud gathers over it,
    // as wide as its tower: the whole map's over the eye), and so does the sky's one rain call
    const hole = scene.hole; if (hole && hole[3] > 0) stamp(hole[0], hole[2], 1600, 0.5 * hole[3], 0, 0);
    const fs = this.skyFx.storms;
    for (let i = 0; i < STORMS; i++) {
      const j = i * STORM_FLOATS, s = fs[j + 3]; if (s <= 0.05 || fs[j + 11] > 0) continue;      // (the Water's rain and a freeze's snow mark the clouds by their brush, above)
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
    if (!ed.live && ed.sb + ed.sg <= 0) { ed.acc = 0; ed.fade = 0; ed.has = false; return false; }      // (empty, and nothing adds to it)
    // (the stamps' clock runs only while there are any: a power's first painting is not given the idle time before it)
    ed.acc = ed.n ? Math.min(ed.acc + dt, 0.2) : 0; ed.fade = Math.min(ed.fade + dt, 4 * EDIT_TICK);
    const tick = ed.fade >= EDIT_TICK;
    if (!tick && ed.acc < 0.06) return ed.live;
    // paint: what fades (on its ticks only), what the stamps add; and the same steps to the bounds on the largest
    // burn and gather in the map, see editBound
    const a = ed.acc, keep = tick ? Math.exp(-ed.fade / EDIT_TAU) : 1, lose = tick ? ed.fade / EDIT_LIN : 0;
    d[0] = keep; d[1] = lose; d[2] = ed.n; d[3] = 0;
    for (let i = 0; i < ed.n; i++) { const k = 4 + i * 8; d[k + 4] *= a; d[k + 5] *= a; d[k + 6] *= a; }
    ed.bx = editBound(ed.bx, keep, lose, ed.sb * a); ed.by = editBound(ed.by, keep, lose, ed.sg * a);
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

  // One stamp of the powers' marks (see _cloudEdits): x, z window metres, R radius (m), burn, gather and heal per
  // second at its middle. (A method bound once, not a closure made each frame: no garbage per frame.)
  _editStampAt(x, z, R, burn, gather, heal) {
    const ed = this.cloudEdit, d = this.editUBO.data, T = EDIT_N * EDIT_TEXEL;
    if (ed.n >= EDIT_STAMPS || burn + gather + heal <= 0) return;
    const k = 4 + ed.n * 8;
    d[k] = mod(x + ed.ox, T); d[k + 1] = mod(z + ed.oz, T); d[k + 2] = R; d[k + 3] = 0;
    d[k + 4] = burn; d[k + 5] = gather; d[k + 6] = heal; d[k + 7] = 0;
    ed.sb += burn; ed.sg += gather; ed.n++;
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

  // What the powers have done to the clouds over them, summed a frame at a time: the storms the storm power has
  // made (kept in world metres, so the window may move under them), how far each whirl has turned the clouds, each
  // driven wind pushed them, and each bubble of bent time held them back (each kept with its slot: a power let go
  // keeps the slot it had, or takes the first one, as the held one did).
  // (Once a step of the simulation, drawn or not; with the clouds' drift along the prevailing wind, faster aloft.)
  // The storms, for whatever draws the sky: fx.storms holds every storm there is, as the game hands them over
  // (world.sky.storms, see game/powers.js Powers.storms and notes/storm.md "Interface for the clouds") but with x, z
  // in world metres: STORMS slots of STORM_FLOATS numbers (x, z, radius, strength, grown, age, life left 0..1, life
  // left s, held, whole map, rain, kind).
  // The cloud shaders there are now draw one tower (fx.storm: x, z in world metres, the radius of its cloud,
  // how far it has grown 0..1; frame uniforms 400..403): the storm that counts most for the eye (the whole map's;
  // else the one being held; else the strongest and nearest), or the sky's one rain call (world.sky.rainCall) when
  // another power makes it. The tower is wider than the storm's ring (1000 m + 1.6 x), and lower and thinner over a
  // small storm; it grows as before (an eighth a second), follows its storm as that weakens, and when another storm
  // takes its place far off it sinks first and rises again there. The other storms show as gathered cloud (the
  // marks, _cloudEdits).
  _skyPowers(world) {
    const fx = this.skyFx, b = world.brushes, sk = world.sky || {}, st = fx.storm, dt = world.dt || 1 / 30;
    const wpos = this.worldPos, wx = wpos ? wpos[0] : this.frameUBO.data[380], wz = wpos ? wpos[1] : this.frameUBO.data[381];
    const wb = world.windBase || world.wind, wbl = Math.hypot(wb[0], wb[1]) || 1, sp = Math.hypot(world.wind[0], world.wind[1]) * 1.6 + 1.5;
    const dr = this.cloudDrift;
    // (kept whole, in doubles: each noise that reads it gets it reduced by its own tile, see _skyUniforms; wrapped at
    // one tile of the weather map, the fine noise and the high layers, which tile otherwise, jumped)
    dr[0] += wb[0] / wbl * sp * dt; dr[1] += wb[1] / wbl * sp * dt;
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
    const rc = sk.rainCall || 0;
    if (rc > 0 && 2 * rc > score) { tx = (sk.rainX || 0) + wx; tz = (sk.rainZ || 0) + wz; tr = 2600; ts = rc; }
    // (far: the storm to show is not where the tower stands, or of quite another width)
    const far = ts > 0 && st[3] >= 0.01 && ((!wholeT && Math.sqrt((tx - st[0]) ** 2 + (tz - st[1]) ** 2) > 0.3 * Math.min(st[2], tr)) || tr > 3 * st[2] || st[2] > 3 * tr);
    if (wholeT && !far && st[3] >= 0.01) { st[0] = tx; st[1] = tz; }      // (the whole map's tower stays round the eye)
    if (ts > 0 && st[3] < 0.01) { st[0] = tx; st[1] = tz; st[2] = tr; }
    else if (ts > 0 && !far) { const k = Math.min(1, dt * 0.4); st[0] += (tx - st[0]) * k; st[1] += (tz - st[1]) * k; st[2] += (tr - st[2]) * k; }
    const want = far ? 0 : ts;
    st[3] = st[3] < want ? Math.min(want, st[3] + dt * 0.12) : Math.max(want, st[3] - dt * (far ? 0.5 : 1 / 40));
    const wl = world.whirls;
    for (let i = 0; i < 4; i++) { const v = wl ? wl[i * 4 + 3] : 0; fx.whirl[i] = v > 0 ? (fx.whirl[i] + dt * 0.22 * Math.min(v / 25, 1.6)) % (Math.PI * 128) : 0; }
    let ns = 0, m = 0;
    for (let i = 0; i < 8; i++) {
      const k = i * 12, kind = b[k + 3], s = b[k + 6];
      if (s <= 0) continue;
      // (a storm's own gusts do not push the clouds: they blow for minutes under a tower that stays with its storm)
      if (kind === 1 && b[k + 7] < 0.5 && ns < 4) { fx.push[ns] = b[k + 7] === STORM_GUST ? 0 : Math.min(fx.push[ns] + s * 0.7 * dt, 2500); ns++; }
      else if (kind === 2 && (b[k + 4] !== 0 || b[k + 5] !== 0) && ns < 4) { fx.push[ns] = 0; ns++; }
      else if (kind === 16 && m < 4 && b[k + 4] === 0 && b[k + 5] === 0) {     // (the same bubbles as the times above: a half-plane has no slot: review core-07)
        const md = Math.round(b[k + 7]), rate = md === 0 ? s : md === 1 ? -s : md === 2 ? 1 + 1.5 * s : 0.98;
        fx.lag[m] = Math.max(-3000, Math.min(3000, fx.lag[m] + sp * rate * dt)); m++;
      }
    }
    for (let i = ns; i < 4; i++) fx.push[i] = 0;
    for (let i = m; i < 4; i++) fx.lag[i] = 0;
  }

  // Runs the simulation alone, without drawing (tests, and settling a map while loading).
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

  destroy() {
    this.cuts?.destroy(); this.swordfx?.destroy?.(); this.cuts = this.swordfx = null;
    this.sim?.destroy(); this.timer?.destroy(); this.unit?.destroy(); this.plants?.destroy(); this.flowers?.destroy(); this.folk?.destroy();
    this.farLight?.destroy();
    // (the clouds' histories are an array, their noise an object: not caught by the sweep below)
    for (const t of this.cloudHist || []) t.destroy();
    for (const t of Object.values(this.cloudNoise || {})) t?.destroy?.();
    for (const k of Object.keys(this)) { const v = this[k]; if (v && typeof v.destroy === 'function' && (v instanceof GPUTexture || v instanceof GPUBuffer)) v.destroy(); }
    // (and lets go of the old place's CPU side: the map's arrays, the simulation's kept pieces, the plants', flowers'
    // and folk's blocks, so they can be freed while the next place is built)
    this.map = null; this.sim = null; this.plants = null; this.flowers = null; this.folk = null;
  }
}
