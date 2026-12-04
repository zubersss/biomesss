// sand (desert) or water (prairie pond): a cut made beside it, then ~10 s of the simulation; what fills the cut
const prm = new URLSearchParams(location.search), what = prm.get('what') || 'water', abil = prm.get('ab') || 'split';
g.pause(true); await tick(1);
const n = g.map.n, c = g.map.cell, st = g.map.meta.start;
const Df = await h.read(what === 'water' ? 'D' : 'L'), ch = what === 'water' ? 1 : 4;
// the nearest cell with > 1.5 m of it, at least 30 m from the window's edge
let best = -1, bd = 1e9; for (let j = 20; j < n - 20; j += 2) for (let i = 20; i < n - 20; i += 2) { const v = Df[(j * n + i) * ch]; if (v > 1.5) { const d = Math.hypot(i * c - st[0], j * c - st[1]); if (d < bd) { bd = d; best = j * n + i; } } }
if (best < 0) return 'none found';
const tx = (best % n + 0.5) * c, tz = (Math.floor(best / n) + 0.5) * c;
out.target = { tx, tz, depth: +Df[best * ch].toFixed(2), dist: Math.round(bd) };
// stand 30 m off on its dry side (the direction from the target with the least of it), looking at it
let ba = 0, bv = 1e9; for (let a = 0; a < 16; a++) { const x = tx + Math.cos(a / 16 * 6.283) * 30, z = tz + Math.sin(a / 16 * 6.283) * 30; const v = Df[(Math.floor(z / c) * n + Math.floor(x / c)) * ch]; if (v < bv) { bv = v; ba = a / 16 * 6.283; } }
const px = tx + Math.cos(ba) * 30, pz = tz + Math.sin(ba) * 30, yaw = Math.atan2(tx - px, -(tz - pz));
await h.stand(px, pz, yaw, 0.35, 7); g.camera.yaw = yaw; await tick(2);
if (abil === 'split') { choose(2, 0, 0.6); await tap(16); } else { choose(1, 0, 0.5); await tap(3); }
const r = rec(s.count - 1); out.rec = r;
// samples along the cut every 6 m: [H, the layer (water depth or sand), solid as built]
const prof = async () => { const H = await h.read('H'), Lx = await h.read(what === 'water' ? 'D' : 'L'); const a = []; const L = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
  for (let u = 0; u <= L; u += Math.max(6, L / 24)) { const x = r.x0 + (r.x1 - r.x0) * u / L, z = r.z0 + (r.z1 - r.z0) * u / L, k = Math.floor(z / c) * n + Math.floor(x / c); a.push([Math.round(u), +H[k].toFixed(1), +Lx[k * ch].toFixed(2), +g.map.solidAt(x, z).toFixed(1)]); } return a; };
const sum = p => +p.reduce((s, q) => s + q[2], 0).toFixed(2);
const T = [];
let p = await prof(); T.push({ t: 0, sum: sum(p), prof: p });
await h.shot('pour-0');
// the Sword's own frames (its releases come on its clock), then the simulation on
for (const [k, how] of [[30, 'frames'], [60, 'run'], [90, 'run'], [120, 'run']]) { if (left() < 60000) break; if (how === 'frames') await tick(abil === 'split' ? 3 : 32); else await h.run(k); p = await prof(); T.push({ after: how + ' ' + k, simClock: +(g.world.time || 0).toFixed(1), swordClock: +s.clock.toFixed(1), flags: rec(s.count - 1).flags, sum: sum(p), prof: p }); }
await h.shot('pour-end');
out.T = T; out.err = errs();
return out;
