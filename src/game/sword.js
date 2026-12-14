// ---- The Sword's shared head. Every Sword package builds on exactly this text (tools/workflows/r5-prompts/sword-common.txt):
// sword-core's src/game/sword.js begins with it unchanged; the other packages carry it, with the stand-in class, until
// sword-core lands. The design: tools/workflows/sword/DESIGN.md (records 3.1, events 3.2, geometry 3.3).
import { clamp } from '../core/math.js';

export const REC = 16, MAX_RECORDS = 512, EV = 24, MAX_EVENTS = 16, MAX_STAMPS = 64, FX = 16, MAX_FX = 64;
export const K_LINE = 0, K_LEVEL = 1, K_SHAFT = 2, K_VOID = 3;
export const F_CARVED = 1, F_RELEASED = 2, F_REALM2 = 4, F_INFINITE = 8, F_PENDING = 16, F_JOIN_A = 32,
  F_JOIN_B = 64, F_SEAM = 128, F_RAY = 256, F_FOLDED = 512;
export const E_CUT = 1, E_RELEASE = 2, E_SEAL = 3, E_THING = 4;
export const R_X0 = 0, R_Z0 = 1, R_X1 = 2, R_Z1 = 3, R_HALF = 4, R_DEPTH = 5, R_Y = 6, R_KIND = 7, R_FLAGS = 8,
  R_BORN = 9, R_HOLD = 10, R_A0 = 11, R_A1 = 12, R_GOLD = 13, R_HEAL = 14, R_ID = 15;
export const V_TYPE = 0, V_REC = 1, V_KIND = 2, V_REALM = 3, V_X0 = 4, V_Z0 = 5, V_X1 = 6, V_Z1 = 7, V_HALF = 8,
  V_DEPTH = 9, V_Y = 10, V_REACH = 11, V_PX = 12, V_PY = 13, V_PZ = 14, V_DELAY = 15, V_NX = 16, V_NY = 17,
  V_NZ = 18, V_A0 = 19, V_A1 = 20, V_OX = 21, V_OZ = 22, V_FLAGS = 23;
// sword light (sword.fx: MAX_FX instances of FX floats: kind, age 0..1, realm, width | p0 xyz, - | p1 xyz, - | p2 xyz, seed)
// (FX_ARC: a level band at height p0.y about p0.xz, radius p1.x, start bearing p1.y, signed sweep p1.z, width p2.x)
export const FX_SLASH = 0, FX_PHANTOM = 1, FX_RING = 2, FX_FLYING = 3, FX_RIFT = 4, FX_TIME = 5, FX_HALFRIM = 6,
  FX_TRAIL = 7, FX_SPARKS = 8, FX_ARC = 9;
// the figure's swing kinds (sword.pose[2]); realm II plays 1, 2, 3 and 7 at 1.5 x; 9 and 10 are realm II's own
// Realm I's blows are played from phase BLOW_FROM (the blow lands at 0.5): the raise shows for two or three frames.
// The chop's T is the longest that keeps its tip within 30-45 m/s (tools/tests/sword-cuts.test.mjs). (review 6)
export const BLOW_FROM = 0.3, BLOW_T = { chop: 0.44, sweep: 0.45, thrust: 0.35 };
export const SWING_NONE = 0, SWING_CHOP = 1, SWING_SWEEP = 2, SWING_THRUST = 3, SWING_DASH = 4, SWING_SHEATHE = 5,
  SWING_GUARD = 6, SWING_GUIDE = 7, SWING_FLOAT = 8, SWING_TEAR = 9, SWING_STILL = 10;
// (realm I's second, the Crescent, is the Side Slash since round 3: the owner, "a side slash ability that cuts
// everything"; it was hidden with the rest when the owner kept only the Iaido Dash and the Heaven Splitter)
export const ABILITY_NAMES = [
  ['One Line', 'Side Slash', 'Flying Sword', 'Iaido Dash', 'Sword Ward'],
  ['Heaven Splitter', 'Mountain Leveller', 'Ten-Thousand Swords', 'Space Cut', 'Time Cut']];

// The size slider for each ability: what it sets, from lo to hi metres (each step multiplies), the whole map from
// SWORD_WHOLE up where `whole`, and the default.
export const SWORD_WHOLE = 0.95;
export const IAIDO_REACH = 500;            // (the Iaido Dash's longest: its slider's top, and how far its aim reaches)
export const SLIDERS = [
  // (the Side Slash reaches 3 to 150 m round the player: the Crescent's radius was 2 to 30 m)
  [{ what: 'depth', lo: 2, hi: 40, def: 12 }, { what: 'reach', lo: 3, hi: 150, def: 25 }, { what: 'depth', lo: 2, hi: 40, def: 6 },
   { what: 'dash', lo: 6, hi: IAIDO_REACH, def: 40 }, { what: 'radius', lo: 3, hi: 12, def: 6 }],
  [{ what: 'length', lo: 4, hi: 1500, whole: true, def: 600 }, { what: 'radius', lo: 10, hi: 1500, whole: true, def: 60 },
   { what: 'depth', lo: 4, hi: 60, def: 12 }, { what: 'length', lo: 40, hi: 600, def: 120 },
   { what: 'reach', lo: 50, hi: 1500, whole: true, def: Infinity }]];
const metres = r => (r < 20 ? r.toFixed(0) : r < 200 ? String(Math.round(r / 5) * 5) : String(Math.round(r / 50) * 50)) + ' m';
const _slider = { value: 0, label: '', short: '' };
// The slider's meaning for an ability (realm 1..2, ability 0..4) at a place 0..1: { value (m; Infinity for the whole
// map), label ('length 600 m'), short ('600 m') }. One object, used again by the next call: read it at once.
export function swordSlider(realm, ability, area) {
  const s = SLIDERS[realm - 1][ability], a = clamp(area, 0, 1);
  if (s.whole && a >= SWORD_WHOLE) { _slider.value = Infinity; _slider.label = _slider.short = 'whole map'; return _slider; }
  const v = s.lo * Math.pow(s.hi / s.lo, s.whole ? a / SWORD_WHOLE : a);
  _slider.value = v; _slider.short = metres(v); _slider.label = s.what + ' ' + _slider.short;
  return _slider;
}
// How deep the Heaven Splitter cuts (the owner, 2026-12-07: "dont make the cut infinitely deep let me decide from 1
// meter to 100 meters"): its own slider beside the length's (ui/touch.js), lo to hi m (each step multiplies), the
// cut that deep under the ground along all its length (it was 60 m, and down to 20 m under the lowest ground on the
// line, so that through a hill it went down hundreds of metres).
export const CUT_DEPTH = { lo: 1, hi: 100, def: 30 };
export const cutDepthAt = a => CUT_DEPTH.lo * Math.pow(CUT_DEPTH.hi / CUT_DEPTH.lo, clamp(a, 0, 1));
export const cutDepthArea = v => clamp(Math.log(clamp(v, CUT_DEPTH.lo, CUT_DEPTH.hi) / CUT_DEPTH.lo) / Math.log(CUT_DEPTH.hi / CUT_DEPTH.lo), 0, 1);
// The place on the slider that gives a value (m): the inverse of swordSlider (Infinity: the whole map).
export function swordAreaFor(realm, ability, value) {
  const s = SLIDERS[realm - 1][ability];
  if (value === Infinity) return 1;
  const t = clamp(Math.log(Math.max(value, s.lo) / s.lo) / Math.log(s.hi / s.lo), 0, 1);
  return s.whole ? Math.min(t, 0.999) * SWORD_WHOLE : t;
}

// How a line's ends are read from its flags: 0 the segment A-B, 1 the whole line through A and B (F_INFINITE),
// 2 the ray from A through B and on (F_RAY).
export const endsOf = f => ((f | 0) & F_INFINITE) ? 1 : ((f | 0) & F_RAY) ? 2 : 0;
// Horizontal distance from (x, z) to event k's segment, its ends read as endsOf says.
function segDist(ev, o, x, z, ends) {
  const ax = ev[o + V_X0], az = ev[o + V_Z0], dx = ev[o + V_X1] - ax, dz = ev[o + V_Z1] - az, L2 = dx * dx + dz * dz;
  let t = L2 > 0 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0;
  if (ends === 0) t = clamp(t, 0, 1); else if (ends === 2) t = Math.max(t, 0);
  const px = ax + dx * t - x, pz = az + dz * t - z;
  return Math.sqrt(px * px + pz * pz);
}
// Does event k (in the events array ev) cut a thing standing from y0 to y1 at (x, z), radius r (window m)? No allocation.
export function eventHits(ev, k, x, y0, y1, z, r) {
  const o = k * EV, type = ev[o + V_TYPE], kind = ev[o + V_KIND];
  if (type === E_THING) {
    if (segDist(ev, o, x, z, 0) > ev[o + V_REACH] + r) return false;
    const ny = ev[o + V_NY];
    if (Math.abs(ny) < 1e-4) return true;                       // an upright plane crosses everything in reach
    const y = ev[o + V_PY] - (ev[o + V_NX] * (x - ev[o + V_PX]) + ev[o + V_NZ] * (z - ev[o + V_PZ])) / ny;
    return y > y0 && y < y1;
  }
  if (type !== E_CUT) return false;
  if (kind === K_LEVEL) {
    const ox = x - ev[o + V_X0], oz = z - ev[o + V_Z0], d = Math.sqrt(ox * ox + oz * oz), y = ev[o + V_Y];
    if (d > ev[o + V_HALF] + r || y1 <= y) return false;         // crossing the plane, or wholly above it (on ground cut away)
    const sweep = ev[o + V_A1];
    if (Math.abs(sweep) >= 6.2831 || d < 1e-3) return true;
    let a = Math.atan2(oz, ox) - ev[o + V_A0];
    if (sweep < 0) a = -a;
    a = ((a % 6.283185) + 6.283185) % 6.283185;                  // how far round from the start, in the sweep's sense
    const pad = Math.min(Math.PI, r / d);
    return a <= Math.abs(sweep) + pad || a >= 6.283185 - pad;
  }
  if (y0 >= ev[o + V_Y]) return false;
  if (kind === K_SHAFT) { const ox = x - ev[o + V_X0], oz = z - ev[o + V_Z0], R = ev[o + V_HALF] + r; return ox * ox + oz * oz <= R * R; }
  return segDist(ev, o, x, z, endsOf(ev[o + V_FLAGS])) <= ev[o + V_HALF] + r;     // LINE, VOID
}
// The plane event k cuts a thing at (x, y, z) by: out[0..3] = nx, ny, nz, d (n·p + d = 0, n unit, window m). seed: a
// number of the thing's own 0..1 (it turns the plane of a thing inside a wide kerf). Returns out. No allocation.
// (A level plane under a thing standing wholly above it leaves the whole thing on the upper side: DESIGN.md 9.1.)
export function eventPlane(ev, k, x, y, z, seed, out) {
  const o = k * EV, kind = ev[o + V_KIND];
  let nx = ev[o + V_NX], ny = ev[o + V_NY], nz = ev[o + V_NZ], px = ev[o + V_PX], py = ev[o + V_PY], pz = ev[o + V_PZ];
  if (nx === 0 && ny === 0 && nz === 0) {
    if (ev[o + V_TYPE] === E_CUT && kind === K_LEVEL) { ny = 1; px = x; py = ev[o + V_Y]; pz = z; }
    else if (kind === K_SHAFT) { nx = 1; px = ev[o + V_X0]; py = y; pz = ev[o + V_Z0]; }
    else {
      let dx = ev[o + V_X1] - ev[o + V_X0], dz = ev[o + V_Z1] - ev[o + V_Z0];
      const L = Math.sqrt(dx * dx + dz * dz) || 1; dx /= L; dz /= L;
      nx = -dz; nz = dx; px = ev[o + V_X0]; py = y; pz = ev[o + V_Z0];
      const half = ev[o + V_HALF];
      if (half >= 1.2 && segDist(ev, o, x, z, endsOf(ev[o + V_FLAGS])) <= half) {
        const a = (seed - 0.5) * 2.0943951, c = Math.cos(a), s = Math.sin(a), tx = nx * c - nz * s;
        nz = nx * s + nz * c; nx = tx; px = x; pz = z;          // inside a wide kerf: through its middle, turned
      }
    }
  }
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  nx /= l; ny /= l; nz /= l;
  out[0] = nx; out[1] = ny; out[2] = nz; out[3] = -(nx * px + ny * py + nz * pz);
  return out;
}
// ---- end of the shared head

// ---- A blade's cut, not a box (2026-12-06). A LINE (and a rift) is widest and deepest along its middle and runs out
// to a point at each end that is neither joined to another record nor open (a whole line, a ray): the blade went in,
// bit deepest and came out. taperAt is how much of its half-width and of its depth a line has at u m from A (0..1):
// nothing at the point, all of it from T m in, where T is a quarter of the length, at least eight half-widths (so the
// point is always sharp), at most half the length (a short cut is one lens). In section the cut is a V: its two faces
// run from the rims down to one bottom line under the middle. The same sums are in gpu/wgsl/cuts.js (the carve and the
// faces), so what is drawn, what is carved and what a body falls into agree.
export function taperAt(u, L, half, flags) {
  const T = Math.min(0.5 * L, Math.max(0.25 * L, 8 * half)), f = flags | 0;
  let s = 1;
  if (!(f & (F_JOIN_A | F_INFINITE))) s = Math.min(s, u / T);
  if (!(f & (F_JOIN_B | F_INFINITE | F_RAY))) s = Math.min(s, (L - u) / T);
  s = s < 0 ? 0 : s > 1 ? 1 : s;
  return s * (2 - s);
}
// A line is carved into the ground's own fields only where it is at least this wide (half-width, m), and there only
// 4.25 m inside each rim (the fields' cells are 3 m: nearer the rim their steps would show past the drawn faces)
export const CARVE_HALF = 6.5, CORE_IN = 4.25;

// ---- The Sword (the Dao of the Sword): its brain and its hands (sword-core). It keeps the exact cut records, publishes
// each frame's cut events, reads the gesture and makes the ten abilities' strokes, and cuts what lives on the CPU
// (mist, bolts, the black hole, portals). The ground, the show and the things draw and carve what it publishes.
// tick(dt, player, cam) runs every frame whether or not the Sword is chosen; cast(...) only while it is (DESIGN.md 4).
import { smoothstep } from '../core/math.js';

const TAP_MS = 240;                        // as powers.js: released sooner, a tap
const REACH1 = 150;                        // realm I: both ends within this of the player, along the ground (m)
// (but the Iaido Dash's aim: the owner on build 933, "the laido dash stops at 145m make it up to 500 meters". Its aim
// was held within REACH1, whatever its slider said; an aim at the sky, past the land the aim meets, lies along the
// view's bearing as far as the slider reaches)
// (1 s in both realms: it was 3 and 20. The place has to answer a cut while the player still looks at it: a second
// after the strike the sand and snow at a cut's lips give way and what runs into it shows in its bottom)
const HOLD = [1, 1];                       // from the strike to the release, realm I and II (s)
const INTENT = 0.3, SPLIT_HOLD = 0.4;      // the realm-II intent before a strike; Heaven Splitter's stopped time (s)
const VOID_LIFE = 6, STOP_LIFE = 8, REWIND_LIFE = 3, STAMP_LIFE = 2, DIVE_T = 0.3;
const RING_SPEED = 42;                     // as powers.js
const STEEL = 0, GOLD = 1;
const QUEUE = 256;                         // events waiting for the next frames
const B_N = 96, B_M = 32, B_POOL = 65536;  // the floor buckets: 96 x 96 of 32 m, one pool of record numbers
const FOLD_AT = MAX_RECORDS - 16;          // from here the oldest records are folded (removed on the next frame)
const RESCUE = 12;                         // how far a body that got into solid ground beside a kerf is put back (m)
const SAME = F_RELEASED | F_CARVED | F_REALM2 | F_SEAM;     // (flags two records must share to be merged)
const TAU = 6.283185307179586;
// The Side Slash tapped: a fan this wide (200 degrees) in front of the eye (round 3)
const SIDE_FAN = 3.49;
const hyp = (a, b) => Math.sqrt(a * a + b * b);
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

// sword.js's own copy of Powers.timeAt (with the half-plane rule), writing into `out`: no garbage (DESIGN.md 3.9)
const areaOf = (d, r) => 1 - smoothstep(0.5, 1, d / Math.max(r, 0.01));
const side = (b, o, x, z) => (b[o + 4] !== 0 || b[o + 5] !== 0) && (x - b[o]) * b[o + 4] + (z - b[o + 1]) * b[o + 5] < 0 ? 0 : 1;
export function timeInto(b, x, z, out) {
  let scale = 1, rewind = 0;
  if (b) for (let k = 0; k < 8; k++) {
    const o = k * 12, s = b[o + 6];
    if (b[o + 3] !== 16 || s <= 0) continue;
    const f = areaOf(hyp(x - b[o], z - b[o + 1]), b[o + 2]) * side(b, o, x, z);
    if (f <= 0) continue;
    const mode = Math.round(b[o + 7]);
    if (mode === 1) scale = Math.max(scale, 1 + s * f);
    else if (mode === 2) rewind = Math.max(rewind, s * f);
    else scale *= 1 - s * f;
  }
  out.scale = scale; out.rewind = Math.min(1, rewind);
  return out;
}

// What each ability is called by the hints (DESIGN.md 7), the first three uses of each
export const SWORD_HINTS = [
  ['hold and turn to draw the cut, let go to strike · tap cuts straight ahead · realm I cuts stay below the clouds',
   'hold on what to cut and turn: a level sweep round you at its height, out past it · tap: a full circle at the waist (the slider sets how far)',
   'hold: the sword follows your aim · tap: a bore straight down',
   'hold and turn to aim the dash, let go to cross · tap dashes straight ahead',
   'hold: blades circle you and cut what comes · tap: one parry all round'],
  ['hold and turn to draw the cleft, let go to split the land · tap splits straight ahead (the slider sets how far)',
   'hold on the height to level and turn: everything above it round you is cut away, out past it · tap: a full circle at the aim\'s height',
   'hold: twelve swords follow your aim and cut a wide swath · tap: they pierce the ground at the aim',
   'hold and turn to draw the tear, let go to cut space · its two ends become one place',
   'stroke: stop time beyond the line · stroke again: cut the frozen world · tap: let it fall']];

export class Sword {
  constructor(powers) {
    this.powers = powers; this.clock = 0; this.realm = 1; this.ability = 0; this.active = false; this.warm = 0;
    this.records = new Float32Array(MAX_RECORDS * REC); this.count = 0; this.gen = 0;
    this.mitre = new Float32Array(MAX_RECORDS * 2);
    this.events = new Float32Array(MAX_EVENTS * EV); this.nEvents = 0;
    this.stamps = new Float32Array(MAX_STAMPS * 4); this.nStamps = 0; this.cloudBase = Infinity;
    this.fx = new Float32Array(MAX_FX * FX); this.nFx = 0;
    this.pose = new Float32Array([0, 0, 0, 1]); this.post = new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]);
    this.cam = new Float32Array([1, 0, 0, 0]); this.ward = new Float32Array(4); this.push = new Float32Array(2);
    this._t = { scale: 1, rewind: 0 };
    this._sliderV = 0; this._slR = 0; this._slA = -1; this._slX = -1; this._pendThing = new Float32Array(4 * EV); this._nPendThing = 0; this._lo = 0; this._hi = 0; this._tm = new Float64Array(2); this._aq = new Float64Array(3); this._meterQ = -1; this._meterS = ''; this._areaNow = 0.5; this._cutDepth = CUT_DEPTH.def;
    // ---- what main.js reads besides the interface: the stroke's meter, sounds this frame, the dash, the rift
    this.meter = '';                                   // the meter above the pad while drawing ('38 m', 'beyond the line')
    this.sounds = Array.from({ length: 8 }, () => ({ what: '', power: 0 })); this.nSounds = 0;
    this.flash = 0;                                    // a flash of light this frame (main.js raises powers.flash by it)
    this.dash = { on: false, t: 0, T: 0.15, x0: 0, z0: 0, x1: 0, z1: 0 };
    this.used = -1;                                    // an ability (realm*5 + ability) that struck this frame (hints)
    this.held = false;                                 // a stroke is held
    // ---- internal state
    this._nextId = 1; this._frame = 0; this._castFrame = -10;
    this._ev = new Float32Array(EV);                   // one event being made
    this._q = new Float32Array(QUEUE * EV); this._qn = 0;
    this._fl = new Float32Array(MAX_FX * FX); this._flT = new Float32Array(MAX_FX); this._flA = new Float32Array(MAX_FX);
    this._flStill = new Uint8Array(MAX_FX); this._nfl = 0;
    this._stA = new Float32Array(MAX_STAMPS);          // the stamps' ages (s)
    this._born = new Float32Array(MAX_RECORDS);        // (when each record's fold was marked: frame number; 0 none)
    this._ox = new Float32Array(MAX_RECORDS * 2);      // where each record's stroke came from (the feet)
    // the stroke being held
    this._s = { ab: 0, realm: 1, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, bear0: 0, sweep: 0, lastBear: 0, moved: false, started: false };
    // a strike waiting out its intent (realm II), or the Iaido's still moment
    this._due = { on: false, t: 0, ab: 0, realm: 1, tap: false, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, px: 0, pz: 0, py: 0,
      bear0: 0, sweep: 0, value: 0, whole: false, vx: 0, vz: 0, rx: 0, rz: 0 };
    // the flying sword and the swarm: where it is, where the last record ended, how long it has flown
    this._fly = { on: false, swarm: false, t: 0, x: 0, y: 0, z: 0, lx: 0, lz: 0, last: -1, depth: 6, sinceStamp: 0, startAt: 0, sig: false };
    this._wardS = { on: false, t: 0, r: 6 };
    this._dive = { on: false, t: 0, ax: 0, az: 0, g: 0 };   // the Sky Piercer's twelve swords diving (written every frame: review show-2)
    this._rift = { on: false, t: 0, id: 0, ax: 0, az: 0, bx: 0, bz: 0, y: 0 };
    this._stop = { on: false, t: 0, mx: 0, mz: 0, nx: 0, nz: 0, R: 0, ax: 0, az: 0, bx: 0, bz: 0, y: 0, ox: 0, oz: 0, pending: 0, p: null };
    this._sheath = 0;                                  // seconds until the Iaido's sheath clicks (0: none)
    this._swing = { kind: 0, t: 0, T: 1, hold: false };
    this._v = new Float64Array(8);                    // drawn, intent left, grey, punch, punch scale, fov ease, intent length (numbers in a typed array: storing them makes nothing)
    this._v[3] = 0; this._v[4] = 1; this._v[1] = 0; this._v[2] = 0; this._shift = 0; this._v[5] = 1; this._v[0] = 0;
    this._ward2 = false;                               // a parry this frame
    // the floor buckets (3.7)
    this._bOff = new Int32Array(B_N * B_N + 1); this._bPool = new Int16Array(B_POOL); this._bGen = -1; this._bAll = new Uint8Array(B_N * B_N);
    this._bSize = 3072; this._bDirty = true;
    this._tmp = { scale: 1, rewind: 0 };
    this._clip = new Float32Array(4);
    this._aim = { x: 0.5, y: 0.5, z: 0.5, hit: false, dist: 0.5, what: 0 };      // (numbers with fractions from the start: their fields hold doubles)
    this._said = new Set();
    this._ax = 0.5; this._az = 0.5; this._px = 0.5; this._pz = 0.5; this._far = false; this._inTick = false; this._what = 0; this._dt = 0.03;     // (the aim and the feet at the last cast, for the mark)
  }

  // ---- the map and its size (the window)
  _map() { return this.powers && this.powers.map; }
  _size() { const m = this._map(); return m && m.size ? m.size : this._bSize; }
  _ground(x, z) { const m = this._map(); return m ? m.solidAt(x, z) : 0; }

  // ======== records ========
  // A new record; returns its index (or -1). Fields not given are 0, R_A0 1e4.
  _add(kind, x0, z0, x1, z1, half, depth, y, flags, hold, a0, a1, gold, ox, oz) {
    if (this.count >= FOLD_AT) this._full();
    if (this.count >= MAX_RECORDS) return -1;
    const i = this.count++, r = this.records, o = i * REC;
    r[o + R_X0] = x0; r[o + R_Z0] = z0; r[o + R_X1] = x1; r[o + R_Z1] = z1; r[o + R_HALF] = half; r[o + R_DEPTH] = depth;
    r[o + R_Y] = y; r[o + R_KIND] = kind; r[o + R_FLAGS] = flags; r[o + R_BORN] = this.clock; r[o + R_HOLD] = hold;
    r[o + R_A0] = a0; r[o + R_A1] = a1; r[o + R_GOLD] = gold; r[o + R_HEAL] = 0; r[o + R_ID] = this._nextId++;
    this.mitre[i * 2] = 0; this.mitre[i * 2 + 1] = 0; this._born[i] = 0;
    this._ox[i * 2] = ox; this._ox[i * 2 + 1] = oz;
    this.gen++;
    return i;
  }
  // Removes record i: the last moves into its place
  _remove(i) {
    const n = --this.count, r = this.records;
    if (i !== n) {
      r.copyWithin(i * REC, n * REC, n * REC + REC);
      this.mitre[i * 2] = this.mitre[n * 2]; this.mitre[i * 2 + 1] = this.mitre[n * 2 + 1];
      this._born[i] = this._born[n]; this._ox[i * 2] = this._ox[n * 2]; this._ox[i * 2 + 1] = this._ox[n * 2 + 1];
      if (this._fly.last === n) this._fly.last = i;
    }
    // (events already out this frame, and queued ones, keep pointing at their records)
    for (let k = 0; k < this.nEvents; k++) { const o = k * EV + V_REC; if (this.events[o] === i) this.events[o] = -1; else if (this.events[o] === n) this.events[o] = i; }
    for (let k = 0; k < this._qn; k++) { const o = k * EV + V_REC; if (this._q[o] === i) this._q[o] = -1; else if (this._q[o] === n) this._q[o] = i; }
    if (this._fly.last === i && i === n) this._fly.last = -1;
    this.gen++;
  }
  _flags(i) { return this.records[i * REC + R_FLAGS] | 0; }
  _setFlags(i, f) { this.records[i * REC + R_FLAGS] = f; this.gen++; }
  _find(id) { for (let i = 0; i < this.count; i++) if (this.records[i * REC + R_ID] === id) return i; return -1; }

  // The list is nearly full (3.10): joined path records nearly in line are merged first; then the oldest records
  // that are not a live rift are folded (F_FOLDED: drawn no more, living in the fields only) and go on the next frame.
  _full() {
    const r = this.records;
    for (let i = 0; i < this.count && this.count >= FOLD_AT; i++) {
      const o = i * REC, f = r[o + R_FLAGS] | 0;
      if (r[o + R_KIND] !== K_LINE || !(f & F_JOIN_B) || (f & (F_FOLDED | F_PENDING))) continue;
      for (let j = 0; j < this.count; j++) {
        const q = j * REC, g = r[q + R_FLAGS] | 0;
        if (j === i || r[q + R_KIND] !== K_LINE || !(g & F_JOIN_A) || (g & (F_FOLDED | F_PENDING))) continue;
        if (Math.abs(r[q + R_X0] - r[o + R_X1]) > 1e-3 || Math.abs(r[q + R_Z0] - r[o + R_Z1]) > 1e-3) continue;
        if (r[q + R_HALF] !== r[o + R_HALF] || r[q + R_DEPTH] !== r[o + R_DEPTH]) break;
        // (only records that live alike: the same release, carve, realm and seam, born within 0.5 s unless both are
        // released already; else j's span would take i's release, fade or hold: review core-10)
        if ((f & SAME) !== (g & SAME) || (!(f & F_RELEASED) && Math.abs(r[q + R_BORN] - r[o + R_BORN]) > 0.5) || r[q + R_HOLD] !== r[o + R_HOLD]) break;
        const a1 = Math.atan2(r[o + R_Z1] - r[o + R_Z0], r[o + R_X1] - r[o + R_X0]), a2 = Math.atan2(r[q + R_Z1] - r[q + R_Z0], r[q + R_X1] - r[q + R_X0]);
        if (Math.abs(wrap(a2 - a1)) > 2 * Math.PI / 180) break;
        r[o + R_X1] = r[q + R_X1]; r[o + R_Z1] = r[q + R_Z1]; r[o + R_Y] = Math.max(r[o + R_Y], r[q + R_Y]);
        r[o + R_FLAGS] = (f & ~F_JOIN_B) | (g & F_JOIN_B); this.mitre[i * 2 + 1] = this.mitre[j * 2 + 1];
        if (j === this._fly.last) this._fly.last = i;     // (the flying sword's last segment is now i: review core-13)
        const last = this.count - 1; this._remove(j); if (i === last) i = j;
        i--; break;                                    // (look at the merged record again: it may merge on)
      }
    }
    if (this.count < FOLD_AT) return;
    // fold the oldest: 16 at a time (they leave on the next frame, so the ground sees F_FOLDED once)
    for (let n = 0; n < 16; n++) {
      let best = -1, bt = Infinity;
      for (let i = 0; i < this.count; i++) {
        const o = i * REC, f = r[o + R_FLAGS] | 0;
        if ((f & (F_FOLDED | F_PENDING)) || (r[o + R_KIND] === K_VOID && this._rift.on && r[o + R_ID] === this._rift.id)) continue;
        if (r[o + R_ID] < bt) { bt = r[o + R_ID]; best = i; }
      }
      if (best < 0) break;
      r[best * REC + R_FLAGS] = (r[best * REC + R_FLAGS] | 0) | F_FOLDED; this._born[best] = this._frame + 1;
    }
    this.gen++;
    // past the spare places with nothing folded yet this frame to wait for: the oldest folded go at once
    if (this.count >= MAX_RECORDS) for (let i = 0; i < this.count && this.count >= MAX_RECORDS; i++) if (this._flags(i) & F_FOLDED) { this._remove(i); i--; }
  }

  // Joins record j to record i (j's A at i's B): flags and the mitres at the joint (the tangent of half the turn)
  _join(i, j) {
    const r = this.records, o = i * REC, q = j * REC;
    const a1 = Math.atan2(r[o + R_Z1] - r[o + R_Z0], r[o + R_X1] - r[o + R_X0]), a2 = Math.atan2(r[q + R_Z1] - r[q + R_Z0], r[q + R_X1] - r[q + R_X0]);
    // (signed, turning left as seen from above positive: with x east and z south, a left turn is a smaller atan2)
    const turn = -wrap(a2 - a1), m = Math.tan(turn / 2);
    r[o + R_FLAGS] = (r[o + R_FLAGS] | 0) | F_JOIN_B; r[q + R_FLAGS] = (r[q + R_FLAGS] | 0) | F_JOIN_A;
    this.mitre[i * 2 + 1] = m; this.mitre[j * 2] = m; this.gen++;
  }

  // ======== events ========
  // The event being made (this._ev) goes out: into this frame's list, or the queue. The CPU cuts happen as it goes out.
  _send() {
    if (this.nEvents < MAX_EVENTS) { this.events.set(this._ev, this.nEvents * EV); this._cpuCut(this.events, this.nEvents); this.nEvents++; }
    else if (this._qn < QUEUE) { this._q.set(this._ev, this._qn * EV); this._qn++; }
  }
  // An event for record i
  _recEvent(type, i) {
    const r = this.records, o = i * REC, e = this._ev;
    e.fill(0);
    e[V_TYPE] = type; e[V_REC] = i; e[V_KIND] = r[o + R_KIND]; e[V_REALM] = (r[o + R_FLAGS] | 0) & F_REALM2 ? 2 : 1;
    e[V_X0] = r[o + R_X0]; e[V_Z0] = r[o + R_Z0]; e[V_X1] = r[o + R_X1]; e[V_Z1] = r[o + R_Z1];
    e[V_HALF] = r[o + R_HALF]; e[V_DEPTH] = r[o + R_DEPTH]; e[V_Y] = r[o + R_Y]; e[V_A0] = r[o + R_A0]; e[V_A1] = r[o + R_A1];
    e[V_OX] = this._ox[i * 2]; e[V_OZ] = this._ox[i * 2 + 1]; e[V_FLAGS] = r[o + R_FLAGS];
    return e;
  }

  // ======== the CPU cuts (5.11): mist, bolts, the black hole, portals ========
  _cpuCut(ev, k) {
    const P = this.powers; if (!P) return;
    const o = k * EV, type = ev[o + V_TYPE];
    if (type !== E_CUT && type !== E_THING) return;
    // mist: a puff whose disc the cut crosses becomes two, each 0.7 x as wide, drifting apart at 2 m/s
    // (the new half keeps the height and the steam of the one cut: round 2's review. Steam now rises off heated water
    // as a plume, and the new half was born on the ground as plain mist, half the plume dropping 6 m or more at once
    // and then burnt off by the heat; the ward's split below likewise)
    const fogs = P._fogs;
    if (fogs) for (let n = fogs.length - 1; n >= 0; n--) {
      const p = fogs[n];
      if (p._cutAt === this._frame || !eventHits(ev, k, p.x, -1e4, 1e4, p.z, p.r)) continue;
      this._normalAt(ev, k, p.x, p.z);
      const nx = this._n0, nz = this._n1;
      p.r *= 0.7; p._cutAt = this._frame; p.vx += nx * 2; p.vz += nz * 2;
      if (P._puff) { P._puff(p.x - nx * p.r * 0.5, p.z - nz * p.r * 0.5, p.r, p.d, p.life, p.vx - nx * 4, p.vz - nz * 4); const q = fogs[fogs.length - 1]; if (q) { q._cutAt = this._frame; q.rise = p.rise; q.steam = p.steam; } }
      p.x += nx * p.r * 0.5; p.z += nz * p.r * 0.5;
    }
    // bolts within 3 m are snuffed
    if (P._bolts) for (const bt of P._bolts) if (eventHits(ev, k, bt.x, -1e4, 1e4, bt.z, 3)) bt.age = 1;
    // the black hole: a cut within its radius ends it early, with its flash
    const h = P.hole;
    if (h && h.on && eventHits(ev, k, h.x, -1e4, 1e4, h.z, 12)) h.age = Math.max(h.age, 7.5 - 0.5);
    // portals (not the rift's own): a cut across one ends the pair; the half rims slide apart and fold shut
    const E = P._ends;
    if (E && E.length && !(this._rift.on && ev[o + V_KIND] === K_VOID)) {
      let hit = false;
      for (const e of E) if (eventHits(ev, k, e.x, -1e4, 1e4, e.z, Math.max(0, P._pr * 0.9))) hit = true;
      if (hit) {
        for (const e of E) {
          this._normalAt(ev, k, e.x, e.z);
          const y = this._ground(e.x, e.z) + 0.5, tx = -this._n1, tz = this._n0;
          for (const sgn of [1, -1]) this._fxAdd(FX_HALFRIM, 0.5, 1, 0.5, e.x, y, e.z, e.x + this._n0 * sgn, y, e.z + this._n1 * sgn, P._pr, tx, tz, 0.5 + 0.5 * sgn);
        }
        E.length = 0; P._hold = null; if (this._rift.on) this._rift.portals = false;
      }
    }
  }
  // The cut's own horizontal normal at (x, z): into this._n0, this._n1 (for the mist and the portals)
  _normalAt(ev, k, x, z) {
    const o = k * EV;
    let nx = ev[o + V_NX], nz = ev[o + V_NZ];
    if (ev[o + V_TYPE] === E_CUT && ev[o + V_KIND] !== K_LINE && ev[o + V_KIND] !== K_VOID) { nx = x - ev[o + V_X0]; nz = z - ev[o + V_Z0]; }
    else if (!(nx || nz) || ev[o + V_TYPE] === E_THING) { const dx = ev[o + V_X1] - ev[o + V_X0], dz = ev[o + V_Z1] - ev[o + V_Z0]; nx = -dz; nz = dx; }
    let l = hyp(nx, nz); if (l < 1e-6) { nx = 1; nz = 0; l = 1; }
    nx /= l; nz /= l;
    // pointing to the side (x, z) is on
    const s = (x - ev[o + V_X0]) * nx + (z - ev[o + V_Z0]) * nz < 0 ? -1 : 1;
    this._n0 = nx * s; this._n1 = nz * s;
  }

  // ======== sword light (8.2) ========
  // A sword-light instance that lives T seconds (still: it hangs unaging while time is stopped)
  _fxAdd(kind, T, realm, width, x0, y0, z0, x1, y1, z1, p2x = 0, p2y = 0, p2z = 0, seed = Math.random(), still = false) {
    let n = this._nfl;
    if (n >= MAX_FX) { let best = 0; for (let i = 1; i < n; i++) if (this._flA[i] / this._flT[i] > this._flA[best] / this._flT[best]) best = i; n = best; } else this._nfl++;
    const f = this._fl, o = n * FX;
    f[o] = kind; f[o + 1] = 0; f[o + 2] = realm; f[o + 3] = width;
    f[o + 4] = x0; f[o + 5] = y0; f[o + 6] = z0; f[o + 7] = 0; f[o + 8] = x1; f[o + 9] = y1; f[o + 10] = z1; f[o + 11] = 0;
    f[o + 12] = p2x; f[o + 13] = p2y; f[o + 14] = p2z; f[o + 15] = seed;
    this._flT[n] = Math.max(T, 1e-3); this._flA[n] = this._inTick ? -this._dt : 0;     // (made inside tick: its first frame shows it at age 0) this._flStill[n] = still ? 1 : 0;
    // (it shows from this frame on)
    if (!this._inTick && this.nFx < MAX_FX) { this.fx.set(f.subarray(o, o + FX), this.nFx * FX); this.nFx++; }     // (inside tick the copy below writes it: once, review show-5)
  }
  // An instance for this frame only (the flying swords, the ward's blades, the rift, the time sheet)
  _fxNow(kind, age, realm, width, x0, y0, z0, x1, y1, z1, p2x = 0, p2y = 0, p2z = 0, seed = 0) {
    if (this.nFx >= MAX_FX) return;
    const f = this.fx, o = this.nFx++ * FX;
    f[o] = kind; f[o + 1] = age; f[o + 2] = realm; f[o + 3] = width;
    f[o + 4] = x0; f[o + 5] = y0; f[o + 6] = z0; f[o + 7] = 0; f[o + 8] = x1; f[o + 9] = y1; f[o + 10] = z1; f[o + 11] = 0;
    f[o + 12] = p2x; f[o + 13] = p2y; f[o + 14] = p2z; f[o + 15] = seed;
  }
  _say(what, power = 1) { if (this.nSounds < this.sounds.length) { const s = this.sounds[this.nSounds++]; s.what = what; s.power = power; } }
  _stamp(x, z, R, burn) {
    let n = this.nStamps;
    if (n >= MAX_STAMPS) { let old = 0; for (let i = 1; i < n; i++) if (this._stA[i] > this._stA[old]) old = i; n = old; } else this.nStamps++;
    const s = this.stamps; s[n * 4] = x; s[n * 4 + 1] = z; s[n * 4 + 2] = R; s[n * 4 + 3] = burn; this._stA[n] = 0;
  }
  // a stamp every 120 m along a line to the sky, inside the window (8.6)
  _stampLine(ax, az, bx, bz, ends) {
    if (!this._clipLine(ax, az, bx, bz, ends)) return;
    const c = this._clip, L = hyp(c[2] - c[0], c[3] - c[1]), n = Math.min(MAX_STAMPS, Math.floor(L / 120) + 1);
    for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; this._stamp(c[0] + (c[2] - c[0]) * t, c[1] + (c[3] - c[1]) * t, 160, 1.5); }
  }

  // The part of a line inside the window, into this._clip (x0, z0, x1, z1); ends: 0 the segment, 1 the whole line,
  // 2 the ray from A. False when none of it is inside.
  _clipLine(ax, az, bx, bz, ends) {
    const S = this._size(), dx = bx - ax, dz = bz - az;
    this._lo = ends === 1 ? -1e9 : 0; this._hi = ends === 0 ? 1 : 1e9;
    if (!this._slab(ax, dx, 0, S) || !this._slab(az, dz, 0, S)) return false;
    const t0 = this._lo, t1 = this._hi, c = this._clip; c[0] = ax + dx * t0; c[1] = az + dz * t0; c[2] = ax + dx * t1; c[3] = az + dz * t1;
    return true;
  }
  // The lowest built ground on a line inside the window, sampled every 24 m (Heaven Splitter's floor, 5)
  _lowest(ax, az, bx, bz, ends) {
    if (!this._clipLine(ax, az, bx, bz, ends)) return this._ground(ax, az);
    const c = this._clip, L = hyp(c[2] - c[0], c[3] - c[1]), n = Math.max(1, Math.ceil(L / 24));
    let lo = Infinity;
    for (let i = 0; i <= n; i++) { const t = i / n; lo = Math.min(lo, this._ground(c[0] + (c[2] - c[0]) * t, c[1] + (c[3] - c[1]) * t)); }
    return lo;
  }
  // The highest built ground along a segment (for a line's top: rim + 40 m), every 6 m
  _highest(ax, az, bx, bz) {
    const L = hyp(bx - ax, bz - az), n = Math.max(1, Math.min(64, Math.ceil(L / 6)));
    let hi = -Infinity;
    for (let i = 0; i <= n; i++) { const t = i / n; hi = Math.max(hi, this._ground(ax + (bx - ax) * t, az + (bz - az) * t)); }
    return hi;
  }

  // ======== every frame ========
  tick(dt, player, cam) {
    this._frame++;
    if (this.warm > 0) this.warm--;
    this.clock += dt;
    this.nEvents = 0; this.nFx = 0; this.nSounds = 0; this.flash = 0; this.used = -1; this._inTick = true; this._dt = dt;
    this.ward[3] = 0;
    const chosen = this._castFrame >= this._frame - 1;
    // folded records leave on the frame after they were folded
    for (let i = this.count - 1; i >= 0; i--) if (this._born[i] && this._born[i] <= this._frame && (this._flags(i) & F_FOLDED)) this._remove(i);
    // queued events move in
    if (this._qn) {
      let n = 0;
      while (n < this._qn && this.nEvents < MAX_EVENTS) { const o = n * EV, q = this.nEvents * EV; for (let k = 0; k < EV; k++) this.events[q + k] = this._q[o + k]; this._cpuCut(this.events, this.nEvents); this.nEvents++; n++; }
      this._q.copyWithin(0, n * EV, this._qn * EV); this._qn -= n;
    }
    const r = this.records;
    // the releases: every LINE and SHAFT at born + hold (drawn-only ones too: the trough)
    for (let i = 0; i < this.count; i++) {
      const o = i * REC, f = r[o + R_FLAGS] | 0, k = r[o + R_KIND];
      if ((k !== K_LINE && k !== K_SHAFT) || (f & (F_RELEASED | F_PENDING | F_FOLDED))) continue;
      if (this.clock >= r[o + R_BORN] + r[o + R_HOLD]) { r[o + R_FLAGS] = f | F_RELEASED; this.gen++; this._recEvent(E_RELEASE, i); this._send(); }
    }
    // the heal, only while a rewind brush is live (3.9)
    this._heal(dt);
    // the Sky Piercer's swords dive (before the strikes: one struck this frame draws its own first frame)
    if (this._dive.on) { this._dive.t += dt; if (this._dive.t >= DIVE_T) this._dive.on = false; else this._diveDraw(); }
    // a strike waiting out its intent, the Iaido's sheath
    const d = this._due;
    if (d.on) { d.t -= dt; if (d.t <= 0) { d.on = false; this._strike(d, player, cam); } }
    if (this._sheath > 0) { this._sheath -= dt; if (this._sheath <= 0) { this._sheath = 0; this._say('sheath'); this._say('cut', 1); this._swingTo(SWING_SHEATHE, 0.5); } }
    if (this.dash.on) { this.dash.t += dt; if (this.dash.t >= this.dash.T) this.dash.on = false; }
    // the rift: its life, its portal ends, its seal
    this._riftTick(dt);
    // the time stop: its life; pending cuts land when it ends
    this._stopTick(dt);
    // the stamps age (2 s)
    for (let i = this.nStamps - 1; i >= 0; i--) {
      this._stA[i] += dt;
      if (this._stA[i] >= STAMP_LIFE) { const n = --this.nStamps; if (i !== n) { this.stamps.copyWithin(i * 4, n * 4, n * 4 + 4); this._stA[i] = this._stA[n]; } }
    }
    // sword light: the instances age and are written out
    const stopped = this._stop.on;
    for (let i = this._nfl - 1; i >= 0; i--) {
      if (!(stopped && this._flStill[i])) this._flA[i] += dt;
      if (this._flA[i] >= this._flT[i]) { const n = --this._nfl; if (i !== n) { this._fl.copyWithin(i * FX, n * FX, n * FX + FX); this._flT[i] = this._flT[n]; this._flA[i] = this._flA[n]; this._flStill[i] = this._flStill[n]; } }
    }
    for (let i = 0; i < this._nfl && this.nFx < MAX_FX; i++) {
      const o = i * FX, q = this.nFx * FX, f = this.fx, l = this._fl;
      for (let k = 0; k < FX; k++) f[q + k] = l[o + k];
      f[q + 1] = this._flA[i] / this._flT[i]; this.nFx++;
    }
    this._inTick = false;
    if (this._rift.on) { const R = this._rift; this._fxNow(FX_RIFT, R.t / VOID_LIFE, 2, 5, R.ax, R.y, R.az, R.bx, R.y, R.bz, 0, 40, 0, 0.37); }
    if (this._stop.on) { const S = this._stop; this._fxNow(FX_TIME, S.t / STOP_LIFE, 2, 30, S.ax, S.y, S.az, S.bx, S.y, S.bz, 0, 30, 0, 0.61); }
    // the pose, the post and the camera
    this._showTick(dt, chosen, player);
    // nothing of the Sword lives once its stroke is let go and its swords, ward, rift and stop are done
    this.active = this.held || this._fly.on || this._wardS.on || this._rift.on || this._stop.on || d.on || this.dash.on || this._sheath > 0;
  }

  // The heal under rewind (3.9): only on frames where a rewind brush lives
  _heal(dt) {
    const b = this.powers && this.powers.b; if (!b || !this.count) return;
    let any = false;
    for (let k = 0; k < 8; k++) { const o = k * 12; if (b[o + 3] === 16 && b[o + 6] > 0 && Math.round(b[o + 7]) === 2) { any = true; break; } }
    if (!any) return;
    const r = this.records, t = this._tmp;
    for (let i = this.count - 1; i >= 0; i--) {
      const o = i * REC, k = r[o + R_KIND], f = r[o + R_FLAGS] | 0;
      if (f & F_PENDING) continue;
      let rw = 0;
      if (k === K_LINE || k === K_VOID) {
        const L = hyp(r[o + R_X1] - r[o + R_X0], r[o + R_Z1] - r[o + R_Z0]);
        rw = timeInto(b, (r[o + R_X0] + r[o + R_X1]) / 2, (r[o + R_Z0] + r[o + R_Z1]) / 2, t).rewind;
        if (L > 60) rw = Math.max(rw, Math.min(timeInto(b, r[o + R_X0], r[o + R_Z0], t).rewind, timeInto(b, r[o + R_X1], r[o + R_Z1], t).rewind));
      } else rw = timeInto(b, r[o + R_X0], r[o + R_Z0], t).rewind;
      if (rw <= 0) continue;
      const h = 1 - (1 - r[o + R_HEAL]) * Math.exp(-1.2 * rw * dt);
      r[o + R_HEAL] = h;                              // (no gen: nothing that gen wakes reads R_HEAL; floorAt reads it itself: review integration-02)
      if (h > 0.97 && !(k === K_VOID && this._rift.on && r[o + R_ID] === this._rift.id)) this._remove(i);
    }
  }

  // ======== the gesture (4) ========
  // cast(dt, input, player, aim, cam, mapSize) -> hint: only while the Sword is chosen or its stroke is held.
  cast(dt, input, player, aim, cam, mapSize) {
    this._castFrame = this._frame;
    if (mapSize) this._bSize = mapSize;
    const c = input.cast, s = this._s;
    if (!this.held) { this.realm = input.realm === 2 ? 2 : 1; this.ability = Math.max(0, Math.min(4, input.ability | 0)); }
    const realm = this.held ? s.realm : this.realm, ab = this.held ? s.ab : this.ability;
    // (the slider's value only when the realm, ability or place changed: swordSlider makes strings)
    const area = input.area === undefined ? 0.5 : input.area;
    if (realm !== this._slR || ab !== this._slA || area !== this._slX) { this._slR = realm; this._slA = ab; this._slX = area; this._sliderV = swordSlider(realm, ab, area).value; }
    const value = this._sliderV, sl = null;
    if (!this.held) this._cutDepth = input.cutDepth > 0 ? clamp(input.cutDepth, CUT_DEPTH.lo, CUT_DEPTH.hi) : CUT_DEPTH.def;
    let hint = '';
    if (!this.held) this.meter = '';
    // the aim, kept within reach in realm I
    let ax = aim.x, az = aim.z, ay = aim.y;
    const miss = aim.hit === false;
    if (realm === 1 && ab === 3) { this._dashAim(ax, ay, az, player, value, miss); const q = this._aq; ax = q[0]; ay = q[1]; az = q[2]; }
    else if (realm === 1) { const dx = ax - player.x, dz = az - player.z, d = hyp(dx, dz); if (d > REACH1) { ax = player.x + dx / d * REACH1; az = player.z + dz / d * REACH1; ay = this.floorAt(ax, az, this._ground(ax, az), true); } }
    // (an aim that meets nothing, the sky: on the ground under the point it gives, never in the air: review spec-2)
    if (miss) ay = this.floorAt(ax, az, this._ground(ax, az), true);
    this._far = miss && realm === 2;
    this._ax = ax; this._az = az; this._px = player.x; this._pz = player.z;     // (for the mark: the Sword's own aim, and the feet)
    if (c.pressed && !this.held) {
      this.held = true; s.ab = this.ability; s.realm = this.realm; s.ax = ax; s.ay = ay; s.az = az; s.bx = ax; s.by = ay; s.bz = az;
      s.bear0 = s.lastBear = Math.atan2(az - player.z, ax - player.x); s.sweep = 0; s.moved = false; s.started = false;
      this._say('draw', 0.5);
    }
    if (this.held && c.down) {
      if (!(this._far && s.realm === 2)) { s.bx = ax; s.by = ay; s.bz = az; }      // (beyond reach in realm II: B stays at the last ground met)
      const bear = Math.atan2(az - player.z, ax - player.x); s.sweep = Math.max(-TAU, Math.min(TAU, s.sweep + wrap(bear - s.lastBear))); s.lastBear = bear;
      const L = hyp(s.bx - s.ax, s.bz - s.az);
      if (c.moved || L > 2) s.moved = true;
      if (c.heldMs > TAP_MS) hint = this._holding(dt, input, player, aim, cam, value, sl, L) || ABILITY_NAMES[s.realm - 1][s.ab];
    }
    if (this.held && c.released) {
      this.held = false;
      const tap = c.heldMs <= TAP_MS;
      if (this._fly.on) this._flyEnd(); if (this._wardS.on) { this._wardS.on = false; this._say('ward', 0); this._swing.hold = false; }
      if (c.cancelled) hint = 'cancelled';
      else if (tap) hint = this._tap(player, cam, ax, ay, az, value, input) || ABILITY_NAMES[s.realm - 1][s.ab];
      else if (!this._heldKind(s.ab, s.realm)) {
        if (hyp(s.bx - s.ax, s.bz - s.az) < 1.5 && !(s.ab === 1 && Math.abs(s.sweep) > 0.05)) hint = 'cancelled';
        else hint = this._release(player, cam, value, input) || ABILITY_NAMES[s.realm - 1][s.ab];
      }
    }
    return hint;
  }
  _heldKind(ab, realm) { return ab === 4 && realm === 1 || ab === 2; }        // I-3, I-5, II-3 act while held
  busy() { return this.held || this._fly.on || this._wardS.on; }

  // While held: the preview, the meter, and the held abilities' own work
  // The meter's words, made only when what they say changes (no garbage while a stroke is held)
  _meter(kind, v) {
    const q = kind * 1e6 + Math.round(v * 10);
    if (q !== this._meterQ) {
      this._meterQ = q;
      this._meterS = kind === 0 ? v.toFixed(0) + ' m' : kind === 1 ? 'at ' + v.toFixed(1) + ' m' : kind === 2 ? 'depth ' + swordSlider(this._s.realm, this._s.ab, this._areaNow).short
        : kind === 3 ? 'radius ' + swordSlider(this._s.realm, this._s.ab, this._areaNow).short : kind === 5 ? 'too far' : 'beyond the line';
    }
    this.meter = this._meterS;
  }
  _holding(dt, input, player, aim, cam, value, sl, L) {
    this._areaNow = input.area === undefined ? 0.5 : input.area;
    const s = this._s;
    if (s.ab === 2) {                                  // I-3 Flying Sword, II-3 Ten-Thousand Swords
      if (!s.started) { s.started = true; this._flyStart(player, cam, s.realm === 2, value); }
      this._flyMove(dt, player, cam, s.bx, s.by, s.bz);
      this._meter(2, value);
      return '';
    }
    if (s.ab === 4 && s.realm === 1) {                 // I-5 Sword Ward
      if (!s.started) { s.started = true; this._wardS.on = true; this._wardS.t = 0; this._say('ward', 1); this.used = 4; }
      const W = this._wardS; W.t += dt; W.r = value;
      if (W.t > 20) { W.on = false; this._say('ward', 0); this._swing.hold = false; return ''; }
      this._ward(player, 1);
      this._swing.kind = SWING_GUARD; this._swing.hold = true; this._swing.t = W.t % 1; this._swing.T = 1;
      this._meter(3, value);
      return '';
    }
    // a stroke being drawn: the meter
    if (this._far && s.realm === 2) { this._meter(5, 0); return ''; }
    if (s.ab === 1) this._meter(1, s.ay - this._ground(player.x, player.z));
    else if (s.ab === 3 && s.realm === 1) this._meter(0, Math.min(L, value));
    else if (s.ab === 4 && s.realm === 2 && this._stop.on && this._beyond((s.ax + s.bx) / 2, (s.az + s.bz) / 2) < 0) { this._meter(4, 0); return 'beyond the line'; }
    else this._meter(0, L);
    return '';
  }

  // The mark on the ground while the Sword is shown (4): kind 5 or 6. The ring abilities (Crescent, Leveller, the held
  // Ward) cut round the player, so their ring is round the player, as far as the cut will reach, with the arrow along
  // the stroke's bearing (review spec-1); the lines show A and the way to B, and before a press the Sword's own aim,
  // unclamped in realm II (review spec-7).
  mark(m) {
    const s = this._s, realm = this.held ? s.realm : this.realm, ab = this.held ? s.ab : this.ability;
    m.kind = realm === 2 ? 6 : 5;
    if (ab === 1 || (ab === 4 && realm === 1)) {
      const px = this._px, pz = this._pz, R = ab === 1 && this.held ? this._reach(this._sliderV, s.ax, s.az, px, pz) : this._sliderV;
      m.x = px; m.z = pz; m.r = R < 1e4 ? R : 0; m.arrow = 0;
      if (this.held && ab === 1) {
        const dx = s.bx - px, dz = s.bz - pz, L = hyp(dx, dz);
        if (L > 1e-3 && R < 1e4) { m.dx = dx / L; m.dz = dz / L; m.arrow = R; }
        m.glow = 1;
      }
      return;
    }
    if (this.held) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, L = hyp(dx, dz);
      m.x = s.ax; m.z = s.az; m.dx = L > 1e-3 ? dx / L : 0; m.dz = L > 1e-3 ? dz / L : 0; m.arrow = L;
      m.glow = 1;
    } else { m.x = this._ax; m.z = this._az; m.arrow = 0; }
    m.r = 0;
  }
  // How far a drawn Crescent or Leveller reaches round the player: the slider's radius, or out past what was pressed on
  _reach(value, ax, az, px, pz) { return value === Infinity ? value : Math.max(value, hyp(ax - px, az - pz) + 2); }

  // ---- a tap: the ability's quick form, along the view
  _tap(player, cam, ax, ay, az, value, input) {
    if (this._due.on) return 'wait';
    const s = this._s, realm = s.realm, ab = s.ab;
    const yaw = cam && cam.yaw !== undefined ? cam.yaw : player.yaw || 0, vx = Math.sin(yaw), vz = -Math.cos(yaw);
    const gy = this._ground(player.x, player.z), py = player.y === undefined ? gy : player.y;
    const d = this._due;
    d.tap = true; d.ab = ab; d.realm = realm; d.px = player.x; d.pz = player.z; d.py = py; d.vx = vx; d.vz = vz; d.rx = -vz; d.rz = vx;
    d.value = value; d.whole = value === Infinity; d.ax = ax; d.ay = ay; d.az = az; d.bear0 = 0; d.sweep = TAU;
    if (realm === 1) {
      if (ab === 0) { d.ax = player.x + vx * 1; d.az = player.z + vz * 1; d.bx = d.ax + vx * 12; d.bz = d.az + vz * 12; }
      else if (ab === 1) { d.ay = py + 1.1; this._lastR = value; }
      else if (ab === 3) { d.ax = player.x; d.az = player.z; d.bx = player.x + vx * value; d.bz = player.z + vz * value; }
      else if (ab === 4) { this._lastR = value; }
      this._strike(d, player, cam);
      return '';
    }
    // realm II
    if (ab === 0 || ab === 3) {
      const len = ab === 0 ? (d.whole ? 600 : value) : value;
      const half = ab === 0 ? (d.whole ? 7.5 : Math.min(15, Math.max(1.5, len / 10)) / 2) : 2.5;
      d.ax = player.x + vx * (half + 4); d.az = player.z + vz * (half + 4); d.bx = d.ax + vx * len; d.bz = d.az + vz * len;
    }
    if (ab === 4) {
      if (this._stop.on) { this._stopEnd(); return 'time resumes'; }
      // the rewind tap: beyond a line through the aim, square to the view, for 3 s
      const R = value === Infinity ? 1e5 : value;
      const P = this.powers; if (P && P._pulse) P._pulse(REWIND_LIFE, ax, az, R, 16, vx, vz, 1, 2, ay, 1, undefined, undefined, 0, true);
      this._say('resume', 0.6); this._blow(SWING_STILL, 0.8);
      return 'drawn back toward how it was';
    }
    this._intentFor(d, player);
    return '';
  }

  // ---- a release of a drawn stroke (I-1, I-2, I-4, II-1, II-2, II-4, II-5)
  _release(player, cam, value, input) {
    if (this._due.on) return 'wait';
    const s = this._s, d = this._due;
    const yaw = cam && cam.yaw !== undefined ? cam.yaw : player.yaw || 0;
    d.tap = false; d.ab = s.ab; d.realm = s.realm; d.px = player.x; d.pz = player.z; d.py = player.y === undefined ? this._ground(player.x, player.z) : player.y;
    d.vx = Math.sin(yaw); d.vz = -Math.cos(yaw); d.rx = -d.vz; d.rz = d.vx;
    d.ax = s.ax; d.ay = s.ay; d.az = s.az; d.bx = s.bx; d.by = s.by; d.bz = s.bz; d.bear0 = s.bear0; d.sweep = s.sweep;
    d.value = value; d.whole = value === Infinity;
    if (s.ab === 1) { d.value = this._reach(value, s.ax, s.az, player.x, player.z); this._lastR = d.value; }     // (it reaches what was pressed on: review spec-1)
    if (s.realm === 1) {
      if (s.ab === 3) {                                // Iaido: B is the aim, capped at the slider's length
        const dx = s.bx - player.x, dz = s.bz - player.z, L = hyp(dx, dz) || 1, k = Math.min(1, value / L);
        d.ax = player.x; d.az = player.z; d.bx = player.x + dx * k; d.bz = player.z + dz * k;
      }
      this._strike(d, player, cam);
      return '';
    }
    if (s.ab === 4 && this._stop.on) { return this._sever(d, player); }     // a severing stroke: at once, no intent
    if (s.ab === 3 && hyp(d.bx - d.ax, d.bz - d.az) < 8) {              // a rift is at least 8 m
      const dx = d.bx - d.ax, dz = d.bz - d.az, L = hyp(dx, dz) || 1; d.bx = d.ax + dx / L * 8; d.bz = d.az + dz / L * 8;
    }
    this._intentFor(d, player);
    return '';
  }

  // The realm-II intent (8.5): 0.3 s (Heaven Splitter: 0.4 s of stopped time) before the strike
  _intentFor(d, player) {
    const P = this.powers;
    const swing = [SWING_CHOP, SWING_SWEEP, d.tap ? SWING_THRUST : SWING_GUIDE, SWING_TEAR, SWING_STILL][d.ab];
    if (d.ab === 0) {
      const L = d.whole ? 3000 : hyp(d.bx - d.ax, d.bz - d.az);
      if (P && P._pulse) P._pulse(SPLIT_HOLD, (d.ax + d.bx) / 2, (d.az + d.bz) / 2, Math.min(L / 2 + 60, 1500), 16, 0, 0, 0.98, 3, d.ay, 1);
      d.t = SPLIT_HOLD;
    } else {
      if (P && P._pulse) P._pulse(0.5, player.x, player.z, 120, 16, 0, 0, 0.6, 0, d.ay, 1);
      d.t = INTENT;
    }
    d.on = true; this._v[1] = d.t; this._v[6] = d.t;
    this._swingTo(swing, 2 * d.t);                     // (phase 0.5, the blow, at the strike)
  }

  // ======== the strikes ========
  _strike(d, player, cam) {
    const realm = d.realm, ab = d.ab, P = this.powers, gold = realm === 2 ? GOLD : STEEL, f2 = realm === 2 ? F_REALM2 : 0;
    const hold = HOLD[realm - 1];
    this.used = (realm - 1) * 5 + ab;
    if (realm === 1) { this._v[3] = 1; this._v[4] = 0.92; this.cam[2] = Math.max(this.cam[2], 0.25); this.flash = Math.max(this.flash, 0.2); }
    else {
      this._v[3] = 1; this._v[4] = 0.85; this.cam[2] = Math.max(this.cam[2], 0.6); this.flash = Math.max(this.flash, 0.8);
      if (!(ab === 4 && d.tap)) this._say('heavy', 1);
    }
    const ox = d.px, oz = d.pz;
    if (realm === 1 && ab === 0) {                     // ---- I-1 One Line
      const top = this._highest(d.ax, d.az, d.bx, d.bz) + 40;
      const i = this._line(d.ax, d.az, d.bx, d.bz, 0.15, d.value, top, 0, hold, 1e4, STEEL, ox, oz);
      this._fxAdd(FX_SLASH, 0.25, 1, 0.6, d.ax, this._ground(d.ax, d.az) + 1.2, d.az, d.bx, this._ground(d.bx, d.bz) + 1.2, d.bz, 0, 0, 0, Math.random(), i >= 0 && this._isPending(i));
      this._blow(SWING_CHOP, BLOW_T.chop, BLOW_FROM); this._say('cut', 0.6);
    } else if (ab === 1) {                             // ---- I-2 Crescent, II-2 Mountain Leveller
      const R = d.value === Infinity ? 1e5 : d.value, y = d.ay;
      let a0 = d.bear0, sw = d.sweep;
      // (tapped: realm I's Side Slash sweeps a fan of SIDE_FAN in front of the eye, level at chest height, through
      // everything in it out to its reach; the Leveller, a full circle as before)
      if (d.tap) { if (realm === 1) { sw = SIDE_FAN; a0 = Math.atan2(d.vz, d.vx) - sw / 2; } else { a0 = 0; sw = TAU; } }
      else if (Math.abs(sw) < 0.05) { a0 = d.bear0 - 0.0873; sw = 0.1745; }      // (a drag straight in or out: a narrow 10-degree sector through A, not a full circle: review spec-6)
      this._level(d.px, d.pz, R, y, a0, sw, f2, gold, ox, oz);
      const fr = Math.min(R, 1500);
      this._fxAdd(FX_ARC, realm === 2 ? 0.35 / 0.4 : 0.2 / 0.4, realm, realm === 2 ? 3 : 1.2, d.px, y, d.pz, fr, a0, sw, realm === 2 ? 3 : 1.2, 0, 0);
      if (realm === 2) {
        // sparks along the rim: short chords of it, an eighth of a turn or less each (review show-3)
        const ns = Math.max(1, Math.min(8, Math.ceil(Math.abs(sw) / (Math.PI / 4))));
        for (let k = 0; k < ns; k++) { const b0 = a0 + sw * k / ns, b1 = a0 + sw * (k + 1) / ns; this._fxAdd(FX_SPARKS, 0.6, 2, 2, d.px + Math.cos(b0) * fr, y, d.pz + Math.sin(b0) * fr, d.px + Math.cos(b1) * fr, y, d.pz + Math.sin(b1) * fr); }
        this._fxAdd(FX_RING, fr / RING_SPEED + 0.25, 2, 2, d.px, y, d.pz, fr, 0, 0);
        if (P && P._pulse) P._pulse(fr * 1.0 / RING_SPEED + 0.25, d.px, d.pz, fr, 15, 0, 0, 0.5, 0, y, 0, undefined, undefined, RING_SPEED);
        this._say('heavy', 1); this._say('whoosh', 1);
        // (the phantom over at most a quarter of the sweep: a full circle's chord has no length: review show-3)
        const pr = Math.min(fr, 40), ps = Math.sign(sw) * Math.min(Math.abs(sw), Math.PI / 2);
        this._phantom(d.px + Math.cos(a0) * pr, y, d.pz + Math.sin(a0) * pr, d.px + Math.cos(a0 + ps) * pr, y, d.pz + Math.sin(a0 + ps) * pr);
        // a Leveller at cloud height burns its disc (8.6)
        // (within 40 m under the base: it was 280 m while the base stood 370 m and more over the land; with the base
        // 70 m up that would be every Leveller swung on the ground)
        if (y >= this.cloudBase - 40) this._stampDisc(d.px, d.pz, R, a0, sw, player);
      } else this._say('cut', 0.8);
      this._blow(SWING_SWEEP, BLOW_T.sweep, realm === 1 ? BLOW_FROM : 0.5);
    } else if (ab === 2) {                             // ---- the taps: Piercing Bore, Sky Piercer
      const rad = realm === 2 ? 15 : 1.2, depth = realm === 2 ? 150 : d.value, g = this._ground(d.ax, d.az);
      const i = this._add(K_SHAFT, d.ax, d.az, 0, 0, rad, depth, realm === 2 ? 1e4 : g + 3, f2 | (rad >= 6.5 ? F_CARVED : 0), hold, 1e4, 0, gold, ox, oz);
      if (i >= 0) {
        if (this._pendingAt(d.ax, d.az, rad)) { this._setFlags(i, this._flags(i) | F_PENDING); this._stop.pending++; }
        else { const e = this._recEvent(E_CUT, i); e[V_NX] = d.rx; e[V_NY] = 0; e[V_NZ] = d.rz; e[V_PX] = d.ax; e[V_PY] = g; e[V_PZ] = d.az; this._send(); }
      }
      this._fxAdd(FX_SLASH, 0.3, realm, realm === 2 ? 3 : 0.5, d.ax, g + (realm === 2 ? 300 : 12), d.az, d.ax, g, d.az);
      if (realm === 2) {
        this._fxAdd(FX_RING, 0.8, 2, 2, d.ax, g, d.az, 40, 0, 0);
        const V = this._dive; V.on = true; V.t = 0; V.ax = d.ax; V.az = d.az; V.g = g; this._diveDraw();
        this._phantom(d.ax - d.rx * 30, g, d.az - d.rz * 30, d.ax + d.rx * 30, g, d.az + d.rz * 30);     // (across the bore, square to the view: a vertical one has no area, review show-3)
      } else this._say('thrust', 1);
      this._blow(SWING_THRUST, BLOW_T.thrust, realm === 1 ? BLOW_FROM : 0.5);
    } else if (realm === 1 && ab === 3) {              // ---- I-4 Iaido Dash
      const gx = (d.ax + d.bx) / 2, gz = (d.az + d.bz) / 2, py = this._ground(gx, gz) + 1.1;
      let tx = d.bx - d.ax, tz = d.bz - d.az; const L = hyp(tx, tz) || 1; tx /= L; tz /= L;
      // the slash plane: through the path, tilted 25 degrees about it, rising to the player's right
      const c = Math.cos(25 * Math.PI / 180), sn = Math.sin(25 * Math.PI / 180), rx = -tz, rz = tx;
      // u = right * cos + up * sin; n = u x t (then made to point up)
      const ux = rx * c, uy = sn, uz = rz * c;
      let nx = uy * tz - uz * 0, ny = uz * tx - ux * tz, nz = ux * 0 - uy * tx;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const e = this._ev; e.fill(0);
      e[V_TYPE] = E_THING; e[V_REC] = -1; e[V_REALM] = 1; e[V_X0] = d.ax; e[V_Z0] = d.az; e[V_X1] = d.bx; e[V_Z1] = d.bz;
      e[V_REACH] = 2; e[V_PX] = gx; e[V_PY] = py; e[V_PZ] = gz; e[V_DELAY] = 0.6; e[V_NX] = nx; e[V_NY] = ny; e[V_NZ] = nz; e[V_A0] = 1e4; e[V_OX] = ox; e[V_OZ] = oz;
      if (!this._pendingAt(gx, gz, 0)) this._send();
      else if (this._nPendThing < 4) { this._pendThing.set(e, this._nPendThing * EV); this._nPendThing++; }     // (it lands when time resumes)
      // (the crossing takes 0.15 s and a further second for every 800 m: 300 m in about half a second, a blur, not a jump)
      const D = this.dash; D.on = true; D.t = 0; D.T = 0.15 + hyp(d.bx - d.ax, d.bz - d.az) / 800; D.x0 = d.ax; D.z0 = d.az; D.x1 = d.bx; D.z1 = d.bz;
      this._fxAdd(FX_SLASH, 0.6, 1, 0.08, d.ax, this._ground(d.ax, d.az) + 1.1, d.az, d.bx, this._ground(d.bx, d.bz) + 1.1, d.bz);
      // (the dash's wake follows the blade along its path and dies 6 m short of where the dash ends)
      { const wl = hyp(d.bx - d.ax, d.bz - d.az); if (wl > 10) this._wake(d.ax, d.az, d.bx - (d.bx - d.ax) / wl * 6, d.bz - (d.bz - d.az) / wl * 6, 5, 30); }
      this._sheath = 0.6; this._say('whoosh', 1); this._blow(SWING_DASH, 0.15);
      this._v[3] = 0; this.flash = 0;
    } else if (realm === 1 && ab === 4) {              // ---- I-5 the parry (a tap)
      this._ward(player, 2);
      if (P && P._pulse) P._pulse(d.value / RING_SPEED + 0.25, player.x, player.z, d.value, 15, 0, 0, 0.3, 0, this._ground(player.x, player.z), 0, undefined, undefined, RING_SPEED);
      this._fxAdd(FX_RING, 0.4, 1, 1, player.x, this._ground(player.x, player.z) + 1, player.z, d.value, 0, 0);
      this._say('parry', 1); this._blow(SWING_GUARD, 0.4);
    } else if (realm === 2 && ab === 0) {              // ---- II-1 Heaven Splitter
      this._splitter(d, ox, oz);
    } else if (realm === 2 && ab === 3) {              // ---- II-4 Space Cut
      this._tear(d, ox, oz);
    } else if (realm === 2 && ab === 4) {              // ---- II-5 Time Cut: the stop
      this._stopStart(d, player);
    }
    if (P) P.flash = Math.max(P.flash || 0, this.flash);
  }

  // A LINE record (with the pending rule of 6.2) and its E_CUT
  _line(ax, az, bx, bz, half, depth, top, flags, hold, a0, gold, ox, oz) {
    const i = this._add(K_LINE, ax, az, bx, bz, half, depth, top, flags | (half >= 6.5 ? F_CARVED : 0), hold, a0, 0, gold, ox, oz);
    if (i < 0) return i;
    if (!(flags & (F_INFINITE | F_RAY)) && this._pendingSeg(ax, az, bx, bz, half)) { this._setFlags(i, this._flags(i) | F_PENDING); this._stop.pending++; }
    else { this._recEvent(E_CUT, i); this._send(); }
    return i;
  }
  _isPending(i) { return !!(this._flags(i) & F_PENDING); }
  // Does a cut lie more than `half` beyond a live stop's line (and within its reach)? Then it waits (6.2).
  _beyond(x, z) { const S = this._stop; return (x - S.mx) * S.nx + (z - S.mz) * S.nz; }
  _pendingSeg(ax, az, bx, bz, half) {
    const S = this._stop; if (!S.on) return false;
    const R = S.R, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    return Math.min(this._beyond(ax, az), this._beyond(bx, bz)) > half && hyp(mx - S.mx, mz - S.mz) < R;
  }
  _pendingAt(x, z, r) { const S = this._stop; return S.on && this._beyond(x, z) > r && hyp(x - S.mx, z - S.mz) < S.R; }

  _level(cx, cz, R, y, a0, sw, f2, gold, ox, oz) {
    const i = this._add(K_LEVEL, cx, cz, 0, 0, R, 0, y, f2 | F_CARVED, 0, a0, sw, gold, ox, oz);
    if (i < 0) return i;
    if (this._pendingAt(cx, cz, Math.min(R, 1e4))) { this._setFlags(i, this._flags(i) | F_PENDING); this._stop.pending++; }
    else { this._recEvent(E_CUT, i); this._send(); }
    return i;
  }
  // a Leveller's disc stamps: round the rim every 120 m and over the disc on a 240 m grid, nearest the player first
  _stampDisc(cx, cz, R, a0, sw, player) {
    const S = this._size(), r = Math.min(R, S * 1.5), inSector = (x, z) => {
      const dx = x - cx, dz = z - cz, d = hyp(dx, dz); if (d > r) return false; if (Math.abs(sw) >= TAU - 1e-3 || d < 1) return true;
      let a = Math.atan2(dz, dx) - a0; if (sw < 0) a = -a; a = ((a % TAU) + TAU) % TAU; return a <= Math.abs(sw);
    };
    const pts = [];
    const n = Math.min(400, Math.ceil(Math.abs(sw) * r / 120));
    for (let k = 0; k <= n; k++) { const a = a0 + sw * k / Math.max(1, n), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (x > -200 && z > -200 && x < S + 200 && z < S + 200) pts.push(x, z); }
    for (let x = Math.max(0, cx - r); x <= Math.min(S, cx + r); x += 240) for (let z = Math.max(0, cz - r); z <= Math.min(S, cz + r); z += 240) if (inSector(x, z)) pts.push(x, z);
    const idx = []; for (let k = 0; k < pts.length; k += 2) idx.push(k);
    idx.sort((a, b) => hyp(pts[a] - player.x, pts[a + 1] - player.z) - hyp(pts[b] - player.x, pts[b + 1] - player.z));
    for (let k = 0; k < Math.min(MAX_STAMPS, idx.length); k++) this._stamp(pts[idx[k]], pts[idx[k] + 1], 160, 1.5);
  }
  // the realm-II phantom blade along a cut, with its afterimages (the show draws them from one instance)
  _phantom(x0, y0, z0, x1, y1, z1) { this._fxAdd(FX_PHANTOM, 0.45, 2, 2.5, x0, y0 + 2, z0, x1, y1 + 2, z1); }
  // the Sky Piercer's twelve swords this frame: from a ring 300 m up down onto the aim in DIVE_T s (p2.x = 1: their
  // trails keep their places across the long steps of the dive)
  _diveDraw() {
    const V = this._dive, e = smoothstep(0, 1, V.t / DIVE_T);
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU, sx = V.ax + Math.cos(a) * 12, sy = V.g + 300, sz = V.az + Math.sin(a) * 12;
      const x = sx + (V.ax - sx) * e, y = sy + (V.g - sy) * e, z = sz + (V.az - sz) * e, dx = V.ax - sx, dy = V.g - sy, dz = V.az - sz, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      this._fxNow(FX_FLYING, V.t / DIVE_T, 2, 3, x, y, z, x + dx / l, y + dy / l, z + dz / l, 1, 0, 0, k / 12);
    }
  }

  // II-1 Heaven Splitter (5)
  _splitter(d, ox, oz) {
    let ax = d.ax, az = d.az, bx = d.bx, bz = d.bz, flags = F_REALM2;
    const L = hyp(bx - ax, bz - az);
    let half = Math.min(15, Math.max(1.5, L / 10)) / 2;
    if (d.whole) {
      half = 7.5;
      if (d.tap) flags |= F_RAY;
      else {
        // the whole line through A and B, unless its run past the nearer end would pass the feet: then a ray from
        // the nearer end through the farther
        const da = hyp(ax - d.px, az - d.pz), db = hyp(bx - d.px, bz - d.pz);
        if (db < da) { let t = ax; ax = bx; bx = t; t = az; az = bz; bz = t; }
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = ((d.px - ax) * dx + (d.pz - az) * dz) / l2;
        const cx = ax + dx * Math.min(t, 0), cz = az + dz * Math.min(t, 0);
        flags |= hyp(d.px - cx, d.pz - cz) <= half + 3 ? F_RAY : F_INFINITE;
        if (flags & F_INFINITE) { ax = d.ax; az = d.az; bx = d.bx; bz = d.bz; }
      }
    }
    const ends = endsOf(flags);
    const top = 1e4;
    // the floor: the chosen depth under the rim all along (no cap: R_A0 1e4)
    const i = this._line(ax, az, bx, bz, half, this._cutDepth || CUT_DEPTH.def, top, flags, HOLD[1], 1e4, GOLD, ox, oz);
    const gy = this._ground((ax + bx) / 2, (az + bz) / 2);
    let x0 = ax, z0 = az, x1 = bx, z1 = bz;
    if (ends && this._clipLine(ax, az, bx, bz, ends)) { const c = this._clip; x0 = c[0]; z0 = c[1]; x1 = c[2]; z1 = c[3]; }
    this._phantom(x0, gy, z0, x1, gy, z1);
    this._fxAdd(FX_SLASH, 0.35, 2, 3, x0, gy + 1.5, z0, x1, gy + 1.5, z1, 0, 0, 0, Math.random(), i >= 0 && this._isPending(i));
    this._stampLine(ax, az, bx, bz, ends);
    this._blow(SWING_CHOP, 0.45);
    // (the wake sets out a little ahead of the feet: where the cut has opened, and not onto the one who made it)
    // (round 3: strength 25, was 40. At 40 a 300 m Splitter through the prairie by a pond laid a sheet of torn grass
    // and petals over the pond wider than the cut, and it floated there: a yellow pond in the picture, not the cut.)
    const wr = half + 5, wl = hyp(x1 - x0, z1 - z0);
    if (wl > wr + 8) this._wake(x0 + (x1 - x0) / wl * (wr + 3), z0 + (z1 - z0) / wl * (wr + 3), x1, z1, wr, 25);
  }
  // The blade's wake: the air it parted rushes along the cut after it, from the near end toward the far one. It is a
  // gust of the Wind's own kind (a body of wind that travels, with a small fan of force where it sets out), so
  // everything the wind already moves answers a cut: the grass bows along it and torn blades and petals fly, dust and
  // snow rise along the stroke, flames, embers, smoke and mist lean and stream that way, water is ruffled. It runs at
  // 80 m/s for at most 220 m (under three seconds), and leaves nothing behind.
  // (DUST: a wind brush's last value is how thickly dust is born under it. The Wind's gust passes 1, a chance of one
  // in two a step, and under a wake that laid one pale sheet over the dunes, wider than the cut and hiding it. An
  // eighth of that: streaks along the lips.)
  _wake(ax, az, bx, bz, r, s) {
    const P = this.powers; if (!P || !P._pulse) return;
    const L = hyp(bx - ax, bz - az); if (L < 2) return;
    const tx = (bx - ax) / L, tz = (bz - az) / L, sp = 80, run = Math.min(L, 220), y = this._ground(ax, az);
    const p = P._pulse(0.4 + run / sp, ax, az, r, 1, tx, tz, s, 0, y, 0.12);
    p.vx = tx * sp; p.vz = tz * sp;
    // (the fan lives as long as its ring takes to run out to its own radius, as every ring here)
    const fr = Math.min(r * 1.5, run + 40);
    P._pulse(fr / RING_SPEED + 0.25, ax, az, fr, 15, tx, tz, 0.25, 0, y, 0.55, undefined, undefined, RING_SPEED);
  }

  // II-4 Space Cut (6.1)
  _tear(d, ox, oz) {
    const P = this.powers;
    if (this._rift.on) this._seal();
    const i = this._add(K_VOID, d.ax, d.az, d.bx, d.bz, 2.5, 1e4, 1e4, F_REALM2, VOID_LIFE, 1e4, 0, GOLD, ox, oz);
    if (i < 0) return;
    this._recEvent(E_CUT, i); this._send();
    const R = this._rift; R.on = true; R.t = 0; R.id = this.records[i * REC + R_ID];
    // the player stays on the -n side of A->B (the show shears the far side)
    let ax = d.ax, az = d.az, bx = d.bx, bz = d.bz;
    if (-(bz - az) * (d.px - ax) + (bx - ax) * (d.pz - az) > 0) { let t = ax; ax = bx; bx = t; t = az; az = bz; bz = t; }
    R.ax = ax; R.az = az; R.bx = bx; R.bz = bz; R.y = this._ground((ax + bx) / 2, (az + bz) / 2);
    // its two ends become one place: the Space power's portal pair
    if (P && P._exit) {
      const a = { x: d.ax, z: d.az, open: 0 }, b = { x: d.bx, z: d.bz, open: 0 };
      P._exit(b, a, d.bx, d.bz, this._size());
      P._ends.length = 0; P._ends.push(a, b); P._pr = Math.min(8, 0.45 * hyp(d.bx - d.ax, d.bz - d.az)); P._plife = VOID_LIFE; P._hold = null;
      R.portals = true; R.endA = a; R.endB = b;
    }
    this._phantom(d.ax, R.y, d.az, d.bx, R.y, d.bz);
    this._stampLine(d.ax, d.az, d.bx, d.bz, 0);
    this._say('rift', 1); this._blow(SWING_TEAR, 0.9);
  }
  _riftTick(dt) {
    const R = this._rift; if (!R.on) return;
    R.t += dt;
    const i = this._find(R.id);
    if (i < 0) { R.on = false; return; }
    if (R.t >= VOID_LIFE) this._seal();
  }
  // The rift seals: a flash, a ring of force, E_SEAL, and the record becomes a hairline seam
  _seal() {
    const R = this._rift, P = this.powers, i = this._find(R.id);
    R.on = false;
    if (i < 0) return;
    const r = this.records, o = i * REC, mx = (r[o + R_X0] + r[o + R_X1]) / 2, mz = (r[o + R_Z0] + r[o + R_Z1]) / 2, L = hyp(r[o + R_X1] - r[o + R_X0], r[o + R_Z1] - r[o + R_Z0]);
    this._recEvent(E_SEAL, i); this._send();
    r[o + R_KIND] = K_LINE; r[o + R_HALF] = 0.15; r[o + R_DEPTH] = 20; r[o + R_FLAGS] = ((r[o + R_FLAGS] | 0) | F_SEAM | F_RELEASED) & ~F_PENDING;
    r[o + R_BORN] = this.clock; r[o + R_HOLD] = 0; r[o + R_A0] = 1e4; r[o + R_Y] = this._ground(mx, mz) + 40; this.gen++;
    if (P) {
      P.flash = Math.max(P.flash || 0, 1); this.flash = Math.max(this.flash, 1);
      if (P._pulse) P._pulse(0.5 * L / RING_SPEED + 0.25, mx, mz, 0.5 * L, 15, 0, 0, 0.6, 0, this._ground(mx, mz), 0, undefined, undefined, RING_SPEED);
      // (only the rift's own pair: portals the player opened since are theirs)
      if (R.portals && P._ends && P._ends.length === 2 && P._ends[0] === R.endA && P._ends[1] === R.endB) { P._ends.length = 0; P._hold = null; }
    }
    R.portals = false;
    this._say('seal', 1);
  }
  // Where a player who fell 8 m into the open rift comes out: the far end (from where they fell in), or null
  riftFall(x, y, z) {
    const R = this._rift; if (!R.on) return null;
    const dx = R.bx - R.ax, dz = R.bz - R.az, L = hyp(dx, dz) || 1, u = ((x - R.ax) * dx + (z - R.az) * dz) / L, v = (-(x - R.ax) * dz + (z - R.az) * dx) / L;
    if (u < 0 || u > L || Math.abs(v) > 2.5 || y > this._ground(x, z) - 8) return null;
    const toB = u < L / 2, ex = toB ? R.bx + dx / L * 4 : R.ax - dx / L * 4, ez = toB ? R.bz + dz / L * 4 : R.az - dz / L * 4;
    const out = this._fall || (this._fall = [0, 0]); out[0] = ex; out[1] = ez;
    return out;
  }

  // II-5 Time Cut: the stop (6.2)
  _stopStart(d, player) {
    const P = this.powers, S = this._stop;
    const dx = d.bx - d.ax, dz = d.bz - d.az, L = hyp(dx, dz) || 1;
    let nx = -dz / L, nz = dx / L;
    const mx = (d.ax + d.bx) / 2, mz = (d.az + d.bz) / 2;
    if ((d.px - mx) * nx + (d.pz - mz) * nz > 0) { nx = -nx; nz = -nz; }
    const R = d.value === Infinity ? 1e5 : d.value;
    S.on = true; S.t = 0; S.mx = mx; S.mz = mz; S.nx = nx; S.nz = nz; S.R = R; S.pending = 0; S.ox = d.px; S.oz = d.pz;
    // the ends ordered so the stopped side is the one n = (-dz, dx) of (x0, z0) -> (x1, z1) points to
    if (-(dz) * nx + dx * nz >= 0) { S.ax = d.ax; S.az = d.az; S.bx = d.bx; S.bz = d.bz; } else { S.ax = d.bx; S.az = d.bz; S.bx = d.ax; S.bz = d.az; }
    S.y = this._ground(mx, mz);
    S.p = P && P._pulse ? P._pulse(STOP_LIFE, mx, mz, R, 16, nx, nz, 0.98, 3, d.ay, 1, undefined, undefined, 0, true) : null;
    this._say('stop', 1); this._blow(SWING_STILL, 1.2);
  }
  // A severing stroke into the frozen world: a pending LINE exactly A -> B, or refused on the running side
  _sever(d, player) {
    const S = this._stop, mx = (d.ax + d.bx) / 2, mz = (d.az + d.bz) / 2;
    if (this._beyond(mx, mz) < 0) { this.meter = 'beyond the line'; return 'beyond the line'; }
    if (S.pending >= 8) return 'eight cuts wait already';
    const L = hyp(d.bx - d.ax, d.bz - d.az), half = Math.min(15, Math.max(1.5, L / 10)) / 2;
    const low = this._lowest(d.ax, d.az, d.bx, d.bz, 0);
    const i = this._add(K_LINE, d.ax, d.az, d.bx, d.bz, half, 60, 1e4, F_PENDING | F_REALM2 | (half >= 6.5 ? F_CARVED : 0), HOLD[1], low - 20, 0, GOLD, d.px, d.pz);
    if (i >= 0) S.pending++;
    const gy = this._ground(mx, mz);
    this._fxAdd(FX_SLASH, 0.6, 2, 1.5, d.ax, gy + 1.5, d.az, d.bx, gy + 1.5, d.bz, 0, 0, 0, Math.random(), true);
    this.used = 9; this._say('cut', 0.7); this._blow(SWING_STILL, 0.6);
    return 'the cut waits in stopped time';
  }
  _stopTick(dt) {
    const S = this._stop; if (!S.on) return;
    S.t += dt;
    if (S.t >= STOP_LIFE) this._stopEnd();
  }
  // Time resumes: the stop's pulse ends, every pending record lands in this frame (past 16, on the next ones)
  _stopEnd() {
    const S = this._stop, p = S.p;
    S.on = false;
    // (the pulse's own floats moved with the window in float32, ours in doubles: matched within a centimetre, review core-08)
    if (p && p.args[3] === 16 && Math.round(p.args[7]) === 3 && Math.abs(p.args[4] - S.nx) < 1e-4 && Math.abs(p.args[5] - S.nz) < 1e-4 && Math.abs(p.args[0] - S.mx) < 0.01 && Math.abs(p.args[1] - S.mz) < 0.01) p.t = 0;
    S.p = null;
    const r = this.records;
    for (let i = 0; i < this.count; i++) {
      const o = i * REC, f = r[o + R_FLAGS] | 0;
      if (!(f & F_PENDING)) continue;
      r[o + R_FLAGS] = f & ~F_PENDING; r[o + R_BORN] = this.clock; this.gen++;
      this._recEvent(E_CUT, i); this._send();
    }
    S.pending = 0;
    for (let k = 0; k < this._nPendThing; k++) { this._ev.set(this._pendThing.subarray(k * EV, k * EV + EV)); this._send(); }
    this._nPendThing = 0;
    this._say('resume', 1);
  }

  // ---- the flying sword and the swarm (I-3, II-3)
  _flyStart(player, cam, swarm, value) {
    const F = this._fly, s = this._s;
    F.on = true; F.swarm = swarm; F.t = 0; F.x = s.ax; F.z = s.az; F.y = s.ay + 1; F.lx = s.ax; F.lz = s.az; F.last = -1; F.depth = value; F.sinceStamp = 1e9; F.sig = false;
    F.startAt = swarm ? INTENT : 0; this.used = swarm ? 7 : 2;
    if (swarm) { const P = this.powers; if (P && P._pulse) P._pulse(0.5, player.x, player.z, 120, 16, 0, 0, 0.6, 0, s.ay, 1); this._v[1] = INTENT; this._v[6] = INTENT; this._say('swarm', 1); }
    else this._say('fly', 1);
    this._swingTo(SWING_GUIDE, 0.5, true);
  }
  _flyMove(dt, player, cam, tx, ty, tz) {
    const F = this._fly; if (!F.on) return;
    F.t += dt;
    const swarm = F.swarm, life = swarm ? 10 : 6, speed = swarm ? 90 : 45, keep = swarm ? 1500 : REACH1, step = swarm ? 8 : 4;
    if (F.t > life + F.startAt) { this._flyEnd(); return; }
    if (F.t >= F.startAt) {
      // the swarm's realm-II signature as it sets off: the phantom along its first way, bell and thunder, flash and punch
      // (as every realm-II strike: review spec-5)
      if (swarm && !F.sig) {
        F.sig = true;
        const hx = tx - F.x, hz = tz - F.z, hl = hyp(hx, hz) || 1, y = this._ground(F.x, F.z);
        this._phantom(F.x, y, F.z, F.x + hx / hl * 40, y, F.z + hz / hl * 40);
        this._say('heavy', 1); this.flash = Math.max(this.flash, 0.8); this._v[3] = 1; this._v[4] = 0.85; this.cam[2] = Math.max(this.cam[2], 0.6);
        const P = this.powers; if (P) P.flash = Math.max(P.flash || 0, this.flash);
      }
      // follow the aim at up to `speed`, staying within reach of the player
      let dx = tx - F.x, dz = tz - F.z; const d = hyp(dx, dz), m = Math.min(d, speed * dt);
      if (d > 1e-4) { F.x += dx / d * m; F.z += dz / d * m; }
      const px = F.x - player.x, pz = F.z - player.z, pd = hyp(px, pz); if (pd > keep) { F.x = player.x + px / pd * keep; F.z = player.z + pz / pd * keep; }
      F.y = this._ground(F.x, F.z) + (swarm ? 4 : 1);
      // a record every `step` metres of its way, joined to the last
      const run = hyp(F.x - F.lx, F.z - F.lz);
      if (run >= step) {
        const half = swarm ? 12 : 0.3, top = swarm ? 1e4 : this._highest(F.lx, F.lz, F.x, F.z) + 3;
        const i = this._line(F.lx, F.lz, F.x, F.z, half, F.depth, top, swarm ? F_REALM2 : 0, HOLD[swarm ? 1 : 0], 1e4, swarm ? GOLD : STEEL, player.x, player.z);
        const prev = F.last;                           // (read after _line: a full list merges and moves records: review core-13)
        if (i >= 0 && prev >= 0 && prev < this.count && this.records[prev * REC + R_KIND] === K_LINE && Math.abs(this.records[prev * REC + R_X1] - F.lx) < 1e-3 && Math.abs(this.records[prev * REC + R_Z1] - F.lz) < 1e-3) this._join(prev, i);
        F.last = i; F.lx = F.x; F.lz = F.z;
        if (swarm) { F.sinceStamp += run; if (F.sinceStamp >= 120) { F.sinceStamp = 0; this._stamp(F.x, F.z, 160, 1.5); } }
        else this._say('tick', 0.3);
      }
    }
    // the swords as drawn: one, or twelve in a turning ring of 12 m
    const vx = tx - F.x, vz = tz - F.z, vl = hyp(vx, vz) || 1;
    if (!swarm) this._fxNow(FX_FLYING, 0, 1, 0.6, F.x, F.y, F.z, F.x + vx / vl, F.y, F.z + vz / vl, 0, 0, 0, 0.1);
    else for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU + F.t * 1.5 * TAU, x = F.x + Math.cos(a) * 12, z = F.z + Math.sin(a) * 12, ta = a + Math.PI / 2;
      this._fxNow(FX_FLYING, 0, 2, 0.8, x, F.y, z, x + Math.cos(ta), F.y, z + Math.sin(ta), 0, 0, 0, k / 12);
    }
  }
  _flyEnd() { const F = this._fly; if (!F.on) return; F.on = false; this._say(F.swarm ? 'swarm' : 'fly', 0); this._swing.hold = false; }

  // ---- the ward: published for the things; its mist and bolts are the core's
  _ward(player, mode) {
    const W = this.ward, r = this._wardS.on ? this._wardS.r : this._due.value;
    W[0] = player.x; W[1] = player.z; W[2] = r; W[3] = mode;
    const P = this.powers; if (!P) return;
    if (P._fogs) for (const p of P._fogs) if (p._cutAt !== this._frame && p._warded !== true && hyp(p.x - player.x, p.z - player.z) < r + p.r) {
      p._warded = true; const nx = (p.x - player.x) / (hyp(p.x - player.x, p.z - player.z) || 1), nz = (p.z - player.z) / (hyp(p.x - player.x, p.z - player.z) || 1);
      p.r *= 0.7; p.vx += -nz * 2; p.vz += nx * 2; if (P._puff) { P._puff(p.x, p.z, p.r, p.d, p.life, p.vx + nz * 4, p.vz - nx * 4); const q = P._fogs[P._fogs.length - 1]; if (q) { q._warded = true; q.rise = p.rise; q.steam = p.steam; } }
    }
    if (P._bolts) for (const bt of P._bolts) if (hyp(bt.x - player.x, bt.z - player.z) < r) bt.age = 1;
    // its three blades and its rim
    const y = this._ground(player.x, player.z) + 1.1, t = this.clock * TAU;
    for (let k = 0; k < 3; k++) { const a = t + k * TAU / 3, x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r; this._fxNow(FX_FLYING, 0, 1, 0.6, x, y, z, x - Math.sin(a), y, z + Math.cos(a), 0, 0, 0, k / 3); }
    this._fxNow(FX_RING, 0.5, 1, 0.3, player.x, y - 1, player.z, r, 0, 0);
  }

  // ======== the show's numbers: pose, post, camera (8.1, 8.3-8.5) ========
  _swingTo(kind, T, hold = false) { const w = this._swing; w.kind = kind; w.t = 0; w.T = T; w.hold = hold; }
  // A swing whose blow lands now: the figure lands its blow at phase 0.5 (DESIGN.md 8.1), so the swing is played from
  // there. A realm-II intent's own swing of the same kind, wound up to land here, runs on through the strike.
  // (`from`: realm I's own blows are played from BLOW_FROM, so two or three frames of the raise show before the blow
  // lands: review 6)
  _blow(kind, T, from = 0.5) {
    const w = this._swing;
    if (w.kind === kind && !w.hold && w.t < w.T && Math.abs(w.t - 0.5 * w.T) < 0.08) return;
    w.kind = kind; w.T = T; w.t = from * T; w.hold = false;
  }
  _showTick(dt, chosen, player) {
    const w = this._swing, pose = this.pose, realm = this.held ? this._s.realm : this.realm;
    if (w.kind) { w.t += dt; if (w.t >= w.T && !w.hold) { w.kind = 0; w.t = 0; } }
    this._v[0] += ((chosen || w.kind ? 1 : 0) - this._v[0]) * Math.min(1, dt * 8);
    if (this._v[0] < 1e-3 && !chosen && !w.kind) this._v[0] = 0;      // (put away: the figure's old arm at once, not 11 s later: review show-4)
    pose[0] = this._v[0]; pose[1] = w.kind ? Math.min(1, w.t / w.T) : 0;
    pose[2] = w.kind ? w.kind : chosen && realm === 2 ? SWING_FLOAT : SWING_NONE; pose[3] = realm;
    // the intent: dim, grey the whole screen, pull the camera back
    if (this._v[1] > 0) this._v[1] = Math.max(0, this._v[1] - dt);
    const inI = this._v[1] > 0 ? 1 : 0;
    const post = this.post, S = this._stop, R = this._rift;
    this._v[2] += ((S.on ? 0.65 : inI ? 0.25 : 0) - this._v[2]) * Math.min(1, dt / 0.1);
    post[0] = inI ? 0.55 : 1;
    post[1] = this._v[2] < 0.005 ? 0 : this._v[2];
    if (S.on) { post[2] = S.ax; post[3] = S.az; post[4] = S.bx; post[5] = S.bz; post[7] = S.y; }
    else if (R.on) { post[2] = R.ax; post[3] = R.az; post[4] = R.bx; post[5] = R.bz; post[7] = R.y + 20; }
    else if (!this._v[2]) { post[2] = post[3] = post[4] = post[5] = 0; post[7] = 0; }
    else if (inI) { post[2] = post[3] = post[4] = post[5] = 0; }
    // the rift's shear eases in over 0.3 s and out over its last 0.3 s
    post[6] = R.on ? 0.02 * Math.min(1, R.t / 0.3, Math.max(0, VOID_LIFE - R.t) / 0.3) : 0;
    // the camera: the drawing ease (0.6 x), the punch at a strike (0.85 or 0.92, back over 0.4 s), the pull, the shake
    const easing = this.held && this._s.moved && !this._heldKind(this._s.ab, this._s.realm) && this._s.ab !== 1;
    this._v[5] += ((easing ? 0.6 : 1) - this._v[5]) * Math.min(1, dt / (easing ? 0.25 : 0.2) * 2.5);
    if (this._v[3] > 0) this._v[3] = Math.max(0, this._v[3] - dt / 0.4);
    this.cam[0] = this._v[5] * (1 - (1 - this._v[4]) * this._v[3]);
    this.cam[1] += ((inI ? 3 : 0) - this.cam[1]) * Math.min(1, dt * 8);
    this.cam[2] *= Math.exp(-6 * dt);
  }

  // ======== shift, reset ========
  shift(dx, dz) {
    const r = this.records;
    for (let i = 0; i < this.count; i++) {
      const o = i * REC; r[o + R_X0] -= dx; r[o + R_Z0] -= dz;
      if (r[o + R_KIND] === K_LINE || r[o + R_KIND] === K_VOID) { r[o + R_X1] -= dx; r[o + R_Z1] -= dz; }
      this._ox[i * 2] -= dx; this._ox[i * 2 + 1] -= dz;
    }
    if (this.count) this.gen++;
    for (const [a, n] of [[this._q, this._qn], [this.events, this.nEvents]]) for (let i = 0; i < n; i++) {
      const o = i * EV; a[o + V_X0] -= dx; a[o + V_Z0] -= dz; a[o + V_X1] -= dx; a[o + V_Z1] -= dz; a[o + V_OX] -= dx; a[o + V_OZ] -= dz;
      if (a[o + V_NX] || a[o + V_NY] || a[o + V_NZ]) { a[o + V_PX] -= dx; a[o + V_PZ] -= dz; }
    }
    for (let i = 0; i < this._nPendThing; i++) {            // (Iaido slashes waiting in stopped time: review core-09)
      const a = this._pendThing, o = i * EV; a[o + V_X0] -= dx; a[o + V_Z0] -= dz; a[o + V_X1] -= dx; a[o + V_Z1] -= dz; a[o + V_OX] -= dx; a[o + V_OZ] -= dz; a[o + V_PX] -= dx; a[o + V_PZ] -= dz;
    }
    for (let i = 0; i < this._nfl; i++) { const o = i * FX; this._fl[o + 4] -= dx; this._fl[o + 6] -= dz; if (this._fl[o] !== FX_ARC && this._fl[o] !== FX_RING) { this._fl[o + 8] -= dx; this._fl[o + 10] -= dz; } }
    for (let i = 0; i < this.nStamps; i++) { this.stamps[i * 4] -= dx; this.stamps[i * 4 + 1] -= dz; }
    const s = this._s; s.ax -= dx; s.az -= dz; s.bx -= dx; s.bz -= dz;
    const d = this._due; d.ax -= dx; d.az -= dz; d.bx -= dx; d.bz -= dz; d.px -= dx; d.pz -= dz;
    const F = this._fly; F.x -= dx; F.z -= dz; F.lx -= dx; F.lz -= dz;
    const R = this._rift; R.ax -= dx; R.az -= dz; R.bx -= dx; R.bz -= dz;
    this._dive.ax -= dx; this._dive.az -= dz;
    const S = this._stop; S.mx -= dx; S.mz -= dz; S.ax -= dx; S.az -= dz; S.bx -= dx; S.bz -= dz; S.ox -= dx; S.oz -= dz;
    const D = this.dash; D.x0 -= dx; D.z0 -= dz; D.x1 -= dx; D.z1 -= dz;
    this.ward[0] -= dx; this.ward[1] -= dz;
    this.post[2] -= dx; this.post[3] -= dz; this.post[4] -= dx; this.post[5] -= dz;
    this._bDirty = true;
  }
  reset() {
    this.count = 0; this.gen++; this.nEvents = 0; this._qn = 0; this.nStamps = 0; this.nFx = 0; this._nfl = 0;
    this.ward.fill(0); this.push.fill(0); this.post.set([1, 0, 0, 0, 0, 0, 0, 0]); this.cam.set([1, 0, 0, 0]);
    this.held = false; this._due.on = false; this._fly.on = false; this._dive.on = false; this._wardS.on = false; this._rift.on = false; this._rift.portals = false;
    this._stop.on = false; this._stop.p = null; this._stop.pending = 0; this._nPendThing = 0; this._sheath = 0; this.dash.on = false;
    this._swing.kind = 0; this._swing.hold = false; this._v[1] = 0; this._v[2] = 0; this._v[3] = 0; this._v[5] = 1;
    this.active = false; this.meter = ''; this._bDirty = true; this.nSounds = 0;
  }

  // ======== floors, walls and the aim (3.7) ========
  // The record's own box (window m), widened by w: into this._box
  _boxOf(i, w) {
    const r = this.records, o = i * REC, k = r[o + R_KIND], S = this._size(), b = this._box || (this._box = new Float32Array(4));
    if (k === K_LEVEL || k === K_SHAFT) { const R = r[o + R_HALF] + w; b[0] = r[o + R_X0] - R; b[1] = r[o + R_Z0] - R; b[2] = r[o + R_X0] + R; b[3] = r[o + R_Z0] + R; return b; }
    const ends = endsOf(r[o + R_FLAGS]);
    let x0 = r[o + R_X0], z0 = r[o + R_Z0], x1 = r[o + R_X1], z1 = r[o + R_Z1];
    if (ends) { if (this._clipLine(x0, z0, x1, z1, ends)) { const c = this._clip; x0 = c[0]; z0 = c[1]; x1 = c[2]; z1 = c[3]; } else { b[0] = b[1] = 1; b[2] = b[3] = 0; return b; } }
    const h = r[o + R_HALF] + w;
    b[0] = Math.min(x0, x1) - h; b[1] = Math.min(z0, z1) - h; b[2] = Math.max(x0, x1) + h; b[3] = Math.max(z0, z1) + h;
    if (ends) { b[0] = Math.max(b[0], -h); b[1] = Math.max(b[1], -h); b[2] = Math.min(b[2], S + h); b[3] = Math.min(b[3], S + h); }
    return b;
  }
  // Rebuilds the buckets when the records changed or the window moved (at most once a frame)
  _buckets() {
    if (this._bGen === this.gen && !this._bDirty) return;
    this._bGen = this.gen; this._bDirty = false;
    const off = this._bOff, pool = this._bPool, all = this._bAll, S = this._size(), cell = Math.max(B_M, S / B_N);
    this._bCell = cell;
    off.fill(0); all.fill(0);
    const r = this.records;
    // counts, then places, then fill (two passes over the records)
    for (let pass = 0; pass < 2; pass++) {
      if (pass === 1) { let acc = 0; for (let k = 0; k < B_N * B_N; k++) { const n = off[k]; off[k] = acc; acc += n; if (acc > B_POOL) { all[k] = 1; } } off[B_N * B_N] = acc; this._bFill = this._bFill || new Int32Array(B_N * B_N); this._bFill.set(off.subarray(0, B_N * B_N)); }
      for (let i = 0; i < this.count; i++) {
        const o = i * REC, f = r[o + R_FLAGS] | 0, k = r[o + R_KIND];
        if (f & (F_FOLDED | F_PENDING)) continue;
        if (k !== K_LEVEL && r[o + R_HALF] < 1.2) continue;
        const b = this._boxOf(i, 2);
        const i0 = Math.max(0, Math.floor(b[0] / cell)), j0 = Math.max(0, Math.floor(b[1] / cell)), i1 = Math.min(B_N - 1, Math.floor(b[2] / cell)), j1 = Math.min(B_N - 1, Math.floor(b[3] / cell));
        for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
          const q = j * B_N + ii;
          if (pass === 0) off[q]++;
          else if (!all[q]) { const at = this._bFill[q]++; if (at < B_POOL) pool[at] = i; else all[q] = 1; }
        }
      }
    }
  }
  // The ground at (x, z): the lower of `ground` and the floors of the live records counted there (3.7)
  floorAt(x, z, ground, all = false) {
    if (!this.count) return ground;
    this._buckets();
    // (beyond the grid, the edge bucket: the records that reach past the window, whole lines and wide discs, are in it,
    // and a sample there costs no more than one inside: review core-11)
    const cell = this._bCell, bi = Math.min(B_N - 1, Math.max(0, Math.floor(x / cell))), bj = Math.min(B_N - 1, Math.max(0, Math.floor(z / cell)));
    let y = ground;
    const q = bj * B_N + bi;
    if (this._bAll[q]) { for (let i = 0; i < this.count; i++) y = this._floorOf(i, x, z, ground, all, y); return y; }
    const a = this._bOff[q], b = this._bOff[q + 1];
    for (let n = a; n < b; n++) y = this._floorOf(this._bPool[n], x, z, ground, all, y);
    return y;
  }
  // The plain loop over every record (for the test that the buckets agree)
  floorAtAll(x, z, ground, all = false) { let y = ground; for (let i = 0; i < this.count; i++) y = this._floorOf(i, x, z, ground, all, y); return y; }
  // (u, v) of (x, z) in record i's slot, and whether it is inside it: into this._u, this._v; returns 0 outside, 1 in
  // the slot, 2 in its carved core
  _inSlot(i, x, z) {
    const r = this.records, o = i * REC, k = r[o + R_KIND], half = r[o + R_HALF];
    this._tp = 1; this._hw = half; this._av = 0;
    if (k === K_SHAFT) { const d = hyp(x - r[o + R_X0], z - r[o + R_Z0]); if (d > half) return 0; return half >= 6.5 && d <= half - 4.25 ? 2 : 1; }
    const ax = r[o + R_X0], az = r[o + R_Z0], dx = r[o + R_X1] - ax, dz = r[o + R_Z1] - az, L = hyp(dx, dz) || 1e-6;
    const u = ((x - ax) * dx + (z - az) * dz) / L, v = (-(x - ax) * dz + (z - az) * dx) / L, f = r[o + R_FLAGS] | 0;
    // (a blade's cut: as wide here as its taper leaves it; this._tp, _hw and _av are kept for the floor and the push)
    const tp = taperAt(u, L, half, f), hw = half * tp, av = Math.abs(v);
    this._tp = tp; this._hw = hw; this._av = av;
    if (av > hw) return 0;
    const openA = !!(f & F_INFINITE), openB = !!(f & (F_INFINITE | F_RAY));
    if (u < 0 && !openA) { if (!(f & F_JOIN_A) || hyp(x - ax, z - az) > half) return 0; }
    if (u > L && !openB) { if (!(f & F_JOIN_B) || hyp(x - ax - dx, z - az - dz) > half) return 0; }
    if (hw < CARVE_HALF || av > hw - CORE_IN) return 1;
    return 2;
  }

  _floorOf(i, x, z, ground, all, y) {
    const r = this.records, o = i * REC, k = r[o + R_KIND], f = r[o + R_FLAGS] | 0;
    if (f & (F_FOLDED | F_PENDING)) return y;
    if (k === K_LEVEL) {
      const dx = x - r[o + R_X0], dz = z - r[o + R_Z0], d = hyp(dx, dz);
      if (d > r[o + R_HALF]) return y;
      const sw = r[o + R_A1];
      if (Math.abs(sw) < TAU - 1e-4 && d > 1e-3) { let a = Math.atan2(dz, dx) - r[o + R_A0]; if (sw < 0) a = -a; a = ((a % TAU) + TAU) % TAU; if (a > Math.abs(sw)) return y; }
      if (!all && this.clock - r[o + R_BORN] > 2) return y;
      const fl = r[o + R_Y], h = r[o + R_HEAL], g = Math.min(ground, fl), v = ground - (ground - g) * (1 - h);
      return v < y ? v : y;
    }
    if (r[o + R_HALF] < 1.2) return y;
    const at = this._inSlot(i, x, z);
    if (!at) return y;
    if (at === 2 && !all && this.clock - r[o + R_BORN] > 2 && k !== K_VOID) return ground < y ? ground : y;
    let fl;
    if (k === K_VOID) fl = ground - 1e4;
    else if (k === K_SHAFT) fl = Math.min(this._ground(x, z) - r[o + R_DEPTH], r[o + R_A0]);
    else {
      // a line is a V: its bottom line lies `depth` under the rim (or down to its cap, R_A0), less toward a pointed end.
      // For the eye, the aim and whatever asks with `all`, the V's own face here; a body's floor (all false) is the
      // bottom line across the whole width, and pushOut keeps the body between the faces at its own height: so it
      // slides down a face to the bottom and can walk out along the cut, where the bottom rises to the point.
      const rim = this._ground(x, z), deep = Math.max(r[o + R_DEPTH], rim - r[o + R_A0]) * this._tp;
      fl = rim - deep;
      if (all && this._hw > 1e-3) fl += deep * Math.min(1, this._av / this._hw);
    }
    const g = Math.min(ground, fl), v = ground - (ground - g) * (1 - r[o + R_HEAL]);
    return v < y ? v : y;
  }
  // A body more than 0.5 m below the rim inside a LINE or SHAFT kerf (half >= 1.2 m) is kept r inside its walls and
  // short of its closed ends. A body that has got into solid ground beside a kerf, however fast it moved (a slow
  // frame, a dash), is put back inside the nearest one within RESCUE m (review core-05: a swept test, not a point).
  pushOut(x, z, y, r) {
    this.push[0] = 0; this.push[1] = 0;
    if (!this.count) return 0;
    const g = this._ground(x, z);
    if (y > g - 0.5) return 0;
    this._buckets();
    const cell = this._bCell, bi = Math.floor(x / cell), bj = Math.floor(z / cell);
    if (bi < 0 || bj < 0 || bi >= B_N || bj >= B_N) return 0;
    const q = bj * B_N + bi, rec = this.records, every = this._bAll[q];
    const a = every ? 0 : this._bOff[q], b = every ? this.count : this._bOff[q + 1];
    let pushed = 0, inside = false;
    for (let n = a; n < b; n++) {
      const i = every ? n : this._bPool[n], o = i * REC, k = rec[o + R_KIND], f = rec[o + R_FLAGS] | 0, half = rec[o + R_HALF];
      if ((k !== K_LINE && k !== K_SHAFT) || half < 1.2 || half <= r || (f & (F_FOLDED | F_PENDING))) continue;
      if (!this._inSlot(i, x, z)) continue;
      inside = true;
      if (k === K_SHAFT) {
        const dx = x - rec[o + R_X0], dz = z - rec[o + R_Z0], d = hyp(dx, dz);
        if (d > half - r && d > 1e-4) { const m = d - (half - r); this.push[0] -= dx / d * m; this.push[1] -= dz / d * m; pushed = 1; }
      } else {
        const ax = rec[o + R_X0], az = rec[o + R_Z0], dx = rec[o + R_X1] - ax, dz = rec[o + R_Z1] - az, L = hyp(dx, dz) || 1;
        const tx = dx / L, tz = dz / L, v = -(x - ax) * tz + (z - az) * tx;
        // between the V's two faces at the body's own height (this._tp and _hw are this record's, from _inSlot above):
        // the cut is as wide there as the body is high above the bottom line; at the bottom, on the line itself.
        // (no end walls: the bottom rises to the rim at a pointed end, and a body walks out there)
        const deep = Math.max(rec[o + R_DEPTH], g - rec[o + R_A0]) * this._tp, up = deep > 1e-3 ? Math.min(1, Math.max(0, (y - (g - deep)) / deep)) : 1;
        const lim = rec[o + R_KIND] === K_VOID ? Math.max(0, this._hw - r) : Math.max(0, this._hw * up - r);
        if (Math.abs(v) > lim) { const m = Math.abs(v) - lim, s = v > 0 ? -1 : 1; this.push[0] += -tz * s * m; this.push[1] += tx * s * m; pushed = 1; }
      }
    }
    if (inside) return pushed;
    // in no kerf: is it inside solid ground (below every floor here)? Then back into the nearest kerf: the records of
    // the 3 x 3 buckets round it (a bucket is wider than RESCUE; a record may come twice, the nearest wins all the same)
    if (y >= this.floorAt(x, z, g, true) - 0.5) return 0;
    let best = RESCUE * RESCUE, px = 0, pz = 0, wide = false;
    for (let j = Math.max(0, bj - 1); j <= Math.min(B_N - 1, bj + 1); j++) for (let ii = Math.max(0, bi - 1); ii <= Math.min(B_N - 1, bi + 1); ii++) if (this._bAll[j * B_N + ii]) wide = true;
    for (let j = Math.max(0, bj - 1); j <= Math.min(B_N - 1, bj + 1); j++) for (let ii = Math.max(0, bi - 1); ii <= Math.min(B_N - 1, bi + 1); ii++) {
     const qq = j * B_N + ii, n0 = wide ? 0 : this._bOff[qq], n1 = wide ? this.count : this._bOff[qq + 1];
     for (let n = n0; n < n1; n++) {
      const i = wide ? n : this._bPool[n], o = i * REC, k = rec[o + R_KIND], f = rec[o + R_FLAGS] | 0, half = rec[o + R_HALF];
      if ((k !== K_LINE && k !== K_SHAFT) || half < 1.2 || half <= r || (f & (F_FOLDED | F_PENDING))) continue;
      let wx, wz;
      if (k === K_SHAFT) {
        const dx = x - rec[o + R_X0], dz = z - rec[o + R_Z0], d = hyp(dx, dz) || 1e-4, R = half - r;
        if (d <= R) continue;
        wx = rec[o + R_X0] + dx / d * R; wz = rec[o + R_Z0] + dz / d * R;
      } else {
        const ax = rec[o + R_X0], az = rec[o + R_Z0], dx = rec[o + R_X1] - ax, dz = rec[o + R_Z1] - az, L = hyp(dx, dz) || 1;
        const tx = dx / L, tz = dz / L;
        let u = (x - ax) * tx + (z - az) * tz, v = 0;
        // (onto the V's bottom line: the one place inside it at every height)
        const lo = f & F_INFINITE ? -Infinity : f & F_JOIN_A ? 0 : Math.min(r, L / 2), hi = f & (F_INFINITE | F_RAY) ? Infinity : f & F_JOIN_B ? L : Math.max(L - r, L / 2);
        u = u < lo ? lo : u > hi ? hi : u; v = 0;
        wx = ax + tx * u - tz * v; wz = az + tz * u + tx * v;
      }
      const m = (wx - x) * (wx - x) + (wz - z) * (wz - z);
      // (only a body down at this kerf's depth came out of it: one in a hollow the other powers made is left alone)
      // (nor into a cut's shallow point: only where its bottom lies well under the ground)
      const gw = this._ground(wx, wz), fw = this._floorOf(i, wx, wz, gw, true, Infinity);
      if (m < best && y <= fw + 1 && fw < gw - 1.5) { best = m; px = wx - x; pz = wz - z; }
     }
     if (wide) { j = B_N; break; }                  // (every record seen once already)
    }
    if (best >= RESCUE * RESCUE) return 0;
    this.push[0] = px; this.push[1] = pz;
    return 1;
  }

  // The refined aim (3.7): the camera's ray over carved ground, folk, houses and trees. One object, made once.
  // The ground along the camera's ray (cuts included): the distance to it, and whether it was met (this._hit)
  // The Iaido Dash's aim (x, y, z into this._aq): within the slider's reach (at most IAIDO_REACH), and an aim at the
  // sky as far as that along its bearing. (Its own small call: in cast, this grew the frame's code past what the
  // engine optimises whole, and a number a frame was boxed.)
  _dashAim(ax, ay, az, player, value, miss) {
    const q = this._aq, reach = value < IAIDO_REACH ? value : IAIDO_REACH;
    const dx = ax - player.x, dz = az - player.z, d = hyp(dx, dz);
    q[0] = ax; q[1] = ay; q[2] = az;
    if (d > reach || (miss && d > 1)) { q[0] = player.x + dx / d * reach; q[2] = player.z + dz / d * reach; q[1] = this.floorAt(q[0], q[2], this._ground(q[0], q[2]), true); }
  }
  _march(cam, map) {
    const ox = cam.x, oy = cam.y, oz = cam.z, dx = cam.dx, dy = cam.dy, dz = cam.dz;
    // (out to 4 km on foot too: a realm-II cut aimed at a far mountain lands on it, review spec-2; about 90 tries)
    const reach = 4000, tries = 110, halve = 9;
    // (the march and the halving in one loop, so the ground is asked from one place in the code: two places, and the
    // engine at times inlines one only, and the other boxes its numbers every frame: review core-01)
    let t = (cam._d || 0) + 0.5, prev = t, step = 0.75, hit = false, lo = 0, hi = 0, k = -1;
    for (let i = 0; ; ) {
      if (k < 0 && (i >= tries || t >= reach)) break;
      const m = k < 0 ? t : (lo + hi) * 0.5, x = ox + dx * m, z = oz + dz * m;
      const under = oy + dy * m < this.floorAt(x, z, map.solidAt(x, z), true);
      if (k < 0) { if (under) { lo = prev; hi = t; k = 0; hit = true; } else { prev = t; t += step; step *= 1.07; i++; } }
      else { if (under) hi = m; else lo = m; if (++k >= halve) { t = hi; break; } }
    }
    this._hit = hit; this._tm[0] = hit ? t : Math.min(t, 160);      // (into a typed array: a number returned from a call that is not inlined is boxed)
  }
  // (in parts, each small, so that the engine inlines the ray tests into them: a call that is not inlined boxes every
  // number worked out for it. The nearest so far is this._tm[0], what it is this._what.)
  aimAt(cam, map, folk, plants) {
    const a = this._aim;
    this._march(cam, map); const hit = this._hit;
    this._what = 0;
    if (folk && folk.creatures) this._aimFolk(cam, folk.creatures);
    if (folk && folk.houses) this._aimHouses(cam, folk.houses);
    const P = map && map.plants;
    if (P && P.data && P.kinds) for (let ki = 0; ki < P.kinds.length; ki++) { const k = P.kinds[ki]; if (k.name === 'pine' || k.name === 'palm' || k.name === 'thorn' || k.name === 'douglas' || k.name === 'larch' || k.name === 'birch' || k.name === 'oak' || k.name === 'ponderosa' || k.name === 'leanpalm' || k.name === 'junglepalm' || k.name === 'broadleaf' || k.name === 'kapok') this._aimTrees(cam, map, P, k.chunks); }
    const best = this._tm[0], what = this._what;
    a.hit = hit || what > 0; a.dist = best; a.what = what;
    a.x = cam.x + cam.dx * best; a.y = cam.y + cam.dy * best; a.z = cam.z + cam.dz * best;
    return a;
  }
  // folk: upright capsules, feet to head, each kind its own height; a four-legged body as two uprights along its yaw,
  // nose and rump (review core-03)
  _aimFolk(cam, FC) {
    const T = this._tm, t0 = (cam._d || 0) + 0.3;
    for (let ci = 0; ci < FC.length; ci++) {
      const c = FC[ci];
      if (c.gone) continue;
      // (numbers only, never an object or undefined in the same expression: a mixed value boxes the number)
      const sc = c.scale || 1, person = c.kind <= 3, K = c.K, yw = c.yaw === undefined ? 0 : c.yaw;
      let kh = person ? 1.74 : 1.1; if (K !== undefined && K.h > 0) kh = K.h;
      const two = !person && kh >= 0.6, n = two ? 2 : 1, hl = two ? 0.45 * kh * sc : 0, fx = Math.sin(yw) * hl, fz = -Math.cos(yw) * hl;
      const rad = (two ? Math.max(0.2, 0.28 * kh) : person ? 0.3 : Math.max(0.15, 0.4 * kh)) * sc;
      for (let q = 0; q < n; q++) {
        const sgn = q === 0 ? 1 : -1, top = c.y + kh * sc * (q === 0 ? 1 : 0.8), best = T[0];
        this._rayCyl(cam.x, cam.y, cam.z, cam.dx, cam.dy, cam.dz, c.x + fx * sgn, c.z + fz * sgn, rad, c.y, top, t0, best);
        if (T[1] < best) { T[0] = T[1]; this._what = 1; }
      }
    }
  }
  // houses: boxes turned by their yaw, walls and roof; fallen ones are rubble, as the sight skips them (review core-04)
  _aimHouses(cam, FH) {
    const T = this._tm, t0 = (cam._d || 0) + 0.3;
    for (let hi = 0; hi < FH.length; hi++) {
      const h = FH[hi];
      if (h.cut || h.damage > 0.7) continue;
      const best = T[0];
      this._rayBox(cam.x, cam.y, cam.z, cam.dx, cam.dy, cam.dz, h, t0, best);
      if (T[1] < best) { T[0] = T[1]; this._what = 2; }
    }
  }
  // trees: trunk capsules, from the chunks of one kind near the ray's ground track
  _aimTrees(cam, map, P, C) {
    const T = this._tm, t0 = (cam._d || 0) + 0.3, ox = cam.x, oz = cam.z, ch = P.chunk || 64, data = P.data;
    const ex = ox + cam.dx * T[0], ez = oz + cam.dz * T[0], sx = ex - ox, sz = ez - oz, l2 = sx * sx + sz * sz || 1;
    for (let n = 0; n < C.length; n += 4) {
      const cx = C[n + 2], cz = C[n + 3];
      const tt = Math.max(0, Math.min(1, ((cx - ox) * sx + (cz - oz) * sz) / l2)), qx = ox + sx * tt - cx, qz = oz + sz * tt - cz;
      if (qx * qx + qz * qz > ch * ch * 0.6) continue;
      for (let m = C[n], e = C[n] + C[n + 1]; m < e; m++) {
        const sz2 = data[m * 4 + 2]; if (!(sz2 > 0)) continue;
        const x = data[m * 4], z = data[m * 4 + 1], g = map.solidAt(x, z), best = T[0];
        this._rayCyl(ox, cam.y, oz, cam.dx, cam.dy, cam.dz, x, z, Math.max(0.12 * sz2, 0.15), g, g + 6 * sz2, t0, best);
        if (T[1] < best) { T[0] = T[1]; this._what = 3; }
      }
    }
  }
  // The first t in [t0, t1) where a ray meets an upright cylinder (axis at x, z, from y0 to y1), or Infinity, into this._tm[1]
  // (a number returned from a call that is not inlined is boxed: the result goes into a typed array)
  _rayCyl(ox, oy, oz, dx, dy, dz, cx, cz, r, y0, y1, t0, t1) {
    const T = this._tm; T[1] = Infinity;
    const px = ox - cx, pz = oz - cz, A = dx * dx + dz * dz, B = px * dx + pz * dz, C = px * px + pz * pz - r * r;
    if (A < 1e-9) return;
    const D = B * B - A * C; if (D < 0) return;
    const s = Math.sqrt(D), ta = (-B - s) / A, tb = (-B + s) / A;
    // the side, then the top cap
    if (ta >= t0 && ta < t1) { const y = oy + dy * ta; if (y >= y0 && y <= y1) { T[1] = ta; return; } }
    if (Math.abs(dy) > 1e-6) { const tc = (y1 - oy) / dy; if (tc >= t0 && tc < t1) { const x = px + dx * tc, z = pz + dz * tc; if (x * x + z * z <= r * r) { T[1] = tc; return; } } }
    if (ta < t0 && tb >= t0) { const y = oy + dy * t0; if (y >= y0 && y <= y1) { T[1] = t0; return; } }
    return;
  }
  // one slab of a ray-box test, narrowing this._lo .. this._hi (no closure: no garbage)
  _slab(p, d, a, b) {
    if (Math.abs(d) < 1e-9) return p >= a && p <= b;
    let u0 = (a - p) / d, u1 = (b - p) / d; if (u0 > u1) { const t = u0; u0 = u1; u1 = t; }
    if (u0 > this._lo) this._lo = u0; if (u1 < this._hi) this._hi = u1; return this._lo <= this._hi;
  }
  _rayBox(ox, oy, oz, dx, dy, dz, h, t0, t1) {
    this._tm[1] = Infinity;
    const c = Math.cos(h.yaw || 0), s = Math.sin(h.yaw || 0);
    // into the house's own frame (x along its width, z its depth)
    const px = ox - h.x, pz = oz - h.z, lx = px * c + pz * s, lz = -px * s + pz * c, ldx = dx * c + dz * s, ldz = -dx * s + dz * c;
    // (a house coming down is lower: smoothstep(0.5, 1, damage) written out, a call would box its number)
    let dm = 0; const hd0 = h.damage; if (hd0 > 0.5) dm = hd0 >= 1 ? 1 : (hd0 - 0.5) * 2;
    const low = 1 - 0.7 * dm * dm * (3 - 2 * dm);
    const hw = (h.w || 4) / 2, hd = (h.d || 4) / 2, y0 = (h.y || 0) - 0.5, y1 = (h.y || 0) + (h.hh || 3) * 1.6 * low;
    this._lo = t0; this._hi = t1;
    if (!this._slab(lx, ldx, -hw, hw) || !this._slab(lz, ldz, -hd, hd) || !this._slab(oy, dy, y0, y1)) return;
    this._tm[1] = this._lo;
  }

  // The time where (x, z) is, half-planes included: one object, used again by the next call
  timeAt(x, z) { return timeInto(this.powers && this.powers.b, x, z, this._t); }
  // Does any of this frame's E_CUT or E_THING events cut a thing standing there?
  cuts(x, y0, y1, z, r) {
    for (let k = 0; k < this.nEvents; k++) { const t = this.events[k * EV + V_TYPE]; if ((t === E_CUT || t === E_THING) && eventHits(this.events, k, x, y0, y1, z, r)) return true; }
    return false;
  }
}
