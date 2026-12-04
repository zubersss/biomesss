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
