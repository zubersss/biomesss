import { FRAME, SKY } from './common.js';
import { PORTAL_TALL, PORTAL_SINK } from '../../game/powers.js';
// Bolts of lightning and the rims of the holes of space: bright streaks drawn as ribbons that face the eye, added to
// the picture. Instances 0..3: the bolts' cores (white, thin); 4..7: their glow (blue, wide); 8, 9: the rims of the
// way in (violet) and the way out (teal), an upright oval standing on the ground, facing its way; 10, 11: their wide soft glow.
// Every instance is one triangle strip of 2 x (SEG + 1) corners (a ring's last corner meets its first).
export const STREAK_SEG = 28;
export const STREAKS = /* wgsl */`
${FRAME}
${SKY}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f, @location(1) across : f32 }
const SEG = ${STREAK_SEG};
fn h1(n : f32) -> f32 { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }

@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.color = vec3f(0.0); o.across = 0.0;
  let k = f32(vi / 2u) / f32(SEG);                       // 0 at the top (or a meteor's head), 1 at the ground (or its tail's end)
  let side = f32(vi & 1u) * 2.0 - 1.0;
  var p = vec3f(0.0); var tang = vec3f(0.0, -1.0, 0.0); var width = 0.0; var col = vec3f(0.0);
  if (ii < 8u) {
    let b = F.bolts[ii % 4u];
    if (b.w <= 0.0 || b.w >= 1.0) { return o; }
    // a jagged path from a cloud a hundred and forty metres up down to where it strikes; the kinks are its own
    let seed = b.x * 0.137 + b.z * 0.311;
    let top = vec3f(b.x + (h1(seed) - 0.5) * 30.0, b.y + 140.0, b.z + (h1(seed + 1.0) - 0.5) * 30.0);
    let base = vec3f(b.x, b.y, b.z);
    let kink = (1.0 - k * 0.8) * 9.0;
    let jit = vec3f(h1(seed + k * 37.0) - 0.5, 0.0, h1(seed + k * 53.0 + 9.0) - 0.5) * kink * step(0.01, k) * step(k, 0.99);
    p = mix(top, base, k) + jit;
    let kn = min(k + 1.0 / f32(SEG), 1.0);
    let jn = vec3f(h1(seed + kn * 37.0) - 0.5, 0.0, h1(seed + kn * 53.0 + 9.0) - 0.5) * (1.0 - kn * 0.8) * 9.0 * step(kn, 0.99);
    tang = normalize(mix(top, base, kn) + jn - p + vec3f(0.0, -0.01, 0.0));
    // it flickers: bright, dim, bright again, then gone
    let flick = (1.0 - b.w) * (0.55 + 0.45 * step(0.5, fract(b.w * 6.0 + 0.2)));
    if (ii < 4u) { width = 0.35; col = vec3f(2.4, 2.5, 3.0) * 6.0 * flick; }
    else { width = 3.2; col = vec3f(0.55, 0.65, 1.3) * 1.6 * flick; }
  } else {
    // a doorway of space: a ring of light round its upright oval (its foot sunk a little into the ground), turning
    // slowly, brighter where it is linked to the other
    let w = ii - 8u; let h = F.portals[w % 2u];
    if (h.w <= 0.0) { return o; }
    let yaw = select(F.worldx[1].x, F.worldx[1].y, (w % 2u) == 1u);
    let across0 = vec3f(cos(yaw), 0.0, sin(yaw)); let H = ${PORTAL_TALL} * h.w;
    let mid = vec3f(h.x, h.y + ${(0.5 - PORTAL_SINK).toFixed(3)} * H, h.z);
    let a = k * 6.2831853 + F.cam.w * select(0.7, -0.7, (w % 2u) == 1u);
    let wob = 1.0 + 0.03 * sin(a * 5.0 + F.cam.w * 3.0);
    p = mid + across0 * (cos(a) * h.w * wob) + vec3f(0.0, sin(a) * 0.5 * H * wob, 0.0);
    tang = normalize(across0 * (-sin(a) * h.w) + vec3f(0.0, cos(a) * 0.5 * H, 0.0));
    let linked = 0.55 + 0.45 * F.fx.y;
    let hue = select(vec3f(1.3, 0.75, 2.6), vec3f(0.45, 2.0, 1.9), (w % 2u) == 1u);
    if (w < 2u) { width = 0.22; col = (hue * 0.6 + vec3f(1.6)) * 2.2 * linked; }
    else { width = 1.6; col = hue * 0.9 * linked; }
  }
  let toEye = normalize(F.cam.xyz - p);
  let across = normalize(cross(tang, toEye));
  o.pos = F.viewProj * vec4f(p + across * side * width, 1.0);
  // (behind a cloud, or seen from inside one, a bolt is hidden as much as the land behind it: per corner)
  let cb = cloudsBetween(p, distance(F.cam.xyz, p));
  o.color = col * (1.0 - cb.a); o.across = side;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let a = 1.0 - abs(v.across);
  return vec4f(v.color * a * a, 0.0);
}
`;
