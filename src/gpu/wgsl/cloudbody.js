import { SIM_COMMON } from './sim.js';
// The cloud body: the clouds the player sees ARE this volume (round 5, clouds-new; notes/clouds-new.md).
//
// CV, the volume: rgba8unorm 3D, VOL_N x VOL_N x VOL_L cells of VOL_CELL m across (6144 m: the air box's span), laid
// in a frame that DRIFTS with the wind aloft (engine.cloudDrift) and WRAPS: cell i holds the drifting-frame point
// a = (i + 0.5) VOL_CELL (mod VOL_SPAN), a = world - drift. So the mean wind carries the clouds for nothing (no
// resampling, no smearing), and a move of the window copies nothing: the cells that come in at the rim of the box
// round the window are worked out afresh. Layers are not even: y = Y0 + VOL_H (0.3 w + 0.7 w^2), w = (k + 0.5) / VOL_L,
// 15 m thick at the floor (fog, valleys), ~40 m at the clouds' base, 85 m at the lid; Y0 = the clouds' ground less
// VOL_UNDER (it follows the clouds' ground, see cloudground.js).
//   r  cloud water / 2 (0..2: 1 is full cloud, over 1 heavy)      g  murk: smoke (and later rain) 0..1
//   b  optical depth toward the sun / OD_MAX                       a  optical depth straight up / OD_MAX
// (optical depth, not light: it filters linearly; after pmndrs/clouds' light grid, MIT: the idea only.)
// CM, the seed map: rgba16float 2D, SEEDMAP_N^2 texels over the seeds' period (src/gpu/cloudseeds.js), in the same
// drifting frame: x how much cloud the weather wants over the spot (0..2), y the base there (m against the layer's
// base), z how high it grows (m over that base), w flat 0 heap .. 1 deck.
// CP, the clouds' own numbers (a storage buffer the engine writes each frame), 4 vec4:
//   a  offV x, z: (window's corner - drift) mod VOL_SPAN; offM x, z: the same mod the seeds' period
//   b  Y0 (m), the layer's base (m), the middle of the box (window m: the window's middle), 1 to set every cell afresh
//   c  extinction per metre of full cloud, -, -, -
//   d  spare
export const VOL_N = 128, VOL_L = 32, VOL_CELL = 48, VOL_SPAN = VOL_N * VOL_CELL, VOL_H = 1600, VOL_UNDER = 120;
export const SEEDMAP_N = 256, OD_MAX = 8, CP_FLOATS = 16;
// The one figure that raises or lowers the whole cloud layer: the base over the clouds' ground (m).
export const CLOUD_BASE = 190;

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
`;

const CP_STRUCT = /* wgsl */`
struct CloudP { a : vec4f, b : vec4f, c : vec4f, d : vec4f }
`;

// The seed map, worked out afresh every 4th frame from the seeds (9 round each texel).
export const CLOUD_SEEDS = /* wgsl */`
${SIM_COMMON}
${CP_STRUCT}
@group(1) @binding(0) var oM : texture_storage_2d<rgba16float, write>;
@group(1) @binding(1) var<storage, read_write> seeds : array<vec4f>;
@group(1) @binding(2) var<storage, read_write> CP : CloudP;
const SG = 32; const SC = 672.0; const SP = 21504.0;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let N = i32(textureDimensions(oM).x);
  let p = vec2i(id.xy);
  if (p.x >= N || p.y >= N) { return; }
  let a = (vec2f(p) + 0.5) * (SP / f32(N));
  let c = vec2i(floor(a / SC));
  var S = 0.0; var top = 0.0; var wsum = 0.0; var base = 0.0; var flat = 0.0;
  for (var dj = -1; dj <= 1; dj++) {
    for (var di = -1; di <= 1; di++) {
      let q = ((c.y + dj + SG) % SG) * SG + ((c.x + di + SG) % SG);
      let s0 = seeds[q * 2]; let s1 = seeds[q * 2 + 1];      // x, z, r, h | s, base, flat, lump
      let d2 = vec2f(s0.x - a.x - SP * floor((s0.x - a.x) / SP + 0.5), s0.y - a.y - SP * floor((s0.y - a.y) / SP + 0.5));
      let d = length(d2) / max(s0.z, 1.0);
      if (d >= 1.0 || s1.x <= 0.004) { continue; }
      // a heap is a cluster of domes over one flat base: a tall one in the middle and three lower shoulders round it
      // (placed and sized by the seed's own number), so its outline is lumpy; a deck the same thickness nearly to its
      // rim
      var dome = sqrt(max(1.0 - d * d * 2.0, 0.0));
      for (var k = 0; k < 3; k++) {
        let an = s1.w * 6.2832 + f32(k) * 2.0944 + 0.6 * sin(s1.w * 17.0 + f32(k) * 3.1);
        let hk = fract(s1.w * 7.31 + f32(k) * 0.37);
        let ck = vec2f(cos(an), sin(an)) * (0.42 + 0.12 * hk);
        let dk = length(d2 / max(s0.z, 1.0) + ck) / (0.5 + 0.12 * hk);
        dome = max(dome, (0.5 + 0.3 * hk) * sqrt(max(1.0 - dk * dk, 0.0)));
      }
      let tp = mix(s0.w * dome, s0.w * (1.0 - 0.3 * d * d * d * d), s1.z);
      let w = s1.x * (1.0 - smoothstep(mix(0.85, 0.85, s1.z), 1.0, d)) * select(1.0, smoothstep(0.0, 0.05, dome), s1.z < 0.5);
      S = max(S, w); top = max(top, tp * smoothstep(0.0, 0.08, w));
      wsum += w; base += w * s1.y; flat += w * s1.z;
    }
  }
  let k = 1.0 / max(wsum, 1e-4);
  textureStore(oM, p, vec4f(S, base * k, top, flat * k));
}
`;

// The body, a quarter of it each frame (each cell every 4th frame). Step 1 of clouds-new: the cloud is what the seeds
// want (and what the air box holds: steam, smoke), and its light is carried through the volume from the copy before:
// the optical depth straight up from the three layers above, and toward the sun from one read 72 m that way, so the
// light settles over some updates (about a second) and the march needs no steps toward the sun.
export const CLOUD_BODY = /* wgsl */`
${SIM_COMMON}
${CP_STRUCT}
${VOL_COMMON}
@group(1) @binding(0) var tV : texture_3d<f32>;
@group(1) @binding(1) var tM : texture_2d<f32>;
@group(1) @binding(2) var tC : texture_3d<f32>;
@group(1) @binding(3) var tH : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
@group(1) @binding(6) var oV : texture_storage_3d<rgba8unorm, write>;
@group(1) @binding(7) var<storage, read_write> CP : CloudP;
const SP = 21504.0;
fn ldV(p : vec3i) -> vec4f { if (p.z >= i32(VOL_L)) { return vec4f(0.0); } return textureLoad(tV, p, 0); }
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id : vec3u) {
  let quarter = (i32(U.b.w) + 7 - STAGE_PHASE) % 4;
  let cell = vec3i(id) + vec3i(0, quarter * (i32(VOL_N) / 4), 0);
  if (cell.x >= i32(VOL_N) || cell.y >= i32(VOL_N) || cell.z >= i32(VOL_L)) { return; }
  let y0 = CP.b.x; let ctr = CP.b.z;
  // where the cell is: the drifting frame's point it holds, put nearest the window's middle (window metres)
  let ax = (vec2f(cell.xy) + 0.5) * VOL_CELL;
  let p = vec2f(ctr + wrapC(ax.x - CP.a.x - ctr, VOL_SPAN), ctr + wrapC(ax.y - CP.a.y - ctr, VOL_SPAN));
  let w = (f32(cell.z) + 0.5) / VOL_L;
  let y = volY(w, y0); let dz = volDz(w);
  let size = U.a.z * U.a.w;
  let mc = clamp(vec2i(p / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1));
  let ground = max(textureLoad(tH, mc, 0).r, U.b.x);
  // what the weather wants here
  let m = textureSampleLevel(tM, sRep, (p + CP.a.zw) / SP, 0.0);
  let base = CP.b.y + m.y; let top = base + m.z;
  var t = m.x * smoothstep(base - 12.0, base + 22.0, y) * (1.0 - smoothstep(top - 45.0, top + 5.0, y));
  // what the air box holds: steam and cloud the land and the powers make, and smoke
  let bs = 2.0 * size;
  let c = textureSampleLevel(tC, sLin, vec3f((p.x + 0.5 * size) / bs, (p.y + 0.5 * size) / bs, y / 1920.0), 0.0);
  t = max(t, min(1.6 * c.y, 1.5));
  var murk = clamp(c.z / 6.0, 0.0, 1.0);
  if (y < ground) { t = 0.0; murk = 0.0; }
  let f = clamp(t, 0.0, 2.0);
  // the light: from the copy before
  let sig = CP.c.x;
  let u1 = ldV(cell + vec3i(0, 0, 1)); let u2 = ldV(cell + vec3i(0, 0, 2)); let u3 = ldV(cell + vec3i(0, 0, 3));
  let dz1 = volDz(w + 1.0 / VOL_L); let dz2 = volDz(w + 2.0 / VOL_L); let dz3 = volDz(w + 3.0 / VOL_L);
  let odK = min(OD_MAX * u3.a + sig * 2.0 * (u1.r * dz1 + u2.r * dz2 + u3.r * dz3) + 0.5 * f * sig * dz + 0.6 * murk * dz * sig, OD_MAX);
  let L = 72.0;
  let sd = U.sun.xyz;
  let sp = vec3f((ax + sd.xz * L) / VOL_SPAN, clamp(volW(y + sd.y * L, y0), 0.5 / VOL_L, 1.0 - 0.5 / VOL_L));
  let s = select(textureSampleLevel(tV, sRep, sp, 0.0), vec4f(0.0), y + sd.y * L > y0 + VOL_H);
  let odS = min(OD_MAX * s.b + 0.5 * (f + 2.0 * s.r) * sig * L + 0.6 * murk * sig * L, OD_MAX);
  textureStore(oV, cell, vec4f(f * 0.5, murk, odS / OD_MAX, odK / OD_MAX));
}
`;
