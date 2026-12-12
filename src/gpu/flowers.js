// Flowers near the eye, drawn one by one. Where each one stands and what state it is in is worked out by the
// simulation every frame ('flowers near' and 'giants near' in wgsl/sim.js) and handed over as a buffer, tile by
// tile; here a small mesh is drawn once per entry. The vertex shader bends the stems with the wind they were given,
// drops petals (or a dandelion's seeds) bit by bit as they are torn off, wilts, chars, frosts and flattens them,
// and lights them. It reads no fields itself, so a field of thousands of flowers costs little. Far flowers are
// painted onto the ground instead (wgsl/painted.js); the two meet at the rim of the square, where these shrink away.
// There are two squares: one of small cells for the place's own small flowers (kind 0), and a wider one of metre
// cells for the giants (kind 1 dandelion, 2 daisy, 3 sunflower), which are seen from much further off.
// Vertex: where on its stem (x, share of the stem's height, z), offset from the middle of its head (in head
// radii), and: part + 4 x the kind this mesh is of (part 0 stem, 1 petal or down, 2 the head's middle, 3 leaf),
// the petal's turn to fall 0..1, which flower of the clump, a tone 0..1.
// Instance: the four numbers-of-four the simulation writes per flower; and the air in front of it (see FLOWER_AIR).
import { renderPipeline, computePipeline, layout, bindGroup, L } from './util.js';
import { FRAME, SKY } from './wgsl/common.js';
import { FLORA_GRID, FLORA_TILE, FLORA_CELL, GIANT_GRID, GIANT_TILE, GIANT_CELL, GIANT_TALL, GIANT_HEAD, GRASS_GRID, GRASS_TILE, GRASS_CELL, GRASS_KIND, GRASS_FAR } from './wgsl/sim.js';

// The two squares. ahead: how far ahead of the eye the square's middle lies (little of it is wasted behind);
// near, mid: tiles nearer than `near` are drawn with the full mesh, to `mid` with a plain one, beyond with the plainest.
// back: drawn smaller (the governor's reach), how far behind the eye the field still reaches.
const SMALL = { grid: FLORA_GRID, tile: FLORA_TILE, cell: FLORA_CELL, ahead: 15, near: 7, mid: 18, back: 5 };
const GIANT = { grid: GIANT_GRID, tile: GIANT_TILE, cell: GIANT_CELL, ahead: 44, near: 18, mid: 40, back: 8 };
// (the eye's height over the ground between which the giants' square shrinks away: m)
const GIANT_UP = [25, 45];
// The tall grass (kind 4) has a square of its own too, of the finest cells: a clump to each.
const GRASS = { grid: GRASS_GRID, tile: GRASS_TILE, cell: GRASS_CELL, ahead: 22, near: 5.5, mid: 14, back: 6 };
// The grass further off (the owner: "the grass should be visible from the whole map or whatever can render in your
// visual field up to 200 meters"): two rings of bigger cells beyond the near square, a broad tuft to each cell that
// stands for all the clumps the cell would hold. Each ring is a square like the others, placed ahead of the eye; its
// tufts grow in where the finer grass inside it shrinks away and shrink away at its own rim (wgsl/sim.js grassStage).
//   reach: the radius it fades out within, at most (m)   mesh: its tuft, as an index into BUILD
//   up0, up1: the eye's height over the ground between which the ring shrinks away (from high up the ground is painted)
//   bridge: how many tiles left out between two listed ones are drawn all the same, to make one draw call of them
const RINGS = [
  { ...GRASS_FAR[0], ahead: 16, back: 12, reach: 46, mesh: 5, up0: 30, up1: 70, bridge: 4 },
  { ...GRASS_FAR[1], ahead: 40, back: 30, reach: 180, mesh: 6, up0: 70, up1: 150, bridge: 6 },
];
for (const q of [SMALL, GIANT, GRASS, ...RINGS]) { q.tileM = q.tile * q.cell; q.tiles = q.grid / q.tile; q.half = q.tiles * q.tileM / 2; }
// (per sort of square, 0 small flowers, 1 giants, 2 tall grass, 3 and 4 the grass's two rings: its first and last
// kind, and the bits of its kinds)
const AIR_SETS = [SMALL, GIANT, GRASS, ...RINGS];
const SORT_FIRST = [0, 1, GRASS_KIND, GRASS_KIND, GRASS_KIND], SORT_LAST = [0, 3, GRASS_KIND, GRASS_KIND, GRASS_KIND], SORT_BITS = [1, 14, 1 << GRASS_KIND, 1 << GRASS_KIND, 1 << GRASS_KIND];
// How the plants knob (engine.plantReach 1 | 0.72 | 0.5 | 0.36) thins the rings: never their distance. Every tuft has
// three meshes, of fewer and broader blades (far off, breadth stands in for number): the knob's level says which each
// ring is drawn with (so a level really spares corners: an instance left out by chance would still be handed to the
// GPU). One mesh for a whole ring, so that its tiles, neighbours in the buffer, are drawn in few calls.
const RING_MESH = [[0, 1], [1, 1], [1, 2], [1, 2]];
function ringLevel(reach) { return reach >= 0.9 ? 0 : reach >= 0.6 ? 1 : reach >= 0.42 ? 2 : 3; }

function builder(kind) {
  const v = [], idx = [];
  const m = {
    v, idx,
    // ox, oz: metres from the foot; t: share of the stem's height; h: offset from the head's middle, in head radii
    vert(ox, t, oz, hx, hy, hz, part, order, flower, tone) { v.push(ox, t, oz, hx, hy, hz, part + 4 * kind, order, flower, tone); return v.length / 10 - 1; },
    tri(a, b, c) { idx.push(a, b, c); },
    // a stem: a three-sided column in two lengths (full), a flat strip, or one sliver
    stem(w, detail, flower = 0, ox = 0, oz = 0, top = 1) {
      if (detail === 2) { m.tri(m.vert(ox - w * 1.5, 0, oz, 0, 0, 0, 0, 0, flower, 0), m.vert(ox + w * 1.5, 0, oz, 0, 0, 0, 0, 0, flower, 0), m.vert(ox, top, oz, 0, 0, 0, 0, 0, flower, 1)); return; }
      const rows = detail === 0 ? [0, 0.5 * top, top] : [0, top], sides = detail === 0 ? 3 : 2;
      const ring = rows.map(t => { const o = []; for (let i = 0; i < sides; i++) { const a = i / sides * Math.PI * 2; o.push(m.vert(ox + Math.cos(a) * w, t, oz + Math.sin(a) * w, 0, 0, 0, 0, 0, flower, t / top)); } return o; });
      for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < (sides === 2 ? 1 : sides); i++) {
        const a = ring[k][i], b = ring[k][(i + 1) % sides], c = ring[k + 1][(i + 1) % sides], d = ring[k + 1][i];
        m.tri(a, b, c); m.tri(a, c, d);
      }
    },
  };
  return m;
}

// ---- the place's small flowers: a clump of three (two in the plain one), each a stem, leaves, five petals and a
// middle; far off, one flower with a bigger five-cornered head
function small(detail) {
  const m = builder(0);
  if (detail === 2) {
    m.stem(0.013, 2, 0, 0, 0, 0.9);
    const rim = [0, 1, 2, 3, 4].map(j => m.vert(0, 0.9, 0, Math.cos(j / 5 * Math.PI * 2) * 1.45, 0, Math.sin(j / 5 * Math.PI * 2) * 1.45, 1, j / 5, 0, 0.75));
    m.tri(rim[0], rim[1], rim[2]); m.tri(rim[0], rim[2], rim[3]); m.tri(rim[0], rim[3], rim[4]);
    return m;
  }
  const plain = detail === 1;
  const stand = plain ? [[0.02, -0.03, 1.0], [-0.09, 0.10, 0.80]] : [[0, 0, 1.0], [0.115, 0.06, 0.76], [-0.07, 0.125, 0.88]];
  stand.forEach(([ox, oz, hRel], f) => {
    const w = 0.011;
    if (plain) m.tri(m.vert(ox - w * 1.6, 0, oz, 0, 0, 0, 0, 0, f, 0), m.vert(ox + w * 1.6, 0, oz, 0, 0, 0, 0, 0, f, 0), m.vert(ox, hRel, oz, 0, 0, 0, 0, 0, f, 1));
    else {
      const rows = [0, 0.55 * hRel, hRel].map(t => [m.vert(ox - w, t, oz, 0, 0, 0, 0, 0, f, t), m.vert(ox + w, t, oz, 0, 0, 0, 0, 0, f, t)]);
      for (let k = 0; k < 2; k++) { m.tri(rows[k][0], rows[k][1], rows[k + 1][1]); m.tri(rows[k][0], rows[k + 1][1], rows[k + 1][0]); }
    }
    for (let l = 0; l < (plain ? (f === 0 ? 1 : 0) : 2); l++) {       // leaves at the foot
      const a = f * 2.1 + l * 2.6 + 0.4, dx = Math.cos(a), dz = Math.sin(a);
      m.tri(m.vert(ox - dz * 0.016, 0.02, oz + dx * 0.016, 0, 0, 0, 3, 0, f, 0), m.vert(ox + dz * 0.016, 0.02, oz - dx * 0.016, 0, 0, 0, 3, 0, f, 0), m.vert(ox + dx * 0.11, 0.30 * hRel, oz + dz * 0.11, 0, 0, 0, 3, 0, f, 1));
    }
    for (let j = 0; j < 6; j++) {                                      // fuller 6-petal cupped blossom with drooping tips
      const a = j / 6 * Math.PI * 2 + f * 0.7;
      const at = (da, r, tone, y = 0) => m.vert(ox, hRel, oz, Math.cos(a + da) * r, y, Math.sin(a + da) * r, 1, j / 6, f, tone);
      if (plain) m.tri(at(0, 0.06, 0.1, 0.02), at(-0.38, 0.96, 0.85, 0.04), at(0.38, 0.96, 0.85, 0.04));
      else { const c = at(0, 0.05, 0, 0.02), l = at(-0.36, 0.62, 0.58, 0.09), t = at(0, 1.04, 1.0, 0.02), r = at(0.36, 0.62, 0.58, 0.09); m.tri(c, l, t); m.tri(c, t, r); }
    }
    if (plain) m.tri(m.vert(ox, hRel, oz, 0.30, 0.06, 0, 2, 0, f, 0.5), m.vert(ox, hRel, oz, -0.15, 0.06, 0.26, 2, 0, f, 0.5), m.vert(ox, hRel, oz, -0.15, 0.06, -0.26, 2, 0, f, 0.5));
    else {
      const top = m.vert(ox, hRel, oz, 0, 0.12, 0, 2, 0, f, 1), rim = [0, 1, 2, 3].map(k => m.vert(ox, hRel, oz, Math.cos(k * Math.PI / 2 + 0.6) * 0.30, 0.03, Math.sin(k * Math.PI / 2 + 0.6) * 0.30, 2, 0, f, 0.3));
      for (let k = 0; k < 4; k++) m.tri(top, rim[k], rim[(k + 1) % 4]);
    }
  });
  // Photorealistic UE5 crossed alpha-cutout wildflower spray & meadow foliage cards on near clumps (part 3, hl0.z > 0.5 -> Layer 7)
  if (detail === 0) {
    for (let c = 0; c < 2; c++) {
      const az = c * 1.57 + 0.42, sx = Math.cos(az) * 0.26, sz = Math.sin(az) * 0.26;
      const b0 = m.vert(-sx, 0.0, -sz, 0.0, 0.0, 2.0, 3, 0, c, 0.0);
      const b1 = m.vert( sx, 0.0,  sz, 1.0, 0.0, 2.0, 3, 0, c, 0.0);
      const t0 = m.vert(-sx * 1.15, 1.05, -sz * 1.15, 0.0, 1.0, 2.0, 3, 0, c, 1.0);
      const t1 = m.vert( sx * 1.15, 1.05,  sz * 1.15, 1.0, 1.0, 2.0, 3, 0, c, 1.0);
      m.tri(b0, b1, t1); m.tri(b0, t1, t0);
    }
  }
  return m;
}

// A ball: twenty faces (full) or eight. Each corner has its own turn to go (a puffball loses its down in patches).
function ball(m, r, part, detail) {
  let P, T;
  if (detail === 0) {
    const t = (1 + Math.sqrt(5)) / 2;
    P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    T = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  } else {
    P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    T = [[2, 4, 0], [2, 0, 5], [2, 5, 1], [2, 1, 4], [3, 0, 4], [3, 5, 0], [3, 1, 5], [3, 4, 1]];
  }
  const ids = P.map((p, i) => { const l = Math.hypot(p[0], p[1], p[2]); return m.vert(0, 1, 0, p[0] / l * r, p[1] / l * r, p[2] / l * r, part, (i * 0.618 + 0.11) % 1, 0, 0.5 + 0.5 * p[1] / l); });
  for (const t of T) m.tri(ids[t[0]], ids[t[1]], ids[t[2]]);
}

// ---- a giant dandelion: a tall bare stem from a rosette of leaves, and a ball of down
function dandelion(detail) {
  const m = builder(1);
  m.stem(0.022, detail);
  for (let l = 0; l < [6, 2, 0][detail]; l++) {                        // the rosette, flat on the ground
    const a = l / [6, 3, 1][detail] * Math.PI * 2 + 0.3, dx = Math.cos(a), dz = Math.sin(a), len = 0.42 + 0.12 * (l % 2);
    m.tri(m.vert(-dz * 0.07, 0.012, dx * 0.07, 0, 0, 0, 3, 0, 0, 0.2), m.vert(dz * 0.07, 0.012, -dx * 0.07, 0, 0, 0, 3, 0, 0, 0.2), m.vert(dx * len, 0.035, dz * len, 0, 0, 0, 3, 0, 0, 1));
  }
  if (detail === 0) ball(m, 0.2, 2, 1);                                // what is left when the down has gone
  ball(m, 1.0, 1, detail === 2 ? 1 : 0);                               // (round until far off: with eight faces it reads as a spike)
  return m;
}

// A sculpted head of gracefully arched ray petals round a middle, facing up (the shader turns it toward the sun).
function rays(m, count, inner, side, detail) {
  for (let j = 0; j < count; j++) {
    const a = j / count * Math.PI * 2, half = Math.PI / count;
    const flutter = (j % 2 ? 0.035 : -0.025);
    const at = (da, r, tone, y = 0) => m.vert(0, 1, 0, Math.cos(a + da) * r, y, Math.sin(a + da) * r, 1, (j * 0.618) % 1, 0, tone);
    if (detail === 0) {
      const c = at(0, inner, 0.1, 0.02), l = at(-half * 0.85, side, 0.62, 0.07 + flutter);
      const t = at(0, 1.04, 1.0, -0.06 + flutter), r = at(half * 0.85, side, 0.62, 0.07 + flutter);
      m.tri(c, l, t); m.tri(c, t, r);
    } else m.tri(at(0, inner * 0.8, 0.2, 0.02), at(-half * 0.92, 0.98, 0.85, 0.02), at(half * 0.92, 0.98, 0.85, 0.02));
  }
}
function disc(m, r, rise, sides) {
  const top = m.vert(0, 1, 0, 0, rise, 0, 2, 0, 0, 0), rim = [];
  for (let k = 0; k < sides; k++) rim.push(m.vert(0, 1, 0, Math.cos(k / sides * Math.PI * 2 + 0.3) * r, 0.03, Math.sin(k / sides * Math.PI * 2 + 0.3) * r, 2, 0, 0, 1));
  for (let k = 0; k < sides; k++) m.tri(top, rim[k], rim[(k + 1) % sides]);
}
// A leaf on the stem: out to one side at a given height.
function stemLeaf(m, t, a, len, wide, lobes) {
  const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx;
  const base = m.vert(dx * 0.02, t, dz * 0.02, 0, 0, 0, 3, 0, 0, 0.2), tip = m.vert(dx * len, t + 0.02, dz * len, 0, 0, 0, 3, 0, 0, 1);
  if (!lobes) { m.tri(base, m.vert(dx * len * 0.45 + sx * wide, t + 0.04, dz * len * 0.45 + sz * wide, 0, 0, 0, 3, 0, 0, 0.6), tip); return; }
  const l = m.vert(dx * len * 0.4 + sx * wide, t + 0.05, dz * len * 0.4 + sz * wide, 0, 0, 0, 3, 0, 0, 0.6), r = m.vert(dx * len * 0.4 - sx * wide, t + 0.05, dz * len * 0.4 - sz * wide, 0, 0, 0, 3, 0, 0, 0.6);
  m.tri(base, l, tip); m.tri(base, tip, r);
}

// ---- a giant daisy: white rays round a yellow middle, on a leafy stem
function daisy(detail) {
  const m = builder(2);
  m.stem(0.024, detail);
  if (detail === 0) { stemLeaf(m, 0.22, 0.5, 0.34, 0.07, true); stemLeaf(m, 0.42, 3.4, 0.30, 0.06, true); stemLeaf(m, 0.60, 1.9, 0.22, 0.05, false); }
  else if (detail === 1) stemLeaf(m, 0.3, 0.5, 0.32, 0.08, false);
  rays(m, [13, 8, 5][detail], 0.24, 0.66, detail);
  disc(m, 0.31, [0.15, 0.12, 0.10][detail], [6, 4, 3][detail]);
  return m;
}

// ---- a sunflower: a thick stem with broad leaves, short rays round a wide dark middle
function sunflower(detail) {
  const m = builder(3);
  m.stem(0.05, detail);
  if (detail === 0) { stemLeaf(m, 0.28, 0.4, 0.62, 0.20, true); stemLeaf(m, 0.44, 3.3, 0.58, 0.19, true); stemLeaf(m, 0.60, 1.8, 0.50, 0.16, true); stemLeaf(m, 0.74, 4.9, 0.40, 0.13, true); }
  else if (detail === 1) { stemLeaf(m, 0.32, 0.4, 0.6, 0.2, false); stemLeaf(m, 0.56, 3.3, 0.52, 0.18, false); }
  // (its dark middle a little under half its width, as a real one's: at 0.62 of it (until build 903) a field seen from
  // the air was brown blots)
  rays(m, [16, 9, 6][detail], 0.42, 0.74, detail);
  disc(m, 0.46, [0.07, 0.06, 0.05][detail], [8, 5, 4][detail]);
  return m;
}
// ---- tall grass: UE5 botanical meadow clump of gracefully arching rounded-normal blades (hl0.x = across -1..+1 for
// per-pixel curved midrib & dew highlight!) + 2 crossed alpha-cutout feathery seed-plume grass cards up close (Layer 6).
function grassClump(detail) {
  const m = builder(GRASS_KIND);
  const blades = [9, 7, 4][detail], wide = [0.028, 0.034, 0.060][detail];
  for (let b = 0; b < blades; b++) {
    const az = b * 2.39996 + 0.35 + (b % 3) * 0.12;
    const out = 0.14 + ((b * 5) % 5) * 0.058, len = 0.62 + ((b * 7) % 6) * 0.105;
    const dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx;
    const rad0 = 0.025 + Math.sqrt((b + 0.5) / blades) * 0.14;
    const bx = dx * rad0, bz = dz * rad0;
    const tw = (b % 2 ? 1 : -1) * 0.035;
    const a = m.vert(bx - sx * wide, 0, bz - sz * wide, -1, 0, 0, 0, 0, b, 0);
    const c = m.vert(bx + sx * wide, 0, bz + sz * wide,  1, 0, 0, 0, 0, b, 0);
    if (detail === 0) {
      const m1x = bx + dx * out * 0.48 + sx * tw * 0.4, m1z = bz + dz * out * 0.48 + sz * tw * 0.4;
      const m2x = bx + dx * out * 1.45 + sx * tw,       m2z = bz + dz * out * 1.45 + sz * tw;
      const tx  = bx + dx * out * 2.75 + sx * tw * 1.6, tz  = bz + dz * out * 2.75 + sz * tw * 1.6;
      const e1 = m.vert(m1x - sx * wide * 0.86, len * 0.38, m1z - sz * wide * 0.86, -1, 0, 0, 0, 0, b, 0.36);
      const f1 = m.vert(m1x + sx * wide * 0.86, len * 0.38, m1z + sz * wide * 0.86,  1, 0, 0, 0, 0, b, 0.40);
      const e2 = m.vert(m2x - sx * wide * 0.52, len * 0.78, m2z - sz * wide * 0.52, -1, 0, 0, 0, 0, b, 0.74);
      const f2 = m.vert(m2x + sx * wide * 0.52, len * 0.78, m2z + sz * wide * 0.52,  1, 0, 0, 0, 0, b, 0.78);
      const tip = m.vert(tx, len * 0.96, tz, 0, 0, 0, 0, 0, b, 1.0);
      m.tri(a, c, f1); m.tri(a, f1, e1);
      m.tri(e1, f1, f2); m.tri(e1, f2, e2);
      m.tri(e2, f2, tip);
    } else if (detail === 1) {
      const m1x = bx + dx * out * 0.95, m1z = bz + dz * out * 0.95;
      const e = m.vert(m1x - sx * wide * 0.72, len * 0.56, m1z - sz * wide * 0.72, -1, 0, 0, 0, 0, b, 0.56);
      const f = m.vert(m1x + sx * wide * 0.72, len * 0.56, m1z + sz * wide * 0.72,  1, 0, 0, 0, 0, b, 0.56);
      const tip = m.vert(bx + dx * out * 2.55, len * 0.96, bz + dz * out * 2.55, 0, 0, 0, 0, 0, b, 1.0);
      m.tri(a, c, f); m.tri(a, f, e); m.tri(e, f, tip);
    } else {
      const tip = m.vert(bx + dx * out * 2.4, len, bz + dz * out * 2.4, 0, 0, 0, 0, 0, b, 1.0);
      m.tri(a, c, tip);
    }
  }
  // 2 crossed alpha-cutout feathery meadow grass & golden seed-plume cards up close (part 3, hl0 = (u, v, 1.0) -> Layer 6)
  if (detail === 0) {
    for (let c = 0; c < 2; c++) {
      const az = c * 1.57 + 0.65, sx = Math.cos(az) * 0.34, sz = Math.sin(az) * 0.34;
      const dx = -Math.sin(az) * 0.14, dz = Math.cos(az) * 0.14;
      const b0 = m.vert(-sx, 0.0, -sz, 0.0, 0.0, 1.0, 3, 0, c, 0.0);
      const b1 = m.vert( sx, 0.0,  sz, 1.0, 0.0, 1.0, 3, 0, c, 0.0);
      const m0 = m.vert(-sx * 1.05 + dx * 0.4, 0.54, -sz * 1.05 + dz * 0.4, 0.0, 0.52, 1.0, 3, 0, c, 0.52);
      const m1 = m.vert( sx * 1.05 + dx * 0.4, 0.54,  sz * 1.05 + dz * 0.4, 1.0, 0.52, 1.0, 3, 0, c, 0.52);
      const t0 = m.vert(-sx * 1.12 + dx, 1.06, -sz * 1.12 + dz, 0.0, 1.0, 1.0, 3, 0, c, 1.0);
      const t1 = m.vert( sx * 1.12 + dx, 1.06,  sz * 1.12 + dz, 1.0, 1.0, 1.0, 3, 0, c, 1.0);
      m.tri(b0, b1, m1); m.tri(b0, m1, m0);
      m.tri(m0, m1, t1); m.tri(m0, t1, t0);
    }
  }
  return m;
}
// ---- grass further off: one tuft for a whole cell of a ring (1.2 m, then 3.84 m): broad curving blades spread over the cell
function tuft(span, wide, counts) {
  return detail => {
    const m = builder(GRASS_KIND), blades = counts[detail], w = wide * counts[0] / blades;
    for (let b = 0; b < blades; b++) {
      const fr = (b + 0.5) / blades, az = b * 2.39996 + 0.4, rad = span * 0.5 * Math.sqrt(fr);
      const bx = Math.cos(az) * rad, bz = Math.sin(az) * rad, tw = b * 1.7 + 0.9, len = 0.70 + ((b * 3) % 5) * 0.085;
      const sx = Math.cos(tw), sz = Math.sin(tw), out = 0.14 + ((b * 5) % 4) * 0.06;
      const a = m.vert(bx - sx * w, 0, bz - sz * w, -1, 0, 0, 0, 1, b, 0), c = m.vert(bx + sx * w, 0, bz + sz * w, 1, 0, 0, 0, 1, b, 0);
      m.tri(a, c, m.vert(bx - sz * out * 1.35, len, bz + sx * out * 1.35, 0, 0, 0, 0, 1, b, 1));
    }
    return m;
  };
}
const BUILD = [small, dandelion, daisy, sunflower, grassClump, tuft(RINGS[0].cell, 0.075, [10, 6, 4]), tuft(RINGS[1].cell, 0.22, [8, 5, 3])];

export const FLOWER_DRAW = /* wgsl */`
${FRAME}
${SKY}
@group(1) @binding(0) var tFolAlb : texture_2d_array<f32>; // Colab UE5 Cutout Foliage (Layer 6: meadow grass, Layer 7: wildflower spray)
@group(1) @binding(1) var tFolNrm : texture_2d_array<f32>; // Colab UE5 Cutout Foliage (Marigold Nx, Nz, AO, Translucency)
@group(1) @binding(2) var sFol : sampler;
struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) color : vec3f,
  @location(1) uv : vec4f,    // xy: cardUV or (across, tAlong); z: mode (0=blade/petal, 1=grass card L6, 2=wildflower card L7); w: lit/petalShade
  @location(2) tint : vec4f,  // rgb: biome flower accent tint (L7) or sunlit highlight color; w: cloudVis (1-cb.a)
  @location(3) airA : vec3f,  // additive haze/cloud front (so card alpha-cutouts & micro-shading stay sealed behind clouds!)
}
@vertex fn vs(@location(0) a0 : vec3f, @location(1) hl0 : vec3f, @location(2) a2 : vec4f,
              @location(3) i0 : vec4f, @location(4) i1 : vec4f, @location(5) i2 : vec4f, @location(6) i3 : vec4f,
              @location(7) airM : vec4f, @location(8) airA : vec4f) -> VOut {
  var o : VOut;
  let scale = i0.w;
  let code = i32(a2.x + 0.5); let part = code % 4;
  let kind = i32(floor(i3.z)); let own = fract(i3.z) / 0.99;
  if (scale <= 0.0 || code / 4 != kind) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let isCard = part == 3 && ((kind == ${GRASS_KIND} && hl0.z > 0.5) || (kind == 0 && hl0.z > 1.5));
  let cardMode = select(0.0, select(1.0, 2.0, kind == 0), isCard);
  let t = a0.y;
  let r = fract(own * 7.31 + a2.z * 0.37 + 0.13);
  let r2 = fract(own * 13.7 + a2.z * 0.61);
  var tall = F.flora[3].w; var wide = F.flora[2].w; var spread = 1.15;
  if (kind == ${GRASS_KIND}) { tall = 1.0; spread = 1.0; }
  if (kind == 1) { tall = ${GIANT_TALL[1]}; wide = ${GIANT_HEAD[1]}; spread = 1.4; } else if (kind == 2) { tall = ${GIANT_TALL[2]}; wide = ${GIANT_HEAD[2]}; spread = 1.4; } else if (kind == 3) { tall = ${GIANT_TALL[3]}; wide = ${GIANT_HEAD[3]}; spread = 1.4; }
  let ang = own * 6.2832; let ca = cos(ang); let sa = sin(ang);
  var foot = vec2f(ca * a0.x - sa * a0.z, sa * a0.x + ca * a0.z) * scale * spread;
  if (kind == ${GRASS_KIND}) { foot *= (0.55 + 0.45 * scale) / scale; }
  var hl = select(vec3f(ca * hl0.x - sa * hl0.z, hl0.y, sa * hl0.x + ca * hl0.z), vec3f(0.0), isCard || kind == ${GRASS_KIND});
  let petals = i2.x; let scorch = i2.y; let frost = i2.z;
  let wilt = max(smoothstep(0.05, 0.5, scorch), frost * 0.8);
  let hgt = tall * scale * (0.82 + 0.36 * r) * (1.0 - 0.35 * wilt) * (1.0 + 0.12 * clamp(i3.w, -0.5, 2.5));
  // ---- the stem: it leans with the wind it was given (bending more toward the top), nods a little by itself,
  // and hangs its head its own way when wilted
  let time = F.cam.w;
  var lean = i1.xy;
  lean += vec2f(sin(time * (1.7 + r * 1.3) + r * 40.0), cos(time * (1.3 + r2) + r2 * 17.0)) * 0.03 * (1.0 + length(lean) * 3.0) * select(1.0, 0.5, kind > 0);
  lean += vec2f(cos(r * 6.2832), sin(r * 6.2832)) * wilt * 0.45;
  let l2 = min(dot(lean, lean), 1.3);
  var side = lean * hgt * t * t;
  var y = hgt * t * (1.0 - 0.42 * l2 * t);
  // flattened: it lies where it fell
  let flat = i1.z;
  side = mix(side, vec2f(cos(r * 6.2832 + 1.0), sin(r * 6.2832 + 1.0)) * hgt * t, flat); y *= 1.0 - 0.93 * flat;
  // ---- the head
  let head = wide * scale * (0.85 + 0.3 * r2);
  if (part == 1) {
    // each petal has its turn to go as they are torn off
    let keep = step(a2.y + r * 0.08, petals * 1.08 + 0.0005);
    if (kind == 1) {
      // a puffball: as its down goes the ball thins and draws in, a little unevenly, until only the knob is left
      hl *= (0.2 + 0.8 * pow(petals, 0.6)) * (1.0 - 0.4 * (1.0 - petals) * a2.y) * smoothstep(0.0, 0.06, petals) * (1.0 - 0.5 * smoothstep(0.3, 0.9, scorch));
    } else {
      // petals stand open or as a cup (and close in frost), droop when wilted, curl when scorched
      let rad = length(hl.xz);
      var cup = F.flora[1].w; if (kind > 0) { cup = 0.10; }
      cup = clamp(cup + frost * 0.5, 0.0, 1.0);
      hl = vec3f(hl.x * (1.0 - 0.5 * cup), hl.y + rad * (cup - wilt * 0.7), hl.z * (1.0 - 0.5 * cup)) * keep * (1.0 - 0.45 * smoothstep(0.3, 0.9, scorch));
    }
  }
  if ((part == 1 || part == 2) && kind >= 2) {
    // a sunflower's head faces the sun squarely, a daisy's a little, each a bit its own way; wilted, it hangs
    let sun2 = F.sunDir.xz / max(length(F.sunDir.xz), 0.01);
    let turn = (r2 - 0.5) * 0.7; let ct = cos(turn); let st = sin(turn);
    let f = vec2f(sun2.x * ct - sun2.y * st, sun2.x * st + sun2.y * ct);
    let tilt = select(0.45, 1.05, kind == 3) + wilt * 0.9;
    let al = dot(hl.xz, f); let ac = hl.xz - f * al;
    let al2 = al * cos(tilt) + hl.y * sin(tilt);
    hl = vec3f(ac.x + f.x * al2, hl.y * cos(tilt) - al * sin(tilt), ac.y + f.y * al2);
  }
  if (part == 1 || part == 2) { hl.y -= dot(hl.xz, lean) * 0.6 * (1.0 - flat); }          // the head turns the way it leans
  // a giant's head right in front of the eye draws in, so that walking among them does not fill the picture with one
  if ((part == 1 || part == 2) && kind >= 1 && kind <= 3) {
    hl *= smoothstep(1.1, 3.2, distance(vec3f(i0.x + foot.x + side.x, i0.y + y, i0.z + foot.y + side.y), F.cam.xyz));
  }
  let world = vec3f(i0.x + foot.x + side.x + hl.x * head, i0.y + y + hl.y * head, i0.z + foot.y + side.y + hl.z * head);
  o.pos = toClip(world);

  // ---- colour
  var c = vec3f(0.5);
  if (kind == 0) {
    // the place's three flower colours, each flower one of them, every petal a little lighter at its tip
    c = F.flora[4].rgb * (0.62 + 0.5 * t + 0.25 * a2.w * f32(part == 3));
    if (part == 1) {
      var tint = F.flora[2].rgb; if (r < i3.x) { tint = F.flora[0].rgb; } else if (r < i3.y) { tint = F.flora[1].rgb; }
      c = tint * (0.80 + 0.30 * r2) * mix(0.68, 1.10, a2.w);
    } else if (part == 2) { c = F.flora[3].rgb * (0.85 + 0.3 * a2.w); }
  } else if (kind == ${GRASS_KIND}) {
    // grass: green or straw as the swathe it stands in is, darker at the foot, paler at the tips; where it grows
    // tallest the tips carry seed heads, paler still. The bent parts of a wave catch the light.
    let green = mix(F.grass[0].rgb, F.grass[1].rgb, i3.x);
    // (deep in the clump the blades shade each other; each clump a little greener or more golden than the next)
    // (the far rings' tufts, a2.y 1: their broad blades stand apart, so their feet are shaded less)
    c = green * mix(0.18 + 0.90 * t * (0.4 + 0.6 * t), 0.50 + 0.55 * t, a2.y) * (0.78 + 0.42 * r2) * mix(vec3f(0.92, 1.06, 0.95), vec3f(1.06, 1.02, 0.88), r);
    c = mix(c, F.grass[1].rgb * 1.15, smoothstep(0.84, 1.0, t) * i3.y * 0.4);
    c *= 1.0 + 0.25 * min(length(i1.xy), 1.0) * t;
  } else if (kind == 1) {
    // dandelion: a pale stem, dark leaves, white down (greyer underneath), a small pale knob when the down has gone
    if (part == 0) { c = vec3f(0.36, 0.50, 0.22) * (0.7 + 0.4 * a2.w); }
    else if (part == 3) { c = vec3f(0.16, 0.38, 0.09) * (0.75 + 0.4 * a2.w); }
    else if (part == 1) { c = vec3f(0.94, 0.96, 0.98) * (0.66 + 0.38 * a2.w) * (0.92 + 0.12 * r2); }
    else { c = vec3f(0.66, 0.62, 0.42) * (0.7 + 0.4 * a2.w); }
  } else if (kind == 2) {
    // daisy: white rays, a yellow middle
    if (part == 0) { c = vec3f(0.22, 0.42, 0.14) * (0.7 + 0.4 * a2.w); }
    else if (part == 3) { c = vec3f(0.17, 0.38, 0.11) * (0.75 + 0.4 * a2.w); }
    else if (part == 1) { c = vec3f(0.99, 0.99, 0.96) * mix(0.74, 1.04, a2.w); }
    else { c = mix(vec3f(1.0, 0.80, 0.10), vec3f(0.92, 0.56, 0.03), a2.w); }
  } else {
    // sunflower: deep yellow rays, a dark middle with a lighter ring
    if (part == 0) { c = vec3f(0.25, 0.40, 0.12) * (0.7 + 0.4 * a2.w); }
    else if (part == 3) { c = vec3f(0.14, 0.33, 0.08) * (0.75 + 0.45 * a2.w); }
    else if (part == 1) { c = vec3f(1.0, 0.70, 0.03) * mix(0.78, 1.10, a2.w) * (0.92 + 0.14 * r2); }
    else { c = mix(vec3f(0.13, 0.07, 0.025), vec3f(0.44, 0.26, 0.07), a2.w * a2.w); }
  }
  c = mix(c, vec3f(0.40, 0.29, 0.12) * (0.7 + 0.3 * f32(part == 1)), smoothstep(0.05, 0.5, scorch) * 0.85);     // dried
  c = mix(c, vec3f(0.03, 0.028, 0.026), smoothstep(0.5, 0.95, scorch));                                          // charred
  c = mix(c, vec3f(0.82, 0.90, 1.0), frost * 0.7);                                                               // frosted
  // ---- light: the sun (petals let it through, and glow against it), the sky, the land's shadow
  let sunC = F.sunColor.rgb * F.sunColor.a; let sunDir = F.sunDir.xyz;
  let view = normalize(F.cam.xyz - world);
  var through = pow(max(dot(-view, sunDir), 0.0), 2.6) * 0.85 * f32(part == 1);
  if (kind == ${GRASS_KIND}) { through = pow(max(dot(-view, sunDir), 0.0), 1.8) * 1.35 * t * t; }
  let bladeSheen = select(0.0, pow(max(dot(normalize(view + sunDir), normalize(vec3f(lean.x, 1.0, lean.y))), 0.0), 14.0) * 0.28 * t, kind == ${GRASS_KIND});
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * select(1.0, 0.72, kind == ${GRASS_KIND});
  var col = c * (sunC * (0.52 + 0.38 * max(sunDir.y, 0.0) + through + bladeSheen) * i1.w + skyL * (0.55 + 0.28 * f32(part == 1)) + sunC * vec3f(0.80, 0.46, 0.24) * 0.09);
  col += vec3f(3.2, 1.0, 0.18) * clamp(i2.w, 0.0, 1.5) * (0.3 + 0.7 * t);                 // on fire
  if (F.fx.w > 0.0) { col = timeTint(col, world.xz); }
  let litCol = col * airM.rgb;
  var accent = F.flora[2].rgb;
  if (r < i3.x) { accent = F.flora[0].rgb; } else if (r < i3.y) { accent = F.flora[1].rgb; }
  if (kind == ${GRASS_KIND}) { accent = F.grass[1].rgb * 1.15; }
  o.color = litCol;
  o.airA = airA.rgb;
  if (isCard) {
    o.uv = vec4f(hl0.x, 1.0 - hl0.y, cardMode, select(i3.y, petals, kind == 0));
  } else {
    let across = select(a2.w * 2.0 - 1.0, hl0.x, kind == ${GRASS_KIND});
    o.uv = vec4f(across, t, select(0.0, -1.0, kind == ${GRASS_KIND}), select(f32(part == 1), i1.w, kind == ${GRASS_KIND}));
  }
  let cloudVis = clamp(max(airM.r, max(airM.g, airM.b)), 0.0, 1.0);
  o.tint = vec4f(accent * (sunC * (0.65 + 0.35 * max(sunDir.y, 0.0)) * i1.w + skyL * 0.65) * airM.rgb, cloudVis);
  if (F.fx.z > 0.0) {
    o.color = fogBanks(litCol + airA.rgb, view, distance(F.cam.xyz, world)) - airA.rgb;
  }
  return o;
}
fn flHash(p : vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  // Always evaluate derivatives in uniform control flow BEFORE any branch or discard!
  let dU = dpdx(v.uv.xy); let dV = dpdy(v.uv.xy);
  let mode = v.uv.z;
  // ---- Mode 1 / 2: Photorealistic UE5 Alpha-Cutout Meadow Grass Seed-Plumes (Layer 6) & Wildflower Bouquets (Layer 7)
  if (mode > 0.5) {
    let layer = select(6, 7, mode > 1.5);
    let dim = textureDimensions(tFolAlb).x;
    if (dim >= 32u) {
      let pxUV = max(length(dU), length(dV));
      let lod = clamp(log2(max(pxUV * f32(dim), 1.0)), 0.0, 8.0);
      let ta = textureSampleLevel(tFolAlb, sFol, v.uv.xy, layer, lod);
      if (ta.a < 0.44) { discard; }
      let tn = textureSampleLevel(tFolNrm, sFol, v.uv.xy, layer, lod);
      let aLin = ta.rgb * ta.rgb;
      let aLum = max(dot(aLin, vec3f(0.2126, 0.7152, 0.0722)), 0.02);
      let ao = mix(0.55, 1.12, tn.b);
      let nx = tn.r * 2.0 - 1.0; let nz = tn.g * 2.0 - 1.0;
      let sunKick = 1.0 + clamp(nx * F.sunDir.x + nz * F.sunDir.z, -0.6, 0.7) * 0.42;
      let isGreen = smoothstep(0.015, 0.12, ta.g - max(ta.r, ta.b) * 0.85);
      var col = v.color * clamp(aLum * 4.4, 0.35, 1.95);
      if (layer == 7) {
        // Green leaves/stems keep rich botanical texture; bright petals take biome wildflower tint!
        let flowerCol = mix(v.tint.rgb * clamp(aLum * 3.8, 0.5, 1.7), col, isGreen);
        col = mix(col, flowerCol, smoothstep(0.1, 0.5, v.uv.w));
      } else {
        // Golden meadow seed plumes & sunlit clover tips shimmer above deep rooted grass
        col = mix(v.tint.rgb * clamp(aLum * 3.8, 0.45, 1.85), col, isGreen);
      }
      return vec4f(col * ao * sunKick + v.airA, 1.0);
    }
    // Crisp procedural botanical cutout fallback (instant upgrade even before foliage_v1.bin finishes baking!)
    let u = v.uv.x; let y = 1.0 - v.uv.y; // y: 0 bottom -> 1 top
    if (layer == 6) {
      // Feathery meadow grass stalks + drooping golden seed-head panicles
      var a = 0.0; var seed = 0.0; var sh = 1.0;
      for (var i = 0; i < 5; i++) {
        let fi = f32(i);
        let x0 = 0.16 + fi * 0.17;
        let lean = (fi - 2.0) * 0.095;
        let h = 0.72 + 0.24 * fract(fi * 0.618 + 0.2);
        let cx = x0 + lean * y * y;
        let w = 0.022 * (1.0 - 0.72 * clamp(y / h, 0.0, 1.0));
        let stalk = smoothstep(w + 0.012, w - 0.008, abs(u - cx)) * step(y, h);
        let top = clamp((y - h * 0.64) / (h * 0.36), 0.0, 1.0);
        let spW = 0.068 * sin(top * 3.14159) * (0.65 + 0.35 * sin(top * 28.0));
        let plume = smoothstep(spW + 0.012, spW - 0.010, abs(u - cx)) * step(h * 0.64, y) * step(y, h);
        if (plume > a) { a = plume; seed = 1.0; sh = 0.85 + 0.30 * sin(top * 28.0); }
        if (stalk > a) { a = stalk; sh = 0.75 + 0.45 * y; }
      }
      if (a < 0.45) { discard; }
      let col = mix(v.color * sh, v.tint.rgb * sh, seed * 0.82);
      return vec4f(col + v.airA, 1.0);
    } else {
      // Natural leafy wildflower spray with stems, serrated basal leaves & clustered 5-petal blooms
      var a = 0.0; var bloom = 0.0; var sh = 1.0;
      for (var i = 0; i < 3; i++) {
        let fi = f32(i);
        let bx = 0.24 + fi * 0.26; let bh = 0.56 + 0.28 * select(0.4, 1.0, i == 1);
        let cx = bx + (fi - 1.0) * 0.08 * y * y;
        let st = smoothstep(0.022, 0.008, abs(u - cx)) * step(y, bh);
        if (st > a) { a = st; sh = 0.72 + 0.35 * y; }
        let d = vec2f(u - (bx + (fi - 1.0) * 0.08 * bh * bh), y - bh);
        let r = length(d); let ang = atan2(d.y, d.x);
        let pet = (0.095 + 0.038 * cos(ang * 5.0 + fi * 1.3)) * smoothstep(0.05, 0.35, v.uv.w);
        let fl = smoothstep(pet + 0.014, pet - 0.012, r);
        if (fl > a) { a = fl; bloom = smoothstep(0.024, 0.045, r); sh = 0.85 + 0.25 * (r / max(pet, 0.02)); }
      }
      let lfL = smoothstep(0.11, 0.02, length(vec2f((u - 0.30) * 1.4, (y - 0.22) * 2.2)));
      let lfR = smoothstep(0.11, 0.02, length(vec2f((u - 0.70) * 1.4, (y - 0.26) * 2.2)));
      a = max(a, max(lfL, lfR));
      if (a < 0.45) { discard; }
      let col = mix(v.color * sh, v.tint.rgb * sh, bloom);
      return vec4f(col + v.airA, 1.0);
    }
  }
  // ---- Mode -1: Per-pixel Unreal Engine 3D Curved Grass Blade Shading (midrib, curved dew specular, deep root AO!)
  if (mode < -0.5) {
    let ac = abs(v.uv.x); let t = v.uv.y;
    let curve = 1.0 - 0.16 * ac * ac;                                 // rounded botanical blade cross-section
    let midrib = 1.0 + 0.14 * (1.0 - smoothstep(0.0, 0.28, ac));      // sunlit pale keel down blade spine
    let dew = pow(max(1.0 - ac, 0.0), 3.0) * t * t * 0.16 * v.uv.w;   // subtle specular ridge on curved upper blade
    let rootAO = mix(0.68, 1.06, smoothstep(0.0, 0.34, t));           // rich soil-contact root occlusion
    return vec4f(v.color * (curve * midrib * rootAO + dew) + v.airA, 1.0);
  }
  // ---- Mode 0: Sculpted 3D Petals & Stems (velvety cupped gradient from dark throat to sunlit translucent rim)
  let petalGrad = select(1.0, 0.82 + 0.30 * smoothstep(-0.6, 0.9, v.uv.x), v.uv.w > 0.5);
  return vec4f(v.color * petalGrad + v.airA, 1.0);
}
`;

// The air between the eye and each flower or clump, once per instance instead of once per corner of its mesh (a clump
// spans a metre at most): airBetween's parts after time bent (the cloud's shadow, the haze, the clouds in front) each
// act on a colour as col * m + a per channel, and so do all of them together. (The mist's banks are affine too, but
// thick enough to differ across one clump: the drawing does them per corner.) Worked out at the
// middle of the stem's height, from this frame's cloud picture, and written as M and A (half floats) beside the
// instance, where the drawing reads them. Instances with nothing standing there are skipped.
export const FLOWER_AIR = /* wgsl */`
${FRAME}
${SKY}
struct Inst { a : vec4f, b : vec4f, c : vec4f, d : vec4f }
@group(1) @binding(0) var<storage, read> inst : array<Inst>;
@group(1) @binding(1) var<storage, read_write> air : array<vec4u>;
@group(1) @binding(2) var<storage, read> tiles : array<u32>;
@compute @workgroup_size(64) fn main(@builtin(workgroup_id) wg : vec3u, @builtin(local_invocation_id) l : vec3u) {
  let i = tiles[wg.y] + wg.x * 64u + l.x;
  let p = inst[i];
  let scale = p.a.w;
  if (scale <= 0.0) { return; }
  let kind = i32(floor(p.d.z));
  // (half the height it stands, as the drawing makes it, less its own variation)
  var tall = F.flora[3].w;
  if (kind == ${GRASS_KIND}) { tall = 1.0; } else if (kind == 1) { tall = ${GIANT_TALL[1]}; } else if (kind == 2) { tall = ${GIANT_TALL[2]}; } else if (kind == 3) { tall = ${GIANT_TALL[3]}; }
  let wilt = max(smoothstep(0.05, 0.5, p.c.y), p.c.z * 0.8);
  let hgt = tall * scale * (1.0 - 0.35 * wilt) * (1.0 + 0.12 * clamp(p.d.w, -0.5, 2.5)) * (1.0 - 0.93 * p.b.z);
  let world = p.a.xyz + vec3f(0.0, 0.5 * hgt, 0.0);
  let dist = distance(F.cam.xyz, world);
  let view = (F.cam.xyz - world) / max(dist, 1e-4);
  // the cloud's shadow takes the sun's share of the light
  let m0 = mix(0.48, 1.0, cloudShadow(world));
  // the haze
  let t = airTau(world.y, dist);
  let T = hazeThrough(t);
  let hz = airTint(view, 1.0 - exp(-(t.x + t.y + t.z))) * (1.0 - T);
  // the clouds in front
  let cb = cloudsBetween(world, dist);
  let M = m0 * T * (1.0 - cb.a);
  let A = hz * (1.0 - cb.a) + cb.rgb;
  air[i] = vec4u(pack2x16float(M.xy), pack2x16float(vec2f(M.z, 1.0)), pack2x16float(A.xy), pack2x16float(vec2f(A.z, 0.0)));
}
`;

// Is any of a box in view? planes: the four side planes of the view (a, b, c, d each).
function inView(p, x0, z0, s, y0, y1) {
  const x1 = x0 + s, z1 = z0 + s;
  for (let i = 0; i < 16; i += 4) {
    const a = p[i], b = p[i + 1], c = p[i + 2];
    if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
  }
  return true;
}

export class Flowers {
  constructor(engine) {
    this.engine = engine; this.count = 0; this.count2 = 0; this.draws = 0; this.tris = 0;
    this.mid = [0, 0]; this.fade = SMALL.half;            // the small flowers' square: its middle, and half the width it fades within
    this.mid2 = [0, 0]; this.fade2 = GIANT.half;          // the giants'
    this.mid3 = [0, 0]; this.fade3 = GRASS.half; this.count3 = 0;       // the tall grass's
    // the grass's two rings further off: tiles listed, middle, the radius each fades out within; farOff: none (tests)
    this.countF = [0, 0]; this.midF = [[0, 0], [0, 0]]; this.fadeF = [0, 0]; this.farOff = false; this._hole = [0, 0, 0, 0];
  }

  async load(map, hdrFormat, depthState) {
    const { device, lFrame } = this.engine;
    this.map = map;
    // where the bloom power has grown flowers and grass since the map was built: one byte per block of the map
    // (bit 0 small flowers, bit GRASS_KIND tall grass), so that those squares are drawn too
    this.block = 12; this.nb = Math.ceil(map.size / this.block); this.grown = new Uint8Array(this.nb * this.nb);
    // every kind's three meshes in one pair of buffers: mesh[kind * 3 + detail]
    const verts = [], all = []; this.mesh = [];
    for (let kind = 0; kind < BUILD.length; kind++) for (let detail = 0; detail < 3; detail++) {
      const m = BUILD[kind](detail);
      this.mesh.push({ first: all.length, count: m.idx.length, base: verts.length / 10 });
      for (const x of m.v) verts.push(x); for (const i of m.idx) all.push(i);
    }
    const vb = new Float32Array(verts), ib = new Uint16Array(all.length + (all.length & 1)); ib.set(all);
    this.vb = device.createBuffer({ label: 'flowers', size: vb.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.vb, 0, vb);
    this.ib = device.createBuffer({ label: 'flowers index', size: ib.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.ib, 0, ib);
    this.lFol = layout(device, 'flowers foliage', [L.tex(0, 'f', 'float', '2d-array'), L.tex(1, 'f', 'float', '2d-array'), L.samp(2, 'f')]);
    this.bgFol = bindGroup(device, 'flowers foliage', this.lFol, [this.engine.aaa.folAlbTex.view, this.engine.aaa.folNrmTex.view, this.engine.sFol]);
    this.pipeline = await renderPipeline(device, 'flowers', [lFrame, this.lFol], FLOWER_DRAW, {
      buffers: [
        { arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }] },
        { arrayStride: 64, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }, { shaderLocation: 4, offset: 16, format: 'float32x4' },
          { shaderLocation: 5, offset: 32, format: 'float32x4' }, { shaderLocation: 6, offset: 48, format: 'float32x4' }] },
        { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 7, offset: 0, format: 'float16x4' }, { shaderLocation: 8, offset: 8, format: 'float16x4' }] }],
      targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' });
    // ---- the air in front of each flower, worked out once per instance (FLOWER_AIR) after the clouds' picture of the
    // frame is made: its own layouts (seen by compute), a frame group per cloud history picture, and per set (small
    // flowers, giants, grass) the instances read, the air written (16 B each, indexed like them) and the tiles to do
    const { sim, frameUBO, cloudHist, sCloudPic } = this.engine;
    this.lAirFrame = layout(device, 'flowers air frame', [L.ubo(0, 'c'), L.tex(1, 'c', 'float', '2d-array'), L.samp(2, 'c')]);
    this.lAir = layout(device, 'flowers air', [L.buf(0, 'c', true), L.buf(1, 'c'), L.buf(2, 'c', true)]);
    this.pAir = await computePipeline(device, 'flowers air', [this.lAirFrame, this.lAir], FLOWER_AIR);
    this.bgAirFrame = cloudHist.map((t, i) => bindGroup(device, 'flowers air frame ' + i, this.lAirFrame, [frameUBO, t.view, sCloudPic]));
    // (the tiles of each set at its own 256-byte-aligned part of one small buffer, uploaded once a frame)
    const qs = AIR_SETS;
    this.airPart = qs.map(q => Math.ceil(q.tiles * q.tiles * 4 / 256) * 256);
    this.airBase = []; let airAll = 0; for (const part of this.airPart) { this.airBase.push(airAll); airAll += part; }
    this.airTiles = new Uint32Array(airAll / 4);
    this.airTileBuf = device.createBuffer({ label: 'flowers air tiles', size: this.airTiles.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.airN = qs.map(() => 0); this._seenTile = new Uint8Array(Math.max(...qs.map(q => q.tiles * q.tiles)));
    const ins = [sim.flowerBuf, sim.giantBuf, sim.grassBuf, ...sim.farBuf];
    this.airBuf = qs.map((q, k) => device.createBuffer({ label: 'flowers air ' + k, size: q.grid * q.grid * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX }));
    this.bgAir = qs.map((q, k) => bindGroup(device, 'flowers air ' + k, this.lAir, [ins[k], this.airBuf[k], { buffer: this.airTileBuf, offset: this.airBase[k], size: this.airPart[k] }]));
    // per tile to draw: first entry in the buffer, which mesh (the giants' tiles may be listed once per kind in them)
    this.list = new Int32Array(SMALL.tiles * SMALL.tiles * 2); this.list2 = new Int32Array(GIANT.tiles * GIANT.tiles * 2 * 3);
    this.list3 = new Int32Array(GRASS.tiles * GRASS.tiles * 2);
    this.listF = RINGS.map(q => new Int32Array(q.tiles * q.tiles * 2));
    const most = Math.max(this.list.length, this.list2.length, this.list3.length, ...this.listF.map(l => l.length));
    this._key = new Float64Array(most / 2); this._tmp = new Int32Array(most);
    return true;
  }

  // Which kinds of flower grow in this square of the map (as the map was built, and where bloom has grown them since):
  // one bit per kind (and one for tall grass).
  _kinds(x0, z0, s) {
    const m = this.map, n = m.n, bl = m.bloom, kd = m.bloomKind, c = m.cell;
    let bits = 0; const tl = m.tall;
    if (bl || tl) {
      const i0 = Math.max(0, Math.floor(x0 / c - 0.5)), i1 = Math.min(n - 1, Math.ceil((x0 + s) / c + 0.5));
      const j0 = Math.max(0, Math.floor(z0 / c - 0.5)), j1 = Math.min(n - 1, Math.ceil((z0 + s) / c + 0.5));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (bl && bl[j * n + i]) bits |= 1 << (kd ? kd[j * n + i] : 0); if (tl && tl[j * n + i] > 5) bits |= 1 << GRASS_KIND; }
    }
    if (this.anyGrown) {
      const B = this.block, nb = this.nb, g = this.grown;
      const a0 = Math.max(0, Math.floor(x0 / B)), a1 = Math.min(nb - 1, Math.floor((x0 + s) / B));
      const b0 = Math.max(0, Math.floor(z0 / B)), b1 = Math.min(nb - 1, Math.floor((z0 + s) / B));
      for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) bits |= g[j * nb + i];
    }
    return bits;
  }

  // Marks where the bloom power is at work (brushes of kind 9): flowers and grass may stand there from now on.
  markGrown(brushes) {
    if (!this.grown) return;
    const B = this.block, nb = this.nb, g = this.grown, mark = 1 | (1 << GRASS_KIND);
    for (let k = 0; k < brushes.length; k += 12) {
      if (brushes[k + 3] !== 9 || brushes[k + 6] <= 0) continue;
      const x = brushes[k], z = brushes[k + 1], r = brushes[k + 2] + B;
      // (over the whole map: every block, once, until the window moves or the world is put back)
      if (r > nb * B * 1.5) { if (!this._all) { for (let i = 0; i < g.length; i++) g[i] |= mark; this._all = true; this.anyGrown = true; } continue; }
      // (a strip: the slid form works from where it started to where it is)
      const x0 = brushes[k + 8] || x, z0 = brushes[k + 9] || z;
      // the blocks whose middles lie within r of the segment: on each row of blocks they are one span (the shape is
      // convex), found from the nearest block outward by halving; the span is filled at once (the array only ever
      // holds `mark`). Some hundred steps a row at most, whatever the size, instead of testing every block of the box.
      const sx = x - x0, sz = z - z0, l2 = sx * sx + sz * sz, r2 = r * r;
      const inside = (i, cz) => {
        const cx = (i + 0.5) * B, t = l2 > 0 ? Math.max(0, Math.min(1, ((cx - x0) * sx + (cz - z0) * sz) / l2)) : 0;
        const ex = cx - (x0 + sx * t), ez = cz - (z0 + sz * t); return ex * ex + ez * ez <= r2;
      };
      const j0 = Math.max(0, Math.floor((Math.min(z, z0) - r) / B)), j1 = Math.min(nb - 1, Math.floor((Math.max(z, z0) + r) / B));
      for (let j = j0; j <= j1; j++) {
        const cz = (j + 0.5) * B;
        // (the nearest point of the segment to this row's line, and the block under it)
        const t = l2 > 0 && sz !== 0 ? Math.max(0, Math.min(1, (cz - z0) / sz)) : (Math.abs(cz - z0) < Math.abs(cz - z) ? 0 : 1);
        const im = Math.max(0, Math.min(nb - 1, Math.floor((x0 + sx * t) / B)));
        if (!inside(im, cz)) continue;
        let lo = Math.max(0, Math.floor((Math.min(x, x0) - r) / B)), hi = im;          // leftmost inside: in (lo-1, hi]
        if (inside(lo, cz)) hi = lo; else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (inside(m, cz)) hi = m; else lo = m; }
        const a = hi;
        lo = im; hi = Math.min(nb - 1, Math.floor((Math.max(x, x0) + r) / B));          // rightmost inside: in [lo, hi+1)
        if (inside(hi, cz)) lo = hi; else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (inside(m, cz)) lo = m; else hi = m; }
        g.fill(mark, j * nb + a, j * nb + lo + 1); this.anyGrown = true;
      }
    }
  }

  // Marks the blocks of a square of land (window metres: corner x, z, side s) as grown: a piece of land kept while
  // the window was away came back with flowers or grass on it.
  markRect(x, z, s) {
    if (!this.grown) return;
    const B = this.block, nb = this.nb, mark = 1 | (1 << GRASS_KIND), i0 = Math.max(0, Math.floor(x / B)), i1 = Math.min(nb - 1, Math.floor((x + s - 0.01) / B));
    for (let j = Math.max(0, Math.floor(z / B)); j <= Math.min(nb - 1, Math.floor((z + s - 0.01) / B)); j++) if (i1 >= i0) this.grown.fill(mark, j * nb + i0, j * nb + i1 + 1);
    this.anyGrown = true;
  }
  // The window has moved by (dx, dz) m: so does where bloom has grown things (what comes in has none).
  shift(dx, dz) {
    if (!this.grown) return;
    this._all = false;
    // (in place: rows moved along with copyWithin, in the order that never reads a row already written)
    const nb = this.nb, g = this.grown, di = Math.round(dx / this.block), dj = Math.round(dz / this.block);
    if (Math.abs(di) >= nb || Math.abs(dj) >= nb) { g.fill(0); return; }
    const a0 = Math.max(-di, 0), a1 = nb - Math.max(di, 0);
    const row = j => {
      const sj = j + dj, o = j * nb;
      if (sj < 0 || sj >= nb) { g.fill(0, o, o + nb); return; }
      g.copyWithin(o + a0, sj * nb + a0 + di, sj * nb + a1 + di);
      g.fill(0, o, o + a0); g.fill(0, o + a1, o + nb);
    };
    if (dj > 0 || (dj === 0 && di >= 0)) for (let j = 0; j < nb; j++) row(j); else for (let j = nb - 1; j >= 0; j--) row(j);
  }
  // Back to the map as built (a new place, or the world reset).
  clearGrown() { if (this.grown) this.grown.fill(0); this.anyGrown = false; this._all = false; }

  // Places one square a little ahead of the eye and lists its tiles that grow something of its sort and are in view.
  // (hole: for a ring, the finer grass inside it: [x, z of its middle, the radius it fades out within, the width of
  // its rim]; tiles wholly inside that, where the ring has no tufts, are left out. ringMesh: which of its three meshes
  // a ring is drawn with)
  _square(q, list, sort, cam, look, planes, fade, mid, simArr, hole, ringMesh) {      // sort: 0 the small flowers, 1 the giants, 2 the tall grass, 3 and 4 its rings
    const giants = sort === 1, first = SORT_FIRST[sort], last = SORT_LAST[sort];
    const hl = Math.sqrt(look.dx * look.dx + look.dz * look.dz) || 1;
    // (drawn smaller, the round field comes back toward the eye so that it still starts a little behind it: kept at its
    // full distance ahead it began some metres in front of the feet, a patch of tall clumps out ahead that moved with
    // the eye)
    const ahead = Math.min(q.ahead, Math.max(0, fade - q.back));
    const px = cam.x + look.dx / hl * ahead, pz = cam.z + look.dz / hl * ahead;
    let tx = Math.floor(px / q.tileM) - q.tiles / 2, tz = Math.floor(pz / q.tileM) - q.tiles / 2;
    let mx = (tx + q.tiles / 2) * q.tileM, mz = (tz + q.tiles / 2) * q.tileM;
    // (the grass: the round field's middle goes smoothly with the eye, and the square of tiles is the one whose own
    // middle is nearest to it (never more than half a tile off: `fade` leaves that room). In steps with the tiles the
    // whole rim jumped a tile's width at once as the eye walked or turned.)
    if (sort >= 2) { tx = Math.round(px / q.tileM - q.tiles / 2); tz = Math.round(pz / q.tileM - q.tiles / 2); mx = px; mz = pz; }
    mid[0] = mx; mid[1] = mz;
    simArr[0] = tx * q.tile; simArr[1] = tz * q.tile;
    if (hole) { simArr[2] = mx; simArr[3] = mz; } else { simArr[2] = q.cell; simArr[3] = fade; }
    let k = 0, lastT = -9;
    for (let j = 0; j < q.tiles; j++) for (let i = 0; i < q.tiles; i++) {
      const x0 = (tx + i) * q.tileM, z0 = (tz + j) * q.tileM, cx = x0 + q.tileM / 2, cz = z0 + q.tileM / 2;
      // (round: the clumps and flowers fade out within a circle of radius `fade` round the middle, see wgsl/sim.js)
      const ex = Math.max(Math.abs(cx - mx) - q.tileM / 2, 0), ez = Math.max(Math.abs(cz - mz) - q.tileM / 2, 0);
      if (ex * ex + ez * ez > fade * fade) continue;
      if (hole && hole[2] > 0) {
        // (the tile's corner furthest from the finer grass's middle: within where no tuft of the ring is left)
        const hx = Math.abs(cx - hole[0]) + q.tileM / 2, hz = Math.abs(cz - hole[1]) + q.tileM / 2, hr = hole[2] - hole[3];
        if (hr > 0 && hx * hx + hz * hz < hr * hr) continue;
      }
      const bits = this._kinds(x0, z0, q.tileM) & SORT_BITS[sort];
      if (!bits) continue;
      const g = this.map.solidAt(cx, cz);
      if (!inView(planes, x0, z0, q.tileM, g - 6, g + (giants ? 22 : 14))) continue;
      const fx = cx - cam.x, fz = cz - cam.z, far = Math.sqrt(fx * fx + fz * fz), detail = hole ? ringMesh : far < q.near ? 0 : far < q.mid ? 1 : 2;
      if (hole) {
        // (a ring: a tile or two left out between this one and the last listed are listed after all, so that the run
        // of tiles is drawn in one call: a call costs the phone more than their few corners, most of them of
        // tufts that are not there or not in view)
        const t = j * q.tiles + i;
        if (t - lastT > 1 && t - lastT <= q.bridge + 1) for (let u = lastT + 1; u < t; u++) { const off = u * q.tile * q.tile; this._key[k / 2] = detail * 1e6 + GRASS_KIND * 1e5 + off; list[k++] = off; list[k++] = q.mesh * 3 + detail; }
        lastT = t;
      }
      for (let kind = first; kind <= last; kind++) if (bits & (1 << kind)) { const off = (j * q.tiles + i) * q.tile * q.tile; this._key[k / 2] = detail * 1e6 + kind * 1e5 + off; list[k++] = off; list[k++] = (hole ? q.mesh : kind) * 3 + detail; }
    }
    // the nearest band first (what is near hides what is behind it, and the GPU then skips drawing what is hidden),
    // and within a band by kind and place, so that neighbouring tiles of one mesh are drawn as one (see draw)
    // (an insertion sort: a few hundred tiles at most, nearly in order already, and no garbage)
    const nT = k / 2, key = this._key, tmp = this._tmp;
    for (let t = 0; t < nT * 2; t++) tmp[t] = list[t];
    for (let t = 1; t < nT; t++) {
      const kk = key[t], a = tmp[t * 2], b = tmp[t * 2 + 1]; let u = t - 1;
      while (u >= 0 && key[u] > kk) { key[u + 1] = key[u]; tmp[(u + 1) * 2] = tmp[u * 2]; tmp[(u + 1) * 2 + 1] = tmp[u * 2 + 1]; u--; }
      key[u + 1] = kk; tmp[(u + 1) * 2] = a; tmp[(u + 1) * 2 + 1] = b;
    }
    list.set(tmp.subarray(0, nT * 2));
    return nT;
  }

  // Before the frame: places both squares, tells the simulation where they are (it works the flowers out), and
  // whether there is anything to work out at all. reach: 1 = the full squares; less draws smaller ones (the governor's knob).
  prepare(cam, look, planes, reach = 1) {
    this.count = 0; this.count2 = 0; this.count3 = 0; this.draws = 0; this.tris = 0;
    const sim = this.engine.sim;
    this.countF[0] = 0; this.countF[1] = 0; this.fadeF[0] = 0; this.fadeF[1] = 0; sim.farOn[0] = false; sim.farOn[1] = false;
    if (!this.pipeline) { sim.floraOn = false; sim.giantsOn = false; sim.grassOn = false; return; }
    // (flowers and grass are drawn one by one only near the eye: from high up they are painted on the ground instead,
    // where tiny ones in rows would only flicker into stripes)
    const above = Math.max(0, cam.y - this.map.solidAt(cam.x, cam.z)), low = 1 - Math.min(1, Math.max(0, (above - 8) / 14));
    // (the giants, metres tall with heads a metre or more across, stay drawn one by one far higher: from 25 to 45 m
    // their square shrinks away. The owner (2026-12-06): "the flowers look horrible flying above them they dont render
    // till im close to them". Above that the painting stands them up: see painted.js)
    const lowG = 1 - Math.min(1, Math.max(0, (above - GIANT_UP[0]) / (GIANT_UP[1] - GIANT_UP[0])));
    // (none drawn one by one: the painting must not leave room for them either)
    if (low <= 0 && lowG <= 0) { sim.floraOn = false; sim.giantsOn = false; sim.grassOn = false; this.fade = 0; this.fade2 = 0; this.fade3 = 0; }
    else this._near(cam, look, planes, reach * low, lowG, reach);
    sim.flora4[4] = this.mid3[0]; sim.flora4[5] = this.mid3[1];       // (the near grass's own stage reads its middle here)
    this._rings(cam, look, planes, reach, above);
  }
  // reach: the small flowers' and the grass's (less from 8 m over the ground, none from 22 m); lowG: the giants' height
  // share (1 to 25 m up, none from 45 m); rG: the governor's share alone
  _near(cam, look, planes, reach, lowG = 1, rG = reach) {
    const sim = this.engine.sim;
    // (the giants' square keeps the governor's share, and shrinks to nothing as the eye rises through GIANT_UP)
    this.fade = SMALL.half * reach; this.fade2 = lowG > 0 ? GIANT.half * (0.4 + 0.6 * rG) * Math.min(1, lowG * 1.25) : 0;
    // (the grass's round field: within its square wherever its middle lies in the middle tile)
    this.fade3 = Math.min(GRASS.half * reach, GRASS.half - GRASS.tileM / 2);
    if (reach > 0 && (this.map.bloom || this.anyGrown)) this.count = this._square(SMALL, this.list, 0, cam, look, planes, this.fade, this.mid, sim.flora);
    if (this.fade2 > 2 && this.map.bloomKind) this.count2 = this._square(GIANT, this.list2, 1, cam, look, planes, this.fade2, this.mid2, sim.flora2);
    if (reach > 0 && (this.map.tall || this.anyGrown)) this.count3 = this._square(GRASS, this.list3, 2, cam, look, planes, this.fade3, this.mid3, sim.flora3);
    if (!(this.fade2 > 2)) this.fade2 = 0;
    sim.floraOn = this.count > 0; sim.giantsOn = this.count2 > 0; sim.grassOn = this.count3 > 0;
  }
  // The grass's two rings beyond the near square. The plants knob never shortens them (the owner's complaint was the
  // small circle of grass at the knob's low levels): it thins them (RING_MESH). Only the eye's height does: from high
  // up single tufts are specks, and the painted ground is the grass.
  _rings(cam, look, planes, reach, above) {
    const sim = this.engine.sim, f4 = sim.flora4;
    this._f4 = this._f4 || [f4.subarray(0, 4), f4.subarray(8, 12)];          // (made once: no garbage a frame)
    if (this.farOff || !(this.map.tall || this.anyGrown)) { f4[7] = 0; f4[15] = 0; return; }
    const meshes = RING_MESH[ringLevel(reach)];
    // (what lies inside the first ring: the near grass, if it is drawn at all)
    let hx = this.mid3[0], hz = this.mid3[1], hr = sim.grassOn ? this.fade3 : 0;
    for (let k = 0; k < RINGS.length; k++) {
      const q = RINGS[k], up = 1 - Math.min(1, Math.max(0, (above - q.up0) / (q.up1 - q.up0)));
      const fade = Math.min(q.reach, q.half - q.tileM / 2) * up, o = k * 8;
      this.fadeF[k] = fade;
      f4[o + 4] = hx; f4[o + 5] = hz; f4[o + 6] = hr; f4[o + 7] = fade;
      if (up > 0) {
        this._hole[0] = hx; this._hole[1] = hz; this._hole[2] = hr; this._hole[3] = k ? 22 : 9;
        this.countF[k] = this._square(q, this.listF[k], 3 + k, cam, look, planes, fade, this.midF[k], this._f4[k], this._hole, meshes[k]);
        sim.farOn[k] = this.countF[k] > 0;
        hx = this.midF[k][0]; hz = this.midF[k][1]; hr = fade;
      }
    }
  }
  // Nothing of the rings this frame (the plants are switched off).
  noRings() { this.countF[0] = 0; this.countF[1] = 0; this.fadeF[0] = 0; this.fadeF[1] = 0; const sim = this.engine.sim; sim.farOn[0] = false; sim.farOn[1] = false; }
  get farCount() { return this.countF[0] + this.countF[1]; }
  // (for the tests: what the rings cost this frame)
  farStats() { return { tiles: [this.countF[0], this.countF[1]], fade: [this.fadeF[0], this.fadeF[1]], tris: this.trisFar || 0 }; }

  // The air in front of every flower and clump that will be drawn this frame (FLOWER_AIR), over the tiles listed in
  // prepare and only for the sets draw will draw. cur: the cloud history picture made current this frame; desc: the
  // timer's pass descriptor, or a function that gives it (called only when the pass runs, so the slot is marked used
  // only then), or undefined.
  encodeAir(enc, cur, show = { flowers: true, grass: true }, desc) {
    if (!this.pAir) return;
    const seen = this._seenTile, tiles = this.airTiles; let any = false;
    for (let s = 0; s < AIR_SETS.length; s++) {
      const count = s === 0 ? this.count : s === 1 ? this.count2 : s === 2 ? this.count3 : this.countF[s - 3], list = s === 0 ? this.list : s === 1 ? this.list2 : s === 2 ? this.list3 : this.listF[s - 3], q = AIR_SETS[s];
      this.airN[s] = 0;
      if (!count || !(s >= 2 ? show.grass : show.flowers)) continue;
      // (a giants' tile is listed once per kind in it: its instances are done once)
      const per = q.tile * q.tile, base = this.airBase[s] / 4; let n = 0;
      seen.fill(0, 0, q.tiles * q.tiles);
      for (let k = 0; k < count; k++) { const off = list[k * 2], t = off / per; if (!seen[t]) { seen[t] = 1; tiles[base + n++] = off; } }
      this.airN[s] = n; any = true;
    }
    if (!any) return;
    this.engine.device.queue.writeBuffer(this.airTileBuf, 0, tiles);
    const cp = enc.beginComputePass(typeof desc === 'function' ? desc() : desc);
    cp.setPipeline(this.pAir); cp.setBindGroup(0, this.bgAirFrame[cur]);
    for (let s = 0; s < AIR_SETS.length; s++) {
      if (!this.airN[s]) continue;
      const q = AIR_SETS[s];
      cp.setBindGroup(1, this.bgAir[s]); cp.dispatchWorkgroups(q.tile * q.tile / 64, this.airN[s]);
    }
    cp.end();
  }

  // show: { flowers, grass }: which sets to draw (the benchmark switches them off one at a time to see what each costs)
  draw(pass, show = { flowers: true, grass: true }) {
    this.draws = 0; this.tris = 0;
    if (!this.count && !this.count2 && !this.count3 && !this.countF[0] && !this.countF[1]) return;
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(1, this.bgFol);
    pass.setVertexBuffer(0, this.vb); pass.setIndexBuffer(this.ib, 'uint16');
    const sim = this.engine.sim;
    const sets = this._sets || (this._sets = [[0, this.list, sim.flowerBuf, SMALL, 0], [0, this.list2, sim.giantBuf, GIANT, 1], [0, this.list3, sim.grassBuf, GRASS, 2], [0, this.listF[0], sim.farBuf[0], RINGS[0], 3], [0, this.listF[1], sim.farBuf[1], RINGS[1], 4]]);
    sets[0][0] = this.count; sets[1][0] = this.count2; sets[2][0] = this.count3; sets[3][0] = this.countF[0]; sets[4][0] = this.countF[1];
    this.trisFar = 0;
    for (const [count, list, buf, q, s] of sets) {
      if (!count || !(s >= 2 ? show.grass : show.flowers)) continue;
      const per = q.tile * q.tile;
      pass.setVertexBuffer(1, buf); pass.setVertexBuffer(2, this.airBuf[s]);
      // (neighbouring tiles of one mesh, next to each other in the buffer, are drawn as one)
      let run = null, first = 0, n = 0;
      for (let k = 0; k < count; k++) {
        const m = this.mesh[list[k * 2 + 1]], off = list[k * 2];
        if (n && m === run && off === first + n) n += per;
        else { if (n) { pass.drawIndexed(run.count, n, run.first, run.base, first); this.draws++; } run = m; first = off; n = per; }
        this.tris += m.count / 3 * per; if (s >= 3) this.trisFar += m.count / 3 * per;
      }
      if (n) { pass.drawIndexed(run.count, n, run.first, run.base, first); this.draws++; }
    }
  }

  destroy() { this.vb?.destroy(); this.ib?.destroy(); this.airTileBuf?.destroy(); for (const b of this.airBuf || []) b.destroy(); }
}
