// The home basin: the desert's hand-made map (3072 m a side, its corner at HOME, HOME of the world), as it was:
//   north-west : a slot canyon through the cliffs; a dry riverbed (wadi) leaves it and winds south-east
//   south-east : the playa, a dead-flat pan of cracked mud at the lowest point, where the wadi ends
//   south-west : the oasis: a spring-fed pool in a hollow, palms, grass, and rock outcrops to its west
//   centre, east, north : the dune field, crests across the prevailing wind (which blows from the west-north-west),
//                 gentle windward sides and slip faces at the angle of repose; one great star dune as a landmark
//   north      : a mesa standing in the basin
// The ring of cliffs is now the rim of a basin cut into the plateau round it: outside the old map the same rule
// gives the plateau's top (and the world takes over within a few hundred metres, see desert.js); the slot canyon
// goes on up into the plateau as a world canyon (desert-world.js), and so does a second gap in the east.
// Heights are metres: the basin floor lies between 12 and 34 m, the cliff tops near 130 m.
// Everything here works in metres from the home corner (lx = x - HOME): the noise is the old map's own.
import { HOME } from '../region.js';
import { Grid, terrace, fbmF, noise2F } from './desert-kit.js';
import { curve } from '../line.js';

export const SIZE = 3072;
export const POOL = 22.9;                // the oasis pool's level (m)
export const WADI = [[40, 500], [170, 560], [300, 640], [520, 760], [760, 980], [900, 1250], [1010, 1560], [1120, 1800], [1330, 1960], [1600, 2040], [1880, 2160], [2140, 2330], [2330, 2420]];
export const OASIS = [900, 2080], PLAYA = [2350, 2440], STAR = [1960, 1240], MESA = [1560, 660];
const BUTTES = [[640, 1930, 58, 46], [548, 2046, 36, 30], [730, 2240, 46, 27], [2640, 1690, 64, 56], [1250, 1150, 34, 26]];   // x, z, radius, height
export const MOUTH = 400;               // metres along the bed where the canyon opens into the basin
export const BAND = 450;                // how far beyond the old map its rule is worked out (the world blends in over it)

// The wadi's line, and beyond its head (out of the old map's west edge) the slot canyon's way on up into the
// plateau: s (metres along) is 0 at the old head and runs on below nought up the canyon.
const WS = curve(WADI), WLEN = WS[WS.length - 1];
const HX = WS[3] - WS[0], HZ = WS[4] - WS[1], HL = Math.hypot(HX, HZ), headX = HX / HL, headZ = HZ / HL;
// (the canyon above the head, in home metres: straight on out of the map for 300 m, then bending north-west)
export const UPCANYON = [[40, 500], [40 - 300 * headX, 500 - 300 * headZ], [-560, 250], [-760, 20], [-900, -260], [-1150, -480], [-1330, -760], [-1420, -1080]];
const UC = curve(UPCANYON);
// one list of points along both, s from the head
const LINE = (() => {
  const pts = [];
  for (let k = UC.length - 3; k >= 3; k -= 3) pts.push(UC[k], UC[k + 1], -UC[k + 2]);
  for (let k = 0; k < WS.length; k += 3) pts.push(WS[k], WS[k + 1], WS[k + 2]);
  return pts;
})();
export const UPLEN = UC[UC.length - 1];

// the bed falls all the way: down the slot canyon (from the plateau, then through the old map's edge at about
// 60 m) to its mouth (33 m), then gently across the basin to the playa (12.6 m)
const fallBasin = 20.4 / (WLEN - MOUTH);
export const bedAt = s => s >= 0 ? 33 - fallBasin * (s - MOUTH) + (s < MOUTH ? 24 * Math.pow((MOUTH - s) / MOUTH, 1.6) : 0)
  : 33 + fallBasin * MOUTH + 24 - 0.034 * s;

// The part of view v the home rule covers (cells), or null.
export function homeRange(v) {
  const lo = HOME - BAND, hi = HOME + SIZE + BAND;
  const i0 = Math.max(0, Math.floor((lo - v.x0) / v.cell)), i1 = Math.min(v.n, Math.ceil((hi - v.x0) / v.cell));
  const j0 = Math.max(0, Math.floor((lo - v.z0) / v.cell)), j1 = Math.min(v.n, Math.ceil((hi - v.z0) / v.cell));
  return i0 < i1 && j0 < j1 ? { i0, i1, j0, j1 } : null;
}

// The lattices the home rule reads: noise that varies slowly (12 m, as the old map had it), the finer noise it used
// to work out for every cell (now on a 6 m lattice: four times fewer, and the same to the eye; what only the mesa,
// the buttes and the oasis use is still worked out cell by cell there), and the wadi's line.
export function homeSetup(v, seed, r) {
  const H = HOME;
  const slow = new Grid(v, 12, 12, (x, z, o) => {
    const lx = x - H, lz = z - H;
    o[0] = fbmF(lx / 620, lz / 620, 4, seed); o[1] = fbmF(lx / 520, lz / 520, 3, seed + 11); o[2] = fbmF(lx / 500, lz / 500, 3, seed + 19);
    o[3] = fbmF(lx / 170, lz / 170, 3, seed + 47); o[4] = fbmF(lx / 760, lz / 760, 3, seed + 61); o[5] = fbmF(lx / 430, lz / 430, 3, seed + 63);
    o[6] = fbmF(lx / 900, lz / 900, 2, seed + 69); o[7] = fbmF(lx / 330, lz / 330, 2, seed + 77); o[8] = fbmF(lx / 72, lz / 72, 2, seed + 87);
    o[9] = fbmF(lx / 140, lz / 140, 3, seed + 3); o[10] = fbmF(lx / 120, lz / 120, 2, seed + 65); o[11] = fbmF(lx / 70, lz / 70, 2, seed + 71);
  }, r.i0, r.j0, r.i1, r.j1);
  const fine = new Grid(v, 6, 7, (x, z, o) => {
    const lx = x - H, lz = z - H;
    o[0] = fbmF(lx / 90, lz / 90, 3, seed + 13);
    o[1] = noise2F(lx / 55 + fbmF(lx / 200, lz / 200, 2, seed + 15) * 3, lz / 55, seed + 17);
    o[2] = fbmF(lx / 95, lz / 95, 3, seed + 73); o[3] = fbmF(lx / 34, lz / 34, 3, seed + 81); o[4] = fbmF(lx / 21, lz / 21, 2, seed + 83);
    o[5] = fbmF(lx / 48, lz / 48, 2, seed + 85); o[6] = fbmF(lx / 26, lz / 26, 2, seed + 89);
  }, r.i0, r.j0, r.i1, r.j1);
  // the wadi: how far each node of a 12 m lattice is from its line and how far along it (nodes further than 330 m
  // off are only marked far: nothing here looks further than about 250 m)
  const wad = new Grid(v, 12, 2, () => {}, r.i0, r.j0, r.i1, r.j1);
  {
    const { a, ni, nj, gi0, gj0, st } = wad, best = new Float32Array(ni * nj).fill(1e9), R = 330;
    for (let k = 0; k < ni * nj; k++) { a[k * 2] = 1e4; a[k * 2 + 1] = 0; }
    // (to the nearest point of the nearest stretch between two points of the line, so that the distance along it
    // runs on smoothly and the bed laid by it falls all the way)
    for (let p = 0; p + 3 < LINE.length; p += 3) {
      const px = LINE[p] + H, pz = LINE[p + 1] + H, qx = LINE[p + 3] + H, qz = LINE[p + 4] + H, s0 = LINE[p + 2], s1 = LINE[p + 5];
      const ux = qx - px, uz = qz - pz, ul = ux * ux + uz * uz || 1;
      const ia = Math.max(0, Math.ceil((Math.min(px, qx) - R) / st) - gi0), ib = Math.min(ni - 1, Math.floor((Math.max(px, qx) + R) / st) - gi0);
      const ja = Math.max(0, Math.ceil((Math.min(pz, qz) - R) / st) - gj0), jb = Math.min(nj - 1, Math.floor((Math.max(pz, qz) + R) / st) - gj0);
      for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) {
        const dx = (gi0 + i) * st - px, dz = (gj0 + j) * st - pz;
        let t = (dx * ux + dz * uz) / ul; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = dx - ux * t, ez = dz - uz * t, d = ex * ex + ez * ez, k = j * ni + i;
        if (d < best[k]) { best[k] = d; a[k * 2 + 1] = s0 + (s1 - s0) * t; }
      }
    }
    for (let k = 0; k < ni * nj; k++) if (best[k] <= R * R) a[k * 2] = Math.sqrt(best[k]);
  }
  const m = r.i1 - r.i0;
  return { slow, fine, wad, seed, rs: new Float32Array(m * 12), rf: new Float32Array(m * 7), rw: new Float32Array(m * 2), t: new Float64Array(16) };
}

export function homeRow(S, j) { S.slow.row(j, S.rs); S.fine.row(j, S.rf); S.wad.row(j, S.rw); }

// Slots of what one cell of either rule gives (desert.js blends the two)
//   h ground, sand, rock, gravel, mud, green (paint), water, palm, scrub, grass, thorn, aloe, reed (how thickly they
//   grow), fuel, tufts (sparse grass), wet (the water table), bed (1 the wadi's bed, 2 the playa it runs out onto),
//   keep (where sand may lie)
export const NO = 20;

const SM = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

// One cell of the old map at world x, z (q: its index in the row buffers), into o. (In parts, each small enough that
// the engine folds the little functions it calls into it.)
export function homeCell(S, q, x, z, wx, wz, o) {
  const t = S.t, x0 = x - HOME, z0 = z - HOME;
  // t: 0 dWadi, 1 sWadi, 2 hw, 3 bedMask, 4 od, 5 playa, 6 edge, 7 inWadi
  t[0] = S.rw[q * 2];
  const s0 = S.rw[q * 2 + 1];
  t[1] = s0 < 30 && s0 > -60 ? Math.min(s0, (x0 - WS[0]) * headX + (z0 - WS[1]) * headZ) : s0;
  homeLand(S, q, x0, z0, o, t);
  homeRocks(S, x0, z0, o);
  homeLow(S, q, x0, z0, o, t);
  homeWadi(S, x0, z0, o, t);
  homeSand(S, q, x0, z0, wx, wz, o, t);
  homePlants(S, q, x0, z0, o, t);
  homeMore(S, q, o, t);
}

// the basin floor, and the cliffs all round
function homeLand(S, q, x0, z0, o, t) {
  const rs = S.rs, a = q * 12, size = SIZE, dWadi = t[0], sWadi = t[1];
  // ---- the basin floor: tilted toward the playa, gently rolling
  let tilt = ((x0 - 300) + (z0 - 600)) / 4300; tilt = tilt < 0 ? 0 : tilt > 1 ? 1 : tilt;
  let h = 33 - 19 * tilt + rs[a] * 9 + rs[a + 9] * 1.6, rock = 0;
  // (the slot canyon's floor climbs toward the old map's edge: the land round it is raised to it, cliffs and all; out
  // of the old map the raise stays as it was at the edge, and the canyon is cut on up into the plateau)
  if (sWadi < MOUTH + 40 && dWadi < 230) h += SM(230, 110, dWadi) * SM(MOUTH + 40, MOUTH - 60, sWadi) * Math.max(0, bedAt(sWadi > -40 ? sWadi : -40) + 1 - h);
  // ---- the cliffs all round: three bands of sandstone with ledges between, cut by gullies
  const dx = (x0 - size / 2) / (size / 2), dz = (z0 - size / 2) / (size / 2);
  const ax = dx < 0 ? -dx : dx, az = dz < 0 ? -dz : dz;
  const rim = ((ax > az ? ax : az) * 0.42 + Math.sqrt(dx * dx + dz * dz) * 0.58) * (size / 2);
  let edge = size / 2 - rim + 110 + rs[a + 1] * 330;
  if (edge < 470) edge += S.rf[q * 7] * 30;
  let wall = SM(330, 150, edge);
  if (sWadi < MOUTH + 120) { const c = SM(MOUTH - 80, MOUTH + 120, sWadi); wall *= SM(22 + 30 * c, 95 + 60 * c, dWadi); }
  if (wall > 0) {
    const gully = 1 - 0.16 * SM(0.35, 0.7, S.rf[q * 7 + 1]) * SM(0, 0.5, wall);
    const top = 96 + rs[a + 2] * 22;
    h += terrace(wall * gully, 3) * top + wall * 6;
    rock = SM(0.02, 0.2, wall);
  }
  o[0] = h; o[2] = rock; t[6] = edge;
}
// the mesa and the buttes standing in the basin
function homeRocks(S, x0, z0, o) {
  let h = o[0], rock = o[2];
  const mx = x0 - MESA[0], mz = z0 - MESA[1], md0 = Math.sqrt(mx * mx * 0.5184 + mz * mz * 1.3225);
  if (md0 < 230) {
    const w = SM(175, 70, md0 + fbmF(x0 / 110, z0 / 110, 3, S.seed + 23) * 34);
    if (w > 0) { h += terrace(w, 2) * 78 + w * 4; rock = Math.max(rock, SM(0.03, 0.25, w)); }
  }
  for (let b = 0; b < BUTTES.length; b++) {
    const B = BUTTES[b], bx = x0 - B[0], bz = z0 - B[1], bd2 = bx * bx + bz * bz;
    if (bd2 > B[2] * B[2] * 2.25) continue;
    const bw = SM(B[2], B[2] * 0.3, Math.sqrt(bd2) + fbmF(x0 / 40, z0 / 40, 3, S.seed + 29) * B[2] * 0.3);
    if (bw > 0) { h += terrace(bw, 2) * B[3] + bw * 3; rock = Math.max(rock, SM(0.04, 0.3, bw)); }
  }
  o[0] = h; o[2] = rock;
}
// the oasis (level ground with a hollow in it) and the playa (dead flat, the lowest ground)
function homeLow(S, q, x0, z0, o, t) {
  let h = o[0];
  const rock = o[2];
  const ox = x0 - OASIS[0], oz = z0 - OASIS[1], od0 = Math.sqrt(ox * ox + oz * oz), od = od0 < 420 ? od0 + fbmF(x0 / 60, z0 / 60, 2, S.seed + 41) * 12 : od0;
  if (od < 340) {
    const oasis = SM(340, 160, od);
    h = h * (1 - oasis * (1 - rock)) + 24.2 * oasis * (1 - rock);
    h -= SM(96, 18, od) * 4.6;
    h += SM(140, 104, od) * SM(72, 104, od) * 0.7;
  }
  const px = x0 - PLAYA[0], pz = (z0 - PLAYA[1]) * 1.25, pd = Math.sqrt(px * px + pz * pz) + S.rs[q * 12 + 3] * 70;
  const playa = SM(330, 215, pd);
  if (playa > 0) h = h * (1 - playa) + (12.5 - 0.5 * SM(260, 0, pd)) * playa;
  o[0] = h; o[4] = playa; t[4] = od; t[5] = playa;
}
// the wadi: a flat gravel bed between cut banks, always going down (the banks are rough, the bed smooth; the bed itself
// is laid at its level, hollows filled with gravel, so that a flood runs all the way to the playa)
function homeWadi(S, x0, z0, o, t) {
  const dWadi = t[0], sWadi = t[1], playa = t[5];
  let hw = 15, bedMask = 0, gravel = 0, inWadi = 0;
  if (dWadi < 200) {
    let h = o[0];
    hw = 15 + 9 * SM(MOUTH, MOUTH + 600, sWadi) + noise2F(sWadi / 90, 3.7, S.seed + 51) * 5;
    const bed = bedAt(sWadi);
    // (its bed is cut on into the playa's rim, so that it runs out onto the playa at its own level)
    inWadi = SM(hw + 70, hw + 8, dWadi) * (1 - playa * SM(hw + 2, hw + 40, dWadi));
    const bank = SM(hw - 2, hw + 4, dWadi);
    const cut = bed + 3.3 * SM(hw - 2, hw + 9, dWadi) + (bank > 0 ? 0.25 * noise2F(x0 / 14, z0 / 14, S.seed + 53) * bank : 0);
    if (inWadi > 0) {
      const hc = Math.min(h, cut + (1 - inWadi) * 6);
      h = h * (1 - inWadi) + hc * inWadi;
      const fill = SM(hw + 9, hw + 2, dWadi) * (1 - playa);
      if (fill > 0 && h < cut) h += (cut - h) * fill;
    }
    bedMask = SM(hw + 6, hw - 4, dWadi) * (1 - playa);
    gravel = Math.max(bedMask, SM(0.0, 0.5, inWadi) * 0.45 * (1 - playa));
    o[0] = h; o[2] *= 1 - bedMask;
  }
  o[3] = gravel; o[16] = playa >= 0.5 ? 2 : bedMask > 0.5 ? 1 : 0;
  t[2] = hw; t[3] = bedMask; t[7] = inWadi;
}
// sand: the dune field, crests across the wind; the great star dune; a thin sheet nearly everywhere else
function homeSand(S, q, x0, z0, wx, wz, o, t) {
  const rs = S.rs, a = q * 12, rock = o[2], dWadi = t[0], hw = t[2], bedMask = t[3], od = t[4], playa = t[5], edge = t[6];
  const flatRock = 1 - SM(0.05, 0.5, rock);
  const keep = flatRock * (1 - playa) * (1 - SM(hw + 90, hw + 20, dWadi)) * (1 - SM(300, 185, od));
  // where the dunes stand high and where only a thin sheet of sand lies
  const erg = SM(-0.13, 0.16, rs[a + 4] + 0.07) * keep * SM(150, 420, edge);
  let sand = 0;
  if (erg > 0) {
    // crests bend into crescents: their line swings to and fro along its length
    const acr0 = -x0 * wz + z0 * wx;
    const warp = rs[a + 5] * 210 + rs[a + 10] * 24 + Math.sin(acr0 / 105 + rs[a + 7] * 7) * 26;
    const ph = (x0 * wx + z0 * wz + warp) / 178, fph = Math.floor(ph), saw = ph - fph;
    const profile = saw < 0.75 ? Math.pow(saw / 0.75, 1.35) : (1 - saw) / 0.25;
    // crests rise and die out along their length
    const life = SM(-0.35, 0.45, noise2F(acr0 / 300 + fph * 7.31, fph * 3.17, S.seed + 67) + rs[a + 6] * 0.8);
    sand = erg * (0.9 + profile * (4 + 17 * life));
    // smaller dunes riding on the big ones
    const ph2 = (x0 * wx + z0 * wz + warp * 0.6 + rs[a + 11] * 16) / 46, saw2 = ph2 - Math.floor(ph2);
    sand += erg * (saw2 < 0.72 ? saw2 / 0.72 : (1 - saw2) / 0.28) * 1.5 * SM(0.0, 0.5, profile) * (1 - SM(0.8, 1.0, profile));
  }
  // the great star dune
  const sx = x0 - STAR[0], sz = z0 - STAR[1], sd2 = sx * sx + sz * sz;
  if (sd2 < 950 * 950 && keep > 0) {
    const sd = Math.sqrt(sd2), th = Math.atan2(sz, sx);
    const arms = 1 - 0.34 * Math.cos(3 * th + 0.7 + sd / 260) - 0.08 * Math.cos(5 * th);
    // (the arms that face the wind run out long and low: the wind climbs them gently instead of hitting a wall)
    const upw = Math.max(0, -(sx * wx + sz * wz) / Math.max(sd, 1));
    const star = Math.max(0, 1 - sd * arms / (205 * (1 + 1.6 * upw * upw)));
    if (star > 0) sand = Math.max(sand, keep * 62 * Math.pow(star, 1.15) + sand * (1 - star));
  }
  // a thin sheet nearly everywhere else; drifts against the foot of the rocks; almost none in the riverbed
  sand = Math.max(sand, keep * (0.25 + 0.3 * Math.max(0, S.rf[q * 7 + 2] + 0.3)));
  sand += SM(0.0, 0.25, rock) * SM(0.6, 0.25, rock) * 2.2;
  sand = sand * (1 - bedMask * 0.93) * (1 - playa) + SM(1.0, 0.55, playa) * playa * 0.2;
  if (od < 75) sand *= 1 - SM(75, 40, od) * 0.8;
  if (rock > 0.5) sand *= SM(0.95, 0.5, rock) * 0.5;
  o[1] = sand > 0 ? sand : 0; o[17] = keep;
}
// plants: grass and palms at the oasis, dry scrub along the wadi, a tuft here and there
function homePlants(S, q, x0, z0, o, t) {
  const rf = S.rf, b = q * 7, rock = o[2], gravel = o[3], sand = o[1], dWadi = t[0], sWadi = t[1], hw = t[2], bedMask = t[3], od = t[4], playa = t[5];
  const patch = rf[b + 3], flatRock = 1 - SM(0.05, 0.5, rock);
  const nearW = dWadi < 260;
  const scrub = nearW ? SM(hw - 3, hw + 6, dWadi) * SM(hw + 60, hw + 16, dWadi) * SM(0.02, 0.32, patch + 0.12) * (1 - playa) * (sWadi > MOUTH - 150 ? 1 : 0) * 0.7 : 0;
  const tufts = SM(0.26, 0.42, rf[b + 4]) * SM(1.2, 0.35, sand) * flatRock * (1 - playa) * 0.28;
  // aloes: rosettes of thick leaves on stony ground and at the foot of the rocks
  const aloe = SM(0.18, 0.40, rf[b + 6]) * Math.min(1, SM(0.02, 0.2, rock) * SM(0.6, 0.3, rock) + gravel * 0.5 + 0.22 * SM(0.8, 0.3, sand) * flatRock) * (1 - playa) * (1 - bedMask);
  // thorn trees: flat-topped, standing apart on the plain round the oasis and back from the wadi's banks
  const thorn = ((nearW ? SM(hw + 170, hw + 50, dWadi) * SM(hw + 6, hw + 24, dWadi) * (sWadi > MOUTH - 100 ? 0.7 : 0) : 0) + (od < 600 ? SM(600, 320, od) * SM(170, 250, od) * 0.65 : 0))
    * SM(0.0, 0.34, S.rs[q * 12 + 8] + 0.12) * SM(1.6, 0.6, sand) * flatRock * (1 - playa);
  o[8] = scrub; o[10] = thorn; o[11] = aloe; o[14] = tufts;
  o[13] = Math.max(scrub, tufts, aloe * 0.3);
}
// the oasis's own: palms, grass, reeds, the pool and the damp ground round it; palms down the wadi from its mouth
function homeMore(S, q, o, t) {
  const rf = S.rf, b = q * 7, patch = rf[b + 3], dWadi = t[0], sWadi = t[1], hw = t[2], od = t[4], h = o[0], rock = o[2];
  let palms = 0, grass = 0, reed = 0, lush = 0, water = 0, wet = 0;
  if (od < 520) {
    // (the grove's edge wanders in and out in broad lobes, so that from up high it isn't a ring drawn with compasses;
    // past it, palms stand in ever thinner clumps out over the sand, each on its own scrap of green)
    const odE = od - S.rs[q * 12 + 10] * 320;
    lush = SM(270, 120, odE) * SM(48, 64, od);
    grass = lush * (0.55 + 0.45 * SM(-0.3, 0.3, patch));
    palms = SM(52, 68, od) * SM(250, 120, odE) * SM(-0.22, 0.14, rf[b + 5] + 0.08);
    const clump = SM(0.02, 0.17, S.rs[q * 12 + 11]) * SM(450, 240, odE) * SM(150, 240, odE) * 0.6;
    palms = Math.max(palms, clump * SM(-0.1, 0.25, rf[b + 5] + 0.05));
    lush = Math.max(lush, clump * 0.7 * SM(-0.1, 0.3, patch));
    grass = Math.max(grass, clump * 0.35);
    reed = SM(104, 86, od) * SM(56, 70, od) * (0.5 + 0.5 * SM(-0.3, 0.2, patch));
    // ---- water: the oasis pool, filled to the level its spring holds
    if (od < 110 && h < POOL) water = POOL - h;
    // the water table: the ground round the pool stays damp, the more the nearer it lies to the water's level
    wet = water > 0 ? 1 : 0.8 * SM(2.5, 0.3, h - POOL) * SM(200, 100, od);
  }
  if (dWadi < 70 && sWadi > MOUTH - 120 && sWadi < MOUTH + 760)
    palms += SM(hw + 40, hw + 10, dWadi) * SM(hw - 2, hw + 8, dWadi) * SM(MOUTH + 760, MOUTH + 260, sWadi) * SM(MOUTH - 120, MOUTH + 20, sWadi) * SM(-0.1, 0.3, patch) * 0.8;
  o[5] = lush * (0.6 + 0.4 * SM(-0.2, 0.4, patch)) + palms * 0.5; o[6] = water;
  o[7] = palms; o[9] = grass; o[12] = reed; o[15] = wet;
  o[13] = Math.min(1, Math.max(o[13], grass * 0.9, reed * 0.5)) * (1 - SM(0.3, 0.6, rock));
}
