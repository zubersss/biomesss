// What the powers do to the clouds as bodies (2026-12-06; gpu/cloudbodies.js has the bodies, notes/clouds-small.md
// the record). Once a frame, right after the powers' own update, this READS what they are doing, the brushes (kind,
// mode, strength, place: the held one, the sky brush when the power is aimed at the clouds, and the pulses) and the
// black hole, and hands the engine a short list of forces for the clouds: a stream of wind, a whirl, the Gather, a
// Slam, a Crush, a Lift, the hole. Nothing of the powers' is changed but what the Gather's thunderhead needs, through
// what the powers already have: its rain falls through their wide-weather slot (slot 3 of Powers.storms with
// Powers.falls[3], as the Water's rain does, and only while that slot is free), its bolts are the powers' own strikes
// (Powers._strike: the bolt, its light and its thunder), and the ball of water it is squeezed into is handed to the
// powers' balls (Powers.wb, game/waterball.js), and one of those let go is handed back as clouds.
import { FORCE_FLOATS, FORCE_MAX, F_STREAM, F_WHIRL, F_GATHER, F_HOLE, F_BURST, F_PRESS, F_LIFT, F_CHARGE, F_WET, F_COLD, F_TIME, F_CUT, F_HEAT, F_BODY } from '../gpu/cloudbodies.js';
import { SEED_PERIOD, SEED_COUNT, SEED_FLOATS } from '../gpu/cloudseeds.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// (the powers' numbers this reads: a wind's mode 0 a stream, 1 a whirl, 0.25 a storm's gusts, which do not push the
// clouds; gravity's mode 1 a Slam's pulse, 2 a gather, 3 sent one way, its last number then up -1 .. down +1; a
// gather's strength (4 + 30 x charge) x (1 + 1.2 x might) and its last number the might)
const WHOLE = 5e4;
// Storm clouds (charged by a storm held over them: CHARGE in gpu/cloudbodies.js) flash: a bolt from one of them
// every `every` seconds (a random share of it more or less) while any is charged past `least`.
export const STORM_CLOUD = { every: [2.5, 6], least: 0.5 };
// The player's own body flying through the clouds (the owner on build 946: the clouds should react "through touch"
// as the people and animals do): flying faster than `least` m/s, between `low` and `high` m over the ground, it
// shoves the clouds it is in aside (gpu/cloudbodies.js F_BODY); `r` m: how wide it takes hold.
export const BODY_CLOUD = { least: 6, low: 35, high: 280, r: 30 };
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// (a place of the clouds' drifting frame, WORLD m modulo the seeds' period, as the window's metres nearest the eye)
const nearWin = (v, w, c) => { const d = v - w - c; return c + d - SEED_PERIOD * Math.round(d / SEED_PERIOD); };

export class CloudPush {
  constructor() {
    this.on = true;              // (false: the clouds are left alone; tests)
    this.head = { on: false, k: 0 };
    this._bolt = 1; this._fallAge = 0; this._seed = 12345;
  }
  _rnd() { let s = this._seed; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; this._seed = s; return s / 4294967296; }

  // powers; world (the black hole as the game hands it over: world.hole = x, z, reach, pull, -, y); engine; camera
  // (a whole-map cast acts round the eye); mistIs: the number of the Mist among the powers (its sky brush is a
  // gather's, and breeds cloud: not a pull); player: the player (flying through the clouds shoves them aside).
  update(dt, powers, world, engine, camera, mistIs = -1, player = null) {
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
        if (!(str > 0)) continue;
        // (water and ice aimed at the clouds fall from there onto the ground under it: their held brush is there, and
        // the clouds over it take the water and the cold; bent time reaches the clouds over it wherever it is)
        if (s === 0 && P.air && P.air.on && (kind === 3 || kind === 7 || kind === 5)) {
          put(kind === 5 ? F_COLD : F_WET, B[o], B[o + 1], Math.min(B[o + 2], 600), kind === 5 ? clamp(B[o + 7], 0.4, 1) : clamp(B[o + 11], 0.4, 1));
          continue;
        }
        if (kind === 16) { if (B[o + 4] === 0 && B[o + 5] === 0 && B[o + 2] < WHOLE) put(F_TIME, B[o], B[o + 1], Math.min(B[o + 2], 500), clamp(str, 0, 11), 0, 0, Math.round(B[o + 7])); continue; }
        // (heat and flame: the clouds over them boil up, as hot as the fire is wide and has burnt, as its mark does)
        if (kind === 2) {
          const r0 = B[o + 2], all = r0 >= WHOLE, k = ss(0.05, 0.5, B[o + 11]) * (0.4 + 0.6 * clamp((r0 - 4) / 30, 0, 1));
          if (k > 0.05) put(F_HEAT, all && camera ? camera.x : B[o], all && camera ? camera.z : B[o + 1], all ? 700 : Math.min(r0, 600), k);
          continue;
        }
        if (kind !== 1 && kind !== 4) continue;
        const mode = B[o + 7], whole = B[o + 2] >= WHOLE, last = B[o + 11];
        const x = whole && camera ? camera.x : B[o], z = whole && camera ? camera.z : B[o + 1], r = whole ? 700 : Math.min(B[o + 2], 600);
        if (kind === 1) {
          if (mode > 0.2 && mode < 0.3) continue;
          if (mode < 0.5) { const l = Math.hypot(B[o + 4], B[o + 5]); if (l > 1e-3) put(F_STREAM, x, z, r, clamp(str / 30, 0.25, 1.2), B[o + 4] / l, B[o + 5] / l); }
          else put(F_WHIRL, x, z, r, clamp(str / 50, 0.25, 1.4));
        } else if (mode === 2) {
          // (the Gather takes clouds only when it is aimed at them, and only those inside its ring there: a gather on
          // the ground leaves the sky alone)
          if (!sky || (s === 0 && P.active === mistIs)) continue;
          put(F_GATHER, x, z, r, clamp((str / (1 + 1.2 * clamp(last, 0, 1)) - 4) / 30, 0, 1), 0, 0, clamp(last, 0, 1));
        } else if (mode === 3) {
          const l = Math.hypot(B[o + 4], B[o + 5]), k = clamp(str / 20, 0.3, 1);
          if (last > 0.05) put(F_PRESS, x, z, r, k * clamp(last, 0.3, 1));
          else if (last < -0.05) put(F_LIFT, x, z, r, k * clamp(-last, 0.3, 1));
          else if (l > 1e-3) put(F_STREAM, x, z, r, 0.6 * k, B[o + 4] / l, B[o + 5] / l);
        } else if (mode === 1 && s > 0) put(F_BURST, x, z, r, clamp(str / 5.5, 0.3, 1));
      }
      // (the player flying through the clouds: see BODY_CLOUD)
      if (player && player.flying) {
        const sp = Math.hypot(player.vx || 0, player.vz || 0), above = player.y - (P._height ? P._height(player.x, player.z) : 0);
        if (sp > BODY_CLOUD.least && above > BODY_CLOUD.low && above < BODY_CLOUD.high)
          put(F_BODY, player.x, player.z, BODY_CLOUD.r, clamp(sp / 40, 0, 1), player.vx / sp, player.vz / sp, sp);
      }
      const wh = world && world.hole;
      if (wh && wh[3] > 0.01) put(F_HOLE, wh[0], wh[1], 20, clamp(wh[3], 0, 1), 0, 0, (wh[5] || 0) - (engine.cloudBaseHere || 0));
      // the Sword's cuts in the sky: the clouds on the line in halves, while the cut is fresh
      const cc = engine.cloudCuts;
      if (cc) for (let i = 0; i < 2; i++) {
        const j = i * 8; if (!(cc[j + 6] > 0)) continue;
        const ux = cc[j + 2] - cc[j], uz = cc[j + 3] - cc[j + 1], L = Math.hypot(ux, uz); if (L < 1) continue;
        put(F_CUT, cc[j] - wx, cc[j + 1] - wz, L, cc[j + 7] - cc[j + 6] < 1.5 ? 1 : 0, ux / L, uz / L, cc[j + 4]);
      }
      // lightning poured into clouds: each storm (not the Water's rain) charges the clouds under it (the whole map's:
      // those round the eye)
      const so = P.storms;
      if (so) for (let i = 0; i < 3; i++) {
        const j = i * 12; if (!(so[j + 3] > 0.05) || so[j + 11] > 0.5) continue;
        const all = so[j + 9] > 0.5;
        put(F_CHARGE, all && camera ? camera.x : so[j], all && camera ? camera.z : so[j + 1], all ? 1500 : so[j + 2], clamp(so[j + 3], 0, 1));
      }
    }
    engine.cloudForceN = n;
    // ---- the thunderhead: its rain and its bolts
    const sd = engine.cloudSeeds, bd = sd && sd.bodies, H = this.head;
    if (!bd) { H.on = false; return; }
    const cx = camera ? camera.x : 0, cz = camera ? camera.z : 0;
    // (the thunderhead squeezed into a ball of water: the powers' from now on, at the aim; what the Gather still brings
    // in swells it; one let go is clouds again)
    const wb = P && P.wb;
    if (wb) {
      for (const u of bd.formed) {
        const x = nearWin(u.x, wx, cx), z = nearWin(u.z, wz, cz), y = P.air && P.air.on ? P.air.y : (engine.cloudBaseHere || 600);
        wb.form(x, y, z, u.n); this.lastBall = { x, y, z, n: u.n };
      }
      if (bd.fed > 0) wb.feed(bd.fed);
      for (const u of wb.expands) bd.expand(u.x + wx, u.z + wz, u.n);
      wb.expands.length = 0;
      bd.ballHeld = !!wb.hand;
    }
    bd.formed.length = 0; bd.fed = 0;
    // (storm clouds flash, one bolt from under one of them now and then)
    this._stormBolt = (this._stormBolt ?? 1) - dt;
    if (this._stormBolt <= 0 && P && typeof P._strike === 'function') {
      let k = -1, c = 0;
      for (let i = 0; i < bd.n; i++) if (bd.ch[i] > STORM_CLOUD.least && i !== bd.head.k) { c++; if (this._rnd() * c < 1) k = i; }
      if (k >= 0) {
        const f = (SEED_COUNT + k) * SEED_FLOATS, a = this._rnd() * 6.2832, d = Math.sqrt(this._rnd()) * 0.6 * sd.data[f + 2];
        const x = nearWin((sd.data[f] + sd.drift[0]) % SEED_PERIOD, wx, cx) + Math.cos(a) * d, z = nearWin((sd.data[f + 1] + sd.drift[1]) % SEED_PERIOD, wz, cz) + Math.sin(a) * d;
        P._strike(x, z, 0.4 + 0.5 * bd.ch[k], 6);
      }
      this._stormBolt = STORM_CLOUD.every[0] + (STORM_CLOUD.every[1] - STORM_CLOUD.every[0]) * this._rnd();
    }
    bd.headAt(H);
    if (!H.on || H.k < 0.12 || !P || !P.storms) { this._fallAge = 0; this._bolt = 0.6; return; }
    const o = P.storms, j = 36;
    if (!(P.falls[3] > 0) && !(o[j + 3] > 0)) {
      this._fallAge += dt;
      o[j] = nearWin(H.x, wx, cx); o[j + 1] = nearWin(H.z, wz, cz); o[j + 2] = Math.max(0.8 * H.r, 60); o[j + 3] = 0.01; o[j + 4] = 0.01; o[j + 5] = this._fallAge;
      o[j + 6] = 1; o[j + 7] = 0; o[j + 8] = H.held ? 1 : 0; o[j + 9] = 0; o[j + 10] = 0.2 + 0.7 * H.k; o[j + 11] = 1;
      P.falls[3] = 0.0012 * H.k;
    }
    this._bolt -= dt;
    if (this._bolt <= 0 && H.k > 0.3 && typeof P._strike === 'function') {
      const a = this._rnd() * 6.2832, d = Math.sqrt(this._rnd()) * 0.7 * H.r;
      P._strike(nearWin(H.x, wx, cx) + Math.cos(a) * d, nearWin(H.z, wz, cz) + Math.sin(a) * d, 0.45 + 0.55 * H.k, 6);
      this._bolt = (5 - 3.6 * H.k) * (0.5 + this._rnd());
    }
  }
}
