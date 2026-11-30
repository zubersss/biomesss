// The simulation on the GPU: fields kept as pairs of textures (old and new), the compute stages that step them,
// and the schedule that says which stage runs on which frame.
//
// A stage reads the current copy of its inputs and writes the other copy of its outputs; that field's "current"
// then flips. Stages may run every frame or every 2nd or 4th frame (slow fields take turns so every frame carries
// about the same load), so which copy is current is a fixed function of the step number, and the bind groups for
// every step of the cycle are made while loading.
import { texture2D, USE, uniformBuffer, L, layout, bindGroup, computePipeline, halfArray } from './util.js';
import { SIM_FLOATS, PROBES, PROBE_FLOATS, WATER_FLUX, WATER_DEPTH, GRANULAR, GROUND, WIND, GRAVITY, PROBE } from './wgsl/sim.js';

const F32 = 'rgba32float', F16 = 'rgba16float';
const UNF = 'unfilterable-float';
export const MAX_BRUSHES = 8;
const CYCLE = 8;               // steps after which the pattern of current copies repeats (periods 1, 2, 4)

class Field {
  constructor(device, name, n, format, period = 1, phase = 0) {
    this.name = name; this.n = n; this.format = format; this.period = period; this.phase = phase;
    this.tex = [texture2D(device, name + ' a', n, n, format, USE.sim), texture2D(device, name + ' b', n, n, format, USE.sim)];
  }
  // Index of the current copy at the start of step s.
  curAt(s) { return s <= this.phase ? 0 : Math.ceil((s - this.phase) / this.period) & 1; }
  old(s) { return this.tex[this.curAt(s)]; }
  fresh(s) { return this.tex[1 - this.curAt(s)]; }
}

export class Sim {
  constructor(gpu) {
    this.gpu = gpu; this.device = gpu.device; this.steps = 0;
    this.fields = {}; this.stages = [];
    this.off = new Set();          // stages switched off (for measuring what each one costs)
  }

  field(name, n, format, period = 1, phase = 0) { return (this.fields[name] = new Field(this.device, name, n, format, period, phase)); }

  // inputs: list of { f: Field | texture, fresh?: bool, type? } ; outputs: list of Field
  async stage(name, code, inputs, outputs, { period = 1, phase = 0, samplers = 0, buffer = null, dispatch = 0 } = {}) {
    const entries = []; let b = 0;
    for (const o of outputs) if (o.period !== period || o.phase !== phase) throw new Error(`stage "${name}" and field "${o.name}" disagree on when they run`);
    for (const i of inputs) entries.push(L.tex(b++, 'c', i.type || (i.f.format === F16 ? 'float' : UNF)));
    for (let k = 0; k < samplers; k++) entries.push(L.samp(b++, 'c'));
    for (const o of outputs) entries.push(L.store(b++, o.format));
    if (buffer) entries.push(L.buf(b++, 'c'));
    const lay = layout(this.device, name, entries);
    const pipeline = await computePipeline(this.device, name, [this.lU, lay], code.replaceAll('STAGE_PERIOD', period.toFixed(1)));
    const groups = [];
    for (let s = 0; s < CYCLE; s++) {
      const res = [];
      for (const i of inputs) res.push(i.f instanceof Field ? (i.fresh ? i.f.fresh(s) : i.f.old(s)).view : i.f.view);
      for (let k = 0; k < samplers; k++) res.push(this.sLin);
      for (const o of outputs) res.push(o.fresh(s).view);
      if (buffer) res.push(buffer);
      groups.push(bindGroup(this.device, name + ' ' + s, lay, res));
    }
    const st = { name, pipeline, groups, outputs, period, phase, count: dispatch || (outputs.length ? Math.ceil(outputs[0].n / 8) : 1) };
    this.stages.push(st);
    return st;
  }

  async load(map, progress = () => {}) {
    const { device } = this; const n = map.n; this.n = n; this.map = map;
    this.sLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.tGround = texture2D(device, 'ground', n, n, 'r32float', USE.sampled | GPUTextureUsage.COPY_SRC);
    device.queue.writeTexture({ texture: this.tGround }, map.ground, { bytesPerRow: n * 4 }, [n, n]);
    const Lf = this.field('L', n, F32), W = this.field('W', n, F32), F = this.field('F', n, F32);
    const S = this.field('S', n, F16), X = this.field('X', n, F16), A = this.field('A', n, F16), M = this.field('M', n, F16);
    const nw = Math.max(64, n >> 2);                 // wind and gravity: 4 cells of the map to one of theirs
    const Wind = this.field('wind', nw, F16), Grav = this.field('grav', nw, F16);

    this.ubo = uniformBuffer(device, 'sim', SIM_FLOATS);
    this.lU = layout(device, 'sim uniforms', [L.ubo(0, 'c')]);
    this.bgU = bindGroup(device, 'sim uniforms', this.lU, [this.ubo]);
    const G = { f: this.tGround, type: UNF };

    // The order matters only for reading: every stage reads the old copies (except where marked fresh).
    progress(0.1, 'Preparing gravity and wind');
    await this.stage('gravity', GRAVITY, [{ f: Grav, type: UNF }], [Grav]);
    await this.stage('wind', WIND, [{ f: Wind }, G, { f: Lf }, { f: S }, { f: X }], [Wind], { samplers: 1 });
    progress(0.3, 'Preparing the water');
    await this.stage('water flux', WATER_FLUX, [G, { f: Lf }, { f: W }, { f: F }, { f: Grav }, { f: Wind }], [F], { samplers: 1 });
    await this.stage('water depth', WATER_DEPTH, [G, { f: Lf }, { f: W }, { f: F, fresh: true }, { f: S }, { f: M }, { f: Grav }], [W], { samplers: 1 });
    progress(0.6, 'Preparing sand and snow');
    await this.stage('sand and snow', GRANULAR, [G, { f: Lf }, { f: W }, { f: S }, { f: X }, { f: A }, { f: M }, { f: Wind }, { f: Grav }], [Lf, A, M], { samplers: 1 });
    progress(0.8, 'Preparing fire and weather');
    await this.stage('ground state', GROUND, [G, { f: Lf }, { f: W }, { f: S }, { f: X }, { f: A }, { f: Wind }], [S, X], { samplers: 1 });

    // what the game reads back: the fields at the player and at the aim point, as they are after this step
    const fresh = f => ({ f, fresh: true });
    this.probeBuf = device.createBuffer({ label: 'probe', size: PROBES * PROBE_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    this.probeRead = [0, 1, 2].map(i => ({ buf: device.createBuffer({ label: 'probe read ' + i, size: PROBES * PROBE_FLOATS * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false }));
    this.probe = new Float32Array(PROBES * PROBE_FLOATS);      // latest values (a few frames old)
    this.probeAge = 0; this.probePoints = new Float32Array(PROBES * 2);
    await this.stage('probe', PROBE, [G, fresh(Lf), fresh(W), fresh(S), fresh(M), fresh(Wind), fresh(Grav)], [], { samplers: 1, buffer: this.probeBuf });
    this.reset();
  }

  // Puts every field back to how the map was built.
  reset() {
    const { device, map } = this; const n = this.n;
    // The air cools with height so that it freezes exactly at the map's snow line.
    this.lapse = map.meta.airTemp / map.meta.snowLine;
    const Ld = new Float32Array(n * n * 4), Wd = new Float32Array(n * n * 4), Sd = new Float32Array(n * n * 4), Xd = new Float32Array(n * n * 4);
    for (let k = 0; k < n * n; k++) {
      Ld[k * 4] = map.layers[k * 4]; Ld[k * 4 + 1] = map.layers[k * 4 + 1]; Ld[k * 4 + 2] = map.layers[k * 4 + 2];
      Wd[k * 4] = map.layers[k * 4 + 3];
      Sd[k * 4] = map.soil[k * 4 + 2]; Sd[k * 4 + 1] = map.meta.airTemp - Math.max(0, map.ground[k]) * this.lapse; Sd[k * 4 + 2] = map.soil[k * 4];
      Xd[k * 4 + 1] = map.soil[k * 4 + 3];
    }
    const nw = this.fields.wind.n, wind = new Float32Array(nw * nw * 4), grav = new Float32Array(nw * nw * 4);
    for (let k = 0; k < nw * nw; k++) { wind[k * 4] = map.meta.wind[0]; wind[k * 4 + 1] = map.meta.wind[1]; grav[k * 4] = 1; }
    const init = { L: Ld, W: Wd, S: halfArray(Sd), X: halfArray(Xd), wind: halfArray(wind), grav: halfArray(grav) };
    for (const f of Object.values(this.fields)) {
      const bytes = f.format === F32 ? 16 : 8;
      const data = init[f.name] || (f.format === F32 ? new Float32Array(f.n * f.n * 4) : new Uint16Array(f.n * f.n * 4));
      for (const t of f.tex) device.queue.writeTexture({ texture: t }, data, { bytesPerRow: f.n * bytes }, [f.n, f.n]);
    }
    this.steps = 0;
  }

  // The current copy of a field once `steps` steps have been taken.
  view(name) { const f = this.fields[name]; return f.tex[f.curAt(this.steps)].view; }
  // Index into per-cycle resources (for drawing bind groups) for the present state.
  get phase() { return this.steps % CYCLE; }
  static get CYCLE() { return CYCLE; }
  viewAt(name, s) { const f = this.fields[name]; return f.tex[f.curAt(s)].view; }

  // world: { time, dt, brushes: Float32Array(8*12), wind:[x,z], gust, rain, sunDir, sea:{tide, swell, period, dir} }
  writeUniforms(world) {
    const u = this.ubo.data, m = this.map.meta;
    u[0] = world.dt; u[1] = world.time; u[2] = this.map.cell; u[3] = this.n;
    u[4] = m.seaLevel; u[5] = m.airTemp; u[6] = this.lapse; u[7] = this.steps;
    u[8] = world.wind[0]; u[9] = world.wind[1]; u[10] = world.gust || 0; u[11] = world.rain || 0;
    u[12] = world.sunDir[0]; u[13] = world.sunDir[1]; u[14] = world.sunDir[2]; u[15] = 1;
    u[16] = world.sea.tide; u[17] = world.sea.swell; u[18] = world.sea.period; u[19] = world.sea.dir;
    u.set(world.brushes, 24);
    const src = this.map.sources;
    for (let i = 0; i < 4; i++) {
      const o = 24 + MAX_BRUSHES * 12 + i * 4, s = src[i];
      if (s) { u[o] = s.x; u[o + 1] = s.z; u[o + 2] = s.rate; u[o + 3] = s.radius; } else { u[o + 3] = 0; }
    }
    const po = 24 + MAX_BRUSHES * 12 + 16;
    for (let i = 0; i < PROBES; i++) { u[po + i * 4] = this.probePoints[i * 2]; u[po + i * 4 + 1] = this.probePoints[i * 2 + 1]; }
    this.device.queue.writeBuffer(this.ubo, 0, u);
  }

  // Adds one step of the simulation to the frame's commands.
  step(enc, world) {
    this.writeUniforms(world);
    const s = this.steps, c = s % CYCLE;
    // A stage that is switched off still has to hand its fields on unchanged, or they would flicker between copies.
    for (const st of this.stages) {
      if (this.off.has(st.name) && s % st.period === st.phase) {
        for (const o of st.outputs) enc.copyTextureToTexture({ texture: o.old(s) }, { texture: o.fresh(s) }, [o.n, o.n]);
      }
    }
    const pass = enc.beginComputePass();
    pass.setBindGroup(0, this.bgU);
    let n = 0;
    for (const st of this.stages) {
      if (s % st.period !== st.phase || this.off.has(st.name)) continue;
      pass.setPipeline(st.pipeline); pass.setBindGroup(1, st.groups[c]);
      if (st.outputs.length) pass.dispatchWorkgroups(st.count, st.count); else pass.dispatchWorkgroups(1);
      n++;
    }
    pass.end();
    this.steps++;
    // hand the probe results to a free read-back buffer
    this._pending = null;
    for (const r of this.probeRead) if (!r.busy) { enc.copyBufferToBuffer(this.probeBuf, 0, r.buf, 0, r.buf.size); this._pending = r; break; }
    return n;
  }

  // Call after the frame's commands were submitted: starts reading the probe values back (they arrive a frame or two later).
  afterSubmit() {
    const r = this._pending; if (!r) return;
    this._pending = null; r.busy = true;
    r.buf.mapAsync(GPUMapMode.READ).then(() => {
      this.probe.set(new Float32Array(r.buf.getMappedRange()));
      r.buf.unmap(); r.busy = false; this.probeAge = 0; this.probeReady = true;
    }, () => { r.busy = false; });
  }

  // Reads a whole field back to the CPU (for tests and for Reset checks; never during play).
  async read(name) {
    const f = this.fields[name]; const n = f.n; const bytes = f.format === F32 ? 16 : 8;
    const buf = this.device.createBuffer({ size: n * n * bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = this.device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: f.tex[f.curAt(this.steps)] }, { buffer: buf, bytesPerRow: n * bytes }, [n, n]);
    this.device.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const out = f.format === F32 ? new Float32Array(buf.getMappedRange().slice(0)) : new Uint16Array(buf.getMappedRange().slice(0));
    buf.unmap(); buf.destroy();
    return out;
  }
}
