import { FRAME, SKY } from './common.js';
// Draws the air box (cloud and smoke) by stepping along each line of sight, at a third of the picture's size.
// Result: light added on the way (rgb) and how much of what is behind still shows (a).
export const CLOUD_SAMPLE = /* wgsl */`
const BOX_TOP = 1920.0;
fn boxUVW(p : vec3f) -> vec3f { let bs = 2.0 * F.map.x; return vec3f((p.x + 0.5 * F.map.x) / bs, (p.z + 0.5 * F.map.x) / bs, p.y / BOX_TOP); }
`;
export const CLOUD_MARCH = /* wgsl */`
${FRAME}
${SKY}
${CLOUD_SAMPLE}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var sLin : sampler;
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);
}
const STEPS = 22;
@fragment fn fs(v : SOut) -> @location(0) vec4f {
  let a = F.invViewProj * vec4f(v.ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(v.ndc, 0.25, 1.0);
  let dir = normalize(b.xyz / b.w - a.xyz / a.w);
  let cam = F.cam.xyz;
  // the stretch of this line of sight that lies inside the box, and above the sea
  let bo = -0.5 * F.map.x; let bs = 2.0 * F.map.x;
  let inv = 1.0 / (dir + vec3f(1e-5));
  let ta = (vec3f(bo, 0.0, bo) - cam) * inv; let tb = (vec3f(bo + bs, BOX_TOP, bo + bs) - cam) * inv;
  let tmin = min(ta, tb); let tmax = max(ta, tb);
  let t0 = max(max(max(tmin.x, tmin.y), tmin.z), 0.0);
  var t1 = min(min(min(tmax.x, tmax.y), tmax.z), 9000.0);
  if (dir.y < 0.0) { t1 = min(t1, (cam.y - F.map.w) / -dir.y); }
  if (t1 <= t0) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let jit = fract(sin(dot(v.pos.xy + F.misc.x * 0.618, vec2f(12.9898, 78.233))) * 43758.5453);
  var T = 1.0; var C = vec3f(0.0);
  let sunL = F.sunColor.rgb * F.sunColor.a; let amb = mix(F.skyHorizon.rgb, F.skyTop.rgb, 0.6) * 0.75;
  let toward = max(dot(dir, F.sunDir.xyz), 0.0);
  let glow = 1.0 + 1.6 * pow(toward, 8.0);                     // cloud edges light up toward the sun
  var tPrev = t0;
  for (var i = 0; i < STEPS; i++) {
    // steps grow with distance: fine near the eye, coarse far away
    let f = (f32(i) + jit) / f32(STEPS);
    let t = t0 + (t1 - t0) * f * (0.35 + 0.65 * f);
    let fn1 = (f32(i) + 1.0) / f32(STEPS);
    let ds = t0 + (t1 - t0) * fn1 * (0.35 + 0.65 * fn1) - tPrev;
    tPrev += ds;
    let c = textureSampleLevel(tC, sLin, boxUVW(cam + dir * t), 0.0);
    let dens = c.y + c.z * 0.5;
    if (dens > 0.004) {
      let dT = exp(-dens * 0.011 * ds);
      let smoky = c.z * 0.5 / dens;
      let lit = (sunL * c.a * glow * 0.85 + amb) * mix(1.0, 0.10, smoky);
      // far cloud takes on the colour of the air in between
      let air = 1.0 - exp(-t * F.fog.a);
      C += T * (1.0 - dT) * mix(lit, F.fog.rgb * 1.05, air);
      T *= dT;
      if (T < 0.02) { break; }
    }
  }
  return vec4f(C, T);
}
`;
