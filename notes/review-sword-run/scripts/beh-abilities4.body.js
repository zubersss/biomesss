const st = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true);
await h.stand(st[0], st[1], yaw0, 0.35, 7); await tick(1);
const R = {};
choose(2, 3, 0.4); { await hold(3, 0.4, 2); const tr = []; for (let k = 0; k < 14; k++) { await tick(1); tr.push([+s.clock.toFixed(2), s._rift.on, s.count, g.powers.portals[0] ? 1 : 0]); if (s._rift.on && tr.length > 3) break; } R.rift = { trace: tr, rift: JSON.parse(JSON.stringify(s._rift)), portals: Array.from(g.powers.portals).map(v => +v.toFixed(1)) }; }
g.camera.yaw += 2; await tick(1);
choose(2, 2, 0.5); { const c0 = s.count; await hold(20, 0.15, 2); R.swarm = { clock: +s.clock.toFixed(2), newRecs: recs().slice(c0).map(r => [r.kind, r.half, r.depth, r.flags]), fly: s._fly.t }; }
out.R = R; out.err = errs(); await h.shot('end'); return out;
