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
const st = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true);
await h.stand(st[0], st[1], yaw0, 0.35, 7); await tick(1);
const R = {};
const one = async (name, fn) => { if (left() < 40000) { R[name] = 'skipped'; return; } const e0 = evLog.length, c0 = s.count, k0 = s.clock; await fn(); R[name] = { ...(R[name] || {}), count: [c0, s.count], clock: [+k0.toFixed(2), +s.clock.toFixed(2)], events: evLog.slice(e0).slice(0, 10), newRecs: recs().slice(c0), err: errs() }; };
choose(2, 2, 0.5); await one('II3 Ten-Thousand Swords (hold)', async () => { await hold(8, 0.3, 2); R['II3 Ten-Thousand Swords (hold)'] = { fly: [s._fly.x, s._fly.z, s._fly.t] }; });
g.camera.yaw += 1.6; await tick(1);
choose(2, 3, 0.4); await one('II4 Space Cut (hold, turn)', async () => { await hold(3, 0.4, 6); R['II4 Space Cut (hold, turn)'] = { rift: JSON.parse(JSON.stringify(s._rift)), portals: Array.from(g.powers.portals).map(v => +v.toFixed(1)) }; });
choose(2, 4, 0.9); await one('II5 Time Cut (stroke, stroke, tap)', async () => {
  g.camera.yaw += 1.6; await hold(3, 0.3, 6); const a = { stop: s._stop.on, S: { mx: s._stop.mx, mz: s._stop.mz, nx: s._stop.nx, nz: s._stop.nz }, b: Array.from(g.powers.b.slice(0, 96)).map(v => +v.toFixed(2)).filter((v, i) => g.powers.b[Math.floor(i / 12) * 12 + 3] === 16) };
  g.camera.yaw -= 0.4; await hold(3, 0.3, 4); const b = { stop: s._stop.on, count: s.count, pend: recs().filter(r => r.flags & 16).length };
  await tap(6); const c = { stop: s._stop.on, count: s.count, pend: recs().filter(r => r.flags & 16).length };
  R['II5 Time Cut (stroke, stroke, tap)'] = { a, b, c }; });
out.R = R; out.recs = recs(); out.err = errs();
await h.shot('end');
return out;
