import { FRAME, SKY, CLOUD_DIP, CLOUD_STORM_DIP, CLOUD_HOLE_DIP, SHADOW_N } from './common.js';
import { VOL_COMMON, LIGHT_THIN, knob, CB, SEEDMAP_N, COL_N } from './cloudbody.js';
import { SHAPE_GRAD_GAIN, LUT_ODS_MAX, LUT_ODK_MAX } from '../cloudnoise.js';
import { FAR_MAP_N } from './cloudfar.js';
import { clearLight } from '../../core/mobile.js';
// (Monte Carlo multi-scattering LUT and pre-baked 3D billow gradients from cloudnoise.js / tools/colab/bake_clouds.ipynb;
// ?cl_lut=0 falls back to classic analytic shadeR, carving, and relief; ?cl_grad=0 falls back to 4-tap finite differences.)
const _clQ = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const _legacyShade = !!(_clQ && (_clQ.has('cl_up') || _clQ.has('cl_down') || _clQ.has('cl_downmin')));
const CLOUD_LUT = knob('lut', _legacyShade ? 0 : 1);
const BAKED_GRAD = knob('grad', 1);
// The clouds (clouds-new, notes/clouds-new.md): the cloud body, a simulated volume in the low sky (wgsl/cloudbody.js),
// marched along each line of sight at a quarter of the picture's size (VOL_MARCH, below), then settled over frames
// into a history at half its size (CLOUD_RESOLVE: each frame's march takes one of the four half-size pixels under each
// of its own, and starts at a different point along the ray, so the grain of a few steps averages away). Over them
// thin cirrus (highLayers). Everything drawn afterwards reads the result from the frame's bind group
// (see cloudsOver in common.js), and so does the sky.
//
// The frame's sky slots (F.sky, written by the engine):
//   0  the part of the cloud picture in use: scale x, y; largest uv x, y
//   1  the clouds' shadow map (layer 2 of the picture): its corner x, z (world m); uv per metre x, z
//   2  how far the clouds have drifted (world m, x, z); how much of the sky they cover 0..1; what kind 0 flat ..
//      0.5 heaped .. 1 towers
//   3  the floor of the band the clouds stand in + CLOUD_DIP (m: the readers take CLOUD_DIP off again, see
//      cloudShadow); how thick heaped cloud grows (m); - ; steps through the band
//   4  the storm's one tower: x, z (window m), radius (m), how far it has grown 0..1 (the readers dip the floor
//      under it)
// The clouds' own uniforms (the history's, shared by the march, the history and the shadow):
// prevViewProj, prevCU: last frame's camera and the part of its history in use; shift: the window's move since the
// last frame (x, z, m), how much of the new march to take at least, 1 if there is a history; size: the history's size
// (w, h), the march's (w, h); shadow: the shadow map's corner (world x, z), metres per texel, how brightly the land
// lights the clouds' undersides (the place's bounce); sub: which of the four
// half-size pixels the march took this frame (x, y), the half-size picture's size (w, h); slab: steps through the far
// sky, how solid a cloud stays round the eye (CLOUD_NEAR), the floor of the far sky's band (m), 1 if any bolt
// is in flight; drA, drB, drC: how far the clouds have drifted, reduced in turn by the tile of each noise that reads
// it (so that none jumps when the drift is wrapped): the fine noise (x, z); the altocumulus' weather (x, z) | its
// shape (x, z); the cirrus' weather (x, z) | the cirrus along and across the wind; picture pixels per half-size pixel
// (1, more where the clouds' picture is capped: RES_STEPS[2]), the top of the band the far sky's clouds stand in (m;
// its floor is slab.z: the band of every seed in the sky, where `band` is that of the clouds near the window); shd: the Sword's cuts' half widths and how open (below); vol, vol2,
// band, rain, cut: the cloud body's (below).
export const SHADOW_TEXEL = 90;      // the clouds' shadow map: metres a texel (its texels a side: SHADOW_N, common.js)
export { SHADOW_N };
export const SHADE_FLOOR = 0.34;                     // the share of the sun's light left under the thickest cloud
export const STORM_FLOOR = 0.06;                     // and under the thickest heavy cloud: a storm's (see volShadow)
export const EDIT_N = 512, EDIT_TEXEL = 64;          // the powers' marks on the clouds: texels a side, metres a texel
export const EDIT_STAMPS = 12, EDIT_FLOATS = 4 + EDIT_STAMPS * 8;   // (and the uniforms of the pass that paints them)
export const CLOUD_RU = /* wgsl */`
struct RU { prevViewProj : mat4x4f, prevCU : vec4f, shift : vec4f, size : vec4f, shadow : vec4f, sub : vec4f, slab : vec4f, drA : vec4f, drB : vec4f, drC : vec4f, shd : vec4f, vol : vec4f, vol2 : vec4f, band : vec4f, rain : array<vec4f, 4>, cut : array<vec4f, 2>, cb : array<vec4f, 3>, look : vec4f, hv : vec4f }
`;
export const CLOUD_RU_FLOATS = 112;
// (vol, vol2, band, rain: the cloud body's, see VOL_MARCH: offV x, z, Y0, extinction per metre | offM x, z, the layer's
// base, the box's middle (window m) | the band the clouds stand in: lowest base, highest top (m), sun's height factor,
// 1 while any rain falls | the storms' rain shafts: x, z (window m), radius (m), how hard 0..1 | the Sword's two cuts:
// x0, z0, x1, z1 (window m) each; their half widths and how open they are 0..1 in shd: hw0, open0, hw1, open1;
// cb: the storms' thunderclouds, as the cloud body has them (CloudP.cb in wgsl/cloudbody.js), for the far sky;
// look: the green of a big storm the rain has fed: its middle x, z (window m), its radius (m), how green 0..1;
// hv: x 1 while heavy cloud stands near the window, or did in the last 3 s (a seed or a body over 1: a storm's, a soaked
// or charged cloud's, the Gather's thunderhead; engine.js), 0 otherwise: the march reads a heavy column only then)

export const CLOUD_SAMPLE = /* wgsl */`
const BOX_TOP = 1920.0;
fn boxUVW(p : vec3f) -> vec3f { let bs = 2.0 * F.map.x; return vec3f((p.x + 0.5 * F.map.x) / bs, (p.z + 0.5 * F.map.x) / bs, p.y / BOX_TOP); }
`;

const MARCH_HELPERS = /* wgsl */`
// The state of a march: light added, how much shows through, where the cloud starts, its mean distance; and what
// stays the same all along the ray (worked out once: the sun's phase for the three orders of scattering and for
// smoke, how much the "powder" darkening counts, the sky's light at the tops and under the base). dyn: how much of
// what it found was lit by lightning (which changes from frame to frame: the history follows it faster).
struct Ray { o : vec3f, d : vec3f, C : vec3f, T : f32, d0 : f32, dsum : f32, wsum : f32, air : vec3f, cosT : f32, pix : f32,
  ph : vec3f, smokePh : f32, powderK : f32, ambTop : vec3f, ambLow : vec3f, ambSide : vec3f, dyn : f32, lutV : f32 }
fn hg4(c : f32, g : f32) -> f32 { let g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }   // (x 4 pi: 1 = the same every way)
fn sunPhase(c : f32, k : f32) -> f32 { return mix(hg4(c, -0.15 * k), hg4(c, 0.80 * k), 0.55); }
fn lum3(c : vec3f) -> f32 { return dot(c, vec3f(0.30, 0.59, 0.11)); }
`;
const HIGH_LAYERS = /* wgsl */`
// The high layer, far over the heaped clouds and laid behind everything else: cirrus in long soft streaks along the
// wind at 7 km (two reads, once per ray that reaches the sky), thicker in the cloudier weather systems, drifting
// faster than the clouds below (each read moved by the drift reduced by its own tile, R.drB, R.drC, so that none jumps
// when the drift is wrapped). (Until build 875 there were altocumulus flocks at 3 km too, and the cirrus was finer:
// at the phone's size both came out as flecks, which the owner saw as crumbs in the blue. Now a soft veil or nothing.)
fn highLayers(r : ptr<function, Ray>) {
  let ro = (*r).o; let rd = (*r).d;
  if (rd.y <= 0.004) { return; }
  let H = F.sky[3].x + 6800.0;
  if (ro.y >= H) { return; }
  let t = (H - ro.y) / rd.y;
  if (t > 70000.0) { return; }
  let sunL = F.sunColor.rgb * F.sunColor.a;
  let wd = normalize(F.wind.xy + vec2f(1e-4, 0.0));
  let P = ro.xz + rd.xz * t + F.world.xy;
  // (read coarser than the picture could hold: streaks, no flecks; with Colab pack, preserve silky wind-sheared cirrus)
  let dN = f32(textureDimensions(tDetail).x);
  let lod = log2(max(t * (*r).pix / 48.0, 1.0)) + select(2.0 + log2(max(dN / 32.0, 1.0)), 1.1, ${CLOUD_LUT} > 0.5);
  let wm = textureSampleLevel(tWeather, sRep, (P - R.drB.zw) / (WTILE * 1.3) + vec2f(0.74, 1.22), 2.0 + lod * 0.5);
  let cov = clamp((wm.g - 0.38) * 1.6 + F.sky[2].z * 0.25${clearLight?' - .14 * clearDay()':''}, 0.0, 1.0);
  let along = dot(P, wd) - R.drC.x; let across = dot(P, vec2f(-wd.y, wd.x)) - R.drC.y;
  let n = textureSampleLevel(tDetail, sRep, vec3f(along / 16000.0, across / 3000.0, 0.3), lod);
  // (seen edge on near the horizon a thin sheet is all haze)
  let cVal = select(n.a * 0.65 + n.r * 0.35, n.a * 0.80 + n.r * 0.20, ${CLOUD_LUT} > 0.5);
  let a = smoothstep(1.0 - cov, 1.25, cVal) * select(0.4, 0.46, ${CLOUD_LUT} > 0.5) * smoothstep(0.004, 0.05, rd.y);
  if (a < 0.002) { return; }
  let L = sunL * (select(0.30, 0.35, ${CLOUD_LUT} > 0.5) + select(0.55, 0.65, ${CLOUD_LUT} > 0.5) * hg4((*r).cosT, select(0.40, 0.50, ${CLOUD_LUT} > 0.5))) * 0.6 + (*r).ambTop * 0.9;
  let amt = max(airAmt(H, t), 1.0 - exp(-pow(t / 50000.0, 1.5)));
  let dA = (*r).T * a;
  (*r).C += dA * mix(L, (*r).air, amt);
  if ((*r).d0 < 0.0) { (*r).d0 = t; }
  // Do not let 7 km high cirrus pull a thick low cloud's mean depth (dsum) kilometres away from the low cloud!
  if ((*r).wsum < 0.30) { (*r).dsum += t * dA; (*r).wsum += dA; }
  (*r).T *= 1.0 - a;
}

`;

// Settles each frame's march into the history, at half the size of the main picture: what was there, moved to where
// it is seen now (by the camera's last matrix and the window's last place in the world), held within what the new
// march finds around the pixel, and blended with it. Each frame's march goes through one of the four half-size
// pixels in each of its own, another each frame; every pixel takes the march read under a small blur at its own
// place (see `cur`), a tenth of it once its history is full. Each pixel counts the frames it holds (layer 1 .w, up
// to 16): a pixel with few takes a new one at 1/(n+1), so that after a turn or a jump the clouds are settled in a
// few frames, not thirty. Cloud lit by lightning (layer 1 .z, from the march) follows
// the march faster, so that a flash lights all four pixels of a block together, not one in four (a checker). Also: the clouds' shadow on the land, made fresh
// each frame in layer 2.
// The history's guards against grain (the owner, build 916: a gathered cloud overhead "still looks static", its
// underside speckled a march pixel across): where the history counts for little (a gathered cloud, which moves on its
// own; a fast turn; a fresh view), the new march is read under a wider blur, up to two march pixels (GRAIN: 0 none, 1
// all of it where the march is taken at a half or more); a gathered cloud's history takes the new march at DYN_K at
// least (0.35 until build 920). ?cl_kmin=k: the march taken at k at least everywhere, to see the worst of the grain.
const GRAIN = knob('grain', 1), DYN_K = knob('dyn', 0.2), K_MIN = knob('kmin', 0), SPK = knob('spk', 1);
// How much more of the new march a pixel takes while the view moves across it: MOV a half-size pixel moved, MOV_MAX at
// most (0.02 and 0.4 until build 1016: a turn of 20 or more half-size pixels a frame, which the owner's turns are,
// took half of every new march, so the picture WAS the raw march, two frames' mean; its dither changes every frame,
// so it was not averaged at all: the dense dark dots over the sunlit faces, the grain on the grey bellies and the
// crumbly rims of the owner's recordings of build 1016 ("the clouds are still patchy abd static like"), which calmed
// the moment he stopped. A turn of the camera is reprojected exactly (prevViewProj, the Catmull-Rom read below) and
// the box of the nine samples round the pixel keeps a ghost from trailing, so the motion share bought nothing but the
// grain. Now a 25 px turn takes 0.08 more than a pixel held still, 0.14 in all once its history is full (1/17 + 0.08):
// about a seven-frame mean (0.18 and five frames, said here until the review: the cap was missed). The investigator
// "gravity and clouds", round 3, on the rig: the same views held still with ?cl_kmin=0.5 showed exactly the moving
// look.) And how far past the box's
// span the history may lie, still (PAD) and while the view moves (PAD_MV; the same in the game, see the box below).
const MOV = knob('mov', 0.004), MOV_MAX = knob('movmax', 0.08), PAD = knob('pad', 0.2), PAD_MV = knob('padmv', 0.2);
// The history's box from the spread of this frame's samples round the pixel, under the same blur as the light it
// takes, VBOX_G spreads each way (?cl_vbox=1; see the box below). OFF in the game: tried on the rig this round, it took
// most of the squares out of the Gather's growing storm at 400 m (dots 3.5% to 3.0%, the squares along its top gone
// by eye) but put grain back on a still fair heap seen from under it (dots 0.4% to 0.7%, spread 1.71 to 2.09, the
// same at 1.5 and 2.5 spreads): a few samples' spread is narrower than their range, and the history is held tighter.
const VBOX = knob('vbox', 0), VBOX_G = knob('vboxg', 1.5);
// Last frame's clouds read sharp (a Catmull-Rom spline, below): ?cl_histcr=0 for one plain read, to compare.
const HIST_CR = knob('histcr', 1);
// The history's distances (layer 1: where each pixel's cloud starts and where its mass lies, times the share it hides)
// kept in step with the share itself (?cl_dfix=0: as until build 1116). The light and the share are held in the box
// of this frame's samples, so they follow a cloud that comes to cover a pixel at once; the distances were not, and
// were blended as they stood, at a twentieth a frame once a pixel's history is full. A pixel that had held far cloud
// (or the far side of a gap) and now holds a near heap showed the heap, solid, with a distance still some hundreds of
// metres to kilometres too far for a second or so: every tree and house nearer than that was drawn in front of the
// cloud that hides it. And the two layers did not agree even on a still view: the share came from one blur of the
// march, the distances from another, and their quotient (what the readers take: cloudsBetween) was off along every
// rim. Now the march hands on the share its distances are multiplied by (its layer 1 .w), the history's distance is
// taken apart from the share it was stored with, held in the box of this frame's distances round the pixel as the
// light is in its own, blended, and stored times the share the history ends up with: the readers' quotient is the
// blended distance itself. No read more.
const DFIX = knob('dfix', 1);
export const CLOUD_RESOLVE = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tMarch : texture_2d_array<f32>;
${CLOUD_RU}
@group(1) @binding(1) var<uniform> R : RU;
// (the line of sight through each pixel: the two points it passes, before the divide, which are linear across the
// picture, so they are worked out at the corners and divided per pixel)
struct SOut { @builtin(position) pos : vec4f, @location(0) a : vec4f, @location(1) b : vec4f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), F.invViewProj * vec4f(p, 1.0, 1.0), F.invViewProj * vec4f(p, 0.25, 1.0));
}
struct ROut { @location(0) light : vec4f, @location(1) depth : vec4f }
@fragment fn fs(v : SOut) -> ROut {
  let hp = vec2i(v.pos.xy);
  let mx = vec2i(R.size.zw) - 1;
  // the march's four nearest samples round this pixel (they stand at 2 q + sub + 0.5 in half-size pixels: f is the
  // pixel's place among them)
  let f = (vec2f(hp) - R.sub.xy) * 0.5;
  let q0 = vec2i(floor(f)); let w = f - floor(f);
  var a00 = textureLoad(tMarch, clamp(q0, vec2i(0), mx), 0, 0);
  var a10 = textureLoad(tMarch, clamp(q0 + vec2i(1, 0), vec2i(0), mx), 0, 0);
  var a01 = textureLoad(tMarch, clamp(q0 + vec2i(0, 1), vec2i(0), mx), 0, 0);
  var a11 = textureLoad(tMarch, clamp(q0 + vec2i(1, 1), vec2i(0), mx), 0, 0);
  var o : ROut;
  let msz = vec2f(textureDimensions(tMarch).xy);
  // the ring beyond the four nearest samples on the side the pixel is nearer to: nine samples in all, three by three
  let qo = q0 + vec2i(select(-1, 2, w.x >= 0.5), select(-1, 2, w.y >= 0.5));
  var b0 = textureLoad(tMarch, clamp(vec2i(qo.x, q0.y), vec2i(0), mx), 0, 0);
  var b1 = textureLoad(tMarch, clamp(vec2i(qo.x, q0.y + 1), vec2i(0), mx), 0, 0);
  var b2 = textureLoad(tMarch, clamp(vec2i(q0.x, qo.y), vec2i(0), mx), 0, 0);
  var b3 = textureLoad(tMarch, clamp(vec2i(q0.x + 1, qo.y), vec2i(0), mx), 0, 0);
  var b4 = textureLoad(tMarch, clamp(qo, vec2i(0), mx), 0, 0);
  // (a lone sample far brighter or darker than all eight round it is the march's grain, not the cloud: a ray that
  // happened to start in a gap, or deep in a fold, and lit or shaded alone. Each of the nine is held between the
  // second least and the second greatest of them, so a single one out of line comes back in line and an edge, made of
  // several samples on each side, is not touched. The owner's "static", build 916: white and dark specks a march
  // pixel across over a cloud's body, which no blur takes out. ?cl_spk=0: without.)
  if (${SPK} > 0.5) {
    var hi1 = max(a00, a10); var hi2 = min(a00, a10); var lo1 = hi2; var lo2 = hi1;
    hi2 = max(hi2, min(hi1, a01)); hi1 = max(hi1, a01); lo2 = min(lo2, max(lo1, a01)); lo1 = min(lo1, a01);
    hi2 = max(hi2, min(hi1, a11)); hi1 = max(hi1, a11); lo2 = min(lo2, max(lo1, a11)); lo1 = min(lo1, a11);
    hi2 = max(hi2, min(hi1, b0)); hi1 = max(hi1, b0); lo2 = min(lo2, max(lo1, b0)); lo1 = min(lo1, b0);
    hi2 = max(hi2, min(hi1, b1)); hi1 = max(hi1, b1); lo2 = min(lo2, max(lo1, b1)); lo1 = min(lo1, b1);
    hi2 = max(hi2, min(hi1, b2)); hi1 = max(hi1, b2); lo2 = min(lo2, max(lo1, b2)); lo1 = min(lo1, b2);
    hi2 = max(hi2, min(hi1, b3)); hi1 = max(hi1, b3); lo2 = min(lo2, max(lo1, b3)); lo1 = min(lo1, b3);
    hi2 = max(hi2, min(hi1, b4)); hi1 = max(hi1, b4); lo2 = min(lo2, max(lo1, b4)); lo1 = min(lo1, b4);
    a00 = clamp(a00, lo2, hi2);
    a10 = clamp(a10, lo2, hi2);
    a01 = clamp(a01, lo2, hi2);
    a11 = clamp(a11, lo2, hi2);
    b0 = clamp(b0, lo2, hi2);
    b1 = clamp(b1, lo2, hi2);
    b2 = clamp(b2, lo2, hi2);
    b3 = clamp(b3, lo2, hi2);
    b4 = clamp(b4, lo2, hi2);
  }
  // What this frame's march gives the pixel: the nine samples under a small blur (each way: a half for a sample within
  // half a march pixel, falling to nothing at one and a half), not the nearest four alone. A march of few steps is
  // grainy from one pixel to the next (each ray starts at another point of its first step), and the grain is all in
  // the finest pattern the march can hold, which this blur takes out; the history then has little left to settle, so
  // a turning or flying view is as smooth as a still one. The clouds come out a march pixel softer; the land's
  // outline against them stays sharp, since every point of the picture is laid in front of or behind the cloud by its
  // own distance (cloudsBetween).
  let wx = vec3f(min(0.5, 0.75 - 0.5 * w.x), min(0.5, 0.25 + 0.5 * w.x), 0.5 * abs(w.x - 0.5));
  let wy = vec3f(min(0.5, 0.75 - 0.5 * w.y), min(0.5, 0.25 + 0.5 * w.y), 0.5 * abs(w.y - 0.5));
  let cur = (a00 * wx.x + a10 * wx.y + b0 * wx.z) * wy.x + (a01 * wx.x + a11 * wx.y + b1 * wx.z) * wy.y + (b2 * wx.x + b3 * wx.y + b4 * wx.z) * wy.z;
  // (the distances under the same blur: four smooth reads half a march pixel to each side. The same sum from nine
  // plain reads at the light's nine places was tried and was dearer on the rig: the history's stage went from 0.34
  // to 0.39 of the body's.)
  let fc = f + 0.5; let cLo = vec2f(0.5); let cHi = R.size.zw - 0.5;
  let dq0 = textureSampleLevel(tMarch, sSkyPic, clamp(fc + vec2f(-0.5, -0.5), cLo, cHi) / msz, 1, 0.0);
  let dq1 = textureSampleLevel(tMarch, sSkyPic, clamp(fc + vec2f(0.5, -0.5), cLo, cHi) / msz, 1, 0.0);
  let dq2 = textureSampleLevel(tMarch, sSkyPic, clamp(fc + vec2f(-0.5, 0.5), cLo, cHi) / msz, 1, 0.0);
  let dq3 = textureSampleLevel(tMarch, sSkyPic, clamp(fc + vec2f(0.5, 0.5), cLo, cHi) / msz, 1, 0.0);
  let curD = 0.25 * (dq0 + dq1 + dq2 + dq3);
  // (this frame's distances themselves, km: x where the cloud starts, y where its mass lies; curD.w is the share they
  // were multiplied by, under the same blur. None where the march found no cloud round the pixel: 0 then, as the
  // sums themselves are there. A far distance for such a pixel was tried and flickered: times even a trace of share
  // it outweighed the heap's own distance in every sum the readers and the next frame take over its neighbours.)
  let cdOn = curD.w > 0.004;
  let cd = select(vec2f(0.0), curD.xy / max(curD.w, 1e-5), cdOn);
  // (the wider blur, for where the history can do little: a tent two march pixels out each way over the same nine)
  let ex = select(1.0 + w.x, 2.0 - w.x, w.x >= 0.5); let ey = select(1.0 + w.y, 2.0 - w.y, w.y >= 0.5);
  var vx = vec3f(2.0 - w.x, 1.0 + w.x, 2.0 - ex); vx = vx / (vx.x + vx.y + vx.z);
  var vy = vec3f(2.0 - w.y, 1.0 + w.y, 2.0 - ey); vy = vy / (vy.x + vy.y + vy.z);
  let wide = (a00 * vx.x + a10 * vx.y + b0 * vx.z) * vy.x + (a01 * vx.x + a11 * vx.y + b1 * vx.z) * vy.y + (b2 * vx.x + b3 * vx.y + b4 * vx.z) * vy.z;
  o.light = mix(cur, wide, ${GRAIN}); o.depth = vec4f(curD.xyz, 1.0);
  if (${DFIX} > 0.5) { o.depth = vec4f(cd * (1.0 - o.light.a), curD.z, 1.0); }
  // (no history yet: the march alone, under the same guards and blur. Until build 921 the first frame after a jump took
  // the four nearest samples as they were, specks and all, and they faded only as 1/n over the frames after)
  if (R.shift.w < 0.5) { return o; }
  // (the box the history is held in: the least and greatest of the nine march samples round the pixel, a plain box: a
  // rim's history does not collapse onto one frame's grain when its few nearest samples happen to agree)
  // (?cl_vbox=1, to try: the mean and the spread of the same samples under the blur the light takes (cur's weights,
  // which change smoothly from one half-size pixel to the next and give the ring nothing where the nine switch sides),
  // VBOX_G spreads each way. The least and greatest of the nine are the same for the two by two half-size pixels
  // between four march samples and jump at their edge: a history held in that box comes out in squares a march pixel
  // across wherever the picture changes under it, as the Gather's storm does while it grows, dark squares along its
  // top against the lit heap round it at 400 m (the rig, this round), and along the rims while the view moves. About
  // twenty operations a half-size pixel, no read; off, none.)
  var lo : vec4f; var hi : vec4f;
  if (${VBOX} > 0.5) {
    let m2 = (a00 * a00 * wx.x + a10 * a10 * wx.y + b0 * b0 * wx.z) * wy.x + (a01 * a01 * wx.x + a11 * a11 * wx.y + b1 * b1 * wx.z) * wy.y + (b2 * b2 * wx.x + b3 * b3 * wx.y + b4 * b4 * wx.z) * wy.z;
    let sd = sqrt(max(m2 - cur * cur, vec4f(0.0)));
    lo = cur - ${VBOX_G} * sd; hi = cur + ${VBOX_G} * sd;
  } else {
    lo = min(min(min(a00, a10), min(a01, a11)), min(min(b0, b1), min(min(b2, b3), b4)));
    hi = max(max(max(a00, a10), max(a01, a11)), max(max(b0, b1), max(max(b2, b3), b4)));
  }
  // where this pixel's cloud was seen last frame
  let ndc = vec2f((f32(hp.x) + 0.5) / R.sub.z * 2.0 - 1.0, 1.0 - (f32(hp.y) + 0.5) / R.sub.w * 2.0);
  let rd = normalize(v.b.xyz / v.b.w - v.a.xyz / v.a.w);
  let A = 1.0 - cur.a;
  let dist = select(select(30000.0, curD.y / A * 1000.0, A > 0.02), select(30000.0, cd.y * 1000.0, curD.w > 0.02), ${DFIX} > 0.5);
  let pw = F.cam.xyz + rd * dist + vec3f(R.shift.x, 0.0, R.shift.y);
  let clip = R.prevViewProj * vec4f(pw, 1.0);
  if (clip.w <= 0.0) { return o; }
  let pn = clip.xy / clip.w;
  let uv = vec2f(pn.x * 0.5 + 0.5, 0.5 - pn.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return o; }
  let huv = min(uv * R.prevCU.xy, R.prevCU.zw);
  // (last frame's clouds read sharp: a Catmull-Rom spline over four by four of its pixels, from five smooth reads (the
  // four corner ones left out, and the weights made to sum to one again). One plain read blurred the clouds a little
  // more every frame the view moved, and after a turn the near heaps were soft. Each read is kept within last frame's
  // part of the history, as the plain read was; the spline can overshoot its pixels a little, so the light is kept
  // from going below nothing and the share let through within 0..1, and the box below holds the rest. The march's
  // samples, their despeckle and their blurs are not touched. ?cl_histcr=0: one plain read.)
  // (hdUV, hA: where the history's distances are read and the share they are divided by. The distances are sums
  // times the share, and come apart rightly only from the share of the same texels under the same weights: the
  // spline's middle read, a twentieth of a pixel from huv at most, gives both. The spline's whole share and a plain
  // read of the distances, as first tried, were off by a quarter and more along a rim while the view moved.)
  var h0 : vec4f; var hdUV = huv; var hA = 0.0;
  if (${HIST_CR} > 0.5) {
    let hsz = vec2f(textureDimensions(tSkyPic).xy);
    let hx = huv * hsz; let t1 = floor(hx - 0.5) + 0.5; let g = hx - t1;
    let c0 = g * (-0.5 + g * (1.0 - 0.5 * g)); let c1 = 1.0 + g * g * (-2.5 + 1.5 * g);
    let c2 = g * (0.5 + g * (2.0 - 1.5 * g)); let c3 = g * g * (-0.5 + 0.5 * g);
    let c12 = c1 + c2;
    let p0 = clamp((t1 - 1.0) / hsz, vec2f(0.0), R.prevCU.zw);
    let p12 = clamp((t1 + c2 / c12) / hsz, vec2f(0.0), R.prevCU.zw);
    let p3 = clamp((t1 + 2.0) / hsz, vec2f(0.0), R.prevCU.zw);
    let k0 = c12.x * c0.y; let k1 = c0.x * c12.y; let k2 = c12.x * c12.y; let k3 = c3.x * c12.y; let k4 = c12.x * c3.y;
    let hm = textureSampleLevel(tSkyPic, sSkyPic, p12, 0, 0.0);
    if (${DFIX} > 0.5) { hdUV = p12; hA = 1.0 - hm.a; }
    let hc = (textureSampleLevel(tSkyPic, sSkyPic, vec2f(p12.x, p0.y), 0, 0.0) * k0
            + textureSampleLevel(tSkyPic, sSkyPic, vec2f(p0.x, p12.y), 0, 0.0) * k1
            + hm * k2
            + textureSampleLevel(tSkyPic, sSkyPic, vec2f(p3.x, p12.y), 0, 0.0) * k3
            + textureSampleLevel(tSkyPic, sSkyPic, vec2f(p12.x, p3.y), 0, 0.0) * k4) / (k0 + k1 + k2 + k3 + k4);
    h0 = vec4f(max(hc.rgb, vec3f(0.0)), clamp(hc.a, 0.0, 1.0));
  } else {
    h0 = textureSampleLevel(tSkyPic, sSkyPic, huv, 0, 0.0);
    hA = 1.0 - h0.a;
  }
  let hd = textureSampleLevel(tSkyPic, sSkyPic, hdUV, 1, 0.0);
  // (how far, in half-size pixels, this pixel's cloud moved across the picture since the last frame)
  let moved = length((uv - (ndc * vec2f(0.5, -0.5) + 0.5)) * R.sub.zw);
  // (the box is the same for the two by two half-size pixels between four march samples and jumps at their edge: a
  // history clamped to it comes out in squares a march pixel across, which while the view moves (the history outside
  // the box somewhere, always) showed as blocks along the rims. Room past the box's span: PAD, and PAD_MV while
  // moving, the same 0.2 in the game: more room while moving (?cl_padmv=0.5, tried on the rig this round) hung a row
  // of blocks from the rim instead.)
  let pad = (hi - lo) * mix(${PAD}, ${PAD_MV}, smoothstep(3.0, 12.0, moved)) + 0.004;
  let h = clamp(h0, lo - pad, hi + pad);
  // (the frames the history holds, up to 16: a pixel with few takes the new one at 1/(n+1), a plain mean, so that
  // after a turn or a jump the clouds are settled in a few frames)
  let n = hd.w;
  // (cloud lit by a bolt: the new march outright, while the flash lights it and the frame after, which the history's
  // own record of it (hd.z) catches. Until build 981 it took DYN_K of each new one, and the frame's alone: when the
  // light jumped, the history held in the box of the nine samples round it was a copy of the last frame squared off on
  // the half-size grid, and taken at a fifth it faded over several frames: big square blocks in the storm cloud the
  // moment a flash lit it, every 0.8 to 3 s in a storm (the coordinator's gh-at11; the investigator "clouds", round 2:
  // at the phone's pace they show one frame after a sheet flash, and are gone with the new march taken whole).)
  // (Only where the light has jumped against what the history held: on a storm's dark belly a bolt's faint light some
  // hundreds of metres off is a large share of the little light it has, and taking the new march whole there left the
  // whole storm in the march's raw grain while any bolt lived, dark squares speckled into its white (the rig, round 2:
  // the Gather's storm 1 s after letting go). The blurred new march against the history as read, before its box: a
  // few operations a pixel at half size.)
  // (The history's record of the bolt light (hd.z) fades by at least half each frame, so it catches the frame after
  // and no more: taken at the history's own share, a twentieth a frame where it had settled, it lingered for a second
  // after the bolt, and a cloud that thinned in that second came out in the march's squares (the rig, round 2: the
  // call's cloud 1 s after letting go of the Gather). One max.)
  let dyn = max(curD.z, hd.z);
  let lw = dot(wide.rgb, vec3f(0.30, 0.59, 0.11)); let lh = dot(h0.rgb, vec3f(0.30, 0.59, 0.11));
  let jump = smoothstep(0.15, 0.4, abs(lw - lh) / max(max(lw, lh), 0.03));
  // (moving fast across the picture, the history counts for a little less: MOV, above)
  let k = clamp(max(max(max(max(R.shift.z, 1.0 / (n + 1.0)), smoothstep(0.03, 0.25, dyn) * jump), ${DYN_K} * dyn) + min(moved * ${MOV}, ${MOV_MAX}), ${K_MIN}), 0.0, 1.0);
  let cm = mix(cur, wide, smoothstep(0.12, 0.5, k) * ${GRAIN});
  o.light = mix(h, cm, k);
  o.depth = vec4f(mix(hd.xyz, curD.xyz, vec3f(k, k, max(k, 0.5))), min(n + 1.0, 16.0));
  if (${DFIX} > 0.5) {
    // (the history's distances, km, taken apart from the share it holds (hA: of the very texels its distances were
    // read from, see hd); none where it held no cloud: then this frame's. Held within what this frame's four reads
    // find round the pixel, and a fifth of their span past it, as the light is; where this frame finds none, as they
    // were, at whatever share is left of them.)
    var hdd = select(cd, hd.xy / max(hA, 1e-4), hA > select(2e-4, 0.01, cdOn));
    var cdd = cd;
    if (cdOn) {
      var dLo = vec2f(1e9); var dHi = vec2f(0.0);
      if (dq0.w > 0.004) { let q = dq0.xy / dq0.w; dLo = min(dLo, q); dHi = max(dHi, q); }
      if (dq1.w > 0.004) { let q = dq1.xy / dq1.w; dLo = min(dLo, q); dHi = max(dHi, q); }
      if (dq2.w > 0.004) { let q = dq2.xy / dq2.w; dLo = min(dLo, q); dHi = max(dHi, q); }
      if (dq3.w > 0.004) { let q = dq3.xy / dq3.w; dLo = min(dLo, q); dHi = max(dHi, q); }
      dLo = min(dLo, cd); dHi = max(dHi, cd);
      let padD = (dHi - dLo) * 0.2 + 0.008;
      hdd = clamp(hdd, dLo - padD, dHi + padD);
    } else { cdd = hdd; }
    // (each by the share it comes with: the readers divide by the share the history now holds)
    o.depth = vec4f(hdd * ((1.0 - h.a) * (1.0 - k)) + cdd * ((1.0 - cm.a) * k), o.depth.z, o.depth.w);
  }
  return o;
}
`;

// The marks the powers leave on the clouds (after SunshineClouds2's effectors and painted mask, MIT, David House: the
// idea only, written anew here): a map one tile of the weather map across (EDIT_N texels of EDIT_TEXEL m), laid in
// world metres after the clouds' drift, so a mark drifts away with the clouds it was made in. x: how much of the cloud
// has been burnt or cleared away, y: how much cloud has been gathered (both 0..1). The engine paints it while it holds
// anything (every fourth frame while a power is at it, every two seconds while it only fades; see
// Engine._cloudEdits): each texel fades (EU.k: x the share kept, y a further amount taken, 1 and 0 but on the fading's
// own ticks: a mark at its fullest is down to a fifth five minutes after the power stops and gone in eight, so that
// a hole burnt overhead has the time to drift out where it is seen; z the number of stamps) and takes what the
// stamps add. A stamp (two vec4: x, z in the map's
// metres, radius m, - | burn, gather, heal this painting at its middle, -) is a power reaching the clouds over it:
// heat and flame burn, a crush (sinking air) clears, the black hole swallows; a lift and called rain gather cloud;
// time rewound heals. Gathering fills a burnt hole first, and burning takes gathered cloud first.
// Every texel is stored as a whole number of 2048ths, rounded down: exact in a 16-bit float, so the engine's own
// bound on the largest value in the map, put through the same steps, holds, and when that bound reaches 0 the map
// is known to be empty and the clouds go back to the shaders that do not read it. (So fading must not run on every
// painting: rounded down each time, a mark would lose a 2048th a painting however slowly it should fade.)
export const CLOUD_EDIT = /* wgsl */`
struct EU { k : vec4f, s : array<vec4f, ${EDIT_STAMPS * 2}> }
@group(0) @binding(0) var tOld : texture_2d<f32>;
@group(0) @binding(1) var<uniform> E : EU;
@vertex fn vs(@builtin(vertex_index) i : u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return vec4f(p, 0.0, 1.0);
}
// (a lumpy rim, the same for a texel whatever stamps it: value noise in cells of 1/78 and 1/192 of the map, which
// repeat with it; a stamp reaches 0.75 to 1.25 of its radius)
fn eHash(c : vec2f, k : f32) -> f32 {
  let m = vec2u(c - k * floor(c / k));
  var h = (m.x * 73856093u) ^ (m.y * 19349663u) ^ (u32(k) * 83492791u);
  h = (h ^ (h >> 16u)) * 2246822519u; h = h ^ (h >> 13u);
  return f32(h & 0xffffu) / 65535.0;
}
fn eNoise(x : vec2f, k : f32) -> f32 {
  let c = x * (k / ${EDIT_N * EDIT_TEXEL}.0); let i = floor(c); var f = c - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(eHash(i, k), eHash(i + vec2f(1.0, 0.0), k), f.x), mix(eHash(i + vec2f(0.0, 1.0), k), eHash(i + vec2f(1.0, 1.0), k), f.x), f.y);
}
@fragment fn fs(@builtin(position) pos : vec4f) -> @location(0) vec4f {
  let tx = vec2i(pos.xy);
  var e = max(textureLoad(tOld, tx, 0).xy * E.k.x - E.k.y, vec2f(0.0));
  let x = (vec2f(tx) + 0.5) * ${EDIT_TEXEL}.0;
  let n = i32(E.k.z);
  let lump = 0.75 + 0.5 * (eNoise(x, 78.0) * 0.65 + eNoise(x, 192.0) * 0.35);
  for (var i = 0; i < n; i++) {
    let a = E.s[i * 2]; let b = E.s[i * 2 + 1];
    var d = x - a.xy; d -= ${EDIT_N * EDIT_TEXEL}.0 * round(d / ${EDIT_N * EDIT_TEXEL}.0);    // (the map repeats)
    let f = 1.0 - smoothstep(0.3, 1.0, length(d) / max(a.z * lump, 1.0));
    if (f <= 0.0) { continue; }
    let burn = min(b.x * f, 1.0); let gather = min(b.y * f, 1.0);
    // (each takes from the other before it adds to its own)
    let eat = min(burn, e.y); let fill = min(gather, e.x);
    e = vec2f(e.x - fill + (burn - eat) * (1.0 - e.x), e.y - eat + (gather - fill) * (1.0 - e.y));
    e *= 1.0 - min(b.z * f, 1.0);
  }
  e = floor(clamp(e, vec2f(0.0), vec2f(1.0)) * 2048.0) / 2048.0;
  return vec4f(e, 0.0, 1.0);
}
`;

// ---- The new clouds (clouds-new): the march through the cloud body (wgsl/cloudbody.js) ----
// One read of the volume a step (cloud, murk, light toward the sun, light from above: the light is carried through the
// volume by its own compute stage, so no step goes toward the sun), and one read of the fine noise only where it
// shapes a rim. The cloud is carved into heaps from what the volume holds at each spot (a fraction of the cell that is
// cloud, rounded with an inset and a smoothstep: after weather3d and newb-x-mcbe's rounded clouds, MIT, the idea only)
// and only its rim is eaten by the noise: the inside is solid (no grain), its base flat.
// Three stretches along each ray, each a fixed number of steps whatever the eye's height (so it costs the same from
// under the base, inside the cloud and above it): the band the clouds stand in, inside the volume (N steps); under the
// band, the volume's murk (smoke, fog; 4 steps); beyond the volume, the far sky worked out from the seed map alone
// (3-6 steps by the governor's knob: a column from each spot's base to its top, lit by its depth).
// Group 1: 0 tV the volume, 1 tM the seed map, 2 tDetail, 3 tWeather, 4 sLin, 5 sRep, 6 tBlue, 7 tShape, 8 tLut.
const VOL_FIELD = /* wgsl */`
${VOL_COMMON}
const SPM = 21504.0;
const NEAR_IN = 2640.0; const NEAR_OUT = 2960.0;     // (the near volume fades out between these, the far sky in)
fn volAt(p : vec3f) -> vec4f {
  let uv = vec3f((p.xz + R.vol.xy) / VOL_SPAN, clamp(volW(p.y, R.vol.z), 0.5 / VOL_L, 1.0 - 0.5 / VOL_L));
  return textureSampleLevel(tV, sRep, uv, 0.0);
}
fn boxFar(p : vec2f) -> f32 { let d = abs(p - vec2f(R.vol2.w)); return smoothstep(NEAR_IN, NEAR_OUT, max(d.x, d.y)); }
// The far sky at a spot: x how dense, y optical depth toward the sun, z from above, w how high in its cloud 0..1.
// (m: the seed map's column there, y: the height)
fn farCol(m : vec4f, y : f32) -> vec4f {
  let base = R.vol2.z + m.y; let top = base + m.z;
  if (m.x < 0.01 || y < base - 20.0 || y > top) { return vec4f(0.0); }
  let d = m.x * smoothstep(base - 12.0, base + 22.0, y) * (1.0 - smoothstep(top - 45.0, top + 5.0, y));
  let above = (top - y) * min(m.x, 2.0) * R.vol.w * ${LIGHT_THIN};
  // (toward the sun a heap's light comes in mostly through its side, nearer than up its column)
  return vec4f(d, min(above * min(R.band.z, 2.0) * 0.6, OD_MAX), min(above, OD_MAX), clamp((y - base) / max(m.z, 1.0), 0.0, 1.0));
}
fn farAt(p : vec3f) -> vec4f { return farCol(textureSampleLevel(tM, sRep, (p.xz + R.vol2.xy) / SPM, 0.0), p.y); }
`;
// (where a body's outline begins and ends in its carved field; and how much a fringe just outside a skin is lit as that
// skin, 1 in the game: see bandStep. ?cl_fringe=0 for the build 1016 light, to compare)
const EDGE0 = knob('edge0', 0.28), EDGE1 = knob('edge1', 0.42), FRINGE = knob('fringe', 1);
// (the least depth toward the sun of a heavy column's lower part, its belly and base: see heavyCol and bandStep's skin.
// 0 until build 1016, ?cl_hsun=0 to compare)
const HSUN = knob('hsun', 3);
// Looking down on the clouds from over them (the owner on build 1115: "houses & trees below a cloud remain visible
// through the cloud"). The band's steps grow along the ray (kg, below): fine near the eye, where a cloud is seen from
// close, and long at the far end. For an eye over the clouds that far end is the clouds themselves: from 360 m over the
// prairie at the phone's 8 steps the last three steps were 61, 77 and 98 m long, the heaps under the eye 60 to 130 m
// thick, and a ray's one sample a step either fell inside a heap or went over it. The history then settled the hits
// and the misses into a cloud that hides half to three quarters (on the rig, tools/tests/cloud-occlusion.js: where 64
// steps find cloud hiding 0.99 of the land, the 8 found 0.74 on the whole), and the land's dark trees, the houses and
// their shadows showed through every heap. Three things, all for a ray going down from an eye over the clouds' base
// (fromAbove), none of them a step more:
// - the steps are laid nearly evenly down such a ray (KG_DOWN for 0.7): no step longer than the thinnest heap;
// - a sample in clear air under a heap knows that cloud stands over it: the volume keeps, in every cell, the depth of
//   the cloud straight above (its light from above). Where that depth has grown since the sample before, and neither
//   sample is inside a body, the ray has stepped over one: the body is looked for between the two (OVER_PROBES reads,
//   toward where half that depth lies over the ray, for at most OVER_RAY such steps a ray) and the sample taken there.
//   The eye's own depth comes from the vertex stage. A slanted ray's step runs far over the land and can go through
//   a heap that stands over neither of its ends: such a step (over OVER_RUN m of land, one of the ray's last) reads
//   the depth once more, under its middle, OVER_COL times a ray at most.
//   What it reads more, a ray from above: nothing on a steep ray that meets no cloud or meets it with a sample; two
//   probes where a heap was stepped over (twice a ray at most: 4); up to OVER_COL more on a slanted ray's last steps
//   through clear air. At the very most 7 reads of the volume more on the 8 steps.
// - the far sky's columns are held against all the heights a step drops through, not the sample's own, and a second
//   column is read where the first holds none (a read of the seed map more on such a step: one a far step, 3 a ray
//   at the phone's far steps): see farStep. Its steps are laid nearly evenly from above too (FAR_KG).
// - the steps start at the top of the cloud that can stand near the eye, not at the top of a band kept taller for a
//   storm far away (TOP_DOWN; engine.js cloudTopDown).
// - over land the clouds follow up and down (the snow world: 300 m down its valleys, 150 m up its slopes) the band is
//   still over 700 m tall, and a ray slanting 3 to 20 degrees down runs 1.5 to 3 km through it: 8 steps of 200 to 450 m
//   against heaps 60 to 130 m thick, and the far and sideways heaps were stepped over (the rig, snow at 700 m: of the
//   land the reference hides, a third showed through by a tenth or more). The steps of such a ray are laid only where
//   the body's column map (cloudbody.js CLOUD_COLS: for each block of columns, the lowest and highest cloud) says its
//   heights meet cloud: the stretch is cut into segments at most COL_SEG m across the land (at most COL_K), the part of
//   each between its block's lowest and highest cloud kept, and the 8 steps laid evenly over the parts kept, none in
//   the clear air between (the band's loop in fs). One read of a 32 x 32 map a segment (COL_K at most), no step more; a
//   ray that meets no cloud there takes no step of the band at all. For a ray from an eye COL_H over the clouds' base,
//   going down more than COL_Y, the eye in clear air or less than COL_EYE deep in cloud (the whole picture changes
//   layout at once there: from the first wisp round the eye until build 1121, when nothing yet hid the change).
//   (COLMAP; ?cl_colmap=0 as until this change)
// (?cl_kgdown=0.7&cl_over=0&cl_farpre=0&cl_topdown=0&cl_colmap=0: as until build 1116)
const KG_DOWN = knob('kgdown', 0.22), OVER = knob('over', 1), OVER_THR = knob('overthr', 0.5), OVER_F = knob('overf', 0.36);
const OVER_PROBES = Math.round(+knob('overprobes', 2)), OVER_RAY = Math.round(+knob('overray', 2)), FAR_PRE = knob('farpre', 1);
const OVER_COL = Math.round(+knob('overcol', 3)), OVER_RUN = knob('overrun', 120), FAR2 = knob('far2', 1);
const OVER_LAST = Math.round(+knob('overlast', OVER_COL)), FAR_KG = knob('farkg', KG_DOWN), TOP_DOWN = knob('topdown', 1);
// (how steeply down a ray must go: for the even steps, from FA0 to FA1 of its fall a metre; for the search, OVER_Y)
const FA0 = knob('fa0', 0.03), FA1 = knob('fa1', 0.12), OVER_Y = knob('overy', 0.06);
// (COL_K 12 at most: the segments' kept parts are packed a byte each in a vec3u. COL_Y: how steeply down a ray must go,
// a metre's fall a metre, 0.02 (1.1 degrees: the search's OVER_Y, 3.4 degrees, left a ray just over it to the old
// steps, the near heaps along a line across the picture as see-through as before); COL_H: how far over the clouds' base
// over its own land the eye must be, m)
const COLMAP = knob('colmap', 1), COL_SEG = knob('colseg', 192), COL_K = Math.min(Math.max(Math.round(+knob('colk', 12)), 1), 12);
const COL_Y = knob('coly', 0.02), COL_H = knob('colh', 120), COL_EYE = knob('coleye', 0.5);
// (a sample the search moved into a body stands for no more of the ray than that body's depth over it says it can be
// thick, OVER_CAPMIN m at least: see capLen; ?cl_overcap=0 as before)
const OVER_CAP = knob('overcap', 1), OVER_CAPMIN = knob('overcapmin', 20);
// (how deep in cloud the eye is, from the cloud's water at the eye: none under 0.1, all of it at 0.6. For an eye
// skimming over a heap's top, EYE0 and EYE1: none where no cloud is drawn yet (the outline begins at EDGE0). Until
// build 1116 such an eye, in the veil round the top, counted as half inside, and the heap under it was thinned to mist
// with the land showing through. ?cl_eye0=0.1&cl_eye1=0.6 to compare)
const EYE0 = knob('eye0', 0.22), EYE1 = knob('eye1', 0.68);
// The far sky seen from over the clouds (FAR_SCAN; farScan). Past the near box the far sky is drawn from the seed map
// alone, in the far steps (3 on the phone), each one read of a column held against all the heights the step drops
// through, and a second read half a step on (farStep). From 700 m a ray 3 to 10 degrees down meets most of its heaps
// there, kilometres out, and a far step of 1 to 5 km found a heap 200 to 300 m across, met by the ray over some 90 m,
// on some frames and not on others: the history settled the far heaps into see-through veils (in a model of the far
// sky alone against 3 m steps, swarm/farmip: where the steps hide the land by over 0.9, the far steps hid it by 0.25
// over the snow, 0.3 to 0.4 elsewhere), and the step's whole heights against any column's cloud laid a haze over clear
// land (0.07 to 0.25). For a ray going down from an eye over the clouds, instead: the far map (cloudfar.js, a 32 x 32
// map of the seed map: each block's lowest base and highest top) is walked along the ray, FAR_CELLS blocks at most,
// and the seed map is read only where the ray's heights lie between its block's base and top, every FAR_SP metres
// there, each read slid by the pixel's jitter within its own share (so a heap as long as a share is met on every
// frame) and held at the ray's own height, as the 3 m steps are. Reads in cloud next to one another are one run: one
// shade, the far steps' number of them at most; front to back, done once the ray is hidden; FAR_RPS reads a far step
// at most (24 on the phone, cheap reads of a 2D map that stay in cache; no shade more). The model: far heaps hidden
// 0.65 to 0.9 (snow to flat), haze 0.01. As the ray comes up to the horizon (FS0 to FS1 of its fall a metre) the reads
// spread over the whole stretch, the far steps' number of them, as the far steps were. OFF until its cost on the
// phone is measured and the rig has seen its pictures: ?cl_farscan=1 turns it on; ?cl_farmap=0 the scan without the
// map (the whole stretch at the far clouds' heights).
const FAR_SCAN = knob('farscan', 0), FAR_MAP = knob('farmap', 1), FAR_SP = knob('farsp', 90), FAR_RPS = knob('farrps', 8);
const FAR_CELLS = Math.round(+knob('farcells', 16)), FS0 = knob('fs0', 0.03), FS1 = knob('fs1', 0.06);
const volMarch = () => /* wgsl */`
${FRAME}
${SKY}
@group(1) @binding(0) var tV : texture_3d<f32>;
@group(1) @binding(1) var tM : texture_2d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
@group(1) @binding(6) var tBlue : texture_2d<f32>;
@group(1) @binding(7) var tShape : texture_3d<f32>;
@group(1) @binding(8) var tLut : texture_3d<f32>;
@group(1) @binding(9) var tLutAmb : texture_3d<f32>;
@group(1) @binding(10) var tK : texture_2d<f32>;
${CLOUD_RU}
@group(2) @binding(0) var<uniform> R : RU;
const WTILE = 32768.0;
@group(1) @binding(11) var tF : texture_2d<f32>;
fn remap01(x : f32, a : f32, b : f32) -> f32 { return clamp((x - a) / max(b - a, 1e-4), 0.0, 1.0); }
${VOL_FIELD}
// (eye: how deep in cloud the eye is 0..1, the same at the three corners. The cloud at the eye itself, or cloud on
// most sides of it 90 m off: a flyer parts the cloud round them (the body), and hung in that bubble inside a body
// they saw its wall 50 m off all round, a white cave. Counted as inside, the cloud round them is thinned as for an eye
// in cloud: some hundreds of metres of mist with the land below and the lanes ahead showing through.)
// (eyeA: the depth of cloud straight above the eye, as the volume holds it: where a ray going down starts from, see
// the stepped-over heaps in bandStep)
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f, @location(1) @interpolate(flat) eye : f32, @location(2) @interpolate(flat) eyeA : f32 }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  let e = F.cam.xyz;
  let ve = volAt(e);
  let ring = 0.5 * (volAt(e + vec3f(90.0, 0.0, 0.0)).r + volAt(e - vec3f(90.0, 0.0, 0.0)).r + volAt(e + vec3f(0.0, 0.0, 90.0)).r + volAt(e - vec3f(0.0, 0.0, 90.0)).r);
  // (skim: the eye over the clouds' base with next to no cloud over it, an eye in the veil over a heap's top: only
  // there the higher thresholds, see EYE0. An eye in a body, or in steam on the ground, counts as it did.)
  let skim = (1.0 - smoothstep(0.15, 0.6, ve.a * OD_MAX)) * smoothstep(20.0, 60.0, e.y - F.sky[3].z);
  let inside = max(smoothstep(mix(0.1, ${EYE0}, skim), mix(0.6, ${EYE1}, skim), ve.r * 2.0), smoothstep(0.55, 0.9, ring)) * (1.0 - boxFar(e.xz));
  return SOut(vec4f(p, 0.0, 1.0), p, inside, ve.a * OD_MAX * (1.0 - boxFar(e.xz)));
}
struct MOut { @location(0) light : vec4f, @location(1) depth : vec4f }
${MARCH_HELPERS}
${HIGH_LAYERS}
// The fine lumps of a body's surface are drawn on once a ray, after the band's steps (in fs): where the ray
// first met a skin and how wide a picture point is there (under 0: it met none), the light that skin gave the ray
// (before the air between dims it), and whether the sample being lit is a skin's.
var<private> skinP : vec3f = vec3f(0.0);
var<private> skinF : f32 = -1.0;
var<private> skinAcc : vec3f = vec3f(0.0);
// (the light the band's cloud gave the ray, in two parts: what came from the sun (its single and double scattering) and
// from the sky; and where along the ray it came from, weighted, relT / relW. The relief drawn on after the steps turns
// these by the slope of the body there, see fs. relOn: 1 while a step of the band (the near volume) is lit; not the
// far sky's, a storm's tower's, the murk's or the rain's)
var<private> relDir : vec3f = vec3f(0.0);
var<private> relAmb : vec3f = vec3f(0.0);
var<private> relT : f32 = 0.0;
var<private> relW : f32 = 0.0;
var<private> relOn : f32 = 0.0;
var<private> skinOn : f32 = 0.0;
var<private> eyeIn : f32 = 0.0;      // (how deep in cloud the eye is 0..1)
var<private> eyeK : f32 = 0.0;       // (eyeIn, less the share of the near thinning taken back: R.slab.y, see CLOUD_NEAR)
// How much of the sky a sample sees sideways, 0..1: the skin of a heap's flank, under however much cloud, is lit by
// the sky beside it (set by each step before it shades; the stored depth knows only what is straight above).
var<private> skyOpen : f32 = 0.0;
// Light a sample of cloud (density sigC per m, optical depths odS toward the sun and odK from above, its height in the
// cloud h) and of murk (sigS), over a step ds at distance t, into the ray.
fn shade(r : ptr<function, Ray>, p : vec3f, t : f32, ds : f32, sigC : f32, sigS : f32, odS : f32, odK : f32) { shadeR(r, p, t, ds, sigC, sigS, 0.0, odS, odK); }
fn shadeR(r : ptr<function, Ray>, p : vec3f, t : f32, ds : f32, sigC : f32, sigS : f32, sigR : f32, odS : f32, odK : f32) {
  let sig = sigC + sigS + sigR;
  if (sig < 1e-6) { return; }
  let sunL = F.sunColor.rgb * F.sunColor.a;
  // (0.35 until build 885: the small heaps, 60 to 130 m thick, hold a fifth of the depth the masses had, and their
  // bases came out as white as their tops; counted 1.2, a heap 100 m thick has a grey base and a white crown)
  // (1.6 since build 903, with the lower floor of the light from above (downmin 0.15, was 0.22), a mildly darker
  // belly (0.7 at 0.4, was none), a firmer outline (edge0 0.28, was 0.22) and a denser body for the light (thin 0.25,
  // was 0.15), on heaps as tall as they are wide: the owner found the clouds "pale")
  let Ts = exp(-sig * ds);
  // (the side light goes to what the ray meets first: the mean over this step of what is left of the ray. A skin
  // found from the sample's own water was a layer one cell thick that a step either hit or missed: grain that
  // crawled at the phone's few steps. This sum comes out the same wherever the steps fall.)
  let side = skyOpen * 0.5 * (*r).T * (1.0 + Ts);
  let powder = 1.0 - exp(-sigC * 260.0);
  let pw = mix(1.0, 0.35 + 0.65 * powder, (*r).powderK);
  // Chromatic 64-bounce spectral Mie + Rayleigh multi-scattering lookup (2 compact cache-hot 3D LUT fetches: tLut 256 KB
  // direct RGB + silver-lining corona + powder, tLutAmb 64 KB deep multi-scatter RGB + sky transmittance; skipped for pure
  // smoke/rain; ?cl_lut=0 runs original analytic).
  var up : f32; var sunS3 = vec3f(0.0); var sunD3 = vec3f(0.0); var coolK = 0.0;
  if (sigC <= 1e-6) {
    up = exp(-${knob('up', 1.6)} * odK);
  } else if (${CLOUD_LUT} > 0.5) {
    let uLut = sqrt(clamp(odS * ${(1 / LUT_ODS_MAX).toFixed(6)}, 0.0, 1.0));
    let wLut = sqrt(clamp(odK * ${(1 / LUT_ODK_MAX).toFixed(6)}, 0.0, 1.0));
    let ld = textureSampleLevel(tLut, sLin, vec3f(uLut, (*r).lutV, wLut), 0.0);
    let la = textureSampleLevel(tLutAmb, sLin, vec3f(uLut, (*r).lutV, wLut), 0.0);
    let fairK = 1.0 - heavyK;
    up = la.a;
    // Measure baked spectral cool-shift (blue-to-red ratio in deep multi-scatter) to harmonize ambient sky tint
    coolK = clamp((la.b - la.r) / max(la.g, 0.04) * 2.8, 0.0, 1.0);
    // Blazing forward-scattered solar silver-lining & warm Mie corona on thin sunlit cloud rims
    let rimGlow = 0.85 * pow(smoothstep(0.45, 0.98, (*r).cosT), 1.45) * fairK * (1.0 - smoothstep(0.45, 2.8, odS));
    let pwLut = mix(1.0, 0.44 + 0.56 * ld.a, (*r).powderK * 0.72);
    let sunSBase = min(ld.rgb, vec3f(2.6)) * 1.92 + max(ld.rgb - vec3f(2.6), vec3f(0.0)) * 1.08;
    sunS3 = sunSBase * (1.0 + rimGlow) * pw * pwLut * ${knob('sun', 1)};
    let sideFill = vec3f(0.14, 0.20, 0.30) * max(side - up, 0.0) * fairK;
    sunD3 = (la.rgb * 1.56 + sideFill) * pw;
  } else {
    up = exp(-${knob('up', 1.6)} * odK);
    let e4 = exp(-odS * 0.25); let e2 = e4 * e4;
    let sunS = (e2 * e2 * (*r).ph.x + 0.4 * e2 * (*r).ph.y) * pw * ${knob('sun', 1)};
    let sunD = (0.16 * e4 * (*r).ph.z + 0.3 * exp(-odS * 0.22) * (0.3 + 0.7 * max(up, side)) + ${knob('down', 0.4)} * max(up, ${knob('downmin', 0.15)}) * exp(-odS * 0.1)) * pw;
    sunS3 = vec3f(sunS); sunD3 = vec3f(sunD);
  }
  // the sky's light: blue-white at the tops, a dark grey under a deep body
  // (a deep body's underside darker: the flat grey base that shows a cloud floats)
  // (a flank's skin takes the light of the sky beside it: without it a dense heap's shaded side had only the sun's
  // deep-scattered light, which in a golden light made it a beige mound; and a storm's heavy cloud, whose depth
  // from above is past what a fair heap can reach, is darker below)
  let amb = (mix((*r).ambLow * 0.8, (*r).ambTop * 0.62, up) + (*r).ambSide * (1.2 * side * (1.0 - up))) * (0.62 + 0.38 * exp(-sigC * 40.0)) * (1.0 - 0.45 * smoothstep(8.5, 12.0, odK)) * ${knob('amb', 1)};
  // (heavy cloud, a storm's, one the Water has soaked, the thunderhead the Gather squeezes, is dark slate through:
  // shaded only by its depth, its flanks took the sky's light and it stood white (the owner, 2026-12-06: "pouring
  // lighting into a cloud to create a storm cloud"). Its depths, its belly and the light of the sky on it are slate,
  // and its belly darker still; the sun's own light where it reaches the skin keeps the sun's colour (the owner on
  // build 950: "make the storm clouds darker like actually storm clouds and give them that hues from the sun"). Until
  // build 950 all of its light was one flat slate (0.36, 0.38, 0.44), its sunny side the same as its depths. The steps
  // count a cloud heavy by its column, heavyCol, its top third less, so a storm's sunlit crown keeps the sun's colour
  // over a dark body; until build 981 only under some depth of cloud from above, investigator "storm", round 1.)
  // (0.26 on the first try: a storm's flank 3 km off stood near black, smoke more than cloud)
  // (the light deep in it, scattered many times, and the sky's and the land's light on it lose their colour there: in
  // the desert the sand's warm light under a slate tint made the first try of this a muddy brown, not a storm)
  // (fair cloud, heavyK 0, skips this: the same light either way, a dozen operations and an exp fewer for each of its
  // lit samples, which are nearly all of them)
  var sunT = vec3f(1.0); var ambH = amb; var sunIn = 1.0;
  if (heavyK > 0.0) {
    let slate = mix(vec3f(1.0), vec3f(${knob('slate', 0.34)}, ${knob('slate', 0.34)} + 0.03, ${knob('slate', 0.34)} + 0.09), heavyK);
    sunIn = exp(-0.35 * odS);
    sunT = mix(slate, vec3f(1.0), sunIn);
    // (the sky's light on a heavy cloud's shaded parts less again, the deeper it lies: a storm's belly takes little of
    // the sky's light, its crown all of it (round 2: until build 981 the slate alone, and the Gather's storm stood pale))
    ambH = mix(amb, vec3f(lum3(amb)), heavyK) * slate * mix(1.0, 0.6, heavyK * (1.0 - up));
  }
  // (kM: the skin's share, the belly's darkening; kG below: a big storm's green. Kept apart so that the part of the
  // light straight from the sun and the part from the sky can be told apart for the relief: skinDir, skinAmb)
  // (0.35 until build 981: hbelly)
  let kM = (0.95 * skinLit) * mix(${knob('belly', 0.7)}, 1.0, exp(-${knob('bellyk', 0.4)} * odK)) * (1.0 - ${knob('hbelly', 0.5)} * heavyK * (1.0 - up));
  var kG = vec3f(1.0);
  // (and deep in a big storm the Water's rain has fed, a green cast: the owner on build 950, "or that green hue when
  // its a big storm thats been infused with the storm and rain". R.look: the storm's middle (window m), its radius, how
  // green 0..1 (engine.js _skyPowers, fx.green); only in its heavy belly and lower body, less where the sun reaches,
  // not its top; on its slate a grey teal-green, not olive)
  // (over the storm's own circle and the thundercloud's flanks round it: full to 1.6 km past its circle, none 1.5 km
  // further. The first try faded it out from the storm's own circle, which lies inside the tower's skin: the tower
  // stands 1.4 km round at its foot (cbRadius, a 5 km tower), so from outside no green showed at all. The second, full
  // up to 300 m over the base and gone by 1.5 km, at (0.72, 1.0, 0.80) and on its sunlit side too, turned the whole
  // tower seen from afar olive; the third, full only to 200 m over the base, gone by 1 km, at most 0.85, and only as
  // far as the sun does not reach, left a trace no eye would see. Now: full to 300 m over the base, gone by 1.3 km, at
  // most 0.9 of (0.70, 0.96, 0.88), six tenths of it gone where the sun reaches its skin whole)
  if (R.look.w > 0.0 && heavyK > 0.0) {
    let gR = R.look.z + 1600.0;
    let gk = 0.9 * R.look.w * (1.0 - smoothstep(gR, gR + 1500.0, distance(p.xz, R.look.xy))) * heavyK * (1.0 - up) * (1.0 - 0.6 * sunIn) * (1.0 - smoothstep(R.vol2.z + 300.0, R.vol2.z + 1300.0, p.y));
    kG = mix(vec3f(1.0), vec3f(0.70, 0.96, 0.88), gk);
  }
  // Clean sky-scattered silver-blue shadow tint on fair clouds (eliminates dark sooty grey smudges!)
  let ambCool = mix(vec3f(1.0), vec3f(0.84, 0.91, 1.12), select(0.0, coolK * 0.36 * (1.0 - heavyK), ${CLOUD_LUT} > 0.5));
  let Ldir = (sunL * sunS3 + mix(sunL, vec3f(lum3(sunL)), 0.5 + 0.5 * heavyK) * sunD3) * sunT * kM * kG;
  let Lamb = ambH * ambCool * kM * kG;
  var Lc = Ldir + Lamb;
  // lightning lights the cloud from inside: each bolt a column of light from where it struck up into the cloud
  // (Until build 981: 9 times the light, falling to a third at 220 m, and a strobe of six square jumps of 45 % over
  // the flash, falling off in a straight line. Against a storm's dark belly, whose own light is a tenth of that, it
  // was thirty times over: the whole underside overhead white for most of a second (the investigator "clouds", round
  // 2, at the phone's pace under a storm: 88, 82, 90 before a sheet flash, 213, 213, 220 two frames after it, 238 after
  // a strike, still pale 20 frames later; the coordinator's sb-under). And each jump of the strobe was a new jump of
  // the light the history had to follow: the blocks (see CLOUD_RESOLVE). Now 4 times, falling to a third at 160 m,
  // dying away as the square of what is left of the flash, with a soft flicker of a quarter; and seen in a storm's
  // belly from under it, less again (the cloud between the channel and the skin): the cloud glows round the bolt, it
  // is not whited out. The bolt's own stroke (streaks.js) carries the flash.)
  if (R.slab.w > 0.5) {
    var Lb = vec3f(0.0);
    for (var i = 0; i < 8; i++) {
      let bo = select(F.bolts2[max(i - 4, 0)], F.bolts[min(i, 3)], i < 4);
      if (bo.w <= 0.0 || bo.w >= 1.0) { continue; }
      let fl = 1.0 - bo.w;
      let flick = fl * fl * (0.75 + 0.25 * sin(bo.w * 40.0));
      let dxz = distance(p.xz, bo.xz);
      // (full from just under the layer's base: it grew over the 300 m above the strike while the base stood that
      // high; with the base 100 m up (70 until build 950) a storm's belly, 65 to 180 m over the strike, would get little of the flash)
      Lb += vec3f(0.75, 0.80, 1.0) * ${knob('boltgain', 4)} * flick * exp(-dxz / 160.0) * smoothstep(bo.y, max(R.vol2.z - 40.0, bo.y + 30.0), p.y) * exp(-max(p.y - bo.y - 900.0, 0.0) / 500.0);
    }
    // Under-cloud illumination from intense ground fires, sunfall, and arcana bursts.
    let underGlow = dynLightsFill(vec3f(p.x, min(p.y, R.vol2.z + 20.0), p.z)) * (1.0 - smoothstep(0.0, 0.45, up)) * 0.75;
    Lb += underGlow;
    Lb *= mix(1.0, 0.45, heavyK * (1.0 - up));
    Lc += Lb;
    (*r).dyn += (*r).T * (1.0 - exp(-sig * ds)) * clamp(lum3(Lb) / max(lum3(Lc), 1e-4), 0.0, 1.0) * sigC / sig;
  }
  var Ls = vec3f(0.0);
  if (sigS > 1e-6) {
    Ls = (sunL * 0.35 * exp(-odS * 0.5) * (0.3 + 0.7 * (*r).smokePh) + amb * 0.5) * vec3f(0.46, 0.42, 0.38);     // smoke: dark, brownish
  }
  // rain: grey curtains (lit as under the cloud that rains them: until build 981 as open to the sky, amb * 0.75, and
  // under a storm they were pale veils, not the grey of rain)
  let Lr = amb * 0.6 + sunL * 0.04 * up;
  let Lin = (Lc * sigC + Ls * sigS + Lr * sigR) / sig;
  let tf = t / 50000.0;
  let amt = max(airAmt(p.y, t), 1.0 - exp(-tf * sqrt(tf)));
  let dA = (*r).T * (1.0 - Ts);
  (*r).C += dA * mix(Lin, (*r).air, amt);
  let wC = dA * (1.0 - amt) * sigC / sig;
  skinAcc += skinOn * wC * Lc;
  let wR = relOn * wC;
  relDir += wR * Ldir; relAmb += wR * Lamb; relT += wR * t; relW += wR;
  if ((*r).d0 < 0.0 && 1.0 - (*r).T * Ts > 0.05) { (*r).d0 = t; }
  // Stop distant far-sky wisps from stretching a solid near cloud's occlusion depth once >65% opaque
  if ((*r).wsum < 0.65 || (*r).d0 < 0.0 || t < (*r).d0 + 400.0) {
    (*r).dsum += t * dA; (*r).wsum += dA;
  }
  (*r).T *= Ts;
}
// (thinned round the eye: inside a cloud one sees some hundreds of metres of it, lit and shaded, not a grey screen;
// and the figure can be seen in it)
fn nearThin(t : f32) -> f32 { return (0.15 + 0.85 * smoothstep(10.0, 90.0, t)) * mix(1.0, 0.2 + 0.8 * smoothstep(80.0, 450.0, t), eyeK); }
// How much of the cloud a Sword's cut leaves at a spot (s: x0, z0, x1, z1; k: half width, how open 0..1).
fn cutLane(q : vec2f, s : vec4f, k : vec2f) -> f32 {
  if (k.y <= 0.0) { return 1.0; }
  let ab = s.zw - s.xy; let tt = clamp(dot(q - s.xy, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
  return 1.0 - k.y * (1.0 - smoothstep(k.x, k.x + 6.0, distance(q, s.xy + ab * tt)));
}
// A solid body is drawn by its skin. The eye sees only the first ten or twenty metres of a dense cloud, and the light
// there falls off fast with depth; a step's one sample fell anywhere in the step, mostly deep inside, where the body is
// dark: so each pixel took the light of another depth and the body's face was sand (worst at the phone's 10 steps, and
// the history hides it only while the view holds still). So, where a sample finds itself inside a body (its carved
// field over SKIN), the place where the ray went in is found between the sample before and this one (the stretch
// halved up to three times, one read of the volume each (twice was tried for the cost: it bought nothing that could
// be measured, and with the skin's place less sure the surface's lumps crawled on a near body while the camera
// turned), then the crossing taken on the straight line between its ends), and the body is lit as it is THERE,
// whatever the sample's own depth: the same light in every frame and from
// pixel to pixel. Thin cloud (under SKIN: a rim, a wisp) is still summed along the ray, but one sample of it stands for
// no more than RIM_LEN of the ray (a long step used to make a faint fringe solid).
const SKIN = 0.36; const RIM_LEN = 90.0;
// (what the band's last sample found: where along the ray (under 0: nothing known), its carved field, its depths
// toward the sun and from above)
var<private> pT : f32 = -1.0;
var<private> pG : f32 = 0.0;
var<private> pF : f32 = 0.0;          // (and its cloud water, uncarved)
var<private> pOd : vec2f = vec2f(0.0);
// (the stepped-over heaps, see KG_DOWN: whether this ray looks for them, how many more times it may, and the depth of
// cloud straight above the band's last sample with where along the ray that sample stood, under 0: none yet)
var<private> overOn : bool = false;
var<private> overN : i32 = 0;
var<private> overC : i32 = 0;
var<private> overLeft : i32 = 0;      // (the band's steps this ray has yet to take after this one)
// (where the search moved a step's sample into a body it had stepped over: how far along the ray that body can be
// deep, from the depth of cloud it put over the ray (OVER_CAP); 0: not moved)
var<private> capLen : f32 = 0.0;
var<private> pA : f32 = 0.0;
var<private> pAt : f32 = -1.0;
// How brightly the fine lumps of a body's surface take the light where the ray met it (1: plainly; set by bandStep
// for the skin it lights, kept for what is left of the ray, 1 again for thin cloud).
var<private> skinLit : f32 = 1.0;
var<private> pLit : f32 = 1.0;
// (how heavy the cloud being lit is, 0..1: set by the steps for the one sample they shade)
var<private> heavyK : f32 = 0.0;
// (and how heavy the skin the band last found is: what is left of the ray inside it takes the same)
var<private> pHv : f32 = 0.0;
// How heavy a skin is, from its column in the seed map (x: the water the weather or a power asks for there; a fair
// heap holds 1 at most, a storm's, a soaked or charged cloud's or the Gather's thunderhead's up to 2: cloudseeds.js),
// and how high up its column the spot stands. Until build 981 a cloud counted heavy only where the volume held it
// heavy under some depth of cloud from above; but a heap in the volume is a height field (a dome over a flat base), so
// every flank the eye sees is a top with next to nothing over it, and the Gather's storm (dark, raining, striking:
// k 1.00) stood WHITE (the coordinator's gh-at3, gh-at11; the owner on build 950, "the clouds I gather should first
// make a storm cloud"): the investigator "clouds", round 2, held a heap at water 2 and drew it with its slate at 0.34
// and at 0.02, and only 1315 pixels of it changed. Now the whole of a heavy column is heavy, its flanks too, its top
// third less (to 0.55 at its crown: the sun's own colour on a storm's crown). Its lower part, to some 0.6 of the height
// its heap reaches over that spot, is shaded as under a deep body whatever stands over the skin: a storm's dark belly
// and base, its sunlit flanks still taking the sun's own light (sunS), its shaded ones slate. (That height is the seed
// map's top there, a dome's: a flank's skin stands near its own top and takes the crown's lighter slate, and the deep
// shade falls on the flat base and the belly over it.) x: how heavy, y: how much of a deep body's shade from above
// (0..1).
// (The seed map's texels are 84 m: at a heap's rim, where the eye meets its skin, one filtered read is half way
// between its core and the clear air round it, about 1 for a storm's as for a fair heap's middle. So the most of the
// four texels round the skin is taken (one gather, the cost of one read), each counted in full while it carries a
// quarter of the filter's weight and fading to none where the filter leaves it: a heavy column reaches some 60 m past
// its texels, and its edge is as smooth as a filtered read's, not the 84 m squares a plain most of four would draw.)
// (The two reads are kept for the next 120 m of the ray (hcT, hcC): its skin and the thin cloud round it, the
// fringe under a storm's base too, take the same column, and the fringe is as dark as the base beside it: until
// build 981 the thin cloud under a heavy base was shaded as fair, lighter squares of the march in a dark belly. A few
// pairs of reads a ray, where it meets cloud.)
var<private> hcT : f32 = -1e9;
var<private> hcC : vec3f = vec3f(0.0);      // (the column's heaviness, its base (window y) and its height there, m)
fn heavyCol(p : vec3f, t : f32) -> vec2f {
  // (none near the window (R.hv.x, engine.js): no column is heavy, and the two reads are skipped. In fair weather, most
  // of the time, they were two reads more for most of the steps that meet cloud at the phone's 8, for nothing: the
  // seed map's water is over 1 only where a seed or a body is, so none over 1.08 near the window leaves every column
  // fair (review, round 2))
  if (R.hv.x < 0.5) { return vec2f(0.0); }
  if (abs(t - hcT) > 120.0) {
    hcT = t;
    let uv = (p.xz + R.vol2.xy) / SPM;
    let m = textureSampleLevel(tM, sRep, uv, 0.0);
    let gq = textureGather(0, tM, sRep, uv);
    let fw = fract(uv * ${SEEDMAP_N}.0 - 0.5);
    let gw = min(vec4f((1.0 - fw.x) * fw.y, fw.x * fw.y, fw.x * (1.0 - fw.y), (1.0 - fw.x) * (1.0 - fw.y)) * 4.0, vec4f(1.0)) * gq;
    hcC = vec3f(smoothstep(1.1, 1.5, max(max(gw.x, gw.y), max(gw.z, gw.w))), R.vol2.z + m.y, max(m.z, 60.0));
  }
  if (hcC.x <= 0.0) { return vec2f(0.0); }
  let hn = (p.y - hcC.y) / hcC.z;
  return hcC.x * vec2f(mix(1.0, 0.55, smoothstep(0.65, 1.0, hn)), 1.0 - smoothstep(0.12, 0.6, hn));
}
// The carved field at a spot, from a read of the volume: the cell's share that is cloud, less what the noise (n) eats
// of its rim: much at the tops and sides, nothing deep inside or along the base; round the eye more (nearEye), so that
// flying through one passes lumps and gaps. Faded out with the distance t: far off, carved by a few far-apart
// samples, a rim would only sparkle from frame to frame. y: how much is carved there.
// (Faded by the distance since build 950, full to about 250 m and none past 900 m, about what the phone's 8 steps gave
// on the whole. Until then by the step's length (1 - smoothstep(90, 420, ds)); but the steps are laid over the ray's
// stretch through the near box, which changes with the heading, with the eye's place in the window and at each of its
// moves, and with the quality knob, so the same cloud at the same distance was carved deeper or not at all as one
// turned or flew on: the investigator "stable" on build 950 found 0.43 of the carve on a cloud 550 m off at one
// heading, 0.15 at another: its outline changed as the owner flew round it, "they change shape by themselves".)
// (And never through: until build 950 the noise could eat up to 0.68 of a cell's cloud anywhere but deep inside a
// body, so thin cloud (a small heap, one forming or thinning, the cells at a body's rim) came out holed wherever the
// noise dipped, each hole a square march pixel on the phone: the owner on build 950, "its also still pretty blotchy
// and static looking" (his shot1: thin heaps holed like lace). Now the cut takes at most CARVE_CAP of what the cloud
// holds over the skin (SKIN), and CARVE_RIM more: cloud at 0.8 is dipped, not holed; a body's outline, under the
// skin, is still dented by up to CARVE_RIM. The shape investigator's cap, on thin cloud too: shot1's holes are in thin
// cloud. (CARVE_RIM 0.14 from the rig, desert, 35 m over a heap: at 0.06 the outlines went smooth and the thinnest
// fringes came out as lace; at 0.14 those fringes are gone or whole and the outlines keep some dents.)
const CARVE_CAP = ${knob('cap', 0.7)}; const CARVE_RIM = ${knob('rimcut', 0.14)};
fn carved(f : f32, odK : f32, n : f32, t : f32, nearEye : f32, baseMask : f32) -> vec2f {
  // how deep in the body the spot is: under a top (light from above already dimmed) or well inside (full)
  // (measured as it was at an extinction of 0.07: a denser cloud keeps as deep a carved rim, or it turns smooth)
  let odE = odK * (0.07 / max(R.vol.w * ${LIGHT_THIN}, 0.001));
  if (${CLOUD_LUT} > 0.5) {
    // Stable mobile-fast Nubis cumulus silhouette refinement: fades out cleanly past ~1 km so the phone's 8 march
    // steps never sparkle or speckle in storms (CV already carries Colab 3D billows & hero archetypes, and relief()
    // applies full sculpted 3D normals + 384-ray AO once per ray out to 7.5 km with zero temporal jitter!).
    let body = max(smoothstep(0.92, 1.62, f), smoothstep(1.25, 3.2, odE));
    let stormCalm = 1.0 - 0.65 * smoothstep(1.05, 1.55, f);
    let er = (1.0 - body) * mix(0.42, 0.70, exp(-0.78 * odE)) * mix(0.14, 1.0, baseMask) * stormCalm * (1.0 - smoothstep(320.0, 1050.0, t)) * ${knob('erode', 1)};
    let billow = (n - 0.48) * 2.0;
    let puff = max(billow, 0.0) * er * 0.18 * smoothstep(0.10, 0.35, f);
    let carve = max(-billow, 0.0) * er * 0.52;
    let cut = min(carve, max(CARVE_CAP * (f - SKIN), 0.0) + CARVE_RIM);
    return vec2f(f * (1.0 - 0.7 * nearEye * (1.0 - n)) + puff - cut, er);
  }
  let body = max(smoothstep(0.9, 1.6, f), smoothstep(1.2, 3.2, odE));
  // (more at the tops, where the light from above is least dimmed: cauliflower)
  let er = (1.0 - body) * mix(0.42, 0.68, exp(-0.8 * odE)) * (1.0 - smoothstep(250.0, 900.0, t)) * ${knob('erode', 1)};
  let cut = min(er * (1.0 - n), max(CARVE_CAP * (f - SKIN), 0.0) + CARVE_RIM);
  return vec2f(f * (1.0 - 0.7 * nearEye * (1.0 - n)) - cut, er);
}
// How wide a spot the fine noise is read over at distance t, m: what a step of the phone's march spans there on the
// whole (STEP_SPAN of the distance), or a picture point if wider. Until build 950 the step's own length: the noise got
// finer or coarser with the heading and the window's place, as the carve did (see carved), and looking down on low
// heaps from above, where the stretch through the band is short and its steps a few tens of metres, it was at its
// finest: the pinholes of the owner's shot1.
const STEP_SPAN = ${knob('span', 0.4)};
fn noiseFoot(t : f32, pix : f32) -> f32 { return max(STEP_SPAN * t, t * pix); }
fn lanes(q : vec2f) -> f32 { return cutLane(q, R.cut[0], R.shd.xy) * cutLane(q, R.cut[1], R.shd.zw); }
// One step in the band: the volume, carved at its rims. (tStart: where along the ray the step began, m)
fn bandStep(r : ptr<function, Ray>, tIn : f32, ds : f32, tStart : f32) {
  var t = tIn;
  var p = (*r).o + (*r).d * t;
  let near = 1.0 - boxFar(p.xz);
  if (near <= 0.0) { pT = -1.0; pAt = -1.0; return; }
  var v = volAt(p);
  capLen = 0.0;
  if (overOn) {
    // (a ray going down from over the clouds: has it stepped over a heap since its last sample? See KG_DOWN. The body is
    // looked for where half of the depth that has come to stand over the ray lies: under a probe that has less over
    // it, over one that has more. A probe in clear air over the heap becomes the sample before, so the skin is then
    // found between it and the body (the bisection below starts from a short stretch); none found, a wisp thinner
    // than a quarter of the step, the sample stays where it was.)
    let aN = v.a * OD_MAX;
    if (pAt >= 0.0 && overN > 0 && pG < SKIN && v.r * 2.0 < ${OVER_F} && v.g < 0.05 && (*r).T > 0.08) {
      // (a slanted ray's step runs far over the land, and a heap it went through can stand over neither of its ends:
      // where the step runs over OVER_RUN m of land (a heap is 200 m and more across: over a shorter run it stands
      // over one of the ends) and nothing has come to stand over its end, the depth of cloud is read once more, over
      // the step's lower height under its middle, OVER_COL times a ray at most and only on its last OVER_COL + 1
      // steps (overLeft: the ray's first steps, the highest, run over the heaps' tops, where no cloud can stand over
      // them, and would spend the reads on nothing). A heap lying wholly under the step's heights is over neither and is
      // not looked for. Not where the sample holds smoke: its depth counts in the volume's too, and a plume would
      // use the ray's searches up on nothing.)
      var aT = aN;
      if (aN - pA <= ${OVER_THR} && overC > 0 && overLeft <= ${OVER_LAST} && (tIn - pAt) * length((*r).d.xz) > ${OVER_RUN}) {
        overC -= 1;
        let pc = (*r).o + (*r).d * (0.5 * (pAt + tIn));
        aT = volAt(vec3f(pc.x, p.y, pc.z)).a * OD_MAX;
      }
      if (aT - pA > ${OVER_THR}) {
        overN -= 1;
        var tA = pAt; var tB = t; let aMid = 0.5 * (aT + pA);
        for (var k = 0; k < ${OVER_PROBES}; k++) {
          let tm = 0.5 * (tA + tB);
          let pm = (*r).o + (*r).d * tm;
          let vm = volAt(pm);
          if (vm.r * 2.0 >= ${OVER_F}) {
            t = tm; p = pm; v = vm;
            // (the depth the body put over the ray, at the body's light density a metre, is how thick it is; a ray going
            // down can be inside it at most that thickness over its fall: a thin low cloud found so stands for that
            // much of the ray, not the whole step, which made a faint mist under the eye a solid grey patch)
            capLen = (aT - pA) / max(R.vol.w * ${LIGHT_THIN} * max(-(*r).d.y, 0.05), 1e-4);
            break;
          }
          if (vm.a * OD_MAX > aMid) { tB = tm; } else { tA = tm; pT = tm; pG = 0.0; pF = vm.r * 2.0; pOd = vm.ba * OD_MAX; }
        }
      }
    }
    pA = aN; pAt = tIn;
  }
  let f = v.r * 2.0; let murk = v.g;
  if (f < 0.01 && murk < 0.004) { pT = t; pG = 0.0; pF = f; pOd = v.ba * OD_MAX; return; }
  // (heavy cloud, a storm's or rain's (over 1), holds far more water than a fair heap: it shades as a much deeper one,
  // dark grey through, its base near black. Here as the volume holds it, under some depth of cloud from above: for
  // the thin cloud and the samples past a skin. A skin takes its column's (heavyCol), whose crown keeps the sun's
  // colour (until build 950 a soaked deck's top was as dark slate as its base))
  // (smoothstep(1.05, 1.8, f) * smoothstep(0.4, 2.5, depth from above) until build 981, for the skin too)
  let heavy = smoothstep(1.05, 1.6, f) * smoothstep(0.15, 1.2, v.a * OD_MAX);
  // (and toward the sun only a little deeper: 4 until build 950, which left even its sunlit flank a twentieth of the
  // sun, charcoal on the sun's side too; at 2 that flank takes the sun's own colour over its dark depths, "give them
  // that hues from the sun")
  var odS = v.b * OD_MAX + 2.0 * heavy; var odK = v.a * OD_MAX + 6.0 * heavy;
  var hv = heavy;
  var d = 0.0; var cs = 0.0; var g = 0.0; var n = 0.5;
  let nearEye = eyeIn * (1.0 - smoothstep(150.0, 600.0, t));
  // (the Sword's cuts: a clean slit along each, while it lives)
  let cut = R.shd.y + R.shd.w > 0.0;
  if (f >= 0.01) {
    let baseMask = smoothstep(14.0, 82.0, p.y - R.vol2.z);
    let er = carved(f, odK, 0.5, t, 0.0, baseMask).y;
    if ((er > 0.02 || nearEye > 0.02) && t < 680.0 && (*r).T > 0.08) {
      let wp = p.xz + R.vol.xy;      // (in the drifting frame: tile 768 m divides VOL_SPAN=6144 and SPM=21504 cleanly)
      // Single cache-hot 32^3-mip tDetail read (128 KB — 64x smaller than 128^3 tShape!), step-matched by noiseFoot
      // so the phone's 8 march steps never alias or speckle while keeping crisp near-field cumulus detail.
      let foot = noiseFoot(t, (*r).pix);
      let dN = f32(textureDimensions(tDetail).x);
      let lodD = max(log2(max(foot * dN / 768.0, 1.0)) + 1.5 * nearEye, 1.0);
      let dn = textureSampleLevel(tDetail, sRep, vec3f(wp.x, p.y * select(1.3, 1.15, ${CLOUD_LUT} > 0.5), wp.y) / 768.0, lodD);
      n = select(dn.r * 0.6 + dn.g * 0.4, dn.r * 0.72 + dn.g * 0.28, ${CLOUD_LUT} > 0.5);
    }
    // the cell's share that is cloud, rounded into heaps (inset + smoothstep); round the eye inside a cloud the body
    // itself is carved into lumps and gaps
    g = carved(f, odK, n, t, nearEye, baseMask).x;
    if (cut) { g *= lanes(p.xz); }
    // (where the noise carves a rim the light gets in: its depths shallower, so carved rims stay bright, not grey)
    cs = smoothstep(0.0, 0.5, er) * select(0.5, 0.35 * (1.0 - 0.75 * heavy), ${CLOUD_LUT} > 0.5);
    // (the outline's softness by the distance, as the carve (ds / 1600 until build 950, a step being about half the
    // distance at the phone's 8); and a little softer where the noise carves, so a dent fades over some metres, not at
    // a march pixel's hard edge)
    // (at most 0.16 from 512 m on; 0.22 until build 981, reached at 704 m: past it outlines spread over 9 to 25 picture
    // points at 800 m, a fuzzy fringe round every far heap (the investigator "clouds", round 2). Nearer, as it was: a
    // sharper near outline, tried on the rig, opened brown holes along a heap's base seen from 50 m.)
    // (at most 0.08 from 256 m on since clouds round 2: flying at 1 to 2 km every heap is that far off, and at 0.16 each
    // stood in a soft fringe, a fog patch on the land more than a cloud (the rig's high1000); the near outline as was)
    let wd = clamp(t / 3200.0, 0.0, ${knob('softmax', 0.08)}) + ${knob('soft', 0.06)} * cs + select(0.0, 0.025 * baseMask, ${CLOUD_LUT} > 0.5);
    // (from 0.22, was 0.12 until build 885: the thin veil outside a body's skin made the small heaps' outlines hazy)
    d = smoothstep(${EDGE0} - wd, ${EDGE1} + wd, g) * min(0.55 + 0.45 * f, 1.4);
  }
  // (inside a cloud, a storm's heavy one above all, the near few hundred metres are capped thin: about 300 m of lit and
  // shaded cloud to see through, never a grey screen)
  // (CLOUD_NEAR, R.slab.y, raises that cap: 0 the old ghost, 0.5 twice as dense, 1 none)
  let sigC = min(d * R.vol.w * near * nearThin(t), mix(1.0, (0.0025 + 0.06 * smoothstep(250.0, 900.0, t)) / max(1.0 - clamp(R.slab.y, 0.0, 1.0), 0.02), eyeIn));
  let sigS = murk * murk * 0.03 * near;
  var tS = t; var dsS = ds;
  // (the depths as the volume stores them, without the heavy cloud's own: a skin works its heaviness out afresh)
  let rawOd = vec2f(v.b * OD_MAX, v.a * OD_MAX);
  if (g >= SKIN && sigC * ds > 1.2) {
    // a solid body: lit at its skin (see SKIN)
    if (pG >= SKIN && pT >= 0.0) {
      // (the sample before was inside it already: what is left of the ray takes the same skin's light)
      tS = pT; odS = pOd.x; odK = pOd.y; skinLit = pLit; hv = pHv;
    } else if ((*r).T > 0.08) {
      var tA = pT; var gA = pG; var odA = pOd; var fA = pF; var known = pT >= 0.0;
      if (!known) { tA = tStart; gA = 0.0; }
      var tB = t; var gB = g; var odB = rawOd; var fB = f;
      for (var k = 0; k < 3; k++) {
        if (known && tB - tA < 56.0) { break; }
        let tm = 0.5 * (tA + tB);
        let pm = (*r).o + (*r).d * tm;
        let vm = volAt(pm);
        let fm = vm.r * 2.0;
        let om = vec2f(vm.b * OD_MAX, vm.a * OD_MAX);
        var gm = carved(fm, om.y, n, tm, nearEye, smoothstep(14.0, 82.0, pm.y - R.vol2.z)).x;
        if (cut) { gm *= lanes(pm.xz); }
        if (gm >= SKIN) { tB = tm; gB = gm; odB = om; fB = fm; } else { tA = tm; gA = gm; odA = om; fA = fm; known = true; }
      }
      let sk = select(1.0, clamp((SKIN - gA) / max(gB - gA, 1e-3), 0.0, 1.0), known);
      tS = mix(tA, tB, sk);
      let od = mix(select(odB, odA, known), odB, sk);
      // The depths a cell stores count its own cloud (half its hop of 72 m toward the sun, half its layer from above):
      // at the skin that cloud lies BEHIND the surface the eye sees. Taken off, a face turned to the sun is lit in
      // full and one turned to the sky is open to it, while a face turned away keeps the depth of the body beyond it.
      let fK = min(mix(select(fB, fA, known), fB, sk), 1.0);
      let sL = R.vol.w * ${LIGHT_THIN};
      odS = max(od.x - 0.45 * sL * 72.0 * fK, 0.0); odK = max(od.y - 0.5 * sL * 34.0 * fK, 0.0);
      // (heavy: by its column, see heavyCol; deeper toward the sun and from above by as much as the skin already lies
      // in it, so a face turned to the sun keeps the sun's light and one open to the sky stays a little open. Until
      // build 981 the +2 and +6 were added whatever the depth, at the step's sample, before the bisection)
      let hk = heavyCol((*r).o + (*r).d * tS, tS);
      hv = max(hk.x, heavy);
      odS += 2.0 * hv * smoothstep(0.5, 3.0, odS);
      odK = max(odK + 6.0 * hv * smoothstep(0.3, 2.5, odK), OD_MAX * hk.y);
      // (and its lower part, belly and base, deep toward the sun as well: under a storm's own body the sun does not
      // reach it, whichever way its face turns. Until build 1016 only from above (hk.y on odK): a skin turned to the
      // sun was lit in full down to the base, and the Gather's storm at 3 s of holding, 800 m off, stood as white
      // puffs once its fringe was lit as its skin (the rig, this round). 3 leaves the base a twentieth of the sun,
      // half of it at half the column's height, its upper flanks and crown the sun's own colour.)
      odS = max(odS, ${HSUN} * hk.y);
      // (the fine lumps of the surface are drawn on after the steps: here the skin takes their mean light and depth)
      if (skinF < 0.0) { skinP = (*r).o + (*r).d * tS; skinF = tS * (*r).pix; }
      skinLit = 0.89;
      odS += 0.72; odK += 0.28;
    }
    pT = tS; pG = SKIN; pOd = vec2f(odS, odK); pLit = skinLit; pHv = hv;
    dsS = max(ds, 60.0);
    skinOn = 1.0;
  } else {
    pT = t; pG = g; pF = f; pOd = rawOd;
    if (g < SKIN) { dsS = min(ds, RIM_LEN); }
    // (thin cloud of a heavy column: as heavy as its skin. Until build 1016 its wisps less so, by the share they are
    // thinned below: at 800 m the outline's softness is 0.16, so the outer half of every outline is such a fringe, and
    // a storm's rim, and every fringe sample the march's dither scatters into its belly, came out near white: the
    // Gather's storm a grey core in a white see-through haze from 400 to 800 m (round 2's "light grey, not dark
    // slate"), light squares in a heavy heap's dark belly (the investigator "gravity and clouds", round 3, in the
    // march's debug colours). The same read, taken first.)
    var hk = vec2f(0.0);
    if (f >= 0.01) { hk = heavyCol(p, t); }
    // (the thinned cloud round an eye inside one lets the light in: white-grey mist, not the dark of a deep body)
    // (and so does a wisp at a body's rim: it took the depth of the body behind it, and stood as a dark crumb on the
    // outline of a heap seen against the sky; not a heavy column's: a storm's rim is not a pale wisp)
    let eyeThin = 0.8 * eyeIn * (1.0 - smoothstep(250.0, 900.0, t));
    let thin = max(eyeThin, 0.6 * (1.0 - smoothstep(0.15, 0.6, d)) * (1.0 - hk.x));
    odS *= 1.0 - thin; odK *= 1.0 - thin;
    // (round an eye inside a heavy cloud its mist as light as before: flown through, a storm is dark enough)
    hv = max(heavy, hk.x * (1.0 - eyeThin));
    odK = max(odK, OD_MAX * hk.y * (1.0 - eyeThin));
    odS = max(odS, ${HSUN} * hk.y * (1.0 - eyeThin));
    // The fringe just outside a body's skin lit as the skin it stands on, the nearer to being skin the more. A ray
    // whose sample fell in the fringe (a band some metres thick round every skin) was lit by the cell's raw depths,
    // darker toward the sun and lighter on the shaded side, and that sample, standing for up to RIM_LEN of the ray,
    // used the ray up: the skin behind it was never found. Which of the two lights a ray got was its jitter's luck, so
    // the picture was a fine mix of the two: dark dots over the sunlit faces, light specks over the shaded ones, rims
    // that end in crumbs (the owner on build 1016: "patchy abd static like"; the investigator "gravity and clouds",
    // round 3, coloured each kind of sample on the rig: every rim a speckled mix of the two; lit as here, the grain
    // of a grey belly 1.94 to 1.39). The skin's own rule (the cell's own share taken off, its heaviness, the mean
    // light of its lumps), worked from the cell's depths; not round an eye inside a cloud, whose mist stays light.
    // (About ten operations a fringe sample, no read.)
    if (f >= 0.01 && ${FRINGE} > 0.0) {
      // (a heavy column's whole fringe so: its outer part taken at its raw depths, the depth of the body behind it,
      // stood as dark crumbs over a storm tower's sunlit face, seen on the rig with the first form of this change)
      let sf = max(smoothstep(${EDGE0} - 0.06, SKIN, g), hk.x) * (1.0 - eyeThin * 1.25) * ${FRINGE};
      let sL = R.vol.w * ${LIGHT_THIN}; let fK = min(f, 1.0);
      var sS = max(rawOd.x - 0.45 * sL * 72.0 * fK, 0.0); var sK = max(rawOd.y - 0.5 * sL * 34.0 * fK, 0.0);
      sS = max(sS + 2.0 * hv * smoothstep(0.5, 3.0, sS), ${HSUN} * hk.y); sK = max(sK + 6.0 * hv * smoothstep(0.3, 2.5, sK), OD_MAX * hk.y);
      odS = mix(odS, sS + 0.72, sf); odK = mix(odK, sK + 0.28, sf); skinLit = mix(1.0, 0.89, sf);
    }
  }
  if (${OVER_CAP} > 0.5 && capLen > 0.0) { dsS = min(dsS, max(capLen, ${OVER_CAPMIN})); }
  odS *= 1.0 - cs; odK *= 1.0 - 0.6 * cs;
  let pS = (*r).o + (*r).d * tS;
  // (the skin of the body, where its water is still thin, and not its underside: from 20 to 90 m over the layer's base)
  skyOpen = 0.9 * (1.0 - eyeIn) * smoothstep(20.0, 90.0, pS.y - R.vol2.z);
  heavyK = hv; relOn = 1.0;
  shade(r, pS, tS, dsS, sigC, sigS, odS, odK);
  skinLit = 1.0; skinOn = 0.0; heavyK = 0.0; relOn = 0.0;
}
// One step of the far sky: the seed map's column. (tStart: where along the ray the step began, m)
// (farW, 0..1: how much the ray is one going down from an eye over the clouds, see KG_DOWN. A far step is hundreds of
// metres to kilometres long and drops through more height than a heap is thick: its one sample fell inside the
// column's cloud on some frames and over or under it on the others, and the far heaps seen from above settled at that
// share. For such a ray the column is held against all the heights the step drops through: where they meet its
// cloud the heap is drawn, where the ray comes into it (its top's light, its near side's distance), over the length
// of the step that lies inside it. The same one read of the seed map. And where the sample's own column holds none,
// one more is read half a step on (FAR2): a far step is also longer than a heap is wide. Faded in over the first
// degrees under the horizon and the first tens of metres over the base: at farW 0 it is the sample's own height and
// column, as ever, and from the ground nothing changes.)
var<private> farW : f32 = 0.0;
fn farStep(r : ptr<function, Ray>, tIn : f32, ds : f32, tStart : f32) {
  var t = tIn;
  var p = (*r).o + (*r).d * t;
  var k = boxFar(p.xz);
  if (k <= 0.0) { return; }
  var c : vec4f;
  var len = ds; var w2 = 1.0;
  if (farW > 0.0) {
    var m = textureSampleLevel(tM, sRep, (p.xz + R.vol2.xy) / SPM, 0.0);
    let yA = (*r).o.y + (*r).d.y * tStart;
    let yHi = mix(p.y, yA, farW); let yLo = mix(p.y, yA + (*r).d.y * ds, farW);
    var base = R.vol2.z + m.y; var top = base + m.z;
    var ov = min(yHi, top - farW * min(20.0, 0.3 * m.z)) - max(yLo, base - 12.0 * (1.0 - farW));
    if ((m.x < 0.01 || ov < 0.0) && ${FAR2} > 0.5 && farW > 0.5) {
      let t2 = tStart + ds * fract((tIn - tStart) / ds + 0.5);
      let p2 = (*r).o + (*r).d * t2;
      let k2 = boxFar(p2.xz);
      if (k2 <= 0.0) { return; }
      m = textureSampleLevel(tM, sRep, (p2.xz + R.vol2.xy) / SPM, 0.0);
      base = R.vol2.z + m.y; top = base + m.z;
      ov = min(yHi, top - farW * min(20.0, 0.3 * m.z)) - max(yLo, base - 12.0 * (1.0 - farW));
      t = t2; p = p2; k = k2; w2 = smoothstep(0.5, 1.0, farW);
    }
    if (m.x < 0.01 || ov < 0.0) { return; }
    let yIn = clamp(min(yHi, top - min(25.0, 0.4 * m.z)), base + min(10.0, 0.25 * m.z), top - min(25.0, 0.4 * m.z));
    let yc = mix(p.y, yIn, farW);
    t = t + (yc - p.y) / (*r).d.y;
    p = (*r).o + (*r).d * t;
    c = farCol(m, yc);
    // (the length of the step inside the cloud; a metre added above and below, so that at farW 0, no heights at all,
    // it is the whole step)
    len = ds * clamp((ov + 1.0) / (yHi - yLo + 1.0), 0.0, 1.0);
  } else {
    c = farAt(p);
  }
  if (c.x <= 0.0) { return; }
  let wd = clamp(ds / 3000.0, 0.0, 0.25);      // (prefiltered by the step: no sparkle from far-apart samples; far relief runs once per ray after loop)
  let d = smoothstep(0.12 - wd, 0.42 + wd, c.x) * min(0.55 + 0.45 * c.x, 1.4);
  // (seen from far off a heap's sun side shows: its depths are taken less deep than the column's)
  // (a storm's: dark, as near, by the same rules as heavyCol: heavy up its column, its top third less; its lower part
  // shaded as under a deep body. smoothstep(1.05, 1.8, c.x) * smoothstep(0.4, 2.5, c.z) until build 981: a far heavy
  // heap's upper half fair)
  let hc = smoothstep(1.1, 1.5, c.x);
  let heavy = hc * mix(1.0, 0.55, smoothstep(0.65, 1.0, c.w));
  let hLow = hc * (1.0 - smoothstep(0.12, 0.6, c.w));
  // (a far heap is seen from its side: the same side light as a near flank gets, on the whole)
  skyOpen = 0.6 * smoothstep(0.05, 0.3, c.w);
  // (and its light is its skin's, as near: looking away from the sun one sees the lit sides, toward it the shaded
  // ones; the column's own depth from its top would make its lower half black, which no heap seen from the side is)
  let face = mix(0.3, 3.2, 0.5 + 0.5 * (*r).cosT);
  heavyK = heavy;
  // (its light turned by its slope as the band's is, see relief() after the far sky in fs: clouds round 3)
  relOn = ${knob('relfar', 1)};
  // (its lower part deep toward the sun too, as near (HSUN); until build 1016 only from above)
  let sg = d * R.vol.w * k;
  // (the second column comes in by what it HIDES, w2 of it, not by its length: one hit of a far step is near opaque
  // whatever its length, and faded by length it came in all at once along a level line 4.3 degrees under the horizon)
  if (w2 < 1.0) { len = -log(max(1.0 - w2 * (1.0 - exp(-sg * len)), 1e-6)) / max(sg, 1e-6); }
  shade(r, p, t, len, sg, 0.0, max(min(c.y, face) + 2.0 * heavy, ${HSUN} * hLow), max(min(c.z, 3.5) + 6.0 * heavy, OD_MAX * hLow));
  heavyK = 0.0; relOn = 0.0;
}
// The far sky from over the clouds (FAR_SCAN): farS 0..1, how much the ray is one going down from an eye over them
// and out of any cloud; 0, the far steps above as ever.
var<private> farS : f32 = 0.0;
// (one run of reads in cloud, one after another: one shade, at its first read p, t, with the column c there (x the
// densest read's), over the run's length len and its optical depth od; the light as a far step's, farStep)
fn farRun(r : ptr<function, Ray>, p : vec3f, t : f32, c : vec4f, len : f32, od : f32) {
  cbFlush(r, t);
  let hc = smoothstep(1.1, 1.5, c.x);
  let heavy = hc * mix(1.0, 0.55, smoothstep(0.65, 1.0, c.w));
  let hLow = hc * (1.0 - smoothstep(0.12, 0.6, c.w));
  skyOpen = 0.6 * smoothstep(0.05, 0.3, c.w);
  let face = mix(0.3, 3.2, 0.5 + 0.5 * (*r).cosT);
  heavyK = heavy;
  relOn = ${knob('relfar', 1)};
  shade(r, p, t, len, od / max(len, 1e-3), 0.0, max(min(c.y, face) + 2.0 * heavy, ${HSUN} * hLow), max(min(c.z, 3.5) + 6.0 * heavy, OD_MAX * hLow));
  heavyK = 0.0; relOn = 0.0;
}
// (tA, tB: the far stretch, as the far steps'. Its part between the far clouds' highest top and lowest base, walked
// block by block over the far map, at most FAR_CELLS blocks; in each, only the heights between its block's lowest base
// and highest top, read every FAR_SP m at the ray's own height, each read slid by the jitter within its own share; at
// most nf * FAR_RPS reads and nf shades (nf: the far steps' number). Nearer the horizon (farS under 1) the reads fewer
// and spread over the whole stretch, nf of them at farS 0, as the far steps.)
fn farScan(r : ptr<function, Ray>, ro : vec3f, rd : vec3f, tA : f32, tB : f32, jit : f32) {
  var tc = max(tA, (R.drC.w - 60.0 - ro.y) / rd.y);
  let t1 = min(tB, (R.slab.z + 20.0 - ro.y) / rd.y);
  if (t1 <= tc) { return; }
  let nf = max(R.slab.x, 1.0);
  let nMax = mix(nf, nf * ${FAR_RPS}, farS);
  let sp = max(${FAR_SP}, mix((t1 - tc) / nMax, ${FAR_SP}, farS));
  let gk = ${FAR_MAP_N}.0 / SPM;
  let g0 = (ro.xz + R.vol2.xy) * gk;
  let dg = rd.xz * gk;
  let up = dg >= vec2f(0.0);
  let sdg = select(min(dg, vec2f(-1e-9)), max(dg, vec2f(1e-9)), up);
  var cell = vec2i(floor(g0 + dg * tc));
  let stp = select(vec2i(-1), vec2i(1), up);
  var tN = (vec2f(cell) + select(vec2f(0.0), vec2f(1.0), up) - g0) / sdg;
  let tD = abs(vec2f(1.0) / sdg);
  var reads = 0.0; var shades = 0.0;
  var gT = -1.0; var gP = vec3f(0.0); var gC = vec4f(0.0); var gL = 0.0; var gO = 0.0;
  var done = false;
  for (var i = 0; i < ${FAR_CELLS}; i++) {
    let tb = min(min(tN.x, tN.y), t1);
    // (x the block's lowest base, y its highest top, against the layer's base; none: x 1e4, y -1e4)
    var lh = vec2f(-1e4, 1e4);
    if (${FAR_MAP} > 0.5) { lh = textureLoad(tF, cell & vec2i(${FAR_MAP_N - 1}), 0).xy; }
    let a = max(tc, (R.vol2.z + lh.y - ro.y) / rd.y);
    let b = min(tb, (R.vol2.z + lh.x - 20.0 - ro.y) / rd.y);
    if (b > a) {
      let n = max(i32(round((b - a) / sp)), 1);
      let sl = (b - a) / f32(n);
      let wd = clamp(sl / 3000.0, 0.0, 0.25);
      for (var k = 0; k < n; k++) {
        if (reads >= nMax - 0.001) { done = true; break; }
        reads += 1.0;
        let t = a + (f32(k) + jit) * sl;
        let p = ro + rd * t;
        let kb = boxFar(p.xz);
        var c = vec4f(0.0); var od = 0.0;
        if (kb > 0.0) {
          c = farAt(p);
          if (c.x > 0.0) { od = smoothstep(0.12 - wd, 0.42 + wd, c.x) * min(0.55 + 0.45 * c.x, 1.4) * R.vol.w * kb * sl; }
        }
        if (od > 1e-4) {
          if (gT < 0.0) {
            if (shades >= nf) { done = true; break; }
            gT = t; gP = p; gC = c; gL = 0.0; gO = 0.0; shades += 1.0;
          }
          gC.x = max(gC.x, c.x); gL += sl; gO += od;
          if ((*r).T * exp(-gO) < 0.04) { done = true; break; }
        } else if (gT >= 0.0) {
          farRun(r, gP, gT, gC, gL, gO); gT = -1.0;
        }
      }
    }
    if (done) { break; }
    if (gT >= 0.0) { farRun(r, gP, gT, gC, gL, gO); gT = -1.0; }
    if ((*r).T < 0.04 || tb >= t1) { break; }
    tc = tb;
    if (tN.x < tN.y) { cell.x += stp.x; tN.x += tD.x; } else { cell.y += stp.y; tN.y += tD.y; }
  }
  if (gT >= 0.0) { farRun(r, gP, gT, gC, gL, gO); }
}
// (t where a ray meets the slab y in [lo, hi]: x enter, y leave; leave < enter if never)
fn slabT(ro : vec3f, rd : vec3f, lo : f32, hi : f32, maxd : f32) -> vec2f {
  if (abs(rd.y) > 1e-5) {
    let ta = (lo - ro.y) / rd.y; let tb = (hi - ro.y) / rd.y;
    return vec2f(max(min(ta, tb), 0.0), min(max(ta, tb), maxd));
  }
  if (ro.y > lo && ro.y < hi) { return vec2f(0.0, maxd); }
  return vec2f(0.0, -1.0);
}
// (t where a ray leaves the square of half side h round the box's middle, looking along xz)
fn squareOut(ro : vec3f, rd : vec3f, h : f32) -> f32 {
  let c = vec2f(R.vol2.w);
  let inv = 1.0 / (rd.xz + vec2f(1e-7));
  let ta = (c - h - ro.xz) * inv; let tb = (c + h - ro.xz) * inv;
  let tf = max(ta, tb);
  return max(min(tf.x, tf.y), 0.0);
}
// The storms' thunderclouds (CB in cloudbody.js), drawn by the march on their own, near or far: a storm's slot
// (window m: its middle, its radius, the tower's height), the wind aloft, the tower's radius, the middle and radius
// of the upright cylinder that holds it all.
struct Cb { c : vec2f, H : f32, Rt : f32, wd : vec2f, mid : vec2f, reach : f32 }
fn cbAt(i : i32) -> Cb {
  let st = R.cb[i];
  var o : Cb;
  o.c = st.xy; o.H = max(st.w, 1.0); o.Rt = cbRadius(st.z, st.w);
  o.wd = normalize(F.wind.xy + vec2f(1e-4, 0.0));
  o.mid = cbMid(o.c, o.Rt, o.wd); o.reach = cbReach(o.Rt);
  return o;
}
// (where a ray meets that cylinder: x in, y out; out under in if it misses)
fn cbBox(ro : vec3f, rd : vec3f, k : Cb, maxd : f32) -> vec2f {
  let oq = ro.xz - k.mid; let dq = rd.xz;
  let A = max(dot(dq, dq), 1e-8); let B = dot(oq, dq); let C = dot(oq, oq) - k.reach * k.reach;
  let disc = B * B - A * C;
  if (disc <= 0.0) { return vec2f(1.0, -1.0); }
  let sq = sqrt(disc);
  let sl = slabT(ro, rd, R.vol2.z - 10.0, R.vol2.z + k.H * 1.12, maxd);
  return vec2f(max(max((-B - sq) / A, sl.x), 0.0), min((-B + sq) / A, sl.y));
}
fn cbField(k : Cb, p : vec3f) -> f32 { return cbInside(p.xz - k.c, (p.y - R.vol2.z) / k.H, k.H, k.Rt, k.wd); }
// Where along the ray its skin may begin (1e9: the ray misses it): from where the ray enters the cylinder, by
// strides as long as the way to the skin less the bulges' reach (cbInside is about the distance to the skin).
fn cbTrace(ro : vec3f, rd : vec3f, k : Cb, maxd : f32) -> f32 {
  let bx = cbBox(ro, rd, k, maxd);
  if (bx.y <= bx.x) { return 1e9; }
  var t = bx.x;
  for (var j = 0; j < 28; j++) {
    let s = cbField(k, ro + rd * t);
    if (s > -CB_SKIN) { return t; }
    t += max((-s - CB_SKIN) * k.Rt * 0.85, 10.0);
    if (t > bx.y) { return 1e9; }
  }
  return 1e9;
}
// Its bulges at a spot, -0.75..0.75: big billows a third of the tower's radius across and smaller ones on them,
// rising through it (the cells' updrafts), fewer and softer in the anvil; as fine as the picture holds there.
fn cbBump(k : Cb, p : vec3f, foot : f32, hn : f32) -> f32 {
  let q = p.xz - k.c;
  let c = vec3f(q.x, p.y - R.vol2.z - F.cam.w * 7.0, q.y);
  let s1 = 1.5 * k.Rt; let s2 = 0.55 * k.Rt;
  let n1 = textureSampleLevel(tShape, sRep, c / s1, max(log2(max(foot * f32(textureDimensions(tShape).x) / s1, 1.0)), 1.0)).r;
  let n2 = textureSampleLevel(tDetail, sRep, c / s2 + vec3f(0.37, 0.11, 0.73), max(log2(max(foot * f32(textureDimensions(tDetail).x) / s2, 1.0)), 1.0)).r;
  return ((n1 - 0.5) * 1.15 + 0.22 * (n2 - 0.5)) * (1.0 - 0.45 * cbAnvil(hn));
}
// (how far toward the sun from q, sideways, to the rim of a round column of radius Rw whose middle is q0: xz metres)
fn cbChord(q : vec2f, q0 : vec2f, Rw : f32, sh : vec2f) -> f32 {
  let v = q - q0; let qs = dot(v, sh);
  return max(-qs + sqrt(max(Rw * Rw - dot(v, v) + qs * qs, 0.0)), 0.0);
}
// The march through one: from its skin on, steps of a few dozen metres growing as they go (the ray is mostly spent
// within the first hundred metres of so dense a cloud), stepping over clear air in strides. Each sample is lit from
// the shape itself: toward the sun the way out through the tower's side (or the anvil's) or up through its top, from
// above the cloud up to the top; its flanks see the sky beside them.
fn cbMarch(r : ptr<function, Ray>, k : Cb, tIn : f32, jit : f32, maxd : f32) {
  let bx = cbBox((*r).o, (*r).d, k, maxd);
  let tEnd = bx.y;
  let sL = R.vol.w * ${LIGHT_THIN};
  let sd = F.sunDir.xyz; let sl = max(length(sd.xz), 0.05); let sh = sd.xz / sl; let sy = max(sd.y, 0.05);
  var ds = clamp(k.Rt * 0.03, 16.0, 60.0);
  var t = tIn;
  for (var j = 0; j < 16; j++) {
    let tt = t + ds * jit;
    if (tt > tEnd || (*r).T < 0.01) { break; }
    let p = (*r).o + (*r).d * tt;
    let q = p.xz - k.c; let hy = p.y - R.vol2.z; let hn = hy / k.H;
    let si = cbInside(q, hn, k.H, k.Rt, k.wd);
    if (si < -CB_SKIN) { t += max((-si - CB_SKIN) * k.Rt * 0.85, ds); continue; }
    var bump = 0.0;
    if (si < CB_SKIN) { bump = cbBump(k, p, tt * (*r).pix, hn); }
    var f = cbCloud(si, bump);
    if (R.shd.y + R.shd.w > 0.0) { f *= lanes(p.xz); }
    if (f > 0.002) {
      let water = cbWater(hn); let heavy = smoothstep(1.05, 1.8, water);
      let d = f * min(0.55 + 0.45 * water, 1.4);
      let aK = cbAnvil(hn);
      let ct = k.c + k.wd * (${CB.lean} * k.Rt * hn);
      let Rw = k.Rt * (1.12 - 0.22 * smoothstep(0.0, 0.5, hn));
      let ca = k.c + k.wd * ((${CB.lean} + 0.5 * (${CB.far} - ${CB.back})) * k.Rt);
      let side = mix(cbChord(p.xz, ct, Rw, sh), cbChord(p.xz, ca, 1.5 * k.Rt, sh), aK) / sl;
      let up = max(k.H * 1.04 - hy, 0.0);
      // (a bulge's own shade: the cloud a little way toward the sun of it, when the spot is near the skin)
      var own = 0.0;
      if (si < CB_SKIN) {
        let ps = p + sd * (0.1 * k.Rt);
        let hs = (ps.y - R.vol2.z) / k.H;
        own = cbCloud(cbInside(ps.xz - k.c, hs, k.H, k.Rt, k.wd), cbBump(k, ps, tt * (*r).pix, hs)) * 0.05 * k.Rt;
      }
      let odS = min((min(side, up / sy) * 0.5 + own) * sL, OD_MAX) + 1.5 * heavy;      // (2.5 until build 950: see bandStep)
      let odK = min(up * sL, OD_MAX) + 6.0 * heavy;
      skyOpen = 0.85 * (1.0 - smoothstep(0.0, 0.25, si + 0.28 * bump));
      heavyK = heavy;
      let first = skinF < 0.0 && f > 0.5;
      if (first) { skinP = p; skinF = tt * (*r).pix; }
      skinOn = select(0.0, 1.0, si < 0.15);
      shade(r, p, tt, ds, d * R.vol.w * nearThin(tt), 0.0, odS, odK);
      skinOn = 0.0; heavyK = 0.0;
    }
    t += ds;
    ds = min(ds * 1.25, 0.08 * k.Rt);
  }
}
// The thunderclouds a ray meets, where each one's skin may begin along it (1e9: none, or already drawn): each is
// drawn when the other steps reach it (cbFlush), so a cloud in front of it is drawn in front, one behind, behind.
var<private> cbT : array<f32, 3> = array<f32, 3>(1e9, 1e9, 1e9);
var<private> cbJit : f32 = 0.0;
var<private> cbMaxd : f32 = 0.0;
fn cbFlush(r : ptr<function, Ray>, tLim : f32) {
  for (var n = 0; n < 3; n++) {
    var best = -1; var bt = tLim;
    for (var i = 0; i < 3; i++) { if (cbT[i] < bt) { bt = cbT[i]; best = i; } }
    if (best < 0) { return; }
    cbT[best] = 1e9;
    if ((*r).T > 0.01) { cbMarch(r, cbAt(best), bt, cbJit, cbMaxd); }
  }
}
// The storms' rain: for each shaft (a round column under the storm, from the ground up to its base), one sample where
// the ray passes nearest its middle, covering the whole stretch of the ray inside it, near or far (out to maxd), as
// grey curtains in streaks.
fn rainShafts(r : ptr<function, Ray>, ro : vec3f, rd : vec3f, maxd : f32) {
  let top = R.vol2.z - 20.0;
  let vs = slabT(ro, rd, R.vol.z, top, maxd);
  if (vs.y <= vs.x) { return; }
  let h2 = max(dot(rd.xz, rd.xz), 1e-6);
  for (var k = 0; k < 4; k++) {
    let rs = R.rain[k];
    if (rs.w <= 0.0) { continue; }
    let Rs = rs.z * 0.8;
    let tc = dot(rs.xy - ro.xz, rd.xz) / h2;
    let dc = distance(ro.xz + rd.xz * tc, rs.xy);
    if (dc >= Rs) { continue; }
    let hw = sqrt(Rs * Rs - dc * dc) / sqrt(h2);
    let t0 = max(max(tc - hw, vs.x), 0.0); let t1 = min(tc + hw, vs.y);
    if (t1 <= t0 || (*r).T < 0.01) { continue; }
    let t = 0.5 * (t0 + t1); let p = ro + rd * t;
    let rp = vec3f(p.x + F.world.x, p.y * 0.04 + F.cam.w * 3.0, p.z + F.world.y) / vec3f(90.0, 3.0, 90.0);
    let n = textureSampleLevel(tDetail, sRep, rp, log2(max(t * (*r).pix * f32(textureDimensions(tDetail).x) / 90.0, 1.0)));
    let rk = rs.w * (1.0 - smoothstep(0.35, 0.8, dc / max(rs.z, 1.0)));
    let sigR = rk * (0.25 + 0.75 * smoothstep(0.35, 0.7, n.r)) * 0.0014;
    skyOpen = 0.0;
    // (under its cloud: as deep from above as the storm is hard; 0, 0 until build 981, the open sky's light)
    shadeR(r, p, t, t1 - t0, 0.0, 0.0, sigR, OD_MAX * 0.5, OD_MAX * rs.w);
  }
}
// Under the band: the murk (smoke, steam, fog) in the volume, 4 steps.
fn murkStretch(r : ptr<function, Ray>, ro : vec3f, rd : vec3f, lo : f32, nearEnd : f32, jit : f32) {
    let mb = slabT(ro, rd, R.vol.z, lo, nearEnd);
    let len = mb.y - mb.x;
    if (len > 1.0) {
      var prev = mb.x;
      for (var i = 0; i < 4; i++) {
        let tn = mb.x + len * pow((f32(i) + 1.0) / 4.0, 1.5);
        let ds = tn - prev;
        let t = prev + ds * jit;
        let p = ro + rd * t;
        let vv = volAt(p);
        let f = vv.r * 2.0;
        skyOpen = 0.0;
        shade(r, p, t, ds, smoothstep(0.12, 0.42, f) * R.vol.w * 0.6 * nearThin(t), vv.g * vv.g * 0.03, vv.b * OD_MAX, vv.a * OD_MAX);
        prev = tn;
      }
    }
}
fn relief(r : ptr<function, Ray>, ro : vec3f, rd : vec3f) {
  if (relW <= 0.06) { return; }
  let tR = relT / relW;
  let pR = ro + rd * tR;
  let kF = boxFar(pR.xz);
  var gb = vec3f(0.0);
  if (kF < 1.0) {
    // 4-tap forward difference (33% fewer 3D volume reads than 6-tap central diff with identical macro cloud normal!)
    let ev = ${knob('relev', 64)}; let ey = ${knob('reley', 40)};
    let v0 = volAt(pR).r;
    gb = vec3f(volAt(pR + vec3f(ev, 0.0, 0.0)).r - v0,
               (volAt(pR + vec3f(0.0, ey, 0.0)).r - v0) * (ev / ey),
               volAt(pR + vec3f(0.0, 0.0, ev)).r - v0) * 2.0;
  }
  let gl = length(gb);
  // (where the body gives no slope, deep in a wide heap or on a broad flat top: facing up)
  var Nb = normalize(-gb + vec3f(0.0, 0.004, 0.0) * (1.0 - smoothstep(0.002, 0.01, gl)));
  // (how high in its heap the place stands: the seed map's base and thickness there; see the hollows below)
  let ms = textureSampleLevel(tM, sRep, (pR.xz + R.vol2.xy) / SPM, 0.0);
  let hf = clamp((pR.y - (R.vol2.z + ms.y)) / max(ms.z, 20.0), 0.0, 1.0);
  // (clouds round 3: the far sky's heaps, past the volume, drawn from the seed map's columns (farStep): their slope
  // from the seed map, a dome on an upright side, facing out from the heap's middle (where its cover falls) low down
  // and up at its crown. Until now the far sky had no slope: from 1 or 2 km up, past about 3 km every heap was
  // flat white again, and seen across the land from the ground the far ones were pale flat lumps.)
  if (kF > 0.0) {
    let eF = 120.0;
    let mx = textureSampleLevel(tM, sRep, (pR.xz + vec2f(eF, 0.0) + R.vol2.xy) / SPM, 0.0).x;
    let mz = textureSampleLevel(tM, sRep, (pR.xz + vec2f(0.0, eF) + R.vol2.xy) / SPM, 0.0).x;
    let g2 = vec2f(mx - ms.x, mz - ms.x);
    let hd = -g2 / max(length(g2), 1e-5) * smoothstep(0.004, 0.03, length(g2));
    let NbF = normalize(vec3f(hd.x, 0.0, hd.y) * sqrt(max(1.0 - hf * hf, 0.0)) + vec3f(0.0, max(hf, 0.15), 0.0));
    Nb = normalize(mix(Nb, NbF, kF));
  }
  let wq = pR.xz + R.vol.xy;
  let k = 1.0 - eyeIn;
  if (${CLOUD_LUT} > 0.5) {
    // Cloud v4 Studio Dual-Scale Relief (still ONLY 2 cache-hot reads per ray = locked 30 fps on S23 Ultra!):
    //   Read 1: tShape (64^3 mip 1 = 1 MB from 256^3 fluid sim) -> towering cauliflower domes + crisp 3D normals
    //   Read 2: tDetail (32^3 mip 1 = 128 KB) -> .r crisp secondary cauliflower ridges + .b 512-ray 3D volumetric AO!
    let BS = ${knob('relbs', 768)};
    let sN = f32(textureDimensions(tShape).x);
    let lb = max(log2(max(tR * (*r).pix * sN / BS, 1.0)) + 0.35, ${knob('rellb', 1.45)});
    let qb = vec3f(wq.x, pR.y * 1.15, wq.y) / BS;
    let sb = textureSampleLevel(tShape, sRep, qb, lb);
    let b0 = sb.r;
    // Skip extra 3D detail fetch past 2.2 km or in far sky to keep L2 cache hot on S23 Ultra!
    var detR = b0; var aoBaked = b0;
    if (kF < 0.5 && tR < 2200.0) {
      let det = textureSampleLevel(tDetail, sRep, qb * 1.65, max(lb - 0.3, 1.2));
      detR = det.r; aoBaked = det.b;
    }
    var gbig : vec3f;
    if (${BAKED_GRAD} > 0.5) {
      let mipGain = exp2(0.26 * min(lb, 1.6));
      gbig = (sb.gba * 2.0 - 1.0) * (${SHAPE_GRAD_GAIN.toFixed(1)} * mipGain / BS) * vec3f(1.0, 1.15, 1.0);
    } else {
      let eb = BS / sN * exp2(lb);
      gbig = (vec3f(textureSampleLevel(tShape, sRep, qb + vec3f(eb, 0.0, 0.0) / BS, lb).r,
                    textureSampleLevel(tShape, sRep, qb + vec3f(0.0, eb * 1.15, 0.0) / BS, lb).r,
                    textureSampleLevel(tShape, sRep, qb + vec3f(0.0, 0.0, eb) / BS, lb).r) - vec3f(b0)) / eb;
    }
    let AB = ${knob('relbig', 300)} * (1.0 - 0.30 * smoothstep(2600.0, 7800.0, tR));
    let N = normalize(Nb - AB * (gbig - Nb * dot(gbig, Nb)));
    let ndl = dot(N, F.sunDir.xyz);
    let litK = smoothstep(-0.42, 0.68, ndl);
    let crest = (detR - 0.48) * (1.0 - 0.55 * smoothstep(2000.0, 6800.0, tR));
    // Clean sunlit ivory cumulus tops + realistic airy silver-blue shaded undersides (NO charcoal soot blotches!)
    let sunFac = mix(${knob('relsh', 0.36)}, ${knob('rellit', 1.44)}, litK) * (1.0 + 0.18 * crest * (0.4 + 0.6 * litK));
    let skyFac = 1.0 + ${knob('relsky', 0.30)} * N.y;
    let aoW = smoothstep(-0.48, 0.18, N.y) * (1.0 - smoothstep(2600.0, 6800.0, tR) * ${knob('aofar', 0.45)});
    let cav = smoothstep(0.14, 0.84, aoBaked * 0.70 + b0 * 0.20 + detR * 0.10);
    let ao = 1.0 - aoW * (1.0 - mix(${knob('aolo', 0.64)}, 1.0, smoothstep(0.0, ${knob('aotop', 0.82)}, hf)) * mix(${knob('cavlo', 0.66)}, 1.0, cav));
    let lowSun = (1.0 - smoothstep(0.12, 0.44, F.sunDir.y)) * (1.0 - smoothstep(0.55, 0.90, F.sunDir.w));
    let litWarm = mix(vec3f(1.06, 1.02, 0.94), vec3f(1.20, 0.98, 0.78), lowSun);
    let shdCool = mix(vec3f(0.84, 0.91, 1.10), vec3f(0.78, 0.86, 1.14), lowSun);
    ${clearLight?`// Reuse the existing slope, altitude and shadow samples. White
    // sunlit crests pick up blue skylight in their folds. Leave the
    // heavy columns and the lightning inside them at their storm values.
    let fair=clearDay()*(1.-smoothstep(1.,1.22,ms.x));
    let crestLight=mix(vec3f(.94,1.04,1.21),vec3f(1.08,1.19,1.36),litK);`:''}
    let dirTint = mix(shdCool, litWarm, litK)${clearLight?' * mix(vec3f(1.),crestLight,fair)':''};
    let bellyMask = (1.0 - smoothstep(0.0, 0.38, hf)) * smoothstep(0.25, -0.45, N.y) * max(F.sunDir.y, 0.08);
    let gBounce = mix(vec3f(1.0), clamp(F.pal[5].rgb * 1.30 + vec3f(0.32), vec3f(0.84), vec3f(1.18)), bellyMask * 0.35);
    let ambTint = mix(shdCool * vec3f(1.01, 1.01, 1.00), vec3f(1.04, 1.04, 1.03), clamp(0.5 + 0.5 * N.y, 0.0, 1.0)) * gBounce${clearLight?' * (1.+vec3f(.11,.17,.22)*fair)':''};
    (*r).C += k * ((relDir * dirTint * sunFac * mix(1.0, ao, ${knob('aod', 0.72)}) + relAmb * ambTint * skyFac * ao) - relDir - relAmb);
  } else {
    let dN = f32(textureDimensions(tDetail).x);
    let lv = max(log2(max(tR * (*r).pix * dN / 384.0, 1.0)) + 0.7, ${knob('rellv', 2)} + log2(max(dN / 32.0, 1.0)));
    let e = (384.0 / dN) * 0.75 * exp2(lv);
    let q0 = vec3f(wq.x, pR.y * 1.2, wq.y) / 384.0;
    let a0 = textureSampleLevel(tDetail, sRep, q0, lv);
    let ax = textureSampleLevel(tDetail, sRep, q0 + vec3f(e, 0.0, 0.0) / 384.0, lv);
    let ay = textureSampleLevel(tDetail, sRep, q0 + vec3f(0.0, e * 1.2, 0.0) / 384.0, lv);
    let az = textureSampleLevel(tDetail, sRep, q0 + vec3f(0.0, 0.0, e) / 384.0, lv);
    let n0 = a0.r * 0.6 + a0.g * 0.4;
    let gn = (vec3f(ax.r * 0.6 + ax.g * 0.4, ay.r * 0.6 + ay.g * 0.4, az.r * 0.6 + az.g * 0.4) - vec3f(n0)) / e;
    let A = ${knob('relief', 28)} * (1.0 - 0.6 * smoothstep(1500.0, 3000.0, tR));
    let BS = ${knob('relbs', 560)};
    let sN = f32(textureDimensions(tShape).x);
    let lb = max(log2(max(tR * (*r).pix * sN / BS, 1.0)) + 0.5, ${knob('rellb', 1)});
    let qb = vec3f(wq.x, pR.y * 1.3, wq.y) / BS + vec3f(0.29, 0.63, 0.17);
    let sb = textureSampleLevel(tShape, sRep, qb, lb);
    let b0 = sb.r;
    let eb = BS / sN * exp2(lb);
    let gbig = (vec3f(textureSampleLevel(tShape, sRep, qb + vec3f(eb, 0.0, 0.0) / BS, lb).r,
                      textureSampleLevel(tShape, sRep, qb + vec3f(0.0, eb * 1.3, 0.0) / BS, lb).r,
                      textureSampleLevel(tShape, sRep, qb + vec3f(0.0, 0.0, eb) / BS, lb).r) - vec3f(b0)) / eb;
    let AB = ${knob('relbig', 220)} * (1.0 - 0.5 * smoothstep(2000.0, 3500.0, tR));
    let N = normalize(Nb - A * (gn - Nb * dot(gn, Nb)) - AB * (gbig - Nb * dot(gbig, Nb)));
    let ndl = dot(N, F.sunDir.xyz);
    let sunFac = mix(${knob('relsh', 0.28)}, ${knob('rellit', 1.22)}, smoothstep(-0.5, 0.75, ndl));
    let skyFac = 1.0 + ${knob('relsky', 0.22)} * N.y;
    let aoW = smoothstep(-0.45, 0.15, N.y) * (1.0 - smoothstep(2000.0, 3000.0, tR) * ${knob('aofar', 0.5)});
    let ao = 1.0 - aoW * (1.0 - mix(${knob('aolo', 0.55)}, 1.0, smoothstep(0.0, ${knob('aotop', 0.85)}, hf)) * mix(${knob('cavlo', 0.75)}, 1.0, smoothstep(0.25, 0.75, mix(n0, b0, ${knob('cavb', 0.5)}))));
    (*r).C += k * ((relDir * sunFac * mix(1.0, ao, ${knob('aod', 0.7)}) + relAmb * skyFac * ao) - relDir - relAmb);
  }
}
// The body's column map at a spot (sim.js CK, cloudbody.js CLOUD_BLOCKS): the lowest and highest height (window y) any
// cloud of the block of columns there reaches, over those columns and the 2 round them (xy) and the 5 round them (zw,
// for a segment longer than the map's block); none: x over y. Its texels are 192 m, in the body's own drifting frame
// (the same place as volAt's); one load, no filtering.
fn colAt(q : vec2f) -> vec4f {
  let c = textureLoad(tK, vec2i(floor((q + R.vol.xy) * (${COL_N}.0 / VOL_SPAN))) & vec2i(${COL_N - 1}), 0);
  return vec4f(R.vol.z) + VOL_H * c;
}
const MAXD = 46000.0;
@fragment fn fs(v : SOut) -> MOut {
  let hp = floor(v.pos.xy) * 2.0 + R.sub.xy + 0.5;
  let ndc = vec2f(hp.x / R.sub.z * 2.0 - 1.0, 1.0 - hp.y / R.sub.w * 2.0);
  let a = F.invViewProj * vec4f(ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(ndc, 0.25, 1.0);
  let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  var r : Ray;
  r.o = F.cam.xyz; r.d = rd; r.C = vec3f(0.0); r.T = 1.0; r.d0 = -1.0; r.dsum = 0.0; r.wsum = 0.0; r.dyn = 0.0;
  r.air = airColor(-rd); r.cosT = dot(rd, F.sunDir.xyz); r.pix = F.misc.w * 4.0 * R.drC.z;
  r.lutV = 1.0 - sqrt(clamp(0.5 * (1.0 - r.cosT), 0.0, 1.0));
  if (${CLOUD_LUT} > 0.5) { r.ph = vec3f(0.0); } else { r.ph = vec3f(sunPhase(r.cosT, 1.0), sunPhase(r.cosT, 0.6), sunPhase(r.cosT, 0.36)); }
  r.smokePh = hg4(r.cosT, 0.5);
  r.powderK = 0.75 * (0.5 - 0.5 * r.cosT);
  r.ambTop = F.skyTop.rgb * 0.75 + F.skyMid.rgb * 0.5;
  r.ambLow = mix(r.ambTop, vec3f(lum3(r.ambTop)), select(0.7, 0.40, ${CLOUD_LUT} > 0.5)) * select(0.42, 0.46, ${CLOUD_LUT} > 0.5) + F.fog.rgb * select(0.05, 0.06, ${CLOUD_LUT} > 0.5);
  // (the land's own light on the undersides, more the brighter the land: R.shadow.w, the place's figure (bounce in
  // main.js CLOUDS). The clouds stand 100 m over it now (70 until build 950): over snow their bellies are pale, over grass grey.)
  r.ambLow += (F.sunColor.rgb * (F.sunColor.a * 0.5 * max(F.sunDir.y, 0.0)) + F.skyMid.rgb * 0.4) * R.shadow.w;
  r.ambSide = (F.skyHorizon.rgb + F.skyMid.rgb) * 0.5;
  let bq = vec2i(floor(v.pos.xy)) & vec2i(63);
  let si = u32(R.sub.x + 2.0 * R.sub.y);
  let strat = select(select(0.75, 0.5, si == 3u), select(0.0, 0.25, si == 1u), si < 2u);
  let jit = fract(textureLoad(tBlue, bq, 0).r + strat + f32(((u32(F.misc.x) >> 2u) * 2654435769u) >> 8u) / 16777216.0);
  let ro = r.o;
  eyeIn = v.eye;
  eyeK = eyeIn * (1.0 - clamp(R.slab.y, 0.0, 1.0));
  let maxd = min(MAXD, 1.9 * max(F.skyMid.w, 8000.0));
  // (how much the ray is one going down from an eye over the clouds' base here, 0..1: see KG_DOWN)
  let fromAbove = smoothstep(${FA0}, ${FA1}, -rd.y) * smoothstep(F.sky[3].z + 60.0, F.sky[3].z + 180.0, ro.y);
  // (such a ray's steps start at the top of the cloud that can stand near, R.hv.y, where the band is kept taller
  // than that for a storm far off: engine.js cloudTopDown. In fair weather the two are the same height.)
  let lo = R.band.x; let hi = mix(R.band.y, min(R.band.y, R.hv.y), ${TOP_DOWN} * fromAbove * (1.0 - eyeIn));
  let band = slabT(ro, rd, lo, hi, maxd);
  let nearEnd = squareOut(ro, rd, NEAR_OUT);
  let farStart = squareOut(ro, rd, NEAR_IN);
  let N = i32(F.sky[3].w);
  farW = ${FAR_PRE} * smoothstep(0.03, 0.12, -rd.y) * smoothstep(20.0, 80.0, ro.y - F.sky[3].z);
  // (the far sky's scan: from over the clouds' base and out of cloud only, see FAR_SCAN; else the far steps as ever)
  farS = select(0.0, ${FAR_SCAN} * ${FAR_PRE} * smoothstep(${FS0}, ${FS1}, -rd.y) * smoothstep(20.0, 80.0, ro.y - F.sky[3].z), eyeIn <= 0.0);
  // the storms' thunderclouds: where along the ray each may begin
  cbJit = jit; cbMaxd = maxd;
  for (var i = 0; i < 3; i++) { if (R.cb[i].z > 0.0 && R.cb[i].w > 1.0) { cbT[i] = cbTrace(ro, rd, cbAt(i), maxd); } }
  // the stretches in the order the ray meets them: from under the band, the murk first; from in or over it, the band
  let murkFirst = ro.y < lo;
  if (murkFirst) { murkStretch(&r, ro, rd, lo, nearEnd, jit); }
  // (from under the rain's top the curtains stand between the eye and the storm's base: they come before the band,
  // else a ray that met the heavy base near by was used up first and the rain under it was not drawn)
  let rainFirst = ro.y < R.vol2.z - 20.0;
  if (rainFirst && R.band.w > 0.5 && r.T > 0.01) { rainShafts(&r, ro, rd, maxd); }
  // the band, in the volume: N steps, finer near, from where the ray enters it
  {
    let t0 = band.x; let t1 = min(band.y, nearEnd);
    let len = t1 - t0;
    if (len > 1.0 && r.T > 0.01) {
      // How many of the N steps this ray's stretch gets. The band's floor is the lowest base anywhere in the near
      // box, and since each cloud's base follows its own land that is some tens of metres UNDER an eye on the ground
      // (the prairie's start: the eye at 47 m, the floor at 2): every ray starts inside the band, and the rays that
      // go down, half the picture, spent all N steps in the 45 m of clear air under the eye and on under the land,
      // where before the fuller sky they took none (the old base stood over the eye). So: a short stretch gets a
      // step for every 60 m of it and three more (a cell of the volume is 48 m); and a ray going down from under
      // the base over the eye's own land
      // (F.sky[3].z: it can meet only cloud standing lower than the eye, over lower land far off, and the steam or
      // fog on the ground near by, which the four steps under the band drew before) gets a third, at least four.
      var nB = min(N, i32(len / ${knob('nblen', 60)}) + 3);      // (?cl_nblen=m: a step for every m of the stretch, for the tests' reference of many steps)
      if (rd.y < 0.0 && ro.y < F.sky[3].z - 10.0) { nB = min(nB, max(N / 3, 4)); }
      // (a ray going down from an eye over the clouds: the steps laid nearly evenly, see KG_DOWN; not for an eye inside
      // a cloud, which sees the cloud round it from close)
      let kg = clamp(mix(0.7, ${KG_DOWN}, fromAbove * (1.0 - eyeIn)) * log(len / 30.0), 0.05, 7.0); let eg = exp(kg) - 1.0;
      var prev = t0;
      pT = -1.0; hcT = -1e9;
      // (the depth of cloud over the ray where it starts: the eye's own, or none where it comes into the band from over it)
      // (the place the depth was last known: where the ray came into the band's WHOLE height, so that cloud left
      // standing over the lowered top, if ever, is still looked for from the first sample)
      overOn = ${OVER} > 0.5 && rd.y < -(${OVER_Y}) && ro.y > F.sky[3].z + 20.0; overN = ${OVER_RAY}; overC = ${OVER_COL};
      pAt = t0; if (overOn) { pAt = min(t0, max((R.band.y - ro.y) / rd.y, 0.0)); }
      pA = select(0.0, v.eyeA, pAt <= 0.0);
      // The steps of a ray going down from an eye COL_H over the clouds' base there are laid only where the column map
      // says it can meet cloud (COLMAP, see KG_DOWN). The stretch is cut into K segments of at most COL_SEG m across the
      // land; of each, the part whose heights lie between its block's lowest and highest cloud is kept (in 15ths of
      // the segment, rounded outward, a byte each: start | end << 4), and the steps are laid evenly over the parts
      // kept, as many as a stretch of that length would get. Past COL_K segments they grow longer than a block of the
      // map, and its wider range is read (the cloud within 240 m of the block: half a segment of 430 m, K * 430 m is
      // more than any stretch in the near box). (R.hv.z: the tests' reference picture is marched without the map.)
      let colOn = ${COLMAP} > 0.5 && rd.y < -(${COL_Y}) && ro.y > F.sky[3].z + ${COL_H} && eyeIn < ${COL_EYE} && R.hv.z < 0.5;
      var K = 1; var sl = len; var occ = vec3u(0u); var dsC = 0.0;
      if (colOn) {
        let run = len * length(rd.xz);
        K = clamp(i32(ceil(run / ${COL_SEG})), 1, ${COL_K});
        sl = len / f32(K);
        let wide = run > ${COL_SEG} * 1.02 * f32(K);
        var sum = 0u;
        for (var j = 0; j < K; j++) {
          let ta = t0 + sl * f32(j);
          let c4 = colAt(ro.xz + rd.xz * (ta + 0.5 * sl));
          let c = select(c4.xy, c4.zw, wide);
          if (c.x >= c.y) { continue; }
          // (the ray's heights fall along it: it is over the block's cloud until (c.y - ro.y) / rd.y, under it from (c.x - ro.y) / rd.y)
          let ka = u32(floor(clamp(((c.y - ro.y) / rd.y - ta) / sl, 0.0, 1.0) * 15.0));
          let kb = u32(ceil(clamp(((c.x - ro.y) / rd.y - ta) / sl, 0.0, 1.0) * 15.0));
          if (kb <= ka) { continue; }
          let w = (ka | (kb << 4u)) << (8u * u32(j & 3));
          if (j < 4) { occ.x |= w; } else if (j < 8) { occ.y |= w; } else { occ.z |= w; }
          sum += kb - ka;
        }
        let tot = f32(sum) * sl / 15.0;
        nB = select(0, min(N, i32(tot / ${knob('nblen', 60)}) + 3), sum > 0u);
        dsC = tot / f32(max(nB, 1));
      }
      let q = sl / 15.0;
      var j = 0; var acc = 0.0; var bt = 0u; var tPrev = -1e9;
      // (ONE loop for both layouts, so that the step and the thunderclouds' march stand once in the shader. A ray of
      // the column map takes one turn more, past its last step: the thunderclouds that begin before the band's end
      // are drawn there, before the murk and the rain behind them. They are not in the map, and a ray that met no
      // cloud of the body, or none past a tower, drew the rain in front of it until build 1121.)
      let nL = nB + select(0, 1, colOn);
      for (var i = 0; i < nL; i++) {
        var tIn = t1; var ds = 0.0; var tSt = t1;
        if (i < nB) {
          if (colOn) {
            ds = dsC;
            let u = (f32(i) + jit) * ds;
            // (the segment that holds u: walked forward, K reads of the packed bytes at most over the whole ray)
            loop {
              bt = (select(select(occ.z, occ.y, j < 8), occ.x, j < 4) >> (8u * u32(j & 3))) & 255u;
              if (j >= K - 1 || u < acc + f32((bt >> 4u) - (bt & 15u)) * q) { break; }
              acc += f32((bt >> 4u) - (bt & 15u)) * q; j += 1;
            }
            let tA = t0 + sl * f32(j) + f32(bt & 15u) * q;
            tIn = tA + clamp(u - acc, 0.0, f32((bt >> 4u) - (bt & 15u)) * q);
            let us = f32(i) * ds;
            tSt = select(tA, tA + (us - acc), us >= acc);
            // (clear air was skipped before this sample: what the sample before knew is of another cloud. The skin is
            // looked for from where the kept part begins, and so is a stepped-over heap: the map says none stands in
            // the air skipped. The ray's first sample keeps the search's own start, the band's whole top.)
            if (tIn - tPrev > ds * 1.01 + 1.0) {
              pT = -1.0; pG = 0.0; tSt = tA;
              if (tPrev > -1e8 && pAt >= 0.0) { pAt = max(pAt, tA); }
            }
            tPrev = tIn;
          } else {
            let xf = (f32(i) + 1.0) / f32(nB);
            let tn = t0 + len * (exp(kg * xf) - 1.0) / eg;
            ds = tn - prev; tIn = prev + ds * jit; tSt = prev; prev = tn;
          }
        }
        cbFlush(&r, tIn);
        if (i >= nB) { break; }
        overLeft = nB - 1 - i;
        bandStep(&r, tIn, ds, tSt);
        if (r.T < 0.04) { break; }
      }
    }
  }
  // The fine lumps of a body's surface: ONE read of the noise a ray, where it first met a skin, as fine as the
  // picture holds there (the march's few steps cannot carve lumps this small, but the skin's place is known to a few
  // metres, so they can be drawn on it): the lumps brighter, the hollows between them deeper in shade, as a factor on
  // the light the skin gave the ray. (The read stood inside the step before; here it is one a ray on any GPU,
  // also one that works out both sides of a branch. Never finer than the noise's third level: the skin's place shifts a few metres
  // from frame to frame with the samples that found it, and finer lumps changed with it, a stipple on a near body
  // while the camera turned. The tile, 384 m, divides the drifting frame's wrap: the lumps travel with the cloud.)
  if (skinF >= 0.0) {
    let wq = skinP.xz + R.vol.xy;
    let dN2 = f32(textureDimensions(tDetail).x);
    if (${CLOUD_LUT} > 0.5) {
      let bn = textureSampleLevel(tDetail, sRep, vec3f(wq.x, skinP.y * 1.15, wq.y) / 384.0, max(log2(max(skinF * dN2 / 384.0, 1.0)) + 0.7, 1.5));
      let bump = smoothstep(0.20, 0.85, bn.r * 0.72 + bn.g * 0.28);
      r.C += skinAcc * (mix(${knob('bump0', 0.88)}, ${knob('bump1', 1.14)}, bump) - 1.0);
    } else {
      let bn = textureSampleLevel(tDetail, sRep, vec3f(wq.x, skinP.y * 1.2, wq.y) / 384.0, max(log2(max(skinF * dN2 / 384.0, 1.0)) + 0.7, 2.0 + log2(max(dN2 / 32.0, 1.0))));
      let bump = smoothstep(0.2, 0.85, bn.r * 0.6 + bn.g * 0.4);
      r.C += skinAcc * (mix(${knob('bump0', 0.84)}, ${knob('bump1', 1.2)}, bump) - 1.0);
    }
  }
  // The slope of the body (clouds round 1 of 3 from above and below). The light the band's cloud gave the
  // ray came from depths toward the sun and from above, which are the same over a heap's sunlit and shaded flanks alike:
  // from above (flying at 500 m, at 2 km) every heap stood as a flat white cut-out laid on the land, no side turned from
  // the sun, no crown; from below its belly as light as its flanks. Here that light is turned by the slope of the body
  // where the ray met it (its weighted place along the ray, relT / relW): the sun's part by how the slope faces the sun,
  // the sky's by how it faces up. The body's slope from the volume round that place (6 reads, 64 m and 40 m apart: the
  // cells are 48 m), and the lumps' from 4 reads of the fine noise there, as coarse as the bump's. Every ray that met
  // the band's cloud is turned alike, skin or not: turned only at a skin, the rays that found none beside those that
  // did were a speckle of light dots in a shaded belly (the rig, this round). Not a storm's tower: it has no volume
  // round it here (relOn). (clouds round 3: done in relief(), once for the near volume here and once for the far sky
  // after it, each from its own sums, as the near and the far places along a ray are far apart.)
  relief(&r, ro, rd);
  relDir = vec3f(0.0); relAmb = vec3f(0.0); relT = 0.0; relW = 0.0;
  if (!murkFirst && r.T > 0.03) { murkStretch(&r, ro, rd, lo, nearEnd, jit); }
  if (!rainFirst && R.band.w > 0.5 && r.T > 0.03) { rainShafts(&r, ro, rd, maxd); }
  // beyond the volume: the far sky from the seed map, 3-6 steps (the knob)
  {
    // (through the band of every seed in the sky: their bases follow the land, higher and lower than near the window)
    let fb = slabT(ro, rd, R.slab.z, R.drC.w, maxd);
    let t0 = max(fb.x, farStart); let t1 = fb.y;
    let len = t1 - t0;
    if (len > 1.0 && r.T > 0.04 && farS > 0.0) {
      farScan(&r, ro, rd, t0, t1, jit);
    } else if (len > 1.0 && r.T > 0.04) {
      // (from over the clouds the far steps nearly even too, as the band's (KG_DOWN): the last far step was the
      // longest, over twice the first, and a heap in it was met least often; from the ground, farW 0, as ever)
      let kg = clamp(mix(0.7, ${FAR_KG}, farW) * log(len / 300.0), 0.05, 5.0); let eg = exp(kg) - 1.0;
      var prev = t0;
      let nf = i32(R.slab.x);
      for (var i = 0; i < nf; i++) {
        let xf = (f32(i) + 1.0) / f32(nf);
        let tn = t0 + len * (exp(kg * xf) - 1.0) / eg;
        let ds = tn - prev;
        cbFlush(&r, prev + ds * jit);
        farStep(&r, prev + ds * jit, ds, prev);
        prev = tn;
        if (r.T < 0.04) { break; }
      }
    }
  }
  // (the far sky's heaps turned by their slope, as the near ones above)
  relief(&r, ro, rd);
  cbFlush(&r, 1e9);
  if (r.T > 0.03) { highLayers(&r); }
  let A = 1.0 - r.T;
  var o : MOut;
  o.light = vec4f(r.C, r.T);
  let dm = select(30000.0, r.dsum / max(r.wsum, 1e-6), r.wsum > 1e-5);
  let d0 = select(dm, r.d0, r.d0 >= 0.0);
  // (.w: the share the two distances are multiplied by, for the history: see DFIX)
  o.depth = vec4f(d0 * A * 0.001, dm * A * 0.001, clamp(r.dyn / max(A, 1e-4), 0.0, 1.0), A);
  return o;
}
`;

// The clouds' shadow on the land from the body: for each texel, the light left toward the sun from the height the
// readers project to (cloudShadow in common.js: the band's floor), read once from the volume's own optical depth; beyond
// the volume from the seed map's columns. All of it each frame (one read a texel).
const SHADOW_STEPS = Math.round(knob('shsteps', 10));
const volShadow = () => /* wgsl */`
${FRAME}
@group(1) @binding(0) var tV : texture_3d<f32>;
@group(1) @binding(1) var tM : texture_2d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
@group(2) @binding(0) var tMarch : texture_2d_array<f32>;
${CLOUD_RU}
@group(2) @binding(1) var<uniform> R : RU;
${VOL_FIELD}
struct SOut { @builtin(position) pos : vec4f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0));
}
struct ShOut { @location(2) shade : vec4f }
@fragment fn fs(v : SOut) -> ShOut {
  var o : ShOut;
  let xz = R.shadow.xy + v.pos.xy * R.shadow.z - F.world.xy;
  let hp = F.sky[3].x - ${CLOUD_DIP}.0 - max(${CLOUD_STORM_DIP}.0 * F.sky[4].w, ${CLOUD_HOLE_DIP}.0 * F.hole.w);
  let p = vec3f(xz.x, hp, xz.y);
  let k = boxFar(xz);
  var od = 0.0;
  let sd0 = F.sunDir.xyz;
  if (k < 1.0) {
    // (the sun's ray up from the floor through the band, its cloud read straight from the volume at SHADOW_STEPS heights,
    // each read faded out where the ray leaves the near box. Until build 1065 one read of the volume's own depth toward
    // the sun at the floor: that depth is carried 72 m a step from cell to cell (cloudbody.js), so it spreads as it goes,
    // and under a heap 100 m thick the land took a soft smudge with no outline, hardly darker than the sun beside it:
    // from 500 m and 2 km up no cloud's shadow could be told on the land (the rig, clouds round 1 of 3 from above and
    // below). The heap's own outline, the edge the march draws (EDGE0, EDGE1), now casts it.)
    let sy = max(sd0.y, 0.12); let lo = max(R.band.x, hp); let hi = max(R.band.y, lo + 1.0);
    let len = (hi - lo) / (f32(${SHADOW_STEPS}) * sy);
    var odN = 0.0;
    for (var j = 0; j < ${SHADOW_STEPS}; j++) {
      let qj = p + sd0 * ((mix(lo, hi, (f32(j) + 0.5) / f32(${SHADOW_STEPS})) - hp) / sy);
      let vj = volAt(qj); let f = vj.r * 2.0;
      let d = smoothstep(${EDGE0}, ${EDGE1}, f) * min(0.55 + 0.45 * f, 1.4) * R.vol.w * ${LIGHT_THIN} + vj.g * vj.g * 0.03;
      odN += d * (1.0 - boxFar(qj.xz));
    }
    od = odN * len * (1.0 - k);
  }
  // (the column some way toward the sun, where the sun's ray from the floor goes through the clouds)
  let q = p + sd0 * (max(R.vol2.z + 150.0 - hp, 0.0) / max(sd0.y, 0.12));
  if (k > 0.0) {
    // (the far columns: read there)
    od += farAt(vec3f(q.x, R.vol2.z + 30.0, q.z)).y * k;
  }
  // (how heavy the cloud the sun's ray goes through is: a storm's, a soaked or charged cloud's, the Gather's
  // thunderhead (the seed map's water over 1, see heavyCol in the march), or a thunderhead of the Storm power (its
  // six reads' sum, below): under it the land is in a storm's gloom, not a fair heap's shade)
  var heavySh = smoothstep(1.05, 1.4, textureSampleLevel(tM, sRep, (q.xz + R.vol2.xy) / SPM, 0.0).x);
  // the storms' thunderclouds (CB): the sun's ray up from the floor through each, read at six heights
  // (closer together low down, where the ray is still under the tower: (j + 0.5) / 6 squared of its height, each read
  // counted for the height it stands for. Until build 981 they were even, the first 9 % up the tower: with the desert's
  // low sun (23 degrees) the ray is 1.1 km on toward the sun by then, so all of the land under the tower's sunward
  // half stood in sunshine under the storm, a bright band between the shaded land at the eye's feet and the storm's
  // far side (the rig, under the Storm power's tower, round 2). The same six reads.)
  {
    let sd = F.sunDir.xyz; let sy = max(sd.y, 0.12);
    let wd = normalize(F.wind.xy + vec2f(1e-4, 0.0));
    let sL = R.vol.w * ${LIGHT_THIN};
    for (var i = 0; i < 3; i++) {
      let st = R.cb[i];
      if (st.z <= 0.0 || st.w <= 1.0) { continue; }
      let Rt = cbRadius(st.z, st.w);
      var sum = 0.0;
      for (var j = 0; j < 6; j++) {
        let u = (f32(j) + 0.5) / 6.0;
        let hn = u * u * 1.05;
        let q = p + sd * ((R.vol2.z + hn * st.w - hp) / sy);
        sum += cbCloud(cbInside(q.xz - st.xy, hn, st.w, Rt, wd), 0.0) * cbWater(hn) * (2.0 * u);
      }
      od += sum * st.w * (1.05 / 6.0) / sy * sL;
      heavySh = max(heavySh, smoothstep(0.3, 1.2, sum * 0.5));
    }
  }
  // (a cloud lets a share of the light through, scattered: under a sky that is mostly cloud the land in shade keeps a
  // soft light with a direction to it, and the patches of sun move over it; black shade made the whole land flat grey)
  // (the stored depth is the light's own, thinner than the cloud looks: see LIGHT_THIN)
  // (under heavy cloud the floor is a storm's, STORM_FLOOR: until build 981 every cloud, the darkest storm's too, left
  // the land SHADE_FLOOR of the sun, and the ground took a quarter more on top of that (painted.js), so under a storm
  // the land stood half in sunshine (the investigator "clouds", round 2: the ground beside the figure under a storm
  // 186, 152, 116, as in the open; a real storm leaves the land a few hundredths of the sun). A fair heap's shade is
  // as it was.)
  let T = mix(mix(${SHADE_FLOOR}${clearLight?' + .065 * clearDay()':''}, ${STORM_FLOOR}, heavySh), 1.0, exp(-1.4 * od));
  o.shade = vec4f(T, T, T, 1.0);
  return o;
}
`;
export const VOL_MARCH = volMarch(), VOL_SHADOW = volShadow();
