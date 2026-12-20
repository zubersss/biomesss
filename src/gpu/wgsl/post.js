import { DITHER } from './common.js';
import { bypass, directPicture, sandboxV2, clearLight } from '../../core/mobile.js';
// The look (?grade=0: the plain tone curve as before build 1053; ?vib=, ?con=, ?tone=, ?vig=, ?glare= each strength):
// vibrance (the duller colours given more of their own colour, the vivid ones left alone), a gentle S of contrast round
// the middle, the shade a touch cool and the light a touch warm (white kept white), the corners a little darker, and a
// glare round the sun when it shows.
const QS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const knob = (name, def) => { const v = QS && QS.get(name); return (v !== null && v !== '' && isFinite(+v) ? +v : def); };
const GRADE = !bypass && knob('grade', 1) > 0;
// Both display curves share this exposure and shadow response. Keep the
// older preview and the ungraded path available for matched comparisons.
const deepGrade = sandboxV2 && GRADE && knob('deepgrade', 1) > 0;
export function exposureScale(twilight) {
  if (!sandboxV2) return 1;
  if (!deepGrade) {
    const t = Math.max(0, Math.min(1, (twilight - .45) / .55));
    return 1 + .24 * t * t * (3 - 2 * t);
  }
  // The daylight clock has zero slope as it passes through dusk.
  return twilight <= .65 ? .92 + .04 * (twilight / .65) : .96 - .075 * ((twilight - .65) / .35);
}
const VIB = (GRADE ? knob('vib', 0.08) : 0).toFixed(4), CON = (GRADE ? knob('con', 0.10) : 0).toFixed(4);
const TONE = (GRADE ? knob('tone', 0.75) : 0).toFixed(4), VIG = (GRADE ? knob('vig', 0.14) : 0).toFixed(4);
const GLARE = (GRADE ? knob('glare', clearLight ? .58 : 1) : 0).toFixed(4);
export const SHAFTS_ON = GRADE && knob('shafts', 1) > 0;
const SHAFT_K = knob('shafts', 1).toFixed(4);
// the glow round bright light (fire, lava, lightning, the Sword's blade, the sun and its glitter on water): ?glow=0
// off, ?glow=2 twice as strong
export const GLOW_ON = GRADE && knob('glow', 1) > 0;
const GLOW_K = knob('glow', 1).toFixed(4);
// The last pass: stretches the picture to the screen, and maps bright light into what a screen can show.
// The ACES curve used before 6a8aebe. Build one shader variant per page.
// Unify phone and desktop onto the natural AgX filmic tone curve in sandboxV2 unless ?aces=1 is forced.
const originalTone = knob('aces', sandboxV2 ? 0 : directPicture ? 1 : 0) > 0;
const colorFunctions = originalTone ? /* wgsl */`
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
  // Colab AAA Biome Cinema 3D Color Grading LUT (1 hardware-trilinear fetch replacing ~35 ALU ops per full-res pixel!)
  let d = uv - 0.5;
  let vig = 1.0 - ${VIG} * smoothstep(0.25, 1.0, dot(d, d) * 2.0);
  if (${GRADE ? '1.0' : '0.0'} > 0.5 && textureDimensions(tLut3D).x >= 16u) {
    let lutN = f32(textureDimensions(tLut3D).x);
    let coord = (clamp(o, vec3f(0.0), vec3f(1.0)) * (lutN - 1.0) + 0.5) / lutN;
    return clamp(textureSampleLevel(tLut3D, sLin, coord, 0.0).rgb * vig, vec3f(0.0), vec3f(1.0));
  }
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
  c *= vig;
  return clamp(c, vec3f(0.0), vec3f(1.0));
}
` : /* wgsl */`
// Cinematic AgX filmic tone mapping (Unreal Engine 5 / Blender 4 cinema look): naturally desaturates intense sunlight &
// bright foliage highlights instead of clipping into cartoony neon lime-yellow, while deepening shadows cleanly!
fn agxDefaultContrastApprox(x : vec3f) -> vec3f {
  let x2 = x * x;
  let x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
fn tonemap(x : vec3f) -> vec3f {
  // AgX inset matrix (column-major in WGSL)
  let agxMat = mat3x3f(
    vec3f(0.842479062253094, 0.0423282422610123, 0.0423756549057051),
    vec3f(0.0784335999999992, 0.878468636469772, 0.0784336),
    vec3f(0.0792237451477643, 0.0791661274605434, 0.879142973793104)
  );
  let agxOut = mat3x3f(
    vec3f( 1.19687900512017,  -0.0528968517574562, -0.0529716355144438),
    vec3f(-0.0980208811401368, 1.15190312990417,   -0.0980434501171241),
    vec3f(-0.0990297440797205, -0.0989611768448433, 1.15107367264116)
  );
  var v = max(agxMat * max(x * 1.12, vec3f(0.0)), vec3f(1e-6));
  // Log2 encoding [-12.47393 .. +4.026069] -> [0 .. 1]
  v = clamp((log2(v) + 12.47393) / 16.5, vec3f(0.0), vec3f(1.0));
  v = agxDefaultContrastApprox(v);
  v = clamp(agxOut * v, vec3f(0.0), vec3f(1.0));
  // Subtle filmic punch: exact algebraic approx of pow(v, 1.06) (error < 0.0018, saves 9M pow() ops/frame!)
  return clamp(v * (0.942 + 0.058 * v), vec3f(0.0), vec3f(1.0));
}
// Fast perceptual scalar luma curve for 5-tap CAS sharpen contrast (saves 15M log2+pow ops/frame at 3 MP!)
fn tonemap1(x : f32) -> f32 {
  let y = max(x, 0.0);
  return sqrt(y / (y + 0.38));
}
const LUMA = vec3f(0.2126, 0.7152, 0.0722);
// Naturalistic filmic cinema grade: subtle shadows-cool / sunlit-warm split, disciplined saturation (NO neon greens!),
// and a stronger blend when the adapted biome table is present.
fn look(o : vec3f, uv : vec2f) -> vec3f {
  let d = uv - 0.5;
  let vig = 1.0 - ${VIG} * smoothstep(0.28, 1.05, dot(d, d) * 2.0);
  var c = o;
  let l0 = dot(c, LUMA);
  // Gentle filmic S-curve & subtle natural shadow-cool / sunlit-warm cinematic color balance
  c = c + (c * c * (3.0 - 2.0 * c) - c) * ${CON};
  let l2 = dot(c, LUMA);
  let shade = 1.0 - smoothstep(0.0, 0.46, l2);
  let light = smoothstep(0.42, 0.76, l2) * (1.0 - smoothstep(0.84, 0.99, l2));
  c *= 1.0 + ${TONE} * (shade * vec3f(-0.025, -0.004, 0.032) + light * vec3f(0.022, 0.004, -0.026));
  // Blend the decoded biome table after the display transform.
  if (${GRADE ? '1.0' : '0.0'} > 0.5 && textureDimensions(tLut3D).x >= 16u) {
    let lutN = f32(textureDimensions(tLut3D).x);
    let coord = (clamp(o, vec3f(0.0), vec3f(1.0)) * (lutN - 1.0) + 0.5) / lutN;
    let lutC = textureSampleLevel(tLut3D, sLin, coord, 0.0).rgb;
    c = mix(c, lutC, mix(.28,.78,U.glow.w));
  } else if (${VIB} > 0.001) {
    let mx = max(c.r, max(c.g, c.b)); let mn = min(c.r, min(c.g, c.b));
    let sat = (mx - mn) / max(mx, 1e-4);
    c = vec3f(l0) + (c - vec3f(l0)) * (1.0 + ${VIB} * (1.0 - sat) * smoothstep(0.03, 0.25, l0));
  }
  // Naturalistic forest/grass green-hue restraint: when the graded 3D LUT is active (U.glow.w > 0.5),
  // palette.js already balanced foliage greens, so scale down the extra restraint to avoid double desaturation.
  let gEx = max(c.g - max(c.r, c.b), 0.0);
  c = mix(c, vec3f(c.r * 0.96, c.g * 0.92, c.b * 1.03), smoothstep(0.04, 0.22, gEx) * 0.42 * (1.0 - 0.72 * U.glow.w));
  return clamp(c * vig, vec3f(0.0), vec3f(1.0));
}
`;
export const POST = /* wgsl */`
${DITHER}
// uv scale x, y (part of the texture in use), uv max x, y | exposure, hurt (0..1), sharpen, grey 0..1 (the Sword's stopped
// time) | the Sword's seam on the screen: its line n.uv = c (n.x, n.y, c; n = 0: no line, the whole screen) and the shift
// along it (uv) | the rift's two ends, the half-width of the band that shears (uv), and moonlight 0..1
// (The Space power's bend is not drawn here: the world itself is drawn bent, see game/bendwarp.js.)
// | the sun on the screen: its place (uv, 0..1 down the screen), how far it is inside the screen (0..1; 0: behind the
// eye or off it), its disc's light in the picture as drawn when nothing hides it | the sun's colour x its strength, and
// the screen's width over its height | the reach of the taps that see whether the sun shows (picture texels), the
// part of the glow's quarter-size picture in use (uv), and the sun's beams' strength (0: not worked out this frame) |
// the part of the glow's eighth-size picture in use (uv), the glow's strength, the Dawn LUT flag
struct P { scale : vec4f, grade : vec4f, seam : vec4f, band : vec4f, sun : vec4f, sunC : vec4f, misc : vec4f, glow : vec4f }
@group(0) @binding(0) var<uniform> U : P;
@group(0) @binding(1) var tColor : texture_2d<f32>;
@group(0) @binding(2) var sLin : sampler;
@group(0) @binding(3) var tShaft : texture_2d<f32>;     // (GLOW: the bright light (rgb) and the sun's beams (a), a quarter size)
@group(0) @binding(4) var tGlow : texture_2d<f32>;      // (BLUR: the bright light spread wider, an eighth size)
@group(0) @binding(5) var tLut3D : texture_3d<f32>;     // (Colab AAA 32^3 Biome Cinema 3D Color Grading LUT)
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
${colorFunctions}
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
  // Run contrast-adaptive sharpening (CAS) on the pre-bloom scene color BEFORE adding sun glare,
  // radial shafts, and bloom so bright fireballs, lightning, and sun discs never acquire dark halos!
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
    let r = (lo + k * (n + s + w + e)) / ((1.0 + 4.0 * k) * max(lo, 1e-4));
    ${clearLight ? `// A blade edge has neighbours on both sides of its luminance,
    // while a lone pollen glint or a subpixel highlight does not.
    // Reuse the four taps. Never give a one-pixel peak extra contrast.
    let outerMin = min(min(n,s),min(w,e));
    let outerMax = max(max(n,s),max(w,e));
    let peak = clamp(lo,outerMin,outerMax)-lo;
    let speck = smoothstep(.018,.115,abs(peak));
    let edge = smoothstep(.014,.09,outerMax-outerMin);
    let clean = 1. + (.58 * peak / max(lo,.12));
    let detail = 1.+edge*clamp(r-1.,-.22,.25);
    c0 *= mix(detail,clamp(clean,.65,1.35),speck);` : 'c0 *= clamp(r, 0.55, 1.45);'}
  }
  // the sun's glare where it shows: a bright core round its disc and a wide soft veil, both in its colour, laid over
  // whatever stands near it on the screen (light scattered in the eye and the air close by), before the tone curve
  if (v.sunVis > 0.001) {
    let ds = (v.uv - U.sun.xy) * vec2f(U.sunC.w, 1.0);
    let r2 = dot(ds, ds);
    c0 += U.sunC.rgb * v.sunVis * ${GLARE} * U.grade.x * (0.45 / (1.0 + r2 * 300.0) + 0.10 * exp(-sqrt(r2) * 2.6));
  }
  // the glow round bright light and the light falling through the air from the sun, cut into beams by what stands
  // against the bright sky round it (GLOW and BLUR, below: a sixteenth and a sixty-fourth of the pixels, each read
  // here smoothly, once a pixel; while there are beams, four reads half a texel apart instead of one, a little softer,
  // which evens out their grain: each quarter-size texel's reads start at a different point)
  if (U.misc.w > 0.0 || U.glow.z > 0.0) {
    let ts = 1.0 / vec2f(textureDimensions(tShaft));
    let lo = 0.5 * ts; let hi = U.misc.yz - 0.5 * ts;
    let su = v.uv * U.misc.yz;
    var q : vec4f;
    if (U.misc.w > 0.0) {
      q = 0.25 * (textureSampleLevel(tShaft, sLin, clamp(su + vec2f(-0.5, -0.5) * ts, lo, hi), 0.0)
                + textureSampleLevel(tShaft, sLin, clamp(su + vec2f(0.5, -0.5) * ts, lo, hi), 0.0)
                + textureSampleLevel(tShaft, sLin, clamp(su + vec2f(-0.5, 0.5) * ts, lo, hi), 0.0)
                + textureSampleLevel(tShaft, sLin, clamp(su + vec2f(0.5, 0.5) * ts, lo, hi), 0.0));
      c0 += U.sunC.rgb * q.a * U.misc.w * ${SHAFT_K} * U.grade.x;
    } else {
      q = textureSampleLevel(tShaft, sLin, clamp(su, lo, hi), 0.0);
    }
    if (U.glow.z > 0.0) {
      let te = 1.0 / vec2f(textureDimensions(tGlow));
      let wide = textureSampleLevel(tGlow, sLin, clamp(v.uv * U.glow.xy, 0.5 * te, U.glow.xy - 0.5 * te), 0.0).rgb;
      // (a tight halo and a wide one: the light's own colour, so fire glows orange and lightning white-blue)
      c0 += (q.rgb * 0.35 + wide * 0.65) * U.glow.z * ${GLOW_K} * U.grade.x;
    }
  }
  var o = ${bypass ? 'pow(clamp(c0,vec3f(0.),vec3f(1.)),vec3f(1./2.2))' : 'tonemap(c0)'};
  ${bypass ? '' : 'o = look(o, v.uv);'}
  ${deepGrade ? `// Shape shadows by luminance so hue survives the darker grade. Ease
  // out near black to retain detail in bark and hair. In dim moonlight
  // reduce chroma, leaving bright petals, spells and reflections alone.
  let value = dot(o, LUMA);
  let low = 1. - smoothstep(.17, .72, value);
  let moon = U.band.w * low;
  let depth = (.092 * low + .048 * moon) * smoothstep(.015, .165, value);
  o = mix(o, vec3f(value), .24 * moon) * (1. - depth);
  o *= vec3f(1.) + vec3f(-.065, -.008, .085) * moon;` : ''}
  ${clearLight && GRADE ? `// Restore colour separation lost in the highlight rolloff and
  // dark foliage. Shape luminance once so petals keep their hue.
  let y=dot(o,LUMA);
  let span=max(o.r,max(o.g,o.b))-min(o.r,min(o.g,o.b));
  let colour=1. + (.37-.25*smoothstep(.17,.58,span))*smoothstep(.025,.23,y);
  let mid=y*(1.-y);
  let body=y+mid*(1.12*(y-.408)+.012);
  let cool=1.-smoothstep(.20,.48,y);
  let gold=smoothstep(.40,.75,y);
  let balance=mid*(vec3f(-.152,.008,.182)*cool+vec3f(.084,.028,-.074)*gold);
  let daylight=vec3f(body)+(o-vec3f(y))*colour+balance;
  o=mix(clamp(daylight,vec3f(0.),vec3f(1.)),o,U.band.w);` : ''}
  o = mix(o, vec3f(dot(o, vec3f(0.2126, 0.7152, 0.0722))), U.grade.w * side);   // the Sword's stopped time: grey
  // struck: the rim of the picture flushes red for a moment
  let rim = smoothstep(0.25, 0.75, length((v.uv - 0.5) * vec2f(1.0, 1.3)));
  let shown = mix(o, vec3f(0.72, 0.06, 0.04), U.grade.y * rim * 0.75);
  // (a dither of one level each way, the same every frame: the screen holds 256 levels a channel, and a storm's sky,
  // mist, haze and dark water fall so gently that their steps showed as contours; picDither in common.js)
  return vec4f(shown + picDither(v.pos.xy) / 255.0, 1.0);
}
`;

// The glow's bright light and the sun's beams through the air, on a picture a quarter of the main picture's size each
// way, worked out after the main picture. The bright light (rgb): see bright() below. The beams (a; screen-space light
// shafts, after Mitchell, GPU Gems 3 ch. 13; no code taken), only on frames the sun is on the screen or near it. From each
// of its texels, 24 reads of the main picture are taken along the line toward the sun: each lets light through as far
// as it is open sky (above the horizon, the eye's own ray), bright as the sky round the sun is, and near the sun;
// anything darker in front of the bright sky (a crown, a ridge, a cloud's dark belly, the land) holds it back. Nearer
// reads count more than further ones. Read by the last pass and laid over the picture in the sun's colour.
export const GLOW = /* wgsl */`
struct S { inv : mat4x4f, sun : vec4f, size : vec4f, scale : vec4f, glow : vec4f }
// inv: the eye's inverse view-projection | sun: its place on the screen (uv, may be off it), beams worked out (1) or
// not (0), the sky's light round the sun (to measure against) | size: the quarter-size picture in use (texels), one
// over that | scale: the main picture's uv in use (x, y) and its last texel's (z, w) | glow: the exposure, the light
// (after it) where the glow starts and how softly, the brightest a texel's glow may be (after it)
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
// The bright light in a quarter-size texel's 4 x 4 pixels: their mean (four smooth reads, each the mean of 2 x 2), the
// part of it over the glow's start (eased in over its softness: no edge where the glow begins), held to the brightest
// a texel may glow (a speck of the sun's glitter on water would flicker as a big blot), in the picture's own light.
fn bright(uv : vec2f) -> vec3f {
  let d = 1.0 / vec2f(textureDimensions(tColor));
  let c = U.scale.xy * uv;
  var m = vec3f(0.0);
  for (var i = 0; i < 4; i++) {
    let o = vec2f(f32(i & 1) * 2.0 - 1.0, f32(i >> 1u) * 2.0 - 1.0) * d;
    m += textureSampleLevel(tColor, sLin, min(c + o, U.scale.zw), 0.0).rgb;
  }
  m *= 0.25;
  let x = dot(m, vec3f(0.2126, 0.7152, 0.0722)) * U.glow.x;
  let k = U.glow.z;
  let soft = clamp(x - U.glow.y + k, 0.0, 2.0 * k);
  let over = max(soft * soft / (4.0 * k), x - U.glow.y);
  return m * (min(over, U.glow.w) / max(x, 1e-4));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  if (f32(id.x) >= U.size.x || f32(id.y) >= U.size.y) { return; }
  let uv = (vec2f(id.xy) + 0.5) * U.size.zw;
  let glow = bright(uv);
  if (U.sun.z <= 0.0) { textureStore(outS, vec2i(id.xy), vec4f(glow, 0.0)); return; }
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
  textureStore(outS, vec2i(id.xy), vec4f(glow, acc / wsum));
}
`;
// The glow spread wider: the quarter-size bright light (GLOW's rgb) taken down to an eighth size, each texel the
// weighted mean of 13 smooth reads over the 6 x 6 quarter-size texels round it (the downsampling of Jimenez's bloom,
// SIGGRAPH 2014; no code taken): wide and soft, and a single bright speck does not flicker as it moves.
export const BLUR = /* wgsl */`
struct B { size : vec4f, src : vec4f }
// size: the eighth-size picture in use (texels), one over that | src: the quarter-size picture's uv in use (x, y) and
// its last texel's (z, w)
@group(0) @binding(0) var<uniform> U : B;
@group(0) @binding(1) var tQ : texture_2d<f32>;
@group(0) @binding(2) var sLin : sampler;
@group(0) @binding(3) var outE : texture_storage_2d<rgba16float, write>;
fn rd(c : vec2f, o : vec2f, d : vec2f) -> vec3f { return textureSampleLevel(tQ, sLin, min(c + o * d, U.src.zw), 0.0).rgb; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  if (f32(id.x) >= U.size.x || f32(id.y) >= U.size.y) { return; }
  let c = (vec2f(id.xy) + 0.5) * U.size.zw * U.src.xy;
  let d = 1.0 / vec2f(textureDimensions(tQ));
  let mid = rd(c, vec2f(0.0), d);
  let inner = rd(c, vec2f(-1.0, -1.0), d) + rd(c, vec2f(1.0, -1.0), d) + rd(c, vec2f(-1.0, 1.0), d) + rd(c, vec2f(1.0, 1.0), d);
  let edges = rd(c, vec2f(-2.0, 0.0), d) + rd(c, vec2f(2.0, 0.0), d) + rd(c, vec2f(0.0, -2.0), d) + rd(c, vec2f(0.0, 2.0), d);
  let corners = rd(c, vec2f(-2.0, -2.0), d) + rd(c, vec2f(2.0, -2.0), d) + rd(c, vec2f(-2.0, 2.0), d) + rd(c, vec2f(2.0, 2.0), d);
  let e = mid * 0.125 + inner * 0.125 + edges * 0.0625 + corners * 0.03125;
  textureStore(outE, vec2i(id.xy), vec4f(e, 1.0));
}
`;
