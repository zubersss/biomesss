// What the powers do to the clouds as bodies (2026-12-06; gpu/cloudbodies.js has the bodies, notes/clouds-small.md
// the record). Once a frame, right after the powers' own update, this READS what they are doing, the brushes (kind,
// mode, strength, place: the held one, the sky brush when the power is aimed at the clouds, and the pulses) and the
// black hole, and hands the engine a short list of forces for the clouds: a stream of wind, a whirl, the Gather, a
// Slam, a Crush, a Lift, the hole. Nothing of the powers' is changed but what the Gather's thunderhead needs, through
// what the powers already have: its rain falls through their wide-weather slot (slot 3 of Powers.storms with
// Powers.falls[3], as the Water's rain does, while that slot is free; else a slot the storms leave free), its bolts
// are the powers' own strikes (Powers._strike: the bolt, its light and its thunder), and the ball of water it is
// squeezed into is handed to the powers' balls (Powers.wb, game/waterball.js), and one of those let go is handed back
// as clouds. The rain clouds and the storm clouds rain and strike the same way (RAIN_CLOUD), and every bolt out of a
// cloud starts in it (Powers.cloudTop, from the clouds' base this hands the powers: Powers.cloudBaseAt).
import { FORCE_FLOATS, FORCE_MAX, F_STREAM, F_WHIRL, F_GATHER, F_HOLE, F_BURST, F_PRESS, F_LIFT, F_CHARGE, F_WET, F_COLD, F_TIME, F_CUT, F_HEAT, F_BODY } from '../gpu/cloudbodies.js';
import { SEED_PERIOD, SEED_COUNT, SEED_FLOATS, FREE_MAX } from '../gpu/cloudseeds.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// (the powers' numbers this reads: a wind's mode 0 a stream, 1 a whirl, 0.25 a storm's gusts, which do not push the
// clouds; gravity's mode 1 a Slam's pulse, 2 a gather, 3 sent one way, its last number then up -1 .. down +1; a
// gather's strength (4 + 30 x charge) x (1 + 1.2 x might) and its last number the might)
const WHOLE = 5e4;
// Storm clouds (charged by a storm held over them: CHARGE in gpu/cloudbodies.js) and rain clouds soaked past
// RAIN_CLOUD.bolt flash: a bolt out of the base of one of them every `every` seconds (a random share of it more or
// less) while any is charged past `least`, and a flash inside one of them (Powers._sheet) every `sheet` s between.
// (Until build 950 only the charged ones struck, and from 140 m over the ground whatever their base; none flashed.)
export const STORM_CLOUD = { every: [2.5, 6], least: 0.5, sheet: [0.8, 2.5] };
// RAIN CLOUDS (the owner on build 950: "the storm clouds should be darker and have rain and actually lighting coming
// out of them same for the rain ones"). A cloud the Water filled (gpu/cloudbodies.js WET: soaked past `wet[0]`, all
// of it at `wet[1]`) or a storm cloud (charged past `charge[0]`, all of it at `charge[1]`) rains out of its base. Up to
// `most` of them at once, the most loaded first (of those alike, the nearest the eye), each in a slot of Powers.storms
// the storms leave free, as rain only (kind 1, strength `least`: no thundercloud is stood on it, and the seeds round it
// are stacked next to nothing: gpu/cloudseeds.js setStorms), over `width` of the cloud's width (at least 60 m; the
// loaded clouds of a heap touching it rain into the same slot, which widens to take them, up to `wide` m). Its call,
// `call[0]` .. `call[1]`, loads the air over it (the sky's cloud field gathers, darkens and rains out there, as under
// a storm; the clouds' march draws a rain shaft under it), and `fall` m of water a second at the fullest comes down
// besides. (Until build 950 a soaked cloud only swelled and greyed, and a storm cloud only struck: no rain came out
// of either.)
export const RAIN_CLOUD = { wet: [0.35, 0.8], charge: [0.5, 0.9], most: 3, least: 0.01, width: 0.8, wide: 400, call: [0.3, 0.9], fall: 0.0008, bolt: 0.75 };
// The thunderhead's weather, by how dark and loaded it is (k 0..1, gpu/cloudbodies.js headAt: a storm from the first
// seconds of the Gather, HEAD.dark). It rains from k `least`: its call `call[0]` + `call[1]` k, and `fall` k m of
// water a second besides (half that once it is squeezed: the water goes into the ball). Lightning comes out of its base
// from k `bolt`: a strike every (`every[0]` - `every[1]` k) s (a random share more or less; 0.6 of that while it is
// squeezed), and a flash inside it every `sheet` s between. (Until build 950: rain at 0.0012 k, its call 0.2 + 0.7 k;
// bolts from k 0.3 every (5 - 3.6 k) s, from 140 m over the ground; but k grew only with the clouds it held, so a
// small gather was squeezed into a ball before it ever struck.)
export const HEAD_SKY = { least: 0.12, fall: 0.002, call: [0.3, 0.7], bolt: 0.45, every: [4.5, 3], sheet: [0.8, 2.2] };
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
    this._bolt = 1; this._sheet = 1; this._fallAge = 0; this._seed = 12345;
    // (the loaded clouds this frame, window m: x, z, radius, how loaded; and the slots they rain into: x, z, r, k)
    this._lx = new Float32Array(FREE_MAX); this._lz = new Float32Array(FREE_MAX); this._lr = new Float32Array(FREE_MAX); this._lk = new Float32Array(FREE_MAX);
    this._rain = new Float32Array(RAIN_CLOUD.most * 4); this._rainAge = 0;
    this._eng = null; this._baseFn = (x, z) => this._baseAt(x, z);
  }
  // The clouds' base over a spot (window m), window y: the layer's, lifted over high land as the seeds are there
  // (CloudSeeds.liftAt); null before the clouds are out. The powers' bolts out of a cloud start over it (Powers.cloudTop).
  _baseAt(x, z) {
    const e = this._eng, sd = e && e.cloudSeeds;
    if (!sd || !e.cloudBase) return null;
    const wp = e.worldPos, fx = x + (wp ? wp[0] : 0) - sd.drift[0], fz = z + (wp ? wp[1] : 0) - sd.drift[1];
    return e.cloudBase + (sd.liftAt ? sd.liftAt(fx - SEED_PERIOD * Math.floor(fx / SEED_PERIOD), fz - SEED_PERIOD * Math.floor(fz / SEED_PERIOD)) : 0);
  }
  // A free slot of Powers.storms (none taken by a storm, the Water's rain or a cloud's rain this frame), from `from` on; -1: none
  _free(P, from = 0) {
    const o = P.storms;
    for (let i = from; i < 4; i++) if (!(o[i * 12 + 3] > 0) && !(P.falls[i] > 0)) return i;
    return -1;
  }
  // Rain only, in slot i (see RAIN_CLOUD): x, z (window m), radius, its call, m of water a second besides, held (never
  // now: a held slot counts first for the sky's one storm tower, engine._skyPowers, and the thunderhead's rain, held
  // until build 950, took it from a real storm let go)
  _rainIn(P, i, x, z, r, call, fall, age, held) {
    const o = P.storms, j = i * 12;
    o[j] = x; o[j + 1] = z; o[j + 2] = r; o[j + 3] = RAIN_CLOUD.least; o[j + 4] = RAIN_CLOUD.least; o[j + 5] = age;
    o[j + 6] = 1; o[j + 7] = 0; o[j + 8] = held ? 1 : 0; o[j + 9] = 0; o[j + 10] = call; o[j + 11] = 1;
    P.falls[i] = fall;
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
    // ---- the thunderhead's ball of water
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
    // ---- the rain clouds and the storm clouds (RAIN_CLOUD): their rain, their bolts and their flashes
    if (P && P.storms) {
      if (P.cloudBaseAt !== this._baseFn) P.cloudBaseAt = this._baseFn;
      this._eng = engine;
      // (slots 0..2 are the storms'; what fell from them besides is this frame's to say)
      P.falls[0] = P.falls[1] = P.falls[2] = 0;
    }
    const RC = RAIN_CLOUD, d = sd.data, base = engine.cloudBase || 0;
    let nl = 0, nb = 0;
    for (let i = 0; i < bd.n; i++) {
      if (bd.isP[i] || (bd.head.on && i === bd.head.k)) continue;
      const lk = Math.max(ss(RC.wet[0], RC.wet[1], bd.wet[i]), ss(RC.charge[0], RC.charge[1], bd.ch[i])) * (1 - ss(0, 1, bd.out[i]));
      if (bd.ch[i] > STORM_CLOUD.least || bd.wet[i] > RC.bolt) nb++;
      if (lk < 0.05) { this._lk[i] = 0; continue; }
      const f = (SEED_COUNT + i) * SEED_FLOATS;
      this._lx[i] = nearWin((d[f] + sd.drift[0]) % SEED_PERIOD, wx, cx); this._lz[i] = nearWin((d[f + 1] + sd.drift[1]) % SEED_PERIOD, wz, cz);
      this._lr[i] = d[f + 2]; this._lk[i] = lk; nl++;
    }
    // (the most loaded first, of those alike the nearest; a loaded cloud touching one already raining rains into it)
    const R = this._rain; let m = 0;
    for (let pass = 0; pass < RC.most && nl > 0; pass++) {
      let best = -1, bs = 0;
      for (let i = 0; i < bd.n; i++) {
        const lk = this._lk[i]; if (lk <= 0 || bd.isP[i] || (bd.head.on && i === bd.head.k)) continue;
        let near = false;
        for (let q = 0; q < m; q++) if (Math.hypot(this._lx[i] - R[q * 4], this._lz[i] - R[q * 4 + 1]) < R[q * 4 + 2] + 0.5 * this._lr[i]) { near = true; break; }
        if (near) continue;
        const sc = lk / (1 + Math.hypot(this._lx[i] - cx, this._lz[i] - cz) / 3000);
        if (sc > bs) { bs = sc; best = i; }
      }
      if (best < 0) break;
      const q = m++ * 4; R[q] = this._lx[best]; R[q + 1] = this._lz[best]; R[q + 2] = Math.max(RC.width * this._lr[best], 60); R[q + 3] = this._lk[best];
    }
    for (let i = 0; i < bd.n && m > 0; i++) {
      const lk = this._lk[i]; if (lk <= 0 || bd.isP[i] || (bd.head.on && i === bd.head.k)) continue;
      for (let q = 0; q < m * 4; q += 4) {
        const dd = Math.hypot(this._lx[i] - R[q], this._lz[i] - R[q + 1]);
        if (dd < R[q + 2] + 0.5 * this._lr[i]) { R[q + 2] = Math.min(Math.max(R[q + 2], dd + RC.width * this._lr[i]), RC.wide); R[q + 3] = Math.max(R[q + 3], lk); break; }
      }
    }
    // ---- the thunderhead: its rain, its bolts and its flashes (HEAD_SKY)
    bd.headAt(H);
    const T = HEAD_SKY, headOn = H.on && H.k >= T.least && P && P.storms;
    let headSlot = -1;
    if (headOn) {
      headSlot = this._free(P, 3); if (headSlot < 0) headSlot = this._free(P, 0);
      if (headSlot >= 0) {
        this._fallAge += dt;
        this._rainIn(P, headSlot, nearWin(H.x, wx, cx), nearWin(H.z, wz, cz), Math.max(0.8 * H.r, 60), T.call[0] + T.call[1] * H.k, T.fall * H.k * (1 - 0.5 * (H.sq || 0)), this._fallAge, false);
      }
    } else this._fallAge = 0;
    if (m > 0 && P && P.storms) {
      this._rainAge += dt;
      for (let q = 0; q < m * 4; q += 4) {
        const i = this._free(P, 0); if (i < 0) break;
        this._rainIn(P, i, R[q], R[q + 1], R[q + 2], RC.call[0] + (RC.call[1] - RC.call[0]) * R[q + 3], RC.fall * R[q + 3], this._rainAge, false);
      }
    } else this._rainAge = 0;
    if (!P || typeof P._strike !== 'function') return;
    // (the storm clouds and the soaked ones flash: one bolt out of the base of one of them now and then, and flashes
    // inside them between)
    this._stormBolt = (this._stormBolt ?? 1) - dt; this._cloudSheet = (this._cloudSheet ?? 1) - dt;
    if (nb > 0 && (this._stormBolt <= 0 || this._cloudSheet <= 0)) {
      let k = -1, c = 0;
      for (let i = 0; i < bd.n; i++) if ((bd.ch[i] > STORM_CLOUD.least || bd.wet[i] > RC.bolt) && !bd.isP[i] && !(bd.head.on && i === bd.head.k)) { c++; if (this._rnd() * c < 1) k = i; }
      if (k >= 0) {
        const f = (SEED_COUNT + k) * SEED_FLOATS, a = this._rnd() * 6.2832, dd = Math.sqrt(this._rnd()) * 0.6 * d[f + 2];
        const x = nearWin((d[f] + sd.drift[0]) % SEED_PERIOD, wx, cx) + Math.cos(a) * dd, z = nearWin((d[f + 1] + sd.drift[1]) % SEED_PERIOD, wz, cz) + Math.sin(a) * dd;
        const pw = 0.4 + 0.5 * Math.max(bd.ch[k], bd.wet[k]);
        // (one far off lights the sky less, as a storm's: from all of it within 300 m to none at 2.5 km)
        const lit = 1 - ss(300, 2500, Math.hypot(x - cx, z - cz));
        if (this._stormBolt <= 0) P._strike(x, z, pw, 6, lit, null, P.cloudTop(x, z, base ? base + d[f + 5] : null));
        else P._sheet(x, z, pw, lit);
      }
    }
    if (this._stormBolt <= 0) this._stormBolt = STORM_CLOUD.every[0] + (STORM_CLOUD.every[1] - STORM_CLOUD.every[0]) * this._rnd();
    if (this._cloudSheet <= 0) this._cloudSheet = STORM_CLOUD.sheet[0] + (STORM_CLOUD.sheet[1] - STORM_CLOUD.sheet[0]) * this._rnd();
    if (!headOn) { this._bolt = 0.6; this._sheet = 0.3; return; }
    this._bolt -= dt; this._sheet -= dt;
    if ((this._bolt <= 0 || this._sheet <= 0) && H.k > T.bolt) {
      const a = this._rnd() * 6.2832, dd = Math.sqrt(this._rnd()) * 0.7 * H.r, x = nearWin(H.x, wx, cx) + Math.cos(a) * dd, z = nearWin(H.z, wz, cz) + Math.sin(a) * dd;
      if (this._bolt <= 0) {
        P._strike(x, z, 0.45 + 0.55 * H.k, 6, 1, null, P.cloudTop(x, z, base ? base + (H.base || 0) : null));
        this._bolt = (T.every[0] - T.every[1] * H.k) * (0.6 + 0.8 * this._rnd()) * (H.sq > 0 ? 0.6 : 1);
      } else P._sheet(x, z, 0.4 + 0.6 * H.k, 1);
    }
    if (this._sheet <= 0) this._sheet = T.sheet[0] + (T.sheet[1] - T.sheet[0]) * this._rnd();
  }
}
