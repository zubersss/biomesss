// The clouds as BODIES (2026-12-06, the owner on build 885: "a lot more particle physics like 10x I want them to
// interact with the wind if pushed against or pulled with I want gravity to gather them and turn them into a dark
// thunder cloud"; record: notes/clouds-small.md, step B).
//
// A cloud a force reaches is taken off its cell of the weather's grid (gpu/cloudseeds.js) and becomes a body with a
// place and a speed of its own: the wind pushes it, a whirl spins it round and ropes it down, the Gather pulls it in
// and down, the black hole swallows it, a Slam throws it out. It coasts and slows when the force stops, stands where
// it came to rest for a while (drifting with the sky, as every cloud does), then thins out, while the weather grows a
// new cloud in the cell it left. Clouds the Gather brings together merge into ONE: the thunderhead (this.head), which
// grows wider, taller, heavier and darker with every cloud it takes.
//
// The bodies are the seeds' own numbers (x, z, r, h, s, base, flat, lump: the same eight), kept after the grid's
// seeds in the same array and the same GPU buffer; the seed map's shader looks at them besides the nine cells round
// a spot (wgsl/cloudbody.js), only as many as there are: none on an idle frame. The cloud volume follows the seed
// map fast while any of them moves (`quick`), so real cloud is where the body is within about a second.
// Stepped on the CPU: a few dozen bodies, a handful of forces.
import { SEED_GRID, SEED_CELL, SEED_PERIOD, SEED_COUNT, SEED_FLOATS, FREE_MAX } from './cloudseeds.js';

// A force, FORCE_FLOATS numbers: kind, x, z (WORLD metres), r (its own radius, m), k (how strong, 0..1 and a little
// over), dx, dz (the way it blows, a unit), m (the Gather's might 0..1; the black hole's height over the clouds' base, m).
export const FORCE_FLOATS = 8, FORCE_MAX = 10;
export const F_STREAM = 1, F_WHIRL = 2, F_GATHER = 3, F_HOLE = 4, F_BURST = 5, F_PRESS = 6, F_LIFT = 7;
// How long a body left alone coasts (s to a third of its speed), how long it then stands before it thins out (s),
// how long the thinning takes (s), and how long the cloud volume goes on following fast after the last motion (s).
const COAST = 2.2, STAND = 75, THIN = 9, QUICK = 3;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mod = (a, m) => a - Math.floor(a / m) * m;
const wrap = d => d - SEED_PERIOD * Math.round(d / SEED_PERIOD);

// How far from its middle (or its line) a force takes hold of clouds, m.
export function reachOf(F, o) {
  const kind = F[o], r = F[o + 3], k = F[o + 4];
  if (kind === F_STREAM) return Math.max(2.2 * r, 150);
  if (kind === F_WHIRL) return clamp(4 * r, 350, 900) * (0.6 + 0.4 * Math.min(k, 1));
  if (kind === F_GATHER) return 220 + 780 * k * (0.35 + 0.65 * F[o + 7]);
  if (kind === F_HOLE) return 300 + 1100 * k;
  if (kind === F_BURST) return Math.max(3 * r, 300);
  return Math.max(2.5 * r, 250);
}
// How far down its way a stream carries what it has taken hold of, m.
const streamLen = k => 250 + 550 * Math.min(k, 1);

export class CloudBodies {
  constructor(seeds) {
    this.seeds = seeds; seeds.bodies = this;
    const N = FREE_MAX, f = () => new Float32Array(N);
    this.n = 0;                       // bodies now (their numbers: seeds.data from SEED_COUNT on)
    this.home = new Int32Array(N);    // the cell each left (-1: none, the thunderhead)
    this.vx = f(); this.vz = f();     // its speed against the drifting sky, m/s
    this.y = f();                     // how far it has been moved up (+) or down (-) from its own base, m
    this.r0 = f(); this.h0 = f(); this.s0 = f(); this.b0 = f();     // as it was when it was taken off its cell
    this.rest = f(); this.out = f();  // seconds standing still; how far thinned out, 0..1
    this.tall = f();                  // how far drawn out upward or downward (a rope, a spout), 0..1
    this.fw = f(); this.shed = f();   // how firmly a force holds it this step 0..1; the wisps it sheds a second (cloudwisps.js)
    this.quick = 0;                   // seconds the volume is still to follow fast
    this.moved = false;               // any body's numbers changed this step (the engine sends them)
    // the thunderhead: on, its slot, how many clouds it holds (a fair cloud is 1), where (drifting frame), whether
    // the Gather still holds it, the seconds it has left once let go and how long that was at the start
    this.head = { on: false, k: -1, n: 0, x: 0, z: 0, held: false, left: 0, T: 0, took: 0 };
    this._fx = new Float32Array(FORCE_MAX); this._fz = new Float32Array(FORCE_MAX); this._rc = new Float32Array(FORCE_MAX);
  }
  reset() {
    const sd = this.seeds;
    for (let k = 0; k < this.n; k++) if (this.home[k] >= 0) sd.freed[this.home[k]] = 0;
    sd.data.fill(0, SEED_COUNT * SEED_FLOATS); this.n = 0; sd.nFree = 0; this.quick = 0; this.moved = true;
    const H = this.head; H.on = false; H.k = -1; H.n = 0; H.held = false; H.left = 0;
  }

  // Takes the cloud of cell q off the grid: a body from now on. Its slot, or -1 (no cloud there, or no room).
  wake(q) {
    const sd = this.seeds, d = sd.data, o = q * SEED_FLOATS;
    if (sd.freed[q] || d[o + 4] < 0.3 || d[o + 6] > 0.5) return -1;
    if (this.n >= FREE_MAX) { this._makeRoom(); return -1; }
    const k = this.n++, f = (SEED_COUNT + k) * SEED_FLOATS;
    for (let i = 0; i < SEED_FLOATS; i++) d[f + i] = d[o + i];
    this.home[k] = q; this.vx[k] = 0; this.vz[k] = 0; this.y[k] = 0; this.tall[k] = 0; this.fw[k] = 0; this.shed[k] = 0;
    this.r0[k] = d[o + 2]; this.h0[k] = d[o + 3]; this.s0[k] = Math.min(d[o + 4], 1); this.b0[k] = d[o + 5]; this.rest[k] = 0; this.out[k] = 0;
    sd.freed[q] = k + 1; d[o + 4] = 0; sd.touch(q); sd.nFree = this.n; this.moved = true;
    return k;
  }
  // (the list is full: the body that has stood longest goes fast, and its slot is free a moment later)
  _makeRoom() {
    let best = -1, t = 2;
    for (let k = 0; k < this.n; k++) if (this.home[k] >= 0 && this.out[k] < 0.7 && this.rest[k] > t) { t = this.rest[k]; best = k; }
    if (best >= 0) this.out[best] = 0.7;
  }
  // A body goes: the cell it left stands empty for some minutes (as a burnt one does), then the weather's own cloud
  // grows there. The last body takes its slot.
  _remove(k) {
    const sd = this.seeds, d = sd.data, q = this.home[k], last = this.n - 1, H = this.head;
    if (q >= 0) { sd.freed[q] = 0; sd.emptied(q); }
    if (H.k === k) { H.on = false; H.k = -1; H.n = 0; H.held = false; H.left = 0; }
    if (k !== last) {
      const a = (SEED_COUNT + k) * SEED_FLOATS, b = (SEED_COUNT + last) * SEED_FLOATS;
      for (let i = 0; i < SEED_FLOATS; i++) d[a + i] = d[b + i];
      this.home[k] = this.home[last]; this.vx[k] = this.vx[last]; this.vz[k] = this.vz[last]; this.y[k] = this.y[last]; this.tall[k] = this.tall[last]; this.fw[k] = this.fw[last]; this.shed[k] = this.shed[last];
      this.r0[k] = this.r0[last]; this.h0[k] = this.h0[last]; this.s0[k] = this.s0[last]; this.b0[k] = this.b0[last]; this.rest[k] = this.rest[last]; this.out[k] = this.out[last];
      if (this.home[k] >= 0) sd.freed[this.home[k]] = k + 1;
      if (H.k === last) H.k = k;
    }
    d.fill(0, (SEED_COUNT + last) * SEED_FLOATS, (SEED_COUNT + last + 1) * SEED_FLOATS);
    this.n = last; sd.nFree = last; this.moved = true;
  }

  // One step. F: nF forces (see FORCE_FLOATS; world metres). The seeds' drift is the sky's own motion: the bodies'
  // places are kept in the drifting frame, as the seeds' are, so a body left alone drifts with the rest of the sky.
  step(dt, F, nF) {
    const sd = this.seeds, d = sd.data, G = SEED_GRID, C = SEED_CELL, H = this.head;
    this.moved = false;
    if (!nF && !this.n) { this.quick = 0; return; }
    if (dt > 0.1) dt = 0.1;
    // ---- the clouds each force reaches leave the grid
    let gather = -1;
    for (let i = 0; i < nF; i++) {
      const o = i * FORCE_FLOATS, kind = F[o], fx = mod(F[o + 1] - sd.drift[0], SEED_PERIOD), fz = mod(F[o + 2] - sd.drift[1], SEED_PERIOD), rc = reachOf(F, o);
      this._fx[i] = fx; this._fz[i] = fz; this._rc[i] = rc;
      if (kind === F_GATHER && gather < 0) gather = i;
      const L = kind === F_STREAM ? streamLen(F[o + 4]) : 0, ex = fx + F[o + 5] * L, ez = fz + F[o + 6] * L;
      const i0 = Math.floor((Math.min(fx, ex) - rc - C) / C), i1 = Math.floor((Math.max(fx, ex) + rc + C) / C), j0 = Math.floor((Math.min(fz, ez) - rc - C) / C), j1 = Math.floor((Math.max(fz, ez) + rc + C) / C);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 1600) continue;
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        const q = mod(j, G) * G + mod(ii, G), s = q * SEED_FLOATS;
        if (sd.freed[q] || d[s + 4] < 0.3) continue;
        const bx = wrap(d[s] - fx), bz = wrap(d[s + 1] - fz);
        const t = L > 0 ? clamp(bx * F[o + 5] + bz * F[o + 6], 0, L) : 0;
        if (Math.hypot(bx - F[o + 5] * t, bz - F[o + 6] * t) < rc + 0.5 * d[s + 2]) this.wake(q);
      }
    }
    // ---- the thunderhead: it stands at the Gather's point while that is held, and has a life of its own after
    if (gather >= 0) {
      const gx = this._fx[gather], gz = this._fz[gather];
      if (H.on) { const a = 1 - Math.exp(-dt * 2); H.x = mod(H.x + wrap(gx - H.x) * a, SEED_PERIOD); H.z = mod(H.z + wrap(gz - H.z) * a, SEED_PERIOD); H.held = true; H.left = 0; }
    } else if (H.on && H.held) { H.held = false; H.T = H.left = clamp(25 + 3 * H.n, 30, 110); }
    // ---- each body: pushed, carried, coasting, standing, thinning
    let any = false;
    for (let k = this.n - 1; k >= 0; k--) {
      if (k === H.k) continue;
      const f = (SEED_COUNT + k) * SEED_FLOATS, r0 = this.r0[k];
      let x = d[f], z = d[f + 1], vx = this.vx[k], vz = this.vz[k], tx = 0, tz = 0, w = 0, yT = 0, yw = 0, tallT = 0, eat = 0, gone = false;
      for (let i = 0; i < nF; i++) {
        const o = i * FORCE_FLOATS, kind = F[o], r = F[o + 3], kk = F[o + 4], rc = this._rc[i];
        const bx = wrap(x - this._fx[i]), bz = wrap(z - this._fz[i]), dist = Math.hypot(bx, bz), nx = dist > 1 ? bx / dist : 1, nz = dist > 1 ? bz / dist : 0;
        if (kind === F_STREAM) {
          // a stream: what stands in it, and down its way from it, is carried along
          const L = streamLen(kk), t = clamp(bx * F[o + 5] + bz * F[o + 6], 0, L), dd = Math.hypot(bx - F[o + 5] * t, bz - F[o + 6] * t);
          const g = (1 - ss(0.55, 1, dd / (rc + 0.5 * r0))) * (1 - 0.6 * ss(0.5 * L, L, t));
          if (g > 0) { const V = 28 + 62 * Math.min(kk, 1.2); tx += F[o + 5] * V * g; tz += F[o + 6] * V * g; w += g; }
        } else if (kind === F_WHIRL) {
          // a whirl: round it, and in to a ring; a tornado (over 1) ropes the cloud down to the ground besides
          const g = 1 - ss(0.6, 1, dist / (rc + 0.5 * r0));
          if (g > 0) {
            const ring = clamp(1.3 * r, 120, 320), Vt = (22 + 38 * Math.min(kk, 1.4)) * Math.min(1, dist / ring), Vr = clamp((ring - dist) * 0.5, -45, 25);
            tx += (-nz * Vt + nx * Vr) * g; tz += (nx * Vt + nz * Vr) * g; w += g;
            const rope = ss(1.0, 1.3, kk) * (1 - ss(1.2 * ring, 2.6 * ring, dist));
            if (rope > 0) { yT -= 60 * rope; yw += rope; tallT = Math.max(tallT, rope); }
          }
        } else if (kind === F_GATHER) {
          // the Gather: in to its point, and down; what arrives is the thunderhead's
          const g = 1 - ss(0.75, 1, dist / (rc + 0.5 * r0));
          if (g > 0) {
            const V = Math.min(dist * 1.5, 20 + 50 * kk + 30 * F[o + 7]);
            tx -= nx * V * g; tz -= nz * V * g; w += g; yT -= 28 * kk * g; yw += g;
            if (dist < 60 + 0.3 * (H.on ? d[(SEED_COUNT + H.k) * SEED_FLOATS + 2] : 0) && kk > 0.25) eat = 1;
          }
        } else if (kind === F_HOLE) {
          // the black hole: round and in, drawn out toward its height, and gone in its heart
          const g = 1 - ss(0.7, 1, dist / (rc + 0.5 * r0));
          if (g > 0) {
            const V = Math.min(dist, 30 + 60 * kk), Vt = 34 * kk * Math.min(1, dist / 200);
            tx += (-nz * Vt - nx * V) * g; tz += (nx * Vt - nz * V) * g; w += g;
            const near = 1 - ss(0.15, 0.6, dist / rc);
            yT += clamp(F[o + 7], -60, 500) * near; yw += near; tallT = Math.max(tallT, near);
            if (dist < 110) { this.out[k] = Math.max(this.out[k], 0.7); }
          }
        } else if (kind === F_BURST || kind === F_PRESS) {
          // a Slam, a Crush: outward and down
          const g = 1 - ss(0.5, 1, dist / (rc + 0.5 * r0));
          if (g > 0) { const V = (kind === F_BURST ? 75 : 32) * kk; tx += nx * V * g; tz += nz * V * g; w += g; yT -= 45 * kk * g; yw += g; }
        } else if (kind === F_LIFT) {
          const g = 1 - ss(0.5, 1, dist / (rc + 0.5 * r0));
          if (g > 0) { tx += nx * 8 * kk * g + vx * g; tz += nz * 8 * kk * g + vz * g; w += g; yT += 190 * kk * g; yw += g; tallT = Math.max(tallT, 0.5 * kk * g); }
        }
      }
      if (eat && this.out[k] <= 0) {
        // (taken by the thunderhead: a fair cloud counts 1)
        const mass = clamp((r0 / 125) * (r0 / 125) * (this.h0[k] / 90), 0.4, 2.5);
        if (!H.on) { this._remove(k); this._headNew(mass, this._fx[gather], this._fz[gather]); } else { H.n += mass; H.took++; this._remove(k); }
        any = true; continue;
      }
      this.fw[k] = Math.min(w, 1);
      if (w > 0) {
        const a = 1 - Math.exp(-dt * 2.6 * Math.min(w, 1)); vx += (tx / w - vx) * a; vz += (tz / w - vz) * a; this.rest[k] = 0;
      } else {
        const g = Math.exp(-dt / COAST); vx *= g; vz *= g;
        if (vx * vx + vz * vz < 2.5) this.rest[k] += dt; else this.rest[k] = 0;
      }
      x = mod(x + vx * dt, SEED_PERIOD); z = mod(z + vz * dt, SEED_PERIOD);
      // (up and down: fast while a force holds it there, back to its own level slowly when let go; never into the land)
      let y = this.y[k]; y += ((yw > 0 ? yT / yw : 0) - y) * (1 - Math.exp(-dt * (yw > 0 ? 1.6 : 0.2)));
      const floor = sd.floorAt ? sd.floorAt(x, z) - this.b0[k] : -1e9; if (y < floor) y = floor;
      this.y[k] = y;
      this.tall[k] += (tallT - this.tall[k]) * (1 - Math.exp(-dt * 1.5));
      // (standing: a while, then it thins out: a smaller solid cloud, not a faint one)
      if (this.rest[k] > STAND && this.out[k] <= 0) this.out[k] = 1e-3;
      if (this.out[k] > 0) this.out[k] += dt / (this.out[k] >= 0.7 ? 1.2 : THIN);
      if (this.out[k] >= 1) { this._remove(k); any = true; continue; }
      const keep = 1 - ss(0, 1, this.out[k]), tl = this.tall[k];
      this.vx[k] = vx; this.vz[k] = vz;
      if (vx * vx + vz * vz > 1 || Math.abs(y - (d[f + 5] - this.b0[k])) > 0.02 || this.out[k] > 0 || tl > 0.01) any = true;
      d[f] = x; d[f + 1] = z; d[f + 2] = r0 * (0.45 + 0.55 * keep) * (1 - 0.25 * tl); d[f + 3] = this.h0[k] * (0.6 + 0.4 * keep) * (1 + 1.2 * tl);
      d[f + 4] = this.s0[k] * ss(0, 0.2, keep); d[f + 5] = this.b0[k] + y;
    }
    this._headStep(dt);
    if (H.on) any = any || H.held || H.left > 0;
    if (any) { this.quick = QUICK; this.moved = true; } else if (this.quick > 0) this.quick = Math.max(0, this.quick - dt);
    sd.nFree = this.n;
  }

  // ---- the thunderhead
  _headNew(mass, x, z) {
    const H = this.head; if (this.n >= FREE_MAX) return;
    const k = this.n++; this.home[k] = -1; this.vx[k] = 0; this.vz[k] = 0; this.y[k] = 0; this.tall[k] = 0; this.rest[k] = 0; this.out[k] = 0; this.fw[k] = 1; this.shed[k] = 0;
    this.r0[k] = 0; this.h0[k] = 0; this.s0[k] = 1; this.b0[k] = 0;
    H.on = true; H.k = k; H.n = mass; H.x = x; H.z = z; H.held = true; H.left = 0; H.T = 0; H.took = 1;
    this.seeds.nFree = this.n;
  }
  // Its size by what it holds: wider, taller, heavier (darker: the march shades heavy cloud as a far deeper one),
  // lower. Let go, it lives on for half a minute to two, then thins out as any body does.
  _headStep(dt) {
    const H = this.head; if (!H.on) return;
    const sd = this.seeds, d = sd.data, k = H.k, f = (SEED_COUNT + k) * SEED_FLOATS;
    if (!H.held) {
      H.left -= dt;
      if (H.left <= 0 && this.out[k] <= 0) this.out[k] = 1e-3;
      if (this.out[k] > 0) { this.out[k] += dt / 14; if (this.out[k] >= 1) { this._remove(k); return; } }
    } else this.out[k] = 0;
    this.fw[k] = H.held ? 1 : 0;
    const n = H.n, keep = 1 - ss(0, 1, this.out[k]);
    // (a kilometre's reach holds some forty clouds: full size and full weight at about thirty)
    const r = Math.min(110 + 58 * Math.sqrt(n), 430), h = Math.min(90 + 24 * n, 800), heavy = clamp((n - 2) / 12, 0, 1);
    // (it grows into its size over a second or so, not at a jump, as each cloud arrives)
    const a = 1 - Math.exp(-dt * 1.2);
    this.r0[k] += (r - this.r0[k]) * a; this.h0[k] += (h - this.h0[k]) * a; this.s0[k] += (1 + heavy - this.s0[k]) * a;
    const lift = sd.liftAt ? sd.liftAt(H.x, H.z) : 0, low = -22 * clamp(n / 10, 0, 1);
    this.b0[k] = lift + low;
    d[f] = H.x; d[f + 1] = H.z; d[f + 2] = this.r0[k] * (0.5 + 0.5 * keep); d[f + 3] = this.h0[k] * (0.5 + 0.5 * keep); d[f + 4] = this.s0[k] * ss(0, 0.2, keep);
    d[f + 5] = this.b0[k]; d[f + 6] = 0; d[f + 7] = 0.37;
  }
  // How dark and loaded the thunderhead is, 0..1 (rain and lightning follow it), and where (WORLD metres into out).
  headAt(out) {
    const H = this.head, sd = this.seeds;
    if (!H.on) { out.on = false; out.k = 0; return out; }
    out.on = true; out.x = mod(H.x + sd.drift[0], SEED_PERIOD); out.z = mod(H.z + sd.drift[1], SEED_PERIOD);
    out.r = sd.data[(SEED_COUNT + H.k) * SEED_FLOATS + 2]; out.h = sd.data[(SEED_COUNT + H.k) * SEED_FLOATS + 3];
    out.k = clamp((H.n - 2) / 12, 0, 1) * (1 - ss(0, 1, this.out[H.k])); out.n = H.n; out.held = H.held; out.left = H.left; out.T = H.T;
    return out;
  }
}
