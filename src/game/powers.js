// The five powers. The player chooses three things: which power, how big an area (from a few metres to the whole
// map), and which way it is sent (by sliding the thumb on the cast pad; none if the thumb stays put).
// A power only writes "brushes": places where the simulation is pushed (wind), heated (fire), given water, has
// its gravity changed, or is frozen. What happens next is up to the fields.
//
//            thumb stays put                         thumb slides: sent that way                      tap
//   Wind     a whirl round the middle of the area    a stream that way, driven up to a storm          a gust
//   Fire     heat that grows (melts, boils, bakes)   the same, with a draft that drives it that way   a flash of flame
//   Water    pours down over the area (wide: rain)   what pours is sent that way as a surge           a burst
//   Gravity  everything drawn to the middle, lifted  up: lifts   down: crushes   sideways: pulls      a slam
//   Ice      ice grows over the area, deep cold      a wall of ice thrown up that way                 a burst of ice
//
// How much of the power is used: slid, it is how far the thumb has slid (just past the still zone: so little that
// things barely stir, fire only smokes, water trickles; at the rim: all of it). Not slid, it builds up while held,
// over a couple of seconds. The meter round the pad shows it. On the pad, up is away from the eye; for gravity up is up.
// - A wind let go keeps blowing for a few seconds and dies away, so a second wind can be sent against it.
// - Crushing reaches 50 m at most.
// - A gather held on the smallest area (under 5 m) for a couple of seconds collapses into a black hole: for some
//   seconds it draws in everything in a wide reach and swallows it, then it is gone and a wide hole is left.
// A brush is 12 numbers: x, z, radius, kind | dir x, dir z, strength, mode | start x, z (of a stroke), height,
// and a last one: how strongly the power shows itself 0..1 (gravity sent one way: up -1 .. down +1; ice: how
// high it may grow, m).
import { clamp } from '../core/math.js';

export const WIND = 0, FIRE = 1, WATER = 2, GRAVITY = 3, ICE = 4;
export const NAMES = ['Wind', 'Fire', 'Water', 'Gravity', 'Ice'];
const TAP_MS = 240;          // released sooner than this: a tap
const GROW_S = 2.2;          // seconds for a held power to reach full strength
const REACH = 150;           // how far the aim may be from the player, m
const R_MIN = 4, R_MAX = 1500;
export const WHOLE = 0.95;   // from here up on the size slider: the whole map
export const CRUSH_REACH = 50;        // crushing does nothing further out than this, m
const HOLE = { under: 5.2, after: 2.2, life: 7.5, reach: 46, deep: 7 };   // the black hole: area under (m), held for (s), lasts (s), pulls from (m), leaves a hole (m deep)

// Radius in metres for a place on the size slider (0..1): each step along it multiplies the size.
export function radiusOf(area) { return R_MIN * Math.pow(R_MAX / R_MIN, clamp(area / WHOLE, 0, 1)); }
export function sizeLabel(area) { if (area >= WHOLE) return 'whole map'; const r = radiusOf(area); return r < 10 ? r.toFixed(0) + ' m' : r < 100 ? Math.round(r / 5) * 5 + ' m' : Math.round(r / 50) * 50 + ' m'; }

export class Powers {
  constructor(brushes) {
    this.b = brushes;                         // Float32Array(8 * 12), read by the simulation
    this.pulses = [0, 1, 2].map(() => ({ t: 0, T: 1, args: new Float32Array(10) }));   // slots 4, 5, 6: taps and winds let go, ringing on
    this.active = -1;                         // the power being held, or -1
    this.charge = 0;                          // how far it has grown, 0..1
    this.tapped = -1;                         // a power tapped this frame, or -1
    this.form = ''; this.hint = '';
    this.casts = 0;
    this.sky = { rainX: 0, rainZ: 0, rain: 0 };
    // the mark on the ground: where, how wide, which power, which way, how brightly
    this.reticle = { x: 0, z: 0, r: 10, kind: 1, dx: 0, dz: 0, arrow: 0, glow: 0.2 };
    // the black hole: its place, how long it has lived; `pull` 0..1 is how hard it draws, `flash` its last moment
    this.hole = { on: false, x: 0, y: 0, z: 0, age: 0, charge: 0, pull: 0, flash: 0, eventR: 0, reach: HOLE.reach, deep: HOLE.deep, born: false };
    this.shake = 0;                           // how hard the ground is being shaken near the player, 0..1
  }
  reset() { this.b.fill(0); for (const p of this.pulses) p.t = 0; this.active = -1; this.charge = 0; this.hole.on = false; this.hole.charge = 0; this.hole.pull = 0; }

  _set(slot, x, z, r, kind, dx, dz, s, mode, x0, z0, y, last) {
    const b = this.b, k = slot * 12;
    b[k] = x; b[k + 1] = z; b[k + 2] = r; b[k + 3] = kind; b[k + 4] = dx; b[k + 5] = dz; b[k + 6] = s; b[k + 7] = mode; b[k + 8] = x0; b[k + 9] = z0; b[k + 10] = y; b[k + 11] = last;
  }
  _clear(slot) { this.b[slot * 12 + 3] = 0; this.b[slot * 12 + 6] = 0; }
  _pulse(seconds, x, z, r, kind, dx, dz, s, mode, y, last) {
    let p = this.pulses[0]; for (const q of this.pulses) if (q.t < p.t) p = q;
    p.t = seconds; p.T = seconds;
    const a = p.args; a[0] = x; a[1] = z; a[2] = r; a[3] = kind; a[4] = dx; a[5] = dz; a[6] = s; a[7] = mode; a[8] = y; a[9] = last;
  }

  // input: { sel: 0..4, area: 0..1, cast: { down, pressed, released, heldMs, dx, dy, hasDir } }   (dx right, dy up on the pad)
  // aim: { x, y, z } where the middle of the picture meets the ground. camYaw: the way the camera looks.
  update(dt, input, player, aim, camYaw, mapSize) {
    const c = input.cast, sel = input.sel, area = input.area;
    const whole = area >= WHOLE;
    // the middle of the area: the aim, kept within reach; the whole map has its middle in the middle
    let ax = aim.x, az = aim.z; const ay = aim.y;
    const ddx = ax - player.x, ddz = az - player.z, dist = Math.hypot(ddx, ddz);
    if (dist > REACH) { ax = player.x + ddx / dist * REACH; az = player.z + ddz / dist * REACH; }
    const R = whole ? 1e5 : radiusOf(area), Rs = whole ? R_MAX : R;           // Rs: the size that strengths are scaled by
    const mx = whole ? mapSize / 2 : ax, mz = whole ? mapSize / 2 : az;
    // which way: the pad's slide turned to the way the camera looks
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    let dx = sin, dz = -cos;                                                   // away from the eye, if no way is given
    const hasDir = !!c.hasDir;
    if (hasDir) { const wx = c.dx * cos + c.dy * sin, wz = c.dx * sin - c.dy * cos, l = Math.hypot(wx, wz) || 1; dx = wx / l; dz = wz / l; }
    let hint = '', ringR = whole ? 0 : R;
    const hole = this.hole;
    this.tapped = -1; this.sky.rain = 0; this.shake = 0; hole.born = false;
    let gathering = false;

    if (c.pressed) { this.active = sel; this.charge = 0; this.casts++; }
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
        this.form = Rs > 120 ? (hasDir ? 'Driving rain' : 'Rain') : hasDir ? 'Surge' : 'Pour';
        this._set(0, mx, mz, R, 3, hasDir ? dx : 0, hasDir ? dz : 0, rate, 0, mx, mz, ay, show);
      } else if (i === GRAVITY) {
        const s = ch;
        if (hasDir) {
          // up and down on the pad are up and down; left and right pull sideways as the camera sees it
          const l = Math.hypot(c.dx, c.dy) || 1, px = c.dx / l, py = c.dy / l;
          const crush = py < 0 && Math.abs(py) >= Math.abs(px);
          this.form = Math.abs(py) >= Math.abs(px) ? (py > 0 ? 'Lift' : 'Crush') : 'Pull';
          // crushing reaches 50 m at most, wherever the slider stands, and it is always where the aim is
          const rr = crush ? Math.min(R, CRUSH_REACH) : R;
          if (crush) { ringR = rr; this.shake = clamp(1 - Math.hypot(ax - player.x, az - player.z) / (rr + 30), 0, 1) * s; if (R > CRUSH_REACH) this.form = 'Crush (50 m at most)'; }
          this._set(0, crush ? ax : mx, crush ? az : mz, rr, 4, cos * px * 26 * s, sin * px * 26 * s, (py > 0 ? 3.0 : 5.5) * s, 3, mx, mz, ay, -py);
        } else if (hole.on) {
          this.form = 'Black hole'; this._clear(0);
        } else {
          this.form = 'Gather'; gathering = true;
          this._set(0, mx, mz, R, 4, 0, 0, 4 + 30 * ch, 2, mx, mz, ay, 0);
          // held on the smallest area it falls in on itself
          if (!whole && R <= HOLE.under) {
            hole.charge += dt;
            if (hole.charge > HOLE.after * 0.4) this.form = 'Gather: collapsing';
            if (hole.charge >= HOLE.after) { hole.on = true; hole.born = true; hole.age = 0; hole.x = mx; hole.z = mz; hole.y = ay + 4.5; hole.charge = 0; this._clear(0); }
          }
        }
      } else {
        // (the brush's mode carries how much of the power is used: at the low end there is frost and no ice to speak of)
        const grow = (0.01 + 1.49 * Math.pow(ch, 1.5)) * Math.min(1, Math.sqrt(12 / Rs)), tall = 0.12 + 0.88 * ch;
        if (hasDir && !whole) {
          // a wall thrown up from the aim the way it is sent: three times as long as the area is wide
          const len = Math.min(R * 3, 140), wide = Math.max(2.5, R * 0.3);
          this.form = 'Ice wall'; this._set(0, mx + dx * len, mz + dz * len, wide, 5, dx, dz, grow * 1.6, ch, mx, mz, ay, clamp(R * 0.6, 2.5, 12) * tall);
        } else { this.form = 'Freeze'; this._set(0, mx, mz, R, 5, 0, 0, grow, ch, mx, mz, ay, (whole ? 0.5 : clamp(R * 0.45, 1.2, 9)) * tall); }
      }
      hint = this.form;
    }
    if (!gathering) hole.charge = 0;
    if (c.released && i >= 0) {
      this._clear(0);
      if (c.heldMs <= TAP_MS) {
        // the quick form. A plain tap is all of it; a flick is as much of it as the flick was long (a short one: a puff)
        const f = hasDir ? 0.12 + 0.88 * clamp(c.peak === undefined ? 1 : c.peak, 0, 1) : 1;
        if (i === WIND) { this._pulse(0.5, mx, mz, R, 1, dx, dz, 55 * f, 0, ay, 1); hint = 'Gust'; }
        else if (i === FIRE) { this._pulse(0.45, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, 9000 * f * f * Math.min(1, Math.sqrt(12 / Rs)), 0, ay, f); hint = 'Flame'; }
        else if (i === WATER) { this._pulse(0.6, mx, mz, R, 3, hasDir ? dx : 0, hasDir ? dz : 0, 2.5 * f * Math.min(1, Math.pow(10 / Rs, 1.5)), 0, ay, 1); hint = 'Burst'; }
        else if (i === GRAVITY) { const rr = Math.min(R, CRUSH_REACH); this._pulse(1.1, ax, az, rr, 4, 0, 0, 5.5 * f, 1, ay, 0); hint = 'Slam'; this.shake = clamp(1 - Math.hypot(ax - player.x, az - player.z) / (rr + 30), 0, 1) * f; }
        else { this._pulse(0.6, mx, mz, R, 5, 0, 0, 3.0 * f * Math.min(1, Math.sqrt(12 / Rs)), f, ay, whole ? 0.5 : clamp(R * 0.45, 1.2, 9)); hint = 'Ice burst'; }
        this.tapped = i;
      } else if (i === WIND && this.charge > 0.15) {
        // a wind let go blows on for a few seconds, dying away: time to send another against it
        if (this.form === 'Wind') this._pulse(8.0, mx, mz, R, 1, dx, dz, (3 + 42 * this.charge) * 0.9, 0, ay, 0.7);
        else this._pulse(6.0, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, (6 + 44 * this.charge) * 0.9, 1, ay, 0.7);
      }
      this.active = -1; this.charge = 0;
    }
    // taps and winds let go ring on and fade
    for (let k = 0; k < this.pulses.length; k++) {
      const p = this.pulses[k];
      if (p.t > 0) { const a = p.args, env = Math.min(1, p.t / (p.T * 0.5)); this._set(4 + k, a[0], a[1], a[2], a[3], a[4], a[5], a[6] * env, a[7], a[0], a[1], a[8], a[9]); p.t -= dt; }
      else this._clear(4 + k);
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
      if (k >= 4) { const a = this.pulses[k - 4].args; a[0] += wx * dt * 0.6; a[1] += wz * dt * 0.6; }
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
