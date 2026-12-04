// The Sword's cuts on the GPU (sword-ground; DESIGN.md 3.5, 3.6).
// CUT_GROUND and CUT_STATE: the one-shot carve pass. It runs only on frames with work, over the frame's unique 8 x 8
// tiles; each invocation reads its cell's current values once, applies every rule in its tile's mask in order, and
// writes each output once (to the other copy; the CPU copies the rects back). CUT_GROUND writes E, G, H, L;
// CUT_STATE writes S, X, V, F. Both read the current copies of H, G, E, L, V, S, X, D, F and the built ground.
// FACES: the cuts' faces as real geometry (walls, floor, end caps, level caps and walls; the depth-only lid and liners).
import { FRAME, SKY, FIELD_READ } from './common.js';

// A rule: [x0, z0, x1, z1] [half, depth, y, kind] [a0, a1, flags, mode] [push, trough, -, -]; mode 0 a fresh cut,
// 1 the release, 2 a re-bake, 3 a fold. The header (rules[256]): cell size, cells per side, -, -.
const CARVE_HEAD = /* wgsl */`
struct Rules { r : array<vec4f, 257> }
@group(0) @binding(0) var<uniform> R : Rules;
@group(0) @binding(1) var<storage, read> tiles : array<vec4u>;
@group(0) @binding(2) var tH : texture_2d<f32>;
@group(0) @binding(3) var tG : texture_2d<f32>;
@group(0) @binding(4) var tE : texture_2d<f32>;
@group(0) @binding(5) var tL : texture_2d<f32>;
@group(0) @binding(6) var tV : texture_2d<f32>;
@group(0) @binding(7) var tS : texture_2d<f32>;
@group(0) @binding(8) var tX : texture_2d<f32>;
@group(0) @binding(9) var tD : texture_2d<f32>;
@group(0) @binding(10) var tF : texture_2d<f32>;
@group(0) @binding(11) var tB : texture_2d<f32>;          // the ground as built
const F_INFINITE = 8u; const F_RAY = 256u; const F_JOIN_A = 32u; const F_JOIN_B = 64u;
fn hAt(q : vec2f) -> f32 {
  let n = i32(R.r[256].y); let c = clamp(vec2i(floor(q / R.r[256].x)), vec2i(0), vec2i(n - 1));
  return textureLoad(tH, c, 0).x;
}
struct Cut { d : f32, u : f32, v : f32, len : f32, core : bool, rim : f32, nx : f32, nz : f32, inside : bool }
// Where a cell's centre p lies to rule k: distance d to the segment (as its ends are read), u along it, v across,
// whether it is in the carved core box, the lower rim, the outward normal (for the water's push).
fn cutAt(k : u32, p : vec2f) -> Cut {
  var o : Cut;
  let a = R.r[k * 4u]; let b = R.r[k * 4u + 1u]; let c = R.r[k * 4u + 2u];
  let half = b.x; let kind = u32(b.w); let fl = u32(c.z);
  if (kind == 2u) {
    let dv = p - a.xy; o.d = length(dv); o.u = 0.0; o.v = o.d; o.len = 0.0;
    o.core = half >= 6.5 && o.d <= half - 4.25;
    let r = half + 1.5;
    o.rim = min(min(hAt(a.xy + vec2f(r, 0.0)), hAt(a.xy - vec2f(r, 0.0))), min(hAt(a.xy + vec2f(0.0, r)), hAt(a.xy - vec2f(0.0, r))));
    let l = max(o.d, 1e-3); o.nx = dv.x / l; o.nz = dv.y / l; o.inside = o.d <= half;
    return o;
  }
  let dd = a.zw - a.xy; let L = max(length(dd), 1e-4); let t = dd / L; let nrm = vec2f(-t.y, t.x);
  let rel = p - a.xy; let u = dot(rel, t); let v = dot(rel, nrm);
  let openA = (fl & F_INFINITE) != 0u; let openB = (fl & (F_INFINITE | F_RAY)) != 0u;
  var uc = u;
  if (!openA) { uc = max(uc, 0.0); }
  if (!openB) { uc = min(uc, L); }
  let q = a.xy + t * uc;
  o.d = distance(p, q); o.u = u; o.v = v; o.len = L;
  let capA = !openA && (fl & F_JOIN_A) == 0u; let capB = !openB && (fl & F_JOIN_B) == 0u;
  var inBox = abs(v) <= half - 4.25;
  if (capA) { inBox = inBox && u >= 4.25; } else if (!openA) { inBox = inBox && (u >= 0.0 || distance(p, a.xy) <= half - 4.25); }
  if (capB) { inBox = inBox && u <= L - 4.25; } else if (!openB) { inBox = inBox && (u <= L || distance(p, a.zw) <= half - 4.25); }
  o.core = half >= 6.5 && inBox;
  let r = half + 1.5;
  o.rim = min(hAt(q + nrm * r), hAt(q - nrm * r));
  let s = select(-1.0, 1.0, v >= 0.0); o.nx = nrm.x * s; o.nz = nrm.y * s;
  o.inside = abs(v) <= half && u >= select(0.0, -1e9, openA) && u <= select(L, 1e9, openB);
  return o;
}
// Is a level rule's sector (padded by pad m) over p?
fn inSector(k : u32, p : vec2f, pad : f32) -> bool {
  let a = R.r[k * 4u]; let b = R.r[k * 4u + 1u]; let c = R.r[k * 4u + 2u];
  let dv = p - a.xy; let d = length(dv);
  if (d > b.x + pad) { return false; }
  let sw = c.y;
  if (abs(sw) >= 6.2831 || d < 1e-3) { return true; }
  var ang = atan2(dv.y, dv.x) - c.x;
  if (sw < 0.0) { ang = -ang; }
  ang = ang - floor(ang / 6.283185) * 6.283185;
  if (ang <= abs(sw)) { return true; }
  // within pad of either radial edge
  let e0 = vec2f(cos(c.x), sin(c.x)); let e1 = vec2f(cos(c.x + sw), sin(c.x + sw));
  let t0 = clamp(dot(dv, e0), 0.0, b.x); let t1 = clamp(dot(dv, e1), 0.0, b.x);
  return distance(dv, e0 * t0) <= pad || distance(dv, e1 * t1) <= pad;
}
`;

// The cell's state, changed by the rules in order, then written. (Both pipelines run the same rules on the same old
// values, so the fields they write agree.)
const CARVE_BODY = /* wgsl */`
struct Cell { E : vec4f, G : f32, H : f32, L : vec4f, V : vec4f, S : vec4f, X : vec4f, F : vec4f }
fn carve(cell : vec2i, mask0 : u32, mask1 : u32) -> Cell {
  var o : Cell;
  o.E = textureLoad(tE, cell, 0); o.G = textureLoad(tG, cell, 0).x; o.H = textureLoad(tH, cell, 0).x; o.L = textureLoad(tL, cell, 0);
  o.V = textureLoad(tV, cell, 0); o.S = textureLoad(tS, cell, 0); o.X = textureLoad(tX, cell, 0); o.F = textureLoad(tF, cell, 0);
  let D = textureLoad(tD, cell, 0).x; let tg = textureLoad(tB, cell, 0).x;
  let cs = R.r[256].x; let p = (vec2f(cell) + 0.5) * cs;
  for (var k = 0u; k < 64u; k++) {
    let m = select(mask1 >> (k - 32u), mask0 >> k, k < 32u);
    if ((m & 1u) == 0u) { continue; }
    let b = R.r[k * 4u + 1u]; let c = R.r[k * 4u + 2u]; let e = R.r[k * 4u + 3u];
    let half = b.x; let kind = u32(b.w); let mode = u32(c.w);
    let loose = o.L.x + o.L.y > 0.3 && o.S.x < 0.25 && o.X.z < 0.5;
    if (kind == 1u) {
      // the level: the field trimmed exactly flat at y, 2.2 m past the sector
      let y = b.z;
      if (!inSector(k, p, 2.2) || o.H <= y) { continue; }
      if (o.G > y) {
        o.E.y = max(o.E.y, tg - y); o.G = y; o.L = vec4f(0.0); o.V.z = 0.0; o.H = y; o.S.w = 0.0;
      } else {
        var ex = o.H - y;
        let ti = min(o.V.z, ex); o.V.z -= ti; ex -= ti;
        let ts = min(o.L.y, ex); o.L.y -= ts; ex -= ts;
        let ta = min(o.L.x, ex); o.L.x -= ta; ex -= ta;
        o.L.z = 0.0; o.L.w = 0.0; o.S.w = 0.0; o.H = y;
      }
      if (y < o.G + 12.0) { o.X.y = 0.0; }
      continue;
    }
    let q = cutAt(k, p);
    let band = max(half, 1.6);
    let floorY = min(q.rim - b.y, c.x);
    if (mode == 3u) {
      // a fold: a groove up to 6 m deep along the line, and the scar
      if (q.d <= 1.5) { o.E.y = max(o.E.y, tg - max(floorY, q.rim - 6.0)); o.G = min(o.G, tg - o.E.y); o.H = min(o.H, o.G + o.L.x + o.L.y + o.V.z); }
    }
    if (q.d <= band) {
      o.E.y = max(o.E.y, 0.016); o.E.z = max(o.E.z, 0.45); o.S.z = 0.0; o.S.w = 0.0;
      // a fresh cut parts the water: each outflow leaning away from the line gains push x depth x cell x lean
      if (mode == 0u && D > 0.05 && e.x > 0.0) {
        let g = e.x * min(D, 1.5) * cs;
        o.F += g * vec4f(max(-q.nx, 0.0), max(q.nx, 0.0), max(-q.nz, 0.0), max(q.nz, 0.0));
      }
      // the trough: a drawn-only cut's loose layers lowered along it at its release
      if (mode == 1u && half < 6.5 && loose && e.y > 0.0) {
        let lower = min(o.L.x + o.L.y, e.y);
        let fs = min(o.L.y, lower); o.L.y -= fs; o.L.x -= lower - fs; o.H -= lower;
      }
    }
    if (q.d <= half && half >= 0.6) { o.E.w = 1.0; if (half >= 1.2) { o.X.y = 0.0; } }
    if (q.core && (!loose || mode == 1u) && mode != 3u) {
      o.E.y = max(o.E.y, tg - floorY); o.G = tg - o.E.y; o.L = vec4f(0.0); o.V.z = 0.0; o.H = o.G; o.S.z = 0.0; o.S.w = 0.0;
    }
  }
  return o;
}
`;

const carveShader = (outs, write) => /* wgsl */`
${CARVE_HEAD}
${outs}
${CARVE_BODY}
@compute @workgroup_size(8, 8) fn main(@builtin(workgroup_id) wg : vec3u, @builtin(local_invocation_id) li : vec3u) {
  let t = tiles[wg.x];
  let cell = vec2i(i32(t.x * 8u + li.x), i32(t.y * 8u + li.y));
  let n = i32(R.r[256].y);
  if (cell.x >= n || cell.y >= n) { return; }
  let o = carve(cell, t.z, t.w);
  ${write}
}
`;
export const CUT_GROUND = carveShader(`
@group(0) @binding(12) var oE : texture_storage_2d<rgba16float, write>;
@group(0) @binding(13) var oG : texture_storage_2d<r32float, write>;
@group(0) @binding(14) var oH : texture_storage_2d<r32float, write>;
@group(0) @binding(15) var oL : texture_storage_2d<rgba16float, write>;`,
`textureStore(oE, cell, o.E); textureStore(oG, cell, vec4f(o.G, 0.0, 0.0, 0.0)); textureStore(oH, cell, vec4f(o.H, 0.0, 0.0, 0.0)); textureStore(oL, cell, o.L);`);
export const CUT_STATE = carveShader(`
@group(0) @binding(12) var oS : texture_storage_2d<rgba16float, write>;
@group(0) @binding(13) var oX : texture_storage_2d<rgba16float, write>;
@group(0) @binding(14) var oV : texture_storage_2d<rgba16float, write>;
@group(0) @binding(15) var oF : texture_storage_2d<rgba16float, write>;`,
`textureStore(oS, cell, o.S); textureStore(oX, cell, o.X); textureStore(oV, cell, o.V); textureStore(oF, cell, o.F);`);

// ---- the faces (3.6). Records: recs[i * 4 + 0..3] as the 16 floats of 3.1. Pieces: pieces[j * 2] = record, u0, u1,
// kind (0 a LINE or VOID piece, u in m from A; 1 a SHAFT quarter, u0 its number; 2 a LEVEL cap tile, u0 u1 its corner
// and [1].z its size; 3 a LEVEL wall along the arc, u0 u1 its bearings; 4 a LEVEL wall along a radial edge, u0 u1 its
// radii, [1].x which edge; 15 the warm-up piece, all discarded); pieces[j * 2 + 1] = the mitres at u0 and u1, the
// liner's offset from the middle (carved records, the eye in the band), hairline 1/0.
// U: [0] the Sword's clock, [1] pieces, [2] hairline px, [3] detail, [4..7] gold, [8..11] steel.
const FACES_HEAD = /* wgsl */`
${FRAME}
${SKY}
${FIELD_READ}
struct FU { a : vec4f, gold : vec4f, steel : vec4f, d : vec4f }
@group(1) @binding(0) var<uniform> U : FU;
@group(1) @binding(1) var<storage, read> recs : array<vec4f>;
@group(1) @binding(2) var<storage, read> pieces : array<vec4f>;
@group(1) @binding(3) var tH : texture_2d<f32>;
@group(1) @binding(4) var tD : texture_2d<f32>;
@group(1) @binding(5) var tL : texture_2d<f32>;
@group(1) @binding(6) var tV : texture_2d<f32>;
@group(1) @binding(7) var tS : texture_2d<f32>;
@group(1) @binding(8) var tX : texture_2d<f32>;
@group(1) @binding(9) var tE : texture_2d<f32>;
@group(1) @binding(10) var tB : texture_2d<f32>;
const F_CARVED = 1u; const F_RELEASED = 2u; const F_REALM2 = 4u; const F_PENDING = 16u; const F_JOIN_A = 32u; const F_JOIN_B = 64u; const F_SEAM = 128u;
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) nrm : vec3f,
  @location(2) @interpolate(flat) info : vec4u,     // record, piece kind, surface (0 wall, 1 floor, 2 end cap, 3 cap, 4 level wall, 5 hairline), -
  @location(3) rim : vec2f,                          // the rim's height above this point, the floor's
}
fn surf(xz : vec2f) -> f32 { return fieldBilinear(tH, xz).x + fieldBilinear(tD, xz).x; }
fn rec(r : u32, k : u32) -> vec4f { return recs[r * 4u + k]; }
// A quad of four corners, in an order that faces n (so cullMode 'back' keeps the side n points to)
struct Quad { p : array<vec3f, 4>, n : vec3f, rim : array<f32, 4>, flo : f32, ok : bool }
fn corner(q : Quad, vi : u32) -> vec4f {
  var idx = array<u32, 6>(0u, 1u, 2u, 0u, 2u, 3u);
  var pp = q.p; var rr = q.rim;
  var i = idx[vi % 6u];
  let fwd = dot(cross(pp[1] - pp[0], pp[2] - pp[0]), q.n) >= 0.0;
  if (!fwd) { i = (4u - i) % 4u; }
  return vec4f(pp[i], rr[i]);
}
fn noQuad() -> Quad { var q : Quad; q.ok = false; return q; }
// pulled toward the eye along its ray: the same place on the screen, a nearer depth
fn pull(p : vec3f) -> vec3f { let e = F.cam.xyz - p; let d = length(e); return p + e / max(d, 1e-3) * min(0.3 + 0.004 * d, d * 0.5); }
`;

// The geometry of each piece: quad k of a piece, for the colour draw (6 quads) or the lid draw (12 quads)
const FACES_GEOM = /* wgsl */`
struct Line { a : vec2f, t : vec2f, n : vec2f, half : f32, depth : f32, a0 : f32, fl : u32, kind : u32 }
fn lineOf(r : u32) -> Line {
  var o : Line;
  let r0 = rec(r, 0u); let r1 = rec(r, 1u); let r2 = rec(r, 2u);
  o.a = r0.xy; let d = r0.zw - r0.xy; o.t = d / max(length(d), 1e-4); o.n = vec2f(-o.t.y, o.t.x);
  o.half = r1.x; o.depth = r1.y; o.kind = u32(r1.w); o.fl = u32(r2.x); o.a0 = r2.w;
  return o;
}
fn at(l : Line, u : f32, v : f32) -> vec2f { return l.a + l.t * u + l.n * v; }
fn floorAt(l : Line, u : f32, rl : f32, rr : f32) -> f32 {
  if (l.kind == 3u) { return min(rl, rr) - 400.0; }
  if ((l.fl & F_CARVED) != 0u && l.half >= 6.5) { return surf(at(l, u, 0.0)); }
  return min(min(rl, rr) - l.depth, l.a0);
}
fn lineQuad(r : u32, pc : vec4f, pd : vec4f, k : u32, lid : bool) -> Quad {
  var q : Quad; q.ok = true;
  let l = lineOf(r);
  let u0 = pc.y; let u1 = pc.z; let h = l.half;
  let hair = pd.w > 0.5;
  // the ends of each side, mitred at joins
  let s0 = u0 + h * pd.x; let s1 = u0 - h * pd.x;      // start at v = -h, at v = +h
  let e0 = u1 - h * pd.y; let e1 = u1 + h * pd.y;
  let rl0 = surf(at(l, s0, -h)); let rl1 = surf(at(l, e0, -h)); let rr0 = surf(at(l, s1, h)); let rr1 = surf(at(l, e1, h));
  let f0 = floorAt(l, u0, rl0, rr0); let f1 = floorAt(l, u1, rl1, rr1);
  let up = vec3f(0.0, 1.0, 0.0); let n3 = vec3f(l.n.x, 0.0, l.n.y); let t3 = vec3f(l.t.x, 0.0, l.t.y);
  if (hair) {
    // a dark strip along the opening, at least facesU[2] px wide, pulled toward the eye
    if (!(lid && k == 0u) && !(!lid && k == 5u)) { return noQuad(); }
    let mid0 = at(l, u0, 0.0); let mid1 = at(l, u1, 0.0);
    let y0 = max(rl0, rr0); let y1 = max(rl1, rr1);
    let d0 = distance(F.cam.xyz, vec3f(mid0.x, y0, mid0.y)); let d1 = distance(F.cam.xyz, vec3f(mid1.x, y1, mid1.y));
    let w0 = max(h, 0.5 * U.a.z * d0 * F.misc.w); let w1 = max(h, 0.5 * U.a.z * d1 * F.misc.w);
    q.p = array<vec3f, 4>(pull(vec3f(at(l, u0, -w0).x, y0, at(l, u0, -w0).y)), pull(vec3f(at(l, u1, -w1).x, y1, at(l, u1, -w1).y)),
                          pull(vec3f(at(l, u1, w1).x, y1, at(l, u1, w1).y)), pull(vec3f(at(l, u0, w0).x, y0, at(l, u0, w0).y)));
    q.n = up; q.rim = array<f32, 4>(y0, y1, y1, y0); q.flo = min(f0, f1);
    return q;
  }
  let openA = (l.fl & 8u) != 0u; let openB = (l.fl & (8u | 256u)) != 0u;
  let Lr = length(rec(r, 0u).zw - rec(r, 0u).xy);
  let capA = abs(pc.y) <= 1e-3 && !openA && (l.fl & F_JOIN_A) == 0u;
  let capB = abs(pc.z - Lr) <= 1e-3 && !openB && (l.fl & F_JOIN_B) == 0u;
  let A0 = at(l, s0, -h); let A1 = at(l, e0, -h); let B0 = at(l, s1, h); let B1 = at(l, e1, h);
  if (!lid) {
    if (k == 0u) { q.p = array<vec3f, 4>(vec3f(A0.x, f0, A0.y), vec3f(A1.x, f1, A1.y), vec3f(A1.x, rl1, A1.y), vec3f(A0.x, rl0, A0.y)); q.n = n3; q.rim = array<f32, 4>(rl0, rl1, rl1, rl0); }
    else if (k == 1u) { q.p = array<vec3f, 4>(vec3f(B0.x, f0, B0.y), vec3f(B1.x, f1, B1.y), vec3f(B1.x, rr1, B1.y), vec3f(B0.x, rr0, B0.y)); q.n = -n3; q.rim = array<f32, 4>(rr0, rr1, rr1, rr0); }
    else if (k == 2u) { q.p = array<vec3f, 4>(vec3f(A0.x, f0, A0.y), vec3f(A1.x, f1, A1.y), vec3f(B1.x, f1, B1.y), vec3f(B0.x, f0, B0.y)); q.n = up; q.rim = array<f32, 4>(rl0, rl1, rr1, rr0); }
    else if (k == 3u && capA) { q.p = array<vec3f, 4>(vec3f(A0.x, f0, A0.y), vec3f(B0.x, f0, B0.y), vec3f(B0.x, rr0, B0.y), vec3f(A0.x, rl0, A0.y)); q.n = t3; q.rim = array<f32, 4>(rl0, rr0, rr0, rl0); }
    else if (k == 4u && capB) { q.p = array<vec3f, 4>(vec3f(A1.x, f1, A1.y), vec3f(B1.x, f1, B1.y), vec3f(B1.x, rr1, B1.y), vec3f(A1.x, rl1, A1.y)); q.n = -t3; q.rim = array<f32, 4>(rl1, rr1, rr1, rl1); }
    else { return noQuad(); }
    q.flo = min(f0, f1);
    return q;
  }
  // the lid: the slanted face between the rims, raised by any bulge of the field over the slot
  if (k == 0u) {
    let b0 = max(0.0, surf(at(l, u0, 0.0)) - 0.5 * (rl0 + rr0)); let b1 = max(0.0, surf(at(l, u1, 0.0)) - 0.5 * (rl1 + rr1));
    q.p = array<vec3f, 4>(pull(vec3f(A0.x, rl0 + b0, A0.y)), pull(vec3f(A1.x, rl1 + b1, A1.y)), pull(vec3f(B1.x, rr1 + b1, B1.y)), pull(vec3f(B0.x, rr0 + b0, B0.y)));
    q.n = up; q.rim = array<f32, 4>(rl0, rl1, rr1, rr0); q.flo = min(f0, f1);
    return q;
  }
  // the liners (carved records only): the band 4.25 m inside each wall, both ways round
  if (!((l.fl & F_CARVED) != 0u && h >= 6.5)) { return noQuad(); }
  let w = select(h - 4.25, pd.z, pd.z > 0.0);
  let side = (k - 1u) / 2u; let back = ((k - 1u) % 2u) == 1u;
  let c0 = at(l, u0, -w); let c1 = at(l, u1, -w); let d0 = at(l, u0, w); let d1 = at(l, u1, w);
  let top0 = max(rl0, rr0); let top1 = max(rl1, rr1);
  if (side == 0u) { q.p = array<vec3f, 4>(vec3f(c0.x, f0, c0.y), vec3f(c1.x, f1, c1.y), vec3f(c1.x, top1, c1.y), vec3f(c0.x, top0, c0.y)); q.n = n3; }
  else if (side == 1u) { q.p = array<vec3f, 4>(vec3f(d0.x, f0, d0.y), vec3f(d1.x, f1, d1.y), vec3f(d1.x, top1, d1.y), vec3f(d0.x, top0, d0.y)); q.n = -n3; }
  else if (side == 2u) { q.p = array<vec3f, 4>(vec3f(c0.x, f0 + 0.05, c0.y), vec3f(c1.x, f1 + 0.05, c1.y), vec3f(d1.x, f1 + 0.05, d1.y), vec3f(d0.x, f0 + 0.05, d0.y)); q.n = up; }
  else if (side == 3u && capA) { let e = at(l, u0 + 4.25, -w); let g = at(l, u0 + 4.25, w); q.p = array<vec3f, 4>(vec3f(e.x, f0, e.y), vec3f(g.x, f0, g.y), vec3f(g.x, top0, g.y), vec3f(e.x, top0, e.y)); q.n = t3; }
  else if (side == 4u && capB) { let e = at(l, u1 - 4.25, -w); let g = at(l, u1 - 4.25, w); q.p = array<vec3f, 4>(vec3f(e.x, f1, e.y), vec3f(g.x, f1, g.y), vec3f(g.x, top1, g.y), vec3f(e.x, top1, e.y)); q.n = -t3; }
  else { return noQuad(); }
  if (back) { q.n = -q.n; }
  q.rim = array<f32, 4>(top0, top1, top1, top0); q.flo = min(f0, f1);
  return q;
}
fn shaftQuad(r : u32, pc : vec4f, k : u32, lid : bool) -> Quad {
  var q : Quad; q.ok = true;
  let r0 = rec(r, 0u); let r1 = rec(r, 1u); let r2 = rec(r, 2u);
  let c = r0.xy; let R = r1.x; let fl = u32(r2.x); let carved = (fl & F_CARVED) != 0u && R >= 6.5;
  let a0 = pc.y * 1.5707963;
  let rimC = surf(c + vec2f(R, 0.0));
  let flo = select(min(min(surf(c + vec2f(R, 0.0)), surf(c - vec2f(R, 0.0))) - r1.y, r2.w), surf(c), carved);
  let up = vec3f(0.0, 1.0, 0.0);
  if (!lid) {
    if (k < 4u) {
      let b0 = a0 + f32(k) * 0.3926991; let b1 = b0 + 0.3926991;
      let p0 = c + vec2f(cos(b0), sin(b0)) * R; let p1 = c + vec2f(cos(b1), sin(b1)) * R;
      let h0 = surf(p0); let h1 = surf(p1); let m = 0.5 * (b0 + b1);
      q.p = array<vec3f, 4>(vec3f(p0.x, flo, p0.y), vec3f(p1.x, flo, p1.y), vec3f(p1.x, h1, p1.y), vec3f(p0.x, h0, p0.y));
      q.n = -vec3f(cos(m), 0.0, sin(m)); q.rim = array<f32, 4>(h0, h1, h1, h0); q.flo = flo; return q;
    }
    if (k == 4u) {
      let pa = c + vec2f(cos(a0), sin(a0)) * R; let pm = c + vec2f(cos(a0 + 0.785398), sin(a0 + 0.785398)) * R * 1.0824; let pb = c + vec2f(cos(a0 + 1.5707963), sin(a0 + 1.5707963)) * R;
      q.p = array<vec3f, 4>(vec3f(c.x, flo, c.y), vec3f(pa.x, flo, pa.y), vec3f(pm.x, flo, pm.y), vec3f(pb.x, flo, pb.y));
      q.n = up; q.rim = array<f32, 4>(rimC, rimC, rimC, rimC); q.flo = flo; return q;
    }
    return noQuad();
  }
  // the lid: the quarter disc at the rims, in two quads
  if (k < 2u) {
    let b0 = a0 + f32(k) * 0.785398; let bm = b0 + 0.392699; let b1 = b0 + 0.785398;
    let p0 = c + vec2f(cos(b0), sin(b0)) * R; let pm = c + vec2f(cos(bm), sin(bm)) * R * 1.0196; let p1 = c + vec2f(cos(b1), sin(b1)) * R;
    let hc = max(surf(c), max(surf(p0), surf(p1)));
    q.p = array<vec3f, 4>(pull(vec3f(c.x, hc, c.y)), pull(vec3f(p0.x, surf(p0), p0.y)), pull(vec3f(pm.x, surf(pm), pm.y)), pull(vec3f(p1.x, surf(p1), p1.y)));
    q.n = up; q.rim = array<f32, 4>(hc, hc, hc, hc); q.flo = flo; return q;
  }
  if (!carved) { return noQuad(); }
  let j = k - 2u;
  if (j < 8u) {
    let seg = j / 2u; let back = (j % 2u) == 1u; let Ri = R - 4.25;
    let b0 = a0 + f32(seg) * 0.3926991; let b1 = b0 + 0.3926991; let m = 0.5 * (b0 + b1);
    let p0 = c + vec2f(cos(b0), sin(b0)) * Ri; let p1 = c + vec2f(cos(b1), sin(b1)) * Ri; let top = surf(c + vec2f(cos(m), sin(m)) * R);
    q.p = array<vec3f, 4>(vec3f(p0.x, flo, p0.y), vec3f(p1.x, flo, p1.y), vec3f(p1.x, top, p1.y), vec3f(p0.x, top, p0.y));
    q.n = select(-1.0, 1.0, back) * vec3f(cos(m), 0.0, sin(m)); q.rim = array<f32, 4>(top, top, top, top); q.flo = flo; return q;
  }
  return noQuad();
}
fn sectorEdgeR(r : u32) -> f32 { return min(rec(r, 1u).x, 4000.0); }
fn levelQuad(r : u32, pc : vec4f, pd : vec4f, kind : u32, k : u32, lid : bool) -> Quad {
  var q : Quad; q.ok = true;
  let r0 = rec(r, 0u); let r1 = rec(r, 1u); let r2 = rec(r, 2u); let r3 = rec(r, 3u);
  let c = r0.xy; let y = r1.z; let up = vec3f(0.0, 1.0, 0.0);
  if (kind == 2u) {
    if (k != 0u) { return noQuad(); }
    let s = pd.z; let x0 = pc.y; let z0 = pc.z;
    q.p = array<vec3f, 4>(vec3f(x0, y, z0), vec3f(x0 + s, y, z0), vec3f(x0 + s, y, z0 + s), vec3f(x0, y, z0 + s));
    if (lid) { for (var i = 0; i < 4; i++) { q.p[i] = pull(q.p[i]); } }
    q.n = up; q.rim = array<f32, 4>(y, y, y, y); q.flo = y; return q;
  }
  if (lid || k != 0u) { return noQuad(); }
  let R = sectorEdgeR(r);
  if (kind == 3u) {
    let p0 = c + vec2f(cos(pc.y), sin(pc.y)) * R; let p1 = c + vec2f(cos(pc.z), sin(pc.z)) * R;
    let o0 = c + vec2f(cos(pc.y), sin(pc.y)) * (R + 4.5); let o1 = c + vec2f(cos(pc.z), sin(pc.z)) * (R + 4.5);
    let h0 = max(surf(o0), y); let h1 = max(surf(o1), y); let m = 0.5 * (pc.y + pc.z);
    q.p = array<vec3f, 4>(vec3f(p0.x, y, p0.y), vec3f(p1.x, y, p1.y), vec3f(p1.x, h1, p1.y), vec3f(p0.x, h0, p0.y));
    q.n = -vec3f(cos(m), 0.0, sin(m)); q.rim = array<f32, 4>(h0, h1, h1, h0); q.flo = y; return q;
  }
  // a radial edge: [1].x 0 the start bearing, 1 the end; the sector lies on the sweep's side
  let sw = r3.x; let a = select(r2.w, r2.w + sw, pd.x > 0.5);
  let e = vec2f(cos(a), sin(a)); var nn = vec2f(-e.y, e.x);
  let into = select(1.0, -1.0, (sw > 0.0) == (pd.x > 0.5));
  nn = nn * into;
  let p0 = c + e * pc.y; let p1 = c + e * pc.z; let o0 = p0 - nn * 4.5; let o1 = p1 - nn * 4.5;
  let h0 = max(surf(o0), y); let h1 = max(surf(o1), y);
  q.p = array<vec3f, 4>(vec3f(p0.x, y, p0.y), vec3f(p1.x, y, p1.y), vec3f(p1.x, h1, p1.y), vec3f(p0.x, h0, p0.y));
  q.n = vec3f(nn.x, 0.0, nn.y); q.rim = array<f32, 4>(h0, h1, h1, h0); q.flo = y; return q;
}
fn pieceQuad(j : u32, k : u32, lid : bool) -> VOut {
  let pc = pieces[j * 2u]; let pd = pieces[j * 2u + 1u];
  let r = u32(pc.x); let kind = u32(pc.w);
  var q : Quad;
  var surface = 0u;
  if (kind == 15u) {
    // the warm-up piece: one quad in front of the eye, every pixel discarded
    q.ok = k == 0u;
    let ahead = F.cam.xyz + cross(F.camRight.xyz, F.camUp.xyz) * 5.0;
    q.p = array<vec3f, 4>(ahead - F.camRight.xyz - F.camUp.xyz, ahead + F.camRight.xyz - F.camUp.xyz, ahead + F.camRight.xyz + F.camUp.xyz, ahead - F.camRight.xyz + F.camUp.xyz);
    q.n = cross(F.camRight.xyz, F.camUp.xyz) * -1.0;
    surface = 9u;
  } else if (kind == 0u) { q = lineQuad(r, pc, pd, k, lid); surface = select(select(select(2u, 1u, k == 2u), 0u, k < 2u), 5u, pd.w > 0.5); }
  else if (kind == 1u) { q = shaftQuad(r, pc, k, lid); surface = select(0u, 1u, k == 4u); }
  else { q = levelQuad(r, pc, pd, kind, k, lid); surface = select(4u, 3u, kind == 2u); }
  var o : VOut;
  if (!q.ok) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.info = vec4u(0u); return o; }
  return finish(q, r, kind, surface);
}
`;

// The vertex shaders and the colour (3.6 shading, fades)
const FACES_MAIN = /* wgsl */`
var<private> gQuad : Quad;
fn finish(q : Quad, r : u32, kind : u32, surface : u32) -> VOut { var o : VOut; gQuad = q; o.info = vec4u(r, kind, surface, 0u); return o; }
@vertex fn vsColor(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  var o = pieceQuad(ii, vi / 6u, false);
  if (!gQuad.ok) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let c = corner(gQuad, vi);
  o.world = c.xyz; o.nrm = gQuad.n; o.rim = vec2f(c.w, gQuad.flo);
  o.pos = F.viewProj * vec4f(c.xyz, 1.0);
  return o;
}
@vertex fn vsLid(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  var o = pieceQuad(ii, vi / 6u, true);
  if (!gQuad.ok) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let c = corner(gQuad, vi);
  o.world = c.xyz; o.nrm = gQuad.n; o.rim = vec2f(c.w, gQuad.flo);
  o.pos = F.viewProj * vec4f(c.xyz, 1.0);
  return o;
}
fn hash1(x : f32) -> f32 { return fract(sin(x * 127.1 + 311.7) * 43758.5453); }
fn bayer(p : vec2f) -> f32 {
  let i = vec2u(p) % vec2u(4u);
  var m = array<f32, 16>(0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[i.y * 4u + i.x] + 0.5) / 16.0;
}
fn cellOf(xz : vec2f) -> vec2i { let n = i32(F.map.z); return clamp(vec2i(floor(xz / F.map.y)), vec2i(0), vec2i(n - 1)); }
// How much of a record still stands at this point 0..1 (heal, water closing, loose pouring, filled): DESIGN.md 3.6
fn standing(v : VOut) -> f32 {
  let r = v.info.x; let kind = v.info.y;
  if (kind == 15u) { return 0.0; }
  let r1 = rec(r, 1u); let r2 = rec(r, 2u); let r3 = rec(r, 3u);
  let fl = u32(r2.x); let rk = u32(r1.w);
  if (rk == 3u) { return 1.0; }                                   // a live rift never fades
  // the centreline point at this place
  var cxz = v.world.xz;
  if (kind == 0u) { let l = lineOf(r); let u = dot(v.world.xz - l.a, l.t); cxz = l.a + l.t * u; }
  else if (kind == 1u) { cxz = rec(r, 0u).xy; }
  let n = i32(F.map.z); let f = cxz / F.map.y - 0.5; let i = vec2i(floor(f));
  var m = 0.0;
  if (kind < 2u) {
    m = max(max(textureLoad(tE, clamp(i, vec2i(0), vec2i(n - 1)), 0).y, textureLoad(tE, clamp(i + vec2i(1, 0), vec2i(0), vec2i(n - 1)), 0).y),
            max(textureLoad(tE, clamp(i + vec2i(0, 1), vec2i(0), vec2i(n - 1)), 0).y, textureLoad(tE, clamp(i + vec2i(1, 1), vec2i(0), vec2i(n - 1)), 0).y));
  } else { m = 1.0; }
  var a = smoothstep(0.002, 0.012, m);
  let age = U.a.x - r2.y; let realm2 = (fl & F_REALM2) != 0u; let carved = (fl & F_CARVED) != 0u && r1.x >= 6.5;
  if (kind < 2u && !carved) {
    let D = textureLoad(tD, cellOf(cxz), 0).x; let T = select(1.5, 4.0, realm2);
    if (D > 0.05) { a *= 1.0 - clamp(age - T, 0.0, 1.0); }
    let H = textureLoad(tH, cellOf(cxz), 0).x;
    if (H > v.rim.x + 0.2 && v.info.z != 5u) { a = 0.0; }
  }
  if (kind < 2u) {
    let c = cellOf(v.world.xz + v.nrm.xz * -0.5); let L = textureLoad(tL, c, 0); let S = textureLoad(tS, c, 0); let X = textureLoad(tX, c, 0);
    if (L.x + L.y > 0.3 && S.x < 0.25 && X.z < 0.5) { a *= 1.0 - clamp((age - r2.z) / 2.5, 0.0, 1.0); }
  }
  if (kind == 2u) {
    // a level cap: kept only inside its sector, and where the cut happened (the built ground stood above it, the
    // field lies at it now)
    let y = r1.z;
    let tg = fieldBilinear(tB, v.world.xz).x; let H = fieldBilinear(tH, v.world.xz).x;
    let dv = v.world.xz - rec(r, 0u).xy; let d = length(dv); let sweep = r3.x;
    var inS = d <= r1.x;
    if (inS && abs(sweep) < 6.2831 && d > 1e-3) {
      var ang = atan2(dv.y, dv.x) - r2.w;
      if (sweep < 0.0) { ang = -ang; }
      ang = ang - floor(ang / 6.283185) * 6.283185;
      inS = ang <= abs(sweep);
    }
    if (!inS || !(tg > y + 0.1 && H <= y + 0.1)) { a = 0.0; }
  }
  return a;
}
// what the walls show from the rim down (3.6 strata): read at the rim cell
fn strata(xz : vec2f, y : f32, below : f32) -> vec3f {
  let c = cellOf(xz);
  let D = textureLoad(tD, c, 0).x; let L = textureLoad(tL, c, 0); let V = textureLoad(tV, c, 0); let X = textureLoad(tX, c, 0);
  var h = below;
  if (h < D) { return vec3f(0.05, 0.16, 0.17); } h -= D;
  if (h < L.y) { return vec3f(0.86, 0.89, 0.93); } h -= L.y;
  if (h < L.x) { return mix(F.pal[5].rgb, F.pal[6].rgb, 0.5); } h -= L.x;
  if (h < V.z) { return vec3f(0.62, 0.78, 0.86); } h -= V.z;
  if (X.z > 0.5) { return vec3f(0.06, 0.16, 0.10); }
  if (h < 1.5) { return mix(F.pal[3].rgb, F.pal[4].rgb, 0.4) * 0.6; }
  let band = floor(y / 2.5); let k = hash1(band);
  return mix(mix(F.pal[0].rgb, F.pal[1].rgb, k), F.pal[2].rgb, step(0.82, k) * 0.6) * (0.85 + 0.15 * hash1(band + 7.0));
}
@fragment fn fsColor(v : VOut) -> @location(0) vec4f {
  let rimW = fwidth(v.rim.x - v.world.y);           // (the rim line's width: taken here, in uniform control flow)
  let r = v.info.x; let kind = v.info.y; let surface = v.info.z;
  if (surface == 9u) { discard; }
  let a = standing(v);
  if (a < bayer(v.pos.xy)) { discard; }
  let r1 = rec(r, 1u); let r2 = rec(r, 2u); let r3 = rec(r, 3u); let fl = u32(r2.x);
  let toEye = F.cam.xyz - v.world; let dist = length(toEye); let view = toEye / dist;
  let gold = clamp(1.0 - (U.a.x - r2.y) / 10.0, 0.0, 1.0) * r3.y;
  let rimCol = mix(U.steel.rgb, U.gold.rgb, gold) * 1.6;
  if (surface == 5u) {
    // a hairline: dark, or pale for a cut waiting in stopped time; gold-tinged while it glows
    var c = vec3f(0.015, 0.014, 0.012);
    if ((fl & F_PENDING) != 0u) { c = vec3f(0.62, 0.70, 0.78); } else if ((fl & F_SEAM) != 0u) { c = U.gold.rgb * 1.2; }
    return vec4f(airBetween(c, v.world, view, dist), 1.0);
  }
  let n = normalize(v.nrm);
  let sun = F.sunDir.xyz;
  let ambient = mix(vec3f(0.28, 0.26, 0.24), F.skyTop.rgb * 1.1, 0.5 + 0.5 * n.y) * 0.5;
  var lit = max(dot(n, sun), 0.0);
  var c : vec3f;
  let below = v.rim.x - v.world.y;
  if (surface == 3u) {
    // a level cap: what lies at its height
    let cc = cellOf(v.world.xz); let L = textureLoad(tL, cc, 0); let V = textureLoad(tV, cc, 0); let tg = textureLoad(tB, cc, 0).x;
    let y = r1.z;
    if (V.z > 0.05) { c = vec3f(0.62, 0.78, 0.86); } else if (L.y > 0.05) { c = vec3f(0.86, 0.89, 0.93); } else if (L.x > 0.05) { c = mix(F.pal[5].rgb, F.pal[6].rgb, 0.5); }
    else if (tg - y < 1.5) { c = mix(F.pal[3].rgb, F.pal[4].rgb, 0.4) * 0.7; }
    else { let band = floor(y / 2.5); c = mix(F.pal[0].rgb, F.pal[1].rgb, hash1(band)) * (0.92 + 0.08 * sin(dot(v.world.xz, vec2f(0.9, 0.43)) * 3.0)); }
    // the one-pixel rim at the sector's edge
    let d = length(v.world.xz - rec(r, 0u).xy); let px = dist * F.misc.w;
    if (r1.x - d < px * 1.2 && r1.x < 50000.0) { c = rimCol; lit = 1.0; }
  } else {
    let sx = v.world.xz + n.xz * -0.01;
    c = strata(sx, v.world.y, max(below, 0.0));
    if (surface == 1u) {
      // the floor: darker the deeper and narrower the cut, so a deep cleft reads near-black from its rim
      let h = max(v.rim.x - v.rim.y, 0.0);
      c = strata(v.world.xz, v.world.y, 99.0) * exp(-h / (4.0 * r1.x + 2.0));
      if (u32(r1.w) == 3u) { c = vec3f(0.0); }
    } else if (surface == 0u || surface == 2u || surface == 4u) {
      // the far rim's shadow: deeper than the width x the sun's slope over the wall's bearing
      let el = max(sun.y, 0.02); let cb = max(abs(dot(normalize(sun.xz + vec2f(1e-4)), n.xz)), 0.05);
      let shade = below > (2.0 * r1.x) * el / sqrt(max(1.0 - el * el, 1e-4)) / cb;
      if (shade && surface != 4u) { lit = 0.0; }
      if (u32(r1.w) == 3u) { c = c * exp(-below / 30.0); }
      // the rim: a bright line along the lip, one pixel
      if (below < rimW * 1.2) { c = rimCol; lit = 1.0; }
    }
  }
  let col = c * (F.sunColor.rgb * lit * F.sunColor.a + ambient);
  return vec4f(airBetween(col, v.world, view, dist), 1.0);
}
@fragment fn fsLid(v : VOut) {
  if (v.info.z == 9u) { discard; }
  if (standing(v) < bayer(v.pos.xy)) { discard; }
}
`;
export const FACES = FACES_HEAD + FACES_GEOM + FACES_MAIN;
