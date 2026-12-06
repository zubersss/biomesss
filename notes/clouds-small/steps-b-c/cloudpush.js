// What the powers do to the clouds as bodies (2026-12-06; gpu/cloudbodies.js has the bodies, notes/clouds-small.md
// the record). Once a frame, right after the powers' own update, this READS what they are doing, the brushes (kind,
// mode, strength, place: the held one, the sky brush when the power is aimed at the clouds, and the pulses) and the
// black hole, and hands the engine a short list of forces for the clouds: a stream of wind, a whirl, the Gather, a
// Slam, a Crush, a Lift, the hole. Nothing of the powers' is changed but two things the Gather's thunderhead needs,
// both through what the powers already have: its rain falls through their wide-weather slot (slot 3 of
// Powers.storms with Powers.falls[3], as the Water's rain does, and only while that slot is free), and its bolts
// are the powers' own strikes (Powers._strike: the bolt, its light and its thunder).
import { FORCE_FLOATS, FORCE_MAX, F_STREAM, F_WHIRL, F_GATHER, F_HOLE, F_BURST, F_PRESS, F_LIFT } from '../gpu/cloudbodies.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// (the powers' numbers this reads: a wind's mode 0 a stream, 1 a whirl, 0.25 a storm's gusts, which do not push the
// clouds; gravity's mode 1 a Slam's pulse, 2 a gather, 3 sent one way, its last number then up -1 .. down +1; a
// gather's strength (4 + 30 x charge) x (1 + 1.2 x might) and its last number the might)
const WHOLE = 5e4;

export class CloudPush {
  constructor() {
    this.on = true;              // (false: the clouds are left alone; tests)
    this.head = { on: false, k: 0 };
    this._bolt = 1; this._fallAge = 0; this._seed = 12345;
  }
  _rnd() { let s = this._seed; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; this._seed = s; return s / 4294967296; }

  // powers; world (the black hole as the game hands it over: world.hole = x, z, reach, pull, -, y); engine; camera
  // (a whole-map cast acts round the eye); mistIs: the number of the Mist among the powers (its sky brush is a
  // gather's, and breeds cloud: not a pull).
  update(dt, powers, world, engine, camera, mistIs = -1) {
    if (!engine || !engine.cloudForces) return;
    const F = engine.cloudForces, P = powers; let n = 0;
    const wp = engine.worldPos, wx = wp ? wp[0] : 0, wz = wp ? wp[1] : 0;
    const put = (kind, x, z, r, k, dx = 0, dz = 0, m = 0) => {
      if (n >= FORCE_MAX) return;
      const o = n++ * FORCE_FLOATS; F[o] = kind; F[o + 1] = x + wx; F[o + 2] = z + wz; F[o + 3] = r; F[o + 4] = k; F[o + 5] = dx; F[o + 6] = dz; F[o + 7] = m;
    };
    if (this.on && P && P.b) {
      const b = P.b;
      for (let s = 0; s < 8; s++) {
        // (slot 0 is the held power: aimed at the clouds, its brush is the sky brush)
        const sky = s === 0 && P._sky && P.skyB && P.skyB[6] > 0, B = sky ? P.skyB : b, o = sky ? 0 : s * 12;
        const kind = B[o + 3], str = B[o + 6];
        if (!(str > 0) || (kind !== 1 && kind !== 4)) continue;
        const mode = B[o + 7], whole = B[o + 2] >= WHOLE, last = B[o + 11];
        const x = whole && camera ? camera.x : B[o], z = whole && camera ? camera.z : B[o + 1], r = whole ? 700 : Math.min(B[o + 2], 600);
        if (kind === 1) {
          if (mode > 0.2 && mode < 0.3) continue;
          if (mode < 0.5) { const l = Math.hypot(B[o + 4], B[o + 5]); if (l > 1e-3) put(F_STREAM, x, z, r, clamp(str / 30, 0.25, 1.2), B[o + 4] / l, B[o + 5] / l); }
          else put(F_WHIRL, x, z, r, clamp(str / 50, 0.25, 1.4));
        } else if (mode === 2) {
          if (s === 0 && P.active === mistIs) continue;
          put(F_GATHER, x, z, r, clamp((str / (1 + 1.2 * clamp(last, 0, 1)) - 4) / 30, 0, 1), 0, 0, clamp(last, 0, 1));
        } else if (mode === 3) {
          const l = Math.hypot(B[o + 4], B[o + 5]), k = clamp(str / 20, 0.3, 1);
          if (last > 0.05) put(F_PRESS, x, z, r, k * clamp(last, 0.3, 1));
          else if (last < -0.05) put(F_LIFT, x, z, r, k * clamp(-last, 0.3, 1));
          else if (l > 1e-3) put(F_STREAM, x, z, r, 0.6 * k, B[o + 4] / l, B[o + 5] / l);
        } else if (mode === 1 && s > 0) put(F_BURST, x, z, r, clamp(str / 5.5, 0.3, 1));
      }
      const wh = world && world.hole;
      if (wh && wh[3] > 0.01) put(F_HOLE, wh[0], wh[1], 20, clamp(wh[3], 0, 1), 0, 0, (wh[5] || 0) - (engine.cloudBaseHere || 0));
    }
    engine.cloudForceN = n;
    // ---- the thunderhead: its rain and its bolts
    const sd = engine.cloudSeeds, bd = sd && sd.bodies, H = this.head;
    if (!bd) { H.on = false; return; }
    bd.headAt(H);
    if (!H.on || H.k < 0.12 || !P || !P.storms) { this._fallAge = 0; this._bolt = 0.6; return; }
    const o = P.storms, j = 36;
    if (!(P.falls[3] > 0) && !(o[j + 3] > 0)) {
      this._fallAge += dt;
      o[j] = H.x - wx; o[j + 1] = H.z - wz; o[j + 2] = Math.max(0.8 * H.r, 100); o[j + 3] = 0.01; o[j + 4] = 0.01; o[j + 5] = this._fallAge;
      o[j + 6] = 1; o[j + 7] = 0; o[j + 8] = H.held ? 1 : 0; o[j + 9] = 0; o[j + 10] = 0.2 + 0.7 * H.k; o[j + 11] = 1;
      P.falls[3] = 0.0012 * H.k;
    }
    this._bolt -= dt;
    if (this._bolt <= 0 && H.k > 0.3 && typeof P._strike === 'function') {
      const a = this._rnd() * 6.2832, d = Math.sqrt(this._rnd()) * 0.7 * H.r;
      P._strike(H.x - wx + Math.cos(a) * d, H.z - wz + Math.sin(a) * d, 0.45 + 0.55 * H.k, 6);
      this._bolt = (5 - 3.6 * H.k) * (0.5 + this._rnd());
    }
  }
}
