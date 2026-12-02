import { FRAME } from './common.js';
// Bolts of lightning and falling meteors: bright streaks drawn as ribbons that face the eye, added to the picture.
// Instances 0..3: the bolts' cores (white, thin); 4..7: their glow (blue, wide); 8..11: meteors (a white-hot head and
// a long tail back along the way they came). Every instance is one triangle strip of 2 x (SEG + 1) corners.
export const STREAK_SEG = 14;
export const STREAKS = /* wgsl */`
${FRAME}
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
    let m0 = F.meteors[(ii - 8u) * 2u]; let m1 = F.meteors[(ii - 8u) * 2u + 1u];
    if (m0.w <= 0.0 || m0.w >= 1.0) { return o; }
    // it comes in from high up on the far side (a grazing one low and long), and strikes at the end of its fall
    // (about thirty degrees up: steep enough to read as falling, low enough to be seen coming from the far side)
    let come = normalize(vec3f(m1.x, select(0.6, 0.22, m1.w > 0.5), m1.y));
    let travel = select(320.0, 300.0, m1.w > 0.5);
    let head = vec3f(m0.x, m0.y, m0.z) + come * travel * (1.0 - m0.w);
    let tail = 24.0 + m1.z * 4.0;
    p = head + come * tail * k * k;
    tang = come;
    width = (0.6 + m1.z * 0.28) * mix(1.6, 0.15, k);
    col = mix(vec3f(4.0, 3.2, 2.2) * 3.0, vec3f(2.2, 0.55, 0.08), smoothstep(0.0, 0.35, k)) * (1.0 - k);
  }
  let toEye = normalize(F.cam.xyz - p);
  let across = normalize(cross(tang, toEye));
  o.pos = F.viewProj * vec4f(p + across * side * width, 1.0);
  o.color = col; o.across = side;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let a = 1.0 - abs(v.across);
  return vec4f(v.color * a * a, 0.0);
}
`;
