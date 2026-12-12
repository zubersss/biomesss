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
import { EV, E_CUT, E_THING, K_LEVEL, F_PENDING, endsOf, eventHits, eventPlane,
  V_TYPE, V_KIND, V_X0, V_Z0, V_X1, V_Z1, V_HALF, V_Y, V_REACH, V_DELAY, V_A1, V_FLAGS } from '../game/sword.js';

const CROWN = [0.9, 8.2, 0];           // where a palm's fronds spring from, for a palm of size 1

const jit = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
// 10 floats/vert (40 B): pos(3), nrm(3), wind, part+tone, cardU (-1 = opaque solid, 0..1 = cutout base->tip), cardV (0..1 across)
function meshBuilder() {
  const v = [], idx = [];
  return {
    v, idx,
    vert(x, y, z, nx, ny, nz, wind, part, u = -1, vv = 0) { const l = Math.hypot(nx, ny, nz) || 1; v.push(x, y, z, nx / l, ny / l, nz / l, wind, part, u, vv); return v.length / 10 - 1; },
    tri(a, b, c) { idx.push(a, b, c); },
    quad(a, b, c, d) { idx.push(a, b, c, a, c, d); },
  };
}
// SpeedTree / UE5 cupped 3D alpha-cutout branch spray card (7 verts, 6 tris): arched in length & cupped across width
// so it NEVER reads as a flat paper plane from ground, side, or overhead; smooth transferred crown normals eliminate
// flat card seams! `flipV` mirrors cardV for natural organic variety across neighboring branches.
function branchCard(m, root, dir, width, len, droop, cup, crownC, crownR, part, wind0, wind1, roll = 0, flipV = false, upBias = 0.18) {
  let dl = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const fx = dir[0] / dl, fy = dir[1] / dl, fz = dir[2] / dl;
  let sx = -fz, sy = 0, sz = fx;
  let sl = Math.hypot(sx, sz);
  if (sl < 1e-4) { sx = 1; sy = 0; sz = 0; sl = 1; }
  sx /= sl; sz /= sl;
  let ux = sy * fz - sz * fy, uy = sz * fx - sx * fz, uz = sx * fy - sy * fx;
  if (roll) {
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const nsx = sx * cr + ux * sr, nsy = sy * cr + uy * sr, nsz = sz * cr + uz * sr;
    const nux = ux * cr - sx * sr, nuy = uy * cr - sy * sr, nuz = uz * cr - sz * sr;
    sx = nsx; sy = nsy; sz = nsz; ux = nux; uy = nuy; uz = nuz;
  }
  const v0 = flipV ? 1 : 0, v1 = flipV ? 0 : 1, hw = width * 0.5;
  const cn = (px, py, pz) => {
    const dx = (px - crownC[0]) / crownR[0], dy = (py - crownC[1]) / crownR[1], dz = (pz - crownC[2]) / crownR[2];
    const cl = Math.hypot(dx, dy, dz) || 1;
    // SpeedTree normal transfer: 74% smooth dome/cone crown normal + 26% branch arch normal -> ZERO flat card seams!
    return [dx / cl * 0.74 + ux * 0.26, dy / cl * 0.74 + uy * 0.26 + upBias, dz / cl * 0.74 + uz * 0.26];
  };
  const pt = (u, sNorm, archK, cupK, w) => {
    const aOff = (archK * 4 * u * (1 - u) - droop * u * u) * len;
    const cOff = cupK * cup * hw;
    const px = root[0] + fx * (u * len) + sx * (sNorm * hw) + ux * (aOff + cOff);
    const py = root[1] + fy * (u * len) + sy * (sNorm * hw) + uy * (aOff + cOff);
    const pz = root[2] + fz * (u * len) + sz * (sNorm * hw) + uz * (aOff + cOff);
    const n = cn(px, py, pz);
    const vv = v0 + (v1 - v0) * (sNorm * 0.5 + 0.5);
    return m.vert(px, py, pz, n[0], n[1], n[2], w, part, u, vv);
  };
  const wm = wind0 + (wind1 - wind0) * 0.52;
  const bL = pt(0.0, -0.78, 0.08, -0.32, wind0);
  const bR = pt(0.0,  0.78, 0.08, -0.32, wind0);
  const mL = pt(0.52, -1.0, 0.14, -0.40, wm);
  const mM = pt(0.52,  0.0, 0.14,  0.44, wm);
  const mR = pt(0.52,  1.0, 0.14, -0.40, wm);
  const tL = pt(1.0, -0.82, 0.04, -0.34, wind1);
  const tR = pt(1.0,  0.82, 0.04, -0.34, wind1);
  m.tri(bL, bR, mM); m.tri(bL, mM, mL); m.tri(bR, mR, mM);
  m.tri(mL, mM, tL); m.tri(mM, mR, tR); m.tri(mM, tR, tL);
}
// Builds a lush volumetric SpeedTree foliage shell of horizontally-arched & domed cupped bough clusters wrapping a
// limb lobe `c` (designed for horizontal leafy branch sprays — zero spiky mini-tree silhouette artifacts!).
function speedCluster(m, c, rx, ry, count, crownC, crownR, part, wind, salt) {
  for (let i = 0; i < count; i++) {
    const az = i * 2.39996 + salt * 1.7 + 0.24 * jit(salt + i, 1);
    const ca = Math.cos(az), sa = Math.sin(az);
    const layer = i % 3; // 0: outer overhanging horizontal bough, 1: mid-dome arched bough, 2: upper crown cap bough
    const pitch = layer === 0 ? -0.06 + 0.18 * jit(i, salt + 2) : layer === 1 ? 0.22 + 0.18 * jit(i, salt + 3) : 0.46 + 0.18 * jit(i, salt + 4);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const rOff = (layer === 2 ? 0.16 : 0.30) * (0.75 + 0.40 * Math.abs(jit(i, salt + 5)));
    const root = [c[0] - ca * rx * rOff, c[1] + (layer === 2 ? 0.18 : layer === 0 ? -0.18 : 0.02) * ry, c[2] - sa * rx * rOff];
    const len = rx * (layer === 2 ? 1.18 : 1.38) * (0.88 + 0.24 * Math.abs(jit(i, salt + 6)));
    const w = rx * (layer === 2 ? 1.18 : 1.28) * (0.88 + 0.22 * Math.abs(jit(i, salt + 7)));
    const roll = (layer === 1 ? (i % 2 ? 0.38 : -0.38) : 0.26 * jit(i, salt + 8));
    const tone = part + 0.22 + 0.72 * ((i * 0.37 + salt * 0.19) % 1);
    branchCard(m, root, [ca * cp, sp, sa * cp], w, len, layer === 0 ? 0.24 : 0.14, 0.34, crownC, crownR, tone, wind * 0.70, wind, roll, (i & 1) === 1, 0.20);
  }
}
// Sculpted, deeply-scalloped drooping conifer tier core (opaque u=-1 -> enables Adreno 740 Early-Z depth rejection
// behind pine crowns while providing 100% solid dark evergreen heart & crisp snow-catching upper bough slopes!).
function pineTierCore(m, yBot, yTop, rBot, rTop, seg, part, wind0, wind1, salt) {
  const topI = m.v.length / 10;
  for (let i = 0; i < seg; i++) {
    const a = (i + 0.5) / seg * Math.PI * 2 + salt * 0.7;
    const k = 1 + 0.14 * jit(salt + i, 11);
    m.vert(Math.cos(a) * rTop * k, yTop, Math.sin(a) * rTop * k, Math.cos(a) * 0.45, 0.88, Math.sin(a) * 0.45, wind1, part + 0.62 + 0.24 * ((i * 0.31) % 1));
  }
  const midI = m.v.length / 10;
  for (let i = 0; i < seg; i++) {
    const a = i / seg * Math.PI * 2 + salt * 0.7;
    const lobe = (i & 1) ? 1.16 : 0.76; // alternating jagged conifer bough tips vs deep shadowed notches!
    const k = lobe * (0.94 + 0.16 * jit(salt + i, 13));
    const sag = (i & 1) ? -0.26 * Math.min(rBot, 1.8) : 0.08;
    const nx = Math.cos(a), nz = Math.sin(a);
    m.vert(nx * rBot * k, yBot + sag, nz * rBot * k, nx * 0.62, 0.72, nz * 0.62, wind0, part + 0.46 + 0.36 * ((i & 1) ? 0.9 : 0.25));
  }
  // Underside dark shaded collar (faces down/out so undersides stay deep forest pine-green even in heavy snow!)
  const botC = m.vert(0, yBot + (yTop - yBot) * 0.18, 0, 0, -1, 0, wind0 * 0.65, part + 0.08);
  for (let i = 0; i < seg; i++) {
    const ni = (i + 1) % seg;
    m.quad(topI + i, midI + i, midI + ni, topI + ni);
    m.tri(botC, midI + ni, midI + i);
  }
}

// A date palm (part 0 its trunk, 1 its fronds). Its crown is laid out once, here, and shared by its mesh near and far
// and its shape from afar (TREE_FAR), so that a palm keeps its outline as it hands over: some 18 green fronds round a
// spiral (each the golden angle on from the last), the youngest standing up from the heart, the oldest arching out
// and down, and under them a skirt of dead ones hanging straw-brown against the trunk. Until build 1073 a palm had 11
// broad fronds in three even tiers on a thin trunk: from the second row on, it read as a ball on a stick.
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PALM_GREEN = 22, PALM_DEAD = 7;
const PALM_FRONDS = (() => {
  const f = [];
  for (let i = 0; i < PALM_GREEN; i++) {
    const age = Math.pow(i / (PALM_GREEN - 1), 0.75);
    f.push({ az: i * 2.39996 + 0.3, age, dead: false,
      pitch: 1.02 - 1.45 * age + 0.10 * jit(i, 1),              // how steeply it springs (up from level)
      droop: 0.45 + 1.05 * age + 0.15 * jit(i, 2),               // how much it bends down by its tip
      len: 3.4 + 1.8 * smooth01(0.0, 0.5, age) + 0.25 * jit(i, 3),
      half: 0.55 + 0.06 * jit(i, 4), y: 0.30 - 0.75 * age });   // its leaflets' reach either side; where it springs (m, from CROWN)
  }
  for (let i = 0; i < PALM_DEAD; i++) {
    f.push({ az: i / PALM_DEAD * Math.PI * 2 + 0.7 + 0.3 * jit(i, 5), age: 1, dead: true,
      pitch: -1.20 - 0.18 * jit(i, 6), droop: 0.12, len: 3.0 + 0.4 * jit(i, 7), half: 0.30, y: -0.55 - 0.15 * Math.abs(jit(i, 8)) });
  }
  return f;
})();
// a frond's rib: segs + 1 points, each with its pitch there
function frondPath(fr, segs) {
  const ca = Math.cos(fr.az), sa = Math.sin(fr.az), pts = [];
  let px = CROWN[0] + ca * 0.16, py = CROWN[1] + fr.y, pz = CROWN[2] + sa * 0.16, pitch = fr.pitch;
  for (let s = 0; s <= segs; s++) {
    pts.push([px, py, pz, pitch]);
    const u = (s + 0.5) / segs, step = fr.len / segs, cp = Math.cos(pitch);
    px += cp * ca * step; py += Math.sin(pitch) * step; pz += cp * sa * step;
    pitch -= fr.droop / segs * (0.4 + 1.2 * u);
  }
  return pts;
}
// how far either side of the rib its leaflets reach, along it (u 0..1): a bare stalk with spines, full, then narrowing
const frondHalf = (fr, u) => fr.half * (0.08 + 0.92 * smooth01(0.04, 0.24, u)) * (1 - 0.88 * Math.pow(u, 1.7));
// (the trunk's path and girth: leaning out to CROWN, flared at the foot, thicker again under the crown where the old
// fronds' bases still clasp it)
const palmAt = t => [CROWN[0] * t * t, CROWN[1] * t, 0];
const palmR = t => 0.27 - 0.05 * t + 0.20 * Math.pow(Math.max(0, 1 - t * 7), 2) + 0.06 * smooth01(0.84, 1.0, t);
// (Far: the same crown with fewer fronds, each of a few segments, on a four-sided trunk, no roots or dates.)
function palm(far = false) {
  const m = meshBuilder();
  const ts = far ? [0, 0.5, 1.02] : [0, 0.03, 0.08, 0.17, 0.32, 0.5, 0.68, 0.84, 0.94, 1.03];
  const sides = far ? 4 : 10;
  ts.forEach((t, j) => {
    const c = palmAt(Math.min(t, 1)), r = t > 1 ? 0.2 : palmR(t), y = t > 1 ? CROWN[1] * t : c[1];
    for (let i = 0; i < sides; i++) {
      const a = (i + 0.5 * (j & 1)) / sides * Math.PI * 2;
      m.vert(c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r, Math.cos(a), 0.15, Math.sin(a), Math.min(t, 1) ** 2 * 0.3, 0 + ((j & 1) ? 0.65 : 0.35));
    }
  });
  for (let j = 0; j < ts.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  // roots: five strands spreading down from the foot (under the ground until the tree is pulled out)
  for (let r = 0; r < (far ? 0 : 5); r++) {
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.16 + sx * 0.12, 0.12, sa * 0.16 + sz * 0.12, ca, 0.3, sa, 0, 0.1), b = m.vert(ca * 0.16 - sx * 0.12, 0.12, sa * 0.16 - sz * 0.12, ca, 0.3, sa, 0, 0.1);
    const c = m.vert(ca * 0.6, -0.55, sa * 0.6, ca, 0.3, sa, 0, 0.1), d = m.vert(ca * (1.0 + 0.2 * (r % 2)), -1.25 - 0.2 * (r % 3), sa * (1.0 + 0.2 * (r % 2)), ca, 0.3, sa, 0, 0.1);
    m.tri(a, b, c); m.tri(a, c, d); m.tri(b, c, d);
  }
  m.trunk = m.idx.length;                                   // (the trunk and roots come first: a stump draws only them)
  // the fronds: each a feather that springs from the heart and arches out, its two halves folded down along the rib
  // (tone: under 0.06 a dead frond, straw; 0.06..0.1 dates; above, a green frond's own shade: see treeAlbedo)
  const list = far ? PALM_FAR : PALM_FRONDS.map((_, i) => i);
  for (const fi of list) {
    const fr = PALM_FRONDS[fi], segs = far ? (fr.dead ? 2 : 3) : (fr.dead ? 4 : 8);
    const ca = Math.cos(fr.az), sa = Math.sin(fr.az), sx = -sa, sz = ca;
    const tone = fr.dead ? 0.02 + 0.03 * ((fi * 0.37) % 1) : 0.12 + 0.87 * ((fi * 0.61 + 0.2) % 1);
    // (far too, each frond folded down along its rib: until build 1076 a far frond was a flat ribbon, gone to a thread
    // seen edge on, and a palm from 90 m out read as a few sticks)
    const pts = frondPath(fr, segs), first = m.v.length / 10, per = 3;
    const flipF = (fi & 1) === 1;
    pts.forEach(([px, py, pz, pitch], s) => {
      const u = s / segs, half = frondHalf(fr, u) * (far ? FAR_FROND_W : s & 1 ? 0.94 : 1.05), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const ux = -sp * ca, uy = cp, uz = -sp * sa;          // the rib's up here
      const fold = half * (fr.dead ? 0.7 : 0.45), w = (0.3 + 0.7 * u) * (fr.dead ? 0.45 : 1), part = 1 + tone * 0.99;
      const cu = far ? -1 : u;
      m.vert(px + sx * half - ux * fold, py - uy * fold, pz + sz * half - uz * fold, ux + sx * 0.5, uy, uz + sz * 0.5, w, part, cu, flipF ? 1 : 0);
      m.vert(px, py, pz, ux, uy, uz, w, part, cu, 0.5);
      m.vert(px - sx * half - ux * fold, py - uy * fold, pz - sz * half - uz * fold, ux - sx * 0.5, uy, uz - sz * 0.5, w, part, cu, flipF ? 0 : 1);
    });
    for (let s = 0; s < segs; s++) {
      const a = first + s * per;
      m.quad(a, a + 3, a + 4, a + 1); m.quad(a + 1, a + 4, a + 5, a + 2);
    }
  }
  // dates: a few bunches hanging under the crown on their stalks, amber-brown (near only)
  for (let k = 0; k < (far ? 0 : 3); k++) {
    const az = k * 2.1 + 1.1, ca = Math.cos(az), sa = Math.sin(az), cx = CROWN[0] + ca * 0.55, cz = CROWN[2] + sa * 0.55, y0 = CROWN[1] - 0.25;
    const r = 0.15, top = m.vert(cx, y0, cz, 0, 1, 0, 0.35, 1 + 0.08 * 0.99), mid = m.v.length / 10;
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + az; m.vert(cx + ca * 0.15 + Math.cos(a) * r, y0 - 0.35, cz + sa * 0.18 + Math.sin(a) * r, Math.cos(a), -0.2, Math.sin(a), 0.4, 1 + 0.08 * 0.99); }
    const bot = m.vert(cx + ca * 0.25, y0 - 0.8, cz + sa * 0.3, 0, -1, 0, 0.45, 1 + 0.08 * 0.99);
    for (let i = 0; i < 4; i++) { m.tri(top, mid + (i + 1) % 4, mid + i); m.tri(bot, mid + i, mid + (i + 1) % 4); }
  }
  return m;
}
// (the fronds a palm keeps far off: every other green one, oldest and youngest alike, and three of the dead)
const FAR_FROND_W = 1.2;            // (far, its fewer fronds each a little wider, so the crown is as full: the card's too)
const PALM_FAR = [...PALM_FRONDS.keys()].filter(i => PALM_FRONDS[i].dead ? (i - PALM_GREEN) % 2 === 0 : i % 3 !== 1);

// Wild bush / scrub: organic woody branching twigs + radiating SpeedTree alpha-cutout leafy branch sprays (Part 2).
function scrub() {
  const m = meshBuilder();
  const cC = [0, 0.48, 0], cR = [0.75, 0.55, 0.75];
  for (let b = 0; b < 5; b++) {
    const az = b * 1.2566 + 0.3 * (b % 2), el = 0.62 + 0.14 * (b % 3), len = 0.48 + 0.1 * (b % 2);
    limb(m, [0, 0.02, 0], [Math.cos(az) * Math.cos(el) * len, Math.sin(el) * len, Math.sin(az) * Math.cos(el) * len], 0.032, 2, 0.0, 0.35);
  }
  for (let b = 0; b < 8; b++) {
    const az = b * 2.39996 + 0.2, pitch = 0.25 + 0.42 * ((b * 3) % 4) / 3, len = 0.78 + 0.16 * (b % 3);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const tone = 2 + ((b * 0.29 + 0.11) % 0.94);
    branchCard(m, [Math.cos(az) * 0.06, 0.12 + 0.12 * (b % 3), Math.sin(az) * 0.06], [Math.cos(az) * cp, sp, Math.sin(az) * cp],
      0.72, len, 0.22, 0.28, cC, cR, tone, 0.12, 1.0, (b % 2 ? 0.35 : -0.35), (b & 1) === 1);
  }
  return m;
}

// (a blade's or a leaf's way round the plant, 0..1, kept in its tone: the shader works out from it which way is across
// the blade; and how far its edges' normals are tilted out across it, so that the shader knows how far across it a
// pixel is, and the blade is lit as a little rounded or folded)
const turn = az => ((az / (Math.PI * 2)) % 1 + 1) % 1;
const EDGE = 0.35;
function grass() {
  // a lush clump of curved arching blades fanning outward
  const m = meshBuilder();
  const blades = 13;
  for (let b = 0; b < blades; b++) {
    const az = b * 2.39996 + 0.3, out = 0.06 + ((b * 5) % 4) * 0.048, len = 0.22 + ((b * 3) % 5) * 0.06;
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx, w = 0.02 + ((b * 7) % 3) * 0.006, tone = 3 + turn(az) * 0.99;
    const bx = dx * (0.025 + ((b * 11) % 5) * 0.028), bz = dz * (0.025 + ((b * 11) % 5) * 0.028);
    const a = m.vert(bx - sx * w, 0, bz - sz * w, -dx * 0.3 - sx * EDGE, 0.9, -dz * 0.3 - sz * EDGE, 0, tone);
    const bb = m.vert(bx + sx * w, 0, bz + sz * w, -dx * 0.3 + sx * EDGE, 0.9, -dz * 0.3 + sz * EDGE, 0, tone);
    const e = m.vert(bx + dx * out * 0.9 - sx * w * 0.65, len * 0.56, bz + dz * out * 0.9 - sz * w * 0.65, -dx * 0.45 - sx * EDGE, 0.86, -dz * 0.45 - sz * EDGE, 0.52, tone);
    const f = m.vert(bx + dx * out * 0.9 + sx * w * 0.65, len * 0.56, bz + dz * out * 0.9 + sz * w * 0.65, -dx * 0.45 + sx * EDGE, 0.86, -dz * 0.45 + sz * EDGE, 0.52, tone);
    const t = m.vert(bx + dx * out * 2.5, len * 0.96, bz + dz * out * 2.5, -dx * 0.65, 0.76, -dz * 0.65, 1, tone);
    m.tri(a, bb, f); m.tri(a, f, e); m.tri(e, f, t);
  }
  return m;
}

// AAA / Unreal Engine 5 Alpine Norway Spruce & Pine (Rebuilt from Scratch!):
// Thick root-flared gnarled reddish-brown bark trunk + sculpted scalloped drooping evergreen inner core tiers (enables
// Adreno 740 Early-Z AND eliminates hollow bare-stick gaps!) + 32 densely staggered downward-sweeping snow-catching
// conifer bough spray cards + tapered organic conical spire tip! Far LOD uses pure opaque multi-tier core (0 discard!).
function pine(sides = 8, tiers = 8, seg = 10, roots = true) {
  const m = meshBuilder();
  const H = 9.8, near = seg >= 7;
  const rings = near
    ? [[0, 0.37, 0], [0.09, 0.30, 0.04], [0.24, 0.24, 0.12], [0.46, 0.18, 0.25], [0.70, 0.11, 0.44], [0.88, 0.055, 0.64], [0.97, 0.022, 0.76]]
    : [[0, 0.28, 0], [0.48, 0.16, 0.24], [0.90, 0.04, 0.58]];
  rings.forEach(([fr, r, w], j) => {
    const cx = Math.sin(fr * 2.6) * 0.06, cz = Math.cos(fr * 2.1) * 0.05;
    for (let i = 0; i < sides; i++) {
      const a = (i + 0.5 * (j & 1)) / sides * Math.PI * 2;
      m.vert(cx + Math.cos(a) * r, fr * H, cz + Math.sin(a) * r, Math.cos(a), 0.1, Math.sin(a), w, 4 + ((j & 1) ? 0.55 : 0.25));
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  for (let r = 0; r < (roots ? 5 : 0); r++) {
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.16 + sx * 0.12, 0.18, sa * 0.16 + sz * 0.12, ca, 0.3, sa, 0, 4.1), b = m.vert(ca * 0.16 - sx * 0.12, 0.18, sa * 0.16 - sz * 0.12, ca, 0.3, sa, 0, 4.1);
    const c = m.vert(ca * 0.68, -0.5, sa * 0.68, ca, 0.3, sa, 0, 4.1), d = m.vert(ca * 1.18, -1.1 - 0.2 * (r % 3), sa * 1.18, ca, 0.3, sa, 0, 4.1);
    m.tri(a, b, c); m.tri(a, c, d); m.tri(b, c, d);
  }
  m.trunk = m.idx.length;
  // Visible dark woody lower bough limbs supporting the heavy evergreen skirts (near only)
  if (near) {
    for (let k = 0; k < 8; k++) {
      const u = k / 8, y = 1.65 + u * 4.4, az = k * 2.39996 + 0.4, rad = 1.55 - u * 0.95;
      limb(m, [0, y, 0], [Math.cos(az) * rad, y - 0.30 * (1 - u * 0.6), Math.sin(az) * rad], 0.058 * (1 - 0.35 * u), 4, 0.15 + 0.32 * u, 0.42 + 0.44 * u);
    }
  }
  // Layer A — Opaque deeply-scalloped drooping conifer tier core (zero hollow stick gaps + Early-Z acceleration!)
  const nCore = near ? 6 : 5;
  const cSeg = near ? 10 : 6;
  for (let t = 0; t < nCore; t++) {
    const u0 = t / nCore, u1 = (t + 1) / nCore;
    const yBot = 1.55 + u0 * 6.95;
    const yTop = Math.min(9.55, yBot + (near ? 1.85 : 2.10) * (1 - 0.32 * u0));
    const scaleR = near ? 0.72 : 1.02;
    const rBot = (2.55 - u0 * 1.98) * scaleR;
    const rTop = Math.max(0.14, (2.55 - u1 * 2.18) * scaleR * 0.56);
    pineTierCore(m, yBot, yTop, rBot, rTop, cSeg, 5, 0.22 + 0.50 * u0, 0.32 + 0.58 * u1, t * 2.7 + 1.3);
  }
  // Tapered organic conifer leader spire cap (opaque scalloped tip — zero flat vertical X-planes!)
  const sTop = m.vert(0, 10.15, 0, 0, 1, 0, 1.0, 5.88);
  const sRing = m.v.length / 10, sSides = near ? 6 : 4;
  for (let i = 0; i < sSides; i++) {
    const a = i / sSides * Math.PI * 2 + 0.4, r = (near ? 0.42 : 0.52) * (0.85 + 0.3 * (i & 1));
    m.vert(Math.cos(a) * r, 8.75 - 0.14 * (i & 1), Math.sin(a) * r, Math.cos(a) * 0.55, 0.82, Math.sin(a) * 0.55, 0.82, 5.72 + 0.14 * (i & 1));
  }
  for (let i = 0; i < sSides; i++) m.tri(sTop, sRing + i, sRing + (i + 1) % sSides);
  if (!near) return m;
  // Layer B — 32 lush, cupped, downward-sweeping snow-catching SpeedTree spruce bough sprays wrapping every whorl!
  const cC = [0, 3.8, 0], cR = [2.6, 5.6, 2.6];
  const nWhorls = 7;
  for (let t = 0; t < nWhorls; t++) {
    const u = t / (nWhorls - 1);
    const y0 = 1.75 + u * 6.55;
    const rad = 2.68 - u * 1.92;
    const perW = Math.max(3, Math.round(6.0 - u * 2.6));
    for (let i = 0; i < perW; i++) {
      const az = i / perW * Math.PI * 2 + t * 1.24 + 0.20 * jit(t * 7 + i, 3);
      const ca = Math.cos(az), sa = Math.sin(az);
      // Natural Norway Spruce silhouette: lower & mid boughs sweep outward and gently droop under snow weight;
      // upper crown boughs angle gently upward toward the spire!
      const pitch = (-0.28 + u * 0.62) + 0.08 * jit(i, t + 9);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const bLen = rad * (0.98 + 0.18 * jit(t * 5 + i, 2));
      const bW = bLen * (0.86 + 0.14 * (1 - u));
      const tone = 5 + 0.28 + 0.66 * ((i * 0.37 + t * 0.23) % 1);
      branchCard(m, [ca * 0.14, y0 + 0.14 * jit(i, t), sa * 0.14], [ca * cp, sp, sa * cp],
        bW, bLen, 0.36 * (1 - 0.62 * u), 0.30, cC, cR, tone, 0.24 + 0.48 * u, 0.44 + 0.56 * u,
        0.14 * jit(i, t + 4), ((i + t) & 1) === 1, 0.34);
    }
  }
  return m;
}

// A thorn tree (an acacia, the umbrella thorn): a leaning trunk that forks low into five limbs, each rising and
// spreading, splitting into twigs, under a wide flat-topped crown of lumpy leaf clusters, some 9 m across at size 1,
// thick enough to close over when seen from above. (Until build 920 the crown was three flat cones 5 m across, thin
// and sparse from the air: the owner's pictures of the wadi.) Part 6 the wood, 7 the leaves. `far`: the same outline
// with fewer, plainer clusters and no twigs or roots, for those a long way off.
// The thorn tree's crown: flat-topped pads of leaves, each a flattened lumpy ball, set unevenly round the fork and at
// a few heights (an umbrella's flat top from afar, ragged at its rim, with sky between the pads, and one lower tier
// pushed out to a side), shared by its meshes near and far and its shape from afar (TREE_FAR). [x, y, z, half-width,
// half-height] for a tree of size 1. Until build 1073 the crown was a ring of even clusters, from afar one flat disc;
// until build 1078 the near pads had even, octagonal rims (now ragged, as leaf clusters are, at no extra cost).
const THORN_PADS = [
  [2.85, 5.05, 0.75, 1.75, 0.80], [0.95, 5.30, 2.55, 1.60, 0.85], [-1.55, 4.90, 2.45, 1.80, 0.75],
  [-2.75, 5.30, 0.15, 1.55, 0.85], [-1.40, 5.05, -2.40, 1.75, 0.80], [1.30, 5.40, -2.20, 1.60, 0.85],
  [0.70, 5.70, 0.45, 1.85, 0.85], [-0.80, 5.60, -0.35, 1.70, 0.80],
  [1.90, 4.35, -0.95, 1.25, 0.55], [-2.10, 4.45, 1.55, 1.10, 0.50]];
const THORN_OUTER = 6;      // (the first six are the rim's, each over a limb's end)
function thorn(far = false) {
  const m = meshBuilder();
  const fork = [0.35, 2.3, 0.1];
  tube(m, [[0, 0, 0, 0.28], [0.12, 1.1, 0.04, 0.24], [fork[0], fork[1], fork[2], 0.2]], far ? 4 : 6, 6, t => 0.1 * t * t);
  if (!far) roots5(m, 6, 0.9);
  m.trunk = m.idx.length;
  // the limbs: up, then out, each to under a pad of the rim (or of the lower tier); two twigs from each limb's end
  const L = THORN_PADS.filter((_, i) => i < THORN_OUTER || i >= 8).map(([x, y, z]) => [x * 0.78, y - 0.45, z * 0.78]);
  for (const end of L) {
    const az = Math.atan2(end[2], end[0]);
    const mid = [fork[0] + (end[0] - fork[0]) * 0.38, fork[1] + (end[1] - fork[1]) * 0.62, fork[2] + (end[2] - fork[2]) * 0.38];
    if (far) { limb(m, fork, end, 0.13, 6, 0.12, 0.42); continue; }
    tube(m, [[fork[0], fork[1], fork[2], 0.15], [mid[0], mid[1], mid[2], 0.1], [end[0], end[1], end[2], 0.065]], 4, 6, t => 0.12 + 0.3 * t);
    for (const tw of [-0.55, 0.5]) {
      const ta = az + tw;
      limb(m, end, [end[0] + Math.cos(ta) * 1.25, end[1] + 0.45, end[2] + Math.sin(ta) * 1.25], 0.045, 6, 0.4, 0.6);
    }
  }
  // Two-layer volumetric umbrella-thorn canopy: dark flat-domed inner core pads (Early-Z + rich underside shade!)
  // wrapped by wide overhanging feathery horizontal acacia sprays; FAR uses pure opaque sculpted pads (0 discard!).
  const cC = [0, 5.15, 0], cR = [4.6, 1.35, 4.6];
  THORN_PADS.forEach(([x, y, z, rx, ry], i) => {
    const wPad = i >= 8 ? 0.80 : i >= THORN_OUTER ? 0.75 : 0.90;
    if (far) {
      if (i < 8) clump(m, [x, y, z], rx * 1.02, ry * 0.86, 7, wPad, 2, 6, i * 3.1 + 1.1, 0.24);
      return;
    }
    // Compact shadowed inner canopy core (60% radius, 50% thickness) anchors the horizontal silhouette cleanly!
    clump(m, [x, y - ry * 0.06, z], rx * 0.62, ry * 0.48, 7, wPad * 0.85, 2, 6, i * 2.7 + 0.5, 0.22);
    const nCards = i >= 8 ? 3 : 3;
    for (let k = 0; k < nCards; k++) {
      const az = Math.atan2(z, x) + (k - 1) * 1.25 + 0.24 * jit(i * 5 + k, 3);
      const ca = Math.cos(az), sa = Math.sin(az);
      const pitch = 0.02 + 0.12 * jit(k, i + 7);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const root = [x - ca * rx * 0.38, y - ry * 0.10 + (k === 1 ? 0.18 : -0.06) * ry, z - sa * rx * 0.38];
      const tone = 7 + 0.24 + 0.70 * ((i * 0.29 + k * 0.41) % 1);
      branchCard(m, root, [ca * cp, sp, sa * cp], rx * 1.46, rx * 1.42, 0.08, 0.20,
        cC, cR, tone, wPad * 0.72, wPad, 0.18 * jit(i, k + 2), ((i + k) & 1) === 1, 0.26);
    }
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
    const tone = 8 + turn(az) * 0.99, w0 = 0.05, w1 = 0.07;
    const a = m.vert(-sx * w0, 0, -sz * w0, -dx * 0.3 - sx * EDGE, 0.8, -dz * 0.3 - sz * EDGE, 0, tone), bq = m.vert(sx * w0, 0, sz * w0, -dx * 0.3 + sx * EDGE, 0.8, -dz * 0.3 + sz * EDGE, 0, tone);
    const mx = dx * len * 0.45, my = dy * len * 0.45, mz = dz * len * 0.45;
    const c = m.vert(mx + sx * w1, my, mz + sz * w1, -dx * 0.4 + sx * EDGE, 0.8, -dz * 0.4 + sz * EDGE, 0.15, tone), d = m.vert(mx - sx * w1, my, mz - sz * w1, -dx * 0.4 - sx * EDGE, 0.8, -dz * 0.4 - sz * EDGE, 0.15, tone);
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
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx, w = 0.022, tone = 3 + turn(az) * 0.99;
    const bx = dx * (0.04 + ((b * 11) % 5) * 0.045), bz = dz * (0.04 + ((b * 11) % 5) * 0.045);
    const a = m.vert(bx - sx * w, 0, bz - sz * w, -dx * 0.3 - sx * EDGE, 0.9, -dz * 0.3 - sz * EDGE, 0, tone), bb = m.vert(bx + sx * w, 0, bz + sz * w, -dx * 0.3 + sx * EDGE, 0.9, -dz * 0.3 + sz * EDGE, 0, tone);
    const tx = bx + dx * out * len * 2.4, tz = bz + dz * out * len * 2.4;
    const t = m.vert(tx, len, tz, -dx * 0.6, 0.8, -dz * 0.6, 1, tone);
    m.tri(a, bb, t);
    if (b % 3 === 0) {                     // a seed head near the top (its normal straight up: the shader knows it by that)
      const hx = bx + dx * out * len * 2.0, hz = bz + dz * out * len * 2.0, hy = len * 0.86;
      const p = m.vert(hx - sx * 0.035, hy, hz - sz * 0.035, 0, 1, 0, 0.9, 3.05), q = m.vert(hx + sx * 0.035, hy, hz + sz * 0.035, 0, 1, 0, 0.9, 3.05);
      m.tri(p, q, m.vert(hx, hy + 0.2, hz, 0, 1, 0, 1, 3.05)); m.tri(q, p, m.vert(hx, hy - 0.1, hz, 0, 1, 0, 0.85, 3.05));
    }
  }
  return m;
}

// A low alpine juniper shrub: compact dark evergreen core + radiating snow-catching needle sprays. Part 9.
function shrub() {
  const m = meshBuilder();
  clump(m, [0, 0.28, 0], 0.50, 0.26, 9, 0.45, 2, 6, 4.1, 0.24);
  const cC = [0, 0.36, 0], cR = [0.95, 0.48, 0.95];
  for (let i = 0; i < 8; i++) {
    const tier = i < 5 ? 0 : 1;
    const az = i * 2.39996 + 0.3, pitch = tier === 0 ? 0.10 + 0.10 * (i % 2) : 0.44 + 0.16 * (i % 2);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const len = tier === 0 ? 0.90 + 0.12 * (i % 3) : 0.62 + 0.10 * (i % 2);
    const tone = 9 + 0.26 + 0.68 * ((i * 0.37) % 1);
    branchCard(m, [Math.cos(az) * 0.06, 0.08 + tier * 0.18, Math.sin(az) * 0.06], [Math.cos(az) * cp, sp, Math.sin(az) * cp],
      len * 0.95, len, 0.22, 0.28, cC, cR, tone, 0.25 + tier * 0.2, 0.75 + tier * 0.25, 0.20 * jit(i, 5), (i & 1) === 1, 0.32);
  }
  return m;
}

// ---- The jungle's trees (the owner, 2026-12-07: "add different trees of different shapes ... call this biome the
// jungle with a lot of trees of different kinds"). Parts 10 to 17, in pairs: an even part is the wood (trunk, limbs,
// stem), the odd one after it the leaves. In the shader they behave as a pine's or a thorn tree's trunk and crown do
// (part 10 + 2 s is a trunk, 11 + 2 s a crown), each with its own colours.
// (a deterministic jitter, -1..1, so that every tree of a kind is the same mesh)
// a tube of `sides` round a path of points [x, y, z, r], each ring with its wind share and tone
function tube(m, pts, sides, part, wind) {
  const first = m.v.length / 10;
  pts.forEach((p, j) => {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2 + j * 0.4;
      m.vert(p[0] + Math.cos(a) * p[3], p[1], p[2] + Math.sin(a) * p[3], Math.cos(a), 0.12, Math.sin(a), wind(j / Math.max(pts.length - 1, 1)), part + ((j & 1) ? 0.7 : 0.3));
    }
  });
  for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = first + j * sides + i, b = first + j * sides + (i + 1) % sides;
    m.quad(a, a + sides, b + sides, b);
  }
  return first;
}
// a limb: a tapering spike from a ring's middle out to a tip
function limb(m, from, to, r, part, w0, w1) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], l = Math.hypot(dx, dy, dz) || 1;
  // (two directions across the limb)
  let ax = -dz, az = dx; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
  const bx = dy * az / l, by = (dz * ax - dx * az) / l, bz = -dy * ax / l;
  const first = m.v.length / 10, s = 4;
  for (let i = 0; i < s; i++) {
    const a = i / s * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    m.vert(from[0] + (ax * c + bx * sn) * r, from[1] + by * sn * r, from[2] + (az * c + bz * sn) * r, ax * c + bx * sn, by * sn + 0.2, az * c + bz * sn, w0, part + 0.6);
  }
  const tip = m.vert(to[0], to[1], to[2], dx / l, dy / l, dz / l, w1, part + 0.8);
  for (let i = 0; i < s; i++) m.tri(first + i, tip, first + (i + 1) % s);
}
// a clump of leaves: kept as helper only if needed (primary canopies now use SpeedTree branchCard sprays!)
function clump(m, c, rx, ry, part, wind, rings, seg, salt, rag = 0.22) {
  const top = m.vert(c[0], c[1] + ry, c[2], 0, 1, 0, wind, part + 0.85);
  const first = m.v.length / 10;
  for (let j = 1; j <= rings; j++) {
    const v = j / (rings + 1), el = Math.PI * (0.5 - v), cy = Math.sin(el), cr = Math.cos(el);
    for (let i = 0; i < seg; i++) {
      const a = (i + 0.5 * (j & 1)) / seg * Math.PI * 2, k = 1 + rag * jit(salt + i, j);
      const nx = Math.cos(a) * cr, nz = Math.sin(a) * cr;
      // (the underside flatter: a crown hangs over its shade)
      const y = cy < 0 ? cy * 0.55 : cy;
      m.vert(c[0] + nx * rx * k, c[1] + y * ry * k, c[2] + nz * rx * k, nx, cy * 1.2 + 0.2, nz, wind * (0.7 + 0.3 * k), part + 0.15 + 0.8 * ((i * 0.37 + j * 0.23 + salt * 0.11) % 1));
    }
  }
  const bot = m.vert(c[0], c[1] - ry * 0.5, c[2], 0, -1, 0, wind * 0.8, part + 0.1);
  for (let i = 0; i < seg; i++) m.tri(top, first + i, first + (i + 1) % seg);
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) {
    const a = first + j * seg + i, b = first + j * seg + (i + 1) % seg;
    m.quad(a, a + seg, b + seg, b);
  }
  const last = first + (rings - 1) * seg;
  for (let i = 0; i < seg; i++) m.tri(bot, last + (i + 1) % seg, last + i);
}
const roots5 = (m, part, spread = 1) => {
  for (let r = 0; r < 5; r++) {
    const az = r / 5 * Math.PI * 2 + 0.3, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    const a = m.vert(ca * 0.15 + sx * 0.12, 0.15, sa * 0.15 + sz * 0.12, ca, 0.3, sa, 0, part + 0.1), b = m.vert(ca * 0.15 - sx * 0.12, 0.15, sa * 0.15 - sz * 0.12, ca, 0.3, sa, 0, part + 0.1);
    const c = m.vert(ca * 0.7 * spread, -0.5, sa * 0.7 * spread, ca, 0.3, sa, 0, part + 0.1), d = m.vert(ca * 1.2 * spread, -1.1 - 0.2 * (r % 3), sa * 1.2 * spread, ca, 0.3, sa, 0, part + 0.1);
    m.tri(a, b, c); m.tri(a, c, d); m.tri(b, c, d);
  }
};
// AAA / UE5 Rainforest Broadleaf Canopy Tree (Rebuilt from Scratch!):
// Sturdy root-flared gnarled trunk + 5 multi-segment spreading woody limbs & forks + Layer A opaque deeply-shadowed
// multi-lobe interior foliage core (Early-Z + solid 3D mass!) + Layer B 38 horizontally-layered cupped bough sprays!
// FAR LOD uses pure opaque sculpted 6-lobe dome (0 alpha-test discard!). Parts 10 and 11.
function broadleaf(sides = 8, rings = 3, seg = 9, roots = true) {
  const m = meshBuilder();
  const near = rings >= 3;
  tube(m, [[0, 0, 0, 0.62], [0.06, 1.3, 0.03, 0.45], [0.15, 3.8, 0.08, 0.36], [0.22, 6.8, 0.10, 0.30]], sides, 10, t => 0.15 * t * t);
  if (roots) roots5(m, 10, 1.15);
  m.trunk = m.idx.length;
  const fork = [0.2, 6.4, 0.1];
  const tips = [[3.5, 10.1, 0.7], [-2.7, 10.4, 2.2], [-1.5, 9.9, -3.1], [1.8, 11.1, -1.5], [0.3, 11.8, 0.5]];
  tips.forEach((t, i) => {
    const mid = [fork[0] + (t[0] - fork[0]) * 0.52, fork[1] + (t[1] - fork[1]) * 0.56, fork[2] + (t[2] - fork[2]) * 0.52];
    if (near) {
      tube(m, [[fork[0], fork[1], fork[2], 0.24], [mid[0], mid[1], mid[2], 0.17], [t[0], t[1], t[2], 0.10]], 5, 10, u => 0.15 + 0.30 * u);
      const az = Math.atan2(t[2], t[0]);
      for (const da of [-0.62, 0.60]) {
        limb(m, mid, [mid[0] + Math.cos(az + da) * 2.1, mid[1] + 1.45, mid[2] + Math.sin(az + da) * 2.1], 0.09, 10, 0.32, 0.55);
      }
    } else if (i < 4) limb(m, fork, t, 0.22, 10, 0.15, 0.45);
  });
  const cC = [0.3, 11.2, 0.0], cR = [5.8, 3.0, 5.8];
  const cl = [
    [3.2, 10.9, 0.7, 2.9, 1.9], [-2.6, 11.2, 2.1, 3.0, 2.0], [-1.4, 10.8, -2.9, 2.8, 1.9],
    [1.6, 11.9, -1.3, 2.8, 1.9], [0.3, 12.8, 0.2, 3.1, 2.0], [0.7, 10.6, 2.7, 2.4, 1.6],
    [-3.1, 10.3, -0.6, 2.4, 1.5], [2.2, 9.5, -2.2, 2.2, 1.4], [-1.5, 9.4, 3.0, 2.2, 1.4]
  ];
  if (!near) {
    // Pure opaque sculpted multi-lobe far crown (zero alpha-test discard past 150 m!)
    cl.slice(0, 6).forEach((c, i) => clump(m, c, c[3] * 1.06, c[4] * 1.02, 11, 0.68 + 0.05 * i, 2, 6, i * 3.1 + 1.0, 0.25));
    return m;
  }
  // Layer A — Deeply-shadowed organic inner foliage core lobes (~62% radius -> full volume + Early-Z acceleration!)
  cl.slice(0, 6).forEach((c, i) => clump(m, [c[0], c[1] - 0.18, c[2]], c[3] * 0.64, c[4] * 0.62, 11, 0.62 + 0.04 * i, 2, 6, i * 2.9 + 0.7, 0.22));
  // Layer B — Layered horizontally-arched outer leafy bough shell (38 cards breaking up every silhouette edge!)
  cl.forEach((c, i) => speedCluster(m, c, c[3] * 0.96, c[4] * 0.95, i < 5 ? 5 : 3, cC, cR, 11, 0.70 + 0.05 * i, i * 3.1 + 1.0));
  if (roots) for (const [x, y, z, l] of [[2.6, 9.4, 0.5, 6.5], [-2.0, 9.6, 1.6, 7.6], [-0.9, 9.2, -2.3, 5.2], [1.2, 10.0, -1.0, 8.2]]) {
    const pts = [];
    for (let k = 0; k <= 4; k++) { const t = k / 4; pts.push([x + 0.25 * Math.sin(t * 5 + x), y - l * t, z + 0.25 * Math.cos(t * 4 + z), 0.05 * (1 - 0.4 * t)]); }
    tube(m, pts, 3, 10, t => 0.35 + 0.6 * t);
  }
  return m;
}
// AAA / UE5 Emergent Kapok Giant (Rebuilt from Scratch!): towering buttressed trunk + massive horizontal limbs +
// wide flat-domed dark inner canopy cores + 42 overhanging emergent bough sprays; FAR pure opaque! Parts 12 and 13.
function kapok(sides = 8, rings = 2, seg = 10, roots = true) {
  const m = meshBuilder();
  const near = rings >= 2;
  tube(m, [[0, 0, 0, 0.86], [0, 2.5, 0, 0.62], [0.1, 10, 0.05, 0.50], [0.2, 18, 0.1, 0.44], [0.3, 24.5, 0.1, 0.36]], sides, 12, t => 0.08 * t * t);
  for (let b = 0; b < (roots ? 5 : 0); b++) {
    const az = b / 5 * Math.PI * 2 + 0.5, ca = Math.cos(az), sa = Math.sin(az), sx = -sa * 0.10, sz = ca * 0.10;
    const top = [ca * 0.52, 4.4 + 0.5 * (b % 2), sa * 0.52], out = [ca * (2.7 + 0.4 * (b % 3)), -0.2, sa * (2.7 + 0.4 * (b % 3))], foot = [ca * 0.42, -0.3, sa * 0.42];
    const p = [top, out, foot].map(q => [m.vert(q[0] + sx, q[1], q[2] + sz, -sa, 0.2, ca, 0, 12.2), m.vert(q[0] - sx, q[1], q[2] - sz, sa, 0.2, -ca, 0, 12.4)]);
    m.tri(p[0][0], p[1][0], p[2][0]); m.tri(p[0][1], p[2][1], p[1][1]);
    m.quad(p[0][0], p[0][1], p[1][1], p[1][0]);
  }
  m.trunk = m.idx.length;
  const fork = [0.3, 23.5, 0.1];
  const tips = [[6.5, 25.2, 1.0], [-5.0, 25.6, 4.4], [-3.0, 25.0, -5.8], [3.8, 26.2, -4.5], [0.5, 27.0, 5.5]];
  tips.forEach(t => {
    limb(m, fork, t, 0.32, 12, 0.08, 0.3);
    if (near) {
      const mid = [fork[0] + (t[0] - fork[0]) * 0.6, fork[1] + (t[1] - fork[1]) * 0.6, fork[2] + (t[2] - fork[2]) * 0.6];
      const az = Math.atan2(t[2], t[0]);
      limb(m, mid, [mid[0] + Math.cos(az + 0.7) * 3.0, mid[1] + 1.2, mid[2] + Math.sin(az + 0.7) * 3.0], 0.15, 12, 0.22, 0.40);
      limb(m, mid, [mid[0] + Math.cos(az - 0.7) * 3.0, mid[1] + 1.0, mid[2] + Math.sin(az - 0.7) * 3.0], 0.15, 12, 0.22, 0.40);
    }
  });
  const cC = [0.3, 27.0, 0.0], cR = [9.8, 2.5, 9.8];
  const cl = [[6.2, 26.0, 1.0, 4.1, 1.6], [-4.8, 26.4, 4.3, 4.3, 1.7], [-2.9, 25.8, -5.6, 3.9, 1.6], [3.6, 27.0, -4.4, 4.0, 1.6], [0.5, 27.8, 5.3, 3.8, 1.5], [0.3, 28.4, 0.0, 4.9, 1.9]];
  if (!near) {
    cl.forEach((c, i) => clump(m, c, c[3] * 1.05, c[4] * 1.02, 13, 0.60 + 0.05 * i, 2, 6, 7 + i * 2.3, 0.24));
    return m;
  }
  cl.forEach((c, i) => clump(m, [c[0], c[1] - 0.2, c[2]], c[3] * 0.65, c[4] * 0.60, 13, 0.56 + 0.04 * i, 2, 6, 5 + i * 2.1, 0.22));
  cl.forEach((c, i) => speedCluster(m, c, c[3] * 0.98, c[4], i === 5 ? 8 : 6, cC, cR, 13, 0.60 + 0.05 * i, 7 + i * 2.3));
  return m;
}
// A tree fern: shaggy dark stem under long arching alpha-cutout lacy fern fronds (FAR opaque!). Parts 14 and 15.
function fern(fronds = 12, segs = 6) {
  const m = meshBuilder(), far = segs <= 2;
  tube(m, [[0, 0, 0, 0.16], [0.08, 1.8, 0, 0.13], [0.15, 3.5, 0.05, 0.12]], 5, 14, t => 0.25 * t * t);
  m.trunk = m.idx.length;
  const cx = 0.15, cy = 3.5, cz = 0.05;
  for (let f = 0; f < fronds; f++) {
    const az = f / fronds * Math.PI * 2 + (f % 2) * 0.25, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    let pitch = f % 3 === 0 ? 1.0 : 0.65; const len = 2.4 + 0.4 * (f % 3);
    let px = cx, py = cy, pz = cz;
    const first = m.v.length / 10, flipF = (f & 1) === 1;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs, cu = far ? -1 : u, half = 0.56 * Math.sin(Math.PI * Math.pow(u, 0.7)) + 0.05, w = 0.3 + 0.7 * u, part = 15 + 0.1 + 0.8 * ((f * 0.37) % 1);
      const cp = Math.cos(pitch), sp = Math.sin(pitch), ux = -sp * ca, uy = cp, uz = -sp * sa;
      m.vert(px + sx * half - ux * 0.12, py - uy * 0.12 * half, pz + sz * half - uz * 0.12, ux, uy, uz, w, part, cu, flipF ? 1 : 0);
      m.vert(px, py + 0.04, pz, ux, uy, uz, w, part, cu, 0.5);
      m.vert(px - sx * half - ux * 0.12, py - uy * 0.12 * half, pz - sz * half - uz * 0.12, ux, uy, uz, w, part, cu, flipF ? 0 : 1);
      const st = len / segs; px += cp * ca * st; py += sp * st; pz += cp * sa * st;
      pitch -= 1.9 / segs * (0.5 + u);
    }
    for (let s = 0; s < segs; s++) { const a = first + s * 3; m.quad(a, a + 3, a + 4, a + 1); m.quad(a + 1, a + 4, a + 5, a + 2); }
  }
  return m;
}
// A banana plant: green stem and great arched alpha-cutout torn tropical paddle leaves (FAR opaque!). Parts 16 and 17.
function banana(leaves = 10, segs = 5) {
  const m = meshBuilder(), far = segs <= 2;
  tube(m, [[0, 0, 0, 0.17], [0, 1.4, 0, 0.14], [0.03, 2.5, 0, 0.11]], 5, 16, t => 0.2 * t);
  m.trunk = m.idx.length;
  for (let f = 0; f < leaves; f++) {
    const az = f / leaves * Math.PI * 2 * 1.618, ca = Math.cos(az), sa = Math.sin(az), sx = -sa, sz = ca;
    let pitch = 1.25 - 0.08 * (f % 4); const len = 2.2 + 0.25 * (f % 3);
    let px = 0.03, py = 2.3 + 0.08 * (f % 3), pz = 0;
    const first = m.v.length / 10, flipF = (f & 1) === 1;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs, cu = far ? -1 : u, half = (0.06 + 0.48 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), 0.6)) * (f % 3 === 1 && s % 2 ? 0.72 : 1);
      const w = 0.2 + 0.8 * u, part = 17 + 0.1 + 0.8 * ((f * 0.29) % 1), cp = Math.cos(pitch), sp = Math.sin(pitch), ux = -sp * ca, uy = cp, uz = -sp * sa;
      m.vert(px + sx * half - ux * 0.08, py - uy * 0.08, pz + sz * half - uz * 0.08, ux + sx * 0.3, uy, uz + sz * 0.3, w, part, cu, flipF ? 1 : 0);
      m.vert(px, py, pz, ux, uy, uz, w, part, cu, 0.5);
      m.vert(px - sx * half - ux * 0.08, py - uy * 0.08, pz - sz * half - uz * 0.08, ux - sx * 0.3, uy, uz - sz * 0.3, w, part, cu, flipF ? 0 : 1);
      const st = len / segs; px += cp * ca * st; py += sp * st; pz += cp * sa * st;
      pitch -= 1.35 / segs * (0.4 + u);
    }
    for (let s = 0; s < segs; s++) { const a = first + s * 3; m.quad(a, a + 3, a + 4, a + 1); m.quad(a + 1, a + 4, a + 5, a + 2); }
  }
  return m;
}

const BUILD = { palm, scrub, grass, pine: () => pine(8, 8, 10), thorn, aloe, reed, shrub, broadleaf, kapok, fern, banana };
// Trees are many now: beyond a set distance a chunk of them is drawn with a plainer mesh of the same outline.
const FAR = { palm: { build: () => palm(true), beyond: 90 }, thorn: { build: () => thorn(true), beyond: 110 }, pine: { build: () => pine(3, 3, 5, false), beyond: 200 },
  broadleaf: { build: () => broadleaf(4, 1, 5, false), beyond: 150 }, kapok: { build: () => kapok(5, 1, 6, false), beyond: 260 },
  fern: { build: () => fern(6, 2), beyond: 60 }, banana: { build: () => banana(5, 2), beyond: 60 } };
// How far each kind is drawn (m). Small plants shrink away over the last quarter, so nothing pops.
const REACH = { palm: 3200, scrub: 430, grass: 125, pine: 3200, thorn: 3200, aloe: 430, reed: 125, shrub: 430, broadleaf: 3200, kapok: 3200, fern: 3200, banana: 3200 };
// What a place's forests are, seen from afar (the ground paints their crowns: see wgsl/painted.js)
const CROWN_STYLE = { snow: 1, prairie: 2, desert: 3, jungle: 2 };
// (the meshes, for the tools that draw trees off the page: tools/studio)
export const TREE_MESHES = { BUILD, FAR };
// (how tall each tree kind stands at size 1, m: how big it is on the screen, for letting it go when it is too small to
// see; the pine's and the palm's 7 m by default)
export const TREE_TALL = { kapok: 28, broadleaf: 14, fern: 5, banana: 4 };
// (which shape in TREE_SHADOWS' table each kind of tree casts; small plants cast none)
const SHADOW_SP = { palm: 0, pine: 1, thorn: 2, broadleaf: 3, kapok: 4, fern: 5, banana: 6 };
// Trees from afar (TREE_FAR): a tree a few pixels tall is drawn as one lit shape on a card that faces the eye (6
// corners, where its own mesh has 24 to 112) rather than let go: each tree hands its mesh over to that shape at a
// height on the screen of its own between lo and hi pixels (so a wood does not change all at once), and the shape is
// let go at min pixels, where the ground's painting has long taken the forest over. ?treefar=0 leaves them out (the
// trees then shrink away between 2.5 and 5 pixels and are let go, as until build 1057).
const FAR_PX = { min: 1.4, lo: 5.5, hi: 8.5 };
const FAR_ON = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('treefar') === '0');
// The hot spot (wgsl/painted.js, build 1060): with the sun at the eye's back the land round the eye's own shadow stands
// brighter (the opposition effect). Plants, trees and the far groves take the same on their sunlit share, so that near
// the eye's shadow they are not darker than the ground between them (?hot=0 off, with the land's).
const HOT_K = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('hot') === '0') ? '0.0' : '1.0';
const HOT_WGSL = /* wgsl */`fn hotSpot(view : vec3f, sunDir : vec3f) -> f32 { let o = max(dot(view, sunDir), 0.0); let o2 = o * o; return 1.0 + (pow(o, 48.0) * 0.30 + o2 * o2 * o2 * 0.07) * ${HOT_K}; }`;

// A palm's own build, shared by PLANTS, TREE_FAR and TREE_SHADOWS so that it keeps it as it hands over: how tall its
// trunk is (x, times), how far it leans (y, times its BUILD lean), how much its fronds hang (z, m at their tips). Until
// build 1073 every palm was the same height and leant the same way out: an oasis read as one palm stamped over and over.
const PALM_VARY = /* wgsl */`
fn palmVary(own : f32) -> vec3f { return vec3f(0.84 + 0.34 * fract(own * 13.71), 0.2 + 1.6 * fract(own * 29.31), (fract(own * 5.71) - 0.5) * 1.2); }
`;
// The whole crown's shape for its light from a way off (crownForm, TREE_FAR): its middle's height, half-width and
// half-height, for a tree of size 1. A palm's round where its fronds spring and arch over; a thorn tree's an umbrella.
const PALM_FORM = { cy: 7.6, R: 5.0, ry: 3.6 };
const THORN_FORM = { cy: 5.3, R: 4.5, ry: 1.25 };
// The trees' colours, shared by PLANTS and TREE_FAR
const TREE_COLOUR = /* wgsl */`
${PALM_VARY}
// Gusts: patches of stronger wind some 40 m across, carried over the land with the waves in the grass (F.drift), so
// that a grove bows in waves as each gust runs through it, the grass under it bowing with it. 0..1, about a half.
fn gustPcg(v : u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn gustHash(i : vec2i) -> f32 { return f32(gustPcg((u32(i.x) * 1597334677u) ^ (u32(i.y) * 3812015801u)) >> 8u) / 16777216.0; }
fn gustNoise(q : vec2f) -> f32 {
  let f = floor(q); let i = vec2i(f); let u0 = q - f; let u = u0 * u0 * (3.0 - 2.0 * u0);
  return mix(mix(gustHash(i), gustHash(i + vec2i(1, 0)), u.x), mix(gustHash(i + vec2i(0, 1)), gustHash(i + vec2i(1, 1)), u.x), u.y);
}
// (the jungle's trees: one of four by its species, 0 the canopy tree, 1 the emergent, 2 a tree fern, 3 a banana)
fn jsel(sp : i32, a0 : vec3f, a1 : vec3f, a2 : vec3f, a3 : vec3f) -> vec3f { return select(select(select(a3, a2, sp == 2), a1, sp == 1), a0, sp <= 0); }
// A tree's colour before it is lit (its trunk, kind 0, or its crown, 1): its kind's own, how alive it is, what the
// weather and the powers have done to it, the shade of this tree against the next, and char. tone 0..1 and ny (the
// normal's height) pick within the kind, ax how far out (the wind's weight). Shared by the trees drawn one by one
// (PLANTS) and from afar (TREE_FAR), so that a tree keeps its colour as it hands over.
fn treeAlbedo(part : i32, kind : i32, tone : f32, ny : f32, ax : f32, own : f32, alive : f32, S : vec4f, X : vec4f) -> vec3f {
  let jt = part >= 10;
  let pine = part == 4 || part == 5; let thorn = part == 6 || part == 7 || jt; let straight = pine || thorn;
  var c = vec3f(0.5);
  if (pine) {
    if (kind == 0) { c = mix(vec3f(0.13, 0.085, 0.062), vec3f(0.24, 0.16, 0.11), tone); }
    else {
      // Deep Nordic spruce evergreen needles + physically-driven alpine snow blanket on UPWARD-facing bough tops!
      c = mix(mix(vec3f(0.018, 0.048, 0.028), vec3f(0.048, 0.095, 0.048), tone), vec3f(0.24, 0.16, 0.08), 1.0 - alive) * (0.82 + 0.28 * own);
      let coldK = 1.0 - smoothstep(-3.0, 1.2, S.y);
      let topSnow = smoothstep(0.18, 0.64, ny + 0.16 * (tone - 0.5) + 0.10 * ax) * coldK * alive;
      c = mix(c, vec3f(0.84, 0.88, 0.94), topSnow * 0.90);
    }
  }
  else if (jt) {
    // Rainforest trees: mossy dark/pale grey bark, deep naturalistic emerald-olive canopies (ZERO neon lime!)
    let spc = (part - 10) / 2;
    if (kind == 0) { c = mix(jsel(spc, vec3f(0.09, 0.085, 0.062), vec3f(0.24, 0.23, 0.19), vec3f(0.08, 0.055, 0.04), vec3f(0.15, 0.21, 0.075)),
                             jsel(spc, vec3f(0.19, 0.18, 0.125), vec3f(0.36, 0.34, 0.28), vec3f(0.15, 0.105, 0.065), vec3f(0.24, 0.29, 0.11)), tone); }
    else { c = mix(mix(jsel(spc, vec3f(0.016, 0.058, 0.018), vec3f(0.038, 0.090, 0.025), vec3f(0.030, 0.092, 0.026), vec3f(0.048, 0.118, 0.030)),
                       jsel(spc, vec3f(0.056, 0.124, 0.034), vec3f(0.096, 0.156, 0.044), vec3f(0.078, 0.154, 0.040), vec3f(0.112, 0.185, 0.048)), tone),
                   vec3f(0.26, 0.19, 0.09), 1.0 - alive) * (0.82 + 0.30 * own) * (0.68 + 0.42 * clamp(ny, 0.0, 1.0)); }
  }
  else if (thorn) {
    if (kind == 0) { c = mix(vec3f(0.15, 0.11, 0.08), vec3f(0.28, 0.21, 0.15), tone); }
    // Authentic RDR2 / savanna acacia: muted dusty olive-sage, darker underneath, softly sunlit on top
    else { c = mix(mix(vec3f(0.044, 0.078, 0.032), vec3f(0.115, 0.152, 0.060), tone), vec3f(0.26, 0.19, 0.09), 1.0 - alive) * (0.82 + 0.30 * own) * (0.70 + 0.40 * clamp(ny, 0.0, 1.0)); }
  }
  else if (kind == 0) { c = mix(vec3f(0.24, 0.16, 0.10), vec3f(0.38, 0.28, 0.19), tone); }
  else if (kind == 1) {
    c = mix(mix(vec3f(0.042, 0.098, 0.030), vec3f(0.110, 0.158, 0.044), tone * tone), vec3f(0.28, 0.20, 0.09), 1.0 - alive) * (0.70 + 0.32 * ax) * (0.85 + 0.28 * own);
    if (tone < 0.1) { c = select(mix(vec3f(0.14, 0.10, 0.065), vec3f(0.28, 0.22, 0.13), ax * 2.0), vec3f(0.25, 0.12, 0.04), tone >= 0.06) * (0.85 + 0.28 * own); }
  }
  // what the weather and the powers do to a crown's leaves, short of burning it: heat scorches them brown, cold rimes
  // them white (more on their upper sides; the pines and junipers carry their own snow), rain darkens them
  if (kind == 1) {
    c = mix(c, vec3f(0.40, 0.29, 0.12) * (0.8 + 0.3 * own), smoothstep(45.0, 120.0, S.y) * 0.85);
    if (!pine) { c = mix(c, vec3f(0.86, 0.90, 0.95), (1.0 - smoothstep(-7.0, -0.5, S.y)) * (0.45 + 0.4 * clamp(ny, 0.0, 1.0)) * alive); }
    c *= 1.0 - 0.2 * clamp(S.x, 0.0, 1.0);
  }
  // (no two trees quite the same green: one a little yellower, the next a little bluer, so that from above a wood is
  // many trees, not one colour)
  if (kind == 1 && (straight || part == 1)) { let hu = fract(own * 7.31) - 0.5; c *= vec3f(1.0 + 0.22 * hu, 1.0 + 0.05 * hu, 1.0 - 0.24 * hu); }
  // (nor two trunks: one a shade darker or redder than the next)
  if (kind == 0 && (straight || part == 0)) { let tv = fract(own * 3.71); c *= (0.84 + 0.32 * tv) * vec3f(1.0 + 0.08 * (tv - 0.5), 1.0, 1.0 - 0.08 * (tv - 0.5)); }
  c = mix(c, vec3f(0.035, 0.03, 0.028), clamp(X.x * 1.3, 0.0, 1.0) * select(1.0, 1.0 - 0.6 * ax * alive, kind == 1));
  return c;
}
${HOT_WGSL}
`;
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
@group(1) @binding(10) var tArtAlb : texture_2d_array<f32>; // Colab AI Round 2 WorldArt (Albedo RGB + Roughness)
@group(1) @binding(11) var tArtNrm : texture_2d_array<f32>; // Colab AI Round 2 WorldArt (Marigold Normal XZ, AO, Height)
@group(1) @binding(12) var sArt : sampler;                  // Repeating hardware trilinear sampler
@group(1) @binding(13) var tFolAlb : texture_2d_array<f32>; // Colab UE5 SpeedTree Cutout Foliage (RGB + Cutout Alpha)
@group(1) @binding(14) var tFolNrm : texture_2d_array<f32>; // Colab UE5 SpeedTree Cutout Foliage (Marigold Nx, Nz, AO, Translucency)
@group(1) @binding(15) var sFol : sampler;                  // Clamp-to-edge hardware trilinear sampler
${FIELD_READ}
${SKY}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f, @location(1) leaf : vec4f, @location(2) wnrm : vec4f, @location(3) airM : vec4f, @location(4) airA : vec4f, @location(5) wpos : vec3f }
const CROWN = vec3f(${CROWN[0]}, ${CROWN[1]}, ${CROWN[2].toFixed(1)});
const HAND_FAR = ${FAR_ON};

${TREE_COLOUR}
// The whole crown's shape, for lighting it as one from a way off (see the vertex shader): q a point of the mesh (size
// 1, before it is turned). xyz the shape's outward direction there (the crown's own frame), w how much light reaches
// that point through the rest of the crown (1 on its sunlit skin, less low down and deep inside). A crown is a
// flattened ball over its middle (a thorn tree's an umbrella, the emergent's a wide flat layer, a palm's fronds round
// where they spring from); a pine's is a cone from its lowest boughs to its tip.
fn crownForm(part : i32, q : vec3f) -> vec4f {
  if (part == 5) {
    let r = length(q.xz); let dir = q.xz / max(r, 1e-3);
    let u = clamp((q.y - 1.4) / 8.6, 0.0, 1.0);
    let inside = 1.0 - clamp(r / max(2.6 * (1.0 - u) + 0.15, 0.15), 0.0, 1.0);
    let rad = dir * 0.84 * smoothstep(0.0, 0.5, r);
    return vec4f(rad.x, 0.54, rad.y, (1.0 - 0.52 * inside) * mix(0.72, 1.0, u));
  }
  var c = vec3f(0.3, 11.6, 0.0); var R = 5.6; var ry = 2.7;                // the canopy tree
  if (part == 1) { c = vec3f(${CROWN[0].toFixed(2)}, ${PALM_FORM.cy.toFixed(2)}, 0.0); R = ${PALM_FORM.R.toFixed(2)}; ry = ${PALM_FORM.ry.toFixed(2)}; }     // a palm
  else if (part == 7) { c = vec3f(0.0, ${THORN_FORM.cy.toFixed(2)}, 0.0); R = ${THORN_FORM.R.toFixed(2)}; ry = ${THORN_FORM.ry.toFixed(2)}; }   // a thorn tree
  else if (part == 13) { c = vec3f(0.3, 27.0, 0.0); R = 9.6; ry = 2.1; }  // the emergent
  else if (part == 15) { c = vec3f(0.15, 3.0, 0.05); R = 2.8; ry = 1.4; } // a tree fern
  else if (part == 17) { c = vec3f(0.03, 2.6, 0.0); R = 2.4; ry = 1.6; }  // a banana
  let d = q - c;
  let e = length(vec3f(d.x / R, d.y / ry, d.z / R));
  let nf = vec3f(d.x / (R * R), d.y / (ry * ry), d.z / (R * R));
  return vec4f(nf / max(length(nf), 1e-6), mix(0.55, 1.0, smoothstep(0.3, 1.0, e)) * mix(0.72, 1.0, smoothstep(-1.0, 0.5, d.y / ry)));
}
fn jtTall(part : i32) -> f32 { return select(select(select(${TREE_TALL.banana.toFixed(1)}, ${TREE_TALL.fern.toFixed(1)}, part < 16), ${TREE_TALL.kapok.toFixed(1)}, part < 14), ${TREE_TALL.broadleaf.toFixed(1)}, part < 12); }
@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) a : vec4f, @location(3) inst : vec4f) -> VOut {
  let base = inst.xy; let size = inst.z; let own = inst.w;
  // (a pine's trunk and needles, parts 4 and 5, behave as a palm's trunk and fronds, parts 0 and 1)
  let part = i32(floor(a.y)); let tone = fract(a.y);
  // (a thorn tree's trunk and crown, parts 6 and 7, likewise; aloes and shrubs, parts 8 and 9, behave as scrub, part 2)
  // (the jungle's trees, parts 10 to 17, likewise: an even part a trunk, an odd one a crown)
  let jt = part >= 10;
  let pine = part == 4 || part == 5; let thorn = part == 6 || part == 7 || jt; let straight = pine || thorn;
  var kind = part; if (pine) { kind = part - 4; } else if (jt) { kind = part % 2; } else if (thorn) { kind = part - 6; } else if (part >= 8) { kind = 2; }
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
  // (a jungle tree's own height: the canopy tree's 14 m, the emergent's 28 m, a fern's or a banana's 4 or 5)
  let tallK = select(7.0, jtTall(part), jt);
  let pxSize = select(1.2, tallK, kind <= 1) * size / max(toCam * F.misc.w * select(1.0, max(F.fine.w, 1.0), kind <= 1), 1e-4);
  // (a tree hands over whole to its far shape, TREE_FAR, at its own size between ${FAR_PX.lo} and ${FAR_PX.hi} pixels; small
  // plants, and trees with no far shape, shrink away)
  let shown = select(smoothstep(2.5, 5.0, pxSize), step(mix(${FAR_PX.lo.toFixed(1)}, ${FAR_PX.hi.toFixed(1)}, fract(own * 17.17)), pxSize), kind <= 1 && HAND_FAR);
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
  if ((pine || jt) && kind == 1) { let open = smoothstep(2.5, 6.5, toCam); p = vec3f(p.x * open, p.y, p.z * open); }
  // (heat wilts a crown before it burns: its leaves hang, the outer ones most, and it spreads a little as it sags)
  if (kind == 1) {
    let wilt = smoothstep(40.0, 110.0, S.y) * alive;
    p = vec3f(p.x * (1.0 + 0.12 * wilt * a.x), p.y - wilt * a.x * a.x * 0.9, p.z * (1.0 + 0.12 * wilt * a.x));
  }
  // (a palm is taller or shorter than the next, leans out more or less, its fronds hang more or less: palmVary)
  if (part <= 1) {
    let pv = palmVary(own); let mb = mix(1.0, 0.10, burnt);
    if (part == 0) {
      let tt = clamp(p0.y / CROWN.y, 0.0, 1.0);
      p = vec3f(p.x + CROWN.x * (pv.y - 1.0) * tt * tt * (1.0 - burnt), p.y * pv.x, p.z);
    } else {
      p = vec3f(p.x + CROWN.x * (pv.y - 1.0) * (1.0 - burnt), p.y + (pv.x - 1.0) * CROWN.y * mb - pv.z * a.x * a.x * mix(0.30, 1.0, alive) * (1.0 - burnt), p.z);
    }
  }
  // (small plants shrink away over the last of their reach; trees and small plants alike as they are let go)
  p *= size * (1.0 - smoothstep(reach * 0.72, reach, toCam)) * shown;
  // (a jungle tree is a little taller and slimmer or shorter and wider than the next, and leans its own way a little:
  // planted all alike, the forest read as an orchard)
  // (and so does a thorn tree: a crown pushed out to one side as if grown toward the light, taller and narrower or
  // lower and spread)
  if (jt || part == 6 || part == 7) {
    let hv = 0.84 + 0.36 * fract(own * 13.71);
    let wv = 1.0 / sqrt(hv);
    let lk = (fract(own * 29.31) - 0.5) * select(0.18, 0.34, part < 10);
    p = vec3f(p.x * wv + p.y * hv * lk, p.y * hv, p.z * wv);
  }
  // (and a thorn tree's trunk has its own bend under the fork: a bow one way, or an S, in two directions, so that no
  // two stand alike; the crown above the fork is not moved)
  if (part == 6 || part == 7) {
    let tf = clamp(p0.y / 2.3, 0.0, 1.0);
    let b1 = (fract(own * 5.13) - 0.5) * 0.9; let b2 = (fract(own * 8.71) - 0.5) * 0.7;
    p = vec3f(p.x + b1 * sin(tf * 3.1416) * size, p.y, p.z + b2 * sin(tf * 6.2832) * size);
  }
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
  // (a crown seen from a way off is lit as one round shape, as a whole tree is: its sunward side bright, the side away
  // in shade, low down and deep inside darker still; near, each clump of leaves is lit as its own, as before. Until
  // build 1053 every crown was lit alike on both sides at any distance: from high up a wood was one flat green.)
  var formK = 0.0; var formAO = 1.0;
  let isCard = a.z >= -0.5;
  if (kind == 1 && (straight || part == 1)) {
    let cf = crownForm(part, p0);
    formK = smoothstep(0.025, 0.14, toCam * F.misc.w);
    let nf = vec3f(ca * cf.x - sa * cf.z, cf.y, sa * cf.x + ca * cf.z);
    n = mix(n, nf * max(length(n), 0.5), formK);
    // Two-layer volumetric canopy depth shadowing: deeply-shaded interior core vs sunlit outer bough clusters!
    let coreAO = select(0.50 + 0.50 * cf.w, 0.42 + 0.58 * cf.w, !isCard && (part == 11 || part == 13 || part == 7 || part == 5));
    formAO = mix(coreAO, cf.w, formK);
    if (part == 7) { formAO *= mix(mix(0.55, 1.0, smoothstep(-0.7, 0.45, n0.y)), 1.0, formK); }
    if (part == 5) { formAO *= mix(0.52, 1.05, smoothstep(-0.55, 0.45, n0.y)); }
  }

  // ---- the wind: a steady lean that cannot go past flat, and a flutter that quickens with it
  let sp = length(wnd);
  let t = F.cam.w;
  // (a flutter at its own steady pace, stronger as the wind rises: a pace that grew with the wind would, over the
  // minutes of a game, set each crown shaking at a rate of its own)
  let flutter = sin(t * (1.3 + own * 1.1) + own * 50.0 + dot(base, vec2f(0.031, 0.047))) * 0.6 + sin(t * 3.6 + own * 81.0) * 0.4 * (0.5 + 0.5 * smoothstep(2.0, 12.0, sp));
  var limp = 0.5;                                         // metres the tip can be pushed over
  if (straight) { limp = select(1.3, 0.6, kind == 0) * size; } else if (part == 8) { limp = 0.12 * size; } else if (kind == 0) { limp = 1.1 * size; } else if (kind == 1) { limp = 2.4 * size; } else if (kind == 2) { limp = 0.5 * size; } else { limp = 0.42 * size; }
  // (a tree in a gust leans further and shakes harder, the trees round it in turn as the gust runs on; the crown
  // answers a moment after the trunk, so a tall tree's top is still bowing as the gust leaves its foot. Until build
  // 1075 the trees swayed each at its own pace and nothing ran through a grove.)
  var gust = 1.0;
  if (kind <= 1 || straight) {
    let gq = (base + F.world.xy - F.drift.xy - wnd / max(sp, 0.01) * a.x * 6.0) / 38.0;
    let gn = gustNoise(gq) * 0.7 + gustNoise(gq * 2.3 + vec2f(5.1, 1.7)) * 0.3;
    gust = mix(1.0, 0.45 + 1.25 * smoothstep(0.25, 0.85, gn), clamp(F.wind.w * 1.6 + 0.35, 0.0, 1.0));
  }
  let wf = (1.0 - exp(-sp * gust * select(0.05, 0.10, kind >= 2))) * (1.0 + 0.30 * flutter * gust);
  // (how far this point gives to a push, m: the tip most. A palm's trunk bows, most near its top, and its fronds go
  // with the top as well as streaming out on their own: until build 1075 a palm's trunk hardly moved in a gale, nor in
  // a blast, while its fronds blew about over it)
  var bend = limp * a.x * a.x;
  if (part == 0) { bend = size * clamp(a.x / 0.3, 0.0, 1.0); limp = size; }
  if (part == 1) { bend = size + limp * max(a.x * a.x - 0.09, 0.0); }
  let lean = wf * bend;
  let dirW = wnd / max(sp, 0.01);
  p = vec3f(p.x + dirW.x * lean, p.y - lean * lean / max(2.0 * limp, 0.2) * a.x, p.z + dirW.y * lean);
  if (kind == 1) { p.y += sin(t * 2.6 + own * 31.0 + tone * 20.0) * 0.03 * (0.3 + sp * 0.12 * gust) * a.x * size; }
  // (a palm's fronds each toss on their own: the tip swings from side to side across its own frond and lifts, the
  // windward ones thrown up and back over the crown, the leeward ones streaming out with the wind)
  if (part == 1) {
    let rel = p0.xz - CROWN.xz; let fd = rel / max(length(rel), 1e-3);
    let fdw = vec2f(ca * fd.x - sa * fd.y, sa * fd.x + ca * fd.y);          // (the frond's way out, turned as the palm is)
    let fside = vec2f(-fdw.y, fdw.x);
    let ws = (1.0 - exp(-sp * gust * 0.07)) * a.x * a.x * size;
    let toss = sin(t * (2.3 + 0.9 * fract(tone * 13.7)) + tone * 41.0 + own * 17.0) * (0.25 + 0.75 * gust);
    let upw = max(-dot(fdw, dirW), 0.0);                                  // (how far it points into the wind)
    let sw = fside * toss * 0.55 * ws;
    p = vec3f(p.x + sw.x + dirW.x * upw * 0.9 * ws, p.y + (upw * 0.9 + 0.25 * toss) * ws, p.z + sw.y + dirW.y * upw * 0.9 * ws);
  }
  // gravity changed by a power: made lighter they float up, heavier they sag, and a sideways pull drags them over
  let give = bend;
  p = vec3f(p.x + gr.y * 0.05 * give, max(p.y + clamp(1.0 - gr.x, -3.0, 2.5) * 0.35 * give, 0.02 * a.x), p.z + gr.w * 0.05 * give);
  // a power's blast: a ring of force sweeping past throws a plant outward and it shakes back; a bolt striking near jolts
  // the trees round it, hardest as it strikes
  var shove = vec2f(0.0);
  for (var i = 0; i < 4; i++) {
    let rg = F.rings[i]; if (rg.w <= 0.0) { continue; }
    let d = base - rg.xy; let dl = length(d); let at = dl - rg.z;
    // (ahead of the ring it is pushed over as the ring nears; once the ring is past (bh m) it springs back, past
    // upright and back again, each swing smaller: a palm in long slow swings, the stiffer trees in quick short ones.
    // Until build 1075 it only eased back upright.)
    let bh = max(-at, 0.0);
    let ring = select(exp(-at * at / 40.0), exp(-bh / select(9.0, 14.0, part <= 1)) * cos(bh * select(0.5, 0.33, part <= 1)), at < 0.0);
    shove += d / max(dl, 0.5) * ring * rg.w;
  }
  for (var i = 0; i < 4; i++) {
    // (not a flash inside a cloud, game/powers.js SHEET: its top is 0, and nothing comes down)
    let bo = F.bolts[i]; if (bo.w <= 0.0 || F.boltx[i * 3].y < 0.5) { continue; }
    let d = base - bo.xz; let dl = length(d);
    // (thrown out at the strike, then rocking back and forth as it settles)
    shove += d / max(dl, 0.5) * (1.0 - smoothstep(4.0, 24.0, dl)) * (1.0 - bo.w) * exp(-bo.w * 2.5) * cos(bo.w * select(19.0, 13.0, part <= 1)) * 0.95;
  }
  if (dot(shove, shove) > 1e-6) {
    let wob = 1.0 + 0.35 * sin(t * 16.0 + own * 40.0 + dot(base, vec2f(0.3, 0.2)));
    let sv = clamp(shove, vec2f(-1.5), vec2f(1.5)) * bend * 0.9 * wob;
    p = vec3f(p.x + sv.x, max(p.y - dot(sv, sv) * 0.15, 0.02 * a.x), p.z + sv.y);
  }

  var world = vec3f(base.x + p.x + sin(F.cam.w * 0.8 + own * 30.0) * 0.25 * afloat, h + p.y + hang, base.y + p.z + cos(F.cam.w * 0.7 + own * 17.0) * 0.25 * afloat);
  // torn out by a black hole: it is drawn toward the hole, thinning as it goes, and does not come back
  if (taken > 0.0) {
    let k = taken * taken;
    world = mix(world, mix(vec3f(base.x, h, base.y), F.hole.xyz, step(0.001, F.hole.w)), k);
    world = mix(world, vec3f(base.x, h, base.y), step(F.hole.w, 0.001) * step(0.999, taken));
    if (taken >= 0.999) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  }
  // (moved whole by the Space power's bend at its foot, not sheared across it: wgsl/common.js toClipWhole)
  o.pos = toClipWhole(world, vec3f(base.x, h, base.y));

  // ---- colour
  var c = vec3f(0.5);
  let foot = 0.55 + 0.45 * a.x;                           // darker low down, where less light gets in
  // (the small plants: each one its own, a little greener or drier, bluer or yellower, than the next: hu; a grass
  // blade's, a reed's or an aloe leaf's own shade from its tone, which holds its way round the plant: th)
  let hu = fract(own * 7.31) - 0.5; let th = fract(tone * 7.77 + 0.13);
  if (part <= 1 || straight) { c = treeAlbedo(part, kind, tone, n0.y, a.x, own, alive, S, X); }
  else if (part == 8) {
    // an aloe: blue-green, some plants flushed red-brown as aloes in strong sun are, the outer leaves most
    c = mix(vec3f(0.16, 0.30, 0.20), vec3f(0.34, 0.47, 0.30), th) * (0.7 + 0.3 * a.x + 0.25 * foot) * (0.85 + 0.3 * own);
    c = mix(c, vec3f(0.40, 0.23, 0.15) * (0.8 + 0.3 * th), smoothstep(0.55, 0.95, fract(own * 5.37)) * (0.2 + 0.55 * smoothstep(0.1, 0.4, a.x)));
  }
  else if (part == 9) {
    // Alpine juniper: deep dark evergreen with realistic snow resting on upper surfaces where cold
    c = mix(vec3f(0.024, 0.058, 0.032), vec3f(0.062, 0.110, 0.052), tone) * (0.82 + 0.28 * own) * foot;
    c *= vec3f(1.0 + 0.12 * hu, 1.0 + 0.02 * hu, 1.0 - 0.06 * hu + 0.18 * max(-hu, 0.0));
    c = mix(c, vec3f(0.84, 0.88, 0.94), smoothstep(0.24, 0.68, n0.y + 0.15 * (tone - 0.5)) * (1.0 - smoothstep(-3.0, 1.2, S.y)) * alive * 0.88);
  }
  else if (kind == 2) {
    // scrub: muted dusty sage-olive & warm woody stems
    c = mix(mix(vec3f(0.24, 0.19, 0.11), vec3f(0.36, 0.30, 0.17), tone), vec3f(0.11, 0.18, 0.058), clamp(P.a * 0.6 + hu * 0.3, 0.0, 1.0)) * foot;
    c *= vec3f(1.0 + 0.08 * hu, 1.0, 1.0 - 0.12 * hu) * (0.9 + 0.2 * fract(own * 3.71));
    c = mix(vec3f(0.13, 0.095, 0.065) * (0.8 + 0.4 * tone), c, smoothstep(0.08, 0.42, a.x));
  }
  else {
    // grass and reeds: natural muted prairie sage-green & sunlit wheat-ochre
    c = mix(vec3f(0.40, 0.33, 0.15), vec3f(0.095, 0.19, 0.052), clamp(P.a * 1.15 + hu * 0.3, 0.0, 1.0)) * (0.78 + 0.40 * th) * foot;
    c *= vec3f(1.0 + 0.10 * hu, 1.0 + 0.03 * hu, 1.0 - 0.14 * hu);
    c = mix(c, vec3f(0.46, 0.39, 0.22) * (0.85 + 0.3 * th), smoothstep(0.55, 1.0, a.x) * (0.15 + 0.45 * (1.0 - clamp(P.a, 0.0, 1.0))) * (0.5 + fract(own * 3.31)));
    if (n0.y > 0.99) { c = mix(vec3f(0.18, 0.11, 0.055), vec3f(0.28, 0.18, 0.095), th) * (0.85 + 0.3 * own); }
  }
  // (char, and the rain's darkening of small plants; the trees have had theirs in treeAlbedo)
  if (!(part <= 1 || straight)) {
    c = mix(c, vec3f(0.035, 0.03, 0.028), clamp(X.x * 1.3, 0.0, 1.0));
    c *= 1.0 - 0.3 * clamp(S.x, 0.0, 1.0) * f32(kind >= 2);
  }

  // ---- light: the sun (leaves let it through), the sky, the land's shadow
  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  let view = normalize(F.cam.xyz - world);
  var nl = dot(n, sunDir);
  if (kind >= 1) { nl = mix(abs(nl) * 0.7 + 0.3, clamp(dot(normalize(n), sunDir) * 0.64 + 0.40, 0.05, 1.0), formK); } else { nl = clamp(nl * 0.8 + 0.2, 0.0, 1.0); }
  var lit = 1.0 - smoothstep(0.0, 1.4, Sh.x - world.y);
  if (kind >= 2) { lit *= 1.0 - 0.5 * smoothstep(0.0, 1.5, Sh.w - world.y); }          // in the shade of the palms
  let through = pow(max(dot(-view, sunDir), 0.0), 3.0) * 0.7 * f32(kind >= 1);
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * n.y);
  var col = c * (sunC * (nl + through) * lit * hotSpot(view, sunDir) + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10) * formAO;
  col += vec3f(3.2, 1.0, 0.18) * clamp(S.w, 0.0, 1.5) * (0.25 + 0.75 * a.x);          // on fire
  let distW = distance(F.cam.xyz, world);
  let cb = cloudsBetween(world, distW);
  let cloudVis = 1.0 - cb.a;
  let tau = airTau(world.y, distW);
  let T = hazeThrough(tau);
  let hz = airTint(view, 1.0 - exp(-(tau.x + tau.y + tau.z))) * (1.0 - T);
  let cs = mix(0.48, 1.0, cloudShadowQuick(world));
  o.wnrm = vec4f(normalize(n), lit);
  o.airM = vec4f(cs * T * cloudVis, formAO);
  o.airA = vec4f(hz * cloudVis + cb.rgb, distW);
  o.wpos = world;

  if (isCard) {
    // SpeedTree / UE5 alpha-cutout branch card: carry unlit biome/weather albedo + UV + layer to per-pixel PBR fs!
    var folL = 0;
    if (part == 5 || part == 9) { folL = 1; }
    else if (part == 1) { folL = 2; }
    else if (part == 15) { folL = 3; }
    else if (part == 7 || part == 2) { folL = 4; }
    else if (part == 17) { folL = 5; }
    let fireG = clamp(S.w, 0.0, 1.5) * (0.25 + 0.75 * a.x);
    o.color = c;
    o.leaf = vec4f(a.z, a.w, f32(folL), 100.0 + fireG);
    return o;
  }

  o.color = airBetween(col, world, view, distW);
  // What the fragment stage draws on a tree near enough to see it (leafC): on a trunk its bark, on small blades veins.
  var spc = -1;
  if (part <= 1) { spc = 0; } else if (pine) { spc = 1; } else if (part == 6 || part == 7) { spc = 2; } else if (jt) { spc = 3 + (part - 10) / 2; }
  var lf = vec4f(0.0);
  if (spc >= 0 && kind == 1) {
    var q = p0 * size; var sh = (1.0 - smoothstep(35.0, 140.0, toCam)) * alive * cloudVis;
    if (spc == 0 || spc == 6) {
      let cc = select(vec3f(0.03, 2.35, 0.0), CROWN, spc == 0);
      let az = atan2(p0.z - cc.z + 1e-4, p0.x - cc.x + 1e-4); let sd = vec3f(-sin(az), 0.0, cos(az));
      q = vec3f(select((a.x - 0.2) / 0.8, (a.x - 0.3) / 0.7, spc == 0), clamp(dot(n0, sd) * select(3.3, 2.0, spc == 0), -1.0, 1.0), size);
      sh = (1.0 - smoothstep(25.0, 70.0, toCam)) * alive * cloudVis * select(1.0, 0.0, spc == 0 && tone >= 0.06 && tone < 0.1);
    }
    lf = vec4f(q, f32(spc) * 2.0 + sh * 0.98);
  } else if (spc >= 0 && kind == 0) {
    lf = vec4f(n0.x, n0.z, p0.y * size, -(f32(spc) * 2.0 + 0.01 + (1.0 - smoothstep(18.0, 55.0, toCam)) * cloudVis * 0.98));
  } else if (part == 3 || part == 8) {
    let az = fract(a.y) / 0.99 * 6.2832; let sd = vec3f(-sin(az), 0.0, cos(az));
    let near = select(vec2f(5.0, 16.0), vec2f(7.0, 24.0), part == 8);
    let sh = (1.0 - smoothstep(near.x, near.y, toCam)) * alive * cloudVis * step(n0.y, 0.99);
    lf = vec4f(select(a.x, a.x / 0.4, part == 8), dot(n0, sd) / ${EDGE.toFixed(2)}, fract(own * 13.1) * 9.0 + 0.1 * size, select(16.0, 18.0, part == 8) + sh * 0.98);
  } else if (part == 2 || part == 9) {
    let sh = (1.0 - smoothstep(9.0, 32.0, toCam)) * alive * cloudVis * select(smoothstep(0.1, 0.45, a.x), 1.0, part == 9);
    lf = vec4f(p0 * size, select(14.0, 20.0, part == 9) + sh * 0.98);
  }
  o.leaf = lf;
  return o;
}
// (a value noise on the plane, the height folded in: cheap, four hashes)
fn lh(p : vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn ln2(p : vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(lh(i), lh(i + vec2f(1.0, 0.0)), u.x), mix(lh(i + vec2f(0.0, 1.0)), lh(i + vec2f(1.0, 1.0)), u.x), u.y);
}
fn h22(p : vec2f) -> vec2f { return fract(sin(vec2f(dot(p, vec2f(127.1, 311.7)), dot(p, vec2f(269.5, 183.3)))) * 43758.5453); }
// Broad leaves, each its own: on a grid of cells (sz metres), each holds one leaf, pointed at both ends, turned and set
// off its cell's middle its own way, a little longer than a cell so that they overlap; of the four nearest the one on
// top is seen (its own shade, a side folded toward the light, a pale midrib), and between them a gap into the crown.
fn broadLeaves(q : vec2f, sz : f32) -> f32 {
  let g = q / sz; let b = floor(g - 0.5);
  var top = -1.0; var sh = 0.45;
  for (var j = 0; j < 4; j++) {
    let cc = b + vec2f(f32(j & 1), f32(j >> 1u));
    let h = h22(cc);
    let d = g - (cc + 0.5 + (h - 0.5) * 0.6);
    let dv = normalize(fract(h * vec2f(7.13, 3.71)) - 0.5 + vec2f(1e-3, 0.0)); let cs = dv.x; let sn = dv.y;
    let r = vec2f(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
    let al = r.x / 0.8; let half = 0.38 * (1.0 - al * al);
    if (abs(al) < 1.0 && abs(r.y) < half && h.y > top) {
      top = h.y;
      sh = (0.74 + 0.5 * h.y) * (0.92 + 0.18 * r.y / max(half, 0.02)) * (1.0 + 0.18 * (1.0 - smoothstep(0.0, 0.05, abs(r.y))));
    }
  }
  return sh;
}
// A crown near the eye is leaves: clusters of them, some catching the light, with dark gaps between where one sees
// into the crown (two scales that do not line up, so neither shows as a lattice), and nearer still each leaf, needle or
// leaflet; a trunk is its bark. Each is drawn only where it is more than about two pixels across, and fades into the
// shade it averages to (see the vertex shader for what l holds). Far off the crown is its colour alone.
// Colab AI Round 2 WorldArt hardware-mipmapped PBR shading for tree bark & foliage (0 uniformity issues via explicit LOD!)
fn artPlant(c : vec3f, uv : vec2f, layer : i32, pxUV : f32, albW : f32, nrmW : f32) -> vec3f {
  let dim = textureDimensions(tArtAlb).x;
  if (dim < 32u) { return c; }
  let lod = clamp(log2(max(pxUV * f32(dim), 1.0)), 0.0, 8.0);
  let ta = textureSampleLevel(tArtAlb, sArt, uv, layer, lod);
  let tn = textureSampleLevel(tArtNrm, sArt, uv, layer, lod);
  let aLin = ta.rgb * ta.rgb;
  let aLum = max(dot(aLin, vec3f(0.2126, 0.7152, 0.0722)), 0.02);
  let cLum = max(dot(c, vec3f(0.2126, 0.7152, 0.0722)), 0.01);
  let pTint = c * clamp(aLum * 2.8, 0.42, 1.38);
  let pMatch = aLin * clamp((cLum / aLum) * 0.78 + 0.25, 0.35, 1.50);
  var out = mix(c, mix(pTint, pMatch, 0.42), albW);
  let nx = (tn.r * 2.0 - 1.0); let nz = (tn.g * 2.0 - 1.0);
  let sunKick = clamp(nx * F.sunDir.x + nz * F.sunDir.z, -0.75, 0.75) * nrmW;
  let ao = mix(0.46, 1.04, tn.b);
  out *= clamp((1.0 + sunKick) * ao, 0.32, 1.45);
  return out;
}
fn leafC(c : vec3f, l : vec4f, dX : vec3f, dY : vec3f) -> vec3f {
  if (abs(l.w) < 0.005) { return c; }
  if (l.w < 0.0) { return barkC(c, l, dX, dY); }
  let spc = i32(floor(l.w * 0.5 + 0.001)); let s = clamp((l.w - 2.0 * f32(spc)) / 0.98, 0.0, 1.0);
  if (s <= 0.0) { return c; }
  if (spc >= 7) { return smallC(c, l, dX, dY, spc, s); }
  if (spc == 0 || spc == 6) { return frondC(c, l, dX, dY, spc, s); }
  let px = max(length(dX), length(dY));          // metres a pixel spans on the crown
  let q = l.xz + vec2f(l.y * 0.73, -l.y * 0.41);
  let a = ln2(q * 2.3); let b = ln2(q * 5.9 + 17.0);
  var k = mix(0.62, 1.22, smoothstep(0.25, 0.75, a * 0.6 + b * 0.4)) * mix(1.0, 0.55, smoothstep(0.30, 0.12, b));
  // each leaf: laid on the face of the crown it is on (looked at from above, or from whichever side the face turns to)
  var sz = 0.2;
  if (spc == 2) { sz = 0.085; } else if (spc == 4) { sz = 0.16; } else if (spc == 5) { sz = 0.075; }
  let ng = abs(normalize(cross(dX, dY) + vec3f(0.0, 1e-6, 0.0)));
  let pq = select(select(l.xy, l.zy, ng.x > ng.z), l.xz, ng.y > 0.6);
  if (textureDimensions(tArtAlb).x >= 32u) {
    let artLayer = select(2, 3, spc == 1);
    let artSpan = select(1.45, 1.25, spc == 1);
    let artC = artPlant(c * mix(1.0, k, s * 0.55), pq / artSpan, artLayer, px / artSpan, s * 0.85, s * 0.42);
    return artC;
  }
  if (spc == 1) {
    // a pine's needles: fine streaks running out along the boughs, in tufts
    let fn0 = 1.0 - smoothstep(0.022, 0.05, px);
    if (fn0 > 0.002) {
      // (the angle round the trunk wraps once: near where it does the needles of both sides are blended, so no seam)
      let rr = length(l.xz); let th = atan2(l.z, l.x) + 3.1416; let wv = smoothstep(0.85, 1.0, th / 6.2832);
      let wob = 2.2 * ln2(vec2f(rr * 5.0, l.y * 5.0));
      let nd0 = abs(fract(th * rr / 0.045 + wob) - 0.5) * 2.0;
      let nd1 = abs(fract((th - 6.2832) * rr / 0.045 + wob) - 0.5) * 2.0;
      let nd = mix(nd0, nd1, wv);
      let tuft = 0.82 + 0.36 * ln2(l.xz * 4.0 + l.y * 1.7);
      k *= mix(1.0, mix(0.62, 1.16, smoothstep(0.15, 0.75, nd)) * tuft, fn0);
    }
  } else {
    let fl = 1.0 - smoothstep(sz * 0.22, sz * 0.5, px);
    if (fl > 0.002) { k *= mix(1.0, broadLeaves(pq, sz), fl); }
  }
  return c * mix(1.0, k, s);
}
// The small plants near the eye (l: see the vertex shader). A blade of grass or a reed's: a pale keel down its middle,
// darker edges and fine veins along it, its tip dry; an aloe's thick leaf: pale flecks in broken bands across it, pale
// teeth along its edges, its tip dry and brown; a scrub's twigs: small leaves with the shade between them; a
// juniper's sprays: fine scales, and here and there a dusty blue berry. What is finer than about two pixels fades
// into the shade it averages to.
fn smallC(c : vec3f, l : vec4f, dX : vec3f, dY : vec3f, spc : i32, s : f32) -> vec3f {
  if (spc == 8 || spc == 9) {
    let al = l.x;
    // (across it, -1..1 edge to edge: its edges' tilt runs out to nothing at the tip, so divided by what is left of
    // it there; an aloe's leaf narrows only past its middle, 0.375 along)
    let rest = max(select(1.0 - al, 1.0 - clamp((al - 0.375) / 0.625, 0.0, 1.0), spc == 9), 0.05);
    let ac = clamp(abs(l.y) / rest, 0.0, 1.0);
    let fine = 1.0 - smoothstep(0.25, 0.6, (abs(dX.y) + abs(dY.y)) / rest);
    var col = c;
    if (spc == 8) {
      let keel = 1.0 - smoothstep(0.0, 0.22, ac);
      let vein = 0.94 + 0.06 * smoothstep(0.3, 0.7, abs(fract(ac * 2.5 + 0.25) - 0.5) * 2.0);
      col = c * mix(1.0, (1.0 + 0.14 * keel) * (1.0 - 0.18 * smoothstep(0.7, 1.0, ac)) * vein, fine);
      col = mix(col, c * vec3f(1.25, 1.15, 0.8) + vec3f(0.05, 0.04, 0.02), smoothstep(0.86, 1.0, al) * 0.55);
    } else {
      // (the flecks: on a grid along the leaf and across it, a pale one in most cells, each set off its cell's middle its
      // own way, in bands that come and go along the leaf)
      let g = vec2f(al * 15.0 + 0.5 * ln2(vec2f(ac * 3.0, l.z)), ac * 3.2 + step(0.0, l.y) * 7.0 + l.z);
      let h = h22(floor(g) + vec2f(l.z * 3.1, 0.0)); let d = fract(g) - 0.5 - (h - 0.5) * 0.4;
      let band = smoothstep(0.35, 0.6, ln2(vec2f(al * 6.0, l.z * 2.0)));
      let fleck = (1.0 - smoothstep(0.18, 0.3, length(d * vec2f(1.0, 1.6)))) * step(0.3, h.x) * band;
      let dA = max(abs(dX.x), abs(dY.x));
      col = mix(c, c * 1.35 + vec3f(0.07, 0.08, 0.06), fleck * (1.0 - smoothstep(0.02, 0.05, dA)) * fine * 0.8);
      let tooth = smoothstep(0.84, 0.93, ac) * step(fract(al * 24.0 + h.y * 0.3), 0.35) * (1.0 - smoothstep(0.012, 0.03, dA));
      col = mix(col, vec3f(0.62, 0.55, 0.36), tooth * 0.7);
      col = mix(col, vec3f(0.36, 0.24, 0.14), smoothstep(0.80, 0.97, al) * 0.85);
    }
    return mix(c, col, s);
  }
  // (a scrub's, a juniper's: the leaves laid on the face of the twigs they are on, as on a crown)
  let px = max(length(dX), length(dY));
  let sz = select(0.06, 0.035, spc == 10);
  let fl = 1.0 - smoothstep(sz * 0.22, sz * 0.5, px);
  if (fl <= 0.002) { return c; }
  let ng = abs(normalize(cross(dX, dY) + vec3f(0.0, 1e-6, 0.0)));
  let pq = select(select(l.xy, l.zy, ng.x > ng.z), l.xz, ng.y > 0.6);
  var col = c * mix(1.0, broadLeaves(pq, sz), fl);
  if (spc == 10) {
    // a berry here and there: one cell in some seven of a coarser grid holds a small round dusty blue one
    let g = pq / 0.11; let h = h22(floor(g) + 31.0);
    let bd = length(fract(g) - 0.5 - (h - 0.5) * 0.5);
    col = mix(col, vec3f(0.20, 0.25, 0.36) * (0.9 + 0.3 * h.y), (1.0 - smoothstep(0.17, 0.24, bd)) * step(0.86, h.x) * fl);
  }
  return mix(c, col, s);
}
// A palm's frond, a banana's leaf (l: along it 0..1, across it -1..1, the plant's size). A palm's: a row of narrow
// leaflets each side of the rib, slanting out toward the tip, with dark gaps between (where the eye sees through to
// the shade under it) and ragged ends; a banana's: one broad blade, its veins slanting out from a pale midrib, torn
// here and there between them.
fn frondC(c : vec3f, l : vec4f, dX : vec3f, dY : vec3f, spc : i32, s : f32) -> vec3f {
  let ac = abs(l.y);
  let pxF = max(length(dX.xy), length(dY.xy));
  if (spc == 0) {
    let t = l.x * 46.0 + ac * 1.4;
    let dt = 46.0 * max(abs(dX.x), abs(dY.x)) + 1.4 * max(abs(dX.y), abs(dY.y));
    let f = fract(t);
    let rag = ln2(vec2f(floor(t) * 0.71, 3.0 + l.z * 13.0 + step(0.0, l.y) * 5.0));
    var k = select(0.38, 0.88 + 0.28 * sin(f * 3.1416) + 0.1 * (rag - 0.5), f > 0.28 && ac < 0.92 - 0.25 * rag * smoothstep(0.5, 1.0, l.x));
    k *= 1.0 + 0.16 * (1.0 - smoothstep(0.0, 0.06, ac));            // the rib, paler
    k = mix(k, 0.80, smoothstep(0.35, 0.8, dt));
    let baseC = c * mix(1.0, k, s);
    return artPlant(baseC, vec2f(l.x * 2.2, l.y * 0.85), 2, pxF * 1.5, s * 0.45, s * 0.28);
  }
  let v = l.x * 34.0 + ac * 1.1;
  let dv = 34.0 * max(abs(dX.x), abs(dY.x)) + 1.1 * max(abs(dX.y), abs(dY.y));
  let vein = 1.0 - 0.10 * (1.0 - smoothstep(0.0, 0.18, abs(fract(v) - 0.5) * 2.0 - 0.75)) * (1.0 - smoothstep(0.3, 0.7, dv));
  let tear = step(0.72, ln2(vec2f(floor(v) * 0.53, l.z * 7.0))) * step(0.25, ac) * step(fract(v), 0.12);
  var col = c * vein * (0.95 + 0.12 * ac);
  col = mix(col, c * vec3f(1.35, 1.35, 0.85), 1.0 - smoothstep(0.03, 0.08, ac));   // the midrib
  col = mix(col, c * 0.35, tear * (1.0 - smoothstep(0.3, 0.7, dv)));
  return artPlant(mix(c, col, s), vec2f(l.x * 1.8, l.y * 0.9), 2, pxF * 1.4, s * 0.50, s * 0.30);
}
// Bark (l: the trunk's outward direction there, x and z; metres up it). Round the trunk the pattern repeats a set number
// of times (furrows, streaks), so it stays put on the bark whatever the trunk's girth; dx, dy: how far one pixel moves
// round and up, so that what is finer than about two pixels fades into its average.
// (a noise round the trunk and up it that closes on itself: uu runs 0..n round it, and near where it wraps the noise
// of both ends is blended)
fn rn(uu : f32, n : f32, k : f32, y : f32) -> f32 {
  return mix(ln2(vec2f(uu * k, y)), ln2(vec2f((uu - n) * k, y)), smoothstep(0.8, 1.0, uu / n));
}
fn barkC(c : vec3f, l : vec4f, dX : vec3f, dY : vec3f) -> vec3f {
  let w = -l.w; let spc = i32(floor(w * 0.5 + 0.001)); let s = clamp((w - 0.01 - 2.0 * f32(spc)) / 0.98, 0.0, 1.0);
  if (s <= 0.0) { return c; }
  let r2 = max(dot(l.xy, l.xy), 1e-4);
  // (how fast the angle round the trunk changes across a pixel: from the outward direction's own change)
  let dA = (abs(l.x * dX.y - l.y * dX.x) + abs(l.x * dY.y - l.y * dY.x)) / r2;
  let dH = abs(dX.z) + abs(dY.z);
  let u01 = atan2(l.y, l.x) / 6.2832 + 0.5; let y = l.z;
  if (textureDimensions(tArtAlb).x >= 32u) {
    let bLayer = select(0, 1, spc == 0 || spc == 5 || spc == 6);
    let bUv = vec2f(u01 * select(2.0, 1.5, bLayer == 1), y * select(0.55, 0.65, bLayer == 1));
    let pxB = max(dA / 3.1416, dH * 0.6);
    var colA = artPlant(c, bUv, bLayer, pxB, s * 0.90, s * 0.55);
    if (spc == 1) { colA = mix(colA, colA * vec3f(1.38, 1.05, 0.76), smoothstep(3.0, 7.5, y) * 0.70); }
    if (spc == 3) { let moss = (1.0 - smoothstep(0.4, 3.5, y)) * 0.55; colA = mix(colA, vec3f(0.10, 0.17, 0.05), moss * s); }
    return colA;
  }
  var N = 9.0;
  if (spc == 0) { N = 6.0; } else if (spc == 2) { N = 7.0; } else if (spc == 3) { N = 5.0; } else if (spc == 4) { N = 12.0; } else if (spc == 5) { N = 5.0; } else if (spc == 6) { N = 12.0; }
  let uu = u01 * N; let du = dA / 6.2832 * N;
  let fineU = 1.0 - smoothstep(0.25, 0.55, du); let fineY = 1.0 - smoothstep(0.08, 0.2, dH);
  var col = c;
  if (spc == 0) {
    // a palm's trunk: rings where old fronds fell, close together, a little wavy, and fibres between
    let r = abs(fract(y / 0.21 + 0.06 * sin(uu * 6.2832)) - 0.5) * 2.0;
    let fib = 0.94 + 0.12 * rn(uu, N, 3.0, y * 9.0);
    col = c * mix(1.0, mix(0.62, 1.1, smoothstep(0.12, 0.5, r)), fineY) * mix(1.0, fib, fineU);
  } else if (spc == 1 || spc == 2) {
    // a pine's: deep furrows between long plates, the plates broken across, and orange higher up the trunk; a thorn
    // tree's: rougher, fissured close
    let sh = select(1.3, 2.4, spc == 2);
    let fu = abs(fract(uu + 0.4 * rn(uu, N, 0.6, y * sh)) - 0.5) * 2.0;
    let plates = rn(uu, N, 1.2, y * 2.6 * sh);
    let fk = mix(0.42, 1.14, smoothstep(0.15, 0.55, fu)) * (0.86 + 0.28 * plates);
    col = c * mix(1.0, fk, fineU * mix(0.6, 1.0, fineY));
    if (spc == 1) { col = mix(col, col * vec3f(1.45, 1.05, 0.72), smoothstep(3.0, 7.5, y) * 0.8); }
  } else if (spc == 3 || spc == 4) {
    // the jungle's: smooth, pale grey, blotched with lichen, faint rings of pores across it; the canopy tree's mossy low
    // down; the emergent's streaked up and down
    let bl = rn(uu, N, 0.9, y * 1.1);
    col = mix(c, vec3f(0.58, 0.60, 0.52), smoothstep(0.6, 0.82, bl) * 0.55 * fineU);
    let pores = 1.0 - 0.12 * (1.0 - smoothstep(0.0, 0.25, abs(fract(y * 5.0 + 0.4 * bl) - 0.5) * 2.0 - 0.6)) * fineY;
    col *= pores;
    if (spc == 3) { let moss = (1.0 - smoothstep(0.4, 3.5, y)) * smoothstep(0.35, 0.65, rn(uu, N, 0.6, y * 0.9 + 3.0)); col = mix(col, vec3f(0.10, 0.17, 0.05), moss * 0.75); }
    else { col *= mix(1.0, 0.86 + 0.28 * rn(uu, N, 3.0, y * 0.22), fineU); }
  } else if (spc == 5) {
    // a tree fern's: shaggy, the scars of old fronds in a lattice of diamonds
    let dd = abs(fract(uu + y * 2.4) - 0.5) + abs(fract(uu - y * 2.4) - 0.5);
    col = c * mix(1.0, mix(0.5, 1.18, smoothstep(0.25, 0.6, dd)), fineU * fineY);
  } else {
    // a banana's stem: the sheaths' fibres up and down it, green, with dry brown patches
    col = c * mix(1.0, 0.86 + 0.28 * rn(uu, N, 2.5, y * 0.35), fineU);
    col = mix(col, vec3f(0.30, 0.22, 0.12), smoothstep(0.66, 0.86, rn(uu, N, 0.7, y * 1.6)) * 0.7);
  }
  return mix(c, col, s);
}
// High-detail procedural SpeedTree botanical branch-card synthesizer (active instantly before foliage_v1.bin loads or ?aaa=0!)
struct FolSample { rgb : vec3f, alpha : f32, nx : f32, nz : f32, ao : f32, sss : f32, twig : f32 }
fn leafOval(p : vec2f, c : vec2f, dir : vec2f, len : f32, wid : f32) -> vec3f {
  let d = p - c;
  let u = dot(d, dir) / len;
  let s = (d.x * -dir.y + d.y * dir.x) / wid;
  if (u < 0.0 || u > 1.0) { return vec3f(0.0); }
  let env = sin(u * 3.14159) * (0.82 + 0.30 * (1.0 - u));
  let inside = smoothstep(env + 0.06, env - 0.06, abs(s));
  let vein = 0.5 + 0.5 * sin((u * 8.0 - abs(s) * 2.4) * 3.14159);
  return vec3f(inside, clamp(s / max(env, 0.08), -1.0, 1.0), vein);
}
fn procFolCard(uv : vec2f, layer : i32) -> FolSample {
  let px = uv.x * 2.0 - 1.0; let py = 1.0 - uv.y; // px: -1..+1 across, py: 0 (base) -> 1 (tip)
  let p = vec2f(px, py); let ax = abs(px);
  var alpha = 0.0; var nx = 0.0; var nz = 0.0; var ao = 1.0; var sss = 0.72; var twig = 0.0; var tone = 1.0;
  if (layer == 2) {
    // Date palm feathered frond: crisp separated spiky leaflets slanting out from a pale arching rachis
    let env = smoothstep(0.0, 0.14, py) * (1.0 - 0.85 * pow(py, 1.8));
    let rib = smoothstep(0.055 * (1.0 - 0.55 * py), 0.025 * (1.0 - 0.55 * py), ax) * step(py, 0.96);
    let t = py * 34.0 + ax * 1.55; let f = fract(t);
    let rag = ln2(vec2f(floor(t) * 0.73, step(0.0, px) * 5.0 + 1.3));
    let reach = env * (0.98 - 0.24 * rag);
    let lf = smoothstep(0.24, 0.40, f) * smoothstep(0.96, 0.82, f) * smoothstep(reach + 0.04, reach - 0.04, ax);
    alpha = max(rib, lf);
    nx = (f - 0.5) * 0.9 * lf; nz = sign(px) * 0.35;
    tone = select(0.84 + 0.32 * sin(f * 3.1416), 1.18, rib > 0.5);
    ao = mix(0.72, 1.05, smoothstep(0.0, 0.55, ax)); sss = select(0.78, 0.15, rib > 0.5); twig = rib * 0.5;
  } else if (layer == 3) {
    // Tropical jungle tree fern: lacy feathered pinnae with scalloped sub-lobes & open sky gaps
    let env = sin(pow(clamp(py, 0.0, 1.0), 0.72) * 3.14159);
    let rib = smoothstep(0.040 * (1.0 - 0.65 * py), 0.018 * (1.0 - 0.65 * py), ax) * step(py, 0.96);
    let t = py * 24.0 + ax * 1.15; let f = fract(t);
    let sub = 0.62 + 0.38 * sin(ax * 26.0);
    let pin = smoothstep(0.18, 0.34, f) * smoothstep(0.94, 0.78, f) * smoothstep(env * 0.96 + 0.04, env * 0.96 - 0.05, ax) * smoothstep(0.22, 0.55, sub + 0.35 * (1.0 - abs(f - 0.56) * 2.0));
    alpha = max(rib, pin);
    nx = (f - 0.5) * 0.8; nz = (sub - 0.5) * 0.5;
    tone = 0.88 + 0.28 * sub; ao = 0.75 + 0.28 * py; sss = 0.88; twig = rib * 0.6;
  } else if (layer == 5) {
    // Tropical banana paddle blade: broad translucent lamina with lateral veins & natural wind-torn open slits
    let env = 0.94 * pow(sin(clamp(py, 0.001, 0.999) * 3.14159), 0.58);
    let blade = smoothstep(env + 0.04, env - 0.04, ax);
    let rib = smoothstep(0.055, 0.02, ax);
    let v = py * 28.0 + ax * 1.1; let fv = fract(v);
    let tear = step(0.68, lh(vec2f(floor(v) * 1.37, step(0.0, px) * 7.0))) * step(0.20, ax) * smoothstep(0.24, 0.10, fv);
    alpha = max(rib, blade * (1.0 - tear));
    nx = sin(fv * 6.2832) * 0.35; nz = sign(px) * 0.25;
    tone = select(0.92 + 0.14 * sin(fv * 6.2832), 1.30, rib > 0.5);
    ao = 0.85 + 0.18 * ax; sss = select(0.85, 0.25, rib > 0.5);
  } else if (layer == 1) {
    // Alpine Norway Spruce drooping bough spray: central dark woody bough + 4 feathered lateral needle sub-twigs!
    let stem = smoothstep(0.048 * (1.0 - 0.68 * py), 0.018 * (1.0 - 0.68 * py), ax) * step(py, 0.93);
    let d1 = abs((ax - 0.03) * 0.72 - (py - 0.18) * 0.69);
    let d2 = abs((ax - 0.03) * 0.66 - (py - 0.44) * 0.75);
    let bough = max(stem, max(smoothstep(0.028, 0.010, d1) * step(0.16, py) * step(py, 0.74),
                              smoothstep(0.025, 0.009, d2) * step(0.42, py) * step(py, 0.88)));
    // Full lush feathery evergreen bough silhouette with deep fine needle fringe & realistic sky gaps
    let env = smoothstep(0.02, 0.18, py) * smoothstep(1.0, 0.86, py) * (0.98 - 0.24 * py * py);
    let n1 = 0.5 + 0.5 * sin((py * 54.0 - ax * 22.0) * 3.14159);
    let n2 = 0.5 + 0.5 * sin((py * 35.0 - ax * 30.0 + 1.4) * 3.14159);
    let n3 = ln2(vec2f(px * 9.0, py * 11.0));
    let lobeW = env * (0.76 + 0.26 * n3 + 0.14 * max(n1, n2));
    let subFork1 = smoothstep(0.22 + 0.06 * n1, 0.12, d1) * step(0.14, py) * step(py, 0.82);
    let subFork2 = smoothstep(0.19 + 0.05 * n2, 0.10, d2) * step(0.38, py) * step(py, 0.92);
    let coreNeedle = smoothstep(lobeW + 0.06, lobeW - 0.06, ax) * smoothstep(0.24, 0.56, max(n1, n2) * 0.6 + n3 * 0.4 + 0.44 * (1.0 - ax / max(lobeW, 0.12)));
    let needles = max(coreNeedle, max(subFork1, subFork2) * smoothstep(0.18, 0.48, max(n1, n2) + 0.30));
    alpha = max(bough, needles);
    twig = bough * (1.0 - needles * 0.35);
    nx = (n1 - 0.5) * 0.95; nz = (n2 - 0.5) * 0.85;
    tone = 0.72 + 0.42 * (0.55 * max(n1, n2) + 0.45 * n3);
    ao = mix(0.56, 1.08, clamp(ax / max(env, 0.14) * 0.55 + py * 0.45, 0.0, 1.0)); sss = 0.38 * (1.0 - twig);
  } else if (layer == 4) {
    // Savanna umbrella-thorn acacia / scrub: fine forked woody twigs + feathery bipinnate horizontal canopy spray!
    let t0 = smoothstep(0.028 * (1.0 - 0.6 * py), 0.010, ax) * step(py, 0.78);
    let tL = smoothstep(0.022, 0.008, abs((px + 0.04) * 0.78 + (py - 0.24) * 0.62)) * step(0.22, py) * step(py, 0.82) * step(px, 0.02);
    let tR = smoothstep(0.022, 0.008, abs((px - 0.04) * 0.78 - (py - 0.30) * 0.62)) * step(0.28, py) * step(py, 0.86) * step(-0.02, px);
    twig = max(t0, max(tL, tR));
    let env = smoothstep(0.06, 0.26, py) * smoothstep(1.0, 0.78, py) * smoothstep(0.99, 0.44, ax);
    let cl1 = ln2(vec2f(px * 6.5, py * 7.5)); let cl2 = ln2(vec2f(px * 19.0 + 4.1, py * 21.0 - 2.3));
    let pin = smoothstep(0.40, 0.56, cl1 * 0.55 + cl2 * 0.45 + env * 0.42 - 0.14);
    alpha = max(twig, pin * smoothstep(0.04, 0.20, env));
    nx = (cl2 - 0.5) * 1.1; nz = (cl1 - 0.5) * 0.9;
    tone = 0.76 + 0.40 * cl2; ao = 0.64 + 0.38 * cl1; sss = 0.55 * (1.0 - twig);
  } else {
    // Broadleaf / Kapok (layer 0): forked dark woody bough + 18 lush overlapping veined leaves filling a rich organic bough spray!
    let stem = smoothstep(0.032 * (1.0 - 0.68 * py), 0.012, ax) * step(py, 0.84);
    let fL = smoothstep(0.022, 0.008, abs((px + 0.03) * 0.74 + (py - 0.26) * 0.67)) * step(0.24, py) * step(py, 0.72) * step(px, 0.0);
    let fR = smoothstep(0.022, 0.008, abs((px - 0.03) * 0.74 - (py - 0.30) * 0.67)) * step(0.28, py) * step(py, 0.76) * step(0.0, px);
    let wood = max(stem, max(fL, fR));
    var lA = 0.0; var lV = 0.5; var lS = 0.0; var lT = 1.0; var lDepth = 0.6;
    var LP = array<vec4f, 18>(
      vec4f( 0.00, 0.66,  0.03, 0.99), vec4f(-0.08, 0.58, -0.52, 0.85), vec4f( 0.08, 0.60,  0.50, 0.86),
      vec4f(-0.05, 0.42, -0.78, 0.62), vec4f( 0.05, 0.44,  0.76, 0.64), vec4f(-0.04, 0.24, -0.86, 0.50),
      vec4f( 0.04, 0.26,  0.86, 0.50), vec4f(-0.34, 0.52, -0.42, 0.90), vec4f( 0.34, 0.54,  0.42, 0.90),
      vec4f(-0.36, 0.32, -0.72, 0.69), vec4f( 0.36, 0.34,  0.72, 0.69), vec4f(-0.24, 0.16, -0.82, 0.56),
      vec4f( 0.24, 0.18,  0.82, 0.56), vec4f(-0.48, 0.42, -0.66, 0.75), vec4f( 0.48, 0.44,  0.66, 0.75),
      vec4f(-0.18, 0.64, -0.32, 0.94), vec4f( 0.18, 0.65,  0.32, 0.94), vec4f( 0.00, 0.36,  0.05, 0.99)
    );
    for (var i = 0; i < 18; i++) {
      let d4 = LP[i];
      let len = select(0.36, 0.44, i < 7); let wid = select(0.18, 0.22, i < 7);
      let hit = leafOval(p, d4.xy, normalize(d4.zw), len, wid);
      if (hit.x > lA) {
        lA = hit.x; lS = hit.y; lV = hit.z;
        let fi = f32(i) / 18.0;
        lT = 0.76 + 0.36 * fract(fi * 4.3 + 0.2);
        lDepth = 0.56 + 0.46 * (1.0 - fi * 0.65);
      }
    }
    alpha = max(wood, lA);
    twig = wood * (1.0 - lA * 0.85);
    nx = lS * 0.78 + (lV - 0.5) * 0.35; nz = (lV - 0.5) * 0.55;
    tone = lT; ao = lDepth; sss = 0.72 * (1.0 - twig);
  }
  let baseTint = mix(vec3f(tone), vec3f(0.22, 0.15, 0.095), twig);
  return FolSample(baseTint, alpha, nx, nz, ao, sss, twig);
}

// Per-pixel Unreal Engine 5 Two-Sided Foliage PBR + Alpha-Cutout + Marigold Normal Mapping + Natural Subsurface Glow!
fn shadePlant(v : VOut) -> vec4f {
  // Always compute screen-space derivatives in 100% uniform control flow BEFORE any branch or discard!
  let dX = dpdx(v.leaf.xyz); let dY = dpdy(v.leaf.xyz);
  let isCard = v.leaf.w >= 50.0;
  if (!isCard) {
    return vec4f(leafC(v.color, v.leaf, dX, dY), 1.0);
  }
  // a.z = u (0 base -> 1 tip) -> v.leaf.x; a.w = vv (0 left -> 1 right) -> v.leaf.y.
  // Align cardUV.x = across (left->right) and cardUV.y = 1 - u (1 at bottom stem -> 0 at top tip)!
  let cardUV = vec2f(v.leaf.y, 1.0 - v.leaf.x);
  let layer = clamp(i32(v.leaf.z + 0.5), 0, 5);
  let distW = v.airA.w;
  let cut = mix(0.46, 0.32, smoothstep(55.0, 200.0, distW));
  let dim = textureDimensions(tFolAlb).x;

  var alb = v.color; var nx = 0.0; var nz = 0.0; var microAO = 1.0; var sssMask = 0.62;
  if (dim >= 32u) {
    // foliage_v2.bin: clean centered isolated horizontal boughs & single fronds (full 0..1 UV, zero crop hacks!)
    let pxUV = max(length(dX.xy), length(dY.xy));
    let lod = clamp(log2(max(pxUV * f32(dim), 1.0)), 0.0, 8.0);
    let ta = textureSampleLevel(tFolAlb, sFol, cardUV, layer, lod);
    if (ta.a < cut) { return vec4f(0.0, 0.0, 0.0, 0.0); }
    let tn = textureSampleLevel(tFolNrm, sFol, cardUV, layer, lod);
    let aLin = ta.rgb * ta.rgb;
    let aLum = max(dot(aLin, vec3f(0.2126, 0.7152, 0.0722)), 0.018);
    let cLum = max(dot(v.color, vec3f(0.2126, 0.7152, 0.0722)), 0.01);
    let isLeaf = smoothstep(0.012, 0.11, ta.g - max(ta.r, ta.b) * 0.80);
    let pMatch = aLin * clamp((cLum / aLum) * 0.72 + 0.35, 0.38, 1.55);
    let leafAlb = mix(v.color * clamp(aLum * 2.5, 0.42, 1.40), pMatch, 0.62);
    alb = mix(aLin * 0.90, leafAlb, isLeaf);
    let snowish = smoothstep(0.48, 0.80, min(v.color.r, min(v.color.g, v.color.b)));
    alb = mix(alb, v.color, snowish * 0.86);
    nx = tn.r * 2.0 - 1.0; nz = tn.g * 2.0 - 1.0;
    microAO = mix(0.44, 1.06, tn.b);
    sssMask = tn.a * isLeaf;
  } else {
    let pf = procFolCard(cardUV, layer);
    if (pf.alpha < cut) { return vec4f(0.0, 0.0, 0.0, 0.0); }
    alb = mix(v.color * pf.rgb, pf.rgb, pf.twig * 0.88);
    nx = pf.nx; nz = pf.nz; microAO = pf.ao; sssMask = pf.sss;
  }

  // Tangent-space normal perturbation over SpeedTree smooth transferred crown normal (ZERO flat card seams!)
  let wn0 = normalize(v.wnrm.xyz);
  let refUp = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(wn0.y) > 0.92);
  let tg = normalize(cross(refUp, wn0)); let bt = cross(wn0, tg);
  let nrmFade = 1.0 - smoothstep(45.0, 150.0, distW);
  let N = normalize(wn0 + (tg * nx + bt * nz) * 0.62 * nrmFade);

  // Per-pixel crisp snow dusting on upward-facing pine needle ridges (leaves underside needles rich dark spruce green!)
  if (layer == 1) {
    let snowAmt = smoothstep(0.35, 0.78, min(v.color.r, min(v.color.g, v.color.b)));
    if (snowAmt > 0.02) {
      let ridgeSnow = smoothstep(0.14, 0.62, N.y + 0.15 * (microAO - 0.75)) * snowAmt;
      alb = mix(vec3f(0.025, 0.062, 0.036) * (0.75 + 0.45 * microAO), vec3f(0.84, 0.88, 0.94), ridgeSnow);
    }
  }

  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  let view = normalize(F.cam.xyz - v.wpos);
  let lit = v.wnrm.w;
  let formAO = v.airM.w;
  let nl = clamp(dot(N, sunDir) * 0.74 + 0.28, 0.04, 1.0);
  // Subtle physically-grounded sunlit backlit translucency ONLY when viewing toward the sun (NO neon yellow wash!)
  let back = pow(clamp(dot(-view, sunDir), 0.0, 1.0), 3.4) * 0.68 + max(dot(-N, sunDir), 0.0) * 0.14;
  let sss = vec3f(0.82, 0.98, 0.36) * (back * sssMask * lit);
  let H = normalize(sunDir + view);
  let spec = pow(max(dot(N, H), 0.0), 30.0) * 0.14 * lit * (0.25 + 0.75 * sssMask) * nrmFade;
  let skyL = mix(F.pal[5].rgb * 0.18 + F.skyHorizon.rgb * 0.12, F.skyTop.rgb * 0.88 + F.skyHorizon.rgb * 0.20, 0.5 + 0.5 * N.y);
  let bounce = sunC * vec3f(0.65, 0.44, 0.24) * 0.07 * (0.6 + 0.4 * (1.0 - max(N.y, 0.0)));
  var col = (alb * (sunC * (nl * lit * hotSpot(view, sunDir) + sss) + skyL + bounce) + sunC * spec) * (formAO * microAO);
  let fireG = max(v.leaf.w - 100.0, 0.0);
  col += vec3f(3.2, 1.0, 0.18) * fireG;
  if (F.fx.w > 0.0) { col = timeTint(col, v.wpos.xz); }
  col = col * v.airM.rgb + v.airA.rgb;
  if (F.fx.z > 0.0) { col = fogBanks(col, view, distW); }
  return vec4f(col, 1.0);
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let r = shadePlant(v);
  if (r.a < 0.5) { discard; }
  return vec4f(r.rgb, 1.0);
}
`;

// ---- Trees' shadows on the ground.
// Seen from high up a wood without shadows is flat: crowns pasted on the land. Each tree drawn one by one casts its own
// shadow, a soft patch laid on the ground after the land is drawn (as the villagers' are, wgsl/folk.js SHADOWS): the
// crown's, thrown away from the sun by its height, and a thin line for the trunk joining it to the foot. One flat quad
// per tree, six corners, its kind picked by which six corners are drawn (first vertex = 6 x its kind; the shape table
// SP). Shown only while the tree itself is (the same let-go as PLANTS), not where the land or a cloud already shades
// that ground, and none where the crowns' own dappled shade already lies (near, under a closed wood: they would only
// darken it twice, and cost the most there). Burnt crowns cast
// less and stumps only a stub; felled or torn out, nothing.
export const TREE_SHADOWS = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(4) var tSh : texture_2d<f32>;
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(8) var tE : texture_2d<f32>;
${FIELD_READ}
${SKY}
${PALM_VARY}
struct TOut { @builtin(position) pos : vec4f, @location(0) q : vec2f,
  @location(1) @interpolate(flat) c : vec4f,      // the crown's shadow: where its near and far ends fall (from the foot, m)
  @location(2) @interpolate(flat) r : vec4f,      // its half-widths at those ends; the trunk's half-width; how dark
  @location(3) @interpolate(flat) t : vec4f,      // where the trunk's shadow ends (from the foot); how soft (m); fronds
  @location(4) @interpolate(flat) s : vec4f }     // the fronds' turn; how solid the crown is
// Per kind, for a tree of size 1 (metres): trunk top, trunk half-width, crown bottom, crown top | crown half-width at
// the bottom, at the top, fronds (0: a closed crown), how solid. Palm, pine, thorn, canopy tree, emergent, tree fern,
// banana (as BUILD makes them: a palm's crown leans out over CROWN, a pine is a cone from its lowest boughs to its tip).
const SP = array<vec4f, 14>(
  vec4f(${CROWN[1].toFixed(2)}, 0.24, 6.6, 9.6), vec4f(4.6, 4.2, 14.0, 0.62),
  vec4f(1.3, 0.14, 1.2, 9.1), vec4f(2.3, 0.10, 0.0, 0.88),
  vec4f(4.7, 0.17, 4.4, 6.4), vec4f(4.4, 4.1, 0.0, 0.80),
  vec4f(8.6, 0.30, 8.4, 14.0), vec4f(5.0, 4.4, 0.0, 0.88),
  vec4f(24.3, 0.45, 24.4, 29.8), vec4f(9.2, 8.4, 0.0, 0.82),
  vec4f(3.4, 0.10, 3.1, 4.4), vec4f(2.7, 2.5, 9.0, 0.60),
  vec4f(2.4, 0.12, 2.3, 4.3), vec4f(2.4, 2.1, 8.0, 0.66));
const TALL = array<f32, 7>(7.0, 7.0, 7.0, ${TREE_TALL.broadleaf.toFixed(1)}, ${TREE_TALL.kapok.toFixed(1)}, ${TREE_TALL.fern.toFixed(1)}, ${TREE_TALL.banana.toFixed(1)});
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) inst : vec4f) -> TOut {
  var o : TOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
  let sp = min(i32(vid / 6u), 6); let cr = vid % 6u;
  let base = inst.xy; let size = inst.z; let own = inst.w;
  let sd = F.sunDir.xyz;
  let sunUp = smoothstep(0.04, 0.22, sd.y);
  if (sunUp <= 0.0 || size <= 0.0) { return o; }
  let h = fieldBilinear(tH, base).r;
  let toCam = distance(vec3f(base.x, h, base.y), F.cam.xyz);
  let mpp = toCam * F.misc.w * max(F.fine.w, 1.0);
  let shown = smoothstep(${FAR_ON ? FAR_PX.min.toFixed(1) : '2.5'}, ${FAR_ON ? (FAR_PX.min + 1).toFixed(1) : '5.0'}, TALL[sp] * size / max(mpp, 1e-4));
  if (shown <= 0.0) { return o; }
  let uv = base / F.map.x;
  let X = textureSampleLevel(tX, sLin, uv, 0.0);
  let marks = textureSampleLevel(tE, sLin, uv, 0.0);
  if (marks.w > 0.01) { return o; }                       // being torn out by a black hole
  let standing = 1.0 - smoothstep(0.05, 0.5, marks.z);    // felled flat: it lies on the ground, no shadow of its own
  let alive = clamp(X.y * 3.5, 0.0, 1.0);
  let burnt = smoothstep(0.7, 1.0, X.x) * (1.0 - clamp(X.y * 6.0, 0.0, 1.0));
  let A = SP[sp * 2]; let B = SP[sp * 2 + 1];
  // (a thorn tree and the jungle's stand taller or lower, wider or narrower, and lean, as PLANTS makes them)
  var hv = 1.0; var lk = 0.0;
  if (sp >= 2) { hv = 0.84 + 0.36 * fract(own * 13.71); lk = (fract(own * 29.31) - 0.5) * select(0.18, 0.34, sp == 2); }
  let wv = 1.0 / sqrt(hv);
  let ys = size * hv * mix(1.0, 0.10, burnt);
  let cw = size * wv * mix(0.30, 1.0, alive) * (1.0 - burnt);
  let ang = own * 6.2832; let ax = vec2f(cos(ang), sin(ang));     // its own +x, turned as the tree is
  // where a point on the tree's middle at height y (size 1) stands over the ground, and where its shadow falls
  let hl = length(sd.xz); let away = select(vec2f(1.0, 0.0), -sd.xz / max(hl, 1e-4), hl > 1e-3);
  let cot = min(hl / max(sd.y, 0.05), 2.6);
  // (a palm's crown leans out over CROWN, as far as its own build has it: palmVary)
  var pv = vec3f(1.0); if (sp == 0) { pv = palmVary(own); }
  let pal = select(0.0, ${CROWN[0].toFixed(2)} / (${CROWN[1].toFixed(2)} * ${CROWN[1].toFixed(2)}), sp == 0) * pv.y;
  let yT = A.x * ys * pv.x; let y0 = A.z * ys * pv.x; let y1 = A.w * ys * pv.x;
  let T1 = ax * (yT * hv * lk + pal * A.x * A.x * size) + away * yT * cot;
  let C0 = ax * (y0 * hv * lk + pal * A.z * A.z * size) + away * y0 * cot;
  let C1 = ax * (y1 * hv * lk + pal * A.w * A.w * size) + away * y1 * cot;
  let r0 = B.x * cw; let r1 = B.y * cw; let wt = A.y * size * wv;
  // (soft: leaves let light through at the rim, and the farther the shadow falls from what casts it, the softer)
  let soft = 0.18 + 0.05 * (y0 + y1) * 0.5 * (1.0 + cot);
  // the quad: what the trunk's and the crown's shadows cover, in the frame of the sun's way along the ground
  let side = vec2f(-away.y, away.x);
  let rm = max(r0, r1) + soft;
  let u0 = min(min(0.0, dot(T1, away)) - wt, min(dot(C0, away), dot(C1, away)) - rm) - soft;
  let u1 = max(max(0.0, dot(T1, away)) + wt, max(dot(C0, away), dot(C1, away)) + rm) + soft;
  let v0 = min(min(0.0, dot(T1, side)) - wt, min(dot(C0, side), dot(C1, side)) - rm) - soft;
  let v1 = max(max(0.0, dot(T1, side)) + wt, max(dot(C0, side), dot(C1, side)) + rm) + soft;
  // how dark: not where the land's or a cloud's shadow already lies, nor under a closed wood's dappled shade near by
  let mid = base + (C0 + C1) * 0.5;
  let Sh = textureSampleLevel(tSh, sLin, mid / F.map.x, 0.0);
  let g = Sh.x - Sh.y;
  let leafy = smoothstep(0.0, 2.5, Sh.w - g) * (1.0 - smoothstep(0.7, 1.8, mpp));
  let midPos = vec3f(mid.x, g, mid.y);
  let dark = 0.64 * sunUp * shown * standing * (1.0 - smoothstep(0.08, 1.5, Sh.y)) * cloudShadowQuick(midPos) * (1.0 - leafy) * (1.0 - cloudsBetween(midPos, distance(F.cam.xyz, midPos)).a);
  if (dark < 0.01) { return o; }
  var off = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
  let k = off[cr];
  let rel = away * mix(u0, u1, k.x) + side * mix(v0, v1, k.y);
  let xz = base + rel;
  // (laid on the ground at each corner, lifted a little more the wider it is, so a hump between corners does not cut it)
  let span = max(u1 - u0, v1 - v0);
  o.pos = toClip(vec3f(xz.x, fieldBilinear(tH, xz).r + 0.06 + 0.012 * span, xz.y));
  o.pos.z *= 1.004;
  o.q = rel; o.c = vec4f(C0, C1); o.r = vec4f(r0, r1, wt, dark); o.t = vec4f(T1, soft, B.z * alive * (1.0 - burnt)); o.s = vec4f(own * 6.2832, B.w * mix(0.55, 1.0, alive), 0.0, 0.0);
  return o;
}
fn capsule(q : vec2f, a : vec2f, b : vec2f, ra : f32, rb : f32) -> f32 {
  let ba = b - a; let t = clamp(dot(q - a, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(q - a - ba * t) - mix(ra, rb, t);
}
@fragment fn fs(v : TOut) -> @location(0) vec4f {
  let px = max(length(fwidth(v.q)), 0.01);
  let soft = v.t.z + px;
  var dc = capsule(v.q, v.c.xy, v.c.zw, v.r.x, v.r.y);
  if (v.t.w > 0.5) {
    // fronds: a star of them, each a lobe (a palm's, a fern's, a banana's), turned as the plant is
    let m = (v.c.xy + v.c.zw) * 0.5; let L = v.c.zw - v.c.xy; let ll = length(L);
    var d = v.q - m;
    if (ll > 1e-3) { let dl = L / ll; let al = dot(d, dl); d -= dl * al * (ll * 0.5 / (v.r.x + ll * 0.5)); }
    let th = atan2(d.y, d.x) - v.s.x;
    let lobe = pow(abs(cos(th * v.t.w * 0.5)), 1.6);
    // (the fronds blur into a round patch where a pixel covers more than a frond is wide)
    let k = mix(0.38 + 0.62 * lobe, 0.8, smoothstep(0.15, 0.6, px / max(v.r.x, 0.1) * 4.0));
    dc = length(d) - v.r.x * k;
  }
  let kc = (1.0 - smoothstep(-soft, soft, dc)) * v.s.y;
  // the trunk: a thin line, faded out where it is thinner than a pixel (it would only flicker)
  let dt = capsule(v.q, vec2f(0.0), v.t.xy, v.r.z, v.r.z * 0.6);
  let kt = (1.0 - smoothstep(-px * 0.5, px * 0.5 + 0.04, dt)) * clamp(v.r.z * 2.5 / px, 0.0, 1.0) * 0.85;
  let a = v.r.w * max(kc, kt);
  return vec4f(0.0, 0.0, 0.0, a);
}
`;

// ---- Trees from afar: one lit shape a tree (see FAR_PX). A card through the crown's middle, turned to face the eye;
// on it the crown as the eye sees it, lit as PLANTS lights a crown from a way off (crownForm: the sunward side bright,
// the side away and the underside darker), and the trunk below it, where it is wide enough to see. A palm's crown is
// its fronds (as its far mesh has them: each a ribbon along its arching rib, the nearest one seen), a thorn tree's its
// pads (each a flattened ball, the nearest seen, sky between them); the other kinds' a ball flattened or drawn out as
// the kind's crown is (a pine's a cone). Until build 1073 a palm's and a thorn tree's were balls too: from the second
// row on, an oasis was green discs on sticks. The tree leans, stands taller or lower, and is coloured (treeAlbedo) as
// its mesh is, so the hand-over does not show.
// Instance: as PLANTS. The first vertex picks the kind: 6 x its number in FT.
// (what of a palm's crown a card draws: PALM_FAR's fronds, each CARD_SEGS segments, from where the fronds spring; and
// its bounds. A thorn tree's: THORN_PADS, the undersides flatter as the mesh's are)
const CARD_SEGS = 4;
const PALM_CARD = (() => {
  const fronds = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const fi of PALM_FAR) {
    const fr = PALM_FRONDS[fi], pts = [];
    frondPath(fr, CARD_SEGS).forEach(([x, y, z], s) => {
      const p = [x - CROWN[0], y - CROWN[1], z - CROWN[2]];
      pts.push([...p, frondHalf(fr, s / CARD_SEGS) * FAR_FROND_W * (fr.dead ? -1 : 1)]);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    });
    // (a ball round it all, so that a point of the card far from it skips it at the cost of one test)
    const c = [0, 1, 2].map(k => (Math.min(...pts.map(p => p[k])) + Math.max(...pts.map(p => p[k]))) / 2);
    const r = Math.max(...pts.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + Math.abs(p[3])));
    fronds.push({ side: [-Math.sin(fr.az), Math.cos(fr.az)], pts, ball: [...c, r] });
  }
  const mid = lo.map((l, k) => (l + hi[k]) / 2);
  const rb = Math.max(...fronds.flatMap(f => f.pts.map(p => Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]) + Math.abs(p[3]))));
  return { fronds, mid, rb };
})();
const THORN_CARD = (() => {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const pads = THORN_PADS.map(([x, y, z, rx, ry]) => [x, y + 0.225 * ry, z, rx, 0.775 * ry]);
  for (const [x, y, z, rx, ry] of pads) { const r = [rx, ry, rx], c = [x, y, z]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c[k] - r[k]); hi[k] = Math.max(hi[k], c[k] + r[k]); } }
  const mid = lo.map((l, k) => (l + hi[k]) / 2);
  const rb = Math.max(...pads.map(([x, y, z, rx, ry]) => Math.hypot(x - mid[0], y - mid[1], z - mid[2]) + Math.max(rx, ry)));
  return { pads, mid, rb };
})();
const f3 = v => v.map(x => x.toFixed(3)).join(', ');
const CARD_WGSL = /* wgsl */`
// A palm's crown on its card: the fronds' ribs, seen from here. k: the point on the card, where the fronds spring
// on it, the card's right and up and the way to the eye in the palm's own frame (right and up scaled to the crown's
// size), a pixel, how much the fronds hang (palmVary)
struct FCtx { q : vec2f, oq : vec2f, rl : vec3f, ul : vec3f, dl : vec3f, sc : f32, px : f32, dv : f32, wv : vec2f }
struct FHit { z : f32, dir : vec3f, side : vec3f, u : f32, dead : f32, p : vec3f }
fn ribSeg(h : ptr<function, FHit>, k : FCtx, a : vec4f, b : vec4f, wa : f32, wb : f32, ua : f32, ub : f32, side : vec3f, app : f32) {
  // (hanging as the palm's fronds hang, and streaming with the wind as they do, past what the trunk's top leans)
  let ea = max(wa * wa - 0.09, 0.0); let eb = max(wb * wb - 0.09, 0.0);
  let a3 = vec3f(a.x + k.wv.x * ea, a.y - k.dv * wa * wa, a.z + k.wv.y * ea); let b3 = vec3f(b.x + k.wv.x * eb, b.y - k.dv * wb * wb, b.z + k.wv.y * eb);
  let a2 = k.oq + vec2f(dot(a3, k.rl), dot(a3, k.ul)); let b2 = k.oq + vec2f(dot(b3, k.rl), dot(b3, k.ul));
  let ba = b2 - a2; let t = clamp(dot(k.q - a2, ba) / max(dot(ba, ba), 1e-10), 0.0, 1.0);
  let d = length(k.q - a2 - ba * t);
  // (its leaflets' reach either side, as it is turned to the eye; never thinner than half a pixel, or it would flicker)
  let hw = max(mix(abs(a.w), abs(b.w), t) * k.sc * app, 0.5 * k.px);
  if (d >= hw) { return; }
  let p = mix(a3, b3, t); let z = dot(p, k.dl);
  if (z <= (*h).z) { return; }
  (*h).z = z; (*h).dir = b3 - a3; (*h).side = side; (*h).u = mix(ua, ub, t); (*h).dead = select(0.0, 1.0, a.w < 0.0); (*h).p = p;
}
fn frond(h : ptr<function, FHit>, k : FCtx, s2 : vec2f, ball : vec4f, p0 : vec4f, p1 : vec4f, p2 : vec4f, p3 : vec4f, p4 : vec4f) {
  // (most of the card is far from any one frond: one test against the ball round it before its four segments)
  let c2 = k.oq + vec2f(dot(ball.xyz, k.rl), dot(ball.xyz, k.ul));
  if (distance(k.q, c2) > (ball.w + abs(k.dv) + length(k.wv)) * k.sc + k.px) { return; }
  let side = vec3f(s2.x, 0.0, s2.y); let sd = dot(side, k.dl);
  let app = max(sqrt(max(1.0 - sd * sd, 0.0)), 0.35);
  let wk = select(1.0, 0.45, p0.w < 0.0);                   // (its wind weight along it, as the mesh's: a dead one's less)
  ribSeg(h, k, p0, p1, 0.3 * wk, 0.475 * wk, 0.0, 0.25, side, app);
  ribSeg(h, k, p1, p2, 0.475 * wk, 0.65 * wk, 0.25, 0.5, side, app);
  ribSeg(h, k, p2, p3, 0.65 * wk, 0.825 * wk, 0.5, 0.75, side, app);
  ribSeg(h, k, p3, p4, 0.825 * wk, 1.0 * wk, 0.75, 1.0, side, app);
}
fn palmCrown(h : ptr<function, FHit>, k : FCtx) {
${PALM_CARD.fronds.map(f => `  frond(h, k, vec2f(${f.side.map(x => x.toFixed(4)).join(', ')}), vec4f(${f3(f.ball)}), ${f.pts.map(p => `vec4f(${f3(p)})`).join(', ')});`).join('\n')}
}
// A thorn tree's crown on its card: its pads (P: the point on the card in the tree's own frame, from its foot; d: the
// way to the eye; sH, sV: the crown's size across and up; lk: its lean). t: how far toward the eye the nearest hit is.
struct PHit { t : f32, n : vec3f }
fn pad(h : ptr<function, PHit>, P : vec3f, d : vec3f, sH : f32, sV : f32, lk : f32, c : vec4f, ry : f32) {
  let cen = vec3f(c.x * sH + c.y * sV * lk, c.y * sV, c.z * sH);
  let rad = vec3f(c.w * sH, ry * sV, c.w * sH);
  let a = (P - cen) / rad; let b = d / rad;
  let bb = dot(b, b); let ab = dot(a, b); let disc = ab * ab - bb * (dot(a, a) - 1.0);
  if (disc < 0.0) { return; }
  let t = (-ab + sqrt(disc)) / bb;
  if (t <= (*h).t) { return; }
  (*h).t = t; (*h).n = normalize((a + b * t) / rad);
}
fn thornCrown(h : ptr<function, PHit>, P : vec3f, d : vec3f, sH : f32, sV : f32, lk : f32) {
${THORN_CARD.pads.map(([x, y, z, rx, ry]) => `  pad(h, P, d, sH, sV, lk, vec4f(${f3([x, y, z, rx])}), ${ry.toFixed(3)});`).join('\n')}
}
`;
export const TREE_FAR = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tSh : texture_2d<f32>;
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(8) var tE : texture_2d<f32>;
${FIELD_READ}
${SKY}
${TREE_COLOUR}
${CARD_WGSL}
struct FOut { @builtin(position) pos : vec4f, @location(0) q : vec2f,     // where on the card (m, from the crown's middle)
  @location(1) @interpolate(flat) cA : vec4f,     // the crown's colour before light; its kind
  @location(2) @interpolate(flat) sL : vec4f,     // the sun's light that reaches it; light through the leaves to the eye
  @location(3) @interpolate(flat) fA : vec4f,     // the haze: what it adds; the crown's half-width (m)
  @location(4) @interpolate(flat) fB : vec4f,     // what of it shows through; the crown's half-height (a pine's: its cone's height)
  @location(5) @interpolate(flat) eD : vec4f,     // toward the eye; the card's right (x)
  @location(6) @interpolate(flat) tr : vec4f,     // the trunk's foot and top on the card
  @location(7) @interpolate(flat) tw : vec4f,     // the trunk's half-width; the card's right (z); a pine's ball (its middle on the card)
  @location(8) @interpolate(flat) tc : vec4f,     // the trunk's colour, lit and hazed
  // (a palm and a thorn tree: the card's right, up and the way to the eye, and the sun, in the tree's own frame)
  @location(9) @interpolate(flat) lR : vec4f,     // the card's right (a palm's: scaled to its crown); w: where its fronds spring (x)
  @location(10) @interpolate(flat) lU : vec4f,    // the card's up (likewise); w: where its fronds spring (y)
  @location(11) @interpolate(flat) lD : vec4f,    // toward the eye; w: a palm's crown's size, a thorn tree's across
  @location(12) @interpolate(flat) lS : vec4f,    // the sun; w: how much a palm's fronds hang, a thorn tree's crown's size up
  @location(13) @interpolate(flat) cB : vec4f }   // a palm's dead fronds' colour; a thorn tree's card's middle (its own frame), its lean
// Per kind, for a tree of size 1 (m): the crown's middle (out from the trunk, up), half-width, half-height (a pine:
// its cone's foot, its radius there, its tip) | the trunk's top, its half-width. As crownForm and BUILD make them.
// (a palm's and a thorn tree's crowns are drawn as theirs are: PALM_CARD, THORN_CARD)
const FT = array<vec4f, 14>(
  vec4f(0.0, 0.0, 0.0, 0.0), vec4f(${CROWN[1].toFixed(2)}, 0.24, 0.0, 0.0),
  vec4f(0.0, 1.4, 2.55, 10.0), vec4f(1.5, 0.16, 0.0, 0.0),
  vec4f(0.0, 0.0, 0.0, 0.0), vec4f(4.7, 0.17, 0.0, 0.0),
  vec4f(0.3, 11.6, 5.6, 2.7), vec4f(8.6, 0.30, 0.0, 0.0),
  vec4f(0.3, 27.0, 9.6, 2.1), vec4f(24.3, 0.45, 0.0, 0.0),
  vec4f(0.15, 3.0, 2.8, 1.4), vec4f(3.4, 0.10, 0.0, 0.0),
  vec4f(0.03, 2.6, 2.4, 1.6), vec4f(2.4, 0.12, 0.0, 0.0));
const TALL = array<f32, 7>(7.0, 7.0, 7.0, ${TREE_TALL.broadleaf.toFixed(1)}, ${TREE_TALL.kapok.toFixed(1)}, ${TREE_TALL.fern.toFixed(1)}, ${TREE_TALL.banana.toFixed(1)});
const TRUNK = array<i32, 7>(0, 4, 6, 10, 12, 14, 16);           // (each kind's trunk part; its crown is the next)
const PALM_MID = vec3f(${f3(PALM_CARD.mid)});                      // (the middle of a palm's crown, from where its fronds spring)
const THORN_MID = vec3f(${f3(THORN_CARD.mid)});                    // (a thorn tree's, from its foot)
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) inst : vec4f) -> FOut {
  var o : FOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
  let sp = min(i32(vid / 6u), 6); let cr = vid % 6u;
  let base = inst.xy; let size = inst.z; let own = inst.w;
  if (size <= 0.0) { return o; }
  let h = fieldBilinear(tH, base).r;
  let toCam = distance(vec3f(base.x, h, base.y), F.cam.xyz);
  let pxSize = TALL[sp] * size / max(toCam * F.misc.w * max(F.fine.w, 1.0), 1e-4);
  // (nearer, the tree's own mesh is drawn (PLANTS): the same size of its own at which it hands over; too small, none)
  if (pxSize >= mix(${FAR_PX.lo.toFixed(1)}, ${FAR_PX.hi.toFixed(1)}, fract(own * 17.17)) || pxSize < ${FAR_PX.min.toFixed(1)}) { return o; }
  let fade = mix(0.55, 1.0, smoothstep(${FAR_PX.min.toFixed(1)}, ${(FAR_PX.min + 1).toFixed(1)}, pxSize));
  let uv = base / F.map.x;
  let marks = textureSampleLevel(tE, sLin, uv, 0.0);
  if (marks.w > 0.01 || marks.z > 0.3) { return o; }      // being torn out by a black hole, or felled flat
  let X = textureSampleLevel(tX, sLin, uv, 0.0);
  let S = textureSampleLevel(tS, sLin, uv, 0.0);
  let alive = clamp(X.y * 3.5, 0.0, 1.0);
  let burnt = smoothstep(0.7, 1.0, X.x) * (1.0 - clamp(X.y * 6.0, 0.0, 1.0));
  let A = FT[sp * 2]; let B = FT[sp * 2 + 1];
  // (a thorn tree and the jungle's stand taller or lower, wider or narrower, and lean, as PLANTS makes them; a palm's
  // trunk is taller or shorter and leans more or less: palmVary)
  var hv = 1.0; var lk = 0.0; var pv = vec3f(1.0, 1.0, 0.0);
  if (sp >= 2) { hv = 0.84 + 0.36 * fract(own * 13.71); lk = (fract(own * 29.31) - 0.5) * select(0.18, 0.34, sp == 2); }
  if (sp == 0) { pv = palmVary(own); }
  let wv = 1.0 / sqrt(hv);
  let mb = mix(1.0, 0.10, burnt);
  let ys = size * hv * mb * fade;
  let cw = size * wv * mix(0.30, 1.0, alive) * (1.0 - burnt) * fade;
  let ang = own * 6.2832; let ax = vec2f(cos(ang), sin(ang));     // its own +x, turned as the tree is
  let foot = vec3f(base.x, h, base.y);
  var C = vec3f(0.0); var T = vec3f(0.0); var Cl = vec3f(0.0); var sc = 0.0;
  let tH0 = B.x * ys * pv.x;
  if (sp == 0) {
    // a palm: its fronds spring from its trunk's top; its crown shrinks as it dies, as PLANTS has it
    sc = mix(0.30, 1.0, alive) * (1.0 - burnt) * size * fade;
    let Ol = vec3f(${CROWN[0].toFixed(2)} * pv.y * (1.0 - burnt) * size * fade, tH0, 0.0);
    Cl = Ol + PALM_MID * sc;
    T = foot + vec3f(ax.x * Ol.x, Ol.y, ax.y * Ol.x);
  } else if (sp == 2) {
    // a thorn tree: the middle of its pads
    Cl = vec3f(THORN_MID.x * cw + THORN_MID.y * ys * lk, THORN_MID.y * ys, THORN_MID.z * cw);
    T = foot + vec3f(ax.x * tH0 * lk, tH0, ax.y * tH0 * lk);
  } else {
    let cy = A.y * ys;
    Cl = vec3f(A.x * size * wv * fade + cy * lk, cy, 0.0);
    let lean = cy * lk / max(A.y * ys, 1e-3) * tH0;
    T = foot + vec3f(ax.x * lean, tH0, ax.y * lean);
  }
  C = foot + vec3f(ax.x * Cl.x - ax.y * Cl.z, Cl.y, ax.y * Cl.x + ax.x * Cl.z);
  // the wind: the crown leans with it and sways, in the gusts as PLANTS has them, so that a grove far off still bows in
  // waves and a tree does not jump as it hands over (a palm's crown with its trunk's top; a thorn tree's more than its
  // fork). Until build 1075 a far tree stood still in any wind.
  let wnd = textureSampleLevel(tWind, sLin, uv, 0.0).xy; let wsp = length(wnd); let wdir = wnd / max(wsp, 0.01);
  let gq = (base + F.world.xy - F.drift.xy - wdir * 4.8) / 38.0;
  let gn = gustNoise(gq) * 0.7 + gustNoise(gq * 2.3 + vec2f(5.1, 1.7)) * 0.3;
  let gust = mix(1.0, 0.45 + 1.25 * smoothstep(0.25, 0.85, gn), clamp(F.wind.w * 1.6 + 0.35, 0.0, 1.0));
  let tm = F.cam.w;
  let flutter = sin(tm * (1.3 + own * 1.1) + own * 50.0 + dot(base, vec2f(0.031, 0.047))) * 0.6 + sin(tm * 3.6 + own * 81.0) * 0.4 * (0.5 + 0.5 * smoothstep(2.0, 12.0, wsp));
  let wl = size * fade * (1.0 - exp(-wsp * gust * 0.05)) * (1.0 + 0.30 * flutter * gust);
  let wC = wl * select(select(1.3, 0.85, sp == 2), 1.0, sp == 0);
  let wT = wl * select(select(1.0, 0.45, sp == 2), 1.0, sp == 0);
  // (a palm's fronds stream out further, each by its own reach: in its own frame, in the crown's own size)
  let wvL = vec2f(ax.x * wdir.x + ax.y * wdir.y, -ax.y * wdir.x + ax.x * wdir.y) * 2.4 * wl / max(sc, 1e-3);
  C += vec3f(wdir.x * wC, -0.05 * wC * wC, wdir.y * wC); T += vec3f(wdir.x * wT, -0.05 * wT * wT, wdir.y * wT);
  // the card: through the crown's middle, facing the eye (right: level; up: the world's up as the eye sees it)
  let D = normalize(F.cam.xyz - C);
  let R = normalize(vec3f(D.z + 1e-4, 0.0, -D.x));
  let U = cross(D, R);
  // the crown's outline on it
  var Rw = A.z * cw;
  var ry = A.w * ys; var hu = 0.0; var hd = 0.0;
  var pc = 0.0;                                              // (a pine: its ball's middle on the card, for its light)
  if (sp == 0 || sp == 2) {
    // (a palm's fronds hang lower as it dies or wilts in the heat, as PLANTS has them: their hang at the tips, in the
    // crown's own size)
    let kc = max(mix(0.30, 1.0, alive) * (1.0 - burnt), 0.05);
    pv.z = select(pv.z, pv.z + ((1.0 - alive) * 1.2 * (1.0 - burnt) + 0.9 * smoothstep(40.0, 110.0, S.y) * alive) / kc, sp == 0);
    Rw = select(${THORN_CARD.rb.toFixed(3)} * max(cw, ys) + wC, (${PALM_CARD.rb.toFixed(3)} + abs(pv.z) + 0.91 * length(wvL)) * sc, sp == 0); hu = Rw; hd = Rw;
  } else if (sp == 1) {
    ry = (A.w - A.y) * ys;
    let hor = sqrt(max(1.0 - U.y * U.y, 0.0));
    hu = max(ry * U.y, Rw * hor); hd = Rw * hor; pc = 0.42 * ry * U.y;
  } else {
    let e = sqrt(Rw * Rw * (1.0 - U.y * U.y) + ry * ry * U.y * U.y);
    hu = e; hd = e;
  }
  // the trunk on it
  let f2 = vec2f(dot(foot - C, R), dot(foot - C, U)); let t2 = vec2f(dot(T - C, R), dot(T - C, U));
  let wt = B.y * size * wv * fade;
  let mpx = toCam * F.misc.w;                                // (m a pixel spans there)
  let u0 = min(-Rw, min(f2.x, t2.x) - wt) - mpx; let u1 = max(Rw, max(f2.x, t2.x) + wt) + mpx;
  let v0 = min(-hd, min(f2.y, t2.y) - wt) - mpx; let v1 = max(hu, max(f2.y, t2.y) + wt) + mpx;
  var off = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
  let k = off[cr];
  let q = vec2f(mix(u0, u1, k.x), mix(v0, v1, k.y));
  o.pos = toClipWhole(C + R * q.x + U * q.y, foot);
  o.q = q;
  // its colour: the crown's (between its darker inner leaves and its paler outer ones, so a pine's snow is in it), the
  // trunk's
  let cp = TRUNK[sp] + 1;
  let cc = 0.5 * (treeAlbedo(cp, 1, 0.25, 0.35, 0.6, own, alive, S, X) + treeAlbedo(cp, 1, 0.8, 0.85, 0.9, own, alive, S, X));
  let ct = treeAlbedo(TRUNK[sp], 0, 0.5, 0.0, 0.0, own, alive, S, X);
  // light: the land's shadow at the crown's height and at the trunk's, the sun through the leaves toward the eye
  let sunDir = F.sunDir.xyz; let sunC = F.sunColor.rgb * F.sunColor.a;
  let Sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  let litC = 1.0 - smoothstep(0.0, 1.4, Sh.x - (C.y + select(0.0, 0.4 * ry, sp == 1)));
  let litT = 1.0 - smoothstep(0.0, 1.4, Sh.x - (h + 0.5 * tH0));
  let through = pow(max(dot(-D, sunDir), 0.0), 3.0) * 0.7;
  // the haze, as airBetween lays it over a colour (what it adds, what of the colour shows through)
  let dist = distance(F.cam.xyz, C);
  let hz0 = airBetween(vec3f(0.0), C, D, dist); let hz1 = airBetween(vec3f(1.0), C, D, dist) - hz0;
  let skyT = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * 0.55;
  let hot = hotSpot(D, sunDir);
  // (the trunk's half that faces the eye, lit as a round trunk is: bright where the sun is behind the eye, dark where it
  // is behind the tree. Until build 1073 it was lit alike from every side, and a far trunk shone pale against the sand
  // where the near one stood dark)
  let sh2 = sunDir.xz; let dh2 = normalize(D.xz + vec2f(1e-5, 0.0));
  let lamT = length(sh2) * (0.08 + 0.62 * smoothstep(-1.0, 1.0, dot(dh2, sh2 / max(length(sh2), 1e-4))));
  let trunkC = ct * (sunC * lamT * litT * hot + skyT + sunC * vec3f(0.80, 0.46, 0.24) * 0.10);
  o.cA = vec4f(cc, f32(sp)); o.sL = vec4f(sunC * litC * hot, through);
  o.fA = vec4f(hz0, select(Rw, 0.0, Rw < 0.02 * size)); o.fB = vec4f(hz1, ry);
  o.eD = vec4f(D, R.x); o.tr = vec4f(f2, t2); o.tw = vec4f(wt, R.z, pc, 0.0);
  o.tc = vec4f(hz0 + hz1 * trunkC, 0.0);
  // (in the tree's own frame: turned back by its own turn)
  let Rl = vec3f(ax.x * R.x + ax.y * R.z, R.y, -ax.y * R.x + ax.x * R.z);
  let Ul = vec3f(ax.x * U.x + ax.y * U.z, U.y, -ax.y * U.x + ax.x * U.z);
  let Dl = vec3f(ax.x * D.x + ax.y * D.z, D.y, -ax.y * D.x + ax.x * D.z);
  let Sl = vec3f(ax.x * sunDir.x + ax.y * sunDir.z, sunDir.y, -ax.y * sunDir.x + ax.x * sunDir.z);
  if (sp == 0) {
    o.lR = vec4f(Rl * sc, t2.x); o.lU = vec4f(Ul * sc, t2.y); o.lD = vec4f(Dl, sc); o.lS = vec4f(Sl, pv.z);
    o.cB = vec4f(treeAlbedo(1, 1, 0.03, 0.3, 0.3, own, alive, S, X), wvL.x); o.tw.w = wvL.y;
  } else {
    o.lR = vec4f(Rl, 0.0); o.lU = vec4f(Ul, 0.0); o.lD = vec4f(Dl, cw); o.lS = vec4f(Sl, ys); o.cB = vec4f(Cl, lk);
  }
  return o;
}
// (the whole crown's shape for its light, as crownForm: a palm's and a thorn tree's, in their own frames, from where a
// palm's fronds spring and from a thorn tree's foot (size 1))
fn formOf(sp : i32, p : vec3f) -> vec4f {
  var c = vec3f(0.0, ${(PALM_FORM.cy - CROWN[1]).toFixed(2)}, 0.0); var Rr = ${PALM_FORM.R.toFixed(2)}; var rr = ${PALM_FORM.ry.toFixed(2)};
  if (sp == 2) { c = vec3f(0.0, ${THORN_FORM.cy.toFixed(2)}, 0.0); Rr = ${THORN_FORM.R.toFixed(2)}; rr = ${THORN_FORM.ry.toFixed(2)}; }
  let d = p - c;
  let e = length(vec3f(d.x / Rr, d.y / rr, d.z / Rr));
  let nf = vec3f(d.x / (Rr * Rr), d.y / (rr * rr), d.z / (Rr * Rr));
  return vec4f(nf / max(length(nf), 1e-6), mix(0.55, 1.0, smoothstep(0.3, 1.0, e)) * mix(0.72, 1.0, smoothstep(-1.0, 0.5, d.y / rr)));
}
@fragment fn fs(v : FOut) -> @location(0) vec4f {
  let px = max(length(fwidth(v.q)), 1e-3);                  // (m a pixel spans on the card)
  let sp = i32(v.cA.w + 0.5);
  let D = v.eD.xyz; let R = vec3f(v.eD.w, 0.0, v.tw.y); let U = cross(D, R);
  let Rw = v.fA.w; let ry = v.fB.w; let q = v.q;
  var inC = false; var n = vec3f(0.0, 1.0, 0.0); var ao = 1.0; var alb = v.cA.rgb;
  var sunL = F.sunDir.xyz;                                    // (the sun, in the frame n is in)
  if (Rw > 0.0 && sp == 0) {
    // a palm: the nearest frond under this point; lit mostly as the whole crown is (as its far mesh is from here), a
    // little as the frond itself faces, darker toward the heart; a dead frond straw
    var k : FCtx; k.q = q; k.oq = vec2f(v.lR.w, v.lU.w); k.rl = v.lR.xyz; k.ul = v.lU.xyz; k.dl = v.lD.xyz; k.sc = v.lD.w; k.px = px; k.dv = v.lS.w; k.wv = vec2f(v.cB.w, v.tw.w);
    var hh : FHit; hh.z = -1e9;
    palmCrown(&hh, k);
    if (hh.z > -1e8) {
      inC = true; sunL = v.lS.xyz;
      var nr = normalize(cross(hh.side, hh.dir) + vec3f(0.0, 1e-4, 0.0));
      nr = select(nr, -nr, dot(nr, k.dl) < 0.0);
      let cf = formOf(0, hh.p);
      n = normalize(mix(cf.xyz, nr, 0.3)); ao = cf.w * mix(0.78, 1.0, hh.u);
      alb = select(v.cA.rgb * (0.79 + 0.21 * hh.u) * 1.22, v.cB.rgb, hh.dead > 0.5);
    }
  } else if (Rw > 0.0 && sp == 2) {
    // a thorn tree: the nearest pad under this point; lit mostly as the whole crown is, a little as the pad is
    let P = v.cB.xyz + v.lR.xyz * q.x + v.lU.xyz * q.y;
    var hh : PHit; hh.t = -1e9;
    thornCrown(&hh, P, v.lD.xyz, v.lD.w, v.lS.w, v.cB.w);
    if (hh.t > -1e8) {
      inC = true; sunL = v.lS.xyz;
      let hp = P + v.lD.xyz * hh.t;
      let cf = formOf(2, vec3f(hp.x / max(v.lD.w, 1e-3), hp.y / max(v.lS.w, 1e-3), hp.z / max(v.lD.w, 1e-3)));
      n = normalize(mix(cf.xyz, hh.n, 0.3)); ao = cf.w * mix(0.7, 1.0, smoothstep(-0.6, 0.4, hh.n.y)) * 0.85;   // (0.85: as dark as its mesh's leaves, in their own shade, are on average)
    }
  } else if (Rw > 0.0) {
    // the line of sight through this point of the card, against the crown's ball (a pine's: a ball inside its cone)
    var rw = Rw; var rh = ry; var qc = q;
    if (sp == 1) { rw = Rw * 0.85; rh = ry * 0.55; qc = q - vec2f(0.0, v.tw.z); }
    let sc = vec3f(1.0 / rw, 1.0 / rh, 1.0 / rw);
    let a = (R * qc.x + U * qc.y) * sc; let b = D * sc;
    let bb = dot(b, b); let ab = dot(a, b);
    let disc = ab * ab - bb * (dot(a, a) - 1.0);
    let hit = select(normalize(a + vec3f(0.0, 1e-5, 0.0)), a + b * ((-ab + sqrt(max(disc, 0.0))) / bb), disc >= 0.0);
    if (sp == 1) {
      // a pine: inside its cone's outline (the circle at its foot, and up to its tip); lit as a cone is, by the way
      // round the trunk the point faces and how high up it is
      let hor = sqrt(max(1.0 - U.y * U.y, 0.0));
      let vap = ry * U.y;
      let e = (q.x * q.x) / (Rw * Rw) + (q.y * q.y) / max(Rw * Rw * hor * hor, px * px);
      let t = q.y / max(vap, 1e-3);
      inC = e <= 1.0 || (vap > px && t >= 0.0 && t <= 1.0 && abs(q.x) <= Rw * (1.0 - t));
      let rd = normalize(vec2f(hit.x, hit.z) + vec2f(1e-4, 0.0)) * smoothstep(0.0, 0.25, length(hit.xz));
      n = normalize(vec3f(rd.x * 0.86, 0.52, rd.y * 0.86));
      ao = mix(0.78, 1.0, clamp(0.42 + 0.55 * hit.y, 0.0, 1.0));
    } else {
      inC = disc >= 0.0;
      n = normalize(hit * vec3f(1.0 / rw, 1.0 / rh, 1.0 / rw));
      ao = mix(0.72, 1.0, smoothstep(-1.0, 0.5, hit.y));
    }
  }
  if (inC) {
    let sunC = F.sunColor.rgb * F.sunColor.a;
    let nl = clamp(dot(n, sunL) * 0.64 + 0.40, 0.05, 1.0);
    let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * n.y);
    let col = alb * (v.sL.rgb * (nl + v.sL.w) + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10) * ao;
    return vec4f(v.fA.rgb + v.fB.rgb * col, 1.0);
  }
  // the trunk: where it is a good part of a pixel wide (drawn a pixel wide at the least; thinner, it would flicker)
  let wt = v.tw.x;
  let ba = v.tr.zw - v.tr.xy;
  let tt = clamp(dot(q - v.tr.xy, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  let dt = length(q - v.tr.xy - ba * tt);
  if (wt > 0.2 * px && dt < max(wt * mix(1.0, 0.6, tt), 0.5 * px)) { return vec4f(v.tc.rgb, 1.0); }
  discard;
  // (Chrome's compiler wants a return at the end even after a discard: until build 1072 the game would not start there)
  return vec4f(0.0);
}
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
${HOT_WGSL}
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
  let letgo = select(1.0, 1.0 - smoothstep(${FAR_ON ? '1.2, 2.4' : '3.0, 6.0'}, 7.0 / max(dist0 * F.misc.w * max(F.fine.w, 1.0), 1e-4)), inside);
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
  o.pos = toClipWhole(world, vec3f(base.x, ground, base.y));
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
  let view = normalize(F.cam.xyz - world);
  let col = leaf * (sunC * nl * lit * hotSpot(view, sunDir) + skyL + sunC * vec3f(0.80, 0.46, 0.24) * 0.10);
  o.color = airBetween(col, world, view, distance(F.cam.xyz, world));
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f { return vec4f(v.color, 1.0); }
`;

// ---- Trees the Sword cut (sword-things; DESIGN.md 9.5). A cut tree's instance is given size 0 (it draws nothing);
// in its place this twin of PLANTS draws its two pieces: the stump and the top for a level or tilted cut (the top
// falling about the cut's low edge), the two halves for an upright cut (each falling away from the plane about its own
// foot edge). Instance: x, z, size, own (as PLANTS) | the plane (the tree's own frame: metres from its foot, turned its
// own way; it keeps n.p + w < 0) | the fall: axis angle, angle now, the pivot's height, how far it has dropped | a
// second plane (0: none) | the crown's life at the cut, a push x, z, -. Wind does not move a cut piece; the inside of
// the trunk where the cut opens it is painted as a cut face: pale wood in rings, bark at the rim.
function mustP(text, from, to) {
  if (text.split(from).length !== 2) throw new Error('plants cut twin: expected one "' + from.slice(0, 60) + '"');
  return text.replace(from, () => to);
}
function plantsCut(t) {
  t = mustP(t, `struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f, @location(1) leaf : vec4f, @location(2) wnrm : vec4f, @location(3) airM : vec4f, @location(4) airA : vec4f, @location(5) wpos : vec3f }`,
    `struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f, @location(1) leaf : vec4f, @location(2) wnrm : vec4f, @location(3) airM : vec4f, @location(4) airA : vec4f, @location(5) wpos : vec3f,
  @location(6) cutp : vec3f, @location(7) @interpolate(flat) cut : vec4f, @location(8) @interpolate(flat) cut2 : vec4f,
  @location(9) @interpolate(flat) ring : vec4f, @location(10) face : f32, @location(11) @interpolate(flat) cutN : vec3f }`);
  t = mustP(t, `@location(3) inst : vec4f) -> VOut {`, `@location(3) inst : vec4f, @location(4) cutA : vec4f, @location(5) fallA : vec4f, @location(6) cutB : vec4f, @location(7) moreA : vec4f) -> VOut {`);
  t = mustP(t, `    alive = clamp(X.y * 3.5, 0.0, 1.0);`, `    alive = moreA.x;`);
  t = mustP(t, `const HAND_FAR = ${FAR_ON};`, `const HAND_FAR = false;`);
  t = mustP(t, `  p = vec3f(ca * p.x - sa * p.z, p.y, sa * p.x + ca * p.z);\n`, `  p = vec3f(ca * p.x - sa * p.z, p.y, sa * p.x + ca * p.z);\n  let cutp = p;\n`);
  t = mustP(t, `  let wf = (1.0 - exp(-sp * gust * select(0.05, 0.10, kind >= 2))) * (1.0 + 0.30 * flutter * gust);`, `  let wf = 0.0;`);
  t = mustP(t, `    let ws = (1.0 - exp(-sp * gust * 0.07)) * a.x * a.x * size;`, `    let ws = 0.0;`);
  t = mustP(t, `  var world = vec3f(base.x + p.x + sin(F.cam.w * 0.8`, `  // the piece's fall: turned about its pivot by the fall's angle, dropped and pushed
  let fax = vec3f(cos(fallA.x), 0.0, sin(fallA.x)); let ff = vec3f(-sin(fallA.x), 0.0, cos(fallA.x));
  let piv = ff * (0.16 * size) + vec3f(0.0, fallA.z, 0.0);
  let fc = cos(fallA.y); let fs = sin(fallA.y); let rr = p - piv;
  p = piv + rr * fc + cross(fax, rr) * fs + fax * dot(fax, rr) * (1.0 - fc) + vec3f(moreA.y, -fallA.w, moreA.z);
  n = n * fc + cross(fax, n) * fs + fax * dot(fax, n) * (1.0 - fc);
  let cn = cutA.xyz * fc + cross(fax, cutA.xyz) * fs + fax * dot(fax, cutA.xyz) * (1.0 - fc);
  var world = vec3f(base.x + p.x + sin(F.cam.w * 0.8`);
  t = mustP(t, `  o.pos = toClipWhole(world, vec3f(base.x, h, base.y));\n\n  // ---- colour`, `  o.pos = toClipWhole(world, vec3f(base.x, h, base.y));
  o.cutp = cutp; o.cut = cutA; o.cut2 = cutB; o.ring = vec4f(size, f32(kind), 0.0, 0.0);
  o.face = dot(n, F.cam.xyz - world); o.cutN = cn;

  // ---- colour`);
  t = mustP(t, `@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let r = shadePlant(v);
  if (r.a < 0.5) { discard; }
  return vec4f(r.rgb, 1.0);
}`, `@fragment fn fs(v : VOut) -> @location(0) vec4f {
  // (the leaves and bark first: their derivatives must be taken before any pixel leaves)
  let r = shadePlant(v);
  let cd1 = dot(v.cut.xyz, v.cutp) + v.cut.w;
  let cd2 = select(-1.0, dot(v.cut2.xyz, v.cutp) + v.cut2.w, dot(v.cut2, v.cut2) > 0.0);
  if (r.a < 0.5 || cd1 > 0.0 || cd2 > 0.0) { discard; }
  // the inside of a trunk, seen through the cut: the cut face (rings from the trunk's axis, bark at the rim)
  if (v.ring.y < 0.5 && v.face < 0.0) {
    let rd = length(v.cutp.xz) / max(0.24 * v.ring.x, 0.02);
    var c = mix(vec3f(0.80, 0.66, 0.46), vec3f(0.66, 0.50, 0.32), 0.5 + 0.5 * sin(rd * 26.0));
    c = mix(c, vec3f(0.30, 0.21, 0.14), smoothstep(0.78, 0.92, rd));
    let N = normalize(v.cutN);
    let sunC = F.sunColor.rgb * F.sunColor.a;
    let col = c * (sunC * clamp(dot(N, F.sunDir.xyz) * 0.8 + 0.2, 0.0, 1.0) + (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.45 + 0.35 * N.y));
    return vec4f(col, 1.0);
  }
  return vec4f(r.rgb, 1.0);
}`);
  return t;
}
export const PLANTS_CUT = plantsCut(PLANTS);
const MAX_CUT_TREES = 1024, MAX_STUMPS = 4096, MAX_HIDDEN = 8192, NEW_A_FRAME = 256, QUEUE = 16384, Q = 14, PIECE = 20;
// Bloom (round 3; the numbers are game/powers.js REVIVE and GIANTS, copied: this file does not reach the game's).
// A cut tree brought back grows out of its stump over REGROW_S s (bloom) or REWOUND_S s (rewind), where it popped up
// whole until round 3; REGROW_MOST at once. Giant trees: GIANT places (world metres) where a Giant trees brush (a bloom
// brush of mode 5) has been held, each with how far its trees have grown (f: 1 as the map made them, up to G_MOST);
// the trees within G_R m of it are G_MOST times their size nearest the middle, less toward its rim; at most G_WRITES
// sizes are written a frame.
const REGROW_S = 1.5, REWOUND_S = 0.6, REGROW_MOST = 64, REVIVE_FAST = 2;
const G_PLACES = 32, G_R = 14, G_MOST = 3, G_RATE = 0.25, G_SHRINK = 0.5, G_WRITES = 48;
// (at most this many trees standing at other than the map's size have that size kept by their place in the world:
// see _keep)
const KEEP_MOST = 8192;
// (the plants' search and the hits taken get at most these milliseconds a frame between them; the rest waits)
const SEARCH_MS = 0.5, TAKE_MS = 0.4;
// (and at most this many plants tested and chunks passed over a frame, whatever the clock says: a first run, before
// the code is warm, is several times slower than the clock's box allows for)
const SEARCH_MOST = 1500, TAKE_MOST = 64;
const FALL = 1.48, FALL_T = 1.6;
const newCutTree = () => ({ on: false, born: 0, ki: 0, i: -1, ax: 0, az: 0, y: 0, size: 1, own: 0, alive: 1, mask: 3,
  pl: new Float64Array(4), pl2: [new Float64Array(4), new Float64Array(4)], fa: new Float64Array(2), yp: new Float64Array(2),
  t: 0, delay: 0, tx: new Float64Array(2), tz: new Float64Array(2), kt: new Float64Array(2), kx: new Float64Array(2), kz: new Float64Array(2),
  falls: new Uint8Array(2), drop: new Float64Array(2), rw: 0, bl: 0, still: false });
const hypP = (a, b) => Math.sqrt(a * a + b * b);

export class Plants {
  constructor(engine) { this.engine = engine; this.kinds = []; this.count = 0; this.draws = 0; this.tris = 0; this.groves = null; this.cutDraws = 0; }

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
      const kind = { name: k.name, chunks: k.chunks, firstIndex: idx.length, indexCount: m.idx.length, trunkCount: m.trunk || m.idx.length, baseVertex: verts.length / 10, reach: REACH[k.name], far: null, tall: (TREE_TALL[k.name] || 7) / 7, shadow: SHADOW_SP[k.name] };
      this.kinds.push(kind);
      for (const x of m.v) verts.push(x); for (const i of m.idx) idx.push(i);
      if (FAR[k.name]) {
        const f = FAR[k.name].build();
        kind.far = { firstIndex: idx.length, indexCount: f.idx.length, baseVertex: verts.length / 10, beyond: FAR[k.name].beyond };
        for (const x of f.v) verts.push(x); for (const i of f.idx) idx.push(i);
      }
    }
    const vb = new Float32Array(verts), ib = new Uint16Array(idx.length + (idx.length & 1)); ib.set(idx);
    this.vb = device.createBuffer({ label: 'plants', size: vb.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.vb, 0, vb);
    this.ib = device.createBuffer({ label: 'plants index', size: ib.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.ib, 0, ib);
    this.inst = device.createBuffer({ label: 'plants places', size: pl.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.inst, 0, pl.data);
    this.count = pl.data.length / 4; this.half = pl.chunk / 2; this._chunkSizes(pl.data);
    this.layout = layout(device, 'plants', [L.tex(0, 'v', 'unfilterable-float'), L.tex(1, 'v'), L.tex(2, 'v'), L.tex(3, 'v'), L.tex(4, 'v'), L.samp(5, 'v'), L.tex(6, 'v'), L.tex(7, 'v'), L.tex(8, 'v'), L.tex(9, 'v'), L.tex(10, 'f', 'float', '2d-array'), L.tex(11, 'f', 'float', '2d-array'), L.samp(12, 'f'), L.tex(13, 'f', 'float', '2d-array'), L.tex(14, 'f', 'float', '2d-array'), L.samp(15, 'f')]);
    this.groups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++) this.groups.push(bindGroup(device, `plants ${k}.${c}`, this.layout,
      [sim.viewAt('H', c, k), sim.viewAt('S', c, k), sim.viewAt('X', c, k), sim.viewAt('wind', c, k), sim.viewAt('Sh', c, k), sLin, paintTex.view, sim.viewAt('grav', c, k), sim.viewAt('E', c, k), sim.viewAt('M', c, k), this.engine.aaa.artAlbTex.view, this.engine.aaa.artNrmTex.view, this.engine.sTri, this.engine.aaa.folAlbTex.view, this.engine.aaa.folNrmTex.view, this.engine.sFol]));
    this.pipeline = await renderPipeline(device, 'plants', [lFrame, this.layout], PLANTS, {
      buffers: [
        { arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }] },
        { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }] }],
      targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' });
    this.pCut = await renderPipeline(device, 'plants cut', [lFrame, this.layout], PLANTS_CUT, {
      buffers: [
        { arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }] },
        { arrayStride: PIECE * 4, stepMode: 'instance', attributes: [3, 4, 5, 6, 7].map((l, k) => ({ shaderLocation: l, offset: k * 16, format: 'float32x4' })) }],
      targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' });
    // (the trees' shadows: laid over the land after it is drawn, darkening it; they write no depth)
    const darken = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
    this.pShadow = await renderPipeline(device, 'tree shadows', [lFrame, this.layout], TREE_SHADOWS, {
      buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
      targets: [{ format: hdrFormat, blend: darken }], depth: { ...depthState, depthWriteEnabled: false }, cullMode: 'none' });
    this._shadowRuns = new Int32Array(3 * 4096); this._nShadowRuns = 0;
    // (the trees from afar: opaque, written into the depth as the trees are)
    if (FAR_ON) {
      this.pFar = await renderPipeline(device, 'trees from afar', [lFrame, this.layout], TREE_FAR, {
        buffers: [{ arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
        targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' });
      this._farRuns = new Int32Array(3 * 4096); this._nFarRuns = 0;
    }
    this._loadCuts(pl);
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
    this._pl = pl;
    this.reapplyCuts();
  }

  // The biggest plant in each chunk of each kind (for letting a whole chunk of trees go at once)
  _chunkSizes(data) {
    for (const k of this.kinds) {
      const ch = k.chunks, big = k.big = new Float32Array(ch.length / 4), small = k.small = new Float32Array(ch.length / 4);
      if (k.reach <= 1000) continue;
      for (let c = 0; c < big.length; c++) {
        let m = 0, l = 1e9; const a = ch[c * 4], e = a + ch[c * 4 + 1];
        for (let i = a; i < e; i++) { const z = data[i * 4 + 2]; m = Math.max(m, z); if (z > 0) l = Math.min(l, z); }
        big[c] = m; small[c] = l < 1e9 ? l : 0;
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
    // (and the trees from afar, TREE_FAR, take a tree over at FAR_PX.lo to .hi pixels and are let go at .min)
    const mpp = Math.max(u[75] * Math.max(u[87], 1), 1e-9);
    const letGo = 7 / ((FAR_ON ? FAR_PX.lo : 2.5) * mpp), letFar = 7 / (FAR_PX.min * mpp);
    pass.setPipeline(this.pipeline); pass.setBindGroup(1, this.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, this.vb); pass.setVertexBuffer(1, this.inst); pass.setIndexBuffer(this.ib, 'uint16');
    let draws = 0, tris = 0;
    // (the trees drawn are noted, kind by kind, for their shadows: drawShadows, after the land)
    const sr = this._shadowRuns; let ns = 0;
    const note = (k, first, count) => {
      if (k.shadow === undefined || !sr) return;
      if (ns && sr[ns * 3 - 3] === k.shadow && sr[ns * 3 - 2] + sr[ns * 3 - 1] === first) { sr[ns * 3 - 1] += count; return; }
      if (ns * 3 + 3 > sr.length) return;
      sr[ns * 3] = k.shadow; sr[ns * 3 + 1] = first; sr[ns * 3 + 2] = count; ns++;
    };
    // (and the chunks with trees small enough to be drawn from afar)
    const fr = this.pFar ? this._farRuns : null; let nf = 0;
    const noteFar = (k, first, count) => {
      if (k.shadow === undefined || !fr) return;
      if (nf && fr[nf * 3 - 3] === k.shadow && fr[nf * 3 - 2] + fr[nf * 3 - 1] === first) { fr[nf * 3 - 1] += count; return; }
      if (nf * 3 + 3 > fr.length) return;
      fr[nf * 3] = k.shadow; fr[nf * 3 + 1] = first; fr[nf * 3 + 2] = count; nf++;
    };
    for (const k of this.kinds) {
      const tree = k.reach > 1000; if (tree && noTrees) continue;
      const ch = k.chunks, far = k.reach * (tree ? 1 : scale) + half * 1.42, big = k.big;
      let run = null, first = 0, count = 0;
      for (let i = 0, c = 0; i < ch.length; i += 4, c++) {
        const dx = ch[i + 2] - cam.x, dz = ch[i + 3] - cam.z, d2 = dx * dx + dz * dz;
        // (height counts too: from high up the small plants below are far away)
        if (d2 + (tree ? 0 : above * above) > far * far) continue;
        if (tree && big && fr) {
          // a chunk of trees: none drawn past where its biggest is let go from afar; from afar (and their shadows)
          // unless even its smallest is drawn whole at its far corner; whole, nearer than where its biggest hands over
          const gF = big[c] * letFar * k.tall + half * 1.42; if (d2 > gF * gF) continue;
          if (!seen(ch[i + 2] - half, ch[i + 3] - half, half * 2)) continue;
          if (k.small[c] * 7 * k.tall / ((Math.sqrt(d2) + half * 1.42) * mpp) < FAR_PX.hi) noteFar(k, ch[i], ch[i + 1]);
          const g = big[c] * letGo * k.tall + half * 1.42;
          if (d2 > g * g) { note(k, ch[i], ch[i + 1]); continue; }
        } else {
          if (tree && big) { const g = big[c] * letGo * k.tall + half * 1.42; if (d2 > g * g) continue; }
          if (!seen(ch[i + 2] - half, ch[i + 3] - half, half * 2)) continue;
        }
        const m = k.far && d2 > k.far.beyond * k.far.beyond ? k.far : k;
        if (count && m === run && ch[i] === first + count) count += ch[i + 1];
        else {
          if (count) { pass.drawIndexed(run.indexCount, count, run.firstIndex, run.baseVertex, first); draws++; if (tree) note(k, first, count); }
          run = m; first = ch[i]; count = ch[i + 1];
        }
        tris += m.indexCount / 3 * ch[i + 1];
      }
      if (count) { pass.drawIndexed(run.indexCount, count, run.firstIndex, run.baseVertex, first); draws++; if (tree) note(k, first, count); }
    }
    // the trees from afar
    let farTrees = 0;
    if (nf) {
      pass.setPipeline(this.pFar); pass.setVertexBuffer(0, this.inst);
      for (let i = 0; i < nf; i++) { pass.draw(6, fr[i * 3 + 2], fr[i * 3] * 6, fr[i * 3 + 1]); farTrees += fr[i * 3 + 2]; }
      draws += nf; tris += farTrees * 2;
    }
    this.farTrees = farTrees;
    this.draws = draws; this.tris = tris; this._nShadowRuns = ns;
    if (!(parts && parts.groves === false)) this.drawGroves(pass, cam, seen);
  }

  // The trees' shadows (after the land, before the sky): one quad per tree drawn this frame, kind by kind (the first
  // vertex picks the kind's shape: 6 x its number in TREE_SHADOWS' table).
  drawShadows(pass, c) {
    const n = this._nShadowRuns; if (!this.pShadow || !n) return;
    const sim = this.engine.sim, sr = this._shadowRuns;
    pass.setPipeline(this.pShadow); pass.setBindGroup(1, this.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, this.inst);
    let trees = 0;
    for (let i = 0; i < n; i++) { pass.draw(6, sr[i * 3 + 2], sr[i * 3] * 6, sr[i * 3 + 1]); trees += sr[i * 3 + 2]; }
    c.draws += n; c.tris += trees * 2; this.shadowTrees = trees;
  }

  destroy() { this.vb?.destroy(); this.ib?.destroy(); this.inst?.destroy(); this.groves?.inst.destroy(); this.groves?.ib.destroy(); this.cutBuf?.destroy(); }

  // ---------------------------------------------------------------------------------------------------------------
  // Trees the Sword cut (see PLANTS_CUT). Made once at load: the size shadow (a copy of the places, where cut ones are
  // given size 0 and uploaded a chunk's changed range at a time), the queue of hits waiting their turn (at most 256 are
  // taken a frame), the cut trees (each two pieces), the stumps left when the pool was full, the hidden small plants.
  _loadCuts(pl) {
    const { device } = this.engine;
    this.cutBuf = device.createBuffer({ label: 'plants cut', size: (MAX_CUT_TREES * 2 + MAX_STUMPS + 1) * PIECE * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    this._stage = new Float32Array((MAX_CUT_TREES * 2 + MAX_STUMPS + 1) * PIECE);
    this.cutTreesList = []; for (let i = 0; i < MAX_CUT_TREES; i++) this.cutTreesList.push(newCutTree());
    this._stumpAbs = new Float64Array(MAX_STUMPS * 2); this._stumpRow = new Float32Array(MAX_STUMPS * PIECE); this._stumpKi = new Int16Array(MAX_STUMPS); this._stumpI = new Int32Array(MAX_STUMPS);
    this._stumpT = new Float32Array(MAX_STUMPS * 2); this.nStumps = 0; this._stumpHead = 0; this._stumpSize = new Float32Array(MAX_STUMPS); this._stumpSize0 = new Float32Array(MAX_STUMPS);
    this._hidAbs = new Float64Array(MAX_HIDDEN * 2); this._hidKi = new Int16Array(MAX_HIDDEN); this._hidI = new Int32Array(MAX_HIDDEN); this._hidT = new Float32Array(MAX_HIDDEN * 2);
    this.nHidden = 0; this._hidHead = 0; this._hidSize = new Float32Array(MAX_HIDDEN);
    this._queue = new Float32Array(QUEUE * Q); this._qHead = 0; this._qN = 0;
    this._scans = []; for (let i = 0; i < 16; i++) this._scans.push({ ev: new Float32Array(EV), ki: 0, c: 0, on: false, wx: 0, wz: 0, i: -1 }); this._scanHead = 0;
    this._first = new Int32Array(16); this._countK = new Int32Array(16); this._nPieces = 0;
    this._firstS = new Int32Array(16); this._countS = new Int32Array(16); this._firstF = new Int32Array(16); this._countF = new Int32Array(16); this._nStumpRows = 0; this._stumpsDirty = false; this._treeHead = 0;
    this._pl3 = new Float64Array(4); this._pl4 = new Float64Array(4); this._serial = 0; this._clock = 0; this._last = 0; this._stageDirty = true; this._wp0 = NaN; this._wp1 = NaN;
    this.cutStats = { hits: 0, hidden: 0, uploads: 0, queued: 0, restored: 0 };
    this._pl = pl;
    this._shadow(pl);
  }
  // the places as drawn (sizes zeroed where cut), each kind's chunks by where they are, and which ranges to upload
  _shadow(pl) {
    // (the places themselves carry the zeroes, so that the Sword's aim (sword.aimAt) passes through cut trunks; the
    // sizes as the map has them are kept aside, for standing them up again)
    this._data = pl.data; const n4 = pl.data.length >> 2;
    if (!this._size0 || this._size0.length < n4) this._size0 = new Float32Array(n4);
    for (let i = 0; i < n4; i++) this._size0[i] = pl.data[i * 4 + 2];
    // (which places have their map size kept by _keep: none yet, in these new places)
    if (!this._keptAt || this._keptAt.length < n4) this._keptAt = new Uint32Array(n4); else this._keptAt.fill(0);
    if (!this._kept) this._kept = [];
    let n = 0; for (const k of this.kinds) { k.chunkBase = n; n += k.chunks.length / 4; }
    this._dirtyLo = new Int32Array(n).fill(-1); this._dirtyHi = new Int32Array(n); this._dirtyList = new Int32Array(n); this._nDirty = 0;
    this._chunkStep = pl.chunk || 64;
    for (const k of this.kinds) {
      const m = k.grid = new Map(), ch = k.chunks, st = this._chunkStep;
      for (let c = 0; c < ch.length / 4; c++) m.set(Math.floor(ch[c * 4 + 2] / st) * 100003 + Math.floor(ch[c * 4 + 3] / st), c);
    }
  }
  _dirty(ki, c, i) {
    const id = this.kinds[ki].chunkBase + c;
    if (this._dirtyLo[id] < 0) { this._dirtyLo[id] = i; this._dirtyHi[id] = i; this._dirtyList[this._nDirty++] = id; }
    else { if (i < this._dirtyLo[id]) this._dirtyLo[id] = i; if (i > this._dirtyHi[id]) this._dirtyHi[id] = i; }
  }
  _setSize(ki, c, i, size) {
    if (i < 0 || i * 4 + 2 >= this._data.length) return; this._data[i * 4 + 2] = size; this._dirty(ki, c, i);
    // (a chunk's smallest tree, for the trees from afar: one growing back or made smaller must not fall between them)
    const sm = this.kinds[ki] && this.kinds[ki].small; if (sm && size > 0 && c >= 0 && c < sm.length && size < sm[c]) sm[c] = size;
  }
  // the chunk of kind ki holding window point (x, z), or -1
  _chunkAt(ki, x, z) { const k = this.kinds[ki], st = this._chunkStep, c = k.grid ? k.grid.get(Math.floor(x / st) * 100003 + Math.floor(z / st)) : undefined; return c === undefined ? -1 : c; }
  // the instance of kind ki at window point (x, z) (within 0.5 m), or -1; its chunk in this._foundC
  _find(ki, x, z) {
    const k = this.kinds[ki], ch = k.chunks, D = this._pl ? this._pl.data : this._data;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = this._chunkAt(ki, x + dx * 0.5, z + dz * 0.5); if (c < 0) continue;
      const a = ch[c * 4], e = a + ch[c * 4 + 1];
      for (let i = a; i < e; i++) { const ex = D[i * 4] - x, ez = D[i * 4 + 1] - z; if (ex * ex + ez * ez < 0.25) { this._foundC = c; return i; } }
    }
    return -1;
  }

  // Once a frame, before drawing (sword-ground's hook): the Sword's events this frame find the trees and small plants
  // they cut; queued hits are taken (256 a frame); pieces fall; changed chunks are uploaded.
  cutTrees(sword, map, step, searchOnly) {
    if (!this.pCut || !this._data) return;
    this._sw = sword || null;
    // (the game's time, as the engine counts it frame by frame; a test may give the step itself)
    const now = this.engine.time || 0, dt = step !== undefined ? step : Math.min(0.1, Math.max(0, now - this._last)); this._last = now;
    if (sword) {
      const ev = sword.events, n = Math.min(sword.nEvents | 0, ev ? (ev.length / EV) | 0 : 0);
      for (let k = 0; k < n; k++) {
        const o = k * EV, type = ev[o + V_TYPE];
        if (type !== E_CUT && type !== E_THING) continue;
        if (type === E_CUT && ((ev[o + V_FLAGS] | 0) & F_PENDING)) continue;
        this._knockPieces(ev, k);
        // (the search for what it cut is spread over frames: a copy of the event, scanned a few thousand plants a frame)
        const S = this._scans[this._scanHead]; this._scanHead = (this._scanHead + 1) % this._scans.length;
        for (let j = 0; j < EV; j++) S.ev[j] = ev[o + j];
        S.ki = 0; S.c = 0; S.i = -1; S.on = true; S.wx = (this.engine.worldPos || [0, 0])[0]; S.wz = (this.engine.worldPos || [0, 0])[1];
      }
    }
    // (behind the loading screen, while the Sword warms up: the search run once on a stroke that can cut nothing, its
    // top far under the land, so that the first real stroke finds the code ready rather than slow and cold)
    if (sword && sword.warm > 0 && !this._searchWarm) {
      this._searchWarm = true;
      const S = this._warmScan || (this._warmScan = { ev: new Float32Array(EV), ki: 0, c: 0, on: true, wx: 0, wz: 0, i: -1 }), e = S.ev, M = map.size || 2048;
      e.fill(0); e[V_TYPE] = E_CUT; e[V_X0] = 0; e[V_Z0] = 0; e[V_X1] = M; e[V_Z1] = M; e[V_HALF] = 1; e[V_Y] = -1e6;
      const wp = this.engine.worldPos; S.wx = wp ? wp[0] : 0; S.wz = wp ? wp[1] : 0; S.ki = 0; S.c = 0; S.i = -1; S.on = true;
      this._deadline = performance.now() + 50; this._work = 1e9;
      this._findHits(S, map, 1e9); this._knockPieces(e, 0); S.on = false;
    }
    this._scan(map);
    if (searchOnly) return;                 // (tests: only the search, so that hits wait in the queue)
    this._takeQueue(map);
    if (sword) this._comeBack(sword, dt);
    this._regrowTick(dt);
    if (sword) this._giantTick(sword, dt);
    this._fall(sword, dt);
    // (one writeBuffer per changed chunk)
    const D = this._data, q = this.engine.device.queue;
    for (let j = 0; j < this._nDirty; j++) {
      const id = this._dirtyList[j], lo = this._dirtyLo[id], hi = this._dirtyHi[id];
      q.writeBuffer(this.inst, lo * 16, D, lo * 4, (hi - lo + 1) * 4); this._dirtyLo[id] = -1; this.cutStats.uploads++;
    }
    this._nDirty = 0;
    this._stageCuts(sword);
  }
  // how far the event's shape is from (x, z), less its half-width (m)
  _away(ev, k, x, z) {
    const o = k * EV, type = ev[o + V_TYPE], kind = ev[o + V_KIND];
    if (type === E_CUT && (kind === K_LEVEL || kind === 2)) return hypP(x - ev[o + V_X0], z - ev[o + V_Z0]) - ev[o + V_HALF];
    const ax = ev[o + V_X0], az = ev[o + V_Z0], dx = ev[o + V_X1] - ax, dz = ev[o + V_Z1] - az, L2 = dx * dx + dz * dz, ends = type === E_THING ? 0 : endsOf(ev[o + V_FLAGS]);
    let t = L2 > 0 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0;
    if (ends === 0) t = Math.max(0, Math.min(1, t)); else if (ends === 2) t = Math.max(t, 0);
    return hypP(ax + dx * t - x, az + dz * t - z) - (type === E_THING ? ev[o + V_REACH] : ev[o + V_HALF]);
  }
  // the events' searches, oldest first, SCAN_A_FRAME plants (and chunks passed over) a frame
  _scan(map) {
    const wp = this.engine.worldPos || [0, 0];
    this._deadline = performance.now() + SEARCH_MS; this._work = SEARCH_MOST;
    for (let n = 0; n < this._scans.length; n++) {
      const S = this._scans[(this._scanHead + n) % this._scans.length]; if (!S.on) continue;
      // (the window moved since it began: its event moves with it, and it starts over on the new places; what it
      // already found is in the queue, which keeps world places)
      if (S.wx !== wp[0] || S.wz !== wp[1]) {
        const dx = wp[0] - S.wx, dz = wp[1] - S.wz, e = S.ev;
        e[V_X0] -= dx; e[V_Z0] -= dz; e[V_X1] -= dx; e[V_Z1] -= dz; e[12] -= dx; e[14] -= dz;
        S.wx = wp[0]; S.wz = wp[1]; S.ki = 0; S.c = 0; S.i = -1;
      }
      if (this._findHits(S, map, 1e9) <= 0) return;
    }
  }
  // goes on with the search S from where it stopped; returns the budget left (S.on false once done)
  _findHits(S, map, budget) {
    const ev = S.ev, k = 0, o = 0, type = ev[V_TYPE], kind = ev[V_KIND], half = ev[V_HALF], level = type === E_CUT && kind === K_LEVEL;
    const bushes = type === E_CUT && !level && half >= 0.6, D = this._data, reach = this.half * 1.42 + 12, Qu = this._queue;
    for (let ki = S.ki; ki < this.kinds.length; ki++, S.c = 0) {
      S.ki = ki;
      const K = this.kinds[ki], tree = K.reach > 1000; if (!tree && !bushes) continue;
      const ch = K.chunks;
      for (let c = S.c; c < ch.length / 4; c++) {
        if (--this._work <= 0 || performance.now() > this._deadline) { S.c = c; return 0; }
        if (this._away(ev, k, ch[c * 4 + 2], ch[c * 4 + 3]) > reach) continue;
        const a = ch[c * 4], e = a + ch[c * 4 + 1];
        // (a big chunk of small plants is searched in parts: S.i is where it stopped)
        if (S.i < a || S.i > e) S.i = a;
        for (let i = S.i; i < e; i++) {
          if (--this._work <= 0 || (((i - a) & 31) === 31 && performance.now() > this._deadline)) { S.c = c; S.i = i; return 0; }
          const size = D[i * 4 + 2]; if (size <= 0) continue;
          const x = D[i * 4], z = D[i * 4 + 1];
          if (tree) {
            const g = map.solidAt(x, z);
            if (!eventHits(ev, k, x, g, g + 6 * size, z, 0.12 * size)) continue;
            if (level && g >= ev[o + V_Y] - 0.05) continue;     // (wholly above a level cut: it rides the planed ground down)
          } else {
            const g = map.solidAt(x, z);
            if (!eventHits(ev, k, x, g, g + 1, z, 0)) continue;
          }
          if (this._qN >= QUEUE) { S.on = false; return budget; }
          const j = ((this._qHead + this._qN++) % QUEUE) * Q;
          Qu[j] = ki; Qu[j + 1] = i; Qu[j + 2] = tree ? 0 : 1; Qu[j + 3] = c; Qu[j + 12] = x + S.wx; Qu[j + 13] = z + S.wz;
          if (tree) {
            const g = map.solidAt(x, z), pl = this._pl3;
            eventPlane(ev, k, x, g + 1.2, z, D[i * 4 + 3], pl);
            // (the plane must cross the trunk: through it, as it was, where it passes beside it)
            const dc = pl[0] * x + pl[1] * (g + 1.2) + pl[2] * z + pl[3];
            if (Math.abs(pl[1]) < 0.7 && Math.abs(dc) > 0.15 * size) pl[3] -= dc;
            Qu[j + 4] = pl[0]; Qu[j + 5] = pl[1]; Qu[j + 6] = pl[2]; Qu[j + 7] = pl[3] + pl[0] * x + pl[1] * g + pl[2] * z;   // (the tree's frame: from its foot)
            let dx = ev[o + V_X1] - ev[o + V_X0], dz = ev[o + V_Z1] - ev[o + V_Z0];
            if (level) { const an = Math.atan2(z - ev[o + V_Z0], x - ev[o + V_X0]), sg = ev[o + V_A1] < 0 ? -1 : 1; dx = -Math.sin(an) * sg; dz = Math.cos(an) * sg; }
            const l = hypP(dx, dz) || 1; Qu[j + 8] = dx / l; Qu[j + 9] = dz / l; Qu[j + 10] = ev[o + V_DELAY]; Qu[j + 11] = g;
          }
          this.cutStats.queued++;
        }
        S.i = -1;
      }
    }
    S.on = false;
    return budget;
  }
  // queued hits, at most NEW_A_FRAME a frame
  _takeQueue(map) {
    const Qu = this._queue, D = this._data, wp = this.engine.worldPos || [0, 0];
    let taken = 0; const until = performance.now() + TAKE_MS;
    while (this._qN > 0 && taken < Math.min(NEW_A_FRAME, TAKE_MOST) && performance.now() < until) {
      const j = this._qHead * Q; this._qHead = (this._qHead + 1) % QUEUE; this._qN--;
      const ki = Qu[j]; let i = Qu[j + 1], c = Qu[j + 3];
      // (found before the window moved: found again by its place in the world)
      const qx = Qu[j + 12] - wp[0], qz = Qu[j + 13] - wp[1];
      if (i * 4 + 2 >= D.length || Math.abs(D[i * 4] - qx) > 0.05 || Math.abs(D[i * 4 + 1] - qz) > 0.05) { i = this._find(ki, qx, qz); if (i < 0) continue; c = this._foundC; }
      if (D[i * 4 + 2] <= 0) continue;
      taken++;
      const x = D[i * 4], z = D[i * 4 + 1], size = D[i * 4 + 2];
      if (Qu[j + 2] === 1) {
        // a small plant in a slot: hidden
        const h = this._hidHead; this._hidHead = (h + 1) % MAX_HIDDEN;
        if (this.nHidden < MAX_HIDDEN) this.nHidden++;            // (full: the oldest is forgotten, and stays hidden)
        this._hidAbs[h * 2] = x + wp[0]; this._hidAbs[h * 2 + 1] = z + wp[1]; this._hidKi[h] = ki; this._hidI[h] = i; this._hidT[h * 2] = 0; this._hidT[h * 2 + 1] = 0; this._hidSize[h] = size;
        this._setSize(ki, c, i, 0); this.cutStats.hidden++;
        continue;
      }
      const T = this._takeTree();
      // (every cut tree still falling: this hit waits in the queue for one to come to rest)
      if (!T) { this._qHead = (this._qHead + QUEUE - 1) % QUEUE; this._qN++; taken--; break; }
      T.on = true; T.born = ++this._serial; T.ki = ki; T.i = i; T.ax = x + wp[0]; T.az = z + wp[1]; T.y = Qu[j + 11]; T.size = size; T.own = D[i * 4 + 3];
      T.size0 = this._size0[i] || size;            // (as the map made it: a giant is cut as a giant, and stands again as itself)
      T.alive = map.soil && map.inside(x, z) ? Math.min(1, Math.max(0.2, map._bilinear(map.soil, x, z, 4, 3) * 3.5)) : 1;
      let nx = Qu[j + 4], ny = Qu[j + 5], nz = Qu[j + 6], d = Qu[j + 7];
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; d = -d; }          // (the top on the side the normal points to)
      T.pl[0] = nx; T.pl[1] = ny; T.pl[2] = nz; T.pl[3] = d; T.pl2[0].fill(0); T.pl2[1].fill(0);
      T.t = 0; T.delay = 0.25 + Qu[j + 10]; T.mask = 3; T.rw = 0; T.bl = 0; T.still = false;
      for (let p = 0; p < 2; p++) { T.tx[p] = 0; T.tz[p] = 0; T.kt[p] = -1; T.drop[p] = 0; }
      const r = 0.16 * size;
      if (ny <= 0.3) {
        // upright: both halves fall away from the plane, each about its own foot edge
        const l = hypP(nx, nz) || 1;
        T.fa[0] = Math.atan2(nx / l, -nz / l); T.fa[1] = Math.atan2(-nx / l, nz / l); T.yp[0] = 0; T.yp[1] = 0; T.falls[0] = 1; T.falls[1] = 1;
      } else {
        // level or tilted: the stump stands; the top falls along the stroke (down the cut where it is tilted)
        let fx = Qu[j + 8], fz = Qu[j + 9];
        if (ny < 0.7) { const l = hypP(nx, nz) || 1; fx = nx / l; fz = nz / l; }
        T.fa[1] = Math.atan2(-fx, fz); T.fa[0] = 0; T.falls[0] = 0; T.falls[1] = 1; T.yp[0] = 0;
        const px = fx * r, pz = fz * r; T.yp[1] = -(nx * px + nz * pz + d) / ny;
      }
      this._setSize(ki, c, i, 0); this.cutStats.hits++;
    }
    if (taken) this._stageDirty = true;
  }
  _takeTree() {
    // (given out in turn: the next free one after the last, or, all taken, the one given out longest ago)
    const L = this.cutTreesList;
    for (let k = 0; k < L.length; k++) { const j = (this._treeHead + k) % L.length; if (!L[j].on) { this._treeHead = (j + 1) % L.length; return L[j]; } }
    // (the pool is full: the oldest goes once it has come to rest; its first piece, a stump or a lying half where it
    // fell, joins the stumps, and its top goes. Until then none is taken.)
    const best = L[this._treeHead];
    if (!this._resting(best)) return null;
    this._treeHead = (this._treeHead + 1) % L.length;
    if (best.mask & 1) this._addStump(best);
    best.on = false;
    return best;
  }
  _resting(T) { return T.still || (T.t >= T.delay + FALL_T + 0.1 && !(T.kt[0] >= 0 && T.kt[0] < 0.4) && !(T.kt[1] >= 0 && T.kt[1] < 0.4)); }
  _addStump(T) {
    const s = this._stumpHead; this._stumpHead = (s + 1) % MAX_STUMPS;
    if (this.nStumps < MAX_STUMPS) this.nStumps++;              // (full: the oldest stump's row goes; its tree stays cut)
    this._stumpAbs[s * 2] = T.ax; this._stumpAbs[s * 2 + 1] = T.az; this._stumpKi[s] = T.ki; this._stumpI[s] = T.i; this._stumpT[s * 2] = 0; this._stumpT[s * 2 + 1] = 0; this._stumpSize[s] = T.size; this._stumpSize0[s] = T.size0 || T.size;
    this._rowOf(T, 0, this._stumpRow, s * PIECE, 0, 0);
    this._stumpsDirty = true;
  }
  // a piece's row (window x, z as given)
  _rowOf(T, p, R, o, x, z) {
    R[o] = x; R[o + 1] = z; R[o + 2] = T.size; R[o + 3] = T.own;
    const sg = p === 0 ? 1 : -1;
    R[o + 4] = T.pl[0] * sg; R[o + 5] = T.pl[1] * sg; R[o + 6] = T.pl[2] * sg; R[o + 7] = T.pl[3] * sg;
    const th = T.falls[p] ? FALL * Math.min(1, Math.pow(Math.max(0, T.t - T.delay) / FALL_T, 2)) : 0;
    R[o + 8] = T.fa[p]; R[o + 9] = th; R[o + 10] = T.yp[p]; R[o + 11] = T.drop[p];
    const P2 = T.pl2[p]; R[o + 12] = P2[0]; R[o + 13] = P2[1]; R[o + 14] = P2[2]; R[o + 15] = P2[3];
    const e = T.kt[p] >= 0 ? Math.min(1, T.kt[p] / 0.4) : 0, k = e * e * (3 - 2 * e);
    R[o + 16] = T.alive; R[o + 17] = T.tx[p] + T.kx[p] * k; R[o + 18] = T.tz[p] + T.kz[p] * k; R[o + 19] = 0;
  }
  // pieces fall (by the time where they are); the drop brings a fallen top down onto the ground
  _fall(sw, dt) {
    // (time bent anywhere? only then is it asked for, tree by tree)
    let bent = false; const b = sw && sw.powers && sw.powers.b;
    if (b) for (let k = 0; k < 8; k++) if (b[k * 12 + 3] === 16 && b[k * 12 + 6] > 0) bent = true;
    const wp = this.engine.worldPos || this._wp00 || (this._wp00 = new Float64Array(2));
    for (const T of this.cutTreesList) {
      if (!T.on || T.still) continue;
      const x = T.ax - wp[0], z = T.az - wp[1];
      // (at the land's pace at most, x12: game/powers.js RUSH.sim, as the people and their cut halves since round 3;
      // x8 until then, and a cut tree fell at two thirds the pace of the cut halves beside it)
      const sc = bent ? Math.max(0, Math.min(12, sw.timeAt(x, z).scale)) : 1, d = dt * sc;
      const before = T.t; T.t += d;
      let moving = false;
      for (let p = 0; p < 2; p++) {
        if (T.falls[p]) {
          const u = Math.min(1, Math.pow(Math.max(0, T.t - T.delay) / FALL_T, 2));
          if (u < 1 || T.t - d < T.delay + FALL_T) moving = true;
          // (the top lies on the ground, not on its pivot's height)
          const want = Math.max(0, T.yp[p] - 0.35 * T.size) * Math.min(1, Math.max(0, (u - 0.6) / 0.4));
          if (T.drop[p] !== want) { T.drop[p] = want; moving = true; }
        }
        if (T.kt[p] >= 0 && T.kt[p] < 0.4) { T.kt[p] += d; moving = true; }
      }
      if (moving || before === 0) this._stageDirty = true;
      else T.still = true;                 // (lying where it fell: looked at again only when a stroke knocks it)
    }
  }
  // A stroke through a lying top or a stump: knocked 2 m along its normal; with its second plane free, split once more
  _knockPieces(ev, k) {
    const wp = this.engine.worldPos || [0, 0], pl = this._pl3, made = this._serial;
    for (const T of this.cutTreesList) {
      if (!T.on || T.t <= 0 || T.born > made) continue;
      const x = T.ax - wp[0], z = T.az - wp[1];
      if (this._away(ev, k, x, z) > 6 * T.size + 4) continue;       // (far from the stroke: not reached)
      for (let p = 0; p < 2; p++) {
        if (!(T.mask & (1 << p))) continue;
        // (where the piece is: the stump at its foot, a fallen top out along its fall)
        const th = T.falls[p] ? FALL * Math.min(1, Math.pow(Math.max(0, T.t - T.delay) / FALL_T, 2)) : 0;
        const fx = -Math.sin(T.fa[p]), fz = Math.cos(T.fa[p]), along = p === 1 || T.falls[p] ? 3 * T.size * Math.sin(th) : 0;
        const cx = x + fx * along + T.tx[p], cz = z + fz * along + T.tz[p], cy = T.y + (p === 0 && !T.falls[p] ? 0.5 : 0.6);
        if (!eventHits(ev, k, cx, cy - 1, cy + 1.5, cz, 0.5 * T.size)) continue;
        eventPlane(ev, k, cx, cy, cz, 0.5, pl);
        const side = pl[0] * cx + pl[1] * cy + pl[2] * cz + pl[3] >= 0 ? 1 : -1, l = hypP(pl[0], pl[2]) || 1;
        // (bake the old push; a new one of 2 m)
        const e = T.kt[p] >= 0 ? Math.min(1, T.kt[p] / 0.4) : 0, kk = e * e * (3 - 2 * e);
        T.tx[p] += T.kx[p] * kk; T.tz[p] += T.kz[p] * kk;
        T.kx[p] = pl[0] / l * 2 * side; T.kz[p] = pl[2] / l * 2 * side; T.kt[p] = 0; T.still = false;
        const P2 = T.pl2[p];
        if (P2[0] === 0 && P2[1] === 0 && P2[2] === 0) {
          // (cut once more: the stroke's plane carried into the piece's own frame, as it lies now; it keeps the side its
          // push goes to, and the other side becomes a piece of its own, pushed the other way, where there is room)
          const t = this._treePlane(T, p, pl, x, z, this._pl4);
          const N = this._freeTree();
          if (N && N !== T) {
            this._copyTree(N, T); N.mask = 1 << p; N.born = ++this._serial;
            const Q2 = N.pl2[p]; Q2[0] = t[0] * side; Q2[1] = t[1] * side; Q2[2] = t[2] * side; Q2[3] = t[3] * side;
            N.kx[p] = -T.kx[p]; N.kz[p] = -T.kz[p];
          }
          P2[0] = -t[0] * side; P2[1] = -t[1] * side; P2[2] = -t[2] * side; P2[3] = -t[3] * side;
        }
        this._stageDirty = true;
      }
    }
  }
  // The world plane pl in piece p's own frame (from its foot, before its fall), as it lies now, into out
  _treePlane(T, p, pl, x, z, out) {
    const th = T.falls[p] ? FALL * Math.min(1, Math.pow(Math.max(0, T.t - T.delay) / FALL_T, 2)) : 0;
    const ax = Math.cos(T.fa[p]), az = Math.sin(T.fa[p]), r = 0.16 * T.size;
    const pvx = -az * r, pvy = T.yp[p], pvz = ax * r;                       // (the pivot: the fall's own edge)
    const e = T.kt[p] >= 0 ? Math.min(1, T.kt[p] / 0.4) : 0, kk = e * e * (3 - 2 * e);
    const tx = T.tx[p] + T.kx[p] * kk, ty = -T.drop[p], tz = T.tz[p] + T.kz[p] * kk;
    // n turned back by the fall: about (ax, 0, az) by -th
    const nx = pl[0], ny = pl[1], nz = pl[2], c = Math.cos(-th), sn = Math.sin(-th), dot = ax * nx + az * nz;
    const cx = 0 * nz - az * ny, cy = az * nx - ax * nz, cz = ax * ny - 0 * nx;  // (axis x n)
    const mx = nx * c + cx * sn + ax * dot * (1 - c), my = ny * c + cy * sn, mz = nz * c + cz * sn + az * dot * (1 - c);
    out[0] = mx; out[1] = my; out[2] = mz;
    out[3] = nx * (x + pvx + tx) + ny * (T.y + pvy + ty) + nz * (z + pvz + tz) + pl[3] - (mx * pvx + my * pvy + mz * pvz);
    return out;
  }
  _freeTree() { for (const T of this.cutTreesList) if (!T.on) return T; return null; }
  _copyTree(N, T) {
    N.on = true; N.ki = T.ki; N.i = T.i; N.ax = T.ax; N.az = T.az; N.y = T.y; N.size = T.size; N.size0 = T.size0; N.own = T.own; N.alive = T.alive; N.mask = T.mask;
    N.pl.set(T.pl); N.pl2[0].set(T.pl2[0]); N.pl2[1].set(T.pl2[1]); N.fa.set(T.fa); N.yp.set(T.yp); N.t = T.t; N.delay = T.delay;
    N.tx.set(T.tx); N.tz.set(T.tz); N.kt.set(T.kt); N.kx.set(T.kx); N.kz.set(T.kz); N.falls.set(T.falls); N.drop.set(T.drop); N.rw = 0; N.bl = 0; N.still = false;
  }
  // Rewind (0.5 or more for a second) or bloom (two seconds) at its foot: it stands whole again
  _comeBack(sw, dt) {
    const b = sw.powers && sw.powers.b; if (!b) return;
    let rw = false, bl = false;
    for (let k = 0; k < 8; k++) { const o = k * 12; if (b[o + 6] <= 0) continue; if (b[o + 3] === 16 && Math.round(b[o + 7]) === 2) rw = true; if (b[o + 3] === 9) bl = true; }
    if (!rw && !bl) { if (this._timing) { for (const T of this.cutTreesList) { T.rw = 0; T.bl = 0; } this._stumpT.fill(0); this._hidT.fill(0); this._timing = false; } return; }
    this._timing = true;
    const wp = this.engine.worldPos || [0, 0];
    for (const T of this.cutTreesList) {
      if (!T.on) continue;
      const x = T.ax - wp[0], z = T.az - wp[1];
      const tb = bl ? this._bloomAt(b, x, z) : 0;
      T.rw = rw && sw.timeAt(x, z).rewind >= 0.5 ? T.rw + dt : 0; T.bl = tb > 0 ? T.bl + dt * tb : 0;
      if (T.rw >= 1 || T.bl >= 2) { this._restore(T.ki, T.i, T.ax, T.az, T.size0 || T.size, T.size0 || T.size, T.rw >= 1 ? REWOUND_S : REGROW_S); T.on = false; this._stageDirty = true; this.cutStats.restored++; }
    }
    for (let s = 0; s < this.nStumps; s++) {
      if (this._stumpKi[s] < 0) continue;
      const x = this._stumpAbs[s * 2] - wp[0], z = this._stumpAbs[s * 2 + 1] - wp[1];
      const sb = bl ? this._bloomAt(b, x, z) : 0;
      this._stumpT[s * 2] = rw && sw.timeAt(x, z).rewind >= 0.5 ? this._stumpT[s * 2] + dt : 0; this._stumpT[s * 2 + 1] = sb > 0 ? this._stumpT[s * 2 + 1] + dt * sb : 0;
      if (this._stumpT[s * 2] >= 1 || this._stumpT[s * 2 + 1] >= 2) { this._restoreStump(s, this._stumpT[s * 2] >= 1 ? REWOUND_S : REGROW_S); this._stageDirty = true; }
    }
    for (let h = 0; h < this.nHidden; h++) {
      if (this._hidKi[h] < 0) continue;
      const x = this._hidAbs[h * 2] - wp[0], z = this._hidAbs[h * 2 + 1] - wp[1];
      const hb = bl ? this._bloomAt(b, x, z) : 0;
      this._hidT[h * 2] = rw && sw.timeAt(x, z).rewind >= 0.5 ? this._hidT[h * 2] + dt : 0; this._hidT[h * 2 + 1] = hb > 0 ? this._hidT[h * 2 + 1] + dt * hb : 0;
      if (this._hidT[h * 2] >= 1 || this._hidT[h * 2 + 1] >= 2) this._restoreHidden(h);
    }
  }
  // how fast bloom at (x, z) brings a cut tree back: 0 none, 1 any bloom (two seconds), REVIVE_FAST Bloom's Revive
  // (mode 4: one second)
  _bloomAt(b, x, z) {
    let f = 0;
    for (let k = 0; k < 8; k++) { const o = k * 12; if (b[o + 3] === 9 && b[o + 6] > 0 && hypP(x - b[o], z - b[o + 1]) < b[o + 2]) f = Math.max(f, Math.round(b[o + 7]) === 4 ? REVIVE_FAST : 1); }
    return f;
  }
  // its size back, as the map has it (by its place in the world: the window may have moved since); size0: its size as
  // the map made it (a giant's own); secs: grown back over so long (0: at once)
  _restore(ki, i, ax, az, size, size0 = size, secs = 0) {
    const wp = this.engine.worldPos || [0, 0], x = ax - wp[0], z = az - wp[1], D = this._data;
    if (i >= 0 && i * 4 + 2 < D.length && Math.abs(D[i * 4] - x) < 0.5 && Math.abs(D[i * 4 + 1] - z) < 0.5) {
      const c = this._chunkAt(ki, x, z); if (c < 0) return;
      this._size0[i] = size0;
      if (secs > 0 || Math.abs(size - size0) > 0.005 * size0) this._keep(ki, i);
      if (secs > 0 && this._regrowAdd(ki, i, ax, az, size, secs)) this._setSize(ki, c, i, size * 0.12);
      else this._setSize(ki, c, i, size);
    }
  }
  // ---- a tree growing back out of its stump (Bloom, rewind): its size rises to `size` over `secs` s, eased
  _regrowAdd(ki, i, ax, az, size, secs) {
    const L = this._regrow || (this._regrow = []);
    let e = null; for (const q of L) if (!q.on) { e = q; break; }
    if (!e) { if (L.length >= REGROW_MOST) return false; e = {}; L.push(e); }
    e.on = true; e.ki = ki; e.i = i; e.ax = ax; e.az = az; e.size = size; e.t = 0; e.T = secs; this._regrowing = true;
    return true;
  }
  _regrowTick(dt) {
    if (!this._regrowing) return;
    const wp = this.engine.worldPos || [0, 0], D = this._data; let any = false;
    for (const e of this._regrow) {
      if (!e.on) continue;
      e.t += dt; const k = Math.min(1, e.t / e.T), f = 0.12 + 0.88 * k * k * (3 - 2 * k);
      const x = e.ax - wp[0], z = e.az - wp[1];
      let i = e.i, c;
      if (i < 0 || i * 4 + 2 >= D.length || Math.abs(D[i * 4] - x) > 0.5 || Math.abs(D[i * 4 + 1] - z) > 0.5) { i = e.i = this._find(e.ki, x, z); c = this._foundC; } else c = this._chunkAt(e.ki, x, z);
      if (i < 0 || c < 0) { e.on = false; continue; }
      this._setSize(e.ki, c, i, e.size * f);
      if (k >= 1) e.on = false; else any = true;
    }
    this._regrowing = any;
  }
  // ---- giant trees (Bloom's fourth ability: game/powers.js GIANTS). A Giant trees brush (bloom, mode 5) held grows
  // the place under it (one within 8 m of it, or a new one); rewind (0.5 or more) over a place takes it back down.
  // A place whose growth has changed since its sizes were last written has them written again: each tree within G_R
  // of it is its own size (as the map made it) times 1 + (f - 1) w, w 1 within 0.4 G_R of the middle, easing to 0
  // at G_R. Trees cut (size 0) are left alone. At most G_WRITES a frame; what is left waits for the next.
  _giantTick(sw, dt) {
    const b = sw.powers && sw.powers.b; if (!b) return;
    const G = this._giants || (this._giants = []), wp = this.engine.worldPos || [0, 0];
    for (let k = 0; k < 8; k++) {
      const o = k * 12; if (b[o + 3] !== 9 || b[o + 6] <= 0 || Math.round(b[o + 7]) !== 5) continue;
      const ax = b[o] + wp[0], az = b[o + 1] + wp[1];
      let g = null; for (const q of G) if (q.on && hypP(q.ax - ax, q.az - az) < 8) { g = q; break; }
      if (!g) {
        for (const q of G) if (!q.on) { g = q; break; }
        if (!g && G.length < G_PLACES) { g = {}; G.push(g); }
        if (!g) { g = G[0]; for (const q of G) if (q.t0 < g.t0) g = q; }        // (all taken: the oldest gives way)
        g.on = true; g.ax = ax; g.az = az; g.f = 1; g.fw = 0; g.t0 = this.engine.time || 0;
      }
      g.f = Math.min(G_MOST, g.f + dt * G_RATE * Math.min(1, b[o + 6]));
    }
    let budget = G_WRITES;
    for (const g of G) {
      if (!g.on) continue;
      const x = g.ax - wp[0], z = g.az - wp[1];
      if (sw.timeAt && sw.timeAt(x, z).rewind >= 0.5) g.f = Math.max(1, g.f - dt * G_SHRINK);
      if (Math.abs(g.f - g.fw) < 0.01 || budget <= 0) continue;
      budget = this._giantWrite(g, x, z, budget);
      if (budget > 0) { g.fw = g.f; if (g.f <= 1.0001) g.on = false; }
    }
  }
  _giantWrite(g, x, z, budget) {
    const D = this._data, S0 = this._size0, st = this._chunkStep;
    for (let ki = 0; ki < this.kinds.length; ki++) {
      const K = this.kinds[ki]; if (K.reach <= 1000) continue;
      const ch = K.chunks;
      for (let cz = Math.floor((z - G_R) / st); cz <= Math.floor((z + G_R) / st); cz++) for (let cx = Math.floor((x - G_R) / st); cx <= Math.floor((x + G_R) / st); cx++) {
        const c = this._chunkAt(ki, cx * st + 1, cz * st + 1); if (c < 0) continue;
        const a = ch[c * 4], e = a + ch[c * 4 + 1];
        for (let i = a; i < e; i++) {
          const d = hypP(D[i * 4] - x, D[i * 4 + 1] - z); if (d >= G_R) continue;
          const now = D[i * 4 + 2]; if (now <= 0) continue;
          const u = Math.min(1, Math.max(0, (G_R - d) / (0.6 * G_R))), w = u * u * (3 - 2 * u), want = S0[i] * (1 + (g.f - 1) * w);
          if (Math.abs(now - want) <= 0.01 * want) continue;
          if (budget <= 0) return 0;
          this._keep(ki, i); this._setSize(ki, c, i, want); budget--;
          if (K.big && want > K.big[c]) K.big[c] = want;      // (the chunk's biggest, by which a whole far chunk is let go)
        }
      }
    }
    return budget;
  }
  // A tree about to stand at other than the map's size (grown giant, or growing back) has that size kept by its place
  // in the world, once: a move of the window carries the sizes as they stand into the new places, and reapplyCuts
  // puts the kept one back as the tree's own. Let go when the tree leaves the window or stands at its own size again.
  _keep(ki, i) {
    if (this._keptAt[i]) return;
    const L = this._kept, D = this._data;
    if (L.length >= KEEP_MOST) {
      // (full: those standing at their own size again are let go first)
      const A = this._keptAt; let n = 0;
      for (const r of L) { A[r.i] = 0; if (Math.abs(D[r.i * 4 + 2] - r.s0) <= 0.005 * r.s0) continue; L[n++] = r; A[r.i] = n; }
      L.length = n; if (n >= KEEP_MOST) return;
    }
    const wp = this.engine.worldPos || [0, 0];
    L.push({ ki, i, ax: D[i * 4] + wp[0], az: D[i * 4 + 1] + wp[1], s0: this._size0[i] }); this._keptAt[i] = L.length;
  }
  _restoreStump(s, secs = 0) { if (this._stumpKi[s] >= 0) this._restore(this._stumpKi[s], this._stumpI[s], this._stumpAbs[s * 2], this._stumpAbs[s * 2 + 1], this._stumpSize[s], this._stumpSize0[s] || this._stumpSize[s], secs); this._stumpKi[s] = -1; this._stumpsDirty = true; }
  _restoreHidden(h) { if (this._hidKi[h] >= 0) this._restore(this._hidKi[h], this._hidI[h], this._hidAbs[h * 2], this._hidAbs[h * 2 + 1], this._hidSize[h]); this._hidKi[h] = -1; }

  // the pieces' rows, by kind (one draw per kind), when anything about them changed; one discarded while warming up
  _stageCuts(sw) {
    const wp = this.engine.worldPos || [0, 0];
    if (wp[0] !== this._wp0 || wp[1] !== this._wp1) { this._wp0 = wp[0]; this._wp1 = wp[1]; this._stageDirty = true; this._stumpsDirty = true; }
    const warm = !!(sw && sw.warm > 0), R = this._stage, q = this.engine.device.queue;
    // the stumps (they move only with the window): their own part of the rows, written only when they change
    if (this._stumpsDirty) {
      const FS = this._firstS, NS = this._countS, base = MAX_CUT_TREES * 2;
      let n = 0;
      for (let ki = 0; ki < this.kinds.length; ki++) {
        FS[ki] = base + n; NS[ki] = 0; this._firstF[ki] = base + n; this._countF[ki] = 0;
        if (this.kinds[ki].reach <= 1000) continue;
        // (stumps cut level first: only their trunk is drawn; then the rest, lying halves, whole)
        for (let pass = 0; pass < 2; pass++) {
          if (pass === 1) { NS[ki] = n - (FS[ki] - base); this._firstF[ki] = base + n; }
          for (let s = 0; s < this.nStumps; s++) {
            if (this._stumpKi[s] !== ki || (this._stumpRow[s * PIECE + 5] > 0.3) !== (pass === 0)) continue;
            const o = (base + n) * PIECE; for (let k = 0; k < PIECE; k++) R[o + k] = this._stumpRow[s * PIECE + k];
            R[o] = this._stumpAbs[s * 2] - wp[0]; R[o + 1] = this._stumpAbs[s * 2 + 1] - wp[1]; n++;
          }
        }
        this._countF[ki] = base + n - this._firstF[ki];
      }
      if (n) q.writeBuffer(this.cutBuf, base * PIECE * 4, R, base * PIECE, n * PIECE);
      this._nStumpRows = n; this._stumpsDirty = false;
    }
    if (!this._stageDirty && !warm && !this._warmed) return;
    const F = this._first, N = this._countK;
    let n = 0;
    for (let ki = 0; ki < this.kinds.length; ki++) { F[ki] = 0; N[ki] = 0; }
    for (let ki = 0; ki < this.kinds.length; ki++) {
      F[ki] = n;
      if (this.kinds[ki].reach <= 1000) continue;
      for (const T of this.cutTreesList) {
        if (!T.on || T.ki !== ki) continue;
        for (let p = 0; p < 2; p++) if (T.mask & (1 << p)) { this._rowOf(T, p, R, n * PIECE, T.ax - wp[0], T.az - wp[1]); n++; }
      }
      N[ki] = n - F[ki];
    }
    this._warmed = false;
    if (!n && warm) {
      // (one piece in front of the eye, its plane discarding everything: the twin is drawn once while warming up)
      const ki = this.kinds.findIndex(k => k.reach > 1000);
      if (ki >= 0) { const u = this.engine.frameUBO.data; R.fill(0, 0, PIECE); R[0] = u[32] + 3; R[1] = u[34] + 3; R[2] = 1; R[7] = 1; R[16] = 1; F[ki] = 0; N[ki] = 1; n = 1; this._warmed = true; }
    }
    if (n) q.writeBuffer(this.cutBuf, 0, R, 0, n * PIECE);
    this._nPieces = n + (this._nStumpRows || 0); this._stageDirty = false;
  }

  // In the main pass after the folk (sword-ground's hook): one draw per kind with cut pieces
  drawCut(pass, c) {
    this.cutDraws = 0;
    if (!this.pCut || !this._nPieces) return;
    const sim = this.engine.sim;
    pass.setPipeline(this.pCut); pass.setBindGroup(1, this.groups[sim.schedule * Sim.CYCLE + sim.phase]);
    pass.setVertexBuffer(0, this.vb); pass.setVertexBuffer(1, this.cutBuf); pass.setIndexBuffer(this.ib, 'uint16');
    for (let ki = 0; ki < this.kinds.length; ki++) {
      const K = this.kinds[ki];
      for (let part = 0; part < 3; part++) {
        const n = part === 0 ? this._countK[ki] : part === 1 ? this._countS[ki] : this._countF[ki]; if (!n) continue;
        const count = part === 1 ? K.trunkCount : K.indexCount;
        pass.drawIndexed(count, n, K.firstIndex, K.baseVertex, part === 0 ? this._first[ki] : part === 1 ? this._firstS[ki] : this._firstF[ki]); this.cutDraws++;
        if (c) { c.draws++; c.tris += count / 3 * n; }
      }
    }
  }
  // After the window moved (reload): the cut ones are found again in the new places (within 0.5 m) and zeroed
  reapplyCuts() {
    if (!this.pCut || !this._pl) return;
    this._shadow(this._pl);
    const wp = this.engine.worldPos || [0, 0];
    // (the new places came over with the sizes as they stand, which _shadow took for the map's own: where a tree's
    // own was kept (a giant, or one growing back), it is put back. Without this, every move of the window grew the
    // giants 3x again from the size they had: the owner's "the tree keeps on growing", build 1043.)
    if (this._kept.length) {
      const L = this._kept, D = this._data; let n = 0;
      for (const r of L) {
        const i = this._find(r.ki, r.ax - wp[0], r.az - wp[1]);
        // (gone from the window (it comes back as the map has it), or standing at its own size again: let go)
        if (i < 0 || Math.abs(D[i * 4 + 2] - r.s0) <= 0.005 * r.s0) continue;
        this._size0[i] = r.s0; r.i = i; L[n++] = r; this._keptAt[i] = n;
      }
      L.length = n;
    }
    if (this._giants) for (const g of this._giants) g.fw = 0;      // (the giants' sizes are written afresh into the new places)
    // (the new places carry the zeroes over from the old: each record keeps the size it had as built, and gives it
    // back to the sizes kept aside, for Reset and rewind)
    for (const T of this.cutTreesList) if (T.on) T.i = this._again(T.ki, T.ax, T.az, T.size0 || T.size, wp);
    for (let s = 0; s < this.nStumps; s++) if (this._stumpKi[s] >= 0) this._stumpI[s] = this._again(this._stumpKi[s], this._stumpAbs[s * 2], this._stumpAbs[s * 2 + 1], this._stumpSize0[s] || this._stumpSize[s], wp);
    for (let h = 0; h < this.nHidden; h++) if (this._hidKi[h] >= 0) this._hidI[h] = this._again(this._hidKi[h], this._hidAbs[h * 2], this._hidAbs[h * 2 + 1], this._hidSize[h], wp);
    // (queued hits keep their places in the world and are found again when taken; searches move with the window)
    const D = this._data, q = this.engine.device.queue;
    for (let j = 0; j < this._nDirty; j++) { const id = this._dirtyList[j], lo = this._dirtyLo[id], hi = this._dirtyHi[id]; q.writeBuffer(this.inst, lo * 16, D, lo * 4, (hi - lo + 1) * 4); this._dirtyLo[id] = -1; }
    this._nDirty = 0; this._stageDirty = true;
  }
  _again(ki, ax, az, size, wp) { const i = this._find(ki, ax - wp[0], az - wp[1]); if (i >= 0) { this._setSize(ki, this._foundC, i, 0); this._size0[i] = size; } return i; }
  // Reset: every plant stands as the map has it; nothing is cut
  clearCuts() {
    if (!this.pCut || !this._pl) return;
    // (each record's own size first, where its plant still is: the sizes kept aside may have come zeroed with a move)
    for (const T of this.cutTreesList) if (T.on) this._restore(T.ki, T.i, T.ax, T.az, T.size0 || T.size);
    for (let s = 0; s < this.nStumps; s++) this._restoreStump(s);
    if (this._regrow) for (const e of this._regrow) e.on = false;
    if (this._giants) for (const g of this._giants) g.on = false;
    for (let h = 0; h < this.nHidden; h++) this._restoreHidden(h);
    for (const T of this.cutTreesList) T.on = false;
    this.nStumps = 0; this._stumpHead = 0; this._stumpKi.fill(-1); this.nHidden = 0; this._hidHead = 0; this._hidKi.fill(-1); this._qN = 0; this._qHead = 0; for (const S of this._scans) S.on = false;
    for (let i = 0, n = this._data.length >> 2; i < n; i++) this._data[i * 4 + 2] = this._size0[i];
    this._kept.length = 0; this._keptAt.fill(0);
    if (this._pl.data.byteLength) this.engine.device.queue.writeBuffer(this.inst, 0, this._pl.data);
    for (let j = 0; j < this._nDirty; j++) this._dirtyLo[this._dirtyList[j]] = -1;
    this._nDirty = 0; this._stageDirty = true; this._stumpsDirty = true;
  }
}
