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
// a tap
const tap = async (after = 6) => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); await show(1); t._castEnd(t.cast.since + 100); await show(after); };
// a held stroke: k frames, the view turned by dyaw each frame, then let go
const hold = async (k, dyaw = 0.04, after = 6, dpitch = 0) => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); t.cast.moved = true; await show(1);
  for (let i = 0; i < k; i++) { g.camera.yaw += dyaw; g.camera.pitch += dpitch; await show(1); }
  t._castEnd(Math.max(performance.now(), t.cast.since + 400)); await show(after); };
// solid height (the field H) around a point, the lowest within r m
const Hmin = async (x, z, r = 3) => { const H = await h.read('H'), n = g.map.n, c = g.map.cell; let lo = 1e9; for (let j = -Math.ceil(r / c); j <= Math.ceil(r / c); j++) for (let i = -Math.ceil(r / c); i <= Math.ceil(r / c); i++) { const k = (Math.floor(z / c) + j) * n + Math.floor(x / c) + i; if (H[k] < lo) lo = H[k]; } return +lo.toFixed(2); };
const cutsState = () => ({ count: s.count, gen: s.gen, pieces: E.cuts.count, carveFrames: E.cuts.stats.carveFrames, rules: E.cuts.stats.rules, qCount: E.cuts.qCount });
const errs = () => document.getElementById('message').style.display === 'flex' ? document.getElementById('msgDetail').textContent.slice(0, 400) : '';
const st = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true);
await h.stand(st[0], st[1], yaw0, 0.35, 7);
await show(2);
say('start', { x: P.x, z: P.z, aim: g.camera.aim, frameMs: 0 });
const tf = performance.now(); await show(3); out.frameMs = Math.round((performance.now() - tf) / 3);
const R = {};
const one = async (name, fn, probe) => {
  if (left() < 30000) { R[name] = 'skipped: out of time'; return; }
  const c0 = s.count, e0 = evLog.length, t1 = performance.now();
  let pre = null; if (probe) pre = await probe('pre');
  const st0 = cutsState();
  await fn();
  const r = { before: st0, after: cutsState(), newRecs: recs().slice(c0 >= 0 ? 0 : 0).filter(x => x.born >= 0).slice(-6), events: evLog.slice(e0).slice(0, 12), nFxNow: s.nFx, active: s.active, ms: Math.round(performance.now() - t1), err: errs() };
  if (probe) r.probe = [pre, await probe('post')];
  R[name] = r;
};
// realm I
choose(1, 0, 0.5); await one('I1 One Line (hold, turn)', () => hold(4, 0.06, 4));
choose(1, 1, 0.5); await one('I2 Crescent (tap)', () => tap(6));
choose(1, 2, 0.5); await one('I3 Flying Sword (hold)', () => hold(8, 0.05, 4));
choose(1, 2, 0.5); await one('I3 Piercing Bore (tap)', () => tap(4));
choose(1, 3, 0.3); await one('I4 Iaido Dash (tap)', async () => { const x0 = P.x, z0 = P.z; await tap(8); R._dash = { moved: +Math.hypot(P.x - x0, P.z - z0).toFixed(1) }; });
choose(1, 4, 0.5); await one('I5 Ward parry (tap)', async () => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); await show(1); t._castEnd(t.cast.since + 100); const w = []; for (let i = 0; i < 3; i++) { await show(1); w.push(Array.from(s.ward).map(v => +v.toFixed(1))); } R._ward = w; });
choose(1, 4, 0.5); await one('I5 Ward (hold)', async () => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); await show(2); const w = []; for (let i = 0; i < 3; i++) { await show(1); w.push({ ward: Array.from(s.ward).map(v => +v.toFixed(1)), on: s._wardS.on }); } t._castEnd(performance.now()); await show(2); R._wardHold = w; });
// realm II (turn a quarter so the cuts do not pile on one another)
g.camera.yaw += 1.6; await show(2);
const P2 = { x: P.x, z: P.z };
const sp = async () => { const r = s.count ? rec(s.count - 1) : null; if (!r || r.kind !== 0) return null; const mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2; return { mx, mz, H: await Hmin(mx, mz, 3), solid: +g.map.solidAt(mx, mz).toFixed(1) }; };
choose(2, 0, 0.7); await one('II1 Heaven Splitter (tap, 300 m)', async () => { await tap(14); R._split = await sp(); });
choose(2, 1, 0.3); await one('II2 Leveller (tap)', async () => { await tap(14); const r = rec(s.count - 1); R._lev = { r, Hc: await Hmin(r.x0 + 20, r.z0, 2), solid: +g.map.solidAt(r.x0 + 20, r.z0).toFixed(1) }; });
g.camera.yaw += 1.6; await show(2);
choose(2, 2, 0.5); await one('II3 Ten-Thousand Swords (hold)', () => hold(8, 0.05, 6));
choose(2, 2, 0.5); await one('II3 Sky Piercer (tap)', async () => { await tap(12); const r = rec(s.count - 1); R._sky = { r, H: await Hmin(r.x0, r.z0, 3), solid: +g.map.solidAt(r.x0, r.z0).toFixed(1) }; });
g.camera.yaw += 1.6; await show(2);
choose(2, 3, 0.4); await one('II4 Space Cut (hold, turn)', async () => { await hold(5, 0.12, 10); R._rift = { on: s._rift.on, rift: JSON.parse(JSON.stringify(s._rift)), portals: Array.from(g.powers.portals).map(v => +v.toFixed(1)) }; });
choose(2, 4, 0.9); await one('II5 Time Cut (stroke, stroke, tap)', async () => {
  await hold(4, 0.1, 6); const a = { stop: s._stop.on, b: Array.from(g.powers.b.slice(0, 96)).map(v => +v.toFixed(2)).filter((v, i) => g.powers.b[Math.floor(i / 12) * 12 + 3] === 16) };
  g.camera.yaw -= 0.4; await hold(4, 0.1, 6); const b = { stop: s._stop.on, count: s.count };
  await tap(6); const c = { stop: s._stop.on, count: s.count };
  R._time = { a, b, c }; });
out.R = R; out.finalCount = s.count; out.recs = recs(); out.err = errs();
await h.shot('end');
return out;
