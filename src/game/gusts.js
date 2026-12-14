// Gusts with a real spectrum (physics round W3; ?gusts=0 keeps the old two layers of value noise): one model for the
// wind stage, the CPU and every drawing that sways (round W6). The along-wind gusts are frozen in the air and
// carried with it (Taylor: a pattern drifting at the mean wind, U.drift.zw), and their variance is spread over
// wavelength as the Kaimal spectrum spreads it:
//   k S(k) / sigma2 = 4 kap / (1 + 6 kap)^(5/3),  kap = k L / (2 pi)  (the IEC 61400-1 form; it integrates to 1)
// with L = 5.67 z the length scale near the ground (IEC: 8.1 x 0.7 z), z = 30 m the middle of the grid's layer: 170 m
// (the old noise's own scale). Turbulence intensity I = sigma_u / U is iPerGust (0.45) x the weather's gustiness, at
// most iMax (0.165): over open land I is 0.14 to 0.2 and the 3 s gust over 10 minutes 1.4 to 1.6 times the mean
// (Wieringa 1973). The grid holds that I (GUST.grid: what it is asked for over what it loses), and with it a gust
// factor of 1.39 at gustiness 0.35 (tools/tests/gust-grid.test.mjs); the gusts under 24 m it cannot hold are the
// plants' own overlay. The spectrum is cut where the grid cannot hold it (a wavelength of two cells, 24 m; 8 % of
// the variance lies beyond) and at 1 km (kap 0.17; main.js turnWeather's slow turns carry the minutes beyond). `n` modes, equal steps of log kap, each a plane wave whose crests lean up to 40
// degrees off square to the wind (so gusts come as patches, not endless bars), with amplitude sqrt(2 x the
// spectrum's variance over the mode's step) of sigma and a fixed phase (a cosine's variance is a2 / 2). Worked out
// here once: the wind stage (gpu/wgsl/sim.js WIND), gustAt below and the twin (tools/tests/gusts.test.mjs) all
// read the same table.
//
// Review of W3 (round W6's merge): the gusts are now a field of velocity, not a scale on the wind. Along-wind gusts as
// a scale are all divergence, which the wind stage's pressure took out again (the grid kept about a quarter of them).
// So each mode is the curl of a stream function: its velocity lies along its crests, square to its wavevector, and
// is divergence free; its crests lean 50 to 85 degrees off square to the wind, so its velocity runs mostly along the
// wind and the gusts are longer along the wind than across it, as in the surface layer (Kaimal's u is the longest of
// the three). Two modes a band of wavelength, each half the band's along-wind variance. And the modes are laid on the
// place's own wind (map.meta.wind; in the shader U.cfd's turn takes the wind now back to it), not on the wind now:
// laid on the wind now about the ever-growing drift, a veer of the weather swung the whole pattern round a point
// kilometres off, faster the longer the game ran. The spectrum stops at 1 km: the weather's own turns (main.js
// turnWeather, its quickest some 110 s) carry what is slower.
export const GUSTS = typeof location === 'undefined' || new URLSearchParams(location.search).get('gusts') !== '0';
// L: the length scale (m); lambdaMax: the longest wavelength (m); cell: the grid's (the shortest is two of them);
// bands, perBand: the modes; iPerGust, iMax: intensity sigma_u / U = min(iPerGust x gustiness, iMax) (calibrated on
// the grid itself: tools/tests/gusts.test.mjs)
// grid: what the wind stage asks of its target over the field it is to hold, grid[0] + grid[1] x the wind's speed
// (m/s). Its carrying (MacCormack's limiter over the four upwind cells) and its large-scale hold take a share off
// every gust as it passes: with the weather's gustiness 0.35 the grid held a turbulence intensity of 0.124 in a 10 m/s
// wind against the 0.158 it was asked for, and asked for 1.27 times that, 0.155 at 10 m/s and 0.148 at 25, the same
// at 30 and 60 Hz (tools/tests/gust-grid.test.mjs, the review of W6-W8). The line through those two measures (1.295
// at 10 m/s, 1.356 at 25) asks for what it holds.
export const GUST = { L: 170, lambdaMax: 1000, iPerGust: 0.45, iMax: 0.165, cell: 12, bands: 6, perBand: 2, grid: [1.254, 0.00407] };
export const gridGain = U => GUST.grid[0] + GUST.grid[1] * Math.min(Math.max(U, 0), 40);
// Each mode: [k along, k across (1/m, in the place's wind frame), a / |k|, phase]. Its velocity (per unit intensity x
// speed) is (a / |k|) cos(k . xi + phase) (|k across|, -sign(k across) k along): along the crests, |that| = a.
export function gustModes(G = GUST) {
  const kapLo = G.L / G.lambdaMax, kapHi = G.L / (2 * G.cell), lo = Math.log(kapLo), hi = Math.log(kapHi), out = [];
  let r = 0x9e3779b9;
  const rnd = () => { r ^= r << 13; r >>>= 0; r ^= r >>> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; };
  const F = x => -Math.pow(1 + 6 * Math.exp(x), -2 / 3);          // (the integral of the spectrum: a band's variance exactly)
  for (let i = 0; i < G.bands; i++) {
    const a0 = lo + (hi - lo) * i / G.bands, b0 = lo + (hi - lo) * (i + 1) / G.bands, v = F(b0) - F(a0);
    for (let j = 0; j < G.perBand; j++) {
      const kap = Math.exp(a0 + (b0 - a0) * (j + 0.5) / G.perBand), k = 2 * Math.PI * kap / G.L;
      const lean = (50 + 35 * rnd()) * Math.PI / 180 * (rnd() < 0.5 ? -1 : 1), phase = rnd() * 2 * Math.PI;
      // (its along-wind variance a2 sin2(lean) / 2 is the band's over perBand)
      const amp = Math.sqrt(2 * v / G.perBand) / Math.abs(Math.sin(lean));
      out.push([k * Math.cos(lean), k * Math.sin(lean), amp / k, phase]);
    }
  }
  return out;
}
export const GUST_MODES = gustModes();
export const gustI = gustiness => Math.min(GUST.iPerGust * Math.max(gustiness, 0), GUST.iMax);

// The gust's velocity at a spot (x, z: its place in the world, m; in a world, the window's corner map.world.x0, z0
// added to a place in the window), m/s, as the wind stage adds it: the place's own wind (bx, bz, any length) sets the
// frame, U the wind's speed now, gustiness the weather's (world.gust), (dx, dz) how far the air has drifted
// (world.drift[2], [3]). out: written into. With ?gusts=0, nothing.
export function gustVec(x, z, bx, bz, U, gustiness, dx, dz, out = [0, 0]) {
  out[0] = 0; out[1] = 0;
  if (!GUSTS) return out;
  const bl = Math.hypot(bx, bz) || 1, ex = bx / bl, ez = bz / bl, ax = x - dx, az = z - dz;
  const al = ax * ex + az * ez, cr = -ax * ez + az * ex, s = gustI(gustiness) * U;
  let ga = 0, gc = 0;
  for (let i = 0; i < GUST_MODES.length; i++) {
    const m = GUST_MODES[i], c = m[2] * Math.cos(m[0] * al + m[1] * cr + m[3]);
    ga += c * Math.abs(m[1]); gc -= c * Math.sign(m[1]) * m[0];
  }
  out[0] = s * (ga * ex - gc * ez); out[1] = s * (ga * ez + gc * ex);
  return out;
}
// The gust as a factor on the wind's speed at a spot (its part along the wind now, wx, wz): for what only scales
export function gustAt(x, z, wx, wz, gustiness, dx, dz, bx = wx, bz = wz) {
  const U = Math.hypot(wx, wz), g = gustVec(x, z, bx, bz, U, gustiness, dx, dz, GV);
  return Math.max(1 + (g[0] * wx + g[1] * wz) / Math.max(U * U, 1e-4), 0.2);
}
const GV = [0, 0];
// The weather's wind with its gusts at a spot, m/s along x and z, from the game's world (world.wind, world.windBase
// the place's own, world.gust, world.drift), x and z in the world as for gustVec: for what feels the wind on the CPU
// and has no read of the wind grid (out: written into). The hero's cloth and hair springs can call it.
export function windAt(world, x, z, out = [0, 0]) {
  const w = world.wind || [0, 0], b = world.windBase || w, d = world.drift;
  gustVec(x, z, b[0], b[1], Math.hypot(w[0], w[1]), world.gust || 0, d ? d[2] : 0, d ? d[3] : 0, out);
  out[0] += w[0]; out[1] += w[1];
  return out;
}
// The modes as WGSL: fn gustVel(xi : vec2f) -> vec2f, the gust per unit intensity x speed at xi (along, across the
// place's wind, m, the drift already taken off), in that frame. n: the strongest n only (a vertex approximation)
export function gustVelWGSL(n = GUST_MODES.length, name = 'gustVel') {
  const ms = GUST_MODES.slice().sort((a, b) => b[2] * Math.hypot(a[0], a[1]) - a[2] * Math.hypot(b[0], b[1])).slice(0, n);
  const f = x => x.toPrecision(7);
  return `fn ${name}(xi : vec2f) -> vec2f {
  var g = vec2f(0.0);
${ms.map(m => `  g += ${f(m[2])} * cos(${f(m[0])} * xi.x + ${f(m[1])} * xi.y + ${f(m[3])}) * vec2f(${f(Math.abs(m[1]))}, ${f(-Math.sign(m[1]) * m[0])});`).join('\n')}
  return g;
}`;
}
// For a shader with no read of the grid that draws many vertices (round W6): fn gustFew(q : vec2f) -> f32, the factor
// on the wind's speed at world position q from the 3 strongest modes, laid on the place's own wind as the grid lays
// them (the frame's worldx[1].zw, the engine's: the review of W6-W8 found them laid on the world's x axis, 15 degrees
// off the grid's, so the smoke and the trees gusted out of step; the wind now where a place has none): the big
// gusts, 3 cosines a call.
export function gustFewWGSL(n = 3) {
  return GUSTS ? `${gustVelWGSL(n, 'gustFewVel')}
fn gustFew(q : vec2f) -> f32 {
  let wd = normalize(F.wind.xy + vec2f(1e-4, 0.0)); let pw = F.worldx[1].zw;
  let b0 = select(wd, pw / max(length(pw), 1e-6), dot(pw, pw) > 1e-8); let n0 = vec2f(-b0.y, b0.x);
  let xi = q - F.drift.zw; let gl = gustFewVel(vec2f(dot(xi, b0), dot(xi, n0)));
  let g = (b0 * gl.x + n0 * gl.y) * min(${GUST.iPerGust} * F.wind.w, ${GUST.iMax});
  return max(1.0 + dot(g, wd), 0.2);
}` : `fn gustFew(q : vec2f) -> f32 { return 1.0; }`;
}
