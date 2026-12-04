// a cut (and a Time Cut stop and a held flying sword) then a place change to the desert and back
const st = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true); await h.stand(st[0], st[1], yaw0, 0.35, 7); await tick(2);
choose(2, 0, 0.7); await tap(16);
const r0 = recs(); out.before = { count: s.count, recs: r0.slice(0, 3), pieces: E.cuts.count };
// leave with a stroke held (Ten-Thousand Swords: its loop sound and its grooves)
choose(2, 2, 0.5); const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); t.cast.moved = true; await tick(4);
out.heldBefore = { fly: s._fly.on, held: s.held, count: s.count, touchDown: t.cast.down };
await g.play('desert'); g.pause(true);
out.desert = { place: g.map.meta.id, count: s.count, held: s.held, fly: s._fly.on, active: s.active, touchDown: t.cast.down, pieces: g.engine.cuts.count, q: g.engine.cuts.qCount, err: errs() };
await tick(3);
out.desert2 = { count: s.count, held: s.held, fly: s._fly.on, touchDown: t.cast.down, sword: t.sword, sel: t.sel };
// let go now (the stroke from the old place)
t._castEnd(performance.now()); await tick(3);
out.desertRelease = { count: s.count, recs: recs().slice(0, 4), err: errs() };
// a cut in the desert
await h.stand(g.map.meta.start[0], g.map.meta.start[1], g.map.meta.startYaw || 0, 0.35, 7); choose(2, 0, 0.7); await tap(16);
out.desertCut = { count: s.count, rec: s.count ? rec(s.count - 1) : null, pieces: g.engine.cuts.count };
await h.shot('desert');
await g.play('prairie'); g.pause(true); await tick(3);
const Hm = r0.length ? await Hmin((r0[0].x0 + r0[0].x1) / 2, (r0[0].z0 + r0[0].z1) / 2, 3) : null;
out.prairieAgain = { count: s.count, H: Hm, solid: r0.length ? +g.map.solidAt((r0[0].x0 + r0[0].x1) / 2, (r0[0].z0 + r0[0].z1) / 2).toFixed(1) : null, err: errs() };
return out;
