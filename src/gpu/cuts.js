// The Sword's cuts on the GPU (sword-ground; DESIGN.md 3.5, 3.6, 3.8): the one-shot carve pass that writes the
// simulation's fields under each cut, and the faces that draw each cut exactly. Everything is made at load; in play
// only queue.writeBuffer into buffers made here. Idle (no records, no work): nothing runs, nothing is drawn.
import { L, layout, bindGroup, shader, checkPipeline } from './util.js';
import { Sim } from './sim.js';
import { CUT_GROUND, CUT_STATE, FACES } from './wgsl/cuts.js';
import { REC, EV, MAX_RECORDS, K_LINE, K_LEVEL, K_SHAFT, K_VOID, F_CARVED, F_REALM2, F_PENDING, F_FOLDED, F_SEAM, F_JOIN_A, F_JOIN_B,
  F_INFINITE, F_RAY, E_CUT, E_RELEASE, R_X0, R_Z0, R_X1, R_Z1, R_HALF, R_DEPTH, R_Y, R_KIND, R_FLAGS, R_BORN, R_A0, R_A1, R_ID,
  V_TYPE, V_KIND, V_REALM, V_X0, V_Z0, V_X1, V_Z1, V_HALF, V_DEPTH, V_Y, V_A0, V_A1, V_FLAGS, endsOf } from '../game/sword.js';
import { TILE_CELLS } from '../world/stream.js';

const MAX_RULES = 64, MAX_TILES = 4096, QUEUE = 1024, RF = 24;      // a queued rule: 16 floats + clip box (4) + rect cursor, rects, -, -
const MAX_PIECES = 4096, PIECE_FLOATS = 8;
const PIECE_M = 192;                                                 // a segment's rects: pieces at most 192 m long
const FIELDS_G = ['E', 'G', 'H', 'L'], FIELDS_S = ['S', 'X', 'V', 'F'], READ = ['H', 'G', 'E', 'L', 'V', 'S', 'X', 'D', 'F'];
const hyp = (a, b) => Math.sqrt(a * a + b * b);

export class Cuts {
  constructor(engine) {
    this.engine = engine; this.device = engine.device;
    this.nPieces = 0; this.stats = { rules: 0, tiles: 0, rects: 0, carves: 0, pieces: 0 };
  }

  async load(hdrFormat, depthState) {
    const device = this.device, sim = this.engine.sim, map = this.engine.map;
    this.sim = sim; this.n = sim.n; this.cell = map.cell; this.T = Math.ceil(this.n / 8); this.size = this.n * this.cell;
    // ---- the carve pass
    this.rulesU = device.createBuffer({ label: 'sword rules', size: 257 * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.rules = new Float32Array(257 * 4);
    this.tilesBuf = device.createBuffer({ label: 'sword tiles', size: MAX_TILES * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.tiles = new Uint32Array(MAX_TILES * 4);
    this.masks = new Uint32Array(this.T * this.T * 2); this.touched = new Int32Array(MAX_TILES); this.nTouched = 0;
    const kindOf = name => (sim.fields[name].format === 'r32float' ? 'unfilterable-float' : 'float');
    const ents = [L.ubo(0, 'c'), L.buf(1, 'c', true)];
    READ.forEach((f, i) => ents.push(L.tex(2 + i, 'c', kindOf(f))));
    ents.push(L.tex(11, 'c', 'unfilterable-float'));
    const lG = layout(device, 'sword carve ground', [...ents, ...FIELDS_G.map((f, i) => L.store(12 + i, sim.fields[f].format))]);
    const lS = layout(device, 'sword carve state', [...ents, ...FIELDS_S.map((f, i) => L.store(12 + i, sim.fields[f].format))]);
    const cp = async (label, lay, code) => { checkPipeline(label, [lay]); const m = await shader(device, label, code); return device.createComputePipelineAsync({ label, layout: device.createPipelineLayout({ bindGroupLayouts: [lay] }), compute: { module: m, entryPoint: 'main' } }); };
    // ---- the faces
    this.recBuf = device.createBuffer({ label: 'sword records', size: MAX_RECORDS * REC * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.pieceBuf = device.createBuffer({ label: 'sword pieces', size: MAX_PIECES * PIECE_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.pieces = new Float32Array(MAX_PIECES * PIECE_FLOATS);
    this.facesU = device.createBuffer({ label: 'sword faces', size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.fu = new Float32Array(16);
    const fEnts = [L.ubo(0, 'vf'), L.buf(1, 'vf', true), L.buf(2, 'vf', true)];
    ['H', 'D', 'L', 'V', 'S', 'X', 'E'].forEach((f, i) => fEnts.push(L.tex(3 + i, 'vf', kindOf(f))));
    fEnts.push(L.tex(10, 'vf', 'unfilterable-float'));
    const lF = layout(device, 'sword faces', fEnts);
    const layouts = [this.engine.lFrame, lF];
    checkPipeline('sword faces', layouts);
    const fm = await shader(device, 'sword faces', FACES);
    const rp = (label, vs, fs, targets) => device.createRenderPipelineAsync({ label, layout: device.createPipelineLayout({ bindGroupLayouts: layouts }),
      vertex: { module: fm, entryPoint: vs }, fragment: { module: fm, entryPoint: fs, targets }, primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: 'ccw' }, depthStencil: depthState });
    [this.pGround, this.pState, this.pColor, this.pLid] = await Promise.all([
      cp('sword carve ground', lG, CUT_GROUND), cp('sword carve state', lS, CUT_STATE),
      rp('sword faces', 'vsColor', 'fsColor', [{ format: hdrFormat }]), rp('sword lids', 'vsLid', 'fsLid', [{ format: hdrFormat, writeMask: 0 }])]);
    // bind groups for every schedule and step of the cycle (the current copies after the step: as viewAt has them)
    this.bgG = []; this.bgS = []; this.bgF = []; this.copies = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) {
      const cur = f => sim.fields[f].tex[sim.fields[f].curAt(c, k)], oth = f => sim.fields[f].tex[1 - sim.fields[f].curAt(c, k)];
      const reads = [this.rulesU, this.tilesBuf, ...READ.map(f => cur(f).view), sim.tGround.view];
      this.bgG.push(bindGroup(device, `sword carve ground ${k}.${c}`, lG, [...reads, ...FIELDS_G.map(f => oth(f).view)]));
      this.bgS.push(bindGroup(device, `sword carve state ${k}.${c}`, lS, [...reads, ...FIELDS_S.map(f => oth(f).view)]));
      this.copies.push([...FIELDS_G, ...FIELDS_S].map(f => [oth(f), cur(f)]));
      this.bgF.push(bindGroup(device, `sword faces ${k}.${c}`, lF, [this.facesU, this.recBuf, this.pieceBuf, ...['H', 'D', 'L', 'V', 'S', 'X', 'E'].map(f => cur(f).view), sim.tGround.view]));
    }
    // ---- the queue of rules (window metres), the frame's rect copies, the folds seen, the strips to re-bake
    this.q = new Float32Array(QUEUE * RF); this.nq = 0;
    this.rect = new Float32Array(4);
    this.copyRects = new Int32Array(MAX_TILES * 4); this.nCopy = 0;
    this.folded = new Set();
    this.strips = []; this.keptNow = null;
    this.slotOf = new Int32Array(QUEUE);
    this._recGen = -1; this._pieceKey = new Float32Array(8).fill(NaN); this._warmed = false;
    this.rules[256 * 4] = this.cell; this.rules[256 * 4 + 1] = this.n;
    this._copySrc = { texture: null, origin: [0, 0, 0] }; this._copyDst = { texture: null, origin: [0, 0, 0] }; this._copySize = [0, 0, 1];
  }

  // ---- the queue
  _push(rule16, mode, push, trough, cx0 = -1e9, cz0 = -1e9, cx1 = 1e9, cz1 = 1e9) {
    if (this.nq >= QUEUE) return;
    const o = this.nq++ * RF, q = this.q;
    for (let k = 0; k < 16; k++) q[o + k] = rule16[k];
    q[o + 11] = mode; q[o + 12] = push; q[o + 13] = trough;
    q[o + 16] = cx0; q[o + 17] = cz0; q[o + 18] = cx1; q[o + 19] = cz1; q[o + 20] = 0; q[o + 21] = -1;
  }
  // A rule from an event (rule layout of 3.5)
  _fromEvent(ev, k, mode) {
    const o = k * EV, r = this._r || (this._r = new Float32Array(16));
    r[0] = ev[o + V_X0]; r[1] = ev[o + V_Z0]; r[2] = ev[o + V_X1]; r[3] = ev[o + V_Z1];
    r[4] = ev[o + V_HALF]; r[5] = ev[o + V_DEPTH]; r[6] = ev[o + V_Y]; r[7] = ev[o + V_KIND];
    r[8] = ev[o + V_A0]; r[9] = ev[o + V_A1]; r[10] = ev[o + V_FLAGS]; r[11] = mode; r[12] = r[13] = r[14] = r[15] = 0;
    return r;
  }
  _fromRecord(rec, i) {
    const o = i * REC, r = this._r || (this._r = new Float32Array(16));
    r[0] = rec[o + R_X0]; r[1] = rec[o + R_Z0]; r[2] = rec[o + R_X1]; r[3] = rec[o + R_Z1]; r[4] = rec[o + R_HALF]; r[5] = rec[o + R_DEPTH];
    r[6] = rec[o + R_Y]; r[7] = rec[o + R_KIND]; r[8] = rec[o + R_A0]; r[9] = rec[o + R_A1]; r[10] = rec[o + R_FLAGS]; r[11] = 0; r[12] = r[13] = r[14] = r[15] = 0;
    return r;
  }
  // The part of a line inside the window: [t0, t1] as parameters of A -> B, into this.rect (x0, z0, x1, z1); false: none
  _clip(ax, az, bx, bz, ends, pad) {
    const S = this.size, dx = bx - ax, dz = bz - az;
    let t0 = ends === 1 ? -1e9 : 0, t1 = ends === 0 ? 1 : 1e9;
    const slab = (p, d) => { if (Math.abs(d) < 1e-9) return p >= -pad && p <= S + pad; let u0 = (-pad - p) / d, u1 = (S + pad - p) / d; if (u0 > u1) { const t = u0; u0 = u1; u1 = t; } t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); return t0 <= t1; };
    if (!slab(ax, dx) || !slab(az, dz)) return false;
    const c = this.rect; c[0] = ax + dx * t0; c[1] = az + dz * t0; c[2] = ax + dx * t1; c[3] = az + dz * t1;
    return true;
  }
  // Rect j of queued rule at offset o (window metres, clipped to its clip box and the window, snapped to tiles):
  // into this._tr as tile ranges i0, j0, i1, j1 (exclusive); returns the number of rects, or false for j past them
  _rectOf(o, j) {
    const q = this.q, kind = q[o + 7], half = q[o + 4], S = this.size, tm = this.cell * 8, tr = this._tr || (this._tr = new Int32Array(4));
    let x0, z0, x1, z1, n = 1;
    if (kind === K_LINE || kind === K_VOID) {
      if (!this._clip(q[o], q[o + 1], q[o + 2], q[o + 3], endsOf(q[o + 10]), 0)) return 0;
      const c = this.rect, L = hyp(c[2] - c[0], c[3] - c[1]); n = Math.max(1, Math.ceil(L / PIECE_M));
      if (j >= n) return n;
      const t0 = j / n, t1 = (j + 1) / n, w = Math.max(half, 1.6) + 6;
      const ax = c[0] + (c[2] - c[0]) * t0, az = c[1] + (c[3] - c[1]) * t0, bx = c[0] + (c[2] - c[0]) * t1, bz = c[1] + (c[3] - c[1]) * t1;
      x0 = Math.min(ax, bx) - w; z0 = Math.min(az, bz) - w; x1 = Math.max(ax, bx) + w; z1 = Math.max(az, bz) + w;
    } else {
      const R = half + (kind === K_LEVEL ? 2.2 + 3 : 6);
      const bx0 = Math.max(q[o] - R, q[o + 16], 0), bz0 = Math.max(q[o + 1] - R, q[o + 17], 0), bx1 = Math.min(q[o] + R, q[o + 18], S), bz1 = Math.min(q[o + 1] + R, q[o + 19], S);
      if (bx0 >= bx1 || bz0 >= bz1) return 0;
      // rows at most 64 cells deep and 512 wide
      const rowM = 64 * this.cell, colM = 512 * this.cell, nr = Math.ceil((bz1 - bz0) / rowM), nc = Math.ceil((bx1 - bx0) / colM); n = nr * nc;
      if (j >= n) return n;
      const rj = Math.floor(j / nc), cj = j % nc;
      x0 = bx0 + cj * colM; x1 = Math.min(bx1, x0 + colM); z0 = bz0 + rj * rowM; z1 = Math.min(bz1, z0 + rowM);
    }
    x0 = Math.max(x0, q[o + 16], 0); z0 = Math.max(z0, q[o + 17], 0); x1 = Math.min(x1, q[o + 18], S); z1 = Math.min(z1, q[o + 19], S);
    if (x0 >= x1 || z0 >= z1) { tr[0] = tr[1] = tr[2] = tr[3] = 0; return n; }
    tr[0] = Math.max(0, Math.floor(x0 / tm)); tr[1] = Math.max(0, Math.floor(z0 / tm)); tr[2] = Math.min(this.T, Math.ceil(x1 / tm)); tr[3] = Math.min(this.T, Math.ceil(z1 / tm));
    return n;
  }

  // ---- the frame's carve: right after sim.step, into the same encoder (3.5)
  encode(enc, sw) {
    if (!sw) return;
    const ev = sw.events, rec = sw.records;
    // this frame's events: a fresh cut (mode 0), a release (mode 1)
    for (let k = 0; k < sw.nEvents; k++) {
      const o = k * EV, type = ev[o + V_TYPE], kind = ev[o + V_KIND];
      if (type === E_CUT) {
        const r = this._fromEvent(ev, k, 0);
        this._push(r, 0, kind === K_LEVEL ? 0 : ev[o + V_REALM] === 2 ? 8 : 4, 0);
      } else if (type === E_RELEASE && (kind === K_LINE || kind === K_SHAFT)) {
        const half = ev[o + V_HALF], depth = ev[o + V_DEPTH];
        this._push(this._fromEvent(ev, k, 1), 1, 0, half < 6.5 ? Math.min(2, half * Math.min(depth, 1e3) / Math.max(half, 1.6)) : 0);
      }
    }
    // folds: records newly folded (a LEVEL needs no rule)
    if (sw.gen !== this._foldGen) {
      this._foldGen = sw.gen;
      for (let i = 0; i < sw.count; i++) {
        const o = i * REC, f = rec[o + R_FLAGS] | 0, id = rec[o + R_ID];
        if (!(f & F_FOLDED) || this.folded.has(id)) continue;
        this.folded.add(id);
        if (rec[o + R_KIND] === K_LINE || rec[o + R_KIND] === K_SHAFT) this._push(this._fromRecord(rec, i), 3, 0, 0);
      }
      if (this.folded.size > 4096) this.folded.clear();
    }
    // strips the window brought in: every live record with a scar or a carve re-baked there (3.8)
    if (this.strips.length) this._rebake(sw);
    if (sw.warm > 0 && !this._warmed) { this._warmed = true; this._run(enc, true); return; }
    if (this.nq) this._run(enc, false);
  }
  _rebake(sw) {
    const rec = sw.records, now = performance.now(), C = TILE_CELLS * this.cell, kept = this.keptNow;
    for (const s of this.strips) {
      // the strip in pieces of a kept piece's size along its length; each kept or not (with the Sword's clock at its keep)
      const along = s[2] - s[0] > s[3] - s[1], len = along ? s[2] - s[0] : s[3] - s[1], np = Math.max(1, Math.round(len / C));
      const keptAt = new Float64Array(np).fill(-Infinity);
      if (kept) for (let k = 0; k < kept.length; k += 3) {
        const x = kept[k] * this.cell, z = kept[k + 1] * this.cell;
        if (x < s[0] - 1 || x >= s[2] - 1 || z < s[1] - 1 || z >= s[3] - 1) continue;
        const pi = Math.floor(((along ? x - s[0] : z - s[1]) + 1) / C); if (pi >= 0 && pi < np) keptAt[pi] = sw.clock - (now - kept[k + 2]) / 1000;
      }
      for (let i = 0; i < sw.count; i++) {
        const o = i * REC, f = rec[o + R_FLAGS] | 0, kind = rec[o + R_KIND];
        if (f & (F_FOLDED | F_PENDING)) continue;
        const born = rec[o + R_BORN];
        // runs of pieces to bake (not kept, or kept before this record was made)
        let a = -1;
        for (let p = 0; p <= np; p++) {
          const want = p < np && !(keptAt[p] > born);
          if (want && a < 0) a = p;
          if (!want && a >= 0) {
            const lo = (along ? s[0] : s[1]) + a * C, hi = Math.min((along ? s[0] : s[1]) + p * C, along ? s[2] : s[3]);
            const r = this._fromRecord(rec, i);
            if (along) this._push(r, 2, 0, 0, lo, s[1], hi, s[3]); else this._push(r, 2, 0, 0, s[0], lo, s[2], hi);
            a = -1;
          }
        }
      }
    }
    this.strips.length = 0; this.keptNow = null;
  }
  // Takes rules from the queue until 64 rules or 4096 tiles (a rule is never split, unless one alone is wider than
  // the frame: a level or a re-bake, whose rules compose by max), marks the frame's unique tiles, dispatches both
  // pipelines over them, copies the rects back and wakes the simulation.
  _run(enc, warm) {
    const sim = this.sim, T = this.T, masks = this.masks, q = this.q;
    let slots = 0, tiles = 0; this.nTouched = 0; this.nCopy = 0;
    const mark = (tr, slot) => {
      for (let j = tr[1]; j < tr[3]; j++) for (let i = tr[0]; i < tr[2]; i++) {
        const t = j * T + i;
        if (masks[t * 2] === 0 && masks[t * 2 + 1] === 0) { if (this.nTouched >= MAX_TILES) return; this.touched[this.nTouched++] = t; }
        if (slot >= 0) { if (slot < 32) masks[t * 2] |= 1 << slot; else masks[t * 2 + 1] |= 1 << (slot - 32); }
      }
      if (this.nCopy < MAX_TILES) { const c = this.nCopy++ * 4; this.copyRects[c] = tr[0]; this.copyRects[c + 1] = tr[1]; this.copyRects[c + 2] = tr[2]; this.copyRects[c + 3] = tr[3]; }
    };
    let taken = 0;
    if (warm) { const tr = this._tr || (this._tr = new Int32Array(4)); tr[0] = 0; tr[1] = 0; tr[2] = 1; tr[3] = 1; mark(tr, -1); }
    else {
      for (; taken < this.nq && slots < MAX_RULES; taken++) {
        const o = taken * RF;
        let start = q[o + 20], n = this._rectOf(o, 0), need = 0;
        for (let j = start; j < n; j++) { this._rectOf(o, j); const tr = this._tr; need += (tr[2] - tr[0]) * (tr[3] - tr[1]); }
        if (need === 0) continue;
        const splittable = q[o + 7] === K_LEVEL || q[o + 11] === 2;
        if (tiles + need > MAX_TILES && !(splittable && tiles === 0 && need > MAX_TILES) && tiles > 0) break;
        const slot = slots++, so = slot * 16, R = this.rules;
        for (let k = 0; k < 16; k++) R[so + k] = q[o + k];
        R[so + 11] = q[o + 11]; R[so + 12] = q[o + 12]; R[so + 13] = q[o + 13];
        let j = start;
        for (; j < n; j++) {
          this._rectOf(o, j); const tr = this._tr, c = (tr[2] - tr[0]) * (tr[3] - tr[1]);
          if (c === 0) continue;
          if (tiles + c > MAX_TILES && tiles > 0) break;
          mark(tr, slot); tiles += c;
        }
        if (j < n) { q[o + 20] = j; break; }           // (the rest of a wide rule waits for the next frames)
      }
      // the queue moves on
      if (taken) { q.copyWithin(0, taken * RF, this.nq * RF); this.nq -= taken; }
      if (!this.nTouched) return;
    }
    // the frame's unique tiles, each once, with its rules' mask
    const tl = this.tiles;
    for (let k = 0; k < this.nTouched; k++) {
      const t = this.touched[k]; tl[k * 4] = t % T; tl[k * 4 + 1] = Math.floor(t / T); tl[k * 4 + 2] = masks[t * 2]; tl[k * 4 + 3] = masks[t * 2 + 1];
      masks[t * 2] = 0; masks[t * 2 + 1] = 0;
    }
    const dev = this.device;
    dev.queue.writeBuffer(this.tilesBuf, 0, tl, 0, this.nTouched * 4);
    dev.queue.writeBuffer(this.rulesU, 0, this.rules);
    const g = sim.schedule * Sim.CYCLE + sim.phase;
    const pass = enc.beginComputePass({ label: 'sword carve' });
    pass.setPipeline(this.pGround); pass.setBindGroup(0, this.bgG[g]); pass.dispatchWorkgroups(this.nTouched);
    pass.setPipeline(this.pState); pass.setBindGroup(0, this.bgS[g]); pass.dispatchWorkgroups(this.nTouched);
    pass.end();
    // the rects back from the other copies to the current ones, for the 8 fields
    const cps = this.copies[g], src = this._copySrc, dst = this._copyDst, sz = this._copySize, n = this.n;
    for (let r = 0; r < this.nCopy; r++) {
      const c = r * 4, x = this.copyRects[c] * 8, y = this.copyRects[c + 1] * 8;
      src.origin[0] = dst.origin[0] = x; src.origin[1] = dst.origin[1] = y;
      sz[0] = Math.min(n, this.copyRects[c + 2] * 8) - x; sz[1] = Math.min(n, this.copyRects[c + 3] * 8) - y;
      if (sz[0] <= 0 || sz[1] <= 0) continue;
      for (const [a, b] of cps) { src.texture = a; dst.texture = b; enc.copyTextureToTexture(src, dst, sz); }
    }
    this.stats.rules = slots; this.stats.tiles = this.nTouched; this.stats.rects = this.nCopy; this.stats.carves++;
    this.engine.counts.passes++;
    if (!warm) sim.wake();
  }

  // ---- the faces: the piece list (rebuilt only when the eye or the records changed), the records, the uniforms
  prepare(cam, sw, w, h) {
    this.nPieces = 0;
    if (!sw || this.engine.parts.sword === false) return;
    const dev = this.device;
    if (!sw.count && !(sw.warm > 0)) { this._pieceKey[0] = NaN; return; }
    if (sw.gen !== this._recGen) { this._recGen = sw.gen; if (sw.count) dev.queue.writeBuffer(this.recBuf, 0, sw.records, 0, sw.count * REC); }
    const key = this._pieceKey, detail = this.engine.swordDetail || 0;
    const moved = !(Math.abs(cam.x - key[0]) < 1 && Math.abs(cam.y - key[1]) < 1 && Math.abs(cam.z - key[2]) < 1 && cam.dx * key[3] + cam.dy * key[4] + cam.dz * key[5] > 0.99996 && key[6] === sw.gen && key[7] === detail);
    if (moved) {
      key[0] = cam.x; key[1] = cam.y; key[2] = cam.z; key[3] = cam.dx; key[4] = cam.dy; key[5] = cam.dz; key[6] = sw.gen; key[7] = detail;
      this._build(cam, sw, h, detail);
      if (this._nBuilt) dev.queue.writeBuffer(this.pieceBuf, 0, this.pieces, 0, this._nBuilt * PIECE_FLOATS);
    }
    this.nPieces = this._nBuilt || 0;
    if (!this.nPieces && sw.warm > 0) {
      const p = this.pieces; p.fill(0, 0, 8); p[3] = 15; dev.queue.writeBuffer(this.pieceBuf, 0, p, 0, 8); this.nPieces = 1; this._pieceKey[0] = NaN; this._nBuilt = 0;
    }
    if (!this.nPieces) return;
    const fu = this.fu;
    fu[0] = sw.clock; fu[1] = this.nPieces; fu[2] = 1.5; fu[3] = detail;
    fu[4] = 1.0; fu[5] = 0.835; fu[6] = 0.416; fu[7] = 1; fu[8] = 0.91; fu[9] = 0.94; fu[10] = 1.0; fu[11] = 1;
    dev.queue.writeBuffer(this.facesU, 0, fu);
  }
  _build(cam, sw, h, detail) {
    const rec = sw.records, P = this.pieces, S = this.size, fac = detail ? 0.06 : 0.03;
    const mpp = 2 * Math.tan((cam.fov * (cam.fovScale || 1)) / 2) / Math.max(1, h);
    let n = 0;
    const put = (r, u0, u1, kind, m0, m1, liner, hair) => {
      if (n >= MAX_PIECES) return false;
      const o = n++ * PIECE_FLOATS; P[o] = r; P[o + 1] = u0; P[o + 2] = u1; P[o + 3] = kind; P[o + 4] = m0; P[o + 5] = m1; P[o + 6] = liner; P[o + 7] = hair; return true;
    };
    const ex = cam.x, ey = cam.y, ez = cam.z, fx = cam.dx, fy = cam.dy, fz = cam.dz;
    const behind = (x, y, z, rad) => (x - ex) * fx + (y - ey) * fy + (z - ez) * fz < -rad;
    for (let i = 0; i < sw.count && n < MAX_PIECES; i++) {
      const o = i * REC, f = rec[o + R_FLAGS] | 0, kind = rec[o + R_KIND], half = rec[o + R_HALF];
      if (f & F_FOLDED) continue;
      if (kind === K_LINE || kind === K_VOID) {
        const ax = rec[o + R_X0], az = rec[o + R_Z0], bx = rec[o + R_X1], bz = rec[o + R_Z1], L = hyp(bx - ax, bz - az) || 1e-3, tx = (bx - ax) / L, tz = (bz - az) / L;
        let u0 = 0, u1 = L;
        const ends = endsOf(f);
        if (ends) { if (!this._clip(ax, az, bx, bz, ends, 0)) continue; const c = this.rect; u0 = (c[0] - ax) * tx + (c[1] - az) * tz; u1 = (c[2] - ax) * tx + (c[3] - az) * tz; }
        const y = sw.powers && sw.powers.map ? sw.powers.map.solidAt(ax, az) : ey;
        // the eye inside a carved record's band: its liner stands just beyond the eye
        const ve = -(ex - ax) * tz + (ez - az) * tx, ue = (ex - ax) * tx + (ez - az) * tz;
        const inBand = (f & F_CARVED) && half >= 6.5 && Math.abs(ve) > half - 4.25 && Math.abs(ve) < half && ue > u0 - 5 && ue < u1 + 5;
        const liner = inBand ? Math.min(Math.abs(ve) + 0.3, half - 0.05) : 0;
        let u = u0;
        while (u < u1 - 1e-4 && n < MAX_PIECES) {
          const px = ax + tx * u, pz = az + tz * u, d = hyp(px - ex, pz - ez) + Math.abs(y - ey) * 0.5;
          let len = Math.min(24, Math.max(1.5, d * fac));
          if (detail >= 2 && d > 1200) len = Math.min(96, len * 4);
          const ue2 = Math.min(u1, u + len);
          const mx = ax + tx * (u + ue2) / 2, mz = az + tz * (u + ue2) / 2;
          if (!behind(mx, y, mz, (ue2 - u) + half + 80)) {
            const kerfPx = 2 * half / Math.max(1e-3, d * mpp);
            const hair = (f & (F_PENDING | F_SEAM)) || kerfPx < 2 || (detail >= 2 && d > 1200) ? 1 : 0;
            const m0 = u === 0 && (f & F_JOIN_A) ? sw.mitre[i * 2] : 0, m1 = ue2 >= L - 1e-4 && (f & F_JOIN_B) ? sw.mitre[i * 2 + 1] : 0;
            put(i, u, ue2, 0, m0, m1, liner, hair);
          }
          u = ue2;
        }
      } else if (kind === K_SHAFT) {
        if (f & F_PENDING) continue;
        for (let k = 0; k < 4; k++) put(i, k, 0, 1, 0, 0, 0, 0);
      } else if (kind === K_LEVEL) {
        if (f & F_PENDING) continue;
        const cx = rec[o + R_X0], cz = rec[o + R_Z0], R = half, a0 = rec[o + R_A0], sw2 = rec[o + R_A1], full = Math.abs(sw2) >= 6.283;
        const inSec = (x, z) => { const dx = x - cx, dz = z - cz, d = hyp(dx, dz); if (d > R) return false; if (full || d < 1) return true; let a = Math.atan2(dz, dx) - a0; if (sw2 < 0) a = -a; a = ((a % 6.2832) + 6.2832) % 6.2832; return a <= Math.abs(sw2) + 0.05; };
        // cap tiles of 64 m that the sector touches, within 2000 m of the eye
        const T = 64, x0 = Math.max(0, Math.floor((cx - R) / T) * T), z0 = Math.max(0, Math.floor((cz - R) / T) * T), x1 = Math.min(S, cx + R), z1 = Math.min(S, cz + R);
        for (let x = x0; x < x1 && n < MAX_PIECES; x += T) for (let z = z0; z < z1 && n < MAX_PIECES; z += T) {
          if (hyp(x + T / 2 - ex, z + T / 2 - ez) > 2000) continue;
          const touch = inSec(x + T / 2, z + T / 2) || inSec(x, z) || inSec(x + T, z) || inSec(x, z + T) || inSec(x + T, z + T) || (cx >= x && cx <= x + T && cz >= z && cz <= z + T) ||
            (hyp(Math.max(x, Math.min(cx, x + T)) - cx, Math.max(z, Math.min(cz, z + T)) - cz) <= R && full);
          if (touch) put(i, x, z, 2, 0, 0, T, 0);
        }
        if (R < 5000) {
          // walls along the arc, and along the radial edges of a sector
          const arc = Math.abs(sw2) * R; let a = 0;
          while (a < arc - 1e-3 && n < MAX_PIECES) {
            const b0 = a0 + Math.sign(sw2 || 1) * a / R, px = cx + Math.cos(b0) * R, pz = cz + Math.sin(b0) * R, d = hyp(px - ex, pz - ez);
            const len = Math.min(24, Math.max(1.5, d * fac)), b1 = a0 + Math.sign(sw2 || 1) * Math.min(arc, a + len) / R;
            if (d < 2500) put(i, Math.min(b0, b1), Math.max(b0, b1), 3, 0, 0, 0, 0);
            a += len;
          }
          if (!full) for (let e = 0; e < 2; e++) { let r0 = 0; while (r0 < R && n < MAX_PIECES) { const r1 = Math.min(R, r0 + 24); put(i, r0, r1, 4, e, 0, 0, 0); r0 = r1; } }
        }
      }
    }
    this._nBuilt = n; this.stats.pieces = n;
  }
  draw(mp, c) {
    if (!this.nPieces) return;
    const g = this.sim.schedule * Sim.CYCLE + this.sim.phase;
    mp.setPipeline(this.pColor); mp.setBindGroup(1, this.bgF[g]); mp.draw(36, this.nPieces);
    mp.setPipeline(this.pLid); mp.draw(72, this.nPieces);
    if (c) { c.draws += 2; c.tris += this.nPieces * 36; }
  }

  // The window moved by (dx, dz) m: queued rules move with it; the incoming strips are re-baked on the next frame
  // (after the Sword's own records have moved), the strips restored from kept pieces only for records made since.
  shift(dx, dz) {
    const q = this.q;
    for (let k = 0; k < this.nq; k++) {
      const o = k * RF; q[o] -= dx; q[o + 1] -= dz;
      if (q[o + 7] === K_LINE || q[o + 7] === K_VOID) { q[o + 2] -= dx; q[o + 3] -= dz; }
      if (q[o + 16] > -1e8) { q[o + 16] -= dx; q[o + 18] -= dx; } if (q[o + 17] > -1e8) { q[o + 17] -= dz; q[o + 19] -= dz; }
    }
    const S = this.size;
    if (dx > 0) this.strips.push([S - dx, 0, S, S]); else if (dx < 0) this.strips.push([0, 0, -dx, S]);
    if (dz > 0) this.strips.push([0, S - dz, S, S]); else if (dz < 0) this.strips.push([0, 0, S, -dz]);
    const lk = this.sim.lastKept; this.keptNow = lk && lk.length ? lk.slice() : null; if (lk) lk.length = 0;
    this._pieceKey[0] = NaN;
  }
  reset() { this.nq = 0; this.strips.length = 0; this.keptNow = null; this.folded.clear(); this.nPieces = 0; this._nBuilt = 0; this._pieceKey[0] = NaN; this._recGen = -1; }
}
