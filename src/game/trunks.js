// Trees as things in the way: their trunks stop the player and the camera's eye, their crowns and trunks stop a
// fireball. The places come from the map (map.plants: x, z, size, own number of each plant, in chunks of 96 m per
// kind); a cut tree has size 0 there (gpu/plants.js) and stands in nobody's way.
// Finding them: the chunk of each kind at each 96 m square is looked up once per place (and again when the window
// moves: map.plants is then new), and each square the game looks into is sorted once into cells of 8 m, the first
// time it is looked into, each cell with how far the trunks and the crowns standing in it reach out of it. A look
// reads only the cells whose trees can reach it: no work a frame over all the trees, and a giant's trunk or a kapok's
// crown is found however far it stands out of its cell. (Until the review of round 3 a look reached a fixed 1.5 m past
// its box for trunks and 11 m for crowns: a giant standing near the edge of its cell was found only once the player was
// well inside its trunk, popped out, lost again, and so on.)
// Sizes are read from the places as they stand at each look (no bigger than SIZE_MOST), so a cut tree is gone and a
// giant is big at once. A cell's reach counts each tree at least as big as a map grows any, so one growing back never
// outgrows it; one made bigger than that (a giant) raises it: gpu/plants.js calls grew as it writes the size.
// What happens to a tree only on the GPU is not read back here. What the powers do to trees that the game knows of is
// kept per cell instead (marks): the black hole tears trees out, as the simulation does from the hole's own numbers; a
// fireball's burning patch burns the crowns over it (their trunks are left a tenth as tall); bloom and rewind bring
// both back. A tree felled by a gather's pull or a crush, or burnt by a fire spreading on its own, still stands here.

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
// The biggest a tree stands: the biggest a map grows one (1.48: world/places), made a giant (3 times: gpu/plants.js
// G_MOST). And the biggest a map grows one, rounded up: what every tree counts as in its cell's reach at the least.
export const SIZE_MOST = 1.48 * 3;
const SIZE_NAT = 1.5;
const NAMES = Object.keys(TREES), NK = NAMES.length, THORN = NAMES.indexOf('thorn');
const R = new Float32Array(NK), POST = new Float32Array(NK), LO = new Float32Array(NK), HI = new Float32Array(NK), CR = new Float32Array(NK), OUT = new Float32Array(NK), KIND = new Uint8Array(NK);
// (how far each kind's trunk and crown reach from its foot at size 1, at the most its own height, girth and lean
// make them: see ownShape)
const TR1 = new Float32Array(NK), CR1 = new Float32Array(NK);
NAMES.forEach((n, s) => {
  const t = TREES[n]; R[s] = t.r; POST[s] = t.post; LO[s] = t.lo; HI[s] = t.hi; CR[s] = t.cr; OUT[s] = t.out; KIND[s] = t.palm ? 0 : t.conifer ? 1 : 2;
  const k = KIND[s], hv = k === 0 ? 1 : k === 1 ? 1.14 : 1.2, girth = k === 0 ? 1 : 1 / Math.sqrt(k === 1 ? 0.88 : 0.84), lean = k === 0 ? 0 : (s === THORN ? 0.30 : k === 1 ? 0.06 : 0.16) / 2;
  TR1[s] = t.r * girth; CR1[s] = t.out + (t.lo + t.hi) * 0.5 * hv * lean + t.cr * girth;
});
// the furthest any trunk and any crown reaches from its foot (m: a giant kapok's)
export const TRUNK_MOST = Math.max(...TR1) * SIZE_MOST, CROWN_MOST = Math.max(...CR1) * SIZE_MOST;
const CELL = 8, BOX_MOST = 144, NEAR = 4096, CIRC = 256;
// A body's move longer than this in a frame (m) is a leap (a doorway, a blink), not a way gone along: only where it
// lands is looked at. (Fast flight goes 15 m in a frame of a tenth of a second.)
export const SWEEP_MOST = 24;
// The marks: a tree the black hole has torn this far out is gone (it is drawn a hundredth of the way to the hole by
// then, and further on: gpu/plants.js); a cell burnt this far has its crowns burnt.
const GONE = 0.1, BURNT = 0.5;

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
    this._near = new Int32Array(NEAR);     // (a look's trees: place number x 32, + 16 where its crown is burnt, + kind)
    this._circ = new Float64Array(CIRC * 3);   // (pushOut's trunks near the way: x, z, how near the body's middle comes)
    this.push = new Float32Array(2);       // pushOut's answer
    this.hit = { x: 0, y: 0, z: 0, i: -1 };   // what wayHit met last
    // the marks, per cell of the window (gn across): how far the black hole has torn its trees out, how far its
    // crowns are burnt (0..1; null until anything is marked); the box of cells marked (x0, z0, x1, z1); fireballs'
    // patches burning now (x, z, r, s left)
    this._gn = 0; this._taken = null; this._burnt = null; this._mk = null; this._burns = [];
  }
  setMap(map) { this.map = map; this._pl = null; this.clearMarks(); }
  // the world as it was: nothing torn out or burnt (the game's Reset, a new place)
  clearMarks() { this._taken = this._burnt = this._mk = null; this._burns.length = 0; }
  // the places as they are now: looked up again when they are new (a new place, the window moved)
  _ready() {
    const m = this.map, pl = m && m.plants;
    if (!pl || !pl.data || !pl.kinds) return false;
    if (pl !== this._pl) {
      this._pl = pl; const ch = this._chunk = pl.chunk || 96, per = this._per = Math.ceil(m.size / ch);
      this._sub = Math.max(1, Math.round(ch / CELL)); this._cell = ch / this._sub;
      if (per * this._sub !== this._gn) { this._gn = per * this._sub; this.clearMarks(); }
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
  // one square's trees sorted into cells (once per place: null where none stand), each cell with how far its trunks
  // (tr) and its crowns (cr) reach out from their feet at the most, and the square's most of each (tm, cm)
  _tile(ti, tj) {
    const key = tj * this._per + ti, got = this._tiles[key]; if (got !== undefined) return got;
    const K = this._kinds, D = this._pl.data, S = this._sub, C = this._cell, x0 = ti * this._chunk, z0 = tj * this._chunk;
    let n = 0;
    for (const k of K) { const c = k.at[key]; if (c >= 0) n += k.chunks[c + 1]; }
    if (!n) return (this._tiles[key] = null);
    const start = new Int32Array(S * S + 1), list = new Int32Array(n), fill = new Int32Array(S * S), tr = new Float32Array(S * S), cr = new Float32Array(S * S);
    const cellOf = i => {
      const a = Math.min(S - 1, Math.max(0, Math.floor((D[i * 4] - x0) / C))), b = Math.min(S - 1, Math.max(0, Math.floor((D[i * 4 + 1] - z0) / C)));
      return b * S + a;
    };
    for (const k of K) { const c = k.at[key]; if (c < 0) continue; for (let i = k.chunks[c], e = i + k.chunks[c + 1]; i < e; i++) start[cellOf(i) + 1]++; }
    for (let c = 0; c < S * S; c++) { start[c + 1] += start[c]; fill[c] = start[c]; }
    for (const k of K) {
      const c0 = k.at[key]; if (c0 < 0) continue; const s = k.s;
      for (let i = k.chunks[c0], e = i + k.chunks[c0 + 1]; i < e; i++) {
        const c = cellOf(i), z = Math.max(SIZE_NAT, Math.min(SIZE_MOST, D[i * 4 + 2]));
        list[fill[c]++] = i * 32 + s;
        if (TR1[s] * z > tr[c]) tr[c] = TR1[s] * z;
        if (CR1[s] * z > cr[c]) cr[c] = CR1[s] * z;
      }
    }
    let tm = 0, cm = 0; for (let c = 0; c < S * S; c++) { if (tr[c] > tm) tm = tr[c]; if (cr[c] > cm) cm = cr[c]; }
    return (this._tiles[key] = { start, list, tr, cr, tm, cm });
  }
  // A tree made bigger than a map grows one (gpu/plants.js: a giant, as its size is written): its cell reaches as far
  // as it now stands out. (A square not sorted yet reads the size when it is.)
  grew(i, size) {
    if (!(size > SIZE_NAT) || !this._pl || (this.map && this.map.plants !== this._pl)) return;
    const D = this._pl.data, ch = this._chunk, per = this._per; if (!(i >= 0) || i * 4 + 3 >= D.length) return;
    const x = D[i * 4], z = D[i * 4 + 1], ti = Math.floor(x / ch), tj = Math.floor(z / ch);
    if (ti < 0 || tj < 0 || ti >= per || tj >= per) return;
    const T = this._tiles[tj * per + ti]; if (!T) return;
    const S = this._sub, C = this._cell, c = Math.min(S - 1, Math.max(0, Math.floor((z - tj * ch) / C))) * S + Math.min(S - 1, Math.max(0, Math.floor((x - ti * ch) / C)));
    for (let k = T.start[c], e = T.start[c + 1]; k < e; k++) {
      if ((T.list[k] >> 5) !== i) continue;
      const s = T.list[k] & 15, zz = Math.min(SIZE_MOST, size), a = TR1[s] * zz, b = CR1[s] * zz;
      if (a > T.tr[c]) T.tr[c] = a; if (b > T.cr[c]) T.cr[c] = b; if (a > T.tm) T.tm = a; if (b > T.cm) T.cm = b;
      return;
    }
  }
  // The trees standing in the cells whose trunks (or crowns) can reach into the box [x0, x1] x [z0, z1], into
  // this._near; how many (0 for a box too big to look through). Those the black hole has torn out are not there.
  _gather(x0, z0, x1, z1, crown) {
    if (!(x1 - x0 <= BOX_MOST && z1 - z0 <= BOX_MOST)) return 0;
    const C = this._cell, S = this._sub, ch = this._chunk, per = this._per, gn = this._gn, out = this._near, Tk = this._taken, Bu = this._burnt;
    const cap = crown ? CROWN_MOST : TRUNK_MOST;
    const ti0 = Math.max(0, Math.floor((x0 - cap) / ch)), ti1 = Math.min(per - 1, Math.floor((x1 + cap) / ch));
    const tj0 = Math.max(0, Math.floor((z0 - cap) / ch)), tj1 = Math.min(per - 1, Math.floor((z1 + cap) / ch));
    let n = 0;
    for (let tj = tj0; tj <= tj1; tj++) for (let ti = ti0; ti <= ti1; ti++) {
      const T = this._tile(ti, tj); if (!T) continue;
      const m = crown ? T.cm : T.tm, M = crown ? T.cr : T.tr, cx0 = ti * S, cz0 = tj * S;
      const ax = Math.max(cx0, Math.floor((x0 - m) / C)), bx = Math.min(cx0 + S - 1, Math.floor((x1 + m) / C));
      const az = Math.max(cz0, Math.floor((z0 - m) / C)), bz = Math.min(cz0 + S - 1, Math.floor((z1 + m) / C));
      for (let gz = az; gz <= bz; gz++) {
        const ez = Math.max(0, gz * C - z1, z0 - (gz + 1) * C);
        for (let gx = ax; gx <= bx; gx++) {
          const c = (gz - cz0) * S + (gx - cx0), e = T.start[c + 1]; let k = T.start[c]; if (k === e) continue;
          // (the box's way from the cell's square, against how far its trees reach out of it)
          const ex = Math.max(0, gx * C - x1, x0 - (gx + 1) * C), r = M[c];
          if (ex * ex + ez * ez > r * r) continue;
          const g = gz * gn + gx;
          if (Tk && Tk[g] >= GONE) continue;
          const b = Bu && Bu[g] >= BURNT ? 16 : 0;
          for (; k < e && n < NEAR; k++) out[n++] = T.list[k] | b;
        }
      }
    }
    return n;
  }

  // A body r m round standing at (x, z) from y up to y + tall, which this frame came there from (fx, fz) (default:
  // only where it stands): how far it must move to be out of every trunk it is in, or to stop where it first met one
  // on the way and slide along it from there (into this.push; true if any). Each trunk is a post from a little under
  // its foot to its `post` height (a burnt one, a tenth of that). The way is followed, not only where it ends: a step
  // longer than a trunk is round (a sprint at 10 fps, fast flight) used to land past its middle and be pushed out of
  // its far side, through it.
  pushOut(x, y, z, r, tall, fx = x, fz = z) {
    const P = this.push; P[0] = 0; P[1] = 0;
    if (!this._ready()) return false;
    let mx = x - fx, mz = z - fz, L = Math.hypot(mx, mz);
    if (!(L < SWEEP_MOST)) { fx = x; fz = z; mx = mz = 0; L = 0; }
    // (the slide after a meeting goes no further from the start than the way's own length)
    const n = this._gather(fx - L - r, fz - L - r, fx + L + r, fz + L + r, false), D = this._pl.data, near = this._near, Q = this._circ;
    let m = 0;
    for (let k = 0; k < n && m < CIRC; k++) {
      const i = near[k] >> 5, s = near[k] & 15, size = Math.min(SIZE_MOST, D[i * 4 + 2]); if (!(size > 0)) continue;
      const tx = D[i * 4], tz = D[i * 4 + 1];
      ownShape(s, D[i * 4 + 3]);
      const rr = R[s] * size * HW[1] + r;
      if (Math.abs(tx - fx) > L + rr || Math.abs(tz - fz) > L + rr) continue;
      const g = this.map.solidAt(tx, tz);
      if (y > g + POST[s] * size * HW[0] * (near[k] & 16 ? 0.1 : 1) || y + tall < g - 0.5) continue;
      Q[m * 3] = tx; Q[m * 3 + 1] = tz; Q[m * 3 + 2] = rr; m++;
    }
    if (!m) return false;
    // along the way: to where it first meets a trunk, then the rest of the way less what goes into it (a few times)
    let px = fx, pz = fz, rx = mx, rz = mz, hit = false;
    for (let it = 0; it < 4; it++) {
      const A = rx * rx + rz * rz; if (A < 1e-12) break;
      let best = 1, bj = -1;
      for (let j = 0; j < m; j++) {
        const dx = px - Q[j * 3], dz = pz - Q[j * 3 + 1], rr = Q[j * 3 + 2], B = dx * rx + dz * rz;
        if (B >= 0) continue;                        // (going away from it, or along it)
        const Cc = dx * dx + dz * dz - rr * rr;
        let t = 0;
        if (Cc > 0) { const q = B * B - A * Cc; if (q < 0) continue; t = (-B - Math.sqrt(q)) / A; }
        if (t < best) { best = t; bj = j; }
      }
      px += rx * best; pz += rz * best;
      if (bj < 0) break;
      hit = true;
      let nx = px - Q[bj * 3], nz = pz - Q[bj * 3 + 1]; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      // (a hair off the bark, so the slide starts outside it)
      if (nl < Q[bj * 3 + 2] + 1e-4) { const o = Q[bj * 3 + 2] + 1e-4 - nl; px += nx * o; pz += nz * o; }
      let ux = rx * (1 - best), uz = rz * (1 - best); const into = ux * nx + uz * nz;
      if (into < 0) { ux -= nx * into; uz -= nz * into; }
      rx = ux; rz = uz;
    }
    // and out of any it is in (it stood in one already: a giant grew round it)
    for (let j = 0; j < m; j++) {
      let dx = px - Q[j * 3], dz = pz - Q[j * 3 + 1]; const rr = Q[j * 3 + 2], d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      // (right at its middle: back the way it came, or along x)
      let d = Math.sqrt(d2); if (d < 1e-4) { if (L > 1e-6) { dx = -mx; dz = -mz; d = L; } else { dx = 1; dz = 0; d = 1; } }
      const o = rr - Math.min(d, rr); px += dx / d * o; pz += dz / d * o; hit = true;
    }
    P[0] = px - x; P[1] = pz - z;
    return hit;
  }

  // Whether a point at height y is within pad of a trunk's bark (the camera's eye: it is not left inside one).
  inBark(x, y, z, pad) {
    if (!this._ready()) return false;
    const n = this._gather(x - pad, z - pad, x + pad, z + pad, false), D = this._pl.data, near = this._near;
    for (let k = 0; k < n; k++) {
      const i = near[k] >> 5, s = near[k] & 15, size = Math.min(SIZE_MOST, D[i * 4 + 2]); if (!(size > 0)) continue;
      ownShape(s, D[i * 4 + 3]);
      const rr = R[s] * size * HW[1] + pad, dx = x - D[i * 4], dz = z - D[i * 4 + 1];
      if (dx * dx + dz * dz >= rr * rr) continue;
      const g = this.map.solidAt(D[i * 4], D[i * 4 + 1]);
      if (y >= g - 0.5 && y <= g + POST[s] * size * HW[0] * (near[k] & 16 ? 0.1 : 1)) return true;
    }
    return false;
  }

  // How far a line from (ox, oy, oz) along the unit way (dx, dy, dz) goes, up to len, before it comes within pad of a
  // trunk's bark (a line that starts that near to one is let pass it: it is already there).
  lineFree(ox, oy, oz, dx, dy, dz, len, pad) {
    if (!this._ready()) return len;
    const ex = ox + dx * len, ez = oz + dz * len, A = dx * dx + dz * dz;
    if (A < 1e-6) return len;
    const n = this._gather(Math.min(ox, ex) - pad, Math.min(oz, ez) - pad, Math.max(ox, ex) + pad, Math.max(oz, ez) + pad, false), D = this._pl.data, near = this._near;
    let best = len;
    for (let k = 0; k < n; k++) {
      const i = near[k] >> 5, s = near[k] & 15, size = Math.min(SIZE_MOST, D[i * 4 + 2]); if (!(size > 0)) continue;
      ownShape(s, D[i * 4 + 3]);
      const rr = R[s] * size * HW[1] + pad, px = ox - D[i * 4], pz = oz - D[i * 4 + 1];
      const B = px * dx + pz * dz, C = px * px + pz * pz - rr * rr; if (C <= 0) continue;
      const Q = B * B - A * C; if (Q < 0) continue;
      const t = (-B - Math.sqrt(Q)) / A; if (t < 0 || t >= best) continue;
      const y = oy + dy * t, g = this.map.solidAt(D[i * 4], D[i * 4 + 1]);
      if (y < g - 0.5 || y > g + POST[s] * size * HW[0] * (near[k] & 16 ? 0.1 : 1)) continue;
      best = t;
    }
    return best;
  }

  // A ball r m round going from (x0, y0, z0) to (x1, y1, z1) this frame: how far along that way (0..1) it first comes
  // into a tree, its crown (a round crown from its bottom to its top, its middle where the tree's lean and the palm's
  // curve put it, met once the ball is a third of its radius into it) or its trunk; -1 if none. A tree whose crown
  // stands over (sx, sz) is let be (the one the ball was thrown from under: it does not burst in the thrower's face).
  // A burnt one has no crown, and a tenth of its trunk. Where it met is in this.hit.
  wayHit(x0, y0, z0, x1, y1, z1, r, sx = NaN, sz = NaN) {
    if (!this._ready()) return -1;
    const n = this._gather(Math.min(x0, x1) - r, Math.min(z0, z1) - r, Math.max(x0, x1) + r, Math.max(z0, z1) + r, true);
    const D = this._pl.data, near = this._near, wx = x1 - x0, wz = z1 - z0, l2 = wx * wx + wz * wz;
    let best = 2;
    for (let k = 0; k < n; k++) {
      const i = near[k] >> 5, s = near[k] & 15, size = Math.min(SIZE_MOST, D[i * 4 + 2]); if (!(size > 0)) continue;
      const own = D[i * 4 + 3], burnt = (near[k] & 16) !== 0; ownShape(s, own);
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
      const inCrown = !burnt && ax * ax + az * az < cr * cr, inTrunk = bx * bx + bz * bz < tr * tr;
      if (!inCrown && !inTrunk) continue;
      const g = this.map.solidAt(tx, tz);
      if (inCrown && tc < best) {
        const lo = g + LO[s] * hv, hi = g + HI[s] * hv, mid = (lo + hi) * 0.5, hh = (hi - lo) * 0.5 + r / 3, dy = y0 + (y1 - y0) * tc - mid;
        if ((ax * ax + az * az) / (cr * cr) + dy * dy / (hh * hh) < 1) { best = tc; this.hit.i = i; }
      }
      if (inTrunk && tt < best) { const y = y0 + (y1 - y0) * tt; if (y >= g - 0.5 && y <= g + POST[s] * hv * (burnt ? 0.1 : 1)) { best = tt; this.hit.i = i; } }
    }
    if (best > 1) return -1;
    this.hit.x = x0 + wx * best; this.hit.y = y0 + (y1 - y0) * best; this.hit.z = z0 + wz * best;
    return best;
  }

  // ---- the marks: what the powers did to the trees, as far as the game knows it
  _marks() {
    if (!this._taken) { const n = this._gn * this._gn; this._taken = new Float32Array(n); this._burnt = new Float32Array(n); this._mk = [this._gn, this._gn, -1, -1]; }
    return this._taken;
  }
  _markBox(a, b, c, d) { const m = this._mk; if (a < m[0]) m[0] = a; if (b < m[1]) m[1] = b; if (c > m[2]) m[2] = c; if (d > m[3]) m[3] = d; }
  // A frame of the powers (game/powers.js Powers, after its update; dt s): the black hole tears out what grows in its
  // reach, a fireball's patch that has burnt out has burnt the crowns over it, bloom and rewind bring both back. (The
  // hole reaches 320 m, some 6000 cells: a quarter of its rows are done a frame, each with four frames' worth; of
  // bloom's and rewind's, an eighth.)
  step(dt, P) {
    if (!P || !(dt > 0) || !this._ready()) return;
    const tick = this._tick = ((this._tick | 0) + 1) & 7, h = P.hole;
    if (h && h.on && h.pull > 0) { const sc = P.timeAt ? P.timeAt(h.x, h.z).scale : 1; if (sc > 0) this.tear(h.x, h.z, h.reach, h.pull * sc * dt, 4, tick & 3); }
    const L = this._burns;
    for (let k = L.length - 1; k >= 0; k--) { const b = L[k]; b.t -= dt; if (b.t <= 0) { this._burn(b.x, b.z, b.r); L.splice(k, 1); } }
    if (this._taken && P.b) this._regrow(dt, P.b, 8, tick);
  }
  // The black hole at (x, z), reaching R m, pulling for k (its pull times the seconds): what grows within its reach is
  // torn out by 1.1 k (1 - d / R)^2.5, as the simulation tears it (gpu/wgsl/sim.js, holeRip and the ground stage).
  // (Only the rows of cells every `every`, from `phase`, each by `every` times as much.)
  tear(x, z, R, k, every = 1, phase = 0) {
    if (!(k > 0) || !this._ready()) return;
    const T = this._marks(), C = this._cell, gn = this._gn; R = Math.max(R, 1);
    const ax = Math.max(0, Math.floor((x - R) / C)), bx = Math.min(gn - 1, Math.floor((x + R) / C)), az = Math.max(0, Math.floor((z - R) / C)), bz = Math.min(gn - 1, Math.floor((z + R) / C));
    if (ax > bx || az > bz) return;
    this._markBox(ax, az, bx, bz);
    const f = 1.1 * k * every, iR = 1 / R;
    for (let gz = az + ((phase - az) % every + every) % every; gz <= bz; gz += every) {
      const dz = (gz + 0.5) * C - z, row = gz * gn;
      for (let gx = ax; gx <= bx; gx++) {
        const g = row + gx; if (T[g] >= 1) continue;
        const dx = (gx + 0.5) * C - x, t = 1 - Math.sqrt(dx * dx + dz * dz) * iR; if (t <= 0) continue;
        T[g] = Math.min(1, T[g] + f * t * t * Math.sqrt(t));
      }
    }
  }
  // A fireball's burning patch laid at (x, z), r m round (game/powers.js _burst): the crowns over it are burnt once it
  // has burnt for `after` s.
  burnt(x, z, r, after = 0) { if (after > 0) this._burns.push({ x, z, r, t: after }); else this._burn(x, z, r); }
  _burn(x, z, r) {
    if (!this._ready()) return;
    const B = (this._marks(), this._burnt), C = this._cell, gn = this._gn;
    const ax = Math.max(0, Math.floor((x - r) / C)), bx = Math.min(gn - 1, Math.floor((x + r) / C)), az = Math.max(0, Math.floor((z - r) / C)), bz = Math.min(gn - 1, Math.floor((z + r) / C));
    if (ax > bx || az > bz) return;
    this._markBox(ax, az, bx, bz);
    const ix = Math.floor(x / C), iz = Math.floor(z / C);
    for (let gz = az; gz <= bz; gz++) for (let gx = ax; gx <= bx; gx++) {
      const dx = (gx + 0.5) * C - x, dz = (gz + 0.5) * C - z;
      if (dx * dx + dz * dz <= r * r || (gx === ix && gz === iz)) B[gz * gn + gx] = 1;
    }
  }
  // Bloom and rewind bring torn-out and burnt trees back, as the simulation does (its ground stage: bloom stands torn
  // trees up at 0.48 its strength a second and grows burnt crowns back at 1.6; rewind both at 1.2). (b: the powers'
  // brushes, 12 numbers each: x, z, radius, kind, ..., strength at 6, mode at 7)
  _regrow(dt, b, every = 1, phase = 0) {
    const m = this._mk; if (!m || m[2] < m[0]) return;
    const C = this._cell, gn = this._gn, T = this._taken, B = this._burnt; dt *= every;
    for (let o = 0; o + 11 < b.length && o < 96; o += 12) {
      const s = b[o + 6]; if (!(s > 0)) continue;
      let ta, bu;
      if (b[o + 3] === 9) { ta = 0.48; bu = 1.6; } else if (b[o + 3] === 16 && Math.round(b[o + 7]) === 2) { ta = 1.2; bu = 1.2; } else continue;
      const x = b[o], z = b[o + 1], r = Math.max(b[o + 2], 0.01), r2 = r * r, ir = 2 / r, sg = ta < 1 ? Math.min(1, s) : s, kt = dt * ta * sg, kb = dt * bu * sg;
      const ax = Math.max(m[0], Math.floor((x - r) / C)), bx = Math.min(m[2], Math.floor((x + r) / C)), az = Math.max(m[1], Math.floor((z - r) / C)), bz = Math.min(m[3], Math.floor((z + r) / C));
      for (let gz = az + ((phase - az) % every + every) % every; gz <= bz; gz += every) {
        const dz = (gz + 0.5) * C - z, row = gz * gn;
        for (let gx = ax; gx <= bx; gx++) {
          const g = row + gx, t0 = T[g], b0 = B[g]; if (t0 <= 0 && b0 <= 0) continue;
          const dx = (gx + 0.5) * C - x, d2 = dx * dx + dz * dz; if (d2 >= r2) continue;
          // (as strong as the brush in its inner half, easing to nothing at its rim)
          let w = 1; if (d2 > 0.25 * r2) { const u = Math.sqrt(d2) * ir - 1; w = 1 - u * u * (3 - 2 * u); }
          const a = t0 * (1 - Math.min(1, kt * w)), c = b0 * (1 - Math.min(1, kb * w));
          T[g] = a < 1e-3 ? 0 : a; B[g] = c < 1e-3 ? 0 : c;
        }
      }
    }
  }
  // The window moved through the world by (dx, dz) m (whole cells): the marks move with it.
  shift(dx, dz) {
    for (const b of this._burns) { b.x -= dx; b.z -= dz; }
    if (!this._taken) return;
    const sx = Math.round(dx / this._cell), sz = Math.round(dz / this._cell), n = this._gn;
    if (!sx && !sz) return;
    for (const A of [this._taken, this._burnt]) {
      const old = A.slice(); A.fill(0);
      for (let gz = 0; gz < n; gz++) {
        const oz = gz + sz; if (oz < 0 || oz >= n) continue;
        const lo = Math.max(0, -sx), hi = Math.min(n, n - sx); if (lo >= hi) continue;
        A.set(old.subarray(oz * n + lo + sx, oz * n + hi + sx), gz * n + lo);
      }
    }
    const m = this._mk; m[0] = Math.max(0, m[0] - sx); m[1] = Math.max(0, m[1] - sz); m[2] = Math.min(n - 1, m[2] - sx); m[3] = Math.min(n - 1, m[3] - sz);
  }
}
