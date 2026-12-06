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
    if (style === 2 && o.smoke !== false && (o.smoke || r() < 0.6)) { const rf = Math.min(w / CANON2[0], d / CANON2[1]); h.smoke = [CHIMNEY2[0] * w / CANON2[0], hh + CHIMNEY2[1] * rf, CHIMNEY2[2] * d / CANON2[1]]; }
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
  ground(-44, -250, 26, 26, F_YARD); taken.push({ a: -44, b: -250, ea: 30, eb: 30 });
  for (const [a, b] of [[-52, -240], [-38, -262], [-30, -243]]) piece(5, a, b, 0, 4.8, 4.8, 2.6, { what: 'fair', onStreet: true });
  piece(3, 26, -232, 2, 10, 13, 4.6, { what: 'barn' }); piece(3, 26, -258, 2, 9.5, 12, 4.4, { what: 'barn' });
  const pasture = ground(62, -318, 30, 42, F_PASTURE); taken.push({ a: 62, b: -318, ea: 34, eb: 46 }, { a: 26, b: -245, ea: 12, eb: 26 });

  // ---- the road down the creek from the home village to the North Gate (world m; the site's own points), and the
  // fields: a patchwork over the belt round the town, square to its streets, the road and the ways out running between
  const gate = P(-205, 0), road = site.road.map(p => [p[0], p[1]]); road.push(gate);
  const roadAB = []; for (let i = 0; i + 1 < road.length; i++) for (let k = 0; k <= 8; k++) roadAB.push(toAB(road[i][0] + (road[i + 1][0] - road[i][0]) * k / 8, road[i][1] + (road[i + 1][1] - road[i][1]) * k / 8));
  const FA = 62, FB = 46;
  for (let a = -434; a < 170; a += FA) for (let b = -460; b < 300; b += FB) {
    const ca = a + FA / 2, cb = b + FB / 2, hl = FA / 2 - 2.5, hw = FB / 2 - 2.5;
    let ok = true;
    for (const [pa, pb] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const [x, z] = P(ca + pa * hl, cb + pb * hw), m = cityAt(x, z); if (!m || m[1] < 0.97 || m[0] > 0.02) { ok = false; break; } }
    if (!ok) continue;
    if ((cb < 0 && Math.abs(ca) < hl + 3) || (cb > 150 && Math.abs(ca - 13) < hl + 16)) continue;                 // (the way west; Mill Lane's footpath to the creek)
    if (taken.some(t => Math.abs(t.a - ca) < t.ea + hl && Math.abs(t.b - cb) < t.eb + hw)) continue;
    if (roadAB.some(q => Math.abs(q[0] - ca) < hl + 4 && Math.abs(q[1] - cb) < hw + 4)) continue;
    const k = r();
    if (k < 0.1) continue;
    ground(ca, cb, hl, hw, k < 0.45 ? F_WHEAT : k < 0.67 ? F_GREEN : k < 0.82 ? F_PLOUGH : F_PASTURE);
  }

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
  { let prev = node(-205, 0); for (let i = road.length - 2; i >= 0 && i >= road.length - 4; i--) { const [a, b] = toAB(road[i][0], road[i][1]), q = node(a, b); link(prev, q, 4, 1); prev = q; } }
  const n = nodes.length, dist = new Float64Array(n * n).fill(1e9), next = new Uint8Array(n * n).fill(255);
  for (let i = 0; i < n; i++) dist[i * n + i] = 0;
  for (const e of edges) { dist[e.i * n + e.j] = dist[e.j * n + e.i] = e.len; next[e.i * n + e.j] = e.j; next[e.j * n + e.i] = e.i; }
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { const ik = dist[i * n + k]; if (ik >= 1e9) continue; for (let j = 0; j < n; j++) { const d = ik + dist[k * n + j]; if (d < dist[i * n + j]) { dist[i * n + j] = d; next[i * n + j] = next[i * n + k]; } } }
  // (which piece of street leads from one point to its neighbour; each piece's start and way in world m; how likely
  // someone is on it: its length times how busy the street is)
  const edgeOf = new Int16Array(n * n).fill(-1);
  let weight = 0;
  edges.forEach((e, k) => { edgeOf[e.i * n + e.j] = k; edgeOf[e.j * n + e.i] = k; const A = nodes[e.i], B = nodes[e.j]; e.ax = A.x; e.az = A.z; e.dx = (B.x - A.x) / e.len; e.dz = (B.z - A.z) / e.len; e.weight = e.len * e.busy; weight += e.weight; });

  // ---- each quarter's share, in metres from its middle
  const Q = QUARTERS.map(([name, a, b], i) => { const [x, z] = P(a, b); return { id: 'city' + i, name, x, z, a, b, seed: (Math.imul(seed | 0, 131) + i * 7717 + 99991) >>> 0, size: 2, plan: 'city', dir: yawA, quarter: i,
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
  return { site, x: site.x, z: site.z, ux, uz, wx, wz, quarters: Q, pieces, nodes, edges, next, edgeOf, weight, road, gate, square: P(0, 0), bluff: site.bluff, reach: 520 };
}
