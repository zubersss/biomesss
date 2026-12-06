// The prairie's world (21.5 km across, the old hand-made map in its middle): the big things that lie across it, worked
// out once for a seed and kept, and the land as a function of where one stands. prairie.js builds views of it.
//   the land   : the home map's long rolls and swells carried on over the whole world, with long swells drawn out
//                north-west to south-east (green in their swales, gold on their crests) and a fall to the south-east;
//                plateaus with low escarpments (cuestas: a rock lip, pines on the face, a green seep line at the foot)
//                in some country; toward the rim, in the last 1-3 km, either badlands (a bluff line, then benches and
//                canyons) or high grassy hills folded by gullies, by country. Round the home map the world's own
//                shapes fade out (over its last 300 m and the first 1.2 km beyond), so it stays as it was.
//   the river  : in from the west rim, round the south-west and south of the home map, out at the east rim, in wide
//                meanders on a floodplain between bluffs, through a gorge in the badlands at either end. Its level
//                and the floodplain's fall all the way: worked out once along its valley from the land, never from
//                water flowing in a view. Oxbow lakes and marsh on the floodplain, trees along its banks.
//   lakes      : five, each at a level its rim holds; creeks out of four of them, one from the far north-east, one
//                from the south and one from the north-west hills, and the home map's creek, all down to the river,
//                swinging in long bends, each in a broad valley of its own with a green floor
//   scattered  : ponds (thick in the pothole country), rocky knolls, fields of giant flowers (each kind in a country
//                of its own), meadows of small flowers, groves of thorn trees; each from a square of the world's own
//                grid, the same in every view
import { fbm, ridged, smooth, noise2 } from '../noise.js';
import { WORLD, HOME, rand2 } from '../region.js';
import { curve } from '../line.js';

export const HC = HOME + 1536, HALF = 1536;          // the middle of the home map, half its width
export const START = [HOME + 1536, HOME + 1560];      // where the game opens (meta.start, in world metres)

// Signed distance from the home map's square (negative inside it).
export function homeDist(x, z) {
  const dx = Math.abs(x - HC) - HALF, dz = Math.abs(z - HC) - HALF;
  return dx > 0 && dz > 0 ? Math.sqrt(dx * dx + dz * dz) : Math.max(dx, dz);
}
// Distance in from the world's rim, its corners rounded (negative beyond it).
export function edgeDist(x, z) {
  const dx = Math.min(x, WORLD - x), dz = Math.min(z, WORLD - z), rc = 2600;
  if (dx < rc && dz < rc) { const a = rc - dx, b = rc - dz; return rc - Math.sqrt(a * a + b * b); }
  return Math.min(dx, dz);
}
// atan2 to within about 0.005 rad, several times faster
export function atan2f(y, x) {
  const ax = Math.abs(x), ay = Math.abs(y), mx = ax > ay ? ax : ay, mn = ax > ay ? ay : ax;
  if (mx === 0) return 0;
  const a = mn / mx, s = a * a;
  let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a;
  if (ay > ax) r = 1.5707963 - r;
  if (x < 0) r = 3.1415927 - r;
  return y < 0 ? -r : r;
}
// distance from (x, z) to the segment a-b, and how far along it (0..1) the nearest point is
function segDist(x, z, ax, az, bx, bz) {
  const ux = bx - ax, uz = bz - az, ul = ux * ux + uz * uz || 1;
  let t = ((x - ax) * ux + (z - az) * uz) / ul; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = x - ax - ux * t, dz = z - az - uz * t;
  SEG_T = t; return Math.sqrt(dx * dx + dz * dz);
}
let SEG_T = 0;
const cuesta = u => 0.72 * smooth(-0.3, 0.3, u) + 0.28 * smooth(-1.4, 1.8, u);

// The river's valley: the line down its middle (the meanders swing about it), from beyond the west rim to beyond the
// east rim, passing about 2 km off the home map's south-west corner and 2.5 km south of it.
const AXIS = [[-900, 6900], [1400, 7250], [3500, 8500], [5200, 10300], [6400, 12500], [8200, 14200], [10500, 14850], [12900, 14500],
  [15200, 15250], [17300, 16600], [19500, 17250], [22400, 17450]];
// Lakes: middle, mean radius. The north lake, the east lake (in the pothole country), the south lake, a small closed
// one in the north-east, and one in the south-west.
const LAKES = [[9700, 5300, 620], [16300, 9300, 760], [6500, 18200, 480], [14100, 4400, 400], [3000, 14300, 430]];
// The home map's things (its own coordinates; HOME added below), as they were.
const H_GIANTS = [{ kind: 3, x: 1642, z: 1454, r: 66 }, { kind: 1, x: 1830, z: 1700, r: 62 }, { kind: 2, x: 1290, z: 1300, r: 60 },
  { kind: 3, x: 2360, z: 2250, r: 74 }, { kind: 1, x: 900, z: 1900, r: 70 }, { kind: 2, x: 2250, z: 900, r: 66 }];
const H_PONDS = [[1480, 1900, 44], [820, 1050, 60], [2620, 1560, 55]];
const H_KNOLLS = [[1150, 1650, 60, 14], [2080, 1180, 80, 22], [1700, 2350, 70, 18], [2500, 620, 90, 26], [560, 560, 80, 24], [700, 2500, 80, 20]];
export const CREEK = [[820, 1050], [930, 1045], [1040, 1030], [1130, 1035], [1210, 1070], [1290, 1130], [1360, 1200], [1400, 1280], [1395, 1380],
  [1370, 1480], [1360, 1580], [1365, 1680], [1415, 1735], [1460, 1800], [1480, 1900], [1470, 1975], [1420, 2050], [1390, 2140], [1385, 2230],
  [1350, 2320], [1310, 2420], [1300, 2560], [1295, 2700], [1285, 2840], [1265, 2960], [1250, 3120]];
// The creeks (world metres): where each comes from, and the way it takes down to the river (its last point is moved
// onto the river where it is nearest). `lake`: the index of the lake it spills from.
const CREEKS = [
  { home: true, pts: [...CREEK.map(p => [p[0] + HOME, p[1] + HOME]), [10420, 12700], [10340, 13100], [10430, 13500], [10520, 13900], [10560, 14250]] },
  { lake: 0, pts: [[9700, 5300], [9050, 5520], [8350, 6000], [7700, 6750], [7050, 7500], [6500, 8300], [6000, 9100], [5650, 9800]] },
  { lake: 1, pts: [[16300, 9300], [16150, 10150], [15800, 11000], [15500, 11900], [15350, 12800], [15300, 13700], [15350, 14500]] },
  { lake: 2, pts: [[6500, 18200], [6750, 17400], [7100, 16600], [7350, 15800], [7650, 15100]] },
  { lake: 4, pts: [[3000, 14300], [3500, 13400], [4100, 12700], [4800, 12000]] },
  { pts: [[18900, 11200], [18600, 12300], [18300, 13400], [18050, 14500], [17800, 15600]] },
  { pts: [[12300, 19300], [12500, 18400], [12700, 17400], [12850, 16400], [12950, 15500]] },
  { pts: [[2100, 3900], [2350, 5000], [2500, 6100], [2450, 6800]] },
];

// Landmarks: the shapes that stand up out of the plain far enough to be seen from the start and from the air (the
// plain alone is level to the horizon: from the hill where the game opens nothing broke the skyline). Each is placed
// by hand, clear of the river, the lakes and the creeks, 3 to 9 km from the start, most of them in the way the game
// first looks (north-east):
//   butte : a flat top under a cliff of caprock, its foot a long apron of talus scored by gullies (pines on the
//           apron and the cliff, rock on the cliff), the rim swinging in lobes (x, z, the top's radius, height)
//   dome  : a big round hill, dark with pines on its flanks, gullied, rock on its crown (x, z, radius at the foot, height)
// (o.hill over 1 is a thick pine forest: prairie.js grows pines in proportion to it, and less grass under them)
//   cuesta: a long ridge with a steep face of rock and pines on one side and a long gentle back on the other (from
//           x, z to x2, z2; the face on the right going from the first end to the second; height, how far the back runs)
export const MOUNTS = [
  // north-east, in the opening view: a broad mesa and a cluster of buttes, and the Pine Hills beyond them
  { kind: 'butte', x: 13350, z: 8150, r: 650, h: 185 }, { kind: 'butte', x: 14450, z: 7300, r: 300, h: 165 },
  { kind: 'butte', x: 14750, z: 8400, r: 180, h: 150 }, { kind: 'butte', x: 13950, z: 9250, r: 70, h: 120 },
  { kind: 'dome', x: 17700, z: 5900, r: 2300, h: 450 },
  // north: a cuesta whose face looks south, toward the start
  { kind: 'cuesta', x: 9300, z: 7000, x2: 12500, z2: 6100, h: 115, back: 1100 },
  // north-west: a second dome; south, beyond the river: buttes; south-east: a butte
  { kind: 'dome', x: 6900, z: 4600, r: 1700, h: 300 },
  { kind: 'butte', x: 10350, z: 17650, r: 420, h: 165 }, { kind: 'butte', x: 9650, z: 18250, r: 190, h: 125 },
  { kind: 'butte', x: 14150, z: 12950, r: 300, h: 140 },
];

// The city: a river market town on the floodplain in the angle between the home creek and the river, 4.1 km south of
// the start (the creek that runs past the start runs to it). Placed by hand, as the landmarks are: the land there is
// level to within half a metre for 400 m round, dry, and on the start's side of the river, so nothing is flattened and
// only what grows there changes (prairie.js). Everything about it is laid out in its own frame:
//   x, z   : the market square, in world metres
//   ux, uz : the way the High Street runs, from the North Gate down to the quay: straight at the river's nearest
//            bank (its middle is 248 m off that way, the bank about 228 m). Cross Street runs square to it (toward
//            the creek, which is some 400 m off on that side)
//   arms   : the built part, as blocks along its streets ([from, to] along the High Street, [from, to] along Cross
//            Street, m from the square): the High Street's block with its back lanes and homes, Cross Street's, Mill
//            Lane's, the barns on the common, the windmill's foot. A cross, not a disc: the fields come up into its
//            angles to the garden fences
//   quay   : the cleared river front: from how far down the High Street, to the bank, and half its width
//   belt   : half the lengths of the oval of fields and common round it; `beltTo`: how far it may come toward the
//            river and toward the creek (their trees stay)
//   bluff  : the edge of the bluffs to the north from which the whole town is seen below (80 m up, 1.3 km off)
//   road   : the road from the start's side down the creek's valley to the North Gate (world m): it leaves the
//            creek's ford below the home village, keeps some 40 m off the creek's west bank (fording it where the
//            creek swings across its way), and crosses the plain to the gate
export const CITY = { x: 10500, z: 14900, ux: 0.78, uz: 0.62578, arms: [[-212, 196, -60, 60], [-66, 66, -172, 172], [-26, 26, 172, 226], [12, 40, -270, -220], [143, 157, 92, 126]], quay: [140, 236, 92], belt: [440, 480], beltTo: [182, 318],
  bluff: [10646, 13603],
  road: [[10573, 11321], [10542, 11490], [10481, 11672], [10473, 11854], [10463, 12031], [10437, 12209], [10417, 12383], [10420, 12583], [10418, 12709],
    [10410, 12889], [10402, 13000], [10346, 13174], [10320, 13302], [10262, 13461], [10250, 13616], [10210, 13777], [10290, 13958], [10314, 14078], [10330, 14430]] };
// How much of the city lies over a spot: [built, belt], each 0 to 1 (built: streets, yards, the quay; belt: the
// fields and the common, which holds the built part too), or null well clear of it. A pure function of the spot, so
// every view of the land (the window's fine cells, the far land's coarse ones) agrees about it.
const cityOut = [0, 0];
export function cityAt(x, z) {
  const C = CITY, dx = x - C.x, dz = z - C.z;
  if (dx * dx + dz * dz > 560 * 560) return null;
  const a = dx * C.ux + dz * C.uz, b = dx * C.uz - dz * C.ux, ab = Math.abs(b);
  // (how far inside the nearest block, m; its edge wanders by a couple of metres, so that it is not ruled)
  let inside = -1e9;
  for (const r of C.arms) inside = Math.max(inside, Math.min(a - r[0], r[1] - a, b - r[2], r[3] - b));
  let built = inside > -12 ? smooth(-3, 3, inside + 2.2 * Math.sin(x * 0.19 + z * 0.11) + 1.6 * Math.sin(z * 0.31 - x * 0.23)) : 0;
  if (a > C.quay[0] && ab < C.quay[2]) built = Math.max(built, smooth(C.quay[2], C.quay[2] - 10, ab) * smooth(C.quay[1], C.quay[1] - 6, a));
  // (the belt's rim wanders by a few tens of metres: an even oval reads from the air as a disc laid on the grass)
  const rho = Math.sqrt(a * a / (C.belt[0] * C.belt[0]) + b * b / (C.belt[1] * C.belt[1])) + 0.05 * Math.sin(x * 0.013 + z * 0.007) + 0.04 * Math.sin(z * 0.021 - x * 0.011);
  const belt = Math.max(built, smooth(1.0, 0.95, rho) * smooth(C.beltTo[0], C.beltTo[0] - 14, a) * smooth(C.beltTo[1], C.beltTo[1] - 20, b));
  if (belt <= 0) return null;
  cityOut[0] = built; cityOut[1] = belt;
  return cityOut;
}

const cache = new Map();
export function prairieWorld(seed) {
  let w = cache.get(seed);
  if (!w) { w = build(seed); cache.set(seed, w); }
  return w;
}

function build(seed) {
  const W = { seed, city: CITY, cityAt };
  const rnd = (i, j, k) => rand2(i, j, seed * 31 + k * 7919);
  // ---- the noises, exactly (a view works them out on lattices anchored to the world; see prairie.js)
  const NZ = W.noise = {
    big: (x, z) => fbm((x - HOME) / 850, (z - HOME) / 850, 3, seed + 3),
    mid: (x, z) => fbm((x - HOME) / 240, (z - HOME) / 240, 3, seed + 5),
    swell: (x, z) => fbm((x - HOME) / 110, (z - HOME) / 110, 2, seed + 17),
    det: (x, z) => fbm((x - HOME) / 60, (z - HOME) / 60, 3, seed + 7),
    plat: (x, z) => fbm(x / 4200, z / 4200, 4, seed + 203),
    // (turned and warped, so that its crests run no way in particular)
    gully: (x, z) => {
      const wx = x + 140 * noise2(x / 760, z / 760, seed + 217), wz = z + 140 * noise2(x / 760, z / 760, seed + 219);
      return ridged((wx * 0.862 - wz * 0.507) / 320, (wx * 0.507 + wz * 0.862) / 320, 3, seed + 215);
    },
    reg: (x, z) => fbm(x / 6500, z / 6500, 3, seed + 201),
    chr: (x, z) => fbm(x / 5200, z / 5200, 2, seed + 207),
    exp: (x, z) => fbm(x / 2600, z / 2600, 3, seed + 209),
    msk: (x, z) => fbm(x / 9000, z / 9000, 2, seed + 211),
    ring: (x, z) => fbm(x / 2200, z / 2200, 2, seed + 213),
    // the long swells: drawn out north-west to south-east (and bent), some 2-3 km long and 600-900 m across
    ls: (x, z) => {
      const wx = fbm(x / 5000, z / 5000, 2, seed + 221), wz = fbm(x / 5000, z / 5000, 2, seed + 223);
      const u = x * 0.8 + z * 0.6 + 2600 * wx, w = z * 0.8 - x * 0.6 + 2600 * wz;
      return fbm(u / 2600, w / 850, 2, seed + 225);
    },
  };
  const n1 = (t, k) => fbm(t, 0.37 + k * 3.1, 2, seed + 300 + k);          // slow noise along a line

  // ---- the landmarks (MOUNTS): each with its own lobes, and how far it reaches; found by a grid of 1 km squares
  const mounts = W.mounts = MOUNTS.map((m, mi) => {
    const r0 = k => rand2(mi, 11, seed * 31 + k * 7919);
    const M = { ...m, lob: [0.10 + 0.10 * r0(0), r0(1) * 6.283, 0.06 + 0.07 * r0(2), r0(3) * 6.283, 0.04 * r0(4), r0(5) * 6.283] };
    if (m.kind === 'cuesta') {
      const dx = m.x2 - m.x, dz = m.z2 - m.z, L = Math.hypot(dx, dz);
      Object.assign(M, { len: L, ux: dx / L, uz: dz / L, cx: (m.x + m.x2) / 2, cz: (m.z + m.z2) / 2, reach: L / 2 + m.back + 400 });
    } else { M.cx = m.x; M.cz = m.z; M.reach = m.kind === 'butte' ? m.r * 2.6 + 120 : m.r * 1.25 + 100; }
    return M;
  });
  const MG = 1024, MN = Math.ceil(WORLD / MG), mgrid = Array.from({ length: MN * MN }, () => []);
  for (const M of mounts) {
    const i0 = Math.max(0, Math.floor((M.cx - M.reach) / MG)), i1 = Math.min(MN - 1, Math.floor((M.cx + M.reach) / MG));
    const j0 = Math.max(0, Math.floor((M.cz - M.reach) / MG)), j1 = Math.min(MN - 1, Math.floor((M.cz + M.reach) / MG));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) mgrid[j * MN + i].push(M);
  }
  const mountsAt = (x, z) => { const i = Math.floor(x / MG), j = Math.floor(z / MG); return i < 0 || j < 0 || i >= MN || j >= MN ? null : mgrid[j * MN + i]; };
  // how far a spot is from any landmark's reach (for keeping other things off them), 0 within it
  const mountClear = (x, z, r) => { const l = mountsAt(x, z); if (!l) return true; for (const M of l) if (Math.hypot(x - M.cx, z - M.cz) < M.reach + r) return false; return true; };
  W.mountClear = mountClear;
  // A landmark's ground at a spot (s: the noises there): adds to o.mh (metres over the plain), and sets o.esc (on a
  // face of rock), o.hill (on pine-dark slopes), o.bench (on a dry flat top)
  const mountApply = (M, x, z, s, o) => {
    const dx = x - M.cx, dz = z - M.cz;
    if (dx * dx + dz * dz > M.reach * M.reach) return;
    const g = s.gully;
    if (M.kind === 'butte') {
      const a = atan2f(dz, dx), L = M.lob;
      const rr = M.r * (1 + L[0] * Math.cos(2 * a + L[1]) + L[2] * Math.cos(3 * a + L[3]) + L[4] * Math.cos(5 * a + L[5])) * (1 + 0.16 * s.mid + 0.05 * s.swell);
      const rho = Math.sqrt(dx * dx + dz * dz) / rr;
      if (rho > 2.5) return;
      // (the top, a little domed and weathered; the caprock's cliff; the talus apron, concave, scored by gullies)
      const cap = smooth(1.0, 0.9, rho), apron = rho < 1 ? 1 : Math.pow(Math.max(0, 1 - (rho - 1) / 1.45), 2.1);
      let hh = M.h * (0.70 * apron + 0.30 * cap) + 2.5 * smooth(0.9, 0, rho);
      const scour = smooth(0.95, 1.15, rho) * smooth(2.4, 1.6, rho);
      hh -= M.h * 0.16 * g * g * scour;
      o.mh += hh;
      o.esc = Math.max(o.esc, smooth(0.80, 0.94, rho) * smooth(1.12, 1.0, rho), 0.5 * scour * smooth(0.1, 0.5, g));
      o.hill = Math.max(o.hill, 1.3 * smooth(1.0, 1.1, rho) * smooth(2.4, 1.5, rho));
      o.bench = Math.max(o.bench, cap);
    } else if (M.kind === 'dome') {
      const a = atan2f(dz, dx), L = M.lob;
      const rr = M.r * (1 + L[0] * 0.8 * Math.cos(2 * a + L[1]) + L[2] * Math.cos(3 * a + L[3])) * (1 + 0.10 * s.mid);
      const rho = Math.sqrt(dx * dx + dz * dz) / rr;
      if (rho > 1.15) return;
      // (a broad cone, its crest in knobs, its flanks scored by ravines that deepen downhill)
      const t = Math.max(0, 1 - rho), body = t * t * (3 - 2 * t);
      let hh = M.h * (0.88 * body + 0.12 * Math.pow(t, 0.5)) * (1 + 0.22 * s.mid * smooth(0.7, 0.2, rho));
      hh -= M.h * 0.22 * g * g * smooth(0.15, 0.45, rho) * smooth(1.05, 0.75, rho);
      o.mh += hh * smooth(1.15, 1.0, rho);
      o.hill = Math.max(o.hill, 1.8 * smooth(1.05, 0.8, rho) * smooth(0.0, 0.12, rho));
      o.esc = Math.max(o.esc, 0.8 * smooth(0.18, 0.04, rho + 0.1 * s.swell), 0.5 * smooth(0.25, 0.6, g) * smooth(0.2, 0.4, rho) * smooth(0.95, 0.7, rho));
    } else {
      // (a cuesta: along its line, how far to the back side (+) or the face side (-), its ends tapering)
      const along = dx * M.ux + dz * M.uz, lat = dx * M.uz - dz * M.ux + 120 * s.mid + 30 * s.swell;
      const end = smooth(M.len / 2 + 350, M.len / 2 - 250, Math.abs(along));
      if (end <= 0) return;
      // (the face: a cliff of caprock along its top, a third of its height, then a long slope of talus under pines)
      const back = lat < 0 ? 1 : Math.pow(Math.max(0, 1 - lat / M.back), 1.6);
      // (the caprock's cliff stands high in some stretches and dies out in others, where the slope runs up grassed)
      const talus = lat > -45 ? 1 : Math.pow(Math.max(0, 1 - (-45 - lat) / 400), 1.9), capF = 0.34 * smooth(-0.15, 0.2, s.swell + 0.4 * s.mid);
      let hh = M.h * end * back * ((1 - capF) * talus + capF * smooth(-45, -5, lat));
      hh -= M.h * 0.22 * g * g * smooth(-440, -70, lat) * smooth(10, -40, lat) * end;
      o.mh += hh;
      // (the caprock broken into stretches, grassed over between: one unbroken grey line read as a wall)
      o.esc = Math.max(o.esc, end * smooth(-70, -35, lat) * smooth(20, 0, lat) * capF * 2.9, 0.45 * end * smooth(0.15, 0.5, g) * smooth(-400, -120, lat) * smooth(0, -60, lat));
      o.hill = Math.max(o.hill, 1.5 * end * smooth(-440, -240, lat) * smooth(-30, -80, lat), 0.35 * end * smooth(0, 120, lat) * smooth(M.back, M.back * 0.4, lat));
    }
  };

  // ---- the valley's middle line, every DT metres
  const DT = 20, ac = curve(AXIS), AX = [], AZ = [];
  { let q = 0; for (let t = 0; ; t += DT) { while (q + 5 < ac.length && ac[q + 5] < t) q += 3; if (q + 5 >= ac.length) break;
    const f = (t - ac[q + 2]) / (ac[q + 5] - ac[q + 2]); AX.push(ac[q] + (ac[q + 3] - ac[q]) * f); AZ.push(ac[q + 1] + (ac[q + 4] - ac[q + 1]) * f); } }
  const NA = AX.length, TX = new Float64Array(NA), TZ = new Float64Array(NA);
  for (let i = 0; i < NA; i++) { const a = Math.max(0, i - 1), b = Math.min(NA - 1, i + 1), dx = AX[b] - AX[a], dz = AZ[b] - AZ[a], l = Math.sqrt(dx * dx + dz * dz); TX[i] = dx / l; TZ[i] = dz / l; }
  // nearest point of the line: distance, and how far along it (exact; coarse stretches first, then fine ones)
  const axisNear = (x, z) => {
    let best = Infinity, bq = 0, bt = 0;
    for (let q = 0; q < NA - 1; q += 16) { const e = Math.min(NA - 1, q + 16), d = segDist(x, z, AX[q], AZ[q], AX[e], AZ[e]); if (d < best) { best = d; bq = q; bt = q + SEG_T * (e - q); } }
    if (best < 3000) {
      best = Infinity;
      for (let q = Math.max(0, bq - 32); q < Math.min(NA - 1, bq + 48); q++) { const d = segDist(x, z, AX[q], AZ[q], AX[q + 1], AZ[q + 1]); if (d < best) { best = d; bt = q + SEG_T; } }
    }
    return [best, bt * DT];
  };
  // ... and on a lattice of 96 m over the world (what views and the point function both read: the same everywhere)
  const GS = 96, G0 = -768, GN = Math.round((WORLD + 1536) / GS) + 1, GD = new Float32Array(GN * GN), GT = new Float32Array(GN * GN);
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const [d, t] = axisNear(G0 + i * GS, G0 + j * GS); GD[j * GN + i] = d; GT[j * GN + i] = t; }
  const axisAt = (x, z, s) => {
    let fx = (x - G0) / GS, fz = (z - G0) / GS;
    fx = fx < 0 ? 0 : fx > GN - 1.001 ? GN - 1.001 : fx; fz = fz < 0 ? 0 : fz > GN - 1.001 ? GN - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = j * GN + i;
    s.dAx = GD[k] + (GD[k + 1] - GD[k]) * u + (GD[k + GN] - GD[k] + (GD[k + GN + 1] - GD[k + GN] - GD[k + 1] + GD[k]) * u) * w;
    s.tS = GT[k] + (GT[k + 1] - GT[k]) * u + (GT[k + GN] - GT[k] + (GT[k + GN + 1] - GT[k + GN] - GT[k + 1] + GT[k]) * u) * w;
  };
  W.axisAt = axisAt;

  // ---- the river's course: meanders swinging about the valley's line (a Kinoshita curve: the way it runs turns
  // back and forth about the valley's way, a little skewed), smaller in the gorges at either end
  const CS = 6, CX = [], CZ = [], CT = [], CL = [];
  {
    // (each bend its own: how far it swings and how long it is, eased from one bend to the next)
    const NB = 200, BT = [], BL = [];
    for (let b = 0; b < NB; b++) { BT.push(0.5 + 1.0 * Math.pow(rnd(b, 5, 0), 0.7)); BL.push(1000 + 1700 * rnd(b, 5, 1)); }
    let x = AX[0], z = AZ[0], q = 0, ph = -Math.PI / 2;
    for (let it = 0; it < 30000; it++) {
      let bd = Infinity, bt = q;
      for (let r = Math.max(0, q - 4); r < Math.min(NA - 1, q + 10); r++) { const d = segDist(x, z, AX[r], AZ[r], AX[r + 1], AZ[r + 1]); if (d < bd) { bd = d; bt = r + SEG_T; } }
      q = Math.floor(bt); const f = bt - q, q1 = Math.min(NA - 1, q + 1);
      const ax = AX[q] + (AX[q1] - AX[q]) * f, az = AZ[q] + (AZ[q1] - AZ[q]) * f, tx = TX[q], tz = TZ[q];
      const lat = (x - ax) * -tz + (z - az) * tx;
      CX.push(x); CZ.push(z); CT.push(bt * DT); CL.push(lat);
      if (bt * DT > (NA - 1) * DT - 40) break;
      const ends = smooth(700, 3000, edgeDist(ax, az));
      const pb = (ph + Math.PI / 2) / Math.PI, b = Math.min(NB - 2, Math.floor(pb)), fb = smooth(0, 1, pb - b);
      const th0 = (BT[b] + (BT[b + 1] - BT[b]) * fb) * ends + 0.3 * (1 - ends);
      const L = BL[b] + (BL[b + 1] - BL[b]) * fb;
      ph += CS * 2 * Math.PI / L;
      let th = th0 * Math.sin(ph) + th0 * th0 * th0 * (0.045 * Math.cos(3 * ph) - 0.015 * Math.sin(3 * ph));
      th -= Math.max(-0.25, Math.min(0.25, lat / 4000));
      const ang = Math.atan2(tz, tx) + th;
      x += CS * Math.cos(ang); z += CS * Math.sin(ang);
    }
  }
  const NC = CX.length;
  // ---- the valley: how wide its floor is (the meanders' reach and more) and its bluffs, along it
  const HW = new Float64Array(NA), BW = new Float64Array(NA), VL = new Float64Array(NA);
  {
    const env = new Float64Array(NA);
    for (let c = 0; c < NC; c++) { const q = Math.min(NA - 1, Math.round(CT[c] / DT)); env[q] = Math.max(env[q], Math.abs(CL[c])); }
    const mx = new Float64Array(NA);
    for (let q = 0; q < NA; q++) { let m = 0; for (let r = Math.max(0, q - 55); r <= Math.min(NA - 1, q + 55); r++) m = Math.max(m, env[r]); mx[q] = m; }
    for (let q = 0; q < NA; q++) {
      let m = 0, c = 0; for (let r = Math.max(0, q - 30); r <= Math.min(NA - 1, q + 30); r++) { m += mx[r]; c++; }
      const ends = smooth(700, 3000, edgeDist(AX[q], AZ[q]));
      HW[q] = Math.max(360, m / c + 240 + 70 * n1(q * DT / 5000, 2));
      // (the bluffs: steep enough to read from the air as the valley's walls, cut by the breaks)
      BW[q] = (95 + 150 * smooth(-0.25, 0.25, n1(q * DT / 4000, 3))) * ends + 240 * (1 - ends);
    }
  }
  let VMAX = 0; for (let q = 0; q < NA; q++) VMAX = Math.max(VMAX, HW[q] + BW[q]); VMAX += 150;
  W.VMAX = VMAX;
  const REG0 = NZ.reg(HC, HC); let RISE0; { const s = {}; axisAt(HC, HC, s); RISE0 = smooth(250, 5200, s.dAx); }

  // ---- the land at a spot, from the noises there (s: big, mid, swell, det, plat, gully, reg, chr, msk, ring, dAx,
  // tS). o gets: ow (how far the world's own shapes reach here, 0 in the home map), rel (the swells: above or below
  // the long rolls, m), esc (on an escarpment's face), e (in the badlands), vm (on the river's floodplain), vl (its
  // level). Without `valley`, the land before the river's valley is cut into it.
  const tab = (A, t) => { let f = t / DT; f = f < 0 ? 0 : f > NA - 1.001 ? NA - 1.001 : f; const i = f | 0; return A[i] + (A[i + 1] - A[i]) * (f - i); };
  W.tab = tab; W.HW = HW; W.BW = BW; W.VL = VL;
  function land(x, z, s, o, valley = true) {
    const hd = homeDist(x, z), ow = 1 - smooth(1200, -300, hd);
    const A = 1 + 1.0 * s.chr * ow;
    let h = 42 + (s.big * 32 + s.mid * 16 + s.swell * 4.5) * A;
    o.rel = (s.big * 32 * (1 - 0.45 * ow) + s.mid * 5) * A + 55 * s.ls * ow;
    const sx = x - START[0], sz = z - START[1], s2 = sx * sx + sz * sz;
    if (s2 < 90000) h += 9 * smooth(300, 0, Math.sqrt(s2));          // the low hill where the game opens
    h += s.det * 1.2;
    o.ow = ow; o.esc = 0; o.bench = 0; o.foot = 0; o.e = 0; o.hill = 0; o.vm = 0; o.vl = 0;
    if (ow > 0) {
      // broad swells, the fall to the south-east, the land rising away from the river
      let wt = 12 + 55 * s.ls + 40 * (s.reg - REG0) - 0.0005 * (x - HC) - 0.0004 * (z - HC) + 16 * (smooth(250, 5200, s.dAx) - RISE0);
      // plateaus in some country, in one or two steps, each with a steep face under a ledge of rock
      const pm = smooth(0.0, 0.07, s.msk) * smooth(1700, 3400, hd);
      if (pm > 0) {
        // (the faces wander in and out, in spurs and bays some 100-200 m deep)
        const pl = s.plat + 0.04 * s.mid, u1 = (pl - 0.10) / 0.026, u2 = (pl - 0.25) / 0.026;
        wt += pm * (22 * cuesta(u1) + 14 * cuesta(u2));
        o.esc = pm * Math.max(0, 1 - Math.abs(u1 + 0.05) / 0.6, 1 - Math.abs(u2 + 0.05) / 0.6);
        o.bench = pm * smooth(-0.2, 1.2, u1);
        // (and at the foot of each face, where water seeps out: greener, with trees)
        o.foot = pm * Math.max(smooth(-2.2, -1.1, u1) * smooth(0.0, -0.4, u1), smooth(-2.2, -1.1, u2) * smooth(0.0, -0.4, u2));
      }
      // the breaks along the river: a belt of higher ground over the valley's bluffs, cut up by ravines (so that the
      // valley reads as cut into the plain, from afar), with rock and pines on its broken slopes
      // (none inside the home map, which is as it was)
      if (s.dAx < VMAX + 1700 && hd > 0) {
        const top = tab(HW, s.tS) + tab(BW, s.tS), brk = smooth(top + 1700, top + 120, s.dAx) * smooth(top - 100, top + 40, s.dAx) * smooth(10, 210, hd);
        if (brk > 0) {
          const g = s.gully;
          wt += brk * (38 - 44 * g * g) * (0.75 + 0.5 * smooth(-0.3, 0.3, s.mid));
          o.e = Math.max(o.e, 0.55 * brk * smooth(0.25, 0.6, g));
        }
      }
      h += wt * ow;
      // the landmarks standing up out of it
      const ml = mountsAt(x, z);
      // (never inside the home map, which is as it was: they fade in over the first 200 m beyond it)
      if (ml && ml.length && hd > 0) { o.mh = 0; for (const M of ml) mountApply(M, x, z, s, o); h += o.mh * ow * smooth(10, 210, hd); }
    }
    const near = s.dAx < VMAX + 900;
    const hw = near ? tab(HW, s.tS) : 0, bw = near ? tab(BW, s.tS) : 0;
    // toward the rim: the breaks, a line of bluffs some 50 m high cut back in gullies, and behind them a high plateau
    // rising to the rim, cut into badlands (canyons along the lines of a ridged noise) and stepped in benches; opened
    // where the river goes through
    const ed0 = edgeDist(x, z), ed = ed0 + (3000 * s.chr + 2500 * s.ring) * smooth(-200, 2500, ed0) + 450 * (s.reg - REG0);
    if (ed < 2100) {
      const ul = Math.min(1, Math.max(0, (2050 - ed) / 1800)), gap = near ? smooth(hw + bw + 650, hw + bw + 100, s.dAx) : 0;
      if (gap < 1 && ul > 0) {
        // two kinds of rim, by country: badlands (a bluff line, then benches and canyons) or high grassy hills,
        // rising more gently, folded by the same gullies and heaved by the long rolls
        const g = s.gully, bad = smooth(-0.02, 0.1, s.msk);
        let rh = 0;
        if (bad > 0) {
          let rb = 48 * smooth(0.12, 0.21, ul + 0.09 * (g - 0.35)) + 60 * smooth(0.22, 1.0, ul) * (0.75 + 0.5 * (s.chr + 0.5))
            - 40 * g * smooth(0.10, 0.34, ul) * (1 - 0.4 * smooth(0.75, 1, ul));
          // (in benches some 11 m high, their edges wandering across the slope)
          const qo = 1.5 * s.ring, q = rb / 11 + qo, fq = Math.floor(q);
          rh += bad * (rb + 0.65 * smooth(0.02, 0.12, ul) * ((fq + smooth(0.3, 0.95, q - fq) - qo) * 11 - rb));
        }
        if (bad < 1) {
          const rise = smooth(0.02, 0.55, ul);
          const rH = 50 * rise + 70 * smooth(0.35, 1.0, ul) + 90 * s.big * rise - 34 * g * g * smooth(0.05, 0.4, ul);
          rh += (1 - bad) * rH;
        }
        h += rh * (1 - gap); o.e = smooth(0.06, 0.2, ul) * (1 - gap) * bad; o.hill = smooth(0.03, 0.3, ul) * (1 - gap) * (1 - bad);
      }
    }
    // the river's floodplain, and its bluffs (cut back in spurs and gullies)
    if (valley && s.dAx < VMAX) {
      const band = smooth(hw - 90, hw + 30, s.dAx) * smooth(hw + bw + 60, hw + bw - 60, s.dAx);
      const dEff = s.dAx - 110 * (s.gully - 0.4) * band;
      // (steepest under the bluff's top, where a lip of rock stands, easing out onto the floodplain)
      const vm = 0.68 * smooth(hw + bw, hw + 0.5 * bw, dEff) + 0.32 * smooth(hw + 0.5 * bw, hw - 0.1 * bw, dEff);
      if (vm > 0) { const vl = tab(VL, s.tS); h += (vl + 0.55 * s.det - h) * vm; o.vm = vm; o.vl = vl; o.esc *= 1 - vm; o.bench *= 1 - vm; o.foot *= 1 - vm; }
    }
    return h;
  }
  W.land = land;
  const needGully = (x, z, dAx) => dAx < VMAX + 1800 || edgeDist(x, z) < 4300 || !mountClear(x, z, 0);
  W.needGully = needGully;
  // the noises at a spot, exactly
  const sampleExact = (x, z, s) => {
    s.big = NZ.big(x, z); s.mid = NZ.mid(x, z); s.swell = NZ.swell(x, z); s.det = NZ.det(x, z);
    s.plat = NZ.plat(x, z); s.reg = NZ.reg(x, z); s.chr = NZ.chr(x, z); s.msk = NZ.msk(x, z); s.ring = NZ.ring(x, z); s.ls = NZ.ls(x, z);
    axisAt(x, z, s); s.gully = needGully(x, z, s.dAx) ? NZ.gully(x, z) : 0;
  };
  const S0 = {}, O0 = {};
  const base0 = (x, z) => { sampleExact(x, z, S0); return land(x, z, S0, O0, false); };
  const base1 = (x, z) => { sampleExact(x, z, S0); return land(x, z, S0, O0, true); };

  // ---- the floodplain's level along the valley: under the lowest of the land across the valley, falling all the
  // way (at least 0.35 m a kilometre), then eased (a running mean keeps it falling)
  {
    const raw = new Float64Array(NA); let lv = Infinity;
    for (let q = 0; q < NA; q++) {
      const span = HW[q] + 0.7 * BW[q]; let mb = Infinity;
      for (let k = -5; k <= 5; k++) { const o = span * k / 5; mb = Math.min(mb, base0(AX[q] - TZ[q] * o, AZ[q] + TX[q] * o)); }
      lv = Math.min(lv - 0.00035 * DT, mb - 2.5); raw[q] = lv;
    }
    for (let q = 0; q < NA; q++) { let m = 0, c = 0; for (let r = Math.max(0, q - 25); r <= Math.min(NA - 1, q + 25); r++) { m += raw[r]; c++; } VL[q] = m / c; }
  }
  // ---- the river along its course: its water level (1.5 m under the floodplain, never rising), half its width
  const CW = new Float64Array(NC), CH = new Float64Array(NC), CK = new Float64Array(NC);
  { let w = Infinity; for (let c = 0; c < NC; c++) { w = Math.min(w, tab(VL, CT[c]) - 1.5); CW[c] = w; CH[c] = (21 + 7 * CT[c] / ((NA - 1) * DT)) * (1 + 0.12 * n1(c * CS / 1300, 6)); } }
  // how sharply it bends at each point (turning per metre, + to the left): the inside of a bend gets a bar of sand
  { const raw = new Float64Array(NC);
    for (let c = 2; c < NC - 2; c++) { const ax = CX[c] - CX[c - 2], az = CZ[c] - CZ[c - 2], bx = CX[c + 2] - CX[c], bz = CZ[c + 2] - CZ[c]; raw[c] = (ax * bz - az * bx) / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1) / (2 * CS); }
    for (let c = 0; c < NC; c++) { let m = 0, k = 0; for (let r = Math.max(0, c - 8); r <= Math.min(NC - 1, c + 8); r++) { m += raw[r]; k++; } CK[c] = m / k; } }
  W.river = { X: CX, Z: CZ, T: CT, Wl: CW, half: CH, K: CK, n: NC, step: CS, depth: 2.4 };

  // A grid of buckets (512 m) over the world for things with a reach: which of them can touch a spot or a view.
  const BK = 512, BN = Math.ceil((WORLD + 4096) / BK), B0 = -2048;
  const bucket = () => { const b = new Array(BN * BN); return { b, add(it, x0, z0, x1, z1) {
    const i0 = Math.max(0, Math.floor((x0 - B0) / BK)), i1 = Math.min(BN - 1, Math.floor((x1 - B0) / BK)), j0 = Math.max(0, Math.floor((z0 - B0) / BK)), j1 = Math.min(BN - 1, Math.floor((z1 - B0) / BK));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (b[j * BN + i] || (b[j * BN + i] = [])).push(it); },
    at(x, z) { const i = Math.floor((x - B0) / BK), j = Math.floor((z - B0) / BK); return i < 0 || j < 0 || i >= BN || j >= BN ? null : b[j * BN + i] || null; },
    over(x0, z0, x1, z1) { const set = new Set(); const i0 = Math.max(0, Math.floor((x0 - B0) / BK)), i1 = Math.min(BN - 1, Math.floor((x1 - B0) / BK)), j0 = Math.max(0, Math.floor((z0 - B0) / BK)), j1 = Math.min(BN - 1, Math.floor((z1 - B0) / BK));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const it of b[j * BN + i] || []) set.add(it); return [...set]; } }; };
  // the river's stretches, for finding how far a spot is from it
  const riverB = bucket(); W.riverB = riverB;
  for (let c = 0; c + 1 < NC; c += 8) { const e = Math.min(NC - 1, c + 8); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let r = c; r <= e; r++) { x0 = Math.min(x0, CX[r]); x1 = Math.max(x1, CX[r]); z0 = Math.min(z0, CZ[r]); z1 = Math.max(z1, CZ[r]); } riverB.add(c, x0 - 400, z0 - 400, x1 + 400, z1 + 400); }
  const riverDist = (x, z) => { const l = riverB.at(x, z); if (!l) return [Infinity, 0]; let best = Infinity, bc = 0; for (const c of l) for (let r = c; r < Math.min(NC - 1, c + 8); r++) { const d = segDist(x, z, CX[r], CZ[r], CX[r + 1], CZ[r + 1]); if (d < best) { best = d; bc = r + SEG_T; } } return [best, bc]; };
  W.riverDist = riverDist;

  // ---- lakes: a shore of bays and points (a few waves round the middle, and the swells' own wobble), a level the
  // land round it holds (under the lowest of it out to 1.75 times the radius), a beach and a bed
  const lakes = W.lakes = LAKES.map(([x, z, r], li) => {
    const tab = new Float32Array(257);
    const a = [0.12 + 0.1 * rnd(li, 0, 1), 0.14 + 0.12 * rnd(li, 0, 2), 0.06 + 0.06 * rnd(li, 0, 3), 0.04 + 0.04 * rnd(li, 0, 4), 0.03 + 0.03 * rnd(li, 0, 5), 0.02 + 0.02 * rnd(li, 0, 6)];
    const ph = [0, 1, 2, 3, 4, 5].map(k => rnd(li, 1, k) * 6.283), ks = [1, 2, 3, 4, 6, 9];
    for (let i = 0; i <= 256; i++) { const th = i / 256 * 6.2832 - 3.1416; let f = 1; for (let k = 0; k < 6; k++) f += a[k] * Math.sin(ks[k] * th + ph[k]); tab[i] = r * Math.max(0.45, f); }
    let rmax = 0; for (let i = 0; i <= 256; i++) rmax = Math.max(rmax, tab[i]);
    return { x, z, r, tab, rmax, level: 0, depth: 5 + 4 * rnd(li, 2, 0), reach: rmax * 1.85 };
  });
  const lakeRho = (L, x, z, mid, swell) => { const dx = x - L.x, dz = z - L.z, d = Math.sqrt(dx * dx + dz * dz); if (d > L.reach) return 9; const f = (atan2f(dz, dx) + 3.1416) / 6.2832 * 256, i = Math.min(255, Math.max(0, f | 0)); const rr = L.tab[i] + (L.tab[i + 1] - L.tab[i]) * (f - i); return d / rr + 0.09 * mid + 0.04 * swell; };
  W.lakeRho = lakeRho;
  for (const L of lakes) {
    let lo = Infinity;
    for (let k = 0; k < 96; k++) { const th = k / 96 * 6.2832 - 3.1416, i = Math.round((th + 3.1416) / 6.2832 * 256), rr = L.tab[i];
      for (const f of [0.95, 1.1, 1.25, 1.4, 1.55, 1.75]) lo = Math.min(lo, base1(L.x + Math.cos(th) * rr * f, L.z + Math.sin(th) * rr * f)); }
    L.level = lo - 1.0;
  }
  // a lake in the land: s.mid and s.swell from the noises there; st.h is the land, and gets water, shore, gravel
  const lakeApply = (L, x, z, st, mid, swell) => {
    const rho = lakeRho(L, x, z, mid, swell); if (rho >= 1.72) return;
    const b = smooth(1.72, 1.03, rho);
    st.h += (L.level + 0.7 + 0.6 * (rho - 1) - st.h) * b;
    if (rho < 1.03) st.h -= 1.2 * smooth(1.03, 0.93, rho) + L.depth * smooth(0.95, 0.4, rho);
    if (rho < 1.05 && st.h < L.level) { st.water = L.level - st.h; st.level = L.level; }
    st.wetNear = Math.max(st.wetNear, smooth(1.5, 1.02, rho));
    // (a shore some 25 m wide, whatever the lake's size)
    st.shore = Math.max(st.shore, smooth(1 + 24 / L.r, 1.0, rho) * smooth(1 - 26 / L.r, 1 - 3 / L.r, rho));
    st.gravel = Math.max(st.gravel, smooth(1 + 12 / L.r, 1.0, rho) * smooth(1 - 8 / L.r, 1.0, rho) * 0.4);
    st.pondLevel = Math.max(st.pondLevel, L.level);
  };
  W.lakeApply = lakeApply;
  const lakeB = bucket(); for (const L of lakes) lakeB.add(L, L.x - L.reach, L.z - L.reach, L.x + L.reach, L.z + L.reach);
  const minLakeRho = (x, z) => { let m = 9; for (const L of lakes) m = Math.min(m, lakeRho(L, x, z, 0, 0)); return m; };

  // ---- oxbow lakes: old loops of the river cut off on its floodplain, crescents of still water
  const oxbows = W.oxbows = [];
  for (let k = 0; ; k++) {
    const t = 500 + k * 650; if (t > (NA - 1) * DT - 500) break;
    if (rnd(k, 7, 0) > 0.6) continue;
    const q = Math.round(t / DT), ends = smooth(1500, 3500, edgeDist(AX[q], AZ[q])); if (ends < 1) continue;
    const R = 110 + 90 * rnd(k, 7, 1), wv = 18 + 10 * rnd(k, 7, 2), side = rnd(k, 7, 3) < 0.5 ? -1 : 1;
    let placed = null;
    for (let tr = 0; tr < 4 && !placed; tr++) {
      const lat = side * (tr % 2 ? -1 : 1) * (HW[q] - R - wv - 90) * (0.45 + 0.5 * rnd(k, 8, tr));
      const cx = AX[q] - TZ[q] * lat, cz = AZ[q] + TX[q] * lat;
      if (Math.abs(lat) + R + wv + 90 > HW[q]) continue;
      if (riverDist(cx, cz)[0] < R + wv + 70) continue;
      placed = { x: cx, z: cz };
    }
    if (!placed) continue;
    const a0 = rnd(k, 9, 0) * 6.2832, span = 3.3 + 1.3 * rnd(k, 9, 1);
    const ox = { x: placed.x, z: placed.z, R, wv, a0, span, level: 0, reach: R * 1.16 + wv + 210 };
    // (still clear of the river all along the arc)
    let ok = true, lo = Infinity;
    for (let i = 0; i <= 24; i++) { const a = a0 + span * i / 24, rr = R * (1 + 0.16 * Math.cos(2 * (a - a0) - span)), px = ox.x + Math.cos(a) * rr, pz = ox.z + Math.sin(a) * rr;
      if (riverDist(px, pz)[0] < wv + 60) { ok = false; break; } lo = Math.min(lo, base1(px, pz)); }
    if (!ok) continue;
    ox.level = lo - 0.8; ox.mx = ox.x + Math.cos(a0 + span / 2) * R * 0.84; ox.mz = ox.z + Math.sin(a0 + span / 2) * R * 0.84;
    oxbows.push(ox);
  }
  // how far from an oxbow's middle line, and how wide it is there (widest at its middle, tapering to its ends)
  let OX_W = 0;
  const oxDist = (O, x, z) => {
    const dx = x - O.x, dz = z - O.z, d = Math.sqrt(dx * dx + dz * dz);
    let a = atan2f(dz, dx) - O.a0; a -= Math.floor(a / 6.2832) * 6.2832;
    if (a <= O.span) { const u = a / O.span; OX_W = O.wv * (0.5 + 0.5 * Math.sin(3.1416 * u)); return Math.abs(d - O.R * (1 + 0.16 * Math.cos(2 * a - O.span))); }
    OX_W = O.wv * 0.5;
    const r0 = O.R * (1 + 0.16 * Math.cos(-O.span)), r1 = O.R * (1 + 0.16 * Math.cos(O.span));
    const e0x = O.x + Math.cos(O.a0) * r0, e0z = O.z + Math.sin(O.a0) * r0, e1x = O.x + Math.cos(O.a0 + O.span) * r1, e1z = O.z + Math.sin(O.a0 + O.span) * r1;
    return Math.min(Math.sqrt((x - e0x) ** 2 + (z - e0z) ** 2), Math.sqrt((x - e1x) ** 2 + (z - e1z) ** 2));
  };
  // an oxbow on the floodplain, with marsh round it: pools where the land lies low, reeds about them
  const oxApply = (O, x, z, st, swell) => {
    const dx = x - O.x, dz = z - O.z; if (dx * dx + dz * dz > O.reach * O.reach) return;
    const dd = oxDist(O, x, z), wl = OX_W;
    const marsh = smooth(wl + 150, wl + 30, dd + 60 * swell) * st.vm;
    if (marsh > 0) {
      st.marsh = Math.max(st.marsh, marsh);
      st.h += (st.vl + 0.05 + 0.9 * swell - st.h) * marsh;
      if (st.h < st.vl - 0.12) { st.water = Math.max(st.water, st.vl - 0.12 - st.h); st.level = st.vl - 0.12; }
    }
    if (dd < wl + 28) {
      st.h += (O.level + 0.35 - st.h) * smooth(wl + 28, wl, dd);
      st.h -= 1.7 * smooth(wl, wl * 0.35, dd);
      if (dd < wl * 1.05 && st.h < O.level) { st.water = O.level - st.h; st.level = O.level; }
      st.shore = Math.max(st.shore, smooth(wl + 6, wl, dd) * smooth(wl * 0.6, wl * 0.95, dd));
      st.pondLevel = Math.max(st.pondLevel, O.level);
    }
    st.wetNear = Math.max(st.wetNear, smooth(wl + 120, wl + 10, dd));
  };
  W.oxApply = oxApply;
  const oxB = bucket(); for (const O of oxbows) oxB.add(O, O.x - O.reach, O.z - O.reach, O.x + O.reach, O.z + O.reach);

  // ---- the creeks' ways (before their levels, which need everything else in the land)
  const creeks = W.creeks = CREEKS.map((c, ci) => {
    const P = c.pts.map(p => p.slice());
    // the last point moved onto the river, where it is nearest
    { const e = P[P.length - 1]; let best = Infinity, bc = 0; for (let r = 0; r < NC; r += 2) { const d = (CX[r] - e[0]) ** 2 + (CZ[r] - e[1]) ** 2; if (d < best) { best = d; bc = r; } } P.push([CX[bc], CZ[bc]]); }
    const cc = curve(P);
    // every 10 m, swung gently from side to side (not inside the home map, where it stays as it was)
    const D = []; { let q = 0; for (let s = 0; ; s += 10) { while (q + 5 < cc.length && cc[q + 5] < s) q += 3; if (q + 5 >= cc.length) break; const f = (s - cc[q + 2]) / (cc[q + 5] - cc[q + 2]); D.push([cc[q] + (cc[q + 3] - cc[q]) * f, cc[q + 1] + (cc[q + 4] - cc[q + 1]) * f, s]); } }
    D.push([P[P.length - 1][0], P[P.length - 1][1], cc[cc.length - 1]]);
    const total = D[D.length - 1][2];
    let sExit = 0; if (c.home) for (const d of D) if (homeDist(d[0], d[1]) < 0) sExit = d[2];
    const lam = 330 + 140 * rnd(ci, 3, 0), amp = 28 + 22 * rnd(ci, 3, 1), ph0 = rnd(ci, 3, 2) * 6.283;
    const lam2 = 1700 + 1000 * rnd(ci, 3, 3), amp2 = 120 + 110 * rnd(ci, 3, 4), ph1 = rnd(ci, 3, 5) * 6.283;
    const WX = [], WZ = [], VX = [], VZ = [], VB = [];
    for (let i = 0; i < D.length; i++) {
      const a = Math.max(0, i - 1), b = Math.min(D.length - 1, i + 1), tx = D[b][0] - D[a][0], tz = D[b][1] - D[a][1], tl = Math.sqrt(tx * tx + tz * tz) || 1, s = D[i][2];
      const taper = smooth(0, 200, s - (c.home ? sExit + 60 : 0)) * smooth(total, total - 160, s);
      const taper2 = smooth(0, 900, s - (c.home ? sExit + 60 : 0)) * smooth(total, total - 800, s) * (0.35 + 1.1 * smooth(-0.25, 0.25, n1(s / 2600, 20 + ci)));
      const ph = s / lam2 * 6.283 + ph1 + 5 * n1(s / 3000, 30 + ci);
      const off = amp * taper * (Math.sin(s / lam * 6.283 + ph0) + 0.45 * Math.sin(s / lam * 15.1 + ph0 * 2)) * (0.7 + 0.6 * n1(s / 1500, 10 + ci))
        + amp2 * taper2 * Math.sin(ph);
      const off2 = amp2 * taper2 * Math.sin(ph);
      VB.push((amp + 14) * (0.55 + 1.3 * smooth(-0.25, 0.25, n1(s / 1400, 40 + ci))));
      WX.push(D[i][0] - tz / tl * off); WZ.push(D[i][1] + tx / tl * off);
      VX.push(D[i][0] - tz / tl * off2); VZ.push(D[i][1] + tx / tl * off2);
    }
    // every 3 m (and for each 10 m point, where it falls among these: the valley's axis takes the levels from it)
    const X = [0], Z = [0], S = [0], VQ = [0]; X[0] = WX[0]; Z[0] = WZ[0];
    { let acc = 0, next = 3; for (let i = 1; i < WX.length; i++) { const l = Math.sqrt((WX[i] - WX[i - 1]) ** 2 + (WZ[i] - WZ[i - 1]) ** 2);
      while (next <= acc + l) { const f = (next - acc) / l; X.push(WX[i - 1] + (WX[i] - WX[i - 1]) * f); Z.push(WZ[i - 1] + (WZ[i] - WZ[i - 1]) * f); S.push(next); next += 3; } acc += l; VQ.push(acc / 3); } }
    for (let i = 0; i < VQ.length; i++) VQ[i] = Math.min(VQ[i], X.length - 1);
    const home = !!c.home;
    return { ci, home, lake: c.lake, X, Z, S, m: X.length, sExit: home ? sExit : -1e9, VX, VZ, VQ, VB,
      half: home ? 2.2 : 3.0 + 0.8 * rnd(ci, 4, 0), bank: home ? 2 : 2.5, depth: home ? 0.8 : 1.0, fall: home ? 0.0005 : 0.0004, water: home ? 0.06 : 0.08 };
  });
  const creekB = bucket(); W.creekB = creekB;
  for (const c of creeks) for (let i = 0; i + 1 < c.m; i += 10) { const e = Math.min(c.m - 1, i + 10); creekB.add([c, i], Math.min(c.X[i], c.X[e]) - 800, Math.min(c.Z[i], c.Z[e]) - 800, Math.max(c.X[i], c.X[e]) + 800, Math.max(c.Z[i], c.Z[e]) + 800); }
  const creekDist = (x, z) => { const l = creekB.at(x, z); if (!l) return Infinity; let best = Infinity; for (const [c, i] of l) for (let r = i; r < Math.min(c.m - 1, i + 10); r += 2) best = Math.min(best, segDist(x, z, c.X[r], c.Z[r], c.X[Math.min(c.m - 1, r + 2)], c.Z[Math.min(c.m - 1, r + 2)])); return best; };

  // ---- the home map's ponds and knolls (at its own levels, as they were) and the world's, scattered
  const hRoll = (x, z) => { const s = {}; s.big = NZ.big(x, z); s.mid = NZ.mid(x, z); s.swell = NZ.swell(x, z); const d = Math.hypot(x - START[0], z - START[1]); return 42 + s.big * 32 + s.mid * 16 + s.swell * 4.5 + 9 * smooth(300, 0, d); };
  const ponds = W.ponds = H_PONDS.map(p => ({ x: p[0] + HOME, z: p[1] + HOME, r: p[2], level: hRoll(p[0] + HOME, p[1] + HOME) - 1.6, home: true }));
  const knolls = W.knolls = H_KNOLLS.map(b => ({ x: b[0] + HOME, z: b[1] + HOME, r: b[2], h: b[3], home: true }));
  // (the home's fields lobed like the rest: a round field of one colour reads from the air as a disc laid down)
  const giants = W.giants = H_GIANTS.map((g, i) => {
    const lob = [0.16 + 0.05 * (i % 3), 0.9 + i * 1.7, 0.09 + 0.03 * ((i + 1) % 3), 2.3 + i * 2.9];
    return { ...g, x: g.x + HOME, z: g.z + HOME, home: true, lob, rMax: g.r * (1 + lob[0] + lob[2]) };
  });
  const pondB = bucket(), knollB = bucket(), giantB = bucket();
  for (const p of ponds) { p.reach = p.r * 2.6; pondB.add(p, p.x - p.reach, p.z - p.reach, p.x + p.reach, p.z + p.reach); }
  for (const b of knolls) { b.reach = b.r * 1.5; knollB.add(b, b.x - b.r * 1.6, b.z - b.r * 1.6, b.x + b.r * 1.6, b.z + b.r * 1.6); }
  for (const g of giants) giantB.add(g, g.x - g.r - 40, g.z - g.r - 40, g.x + g.r + 40, g.z + g.r + 40);
  const SB = {};
  // land, valley and lakes at a spot (what ponds are set into)
  const base2 = (x, z) => {
    sampleExact(x, z, S0); const st = SB; st.h = land(x, z, S0, O0, true); st.water = 0; st.wetNear = 0; st.shore = 0; st.gravel = 0; st.pondLevel = -Infinity;
    for (const L of lakeB.at(x, z) || []) lakeApply(L, x, z, st, S0.mid, S0.swell);
    return st.h;
  };
  const clear = (x, z, r) => mountClear(x, z, r + 60) && homeDist(x, z) > r + 150 && edgeDist(x, z) > 2300 + r && minLakeRho(x, z) > 1.85 + r / 400 && creekDist(x, z) > r + 560 && riverClear(x, z, r);
  const riverClear = (x, z, r) => { const s = {}; axisAt(x, z, s); return s.dAx > tab(HW, s.tS) + tab(BW, s.tS) + r + 60; };
  const near = (B, x, z, f) => { for (const it of B.at(x, z) || []) if (f(it)) return true; return false; };
  // ponds: most in the pothole country (the north-east), a few anywhere; each in the lowest spot of a few tried
  {
    const SP = 400, NG = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG; gj++) for (let gi = 0; gi < NG; gi++) {
      const r0 = k => rnd(gi, gj, 40 + k);
      let x = (gi + 0.15 + 0.7 * r0(0)) * SP, z = (gj + 0.15 + 0.7 * r0(1)) * SP;
      // (the pothole country: the north-east above all, and patches elsewhere)
      const dens = 0.025 + 0.6 * smooth(0.08, 0.35, fbm(x / 5000, z / 5000, 2, seed + 411) + 0.25 * smooth(12000, 8000, Math.hypot(x - 16500, z - 7500)));
      if (r0(2) > dens) continue;
      const r = 22 + 36 * Math.pow(r0(3), 1.6);
      if (!clear(x, z, r * 3.8)) continue;
      // the lowest of five spots
      let bh = base2(x, z);
      for (let k = 0; k < 4; k++) { const a = k * 1.5708 + r0(4) * 6.28, px = x + Math.cos(a) * 80, pz = z + Math.sin(a) * 80; const h = base2(px, pz); if (h < bh && clear(px, pz, r * 3.8)) { bh = h; x = px; z = pz; } }
      if (near(pondB, x, z, p => Math.hypot(p.x - x, p.z - z) < p.reach + 3.8 * r + 20)) continue;
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; for (const f of [1.2, 1.8, 2.45, 3.1, 3.7]) { const h = base2(x + Math.cos(a) * r * f, z + Math.sin(a) * r * f); lo = Math.min(lo, h); if (f < 3) hi = Math.max(hi, h); } }
      if (hi - lo > 0.16 * r * 2.4) continue;          // (not on a slope)
      const p = { x, z, r, level: Math.min(bh - 1.6, lo - 0.45), el: 0.05 + 0.3 * r0(5), a0: r0(6) * 3.1416, a1: r0(7) * 6.283, l3: 0.03 + 0.15 * r0(8), l4: 0.1 * r0(9) };
      p.reach = r * 3.8; ponds.push(p); pondB.add(p, x - p.reach, z - p.reach, x + p.reach, z + p.reach);
    }
  }
  // knolls: grassy hills in steps with rock breaking through, more of them in some country
  {
    const SP = 760, NG = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG; gj++) for (let gi = 0; gi < NG; gi++) {
      const r0 = k => rnd(gi, gj, 60 + k);
      const x = (gi + 0.15 + 0.7 * r0(0)) * SP, z = (gj + 0.15 + 0.7 * r0(1)) * SP;
      const dens = 0.06 + 0.6 * smooth(0.0, 0.3, fbm(x / 4500, z / 4500, 2, seed + 421));
      if (r0(2) > dens) continue;
      const r = 50 + 75 * r0(3), h = (11 + 14 * r0(4)) * Math.sqrt(r / 90);
      const el = 0.3 * r0(5), reach = r * 1.55 / (1 - el);
      if (!clear(x, z, reach)) continue;
      if (near(pondB, x, z, p => Math.hypot(p.x - x, p.z - z) < p.reach + reach + 30)) continue;
      if (near(knollB, x, z, b => Math.hypot(b.x - x, b.z - z) < b.reach + reach + 40)) continue;
      const b = { x, z, r, h, el, a0: r0(6) * 3.1416, reach }; knolls.push(b); knollB.add(b, x - reach - 10, z - reach - 10, x + reach + 10, z + reach + 10);
    }
  }
  // fields of giant flowers: each kind in a country of its own (so that fields of different kinds lie apart), well
  // apart from each other, on fairly level open ground
  {
    const SP = 1150, NG = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG; gj++) for (let gi = 0; gi < NG; gi++) {
      const r0 = k => rnd(gi, gj, 80 + k);
      const x = (gi + 0.15 + 0.7 * r0(0)) * SP, z = (gj + 0.15 + 0.7 * r0(1)) * SP;
      const dens = 0.10 + 0.55 * smooth(-0.05, 0.25, fbm(x / 4000, z / 4000, 2, seed + 431));
      if (r0(2) > dens) continue;
      const r = 85 + 120 * r0(3), kv = fbm(x / 5200, z / 5200, 2, seed + 433), kind = kv < -0.1 ? 1 : kv < 0.1 ? 2 : 3;
      const rm = r * 1.45;
      if (!clear(x, z, rm + 60) || homeDist(x, z) < rm + 400) continue;
      if (near(pondB, x, z, p => Math.hypot(p.x - x, p.z - z) < p.reach + rm + 30)) continue;
      if (near(knollB, x, z, b => Math.hypot(b.x - x, b.z - z) < b.reach + rm + 40)) continue;
      if (near(giantB, x, z, g => Math.hypot(g.x - x, g.z - z) < (g.kind === kind ? 260 : 420) + (g.rMax || g.r) + rm)) continue;
      let lo = Infinity, hi = -Infinity; for (let k = 0; k < 8; k++) { const h = base2(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (hi - lo > 0.12 * r * 2) continue;
      // (lobed: the rim swings in and out round the middle, two and three times)
      const g = { kind, x, z, r, lob: [0.12 + 0.14 * r0(5), r0(6) * 6.283, 0.06 + 0.1 * r0(7), r0(8) * 6.283] };
      g.rMax = r * (1 + g.lob[0] + g.lob[2]); giants.push(g); giantB.add(g, x - g.rMax - 40, z - g.rMax - 40, x + g.rMax + 40, z + g.rMax + 40);
    }
  }
  // meadows of small flowers: broad ovals, mostly in the swales and on gentle ground
  const meadows = W.meadows = [];
  {
    const SP = 900, NG = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG; gj++) for (let gi = 0; gi < NG; gi++) {
      const r0 = k => rnd(gi, gj, 100 + k);
      const x = (gi + 0.15 + 0.7 * r0(0)) * SP, z = (gj + 0.15 + 0.7 * r0(1)) * SP;
      const dens = 0.10 + 0.55 * smooth(-0.1, 0.25, fbm(x / 3800, z / 3800, 2, seed + 441));
      if (r0(2) > dens || edgeDist(x, z) < 1600 || homeDist(x, z) < 100) continue;
      const rx = 220 + 300 * r0(3), rz = rx * (0.35 + 0.45 * r0(4)), a = r0(5) * 3.1416;
      meadows.push({ x, z, rx, rz, ca: Math.cos(a), sa: Math.sin(a), dens: 0.45 + 0.4 * r0(6), reach: rx * 1.25 });
    }
  }
  // groves of thorn trees, more of them by water
  const groves = W.groves = [];
  {
    const SP = 480, NG = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG; gj++) for (let gi = 0; gi < NG; gi++) {
      const r0 = k => rnd(gi, gj, 120 + k);
      const x = (gi + 0.1 + 0.8 * r0(0)) * SP, z = (gj + 0.1 + 0.8 * r0(1)) * SP;
      if (edgeDist(x, z) < 1500 || homeDist(x, z) < -200) continue;
      const wet = Math.max(smooth(500, 100, creekDist(x, z)), smooth(2.6, 1.5, minLakeRho(x, z)));
      if (r0(2) > 0.16 + 0.45 * wet) continue;
      const r = 30 + 65 * r0(3); groves.push({ x, z, r, dens: 0.55 + 0.45 * r0(4), reach: r * 1.3 });
    }
  }
  const meadowB = bucket(), groveB = bucket();
  for (const m of meadows) meadowB.add(m, m.x - m.reach, m.z - m.reach, m.x + m.reach, m.z + m.reach);
  for (const g of groves) groveB.add(g, g.x - g.reach, g.z - g.reach, g.x + g.reach, g.z + g.reach);
  Object.assign(W, { lakeB, oxB, pondB, knollB, giantB, meadowB, groveB });

  // ---- a knoll and a pond in the land (as the home map made them; their noises in the home map's own coordinates)
  const knollApply = (b, x, z, st) => {
    const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz >= b.reach * b.reach) return;
    let d = Math.sqrt(dx * dx + dz * dz); const lx = x - HOME, lz = z - HOME;
    if (!b.home) d *= 1 - b.el * Math.cos(2 * (atan2f(dz, dx) - b.a0));
    const w = smooth(b.r * 1.25, b.r * 0.25, d + fbm(lx / 22, lz / 22, 3, seed + 11) * b.r * 0.3);
    if (w > 0) {
      const stp = Math.floor(w * 3) / 3 + smooth(0.55, 1, (w * 3) % 1) / 3; st.h += (w * 0.45 + stp * 0.55) * b.h;
      const ledge = smooth(0.30, 0.75, (w * 3) % 1) * smooth(0.05, 0.25, w);
      const patchy = b.home ? smooth(0.02, 0.22, fbm(lx / 13, lz / 13, 3, seed + 23) + (w - 0.55) * 0.35) : smooth(0.1, 0.3, fbm(lx / 13, lz / 13, 3, seed + 23) + (w - 0.65) * 0.35);
      st.rock = Math.max(st.rock, smooth(0.10, 0.34, w) * Math.max(patchy, ledge * 0.85));
    }
  };
  const pondApply = (p, x, z, st) => {
    const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz >= p.reach * p.reach) return;
    let d = Math.sqrt(dx * dx + dz * dz) + fbm((x - HOME) / 34, (z - HOME) / 34, 2, seed + 13) * p.r * 0.22;
    if (!p.home) { const a = atan2f(dz, dx); d *= 1 - p.el * Math.cos(2 * (a - p.a0)) - p.l3 * Math.cos(3 * a + p.a1) - p.l4 * Math.cos(4 * a - p.a1); }
    if (d < p.r * 2.4) {
      const lvl = smooth(p.r * 2.4, p.r * 1.15, d);
      st.h = st.h * (1 - lvl) + (p.level + 0.5) * lvl;
      st.h -= smooth(p.r * 1.05, p.r * 0.2, d) * 3.4;
      if (d < p.r * 1.3 && st.h < p.level) { st.water = p.level - st.h; st.level = p.level; }
      st.wetNear = Math.max(st.wetNear, smooth(p.r * 2.6, p.r * 1.1, d));
      st.shore = Math.max(st.shore, smooth(p.r * 1.45, p.r * 1.1, d) * smooth(p.r * 0.8, p.r * 1.02, d));
      st.gravel = Math.max(st.gravel, smooth(p.r * 1.22, p.r * 1.04, d) * (p.home ? 0.7 : 0.3));
      st.pondLevel = p.level;
    }
  };
  W.knollApply = knollApply; W.pondApply = pondApply;

  // ---- the land at a spot with everything but the creeks and the river's own channel: st.h, and st.water/st.level
  // where water stands (what the creeks' levels are worked out from)
  const ST = {};
  const pointLand = (x, z) => {
    sampleExact(x, z, S0);
    const st = ST; st.h = land(x, z, S0, O0, true); st.vm = O0.vm; st.vl = O0.vl;
    st.water = 0; st.level = -Infinity; st.wetNear = 0; st.shore = 0; st.gravel = 0; st.rock = 0; st.pondLevel = -Infinity; st.marsh = 0;
    for (const L of lakeB.at(x, z) || []) lakeApply(L, x, z, st, S0.mid, S0.swell);
    for (const O of oxB.at(x, z) || []) oxApply(O, x, z, st, S0.swell);
    for (const b of knollB.at(x, z) || []) knollApply(b, x, z, st);
    for (const p of pondB.at(x, z) || []) pondApply(p, x, z, st);
    return st;
  };
  W.pointLand = pointLand;

  // ---- the creeks' levels: a bed that never rises down stream, under the lowest of the land across it, at the
  // level of water it runs through (a lake or pond it spills from or into), and never under the river's where it
  // ends; the home map's creek, up stream of the pond below the start, never under that pond's level
  for (const c of creeks) {
    const { X, Z, S, m, half, depth, fall } = c, P = new Float32Array(m);
    const wEnd = CW[Math.min(NC - 1, riverDist(X[m - 1], Z[m - 1])[1] | 0)] + 0.02;
    let sLower = -1, lowerLevel = -Infinity, sOut = 0;
    if (c.home) {
      const lp = ponds[0]; lowerLevel = lp.level;
      let best = Infinity; for (let i = 0; i < m; i++) { const d = Math.hypot(X[i] - lp.x, Z[i] - lp.z); if (d < best) { best = d; sLower = S[i]; } }
      best = Infinity; const o = [CREEK[1][0] + HOME, CREEK[1][1] + HOME]; for (let i = 0; i < m; i++) { const d = Math.hypot(X[i] - o[0], Z[i] - o[1]); if (d < best) { best = d; sOut = S[i]; } }
    }
    let lvl = Infinity, left = -Infinity;
    for (let i = 0; i < m; i++) {
      const ds = i ? S[i] - S[i - 1] : 0, deep = depth * smooth(0, 30, S[i] - left);
      const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1), nx = X[b] - X[a], nz = Z[b] - Z[a], nl = Math.sqrt(nx * nx + nz * nz) || 1;
      let dry = Infinity, pond = Infinity;
      for (const w of [-half, 0, half]) {
        const st = pointLand(X[i] - nz / nl * w, Z[i] + nx / nl * w);
        if (st.water > 0) pond = Math.min(pond, st.level); else dry = Math.min(dry, st.h - deep);
      }
      const standing = pond < Infinity;
      if (standing) left = S[i];
      lvl = Math.min(standing ? lvl : lvl - fall * ds, standing ? pond : dry);
      if (c.home && S[i] < sLower) lvl = Math.max(lvl, lowerLevel);
      lvl = Math.max(lvl, wEnd);
      P[i] = lvl;
    }
    c.P = P;
    // where the water leaves what it spills from: the home map's north-west pond, a lake (the first spot past its rim)
    if (c.home) c.sOut = sOut;
    else { let i = 0; if (c.lake !== undefined) while (i < m - 1 && pointLand(X[i], Z[i]).water > 0) i++; c.sOut = S[i]; }
  }

  // ---- springs, in world metres: each pond, lake and oxbow held at its level; the river topped up along its
  // course; a spring at the head of each creek (just past the rim of the lake it spills from)
  const springs = W.springs = [];
  for (let i = 0; i < 3; i++) springs.push({ x: ponds[i].x, z: ponds[i].z, rate: 0.03, radius: 12, level: ponds[i].level, kind: 'pond', home: true });
  for (const c of creeks) {
    let q = 0; while (q + 1 < c.m && c.S[q] < c.sOut + 25) q++;
    springs.push({ x: c.X[q], z: c.Z[q], rate: c.home ? 0.05 : 0.04, radius: 6, kind: 'creek', home: c.home });
  }
  for (const L of lakes) springs.push({ x: L.x, z: L.z, rate: 0.03, radius: 20, level: L.level, kind: 'lake' });
  for (let i = 3; i < ponds.length; i++) springs.push({ x: ponds[i].x, z: ponds[i].z, rate: 0.03, radius: 12, level: ponds[i].level, kind: 'pond' });
  for (const O of oxbows) springs.push({ x: O.mx, z: O.mz, rate: 0.03, radius: 10, level: O.level, kind: 'oxbow' });
  for (let c = 120; c < NC; c += 250) springs.push({ x: CX[c], z: CZ[c], rate: 0.04, radius: CH[c] * 0.7, level: CW[c], kind: 'river' });
  return W;
}
