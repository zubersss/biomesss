// How much of what the plants hand to the GPU stands outside the picture. Plants are handed over a chunk (96 m
// square) at a time, a chunk when any of its square is in view; every corner of every plant in it then runs the
// whole vertex shader (a dozen reads of the fields at the plant's foot among them), in view or not. This counts, for
// one frame, the instances and triangles of each plants pipeline whose every point is surely outside the view: the
// column over its foot (from the land's lowest to its highest in this window, and the plant's height more), widened
// by a radius R = ?r= x its height x its size + ?pad= m, lies wholly beyond one side of the view. With r and pad
// generous that is a lower bound on what a test per plant, made before anything is read, could let go.
//   node tools/phys.cjs tools/tests/view-share.js --port P --w 1162 --h 644 --out x.png \
//     --url "?place=jungle&nogov&nostream&res=0&levels=plants:3,far:3,clouds:3,simulation:2,particles:0"
const prm = new URLSearchParams(location.search);
const sets = (prm.get('sets') || 'costs,costs-up').split(',');
const RK = +(prm.get('r') || 1.6), PAD = +(prm.get('pad') || 3);
const E = g.engine, dev = E.device, M = g.map, P = E.plants, out = {};
g.pause(true); await h.run(10);
const levels = {};
for (const part of (prm.get('levels') || '').split(',').filter(Boolean)) { const [k, v] = part.split(':'); g.governor.force(k, +v); levels[k] = +v; }
// (the trees' let-go and the groves' reach glide to a new level over a second, plants.js glide(): here they are
// set at once, or the count is of a frame the phone never holds)
const settle = () => { if (E.plants) { E.plants.letGo = 0; E.plants.groveR = 0; } };
if (prm.get('levels')) settle();
if (prm.get('levels')) { out.levels = levels; await h.run(4); }
const COSTS = { prairie: { at: [1560, 1536], yaw: 0.785, pitch: 0.08, to: [2100, 1536] }, snow: { at: [1392, 1716], yaw: 0.72, pitch: 0.04, to: [1800, 1150] },
  desert: { at: [734, 2236], yaw: 0.82, pitch: 0.16, to: [1536, 1536] }, jungle: { at: [1717, 2002], yaw: 1.8, pitch: 0.04, to: [1536, 1536] } };
// each kind's first index tells which kind a draw is (its mesh, near or far); its height from the kind
const byFirst = new Map();
for (const k of P.kinds) { const t = k.reach > 1000 ? (k.tall || 1) * 7 : 1.5;      // (a kind's tall: its height over 7 m) byFirst.set(k.firstIndex, { name: k.name, tall: t, tree: k.reach > 1000 });
  if (k.far) byFirst.set(k.far.firstIndex, { name: k.name + ' (far mesh)', tall: t, tree: true });
  byFirst.set(k.cutoutFirst, { name: k.name, tall: t, tree: k.reach > 1000 }); if (k.far && k.far.cutoutFirst !== undefined) byFirst.set(k.far.cutoutFirst, { name: k.name + ' (far mesh)', tall: t, tree: true }); }
const TALL = [10, 11, 7, 15, 29, 5, 4, 19, 13, 13, 14, 15, 9, 12];
const RP = GPURenderPassEncoder.prototype;
async function share(name, x, z, yaw, pitch, dist, up = 0) {
  h.look(x, z, yaw, pitch, dist);
  if (up) { g.player.y = M.solidAt(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => M.solidAt(a, b)); }
  await h.run(3); g.pause(false); await h.show(2); g.pause(true);
  const draws = []; let cur = '?';
  const o = { sp: RP.setPipeline, d: RP.draw, di: RP.drawIndexed };
  RP.setPipeline = function (p) { cur = (p && p.label) || '?'; return o.sp.call(this, p); };
  RP.draw = function (v, n = 1, fv = 0, fi = 0) { if (cur === 'tree shadows' || cur === 'trees from afar') draws.push({ pipe: cur, tris: 2, n, fi, sp: fv >> 2 }); return o.d.call(this, v, n, fv, fi); };
  RP.drawIndexed = function (n, inst = 1, first = 0, base = 0, fi = 0) { if (cur === 'plants solid' || cur === 'plants cutout') draws.push({ pipe: cur, tris: n / 3, n: inst, fi, first }); return o.di.call(this, n, inst, first, base, fi); };
  try { g.scene.dt = 1 / 30; if (g.folk) g.folk.fill(E.folk, g.camera); E.frame(g.scene); await dev.queue.onSubmittedWorkDone(); }
  finally { RP.setPipeline = o.sp; RP.draw = o.d; RP.drawIndexed = o.di; }
  const u = E.frameUBO.data, m = u.subarray(0, 16), y0 = E.lod.yMin, y1 = E.lod.yMax, sd = [u[36], u[37], u[38]];
  // the view's sides as planes (a.x + b.y + c.z + d >= 0 inside), unit normals: left, right, bottom, top, and the eye's
  const row = i => [m[i], m[4 + i], m[8 + i], m[12 + i]], w = row(3);
  const planes = [[1, 0], [-1, 0], [1, 1], [-1, 1]].map(([s, i]) => { const r = row(i), p = [w[0] + s * r[0], w[1] + s * r[1], w[2] + s * r[2], w[3] + s * r[3]], l = Math.hypot(p[0], p[1], p[2]); return p.map(v => v / l); });
  { const l = Math.hypot(w[0], w[1], w[2]); planes.push(w.map(v => v / l)); }
  const outside = (bx, bz, top, R) => { for (const p of planes) { const a = p[0] * bx + p[2] * bz + p[3]; if (Math.max(a + p[1] * y0, a + p[1] * (y1 + top)) < -R) return true; } return false; };
  const data = P._pl.data, rows = {}, kinds = {};
  const hl = Math.hypot(sd[0], sd[2]), cot = sd[1] > 0.04 ? Math.min(hl / Math.max(sd[1], 0.05), 2.6) : 0;
  for (const d of draws) {
    const r = rows[d.pipe] ??= { draws: 0, inst: 0, tris: 0, instOut: 0, trisOut: 0 }; r.draws++;
    const k = d.first !== undefined ? byFirst.get(d.first) : null, kn = k ? k.name : d.pipe === 'plants solid' || d.pipe === 'plants cutout' ? 'unknown mesh ' + d.first : 'species ' + d.sp;
    const kr = (kinds[d.pipe] ??= {})[kn] ??= { inst: 0, tris: 0, trisOut: 0 };
    for (let i = d.fi; i < d.fi + d.n; i++) {
      const bx = data[i * 4], bz = data[i * 4 + 1], size = data[i * 4 + 2]; if (!(size > 0)) continue;
      const tall = (k ? k.tall : TALL[d.sp]) * size;
      // (a shadow reaches away from the sun by the tree's height x the sun's cotangent, on the ground)
      const R = d.pipe === 'tree shadows' ? tall * 1.3 * (1 + cot) + PAD : RK * tall + PAD;
      r.inst++; r.tris += d.tris; kr.inst++; kr.tris += d.tris;
      if (outside(bx, bz, d.pipe === 'tree shadows' ? 1 : tall, R)) { r.instOut++; r.trisOut += d.tris; kr.trisOut += d.tris; }
    }
  }
  for (const k in rows) { const r = rows[k]; r.tris = Math.round(r.tris); r.trisOut = Math.round(r.trisOut); r.outShare = +(r.trisOut / Math.max(r.tris, 1)).toFixed(3); }
  const top = {};
  for (const p in kinds) top[p] = Object.entries(kinds[p]).sort((a, b) => b[1].tris - a[1].tris).slice(0, 8).map(([n, v]) => `${n}: ${v.inst} inst, ${Math.round(v.tris)} tris, ${Math.round(100 * v.trisOut / Math.max(v.tris, 1))}% out`);
  out[name] = { at: [Math.round(x), Math.round(z)], letGo: +E.plants.letGo.toFixed(3), land: [+y0.toFixed(1), +y1.toFixed(1)], rows, top };
}
{ const c = COSTS[M.meta.id];
  if (c && sets.includes('costs')) await share('costs', c.at[0], c.at[1], c.yaw, c.pitch, 6);
  if (c && sets.includes('costs-up')) await share('costs-up', c.to[0], c.to[1], c.yaw, 0.1, 6, 300); }
return out;
