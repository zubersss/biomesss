// How the traveller casts (?gest=0 for the old one static pose per power). Each power moves the body the way it acts,
// from what the power is doing this frame (game/powers.js, given on `world` by main.js): which power is held, which of
// its abilities, how charged, whether what it made has left the hand, a bolt landing, when it is let go, a tap, and
// where it is aimed in the world. A cast goes through anticipation, action, follow-through and settle; every target
// rides a critically damped spring and every weight an exponential ease, so nothing pops when the power changes, the
// player takes off or lands, or the frame rate drops.
// Targets are authored in an "aim frame": y up from the feet, z toward the aim along the ground, x out from the side
// of the arm being posed (the lead arm casts; it is the one on the aim's side). The traveller's skeleton solves the
// arms to them (traveller.js) and the fingers take the shapes asked for (hands.js).
import { RECOIL as RECOIL_SPRING, kickOf, HELD } from './held.js';
import { RELAXED, FIST, FLAT, CUP, CLAW, POINT, TWO, SPREAD, BLADE, HOOK } from './hands.js';
const { sin, cos, exp, min, max, atan2, sqrt, PI } = Math;   // (no Math.hypot: in this code it was not reduced, and made garbage on every call)
const sat = x => max(0, min(1, x));
const ease = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
export const WIND = 0, FIRE = 1, WATER = 2, GRAVITY = 3, ICE = 4, STORM = 5, MIST = 6, BLOOM = 7, TIME = 8, SPACE = 9;
// Hand light colours, as before (traveller.js GESTURES), and how long each power's follow-through lasts, s.
const TINT = [[.41, .90, 1], [1, .24, .035], [.075, .50, 1], [.55, .21, 1], [.40, .80, 1], [.67, .77, 1], [.70, .94, .97], [.27, 1, .26], [1, .68, .18], [.35, .33, 1]];
// The hand put down in a hard landing, model space (+x right, -z forward).
// Where the wrists go (aim frame, each hand its own side) for the palms to hold HELD.water between them, 2-6 cm off
// its surface (tools/tests/held.test.mjs).
// (review 10: the ball held to the lead side, `side` m, and higher, so it reads past the body from behind: both
// hands carried that way, the off one across the chest)
export const BALL_HANDS = { x: .185, y: 1.45, z: .30, side: .4 };
const BRACE = { p: [-.30, .10, -.30], along: [-.25, -.15, -1], palm: [0, -1, 0] };
// How hard each power's release kicks the hips back (m/s into the recoil spring), times (0.4 + charge): GAME FACTORS
// for what sends no mass; a thrown fireball and a thrown ball of water kick by the momentum they carry instead
// (game/held.js RECOIL, kickOf). The pulls (the Gravity's gather and its black hole, Space) lean the other way, toward
// what they pull.
const RECOIL = [.55, .3, .3, .5, .2, .45, 0, 0, 0, .45];
const SPREAD_OFF = [{ 7: [.15, 0] }, { 1: [-.3, 0], 2: [-.3, .07], 9: [.15, -.15] }];
const HAND_MOST = 6, HAND_TURN = 8, HAND_FLICK = 14, HAND_FLICK_MOST = 12;   // (the hand turning and moving into a release, rad/s and m/s: H8)
const FOLLOW = [.42, .5, .55, .45, .42, .45, .6, .5, .45, .42];

// One arm's wish: wrist position, finger direction, palm direction (aim frame, x out from its own side), shape.
class Wish {
  constructor() { this.p = new Float64Array(3); this.along = new Float64Array(3); this.palm = new Float64Array(3); this.reset(); }
  reset() { this.at(.24, 1.0, .05); this.dir(0, -1, .1); this.face(-1, 0, 0); this.shape = RELAXED; this.shape2 = RELAXED; this.mix = 0; this.flutter = 0; this.glow = 0; this.w = 0; }
  at(x, y, z) { this.p[0] = x; this.p[1] = y; this.p[2] = z; return this; }
  dir(x, y, z) { this.along[0] = x; this.along[1] = y; this.along[2] = z; return this; }
  face(x, y, z) { this.palm[0] = x; this.palm[1] = y; this.palm[2] = z; return this; }
  hand(a, b = a, t = 0) { this.shape = a; this.shape2 = b; this.mix = t; return this; }
  // toward another wish's place by t (a keyframe blend)
  toward(x, y, z, t) { this.p[0] = lerp(this.p[0], x, t); this.p[1] = lerp(this.p[1], y, t); this.p[2] = lerp(this.p[2], z, t); return this; }
  dirTo(x, y, z, t) { this.along[0] = lerp(this.along[0], x, t); this.along[1] = lerp(this.along[1], y, t); this.along[2] = lerp(this.along[2], z, t); return this; }
  faceTo(x, y, z, t) { this.palm[0] = lerp(this.palm[0], x, t); this.palm[1] = lerp(this.palm[1], y, t); this.palm[2] = lerp(this.palm[2], z, t); return this; }
}
// Critically damped spring per axis, exact for any dt.
function spring(x, v, goal, w, dt) {
  for (let k = 0; k < x.length; k++) {
    const y = x[k] - goal[k], tmp = (v[k] + w * y) * dt, e = exp(-w * dt);
    x[k] = goal[k] + (y + tmp) * e; v[k] = (v[k] - w * tmp) * e;
  }
}
// aim frame (x out from the arm's side m, y up, z toward the bearing whose cos and sin are c and s) to model space
function toModel(v, m, c, s, out) {
  const x = v[0] * m, y = v[1], z = v[2];
  out[0] = x * c + z * s; out[1] = y; out[2] = x * s - z * c;
  return out;
}
const X_AXIS = new Float64Array([1, 0, 0]), Y_AXIS = new Float64Array([0, 1, 0]);
// b made perpendicular to unit a, and unit; never zero (a fallback perpendicular if b lies along a)
function orthoTo(a, b) {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  b[0] -= a[0] * d; b[1] -= a[1] * d; b[2] -= a[2] * d;
  let l = sqrt(b[0]*b[0]+b[1]*b[1]+b[2]*b[2]);
  if (l < 1e-6) { b[0] = -a[1]; b[1] = a[0]; b[2] = 0; l = sqrt(b[0]*b[0]+b[1]*b[1]); if (l < 1e-6) { b[0] = 0; b[1] = -a[2]; b[2] = a[1]; l = sqrt(b[1]*b[1]+b[2]*b[2]); } }
  b[0] /= l; b[1] /= l; b[2] /= l; return b;
}
// the rotation taking x to unit a and y to unit b (perpendicular), as a quaternion
function fromFrame(a, b, o) {
  // (the third axis a x b in place: no array made a call)
  const m00 = a[0], m10 = a[1], m20 = a[2], m01 = b[0], m11 = b[1], m21 = b[2];
  const m02 = a[1] * b[2] - a[2] * b[1], m12 = a[2] * b[0] - a[0] * b[2], m22 = a[0] * b[1] - a[1] * b[0], t = m00 + m11 + m22;
  if (t > 0) { const k = .5 / sqrt(t + 1); o[3] = .25 / k; o[0] = (m21 - m12) * k; o[1] = (m02 - m20) * k; o[2] = (m10 - m01) * k; }
  else if (m00 > m11 && m00 > m22) { const k = 2 * sqrt(1 + m00 - m11 - m22); o[3] = (m21 - m12) / k; o[0] = .25 * k; o[1] = (m01 + m10) / k; o[2] = (m02 + m20) / k; }
  else if (m11 > m22) { const k = 2 * sqrt(1 + m11 - m00 - m22); o[3] = (m02 - m20) / k; o[0] = (m01 + m10) / k; o[1] = .25 * k; o[2] = (m12 + m21) / k; }
  else { const k = 2 * sqrt(1 + m22 - m00 - m11); o[3] = (m10 - m01) / k; o[0] = (m02 + m20) / k; o[1] = (m12 + m21) / k; o[2] = .25 * k; }
  const l = sqrt(o[0]*o[0]+o[1]*o[1]+o[2]*o[2]+o[3]*o[3]); for (let i = 0; i < 4; i++) o[i] /= l; return o;
}
function slerpTo(q, t, k) {
  let d = q[0] * t[0] + q[1] * t[1] + q[2] * t[2] + q[3] * t[3], s = 1;
  if (d < 0) { d = -d; s = -1; }
  const a = Math.acos(Math.min(1, d)), sa = sin(a);
  const u = sa < 1e-5 ? 1 - k : sin((1 - k) * a) / sa, v = sa < 1e-5 ? k : sin(k * a) / sa;
  for (let i = 0; i < 4; i++) q[i] = u * q[i] + v * s * t[i];
  const l = sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3]); for (let i = 0; i < 4; i++) q[i] /= l;
}
function turnVec(q, v, o) {
  const x = v[0], y = v[1], z = v[2], tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
  o[0] = x + q[3] * tx + q[1] * tz - q[2] * ty; o[1] = y + q[3] * ty + q[2] * tx - q[0] * tz; o[2] = z + q[3] * tz + q[0] * ty - q[1] * tx; return o;
}
function normalize(a) { const n = sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]), l = n > 1e-12 ? n : 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; }

export class Cast {
  constructor() {
    this.wish = [new Wish(), new Wish()];          // lead, off
    // per arm in model space (0 left, 1 right): the eased wrist place, its velocity, finger and palm directions
    this.arm = [0, 1].map(() => ({ p: new Float64Array([0, 1, 0]), v: new Float64Array(3), goal: new Float64Array(3),
      along: new Float64Array([0, -1, 0]), palm: new Float64Array([1, 0, 0]), w: 0, glow: 0, fresh: true,
      q: new Float64Array([0, 0, 0, 1]), asked: new Float64Array(3), braced: false, shape: 0, shape2: 0, mix: .5, flutter: .5 }));
    for (const a of this.arm) { a.mix = 0; a.flutter = 0; a.w = .5; a.w = 0; a.glow = .5; a.glow = 0; }   // (every field from the start, the numbers as doubles: one shape for both arms)
    for (const a of this.arm) fromFrame(a.along, a.palm, a.q);
    this._qt = new Float64Array(4);
    this.body = { twist: 0, lean: 0, bow: 0, look: 0, lookUp: 0, crouch: 0, side: 0, hipF: 0, hipS: 0, wide: 0, step: 0, sink: 0, toe: 0, hinge: 0 };
    this.goal = { twist: 0, lean: 0, bow: 0, look: 0, lookUp: 0, crouch: 0, side: 0, hipF: 0, hipS: 0, wide: 0, step: 0, sink: 0, toe: 0, hinge: 0 };
    // the stance in the body's axes: hips moved (x, z), feet set apart, the off-side foot stepped forward (x, z), and
    // a recoil (a spring kicked back by big releases)
    this.stance = { x: 0, z: 0, fx: [0, 0], fz: [0, 0], foot: 1, latched: false, dx: 0, dz: -1, rx: 0, rz: 0, lean: 0 };
    this.recoil = { x: 0, v: 0 }; this._sink = { v: 0 };
    this._t = .5; this._t = 0; this.aim = new Float64Array(3); this._aimW = new Float64Array(3); this._dirW = new Float64Array(3); this._latched = false; this.brace = 0; this.braceAt = new Float64Array(4); this.freeAt = new Float64Array(4); this.bolt = new Float64Array(3); this.boltOn = false;
    this._along = new Float64Array(3); this._palm = new Float64Array(3); this._pk = new Wish();
    this.reset();
  }
  reset() {
    this.kind = -1; this.ability = ''; this.form = ''; this.hold = 0; this.charge = 0; this.after = -1; this.tap = false;
    this.sent = -1; this.strike = 9; this.lead = 1; this.weight = 0; this.held = false; this.level = 1; this.dirSeen = false;
    for (const a of this.arm) { a.w = 0; a.glow = 0; a.fresh = true; a.v.fill(0); }
    { const b = this.body; b.twist = 0; b.lean = 0; b.bow = 0; b.look = 0; b.lookUp = 0; b.crouch = 0; b.side = 0; b.hipF = 0; b.hipS = 0; b.wide = 0; b.step = 0; b.sink = 0; b.toe = 0; b.hinge = 0; }
    if (this.stance) { const st = this.stance; st.x = st.z = st.rx = st.rz = st.lean = 0; st.fx[0] = st.fx[1] = st.fz[0] = st.fz[1] = 0; st.latched = false; }
    if (this.recoil) this.recoil.x = this.recoil.v = 0;
    if (this._sink) this._sink.v = 0;
    this.brace = 0; this.bearing = 0; this._latched = false;
  }
  // world: castKind (held, -1), castTap (tapped this frame), castCharge, castAbility, castForm, castSent,
  // castLetGo (power let go this frame), castLetGoAbility, castLetGoTap, castStrike (a bolt landed this frame),
  // castAim [x, y, z] (where it acts), castDir [dx, dz, slid].
  step(dt, world, pl, cam, time) {
    const held = world.castKind >= 0 && world.castKind < 10 ? world.castKind : -1;
    const letGo = world.castLetGo >= 0 && world.castLetGo < 10 ? world.castLetGo : world.castTap >= 0 && world.castTap < 10 ? world.castTap : -1;
    // where the power acts, in the body's own axes (+x right, -z forward, from the feet)
    // (H8, review 9: what was let go keeps the aim and the slide of its release frame, world-fixed, until the cast
    // has faded: the follow-through and the bearing do not swing after a cursor or a slide that moves on)
    const latched = this._latched && held < 0 && this.kind >= 0;
    const A = latched ? this._aimW : world.castAim;
    if (A) {
      const dx = A[0] - pl.x, dy = A[1] - pl.y, dz = A[2] - pl.z, c = cos(pl.yaw), s = sin(pl.yaw);
      this.aim[0] = c * dx + s * dz; this.aim[1] = dy; this.aim[2] = -s * dx + c * dz;
    } else { this.aim[0] = 0; this.aim[1] = 0; this.aim[2] = -20; }
    if (held >= 0) {
      if (held !== this.kind || !this.held || this.after >= 0) {
        // a new cast: the lead arm is the one on the aim's side (kept for the cast)
        const az = atan2(this.aim[0], -this.aim[2]);
        this.lead = az < -.5 ? 0 : az > -.15 ? 1 : this.kind >= 0 ? this.lead : 1;
        if (held !== this.kind || this.after >= 0) { this.hold = 0; this.charge = 0; this.sent = -1; this.strike = 9; this.dirSeen = false; this.level = 1; }
        this.after = -1; this.tap = false;
      }
      this.kind = held; this.hold += dt; this._latched = false;
      this.ability = world.castAbility || ''; this.form = world.castForm || '';
      this.ball = !!world.castBall;
      this.charge += (sat(world.castCharge || 0) - this.charge) * (1 - exp(-dt * 9));
      if (world.castSent) { if (this.sent < 0) this.sent = 0; else this.sent += dt; } else this.sent = -1;
      if (world.castDir && world.castDir[2] > 0) this.dirSeen = true;
      this.weight += (1 - this.weight) * (1 - exp(-dt * 14));
    } else if (letGo >= 0 && (this.after < 0 || letGo !== this.kind)) {
      // let go (or a tap that came and went within the frame): the follow-through starts now
      if (letGo !== this.kind) {
        const az = atan2(this.aim[0], -this.aim[2]);
        this.hold = .12; this.charge = .45; this.lead = az < -.5 ? 0 : 1; this.ability = world.castLetGoAbility || ''; this.form = ''; this.weight = max(this.weight, .5); this.level = 1;
      }
      // (the release frame itself holds the pose: what is let go leaves the hand where it is; the follow-through
      // starts on the next frame)
      this.kind = letGo; this.after = -1e-6; this.tap = !!world.castLetGoTap || world.castTap === letGo;
      if (world.castAim) this._aimW.set(world.castAim); else { this._aimW[0] = pl.x + 20 * sin(pl.yaw); this._aimW[1] = pl.y; this._aimW[2] = pl.z - 20 * cos(pl.yaw); }
      if (world.castDir) this._dirW.set(world.castDir); else this._dirW.fill(0);
      this._latched = true;
      const pull = (letGo === GRAVITY && this.ability !== 'throw') || letGo === SPACE;
      this.recoil.v -= RECOIL[letGo] * (.4 + this.charge) * (this.ability === 'fireball' ? 0 : pull ? -1 : 1);
      if (world.castLetGoAbility !== undefined) this.ability = world.castLetGoAbility || this.ability;
      this.weight += (1 - this.weight) * (1 - exp(-dt * 14));
    } else if (this.kind >= 0) {
      this.after = this.after < 0 ? 0 : this.after + dt;
      // follow-through holds the weight (and keeps raising it: a tap left the arm at 0.73, and the blend then went the
      // long way round as it settled), then it settles away
      if (this.after > FOLLOW[this.kind]) this.weight *= exp(-dt * 5.5);
      else this.weight += (1 - this.weight) * (1 - exp(-dt * 14));
      if (this.weight < .003) { this.kind = -1; this.weight = 0; this._latched = false; }
    }
    this.held = held >= 0;
    // (a bolt of this cast's own storm kicks the recoil, the first of a burst only: chain lightning and volleys strike
    // every tenth of a second)
    if (world.castStrike && this.kind === STORM && this.held && this.strike > .3) this.recoil.v -= RECOIL[STORM] * 1.2;
    // (where this cast's own bolt landed, in the body's axes: the raised arm snaps to that, not to the aim)
    const B = world.castStrikeAt;
    if (world.castStrike && B) { const dx = B[0] - pl.x, dz = B[2] - pl.z, c0 = cos(pl.yaw), s0 = sin(pl.yaw); this.bolt[0] = c0 * dx + s0 * dz; this.bolt[1] = B[1] - pl.y; this.bolt[2] = -s0 * dx + c0 * dz; this.boltOn = true; }
    this.strike = world.castStrike ? 0 : this.strike + dt;
    // (H8: what left the hand this frame kicks the hips back by its momentum, the back foot taking the weight)
    if (world.castThrown > 0) this.recoil.v -= kickOf(world.castThrown);
    { // the recoil: a critically damped spring (exact for any dt), at most HELD's RECOIL.most of travel
      const R = this.recoil, w = RECOIL_SPRING.w, y = R.x, tmp = (R.v + w * y) * dt, ex = exp(-w * dt);
      R.x = (y + tmp) * ex; R.v = (R.v - w * tmp) * ex;
      if (Math.abs(R.x) > RECOIL_SPRING.most) { R.x = Math.sign(R.x) * RECOIL_SPRING.most; R.v = 0; }
    }
    // (string tests, not regular expressions: a RegExp test made garbage every frame)
    { const f = this.form; if (f.startsWith('Field: heavy') || f.startsWith('Field: crushing')) this.level = 2; else if (f.startsWith('Field: weightless') || f.startsWith('Field: light')) this.level = 0; }
    const W = this.weight;
    const g = this.goal;
    g.twist = g.lean = g.bow = g.look = g.lookUp = g.crouch = g.side = g.hipF = g.hipS = g.wide = g.step = g.sink = g.toe = g.hinge = 0;
    const lead = this.wish[0], off = this.wish[1];
    lead.reset(); off.reset();
    // aim: its bearing from the body, and its elevation seen from the chest
    const T = this.boltOn && this.strike < .55 && this.kind === STORM ? this.bolt : this.aim;
    const az = atan2(T[0], -T[2]), flat = sqrt(T[0]*T[0]+T[2]*T[2]);
    // (an aim right behind keeps the side it came from: no flip from one shoulder to the other as it crosses)
    // (what was slid and sent travels along the slide: the send and its follow-through face that way)
    const D = latched ? this._dirW : world.castDir, slid = D && D[2] > 0 && (this.sent >= 0 || this.ability === 'fireball' || this.form.includes('Chain'));
    let az2 = az;
    if (slid) { const c0 = cos(pl.yaw), s0 = sin(pl.yaw), mx = c0 * D[0] + s0 * D[1], mz = -s0 * D[0] + c0 * D[1]; az2 = atan2(mx, -mz); }
    // (an aim right behind keeps the side it came from; an aim straight up or down, or at the feet, has no bearing)
    // (and no further round than the arms can reach in front of a torso turned part of the way: at 72 degrees the
    // wrists went behind the shoulders and the hands bent right back)
    // (eased, 6/s: the slide that starts a send turned the whole arm in a frame, the hand's fastest moment before the
    // throw itself)
    if (Math.abs(az2) < 2.4) this.bearing += (max(-.85, min(.85, az2)) * (slid ? 1 : ease(.5, 3, flat)) - this.bearing) * (1 - exp(-dt * 6));
    const bearing = this.bearing;
    this.e = max(-1.15, min(1.25, atan2(T[1] - 1.35, max(.5, flat))));
    if (this.kind >= 0 && W > 0) this.pose(time);
    // the torso turns part of the way toward the aim; the arms the rest
    g.twist += .55 * bearing * W; g.look += .35 * bearing * W; g.lookUp += .45 * this.e * W;
    // (each field by name: keyed stores through for-in made garbage every frame)
    g.lean *= W; g.bow *= W; g.crouch *= W; g.side *= W; g.hipF *= W; g.hipS *= W; g.wide *= W; g.step *= W; g.sink *= W; g.toe *= W; g.hinge *= W;
    const e = 1 - exp(-dt * 8);
    { const b = this.body; b.twist += (g.twist - b.twist) * e; b.lean += (g.lean - b.lean) * e; b.bow += (g.bow - b.bow) * e; b.look += (g.look - b.look) * e; b.lookUp += (g.lookUp - b.lookUp) * e; b.crouch += (g.crouch - b.crouch) * e; b.side += (g.side - b.side) * e; b.hipF += (g.hipF - b.hipF) * e; b.hipS += (g.hipS - b.hipS) * e; b.wide += (g.wide - b.wide) * e; b.step += (g.step - b.step) * e; b.toe += (g.toe - b.toe) * e; b.hinge += (g.hinge - b.hinge) * e; }
    // (the hips' sink rides a spring, so going down into a deep crouch and up out of it never jumps: about 1 m/s at most)
    { const S = this._sink, y = this.body.sink - g.sink, w = 7, tmp = (S.v + w * y) * dt, ex = exp(-w * dt);
      this.body.sink = g.sink + (y + tmp) * ex; S.v = (S.v - w * tmp) * ex; }
    {
      // the stance in the body's own axes, eased there: hips, and each foot's offset (set apart, and the stepping
      // foot along the way the step was latched when it began; it stays that foot's until the step is back)
      const b = this.body, c = cos(bearing), s = sin(bearing), m = this.lead ? 1 : -1, st = this.stance;
      if (b.step > .01 && !st.latched) { st.latched = true; st.foot = 1 - this.lead; st.dx = s; st.dz = -c; }
      else if (b.step < .003 && g.step < .003) st.latched = false;
      const sd = b.hipS * m, hx = sd * c + b.hipF * s, hz = sd * s - b.hipF * c;
      st.x += (hx - st.x) * e; st.z += (hz - st.z) * e;
      for (let k = 0; k < 2; k++) {
        const stepping = st.latched && k === st.foot ? b.step : 0;
        const fx = (k ? 1 : -1) * b.wide + stepping * st.dx, fz = stepping * st.dz;
        st.fx[k] += (fx - st.fx[k]) * e; st.fz[k] += (fz - st.fz[k]) * e;
      }
      // the recoil rides on top, along the aim, unsmoothed (it is its own spring); its lean is a separate output
      st.rx = this.recoil.x * s; st.rz = -this.recoil.x * c; st.lean = -2.2 * this.recoil.x;
    }
    // the wishes into model space: the aim frame turned by the bearing; the lead's x is out to its side
    const c = cos(bearing), s = sin(bearing);
    const along = this._along, palm = this._palm;
    for (let k = 0; k < 2; k++) {
      const wish = k === 0 ? lead : off, side = k === 0 ? this.lead : 1 - this.lead, arm = this.arm[side], m = side === 1 ? 1 : -1;
      toModel(wish.p, m, c, s, arm.goal);
      // a hand braced on the ground (a hard landing): the left, low and forward, palm down
      const brace = side === 0 ? this.brace : 0;
      // (the hand all the way to the ground once the brace is half in; how hard the landing was only says how much of
      // the arm is given over to it. The goal is taken at once as the brace begins, not sprung from where it was.)
      const reach = min(1, brace * 2);
      // (the other hand, free, goes out to the side and back for balance, as far as no cast holds it)
      const free = side === 1 ? min(1, this.brace * 2) * (1 - wish.w * W) : 0;
      if (free > 0 && this.freeAt[3]) for (let i = 0; i < 3; i++) arm.goal[i] += (this.freeAt[i] - arm.goal[i]) * free;
      if (brace > 0) {
        // (under the shoulder as it was last frame, a little forward and out: wherever the bow takes the shoulder the
        // hand can reach the ground there; BRACE.p when the shoulder is not known)
        const B = this.braceAt[3] ? this.braceAt : BRACE.p;
        for (let i = 0; i < 3; i++) arm.goal[i] += (B[i] - arm.goal[i]) * reach;
        if (!arm.braced) { arm.braced = true; arm.p.set(arm.goal); arm.v.fill(0); }
      } else arm.braced = false;
      if (arm.fresh) { arm.p.set(arm.goal); arm.v.fill(0); arm.fresh = false; }
      { // (a hand never travels faster than HAND_MOST m/s, however far the next pose: a power changed mid-hold swings the
        // arm across rather than snapping it)
        const x0 = arm.p[0], y0 = arm.p[1], z0 = arm.p[2];
        spring(arm.p, arm.v, arm.goal, this.after >= 0 && wish.w > 0 ? 40 : wish.w > 0 || brace > 0 ? 22 : 12, dt);   // (40 in a release: at 22 a release keyed over 0.1 s reached two thirds of its height, review 5)
        const d = sqrt((arm.p[0] - x0)**2+(arm.p[1] - y0)**2+(arm.p[2] - z0)**2), most = (this.after >= 0 ? HAND_FLICK_MOST : HAND_MOST) * dt;
        if (d > most) { const k = most / d; arm.p[0] = x0 + (arm.p[0] - x0) * k; arm.p[1] = y0 + (arm.p[1] - y0) * k; arm.p[2] = z0 + (arm.p[2] - z0) * k; for (let i = 0; i < 3; i++) arm.v[i] *= k; }
      }
      normalize(toModel(wish.along, m, c, s, along)); normalize(toModel(wish.palm, m, c, s, palm));
      if (brace > 0) for (let i = 0; i < 3; i++) { along[i] += (BRACE.along[i] - along[i]) * reach; palm[i] += (BRACE.palm[i] - palm[i]) * reach; }
      // (a palm asked to face nearly the way the fingers point has no roll of its own: keep last frame's palm, off the
      // fingers; then the whole hand turns toward the wish as one rotation, never through a flip)
      arm.asked[0] = palm[0]; arm.asked[1] = palm[1]; arm.asked[2] = palm[2];
      const cx = along[1] * palm[2] - along[2] * palm[1], cy = along[2] * palm[0] - along[0] * palm[2], cz = along[0] * palm[1] - along[1] * palm[0];
      if (sqrt(cx*cx+cy*cy+cz*cz) < .3) { palm[0] = arm.palm[0]; palm[1] = arm.palm[1]; palm[2] = arm.palm[2]; }
      orthoTo(along, palm);
      fromFrame(along, palm, this._qt);
      // (and the hand turns no faster than HAND_TURN rad/s, however far the next wish)
      { const q = arm.q, t = this._qt, d = Math.abs(q[0] * t[0] + q[1] * t[1] + q[2] * t[2] + q[3] * t[3]), gap = 2 * Math.acos(min(1, d));
        const flick = this.after >= 0 || this.sent >= 0;   // (a send is a release too: the hand turns as fast)
        slerpTo(q, t, min(1 - exp(-dt * (flick ? 30 : 14)), gap > 1e-4 ? (flick ? HAND_FLICK : HAND_TURN) * dt / gap : 1)); }
      turnVec(arm.q, X_AXIS, arm.along); turnVec(arm.q, Y_AXIS, arm.palm);
      arm.w += (max(wish.w * W, reach, free) - arm.w) * (1 - exp(-dt * 16));   // (16/s: the arm the cast's by a quarter second, review 1)
      arm.glow += (wish.glow * W - arm.glow) * (1 - exp(-dt * 12));
      arm.shape = wish.shape; arm.shape2 = wish.shape2; arm.mix = wish.mix; arm.flutter = wish.flutter * W;
      if (brace > wish.w * W) { arm.shape = SPREAD; arm.shape2 = FLAT; arm.mix = .4; }
    }
    this.tint = this.kind >= 0 ? TINT[this.kind] : TINT[0];
  }
  // The sword drawn mid-cast: everything eases out (e^-12 dt) where it is, no new wishes.
  fade(dt) {
    const e = exp(-dt * 6);       // (6/s: at 12 the sword took the arm in three frames, 50-120 degrees a frame)
    this.weight *= e; this.brace = 0;
    for (const a of this.arm) { a.w *= e; a.glow *= e; a.flutter *= e; }
    { const b = this.body; b.twist *= e; b.lean *= e; b.bow *= e; b.look *= e; b.lookUp *= e; b.crouch *= e; b.side *= e; b.hipF *= e; b.hipS *= e; b.wide *= e; b.step *= e; b.sink *= e; b.toe *= e; b.hinge *= e; }
  }
  // A point on the line from the lead shoulder to the aim, `reach` m out (aim frame).
  // (H8) A release that sends the power at the aim, by t: the wrist out on the line from the shoulder to the aim,
  // `reach` m (the forearm along that line), the palm pushed at it with the fingers up (pushOut), or the fingers and
  // the forearm pointed along it with the palm down (pointOut); `up` raises the line (a throw's arc).
  pointOut(w, t, reach = .52, up = 0) {
    const e = this.e + up, s = sin(e), c = cos(e);
    return w.toward(.17, 1.45 + s * reach, c * reach, t).dirTo(0, s, c, t).faceTo(0, -c, s, t);
  }
  point(w, reach, up = 0) {
    const e = this.e + up;
    return w.at(.17, 1.45 + sin(e) * reach, cos(e) * reach).dir(0, sin(e), cos(e));
  }
  pose(t) {
    this.poseOf(t);
    // (the other hand glows dimly unless the cast is truly two-handed: the stir, the orb, the hole, the tear)
    const ab = this.ability, two = (this.kind === WIND && ab !== 'tornado') || (this.kind === STORM && ab === 'orb') || (this.kind === GRAVITY && ab === 'hole') || this.kind === SPACE;
    if (!two) this.wish[1].glow = min(this.wish[1].glow, .3);
    // (each power's torso turn and side bend, found by tools/tests/silhouettes.test.mjs to keep the casts apart from
    // play distance; hold, then release)
    const o = SPREAD_OFF[this.after < 0 ? 0 : 1][this.kind];
    if (o) { this.goal.twist += o[0]; this.goal.side += o[1]; }
  }
  // (each power its own method, small enough that V8 inlines the wish's calls in it: one huge switch boxed their
  // numbers, garbage every frame; the time in _t, not an argument)
  poseOf(t) {
    this._t = t;
    const L = this.wish[0], O = this.wish[1];
    L.w = O.w = 1; L.glow = 1; O.glow = .55;
    switch (this.kind) {
      case WIND: this._poseWind(); break;
      case FIRE: this._poseFire(); break;
      case WATER: this._poseWater(); break;
      case GRAVITY: this._poseGravity(); break;
      case ICE: this._poseIce(); break;
      case STORM: this._poseStorm(); break;
      case MIST: this._poseMist(); break;
      case BLOOM: this._poseBloom(); break;
      case TIME: this._poseTime(); break;
      case SPACE: this._poseSpace(); break;
    }
  }
  // keyframes after release: 0 before a, 1 after b (in 0.15 of the time they were keyed in)
  _kf(a, b) { return this.after < 0 ? 0 : ease(a * .15, b * .15, this.after); }
  _poseWind() {
    const L = this.wish[0], O = this.wish[1], g = this.goal, h = this.hold, ch = this.charge, held = this.after < 0, ab = this.ability, se = sin(this.e), ce = cos(this.e), t = this._t;
    if (ab === 'tornado') {
      // one arm high, the hand circling overhead; the other points where it walks
      const a = t * 7.5;
      L.at(.10 + .07 * cos(a), 1.96, .06 + .07 * sin(a)).dir(0, 1, .15).face(0, -.3, 1).hand(SPREAD, CLAW, .45);
      this.point(O, .44, -.05).face(0, -ce, se).hand(POINT);
      if (this.sent >= 0) O.toward(.17, 1.45 + se * .46, ce * .46, 1);
      g.lean = -.05; L.glow = 1; O.glow = .5; g.wide = .06; g.hipS = -.03;
      return;
    }
    // stir: both hands in a level circle at chest height, palms out
    // stir: both arms out wide and level, the hands turning the air in circles, palms out
    const a = t * (2.6 + 3.4 * ch), rad = .05 + .06 * ch, open = ease(.04, .3, h);
    L.at(.16 + .20 * open + rad * cos(a), 1.42 + rad * .6 * sin(a), .34 - .06 * open + rad * sin(a)).dir(.6, 0, 1).face(-.8, 0, .5).hand(FLAT, SPREAD, .6);
    O.at(.16 + .20 * open + rad * cos(a + PI), 1.42 - rad * .6 * sin(a), .34 - .06 * open - rad * sin(a + PI)).dir(1, .3, .4).face(0, .05, 1).hand(FLAT, SPREAD, .6);
    O.glow = .9;
    if (!held) {
      // the sweep (review 5): both arms wound across to the off side, then swept level at the shoulders across to
      // the lead side, palms leading, the torso turning with them from -0.4 to +0.4 (the lead hand 0.8 m, the off
      // hand crossing the chest after it)
      const p = this._kf(0, .5);
      L.toward(.72, 1.46, -.04, p).dir(lerp(-.6, 1, p), -.06, lerp(.8, .1, p)).face(lerp(-1, 1, p), 0, lerp(.3, .1, p)).hand(FLAT, SPREAD, .3);
      O.toward(-.24, 1.44, .40, p).dir(lerp(1, -.6, p), .1, .8).face(lerp(1, -1, p), 0, .3).hand(FLAT, SPREAD, .3);
      g.twist = lerp(-.4, .4, p); g.lean = .05 * p; g.hipF = .05 * p; g.lookUp = .1 * p; g.side = -.12 * p; g.step = .14 * p;
    }
    g.wide += .05; if (held) g.hipF = -.03;
    return;
  }
  _poseFire() {
    const L = this.wish[0], O = this.wish[1], g = this.goal, h = this.hold, ch = this.charge, r = this.after, held = this.after < 0, ab = this.ability, se = sin(this.e), ce = cos(this.e), t = this._t;
    if (ab === 'out') {
      // smother: both palms press down and out
      const press = .03 * sin(t * 3.1);
      for (const w of this.wish) w.at(.31, 1.04 - press - .05 * this._kf(0, .12), .30).dir(.25, 0, 1).face(0, -1, .1).hand(FLAT, SPREAD, .5);
      g.crouch = .35 + .1 * this._kf(0, .12); g.lean = .14; O.glow = 1; g.wide = .07; g.hipF = .03;
      return;
    }
    if (ab === 'fireball') {
      // the ball held up on the lead hand (it sits on the palm: Powers._inHand), drawn back as it grows, the torso
      // turned away, the off hand guarding toward the aim
      L.at(.28, 1.40 + .05 * ch, .22 - .22 * ch).dir(.3, .45, -.55).face(0, .7, .7).hand(CUP, CLAW, .5);   // (the fingers back over the shoulder, the palm up and a little out: a tray over a vertical forearm bent the wrist past what it can, review 8)
      O.at(.14, 1.32, .34).dir(0, .45, 1).face(0, .2, -.1).hand(FLAT);
      g.twist = -.38 * ch; g.hipF = -.05 * ch; g.hipS = .03 * ch;
      if (!held) {
        // step and throw: wind back high, whip through toward the aim, the hand opening at the release, and on across
        const a = this._kf(0, .07), b = this._kf(.06, .17), c = this._kf(.16, .42);
        L.toward(.32, 1.47, -.10, a).toward(.15, 1.40 + se * .3, .46 * ce, b).toward(-.06, 1.06, .34, c);
        if (b > .5) { this.pointOut(L, b, .5, .25); L.hand(SPREAD); } else L.hand(CUP);
        O.toward(.20, 1.15, .05, b).dirTo(0, -1, .2, b).faceTo(-1, 0, 0, b);   // (lowered, the fingers on along the forearm: review 5, the hand folded 149 degrees)
        g.twist = lerp(-.42, .45, b) * (1 - .5 * c); g.lean = .14 * b;
        // step into the throw with the other foot, the weight going over it
        g.step = .22 * ease(0, .12, r); g.hipF = lerp(-.05, .10, b); g.hipS = lerp(.03, -.02, b);
      }
      return;
    }
    // the heat gathers in the lead hand, cocked back high behind the shoulder (it shows past the hair from
    // behind), the off arm out toward the aim to sight along; it trembles as it builds
    const quiver = .012 * ch * sin(t * 19);
    L.at(.42, 1.86 + quiver, -.12).dir(.3, .9, .4).face(0, -.2, 1).hand(CLAW, SPREAD, .4);
    O.at(.20, 1.36, .40).dir(0, .2, 1).face(-1, -.3, 0).hand(FLAT);
    g.lean = -.04; g.hipF = -.03; g.wide = .04; g.twist = -.25 * ease(0, .3, h);
    if (!held) {
      // the thrust: the lead arm drives out and up past the aim's side, fingers flung open; the other pulls back low
      const p = this._kf(0, .08);
      // (review 11: lifted 0.3 rad over the aim and out to the lead side, 0.25 m past the shoulder's line, so the
      // thrust shows past the body from behind)
      { const e = this.e + .3, s = sin(e), c = cos(e);
        L.toward(.42, 1.45 + s * .55, c * .55, p).dirTo(.35, s, c, p).faceTo(0, -c, s, p).hand(SPREAD); }
      O.toward(.34, 1.02, -.26, p).dir(0, -1, -.4).face(-1, 0, 0).hand(FIST);
      g.twist = .55 * p; g.lean = .14 * p; g.hipF = .09 * p; g.step = .18 * p; g.side = .12 * p;
    }
    return;
  }
  _poseWater() {
    const L = this.wish[0], O = this.wish[1], g = this.goal, ch = this.charge, held = this.after < 0, t = this._t;
    // both hands low off to the lead side, scooping water up from below in a slow flowing loop, the body bent
    // over toward them
    const u = .5 - .5 * cos(t * 2.3), lift = (.5 + .5 * ch) * u;
    L.at(.42 + .04 * u, .84 + .22 * lift, .24 + .06 * u); O.at(-.06 + .04 * u, .84 + .22 * lift, .36 + .06 * u);
    L.dir(.6, .2, 1).face(.05, 1, 0).hand(CUP); O.dir(.2, .2, 1).face(.05, 1, 0).hand(CUP);   // (review 5: the off hand, across the body, its fingers along its own forearm: bent 39 degrees to the thumb)
    g.side = .20; g.lean = .16; g.sink = .06;
    O.glow = .9;
    if (this.form.includes('Surge')) {
      const s = .5 - .5 * cos(t * 3.4);
      for (const w of this.wish) w.at(.22, 1.05 + .2 * s, .18 + .32 * s).dir(0, lerp(-.6, .1, s), 1).face(-.8 * sin(PI * s), cos(PI * s), .2).hand(RELAXED, FLAT, s);
    }
    if (!held) {
      // a wave: scooped low, then pushed out and away to the lead side, wrists leading, fingers trailing; the body
      // leans over with it (from behind: both arms to one side, the robe tilting)
      // (review 5: both palms driven forward and out to the lead side, half a metre, the body stepping in after them)
      const s = this._kf(0, .3), d = this._kf(.12, .5);
      L.toward(.52, 1.22, .40, s); O.toward(.12, 1.20, .50, s);   // (within reach of each shoulder)
      for (const w of this.wish) w.dir(lerp(.6, .2, s), lerp(.2, 1, d), lerp(1, .2, s)).face(lerp(.05, .35, s), lerp(1, 0, s), lerp(0, 1, s)).hand(RELAXED, FLAT, d);
      g.lean = .16 + .10 * s; g.crouch = .14 * s; g.hipF = .10 * s; g.hipS = .06 * s; g.side = .20 - .3 * s; g.step = .22 * s; g.sink = .06 * (1 - s);
    }
    g.wide += .05; if (held) g.hipF = -.02 + .03 * u;
    return;
  }
  _poseGravity() {
    const L = this.wish[0], O = this.wish[1], g = this.goal, h = this.hold, ch = this.charge, held = this.after < 0, ab = this.ability, se = sin(this.e), ce = cos(this.e), t = this._t;
    if (ab === 'hole') {
      // both hands cup a sphere and squeeze it
      const half = .15 - .05 * ch + .01 * sin(t * 5);
      for (const w of this.wish) w.at(half, 1.32 + .14 * se, .34 + .04 * ce).dir(-.2, .35, 1).face(-1, .15, 0).hand(CUP, CLAW, .3 + .4 * ch);
      O.dir(-.5, .35, 1);   // (review 5: 29 degrees to the thumb as it was)
      O.glow = 1; g.crouch = .08; g.wide = .06;
      // let go: the hands snap together, crushing what they held
      if (!held) { const p = this._kf(0, .1); for (const w of this.wish) w.toward(.05, 1.32 + .14 * se, .40 + .04 * ce, p).face(-1, 0, 0); }
      return;
    }
    if (ab === 'fields') {
      const heavy = this.level === 2, both = this.form.includes('crushing') || this.form.includes('weightless');
      if (heavy) {
        // heavy, crushing: palm down, pressing
        const p = .5 - .5 * cos(t * 2.6);
        L.at(.22, 1.16 - .10 * p, .36).dir(0, 0, 1).face(0, -1, .1).hand(FLAT, SPREAD, .3);
        if (both) O.at(.22, 1.16 - .10 * p, .32).dir(0, 0, 1).face(0, -1, .1).hand(FLAT, SPREAD, .3);
        g.crouch = both ? .35 : .15; g.wide = .08;
      } else {
        // light, weightless: palm up, raising
        const p = ease(0, 1.2, h) * (.8 + .2 * sin(t * 2));
        L.at(.24, 1.0 + .45 * p, .30).dir(0, .3, 1).face(0, 1, 0).hand(RELAXED, SPREAD, .5);
        if (both) O.at(.24, 1.0 + .45 * p, .28).dir(0, .3, 1).face(0, 1, 0).hand(RELAXED, SPREAD, .5);
        g.lookUp = .2;
      }
      if (!both) O.at(.24, 1.0, .08).hand(RELAXED);
      // let go: one last push down (heavy) or lift (light), the palm square to it
      if (!held) { const p = this._kf(0, .1); L.toward(.22, heavy ? .92 : 1.62, .36, p).face(0, heavy ? -1 : 1, 0); if (both) O.toward(.22, heavy ? .92 : 1.62, .32, p).face(0, heavy ? -1 : 1, 0); }
      return;
    }
    if (ab === 'throw' && this.sent >= 0) {
      // the heave: from the chest out along the aim, then the lead hand steers it
      const s = this.sent, a = ease(0, .14, s), b = ease(.14, .45, s);
      // (review 5: the fingers 35 degrees on from straight up the aim, toward it: square up, a push bent the wrist back
      // past 100 degrees)
      const du = .82 * ce + .57 * se, df = -.82 * se + .57 * ce, fu = .82 * se - .57 * ce, ff = .82 * ce + .57 * se;
      for (const w of this.wish) w.at(.10, 1.30, .14).toward(.15, 1.34 + se * .32, .48 * ce, a).dir(0, du, df).face(0, fu, ff).hand(FLAT);
      O.toward(.24, 1.05, .10, b).dirTo(0, -1, .2, b).faceTo(-1, 0, 0, b).hand(RELAXED);   // (lowered, the fingers continuing the forearm: review 8)
      g.lean = .16 * a * (1 - .5 * b); g.crouch = .12 * (1 - a); g.step = .18 * a; g.hipF = .10 * a * (1 - .4 * b);
      return;
    }
    if (this.ball && held) {
      // a ball of water held (the Gather squeezed one out of the clouds): both hands cupped about it in front of
      // the chest, palms facing each other at its surface (HELD.water, drawn between them: main.js), the ball's
      // own slow wobble in the hands
      const b = BALL_HANDS, sway = .015 * sin(t * 1.7);
      L.at(b.x + b.side, b.y + sway, b.z); O.at(b.x - b.side, b.y + sway, b.z);
      for (const w of this.wish) w.dir(.15, .25, 1).face(-1, .15, 0).hand(CUP);
      g.lean = .05; g.lookUp = .1; O.glow = .6;
      return;
    }
    if (this.ball && !held) {
      // (review 9) a held ball let go: its own let-go, not the gather's press: the cupped hands open upward and out,
      // palms up, letting it go, the body upright (main.js shrinks the ball away over HELD.water.shrink s)
      const b = BALL_HANDS, s = this._kf(0, .2);
      L.at(b.x + b.side, b.y, b.z); O.at(b.x - b.side, b.y, b.z);
      for (const w of this.wish) w.dir(.15, .25, 1).face(-1, .15, 0).hand(CUP)
        .toward(w === L ? .60 : .20, 1.55, .36, s).dirTo(.45, .35, 1, s).faceTo(0, 1, -.1, s).hand(CUP, SPREAD, s);
      g.lean = .05 * (1 - s); g.lookUp = .1 + .1 * s; O.glow = .6 * (1 - s);
      return;
    }
    // the gather: arms spread wide and low, clawed palms down, pressing the world toward the ground as it comes,
    // the body sinking under the weight of it
    const shake = .010 * ch * sin(t * 23);
    for (const w of this.wish) w.at(.46, .92 - .06 * ch + shake, .18).dir(1, -.3, .3).face(0, -1, .1).hand(CLAW, FIST, .3 + .7 * ch);
    g.lean = .06 + .06 * ch; g.wide = .05; g.sink = .12 + .10 * ch; g.hinge = .30 * ch;
    if (!held) {
      // let go: what was gathered is pressed down; a deep wide crouch, both palms driving down and out
      const s = this._kf(0, .12);
      for (const w of this.wish) w.toward(.30, .80, .38, s).dir(.6, 0, 1).face(0, -1, 0).hand(FLAT, SPREAD, .5);   // (ahead of the bow: beside the hips it was out of reach)
      // (the height taken more by the bend forward than by the knees: knees spread wide balloon the robe)
      g.wide = .05 + .01 * s; g.lean = .12 + .10 * s; g.sink = .24 + .10 * s; g.hinge = .30 + .60 * s;
    }
    return;
  }
  _poseIce() {
    const L = this.wish[0], O = this.wish[1], g = this.goal, h = this.hold, r = this.after, held = this.after < 0, t = this._t;
    // (the lead, after review 5: the raise is the hold's) crouched, the blade hand raised over HELD.ice.raise s from
    // the press to stand above the shoulder, fingers stiff together like a blade; the other low and back
    // (review 2: a tap let go before the hand is up finishes the raise in the follow-through, over what was left of
    // it, (1 - up) x raise, and then chops: the ice waits as long, Powers' launch for an Ice tap)
    const upH = ease(0, HELD.ice.raise, h), rest = (1 - upH) * HELD.ice.raise;
    const up = held ? upH : upH + (1 - upH) * (rest > 1e-4 ? ease(0, rest, r) : 1), a = sin(t * 2.4);
    L.at(.08 + .24 * a, .93, .38).dir(.5 * cos(t * 2.4), -.05, 1).face(0, -1, .05).hand(SPREAD, BLADE, .3);
    // (review 4: fingers up and a little back, the palm toward the head, along the raised forearm: fingers forward
    // on a vertical forearm bent the wrist 70 degrees sideways, a waiter's tray)
    L.toward(.20 + .03 * a, 1.74, .30, up).dirTo(-.1, .8, .6, up).faceTo(-1, 0, 0, up).hand(BLADE);
    O.at(.30, 1.02, -.12).dir(0, -1, -.2).face(-1, 0, 0).hand(RELAXED);
    g.crouch = .30 - .18 * up; g.lean = .10 - .06 * up; g.wide = .09; g.hipF = .03; L.glow = 1;
    if (!held) {
      // the chop, sharply down toward the aim once the hand is up; the other arm flies up and back for balance as
      // the blade hand cuts down across, the body dropping into it
      // (review 12: and on, down and across to the front of the other hip, before it settles: the ice leaves on the
      // downstroke, along the aim, a3 carrying it past)
      const a2 = ease(rest, rest + .03, r), a3 = ease(rest + .05, rest + .16, r);
      this.pointOut(L, a2, .5).faceTo(-1, 0, 0, a2);
      L.toward(-.10, .98, .34, a3).dirTo(-.5, -.6, .6, a3).faceTo(-.3, -.6, -.4, a3);
      O.toward(.36, 1.40, -.24, a2).dir(.5, .6, -.6).face(-1, 0, -.5).hand(BLADE);
      g.crouch = .12 + .28 * a2; g.lean = .04 + .18 * a2; g.hipF = .03 + .07 * a2; g.twist = -.3 * a2;
    }
    return;
  }
  _poseStorm() {
    const L = this.wish[0], O = this.wish[1], g = this.goal, held = this.after < 0, ab = this.ability, se = sin(this.e), ce = cos(this.e);
    if (ab === 'orb') {
      // cupped hands hold the orb, then push it out
      // (review 10: held out to the lead side and up, x 0.42, y 1.45, so its light shows past the body from behind)
      L.at(.42, 1.45, .34).dir(0, .25, 1).face(0, 1, 0).hand(SPREAD, CUP, .3); O.at(.02, 1.32, .32).dir(-.4, .1, 1).face(-.6, .7, 0).hand(RELAXED);
      if (!held) { const p = this._kf(0, .14); const du = .82 * ce + .57 * se, df = -.82 * se + .57 * ce, fu = .82 * se - .57 * ce, ff = .82 * ce + .57 * se;   // (the push's fingers 35 degrees on toward the aim, as the throw's: review 5)
        for (const w of this.wish) w.toward(.12, 1.32 + .3 * se, .52 * ce, p).dir(0, du, df).face(0, fu, ff).hand(CUP, FLAT, p); { const s = sin(this.e), c = cos(this.e); L.toward(.30, 1.45 + s * .52, c * .52, p).dirTo(.45, s, c, p).faceTo(0, -c, s, p); } g.hipF = .06 * p; }   // (L out from the lead side it was held on: review 10)
      O.glow = 1; g.wide = .05;
      return;
    }
    // one arm high, a finger to the sky; the other points at the aim
    L.at(.12, 1.90, .05).dir(0, 1, 0).face(-1, 0, .1).hand(POINT);
    this.point(O, .45).face(0, -ce, se).hand(POINT);
    O.glow = .5;
    // a strike: the raised arm snaps down to point at the target as the bolt lands
    if (!held) {
      // let go, the call: the raised arm thrusts higher, the pointing arm drops low and out
      const p = this._kf(0, .08);
      L.toward(.16, 1.93, .02, p); O.toward(.42, .98, .02, p).dir(.6, -1, 0).face(-1, -.2, .3).hand(SPREAD);
      g.lookUp = .35 * p; g.lean = -.05 * p; g.side = -.16 * p; g.toe = .05 * p;
      return;
    }
    const s = ease(0, .06, this.strike) * (1 - ease(.32, .55, this.strike)) * (this.strike < .55 ? 1 : 0);
    if (s > 0) {
      const pk = this._pk; this.point(pk, .47);
      L.toward(pk.p[0], pk.p[1], pk.p[2], s).dir(lerp(0, pk.along[0], s), lerp(1, pk.along[1], s), lerp(0, pk.along[2], s)).face(lerp(-1, 0, s), -ce * s, lerp(.1, se, s));
      g.lean = .08 * s;
    }
    return;
  }
  _poseMist() {
    const L = this.wish[0], O = this.wish[1], g = this.goal, held = this.after < 0, t = this._t;
    // arms wide and low, rising and falling with slow breath; fingers loose and fluttering
    const u = .5 - .5 * cos(t * 1.9);
    for (const w of this.wish) w.at(.40 + .04 * u, .90 + .10 * u, .14).dir(1, -.4, .25).face(0, -1, .25).hand(SPREAD);
    g.sink = .06;
    L.flutter = O.flutter = .8; O.glow = 1; g.hipS = .03 * sin(t * .95); g.wide = .04;
    // let go (review 5): both arms sweep forward and out, low, the palms turning from down to out, a small step in
    if (!held) { const p = this._kf(0, .4); for (const w of this.wish) w.toward(.58, 1.24, .26, p).dir(lerp(1, 0, p), lerp(-.4, -.2, p), lerp(.25, 1, p)).face(lerp(0, .2, p), lerp(-1, 0, p), lerp(.25, 1, p)); g.sink = .06 * (1 - p); g.step = .18 * p; g.hipF = .06 * p; g.lean = .18 * p; g.bow = .2 * p; }
    return;
  }
  _poseBloom() {
    const L = this.wish[0], O = this.wish[1], g = this.goal, h = this.hold, ch = this.charge, held = this.after < 0, ab = this.ability;
    if (ab === 'revive') {
      // both hands open over the ground, head bowed
      for (const w of this.wish) w.at(.20, .93, .38).dir(.1, -.1, 1).face(0, -1, .1).hand(SPREAD);
      g.lean = .30; g.bow = .45; g.crouch = .25; O.glow = 1; g.wide = .07; g.hipF = -.06;
      // let go: both hands press down into the ground, fingers down with them
      if (!held) { const q = this._kf(0, .1); for (const w of this.wish) w.toward(.22, .70, .40, q).dirTo(0, -1, .3, q).faceTo(0, -.3, -1, q); }
      return;
    }
    if (ab === 'giant') {
      // both arms rise high
      const p = ease(0, 1, h * .8 + ch * .5);
      for (const w of this.wish) w.at(.26, 1.25 + .70 * p, .14).dir(0, 1, .2).face(0, -.2, 1).hand(RELAXED, SPREAD, p);
      g.lookUp = .25 * p; g.lean = -.06 * p; O.glow = 1;
      // let go: both arms thrust straight up, as the trees will
      if (!held) { const q = this._kf(0, .1); L.toward(.20, 1.95, .06, q).dirTo(.15, 1, .05, q); O.toward(.20, 1.95, .06, q).dirTo(0, 1, .05, q); }   // (the lead's fingers a little out, along the arm: review 5, straight up bent 43 degrees to the thumb)
      return;
    }
    if (ab === 'grow' && this.sent >= 0) {
      // one arm sweeps low the way it runs
      const s = ease(0, .07, this.sent);
      L.at(.36, .92, -.04).toward(.12, .88, .48, s).dir(lerp(.6, 0, s), lerp(-.2, 0, s), 1).face(0, -1, .1).hand(FLAT, SPREAD, .4);
      O.at(.26, 1.05, .05).hand(RELAXED);
      g.lean = .18 * s; g.crouch = .12; g.step = .16 * s; g.hipF = .05 * s;
      return;
    }
    // hands rising from low at the sides, palms turning up as they come, lifting what grows
    const p = ease(.1, .95, ch);
    for (const w of this.wish) w.at(.46 + .04 * p, .80 + .40 * p, .10).dir(.6, .2, .5).face(-.7 * sin(PI * p), lerp(-.3, 1, p), .3).hand(RELAXED, SPREAD, .3 + .7 * p);
    g.lean = -.12 * p; g.lookUp = .3 * p;
    O.glow = 1; g.toe = .07 * p; g.lookUp = .12 * p;
    if (!held) {
      // the lift: both arms rise straight up, palms up, the head after them
      const q = this._kf(0, .28);
      for (const w of this.wish) w.toward(.12, 1.80, .06, q).dir(0, 1, .1).face(0, .3, 1).hand(SPREAD);
      g.lean = -.06 * q; g.lookUp = .4 * q; g.crouch = 0; g.toe = .09;
    }
    return;
  }
  _poseTime() {
    const L = this.wish[0], O = this.wish[1], g = this.goal, ch = this.charge, held = this.after < 0, se = sin(this.e), t = this._t;
    if (this.tap && !held) {
      // stop: a flat hand, palm out to the aim
      const p = this._kf(0, .1);
      L.at(.18, 1.30, .25).toward(.15, 1.42 + .2 * se, .42, p).dir(0, 1, .1).face(0, 0, 1).hand(FLAT);
      O.at(.08, 1.30, .26).dir(-1, .2, 0).face(0, 0, -1).hand(FLAT);
      return;
    }
    // the lead hand draws circles like a clock hand, index and middle out; the other flat at the chest
    const f = this.form, speed = f.includes('Rewind') ? -2.6 : f.includes('Slow') ? .9 : f.includes('Fast') ? 5.2 : 2.2;
    // one arm out level to the side, its two fingers drawing a clock's circle at the end of it; the other flat at
    // the chest; the body already turning slowly the way the hand goes
    const a = t * speed, R = .20 + .03 * ch;   // (review 5: a circle that reads from play distance)
    L.at(.56, 1.64 + cos(a) * R, .06 + sin(a) * R).dir(1, cos(a) * .12, sin(a) * .12).face(0, -.2, 1).hand(POINT);   // (the fingers on along the arm, the hand drawing the circle: review 5, a finger circling about the hand bent the wrist 54 degrees to the side)
    O.at(.08, 1.30, .26).dir(-1, .2, 0).face(0, 0, -1).hand(FLAT);
    O.glow = .3; g.hipS = .015 * sin(a); g.twist = -.25 - .25 * sin(t * .8 * Math.sign(speed)); g.lean = .05;
    if (!held) {
      // let go (review 5): 'stop', both palms out flat to the aim, the arms straight, the body squared to it
      const p = this._kf(0, .3);
      // (review 7: both palms pushed out level, below the chin, each on its own side, the off one at the chest and
      // shoulder, not in front of the eyes; no lift on the lead's push)
      const y = 1.38 + .25 * se, ce = cos(this.e);
      L.toward(.18, y, .52 * ce, p).dirTo(0, ce, -se, p).faceTo(0, se, ce, p).hand(FLAT);
      O.toward(.30, y - .03, .48 * ce, p).dirTo(0, ce, -se, p).faceTo(0, se, ce, p).hand(FLAT);
      g.twist = lerp(g.twist, 0, p); g.lean = -.06 * p; g.hipF = -.03 * p; O.glow = .3 + .6 * p;
    }
    return;
  }
  _poseSpace() {
    const O = this.wish[1], g = this.goal, h = this.hold, ch = this.charge, held = this.after < 0;
    // both hands hook into the air and pull it apart, tearing an opening; let go, they push through
    const open = ease(0, .7, h * .6 + ch * .6);
    for (const w of this.wish) w.at(.05 + .24 * open, 1.88, .24 - .08 * open).dir(.1, 1, .3).face(lerp(-.2, 1, open), 0, lerp(1, .2, open)).hand(HOOK, SPREAD, .4);
    g.lookUp = .2; g.lean = -.04;
    O.glow = 1; g.wide = .06;
    if (!held) {
      // let go: the opening torn wide, both hands flung up and out (a Y from behind), leaning back into it
      const p = this._kf(0, .12);
      for (const w of this.wish) w.toward(.56, 1.82, .06, p).face(1, 0, 0).dir(.2, 1, .1).hand(HOOK, SPREAD, p);
      g.lean = -.14 * p; g.lookUp = .25 * p; g.hipF = -.03 * p;
    }
    return;
  }
}
