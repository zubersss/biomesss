// The fifteen powers. The player chooses three things: which power, how big an area (from a few metres up to 50 m;
// the wind's up to the whole map), and which way it is sent (by sliding the thumb on the cast pad; none if the
// thumb stays put).
// A power only writes "brushes": places where the simulation is pushed (wind), heated (fire), given water, has
// its gravity changed, or is frozen. What happens next is up to the fields.
//
//            thumb stays put                         thumb slides: sent that way                      tap
//   Wind     a whirl round the middle of the area    a stream that way, driven up to a storm          a gust
//   Fire     heat that grows (melts, boils, bakes)   the same, with a draft that drives it that way   a flash of flame
//   Water    pours down over the area (wide: rain)   what pours is sent that way as a surge           a burst
//   Gravity  everything drawn to the middle, lifted  up: lifts   down: crushes   sideways: pulls      a slam
//   Ice      ice grows over the area, deep cold      a wall of ice thrown up that way                 a burst of ice
//   Lightning a storm: rain, and bolts strike in it   bolts strike one after another that way          one bolt
//   Earth    the ground quakes: slopes give way      a ridge of rock rises that way                   a chasm opens
//   Lava     magma wells up and flows                lava wells up and is driven that way             a lava bomb
//   Growth   everything grows back, even burnt trees growth runs out that way                         a burst of bloom
//   Snow     heavy snow falls over the area          a blizzard: snow driven that way, drifts         a burst of snow
//   Sand     sand pours down: a dune grows           a sandblast: sand driven that way                a burst of sand
//   Geyser   boiling water bursts up from the ground the jet leans that way                           one spout
//   Meteor   a shower of small meteors               one comes in low that way and ploughs a trench   one meteor
//   Mist     a cloud settles on the ground           a fog bank drifts that way                       a puff of mist
//   Shockwave rings of force, one after another      a cone of force that way                         one ring of force
//
// How much of the power is used: slid, it is how far the thumb has slid (just past the still zone: so little that
// things barely stir, fire only smokes, water trickles; at the rim: all of it). Not slid, it builds up while held,
// over a couple of seconds. The meter round the pad shows it. On the pad, up is away from the eye; for gravity up is up.
// - A wind let go keeps blowing for a few seconds and dies away, so a second wind can be sent against it.
// - Crushing reaches 50 m at most.
// - A gather held on the smallest area (under 5 m) for a couple of seconds collapses into a black hole: for some
//   seconds it draws in everything in a wide reach and swallows it, then it is gone and a wide hole is left.
// A brush is 12 numbers: x, z, radius, kind (the power + 1) | dir x, dir z, strength, mode | start x, z (of a
// stroke), height, and a last one: how strongly the power shows itself 0..1 (gravity sent one way: up -1 .. down
// +1; ice: how high it may grow, m; earth's ridge: how high it rises, m; a shockwave: 0 a full ring, else the
// cosine of the cone's half angle). A shockwave's mode is the radius its ring has reached (m).
import { clamp } from '../core/math.js';

export const WIND = 0, FIRE = 1, WATER = 2, GRAVITY = 3, ICE = 4, LIGHTNING = 5, EARTH = 6, LAVA = 7, GROWTH = 8, SNOW = 9, SAND = 10, GEYSER = 11, METEOR = 12, MIST = 13, SHOCK = 14;
export const NAMES = ['Wind', 'Fire', 'Water', 'Gravity', 'Ice', 'Lightning', 'Earth', 'Lava', 'Growth', 'Snow', 'Sand', 'Geyser', 'Meteor', 'Mist', 'Shockwave'];
const TAP_MS = 240;          // released sooner than this: a tap
const GROW_S = 2.2;          // seconds for a held power to reach full strength
const REACH = 150;           // how far the aim may be from the player, m
const R_MIN = 4, R_MAX = 1500;
export const LIMIT = 50;     // every power but the wind reaches 50 m at most: the whole slider runs from 4 m to that
export const WHOLE = 0.95;   // from here up on the size slider: the whole map (the wind only)
export const CRUSH_REACH = 50;        // crushing does nothing further out than this, m
const HOLE = { under: 5.2, after: 2.2, life: 7.5, reach: 46, deep: 7 };   // the black hole: area under (m), held for (s), lasts (s), pulls from (m), leaves a hole (m deep)

// Radius in metres for a place on the size slider (0..1) and a power: each step along it multiplies the size.
// The wind goes from 4 m to the whole map; every other power from 4 m to 50 m.
export function radiusOf(area, power = 0) { return power === 0 ? R_MIN * Math.pow(R_MAX / R_MIN, clamp(area / WHOLE, 0, 1)) : R_MIN * Math.pow(LIMIT / R_MIN, clamp(area, 0, 1)); }
export function sizeLabel(area, power = 0) { if (power === 0 && area >= WHOLE) return 'whole map'; const r = radiusOf(area, power); return r < 10 ? r.toFixed(0) + ' m' : r < 100 ? Math.round(r / 5) * 5 + ' m' : Math.round(r / 50) * 50 + ' m'; }

const PULSE_SLOTS = [1, 2, 3, 4, 5, 6, 7];      // brush slots for taps, strikes, impacts and winds let go (slot 0 is the held power)
const STRIKE_S = 0.2;                            // how long a lightning strike heats the ground, s
const FALL_S = 1.25;                             // how long a meteor is seen falling before it strikes, s
const RING_SPEED = 42;                           // how fast a shockwave's ring runs out, m/s
const rnd = () => Math.random();

export class Powers {
  constructor(brushes) {
    this.b = brushes;                         // Float32Array(8 * 12), read by the simulation
    // brush slots 1..7: taps, strikes, impacts and winds let go, ringing on. args: x, z, r, kind, dx, dz, s, mode, y, last, x0, z0
    this.pulses = PULSE_SLOTS.map(slot => ({ slot, t: 0, T: 1, grow: 0, keep: false, args: new Float32Array(12) }));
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
    // what is drawn of the new powers: bolts (x, y, z, age 0..1; age 0: none), meteors in flight (x, y, z of where
    // they strike, how far through their fall 0..1 | dir x, z they come from, size (m), 0: none), fog banks
    // (x, z, radius, how thick 0..1), and the flash of the last bolt 0..1
    this.bolts = new Float32Array(16); this.meteors = new Float32Array(32); this.fogs = new Float32Array(16); this.flash = 0;
    this._bolts = []; this._meteors = []; this._fogs = [];
    this.thunder = [];                        // bolts that struck this frame (the game plays thunder for them): { x, z, power }
    this.impacts = [];                        // meteors that struck this frame: { x, z, size }
    this._next = 0;                           // seconds until the next strike or meteor of a held storm or shower
    this._chain = null;                       // bolts striking one after another along a line
    this.map = null;                          // the map, for where a bolt strikes (the highest thing near)
  }
  setMap(map) { this.map = map; }
  reset() {
    this.b.fill(0); for (const p of this.pulses) p.t = 0; this.active = -1; this.charge = 0; this.hole.on = false; this.hole.charge = 0; this.hole.pull = 0;
    this._bolts.length = 0; this._meteors.length = 0; this._fogs.length = 0; this._chain = null; this._held = null; this.flash = 0;
    this.bolts.fill(0); this.meteors.fill(0); this.fogs.fill(0);
  }

  _set(slot, x, z, r, kind, dx, dz, s, mode, x0, z0, y, last) {
    const b = this.b, k = slot * 12;
    b[k] = x; b[k + 1] = z; b[k + 2] = r; b[k + 3] = kind; b[k + 4] = dx; b[k + 5] = dz; b[k + 6] = s; b[k + 7] = mode; b[k + 8] = x0; b[k + 9] = z0; b[k + 10] = y; b[k + 11] = last;
  }
  _clear(slot) { this.b[slot * 12 + 3] = 0; this.b[slot * 12 + 6] = 0; }
  // A pulse rings on for `seconds`, its strength fading over the second half (keep: it does not fade); grow: its
  // mode grows this much a second (a shockwave's ring). x0, z0: where a stroke starts (none: a round area).
  _pulse(seconds, x, z, r, kind, dx, dz, s, mode, y, last, x0, z0, grow = 0, keep = false) {
    let p = this.pulses[0]; for (const q of this.pulses) if (q.t < p.t) p = q;
    p.t = seconds; p.T = seconds; p.grow = grow; p.keep = keep;
    const a = p.args; a[0] = x; a[1] = z; a[2] = r; a[3] = kind; a[4] = dx; a[5] = dz; a[6] = s; a[7] = mode; a[8] = y; a[9] = last;
    a[10] = x0 === undefined ? x : x0; a[11] = z0 === undefined ? z : z0;
    return p;
  }
  _height(x, z) { return this.map ? this.map.solidAt(x, z) : 0; }

  // ---- lightning: a bolt strikes the highest thing near where it is aimed (a crown, a crest, a rock)
  _strike(x, z, power, look = 6) {
    let bx = x, bz = z, best = -1e9;
    if (this.map && look > 0) {
      const m = this.map, n = m.n;
      for (let k = 0; k < 7; k++) {
        const a = rnd() * 6.2832, d = k ? Math.sqrt(rnd()) * look : 0, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        const i = Math.max(0, Math.min(n - 1, Math.floor(px / m.cell))), j = Math.max(0, Math.min(n - 1, Math.floor(pz / m.cell)));
        const h = m.solidAt(px, pz) + 9 * m.soil[(j * n + i) * 4 + 3] - d * 0.35;
        if (h > best) { best = h; bx = px; bz = pz; }
      }
    }
    const y = this._height(bx, bz);
    this._pulse(STRIKE_S, bx, bz, 2.2 + 2.6 * power, 6, 0, 0, power, 0, y, 1);
    this._bolts.push({ x: bx, y, z: bz, age: 0 });
    if (this._bolts.length > 4) this._bolts.shift();
    this.flash = Math.max(this.flash, 0.4 + 0.6 * power);
    this.thunder.push({ x: bx, z: bz, power });
  }
  // ---- meteors: seen falling for a moment, then they strike. from: the way they come from (x, z); low: a
  // grazing one that ploughs a trench toward where it was aimed
  _meteor(x, z, size, power, fromX, fromZ, low = false) {
    this._meteors.push({ x, z, y: this._height(x, z), t: 0, size, power, fx: fromX, fz: fromZ, low });
    if (this._meteors.length > 4) this._meteors.shift();
  }
  _impact(m) {
    const len = m.low ? m.size * 3.2 : 0, x0 = m.x + m.fx * len, z0 = m.z + m.fz * len;
    // the crater (a stroke for a grazing one), and the ring of force it sends out
    this._pulse(0.45, m.x, m.z, m.size, 13, -m.fx, -m.fz, m.power, m.low ? 1 : 0, m.y, 1, x0, z0);
    this._pulse(Math.min(1.6, m.size * 3.5 / RING_SPEED + 0.25), m.x, m.z, m.size * 3.5, 15, 0, 0, m.power * 0.8, 0, m.y, 0, undefined, undefined, RING_SPEED);
    this.impacts.push({ x: m.x, z: m.z, size: m.size });
    this.flash = Math.max(this.flash, 0.25 * m.power);
  }

  // input: { sel: 0..14, area: 0..1, cast: { down, pressed, released, heldMs, dx, dy, hasDir, mag, peak } }   (dx right, dy up on the pad)
  // aim: { x, y, z } where the middle of the picture meets the ground. camYaw: the way the camera looks.
  update(dt, input, player, aim, camYaw, mapSize) {
    const c = input.cast, sel = input.sel, area = input.area;
    const pw = this.active >= 0 && !c.pressed ? this.active : sel;           // the power the size is for
    const whole = pw === WIND && area >= WHOLE;
    // the middle of the area: the aim, kept within reach; the whole map has its middle in the middle
    let ax = aim.x, az = aim.z; const ay = aim.y;
    const ddx = ax - player.x, ddz = az - player.z, dist = Math.hypot(ddx, ddz);
    if (dist > REACH) { ax = player.x + ddx / dist * REACH; az = player.z + ddz / dist * REACH; }
    const R = whole ? 1e5 : radiusOf(area, pw), Rs = whole ? R_MAX : R;           // Rs: the size that strengths are scaled by
    const mx = whole ? mapSize / 2 : ax, mz = whole ? mapSize / 2 : az;
    // which way: the pad's slide turned to the way the camera looks
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    let dx = sin, dz = -cos;                                                   // away from the eye, if no way is given
    const hasDir = !!c.hasDir;
    if (hasDir) { const wx = c.dx * cos + c.dy * sin, wz = c.dx * sin - c.dy * cos, l = Math.hypot(wx, wz) || 1; dx = wx / l; dz = wz / l; }
    let hint = '', ringR = whole ? 0 : R;
    const hole = this.hole;
    this.tapped = -1; this.sky.rain = 0; this.shake = 0; hole.born = false;
    this.thunder.length = 0; this.impacts.length = 0;
    let gathering = false;

    if (c.pressed) { this.active = sel; this.charge = 0; this.casts++; this._next = 0.15; }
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
          const l = Math.hypot(c.dx, c.dy) || 1, px = c.dx / l, py = c.dy / l;
          const crush = py < 0 && Math.abs(py) >= Math.abs(px);
          this.form = Math.abs(py) >= Math.abs(px) ? (py > 0 ? 'Lift' : 'Crush') : 'Pull';
          if (crush) this.shake = clamp(1 - Math.hypot(ax - player.x, az - player.z) / (R + 30), 0, 1) * s;
          this._set(0, crush ? ax : mx, crush ? az : mz, R, 4, cos * px * 26 * s, sin * px * 26 * s, (py > 0 ? 3.0 : 5.5) * s, 3, mx, mz, ay, -py);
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
          const len = Math.min(R * 3, LIMIT), wide = Math.max(2.5, R * 0.3);
          this.form = 'Ice wall'; this._set(0, mx + dx * len, mz + dz * len, wide, 5, dx, dz, grow * 1.6, ch, mx, mz, ay, clamp(R * 0.6, 2.5, 12) * tall);
        } else { this.form = 'Freeze'; this._set(0, mx, mz, R, 5, 0, 0, grow, ch, mx, mz, ay, clamp(R * 0.45, 1.2, 9) * tall); }
      } else if (i === LIGHTNING) {
        this._clear(0);
        if (hasDir) {
          // bolts strike one after another along the way it is sent, each a few metres on
          this.form = 'Chain lightning';
          if (!this._chain) this._chain = { x: mx, z: mz, d: 0, wait: 0 };
          const ch2 = this._chain; ch2.wait -= dt;
          if (ch2.wait <= 0 && ch2.d <= R * 2) { this._strike(ch2.x + dx * ch2.d, ch2.z + dz * ch2.d, 0.35 + 0.65 * ch, 2); ch2.d += 3 + 3 * ch; ch2.wait = 0.16 - 0.08 * ch; }
          if (ch2.d > R * 2) { ch2.d = 0; ch2.x = mx; ch2.z = mz; ch2.wait = 0.5; }
        } else {
          // a thunderstorm: rain over the area, and bolts strike in it, more often the stronger it is
          this.form = 'Thunderstorm';
          this.sky.rain = 0.25 + 0.75 * ch; this.sky.rainX = mx; this.sky.rainZ = mz; this.sky.radius = Math.max(R, 12);
          this._next -= dt;
          if (this._next <= 0) { const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * R * 0.9; this._strike(mx + Math.cos(a) * d, mz + Math.sin(a) * d, 0.4 + 0.6 * ch); this._next = 2.4 - 2.0 * ch + rnd() * 0.5; }
        }
      } else if (i === EARTH) {
        if (hasDir) {
          // a ridge of rock rises from the aim the way it is sent
          const len = Math.min(R * 1.5, LIMIT), wide = Math.max(2.8, R * 0.16);
          this.form = 'Rock ridge'; this._set(0, mx + dx * len, mz + dz * len, wide, 7, dx, dz, 0.4 + 2.6 * ch, 1, mx, mz, ay, 1.5 + 10.5 * ch);
        } else {
          // the ground quakes: slopes give way, sand and snow run, cracks open, trees shake (and fall, at full strength)
          this.form = 'Quake'; this._set(0, mx, mz, R, 7, 0, 0, ch, 0, mx, mz, ay, show);
          this.shake = Math.max(this.shake, clamp(1 - Math.hypot(mx - player.x, mz - player.z) / (R + 20), 0, 1) * (0.25 + 0.75 * ch));
        }
      } else if (i === LAVA) {
        const rate = (0.03 + 0.55 * Math.pow(ch, 1.3)) * Math.min(1, Math.pow(6 / Math.max(Rs * 0.35, 1.5), 1.5));
        this.form = hasDir ? 'Lava flow' : 'Magma';
        this._set(0, mx, mz, Math.max(1.5, R * 0.35), 8, hasDir ? dx : 0, hasDir ? dz : 0, rate, hasDir ? 1 : 0, mx, mz, ay, show);
      } else if (i === GROWTH) {
        if (hasDir) { const len = Math.min(R * 2, LIMIT); this.form = 'Wild growth'; this._set(0, mx + dx * len, mz + dz * len, Math.max(2, R * 0.35), 9, dx, dz, 0.1 + 0.9 * ch, 1, mx, mz, ay, show); }
        else { this.form = 'Bloom'; this._set(0, mx, mz, R, 9, 0, 0, 0.1 + 0.9 * ch, 0, mx, mz, ay, show); }
      } else if (i === SNOW || i === SAND) {
        // falling from the sky over the area (m a second); sent one way it is a blizzard or a sandblast: carried on a
        // wind that way, it lands down wind in drifts
        const rate = (0.002 + 0.05 * ch * ch) * Math.min(1, Math.sqrt(12 / Rs));
        const snow = i === SNOW;
        this.form = hasDir ? (snow ? 'Blizzard' : 'Sandblast') : (snow ? 'Snowfall' : 'Sandfall');
        this._set(0, mx, mz, R, snow ? 10 : 11, hasDir ? dx : 0, hasDir ? dz : 0, rate, hasDir ? 1 : 0, mx, mz, ay, show);
      } else if (i === GEYSER) {
        // boiling water bursts up from a vent at the aim; it falls round it (sent one way, it falls that way)
        const height = 6 + 30 * ch, land = hasDir ? Math.min(height * 0.7, LIMIT) : 0;
        this.form = hasDir ? 'Leaning geyser' : 'Geyser';
        this._set(0, mx + dx * land, mz + dz * land, Math.max(2, Math.min(R * 0.5, 3 + height * 0.25)), 12, hasDir ? dx : 0, hasDir ? dz : 0, 0.06 + 0.9 * ch, hasDir ? 1 : 0, mx, mz, ay, height);
      } else if (i === METEOR) {
        this._clear(0);
        this._next -= dt;
        if (hasDir) {
          // one meteor coming in low the way it is sent, ploughing a trench that ends where it is aimed
          this.form = 'Grazing meteor';
          if (this._next <= 0) { this._meteor(mx, mz, Math.max(2, R * 0.35) * (0.5 + 0.5 * ch), 0.5 + 0.5 * ch, -dx, -dz, true); this._next = 99; }
        } else {
          // a shower: small meteors strike all over the area, more and bigger the stronger it is
          this.form = 'Meteor shower';
          if (this._next <= 0) { const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * R * 0.9; this._meteor(mx + Math.cos(a) * d, mz + Math.sin(a) * d, 1.2 + 2.8 * ch * (0.5 + rnd()), 0.4 + 0.5 * ch, sin, -cos); this._next = 1.1 - 0.8 * ch + rnd() * 0.3; }
        }
      } else if (i === MIST) {
        this._clear(0);
        // a cloud settles over the area; it stays when let go and thins away; sent one way it drifts that way
        let f = this._held; if (!f || !this._fogs.includes(f)) { f = this._held = { x: mx, z: mz, r: R, d: 0, vx: 0, vz: 0, life: 30, T: 30 }; this._fogs.push(f); if (this._fogs.length > 4) this._fogs.shift(); }
        f.x += (mx - f.x) * Math.min(1, dt * 2); f.z += (mz - f.z) * Math.min(1, dt * 2); f.r = R;
        f.d += (0.3 + 0.7 * ch - f.d) * Math.min(1, dt * 0.9); f.life = f.T;
        f.vx = hasDir ? dx * (1.5 + 4 * ch) : 0; f.vz = hasDir ? dz * (1.5 + 4 * ch) : 0;
        this.form = hasDir ? 'Fog bank' : 'Mist';
      } else {
        // shockwaves: held, a ring of force goes out every second or so; sent one way, a cone of force that way
        this._clear(0);
        this._next -= dt;
        this.form = hasDir ? 'Shock cone' : 'Shockwaves';
        if (this._next <= 0) {
          this._pulse(R / RING_SPEED + 0.25, mx, mz, R, 15, dx, dz, 0.3 + 0.7 * ch, 0, ay, hasDir ? 0.8 : 0, undefined, undefined, RING_SPEED);
          this.shake = Math.max(this.shake, 0.3 * ch);
          this._next = hasDir ? 0.7 : 1.3;
        }
      }
      hint = this.form;
    }
    if (!gathering) hole.charge = 0;
    if (c.released && i >= 0) {
      this._clear(0);
      if (i === MIST && this._held) { this._held.T = this._held.life = 25; this._held = null; }
      this._chain = null;
      if (c.heldMs <= TAP_MS) {
        // the quick form. A plain tap is all of it; a flick is as much of it as the flick was long (a short one: a puff)
        const f = hasDir ? 0.12 + 0.88 * clamp(c.peak === undefined ? 1 : c.peak, 0, 1) : 1;
        if (i === WIND) { this._pulse(0.5, mx, mz, R, 1, dx, dz, 55 * f, 0, ay, 1); hint = 'Gust'; }
        else if (i === FIRE) { this._pulse(0.45, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, 9000 * f * f * Math.min(1, Math.sqrt(12 / Rs)), 0, ay, f); hint = 'Flame'; }
        else if (i === WATER) { this._pulse(0.6, mx, mz, R, 3, hasDir ? dx : 0, hasDir ? dz : 0, 2.5 * f * Math.min(1, Math.pow(10 / Rs, 1.5)), 0, ay, 1); hint = 'Burst'; }
        else if (i === GRAVITY) { const rr = Math.min(R, CRUSH_REACH); this._pulse(1.1, ax, az, rr, 4, 0, 0, 5.5 * f, 1, ay, 0); hint = 'Slam'; this.shake = clamp(1 - Math.hypot(ax - player.x, az - player.z) / (rr + 30), 0, 1) * f; }
        else if (i === ICE) { this._pulse(0.6, mx, mz, R, 5, 0, 0, 3.0 * f * Math.min(1, Math.sqrt(12 / Rs)), f, ay, clamp(R * 0.45, 1.2, 9)); hint = 'Ice burst'; }
        else if (i === LIGHTNING) { this._strike(mx, mz, 0.3 + 0.7 * f, Math.min(R, 8)); hint = 'Bolt'; }
        else if (i === EARTH) {
          // a chasm opens across the aim, along the way the camera looks (or the way it was flicked)
          const len = Math.min(R * 1.6, LIMIT) * (0.4 + 0.6 * f);
          this._pulse(1.4, mx + dx * len * 0.5, mz + dz * len * 0.5, Math.max(2.6, R * 0.09), 7, dx, dz, 1.5 + 2.5 * f, 2, ay, 3 + 9 * f, mx - dx * len * 0.5, mz - dz * len * 0.5, 0, true);
          this.shake = Math.max(this.shake, clamp(1 - Math.hypot(mx - player.x, mz - player.z) / (len + 20), 0, 1) * 0.7 * f); hint = 'Chasm';
        }
        else if (i === LAVA) { this._pulse(0.5, mx, mz, Math.max(1.5, Math.min(R * 0.3, 5)), 8, 0, 0, 1.2 * f, 2, ay, 1); hint = 'Lava bomb'; }
        else if (i === GROWTH) { this._pulse(0.7, mx, mz, R, 9, 0, 0, f, 2, ay, 1); hint = 'Burst of bloom'; }
        else if (i === SNOW || i === SAND) { this._pulse(0.7, mx, mz, Math.max(2, R * 0.5), i === SNOW ? 10 : 11, 0, 0, 0.12 * f * Math.min(1, Math.sqrt(12 / Rs)), 2, ay, 1); hint = i === SNOW ? 'Snow burst' : 'Sand burst'; }
        else if (i === GEYSER) { this._pulse(1.4, mx, mz, Math.max(2, Math.min(R * 0.5, 8)), 12, 0, 0, 1.0 * f, 2, ay, 8 + 26 * f, mx, mz, 0, true); hint = 'Spout'; }
        else if (i === METEOR) { this._meteor(mx, mz, Math.max(2, R * 0.55) * (0.5 + 0.5 * f), 0.5 + 0.5 * f, sin, -cos); hint = 'Meteor'; }
        else if (i === MIST) { const fg = { x: mx, z: mz, r: Math.max(4, R * 0.7), d: 0.75 * f, vx: hasDir ? dx * 3 : 0, vz: hasDir ? dz * 3 : 0, life: 10, T: 10 }; this._fogs.push(fg); if (this._fogs.length > 4) this._fogs.shift(); hint = 'Puff of mist'; }
        else { this._pulse(R / RING_SPEED + 0.25, mx, mz, R, 15, dx, dz, f, 0, ay, hasDir ? 0.8 : 0, undefined, undefined, RING_SPEED); hint = 'Shockwave'; this.shake = Math.max(this.shake, 0.35 * f); }
        this.tapped = i;
      } else if (i === WIND && this.charge > 0.15) {
        // a wind let go blows on for a few seconds, dying away: time to send another against it
        if (this.form === 'Wind') this._pulse(8.0, mx, mz, R, 1, dx, dz, (3 + 42 * this.charge) * 0.9, 0, ay, 0.7);
        else this._pulse(6.0, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, (6 + 44 * this.charge) * 0.9, 1, ay, 0.7);
      }
      this.active = -1; this.charge = 0;
    }
    // taps, strikes, impacts and winds let go ring on and fade
    for (const p of this.pulses) {
      if (p.t > 0) {
        const a = p.args, env = p.keep ? 1 : Math.min(1, p.t / (p.T * 0.5));
        a[7] += p.grow * dt;
        this._set(p.slot, a[0], a[1], a[2], a[3], a[4], a[5], a[6] * env, a[7], a[10], a[11], a[8], a[9]); p.t -= dt;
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
        const d = Math.hypot(b[o] - b[q], b[o + 1] - b[q + 1]) / Math.max(b[q + 2], 0.01), f = 1 - clamp((d - 0.5) / 0.5, 0, 1);
        wx += b[q + 4] * b[q + 6] * f; wz += b[q + 5] * b[q + 6] * f;
      }
      const w = Math.hypot(wx, wz);
      if (w <= 0) continue;
      b[o + 6] *= 1 - clamp(w / (b[o + 6] * 1.1), 0, 0.85);
      const p = this.pulses.find(q => q.slot === k); if (p && p.t > 0) { p.args[0] += wx * dt * 0.6; p.args[1] += wz * dt * 0.6; }
    }
    // the black hole runs its course whatever the thumbs do: it opens, draws everything in, and is gone in a flash
    if (hole.on) {
      hole.age += dt;
      const a = hole.age, L = HOLE.life;
      hole.pull = clamp(a / 0.8, 0, 1) * clamp((L - a) / 0.35, 0, 1);
      hole.flash = clamp(1 - (L - a) / 0.5, 0, 1);
      hole.eventR = 0.6 + 1.9 * clamp(a / 2.5, 0, 1);
      this.shake = Math.max(this.shake, clamp(1 - Math.hypot(hole.x - player.x, hole.z - player.z) / (HOLE.reach * 1.5), 0, 1) * (0.5 + 0.5 * hole.flash) * hole.pull);
      if (a >= L) { hole.on = false; hole.pull = 0; hole.flash = 0; }
      if (!hint) hint = 'Black hole';
    }
    // bolts fade fast; meteors fall and strike; fog banks drift and thin away
    for (const bt of this._bolts) bt.age += dt / 0.3;
    while (this._bolts.length && this._bolts[0].age >= 1) this._bolts.shift();
    this.bolts.fill(0); this._bolts.forEach((bt, k) => this.bolts.set([bt.x, bt.y, bt.z, Math.max(bt.age, 0.001)], k * 4));
    this.flash = Math.max(0, this.flash - dt * 4);
    for (const m of this._meteors) {
      m.t += dt / FALL_S;
      if (m.t >= 1 && !m.done) { m.done = true; this._impact(m); this.shake = Math.max(this.shake, clamp(1 - Math.hypot(m.x - player.x, m.z - player.z) / (m.size * 8 + 20), 0, 1) * Math.min(1, m.size / 8)); }
    }
    this._meteors = this._meteors.filter(m => !m.done);
    this.meteors.fill(0); this._meteors.forEach((m, k) => { this.meteors.set([m.x, m.y, m.z, Math.max(m.t, 0.001), m.fx, m.fz, m.size, m.low ? 1 : 0], k * 8); });
    for (const f of this._fogs) {
      if (f !== this._held) { f.life -= dt; f.x += f.vx * dt; f.z += f.vz * dt; f.r += dt * 0.4; }
    }
    this._fogs = this._fogs.filter(f => f === this._held || f.life > 0);
    this.fogs.fill(0); this._fogs.forEach((f, k) => this.fogs.set([f.x, f.z, f.r, f === this._held ? f.d : f.d * Math.min(1, f.life / (f.T * 0.6))], k * 4));
    // the mark on the ground: always there faintly for the chosen power, bright while it is cast
    const m = this.reticle;
    m.x = ax; m.z = az; m.r = ringR; m.kind = (i >= 0 ? i : sel) + 1;
    const showDir = hasDir && !((i >= 0 ? i : sel) === GRAVITY && Math.abs(c.dy) > Math.abs(c.dx));
    m.dx = dx; m.dz = dz; m.arrow = showDir ? clamp(R * 0.8, 2.5, 30) : 0;
    m.glow = i >= 0 && c.down ? 0.55 + 0.45 * this.charge : 0.2;
    this.hint = hint;
    return hint;
  }
}
