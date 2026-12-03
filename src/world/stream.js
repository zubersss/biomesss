// The world round the simulation's window (see region.js): built in tiles in the background while the player moves,
// and the window kept in step with the player.
//
// The window (1024 cells of 3 m) moves through the world in steps of STEP = 384 m. A tile is one step square
// (128 cells), built in a worker with a margin round it (so its edges agree with its neighbours'). The tiles all
// round the window are built ahead of time, nearest the player first; when the player has gone more than a step
// from the window's middle, the window moves a step that way (once the tiles of the strip coming in are ready):
// the window's arrays on this side are moved along, the strip is filled from its tiles, and whoever holds things in
// window coordinates (the simulation, the picture, the player, the powers) is told to move them by the same amount.
//
// Also kept here: the whole world at a coarse grain (1024 cells of 21 m), for what lies beyond the window: its
// height for the camera and a flyer, and a picture of it for the land drawn beyond the window.
import { WORLD, STEP, view } from './region.js';
import { CHUNK } from './scatter.js';

export const TILE_CELLS = 128;
const MARGIN = 64;
// what a tile holds, and in how many numbers per cell
const CH = { ground: 1, layers: 4, soil: 4, paint: 4, ice: 1, bloom: 1, bloomKind: 1, tall: 1, damp: 1 };

export class WorldStream {
  // meta: the place's (it must be a world); home: the window's corner as loaded (world m); spawn(): a new map worker
  constructor(meta, x0, z0, spawn, seed = 7) {
    this.meta = meta; this.seed = seed; this.id = meta.id;
    this.n = meta.n; this.cell = meta.size / meta.n; this.size = meta.size;
    this.x0 = x0; this.z0 = z0;                    // the window's corner in the world (m)
    this.tiles = new Map();                        // 'ti,tj' -> { ti, tj, state: 'wait' | 'build' | 'ready', data, used }
    this.workers = [];
    const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
    const nw = Math.max(1, Math.min(3, cores - 3));
    for (let i = 0; i < nw; i++) {
      const w = spawn(); w.busy = null;
      w.onmessage = e => this._done(w, e.data);
      w.onerror = e => { const t = w.busy; w.busy = null; if (t) { t.state = 'wait'; t.fails = (t.fails || 0) + 1; } this.error = 'tile builder failed: ' + (e.message || 'unknown'); };
      this.workers.push(w);
    }
    this.counter = 0; this.built = 0; this.buildMs = 0; this.moves = 0;
    this.error = null;
    this.maxTiles = 72;                            // tiles kept (each about 0.8 MB): the ring round the window and some
  }
  destroy() { for (const w of this.workers) w.terminate(); this.workers = []; this.tiles.clear(); }

  // ---- where the window should be
  // The window's corner, in steps, so that the player (in window metres) is within a step of its middle; kept within the world.
  wanted(px, pz) {
    const half = this.size / 2, maxC = WORLD - this.size;
    let x0 = this.x0, z0 = this.z0;
    if (px - half > STEP) x0 += STEP; else if (half - px > STEP) x0 -= STEP;
    if (pz - half > STEP) z0 += STEP; else if (half - pz > STEP) z0 -= STEP;
    x0 = Math.max(0, Math.min(maxC, x0)); z0 = Math.max(0, Math.min(maxC, z0));
    return [x0, z0];
  }

  // ---- tiles
  _key(ti, tj) { return ti + ',' + tj; }
  tile(ti, tj) { return this.tiles.get(this._key(ti, tj)); }
  // Asks for the tiles of a square of the world (in tiles), with a priority (lower first).
  want(ti0, tj0, ti1, tj1, pri) {
    const nt = WORLD / STEP;
    for (let tj = Math.max(0, tj0); tj <= Math.min(nt - 1, tj1); tj++) for (let ti = Math.max(0, ti0); ti <= Math.min(nt - 1, ti1); ti++) {
      const k = this._key(ti, tj);
      let t = this.tiles.get(k);
      if (!t) { t = { ti, tj, state: 'wait', data: null, used: 0, pri }; this.tiles.set(k, t); }
      t.pri = Math.min(t.pri, pri); t.used = this.counter;
    }
  }
  // Each frame: asks for the ring of tiles round the window (the side the player is nearest first), hands work to
  // idle workers, and forgets tiles no longer wanted.
  update(px, pz) {
    this.counter++;
    const T = this.n / TILE_CELLS, wi = this.x0 / STEP, wj = this.z0 / STEP;
    for (const t of this.tiles.values()) t.pri = 1e9;
    // the four strips just outside the window, and the corners; nearer the player sooner
    const near = (ti, tj) => Math.hypot((ti + 0.5) * STEP - (this.x0 + px), (tj + 0.5) * STEP - (this.z0 + pz));
    this.want(wi - 1, wj - 1, wi + T, wj - 1, 0); this.want(wi - 1, wj + T, wi + T, wj + T, 0);
    this.want(wi - 1, wj, wi - 1, wj + T - 1, 0); this.want(wi + T, wj, wi + T, wj + T - 1, 0);
    for (const t of this.tiles.values()) if (t.pri === 0) t.pri = near(t.ti, t.tj);
    // forget what is far and old
    if (this.tiles.size > this.maxTiles) {
      const old = [...this.tiles.values()].filter(t => t.state !== 'build' && t.pri === 1e9).sort((a, b) => a.used - b.used);
      for (let i = 0; i < old.length && this.tiles.size > this.maxTiles; i++) this.tiles.delete(this._key(old[i].ti, old[i].tj));
    }
    this._dispatch();
  }
  _dispatch() {
    for (const w of this.workers) {
      if (w.busy) continue;
      let best = null;
      for (const t of this.tiles.values()) if (t.state === 'wait' && t.pri < 1e9 && (t.fails || 0) < 3 && (!best || t.pri < best.pri)) best = t;
      if (!best) return;
      best.state = 'build'; w.busy = best; best.t0 = performance.now();
      w.postMessage({ id: this.id, seed: this.seed, view: view(best.ti * STEP, best.tj * STEP, TILE_CELLS, this.cell), margin: MARGIN, tag: this._key(best.ti, best.tj) });
    }
  }
  _done(w, d) {
    if (d.progress !== undefined) return;
    const t = w.busy; w.busy = null;
    if (!t) return;
    if (d.error) { t.state = 'wait'; t.fails = (t.fails || 0) + 1; this.error = d.error; }
    else {
      t.state = 'ready';
      t.data = {}; for (const k of Object.keys(CH)) if (d[k]) t.data[k] = d[k];
      t.data.sources = d.sources || []; t.data.plants = d.plants || null;
      this.built++; this.buildMs += performance.now() - t.t0;
      if (!this.tiles.has(this._key(t.ti, t.tj))) this.tiles.set(this._key(t.ti, t.tj), t);
    }
    this._dispatch();
  }
  // Whether the tiles a move of the window to (x0, z0) brings in are all ready.
  ready(x0, z0) { return this._incoming(x0, z0).every(([ti, tj]) => { const t = this.tile(ti, tj); return t && t.state === 'ready'; }); }
  _incoming(x0, z0) {
    const T = this.n / TILE_CELLS, out = [];
    const ai = x0 / STEP, aj = z0 / STEP, bi = this.x0 / STEP, bj = this.z0 / STEP;
    for (let tj = aj; tj < aj + T; tj++) for (let ti = ai; ti < ai + T; ti++) if (ti < bi || ti >= bi + T || tj < bj || tj >= bj + T) out.push([ti, tj]);
    return out;
  }
  // How many tiles are still to come before a move to (x0, z0) can be made (for the player's sake: a flyer far
  // ahead of the builders is slowed).
  missing(x0, z0) { let m = 0; for (const [ti, tj] of this._incoming(x0, z0)) { const t = this.tile(ti, tj); if (!t || t.state !== 'ready') m++; } return m; }

  // ---- the move itself
  // Moves the window to (x0, z0) (one step along one or both axes): moves the map's arrays along, fills what comes in
  // from the tiles, and returns the move in metres [dx, dz] (what everyone holding window coordinates must take off).
  move(map, x0, z0) {
    const n = this.n, di = (x0 - this.x0) / this.cell, dj = (z0 - this.z0) / this.cell;
    const inc = this._incoming(x0, z0);
    // move what stays
    for (const [k, ch] of Object.entries(CH)) { const a = map[k]; if (a) shiftArray(a, n, ch, di, dj); }
    shiftArray(map.cover, n, 1, di, dj);
    // fill what comes in, tile by tile
    for (const [ti, tj] of inc) {
      const t = this.tile(ti, tj), d = t.data;
      const ci = (ti * STEP - x0) / this.cell, cj = (tj * STEP - z0) / this.cell;
      for (const [k, ch] of Object.entries(CH)) {
        const a = map[k], b = d[k]; if (!a || !b) continue;
        for (let j = 0; j < TILE_CELLS; j++) a.set(b.subarray(j * TILE_CELLS * ch, (j + 1) * TILE_CELLS * ch), ((cj + j) * n + ci) * ch);
      }
      for (let j = 0; j < TILE_CELLS; j++) for (let i = 0; i < TILE_CELLS; i++) {
        const k = (cj + j) * n + ci + i;
        map.cover[k] = map.layers[k * 4] + map.layers[k * 4 + 1] + (map.ice ? map.ice[k] : 0);
      }
    }
    const dx = x0 - this.x0, dz = z0 - this.z0;
    const pre = this.prepared && this.prepared.x0 === x0 && this.prepared.z0 === z0 && this.prepared.from === map.plants ? this.prepared : this.prepare(map, x0, z0);
    map.sources = pre.sources; if (map.plants) map.plants = pre.plants;
    this.prepared = null;
    this.x0 = x0; this.z0 = z0; this.moves++;
    return [dx, dz];
  }
  // The springs and plants the window will hold after a move to (x0, z0): they never change, so this is worked out
  // as soon as the tiles are ready, ahead of the move (it is the slow part).
  prepare(map, x0, z0) {
    const dx = x0 - this.x0, dz = z0 - this.z0, inc = this._incoming(x0, z0);
    const sources = [];
    for (const s of map.sources) { const x = s.x - dx, z = s.z - dz; if (x >= 0 && z >= 0 && x < this.size && z < this.size) sources.push({ ...s, x, z }); }
    for (const [ti, tj] of inc) for (const s of this.tile(ti, tj).data.sources) sources.push({ ...s, x: s.x + ti * STEP - x0, z: s.z + tj * STEP - z0 });
    const plants = map.plants ? movePlants(map.plants, dx, dz, this.size, inc.map(([ti, tj]) => ({ pl: this.tile(ti, tj).data.plants, ox: ti * STEP - x0, oz: tj * STEP - z0 }))) : null;
    return (this.prepared = { x0, z0, from: map.plants, sources, plants });
  }
}

// Moves an array of n x n cells (ch numbers each) by di, dj cells: what was at (i + di, j + dj) is now at (i, j).
// What comes in at the far side is left as it was (the caller fills it).
export function shiftArray(a, n, ch, di, dj) {
  if (dj > 0) a.copyWithin(0, dj * n * ch, n * n * ch);
  else if (dj < 0) a.copyWithin(-dj * n * ch, 0, (n + dj) * n * ch);
  if (di > 0) for (let j = 0; j < n; j++) a.copyWithin(j * n * ch, (j * n + di) * ch, (j + 1) * n * ch);
  else if (di < 0) for (let j = 0; j < n; j++) a.copyWithin((j * n - di) * ch, j * n * ch, ((j + 1) * n + di) * ch);
}

// The window's plants after a move of (dx, dz) m: those still in it moved along, and those of the tiles coming in
// (each with its corner in the window, ox, oz), sorted into chunks again.
export function movePlants(pl, dx, dz, size, extra) {
  const perRow = Math.ceil(size / CHUNK), nc = perRow * perRow;
  const names = pl.kinds.map(k => k.name);
  for (const e of extra) if (e.pl) for (const k of e.pl.kinds) if (!names.includes(k.name)) names.push(k.name);
  // (two passes over typed arrays: count per chunk, then place; the plain way with lists took 25 ms for 100 000 plants)
  const srcs = [{ p: pl, ox: -dx, oz: -dz }, ...extra.map(e => ({ p: e.pl, ox: e.ox, oz: e.oz }))];
  let total = 0; for (const s of srcs) if (s.p) total += s.p.data.length / 4;
  const out = new Float32Array(total * 4), kinds = [];
  const count = new Int32Array(nc), at = new Int32Array(nc);
  let first = 0;
  for (const name of names) {
    count.fill(0);
    const runs = [];
    for (const s of srcs) { if (!s.p) continue; const kd = s.p.kinds.find(k => k.name === name); if (kd) runs.push([s, kd.chunks]); }
    const each = (fn) => {
      for (const [s, ch] of runs) { const d = s.p.data, ox = s.ox, oz = s.oz;
        for (let c = 0; c < ch.length; c += 4) for (let q = ch[c], e = ch[c] + ch[c + 1]; q < e; q++) {
          const x = d[q * 4] + ox, z = d[q * 4 + 1] + oz;
          if (x < 0 || z < 0 || x >= size || z >= size) continue;
          fn(((z / CHUNK) | 0) * perRow + ((x / CHUNK) | 0), x, z, d[q * 4 + 2], d[q * 4 + 3]);
        } }
    };
    each(c => count[c]++);
    const chunks = []; let p = first;
    for (let c = 0; c < nc; c++) { at[c] = p; if (count[c]) { chunks.push(p, count[c], ((c % perRow) + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK); p += count[c]; } }
    each((c, x, z, sz, o) => { const q = at[c]++ * 4; out[q] = x; out[q + 1] = z; out[q + 2] = sz; out[q + 3] = o; });
    first = p;
    kinds.push({ name, chunks: new Float32Array(chunks) });
  }
  return { data: out.subarray(0, first * 4), kinds, chunk: CHUNK };
}

// The whole world at a coarse grain, packed for the picture: per cell four 32-bit numbers: the height of the top of
// the solid land (float), the water's depth (float), and two of four bytes each: sand, snow, growth (fuel), canopy |
// rock, gravel, how green, tall grass.
export function packWorld(d) {
  const n = Math.round(Math.sqrt(d.ground.length)), out = new Uint32Array(n * n * 4), f = new Float32Array(out.buffer);
  const b = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  const wc = shoreCode(d, n);
  for (let k = 0; k < n * n; k++) {
    const L = d.layers, S = d.soil, P = d.paint;
    f[k * 4] = d.ground[k] + L[k * 4] + L[k * 4 + 1] + (d.ice ? d.ice[k] : 0);
    f[k * 4 + 1] = wc[k];
    out[k * 4 + 2] = b(Math.min(1, L[k * 4])) | (b(Math.min(1, L[k * 4 + 1] + (d.ice ? d.ice[k] : 0))) << 8) | (b(Math.min(1, S[k * 4])) << 16) | (b(Math.min(1, S[k * 4 + 3])) << 24);
    out[k * 4 + 3] = (P ? P[k * 4] | (P[k * 4 + 1] << 8) | (P[k * 4 + 3] << 24) : 0) | ((d.tall ? d.tall[k] : 0) << 16);
  }
  return { n, data: out };
}
// The water's number in the coarse world (read by painted.js farCode): over water its depth (m); over lake ice
// 8192 + the ice's thickness; over dry land minus the distance to the nearest water or ice, over 64 m (down to -1).
// Read smoothly between cells the shore is where it crosses nothing: a smooth line, not a blob round each wet cell,
// and the land just past it knows it is at the water's edge (wet and dark there, from afar).
function shoreCode(d, n) {
  const W = d.layers, I = d.ice, c = WORLD / n, out = new Float32Array(n * n), far = 1e9, dg = c * Math.SQRT2;
  for (let k = 0; k < n * n; k++) out[k] = W[k * 4 + 3] > 0 || (I && I[k] > 0.05) ? 0 : far;
  // (distances by two sweeps, straight and diagonal steps)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; let v = out[k]; if (v === 0) continue;
    if (i > 0) v = Math.min(v, out[k - 1] + c);
    if (j > 0) { v = Math.min(v, out[k - n] + c); if (i > 0) v = Math.min(v, out[k - n - 1] + dg); if (i < n - 1) v = Math.min(v, out[k - n + 1] + dg); }
    out[k] = v;
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i; let v = out[k]; if (v === 0) continue;
    if (i < n - 1) v = Math.min(v, out[k + 1] + c);
    if (j < n - 1) { v = Math.min(v, out[k + n] + c); if (i < n - 1) v = Math.min(v, out[k + n + 1] + dg); if (i > 0) v = Math.min(v, out[k + n - 1] + dg); }
    out[k] = v;
  }
  for (let k = 0; k < n * n; k++) {
    const w = W[k * 4 + 3];
    out[k] = w > 0 ? w : I && I[k] > 0.05 ? 8192 + Math.min(I[k], 64) : -Math.min(out[k], 64) / 64;
  }
  return out;
}
// Height of the top of the land anywhere in the world (world m), from the coarse world (bilinear).
export function coarseHeight(cw, x, z) {
  const n = cw.n, c = WORLD / n, f = cw.f || (cw.f = new Float32Array(cw.data.buffer));
  let fx = x / c - 0.5, fz = z / c - 0.5;
  fx = fx < 0 ? 0 : fx > n - 1.001 ? n - 1.001 : fx; fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * n + i) * 4;
  const a = f[k], b2 = f[k + 4], c2 = f[k + n * 4], d2 = f[k + n * 4 + 4];
  return a + (b2 - a) * u + (c2 - a + (d2 - c2 - b2 + a) * u) * v;
}
