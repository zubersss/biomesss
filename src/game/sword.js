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
export const SWING_NONE = 0, SWING_CHOP = 1, SWING_SWEEP = 2, SWING_THRUST = 3, SWING_DASH = 4, SWING_SHEATHE = 5,
  SWING_GUARD = 6, SWING_GUIDE = 7, SWING_FLOAT = 8, SWING_TEAR = 9, SWING_STILL = 10;
export const ABILITY_NAMES = [
  ['One Line', 'Crescent', 'Flying Sword', 'Iaido Dash', 'Sword Ward'],
  ['Heaven Splitter', 'Mountain Leveller', 'Ten-Thousand Swords', 'Space Cut', 'Time Cut']];

// The size slider for each ability: what it sets, from lo to hi metres (each step multiplies), the whole map from
// SWORD_WHOLE up where `whole`, and the default.
export const SWORD_WHOLE = 0.95;
export const SLIDERS = [
  [{ what: 'depth', lo: 2, hi: 40, def: 12 }, { what: 'radius', lo: 2, hi: 30, def: 8 }, { what: 'depth', lo: 2, hi: 40, def: 6 },
   { what: 'dash', lo: 6, hi: 40, def: 20 }, { what: 'radius', lo: 3, hi: 12, def: 6 }],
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

// ---- The stand-in (only on the branches of sword-ground, sword-show and sword-things, until sword-core lands; then
// sword-core's src/game/sword.js replaces this whole file). The fields are the interface (sword-common.txt).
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
  }
  tick() { if (this.warm > 0) this.warm--; this.nEvents = 0; this.nFx = 0; }
  cast() { return ''; }
  mark() {}
  shift() {}
  reset() {}
  floorAt(x, z, ground) { return ground; }
  pushOut() { return 0; }
  aimAt(cam) { return cam.aim; }
  timeAt() { return this._t; }
  cuts() { return false; }
}

