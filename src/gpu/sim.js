// The simulation on the GPU: fields kept as pairs of textures (old and new), the compute stages that step them,
// and the schedule that says which stage runs on which frame.
//
// A stage reads the current copy of its inputs and writes the other copy of its outputs; that field's "current"
// then flips. Stages may run every frame or every 2nd or 4th frame (slow fields take turns so every frame carries
// about the same load), so which copy is current is a fixed function of the step number, and the bind groups for
// every step of the cycle are made while loading.
import { texture2D, USE, uniformBuffer, L, layout, bindGroup, computePipeline, toHalf } from './util.js';
import { shiftArray, TILE_CELLS } from '../world/stream.js';
import { CLOUD_SEEDS, CLOUD_BODY, CLOUD_COLS, CLOUD_BLOCKS, VOL_N, VOL_L, SEEDMAP_N, CP_FLOATS, COL_N } from './wgsl/cloudbody.js';
import { CLOUD_FAR_MAP, FAR_MAP_N } from './wgsl/cloudfar.js';
import { SEED_COUNT, SEED_FLOATS, FREE_MAX } from './cloudseeds.js';
import { SIM_FLOATS, SIM_HEAD, SIM_EXTRA, SIM_WHIRLS, SIM_STREAMS, SIM_FLORA, SIM_FOGS, SIM_MORE, SIM_PORTAL, SIM_DRIFT, SIM_WORLD, SIM_REST, SIM_STORMS, SIM_FALLS, SIM_FAR, SIM_SPLASH, STORM_SLOTS, STORM_FLOATS, FLOWERS, FLOWERS_NEAR, GIANTS_NEAR, GRASS_NEAR, GRASS_RING, GRASS_FAR, FLORA_GRID, FLORA_CELL, GIANT_GRID, GRASS_GRID, PROBES, PROBE_FLOATS, WATER_FLUX, WATER_DEPTH, GRANULAR, GROUND, WIND, GRAVITY, PROBE, PARTICLES, CLOUDS, SKY2D, FINE, FINE_N, FINE_CELL, COVER, CENSUS_SLOTS, LIGHT, CHANGES, FOLK_POINTS, FOLK_OUT, FOLK_PROBE, FOLK_FUEL } from './wgsl/sim.js';
import { PORTAL_DISK } from '../game/powers.js';
import { unrollAll } from './unroll.js';
import { IMPACTS, EDIT_BED } from './wgsl/sim.js';
import { squallWeight } from '../core/valley.js';
import { localForces, columns, particlePath, dense, casterSafe } from '../core/mobile.js';
import { CARD_COMMAND } from './wgsl/grain-draw.js';
import { particlePipelines, particleDriverError, grainPipeline } from './particle-pipeline.js';
import { carryFusion, legacyCarry } from './wgsl/carry.js';
import { columnCover, columnBytes } from '../core/columns.js';
import { SIM_LIVE, SIM_CARRY, SIM_SWEEP, SIM_POWDER, PARTICLE_CARRY, POWDER, directBankShader } from './wgsl/sim.js';
import { BASE_POOL, POWDER_COUNT, BANK_SIZE, BANKS, RESIDENT, DRIFT_TIME, BANK_DRAW_CAP, BANK_DRAW_STRIDE, powderIndirectBuffer, resetPowderIndirect, PowderClock, clearCounts } from './powder-clock.js';
import { swarm } from '../core/mobile.js';
import { whirlMotion } from '../core/whirl-motion.js';
import { grainMotion, grainWork, grainFlow, wildPhysics, sandboxV2 } from '../core/mobile.js';
import { powerReach } from '../core/power-reach.js';
import { ParticleBudget } from '../core/scatter.js';

const F16 = 'rgba16float', R32 = 'r32float';
const BYTES = { rgba16float: 8, r32float: 4, rgba32float: 16, rgba8unorm: 4 };
// The fields that hold what the player changed in the land (all else settles back by itself within moments), kept
// for the pieces of a world the window leaves, and the most pieces kept (each is about 1.1 MB).
const KEEP = ['L', 'D', 'H', 'V', 'S', 'X', 'G', 'E', 'B', 'Gr'];
const KEEP_MOST = 48;
const UNF = 'unfilterable-float';
export const MAX_BRUSHES = 8;
const CYCLE = 8;               // steps after which the pattern of current copies repeats (periods 1, 2, 4)
// Moves the particles with the window (those it leaves behind are let go).
const SHIFT_PARTICLES = /* wgsl */`
struct Particle { pos : vec3f, life : f32, vel : vec3f, kind : f32 }
struct U { d : vec4f }
@group(0) @binding(0) var<uniform> u : U;
@group(0) @binding(1) var<storage, read_write> parts : array<Particle>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id : vec3u) {
  let i = id.x; if (i >= arrayLength(&parts)) { return; }
  var p = parts[i];
  if (p.life <= 0.0) { return; }
  p.pos.x -= u.d.x; p.pos.z -= u.d.y;
  if (p.pos.x < 0.0 || p.pos.z < 0.0 || p.pos.x > u.d.z || p.pos.z > u.d.z) { p.life = 0.0; }
  parts[i] = p;
}
`;

// How often each stage runs, for each level of "how coarse may the simulation be". [every n frames, on which one].
// What each stage costs per run at full clock on the phone (S23 Ultra, build 222, prairie, ms): sand and snow 5.1,
// ground state 2.4, water depth 1.5, water flux 0.3, wind 0.2, light 0.2. The level-2 round then carries about
// 5.9 / 2.8 / 3.2 / 3.4 ms on its four frames: not the even load the levels were first laid out for (build 15).
//   level 0: every stage every frame.
//   level 1: sand and snow on one frame; water and ground state on the next.
//            This is where the game starts: half the cost, and nothing the eye can tell at 15 steps a second.
//   level 2: a round of four frames: sand and snow | water | ground state | water.
// Wind, gravity and light run every frame at every level: they cost next to nothing, the wind in bigger steps made
// fire run faster down wind (the fire test caught it), and light is the stage the governor reads the GPU's clock
// from (it does the same work whatever the world holds: engine.clockSlot).
// Tiles at rest (Sim.rest, see REST in wgsl/sim.js): the water stages skip a DRY tile (no water in it or beside it,
// and nothing that can bring any: about 97 % of the tiles of the home windows in dry weather) and the ground state
// leaves the marks it makes (G, E) alone while no power that makes them acts. Bit for bit the same physics;
// ?rest=0 works every tile in full. (On the phone the water depth cost 1.06 ms a run with it at build 426, about
// 1.5 without at build 222. The sand has no part in it since build 434: its shader is build 222's again, see NOTES.md.)
// The simulation never stops: a stage that runs every 2nd or 4th frame advances 2 or 4 steps each time.
// The air box (clouds) always advances four steps at once, but a quarter of the box per frame (SLABS).
// (the cloud body's column map: on the step the body's new copy is finished, after it; see CLOUD_COLS)
const ALWAYS = { 'clouds': [4, 1], 'rain and shadow': [4, 2], 'cover': [4, 3], 'flowers': [4, 3], 'cloud seeds': [4, 0], 'cloud body': [4, 1], 'cloud columns': [4, 1], 'cloud blocks': [4, 1], 'cloud far map': [4, 0] };      // ('cloud far map': the far sky's map of the seed map, on the step the seed map's new copy is finished, after it; see cloudfar.js)
export const SCHEDULES = [
  { ...ALWAYS },
  { ...ALWAYS, 'sand and snow': [2, 0], 'water flux': [2, 1], 'water depth': [2, 1], 'ground state': [2, 1] },
  { ...ALWAYS, 'sand and snow': [4, 0], 'water flux': [2, 1], 'water depth': [2, 1], 'ground state': [4, 2] },
];
const SLABS = { 'clouds': 4, 'cloud body': 4, 'cloud seeds': 4 };      // stages that do a part of their field each frame instead of all of it on their turn
const ALT_RUNS = 8;                  // runs of each form timed before a stage's form is chosen (see Sim._altRead)
const median = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

class Field {
  // n: cells per side; depth > 1 makes it a box (a 3D texture)
  constructor(device, name, n, format, depth = 1) {
    this.name = name; this.n = n; this.depth = depth; this.format = format;
    this.dims = [n, n, depth];
    this.sched = SCHEDULES.map(() => [1, 0]);       // per schedule: [period, phase] of the stage that writes it
    this.tex = [0, 1].map(i => {
      const t = device.createTexture({ label: name + ' ' + 'ab'[i], size: this.dims, dimension: depth > 1 ? '3d' : '2d', format, usage: USE.sim });
      t.view = t.createView();
      return t;
    });
  }
  // Index of the current copy at the start of step s, under schedule k.
  curAt(s, k) { const [period, phase] = this.sched[k]; return s <= phase ? 0 : Math.ceil((s - phase) / period) & 1; }
  old(s, k) { return this.tex[this.curAt(s, k)]; }
  target(s, k) { return this.tex[1 - this.curAt(s, k)]; }       // the copy a stage running at step s writes
  after(s, k) { return this.tex[this.curAt(s + 1, k)]; }        // the current copy once step s is done
}

// A word per tile (8 x 8 cells, a workgroup) that a stage leaves about what it wrote (see REST in wgsl/sim.js): two
// storage buffers, flipped like a field's two copies on the schedule of the stage that writes them, so that a stage
// can read the words of the tiles round it from its last run while it writes this run's.
class Words {
  constructor(device, name, tiles, owner) {
    this.name = name; this.owner = owner; this.bytes = tiles * tiles * 4;
    this.sched = SCHEDULES.map(() => [1, 0]);
    this.buf = [0, 1].map(i => device.createBuffer({ label: name + ' ' + 'ab'[i], size: this.bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }));
  }
  curAt(s, k) { return Field.prototype.curAt.call(this, s, k); }
  old(s, k) { return this.buf[this.curAt(s, k)]; }
  target(s, k) { return this.buf[1 - this.curAt(s, k)]; }
  after(s, k) { return this.buf[this.curAt(s + 1, k)]; }
}

export class Sim {
  constructor(gpu) {
    this.gpu = gpu; this.device = gpu.device; this.steps = 0;
    this.fields = {}; this.specs = []; this.sets = []; this.stages = [];
    this.kept = new Map();                           // world piece 'i,j' -> { data: { field: bytes }, at } (see keepReady)
    this.schedule = 0; this.wantSchedule = 0;
    this.off = new Set();          // stages switched off (for measuring what each one costs)
    // Tiles at rest (see REST in wgsl/sim.js): on unless the address asks ?rest=0. Changing it takes effect at the next step.
    this._rest = !(typeof location !== 'undefined' && /[?&]rest=0(&|$)/.test(location.search || ''));
    this.words = {};
    this.wakeRuns = { 'water flux': 2, 'water depth': 2 };   // runs left that must work every tile in full (see wake)
    this.marksQuiet = 0;           // ground-state runs in a row without a power that makes marks
    this._restSeen = -1;           // what step() last saw of the stages switched off, the window's moves and restores
    // (and what the census has seen since loading: see tileCensus)
    this._tiles = { waterDry: 0, waterTiles: 0, marksQuiet: 0, looks: 0, dryShare: 0, waterRuns: 0, waterFull: 0, groundRuns: 0, marksRested: 0 };
    this._drySum = 0;
    // Stages with a second form of their shader, the same work with its neighbour loop written out (gpu/unroll.js):
    // while the game loads, the two take turns and the GPU's own stopwatch times each; the faster is kept (_altRead).
    // ?unroll=0 keeps the loops, ?unroll=1 the written-out forms, without a trial.
    const um = typeof location !== 'undefined' ? /[?&]unroll=([01])(&|$)/.exec(location.search || '') : null;
    this.altForce = um ? (um[1] === '1' ? 'b' : 'a') : null;
    this.altCache = null;          // optional cached { stageName: 'a'|'b' } from prior load on this GPU
    this.alts = new Map();         // stage name -> { slot, bit, a: [ms], b: [ms], next, use, why }
    this._altFrame = -1;
  }

  get rest() { return this._rest; }
  set rest(on) { on = !!on; if (on !== this._rest) { this._rest = on; this.wake(); } }

  field(name, n, format, depth = 1) { return (this.fields[name] = new Field(this.device, name, n, format, depth)); }

  // Declares a stage. inputs: list of { f: Field | texture, fresh?: bool, type? } ; outputs: list of Field.
  // "fresh" inputs are read as they are after this step (for stages that look at the result of others).
  // words: list of { w: Words, out?: bool, fresh?: bool } (read-only unless out; out binds the copy this run writes).
  // (reps: repeating samplers, bound after the clamping ones)
  // (alt: a second form of the same shader, the faster of the two kept on this GPU: see alts)
  declare(name, code, inputs, outputs, { samplers = 0, reps = 0, buffers = [], words = [], alt = null } = {}) {
    this.specs.push({ name, code, inputs, outputs, samplers, reps, buffers, words, alt });
  }

  // Compiles the stages and makes the bind groups for the requested schedules (or all schedules).
  // When initialSchedule is provided, Wave 1 compiles only that active schedule (saving 10-12 heavy
  // compute shader compiles during loading), and buildExtraSchedules() compiles the rest in Wave 2.
  async _compileSchedules(schedIndices, progress, includeAlt = true, pause = null) {
    const pipes = this._pipes || (this._pipes = new Map());
    const seenKeys = this._seenKeys || (this._seenKeys = new Set());
    const jobs = [];
    let powderJob = this.powderReady || Promise.resolve();
    const run = fn => (pause ? fn : fn());
    for (const sp of this.specs) {
      if (!sp.layout) {
        const entries = []; let b = 0;
        for (const i of sp.inputs) entries.push(L.tex(b++, 'c', i.type || (i.f.format === F16 ? 'float' : UNF), i.dim || (i.f.depth > 1 ? '3d' : '2d')));
        for (let k = 0; k < sp.samplers + sp.reps; k++) entries.push(L.samp(b++, 'c'));
        for (const o of sp.outputs) entries.push(L.store(b++, o.format, o.depth > 1 ? '3d' : '2d'));
        for (const bf of sp.buffers) entries.push(L.buf(b++, 'c', !!(bf && bf.ro)));
        for (const w of sp.words) entries.push(L.buf(b++, 'c', !w.out));
        sp.layout = layout(this.device, sp.name, entries);
      }
      const cachedForm = !this.altForce && this.altCache ? this.altCache[sp.name] : null;
      for (const k of schedIndices) {
        const [period, phase] = SCHEDULES[k][sp.name] || [1, 0], key = sp.name + '|' + period + '|' + phase;
        const compile = (suffix, code) => computePipeline(this.device, sp.name + ' x' + period + suffix, [this.lU, sp.layout],
          code.replaceAll('STAGE_PERIOD', period.toFixed(1)).replaceAll('STAGE_PHASE', String(phase)));
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          if (sp.name === 'particles') {
            const pJob = (async () => {
              const carryPromise = PARTICLE_CARRY
                ? grainPipeline(carryFusion, active =>
                    compile(' carry', active || !carryFusion ? PARTICLE_CARRY : legacyCarry(PARTICLE_CARRY)))
                    .catch(error => { if (!particleDriverError(error)) throw error; console.warn('Carry unavailable on this adapter', error); return null; })
                : Promise.resolve(null);
              const trial = grainWork || grainFlow;
              const powderPromise = (PARTICLE_CARRY && POWDER)
                ? grainPipeline(trial, active =>
                    compile(' independent grains', trial && !active ? directBankShader(false) : POWDER))
                    .catch(error => { if (!particleDriverError(error)) throw error; console.warn('Fine grains unavailable on this adapter', error); return null; })
                : Promise.resolve(null);
              const [result, carry, grains] = await Promise.all([
                particlePipelines(particlePath, sp.code, compile),
                carryPromise,
                powderPromise,
              ]);
              pipes.set(key, result.pipeline);
              if (result.spawn) pipes.set(key + '|spawn', result.spawn);
              this.particleRoute = result.route;
              if (result.pipeline && carry) {
                pipes.set(key + '|carry', carry.pipeline);
                this.carryReady = true;
                if (grains) {
                  this.powderPipeline = grains.pipeline;
                  this.sharedWhirl = grainWork && grains.optimized;
                  this.grainFlow = grainFlow && grains.optimized;
                  this.powderFallbackCompile = trial && grains.optimized ? () => compile(' independent grains fallback', directBankShader(false)) : null;
                }
              }
            })();
            powderJob = pJob;
            jobs.push({ name: sp.name, promise: pause ? () => pJob : pJob });
          } else if (sp.alt && cachedForm === 'b') {
            jobs.push({
              name: sp.name,
              promise: run(() => computePipeline(this.device, sp.name + ' x' + period + ' written out', [this.lU, sp.layout],
                sp.alt.replaceAll('STAGE_PERIOD', period.toFixed(1)).replaceAll('STAGE_PHASE', String(phase)))
                .then(p => { pipes.set(key, p); pipes.set(key + '|b', p); })
                .catch(async e => {
                  console.warn('sim: the written-out form of ' + sp.name + ' was refused; the loop is kept', e);
                  sp.alt = null;
                  pipes.set(key, await compile('', sp.code));
                })),
            });
          } else {
            jobs.push({ name: sp.name, promise: run(() => compile('', sp.code).then(p => { pipes.set(key, p); })) });
          }
        }
        // (the second form: if this GPU refuses it, the stage keeps its one form; skipped when cached winner is known or deferred to Wave 2)
        if (includeAlt && sp.alt && cachedForm !== 'a' && cachedForm !== 'b' && !seenKeys.has(key + '|b')) {
          seenKeys.add(key + '|b');
          jobs.push({
            name: sp.name,
            promise: run(() => computePipeline(this.device, sp.name + ' x' + period + ' written out', [this.lU, sp.layout],
              sp.alt.replaceAll('STAGE_PERIOD', period.toFixed(1)).replaceAll('STAGE_PHASE', String(phase)))
              .then(p => { pipes.set(key + '|b', p); })
              .catch(e => { console.warn('sim: the written-out form of ' + sp.name + ' was refused; the loop is kept', e); sp.alt = null; })),
          });
        } else if (sp.alt && cachedForm === 'a') {
          sp.alt = null;
        }
      }
    }
    this.powderReady = powderJob;
    let done = 0;
    const total = Math.max(1, jobs.length);
    if (pause) {
      for (const j of jobs) {
        if (this._destroyed) return;
        await j.promise();
        if (progress) progress(++done / total, 'Preparing the world: ' + j.name);
        if (this._destroyed) return;
        await pause(45);
      }
    } else {
      await Promise.all(jobs.map(j => j.promise.then(() => { if (progress) progress(++done / total, 'Preparing the world: ' + j.name); })));
    }
    if (this._destroyed) return;
    for (const k of schedIndices) {
      const existing = this.sets[k];
      if (existing) {
        // Patch pipelineB onto already-built schedule once Wave-2 alt forms finish!
        for (let si = 0; si < this.specs.length; si++) {
          const sp = this.specs[si];
          const [period, phase] = SCHEDULES[k][sp.name] || [1, 0];
          const pkey = sp.name + '|' + period + '|' + phase;
          if (sp.alt && !existing[si].pipelineB) existing[si].pipelineB = pipes.get(pkey + '|b') || null;
        }
        continue;
      }
      const set = [];
      for (const sp of this.specs) {
        const [period, phase] = SCHEDULES[k][sp.name] || [1, 0];
        const groups = [];
        for (let s = 0; s < CYCLE; s++) {
          const res = [];
          for (const i of sp.inputs) res.push(i.f instanceof Field ? (i.fresh ? i.f.after(s, k) : i.f.old(s, k)).view : i.f.view);
          for (let j = 0; j < sp.samplers; j++) res.push(this.sLin);
          for (let j = 0; j < sp.reps; j++) res.push(this.sRepLin);
          for (const o of sp.outputs) res.push(o.target(s, k).view);
          for (const bf of sp.buffers) res.push(bf && bf.buf ? bf.buf : bf);
          for (const w of sp.words) res.push(w.out ? w.w.target(s, k) : w.fresh ? w.w.after(s, k) : w.w.old(s, k));
          groups.push(bindGroup(this.device, `${sp.name} ${k}.${s}`, sp.layout, res));
        }
        const o0 = sp.outputs[0], slabs = SLABS[sp.name] || 0;
        const pkey = sp.name + '|' + period + '|' + phase;
        set.push({ name: sp.name, pipeline: pipes.get(pkey), pipelineB: sp.alt ? pipes.get(pkey + '|b') : null, groups, outputs: sp.outputs, words: sp.words.filter(w => w.out).map(w => w.w), period, phase, slabs,
          spawn: pipes.get(pkey + '|spawn'),
          carry: pipes.get(pkey + '|carry'),
          dispatch: !o0 ? [1, 1, 1] : o0.depth > 1 ? [Math.ceil(o0.n / 4), Math.ceil(o0.n / 4 / (slabs || 1)), Math.ceil(o0.depth / 4)] : [Math.ceil(o0.n / 8), Math.ceil(o0.n / 8 / (slabs || 1)), 1] });
      }
      this.sets[k] = set;
      this.stageOf[k] = Object.fromEntries(set.map(st => [st.name, st]));
    }
  }

  _initAlts(builtSets) {
    let bit = 0;
    for (const sp of this.specs) {
      if (!sp.alt || !builtSets.every(set => set && set.find(st => st.name === sp.name).pipelineB)) continue;
      if (this.alts.has(sp.name)) { bit++; continue; }
      const cached = !this.altForce && this.altCache ? this.altCache[sp.name] : null;
      const use = this.altForce || cached || null;
      const why = this.altForce ? 'asked for' : cached ? 'cached' : '';
      this.alts.set(sp.name, { slot: this.stages.findIndex(st => st.name === sp.name), bit: 1 << bit++, a: [], b: [], next: 'a', use, why });
    }
  }

  async build(progress, opts = null) {
    for (let k = 0; k < SCHEDULES.length; k++) for (const sp of this.specs) for (const o of sp.outputs) o.sched[k] = SCHEDULES[k][sp.name] || [1, 0];
    for (let k = 0; k < SCHEDULES.length; k++) for (const w of Object.values(this.words)) w.sched[k] = SCHEDULES[k][w.owner] || [1, 0];
    this.sets = new Array(SCHEDULES.length).fill(null);
    this.stageOf = new Array(SCHEDULES.length).fill(null);
    const k0 = opts && Number.isInteger(opts.initialSchedule) && opts.initialSchedule >= 0 && opts.initialSchedule < SCHEDULES.length ? opts.initialSchedule : null;
    const deferAlt = !!(opts && opts.deferAlt && !this.altForce && !this.altCache);
    this._deferAlt = deferAlt;
    const initialList = k0 !== null ? [k0] : Array.from({ length: SCHEDULES.length }, (_, i) => i);
    this._pendingSchedules = k0 !== null ? Array.from({ length: SCHEDULES.length }, (_, i) => i).filter(i => i !== k0) : [];
    await this._compileSchedules(initialList, progress, !deferAlt);
    if (this._destroyed) return;
    const baseK = k0 !== null ? k0 : 0;
    this.schedule = this.wantSchedule = baseK;
    this.stages = this.sets[baseK];
    if (!deferAlt) this._initAlts(initialList.map(i => this.sets[i]));
    this.particleStageName = 'particles';
  }

  ensureSchedule(k) {
    if (this._destroyed || k < 0 || k >= SCHEDULES.length || this.sets[k]) return Promise.resolve();
    this._schedJobs = this._schedJobs || new Map();
    let p = this._schedJobs.get(k);
    if (p) return p;
    p = this._compileSchedules([k], null, !this._deferAlt).then(() => {
      if (!this._destroyed) this._initAlts(this.sets.filter(Boolean));
    }).catch(err => {
      this._schedJobs.delete(k);
      console.warn('schedule ' + k + ':', err?.message || err);
    });
    this._schedJobs.set(k, p);
    return p;
  }

  async buildExtraSchedules(pause = null) {
    if (this._destroyed) return;
    const deferAlt = this._deferAlt;
    const pending = this._pendingSchedules || [];
    this._pendingSchedules = [];
    this._deferAlt = false;
    if (!deferAlt && !pending.length) return;
    for (const k of pending) {
      if (this._destroyed) return;
      await this._compileSchedules([k], null, !deferAlt, pause);
      if (pause && !this._destroyed) await pause(60);
    }
    if (deferAlt && !this._destroyed) {
      const all = Array.from({ length: SCHEDULES.length }, (_, i) => i);
      for (const k of all) {
        if (this._destroyed) return;
        await this._compileSchedules([k], null, true, pause);
        if (pause && !this._destroyed) await pause(60);
      }
    }
    if (this._destroyed) return;
    this._initAlts(this.sets.filter(Boolean));
  }

  // Asks for a coarser or finer schedule; it takes over at the next step where all schedules agree on the copies.
  // (the stages that rest work every tile in full for two runs once it has: see step)
  setSchedule(k) {
    k = Math.max(0, Math.min(SCHEDULES.length - 1, k));
    this.wantSchedule = k;
    if (!this.sets[k]) this.ensureSchedule(k);
  }

  prepare(map) {
    const { device } = this; const n = map.n; this.n = n; this.map = map;
    this.sLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.sRepLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
    this.tGround = texture2D(device, 'ground', n, n, 'r32float', USE.still);
    const Lf = this.field('L', n, F16), D = this.field('D', n, R32), H = this.field('H', n, R32), V = this.field('V', n, F16), F = this.field('F', n, F16);
    const S = this.field('S', n, F16), X = this.field('X', n, F16), A = this.field('A', n, F16), M = this.field('M', n, F16);
    const nw = Math.max(64, n >> 2);                 // wind and gravity: 4 cells of the map to one of theirs
    const Wind = this.field('wind', nw, F16), Grav = this.field('grav', nw, F16);
    // the air above: a box twice the map's width, 24 layers; stepped every 4th frame, and the map of what it
    // does to the ground (rain, shadow) one frame later
    const nc = n >= 1024 ? 96 : 48;
    const C = this.field('C', nc, F16, 24), K = this.field('K', nc, F16);
    // the cloud body (wgsl/cloudbody.js): a volume that wraps in a frame drifting with the wind aloft, and the map of
    // what the weather's seeds want, in the same frame: neither is moved with the window (see shift)
    const CV = this.field('CV', VOL_N, 'rgba8unorm', VOL_L), CM = this.field('CM', SEEDMAP_N, F16);
    // (and where in each of its columns, and each block of columns, cloud can be: the march's steps from over the
    // clouds go only there; made from the body's copy as it is finished, so the two are current together)
    const CC = this.field('CC', VOL_N, 'rgba8unorm'), CK = this.field('CK', COL_N, 'rgba8unorm');
    CV.wraps = CM.wraps = CC.wraps = CK.wraps = true;
    // (the powers' marks on the clouds: the engine's map, made before the simulation; standing alone, an empty one)
    if (!this.cloudEditTex) { const t = this.cloudEditTex = device.createTexture({ label: 'cloud marks (none)', size: [1, 1], format: 'rg16float', usage: GPUTextureUsage.TEXTURE_BINDING }); t.view = t.createView(); this._ownEdit = t; }
    // (the 3D cumulus billow volume & 8-archetype Hero Cloud Atlas: passed in from engine.cloudNoise so CLOUD_BODY
    // stamps real A100-simulated 3D meteorological clouds and drives fluid curl physics)
    if (!this.cloudShapeTex) { const t = this.cloudShapeTex = device.createTexture({ label: 'cloud shape (none)', size: [1, 1, 1], dimension: '3d', format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING }); t.view = t.createView(); this._ownShape = t; }
    if (!this.cloudAtlasTex) { const t = this.cloudAtlasTex = device.createTexture({ label: 'cloud hero atlas (none)', size: [1, 1, 1], dimension: '3d', format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING }); t.view = t.createView(); this._ownAtlas = t; }
    if (!this.windCfdBuf) { const b = this.windCfdBuf = device.createBuffer({ label: 'aaa 3d cfd wind (none)', size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(b, 0, new Uint32Array([0x00808080, 0, 0, 0])); this._ownWindCfd = b; }
    this.cloudSeedBuf = device.createBuffer({ label: 'cloud seeds', size: (SEED_COUNT + FREE_MAX) * SEED_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.cloudParamBuf = device.createBuffer({ label: 'cloud numbers', size: CP_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const Fi = this.field('Fi', FINE_N, F16);        // the fine window that follows the player
    const Cover = this.field('cover', nw, F16);      // what lies on the ground, coarsely, for the game to read back
    const Sh = this.field('Sh', n >> 1, F16);        // shadow of the land, and its smoothed height (for the picture)
    const Gd = this.field('G', n, R32);              // the ground as it is now (the map's ground less what gravity has pressed out of it)
    const E = this.field('E', n, F16);               // marks: cracked 0..1, pressed down (m), flattened 0..1
    const B = this.field('B', n, F16);               // flowers: how thickly they grow, petals left, scorched, frosted
    const Gr = this.field('Gr', n, F16);             // grass height, overgrowth, bend left by wind (x,z)
    // as the map was built: fuel, crowns, flowers, grass (what bloom and rewind bring back); never changes
    this.tOrig = texture2D(device, 'as built', n, n, 'rgba8unorm', USE.still);
    const Orig = { f: this.tOrig, type: 'float' };
    // ... and the sand, snow, water and ice as built (what turning time back brings back)
    this.tL0 = texture2D(device, 'layers as built', n, n, 'rgba16float', USE.still);
    const L0 = { f: this.tL0, type: 'float' };
    // flowers can be grown anywhere now (the bloom power), so their stages run on every map
    this.hasFlowers = true;
    this.floraOn = false;                            // set each frame by the picture: are any near enough to draw one by one?
    this.flora = new Float32Array(4);                // first cell of their square x, z; cell size; half the width they fade within
    this.flowerBuf = device.createBuffer({ label: 'flowers near', size: FLORA_GRID * FLORA_GRID * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_SRC });
    // giant flowers have a square of their own (wider, of bigger cells), and the map says which kind grows where
    this.giantsOn = false; this.flora2 = new Float32Array(4);
    this.giantBuf = device.createBuffer({ label: 'giants near', size: GIANT_GRID * GIANT_GRID * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX });
    // what a village lays on the land near the eye (yards, paths, fields), for the small flowers and the grass to keep
    // off or to follow: [count, -, -, -], then up to 64 of its ground rows (see setVillageRows)
    this.villageRows = device.createBuffer({ label: 'village rows', size: (1 + Sim.VROWS * 2) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this._vr = new Float32Array(4 + Sim.VROWS * 8); this._vrPick = new Int32Array(Sim.VROWS); this._vrDist = new Float32Array(Sim.VROWS); this._vrLast = new Float32Array(4 + Sim.VROWS * 8); this.villageRowsN = -1; this.villageRowsWrites = 0;
    // the tall grass has the finest square of all; how tall it grows where is the second number of the kinds picture
    this.hasGrass = true; this.grassOn = false; this.flora3 = new Float32Array(4);
    this.grassBuf = device.createBuffer({ label: 'grass near', size: GRASS_GRID * GRASS_GRID * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_SRC });
    // and further off two rings of bigger cells, a tuft each (GRASS_FAR): out to some 200 m. flora4: where they are
    // (two lanes a ring, see the struct in wgsl/sim.js); farOn: which of them has anything to work out this frame
    this.flora4 = new Float32Array(16); this.farOn = [false, false];
    this.farBuf = GRASS_FAR.map((q, k) => device.createBuffer({ label: 'grass ring ' + k, size: q.grid * q.grid * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_SRC }));
    this.farBuf0 = this.farBuf[0]; this.farBuf1 = this.farBuf[1];       // (by name too: destroy() sweeps the fields of this, not lists)
    const kn = n;
    // r: which kind of flower grows here; g: how tall the grass grew; b: how damp the ground is kept by the water
    // under it (a water table: the ground never dries below it); a: -
    this.tKind = texture2D(device, 'flower kinds, grass, damp', kn, kn, 'rgba8unorm', USE.still);
    // (the pictures that never change are filled as the fields are: from the map, a rectangle at a time)
    this.stills = [{ tex: this.tGround, name: 'ground', bytes: 4 }, { tex: this.tOrig, name: 'orig', bytes: 4 }, { tex: this.tL0, name: 'L0', bytes: 8 }, { tex: this.tKind, name: 'kind', bytes: 4 }];
    for (const st of this.stills) this.writeRect(st.tex, n, 1, st.bytes, this.makeRect(st.name, n, 1, { i0: 0, j0: 0, w: n, h: n }), { i0: 0, j0: 0, w: n, h: n });
    const Kind = { f: this.tKind, type: 'float' };
    this.fineOrigin = [0, 0]; this.finePrev = [0, 0];

    this.ubo = uniformBuffer(device, 'sim', SIM_FLOATS);
    if(columns)device.queue.writeBuffer(this.ubo,SIM_LIVE*4,columnBytes);
    this.lU = layout(device, 'sim uniforms', [L.ubo(0, 'c')]);
    this.bgU = bindGroup(device, 'sim uniforms', this.lU, [this.ubo]);
    const G = { f: this.tGround, type: UNF };
    const fresh = f => ({ f, fresh: true });

    this.maxParticles = BASE_POOL; this.particleCount = this.maxParticles;
    this.particleBudget = new ParticleBudget(BASE_POOL);
    this.powderDrawScale = 1;
    this.particleSlots=BASE_POOL+POWDER_COUNT;
    if(BANKS>1)this.powderClock=new PowderClock();
    this.particleBuf = device.createBuffer({ label: 'particles', size: this.particleSlots * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
    this.powderDrawBuf = powderIndirectBuffer(device);
    // the particles' own count of themselves: per kind, how many are in view and how much of the picture they cover
    this.censusBuf = device.createBuffer({ label: 'particle census', size: CENSUS_SLOTS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    this.census = new Uint32Array(CENSUS_SLOTS+(dense?4:0));
    this.drawnCards=0; this.peakCarried=0; this.peakDrawn=0; this.peakTufts=0;
    this.seeThrough = 0;          // how much of the picture all particle cards cover together, in screens (a frame or two ago)
    this.puffs = 0;               // the same for the big soft puffs alone
    this.particleGate = 1;        // how freely new big puffs may be born, 0..1
    this.smallGate = 1;           // and the small ones (sand, snow, leaves, rain, embers, lifted water)
    this.probeBuf = device.createBuffer({ label: 'probe', size: PROBES * PROBE_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    this.probeBytes = PROBES * PROBE_FLOATS * 4;
    this.probeRead = [0, 1, 2].map(i => ({ buf: device.createBuffer({ label: 'probe read ' + i, size: this.probeBytes + this.census.byteLength, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false }));
    this.probe = new Float32Array(PROBES * PROBE_FLOATS);      // latest values (a few frames old)
    this.probePoints = new Float32Array(PROBES * 2);
    this.probeHold = 0;
    // people, animals, houses and what they throw: points to look at (see FOLK_PROBE), and what was there
    this.folkIn = device.createBuffer({ label: 'folk points', size: (FOLK_POINTS + 1) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.folkOut = device.createBuffer({ label: 'folk probe', size: FOLK_POINTS * FOLK_OUT * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    this.folkRead = [0, 1, 2].map(i => ({ buf: device.createBuffer({ label: 'folk read ' + i, size: FOLK_POINTS * FOLK_OUT * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false }));
    this.folkPoints = new Float32Array((FOLK_POINTS + 1) * 4);   // [count, -, -, -], then x, z, reach, - per point
    this.folkN = 0;                                              // points asked about this frame
    this.folkData = new Float32Array(FOLK_POINTS * FOLK_OUT * 4); // the answers (a frame or two old)
    this.folkSeq = 0; this.folkGot = -1; this.folkGen = 0;       // which asking the answers are about; window moves seen
    this.streams = new Float32Array(32);          // winds a power is driving now: x, z, radius, speed | direction x, z, -, - (four of them)
    this.coverRead = { buf: device.createBuffer({ label: 'cover read', size: nw * nw * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false, pending: false };
    this.cover = new Float32Array(nw * nw); this.coverWater = new Float32Array(nw * nw); this.coverWind = new Float32Array(nw * nw * 2); this.coverN = nw; this.coverFresh = false;
    if (!Sim.halfTable) { const t = new Float32Array(65536); for (let i = 0; i < 65536; i++) { const sg = (i & 0x8000) ? -1 : 1, e = (i >> 10) & 31, m = i & 1023; t[i] = e === 0 ? sg * Math.pow(2, -14) * (m / 1024) : e === 31 ? 0 : sg * Math.pow(2, e - 15) * (1 + m / 1024); } Sim.halfTable = t; }

    // Every stage reads the old copies of the fields, except inputs marked fresh.
    this.declare('gravity', GRAVITY, [{ f: Grav, type: UNF }], [Grav]);
    this.declare('wind', WIND, [{ f: Wind }, { f: H }, { f: S }, { f: X }], [Wind], { samplers: 1, buffers: [{ buf: this.windCfdBuf, ro: true }] });
    this._declareWater();
    const wS = this.words.ground;
    this._declareCommon({
      G, L0, Orig, Kind, Grav, Wind, H, D, V, Lf, S, X, A, M, C, K, CV, CM, CC, CK, Fi, Cover, Sh, Gd, E, B, Gr,
      wS,
      windCfdBuf: this.windCfdBuf, cloudSeedBuf: this.cloudSeedBuf, cloudParamBuf: this.cloudParamBuf,
      cloudEditTex: this.cloudEditTex, cloudShapeTex: this.cloudShapeTex, cloudAtlasTex: this.cloudAtlasTex,
      flowerBuf: this.flowerBuf, villageRows: this.villageRows, giantBuf: this.giantBuf, grassBuf: this.grassBuf,
      farBuf: this.farBuf, particleBuf: this.particleBuf, censusBuf: this.censusBuf, powderDrawBuf: this.powderDrawBuf,
      probeBuf: this.probeBuf, folkIn: this.folkIn, folkOut: this.folkOut,
      CF: (() => { const cf = this.field('CF', FAR_MAP_N, F16); cf.wraps = true; return cf; })(),
    });
    for (let k = 0; k < SCHEDULES.length; k++) for (const sp of this.specs) for (const o of sp.outputs) o.sched[k] = SCHEDULES[k][sp.name] || [1, 0];
    for (let k = 0; k < SCHEDULES.length; k++) for (const w of Object.values(this.words)) w.sched[k] = SCHEDULES[k][w.owner] || [1, 0];
    this.reset();
  }

  _declareCommon(r) {
    const fresh = f => ({ f, fresh: true });
    const alt = (code, loops) => this.altForce === 'a' ? null : unrollAll(code, loops);
    this.declare('sand and snow', GRANULAR, [{ f: r.Gd }, { f: r.Lf }, { f: r.V }, { f: r.S }, { f: r.X }, { f: r.A }, { f: r.M }, { f: r.Wind }, { f: r.Grav }, { f: r.K }, r.L0, { f: r.H }], [r.Lf, r.A, r.M, r.H], { samplers: 1,
      alt: alt(GRANULAR, [['for (var j = 0; j < 5; j++) {', 'fn main('], ['for (var i = 1; i < 5; i++) {', 'fn main(']]) });
    this.declare('ground state', GROUND, [{ f: r.H }, { f: r.Lf }, { f: r.V }, { f: r.S }, { f: r.X }, { f: r.A }, { f: r.Wind }, { f: r.K }, r.G, { f: r.E }, r.Orig, { f: r.M }, r.Kind, { f: r.Sh }], [r.S, r.X, r.Gd, r.E], { samplers: 1, words: [{ w: r.wS, out: true }],
      alt: alt(GROUND, [['for (var i = 0; i < 4; i++) {', 'var heatIn = 0.0; var lap = 0.0;']]) });
    this.declare('clouds', CLOUDS, [{ f: r.C }, { f: r.H }, { f: r.V }, { f: r.S }, { f: r.Wind }, { f: r.Grav }], [r.C], { samplers: 1 });
    this.declare('rain and shadow', SKY2D, [{ f: r.C }], [r.K], { samplers: 1 });
    this.declare('cloud seeds', CLOUD_SEEDS, [], [r.CM], { buffers: [r.cloudSeedBuf, r.cloudParamBuf] });
    this.declare('cloud body', CLOUD_BODY, [{ f: r.CV, type: 'float' }, { f: r.CM }, { f: r.C }, { f: r.H }, { f: r.Wind }, { f: r.Grav }, { f: r.cloudEditTex, type: 'float' }, { f: r.cloudShapeTex, type: 'float', dim: '3d' }, { f: r.cloudAtlasTex, type: 'float', dim: '3d' }], [r.CV], { samplers: 1, reps: 1, buffers: [r.cloudParamBuf, r.cloudSeedBuf, { buf: r.windCfdBuf, ro: true }] });
    this.declare('cloud columns', CLOUD_COLS, [fresh(r.CV)], [r.CC]);
    this.declare('cloud blocks', CLOUD_BLOCKS, [fresh(r.CC)], [r.CK]);
    this.declare('fine detail', FINE, [{ f: r.Fi }, { f: r.V }, { f: r.K }, { f: r.Wind }], [r.Fi], { samplers: 1 });
    this.declare('cover', COVER, [fresh(r.Lf), fresh(r.V), fresh(r.E), fresh(r.Wind)], [r.Cover]);
    this.declare('light', LIGHT, [fresh(r.H), { f: r.Sh }, { f: r.X }], [r.Sh], { samplers: 1 });
    this.declare('flowers', FLOWERS, [{ f: r.B }, { f: r.S }, { f: r.Wind }, { f: r.Grav }, { f: r.V }, { f: r.H }, r.Kind, r.Orig, { f: r.Gr }], [r.B, r.Gr], { samplers: 1 });
    this.declare('flowers near', FLOWERS_NEAR, [fresh(r.H), fresh(r.B), fresh(r.S), fresh(r.Wind), fresh(r.Grav), fresh(r.E), fresh(r.M), { f: r.Sh }, fresh(r.V), r.Kind, fresh(r.Gr)], [], { samplers: 1, buffers: [r.flowerBuf, r.villageRows] });
    this.declare('giants near', GIANTS_NEAR, [fresh(r.H), fresh(r.B), fresh(r.S), fresh(r.Wind), fresh(r.Grav), fresh(r.E), fresh(r.M), { f: r.Sh }, fresh(r.V), r.Kind, fresh(r.Gr)], [], { samplers: 1, buffers: [r.giantBuf] });
    this.declare('grass near', GRASS_NEAR, [fresh(r.H), fresh(r.S), fresh(r.X), fresh(r.Wind), fresh(r.Grav), fresh(r.E), fresh(r.M), { f: r.Sh }, fresh(r.V), r.Kind, fresh(r.Gr), fresh(r.Fi)], [], { samplers: 1, buffers: [r.grassBuf, r.villageRows] });
    for (let k = 0; k < GRASS_FAR.length; k++) this.declare('grass ring ' + k, GRASS_RING[k], [fresh(r.H), fresh(r.S), fresh(r.X), fresh(r.Wind), fresh(r.Grav), fresh(r.E), fresh(r.M), { f: r.Sh }, fresh(r.V), r.Kind, fresh(r.Gr)], [], { samplers: 1, buffers: [r.farBuf[k], r.villageRows] });
    this.declare('particles', PARTICLES, [fresh(r.H), fresh(r.D), fresh(r.V), fresh(r.S), fresh(r.A), fresh(r.M), fresh(r.Wind), fresh(r.Grav), { f: r.K }, fresh(r.X), fresh(r.B), r.Kind, fresh(r.Gr), ...(dense?[fresh(r.Lf)]:[])], [], { samplers: 1, buffers: [r.particleBuf, r.censusBuf, ...(r.powderDrawBuf ? [r.powderDrawBuf] : [])] });
    this.declare('probe', PROBE, [fresh(r.H), fresh(r.D), fresh(r.V), fresh(r.Lf), fresh(r.S), fresh(r.M), fresh(r.Wind), fresh(r.Grav), fresh(r.A), { f: r.K }], [], { samplers: 1, buffers: [r.probeBuf] });
    this.declare('folk probe', FOLK_PROBE, [fresh(r.H), fresh(r.D), fresh(r.V), fresh(r.S), fresh(r.X), fresh(r.Wind), fresh(r.Grav), fresh(r.E), fresh(r.Lf)], [], { samplers: 1, buffers: [r.folkIn, r.folkOut] });
    this.declare('cloud far map', CLOUD_FAR_MAP, [fresh(r.CM)], [r.CF]);
  }

  // Zero-VRAM pre-compilation of active-schedule Sim compute pipelines into util.js's device cache
  // while map workers are still generating the terrain (100% cache hits when Sim.build() runs!).
  static async prewarm(gpu, initialSchedule = 2, altCache = null, deferAlt = false, cancel = null) {
    const tmp = new Sim(gpu);
    tmp.altCache = altCache;
    tmp.lU = layout(gpu.device, 'sim uniforms', [L.ubo(0, 'c')]);
    const f2 = fmt => ({ format: fmt, depth: 1 });
    const f3 = (fmt, d) => ({ format: fmt, depth: d });
    const ro = { buf: true, ro: true }, rw = {};
    const Grav = f2(F16), Wind = f2(F16), H = f2(R32), D = f2(R32), V = f2(F16), F = f2(F16);
    const Lf = f2(F16), S = f2(F16), X = f2(F16), A = f2(F16), M = f2(F16), C = f3(F16, 24), K = f2(F16);
    const CV = f3('rgba8unorm', VOL_L), CM = f2(F16), CC = f2('rgba8unorm'), CK = f2('rgba8unorm');
    const Fi = f2(F16), Cover = f2(F16), Sh = f2(F16), Gd = f2(R32), E = f2(F16), B = f2(F16), Gr = f2(F16), CF = f2(F16);
    const G = { f: f2(R32), type: UNF }, L0 = { f: f2(F16), type: 'float' }, Orig = { f: f2('rgba8unorm'), type: 'float' }, Kind = { f: f2('rgba8unorm'), type: 'float' };
    const wW = {}, wF = {}, wS = {};
    tmp.declare('gravity', GRAVITY, [{ f: Grav, type: UNF }], [Grav]);
    tmp.declare('wind', WIND, [{ f: Wind }, { f: H }, { f: S }, { f: X }], [Wind], { samplers: 1, buffers: [ro] });
    tmp.declare('water flux', WATER_FLUX, [{ f: H }, { f: D }, { f: V }, { f: F }, { f: Grav }, { f: Wind }], [F], { samplers: 1, words: [{ w: wW }, { w: wF }, { w: wF, out: true }] });
    tmp.declare('water depth', WATER_DEPTH, [{ f: H }, { f: D }, { f: V }, { f: F, fresh: true }, { f: Lf }, { f: S }, { f: M }, { f: Grav }, { f: K }, L0], [D, V], { samplers: 1, words: [{ w: wW }, { w: wW, out: true }, { w: wS }] });
    tmp._declareCommon({
      G, L0, Orig, Kind, Grav, Wind, H, D, V, Lf, S, X, A, M, C, K, CV, CM, CC, CK, Fi, Cover, Sh, Gd, E, B, Gr, CF,
      wS, windCfdBuf: ro, cloudSeedBuf: rw, cloudParamBuf: rw,
      cloudEditTex: f2('rg16float'), cloudShapeTex: f3('rgba8unorm', 128), cloudAtlasTex: f3('rgba8unorm', 256),
      flowerBuf: rw, villageRows: rw, giantBuf: rw, grassBuf: rw, farBuf: GRASS_FAR.map(() => rw),
      particleBuf: rw, censusBuf: rw, powderDrawBuf: BANK_DRAW_CAP ? rw : null, probeBuf: rw, folkIn: rw, folkOut: rw,
    });
    const sched = SCHEDULES[initialSchedule] || SCHEDULES[0];
    const jobs = [];
    let count = 0;
    for (const sp of tmp.specs) {
      if ((cancel && cancel.stop) || gpu.lost) return;
      const entries = []; let b = 0;
      for (const i of sp.inputs) entries.push(L.tex(b++, 'c', i.type || (i.f.format === F16 ? 'float' : UNF), i.dim || (i.f.depth > 1 ? '3d' : '2d')));
      for (let k = 0; k < sp.samplers + sp.reps; k++) entries.push(L.samp(b++, 'c'));
      for (const o of sp.outputs) entries.push(L.store(b++, o.format, o.depth > 1 ? '3d' : '2d'));
      for (const bf of sp.buffers) entries.push(L.buf(b++, 'c', !!(bf && bf.ro)));
      for (const w of sp.words) entries.push(L.buf(b++, 'c', !w.out));
      const spLay = layout(gpu.device, sp.name, entries);
      const [period, phase] = sched[sp.name] || [1, 0];
      const compile = (suffix, code) => computePipeline(gpu.device, sp.name + ' x' + period + suffix, [tmp.lU, spLay],
        code.replaceAll('STAGE_PERIOD', period.toFixed(1)).replaceAll('STAGE_PHASE', String(phase))).catch(() => {});
      const cachedForm = !tmp.altForce && altCache ? altCache[sp.name] : null;
      if (sp.name === 'particles') {
        if (PARTICLE_CARRY) jobs.push(grainPipeline(carryFusion, active => compile(' carry', active || !carryFusion ? PARTICLE_CARRY : legacyCarry(PARTICLE_CARRY))).catch(() => {}));
        if (PARTICLE_CARRY && POWDER) { const tr = grainWork || grainFlow; jobs.push(grainPipeline(tr, active => compile(' independent grains', tr && !active ? directBankShader(false) : POWDER)).catch(() => {})); }
        jobs.push(particlePipelines(particlePath, sp.code, compile).catch(() => {}));
      } else if (sp.alt && cachedForm === 'b') {
        jobs.push(compile(' written out', sp.alt));
      } else {
        jobs.push(compile('', sp.code));
        if (!deferAlt && sp.alt && cachedForm !== 'a') jobs.push(compile(' written out', sp.alt));
      }
      if (++count % 4 === 0) await new Promise(r => setTimeout(r, 8));
    }
    if ((cancel && cancel.stop) || gpu.lost) return;
    const fuelLay = layout(gpu.device, 'house fuel', [L.tex(0, 'c'), L.store(1, 'rgba16float'), L.buf(2, 'c', true)]);
    jobs.push(computePipeline(gpu.device, 'house fuel', [fuelLay], FOLK_FUEL).catch(() => {}));
    return Promise.all(jobs);
  }

  async finish(progress = () => {}, opts = null) {
    await Promise.all([this.build(progress, opts), this._loadMove(false), wildPhysics && this._loadBed(false)]);
  }

  async load(map, progress = () => {}) {
    this.prepare(map);
    await this.finish(progress);
  }

  _declareWater() {
    const {device, n, fields: {H, D, V, F, grav, wind, L, S, M, K}} = this;
    const tiles = this.tiles = Math.ceil(n / 8);
    const wW = this.words.water = new Words(device, 'tiles: water', tiles, 'water depth');
    const wF = this.words.flux = new Words(device, 'tiles: flux', tiles, 'water flux');
    const wS = this.words.ground = new Words(device, 'tiles: ground', tiles, 'ground state');
    this.censusRead = { buf: device.createBuffer({ label: 'tiles read', size: wW.bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false, pending: false, at: -1e9 };
    this.declare('water flux', WATER_FLUX, [{ f: H }, { f: D }, { f: V }, { f: F }, { f: grav }, { f: wind }], [F], { samplers: 1, words: [{ w: wW }, { w: wF }, { w: wF, out: true }] });
    this.declare('water depth', WATER_DEPTH, [{ f: H }, { f: D }, { f: V }, { f: F, fresh: true }, { f: L }, { f: S }, { f: M }, { f: grav }, { f: K }, { f: this.tL0, type: 'float' }], [D, V], { samplers: 1, words: [{ w: wW }, { w: wW, out: true }, { w: wS }] });
  }

  // Refresh both copies. G can rest for many turns, and at the mobile
  // schedule water can run twice before a new G reaches the H stage.
  async _loadBed(defer = false) {
    const {device, fields: {G,H,E,L:loose,V}} = this;
    const name = 'edited stream bed';
    const inputs = layout(device, name, [L.ubo(0,'c'), L.tex(1,'c',UNF),
      L.tex(2,'c'), L.tex(3,'c'), L.tex(4,'c'),
      L.store(5,R32), L.store(6,R32), L.store(7,R32), L.store(8,R32)]);
    this.bedBox = uniformBuffer(device, name, 4);
    this.bedGroups = Array.from({length:8}, (_,i) => bindGroup(device, name, inputs,
      [this.bedBox, this.tGround.view, E.tex[i>>2].view, loose.tex[i>>1&1].view, V.tex[i&1].view,
       G.tex[0].view, G.tex[1].view, H.tex[0].view, H.tex[1].view]));
    this._bedLay = inputs;
    if (!defer) this.bedPipe = await computePipeline(device, name, [inputs], EDIT_BED);
  }
  async loadBedPipe() {
    if (this.bedPipe || !this._bedLay || this._destroyed) return;
    const p = await computePipeline(this.device, 'edited stream bed', [this._bedLay], EDIT_BED);
    if (!this._destroyed) this.bedPipe = p;
  }

  // ImpactTerrain has just uploaded these base heights. Batch adjacent
  // journal tiles, including those restored on the edge of the window.
  groundChanged(i, j, w, h) {
    const b = this.bedBox.u32;
    if (!this.bedDirty) { b[0]=i; b[1]=j; b[2]=i+w; b[3]=j+h; }
    else {
      b[0]=Math.min(b[0],i); b[1]=Math.min(b[1],j);
      b[2]=Math.max(b[2],i+w); b[3]=Math.max(b[3],j+h);
    }
    this.bedDirty = this.bedEdited = true;
  }

  _applyBed(pass) {
    if (!this.bedPipe) return;
    const {steps:s, schedule:k, fields:{E, L, V}, bedBox} = this;
    const bits = E.curAt(s,k)*4 + L.curAt(s,k)*2 + V.curAt(s,k);
    const b = bedBox.u32;
    this.device.queue.writeBuffer(bedBox, 0, b);
    pass.setPipeline(this.bedPipe); pass.setBindGroup(0, this.bedGroups[bits]);
    pass.dispatchWorkgroups(Math.ceil((b[2]-b[0])/8), Math.ceil((b[3]-b[1])/8));
    this.bedDirty = false;
  }

  // Powers sample this coarse view immediately, before the next cover
  // readback. Match COVER's four taps, including on re-entering a kept
  // lake where the water differs from what the map originally held.
  _primeWater(i0, j0, w, h, saved = null) {
    const k = this.n / this.coverN, a = k >> 2, b = k >> 1;
    const depth = saved || this.map.layers, stride = saved ? 1 : 4;
    const row = saved ? w : this.n, dx = b*stride, dz = dx*row;
    const start = saved ? 0 : 4*(j0*this.n+i0)+3;
    for (let j=0; j<h; j+=k) for (let i=0; i<w; i+=k) {
      const t = start + stride*((j+a)*row+i+a);
      const q = (j+j0)/k*this.coverN+(i+i0)/k;
      this.coverWater[q] = (depth[t]+depth[t+dx]+depth[t+dz]+depth[t+dx+dz])*.25;
    }
  }

  // What a field (or a picture that never changes) holds as the map was built, over a rectangle of its cells
  // (r: { i0, j0, w, h }); f: the field's cells per side, depth its layers. Returns the data, or null for all zeros.
  makeRect(name, fn, depth, r) { return this._rect(this.map, name, fn, depth, r); }
  // The bits of a 32-bit float array (a view of the same memory, kept with the array), and those bits as a 16-bit
  // float exactly as toHalf (util.js) makes them (it goes through the same bits).
  static _bitsOf(a) {
    const m = Sim._bits || (Sim._bits = new WeakMap());
    let b = m.get(a); if (!b) { const f = a instanceof Float32Array ? a : Float32Array.from(a); b = new Uint32Array(f.buffer, f.byteOffset, f.length); m.set(a, b); }
    return b;
  }
  static _h16(x) {
    const sign = (x >>> 16) & 0x8000, exp = ((x >>> 23) & 0xff) - 112; let man = x & 0x7fffff;
    if (exp <= 0) { if (exp < -10) return sign; man = (man | 0x800000) >> (1 - exp); return sign | ((man + 0x1000) >> 13); }
    if (exp >= 31) return sign | 0x7c00;
    return sign | (exp << 10) | ((man + 0x1000) >> 13);
  }
  // toHalf(b / 255) for every byte b
  // (per byte value b of the map's flowers or grass: the bits of the half b / 255 + 0.05, what bloom grew past it)
  static _grownBits() { if (!Sim._gb) { const t = new Uint16Array(256); for (let b = 0; b < 256; b++) t[b] = toHalf(b / 255 + 0.05); Sim._gb = t; } return Sim._gb; }
  static _byteHalves() { if (!Sim._b255) { const t = new Uint16Array(256); for (let b = 0; b < 256; b++) t[b] = toHalf(b / 255); Sim._b255 = t; } return Sim._b255; }

  // The same, from any map of the window's size (the window as it will be after a move: see shiftAhead). One plain
  // loop per field, no closures (a closure per cell made this the slow part of every window move).
  _rect(map, name, fn, depth, r) {
    const n = this.n, { i0, j0, w, h } = r, W = w * h;
    const ly = map.layers, so = map.soil, ice = map.ice, g = map.ground, t = Sim.halfTable;
    // (the 32-bit floats read as their bits, and turned into 16-bit ones as toHalf does)
    const h16 = Sim._h16, lyB = Sim._bitsOf(ly), soB = Sim._bitsOf(so), iceB = ice && Sim._bitsOf(ice), b255 = Sim._byteHalves();
    switch (name) {
      case 'L': { const d = new Uint16Array(W * 4);
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o += 4) { const q = k * 4; d[o] = h16(lyB[q]); d[o + 1] = h16(lyB[q + 1]); d[o + 2] = h16(lyB[q + 2]); }
        return d; }
      case 'D': { const d = new Float32Array(W);
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o++) d[o] = ly[k * 4 + 3];
        return d; }
      // the solid surface must agree exactly with what the 16-bit sand and snow hold
      case 'H': { const d = new Float32Array(W);
        if (ice) { for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o++) d[o] = g[k] + t[h16(lyB[k * 4])] + t[h16(lyB[k * 4 + 1])] + t[h16(iceB[k])]; }
        else { for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o++) d[o] = g[k] + t[h16(lyB[k * 4])] + t[h16(lyB[k * 4 + 1])] + 0; }
        return d; }
      case 'V': { const d = new Uint16Array(W * 4);
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o += 4) { d[o + 3] = h16(lyB[k * 4 + 3]); if (ice) d[o + 2] = h16(iceB[k]); }
        return d; }
      // (the air cools with height; on the highest peaks of a world no colder than the place's coldest)
      case 'S': { const d = new Uint16Array(W * 4), lp = this.lapse, t0 = map.meta.airTemp, cold = map.meta.coldest === undefined ? -40 : map.meta.coldest;
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o += 4) { const gk = g[k]; d[o] = h16(soB[k * 4 + 2]); d[o + 1] = toHalf(Math.max(cold, t0 - Math.max(0, gk) * lp)); d[o + 2] = h16(soB[k * 4]); }
        return d; }
      case 'X': { const d = new Uint16Array(W * 4);
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o += 4) d[o + 1] = h16(soB[k * 4 + 3]);
        return d; }
      case 'G': case 'ground': { const d = new Float32Array(W);
        for (let j = 0; j < h; j++) d.set(g.subarray((j0 + j) * n + i0, (j0 + j) * n + i0 + w), j * w);
        return d; }
      // flowers: as thick as the map says, with all their petals
      case 'B': { const bl = map.bloom; if (!bl) return null; const one = toHalf(1), d = new Uint16Array(W * 4);
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o += 4) { const b = bl[k]; if (b) { d[o] = b255[b]; d[o + 1] = one; } }
        return d; }
      case 'Gr': { const tl = map.tall; if (!tl) return null; const d = new Uint16Array(W * 4);
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o += 4) { const b = tl[k]; if (b) d[o] = b255[b]; }
        return d; }
      case 'wind': { const d = new Uint16Array(W * 4), wx = toHalf(map.meta.wind[0]), wz = toHalf(map.meta.wind[1]); for (let q = 0; q < W; q++) { d[q * 4] = wx; d[q * 4 + 1] = wz; } return d; }
      case 'grav': { const d = new Uint16Array(W * 4), one = toHalf(1); for (let q = 0; q < W; q++) d[q * 4] = one; return d; }
      // lit everywhere to begin with; the shadows grow in over the first frames
      case 'Sh': { const s2 = n / fn, d = new Uint16Array(W * 4);
        for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) { const c = ((j0 + j) * s2) * n + (i0 + i) * s2, hh = toHalf(g[c] + ly[c * 4] + ly[c * 4 + 1]); d[o] = hh; d[o + 2] = hh; d[o + 3] = hh; }
        return d; }
      // as built: fuel, crowns, flowers, grass (what bloom and rewind bring back)
      // (x as a byte: what Math.round(255 * Math.min(1, x)) gives, without the calls for the usual 0 < x < 1)
      case 'orig': { const bl = map.bloom, tl = map.tall, d = new Uint8Array(W * 4);
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o += 4) {
          const a = so[k * 4], c = so[k * 4 + 3];
          d[o] = a >= 1 ? 255 : a > 0 ? (a * 255 + 0.5) | 0 : Math.round(255 * a);
          d[o + 1] = c >= 1 ? 255 : c > 0 ? (c * 255 + 0.5) | 0 : Math.round(255 * c);
          d[o + 2] = bl ? bl[k] : 0; d[o + 3] = tl ? tl[k] : 0;
        }
        return d; }
      // ... and the sand, snow, water and ice as built (what turning time back brings back)
      case 'L0': { const d = new Uint16Array(W * 4);
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o += 4) { const q = k * 4; d[o] = h16(lyB[q]); d[o + 1] = h16(lyB[q + 1]); d[o + 2] = h16(lyB[q + 3]); d[o + 3] = ice ? h16(iceB[k]) : 0; }
        return d; }
      // which kind of flower grows here; how tall the grass grew; how damp the water under it keeps the ground
      case 'kind': { const bk = map.bloomKind, tl = map.tall, dp = map.damp, d = new Uint8Array(W * 4);
        for (let j = 0, o = 0; j < h; j++) for (let k = (j0 + j) * n + i0, e = k + w; k < e; k++, o += 4) { if (bk) d[o] = bk[k]; if (tl) d[o + 1] = tl[k]; if (dp) d[o + 2] = dp[k]; }
        return d; }
    }
    return null;
  }
  writeRect(tex, fn, depth, bytes, data, r) {
    if (!data) data = this._zeros(r.w * r.h * depth * bytes);
    this.device.queue.writeTexture({ texture: tex, origin: [r.i0, r.j0, 0] }, data, { bytesPerRow: r.w * bytes, rowsPerImage: r.h }, [r.w, r.h, depth]);
    this.wake?.();
  }
  _zeros(bytes) { if (!this._z || this._z.byteLength < bytes) this._z = new Uint8Array(bytes); return this._z.subarray(0, bytes); }
  // How many metres one cell of a field covers (the air box and its map on the ground are twice the map's width).
  _fieldCell(f) { return (f.name === 'C' || f.name === 'K' ? 2 : 1) * this.map.size / f.n; }

  // Puts every field back to how the map was built. One field at a time, so little memory is held at once.
  reset() {
    this.resetGen = (this.resetGen || 0) + 1; this.folkGen++;      // (houses lay their fuel again)
    const { map } = this;
    this.kept.clear(); this._keep = null;
    this.coverGen = (this.coverGen || 0) + 1;
    this.coverFresh = false;
    this._primeWater(0,0,map.n,map.n);
    // ImpactTerrain resets the CPU map first. Otherwise a later ground
    // stage would restore the last cut from the still texture on the GPU.
    if (this.bedEdited) {
      this.device.queue.writeTexture({texture:this.tGround}, map.ground, {bytesPerRow:4*map.n}, [map.n,map.n]);
      this.bedEdited = this.bedDirty = false;
    }
    // The air cools with height so that it freezes exactly at the map's snow line.
    this.lapse = map.meta.airTemp / map.meta.snowLine;
    // (the cloud body and its seed map are not cleared once they exist: the engine sets every cell afresh from the
    // weather's seeds over the next frames (Engine.resetSky), so the sky does not blink empty; their first clearing is
    // the one made while loading)
    for (const f of Object.values(this.fields)) {
      if (f.wraps && this._resetOnce) continue;
      const r = { i0: 0, j0: 0, w: f.n, h: f.n }, data = this.makeRect(f.name, f.n, f.depth, r);
      for (const t of f.tex) this.writeRect(t, f.n, f.depth, BYTES[f.format], data, r);
    }
    this._resetOnce = true;
    if (this.particleBuf) {
      this.powderScale = 1;
      const reset = this.device.createCommandEncoder({label:'reset particles'});
      reset.clearBuffer(this.particleBuf);
      reset.clearBuffer(this.censusBuf);
      this.device.queue.submit([reset.finish()]);
      if(this.powderDrawBuf)resetPowderIndirect(this.device,this.powderDrawBuf);
    }
    // Prime the point pipeline on the empty buffer during startup.
    this.powderClock?.reset();
    this.powderTime=this.powderPipeline && !RESIDENT ? .1 : 0;
    this.powderAlive=0;this.powderPeak=0;this.powderBound=0;
    this.powderMoving=0;this.powderMovingPeak=0;this.powderHeld=0;
    // (the tile words say nothing is at rest until the stages have worked every tile again)
    for (const w of Object.values(this.words)) for (const b of w.buf) this.device.queue.writeBuffer(b, 0, new Uint32Array(w.bytes / 4));
    if (this.censusRead) { this.censusRead.at = -1e9; }
    this.steps = 0; this.probeReady = false; this.schedule = this.wantSchedule; this.stages = this.sets[this.schedule];
    this.wake();
  }

  // The fields were changed from outside the stages (reset, the window moved, a piece restored, a change of
  // schedule, a stage switched on or off, rest switched): the next two runs of every stage that rests work every
  // tile in full, so that both copies of each field and the tile words are known again. Only counters: safe at any
  // time, before loading too, and as often as wanted.
  wake() {
    this.wakeRuns['water flux'] = 2; this.wakeRuns['water depth'] = 2;
    this.marksQuiet = 0;
  }

  // How many tiles rest. Now: { waterDry: tiles the water depth skipped (DRY) in the run last looked at, waterTiles:
  // all its tiles, marksQuiet: ground-state runs in a row without a power that makes marks (2 and more: the marks
  // rest) }; and since loading: { looks: read-backs counted, dryShare: the mean share of water tiles DRY over them,
  // waterRuns / waterFull: water-depth runs, and those that worked every tile in full (a power that wakes every
  // tile was acting, a wake, or rest off), groundRuns / marksRested: ground-state runs, and those that left the marks
  // alone }. (A single look says little: a window move or a power just before it wakes every tile.) One
  // object, reused; counted from a read-back of the tile words at most every 2 s (and not in the first steps after a
  // reset, when nothing can rest yet), so a few steps old.
  tileCensus() { this._tiles.marksQuiet = this.marksQuiet; return this._tiles; }

  // What the window's moves, the count of changes before one, and the houses' fuel need, made while loading (so
  // nothing is compiled or allocated during play): the three pipelines (with the async call, in parallel), the
  // scratch pictures a move goes through (in this.scratch, one per format of the pictures that never change), and
  // the buffers and textures (in this._moveRes; the same objects are kept under their old names on the Sim).
  async _loadMove(defer = false) {
    const { device } = this, n = this.n, T = n / TILE_CELLS, bytes = Math.max(16, T * T * 4);
    this.scratch = this.scratch || {};
    // (only where the window can move: a world; shift() makes any missing one itself)
    if (this.map.world) for (const st of this.stills) { const fmt = st.tex.format; if (!this.scratch[fmt]) this.scratch[fmt] = device.createTexture({ label: 'scratch ' + fmt, size: [n, n], format: fmt, usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST }); }
    // the particles moved with the window
    this.shiftUBO = uniformBuffer(device, 'particles move', 4);
    const lay = this._shiftLay = layout(device, 'particles move', [L.ubo(0, 'c'), L.buf(1, 'c')]);
    this.bgShift = bindGroup(device, 'particles move', lay, [this.shiftUBO, this.particleBuf]);
    // the count of changed cells per piece (see _census1)
    const ents = [];
    for (let i = 0; i < 12; i++) ents.push(L.tex(i, 'c', UNF));
    ents.push(L.buf(12, 'c'), L.ubo(13, 'c'));
    this.cLay = layout(device, 'changes', ents);
    this.cBuf = device.createBuffer({ label: 'changes', size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    this.cRead = device.createBuffer({ label: 'changes read', size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    this.cUBO = device.createBuffer({ label: 'changes', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(this.cUBO, 0, new Uint32Array([n, TILE_CELLS, T, 2]));
    // the houses' fuel (see addFuel)
    const atlas = label => device.createTexture({ label, size: [64, 64], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    const buf = label => device.createBuffer({ label, size: 64 * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.fuelTex = atlas('fuel atlas'); this.fuelTexL = atlas('fuel atlas (snow)');
    this.fuelBuf = buf('fuel rects'); this.fuelBufL = buf('fuel rects (snow)');
    this.fuelLay = layout(device, 'house fuel', [L.tex(0, 'c'), L.store(1, 'rgba16float'), L.buf(2, 'c', true)]);
    this._moveRes = { shiftUBO: this.shiftUBO, cBuf: this.cBuf, cRead: this.cRead, cUBO: this.cUBO, fuelTex: this.fuelTex, fuelTexL: this.fuelTexL, fuelBuf: this.fuelBuf, fuelBufL: this.fuelBufL };
    // how long the GPU takes over a move's copies (where the device can time it): four time stamps (before and after
    // the shifted copies, before and after the copies back), read back a few frames later into moveCopyMs
    // [shifted, back] (ms), moveCopySeq counting the results (see shift)
    this.moveCopyMs = [0, 0]; this.moveCopySeq = 0;
    if (this.map.world && !this.moveQuery && device.features && device.features.has('timestamp-query')) {
      this.moveQuery = device.createQuerySet({ label: 'window move copies', type: 'timestamp', count: 4 });
      this.moveQBuf = device.createBuffer({ label: 'window move copies', size: 32, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
      this.moveQRead = device.createBuffer({ label: 'window move copies read', size: 32, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    }
    if (defer) {
      this.fuelPipe = await computePipeline(device, 'house fuel', [this.fuelLay], FOLK_FUEL);
    } else {
      [this.pShift, this.cPipe, this.fuelPipe] = await Promise.all([
        computePipeline(device, 'particles move', [lay], SHIFT_PARTICLES),
        computePipeline(device, 'changes', [this.cLay], CHANGES),
        computePipeline(device, 'house fuel', [this.fuelLay], FOLK_FUEL),
      ]);
    }
  }
  async loadMovePipes() {
    if (this._destroyed) return;
    if (!this.pShift && this._shiftLay) this.pShift = await computePipeline(this.device, 'particles move', [this._shiftLay], SHIFT_PARTICLES);
    if (!this._destroyed && !this.cPipe && this.cLay) this.cPipe = await computePipeline(this.device, 'changes', [this.cLay], CHANGES);
  }
  // A warm-up (move-harness.mjs runs it; the game does not, see notes/lifecycle.md): one strip piece of each field and still worked out as a move along x and one as a move
  // along z would (from the map as it is; read only), and thrown away, never written to the GPU. The first use of
  // each field's loop is slow (compiled, its tables made); this takes that off the session's first window moves.
  warmMove() {
    if (!this.map.world) return;
    const seen = new Set(), step = TILE_CELLS * this.map.cell;
    for (const [dx, dz] of [[step, 0], [0, step]]) {
      for (const it of this._shiftList(dx, dz)) {
        const key = it.name + (dx ? ' x' : ' z');
        if (seen.has(key)) continue;
        seen.add(key); this._rect(this.map, it.name, it.fn, it.depth, it.r);
      }
    }
  }

  // The window has moved through the world by (dx, dz) metres (whole steps; the map's arrays are already moved
  // along and filled): every field is moved along with it on the GPU, and what comes in is set as the map has it,
  // as reset() would. Fields are moved within their own two copies (the current one into the other, shifted, then
  // back whole), the pictures that never change through a scratch picture of their own format.
  shift(dx, dz) {
    this.folkGen++;
    const { device } = this, n = this.n;
    // A cut and a window move can occur in the same frame, before step().
    if (this.bedDirty) {
      const b = this.bedBox.u32, di = Math.round(dx / this.map.cell), dj = Math.round(dz / this.map.cell);
      const i = Math.max(0,b[0]-di), j = Math.max(0,b[1]-dj);
      const w = Math.min(n,b[2]-di)-i, h = Math.min(n,b[3]-dj)-j;
      this.bedDirty = false;
      if (w>0 && h>0) this.groundChanged(i,j,w,h);
    }
    const moved = (enc, a, b, fn, depth, di, dj) => enc.copyTextureToTexture({ texture: a, origin: [Math.max(di, 0), Math.max(dj, 0), 0] }, { texture: b, origin: [Math.max(-di, 0), Math.max(-dj, 0), 0] }, [fn - Math.abs(di), fn - Math.abs(dj), depth]);
    const enc1 = device.createCommandEncoder({ label: 'window moves 1' }), enc2 = device.createCommandEncoder({ label: 'window moves 2' }), othOf = {};
    const s = this.steps, k = this.schedule;
    // (the GPU's time over the copies: an empty pass stamped before and after each encoder's copies, if the last
    // move's stamps have been read back; the copies themselves are as they were)
    const q = this.moveQuery && !this._moveQBusy ? this.moveQuery : null;
    const stamp = (enc, i, end) => enc.beginComputePass({ label: 'window move copies', timestampWrites: end ? { querySet: q, endOfPassWriteIndex: i } : { querySet: q, beginningOfPassWriteIndex: i } }).end();
    if (q) { stamp(enc1, 0, false); stamp(enc2, 2, false); }
    for (const f of Object.values(this.fields)) {
      if (f.name === 'Fi' || f.wraps) continue;       // (the fine window wraps round: a step is a whole number of its widths; the cloud body is laid in the drifting air)
      const { di, dj } = this._strips(f.n, this._fieldCell(f), dx, dz), cur = f.tex[f.curAt(s, k)], oth = f.tex[1 - f.curAt(s, k)];
      moved(enc1, cur, oth, f.n, f.depth, di, dj); othOf[f.name] = oth;
      enc2.copyTextureToTexture({ texture: oth }, { texture: cur }, f.dims);
    }
    for (const st of this.stills) {
      const fmt = st.tex.format, { di, dj } = this._strips(n, this.map.cell, dx, dz);
      if (!this.scratch[fmt]) this.scratch[fmt] = device.createTexture({ label: 'scratch ' + fmt, size: [n, n], format: fmt, usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST });
      moved(enc1, st.tex, this.scratch[fmt], n, 1, di, dj);
      enc1.copyTextureToTexture({ texture: this.scratch[fmt] }, { texture: st.tex }, [n, n, 1]);
    }
    if (q) stamp(enc1, 1, true);
    device.queue.submit([enc1.finish()]);
    // what comes in, as the map has it: worked out ahead of the move if it could be (see shiftAhead), else now
    const job = this._ahead, ready = job && job.key === this._aheadKey(dx, dz) && job.i >= job.list.length && this._isMap(job.next) ? job.data : null;
    this._ahead = null;
    for (const it of this._shiftList(dx, dz)) {
      const data = ready && ready.has(it.id) ? ready.get(it.id) : this.makeRect(it.name, it.fn, it.depth, it.r);
      this.writeRect(it.field ? othOf[it.name] : it.still.tex, it.fn, it.depth, it.bytes, data, it.r);
    }
    // (the pieces coming back that the player had changed: as they were when the window left them)
    const nw = this.coverN, ci = Math.round(dx / (this.map.size / nw)), cj = Math.round(dz / (this.map.size / nw));
    shiftArray(this.coverWater, nw, 1, ci, cj);
    for (const r of this._strips(n,this.map.cell,dx,dz).out) this._primeWater(r.i0,r.j0,r.w,r.h);
    if (this.kept.size) this._restore(dx, dz, othOf);
    if (q) { stamp(enc2, 3, true); enc2.resolveQuerySet(q, 0, 4, this.moveQBuf, 0); enc2.copyBufferToBuffer(this.moveQBuf, 0, this.moveQRead, 0, 32); }
    device.queue.submit([enc2.finish()]);
    if (q) {
      this._moveQBusy = true;
      const rb = this.moveQRead;
      rb.mapAsync(GPUMapMode.READ).then(() => {
        const t = new BigInt64Array(rb.getMappedRange()), ms = (a, b) => Math.max(0, Number(t[b] - t[a]) / 1e6);
        this.moveCopyMs = [ms(0, 1), ms(2, 3)]; rb.unmap(); this._moveQBusy = false; this.moveCopySeq++;
      }, () => { this._moveQBusy = false; });
    }
    // the particles, the fine window, and what was read back about the ground, moved likewise
    this._shiftParticles(dx, dz);
    // Keep stored whirl centres in the shifted window frame so whirlMotion() does not
    // mistake a streaming shift for a teleport and clear accumulated PowderClock sweeps.
    const wu = this.ubo?.data;
    if (wu) for (let i = 0; i < 4; i++) if (wu[SIM_WHIRLS + i * 4 + 3] > 0) {
      wu[SIM_WHIRLS + i * 4] -= dx; wu[SIM_WHIRLS + i * 4 + 1] -= dz;
    }
    const fc = dx / FINE_CELL, fz = dz / FINE_CELL;
    this.fineOrigin[0] -= fc; this.fineOrigin[1] -= fz; this.finePrev[0] -= fc; this.finePrev[1] -= fz;
    const mv = (a, ch) => { shiftArray(a, nw, ch, ci, cj); };
    mv(this.cover, 1); mv(this.coverWind, 2);
    // (what comes in: the cover as built, the place's wind)
    const m = this.map, cn = m.size / m.cell / nw;
    for (let j = 0; j < nw; j++) for (let i = 0; i < nw; i++) {
      if (!(ci > 0 ? i >= nw - ci : ci < 0 ? i < -ci : false) && !(cj > 0 ? j >= nw - cj : cj < 0 ? j < -cj : false)) continue;
      const q = j * nw + i, mk = Math.floor((j + 0.5) * cn) * m.n + Math.floor((i + 0.5) * cn);
      this.cover[q] = m.cover[mk]; this.coverWind[q * 2] = m.meta.wind[0]; this.coverWind[q * 2 + 1] = m.meta.wind[1];
    }
    this.coverGen = (this.coverGen || 0) + 1;            // (a read-back already on its way is about where the window was)
    this.probeReady = false; this.probeHold = 3;
    this.wake?.();
  }
  // The strips of a field (fn cells per side, cellM metres each) that a move of (dx, dz) m brings in: { di, dj, out: [rect] }.
  _strips(fn, cellM, dx, dz) {
    const di = Math.round(dx / cellM), dj = Math.round(dz / cellM), out = [];
    if (di > 0) out.push({ i0: fn - di, j0: 0, w: di, h: fn }); else if (di < 0) out.push({ i0: 0, j0: 0, w: -di, h: fn });
    if (dj > 0) out.push({ i0: 0, j0: fn - dj, w: fn, h: dj }); else if (dj < 0) out.push({ i0: 0, j0: 0, w: fn, h: -dj });
    return { di, dj, out };
  }
  // Every rectangle a move of (dx, dz) m fills from the map, in the order shift() writes them: the fields' (into
  // their other copy), then the pictures that never change.
  // (each strip in pieces of at most PIECE cells, so that working one out ahead is a short job)
  _shiftList(dx, dz) {
    const list = [], n = this.n, PIECE = 32768;
    const pieces = (r, push) => {
      if (r.h >= r.w) { const s = Math.max(1, Math.floor(PIECE / r.w)); for (let j = 0; j < r.h; j += s) push({ i0: r.i0, j0: r.j0 + j, w: r.w, h: Math.min(s, r.h - j) }); }
      else { const s = Math.max(1, Math.floor(PIECE / r.h)); for (let i = 0; i < r.w; i += s) push({ i0: r.i0 + i, j0: r.j0, w: Math.min(s, r.w - i), h: r.h }); }
    };
    const id = (r) => r.i0 + ' ' + r.j0 + ' ' + r.w + ' ' + r.h;
    for (const f of Object.values(this.fields)) {
      if (f.name === 'Fi' || f.wraps) continue;
      for (const r0 of this._strips(f.n, this._fieldCell(f), dx, dz).out) pieces(r0, r => list.push({ id: 'f ' + f.name + ' ' + id(r), field: f, name: f.name, fn: f.n, depth: f.depth, bytes: BYTES[f.format], r }));
    }
    for (const st of this.stills) for (const r0 of this._strips(n, this.map.cell, dx, dz).out) pieces(r0, r => list.push({ id: 's ' + st.name + ' ' + id(r), still: st, name: st.name, fn: n, depth: 1, bytes: st.bytes, r }));
    return list;
  }
  _aheadKey(dx, dz) { return dx + ',' + dz + '|' + this.resetGen; }
  // Whether m holds the very arrays the map holds now (the strips worked out from it are then the map's).
  _isMap(m) { const a = this.map; for (const k of ['ground', 'layers', 'soil', 'ice', 'bloom', 'bloomKind', 'tall', 'damp']) if ((m[k] || null) !== (a[k] || null)) return false; return true; }
  // Before a move of (dx, dz) m: works out what the strips coming in will hold, from `next` (the window's arrays as
  // they will be after the move: stream.next), a rectangle at a time until performance.now() passes `until` (at
  // least one each call). True once all are done. shift() uses them only if the map then holds exactly next's
  // arrays (stream.move swapped them in), the move is the same and the world was not reset since; otherwise it
  // works them out itself, as before.
  shiftAhead(next, dx, dz, until) {
    const key = this._aheadKey(dx, dz);
    let job = this._ahead;
    if (!job || job.key !== key || job.next !== next) job = this._ahead = { key, next, list: this._shiftList(dx, dz), i: 0, data: new Map() };
    while (job.i < job.list.length) {
      const it = job.list[job.i++];
      job.data.set(it.id, this._rect(next, it.name, it.fn, it.depth, it.r));
      if (performance.now() > until) break;
    }
    return job.i >= job.list.length;
  }
  _shiftParticles(dx, dz) {
    if (!this.pShift) return;
    const { device } = this;
    const u = this.shiftUBO.data; u[0] = dx; u[1] = dz; u[2] = this.map.size; device.queue.writeBuffer(this.shiftUBO, 0, u);
    const enc = device.createCommandEncoder({ label: 'particles move' }), pass = enc.beginComputePass();
    pass.setPipeline(this.pShift); pass.setBindGroup(0, this.bgShift); pass.dispatchWorkgroups(Math.ceil(this.particleSlots / 64)); pass.end();
    device.queue.submit([enc.finish()]);
  }

  // ---- What the player changed in a world: kept as the window leaves it, put back when the window returns ----
  // Before the window moves to (wx, wz) (its corner in the world): counts the changed cells of each piece, then
  // starts copying out the changed pieces that are about to leave (and forgets those that leave as built). True once
  // that is under way; until then the window waits (a frame or two).
  keepReady(wx, wz) {
    const w = this.map.world, from = w.x0 + ',' + w.z0, key = from + '>' + wx + ',' + wz, job = this._keep;
    // (a copy finished for this move but not used at once, because the player turned back, is stale by the time
    // the player crosses again: taken afresh)
    if (job && job.key === key && !(job.done && performance.now() - job.at > 500)) return job.done;
    if (job && !job.done) return false;
    const mine = this._keep = { key, done: false, at: 0 };
    this._census().then(counts => {
      if (this._keep !== mine) return;
      if (this.map.world.x0 + ',' + this.map.world.z0 !== from) { this._keep = null; return; }
      const T = this.n / TILE_CELLS, step = TILE_CELLS * this.map.cell, ti = Math.round((wx - w.x0) / step), tj = Math.round((wz - w.z0) / step);
      const bx = w.x0 / step, bz = w.z0 / step;
      for (let b = 0; b < T; b++) for (let a = 0; a < T; a++) {
        const leaves = (ti > 0 ? a < ti : ti < 0 ? a >= T + ti : false) || (tj > 0 ? b < tj : tj < 0 ? b >= T + tj : false);
        if (!leaves) continue;
        const name = (bx + a) + ',' + (bz + b);
        if (counts[b * T + a] > 3) this._save(a, b, name); else this.kept.delete(name);
      }
      mine.done = true; mine.at = performance.now();
    }).catch(e => { if (this._keep === mine) this._keep = null; console.warn('changes:', e); });
    return false;
  }
  // How many cells of each piece of the window differ from the world as built (every other cell counted).
  _census() {
    // (one at a time: the read-back buffer is shared)
    const run = () => this._census1();
    return (this._cWait = this._cWait ? this._cWait.then(run, run) : run());
  }
  async _census1() {
    const { device } = this, n = this.n, T = n / TILE_CELLS, bytes = Math.max(16, T * T * 4);
    if (!this.cPipe) await this.loadMovePipes();
    if (!this.cPipe || this._destroyed) return new Uint32Array(T * T);
    const views = ['H', 'D', 'V', 'L', 'S', 'X', 'E', 'B', 'Gr'].map(k => this.view(k)).concat([this.tGround.view, this.tL0.view, this.tOrig.view]);
    const bg = device.createBindGroup({ label: 'changes', layout: this.cLay, entries: views.map((v, i) => ({ binding: i, resource: v })).concat([{ binding: 12, resource: { buffer: this.cBuf } }, { binding: 13, resource: { buffer: this.cUBO } }]) });
    const enc = device.createCommandEncoder({ label: 'changes' });
    enc.clearBuffer(this.cBuf);
    const pass = enc.beginComputePass(); pass.setPipeline(this.cPipe); pass.setBindGroup(0, bg);
    const g = Math.ceil(n / 2 / 8); pass.dispatchWorkgroups(g, g); pass.end();
    enc.copyBufferToBuffer(this.cBuf, 0, this.cRead, 0, bytes);
    device.queue.submit([enc.finish()]);
    await this.cRead.mapAsync(GPUMapMode.READ);
    const counts = new Uint32Array(this.cRead.getMappedRange().slice(0));
    this.cRead.unmap();
    return counts;
  }
  // Copies piece (a, b) of the window out of the fields that hold a change, and keeps it as world piece `name`.
  _save(a, b, name) {
    const { device } = this, C = TILE_CELLS, parts = [];
    let size = 0;
    for (const k of KEEP) { const f = this.fields[k]; if (!f) continue; const bytes = BYTES[f.format]; parts.push({ k, f, off: size, len: C * C * bytes, bytes }); size += C * C * bytes; }
    const buf = device.createBuffer({ label: 'kept piece', size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = device.createCommandEncoder({ label: 'keep piece' });
    for (const p of parts) enc.copyTextureToBuffer({ texture: p.f.tex[p.f.curAt(this.steps, this.schedule)], origin: [a * C, b * C, 0] }, { buffer: buf, offset: p.off, bytesPerRow: C * p.bytes, rowsPerImage: C }, [C, C, 1]);
    device.queue.submit([enc.finish()]);
    const entry = { data: null, at: performance.now(), clock: this.keepClock };      // (clock: the Sword's, set by gpu/cuts.js each frame)
    this.kept.delete(name); this.kept.set(name, entry);
    while (this.kept.size > KEEP_MOST) this.kept.delete(this.kept.keys().next().value);      // (the longest kept goes)
    buf.mapAsync(GPUMapMode.READ).then(() => {
      const all = buf.getMappedRange(), data = {};
      for (const p of parts) data[p.k] = new Uint8Array(all.slice(p.off, p.off + p.len));
      buf.unmap(); buf.destroy();
      entry.data = data; this.keptBytes = (this.keptBytes || 0) + size;
    }).catch(() => buf.destroy());
  }
  // Puts back the kept pieces that the window (just moved by dx, dz; its new corner already in map.world) takes in
  // again, into the other copy of each field (copied over the current one after).
  _restore(dx, dz, othOf) {
    const C = TILE_CELLS, T = this.n / C, step = C * this.map.cell, ti = Math.round(dx / step), tj = Math.round(dz / step);
    const w = this.map.world, bx = w.x0 / step, bz = w.z0 / step;
    for (let b = 0; b < T; b++) for (let a = 0; a < T; a++) {
      const comes = (ti > 0 ? a >= T - ti : ti < 0 ? a < -ti : false) || (tj > 0 ? b >= T - tj : tj < 0 ? b < -tj : false);
      if (!comes) continue;
      const got = this.kept.get((bx + a) + ',' + (bz + b));
      if (!got || !got.data) continue;
      const r = { i0: a * C, j0: b * C, w: C, h: C };
      for (const k of KEEP) { const f = this.fields[k]; if (f && got.data[k]) this.writeRect(othOf[k], f.n, 1, BYTES[f.format], got.data[k], r); }
      const depth = got.data.D;
      if (depth) this._primeWater(r.i0,r.j0,C,C,new Float32Array(depth.buffer,depth.byteOffset,C*C));
      this.lastKept?.push(r.i0, r.j0, got.clock ?? -Infinity);       // (the Sword's cuts re-bake a kept piece only for records made after it was kept)
      // (a piece comes back where bloom had grown flowers or grass past the map's own: the flowers' near squares must
      // know they grow there again. Only those 12 m squares: the map's own flowers and grass are on nearly every
      // piece of the prairie, and marking a whole piece for them drew some 90 empty tiles of flowers where bloom
      // was never cast. The texels are rgba16float, x in their first two bytes; a positive half's bits grow with
      // its value, so they are compared as bits with the map's own value plus 0.05)
      const hb = got.data.B, hg = got.data.Gr;
      if (hb || hg) {
        const thr = Sim._grownBits(), bl = this.map.bloom, tl = this.map.tall, n = this.n, G = 4;
        for (let gj = 0; gj < C; gj += G) for (let gi = 0; gi < C; gi += G) {
          let hit = false;
          for (let j = gj; j < gj + G && !hit; j++) for (let i = gi; i < gi + G && !hit; i++) {
            const q = (j * C + i) * 8, k = (r.j0 + j) * n + r.i0 + i;
            if (hb) { const v = hb[q] | (hb[q + 1] << 8); if (v < 0x8000 && v > thr[bl ? bl[k] : 0]) hit = true; }
            if (!hit && hg) { const v = hg[q] | (hg[q + 1] << 8); if (v < 0x8000 && v > thr[tl ? tl[k] : 0]) hit = true; }
          }
          if (hit) (this.grownBack || (this.grownBack = [])).push(r.i0 + gi, r.j0 + gj, G);
        }
      }
      this.restored = (this.restored || 0) + 1;
    }
    this.wake?.();
  }

  // Lets go of every texture and buffer the simulation made: its own fields (whatever their name), the fields' and
  // tile words' copies, the read-back buffers, and what this.scratch and this._moveRes hold (the window's move
  // fills those). Each is destroyed once.
  destroy() {
    this._destroyed = true;
    const gone = new Set();
    const kill = o => {
      if (!o || typeof o !== 'object' || gone.has(o)) return;
      // (a texture or a buffer of the GPU: both have destroy; a texture makes views, a buffer maps)
      if (typeof o.destroy === 'function' && (typeof o.createView === 'function' || typeof o.mapAsync === 'function')) { gone.add(o); o.destroy(); }
    };
    const sweep = d => { if (d) for (const v of Object.values(d)) { kill(v); if (v && typeof v === 'object' && !Array.isArray(v) && v.buf) kill(v.buf); } };
    sweep(this); sweep(this.scratch); sweep(this._moveRes);
    for (const f of Object.values(this.fields)) for (const t of f.tex) kill(t);
    for (const w of Object.values(this.words)) for (const b of w.buf) kill(b);
    for (const list of [this.probeRead, this.folkRead]) for (const r of list || []) kill(r.buf);
    kill(this.shiftUBO);
    // (the move's query set is neither, so it goes by name)
    this.moveQuery?.destroy(); this.moveQuery = null;
    // and the CPU side: the pieces kept of a world, a count of changes on its way, the work ahead, the map
    this.kept.clear(); this._keep = null; this._ahead = null; this.map = null;
  }

  // The current copy of a field once `steps` steps have been taken.
  view(name) { const f = this.fields[name]; return f.tex[f.curAt(this.steps, this.schedule)].view; }
  // Index into per-cycle resources (for drawing bind groups) for the present state.
  get phase() { return this.steps % CYCLE; }
  static get CYCLE() { return CYCLE; }
  viewAt(name, s, k = 0) { const f = this.fields[name]; return f.tex[f.curAt(s, k)].view; }
  static get SCHEDULES() { return SCHEDULES.length; }

  // world: { time, dt, brushes: Float32Array(8*12), wind:[x,z], gust, rain, sunDir, sea:{tide, swell, period, dir} }
  writeUniforms(world) {
    const u = this.ubo.data, m = this.map.meta;
    u[0] = world.dt; u[1] = world.time; u[2] = this.map.cell; u[3] = this.n;
    u[4] = m.seaLevel; u[5] = m.airTemp; u[6] = this.lapse; u[7] = this.steps;
    u[8] = world.wind[0]; u[9] = world.wind[1]; u[10] = world.gust || 0; u[11] = Number.isFinite(world.rain) ? world.rain : 0;
    u[12] = world.sunDir[0]; u[13] = world.sunDir[1]; u[14] = world.sunDir[2];
    u[16] = world.sea.tide; u[17] = world.sea.swell; u[18] = world.sea.period; u[19] = world.sea.dir;
    const cam = world.cam;
    u[20] = cam.x; u[21] = cam.y; u[22] = cam.z; u[24] = cam.dx; u[25] = cam.dy; u[26] = cam.dz;
    const fin = (x, d) => Number.isFinite(x) ? x : d;
    u[28] = fin(world.sky.cloudiness, 0); u[29] = fin(world.sky.humidity, 0); u[30] = fin(world.sky.rainCall, 0); u[31] = fin(world.sky.rainRadius, 90);
    u[32] = fin(world.sky.rainX, 0); u[33] = fin(world.sky.rainZ, 0);
    // the storms and the Water's wide rain (world.sky.storms, see Powers.storms): where each calls rain down, and how
    // much (its rain, field 10), and what falls straight down besides (world.sky.falls, m/s). Its call is no narrower
    // than the air's columns can hold (one and a half of them: the nearest column is then inside its full inner half,
    // so the smallest storm rains too, over a hundred metres or so); a fall spread wider so is thinned to match, so
    // that as much water comes down as was asked for
    const sts = world.sky.storms, fl = world.sky.falls, rmin = 1.5 * this._fieldCell(this.fields.C);
    for (let i = 0; i < STORM_SLOTS; i++) {
      // (a slot whose place, size or rain is not a number is left off: one such number in these uniforms makes every
      // cell of the sky not a number, through areaOf; a fall that is not a number falls as none)
      const o = SIM_STORMS + i * 4, j = i * STORM_FLOATS, on = sts && sts.length >= j + STORM_FLOATS && sts[j + 3] > 0
        && Number.isFinite(sts[j]) && Number.isFinite(sts[j + 1]) && Number.isFinite(sts[j + 2]) && Number.isFinite(sts[j + 10]);
      const r = on ? Math.max(sts[j + 2], 0) : 0, rr = Math.max(r, rmin), fi = on && fl ? fl[i] : 0;
      u[o] = on ? sts[j] : 0; u[o + 1] = on ? sts[j + 1] : 0; u[o + 2] = rr; u[o + 3] = on ? sts[j + 10] : 0;
      u[SIM_FALLS + i] = Number.isFinite(fi) ? fi * (r / rr) * (r / rr) : 0;
    }
    // the fine window keeps the player in its middle
    const pl = world.player;
    this.finePrev[0] = this.fineOrigin[0]; this.finePrev[1] = this.fineOrigin[1];
    this.fineOrigin[0] = Math.floor(pl.x / FINE_CELL) - FINE_N / 2; this.fineOrigin[1] = Math.floor(pl.z / FINE_CELL) - FINE_N / 2;
    if (this.steps === 0) { this.finePrev[0] = this.fineOrigin[0] + 2 * FINE_N; }       // first step: everything is new
    u[36] = this.fineOrigin[0]; u[37] = this.fineOrigin[1]; u[38] = this.finePrev[0]; u[39] = this.finePrev[1];
    u[40] = world.footX; u[41] = world.footZ; u[42] = world.footDown; u[43] = world.wade; u[44] = pl.onGround ? 1 : 0; u[45] = pl.speed;
    // for counting what the particles cover: the picture's size, and the gate on new big puffs
    u[23] = world.pxAt1m; u[27] = world.viewH; u[46] = this.particleGate; u[47] = world.viewW; u[34] = this.smallGate;
    u.set(cam.viewProj, SIM_HEAD + MAX_BRUSHES * 12 + 32);
    u.set(world.brushes, SIM_HEAD);
    const src = this.map.sources;
    for (let i = 0; i < 4; i++) {
      const o = SIM_HEAD + MAX_BRUSHES * 12 + i * 4, s = src[i];
      if (s) { u[o] = s.x; u[o + 1] = s.z; u[o + 2] = s.rate; u[o + 3] = s.radius; } else { u[o + 3] = 0; }
      u[SIM_EXTRA + 8 + i] = s && s.level ? s.level : 0;
    }
    u[SIM_EXTRA + 12] = world.shed === undefined ? 1 : world.shed;
    if (swarm && world.whirls) {
      const matches=whirlMotion(u,SIM_WHIRLS,world.whirls,SIM_SWEEP);
      if(grainMotion)this.powderClock?.match(matches,world.particleBall?.discontinuous);
    }
    if (world.whirls) u.set(world.whirls, SIM_WHIRLS);
    // the winds a power drives, picked out of the brushes (a wind sent one way; a fire's draft), and whether any
    // power is making gravity heavy (so that the stages need not look when none is)
    // (a stream's spare slot 6: 1 for a storm's gusts (a wind brush of mode 0.25): the cloud body does not let them
    // carry the clouds, notes/storm.md)
    const b = world.brushes, st = this.streams; let ns = 0, heavy = 0;
    for (let i = 0; i < MAX_BRUSHES; i++) {
      const k = i * 12, kind = b[k + 3], o = ns * 8;
      if (kind === 1 && b[k + 7] < 0.5 && b[k + 6] > 0 && ns < 4) { st[o] = b[k]; st[o + 1] = b[k + 1]; st[o + 2] = b[k + 2]; st[o + 3] = b[k + 6]; st[o + 4] = b[k + 4]; st[o + 5] = b[k + 5]; st[o + 6] = b[k + 7] === 0.25 ? 1 : 0; st[o+7]=casterSafe && world.castPulses?.[i-1]?.tag==='throwWind' ? 1 : 0; ns++; }
      else if (kind === 2 && (b[k + 4] !== 0 || b[k + 5] !== 0) && b[k + 6] > 0 && ns < 4) { st[o] = b[k]; st[o + 1] = b[k + 1]; st[o + 2] = b[k + 2] * 1.6; st[o + 3] = 13; st[o + 4] = b[k + 4]; st[o + 5] = b[k + 5]; st[o + 6] = 0; st[o+7]=0; ns++; }
      else if (kind === 4 && ((b[k + 7] > 0.5 && b[k + 7] < 1.5) || (b[k + 7] > 2.5 && b[k + 11] > 0)) && b[k + 6] > 0) heavy = 1;
    }
    for (let i = ns; i < 4; i++) st[i * 8 + 3] = 0;
    // (a power is changing gravity somewhere: any gravity brush, or the black hole)
    // (2 while a gather is among them: its inward wind, its lifted middle and its drag on what grows are looked
    // for only then; `drag`: one pulls hard enough to loosen plants, so the marks must be awake)
    let gravOn = world.hole && world.hole[3] > 0 ? 1 : 0, gather = 0, drag = 0;
    for (let i = 0; i < MAX_BRUSHES; i++) if (b[i * 12 + 3] === 4 && b[i * 12 + 6] > 0) { gravOn = 1; if (b[i * 12 + 7] > 1.5 && b[i * 12 + 7] < 2.5) { gather = 1; if (b[i * 12 + 6] > 25) drag = 1; } }
    u[15] = gather ? 2 : gravOn;
    // flags, so that the stages need not look for what is not there
    let light = 0; for (let i = 0; i < MAX_BRUSHES; i++) if (b[i * 12 + 3] === 4 && b[i * 12 + 7] > 2.5 && b[i * 12 + 11] < 0 && b[i * 12 + 6] > 0) light = 1;
    const wl = world.whirls;
    u[SIM_EXTRA + 13] = wl && (wl[3] > 0 || wl[7] > 0 || wl[11] > 0 || wl[15] > 0) ? 1 : 0; u[SIM_EXTRA + 14] = ns > 0 ? 1 : 0; u[SIM_EXTRA + 15] = light;
    u.set(st, SIM_STREAMS);
    if(localForces)powerReach(u,SIM_SPLASH+8,b,wl,st,world.hole);
    if(this.carryReady){
      const ball=world.particleBall?.data;
      if(ball)u.set(ball,SIM_CARRY);else u.fill(0,SIM_CARRY,SIM_CARRY+12);
      this.carryOn=!!(ball?.[3]>0 || wl?.[3]>0 || wl?.[15]>0);
    }
    if(columns)columnCover(u,SIM_LIVE-16,this.map,wl,st,b);
    u.set(this.flora, SIM_FLORA); u.set(this.flora2, SIM_FLORA + 4); u.set(this.flora3, SIM_FLORA + 8); u.set(this.flora4, SIM_FAR);
    // what came down into water just now (game/splash.js): the spray it throws up, the ring it sends out
    if (world.splashes) u.set(world.splashes.a, SIM_SPLASH); else u.fill(0, SIM_SPLASH, SIM_SPLASH + 8);
    // the mist: up to eight puffs (x, z, radius, how thick); a puff the lift has carried up no longer touches the ground
    const fg = world.fogs, fr = world.fogRise; let anyFog = 0;
    for (let i = 0; i < 8; i++) {
      const o = SIM_FOGS + i * 4, have = fg && fg.length >= i * 4 + 4;
      const rise = fr && fr.length > i ? fr[i] : 0, t = Math.min(1, Math.max(0, (rise - 4) / 6)), d = have ? fg[i * 4 + 3] * (1 - t * t * (3 - 2 * t)) : 0;
      u[o] = have ? fg[i * 4] : 0; u[o + 1] = have ? fg[i * 4 + 1] : 0; u[o + 2] = have ? fg[i * 4 + 2] : 0; u[o + 3] = d > 0 ? d : 0; if (d > 0) anyFog = 1;
    }
    // mist over a wide area: its banks, and the clearings in them (entries below nought), take the last slots before
    // any puff (a bank over the whole map matters more to the land than a puff; a puff put out here is still drawn)
    const fw = world.fogWide;
    if (fw) for (let j = 0, i = 7; j < fw.length / 4 && i >= 0; j++) {
      if (fw[j * 4 + 3] === 0) continue;
      const o = SIM_FOGS + i * 4; u[o] = fw[j * 4]; u[o + 1] = fw[j * 4 + 1]; u[o + 2] = fw[j * 4 + 2]; u[o + 3] = fw[j * 4 + 3]; anyFog = 1; i--;
    }
    // flags, so that the stages need not look for what is not there: time bent anywhere, a strike or a ring, bloom
    let mTime = 0, mStrike = 0, mBloom = 0, ring = 0, strongest = 0;
    let element=0,elementMask=0,fog=0,density=0;
    for (let i = 0; i < MAX_BRUSHES; i++) {
      const k = i * 12, kind = b[k + 3], strength = b[k + 6];
      if(wildPhysics){
        // Reuse unused probe lanes. In sandboxV2 pack an 8-bit bitmask of ALL
        // active elemental brushes so concurrent combo casts all drive 1M grains.
        const weight=u[SIM_FOGS+4*i+3];
        if(weight>density){density=weight;fog=i+1;}
        const elemHit=strength>0&&(kind===2||kind===3||kind===5||kind===6||kind===7||kind===9||(sandboxV2&&kind===4));
        if(elemHit){
          if(!element)element=i+1;
          elementMask|=(1<<i);
        }
      }
      if (strength <= 0) continue;
      if (kind === 16) mTime = 1; else if (kind === 6 || kind === 15) mStrike = 1; else if (kind === 9 && !mBloom) mBloom = i + 1;
      // Mark only Gravity's circular fronts. Negative fan values still
      // give the full circle in all world shaders. Keep this push out
      // of the persistent wind grid sampled by the caster after landing,
      // while still passing the ring to the independent grain pool.
      if (casterSafe && kind===15 && world.castPulses?.[i-1]?.tag==='gravityRing') {
        u[SIM_HEAD+k+11]=-1;
      }
      if (IMPACTS && kind === 15 && strength > strongest && b[k + 7] < b[k + 2] * 1.1 + 3.2) {
        ring = i + 1; strongest = strength;
      }
    }
    u[SIM_WORLD + 3] = ring;     // spare lane: one-based brush for the wind, zero when the last ring has passed
    u[SIM_MORE] = mTime; u[SIM_MORE + 1] = mStrike; u[SIM_MORE + 2] = mBloom; u[SIM_MORE + 3] = anyFog;
    // the two doorways of space: what lies or flows at the foot of the first (a disk of PORTAL_DISK x its half-width)
    // comes out at the foot of the second, a whole number of cells away; and the doorways' facings (for the
    // particles that fly through the oval)
    const pt = world.portals, cell = this.map.cell;
    if (pt && pt[3] > 0 && pt[7] > 0) {
      const di = Math.round((pt[4] - pt[0]) / cell), dj = Math.round((pt[5] - pt[1]) / cell);
      u[SIM_PORTAL] = pt[0]; u[SIM_PORTAL + 1] = pt[1]; u[SIM_PORTAL + 2] = pt[2] * PORTAL_DISK; u[SIM_PORTAL + 3] = di || dj ? Math.min(1, pt[3]) : 0;
      u[SIM_PORTAL + 4] = pt.length > 9 ? pt[8] : 0; u[SIM_PORTAL + 5] = pt.length > 9 ? pt[9] : 0; u[SIM_PORTAL + 6] = di; u[SIM_PORTAL + 7] = dj;
    } else { for (let i = 0; i < 8; i++) u[SIM_PORTAL + i] = 0; }
    // how far the waves and the wind have travelled (summed by the game a frame at a time)
    if (this.worldPos) { u[SIM_WORLD] = this.worldPos[0]; u[SIM_WORLD + 1] = this.worldPos[1]; u[SIM_WORLD + 2] = this.worldPos[2]; }
    const dr = world.drift; u[SIM_DRIFT] = dr ? dr[0] : 0; u[SIM_DRIFT + 1] = dr ? dr[1] : 0; u[SIM_DRIFT + 2] = dr ? dr[2] : 0; u[SIM_DRIFT + 3] = dr ? dr[3] : 0;
    u[35] = heavy;
    if (world.hole) u.set(world.hole, SIM_EXTRA);
    const po = SIM_HEAD + MAX_BRUSHES * 12 + 16;
    for (let i = 0; i < PROBES; i++) { u[po + i * 4] = this.probePoints[i * 2]; u[po + i * 4 + 1] = this.probePoints[i * 2 + 1]; }
    // Probe positions use xy only. Reuse the spare zw lanes for wind/grain inputs.
    u[po+2]=squallWeight(world);
    const anyForce=!!(elementMask||ring||(world.hole&&world.hole[3]>0)||(world.splashes?.a?.[2]>0.05));
    if(sandboxV2){
      u[po+3]=anyForce?1:0;
      // Mirror driftGrain's spawn sources. Keep the whole bank active
      // through every held, drifting and thrown state of the ball.
      this.powderSource=anyForce || u[SIM_CARRY+3]>0 ||
        Math.max(u[SIM_WHIRLS+3],u[SIM_WHIRLS+7],u[SIM_WHIRLS+11],u[SIM_WHIRLS+15])>1;
      u[po+6]=elementMask;
      u[po+7]=fog;
      // The four banks refresh on separate frames. Ease the rank threshold
      // through the outer grains instead of cutting every bank in half.
      const step = 1.05 * Math.min(.05, Math.max(0, world.dt));
      const scale = this.powderScale ?? 1;
      this.powderScale = scale + Math.min(step, Math.max(-step, (this.powderDrawScale ?? 1) - scale));
      u[po+10]=Math.max(1024,Math.round(BANK_DRAW_CAP*this.powderScale));
    }else if(wildPhysics){u[po+6]=element;u[po+7]=fog;}
    u[po+11]=pl.flying?Math.max(0,1-(pl.altitude||0)/14)*Math.min(1,.16+(pl.airSpeed||0)/30):0;
    u[po+14]=pl.vx||0;u[po+15]=pl.vz||0;
    // tiles at rest (see REST in wgsl/sim.js): may the water stages skip dry tiles this step, may the ground state
    // leave the marks alone? Not while a stage of theirs is switched off, nor for two runs after a wake; the water
    // not while time is bent, a portal is open, a bolt or a ring of force or a lift acts anywhere (those are rare and
    // short: every tile is then worked in full); the marks not while any power that makes them acts (the water power now
    // cuts bare ground where its flood runs fast: the marks wake while a water brush is held).
    const off = this.off, restOk = this._rest && !(off.size && (off.has('water flux') || off.has('water depth') || off.has('sand and snow') || off.has('ground state')));
    let anyWater = 0, anyIce = 0;
    for (let i = 0; i < MAX_BRUSHES; i++) { if (b[i * 12 + 3] === 3) anyWater = 1; else if (b[i * 12 + 3] === 5) anyIce = 2; }
    const calm = !mTime && !mStrike && !light && !(u[SIM_PORTAL + 3] > 0);
    const marks = heavy || light || drag || mStrike || mBloom || mTime || u[SIM_EXTRA + 3] > 0 || anyWater === 1;
    this._marksNow = marks;
    u[SIM_REST] = restOk && calm && this.wakeRuns['water depth'] === 0 ? 1 : 0;
    u[SIM_REST + 1] = restOk && this.wakeRuns['water flux'] === 0 ? 1 : 0;
    u[SIM_REST + 2] = restOk && !marks && this.marksQuiet >= 2 ? 1 : 0;
    u[SIM_REST + 3] = anyWater + anyIce;
    this.powderClock?.write(u,SIM_POWDER,this.steps,world.dt,SIM_CARRY+8,SIM_SWEEP);
    this.device.queue.writeBuffer(this.ubo, 0, u, 0, SIM_LIVE);
  }

  // The trial of a stage's two forms (see alts): each run's time from the frame's stopwatch goes to the form that ran
  // (the stopwatch's note says which); once each form has ALT_RUNS, the one with the smaller middle time is kept, the
  // written-out one only if it saves at least a tenth. They take turns run by run, so a GPU clocking up or down
  // weighs on both alike. (While the game loads the clock is held at full by the calibration's burst of load.)
  _altRead(timer) {
    let decided = false;
    for (const [name, t] of this.alts) {
      if (t.use || !timer.ranDone[t.slot] || !(timer.ms[t.slot] > 0)) continue;
      (timer.noteDone & t.bit ? t.b : t.a).push(timer.ms[t.slot]);
      if (t.a.length >= ALT_RUNS && t.b.length >= ALT_RUNS) {
        t.ma = median(t.a); t.mb = median(t.b); t.use = t.mb < t.ma * 0.9 ? 'b' : 'a'; t.why = 'timed';
        decided = true;
        console.info(`sim: ${name}: a run with the loop ${t.ma.toFixed(2)} ms, written out ${t.mb.toFixed(2)} ms; kept: ${t.use === 'b' ? 'written out' : 'the loop'}`);
      }
    }
    if (decided && this.onAltsDone) {
      const out = {};
      for (const [name, t] of this.alts) { if (!t.use) return; out[name] = t.use; }
      const cb = this.onAltsDone; this.onAltsDone = null;
      cb(out);
    }
  }
  // For the benchmark's report: which form of each such stage runs, and why.
  altText() {
    if (!this.alts.size) return 'shader forms: one each';
    return 'shader forms: ' + [...this.alts].map(([name, t]) => name + ' ' + (t.use === 'b' ? 'loop written out' : t.use === 'a' ? 'loop' : 'loop (not timed yet)') +
      (t.why === 'timed' ? ` (a run: loop ${t.ma.toFixed(2)} ms, written out ${t.mb.toFixed(2)} ms, as timed while loading)` : t.why ? ` (${t.why})` : '')).join('; ');
  }

  // Adds one step of the simulation to the frame's commands. Each stage is its own compute pass (a compute pass
  // costs nothing by itself, and this way the GPU can time each stage): timer.compute(i) gives its descriptor.
  step(enc, world, timer = null) {
    const s = this.steps, c = s % CYCLE;
    // a change of schedule takes over where every schedule agrees which copy of each field is current
    if (this.wantSchedule !== this.schedule && c === 0 && this.sets[this.wantSchedule]) { this.schedule = this.wantSchedule; this.stages = this.sets[this.schedule]; this.wake(); }
    // the stages that rest must work in full after the fields were changed from outside them (see wake): when a
    // stage of theirs was switched on or off, the window moved, or a piece of the world was restored
    const off = this.off;
    const seen = (off.size && (off.has('water flux') ? 1 : 0) + (off.has('water depth') ? 2 : 0) + (off.has('sand and snow') ? 4 : 0) + (off.has('ground state') ? 8 : 0))
      + 16 * ((this.coverGen || 0) + 4096 * (this.restored || 0));
    if (seen !== this._restSeen) { this._restSeen = seen; this.wake(); }
    this.writeUniforms(world);
    if (timer && this.alts.size && timer.frame !== this._altFrame) { this._altFrame = timer.frame; this._altRead(timer); }
    const k = this.schedule;
    let n = 0;
    for (let i = 0; i < this.stages.length; i++) {
      const st = this.stages[i];
      if (!st.slabs && s % st.period !== st.phase) continue;
      // flowers: nothing to do on a map that grows none, nor one by one when none are near
      if ((st.name === 'flowers' && !this.hasFlowers) || (st.name === 'flowers near' && !(this.hasFlowers && this.floraOn)) || (st.name === 'giants near' && !(this.hasFlowers && this.giantsOn)) || (st.name === 'grass near' && !(this.hasGrass && this.grassOn)) || (st.name === 'grass ring 0' && !(this.hasGrass && this.farOn[0])) || (st.name === 'grass ring 1' && !(this.hasGrass && this.farOn[1])) || (st.name === 'folk probe' && !this.folkN)) continue;
      if (this.off.has(st.name)) {
        // A stage that is switched off still has to hand its fields on unchanged, or they would flicker between copies.
        for (const o of st.outputs) enc.copyTextureToTexture({ texture: o.old(s, k) }, { texture: o.target(s, k) }, o.dims);
        for (const w of st.words) enc.copyBufferToBuffer(w.old(s, k), 0, w.target(s, k), 0, w.bytes);
        continue;
      }
      // (the runs a stage that rests has worked; see wake)
      const tl = this._tiles, u = this.ubo.data;
      if (st.name === 'water depth') { tl.waterRuns++; if (u[SIM_REST] === 0) tl.waterFull++; }
      if (st.name === 'water depth' || st.name === 'water flux') { if (this.wakeRuns[st.name] > 0) this.wakeRuns[st.name]--; }
      else if (st.name === 'ground state') { tl.groundRuns++; if (u[SIM_REST + 2] === 1) tl.marksRested++; this.marksQuiet = this._marksNow ? 0 : Math.min(this.marksQuiet + 1, 1000); }
      if (st.name === 'particles') {
        clearCounts(enc,this.censusBuf,s);
        this.particleBudget.retire(enc, this.particleBuf);
        if(this.powderDrawBuf && this.powderPipeline){
          enc.clearBuffer(this.powderDrawBuf, 4*(s%BANKS)*BANK_DRAW_STRIDE, 4);
        }
        if (!st.pipeline) continue;
      }
      if (st.name === 'folk probe') { this.folkPoints[0] = this.folkN; this.device.queue.writeBuffer(this.folkIn, 0, this.folkPoints, 0, (this.folkN + 1) * 4); }
      const pass = enc.beginComputePass(timer ? timer.compute(i) : undefined);
      if (!n && this.bedDirty) this._applyBed(pass);
      pass.setBindGroup(0, this.bgU);
      // (a stage with two forms: on trial they take turns on the frames the stopwatch times; then the one kept)
      const alt = st.pipelineB ? this.alts.get(st.name) : null;
      let useB = false;
      if (alt) {
        useB = alt.use ? alt.use === 'b' : !!timer && alt.next === 'b';
        if (!alt.use && timer) alt.next = alt.next === 'a' ? 'b' : 'a';
        if (timer && useB) timer.note |= alt.bit;
      }
      pass.setPipeline(useB ? st.pipelineB : st.pipeline); pass.setBindGroup(1, st.groups[c]);
      if (st.name === 'particles') {
        const groups = Math.ceil(this.particleBudget.active / 64);
        if(st.carry && this.carryOn){
          pass.setPipeline(st.carry);
          pass.dispatchWorkgroups(groups);
          pass.setPipeline(st.pipeline);
        }
        pass.dispatchWorkgroups(groups);
        if (st.spawn) { pass.setPipeline(st.spawn); pass.dispatchWorkgroups(groups); }
        if(this.powderPipeline){
          if(sandboxV2 && this.powderDrawBuf){
            this.powderTime=DRIFT_TIME;
            this.clearPowder=false;
            pass.setPipeline(this.powderPipeline);
            const u=this.ubo.data;
            pass.dispatchWorkgroups(this.powderClock.dispatchGroups(s,this.powderSource,u[SIM_MORE]>0,u[SIM_POWDER+3]));
          }else{
            const wasActive=this.powderTime>0;
            this.powderTime=this.carryOn?DRIFT_TIME:Math.max(0,this.powderTime-world.dt);
            this.clearPowder=wasActive && this.powderTime===0;
            if(RESIDENT || this.powderTime>0){
              pass.setPipeline(this.powderPipeline);
              pass.dispatchWorkgroups(Math.ceil((this.powderTime>0?BANK_SIZE:RESIDENT)/64));
            }
          }
        }
      }
      else if (st.name === 'flowers near') pass.dispatchWorkgroups(FLORA_GRID / 8, FLORA_GRID / 8, 1);
      else if (st.name === 'giants near') pass.dispatchWorkgroups(GIANT_GRID / 8, GIANT_GRID / 8, 1);
      else if (st.name === 'grass near') pass.dispatchWorkgroups(GRASS_GRID / 8, GRASS_GRID / 8, 1);
      else if (st.name === 'grass ring 0') pass.dispatchWorkgroups(GRASS_FAR[0].grid / 8, GRASS_FAR[0].grid / 8, 1);
      else if (st.name === 'grass ring 1') pass.dispatchWorkgroups(GRASS_FAR[1].grid / 8, GRASS_FAR[1].grid / 8, 1);
      else pass.dispatchWorkgroups(st.dispatch[0], st.dispatch[1], st.dispatch[2]);
      pass.end(); n++;
      // Clear once on expiry, including grains slowed by a time power.
      // Otherwise the next cast could wake a suspended, distant field.
      if(this.clearPowder){
        for(let n=0;n<BANKS;n++)enc.clearBuffer(this.particleBuf,(BASE_POOL+n*BANK_SIZE+RESIDENT)*32,(BANK_SIZE-RESIDENT)*32);
        enc.clearBuffer(this.censusBuf,128,(CENSUS_SLOTS-32)*4);
        this.clearPowder=false;
      }
    }
    this.steps++;
    // hand the probe results to a free read-back buffer
    this._pending = null;
    for (const r of this.probeRead) if (!r.busy) {
      enc.copyBufferToBuffer(this.probeBuf, 0, r.buf, 0, this.probeBytes);
      enc.copyBufferToBuffer(this.censusBuf, 0, r.buf, this.probeBytes, CENSUS_SLOTS * 4);
      r.x = this.probePoints[0]; r.z = this.probePoints[1];
      r.cards=false; this._pending = r; break;
    }
    // what the people and animals asked about, to a free read-back buffer
    this._folkPending = null;
    if (this.folkN && !this.off.has('folk probe')) for (const r of this.folkRead) if (!r.busy) {
      enc.copyBufferToBuffer(this.folkOut, 0, r.buf, 0, this.folkN * FOLK_OUT * 16);
      r.n = this.folkN; r.seq = ++this.folkSeq; r.gen = this.folkGen; this._folkPending = r; break;
    }
    // every 2 s at most: the tile words of the water, to count how many tiles rest (tileCensus)
    const tr = this.censusRead;
    const now = performance.now();
    if (tr && now - tr.at >= 2000 && s >= 8 && !tr.busy && !tr.pending) {
      enc.copyBufferToBuffer(this.words.water.after(s, k), 0, tr.buf, 0, this.words.water.bytes);
      tr.pending = true; tr.at = now;
    }
    // about twice a second: what lies on the ground, for the camera and the aim
    const cr = this.coverRead;
    if (s % 16 === 3 && !cr.busy && !this.off.has('cover')) {
      const f = this.fields.cover;
      enc.copyTextureToBuffer({ texture: f.after(s, k) }, { buffer: cr.buf, bytesPerRow: f.n * 8 }, [f.n, f.n]);
      cr.pending = true; cr.gen = this.coverGen || 0;
    }
    return n;
  }

  // Kind zero never represents a live particle. Reuse those two slots
  // in this frame's pending readback for the indirect count and coverage.
  countGrains(enc,ids) {
    const r=this._pending;
    if (!r) return;
    enc.copyBufferToBuffer(ids,4,r.buf,this.probeBytes,4);
    enc.copyBufferToBuffer(ids,16,r.buf,this.probeBytes+64,4);
    if(dense){
      // Preserve the simulation's carry count. The companion count
      // above replaces it in the normal, pre-existing readback layout.
      const tail=this.probeBytes+CENSUS_SLOTS*4;
      enc.copyBufferToBuffer(ids,4*(CARD_COMMAND+1),r.buf,tail,16);
      enc.copyBufferToBuffer(this.censusBuf,0,r.buf,tail+4,4);
      if(swarm)enc.copyBufferToBuffer(ids,ids.size-4,r.buf,tail+8,4);
      r.cards=true;
    }
  }

  // Start the probe reads after the frame has been submitted.
  afterSubmit() {
    const tr = this.censusRead;
    if (tr && tr.pending) {
      tr.pending = false; tr.busy = true;
      tr.buf.mapAsync(GPUMapMode.READ).then(() => {
        const w = new Uint32Array(tr.buf.getMappedRange()), all = w.length; let dry = 0;
        for (let i = 0; i < all; i++) if (w[i] & 8) dry++;
        tr.buf.unmap(); tr.busy = false;
        const tl = this._tiles; tl.waterDry = dry; tl.waterTiles = all;
        tl.looks++; this._drySum += dry / all; tl.dryShare = this._drySum / tl.looks;
      }, () => { tr.busy = false; });
    }
    const cr = this.coverRead;
    if (cr.pending) {
      cr.pending = false; cr.busy = true;
      cr.buf.mapAsync(GPUMapMode.READ).then(() => {
        const src = new Uint16Array(cr.buf.getMappedRange()), t = Sim.halfTable, a = this.cover, b = this.coverWater, w = this.coverWind;
        // (read before the window last moved: about somewhere else)
        if (cr.gen === (this.coverGen || 0)) {
          for (let k = 0; k < a.length; k++) { a[k] = t[src[k * 4]]; b[k] = t[src[k * 4 + 1]]; w[k * 2] = t[src[k * 4 + 2]]; w[k * 2 + 1] = t[src[k * 4 + 3]]; }
          this.coverFresh = true;
        }
        cr.buf.unmap(); cr.busy = false;
      }, () => { cr.busy = false; });
    }
    const fr = this._folkPending;
    if (fr) {
      this._folkPending = null; fr.busy = true;
      fr.buf.mapAsync(GPUMapMode.READ, 0, fr.n * FOLK_OUT * 16).then(() => {
        // (answers asked before the window last moved are about somewhere else: let them pass)
        if (fr.gen === this.folkGen && fr.seq > this.folkGot) { this.folkData.set(new Float32Array(fr.buf.getMappedRange(0, fr.n * FOLK_OUT * 16))); this.folkGot = fr.seq; }
        fr.buf.unmap(); fr.busy = false;
      }, () => { fr.busy = false; });
    }
    const r = this._pending; if (!r) return;
    this._pending = null; r.busy = true;
    r.buf.mapAsync(GPUMapMode.READ).then(() => {
      const range = r.buf.getMappedRange();
      this.probe.set(new Float32Array(range, 0, this.probeBytes / 4));
      this.probeX = r.x; this.probeZ = r.z;
      const c = this.census; c.set(new Uint32Array(range, this.probeBytes, c.length));
      if(this.powderPipeline){
        let alive=0,bound=0,moving=0;
        for(let i=32;i<32+2*BANKS;i+=2){alive+=c[i];bound+=c[i+1];}
        for(let i=32+2*BANKS;i<CENSUS_SLOTS;i++)moving+=c[i];
        this.powderMoving=moving;
        this.powderMovingPeak=Math.max(this.powderMovingPeak,moving);
        this.powderHeld=bound;
        this.powderAlive=alive;
        this.powderPeak=Math.max(this.powderPeak,alive);
        this.powderBound=Math.max(this.powderBound,bound);
      }
      r.buf.unmap(); r.busy = false;
      // after a jump to another place, the answers still on their way are about the old one: let them pass
      if (this.probeHold > 0) this.probeHold--; else this.probeReady = true;
      // See-through layers, counted: all particle cards together, and the big soft puffs (spray, flame, smoke, steam).
      let all = 0; for (let k = 16; k < 31; k++) all += c[k];
      if(dense && r.cards){
        this.drawnCards=c[CENSUS_SLOTS];
        this.peakCarried=Math.max(this.peakCarried,c[CENSUS_SLOTS+1]);
        this.peakDrawn=Math.max(this.peakDrawn,this.drawnCards);
        if(swarm)this.peakTufts=Math.max(this.peakTufts,c[CENSUS_SLOTS+2]);
        // Use the projected sizes after culling and overlap limits.
        all=c[16]+c[CENSUS_SLOTS+3]/16;
      }
      this.seeThrough = all / 65536; this.puffs = (c[22] + c[24] + c[25] + c[26]) / 65536;
      // ... and capped: new puffs are born freely up to one screen's worth, and not at all from two and a half.
      this.particleGate = Math.max(0, Math.min(1, (2.2 - this.puffs) / 1.4));
      this.smallGate = Math.max(0, Math.min(1, (5 - (this.seeThrough - this.puffs)) / 2));
    }, () => { r.busy = false; });
  }

  // The wind at a spot as the simulation last reported it (about half a second old), m/s along x and z.
  // (out: an array of two to write into, so that callers every frame make no garbage)
  windAt(x, z, out = [0, 0]) {
    const nw = this.coverN, c = this.map.cell * (this.n / nw), w = this.coverWind;
    const i = Math.max(0, Math.min(nw - 1, Math.floor(x / c))), j = Math.max(0, Math.min(nw - 1, Math.floor(z / c))), k = (j * nw + i) * 2;
    if (this.coverFresh) { out[0] = w[k]; out[1] = w[k + 1]; } else { out[0] = this.map.meta.wind[0]; out[1] = this.map.meta.wind[1]; }
    return out;
  }

  // Lays fuel over the floors of houses (so that fire takes them): rects of cells [i0, j0, wide, deep, fuel], each
  // at most 8 x 8 cells, at most 64 at a time. Never lowers what is there.
  addFuel(rects) {
    const { device } = this; if (!rects.length) return;
    const n = this.n, list = rects.slice(0, 64), enc = device.createCommandEncoder({ label: 'house fuel' });
    // the fuel (and dry timber) into S; the snow off the house's ground in L
    for (const [field, atlas, buffer, which] of [[this.fields.S, this.fuelTex, this.fuelBuf, 0], [this.fields.L, this.fuelTexL, this.fuelBufL, 1]]) {
      const cur = field.tex[field.curAt(this.steps, this.schedule)], data = new Float32Array(list.length * 8);
      list.forEach((r, k) => {
        const i0 = Math.max(0, Math.min(n - 1, r[0] | 0)), j0 = Math.max(0, Math.min(n - 1, r[1] | 0));
        const w = Math.max(1, Math.min(8, r[2] | 0, n - i0)), h = Math.max(1, Math.min(8, r[3] | 0, n - j0));
        data.set([i0, j0, w, h, r[4], which, 0, 0], k * 8);
        enc.copyTextureToTexture({ texture: cur, origin: [i0, j0, 0] }, { texture: atlas, origin: [(k % 8) * 8, (k >> 3) * 8, 0] }, [w, h, 1]);
      });
      device.queue.writeBuffer(buffer, 0, data);
      const bg = bindGroup(device, 'house fuel', this.fuelLay, [atlas.createView(), cur.createView(), buffer]);
      const pass = enc.beginComputePass(); pass.setPipeline(this.fuelPipe); pass.setBindGroup(0, bg); pass.dispatchWorkgroups(list.length); pass.end();
    }
    device.queue.submit([enc.finish()]);
    this.wake?.();
  }

  // The player was moved somewhere else at a stroke: ask about the new spot, and distrust the answers already on their way.
  jumpTo(x, z) { for (let i = 0; i < PROBES; i++) { this.probePoints[i * 2] = x; this.probePoints[i * 2 + 1] = z; } this.probeReady = false; this.probeHold = 3; }

  // The village's ground rows near the eye, for the small flowers and the grass (look-5): from rows (engine.folk.ground,
  // GROUND_FLOATS = 8 per row, in window coordinates, n of them) the nearest 64 whose rectangle comes within
  // VROW_REACH m of the eye (camX, camZ), nearest first, uploaded to this.villageRows. on false: none (count 0).
  // (No garbage: the pick and the upload use arrays made once; the rows are uploaded only when they differ from the
  // last upload, so an unchanged list, empty or not, costs no writeBuffer.)
  // (VROWS is V_ROWS in wgsl/sim.js; VROW_REACH covers the grass's square, which reaches about 72 m ahead of the eye)
  // While the grass's far rings are drawn the rows are taken from as far as those reach (VROW_FAR), still the nearest
  // 64 and nearest first; the header's first number is then how many lie within VROW_REACH (all that the stages near
  // the eye go through, as before), its second how many there are in all (for the rings).
  static VROWS = 64;
  static VROW_REACH = 75;
  static VROW_FAR = 225;
  setVillageRows(rows, n, camX, camZ, on) {
    const VROWS = Sim.VROWS, NEAR2 = Sim.VROW_REACH * Sim.VROW_REACH, VROW_REACH = this.farOn[0] || this.farOn[1] ? Sim.VROW_FAR : Sim.VROW_REACH, pick = this._vrPick, dist = this._vrDist, out = this._vr;
    let k = 0;
    if (on && rows) for (let i = 0, m = Math.min(n | 0, (rows.length / 8) | 0); i < m; i++) {
      const o = i * 8, dx = camX - rows[o], dz = camZ - rows[o + 1], far = VROW_REACH + rows[o + 4] + rows[o + 5];
      if (dx > far || dx < -far || dz > far || dz < -far) continue;       // (most rows: villages afar, no trig)
      const c = Math.cos(rows[o + 2]), s = Math.sin(rows[o + 2]);
      // (how far the eye is from the rectangle, in its own frame: along its yaw, across)
      const a = Math.max(0, Math.abs(c * dx + s * dz) - rows[o + 4]), b = Math.max(0, Math.abs(c * dz - s * dx) - rows[o + 5]);
      const d = a * a + b * b;
      if (d > VROW_REACH * VROW_REACH || (k === VROWS && d >= dist[k - 1])) continue;
      let j = k < VROWS ? k++ : k - 1;
      while (j > 0 && dist[j - 1] > d) { dist[j] = dist[j - 1]; pick[j] = pick[j - 1]; j--; }
      dist[j] = d; pick[j] = i;
    }
    if (k === 0 && this.villageRowsN === 0) return;
    let kNear = 0; while (kNear < k && dist[kNear] <= NEAR2) kNear++;
    out[0] = kNear; out[1] = k; out[2] = 0; out[3] = 0;
    for (let j = 0; j < k; j++) { const o = pick[j] * 8; for (let f = 0; f < 8; f++) out[4 + j * 8 + f] = rows[o + f]; }
    // (the rows change only when the window moves, villages come and go or fade: upload only then)
    const last = this._vrLast, len = 4 + k * 8;
    let same = k === this.villageRowsN;
    for (let f = 0; same && f < len; f++) same = out[f] === last[f];
    if (same) return;
    last.set(out.subarray(0, len));
    this.device.queue.writeBuffer(this.villageRows, 0, out, 0, len);
    this.villageRowsN = k; this.villageRowsWrites++;
  }

  // One-off setup for the macro view. R32, two rows aligned to 256 bytes.
  async vertexHeight(x,z){
    const f=this.fields.H,buffer=this.device.createBuffer({size:512,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    try{
      const cmd=this.device.createCommandEncoder();
      cmd.copyTextureToBuffer({texture:f.tex[f.curAt(this.steps,this.schedule)],origin:[x-1,z-1,0]},
        {buffer,bytesPerRow:256},[2,2]);
      this.device.queue.submit([cmd.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const q=new Float32Array(buffer.getMappedRange());
      return .25*(q[0]+q[1]+q[64]+q[65]);
    }finally{buffer.destroy();}
  }

  // Reads a whole field back to the CPU as plain numbers (for tests; never during play).
  // Returns { data: Float32Array, ch: numbers per cell }.
  async read(name) {
    const f = this.fields[name]; const n = f.n; const bytes = BYTES[f.format];
    if (f.depth > 1) throw new Error('read() is for flat fields');
    const buf = this.device.createBuffer({ size: n * n * bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = this.device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: f.tex[f.curAt(this.steps, this.schedule)] }, { buffer: buf, bytesPerRow: n * bytes }, [n, n]);
    this.device.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    let data;
    if (f.format === R32) data = new Float32Array(buf.getMappedRange().slice(0));
    else { const src = new Uint16Array(buf.getMappedRange()), t = Sim.halfTable; data = new Float32Array(src.length); for (let i = 0; i < src.length; i++) data[i] = t[src[i]]; }
    buf.unmap(); buf.destroy();
    return { data, ch: f.format === R32 ? 1 : 4 };
  }
}
