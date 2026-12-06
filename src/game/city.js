// The city: a river market town (CITY in world/places/prairie-world.js says where it stands, and why there). It is
// planned here once, by hand and by its own number, the same every time: two main streets that cross at a market
// square, back lanes behind them, a quay on the river, homes along the lanes with their gardens, stores on the river
// front, fields and a common round it, and the road that comes down the creek to its North Gate.
//
// To the rest of the game the city is seven villages standing side by side: each QUARTER has its own middle and its
// share of the plan as a layout in the form every village's has ({ houses, fields, paths, fences, fenceAll, pasture },
// in metres from its middle: villages.js), so each wakes, sleeps, is drawn from afar and remembers what befell it by
// the rules villages already have (folk.js), a quarter at a time and never all in one frame. What the quarters share
// (the streets as a net for people to walk, the road, the people in the streets) is the city's own record.
//
// Everything is laid out in the city's own frame: a runs down the High Street (from the North Gate toward the river),
// b along Cross Street (toward the creek); every piece stands square to the two.
// For now (step 1) every piece is one of the village's shapes at its own size or stretched: a long timber house for a
// row of shops, a tall narrow one for the bell tower and the windmill, barns for the stores and the mill, tents for
// the market's stalls. Their own shapes come later; where they stand does not change.
import { CITY, cityAt } from '../world/places/prairie-world.js';
import { rngOf, F_WHEAT, F_GREEN, F_PLOUGH, F_PASTURE, F_GARDEN, F_YARD } from './villages.js';

export const CITIES = { prairie: CITY };
const QUARTERS = [['the Square', 0, 0], ['the North-west homes', -100, -80], ['the North-east homes', -100, 80], ['the South-west homes', 100, -80],
  ['the Stores and the quay', 120, 70], ['the Craftsmen', 0, 150], ['the Common', 0, -235]];
// (as villages.js has them: where the timber house's chimney is at its own size, and that size)
const CHIMNEY2 = [-1.62, 2.55, 0.82], CANON2 = [7, 5.5, 2.8];
const yawTo = (dx, dz) => Math.atan2(dx, -dz);

export function planCity(site, seed) {
  const r = rngOf((Math.imul(seed | 0, 7919) ^ 0xC17A) >>> 0);
  const ux = site.ux, uz = site.uz, wx = uz, wz = -ux;
  const P = (a, b) => [site.x + a * ux + b * wx, site.z + a * uz + b * wz];             // the city's frame to world m
  const toAB = (x, z) => [(x - site.x) * ux + (z - site.z) * uz, (x - site.x) * wx + (z - site.z) * wz];
  // the way a piece's door looks: 0 down the High Street, 1 toward the creek, 2 up the High Street, 3 toward the common
  const FACE = [[ux, uz], [wx, wz], [-ux, -uz], [-wx, -wz]];
  const yawA = Math.atan2(uz, ux), yawB = Math.atan2(wz, wx);                            // (a field's or a path's own way)
  const pieces = [], grounds = [], paths = [], taken = [];

  // ---- the streets: from a, b, to a, b, width, how busy; each runs along a or along b
  const S = [];
  const street = (a0, b0, a1, b1, w, busy = 1) => S.push({ a0, b0, a1, b1, w, busy });
  street(-205, 0, 190, 0, 8, 3);                                     // the High Street: North Gate, square, quay
  street(0, -165, 0, 165, 8, 3);                                     // Cross Street: West Gate, square, and on as Mill Lane
  street(0, 165, 0, 222, 5, 1);                                      // Mill Lane out to the mill
  street(-150, -46, 190, -46, 4); street(-150, 46, 190, 46, 4);      // the back lanes behind the High Street
  street(-52, -150, -52, 150, 4); street(52, -150, 52, 150, 4);      // and behind Cross Street
  street(190, -84, 190, 84, 6, 2);                                   // the Quay Road along the river front
  const onStreet = (a, b, ea, eb, gap) => S.some(s => {
    const lo = Math.min(s.a0, s.a1), hi = Math.max(s.a0, s.a1), lob = Math.min(s.b0, s.b1), hib = Math.max(s.b0, s.b1), hw = s.w / 2 + gap;
    return s.b0 === s.b1 ? a + ea > lo && a - ea < hi && Math.abs(b - s.b0) < hw + eb : b + eb > lob && b - eb < hib && Math.abs(a - s.a0) < hw + ea;
  });

  // ---- a piece (a house record as layouts have them, and where it is in the city's frame): only where nothing stands
  // already and off the streets
  const piece = (style, a, b, face, w, d, hh, o = {}) => {
    const ea = face & 1 ? w / 2 : d / 2, eb = face & 1 ? d / 2 : w / 2, gap = o.gap === undefined ? 1.2 : o.gap;
    for (const q of pieces) if (Math.abs(q.a - a) < q.ea + ea + gap && Math.abs(q.b - b) < q.eb + eb + gap) return null;
    for (const t of taken) if (Math.abs(t.a - a) < t.ea + ea && Math.abs(t.b - b) < t.eb + eb) return null;
    if (!o.onStreet && onStreet(a, b, ea, eb, 0.5)) return null;
    const [x, z] = P(a, b), f = FACE[face];
    // (long: kept out of by its own rectangle, not a round: people and the player walk along its front; see folk.js)
    const h = { x, z, yaw: yawTo(f[0], f[1]), style, w, d, hh, seed: r(), rad: Math.max(w, d) / 2, smoke: null, a, b, ea, eb, face, what: o.what || '', long: Math.max(w, d) > 9 };
    // (a chimney on one in four: every chimney may smoke, and a hundred plumes side by side are a fog bank, not a town)
    if (style === 2 && o.smoke !== false && (o.smoke || r() < 0.24)) { const rf = Math.min(w / CANON2[0], d / CANON2[1]); h.smoke = [CHIMNEY2[0] * w / CANON2[0], hh + CHIMNEY2[1] * rf, CHIMNEY2[2] * d / CANON2[1]]; }
    pieces.push(h); return h;
  };
  // a ground row (a field, a yard, a garden): its length along a (or along b)
  const ground = (a, b, hl, hw, kind, along = true, house = null) => {
    const [x, z] = P(a, b), f = { x, z, yaw: along ? yawA : yawB, hl, hw, kind, seed: r(), a, b, ea: along ? hl : hw, eb: along ? hw : hl };
    if (house) f.house = house;
    grounds.push(f); return f;
  };
  const path = (a0, b0, a1, b1, w) => { const A = P(a0, b0), B = P(a1, b1); paths.push({ ax: A[0], az: A[1], bx: B[0], bz: B[1], w, house: null }); };

  // ---- the market square: the hall and its bell tower on the north side, rows of shops round the rest, the well and
  // the stalls on it, the main streets crossing in its middle
  piece(2, -38.5, -17, 0, 22, 11, 6.2, { what: 'hall', smoke: true });
  piece(2, -37.5, -33.4, 0, 5.6, 5.6, 15, { what: 'tower', smoke: false });
  piece(2, -36.5, 17, 0, 22, 8.5, 5, { what: 'row' });
  for (const sb of [-1, 1]) piece(2, 35.5, 17 * sb, 2, 22, 8.5, 4.4 + r() * 0.8, { what: 'row' });
  for (const sa of [-1, 1]) { piece(2, 17 * sa, -35.5, 1, 22, 8.5, 4.4 + r() * 0.8, { what: 'row' }); piece(2, 17 * sa, 35.5, 3, 22, 8.5, 4.4 + r() * 0.8, { what: 'row' }); }
  piece(4, 13, -17, 0, 2.3, 2.3, 1.05, { what: 'well' });
  for (const [sa, sb] of [[-1, 1], [1, 1], [-1, -1]]) for (const bb of [12, 21]) piece(5, 13 * sa, bb * sb, sb > 0 ? 3 : 1, 4.6, 4.6, 2.5, { what: 'stall' });
  ground(0, 0, 37, 37, F_YARD);

  // ---- rows of shops along the main streets, both sides, door to the street, a narrow alley between two rows
  const rows = (alongA, from, to, side) => {
    let t = from;
    while (t < to - 9) {
      let w = 15 + r() * 7; if (t + w > to) w = to - t; if (to - (t + w) < 9) w = Math.min(22.5, to - t);
      const d = 7.5 + r() * 1.5, off = side * (4 + 1.2 + d / 2), hh = 3.8 + r() * 1.6;
      if (alongA) piece(2, t + w / 2, off, side > 0 ? 3 : 1, w, d, hh, { what: 'row' }); else piece(2, off, t + w / 2, side > 0 ? 2 : 0, w, d, hh, { what: 'row' });
      t += w + 2.2;
    }
  };
  for (const side of [-1, 1]) { rows(true, -196, -58, side); rows(true, 58, 180, side); rows(false, -160, -52, side); rows(false, 52, 160, side); }

  // ---- the river front: stores (barns, their doors to the Quay Road), the quay itself, the windmill by the bank
  for (const b of [-66, -23, 23, 66]) piece(3, 177.5, b, 0, 11 + r() * 1.5, 15 + r() * 2, 5 + r() * 0.8, { what: 'store' });
  path(213, -92, 213, 92, 30);
  piece(2, 150, 118, 3, 6.4, 6.4, 12, { what: 'windmill', smoke: false });
  // ---- Mill Lane: the smithy, and the mill at the lane's end (a footpath goes on to the creek)
  piece(2, -14, 186, 0, 12, 8, 4.2, { what: 'smithy', smoke: true });
  piece(3, 12, 204, 2, 10.5, 15, 5.6, { what: 'mill' });
  path(0, 222, 26, 392, 2.2);
  // ---- gate houses either side of the two gates
  for (const sb of [-1, 1]) { piece(2, -203, 8.2 * sb, 2, 3.4, 3.4, 5.6, { what: 'gate', smoke: false }); piece(2, 8.2 * sb, -164, 3, 3.4, 3.4, 5.6, { what: 'gate', smoke: false }); }

  // ---- homes along the back lanes, on the side away from the main street (the other side is the rows' back yards):
  // each with a kitchen garden behind it; two more wells among them
  piece(4, -58, -58, 0, 2.3, 2.3, 1.05, { what: 'well' }); piece(4, -58, 58, 0, 2.3, 2.3, 1.05, { what: 'well' });
  const homes = (alongA, lane, from, to, side) => {
    for (let t = from + r() * 4; t < to; t += 19 + r() * 5) {
      const w = 6.5 + r() * 2, d = 5.2 + r() * 1.2, hh = 2.9 + r() * 0.8, off = lane + side * (2 + 1.6 + d / 2);
      const h = alongA ? piece(2, t, off, side > 0 ? 3 : 1, w, d, hh, { what: 'home' }) : piece(2, off, t, side > 0 ? 2 : 0, w, d, hh, { what: 'home' });
      if (!h) continue;
      const g = off + side * (d / 2 + 6.5);
      if (alongA) ground(t, g, 4.4, 3.6, F_GARDEN, true, h); else ground(g, t, 4.4, 3.6, F_GARDEN, false, h);
    }
  };
  homes(true, -46, -146, 172, -1); homes(true, 46, -146, 172, 1); homes(false, -52, -146, 146, -1); homes(false, 52, -146, 146, 1);

  // ---- the common, west of the West Gate: the fairground (tents on trodden ground), barns, the flock's pasture; the
  // way out west goes through it
  path(0, -165, 0, -390, 3.4);
  ground(-44, -250, 26, 26, F_YARD);
  for (const [a, b] of [[-52, -240], [-38, -262], [-30, -243]]) piece(5, a, b, 0, 4.8, 4.8, 2.6, { what: 'fair', onStreet: true });
  taken.push({ a: -44, b: -250, ea: 30, eb: 30 });                    // (after its tents: `taken` keeps pieces off as well as fields)
  piece(3, 26, -232, 2, 10, 13, 4.6, { what: 'barn' }); piece(3, 26, -258, 2, 9.5, 12, 4.4, { what: 'barn' });
  const pasture = ground(62, -318, 30, 42, F_PASTURE); taken.push({ a: 62, b: -318, ea: 34, eb: 46 }, { a: 26, b: -245, ea: 12, eb: 26 });

  // ---- the road down the creek from the home village to the North Gate (world m; the site's own points), and the
  // fields: a patchwork over the belt round the town, square to its streets, the road and the ways out running between
  const gate = P(-205, 0), road = site.road.map(p => [p[0], p[1]]); road.push(gate);
  const roadAB = []; for (let i = 0; i + 1 < road.length; i++) for (let k = 0; k <= 8; k++) roadAB.push(toAB(road[i][0] + (road[i + 1][0] - road[i][0]) * k / 8, road[i][1] + (road[i + 1][1] - road[i][1]) * k / 8));
  // (a field lies wholly in the belt and off the built part, clear of every piece, garden and other field, of the
  // road and of the ways out)
  const laid = [];
  const field = (ca, cb, hl, hw, empty) => {
    for (const [pa, pb] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const [x, z] = P(ca + pa * hl, cb + pb * hw), m = cityAt(x, z); if (!m || m[1] < 0.97 || m[0] > 0.02) return; }
    if ((cb < 0 && Math.abs(ca) < hl + 3) || (cb > 150 && Math.abs(ca - 13) < hl + 16)) return;                   // (the way west; Mill Lane's footpath to the creek)
    const hits = t => Math.abs(t.a - ca) < t.ea + hl + 3 && Math.abs(t.b - cb) < t.eb + hw + 3;
    if (taken.some(hits) || pieces.some(hits) || grounds.some(g => g.kind === F_GARDEN && hits(g)) || laid.some(hits)) return;
    if (roadAB.some(q => Math.abs(q[0] - ca) < hl + 4 && Math.abs(q[1] - cb) < hw + 4)) return;
    const k = r();
    if (k < empty) return;
    laid.push(ground(ca, cb, hl, hw, k < 0.45 ? F_WHEAT : k < 0.67 ? F_GREEN : k < 0.82 ? F_PLOUGH : F_PASTURE));
  };
  // first the angles of the cross, between the two streets' blocks: small fields up to the garden fences
  for (const sa of [-1, 1]) for (const sb of [-1, 1]) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) field(sa * (112 + 56 * i), sb * (100 + 45 * j), 25, 19.5, 0);
  // then the patchwork over the rest of the belt
  const FA = 62, FB = 46;
  for (let a = -434; a < 170; a += FA) for (let b = -460; b < 300; b += FB) field(a + FA / 2, b + FB / 2, FA / 2 - 2.5, FB / 2 - 2.5, 0.1);

  // ---- the streets as paths, and as a net for people to walk: its points (crossings, ends, the square's corners,
  // the quay, the last of the road) and the pieces between them, and for any two points which way to go first
  const nodes = [], nodeAt = new Map(), edges = [];
  const node = (a, b) => { const k = Math.round(a) + ',' + Math.round(b); let i = nodeAt.get(k); if (i === undefined) { i = nodes.length; const [x, z] = P(a, b); nodes.push({ a, b, x, z }); nodeAt.set(k, i); } return i; };
  const link = (i, j, w, busy) => { if (i === j) return; const A = nodes[i], B = nodes[j]; edges.push({ i, j, len: Math.hypot(B.a - A.a, B.b - A.b), w, busy }); };
  for (const s of S) {
    path(s.a0, s.b0, s.a1, s.b1, s.w);
    const along = s.b0 === s.b1, e0 = along ? s.a0 : s.b0, e1 = along ? s.a1 : s.b1, fixed = along ? s.b0 : s.a0, cuts = [e0, e1];
    for (const o of S) {
      if (o === s || (o.b0 === o.b1) === along) continue;
      const at = along ? o.a0 : o.b0, lo = along ? Math.min(o.b0, o.b1) : Math.min(o.a0, o.a1), hi = along ? Math.max(o.b0, o.b1) : Math.max(o.a0, o.a1);
      if (at > e0 + 0.5 && at < e1 - 0.5 && fixed >= lo - 0.5 && fixed <= hi + 0.5) cuts.push(at);
    }
    if (s.busy === 3) cuts.push(-27, 27);
    cuts.sort((p, q) => p - q);
    let prev = -1, was = NaN;
    for (const t of cuts) { if (t === was) continue; const i = along ? node(t, fixed) : node(fixed, t); if (prev >= 0) link(prev, i, s.w, s.busy); prev = i; was = t; }
  }
  for (const sa of [-1, 1]) for (const sb of [-1, 1]) { const c = node(27 * sa, 27 * sb); link(c, node(27 * sa, 0), 5, 2); link(c, node(0, 27 * sb), 5, 2); }
  { const q0 = node(214, 0); link(node(190, 0), q0, 6, 2); for (const sb of [-1, 1]) { const q = node(214, 62 * sb); link(q0, q, 6, 2); link(q, node(190, 84 * sb), 4, 1); } }
  link(node(0, -165), node(0, -300), 3.4, 1);
  // (the last of the road: people walk out along it and come in)
  { let prev = node(-205, 0); for (let i = road.length - 2; i >= 0 && i >= road.length - 4; i--) { const [a, b] = toAB(road[i][0], road[i][1]), q = node(a, b); link(prev, q, 4, 0.5); prev = q; } }
  const n = nodes.length, dist = new Float64Array(n * n).fill(1e9), next = new Uint8Array(n * n).fill(255);
  for (let i = 0; i < n; i++) dist[i * n + i] = 0;
  for (const e of edges) { dist[e.i * n + e.j] = dist[e.j * n + e.i] = e.len; next[e.i * n + e.j] = e.j; next[e.j * n + e.i] = e.i; }
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { const ik = dist[i * n + k]; if (ik >= 1e9) continue; for (let j = 0; j < n; j++) { const d = ik + dist[k * n + j]; if (d < dist[i * n + j]) { dist[i * n + j] = d; next[i * n + j] = next[i * n + k]; } } }
  // (which piece of street leads from one point to its neighbour; each piece's start and way in world m; how likely
  // someone is on it: its length times how busy the street is)
  const edgeOf = new Int16Array(n * n).fill(-1);
  let weight = 0;
  edges.forEach((e, k) => { edgeOf[e.i * n + e.j] = k; edgeOf[e.j * n + e.i] = k; const A = nodes[e.i], B = nodes[e.j]; e.ax = A.x; e.az = A.z; e.dx = (B.x - A.x) / e.len; e.dz = (B.z - A.z) / e.len; e.weight = e.len * (e.busy >= 3 ? 5 : e.busy >= 2 ? 3.5 : e.busy); weight += e.weight; });
  // ---- each quarter's share, in metres from its middle (firm: it stands where it is planned; a village may be moved
  // to firm ground as it first wakes, see folk.js, and a quarter moved alone would tear the streets)
  // ---- each quarter's share, in metres from its middle
  const Q = QUARTERS.map(([name, a, b], i) => { const [x, z] = P(a, b); return { id: 'city' + i, name, x, z, a, b, seed: (Math.imul(seed | 0, 131) + i * 7717 + 99991) >>> 0, size: 2, plan: 'city', dir: yawA, quarter: i, firm: true,
    lay: { houses: [], fields: [], paths: [], fences: [], fenceAll: [], pasture: null } }; });
  const nearest = (a, b) => { let best = Q[0], bd = 1e9; for (const q of Q) { const d = Math.hypot(q.a - a, q.b - b); if (d < bd) { bd = d; best = q; } } return best; };
  for (const h of pieces) { const q = nearest(h.a, h.b); h.x -= q.x; h.z -= q.z; q.lay.houses.push(h); }
  for (const f of grounds) {
    const q = nearest(f.a, f.b); f.x -= q.x; f.z -= q.z;
    if (f.kind === F_YARD) q.lay.fields.unshift(f); else q.lay.fields.push(f);        // (trodden ground lies under the rest)
    if (f === pasture) q.lay.pasture = f;
    // fences round the gardens and the flock's pasture (the pasture's with a gap for a gate)
    if (f.kind === F_GARDEN || f === pasture) {
      const c = Math.cos(f.yaw), s = Math.sin(f.yaw), C = [[-f.hl, -f.hw], [f.hl, -f.hw], [f.hl, f.hw], [-f.hl, f.hw]].map(([p, t]) => [f.x + c * p - s * t, f.z + s * p + c * t]);
      for (let k = 0; k < 4; k++) {
        const A = C[k], B = C[(k + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]), ns = Math.max(1, Math.round(L / 5.5));
        for (let j = 0; j < ns; j++) { if (k === 0 && j === (ns >> 1) && f === pasture) continue; q.lay.fenceAll.push({ ax: A[0] + (B[0] - A[0]) * j / ns, az: A[1] + (B[1] - A[1]) * j / ns, bx: A[0] + (B[0] - A[0]) * (j + 1) / ns, bz: A[1] + (B[1] - A[1]) * (j + 1) / ns, f }); }
      }
    }
  }
  for (const q of Q) q.lay.fences = q.lay.fenceAll;
  // (the streets, the quay and the ways out belong to the Square: one list, drawn with it)
  for (const p of paths) { p.ax -= Q[0].x; p.az -= Q[0].z; p.bx -= Q[0].x; p.bz -= Q[0].z; Q[0].lay.paths.push(p); }
  // (the points on and round the square: where people most often make for)
  const hub = []; nodes.forEach((p, i) => { if (Math.abs(p.a) <= 30 && Math.abs(p.b) <= 30) hub.push(i); });
  return { site, x: site.x, z: site.z, ux, uz, wx, wz, quarters: Q, pieces, nodes, edges, next, edgeOf, weight, hub, road, gate, square: P(0, 0), bluff: site.bluff, reach: 520 };
}

// Where a game that opens at the city puts the player (?at=city: on the bluff's edge above it, looking down at it;
// ?at=square: on the market square, looking up the High Street at the hall): world m, the way they face, and the
// corner of the window to build round them (on the grid the window moves by). Null for any other word or place.
export function cityStart(placeId, at, worldSize = 21504, step = 384, windowSize = 3072) {
  const site = CITIES[placeId]; if (!site || (at !== 'city' && at !== 'square')) return null;
  const x = at === 'city' ? site.bluff[0] : site.x + 24 * site.ux, z = at === 'city' ? site.bluff[1] : site.z + 24 * site.uz;
  const tx = at === 'city' ? site.x : site.x - 40 * site.ux, tz = at === 'city' ? site.z : site.z - 40 * site.uz;
  const corner = p => Math.max(0, Math.min(worldSize - windowSize, Math.round((p - windowSize / 2) / step) * step));
  return { x, z, yaw: yawTo(tx - x, tz - z), corner: [corner(x), corner(z)], start: null, home: null };
}

// ====================================================================================================================
// The people in the streets. Each is a creature of the folk's (folk.js), one kind of record stepped in one of two ways:
//   awake : exactly a villager of the quarter it stands in (a question to the simulation each frame, a body, senses,
//           what it knows and whom it blames). Those nearest the player are awake, 64 at most, and anyone a power
//           touches. Calm, an awake one goes on walking its way through the streets instead of pottering about.
//   crowd : the same record with `crowd` set. It walks its way along the streets' net and that is all: a few sums a
//           frame, no senses. It still reads what the simulation says of its spot (the answer is there anyway: the
//           probe runs over every creature's slot), so one who is burnt, flooded, blown at, pulled, struck or frozen
//           wakes on the spot and is a villager from then on: what fire, wind and water do to villagers they do to
//           the people of a street.
// Changing over is setting the flag: nothing is made or thrown away. A walker keeps to its side of the street (two
// lanes each way on the main streets, one on the lanes), goes from point to point of the net toward somewhere it has
// in mind, and now and then stands a while.
//
// The valve: the city's risk on a phone is the page's own time, which the governor does not steer on. The folk's
// step is timed here; when it runs over its share the caps step down a rung (the crowd 136, 86, 56, 16; then the
// figures posed in a frame 48, 32, 24; last the awake 64, 48, 32), and up again when there is room. And when the
// governor has drawn people less far for want of the graphics chip's time (its far knob, 0 to 2), the crowd is at
// least that many rungs down: the people it would have drawn are not there to be stepped either.
const LADDER = [[136, 48, 64], [86, 48, 64], [56, 48, 64], [16, 48, 64], [16, 32, 64], [16, 24, 64], [16, 24, 48], [16, 24, 32]];
const OVER = 1.6, UNDER = 0.9;             // ms of the folk's step: over this for a while, a rung down; under, up
const IN = 70, OUT = 90;                   // m from the player: nearer, a walker wakes; further, it is crowd again
const CITY_ON = 1000, CITY_OFF = 1350;     // m from the square: the streets fill, and empty
const hyp = (a, b) => Math.sqrt(a * a + b * b);
const rnd = Math.random;
const byDist = (p, q) => p.pd - q.pd;

export class CityLife {
  constructor(folk, plan) {
    this.folk = folk; this.plan = plan; this.on = false;
    this.people = [];                              // its creatures, awake and crowd
    this.level = 0; this.capCrowd = LADDER[0][0]; this.poses = LADDER[0][1]; this.capAwake = LADDER[0][2];
    this.valve = true; this.ms = 0; this._hot = 0; this._cool = 0; this._t = 0; this.ask = 0;
    this.awake = 0; this.crowd = 0; this._timeOn = false; this._frame = 0; this._fresh = 0;
    const n = plan.nodes.length; this.nx = new Float32Array(n); this.nz = new Float32Array(n);
    this.place();
  }
  // the net's points in window m (again whenever the window moves)
  place() { const [ox, oz] = this.folk.origin, N = this.plan.nodes; for (let i = 0; i < N.length; i++) { this.nx[i] = N[i].x - ox; this.nz[i] = N[i].z - oz; } }
  // whether a spot (window m) lies within r of the town's middle
  near(x, z, r) { const [ox, oz] = this.folk.origin; return hyp(this.plan.x - ox - x, this.plan.z - oz - z) < r; }
  clear() { this.people.length = 0; this.on = false; this.awake = 0; this.crowd = 0; }
  _set() { const L = LADDER[Math.max(this.level, this.ask)]; this.capCrowd = L[0]; this.poses = L[1]; this.capAwake = L[2]; }
  // the governor's far knob as it stands (0, 1 or 2 steps nearer)
  asked(far) { const a = far > 1.5 ? 2 : far > 0.5 ? 1 : 0; if (a !== this.ask) { this.ask = a; this._set(); } }
  // the folk's step took `ms` this frame
  clock(ms, dt) {
    this.ms += (ms - this.ms) * 0.06;
    if (!this.on) return;
    if (!this.valve) { if (this.level) { this.level = 0; this._set(); } return; }
    if (this.ms > OVER) { this._hot += dt; this._cool = 0; } else if (this.ms < UNDER) { this._cool += dt; this._hot = 0; } else { this._hot = 0; this._cool = 0; }
    if (this._hot > 1.5 && this.level < LADDER.length - 1) { this.level++; this._hot = 0; this._set(); }
    else if (this._cool > 6 && this.level > 0) { this.level--; this._cool = 0; this._set(); }
  }

  // ---- once a frame, before the creatures are stepped: the streets fill when the player comes within reach of the
  // town and empty when they are far; four times a second, who is awake and who is crowd, and the crowd kept at its cap
  update(ctx, dt) {
    const f = this.folk, map = f.map, P = this.plan, pl = ctx.player, [ox, oz] = f.origin;
    const cx = P.x - ox, cz = P.z - oz, d = hyp(cx - pl.x, cz - pl.z);
    this._frame++;
    if (!this.on) { if (d < CITY_ON && map.inside(cx, cz, 300)) { this.on = true; this._t = 0; this._fresh = 9; } else return; }
    else if (d > CITY_OFF || !map.inside(cx, cz, 240)) { for (const c of this.people) c.gone = true; this.clear(); return; }
    // (is time bent anywhere: only then is each walker asked how time runs where it stands)
    { const b = ctx.powers.b; let on = false; for (let k = 0; k < 8; k++) if (b[k * 12 + 3] === 16 && b[k * 12 + 6] > 0) on = true; this._timeOn = on; }
    this._t -= dt; if (this._t > 0) return;
    this._t = 0.25; if (this._fresh > 0) this._fresh--;
    const A = this.people; let k = 0;
    for (const c of A) if (!c.gone) { c.pd = hyp(c.x - pl.x, c.z - pl.z); A[k++] = c; }
    A.length = k;
    A.sort(byDist);
    let awake = 0, crowd = 0;
    for (const c of A) {
      if (c.touchT > 0) c.touchT -= 0.25;
      if (c.crowd) { if (c.pd < IN && awake < this.capAwake && this.wake(c)) awake++; else crowd++; continue; }
      // (awake: back to the crowd far from the player, or when the awake are over their cap, once it is calm, whole and
      // on its feet; and at once if its quarter has gone to sleep under it)
      const calm = c.state === 'calm' && !c.air && !c.hidden && c.heat <= 0 && c.frozen <= 0 && c.hp >= c.K.hp * 0.99 && !(c.touchT > 0);
      if (!c.village.on || ((c.pd > OUT || awake >= this.capAwake) && calm)) { this.rest(c); crowd++; } else awake++;
    }
    // the crowd at its cap: the furthest go indoors; newcomers come out of doors away from the player
    for (let i = A.length - 1; i >= 0 && crowd > this.capCrowd; i--) if (A[i].crowd) { A[i].gone = true; crowd--; }
    for (let i = 0; i < 24 && crowd < this.capCrowd && f.freeSlots.length > 28; i++) if (this.spawn(pl)) crowd++;
    this.awake = awake; this.crowd = crowd;
    // (each quarter's own list holds its awake people, for what villages do with their people)
    for (const q of P.quarters) if (q.on && q.people.length) { let m = 0; for (const c of q.people) if (!c.gone && (c.stock || (!c.crowd && c.village === q))) q.people[m++] = c; q.people.length = m; }
  }
  // a new walker somewhere on the net (by how long and how busy each piece of street is), out of the player's way
  spawn(pl) {
    const f = this.folk, P = this.plan, E = P.edges;
    let pick = rnd() * P.weight, k = 0; while (k < E.length - 1 && (pick -= E[k].weight) > 0) k++;
    const e = E[k], t = rnd() * e.len, dir = rnd() < 0.5 ? 1 : -1, lane = rnd() < 0.5 ? 0 : 1;
    const x = this.nx[e.i] + e.dx * t, z = this.nz[e.i] + e.dz * t;
    // (not under the player's eyes: 45 m off at the least; but as the town first fills, its people were there already, so
    // then anywhere but on top of the player, or a game opened on the square would stand in an empty ring)
    if (!f.map.inside(x, z, 60) || hyp(x - pl.x, z - pl.z) < (this._fresh > 0 ? 9 : 45)) return false;
    const u = rnd(), kind = u < 0.74 ? 0 : u < 0.91 ? 1 : u < 0.97 ? 2 : 3;          // a villager, a child, a guard with a spear, an archer
    const c = f._spawn(kind, x, z, { village: P.quarters[0] });
    if (!c) return false;
    c.crowd = true; c.city = true; c.touchT = 0; c.chore = 0; c.action = 0; c.pd = 1e9;
    // (what it carries when it walks: a villager in three, a bucket)
    c.walk = { e: k, t, dir, lane, sp: c.K.walk * (0.8 + rnd() * 0.35), to: Math.floor(rnd() * P.nodes.length), pause: 0, hurry: 0, carry: kind === 0 && rnd() < 0.3 ? 5 : 0 };
    c.chore = c.walk.carry;
    this._lane(c.walk, e); c.x = x + this._lx; c.z = z + this._lz; c.yaw = yawTo(e.dx * dir, e.dz * dir);
    this.people.push(c);
    return true;
  }
  // where a walker's lane lies off the middle of its piece of street (to the right of the way it goes): _lx, _lz
  _lane(w, e) {
    const off = e.w > 5.5 ? (w.lane ? 2.7 : 1.1) : e.w >= 5 ? (w.lane ? 1.7 : 0.8) : 0.8;
    this._lx = -e.dz * w.dir * off; this._lz = e.dx * w.dir * off;
  }
  // ---- crowd to awake: a villager of the nearest quarter that is awake (none: it stays crowd)
  wake(c, touched = false) {
    let best = null, bd = 1e9;
    for (const q of this.plan.quarters) if (q.on) { const d = hyp(q.lx - c.x, q.lz - c.z); if (d < bd) { bd = d; best = q; } }
    if (!best) return false;
    c.crowd = false; c.village = best; c.t = 0; c.knows = !!best.knows; if (touched) c.touchT = 3;
    if (best.people.indexOf(c) < 0) best.people.push(c);
    return true;
  }
  // (touched by a power or by what the simulation does at its spot: awake if there is room; else it only hurries on)
  touch(c) {
    if (this.awake < this.capAwake + 40 && this.wake(c, true)) { this.awake++; return true; }
    c.walk.hurry = 8; return false;
  }
  // ---- awake to crowd: back onto the nearest piece of street
  rest(c) { c.crowd = true; c.action = 0; c.chore = c.walk.carry; c.look = 0; c.mark = 0; c.eye = 0; this.join(c); }
  join(c) {
    const E = this.plan.edges, w = c.walk; let best = 0, bd = 1e9, bt = 0;
    for (let k = 0; k < E.length; k++) { const e = E[k], dx = c.x - this.nx[e.i], dz = c.z - this.nz[e.i]; let t = dx * e.dx + dz * e.dz; t = t < 0 ? 0 : t > e.len ? e.len : t; const d = hyp(dx - e.dx * t, dz - e.dz * t); if (d < bd) { bd = d; best = k; bt = t; } }
    const e = E[best]; w.e = best; w.t = bt;
    w.dir = Math.sin(c.yaw) * e.dx - Math.cos(c.yaw) * e.dz >= 0 ? 1 : -1;       // (the way it was facing)
  }
  // at the end of its piece of street: the next piece toward where it is going (somewhere new once it is there)
  turn(c, w) {
    const P = this.plan, n = P.nodes.length, e = P.edges[w.e], at = w.dir > 0 ? e.j : e.i, map = this.folk.map;
    for (let tries = 0; tries < 6; tries++) {
      if (w.to === at || P.next[at * n + w.to] === 255 || tries) {
        // (the square draws people: one in three makes for it)
        w.to = rnd() < 0.33 ? P.hub[Math.floor(rnd() * P.hub.length) % P.hub.length] : Math.floor(rnd() * n) % n;
        if (w.to === at) continue;
      }
      const nx = P.next[at * n + w.to]; if (nx === 255) continue;
      if (!map.inside(this.nx[nx], this.nz[nx], 60)) continue;                      // (not out of the window)
      const k = P.edgeOf[at * n + nx], e2 = P.edges[k];
      w.e = k; w.dir = e2.i === at ? 1 : -1; w.t = w.dir > 0 ? 0 : e2.len;
      return true;
    }
    w.dir = -w.dir; w.t = w.dir > 0 ? 0 : e.len;                                    // (nowhere to go on: back the way it came)
    return false;
  }

  // ---- the crowd's step
  walk(c, dt, ctx) {
    const f = this.folk, w = c.walk, sim = ctx.sim, map = f.map;
    // (anything but calm and whole, a bolt's doing say: it is a villager's business, whatever the cap)
    if ((c.state !== 'calm' || c.heat > 0 || c.air) && this.wake(c, true)) { this.awake++; f._creature(c, dt, ctx); return; }
    // what the simulation says is at its spot: touched, it is a villager from now on (this frame is its first)
    const a = f._answer(c, sim);
    if (a >= 0) {
      const d = sim.folkData, ice = d[a + 2];
      if (d[a + 3] > 0.12 || d[a + 1] > 0.3 || d[a + 13] > 0.2 || d[a + 4] > 60 || d[a + 4] < -20 || d[a + 8] > 1.8 || d[a + 8] < 0.5 ||
        Math.abs(d[a + 6]) + Math.abs(d[a + 7]) > c.K.knock * 0.8 || Math.abs(d[a + 16]) + Math.abs(d[a + 17]) > 0.1 ||
        Math.abs(d[a + 9]) + Math.abs(d[a + 10]) + Math.abs(d[a + 11]) > 5 || (ice > 0.03 && ice > c.iceWas + 0.0004)) {
        c.iceWas = ice - 0.001;
        if (this.touch(c)) { f._creature(c, dt, ctx); return; }
      } else c.iceWas = ice;
    }
    if (this._timeOn && ctx.powers.timeAt(c.x, c.z).scale !== 1 && this.touch(c)) { f._creature(c, dt, ctx); return; }
    if (f._hole && hyp(f._hole.x - c.x, f._hole.z - c.z) < 40 && this.touch(c)) { f._creature(c, dt, ctx); return; }
    const E = this.plan.edges; let e = E[w.e];
    let sp = 0;
    if (w.pause > 0) w.pause -= dt;
    else {
      if (w.hurry > 0) w.hurry -= dt;
      const v = w.sp * (w.hurry > 0 ? 2.4 : 1);
      this._lane(w, e);
      let tx = this.nx[e.i] + e.dx * w.t + this._lx, tz = this.nz[e.i] + e.dz * w.t + this._lz;
      let dx = tx - c.x, dz = tz - c.z, dd = hyp(dx, dz);
      // (its place on the street goes on ahead only while the body keeps up: one come back from afar walks to it first)
      if (dd < 4) {
        w.t += w.dir * v * dt;
        if (w.t < 0 || w.t > e.len) {
          const arrived = (w.dir > 0 ? e.j : e.i) === w.to;
          this.turn(c, w); e = E[w.e];
          // (there: it stands a while, hands on hips or arms folded, before going somewhere else)
          if (arrived && rnd() < 0.5) { w.pause = 3 + rnd() * 9; c.chore = rnd() < 0.6 ? (rnd() < 0.5 ? 7 : 8) : w.carry; c.action = c.chore === 7 || c.chore === 8 ? 6 : 0; }
        }
        this._lane(w, e);
        tx = this.nx[e.i] + e.dx * w.t + this._lx; tz = this.nz[e.i] + e.dz * w.t + this._lz; dx = tx - c.x; dz = tz - c.z; dd = hyp(dx, dz);
      }
      if (dd > 1e-3) {
        const step = Math.min(dd, v * 1.5 * dt); c.x += dx / dd * step; c.z += dz / dd * step; sp = step / dt;
        if (sp > 0.2) { let da = yawTo(dx, dz) - c.yaw; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; c.yaw += da * Math.min(1, dt * 6); }
        c.vx = dx / dd * sp; c.vz = dz / dd * sp;
      }
      if (w.pause <= 0 && c.action === 6) { c.action = 0; c.chore = w.carry; }
    }
    if (w.pause > 0) { c.vx = 0; c.vz = 0; }
    c.speed = sp; c.slow = 1;
    if (sp > 0) c.phase += f._phase(c, sp) * dt;
    // (the ground under it: the town stands on level land, so every fourth frame is often enough)
    if (((this._frame + c.slot) & 3) === 0) { if (!map.inside(c.x, c.z, 34)) { c.gone = true; return; } c.y = map.solidAt(c.x, c.z); }
  }

  // ---- where an awake walker, calm, goes next (folk.js _think asks when it wants a new goal): some 20 m on along
  // its piece of street, in its lane; now and then it stands a while instead
  goal(c) {
    const w = c.walk, E = this.plan.edges; let e = E[w.e];
    const dx = c.x - this.nx[e.i], dz = c.z - this.nz[e.i], t = dx * e.dx + dz * e.dz;
    if (hyp(dx - e.dx * t, dz - e.dz * t) > 12) { this.join(c); e = E[w.e]; } else w.t = t < 0 ? 0 : t > e.len ? e.len : t;
    if (w.dir > 0 ? w.t > e.len - 2 : w.t < 2) { this.turn(c, w); e = E[w.e]; }
    const on = Math.max(0, Math.min(e.len, w.t + w.dir * 20));
    this._lane(w, e);
    c.gx = this.nx[e.i] + e.dx * on + this._lx; c.gz = this.nz[e.i] + e.dz * on + this._lz;
    c.action = 0; c.chore = w.carry; c.t = 2 + rnd() * 2; w.pause = 0;
    if (rnd() < 0.07) { c.gx = c.x; c.gz = c.z; c.chore = rnd() < 0.5 ? 7 : 8; c.action = 6; c.t = 3 + rnd() * 6; w.pause = c.t; }
  }
}
