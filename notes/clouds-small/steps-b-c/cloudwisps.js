// Cloud STUFF in motion (2026-12-06, the owner: "a lot more particle physics like 10x"; record: notes/clouds-small.md,
// step B): wisps and puffs torn off the clouds the powers move (gpu/cloudbodies.js). A wind strips them from a cloud
// and they stream down-wind ahead of it; the Gather draws them in from every cloud in its reach, spiralling, before
// the bodies themselves arrive; a whirl winds them round it and a tornado down its rope; a Slam flings them out; the
// black hole takes them up its spout. Hundreds of soft white cards, stepped on the CPU (they feel the same forces
// as the bodies, lighter: faster, and turned a little), drawn by one small pipeline of their own after the game's
// particles (wgsl/cloudwisps.js). None when no cloud is being moved: no step, nothing sent, no draw.
// (Why not a kind of the game's own particles (wgsl/sim.js PARTICLES): those are born within 90 m of the eye from
// what the ground's fields hold there, and are a few centimetres across; cloud stuff is born at clouds 70 m up and a
// kilometre off, and is ten metres across.)
import { SEED_PERIOD, SEED_COUNT, SEED_FLOATS } from './cloudseeds.js';
import { FORCE_FLOATS, F_STREAM, F_WHIRL, F_GATHER, F_HOLE, F_BURST, F_PRESS, F_LIFT, reachOf } from './cloudbodies.js';

// How many at the most, by the governor's cloud level (0 the fullest .. 3 the phone's lowest), and the numbers of
// one sent to the GPU: x, y, z (window metres), half size (m) | how much of it shows 0..1, how dark 0..1, its own
// number, -.
export const WISP_MAX = [1400, 1000, 700, 450], WISP_FLOATS = 8;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mod = (a, m) => a - Math.floor(a / m) * m;
const wrap = d => d - SEED_PERIOD * Math.round(d / SEED_PERIOD);

export class CloudWisps {
  constructor(bodies) {
    this.bodies = bodies;
    const N = WISP_MAX[0], f = () => new Float32Array(N);
    this.n = 0;
    this.x = f(); this.y = f(); this.z = f();       // x, z in the drifting frame (as the bodies'), y against the layer's base
    this.vx = f(); this.vy = f(); this.vz = f();
    this.age = f(); this.T = f(); this.size = f(); this.dark = f(); this.own = f();
    this.out = new Float32Array(N * WISP_FLOATS);   // what the engine sends
    this._seed = 9871; this._acc = 0;
  }
  reset() { this.n = 0; this._acc = 0; }
  _rnd() { let s = this._seed; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; this._seed = s; return s / 4294967296; }

  // One step: new wisps off the bodies that a force holds or that are under way, and each wisp carried.
  // F, nF: the forces (as CloudBodies.step); max: how many may live (WISP_MAX by the cloud level).
  step(dt, F, nF, max) {
    const bd = this.bodies, sd = bd.seeds, d = sd.data;
    if (!this.n && !bd.n) return;
    if (dt > 0.1) dt = 0.1;
    // ---- born: off each body in motion or in a force's hold, more the faster it goes; off the thunderhead while it
    // is fed. So many a second in all that the list stays near full while there is anything to shed.
    let want = 0;
    for (let k = 0; k < bd.n; k++) {
      if (bd.out[k] > 0.5) continue;
      const sp = Math.hypot(bd.vx[k], bd.vz[k]);
      bd.shed[k] = bd.fw[k] > 0 || sp > 4 ? 5 + 0.3 * sp + (k === bd.head.k ? 14 : 0) : 0;
      want += bd.shed[k];
    }
    if (want > 0) {
      const scale = Math.min(1, max / (want * 3.2));     // (a wisp lives 3.2 s on the mean)
      for (let k = 0; k < bd.n && this.n < max; k++) {
        if (!(bd.shed[k] > 0)) continue;
        this._acc += bd.shed[k] * scale * dt;
        const f = (SEED_COUNT + k) * SEED_FLOATS, r = d[f + 2], h = d[f + 3], heavy = clamp(d[f + 4] - 1, 0, 1);
        while (this._acc >= 1 && this.n < max) {
          this._acc -= 1;
          const i = this.n++, a = this._rnd() * 6.2832, rr = Math.sqrt(this._rnd()) * 0.6 * r;
          this.x[i] = mod(d[f] + Math.cos(a) * rr, SEED_PERIOD); this.z[i] = mod(d[f + 1] + Math.sin(a) * rr, SEED_PERIOD);
          this.y[i] = d[f + 5] + (0.15 + 0.7 * this._rnd()) * Math.min(h, 260);
          this.vx[i] = bd.vx[k] * 0.6 + (this._rnd() - 0.5) * 8; this.vz[i] = bd.vz[k] * 0.6 + (this._rnd() - 0.5) * 8; this.vy[i] = (this._rnd() - 0.4) * 4;
          this.age[i] = 0; this.T[i] = 2.2 + 2 * this._rnd(); this.size[i] = 7 + 9 * this._rnd(); this.dark[i] = heavy * (0.6 + 0.4 * this._rnd()); this.own[i] = this._rnd();
        }
      }
    }
    // ---- carried
    for (let i = this.n - 1; i >= 0; i--) {
      this.age[i] += dt;
      let x = this.x[i], y = this.y[i], z = this.z[i], tx = 0, ty = 0, tz = 0, w = 0, gone = this.age[i] >= this.T[i];
      for (let j = 0; j < nF && !gone; j++) {
        const o = j * FORCE_FLOATS, kind = F[o], r = F[o + 3], kk = F[o + 4], rc = bd._rc[j] * 1.15;
        const bx = wrap(x - bd._fx[j]), bz = wrap(z - bd._fz[j]), dist = Math.hypot(bx, bz), nx = dist > 1 ? bx / dist : 1, nz = dist > 1 ? bz / dist : 0;
        if (kind === F_STREAM) {
          const L = 250 + 550 * Math.min(kk, 1), t = clamp(bx * F[o + 5] + bz * F[o + 6], 0, L * 1.3), dd = Math.hypot(bx - F[o + 5] * t, bz - F[o + 6] * t);
          const g = 1 - ss(0.6, 1, dd / rc);
          if (g > 0) { const V = (28 + 62 * Math.min(kk, 1.2)) * 1.5; tx += F[o + 5] * V * g; tz += F[o + 6] * V * g; ty += 3 * g; w += g; }
        } else if (kind === F_WHIRL) {
          const g = 1 - ss(0.6, 1, dist / rc);
          if (g > 0) {
            const ring = clamp(1.3 * r, 120, 320) * (0.35 + 0.65 * clamp((y + 70) / 90, 0, 1)), Vt = (22 + 38 * Math.min(kk, 1.4)) * 1.3 * Math.min(1, dist / Math.max(ring, 30)), Vr = clamp((ring - dist) * 0.8, -60, 30);
            tx += (-nz * Vt + nx * Vr) * g; tz += (nx * Vt + nz * Vr) * g; w += g;
            // (a tornado draws them down its rope to the ground; a plain whirl lifts them a little)
            ty += (kk > 1 ? -26 * ss(1.0, 1.3, kk) * (1 - ss(1.2, 3, dist / Math.max(ring, 60))) : 5) * g;
            if (kk > 1 && y < -62) gone = true;
          }
        } else if (kind === F_GATHER) {
          const g = 1 - ss(0.8, 1, dist / rc);
          if (g > 0) {
            const V = Math.min(dist * 2, (20 + 50 * kk + 30 * F[o + 7]) * 1.7);
            tx += (-nx * V - nz * 0.45 * V) * g; tz += (-nz * V + nx * 0.45 * V) * g; ty += clamp((-20 - y) * 1.5, -30, 30) * g; w += g;
            if (dist < 45) gone = true;
          }
        } else if (kind === F_HOLE) {
          const g = 1 - ss(0.75, 1, dist / rc);
          if (g > 0) {
            const V = Math.min(dist * 1.5, 50 + 70 * kk);
            tx += (-nx * V - nz * 0.6 * V) * g; tz += (-nz * V + nx * 0.6 * V) * g; ty += clamp((F[o + 7] - y) * 1.2, -60, 60) * (1 - ss(0.2, 0.7, dist / rc)) * g; w += g;
            if (dist < 30) gone = true;
          }
        } else if (kind === F_BURST || kind === F_PRESS) {
          const g = 1 - ss(0.5, 1, dist / rc);
          if (g > 0) { const V = (kind === F_BURST ? 95 : 40) * kk; tx += nx * V * g; tz += nz * V * g; ty -= 32 * kk * g; w += g; }
        } else if (kind === F_LIFT) {
          const g = 1 - ss(0.5, 1, dist / rc);
          if (g > 0) { tx += this.vx[i] * g; tz += this.vz[i] * g; ty += 55 * kk * g; w += g; }
        }
      }
      if (gone) {
        const l = --this.n;
        if (i !== l) { this.x[i] = this.x[l]; this.y[i] = this.y[l]; this.z[i] = this.z[l]; this.vx[i] = this.vx[l]; this.vy[i] = this.vy[l]; this.vz[i] = this.vz[l];
          this.age[i] = this.age[l]; this.T[i] = this.T[l]; this.size[i] = this.size[l]; this.dark[i] = this.dark[l]; this.own[i] = this.own[l]; }
        continue;
      }
      if (w > 0) { const a = 1 - Math.exp(-dt * 4 * Math.min(w, 1)); this.vx[i] += (tx / w - this.vx[i]) * a; this.vy[i] += (ty / w - this.vy[i]) * a; this.vz[i] += (tz / w - this.vz[i]) * a; }
      else { const g = Math.exp(-dt / 1.6); this.vx[i] *= g; this.vz[i] *= g; this.vy[i] *= g; }
      // (each turns a little on its own: a stream of them is ragged, not ruled)
      const ph = this.own[i] * 40 + this.age[i] * (1.5 + this.own[i]);
      this.x[i] = mod(x + (this.vx[i] + 3.5 * Math.sin(ph)) * dt, SEED_PERIOD); this.z[i] = mod(z + (this.vz[i] + 3.5 * Math.cos(ph * 1.3)) * dt, SEED_PERIOD);
      this.y[i] = y + (this.vy[i] + 1.5 * Math.sin(ph * 0.7)) * dt;
    }
  }

  // The live ones, as the pipeline wants them (see WISP_FLOATS). ox, oz: what takes a place of the drifting frame to
  // window metres (drift - the window's corner); base: the layer's base, window y; cx, cz: the eye (window m): each
  // is given at its nearest copy across the world's wrap. Returns how many.
  pack(ox, oz, base, cx, cz) {
    const o = this.out;
    for (let i = 0, j = 0; i < this.n; i++, j += WISP_FLOATS) {
      const u = this.age[i] / this.T[i];
      o[j] = cx + wrap(this.x[i] + ox - cx); o[j + 1] = base + this.y[i]; o[j + 2] = cz + wrap(this.z[i] + oz - cz); o[j + 3] = this.size[i] * (0.6 + 0.9 * u);
      o[j + 4] = ss(0, 0.12, u) * (1 - ss(0.55, 1, u)); o[j + 5] = this.dark[i]; o[j + 6] = this.own[i]; o[j + 7] = 0;
    }
    return this.n;
  }
}
