// Do the clouds hide what stands under them, seen from over them? (The owner on build 1115: "houses & trees below a
// cloud remain visible through the cloud".) The eye is put H m over the land, looking down at the home village, the
// clouds' history is read back (how much each pixel hides, where its cloud starts and how deep its mass lies) and held
// against the land's own distance along each pixel's ray, worked out here from the map. Once at a reference of many
// steps, once at the phone's 8, both settled on the still view; then (nf > 0) the same view reached while flying and
// turning, read on its last frame and held against a reference settled there.
//   node tools/phys.cjs tools/tests/cloud-occlusion.js --w 1204 --h 540 --out /tmp/occ.png \
//     --url "?place=prairie&nogov&cloudcover=0.25&H=350&pitch=1.1&ref=96&cl_nblen=8&mv=3&turn=0.004&nf=24&pics"
// In the page's address: H (m over the land), pitch, yaw, at=x,z; steps (8) and ref (64) the two step counts, far (3)
// and farref (24) the far sky's
// (cl_nblen=8 with a ref over 14: the march lays no more steps than one every cl_nblen m otherwise); frames (the frames
// a still view is given, 24; not `settle`, which is the game's own and makes its start take minutes on the rig); mv (m a frame), turn (rad a frame) and nf (frames) for the moving part; pics for pictures.
// (storm=d: a storm 300 m wide d m behind the eye, or -d m before it, held while the pictures are drawn.) The reference is marched
// without the body's column map (engine.cloudRefNoCol), so that it does not share the test's own way of laying steps.
// (With a storm in the picture the two pictures' COLOURS differ under it: the reference is drawn first, before the
// engine counts heavy cloud near the window (R.hv.x, CloudSeeds.heavyNear), so its heaps under the storm are fair white
// where the still view's, drawn later, are a storm's dark slate. The game's own look is the still view's. The numbers,
// what hides and where a cloud starts, are not touched by it.)
// The march and the history as they were until build 1116, to compare:
//   &cl_kgdown=0.7&cl_over=0&cl_farpre=0&cl_dfix=0&cl_eye0=0.1&cl_eye1=0.6&cl_topdown=0&cl_colmap=0&cl_overcap=0
// What it returns, for still and moving (of the pixels where the reference finds cloud hiding nine tenths, wholly in
// front of the land's trees: densePx): meanA, the share the test's clouds hide there on the whole; treeShows10pc and
// groundShows10pc, the percent of those pixels where a tree's crown or the land still shows by a tenth or more through
// the readers' own sums (cloudsBetween and cloudCrisp of wgsl/common.js, mirrored in hidden() below: keep in step);
// ...50pc the same for a half; meanTreeShow, the mean percent of a tree showing; startErrM, where the test's cloud
// starts against the reference's (m; 5th, 50th and 95th percentile); startsLatePc, the pixels whose cloud starts over
// 60 m behind the middle of the reference's mass, and startsEarlyPc, over 100 m before its start.
// On the rig at 802 x 360 (8 steps, still; meanA and the dense pixels where a tree shows a tenth or more), the old
// knobs against build 1123: prairie H=350 pitch 1.1, 0.65 and 43% against 0.99 and 0%; prairie H=500 pitch 0.6, 0.50
// and 59% against 0.97 and 0.7% (these two against a reference that used the column map too); snow H=700 pitch 0.6,
// against the reference without the map, 0.68 and 33% (the column map off) against 0.88 and 7.7%. See NOTES.md.
const prm = new URLSearchParams(location.search);
const E = g.engine, dev = E.device, F = g.folk, out = {};
const num = (k, d) => prm.has(k) ? +prm.get(k) : d;
g.pause(true); await h.run(40);
E.parts.figure = false;
const [sx, sz] = g.map.meta.start;
const [ox, oz] = F ? F.origin : [0, 0];
const home = F && F.villages.find(v => v.home);
let tx = home ? home.x - ox : sx, tz = home ? home.z - oz : sz;
if (prm.has('at')) [tx, tz] = prm.get('at').split(',').map(Number);
const yaw = num('yaw', g.map.meta.startYaw || 0), H = num('H', 350), pitch = num('pitch', 0.8);
// (?storm=d: a storm 300 m wide at full strength d m BEHIND the eye, out of the picture, as the storm power lists
// them (see cloud-storm-far.js), put again before every frame drawn. While one is alive anywhere on the map the band
// the march steps through is the whole volume; beyond about 6.5 km it gathers no cloud near the eye: engine.js
// cloudTopDown)
const STORM = num('storm', 0), sList = g.world.sky.storms;
const putStorm = () => { if (!STORM || !sList) return; sList.fill(0); sList[0] = g.camera.x - Math.sin(yaw) * STORM; sList[1] = g.camera.z + Math.cos(yaw) * STORM; sList[2] = 300; sList[3] = 1; sList[4] = 1; sList[6] = 1; sList[7] = 100; sList[10] = 1; };
const half = x => { const s = x >> 15, ex = (x >> 10) & 31, m = x & 1023; return (s ? -1 : 1) * (ex === 0 ? m / 1024 * 2 ** -14 : ex === 31 ? 0 : (1 + m / 1024) * 2 ** (ex - 15)); };
const place = async (x, z, Hh, yw, p, settle = 24) => {
  h.look(x, z, yw, p, 24);
  g.player.y = g.map.solidAt(x, z) + Hh; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera._flying = true; g.camera._level = 0; g.camera.pitch = p; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  if (settle) await h.run(settle);
};
const draw = async n => { g.scene.dt = 1 / 30; for (let i = 0; i < n; i++) { putStorm(); if (F) F.fill(E.folk, g.camera); E.frame(g.scene); await dev.queue.onSubmittedWorkDone(); } await new Promise(r => setTimeout(r, 120)); };
const readHist = async () => {
  const t = E.cloudHist[1 - E.cloudCur], W = E.histW, Hh = E.histH, u = E.frameUBO.data;
  const hw = Math.max(1, Math.min(W, Math.round(u[384] * W))), hh = Math.max(1, Math.min(Hh, Math.round(u[385] * Hh)));
  const bpr = Math.ceil(hw * 8 / 256) * 256;
  const bufs = [0, 1].map(() => dev.createBuffer({ size: bpr * hh, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }));
  const enc = dev.createCommandEncoder();
  for (let l = 0; l < 2; l++) enc.copyTextureToBuffer({ texture: t, origin: [0, 0, l] }, { buffer: bufs[l], bytesPerRow: bpr }, [hw, hh, 1]);
  dev.queue.submit([enc.finish()]);
  await Promise.all(bufs.map(b => b.mapAsync(GPUMapMode.READ)));
  const a = new Uint16Array(bufs[0].getMappedRange().slice(0)), d = new Uint16Array(bufs[1].getMappedRange().slice(0));
  for (const b of bufs) { b.unmap(); b.destroy(); }
  const n = hw * hh, A = new Float32Array(n), d0 = new Float32Array(n), dm = new Float32Array(n), dyn = new Float32Array(n), cnt = new Float32Array(n), lum = new Float32Array(n);
  for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < hw; x++, i++) {
    const o = y * bpr / 2 + x * 4;
    const al = 1 - half(a[o + 3]); A[i] = al;
    lum[i] = 0.3 * half(a[o]) + 0.59 * half(a[o + 1]) + 0.11 * half(a[o + 2]);
    d0[i] = al > 0.003 ? half(d[o]) / al * 1000 : 1e9; dm[i] = al > 0.003 ? Math.max(half(d[o + 1]) / al * 1000, d0[i]) : 1e9;
    dyn[i] = half(d[o + 2]); cnt[i] = half(d[o + 3]);
  }
  return { hw, hh, A, d0, dm, dyn, cnt, lum };
};
// the land's distance along each history pixel's ray (m; 1e9: none within 14 km, or not asked for: only the pixels
// where the reference holds cloud, need[i] > 0.5, the walk over the map is slow), and the ray's fall (rd.y)
const groundMap = (hw, hh, need) => {
  const u = E.frameUBO.data, inv = u.subarray(16, 32), cx = u[32], cy = u[33], cz = u[34];
  const G = new Float32Array(hw * hh), RY = new Float32Array(hw * hh);
  const mul = (x, y, zc) => { const X = inv[0] * x + inv[4] * y + inv[8] * zc + inv[12], Y = inv[1] * x + inv[5] * y + inv[9] * zc + inv[13], Z = inv[2] * x + inv[6] * y + inv[10] * zc + inv[14], W = inv[3] * x + inv[7] * y + inv[11] * zc + inv[15]; return [X / W, Y / W, Z / W]; };
  const size = g.map.size;
  for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < hw; x++, i++) {
    const nx = (x + 0.5) / hw * 2 - 1, ny = 1 - (y + 0.5) / hh * 2;
    const a = mul(nx, ny, 1), b = mul(nx, ny, 0.25);
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    RY[i] = dy; G[i] = 1e9;
    if (dy >= -0.01 || !(need[i] > 0.5)) continue;
    let t = 0, prev = 0, hit = false;
    for (let k = 0; k < 900; k++) {
      const px = cx + dx * t, pz = cz + dz * t, py = cy + dy * t;
      // (outside the map: no land to hit there, but the ray may come over it further on; the desert's eye can stand
      // outside it)
      if (px < 0 || pz < 0 || px > size || pz > size) { prev = t; t += 20; if (t > 14000) break; continue; }
      const gy = g.map.solidAt(px, pz);
      if (py <= gy) { hit = true; break; }
      prev = t; t += Math.max(4, (py - gy) * 0.5);
      if (t > 14000) break;
    }
    if (hit) { let lo = prev, hi = t; for (let k = 0; k < 10; k++) { const m = 0.5 * (lo + hi); if (cy + dy * m <= g.map.solidAt(cx + dx * m, cz + dz * m)) hi = m; else lo = m; } G[i] = hi; }
  }
  return { G, RY, eye: [cx, cy, cz] };
};
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// what the readers make of a history pixel for a point dist m off (cloudsBetween + cloudCrisp, common.js): how much is hidden
const FORM = prm.get('form') || 'cur';
const hidden = (hst, i, dist, lodw) => {
  const A = hst.A[i]; if (A < 0.003) return 0;
  const d0 = hst.d0[i], d1 = hst.dm[i];
  const settled = sst(6, 14, hst.cnt[i]) * (1 - sst(0.05, 0.4, hst.dyn[i])) * (1 - sst(3, 10, lodw));
  const k = (1 - sst(4000, 9000, d0)) * settled;
  const solid = sst(0.44, 0.78, A);
  const A2 = Math.max(A + (sst(0, 0.72, A) - A) * k, solid);
  const span = Math.min(Math.max(1.15 * (d1 - d0), 24), 140);
  const f = Math.min(1, Math.max(0, (dist - d0) / span));
  return A2 * f;
};
const overlay = async (name, hst, fn) => {
  const c = document.createElement('canvas'); c.width = hst.hw; c.height = hst.hh;
  c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:99999;image-rendering:pixelated';
  const ctx = c.getContext('2d'), im = ctx.createImageData(hst.hw, hst.hh);
  for (let i = 0; i < hst.hw * hst.hh; i++) { const [r, gg, b] = fn(i); im.data[i * 4] = r * 255; im.data[i * 4 + 1] = gg * 255; im.data[i * 4 + 2] = b * 255; im.data[i * 4 + 3] = 255; }
  ctx.putImageData(im, 0, 0); document.body.appendChild(c);
  await new Promise(r => setTimeout(r, 80)); await window.__shot(name); c.remove();
};
const TREE = 22;       // a tree's crown over the land, m
// compare a history (test) with the reference (ref, many steps, settled) over the pixels whose ray meets the land
const compare = (test, ref, gm, lodw) => {
  const n = test.hw * test.hh, s = { px: 0, dense: 0, denseA: 0, leakG: 0, leakT: 0, leakG50: 0, leakT50: 0, worstT: 0, far0: 0, sumLeakT: 0, dn: 0, dErr: [], late: 0, early: 0 };
  for (let i = 0; i < n; i++) {
    const G = gm.G[i]; if (G > 1e8) continue;
    s.px++;
    // (the reference: cloud that hides nine tenths, standing wholly in front of the land's trees)
    const Gt = G - Math.min(TREE / Math.max(-gm.RY[i], 0.05), 0.5 * G);
    if (!(ref.A[i] > 0.9 && ref.dm[i] < Gt - 30)) continue;
    s.dense++; s.denseA += test.A[i];
    const hg = hidden(test, i, G, lodw), ht = hidden(test, i, Gt, lodw);
    if (hg < 0.9) s.leakG++; if (ht < 0.9) s.leakT++;
    if (hg < 0.5) s.leakG50++; if (ht < 0.5) s.leakT50++;
    if (test.A[i] > 0.9 && test.d0[i] > Gt) s.far0++;
    s.sumLeakT += 1 - ht; s.worstT = Math.max(s.worstT, 1 - ht);
    if (test.A[i] > 0.5) { s.dn++; const e = test.d0[i] - ref.d0[i]; s.dErr.push(e); if (test.d0[i] > ref.dm[i] + 60) s.late++; if (test.d0[i] < ref.d0[i] - 100) s.early++; }
  }
  s.dErr.sort((a, b) => a - b); const q = f => s.dErr.length ? Math.round(s.dErr[Math.min(s.dErr.length - 1, Math.floor(f * s.dErr.length))]) : null;
  const pc = v => +(100 * v / Math.max(s.dense, 1)).toFixed(2);
  return { cloudOverLandPx: s.px, densePx: s.dense, meanA: +(s.denseA / Math.max(s.dense, 1)).toFixed(3), groundShows10pc: pc(s.leakG), treeShows10pc: pc(s.leakT), groundShows50pc: pc(s.leakG50), treeShows50pc: pc(s.leakT50), startsBehindTree: pc(s.far0), meanTreeShow: +(100 * s.sumLeakT / Math.max(s.dense, 1)).toFixed(2), startErrM: [q(0.05), q(0.5), q(0.95)], startsLatePc: +(100 * s.late / Math.max(s.dn, 1)).toFixed(2), startsEarlyPc: +(100 * s.early / Math.max(s.dn, 1)).toFixed(2) };
};
const back = H / Math.tan(Math.max(pitch, 0.2));
const X = tx - Math.sin(yaw) * back, Z = tz + Math.cos(yaw) * back;
const STEPS = num('steps', 8), REF = num('ref', 64), SET = num('frames', 24), FAR = num('far', 3), FARREF = num('farref', 24);
await place(X, Z, H, yaw, pitch);
out.eye = [Math.round(g.camera.x), Math.round(g.camera.y), Math.round(g.camera.z)]; out.land = Math.round(g.map.solidAt(g.camera.x, g.camera.z));
// the reference
E.cloudStepsTest = REF; E.cloudFarTest = FARREF; E.cloudRefNoCol = true; await draw(SET);
const ref = await readHist(); const gm = groundMap(ref.hw, ref.hh, ref.A);
out.band = [Math.round(E.cloudBand[0]), Math.round(E.cloudBand[1]), Math.round(E.cloudTopDown ?? E.cloudBand[1])];      // (the band's floor and top, and the top for rays going down)
if (prm.has('pics')) await window.__shot('refView');      // (the picture the many steps give, to hold the test's against)
out.size = [ref.hw, ref.hh]; out.lodw = E.frameUBO.data[67];
out.ref = compare(ref, ref, gm, 0);
// the phone's steps, settled on the same still view
E.cloudStepsTest = STEPS; E.cloudFarTest = FAR; E.cloudRefNoCol = false; await draw(SET);
const st = await readHist();
out.still = compare(st, ref, gm, E.frameUBO.data[67]);
if (prm.has('pics')) {
  await window.__shot('view');
  await overlay('refA', ref, i => [ref.A[i], ref.A[i], ref.A[i]]);
  await overlay('stillA', st, i => [st.A[i], st.A[i], st.A[i]]);
  // red: how much of a tree under dense cloud shows (1 - hidden); green: the reference's cloud; blue: land
  await overlay('leak', st, i => { const G = gm.G[i]; if (G > 1e8) return [0, 0, 0.0]; const Gt = G - Math.min(TREE / Math.max(-gm.RY[i], 0.05), 0.5 * G); const dense = ref.A[i] > 0.9 && ref.dm[i] < Gt - 30; return [dense ? 1 - hidden(st, i, Gt, 0) : 0, ref.A[i] * 0.6, 0.25]; });
}
// the same view reached while moving: flying on and turning, a number of frames, the last one read
const MV = num('mv', 0), TURN = num('turn', 0), NF = num('nf', 0);
if (NF > 0) {
  const x0 = X - Math.sin(yaw - TURN * NF) * 0 - Math.sin(yaw) * MV * NF, z0 = Z + Math.cos(yaw) * MV * NF;
  await place(x0, z0, H, yaw - TURN * NF, pitch);
  E.cloudStepsTest = STEPS; E.cloudFarTest = FAR; E.cloudRefNoCol = false; await draw(SET);
  for (let i = 1; i <= NF; i++) {
    const k = i / NF;
    g.player.x = x0 + (X - x0) * k; g.player.z = z0 + (Z - z0) * k; g.camera.yaw = yaw - TURN * (NF - i);
    g.camera._level = 0; g.camera.pitch = pitch;      // (a flight just begun levels the view by itself: not here)
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
    await draw(1);
  }
  const mvH = await readHist();
  out.eyeMoved = [Math.round(g.camera.x), Math.round(g.camera.y), Math.round(g.camera.z)]; out.lodwMoving = +E.frameUBO.data[67].toFixed(2);
  if (prm.has('pics')) await window.__shot('moving');
  // the reference at that very view
  E.cloudStepsTest = REF; E.cloudFarTest = FARREF; E.cloudRefNoCol = true; await draw(SET);
  const ref2 = await readHist(); const gm2 = groundMap(ref2.hw, ref2.hh, ref2.A);
  if (prm.has('pics')) await window.__shot('refMoving');
  out.moving = compare(mvH, ref2, gm2, out.lodwMoving);
  if (prm.has('pics')) await overlay('leakMoving', mvH, i => { const G = gm2.G[i]; if (G > 1e8) return [0, 0, 0.0]; const Gt = G - Math.min(TREE / Math.max(-gm2.RY[i], 0.05), 0.5 * G); const dense = ref2.A[i] > 0.9 && ref2.dm[i] < Gt - 30; return [dense ? 1 - hidden(mvH, i, Gt, out.lodwMoving) : 0, ref2.A[i] * 0.6, 0.25]; });
}
E.cloudStepsTest = 0; E.cloudFarTest = 0; E.cloudRefNoCol = false;
if (STORM && sList) sList.fill(0);
return out;
