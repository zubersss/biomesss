// What the plants and the folk cost the page: encoder calls per frame (all of them, and the plant chunk draws, the far
// groves' and the flowers' among them), the tree and grove instances handed to the GPU, and how many of those trees
// are already let go where they stand (too small on the screen to be drawn: the vertex shader throws them away).
// At the start view on the ground and from 300 m up. (Bytes allocated per frame: tools/tests/plants-alloc.cjs.)
// node tools/phys.cjs tools/tests/plants-draws.js --url "?place=prairie&nogov" --out shots/pd.png --w 1204 --h 540
// (The first frames of play: their JS ms, as the page timed them.)
// (?at=x,z and ?yaw= move the standpoint; ?heights=0,300 the heights; ?treelet=1.6 forces the trees' let-go scale)
const prm = new URLSearchParams(location.search);
const E = g.engine, P = E.plants;
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const heights = (prm.get('heights') || '0,300').split(',').map(Number);
const yaw = +(prm.get('yaw') || g.map.meta.startYaw || 0);
if (prm.has('treelet')) E.treeLetGo = +prm.get('treelet');

// ---- count every call on a render or compute pass, by who made it
const C = { calls: 0, draws: 0, plantDraws: 0, groveDraws: 0, flowerDraws: 0, treeInst: 0, treeGone: 0, groveInst: 0, smallInst: 0 };
let who = '';
const trees = new Set(P.kinds.filter(k => k.reach > 1000).flatMap(k => [k.firstIndex, k.far ? k.far.firstIndex : -1]));
const sizes = {};
const wrap = (proto, names) => { for (const n of names) { const f = proto[n]; if (!f) continue; proto[n] = function (...a) { C.calls++; return f.apply(this, a); }; } };
wrap(GPURenderPassEncoder.prototype, ['setPipeline', 'setBindGroup', 'setVertexBuffer', 'setIndexBuffer', 'setViewport', 'setScissorRect', 'setBlendConstant', 'setStencilReference', 'end', 'beginOcclusionQuery', 'endOcclusionQuery', 'executeBundles', 'writeTimestamp']);
wrap(GPUComputePassEncoder.prototype, ['setPipeline', 'setBindGroup', 'dispatchWorkgroups', 'dispatchWorkgroupsIndirect', 'end', 'writeTimestamp']);
const pd = GPURenderPassEncoder.prototype.draw, pdi = GPURenderPassEncoder.prototype.drawIndexed;
GPURenderPassEncoder.prototype.draw = function (...a) { C.calls++; C.draws++; return pd.apply(this, a); };
GPURenderPassEncoder.prototype.drawIndexed = function (ic, n = 1, fi = 0, bv = 0, first = 0) {
  C.calls++; C.draws++;
  if (who === 'plants') {
    C.plantDraws++;
    if (trees.has(fi)) {
      C.treeInst += n;
      // let go where it stands? (as the vertex shader decides: 7 x size pixels across, under 2.5 x the let-go scale)
      const d = g.map.plants.data, mw = E.frameUBO.data[75], L = Math.max(1, E.treeLetGo ?? 1), cam = g.camera;
      for (let i = first; i < first + n; i++) {
        const x = d[i * 4], z = d[i * 4 + 1], s = d[i * 4 + 2], y = g.map.solidAt(x, z);
        const toCam = Math.sqrt((x - cam.x) ** 2 + (y - cam.y) ** 2 + (z - cam.z) ** 2);
        if (7 * s / Math.max(toCam * mw * L, 1e-4) <= 2.5) C.treeGone++;
      }
    } else C.smallInst += n;
  } else if (who === 'groves') { C.groveDraws++; C.groveInst += n; }
  else if (who === 'flowers') C.flowerDraws++;
  return pdi.call(this, ic, n, fi, bv, first);
};
const around = (obj, name, tag) => { const f = obj[name]; obj[name] = function (...a) { const was = who; who = tag; try { return f.apply(this, a); } finally { who = was; } }; };
around(P, 'draw', 'plants'); around(P, 'drawGroves', 'groves'); around(E.flowers, 'draw', 'flowers');
// one frame's counts: from the start of engine.frame to its end
let last = null;
const ef = E.frame;
E.frame = function (...a) { for (const k in C) C[k] = 0; const r = ef.apply(this, a); last = { ...C }; return r; };

// (the first frames of play as the page timed them, ms of JS each: the first one carries what the warm-up left over)
const out = { firstFramesJs: Array.from(g.stat.js.a.subarray(0, Math.min(6, g.stat.js.count)), v => +v.toFixed(1)) };
g.pause(true); await h.run(4);
for (const H of heights) {
  h.look(sx, sz, yaw, H > 50 ? 0.25 : 0.08, H > 50 ? 24 : 6.2);
  if (H > 0) { g.player.y = g.map.solidAt(sx, sz) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; }
  g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
  await h.shot(`${H}m`);
  // (a few frames; the last one's counts)
  const runs = [];
  for (let i = 0; i < 3; i++) { await h.show(1); runs.push(last); }
  const r = runs[runs.length - 1];
  out[`${H}m`] = { ...r, treeShown: r.treeInst - r.treeGone, engineDraws: E.counts.draws, tris: E.counts.tris, plantsCount: P.count, letGo: E.treeLetGo ?? 1, groveReach: E.groveReach ?? 1 };
}
return out;
