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
