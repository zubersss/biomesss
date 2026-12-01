import { FRAME } from './common.js';
import { PARTICLE_STRUCT } from './sim.js';
// Draws every particle as a small card facing the eye (rain as a streak along its fall).
// One pipeline for all kinds: colours are multiplied by their alpha, so alpha 0 with colour means "glow".
export const PARTICLE_DRAW = /* wgsl */`
${FRAME}
${PARTICLE_STRUCT}
@group(1) @binding(0) var<storage, read> parts : array<Particle>;
@group(1) @binding(1) var tNoise : texture_2d<f32>;
@group(1) @binding(2) var sTri : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) color : vec4f, @location(2) @interpolate(flat) shape : f32, @location(3) @interpolate(flat) own : f32 }

@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let pt = parts[ii];
  var o : VOut;
  let kind = i32(floor(pt.kind)); let own = fract(pt.kind);
  if (pt.life <= 0.0 || kind < 1) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32(vi >> 1u) * 2.0 - 1.0);
  var col = vec4f(1.0); var shape = 0.0; var lit = 1.0;
  var fade = smoothstep(0.0, 0.4, pt.life);
  switch kind {
    case 1 { col = vec4f(0.84, 0.64, 0.42, 0.55); shape = 4.0; }
    case 2 { col = vec4f(0.92, 0.94, 0.97, 0.85); }
    case 3 { shape = 1.0;
             // (the place gives the leaves their colour: autumn reds and golds in a forest, green and straw from palms)
             col = vec4f(mix(F.leaf.rgb, mix(mix(vec3f(0.80, 0.28, 0.06), vec3f(0.90, 0.62, 0.10), fract(own * 7.3)), vec3f(0.55, 0.16, 0.05), step(0.7, own)), F.leaf.a) * (0.75 + 0.5 * fract(own * 3.1)), 1.0); }
    case 4 { col = vec4f(0.55, 0.62, 0.72, 0.38); shape = 2.0; }
    case 5 { col = vec4f(1.6, 0.34, 0.03, 0.0); lit = 0.0; }
    case 6 { col = vec4f(0.85, 0.88, 0.92, 0.30); }
    case 7 { col = vec4f(0.30, 0.52, 0.66, 0.75); shape = 3.0; }
    case 8 { col = vec4f(vec3f(0.55 + 0.45 * clamp(pt.life * 2.0, 0.0, 1.0)), 0.0); lit = 0.0; shape = 5.0; }
    case 9 { col = vec4f(0.05, 0.05, 0.055, 0.30); }
    default { col = vec4f(0.80, 0.82, 0.86, 0.24); }
  }
  // sizes come from the rule shared with the count of what the particles cover: at least a pixel or two wide,
  // and never more than a set share of the picture, however near
  let lk = particleLook(kind, pt.life);
  let centre = F.viewProj * vec4f(pt.pos, 1.0);
  let px = centre.w * F.misc.w;                 // size of one pixel in metres at this distance
  var size = clamp(lk.size, vec2f(lk.minPx * px), vec2f(px * F.viewport.y * lk.maxFrac));
  // big soft puffs fade out right in front of the eye instead of filling the picture
  if (kind == 6 || kind >= 8) { fade *= smoothstep(1.0, 4.0, centre.w); }
  if (kind == 1) { fade *= smoothstep(0.8, 2.5, centre.w); }                // and blown sand does not streak across the lens
  col.a *= fade; if (lit < 0.5) { col = vec4f(col.rgb * fade, 0.0); }
  if (fade <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  var right = F.camRight.xyz; var up = F.camUp.xyz;
  if (shape == 2.0) {                           // a streak along the way it falls
    up = normalize(pt.vel + vec3f(0.0, -0.001, 0.0));
    right = normalize(cross(up, F.cam.xyz - pt.pos));
  } else if (shape == 4.0) {                    // blown sand: a short streak along the way it flies, longer the faster
    let sp = length(pt.vel);
    if (sp > 1.5) {
      up = pt.vel / sp; right = normalize(cross(up, F.cam.xyz - pt.pos));
      size.y = min(min(size.y * (1.0 + sp * 0.45), 0.5), px * F.viewport.y * 0.035);
    }
    shape = 0.0;
  } else if (shape == 5.0) {                    // a flame: a tongue standing the way it rises, leaning with the wind, taller than wide
    up = normalize(pt.vel * vec3f(0.5, 0.35, 0.5) + vec3f(0.0, 2.0, 0.0)); right = normalize(cross(up, F.cam.xyz - pt.pos));
    size = vec2f(size.x * 1.7, size.y * 1.9);
  } else if (shape == 1.0) {                    // a leaf tumbles
    let a = F.cam.w * (2.0 + own * 5.0) * step(0.2, length(pt.vel)) + own * 40.0;
    let c = cos(a); let s = sin(a);
    let r2 = right * c + up * s; up = (up * c - right * s) * (0.35 + 0.65 * abs(cos(a * 0.7 + own * 9.0))); right = r2;
  }
  let world = pt.pos + right * corner.x * size.x + up * corner.y * size.y;
  o.pos = F.viewProj * vec4f(world, 1.0);
  o.uv = corner;
  // lit by the sun and the sky like everything else (a glow is its own light)
  let light = mix(vec3f(1.0), F.sunColor.rgb * F.sunColor.a * 0.55 + F.skyTop.rgb * 0.7 + F.skyHorizon.rgb * 0.3, lit);
  o.color = vec4f(col.rgb * light, col.a);
  o.shape = shape; o.own = own;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  var a = 1.0;
  let r = length(v.uv);
  let sh = i32(v.shape + 0.5);
  if (sh == 1) { a = step(abs(v.uv.x) * 1.5 + abs(v.uv.y), 1.0); }
  else if (sh == 2) { a = (1.0 - abs(v.uv.x)) * (1.0 - v.uv.y * v.uv.y); }
  else if (sh == 3) { a = smoothstep(1.0, 0.75, r) * (0.75 + 0.5 * smoothstep(0.9, 0.2, distance(v.uv, vec2f(-0.3, 0.35)))); }
  else if (sh == 5) {
    // a tongue of flame: wide at the foot and drawn to a point, its edge eaten away by noise that streams upward
    // (more toward the tip); yellow at the heart, orange, then red at the edge and the tip. It covers what is
    // behind it rather than adding to it: many flames together stay the colour of fire instead of burning out to white.
    let y = v.uv.y * 0.5 + 0.5; let t = F.cam.w;
    // (the noise is read coarsely: a flame is only some tens of pixels across, and fine noise would speckle it)
    let n1 = textureSampleLevel(tNoise, sTri, vec2f(v.uv.x * 0.025 + v.own * 7.0, y * 0.04 - t * (0.10 + 0.06 * v.own) + v.own * 3.0), 2.0).r;
    let n2 = textureSampleLevel(tNoise, sTri, vec2f(v.uv.x * 0.09 + v.own * 3.0, y * 0.13 - t * 0.30), 1.0).a;
    // it licks from side to side, more toward the tip
    let x = v.uv.x + sin(y * 4.5 - t * (6.0 + 3.0 * v.own) + v.own * 40.0) * 0.20 * y * y + (n1 - 0.5) * 0.7 * y;
    // a teardrop: a rounded foot, widest a fifth of the way up, drawn out to a point
    let w = 0.60 * smoothstep(0.0, 0.2, y) * pow(max(1.0 - y, 0.0), 0.75) + 0.04 * (1.0 - y);
    let edge = w - abs(x) - (n2 - 0.45) * (0.10 + 0.90 * y) * 0.40;
    let body = smoothstep(0.0, 0.10, edge);
    let core = smoothstep(0.08, 0.42, edge) * (1.0 - y * 0.75);
    var c = mix(vec3f(1.1, 0.06, 0.004), vec3f(2.2, 0.38, 0.02), smoothstep(0.0, 0.5, core + (1.0 - y) * 0.25));
    c = mix(c, vec3f(2.8, 1.0, 0.10), smoothstep(0.6, 1.0, core));
    let al = body * v.color.r * 0.8;
    return vec4f(c * al, al);
  }
  else { a = smoothstep(1.0, 0.35, r); }
  if (v.color.a == 0.0) { return vec4f(v.color.rgb * a, 0.0); }        // glow: adds light
  return vec4f(v.color.rgb * v.color.a * a, v.color.a * a);
}
`;
