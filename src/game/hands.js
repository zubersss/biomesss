// The traveller's fingers (pack v2: five digits of two joints on each hand; tools/pack-hands.mjs). A hand shape is
// four numbers for the thumb and three for each finger, all angles from the rest pose, radians:
//   thumb: curl of its base, curl of its second joint, spread (away from the index), oppose (across the palm);
//   finger: curl at the knuckle, curl of the rest of the finger, spread (away from the middle finger).
// Each hand eases toward the mix of shapes it is asked for (frame-rate independent), and a flutter can ride on top.
// With pack v1 (no finger joints) nothing here runs.
const { sin, cos, exp, min, max } = Math;

export const RELAXED = 0, FIST = 1, GRIP = 2, FLAT = 3, CUP = 4, CLAW = 5, POINT = 6, TWO = 7, SPREAD = 8, BLADE = 9, HOOK = 10;
export const SHAPE_NAMES = ['relaxed', 'fist', 'grip', 'flat', 'cup', 'claw', 'point', 'two', 'spread', 'blade', 'hook'];
//                 thumb: c1   c2  spr  opp | index: c1 c2 spr | middle      | ring        | pinky
export const SHAPES = [
  /* relaxed */ [.10, .20, .05, .20, .22, .32, .02, .28, .38, 0, .32, .44, .03, .38, .50, .06],
  /* fist    */ [.30, .50, -.10, .75, 1.12, .88, -.05, 1.14, .88, 0, 1.08, .88, .02, 1.04, .88, .05],
  /* grip    */ [.28, .45, -.15, .95, 1.26, .86, -.10, 1.26, .88, 0, 1.12, .88, .04, 1.10, .88, .08],   // (ring and little finger 0.15 more open: round the hilt, not through it)
  /* flat    */ [-.05, -.05, -.05, .05, -.12, -.08, -.08, -.10, -.08, 0, -.10, -.08, -.05, -.10, -.08, -.10],
  /* cup     */ [.10, .25, .10, .65, .40, .55, .04, .42, .58, 0, .45, .60, .04, .48, .60, .08],
  /* claw    */ [.05, .50, .30, .35, .30, .88, .18, .28, .88, 0, .30, .88, .16, .32, .88, .30],
  // (point and two: the fingers curled in a fan from the straight one, each a little more than its neighbour, so the
  // skin they share in this mesh (fused along their length) is stretched 2.1 and 3.2 times, not 3.6 and 5.9: review 13)
  /* point   */ [.30, .55, -.10, .80, -.08, -.05, 0, .43, .47, 0, .67, .73, .02, .91, .99, .05],
  /* two     */ [.30, .55, -.10, .85, -.06, -.04, .10, -.06, -.04, -.12, .43, .47, .02, .67, .73, .05],
  /* spread  */ [-.10, .05, .45, -.05, .08, .12, .26, .06, .10, .06, .08, .14, .24, .10, .16, .42],
  /* blade   */ [.05, .10, -.25, .30, -.04, -.04, -.14, -.04, -.04, 0, -.04, -.04, -.10, -.04, -.04, -.16],
  /* hook    */ [.20, .45, .15, .40, .75, 1.05, .10, .78, 1.08, 0, .80, 1.10, .10, .80, 1.06, .18]
];

function axisAngle(out, k, a, angle) {
  const s = sin(angle * .5);
  out[k] = a[0] * s; out[k + 1] = a[1] * s; out[k + 2] = a[2] * s; out[k + 3] = cos(angle * .5);
}
// out[k..] = a * b, all quaternions in x y z w order
function product(out, k, a, i, b, j) {
  const ax = a[i], ay = a[i + 1], az = a[i + 2], aw = a[i + 3], bx = b[j], by = b[j + 1], bz = b[j + 2], bw = b[j + 3];
  out[k] = aw * bx + ax * bw + ay * bz - az * by;
  out[k + 1] = aw * by + ay * bw + az * bx - ax * bz;
  out[k + 2] = aw * bz + az * bw + ax * by - ay * bx;
  out[k + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

export class Hands {
  constructor(meta) {
    this.digits = meta.digits || null;
    this.on = !!this.digits && this.digits.length === 10;
    this.now = [new Float32Array(SHAPES[0]), new Float32Array(SHAPES[0])];
    this.vel = [new Float32Array(16), new Float32Array(16)];
    this.want = [new Float32Array(16), new Float32Array(16)];
    this.flutter = new Float32Array(2);
    this.q = new Float32Array(12);
  }
  // A hand's wish this frame: shape a, toward shape b by t. Call once per hand per frame before step().
  set(side, a, b = a, t = 0, scale = 1) {
    const w = this.want[side], A = SHAPES[a], B = SHAPES[b];
    for (let k = 0; k < 16; k++) w[k] = (A[k] + (B[k] - A[k]) * t) * scale;
  }
  // Mix another shape into the wish by t (after set()).
  mix(side, b, t) {
    if (t <= 0) return;
    const w = this.want[side], B = SHAPES[b];
    for (let k = 0; k < 16; k++) w[k] += (B[k] - w[k]) * min(1, t);
  }
  snap() { for (let s = 0; s < 2; s++) { this.now[s].set(this.want[s]); this.vel[s].fill(0); } }
  step(dt, pose, time, rate = 16) {
    if (!this.on) return;
    // (each value on a critically damped spring, so a hand changing shape starts and stops softly, and no faster than
    // 6 rad/s at any joint: a fist thrown open turned the second finger bones 50 degrees in a frame)
    const q = this.q, ex = exp(-dt * rate), most = 6 * dt;
    for (let s = 0; s < 2; s++) {
      const now = this.now[s], want = this.want[s], vel = this.vel[s], f = this.flutter[s];
      for (let k = 0; k < 16; k++) {
        const x = now[k] - want[k], tmp = (vel[k] + rate * x) * dt;
        let next = want[k] + (x + tmp) * ex, v = (vel[k] - rate * tmp) * ex;
        const step = next - now[k];
        if (step > most || step < -most) { next = now[k] + (step > 0 ? most : -most); v = step > 0 ? 6 : -6; }
        now[k] = next; vel[k] = v;
      }
      for (let d = 0; d < 5; d++) {
        // (the second joint carries both outer bones of the finger: more than about a right angle there folds the tip
        // into a spike, so it is capped and the rest of a close is taken at the knuckle)
        const g = this.digits[s * 5 + d], o = d === 0 ? 0 : 4 + 3 * (d - 1);
        // A flutter: each finger its own phase, the curl and spread waver (Mist's loose fingers).
        const wave = f * sin(time * 9.5 + d * 1.9 + s * .7), wave2 = f * sin(time * 7.3 + d * 2.6 + s * 1.3);
        const c1 = now[o] + .22 * wave, c2 = min(.88, now[o + 1] + .30 * wave2), spread = now[o + 2] + .07 * wave2;
        axisAngle(q, 0, g.curl, c1); axisAngle(q, 4, g.spread, spread);
        product(q, 8, q, 4, q, 0);
        if (d === 0) { axisAngle(q, 4, g.oppose, now[3] + .05 * wave); product(q, 0, q, 4, q, 8); q.copyWithin(8, 0, 4); }
        { const k = 1 + 4 * g.j; pose[k] = q[8]; pose[k + 1] = q[9]; pose[k + 2] = q[10]; pose[k + 3] = q[11]; }   // (no subarray: a new view every call is garbage)
        axisAngle(q, 0, g.curl, c2);
        { const k = 1 + 4 * (g.j + 1); pose[k] = q[0]; pose[k + 1] = q[1]; pose[k + 2] = q[2]; pose[k + 3] = q[3]; }
      }
    }
  }
}
