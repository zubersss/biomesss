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
// in a village, with the real Sword and the real frame loop: a person, a house and a tree cut by One Line taps
const F = g.folk; if (!F) return 'no folk';
g.pause(true); await tick(2);
let v = F.villages.find(v => v.on);
if (!v) { const vv = F.villages.slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; await h.stand(vv.x + 30, vv.z + 30, 0, 0.3, 7); await tick(4); v = F.villages.find(v => v.on); }
if (!v) return 'no village awake';
const doors = []; { const orig = F.happened.bind(F); F.happened = w => { const r = orig(w); doors.push({ kind: w.kind, from: w.fromPlayer, harm: w.harm, hurt: w.hurt ? w.hurt.length : 0, r: +(w.r || 0).toFixed(1), seen: r.seen, learned: r.learned, blamed: r.blamed }); return r; }; }
const news = []; { const tEl = document.getElementById('toast'); new MutationObserver(() => news.push(tEl.textContent)).observe(tEl, { childList: true, characterData: true, subtree: true }); }
const vs = () => ({ angry: +(v.angry || 0).toFixed(1), fear: +(v.fear || 0).toFixed(1), knows: !!v.knows, knowers: v.people ? v.people.filter(c => c.knows).length : -1, hostile: F.creatures.filter(c => c.village === v && c.state === 'hostile').length, fNews: F.news.slice() });
const calm = () => { v.fear = 0; v.angry = 0; for (const c of F.creatures) { if (c.gone) continue; c.state = 'calm'; c.t = 9; c.vx = c.vz = 0; c.gx = c.x; c.gz = c.z; } };
const halvesOn = () => F._cut.halves.filter(q => q.on).map(q => ({ mode: q.mode, P: Array.from(q.P).slice(0, 3).map(x => +x.toFixed(1)), age: +(q.age || 0).toFixed(1) }));
const faceTo = (x, z, d, back = 0) => { const a = Math.atan2(P.x - x, P.z - z); return a; };
// stand at distance d from (x, z), on the side toward (fx, fz), looking at it
const standAt = async (x, z, d, fromA) => { const px = x + Math.sin(fromA) * d, pz = z - Math.cos(fromA) * d; const yaw = Math.atan2(x - px, -(z - pz)); await h.stand(px, pz, yaw, 0.3, 6); g.camera.yaw = yaw; g.player.yaw = yaw; };
choose(1, 0, 0.5);
// ---- 1. a person, facing the player, 6 m ahead
if (left() > 200000) {
  calm();
  const p = F.creatures.filter(c => c.K.person && !c.gone && !c.hidden && c.village === v).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
  await standAt(p.x, p.z, 6, 0.7); p.vx = p.vz = 0;
  p.yaw = Math.atan2(P.x - p.x, -(P.z - p.z)); // (a guess at the convention; both are logged)
  await tick(2);
  const o = out.person = { before: vs(), pos: [+p.x.toFixed(1), +p.z.toFixed(1)], player: [+P.x.toFixed(1), +P.z.toFixed(1)], eye: p.eye, d0: doors.length, h0: halvesOn().length };
  await tap(2);
  o.justAfter = { gone: !F.creatures.includes(p) || p.gone, halves: halvesOn(), doors: doors.slice(o.d0), state: vs(), events: evLog.slice(-4) };
  await h.shot('person-0');
  await tick(25);
  o.later = { halves: halvesOn(), state: vs(), news: news.slice(), hostileNear: F.creatures.filter(c => c.state === 'hostile').length };
  await h.shot('person-3s');
}
// ---- 2. a house
if (left() > 150000) {
  calm();
  const hs = v.houses.filter(h => !h.cut && (h.damage || 0) < 0.3).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
  await standAt(hs.x, hs.z, (hs.rad || 4) + 3, 2.2); await tick(2);
  const o = out.house = { before: { cut: !!hs.cut, damage: hs.damage, rad: hs.rad }, d0: doors.length, hh0: F._cut.houseHalves.filter(q => q.on).length };
  await tap(2);
  o.justAfter = { cut: !!hs.cut, houseHalves: F._cut.houseHalves.filter(q => q.on).length, doors: doors.slice(o.d0), state: vs() };
  await h.shot('house-0');
  await tick(30);
  o.later = { cut: !!hs.cut, damage: hs.damage, houseHalves: F._cut.houseHalves.filter(q => q.on).map(q => ({ mode: q.mode, x: +q.x.toFixed(1) })), state: vs(), news: news.slice() };
  await h.shot('house-3s');
}
// ---- 3. a tree
if (left() > 100000) {
  const Pl = E.plants, D = Pl._data; let best = -1, bd = 1e9;
  for (const K of Pl.kinds) { if (!(K.reach > 1000)) continue; for (let c = 0; c < K.chunks.length / 4; c++) { const a = K.chunks[c * 4], e = a + K.chunks[c * 4 + 1]; for (let i = a; i < e; i++) { if (D[i * 4 + 2] <= 0) continue; const d = Math.hypot(D[i * 4] - P.x, D[i * 4 + 1] - P.z); if (d < bd && d > 10) { bd = d; best = i; } } } }
  if (best < 0) out.tree = 'no tree'; else {
    const tx = D[best * 4], tz = D[best * 4 + 1];
    await standAt(tx, tz, 5, 1.0); await tick(2);
    const hits0 = Pl.cutStats.hits, o = out.tree = { at: [+tx.toFixed(1), +tz.toFixed(1)], dist: +bd.toFixed(0), size0: D[best * 4 + 2], d0: doors.length, stats0: JSON.parse(JSON.stringify(Pl.cutStats)) };
    await tap(2);
    o.justAfter = { hits: Pl.cutStats.hits - hits0, size: D[best * 4 + 2], cutTrees: (Pl.cutTrees || []).length, stats: JSON.parse(JSON.stringify(Pl.cutStats)), doors: doors.slice(o.d0) };
    await h.shot('tree-0');
    await tick(40);
    o.later = { size: D[best * 4 + 2], stats: JSON.parse(JSON.stringify(Pl.cutStats)) };
    await h.shot('tree-4s');
  }
}
out.doorsAll = doors; out.err = errs();
return out;
