import { FULLSCREEN_VS } from './common.js';
// The last pass: stretches the picture to the screen, and maps bright light into what a screen can show.
export const POST = /* wgsl */`
${FULLSCREEN_VS}
struct P { scale : vec4f, grade : vec4f }     // uv scale x, y (part of the texture in use), uv max x, y | exposure, hurt (0..1), -, -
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
  let c = textureSampleLevel(tColor, sLin, uv, 0.0).rgb * U.grade.x;
  // struck: the rim of the picture flushes red for a moment
  let rim = smoothstep(0.25, 0.75, length((v.uv - 0.5) * vec2f(1.0, 1.3)));
  return vec4f(mix(tonemap(c), vec3f(0.72, 0.06, 0.04), U.grade.y * rim * 0.75), 1.0);
}
`;
