// Gusts with a real spectrum (physics round W3; ?gusts=0 keeps the old two layers of value noise): one model for the
// wind stage, the CPU and every drawing that sways (round W6). The along-wind gusts are frozen in the air and
// carried with it (Taylor: a pattern drifting at the mean wind, U.drift.zw), and their variance is spread over
// wavelength as the Kaimal spectrum spreads it:
//   k S(k) / sigma2 = 4 kap / (1 + 6 kap)^(5/3),  kap = k L / (2 pi)  (the IEC 61400-1 form; it integrates to 1)
// with L = 5.67 z the length scale near the ground (IEC: 8.1 x 0.7 z), z = 30 m the middle of the grid's layer: 170 m
// (the old noise's own scale). Turbulence intensity I = sigma_u / U is iPerGust x the weather's gustiness, at most
// 0.35. Over open land the 3 s gust over 10 minutes is measured at 1.4 to 1.6 times the mean (about 1 + 3 I, I 0.14
// to 0.2, Wieringa 1973); the grid holds none of the gusts under 24 m that make a good part of that peak, so I is set
// where the gusts it does hold give that factor themselves (the twin: 1.39 at the desert's gustiness 0.3, I 0.18;
// 1.53 at the jungle's 0.4, I 0.24). The spectrum is cut where the grid cannot hold it (a wavelength of two cells,
// 24 m; 8 % of the variance lies beyond) and below kap 0.05 (3.4 km: the weather's own slow turns in main.js
// turnWeather carry those minutes). `n` modes, equal steps of log kap, each a plane wave whose crests lean up to 40
// degrees off square to the wind (so gusts come as patches, not endless bars), with amplitude sqrt(2 x the
// spectrum's variance over the mode's step) of sigma and a fixed phase (a cosine's variance is a2 / 2). Worked out
// here once: the wind stage (gpu/wgsl/sim.js WIND), gustAt below and the twin (tools/tests/gusts.test.mjs) all
// read the same table.
export const GUSTS = typeof location === 'undefined' || new URLSearchParams(location.search).get('gusts') !== '0';
export const GUST = { L: 170, iPerGust: 0.6, kapLo: 0.05, cell: 12, n: 12 };
export function gustModes(G = GUST) {
  const kapHi = G.L / (2 * G.cell), lo = Math.log(G.kapLo), hi = Math.log(kapHi), out = [];
  let r = 0x9e3779b9;
  const rnd = () => { r ^= r << 13; r >>>= 0; r ^= r >>> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; };
  for (let i = 0; i < G.n; i++) {
    const a = lo + (hi - lo) * i / G.n, b = lo + (hi - lo) * (i + 1) / G.n, kap = Math.exp(0.5 * (a + b));
    const F = x => -Math.pow(1 + 6 * Math.exp(x), -2 / 3);          // (the integral of the spectrum: the bin's variance exactly)
    const amp = Math.sqrt(2 * (F(b) - F(a))), k = 2 * Math.PI * kap / G.L;
    const lean = (rnd() * 2 - 1) * 40 * Math.PI / 180, phase = rnd() * 2 * Math.PI;
    out.push([k * Math.cos(lean), k * Math.sin(lean), amp, phase]);
  }
  return out;
}
export const GUST_MODES = gustModes();

// The gust at a spot (x, z: its place in the world, m; in a world, the window's corner map.world.x0, z0 added to a
// place in the window), as the wind stage works it out: the factor (at least 0.2) by which the weather's wind
// (wx, wz, m/s) is scaled there, gustiness the weather's (world.gust), (dx, dz) how far the air has drifted
// (world.drift[2], [3]). With ?gusts=0, 1.
export function gustAt(x, z, wx, wz, gustiness, dx, dz) {
  if (!GUSTS) return 1;
  const bl = Math.max(Math.hypot(wx, wz), 0.01), bx = wx / bl, bz = wz / bl;
  const ax = x - dx, az = z - dz, along = ax * bx + az * bz, across = -ax * bz + az * bx;
  let gu = 0;
  for (let i = 0; i < GUST_MODES.length; i++) { const m = GUST_MODES[i]; gu += m[2] * Math.cos(m[0] * along + m[1] * across + m[3]); }
  return Math.max(1 + Math.min(GUST.iPerGust * gustiness, 0.35) * gu, 0.2);
}
// The weather's wind with its gusts at a spot, m/s along x and z, from the game's world (world.wind, world.gust,
// world.drift), x and z in the world as for gustAt: for what feels the wind on the CPU and has no read of the wind
// grid (out: written into). The hero's cloth and hair springs can call it with the time's own drift.
export function windAt(world, x, z, out = [0, 0]) {
  const w = world.wind || [0, 0], d = world.drift, f = gustAt(x, z, w[0], w[1], world.gust || 0, d ? d[2] : 0, d ? d[3] : 0);
  out[0] = w[0] * f; out[1] = w[1] * f;
  return out;
}

// A few of the modes, for a shader that has no read of the wind grid and draws many vertices (round W6): the `n`
// with the most variance, as WGSL: fn gustFew(q : vec2f) -> f32, the factor at world position q (m), from the frame's
// prevailing wind (F.wind: direction x, z, speed, gustiness) and its drift (F.drift.zw). The three strongest hold a
// quarter of the variance (the gusts of some 0.5 to 1.2 km): the big gusts in step with the grid's, n cosines a call.
export function gustFewWGSL(n = 3) {
  const top = GUST_MODES.slice().sort((a, b) => b[2] - a[2]).slice(0, n);
  const terms = top.map(m => `${m[2].toPrecision(6)} * cos(${m[0].toPrecision(7)} * al + ${m[1].toPrecision(7)} * cr + ${m[3].toPrecision(7)})`).join(' + ');
  return GUSTS ? `fn gustFew(q : vec2f) -> f32 {
  let d = normalize(F.wind.xy + vec2f(1e-4, 0.0)); let a = q - F.drift.zw;
  let al = dot(a, d); let cr = dot(a, vec2f(-d.y, d.x));
  return max(1.0 + min(${GUST.iPerGust} * F.wind.w, 0.35) * (${terms}), 0.2);
}` : `fn gustFew(q : vec2f) -> f32 { return 1.0; }`;
}
