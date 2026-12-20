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
// its cloud (m), 3 how strong 0..1 (0: none), 4 1 if it is the Water's rain (or a freeze's snow), not a storm, 5..7
// spare: made by setStorms from the storm power's list (engine.skyFx.storms, notes/storm.md "Interface for the
// clouds"). A storm gathers the seeds under it, stacks them and makes them heavy (in the list above); rain soaks
// them (SOAK).
// Everything follows the weather's clock and the powers alone: the same play gives the same sky.
// (96 cells of 224 m since 2026-12-06, the owner on build 885: "the clouds are too large and massive": small clouds
// need more of them, 9216 for the 1024 there were at 32 cells of 672 m; nothing dearer on the GPU, whose seed map
// looks at the 3 x 3 cells round a spot whatever their size, and as many worked out afresh a step as before: all
// of them in 72 steps, a second or two, were 8)
import { clearLight } from '../core/mobile.js';
export const SEED_GRID = 96, SEED_CELL = 224, SEED_PERIOD = SEED_GRID * SEED_CELL;     // 21504 m: the world's width
export const SEED_FLOATS = 8, SEED_COUNT = SEED_GRID * SEED_GRID;
// The clouds the powers have taken off the grid, the BODIES (gpu/cloudbodies.js): at most this many at once. Their
// numbers (the same eight) stand after the grid's seeds in `data` and in the GPU's buffer.
export const FREE_MAX = 48;
export const STORM_MAX = 4, STORM_FLOATS = 8;
// (the storm power's list: slots of LIST_FLOATS numbers: x, z (world m), radius (1e5: the whole map), strength, grown, ...)
const LIST_FLOATS = 12;
// How long a mark of the powers on a seed lasts (s: down to a third after this long), and how fast the sky's own
// weather systems change (s per step of the slow noise).
const MARK_TAU = 240, REGION_T = 900, REGION_L = 4, BREAK_T = 1200;
// Rain the Water calls over a wide area (the storm list's slot with its rain flag, o + 11) soaks the clouds under it
// (the owner on build 950: "when I fill the clouds with rain and fly high above it the whole sky is a square of cloud
// make it natural cloud shapes"; and "where the water touches the clouds should be much more denser"). Until then it
// counted as a storm (every seed stacked into one flat ceiling 820 m deep while it fell, the far sky's too, and the
// near volume filled from its base to 840 m by the rain's mark for five minutes: a slab with a square edge). Now each
// seed under it takes up water: wetter, `on` of the cells' clouds stand at least (a few more where the weather had
// none: `more` of the cells besides its own share), `wide` more of their radius (no wider than `most` of a cell),
// `tall` more of their height (no taller than `top` m), `heavy` more of their weight (heavy, dark grey) and their
// bases `low` m lower: heaps and towers with gaps between them, near and far alike, staying soaked for minutes after
// the rain stops (`tau` s to a third). Full within the rain's radius, none `edge` m past it.
const SOAK = { more: 0.12, wide: 0.25, most: 0.8, tall: 1.2, top: 480, heavy: 0.6, low: 5, tau: 240, edge: 250 };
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
  constructor(place = {}, sky = null) {
    this.place = place;
    this.sky = clearLight ? sky : null;
    this.data = new Float32Array((SEED_COUNT + FREE_MAX) * SEED_FLOATS);
    // (the bodies: how many there are now; the cells whose cloud is off as one (its slot + 1); the seeds changed out
    // of turn, for the engine to send; the layer's base over the land, m)
    this.nFree = 0; this.freed = new Int16Array(SEED_COUNT); this.touched = []; this.bodies = null; this.baseM = 100; this._hvBest = 0; this.overTop = 0; this.heavyNear = 2;
    this.storms = new Float32Array(STORM_MAX * STORM_FLOATS);
    this.drift = [0, 0];                         // how far the drifting frame has moved (m, wrapped at SEED_PERIOD)
    // the sky's own clock (s). It opens at the place's `clock0`: an hour whose weather shows the place well where the
    // game starts (the prairie at 0 opened under a heap: a grey lid from the ground and mist on the first climb; at
    // 1050 the start stands in a lane with bodies round it and ahead, and stays so for some twenty minutes).
    this.clock = place.clock0 || 0;
    this.burn = new Float32Array(SEED_COUNT);    // the powers' marks: how much of each seed is burnt or cleared away 0..1
    this.gather = new Float32Array(SEED_COUNT);  // and how much cloud has been gathered on it 0..1
    this.wet = new Float32Array(SEED_COUNT);     // how soaked it is by the Water's rain 0..1 (SOAK)
    this.marked = 0;                             // seeds that hold a mark (a count kept as they are worked out)
    this._at = new Float32Array(SEED_COUNT);     // when each seed's marks were last faded (the sky's clock)
    this._next = 0;
    this.dirty0 = 0; this.dirty1 = 0;            // the seeds changed by the last step: [dirty0, dirty1) (may pass SEED_COUNT: wraps)
    this.env = { cloudiness: 0.5, squall: 0 };
    this.lowest = 0; this.highest = 0;
    // How the sky fills (2026-12-06, the owner on build 872: "still horrible, make them denser and closer to the
    // ground"; plain fields so that tools/tests/cloud-sweep.js can try others, then all()). The sky is mostly cloud
    // with breaks of blue in every weather: its systems swing it between broken cloud and nearly overcast, never down
    // to a clear sky overhead (it was 5 to 76 % of the near sky in the prairie, by the hour: now about 50 to 90 %).
    // least, fill: the share of the cells that hold a standing cloud: least + fill x cover, at most heapMax;
    // deckShare: the share of them that are low flat patches of deck: [0] at a cover of 0.7, + [1] per unit of cover
    //   (fewer where the air builds heaps and towers);
    // wide: a heap's radius is 0.34 to 0.34 + wide[0] + wide[1] x cover of its cell: the big ones reach into their
    //   neighbours and merge with them into masses;
    // swing: how far the weather's systems move the cover either way from the place's own (x 0.5).
    // landAt, land0, follow: the land under each cloud (a function of world x, z giving its coarse height, m; null: not
    //   known), the ground the layer's base stands over, and how far a cloud's own base may follow its land below
    //   and above that (m): see the base in one(). Set by the engine (gpu/cloudground.js has the land).
    this.landAt = null; this.land0 = 0; this.follow = [0, 0]; this.liftHere = 0;
    // deckUp, deckThick, deckWide: the sky has TWO levels. The heaps stand low, their bases 25 to 50 m over their land:
    //   a short climb puts a flyer among them. The patches of deck ride deckUp metres higher, are thin (deckThick[0]
    //   to [0] + [1] m) and deckWide[0] to [0] + [1] of a cell in radius: a broken ceiling over the heaps. All at one height, the sky from under it was one flat grey
    //   lid and a flyer 60 m up sat in fog most of the time; now they fly in clear air under the deck, between the
    //   heaps, and from the ground the heaps hang in front of the deck: near, middle and far cloud.
    // (2026-12-06, the owner on build 885, flying low over the desert under one flat beige-grey sheet from the horizon
    // to the top of the screen: "the clouds are too large and massive now just make them fly 80 meters to 60 meters
    // off the ground make them slow down and make them denser". The play camera never sees the sky overhead: it sees
    // the clouds 200 m to 3 km off from the side, and from the side a cloud's HEIGHT hides the gap behind it. With
    // bodies kilometres wide, hundreds of metres tall and a second level over them, every sight line ended in cloud.
    // So now: ONE level, no decks; a small cloud of its own in some seven cells of ten whatever the weather (a cloudy
    // place or hour holds a few more: with nine in ten the prairie's merged into masses again), of two sorts mixed (puffs: the
    // share that are small puffs; small, big: a puff's and a heap's radius, least + spread x its own number, m; low:
    // how thick either may be, m, least and most), each solid, with blue between it and the next and over it: a sky
    // full of small clouds all round, two or three of them within 600 m of the eye whichever way it looks. The
    // figures of the two-level sky stay as fields, set to nothing: deckShare under any pick, highShare 0.)
    this.heapMax = 0.75; this.least = 0.65; this.fill = 0.1; this.deckShare = [-1, 0]; this.wide = [1.1, 0.1]; this.swing = 0.35;
    this.deckUp = 110; this.deckThick = [60, 60]; this.deckWide = [0.84, 0.2]; this.highShare = 0;
    this.puffs = 0.45; this.small = [80, 22]; this.big = [114, 72]; this.low = [90, 320]; this.tallK = [0.95, 0.62, 0.38];
    // (low, tallK: [60, 130] and [0.55, 0.3, 0.2] until build 903. The owner (2026-12-06): "make the clouds alot
    // denser ... its pale". Heaps as tall as they are wide read as solid bodies from the ground and from the air)
    // (the tests may set the heaps' heights from the page's address to compare two looks: ?cl_low=a,b&cl_tallk=a,b,c)
    { const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null, lo = q && q.get('cl_low'), tk = q && q.get('cl_tallk');
      if (lo) this.low = lo.split(',').map(Number); if (tk) this.tallK = tk.split(',').map(Number); }
    // breakAt, breakCov, openShare: the BREAKS. Cloud in every cell alike is an overcast from under it, however many
    //   small holes it has: a hole shows its blue only to who stands near it. So the sky is laid out in masses and
    //   breaks (a field of its own, breaks(): streets of cloud with lanes between): in a mass every cell holds cloud;
    //   in a break only openShare of them, small heaps in blue air. From under a mass one sees the break's blue and
    //   the mass's lit edge beyond it, and the sun comes down through the break in a patch that moves with the wind.
    //   street, streetN, bend: the streets' count across the world each way (see setSun), the range its square may lie
    //   in (how far apart the lanes are), and how far the slow noise bends them (radians of their phase).
    //   A cell lies in a break where the field + breakCov x (its weather system - 0.5) is under breakAt (fewer breaks
    //   in the cloudier systems).
    //   laneVar, laneOver, laneLow, slowL: the SUN IN THE LANES. With the lanes laid along the sun's bearing (setSun)
    //   and 68 to 84 % of the sky cloud, still only 2 to 16 % of the prairie's land had direct sun: the lanes bent
    //   across the light (bend was 3.5 over 2.7 km), 40 % of their cells held a heap, and the heaps at their edges,
    //   up to 1.2 cells wide, reached across them; a lane lets the sun down only as far as nothing stands in its
    //   light, and that was its narrowest place over a kilometre, not its mean width. So: the lanes bend gently
    //   (bend 1.8 over slowL[0] = 4 noise cells across the world, 5.4 km each); few heaps stand in them (openShare);
    //   a heap beside a lane is pushed back into its street, as far as its cell lets it, and then made no wider than
    //   reaches laneOver metres into the lane; and the heaps within laneLow[0] metres of a lane are lower (down to
    //   laneLow[1] of their height at its edge: a low heap's shadow is short), so the tall bodies stand in the
    //   streets' middles and shade their own street. The streets' heaps are wider in turn (wide), which keeps the
    //   cover. laneVar is how much a second slow noise (slowL[1] cells across the world) widens and pinches the
    //   lanes: at 0.6 they swell to pools of blue and shut in places, so the sunlit land is patches some kilometres
    //   long that travel with the wind, not rulers' lines from horizon to horizon.
    // (With small heaps apart there are no masses to break: openShare 1 fills the lanes as the streets, laneOver past
    // any reach pushes no heap back, laneLow[1] = 1 lowers none. The field still says where a lane would lie: edgeAt.)
    this.breakAt = 0.11; this.breakCov = 0.05; this.openShare = 1; this.street = [7, 4]; this.bend = 1.8; this.streetN = [52, 80];
    this.laneVar = 0.6; this.laneOver = 1e9; this.laneLow = [600, 1]; this.slowL = [4, 12];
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
  // The field of the masses and the breaks over a spot of the drifting frame, 0..1 (low: a break). The breaks are
  // LANES between streets of cloud some 2.7 km apart (as cumulus lines up in a steady wind), bent and pinched shut
  // here and there by a slow noise: laid out by chance alone, the breaks left one six-kilometre stretch of sky half
  // empty and the next overcast; lanes give every stretch its share of both, and blue to the horizon along them.
  breaks(x, z) {
    const n1 = this._slow(x, z, this.slowL[0], 21), n2 = this._slow(x, z, this.slowL[1], 22);
    return 0.5 + 0.5 * Math.cos(6.2832 * (this.street[0] * x + this.street[1] * z) / SEED_PERIOD + this.bend * (n1 - 0.5)) + this.laneVar * (n2 - 0.5);
  }
  // How far inside a mass a spot lies: metres from the nearest lane's edge, under 0 in the lane itself (the same
  // field as breaks(), read as a distance across the streets; add: what the spot's weather system adds to the field).
  edgeAt(x, z, add) {
    const n1 = this._slow(x, z, this.slowL[0], 21), n2 = this._slow(x, z, this.slowL[1], 22);
    const ph = 6.2832 * (this.street[0] * x + this.street[1] * z) / SEED_PERIOD + this.bend * (n1 - 0.5), c = Math.cos(ph);
    this._side = Math.sin(ph) > 0 ? -1 : 1;                // (which way across the streets leads away from the lane)
    const c0 = 2 * (this.breakAt - this.laneVar * (n2 - 0.5) - add) - 1;
    return (Math.acos(clamp(-c, -1, 1)) - Math.acos(clamp(-c0, -1, 1))) / 6.2832 * SEED_PERIOD / Math.hypot(this.street[0], this.street[1]);
  }
  // The lanes laid along the sun's own bearing (its direction on the map: x, z). With the sun low (23 degrees in the
  // prairie) a heap 250 m tall shades 600 m of ground beside it: lanes lying across the light were in shade from
  // side to side and 3 % of the land had sun. Along the light the sun shines down each lane: strips of sunlit land
  // that travel with the wind, and shafts of light between the streets. (The streets' count across the world is a
  // whole number each way, so that the pattern closes on itself: the pair nearest the sun's bearing with lanes some
  // 2.7 km apart.)
  setSun(x, z) {
    const l = Math.hypot(x, z); if (!(l > 1e-3)) return;
    let best = this.street, bd = 1e9;
    for (let a = -9; a <= 9; a++) for (let b = 0; b <= 9; b++) {
      const n = a * a + b * b; if (n < this.streetN[0] || n > this.streetN[1]) continue;
      const off = Math.abs(a * x + b * z) / (l * Math.sqrt(n)); if (off < bd) { bd = off; best = [a, b]; }
    }
    this.street = best;
  }
  // (a slow noise 0..1 over the drifting frame: L cells across the world, changing over twenty minutes)
  _slow(x, z, L, k) {
    const c = SEED_PERIOD / L, fx = x / c, fz = z / c, i = Math.floor(fx), j = Math.floor(fz);
    let u = fx - i, v = fz - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const tt = this.clock / BREAK_T + 0.37, n = Math.floor(tt); let w = tt - n; w = w * w * (3 - 2 * w);
    const p0 = mod(i, L), p1 = mod(i + 1, L), q0 = mod(j, L), q1 = mod(j + 1, L);
    const a = seedHash(p0, q0, n, k) * (1 - w) + seedHash(p0, q0, n + 1, k) * w, b = seedHash(p1, q0, n, k) * (1 - w) + seedHash(p1, q0, n + 1, k) * w;
    const c2 = seedHash(p0, q1, n, k) * (1 - w) + seedHash(p0, q1, n + 1, k) * w, d = seedHash(p1, q1, n, k) * (1 - w) + seedHash(p1, q1, n + 1, k) * w;
    return (a * (1 - u) + b * u) * (1 - v) + (c2 * (1 - u) + d * u) * v;
  }
  // (a corner of the slow noise, eased between two of its steps; a method, not a closure: no garbage each frame)
  _at2(a, b, n, w, k) { const L = REGION_L, p = mod(a, L), q = mod(b, L); return seedHash(p, q, n, 7 + k) * (1 - w) + seedHash(p, q, n + 1, 7 + k) * w; }

  // Works one seed out afresh from the weather, its own life, the storms and the powers' marks.
  one(q) {
    const G = SEED_GRID, C = SEED_CELL, i = q % G, j = (q / G) | 0, d = this.data, o = q * SEED_FLOATS, P = this.place, env = this.env;
    // its life: born, grown, dying, over 7 to 15 minutes; each life at another spot of its cell, of another size
    const T = 420 + 480 * seedHash(i, j, 0, 1), ph = this.clock / T + seedHash(i, j, 0, 2), gen = Math.floor(ph), l = ph - gen;
    const life = ss(0, 0.12, l) * (1 - ss(0.86, 1, l));
    // (anywhere in its cell but the outer seventh: neighbours come close in twos and threes and leave gaps elsewhere,
    // loose clumps, not a ruled grid)
    let jx = 0.14 + 0.72 * seedHash(i, j, gen, 3), jz = 0.14 + 0.72 * seedHash(i, j, gen, 4);
    const size = seedHash(i, j, gen, 5), rank = seedHash(i, j, gen, 6), lump = seedHash(i, j, gen, 9);
    // the weather over it: how cloudy (the place's own cover, the day's cloudiness, the system it lies in), what kind
    const cx = (i + 0.5) * C, cz = (j + 0.5) * C, reg = this.region(cx, cz, 0), kreg = this.region(cx, cz, 1);
    let cov = clamp((P.cover === undefined ? 0.1 : P.cover) + env.cloudiness * (P.coverK || 0.8) + (reg - 0.5) * this.swing, 0, 1.2);
    let kind = clamp((P.type === undefined ? 0.5 : P.type) + 0.45 * env.squall + (kreg - 0.5) * 0.8, 0, 1);
    // the storms: under one the sky clouds over, the seeds are drawn toward its middle, stacked and made heavy; under
    // the Water's rain they are soaked (SOAK)
    let storm = 0, wetNow = 0, px = 0, pz = 0;
    const st = this.storms;
    for (let k = 0; k < STORM_MAX; k++) {
      const s = st[k * STORM_FLOATS + 3]; if (s <= 0.002) continue;
      let dx = st[k * STORM_FLOATS] - this.drift[0] - cx, dz = st[k * STORM_FLOATS + 1] - this.drift[1] - cz;
      dx -= SEED_PERIOD * Math.round(dx / SEED_PERIOD); dz -= SEED_PERIOD * Math.round(dz / SEED_PERIOD);
      const R = Math.max(st[k * STORM_FLOATS + 2], 1);
      if (st[k * STORM_FLOATS + 4] > 0) { wetNow = Math.max(wetNow, s * (1 - ss(R, R + SOAK.edge, Math.hypot(dx, dz)))); continue; }
      const f = s * (1 - ss(0.45, 1.25, Math.hypot(dx, dz) / R));
      if (f > storm) { storm = f; const pull = 0.3 * f / Math.max(Math.hypot(dx, dz), C); px = dx * pull; pz = dz * pull; }
    }
    // (the seed's soaking: what the rain gives now, or what is left of what it took, fading)
    const dtm = this.clock - this._at[q]; this._at[q] = this.clock;
    let wet = Math.max(this.wet[q] * Math.exp(-dtm / SOAK.tau), wetNow); if (wet < 0.01) wet = 0;
    this.wet[q] = wet;
    cov = cov + (0.95 - cov) * Math.min(1, storm * 1.6);
    // What stands in the cell. Nearly every cell holds a cloud, and each is one of three kinds, by its own number and
    // the weather over it: a low flat patch of deck (commoner where it is cloudier and the air is not building), a
    // heap, or a tall heap (where the air builds). The patches and the big heaps are wider than their cells: masses
    // with lanes and holes of blue between them, not heaps far apart.
    const pick = seedHash(i, j, gen, 11), tall = seedHash(i, j, gen, 10);
    const build = ss(0.35, 0.85, kind);
    // (in a mass or in a break: see breakAt)
    let edge = this.edgeAt((i + jx) * C, (j + jz) * C, this.breakCov * (reg - 0.5));
    const mass = Math.max(ss(-70, 70, edge), Math.min(1, storm * 2));
    const deck = ss(-0.12, 0.12, this.deckShare[0] + this.deckShare[1] * (cov - 0.7) - 0.5 * build - pick) * (1 - ss(0.5, 0.9, storm)) * mass;
    const towers = ss(0.55, 1.0, kind);
    const on = Math.max(ss(rank - 0.07, rank + 0.07, Math.min(this.least + this.fill * cov, this.heapMax) * (this.openShare + (1 - this.openShare) * mass) + SOAK.more * wet), Math.min(1, storm * 2));
    // (a deck's seeds stand nearer the middles of their cells and reach into each other: one sheet with a few holes)
    jx += (0.5 - jx) * 0.6 * deck; jz += (0.5 - jz) * 0.6 * deck;
    // (sizes far apart: small heaps, and big ones that reach into their neighbours, bigger in the cloudier systems;
    // heights of their own, from under half as tall as wide to as tall, taller where the air builds; every third or so
    // of the tall ones a tower)
    // (puffs 160 to 200 m across on the map and heaps 220 to 340 m, of which the solid body is the middle two thirds;
    // from under half as thick as that radius to as thick as it, thicker where the air builds, within `low`: tops
    // under 200 m over the land. No towers in fair weather: a storm stacks its own, below.)
    const sort = seedHash(i, j, gen, 14) < this.puffs ? this.small : this.big;
    const rHeap = sort[0] + sort[1] * size, hHeap = clamp(rHeap * (this.tallK[0] + this.tallK[1] * tall + this.tallK[2] * build), this.low[0], this.low[1]);
    let r = rHeap + (C * (this.deckWide[0] + this.deckWide[1] * size) - rHeap) * deck, h = hHeap;
    h = h + (this.deckThick[0] + this.deckThick[1] * size - h) * deck;
    // (beside a lane: pushed back from it across the streets, no further into it than laneOver, and low: see laneVar)
    if (edge < r - this.laneOver && this.laneOver < 1e8) {
      if (edge > -70) {
        const nl = Math.hypot(this.street[0], this.street[1]), mv = this._side * Math.min(r - this.laneOver - edge, 0.45 * C) / (nl * C);
        jx = clamp(jx + mv * this.street[0], 0.04, 0.96); jz = clamp(jz + mv * this.street[1], 0.04, 0.96);
        edge = this.edgeAt((i + jx) * C, (j + jz) * C, this.breakCov * (reg - 0.5));
      }
      r = Math.min(r, Math.max(edge + this.laneOver, C * 0.3));
    }
    // (and no wider than the seed map can draw whole: a column looks for its cloud in its own cell and the eight round it)
    r = Math.min(r, C * (1 + Math.min(jx, 1 - jx, jz, 1 - jz)) / 0.9);
    h = Math.min(h * (this.laneLow[1] + (1 - this.laneLow[1]) * ss(0, this.laneLow[0], edge)), Math.max(h * 0.5, r * 1.65));
    // (soaked by rain: wider and taller, a heap grown into a tower; stacked by the storm: wide, as tall as the cloud
    // volume holds, and heavy)
    if (wet > 0) { r = Math.max(r, Math.min(r * (1 + SOAK.wide * wet), C * SOAK.most)); h = Math.max(h, Math.min(h * (1 + SOAK.tall * wet), SOAK.top)); }
    r = r + (C * 0.95 - r) * Math.min(1, storm * 1.3); h = h + (820 - h) * Math.min(1, storm * 1.2);
    // the powers' marks, faded since they were last looked at
    let b = this.burn[q], g = this.gather[q];
    if (b > 0 || g > 0) {
      const keep = Math.exp(-dtm / MARK_TAU), lose = dtm / (4 * MARK_TAU);
      b = Math.max(0, b * keep - lose); g = Math.max(0, g * keep - lose);
      if ((this.burn[q] > 0 || this.gather[q] > 0) && b <= 0 && g <= 0) this.marked--;
      this.burn[q] = b; this.gather[q] = g;
    }
    // (a cloud being born or dying is a smaller solid one, not a faint big one: dense at every age)
    let s = on * ss(0, 0.3, life);
    r *= 0.6 + 0.4 * life; h *= 0.65 + 0.35 * life;
    // From the ground, even a gap directly above the player disappears
    // behind the next tall bank. Open broad lanes between groups of heaps
    // and trim their vertical extent, keeping the surviving cores dense.
    // Restore the original geometry for rain, storms and clouds under a power.
    if (this.sky) {
      const daylight = 1 - ss(0, .62, this.sky.twilight || 0);
      const fair = daylight * (1 - ss(.04, .48, Math.max(storm, wet, g, env.squall)));
      const threshold = .25 + .21 * mass + .24 * (cov - .75);
      const keep = ss(rank - .075, rank + .075, threshold);
      s *= 1 - fair * (1 - keep);
      r *= 1 - fair * (.19 - .11 * mass);
      h *= 1 - fair * (.5 - .26 * tall);
    }
    s = (s + g * (1 - s)) * (1 - b);                       // gathered cloud stands where the weather had none; what is burnt goes
    if (g > 0) { h = Math.max(h, 260 + 420 * g); r = Math.max(r, C * (0.75 + 0.4 * g)); }
    s *= (1 + storm) * (1 + SOAK.heavy * wet);              // (heavy: over 1)
    d[o] = (i + clamp(jx + px / C, 0.02, 0.98)) * C; d[o + 1] = (j + clamp(jz + pz / C, 0.02, 0.98)) * C;
    d[o + 2] = r; d[o + 3] = h; d[o + 4] = s;
    // (its own base against the layer's: a little lower in the cloudier systems and under a storm, each cloud's a few
    // metres off its neighbours', and a patch of deck on the upper level (deckUp). With the layer's base 100 m over
    // the ground (CLOUD_BASE; 40 m when this was written, 70 until build 950): fair heaps' bases from about 90 to
    // 110 m, a storm's a few metres lower, below)
    // (and it follows the land under it: the layer's base is one height for the whole world, 100 m over the ground
    // where the place starts (40 when this was written), but a quarter of the prairie's world lies more than 60 m
    // higher than that and would stand in the cloud, and the snow world's start valley lies 300 m under its clouds'
    // ground. So each cloud stands as far over ITS land (a mean some 700 m across, where it drifts now) as the layer
    // does over the start's, within what the place allows below and above: `follow`.)
    // (Over land higher than it may follow, a mountain, no cloud stands: the peaks are clear.)
    let lift = 0;
    if (this.landAt) {
      const over = this.landAt(mod(d[o] + this.drift[0], SEED_PERIOD), mod(d[o + 1] + this.drift[1], SEED_PERIOD)) - this.land0;
      lift = clamp(over, -this.follow[0], this.follow[1]);
      d[o + 4] *= 1 - ss(this.follow[1] + 20, this.follow[1] + 170, over) * (1 - Math.min(1, storm * 2));      // (a storm's own cloud stands anywhere)
    }
    const upper = Math.max(deck, seedHash(i, j, gen, 12) < this.highShare ? 1 : 0) * (1 - Math.min(1, storm * 2));
    // (with the layer's base 100 m over the land, CLOUD_BASE: each cloud's own base 90 to 110 m over its own land, a
    // storm's 5 m lower: 10 lower until build 950, when the layer stood at 70 m and a storm's base came down to 50 m;
    // the owner on 950: "make them be above 80 meters")
    d[o + 5] = -(reg - 0.5) * 8 + this.deckUp * (0.75 + 0.5 * seedHash(i, j, gen, 13)) * upper - 5 * storm - SOAK.low * wet + 12 * (lump - 0.5) + lift; d[o + 6] = deck; d[o + 7] = lump;
    if (this.freed[q]) d[o + 4] = 0;                       // (its cloud is off as a body: cloudbodies.js)
  }

  // All of them at once (at the start, after Reset, and when the place's figures change).
  all() { for (let q = 0; q < SEED_COUNT; q++) this.one(q); this.dirty0 = 0; this.dirty1 = SEED_COUNT; this.band(); }
  // A seed changed out of turn (a cloud taken off the grid, a cell left empty): the engine sends it this frame.
  touch(q) { this.touched.push(q); }
  // The cell a body left: empty as a burnt one, for the weather's own cloud to grow in over some minutes.
  emptied(q) {
    const had = this.burn[q] > 0 || this.gather[q] > 0; this.burn[q] = 1; this.gather[q] = 0;
    if (!had) this.marked++;
    this._at[q] = this.clock; this.one(q); this.touch(q);
  }
  // How far the land lifts a cloud's base at a spot of the drifting frame (as one() has it: `follow`), and the
  // lowest a base may stand there against the layer's (14 m clear of the land's mean).
  liftAt(fx, fz) {
    if (!this.landAt) return 0;
    return clamp(this.landAt(mod(fx + this.drift[0], SEED_PERIOD), mod(fz + this.drift[1], SEED_PERIOD)) - this.land0, -this.follow[0], this.follow[1]);
  }
  floorAt(fx, fz) {
    if (!this.landAt) return 14 - this.baseM;
    return this.landAt(mod(fx + this.drift[0], SEED_PERIOD), mod(fz + this.drift[1], SEED_PERIOD)) - this.land0 + 14 - this.baseM;
  }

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
    for (let q = 0, o = 0, n = SEED_COUNT + this.nFree; q < n; q++, o += SEED_FLOATS) if (d[o + 4] > 0.004) { lo = Math.min(lo, d[o + 5]); hi = Math.max(hi, d[o + 5] + d[o + 3]); }
    this.lowest = lo; this.highest = hi;
  }
  // The band of the clouds near a spot (x, z in the drifting frame, within R metres), against the layer's base, into
  // out = [lowest base, highest top]: what the march steps through near the eye. (With the bases following the land
  // the whole sky's band is as deep as the world's relief; the near one is not.) And the most water any of them asks
  // for into this.heavyNear (over 1: heavy cloud stands near; the march reads heavy columns only then, see heavyCol in
  // wgsl/clouds.js).
  bandNear(x, z, R, out) {
    const d = this.data, G = SEED_GRID, C = SEED_CELL; let lo = 0, hi = 0, hv = 0;
    const i0 = Math.floor((x - R) / C), i1 = Math.floor((x + R) / C), j0 = Math.floor((z - R) / C), j1 = Math.floor((z + R) / C);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const o = (mod(j, G) * G + mod(i, G)) * SEED_FLOATS;
      if (d[o + 4] > 0.004) { lo = Math.min(lo, d[o + 5]); hi = Math.max(hi, d[o + 5] + d[o + 3]); if (d[o + 4] > hv) hv = d[o + 4]; }
    }
    // (and the bodies within reach)
    for (let k = 0, o = SEED_COUNT * SEED_FLOATS; k < this.nFree; k++, o += SEED_FLOATS) {
      if (d[o + 4] <= 0.004) continue;
      let dx = d[o] - x, dz = d[o + 1] - z; dx -= SEED_PERIOD * Math.round(dx / SEED_PERIOD); dz -= SEED_PERIOD * Math.round(dz / SEED_PERIOD);
      if (Math.max(Math.abs(dx), Math.abs(dz)) < R + d[o + 2]) { lo = Math.min(lo, d[o + 5]); hi = Math.max(hi, d[o + 5] + d[o + 3]); if (d[o + 4] > hv) hv = d[o + 4]; }
    }
    this.heavyNear = hv;
    out[0] = lo; out[1] = hi; return out;
  }
  // How heavy the cloud over a spot is (x, z in the drifting frame): the most water a seed or a body over it asks for
  // (a fair heap 1 at most; a storm's, a soaked or charged cloud's, the Gather's thunderhead up to 2), counted out to
  // `reach` m past its rim; and that cloud's top against the layer's base into this.overTop (m). For the gloom under a
  // storm (engine.js _stormGloom): the seed map's own sum (wgsl/cloudbody.js CLOUD_SEEDS) for one spot, on the CPU.
  heavyOver(x, z, reach) {
    const G = SEED_GRID, C = SEED_CELL, i0 = Math.floor(x / C) - 2, j0 = Math.floor(z / C) - 2;
    this._hvBest = 0; this.overTop = 0;
    for (let j = j0; j <= j0 + 4; j++) for (let i = i0; i <= i0 + 4; i++) this._heavyOne((mod(j, G) * G + mod(i, G)) * SEED_FLOATS, x, z, reach);
    for (let k = 0, o = SEED_COUNT * SEED_FLOATS; k < this.nFree; k++, o += SEED_FLOATS) this._heavyOne(o, x, z, reach);
    return this._hvBest;
  }
  _heavyOne(o, x, z, reach) {
    const d = this.data;
    if (!(d[o + 4] > 1)) return;
    let dx = d[o] - x, dz = d[o + 1] - z; dx -= SEED_PERIOD * Math.round(dx / SEED_PERIOD); dz -= SEED_PERIOD * Math.round(dz / SEED_PERIOD);
    const r = d[o + 2], w = d[o + 4] * (1 - ss(0.7 * r, r + reach, Math.sqrt(dx * dx + dz * dz)));
    if (w > this._hvBest) { this._hvBest = w; this.overTop = d[o + 5] + d[o + 3]; }
  }
  // The storms from the storm power's list (engine.skyFx.storms: STORM_MAX slots of LIST_FLOATS, world metres), or,
  // without one, from the one tower the sky draws (engine.skyFx.storm: x, z, radius, grown).
  setStorms(list, tower) {
    const st = this.storms; st.fill(0);
    if (list) {
      for (let k = 0; k < STORM_MAX && (k + 1) * LIST_FLOATS <= list.length; k++) {
        // (a slot as faint as the thunderhead's own rain, 0.01, is none: game/cloudpush.js)
        const o = k * LIST_FLOATS, s = list[o + 3], r = list[o + 2]; if (!(s > 0.02)) continue;
        st[k * STORM_FLOATS] = list[o]; st[k * STORM_FLOATS + 1] = list[o + 1];
        // (the Water's rain, or a freeze's snow, its flag o + 11: it soaks the clouds over its own circle, SOAK)
        if (list[o + 11] > 0) { st[k * STORM_FLOATS + 2] = r >= 5e4 ? 1e5 : r; st[k * STORM_FLOATS + 3] = Math.min(s, 1); st[k * STORM_FLOATS + 4] = 1; continue; }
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
  reset() { if (this.bodies) this.bodies.reset(); this.freed.fill(0); this.burn.fill(0); this.gather.fill(0); this.wet.fill(0); this.marked = 0; this.storms.fill(0); this.all(); }
}
