// The engine: owns every GPU resource, steps the simulation and draws the picture.
// Everything is created in load(); a frame creates no resources and compiles nothing.
import { texture2D, USE, uniformBuffer, L, layout, bindGroup, renderPipeline } from './util.js';
import { readbackPresent } from './device.js';
import { TerrainLOD, GRID } from './terrainlod.js';
import { Sim } from './sim.js';
import { FRAME_FLOATS } from './wgsl/common.js';
import { TERRAIN, SKY_PASS } from './wgsl/terrain.js';
import { POST } from './wgsl/post.js';
import { buildFigure, FIGURE } from './figure.js';

// Steps of picture size, as a fraction of the canvas along each side.
export const RES_STEPS = [1.0, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5];

export class Engine {
  constructor(gpu) {
    this.gpu = gpu; this.device = gpu.device;
    this.resLevel = 2;
    this.counts = { passes: 0, draws: 0, tris: 0, instances: 0 };
    this.frameNo = 0;
    this.time = 0;
    this.onGpuDone = null;            // (frameNo, msSinceSubmit) => void
    this.parts = { sim: true, terrain: true, figure: true, sky: true };
    this._afterSubmit = null;
  }

  async load(map, progress = () => {}) {
    const { device, gpu } = this;
    this.map = map;
    progress(0.05, 'Sending the land to the graphics chip');

    // ---- canvas and picture targets
    const cv = gpu.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 4);
    this.cw = Math.max(16, Math.round(cv.clientWidth * dpr)); this.ch = Math.max(16, Math.round(cv.clientHeight * dpr));
    if (!gpu.readback) { cv.width = this.cw; cv.height = this.ch; }
    this.hdrFormat = gpu.features.has('rg11b10ufloat-renderable') ? 'rg11b10ufloat' : 'rgba16float';
    this.color = texture2D(device, 'picture', this.cw, this.ch, this.hdrFormat, USE.target);
    this.depth = texture2D(device, 'depth', this.cw, this.ch, 'depth32float', GPUTextureUsage.RENDER_ATTACHMENT);
    if (gpu.readback) this.presentTex = texture2D(device, 'present', this.cw, this.ch, 'rgba8unorm', USE.targetRead);

    // ---- the simulation and its fields
    this.sim = new Sim(gpu);
    await this.sim.load(map, (f, text) => progress(0.05 + f * 0.3, text));
    progress(0.3, 'Preparing the picture');

    // ---- shared uniforms and samplers
    this.frameUBO = uniformBuffer(device, 'frame', FRAME_FLOATS);
    this.sLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
    this.lFrame = layout(device, 'frame', [L.ubo(0, 'vf')]);
    this.bgFrame = bindGroup(device, 'frame', this.lFrame, [this.frameUBO]);

    // ---- terrain
    this.lod = new TerrainLOD(map);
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
    this.lTerrain = layout(device, 'terrain fields', [
      L.tex(0, 'vf', 'unfilterable-float'), L.tex(1, 'vf', 'unfilterable-float'), L.tex(2, 'vf', 'unfilterable-float'),
      L.tex(3, 'f'), L.tex(4, 'f'), L.samp(5, 'f')]);
    // one per step of the simulation's cycle: the fields swap copies as they are stepped
    this.bgTerrain = [];
    for (let c = 0; c < Sim.CYCLE; c++) this.bgTerrain.push(bindGroup(device, 'terrain fields ' + c, this.lTerrain,
      [this.sim.tGround.view, this.sim.viewAt('L', c), this.sim.viewAt('W', c), this.sim.viewAt('S', c), this.sim.viewAt('X', c), this.sLin]));
    const depthState = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' };
    this.pTerrain = await renderPipeline(device, 'terrain', [this.lFrame, this.lTerrain], TERRAIN, {
      buffers: [
        { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] },
        { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x4' }] }],
      targets: [{ format: this.hdrFormat }], depth: depthState, cullMode: 'none' });
    progress(0.6, 'Preparing the sky');
    this.pSky = await renderPipeline(device, 'sky', [this.lFrame], SKY_PASS, {
      targets: [{ format: this.hdrFormat }], depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'equal' } });

    // ---- the player's figure
    const fig = buildFigure();
    this.figVB = device.createBuffer({ label: 'figure', size: fig.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.figVB, 0, fig.vertices);
    this.figIB = device.createBuffer({ label: 'figure index', size: Math.ceil(fig.indices.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.figIB, 0, fig.indices);
    this.figCount = fig.indices.length;
    this.figUBO = uniformBuffer(device, 'figure', 8);
    this.lFig = layout(device, 'figure', [L.ubo(0, 'vf')]);
    this.bgFig = bindGroup(device, 'figure', this.lFig, [this.figUBO]);
    this.pFig = await renderPipeline(device, 'figure', [this.lFrame, this.lFig], FIGURE, {
      buffers: [{ arrayStride: 28, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] }],
      targets: [{ format: this.hdrFormat }], depth: depthState, cullMode: 'back' });

    // ---- final pass
    this.postUBO = uniformBuffer(device, 'post', 4);
    this.lPost = layout(device, 'post', [L.ubo(0, 'f'), L.tex(1, 'f'), L.samp(2, 'f')]);
    this.bgPost = bindGroup(device, 'post', this.lPost, [this.postUBO, this.color.view, this.sLin]);
    this.pPost = await renderPipeline(device, 'post', [this.lPost], POST, { targets: [{ format: gpu.format }] });

    // pass descriptors, reused every frame
    this._mainPass = { colorAttachments: [{ view: this.color.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: { view: this.depth.view, depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 } };
    this._finalPass = { colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
    progress(1, 'Ready');
  }

  setResolution(level) { this.resLevel = Math.max(0, Math.min(RES_STEPS.length - 1, level)); }
  get renderW() { return Math.max(8, Math.round(this.cw * RES_STEPS[this.resLevel] / 2) * 2); }
  get renderH() { return Math.max(8, Math.round(this.ch * RES_STEPS[this.resLevel] / 2) * 2); }
  megapixels() { return this.renderW * this.renderH / 1e6; }

  // scene: { camera, player, dt, sky: { sunDir, sunColor, skyTop, skyHorizon, fog } }
  frame(scene) {
    const { device, gpu } = this;
    if (gpu.lost) return;
    const cam = scene.camera, w = this.renderW, h = this.renderH;
    this.frameNo++; this.time += scene.dt;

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
    u[64] = this.lod.range0; u[65] = 0.7;
    u[68] = scene.player.x; u[69] = scene.player.y; u[70] = scene.player.z; u[71] = scene.player.yaw;
    u[72] = this.frameNo; u[73] = scene.dt; u[74] = 1;
    device.queue.writeBuffer(this.frameUBO, 0, u);

    const p = this.postUBO.data;
    p[0] = w / this.cw; p[1] = h / this.ch; p[2] = (w - 0.5) / this.cw; p[3] = (h - 0.5) / this.ch;
    device.queue.writeBuffer(this.postUBO, 0, p);

    const pl = scene.player, fu = this.figUBO.data;
    fu[0] = pl.x; fu[1] = pl.y; fu[2] = pl.z; fu[3] = pl.yaw; fu[4] = pl.stride; fu[5] = pl.speed; fu[6] = pl.onGround ? 0 : 1;
    device.queue.writeBuffer(this.figUBO, 0, fu);

    const nInst = this.parts.terrain ? this.lod.select(cam.viewProj, cam.x, cam.z) : 0;
    if (nInst) device.queue.writeBuffer(this.instVB, 0, this.lod.inst, 0, nInst * 4);

    const c = this.counts; c.passes = 0; c.draws = 0; c.tris = 0; c.instances = nInst; c.stages = 0;
    const enc = device.createCommandEncoder();

    // ---- the world moves on by one step
    if (this.parts.sim) { c.stages = this.sim.step(enc, scene.world); c.passes++; }

    // ---- the picture
    const mp = enc.beginRenderPass(this._mainPass); c.passes++;
    mp.setViewport(0, 0, w, h, 0, 1); mp.setScissorRect(0, 0, w, h);
    mp.setBindGroup(0, this.bgFrame);
    if (nInst) {
      mp.setPipeline(this.pTerrain); mp.setBindGroup(1, this.bgTerrain[this.sim.phase]);
      mp.setVertexBuffer(0, this.gridVB); mp.setVertexBuffer(1, this.instVB); mp.setIndexBuffer(this.gridIB, 'uint16');
      mp.drawIndexed(this.gridIndexCount, nInst); c.draws++; c.tris += this.lod.tris;
    }
    if (this.parts.figure) {
      mp.setPipeline(this.pFig); mp.setBindGroup(1, this.bgFig); mp.setVertexBuffer(0, this.figVB); mp.setIndexBuffer(this.figIB, 'uint16');
      mp.drawIndexed(this.figCount); c.draws++; c.tris += this.figCount / 3;
    }
    if (this.parts.sky) { mp.setPipeline(this.pSky); mp.draw(3); c.draws++; c.tris++; }
    mp.end();

    // ---- to the screen
    let after = null;
    this._finalPass.colorAttachments[0].view = gpu.readback ? this.presentTex.view : gpu.context.getCurrentTexture().createView();
    const fp = enc.beginRenderPass(this._finalPass); c.passes++;
    fp.setPipeline(this.pPost); fp.setBindGroup(0, this.bgPost); fp.draw(3); c.draws++; c.tris++;
    fp.end();
    if (gpu.readback) after = readbackPresent(gpu, enc, this.presentTex, this.cw, this.ch);

    device.queue.submit([enc.finish()]);
    if (this.parts.sim) this.sim.afterSubmit();
    if (after) after();
    if (this.onGpuDone) {
      const t0 = performance.now(), no = this.frameNo;
      device.queue.onSubmittedWorkDone().then(() => this.onGpuDone(no, performance.now() - t0), () => {});
    }
  }

  // Runs the simulation alone, without drawing (tests, and settling a map while loading).
  async simulate(steps, world) {
    for (let i = 0; i < steps; i++) {
      const enc = this.device.createCommandEncoder();
      world.time += world.dt;
      this.sim.step(enc, world);
      this.device.queue.submit([enc.finish()]);
      this.sim.afterSubmit();
      if ((i & 7) === 7) await this.device.queue.onSubmittedWorkDone();
    }
    await this.device.queue.onSubmittedWorkDone();
  }

  destroy() {
    this.gpu.closing = true;
    for (const k of Object.keys(this)) { const v = this[k]; if (v && typeof v.destroy === 'function' && (v instanceof GPUTexture || v instanceof GPUBuffer)) v.destroy(); }
  }
}
