// Trees as things in the way: their trunks stop the player and the camera's eye, their crowns and trunks stop a
// fireball. The places come from the map (map.plants: x, z, size, own number of each plant, in chunks of 96 m per
// kind); a cut tree has size 0 there (gpu/plants.js) and stands in nobody's way. A tree felled, burnt or taken by the
// black hole is known only to the GPU and still stands here.
// Finding them: the chunk of each kind at each 96 m square is looked up once per place (and again when the window
// moves: map.plants is then new), and each square the game looks into is sorted once into cells of 8 m, the first
// time it is looked into. A look then reads only the few cells round the spot: no work a frame over all the trees.
// Sizes are read from the places as they stand at each look, so a cut tree is gone and a giant is big at once.

// What of each kind stands in the way, at size 1 (m; from the meshes in gpu/plants.js, before each tree's own height
// and girth): r, the trunk's radius a metre up; post, how high it stands straight enough to be a post (a leaning
// palm's only its foot); lo, hi, the crown's bottom and top; cr, its radius; out, how far its middle stands out from
// the foot (a palm's crown leans out over the curve of its trunk). conifer, palm: as the drawing varies them.
export const TREES = {
  palm: { r: 0.24, post: 6, lo: 7.7, hi: 11.5, cr: 3.0, out: 1.05, palm: true },
  pine: { r: 0.28, post: 8, lo: 1.0, hi: 10.5, cr: 2.0, out: 0, conifer: true },
  thorn: { r: 0.27, post: 1.9, lo: 3.4, hi: 6.0, cr: 3.7, out: 0 },
  broadleaf: { r: 0.50, post: 7.6, lo: 7.0, hi: 13.5, cr: 4.0, out: 0 },
  kapok: { r: 0.85, post: 20, lo: 19, hi: 30, cr: 7.2, out: 0 },
  douglas: { r: 0.62, post: 14, lo: 6.0, hi: 18, cr: 2.8, out: 0, conifer: true },
  larch: { r: 0.22, post: 9, lo: 1.7, hi: 11.5, cr: 1.6, out: 0, conifer: true },
  birch: { r: 0.24, post: 7, lo: 7.5, hi: 13, cr: 3.1, out: 0 },
  oak: { r: 0.50, post: 4.1, lo: 6.0, hi: 11.5, cr: 5.2, out: 0 },
  ponderosa: { r: 0.42, post: 11, lo: 5.2, hi: 14, cr: 2.4, out: 0, conifer: true },
  leanpalm: { r: 0.30, post: 1.0, lo: 5.4, hi: 9.0, cr: 2.8, out: 3.6, palm: true },
  junglepalm: { r: 0.30, post: 8, lo: 9.0, hi: 12.6, cr: 3.4, out: 0.77, palm: true },
};
const NAMES = Object.keys(TREES), NK = NAMES.length, THORN = NAMES.indexOf('thorn');
const R = new Float32Array(NK), POST = new Float32Array(NK), LO = new Float32Array(NK), HI = new Float32Array(NK), CR = new Float32Array(NK), OUT = new Float32Array(NK), KIND = new Uint8Array(NK);
NAMES.forEach((n, s) => { const t = TREES[n]; R[s] = t.r; POST[s] = t.post; LO[s] = t.lo; HI[s] = t.hi; CR[s] = t.cr; OUT[s] = t.out; KIND[s] = t.palm ? 0 : t.conifer ? 1 : 2; });
// the widest trunk and crown a look reaches out for (m; a giant's is wider, and only its part within these is found)
export const TRUNK_MOST = 1.5, CROWN_MOST = 11;
const CELL = 8, MOST_CELLS = 18, NEAR = 4096;

// Each tree's own height and girth, as the drawing gives it (gpu/plants.js vertex shader: hv, wv, the lean lk): one
// array, rewritten. [0] height, [1] girth, [2] lean (m of sideways per m up)
const HW = new Float32Array(3);
function ownShape(s, own) {
  const k = KIND[s];
  if (k === 0) { HW[0] = 1; HW[1] = 1; HW[2] = 0; return; }
  const f = own * 13.71 - Math.floor(own * 13.71), hv = k === 1 ? 0.88 + 0.26 * f : 0.84 + 0.36 * f;
  const lean = s === THORN ? 0.30 : k === 1 ? 0.06 : 0.16, g = own * 29.31 - Math.floor(own * 29.31);
  HW[0] = hv; HW[1] = 1 / Math.sqrt(hv); HW[2] = (g - 0.5) * lean;
}

export class Trunks {
  constructor() {
    this.map = null; this._pl = null; this._kinds = []; this._tiles = []; this._per = 0; this._chunk = 96; this._sub = 12; this._cell = CELL;
    this._near = new Int32Array(NEAR);     // (a look's trees: place number x 16 + kind)
    this.push = new Float32Array(2);       // pushOut's answer
    this.hit = { x: 0, y: 0, z: 0, i: -1 };   // what wayHit met last
  }
  setMap(map) { this.map = map; this._pl = null; }
  // the places as they are now: looked up again when they are new (a new place, the window moved)
  _ready() {
    const m = this.map, pl = m && m.plants;
    if (!pl || !pl.data || !pl.kinds) return false;
    if (pl !== this._pl) {
      this._pl = pl; const ch = this._chunk = pl.chunk || 96, per = this._per = Math.ceil(m.size / ch);
      this._sub = Math.max(1, Math.round(ch / CELL)); this._cell = ch / this._sub;
      this._kinds.length = 0; this._tiles = new Array(per * per);
      for (const k of pl.kinds) {
        const s = NAMES.indexOf(k.name); if (s < 0) continue;
        const at = new Int32Array(per * per).fill(-1), C = k.chunks;
        for (let c = 0; c < C.length; c += 4) {
          const ti = Math.floor(C[c + 2] / ch), tj = Math.floor(C[c + 3] / ch);
          if (ti >= 0 && tj >= 0 && ti < per && tj < per) at[tj * per + ti] = c;
        }
        this._kinds.push({ s, at, chunks: C });
      }
    }
    return this._kinds.length > 0;
  }
  // one square's trees sorted into cells (once per place: null where none stand)
  _tile(ti, tj) {
    const key = tj * this._per + ti, got = this._tiles[key]; if (got !== undefined) return got;
    const K = this._kinds, D = this._pl.data, S = this._sub, C = this._cell, x0 = ti * this._chunk, z0 = tj * this._chunk;
    let n = 0;
    for (const k of K) { const c = k.at[key]; if (c >= 0) n += k.chunks[c + 1]; }
    if (!n) return (this._tiles[key] = null);
    const start = new Int32Array(S * S + 1), list = new Int32Array(n), fill = new Int32Array(S * S);
    const cellOf = i => {
      const a = Math.min(S - 1, Math.max(0, Math.floor((D[i * 4] - x0) / C))), b = Math.min(S - 1, Math.max(0, Math.floor((D[i * 4 + 1] - z0) / C)));
      return b * S + a;
    };
    for (const k of K) { const c = k.at[key]; if (c < 0) continue; for (let i = k.chunks[c], e = i + k.chunks[c + 1]; i < e; i++) start[cellOf(i) + 1]++; }
    for (let c = 0; c < S * S; c++) { start[c + 1] += start[c]; fill[c] = start[c]; }
    for (const k of K) { const c = k.at[key]; if (c < 0) continue; for (let i = k.chunks[c], e = i + k.chunks[c + 1]; i < e; i++) list[fill[cellOf(i)]++] = i * 16 + k.s; }
    return (this._tiles[key] = { start, list });
  }
  // the trees whose feet stand in the cells over the box [x0, x1] x [z0, z1], into this._near; how many (0 for a box
  // too big to look through)
  _gather(x0, z0, x1, z1) {
    const C = this._cell, S = this._sub, top = this._per * S - 1, out = this._near;
    const gx0 = Math.max(0, Math.floor(x0 / C)), gz0 = Math.max(0, Math.floor(z0 / C)), gx1 = Math.min(top, Math.floor(x1 / C)), gz1 = Math.min(top, Math.floor(z1 / C));
    if (gx1 - gx0 >= MOST_CELLS || gz1 - gz0 >= MOST_CELLS) return 0;
    let n = 0;
    for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
      const ti = (gx / S) | 0, tj = (gz / S) | 0, T = this._tile(ti, tj); if (!T) continue;
      const c = (gz - tj * S) * S + (gx - ti * S);
      for (let k = T.start[c], e = T.start[c + 1]; k < e && n < NEAR; k++) out[n++] = T.list[k];
    }
    return n;
  }

  // A body r m round standing at (x, z) from y up to y + tall: how far it must move to be out of every trunk it is in
  // (into this.push; true if any). Each trunk is a post from a little under its foot to its `post` height.
  pushOut(x, y, z, r, tall) {
    const P = this.push; P[0] = 0; P[1] = 0;
    if (!this._ready()) return false;
    const reach = r + TRUNK_MOST, n = this._gather(x - reach, z - reach, x + reach, z + reach), D = this._pl.data, near = this._near;
    let px = x, pz = z, hit = false;
    for (let k = 0; k < n; k++) {
      const i = near[k] >> 4, s = near[k] & 15, size = D[i * 4 + 2]; if (!(size > 0)) continue;
      ownShape(s, D[i * 4 + 3]);
      const tx = D[i * 4], tz = D[i * 4 + 1], rr = R[s] * size * HW[1] + r;
      let dx = px - tx, dz = pz - tz; const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const g = this.map.solidAt(tx, tz);
      if (y > g + POST[s] * size * HW[0] || y + tall < g - 0.5) continue;
      let d = Math.sqrt(d2); if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
      const out = rr - Math.min(d, rr); px += dx / d * out; pz += dz / d * out; hit = true;
    }
    P[0] = px - x; P[1] = pz - z;
    return hit;
  }

  // How far a line from (ox, oy, oz) along the unit way (dx, dy, dz) goes, up to len, before it comes within pad of a
  // trunk's bark (a line that starts that near to one is let pass it: it is already there).
  lineFree(ox, oy, oz, dx, dy, dz, len, pad) {
    if (!this._ready()) return len;
    const ex = ox + dx * len, ez = oz + dz * len, m = TRUNK_MOST + pad, A = dx * dx + dz * dz;
    if (A < 1e-6) return len;
    const n = this._gather(Math.min(ox, ex) - m, Math.min(oz, ez) - m, Math.max(ox, ex) + m, Math.max(oz, ez) + m), D = this._pl.data, near = this._near;
    let best = len;
    for (let k = 0; k < n; k++) {
      const i = near[k] >> 4, s = near[k] & 15, size = D[i * 4 + 2]; if (!(size > 0)) continue;
      ownShape(s, D[i * 4 + 3]);
      const rr = R[s] * size * HW[1] + pad, px = ox - D[i * 4], pz = oz - D[i * 4 + 1];
      const B = px * dx + pz * dz, C = px * px + pz * pz - rr * rr; if (C <= 0) continue;
      const Q = B * B - A * C; if (Q < 0) continue;
      const t = (-B - Math.sqrt(Q)) / A; if (t < 0 || t >= best) continue;
      const y = oy + dy * t, g = this.map.solidAt(D[i * 4], D[i * 4 + 1]);
      if (y < g - 0.5 || y > g + POST[s] * size * HW[0]) continue;
      best = t;
    }
    return best;
  }

  // A ball r m round going from (x0, y0, z0) to (x1, y1, z1) this frame: how far along that way (0..1) it first comes
  // into a tree, its crown (a round crown from its bottom to its top, its middle where the tree's lean and the palm's
  // curve put it, met once the ball is a third of its radius into it) or its trunk; -1 if none. A tree whose crown
  // stands over (sx, sz) is let be (the one the ball was thrown from under: it does not burst in the thrower's face).
  // Where it met is in this.hit.
  wayHit(x0, y0, z0, x1, y1, z1, r, sx = NaN, sz = NaN) {
    if (!this._ready()) return -1;
    const m = CROWN_MOST + r, n = this._gather(Math.min(x0, x1) - m, Math.min(z0, z1) - m, Math.max(x0, x1) + m, Math.max(z0, z1) + m);
    const D = this._pl.data, near = this._near, wx = x1 - x0, wz = z1 - z0, l2 = wx * wx + wz * wz;
    let best = 2;
    for (let k = 0; k < n; k++) {
      const i = near[k] >> 4, s = near[k] & 15, size = D[i * 4 + 2]; if (!(size > 0)) continue;
      const own = D[i * 4 + 3]; ownShape(s, own);
      const tx = D[i * 4], tz = D[i * 4 + 1], hv = HW[0] * size, cr = CR[s] * size * HW[1] + r / 3;
      // the crown's middle: out along the tree's own turn (the drawing turns each by own x 2 pi)
      const yc = (LO[s] + HI[s]) * 0.5, side = OUT[s] * size + yc * hv * HW[2], an = own * 6.2832;
      const cx = tx + Math.cos(an) * side, cz = tz + Math.sin(an) * side;
      if (sx === sx && (sx - cx) * (sx - cx) + (sz - cz) * (sz - cz) < cr * cr) continue;
      // nearest the way comes to the crown's middle, and to the trunk, seen from above
      const tc = l2 > 1e-9 ? Math.max(0, Math.min(1, ((cx - x0) * wx + (cz - z0) * wz) / l2)) : 1;
      const ax = x0 + wx * tc - cx, az = z0 + wz * tc - cz, tr = R[s] * size * HW[1] + r / 2;
      const tt = l2 > 1e-9 ? Math.max(0, Math.min(1, ((tx - x0) * wx + (tz - z0) * wz) / l2)) : 1;
      const bx = x0 + wx * tt - tx, bz = z0 + wz * tt - tz;
      const inCrown = ax * ax + az * az < cr * cr, inTrunk = bx * bx + bz * bz < tr * tr;
      if (!inCrown && !inTrunk) continue;
      const g = this.map.solidAt(tx, tz);
      if (inCrown && tc < best) {
        const lo = g + LO[s] * hv, hi = g + HI[s] * hv, mid = (lo + hi) * 0.5, hh = (hi - lo) * 0.5 + r / 3, dy = y0 + (y1 - y0) * tc - mid;
        if ((ax * ax + az * az) / (cr * cr) + dy * dy / (hh * hh) < 1) { best = tc; this.hit.i = i; }
      }
      if (inTrunk && tt < best) { const y = y0 + (y1 - y0) * tt; if (y >= g - 0.5 && y <= g + POST[s] * hv) { best = tt; this.hit.i = i; } }
    }
    if (best > 1) return -1;
    this.hit.x = x0 + wx * best; this.hit.y = y0 + (y1 - y0) * best; this.hit.z = z0 + wz * best;
    return best;
  }
}
