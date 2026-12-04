// cut -> Reset; cut -> Time power's rewind; whole-map Leveller -> a second cut during its 8-frame spread
const st = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0, only = (new URLSearchParams(location.search).get('only') || 'reset,rewind,level').split(',');
g.pause(true);
await h.stand(st[0], st[1], yaw0, 0.35, 7); await tick(2);
const splitMid = () => { for (let i = s.count - 1; i >= 0; i--) { const r = rec(i); if (r.kind === 0 && r.half > 6) return { i, mx: (r.x0 + r.x1) / 2, mz: (r.z0 + r.z1) / 2, r }; } return null; };
const probe = async m => ({ H: await Hmin(m.mx, m.mz, 3), solid: +g.map.solidAt(m.mx, m.mz).toFixed(2), floorAt: +s.floorAt(m.mx, m.mz, g.map.solidAt(m.mx, m.mz), true).toFixed(2) });
if (only.includes('reset') && left() > 60000) {
  const o = out.reset = {};
  choose(2, 0, 0.7); await tap(16);
  const m = splitMid(); o.rec = m && m.r; if (m) o.afterCut = { ...(await probe(m)), ...cutsState() };
  await h.shot('reset-cut');
  document.querySelector('#menu [data-act="reset"]').click();
  g.pause(true); await tick(3);
  if (m) o.afterReset = { ...(await probe(m)), ...cutsState(), nFx: s.nFx, active: s.active, realm: s.realm, ability: s.ability, uiRealm: t.realm, uiAbility: t.ability };
  await h.shot('reset-after');
  // a tap, then Reset during the realm-II intent (before the strike lands)
  choose(2, 0, 0.7); const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); await tick(1); t._castEnd(t.cast.since + 100); await tick(1);
  o.intentOn = s._due.on; document.querySelector('#menu [data-act="reset"]').click(); g.pause(true); await tick(8);
  o.afterResetInIntent = { ...cutsState(), due: s._due.on, err: errs() };
}
if (only.includes('rewind') && left() > 120000) {
  const o = out.rewind = {};
  await h.stand(st[0], st[1], yaw0, 0.35, 7); await tick(1);
  choose(2, 0, 0.6); await tap(16);       // ~150 m Heaven Splitter
  const m = splitMid(); o.rec = m && m.r; if (!m) { o.err = 'no cut'; } else {
    o.afterCut = { ...(await probe(m)), ...cutsState() };
    // the Time power, aimed at the middle of the cut, slid toward the eye: Rewind, held
    t.setSword(false); t.setSel(8); t.setArea(0.75);
    // aim: look at the cut's middle
    g.camera.yaw = Math.atan2(m.mx - P.x, -(m.mz - P.z)); g.camera.pitch = 0.5; await tick(1);
    const pd = pad(); t._castBegin(performance.now(), pd.cx, pd.cy); t._castMove(pd.cx, pd.cy + t.padR * 1.2);
    const tr = [];
    for (let k = 0; k < 45 && left() > 60000; k++) { await tick(1); if (k % 5 === 0) { const j = splitMid(); tr.push({ k, form: g.powers.form, heal: j ? j.r.heal : 'gone', count: s.count, b: [g.powers.b[3], +g.powers.b[6].toFixed(2), g.powers.b[7], +g.powers.b[2].toFixed(0)] }); if (!j) break; } }
    t._castEnd(performance.now()); await tick(4);
    o.trace = tr; o.afterRewind = { ...(await probe(m)), ...cutsState() };
    await h.shot('rewind-after');
  }
}
if (only.includes('level') && left() > 120000) {
  const o = out.level = {};
  document.querySelector('#menu [data-act="reset"]').click(); g.pause(true); await tick(2);
  await h.stand(st[0], st[1], yaw0, 0.35, 7); await tick(1);
  // a high point near: the highest ground within 600 m
  let hx = P.x, hz = P.z, hy = -1e9; for (let a = 0; a < 64; a++) for (let d = 100; d <= 600; d += 50) { const x = P.x + Math.cos(a / 64 * 6.283) * d, z = P.z + Math.sin(a / 64 * 6.283) * d; const y = g.map.solidAt(x, z); if (y > hy) { hy = y; hx = x; hz = z; } }
  o.high = { hx, hz, hy };
  choose(2, 1, 1.0);
  const tr = []; const c0 = s.count;
  const pd = pad(); t._castBegin(performance.now(), pd.cx, pd.cy); await waitHeld(); t._castEnd(t.cast.since + 100);
  for (let k = 0; k < 30 && s.count === c0; k++) await tick(1);
  const L = s.count ? rec(s.count - 1) : null; o.levelRec = L;
  tr.push({ k: 'struck', count: s.count, q: E.cuts.qCount, carve: E.cuts.stats.carveFrames, tiles: E.cuts.stats.tiles });
  // mid-way through the 8 frames: a Piercing Bore (realm I: no intent) at the aim, and a One Line
  choose(1, 2, 0.5); await tap(1); tr.push({ k: 'bore', count: s.count, q: E.cuts.qCount, carve: E.cuts.stats.carveFrames });
  const bore = rec(s.count - 1); o.bore = bore;
  for (let k = 0; k < 14; k++) { await tick(1); tr.push({ k, count: s.count, q: E.cuts.qCount, carve: E.cuts.stats.carveFrames, tiles: E.cuts.stats.tiles, rules: E.cuts.stats.rules }); if (!E.cuts.qCount && k > 2) break; }
  o.trace = tr;
  if (bore && bore.kind === 2) o.atBore = { H: await Hmin(bore.x0, bore.z0, 1), solid: +g.map.solidAt(bore.x0, bore.z0).toFixed(1), y: bore.y, depth: bore.depth, levelY: L && L.y, floorAt: +s.floorAt(bore.x0, bore.z0, g.map.solidAt(bore.x0, bore.z0), true).toFixed(1) };
  if (L) {
    o.atHigh = { H: await Hmin(hx, hz, 2), solid: +hy.toFixed(1), levelY: L.y, floorAt: +s.floorAt(hx, hz, hy, true).toFixed(1) };
    const H = await h.read('H'), n = g.map.n; let above = 0, tot = 0, worst = -1e9, wi = 0; for (let j = 8; j < n - 8; j += 7) for (let i = 8; i < n - 8; i += 7) { tot++; const v = H[j * n + i]; if (v > L.y + 0.5) { above++; if (v - L.y > worst) { worst = v - L.y; wi = j * n + i; } } }
    o.cellsAboveLevel = { above, tot, worst: +worst.toFixed(1), at: [(wi % n) * g.map.cell, Math.floor(wi / n) * g.map.cell] };
  }
  await h.shot('level-after');
  o.err = errs();
}
return out;
