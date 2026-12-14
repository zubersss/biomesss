// How the traveller casts (?gest=0 for the old one static pose per power). Each power moves the body the way it acts,
// from what the power is doing this frame (game/powers.js, given on `world` by main.js): which power is held, which of
// its abilities, how charged, whether what it made has left the hand, a bolt landing, when it is let go, a tap, and
// where it is aimed in the world. A cast goes through anticipation, action, follow-through and settle; every target
// rides a critically damped spring and every weight an exponential ease, so nothing pops when the power changes, the
// player takes off or lands, or the frame rate drops.
// Targets are authored in an "aim frame": y up from the feet, z toward the aim along the ground, x out from the side
// of the arm being posed (the lead arm casts; it is the one on the aim's side). The traveller's skeleton solves the
// arms to them (traveller.js) and the fingers take the shapes asked for (hands.js).
import { RELAXED, FIST, FLAT, CUP, CLAW, POINT, TWO, SPREAD, BLADE, HOOK } from './hands.js';
const { sin, cos, exp, min, max, atan2, hypot, sqrt, PI } = Math;
const sat = x => max(0, min(1, x));
const ease = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
export const WIND = 0, FIRE = 1, WATER = 2, GRAVITY = 3, ICE = 4, STORM = 5, MIST = 6, BLOOM = 7, TIME = 8, SPACE = 9;
// Hand light colours, as before (traveller.js GESTURES), and how long each power's follow-through lasts, s.
const TINT = [[.41, .90, 1], [1, .24, .035], [.075, .50, 1], [.55, .21, 1], [.40, .80, 1], [.67, .77, 1], [.70, .94, .97], [.27, 1, .26], [1, .68, .18], [.35, .33, 1]];
// The hand put down in a hard landing, model space (+x right, -z forward).
const BRACE = { p: [-.30, .10, -.30], along: [-.25, -.15, -1], palm: [0, -1, 0] };
// How hard each power's release kicks the hips back (m/s into the recoil spring), times (0.4 + charge).
const RECOIL = [.55, .3, .3, .5, .2, .45, 0, 0, 0, .45];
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
function normalize(a) { const l = hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; }

export class Cast {
  constructor() {
    this.wish = [new Wish(), new Wish()];          // lead, off
    // per arm in model space (0 left, 1 right): the eased wrist place, its velocity, finger and palm directions
    this.arm = [0, 1].map(() => ({ p: new Float64Array([0, 1, 0]), v: new Float64Array(3), goal: new Float64Array(3),
      along: new Float64Array([0, -1, 0]), palm: new Float64Array([1, 0, 0]), w: 0, glow: 0, fresh: true }));
    this.body = { twist: 0, lean: 0, bow: 0, look: 0, lookUp: 0, crouch: 0, side: 0, hipF: 0, hipS: 0, wide: 0, step: 0 };
    this.goal = { twist: 0, lean: 0, bow: 0, look: 0, lookUp: 0, crouch: 0, side: 0, hipF: 0, hipS: 0, wide: 0, step: 0 };
    // the stance in the body's axes: hips moved (x, z), feet set apart, the off-side foot stepped forward (x, z), and
    // a recoil (a spring kicked back by big releases)
    this.stance = { x: 0, z: 0, fx: [0, 0], fz: [0, 0], foot: 1, latched: false, dx: 0, dz: -1, rx: 0, rz: 0, lean: 0 };
    this.recoil = { x: 0, v: 0 };
    this.aim = new Float64Array(3); this.brace = 0;
    this._along = new Float64Array(3); this._palm = new Float64Array(3); this._pk = new Wish();
    this.reset();
  }
  reset() {
    this.kind = -1; this.ability = ''; this.form = ''; this.hold = 0; this.charge = 0; this.after = -1; this.tap = false;
    this.sent = -1; this.strike = 9; this.lead = 1; this.weight = 0; this.held = false; this.level = 1; this.dirSeen = false;
    for (const a of this.arm) { a.w = 0; a.glow = 0; a.fresh = true; a.v.fill(0); }
    for (const k in this.body) this.body[k] = 0;
    if (this.stance) { const st = this.stance; st.x = st.z = st.rx = st.rz = st.lean = 0; st.fx[0] = st.fx[1] = st.fz[0] = st.fz[1] = 0; st.latched = false; }
    if (this.recoil) this.recoil.x = this.recoil.v = 0;
    this.brace = 0; this.bearing = 0;
  }
  // world: castKind (held, -1), castTap (tapped this frame), castCharge, castAbility, castForm, castSent,
  // castLetGo (power let go this frame), castLetGoAbility, castLetGoTap, castStrike (a bolt landed this frame),
  // castAim [x, y, z] (where it acts), castDir [dx, dz, slid].
  step(dt, world, pl, cam, time) {
    const held = world.castKind >= 0 && world.castKind < 10 ? world.castKind : -1;
    const letGo = world.castLetGo >= 0 && world.castLetGo < 10 ? world.castLetGo : world.castTap >= 0 && world.castTap < 10 ? world.castTap : -1;
    // where the power acts, in the body's own axes (+x right, -z forward, from the feet)
    const A = world.castAim;
    if (A) {
      const dx = A[0] - pl.x, dy = A[1] - pl.y, dz = A[2] - pl.z, c = cos(pl.yaw), s = sin(pl.yaw);
      this.aim[0] = c * dx + s * dz; this.aim[1] = dy; this.aim[2] = -s * dx + c * dz;
    } else { this.aim[0] = 0; this.aim[1] = 0; this.aim[2] = -20; }
    if (held >= 0) {
      if (held !== this.kind || !this.held || this.after >= 0) {
        // a new cast: the lead arm is the one on the aim's side (kept for the cast)
        const az = atan2(this.aim[0], -this.aim[2]);
        this.lead = az < -.5 ? 0 : az > -.15 ? 1 : this.kind >= 0 ? this.lead : 1;
        if (held !== this.kind || this.after >= 0) { this.hold = 0; this.charge = 0; this.sent = -1; this.strike = 9; this.dirSeen = false; }
        this.after = -1; this.tap = false;
      }
      this.kind = held; this.hold += dt;
      this.ability = world.castAbility || ''; this.form = world.castForm || '';
      this.charge += (sat(world.castCharge || 0) - this.charge) * (1 - exp(-dt * 9));
      if (world.castSent) { if (this.sent < 0) this.sent = 0; else this.sent += dt; } else this.sent = -1;
      if (world.castDir && world.castDir[2] > 0) this.dirSeen = true;
      this.weight += (1 - this.weight) * (1 - exp(-dt * 10));
    } else if (letGo >= 0 && (this.after < 0 || letGo !== this.kind)) {
      // let go (or a tap that came and went within the frame): the follow-through starts now
      if (letGo !== this.kind) { this.hold = .12; this.charge = .45; this.lead = 1; this.ability = world.castLetGoAbility || ''; this.form = ''; this.weight = max(this.weight, .5); }
      // (the release frame itself holds the pose: what is let go leaves the hand where it is; the follow-through
      // starts on the next frame)
      this.kind = letGo; this.after = -1e-6; this.tap = !!world.castLetGoTap || world.castTap === letGo;
      this.recoil.v -= RECOIL[letGo] * (.4 + this.charge) * (this.ability === 'fireball' ? 0 : 1);
      if (world.castLetGoAbility !== undefined) this.ability = world.castLetGoAbility || this.ability;
      this.weight += (1 - this.weight) * (1 - exp(-dt * 10));
    } else if (this.kind >= 0) {
      this.after = this.after < 0 ? 0 : this.after + dt;
      // follow-through holds the weight, then it settles away
      if (this.after > FOLLOW[this.kind]) this.weight *= exp(-dt * 5.5);
      if (this.weight < .003) { this.kind = -1; this.weight = 0; }
    }
    this.held = held >= 0;
    // (a bolt of this cast's own storm kicks the recoil, the first of a burst only: chain lightning and volleys strike
    // every tenth of a second)
    if (world.castStrike && this.kind === STORM && this.held && this.strike > .3) this.recoil.v -= RECOIL[STORM] * 1.2;
    this.strike = world.castStrike ? 0 : this.strike + dt;
    { // the recoil: an underdamped spring, in substeps
      const R = this.recoil, n = Math.max(1, Math.ceil(dt / .012)), h = dt / n;
      for (let i = 0; i < n; i++) { R.v += (-90 * R.x - 9 * R.v) * h; R.x += R.v * h; }
      if (Math.abs(R.x) > .05) { R.x = Math.sign(R.x) * .05; R.v = 0; }
    }
    if (/heavy|crushing/.test(this.form)) this.level = 2; else if (/weightless|light/.test(this.form)) this.level = 0;
    const W = this.weight;
    const g = this.goal;
    g.twist = g.lean = g.bow = g.look = g.lookUp = g.crouch = g.side = g.hipF = g.hipS = g.wide = g.step = 0;
    const lead = this.wish[0], off = this.wish[1];
    lead.reset(); off.reset();
    // aim: its bearing from the body, and its elevation seen from the chest
    const az = atan2(this.aim[0], -this.aim[2]), flat = hypot(this.aim[0], this.aim[2]);
    // (an aim right behind keeps the side it came from: no flip from one shoulder to the other as it crosses)
    if (Math.abs(az) < 2.4) this.bearing = max(-1.25, min(1.25, az));
    const bearing = this.bearing;
    this.e = max(-1.15, min(1.25, atan2(this.aim[1] - 1.35, max(.5, flat))));
    if (this.kind >= 0 && W > 0) this.pose(time);
    // the torso turns part of the way toward the aim; the arms the rest
    g.twist += .55 * bearing * W; g.look += .35 * bearing * W; g.lookUp += .45 * this.e * W;
    for (const k in g) { if (k !== 'twist' && k !== 'look' && k !== 'lookUp') g[k] *= W; }
    const e = 1 - exp(-dt * 8);
    for (const k in this.body) this.body[k] += (g[k] - this.body[k]) * e;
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
      if (brace > 0) {
        const B = BRACE;
        for (let i = 0; i < 3; i++) arm.goal[i] += (B.p[i] - arm.goal[i]) * brace;
      }
      if (arm.fresh) { arm.p.set(arm.goal); arm.v.fill(0); arm.fresh = false; }
      spring(arm.p, arm.v, arm.goal, wish.w > 0 ? 22 : 12, dt);
      normalize(toModel(wish.along, m, c, s, along)); normalize(toModel(wish.palm, m, c, s, palm));
      if (brace > 0) for (let i = 0; i < 3; i++) { along[i] += (BRACE.along[i] - along[i]) * brace; palm[i] += (BRACE.palm[i] - palm[i]) * brace; }
      const r = 1 - exp(-dt * 14);
      for (let i = 0; i < 3; i++) { arm.along[i] += (along[i] - arm.along[i]) * r; arm.palm[i] += (palm[i] - arm.palm[i]) * r; }
      normalize(arm.along); normalize(arm.palm);
      arm.w += (max(wish.w * W, brace) - arm.w) * (1 - exp(-dt * (brace > 0 ? 16 : 9)));
      arm.glow += (wish.glow * W - arm.glow) * (1 - exp(-dt * 12));
      arm.shape = wish.shape; arm.shape2 = wish.shape2; arm.mix = wish.mix; arm.flutter = wish.flutter * W;
      if (brace > wish.w * W) { arm.shape = SPREAD; arm.shape2 = FLAT; arm.mix = .4; }
    }
    this.tint = this.kind >= 0 ? TINT[this.kind] : TINT[0];
  }
  // A point on the line from the lead shoulder to the aim, `reach` m out (aim frame).
  point(w, reach, up = 0) {
    const e = this.e + up;
    return w.at(.17, 1.45 + sin(e) * reach, cos(e) * reach).dir(0, sin(e), cos(e));
  }
  pose(t) {
    const L = this.wish[0], O = this.wish[1], g = this.goal, h = this.hold, ch = this.charge, r = this.after;
    const held = r < 0, ab = this.ability, e = this.e, se = sin(e), ce = cos(e);
    L.w = O.w = 1; L.glow = 1; O.glow = .55;
    // keyframes after release: k(a, b) is 0 before a, 1 after b
    const k = (a, b) => held ? 0 : ease(a, b, r);
    switch (this.kind) {
      case WIND: {
        if (ab === 'tornado') {
          // one arm high, the hand circling overhead; the other points where it walks
          const a = t * 7.5;
          L.at(.10 + .07 * cos(a), 1.96, .06 + .07 * sin(a)).dir(0, 1, .15).face(-.3, -.2, .9).hand(SPREAD, CLAW, .45);
          this.point(O, .44, -.05).face(0, -1, 0).hand(POINT);
          if (this.sent >= 0) O.toward(.17, 1.45 + se * .46, ce * .46, 1);
          g.lean = -.05; L.glow = 1; O.glow = .5; g.wide = .06; g.hipS = -.03;
          break;
        }
        // stir: both hands in a level circle at chest height, palms out
        const a = t * (2.6 + 3.4 * ch), rad = .05 + .06 * ch, back = .12 * (1 - ease(.04, .28, h));
        L.at(.21 + rad * cos(a), 1.25, .30 - back + rad * sin(a)).dir(0, 1, .2).face(0, .05, 1).hand(FLAT, SPREAD, .35);
        O.at(.21 + rad * cos(a + PI), 1.25, .30 - back - rad * sin(a + PI)).dir(0, 1, .2).face(0, .05, 1).hand(FLAT, SPREAD, .35);
        O.glow = .9;
        if (!held) {
          // the sweep: from the stir both arms fling out level to the sides, palms leading out (read from behind as a
          // wide level bar at the shoulders)
          const p = k(0, .12), amp = .6 + .4 * (this.tap ? .7 : ch);
          for (const w of [L, O]) w.toward(.24 + .42 * amp, 1.46, .16 - .12 * amp, p).dir(1, .05, .35).face(lerp(0, .7, p), 0, lerp(1, .7, p)).hand(FLAT, SPREAD, .3);
          g.lean = .05 * p; g.hipF = .05 * p * amp; g.lookUp = .1 * p;
        }
        g.wide += .05; if (held) g.hipF = -.03;
        break;
      }
      case FIRE: {
        if (ab === 'out') {
          // smother: both palms press down and out
          const press = .03 * sin(t * 3.1);
          for (const w of [L, O]) w.at(.31, 1.04 - press - .05 * k(0, .12), .30).dir(.25, 0, 1).face(0, -1, .1).hand(FLAT, SPREAD, .5);
          g.crouch = .35 + .1 * k(0, .12); g.lean = .14; O.glow = 1; g.wide = .07; g.hipF = .03;
          break;
        }
        if (ab === 'fireball') {
          // the ball held up on the lead hand (it sits on the palm: Powers._inHand), drawn back as it grows, the torso
          // turned away, the off hand guarding toward the aim
          L.at(.28, 1.40 + .05 * ch, .22 - .22 * ch).dir(0, .55, 1).face(0, .45, 1).hand(CUP, SPREAD, .35);
          O.at(.14, 1.32, .34).dir(0, .9, .4).face(0, .1, 1).hand(FLAT);
          g.twist = -.38 * ch; g.hipF = -.05 * ch; g.hipS = .03 * ch;
          if (!held) {
            // step and throw: wind back high, whip through toward the aim, the hand opening at the release, and on across
            const a = k(0, .07), b = k(.06, .17), c = k(.16, .42);
            L.toward(.32, 1.47, -.10, a).toward(.15, 1.40 + se * .3, .46 * ce, b).toward(-.06, 1.06, .34, c);
            if (b > .5) L.dir(0, se, ce).face(0, -.3, 1).hand(SPREAD); else L.hand(CUP);
            O.toward(.20, 1.15, .05, b);
            g.twist = lerp(-.42, .45, b) * (1 - .5 * c); g.lean = .14 * b;
            // step into the throw with the other foot, the weight going over it
            g.step = .22 * ease(0, .12, r); g.hipF = lerp(-.05, .10, b); g.hipS = lerp(.03, -.02, b);
          }
          break;
        }
        // heat on the ground: palm down and pressing toward the aim; the off hand guards
        const press = held ? .02 * sin(t * 6) * ch + .03 * ch : .05 * k(0, .1);
        this.point(L, .36 + press + .06 * ease(0, .2, h), -.35).face(0, se - .9, ce);
        L.dir(0, .25, 1).hand(FLAT, SPREAD, .4);
        O.at(.13, 1.22, .20).dir(-.2, 1, .3).face(-1, 0, .3).hand(FIST, RELAXED, .4);
        g.lean = .06; g.hipF = .03; g.wide = .04;
        if (!held) {
          // the thrust: the lead arm drives out and up past the aim's side, fingers flung open; the other pulls back low
          const p = k(0, .08);
                    L.toward(.44, 1.66, .26, p).dir(.6, .7, .6).face(0, -.2, 1).hand(SPREAD);
          O.toward(.34, 1.02, -.26, p).dir(0, -1, -.4).face(-1, 0, 0).hand(FIST);
          g.twist = .55 * p; g.lean = .14 * p; g.hipF = .09 * p; g.step = .18 * p; g.side = .12 * p;
        }
        break;
      }
      case WATER: {
        // palms up, lifting water from below in a slow, flowing rise; a surge sweeps on
        const u = .5 - .5 * cos(t * 2.3), lift = (.5 + .5 * ch) * u;
        for (const w of [L, O]) w.at(.24 + .04 * u, .98 + .30 * lift, .25 + .05 * u).dir(0, .25, 1).face(.05, 1, 0).hand(CUP, RELAXED, .4);
        O.glow = .9;
        if (/Surge/.test(this.form)) {
          const s = .5 - .5 * cos(t * 3.4);
          for (const w of [L, O]) w.at(.22, 1.05 + .2 * s, .18 + .32 * s).dir(0, lerp(-1, .2, s), lerp(-.3, 1, s)).face(0, lerp(1, -.4, s), lerp(.2, 1, s)).hand(RELAXED, FLAT, s);
        }
        if (!held) {
          // a wave: scooped low, then pushed out and away to the lead side, wrists leading, fingers trailing; the body
          // leans over with it (from behind: both arms to one side, the robe tilting)
          const s = k(0, .2), d = k(.12, .4);
          L.toward(.56, 1.18, .30, s); O.toward(-.20, 1.16, .44, s);
          for (const w of [L, O]) w.dir(lerp(.2, 1, d), lerp(-1, -.1, d), lerp(-.3, .5, d)).face(0, lerp(.6, -.4, s), lerp(.3, 1, s)).hand(RELAXED, FLAT, d);
          g.lean = .1 * s; g.hipF = .04 * s; g.hipS = .06 * s; g.side = .22 * s;
        }
        g.wide += .05; if (held) g.hipF = -.02 + .03 * u;
        break;
      }
      case GRAVITY: {
        if (ab === 'hole') {
          // both hands cup a sphere and squeeze it
          const half = .15 - .05 * ch + .01 * sin(t * 5);
          for (const w of [L, O]) w.at(half, 1.32 + .14 * se, .34 + .04 * ce).dir(-.2, .35, 1).face(-1, .15, 0).hand(CUP, CLAW, .3 + .4 * ch);
          O.glow = 1; g.crouch = .08; g.wide = .06;
          break;
        }
        if (ab === 'fields') {
          const heavy = this.level === 2, both = /crushing|weightless/.test(this.form);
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
          break;
        }
        if (ab === 'throw' && this.sent >= 0) {
          // the heave: from the chest out along the aim, then the lead hand steers it
          const s = this.sent, a = ease(0, .14, s), b = ease(.14, .45, s);
          for (const w of [L, O]) w.at(.10, 1.30, .14).toward(.15, 1.34 + se * .32, .48 * ce, a).dir(0, ce, -se).face(0, se, ce).hand(FLAT);
          O.toward(.24, 1.05, .10, b).hand(RELAXED);
          g.lean = .16 * a * (1 - .5 * b); g.crouch = .12 * (1 - a); g.step = .18 * a; g.hipF = .10 * a * (1 - .4 * b);
          break;
        }
        // the gather: a clawed hand reaches out, and draws back to the chest as things come
        const out = ease(0, .25, h) * (1 - .75 * ch), shake = .010 * ch * sin(t * 23);
        this.point(L, .46).toward(.14, 1.30, .17, 1 - out).face(0, se, ce).hand(CLAW);
        L.p[1] += shake;
        O.at(.30, 1.02, .14).dir(.2, -.2, 1).face(0, -.4, 1).hand(SPREAD, RELAXED, .5);
        g.lean = -.05 * ch; g.wide = .08; g.hipF = -.04 * ch;
        if (!held) {
          // let go: what was gathered is pressed down; a deep wide crouch, both palms driving down and out
          const s = k(0, .12);
          for (const w of [L, O]) w.toward(.40, .80, .18, s).dir(.6, -.2, 1).face(0, -1, .1).hand(FLAT, SPREAD, .5);
          g.crouch = .6 * s; g.wide = .08 + .06 * s; g.lean = .12 * s;
        }
        break;
      }
      case ICE: {
        // crouched, one hand sweeping low across, fingers stiff together like a blade
        const a = sin(t * 2.4);
        L.at(.08 + .24 * a, .93, .38).dir(.5 * cos(t * 2.4), -.05, 1).face(0, -1, .05).hand(BLADE);
        O.at(.30, 1.02, -.12).dir(0, -1, -.2).face(-1, 0, 0).hand(RELAXED);
        g.crouch = .30; g.lean = .10; g.wide = .09; g.hipF = .03;
        if (!held) {
          // the chop: up, then sharply down toward the aim
          const a1 = k(0, .07), a2 = k(.07, .16);
          L.toward(.18, 1.58, .22, a1).toward(-.12, .98 + .25 * se, .46, a2).dir(-.4, lerp(1, -.4, a2), lerp(.1, 1, a2)).face(-1, 0, 0).hand(BLADE);
          // the other arm flies up and back for balance as the blade hand cuts down across
          O.toward(.36, 1.40, -.24, a2).dir(.5, .6, -.6).face(0, -1, 0).hand(BLADE);
          g.crouch = .30 + .10 * a2; g.lean = .10 + .12 * a2; g.hipF = .03 + .07 * a2; g.twist = -.3 * a2;
        }
        break;
      }
      case STORM: {
        if (ab === 'orb') {
          // cupped hands hold the orb, then push it out
          for (const w of [L, O]) w.at(.13, 1.28, .32).dir(0, .3, 1).face(-.8, .55, 0).hand(CUP);
          if (!held) { const p = k(0, .14); for (const w of [L, O]) w.toward(.12, 1.32 + .3 * se, .52 * ce, p).face(0, se, ce).hand(CUP, FLAT, p); g.hipF = .06 * p; }
          O.glow = 1; g.wide = .05;
          break;
        }
        // one arm high, a finger to the sky; the other points at the aim
        L.at(.12, 1.97, .05).dir(0, 1, 0).face(-1, 0, .1).hand(POINT);
        this.point(O, .45).face(0, -1, 0).hand(POINT);
        O.glow = .5;
        // a strike: the raised arm snaps down to point at the target as the bolt lands
        if (!held) {
          // let go, the call: the raised arm thrusts higher, the pointing arm drops low and out
          const p = k(0, .08);
          L.toward(.16, 2.02, .02, p); O.toward(.42, .98, .02, p).dir(.6, -1, 0).face(0, -1, 0).hand(SPREAD);
          g.lookUp = .35 * p; g.lean = -.05 * p;
          break;
        }
        const s = ease(0, .06, this.strike) * (1 - ease(.32, .55, this.strike)) * (this.strike < .55 ? 1 : 0);
        if (s > 0) {
          const pk = this._pk; this.point(pk, .47);
          L.toward(pk.p[0], pk.p[1], pk.p[2], s).dir(lerp(0, pk.along[0], s), lerp(1, pk.along[1], s), lerp(0, pk.along[2], s)).face(0, -s, 1 - s);
          g.lean = .08 * s;
        }
        break;
      }
      case MIST: {
        // arms wide and low, rising and falling with slow breath; fingers loose and fluttering
        const u = .5 - .5 * cos(t * 1.9);
        for (const w of [L, O]) w.at(.43 + .05 * u, .96 + .12 * u, .10).dir(1, -.35, .35).face(0, -1, .25).hand(SPREAD);
        L.flutter = O.flutter = .8; O.glow = 1; g.hipS = .03 * sin(t * .95); g.wide = .04;
        if (!held) { const p = k(0, .25); for (const w of [L, O]) w.toward(.46, 1.16, .20, p).face(lerp(0, .8, p), lerp(-1, 0, p), lerp(.25, .6, p)); }
        break;
      }
      case BLOOM: {
        if (ab === 'revive') {
          // both hands open over the ground, head bowed
          for (const w of [L, O]) w.at(.20, .93, .38).dir(.1, -.1, 1).face(0, -1, .1).hand(SPREAD);
          g.lean = .30; g.bow = .45; g.crouch = .25; O.glow = 1; g.wide = .07; g.hipF = -.06;
          break;
        }
        if (ab === 'giant') {
          // both arms rise high
          const p = ease(0, 1, h * .8 + ch * .5);
          for (const w of [L, O]) w.at(.26, 1.25 + .70 * p, .14).dir(0, 1, .2).face(0, .4, 1).hand(RELAXED, SPREAD, p);
          g.lookUp = .25 * p; g.lean = -.06 * p; O.glow = 1;
          break;
        }
        if (ab === 'grow' && this.sent >= 0) {
          // one arm sweeps low the way it runs
          const s = ease(0, .3, this.sent);
          L.at(.36, .92, -.04).toward(.12, .88, .48, s).dir(lerp(.6, 0, s), -.2, 1).face(0, -1, .1).hand(FLAT, SPREAD, .4);
          O.at(.26, 1.05, .05).hand(RELAXED);
          g.lean = .18 * s; g.crouch = .12; g.step = .16 * s; g.hipF = .05 * s;
          break;
        }
        // lean in, palms down over the ground; rise as the palms turn up
        const p = ease(.15, .95, ch);
        for (const w of [L, O]) w.at(.22 + .06 * p, .88 + .50 * p, .40 - .10 * p).dir(0, .3 * p, 1).face(0, lerp(-1, 1, p), sin(PI * p) * .6).hand(RELAXED, SPREAD, .5 * p);
        g.lean = .30 * (1 - p); g.crouch = .18 * (1 - p); O.glow = 1; g.hipF = -.05 * (1 - p); g.wide = .05;
        if (!held) {
          // the lift: both arms rise straight up, palms up, the head after them
          const q = k(0, .14);
          for (const w of [L, O]) w.toward(.17, 2.0, .08, q).dir(0, 1, .1).face(0, .3, 1).hand(SPREAD);
          g.lean = -.06 * q; g.lookUp = .4 * q; g.crouch = 0;
        }
        break;
      }
      case TIME: {
        if (this.tap && !held) {
          // stop: a flat hand, palm out to the aim
          const p = k(0, .1);
          L.at(.18, 1.30, .25).toward(.15, 1.42 + .2 * se, .42, p).dir(0, 1, .1).face(0, se, ce).hand(FLAT);
          O.at(.04, 1.30, .17).dir(-1, .2, 0).face(0, 0, -1).hand(FLAT);
          break;
        }
        // the lead hand draws circles like a clock hand, index and middle out; the other flat at the chest
        const speed = /Rewind/.test(this.form) ? -2.6 : /Slow/.test(this.form) ? .9 : /Fast/.test(this.form) ? 5.2 : 2.2;
        const a = t * speed, R = .09 + .02 * ch;
        L.at(.22 + sin(a) * R, 1.38 + cos(a) * R, .40).dir(sin(a), cos(a), .25).face(0, 0, 1).hand(TWO);
        O.at(.04, 1.30, .17).dir(-1, .2, 0).face(0, 0, -1).hand(FLAT);
        O.glow = .3; g.hipS = .015 * sin(a);
        if (!held) {
          // let go: the clock hand swings out level to the lead side and the body turns slowly after it
          const p = k(0, .2);
          L.toward(.60, 1.46, -.02, p).dir(1, .05, 0).face(0, -.2, 1).hand(TWO);
          g.twist = -.5 * p; g.lean = -.04 * p;
        }
        break;
      }
      case SPACE: {
        // both hands hook into the air and pull it apart, tearing an opening; let go, they push through
        const open = ease(0, .7, h * .6 + ch * .6);
        for (const w of [L, O]) w.at(.04 + .36 * open, 1.36, .40 - .10 * open).dir(.1, .15, 1).face(lerp(-.2, 1, open), 0, lerp(1, .2, open)).hand(HOOK);
        O.glow = 1; g.wide = .06;
        if (!held) {
          // let go: the opening torn wide, both hands flung up and out (a Y from behind), leaning back into it
          const p = k(0, .12);
          for (const w of [L, O]) w.toward(.40, 1.90, .08, p).face(1, .2, .3).dir(.5, 1, .1).hand(HOOK, SPREAD, p);
          g.lean = -.10 * p; g.lookUp = .25 * p; g.hipF = -.03 * p;
        }
        break;
      }
    }
  }
}
