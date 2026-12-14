// H10: the body feels the air. One source of air, the same as the cloth's (world.heroAir: the PROBE lane at the
// player, the powers' gusts, whirls, downbursts and portals in it), and real numbers:
//   the load  F = 0.5 rho CdA(phi) |U| U, U = wind - v (horizontal), CdA = 0.7 cos^2 phi + 0.3 sin^2 phi (phi the
//             wind's bearing off the chest; a standing person, 0.6-0.8 m^2 frontal, 0.3 side-on)
//   the lean  an inverted pendulum about the ankles, its centre of mass HC up, the wind's centre of pressure HP up
//             (both from the hero's own skeleton: setBody): I th'' = m g HC sin th + F HP cos th - tau, the ankle's tau
//             a PD toward the lean that balances the air's slow mean (tan th = F HP / (m g HC), Penwarden 1973: noticeable
//             from about 10 m/s, walking hard at 20, unsafe above 25), no more than the foot can give, m g x lever
//   a stagger when a gust outruns the ankle: Hof's extrapolated centre of mass e + v / w0 (w0 = sqrt(g / HC)) past the
//             foot's edge takes a recovery step there (at most STEP_MOST); past what a step can catch, step after step
//             downwind. No knock-down.
//   the feet  on the ground the load beyond the feet's friction mu m g slides the body downwind (mu: ice 0.07, wet
//             0.35, dry 0.9; footMu stands in for the lift helper's): on ice a 15 m/s wind pushes you, on dry grass
//             it never does before you stagger
//   in the air a = AIR_K_H |U| U, AIR_K_H = 0.5 rho CdA / m (the lift helper's AIR_K is the vertical's: one law)
//   the pace  the player's effort P0 = F0 v0 (F0 the gait's own resistance, GAME FACTORS: walk 100 N, run 150, sprint
//             200) against the gait and the air: P0 = F0 v + 0.5 rho CdA (v + Uh) |v + Uh| v (Uh the headwind),
//             three Newton steps; a tailwind helps to 1.2 v0
// Still air and a still body: no load, no lean, nothing (the pose exactly as without). No allocation a frame.
const { sqrt, sin, cos, atan, abs, min, max, exp } = Math;
export const BODY_AIR = { rho: 1.2, m: 70, g: 9.81, cdaFront: 0.7, cdaSide: 0.3,
  // the foot's edge from the ankle, m: toes, heel, side
  toe: 0.13, heel: 0.10, side: 0.15,
  F0: { walk: 100, run: 150, sprint: 200 }, tailMost: 1.2,
  stepMost: 0.45, stepLeast: 0.05, stepTime: 0.25, leanMost: 25 * Math.PI / 180, mean: 1,
  mu: { ice: 0.07, wet: 0.35, dry: 0.9 }, sub: 1 / 120 };
// (the lift helper's footMu(wet) and the ice grip, stood in for until the merge)
export function footMu(ice, wet) { return ice > 0.04 ? BODY_AIR.mu.ice : BODY_AIR.mu.dry + (BODY_AIR.mu.wet - BODY_AIR.mu.dry) * min(1, max(0, wet)); }

export class BodyAir {
  constructor() {
    this.on = true; this.HC = 1.0; this.HP = 1.05; this.height = 1.8;
    this.th = new Float64Array(2); this.om = new Float64Array(2); this.ref = new Float64Array(2);   // forward, side
    this.F = new Float64Array(2); this.Fmean = new Float64Array(2);    // the load, the body's axes: forward, right
    this.Fw = new Float64Array(2);                                     // the load, the world's x z
    this.lean = new Float64Array(2);                                   // shown: forward, right (radians)
    this.stepV = new Float64Array(2); this.stepT = 0; this.steps = 0; this.lastStep = new Float64Array(2);
    this.slide = new Float64Array(2); this.cda = BODY_AIR.cdaFront; this.k = 0;
    this.fresh = true; this.walking = false;
  }
  // the heights from the hero's own skeleton (bind pose): the hips', the head top's
  setBody(hip, head) { if (hip > 0.3 && head > hip) { this.HC = hip; this.height = head; this.HP = 0.58 * head; } }
  reset() { this.th.fill(0); this.om.fill(0); this.Fmean.fill(0); this.stepT = 0; this.fresh = true; }
  // the load from the air at the hero (world x z) on a body going (vx, vz), facing yaw
  _load(wx, wz, vx, vz, yaw) {
    const ux = wx - vx, uz = wz - vz, U = sqrt(ux * ux + uz * uz), fx = sin(yaw), fz = -cos(yaw), rx = cos(yaw), rz = sin(yaw);
    if (U < 1e-9) { this.F[0] = this.F[1] = this.Fw[0] = this.Fw[1] = 0; this.cda = BODY_AIR.cdaFront; return; }
    const cf = (ux * fx + uz * fz) / U, cs = (ux * rx + uz * rz) / U;
    this.cda = BODY_AIR.cdaFront * cf * cf + BODY_AIR.cdaSide * cs * cs;
    const q = 0.5 * BODY_AIR.rho * this.cda * U;
    this.Fw[0] = q * ux; this.Fw[1] = q * uz;
    this.F[0] = this.Fw[0] * fx + this.Fw[1] * fz; this.F[1] = this.Fw[0] * rx + this.Fw[1] * rz;
  }
  // The pace against the air: top (m/s, the gait's) along (dx, dz) with the wind (wx, wz)
  top(top, dx, dz, wx, wz) {
    if (!this.on || top < 0.05) return top;
    const F0 = top <= 1.95 ? BODY_AIR.F0.walk : top <= 4.85 ? BODY_AIR.F0.run : BODY_AIR.F0.sprint, P0 = F0 * top;
    const Uh = -(wx * dx + wz * dz);            // (the headwind along the way, m/s: + against)
    const k = 0.5 * BODY_AIR.rho * BODY_AIR.cdaFront;
    let v = top;
    for (let i = 0; i < 3; i++) {
      const a = v + Uh, D = k * a * abs(a), g = F0 * v + D * v - P0, dg = F0 + D + 2 * k * abs(a) * v;
      v -= g / (dg > 1e-6 ? dg : 1e-6); if (!(v > 0)) v = 0;
    }
    return min(v, top * BODY_AIR.tailMost);
  }
  // A frame: dt; pl the player (vx vz yaw onGround flying swimming); air the world's (wx, wz); ground: ice, wet.
  // Sets lean (shown), stepV / stepT (a recovery step's way and time, world), slide (an acceleration, world, the
  // feet's friction beaten), k (the airborne horizontal drag's |U| U factor).
  step(dt, pl, air, ice, wet) {
    if (!this.on || !(dt > 0)) { this.lean[0] = this.lean[1] = 0; this.slide[0] = this.slide[1] = 0; return; }
    dt = min(dt, 0.1);
    const wx = air ? air.wx || 0 : 0, wz = air ? air.wz || 0 : 0, yaw = pl.yaw || 0;
    this._load(wx, wz, pl.vx || 0, pl.vz || 0, yaw);
    const m = BODY_AIR.m, g = BODY_AIR.g, HC = this.HC, HP = this.HP, I = m * HC * HC, w0 = sqrt(g / HC);
    // the air's slow mean (the body braces for it), both axes
    const e = 1 - exp(-dt / BODY_AIR.mean);
    if (this.fresh) { this.Fmean[0] = this.F[0]; this.Fmean[1] = this.F[1]; this.fresh = false; }
    else { this.Fmean[0] += (this.F[0] - this.Fmean[0]) * e; this.Fmean[1] += (this.F[1] - this.Fmean[1]) * e; }
    this.slide[0] = this.slide[1] = 0;
    const grounded = pl.onGround && !pl.flying && !pl.swimming;
    if (!grounded) {
      // (off the feet: no lean held, no step; in the air the drag, horizontal: a = k |U| U)
      for (let a = 0; a < 2; a++) { this.th[a] *= exp(-dt * 6); this.om[a] = 0; this.lean[a] = this.th[a]; }
      this.stepT = 0; this.k = 0.5 * BODY_AIR.rho * this.cda / m;
      return;
    }
    this.k = 0;
    // (walking or running under the stick, not carried by a step: the speed is the player's own)
    this.walking = (pl.speed || 0) > 0.4 && this.stepT <= 0;
    // the feet's friction: the load beyond mu m g slides the body downwind
    const Fl = sqrt(this.Fw[0] * this.Fw[0] + this.Fw[1] * this.Fw[1]), hold = footMu(ice || 0, wet || 0) * m * g;
    if (Fl > hold) { const a = (Fl - hold) / (m * Fl); this.slide[0] = this.Fw[0] * a; this.slide[1] = this.Fw[1] * a; }
    // the pendulum about the ankles, per axis, in substeps
    const n = max(1, Math.ceil(dt / BODY_AIR.sub - 1e-9)), h = dt / n;
    const Kp = 3 * m * g * HC, Kd = 1.6 * sqrt(Kp * I);
    let stepA = -1, stepS = 0, past = 0;
    for (let a = 0; a < 2; a++) {
      this.ref[a] = -atan(this.Fmean[a] * HP / (m * g * HC));
      for (let s = 0; s < n; s++) {
        const th = this.th[a], om = this.om[a];
        const lever = a === 1 ? BODY_AIR.side : th >= this.ref[a] ? BODY_AIR.toe : BODY_AIR.heel;
        const tmax = m * g * lever;
        let tau = Kp * (th - this.ref[a]) + Kd * om + m * g * HC * sin(this.ref[a]) + this.Fmean[a] * HP * cos(this.ref[a]);
        tau = tau > tmax ? tmax : tau < -tmax ? -tmax : tau;
        const acc = (m * g * HC * sin(th) + this.F[a] * HP * cos(th) - tau) / I;
        this.om[a] = om + acc * h; this.th[a] = th + this.om[a] * h;
      }
      // past the foot's edge (Hof's extrapolated centre of mass, from the lean the air's mean holds)
      const eX = HC * (sin(this.th[a]) - sin(this.ref[a])), vX = HC * this.om[a] * cos(this.th[a]), x = eX + vX / w0;
      const edge = a === 1 ? BODY_AIR.side : x >= 0 ? BODY_AIR.toe : BODY_AIR.heel;
      if (abs(x) - edge > past) { past = abs(x) - edge; stepA = a; stepS = x; }
    }
    // a recovery step (one at a time): to the extrapolated centre of mass, the body carried there over STEP_TIME
    this.stepT = max(0, this.stepT - dt);
    // (walking, the gait places the feet itself: no recovery step on top of it)
    if (stepA >= 0 && this.stepT <= 0 && !((pl.speed || 0) > 0.4 && this.stepT <= 0 && this.walking)) {
      const L = max(BODY_AIR.stepLeast, min(BODY_AIR.stepMost, abs(stepS))) * (stepS > 0 ? 1 : -1);
      const fx = sin(yaw), fz = -cos(yaw), rx = cos(yaw), rz = sin(yaw), ex = stepA === 0 ? fx : rx, ez = stepA === 0 ? fz : rz;
      this.stepV[0] = ex * L / BODY_AIR.stepTime; this.stepV[1] = ez * L / BODY_AIR.stepTime; this.stepT = BODY_AIR.stepTime;
      this.lastStep[0] = stepA; this.lastStep[1] = L; this.steps++;
      // (the base is under the centre of mass again by the step: the lean less by it, the swing by most of it)
      const k = max(-0.95, min(0.95, sin(this.th[stepA]) - L / HC)); this.th[stepA] = Math.asin(k); this.om[stepA] *= 0.3;
    }
    for (let a = 0; a < 2; a++) {
      if (!Number.isFinite(this.th[a]) || !Number.isFinite(this.om[a])) { this.th[a] = this.ref[a] = 0; this.om[a] = 0; }
      const L = this.th[a]; this.lean[a] = L > BODY_AIR.leanMost ? BODY_AIR.leanMost : L < -BODY_AIR.leanMost ? -BODY_AIR.leanMost : L;
    }
  }
}
