import { DITHER } from './common.js';
// The look (?grade=0: the plain tone curve as before build 1053; ?vib=, ?con=, ?tone=, ?vig=, ?glare= each strength):
// vibrance (the duller colours given more of their own colour, the vivid ones left alone), a gentle S of contrast round
// the middle, the shade a touch cool and the light a touch warm (white kept white), the corners a little darker, and a
// glare round the sun when it shows.
const QS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const knob = (name, def) => { const v = QS && QS.get(name); return (v !== null && v !== '' && isFinite(+v) ? +v : def); };
const GRADE = knob('grade', 1) > 0;
const VIB = (GRADE ? knob('vib', 0.30) : 0).toFixed(4), CON = (GRADE ? knob('con', 0.14) : 0).toFixed(4);
const TONE = (GRADE ? knob('tone', 1) : 0).toFixed(4), VIG = (GRADE ? knob('vig', 0.18) : 0).toFixed(4);
const GLARE = (GRADE ? knob('glare', 1) : 0).toFixed(4);
export const SHAFTS_ON = GRADE && knob('shafts', 1) > 0;
const SHAFT_K = knob('shafts', 1).toFixed(4);
// The last pass: stretches the picture to the screen, and maps bright light into what a screen can show.
export const POST = /* wgsl */`
${DITHER}
// uv scale x, y (part of the texture in use), uv max x, y | exposure, hurt (0..1), sharpen, grey 0..1 (the Sword's stopped
// time) | the Sword's seam on the screen: its line n.uv = c (n.x, n.y, c; n = 0: no line, the whole screen) and the shift
// along it (uv) | the rift's two ends as places t0, t1 along the line, and the half-width of the band that shears (uv)
// (The Space power's bend is not drawn here: the world itself is drawn bent, see game/bendwarp.js.)
// | the sun on the screen: its place (uv, 0..1 down the screen), how far it is inside the screen (0..1; 0: behind the
// eye or off it), its disc's light in the picture as drawn when nothing hides it | the sun's colour x its strength, and
// the screen's width over its height | the reach of the taps that see whether the sun shows (picture texels), the
// part of the shafts' picture in use (uv), and their strength (0: not worked out this frame)
struct P { scale : vec4f, grade : vec4f, seam : vec4f, band : vec4f, sun : vec4f, sunC : vec4f, misc : vec4f }
@group(0) @binding(0) var<uniform> U : P;
@group(0) @binding(1) var tColor : texture_2d<f32>;
@group(0) @binding(2) var sLin : sampler;
@group(0) @binding(3) var tShaft : texture_2d<f32>;
struct FsOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) @interpolate(flat) sunVis : f32 }
// The screen-filling triangle. Its three corners also look, once for the whole screen, at whether the sun shows: nine
// reads of the picture over the sun's disc, each counted by how bright it is against the disc unhidden (the land, a tree
// or a cloud in front of the sun takes its share away). Nine reads a frame, not nine a pixel.
@vertex fn vs(@builtin(vertex_index) i : u32) -> FsOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  var vis = 0.0;
  if (U.sun.z > 0.0 && U.sun.w > 0.0 && ${GLARE} > 0.0) {
    let used = vec2f(textureDimensions(tColor)) * U.scale.xy;
    let c = U.sun.xy * used;
    let r = U.misc.x;
    for (var a = -1; a <= 1; a++) {
      for (var b = -1; b <= 1; b++) {
        let q = clamp(c + vec2f(f32(a), f32(b)) * r, vec2f(0.0), used - 1.0);
        let l = dot(textureLoad(tColor, vec2i(q), 0).rgb, vec3f(0.2126, 0.7152, 0.0722));
        vis += smoothstep(0.18, 0.65, l / U.sun.w);
      }
    }
    vis *= U.sun.z / 9.0;
  }
  return FsOut(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y), vis);
}
fn tonemap(x : vec3f) -> vec3f {        // filmic curve (ACES fit), then display gamma
  let a = x * (2.51 * x + 0.03);
  let b = x * (2.43 * x + 0.59) + 0.14;
  return pow(clamp(a / b, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
}
// the same curve on one number (the sharpen's lumas: one pow, not three)
fn tonemap1(x : f32) -> f32 {
  let a = x * (2.51 * x + 0.03);
  let b = x * (2.43 * x + 0.59) + 0.14;
  return pow(clamp(a / b, 0.0, 1.0), 1.0 / 2.2);
}
const LUMA = vec3f(0.2126, 0.7152, 0.0722);
// The look, on the tone-mapped colour (0..1, as the screen shows it). Worked out on the phone at a few dozen sums a
// pixel, under the cost of reading the picture this pass already pays.
fn look(o : vec3f, uv : vec2f) -> vec3f {
  let l = dot(o, LUMA);
  // vibrance: a dull colour gets up to VIB more of its own colour, a vivid one hardly any (no neon), black and near
  // black none (no coloured noise in the dark)
  let mx = max(o.r, max(o.g, o.b)); let mn = min(o.r, min(o.g, o.b));
  let sat = (mx - mn) / max(mx, 1e-4);
  var c = clamp(vec3f(l) + (o - vec3f(l)) * (1.0 + ${VIB} * (1.0 - sat) * smoothstep(0.02, 0.25, l)), vec3f(0.0), vec3f(1.0));
  // contrast: a gentle S about the middle (black stays black, white stays white)
  c = c + (c * c * (3.0 - 2.0 * c) - c) * ${CON};
  // the shade a little cooler and the lit a little warmer: the painter's warm light and coloured shade. The brightest
  // (snow, cloud tops, the sun) are left white, not cream.
  let l2 = dot(c, LUMA);
  let shade = 1.0 - smoothstep(0.0, 0.5, l2);
  let light = smoothstep(0.42, 0.75, l2) * (1.0 - smoothstep(0.82, 0.98, l2));
  c *= 1.0 + ${TONE} * (shade * vec3f(-0.035, -0.005, 0.045) + light * vec3f(0.035, 0.008, -0.04));
  // the corners a little darker (on the screen's own shape: a wide oval)
  let d = uv - 0.5;
  c *= 1.0 - ${VIG} * smoothstep(0.25, 1.0, dot(d, d) * 2.0);
  return clamp(c, vec3f(0.0), vec3f(1.0));
}
@fragment fn fs(v : FsOut) -> @location(0) vec4f {
  // the Sword's seam (DESIGN.md 8.3; all 0 without the Sword, and then this is the picture as before): s across its
  // line, t along it; beyond the line, between the rift's ends and inside its band, the picture slides along it
  let tg = vec2f(-U.seam.y, U.seam.x);
  let s = dot(v.uv, U.seam.xy) - U.seam.z;
  let t = dot(v.uv, tg);
  let side = select(step(0.0, s), 1.0, dot(U.seam.xy, U.seam.xy) == 0.0);
  let past = max(max(U.band.x - t, t - U.band.y), 0.0);
  let shear = side * U.seam.w * (1.0 - smoothstep(0.7, 1.0, abs(s) / max(U.band.z, 1e-4))) * (1.0 - smoothstep(0.0, 0.05, past));
  let suv = v.uv + shear * tg;
  let uv = clamp(suv * U.scale.xy, vec2f(0.0), U.scale.zw);
  var c0 = textureSampleLevel(tColor, sLin, uv, 0.0).rgb * U.grade.x;
  // the sun's glare where it shows: a bright core round its disc and a wide soft veil, both in its colour, laid over
  // whatever stands near it on the screen (light scattered in the eye and the air close by), before the tone curve
  if (v.sunVis > 0.001) {
    let ds = (v.uv - U.sun.xy) * vec2f(U.sunC.w, 1.0);
    let r2 = dot(ds, ds);
    c0 += U.sunC.rgb * v.sunVis * ${GLARE} * U.grade.x * (0.45 / (1.0 + r2 * 300.0) + 0.10 * exp(-sqrt(r2) * 2.6));
  }
  // the light falling through the air from the sun, cut into beams by what stands against the bright sky round it
  // (SHAFTS, below: a sixteenth of the pixels, read here smoothly)
  if (U.misc.w > 0.0) {
    // (four smooth reads half a texel apart, a little softer: each texel's reads start at a different point, which
    // would show as a fine grain)
    let ts = 1.0 / vec2f(textureDimensions(tShaft));
    let lo = 0.5 * ts; let hi = U.misc.yz - 0.5 * ts;
    let su = v.uv * U.misc.yz;
    let sh = 0.25 * (textureSampleLevel(tShaft, sLin, clamp(su + vec2f(-0.5, -0.5) * ts, lo, hi), 0.0).r
                   + textureSampleLevel(tShaft, sLin, clamp(su + vec2f(0.5, -0.5) * ts, lo, hi), 0.0).r
                   + textureSampleLevel(tShaft, sLin, clamp(su + vec2f(-0.5, 0.5) * ts, lo, hi), 0.0).r
                   + textureSampleLevel(tShaft, sLin, clamp(su + vec2f(0.5, 0.5) * ts, lo, hi), 0.0).r);
    c0 += U.sunC.rgb * sh * U.misc.w * ${SHAFT_K} * U.grade.x;
  }
  var o = tonemap(c0);
  // sharpen (only at the two lowest sharpness steps, where the browser stretches a small picture to the screen; else
  // 0 and skipped): the centre and its 4 neighbours one picture texel apart, a negative lobe limited by local contrast
  // (CAS), worked on tonemapped values so the sun and the bright sky cannot halo. Worked on the luma alone (each tap's
  // luma put through the curve, one pow instead of three; the centre's luma the same way, so a flat patch of any
  // colour gets no lobe) and given to the centre's full colour as a ratio, which keeps its hue. Against the colour
  // form it replaced the luma of the result is within 2/255 (notes/lean-passes.md); only the colour dots (flowers on
  // grass) lose a touch of the extra saturation each channel's own lobe gave them.
  if (U.grade.z > 0.0) {
    let d = 1.0 / vec2f(textureDimensions(tColor));
    let lo = tonemap1(dot(c0, LUMA));
    let n = tonemap1(dot(textureSampleLevel(tColor, sLin, min(uv - vec2f(0.0, d.y), U.scale.zw), 0.0).rgb, LUMA) * U.grade.x);
    let s = tonemap1(dot(textureSampleLevel(tColor, sLin, min(uv + vec2f(0.0, d.y), U.scale.zw), 0.0).rgb, LUMA) * U.grade.x);
    let w = tonemap1(dot(textureSampleLevel(tColor, sLin, min(uv - vec2f(d.x, 0.0), U.scale.zw), 0.0).rgb, LUMA) * U.grade.x);
    let e = tonemap1(dot(textureSampleLevel(tColor, sLin, min(uv + vec2f(d.x, 0.0), U.scale.zw), 0.0).rgb, LUMA) * U.grade.x);
    let mn = min(lo, min(min(n, s), min(w, e)));
    let mx = max(lo, max(max(n, s), max(w, e)));
    let amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0));
    let k = -amp * U.grade.z;
    // (the sharpened luma over the centre's: (lo + k (n + s + w + e)) / (1 + 4k) / lo. Near black amp is near 0 as
    // well, so the floor on lo only keeps the division finite; a ratio under 0 is black, as the colour form clamped)
    let r = (lo + k * (n + s + w + e)) / ((1.0 + 4.0 * k) * max(lo, 1e-4));
    o = clamp(o * max(r, 0.0), vec3f(0.0), vec3f(1.0));
  }
  o = look(o, v.uv);
  o = mix(o, vec3f(dot(o, vec3f(0.2126, 0.7152, 0.0722))), U.grade.w * side);   // the Sword's stopped time: grey
  // struck: the rim of the picture flushes red for a moment
  let rim = smoothstep(0.25, 0.75, length((v.uv - 0.5) * vec2f(1.0, 1.3)));
  let shown = mix(o, vec3f(0.72, 0.06, 0.04), U.grade.y * rim * 0.75);
  // (a dither of one level each way, the same every frame: the screen holds 256 levels a channel, and a storm's sky,
  // mist, haze and dark water fall so gently that their steps showed as contours; picDither in common.js)
  return vec4f(shown + picDither(v.pos.xy) / 255.0, 1.0);
}
`;

// The sun's beams through the air (screen-space light shafts, after Mitchell, GPU Gems 3 ch. 13; no code taken), on a
// picture a quarter of the main picture's size each way, only on frames the sun is on the screen or near it. From each
// of its texels, 24 reads of the main picture are taken along the line toward the sun: each lets light through as far
// as it is open sky (above the horizon, the eye's own ray), bright as the sky round the sun is, and near the sun;
// anything darker in front of the bright sky (a crown, a ridge, a cloud's dark belly, the land) holds it back. Nearer
// reads count more than further ones. Read by the last pass and laid over the picture in the sun's colour.
export const SHAFTS = /* wgsl */`
struct S { inv : mat4x4f, sun : vec4f, size : vec4f, scale : vec4f }
// inv: the eye's inverse view-projection | sun: its place on the screen (uv, may be off it), unused, the sky's light
// round the sun (to measure against) | size: the shafts' picture in use (texels), one over that | scale: the main
// picture's uv in use (x, y) and its last texel's (z, w)
@group(0) @binding(0) var<uniform> U : S;
@group(0) @binding(1) var tColor : texture_2d<f32>;
@group(0) @binding(2) var sLin : sampler;
@group(0) @binding(3) var outS : texture_storage_2d<rgba16float, write>;
fn rayUp(uv : vec2f) -> f32 {           // the height of the eye's ray through a point of the screen (its dir.y)
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let a = U.inv * vec4f(ndc, 1.0, 1.0);
  let b = U.inv * vec4f(ndc, 0.25, 1.0);
  return normalize(b.xyz / b.w - a.xyz / a.w).y;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  if (f32(id.x) >= U.size.x || f32(id.y) >= U.size.y) { return; }
  let uv = (vec2f(id.xy) + 0.5) * U.size.zw;
  let toSun = U.sun.xy - uv;
  let asp = U.size.x / U.size.y;
  let len = length(toSun * vec2f(asp, 1.0));                          // (in screen heights)
  // (the reads go a part f of the way to the sun: at most 1.1 screen heights, past which the beams have faded, and no
  // further than the screen's edge, where there is nothing more to read)
  let inv = 1.0 / select(toSun, vec2f(1e-6), abs(toSun) < vec2f(1e-6));
  let edge = max(-uv * inv, (1.0 - uv) * inv);
  let f = clamp(min(min(1.0, 1.1 / max(len, 1e-4)), min(edge.x, edge.y)), 0.0, 1.0);
  let stepUV = toSun * f / 24.0;
  // (where the first read falls, jittered texel by texel, evenly over each small patch (interleaved gradient noise):
  // the steps between reads would show as rings round the sun, and the last pass's soft read evens the jitter out)
  let jit = fract(52.9829189 * fract(dot(vec2f(id.xy), vec2f(0.06711056, 0.00583715))));
  // (the horizon: the reads are judged by how high the eye's ray through them goes, eased across level; along one line
  // on the screen that is near enough a straight walk between its two ends, so two rays carry all 24)
  let up0 = rayUp(uv); let up1 = rayUp(uv + toSun * f);
  var acc = 0.0; var wsum = 0.0; var wgt = 1.0;
  for (var i = 0; i < 24; i++) {
    let t = (f32(i) + jit) / 24.0;
    let p = uv + stepUV * (f32(i) + jit);
    let q = min(clamp(p, vec2f(0.0), vec2f(1.0)) * U.scale.xy, U.scale.zw);
    let l = dot(textureSampleLevel(tColor, sLin, q, 0.0).rgb, vec3f(0.2126, 0.7152, 0.0722));
    // (open sky only: the land below the horizon, and its glitter on water toward the sun, lets none through)
    let open = smoothstep(-0.005, 0.03, mix(up0, up1, t));
    // (the sky lets more through the nearer the sun it is: 30 degrees off, a third)
    let dS = length((U.sun.xy - p) * vec2f(asp, 1.0));
    let e = smoothstep(0.55, 1.15, l / U.sun.w) * open * exp(-dS * 2.4);
    acc += e * wgt; wsum += wgt; wgt *= 0.93;
  }
  textureStore(outS, vec2i(id.xy), vec4f(acc / wsum, 0.0, 0.0, 1.0));
}
`;
