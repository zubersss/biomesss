// The weather's own clouds, as seeds (after Dobashi et al.'s cloud automaton as lukaciko/CloudRenderer has it, MIT,
// (c) 2013 Luka Cindro: cloud keeps forming inside a seed and evaporating outside it; the idea only, written anew).
// A seed is one cloud the weather wants: a place, a size, how much of it stands. The simulated cloud body (the cloud
// volume, wgsl/cloudbody.js CLOUD_BODY) grows cloud inside the seeds and lets it go outside them; the far sky is drawn
// from the same seeds; the powers leave their lasting marks on them (a hole burnt, cloud gathered, a storm).
//
// One seed per cell of a grid of SEED_GRID x SEED_GRID cells of SEED_CELL metres laid over the world (it repeats with
// the world's width), in a frame that DRIFTS with the wind aloft: a seed's place in the world is
// (x + drift.x, z + drift.z) mod SEED_PERIOD. So the list hardly changes from frame to frame: clouds are born, live
// some ten minutes and die where they stand in the drifting air, and the whole sky moves by `drift` alone.
//
// The list (`data`, SEED_FLOATS numbers per seed, row by row: seed (i, j) at (j * SEED_GRID + i) * SEED_FLOATS):
//   0 x, 1 z   its middle, metres in the drifting frame, always inside its own grid cell's reach:
//              |x - (i + 0.5) * SEED_CELL| <= 0.5 * SEED_CELL (so the 3 x 3 cells round any spot hold every seed that
//              can reach it: r <= SEED_CELL)
//   2 r        its radius on the map (m)
//   3 h        how thick its cloud grows at its middle (m)
//   4 s        how much of it stands: 0 none .. 1 all of it; over 1 it is heavy and rains (a storm's: up to 2)
//   5 base     its base against the layer's own (m; negative: lower)
//   6 flat     its shape: 0 a heap (a dome over a flat base) .. 1 a deck (flat-topped, the same thickness to its rim)
//   7 lump     a number 0..1 of its own, for whatever draws it to make it unlike its neighbours
// Storms (`storms`, STORM_FLOATS numbers each, up to STORM_MAX): 0 x, 1 z (WORLD metres, not drifting), 2 the radius of
// its cloud (m), 3 how strong 0..1 (0: none), 4..7 spare: made by setStorms from the storm power's list
// (engine.skyFx.storms, notes/storm.md "Interface for the clouds"). A storm gathers the seeds under it, stacks them and
// makes them heavy (in the list above).
// Everything follows the weather's clock and the powers alone: the same play gives the same sky.
export const SEED_GRID = 32, SEED_CELL = 672, SEED_PERIOD = SEED_GRID * SEED_CELL;     // 21504 m: the world's width
export const SEED_FLOATS = 8, SEED_COUNT = SEED_GRID * SEED_GRID;
export const STORM_MAX = 4, STORM_FLOATS = 8;
// (the storm power's list: slots of LIST_FLOATS numbers: x, z (world m), radius (1e5: the whole map), strength, grown, ...)
const LIST_FLOATS = 12;
// How long a mark of the powers on a seed lasts (s: down to a third after this long), and how fast the sky's own
// weather systems change (s per step of the slow noise).
const MARK_TAU = 240, REGION_T = 900, REGION_L = 4;
// How many seeds are worked out afresh each step of the simulation (all of them in SEED_COUNT / ROUND steps).
const ROUND = 128;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mod = (a, m) => a - Math.floor(a / m) * m;
// A number 0..1 from four whole numbers (the same everywhere, every time).
export function seedHash(i, j, n, k) {
  let h = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(n, 83492791) ^ Math.imul(k, 0x9E3779B1);
  h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export class CloudSeeds {
  // place: the place's cloud figures (main.js CLOUDS): cover, coverK, type, thick, base
  constructor(place = {}) {
    this.place = place;
    this.data = new Float32Array(SEED_COUNT * SEED_FLOATS);
    this.storms = new Float32Array(STORM_MAX * STORM_FLOATS);
    this.drift = [0, 0];                         // how far the drifting frame has moved (m, wrapped at SEED_PERIOD)
    this.clock = 0;                              // the sky's own clock (s)
    this.burn = new Float32Array(SEED_COUNT);    // the powers' marks: how much of each seed is burnt or cleared away 0..1
    this.gather = new Float32Array(SEED_COUNT);  // and how much cloud has been gathered on it 0..1
    this.marked = 0;                             // seeds that hold a mark (a count kept as they are worked out)
    this._at = new Float32Array(SEED_COUNT);     // when each seed's marks were last faded (the sky's clock)
    this._next = 0;
    this.dirty0 = 0; this.dirty1 = 0;            // the seeds changed by the last step: [dirty0, dirty1) (may pass SEED_COUNT: wraps)
    this.env = { cloudiness: 0.5, squall: 0 };
    this.lowest = 0; this.highest = 0;
    // How the sky fills as it grows cloudier (2026-12-06, the owner: "increase the density of the clouds and lower
    // them"; plain fields so that tools/tests/cloud-sweep.js can try others, then all()):
    // heapMax: the most of the cells that hold a standing heap, however cloudy (0.68 until build 859: at 0.84 the big
    //   heaps reach into each other and the sky is masses with gaps of blue, not heaps far apart);
    // deck: the cover from which the heaps give way to a flat deck, and where it is all deck (0.58, 0.88 before: moved
    //   up with the places' cover, main.js CLOUDS, so that the added cloud is heaps and the decks are no commoner);
    // swing: how far the weather's systems move the cover either way from the place's own (x 0.5).
    this.heapMax = 0.84; this.deck = [0.76, 1.06]; this.swing = 1.15;
    this.all();
  }

  // The slow weather over a spot of the drifting frame: 0..1, systems some kilometres across that change over a
  // quarter of an hour (k: which of the two fields: 0 how cloudy, 1 what kind).
  region(x, z, k) {
    const L = REGION_L, c = SEED_PERIOD / L, fx = x / c, fz = z / c, i = Math.floor(fx), j = Math.floor(fz);
    let u = fx - i, v = fz - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const tt = this.clock / REGION_T, n = Math.floor(tt); let w = tt - n; w = w * w * (3 - 2 * w);
    return (this._at2(i, j, n, w, k) * (1 - u) + this._at2(i + 1, j, n, w, k) * u) * (1 - v) + (this._at2(i, j + 1, n, w, k) * (1 - u) + this._at2(i + 1, j + 1, n, w, k) * u) * v;
  }
  // (a corner of the slow noise, eased between two of its steps; a method, not a closure: no garbage each frame)
  _at2(a, b, n, w, k) { const L = REGION_L, p = mod(a, L), q = mod(b, L); return seedHash(p, q, n, 7 + k) * (1 - w) + seedHash(p, q, n + 1, 7 + k) * w; }

  // Works one seed out afresh from the weather, its own life, the storms and the powers' marks.
  one(q) {
    const G = SEED_GRID, C = SEED_CELL, i = q % G, j = (q / G) | 0, d = this.data, o = q * SEED_FLOATS, P = this.place, env = this.env;
    // its life: born, grown, dying, over 7 to 15 minutes; each life at another spot of its cell, of another size
    const T = 420 + 480 * seedHash(i, j, 0, 1), ph = this.clock / T + seedHash(i, j, 0, 2), gen = Math.floor(ph), l = ph - gen;
    const life = ss(0, 0.18, l) * (1 - ss(0.78, 1, l));
    let jx = 0.22 + 0.56 * seedHash(i, j, gen, 3), jz = 0.22 + 0.56 * seedHash(i, j, gen, 4);
    const size = seedHash(i, j, gen, 5), rank = seedHash(i, j, gen, 6), lump = seedHash(i, j, gen, 9);
    // the weather over it: how cloudy (the place's own cover, the day's cloudiness, the system it lies in), what kind
    const cx = (i + 0.5) * C, cz = (j + 0.5) * C, reg = this.region(cx, cz, 0), kreg = this.region(cx, cz, 1);
    let cov = clamp((P.cover === undefined ? 0.1 : P.cover) + env.cloudiness * (P.coverK || 0.8) + (reg - 0.5) * this.swing, 0, 1.2);
    let kind = clamp((P.type === undefined ? 0.5 : P.type) + 0.45 * env.squall + (kreg - 0.5) * 0.8, 0, 1);
    // the storms: under one the sky clouds over, the seeds are drawn toward its middle, stacked and made heavy
    let storm = 0, px = 0, pz = 0;
    const st = this.storms;
    for (let k = 0; k < STORM_MAX; k++) {
      const s = st[k * STORM_FLOATS + 3]; if (s <= 0.002) continue;
      let dx = st[k * STORM_FLOATS] - this.drift[0] - cx, dz = st[k * STORM_FLOATS + 1] - this.drift[1] - cz;
      dx -= SEED_PERIOD * Math.round(dx / SEED_PERIOD); dz -= SEED_PERIOD * Math.round(dz / SEED_PERIOD);
      const R = Math.max(st[k * STORM_FLOATS + 2], 1), f = s * (1 - ss(0.45, 1.25, Math.hypot(dx, dz) / R));
      if (f > storm) { storm = f; const pull = 0.3 * f / Math.max(Math.hypot(dx, dz), C); px = dx * pull; pz = dz * pull; }
    }
    cov = cov + (0.95 - cov) * Math.min(1, storm * 1.6);
    // decks lie where it is cloudiest and the air is not building towers; heaps stay apart however cloudy it is
    const deck = ss(this.deck[0], this.deck[1], cov) * (1 - ss(0.55, 0.85, kind)) * (1 - storm);
    const towers = ss(0.55, 1.0, kind);
    const on = Math.max(ss(rank - 0.07, rank + 0.07, Math.min(cov, this.heapMax)), deck, Math.min(1, storm * 2));
    // (a deck's seeds stand nearer the middles of their cells and reach into each other: one sheet with a few holes)
    jx += (0.5 - jx) * 0.6 * deck; jz += (0.5 - jz) * 0.6 * deck;
    const thick = (P.thick || 500);
    // (fair heaps about as tall as they are wide, or less; taller where the air builds)
    // (sizes far apart: many small heaps and ragged bits, some big ones that reach into their neighbours and merge
    // with them into masses; heights of their own, from flat to as tall as wide, taller where the air builds)
    const sz = size * size, tall = seedHash(i, j, gen, 10);
    const rHeap = C * (0.18 + 0.72 * sz), hHeap = Math.min(thick * (0.30 + 0.70 * sz) * (0.55 + 0.45 * ss(0.3, 0.7, kind)), rHeap * (0.35 + 0.75 * tall + 0.6 * ss(0.4, 0.9, kind)));
    const hTower = 420 + 380 * size * tall;
    let r = rHeap + (C * 0.80 - rHeap) * deck, h = hHeap + (hTower - hHeap) * towers;
    h = h + (150 + 110 * size - h) * deck;
    // (stacked by the storm: wide, as tall as the cloud volume holds, and heavy)
    r = r + (C * 0.95 - r) * Math.min(1, storm * 1.3); h = h + (820 - h) * Math.min(1, storm * 1.2);
    // the powers' marks, faded since they were last looked at
    const dtm = this.clock - this._at[q]; this._at[q] = this.clock;
    let b = this.burn[q], g = this.gather[q];
    if (b > 0 || g > 0) {
      const keep = Math.exp(-dtm / MARK_TAU), lose = dtm / (4 * MARK_TAU);
      b = Math.max(0, b * keep - lose); g = Math.max(0, g * keep - lose);
      if ((this.burn[q] > 0 || this.gather[q] > 0) && b <= 0 && g <= 0) this.marked--;
      this.burn[q] = b; this.gather[q] = g;
    }
    let s = on * life;
    s = (s + g * (1 - s)) * (1 - b);                       // gathered cloud stands where the weather had none; what is burnt goes
    if (g > 0) { h = Math.max(h, 260 + 420 * g); r = Math.max(r, C * (0.34 + 0.2 * g)); }
    s *= 1 + storm;                                        // (heavy: over 1)
    d[o] = (i + clamp(jx + px / C, 0.02, 0.98)) * C; d[o + 1] = (j + clamp(jz + pz / C, 0.02, 0.98)) * C;
    d[o + 2] = r; d[o + 3] = h; d[o + 4] = s;
    // (its own base against the layer's: lower in the cloudier systems, under a deck and under a storm. With the layer's
    // base 70 m over the ground (CLOUD_BASE) these are small, so the lowest base, a storm's, still has some 35 m of
    // air under it: they were 70, 35 and 50 m when the base stood at 190 m)
    d[o + 5] = -(reg - 0.5) * 30 - 12 * deck - 20 * storm; d[o + 6] = deck; d[o + 7] = lump;
  }

  // All of them at once (at the start, after Reset, and when the place's figures change).
  all() { for (let q = 0; q < SEED_COUNT; q++) this.one(q); this.dirty0 = 0; this.dirty1 = SEED_COUNT; this.band(); }

  // One step: the frame has drifted to (dx, dz) (world m, the clouds' drift: engine.cloudDrift), the clock runs (rate:
  // how fast time runs for the sky, 1 normally), a share of the seeds is worked out afresh; and the band the seeds'
  // clouds stand in, against the layer's base: `lowest` base and `highest` top (m).
  step(dt, dx, dz, rate = 1) {
    this.clock += dt * rate;
    this.drift[0] = mod(dx, SEED_PERIOD); this.drift[1] = mod(dz, SEED_PERIOD);
    const a = this._next;
    for (let k = 0; k < ROUND; k++) this.one((a + k) % SEED_COUNT);
    this._next = (a + ROUND) % SEED_COUNT;
    if (this.dirty1 > this.dirty0) { this.dirty0 = 0; this.dirty1 = SEED_COUNT; } else { this.dirty0 = a; this.dirty1 = a + ROUND; }
    this.band();
  }
  band() {
    const d = this.data; let lo = 0, hi = 0;
    for (let q = 0, o = 0; q < SEED_COUNT; q++, o += SEED_FLOATS) if (d[o + 4] > 0.004) { lo = Math.min(lo, d[o + 5]); hi = Math.max(hi, d[o + 5] + d[o + 3]); }
    this.lowest = lo; this.highest = hi;
  }
  // The storms from the storm power's list (engine.skyFx.storms: STORM_MAX slots of LIST_FLOATS, world metres), or,
  // without one, from the one tower the sky draws (engine.skyFx.storm: x, z, radius, grown).
  setStorms(list, tower) {
    const st = this.storms; st.fill(0);
    if (list) {
      for (let k = 0; k < STORM_MAX && (k + 1) * LIST_FLOATS <= list.length; k++) {
        const o = k * LIST_FLOATS, s = list[o + 3], r = list[o + 2]; if (!(s > 0)) continue;
        st[k * STORM_FLOATS] = list[o]; st[k * STORM_FLOATS + 1] = list[o + 1];
        st[k * STORM_FLOATS + 2] = r >= 5e4 ? 1e5 : 1000 + 1.6 * r; st[k * STORM_FLOATS + 3] = s * (0.5 + 0.5 * ss(4, 300, r));
      }
    } else if (tower && tower[3] > 0) { st[0] = tower[0]; st[1] = tower[1]; st[2] = tower[2]; st[3] = tower[3]; }
  }

  // A power reaching the clouds over a spot (WORLD metres), over a radius R, for dt seconds: burn (heat, a crush, a
  // gale, ice: the cloud goes), gather (a lift, rain called, a whirl's rising air: cloud grows), heal (time turned
  // back: the marks go), each a rate per second at the middle. The seeds whose middles it reaches are marked, and
  // worked out afresh at once. Gathering fills a burnt seed first, and burning takes gathered cloud first.
  stamp(x, z, R, burn, gather, heal, dt) {
    if (burn + gather + heal <= 0) return;
    const G = SEED_GRID, C = SEED_CELL, d = this.data;
    const fx = mod(x - this.drift[0], SEED_PERIOD), fz = mod(z - this.drift[1], SEED_PERIOD), reach = R + C;
    if (reach * 2 >= SEED_PERIOD) { for (let q = 0; q < SEED_COUNT; q++) this._mark(q, 1, burn, gather, heal, dt); return; }
    const i0 = Math.floor((fx - reach) / C), i1 = Math.floor((fx + reach) / C), j0 = Math.floor((fz - reach) / C), j1 = Math.floor((fz + reach) / C);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = mod(j, G) * G + mod(i, G), o = q * SEED_FLOATS;
      let dx = d[o] - fx, dz = d[o + 1] - fz;
      dx -= SEED_PERIOD * Math.round(dx / SEED_PERIOD); dz -= SEED_PERIOD * Math.round(dz / SEED_PERIOD);
      // (a seed counts as reached while any of its cloud is: its own radius is added to the power's)
      const f = 1 - ss(0.35, 1, Math.hypot(dx, dz) / (R + 0.6 * d[o + 2]));
      if (f > 0) this._mark(q, f, burn, gather, heal, dt);
    }
  }
  _mark(q, f, burn, gather, heal, dt) {
    let b = this.burn[q], g = this.gather[q]; const had = b > 0 || g > 0;
    const db = Math.min(1, burn * f * dt), dg = Math.min(1, gather * f * dt);
    const eat = Math.min(db, g), fill = Math.min(dg, b);
    b = b - fill + (db - eat) * (1 - b); g = g - eat + (dg - fill) * (1 - g);
    const k = 1 - Math.min(1, heal * f * dt); b *= k; g *= k;
    if (b < 0.002) b = 0; if (g < 0.002) g = 0;
    this.burn[q] = b; this.gather[q] = g;
    if (!had && (b > 0 || g > 0)) { this.marked++; this._at[q] = this.clock; } else if (had && b <= 0 && g <= 0) this.marked--;
    this.one(q);
  }

  // The menu's Reset: the powers' marks and the storms go; the weather is as its clock has it.
  reset() { this.burn.fill(0); this.gather.fill(0); this.marked = 0; this.storms.fill(0); this.all(); }
}
