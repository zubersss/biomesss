const st = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true);
await h.stand(st[0], st[1], yaw0, 0.35, 7);
await show(2);
say('start', { x: P.x, z: P.z, aim: g.camera.aim, frameMs: 0 });
const tf = performance.now(); await show(1); out.frameMs = Math.round(performance.now() - tf);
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
choose(1, 0, 0.5); await one('I1 One Line (hold, turn)', () => hold(3, 0.35, 2));
choose(1, 2, 0.5); await one('I3 Flying Sword (hold)', () => hold(5, 0.35, 2));
g.camera.yaw += 1.6; await show(1);
choose(2, 2, 0.5); await one('II3 Sky Piercer (tap)', async () => { await tap(5); const r = rec(s.count - 1); R._sky = { r, H: await Hmin(r.x0, r.z0, 3), solid: +g.map.solidAt(r.x0, r.z0).toFixed(1) }; });
choose(2, 2, 0.5); await one('II3 Ten-Thousand Swords (hold)', () => hold(7, 0.3, 2));
g.camera.yaw += 1.6; await show(1);
choose(2, 3, 0.4); await one('II4 Space Cut (hold, turn)', async () => { await hold(3, 0.4, 5); R._rift = { on: s._rift.on, rift: JSON.parse(JSON.stringify(s._rift)), portals: Array.from(g.powers.portals).map(v => +v.toFixed(1)) }; });
choose(2, 4, 0.9); await one('II5 Time Cut (stroke, stroke, tap)', async () => {
  await hold(3, 0.3, 4); const a = { stop: s._stop.on, b: Array.from(g.powers.b.slice(0, 96)).map(v => +v.toFixed(2)).filter((v, i) => g.powers.b[Math.floor(i / 12) * 12 + 3] === 16) };
  g.camera.yaw -= 0.4; await hold(3, 0.3, 4); const b = { stop: s._stop.on, count: s.count, pend: recs().filter(r => r.flags & 16).length };
  await tap(4); const c = { stop: s._stop.on, count: s.count, pend: recs().filter(r => r.flags & 16).length };
  R._time = { a, b, c }; });
out.R = R; out.finalCount = s.count; out.recs = recs(); out.err = errs();
await h.shot('end');
return out;
