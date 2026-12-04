// prelude: drive the real Sword through the touch interface and the real frame loop
const T0 = performance.now(), BUDGET = (+new URLSearchParams(location.search).get('budget') || 600) * 1000;
const left = () => BUDGET - (performance.now() - T0);
const t = g.touch, s = g.powers.sword, P = g.player, E = g.engine, out = { log: [] };
const say = (...a) => out.log.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
// every event and fx the Sword publishes, kept (logged at the start of the next tick, before it clears them)
const evLog = [];
{ const orig = s.tick.bind(s); s.tick = (...a) => { for (let k = 0; k < s.nEvents; k++) { const o = k * 24; evLog.push({ c: +s.clock.toFixed(2), type: s.events[o], kind: s.events[o + 2], realm: s.events[o + 3], x0: +s.events[o + 4].toFixed(1), z0: +s.events[o + 5].toFixed(1), x1: +s.events[o + 6].toFixed(1), z1: +s.events[o + 7].toFixed(1), half: +s.events[o + 8].toFixed(2), depth: +s.events[o + 9].toFixed(1), y: +s.events[o + 10].toFixed(1) }); } if (s.used >= 0) evLog.push({ used: s.used }); return orig(...a); }; }
const pad = () => t.buttons.find(b => b.kind === 'pad');
const show = async k => { await h.show(k); };
const rec = i => { const r = s.records, o = i * 16; return { x0: +r[o].toFixed(1), z0: +r[o + 1].toFixed(1), x1: +r[o + 2].toFixed(1), z1: +r[o + 3].toFixed(1), half: +r[o + 4].toFixed(2), depth: +r[o + 5].toFixed(1), y: +r[o + 6].toFixed(1), kind: r[o + 7], flags: r[o + 8], born: +r[o + 9].toFixed(2), a0: +r[o + 11].toFixed(2), a1: +r[o + 12].toFixed(2), heal: +r[o + 14].toFixed(2), id: r[o + 15] }; };
const recs = () => { const a = []; for (let i = 0; i < s.count; i++) a.push(rec(i)); return a; };
const choose = (realm, ab, area) => { t.setSword(true); t.setRealm(realm); t.setAbility(ab); if (area !== undefined) t.setArea(area); };
// game frames (the Sword's ticks), not presents: a present can come without a game frame
const tick = async n => { const f0 = s._frame; let guard = 0; while (s._frame < f0 + n && guard++ < n * 6 + 6) await h.show(1); };
const waitHeld = async () => { let g2 = 0; while (!s.held && g2++ < 8) await h.show(1); };
// a tap
const tap = async (after = 6) => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); await waitHeld(); t._castEnd(t.cast.since + 100); await tick(after); };
// a held stroke: k game frames, the view turned by dyaw each frame, then let go
const hold = async (k, dyaw = 0.04, after = 6, dpitch = 0) => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); t.cast.moved = true; await waitHeld();
  for (let i = 0; i < k; i++) { g.camera.yaw += dyaw; g.camera.pitch += dpitch; await tick(1); }
  t._castEnd(Math.max(performance.now(), t.cast.since + 400)); await tick(after); };
// solid height (the field H) around a point, the lowest within r m
const Hmin = async (x, z, r = 3) => { const H = await h.read('H'), n = g.map.n, c = g.map.cell; let lo = 1e9; for (let j = -Math.ceil(r / c); j <= Math.ceil(r / c); j++) for (let i = -Math.ceil(r / c); i <= Math.ceil(r / c); i++) { const k = (Math.floor(z / c) + j) * n + Math.floor(x / c) + i; if (H[k] < lo) lo = H[k]; } return +lo.toFixed(2); };
const cutsState = () => ({ count: s.count, gen: s.gen, pieces: E.cuts.count, carveFrames: E.cuts.stats.carveFrames, rules: E.cuts.stats.rules, qCount: E.cuts.qCount });
const errs = () => document.getElementById('message').style.display === 'flex' ? document.getElementById('msgDetail').textContent.slice(0, 400) : '';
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
