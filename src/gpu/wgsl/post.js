import { FULLSCREEN_VS } from './common.js';
// The last pass: stretches the picture to the screen, and maps bright light into what a screen can show.
export const POST = /* wgsl */`
${FULLSCREEN_VS}
struct P { scale : vec4f, grade : vec4f }     // uv scale x, y (part of the texture in use), uv max x, y | exposure, hurt (0..1), sharpen, -
@group(0) @binding(0) var<uniform> U : P;
@group(0) @binding(1) var tColor : texture_2d<f32>;
@group(0) @binding(2) var sLin : sampler;
fn tonemap(x : vec3f) -> vec3f {        // filmic curve (ACES fit), then display gamma
  let a = x * (2.51 * x + 0.03);
  let b = x * (2.43 * x + 0.59) + 0.14;
  return pow(clamp(a / b, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
}
@fragment fn fs(v : FsOut) -> @location(0) vec4f {
  let uv = min(v.uv * U.scale.xy, U.scale.zw);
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
  // struck: the rim of the picture flushes red for a moment
  let rim = smoothstep(0.25, 0.75, length((v.uv - 0.5) * vec2f(1.0, 1.3)));
  return vec4f(mix(o, vec3f(0.72, 0.06, 0.04), U.grade.y * rim * 0.75), 1.0);
}
`;
