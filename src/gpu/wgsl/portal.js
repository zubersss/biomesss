import { FRAME, SKY, CLOUD_DIP } from './common.js';
import { PORTAL_TALL, PORTAL_SINK } from '../../game/powers.js';
import { SKY_PASS } from './terrain.js';
// (the main sky's look under bent time, taken from its own shader so that the two skies always agree)
const TIME_SKY = SKY_PASS.slice(SKY_PASS.indexOf('fn timeSky'), SKY_PASS.indexOf('// The sky where nothing stands'));
// The doorways of space: the view through them and the doorways themselves.

// The sky seen through a doorway (drawn into the doorway's own picture, from the eye carried through the pair): the
// sky's colour for each way, and the clouds over it read from the main eye's cloud picture, through the main eye's
// projection (F.picVP): where the carried eye looks outside what the main eye sees, the sky shows without its clouds
// (faded out at the picture's edge, not cut).
export const PORTAL_SKY = /* wgsl */`
${FRAME}
${SKY}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);          // depth 0 = the far end (reversed depth)
}
${TIME_SKY}
@fragment fn fs(v : SOut) -> @location(0) vec4f {
  // (its near plane is slanted onto the way out and its far plane lies past every point: two depths near the near
  // one, on this pixel's ray, give the way along it; the eye's place is not used, so the way does not turn over at
  // grazing angles nor vanish with the eye in the doorway's plane)
  let a = F.invViewProj * vec4f(v.ndc, 0.95, 1.0); let b = F.invViewProj * vec4f(v.ndc, 0.9, 1.0);
  let dir = normalize(b.xyz / b.w - a.xyz / a.w);
  var cl = vec4f(0.0, 0.0, 0.0, 1.0);
  var edge = 0.0;
  let pc = F.picVP * vec4f(dir, 0.0);
  if (pc.w > 1e-4) {
    let nd = pc.xy / pc.w;
    edge = 1.0 - smoothstep(0.85, 1.0, max(abs(nd.x), abs(nd.y)));
    if (edge > 0.0) {
      let uv = min(vec2f(nd.x * 0.5 + 0.5, 0.5 - nd.y * 0.5) * F.sky[0].xy, F.sky[0].zw);
      cl = skyPicSmooth(uv, 0);
    }
  }
  // where the main eye's picture does not reach (a turned pair looks elsewhere), the clouds as a flat layer: how much
  // sunlight the clouds over the layer's floor let through there (their shadow map, a map round the eye), lit as the
  // sky is lit, fading with distance
  if (edge < 1.0 && dir.y > 0.02) {
    let t = (F.sky[3].x - ${CLOUD_DIP}.0 - F.cam.y) / dir.y;
    let uv = (F.cam.xz + dir.xz * t + F.world.xy - F.sky[1].xy) * F.sky[1].zw;
    if (t > 0.0 && all(uv > vec2f(0.0)) && all(uv < vec2f(1.0))) {
      let cover = (1.0 - textureSampleLevel(tSkyPic, sSkyPic, uv, 2, 0.0).r) * (1.0 - smoothstep(5000.0, 11000.0, t));
      let lit = (F.sunColor.rgb * F.sunColor.a * 0.55 + F.skyHorizon.rgb * 0.45 + F.skyTop.rgb * 0.1) * mix(1.05, 0.62, cover);
      cl = mix(vec4f(lit * cover, 1.0 - cover), cl, edge);
    }
  }
  return vec4f(fogBanks(timeSky(skyColor(dir) * cl.a + cl.rgb), -dir, 2500.0), 1.0);
}
`;

// The doorways in the picture: each an upright oval (its foot sunk a little into the ground) filled, seen from its
// front, with the view through it (the picture drawn from the carried eye, read where this pixel falls in it), or a
// swirl (no way out yet, too small or too far for the view, the governor's last step); from behind, a dim swirl.
// Drawn first in the picture, writing depth, so that what stands behind a doorway is not painted at all. (Instances 0,
// 1: the way in, the way out; OVAL_SEG triangles each, a fan round its middle.)
export const OVAL_SEG = 40;
export const PORTAL_OVAL = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tView : texture_2d<f32>;
@group(1) @binding(1) var sView : sampler;
// box: the view's box on the picture (ndc x0, y0, x1, y1); fill: the share of the view texture it fills (u, v),
// which doorway shows it (0 or 1; -1 none), how far open the pair is
struct Oval { box : vec4f, fill : vec4f }
@group(1) @binding(2) var<uniform> O : Oval;
struct VOut { @builtin(position) pos : vec4f, @location(0) local : vec2f, @location(1) @interpolate(flat) which : f32, @location(2) @interpolate(flat) front : f32 }
const SEG = ${OVAL_SEG}u;
@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.local = vec2f(0.0); o.which = f32(ii); o.front = 0.0;
  let h = F.portals[ii];
  if (h.w <= 0.0) { return o; }
  let yaw = select(F.worldx[1].x, F.worldx[1].y, ii == 1u);
  let across = vec3f(cos(yaw), 0.0, sin(yaw)); let n = vec3f(sin(yaw), 0.0, -cos(yaw));
  let H = ${PORTAL_TALL} * h.w;
  let foot = vec3f(h.x, h.y, h.z);
  let mid = foot + vec3f(0.0, ${(0.5 - PORTAL_SINK).toFixed(3)} * H, 0.0);
  let tri = vi / 3u; let corner = vi % 3u;
  var l = vec2f(0.0);
  if (corner != 0u) { let a = f32(tri + corner - 1u) / f32(SEG) * 6.2831853; l = vec2f(cos(a), sin(a)); }
  // (a few centimetres off its plane, away from the eye: the ring of light drawn over it is not cut by it)
  let side = select(-1.0, 1.0, dot(F.cam.xyz - foot, n) >= 0.0);
  let p = mid + across * (l.x * h.w) + vec3f(0.0, l.y * 0.5 * H, 0.0) - n * side * 0.04;
  o.pos = F.viewProj * vec4f(p, 1.0); o.local = l; o.front = side;
  return o;
}
fn swirl(l : vec2f, which : f32, dim : f32) -> vec3f {
  let d = length(l); let spin = select(1.0, -1.0, which > 0.5);
  let arms = 0.5 + 0.5 * sin(atan2(l.y, l.x) * 3.0 + spin * F.cam.w * 2.5 + d * 9.0 * spin);
  let hue = select(vec3f(0.55, 0.30, 1.0), vec3f(0.20, 0.85, 0.80), which > 0.5);
  return mix(vec3f(0.012, 0.006, 0.024), hue * 0.45, arms * smoothstep(0.05, 0.95, d)) * dim;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let front = v.front > 0.0;
  let l = v.local; let d = length(l);
  if (front && abs(O.fill.z - v.which) < 0.5) {
    // where this pixel falls in the view's box, and so in the view's texture
    let ndc = vec2f(v.pos.x * F.viewport.z * 2.0 - 1.0, 1.0 - v.pos.y * F.viewport.w * 2.0);
    let t = (ndc - O.box.xy) / max(O.box.zw - O.box.xy, vec2f(1e-5));
    let uv = clamp(vec2f(t.x, 1.0 - t.y), vec2f(0.0), vec2f(1.0)) * O.fill.xy;
    let seen = textureSampleLevel(tView, sView, uv, 0.0).rgb;
    // (a thin shimmer of the swirl at the rim, so the doorway reads as a doorway)
    return vec4f(mix(seen, swirl(l, v.which, 1.0), smoothstep(0.86, 1.0, d) * 0.6), 1.0);
  }
  return vec4f(swirl(l, v.which, select(0.35, 1.0, front)), 1.0);
}
`;
