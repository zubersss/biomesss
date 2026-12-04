// The ten powers. The player chooses three things: which power, how big an area (from a few metres up to 50 m;
// the wind's up to the whole map), and which way it is sent (by sliding the thumb on the cast pad; none if the
// thumb stays put).
// A power only writes "brushes": places where the simulation is pushed (wind), heated (fire), given water, has
// its gravity changed, is frozen, struck, made to grow, or has its time changed. What happens next is up to the fields.
//
//            thumb stays put                         thumb slides: sent that way                      tap
//   Wind     a whirl round the middle of the area    a stream that way, driven up to a storm          a gust that runs
//            (let go, it drifts off with the wind)                                                    across the area
//   Fire     heat that grows (melts, boils, bakes)   the same, with a draft that drives it that way   a flash of flame
//   Water    pours down over the area (wide: rain)   what pours is sent that way as a surge           a burst
//   Gravity  everything drawn to the middle, lifted  up: lifts   down: crushes   sideways: pulls      a slam
//   Ice      ice grows over the area, deep cold      a wall of ice thrown up that way                 a burst of ice
//   Lightning a storm: rain, and bolts strike in it   bolts strike one after another that way          one bolt
//   Mist     puffs of fog settle over the area       a fog bank: the puffs drift that way             a puff of mist
//   Bloom    everything grows back, even burnt trees growth runs out that way                         a burst of bloom
//   Time     time runs slow over the area            away or sideways: fast forward                   time stops there
//                                                    toward you: rewind (drawn back to how it was)    for three seconds
//   Space    a portal opens (the next one held is    a pair of portals, the exit that far away        a blink: you are
//            its exit: in at one, out at the other)                                                   at the aim at once
//
// How much of the power is used: slid, it is how far the thumb has slid (just past the still zone: so little that
// things barely stir, fire only smokes, water trickles; at the rim: all of it). Not slid, it builds up while held,
// over a couple of seconds. The meter round the pad shows it. On the pad, up is away from the eye; for gravity up is up.
// - A wind let go keeps blowing for a few seconds and dies away, so a second wind can be sent against it.
// - Crushing reaches 50 m at most.
// - A gather held on the smallest area (under 5 m) for a couple of seconds collapses into a black hole: for some
//   seconds it draws in everything in a wide reach and swallows it, then it is gone and a wide hole is left.
// How the powers meet here (the rest is up to the simulation):
// - A bolt strikes the tallest thing within its reach (a crown, a crest, a rock); it is drawn to a gather being
//   held near it and to the black hole; one that falls in a portal strikes out of the other; every strike sends
//   out a small ring of force and thins the mist it falls in. A thunderstorm brings a gusty wind with it.
// - A push sends a ring of force out over the ground: a strike, a blink, a gust (ahead of it), a flame, a burst of
//   water, a slam (from its rim), and a crush once it comes down hard.
// - Mist rides the wind (the weather's and the powers'), is torn thin by a gale, burnt off by strong heat, frozen
//   out by ice, raised by a lift or up a whirl, pressed down by a crush, drawn in by a gather or the black hole, and
//   carried through a portal. On the ground it drains downhill and pools in hollows, and a light wind cannot push
//   it uphill; as it spreads it thins. In slow time it drifts and thins slowly, in fast forward it thins fast,
//   rewound it fades.
// - Time reaches everything here: in slow time a bolt fades slowly (stopped, it hangs in the air), a tap, a ring or
//   a wind let go runs its course slowly, the black hole lives longer, and the portals stay open longer.
// A brush is 12 numbers: x, z, radius, kind (1 wind, 2 fire, 3 water, 4 gravity, 5 ice, 6 a lightning strike,
// 9 bloom, 15 a ring of force, 16 time) | dir x, dir z, strength, mode | start x, z (of a stroke), height, and a
// last one: how strongly the power shows itself 0..1 (gravity sent one way: up -1 .. down +1; ice: how high it may
// grow, m; a ring of force: 0, a full ring). A ring of force's mode is the radius its ring has reached (m).
// Time: the strength is how much time is changed (slow: 1 - the share of normal speed; fast forward: how many times
// faster, less one; rewind: how hard the area is drawn back to how it was; stopped: 0.98), the mode which:
// 0 slow, 1 fast forward, 2 rewind, 3 stopped.
import { clamp, smoothstep } from '../core/math.js';
// (lengths of 2 and 3 parts: Math.hypot builds an arguments list on every call, garbage on the per-frame paths)
const hyp = (a, b) => Math.sqrt(a * a + b * b);

export const WIND = 0, FIRE = 1, WATER = 2, GRAVITY = 3, ICE = 4, LIGHTNING = 5, MIST = 6, BLOOM = 7, TIME = 8, SPACE = 9;
export const NAMES = ['Wind', 'Fire', 'Water', 'Gravity', 'Ice', 'Lightning', 'Mist', 'Bloom', 'Time', 'Space'];
const TAP_MS = 240;          // released sooner than this: a tap
const GROW_S = 2.2;          // seconds for a held power to reach full strength
const REACH = 150;           // how far the aim may be from the player, m
const R_MIN = 4, R_MAX = 1500;
export const LIMIT = 50;     // a power that is not wide reaches 50 m at most: its whole slider runs from 4 m to that
export const WHOLE = 0.95;   // from here up on the size slider: the whole map (the wide powers only)
// Which powers are wide: their size slider runs from 4 m to 1500 m and then the whole map, as the wind's does (in
// the order of NAMES). Gravity and fire stay at 50 m (the owner's word), and space.
export const WIDE = [true, false, false, false, false, false, true, false, true, false];
export const CRUSH_REACH = 50;        // crushing does nothing further out than this, m
const HOLE = { under: 5.2, after: 2.2, life: 7.5, reach: 46, deep: 7 };   // the black hole: area under (m), held for (s), lasts (s), pulls from (m), leaves a hole (m deep)

// Radius in metres for a place on the size slider (0..1) and a power: each step along it multiplies the size.
// A wide power goes from 4 m to the whole map; every other power from 4 m to 50 m.
export function radiusOf(area, power = 0) { return WIDE[power] ? R_MIN * Math.pow(R_MAX / R_MIN, clamp(area / WHOLE, 0, 1)) : R_MIN * Math.pow(LIMIT / R_MIN, clamp(area, 0, 1)); }
export function sizeLabel(area, power = 0) { if (WIDE[power] && area >= WHOLE) return 'whole map'; const r = radiusOf(area, power); return r < 10 ? r.toFixed(0) + ' m' : r < 100 ? Math.round(r / 5) * 5 + ' m' : Math.round(r / 50) * 50 + ' m'; }

// The place on the size slider that gives a radius: the inverse of radiusOf, for the power as it is now.
export function areaFor(r, power = 0) { const t = Math.log(Math.max(r, R_MIN) / R_MIN); return WIDE[power] ? Math.min(t / Math.log(R_MAX / R_MIN), 0.999) * WHOLE : clamp(t / Math.log(LIMIT / R_MIN), 0, 1); }
// The benchmark's scripts give sizes as places on the slider of the time they were written, when only the wind was
// wide (4 m .. 50 m for the rest): the place on today's slider that gives the same size in metres, so that a Quick
// check goes on measuring the same casts as the builds before it.
export function benchArea(area, power = 0) { return power === WIND || !WIDE[power] ? area : areaFor(R_MIN * Math.pow(LIMIT / R_MIN, clamp(area, 0, 1)), power); }

const PULSE_SLOTS = [1, 2, 3, 4, 5, 6, 7];      // brush slots for taps, strikes, rings and winds let go (slot 0 is the held power)
const STRIKE_S = 0.2;                            // how long a lightning strike heats the ground, s
const RING_SPEED = 42;                           // how fast a ring of force runs out, m/s
const DRAWN = 40;                                // a bolt is drawn to a gather being held this near, m
const FOG = { most: 8, every: 0.35, life: 30, tapLife: 10, widest: 90 };   // mist: puffs at most, one every (s) while held, how long they last (s), widest (m)
// Mist over a wide area (a radius of more than LIMIT m) is a bank of fog, not puffs: two at most.
// quick, first, grow: a held bank thickens fast (a second) until it is `first` thick, a thin mist, then slowly, so
// that how long it is held is how thick it gets (six seconds to the full); come: how fast a tapped one comes (a
// second), tap: how thick; rim, rimMost, rimSent: how much of a bank's radius its thinning rim takes, the widest
// that rim gets (m), and for a bank sent one way (its rim is a front); front: the bank that rolls over the whole map
// is this many maps in radius; lead: a bank sent one way starts with its rim this far (m) up wind of the aim; clears:
// clearings the other powers make in a bank, at most; open, shut: how fast one opens and closes (a second).
// dense, denser: how much a bank at its thickest hides a metre: a wide one 0.066 (nineteen parts in twenty of what
// stands 45 m off), a small one up to 0.22 as a puff does; it goes by the square of how thick the bank is (at 0.3,
// what stands 500 m off). deep: how deep the fog lies over the ground, a fifth of the bank's radius, between these
// (m). felt: how much of a puff's damp, cold and rime the ground under a bank at its thickest gets (it too goes by
// the square: a thin mist over the whole map does not put every fire out).
export const BANK = { most: 2, quick: 0.5, first: 0.3, grow: 0.13, come: 0.8, tap: 0.75, rim: 0.35, rimMost: 250, rimSent: 100, front: 1.5, lead: 150,
  clears: 2, open: 2, shut: 0.15, dense: 0.066, denser: 0.154, deep: [15, 30], felt: 0.3 };
const PORTAL = { most: 12, open: 0.6, life: 45, close: 1.5, edge: 10 };   // space: widest portal (m), seconds to open, to last once let go, to close; kept this far inside the map (m)
const WHOLE_HINT = {};                           // a form's name with ' · whole map', made once each
const WIDE_CLOCK = [40, 250];                    // bent time this wide (m) begins to turn the world's one clock too, and to show less strongly; this wide, in full
const rnd = () => Math.random();
// a power's area: full strength over its inner half, nothing at its rim (as the simulation has it)
const areaOf = (d, r) => 1 - smoothstep(0.5, 1, d / Math.max(r, 0.01));

// How strongly bent time shows 0..1 (the tint over what is in it, and over the sky when it is wide): by how much
// time is changed (s, as the brush has it; mode 0 slow, 1 fast forward, 2 rewind, 3 stopped), down to nothing as a
// change fades away; half as strongly over a wide area (r, m), where there is no outside to tell it from; and by how
// far the power has come on (`last`, the brush's twelfth number).
export function timeShown(s, mode, r, last) {
  const how = clamp(mode === 1 ? s / 7 : s, 0, 1);
  return Math.min(1, how / 0.25) * (0.35 + 0.65 * how) * (1 - 0.45 * smoothstep(WIDE_CLOCK[0], WIDE_CLOCK[1], r)) * clamp(last, 0, 1);
}

export class Powers {
  constructor(brushes) {
    this.b = brushes;                         // Float32Array(8 * 12), read by the simulation
    // brush slots 1..7: taps, strikes, rings and winds let go, ringing on. args: x, z, r, kind, dx, dz, s, mode, y, last, x0, z0
    // (vx, vz: how fast it travels, m/s, as a gust does; wob: where a whirl let go is in its wandering)
    this.pulses = PULSE_SLOTS.map(slot => ({ slot, t: 0, T: 1, grow: 0, keep: false, vx: 0, vz: 0, wob: 0, args: new Float32Array(12) }));
    this.active = -1;                         // the power being held, or -1
    this.charge = 0;                          // how much of it is used, 0..1
    this.tapped = -1;                         // a power tapped this frame, or -1
    this.form = ''; this.hint = '';
    this.casts = 0;
    this.sky = { rainX: 0, rainZ: 0, rain: 0, radius: 90 };
    // the mark on the ground: where, how wide, which power, which way, how brightly
    this.reticle = { x: 0, z: 0, r: 10, kind: 1, dx: 0, dz: 0, arrow: 0, glow: 0.2 };
    // the black hole: its place, how long it has lived; `pull` 0..1 is how hard it draws, `flash` its last moment
    this.hole = { on: false, x: 0, y: 0, z: 0, age: 0, charge: 0, pull: 0, flash: 0, eventR: 0, reach: HOLE.reach, deep: HOLE.deep, born: false };
    this.shake = 0;                           // how hard the ground is being shaken near the player, 0..1
    // bolts as drawn (x, y, z, age 0..1; age 0: none), and the flash of the last bolt 0..1
    this.bolts = new Float32Array(16); this.flash = 0; this._bolts = [];
    this.thunder = [];                        // bolts that struck this frame (the game plays thunder for them): { x, z, power }
    // puffs of mist (x, z, radius, how thick 0..1; 0: none) and how high each has been lifted off the ground (m)
    this.fogs = new Float32Array(FOG.most * 4); this.fogRise = new Float32Array(FOG.most); this._fogs = [];
    // banks of fog (mist over a wide area): x, z, radius, how thick 0..1 (0: none) | the radius inside which each is
    // at its thickest (m); and the clearings the other powers make in them: x, z, radius, how far open 0..1 (0: none)
    this.banks = new Float32Array(BANK.most * 4); this.bankIn = new Float32Array(BANK.most); this.clears = new Float32Array(BANK.clears * 4);
    // the same for the simulation, as entries like the puffs': x, z, radius, how thick (a clearing: below nought)
    this.wide = new Float32Array((BANK.most + BANK.clears) * 4);
    this._banks = []; this._bank = null;      // (the bank the power being held feeds)
    this._clears = []; for (let k = 0; k < BANK.clears; k++) this._clears.push({ by: -1, x: 0, z: 0, r: 0, k: 0, on: false });
    this._mid = 0;                            // the middle of the map (the whole map's fog lies about it)
    this.windAt = () => [0, 0];               // the weather's wind at a spot, m/s (the game sets this)
    // the portals: entrance x, z, radius (both), how far open 0..1 | exit x, z, seconds left, 1 when there are two.
    // The exit is a whole number of map cells from the entrance: portalCells is that offset (di, dj)
    this.portals = new Float32Array(8); this.portalCells = [0, 0];
    this._ends = []; this._pr = 0; this._plife = 0; this._hold = null;      // (the ends, oldest first: [0] the entrance)
    this.blink = null;                        // where the player blinks to, on the frame of the tap: { x, z }
    this._next = 0;                           // seconds until the next strike of a storm, or the next puff of mist
    this._t = 0;                              // a clock for the storm's gusts, s
    this._rang = false;                       // a crush being held has sent its ring of force
    this._chain = null;                       // bolts striking one after another along a line
    this.map = null;                          // the map, for where a bolt strikes (the highest thing near) and its cells
    this.clock = { pace: 1, look: 0 };        // how time runs for the world's one clock, and the sky's look (see _clock)
    this.bankNo = 0; this.bankNew = null;     // how many banks casts have made, and the newest (for the folk: main.js)
  }
  setMap(map) { this.map = map; }
  // The window the simulation holds has moved through the world by (dx, dz) m: everything held in its coordinates
  // moves the other way.
  shift(dx, dz) {
    const b = this.b;
    for (let i = 0; i < 8; i++) { const k = i * 12; b[k] -= dx; b[k + 1] -= dz; b[k + 8] -= dx; b[k + 9] -= dz; }
    for (const p of this.pulses) { p.args[0] -= dx; p.args[1] -= dz; p.args[10] -= dx; p.args[11] -= dz; }
    this.sky.rainX -= dx; this.sky.rainZ -= dz; this.reticle.x -= dx; this.reticle.z -= dz;
    this.hole.x -= dx; this.hole.z -= dz;
    for (let i = 0; i < 4; i++) { this.bolts[i * 4] -= dx; this.bolts[i * 4 + 2] -= dz; }
    for (let i = 0; i < this.fogs.length / 4; i++) { this.fogs[i * 4] -= dx; this.fogs[i * 4 + 1] -= dz; }
    this.portals[0] -= dx; this.portals[1] -= dz; this.portals[4] -= dx; this.portals[5] -= dz;
    for (const o of [...this._bolts, ...this._fogs, ...this._banks, ...this._clears, ...this._ends, ...this.thunder]) { o.x -= dx; o.z -= dz; }
    for (let i = 0; i < BANK.most; i++) { this.banks[i * 4] -= dx; this.banks[i * 4 + 1] -= dz; }
    for (let i = 0; i < BANK.clears; i++) { this.clears[i * 4] -= dx; this.clears[i * 4 + 1] -= dz; }
    for (let i = 0; i < BANK.most + BANK.clears; i++) { this.wide[i * 4] -= dx; this.wide[i * 4 + 1] -= dz; }
    if (this._chain) { this._chain.x -= dx; this._chain.z -= dz; }
    if (this.blink) { this.blink.x -= dx; this.blink.z -= dz; }
  }
  reset() {
    this.b.fill(0); for (const p of this.pulses) { p.t = 0; p.vx = p.vz = 0; } this.active = -1; this._rang = false; this.charge = 0; this.hole.on = false; this.hole.charge = 0; this.hole.pull = 0;
    this._bolts.length = 0; this._fogs.length = 0; this._chain = null; this.flash = 0;
    this._banks.length = 0; this._bank = null; this.banks.fill(0); this.bankIn.fill(0); this.clears.fill(0); this.wide.fill(0);
    for (const c of this._clears) { c.by = -1; c.k = 0; c.on = false; }
    this._ends.length = 0; this._pr = 0; this._plife = 0; this._hold = null; this.blink = null;
    this.bolts.fill(0); this.fogs.fill(0); this.fogRise.fill(0); this.portals.fill(0); this.portalCells[0] = this.portalCells[1] = 0;
    this.clock.pace = 1; this.clock.look = 0;
  }

  _set(slot, x, z, r, kind, dx, dz, s, mode, x0, z0, y, last) {
    const b = this.b, k = slot * 12;
    b[k] = x; b[k + 1] = z; b[k + 2] = r; b[k + 3] = kind; b[k + 4] = dx; b[k + 5] = dz; b[k + 6] = s; b[k + 7] = mode; b[k + 8] = x0; b[k + 9] = z0; b[k + 10] = y; b[k + 11] = last;
  }
  _clear(slot) { this.b[slot * 12 + 3] = 0; this.b[slot * 12 + 6] = 0; }
  // A pulse rings on for `seconds`, its strength fading over the second half (keep: it does not fade); grow: its
  // mode grows this much a second (a ring's radius). x0, z0: where a stroke starts (none: a round area).
  // It stays where it is put unless it is given a speed (p.vx, p.vz, m/s) after.
  _pulse(seconds, x, z, r, kind, dx, dz, s, mode, y, last, x0, z0, grow = 0, keep = false) {
    let p = this.pulses[0]; for (const q of this.pulses) if (q.t < p.t) p = q;
    p.t = seconds; p.T = seconds; p.grow = grow; p.keep = keep; p.vx = 0; p.vz = 0; p.wob = rnd() * 6.2832;
    const a = p.args; a[0] = x; a[1] = z; a[2] = r; a[3] = kind; a[4] = dx; a[5] = dz; a[6] = s; a[7] = mode; a[8] = y; a[9] = last;
    a[10] = x0 === undefined ? x : x0; a[11] = z0 === undefined ? z : z0;
    return p;
  }
  _height(x, z) { return this.map ? this.map.solidAt(x, z) : 0; }
  _cell() { return this.map && this.map.cell ? this.map.cell : 1; }
  // how thick the tree crowns are at a spot 0..1 (as the map was built: the CPU does not see them burn)
  _crown(x, z) {
    const m = this.map;
    if (!m || !m.soil || !m.n) return 0;
    const n = m.n, i = clamp(Math.floor(x / m.cell), 0, n - 1), j = clamp(Math.floor(z / m.cell), 0, n - 1);
    return m.soil[(j * n + i) * 4 + 3] || 0;
  }

  // How time runs at a spot, read from the time brushes as the simulation reads them: scale is its pace (1 as
  // usual, under 1 slowed, 0.02 stopped, over 1 fast forward); rewind 0..1 is how hard the spot is drawn back.
  timeAt(x, z) {
    let scale = 1, rewind = 0;
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, s = b[o + 6];
      if (b[o + 3] !== 16 || s <= 0) continue;
      const f = areaOf(hyp(x - b[o], z - b[o + 1]), b[o + 2]);
      if (f <= 0) continue;
      const mode = Math.round(b[o + 7]);
      if (mode === 1) scale = Math.max(scale, 1 + s * f);
      else if (mode === 2) rewind = Math.max(rewind, s * f);
      else scale *= 1 - s * f;
    }
    return { scale, rewind: Math.min(1, rewind) };
  }
  // How time runs for what has one clock for the whole world (the sway of the trees, the ripples on the water, the
  // waves over the grass, the weather, the clouds' drift): time as it is at the eye, each area of bent time counted
  // by how wide it is (one of 60 m or less not at all: only what is in it changes; from 400 m up in full: the eye
  // inside it sees nothing but it). Written into this.clock: pace (1 as usual, 0.02 stopped, up to 8 hurried, below
  // nought backward: rewound in full, one and a half times as fast as it ran) and look (what the sky is tinted as:
  // 1 slowed, 2 sped up, 3 turned back, 4 stopped, and how strongly as the part after the point; 0: as usual).
  _clock(x, z) {
    let scale = 1, rewind = 0, look = 0, most = 0;
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, s = b[o + 6];
      if (b[o + 3] !== 16 || s <= 0) continue;
      const f = areaOf(hyp(x - b[o], z - b[o + 1]), b[o + 2]) * smoothstep(WIDE_CLOCK[0], WIDE_CLOCK[1], b[o + 2]);
      if (f <= 0) continue;
      const mode = Math.round(b[o + 7]);
      if (mode === 1) scale = Math.max(scale, 1 + s * f);
      else if (mode === 2) rewind = Math.max(rewind, Math.min(1, s) * f);
      else scale *= 1 - Math.min(s, 0.99) * f;
      // (the sky takes the look of the one that holds the eye most, as strongly as the ground inside it is tinted)
      const shown = timeShown(s, mode, b[o + 2], b[o + 11]) * f;
      if (shown > most) { most = shown; look = (mode === 3 ? 4 : mode + 1) + Math.min(0.999, shown); }
    }
    this.clock.pace = scale - 2.5 * rewind; this.clock.look = look;
  }
  // Where something at (x, z) comes out if it has gone into the entrance (null: it has not). Only once both
  // portals are there and more than half open.
  throughPortal(x, z) {
    const p = this.portals;
    if (p[7] < 1 || p[3] <= 0.5 || hyp(x - p[0], z - p[1]) >= p[2]) return null;
    const cell = this._cell();
    return [x + this.portalCells[0] * cell, z + this.portalCells[1] * cell];
  }

  // ---- lightning: a bolt strikes the tallest thing within `look` m of where it is aimed (a crown, a crest, a
  // rock). Forty spots are looked at, spread evenly over the reach (a spiral out from the aim), and a few more round
  // the best of them. Each counts by its height, a crown 9 m more, less a little for being further off (5 m off
  // costs a third of a metre, 20 m off nearly six).
  _strike(x, z, power, look = 6) {
    let bx = x, bz = z;
    if (this.map && look > 0) {
      const m = this.map, score = (px, pz) => m.solidAt(px, pz) + 9 * this._crown(px, pz) - ((px - x) ** 2 + (pz - z) ** 2) / 70;
      let best = score(x, z);
      const a0 = rnd() * 6.2832;
      for (let k = 0; k < 40; k++) {
        const d = Math.sqrt((k + 0.5) / 40) * look, a = a0 + k * 2.39996, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = score(px, pz);
        if (h > best) { best = h; bx = px; bz = pz; }
      }
      // (the spots are about a quarter of the reach apart: a few tries within half that round the best find its top)
      const near = 0.15 * look;
      for (let k = 0; k < 6; k++) {
        const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * near, px = bx + Math.cos(a) * d, pz = bz + Math.sin(a) * d, h = score(px, pz);
        if (h > best) { best = h; bx = px; bz = pz; }
      }
    }
    // a gather being held near draws the bolt to its middle; so does the black hole, from as far as it pulls
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] === 4 && b[o + 7] === 2 && b[o + 6] > 0 && hyp(b[o] - bx, b[o + 1] - bz) < DRAWN) { bx = b[o]; bz = b[o + 1]; break; }
    }
    const hole = this.hole;
    if (hole.on && hyp(hole.x - bx, hole.z - bz) < hole.reach) { bx = hole.x; bz = hole.z; }
    // one that falls in a portal strikes out of the other
    const out = this.throughPortal(bx, bz); if (out) { bx = out[0]; bz = out[1]; }
    const y = this._height(bx, bz);
    this._pulse(STRIKE_S, bx, bz, 2.2 + 2.6 * power, 6, 0, 0, power, 0, y, 1);
    // and a small ring of force runs out from where it struck
    this._pulse(0.4, bx, bz, 7, 15, 0, 0, 0.35 * power, 0, y, 0, undefined, undefined, RING_SPEED);
    this._bolts.push({ x: bx, y, z: bz, age: 0 });
    if (this._bolts.length > 4) this._bolts.shift();
    this.flash = Math.max(this.flash, 0.4 + 0.6 * power);
    this.thunder.push({ x: bx, z: bz, power });
    // the mist it strikes through is thinned
    for (const p of this._fogs) if (hyp(p.x - bx, p.z - bz) < p.r) p.d -= 0.1;
    for (const p of this._banks) if (hyp(p.x - bx, p.z - bz) < p.r) p.d -= 0.1 * Math.min(1, (20 / p.r) ** 2);     // (a bank: by how little of it a bolt reaches)
  }

  // ---- mist: a puff of fog (vx, vz: its own drift, m/s); a new one past the eighth takes the place of the oldest
  _puff(x, z, r, thick, life, vx, vz) {
    this._fogs.push({ x, z, r, d: thick, vx, vz, life, T: life, rise: 0 });
    if (this._fogs.length > FOG.most) this._fogs.shift();
  }
  // ---- mist over a wide area: a bank of fog. The one a cast feeds: the bank already lying over much the same area
  // (the whole map's is always the same one), or a new one, which takes the place of the fainter of two.
  // (x, z, r: its middle and radius; whole: it lies over the whole map; life: how long it lasts once let go, s;
  // sent: it is sent one way, always a bank of its own)
  _bankAt(x, z, r, whole, life, sent = false) {
    let p = null;
    if (!sent) for (const q of this._banks) if (whole ? q.whole : !q.whole && !q.sent && hyp(q.x - x, q.z - z) < 0.5 * Math.max(r, q.r) && q.r < 2 * r && r < 2 * q.r) p = q;
    // (one that was fading is taken up as thick as it shows now: nothing jumps)
    if (p) { p.d = this._shown(p); p.life = Math.max(p.life, life); p.T = p.life; }
    else {
      p = { x, z, r, over: -1, d: 0, want: 0, rate: BANK.grow, vx: 0, vz: 0, life, T: life, whole, sent, front: false, held: false, go: 0, lim: 0, next: 0 };
      if (this._banks.length >= BANK.most) {
        let k = 0; for (let i = 1; i < this._banks.length; i++) if (this._shown(this._banks[i]) < this._shown(this._banks[k])) k = i;
        this._banks.splice(k, 1);
      }
      this._banks.push(p);
      // (a new bank by a cast: the folk near it may stop and puzzle at it, once; see main.js. Weather, never proof)
      this.bankNo++; this.bankNew = p;
    }
    return p;
  }
  // how thick a bank (or a puff) shows: as thick as it is, fading over the last 40 % of its life
  _shown(p) { return clamp(p.d, 0, 1) * Math.min(1, p.life / (p.T * 0.4)); }
  // How much of a bank a power's area covers 0..1: all of it when the power is as wide as the bank and over it, a
  // small share when the power is small (it cannot burn off, freeze out or blow away what it does not reach).
  _share(p, o, d) { const r = this.b[o + 2]; return Math.min(1, (r / p.r) ** 2) * areaOf(d, r + 0.5 * p.r); }
  // The banks: each rides the wind, is thinned by a gale, by heat and by ice by as much of it as they cover, runs at
  // the pace of the time over it, and lifts once its time is up. A power at work well inside a bank far wider than
  // itself acts on the fog where it is: heat, ice, a whirl's core, a gale's lane and the black hole make a clearing
  // (it opens fast, and closes slowly once the power stops); so do a crush and a slam (the fog is squeezed out from
  // under them); a lift makes one too and raises the fog it took as a puff, a cloud with a floor; a gather draws
  // the fog in: puffs gather at its middle. Then written out for the picture and the simulation.
  _mistWide(dt) {
    const b = this.b, hole = this.hole, C = this._clears;
    for (const c of C) c.on = false;
    for (const p of this._banks) {
      if (p.whole) { p.x = this._mid; p.z = this._mid; }
      const w = this.windAt(p.x, p.z) || [0, 0];
      let wx = w[0] || 0, wz = w[1] || 0, gx = 0, gz = 0, thin = 0;
      let scale = 1, rewind = 0;
      p.next -= dt;
      for (let k = 0; k < 8; k++) {
        const o = k * 12, kind = b[o + 3], s = b[o + 6];
        if (!kind || s <= 0) continue;
        const ox = p.x - b[o], oz = p.z - b[o + 1], d = hyp(ox, oz), sh = this._share(p, o, d);
        const mode = b[o + 7], r = b[o + 2];
        // (acted on where the power is: only where it is well inside a bank far wider than it)
        const inside = 3 * r < p.r && d + r < p.r;
        let clear = 0, cr = r, puff = 0;
        if (kind === 1) {
          if (mode < 0.5) { wx += b[o + 4] * s * sh; wz += b[o + 5] * s * sh; clear = smoothstep(8, 25, s); }
          else { thin += 0.02 * s * sh; clear = smoothstep(4, 20, s); cr = 0.6 * r; }
        } else if (kind === 2) {
          if (b[o + 4] || b[o + 5]) { wx += b[o + 4] * 6 * sh; wz += b[o + 5] * 6 * sh; }
          if (s > 200) { thin += 1.5 * sh; clear = 1; cr = 1.2 * r; }
        } else if (kind === 4) {
          const up = b[o + 11];
          if (mode === 2) { if (d > 0.01) { gx -= ox / d * 6 * sh; gz -= oz / d * 6 * sh; } puff = 1; }
          else if (mode === 1) clear = Math.min(1, s / 3);
          else if (mode > 2.5) {
            if (up < 0) { thin += 0.1 * sh; clear = Math.min(1, -up) * Math.min(1, s / 1.5); puff = clear; }
            else if (up > 0) clear = Math.min(1, up) * Math.min(1, s / 3);
            gx += b[o + 4] * 0.3 * sh; gz += b[o + 5] * 0.3 * sh;
          }
        } else if (kind === 5) { thin += 0.6 * sh; clear = 1; }
        else if (kind === 16 && sh > 0) {
          const m = Math.round(mode);
          if (m === 1) scale = Math.max(scale, 1 + s * sh); else if (m === 2) rewind = Math.max(rewind, Math.min(1, s) * sh); else scale *= 1 - Math.min(s, 0.99) * sh;
        }
        if (clear > 0.05 && inside) this._clear2(k, b[o], b[o + 1], cr, clear, dt);
        // (the fog a gather draws in, or a lift takes up: a puff of it, every half second, as thick as the bank is; the
        // gather then draws it to its middle, the lift raises it, as they do any puff)
        if (puff > 0.05 && inside && p.next <= 0 && this._shown(p) > 0.1) {
          const a = rnd() * 6.2832, e = Math.sqrt(rnd()) * r * 0.7;
          this._puff(b[o] + Math.cos(a) * e, b[o + 1] + Math.sin(a) * e, Math.max(4, r * 0.5), 0.3 + 0.6 * this._shown(p), 6, 0, 0); p.next = 0.5;
        }
      }
      if (hole.on) {
        const d = hyp(hole.x - p.x, hole.z - p.z);
        thin += 0.5 * Math.min(1, (hole.reach / p.r) ** 2) * areaOf(d, hole.reach + 0.5 * p.r);
        if (3 * hole.reach < p.r && d + hole.reach < p.r) this._clear2(8, hole.x, hole.z, 0.8 * hole.reach, hole.pull, dt);
      }
      // a gale tears it thin
      const u = hyp(wx, wz);
      if (u > 8) thin += (u - 8) * 0.02;
      const slow = Math.min(1, scale), fast = Math.max(1, scale), pace = slow * fast, sdt = dt * slow;
      if (!p.whole) {
        p.x += (0.8 * wx * (p.held ? 0 : 1) + p.vx + gx) * sdt; p.z += (0.8 * wz * (p.held ? 0 : 1) + p.vz + gz) * sdt;
        if (p.held) p.go += hyp(p.vx, p.vz) * sdt;
      }
      // (fed by the power: it thickens toward what the power gives it, fast while it is still thin; a tapped one
      // until it has come)
      if (p.want > 0) { p.d = Math.max(p.d, Math.min(p.want, p.d + Math.max(p.rate, p.d < BANK.first ? BANK.quick : 0) * dt)); if (!p.held && p.d >= p.want) p.want = 0; }
      p.d -= dt * (thin * pace + (fast > 1 ? 0.05 * fast : 0) + 0.6 * rewind);
      if (p.held) { p.life = p.T; p.held = false; } else p.life -= dt * pace;     // (the power holding it says so afresh each frame)
    }
    // (a bank being fed is kept however thin it is yet)
    let any = false; for (const p of this._banks) if (!(p.life > 0 && (p.d > 0.005 || p.want > 0))) any = true;
    if (any) { this._banks = this._banks.filter(p => p.life > 0 && (p.d > 0.005 || p.want > 0)); if (!this._banks.includes(this._bank)) this._bank = null; }
    for (const c of C) { if (!c.on) { c.k -= BANK.shut * dt; if (c.k <= 0) { c.k = 0; c.by = -1; } } }
    const B = this.banks, I = this.bankIn, O = this.clears; B.fill(0); I.fill(0); O.fill(0);
    for (let k = 0; k < this._banks.length; k++) {
      const p = this._banks[k], o = k * 4, rim = p.whole ? p.r / 2 : Math.min(BANK.rim * p.r, p.sent ? BANK.rimSent : BANK.rimMost);
      B[o] = p.x; B[o + 1] = p.z; B[o + 2] = p.r; B[o + 3] = Math.max(0.001, this._shown(p));
      // (thickest within this radius, thinning over the rim outside it; see bankPath in wgsl/common.js)
      I[k] = p.r * Math.sqrt(Math.max(0, 1 - 2 * rim / p.r));
    }
    if (this._banks.length) for (let k = 0; k < C.length; k++) { const c = C[k], o = k * 4; if (c.k > 0) { O[o] = c.x; O[o + 1] = c.z; O[o + 2] = c.r; O[o + 3] = c.k; } }
    // for the simulation: a bank wets, cools and rimes the ground under it less than a puff does; a clearing takes
    // out what the banks have at its middle
    const W = this.wide; W.fill(0);
    for (let k = 0; k < BANK.most; k++) { const o = k * 4; if (B[o + 3] > 0) { W[o] = B[o]; W[o + 1] = B[o + 1]; W[o + 2] = B[o + 2]; W[o + 3] = BANK.felt * B[o + 3] * B[o + 3]; } }
    for (let k = 0; k < BANK.clears; k++) {
      const o = k * 4, q = (BANK.most + k) * 4; if (!(O[o + 3] > 0)) continue;
      let t = 0; for (let j = 0; j < BANK.most; j++) if (W[j * 4 + 3] > 0) t += W[j * 4 + 3] * areaOf(hyp(O[o] - W[j * 4], O[o + 1] - W[j * 4 + 1]), W[j * 4 + 2]);
      W[q] = O[o]; W[q + 1] = O[o + 1]; W[q + 2] = O[o + 2]; W[q + 3] = -O[o + 3] * Math.min(1, t);
    }
  }
  // The banks and clearings as the picture wants them (the frame's `mist`, 28 numbers; see wgsl/common.js), for an
  // eye at (ex, ey, ez); heightAt(x, z): the ground's height. Returns whether there is any bank.
  // (The fog is a blanket on the ground. Seen from inside a bank, it is as deep over the eye as the eye stands under
  // its top; seen from outside, a bank lies on its own ground: the eye's height is taken over the ground at the
  // bank's nearest point, so a bank down in a valley, seen from the cliff over it, is not a column up to the eye.)
  wideFog(m, ex, ey, ez, heightAt, dt = 1 / 30) {
    const B = this.banks, I = this.bankIn, O = this.clears; let any = false;
    for (let k = 0; k < BANK.most; k++) {
      const o = k * 4, t = B[o + 3], r = B[o + 2], q = r > 0 ? I[k] / r : 0;
      m[o] = B[o]; m[o + 1] = B[o + 1]; m[o + 2] = r;
      m[o + 3] = t > 0 ? (BANK.dense + BANK.denser * (1 - smoothstep(50, 250, r))) * t * t : 0;
      m[8 + k * 2] = 1 / Math.max(1 - q * q, 1e-3); m[9 + k * 2] = I[k];
      m[20 + k] = 0; m[22 + k] = 0; m[25 + k] = -1e6;
      const p = this._banks[k];
      if (!(t > 0) || !p) continue;
      any = true;
      const deep = clamp(0.2 * r, BANK.deep[0], BANK.deep[1]), dx = ex - B[o], dz = ez - B[o + 1], d = hyp(dx, dz), f = d > r ? r / d : 1;
      // (the eye's height over the bank's ground, eased over about a second: the eye swinging over a drop or a flyer
      // crossing a ridge would otherwise turn the fog on and off over the whole screen in one frame)
      const now = Math.max(ey - heightAt(B[o] + dx * f, B[o + 1] + dz * f), 0);
      // (kept with the bank, not its slot: a bank moved to the other slot keeps its own)
      p.over = p.over < 0 ? now : p.over + (now - p.over) * Math.min(1, dt * 2.5);
      const over = p.over;
      m[20 + k] = Math.max(0, 1 - deep / Math.max(over, 0.01)); m[22 + k] = Math.max(deep - over, 0);
      m[25 + k] = ey - over + deep;              // (the fog's top over the bank's ground near the eye, a height)
    }
    for (let k = 0; k < BANK.clears; k++) {
      const o = k * 4, q = 12 + o, kk = O[o + 3]; let take = 0;
      // (what the banks hide a metre at the clearing's middle, as the picture has them there)
      if (kk > 0) for (let j = 0; j < BANK.most; j++) { const d2 = ((O[o] - m[j * 4]) ** 2 + (O[o + 1] - m[j * 4 + 1]) ** 2) / Math.max(m[j * 4 + 2] ** 2, 1); take += m[j * 4 + 3] * clamp(m[8 + j * 2] * (1 - d2), 0, 1); }
      m[q] = O[o]; m[q + 1] = O[o + 1]; m[q + 2] = O[o + 2]; m[q + 3] = kk * take;
    }
    m[24] = this.clock.look;
    return any;
  }
  // A clearing in a bank, made by brush `by` (8: the black hole) at (x, z), r wide, as far open as `much` allows:
  // the one that brush already has, or a free one.
  _clear2(by, x, z, r, much, dt) {
    let c = null;
    for (const q of this._clears) if (q.by === by) c = q;
    if (!c) for (const q of this._clears) if (!c && q.by < 0) c = q;
    if (!c) return;
    // (opened once a frame, however many banks the power stands in)
    if (!c.on) c.k = Math.min(much, c.k + BANK.open * dt);
    c.by = by; c.x = x; c.z = z; c.r = r; c.on = true;
  }
  // Each puff is carried by the wind and worked on by every power near it, then written out for the picture.
  _mist(dt) {
    const b = this.b, hole = this.hole;
    this._mistWide(dt);
    for (const p of this._fogs) {
      const t = this.timeAt(p.x, p.z), slow = Math.min(1, t.scale), fast = Math.max(1, t.scale), pace = slow * fast;
      const w = this.windAt(p.x, p.z) || [0, 0];
      let wx = w[0] || 0, wz = w[1] || 0;         // the air it rides on
      let gx = 0, gz = 0;                         // what else draws it along, m/s
      let thin = 0, spread = 0, lift = 0, press = 0;
      for (let k = 0; k < 8; k++) {
        const o = k * 12, kind = b[o + 3], s = b[o + 6];
        if (!kind || s <= 0) continue;
        const ox = p.x - b[o], oz = p.z - b[o + 1], d = hyp(ox, oz);
        const at = areaOf(d, b[o + 2]);                       // the power where the puff's middle is
        const over = areaOf(d, b[o + 2] + 0.5 * p.r);         // how much the power and the puff overlap
        if (over <= 0) continue;
        if (kind === 1) {
          if (b[o + 7] < 0.5) { wx += b[o + 4] * s * at; wz += b[o + 5] * s * at; }
          else if (at > 0) {
            // a whirl: round and round its middle, fastest a third of the way out, drawing in a little; its column
            // draws the fog up off the ground and thins it
            const nx = ox / Math.max(d, 0.3), nz = oz / Math.max(d, 0.3), q = d / Math.max(b[o + 2] * 0.33, 0.5);
            const v = s * q / (0.5 + 0.5 * q * q) * at;
            wx += (-nz - 0.15 * nx) * v; wz += (nx - 0.15 * nz) * v;
            const core = 1 - smoothstep(0.1, 0.6, d / Math.max(b[o + 2], 0.01));
            lift += 0.25 * s * core * at; thin += 0.02 * s * core * over;
          }
        } else if (kind === 2) {
          if (b[o + 4] || b[o + 5]) { wx += b[o + 4] * 6 * at; wz += b[o + 5] * 6 * at; }   // the draft of a driven fire
          if (s > 200) thin += 1.5 * over;                                                   // strong heat burns it off
        } else if (kind === 4) {
          const mode = b[o + 7], up = b[o + 11];
          if (mode === 2) { if (d > 0.01) { gx -= ox / d * 6 * over; gz -= oz / d * 6 * over; } }   // a gather draws it in
          else if (mode === 1) press += 6 * s * over;                                                  // a slam presses it down
          else if (mode > 2.5) {
            if (up < 0) { lift += 4 * s * Math.min(1, -up) * over; thin += 0.1 * over; }               // a lift raises it
            else if (up > 0) press += 6 * s * Math.min(1, up) * over;                                  // a crush presses it down
            gx += b[o + 4] * 0.3 * over; gz += b[o + 5] * 0.3 * over;                                  // a sideways pull drags it
          }
        } else if (kind === 5) thin += 0.6 * over;                                                     // ice freezes it out
      }
      // the black hole draws it in from far, and tears it apart close in
      if (hole.on) {
        const ox = hole.x - p.x, oz = hole.z - p.z, d = hyp(ox, oz);
        if (d < hole.reach * 1.5 && d > 0.01) { const v = Math.min(15, d / Math.max(dt, 1e-3)); gx += ox / d * v; gz += oz / d * v; }
        if (d < 10) thin += 0.5;
      }
      // a gale tears it thin and spreads it out
      const u = hyp(wx, wz);
      if (u > 8) { thin += (u - 8) * 0.02; spread += (u - 8) * 0.25; }
      // on the ground it is cold heavy air: it runs down a slope (up to 3 m/s) and gathers in the hollows; and a
      // light wind blowing it up a slope loses most of its way (a gale carries it up all the same)
      if (p.rise < 1 && this.map) {
        const e = Math.max(3, p.r * 0.4), h = (x, z) => this.map.solidAt(x, z);
        const sx = (h(p.x + e, p.z) - h(p.x - e, p.z)) / (2 * e), sz = (h(p.x, p.z + e) - h(p.x, p.z - e)) / (2 * e);
        if (Number.isFinite(sx) && Number.isFinite(sz)) {
          gx -= clamp(sx * 8, -3, 3); gz -= clamp(sz * 8, -3, 3);
          const sl = hyp(sx, sz), upw = wx * sx + wz * sz;        // (how fast the wind would carry it upward, m/s)
          if (upw > 0 && sl > 1e-4) {
            const k = clamp(upw / 3, 0, 0.8) * (1 - smoothstep(8, 16, u)), up = upw / sl;   // up: the wind's speed up the slope
            wx -= sx / sl * up * k; wz -= sz / sl * up * k;
          }
        }
      }
      // in slow time everything about it is slow; in fast forward it thins fast; rewound, it fades away
      const sdt = dt * slow;
      p.x += (0.8 * wx + p.vx + gx) * sdt; p.z += (0.8 * wz + p.vz + gz) * sdt;
      // it spreads by itself (slower as it thins) and faster in a gale; spread wider it is thinner (as much mist
      // over a wider area)
      const grow = (0.4 * Math.max(0, p.d) + spread) * dt * pace, r1 = Math.min(FOG.widest, p.r + grow);
      if (r1 > p.r) { p.d *= (p.r / r1) ** 2; p.r = r1; }
      p.d -= dt * (thin * pace + (fast > 1 ? 0.05 * fast : 0) + 0.6 * t.rewind);
      if (lift > 0) p.rise += lift * sdt; else p.rise = Math.max(0, p.rise - sdt);      // (it sinks back at 1 m/s)
      if (press > 0) p.rise = Math.max(0, p.rise - press * sdt);
      p.life -= dt * pace;
      // into a portal and out of the other
      const out = this.throughPortal(p.x, p.z); if (out) { p.x = out[0]; p.z = out[1]; }
    }
    this._fogs = this._fogs.filter(p => p.d > 0.005 && p.life > 0);
    this.fogs.fill(0); this.fogRise.fill(0);
    this._fogs.forEach((p, k) => {
      const o = k * 4;
      this.fogs[o] = p.x; this.fogs[o + 1] = p.z; this.fogs[o + 2] = p.r;
      this.fogs[o + 3] = Math.max(0.001, clamp(p.d, 0, 1) * Math.min(1, p.life / (p.T * 0.4)));   // (it fades over the last 40 % of its life)
      this.fogRise[k] = p.rise;
    });
  }

  // ---- space: an end of a portal pair placed at (x, z) as near as can be on a whole number of map cells from
  // `from` (so that what goes through lands cell for cell), and kept a little inside the map
  _exit(e, from, x, z, size) {
    const cell = this._cell(), lo = PORTAL.edge, hi = (size || (this.map ? this.map.size : 1e9)) - PORTAL.edge;
    const snap = (a, want) => {
      let n = Math.round((clamp(want, lo, hi) - a) / cell);
      while (n > 0 && a + n * cell > hi) n--;
      while (n < 0 && a + n * cell < lo) n++;
      return n;
    };
    e.di = snap(from.x, x); e.dj = snap(from.z, z);
    e.x = from.x + e.di * cell; e.z = from.z + e.dj * cell;
  }
  // The portals open, last their time once let go (at the pace time runs at the way in), close over their last
  // moments, and are written out.
  _portals(dt) {
    const E = this._ends, P = this.portals;
    if (!this._hold && E.length) { this._plife -= dt * this.timeAt(E[0].x, E[0].z).scale; if (this._plife <= 0) E.length = 0; }
    if (!E.length) { P.fill(0); this.portalCells[0] = this.portalCells[1] = 0; return; }
    for (const e of E) e.open = Math.min(1, e.open + dt / PORTAL.open);
    const a = E[0], linked = E.length === 2, b = linked ? E[1] : a;
    // (one size for both; never so wide that the two overlap)
    const r = linked ? Math.min(this._pr, 0.45 * hyp(b.x - a.x, b.z - a.z)) : this._pr;
    P[0] = a.x; P[1] = a.z; P[2] = r; P[3] = Math.min(a.open, b.open) * clamp(this._plife / PORTAL.close, 0, 1);
    P[4] = b.x; P[5] = b.z; P[6] = this._plife; P[7] = linked ? 1 : 0;
    this.portalCells[0] = linked ? b.di : 0; this.portalCells[1] = linked ? b.dj : 0;
  }

  // input: { sel: 0..9, area: 0..1, cast: { down, pressed, released, heldMs, dx, dy, hasDir, mag, peak } }   (dx right, dy up on the pad)
  // aim: { x, y, z } where the middle of the picture meets the ground. camYaw: the way the camera looks.
  update(dt, input, player, aim, camYaw, mapSize) {
    const c = input.cast, sel = input.sel, area = input.area;
    const pw = this.active >= 0 && !c.pressed ? this.active : sel;           // the power the size is for
    const whole = WIDE[pw] && area >= WHOLE;
    // the middle of the area: the aim, kept within reach; the whole map has its middle in the middle
    // (the reach is measured along the ground, so a flyer a few hundred metres up can cast at the ground below)
    let ax = aim.x, az = aim.z;
    const ddx = ax - player.x, ddz = az - player.z, dist = hyp(ddx, ddz);
    if (dist > REACH) { ax = player.x + ddx / dist * REACH; az = player.z + ddz / dist * REACH; }
    // (flying, an aim at the open sky acts on the ground under it, not up in the air where the flyer is)
    const ay = player.flying && aim.hit === false ? this._height(ax, az) : aim.y;
    const R = whole ? 1e5 : radiusOf(area, pw), Rs = whole ? R_MAX : R;           // Rs: the size that strengths are scaled by
    const mx = whole ? mapSize / 2 : ax, mz = whole ? mapSize / 2 : az;
    // which way: the pad's slide turned to the way the camera looks
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    let dx = sin, dz = -cos;                                                   // away from the eye, if no way is given
    const hasDir = !!c.hasDir;
    if (hasDir) { const wx = c.dx * cos + c.dy * sin, wz = c.dx * sin - c.dy * cos, l = hyp(wx, wz) || 1; dx = wx / l; dz = wz / l; }
    let hint = '', ringR = whole ? 0 : R;
    const hole = this.hole;
    this.tapped = -1; this.sky.rain = 0; this.shake = 0; hole.born = false; this.blink = null;
    this.thunder.length = 0;
    let gathering = false;

    if (c.pressed) { this.active = sel; this.charge = 0; this.casts++; this._next = 0.15; this._hold = null; this.form = ''; this._rang = false; this._bank = null; }
    this._mid = mapSize / 2;
    const i = this.active;
    if (i >= 0 && c.down && c.heldMs > TAP_MS) {
      const want = hasDir ? clamp(c.mag === undefined ? 1 : c.mag, 0, 1) : clamp((c.heldMs - TAP_MS) / 1000 / GROW_S, 0, 1);
      this.charge += (want - this.charge) * Math.min(1, dt * 10);
      const ch = this.charge, show = ch;
      if (i === WIND) {
        if (hasDir) { this.form = 'Wind'; this._set(0, mx, mz, R, 1, dx, dz, 3 + 42 * ch, 0, mx, mz, ay, show); }
        // (a whirl over the whole map is one great storm turning round its middle)
        else { this.form = 'Whirl'; this._set(0, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, 6 + 44 * ch, 1, mx, mz, ay, show); }
      } else if (i === FIRE) {
        // (at the low end the ground only warms and what can burn only smokes; it takes about a tenth to set light to it)
        const rate = (40 + 3460 * ch * ch) * Math.min(1, Math.sqrt(12 / Rs));
        this.form = hasDir ? 'Driven fire' : 'Heat';
        this._set(0, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, rate, 1, mx, mz, ay, show);
      } else if (i === WATER) {
        const rate = (0.02 + 1.33 * Math.pow(ch, 1.5)) * Math.min(1, Math.pow(10 / Rs, 1.5));
        this.form = hasDir ? 'Surge' : 'Pour';
        this._set(0, mx, mz, R, 3, hasDir ? dx : 0, hasDir ? dz : 0, rate, 0, mx, mz, ay, show);
      } else if (i === GRAVITY) {
        const s = ch;
        if (hasDir) {
          // up and down on the pad are up and down; left and right pull sideways as the camera sees it
          const l = hyp(c.dx, c.dy) || 1, px = c.dx / l, py = c.dy / l;
          const crush = py < 0 && Math.abs(py) >= Math.abs(px);
          this.form = Math.abs(py) >= Math.abs(px) ? (py > 0 ? 'Lift' : 'Crush') : 'Pull';
          if (crush) this.shake = clamp(1 - hyp(ax - player.x, az - player.z) / (R + 30), 0, 1) * s;
          this._set(0, crush ? ax : mx, crush ? az : mz, R, 4, cos * px * 26 * s, sin * px * 26 * s, (py > 0 ? 3.0 : 5.5) * s, 3, mx, mz, ay, Math.abs(py) >= Math.abs(px) ? -py : 0);   // (a pull sideways neither lifts nor crushes)
          // a crush coming down hard sends a ring of force out over the ground from its rim, once
          if (crush && s >= 0.3 && !this._rang) { this._rang = true; this._pulse(R * 1.5 / RING_SPEED + 0.25, ax, az, R * 2.4, 15, 0, 0, 0.55, R * 0.8, ay, 0, undefined, undefined, RING_SPEED); }
        } else if (hole.on) {
          this.form = 'Black hole'; this._clear(0);
        } else {
          this.form = 'Gather'; gathering = true;
          this._set(0, mx, mz, R, 4, 0, 0, 4 + 30 * ch, 2, mx, mz, ay, 0);
          // held on the smallest area it falls in on itself
          if (R <= HOLE.under) {
            hole.charge += dt;
            if (hole.charge > HOLE.after * 0.4) this.form = 'Gather: collapsing';
            if (hole.charge >= HOLE.after) { hole.on = true; hole.born = true; hole.age = 0; hole.x = mx; hole.z = mz; hole.y = ay + 4.5; hole.charge = 0; this._clear(0); }
          }
        }
      } else if (i === ICE) {
        // (the brush's mode carries how much of the power is used: at the low end there is frost and no ice to speak of)
        const grow = (0.01 + 1.49 * Math.pow(ch, 1.5)) * Math.min(1, Math.sqrt(12 / Rs)), tall = 0.12 + 0.88 * ch;
        if (hasDir) {
          // a wall thrown up from the aim the way it is sent: three times as long as the area is wide (50 m at most)
          // (no thinner than a few cells, and never much taller than it is thick: ice that stands as a blade breaks)
          const len = Math.min(R * 3, LIMIT), wide = Math.max(4.5, R * 0.3);
          this.form = 'Ice wall'; this._set(0, mx + dx * len, mz + dz * len, wide, 5, dx, dz, grow * 1.6, ch, mx, mz, ay, Math.min(clamp(R * 0.6, 2.5, 12), wide * 1.5) * tall);
        } else { this.form = 'Freeze'; this._set(0, mx, mz, R, 5, 0, 0, grow, ch, mx, mz, ay, clamp(R * 0.45, 1.2, 9) * tall); }
      } else if (i === LIGHTNING) {
        this._clear(0);
        if (hasDir) {
          // bolts strike one after another along the way it is sent, each a few metres on (at the tallest thing
          // within 4 m)
          this.form = 'Chain lightning';
          if (!this._chain) this._chain = { x: mx, z: mz, d: 0, wait: 0 };
          const ch2 = this._chain; ch2.wait -= dt;
          if (ch2.wait <= 0 && ch2.d <= R * 2) { this._strike(ch2.x + dx * ch2.d, ch2.z + dz * ch2.d, 0.35 + 0.65 * ch, 4); ch2.d += 3 + 3 * ch; ch2.wait = 0.16 - 0.08 * ch; }
          if (ch2.d > R * 2) { ch2.d = 0; ch2.x = mx; ch2.z = mz; ch2.wait = 0.5; }
        } else {
          // a thunderstorm: rain over the area, and bolts strike in it, more often the stronger it is, each at the
          // tallest thing within its reach (14 m for a weak bolt, 36 m for the strongest)
          this.form = 'Thunderstorm';
          this.sky.rain = 0.25 + 0.75 * ch; this.sky.rainX = mx; this.sky.rainZ = mz; this.sky.radius = Math.max(R, 12);
          this._next -= dt;
          if (this._next <= 0) { const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * R * 0.9, pw = 0.4 + 0.6 * ch; this._strike(mx + Math.cos(a) * d, mz + Math.sin(a) * d, pw, 14 + 22 * pw); this._next = 2.4 - 2.0 * ch + rnd() * 0.5; }
          // and it brings a gusty wind: the wind blowing there (if there is next to none, from the west), rising to
          // gusts and easing off again every few seconds, harder the stronger the storm (even at its calmest a
          // breeze of over 5 m/s)
          this._t += dt;
          const w = this.windAt(mx, mz) || [0, 0], wl = hyp(w[0] || 0, w[1] || 0), ux = wl > 0.3 ? w[0] / wl : 1, uz = wl > 0.3 ? w[1] / wl : 0;
          const gust = 0.55 + 0.45 * Math.sin(this._t * 0.9) * Math.sin(this._t * 0.37 + 1);
          this._set(0, mx, mz, Math.max(R, 12) * 1.5, 1, ux, uz, 5 + (4 + 16 * ch) * gust, 0, mx, mz, ay, 0.3);
        }
      } else if (i === MIST) {
        // puffs of fog settle at random over the area, one every third of a second or so, thicker the longer it is
        // held (held long, thicker than shows: it spreads and thins as it lies, so it stays thick fog for a good
        // while); each lasts half a minute. Sent one way, they drift that way: a fog bank
        this._clear(0);
        this.form = hasDir ? 'Fog bank' : 'Mist';
        if (R > LIMIT) {
          // over a wide area: a bank of fog, not puffs. Held still it lies over the area and thickens the longer it
          // is held: a thin mist within a second, then slowly to the full, where the land stands in thick fog (sight
          // is down to some tens of metres). It lasts half a minute once let go.
          let p = this._bank;
          if (p && p.sent && !p.front && p.go >= p.lim) p = this._bank = null;      // (it has rolled over the area: let go, it rolls on, and the next sets out)
          if (!p || p.sent !== hasDir || (!hasDir && p.whole !== whole) || !this._banks.includes(p)) {
            if (hasDir) {
              // sent one way: a bank as wide as the area that starts up wind of the aim (and of the player, if they
              // stand up wind of it), rolls over it at up to 50 m/s and on; once it has passed, the next sets out.
              // (The whole map: a front, the rim of a bank far wider than the map, which rolls in and stays.)
              const rb = whole ? BANK.front * mapSize : R, lead = BANK.lead + Math.max(0, (ax - player.x) * dx + (az - player.z) * dz);
              p = this._bankAt(ax - dx * (rb + lead), az - dz * (rb + lead), rb, false, FOG.life, true);
              p.front = whole; p.lim = whole ? rb + lead : 2 * rb + lead + BANK.lead;
            } else p = this._bankAt(mx, mz, R, whole, FOG.life);
            this._bank = p;
          }
          if (hasDir) {
            // (how far the thumb has slid: how fast it rolls and how thick it is)
            const v = (0.4 + 0.6 * ch) * clamp(Rs / 8, 6, 50), on = p.go < p.lim ? v : 0;
            p.vx = dx * on; p.vz = dz * on; p.want = 0.3 + 0.7 * ch; p.rate = 3 * BANK.grow;
          } else {
            // (it lies where it is aimed: it follows the aim, and the size chosen)
            const e = Math.min(1, dt * 2); p.vx = p.vz = 0; p.want = 1; p.rate = BANK.grow;
            if (!whole) { p.x += (mx - p.x) * e; p.z += (mz - p.z) * e; p.r += (R - p.r) * e; }
          }
          p.held = true;
        } else {
        this._next -= dt;
        if (this._next <= 0) {
          const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * R * 0.8, v = hasDir ? 1.5 + 4 * ch : 0;
          this._puff(mx + Math.cos(a) * d, mz + Math.sin(a) * d, Math.max(4, R * 0.45), 0.4 + 0.8 * ch, FOG.life, dx * v, dz * v);
          this._next = FOG.every;
        }
        }
      } else if (i === BLOOM) {
        if (hasDir) { const len = Math.min(R * 2, LIMIT); this.form = 'Wild growth'; this._set(0, mx + dx * len, mz + dz * len, Math.max(2, R * 0.35), 9, dx, dz, 0.1 + 0.9 * ch, 1, mx, mz, ay, show); }
        else { this.form = 'Bloom'; this._set(0, mx, mz, R, 9, 0, 0, 0.1 + 0.9 * ch, 0, mx, mz, ay, show); }
      } else if (i === TIME) {
        // a bubble of changed time over the area. Held still it runs slow (at full strength a twentieth of the
        // usual pace); slid toward the eye it runs backward (the area is drawn back to how it was); slid any other
        // way it runs fast (up to eight times)
        const back = hasDir && c.dy < 0 && Math.abs(c.dy) >= Math.abs(c.dx);
        let mode, s;
        if (back) { this.form = 'Rewind'; mode = 2; s = 0.2 + 0.8 * ch; }
        else if (hasDir) { this.form = 'Fast forward'; mode = 1; s = 7 * ch; }
        else { this.form = 'Slow time'; mode = 0; s = 0.45 + 0.5 * ch; }
        this._set(0, mx, mz, R, 16, 0, 0, s, mode, mx, mz, ay, 0.25 + 0.75 * ch);
      } else if (i === SPACE) {
        this._clear(0);
        if (hasDir) {
          // a pair: the entrance at the aim, the exit that far off the way it is sent (15 m to 150 m)
          this.form = 'Portal pair';
          if (this._hold !== 'pair') { this._ends = [{ x: mx, z: mz, open: 0 }, { x: mx, z: mz, open: 0 }]; this._hold = 'pair'; }
          const a = this._ends[0], far = 15 + 135 * ch;
          a.x = mx; a.z = mz; this._exit(this._ends[1], a, mx + dx * far, mz + dz * far, mapSize);
          this._pr = Math.min(R, PORTAL.most);
        } else {
          // one portal opens at the aim, wider the longer it is held. The next one held is its exit; after that
          // each new one takes the place of the older of the two
          this.form = 'Portal';
          if (this._hold !== 'one') { if (this._ends.length >= 2) this._ends.shift(); this._ends.push({ x: mx, z: mz, open: 0 }); this._hold = 'one'; }
          const e = this._ends[this._ends.length - 1];
          if (this._ends.length === 2) this._exit(e, this._ends[0], mx, mz, mapSize); else { e.x = mx; e.z = mz; }
          this._pr = Math.min(R, PORTAL.most) * (0.4 + 0.6 * ch);
          ringR = this._pr;
        }
        this._plife = PORTAL.life;
      }
      hint = whole && (i === TIME || i === MIST) ? (WHOLE_HINT[this.form] ??= this.form + ' · whole map') : this.form;   // (made once each)
    }
    if (!gathering) hole.charge = 0;
    if (c.released && i >= 0) {
      this._clear(0);
      this._chain = null; this._hold = null;
      if (c.heldMs <= TAP_MS) {
        // the quick form. A plain tap is all of it; a flick is as much of it as the flick was long (a short one: a puff)
        const f = hasDir ? 0.12 + 0.88 * clamp(c.peak === undefined ? 1 : c.peak, 0, 1) : 1;
        // (a push sends a ring of force out over the ground; one flicked a way runs out that way, in a fan)
        const fan = hasDir ? 0.3 : 0;
        if (i === WIND) {
          if (whole) this._pulse(0.5, mx, mz, R, 1, dx, dz, 55 * f, 0, ay, 1);
          else {
            // a gust: a body of wind that runs across the area the way it is sent (away from the eye if not
            // slid), at 25 to 45 m/s, from behind the middle to beyond it (never more than about three seconds
            // of running), with a fan of force running ahead of it that raises the dust
            const sp = 25 + 20 * f, run = Math.min(1.4 * R, 2.6 * sp), back = run / 2;
            const p = this._pulse(0.4 + run / sp, mx - dx * back, mz - dz * back, Math.max(4, R * 0.6), 1, dx, dz, 55 * f, 0, ay, 1);
            p.vx = dx * sp; p.vz = dz * sp;
            this._pulse(run / RING_SPEED + 0.2, mx - dx * back, mz - dz * back, Math.min(R * 1.8, run + 40), 15, dx, dz, 0.4 * f, 0, ay, 0.55, undefined, undefined, RING_SPEED);
          }
          hint = 'Gust';
        } else if (i === FIRE) {
          this._pulse(0.45, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, 9000 * f * f * Math.min(1, Math.sqrt(12 / Rs)), 0, ay, f); hint = 'Flame';
          this._pulse(R * 1.3 / RING_SPEED + 0.25, mx, mz, R * 1.3, 15, dx, dz, 0.3 * f, 0, ay, fan, undefined, undefined, RING_SPEED);
        } else if (i === WATER) {
          this._pulse(0.6, mx, mz, R, 3, hasDir ? dx : 0, hasDir ? dz : 0, 2.5 * f * Math.min(1, Math.pow(10 / Rs, 1.5)), 0, ay, 1); hint = 'Burst';
          this._pulse(R * 1.3 / RING_SPEED + 0.25, mx, mz, R * 1.3, 15, dx, dz, 0.25 * f, 0, ay, fan, undefined, undefined, RING_SPEED);
        } else if (i === GRAVITY) {
          const rr = Math.min(R, CRUSH_REACH); this._pulse(1.1, ax, az, rr, 4, 0, 0, 5.5 * f, 1, ay, 0); hint = 'Slam'; this.shake = clamp(1 - hyp(ax - player.x, az - player.z) / (rr + 30), 0, 1) * f;
          // (its ring starts at the slam's rim and runs out from there)
          this._pulse(rr * 1.5 / RING_SPEED + 0.25, ax, az, rr * 2.4, 15, 0, 0, 0.7 * f, rr * 0.8, ay, 0, undefined, undefined, RING_SPEED);
        }
        else if (i === ICE) { this._pulse(0.6, mx, mz, R, 5, 0, 0, 3.0 * f * Math.min(1, Math.sqrt(12 / Rs)), f, ay, clamp(R * 0.45, 1.2, 9)); hint = 'Ice burst'; }
        else if (i === LIGHTNING) { this._strike(mx, mz, 0.3 + 0.7 * f, Math.max(8, Math.min(R, 25))); hint = 'Bolt'; }
        else if (i === MIST && R > LIMIT) {
          // over a wide area: a fog that comes within a second and is gone again in ten (flicked: it drifts that way)
          const p = this._bankAt(mx, mz, R, whole, FOG.tapLife), v = hasDir && !whole ? 0.6 * clamp(Rs / 8, 6, 50) : 0;
          p.want = Math.max(p.want, BANK.tap * f); p.rate = BANK.come; p.vx = dx * v; p.vz = dz * v; hint = 'Fog';
        }
        else if (i === MIST) { this._puff(mx, mz, Math.max(4, R * 0.6), 0.9 * f, FOG.tapLife, hasDir ? dx * 3 : 0, hasDir ? dz * 3 : 0); hint = 'Puff of mist'; }
        else if (i === BLOOM) { this._pulse(0.7, mx, mz, R, 9, 0, 0, f, 2, ay, 1); hint = 'Burst of bloom'; }
        // (time stops for three seconds over a small area, for up to eight over a wide one: a world standing still
        // is there to be walked through)
        else if (i === TIME) { this._pulse(3 + 5 * smoothstep(LIMIT, R_MAX, Rs), mx, mz, R, 16, 0, 0, 0.98, 3, ay, 1, undefined, undefined, 0, true); hint = 'Stop time'; }
        else {
          // a blink: the player is at the aim at once, and a small ring of force runs out from where they arrive
          this.blink = { x: ax, z: az };
          this._pulse(6 / RING_SPEED + 0.25, ax, az, 6, 15, 0, 0, 0.5, 0, ay, 0, undefined, undefined, RING_SPEED); hint = 'Blink';
        }
        this.tapped = i;
      } else if (i === WIND && this.charge > 0.15) {
        // a wind let go blows on for a few seconds, dying away: time to send another against it
        if (this.form === 'Wind') this._pulse(8.0, mx, mz, R, 1, dx, dz, (3 + 42 * this.charge) * 0.9, 0, ay, 0.7);
        else this._pulse(6.0, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, (6 + 44 * this.charge) * 0.9, 1, ay, 0.7);
      } else if (i === MIST && this._bank) {
        // a bank let go lies half a minute more; one that was sent rolls on the way it was going
        const p = this._bank;
        if (p.sent && !p.front) { const v = (0.4 + 0.6 * this.charge) * clamp(Rs / 8, 6, 50); p.vx = dx * v; p.vz = dz * v; }
        p.want = 0;
      } else if (i === TIME && (this.form === 'Slow time' || this.form === 'Fast forward')) {
        // slow or fast time let go comes back to the usual pace over a second
        const slow = this.form === 'Slow time', s = slow ? 0.45 + 0.5 * this.charge : 7 * this.charge;
        if (s > 0.02) this._pulse(1.0, mx, mz, R, 16, 0, 0, s, slow ? 0 : 1, ay, 0.25 + 0.75 * this.charge);
      } else if (i === TIME && this.form === 'Rewind') {
        // a rewind let go eases off over half a second (over a wide area its look would otherwise be gone at a blow)
        this._pulse(0.6, mx, mz, R, 16, 0, 0, 0.2 + 0.8 * this.charge, 2, ay, 0.25 + 0.75 * this.charge);
      }
      this.active = -1; this.charge = 0; this._bank = null;
    }
    // taps, strikes, rings and winds let go ring on and fade, at the pace time runs where each is (a stop of time
    // itself always runs its three seconds). A gust travels (its start, x0 z0, stays where it set out); a whirl let
    // go drifts off with the wind there (at seven tenths of its speed) and wanders a little from side to side
    for (const p of this.pulses) {
      if (p.t > 0) {
        const a = p.args, env = p.keep ? 1 : Math.min(1, p.t / (p.T * 0.5));
        const sdt = dt * (a[3] === 16 ? 1 : this.timeAt(a[0], a[1]).scale);
        if (p.vx || p.vz) { a[0] += p.vx * sdt; a[1] += p.vz * sdt; }
        if (a[3] === 1 && a[7] >= 0.5) {
          const w = this.windAt(a[0], a[1]) || [0, 0], age = p.T - p.t + p.wob;
          a[0] += (0.7 * (w[0] || 0) + 1.5 * Math.sin(age * 1.3)) * sdt; a[1] += (0.7 * (w[1] || 0) + 1.5 * Math.cos(age * 1.1)) * sdt;
        }
        a[7] += p.grow * sdt;
        // (time stopped shows less and less over its last moments: it is about to run again)
        this._set(p.slot, a[0], a[1], a[2], a[3], a[4], a[5], a[6] * env, a[7], a[10], a[11], a[8], a[3] === 16 && p.keep ? a[9] * Math.min(1, p.t / 0.4) : a[9]); p.t -= sdt;
        if (!hint && a[3] === 16 && p.keep) hint = a[2] > 5e4 ? 'Time stopped · whole map' : 'Time stopped';
      } else this._clear(p.slot);
    }
    // a whirl with a wind blown through it: the wind tears at it (it weakens) and, once let go, carries it off
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] !== 1 || b[o + 7] < 0.5 || b[o + 6] <= 0) continue;
      let wx = 0, wz = 0;
      for (let j = 0; j < 8; j++) {
        const q = j * 12;
        if (j === k || b[q + 3] !== 1 || b[q + 7] > 0.5 || b[q + 6] <= 0) continue;
        const d = hyp(b[o] - b[q], b[o + 1] - b[q + 1]) / Math.max(b[q + 2], 0.01), f = 1 - clamp((d - 0.5) / 0.5, 0, 1);
        wx += b[q + 4] * b[q + 6] * f; wz += b[q + 5] * b[q + 6] * f;
      }
      const w = hyp(wx, wz);
      if (w <= 0) continue;
      b[o + 6] *= 1 - clamp(w / (b[o + 6] * 1.1), 0, 0.85);
      const p = this.pulses.find(q => q.slot === k); if (p && p.t > 0) { p.args[0] += wx * dt * 0.6; p.args[1] += wz * dt * 0.6; }
    }
    // the black hole runs its course whatever the thumbs do: it opens, draws everything in, and is gone in a flash
    // (at the pace time runs where it is: slowed, it lasts longer)
    if (hole.on) {
      hole.age += dt * this.timeAt(hole.x, hole.z).scale;
      const a = hole.age, L = HOLE.life;
      hole.pull = clamp(a / 0.8, 0, 1) * clamp((L - a) / 0.35, 0, 1);
      hole.flash = clamp(1 - (L - a) / 0.5, 0, 1);
      hole.eventR = 0.6 + 1.9 * clamp(a / 2.5, 0, 1);
      this.shake = Math.max(this.shake, clamp(1 - hyp(hole.x - player.x, hole.z - player.z) / (HOLE.reach * 1.5), 0, 1) * (0.5 + 0.5 * hole.flash) * hole.pull);
      if (a >= L) { hole.on = false; hole.pull = 0; hole.flash = 0; }
      if (!hint) hint = 'Black hole';
    }
    // the portals open and close; bolts fade fast (slowly where time is slow); the mist drifts and thins away
    this._portals(dt);
    for (const bt of this._bolts) bt.age += dt / 0.3 * this.timeAt(bt.x, bt.z).scale;
    this._bolts = this._bolts.filter(bt => bt.age < 1);
    this.bolts.fill(0); this._bolts.forEach((bt, k) => this.bolts.set([bt.x, bt.y, bt.z, Math.max(bt.age, 0.001)], k * 4));
    this.flash = Math.max(0, this.flash - dt * 4);
    this._mist(dt);
    this._clock(player.x, player.z);
    // the mark on the ground: always there faintly for the chosen power, bright while it is cast
    // (a portal's mark is the portal's size; time has no way to point, so it shows no arrow)
    const m = this.reticle, shown = i >= 0 ? i : sel;
    if (shown === SPACE && this._hold !== 'one') ringR = Math.min(R, PORTAL.most);
    m.x = ax; m.z = az; m.r = ringR; m.kind = shown + 1;
    const showDir = hasDir && shown !== TIME && !(shown === GRAVITY && Math.abs(c.dy) > Math.abs(c.dx));
    m.dx = dx; m.dz = dz; m.arrow = showDir ? clamp(R * 0.8, 2.5, 30) : 0;
    m.glow = i >= 0 && c.down ? 0.55 + 0.45 * this.charge : 0.2;
    this.hint = hint;
    return hint;
  }
}
