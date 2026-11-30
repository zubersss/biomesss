import { FRAME } from './common.js';
import { PARTICLE_STRUCT } from './sim.js';
// Draws every particle as a small card facing the eye (rain as a streak along its fall).
// One pipeline for all kinds: colours are multiplied by their alpha, so alpha 0 with colour means "glow".
export const PARTICLE_DRAW = /* wgsl */`
${FRAME}
${PARTICLE_STRUCT}
@group(1) @binding(0) var<storage, read> parts : array<Particle>;
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) color : vec4f, @location(2) shape : f32 }

@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let pt = parts[ii];
  var o : VOut;
  let kind = i32(floor(pt.kind)); let own = fract(pt.kind);
  if (pt.life <= 0.0 || kind < 1) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32(vi >> 1u) * 2.0 - 1.0);
  var size = vec2f(0.05); var col = vec4f(1.0); var minPx = 1.6; var shape = 0.0; var lit = 1.0;
  let fade = smoothstep(0.0, 0.4, pt.life);
  switch kind {
    case 1 { size = vec2f(0.035); col = vec4f(0.86, 0.72, 0.50, 0.6); }
    case 2 { size = vec2f(0.05); col = vec4f(1.0, 1.0, 1.0, 0.85); minPx = 2.0; }
    case 3 { size = vec2f(0.10, 0.14); shape = 1.0; minPx = 2.5;
             col = vec4f(mix(mix(vec3f(0.80, 0.28, 0.06), vec3f(0.90, 0.62, 0.10), fract(own * 7.3)), vec3f(0.55, 0.16, 0.05), step(0.7, own)), 1.0); }
    case 4 { size = vec2f(0.018, 0.40); col = vec4f(0.78, 0.86, 1.0, 0.38); shape = 2.0; minPx = 1.2; }
    case 5 { size = vec2f(0.05); col = vec4f(5.0, 1.7, 0.35, 0.0); lit = 0.0; minPx = 2.0; }
    case 6 { size = vec2f(0.20); col = vec4f(1.0, 1.0, 1.0, 0.30); }
    case 7 { size = vec2f(0.24); col = vec4f(0.45, 0.72, 0.90, 0.75); shape = 3.0; }
    case 8 { size = vec2f(0.35 + pt.life * 0.9); col = vec4f(mix(vec3f(2.6, 0.5, 0.06), vec3f(4.5, 2.2, 0.5), clamp(pt.life * 1.6, 0.0, 1.0)) * 0.5, 0.0); lit = 0.0; }
    case 9 { size = vec2f(clamp(4.6 - pt.life * 0.65, 1.0, 4.6)); col = vec4f(0.07, 0.07, 0.08, 0.22); }
    default { size = vec2f(clamp(3.4 - pt.life * 0.7, 0.8, 3.4)); col = vec4f(0.96, 0.97, 1.0, 0.18); }
  }
  col.a *= fade; if (lit < 0.5) { col = vec4f(col.rgb * fade, 0.0); }
  // keep small things at least a pixel or two wide, and big soft things from filling the screen
  let centre = F.viewProj * vec4f(pt.pos, 1.0);
  let px = centre.w * F.misc.w;                 // size of one pixel in metres at this distance
  size = clamp(size, vec2f(minPx * px), vec2f(px * F.viewport.y * 0.22));
  var right = F.camRight.xyz; var up = F.camUp.xyz;
  if (shape == 2.0) {                           // a streak along the way it falls
    up = normalize(pt.vel + vec3f(0.0, -0.001, 0.0));
    right = normalize(cross(up, F.cam.xyz - pt.pos));
  } else if (shape == 1.0) {                    // a leaf tumbles
    let a = F.cam.w * (2.0 + own * 5.0) * step(0.2, length(pt.vel)) + own * 40.0;
    let c = cos(a); let s = sin(a);
    let r2 = right * c + up * s; up = (up * c - right * s) * (0.35 + 0.65 * abs(cos(a * 0.7 + own * 9.0))); right = r2;
  }
  let world = pt.pos + right * corner.x * size.x + up * corner.y * size.y;
  o.pos = F.viewProj * vec4f(world, 1.0);
  o.uv = corner;
  let light = mix(1.0, F.sunColor.a * 0.55 + 0.45, lit);
  o.color = vec4f(col.rgb * light, col.a);
  o.shape = shape;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  var a = 1.0;
  let r = length(v.uv);
  if (v.shape == 1.0) { a = step(abs(v.uv.x) * 1.5 + abs(v.uv.y), 1.0); }
  else if (v.shape == 2.0) { a = (1.0 - abs(v.uv.x)) * (1.0 - v.uv.y * v.uv.y); }
  else if (v.shape == 3.0) { a = smoothstep(1.0, 0.75, r) * (0.75 + 0.5 * smoothstep(0.9, 0.2, distance(v.uv, vec2f(-0.3, 0.35)))); }
  else { a = smoothstep(1.0, 0.35, r); }
  if (v.color.a == 0.0) { return vec4f(v.color.rgb * a, 0.0); }        // glow: adds light
  return vec4f(v.color.rgb * v.color.a * a, v.color.a * a);
}
`;
