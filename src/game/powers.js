// The four powers. Each one only writes "brushes": places where the simulation is pushed (wind), heated (fire),
// given water, or has its gravity changed. What happens next is up to the fields.
//
//   Wind    tap: a gust from you toward the aim.   hold: a stream that grows; hold it on one spot and it winds
//           up into a whirl.
//   Fire    tap: a flame at the aim.               hold and sweep: a line of fire; hold still: heat that spreads
//           and grows (melts, boils, bakes, fuses).
//   Water   tap: a burst of water at the aim.      hold: a jet that grows; hold still and it leaves a spring
//           behind that keeps running. Aimed at the sky: rain.
//   Gravity tap: a heavy slam at the aim.          hold: things get lighter and lift, more and wider;
//           hold still and they are drawn together to a point in the air.
//
// A brush is 12 numbers: x, z, radius, kind | dir x, dir z, strength, mode | x0, z0 (start of stroke), y, spare.
import { clamp } from '../core/math.js';

export const WIND = 0, FIRE = 1, WATER = 2, GRAVITY = 3;
const KIND = [1, 2, 3, 4];
const TAP_MS = 240;          // released sooner than this: a tap
const GROW_S = 2.6;          // seconds for a held power to reach full strength
const REACH = 150;           // how far the aim may be from the player, m

export class Powers {
  constructor(brushes) {
    this.b = brushes;                         // Float32Array(8 * 12), read by the simulation
    this.held = [0, 1, 2, 3].map(() => ({ on: false, charge: 0, still: 0, ax: 0, az: 0, px: 0, pz: 0, anchorX: 0, anchorZ: 0, form: '' }));
    this.pulses = [{ t: 0 }, { t: 0 }];       // slots 4, 5: taps that ring on for a moment
    this.springs = [];                        // slots 6, 7: springs left behind by the water power
    this.hint = '';
    this.casts = 0;
    this.sky = { rainX: 0, rainZ: 0, rain: 0 };   // rain called down (read by the weather)
  }
  reset() { this.b.fill(0); this.springs.length = 0; for (const p of this.pulses) p.t = 0; for (const h of this.held) { h.on = false; h.charge = 0; } }

  _set(slot, x, z, r, kind, dx, dz, s, mode, x0, z0, y) {
    const b = this.b, k = slot * 12;
    b[k] = x; b[k + 1] = z; b[k + 2] = r; b[k + 3] = kind; b[k + 4] = dx; b[k + 5] = dz; b[k + 6] = s; b[k + 7] = mode; b[k + 8] = x0; b[k + 9] = z0; b[k + 10] = y; b[k + 11] = 0;
  }
  _clear(slot) { this.b[slot * 12 + 3] = 0; this.b[slot * 12 + 6] = 0; }

  _pulse(seconds, x, z, r, kind, dx, dz, s, mode, x0, z0, y) {
    let p = this.pulses[0].t <= this.pulses[1].t ? this.pulses[0] : this.pulses[1];
    p.t = seconds; p.T = seconds; p.args = [x, z, r, kind, dx, dz, s, mode, x0, z0, y];
  }

  // input.power[i]: { down, pressed, released, heldMs }.  aim: { x, y, z, hit }.  Returns the name of the form in use.
  update(dt, input, player, aim, setCharge) {
    let hint = '';
    // keep the aim within reach of the player
    let ax = aim.x, az = aim.z; const ay = aim.y;
    const ddx = ax - player.x, ddz = az - player.z, dist = Math.hypot(ddx, ddz);
    if (dist > REACH) { ax = player.x + ddx / dist * REACH; az = player.z + ddz / dist * REACH; }
    const dirl = Math.max(dist, 0.001), dx = ddx / dirl, dz = ddz / dirl;
    const atSky = !aim.hit;
    this.sky.rain = 0;

    for (let i = 0; i < 4; i++) {
      const p = input.power[i], h = this.held[i];
      if (p.pressed) { h.on = true; h.charge = 0; h.still = 0; h.px = ax; h.pz = az; h.anchorX = ax; h.anchorZ = az; h.form = ''; this.casts++; }
      if (h.on && p.down) {
        const heldS = p.heldMs / 1000;
        if (p.heldMs > TAP_MS) {
          h.charge = clamp((heldS - TAP_MS / 1000) / GROW_S, 0, 1);
          // has the aim stayed on one spot?
          if (Math.hypot(ax - h.anchorX, az - h.anchorZ) > 7 + dist * 0.06) { h.anchorX = ax; h.anchorZ = az; h.still = 0; } else h.still += dt;
          const c = h.charge;
          if (i === WIND) {
            if (h.still > 1.3) { h.form = 'Whirl'; this._set(0, h.anchorX, h.anchorZ, 22 + 26 * c, 1, 0, 0, 30 + 60 * c, 1, h.anchorX, h.anchorZ, ay); }
            else { h.form = 'Stream'; this._set(0, ax, az, 10 + 18 * c, 1, dx, dz, 26 + 60 * c, 0, player.x + dx * 2, player.z + dz * 2, ay); }
          } else if (i === FIRE) {
            if (h.still > 1.0) { h.form = 'Heat'; const g = clamp((h.still - 1.0) / 3, 0, 1); this._set(1, h.anchorX, h.anchorZ, 8 + 34 * g, 2, 0, 0, 900 + 2600 * g, 1, h.anchorX, h.anchorZ, ay); }
            else { h.form = 'Line of fire'; this._set(1, ax, az, 4.5, 2, 0, 0, 7000, 0, h.px, h.pz, ay); }
          } else if (i === WATER) {
            if (atSky) { h.form = 'Rain'; this._clear(2); this.sky.rain = 0.4 + 0.6 * c; this.sky.rainX = ax; this.sky.rainZ = az; }
            else {
              h.form = h.still > 1.6 ? 'Spring' : 'Jet';
              this._set(2, ax, az, 6 + 9 * c, 3, 0, 0, 1.4 + 3.2 * c, 0, ax, az, ay);
              if (h.still > 1.6 && !h.sprung) {
                h.sprung = true;
                if (this.springs.length >= 2) this.springs.shift();
                this.springs.push({ x: h.anchorX, z: h.anchorZ });
              }
            }
          } else {
            if (h.still > 1.3) { h.form = 'Gather'; this._set(3, h.anchorX, h.anchorZ, 12 + 14 * c, 4, 0, 0, 5 + 9 * c, 2, h.anchorX, h.anchorZ, ay); }
            else { h.form = 'Lighter'; this._set(3, ax, az, 10 + 26 * c, 4, 0, 0, 1.7 + 1.0 * c, 0, ax, az, ay); }
          }
          setCharge(i, c);
          hint = h.form;
        }
        h.px = ax; h.pz = az;
      }
      if (p.released && h.on) {
        h.on = false; h.sprung = false; this._clear(i); setCharge(i, 0);
        if (p.heldMs <= TAP_MS) {
          // the quick form
          if (i === WIND) { this._pulse(0.4, ax, az, 15, 1, dx, dz, 150, 0, player.x + dx * 2, player.z + dz * 2, ay); hint = 'Gust'; }
          else if (i === FIRE) { this._pulse(0.45, ax, az, 5.5, 2, 0, 0, 9000, 0, ax, az, ay); hint = 'Flame'; }
          else if (i === WATER) { this._pulse(0.6, ax, az, 8, 3, 0, 0, 7, 0, ax, az, ay); hint = 'Burst'; }
          else { this._pulse(1.1, ax, az, 24, 4, 0, 0, 4.0, 1, ax, az, ay); hint = 'Slam'; }
        }
      }
    }
    // taps ring on and fade
    for (let k = 0; k < 2; k++) {
      const p = this.pulses[k];
      if (p.t > 0) { const a = p.args, env = Math.min(1, p.t / (p.T * 0.5)); this._set(4 + k, a[0], a[1], a[2], a[3], a[4], a[5], a[6] * env, a[7], a[8], a[9], a[10]); p.t -= dt; }
      else this._clear(4 + k);
    }
    // springs keep running
    for (let k = 0; k < 2; k++) {
      const s = this.springs[k];
      if (s) this._set(6 + k, s.x, s.z, 5, 3, 0, 0, 0.9, 0, s.x, s.z, 0); else this._clear(6 + k);
    }
    this.hint = hint;
    return hint;
  }
}
