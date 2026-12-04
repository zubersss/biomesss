// The Sword's cuts on the GPU (tools/workflows/sword/DESIGN.md 3.5 and 3.6):
//   CUT_GROUND, CUT_STATE: the carve pass, a one-shot compute pass on frames with cut work, which writes the
//     simulation's fields under each cut (scar, kerf, carved core, trough, level bake, fold);
//   FACES_COLOR, FACES_LID: the faces, real geometry made in the vertex shader from the records, the pieces and the
//     fields: walls, floors, end caps, level caps and walls (colour), and the lids and liners (depth only).
import { FRAME, FIELD_READ, SKY } from './common.js';

// ---- the carve pass
// Each workgroup is one of the frame's unique 8 x 8 tiles (tiles[wg] = cell i0, j0, rule mask bits 0-31, 32-63);
// each invocation reads its cell's current values once, applies every rule in the mask in order, and writes every
// output once. rules[r * 4 + 0..3] (window m): x0 z0 x1 z1 | half depth y kind | a0 a1 flags mode | push trough - -;
// rules[256]: cell (m), cells per side, -, -.
const CARVE_BODY = /* wgsl */`
@group(0) @binding(0) var<storage, read> tiles : array<vec4u>;
@group(0) @binding(1) var<uniform> rules : array<vec4f, 257>;
@group(0) @binding(2) var tH : texture_2d<f32>;
@group(0) @binding(3) var tG : texture_2d<f32>;
@group(0) @binding(4) var tE : texture_2d<f32>;
@group(0) @binding(5) var tL : texture_2d<f32>;
@group(0) @binding(6) var tV : texture_2d<f32>;
@group(0) @binding(7) var tS : texture_2d<f32>;
@group(0) @binding(8) var tX : texture_2d<f32>;
@group(0) @binding(9) var tD : texture_2d<f32>;
@group(0) @binding(10) var tF : texture_2d<f32>;
@group(0) @binding(11) var tGround : texture_2d<f32>;

const F_INFINITE = 8u; const F_JOIN_A = 32u; const F_JOIN_B = 64u; const F_RAY = 256u;
const CORE_IN = 4.25; const CARVE_HALF = 6.5; const BAND = 1.6; const LEVEL_PAD = 2.2;

struct Cell { h : f32, g : f32, e : vec4f, l : vec4f, v : vec4f, s : vec4f, x : vec4f, f : vec4f }

fn hAt(q : vec2f) -> f32 {
  let n = i32(rules[256].y);
  return textureLoad(tH, clamp(vec2i(floor(q / rules[256].x)), vec2i(0), vec2i(n - 1)), 0).r;
}
fn loose(c : Cell) -> bool { return c.l.x + c.l.y > 0.3 && c.s.x < 0.25 && c.x.z < 0.5; }

// One line-like rule (LINE, VOID, SHAFT) on a cell at q.
fn lineRule(c : ptr<function, Cell>, q : vec2f, k : i32, tg : f32, d0 : f32) {
  let r0 = rules[k * 4]; let r1 = rules[k * 4 + 1]; let r2 = rules[k * 4 + 2]; let r3 = rules[k * 4 + 3];
  let half = r1.x; let depth = r1.y; let kind = i32(r1.w + 0.5); let flags = u32(r2.z + 0.5); let mode = i32(r2.w + 0.5);
  let A = r0.xy;
  var d = 0.0; var out = vec2f(0.0); var core = false; var nearest = A; var nrm = vec2f(0.0);
  let band = max(half, BAND);
  if (kind == 2) {                                   // SHAFT: round about A
    let o = q - A; d = length(o); out = select(vec2f(0.0), o / max(d, 1e-4), d > 1e-3);
    if (d > band) { return; }                        // (most of a rect lies out of reach: nothing more is read)
    core = d <= half - CORE_IN;
  } else {
    let ab = r0.zw - A; let L = max(length(ab), 1e-4); let t = ab / L; nrm = vec2f(-t.y, t.x);
    let u = dot(q - A, t); let v = dot(q - A, nrm);
    let inf = (flags & F_INFINITE) != 0u; let ray = (flags & F_RAY) != 0u;
    var uc = u;
    if (!inf) { uc = max(uc, 0.0); if (!ray) { uc = min(uc, L); } }
    nearest = A + t * uc;
    let o = q - nearest; d = length(o); out = select(vec2f(0.0), o / max(d, 1e-4), d > 1e-3);
    if (d > band) { return; }
    // the core: a box |v| <= half - 4.25, 4.25 in from each end that has a cap; round past a joined end
    let ci = half - CORE_IN;
    let capA = !inf && (flags & F_JOIN_A) == 0u; let capB = !inf && !ray && (flags & F_JOIN_B) == 0u;
    if (u < 0.0 && !inf) { core = (flags & F_JOIN_A) != 0u && d <= ci; }
    else if (u > L && !inf && !ray) { core = (flags & F_JOIN_B) != 0u && d <= ci; }
    else { core = abs(v) <= ci && (!capA || u >= CORE_IN) && (!capB || u <= L - CORE_IN); }
  }
  // the rim and the floor, read only where a carve or a fold needs them
  var floorY = 0.0; var rim = 0.0;
  if ((half >= CARVE_HALF && core) || (mode == 3 && d <= 1.5)) {
    let rr = half + 1.5;
    if (kind == 2) { rim = min(min(hAt(A + vec2f(rr, 0.0)), hAt(A - vec2f(rr, 0.0))), min(hAt(A + vec2f(0.0, rr)), hAt(A - vec2f(0.0, rr)))); }
    else { rim = min(hAt(nearest + nrm * rr), hAt(nearest - nrm * rr)); }
    floorY = min(rim - depth, r2.x);
  }
  if (mode == 3) {                                   // a fold: a groove up to 6 m deep, then the scar
    if (d <= 1.5) {
      let ey = max((*c).e.y, tg - max(floorY, rim - 6.0));
      let ng = tg - ey;
      if (ng < (*c).g) { (*c).h -= (*c).g - ng; (*c).g = ng; }
      (*c).e.y = ey;
    }
  }
  if (d <= band) {                                   // the scar band: marker, laid grass, firebreak, the water's push
    (*c).e.y = max((*c).e.y, 0.016); (*c).e.z = max((*c).e.z, 0.45); (*c).s.z = 0.0; (*c).s.w = 0.0;
    if (mode == 0 && d0 > 0.05 && r3.x > 0.0) {
      let p = r3.x * min(d0, 1.5) * rules[256].x;
      (*c).f += p * vec4f(max(-out.x, 0.0), max(out.x, 0.0), max(-out.y, 0.0), max(out.y, 0.0));
    }
  }
  if (d <= half && half >= 0.6) {                    // the kerf: grass taken; crowns cleared from 1.2 m
    (*c).e.w = 1.0;
    if (half >= 1.2) { (*c).x.y = 0.0; }
  }
  if (half >= CARVE_HALF && core && mode != 3 && (mode == 1 || !loose(*c))) {   // the carved core
    let ey = max((*c).e.y, tg - floorY);
    (*c).e.y = ey; (*c).g = tg - ey; (*c).l = vec4f(0.0); (*c).v.z = 0.0; (*c).h = (*c).g;
    (*c).s.z = 0.0; (*c).s.w = 0.0;
  }
  if (mode == 1 && half < CARVE_HALF && kind != 3 && d <= band && loose(*c)) {   // the trough of a drawn-only cut
    var take = min((*c).l.x + (*c).l.y, r3.y);
    let sn = min((*c).l.y, take); (*c).l.y -= sn; take -= sn;
    let sa = min((*c).l.x, take); (*c).l.x -= sa;
    (*c).h -= sn + sa;
  }
}

// A level rule: the plane y over the sector about A (radius half, start bearing a0, signed sweep a1), 2.2 m past it.
fn levelRule(c : ptr<function, Cell>, q : vec2f, k : i32, tg : f32) {
  let r0 = rules[k * 4]; let r1 = rules[k * 4 + 1]; let r2 = rules[k * 4 + 2];
  let R = r1.x; let y = r1.z; let a0 = r2.x; let sw = r2.y;
  let o = q - r0.xy; let dc = length(o);
  if (dc > R + LEVEL_PAD) { return; }
  var inside = abs(sw) >= 6.2831 || dc < 1e-3;
  if (!inside) {
    var a = atan2(o.y, o.x) - a0;
    if (sw < 0.0) { a = -a; }
    a = a - floor(a / 6.2831853) * 6.2831853;
    inside = a <= abs(sw);
    if (!inside) {                                   // within 2.2 m of either radial edge
      let e0 = vec2f(cos(a0), sin(a0)); let e1 = vec2f(cos(a0 + sw), sin(a0 + sw));
      let t0 = clamp(dot(o, e0), 0.0, R); let t1 = clamp(dot(o, e1), 0.0, R);
      inside = min(length(o - e0 * t0), length(o - e1 * t1)) <= LEVEL_PAD;
    }
  }
  if (!inside) { return; }
  if (y < (*c).g + 12.0) { (*c).x.y = 0.0; }
  if ((*c).h <= y) { return; }
  if ((*c).g > y) {
    (*c).e.y = max((*c).e.y, tg - y); (*c).g = y; (*c).l = vec4f(0.0); (*c).v.z = 0.0; (*c).h = y;
  } else {
    var ex = (*c).h - y;
    let ice = min((*c).v.z, ex); (*c).v.z -= ice; ex -= ice;
    let sn = min((*c).l.y, ex); (*c).l.y -= sn; ex -= sn;
    let sa = min((*c).l.x, ex); (*c).l.x -= sa;
    (*c).l.z = 0.0; (*c).l.w = 0.0; (*c).h = y;
  }
  (*c).s.w = 0.0;
}

fn cut(wg : u32, lid : vec2u) -> Cell {
  let t = tiles[wg];
  let p = vec2i(i32(t.x + lid.x), i32(t.y + lid.y));
  var c : Cell;
  c.h = textureLoad(tH, p, 0).r; c.g = textureLoad(tG, p, 0).r; c.e = textureLoad(tE, p, 0);
  c.l = textureLoad(tL, p, 0); c.v = textureLoad(tV, p, 0); c.s = textureLoad(tS, p, 0);
  c.x = textureLoad(tX, p, 0); c.f = textureLoad(tF, p, 0);
  let tg = textureLoad(tGround, p, 0).r; let d0 = textureLoad(tD, p, 0).r;
  let q = (vec2f(p) + 0.5) * rules[256].x;
  // the rules in the tile's mask, lowest first (only the bits set are visited)
  var lo = t.z; var hi = t.w;
  for (var guard = 0; guard < 64 && (lo | hi) != 0u; guard++) {
    var k = 0;
    if (lo != 0u) { k = i32(firstTrailingBit(lo)); lo &= lo - 1u; } else { k = 32 + i32(firstTrailingBit(hi)); hi &= hi - 1u; }
    if (i32(rules[k * 4 + 1].w + 0.5) == 1) { levelRule(&c, q, k, tg); } else { lineRule(&c, q, k, tg, d0); }
  }
  return c;
}
`;

export const CUT_GROUND = /* wgsl */`
${CARVE_BODY}
@group(0) @binding(12) var oE : texture_storage_2d<rgba16float, write>;
@group(0) @binding(13) var oG : texture_storage_2d<r32float, write>;
@group(0) @binding(14) var oH : texture_storage_2d<r32float, write>;
@group(0) @binding(15) var oL : texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(workgroup_id) wg : vec3u, @builtin(local_invocation_id) lid : vec3u) {
  let c = cut(wg.x, lid.xy);
  let p = vec2i(i32(tiles[wg.x].x + lid.x), i32(tiles[wg.x].y + lid.y));
  textureStore(oE, p, c.e); textureStore(oG, p, vec4f(c.g, 0.0, 0.0, 0.0));
  textureStore(oH, p, vec4f(c.h, 0.0, 0.0, 0.0)); textureStore(oL, p, c.l);
}
`;
export const CUT_STATE = /* wgsl */`
${CARVE_BODY}
@group(0) @binding(12) var oS : texture_storage_2d<rgba16float, write>;
@group(0) @binding(13) var oX : texture_storage_2d<rgba16float, write>;
@group(0) @binding(14) var oV : texture_storage_2d<rgba16float, write>;
@group(0) @binding(15) var oF : texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(workgroup_id) wg : vec3u, @builtin(local_invocation_id) lid : vec3u) {
  let c = cut(wg.x, lid.xy);
  let p = vec2i(i32(tiles[wg.x].x + lid.x), i32(tiles[wg.x].y + lid.y));
  textureStore(oS, p, c.s); textureStore(oX, p, c.x); textureStore(oV, p, c.v); textureStore(oF, p, c.f);
}
`;

// ---- the faces
// Two instanced draws over the pieces (gpu/cuts.js builds them): FACES_COLOR, FACE_VERTS vertices an instance (6
// quads), colour and depth; FACES_LID, LID_VERTS (12 quads), depth only (colour writeMask 0). A quad a piece does not
// have collapses to a point. Both depth 'greater' with depth write, cullMode 'back'. Nothing writes frag_depth;
// discard only for the dithered fades and the level cap's test.
export const FACE_VERTS = 36, LID_VERTS = 72;
const FACES_COMMON = /* wgsl */`
${FRAME}
${FIELD_READ}
${SKY}
struct Piece { a : vec4f, b : vec4f }      // record, t0, t1, kind | mitre at the start, at the end, the eye's liner, -
@group(1) @binding(0) var<storage, read> recs : array<vec4f>;      // 4 a record: x0 z0 x1 z1 | half depth y kind | flags born hold a0 | a1 gold heal id
@group(1) @binding(1) var<storage, read> pieces : array<Piece>;
@group(1) @binding(2) var<uniform> FU : array<vec4f, 4>;            // clock, pieces, hairline px, detail | gold | steel | -
@group(1) @binding(3) var tH : texture_2d<f32>;
@group(1) @binding(4) var tD : texture_2d<f32>;
@group(1) @binding(5) var tL : texture_2d<f32>;
@group(1) @binding(6) var tV : texture_2d<f32>;
@group(1) @binding(7) var tS : texture_2d<f32>;
@group(1) @binding(8) var tX : texture_2d<f32>;
@group(1) @binding(9) var tE : texture_2d<f32>;
@group(1) @binding(10) var tGround : texture_2d<f32>;

const F_RELEASED = 2u; const F_REALM2 = 4u; const F_INFINITE = 8u; const F_PENDING = 16u; const F_JOIN_A = 32u; const F_JOIN_B = 64u;
const F_SEAM = 128u; const F_RAY = 256u;
const P_LINE = 0; const P_SHAFT = 1; const P_CAP = 2; const P_ARC = 3; const P_EDGE = 4; const P_WARM = 7;
// what a fragment is: walls, the floor, end caps, a level cap, a level wall, a hairline; and depth only: the lid, a liner
const W_WALL = 0; const W_FLOOR = 1; const W_END = 2; const W_CAP = 3; const W_LWALL = 4; const W_HAIR = 5; const W_LID = 6; const W_LINER = 7; const W_NONE = 9;

struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) nrm : vec3f,
  @location(2) lip : vec2f,                          // where the rim's fields are read (just outside the face's lip)
  @location(3) axis : vec2f,                         // the record's middle line here (the heal and fill tests)
  @location(4) top : f32,                            // the height of the lip above this point
  @location(5) @interpolate(flat) id : vec4f,        // record, what (W_*), piece kind, half as drawn
}

fn cellOf(xz : vec2f) -> vec2i { return clamp(vec2i(floor(xz / F.map.y)), vec2i(0), vec2i(i32(F.map.z) - 1)); }
fn surf(xz : vec2f) -> f32 { return fieldBilinear(tH, xz).r + fieldBilinear(tD, xz).r; }      // ground or water at the lip
fn rec(i : i32, k : i32) -> vec4f { return recs[i * 4 + k]; }

// ---- the vertex stage
var<private> vo : VOut;
var<private> quadN : vec3f;
// A quad's corner for this vertex: the two triangles of corners (0,0) (1,0) (0,1) and (1,0) (1,1) (0,1), in the
// other order when the corners turn the wrong way about the face's normal seen from its front (flip).
// (the two orders packed two bits a corner, 0 2 1 1 2 3 flipped and 0 1 2 1 3 2 not, read by shifting: no array
// indexed by the vertex, which phone compilers turn into scratch memory or refuse)
fn cornerOf(c : u32, flip : bool) -> vec2f {
  let k = (select(2916u, 3672u, flip) >> (2u * c)) & 3u;
  return vec2f(f32(k & 1u), f32(k >> 1u));
}
// does an upright face from a to b (seen in the ground plane) turn its front toward n? A level one with edges e1, e2 toward n.y?
fn flipUp(a : vec2f, b : vec2f, n : vec3f) -> bool { let d = b - a; return dot(vec2f(-d.y, d.x), n.xz) < 0.0; }
fn flipFlat(e1 : vec2f, e2 : vec2f, n : vec3f) -> bool { return (e1.y * e2.x - e1.x * e2.y) * n.y < 0.0; }
fn pullToEye(p : vec3f) -> vec3f { let d = F.cam.xyz - p; let L = length(d); return p + d / max(L, 1e-3) * (0.3 + 0.004 * L); }
fn emit(p : vec3f) -> vec4f { vo.world = p; return F.viewProj * vec4f(p, 1.0); }
const NOWHERE = vec4f(0.0, 0.0, 2.0, 1.0);          // (all three corners here: a point, clipped)

struct Line { A : vec2f, t : vec2f, l : vec2f, L : f32, half : f32, depth : f32, a0 : f32, flags : u32, carved : bool, void_ : bool }
fn lineOf(i : i32) -> Line {
  let r0 = rec(i, 0); let r1 = rec(i, 1); let r2 = rec(i, 2);
  var o : Line;
  o.A = r0.xy; let d = r0.zw - r0.xy; o.L = max(length(d), 1e-4); o.t = d / o.L; o.l = vec2f(o.t.y, -o.t.x);
  o.half = r1.x; o.depth = r1.y; o.a0 = r2.w; o.flags = u32(r2.x + 0.5);
  o.void_ = i32(r1.w + 0.5) == 3; o.carved = r1.x >= 6.5 && !o.void_;
  return o;
}
fn P(o : Line, u : f32, w : f32) -> vec2f { return o.A + o.t * u + o.l * w; }
// the floor at u: carved, the field's own (H at the middle line); drawn only, min(lower rim - depth, the cap); a
// rift, 400 m under its rim
fn floorAt(o : Line, u : f32, rm : f32, rp : f32) -> f32 {
  if (o.void_) { return min(rm, rp) - 400.0; }
  // (carved: the field's own floor; but before the release its loose cells, dry sand and snow, are not carved yet and
  // its walls stand: never above the floor it is cut to)
  if (o.carved) { let h = fieldBilinear(tH, P(o, u, 0.0)).r; return select(min(h, min(min(rm, rp) - o.depth, o.a0)), h, (o.flags & F_RELEASED) != 0u); }
  return min(min(rm, rp) - o.depth, o.a0);
}
// A liner's top: at its rim, but never above the line from the eye to the wall's rim (a liner nearer the eye than
// the wall would hide the sky over the wall's rim): the eye's across position e, the liner's l and the wall's h.
fn linerTop(rim : f32, e : f32, l : f32, h : f32) -> f32 {
  let ey = F.cam.y;
  if (ey >= rim) { return rim; }
  return min(rim, ey + (rim - ey) * clamp((l - e) / select(h - e, 1e-4, abs(h - e) < 1e-4), 0.0, 1.0));
}
// (the lines' vertex stage without struct Line, for the phones that refuse it: see facesCode's line forms)
fn Pl(A : vec2f, t : vec2f, l : vec2f, u : f32, w : f32) -> vec2f { return A + t * u + l * w; }
fn floorAtL(at : vec2f, isVoid : u32, carved : u32, flags : u32, depth : f32, a0 : f32, rm : f32, rp : f32) -> f32 {
  if (isVoid != 0u) { return min(rm, rp) - 400.0; }
  if (carved != 0u) { let h = fieldBilinear(tH, at).r; return select(min(h, min(min(rm, rp) - depth, a0)), h, (flags & F_RELEASED) != 0u); }
  return min(min(rm, rp) - depth, a0);
}
fn surfN(xz : vec2f) -> f32 { let c = cellOf(xz); return textureLoad(tH, c, 0).r + textureLoad(tD, c, 0).r; }
fn floorAtN(at : vec2f, isVoid : u32, carved : u32, flags : u32, depth : f32, a0 : f32, rm : f32, rp : f32) -> f32 {
  if (isVoid != 0u) { return min(rm, rp) - 400.0; }
  if (carved != 0u) { let h = textureLoad(tH, cellOf(at), 0).r; return select(min(h, min(min(rm, rp) - depth, a0)), h, (flags & F_RELEASED) != 0u); }
  return min(min(rm, rp) - depth, a0);
}
// the lid's height at (u, w): the slanted line between the two rims, raised by any bulge of the field over the slot
fn lidAt(rm : f32, rp : f32, hc : f32, w : f32, half : f32) -> f32 {
  return mix(rm, rp, clamp((w + half) / (2.0 * half), 0.0, 1.0)) + max(0.0, hc - 0.5 * (rm + rp));
}
`;

// The colour faces' vertex stage, and the depth-only faces' (lids and liners).
const FACES_VS = lid => /* wgsl */`
@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let pc = pieces[ii]; let ri = i32(pc.a.x + 0.5); let pk = i32(pc.a.w + 0.5);
  let kind = pk & 15; let hair = (pk & 256) != 0; let q = i32(vi / 6u); let c = vi % 6u;
  vo.nrm = vec3f(0.0, 1.0, 0.0); vo.lip = vec2f(0.0); vo.axis = vec2f(0.0); vo.top = 0.0;
  vo.id = vec4f(f32(ri), f32(W_NONE), f32(kind), 0.0);
  vo.pos = NOWHERE; vo.world = vec3f(0.0);
  if (kind == P_WARM) { if (q == 0) { vo.id.y = f32(W_HAIR); vo.pos = vec4f(vec2f(f32(c & 1u), f32(c >> 1u)) * 0.001, 0.5, 1.0); } return vo; }
  let r1 = rec(ri, 1); let r2 = rec(ri, 2);
  let px1 = F.misc.w;                                 // metres a pixel spans at one metre away
  /*<L*/
  if (kind == P_LINE) {
    let o = lineOf(ri);
    let u0 = pc.a.y; let u1 = pc.a.z;
    let mid = P(o, 0.5 * (u0 + u1), 0.0);
    let dist = max(distance(F.cam.xyz, vec3f(mid.x, surf(mid), mid.y)), 1.0);
    var hd = o.half;
    if (hair) { hd = max(o.half, 0.5 * FU[0].z * px1 * dist); }
    vo.id.w = hd;
    // which quad, and its corners in the ground plane
    var w0 = 0.0; var w1 = 0.0; var ua = u0; var ub = u1; var vertical = true; var face = W_NONE; var n = vec3f(0.0, 1.0, 0.0);
    var side = 0.0;                                   // which rim's fields colour it: -1, +1, 0 the nearer
    let capA = (o.flags & (F_JOIN_A | F_INFINITE)) == 0u && u0 <= 1e-3;
    let capB = (o.flags & (F_JOIN_B | F_INFINITE | F_RAY)) == 0u && u1 >= o.L - 1e-3;
    let li = hd - 4.25;
    ${lid ? `
    if (hair) { if (q == 0) { face = W_LID; vertical = false; w0 = -hd; w1 = hd; } }
    else if (q == 0) { face = W_LID; vertical = false; w0 = -hd; w1 = hd; }
    /*<N*/
    else if (o.carved && q <= 4) {
      // the long liners, back to back, at |w| = half - 4.25 (or just past the eye where it stands in the band)
      let s = select(-1.0, 1.0, q <= 2);
      var lw = li;
      if (pc.b.z * s > 0.0) { lw = abs(pc.b.z); }      // (s is exactly -1 or +1: no sign(), no bool compare)
      w0 = s * lw; w1 = w0; face = W_LINER; side = s;
      ua = select(u0, max(u0, 4.25), (o.flags & (F_JOIN_A | F_INFINITE)) == 0u);
      ub = select(u1, min(u1, o.L - 4.25), (o.flags & (F_JOIN_B | F_INFINITE | F_RAY)) == 0u);
      n = vec3f(o.l.x, 0.0, o.l.y) * select(-1.0, 1.0, (q & 1) == 0);
      if (ub <= ua) { face = W_NONE; }
    } else if (o.carved && q <= 8) {
      // the end liners, 4.25 m in from each end that has a cap
      let atA = q <= 6; let ue = select(o.L - 4.25, 4.25, atA);
      let capMask = select(F_JOIN_B | F_INFINITE | F_RAY, F_JOIN_A | F_INFINITE, atA);      // (a u32 select, not a bool one)
      let has = (o.flags & capMask) == 0u && ue >= u0 && ue < u1;
      if (has) { face = W_LINER; ua = ue; ub = ue; w0 = li; w1 = -li; n = vec3f(o.t.x, 0.0, o.t.y) * select(-1.0, 1.0, (q & 1) == 0); }
    } else if (o.carved && q == 9) { face = W_LINER; vertical = false; w0 = -li; w1 = li; if (pc.b.w != 0.0) { w0 = -hd + 0.05; w1 = hd - 0.05; } }
    /*N>*/
    ` : `
    if (hair) { if (q == 0) { face = W_HAIR; vertical = false; w0 = -hd; w1 = hd; } }
    else if (q == 0) { face = W_WALL; w0 = hd; w1 = hd; n = -vec3f(o.l.x, 0.0, o.l.y); side = 1.0; }
    else if (q == 1) { face = W_WALL; w0 = -hd; w1 = -hd; n = vec3f(o.l.x, 0.0, o.l.y); side = -1.0; }
    else if (q == 2) { face = W_FLOOR; vertical = false; w0 = -hd; w1 = hd; }
    else if (q == 3 && capA) { face = W_END; ua = 0.0; ub = 0.0; w0 = hd; w1 = -hd; n = vec3f(o.t.x, 0.0, o.t.y); }
    else if (q == 4 && capB) { face = W_END; ua = o.L; ub = o.L; w0 = -hd; w1 = hd; n = -vec3f(o.t.x, 0.0, o.t.y); }
    `}
    if (face == W_NONE) { return vo; }
    // the corners: upright quads run (ua, w0) -> (ub, w1) from bottom to top; level ones (ua..ub) x (w0..w1)
    var flip = false;
    if (vertical) { flip = flipUp(P(o, ua, w0), P(o, ub, w1), n); }
    else { flip = flipFlat(P(o, ub, w0) - P(o, ua, w0), P(o, ua, w1) - P(o, ua, w0), n); }
    let k = cornerOf(c, flip);
    var u = mix(ua, ub, k.x); var w = select(mix(w0, w1, k.x), mix(w0, w1, k.y), !vertical);
    /*<M*/
    // mitres: a joined end lies on the bisector
    if (face == W_WALL || face == W_FLOOR || face == W_LID || face == W_HAIR || (face == W_LINER && vertical && ua != ub) || (face == W_LINER && !vertical)) {
      if (k.x < 0.5 && pc.b.x != 0.0) { u += pc.b.x * w; }
      if (k.x > 0.5 && pc.b.y != 0.0) { u -= pc.b.y * w; }
    }
    /*M>*/
    let xz = P(o, u, w);
    let rm = surf(P(o, u, -hd)); let rp = surf(P(o, u, hd));
    let fl = floorAt(o, u, rm, rp);
    let hc = surf(P(o, u, 0.0));
    let lidY = lidAt(rm, rp, hc, w, hd);
    var y = 0.0;
    if (face == W_WALL) { y = select(fl, select(rm, rp, side > 0.0), k.y > 0.5); vo.top = select(rm, rp, side > 0.0); }
    else if (face == W_END) { y = select(fl, lidY, k.y > 0.5); vo.top = lidY; }
    else if (face == W_FLOOR) {
      // (carved: the water standing in it is drawn at its surface, however deep; a dry loose core before the release
      // keeps the cut floor)
      let dc = fieldBilinear(tD, P(o, u, 0.0)).r;
      y = select(fl, max(fl, hc), o.carved && (fl >= hc - 1.0 || dc > 0.05)); vo.top = lidY;
    }
    else if (face == W_LINER) {
      let eu = dot(F.cam.xz - o.A, o.t); let ew = dot(F.cam.xz - o.A, o.l);
      if (!vertical) { y = max(fl + 0.05, pc.b.w); }
      else if (ua == ub) { y = select(fl - 1.0, linerTop(lidY, eu, ua, select(o.L, 0.0, ua < 0.5 * o.L)), k.y > 0.5); }
      else { y = select(fl - 1.0, linerTop(select(rm, rp, side > 0.0), ew, w, side * hd), k.y > 0.5); }
    }
    else { y = lidY; }                                // the lid, a hairline
    var p = vec3f(xz.x, y, xz.y);
    if (face == W_LID || face == W_HAIR) { p = pullToEye(p); }
    vo.nrm = n; vo.id.y = f32(face);
    vo.axis = P(o, u, 0.0);
    let sd = select(select(-1.0, 1.0, w > 0.0), side, side != 0.0);
    vo.lip = P(o, u, sd * (hd + 0.75));
    vo.pos = emit(p); vo.world = p;
    return vo;
  }
  /*L>*/
  /*<S*/
  if (kind == P_SHAFT) {
    let r0 = rec(ri, 0); let C = r0.xy; let R = r1.x; let qd = pc.a.y;
    let carved = R >= 6.5;
    let a0 = qd * 1.5707963;
    let dist = max(distance(F.cam.xyz, vec3f(C.x, surf(C), C.y)), 1.0);
    var Rd = R; if (hair) { Rd = max(R, 0.5 * FU[0].z * px1 * dist); }
    vo.id.w = Rd;
    // the rim and floor: the lowest of four points at radius + 1.5 m, as the carve reads it
    let rr = R + 1.5;
    let rimLo = min(min(surf(C + vec2f(rr, 0.0)), surf(C - vec2f(rr, 0.0))), min(surf(C + vec2f(0.0, rr)), surf(C - vec2f(0.0, rr))));
    let hc = surf(C);
    var fl = min(rimLo - r1.y, r2.w);
    if (carved) { let hf = fieldBilinear(tH, C).r; fl = select(min(hf, fl), hf, (u32(r2.x + 0.5) & F_RELEASED) != 0u); }
    var face = W_NONE; var vertical = true; var rad = Rd; var s0 = 0.0; var s1 = 0.0; var n = vec3f(0.0, 1.0, 0.0); var yb = fl;
    ${lid ? `
    if (q < 2) { face = W_LID; vertical = false; s0 = f32(q) * 2.0; }
    else if (carved && q < 10) { face = W_LINER; rad = R - 4.25; s0 = f32((q - 2) / 2); s1 = s0 + 1.0; }
    else if (carved && q < 12) { face = W_LINER; vertical = false; s0 = f32(q - 10) * 2.0; rad = select(R - 4.25, R - 0.05, pc.b.w != 0.0); }
    ` : `
    if (hair) { if (q < 2) { face = W_HAIR; vertical = false; s0 = f32(q) * 2.0; } }
    else if (q < 4) { face = W_WALL; s0 = f32(q); s1 = s0 + 1.0; }
    else { face = W_FLOOR; vertical = false; s0 = f32(q - 4) * 2.0; }
    `}
    if (face == W_NONE) { return vo; }
    var corner = C; var y = 0.0;
    if (vertical) {
      let d0 = vec2f(cos(a0 + s0 * 0.3926991), sin(a0 + s0 * 0.3926991)); let d1 = vec2f(cos(a0 + s1 * 0.3926991), sin(a0 + s1 * 0.3926991));
      // inward, toward the middle; a liner back to back: odd quads face out
      let mid = normalize(d0 + d1);
      n = -vec3f(mid.x, 0.0, mid.y);
      if (face == W_LINER && (q & 1) == 1) { n = -n; }
      let flip = flipUp(C + d0 * rad, C + d1 * rad, n);
      let k = cornerOf(c, flip);
      let d = select(d0, d1, k.x > 0.5);
      corner = C + d * rad;
      let top = surf(C + d * Rd);
      var yt = top;
      if (face == W_LINER) { yt = linerTop(top, dot(F.cam.xz - C, d), rad, Rd); }
      y = select(select(fl, fl - 1.0, face == W_LINER), yt, k.y > 0.5);
      vo.top = top; vo.lip = C + d * (Rd + 0.75);
    } else {
      // two segments of the fan: (middle, arc j, arc j+2, arc j+1)
      // (the fan's corners in this order turn their front up: see flipFlat for the order rule)
      let e1 = vec2f(cos(a0 + s0 * 0.3926991), sin(a0 + s0 * 0.3926991)) * rad;
      let e2 = vec2f(cos(a0 + (s0 + 2.0) * 0.3926991), sin(a0 + (s0 + 2.0) * 0.3926991)) * rad;
      let fl2 = flipFlat(e1, e2, vec3f(0.0, 1.0, 0.0));
      let k2 = cornerOf(c, fl2);
      let j2 = s0 + select(select(0.0, 2.0, k2.y > 0.5), 1.0, k2.x > 0.5 && k2.y > 0.5);
      let mid2 = k2.x < 0.5 && k2.y < 0.5;
      let d2 = vec2f(cos(a0 + j2 * 0.3926991), sin(a0 + j2 * 0.3926991));
      corner = select(C + d2 * rad, C, mid2);
      let rimHere = select(surf(C + d2 * Rd), max(hc, rimLo), mid2);
      if (face == W_FLOOR) { y = select(fl, max(fl, hc), carved && (fl >= hc - 1.0 || fieldBilinear(tD, C).r > 0.05)); }
      else if (face == W_LINER) { y = max(fl + 0.05, pc.b.w); }
      else { y = rimHere; }
      vo.top = rimHere; vo.lip = C + d2 * (Rd + 0.75);
    }
    var p = vec3f(corner.x, y, corner.y);
    if (face == W_LID || face == W_HAIR) { p = pullToEye(p); }
    vo.nrm = n; vo.id.y = f32(face); vo.axis = C;
    vo.pos = emit(p); vo.world = p;
    return vo;
  }
  /*S>*/
  /*<C*/
  if (kind == P_CAP) {
    if (q != 0) { return vo; }
    let y = r1.z; let x0 = pc.a.y; let z0 = pc.a.z;
    let k = cornerOf(c, flipFlat(vec2f(64.0, 0.0), vec2f(0.0, 64.0), vec3f(0.0, 1.0, 0.0)));
    var p = vec3f(x0 + 64.0 * k.x, y, z0 + 64.0 * k.y);
    ${lid ? 'p = pullToEye(p);' : ''}
    vo.id.y = f32(W_CAP); vo.id.w = r1.x; vo.top = y; vo.axis = rec(ri, 0).xy; vo.lip = p.xz;
    vo.pos = emit(p); vo.world = p;
    return vo;
  }
  /*C>*/
  ${lid ? '' : `
  /*<A*/
  if (kind == P_ARC || kind == P_EDGE) {
    if (q != 0) { return vo; }
    let r0 = rec(ri, 0); let C = r0.xy; let R = r1.x; let y = r1.z; let a0 = r2.w; let sw = rec(ri, 3).x;
    var pa = C; var pb = C; var outN = vec2f(0.0); var n = vec3f(0.0);
    if (kind == P_ARC) {
      let dir = select(1.0, -1.0, sw < 0.0);
      let da = vec2f(cos(a0 + dir * pc.a.y), sin(a0 + dir * pc.a.y)); let db = vec2f(cos(a0 + dir * pc.a.z), sin(a0 + dir * pc.a.z));
      pa = C + da * R; pb = C + db * R;
      let mid = normalize(da + db); outN = mid; n = -vec3f(mid.x, 0.0, mid.y);
    } else {
      let e = (pk >> 4) & 1;
      let ang = select(a0, a0 + sw, e == 1); let ed = vec2f(cos(ang), sin(ang));
      pa = C + ed * pc.a.y; pb = C + ed * pc.a.z;
      let perp = vec2f(-ed.y, ed.x) * select(1.0, -1.0, sw < 0.0) * select(1.0, -1.0, e == 1);     // into the sector
      n = vec3f(perp.x, 0.0, perp.y); outN = -perp;
    }
    let k = cornerOf(c, flipUp(pa, pb, n));
    let xz = select(pa, pb, k.x > 0.5);
    let top = fieldBilinear(tH, xz + outN * 4.5).r;
    var p = vec3f(xz.x, select(y, max(top, y), k.y > 0.5), xz.y);
    vo.nrm = n; vo.id.y = f32(W_LWALL); vo.id.w = R; vo.top = top; vo.lip = xz + outN * 1.5; vo.axis = xz - outN * 1.5;
    vo.pos = emit(p); vo.world = p;
    return vo;
  }
  /*A>*/
  `}
  return vo;
}
`;

// The fades and tests both draws make alike, so the lid goes where the walls go. Returns how much of the face stands
// here 0..1 (the caller discards where that is under dither()).
const FACES_FADE = /* wgsl */`
fn dither(p : vec2f) -> f32 {
  // interleaved gradient noise, moved on each 1/30 s of the Sword's clock: a face letting go thins as an even fine grain
  // that shimmers away, not as a fixed 4 x 4 grid of dots (review look-5). Both draws read the same clock in a frame,
  // so the lid still goes where the walls go. (Plain float arithmetic: nothing indexed, nothing for a phone to choke on.)
  let f = floor(fract(FU[0].x * (30.0 / 64.0)) * 64.0);       // (the 1/30 s step, 0..63)
  let q = p + vec2f(5.588238 * f);
  return fract(52.9829189 * fract(dot(q, vec2f(0.06711056, 0.00583715))));
}
fn looseAt(c : vec2i) -> bool { let l = textureLoad(tL, c, 0); return l.x + l.y > 0.3 && textureLoad(tS, c, 0).x < 0.25 && textureLoad(tX, c, 0).z < 0.5; }
fn standing(v : VOut) -> f32 {
  let ri = i32(v.id.x + 0.5); let what = i32(v.id.y + 0.5); let kind = i32(v.id.z + 0.5);
  if (what == W_NONE) { return 0.0; }
  let r1 = rec(ri, 1); let r2 = rec(ri, 2);
  let flags = u32(r2.x + 0.5); let age = FU[0].x - r2.y;
  if (kind == P_CAP) {
    // kept where the sector holds it and where the cut happened (the ground stood above the plane and is no longer)
    let r0 = rec(ri, 0); let o = v.world.xz - r0.xy; let y = r1.z;
    if (length(o) > r1.x) { return 0.0; }
    let sw = rec(ri, 3).x;
    if (abs(sw) < 6.2831) { var a = atan2(o.y, o.x) - r2.w; if (sw < 0.0) { a = -a; } a = a - floor(a / 6.2831853) * 6.2831853; if (a > abs(sw)) { return 0.0; } }
    // (read smoothly, so the shelf's edge where the slope meets the plane is a clean line, not the cells' steps)
    // (the plane's depth is kept in E.y, a half float: deep cuts round H above y by up to half its step, so the
    // tolerance grows with the depth cut)
    let g0 = fieldBilinear(tGround, v.world.xz).r;
    return select(0.0, 1.0, g0 > y + 0.1 && fieldBilinear(tH, v.world.xz).r <= y + max(0.1, (g0 - y) / 1024.0 + 0.02));
  }
  if (kind == P_ARC || kind == P_EDGE) {
    let y = r1.z;
    if (v.top < y + 0.3) { return 0.0; }
    return select(0.0, 1.0, textureLoad(tH, cellOf(v.axis), 0).r <= y + 0.3);
  }
  if (kind == P_LINE && i32(r1.w + 0.5) == 3) { return 1.0; }       // a rift: no fade in its life
  if ((flags & F_PENDING) != 0u) { return 1.0; }                    // pending: its hairline, with no scar under it yet
  // heal: the marker under the middle line, the largest of the four cells round it
  let f = v.axis / F.map.y - 0.5; let c0 = vec2i(floor(f)); let m = vec2i(i32(F.map.z) - 1);
  let e = max(max(textureLoad(tE, clamp(c0, vec2i(0), m), 0).y, textureLoad(tE, clamp(c0 + vec2i(1, 0), vec2i(0), m), 0).y),
              max(textureLoad(tE, clamp(c0 + vec2i(0, 1), vec2i(0), m), 0).y, textureLoad(tE, clamp(c0 + vec2i(1, 1), vec2i(0), m), 0).y));
  var a = smoothstep(0.002, 0.012, e);
  let carved = r1.x >= 6.5;
  let ca = cellOf(v.axis);
  if (!carved) {
    // water closes over a drawn slot after 1.5 s (realm I) or 4 s (realm II), over 1 s
    let hw = select(1.5, 4.0, (flags & F_REALM2) != 0u);
    if (textureLoad(tD, ca, 0).r > 0.05) { a = min(a, 1.0 - clamp(age - hw, 0.0, 1.0)); }
    // filled: sand, snow or a heave piled into it above the higher rim
    if (kind == P_LINE) {
      let o = lineOf(ri);
      let rimHi = max(textureLoad(tH, cellOf(v.axis + o.l * (o.half + 1.5)), 0).r, textureLoad(tH, cellOf(v.axis - o.l * (o.half + 1.5)), 0).r);
      if (textureLoad(tH, ca, 0).r > rimHi + 0.2) { a = 0.0; }
    }
  }
  // loose walls pour in after the hold, over 2.5 s
  if (age > r2.z && looseAt(cellOf(v.lip))) { a = min(a, 1.0 - clamp((age - r2.z) / 2.5, 0.0, 1.0)); }
  return a;
}
`;

// The faces' shaders made from options (the pipelines by piece kind, and the variants a refused pipeline is tried in
// while loading: see Cuts._diagnose). kinds: the piece kinds whose branch the vertex stage keeps, any of 'L' (lines),
// 'S' (shafts), 'C' (level caps), 'A' (a level cut's arcs and edges; the colour faces only); u32: struct Line's two
// flags as u32, not bool; local: the vertex stage's output a local variable, not a private one written by helpers.
// (every edit must find what it edits, or this throws while loading: a later change to the shaders cannot quietly
// leave a form as it was. one: a plain string or a regex that must match once; all: a regex that must match at least once)
function one(s, from, to, what) {
  const n = typeof from === 'string' ? s.split(from).length - 1 : (s.match(new RegExp(from.source, 'g')) || []).length;
  if (n !== 1) throw new Error(`facesCode: ${what}: ${n} matches, 1 wanted`);
  return s.replace(from, to);
}
function all(s, re, to, what) {
  if (!re.global) throw new Error('facesCode: ' + what + ': not a global regex');
  if (!(s.match(re) || []).length) throw new Error(`facesCode: ${what}: no match`);
  return s.replace(re, to);
}
const region = k => new RegExp('/\\*<' + k + '\\*/[\\s\\S]*?/\\*' + k + '>\\*/');
export function facesCode(lid, { kinds = 'LSCA', u32 = false, local = false, line = 0 } = {}) {
  let s = lid ? FACES_LID : FACES_COLOR;
  for (const k of 'LSCA') if (!kinds.includes(k) && (lid ? k !== 'A' : true)) s = one(s, region(k), '', 'kind ' + k);
  if (line > 0) {
    // the lines' branch in a plainer form: L1 no struct Line (its fields plain locals, P and the floor with plain
    // arguments); L2 also each height read once at the nearest cell, not bilinear; L3 also without mitres and liners
    if (!kinds.includes('L')) throw new Error('facesCode: a line form without the lines');
    const m = s.match(region('L')); let b = m[0];
    b = one(b, 'let o = lineOf(ri);', `let r0l = rec(ri, 0); let r1l = rec(ri, 1); let r2l = rec(ri, 2);
    let oA = r0l.xy; let od = r0l.zw - r0l.xy; let oL = max(length(od), 1e-4); let ot = od / oL; let ol = vec2f(ot.y, -ot.x);
    let ohalf = r1l.x; let odepth = r1l.y; let oa0 = r2l.w; let oflags = u32(r2l.x + 0.5);
    let ovoid = select(0u, 1u, i32(r1l.w + 0.5) == 3); let ocarved = select(0u, 1u, r1l.x >= 6.5 && i32(r1l.w + 0.5) != 3);`, 'lineOf');
    b = all(b, /floorAt\(o, ([^,]+), ([^,]+), ([^)]+)\)/g, (m0, u, a1, c1) => `floorAtL(Pl(oA, ot, ol, ${u}, 0.0), ovoid, ocarved, oflags, odepth, oa0, ${a1}, ${c1})`, 'floorAt');
    b = all(b, /\bP\(o, /g, 'Pl(oA, ot, ol, ', 'P(o');
    b = all(b, /\bo\.carved\b/g, '(ocarved != 0u)', 'o.carved');
    b = all(b, /\bo\.(A|t|l|L|half|depth|a0|flags)\b/g, 'o$1', 'o.fields');
    if (/\bo\.\w/.test(b) || /\blineOf\(/.test(b)) throw new Error('facesCode: struct Line still used in a line form');
    if (line >= 2) {
      b = all(b, /\bsurf\(/g, 'surfN(', 'surf');
      b = all(b, /floorAtL\(/g, 'floorAtN(', 'floorAtL');
      b = all(b, /fieldBilinear\((tH|tD), ([^;]*?)\)\.r/g, (m0, t, at) => `textureLoad(${t}, cellOf(${at}), 0).r`, 'fieldBilinear');
    }
    if (line >= 3) { b = one(b, region('M'), '', 'mitres'); if (lid) b = one(b, region('N'), '', 'liners'); }
    s = s.replace(m[0], () => b);
  }
  if (u32) {
    s = one(s, 'carved : bool, void_ : bool }', 'carved : u32, void_ : u32 }', 'Line bools');
    s = one(s, 'o.void_ = i32(r1.w + 0.5) == 3; o.carved = r1.x >= 6.5 && !o.void_;',
      'o.void_ = select(0u, 1u, i32(r1.w + 0.5) == 3); o.carved = select(0u, 1u, r1.x >= 6.5 && i32(r1.w + 0.5) != 3);', 'Line flags set');
    s = all(s, /o\.(carved|void_)(?!\s*=[^=])/g, '(o.$1 != 0u)', 'Line flags used');
  }
  if (local) {
    s = one(s, 'var<private> vo : VOut;\n', '', 'private vo');
    s = one(s, 'var<private> quadN : vec3f;\n', '', 'quadN');
    s = one(s, 'fn emit(p : vec3f) -> vec4f { vo.world = p; return F.viewProj * vec4f(p, 1.0); }', 'fn emit(p : vec3f) -> vec4f { return F.viewProj * vec4f(p, 1.0); }', 'emit');
    s = one(s, '-> VOut {\n  let pc = pieces[ii];', '-> VOut {\n  var vo : VOut;\n  let pc = pieces[ii];', 'local vo');
  }
  return s;
}

export const FACES_LID = /* wgsl */`
${FACES_COMMON}
${FACES_VS(true)}
${FACES_FADE}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  if (i32(v.id.y + 0.5) == W_HAIR) { discard; }
  if (standing(v) <= dither(v.pos.xy)) { discard; }
  return vec4f(0.0);
}
`;

export const FACES_COLOR = /* wgsl */`
${FACES_COMMON}
${FACES_VS(false)}
${FACES_FADE}
fn hash1(x : f32) -> f32 { return fract(sin(x * 127.1 + 311.7) * 43758.5453); }
// rock in bands by absolute height, so the bands line up across both walls, along the cut and on a level cap
fn rockAt(y : f32) -> vec3f {
  let b = floor(y / 2.5); let h = hash1(b); let h2 = hash1(b + 17.0);
  return mix(mix(F.pal[0].rgb, F.pal[1].rgb, h), F.pal[2].rgb, h2 * 0.5) * (0.85 + 0.15 * hash1(floor(y / 0.7)));
}
// what a face shows at height y, from the rim's fields down: water, snow, sand, ice, glass, soil, rock
fn strataAt(lip : vec2f, top : f32, y : f32) -> vec3f {
  let c = cellOf(lip);
  let D = textureLoad(tD, c, 0).r; let Lr = textureLoad(tL, c, 0); let Vr = textureLoad(tV, c, 0); let Xr = textureLoad(tX, c, 0);
  let g = textureLoad(tGround, c, 0).r;
  var d = top - y;
  if (d < D) { return mix(vec3f(0.05, 0.20, 0.22), vec3f(0.02, 0.07, 0.10), clamp(d / 3.0, 0.0, 1.0)); }
  d -= D;
  if (d < Lr.y) { return vec3f(0.90, 0.93, 0.97); }
  d -= Lr.y;
  if (d < Lr.x) { return mix(F.pal[6].rgb, F.pal[5].rgb, clamp(d / max(Lr.x, 0.1), 0.0, 1.0)); }
  d -= Lr.x;
  if (d < Vr.z) { return vec3f(0.62, 0.80, 0.92); }
  // the ground: soil near its built surface, rock below
  if (Xr.z > 0.5 && d < Vr.z + 1.5) { return vec3f(0.05, 0.22, 0.16); }
  if (y > g - 1.5) { return F.pal[3].rgb * 0.6 + F.pal[4].rgb * 0.15; }
  return rockAt(y);
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let ri = i32(v.id.x + 0.5); let what = i32(v.id.y + 0.5);
  let r1 = rec(ri, 1); let r2 = rec(ri, 2); let r3 = rec(ri, 3);
  let flags = u32(r2.x + 0.5); let age = FU[0].x - r2.y;
  let pxY = fwidth(v.world.y); let pxR = fwidth(length(v.world.xz - rec(ri, 0).xy));     // (derivatives first, in uniform flow)
  // (a level cap's two radial edges: the distance to each ray, not to the whole line through the centre)
  let oc = v.world.xz - rec(ri, 0).xy;
  let ce0 = vec2f(cos(r2.w), sin(r2.w)); let ce1 = vec2f(cos(r2.w + r3.x), sin(r2.w + r3.x));
  let de0 = length(oc - ce0 * max(dot(oc, ce0), 0.0)); let de1 = length(oc - ce1 * max(dot(oc, ce1), 0.0));
  let pxE0 = fwidth(de0); let pxE1 = fwidth(de1);
  if (standing(v) <= dither(v.pos.xy)) { discard; }
  let view = normalize(F.cam.xyz - v.world); let dist = distance(F.cam.xyz, v.world);
  var rimCol = FU[2].rgb;
  if (r3.y > 0.5) { rimCol = mix(FU[1].rgb, FU[2].rgb, clamp(age / 10.0, 0.0, 1.0)); }
  if (what == W_HAIR) {
    var hc = vec3f(0.025, 0.025, 0.03);
    if ((flags & F_PENDING) != 0u) { hc = vec3f(0.62, 0.68, 0.78); }
    if ((flags & F_SEAM) != 0u) { hc = FU[1].rgb; }
    return vec4f(hazeOver(hc, v.world, view, dist), 1.0);
  }
  let isVoid = i32(r1.w + 0.5) == 3 && i32(v.id.z + 0.5) == P_LINE;
  var n = normalize(v.nrm);
  var c = vec3f(0.0);
  let half = v.id.w;
  if (what == W_CAP) {
    let cc = cellOf(v.world.xz); let y = r1.z;
    let Lc = textureLoad(tL, cc, 0); let Vc = textureLoad(tV, cc, 0); let g = textureLoad(tGround, cc, 0).r;
    if (Vc.z > 0.05) { c = vec3f(0.62, 0.80, 0.92); } else if (Lc.y > 0.05) { c = vec3f(0.90, 0.93, 0.97); }
    else if (Lc.x > 0.05) { c = F.pal[6].rgb; } else if (g - y < 1.5) { c = F.pal[3].rgb * 0.6 + F.pal[4].rgb * 0.15; }
    else {
      // rock, with fine planing lines along the sweep
      let o = v.world.xz - rec(ri, 0).xy;
      c = rockAt(y) * (0.92 + 0.08 * sin(length(o) * 9.0 + hash1(floor(length(o) * 0.5)) * 6.0));
    }
    // the rim: a one-pixel line at the sector's edge
    // (each edge measured in its own pixels: the arc by the radial rate, each radial edge by its own distance's rate)
    var rim = abs(length(oc) - r1.x) < pxR * 1.2;
    if (abs(r3.x) < 6.2831) { rim = rim || de0 < pxE0 * 1.2 || de1 < pxE1 * 1.2; }
    if (rim) { c = rimCol; }
  } else if (isVoid) {
    c = vec3f(0.0);
  } else {
    let fl = v.world.y;
    if (what == W_FLOOR) {
      let ca = cellOf(v.axis); let Dc = textureLoad(tD, ca, 0).r; let Lc = textureLoad(tL, ca, 0);
      if (r1.x >= 6.5 && Dc > 0.05) { c = vec3f(0.04, 0.16, 0.19); }
      else if (Lc.y > 0.05) { c = vec3f(0.90, 0.93, 0.97); } else if (Lc.x > 0.05) { c = F.pal[6].rgb; }
      else { c = rockAt(fl); }
      c *= exp(-max(v.top - fl, 0.0) / (4.0 * half + 2.0));
    } else {
      c = strataAt(v.lip, v.top, v.world.y);
      // the far rim's shadow: a point h below its rim is in the shade when h > width x tan(sun's height) / |cos(bearing)|
      let s = F.sunDir.xyz; let sh = length(s.xz);
      let cb = dot(s.xz / max(sh, 1e-3), n.xz);
      if (what == W_WALL && cb > 0.0) {
        let h = v.top - v.world.y;
        if (h > (2.0 * half) * (s.y / max(sh, 1e-3)) / max(cb, 0.05)) { n = vec3f(0.0, -1.0, 0.0); }
      }
      // deeper is darker
      c *= mix(0.55, 1.0, exp(-max(v.top - v.world.y, 0.0) / (6.0 * half + 6.0)));
      // the rim: the top pixel of each wall
      let px = pxY;
      if ((what == W_WALL || what == W_END || what == W_LWALL) && v.top - v.world.y < px * 1.2) { c = rimCol * 1.4; n = vec3f(0.0, 1.0, 0.0); }
    }
  }
  let sun = max(dot(n, F.sunDir.xyz), 0.0);
  let sky = 0.5 + 0.5 * n.y;
  let skyGrey = mix(F.skyTop.rgb, vec3f(dot(F.skyTop.rgb, vec3f(0.33))), 0.55) * 1.5;
  var col = c * (F.sunColor.rgb * sun * F.sunColor.a + mix(vec3f(0.30, 0.27, 0.24), skyGrey, sky) * 0.55);
  if (isVoid) { col = vec3f(0.0); }
  col = airBetween(col, v.world, view, dist);
  return vec4f(col, 1.0);
}
`;
