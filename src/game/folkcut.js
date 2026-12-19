// The Sword's cut through what stands on the land: people, animals, houses and thrown things (the package
// sword-things; the design is tools/workflows/sword/DESIGN.md, sections 5.11, 9.1 and 9.2).
//
// Each frame src/game/folk.js hands this the Sword's events (sword.events, nEvents) and its ward. Whatever a stroke
// passes through comes apart along the stroke's own plane (eventPlane, the shared head in sword.js):
// - a creature is taken out of the world as a swallowed one is (folk._swallowed), and two HALVES take its place: its
//   frozen draw row, cut by the plane carried into its own frame. They stand still a moment (0.25 s, and the event's
//   delay: an Iaido Dash holds everything 0.6 s), then come apart by the plane's lie: a level cut slides the top off
//   and the rest topples; an upright cut topples both halves away from the plane; between, the upper half slides down
//   the cut and the other topples. They rest on the Sword's floors (they fall into cuts) and lie for ten minutes, or
//   until their place in the pool is wanted.
// - a house is hidden and two halves of it move by the plane's lie (a level cut slides the roof and upper walls 3 m off
//   and drops them; an upright one parts the halves and sinks them); after 8 s the house shows again as rubble.
// - a shot in flight becomes two pieces that fall and lie for 10 s.
// - a piece already cut is knocked 2 m along the stroke's normal; an animal's half, a house half or a shot piece whose
//   second plane is still free is cut once more.
// Then the folk's one door is told (folk.happened, folk-blame's): once per event that touched anything or passed near
// a creature, and once per frame in which the ward severed anything. Nothing here decides blame.
//
// No garbage per frame: every pool is made once. Coordinates are the window's (as the player's).
import { EV, E_CUT, E_THING, K_LEVEL, K_SHAFT, F_PENDING, endsOf,
  V_TYPE, V_REC, V_KIND, V_X0, V_Z0, V_X1, V_Z1, V_HALF, V_DEPTH, V_Y, V_DELAY, V_A0, V_A1, V_FLAGS, eventHits, eventPlane } from './sword.js';
import { layout } from './villages.js';
import { REVIVE, RUSH } from './powers.js';
import { folkBody, MAX_HALVES, CUT_FLOATS, MAX_HOUSE_HALVES, HOUSE_CUT_FLOATS, MAX_SHOT_HALVES, SHOT_CUT_FLOATS } from '../gpu/folk.js';

export const MAX_BODIES = 24;
export { MAX_HALVES, CUT_FLOATS, MAX_HOUSE_HALVES, HOUSE_CUT_FLOATS, MAX_SHOT_HALVES, SHOT_CUT_FLOATS };
// What the drawing gets per half (FolkDraw.drawCut, gpu/folk.js):
// creature halves: 0..23 its frozen row (as Folk.fill writes it) | 24..26 where its frame's origin (the feet) is now |
//   27..35 its frame's turn now (3 x 3, rows) | 36..39 the plane in its frame (x right, y up, -z forward; m at size 1;
//   it keeps n.p + d < 0) | 40..43 the second plane (0: none) | 44 its place in the pool | 45 its serial (the pose is
//   worked out once per serial) | 46 how much of it is left (1, down to 0 as rewind takes it) | 47 family (0 people,
//   1 animals, 2 birds and rabbits)
// house halves: 0..15 the house's row, moved | 16..19 the plane, house frame (m, from y; before its yaw) | 20..23 second
// shot pieces: 0..7 the shot's row, moved | 8..11 the plane in its own frame (x across, y along it, z across; m) | 12..15

const G = 9.8, STILL = 0.25, LIFE = 600, TOPPLE = 0.6, LEAN = 1.45;
const hyp = (a, b) => Math.sqrt(a * a + b * b);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = t => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

// ---- small 3 x 3 rotations (rows), in place
function setYaw(M, yaw) { const c = Math.cos(yaw), s = Math.sin(yaw); M[0] = c; M[1] = 0; M[2] = -s; M[3] = 0; M[4] = 1; M[5] = 0; M[6] = s; M[7] = 0; M[8] = c; }
// about the unit axis (ax, ay, az) by th
function setAxis(M, ax, ay, az, th) {
  const c = Math.cos(th), s = Math.sin(th), k = 1 - c;
  M[0] = c + ax * ax * k; M[1] = ax * ay * k - az * s; M[2] = ax * az * k + ay * s;
  M[3] = ay * ax * k + az * s; M[4] = c + ay * ay * k; M[5] = ay * az * k - ax * s;
  M[6] = az * ax * k - ay * s; M[7] = az * ay * k + ax * s; M[8] = c + az * az * k;
}
function mul(O, A, B) {      // O = A B (O may not be A or B)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) O[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
}
// v' = M v, into out at o
function apply(M, x, y, z, out, o) { out[o] = M[0] * x + M[1] * y + M[2] * z; out[o + 1] = M[3] * x + M[4] * y + M[5] * z; out[o + 2] = M[6] * x + M[7] * y + M[8] * z; }

function newHalf() {
  return { on: false, born: 0, sid: 0, row: new Float32Array(24), person: false, fam: 0, kind: 0, s: 1, H: 1, R: 0.5,
    pl: new Float64Array(4), pl2: new Float64Array(4), P0: new Float64Array(3), M0: new Float64Array(9), P: new Float64Array(3), M: new Float64Array(9),
    al: new Float64Array(3), A0: new Float64Array(3), mode: 0, delay: 0, t: 0, dx: 0, dz: 0, edge: 0.3, restH: 0.2, y0: 0,
    ax: 0, az: 0, px: 0, py: 0, pz: 0, lean: LEAN, wait: 0, sink: 0, sinkV: 0, fell: 0, sx: 0, sz: 0,
    kt: -1, kx: 0, kz: 0, spin: 0, fade: 1, age: 0, rest: false, restDt: 0, lost: 0, rv: 0, going: false };
}
function newHouseHalf() {
  return { on: false, born: 0, h: null, row: new Float32Array(16), pl: new Float64Array(4), pl2: new Float64Array(4),
    x0: 0, y0: 0, z0: 0, x: 0, y: 0, z: 0, mode: 0, dx: 0, dz: 0, t: 0, delay: 0, yc: 0, drop: 0, dropV: 0 };
}
function newShotHalf() {
  return { on: false, born: 0, row: new Float32Array(8), pl: new Float64Array(4), pl2: new Float64Array(4),
    vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, life: 0, stuck: false, len: 1, delay: 0, hx: 0, hz: 1, ph: 0 };
}

export class FolkCut {
  constructor(folk) {
    this.folk = folk;
    this.halves = []; for (let i = 0; i < MAX_HALVES; i++) this.halves.push(newHalf());
    this.houseHalves = []; for (let i = 0; i < MAX_HOUSE_HALVES; i++) this.houseHalves.push(newHouseHalf());
    this.shotHalves = []; for (let i = 0; i < MAX_SHOT_HALVES; i++) this.shotHalves.push(newShotHalf());
    this.serial = 0; this._frame = 0;
    // the frame's cuts, before bodies are given out (the nearest MAX_BODIES to the eye get them)
    this._cand = []; this._candPl = new Float64Array(256 * 4); this._candD = new Float64Array(256 * 4);
    this._order = new Int32Array(256); this._nCand = 0;
    this.hurt = [];                                     // (the door's: one array, used again by every call)
    this._door = { kind: 'sword', fromPlayer: true, harm: 0, hurt: null, x: 0, z: 0, r: 0, x0: 0, z0: 0 };
    this._doorS = { kind: 'sword', fromPlayer: true, harm: 0, hurt: null, x: 0, z: 0, r: 0 };   // (one without a start: a disc)
    this._pl = new Float64Array(4); this._pl2 = new Float64Array(4); this._M = new Float64Array(9); this._M2 = new Float64Array(9); this._v = new Float64Array(3);
    // each kind's size at 1 (folkBody), worked out once
    this._body = []; for (let k = 0; k < 21; k++) this._body.push(folkBody(k));
    this.stats = { cut: 0, houses: 0, shots: 0, knocked: 0, doors: 0, wardDoors: 0, asleep: 0 };
    this.calls = [];                                    // (for tests: what the door was told, when folk.cutLog is set)
  }
  clear() {
    for (const q of this.halves) q.on = false;
    for (const q of this.houseHalves) { if (q.on && q.h) q.h.cut = false; q.on = false; q.h = null; }
    for (const q of this.shotHalves) q.on = false;
    this._nCand = 0; this.hurt.length = 0;
  }
  // Behind the loading screen (Folk.warm): the cut's code run once, so that the first strokes of play find it ready.
  // Measured settled in the browser, the first stroke's cut cost 3-9 ms of compiling and the next 1-2 ms, against
  // 0.2 ms warm. A person and an animal are made for it on a clear spot 60-200 m from the player, cut by a One Line
  // of its own (not the Sword's events: the door is not told, no village counts them), and a house's halves are made
  // and put back; their halves fall for 1.5 s and are drawn in the warm-up's frames, then cleared (clearWarm).
  warm(ctx, sw) {
    const F = this.folk, map = F.map, p = ctx.player;
    if (!sw || !F.enabled || !p || this._warmEv) return;
    const ev = this._warmEv = new Float32Array(EV);
    let x = 0, z = 0, ok = false;
    for (let t = 0; t < 24 && !ok; t++) {
      const a = t * 2.39996, d = 60 + (t % 6) * 28;
      x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; ok = map.inside ? map.inside(x, z, 40) : true;
      for (const c of F.creatures) if (ok && !c.gone && hyp(c.x - x, c.z - z) < 10) ok = false;
      for (const h of F.houses) if (ok && hyp(h.x - x, h.z - z) < h.rad + 10) ok = false;
    }
    if (!ok) return;
    const stats = Object.assign({}, this.stats), made = [F.spawn(0, x, z), F.spawn(11, x + 3, z + 0.3)];
    const g = map.solidAt(x, z);
    ev[V_TYPE] = E_CUT; ev[V_REC] = -1; ev[V_KIND] = 0; ev[V_X0] = x - 3; ev[V_Z0] = z - 0.4; ev[V_X1] = x + 6; ev[V_Z1] = z + 0.8;
    ev[V_HALF] = 0.15; ev[V_DEPTH] = 12; ev[V_Y] = g + 40; ev[V_A0] = 1e4;
    this.hurt.length = 0;
    this._cutEvent(ctx, sw, ev, 0);
    // a house's halves (a real house, put back as it was)
    const h = F.houses.find(h => !h.cut && h.damage < 0.3);
    if (h) {
      const cut = h.cut, dmg = h.damage;
      eventPlane(ev, 0, h.x, h.y + h.hh * 0.5, h.z, h.seed, this._pl); this._pl[3] = -(this._pl[0] * h.x + this._pl[1] * (h.y + h.hh * 0.5) + this._pl[2] * h.z);
      this._cutHouse(h, this._pl, ev, 0);
      this._warmHouse = { h, cut, dmg };
    }
    this._giveBodies(ctx);
    for (let i = 0; i < 45; i++) { this.bodies(1 / 30, sw); if (i === 20) this._knockPieces(ev, 0, Infinity); }
    this.hurt.length = 0;
    for (const c of made) if (c) c.gone = true;
    // (the warm-up's two are not among the lost: Revive must not bring them back)
    if (F.lost) for (const e of F.lost) for (const c of made) if (c && c.lostId === e.id) e.on = false;
    for (const q of this.halves) q.lost = 0;
    Object.assign(this.stats, stats);
  }
  clearWarm() {
    if (!this._warmEv) return;
    this.clear();
    const w = this._warmHouse; if (w) { w.h.cut = w.cut; w.h.damage = w.dmg; this._warmHouse = null; }
  }
  get live() { let n = 0; for (const q of this.halves) if (q.on) n++; return n; }

  // ---------------------------------------------------------------------------------------------------------------
  // The frame's cuts (Folk._sever)
  sever(ctx, sw) {
    const F = this.folk;
    this._nCand = 0;
    if (!sw || !F.enabled) return;
    const ev = sw.events, n = Math.min(sw.nEvents | 0, (ev.length / EV) | 0), ward = sw.ward, wm = ward ? ward[3] | 0 : 0;
    // creatures that fall 8 m into a live rift are gone (a rift's floor is the ground less 1e4)
    for (const c of F.creatures) if (c.air && !c.gone && !c.K.bird) {
      const g = F.map.solidAt(c.x, c.z);
      if (c.y < g - 8 && sw.floorAt(c.x, c.z, g, true) < g - 1000) F._swallowed(c);
    }
    if (!n && !wm) return;
    for (let k = 0; k < n; k++) {
      const o = k * EV, type = ev[o + V_TYPE];
      if (type !== E_CUT && type !== E_THING) continue;
      if (type === E_CUT && ((ev[o + V_FLAGS] | 0) & F_PENDING)) continue;     // (hung in stopped time: nothing cut yet)
      this.hurt.length = 0;
      const touched = this._cutEvent(ctx, sw, ev, k);
      this._cutAsleep(ev, k);
      this._tell(ctx, sw, ev, k, touched);
    }
    if (wm) this._ward(ctx, sw, ward);
    this._giveBodies(ctx, sw);
  }

  // One event: creatures, houses, shots and pieces already cut. Returns whether it touched anything.
  _cutEvent(ctx, sw, ev, k) {
    const F = this.folk, o = k * EV, kind = ev[o + V_KIND], level = ev[o + V_TYPE] === E_CUT && kind === K_LEVEL, pl = this._pl;
    let touched = false;
    this._made = this.serial;                         // (pieces made from here on are this stroke's own: not knocked by it)
    for (const c of F.creatures) {
      if (c.gone || c.hidden) continue;
      // (lying down, knocked over or at rest, it is as high as it is broad, not as it stands)
      const B = this._body[c.kind] || this._body[0], s = c.scale, H = (this._lying(c) ? Math.max(B.width, 0.4) : B.height) * s;
      const r = (c.K.person ? 0.3 : 0.5 * Math.max(B.width, B.length * 0.7)) * s;
      if (!eventHits(ev, k, c.x, c.y, c.y + H, c.z, r)) continue;
      // (standing wholly above a level cut: not cut; the ground under it is taken away, and it falls onto the shelf)
      if (level && c.y >= ev[o + V_Y] - 0.02) continue;
      eventPlane(ev, k, c.x, c.y + B.middle * s, c.z, c.seed, pl);
      this._cutCreature(c, pl, ev, k, ev[o + V_DELAY]);
      touched = true;
    }
    for (const h of F.houses) {
      if (h.cut || h.damage > 0.7) continue;
      const top = h.y + h.hh + 2.5, r = 0.42 * hyp(h.w, h.d);
      if (!eventHits(ev, k, h.x, h.y - 0.3, top, h.z, r)) continue;
      if (level && h.y >= ev[o + V_Y]) {
        // (wholly above a level cut: the house drops onto the shelf, as rubble at once)
        h.y = ev[o + V_Y]; h.damage = 1; this.hurt.push(h); touched = true; continue;
      }
      eventPlane(ev, k, h.x, h.y + h.hh * 0.5, h.z, h.seed, pl);
      // (the plane must pass through the house's box: a thin stroke that runs beside it leaves it whole; a shaft's
      // plane, which runs through the shaft's middle, is moved through the house's)
      {
        const c = Math.cos(h.yaw), sn = Math.sin(h.yaw), lx = c * pl[0] + sn * pl[2], lz = -sn * pl[0] + c * pl[2], hy = (h.hh + 2.5) * 0.5;
        const dc = pl[0] * h.x + pl[1] * (h.y + hy) + pl[2] * h.z + pl[3], ext = Math.abs(lx) * h.w * 0.5 + Math.abs(lz) * h.d * 0.5 + Math.abs(pl[1]) * hy;
        const thin = ev[o + V_TYPE] === E_THING || (kind !== K_SHAFT && kind !== K_LEVEL && ev[o + V_HALF] < 1.2);
        if (Math.abs(dc) > ext) { if (thin) continue; pl[3] -= dc; }
        else if (kind === K_SHAFT && Math.abs(dc) > ext * 0.8) pl[3] -= dc;
      }
      if (this._cutHouse(h, pl, ev, k)) touched = true;
      // (those hiding in it are cut with it)
      for (const c of F.creatures) {
        if (c.gone || !c.hidden || c.inside !== h) continue;
        c.hidden = false; c.inside = null; c.x = h.x + (Math.random() - 0.5) * h.w * 0.4; c.z = h.z + (Math.random() - 0.5) * h.d * 0.4; c.y = h.y;
        const B = this._body[c.kind] || this._body[0], dc = pl[0] * c.x + pl[1] * (c.y + B.middle * c.scale) + pl[2] * c.z + pl[3];
        this._pl2.set(pl); if (Math.abs(this._pl2[1]) < 0.7) this._pl2[3] -= dc;      // (through it, wherever it stood inside)
        this._cutCreature(c, this._pl2, ev, k, ev[o + V_DELAY]);
      }
    }
    for (const s of F.shots) {
      if (s.gone || s.stuck) continue;
      const sp = hyp(s.vx, s.vz) / 30;
      if (!eventHits(ev, k, s.x, s.y - 0.4, s.y + 0.4, s.z, 0.4 + sp) || (level && s.y - 0.4 >= ev[o + V_Y])) continue;
      eventPlane(ev, k, s.x, s.y, s.z, 0.5, pl);
      this._cutShot(s, pl);
      touched = true;
    }
    if (this._knockPieces(ev, k, level ? ev[o + V_Y] : Infinity)) touched = true;
    return touched;
  }

  // A creature cut by the world plane pl: out of the world (as a swallowed one), its halves given out at the frame's end
  _cutCreature(c, pl, ev, k, delay) {
    const F = this.folk, B = this._body[c.kind] || this._body[0], s = c.scale;
    // (the plane must cross the body: when it passes outside it, as a bore's off to one side may, through its middle)
    const cx = c.x, cy = c.y + B.middle * s, cz = c.z;
    const dc = pl[0] * cx + pl[1] * cy + pl[2] * cz + pl[3], side = c.K.person ? 0.25 : 0.5 * Math.max(B.width, B.length);
    const reach = (hyp(pl[0], pl[2]) * side + Math.abs(pl[1]) * B.height * 0.5) * s;
    if (Math.abs(pl[1]) < 0.7 && Math.abs(dc) > reach * 0.95) pl[3] -= dc;      // (a level plane is never moved: low is low)
    F._swallowed(c);
    this.hurt.push(c);
    this.stats.cut++;
    if (this._nCand >= 256) return;
    const j = this._nCand++;
    this._cand[j] = c;
    this._candPl[j * 4] = pl[0]; this._candPl[j * 4 + 1] = pl[1]; this._candPl[j * 4 + 2] = pl[2]; this._candPl[j * 4 + 3] = pl[3];
    // the stroke's way here (a sector's turning way; a path's own), and how long they stand still
    let dx = 0, dz = 0;
    if (ev && k >= 0) {
      const o = k * EV;
      if (ev[o + V_TYPE] === E_CUT && ev[o + V_KIND] === K_LEVEL) {
        const a = Math.atan2(c.z - ev[o + V_Z0], c.x - ev[o + V_X0]), sg = ev[o + V_A1] < 0 ? -1 : 1;
        dx = -Math.sin(a) * sg; dz = Math.cos(a) * sg;
      } else { dx = ev[o + V_X1] - ev[o + V_X0]; dz = ev[o + V_Z1] - ev[o + V_Z0]; }
    }
    const l = hyp(dx, dz); if (l > 1e-6) { dx /= l; dz /= l; } else { dx = Math.sin(c.yaw); dz = -Math.cos(c.yaw); }
    this._candD[j * 4] = dx; this._candD[j * 4 + 1] = dz; this._candD[j * 4 + 2] = delay || 0; this._candD[j * 4 + 3] = 0;
  }

  // The frame's cut creatures get bodies: all of them, or the MAX_BODIES nearest the eye
  _giveBodies(ctx) {
    const n = this._nCand; if (!n) return;
    const ord = this._order, cam = ctx.cam || ctx.player;
    for (let i = 0; i < n; i++) ord[i] = i;
    if (n > MAX_BODIES && cam) {
      const C = this._cand, d = i => { const c = C[i]; return (c.x - cam.x) * (c.x - cam.x) + (c.z - cam.z) * (c.z - cam.z); };
      // (a few hundred at most, once on a frame of a great cut: insertion sort, no garbage)
      for (let i = 1; i < n; i++) { const v = ord[i], dv = d(v); let j = i - 1; while (j >= 0 && d(ord[j]) > dv) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = v; }
    }
    for (let i = 0; i < Math.min(n, MAX_BODIES); i++) {
      const j = ord[i];
      this._body2(this._cand[j], this._candPl, j * 4, this._candD[j * 4], this._candD[j * 4 + 1], this._candD[j * 4 + 2]);
    }
    for (let i = 0; i < n; i++) this._cand[i] = null;
    this._nCand = 0;
  }

  // lying down (knocked over, or an animal at rest on the ground)?
  _lying(c) { return c.state === 'down' || c.tilt > 0.5; }
  // A free half, or the oldest one
  _take(except) {
    let best = null;
    for (const q of this.halves) { if (q === except) continue; if (!q.on) return q; if (!best || q.born < best.born) best = q; }
    return best;
  }

  // Two halves of creature c, cut by the world plane in P at o; dx, dz the stroke's way; delay before they move
  _body2(c, P, o, dx, dz, delay) {
    const a = this._take(null); a.on = true; a.born = ++this.serial;
    const b = this._take(a); b.on = true; b.born = ++this.serial;
    const B = this._body[c.kind] || this._body[0], lying = this._lying(c);
    for (let side = 0; side < 2; side++) {
      const q = side ? b : a, sg = side ? -1 : 1;
      q.sid = q.born; q.person = !!c.K.person; q.kind = c.kind; q.fam = c.K.person ? 0 : (c.kind === 16 || c.kind === 18) ? 2 : 1;
      q.s = c.scale; q.H = B.height; q.R = (c.K.person ? 0.25 : 0.5 * Math.max(B.width, B.length)) ;
      this._rowOf(c, q.row);
      q.P0[0] = c.x; q.P0[1] = c.y; q.P0[2] = c.z; setYaw(q.M0, c.yaw);
      if (lying && !c.K.person) {
        // (an animal lying on its side: its frame rolled a quarter turn about its middle, which comes down to half its
        // breadth; a person lying keeps its own knocked-over pose, frozen with it, and needs nothing here)
        const m = this._M, Z = this._M2; setAxis(Z, 0, 0, 1, 1.5708); mul(m, q.M0, Z); q.M0.set(m);
        const mid = B.middle * c.scale, low = mid - B.width * 0.5 * c.scale;
        q.P0[0] += -mid * q.M0[1]; q.P0[1] += mid * (1 - q.M0[4]) - low; q.P0[2] += -mid * q.M0[7];
      }
      q.P.set(q.P0); q.M.set(q.M0);
      // the plane in its frame: n_f = M0^T n, d_f = (n.P0 + d) / s; the second half keeps the other side
      const nx = P[o] * sg, ny = P[o + 1] * sg, nz = P[o + 2] * sg, d = P[o + 3] * sg, M = q.M0;
      q.pl[0] = M[0] * nx + M[3] * ny + M[6] * nz; q.pl[1] = M[1] * nx + M[4] * ny + M[7] * nz; q.pl[2] = M[2] * nx + M[5] * ny + M[8] * nz;
      q.pl[3] = (nx * c.x + ny * c.y + nz * c.z + d) / q.s;
      q.pl2.fill(0);
      this._settle(q, -nx, -ny, -nz, dx, dz, delay, c.y);
      if (lying) { q.mode = 5; q.kt = 0; q.kx = -nx * 0.35; q.kz = -nz * 0.35; q.spin = 0; }   // (already down: the halves only part)
      q.lost = c.lostId || 0; q.rv = 0; q.going = false;           // (its record among the lost: Revive brings it back by its halves)
    }
  }

  // How a half moves (by the plane's lie; k: the way its own side lies from the plane, world, unit), and where its
  // middle is in its frame
  _settle(q, kx, ky, kz, dx, dz, delay, y0) {
    const s = q.s, pl = q.pl, H = q.H;
    // its middle: halfway from the plane to the far side of its body along k (frame)
    const kfx = -pl[0], kfy = -pl[1], kfz = -pl[2];
    const hx = q.person ? 0.25 : this._body[q.kind].width * 0.5, hz = q.person ? 0.15 : this._body[q.kind].length * 0.5, hy = H * 0.5;
    const Rk = Math.abs(kfx) * hx + Math.abs(kfy) * hy + Math.abs(kfz) * hz;
    const sc = -(pl[0] * 0 + pl[1] * hy + pl[2] * 0 + pl[3]);          // how far the body's middle lies inside its side
    const off = Math.max(0.05, (Rk - sc) * 0.5);
    q.al[0] = kfx * off; q.al[1] = hy + kfy * off; q.al[2] = kfz * off;
    apply(q.M0, q.al[0] * s, q.al[1] * s, q.al[2] * s, q.A0, 0);
    q.A0[0] += q.P0[0]; q.A0[1] += q.P0[1]; q.A0[2] += q.P0[2];
    q.t = 0; q.delay = STILL + (delay || 0); q.dx = dx; q.dz = dz; q.y0 = y0; q.sink = 0; q.sinkV = 0; q.fell = 0;
    q.kt = -1; q.kx = 0; q.kz = 0; q.spin = 0; q.fade = 1; q.age = 0; q.rest = false; q.restDt = 0;
    q.restH = Math.max(0.08, (q.person ? 0.18 : hx) * s);
    q.edge = (q.person ? 0.3 : Math.max(hx, hz)) * s;
    const ny = Math.abs(ky), up = ky > 0;
    if (ny >= 0.7) {
      // level: the top slides off along the stroke; the rest stands a moment, then topples
      if (up) { q.mode = 1; }
      else { q.mode = 2; q.wait = 0.4; this._toppleAbout(q, dx, dz); }
    } else if (ny <= 0.3) {
      // upright: both topple away from the plane
      q.mode = 3; q.wait = 0; this._toppleAbout(q, kx, kz);
    } else if (up) {
      // tilted, the upper half: it slides down the cut (downhill: the way its side's normal leans), then falls
      const l = hyp(kx, kz) || 1; q.dx = kx / l; q.dz = kz / l; q.mode = 4;
    } else { q.mode = 3; q.wait = 0; this._toppleAbout(q, kx, kz); }
  }
  // falls over toward (fx, fz), about the outer edge of its foot. (A four-legged half rolls onto its side instead,
  // the side away from the plane where the cut runs along it; and the halves slide a little apart.)
  _toppleAbout(q, fx, fz) {
    let l = hyp(fx, fz); if (l < 1e-6) { fx = 1; fz = 0; l = 1; }
    fx /= l; fz /= l;
    q.sx = 0; q.sz = 0;
    if (!q.person) {
      const rx = q.M0[0], rz = q.M0[6], rl = hyp(rx, rz) || 1;            // (its right, world)
      const sg = (fx * rx + fz * rz) / rl;
      q.sx = fx * 0.35 * q.s; q.sz = fz * 0.35 * q.s;
      const side = Math.abs(sg) > 0.2 ? Math.sign(sg) : (q.row[7] > 0.5 ? 1 : -1);
      fx = rx / rl * side; fz = rz / rl * side;
    }
    const foot = (q.person ? 0.18 : this._body[q.kind].width * 0.5) * q.s;
    q.ax = fz; q.az = -fx;                          // (turning about (fz, 0, -fx) tips up toward (fx, fz))
    q.px = q.A0[0] + fx * foot; q.py = q.y0; q.pz = q.A0[2] + fz * foot;
    q.lean = q.person ? LEAN : 1.45;
  }

  // The frozen row a creature is drawn by (as Folk.fill writes it)
  _rowOf(c, C) {
    const K = c.K;
    C[0] = c.x; C[1] = c.y; C[2] = c.z; C[3] = c.yaw;
    C[4] = c.kind; C[5] = c.phase; C[6] = c.speed; C[7] = c.seed;
    C[8] = K.person && this._lying(c) ? c.tilt : 0; C[9] = 0; C[10] = c.action; C[11] = c.actionT;
    C[12] = c.look; C[13] = clamp(c.heat, 0, 1); C[14] = c.char; C[15] = 0;
    C[16] = c.frozen; C[17] = c.wet; C[18] = 0; C[19] = 0;
    C[20] = c.scale; C[21] = c.kind === 2 ? 1 : c.kind === 3 ? 2 : 0;
    C[22] = c.air || K.bird ? this.folk.map.solidAt(c.x, c.z) : c.y; C[23] = 0;
    if (K.person) { C[15] = c.swim && !c.air ? 20 : c.action === 2 ? (c.throwNow && c.kind === 2 ? 1 : 0) : c.state === 'calm' ? c.chore : 0; C[23] = 0; }
    else { C[15] = K.bird ? c.glide || 0 : 0; C[23] = K.bird ? c.flare || 0 : 0; if (!K.bird && c.dAct !== undefined) { C[10] = c.dAct; C[11] = c.dAt; } }
    if (c.state === 'down' || c.tilt > 0.3) { C[10] = 0; C[11] = 0; }
  }

  // A house cut by the world plane pl: hidden, and two halves of it. Returns true.
  _cutHouse(h, pl, ev, k) {
    const a = this._takeHouse(null); a.on = true; a.born = ++this.serial;
    const b = this._takeHouse(a); b.on = true; b.born = ++this.serial;
    h.cut = true; h.damage = 1;                     // (rubble once its halves are gone; hidden till then)
    this.hurt.push(h); this.stats.houses++;
    const o = k * EV;
    let dx = ev[o + V_X1] - ev[o + V_X0], dz = ev[o + V_Z1] - ev[o + V_Z0];
    if (ev[o + V_TYPE] === E_CUT && ev[o + V_KIND] === K_LEVEL) { const an = Math.atan2(h.z - ev[o + V_Z0], h.x - ev[o + V_X0]), sg = ev[o + V_A1] < 0 ? -1 : 1; dx = -Math.sin(an) * sg; dz = Math.cos(an) * sg; }
    const l = hyp(dx, dz) || 1; dx /= l; dz /= l;
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    for (let side = 0; side < 2; side++) {
      const q = side ? b : a, sg = side ? -1 : 1;
      q.h = h;
      const R = q.row;
      R[0] = h.x; R[1] = h.y; R[2] = h.z; R[3] = h.yaw; R[4] = h.w; R[5] = h.d; R[6] = h.hh; R[7] = h.style;
      R[8] = h.seed; R[9] = 0; R[10] = Math.max(h.char, h.burnt); R[11] = h.fire; R[12] = h.ice; R[13] = h.snowRoof; R[14] = h.found; R[15] = 0;
      const nx = pl[0] * sg, ny = pl[1] * sg, nz = pl[2] * sg, d = pl[3] * sg;
      // (the house frame: toLocal by its yaw, from (x, y, z))
      q.pl[0] = c * nx + s * nz; q.pl[1] = ny; q.pl[2] = -s * nx + c * nz; q.pl[3] = nx * h.x + ny * h.y + nz * h.z + d;
      q.pl2.fill(0);
      q.x0 = q.x = h.x; q.y0 = q.y = h.y; q.z0 = q.z = h.z; q.t = 0; q.delay = STILL + ev[o + V_DELAY]; q.drop = 0; q.dropV = 0;
      const up = -ny;                               // (the way its own side lies, up or down)
      if (Math.abs(ny) >= 0.7) { q.mode = up > 0 ? 0 : 1; q.dx = dx; q.dz = dz; q.yc = -(pl[0] * h.x + pl[2] * h.z + pl[3]) / pl[1]; }
      else { q.mode = 2; const lx = -nx, lz = -nz, ll = hyp(lx, lz) || 1; q.dx = lx / ll; q.dz = lz / ll; }
    }
    return true;
  }
  _takeHouse(except) {
    let best = null;
    for (const q of this.houseHalves) { if (q === except) continue; if (!q.on) return q; if (!best || q.born < best.born) best = q; }
    // (the oldest house's halves give way: that house is rubble now)
    if (best.h) { best.h.cut = false; for (const o of this.houseHalves) if (o !== best && o.on && o.h === best.h) o.on = false; }
    return best;
  }

  // A shot in flight cut by the world plane pl (or, with pl null, square across its middle): two pieces that fall
  _cutShot(s, pl) {
    const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz) || 1;
    const Yx = s.vx / sp, Yy = s.vy / sp, Yz = s.vz / sp;
    // its frame, as SHOTS has it: y along it, x = y x up, z = x x y
    let ux = 0, uy = 1, uz = 0; if (Math.abs(Yy) > 0.95) { ux = 1; uy = 0; }
    let Xx = Yy * uz - Yz * uy, Xy = Yz * ux - Yx * uz, Xz = Yx * uy - Yy * ux; const xl = Math.sqrt(Xx * Xx + Xy * Xy + Xz * Xz) || 1; Xx /= xl; Xy /= xl; Xz /= xl;
    const Zx = Xy * Yz - Xz * Yy, Zy = Xz * Yx - Xx * Yz, Zz = Xx * Yy - Xy * Yx;
    const len = s.kind === 1 ? 2.6 : 1;
    let nx = Yx, ny = Yy, nz = Yz, d = -(Yx * s.x + Yy * s.y + Yz * s.z);
    if (pl && s.kind !== 2) {
      // the stroke's plane where it crosses the shaft within its length; else square across the middle
      const dn = pl[0] * Yx + pl[1] * Yy + pl[2] * Yz;
      if (Math.abs(dn) > 0.15) { const t = -(pl[0] * s.x + pl[1] * s.y + pl[2] * s.z + pl[3]) / dn; if (Math.abs(t) < len * 0.4) { nx = pl[0]; ny = pl[1]; nz = pl[2]; d = pl[3]; } }
    }
    for (let side = 0; side < 2; side++) {
      const q = this._takeShot(); q.on = true; q.born = ++this.serial;
      const sg = side ? -1 : 1, mx = nx * sg, my = ny * sg, mz = nz * sg, md = d * sg;
      q.pl[0] = mx * Xx + my * Xy + mz * Xz; q.pl[1] = mx * Yx + my * Yy + mz * Yz; q.pl[2] = mx * Zx + my * Zy + mz * Zz;
      q.pl[3] = mx * s.x + my * s.y + mz * s.z + md; q.pl2.fill(0);
      const R = q.row; R[0] = s.x; R[1] = s.y; R[2] = s.z; R[3] = s.kind; R[4] = Yx; R[5] = Yy; R[6] = Yz; R[7] = 1;
      // apart along the plane's normal, a little of the flight kept, turning over as they fall
      q.vx = s.vx * 0.25 - mx * 1.6; q.vy = Math.max(0, s.vy * 0.2) + 1.2 - my * 1.6; q.vz = s.vz * 0.25 - mz * 1.6;
      q.wx = (side ? -1 : 1) * (3 + Math.random() * 3); q.wz = (Math.random() - 0.5) * 4;
      q.life = 0; q.stuck = false; q.len = len; q.delay = 0;
      const hl = hyp(Yx, Yz); q.hx = hl > 1e-4 ? Yx / hl : 0; q.hz = hl > 1e-4 ? Yz / hl : 1; q.ph = Math.atan2(Yy, hl);
    }
    s.gone = true; s.stuck = 0;
    this.stats.shots++;
  }
  _takeShot() {
    let best = null;
    for (const q of this.shotHalves) { if (!q.on) return q; if (!best || q.born < best.born) best = q; }
    return best;
  }

  // Pieces already cut, on a stroke's way: knocked 2 m along its normal; split once more where they can be
  _knockPieces(ev, k, plane) {
    const pl = this._pl, made = this._made; let any = false;
    for (const q of this.halves) {
      if (!q.on || q.born > made) continue;           // (not a piece this very stroke made)
      const ax = this._anchorX(q), ay = this._anchorY(q), az = this._anchorZ(q), R = q.H * q.s * 0.55;
      if (!eventHits(ev, k, ax, ay - R, ay + R, az, R) || ay - R >= plane) continue;
      eventPlane(ev, k, ax, ay, az, 0.5, pl);
      const side = pl[0] * ax + pl[1] * ay + pl[2] * az + pl[3] >= 0 ? 1 : -1;
      // an animal's half with its second plane free: cut once more (people's halves have no room for it). One still
      // in its stillness or falling keeps its own fall, the push added on top; one lying still lies as it is from here.
      if (this._settled(q)) this._bake(q); else this._foldKnock(q);
      if (!q.person && q.pl2[0] === 0 && q.pl2[1] === 0 && q.pl2[2] === 0) {
        // (q keeps the side behind the stroke's plane, its new twin o the side in front; each thrown its own way)
        const o = this._take(q);
        this._copyHalf(o, q); o.on = true; o.born = ++this.serial;
        this._secondPlane(q, pl, 1); this._secondPlane(o, pl, -1);
        this._knock(q, -pl[0], -pl[2]); this._knock(o, pl[0], pl[2]);
      } else this._knock(q, pl[0] * side, pl[2] * side);
      this.stats.knocked++; any = true;
    }
    for (const q of this.houseHalves) {
      if (!q.on || q.born > made) continue;
      const H = q.row[6] + 2;
      if (!eventHits(ev, k, q.x, q.y, q.y + H, q.z, 0.35 * hyp(q.row[4], q.row[5])) || q.y >= plane) continue;
      eventPlane(ev, k, q.x, q.y + H * 0.5, q.z, 0.5, pl);
      const side = pl[0] * q.x + pl[2] * q.z + pl[1] * (q.y + 1) + pl[3] >= 0 ? 1 : -1;
      if (q.pl2[0] === 0 && q.pl2[1] === 0 && q.pl2[2] === 0) {
        // (it keeps the side its middle is on; the other side, where there is room, becomes a piece of its own, pushed
        // the other way; with no room, it is trimmed away)
        const c = Math.cos(q.row[3]), s = Math.sin(q.row[3]);
        const nx = c * pl[0] + s * pl[2], nz = -s * pl[0] + c * pl[2], d = pl[0] * q.x + pl[1] * q.y + pl[2] * q.z + pl[3];
        let o = null; for (const f of this.houseHalves) if (!f.on) { o = f; break; }
        if (o) {
          o.on = true; o.born = ++this.serial; o.h = q.h; o.row.set(q.row); o.pl.set(q.pl);
          o.x0 = q.x0; o.y0 = q.y0; o.z0 = q.z0; o.x = q.x; o.y = q.y; o.z = q.z; o.mode = q.mode; o.dx = q.dx; o.dz = q.dz; o.t = q.t; o.delay = q.delay; o.yc = q.yc; o.drop = q.drop; o.dropV = q.dropV;
          o.pl2[0] = nx * side; o.pl2[1] = pl[1] * side; o.pl2[2] = nz * side; o.pl2[3] = d * side;
          o.x0 -= pl[0] * side * 2; o.z0 -= pl[2] * side * 2;
        }
        const g = -side;
        q.pl2[0] = nx * g; q.pl2[1] = pl[1] * g; q.pl2[2] = nz * g; q.pl2[3] = d * g;
      }
      q.x0 += pl[0] * side * 2; q.z0 += pl[2] * side * 2;
      this.stats.knocked++; any = true;
    }
    for (const q of this.shotHalves) {
      if (!q.on) continue;
      const R = q.row;
      if (!eventHits(ev, k, R[0], R[1] - 0.5, R[1] + 0.5, R[2], 0.6) || R[1] - 0.5 >= plane) continue;
      eventPlane(ev, k, R[0], R[1], R[2], 0.5, pl);
      const side = pl[0] * R[0] + pl[1] * R[1] + pl[2] * R[2] + pl[3] >= 0 ? 1 : -1;
      q.vx += pl[0] * side * 4; q.vz += pl[2] * side * 4; q.vy += 2.5; q.stuck = false; q.life = Math.min(q.life, 8);
      this.stats.knocked++; any = true;
    }
    return any;
  }
  _copyHalf(o, q) {
    o.sid = q.sid; o.row.set(q.row); o.person = q.person; o.fam = q.fam; o.kind = q.kind; o.s = q.s; o.H = q.H; o.R = q.R;
    o.pl.set(q.pl); o.pl2.set(q.pl2); o.P0.set(q.P0); o.M0.set(q.M0); o.P.set(q.P); o.M.set(q.M); o.al.set(q.al); o.A0.set(q.A0);
    o.mode = q.mode; o.delay = q.delay; o.t = q.t; o.dx = q.dx; o.dz = q.dz; o.edge = q.edge; o.restH = q.restH; o.y0 = q.y0;
    o.ax = q.ax; o.az = q.az; o.px = q.px; o.py = q.py; o.pz = q.pz; o.sx = q.sx; o.sz = q.sz; o.lean = q.lean; o.wait = q.wait; o.sink = q.sink; o.sinkV = q.sinkV; o.fell = q.fell;
    o.kt = q.kt; o.kx = q.kx; o.kz = q.kz; o.spin = q.spin; o.fade = q.fade; o.age = q.age; o.rest = false; o.restDt = 0;
    o.lost = q.lost; o.rv = q.rv; o.going = q.going;
  }
  // Whether the halves of the lost one `id` still lie somewhere (it comes back by them, not from nowhere)
  hasBody(id) { if (!(id > 0)) return false; for (const q of this.halves) if (q.on && !q.going && q.lost === id) return true; return false; }
  // Bloom's Revive (or a rewind) has held over half q long enough: its halves fade, and the one they were stands up whole
  // between them, back in its village (Folk.revive)
  _rejoin(q) {
    let x = this._anchorX(q), z = this._anchorZ(q), n = 1;
    if (q.lost > 0) for (const o of this.halves) if (o !== q && o.on && !o.going && o.lost === q.lost) { o.going = true; x += this._anchorX(o); z += this._anchorZ(o); n++; }
    q.going = true;
    this.folk.revive(q.lost, x / n, z / n, q.kind);
  }
  // the second plane, from the world plane pl (sg: which side it keeps), in the half's frame as it is now
  _secondPlane(q, pl, sg) {
    const M = q.M, nx = pl[0] * sg, ny = pl[1] * sg, nz = pl[2] * sg, d = pl[3] * sg;
    q.pl2[0] = M[0] * nx + M[3] * ny + M[6] * nz; q.pl2[1] = M[1] * nx + M[4] * ny + M[7] * nz; q.pl2[2] = M[2] * nx + M[5] * ny + M[8] * nz;
    q.pl2[3] = (nx * q.P[0] + ny * q.P[1] + nz * q.P[2] + d) / q.s;
  }
  // where it is now becomes where it starts from: it lies as it is, and only falls from here
  _bake(q) {
    q.P0.set(q.P); q.M0.set(q.M);
    apply(q.M0, q.al[0] * q.s, q.al[1] * q.s, q.al[2] * q.s, q.A0, 0);
    q.A0[0] += q.P0[0]; q.A0[1] += q.P0[1]; q.A0[2] += q.P0[2];
    q.mode = 5; q.t = 0; q.delay = 0; q.sink = 0; q.sinkV = 0; q.kt = -1; q.kx = 0; q.kz = 0; q.spin = 0; q.rest = false;
  }
  // has it finished its own coming apart (lying, or at rest)?
  _settled(q) {
    if (q.mode === 5 || q.rest) return true;
    const tau = q.t - q.delay;
    if (q.mode === 2 || q.mode === 3) return tau > (q.mode === 2 ? q.wait : 0) + TOPPLE + 0.3 && q.sinkV === 0;
    return tau > 2.5 && q.sinkV === 0;
  }
  // an earlier push, done or under way, made part of where it starts from (so a new one does not snap it back)
  _foldKnock(q) {
    if (q.kt < 0) return;
    const e = ease(q.kt / 0.45), mx = q.kx * e, mz = q.kz * e, th = q.spin * e;
    const ax = q.A0[0] + mx, az = q.A0[2] + mz, c = Math.cos(th), sn = Math.sin(th);
    const turn = (x, z, out) => { out[0] = c * x + sn * z; out[1] = -sn * x + c * z; };
    const t = this._t2 || (this._t2 = new Float64Array(2));
    turn(q.px + mx - ax, q.pz + mz - az, t); q.px = ax + t[0]; q.pz = az + t[1];
    turn(q.ax, q.az, t); q.ax = t[0]; q.az = t[1];
    turn(q.dx, q.dz, t); q.dx = t[0]; q.dz = t[1];
    turn(q.sx, q.sz, t); q.sx = t[0]; q.sz = t[1];
    setAxis(this._M2, 0, 1, 0, th); mul(this._M, this._M2, q.M0); q.M0.set(this._M);
    q.A0[0] = ax; q.A0[2] = az;
    q.kt = -1; q.kx = 0; q.kz = 0; q.spin = 0;
  }
  _knock(q, nx, nz) {
    const l = hyp(nx, nz) || 1;
    q.kt = 0; q.kx = nx / l * 2; q.kz = nz / l * 2; q.spin = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.6);
  }
  _anchorX(q) { const M = q.M, s = q.s; return q.P[0] + (M[0] * q.al[0] + M[1] * q.al[1] + M[2] * q.al[2]) * s; }
  _anchorY(q) { const M = q.M, s = q.s; return q.P[1] + (M[3] * q.al[0] + M[4] * q.al[1] + M[5] * q.al[2]) * s; }
  _anchorZ(q) { const M = q.M, s = q.s; return q.P[2] + (M[6] * q.al[0] + M[7] * q.al[1] + M[8] * q.al[2]) * s; }

  // The ward: hostile creatures inside it are severed (a vertical plane through their middle along the blades' way),
  // and shots inside it are cut
  _ward(ctx, sw, W) {
    const F = this.folk, wx = W[0], wz = W[1], R = W[2], pl = this._pl;
    this.hurt.length = 0;
    let any = false;
    for (const c of F.creatures) {
      if (c.gone || c.hidden || c.state !== 'hostile') continue;
      const B = this._body[c.kind] || this._body[0], dx = c.x - wx, dz = c.z - wz, d = hyp(dx, dz);
      if (d > R + 0.5 * B.width * c.scale) continue;
      // (normal along the orbit's tangent: the plane runs out from the ward's middle through the creature)
      const tx = d > 1e-3 ? -dz / d : 1, tz = d > 1e-3 ? dx / d : 0;
      pl[0] = tx; pl[1] = 0; pl[2] = tz; pl[3] = -(tx * c.x + tz * c.z);
      this._cutCreature(c, pl, null, -1, 0);
      const j = this._nCand - 1; if (j >= 0 && this._cand[j] === c) { this._candD[j * 4] = tx; this._candD[j * 4 + 1] = tz; }
      any = true;
    }
    for (const s of F.shots) {
      if (s.gone || s.stuck) continue;
      if (hyp(s.x - wx, s.z - wz) > R) continue;
      this._cutShot(s, null);
      any = true;
    }
    if (any && F.happened) {
      const e = this._doorS; e.harm = 1; e.hurt = this.hurt; e.x = wx; e.z = wz; e.r = R;
      F.happened(e); this.stats.wardDoors++;
      if (F.cutLog) F.cutLog.push({ ward: true, x: wx, z: wz, r: R, harm: 1, hurt: this.hurt.length });
    }
    this.hurt.length = 0;
  }

  // Where a house of a village waking stands (its layout L at window hx, hz; g: its corners as built): on the Sword's
  // floor. Returns null where a cut runs under it (its corners more than 3.5 m apart in height: it fell in), else
  // { y, rubble } (rubble where the ground under it has gone down more than a metre). One object, used again.
  wakeAt(L, hx, hz, g, sw) {
    const at = this._at || (this._at = { y: 0, rubble: false }), map = this.folk.map;
    at.y = g.hi - 0.15; at.rubble = false;
    if (!sw) return at;
    const c = Math.cos(L.yaw), s = Math.sin(L.yaw), hw = L.w * 0.5, hd = L.d * 0.5;
    let lo = Infinity, hi = -Infinity, down = 0;
    for (let k = 0; k < 5; k++) {
      const u = k === 0 ? 0 : (k & 1 ? hw : -hw), w = k === 0 ? 0 : (k & 2 ? hd : -hd);
      const x = hx + c * u - s * w, z = hz + s * u + c * w, b = map.solidAt(x, z), f = sw.floorAt(x, z, b, true);
      lo = Math.min(lo, f); hi = Math.max(hi, f); down = Math.max(down, b - f);
    }
    if (down < 1) return at;
    if (hi - lo > 3.5) return null;
    at.y = hi - 0.15; at.rubble = true;
    return at;
  }
  // The villages asleep in the window, whose houses are drawn from their layouts: a cut through one of their houses
  // is written into what befell the village (its damage), so the far drawing and its waking both show it broken
  _cutAsleep(ev, k) {
    const F = this.folk, map = F.map, W = map.world; if (!W) return;
    const o = k * EV, level = ev[o + V_TYPE] === E_CUT && ev[o + V_KIND] === K_LEVEL, ox = W.x0, oz = W.z0, id = map.meta.id;
    for (const v of F.villages) {
      if (v.on || v.none) continue;
      const x = v.x - ox, z = v.z - oz;
      if (!map.inside(x, z, 0) || !eventHits(ev, k, x, -1e5, 1e5, z, v.lay && v.lay.R !== undefined ? v.lay.R + 10 : 260)) continue;
      const lay = layout(v, id);
      let st = F.state.get(v.id);
      for (let i = 0; i < lay.houses.length; i++) {
        const L = lay.houses[i]; if (L.ok === false) continue;
        const hx = x + L.x, hz = z + L.z; if (!map.inside(hx, hz, 0)) continue;
        const g = map.solidAt(hx, hz);
        if (!eventHits(ev, k, hx, g - 0.3, g + L.hh + 2.5, hz, 0.42 * hyp(L.w, L.d))) continue;
        if (!level && ev[o + V_Y] <= g) continue;
        if (!st) { st = { pop: null, damage: [], burnt: [], angry: 0, knows: false, why: '', said: false, wronged: false }; F.state.set(v.id, st); }
        st.damage[i] = 1; this.stats.asleep++;
      }
    }
  }

  // The door, once for an event that touched anything or passed within 120 m of a creature, in folk-blame's shape
  // (DESIGN.md 9.1): a line's ends (a whole-map line's clipped to the window), a shaft's disc, a narrow sector's stroke
  // along its bisector, a dash's path
  _tell(ctx, sw, ev, k, touched) {
    const F = this.folk; if (!F.happened) { this.hurt.length = 0; return; }
    const o = k * EV, type = ev[o + V_TYPE], kind = ev[o + V_KIND];
    let x0 = NaN, z0 = NaN, x = 0, z = 0, r = 0;
    if (type === E_THING) { x0 = ev[o + V_X0]; z0 = ev[o + V_Z0]; x = ev[o + V_X1]; z = ev[o + V_Z1]; r = 2; }
    else if (kind === K_SHAFT) { x = ev[o + V_X0]; z = ev[o + V_Z0]; r = ev[o + V_HALF]; }
    else if (kind === K_LEVEL) {
      const sweep = ev[o + V_A1], R = ev[o + V_HALF];
      if (Math.abs(sweep) < Math.PI) {
        const b = ev[o + V_A0] + sweep * 0.5;
        x0 = ev[o + V_X0]; z0 = ev[o + V_Z0]; x = x0 + Math.cos(b) * R; z = z0 + Math.sin(b) * R; r = R * Math.sin(Math.abs(sweep) * 0.5);
      } else { x = ev[o + V_X0]; z = ev[o + V_Z0]; r = R; }
    } else {
      x0 = ev[o + V_X0]; z0 = ev[o + V_Z0]; x = ev[o + V_X1]; z = ev[o + V_Z1]; r = Math.max(ev[o + V_HALF], 1);
      const ends = endsOf(ev[o + V_FLAGS]);
      if (ends) {
        const L = this._clip(x0, z0, x, z, ends, F.map.size);
        if (L) { x0 = L[0]; z0 = L[1]; x = L[2]; z = L[3]; }
      }
    }
    if (!touched) {
      // (passing within 120 m of a creature counts too)
      let near = false;
      const has = Number.isFinite(x0), sx = has ? x - x0 : 0, sz = has ? z - z0 : 0, s2 = sx * sx + sz * sz;
      for (const c of F.creatures) {
        if (c.gone) continue;
        let qx = x, qz = z;
        if (has && s2 > 0.01) { const t = clamp(((c.x - x0) * sx + (c.z - z0) * sz) / s2, 0, 1); qx = x0 + sx * t; qz = z0 + sz * t; }
        if (hyp(c.x - qx, c.z - qz) - r < 120) { near = true; break; }
      }
      if (!near) { this.hurt.length = 0; return; }
    }
    const harm = this.hurt.length ? 1 : 0.4;
    if (Number.isFinite(x0)) {
      const e = this._door; e.harm = harm; e.hurt = this.hurt; e.x = x; e.z = z; e.r = r; e.x0 = x0; e.z0 = z0;
      F.happened(e);
    } else {
      const e = this._doorS; e.harm = harm; e.hurt = this.hurt; e.x = x; e.z = z; e.r = r;
      F.happened(e);
    }
    this.stats.doors++;
    if (F.cutLog) F.cutLog.push({ k, x, z, r, x0, z0, harm, hurt: this.hurt.length });
    this.hurt.length = 0;
  }
  // a line through A and B (ends 1: both ways; 2: from A on) clipped to the window [0, size]^2: [x0, z0, x1, z1] or null
  _clip(ax, az, bx, bz, ends, size) {
    const dx = bx - ax, dz = bz - az; if (Math.abs(dx) + Math.abs(dz) < 1e-9) return null;
    let t0 = ends === 1 ? -1e9 : 0, t1 = 1e9;
    const edge = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    if (!edge(-dx, ax) || !edge(dx, size - ax) || !edge(-dz, az) || !edge(dz, size - az)) return null;
    const L = this._clipOut || (this._clipOut = new Float64Array(4));
    L[0] = ax + dx * t0; L[1] = az + dz * t0; L[2] = ax + dx * t1; L[3] = az + dz * t1;
    return L;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // The halves' life (Folk._bodies)
  bodies(dt, sw) {
    const F = this.folk, map = F.map;
    this._frame = (this._frame + 1) | 0;
    for (const q of this.halves) {
      if (!q.on) continue;
      // (one lying at rest is looked at every 8th frame: for the ground going from under it, a stroke, rewind)
      if (q.rest && ((this._frame ^ q.born) & 7) !== 0) { q.restDt += dt; continue; }
      if (q.rest) { const d = q.restDt + dt; q.restDt = 0; this._half(q, d, sw, map); } else this._half(q, dt, sw, map);
    }
    for (const q of this.houseHalves) if (q.on) this._houseHalf(q, dt, sw, map);
    for (const q of this.shotHalves) if (q.on) this._shotHalf(q, dt, sw, map);
  }
  _floor(sw, map, x, z) { const g = map.solidAt(x, z); return sw ? sw.floorAt(x, z, g, true) : g; }

  _half(q, dt0, sw, map) {
    const ax0 = this._anchorX(q), az0 = this._anchorZ(q);
    const tm = sw ? sw.timeAt(ax0, az0) : null, scale = tm ? clamp(tm.scale, 0, RUSH.sim) : 1;
    // Bloom's Revive, or time turned back hard, over it for REVIVE.rejoin s: it and its other half fade in a third of a
    // second and the one they were stands up whole (until round 3 a rewind only faded the halves away: the owner's
    // "reverse" took the dead away rather than undoing the death)
    if (q.going) { q.fade -= dt0 / 0.35; if (q.fade <= 0) { q.on = false; return; } }
    else { const P = sw && sw.powers, rv = P && P.reviveAt ? P.reviveAt(ax0, az0) : 0; q.rv = rv > 0 ? q.rv + dt0 : 0; if (q.rv >= REVIVE.rejoin) this._rejoin(q); }
    q.age += dt0; if (q.age > LIFE) { q.on = false; return; }
    const dt = dt0 * scale;
    if (dt <= 0) return;
    q.t += dt;
    // a gather or the black hole drags it over the ground toward itself (from a pull of 8 m/s2 on, at up to 10 m/s;
    // its fall and its lying follow the ground where it now is)
    const dragged = this._drag(sw, ax0, az0, dt);
    if (dragged) { const g = this._g2; q.A0[0] += g[0]; q.A0[2] += g[1]; if (q.px !== undefined) { q.px += g[0]; q.pz += g[1]; } }
    const tau = q.t - q.delay, R = this._M, M2 = this._M2;
    // where its middle (anchor) is now, and its turn R (world) about it
    let Ax = q.A0[0], Ay = q.A0[1], Az = q.A0[2];
    let target = this._floor(sw, map, Ax, Az);
    if (tau <= 0) { R[0] = 1; R[1] = 0; R[2] = 0; R[3] = 0; R[4] = 1; R[5] = 0; R[6] = 0; R[7] = 0; R[8] = 1; }
    else if (q.mode === 1 || q.mode === 4) {
      // slides along its way (at 2 m/s; down a tilted cut gathering speed), then tips over the edge and falls
      const along = q.mode === 1 ? 2 * tau : Math.min(tau * tau, 2 + 2 * Math.max(0, tau - 1.4));
      Ax += q.dx * along; Az += q.dz * along;
      const tf = q.mode === 1 ? tau - q.edge / 2 : (along >= q.edge ? tau - Math.sqrt(q.edge) : -1);
      if (tf > 0) {
        const tip = Math.min(LEAN, 3.2 * tf);
        setAxis(R, q.dz, 0, -q.dx, tip);
        target = this._floor(sw, map, Ax, Az) + q.restH - q.A0[1];
        this._fall(q, dt, target);
      } else { R[0] = 1; R[1] = 0; R[2] = 0; R[3] = 0; R[4] = 1; R[5] = 0; R[6] = 0; R[7] = 0; R[8] = 1; }
      Ay += q.sink;
    } else if (q.mode === 2 || q.mode === 3) {
      // topples about the outer edge of its foot (as a felled tree: slowly, then fast)
      const tt = tau - (q.mode === 2 ? q.wait : 0), th = tt > 0 ? q.lean * Math.min(1, (tt / TOPPLE) * (tt / TOPPLE)) : 0;
      setAxis(R, q.ax, 0, q.az, th);
      // (about the pivot: the anchor turns about it too)
      const rx = Ax - q.px, ry = Ay - q.py, rz = Az - q.pz, e = ease(tt / TOPPLE);
      Ax = q.px + R[0] * rx + R[1] * ry + R[2] * rz + q.sx * e; Ay = q.py + R[3] * rx + R[4] * ry + R[5] * rz; Az = q.pz + R[6] * rx + R[7] * ry + R[8] * rz + q.sz * e;
      this._fall(q, dt, this._floor(sw, map, q.px, q.pz) - q.y0);
      Ay += q.sink;
    } else {
      // lying as it was left (knocked): it only falls
      R[0] = 1; R[1] = 0; R[2] = 0; R[3] = 0; R[4] = 1; R[5] = 0; R[6] = 0; R[7] = 0; R[8] = 1;
      this._fall(q, dt, Math.min(0, this._floor(sw, map, Ax, Az) + q.restH * 0.5 - q.A0[1]));
      Ay += q.sink;
    }
    // knocked: thrown 2 m along the stroke's normal with a hop, turning about the upright
    if (q.kt >= 0) {
      q.kt += dt; const e = ease(q.kt / 0.45);
      Ax += q.kx * e; Az += q.kz * e; Ay += 2.4 * e * (1 - e);
      setAxis(M2, 0, 1, 0, q.spin * e); mul(this._v3 || (this._v3 = new Float64Array(9)), M2, R); R.set(this._v3);
    }
    // a rift under it: gone when 8 m down
    if (q.sink < -8 && sw && sw.floorAt(Ax, Az, map.solidAt(Ax, Az), true) < map.solidAt(Ax, Az) - 1000) { q.on = false; return; }
    // its frame now: M = R M0; the origin so that the anchor lands where it is
    mul(q.M, R, q.M0);
    const v = this._v; apply(q.M, q.al[0] * q.s, q.al[1] * q.s, q.al[2] * q.s, v, 0);
    q.P[0] = Ax - v[0]; q.P[1] = Ay - v[1]; q.P[2] = Az - v[2];
    q.rest = tau > 3 && q.sinkV === 0 && (q.kt < 0 || q.kt > 0.5) && q.fade >= 1 && !dragged;
  }
  // How far the pull of gravity at (x, z) drags a piece lying there this frame: into this._g2 (x, z, m); false: none.
  _drag(sw, x, z, dt) {
    const P = sw && sw.powers; if (!P || !P.pullAt) return false;
    const g = P.pullAt(x, z, this._g2 || (this._g2 = [0, 0])), gl = Math.sqrt(g[0] * g[0] + g[1] * g[1]);
    if (!(gl > 8)) return false;
    const k = Math.min(gl * 0.12, 10) * dt / gl; g[0] *= k; g[1] *= k;
    return true;
  }
  // falls (gravity) toward target (an offset in y; up at once if the ground rose)
  _fall(q, dt, target) {
    if (q.sink > target + 1e-3) { q.sinkV += G * dt; q.sink = Math.max(target, q.sink - q.sinkV * dt); if (q.sink === target) q.sinkV = 0; }
    else { q.sink = target; q.sinkV = 0; }
  }

  _houseHalf(q, dt0, sw, map) {
    const h = q.h;
    // (its house put away with its village, or its pool place wanted)
    if (!h || !h.v || !h.v.on) { q.on = false; if (h) h.cut = false; return; }
    const tm = sw ? sw.timeAt(q.x0, q.z0) : null, dt = dt0 * (tm ? clamp(tm.scale, 0, RUSH.sim) : 1);
    q.t += dt;
    // Bloom's Revive OR any Time Rewind (including partial rewind > 0.05) rejoins the cut halves
    // into rubble immediately so _house() rebuilds the house cleanly.
    const P = sw && sw.powers;
    { const rv = P && P.reviveAt ? P.reviveAt(q.x0, q.z0) : 0;
      const rw = tm ? Math.max(tm.rewind || 0, tm.back || 0) : 0;
      if (rv > 0 || rw > 0.05) { h.cut = false; h.damage = Math.max(h.damage, 1); for (const o of this.houseHalves) if (o.on && o.h === h) o.on = false; return; } }
    let lifted = false;
    if (this._drag(sw, q.x0, q.z0, dt)) {
      q.x0 += this._g2[0]; q.z0 += this._g2[1];
      const dLen = Math.hypot(this._g2[0], this._g2[1]);
      if (dt > 1e-4 && dLen / dt > 2.2) {
        q.liftV = Math.min(12, (q.liftV || 0) + (dLen / dt) * 1.4 * dt);
        lifted = true;
      }
    }
    if (P?.hole?.on && P.hole.reach > 0 && dt > 1e-4) {
      const hx = P.hole.x - q.x0, hz = P.hole.z - q.z0, hd = Math.hypot(hx, hz);
      if (hd < P.hole.reach) {
        const pull = (1 - hd / P.hole.reach) * P.hole.pull * dt * 14 / Math.max(2, hd);
        q.x0 += hx * pull; q.z0 += hz * pull;
        q.liftV = Math.min(16, (q.liftV || 0) + (P.hole.y - (q.y0 + (q.lift || 0))) * pull * 0.45);
        lifted = true;
      }
    }
    if ((q.lift || 0) > 0 || (q.liftV || 0) !== 0) {
      if (!lifted) q.liftV = (q.liftV || 0) - G * dt;
      q.lift = Math.max(0, (q.lift || 0) + (q.liftV || 0) * dt);
      if (q.lift === 0 && q.liftV < 0) q.liftV = 0;
    }
    const tau = q.t - q.delay;
    let x = q.x0, y = q.y0 + (q.lift || 0), z = q.z0;
    if (tau > 0) {
      if (q.mode === 0) {
        // the roof and upper walls slide 3 m off along the stroke over a second, and drop to the ground
        const e = ease(tau); x += q.dx * 3 * e; z += q.dz * 3 * e;
        if (tau > 0.7 && !(q.lift > 0.05)) { const tgt = this._floor(sw, map, x, z) - q.yc; if (q.drop > tgt) { q.dropV += G * dt; q.drop = Math.max(tgt, q.drop - q.dropV * dt); } }
        y += q.drop;
      } else if (q.mode === 2) {
        // the halves part 0.5 m over a second and sink 1 m over 8 s
        const e = ease(tau); x += q.dx * 0.5 * e; z += q.dz * 0.5 * e; y -= Math.min(1, tau / 8);
      }
    }
    q.x = x; q.y = y; q.z = z;
    if (tau > 8 && !(q.lift > 0.2)) {
      // rubble now: the house shows again, broken (its village keeps that)
      h.cut = false; h.damage = 1;
      for (const o of this.houseHalves) if (o.on && o.h === h) o.on = false;
    }
  }

  _shotHalf(q, dt0, sw, map) {
    const R = q.row, tm = sw ? sw.timeAt(R[0], R[2]) : null, dt = dt0 * (tm ? clamp(tm.scale, 0, RUSH.sim) : 1);     // (x8 at most until round 3, as the bodies' halves were)
    q.life += dt;
    if (q.life > 10) { R[7] = Math.max(0, 1 - (q.life - 10) / 1.5); if (R[7] < 0.05) { q.on = false; return; } }
    if (q.stuck || dt <= 0) return;
    q.vy -= G * dt;
    R[0] += q.vx * dt; R[1] += q.vy * dt; R[2] += q.vz * dt;
    // turning over as it falls: its pitch turns end over end, its heading slowly about the upright
    q.ph += q.wx * dt;
    const yaw = q.wz * dt, cy = Math.cos(yaw), sy = Math.sin(yaw), hx = q.hx * cy - q.hz * sy; q.hz = q.hx * sy + q.hz * cy; q.hx = hx;
    const cp = Math.cos(q.ph); R[4] = q.hx * cp; R[5] = Math.sin(q.ph); R[6] = q.hz * cp;
    const fl = this._floor(sw, map, R[0], R[2]);
    if (R[1] <= fl + 0.04) {
      // it lies: flat on the ground, where it fell
      R[1] = fl + (R[3] === 2 ? 0.06 : 0.03); R[4] = q.hx; R[6] = q.hz; R[5] = 0; q.ph = 0;
      q.stuck = true; q.life = Math.max(q.life, 0);
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // For the drawing (Folk.fill): the rows of everything cut, into the FolkDraw's arrays
  fill(draw, sw) {
    if (!draw.cuts) return;
    draw.sword = sw || null;
    let n = 0; const C = draw.cuts;
    for (let i = 0; i < MAX_HALVES; i++) {
      const q = this.halves[i]; if (!q.on) continue;
      const o = n * CUT_FLOATS; n++;
      C.set(q.row, o);
      C[o + 24] = q.P[0]; C[o + 25] = q.P[1]; C[o + 26] = q.P[2];
      for (let k = 0; k < 9; k++) C[o + 27 + k] = q.M[k];
      for (let k = 0; k < 4; k++) { C[o + 36 + k] = q.pl[k]; C[o + 40 + k] = q.pl2[k]; }
      C[o + 44] = i; C[o + 45] = q.sid; C[o + 46] = Math.max(0, q.fade); C[o + 47] = q.fam;
    }
    draw.nCuts = n;
    let m = 0; const H = draw.cutHouses;
    for (const q of this.houseHalves) {
      if (!q.on) continue;
      const o = m * HOUSE_CUT_FLOATS; m++;
      H.set(q.row, o); H[o] = q.x; H[o + 1] = q.y; H[o + 2] = q.z;
      for (let k = 0; k < 4; k++) { H[o + 16 + k] = q.pl[k]; H[o + 20 + k] = q.pl2[k]; }
    }
    draw.nCutHouses = m;
    let s = 0; const S = draw.cutShots;
    for (const q of this.shotHalves) {
      if (!q.on) continue;
      const o = s * SHOT_CUT_FLOATS; s++;
      S.set(q.row, o);
      for (let k = 0; k < 4; k++) { S[o + 8 + k] = q.pl[k]; S[o + 12 + k] = q.pl2[k]; }
    }
    draw.nCutShots = s;
  }
  // The window moved by (dx, dz)
  shift(dx, dz) {
    for (const q of this.halves) if (q.on) { q.P0[0] -= dx; q.P0[2] -= dz; q.P[0] -= dx; q.P[2] -= dz; q.A0[0] -= dx; q.A0[2] -= dz; q.px -= dx; q.pz -= dz; q.row[0] -= dx; q.row[2] -= dz; }
    for (const q of this.houseHalves) if (q.on) { q.x0 -= dx; q.z0 -= dz; q.x -= dx; q.z -= dz; q.row[0] -= dx; q.row[2] -= dz; }
    for (const q of this.shotHalves) if (q.on) { q.row[0] -= dx; q.row[2] -= dz; }
  }
}
