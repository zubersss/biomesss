// Wind that remembers (physics round "wind"): a CPU twin of the WIND stage's air (src/gpu/wgsl/sim.js), step for
// step on the lab's 64 x 64 grid of 12 m cells, in the build before ('old') and now ('new'). What it checks:
//   carry      a smooth hump of wind carried across the grid by a steady breeze keeps its height (MacCormack) where
//              the plain bilinear look-up flattened it, and the limiter makes no new highs or lows
//   wake       a 25 m/s stream power held 3 s in calm air and let go: how far past the stream's rim the air still
//              runs at over 30 % of its speed (the old grid lost it within a few cells)
//   hill       a steady 12 m/s wind past the lab's hill at (384, 150): reversed air behind it (an eddy)
//   bounded    2 minutes of calm, and of a storm with gusts: the grid's kinetic energy stays bounded, no NaN
//   windy      12 and 20 m/s with gusts and a stir, every frame and every other: the fastest cell, and the energy of
//              the departure from the target (the review found confinement at 0.25 drove cells to the 70 m/s cap)
//   forest     the air under crowns runs as it did before (the drag now goes through the target)
//   updraft    a hot patch (heat in wind.w) draws the air in by the mass it lifts: inflow ~ (up / H_BL) R / 2
//   plume      a fire's rising heat in a 12 m/s wind drifts off down wind (round W5): how far it stays over 30 %
// The twin rounds every stored value to 16 bits as the GPU's rgba16float texture does. It is a model of the shader,
// not the shader: tools/tests/wind-wake.js measures the game itself.
//   node tools/tests/wind-memory.test.mjs          (prints the numbers; exits 1 on a failure)
import { WIND_KEEP as KEEP0, PLUME_TAU } from '../../src/gpu/wgsl/sim.js';
// (KEEP='{"eps":0.1}' tries other numbers; ONLY=wake,hill runs some of the scenarios)
const WIND_KEEP = Object.assign({}, KEEP0, process.env.KEEP ? JSON.parse(process.env.KEEP) : {});
import { generate, meta } from '../../src/world/places/lab.js';
import { gustVec, gridGain } from '../../src/game/gusts.js';

const N = 64, NH = 256, CELL = 3, SIZE = NH * CELL, CW = SIZE / N, DT = 1 / 30, C2 = 2500;
// (round 16 bits at random, in proportion, as the shader's dither16 does for the wind: review item 6)
let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const f16d = x => { const a = Math.abs(x); if (a < 0.000062) return 0; const u = 2 ** (Math.floor(Math.log2(a)) - 10); return Math.sign(x) * Math.floor(a / u + rnd() * 0.999) * u; };
const f16 = (() => { const f = new Float32Array(1), u = new Uint32Array(f.buffer);
  return x => { if (!Number.isFinite(x)) return x; f[0] = x; const e = (u[0] >> 23) & 255; if (e < 103) return 0;
    const sh = e < 113 ? 13 + (113 - e) : 13; const half = 1 << (sh - 1); u[0] = (u[0] + half - 1 + ((u[0] >> sh) & 1)) & ~((1 << sh) - 1); return f[0]; }; })();
// the lab's solid surface (ground + sand + snow), 3 m cells
const lab = generate({ n: NH, cell: CELL }, 1, () => {});
const HS = new Float32Array(NH * NH);
for (let k = 0; k < NH * NH; k++) HS[k] = lab.ground[k] + lab.layers[k * 4] + lab.layers[k * 4 + 1];
const heightAt = (x, z) => { const i = Math.min(NH - 1, Math.max(0, Math.floor(x / CELL))), j = Math.min(NH - 1, Math.max(0, Math.floor(z / CELL))); return HS[j * NH + i]; };
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const areaOf = (d, r) => 1 - smoothstep(0.5, 1, d / Math.max(r, 0.01));
const hash21 = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) & 0xffff) / 65535; };
const vnoise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash21(i, j), b = hash21(i + 1, j), c = hash21(i, j + 1), d = hash21(i + 1, j + 1); return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy; };

export function makeGrid() { return { w: new Float32Array(N * N * 4), t: 0 }; }
const at = (w, i, j, c) => w[(Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))) * 4 + c];
// the GPU's bilinear look-up with clamp-to-edge, at a map position
function sample(w, x, z, out) {
  const gx = x / CW - 0.5, gz = z / CW - 0.5, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  for (let c = 0; c < 4; c++) out[c] = (at(w, i, j, c) * (1 - fx) + at(w, i + 1, j, c) * fx) * (1 - fz) + (at(w, i, j + 1, c) * (1 - fx) + at(w, i + 1, j + 1, c) * fx) * fz;
  return out;
}

// One step of the wind. env: { wind:[x,z], gust, streams:[{x,z,r,s,dx,dz}], heat:(x,z)=>m/s, terrain:bool, drift:[x,z] }
// env.period: the stage's PERIOD (1 every frame, 2 every other); env.canopy(x, z): crowns 0..1
export function step(g, env, mode = 'new') {
  const P = env.period || 1, w = g.w, o = new Float32Array(w.length), dt = (env.hz ? 1 / env.hz : DT) * P, K = WIND_KEEP, adv = [0, 0, 0, 0];
  const c2 = Math.min(C2, (mode === 'new' ? 0.08 : 0.25) * CW * CW / (dt * dt));
  if (!g.want) g.want = new Float32Array(N * N * 2);
  const base = env.wind, bl = Math.max(Math.hypot(base[0], base[1]), 0.01), bd = [base[0] / bl, base[1] / bl];
  const tauLS = Math.min(K.tauMax, Math.max(K.tauMin, K.hBL / bl));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4, x = (i + 0.5) * CW, z = (j + 0.5) * CW;
    const C = c => at(w, i, j, c), L = c => at(w, i - 1, j, c), R = c => at(w, i + 1, j, c), D = c => at(w, i, j - 1, c), U = c => at(w, i, j + 1, c);
    sample(w, x - C(0) * dt, z - C(1) * dt, adv);
    let vx = adv[0], vz = adv[1], wMc = adv[3];
    if (mode === 'new') {
      // MacCormack in one pass (see the shader), then the limiter over the four cells the look-up fell between
      const fx = Math.min(Math.abs(C(0)) * dt / CW, 1), fz = Math.min(Math.abs(C(1)) * dt / CW, 1), ax = fx * (1 - fx), az = fz * (1 - fz);
      vx -= 0.5 * (ax * (L(0) + R(0) - 2 * C(0)) + az * (D(0) + U(0) - 2 * C(0)));
      vz -= 0.5 * (ax * (L(1) + R(1) - 2 * C(1)) + az * (D(1) + U(1) - 2 * C(1)));
      const si = C(0) > 0 ? -1 : 1, sj = C(1) > 0 ? -1 : 1;
      for (let c = 0; c < 2; c++) {
        const a = C(c), b = at(w, i + si, j, c), d = at(w, i, j + sj, c), e = at(w, i + si, j + sj, c);
        const lo = Math.min(a, b, d, e), hi = Math.max(a, b, d, e);
        if (c === 0) vx = Math.min(hi, Math.max(lo, vx)); else vz = Math.min(hi, Math.max(lo, vz));
      }
      { const a = C(3), b = at(w, i + si, j, 3), d = at(w, i, j + sj, 3), e = at(w, i + si, j + sj, 3);
        wMc = Math.min(Math.max(a, b, d, e), Math.max(Math.min(a, b, d, e), adv[3] - 0.5 * (ax * (L(3) + R(3) - 2 * C(3)) + az * (D(3) + U(3) - 2 * C(3))))); }
    }
    if (env.only === 'advect') { o[k] = f16(vx); o[k + 1] = f16(vz); o[k + 2] = 0; o[k + 3] = 0; continue; }
    let div = (R(0) - L(0) + U(1) - D(1)) / (2 * CW);
    // (as the shader: the air drawn in is what rises out of the layer from this cell's own heat, its source, not the
    // carried heat of a plume's trail: the review of W6-W8 found the twin still on the carried)
    const src = env.heat ? Math.min(Math.max(env.heat(x, z), 0), K.upCap) : 0;
    if (mode === 'new') { div += src / K.hBL; g.sink = (j === 0 && i === 0 ? 0 : g.sink || 0) + src * CW * CW; }
    vx -= dt * (R(2) - L(2)) / (2 * CW); vz -= dt * (U(2) - D(2)) / (2 * CW);
    let pr = (adv[2] * 0.6 + 0.1 * (L(2) + R(2) + D(2) + U(2))) * 0.985 ** P - dt * c2 * div;
    if (mode === 'old') { const a = 1 - 0.96 ** P; vx += (0.25 * (L(0) + R(0) + D(0) + U(0)) - vx) * a; vz += (0.25 * (L(1) + R(1) + D(1) + U(1)) - vz) * a; }
    // the target: the weather's wind, gusts, the land
    const gqx = (x - env.drift[0] * 0.8) / 170, gqz = (z - env.drift[1] * 0.8) / 170;
    // (new: the gusts as a velocity, divergence free, laid on the place's own wind (env.windBase), asked for by the
    // target; the grid's carrying moves them with the pattern: the review of W6-W8 dropped the increment it was given)
    const gust = mode === 'new' ? 1 : 1 + env.gust * (vnoise(gqx, gqz) * 1.4 + vnoise(gqx * 2.7 + 9, gqz * 2.7 + 9) * 0.6 - 1);
    const wb = env.windBase || base, gN = gustVec(x, z, wb[0], wb[1], bl, env.gust, env.drift[0], env.drift[1], [0, 0]);
    const gg = gridGain(bl); gN[0] *= gg; gN[1] *= gg;      // (what the stage asks of its target: GUST.grid)
    let wantX = bd[0] * bl * gust, wantZ = bd[1] * bl * gust;
    if (env.terrain !== false) {
      const h0 = heightAt(x, z), dvx = vx + bd[0] * 0.5, dvz = vz + bd[1] * 0.5, dl = Math.max(Math.hypot(dvx, dvz), 1e-3), dx = mode === 'new' ? bd[0] : dvx / dl, dz = mode === 'new' ? bd[1] : dvz / dl;
      // (new: the land looked at along the weather's wind, not the local air's: review item 3)
      const ux = dx, uz = dz;
      const hUp1 = heightAt(x - ux * CW * 1.5, z - uz * CW * 1.5), hUp2 = heightAt(x - ux * CW * 4, z - uz * CW * 4), hUp3 = heightAt(x - ux * CW * 9, z - uz * CW * 9);
      const hDn = heightAt(x + dx * CW * 1.5, z + dz * CW * 1.5), rise = (hDn - heightAt(x - dx * CW * 1.5, z - dz * CW * 1.5)) / (3 * CW);
      const shade = Math.max((hUp1 - h0) / (1.5 * CW), (hUp2 - h0) / (4 * CW), (hUp3 - h0) / (9 * CW)) - 0.1, lee = Math.min(1, Math.max(0, shade * 3.5));
      const px = -dz, pz = dx, side = (heightAt(x + px * CW * 1.5, z + pz * CW * 1.5) - heightAt(x - px * CW * 1.5, z - pz * CW * 1.5)) / (3 * CW);
      const grx = dx * rise + px * side, grz = dz * rise + pz * side, gl = Math.hypot(grx, grz);
      let wdx = bd[0], wdz = bd[1];
      if (gl > 0.25) { const gnx = grx / gl, gnz = grz / gl, s = Math.max(bd[0] * gnx + bd[1] * gnz, 0) * smoothstep(0.25, 0.8, gl), tx = bd[0] - gnx * s, tz = bd[1] - gnz * s, tl = Math.max(Math.hypot(tx, tz), 1e-3); wdx = tx / tl; wdz = tz / tl; }
      const riseW = wdx * grx + wdz * grz, speedup = Math.min(1.6, Math.max(0.45, 1 + 2 * riseW - 3.5 * Math.max(riseW - 0.4, 0)));
      const sc = mode === 'new' ? bl * gust * (speedup * (1 - lee) - K.back * lee) : bl * gust * speedup * (1 - 0.88 * lee); wantX = wdx * sc; wantZ = wdz * sc;
    }
    const cano = env.canopy ? env.canopy(x, z) : 0;
    // (new: the crowns slow the air through the target, at the share the old drag settled to against the old 2.5 s
    // hold, 0.4 / (0.4 + 0.9 c): review item 4)
    if (mode === 'new' && cano > 0) { const f = 1 / (1 + 2.25 * cano); wantX *= f; wantZ *= f; }
    const gSh = Math.min(1.6, Math.max(0, Math.hypot(wantX, wantZ) / Math.max(bl, 0.5)));
    g.want[(j * N + i) * 2] = wantX + (mode === 'new' ? gN[0] * gSh : 0); g.want[(j * N + i) * 2 + 1] = wantZ + (mode === 'new' ? gN[1] * gSh : 0);
    if (mode === 'old') { const kk = 1 - Math.exp(-dt / 2.5); vx += (wantX - vx) * kk; vz += (wantZ - vz) * kk; }
    else {
      const kl = 1 - Math.exp(-dt / tauLS), kf = 1 - Math.exp(-dt * K.friction);
      const mx = 0.5 * vx + 0.125 * (L(0) + R(0) + D(0) + U(0)), mz = 0.5 * vz + 0.125 * (L(1) + R(1) + D(1) + U(1));
      // where the land shapes the air it holds each cell to that shape at the old rate (2.5 s), in proportion
      const wx0 = bd[0] * bl * gust, wz0 = bd[1] * bl * gust;
      const land = Math.min(1, Math.hypot(wantX - wx0, wantZ - wz0) / Math.max(Math.hypot(wx0, wz0), 0.5));
      const kh = (1 - Math.exp(-dt * land / K.landHold)) + kf;
      wantX += gN[0] * gSh; wantZ += gN[1] * gSh;
      vx += (wantX - mx) * kl + (wantX - vx) * kh; vz += (wantZ - mz) * kl + (wantZ - vz) * kh;
      // vorticity confinement from the 3 x 3 block (turn at the four corners of the cell)
      const q = (di, dj, c) => at(w, i + di, j + dj, c);
      // corner (di, dj) in {0,1}: the 2 x 2 block with lower-left cell (i - 1 + di, j - 1 + dj)
      const corner = (di, dj) => { const i0 = di - 1, j0 = dj - 1;
        const dvzdx = ((q(i0 + 1, j0, 1) + q(i0 + 1, j0 + 1, 1)) - (q(i0, j0, 1) + q(i0, j0 + 1, 1))) / (2 * CW);
        const dvxdz = ((q(i0, j0 + 1, 0) + q(i0 + 1, j0 + 1, 0)) - (q(i0, j0, 0) + q(i0 + 1, j0, 0))) / (2 * CW);
        return dvzdx - dvxdz; };
      const sw = corner(0, 0), se = corner(1, 0), nw = corner(0, 1), ne = corner(1, 1);
      const om = 0.25 * (sw + se + nw + ne);
      const gx = ((Math.abs(ne) + Math.abs(se)) - (Math.abs(nw) + Math.abs(sw))) / (2 * CW), gz = ((Math.abs(ne) + Math.abs(nw)) - (Math.abs(se) + Math.abs(sw))) / (2 * CW);
      const gn = Math.hypot(gx, gz);
      // (sized by the weather's own wind, bl, not the shaped target; and never more in a step than a share of the
      // cell's departure from its local mean: review item 1)
      if (gn > 1e-6) {
        let cx = K.eps * bl * om * dt * gz / gn, cz = -K.eps * bl * om * dt * gx / gn;
        const cl = Math.hypot(cx, cz), most = Math.hypot(vx - mx, vz - mz) * (1 - Math.exp(-dt / K.confTau));
        if (cl > most) { cx *= most / cl; cz *= most / cl; }
        vx += cx; vz += cz;
      }
    }
    // the power's stream
    for (const s of env.streams || []) {
      const f = areaOf(Math.hypot(x - s.x, z - s.z), s.r); if (f <= 0) continue;
      const hold = Math.min(f, 1), tx = vx + (s.dx * s.s - vx) * hold, tz = vz + (s.dz * s.s - vz) * hold, kk = 1 - Math.exp(-dt * 3.5);
      vx += (tx - vx) * kk; vz += (tz - vz) * kk;
    }
    if (mode === 'old' && cano > 0) { const f = Math.exp(-dt * 0.9 * cano); vx *= f; vz *= f; }
    // heat: the old pull toward hot ground is gone in 'new' (the updraft's own inflow replaces it)
    const Tup = env.heat ? env.heat(x, z) : 0;
    if (mode === 'old' && env.heat) {
      const e = CW, gT = [(env.heat(x + e, z) - env.heat(x - e, z)) / 0.02, (env.heat(x, z + e) - env.heat(x, z - e)) / 0.02];   // (temperature from the updraft it gave)
      vx += Math.min(600, Math.max(-600, gT[0])) * 0.02 * dt; vz += Math.min(600, Math.max(-600, gT[1])) * 0.02 * dt;
    }
    let up = adv[3] + (Tup - adv[3]) * 0.2;
    // (as the shader: the long memory only for air that moves, over a fire put out in still air the heat goes in 0.15 s)
    if (mode === 'new') { const tauW = 0.15 + (PLUME_TAU - 0.15) * smoothstep(1, 4, Math.hypot(C(0), C(1))), carried = wMc * Math.exp(-dt / tauW); up = Math.max(carried, carried + (Tup - carried) * (1 - 0.8 ** P)); }
    const sp = Math.hypot(vx, vz); if (sp > 70) { vx *= 70 / sp; vz *= 70 / sp; }
    o[k] = mode === 'new' ? f16d(vx) : f16(vx); o[k + 1] = mode === 'new' ? f16d(vz) : f16(vz); o[k + 2] = f16(Math.min(4000, Math.max(-4000, pr))); o[k + 3] = f16(up);
  }
  g.w = o; g.t += dt;
}
export const energy = g => { let e = 0; for (let k = 0; k < N * N; k++) e += 0.5 * (g.w[k * 4] ** 2 + g.w[k * 4 + 1] ** 2); return e * CW * CW; };
const finite = g => g.w.every(Number.isFinite);
const fill = (g, vx, vz) => { for (let k = 0; k < N * N; k++) { g.w[k * 4] = vx; g.w[k * 4 + 1] = vz; } };

// ---- the scenarios
function carry(mode) {
  const g = makeGrid(), env = { wind: [10, 0], gust: 0, terrain: false, drift: [0, 0], only: 'advect' };
  fill(g, 10, 0);
  // a hump of sideways wind (vz) 4 m/s high, 3 cells across, carried along x by the 10 m/s breeze
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) g.w[(j * N + i) * 4 + 1] = 4 * Math.exp(-(((i - 12) ** 2 + (j - 32) ** 2) / (2 * 1.5 * 1.5)));
  let lo = 0, hi = 4;
  for (let s = 0; s < 30 * 30; s++) step(g, env, mode);          // 30 s: 300 m, 25 cells
  let mx = -1e9, mn = 1e9; for (let k = 0; k < N * N; k++) { mx = Math.max(mx, g.w[k * 4 + 1]); mn = Math.min(mn, g.w[k * 4 + 1]); }
  return { peak: +mx.toFixed(3), trough: +mn.toFixed(3), newHigh: mx > hi + 0.01, newLow: mn < lo - 0.05 };
}
function wake(mode) {
  const g = makeGrid(), env = { wind: [0.01, 0], gust: 0, terrain: false, drift: [0, 0], streams: [{ x: 200, z: 384, r: 30, s: 25, dx: 1, dz: 0 }] };
  fill(g, 0.01, 0);
  for (let s = 0; s < 150; s++) step(g, env, mode);
  const rim = 230; let held = 0, after = 0;
  const reach = () => { let far = 0; for (let i = 0; i < N; i++) { const x = (i + 0.5) * CW; if (x <= rim) continue; let u = 0; for (let j = 30; j <= 33; j++) u = Math.max(u, g.w[(j * N + i) * 4]); if (u > 0.3 * 25) far = Math.max(far, x - rim); } return far; };
  held = reach();
  env.streams = [];
  for (let s = 0; s < 600; s++) { step(g, env, mode); after = Math.max(after, reach()); }
  return { heldReach: held, afterReach: after, finite: finite(g) };
}
function hill(mode, noise = 0) {
  const g = makeGrid(), env = { wind: [12, 0], gust: 0, terrain: true, drift: [0, 0] };
  fill(g, 12, 0);
  for (let k = 0; k < N * N; k++) { g.w[k * 4] += noise * Math.sin(k * 12.9898); g.w[k * 4 + 1] += noise * Math.sin(k * 78.233); }
  let rev = 0, minU = 99, frames = 0;
  for (let s = 0; s < 30 * 90; s++) {
    step(g, env, mode); env.drift[0] += 12 * DT;
    if (s >= 30 * 45 && s % 15 === 0) {
      frames++;
      let r = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) * CW, z = (j + 0.5) * CW; if (x < 450 || x > 720 || z < 40 || z > 280) continue; const u = g.w[(j * N + i) * 4]; if (u < 0) r++; minU = Math.min(minU, u); }
      rev += r;
    }
  }
  return { reversedCellsMean: +(rev / frames).toFixed(2), minU: +minU.toFixed(2), finite: finite(g) };
}
// the hill's eddy is chaotic (the review: 6.5 / 11.8 / 9.0 reversed cells for start noise 0, 1e-3, 1e-2): its mean
function hills(mode) {
  const r = [0, 1e-3, 1e-2].map(n => hill(mode, n));
  return { reversedCellsMean: +(r.reduce((a, b) => a + b.reversedCellsMean, 0) / r.length).toFixed(2), each: r.map(x => x.reversedCellsMean), minU: Math.min(...r.map(x => x.minU)), finite: r.every(x => x.finite) };
}
// a steady wind U with the land, gust 0.3 and a stir, for 80 s at the stage's PERIOD P (review item 2): the fastest
// cell (it may be no faster than the most the target can ask, 1.6 x 1.8 x U) and the energy of the departure from
// the target (sum |v - want|2 / 2 x cell area), which must not grow
function windy(mode, U, P) {
  const g = makeGrid(), env = { wind: [U, 0], gust: 0.3, terrain: true, drift: [0, 0], period: P };
  fill(g, U, 0);
  for (let k = 0; k < N * N; k++) { g.w[k * 4] += 2 * Math.sin(k * 12.9898); g.w[k * 4 + 1] += 2 * Math.sin(k * 78.233); }
  let top = 0; const pe = [];
  for (let s = 0; s < 30 * 80 / P; s++) {
    step(g, env, mode); env.drift[0] += U * DT * P;
    if (s % Math.round(150 / P) === 0 && s > 0) {
      let e = 0; for (let k = 0; k < N * N; k++) { e += 0.5 * ((g.w[k * 4] - g.want[k * 2]) ** 2 + (g.w[k * 4 + 1] - g.want[k * 2 + 1]) ** 2); top = Math.max(top, Math.hypot(g.w[k * 4], g.w[k * 4 + 1])); }
      pe.push(+(e * CW * CW / 1e6).toFixed(3));
    }
  }
  return { top: +top.toFixed(1), limit: +(1.6 * 1.8 * U).toFixed(1), pertEnergy: pe, finite: finite(g), grows: pe[pe.length - 1] > 1.5 * Math.max(...pe.slice(0, 4)) };
}
// a canopy (crowns 0.8 over a 200 m square) in a 10 m/s wind: the speed inside, old and new (review item 4: the old
// drag was tuned against the old 2.5 s hold, and under the new one the air in a forest nearly stopped)
function forest(mode) {
  const g = makeGrid(), env = { wind: [10, 0], gust: 0, terrain: false, drift: [0, 0], canopy: (x, z) => Math.abs(x - 384) < 100 && Math.abs(z - 384) < 100 ? 0.8 : 0 };
  fill(g, 10, 0);
  for (let s = 0; s < 30 * 40; s++) step(g, env, mode);
  let sum = 0, n = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) * CW, z = (j + 0.5) * CW; if (Math.abs(x - 420) < 50 && Math.abs(z - 384) < 50) { sum += Math.hypot(g.w[(j * N + i) * 4], g.w[(j * N + i) * 4 + 1]); n++; } }
  return { speedInside: +(sum / n).toFixed(2) };
}
function bounded(mode, storm) {
  const g = makeGrid(), env = storm ? { wind: [26, 12], gust: 0.8, terrain: true, drift: [0, 0] } : { wind: [0.01, 0], gust: 0, terrain: true, drift: [0, 0] };
  fill(g, env.wind[0], env.wind[1]);
  if (!storm) for (let k = 0; k < N * N; k++) { g.w[k * 4] += Math.sin(k * 12.9898) * 2; g.w[k * 4 + 1] += Math.sin(k * 78.233) * 2; }   // stirred calm
  const es = [];
  for (let s = 0; s < 30 * 120; s++) { step(g, env, mode); env.drift[0] += env.wind[0] * DT; env.drift[1] += env.wind[1] * DT; if (s % 300 === 299) es.push(energy(g)); }
  return { energy: es.map(e => +(e / 1e6).toFixed(3)), finite: finite(g), grows: es[es.length - 1] > 1.5 * Math.max(...es.slice(0, 4)) };
}
// a fire's heat (a 24 m patch rising at 10 m/s) in a steady 12 m/s wind: how far down wind of the patch's edge the
// rising air is still over 30 % of the source's
function plume(mode) {
  const g = makeGrid(), env = { wind: [12, 0], gust: 0, terrain: false, drift: [0, 0], heat: (x, z) => Math.hypot(x - 200, z - 384) < 24 ? 10 : 0 };
  fill(g, 12, 0);
  for (let s = 0; s < 30 * 30; s++) step(g, env, mode);
  let far = 0; for (let i = 0; i < N; i++) { const x = (i + 0.5) * CW; if (x <= 224) continue; if (g.w[(32 * N + i) * 4 + 3] > 3) far = Math.max(far, x - 224); }
  // the air the pressure draws in (m3/s), against what the fire's own cells lift out of the layer
  let own = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) own += Math.min(env.heat((i + 0.5) * CW, (j + 0.5) * CW), WIND_KEEP.upCap) * CW * CW;
  // and a fire put out in still air: how long until the heat over it is under a tenth
  let out = null;
  if (mode === 'new') { const h = makeGrid(), e2 = { ...env, wind: [0.01, 0] }; fill(h, 0.01, 0); for (let s = 0; s < 60; s++) step(h, e2, mode);
    const w0 = h.w[(32 * N + 16) * 4 + 3]; e2.heat = () => 0; let t = 0; while (t < 5 && h.w[(32 * N + 16) * 4 + 3] > 0.1 * w0) { step(h, e2, mode); t += DT; } out = +t.toFixed(3); }
  return { reach: far, sink: mode === 'new' ? Math.round(g.sink) : null, own: Math.round(own), fireOut: out, finite: finite(g) };
}
function updraft(mode) {
  const g = makeGrid(), R = 60, up = 12, env = { wind: [0.01, 0], gust: 0, terrain: false, drift: [0, 0], heat: (x, z) => Math.hypot(x - 384, z - 384) < R ? up : 0 };
  fill(g, 0.01, 0);
  for (let s = 0; s < 30 * 20; s++) step(g, env, mode);
  // the mean inward speed on the ring at the patch's rim
  let sum = 0, n = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) * CW - 384, z = (j + 0.5) * CW - 384, d = Math.hypot(x, z); if (Math.abs(d - R) > 6) continue; sum += -(g.w[(j * N + i) * 4] * x + g.w[(j * N + i) * 4 + 1] * z) / d; n++; }
  return { inflow: +(sum / n).toFixed(2), theory: +(up / WIND_KEEP.hBL * R / 2).toFixed(2), finite: finite(g) };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) main();
function main() {
const res = {}, fails = [];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, MODES = process.env.MODES ? process.env.MODES.split(',') : ['old', 'new'];
const RUNS = { carry, wake, hill: hills, calm: m => bounded(m, false), storm: m => bounded(m, true), updraft, plume, forest,
  w12: m => windy(m, 12, 1), w20: m => windy(m, 20, 1), w12p2: m => windy(m, 12, 2), w20p2: m => windy(m, 20, 2) };
for (const mode of MODES) { res[mode] = {}; for (const [k, f] of Object.entries(RUNS)) if (!ONLY || ONLY.includes(k)) res[mode][k] = f(mode); }
if (ONLY || !res.old || !res.new) { console.log(JSON.stringify(res)); process.exit(0); }

console.log(JSON.stringify(res, null, 1));
const N_ = res.new, O_ = res.old;
const want = (name, ok) => { if (!ok) fails.push(name); };
want('carry: MacCormack keeps the hump higher than the bilinear look-up', N_.carry.peak > O_.carry.peak + 0.5);
want('carry: no new highs or lows', !N_.carry.newHigh && !N_.carry.newLow);
want('wake: the air runs on 100 m past the rim after the stream stops', N_.wake.afterReach >= 100);
want('hill: reversed air behind the hill', N_.hill.reversedCellsMean >= 1);
want('calm: bounded, finite', !N_.calm.grows && N_.calm.finite);
want('storm: bounded, finite', !N_.storm.grows && N_.storm.finite);
for (const k of ['w12', 'w20', 'w12p2', 'w20p2']) want(`${k}: no cell faster than 1.6 x 1.8 x the wind, the departure from the target not growing, finite`, N_[k].top <= N_[k].limit && !N_[k].grows && N_[k].finite);
want('forest: the air under the crowns runs as it did (within 25 %)', Math.abs(N_.forest.speedInside - O_.forest.speedInside) < 0.25 * O_.forest.speedInside);
want('plume: the heat drifts 60 to 250 m down wind of its fire (it stayed within a cell)', N_.plume.reach >= 60 && N_.plume.reach <= 250 && O_.plume.reach < 30);
want('plume: the air drawn in is what the fire\'s own cells lift (its trail adds none), and over a fire put out in still air the heat is gone in under half a second', N_.plume.sink === N_.plume.own && N_.plume.fireOut !== null && N_.plume.fireOut < 0.5);
want('updraft: inflow within a factor 2 of (up/H) R/2', N_.updraft.inflow > 0.5 * N_.updraft.theory && N_.updraft.inflow < 2 * N_.updraft.theory);
if (fails.length) { console.log('FAILED:\n ' + fails.join('\n ')); process.exit(1); }
console.log('wind-memory: all pass');
}
