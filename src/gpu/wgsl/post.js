import { FULLSCREEN_VS, DITHER } from './common.js';
// The last pass: stretches the picture to the screen, and maps bright light into what a screen can show.
export const POST = /* wgsl */`
${FULLSCREEN_VS}
${DITHER}
// uv scale x, y (part of the texture in use), uv max x, y | exposure, hurt (0..1), sharpen, grey 0..1 (the Sword's stopped
// time) | the Sword's seam on the screen: its line n.uv = c (n.x, n.y, c; n = 0: no line, the whole screen) and the shift
// along it (uv) | the rift's two ends as places t0, t1 along the line, and the half-width of the band that shears (uv)
// (The Space power's bend is not drawn here: the world itself is drawn bent, see game/bendwarp.js.)
struct P { scale : vec4f, grade : vec4f, seam : vec4f, band : vec4f }
@group(0) @binding(0) var<uniform> U : P;
@group(0) @binding(1) var tColor : texture_2d<f32>;
@group(0) @binding(2) var sLin : sampler;
fn tonemap(x : vec3f) -> vec3f {        // filmic curve (ACES fit), then display gamma
  let a = x * (2.51 * x + 0.03);
  let b = x * (2.43 * x + 0.59) + 0.14;
  return pow(clamp(a / b, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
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
  var o = tonemap(textureSampleLevel(tColor, sLin, uv, 0.0).rgb * U.grade.x);
  // sharpen (only at the two lowest sharpness steps, where the browser stretches a small picture to the screen; else
  // 0 and skipped): the centre and its 4 neighbours one picture texel apart, a negative lobe limited by local contrast
  // (CAS), worked on the tonemapped values so the sun and the bright sky cannot halo.
  if (U.grade.z > 0.0) {
    let d = 1.0 / vec2f(textureDimensions(tColor));
    let n = tonemap(textureSampleLevel(tColor, sLin, min(uv - vec2f(0.0, d.y), U.scale.zw), 0.0).rgb * U.grade.x);
    let s = tonemap(textureSampleLevel(tColor, sLin, min(uv + vec2f(0.0, d.y), U.scale.zw), 0.0).rgb * U.grade.x);
    let w = tonemap(textureSampleLevel(tColor, sLin, min(uv - vec2f(d.x, 0.0), U.scale.zw), 0.0).rgb * U.grade.x);
    let e = tonemap(textureSampleLevel(tColor, sLin, min(uv + vec2f(d.x, 0.0), U.scale.zw), 0.0).rgb * U.grade.x);
    let mn = min(o, min(min(n, s), min(w, e)));
    let mx = max(o, max(max(n, s), max(w, e)));
    let amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3f(1e-4)), vec3f(0.0), vec3f(1.0)));
    let k = -amp * U.grade.z;
    o = clamp((o + k * (n + s + w + e)) / (1.0 + 4.0 * k), vec3f(0.0), vec3f(1.0));
  }
  o = mix(o, vec3f(dot(o, vec3f(0.2126, 0.7152, 0.0722))), U.grade.w * side);   // the Sword's stopped time: grey
  // struck: the rim of the picture flushes red for a moment
  let rim = smoothstep(0.25, 0.75, length((v.uv - 0.5) * vec2f(1.0, 1.3)));
  let shown = mix(o, vec3f(0.72, 0.06, 0.04), U.grade.y * rim * 0.75);
  // (a dither of one level each way, the same every frame: the screen holds 256 levels a channel, and a storm's sky,
  // mist, haze and dark water fall so gently that their steps showed as contours; picDither in common.js)
  return vec4f(shown + picDither(v.pos.xy) / 255.0, 1.0);
}
`;
