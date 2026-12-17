import { SIM_COMMON } from './sim.js';
import { RUSH } from '../../game/powers.js';
import { SEED_GRID, SEED_CELL, SEED_PERIOD } from '../cloudseeds.js';
// The cloud body: the clouds the player sees ARE this volume (round 5, clouds-new; notes/clouds-new.md).
//
// CV, the volume: rgba8unorm 3D, VOL_N x VOL_N x VOL_L cells of VOL_CELL m across (6144 m: the air box's span), laid
// in a frame that DRIFTS with the wind aloft (engine.cloudDrift) and WRAPS: cell i holds the drifting-frame point
// a = (i + 0.5) VOL_CELL (mod VOL_SPAN), a = world - drift. So the mean wind carries the clouds for nothing (no
// resampling, no smearing), and a move of the window copies nothing: the cells that come in at the rim of the box
// round the window are worked out afresh. Layers are not even: y = Y0 + VOL_H (0.3 w + 0.7 w^2), w = (k + 0.5) / VOL_L,
// 15 m thick at the floor (fog, valleys), ~30 m at the clouds' base, 85 m at the lid; Y0 = the clouds' ground less
// VOL_UNDER (it follows the clouds' ground, see cloudground.js), or less the place's own `under` (main.js CLOUDS:
// the snow world's valleys lie 300 m under its clouds' ground, and its clouds follow them down).
//   r  cloud water / 2 (0..2: 1 is full cloud, over 1 heavy)      g  murk: smoke (and later rain) 0..1
//   b  optical depth toward the sun / OD_MAX                       a  optical depth straight up / OD_MAX
// (optical depth, not light: it filters linearly; after pmndrs/clouds' light grid, MIT: the idea only.)
// CM, the seed map: rgba16float 2D, SEEDMAP_N^2 texels over the seeds' period (src/gpu/cloudseeds.js), in the same
// drifting frame: x how much cloud the weather wants over the spot (0..2), y the base there (m against the layer's
// base), z how high it grows (m over that base), w flat 0 heap .. 1 deck.
// CP, the clouds' own numbers (a storage buffer the engine writes each frame), 4 vec4:
//   a  offV x, z: (window's corner - drift) mod VOL_SPAN; offM x, z: the same mod the seeds' period
//   b  Y0 (m), the layer's base (m), the middle of the box (window m: the window's middle), 1 to set every cell afresh
//      (for 4 frames: at the start and after Reset)
//   c  extinction per metre of full cloud; the drifting frame's velocity x, z (m/s); 1 while the player flies
//   d  the marks map's offset x, z: (window's corner - drift) mod 32768 (see notes/cloud-marks.md); the window's last
//      move x, z (m) for the 4 frames after it (0 otherwise)
//   cut[2 k], cut[2 k + 1], cutK[k]: the Sword's cuts (Engine.cloudCut): a segment x0, z0 | x1, z1 (window m) | its half
//      width (m), how hard it burns now (per second; 0: none), -, - (cutK[0].z, .w: the lowest base less 60 m and the
//      top of the tallest heap near the window, window y: no lumps are worked out below and above them; cutK[1].z:
//      how far the volume's floor lies under the clouds' ground, m)
//   cb[k]: the storms' thunderclouds (CB, cbInside, cbCloud): the storm's middle x, z (window m), its radius (m; 0: none), how
//      tall its tower stands now (m over the layer's base)
//   qk[k]: where the body follows the seed map fast while the powers move clouds about (gpu/cloudbodies.js HOT): a
//      circle's middle x, z (the drifting frame, m, as the seeds'), its radius (m), 2 while it holds a cloud a power
//      pulls down (the floor comes down there: FLOOR_PULLED), 1 while it holds only ones the wind, heat or the flyer
//      move (0: none)
export const VOL_N = 128, VOL_L = 32, VOL_CELL = 48, VOL_SPAN = VOL_N * VOL_CELL, VOL_H = 1600, VOL_UNDER = 120;
export const SEEDMAP_N = 256, OD_MAX = 8, CP_FLOATS = 60, CUTS = 2;
// How far from the black hole the clouds are wound in and swallowed, m (the engine's mark of it is as wide). It was
// 2400 m of winding and a burn 1600 m wide: the whole near sky dragged round and emptied (the owner, 2026-12-06:
// "the clouds get pulled all over the sky by the gravity one"). Cloud beyond this is not touched.
export const HOLE_CLOUDS = 900;
// The one figure that raises or lowers the whole cloud layer: the base over the clouds' ground (m). (190 until build 810:
// the owner asked for the clouds closer to the ground, "just lower on the map"; 110 until build 859: "increase the
// density of the clouds and lower them"; 70 until build 874: "still horrible, make them denser and closer to the
// ground". At 40 m the tops of tall trees and of low hills brush them, a short climb puts a flyer among them, and from
// the ground they hang over one's head. Each cloud's own base is a few metres off this and follows its own land:
// cloudseeds.js.)
// (40 until build 885: "too large and massive ... make them fly 80 meters to 60 meters off the ground": 70 again, and
// each cloud's own base within 10 m of it.)
// (70 until build 950: the owner on 950, "some of the clouds are way too low make them be above 80 meters unless I
// pull the clouds down". At 70 over a land mean some 700 m across, the clouds over its dune crests and rims stood 12
// to 60 m over them: on the rig 47 % of the cloudy columns of the desert's window had their lowest cloud under 80 m,
// some at 12 m, walls standing on the dunes (his shot2). Now 100, each cloud's own base 90 to 110 m over its land,
// which counts its crests (cloudground.js), and the body keeps every cloud FLOOR m over the ground under it, unless a
// power pulls it down (CLOUD_BODY).)
export const CLOUD_BASE = 100;
// The least height of any cloud's base over the ground right under it (m), and how far a power pulling clouds down
// (heavier gravity, the clouds a power pulls down: CP.qk) may bring them under it.
export const FLOOR = 80, FLOOR_PULLED = 60;
// How much light a metre of full cloud takes out (extinction per metre). 0.03 until build 810; the owner found the clouds
// see-through ("they need to be more dense"): at 0.07 a heap overhead is a solid body with a shaded underside; 0.10 since
// build 860 (denser again: a rim 30 m deep is already solid). The body's light toward the sun and the march both use it.
// (0.16 since build 885: "make them denser": the small heaps are solid a few metres inside their skin.)
export const CLOUD_EXT = 0.16;
// The light goes deeper into a cloud than the eye sees into it: it is scattered forward again and again, so a body is
// lit some 70 m in from its sun side and grey, not black, a few hundred metres in. The stored depths (toward the sun,
// from above) are counted with this share of the extinction. Counted with all of it they were full (OD_MAX) within one
// cell of the surface: every body one flat grey from its skin inward, every underside as dark as the next. Now a body
// shades from its sun side to its far side, a thin deck's underside is light and a thick heap's dark.
// (a figure of the clouds' look the tests may set from the page's address, ?cl_<name>=<value>, to compare two looks
// in one build; the game never sets them. As a WGSL float.)
import { classicClouds, smoothClouds } from '../../core/mobile.js';
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
// The history is already reprojected through turns. Keep more of it during
// movement and soften jumps between bright and dark sides of a cloud.
const motion = { mov:.0016, movmax:.035 };
const stable = { ...motion, relsh:.60, rellit:1.19, relsky:.21, relbig:230 };
const overrides = smoothClouds ? motion : classicClouds ? {} : stable;
// Use the original defaults at each call site. The near and far cloud
// banks intentionally have different sun, shadow and relief values.
export const knob = (k, d) => {
  const v = Q && Q.get('cl_' + k);
  const x = v !== null && v !== '' && isFinite(+v) ? +v : (overrides[k] ?? d);
  return Number.isInteger(x) ? x.toFixed(1) : String(x);
};
export const LIGHT_THIN = knob('thin', 0.25);       // (0.15 until build 903: the owner found the clouds pale)
// How solid a cloud stays round the eye when one flies into it (0..1): 0 thins the near few hundred metres to a see-through
// ghost (as until build 810), 0.5 lets twice as much through the cap, 1 leaves the cloud its full density (a grey
// screen). The owner found the clouds see-through.
export const CLOUD_NEAR = 0.5;

// The heaps' lumps (see the body): how far a lump moves the cloud's outline at most (m: the offset is this times a
// number within +-0.5, mostly within +-0.25), and how much it raises or lowers the top (a share of its height, times
// the difference of two such numbers; never over +22 %, which the engine adds to the band it marches: LUMP_HIGH).
// (260 m until build 885, when the heaps were kilometres wide: on heaps 200 to 300 m across that much joined each
// to its neighbours, long banks again; 80 m keeps each its own body, lumpy all the same)
export const LUMP_WARP = 80, LUMP_TOP = '0.9', LUMP_HIGH = 1.22;

// A storm's thundercloud (the owner on build 933, of a storm in the desert: "The clouds still look bad and blotchy and
// the top of them are weak not enough high storm cloud colunimbus"; until then a storm's cloud was the gathered mark
// alone, a disc up to 6 km wide lifted a flat 620 m: a grey lens). Each storm of the Storm power stands a cumulonimbus
// over its middle, drawn by the march on its own (cbInside, cbCloud; clouds.js cbTrace, cbMarch), not from the cloud
// volume: that holds 1.6 km of height in cells 48 m wide, and a tower in it was a short stub with a lumpy lattice
// skin. Its height H runs from `hMin` m (a small storm's, or one let go early) to `hMax` (a strong wide one's), grown
// from `least` of it over `grow` s of the storm's age and sinking again as the storm weakens; its tower is `wide`
// of its height across in radius (the storm's own `r0` + `r` of its radius, `rMin` to `rMax`, at the least), a
// little wider at its foot, leaning `lean` of its radius downwind over its height, its top domed over its middle (the
// overshooting top). From `under` of its height to its top, the anvil: a flat-topped sheet reaching `back` radii
// upwind of the tower's top and `far` downwind, `half` radii wide at the tower and wider downwind (`fan` a radius),
// its underside rising downwind so that it thins to its end (a first try was a disc round the tower: a mushroom).
// Its skin bulges (the cauliflower), the bulges rising through it. Its lower part is heavy cloud (dark: water over
// 1), its top and anvil fair. Round it the gathered mark's lift is lowered (`deck`: the share taken off), so the
// tower stands out of the storm's dark deck.
export const CB = { hMin: 1800, hMax: 5200, wide: 0.27, r0: 200, r: 0.5, rMin: 300, rMax: 900, lean: 0.35, under: 0.74, back: 1.3, far: 4.2, half: 1.25, fan: 0.3, grow: 30, least: 0.3, deck: 0.7 };

export const VOL_COMMON = /* wgsl */`
const VOL_N = ${VOL_N}.0; const VOL_L = ${VOL_L}.0; const VOL_CELL = ${VOL_CELL}.0; const VOL_SPAN = ${VOL_SPAN}.0; const VOL_H = ${VOL_H}.0;
const OD_MAX = ${OD_MAX}.0;
// layer coordinate 0..1 of a height, and back
fn volW(y : f32, y0 : f32) -> f32 { let h = clamp((y - y0) / VOL_H, 0.0, 1.0); return (sqrt(0.09 + 2.8 * h) - 0.3) / 1.4; }
fn volY(w : f32, y0 : f32) -> f32 { return y0 + VOL_H * (0.3 * w + 0.7 * w * w); }
// (a layer's thickness at w, m)
fn volDz(w : f32) -> f32 { return VOL_H * (0.3 + 1.4 * w) / VOL_L; }
// (v wrapped into [-P/2, P/2))
fn wrapC(v : f32, P : f32) -> f32 { return v - P * floor(v / P + 0.5); }
// A storm's thundercloud (CB): its tower's radius (m) for the storm's radius r and the tower's height H (m)
fn cbRadius(r : f32, H : f32) -> f32 { return max(clamp(${CB.r0}.0 + ${CB.r} * r, ${CB.rMin}.0, ${CB.rMax}.0), ${CB.wide} * H); }
// (the middle of the circle that holds all of it, and that circle's radius, m: the anvil's reach downwind sets both)
fn cbMid(c : vec2f, Rt : f32, wd : vec2f) -> vec2f { return c + wd * ((0.5 * (${CB.far} - ${CB.back}) + ${CB.lean}) * Rt); }
fn cbReach(Rt : f32) -> f32 { return Rt * (0.5 * (${CB.far} + ${CB.back}) + 0.5); }
// How far a spot is inside the thundercloud's skin (under 0: outside), in the tower's radius, sideways and up alike
// (heights counted times H / Rt, so its skin is as firm at the top as at the sides: it is about the distance to the
// skin, m / Rt). q: the spot's offset from the storm's middle (m); hn: its height over the clouds' base as a share of
// the tower's height H; Rt: the tower's radius; wd: the way the wind aloft blows (a unit).
fn cbInside(q : vec2f, hn : f32, H : f32, Rt : f32, wd : vec2f) -> f32 {
  if (hn < -0.1 || hn > 1.2) { return -1.0; }
  let up = H / Rt;
  // the tower: leaning downwind as it rises, wider at its foot (where it meets the deck), up to the top and the dome
  // over its middle (the overshooting top)
  let lean = wd * (${CB.lean} * Rt * hn);
  let dT = length(q - lean);
  let Rw = Rt * (1.12 - 0.22 * smoothstep(0.0, 0.5, hn));
  let dm = clamp(1.0 - dT * dT / (0.25 * Rt * Rt), 0.0, 1.0);
  let s1 = min((Rw - dT) / Rt, (1.0 + 0.07 * sqrt(dm) - hn) * up);
  // the anvil: from the tower's top, along the wind (a, radii) and across it (c), a flat top, its underside rising
  // downwind, its upwind end and sides rounded off
  let qa = q - wd * (${CB.lean} * Rt);
  let a = dot(qa, wd) / Rt; let c = abs(qa.x * wd.y - qa.y * wd.x) / Rt;
  let fa = clamp(a / ${CB.far}, 0.0, 1.0);
  let hw = ${CB.half} + ${CB.fan} * max(a, 0.0) - 0.35 * fa * fa * ${CB.far};
  let s2 = min(min(a + ${CB.back}, ${CB.far} - a), min(hw - c, min(hn - (${CB.under} + 0.17 * fa), 1.0 - 0.025 * fa - hn) * up));
  // the base, firm
  return min(max(s1, s2), (hn + 0.02) * up);
}
// (how much of a spot at height hn is the anvil's, 0..1: its skin is smoother than the tower's)
fn cbAnvil(hn : f32) -> f32 { return smoothstep(${CB.under}, ${CB.under} + 0.12, hn); }
// How much of the spot is cloud, 0..1, from cbInside and a bulge -0.75..0.75 (the cauliflower; 0 none: they move its
// skin by up to CB_SKIN less a little of the tower's radius, so a spot further than CB_SKIN from it needs none)
const CB_SKIN = 0.24;
fn cbCloud(s : f32, bump : f32) -> f32 { return smoothstep(-0.03, 0.03, s + 0.28 * bump); }
// how much water the thundercloud holds at height hn (heavy, dark, low down; fair at its top and in the anvil)
// (1.38 at its foot easing to 0.98 by 0.45 of its height until build 950: heavy (over 1.05) in its lowest few hundred
// metres only, and only 0.41 of that, so the 5 km tower stood as fair cream cloud; the owner on 950: "the storm
// clouds should be darker ... make the storm clouds darker like actually storm clouds and give them that hues from
// the sun". Now heavy through its lower 60 %, dark slate, and fair at its top and in its anvil, which take the sun's
// own colour: investigator "storm", round 1)
fn cbWater(hn : f32) -> f32 { return mix(mix(1.95, 1.12, smoothstep(0.08, 0.62, hn)), 0.85, cbAnvil(hn)); }
`;

const CP_STRUCT = /* wgsl */`
struct CloudP { a : vec4f, b : vec4f, c : vec4f, d : vec4f, cut : array<vec4f, 4>, cutK : array<vec4f, 2>, cb : array<vec4f, 3>, qk : array<vec4f, 2> }
`;

// The seed map, worked out afresh over 4 frames from the seeds (9 round each texel), a quarter of it each frame.
export const CLOUD_SEEDS = /* wgsl */`
${SIM_COMMON}
${CP_STRUCT}
@group(1) @binding(0) var oM : texture_storage_2d<rgba16float, write>;
@group(1) @binding(1) var<storage, read_write> seeds : array<vec4f>;
@group(1) @binding(2) var<storage, read_write> CP : CloudP;
const SG = ${SEED_GRID}; const SC = ${SEED_CELL}.0; const SP = ${SEED_PERIOD}.0;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let N = i32(textureDimensions(oM).x);
  // (a quarter of its rows each frame: the work spread evenly)
  let quarter = (i32(U.b.w) + 7 - STAGE_PHASE) % 4;
  let p = vec2i(id.xy) + vec2i(0, quarter * (N / 4));
  if (p.x >= N || p.y >= N) { return; }
  let a = (vec2f(p) + 0.5) * (SP / f32(N));
  let c = vec2i(floor(a / SC));
  var S = 0.0; var top = 0.0; var wsum = 0.0; var base = 0.0; var flat = 0.0;
  // (the nine cells round the spot, then the clouds the powers have taken off the grid, the bodies: as many as there
  // are, none on an idle frame. gpu/cloudbodies.js; their count is the whole part of CP.cutK[1].w)
  let nB = i32(CP.cutK[1].w);
  for (var n = 0; n < 9 + nB; n++) {
    {
      var q = SG * SG + n - 9;
      if (n < 9) { q = ((c.y + n / 3 - 1 + SG) % SG) * SG + ((c.x + n % 3 - 1 + SG) % SG); }
      let s0 = seeds[q * 2]; let s1 = seeds[q * 2 + 1];      // x, z, r, h | s, base, flat, lump
      let d2 = vec2f(s0.x - a.x - SP * floor((s0.x - a.x) / SP + 0.5), s0.y - a.y - SP * floor((s0.y - a.y) / SP + 0.5));
      let d = length(d2) / max(s0.z, 1.0);
      if (d >= 1.0 || s1.x <= 0.004) { continue; }
      // a heap is a cluster of domes over one flat base: a tall one in the middle and three lower shoulders round it
      // (placed and sized by the seed's own number), so its outline is lumpy; a deck the same thickness nearly to its
      // rim
      // (a heap taller than it is wide is a tower, a cumulus grown up (heat under it, cloudbodies.js BOIL): its sides
      // fuller (a flatter curve to its dome) and its shoulders higher and drawn in, turrets round its crown, a
      // cauliflower; until build 950 every heap had the same half-ellipsoid and low shoulders, and one boiled up by
      // heat stood as a smooth spire)
      let tower = clamp((s0.w / max(s0.z, 1.0) - 1.2) * 1.5, 0.0, 1.0) * (1.0 - s1.z);
      var dome = sqrt(max(1.0 - pow(max(d * 1.4142, 1e-4), mix(2.0, 1.6, tower)), 0.0));
      for (var k = 0; k < 3; k++) {
        let an = s1.w * 6.2832 + f32(k) * 2.0944 + 0.6 * sin(s1.w * 17.0 + f32(k) * 3.1);
        let hk = fract(s1.w * 7.31 + f32(k) * 0.37);
        let ck = vec2f(cos(an), sin(an)) * (mix(0.42, 0.34, tower) + 0.12 * hk);
        let dk = length(d2 / max(s0.z, 1.0) + ck) / (0.5 + 0.12 * hk);
        dome = max(dome, (mix(0.5, 0.68, tower) + 0.3 * hk) * sqrt(max(1.0 - dk * dk, 0.0)));
      }
      // (a deck's top is lumpy too, rolls where its domes stand, and it thins toward its rim and breaks into gaps
      // between them)
      // (Both come down to nothing at their rim, rounded as a pillow's edge: from 0.55 of the radius a heap, from 0.5 a
      // deck. Until build 1016 a heap's shoulders stood near full height almost to its rim, where its cover faded and
      // cut them off: a top that fell 55 m within the last twentieth of a fair heap's radius, 107 m of a tower's, a
      // flat grey wall, "a heap sliced like a cake" in the owner's recording of build 1016; and a deck kept 0.39 of its
      // thickness at its rim (1 - 0.3 d^4): a disc with an upright edge, and where four or five did not overlap, the
      // gap between their arcs was a star with straight sides and sharp points, the owner's star-shaped hole in the
      // storm's deck (the investigators "speck" and "gravity and clouds", round 3). The seed map's pass only.)
      let rimH = sqrt(1.0 - smoothstep(mix(${knob('rimh', 0.55)}, ${knob('rimd', 0.5)}, s1.z), 1.0, d));
      let tp = mix(s0.w * dome, s0.w * (0.55 + 0.45 * min(dome * 1.4, 1.0)), s1.z) * rimH;
      let w = s1.x * (1.0 - smoothstep(mix(0.85, ${knob('rimw', 0.6)}, s1.z), 1.0, d)) * select(mix(1.0, 0.35 + 0.65 * smoothstep(0.05, 0.4, dome), s1.z), smoothstep(0.0, 0.05, dome), s1.z < 0.5);
      S = max(S, w); top = max(top, tp * smoothstep(0.0, 0.08, w));
      wsum += w; base += w * s1.y; flat += w * s1.z;
    }
  }
  let k = 1.0 / max(wsum, 1e-4);
  textureStore(oM, p, vec4f(S, base * k, top, flat * k));
}
`;

// The body, a quarter of it each frame (each cell every 4th frame, four steps at once, as the air box). Its rules, in
// order: the air carries it (only what moves unlike the drifting frame moves cells: the ground wind near the land, the
// powers' winds, whirls; rising over heat, in growing cloud, up a lift, over a mountainside; sinking where gravity is
// heavy); it keeps forming inside the weather's seeds and fades outside them (Dobashi's automaton as lukaciko/
// CloudRenderer has it, MIT: the idea only; here a relaxation toward the seed map's cloud); the air box's steam and
// smoke are taken in; the powers' lasting marks (the marks map: burnt, gathered) take cloud away and add it; heavy
// cloud rains out. Its light is carried from the copy before: from above by the three layers over each cell, toward
// the sun by one read 72 m that way, so it settles in about a second and the march takes no steps toward the sun.
// (8 bits a channel: each value is dithered before it is stored, so a slow change still happens on the whole.)
export const CLOUD_BODY = /* wgsl */`
${SIM_COMMON}
${CP_STRUCT}
${VOL_COMMON}
@group(1) @binding(0) var tV : texture_3d<f32>;
@group(1) @binding(1) var tM : texture_2d<f32>;
@group(1) @binding(2) var tC : texture_3d<f32>;
@group(1) @binding(3) var tH : texture_2d<f32>;
@group(1) @binding(4) var tWind : texture_2d<f32>;
@group(1) @binding(5) var tGrav : texture_2d<f32>;
@group(1) @binding(6) var tEdit : texture_2d<f32>;
@group(1) @binding(7) var tShape : texture_3d<f32>;
@group(1) @binding(8) var tAtlas : texture_3d<f32>;
@group(1) @binding(9) var sLin : sampler;
@group(1) @binding(10) var sRep : sampler;
@group(1) @binding(11) var oV : texture_storage_3d<rgba8unorm, write>;
@group(1) @binding(12) var<storage, read_write> CP : CloudP;
@group(1) @binding(13) var<storage, read_write> seeds : array<vec4f>;
@group(1) @binding(14) var<storage, read> windCfd : array<u32>; // Colab AAA 4x512^2 3D Multi-Altitude Terrain CFD Wind
const SG_B = ${SEED_GRID}; const SC_B = ${SEED_CELL}.0; const SP = ${SEED_PERIOD}.0;
fn cfdLayerAt(layer : u32, worldXZ : vec2f, worldSize : f32) -> vec4f {
  let g = fract(worldXZ / worldSize) * 512.0 - 0.5; let fl = floor(g); let i = vec2i(fl); let f = g - fl;
  let x0 = u32(i.x & 511); let x1 = (x0 + 1u) & 511u;
  let y0 = u32(i.y & 511); let y1 = (y0 + 1u) & 511u;
  let base = layer * 262144u;
  let c00 = unpack4x8unorm(windCfd[base + (y0 << 9u) + x0]);
  let c10 = unpack4x8unorm(windCfd[base + (y0 << 9u) + x1]);
  let c01 = unpack4x8unorm(windCfd[base + (y1 << 9u) + x0]);
  let c11 = unpack4x8unorm(windCfd[base + (y1 << 9u) + x1]);
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}
fn ldV(p : vec3i) -> vec4f { if (p.z >= i32(VOL_L)) { return vec4f(0.0); } return textureLoad(tV, p, 0); }
// The clouds feel a power's wind, whirl and bent time over the power's own circle, as the clouds' bodies do (REACH in
// gpu/cloudbodies.js): a driven wind over 1.2 times its area (all of it within 0.4 of that), a whirl strong enough
// to reach the clouds over 1.4 times its area and 30 m more, bent time over its area and 30 m more; at least 40 m
// each. (Until build 948 they were the old clouds' reaches, a driven wind at least 600 m round, a whirl 900 m, bent
// time 320 m and six times its area: a power the size of a field moved the sky over the whole view. The owner on
// build 946: the clouds should react "where they only need to be".)
fn cloudPush(d : f32, r : f32) -> f32 { return 1.0 - smoothstep(0.4, 1.0, d / max(r * 1.2, 40.0)); }
fn cloudTimeAt(q : vec2f) -> vec2f {
  var o = vec2f(1.0, 0.0);
  if (U.more.x <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    // (a half-plane time brush, the Sword's Time Cut, has its way in d.xy: not a bubble, the clouds keep their clock)
    if (b.p.w != 16.0 || b.d.z <= 0.0 || b.d.x != 0.0 || b.d.y != 0.0) { continue; }
    let f = 1.0 - smoothstep(0.35, 1.0, distance(q, b.p.xy) / min(max(b.p.z + 30.0, 40.0), 1500.0));
    if (f <= 0.0) { continue; }
    if (b.d.w < 0.5 || b.d.w > 2.5) { o.x *= 1.0 - min(b.d.z, 0.99) * f; }      // slowed, or stopped
    // hurried: no more than the ground's (RUSH.sim). Uncapped until build 948, so a fast forward held on (to x512)
    // ran the cells over it 512 times as fast: each round dragged cloud in from hundreds of metres off, and the clouds
    // came out torn into holes and specks that took a minute or more to heal (the owner's pictures of build 946, Time
    // in hand: "the clouds still look patchy")
    else if (b.d.w < 1.5) { o.x = max(o.x, 1.0 + min(b.d.z, ${RUSH.sim - 1}.0) * f); }
    else { o.y = max(o.y, min(b.d.z, 1.0) * f); }                              // rewound
  }
  return o;
}
// (the whirl's turning beyond its own area, where whirlAt gives nothing: only a whirl big and fast enough)
fn cloudWhirl(q : vec2f) -> vec2f {
  var v = vec2f(0.0);
  if (U.extra[3].y <= 0.0) { return v; }
  for (var i = 0; i < 4; i++) {
    let w = U.whirls[i];
    if (w.w <= 0.0) { continue; }
    let k = clamp((w.w * w.z - 400.0) / 2500.0, 0.0, 1.0);
    if (k < 0.01) { continue; }
    let d = distance(q, w.xy);
    v += oneWhirl(q, w.xy, clamp(w.z * 1.4 + 30.0, 40.0, 900.0), w.w * k, 1.0).xy * (1.0 - areaOf(d, w.z));
  }
  return v;
}
fn hashC(p : vec3i, n : u32) -> f32 {
  var h = (u32(p.x) * 73856093u) ^ (u32(p.y) * 19349663u) ^ (u32(p.z) * 83492791u) ^ (n * 2654435761u);
  h = (h ^ (h >> 16u)) * 2246822519u; h = h ^ (h >> 13u);
  return f32(h & 0xffffu) / 65536.0;
}
// Two numbers 0..1 that change smoothly from spot to spot (q: lattice cells; x and z repeat every 96 cells, which with
// cells of 224 m is the seeds' period), for the lumps of the heaps: worked out, not read, so the stage binds nothing new.
fn lumpMix(h0 : u32) -> vec2f {
  var h = (h0 ^ (h0 >> 16u)) * 2246822519u; h = (h ^ (h >> 13u)) * 3266489917u; h = h ^ (h >> 16u);
  return vec2f(f32(h & 0xffffu), f32(h >> 16u));
}
fn lumpAt(q : vec3f) -> vec2f {
  let fl = floor(q); let i = vec3i(fl); let f = q - fl; let u = f * f * (3.0 - 2.0 * f);
  // (the lattice cell's eight corners from six part sums, x and z wrapped once for both sides: a remainder a corner
  // and coordinate, 32 of them, was most of what the lumps cost the stage)
  let x0 = ((i.x % 96) + 96) % 96; let x1 = select(x0 + 1, 0, x0 == 95);
  let z0 = ((i.y % 96) + 96) % 96; let z1 = select(z0 + 1, 0, z0 == 95);
  let ax = u32(x0) * 73856093u; let bx = u32(x1) * 73856093u;
  let az = u32(z0) * 19349663u; let bz = u32(z1) * 19349663u;
  let ah = u32(i.z) * 83492791u; let bh = u32(i.z + 1) * 83492791u;
  let lo = mix(mix(lumpMix(ax ^ az ^ ah), lumpMix(bx ^ az ^ ah), u.x), mix(lumpMix(ax ^ bz ^ ah), lumpMix(bx ^ bz ^ ah), u.x), u.y);
  let hi = mix(mix(lumpMix(ax ^ az ^ bh), lumpMix(bx ^ az ^ bh), u.x), mix(lumpMix(ax ^ bz ^ bh), lumpMix(bx ^ bz ^ bh), u.x), u.y);
  return mix(lo, hi, u.z) / 65536.0;
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id : vec3u) {
  let quarter = (i32(U.b.w) + 7 - STAGE_PHASE) % 4;
  let cell = vec3i(id) + vec3i(0, quarter * (i32(VOL_N) / 4), 0);
  if (cell.x >= i32(VOL_N) || cell.y >= i32(VOL_N) || cell.z >= i32(VOL_L)) { return; }
  let y0 = CP.b.x; let ctr = CP.b.z;
  // where the cell is: the drifting frame's point it holds, put nearest the window's middle (window metres)
  let ax = (vec2f(cell.xy) + 0.5) * VOL_CELL;
  let rel = vec2f(wrapC(ax.x - CP.a.x - ctr, VOL_SPAN), wrapC(ax.y - CP.a.y - ctr, VOL_SPAN));
  let p = ctr + rel;
  let w = (f32(cell.z) + 0.5) / VOL_L;
  let y = volY(w, y0); let dz = volDz(w);
  let size = U.a.z * U.a.w;
  let uvm = p / size;
  let inMap = step(0.0, uvm.x) * step(uvm.x, 1.0) * step(0.0, uvm.y) * step(uvm.y, 1.0);
  let mc = clamp(vec2i(p / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1));
  // (outside the map the ground is not known: taken as the sea, so no cloud is cut away there by the map's edge)
  let ground = select(U.b.x, max(textureLoad(tH, mc, 0).r, U.b.x), inMap > 0.5);
  let hag = y - ground;
  let tm = cloudTimeAt(p); TS = tm.x;
  let dt = stepDt();
  // what the weather wants here
  // (the heaps are lumpy: each spot asks the seed map a little to one side, a different way from lump to lump (some
  // 220 m across, 150 m high, standing still in the drifting frame), so a seed's smooth dome comes out with bulges,
  // bays and overhangs, and its top is taller or lower from lump to lump. Without them a dense cloud is one smooth
  // mound. Faded out toward the rim of the box, where the cloud must be what the far sky draws from the same seeds.)
  // (Only between the layer's base and the tallest heap's top (CP.cutK[0].w), and inside the stretch of the box that
  // has lumps at all: elsewhere nothing is wanted whatever the lump, and the cell skips the sums. The seed map is
  // read once either way, at the spot the lump points to: a second read of it was the dearer half of the lumps.)
  var lump = vec2f(0.0);
  let offMid = max(abs(rel.x), abs(rel.y));
  if (offMid < 2500.0 && y > CP.cutK[0].z && y < CP.cutK[0].w) {
    lump = (lumpAt(vec3f((p + CP.a.zw) / 224.0, (y - CP.b.y) / 150.0)) - 0.5) * (1.0 - smoothstep(1700.0, 2500.0, offMid));
  }
  let m = textureSampleLevel(tM, sRep, (p + CP.a.zw + lump * ${LUMP_WARP}.0) / SP, 0.0);
  // the powers' marks: cloud burnt or cleared away, and cloud gathered (rising air: what stands heaps up taller, and
  // cloud grows where there was none, from the base up, taller the more)
  let ed = clamp(textureSampleLevel(tEdit, sRep, (p + CP.d.xy) / 32768.0, 0.0).xy * (1.0 - smoothstep(13000.0, 15500.0, length(p - U.cam.xz))), vec2f(0.0), vec2f(1.0));
  // how near the cell is to a storm's dark deck (the gathered mark round it, as wide as the storm stamps it: engine
  // _cloudEdits); the storm's thundercloud itself is drawn by the march (CB)
  var nearCb = 0.0;
  for (var i = 0; i < 3; i++) {
    let st = CP.cb[i];
    if (st.z <= 0.0) { continue; }
    let Rs = min(3000.0, 600.0 + st.z);
    nearCb = max(nearCb, 1.0 - smoothstep(Rs, Rs + 600.0, length(p - st.xy)));
  }
  let base = CP.b.y + m.y; let top = base + max(m.z, 220.0 * step(0.01, ed.y)) * (1.0 + clamp(${LUMP_TOP} * (lump.x - lump.y) * (1.0 - 0.6 * m.w), -0.3, 0.22)) + 620.0 * ed.y * (1.0 - ${CB.deck} * nearCb);
  // Real 3D volumetric cumulus sculpting:
  //   1) When Colab v3 8-archetype Moist-Air Hero Cloud Atlas (tAtlas: 256x64x128) is loaded, stamp each seed's
  //      real 3D fluid-simulated cloud shape directly into CV, dynamically morphing archetype (Humilis -> Mediocris
  //      -> Towering Congestus -> Stratocumulus Wisp -> Supercell Anvil) from live physics & aligning shear downwind!
  //   2) Sculpt upper shoulders & wind-driven edges with the 128^3 smooth cumulus billow volume (tShape) so every
  //      cloud is unique and blends seamlessly into the far sky beyond 2.1 km.
  let hasShape = f32(textureDimensions(tShape).x) > 2.0;
  let hasAtlas = textureDimensions(tAtlas).x >= 128u;
  let hn = clamp((y - base) / max(top - base, 40.0), 0.0, 1.0);
  var shS = vec4f(0.5);
  if (hasShape && offMid < 2750.0 && y > base - 30.0 && y < top + 90.0) {
    let qS = p + CP.a.zw;
    shS = textureSampleLevel(tShape, sRep, vec3f(qS.x, y * 1.15, qS.y) / 768.0, 0.0);
  }
  let shG = shS.gba * 2.0 - 1.0;
  let sW = select(0.0, smoothstep(0.14, 0.68, hn) * (1.0 - 0.65 * m.w) * (1.0 - smoothstep(1900.0, 2650.0, offMid)), hasShape);
  let shBillow = (shS.r - 0.45) * 2.0;
  // (a firm base and a rounded billowing top: small heaps keep solid cores while upper flanks billow in 3D)
  let tRaw = max(m.x, 0.95 * ed.y) * smoothstep(base - 8.0, base + 14.0, y) * (1.0 - smoothstep(top - 34.0, top + 10.0, y));
  var heroCore = 0.5;
  var tBase = tRaw;
  if (hasAtlas && offMid < 2700.0 && y > CP.cutK[0].z - 20.0 && y < CP.cutK[0].w + 60.0 && (m.x > 0.004 || fract(CP.cutK[1].w) > 0.25)) {
    let aRaw = p + CP.a.zw;
    let aWrap = aRaw - SP * floor(aRaw / SP);
    let cG = vec2i(floor(aWrap / SC_B));
    let nB = i32(CP.cutK[1].w);
    let windLen = length(CP.c.yz);
    let windAng = select(0.0, atan2(CP.c.z, CP.c.y), windLen > 0.2);
    var heroT = 0.0;
    var hCoreAcc = 0.0;
    for (var n = 0; n < 9 + nB; n++) {
      var q = SG_B * SG_B + n - 9;
      if (n < 9) { q = ((cG.y + n / 3 - 1 + SG_B) % SG_B) * SG_B + ((cG.x + n % 3 - 1 + SG_B) % SG_B); }
      let s0 = seeds[q * 2]; let s1 = seeds[q * 2 + 1];      // x, z, r, h | s, base, flat, lump
      if (s1.x <= 0.005 || s0.z < 10.0 || s0.w < 12.0) { continue; }
      let baseS = CP.b.y + s1.y;
      let hS = max(s0.w, 30.0);
      if (y < baseS - 18.0 || y > baseS + hS * 1.15) { continue; }
      let d2 = vec2f(wrapC(aWrap.x - s0.x, SP), wrapC(aWrap.y - s0.y, SP));
      let rEff = max(s0.z, 20.0);
      let r2 = dot(d2, d2) / (rEff * rEff);
      if (r2 >= 1.15) { continue; }
      let altBit = select(0u, 1u, fract(s1.w * 7.31) > 0.5);
      let alt4 = u32(floor(fract(s1.w * 11.73) * 4.0)) & 3u;
      let isV4 = textureDimensions(tAtlas).z >= 200u;
      let aspect = hS / rEff;
      if (s1.z > 0.55 && s1.x <= 1.25 && !isV4) { continue; }
      var arch : u32 = altBit;
      var v0 = 0.13; var v1 = 0.56;
      if (isV4) {
        // Cloud v4 16-Archetype A100 Moist-Air Fluid Library (4x4 of 64^3):
        //   0..3: Cumulus Humilis | 4..7: Cumulus Mediocris | 8..11: Towering Congestus
        //   12..13: Sculpted Stratocumulus / Lenticular Banks | 14..15: Supercell Anvil Thunderheads
        if (s1.x > 1.25 || hS > 420.0) { arch = 14u + (alt4 & 1u); v0 = 0.08; v1 = 0.94; }      // (0.94 for 0.88: the anvil's overshooting dome, baked at y = 0.86 + ry, was cut off)
        else if (s1.z > 0.55) { arch = 12u + (alt4 & 1u); v0 = 0.10; v1 = 0.68; }
        else if (aspect > 1.12 || hS > 225.0) { arch = 8u + alt4; v0 = 0.08; v1 = 0.90; }
        else if (hS > 135.0) { arch = 4u + alt4; v0 = 0.09; v1 = 0.82; }
        else { arch = alt4; v0 = 0.10; v1 = 0.66; }
      } else {
        if (s1.x > 1.25 || hS > 420.0) { arch = 7u; v0 = 0.10; v1 = 0.82; }
        else if (aspect > 1.15 || hS > 210.0) { arch = 4u + altBit; v0 = 0.12; v1 = 0.86; }
        else if (hS > 125.0) { arch = 2u + altBit; v0 = 0.12; v1 = 0.74; }
      }
      let isAnvil = select(arch == 7u, arch >= 14u, isV4);
      // Align storm anvils & wind banks downwind; rotate fair cumulus freely for endless natural variety
      let ang = select(s1.w * 6.283185, windAng + (s1.w - 0.5) * 0.45, isAnvil || (isV4 && arch >= 12u));
      let ca = cos(ang); let sa = sin(ang);
      let qLoc = d2 / (rEff * 0.96);
      let flipX = select(1.0, -1.0, !isAnvil && fract(s1.w * 13.73) > 0.5);
      let rx = (qLoc.x * ca + qLoc.y * sa) * flipX;
      let rz = -qLoc.x * sa + qLoc.y * ca;
      if (max(abs(rx), abs(rz)) >= 0.96) { continue; }
      let hnS = (y - baseS) / hS;
      let zRows = select(2.0, 4.0, isV4);
      let uA = (f32(arch & 3u) + clamp(rx * 0.5 + 0.5, 0.025, 0.975)) * 0.25;
      let vA = clamp(mix(v0, v1, hnS), 0.015, 0.985);
      let wA = (f32(arch >> 2u) + clamp(rz * 0.5 + 0.5, 0.025, 0.975)) / zRows;
      let hv = textureSampleLevel(tAtlas, sLin, vec3f(uA, vA, wA), 0.0);
      let vCap = smoothstep(-0.08, 0.06, hnS) * (1.0 - smoothstep(0.94, 1.12, hnS));
      let hd = smoothstep(0.04, 0.54, hv.r) * 1.24 * s1.x * vCap;
      if (hd > heroT) { heroT = hd; hCoreAcc = hv.a; }
    }
    let heroFade = 1.0 - smoothstep(2050.0, 2700.0, offMid);
    // Let A100 3D fluid sculptures genuinely OWN the cloud silhouette (grounded flat base + overhanging convective
    // turrets & carved bays instead of burying them inside the generic analytic egg tRaw)!
    let floorAnchor = (1.0 - smoothstep(0.06, 0.26, hn)) * 0.72;
    let crownK = smoothstep(0.22, 0.62, hn) * (1.0 - 0.75 * m.w);
    let heroMerged = select(max(tRaw * floorAnchor, heroT), max(tRaw * mix(1.0, 0.65, crownK), heroT), m.w > 0.55);
    tBase = mix(tRaw, heroMerged, heroFade);
    heroCore = mix(0.5, max(hCoreAcc, 0.35 * smoothstep(0.2, 0.8, tRaw)), heroFade);
  }
  // Macro 3D billowing from 256^3->128^3 tShape so every cloud crown & flank is plush, sculpted, and seamless into far sky
  let billowScale = select(1.0, 0.78, hasAtlas);
  var t = max(tBase + sW * billowScale * (shBillow * 0.32 * smoothstep(0.08, 0.36, tBase) - max(-shBillow, 0.0) * 0.20 * smoothstep(0.15, 0.65, tBase)), 0.0) * (1.0 - ed.x);
  // what the air box holds: steam and cloud the land and the powers make, and smoke
  let bs = 2.0 * size;
  let c = textureSampleLevel(tC, sLin, vec3f((p.x + 0.5 * size) / bs, (p.y + 0.5 * size) / bs, y / 1920.0), 0.0);
  // the air: the ground wind near the land, the prevailing wind (stronger) higher up, the powers' winds and whirls;
  // the cells move by what differs from the drifting frame's own motion (CP.c.yz)
  let wnd = textureSampleLevel(tWind, sLin, uvm, 0.0);
  let gr = textureSampleLevel(tGrav, sLin, uvm, 0.0);
  // (while the powers move clouds about (gpu/cloudbodies.js: the half in CP.cutK[1].w), the circles round the clouds
  // that move (CP.qk, HOT): there the body follows the seed map fast, below)
  // (qp: those of them round a cloud a power pulls down, w 2: the floor comes down there, below; round one the wind,
  // heat or the flyer moves, w 1, it does not)
  var qk = 0.0; var qp = 0.0;
  if (fract(CP.cutK[1].w) > 0.25) {
    let sq = p + CP.a.zw;
    for (var i = 0; i < 2; i++) {
      let hc = CP.qk[i];
      if (hc.w <= 0.0) { continue; }
      let dq = vec2f(wrapC(sq.x - hc.x, SP), wrapC(sq.y - hc.y, SP));
      let qi = 1.0 - smoothstep(hc.z, hc.z + 200.0, length(dq));
      qk = max(qk, qi); qp = max(qp, qi * step(1.5, hc.w));
    }
  }
  // No cloud under FLOOR m over the ground right under it (the owner on build 950: "some of the clouds are way too low
  // make them be above 80 meters unless I pull the clouds down"): a dune's crest or a rim under a cloud whose base
  // follows the land's mean dents its base, it does not stand in it. A power pulling clouds down (heavier gravity, a
  // Slam, a Crush, a whirl's rope, the Gather: the clouds it pulls down, CP.qk w 2) brings them down to FLOOR -
  // FLOOR_PULLED.
  let pulled = max(clamp((gr.x - 1.0) * 20.0, 0.0, 1.0), qp);
  // (counted at the cell's bottom, half a layer under its middle: the layers there are 30 to 35 m apart and the march
  // reads between them, so a cell held clear by its middle still showed cloud down to 63 m over the ground)
  let fl = ground + ${FLOOR}.0 - ${FLOOR_PULLED}.0 * pulled;
  let flK = smoothstep(fl - 5.0, fl + 15.0, y - 0.5 * dz);
  t *= flK;
  // (how high "aloft" starts follows the layer's base: with the base 100 m up (70 until build 950), cloud from the base upward rides the
  // frame. It was fixed at 150 to 900 m: all of a low cloud then rode the ground's wind against the frame and was
  // sampled afresh every round, which smeared it into a soft lens)
  let hb = max(CP.b.y - (CP.b.x + CP.cutK[1].z), 30.0);
  let aloft = smoothstep(0.35 * hb, 1.2 * hb, hag);
  // (aloft: the drifting frame's own motion + altitude wind shear so wispy outer mantles shear & billow while dense cores stay grounded)
  var horiz = mix(wnd.xy * inMap + U.wind.xy * (1.0 - inMap), CP.c.yz, aloft);
  let mantleK = 1.15 - 0.55 * heroCore;
  let shearH = smoothstep(0.16, 0.95, hn) * (1.0 - 0.6 * m.w) * mantleK;
  let curlV = vec2f(-shG.z, shG.x) * 3.0 * shearH * select(0.0, 1.0, hasShape);
  horiz += CP.c.yz * (0.16 * shearH * aloft) + curlV * aloft;
  let low = 1.0 - smoothstep(300.0, 1400.0, hag);
  // the powers' driven winds (not a storm's gusts, which blow for minutes under it: their spare slot is 1, see
  // Sim.writeUniforms); a power's wind carries and shears clouds with volumetric curl eddies
  var streamF = 0.0;
  if (U.extra[3].z > 0.0) {
    var S = vec2f(0.0); var F = 0.0;
    for (var i = 0; i < 4; i++) {
      let a = U.streams[i * 2]; let dw = U.streams[i * 2 + 1];
      if (a.w <= 0.0 || dw.z > 0.5) { continue; }
      let fa = cloudPush(distance(p, a.xy), a.z);
      S += dw.xy * a.w * fa; F += fa;
    }
    streamF = min(F, 1.0);
    if (F > 0.0) { horiz = mix(horiz, (S / F) * (1.0 + 2.0 * aloft) + curlV * 2.5, streamF * low); }
  }
  let wh = whirlAt(p, 1.0);
  horiz += (wh.xy + cloudWhirl(p)) * mix(0.5, 1.0, low) * (1.0 + 1.5 * aloft);
  // the black hole winds the clouds in, round and round, tighter near it
  let bh = U.extra[0];
  var holeK = 0.0;
  if (bh.w > 0.0) {
    let rr = p - bh.xy; let dd = length(rr); let R = ${HOLE_CLOUDS}.0;
    if (dd < R) {
      let fh = 1.0 - dd / R; let f2 = fh * fh * (3.0 - 2.0 * fh);
      let k = bh.w * smoothstep(0.0, 0.2, U.extra[1].z);
      let rn = rr / max(dd, 1.0);
      horiz += (vec2f(-rn.y, rn.x) * 18.0 - rn * 15.0) * f2 * k;
      holeK = k * (1.0 - smoothstep(120.0, 600.0, dd));
    }
  }
  let old = textureLoad(tV, cell, 0);
  let lifted = lightAt(p).x;
  // (the hot ground's updraft lifts cloud inside its heap and mushrooms outward into natural billowing cumulus crowns)
  let upK = 1.0 - smoothstep(top - 40.0, top + 60.0, y);
  let heatUp = max(wnd.w * inMap, 0.0);
  var rise = wnd.w * inMap * exp(-max(hag, 0.0) / 260.0) * upK + old.r * 2.0 * 1.5 * (1.0 - smoothstep(top - 150.0, top, y))
    - (gr.x - 1.0) * 3.4 * inMap + wh.z + lifted * 7.0 * exp(-max(hag, 0.0) / 1200.0)
    + shG.y * 1.1 * smoothstep(0.10, 0.80, hn) * (1.0 - smoothstep(0.82, 1.05, hn)) * select(0.0, 1.0, hasShape)
    + streamF * (shS.r - 0.40) * 5.0 * low;
  // Thermal anvil/cauliflower outward billowing over fire/heat so heated clouds mushroom naturally instead of forming poles
  if (heatUp > 0.5 && hasShape) {
    horiz += shG.xz * min(heatUp, 6.0) * 1.3 * smoothstep(0.45, 0.95, hn) * low;
  }
  // Real orographic mountain / dune lift: wind blowing up ridges lifts and condenses billowing cap clouds;
  // leeward downdrafts gently warm and dry cloud trails behind peaks.
  let hl = length(horiz);
  var orogDry = 0.0;
  if (inMap > 0.5 && hl > 0.5 && hag < 900.0) {
    let upc = clamp(vec2i((p - horiz / hl * 64.0) / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1));
    let orogSlope = clamp((ground - max(textureLoad(tH, upc, 0).r, U.b.x)) / 64.0, -0.5, 0.5);
    rise += hl * orogSlope * 1.65 * exp(-max(hag, 0.0) / 380.0);
    let orogCond = smoothstep(0.08, 0.36, orogSlope) * smoothstep(2.5, 12.0, hl) * 0.42 * smoothstep(75.0, 145.0, hag) * (1.0 - smoothstep(260.0, 480.0, hag)) * (0.45 + 0.55 * shS.r) * flK;
    t = max(t, min(t + orogCond, 1.15));
    orogDry = smoothstep(0.10, 0.38, -orogSlope) * smoothstep(3.0, 14.0, hl) * 0.12 * exp(-max(hag, 0.0) / 340.0);
  }
  // ---- Colab AAA 3D Multi-Altitude Navier-Stokes Terrain CFD Wind (Layers 1..3: real mountain-wave updrafts, lenticular cap condensation & leeward rain-shadow slots!)
  if (U.world.z > 0.0 && hag > 40.0 && hag < 1200.0 && arrayLength(&windCfd) >= 1048576u) {
    let wXZ = p + U.world.xy;
    let cfLo = cfdLayerAt(select(1u, 2u, hag > 250.0), wXZ, U.world.z);
    let cfHi = cfdLayerAt(select(2u, 3u, hag > 250.0), wXZ, U.world.z);
    let lBlend = select(clamp((hag - 60.0) / 190.0, 0.0, 1.0), clamp((hag - 250.0) / 500.0, 0.0, 1.0), hag > 250.0);
    let cf = mix(cfLo, cfHi, lBlend);
    let cfdH = (cf.xy * 2.0 - 1.0) * 24.0;
    let cfdW = (cf.z * 2.0 - 1.0) * 10.0;
    let cfdK = (1.0 - smoothstep(500.0, 1150.0, hag));
    horiz += (cfdH - CP.c.yz) * 0.28 * cfdK;
    rise += cfdW * 1.10 * cfdK;
    let waveCond = smoothstep(0.85, 3.2, cfdW) * 0.48 * smoothstep(85.0, 180.0, hag) * (1.0 - smoothstep(380.0, 720.0, hag)) * (0.45 + 0.55 * shS.r) * flK;
    t = max(t, min(t + waveCond, 1.20));
    orogDry += smoothstep(0.95, 3.5, -cfdW) * 0.14 * cfdK;
  }
  // Flyer 3D volumetric wake: flying through a cloud parts and swirls vapor outward around your body!
  let eye = vec3f(U.cam.x, U.cam.y, U.cam.z);
  let toCell = vec3f(p.x, y, p.y) - eye;
  let dEye = length(toCell);
  if (CP.c.w > 0.5 && dEye < 140.0) {
    let wakeK = 1.0 - smoothstep(16.0, 135.0, dEye);
    let rHor = max(length(toCell.xz), 4.0);
    let outDir = toCell.xz / rHor;
    horiz += (outDir * 16.0 + vec2f(-outDir.y, outDir.x) * 9.0) * wakeK;
    rise += (toCell.y / max(dEye, 8.0)) * 7.0 * wakeK;
  }
  // (time rewound runs the air back)
  let back = select(1.0, -1.0, tm.y > 0.5);
  var mv = (horiz * TS * back - CP.c.yz) * baseDt();
  // (no cell takes its cloud from more than two cells off in one round: winds, a whirl and hurried time over each
  // other could add up to hundreds of metres, and cloud read from that far tears the body into specks)
  mv *= min(1.0, 2.0 * VOL_CELL / max(length(mv), 1e-3));
  // (and none from more than two layers over or under it: a power's updraft under hurried time carried cloud up or
  // down past the heaps' tops and bases in one round, a pole or a curtain)
  let bw = volW(y - clamp(rise * TS * back * baseDt(), -2.0 * dz, 2.0 * dz), y0);
  let a0 = textureSampleLevel(tV, sRep, vec3f((ax - mv) / VOL_SPAN, clamp(bw, 0.5 / VOL_L, 1.0 - 0.5 / VOL_L)), 0.0);
  var f = a0.r * 2.0;
  // a cell come in at the rim of the box (or after Reset, or at the start) takes what the weather wants at once;
  // near the rim it is drawn to it fast (so the far sky, worked out from the seeds alone, meets it without a seam)
  let rim = smoothstep(VOL_SPAN * 0.5 - 420.0, VOL_SPAN * 0.5 - 60.0, max(abs(rel.x), abs(rel.y)));
  // grows inside a seed (fast), fades outside it (slower; faster where the air is dry); rewound time heals
  let heal = 1.0 + 6.0 * tm.y;
  let adt = abs(dt);
  // (heavy cloud, a storm's or one the rain has soaked (cloudseeds.js SOAK), fills in within some seconds: the rain's
  // own mark did, and the soaked seeds took 18 s, too slow to see the water take hold where the owner pours it)
  // (3 s; 5 until build 981: the Gather's storm is dark within its first 2.5 s, cloudbodies.js HEAD.dark)
  var rate = select(1.0 - exp(-adt * heal / (40.0 + 30.0 * U.sky.y)), 1.0 - exp(-adt * heal / mix(18.0, 3.0, smoothstep(1.0, 1.4, t))), t > f);
  // (a power's mark bites within a second or two: the mark sets the target, so it still heals as slowly as it fades)
  rate = max(rate, min(ed.x + ed.y, 1.0) * (1.0 - exp(-adt / 1.5)));
  // (while the powers move clouds about (gpu/cloudbodies.js: the half in CP.cutK[1].w) the body follows the seed map
  // within a second: real cloud is where a pushed cloud is, and gone from where it was. Only round the clouds that
  // move (CP.qk, HOT): until build 950 it was everywhere in the box, and a power on one cloud, or the flyer touching
  // one, set every cloud in view relaxing to its seed's smooth shape: "they change shape by themselves")
  rate = max(rate, qk * (1.0 - exp(-adt / 0.6)));
  // (cloud under the floor, or carried under its heap's base (down a lee slope, by a power's wind), clears within
  // seconds, as sinking air warms and dries it: it faded over 40 to 70 s, a curtain reaching down to the ground)
  if (t < f) {
    let under = max(1.0 - flK, (1.0 - smoothstep(base - 25.0, base - 8.0, y)) * (1.0 - pulled));
    rate = max(rate, under * (1.0 - exp(-adt / 4.0)));
    // (and a turret the updraft over a fire has carried over its heap's top mixes with the dry air round it and is
    // gone within seconds: it lingered 40 to 70 s, a pole)
    let over = smoothstep(top + 20.0, top + 60.0, y) * smoothstep(0.5, 3.0, wnd.w * inMap);
    rate = max(rate, over * (1.0 - exp(-adt / 6.0)));
  }
  f += (t - f) * rate;
  // (cells the window's last move brought in hold what wrapped round from the far side: they take the target)
  let sh = CP.d.zw;
  let fresh = (sh.x > 0.0 && rel.x > VOL_SPAN * 0.5 - sh.x - VOL_CELL) || (sh.x < 0.0 && rel.x < -VOL_SPAN * 0.5 - sh.x + VOL_CELL)
           || (sh.y > 0.0 && rel.y > VOL_SPAN * 0.5 - sh.y - VOL_CELL) || (sh.y < 0.0 && rel.y < -VOL_SPAN * 0.5 - sh.y + VOL_CELL);
  f = mix(f, t, max(max(rim, CP.b.w), select(0.0, 1.0, fresh)));
  // the powers that take cloud away where they stand: heat and flame burn the column over them (strong heat all of
  // it), a wide freeze seeds it so it falls out, the black hole swallows what it winds in, the flyer parts it
  var sink = holeK * 2.5 + orogDry;
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.d.z <= 0.0) { continue; }
    let d = distance(p, b.p.xy);
    if (b.p.w == 2.0) {
      // (over the heat's own circle and 30 m more: three times it and at least 140 m until build 948)
      let k = areaOf(d, max(b.p.z + 30.0, 40.0)) * min(b.d.z / 60.0, 1.0) * select(1.0 - smoothstep(600.0, 1100.0, hag), 1.0, b.d.z > 200.0);
      sink += 1.6 * k;
    } else if (b.p.w == 5.0 && b.p.z >= 12.0) {
      sink += 0.5 * areaOf(d, b.p.z * 1.3) * min(b.d.z, 1.0) * step(CP.b.y - 40.0, y);
    }
  }
  // the Sword's cuts: a thin straight lane along each segment (as narrow as the body's cells let it be; the march
  // carves the exact slit while the cut lives)
  for (var k = 0; k < 2; k++) {
    let ck = CP.cutK[k];
    if (ck.y <= 0.0) { continue; }
    let a = CP.cut[k * 2].xy; let ab = CP.cut[k * 2 + 1].xy - a;
    let tt = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
    sink += ck.y * (1.0 - smoothstep(ck.x, ck.x + VOL_CELL * 0.6, distance(p, a + ab * tt)));
  }
  sink += 1.2 * (1.0 - smoothstep(20.0, 70.0, dEye)) * step(0.5, CP.c.w);
  f *= exp(-adt * sink);
  // the air box's steam and cloud: under the clouds' base what it holds beyond the weather's own (steam, fog, a lift's
  // cloud), above it that too, and no higher than a little over the heap standing there (its coarse cells condense at
  // their own heights)
  // (until build 950 the two were the wrong way round to what this said, since the body was first written: all of the
  // box's cloud above the base was taken. Rain over the whole map loads the box's air, 6 km square, with cloud up to
  // 1.4 km, and all of it stood in the sky: on the rig every column of the window cloudy from 220 m up to the volume's
  // top at 1.4 km, a flat slab with the box's straight square edge (the owner on build 950, "the whole sky is a square
  // of cloud"); and the steam over boiling water rose 1.1 to 1.7 km in 64 m cells, a pole a cell or two wide over the
  // lake ("not a direct line going up"). Now it joins the clouds standing there, denser where the water touches them,
  // or stands as a low puff where there is none.)
  // (the box's cloud is drawn, but casts no shade in the body's light: its shadow on the ground is the box's own (K.y,
  // which the ground's warming and drying read too), so it is not counted twice)
  // (Over a heap 30 m or more tall the box's cloud stops 15 m over its top: until build 981 it stood up to 120 m over
  // every column's top. Rain called over the Gather's young thunderhead loads the box with cloud from 350 m up
  // (wgsl/sim.js, the call band), which showed only over the head's highest columns, so it stood on the peak as a
  // narrow white spire, lit as thin fair cloud (the coordinator's gh-at11, gh-after1; the investigator "clouds", round
  // 2). Now the call's cloud shows only inside the head, as part of it, and over open sky the box's cloud stands as
  // before: up to 120 m over the base.)
  let fL = f;
  let cb = min(1.6 * c.y, 1.5);
  let hk = smoothstep(30.0, 80.0, m.z);
  f = max(f, max(cb - t - 0.3, 0.0) * select(1.0 - smoothstep(top + mix(20.0, -10.0, hk), top + mix(120.0, 15.0, hk), y), 1.0, y < CP.b.y));
  // heavy cloud rains out
  f -= max(f - 1.4, 0.0) * min(adt * 0.15, 1.0);
  var murk = clamp(c.z / 6.0, 0.0, 1.0);
  if (y < ground) { f = 0.0; murk = 0.0; }
  f = clamp(f, 0.0, 2.0);
  let fS = clamp(min(fL, f), 0.0, 2.0);
  // the light: from the copy before (the cell's own share from its cloud less the box's: fS)
  let sig = CP.c.x * ${LIGHT_THIN};
  let u1 = ldV(cell + vec3i(0, 0, 1)); let u2 = ldV(cell + vec3i(0, 0, 2)); let u3 = ldV(cell + vec3i(0, 0, 3));
  let dz1 = volDz(w + 1.0 / VOL_L); let dz2 = volDz(w + 2.0 / VOL_L); let dz3 = volDz(w + 3.0 / VOL_L);
  let odK = min(OD_MAX * u3.a + sig * 2.0 * (u1.r * dz1 + u2.r * dz2 + 0.5 * u3.r * dz3) + 0.5 * fS * sig * dz + 0.6 * sig * (murk * dz + u1.g * dz1 + u2.g * dz2), OD_MAX);
  let L = 72.0;
  let sd = U.sun.xyz;
  let sp = vec3f((ax + sd.xz * L) / VOL_SPAN, clamp(volW(y + sd.y * L, y0), 0.5 / VOL_L, 1.0 - 0.5 / VOL_L));
  let yS = y + sd.y * L;
  var odS = 0.0;
  let relS = rel + sd.xz * L;
  if (max(abs(relS.x), abs(relS.y)) < VOL_SPAN * 0.5 - VOL_CELL) {
    let s = select(textureSampleLevel(tV, sRep, sp, 0.0), vec4f(0.0), yS > y0 + VOL_H);
    odS = min(OD_MAX * s.b + 0.5 * (fS + 2.0 * s.r) * sig * L + 0.6 * murk * sig * L, OD_MAX);
  } else {
    // (the hop would leave the box, where the volume wraps round to its far side: the seed map's column there instead,
    // as the far sky lights it)
    let mS = textureSampleLevel(tM, sRep, (p + sd.xz * L + CP.a.zw) / SP, 0.0);
    let topS = CP.b.y + mS.y + mS.z;
    odS = min(sig * min(mS.x, 2.0) * max(topS - yS, 0.0) * 0.6 / max(sd.y, 0.2) + 0.5 * fS * sig * L, OD_MAX);
  }
  // (under the ground a cell carries the light of the cell over it: the shadow map, read at the band's floor, then gives
  // a slope higher than that floor the light at its own surface, not the light under the cloud lying below it)
  var oS = odS; var oK = odK;
  if (y < ground) { oS = OD_MAX * u1.b; oK = OD_MAX * u1.a; }
  let dith = (hashC(cell, u32(U.b.w)) - 0.5) / 255.0;
  let dith2 = (hashC(cell, u32(U.b.w) + 7919u) - 0.5) / 255.0;
  textureStore(oV, cell, vec4f(f * 0.5 + dith, murk, oS / OD_MAX + dith2, oK / OD_MAX - dith2));
}
`;

// The column map: where in each column of the body cloud can be, for the march's steps down from over the clouds
// (clouds.js, the band's loop in fs). The band the march steps through runs from the lowest base to the highest top anywhere in
// the box, and where the clouds follow the land (the snow world's: 300 m down its valleys, 150 m up its slopes) it is
// over 700 m tall, against heaps 60 to 130 m thick: a ray slanting down through it spent its few steps over 1.5 to 3 km
// of mostly clear air. Two small stages, each on the step the body's new copy is finished (its period and phase), so
// that the map's current copy is always the one made from the body's current copy, the one the march reads:
//   CC (VOL_N^2): for each column, the lowest and highest heights its cloud (water over COL_THR, under which the march
//      draws nothing; or murk over 0.004, as the march counts it) reaches, from the middle of the layer under its
//      lowest such cell to that of the layer over its highest (the march's reads are trilinear); x, y: over the
//      volume's floor, a share of VOL_H, rounded outward; none: x 1, y 0. 32 loads a column, 16384 columns.
//   CK (COL_N^2): for each block of COL_B x COL_B columns (192 m), the lowest and highest of its columns and of the
//      COL_DIL columns round them (xy; 8 x 8 columns: a read at any spot of the block holds all the cloud within 96 m
//      of it), and of the COL_WIDE columns round them (zw; 14 x 14: within 240 m, for the march's segments longer
//      than a block, a ray running more than 2.3 km through the band). 196 loads a block, 1024 blocks.
// Both in the body's own drifting frame and wrapping as it does, so the drift (R.vol.xy) needs nothing. (Some 0.7
// million loads of 4 bytes, once in 4 frames; ?cl_colmap=0 turns the march's use of it off, the stages still run.)
export const COL_N = 32, COL_B = VOL_N / COL_N;
const COL_THR = knob('colthr', 0.1), COL_DIL = Math.round(+knob('coldil', 2)), COL_WIDE = Math.max(Math.round(+knob('colwide', 5)), COL_DIL);
export const CLOUD_COLS = /* wgsl */`
${VOL_COMMON}
@group(1) @binding(0) var tV : texture_3d<f32>;
@group(1) @binding(1) var oC : texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let c = vec2i(id.xy);
  if (c.x >= i32(VOL_N) || c.y >= i32(VOL_N)) { return; }
  var lo = -1; var hi = -1;
  for (var k = 0; k < i32(VOL_L); k++) {
    let v = textureLoad(tV, vec3i(c, k), 0);
    if (v.r * 2.0 >= ${COL_THR} || v.g >= 0.004) { if (lo < 0) { lo = k; } hi = k; }
  }
  var o = vec4f(1.0, 0.0, 0.0, 0.0);
  if (lo >= 0) {
    let a = volY((f32(lo) - 0.5) / VOL_L, 0.0) / VOL_H; let b = volY((f32(hi) + 1.5) / VOL_L, 0.0) / VOL_H;
    o = vec4f(floor(clamp(a, 0.0, 1.0) * 255.0) / 255.0, ceil(clamp(b, 0.0, 1.0) * 255.0) / 255.0, 0.0, 0.0);
  }
  textureStore(oC, c, o);
}
`;
export const CLOUD_BLOCKS = /* wgsl */`
@group(1) @binding(0) var tC : texture_2d<f32>;
@group(1) @binding(1) var oK : texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let b = vec2i(id.xy);
  if (b.x >= ${COL_N} || b.y >= ${COL_N}) { return; }
  var lo = 1.0; var hi = 0.0; var lo2 = 1.0; var hi2 = 0.0;
  let c0 = b * ${COL_B} - vec2i(${COL_WIDE});
  for (var j = 0; j < ${COL_B + 2 * COL_WIDE}; j++) {
    for (var i = 0; i < ${COL_B + 2 * COL_WIDE}; i++) {
      let c = textureLoad(tC, (c0 + vec2i(i, j)) & vec2i(${VOL_N - 1}), 0);
      if (c.x < c.y) {
        lo2 = min(lo2, c.x); hi2 = max(hi2, c.y);
        if (min(i, j) >= ${COL_WIDE - COL_DIL} && max(i, j) < ${COL_B + COL_WIDE + COL_DIL}) { lo = min(lo, c.x); hi = max(hi, c.y); }
      }
    }
  }
  textureStore(oK, b, vec4f(lo, hi, lo2, hi2));
}
`;
