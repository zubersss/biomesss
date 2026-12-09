// How the people move: their poses worked out on the CPU each frame, one set of joint angles per person, which the
// PEOPLE shader (wgsl/folk.js) only applies to the mesh. Doing it here rather than per vertex lets the body solve
// where its feet and hands must go (feet planted on the ground through each stride, hands on a tool's shaft, at the
// cheek drawing a bow, on the head scratching it), and remember what it was doing a moment ago so one action
// blends into the next instead of snapping. Everything is in the body's own frame at a size of 1 (feet at y 0,
// facing -z, x to its right); the shader scales and turns it into the world.
//
// The skeleton (rest pose; it must match the mesh in folk.js and the shader):
//   pelvis: its middle at (0, 0.92, 0); hip joints (±0.095, 0.92, 0), knees (±0.095, 0.50, 0), ankles (±0.095, 0.08, 0)
//   spine: turns about (0, 1.0, 0); shoulders (±0.21, 1.40, 0), elbows (±0.21, 1.12, 0), the grip of a fist
//   (±0.21, 0.82, 0); the neck (0, 1.50, 0), the head's middle (0, 1.625, 0)
// Turns: rotX positive swings a hanging limb forward; rotY positive turns the front toward the left; rotZ positive
// lifts +x. A limb's turn is rotX(swing) . rotZ(roll * side) . rotY(twist * side).

export const PERSON_FLOATS = 48;    // one person's row for the shader (12 vec4)

// the pose: indices into a Float32Array
const RP = 0, RR = 1, OX = 2, OY = 3, OZ = 4,            // the whole body: pitch, roll (about the feet), offset
  DROP = 5, SWAY = 6, PYAW = 7, PROLL = 8,               // pelvis: lowered, moved sideways, turned, rolled
  LEAN = 9, TWIST = 10, BEND = 11, SHRUG = 12,           // spine: forward, turned (shoulders against hips), sideways; shoulders up
  HY = 13, HP = 14, HR = 15,                             // head: turned left, pitched down, tilted
  LL = 16, RL = 20,                                      // legs: swing, roll, knee, foot
  LA = 24, RA = 28,                                      // arms: swing, roll, elbow, twist
  WL = 32, WR = 33, PULL = 34, LIFT = 35;                // wrists (how a held thing points), the bowstring drawn; -
const N = 36;

const PI = Math.PI;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const wrap = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
const hash = x => { const s = Math.sin(x * 91.3458 + 1.7) * 47453.5453; return s - Math.floor(s); };

// ---- small vector maths on [x, y, z] (allocation is fine here: a few dozen people a frame)
const v3 = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
const rY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
const rZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; };
const limb = (v, sw, ro, tw, side) => rX(rZ(rY(v, tw * side), ro * side), sw);
const limbInv = (v, sw, ro, tw, side) => rY(rZ(rX(v, -sw), -ro * side), -tw * side);

const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
// turning one direction into another at an even pace (two almost opposite go round by the front of the body)
function slerp(a0, b0, t) {
  const a = nrm(a0), b = nrm(b0), d = clamp(dot(a, b), -1, 1);
  if (d > 0.9995) return nrm(lerp3(a, b, t));
  let w = sub(b, mul(a, d));
  if (d < -0.995) { w = sub([0, 0, -1], mul(a, a[2] * -1)); if (len(w) < 1e-3) w = [1, 0, 0]; }
  w = nrm(w);
  const th = Math.acos(d) * t;
  return add(mul(a, Math.cos(th)), mul(w, Math.sin(th)));
}

// ---- the body's frames, as the shader has them
const P0 = [0, 0.92, 0], SP = [0, 1.0, 0], NECK = [0, 1.50, 0];
function pelvisDir(P, d) { return rZ(rY(d, P[PYAW]), P[PROLL]); }
function pelvisPt(P, p) { return add([P[SWAY], 0.92 - P[DROP], 0], pelvisDir(P, sub(p, P0))); }
function pelvisInv(P, q) { return add(P0, rY(rZ(sub(q, [P[SWAY], 0.92 - P[DROP], 0]), -P[PROLL]), -P[PYAW])); }
function chestDir(P, d) { return pelvisDir(P, rX(rZ(rY(d, P[TWIST]), P[BEND]), -P[LEAN])); }
function chestPt(P, p) { return pelvisPt(P, add(SP, rX(rZ(rY(sub(p, SP), P[TWIST]), P[BEND]), -P[LEAN]))); }
function chestInv(P, q) { return add(SP, rY(rZ(rX(sub(pelvisInv(P, q), SP), P[LEAN]), -P[BEND]), -P[TWIST])); }
function chestInvDir(P, d) { return rY(rZ(rX(rY(rZ(d, -P[PROLL]), -P[PYAW]), P[LEAN]), -P[BEND]), -P[TWIST]); }
function headPt(P, p) { return chestPt(P, add(NECK, rX(rZ(rY(sub(p, NECK), P[HY]), P[HR]), -P[HP]))); }
const SH_Y = 1.40, ARM_X = 0.21, L1 = 0.28, L2 = 0.30;      // shoulder, upper arm (to the elbow), forearm (to the grip)
// where a hand's grip is, posed (body frame)
function handPt(P, side, o) {
  const A = o === undefined ? (side < 0 ? LA : RA) : o;
  const S = [ARM_X * side, SH_Y + P[SHRUG], 0];
  const loc = add(S, limb(add([0, -L1, 0], rX([0, -L2, 0], P[A + 2])), P[A], P[A + 1], P[A + 3], side));
  return chestPt(P, loc);
}

// Puts a hand's grip at a point (body frame), the elbow toward `pole` (a direction, body frame): sets the arm's four
// angles. Out of reach, the arm points at it.
function armIK(P, side, target, pole) {
  const A = side < 0 ? LA : RA;
  const T = chestInv(P, target), S = [ARM_X * side, SH_Y + P[SHRUG], 0];
  let d = sub(T, S); let D = len(d);
  const dn = D > 1e-5 ? mul(d, 1 / D) : [0, -1, 0];
  D = clamp(D, 0.06, L1 + L2 - 0.002);
  const pl = chestInvDir(P, pole);
  let pn = sub(pl, mul(dn, dot(pl, dn))); if (len(pn) < 1e-4) pn = Math.abs(dn[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]; pn = nrm(pn);
  const cA = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), sA = Math.sqrt(1 - cA * cA);
  const u = nrm(add(mul(dn, cA), mul(pn, sA)));              // along the upper arm
  armFrom(P, side, u, sub(add(S, mul(dn, D)), add(S, mul(u, L1))), mul(pn, -1));
}
// Sets an arm's angles from the way its upper arm points (u, unit) and its forearm (f), in the chest's frame; `hint`
// is the way the forearm folds when the arm is straight
function armFrom(P, side, u, f0, hint) {
  const A = side < 0 ? LA : RA;
  const f = nrm(f0);
  let n = sub(f, mul(u, dot(f, u))); if (len(n) < 1e-3) n = sub(hint, mul(u, dot(hint, u)));
  if (len(n) < 1e-4) n = Math.abs(u[2]) < 0.9 ? [0, 0, -1] : [0, 1, 0];
  n = nrm(sub(n, mul(u, dot(n, u))));
  const x = cross(u, n);
  // the turn whose columns are (u x n, -u, -n), as rotX(a) . rotZ(b) . rotY(c)
  const b = Math.asin(clamp(u[0], -1, 1)), a = Math.atan2(-u[2], -u[1]), c = Math.atan2(-n[0], x[0]);
  P[A] = a; P[A + 1] = b * side; P[A + 3] = c * side; P[A + 2] = Math.atan2(dot(f, n), dot(f, u));
}
// An arm's upper arm and forearm directions (chest frame) from its angles
function armDirs(P, side) {
  const A = side < 0 ? LA : RA;
  return [limb([0, -1, 0], P[A], P[A + 1], P[A + 3], side), limb(rX([0, -1, 0], P[A + 2]), P[A], P[A + 1], P[A + 3], side),
    limb(rX([0, 0, -1], P[A + 2]), P[A], P[A + 1], P[A + 3], side)];
}
// Blends pose Q toward pose P by k (into P): angles as numbers, but the arms by where they point (so an arm swings
// the short way round, never through its own body), and the wrists from whichever is nearer
function blendPose(Q, P, k) {
  const dl = armDirs(Q, -1), dr = armDirs(Q, 1), el = armDirs(P, -1), er = armDirs(P, 1);
  for (let i = 0; i < N; i++) if (i !== WL && i !== WR) P[i] = mix(Q[i], P[i], k);
  armFrom(P, -1, slerp(dl[0], el[0], k), slerp(dl[1], el[1], k), slerp(dl[2], el[2], k));
  armFrom(P, 1, slerp(dr[0], er[0], k), slerp(dr[1], er[1], k), slerp(dr[2], er[2], k));
  if (k < 0.5) { P[WL] = Q[WL]; P[WR] = Q[WR]; }
}
// The wrist's turns that point a held thing (its shaft) along `dir` (body frame): the forearm turned about its own
// length (pr), then the hand bent (w). Returns both packed in one number (see pack2).
function wristFor(P, side, dir) {
  const A = side < 0 ? LA : RA;
  const f = rX(limbInv(chestInvDir(P, dir), P[A], P[A + 1], P[A + 3], side), -P[A + 2]);
  const pr = Math.abs(f[2]) < 1e-6 ? 0 : Math.atan(f[0] / f[2]);
  const g = rY(f, -pr);
  return pack2(wrap(Math.atan2(g[1], -g[2])), pr);
}
// two angles (radians, -4..4) in one float, to 1/256 of a radian (the shader unpacks them)
const pack2 = (a, b) => Math.floor(clamp(a + 4, 0, 7.996) * 256) * 2048 + Math.floor(clamp(b + 4, 0, 7.996) * 256);
const WRIST0 = pack2(0, 0);
// Stands a leg's ankle at a point (body frame): swing, roll, knee; the foot pitched to `foot` (radians, toes up +)
// against the ground. Out of reach the ankle rises (the heel lifts) rather than the foot sliding.
const THIGH = 0.42, SHIN = 0.42;
function legIK(P, side, target, foot) {
  const G = side < 0 ? LL : RL;
  const hip = pelvisPt(P, [0.095 * side, 0.92, 0]);
  // (in the pelvis's own turn)
  const d = rY(rZ(sub(target, hip), -P[PROLL]), -P[PYAW]);
  const D = clamp(len(d), 0.2, THIGH + SHIN - 0.001);
  const kn = -(PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - D * D) / (2 * THIGH * SHIN), -1, 1)));
  const ey = -THIGH - SHIN * Math.cos(kn), ez = -SHIN * Math.sin(kn);
  const b = Math.asin(clamp(d[0] / -ey, -0.9, 0.9));
  const sw = wrap(Math.atan2(d[2], d[1]) - Math.atan2(ez, ey * Math.cos(b)));
  P[G] = sw; P[G + 1] = b * side; P[G + 2] = kn;
  P[G + 3] = foot - (sw + kn);           // (the foot's pitch against the ground is the sum of the three turns)
}

// ---------------------------------------------------------------------------------------------------------------
// The poses. A row from the game (see FolkDraw): 0 x, 1 y, 2 z, 3 yaw | 4 kind, 5 phase, 6 speed, 7 seed | 8 knocked
// over, 9 tumble, 10 action, 11 how far through it | 12 look, 13 on fire, 14 burnt, 15 what it does (a chore, a
// throw) | 16 frozen, 17 wet, 18 struck, 19 mark | 20 size, 21 weapon, 22 ground, 23 its slot + 1 (0: no memory)
// Actions: 0 nothing (walking, standing, a carried thing), 1 panic (or burning, when on fire), 2 attack, 3 cowering,
// 4 puzzled, 5 getting up, 6 a chore (15 says which). Chores (15): 1 hoeing, 2 chopping wood, 3 gathering from the
// ground, 4 a jar on the head, 5 a bucket, 6 firewood on the shoulder, 7 arms folded, 8 hands on hips, 9 hands behind
// the back, 10 waving, 11 a child hopping about; 20: in deep water. With an attack, 15 is 1 for a throw (a spear thrown,
// not thrust).
export const CHORE = { HOE: 1, CHOP: 2, GATHER: 3, JAR: 4, BUCKET: 5, LOGS: 6, FOLD: 7, HIPS: 8, BACK: 9, WAVE: 10, HOP: 11 };
// what is held (the shader's prop): 0 none, 1 stone, 2 jar on the head, 3 bucket, 4 firewood, 5 hoe, 6 axe
const PROP_STONE = 1, PROP_JAR = 2, PROP_BUCKET = 3, PROP_LOGS = 4, PROP_HOE = 5, PROP_AXE = 6;

// Locomotion: walking or running at `spd` (m/s at a size of 1) with the gait at `ph`; standing still, weight shifts
// from foot to foot and the chest breathes. The feet are planted: each moves back under the body exactly as fast as
// the body goes forward while it bears weight (one cycle of `ph` is the length folkPhaseRate takes).
function gait(P, o) {
  const { ph, spd, mv, run, t, seed } = o;
  const L = 0.8 + 0.45 * Math.min(spd, 7);                 // (as folkPhaseRate)
  const beta = mix(0.52, 0.27, run);                       // the share of a cycle each foot bears weight
  const lift = mix(0.075, 0.22 + 0.035 * spd, run);
  // the pelvis: highest over the bearing foot when walking, lowest then when running; it rolls and sways over it
  const ms = PI * beta, cyc = ph - ms;
  const walkDrop = 0.03 + 0.035 * (1 - Math.cos(2 * cyc)) / 2, runDrop = 0.07 + 0.05 * (1 + Math.cos(2 * cyc)) / 2;
  // standing: weight on one foot then the other, now and then
  const wsh = Math.sin(t * 0.21 + seed * 17) + 0.6 * Math.sin(t * 0.13 + seed * 5);
  const ws = smooth(-0.6, 0.6, wsh) * 2 - 1;                // -1 on the left foot, 1 on the right
  const idle = 1 - mv;
  P[DROP] = mv * mix(walkDrop, runDrop, run) + idle * (0.012 + 0.006 * Math.abs(ws));
  P[SWAY] = -mv * mix(0.028, 0.012, run) * Math.cos(cyc) + idle * 0.035 * ws;
  P[PYAW] = -mv * mix(0.13, 0.2, run) * Math.cos(ph) + idle * 0.05 * ws;
  P[PROLL] = -mv * mix(0.06, 0.04, run) * Math.cos(cyc) + idle * 0.05 * ws;
  // the shoulders turn against the hips; the chest leans into the pace and breathes
  P[TWIST] = mv * mix(0.24, 0.42, run) * Math.cos(ph) - idle * 0.04 * ws;
  P[BEND] = -P[PROLL] * 0.6;
  P[LEAN] = mv * mix(0.05, 0.24, run) + idle * 0.02;
  const br = Math.sin(t * mix(1.6, 4.5, o.puff) + seed * 9);
  P[SHRUG] = 0.007 * br * (1 + 2 * o.puff); P[LEAN] += 0.008 * br * idle;
  // the head steadies: it looks where the body goes, nods a little with each step
  P[HY] = -(P[PYAW] + P[TWIST]) * 0.75;
  P[HP] = -P[LEAN] * 0.55 + mv * 0.03 * Math.cos(2 * cyc);
  P[HR] = -P[BEND] * 0.5 - P[PROLL] * 0.3;
  // the feet: planted while bearing, swung forward (lifted, the heel kicked up when running) between
  const wide = mix(0.11, 0.075, run);
  for (const side of [-1, 1]) {
    const u = ((ph / (2 * PI) + (side > 0 ? 0.5 : 0)) % 1 + 1) % 1;
    let f, y = 0.08, pitch;
    if (u < beta) {
      const k = u / beta;
      f = beta * L * (0.5 - k);
      // heel strike, flat, toe off
      pitch = 0.22 * (1 - smooth(0, 0.18, k)) - 0.55 * smooth(0.55, 1, k) * mix(1, 0.6, run);
    } else {
      const s = (u - beta) / (1 - beta), e = s * s * (3 - 2 * s);
      f = beta * L * (e - 0.5) - run * 0.28 * Math.sin(PI * s) * (1 - s) * Math.min(1, spd / 4);
      y += lift * Math.pow(Math.sin(PI * s), 0.8);
      pitch = -0.5 * (1 - smooth(0, 0.3, s)) + 0.15 * smooth(0.3, 0.8, s) + 0.1;
    }
    // standing: the feet where they rest (the free one a little forward and turned out)
    const restF = 0.012 + 0.035 * (0.5 - 0.5 * side * ws) * (0.6 + 0.8 * hash(seed * 3 + side));
    f = f * mv + restF * idle;
    y = mix(0.08, y, mv);
    // (a toe pivot or a heel strike raises the ankle off the ground)
    y += Math.max(0, -Math.sin(pitch)) * 0.12 * mv + Math.max(0, Math.sin(pitch)) * 0.05 * mv;
    const x = side * (wide * mv + (0.105 + 0.02 * hash(seed * 7)) * idle);
    legIK(P, side, [x, y, -f], pitch * mv);
  }
  // arms swing against the legs, the elbows bent more as it runs
  const amp = mv * mix(0.32, 0.85, run), elb = 0.14 + mv * mix(0.18, 1.45, run);
  P[LA] = -amp * Math.cos(ph) + idle * 0.03 * Math.sin(t * 0.9 + seed * 10); P[LA + 1] = 0.07 + 0.08 * run; P[LA + 2] = elb + mv * 0.15 * Math.max(0, -Math.cos(ph)); P[LA + 3] = 0.15;
  P[RA] = amp * Math.cos(ph) + idle * 0.03 * Math.sin(t * 0.8 + seed * 12); P[RA + 1] = 0.07 + 0.08 * run; P[RA + 2] = elb + mv * 0.15 * Math.max(0, Math.cos(ph)); P[RA + 3] = 0.15;
  P[RP] = P[RR] = P[OX] = P[OY] = P[OZ] = 0; P[WL] = P[WR] = WRIST0; P[PULL] = 0; P[LIFT] = 0;
}

// planted feet, for a body that stands still while it acts (a stance: the left foot `fl` forward, the right `fr`)
function stance(P, fl, fr, wide = 0.13) {
  legIK(P, -1, [-wide, 0.08, -fl], 0);
  legIK(P, 1, [wide, 0.08, -fr], 0);
}

// a weapon or tool carried while going about (spear upright, bow low in the left hand)
function carry(P, o) {
  const { weapon, t, mv } = o;
  if (weapon === 1 || weapon === 3) {
    const bob = 0.015 * Math.sin(o.ph * 2);
    armIK(P, 1, [0.25, 1.02 + bob, -0.14 - 0.04 * mv], [1, -0.4, 0.5]);
    P[WR] = wristFor(P, 1, [0.02, 1, -0.1 - 0.12 * mv]);
  } else if (weapon === 2) {
    P[LA] = 0.12 + P[LA] * 0.3; P[LA + 2] = 0.3; P[LA + 1] = 0.1;
    P[WL] = wristFor(P, -1, [0, -0.4, -1]);
  }
  void t;
}

// What a person is doing, as a pose over its gait. `o` carries the row's numbers and its own clock.
function act(P, a, o) {
  const { t, seed, live } = o;
  const w = o.weapon;
  switch (a) {
    case 1: {
      if (o.heat > 0.3) {
        // burning: beating at itself, arms thrashing, twisting
        const f = t * 11 + seed * 20;
        P[LA] = 1.6 + 1.3 * Math.sin(f) * live; P[LA + 1] = 0.6 + 0.6 * Math.sin(f * 0.77 + 1); P[LA + 2] = 1.1 + 0.8 * Math.sin(f * 1.3); P[LA + 3] = 0.5;
        P[RA] = 1.6 + 1.3 * Math.sin(f + 2.4) * live; P[RA + 1] = 0.6 + 0.6 * Math.sin(f * 0.83 + 2); P[RA + 2] = 1.1 + 0.8 * Math.sin(f * 1.2 + 1); P[RA + 3] = 0.5;
        P[TWIST] += 0.45 * Math.sin(f * 0.61) * live; P[BEND] += 0.18 * Math.sin(f * 0.9);
        P[HY] = 0.6 * Math.sin(f * 0.7) * live; P[HP] = -0.3 + 0.2 * Math.sin(f * 1.1); P[HR] = 0.2 * Math.sin(f * 0.5);
        P[LEAN] = P[LEAN] * 0.6 + 0.08;
        if (o.mv < 0.3) { P[OY] += 0.06 * Math.abs(Math.sin(f * 0.5)); }
        return;
      }
      // panic: arms up and waving over the head, glancing back over a shoulder
      const f = t * 12 + seed * 20;
      P[LA] = 2.7 + 0.35 * Math.sin(f) * live; P[LA + 1] = 0.35 + 0.25 * Math.sin(f * 0.83 + 1); P[LA + 2] = 0.5 + 0.45 * Math.sin(f * 1.3); P[LA + 3] = 0.3;
      P[RA] = 2.7 + 0.35 * Math.sin(f + 2.1) * live; P[RA + 1] = 0.35 + 0.25 * Math.sin(f * 0.91 + 2); P[RA + 2] = 0.5 + 0.45 * Math.sin(f * 1.2 + 1); P[RA + 3] = 0.3;
      const back = smooth(0.55, 0.85, Math.sin(t * 1.7 + seed * 11));
      P[HY] = (0.3 * Math.sin(t * 8 + seed * 7) + back * (seed > 0.5 ? 1.4 : -1.4)) * live; P[HP] = -0.2;
      P[LEAN] = P[LEAN] * 0.7 + 0.04;
      if (o.mv < 0.3) { P[OY] += 0.05 * Math.abs(Math.sin(t * 7 + seed * 3)); }        // hopping on the spot
      return;
    }
    case 2: attack(P, o); return;
    case 3: {
      // cowering: crouched, hands over the head, trembling
      const tr = 0.012 * Math.sin(t * 37) * live;
      P[DROP] = 0.42 + tr; P[SWAY] = 0; P[PYAW] = 0; P[PROLL] = 0; P[TWIST] = 0; P[BEND] = 0;
      P[LEAN] = 0.75 + 0.03 * Math.sin(t * 29) * live; P[HP] = 0.45; P[HY] = 0.15 * Math.sin(t * 0.9 + seed * 5); P[HR] = 0;
      stance(P, -0.04, 0.06, 0.15);
      armIK(P, -1, headPt(P, [-0.09, 1.73, -0.02]), [-1, 0.2, -0.6]);
      armIK(P, 1, headPt(P, [0.09, 1.73, -0.02]), [1, 0.2, -0.6]);
      P[SHRUG] = 0.03;
      return;
    }
    case 4: {
      // puzzled: looking about, a hand scratching the head, a shrug (in a cycle of its own)
      const c = ((t / 5.2 + seed * 3) % 1 + 1) % 1;
      const look = 1 - smooth(0.3, 0.4, c), scr = smooth(0.32, 0.42, c) * (1 - smooth(0.7, 0.78, c)), sh = smooth(0.76, 0.84, c) * (1 - smooth(0.95, 1, c));
      P[HY] += look * 0.85 * Math.sin(t * 1.5 + seed * 30) * live - o.look * 0.5;
      P[HP] += -0.1 * look + 0.15 * scr - 0.05 * sh;
      P[HR] += 0.22 * scr + 0.18 * sh * (seed > 0.5 ? 1 : -1);
      const side = (w === 1 || w === 3) ? -1 : 1;
      if (scr > 0) {
        const tg = headPt(P, [0.075 * side, 1.735 + 0.01 * Math.sin(t * 15) * live, 0.02 + 0.015 * Math.sin(t * 14) * live]);
        const keep = P.slice(side < 0 ? LA : RA, (side < 0 ? LA : RA) + 4);
        armIK(P, side, tg, [side, 0.6, -0.4]);
        blendLimb(P, side < 0 ? LA : RA, keep, 1 - scr);
      }
      if (sh > 0) {
        P[SHRUG] += 0.06 * sh; P[LEAN] -= 0.03 * sh;
        for (const s of [-1, 1]) {
          if (s === side && scr > 0.01) continue;
          if ((w === 1 || w === 3) && s > 0) continue;
          const keep = P.slice(s < 0 ? LA : RA, (s < 0 ? LA : RA) + 4);
          armIK(P, s, [0.38 * s, 1.0, -0.22], [s, -0.6, 0.3]);
          blendLimb(P, s < 0 ? LA : RA, keep, 1 - sh);
        }
      }
      return;
    }
    case 6: chore(P, o); return;
    default: return;
  }
}
function blendLimb(P, at, keep, k) { for (let i = 0; i < 4; i++) P[at + i] = mix(P[at + i], keep[i], k); }

// The attacks, along how far through they are (at): the moment they let go must match the game's (src/game/folk.js:
// the bow at 0.68, a throw or a thrust at 0.52)
function attack(P, o) {
  const at = o.at, w = o.weapon;
  P[SWAY] = 0; P[PROLL] = 0; P[BEND] = 0;
  if (w === 2) {
    // the bow: turned side-on, raised, an arrow from the quiver, nocked, drawn to the cheek, held, loosed
    const up = smooth(0, 0.16, at), down = smooth(0.84, 1, at);
    const side = up * (1 - down);
    P[PYAW] = -0.55 * side; P[TWIST] = -0.5 * side; P[LEAN] = 0.04; P[HY] = 1.0 * side; P[HP] = 0.02; P[HR] = -0.05 * side; P[SHRUG] = 0;
    P[DROP] = 0.03 * side;
    stance(P, 0.12 * side, -0.12 * side, 0.14);
    // the bow arm: out toward the mark, the bow upright, a little canted
    const aim = [-0.04, 1.43, -0.7];
    const lt = add(mul(handPt(P, -1), 1 - side), mul(aim, side));
    armIK(P, -1, lt, [-1, -0.3, 0.3]);
    P[WL] = wristFor(P, -1, [0.18, 1, 0.05]);
    const bowGrip = handPt(P, -1);
    // the drawing hand: to the quiver over the shoulder, to the string, back to the cheek, and away when loosed
    const quiver = chestPt(P, [0.05, 1.62, 0.14]), cheek = headPt(P, [0.05, 1.575, -0.05]);
    const nock = add(bowGrip, [0.03, 0.02, 0.1]);
    const k1 = smooth(0.1, 0.24, at), k2 = smooth(0.26, 0.36, at), k3 = smooth(0.38, 0.62, at), k4 = smooth(0.68, 0.73, at), k5 = smooth(0.78, 0.95, at);
    let rt = add(handPt(P, 1), [0, 0, 0]);
    rt = lerp3(rt, quiver, k1); rt = lerp3(rt, nock, k2); rt = lerp3(rt, cheek, k3);
    rt = lerp3(rt, add(cheek, chestDirV(P, [0.12, 0.03, 0.12])), k4);
    rt = lerp3(rt, [0.24, 0.9, -0.05], k5);
    armIK(P, 1, rt, [1, 0.1, 0.5]);
    P[PULL] = k3 * (1 - k4);
    return;
  }
  if ((w === 1 || w === 3) && !o.throw) {
    // a spear (or a fork): drawn back low, thrust forward with a lunge, back
    const k1 = smooth(0, 0.34, at), k2 = smooth(0.38, 0.52, at) * (1 - smooth(0.62, 0.92, at)), back = 1 - smooth(0.85, 1, at);
    const ready = smooth(0, 0.12, at) * back;
    P[PYAW] = 0.3 * ready - 0.2 * k2; P[TWIST] = 0.25 * k1 * (1 - k2) - 0.3 * k2; P[LEAN] = 0.08 * ready + 0.3 * k2;
    P[DROP] = 0.05 * ready + 0.1 * k2; P[HY] = -(P[PYAW] + P[TWIST]) * 0.9; P[HP] = -P[LEAN] * 0.6;
    P[OZ] = -0.28 * k2;                    // (the body lunges forward; the feet stay where they stand)
    legIK(P, -1, [-0.14, 0.08, -(0.28 * ready + 0.32 * k2) - P[OZ]], 0);
    legIK(P, 1, [0.14, 0.08, 0.25 * ready - P[OZ]], 0);
    const dir = nrm([0, mix(0.15, 0.02, k2), -1]);
    let rh = lerp3([0.22, 1.0, -0.14], [0.17, 1.08, 0.16], k1 * ready); rh = lerp3(rh, [0.08, 1.2, -0.62], k2);
    armIK(P, 1, rh, [1, -0.5, 0.4]);
    P[WR] = wristFor(P, 1, nrm(lerp3([0.02, 1, -0.1], dir, smooth(0, 0.6, ready))));
    if (ready > 0.02) {
      const keep = P.slice(LA, LA + 4);
      armIK(P, -1, add(handPt(P, 1), mul(dir, 0.42)), [-1, -0.7, 0.2]);
      blendLimb(P, LA, keep, 1 - smooth(0, 0.5, ready));
    }
    return;
  }
  // overarm: a stone (or a spear) brought back behind the head, then whipped over and through with a step
  const wind = smooth(0, 0.44, at), thr = smooth(0.45, 0.6, at), rec = smooth(0.66, 1, at);
  const on = (1 - rec);
  P[PYAW] = (0.45 * wind * (1 - thr) - 0.35 * thr) * on; P[TWIST] = (0.4 * wind * (1 - thr) - 0.45 * thr) * on;
  P[LEAN] = (-0.14 * wind * (1 - thr) + 0.38 * thr) * on; P[DROP] = 0.05 * (wind + thr) * on;
  P[HY] = -(P[PYAW] + P[TWIST]) * 0.85; P[HP] = -P[LEAN] * 0.5;
  P[OZ] = -0.15 * thr * on;
  // (the left foot steps out toward the mark as the arm comes over)
  legIK(P, -1, [-0.13, 0.08 + 0.1 * Math.sin(PI * smooth(0.3, 0.5, at)) * on, -(0.12 + 0.28 * smooth(0.3, 0.5, at)) * on - P[OZ]], 0);
  legIK(P, 1, [0.13, 0.08, 0.2 * on - P[OZ]], 0);
  const behind = [0.24, 1.66, 0.32], over = [0.06, 1.62, -0.42], through = [-0.12, 0.98, -0.36];
  let rh = lerp3(handPt(P, 1), behind, wind); rh = lerp3(rh, over, smooth(0.45, 0.53, at)); rh = lerp3(rh, through, smooth(0.53, 0.66, at));
  rh = lerp3(rh, [0.24, 0.86, -0.04], rec);
  armIK(P, 1, rh, [1, 0.2 + 0.6 * wind, 0.3]);
  const lh = lerp3(lerp3([-0.24, 0.86, -0.04], [-0.12, 1.45, -0.52], wind), [-0.3, 0.95, 0.1], thr);
  armIK(P, -1, lerp3(lh, [-0.24, 0.86, -0.04], rec), [-1, -0.4, 0.2]);
  if (o.throw) P[WR] = wristFor(P, 1, nrm([0, 0.28, -1]));
}

const chestDirV = (P, d) => chestDir(P, d);

// The chores and idle habits (standing)
function chore(P, o) {
  const { t, seed, live } = o;
  const k = o.chore;
  if (k === CHORE.HOE || k === CHORE.CHOP) {
    // a hoe (or an axe) lifted over the right shoulder and brought down to the ground in front
    const per = k === CHORE.HOE ? 1.7 : 2.0;
    const c = ((t / per + seed * 7) % 1 + 1) % 1;
    const lift = smooth(0, 0.42, c) * (1 - smooth(0.5, 0.66, c));
    const hit = smooth(0.5, 0.66, c) * (1 - smooth(0.8, 1, c));
    P[LEAN] = 0.12 + 0.35 * hit - 0.06 * lift; P[DROP] = 0.03 + 0.08 * hit; P[TWIST] = 0.25 * lift - 0.05 * hit; P[PYAW] = 0.15;
    P[HY] = -0.1 - P[TWIST] * 0.5; P[HP] = 0.35 * hit + 0.1; P[SWAY] = 0; P[PROLL] = 0; P[BEND] = 0;
    stance(P, 0.22, -0.12, 0.15);
    const up = k === CHORE.HOE ? [0.18, 1.62, 0.05] : [0.1, 1.82, 0.08];
    const down = k === CHORE.HOE ? [0.05, 1.0, -0.42] : [0.03, 0.95, -0.5];
    const rest = [0.12, 1.12, -0.28];
    let rh = lerp3(rest, up, lift); rh = lerp3(rh, down, hit);
    // (the shaft's pitch from straight ahead, so it swings over the top rather than through the body)
    const pitch = mix(mix(-0.45, 2.3, lift), -0.85, hit);
    const dir = [-0.08 * lift, Math.sin(pitch), -Math.cos(pitch)];
    armIK(P, 1, rh, [1, -0.3, 0.4]);
    P[WR] = wristFor(P, 1, dir);
    const g = handPt(P, 1);
    armIK(P, -1, add(g, mul(dir, k === CHORE.HOE ? 0.4 : 0.12)), [-1, -0.5, 0.2]);
    o.prop = k === CHORE.HOE ? PROP_HOE : PROP_AXE;
    return;
  }
  if (k === CHORE.GATHER) {
    // bending to pick something up, straightening, putting it by
    const c = ((t / 3.4 + seed * 7) % 1 + 1) % 1;
    const bend = smooth(0.05, 0.32, c) * (1 - smooth(0.5, 0.78, c));
    P[LEAN] = 0.02 + 1.05 * bend; P[DROP] = 0.02 + 0.3 * bend; P[HP] = 0.35 * bend; P[HY] *= 0.3; P[SWAY] = 0; P[PROLL] = 0; P[BEND] = 0; P[TWIST] = 0.1 * bend; P[PYAW] = 0;
    stance(P, 0.1, -0.08, 0.15);
    const reach = [0.08 + 0.03 * Math.sin(t * 6) * bend * live, 0.12, -0.42];
    const hold = [0.12, 1.05, -0.25];
    armIK(P, 1, lerp3(lerp3([0.23, 0.85, -0.03], reach, bend), hold, smooth(0.5, 0.8, c) * (1 - smooth(0.9, 1, c))), [1, 0, 0.5]);
    armIK(P, -1, lerp3([-0.23, 0.85, -0.03], [-0.12, 0.62, -0.35], bend), [-1, 0, 0.3]);
    return;
  }
  if (k === CHORE.FOLD) {
    armIK(P, 1, chestPt(P, [-0.1, 1.2, -0.17]), [1, -1, 0.2]);
    armIK(P, -1, chestPt(P, [0.1, 1.24, -0.19]), [-1, -1, 0.2]);
    return;
  }
  if (k === CHORE.HIPS) {
    armIK(P, 1, pelvisPt(P, [0.17, 1.02, -0.01]), [1, 0, 0.5]);
    armIK(P, -1, pelvisPt(P, [-0.17, 1.02, -0.01]), [-1, 0, 0.5]);
    return;
  }
  if (k === CHORE.BACK) {
    armIK(P, 1, pelvisPt(P, [0.05, 0.98, 0.17]), [1, -0.3, 0.7]);
    armIK(P, -1, pelvisPt(P, [-0.05, 0.99, 0.17]), [-1, -0.3, 0.7]);
    P[LEAN] += 0.03;
    return;
  }
  if (k === CHORE.WAVE) {
    const sw = Math.sin(t * 9) * live;
    armIK(P, 1, chestPt(P, [0.42 + 0.08 * sw, 1.92, -0.12]), [1, -0.6, 0.2]);
    P[HR] = -0.08; P[HP] = -0.08;
    return;
  }
  if (k === CHORE.HOP) {
    // a child hopping about, arms out
    const c = t * 5.5 + seed * 9, j = Math.abs(Math.sin(c));
    P[OY] += 0.16 * j * live;
    P[DROP] = 0.06 * (1 - j); P[LEAN] = 0.08;
    stance(P, 0.02, 0.02, 0.1);
    legIK(P, -1, [-0.1, 0.08 + 0.08 * j, 0.06 * j], -0.3 * j);
    legIK(P, 1, [0.1, 0.08 + 0.08 * j, 0.06 * j], -0.3 * j);
    P[LA] = 0.3; P[LA + 1] = 0.9 + 0.3 * j; P[LA + 2] = 0.4; P[RA] = 0.3; P[RA + 1] = 0.9 + 0.3 * j; P[RA + 2] = 0.4;
    P[HY] = 0.3 * Math.sin(t * 1.3 + seed);
    return;
  }
}

// carried things over the gait (whether walking or standing)
function load(P, o) {
  const k = o.chore;
  if (k === CHORE.JAR) {
    armIK(P, 1, headPt(P, [0.13, 1.83, 0.0]), [1, -0.2, 0.3]);
    P[HP] = Math.min(P[HP], 0.02); P[HR] *= 0.3; P[HY] *= 0.3; P[LEAN] *= 0.5;
    o.prop = PROP_JAR;
  } else if (k === CHORE.BUCKET) {
    P[RA] *= 0.35; P[RA + 1] = 0.2; P[RA + 2] = 0.06; P[BEND] -= 0.06; P[LA + 1] += 0.15;
    o.prop = PROP_BUCKET;
  } else if (k === CHORE.LOGS) {
    armIK(P, 1, chestPt(P, [0.2, 1.53, -0.12]), [1, -0.6, -0.1]);
    P[HR] -= 0.06; P[BEND] += 0.05;
    o.prop = PROP_LOGS;
  }
}

function swim(P, o) {
  const { t, seed } = o, f = t * 4 + seed * 9;
  P[DROP] = 0.05; P[LEAN] = 0.25; P[HP] = -0.25; P[HY] *= 0.5; P[TWIST] = 0.05 * Math.sin(f); P[PYAW] = 0; P[PROLL] = 0; P[SWAY] = 0;
  for (const side of [-1, 1]) {
    const A = side < 0 ? LA : RA, G = side < 0 ? LL : RL, k = Math.sin(f + (side > 0 ? 0 : 0.4));
    P[A] = 1.2 + 0.25 * k; P[A + 1] = 0.75 + 0.35 * k; P[A + 2] = 0.6 - 0.25 * k; P[A + 3] = 0.3;
    P[G] = 0.35 + 0.3 * Math.sin(f * 1.3 + (side > 0 ? PI : 0)); P[G + 1] = 0.1; P[G + 2] = -0.5 - 0.3 * Math.sin(f * 1.3 + (side > 0 ? PI : 0)); P[G + 3] = -0.6;
  }
}

// Knocked over: thrown onto the back, limbs flung; lying sprawled. Getting up: sitting up, onto a knee, up.
function lying(P, o, k) {
  // the sprawl (as the body lies, in its own frame)
  const s = o.seed;
  const Q = new Float32Array(N);
  Q[LA] = 0.4 + 0.5 * hash(s * 3); Q[LA + 1] = 1.1 + 0.4 * hash(s * 5); Q[LA + 2] = 0.3 + 0.6 * hash(s * 7); Q[LA + 3] = 0;
  Q[RA] = 0.3 + 0.6 * hash(s * 11); Q[RA + 1] = 1.0 + 0.5 * hash(s * 13); Q[RA + 2] = 0.2 + 0.7 * hash(s * 17); Q[RA + 3] = 0;
  const knee = hash(s * 19) > 0.5;
  Q[LL] = knee ? 0.55 : 0.05; Q[LL + 1] = 0.12; Q[LL + 2] = knee ? -1.0 : -0.1; Q[LL + 3] = 0.3;
  Q[RL] = 0.08; Q[RL + 1] = 0.2; Q[RL + 2] = -0.15; Q[RL + 3] = 0.25;
  Q[HY] = hash(s * 23) > 0.5 ? 0.7 : -0.7; Q[HP] = -0.1;
  Q[SHRUG] = 0.01 * Math.sin(o.t * 1.4 + s * 9);            // (breathing, out cold)
  // falling: knees buckle, arms fly up
  const fall = smooth(0, 1, k), mid = Math.sin(PI * clamp(k, 0, 1));
  Q[WL] = P[WL]; Q[WR] = P[WR];
  const P0 = P.slice(); P.set(Q); blendPose(P0, P, smooth(0.15, 0.95, k));
  P[LA] += 1.2 * mid; P[RA] += 1.3 * mid; P[LL + 2] -= 0.5 * mid; P[RL + 2] -= 0.6 * mid; P[LL] += 0.3 * mid; P[RL] += 0.2 * mid;
  // the body pivots back about the heels
  const a = fall * PI / 2;
  rootAbout(P, a, 0, [0, 0, 0.12]);
}
function rootAbout(P, pitch, roll, q) {
  P[RP] = pitch; P[RR] = roll;
  const r = rX(rZ(q, roll), pitch);
  P[OX] = q[0] - r[0]; P[OY] = q[1] - r[1]; P[OZ] = q[2] - r[2];
}
// sets the body's turn so the pelvis's middle lands at `at` (body frame)
function rootPelvis(P, pitch, at) {
  P[RP] = pitch; P[RR] = 0;
  const pm = [P[SWAY], 0.92 - P[DROP], 0], r = rX(pm, pitch);
  P[OX] = at[0] - r[0]; P[OY] = at[1] - r[1]; P[OZ] = at[2] - r[2];
}
function getUp(P, o) {
  const g = clamp(o.at, 0, 1), s = o.seed;
  // 0 lying, 1 sitting, 2 on one knee, 3 standing (keyed along the way up)
  const a = smooth(0, 0.38, g), b = smooth(0.34, 0.66, g), c = smooth(0.62, 1, g);
  const Q = new Float32Array(N); lying(Q, o, 1);
  // sitting up: the trunk swings up off the ground, the legs stay on it
  const pitch = PI / 2 * (1 - a);
  const sit = new Float32Array(N);
  sit.set(Q);
  sit[DROP] = 0; sit[LEAN] = 0.25 * a; sit[HY] = Q[HY] * (1 - a); sit[HP] = 0.2 * a;
  // (with the trunk at `pitch`, a thigh swung forward by PI/2 - pitch still lies along the ground)
  sit[LL] = PI / 2 - pitch + mix(Q[LL], 0.15, a); sit[LL + 1] = mix(Q[LL + 1], 0.1, a); sit[LL + 2] = mix(Q[LL + 2], -0.5, a); sit[LL + 3] = mix(Q[LL + 3], 0.2, a);
  sit[RL] = PI / 2 - pitch + mix(Q[RL], 0.4, a); sit[RL + 1] = mix(Q[RL + 1], 0.12, a); sit[RL + 2] = mix(Q[RL + 2], -1.4, a); sit[RL + 3] = mix(Q[RL + 3], 0.3, a);
  sit[LA] = mix(Q[LA], -0.5, a); sit[LA + 1] = mix(Q[LA + 1], 0.25, a); sit[LA + 2] = mix(Q[LA + 2], 0.2, a);
  sit[RA] = mix(Q[RA], -0.5, a); sit[RA + 1] = mix(Q[RA + 1], 0.25, a); sit[RA + 2] = mix(Q[RA + 2], 0.2, a);
  // (the pelvis rests on the ground behind the feet)
  rootPelvis(sit, pitch, [0, mix(0.12, 0.14, a), mix(1.04, 0.8, a)]);
  // on one knee: the right knee down, the left foot planted, a hand on the left knee
  const kn = new Float32Array(N);
  kn[LEAN] = 0.35; kn[HP] = 0.1; kn[DROP] = 0; kn[SHRUG] = 0;
  rootPelvis(kn, 0, [0, 0.5, 0.35]);
  legIK(kn, -1, [-0.12, 0.08 - kn[OY], -0.05 - kn[OZ]], 0);
  legIK(kn, 1, [0.12, 0.13 - kn[OY], 0.62 - kn[OZ]], -1.2);
  kn[LA] = 0.9; kn[LA + 1] = 0.1; kn[LA + 2] = 0.6; kn[RA] = 0.5; kn[RA + 1] = 0.15; kn[RA + 2] = 0.5;
  // standing: the body as its gait has it (P)
  const st = P.slice();
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let v = mix(sit[i], kn[i], b);
    v = mix(v, st[i], c);
    out[i] = v;
  }
  out[WL] = c > 0.5 ? st[WL] : WRIST0; out[WR] = c > 0.5 ? st[WR] : WRIST0;
  // (a hand pushing on the ground while it comes up off it)
  if (b > 0 && b < 1) { const push = Math.sin(PI * b); out[RA] = mix(out[RA], -0.2, push); out[RA + 1] = mix(out[RA + 1], 0.3, push); out[RA + 2] = mix(out[RA + 2], 0.05, push); }
  out[HY] += 0.3 * Math.sin(PI * c) * (s > 0.5 ? 1 : -1);
  P.set(out);
}

// Thrown through the air: limp, the limbs trailing as it turns over (or thrashing, alight)
function airborne(P, o, k) {
  const { t, seed } = o, sp = clamp(Math.abs(o.spin) / 6, 0, 1);
  const Q = P.slice();
  const f = t * 6 + seed * 30;
  Q[LA] = 1.5 + 0.5 * Math.sin(f) * (0.4 + sp); Q[LA + 1] = 1.0 + 0.5 * sp + 0.2 * Math.sin(f * 0.7); Q[LA + 2] = 0.5 + 0.3 * Math.sin(f * 1.1); Q[LA + 3] = 0;
  Q[RA] = 1.3 + 0.5 * Math.sin(f + 1.7) * (0.4 + sp); Q[RA + 1] = 1.1 + 0.5 * sp + 0.2 * Math.sin(f * 0.8 + 1); Q[RA + 2] = 0.6 + 0.3 * Math.sin(f * 0.9 + 2); Q[RA + 3] = 0;
  Q[LL] = 0.35 + 0.25 * Math.sin(f * 0.8); Q[LL + 1] = 0.25 + 0.2 * sp; Q[LL + 2] = -0.7 + 0.3 * Math.sin(f * 0.6); Q[LL + 3] = -0.3;
  Q[RL] = 0.15 + 0.25 * Math.sin(f * 0.8 + 2.5); Q[RL + 1] = 0.3 + 0.2 * sp; Q[RL + 2] = -0.4 + 0.3 * Math.sin(f * 0.7 + 1); Q[RL + 3] = -0.3;
  Q[LEAN] = -0.15; Q[HP] = -0.35; Q[HY] = 0.2 * Math.sin(f * 0.4); Q[DROP] = 0; Q[SWAY] = 0; Q[PYAW] = 0; Q[PROLL] = 0; Q[TWIST] = 0.15 * Math.sin(f * 0.5); Q[BEND] = 0;
  for (let i = 0; i < 5; i++) Q[i] = P[i];
  const P0 = P.slice(); P.set(Q); blendPose(P0, P, k);
}

// ---------------------------------------------------------------------------------------------------------------
// What a person wears, by the place (0 prairie, 1 desert, 2 snow), its kind and its own number, packed for the shader:
// hat (5 bits: 1 straw, 2 felt, 10 head cloth with a cord, 11 fur hat, 12 helmet, 13 hood, 14 bonnet, 15 turban,
// 16 a woman's head scarf), hair (2: short, long, a bun, a braid), a scarf (1), fur hat's flaps down (1), a woman's
// clothes (1), face (3: 1 beard, 2 rosy cheeks, 4 moustache), patterns (6: 1 belt, 2 vest, 4 braces, 8 apron, 16 sash,
// 32 fur trim), robe (3: how low a skirt, robe or coat reaches, an index into the shader's table)
const ROBE = { none: 0, dress: 1, child: 2, childRobe: 3, coatChild: 4, coat: 5, longCoat: 6 };
export function outfit(biome, kind, seed) {
  const h = k => hash(seed * 7.13 + k * 3.7);
  const h1 = h(1), h2 = h(2), h3 = h(3), h4 = h(4), h6 = h(6);
  const guard = kind === 2 || kind === 3, child = kind === 1, fem = h1 < 0.45 && !guard;
  let robe = 0, hat = 0, scarf = 0, hair = 0, pat = 1, face = 0, flaps = 0;
  if (biome === 1) {
    // the desert: long robes with a sash; men in head cloths with a cord or turbans, women in coloured head scarves
    robe = child ? ROBE.childRobe : ROBE.dress; pat = 16;
    if (fem) { hat = h2 < 0.9 && !child ? 16 : 0; hair = h6 < 0.5 ? 1 : 3; }
    else hat = h6 < 0.38 ? 15 : h2 < 0.85 ? 10 : 0;
    if (guard) { hat = kind === 3 ? 13 : 15; pat = 16 + 2; }
    face = !fem && !child && h3 < 0.5 ? 1 + 4 : 0;
  } else if (biome === 3) {
    // the jungle's natives: the men bare above a wrap to the knee, a sash; the women in a wrap from the breast to the
    // shins; long hair or braids; some in a headband (the head cloth with its cord)
    robe = fem ? (child ? ROBE.child : ROBE.dress) : child ? ROBE.none : ROBE.coat; pat = 16;
    hair = fem ? (h6 < 0.5 ? 1 : 3) : h6 < 0.4 ? 1 : 0;
    hat = !child && h2 < (fem ? 0.2 : 0.45) ? 10 : 0;
    if (guard) { hat = 10; pat = 16; hair = 1; }
  } else if (biome === 2) {
    // the snow: fur-trimmed coats to the knee, fur hats (flaps down or up) or hoods, scarves, rosy cheeks
    robe = child ? ROBE.coatChild : h1 < 0.4 ? ROBE.longCoat : ROBE.coat;
    hat = h2 < 0.72 ? 11 : h2 < 0.97 ? 13 : 0; flaps = h6 < 0.6 ? 1 : 0;
    if (kind === 2) hat = 12; if (kind === 3) hat = 13;
    scarf = h3 < 0.7 ? 1 : 0; pat = 1 + 32;
    face = 2 + (!fem && !child && h4 < 0.45 ? 1 : 0);
    hair = fem && h6 < 0.5 ? 3 : 0;
  } else {
    // the prairie: women in long dresses (aprons, bonnets), men in shirts and trousers (vests or braces, straw or
    // felt hats, beards)
    if (fem) {
      robe = child ? ROBE.child : ROBE.dress;
      hat = h2 < 0.5 && !child ? 14 : 0;
      hair = child && h6 < 0.6 ? 3 : h6 < 0.5 ? 2 : 1;
      pat = 1 + (h3 < 0.6 && !child ? 8 : 0);
    } else {
      hat = h2 < 0.85 ? (h2 < 0.55 ? 1 : 2) : 0;
      pat = 1 + (h3 < 0.35 ? 2 : 0) + (h3 >= 0.35 && h3 < 0.6 ? 4 : 0);
      face = h4 < 0.4 && !child ? (h4 < 0.2 ? 1 : 4) : 0;
      scarf = h3 > 0.85 ? 1 : 0;
    }
    if (kind === 2) { hat = 12; pat = 1 + 2; } if (kind === 3) { hat = 13; pat = 1; }
  }
  if (child && hat !== 11 && h2 >= 0.25) hat = 0;
  if (hat >= 10 && hat !== 14 && hat !== 15 && biome !== 3) hair = 0;
  if (hat === 15 && hair === 1) hair = 0;
  return hat | hair << 5 | scarf << 7 | flaps << 8 | (fem ? 1 : 0) << 9 | face << 10 | pat << 13 | robe << 19;
}

// ---------------------------------------------------------------------------------------------------------------
// Each person's memory between frames (by its slot): what it did last, how far the change has blended, its clock
// and how fast it is turning.
class Mind {
  constructor() { this.seed = -1; this.cur = new Float32Array(N); this.prev = new Float32Array(N); this.shown = new Float32Array(N); this.reset(); }
  reset() { this.act = -1; this.chore = 0; this.pAct = 0; this.pChore = 0; this.blend = 1; this.time = 0; this.yaw = null; this.turn = 0; this.spd = 0; this.puff = 0; this.lastTumble = 0; this.spin = 0; this.held = false; this.t0 = -1; this.lastAt = 0; }
}

const tmpA = new Float32Array(N), tmpB = new Float32Array(N);

export class PeoplePoser {
  constructor(max) { this.minds = Array.from({ length: max + 1 }, () => new Mind()); this.biome = 0; }

  // Writes one person's row for the shader (PERSON_FLOATS at `o` of `out`) from its row from the game (24 at `r` of
  // `row`) at time `now` (s).
  pose(row, r, out, o, now) {
    const kind = Math.round(row[r + 4]), seed = row[r + 7], slot = Math.floor(row[r + 23]);
    // (row 23 holds slot + 1 and, in sixteenths, how fast time runs where it stands: 0 stopped, 1 as ever, up to the land's x12: game/powers.js RUSH.sim; 8 until round 3)
    const slow = (row[r + 23] - slot) * 16;
    const scale = row[r + 20] > 0 ? row[r + 20] : 1;
    let a = Math.round(row[r + 10]); const at = clamp(row[r + 11], 0, 1);
    const heat = clamp(row[r + 13], 0, 1), frozen = clamp(row[r + 16], 0, 1);
    const extra = Math.round(row[r + 15]);
    const weapon = Math.round(row[r + 21]);
    const tilt = clamp(row[r + 8], 0, 1), tumble = row[r + 9];
    const up = row[r + 1] - row[r + 22];
    const m = slot > 0 && slot < this.minds.length ? this.minds[slot] : null;
    if (m && m.seed !== seed) { m.reset(); m.seed = seed; }
    let dt = 0;
    if (m) { dt = m.t0 < 0 ? 0 : clamp(now - m.t0, 0, 0.2) * slow; m.t0 = now; }
    // its clock (and every smoothing below): runs with the time where it stands (slow, fast, stopped), and stands
    // still when frozen
    const live = 1 - smooth(0.1, 0.6, frozen);
    if (m) m.time += dt * live; const t = m ? m.time + seed * 50 : now;
    // speed (at a size of 1), smoothed so the gait's style does not snap
    const spdRaw = Math.max(row[r + 6], 0) / scale;
    let spd = spdRaw;
    if (m) { m.spd += (spdRaw - m.spd) * Math.min(1, dt * 8); spd = m.spd; m.puff = clamp(m.puff + (spd > 3 ? dt * 0.25 : -dt * 0.05), 0, 1); }
    // turning: lean into it; turning on the spot, small steps
    const yaw = row[r + 3];
    if (m) {
      const rate = m.yaw === null || dt <= 0 ? 0 : wrap(yaw - m.yaw) / dt;
      m.turn += (clamp(rate, -6, 6) - m.turn) * Math.min(1, dt * 6); m.yaw = yaw;
      if (dt > 0) { const ds = wrap(tumble - m.lastTumble) / dt; m.spin += (ds - m.spin) * Math.min(1, dt * 4); } m.lastTumble = tumble;
    }
    const turn = m ? m.turn : 0;
    const mv = smooth(0.05, 0.6, spd), run = smooth(2.3, 3.6, spd);
    let ph = row[r + 5];
    // (turning on the spot: the feet step round)
    let mvx = mv;
    if (mv < 0.5 && Math.abs(turn) > 0.6) { mvx = Math.max(mv, 0.35 * smooth(0.6, 2, Math.abs(turn))); ph = t * 7; }
    const ctx = { t, seed, live, mv: mvx, run, ph, spd: Math.max(spd, mvx * 0.6), weapon, heat, at, look: row[r + 12], chore: extra, throw: a === 2 && extra === 1, prop: 0, puff: m ? m.puff : 0, spin: m ? m.spin : 0 };
    // ---- the pose this frame (held as it was when frozen)
    const P = tmpA;
    if (m && m.held && frozen > 0.4) { P.set(m.shown); }
    else {
      gait(P, ctx);
      P[HY] += -clamp(ctx.look, -1, 1) * 1.0 + (1 - mvx) * 0.35 * Math.sin(t * 0.31 + seed * 50) * Math.sin(t * 0.17 + seed * 3);
      if (Math.abs(turn) > 0.05) { P[HY] += clamp(turn * 0.22, -0.5, 0.5); P[BEND] += clamp(-turn * spd * 0.03, -0.18, 0.18); }
      carry(P, ctx);
      if (a === 0 || a === 6) load(P, ctx);
      // (an action, blended from the one before)
      if (a === 5) { getUp(P, ctx); }
      else if (m) {
        if (a !== m.act || (a === 6 && extra !== m.chore)) {
          // what it did until now goes on being worked out while the new action blends in over it
          m.pAct = m.act; m.pChore = m.chore; m.blend = m.act < 0 ? 1 : 0; m.act = a; m.chore = extra;
        }
        m.blend = Math.min(1, m.blend + dt * (a === 2 ? 7 : a === 0 || a === 4 || a === 6 ? 2.5 : 4.5));   // (unhurried changes are slower)
        const B = tmpB; B.set(P);
        if (m.blend < 1 && m.pAct !== 5) {
          const c2 = { ...ctx, chore: m.pChore, at: m.pAct === 2 ? 1 : at, throw: false };
          act(B, m.pAct, c2);
          if (m.blend < 0.5 && c2.prop) ctx.prop = c2.prop;
        }
        act(P, a, ctx);
        if (m.blend < 1) blendPose(B, P, smooth(0, 1, m.blend));
      } else act(P, a, ctx);
      // in deep water: treading water, the arms sculling and the legs kicking (whatever else it was at)
      if (extra === 20 && a !== 5) swim(P, ctx);
      // struck: a flinch
      const hurt = clamp(row[r + 18], 0, 1);
      if (hurt > 0) { P[LEAN] -= 0.25 * hurt; P[HP] -= 0.3 * hurt; P[LA] += 0.5 * hurt; P[RA] += 0.5 * hurt; P[SHRUG] += 0.04 * hurt; }
      // thrown through the air, knocked over
      const air = smooth(0.3, 1.2, up);
      if (air > 0 && a !== 5) airborne(P, ctx, air * live);
      if (a !== 5 && tilt > 0.001) lying(P, ctx, tilt);
      if (air > 0 || Math.abs(tumble) > 0.01) {
        const q = [0, 0.9, 0], r2 = rX(rZ(q, tumble), tumble * 0.5 + P[RP]);
        const pre = [P[OX], P[OY], P[OZ]];
        // (the tumble about the middle, on top of whatever turn the body has)
        P[RR] += tumble; P[RP] += tumble * 0.5;
        P[OX] = pre[0] + q[0] - r2[0]; P[OY] = pre[1] + q[1] - r2[1]; P[OZ] = pre[2] + q[2] - r2[2];
      }
      if (m) { m.shown.set(P); m.held = true; }
    }
    // ---- what shows in the hands
    let prop = ctx.prop;
    if (a === 2 && weapon === 0 && at > 0.02 && at < 0.55) prop = PROP_STONE;
    const hideWeapon = a === 2 && extra === 1 && at > 0.52;        // (the spear has been thrown)
    // ---- the row for the shader
    const W = out;
    W[o] = row[r]; W[o + 1] = row[r + 1]; W[o + 2] = row[r + 2]; W[o + 3] = yaw;
    W[o + 4] = scale; W[o + 5] = seed; W[o + 6] = heat; W[o + 7] = clamp(row[r + 14], 0, 1);
    W[o + 8] = frozen; W[o + 9] = clamp(row[r + 17], 0, 1); W[o + 10] = clamp(row[r + 18], 0, 1); W[o + 11] = kind + 4 * (hideWeapon ? 0 : weapon) + 16 * prop;
    W[o + 12] = P[RP]; W[o + 13] = P[RR]; W[o + 14] = P[OX]; W[o + 15] = P[OY];
    W[o + 16] = P[DROP]; W[o + 17] = P[SWAY]; W[o + 18] = P[PYAW]; W[o + 19] = P[PROLL];
    W[o + 20] = P[LEAN]; W[o + 21] = P[TWIST]; W[o + 22] = P[BEND]; W[o + 23] = P[SHRUG];
    W[o + 24] = P[HY]; W[o + 25] = P[HP]; W[o + 26] = P[HR]; W[o + 27] = P[PULL];
    for (let i = 0; i < 4; i++) { W[o + 28 + i] = P[LL + i]; W[o + 32 + i] = P[RL + i]; W[o + 36 + i] = P[LA + i]; W[o + 40 + i] = P[RA + i]; }
    W[o + 44] = P[WL]; W[o + 45] = P[WR]; W[o + 46] = P[OZ]; W[o + 47] = outfit(this.biome, kind, seed);
  }
}
