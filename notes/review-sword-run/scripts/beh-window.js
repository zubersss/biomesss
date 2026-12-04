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
// a cut, the window carried 1.8 km east and back; the cut's records and carve compared
const S = g.stream; if (!S) return 'no stream';
const st = g.map.meta.start;
g.pause(true);
await h.stand(st[0], st[1], -Math.PI / 2, 0.35, 7); await tick(2);      // facing west
const W = () => [g.map.world.x0, g.map.world.z0];
choose(2, 0, 0.7); await tap(16);            // a 300 m Heaven Splitter, westward
choose(1, 0, 0.5); g.camera.yaw += 0.5; await tap(4);   // and a One Line
const all0 = recs(), w0 = W();
const sp = all0.find(r => r.kind === 0 && r.half > 6); if (!sp) return { err: 'no cut', all0 };
const mid = r => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
const [mx, mz] = mid(sp), wmx = mx + w0[0], wmz = mz + w0[1];
out.before = { recs: all0, world0: w0, H: await Hmin(mx, mz, 3), solid: +g.map.solidAt(mx, mz).toFixed(1), pieces: E.cuts.count };
await h.shot('win-before');
const moveAndWait = async (dx, dz) => { const m0 = S.moves; P.x += dx; P.z += dz; const t0 = performance.now();
  while (S.moves === m0 && performance.now() - t0 < 90000) { g.follow(); await new Promise(r => setTimeout(r, 30)); }
  P.y = g.map.solidAt(P.x, P.z) + 200; P.flying = true; return [S.x0, S.z0, Math.round(performance.now() - t0)]; };
out.go = []; for (let k = 0; k < 4 && left() > 200000; k++) { out.go.push(await moveAndWait(450, 0)); await tick(1); }
const wA = W(); const r1 = recs(); const spA = r1.find(r => r.id === sp.id);
out.away = { world: wA, count: s.count, sp: spA, spWorldX: spA ? +(mid(spA)[0] + wA[0]).toFixed(1) : null, inWindow: spA ? (mid(spA)[0] > 0 && mid(spA)[0] < g.map.size) : null, pieces: E.cuts.count, err: errs() };
// a cut while away (a One Line), so the list keeps working
choose(1, 0, 0.5); await h.stand(P.x, P.z, 0, 0.35, 7); await tap(4); out.away.countAfterCut = s.count;
out.back = []; for (let k = 0; k < 4 && left() > 120000; k++) { out.back.push(await moveAndWait(-450, 0)); await tick(1); }
const wB = W(); const spB = recs().find(r => r.id === sp.id);
const bx = wmx - wB[0], bz = wmz - wB[1];
await h.stand(st[0] + (w0[0] - wB[0]), st[1] + (w0[1] - wB[1]), -Math.PI / 2, 0.35, 7); await tick(4);
out.after = { world: wB, sp: spB, spMidWorld: spB ? [+(mid(spB)[0] + wB[0]).toFixed(1), +(mid(spB)[1] + wB[1]).toFixed(1)] : null, expectedMidWorld: [+wmx.toFixed(1), +wmz.toFixed(1)],
  H: await Hmin(bx, bz, 3), solid: +g.map.solidAt(bx, bz).toFixed(1), floorAt: +s.floorAt(bx, bz, g.map.solidAt(bx, bz), true).toFixed(1), pieces: E.cuts.count, count: s.count, err: errs() };
await h.shot('win-after');
return out;
