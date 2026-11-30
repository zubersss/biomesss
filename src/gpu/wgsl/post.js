import { FULLSCREEN_VS } from './common.js';
// The last pass: stretches the picture to the screen, and maps bright light into what a screen can show.
export const POST = /* wgsl */`
${FULLSCREEN_VS}
struct P { scale : vec4f, grade : vec4f }     // uv scale x, y (part of the texture in use), uv max x, y | exposure, -, -, -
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
  return vec4f(tonemap(c), 1.0);
}
`;
