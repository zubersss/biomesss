// H9: the hero's cloth and hair in the real air. Ten pendulums hung from the skeleton, each a mass on a fixed length
// from its anchor, pulled along its own skinned rest direction by gravity, and dragged by the air past it:
//   F = 0.5 rho Cd A |v_rel| v_rel,  v_rel = air - node velocity (the world's wind at the hero, the plume's w, and the
//   held fireball's own plume near the casting arm and the hair).
// The air is the world's: the player PROBE lane (wgsl/sim.js PROBE: horizontal wind with the powers' gusts, whirls,
// downbursts and portals in it; outBuf[13].w the plume's w; outBuf[18] the power's air at the casting palm), Gravity's pull as a body force on every mass. Still air
// and a still body leave every node exactly where the mesh has it (the hang is along the skinned rest direction), so
// the cloth then looks as it always did; a 5 m/s wind deflects a lock of hair by atan(D / W).
//   hair: two locks down the back (1 cm x 0.55 m of hair each: A 0.0055 m^2, 9 g, Cd 1.1)
//   hem: six panels round the waist (a light robe, 0.2 kg/m^2: 0.5 x 0.4 m panels, A 0.2 m^2, 40 g, Cd 1.2, the area
//     the air sees the panel's own face to it, at least a fifth)
//   sleeves: elbow to cuff (0.5 x 0.5 m of the robe's cloth, 50 g; 0.1 m^2 of it seen side-on, Cd 1.2)
// Substeps no longer than 1/120 s; drag integrated implicitly (v_rel / (1 + k |v_rel| h): it cannot overshoot);
// lengths held by projection (stable at any dt); the hem kept out of the legs and the hair and sleeves out of the
// torso, by no more than the mesh itself is in them; every value checked finite. No allocation a frame.
// The shader (wgsl/traveller.js) moves each loose vertex by its nodes' offsets, by how far down its pendulum it is,
// and a flutter whose size goes with the dynamic pressure 0.5 rho |v_rel|^2 and whose rate with a Strouhal law
// f = 0.2 |v_rel| / L, at most 7 Hz (what 30 fps can show without shimmer).
const { sqrt, sin, cos, min, max, abs, PI } = Math;

export const AIR = { rho: 1.2, g: 9.81, cp: 1005, T: 293, sub: 1 / 120, flutterHz: 7, strouhal: 0.2,
  // the held fireball, a point heat source: w(z) = (g Q / (rho cp T))^(1/3) z^(-1/3) above it, within `reach` m
  // GAME FACTOR Q0: a ball of flame 0.22 m across (0.15 m^2 at about 130 kW/m^2) gives 20 kW, the area as the ball grows
  fireQ0: 20000, fireReach: 0.5,
  // the casting palm's own air (a Wind or Storm cast) reaches the sleeve and lock within this, m
  palmReach: 0.5,
  // the flutter's size per pascal of dynamic pressure, m (GAME FACTOR: 15 Pa, a 5 m/s wind, ripples a panel 1.5 cm)
  flutterPerPa: 0.001, flutterMost: 0.03 };
// kind 0 hair, 1 hem, 2 sleeve; bone; anchor and tip in the bind pose (model space, m: +z back); A m^2; m kg; Cd;
// the most the node may be off its rest place, m
const H = (x) => ({ kind: 0, bone: 11, a: [x, 1.47, 0.11], t: [x, 1.02, 0.13], A: 0.0055, m: 0.009, Cd: 1.1, most: 0.45 });
const P = (k) => { const az = k * PI / 3, sx = sin(az), cz = cos(az);
  return { kind: 1, bone: 0, a: [0.17 * sx, 1.0, 0.13 * cz], t: [0.30 * sx, 0.08, 0.24 * cz], n: [sx, 0, cz], A: 0.2, m: 0.04, Cd: 1.2, most: 0.12 }; };   // (most: what a skinned skirt shows without tearing, not a limit of the air)
const S = (side) => ({ kind: 2, bone: side ? 22 : 14, side, a: [side ? 0.35 : -0.35, 1.27, -0.06], t: [side ? 0.37 : -0.37, 1.0, -0.08], A: 0.1, m: 0.05, Cd: 1.2, most: 0.10 });
export const NODES = [H(-0.06), H(0.06), P(0), P(1), P(2), P(3), P(4), P(5), S(0), S(1)];
export const AIR_VEC4 = NODES.length + 1;
const SKIRT_IN = 0.85;
// (the nodes' numbers in typed arrays: plain arrays and doubles handed to calls make garbage every frame)
const NA = new Float64Array(NODES.flatMap(d => d.a)), NT = new Float64Array(NODES.flatMap(d => d.t)), NN = new Float64Array(NODES.flatMap(d => d.n || [0, 0, 0]));
// (which arm's side a node is on: the sleeves', and the locks' by their x)
const SIDE_OF = new Int8Array(NODES.map(d => d.kind === 2 ? d.side : d.kind === 0 ? (d.a[0] > 0 ? 1 : 0) : -1));
const KIND = new Int8Array(NODES.map(d => d.kind)), BONE = new Int8Array(NODES.map(d => d.bone)), SIDE = new Int8Array(NODES.map(d => d.side ?? -1)), MOST = new Float64Array(NODES.map(d => d.most));     // a vec4 a node (offset in model space, flutter size) and one more (phase, on)

export class AirCloth {
  constructor() {
    const n = NODES.length;
    this.x = new Float64Array(3 * n); this.v = new Float64Array(3 * n); this.px = new Float64Array(3 * n);
    this.A0 = new Float64Array(3 * n); this.A1 = new Float64Array(3 * n); this.T0 = new Float64Array(3 * n); this.T1 = new Float64Array(3 * n);
    this.off = new Float64Array(3 * n); this.amp = new Float64Array(n); this.k = new Float64Array(n); this.inv = new Float64Array(n);
    this.cap = new Float64Array(3 * 10);   // capsule ends: thighs and shins (4), torso (1), as a b pairs
    this.capR = new Float64Array(5);
    this.air = new Float64Array(3); this.vr = new Float64Array(3); this.tmp = new Float64Array(3);
    this.fire = new Float64Array(5);       // x y z, the plume's scale (m/s at 1 m), on
    this.fr = new Float64Array(5);         // the frame's place and the cos and sin of its yaw
    for (let i = 0; i < n; i++) { const d = NODES[i]; this.k[i] = 0.5 * AIR.rho * d.Cd * d.A / d.m; }
    this.phase = 0; this.fresh = true; this.on = true;
  }
  reset() { this.fresh = true; this.phase = 0; this.v.fill(0); this.amp.fill(0); this.off.fill(0); }
  // a bind-space point through bone b's palette matrix (u, from off) to the world (pl's place and yaw)
  _toWorld(u, pal, b, P, out, o) {
    const m = pal + 16 * b, p0 = P[o], p1 = P[o + 1], p2 = P[o + 2], fr = this.fr, px = fr[0], py = fr[1], pz = fr[2], c = fr[3], s = fr[4];
    const x = u[m] * p0 + u[m + 4] * p1 + u[m + 8] * p2 + u[m + 12];
    const y = u[m + 1] * p0 + u[m + 5] * p1 + u[m + 9] * p2 + u[m + 13];
    const z = u[m + 2] * p0 + u[m + 6] * p1 + u[m + 10] * p2 + u[m + 14];
    out[o] = px + c * x - s * z; out[o + 1] = py + y; out[o + 2] = pz + s * x + c * z;
  }
  // dt s; u the traveller UBO (u[0..3] the place and yaw, the palette at pal); j the joints (model space);
  // air: { wx, wz, w, pullX, pullY, pullZ, gravity } (the world's at the hero); fire: a held fireball { x, y, z, r } or
  // null; castSide the casting arm (0 left, 1 right, -1 none); writes AIR_VEC4 vec4 at u[at..]
  step(dt, u, pal, j, air, fire, castSide, at) {
    const n = NODES.length;
    if (!this.on || !(dt > 0)) { for (let i = 0; i < 4 * AIR_VEC4; i++) u[at + i] = 0; return; }
    dt = min(dt, 0.1);
    const px = u[0], py = u[1], pz = u[2], yaw = u[3], c = cos(yaw), s = sin(yaw), fr = this.fr; fr[0] = px; fr[1] = py; fr[2] = pz; fr[3] = c; fr[4] = s;
    const A0 = this.A0, A1 = this.A1, T0 = this.T0, T1 = this.T1, x = this.x, v = this.v, X0 = this.px;
    A0.set(A1); T0.set(T1);
    for (let i = 0; i < n; i++) {
      const o = 3 * i;
      this._toWorld(u, pal, BONE[i], NA, A1, o); this._toWorld(u, pal, BONE[i], NT, T1, o);
    }
    // (a jump to another place, or the first frame: everything where the mesh has it, at rest)
    let jump = this.fresh;
    for (let i = 0; i < n && !jump; i++) { const o = 3 * i, dx = T1[o] - T0[o], dy = T1[o + 1] - T0[o + 1], dz = T1[o + 2] - T0[o + 2]; if (dx * dx + dy * dy + dz * dz > 9) jump = true; }
    if (jump) { A0.set(A1); T0.set(T1); x.set(T1); v.fill(0); this.fresh = false; }
    // the body's capsules, world: thighs, shins, the torso (hips to neck)
    const cap = this.cap, cr = this.capR;
    this._capsule(0, j, 1, 2); cr[0] = 0.085;
    this._capsule(1, j, 2, 3); cr[1] = 0.07;
    this._capsule(2, j, 5, 6); cr[2] = 0.085;
    this._capsule(3, j, 6, 7); cr[3] = 0.07;
    this._capsule(4, j, 0, 16); cr[4] = 0.15;
    // the held fireball's plume: w(z) = (g Q / (rho cp T))^(1/3) z^(-1/3)
    const F = this.fire;
    if (fire && fire.r > 0) { F[0] = fire.x; F[1] = fire.y; F[2] = fire.z; const Q = AIR.fireQ0 * min(9, fire.r * fire.r);
      F[3] = Math.cbrt(AIR.g * Q / (AIR.rho * AIR.cp * AIR.T)); F[4] = 1; } else F[4] = 0;
    const g = AIR.g * (air.gravity > 0 ? air.gravity : 0);
    const steps = max(1, Math.ceil(dt / AIR.sub - 1e-9)), h = dt / steps;
    let vmax = 0;
    for (let st = 1; st <= steps; st++) {
      const f = st / steps;
      for (let i = 0; i < n; i++) {
        const kind = KIND[i], o = 3 * i;
        // the anchor and the rest place this substep (eased across the frame); the hang's direction and length
        const ax = A0[o] + (A1[o] - A0[o]) * f, ay = A0[o + 1] + (A1[o + 1] - A0[o + 1]) * f, az = A0[o + 2] + (A1[o + 2] - A0[o + 2]) * f;
        const tx = T0[o] + (T1[o] - T0[o]) * f, ty = T0[o + 1] + (T1[o + 1] - T0[o + 1]) * f, tz = T0[o + 2] + (T1[o + 2] - T0[o + 2]) * f;
        let lx = tx - ax, ly = ty - ay, lz = tz - az; const L = sqrt(lx * lx + ly * ly + lz * lz) || 1; lx /= L; ly /= L; lz /= L;
        X0[o] = x[o]; X0[o + 1] = x[o + 1]; X0[o + 2] = x[o + 2];
        // gravity along the rest hang, and the pulls (Gravity's) on the mass
        v[o] += (g * lx + air.pullX) * h; v[o + 1] += (g * ly + air.pullY) * h; v[o + 2] += (g * lz + air.pullZ) * h;
        // the air at the node: the world's, and over a held fireball its plume (the hair and the casting arm's sleeve)
        let wx = air.wx, wy = air.w, wz = air.wz;
        if (F[4] > 0 && (kind === 0 || (kind === 2 && SIDE[i] === castSide))) {
          const hx = x[o] - F[0], hz = x[o + 2] - F[2], up = x[o + 1] - F[1], r2 = hx * hx + hz * hz, R = AIR.fireReach;
          if (up > 0 && r2 < R * R) { const fall = 1 - r2 / (R * R); wy += F[3] * Math.cbrt(1 / max(up, 0.05)) * fall * fall; }
        }
        // (the power's own air at the casting palm, outBuf[18], for the casting sleeve and the lock of hair on its side,
        // as near as they are to the palm, within AIR.palmReach)
        if (air.palm > 0 && castSide >= 0 && (kind === 2 || kind === 0) && SIDE_OF[i] === castSide) {
          const hx = x[o] - air.palmX, hy = x[o + 1] - air.palmY, hz = x[o + 2] - air.palmZ, r = sqrt(hx * hx + hy * hy + hz * hz), R = AIR.palmReach;
          if (r < R) { const k = 1 - r / R; wx += (air.palmWx - wx) * k; wz += (air.palmWz - wz) * k; wy += air.palmW * k; }
        }
        // drag, implicit: the speed relative to the air shrinks as 1 / (1 + k |v_rel| h)
        let rx = wx - v[o], ry = wy - v[o + 1], rz = wz - v[o + 2]; const sp = sqrt(rx * rx + ry * ry + rz * rz);
        let k = this.k[i];
        if (kind === 1 && sp > 1e-9) {
          // (a panel meets the air with its own face: its outward normal, turned with the body)
          const nx = c * NN[o] - s * NN[o + 2], nz = s * NN[o] + c * NN[o + 2];
          k *= max(0.2, abs(nx * rx + nz * rz) / sp);
        }
        const q = 1 / (1 + k * sp * h);
        rx *= q; ry *= q; rz *= q;
        v[o] = wx - rx; v[o + 1] = wy - ry; v[o + 2] = wz - rz;
        x[o] += v[o] * h; x[o + 1] += v[o + 1] * h; x[o + 2] += v[o + 2] * h;
        // the length from the anchor
        let ex = x[o] - ax, ey = x[o + 1] - ay, ez = x[o + 2] - az; const el = sqrt(ex * ex + ey * ey + ez * ez);
        if (el > 1e-9) { x[o] = ax + ex * L / el; x[o + 1] = ay + ey * L / el; x[o + 2] = az + ez * L / el; } else { x[o] = tx; x[o + 1] = ty; x[o + 2] = tz; }
        // out of the body, by no more than the rest place itself is in it
        const R = this.tmp; R[0] = tx; R[1] = ty; R[2] = tz;
        if (kind === 1) { for (let cI = 0; cI < 4; cI++) this._push(cI, x, o); this._skirt(x, v, o); }
        else this._push(4, x, o);
        v[o] = (x[o] - X0[o]) / h; v[o + 1] = (x[o + 1] - X0[o + 1]) / h; v[o + 2] = (x[o + 2] - X0[o + 2]) / h;
        if (st === steps) { if (sp > vmax) vmax = sp; this.amp[i] = min(AIR.flutterMost, 0.5 * AIR.rho * sp * sp * AIR.flutterPerPa); }
      }
    }
    // the offsets from the rest places, in the body's own axes (as the shader adds them), at most `most`
    for (let i = 0; i < n; i++) {
      const o = 3 * i, q = at + 4 * i;
      let wx = x[o] - T1[o], wy = x[o + 1] - T1[o + 1], wz = x[o + 2] - T1[o + 2];
      if (!(Number.isFinite(wx) && Number.isFinite(wy) && Number.isFinite(wz))) { x[o] = T1[o]; x[o + 1] = T1[o + 1]; x[o + 2] = T1[o + 2]; v[o] = v[o + 1] = v[o + 2] = 0; wx = wy = wz = 0; this.amp[i] = 0; }
      const l = sqrt(wx * wx + wy * wy + wz * wz); if (l > MOST[i]) { const k = MOST[i] / l; wx *= k; wy *= k; wz *= k; }
      const mx = c * wx + s * wz, mz = -s * wx + c * wz;
      this.off[o] = mx; this.off[o + 1] = wy; this.off[o + 2] = mz;
      u[q] = mx; u[q + 1] = wy; u[q + 2] = mz; u[q + 3] = this.amp[i];
    }
    // the flutter's phase, at the Strouhal rate of the fastest air (a panel 0.5 m), at most AIR.flutterHz
    this.phase += 2 * PI * min(AIR.flutterHz, AIR.strouhal * vmax / 0.5) * dt; if (this.phase > 1e4) this.phase -= 2 * PI * 1000;
    const e = at + 4 * NODES.length; u[e] = this.phase; u[e + 1] = 1; u[e + 2] = 0; u[e + 3] = 0;
  }
  // The skirt is one sheet round the legs, not a fringe: a hem node comes in toward the line between the knees, along
  // its own side's way out, to no less than SKIRT_IN of where it hangs at rest (the windward side is held there, bunched against the legs, and loses its
  // speed inward; the lee side blows out). The line is the hips' to the knees' middle, as the legs stand now.
  _skirt(x, v, o) {
    const C = this.cap, T = this.tmp;
    // (the knees' middle (each thigh capsule's lower end) and the hips (the torso capsule's lower end))
    const kx = (C[3] + C[15]) * .5, kz = (C[5] + C[17]) * .5, hx = C[24], hz = C[26];
    const cx = (kx + hx) * .5, cz = (kz + hz) * .5;
    // (along its own side's way out: a panel cannot come in past its side of the legs, nor slide round them)
    let rx = T[0] - cx, rz = T[2] - cz; const rl = sqrt(rx * rx + rz * rz); if (rl < 1e-6) return; rx /= rl; rz /= rl;
    const out = (x[o] - cx) * rx + (x[o + 2] - cz) * rz, least = rl * SKIRT_IN;
    if (out < least) { const k = least - out; x[o] += rx * k; x[o + 2] += rz * k; }
  }
  _capsule(k, j, a, b) {
    const C = this.cap, o = 6 * k, fr = this.fr, px = fr[0], py = fr[1], pz = fr[2], c = fr[3], s = fr[4];
    C[o] = px + c * j[3 * a] - s * j[3 * a + 2]; C[o + 1] = py + j[3 * a + 1]; C[o + 2] = pz + s * j[3 * a] + c * j[3 * a + 2];
    C[o + 3] = px + c * j[3 * b] - s * j[3 * b + 2]; C[o + 4] = py + j[3 * b + 1]; C[o + 5] = pz + s * j[3 * b] + c * j[3 * b + 2];
  }
  // x[o..] pushed out of capsule k, to no less than the rest place (tx, ty, tz) is out of it
  _push(k, x, o) {
    const C = this.cap, c = 6 * k, R = this.capR[k], T = this.tmp, tx = T[0], ty = T[1], tz = T[2];
    const ax = C[c], ay = C[c + 1], az = C[c + 2], bx = C[c + 3] - ax, by = C[c + 4] - ay, bz = C[c + 5] - az, bb = bx * bx + by * by + bz * bz || 1;
    let t = ((x[o] - ax) * bx + (x[o + 1] - ay) * by + (x[o + 2] - az) * bz) / bb; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x[o] - ax - bx * t, dy = x[o + 1] - ay - by * t, dz = x[o + 2] - az - bz * t, dl = sqrt(dx * dx + dy * dy + dz * dz);
    let r = (tx - ax) * bx + (ty - ay) * by + (tz - az) * bz; r /= bb; r = r < 0 ? 0 : r > 1 ? 1 : r;
    const ex = tx - ax - bx * r, ey = ty - ay - by * r, ez = tz - az - bz * r, rest = sqrt(ex * ex + ey * ey + ez * ez);
    const need = min(R, rest);
    if (dl < need && dl > 1e-9) { const k2 = need / dl; x[o] = ax + bx * t + dx * k2; x[o + 1] = ay + by * t + dy * k2; x[o + 2] = az + bz * t + dz * k2; }
  }
}
