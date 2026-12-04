import { FRAME, SKY } from './common.js';
// The Sword's light (DESIGN.md 8.2): every instance is one ribbon of SEG segments (6 corners each, a triangle list),
// shaped by its kind in the vertex shader and lit in the fragment shader; added to the picture with a premultiplied
// blend (alpha 0: pure light; alpha 1 and no colour: black, the rift's core and the phantom blade's edge).
// The buffer: SFX_INST instances of 4 vec4 (game/sword.js: kind, age 0..1, realm, width | p0 xyz, slot | p1 xyz,
// detail | p2 xyz, seed), then the trails: 8 past places for each flying sword (slot j at TRAIL_BASE + 8 j), then the
// blade tip's trail (TIP_BASE: 12 places, each the blade's middle then its tip, newest first).
export const SFX_SEG = 32, SFX_INST = 66, SFX_FLY_HIST = 8, SFX_TIP_N = 12;
export const SFX_TRAIL_BASE = SFX_INST * 4, SFX_TIP_BASE = SFX_TRAIL_BASE + 64 * SFX_FLY_HIST;
export const SFX_VEC4 = SFX_TIP_BASE + SFX_TIP_N * 2;
export const SWORDFX = /* wgsl */`
${FRAME}
${SKY}
@group(1) @binding(0) var<storage, read> X : array<vec4f, ${SFX_VEC4}>;
const SEG = ${SFX_SEG}u;
const TRAIL = ${SFX_TRAIL_BASE}u;
const TIP = ${SFX_TIP_BASE}u;
struct VOut { @builtin(position) pos : vec4f, @location(0) col : vec4f, @location(1) uv : vec2f, @location(2) @interpolate(flat) kind : u32,
  @location(3) q : vec4f }
fn h1(n : f32) -> f32 { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
fn hue(realm : f32) -> vec3f { return select(vec3f(0.80, 0.90, 1.0), vec3f(1.0, 0.70, 0.26), realm > 1.5); }
fn off() -> VOut { var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.col = vec4f(0.0); o.uv = vec2f(0.0); o.kind = 0u; o.q = vec4f(0.0); return o; }
// a ribbon corner facing the eye: the point p on a path going along tang, half-width hw (m), never under px pixels
fn facing(p : vec3f, tang : vec3f, side : f32, hw : f32, px : f32) -> vec3f {
  let toEye = F.cam.xyz - p; let d = length(toEye);
  let across = normalize(cross(tang, toEye / max(d, 1e-3)) + vec3f(0.0, 1e-6, 0.0));
  return p + across * side * max(hw, d * F.misc.w * px);
}
fn widthAt(p : vec3f, hw : f32, px : f32) -> f32 { return max(hw, distance(F.cam.xyz, p) * F.misc.w * px); }

@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let A = X[ii * 4u]; let P0 = X[ii * 4u + 1u]; let P1 = X[ii * 4u + 2u]; let P2 = X[ii * 4u + 3u];
  let kind = u32(A.x + 0.5); let age = clamp(A.y, 0.0, 1.0); let realm = A.z; let width = A.w;
  let detail = P1.w;
  let seg = vi / 6u; let cn = vi % 6u;
  let along = f32(seg) + select(0.0, 1.0, cn == 1u || cn == 4u || cn == 5u);
  let side = select(-1.0, 1.0, cn == 2u || cn == 3u || cn == 5u);
  var t = along / f32(SEG);
  let col = hue(realm);
  var o : VOut; o.kind = kind; o.q = vec4f(age, realm, P2.w, 0.0);
  var w = vec3f(0.0); var light = 1.0;
  if (kind == 0u) {
    // slash: a straight core and a wide glow from p0 to p1, drawn on over its first 12 %, fading
    let head = mix(P0.xyz, P1.xyz, min(1.0, age / 0.12));
    let p = mix(P0.xyz, head, t); let tang = normalize(P1.xyz - P0.xyz + vec3f(1e-4, 0.0, 0.0));
    let core = max(width * 0.5, 0.02);
    let hw = max(core * 6.0, widthAt(p, 0.0, 7.0));
    w = facing(p, tang, side, hw, 7.0);
    o.q.w = clamp(widthAt(p, core, 1.3) / hw, 0.02, 1.0);
    light = pow(1.0 - age, 1.5) * smoothstep(0.0, 0.02, t) * (1.0 - smoothstep(0.98, 1.0, t) * step(0.12, age));
  } else if (kind == 1u) {
    // the phantom blade: a great blade standing in the plane of the cut, coming down onto it over the first half of
    // its age; three afterimages above it (8 segments each), off at the knob's level 1
    let copy = seg / 8u;
    if (copy > 0u && detail > 0.5) { return off(); }
    t = (f32(seg % 8u) + select(0.0, 1.0, cn == 1u || cn == 4u || cn == 5u)) / 8.0;
    let L = distance(P0.xyz, P1.xyz); let H = clamp(L * 0.05, 4.0, 48.0);
    let lag = f32(copy) * 0.133;                    // (0.06 s of the core's 0.45 s)
    let land = smoothstep(0.0, 0.5, age - lag);
    let drop = H * 6.0 * (1.0 - land);
    let prof = sqrt(clamp((1.0 - t) / 0.2, 0.0, 1.0)) * (0.75 + 0.25 * smoothstep(0.0, 0.1, t));
    let y = select(0.0, H * prof, side > 0.0);
    w = mix(P0.xyz, P1.xyz, t) + vec3f(0.0, drop + y, 0.0);
    // never thinner than about 9 px, however edge-on it is seen (from behind the player it lies along the view: review
    // look-4): the edge and the spine pushed 4.5 px apart, square to the blade and the eye, the spine the upper side
    let bt = normalize(P1.xyz - P0.xyz + vec3f(1e-4, 0.0, 0.0)); let be = F.cam.xyz - w; let bd = length(be);
    let bx = cross(bt, be / max(bd, 1e-3));
    w += normalize(bx * select(1.0, -1.0, bx.y < 0.0) + vec3f(0.0, 1e-6, 0.0)) * side * bd * F.misc.w * 4.5;
    light = (1.0 - smoothstep(0.5, 1.0, age)) * select(select(select(0.12, 0.25, copy == 2u), 0.45, copy == 1u), 1.0, copy == 0u) * step(lag, age);
    o.q.w = f32(copy);
  } else if (kind == 2u) {
    // a ring of force: a band slanting up and out, its radius growing out to p1.x
    let R = P1.x * (1.0 - pow(1.0 - age, 3.0)); let a = t * 6.2831853;
    let dir = vec3f(cos(a), 0.0, sin(a));
    let c = P0.xyz + dir * R + vec3f(0.0, 0.4, 0.0);
    let hw = widthAt(c, max(width, 0.4), 3.0);
    w = c + (dir + vec3f(0.0, 1.0, 0.0)) * (side * 0.5 + 0.5) * hw * 0.7;
    light = pow(1.0 - age, 2.0);
  } else if (kind == 3u) {
    // a flying sword: a small blade at p0 pointing along p1 - p0 (4 segments), and its trail through its 8 past
    // places (28 segments; off at the knob's level 2)
    let dir = normalize(P1.xyz - P0.xyz + vec3f(0.0, 1e-4, 0.0));
    let big = select(1.4, 3.0, realm > 1.5) * max(1.0, width);         // (width over 1: the Sky Piercer's great swords)
    if (seg < 4u) {
      let u = t * 8.0;                                         // 0..1 over the blade
      let p = P0.xyz + dir * big * (u - 0.3);
      let prof = select(mix(0.35, 1.0, u / 0.3), 1.0 - smoothstep(0.75, 1.0, u), u > 0.3);
      w = facing(p, dir, side, 0.09 * big * prof, 1.5);
      o.q.w = 0.0; light = 1.0;
    } else {
      if (detail > 1.5) { return off(); }
      let u = (along - 4.0) / 28.0; let f = u * 7.0; let i0 = min(u32(f), 6u);
      let base = TRAIL + u32(P0.w + 0.5) * 8u;
      let a = X[base + i0].xyz; let b = X[base + i0 + 1u].xyz;
      let p = mix(a, b, f - f32(i0));
      w = facing(p, normalize(b - a + dir * 1e-3), side, 0.16 * big * (1.0 - u), 1.5);
      o.q.w = 1.0; light = (1.0 - u) * (1.0 - u);
    }
  } else if (kind == 4u || kind == 5u) {
    // the rift's sheet (p2.y tall) or the time sheet (30 m): an upright strip over p0 -> p1, shaped in the fragments
    let H = select(30.0, max(P2.y, 4.0), kind == 4u);
    let p = mix(P0.xyz, P1.xyz, t);
    w = p + vec3f(0.0, select(-3.0, H * 1.15, side > 0.0), 0.0);
    o.q.w = H * 1.15 + 3.0;
    light = 1.0;
  } else if (kind == 6u) {
    // a portal's half rim (radius p2.x; p2.yz the cut's way): the half circle on the side p1 - p0 points to (the cut's
    // normal, one way or the other), sliding that way off the cut and folding shut toward its middle
    let d = P1.xyz - P0.xyz; let u = normalize(vec3f(d.x, 0.0, d.z) + vec3f(1e-5, 0.0, 0.0)); let l = vec3f(u.z, 0.0, -u.x);
    let span = 3.14159265 * (1.0 - smoothstep(0.3, 1.0, age));
    let a = (t - 0.5) * span;
    let c = P0.xyz + u * (P2.x * 0.6 * smoothstep(0.0, 0.6, age)) + (u * cos(a) + l * sin(a)) * P2.x + vec3f(0.0, 0.5, 0.0);
    w = facing(c, normalize(-u * sin(a) + l * cos(a)), side, 0.8, 2.0);
    light = 1.0 - smoothstep(0.7, 1.0, age);
  } else if (kind == 7u) {
    // the blade tip's trail: swept between the blade's middle and its tip over its last places, tapering away
    let n = max(P0.w, 2.0); let f = t * (n - 1.0); let i0 = min(u32(f), u32(n) - 2u); let k = f - f32(i0);
    let m = mix(X[TIP + i0 * 2u].xyz, X[TIP + i0 * 2u + 2u].xyz, k);
    let tp = mix(X[TIP + i0 * 2u + 1u].xyz, X[TIP + i0 * 2u + 3u].xyz, k);
    w = select(mix(tp, m, 1.0 - 0.6 * (1.0 - t)), tp, side > 0.0);
    light = (1.0 - t) * (1.0 - t);
  } else if (kind == 8u) {
    // sparks along p0 -> p1 (off at the knob's level 1): a strip the fragments scatter them on
    if (detail > 0.5) { return off(); }
    let p = mix(P0.xyz, P1.xyz, t); let tang = normalize(P1.xyz - P0.xyz + vec3f(1e-4, 0.0, 0.0));
    let hw = max(width, 2.0);
    w = facing(p, tang, side, hw, 6.0);
    o.q.w = distance(P0.xyz, P1.xyz) / widthAt(p, hw, 6.0);
    light = pow(1.0 - age, 1.5);
  } else if (kind == 9u) {
    // a level arc: radius p1.x about p0.xz at p0.y, from bearing p1.y through the signed sweep p1.z, width p2.x;
    // swept on over the first 40 % of its age, fading after
    let reveal = min(1.0, age / 0.4);
    let a = P1.y + P1.z * reveal * t;
    let dir = vec3f(cos(a), 0.0, sin(a));
    let c = P0.xyz + dir * P1.x;
    let hw = widthAt(c, max(P2.x * 0.5, 0.1), 3.0);
    w = c + (dir * side + vec3f(0.0, 0.25 * (side + 1.0), 0.0)) * hw;
    o.q.w = reveal;
    light = 1.0 - smoothstep(0.4, 1.0, age);
  } else if (kind == 10u) {
    // the aim in the air (air-aim): a ring facing the eye at p0, radius p1.x but never under 14 px across, its band
    // about 3 px, so that it reads from any side (a level ring is a line seen from beside a cloud)
    let d = distance(F.cam.xyz, P0.xyz);
    let R = max(P1.x, d * F.misc.w * 7.0);
    let a = t * 6.2831853; let rd = F.camRight.xyz * cos(a) + F.camUp.xyz * sin(a);
    let hw = max(width * 0.5, d * F.misc.w * 1.6);
    w = P0.xyz + rd * (R + side * hw);
    light = 1.0;
  } else {
    return off();
  }
  // behind a cloud the light is hidden as the land is (not the aim's ring: it stands on the cloud); far off it sinks
  // into the air
  let dist = distance(F.cam.xyz, w);
  if (kind != 10u) {
    let cb = cloudsBetween(w, dist);
    light *= (1.0 - cb.a) * (1.0 - smoothstep(0.35, 1.0, dist / max(F.skyMid.w, 1000.0)));
  }
  o.pos = F.viewProj * vec4f(w, 1.0);
  o.col = vec4f(col, light);
  o.uv = vec2f(t, side);
  return o;
}

@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let col = v.col.rgb; let L = v.col.a; let age = v.q.x; let gold = v.q.y > 1.5;
  let x = abs(v.uv.y); let t = v.uv.x;
  let wc = select(vec3f(1.0), vec3f(1.0, 0.78, 0.42), gold);   // the white of the core: warm in realm II
  let ft = fwidth(t);                                // (before the branches: derivatives want them all alike)
  switch v.kind {
    case 0u: {                                       // slash: core and glow
      let core = 1.0 - smoothstep(v.q.w * 0.5, v.q.w, x);
      let glow = exp(-x * x * 5.0);
      return vec4f((wc * core * 4.0 + col * (core * 3.0 + glow * 0.8)) * L, 0.0);
    }
    case 1u: {                                       // the phantom blade: black edge, gold-white body
      let up = v.uv.y * 0.5 + 0.5;                   // 0 at the edge, 1 at the spine
      let first = v.q.w < 0.5;
      if (up < 0.07 && first) { return vec4f(0.0, 0.0, 0.0, L); }
      // (brighter than before, with a core: review look-4. A deeper, dimmer gold was tried and read paler on a bright sky)
      let body = mix(vec3f(2.4, 2.1, 1.5), vec3f(1.6, 0.95, 0.25), up) * 1.35;
      // a white-gold core just above the black edge (under a slash's core of about 7: the bloom stays in hand)
      let cu = (up - 0.15) / 0.07;
      let core = exp(-cu * cu) * select(0.5, 1.0, first);
      return vec4f((body * (0.5 + 0.5 * (1.0 - up)) * (1.0 - 0.6 * up) + wc * core * 2.6) * L, L * select(0.06, 0.18, first) * (1.0 - up));
    }
    case 2u: { let a = 1.0 - x; return vec4f(col * a * a * 2.5 * L, 0.0); }
    case 10u: { let a = 1.0 - smoothstep(0.55, 1.0, x); return vec4f((col * 0.9 + vec3f(1.1)) * a * L, 0.0); }      // the aim's ring
    case 3u: {
      if (v.q.w < 0.5) { let a = 1.0 - smoothstep(0.2, 1.0, x); return vec4f((vec3f(0.35) * a + col * 1.7 * a) * L, L * a * 0.3); }
      let a = 1.0 - x; return vec4f(col * a * a * 1.4 * L, 0.0);
    }
    case 4u: {                                       // the rift: a torn lens, black at its core, violet-gold rims, ragged
      let up = (v.uv.y * 0.5 + 0.5) * v.q.w - 3.0;   // metres over the line
      let H = (v.q.w - 3.0) / 1.15;
      let open = smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.93, 1.0, age));
      let rag = 0.08 * (h1(floor(t * 90.0) + floor(F.cam.w * 12.0)) - 0.5) + 0.04 * sin(t * 61.0 + F.cam.w * 5.0);
      let hh = 0.5 * H * (pow(max(sin(3.14159265 * t), 0.0), 0.7) + rag) * open;   // the lens's half-height
      let d = hh - abs(up - 0.5 * H);                // metres inside its edge
      if (d > 0.45 * hh && open > 0.01) { return vec4f(0.0, 0.0, 0.0, 1.0); }
      let rim = 1.0 - smoothstep(0.0, max(0.55 * hh, 1.0) + 3.0, abs(d - 0.45 * hh));
      let c = mix(vec3f(2.6, 1.7, 0.45), vec3f(1.1, 0.35, 2.6), smoothstep(0.0, 0.45 * hh + 0.01, d));
      return vec4f(c * rim * rim * 2.2 * open, select(0.0, rim * 0.6, d > 0.0));
    }
    case 5u: {                                       // the time sheet: pale glass, a ripple frozen in it
      let up = v.uv.y * 0.5 + 0.5;
      let fade = smoothstep(0.0, 0.04, age) * (1.0 - smoothstep(0.96, 1.0, age)) * smoothstep(0.0, 0.03, t) * smoothstep(1.0, 0.97, t);
      let s = t * 400.0;
      let rip = 0.5 + 0.5 * sin(s + up * 9.0 + 2.0 * sin(s * 0.13 + up * 3.0) + F.cam.w * 0.15);
      let k = fade * pow(1.0 - up, 2.0) * (0.5 + 0.5 * rip * (1.0 - smoothstep(0.5, 2.0, ft * 400.0)));
      return vec4f(vec3f(0.55, 0.75, 1.0) * k * 0.35, k * 0.06);
    }
    case 6u: {
      let c = vec3f(0.9, 1.4, 2.3);                  // (between the way in's violet and the way out's teal)
      let a = 1.0 - x; return vec4f((c * 0.6 + vec3f(1.6)) * a * a * 1.6 * L, 0.0);
    }
    case 7u: {                                       // the tip's trail: brightest at the tip
      let up = v.uv.y * 0.5 + 0.5;
      return vec4f(col * (up * up * 2.2 + 0.15) * L, 0.0);
    }
    case 8u: {                                       // sparks: a scatter of points along the strip, flying out
      let n = clamp(v.q.w * 1.5, 4.0, 600.0);
      let cell = floor(t * n); let f = fract(t * n);
      let s = v.q.z * 17.0 + cell;
      let on = step(0.45, h1(s + 3.0));
      let cx = h1(s); let cy = (h1(s + 1.0) - 0.5) * 2.0 * (0.25 + 0.75 * age);
      let dx = (f - cx) * v.q.w * 2.0 / n; let dy = v.uv.y - cy;
      let d2 = dx * dx * 4.0 + dy * dy * 40.0;
      let k = on * exp(-d2 * 6.0);
      return vec4f(mix(vec3f(3.0, 2.2, 1.0), vec3f(3.0), 0.4) * k * L, 0.0);
    }
    case 9u: {                                       // the level arc, its leading edge brightest while it sweeps
      let a = 1.0 - x;
      let lead = smoothstep(0.8, 1.0, t) * (1.0 - step(1.0, v.q.w));
      return vec4f((col * (a * a * 2.6) + wc * a * a * a * (0.3 + 2.0 * lead)) * L, 0.0);
    }
    default: { return vec4f(0.0); }
  }
}
`;
