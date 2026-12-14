// Trees that should show at the picture's edge and are not handed to the GPU at all, found over a turn of the head.
// The plants are culled by chunk (a square of ground against the view's four side planes), but a crown stands out over
// its chunk's edge: a tree in the corner of a chunk that is itself just out of view loses its crown at the picture's
// edge, and it comes in whole as the view turns on. ?edge=1 gives such chunks a second look (Plants.draw, "room at the
// edges", where the Jungle's figures and the reason it is off by default are).
// The scan needs no frame: for each of `scan` headings at one standpoint the view's planes are set as the engine sets
// them and every chunk of trees within `near` m is tested as the engine tests it, by its square alone and, with
// &edge=1, with the second look (_rim); for each tree of a chunk left out, eight points round its crown (the mesh's
// own reach at the tree's size, at 0.8 of its height) are put through the frame's matrix. A tree counts as lost where
// one of them lies inside the picture by more than 2 % of its half width. Reported: how many trees are ever lost in
// the turn under each rule, and the worst of each tree (how far into the picture its crown reached, as a share of the
// half width; the heading). A lost tree need not show: nearer crowns hide most. For that, the stills:
//   node tools/phys.cjs tools/tests/edge-crowns.js --port 8080 --url "?place=jungle&nogov&forest=1&edge=1" --out shots/edge.png --w 1204 --h 540
// ?yaw=a,b,c instead: a still at each of those headings and what each frame's draws name (run it with and without
// &edge=1 and compare the stills; only the first still of a run is the same from run to run).
// (?at=x,z a standpoint of one's own; ?forest=1 the thickest forest near the start; ?scan=720; ?near=200; ?pitch=0.05)
const prm = new URLSearchParams(location.search);
const E = g.engine, P = E.plants, dev = E.device;
if (!P || !P.kinds.length) return 'no plants here';
const scan = +(prm.get('scan') || 720), near = +(prm.get('near') || 200), pitch = +(prm.get('pitch') || 0.05);
const at = (prm.get('at') || '').split(',').filter(t => t !== '').map(Number);
let [sx, sz] = at.length >= 2 ? at : g.map.meta.start;
g.pause(true); await h.run(8);
if (prm.get('forest') === '1') {
  const canopy = (x, z) => g.map.inside(x, z) ? g.map._bilinear(g.map.soil, x, z, 4, 3) : 0;
  let best = null;
  for (let r = 250; r <= 600; r += 50) for (let a = 0; a < 6.283; a += 0.3) {
    const x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r, c = canopy(x, z);
    if (!best || c > best.c) best = { x, z, c };
  }
  if (best) { sx = best.x; sz = best.z; }
}
const data = g.map.plants.data, n = data.length / 4, half = P.half;
const out = { at: [Math.round(sx), Math.round(sz)], near };
const aim = yaw => { h.look(sx, sz, yaw, pitch, 5); for (let k = 0; k < 2; k++) g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); };

if (prm.get('yaw') !== null) {
  // ---- given headings (?yaw=a,b,c): each frame's own draws, and its picture
  out.views = [];
  for (const [vi, yaw] of prm.get('yaw').split(',').map(Number).entries()) {
  aim(yaw); await h.run(3);
  const RP = GPURenderPassEncoder.prototype; let cur = ''; const sums = { mesh: 0, cards: 0, shadows: 0 };
  const o = { sp: RP.setPipeline, d: RP.draw, di: RP.drawIndexed };
  RP.setPipeline = function (p) { cur = (p && p.label) || ''; return o.sp.call(this, p); };
  RP.draw = function (v, i = 1, ...a) { if (cur === 'trees from afar') sums.cards += i; else if (cur === 'tree shadows') sums.shadows += i; return o.d.call(this, v, i, ...a); };
  RP.drawIndexed = function (c, i = 1, ...a) { if (cur === 'plants solid') sums.mesh += i; return o.di.call(this, c, i, ...a); };
  try { g.scene.dt = 1 / 30; if (g.folk) g.folk.fill(E.folk, g.camera); E.frame(g.scene); await dev.queue.onSubmittedWorkDone(); }
  finally { RP.setPipeline = o.sp; RP.draw = o.d; RP.drawIndexed = o.di; }
  await h.shot('yaw' + vi);
  out.views.push({ yaw, sent: sums, tris: Math.round(E.counts.tris) });
  }
  return out;
}

// ---- the scan
const trees = P.kinds.filter(k => k.reach > 1000 && k.wide > 0 && k.big);
const lostBare = new Map(), lostRoom = new Map();          // instance -> the most it reached into the picture
const best = new Map();                                    // instance -> its worst heading
const ring = Array.from({ length: 8 }, (_, k) => [Math.cos(k * 0.7854), Math.sin(k * 0.7854)]);
for (let t = 0; t < scan; t++) {
  const yaw = t / scan * 6.2832;
  aim(yaw);
  const m = g.camera.viewProj, ex = g.camera.x, ez = g.camera.z;
  E.lod._setPlanes(m);
  for (const k of trees) {
    const ch = k.chunks;
    for (let c = 0, q = 0; c < ch.length; c += 4, q++) {
      const cx = ch[c + 2], cz = ch[c + 3], dx = cx - ex, dz = cz - ez; if (dx * dx + dz * dz > (near + 70) * (near + 70)) continue;
      if (E._seen(cx - half, cz - half, half * 2)) continue;                       // (in view by the old rule: handed over)
      const roomy = !!k.ext && dx * dx + dz * dz < 200 * 200 && P._rim(k, q);   // (the engine's own second look, with ?edge=1: Plants.draw)
      for (let i = ch[c], e = i + ch[c + 1]; i < e; i++) {
        const x = data[i * 4], z = data[i * 4 + 1], size = data[i * 4 + 2]; if (!(size > 0)) continue;
        const d = Math.hypot(x - ex, z - ez); if (d > near) continue;
        const r = k.wide * size, y = g.map.solidAt(x, z) + 0.8 * k.high * size;
        let ins = -1;
        for (const [ca, sa] of ring) {
          const px = x + ca * r, pz = z + sa * r;
          const X = m[0] * px + m[4] * y + m[8] * pz + m[12], Y = m[1] * px + m[5] * y + m[9] * pz + m[13], W = m[3] * px + m[7] * y + m[11] * pz + m[15];
          if (W > 0.5 && Math.abs(Y) < W) ins = Math.max(ins, 1 - Math.abs(X) / W);
        }
        if (ins > 0.02) {
          if (!(lostBare.get(i) >= ins)) lostBare.set(i, ins);
          if (!roomy && !(lostRoom.get(i) >= ins)) lostRoom.set(i, ins);
          const w = best.get(i);
          if (!w || ins > w.into) best.set(i, { kind: k.name, dist: +d.toFixed(1), reach: +r.toFixed(1), into: +ins.toFixed(3), yaw: +yaw.toFixed(4), stillWithRoom: !roomy });
        }
      }
    }
  }
}
const worst = [...best.values()].sort((a, b) => b.into - a.into);
const byKind = M => { const o = {}; for (const [i] of M) { const k = trees.find(k => { const ch = k.chunks; for (let c = 0; c < ch.length; c += 4) if (i >= ch[c] && i < ch[c] + ch[c + 1]) return true; return false; }); o[k ? k.name : '?'] = (o[k ? k.name : '?'] || 0) + 1; } return o; };
out.scan = scan;
out.treesNear = trees.reduce((s, k) => { const ch = k.chunks; let c2 = 0; for (let c = 0; c < ch.length; c += 4) for (let i = ch[c], e = i + ch[c + 1]; i < e; i++) if (data[i * 4 + 2] > 0 && Math.hypot(data[i * 4] - sx, data[i * 4 + 1] - sz) <= near) c2++; return s + c2; }, 0);
out.lostByTheOldRule = { trees: lostBare.size, byKind: byKind(lostBare) };
out.lostWithTheSecondLook = trees.some(k => k.ext) ? { trees: lostRoom.size, byKind: byKind(lostRoom) } : 'not on: add &edge=1';
out.worst = worst.slice(0, 12);
return out;
