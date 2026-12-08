// The Sword's cuts on the GPU (tools/workflows/sword/DESIGN.md 3.5, 3.6, 3.8, 10): the carve pass that writes the
// simulation's fields under each cut, and the faces that draw every cut exactly (walls, floors, end caps, level caps
// and walls, the lids and liners that close the opening for the land).
//
// Records come from the Sword (scene.world.sword: records, count, gen, mitre, events, nEvents, clock, warm; see
// src/game/sword.js and tools/workflows/r5-prompts/sword-common.txt). Everything is made in load(); a frame
// creates nothing, compiles nothing and makes no garbage. With no records and no events nothing runs.
import { uniformBuffer, L, layout, bindGroup, computePipeline, renderPipeline } from './util.js';
import { Sim } from './sim.js';
import { CUT_GROUND, CUT_STATE, facesCode, FACE_VERTS, LID_VERTS } from './wgsl/cuts.js';
import { REC, MAX_RECORDS, EV, K_LINE, K_LEVEL, K_SHAFT, K_VOID, F_INFINITE, F_RAY, F_PENDING, F_FOLDED, F_RELEASED, F_SEAM, F_JOIN_A, F_JOIN_B,
  E_CUT, E_RELEASE, R_X0, R_Z0, R_X1, R_Z1, R_HALF, R_DEPTH, R_Y, R_KIND, R_FLAGS, R_BORN, R_HOLD, R_A0, R_A1, R_ID,
  V_TYPE, V_REC, V_KIND, V_REALM, V_X0, V_Z0, V_X1, V_Z1, V_HALF, V_DEPTH, V_Y, V_A0, V_A1, V_FLAGS, taperAt } from '../game/sword.js';

export const MAX_RULES = 64, MAX_TILES = 4096, MAX_PIECES = 4096;
const CARVE_HALF = 6.5, CORE_IN = 4.25, BAND = 1.6, LEVEL_PAD = 2.2;
const PIECE_MAX_M = 192;            // a rect's piece of a segment, m (64 cells)
const ROW_CELLS = 64, ROW_WIDE = 512;
const Q_RULES = 1024, Q_RECTS = 16384, FRAME_RECTS = 256;
const CAP_TILE = 64;                // a level cap's tile, m
// piece kinds (pieceBuf [0].w, the low byte; bit 8: drawn as a hairline)
export const P_LINE = 0, P_SHAFT = 1, P_CAP = 2, P_ARC = 3, P_EDGE = 4, P_WARM = 7, P_HAIR = 256;
// The faces are drawn by groups of piece kinds, each group its own pair of pipelines (colour, lid), so that a
// pipeline a phone's driver refuses loses only its own kind: lines, shafts, a level cut's cap, arcs and edges.
const GROUPS = ['L', 'S', 'CA'];
const groupOf = kind => kind === P_LINE ? 0 : kind === P_SHAFT ? 1 : kind === P_WARM ? -1 : 2;
const FIELDS_G = ['E', 'G', 'H', 'L'], FIELDS_S = ['S', 'X', 'V', 'F'];
const READS = ['H', 'G', 'E', 'L', 'V', 'S', 'X', 'D', 'F'], FIELDS_ALL = [...FIELDS_G, ...FIELDS_S];

export class Cuts {
  constructor(engine) {
    this.engine = engine; this.device = engine.device; this.sim = engine.sim; this.map = engine.map;
    this.n = this.map.n; this.cell = this.map.cell; this.size = this.n * this.cell;
    this.tilesN = this.n >> 3;
    // ---- the carve queue (window metres; moved by shift): rules in a ring, each with its rects in a ring
    this.qRule = new Float32Array(Q_RULES * 16); this.qRs = new Int32Array(Q_RULES); this.qRe = new Int32Array(Q_RULES);
    this.qHead = 0; this.qCount = 0;
    this.qRect = new Float32Array(Q_RECTS * 4); this.rHead = 0; this.rTail = 0;      // rects [rHead, rTail) live
    // ---- this frame's tiles: a 64-bit mask per window tile, the touched list, and the buffers' data
    this.maskLo = new Uint32Array(this.tilesN * this.tilesN); this.maskHi = new Uint32Array(this.tilesN * this.tilesN);
    this.touched = new Int32Array(MAX_TILES);
    this.tileData = new Uint32Array(MAX_TILES * 4);
    this.ruleData = new Float32Array(257 * 4);
    this.frameRects = new Float32Array(FRAME_RECTS * 4);     // the cell rects taken this frame (i0, j0, w, h), copied back
    // ---- after a window move: the incoming strips (window m) and the pieces restored from kept data (cell i0, j0, at)
    this.strips = new Float32Array(16); this.nStrips = 0;
    this.kept = new Float64Array(3 * 256); this.nKept = 0;
    this.folded = new Float64Array(MAX_RECORDS); this.nFolded = 0;   // ids of records already folded into the fields
    this.lastGen = -1;
    this.relNow = new Float64Array(16); this.nRelNow = 0;     // ids of the records released in this frame's events
    this._src = { texture: null, origin: { x: 0, y: 0, z: 0 } }; this._dst = { texture: null, origin: { x: 0, y: 0, z: 0 } }; this._size = [8, 8, 1];
    // ---- the faces: pieces, built on the CPU when the eye or the records change
    this.pieces = new Float32Array(MAX_PIECES * 8); this.nPieces = 0;
    this.eye = new Float64Array(6); this.eye[0] = 1e30;
    this.planes = new Float32Array(20);
    this.facesGen = -1; this.facesDetail = -1; this.count = 0;
    this.capMax = null;                       // the highest built ground in each 64 m tile of the window
    // the tiles one frame's carve may take (at most MAX_TILES): a rule bigger than that, such as a whole-window
    // Leveller, is spread over more frames. 2048: measured against the light and wind stages in the same frames
    // (115 x the phone's time on the software GPU), 4096 tiles of a Leveller came to about 2.4 ms on the phone, over
    // DESIGN.md 10's 2 ms; 2048 is about 1.2 ms a frame over eight frames. A whole-map line (about 1228) still takes one.
    this.frameTiles = 2048;
    this.stats = { carveFrames: 0, rules: 0, tiles: 0, rects: 0, pieces: 0, rebuilt: 0 };
  }

  async load(hdrFormat, depthState) {
    const { device, sim } = this;
    // ---- the carve pass
    this.tilesBuf = device.createBuffer({ label: 'cut tiles', size: MAX_TILES * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.rulesBuf = device.createBuffer({ label: 'cut rules', size: 257 * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const U = 'unfilterable-float';
    const head = [L.buf(0, 'c', true), L.ubo(1, 'c')];
    for (let i = 0; i < 10; i++) head.push(L.tex(2 + i, 'c', U));
    const fmt = name => sim.fields[name].format;
    const lG = layout(device, 'cut ground', [...head, ...FIELDS_G.map((f, i) => L.store(12 + i, fmt(f)))]);
    const lS = layout(device, 'cut state', [...head, ...FIELDS_S.map((f, i) => L.store(12 + i, fmt(f)))]);
    [this.pG, this.pS] = await Promise.all([computePipeline(device, 'cut ground', [lG], CUT_GROUND), computePipeline(device, 'cut state', [lS], CUT_STATE)]);
    // one bind group for each schedule and step of the cycle: the current copies read, the other copies written
    this.bgG = []; this.bgS = [];
    const other = (name, c, k) => { const f = sim.fields[name]; return f.tex[1 - f.curAt(c, k)].createView(); };
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) {
      const reads = [this.tilesBuf, this.rulesBuf, ...READS.map(f => sim.viewAt(f, c, k)), sim.tGround.view];
      this.bgG.push(bindGroup(device, `cut ground ${k}.${c}`, lG, [...reads, ...FIELDS_G.map(f => other(f, c, k))]));
      this.bgS.push(bindGroup(device, `cut state ${k}.${c}`, lS, [...reads, ...FIELDS_S.map(f => other(f, c, k))]));
    }
    this.ruleData[256 * 4] = this.cell; this.ruleData[256 * 4 + 1] = this.n;
    // ---- the faces
    this.recBuf = device.createBuffer({ label: 'cut records', size: MAX_RECORDS * REC * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.pieceBuf = device.createBuffer({ label: 'cut pieces', size: MAX_PIECES * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.facesU = uniformBuffer(device, 'cut faces', 16);
    const fu = this.facesU.data;
    fu[2] = 1.5; fu.set([1.0, 0.835, 0.416, 1], 4); fu.set([0.91, 0.94, 1.0, 1], 8);
    const lF = layout(device, 'cut faces', [L.buf(0, 'vf', true), L.buf(1, 'v', true), L.ubo(2, 'vf'), L.tex(3, 'vf', U), L.tex(4, 'vf', U),
      L.tex(5, 'vf', U), L.tex(6, 'f', U), L.tex(7, 'f', U), L.tex(8, 'f', U), L.tex(9, 'f', U), L.tex(10, 'f', U)]);
    this.bgF = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.bgF.push(bindGroup(device, `cut faces ${k}.${c}`, lF,
      [this.recBuf, this.pieceBuf, this.facesU, sim.viewAt('H', c, k), sim.viewAt('D', c, k), sim.viewAt('L', c, k), sim.viewAt('V', c, k),
        sim.viewAt('S', c, k), sim.viewAt('X', c, k), sim.viewAt('E', c, k), sim.tGround.view]));
    const e = this.engine;
    // (the loose layers, binding 5, are read by the vertex stage too: a narrow slot fills with the sand or snow on its
    // lips. Until build 920 they were the fragment stage's only, and every lines' form was refused, on every GPU)
    // (a phone's driver can refuse a pipeline every other GPU builds: build 763 on the owner's Adreno 740 failed on 'cut
    // lids' with VK_ERROR_UNKNOWN. A refused face pipeline is left out, not fatal: the cuts still carve the ground. Which
    // one, and whether its vertex or its fragment stage alone is refused, goes to engine.gpuNotes, shown to the player)
    // (each group's shaders keep only their kinds' branch; struct Line's flags as u32 and the vertex stage's output a
    // local: plainer for a phone's compiler, the same picture)
    const want = [];
    for (let g = 0; g < GROUPS.length; g++) for (const lid of [false, true]) {
      want.push({ g, lid, name: (lid ? 'cut lids ' : 'cut faces ') + GROUPS[g], targets: lid ? [{ format: hdrFormat, writeMask: 0 }] : [{ format: hdrFormat }] });
    }
    // (?cutsrefuse=L, S or CA: that group's pipelines are made to fail; L0..L3: that one form of the lines'; to test the
    // refusal paths and their notes. ?cutsline=N: the lines start from form N, for pictures of each form)
    const prm = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    const refuse = prm.get('cutsrefuse'), line0 = Math.max(0, Math.min(3, +(prm.get('cutsline') || 0)));
    // (a forced refusal rejects as a driver's does, after the shader is made: not a broken shader, which the device
    // reports as an error of the game)
    const build = (w, opts) => (refuse === GROUPS[w.g] || (opts.line !== undefined && refuse === 'L' + opts.line))
      ? Promise.reject(new Error('refused for the test (?cutsrefuse)'))
      : renderPipeline(device, w.name, [e.lFrame, lF], facesCode(w.lid, opts), { targets: w.targets, depth: depthState, cullMode: 'back' });
    this.pColor = GROUPS.map(() => null); this.pLid = GROUPS.map(() => null); this.lineForm = [-1, -1];
    const refused = [], lineNotes = [];
    await Promise.all(want.map(async w => {
      const put = p => { (w.lid ? this.pLid : this.pColor)[w.g] = p; };
      if (GROUPS[w.g] !== 'L') {
        try { put(await build(w, { kinds: GROUPS[w.g], u32: true, local: true })); }
        catch (err) { refused.push(w.name + ' (' + String(err && err.message || err).split('\n')[0].slice(0, 70) + ')'); }
        return;
      }
      // the lines: a chain of plainer forms, the first that builds kept (a phone refused L0's vertex stage: build 808)
      let tried = '';
      for (let f = line0; f <= 3; f++) {
        try { put(await build(w, { kinds: 'L', u32: true, local: true, line: f })); tried += ` L${f}+`; this.lineForm[w.lid ? 1 : 0] = f; break; }
        catch (err) { tried += ` L${f}-`; }
      }
      if (tried !== ' L0+') lineNotes[w.lid ? 1 : 0] = (w.lid ? 'lids:' : 'lines faces:') + tried;
      if (this.lineForm[w.lid ? 1 : 0] < 0) refused.push(w.name + ' (no form built)');
    }));
    // (a plainer form that built draws the same lines: the player is not told of it, only the console and the Costs
    // report are (engine.gpuQuiet); the owner's S23 builds L1 for both and saw a warning at every start, build 950)
    if (lineNotes.length && !(line0 > 0 && !refuse)) {
      const kept = this.lineForm[0] >= 0 && this.lineForm[1] >= 0;
      (kept ? (this.engine.gpuQuiet ||= []) : (this.engine.gpuNotes ||= [])).push(lineNotes.filter(Boolean).join(' | '));
    }
    this.groupFirst = new Uint32Array(GROUPS.length); this.groupCount = new Uint32Array(GROUPS.length);
    this.sorted = new Float32Array(MAX_PIECES * 8);
    if (refused.length) await this._diagnose(device, refused, [e.lFrame, lF], depthState, hdrFormat);
    this.groupFirst = new Uint32Array(GROUPS.length); this.groupCount = new Uint32Array(GROUPS.length);
    this.sorted = new Float32Array(MAX_PIECES * 8);
    this.sim.lastKept = [];
    this.capDirty = true;                     // (the cap tiles' heights are worked out only when a level cut needs them)
  }

  // Face pipelines the driver refused (loading only, never in play): the vertex stage tried in variants, each with a
  // plain fragment stage, and which build goes to engine.gpuNotes, one letter each (+ builds, - refused): F the whole
  // vertex stage as it was (bool flags, a private output), L S C A only the lines', shafts', caps', arcs' and edges'
  // branch, b all with the flags as u32, v all with a local output; and the fragment stage alone (f).
  async _diagnose(device, refused, layouts, depth, hdrFormat) {
    const tryVs = async (lid, opts, fsOwn) => {
      const code = facesCode(lid, opts) + `
@vertex fn vsPlain(@builtin(vertex_index) vi : u32) -> VOut { var o : VOut; o.pos = vec4f(0.0, 0.0, 2.0, 1.0); return o; }
@fragment fn fsPlain(v : VOut) -> @location(0) vec4f { return vec4f(0.0); }`;
      try {
        const module = device.createShaderModule({ label: 'cut faces test', code });
        await device.createRenderPipelineAsync({ label: 'cut faces test', layout: device.createPipelineLayout({ bindGroupLayouts: layouts }),
          vertex: { module, entryPoint: fsOwn ? 'vsPlain' : 'vs' }, fragment: { module, entryPoint: fsOwn ? 'fs' : 'fsPlain', targets: [{ format: hdrFormat }] },
          primitive: { topology: 'triangle-list', cullMode: 'back' }, depthStencil: depth });
        return '+';
      } catch (e) { return '-'; }
    };
    const parts = [];
    for (const lid of [false, true]) {
      const r = [['F', {}], ['L', { kinds: 'L' }], ['S', { kinds: 'S' }], ['C', { kinds: 'C' }], ['A', { kinds: 'A' }], ['b', { u32: true }], ['v', { local: true }]];
      let line = (lid ? 'lids' : 'faces') + ' vs:';
      for (const [k, o] of r) { if (lid && k === 'A') continue; line += ' ' + k + await tryVs(lid, o, false); }
      line += ' f' + await tryVs(lid, {}, true);
      parts.push(line);
    }
    (this.engine.gpuNotes ||= []).push(refused.join(', ') + ' left out; ' + parts.join(' | '));
  }

  // ---- the carve pass: right after sim.step, into the same encoder (engine.frame)
  encode(enc, sw) {
    const sim = this.sim;
    if (sw) {
      this.sim.keepClock = sw.clock;          // (kept pieces are stamped with it: see sim._save, _rebake)
      this._events(sw);
      if (sw.gen !== this.lastGen) { this.lastGen = sw.gen; this._folds(sw); }
      if (this.nStrips) this._rebake(sw);
    }
    const warm = sw && sw.warm > 0;
    if (!this.qCount && !warm) return false;
    let nT = 0, nR = 0, nRects = 0;
    if (this.qCount) { this._take(); nT = this._nT; nR = this._nR; nRects = this._nRects; }
    else {                                    // the warm-up: one tile, no rule, its cells written unchanged
      this.tileData[0] = 0; this.tileData[1] = 0; this.tileData[2] = 0; this.tileData[3] = 0; nT = 1;
      const fr = this.frameRects; fr[0] = 0; fr[1] = 0; fr[2] = 8; fr[3] = 8; nRects = 1;
    }
    if (!nT) return false;
    const dev = this.device, k = sim.schedule, c = sim.phase, s = sim.steps;
    dev.queue.writeBuffer(this.tilesBuf, 0, this.tileData, 0, nT * 4);
    dev.queue.writeBuffer(this.rulesBuf, 0, this.ruleData);
    const timer = this.engine.timer, slot = this.engine._tCuts;
    const pass = enc.beginComputePass(timer && slot >= 0 ? timer.compute(slot) : undefined);
    pass.setPipeline(this.pG); pass.setBindGroup(0, this.bgG[k * Sim.CYCLE + c]); pass.dispatchWorkgroups(nT);
    pass.setPipeline(this.pS); pass.setBindGroup(0, this.bgS[k * Sim.CYCLE + c]); pass.dispatchWorkgroups(nT);
    pass.end();
    this.engine.counts.passes++;
    // the rects, from the other copies back to the current ones (whole tiles, all written this frame)
    const src = this._src, dst = this._dst, sz = this._size, fr = this.frameRects;
    for (const name of FIELDS_ALL) {
      const f = sim.fields[name], cur = f.curAt(s, k);
      src.texture = f.tex[1 - cur]; dst.texture = f.tex[cur];
      for (let i = 0; i < nRects; i++) {
        src.origin.x = dst.origin.x = fr[i * 4]; src.origin.y = dst.origin.y = fr[i * 4 + 1]; sz[0] = fr[i * 4 + 2]; sz[1] = fr[i * 4 + 3];
        enc.copyTextureToTexture(src, dst, sz);
      }
    }
    if (nR) { sim.wake(); this.stats.carveFrames++; }
    this.stats.rules = nR; this.stats.tiles = nT; this.stats.rects = nRects;
    return true;
  }

  // this frame's E_CUT and E_RELEASE events become rules in the queue
  _events(sw) {
    const ev = sw.events; this.nRelNow = 0;
    for (let k = 0; k < sw.nEvents; k++) {
      const o = k * EV, type = ev[o + V_TYPE];
      if (type === E_RELEASE && this.nRelNow < 16) { const ri = ev[o + V_REC] | 0; this.relNow[this.nRelNow++] = ri >= 0 && ri < sw.count ? sw.records[ri * REC + R_ID] : -1; }
      if (type !== E_CUT && type !== E_RELEASE) continue;
      const flags = ev[o + V_FLAGS] | 0, kind = ev[o + V_KIND] | 0;
      if (flags & (F_PENDING | F_FOLDED)) continue;
      if (type === E_RELEASE && kind === K_LEVEL) continue;
      const half = ev[o + V_HALF], depth = ev[o + V_DEPTH];
      const mode = type === E_CUT ? 0 : 1;
      const push = mode === 0 && kind !== K_LEVEL ? (ev[o + V_REALM] >= 2 ? 8 : 4) : 0;
      // (the measure of the groove loose ground slumps into at the release: every line, and a thin shaft)
      const trough = mode === 1 && (half < CARVE_HALF || kind === K_LINE) ? Math.min(2, half * depth / Math.max(half, BAND)) : 0;
      this._enqueue(ev[o + V_X0], ev[o + V_Z0], ev[o + V_X1], ev[o + V_Z1], half, depth, ev[o + V_Y], kind, ev[o + V_A0], ev[o + V_A1], flags, mode, push, trough, null);
    }
  }
  _relNow(id) { for (let i = 0; i < this.nRelNow; i++) if (this.relNow[i] === id) return true; return false; }
  // records newly folded (the list was full): one last rule writes a LINE or SHAFT into the fields as a groove
  _folds(sw) {
    const r = sw.records;
    for (let i = 0; i < sw.count; i++) {
      const o = i * REC, f = r[o + R_FLAGS] | 0, kind = r[o + R_KIND] | 0;
      if (!(f & F_FOLDED) || kind === K_LEVEL || kind === K_VOID) continue;
      const id = r[o + R_ID]; let seen = false;
      for (let j = 0; j < this.nFolded; j++) if (this.folded[j] === id) { seen = true; break; }
      if (seen) continue;
      if (this.nFolded < this.folded.length) this.folded[this.nFolded++] = id; else { this.folded.copyWithin(0, 1); this.folded[this.folded.length - 1] = id; }
      this._enqueue(r[o + R_X0], r[o + R_Z0], r[o + R_X1], r[o + R_Z1], r[o + R_HALF], r[o + R_DEPTH], r[o + R_Y], kind, r[o + R_A0], r[o + R_A1], f, 3, 0, 0, null);
    }
  }
  // after a window move: every live record that crosses an incoming strip is re-baked there (mode 2), except in the
  // pieces restored from kept data that already hold it (records born before the piece was kept)
  _rebake(sw) {
    const r = sw.records, B = 128 * this.cell, clip = this._clip || (this._clip = new Float32Array(4 * 64));
    for (let i = 0; i < sw.count; i++) {
      const o = i * REC, f = r[o + R_FLAGS] | 0;
      if (f & (F_PENDING | F_FOLDED)) continue;
      const box = this._recBox(r, o, this._box || (this._box = new Float32Array(4)));
      // (a block needs the re-bake (mode 2) when the record is newer than what was kept there; and its release
      // (mode 1: loose cells carved, the trough) when that came after the keep, or was never seen there)
      // (a sealed rift's seam is released but never had a trough cut: not here either; nor a record whose release is
      // in this very frame's events: that rule is queued already)
      const kind = r[o + R_KIND] | 0, released = (f & F_RELEASED) !== 0 && !(f & F_SEAM) && (kind === K_LINE || kind === K_SHAFT) && !this._relNow(r[o + R_ID]), relAt = r[o + R_BORN] + r[o + R_HOLD];
      const clip2 = this._clip2 || (this._clip2 = new Float32Array(4 * 64));
      let nc = 0, nc2 = 0;
      for (let s = 0; s < this.nStrips; s++) {
        const sx0 = Math.max(this.strips[s * 4], box[0]), sz0 = Math.max(this.strips[s * 4 + 1], box[1]);
        const sx1 = Math.min(this.strips[s * 4 + 2], box[2]), sz1 = Math.min(this.strips[s * 4 + 3], box[3]);
        if (sx1 <= sx0 || sz1 <= sz0) continue;
        // (the strip in pieces of 128 cells, as kept pieces are)
        for (let bz = Math.floor(sz0 / B) * B; bz < sz1; bz += B) for (let bx = Math.floor(sx0 / B) * B; bx < sx1; bx += B) {
          let keptAt = -Infinity;
          // (kept pieces carry the Sword's clock when they were kept, sim.keepClock: pauses and a hidden tab cannot skew it)
          for (let k = 0; k < this.nKept; k++) if (this.kept[k * 3] * this.cell === bx && this.kept[k * 3 + 1] * this.cell === bz) keptAt = this.kept[k * 3 + 2];
          // (2 s of margin for the re-bake: a rule spread over frames may have been half done when the piece was kept;
          // a re-bake is harmless, the rules compose)
          const fresh = r[o + R_BORN] > keptAt - 2, rel = released && relAt > keptAt;
          if (!fresh && !rel) continue;
          const tgt = rel ? clip2 : clip, n = rel ? nc2 : nc;
          if (n < 64) { tgt[n * 4] = Math.max(bx, sx0); tgt[n * 4 + 1] = Math.max(bz, sz0); tgt[n * 4 + 2] = Math.min(bx + B, sx1); tgt[n * 4 + 3] = Math.min(bz + B, sz1); if (rel) nc2++; else nc++; }
        }
      }
      if (nc) this._enqueue(r[o + R_X0], r[o + R_Z0], r[o + R_X1], r[o + R_Z1], r[o + R_HALF], r[o + R_DEPTH], r[o + R_Y], kind, r[o + R_A0], r[o + R_A1], f, 2, 0, 0, clip, nc);
      if (nc2) { const hf = r[o + R_HALF], tr = hf < CARVE_HALF || kind === K_LINE ? Math.min(2, hf * r[o + R_DEPTH] / Math.max(hf, BAND)) : 0;
        this._enqueue(r[o + R_X0], r[o + R_Z0], r[o + R_X1], r[o + R_Z1], hf, r[o + R_DEPTH], r[o + R_Y], kind, r[o + R_A0], r[o + R_A1], f, 1, 0, tr, clip2, nc2); }
    }
    this.nStrips = 0; this.nKept = 0;
  }

  // A rule and its rects (window m, snapped to whole tiles later), clipped to the window and, for a re-bake, to the
  // given boxes.
  _enqueue(x0, z0, x1, z1, half, depth, y, kind, a0, a1, flags, mode, push, trough, clip, nClip = 0) {
    if (this.qCount >= Q_RULES) return false;
    const slot = (this.qHead + this.qCount) % Q_RULES, q = this.qRule, b = slot * 16;
    q[b] = x0; q[b + 1] = z0; q[b + 2] = x1; q[b + 3] = z1; q[b + 4] = half; q[b + 5] = depth; q[b + 6] = y; q[b + 7] = kind;
    q[b + 8] = a0; q[b + 9] = a1; q[b + 10] = flags; q[b + 11] = mode; q[b + 12] = push; q[b + 13] = trough; q[b + 14] = 0; q[b + 15] = 0;
    const start = this.rTail;
    this._clipTo = clip; this._nClip = nClip;
    const S = this.size;
    if (kind === K_LINE || kind === K_VOID) {
      const seg = this._segClip(x0, z0, x1, z1, flags, this._seg || (this._seg = new Float64Array(4)));
      if (seg) {
        const ax = seg[0], az = seg[1], bx = seg[2], bz = seg[3], L = Math.hypot(bx - ax, bz - az), np = Math.max(1, Math.ceil(L / PIECE_MAX_M)), w = Math.max(half, BAND) + 6;
        for (let p = 0; p < np; p++) {
          const t0 = p / np, t1 = (p + 1) / np, px0 = ax + (bx - ax) * t0, pz0 = az + (bz - az) * t0, px1 = ax + (bx - ax) * t1, pz1 = az + (bz - az) * t1;
          this._add(Math.max(0, Math.min(px0, px1) - w), Math.max(0, Math.min(pz0, pz1) - w), Math.min(S, Math.max(px0, px1) + w), Math.min(S, Math.max(pz0, pz1) + w));
        }
      }
    } else {
      const w = kind === K_LEVEL ? half + LEVEL_PAD + 3 : half + 6;
      const bx0 = Math.max(0, x0 - w), bz0 = Math.max(0, z0 - w), bx1 = Math.min(S, x0 + w), bz1 = Math.min(S, z0 + w);
      const dz = ROW_CELLS * this.cell, dx = ROW_WIDE * this.cell;
      for (let zz = bz0; zz < bz1; zz += dz) for (let xx = bx0; xx < bx1; xx += dx) this._add(xx, zz, Math.min(bx1, xx + dx), Math.min(bz1, zz + dz));
    }
    if (this.rTail === start) return false;          // nothing of it in the window
    this.qRs[slot] = start; this.qRe[slot] = this.rTail; this.qCount++;
    return true;
  }
  _add(rx0, rz0, rx1, rz1) {
    const clip = this._clipTo;
    if (!clip) { this._rect(rx0, rz0, rx1, rz1); return; }
    for (let c = 0; c < this._nClip; c++) {
      const cx0 = Math.max(rx0, clip[c * 4]), cz0 = Math.max(rz0, clip[c * 4 + 1]), cx1 = Math.min(rx1, clip[c * 4 + 2]), cz1 = Math.min(rz1, clip[c * 4 + 3]);
      if (cx1 > cx0 && cz1 > cz0) this._rect(cx0, cz0, cx1, cz1);
    }
  }
  _rect(x0, z0, x1, z1) {
    if (x1 <= x0 || z1 <= z0) return;
    if (this.rTail - this.rHead >= Q_RECTS) return;
    const i = (this.rTail % Q_RECTS) * 4, r = this.qRect;
    r[i] = x0; r[i + 1] = z0; r[i + 2] = x1; r[i + 3] = z1; this.rTail++;
  }
  // A line's segment as it is cut in the window: the segment, the whole line (F_INFINITE) or the ray from A
  // (F_RAY), clipped to the window. Returns out (ax, az, bx, bz) or null.
  _segClip(x0, z0, x1, z1, flags, out) {
    const S = this.size, dx = x1 - x0, dz = z1 - z0;
    let t0 = (flags & F_INFINITE) ? -1e9 : 0, t1 = (flags & (F_INFINITE | F_RAY)) ? 1e9 : 1;
    // (the two slabs, x and z, written out: no closure, no garbage)
    if (Math.abs(dx) < 1e-9) { if (x0 < 0 || x0 > S) return null; }
    else { let a = -x0 / dx, b = (S - x0) / dx; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
    if (Math.abs(dz) < 1e-9) { if (z0 < 0 || z0 > S) return null; }
    else { let a = -z0 / dz, b = (S - z0) / dz; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
    if (t0 > t1) return null;
    out[0] = x0 + dx * t0; out[1] = z0 + dz * t0; out[2] = x0 + dx * t1; out[3] = z0 + dz * t1;
    return out;
  }
  // A record's box in the window (m): x0, z0, x1, z1.
  _recBox(r, o, out) {
    const kind = r[o + R_KIND] | 0, half = r[o + R_HALF], S = this.size;
    if (kind === K_LINE || kind === K_VOID) {
      const seg = this._segClip(r[o + R_X0], r[o + R_Z0], r[o + R_X1], r[o + R_Z1], r[o + R_FLAGS] | 0, this._seg || (this._seg = new Float64Array(4)));
      if (!seg) { out[0] = out[1] = 1; out[2] = out[3] = 0; return out; }
      const w = Math.max(half, BAND) + 6;
      out[0] = Math.min(seg[0], seg[2]) - w; out[1] = Math.min(seg[1], seg[3]) - w; out[2] = Math.max(seg[0], seg[2]) + w; out[3] = Math.max(seg[1], seg[3]) + w;
    } else {
      const w = kind === K_LEVEL ? half + LEVEL_PAD + 3 : half + 6;
      out[0] = r[o + R_X0] - w; out[1] = r[o + R_Z0] - w; out[2] = r[o + R_X0] + w; out[3] = r[o + R_Z0] + w;
    }
    out[0] = Math.max(0, out[0]); out[1] = Math.max(0, out[1]); out[2] = Math.min(S, out[2]); out[3] = Math.min(S, out[3]);
    return out;
  }

  // Takes whole rules from the queue, in order, until 64 rules or 4096 tiles (a rule bigger than a frame alone, such
  // as a whole-window Leveller, is taken a part at a time: its rects are never split), marks their tiles, and
  // fills the tile and rule data. Returns the counts.
  _take() {
    const T = this.tilesN, tc = 8 * this.cell, mLo = this.maskLo, mHi = this.maskHi, touched = this.touched, td = this.tileData;
    let nT = 0, nR = 0, nRects = 0, budget = 0;
    while (this.qCount && nR < MAX_RULES) {
      const slot = this.qHead, rs = this.qRs[slot], re = this.qRe[slot];
      let need = 0; for (let i = rs; i < re; i++) need += this._tilesOf(i);
      const whole = budget + need <= this.frameTiles && nRects + (re - rs) <= FRAME_RECTS;
      if (!whole && nR > 0) break;
      // the rule's data, at index nR
      const q = this.qRule, b = slot * 16, rd = this.ruleData, o = nR * 16;
      for (let j = 0; j < 16; j++) rd[o + j] = q[b + j];
      // its rects (all, or as many as fit: a rule too big for one frame)
      let i = rs;
      for (; i < re; i++) {
        const t = this._tilesOf(i);
        if (budget + t > this.frameTiles || nRects >= FRAME_RECTS) break;
        budget += t;
        const r = this.qRect, rb = (i % Q_RECTS) * 4;
        const ti0 = Math.floor(r[rb] / tc), tj0 = Math.floor(r[rb + 1] / tc), ti1 = Math.min(T - 1, Math.ceil(r[rb + 2] / tc) - 1), tj1 = Math.min(T - 1, Math.ceil(r[rb + 3] / tc) - 1);
        const fr = this.frameRects; fr[nRects * 4] = ti0 * 8; fr[nRects * 4 + 1] = tj0 * 8; fr[nRects * 4 + 2] = (ti1 - ti0 + 1) * 8; fr[nRects * 4 + 3] = (tj1 - tj0 + 1) * 8; nRects++;
        for (let tj = tj0; tj <= tj1; tj++) for (let ti = ti0; ti <= ti1; ti++) {
          const k = tj * T + ti;
          if (mLo[k] === 0 && mHi[k] === 0) touched[nT++] = k;
          if (nR < 32) mLo[k] |= 1 << nR; else mHi[k] |= 1 << (nR - 32);
        }
      }
      nR++;
      // (the rest of this rule waits for the next frame; its rects overlap, so what is not idempotent, the water's
      // push and the trough, is not done again there)
      if (i < re) { this.qRs[slot] = i; q[b + 12] = 0; q[b + 13] = 0; break; }
      this.qHead = (this.qHead + 1) % Q_RULES; this.qCount--;
    }
    // drop the rects taken from the ring's head (rules are taken in order, so their rects are the oldest)
    this.rHead = this.qCount ? this.qRs[this.qHead] : this.rTail;
    for (let i = 0; i < nT; i++) {
      const k = touched[i];
      td[i * 4] = (k % T) * 8; td[i * 4 + 1] = Math.floor(k / T) * 8; td[i * 4 + 2] = mLo[k]; td[i * 4 + 3] = mHi[k];
      mLo[k] = 0; mHi[k] = 0;
    }
    this._nT = nT; this._nR = nR; this._nRects = nRects;
  }

  _tilesOf(i) {
    const T = this.tilesN, tc = 8 * this.cell, r = this.qRect, b = (i % Q_RECTS) * 4;
    const ti0 = Math.floor(r[b] / tc), tj0 = Math.floor(r[b + 1] / tc), ti1 = Math.min(T - 1, Math.ceil(r[b + 2] / tc) - 1), tj1 = Math.min(T - 1, Math.ceil(r[b + 3] / tc) - 1);
    return Math.max(0, ti1 - ti0 + 1) * Math.max(0, tj1 - tj0 + 1);
  }
  // The window moved through the world by (dx, dz) m: the queue's rects and rules move by (-dx, -dz), what left the
  // window is dropped, and the incoming strips (and the pieces of them restored from kept data, sim.lastKept) are
  // noted for the next frame's re-bake.
  shift(dx, dz) {
    const S = this.size, q = this.qRule;
    for (let c = 0; c < this.qCount; c++) {
      const b = ((this.qHead + c) % Q_RULES) * 16;
      q[b] -= dx; q[b + 1] -= dz;
      if ((q[b + 7] | 0) === K_LINE || (q[b + 7] | 0) === K_VOID) { q[b + 2] -= dx; q[b + 3] -= dz; }
    }
    const r = this.qRect;
    for (let i = this.rHead; i < this.rTail; i++) {
      const b = (i % Q_RECTS) * 4;
      r[b] = Math.max(0, r[b] - dx); r[b + 1] = Math.max(0, r[b + 1] - dz); r[b + 2] = Math.min(S, r[b + 2] - dx); r[b + 3] = Math.min(S, r[b + 3] - dz);
      if (r[b + 2] <= r[b] || r[b + 3] <= r[b + 1]) { r[b] = r[b + 2] = 0; r[b + 1] = r[b + 3] = 0; }     // (left the window: an empty rect)
    }
    const st = this.strips; this.nStrips = 0;
    const strip = (x0, z0, x1, z1) => { if (this.nStrips < 4) { const o = this.nStrips++ * 4; st[o] = x0; st[o + 1] = z0; st[o + 2] = x1; st[o + 3] = z1; } };
    if (dx > 0) strip(S - dx, 0, S, S); else if (dx < 0) strip(0, 0, -dx, S);
    if (dz > 0) strip(0, S - dz, S, S); else if (dz < 0) strip(0, 0, S, -dz);
    const lk = this.sim.lastKept; this.nKept = 0;
    if (lk) { for (let i = 0; i + 2 < lk.length && this.nKept < 256; i += 3) { const o = this.nKept++ * 3; this.kept[o] = lk[i]; this.kept[o + 1] = lk[i + 1]; this.kept[o + 2] = lk[i + 2]; } lk.length = 0; }
    this.eye[0] = 1e30;                       // the pieces are built afresh
    this.capDirty = true;                     // (worked out again only when a level cut is drawn: nothing runs here without one)
  }

  // The land over carved cuts (LOD_WGSL in terrainlod.js): the LOD_CUTS carved records nearest the eye, as capsules
  // (LINE and SHAFT with half >= 6.5 m, clipped to the window) and rings and edges (LEVEL), into lod.cut and the
  // land's uniform, written only when it changed. None: count 0, the land exactly as before. No garbage.
  lodCuts(sw, lod, cam) {
    const c = lod.cut, N = (c.length - 4) / 8, bestD = this._lodD || (this._lodD = new Float64Array(N)), tmp = this._lodT || (this._lodT = new Float32Array(c.length));
    tmp.fill(0); tmp[1] = c[1]; tmp[2] = c[2];
    this._lodN = 0; this._lodCam = cam;
    if (sw) {        // (whatever is drawn of the faces: the land is the land)
      const r = sw.records, seg = this._seg || (this._seg = new Float64Array(4));
      for (let i = 0; i < sw.count; i++) {
        const o = i * REC, f = r[o + R_FLAGS] | 0, kind = r[o + R_KIND] | 0, half = r[o + R_HALF];
        if (f & (F_PENDING | F_FOLDED)) continue;
        if ((kind === K_LINE && half >= CARVE_HALF) || (kind === K_SHAFT && half >= CARVE_HALF)) {
          if (kind === K_SHAFT) this._lodAdd(r[o + R_X0], r[o + R_Z0], r[o + R_X0], r[o + R_Z0], half, 0);
          else if (this._segClip(r[o + R_X0], r[o + R_Z0], r[o + R_X1], r[o + R_Z1], f, seg)) this._lodAdd(seg[0], seg[1], seg[2], seg[3], half, 0);
        } else if (kind === K_LEVEL) {
          const cx = r[o + R_X0], cz = r[o + R_Z0], R = half, a0 = r[o + R_A0], sw2 = r[o + R_A1];
          if (R < 2 * this.size) this._lodAdd(cx, cz, cx, cz, R, 1);
          if (Math.abs(sw2) < 6.2831) for (let e = 0; e < 2; e++) {
            const ang = e === 0 ? a0 : a0 + sw2;
            if (this._segClip(cx, cz, cx + Math.cos(ang) * R, cz + Math.sin(ang) * R, 0, seg)) this._lodAdd(seg[0], seg[1], seg[2], seg[3], 0, 0);
          }
        }
      }
    }
    tmp[0] = this._lodN; this._lodCam = null;
    let same = true; for (let i = 0; i < c.length; i++) if (c[i] !== tmp[i]) { same = false; break; }
    if (same) return;
    c.set(tmp);
    const u = this.engine.lodCutBuf; if (u) { u.data.set(c); this.device.queue.writeBuffer(u, 0, u.data); }
  }

  // (one cut into lodCuts' list: the LOD_CUTS nearest the eye are kept)
  _lodAdd(ax, az, bx, bz, r, kind) {
    const cam = this._lodCam, tmp = this._lodT, bestD = this._lodD, N = bestD.length;
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, t = L2 > 1e-6 ? Math.min(1, Math.max(0, ((cam.x - ax) * dx + (cam.z - az) * dz) / L2)) : 0;
    const d = Math.hypot(cam.x - ax - dx * t, cam.z - az - dz * t);
    let slot = this._lodN < N ? this._lodN++ : -1;
    if (slot < 0) { let far = 0; for (let i = 1; i < N; i++) if (bestD[i] > bestD[far]) far = i; if (bestD[far] <= d) return; slot = far; }
    bestD[slot] = d; const o = 4 + slot * 8; tmp[o] = ax; tmp[o + 1] = az; tmp[o + 2] = bx; tmp[o + 3] = bz; tmp[o + 4] = r; tmp[o + 5] = kind;
  }

  // Lets go of the GPU buffers (engine.destroy, on a change of place).
  destroy() {
    for (const b of [this.tilesBuf, this.rulesBuf, this.recBuf, this.pieceBuf, this.facesU]) b?.destroy();
    this.tilesBuf = this.rulesBuf = this.recBuf = this.pieceBuf = this.facesU = null; this.map = null; this.sim = null; this.engine = null;
  }

  reset() {
    this.qHead = 0; this.qCount = 0; this.rHead = this.rTail = 0; this.nStrips = 0; this.nKept = 0; this.nFolded = 0;
    this.nPieces = 0; this.count = 0; this.eye[0] = 1e30; this.facesGen = -1; this.lastGen = -1;
    if (this.sim.lastKept) this.sim.lastKept.length = 0;
  }

  // ---- the faces
  // the highest built ground in each 64 m tile of the window (for the level caps' tiles: none where nothing stood
  // above the plane); made when a level cut is first drawn after loading or a window move
  _capTiles() {
    const map = this.map, n = map.n, g = map.ground, nt = Math.ceil(this.size / CAP_TILE), per = CAP_TILE / this.cell;
    if (!this.capMax || this.capMax.length !== nt * nt) this.capMax = new Float32Array(nt * nt);
    const cm = this.capMax; cm.fill(-1e9);
    for (let j = 0; j < n; j++) { const tj = Math.min(nt - 1, Math.floor(j / per)) * nt; for (let i = 0; i < n; i++) { const k = tj + Math.min(nt - 1, Math.floor(i / per)), v = g[j * n + i]; if (v > cm[k]) cm[k] = v; } }
    this.capN = nt;
  }

  // Before the main pass: the records uploaded when they changed, the pieces rebuilt when the eye moved or turned or
  // the records changed. w, h: the picture's size.
  prepare(cam, sw, w, h) {
    this.count = 0;
    if (this.engine.parts.sword === false || !sw) return;
    const fu = this.facesU.data, det = this.engine.swordDetail || 0;
    if (sw.warm > 0) {
      // one piece far away that discards every pixel (the faces' pipelines are used once while loading)
      // (one for each group's pipelines)
      const p = this.pieces; p.fill(0, 0, 8 * GROUPS.length);
      for (let g = 0; g < GROUPS.length; g++) { p[g * 8 + 3] = P_WARM; this.groupFirst[g] = g; this.groupCount[g] = 1; }
      this.device.queue.writeBuffer(this.pieceBuf, 0, p, 0, 8 * GROUPS.length); this.count = GROUPS.length; this.eye[0] = 1e30;
    } else {
      if (!sw.count) { this.nPieces = 0; return; }
      if (sw.gen !== this.facesGen) {
        this.device.queue.writeBuffer(this.recBuf, 0, sw.records, 0, sw.count * REC);
      }
      const e = this.eye, fx = cam.view[2], fz = cam.view[10], fy = cam.view[6];
      const moved = Math.hypot(cam.x - e[0], cam.y - e[1], cam.z - e[2]) > 1 || (fx * e[3] + fy * e[4] + fz * e[5]) < 0.99996;
      if (moved || sw.gen !== this.facesGen || det !== this.facesDetail) {
        e[0] = cam.x; e[1] = cam.y; e[2] = cam.z; e[3] = fx; e[4] = fy; e[5] = fz;
        this.facesGen = sw.gen; this.facesDetail = det;
        this._pieces(cam, sw, h, det);
        if (this.nPieces) this.device.queue.writeBuffer(this.pieceBuf, 0, this._byGroup(), 0, this.nPieces * 8);
        this.stats.rebuilt++;
      }
      this.count = this.nPieces;
    }
    if (!this.count) return;
    fu[0] = sw.clock; fu[1] = this.count; fu[3] = det;
    this.device.queue.writeBuffer(this.facesU, 0, fu);
  }

  // The pieces in order of their group (counted, then placed: no garbage), each group's range noted.
  _byGroup() {
    const src = this.pieces, dst = this.sorted, n = this.nPieces, first = this.groupFirst, cnt = this.groupCount;
    cnt.fill(0);
    for (let i = 0; i < n; i++) { const g = groupOf((src[i * 8 + 3] | 0) & 255); cnt[g < 0 ? 0 : g]++; }
    let at = 0; for (let g = 0; g < GROUPS.length; g++) { first[g] = at; at += cnt[g]; }
    const put = this._put || (this._put = new Uint32Array(GROUPS.length)); put.set(first);
    for (let i = 0; i < n; i++) { const g0 = groupOf((src[i * 8 + 3] | 0) & 255), g = g0 < 0 ? 0 : g0, d = put[g]++ * 8, o = i * 8;
      for (let k = 0; k < 8; k++) dst[d + k] = src[o + k]; }
    return dst;
  }

  draw(mp, c) {
    if (!this.count) return;
    const sim = this.sim, bg = this.bgF[sim.schedule * Sim.CYCLE + sim.phase];
    for (let g = 0; g < GROUPS.length; g++) {
      const n = this.groupCount[g]; if (!n) continue;
      const pc = this.pColor[g], pl = this.pLid[g];
      if (pc) { mp.setPipeline(pc); mp.setBindGroup(1, bg); mp.draw(FACE_VERTS, n, 0, this.groupFirst[g]); c.draws++; }
      if (pl) { mp.setPipeline(pl); mp.setBindGroup(1, bg); mp.draw(LID_VERTS, n, 0, this.groupFirst[g]); c.draws++; }
    }
    c.tris += this.count * (FACE_VERTS + LID_VERTS) / 3;
  }

  // The piece list: each record not folded whose box is in view, cut into pieces by distance (LINE and VOID), its
  // four quarters (SHAFT), its 64 m cap tiles and its walls (LEVEL). At most MAX_PIECES: past that the factor is
  // doubled (longer pieces) and the list built again, at most twice; then it is cut short.
  _pieces(cam, sw, h, det) {
    this._setPlanes(cam.viewProj);
    const pxAt1m = 2 * Math.tan(cam.fov / 2) / h;
    let k = det >= 1 ? 0.06 : 0.03;
    this._hairBeyond = Infinity;
    for (let tries = 0; tries < 4; tries++) {
      this.nPieces = 0; this._full = false;
      if (tries === 3) this._hairBeyond = 400;          // (still too many: pieces beyond 400 m drawn as hairlines, 4 x longer)
      for (let i = 0; i < sw.count; i++) this._recordPieces(sw, i, cam, k, pxAt1m, det);
      if (!this._full) break;
      k *= 2;
    }
    this.stats.pieces = this.nPieces;
  }
  _push(rec, t0, t1, kind, m0, m1, liner, raise = 0) {
    if (this.nPieces >= MAX_PIECES) { this._full = true; return; }
    const p = this.pieces, o = this.nPieces++ * 8;
    p[o] = rec; p[o + 1] = t0; p[o + 2] = t1; p[o + 3] = kind; p[o + 4] = m0; p[o + 5] = m1; p[o + 6] = liner; p[o + 7] = raise;
  }
  _setPlanes(m) {
    const p = this.planes;
    for (let k = 0; k < 4; k++) {                      // left, right, bottom, top (no closure: no garbage)
      const i = k >> 1, sg = (k & 1) ? -1 : 1, o = k * 4;
      p[o] = m[3] + sg * m[i]; p[o + 1] = m[7] + sg * m[4 + i]; p[o + 2] = m[11] + sg * m[8 + i]; p[o + 3] = m[15] + sg * m[12 + i];
    }
  }
  // is the box (x0..x1, y0..y1, z0..z1) at least partly inside the four side planes?
  _seen(x0, y0, z0, x1, y1, z1) {
    const p = this.planes;
    for (let i = 0; i < 16; i += 4) {
      const a = p[i], b = p[i + 1], c = p[i + 2];
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
    }
    return true;
  }
  _recordPieces(sw, i, cam, k, pxAt1m, det) {
    const r = sw.records, o = i * REC, f = r[o + R_FLAGS] | 0, kind = r[o + R_KIND] | 0;
    if (f & F_FOLDED) return;
    const half = r[o + R_HALF], depth = r[o + R_DEPTH];
    if (kind === K_LINE || kind === K_VOID) {
      const seg = this._segClip(r[o + R_X0], r[o + R_Z0], r[o + R_X1], r[o + R_Z1], f, this._seg || (this._seg = new Float64Array(4)));
      if (!seg) return;
      const ax = r[o + R_X0], az = r[o + R_Z0], dx = r[o + R_X1] - ax, dz = r[o + R_Z1] - az, Lr = Math.hypot(dx, dz) || 1, tx = dx / Lr, tz = dz / Lr;
      // the clipped run along the record (u from A)
      const u0 = (seg[0] - ax) * tx + (seg[1] - az) * tz, u1 = (seg[2] - ax) * tx + (seg[3] - az) * tz;
      const lo = Math.min(u0, u1), hi = Math.max(u0, u1);
      const mA = sw.mitre ? sw.mitre[i * 2] : 0, mB = sw.mitre ? sw.mitre[i * 2 + 1] : 0;
      const pend = (f & F_PENDING) !== 0, carved = half >= CARVE_HALF && kind === K_LINE;
      const a0f = r[o + R_A0];
      // the eye's liner offset: when the eye stands in a carved record's band, the liner on its side moves in
      const lx = (cam.x - ax) * tz - (cam.z - az) * tx;            // across, + to the left of A->B seen from above
      // the eye inside a carved cleft (below its rim, between its walls): the floor's liner is raised to just under
      // the eye, so that the land's coarse pieces that bridge the cleft below the eye fail there (from below, those
      // above the eye face away and are culled)
      const ue = (cam.x - ax) * tx + (cam.z - az) * tz;
      // (a line tapers to a point at each closed end: its half-width at u m along it, as the faces draw it)
      const Lrec = Math.hypot(dx, dz), hAt = u => half * taperAt(u, Lrec, half, f);
      const raise = carved && Math.abs(lx) < hAt(ue) && ue >= lo - 1 && ue <= hi + 1 && cam.y < this._ground(cam.x, cam.z) - 0.3 ? cam.y - 0.3 : 0;
      let u = lo;
      while (u < hi - 1e-3) {
        const px = ax + tx * u, pz = az + tz * u, gy = this._ground(px, pz);
        const dist = Math.max(1, Math.hypot(cam.x - px, cam.y - gy, cam.z - pz));
        let len = Math.min(16, Math.max(1.5, dist * k));         // (16 m at most: a lid is flat between its corners, the ground is not)
        const far = det >= 2 && dist > 1200;
        // (a hairline where the cut is under two pixels wide here: its thin ends, and all of it from far away. Judged
        // at the wider end of a normal piece, so a piece that opens from the point is drawn as faces as soon as it shows)
        const hl = Math.max(hAt(u), hAt(Math.min(hi, u + len)));
        const hair = pend || far || dist > this._hairBeyond || 2 * hl < 2 * pxAt1m * dist;
        if (hair) len *= 4;
        const u2 = Math.min(hi, u + len), qx = ax + tx * u2, qz = az + tz * u2;
        const pad = Math.max(half, 1) + 2;
        // (the box reaches the floor as the faces draw it: min(ground - depth, R_A0), so a cleft split to its foot keeps
        // its near walls from inside; a rift 400 m)
        const gq = this._ground(qx, qz), gl = Math.min(gy, gq), y0 = kind === K_VOID ? gl - 400 : Math.min(gl - Math.max(depth, 0), a0f) - 60;
        if (this._seen(Math.min(px, qx) - pad, y0, Math.min(pz, qz) - pad, Math.max(px, qx) + pad, Math.max(gy, gq) + 40, Math.max(pz, qz) + pad)) {
          let liner = 0;
          if (carved && hl >= CARVE_HALF && cam.y < gy && Math.abs(lx) > hl - CORE_IN && Math.abs(lx) < hl) liner = Math.sign(lx) * Math.min(Math.abs(lx) + 0.3, hl - 0.05);
          // (the raised floor liner only near the eye, and never above this piece's own ground: a cleft running on
          // downhill would otherwise float a depth-only plane over the land and the sky)
          // (and only on pieces beyond the eye's finest land, 28 m and more along: near pieces keep the floor's liner, so
          // particles, shadows and sword light at the player's feet are not hidden; it is for the coarse far land)
          const near = u2 > ue - 28 && u < ue + 28;
          const rz = raise && !near && u2 > ue - 80 && u < ue + 80 ? Math.min(raise, gl - 0.3) : 0;
          this._push(i, u, u2, (hair ? P_HAIR : 0) | P_LINE, u <= 1e-4 && (f & F_JOIN_A) ? mA : 0, u2 >= Lr - 1e-3 && (f & F_JOIN_B) ? mB : 0, liner, rz);
        }
        u = u2;
      }
    } else if (kind === K_SHAFT) {
      const x = r[o + R_X0], z = r[o + R_Z0], gy = this._ground(x, z), R = half;
      const dist = Math.max(1, Math.hypot(cam.x - x, cam.y - gy, cam.z - z)), hair = (f & F_PENDING) !== 0 || 2 * R < 2 * pxAt1m * dist;
      // (no raised liner in a shaft: the eye inside one is always near its walls and floor, where the land is fine)
      if (!this._seen(x - R - 2, Math.min(gy - depth, r[o + R_A0]) - 60, z - R - 2, x + R + 2, gy + 40, z + R + 2)) return;
      for (let q = 0; q < 4; q++) this._push(i, q, 0, (hair ? P_HAIR : 0) | P_SHAFT, 0, 0, 0, 0);
    } else if (kind === K_LEVEL) {
      if (f & F_PENDING) return;
      if (this.capDirty) { this.capDirty = false; this._capTiles(); }
      const cx = r[o + R_X0], cz = r[o + R_Z0], R = Math.min(half, 3 * this.size), y = r[o + R_Y], a0 = r[o + R_A0], sw2 = r[o + R_A1];
      const full = Math.abs(sw2) >= 6.2831;
      // cap tiles: each 64 m tile of the sector's box (in the window) that the sector touches and where ground stood
      // above the plane
      const nt = this.capN, T = CAP_TILE;
      const ti0 = Math.max(0, Math.floor((cx - R) / T)), tj0 = Math.max(0, Math.floor((cz - R) / T)), ti1 = Math.min(nt - 1, Math.floor((cx + R) / T)), tj1 = Math.min(nt - 1, Math.floor((cz + R) / T));
      for (let tj = tj0; tj <= tj1; tj++) for (let ti = ti0; ti <= ti1; ti++) {
        if (this.capMax[tj * nt + ti] <= y + 0.1) continue;
        const x0 = ti * T, z0 = tj * T;
        // the nearest point of the tile to the centre within R; and, for a sector, some part of the tile in the sweep
        const nx = Math.max(x0, Math.min(cx, x0 + T)), nz = Math.max(z0, Math.min(cz, z0 + T));
        if (Math.hypot(nx - cx, nz - cz) > R) continue;
        if (!full && !this._tileInSweep(cx, cz, R, a0, sw2, x0, z0, T)) continue;
        if (!this._seen(x0, y - 1, z0, x0 + T, y + 1, z0 + T)) continue;
        this._push(i, x0, z0, P_CAP, 0, 0, 0);
      }
      // walls along the arc (inside the window), split by distance as a line's are; and its two radial edges
      if (R < 2 * this.size) {           // (the arc only where it lies near the window; the edges below always)
        const sweep = full ? Math.PI * 2 : Math.abs(sw2), dir = sw2 < 0 ? -1 : 1;
        let a = 0;
        while (a < sweep - 1e-5) {
          const ang = a0 + dir * a, px = cx + Math.cos(ang) * R, pz = cz + Math.sin(ang) * R, gy = this._ground(px, pz);
          const dist = Math.max(1, Math.hypot(cam.x - px, cam.y - gy, cam.z - pz));
          const len = Math.min(24, Math.max(1.5, dist * k)), da = Math.min(sweep - a, len / R);
          if (px > -R && pz > -R && px < this.size + R && pz < this.size + R && gy > y - 50 &&
            this._seen(px - len, y - 1, pz - len, px + len, gy + 50, pz + len)) this._push(i, a, a + da, P_ARC, 0, 0, 0);
          a += da;
        }
      }
      if (!full) for (let e = 0; e < 2; e++) {
          const ang = e === 0 ? a0 : a0 + sw2, ex = Math.cos(ang), ez = Math.sin(ang);
          // (only the part of the edge inside the window: a whole-map Leveller's edges run 9 km)
          const seg = this._segClip(cx, cz, cx + ex * R, cz + ez * R, 0, this._seg || (this._seg = new Float64Array(4)));
          if (!seg) continue;
          let t = (seg[0] - cx) * ex + (seg[1] - cz) * ez; const tEnd = (seg[2] - cx) * ex + (seg[3] - cz) * ez;
          while (t < tEnd - 1e-3) {
            const px = cx + ex * t, pz = cz + ez * t, gy = this._ground(px, pz);
            const dist = Math.max(1, Math.hypot(cam.x - px, cam.y - gy, cam.z - pz)), len = Math.min(24, Math.max(1.5, dist * k)), t2 = Math.min(tEnd, t + len);
            if (this._seen(Math.min(px, cx + ex * t2) - 1, y - 1, Math.min(pz, cz + ez * t2) - 1, Math.max(px, cx + ex * t2) + 1, gy + 50, Math.max(pz, cz + ez * t2) + 1)) this._push(i, t, t2, P_EDGE | (e << 4), 0, 0, 0);
            t = t2;
          }
      }
    }
  }
  _ground(x, z) { return this.map.solidAt(Math.min(this.size - 1, Math.max(0, x)), Math.min(this.size - 1, Math.max(0, z))); }
  _inSweep(x, z, cx, cz, a0, sw) { let a = Math.atan2(z - cz, x - cx) - a0; if (sw < 0) a = -a; a = ((a % 6.283185) + 6.283185) % 6.283185; return a <= Math.abs(sw); }
  // does any part of the square (x0, z0, side T) lie within the sweep of the sector about (cx, cz)? (its corners and
  // middle, or a radial edge crossing it)
  _tileInSweep(cx, cz, R, a0, sw, x0, z0, T) {
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) if (this._inSweep(x0 + T * i / 2, z0 + T * j / 2, cx, cz, a0, sw)) return true;
    for (let e = 0; e < 2; e++) for (let s = 0; s <= 16; s++) {
      const ang = e === 0 ? a0 : a0 + sw;
      const t = R * s / 16, x = cx + Math.cos(ang) * t, z = cz + Math.sin(ang) * t;
      if (x >= x0 && x <= x0 + T && z >= z0 && z <= z0 + T) return true;
    }
    return false;
  }
}
