import { FRAME, SKY } from './common.js';
// A whirl seen from afar (the wind power's, or a dust devil): a column of turning dust, drawn as one upright
// strip that faces the eye. What the whirl really lifts is there as particles turning in its air. This is a
// see-through layer: four columns at most, each a strip, so they add little to the count.
export const DEVILS = /* wgsl */`
${FRAME}
${SKY}
@group(1) @binding(0) var tNoise : texture_2d<f32>;
@group(1) @binding(1) var sTri : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) world : vec3f, @location(2) str : f32, @location(3) on : f32 }
const LEVELS = 13u;
@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let d = F.whirls[ii];                       // x, z, radius, speed of its air
  var o : VOut;
  if (d.w <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let str = clamp(d.w / 30.0, 0.0, 1.5);
  let R = min(d.z, 400.0);
  let t = f32(vi / 2u) / f32(LEVELS - 1u); let side = f32(vi & 1u) * 2.0 - 1.0;
  let height = clamp(R * 2.6, 16.0, 260.0) * (0.6 + 0.4 * min(str, 1.0));
  // narrow at the foot, where the air turns fastest; flaring out at the top
  let width = R * (0.20 + 0.25 * t + 0.75 * t * t);
  let time = F.cam.w;
  let sway = vec2f(sin(time * 0.9 + t * 3.2 + f32(ii) * 2.0), cos(time * 0.7 + t * 2.7 + f32(ii))) * R * (0.03 + 0.30 * t * t);
  let centre = vec3f(d.x + sway.x, F.whirlY[ii] + t * height, d.y + sway.y);
  let toEye = normalize(vec2f(F.cam.x - centre.x, F.cam.z - centre.z));
  let world = centre + vec3f(-toEye.y, 0.0, toEye.x) * side * width;
  o.pos = F.viewProj * vec4f(world, 1.0);
  o.uv = vec2f(side, t); o.world = world; o.str = str; o.on = F.whirlOn[ii];
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let time = F.cam.w;
  // a turning column seen from the side: what is on its near face slides across, quickest in the middle
  let ang = asin(clamp(v.uv.x, -0.999, 0.999)) / 3.1416;
  let n1 = textureSample(tNoise, sTri, vec2f(ang * 0.8 + time * 0.30, v.uv.y * 1.3 - time * 0.16)).r;
  let n2 = textureSample(tNoise, sTri, vec2f(ang * 1.9 + time * 0.47 + 0.3, v.uv.y * 2.9 - time * 0.30)).g;
  let body = 1.0 - v.uv.x * v.uv.x;
  var a = body * (0.20 + 1.9 * n1 * n2);
  a *= smoothstep(0.0, 0.05, v.uv.y) * (1.0 - smoothstep(0.5, 1.0, v.uv.y));
  a = clamp(a * v.str * 0.8, 0.0, 0.6);
  let toEye = F.cam.xyz - v.world; let dist = length(toEye);
  let sunC = F.sunColor.rgb * F.sunColor.a;
  // dust over dry ground, white spray over water, and over fire the column itself glows
  let light = sunC * (0.35 + 0.35 * n1) + F.skyTop.rgb * 0.6 + F.skyHorizon.rgb * 0.25;
  var col = mix(vec3f(0.78, 0.54, 0.32), vec3f(0.80, 0.86, 0.92), clamp(v.on, 0.0, 1.0)) * light;
  col = mix(col, vec3f(3.2, 1.1, 0.2) * (0.5 + n2) * (1.0 - v.uv.y * 0.7), clamp(v.on - 1.0, 0.0, 1.0));
  col = airBetween(col, v.world, toEye / dist, dist);
  return vec4f(col * a, a);
}
`;
