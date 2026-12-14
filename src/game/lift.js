// The air going up and down, deep snow underfoot, and the heat snow takes to melt (physics round "lift").
// The simulation reports, where the player (main.js) and each body of the folk (folk.js) is, the makings of the
// air's vertical speed near the ground (wgsl/sim.js PROBE, FOLK_PROBE); these laws turn them into the vertical speed of
// the air at a height over the ground, in m/s, up positive. Each part has its own law, and each part fades with
// height its own way:
//   ridge   wind blown up a slope must rise with it: at the ground w = V . grad h exactly (the air cannot go into the
//           land), less with height as the flow over a hill evens out over about the hill's own half-width
//   thermal ground warmer than the air above it heats it from below, and the warmed air rises: Deardorff's convective
//           speed w* = (g / T  H / (rho cp)  zi)^(1/3) with H = h (Tground - Tair) the heat the ground gives the air,
//           and the profile of the vertical motion it drives through the layer it mixes (Lenschow et al. 1980:
//           sigma_w = 1.34 (z/zi)^(1/3) (1 - 0.8 z/zi) w*)
//   plume   what rises over a fire: the wind grid's heat (.w, m/s, as the particles and the clouds already read it),
//           fading over 260 m as the clouds take it (wgsl/sim.js CLOUDS)
//   rain    under heavy rain the air is cooled by what evaporates into it and sinks (a downdraft): from the cloud's
//           base it falls as fast as that cooling's buoyancy over the height takes it, sqrt(2 g H dT / T). It cannot
//           flow into the ground: over the lowest 300 m it slows to nothing and turns, spreading out from under the
//           rain along the ground as a gust front about as fast as it fell (rainOutflow)
// A power's own updraft (a whirl's lift, a gravity lift) is not here: it already acts on the bodies as an acceleration
// (the probe's pull up), and counting it as air too would count it twice.
// ?lift=0: the air as it was (no vertical air, snow under the feet as hard as rock, snow melting with no heat taken).
export const LIFT = typeof location === 'undefined' || new URLSearchParams(location.search).get('lift') !== '0';

const G = 9.81;
export const AIR = {
  // m: the ridge lift is read off the slope across three baselines, each band of it fading over its own length: the
  // slope under the body (a wall, a rock step, a crater's rim), a hillside, a mountain's flank (wgsl/sim.js RIDGE)
  bands: [6, 48, 192],
  zi: 1000,           // m: the depth of the layer a sunny day's convection mixes (a typical afternoon's)
  hc: 10,             // W/(m2 K): what the ground gives the air for each degree it is warmer, by convection alone
                      // (McAdams: 5.7 + 3.8 u in a 1 m/s breeze)
  rhoCp: 1.2 * 1005,  // J/(m3 K): air's heat capacity
  warmMost: 30,       // K: more than this over the air the ground is burning, and its heat rises as the plume, not here
  plume: 260,         // m: the plume fades over this (the clouds' own reading of the heat)
  base: 1000,         // m: a rain cloud's base, the height the downdraft falls through
  wetBulb: 3,         // K: how far evaporation can cool the air under the cloud (to its wet-bulb temperature)
  cloudburst: 100 / 3.6e6,  // m/s of water (100 mm an hour): rain this hard or harder cools the air under it as far as it goes
  // the game's rain is sized to wet the ground in seconds, not hours: a light shower lays 0.4 mm a second, a power's
  // storm about 1 mm, a freeze's snow 2.4 mm (game/powers.js). Read as the real rain it stands for, a power's storm at
  // 1 mm/s is a cloudburst of 100 mm an hour: the game's rain is 36 times the real
  rainScale: 1 / 36,
  outflow: 300,       // m: in the lowest this many metres the downdraft slows to nothing and turns along the ground
  edge: 150,          // m: the probe reads the rain this far to each side for which way the gust front runs
};

// The ridge lift at `hag` m over the surface the air meets (the land, or the water on it), from the wind up the slope
// read across each of AIR.bands (m/s: wgsl/sim.js RIDGE, ridgeAt). The finest is the surface's own slope, exact at the
// ground (the air cannot go into it); each band is what its slope adds to the next coarser one, the coarsest all of its
// own, and each fades as (a / (a + z))^2 over its own baseline a: a small steep step lifts the air only near it, a
// mountain's flank far up. (The disturbance a feature makes in the flow over it dies away over about its own width;
// this square is a chosen shape for that, not a solved flow.)
export function ridgeUp(w, hag) {
  if (!w) return 0;
  const z = Math.max(0, hag), B = AIR.bands; let up = 0;
  for (let i = 0; i < B.length; i++) { const a = B[i], k = a / (a + z); up += ((w[i] || 0) - (i + 1 < B.length ? (w[i + 1] || 0) : 0)) * k * k; }
  return up;
}
// The wind up a slope (gx, gz: its rise toward +x, +z) as the air takes it: V . grad h at a gentle slope, never more
// than the wind itself however steep the face (V . grad h / sqrt(1 + |grad h|^2), the wind's part along the face that
// goes up). The CPU copy of ridgeAt.
export function slopeUp(vx, vz, gx, gz) { const w = (vx * gx + vz * gz) / Math.sqrt(1 + gx * gx + gz * gz); return Number.isFinite(w) ? w : 0; }
// Deardorff's convective speed (m/s) over ground `warm` K warmer than the air, which is at `tAir` degrees C.
export function convective(warm, tAir) {
  const dT = Math.min(Math.max(warm, 0), AIR.warmMost), T = Math.max(tAir + 273.15, 150);
  if (!(dT > 0)) return 0;
  return Math.cbrt(G / T * AIR.hc * dT / AIR.rhoCp * AIR.zi);
}
// The vertical motion the convection drives at `hag` m (Lenschow's profile of its spread, the speed a flyer circling in
// the rising air finds), going out between 0.9 and 1.1 of the mixed layer's depth.
export function thermalUp(wStar, hag) {
  if (!(wStar > 0) || !(hag > 0)) return 0;
  const s = hag / AIR.zi, top = s < 0.9 ? 1 : s > 1.1 ? 0 : (1.1 - s) / 0.2;
  return 1.34 * Math.cbrt(Math.min(s, 1)) * Math.max(0, 1 - 0.8 * s) * wStar * top;
}
// The fire's plume at `hag` m, from the wind grid's heat there (m/s).
export function plumeUp(heat, hag) { return heat > 0 ? heat * Math.exp(-Math.max(0, hag) / AIR.plume) : 0; }
// The downdraft's speed aloft (m/s, above nought) under the game's rain `rain` (m/s of water, as the simulation has
// it). How far the air is cooled grows with how much real rain there is to evaporate, to the wet bulb at a cloudburst
// and beyond: 2 mm an hour 2 m/s, 10 mm 4.5 m/s, 100 mm and more 14 m/s.
export function downSpeed(rain) {
  if (!(rain > 0)) return 0;
  const cool = AIR.wetBulb * Math.min(1, rain * AIR.rainScale / AIR.cloudburst);
  return Math.sqrt(2 * G * AIR.base * cool / 285);
}
// The downdraft at `hag` m (below nought): full from 300 m up, slowing to nothing at the ground (w z / 300).
export function rainDown(rain, hag) { return -downSpeed(rain) * Math.min(1, Math.max(0, hag) / AIR.outflow); }
// How the rain changes toward the edge of its shaft, as the probe reads it (wgsl/sim.js PROBE): the rain at the body
// and 150 m away in eight ways; the way it changes most, either way, by how much over 150 m (o[0], o[1]: the slope
// toward more rain, m/s of water per m). One-sided, so the edge of a shaft is read in full whichever way it runs, and
// within 150 m outside it the gust front still runs out (beyond that the probe's samples no longer reach the shaft).
export const EDGE_WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
export function rainEdge(centre, sides, o) {
  let best = 0, bx = 0, bz = 0;
  for (let i = 0; i < 8; i++) { const d = sides[i] - centre; if (Math.abs(d) > Math.abs(best)) { best = d; bx = EDGE_WAYS[i][0]; bz = EDGE_WAYS[i][1]; } }
  o[0] = bx * best / AIR.edge; o[1] = bz * best / AIR.edge;
  return o;
}
// The gust front: the downdraft turned along the ground, spreading out from under the rain. `rain`: the most rain at
// the body or 150 m to any side of it (m/s); gx, gz: how the rain grows toward +x and +z (m/s of water per m). It runs
// down the rain's slope (away from the shaft), as fast as the air came down where the rain's edge is sharp (the rain
// falls from all of it to nothing over 150 m), not at all under the middle of the shaft, where it is still coming down;
// what the downdraft has not yet turned at `hag` (above 300 m: nothing). Into o[0], o[1] (m/s).
export function rainOutflow(rain, gx, gz, hag, o) {
  o[0] = 0; o[1] = 0;
  const g = Math.hypot(gx || 0, gz || 0), W = downSpeed(rain);
  if (!LIFT || !(g > 0) || !(W > 0)) return o;
  const u = W * Math.min(1, g * AIR.edge / rain) * (1 - Math.min(1, Math.max(0, hag) / AIR.outflow));
  if (!Number.isFinite(u)) return o;
  o[0] = -gx / g * u; o[1] = -gz / g * u;
  return o;
}
// All of it: the vertical speed of the air (m/s) at `hag` m over the surface. ridges: the wind up the slope across
// each of AIR.bands, m/s;
// warm: how much warmer the ground round about is than the air, K; tAir: the air's temperature, C; heat: the wind grid's
// heat there, m/s; rain: m/s of water.
export function airUp(ridges, warm, tAir, heat, rain, hag) {
  if (!LIFT) return 0;
  const w = ridgeUp(ridges, hag) + thermalUp(convective(warm || 0, tAir || 0), hag) + plumeUp(heat || 0, hag) + rainDown(rain || 0, hag);
  return Number.isFinite(w) ? Math.max(-30, Math.min(30, w)) : 0;
}

// ---- deep snow
// A step packs the snow under it from the game's 350 kg/m3 (the ground's SNOW_RHO) to about 500 under a boot: the foot goes
// down 1 - 350/500 = 0.3 of the depth (SNOW_SINK, player.js: the fine stage's contract), and finds a firm footing no
// deeper than 0.35 m (a calf's depth: under it the old snow has settled hard). Two numbers: the depth the feet stand at
// (snowStand: at a print or a trodden path's floor as in fresh snow, never higher; `tread` the deepest print under where
// the next foot lands, m, the fine stage's probe lane, 0 until it is wired), and the work of sinking (snowSink: only
// the new snow a foot breaks, none on a path), which sets the pace and the jump.
// (0.6 of the depth until the fine stage's contract: that meant packing to 875 kg/m3)
export const SNOW = { share: 1 - 350 / 500, most: 0.35, stride: 0.25, push: 0.4 };
export function snowStand(snow, tread = 0) {
  if (!LIFT || !(snow > 0)) return 0;
  const s = Math.max(Math.min(SNOW.share * snow, SNOW.most), Math.min(Math.max(tread || 0, 0), snow));
  return Number.isFinite(s) ? s : 0;
}
export function snowSink(snow, tread = 0) {
  if (!LIFT || !(snow > 0)) return 0;
  const s = Math.max(0, Math.min(SNOW.share * snow, SNOW.most) - Math.max(tread || 0, 0));
  return Number.isFinite(s) ? s : 0;
}
// Walking out of it: each stride lifts the foot out of its hole and pushes the snow ahead, work that grows with the
// depth sunk. Taken at a fixed effort, the speed falls as 1 / (1 + sink / 0.25 m): a quarter metre of sinking doubles
// a stride's work and halves the pace (at the deepest, 0.35 m, 42 per cent of it: wading knee-deep snow).
export function snowPace(sink) { return 1 / (1 + Math.max(0, sink) / SNOW.stride); }
// Jumping out of it: the legs push over about 0.4 m, and snow still packing under the feet gives way through `sink` of
// that; the share of the push's work kept is 0.4 / (0.4 + sink), and the take-off speed goes as its square root.
export function snowJump(sink) { return Math.sqrt(SNOW.push / (SNOW.push + Math.max(0, sink))); }

// ---- the heat snow takes to melt (wgsl/sim.js meltOf and GROUND use these numbers)
// Melting a metre of snow (350 kg/m3, 334 kJ/kg) takes 350 x 334000 J/m2. The ground's temperature in
// the simulation is a thin skin: it comes to the sun's warmth at 0.25 a second, and the heat it trades with the air and
// the sky for each degree is some 40 W/(m2 K) (convection and the sky's radiation together), so the skin holds
// 40 / 0.25 = 160 J/(m2 K). Melting a metre of snow therefore cools it by LATENT degrees.
// (rhoSnow must equal the game's one snow density, SNOW_RHO in the ground's drift.js: snowfall is water x 1000/350 and
// melt gives back 0.35 of the depth as water)
export const MELT = { rhoSnow: 350, fusion: 334000, skin: 160, hold: 0.4 };
export const LATENT = MELT.rhoSnow * MELT.fusion / MELT.skin;
// ... and for each metre of ice (917 kg/m3) thawed
export const LATENT_ICE = 917 * MELT.fusion / MELT.skin;
// What a hot cell gives the snow on it, W/m2: a flame's (or white-hot ground's) radiation and convection at its
// temperature t (C), q = eps sigma (T^4 - 273^4) + h (T - 273), eps 0.9, h 25 W/(m2 K).
export const FLAME = { eps: 0.9, sigma: 5.670e-8, h: 25 };
export function flameFlux(t) {
  const T = Math.max(t, 0) + 273.15;
  return FLAME.eps * FLAME.sigma * (T * T * T * T - 273.15 ** 4) + FLAME.h * (T - 273.15);
}
// The CPU copy of meltOf (wgsl/sim.js): metres of snow melted in a step of dt at skin temperature t (C). The old rate law
// stands, but the melt can take no more heat than the skin is given: what it holds over 0 C, handed over in `hold` s
// (0.4 s: the 2.5 a second the old pull to 0 C ran at, so the ground is held as near 0 C as before), or, where it is
// hotter (a flame tapped on it, white heat), the flame's flux over the step, whichever is more; never more than all the
// heat it holds, so it never overshoots below 0 C. Held steadily, a fire's melt is the heat it puts in over rho L.
export function meltHeat(t, dt) {
  const T = Math.max(t, 0);
  return Math.min(T, Math.max(T * Math.min(dt / MELT.hold, 1), flameFlux(T) * dt / MELT.skin));
}
export function meltStep(snow, t, dt) {
  const T = Math.max(t, 0), rate = (0.00004 * T + 0.0000004 * T * T) * dt;
  if (!LIFT) return Math.min(snow, rate);
  return Math.min(snow, rate, meltHeat(t, dt) / LATENT);
}
// The CPU copy of thawOf: ice thawed in the step, with the heat the snow on it leaves (the old rate, 1.2 mm/s a degree,
// capped by the heat as the snow's melt is)
export function thawStep(ice, snow, t, dt) {
  const rate = Math.max(t, 0) * 0.0012 * dt;
  if (!LIFT) return Math.min(ice, rate);
  const left = Math.max(meltHeat(t, dt) - meltStep(snow, t, dt) * LATENT, 0);
  return Math.min(ice, rate, left / LATENT_ICE);
}
