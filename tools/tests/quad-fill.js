// How many pixels the forest's quads ask the GPU to shade in one frame: the trees from afar (one card each) and the
// trees' shadows. Both are drawn as one quad a tree with a fragment shader that discards or blends, so no early
// depth test thins them among themselves: what they cost is the pixels their quads cover, however little of each
// shows. Worked out here on the CPU from the very runs the frame drew (Plants._farRuns, _shadowRuns) and the trees'
// own places, with the shaders' arithmetic (plants.js TREE_FAR and TREE_SHADOWS: the size on screen at which a tree
// is a card, the card's square round its baked sphere, the shadow's box on the ground), so the counts are the
// phone's too at the same levels and picture size. An estimate, not a census: marks of fire, felling and cuts are
// taken as none, a palm's height variation as the shader's, the land hides nothing (so "covered" is the most the
// depth test can leave; the test against the land and the trunks only takes away), and for the shadows the roof's
// own shade (`leafy`, read from a texture in the shader) is stood in for by the map's canopy cover.
//   node tools/phys.cjs tools/tests/quad-fill.js --port P --url "?place=jungle&nogov&nostream&res=0&levels=plants:3,far:3,clouds:3,simulation:2,particles:0" --out x.png --w 1162 --h 644
// (?levels= as frame-census.js; ?sets=costs,costs-up the Costs run's two standpoints; ?box=0.42 the share of a
// card's square that a tighter quad would keep, to see what it would save)
const prm = new URLSearchParams(location.search);
const sets = (prm.get('sets') || 'costs,costs-up').split(',');
const BOX = +(prm.get('box') || 1);
const E = g.engine, dev = E.device, M = g.map, P = E.plants, out = {};
g.pause(true); await h.run(10);
const levels = {};
for (const part of (prm.get('levels') || '').split(',').filter(Boolean)) { const [k, v] = part.split(':'); g.governor.force(k, +v); levels[k] = +v; }
// (the trees' let-go and the groves' reach glide to a new level over a second, plants.js glide(): here they are
// set at once, or the count is of a frame the phone never holds)
const settle = () => { if (E.plants) { E.plants.letGo = 0; E.plants.groveR = 0; } };
if (prm.get('levels')) settle();
if (prm.get('levels')) { out.levels = { asked: levels, treeLetGo: E.treeLetGo, plantReach: E.plantReach }; await h.run(4); }
const COSTS = { prairie: { at: [1560, 1536], yaw: 0.785, pitch: 0.08, to: [2100, 1536] }, snow: { at: [1392, 1716], yaw: 0.72, pitch: 0.04, to: [1800, 1150] },
  desert: { at: [734, 2236], yaw: 0.82, pitch: 0.16, to: [1536, 1536] }, jungle: { at: [1717, 2002], yaw: 1.8, pitch: 0.04, to: [1536, 1536] } };
// (plants.js: TREE_TALL in SHADOW_SP's order; the baked spheres by species, none for fern and banana; TREE_SHADOWS' SP)
const TALL = [10, 11, 7, 15, 29, 5, 4, 19, 13, 13, 14, 15, 9, 12];
const SPH = [[0.833, 6.330, -0.176, 6.916], [0.113, 5.753, -0.307, 6.591], [0.166, 3.240, 0.032, 5.891], [-0.324, 7.917, -0.201, 8.810], [0.937, 16.071, -0.526, 19.417], null, null,
  [-0.198, 9.878, -0.106, 10.363], [0.154, 6.524, 0.001, 6.844], [0.135, 7.024, -0.447, 7.598], [0.253, 6.650, -0.193, 8.964], [0.291, 7.200, -0.141, 7.541], [3.393, 5.060, -0.167, 6.587], [0.515, 7.042, -0.190, 7.673]];
const SP = [[9.6, 0.22, 7.6, 11.2], [4.6, 4.2, 14.0, 0.62], [1.2, 0.18, 1.1, 11.4], [2.7, 0.12, 0.0, 0.88], [4.7, 0.17, 4.4, 6.4], [4.6, 4.3, 0.0, 0.76], [8.2, 0.32, 8.8, 15.2], [5.4, 4.6, 0.0, 0.88],
  [23.0, 0.52, 24.4, 30.2], [9.8, 8.8, 0.0, 0.84], [3.4, 0.10, 3.1, 4.5], [2.7, 2.5, 9.0, 0.60], [2.4, 0.12, 2.3, 4.3], [2.4, 2.1, 8.0, 0.66], [7.6, 0.48, 7.4, 19.6], [3.8, 0.22, 0.0, 0.88],
  [2.2, 0.15, 2.0, 13.0], [2.0, 0.12, 0.0, 0.80], [6.2, 0.16, 6.2, 13.4], [3.2, 2.5, 0.0, 0.72], [5.2, 0.36, 6.2, 13.8], [5.2, 4.4, 0.0, 0.86], [5.4, 0.30, 5.2, 15.2], [3.2, 1.6, 0.0, 0.84],
  [7.2, 0.20, 5.6, 9.2], [4.4, 4.0, 14.0, 0.60], [10.8, 0.20, 8.8, 12.6], [5.0, 4.5, 14.0, 0.64]];
const fr = x => { const f = Math.fround(x); return f - Math.floor(f); }, mix = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const canopy = (x, z) => M.inside(x, z) ? M._bilinear(M.soil, x, z, 4, 3) : 0;
// the area of a polygon (clip space corners) inside the picture, in pixels: clipped against w > 0 and the four sides
function areaPx(pts, W, H) {
  let poly = pts;
  for (const pl of [[0, 0, 0, 1, -1e-4], [1, 0, 0, 1, 0], [-1, 0, 0, 1, 0], [0, 1, 0, 1, 0], [0, -1, 0, 1, 0]]) {
    const d = p => pl[0] * p[0] + pl[1] * p[1] + pl[3] * p[3] + pl[4], nx = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], da = d(a), db = d(b);
      if (da >= 0) nx.push(a);
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); nx.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0, a[3] + (b[3] - a[3]) * t]); }
    }
    poly = nx; if (poly.length < 3) return 0;
  }
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += (a[0] / a[3]) * (b[1] / b[3]) - (b[0] / b[3]) * (a[1] / a[3]); }
  return Math.abs(s) * 0.5 * (W / 2) * (H / 2);
}
async function fill(name, x, z, yaw, pitch, dist, up = 0) {
  h.look(x, z, yaw, pitch, dist);
  if (up) { g.player.y = M.solidAt(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => M.solidAt(a, b)); }
  await h.run(3); g.pause(false); await h.show(2); g.pause(true);
  g.scene.dt = 1 / 30; if (g.folk) g.folk.fill(E.folk, g.camera); E.frame(g.scene); await dev.queue.onSubmittedWorkDone();
  const u = E.frameUBO.data, vp = u.subarray(0, 16), W = u[60], H = u[61], rad = u[75], letGo = Math.max(u[87], 1), cam = [u[32], u[33], u[34]], sd = [u[36], u[37], u[38]];
  const clip = (px, py, pz) => [vp[0] * px + vp[4] * py + vp[8] * pz + vp[12], vp[1] * px + vp[5] * py + vp[9] * pz + vp[13], 0, vp[3] * px + vp[7] * py + vp[11] * pz + vp[15]];
  const data = P._pl.data, lo = P._farLo, hi = P._farHi;
  // ---- the trees from afar
  const far = { runs: P._nFarRuns, sent: 0, cards: 0, inView: 0, squarePx: 0, coveredPx: 0, byPx: {}, tightPx: 0 };
  for (let r = 0; r < P._nFarRuns; r++) {
    const sp = P._farRuns[r * 3], first = P._farRuns[r * 3 + 1], n = P._farRuns[r * 3 + 2];
    for (let i = first; i < first + n; i++) {
      far.sent++;
      const bx = data[i * 4], bz = data[i * 4 + 1], size = data[i * 4 + 2], own = data[i * 4 + 3]; if (!(size > 0)) continue;
      const gy = M.solidAt(bx, bz), toCam = Math.hypot(bx - cam[0], gy - cam[1], bz - cam[2]);
      const pxSize = TALL[sp] * size / Math.max(toCam * rad * letGo, 1e-4);
      if (pxSize >= mix(lo, hi, fr(own * 17.17)) || pxSize < 1.4) continue;
      far.cards++;
      const fade = mix(0.55, 1, sst(1.4, 2.4, pxSize)), sph = SPH[sp];
      const palm = sp === 0 || sp === 12 || sp === 13, conf = sp === 1 || sp === 7 || sp === 8 || sp === 11;
      const hv = palm ? 0.84 + 0.34 * fr(own * 13.71) : conf ? 0.88 + 0.26 * fr(own * 13.71) : 0.84 + 0.36 * fr(own * 13.71);
      let C, R;
      if (sph) { const sc = size * fade * (0.5 + 0.5 * hv), a = own * 6.2832, ca = Math.cos(a), sa = Math.sin(a);
        C = [bx + ca * sph[0] * sc - sa * sph[2] * sc, gy + sph[1] * sc, bz + sa * sph[0] * sc + ca * sph[2] * sc]; R = sph[3] * sc; }
      else { C = [bx, gy + TALL[sp] * size * 0.5, bz]; R = TALL[sp] * size * 0.6; }
      // a square facing the eye, side 2R: its corners along the view's right and up at the card
      const D = [cam[0] - C[0], cam[1] - C[1], cam[2] - C[2]], dl = Math.hypot(...D); D[0] /= dl; D[1] /= dl; D[2] /= dl;
      let Rx = D[2] + 1e-4, Rz = -D[0]; const rl = Math.hypot(Rx, Rz); Rx /= rl; Rz /= rl;
      const U = [D[1] * Rz, D[2] * Rx - D[0] * Rz, -D[1] * Rx];
      const pts = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => clip(C[0] + Rx * a * R + U[0] * b * R, C[1] + U[1] * b * R, C[2] + Rz * a * R + U[2] * b * R));
      const sq = (2 * R / (dl * rad)) ** 2, cov = areaPx(pts, W, H);
      far.squarePx += sq; far.coveredPx += cov; if (cov > 0) far.inView++;
      const bin = pxSize < 4 ? 'under 4 px' : pxSize < 8 ? '4 to 8' : pxSize < 14 ? '8 to 14' : '14 and over'; const b = far.byPx[bin] ??= { cards: 0, coveredPx: 0 }; b.cards++; b.coveredPx += cov;
    }
  }
  far.tightPx = far.coveredPx * BOX;
  // ---- the trees' shadows
  const sh = { runs: P._nShadowRuns, sent: 0, shown: 0, inView: 0, coveredPx: 0, openShown: 0, openCoveredPx: 0, near100: { quads: 0, coveredPx: 0 } };
  const sunUp = sst(0.04, 0.22, sd[1]), hl = Math.hypot(sd[0], sd[2]), aw = hl > 1e-3 ? [-sd[0] / hl, -sd[2] / hl] : [1, 0], cot = Math.min(hl / Math.max(sd[1], 0.05), 2.6), side = [-aw[1], aw[0]];
  if (sunUp > 0) for (let r = 0; r < P._nShadowRuns; r++) {
    const sp = P._shadowRuns[r * 3], first = P._shadowRuns[r * 3 + 1], n = P._shadowRuns[r * 3 + 2];
    for (let i = first; i < first + n; i++) {
      sh.sent++;
      const bx = data[i * 4], bz = data[i * 4 + 1], size = data[i * 4 + 2], own = data[i * 4 + 3]; if (!(size > 0)) continue;
      const gy = M.solidAt(bx, bz), toCam = Math.hypot(bx - cam[0], gy - cam[1], bz - cam[2]);
      if (!(sst(1.4, 2.4, TALL[sp] * size / Math.max(toCam * rad * letGo, 1e-4)) > 0)) continue;
      sh.shown++;
      const A = SP[sp * 2], B = SP[sp * 2 + 1], palm = sp === 0 || sp === 12 || sp === 13, conf = sp === 1 || sp === 7 || sp === 8 || sp === 11;
      let hv = 1, lk = 0, pvx = 1, pvy = 1, pCx = 0, pCy = 1;
      if (!palm) { hv = conf ? 0.88 + 0.26 * fr(own * 13.71) : 0.84 + 0.36 * fr(own * 13.71); lk = (fr(own * 29.31) - 0.5) * (conf ? 0.06 : sp === 2 ? 0.30 : 0.16); }
      else { pvx = 0.84 + 0.34 * fr(own * 13.71); pvy = sp === 12 ? 0.78 + 0.44 * fr(own * 29.31) : 0.35 + 1.35 * fr(own * 29.31); [pCx, pCy] = sp === 12 ? [3.6, 7.2] : sp === 13 ? [0.75, 10.8] : [1.05, 9.6]; }
      const wv = 1 / Math.sqrt(hv), ys = size * hv, cw = size * wv, an = own * 6.2832, ax = [Math.cos(an), Math.sin(an)];
      const pal = (palm ? pCx / (pCy * pCy) : 0) * pvy, yT = A[0] * ys * pvx, y0 = A[2] * ys * pvx, y1 = A[3] * ys * pvx;
      const pt = (y, a) => { const k = y * hv * lk + pal * a * a * size; return [ax[0] * k + aw[0] * y * cot, ax[1] * k + aw[1] * y * cot]; };
      const T1 = pt(yT, A[0]), C0 = pt(y0, A[2]), C1 = pt(y1, A[3]), r0 = B[0] * cw, r1 = B[1] * cw, wt = A[1] * size * wv;
      const soft = 0.18 + 0.05 * (y0 + y1) * 0.5 * (1 + cot), rm = Math.max(r0, r1) + soft, dot = (p, q) => p[0] * q[0] + p[1] * q[1];
      const u0 = Math.min(Math.min(0, dot(T1, aw)) - wt, Math.min(dot(C0, aw), dot(C1, aw)) - rm) - soft, u1 = Math.max(Math.max(0, dot(T1, aw)) + wt, Math.max(dot(C0, aw), dot(C1, aw)) + rm) + soft;
      const v0 = Math.min(Math.min(0, dot(T1, side)) - wt, Math.min(dot(C0, side), dot(C1, side)) - rm) - soft, v1 = Math.max(Math.max(0, dot(T1, side)) + wt, Math.max(dot(C0, side), dot(C1, side)) + rm) + soft;
      const pts = [[u1, v0], [u0, v0], [u0, v1], [u1, v1]].map(([a, b]) => { const X = bx + aw[0] * a + side[0] * b, Z = bz + aw[1] * a + side[1] * b; return clip(X, M.solidAt(X, Z) + 0.06, Z); });
      const cov = areaPx(pts, W, H); sh.coveredPx += cov; if (cov > 0) sh.inView++;
      const mx = bx + (C0[0] + C1[0]) * 0.5, mz = bz + (C0[1] + C1[1]) * 0.5;
      if (canopy(mx, mz) < 0.5) { sh.openShown++; sh.openCoveredPx += cov; }
      if (toCam < 100) { sh.near100.quads++; sh.near100.coveredPx += cov; }
    }
  }
  const round = o => { for (const k in o) if (typeof o[k] === 'number') o[k] = Math.round(o[k]); else if (o[k] && typeof o[k] === 'object') round(o[k]); return o; };
  out[name] = { at: [Math.round(x), Math.round(z)], picture: [W, H], screens: +(1 / (W * H)).toExponential(3), canopyHere: +canopy(x, z).toFixed(2), sunHeight: +sd[1].toFixed(3), cot: +cot.toFixed(2),
    far: round(far), farScreens: +(far.coveredPx / (W * H)).toFixed(2), shadows: round(sh), shadowScreens: +(sh.coveredPx / (W * H)).toFixed(2), shadowScreensOpen: +(sh.openCoveredPx / (W * H)).toFixed(2) };
}
{ const c = COSTS[M.meta.id];
  if (c && sets.includes('costs')) await fill('costs', c.at[0], c.at[1], c.yaw, c.pitch, 6);
  if (c && sets.includes('costs-up')) await fill('costs-up', c.to[0], c.to[1], c.yaw, 0.1, 6, 300); }
return out;
