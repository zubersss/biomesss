// Plants that stand on the land: palms, scrub and tufts of grass. Each is a small mesh drawn many times.
// Where they stand is fixed when the map is built; everything else they take from the simulation's fields at
// their own foot, in the vertex shader: the height of the ground (they ride the sand as it comes and goes),
// the wind (they lean and flutter with it), fuel, canopy and char (they burn down and stay burnt), fire (they
// glow), and the land's shadow. The fragment shader only hands the colour on: plants cost almost nothing to fill.
// Vertex: position (3), normal (3), how far it moves with the wind 0..1, part + tone (part 0 trunk, 1 frond,
// 2 scrub, 3 grass; the fraction is a tone of its own). Instance: x, z, size, a number of its own 0..1.
import { L, layout, bindGroup, renderPipeline } from './util.js';
import { FRAME, FIELD_READ, SKY } from './wgsl/common.js';
import { Sim } from './sim.js';

const CROWN = [0.9, 8.2, 0];           // where a palm's fronds spring from, for a palm of size 1

function meshBuilder() {
  const v = [], idx = [];
  return {
    v, idx,
    vert(x, y, z, nx, ny, nz, wind, part) { const l = Math.hypot(nx, ny, nz) || 1; v.push(x, y, z, nx / l, ny / l, nz / l, wind, part); return v.length / 8 - 1; },
    tri(a, b, c) { idx.push(a, b, c); },
    quad(a, b, c, d) { idx.push(a, b, c, a, c, d); },
  };
}

// (With fewer rings, sides, fronds and segments, and no roots, the same shape serves for palms seen from afar.)
function palm(rings = 7, sides = 6, fronds = 11, segs = 7, roots = true) {
  const m = meshBuilder();
  // trunk: leaning a little, ringed
  const at = t => [CROWN[0] * t * t, CROWN[1] * t, 0];
  for (let j = 0; j < rings; j++) {
    const t = j / (rings - 1), c = at(t), r = 0.25 - 0.10 * t + 0.10 * Math.max(0, 1 - t * 6);
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      m.vert(c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r, Math.cos(a), 0.15, Math.sin(a), t * t * 0.3, 0 + ((j & 1) ? 0.75 : 0.25));
    }
  }
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  // roots: five strands spreading down from the foot (under the ground until the tree is pulled out)
  for (let r = 0; r < (roots ? 5 : 0); r++) {
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.12 + sx * 0.10, 0.12, sa * 0.12 + sz * 0.10, ca, 0.3, sa, 0, 0.1), b = m.vert(ca * 0.12 - sx * 0.10, 0.12, sa * 0.12 - sz * 0.10, ca, 0.3, sa, 0, 0.1);
    const c = m.vert(ca * 0.55, -0.55, sa * 0.55, ca, 0.3, sa, 0, 0.1), d = m.vert(ca * (0.95 + 0.2 * (r % 2)), -1.25 - 0.2 * (r % 3), sa * (0.95 + 0.2 * (r % 2)), ca, 0.3, sa, 0, 0.1);
    m.tri(a, b, c); m.tri(a, c, d); m.tri(b, c, d);
  }
  // fronds: each a feather that rises from the crown and droops, its two halves folded down along the rib
  for (let f = 0; f < fronds; f++) {
    const az = f / fronds * Math.PI * 2 + (f % 3) * 0.21;
    const low = f % 3;                                       // three tiers: up, out, hanging
    let pitch = [1.05, 0.5, 0.05][low]; const droop = [1.7, 1.75, 1.5][low], len = [3.5, 4.0, 3.6][low];
    const ca = Math.cos(az), sa = Math.sin(az), tone = (f * 0.37) % 1;
    let px = CROWN[0], py = CROWN[1], pz = CROWN[2];
    const first = m.v.length / 8;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const half = (0.06 + 0.60 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.85)) * (s & 1 ? 0.84 : 1.0) * (u > 0.999 ? 0.05 : 1);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      // the rib's up and side directions here
      const ux = -sp * ca, uy = cp, uz = -sp * sa, sx = -sa, sz = ca;
      const fold = half * 0.42, w = 0.3 + 0.7 * u, part = 1 + tone * 0.99;
      m.vert(px + sx * half - ux * fold, py - uy * fold, pz + sz * half - uz * fold, ux + sx * 0.5, uy, uz + sz * 0.5, w, part);
      m.vert(px, py, pz, ux, uy, uz, w, part);
      m.vert(px - sx * half - ux * fold, py - uy * fold, pz - sz * half - uz * fold, ux - sx * 0.5, uy, uz - sz * 0.5, w, part);
      const step = len / segs;
      px += cp * ca * step; py += sp * step; pz += cp * sa * step;
      pitch -= droop / segs * (0.6 + 0.8 * u);
    }
    for (let s = 0; s < segs; s++) { const a = first + s * 3; m.quad(a, a + 3, a + 4, a + 1); m.quad(a + 1, a + 4, a + 5, a + 2); }
  }
  return m;
}

function scrub() {
  const m = meshBuilder();
  const branches = 9;
  for (let b = 0; b < branches; b++) {
    const az = b / branches * Math.PI * 2 + (b % 2) * 0.4, el = 0.55 + ((b * 7) % 5) * 0.16, len = 0.75 + ((b * 3) % 4) * 0.13;
    const dx = Math.cos(az) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(az) * Math.cos(el), sx = -Math.sin(az), sz = Math.cos(az);
    const tone = 2 + ((b * 0.29) % 1) * 0.99, w0 = 0.035, w1 = 0.11;
    const a = m.vert(-sx * w0, 0, -sz * w0, dx * -0.3 + sx * 0.2, 0.6, dz * -0.3 + sz * 0.2, 0, tone), bq = m.vert(sx * w0, 0, sz * w0, dx * -0.3 - sx * 0.2, 0.6, dz * -0.3 - sz * 0.2, 0, tone);
    const mx = dx * len * 0.55, my = dy * len * 0.55, mz = dz * len * 0.55;
    const c = m.vert(mx + sx * w1, my, mz + sz * w1, -dx * 0.4, 0.7, -dz * 0.4, 0.4, tone), d = m.vert(mx - sx * w1, my, mz - sz * w1, -dx * 0.4, 0.7, -dz * 0.4, 0.4, tone);
    const t1 = m.vert(dx * len + sx * w1 * 1.6, dy * len * 0.92, dz * len + sz * w1 * 1.6, 0, 1, 0, 1, tone), t2 = m.vert(dx * len * 1.05 - sx * w1 * 1.2, dy * len, dz * len * 1.05 - sz * w1 * 1.2, 0, 1, 0, 1, tone);
    m.quad(a, bq, c, d); m.tri(d, c, t1); m.tri(d, t1, t2);
  }
  return m;
}

function grass() {
  // a clump of thin blades, each a single sliver that leans outward
  const m = meshBuilder();
  const blades = 9;
  for (let b = 0; b < blades; b++) {
    const az = b / blades * Math.PI * 2 + (b % 2) * 0.6, out = 0.05 + ((b * 5) % 4) * 0.045, len = 0.22 + ((b * 3) % 5) * 0.055;
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx, w = 0.02 + ((b * 7) % 3) * 0.006, tone = 3 + ((b * 0.31) % 1) * 0.99;
    const bx = dx * (0.03 + ((b * 11) % 5) * 0.03), bz = dz * (0.03 + ((b * 11) % 5) * 0.03);
    const a = m.vert(bx - sx * w, 0, bz - sz * w, -dx * 0.3, 0.9, -dz * 0.3, 0, tone), bb = m.vert(bx + sx * w, 0, bz + sz * w, -dx * 0.3, 0.9, -dz * 0.3, 0, tone);
    const t = m.vert(bx + dx * out * 2.2, len, bz + dz * out * 2.2, -dx * 0.6, 0.8, -dz * 0.6, 1, tone);
    m.tri(a, bb, t);
  }
  return m;
}

// A pine: a straight trunk and five tiers of drooping boughs, each a cone. Parts 4 (trunk) and 5 (needles):
// in the shader they behave as a palm's trunk and fronds do, with a pine's own shape and colour.
function pine(sides = 6, tiers = 5, seg = 7, roots = true) {
  const m = meshBuilder();
  const H = 9.0;
  for (let j = 0; j < 2; j++) for (let i = 0; i < sides; i++) {
    const a = i / sides * Math.PI * 2, r = j ? 0.07 : 0.24, y = j ? H * 0.82 : 0;
    m.vert(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a), 0.1, Math.sin(a), j ? 0.5 : 0, 4.3);
  }
  for (let i = 0; i < sides; i++) m.quad(i, sides + i, sides + (i + 1) % sides, (i + 1) % sides);
  for (let r = 0; r < (roots ? 5 : 0); r++) {            // roots
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.12 + sx * 0.10, 0.12, sa * 0.12 + sz * 0.10, ca, 0.3, sa, 0, 4.1), b = m.vert(ca * 0.12 - sx * 0.10, 0.12, sa * 0.12 - sz * 0.10, ca, 0.3, sa, 0, 4.1);
    const c = m.vert(ca * 0.6, -0.5, sa * 0.6, ca, 0.3, sa, 0, 4.1), d = m.vert(ca * 1.1, -1.1 - 0.2 * (r % 3), sa * 1.1, ca, 0.3, sa, 0, 4.1);
    m.tri(a, b, c); m.tri(a, c, d); m.tri(b, c, d);
  }
  for (let t = 0; t < tiers; t++) {
    const u = t / (tiers - 1), y0 = 1.5 + u * 5.4, y1 = y0 + 2.6 - u * 0.5, rad = 2.3 - u * 1.55, tw = t * 0.45;
    const tip = m.vert(0, y1, 0, 0, 1, 0, 0.35 + 0.65 * u, 5 + 0.12 + 0.18 * (t % 2));
    const first = m.v.length / 8;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2 + tw, r = rad * (i % 2 ? 0.86 : 1.0);
      m.vert(Math.cos(a) * r, y0 - 0.35 * (i % 2 ? 0 : 1), Math.sin(a) * r, Math.cos(a) * 0.55, 0.83, Math.sin(a) * 0.55, 0.5 + 0.5 * u, 5 + 0.55 + 0.4 * ((i * 0.37 + t * 0.21) % 1));
    }
    for (let i = 0; i < seg; i++) m.tri(tip, first + i, first + (i + 1) % seg);
  }
  return m;
}

// A thorn tree (an acacia): a leaning trunk that forks into three limbs under a wide flat crown in layers.
// Parts 6 (trunk and limbs) and 7 (crown): they behave as a pine's do, with their own shape and colours.
function thorn() {
  const m = meshBuilder();
  const sides = 5, fork = [0.35, 2.5, 0.1];
  const ring = (c, r, wind, tone) => { const first = m.v.length / 8; for (let i = 0; i < sides; i++) { const a = i / sides * Math.PI * 2; m.vert(c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r, Math.cos(a), 0.15, Math.sin(a), wind, 6 + tone); } return first; };
  const tube = (a, b) => { for (let i = 0; i < sides; i++) m.quad(a + i, b + i, b + (i + 1) % sides, a + (i + 1) % sides); };
  const r0 = ring([0, 0, 0], 0.26, 0, 0.3), r1 = ring(fork, 0.17, 0.12, 0.6);
  tube(r0, r1);
  for (let r = 0; r < 5; r++) {            // roots
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.12 + sx * 0.10, 0.12, sa * 0.12 + sz * 0.10, ca, 0.3, sa, 0, 6.1), b = m.vert(ca * 0.12 - sx * 0.10, 0.12, sa * 0.12 - sz * 0.10, ca, 0.3, sa, 0, 6.1);
    const c = m.vert(ca * 0.6, -0.5, sa * 0.6, ca, 0.3, sa, 0, 6.1), d = m.vert(ca * 1.1, -1.0 - 0.2 * (r % 3), sa * 1.1, ca, 0.3, sa, 0, 6.1);
    m.tri(a, b, c); m.tri(a, c, d); m.tri(b, c, d);
  }
  const limbs = [[-1.5, 4.5, 0.5], [1.7, 4.7, -0.6], [0.3, 4.9, 1.6]];
  for (const e of limbs) {
    const tip = m.vert(e[0], e[1], e[2], 0, 1, 0, 0.4, 6.75);
    for (let i = 0; i < sides; i++) m.tri(r1 + i, tip, r1 + (i + 1) % sides);
  }
  // the crown: three flat umbrellas, each a shallow cone of ragged edge, over the limbs and one above them all
  const tops = [[-1.2, 4.6, 0.4, 2.3], [1.4, 4.8, -0.5, 2.5], [0.2, 5.4, 1.0, 2.9]];
  tops.forEach((c, t) => {
    const seg = 8, top = m.vert(c[0], c[1] + 0.55, c[2], 0, 1, 0, 0.6, 7.2 + 0.1 * t), under = m.vert(c[0], c[1] - 0.15, c[2], 0, -1, 0, 0.5, 7.05);
    const first = m.v.length / 8;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2 + t * 0.5, r = c[3] * (i % 2 ? 0.80 : 1.0);
      m.vert(c[0] + Math.cos(a) * r, c[1] + (i % 2 ? 0.12 : -0.05), c[2] + Math.sin(a) * r, Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4, 1.0, 7 + 0.5 + 0.45 * ((i * 0.37 + t * 0.29) % 1));
    }
    for (let i = 0; i < seg; i++) { m.tri(top, first + i, first + (i + 1) % seg); m.tri(under, first + (i + 1) % seg, first + i); }
  });
  return m;
}

// An aloe: a rosette of thick pointed leaves. Part 8: it behaves as scrub does, stiffer, in its own blue-green.
function aloe() {
  const m = meshBuilder();
  const leaves = 10;
  for (let b = 0; b < leaves; b++) {
    const az = b / leaves * Math.PI * 2 + (b % 2) * 0.3, el = 0.45 + ((b * 7) % 5) * 0.2, len = 0.42 + ((b * 3) % 4) * 0.08;
    const dx = Math.cos(az) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(az) * Math.cos(el), sx = -Math.sin(az), sz = Math.cos(az);
    const tone = 8 + ((b * 0.29) % 1) * 0.99, w0 = 0.05, w1 = 0.07;
    const a = m.vert(-sx * w0, 0, -sz * w0, -dx * 0.3, 0.8, -dz * 0.3, 0, tone), bq = m.vert(sx * w0, 0, sz * w0, -dx * 0.3, 0.8, -dz * 0.3, 0, tone);
    const mx = dx * len * 0.45, my = dy * len * 0.45, mz = dz * len * 0.45;
    const c = m.vert(mx + sx * w1, my, mz + sz * w1, -dx * 0.4, 0.8, -dz * 0.4, 0.15, tone), d = m.vert(mx - sx * w1, my, mz - sz * w1, -dx * 0.4, 0.8, -dz * 0.4, 0.15, tone);
    const t = m.vert(dx * len, dy * len * 1.05, dz * len, 0, 1, 0, 0.4, tone);
    m.quad(a, bq, c, d); m.tri(d, c, t);
  }
  return m;
}

// Reeds: a stand of tall thin blades, some with a seed head. Part 3: they behave and are coloured as grass is.
function reed() {
  const m = meshBuilder();
  const blades = 8;
  for (let b = 0; b < blades; b++) {
    const az = b / blades * Math.PI * 2 + (b % 2) * 0.5, len = 0.95 + ((b * 3) % 5) * 0.16, out = 0.05 + ((b * 5) % 4) * 0.035;
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx, w = 0.022, tone = 3 + ((b * 0.31) % 1) * 0.99;
    const bx = dx * (0.04 + ((b * 11) % 5) * 0.045), bz = dz * (0.04 + ((b * 11) % 5) * 0.045);
    const a = m.vert(bx - sx * w, 0, bz - sz * w, -dx * 0.3, 0.9, -dz * 0.3, 0, tone), bb = m.vert(bx + sx * w, 0, bz + sz * w, -dx * 0.3, 0.9, -dz * 0.3, 0, tone);
    const tx = bx + dx * out * len * 2.4, tz = bz + dz * out * len * 2.4;
    const t = m.vert(tx, len, tz, -dx * 0.6, 0.8, -dz * 0.6, 1, tone);
    m.tri(a, bb, t);
    if (b % 3 === 0) {                     // a seed head near the top
      const hx = bx + dx * out * len * 2.0, hz = bz + dz * out * len * 2.0, hy = len * 0.86;
      const p = m.vert(hx - sx * 0.035, hy, hz - sz * 0.035, 0, 1, 0, 0.9, 3.05), q = m.vert(hx + sx * 0.035, hy, hz + sz * 0.035, 0, 1, 0, 0.9, 3.05);
      m.tri(p, q, m.vert(hx, hy + 0.2, hz, 0, 1, 0, 1, 3.05)); m.tri(q, p, m.vert(hx, hy - 0.1, hz, 0, 1, 0, 0.85, 3.05));
    }
  }
  return m;
}

// A low shrub (juniper): a dark mound in three ragged tiers. Part 9: it behaves as scrub does, evergreen, and
// carries snow where it is cold.
function shrub() {
  const m = meshBuilder();
  const tiers = 3, seg = 6;
  for (let t = 0; t < tiers; t++) {
    const u = t / (tiers - 1), y0 = 0.02 + u * 0.28, y1 = y0 + 0.42 - u * 0.1, rad = 0.85 - u * 0.5, cx = (t - 1) * 0.12, cz = (t % 2) * 0.1;
    const tip = m.vert(cx, y1, cz, 0, 1, 0, 0.5 + 0.5 * u, 9 + 0.15 + 0.2 * (t % 2));
    const first = m.v.length / 8;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2 + t * 0.6, r = rad * (i % 2 ? 0.78 : 1.0);
      m.vert(cx + Math.cos(a) * r, y0 * (i % 2 ? 1 : 0.4), cz + Math.sin(a) * r, Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6, 0.3 + 0.5 * u, 9 + 0.5 + 0.45 * ((i * 0.37 + t * 0.21) % 1));
    }
    for (let i = 0; i < seg; i++) m.tri(tip, first + i, first + (i + 1) % seg);
  }
  return m;
}

const BUILD = { palm, scrub, grass, pine, thorn, aloe, reed, shrub };
// Trees are many now: beyond a set distance a chunk of them is drawn with a plainer mesh of the same outline.
const FAR = { palm: { build: () => palm(4, 4, 8, 3, false), beyond: 90 }, pine: { build: () => pine(3, 3, 5, false), beyond: 200 } };
// How far each kind is drawn (m). Small plants shrink away over the last quarter, so nothing pops.
const REACH = { palm: 3200, scrub: 430, grass: 125, pine: 3200, thorn: 3200, aloe: 430, reed: 125, shrub: 430 };
// What a place's forests are, seen from afar (the ground paints their crowns: see wgsl/painted.js)
const CROWN_STYLE = { snow: 1, prairie: 2, desert: 3 };

export const PLANTS = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tSh : texture_2d<f32>;
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var tPaint : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tE : texture_2d<f32>;         // marks: cracked, pressed down, flattened 0..1
@group(1) @binding(9) var tM : texture_2d<f32>;         // z: how high what has been lifted hangs here (m)
${FIELD_READ}
${SKY}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f }
const CROWN = vec3f(${CROWN[0]}, ${CROWN[1]}, ${CROWN[2].toFixed(1)});

@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) a : vec2f, @location(3) inst : vec4f) -> VOut {
  let base = inst.xy; let size = inst.z; let own = inst.w;
  // (a pine's trunk and needles, parts 4 and 5, behave as a palm's trunk and fronds, parts 0 and 1)
  let part = i32(floor(a.y)); let tone = fract(a.y);
  // (a thorn tree's trunk and crown, parts 6 and 7, likewise; aloes and shrubs, parts 8 and 9, behave as scrub, part 2)
  let pine = part == 4 || part == 5; let thorn = part == 6 || part == 7; let straight = pine || thorn;
  var kind = part; if (pine) { kind = part - 4; } else if (thorn) { kind = part - 6; } else if (part >= 8) { kind = 2; }
  let uv = base / F.map.x;
  // (first what costs one read to know: how far it is and how big on the screen, so that a tree too far or too small
  // to be drawn is let go before the other fields are read)
  let h = fieldBilinear(tH, base).r;
  // (how far it is from the eye, height and all: seen from high up a plant is far away however near it stands below)
  let toCam = distance(vec3f(base.x, h, base.y), F.cam.xyz);
  var reach = 1.0e9;
  if (kind >= 2) { reach = select(${REACH.scrub.toFixed(1)}, ${REACH.grass.toFixed(1)}, kind == 3) * F.air.w; }
  // (a tree too small to see as a tree, a few pixels across, is let go: the ground's painting shows the forest's crowns
  // from there, soft, where the tiny trees would only flicker into a crosshatch; the governor lets trees go sooner by
  // F.fine.w, 1 or more, and the painting takes them over as much sooner: see wgsl/painted.js)
  let pxSize = select(1.2, 7.0, kind <= 1) * size / max(toCam * F.misc.w * select(1.0, max(F.fine.w, 1.0), kind <= 1), 1e-4);
  let shown = smoothstep(2.5, 5.0, pxSize);
  if (toCam > reach || shown <= 0.0) { var gone : VOut; gone.pos = vec4f(2.0, 2.0, 2.0, 1.0); return gone; }
  let S = textureSampleLevel(tS, sLin, uv, 0.0);
  let X = textureSampleLevel(tX, sLin, uv, 0.0);
  let Sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  var wnd = textureSampleLevel(tWind, sLin, uv, 0.0).xy;
  // winds a power drives are worked out here as the simulation does: brought to the stream's speed inside its area
  var Sx = vec2f(0.0); var Fx = 0.0;
  for (var i = 0; i < 4; i++) {
    let s4 = F.streams[i * 2]; if (s4.w <= 0.0) { continue; }
    let f = 1.0 - smoothstep(0.5, 1.0, distance(base, s4.xy) / max(s4.z, 0.01));
    Sx += F.streams[i * 2 + 1].xy * (s4.w * f); Fx += f;
  }
  if (Fx > 0.0) { wnd = mix(wnd, Sx / Fx, min(Fx, 1.0)); }
  // whirls are too small for the wind's own grid: their turning air is worked out here (as the simulation does)
  for (var i = 0; i < 4; i++) {
    let w = F.whirls[i]; if (w.w <= 0.0) { continue; }
    let r = base - w.xy; let d = length(r); let f = 1.0 - smoothstep(0.5, 1.0, d / max(w.z, 0.01));
    if (f <= 0.0) { continue; }
    let rn = r / max(d, 0.3); let x = d / max(w.z * 0.33, 0.5); let swirl = w.w * x / (0.5 + 0.5 * x * x);
    wnd += (vec2f(-rn.y, rn.x) * swirl - rn * swirl * 0.4) * f;
  }
  let marks = textureSampleLevel(tE, sLin, uv, 0.0);
  let flat = marks.z; let taken = marks.w;        // flattened by heavy gravity; torn out by a black hole
  let P = textureSampleLevel(tPaint, sLin, uv, 0.0);
  var p = p0; var o : VOut;

  // ---- how much of it is left: grass and scrub by the fuel on the ground, a palm's fronds by its canopy
  var alive = 1.0;
  // burnt down: where the ground is charred and nothing of the crown is left, the trunk is a stump and the rest is gone
  let burnt = smoothstep(0.7, 1.0, X.x) * (1.0 - clamp(X.y * 6.0, 0.0, 1.0));
  if (kind >= 2) {
    alive = smoothstep(0.012, 0.10, S.z);
    p.y *= (0.22 + 0.78 * alive) * (1.0 - 0.9 * smoothstep(0.5, 1.0, X.x) * (1.0 - alive));
  } else if (kind == 1) {
    alive = clamp(X.y * 3.5, 0.0, 1.0);
    if (straight) {
      let k = mix(0.18, 1.0, alive) * (1.0 - burnt);
      p = vec3f(p.x * k, p.y * mix(1.0, 0.10, burnt), p.z * k);
    } else {
      let crown = vec3f(CROWN.x * (1.0 - burnt), CROWN.y * mix(1.0, 0.10, burnt), 0.0);
      p = crown + (p - CROWN) * mix(0.30, 1.0, alive) * (1.0 - burnt) - vec3f(0.0, (1.0 - alive) * a.x * 1.2 * (1.0 - burnt), 0.0);
    }
  } else if (p.y > 0.0) {
    let tt = clamp(p.y / CROWN.y, 0.0, 1.0);
    p = vec3f(p.x - CROWN.x * tt * tt * burnt * select(1.0, 0.0, straight), p.y * mix(1.0, 0.10, burnt), p.z);
  }
  // (a pine's boughs come down to head height: one that the eye is right under or inside draws its boughs in, so that
  // the forest, thick as it is now, does not fill the picture with a single tree)
  if (pine && kind == 1) { let open = smoothstep(2.5, 6.5, toCam); p = vec3f(p.x * open, p.y, p.z * open); }
  // (small plants shrink away over the last of their reach; trees and small plants alike as they are let go)
  p *= size * (1.0 - smoothstep(reach * 0.72, reach, toCam)) * shown;
  // each stands turned its own way
  let ang = own * 6.2832; let ca = cos(ang); let sa = sin(ang);
  p = vec3f(ca * p.x - sa * p.z, p.y, sa * p.x + ca * p.z);
  // lifted: where gravity is turned upward, everything that grows comes out of the ground and hangs at its own height
  let gr = textureSampleLevel(tGrav, sLin, uv, 0.0);
  // (only what has been pulled out hangs: where what is in the air hangs high, and the plant has come loose)
  // (a lift loosens small plants only: its mark goes no further than 0.45, and a tree stands until the mark is past a
  // half, which only heavy gravity brings it to)
  let felled = smoothstep(0.5, 1.0, flat);
  let hang = textureSampleLevel(tM, sLin, uv, 0.0).z * select(smoothstep(0.05, 0.5, flat), felled, kind <= 1) * (0.25 + 0.45 * fract(own * 7.3));
  let afloat = clamp(hang / 1.5, 0.0, 1.0);
  // flattened by heavy gravity, or pulled out by the lift and let fall: a palm lies the way it leaned, small plants lie flat
  if (flat > 0.01) {
    if (kind <= 1) {
      let fall = felled * (1.0 - 0.75 * afloat) * 1.42; let cf = cos(fall); let sf = sin(fall);
      let along = ca * p.x + sa * p.z; let across = -sa * p.x + ca * p.z;
      let a2 = along * cf + p.y * sf; let y2 = max(p.y * cf - along * sf, 0.05 * a.x) * (1.0 - 0.5 * felled * a.x);
      p = vec3f(ca * a2 - sa * across, y2, sa * a2 + ca * across);
    } else { p = vec3f(p.x * (1.0 + 0.6 * flat), p.y * (1.0 - 0.9 * flat), p.z * (1.0 + 0.6 * flat)); }
  }
  var n = vec3f(ca * n0.x - sa * n0.z, n0.y, sa * n0.x + ca * n0.z);

  // ---- the wind: a steady lean that cannot go past flat, and a flutter that quickens with it
  let sp = length(wnd);
  let t = F.cam.w;
  // (a flutter at its own steady pace, stronger as the wind rises: a pace that grew with the wind would, over the
  // minutes of a game, set each crown shaking at a rate of its own)
  let flutter = sin(t * (1.3 + own * 1.1) + own * 50.0 + dot(base, vec2f(0.031, 0.047))) * 0.6 + sin(t * 3.6 + own * 81.0) * 0.4 * (0.5 + 0.5 * smoothstep(2.0, 12.0, sp));
  var limp = 0.5;                                         // metres the tip can be pushed over
  if (straight) { limp = select(1.3, 0.6, kind == 0) * size; } else if (part == 8) { limp = 0.12 * size; } else if (kind == 0) { limp = 1.1 * size; } else if (kind == 1) { limp = 2.4 * size; } else if (kind == 2) { limp = 0.5 * size; } else { limp = 0.42 * size; }
  let lean = limp * (1.0 - exp(-sp * select(0.05, 0.10, kind >= 2))) * (1.0 + 0.30 * flutter) * a.x * a.x;
  let dirW = wnd / max(sp, 0.01);
  p = vec3f(p.x + dirW.x * lean, p.y - lean * lean / max(2.0 * limp, 0.2) * a.x, p.z + dirW.y * lean);
  if (kind == 1) { p.y += sin(t * 2.6 + own * 31.0 + tone * 20.0) * 0.03 * (0.3 + sp * 0.12) * a.x * size; }
  // gravity changed by a power: made lighter they float up, heavier they sag, and a sideways pull drags them over
  let give = limp * a.x * a.x;
  p = vec3f(p.x + gr.y * 0.05 * give, max(p.y + clamp(1.0 - gr.x, -3.0, 2.5) * 0.35 * give, 0.02 * a.x), p.z + gr.w * 0.05 * give);

  var world = vec3f(base.x + p.x + sin(F.cam.w * 0.8 + own * 30.0) * 0.25 * afloat, h + p.y + hang, base.y + p.z + cos(F.cam.w * 0.7 + own * 17.0) * 0.25 * afloat);
  // torn out by a black hole: it is drawn toward the hole, thinning as it goes, and does not come back
  if (taken > 0.0) {
    let k = taken * taken;
    world = mix(world, mix(vec3f(base.x, h, base.y), F.hole.xyz, step(0.001, F.hole.w)), k);
    world = mix(world, vec3f(base.x, h, base.y), step(F.hole.w, 0.001) * step(0.999, taken));
    if (taken >= 0.999) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  }
  o.pos = F.viewProj * vec4f(world, 1.0);

  // ---- colour
  var c = vec3f(0.5);
  let foot = 0.55 + 0.45 * a.x;                           // darker low down, where less light gets in
  if (pine) {
    if (kind == 0) { c = mix(vec3f(0.16, 0.11, 0.08), vec3f(0.28, 0.20, 0.14), tone); }
    else {
      // dark needles, and snow lying on the boughs where it is cold (most at their tips and on their upper sides)
      c = mix(mix(vec3f(0.035, 0.085, 0.045), vec3f(0.08, 0.15, 0.07), tone), vec3f(0.30, 0.20, 0.10), 1.0 - alive) * (0.8 + 0.3 * own);
      c = mix(c, vec3f(0.88, 0.91, 0.96), smoothstep(0.86, 1.08, tone + n0.y * 0.2) * (1.0 - smoothstep(-3.0, 1.0, S.y)) * alive * 0.8);
    }
  }
  else if (thorn) {
    if (kind == 0) { c = mix(vec3f(0.20, 0.15, 0.11), vec3f(0.36, 0.28, 0.20), tone); }
    // (a thorn tree's crown: olive and grey-green, paler on top)
    else { c = mix(mix(vec3f(0.10, 0.16, 0.05), vec3f(0.26, 0.31, 0.11), tone), vec3f(0.34, 0.25, 0.12), 1.0 - alive) * (0.8 + 0.3 * own) * (0.75 + 0.35 * clamp(n0.y, 0.0, 1.0)); }
  }
  else if (kind == 0) { c = mix(vec3f(0.30, 0.20, 0.13), vec3f(0.47, 0.35, 0.24), tone); }
  else if (kind == 1) { c = mix(mix(vec3f(0.07, 0.17, 0.045), vec3f(0.19, 0.27, 0.06), tone * tone), vec3f(0.36, 0.26, 0.12), 1.0 - alive) * (0.7 + 0.3 * a.x) * (0.85 + 0.3 * own); }
  else if (part == 8) { c = mix(vec3f(0.16, 0.30, 0.20), vec3f(0.34, 0.47, 0.30), tone) * (0.7 + 0.3 * a.x + 0.25 * foot) * (0.85 + 0.3 * own); }        // an aloe: blue-green
  else if (part == 9) {
    // a juniper: dark, and snow lies on it where it is cold
    c = mix(vec3f(0.04, 0.09, 0.05), vec3f(0.10, 0.17, 0.08), tone) * (0.8 + 0.3 * own) * foot;
    c = mix(c, vec3f(0.88, 0.91, 0.96), smoothstep(0.80, 1.05, tone + n0.y * 0.25) * (1.0 - smoothstep(-3.0, 1.0, S.y)) * alive * 0.85);
  }
  else if (kind == 2) { c = mix(mix(vec3f(0.34, 0.27, 0.16), vec3f(0.50, 0.43, 0.25), tone), vec3f(0.22, 0.32, 0.10), P.a * 0.6) * foot; }
  else { c = mix(vec3f(0.60, 0.50, 0.22), vec3f(0.20, 0.38, 0.08), clamp(P.a * 1.15, 0.0, 1.0)) * (0.78 + 0.44 * tone) * foot; }
  c = mix(c, vec3f(0.035, 0.03, 0.028), clamp(X.x * 1.3, 0.0, 1.0) * select(1.0, 1.0 - 0.6 * a.x * alive, kind == 1));
  c *= 1.0 - 0.3 * clamp(S.x, 0.0, 1.0) * f32(kind >= 2);

  // ---- light: the sun (leaves let it through), the sky, the land's shadow
  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  let view = normalize(F.cam.xyz - world);
  var nl = dot(n, sunDir);
  if (kind >= 1) { nl = abs(nl) * 0.7 + 0.3; } else { nl = clamp(nl * 0.8 + 0.2, 0.0, 1.0); }
  var lit = 1.0 - smoothstep(0.0, 1.4, Sh.x - world.y);
  if (kind >= 2) { lit *= 1.0 - 0.5 * smoothstep(0.0, 1.5, Sh.w - world.y); }          // in the shade of the palms
  let through = pow(max(dot(-view, sunDir), 0.0), 3.0) * 0.7 * f32(kind >= 1);
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * n.y);
  var col = c * (sunC * (nl + through) * lit + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10);
  col += vec3f(3.2, 1.0, 0.18) * clamp(S.w, 0.0, 1.5) * (0.25 + 0.75 * a.x);          // on fire
  o.color = airBetween(col, world, view, distance(F.cam.xyz, world));
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f { return vec4f(v.color, 1.0); }
`;

// ---- Far groves: the silhouettes of forests far off.
// Past where trees are drawn one by one, the ground paints a forest's crowns (wgsl/painted.js), but paint cannot rise
// over the skyline or a ridge. So along the edges of the world's forests, on ridges, and here and there inside them,
// a card stands: three tree tops side by side (pointed for pines, rounded for broad-leaved trees, tufts on stalks for
// palms), turned to face the eye, the colour of the crowns painted under it. They are placed once, from the coarse
// world, in world metres (so they stay put as the window moves). Inside the window they show only where the trees
// themselves have been let go, and only as long as the live canopy there stands (a burnt wood loses them).
// Instance: world x, z; the height of the ground there (coarse; the card reaches below it); canopy 0..1 + 2 x (0 edge,
// 1 ridge, 2 inside).
const GROVE_CHUNK = 3072;
function buildGroves(coarse, least = 0.3) {
  const n = coarse.n, cell = coarse.size / n, data = coarse.data, f = new Float32Array(data.buffer, data.byteOffset, data.length);
  const can = k => (data[k * 4 + 2] >>> 24) / 255;
  const hash = (i, j, s) => { let h = (i * 374761393 + j * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const per = Math.ceil(coarse.size / GROVE_CHUNK), buckets = new Map();
  for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) {
    const k = j * n + i, c = can(k);
    if (c < least) continue;
    const mn = Math.min(can(k - 1), can(k + 1), can(k - n), can(k + n)) / least * 0.3;
    const h = f[k * 4], hm = (f[(k - 2) * 4] + f[(k + 2) * 4] + f[(k - 2 * n) * 4] + f[(k + 2 * n) * 4]) / 4;
    // (the edges of a wood and its ridges carry its outline; inside, one card in three for the grain of its top)
    const what = mn < 0.15 ? 0 : h - hm > 2.0 ? 1 : 2;
    if (what === 2 && hash(i, j, 3) > 0.34) continue;
    const x = (i + 0.2 + 0.6 * hash(i, j, 1)) * cell, z = (j + 0.2 + 0.6 * hash(i, j, 2)) * cell;
    const b = Math.floor(z / GROVE_CHUNK) * per + Math.floor(x / GROVE_CHUNK);
    let a = buckets.get(b); if (!a) { a = []; buckets.set(b, a); }
    a.push(x, z, coarseHeightAt(coarse, x, z), Math.min(c, 0.999) + 2 * what);
  }
  const all = [], chunks = [];
  for (const [b, a] of [...buckets.entries()].sort((p, q) => p[0] - q[0])) {
    chunks.push(all.length / 4, a.length / 4, ((b % per) + 0.5) * GROVE_CHUNK, (Math.floor(b / per) + 0.5) * GROVE_CHUNK);
    for (const v of a) all.push(v);
  }
  return { data: new Float32Array(all), chunks };
}
function coarseHeightAt(cw, x, z) {
  const n = cw.n, c = cw.size / n, f = cw.f || (cw.f = new Float32Array(cw.data.buffer, cw.data.byteOffset, cw.data.length));
  let fx = x / c - 0.5, fz = z / c - 0.5;
  fx = Math.max(0, Math.min(n - 1.001, fx)); fz = Math.max(0, Math.min(n - 1.001, fz));
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * n + i) * 4;
  const a = f[k], b = f[k + 4], cc = f[k + n * 4], d = f[k + n * 4 + 4];
  return a + (b - a) * u + (cc - a + (d - cc - b + a) * u) * v;
}
// The card: 4 feet (0-3) and three crowns of a left shoulder, a top and a right shoulder (4 + 3c ...). 9 triangles.
const GROVE_INDEX = [];
for (let c = 0; c < 3; c++) { const ls = 4 + 3 * c, p = ls + 1, rs = ls + 2; GROVE_INDEX.push(c, c + 1, rs, c, rs, ls, ls, rs, p); }

export const GROVES = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tSh : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
${FIELD_READ}
${SKY}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f }
fn gHash(i : u32) -> vec4f {
  var h = i * 747796405u + 2891336453u; h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; h = (h >> 22u) ^ h;
  return unpack4x8unorm(h);
}
@vertex fn vs(@builtin(vertex_index) vi : u32, @location(0) inst : vec4f) -> VOut {
  var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
  let base = inst.xy - F.world.xy;                       // in the window's metres
  let style = F.crown.w;
  if (style < 0.5) { return o; }
  let canopy = fract(inst.w);
  let hs = gHash(u32(inst.x * 7.0) * 92821u + u32(inst.y * 7.0));
  var tall = 11.0; if (style > 2.5) { tall = 10.0; } else if (style > 1.5) { tall = 8.0; }
  tall *= 0.85 + 0.35 * hs.x;
  // (first what costs nothing to know, so that most cards, too near, too far or looked down on, are let go at once)
  let o0 = max(max(-base.x, base.x - F.map.x), max(-base.y, base.y - F.map.x));
  let inside = o0 < -48.0;
  let toEye0 = F.cam.xyz - vec3f(base.x, inst.z, base.y);
  let dist0 = length(toEye0);
  // (where the trees themselves are drawn, the card is not: it grows in as they are let go, at the same size on the
  // screen that a tree is let go at)
  // (and as much sooner as the governor lets the trees go: F.fine.w, 1 or more)
  let letgo = select(1.0, 1.0 - smoothstep(3.0, 6.0, 7.0 / max(dist0 * F.misc.w * max(F.fine.w, 1.0), 1e-4)), inside);
  // (looked down on from high, the painted crowns are the forest; a card would stand on edge)
  let steep = 1.0 - smoothstep(0.7, 0.92, toEye0.y / dist0);
  // (a little taller the further off: a wood kilometres away is a line of a pixel or two, and lost)
  tall *= 1.0 + 0.5 * smoothstep(1500.0, 6000.0, dist0);
  // (too small to see: not drawn at all)
  let px = tall / max(dist0 * F.misc.w, 1e-4);
  // (and as far as the governor lets the groves reach, F.camUp.w m: over the last of it they sink into the ground)
  let reachK = 1.0 - smoothstep(0.85 * F.camUp.w, F.camUp.w, length(base - F.cam.xz));
  var k = letgo * steep * reachK * smoothstep(0.6, 1.4, px) * mix(0.75, 1.0, smoothstep(0.3, 0.7, canopy));
  if (k <= 0.01) { return o; }
  // the ground: inside the window its own, beyond the coarse world's; and inside, only while the wood stands
  var ground = inst.z;
  if (inside) {
    ground = fieldBilinear(tH, base).r;
    k *= smoothstep(0.08, 0.35, textureSampleLevel(tX, sLin, base / F.map.x, 0.0).y);
    if (k <= 0.01) { return o; }
  }
  let toEye = F.cam.xyz - vec3f(base.x, ground, base.y);
  // the card's own shape
  var u = 0.0; var y = 0.0; var nx = 0.0; var ny = 1.0; var shade = 1.0;
  let width = 21.0 * (0.95 + 0.4 * hs.y) * mix(0.8, 1.15, canopy);
  if (vi < 4u) {
    u = f32(vi) / 3.0 - 0.5; y = -0.45;
    if (style > 2.5) { u *= 0.45; }                         // (palms: slender stems under their tufts)
    shade = 0.35;
  } else {
    let c = (vi - 4u) / 3u; let part = (vi - 4u) % 3u;
    let hc = gHash(u32(hs.z * 65535.0) + c * 7u + 1u);
    let mid = (f32(c) + 0.5) / 3.0 - 0.5 + (hc.x - 0.5) * 0.12;
    let peak = 0.72 + 0.38 * hc.y;
    var shoulder = 0.28 + 0.12 * hc.z;                       // pines: tall cones
    var hw = 0.5 / 3.0;
    if (style > 2.5) { shoulder = 0.62 + 0.1 * hc.z; hw *= 0.9; } else if (style > 1.5) { shoulder = 0.5 + 0.12 * hc.z; }
    if (part == 1u) { u = mid; y = peak; nx = (hc.w - 0.5) * 0.4; }
    else { let sd = select(1.0, -1.0, part == 0u); u = mid + sd * hw * (0.9 + 0.2 * hc.w); y = shoulder * peak; nx = sd * 0.8; ny = 0.6; shade = 0.8; }
  }
  // facing the eye, on its own spot
  let fwd = normalize(vec2f(toEye.x, toEye.z) + vec2f(1e-4, 0.0)); let right = vec2f(-fwd.y, fwd.x);
  let world = vec3f(base.x + right.x * u * width, ground + y * tall * k, base.y + right.y * u * width);
  o.pos = F.viewProj * vec4f(world, 1.0);
  // colour: the crowns' as painted, the sunny side lit, the shaded side and the feet dark; snow on cold pines' tops
  let n = normalize(vec3f(right.x * nx, ny, right.y * nx) + vec3f(fwd.x, 0.0, fwd.y) * 0.35);
  var leaf = F.crown.rgb * (0.80 + 0.40 * hs.w) * shade;
  if (style > 1.5 && style < 2.5) { leaf *= mix(vec3f(1.12, 1.06, 0.82), vec3f(0.88, 1.0, 1.10), hs.z); }
  var cold = 0.0;
  if (inside) { cold = 1.0 - smoothstep(-3.0, 1.0, textureSampleLevel(tS, sLin, base / F.map.x, 0.0).y); }
  else { cold = step(0.5, F.farMat.y) * 0.6; }
  leaf = mix(leaf, vec3f(0.80, 0.84, 0.90), cold * step(style, 1.5) * step(0.5, y) * 0.35);
  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  var lit = 1.0;
  if (inside) { lit = 1.0 - smoothstep(0.0, 1.4, textureSampleLevel(tSh, sLin, base / F.map.x, 0.0).x - world.y); }
  let nl = max(dot(n, sunDir), 0.0) * 0.8 + 0.2;
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * n.y);
  let col = leaf * (sunC * nl * lit + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10);
  let view = normalize(F.cam.xyz - world);
  o.color = airBetween(col, world, view, distance(F.cam.xyz, world));
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f { return vec4f(v.color, 1.0); }
`;

export class Plants {
  constructor(engine) { this.engine = engine; this.kinds = []; this.count = 0; this.draws = 0; this.tris = 0; this.groves = null; }

  // The far groves (see above): built once from the coarse world, drawn chunk by chunk.
  async loadGroves(map, hdrFormat, depthState) {
    const W = map.world; if (!W || !W.coarse) return;
    const { device, sim, lFrame, sLin } = this.engine;
    // (palms stand thin round their water: the coarse world's canopy there is a fifth or less)
    const g = buildGroves({ n: W.coarse.n, size: W.size, data: W.coarse.data }, this.engine.farView && this.engine.farView[3] > 2.5 ? 0.12 : 0.3);
    if (!g.data.length) return;
    const inst = device.createBuffer({ label: 'far groves', size: g.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(inst, 0, g.data);
    const ix = new Uint16Array(GROVE_INDEX.length + (GROVE_INDEX.length & 1)); ix.set(GROVE_INDEX);
    const ib = device.createBuffer({ label: 'far groves index', size: ix.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(ib, 0, ix);
    const lay = layout(device, 'far groves', [L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v'), L.tex(2, 'v'), L.tex(3, 'v'), L.samp(4, 'v')]);
    const groups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) groups.push(bindGroup(device, `far groves ${k}.${c}`, lay,
      [sim.viewAt('H', c, k), sim.viewAt('S', c, k), sim.viewAt('X', c, k), sim.viewAt('Sh', c, k), sLin]));
    const pipeline = await renderPipeline(device, 'far groves', [lFrame, lay], GROVES, {
      buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
      targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' });
    this.groves = { inst, ib, groups, pipeline, chunks: g.chunks, count: g.data.length / 4 };
  }

  // The governor's reaches, eased: how far the far groves reach (m) and how soon the trees are let go (1 or more) move to
  // what it asks over about a second, so that a step of its knobs is seen as woods sinking away, not as a pop. Read by
  // the engine into the frame's uniforms (F.camUp.w, F.fine.w), and by drawGroves for which chunks to draw.
  // target: plantReach x groveReach (each 1 or less); letGo: the trees' let-go scale.
  glide(target, letGo, dt) {
    const R = 16000 * Math.min(1, target * 1.2), k = this.groveR ? Math.min(1, dt * 3) : 1;
    this.groveR = (this.groveR || R) + (R - (this.groveR || R)) * k;
    if (Math.abs(R - this.groveR) < 1) this.groveR = R;
    this.letGo = (this.letGo || letGo) + (letGo - (this.letGo || letGo)) * k;
    if (Math.abs(letGo - this.letGo) < 0.002) this.letGo = letGo;
  }

  // The far groves in reach and in view, contiguous chunks joined into one draw (cards are packed chunk by chunk).
  drawGroves(pass, cam, seen) {
    const G = this.groves; if (!G) return;
    const wp = this.engine.worldPos, half = GROVE_CHUNK / 2, ch = G.chunks, sim = this.engine.sim;
    // (as far as the air lets anything be seen, about, or nearer when the governor draws plants or groves less far; the
    // cards themselves give up where they are under a pixel, and sink away over the last of the reach)
    const far = (this.groveR || 16000) + half * 1.42;
    pass.setPipeline(G.pipeline); pass.setBindGroup(1, G.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, G.inst); pass.setIndexBuffer(G.ib, 'uint16');
    let draws = 0, n = 0, first = 0, count = 0;
    for (let i = 0; i < ch.length; i += 4) {
      const x = ch[i + 2] - wp[0], z = ch[i + 3] - wp[1], dx = x - cam.x, dz = z - cam.z;
      if (dx * dx + dz * dz > far * far) continue;
      if (!seen(x - half, z - half, half * 2)) continue;
      if (count && ch[i] === first + count) count += ch[i + 1];
      else { if (count) { pass.drawIndexed(GROVE_INDEX.length, count, 0, 0, first); draws++; } first = ch[i]; count = ch[i + 1]; }
      n += ch[i + 1];
    }
    if (count) { pass.drawIndexed(GROVE_INDEX.length, count, 0, 0, first); draws++; }
    this.draws += draws; this.tris += n * 9; this.groveDraws = draws; this.groveCards = n;
  }

  async load(map, hdrFormat, depthState) {
    const { device, sim, lFrame, sLin, paintTex } = this.engine;
    // the kind of tree whose crowns the ground paints from afar (the crown colour's w: 1 pines, 2 broad-leaved, 3 palms;
    // 0 where no trees grow is left as the engine set it)
    if (this.engine.farView && this.engine.farView[3] > 0.5) this.engine.farView[3] = CROWN_STYLE[map.meta.id] || 2;
    const pl = map.plants;
    if (!pl || !pl.data.length) return false;
    // one vertex buffer and one index buffer for all kinds
    const verts = [], idx = [];
    for (const k of pl.kinds) {
      const m = BUILD[k.name](); if (!m) continue;
      const kind = { name: k.name, chunks: k.chunks, firstIndex: idx.length, indexCount: m.idx.length, baseVertex: verts.length / 8, reach: REACH[k.name], far: null };
      this.kinds.push(kind);
      for (const x of m.v) verts.push(x); for (const i of m.idx) idx.push(i);
      if (FAR[k.name]) {
        const f = FAR[k.name].build();
        kind.far = { firstIndex: idx.length, indexCount: f.idx.length, baseVertex: verts.length / 8, beyond: FAR[k.name].beyond };
        for (const x of f.v) verts.push(x); for (const i of f.idx) idx.push(i);
      }
    }
    const vb = new Float32Array(verts), ib = new Uint16Array(idx.length + (idx.length & 1)); ib.set(idx);
    this.vb = device.createBuffer({ label: 'plants', size: vb.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.vb, 0, vb);
    this.ib = device.createBuffer({ label: 'plants index', size: ib.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.ib, 0, ib);
    this.inst = device.createBuffer({ label: 'plants places', size: pl.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.inst, 0, pl.data);
    this.count = pl.data.length / 4; this.half = pl.chunk / 2; this._chunkSizes(pl.data);
    this.layout = layout(device, 'plants', [L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v'), L.tex(2, 'v'), L.tex(3, 'v'), L.tex(4, 'v'), L.samp(5, 'v'), L.tex(6, 'v'), L.tex(7, 'v'), L.tex(8, 'v'), L.tex(9, 'v')]);
    this.groups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.groups.push(bindGroup(device, `plants ${k}.${c}`, this.layout,
      [sim.viewAt('H', c, k), sim.viewAt('S', c, k), sim.viewAt('X', c, k), sim.viewAt('wind', c, k), sim.viewAt('Sh', c, k), sLin, paintTex.view, sim.viewAt('grav', c, k), sim.viewAt('E', c, k), sim.viewAt('M', c, k)]));
    this.pipeline = await renderPipeline(device, 'plants', [lFrame, this.layout], PLANTS, {
      buffers: [
        { arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] },
        { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }] }],
      targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' });
    await this.loadGroves(map, hdrFormat, depthState);
    return true;
  }

  // The window has moved: its plants are new (pl: as map.plants). The places are written again (into a bigger
  // buffer when they no longer fit), and each kind takes its new chunks.
  reload(pl) {
    if (!this.pipeline || !pl) return;
    const { device } = this.engine;
    if (pl.data.byteLength > this.inst.size) {
      this.inst.destroy();
      this.inst = device.createBuffer({ label: 'plants places', size: Math.ceil(pl.data.byteLength * 1.25 / 16) * 16, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    }
    if (pl.data.byteLength) device.queue.writeBuffer(this.inst, 0, pl.data);
    this.count = pl.data.length / 4;
    for (const k of this.kinds) { const nk = pl.kinds.find(q => q.name === k.name); k.chunks = nk ? nk.chunks : new Float32Array(0); }
    this._chunkSizes(pl.data);
  }

  // The biggest plant in each chunk of each kind (for letting a whole chunk of trees go at once)
  _chunkSizes(data) {
    for (const k of this.kinds) {
      const ch = k.chunks, big = k.big = new Float32Array(ch.length / 4);
      if (k.reach <= 1000) continue;
      for (let c = 0; c < big.length; c++) {
        let m = 0; const a = ch[c * 4], e = a + ch[c * 4 + 1];
        for (let i = a; i < e; i++) m = Math.max(m, data[i * 4 + 2]);
        big[c] = m;
      }
    }
  }

  // Draws the chunks that are near enough and in view, contiguous chunks of one kind and mesh joined into one draw
  // (each kind's chunks lie one after another in the places). `seen(x0, z0, size)` says whether a square of the map is
  // in view. scale: how far small plants are drawn (1 = full); above: the eye's height over the ground; parts: the
  // engine's switches (trees, groves: false leaves them out; for measuring).
  draw(pass, cam, seen, scale = 1, above = 0, parts = null) {
    if (!this.pipeline) return;
    const sim = this.engine.sim, half = this.half, u = this.engine.frameUBO.data;
    const noTrees = parts && parts.trees === false;
    // (a tree is let go where it is under 2.5 pixels across times the let-go scale, 7 x its size: see the vertex shader;
    // a chunk whose biggest tree is let go even at the chunk's nearest corner is not drawn at all)
    const letGo = 7 / (2.5 * Math.max(u[75] * Math.max(u[87], 1), 1e-9));
    pass.setPipeline(this.pipeline); pass.setBindGroup(1, this.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, this.vb); pass.setVertexBuffer(1, this.inst); pass.setIndexBuffer(this.ib, 'uint16');
    let draws = 0, tris = 0;
    for (const k of this.kinds) {
      const tree = k.reach > 1000; if (tree && noTrees) continue;
      const ch = k.chunks, far = k.reach * (tree ? 1 : scale) + half * 1.42, big = k.big;
      let run = null, first = 0, count = 0;
      for (let i = 0, c = 0; i < ch.length; i += 4, c++) {
        const dx = ch[i + 2] - cam.x, dz = ch[i + 3] - cam.z, d2 = dx * dx + dz * dz;
        // (height counts too: from high up the small plants below are far away)
        if (d2 + (tree ? 0 : above * above) > far * far) continue;
        if (tree && big) { const g = big[c] * letGo + half * 1.42; if (d2 > g * g) continue; }
        if (!seen(ch[i + 2] - half, ch[i + 3] - half, half * 2)) continue;
        const m = k.far && d2 > k.far.beyond * k.far.beyond ? k.far : k;
        if (count && m === run && ch[i] === first + count) count += ch[i + 1];
        else {
          if (count) { pass.drawIndexed(run.indexCount, count, run.firstIndex, run.baseVertex, first); draws++; }
          run = m; first = ch[i]; count = ch[i + 1];
        }
        tris += m.indexCount / 3 * ch[i + 1];
      }
      if (count) { pass.drawIndexed(run.indexCount, count, run.firstIndex, run.baseVertex, first); draws++; }
    }
    this.draws = draws; this.tris = tris;
    if (!(parts && parts.groves === false)) this.drawGroves(pass, cam, seen);
  }

  destroy() { this.vb?.destroy(); this.ib?.destroy(); this.inst?.destroy(); this.groves?.inst.destroy(); this.groves?.ib.destroy(); }
}
