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
