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
