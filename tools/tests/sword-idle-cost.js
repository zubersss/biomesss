// What the Sword costs when it is not used, against a build without it (run the same script on both, the old one
// served on another port: --port 8085), and what a held ability and a whole-map line cost: the frame's counts
// (drawing passes, simulation stages, draw calls, triangles, the land's pieces, the cut pieces) and the GPU's
// stopwatch per pass where there is one, and the wall clock per frame (?n frames, default 8), at the place's start.
// node tools/phys.cjs tools/tests/sword-idle-cost.js --url "?place=prairie&nogov&nofolk" --w 1204 --h 540 [--port 8085]
const prm = new URLSearchParams(location.search), E = g.engine, n = +(prm.get('n') || 8), out = { build: document.title };
const st = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true); await h.run(4);
await h.stand(st[0], st[1], yaw0, 0.1, 7);
const T = E.timer, names = T ? T.names : [], onR = T ? T.onResult : null;
const measure = async label => {
  const acc = new Float64Array(names.length), ran = new Float64Array(names.length); let k = 0;
  if (T) T.onResult = (f, ms) => { k++; for (let i = 0; i < names.length; i++) if (ms[i] > 0) { acc[i] += ms[i]; ran[i]++; } };
  const t0 = performance.now(); await h.show(n); const wall = (performance.now() - t0) / n;
  if (T) T.onResult = onR;
  const c = E.counts, slots = {};
  for (let i = 0; i < names.length; i++) if (ran[i]) slots[names[i]] = +(acc[i] / ran[i]).toFixed(3);
  out[label] = { passes: c.passes, stages: c.stages, draws: c.draws, tris: Math.round(c.tris), pieces: c.instances,
    cutPieces: E.cuts ? E.cuts.count : null, wallMs: Math.round(wall), slots };
};
await h.show(3);
await measure('idle');
const s = g.powers.sword, t = g.touch;
if (s && t && t.setSword) {
  const pad = t.buttons.find(b => b.kind === 'pad');
  const tick = async m => { const f0 = s._frame; let guard = 0; while (s._frame < f0 + m && guard++ < m * 6 + 6) await h.show(1); };
  // the Sword chosen and warm, nothing cut
  t.setSword(true); t.setRealm(1); t.setAbility(0); t.setArea(0.5); await tick(4);
  await measure('swordChosenIdle');
  // a held ability: a realm-I One Line stroke held (the blade, the pending line)
  t._castBegin(performance.now(), pad.cx, pad.cy); t.cast.moved = true;
  { let k = 0; while (!s.held && k++ < 8) await h.show(1); }
  for (let i = 0; i < 4; i++) { g.camera.yaw += 0.04; await tick(1); }
  await measure('heldOneLine');
  t._castEnd(Math.max(performance.now(), t.cast.since + 400)); await tick(6);
  // a whole-map line: a realm-II Heaven Splitter at the whole map, tapped, measured while it carves and after
  g.camera.yaw += 1.2; t.setRealm(2); t.setAbility(0); t.setArea(1.0); await tick(2);
  t._castBegin(performance.now(), pad.cx, pad.cy); { let k = 0; while (!s.held && k++ < 8) await h.show(1); } t._castEnd(t.cast.since + 100);
  await tick(14);
  await measure('wholeMapLineCarving');
  await tick(10);
  await measure('wholeMapLineAfter');
  t.setSword(false);
  out.records = s.count;
}
return out;
