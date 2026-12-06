// The Sword's cut through what stands on the land (sword-things; DESIGN.md 9 and 12): people, animals, houses, shots
// and trees cut along the stroke, and folk-blame's door told once per event. Until sword-core lands this sets a plain
// stand-in Sword (the fields of sword-common.txt section 2) on __game.powers.sword and __game.world.sword and writes
// its events by hand; it clears nEvents itself each frame (the real tick does).
// node tools/phys.cjs tools/tests/sword-things.js --url "?place=prairie&nogov" --out shots/st.png --w 1204 --h 540
// (&only=a,b runs some parts: line, crescent, trees, level, ward, iaido, bore, again, door, cost, move, pool, knock2,
// wake, cleft, strokes, reset)
const F = g.folk; if (!F) return 'no folk';
const E = g.engine, map = g.map, sim = E.sim, out = {};
const only = (new URLSearchParams(location.search).get('only') || '').split(',').filter(Boolean), want = p => !only.length || only.includes(p);
g.pause(true);
E.parts.figure = false;
// (&nocompile: after load, nothing may be compiled or created while the cuts are drawn: every creating call of the
// device is counted from here on, and listed at the end)
const made = [];
if (location.search.includes('nocompile')) {
  const dev = g.gpu.device;
  for (const fn of ['createShaderModule', 'createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createBindGroupLayout', 'createPipelineLayout', 'createBuffer', 'createTexture', 'createBindGroup', 'createSampler']) {
    const orig = dev[fn].bind(dev);
    dev[fn] = (...a) => { made.push(fn + ' ' + ((a[0] && a[0].label) || '')); return orig(...a); };
  }
} if (location.search.includes('nograss')) E.parts.grass = false;                  // (the pictures are of what is cut, not of the player)
const EVN = 24, REC = 16;
// ---- the stand-in Sword: records the folk stand on (shafts and level shelves), events written by hand
const recs = [];            // { kind: 'shaft' | 'level', x, z, r, y }
const standIn = {
  clock: 0, realm: 1, ability: 0, active: false, warm: 0, records: new Float32Array(512 * REC), count: 0, gen: 0, mitre: new Float32Array(1024),
  events: new Float32Array(16 * EVN), nEvents: 0, stamps: new Float32Array(256), nStamps: 0, cloudBase: Infinity, fx: new Float32Array(64 * 16), nFx: 0,
  pose: new Float32Array([0, 0, 0, 1]), post: new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]), cam: new Float32Array([1, 0, 0, 0]), ward: new Float32Array(4), push: new Float32Array(2),
  powers: g.powers, _t: { scale: 1, rewind: 0 },
  tick() {}, cast() { return ''; }, mark() {}, shift() {}, reset() {},
  floorAt(x, z, ground) {
    let y = ground;
    for (const r of recs) { const d = Math.hypot(x - r.x, z - r.z); if (d <= r.r) y = Math.min(y, r.kind === 'shaft' ? ground - r.depth : r.y); }
    return y;
  },
  pushOut() { return 0; }, aimAt(c) { return c.aim; }, timeAt() { return this._t; }, cuts() { return false; },
};
// (with sword-core in, its own Sword is used: events are written into it by hand, and its floor is widened by the
// test's shafts and shelves (the ground is not carved here); without it, the stand-in)
const real = !!(g.powers.sword && g.powers.sword.events && typeof g.powers.sword.floorAt === 'function');
const sw = real ? g.powers.sword : standIn;
if (real) { const own = sw.floorAt.bind(sw); sw.floorAt = (x, z, ground, all) => standIn.floorAt(x, z, own(x, z, ground, all)); sw.nEvents = 0; }
g.powers.sword = sw; g.world.sword = sw;
out.realSword = real;
F.cutLog = [];
function ev(o) {
  const e = sw.events, b = sw.nEvents++ * EVN; e.fill(0, b, b + EVN);
  e[b] = o.type ?? 1; e[b + 1] = -1; e[b + 2] = o.kind ?? 0; e[b + 3] = o.realm ?? 1;
  e[b + 4] = o.x0; e[b + 5] = o.z0; e[b + 6] = o.x1 ?? 0; e[b + 7] = o.z1 ?? 0; e[b + 8] = o.half ?? 0.15; e[b + 9] = o.depth ?? 12;
  e[b + 10] = o.y ?? 1e4; e[b + 11] = o.reach ?? 0; if (o.p) { e[b + 12] = o.p[0]; e[b + 13] = o.p[1]; e[b + 14] = o.p[2]; }
  e[b + 15] = o.delay ?? 0; if (o.n) { e[b + 16] = o.n[0]; e[b + 17] = o.n[1]; e[b + 18] = o.n[2]; }
  e[b + 19] = o.a0 ?? 1e4; e[b + 20] = o.a1 ?? 0; e[b + 21] = g.player.x; e[b + 22] = g.player.z; e[b + 23] = o.flags ?? 0;
}
// a One Line through (x, z) along (dx, dz), 2 m either side
const line = (x, z, dx, dz, o = {}) => { const l = Math.hypot(dx, dz); ev({ kind: 0, x0: x - dx / l * (o.len || 2), z0: z - dz / l * (o.len || 2), x1: x + dx / l * (o.len || 2), z1: z + dz / l * (o.len || 2), half: o.half ?? 0.15, y: map.solidAt(x, z) + 40, flags: o.flags || 0 }); };
// one frame of the folk (and the trees), the events read once, then gone; with sim, a simulation step too
async function step(n, simulate = false) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world, leap: { how: '' } });
    E.plants.cutTrees(sw, map, 1 / 30);
    sw.nEvents = 0; sw.ward[3] = sw.ward[3] === 2 ? 0 : sw.ward[3];
    if (simulate) await E.simulate(1, g.world);
    if ((i & 7) === 7) await new Promise(r => setTimeout(r, 0));
  }
}
const look = (px, pz, tx, tz, pitch = 0.15, dist = 7) => h.look(px, pz, Math.atan2(tx - px, -(tz - pz)), pitch, dist);
const halves = () => F._cut.halves.filter(q => q.on).length;
const shot = async name => { await h.shot(name); };
await step(8);
const v = F.villages.find(v => v.on); if (!v) return 'no village awake';
const people = () => F.creatures.filter(c => c.K.person && !c.gone && !c.hidden && c.village === v);
const st = F.state.get(v.id);
const calm = () => { v.fear = 0; v.angry = 0; for (const c of F.creatures) { if (c.gone) continue; c.state = 'calm'; c.hidden = false; c.inside = null; c.t = 9; c.vx = c.vz = 0; c.gx = c.x; c.gz = c.z; } };
const houses = v.houses.filter(h => h.style !== 4 && !h.cut && h.damage < 0.3);

// ---- 1. One Line through a person, a wolf and a house: halves along the exact line, still, then apart; rubble at 8 s
if (want('line')) {
  calm();
  const hs = houses[0], p = people().sort((a, b) => Math.hypot(a.x - hs.x, a.z - hs.z) - Math.hypot(b.x - hs.x, b.z - hs.z))[0];
  p.x = hs.x + hs.rad + 3; p.z = hs.z; p.y = map.solidAt(p.x, p.z); p.yaw = 0;
  const wolf = F.spawn(11, p.x + 2.2, p.z + 0.5); wolf.yaw = 1.2; wolf.state = 'calm';
  const pop0 = st.pop, n0 = F.creatures.length;
  look(p.x + 0.6, p.z + 2.6, p.x + 0.6, p.z, 0.32, 1.8);
  await step(2);
  line(p.x, p.z, 1, 0.15); line(wolf.x, wolf.z, 0.2, 1); line(hs.x, hs.z, 0.3, 1, { len: 8 });
  await step(1);
  out.line = { dbg: F._cut.halves.filter(q => q.on).map(q => ({ fam: q.fam, pl: Array.from(q.pl).map(v => +v.toFixed(3)), P: Array.from(q.P).map(v => +v.toFixed(1)), mode: q.mode })),
    hh: F._cut.houseHalves.filter(q => q.on).map(q => ({ pl: Array.from(q.pl).map(v => +v.toFixed(3)), x: +q.x.toFixed(1), mode: q.mode })), halves: halves(), personGone: !F.creatures.includes(p), wolfGone: !F.creatures.includes(wolf), houseCut: !!hs.cut, popDown: pop0 - st.pop, creatures: n0 - F.creatures.length,
    doors: F.cutLog.length, door0: F.cutLog[0] };
  await shot('line-0');
  await step(14);
  await shot('line-05');
  await step(75);
  await shot('line-3');
  { const a = hs.yaw + 0.6, d = Math.max(hs.w, hs.d) + 5; look(hs.x + Math.sin(a) * d, hs.z - Math.cos(a) * d, hs.x, hs.z, 0.3, 4); }
  await shot('line-house');
  await step(160);
  out.line.rubble = { cut: !!hs.cut, damage: hs.damage };
  look(hs.x + 9, hs.z + 9, hs.x, hs.z, 0.2, 7);
  await shot('house-rubble');
}

// ---- 2. A Crescent at 1.1 m through a group of 20 (20 bodies, the tops sliding off), and through a house (the roof slides off)
if (want('crescent')) {
  calm();
  const hs = houses[1] || houses[0], cx = hs.x + hs.rad + 9, cz = hs.z + 2, gy = map.solidAt(cx, cz);
  // (room in the creatures' slots: herds far off go)
  for (const c of F.creatures) if (!c.village && Math.hypot(c.x - g.player.x, c.z - g.player.z) > 120) c.gone = true;
  await step(1);
  const group = [];
  for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, r = 2 + (i % 3) * 1.6, c = F.spawn(i % 4 === 2 ? 2 : 0, cx + Math.cos(a) * r, cz + Math.sin(a) * r, { village: v }); if (c) { c.yaw = a; group.push(c); } }
  look(cx + 1, cz + 7, cx, cz, 0.35, 3);
  await step(2);
  const h0 = halves(), cut0 = F._cut.stats.cut;
  ev({ kind: 1, x0: cx, z0: cz, half: 8, y: gy + 1.1, a0: 0, a1: 6.2832 });
  ev({ kind: 1, x0: hs.x, z0: hs.z, half: 6, y: hs.y + hs.hh * 0.7, a0: 0, a1: 6.2832 });
  await step(1);
  out.crescent = { group: group.length, cut: F._cut.stats.cut - cut0, bodies: (halves() - h0) / 2, liveHalves: halves(), houseCut: !!hs.cut, houseHalves: F._cut.houseHalves.filter(q => q.on).length };
  await step(20);
  await shot('crescent-07');
  { const a = hs.yaw + 0.5, d = Math.max(hs.w, hs.d) + 5; look(hs.x + Math.sin(a) * d, hs.z - Math.cos(a) * d, hs.x, hs.z, 0.25, 4); }
  await step(20);
  await shot('crescent-house');
}

// ---- 3. Trees: a Crescent through a wood (stumps with rings, tops falling) and an upright One Line through a tree
if (want('trees')) {
  const P = E.plants, D = P._data, ki = P.kinds.findIndex(k => k.reach > 1000);
  if (ki < 0) out.trees = 'no trees here';
  else {
    // a tree with the most others within 14 m, not far from the player
    const K = P.kinds[ki]; let best = -1, bd = -1;
    const all = []; for (let c = 0; c < K.chunks.length / 4; c++) { const a = K.chunks[c * 4], e = a + K.chunks[c * 4 + 1]; for (let i = a; i < e; i++) if (D[i * 4 + 2] > 0 && map.inside(D[i * 4], D[i * 4 + 1], 80) && Math.hypot(D[i * 4] - g.player.x, D[i * 4 + 1] - g.player.z) < 600) all.push(i); }
    for (let t = 0; t < all.length; t += Math.max(1, all.length >> 9)) { const i = all[t]; let n = 0; for (const j of all) if (Math.hypot(D[j * 4] - D[i * 4], D[j * 4 + 1] - D[i * 4 + 1]) < 14) n++; if (n > bd) { bd = n; best = i; } }
    const tx = D[best * 4], tz = D[best * 4 + 1], gy = map.solidAt(tx, tz);
    look(tx + 2, tz + 18, tx, tz, 0.15, 5);
    await step(4, true);
    const hits0 = P.cutStats.hits;
    ev({ kind: 1, x0: tx + 1, z0: tz + 1, half: 14, y: gy + 1.1, a0: 0, a1: 6.2832 });
    await step(1);
    await step(3);
    const cutN = P.cutStats.hits - hits0;
    await shot('trees-03');
    await step(45);
    await shot('trees-2');
    // an upright One Line through a tree not yet cut
    let j = -1; bd = 1e9;
    for (let c = 0; c < K.chunks.length / 4; c++) { const a = K.chunks[c * 4], e = a + K.chunks[c * 4 + 1]; for (let i = a; i < e; i++) { if (D[i * 4 + 2] <= 0) continue; const d = Math.hypot(D[i * 4] - tx, D[i * 4 + 1] - tz); if (d > 20 && d < bd) { bd = d; j = i; } } }
    if (j >= 0) {
      const ux = D[j * 4], uz = D[j * 4 + 1];
      look(ux + 2, uz + 11, ux, uz, 0.12, 5);
      await step(2);
      line(ux, uz, 1, 0.1, { half: 0.3 });
      await step(50);
      await shot('tree-upright');
    }
    out.trees = { cutByCrescent: cutN, uploads: P.cutStats.uploads, pieces: P._nPieces, stumps: P.nStumps, cutDraws: P.cutDraws, counts: Array.from(P._countK).slice(0, P.kinds.length),
      sizes: P.cutTreesList.filter(T => T.on).map(T => [T.i, D[T.i * 4 + 2], +(T.ax - E.worldPos[0] - tx).toFixed(1), +(T.az - E.worldPos[1] - tz).toFixed(1), T.pl[1], +T.pl[3].toFixed(2), T.falls[1], +T.t.toFixed(2)]) };
  }
}

// ---- 4. A Leveller under a hilltop house and its folk: the house drops onto the shelf as rubble, the folk onto it
if (want('level')) {
  calm();
  const hs = houses[2] || houses[0], y = hs.y - 2.5, folk = people().filter(c => Math.hypot(c.x - hs.x, c.z - hs.z) < 20);
  recs.push({ kind: 'level', x: hs.x, z: hs.z, r: 22, y });
  look(hs.x + 10, hs.z + 14, hs.x, hs.z, 0.3, 5);
  const cut0 = F._cut.stats.cut;
  ev({ kind: 1, x0: hs.x, z0: hs.z, half: 22, y, a0: 0, a1: 6.2832, realm: 2 });
  await step(1);
  out.level = { houseY: +(hs.y - y).toFixed(2), damage: hs.damage, houseCut: !!hs.cut, folkCut: F._cut.stats.cut - cut0, inAir: folk.filter(c => c.air).length, near: folk.length };
  await step(40);
  out.level.landed = folk.filter(c => !c.gone && Math.abs(c.y - y) < 0.6).length;
  await shot('leveller');
  recs.length = 0;
}

// ---- 5. The ward held over a spearman's spear: the spear is cut in two and falls
if (want('ward')) {
  calm();
  const sp = F.spawn(2, g.player.x + 20, g.player.z + 30, { village: v }); sp.y = map.solidAt(sp.x, sp.z);
  const px = sp.x + 16, pz = sp.z;
  look(px + 1, pz + 3, px - 4, pz, 0.2, 3);
  F._launch(1, sp.x, sp.y + 1.5, sp.z, px, g.player.y + 1.1, pz, 21, sp);
  const s0 = F._cut.stats.shots;
  sw.ward[0] = px; sw.ward[1] = pz; sw.ward[2] = 6; sw.ward[3] = 1;
  const trace = [];
  for (let i = 0; i < 40 && F._cut.stats.shots === s0; i++) { await step(1); const s = F.shots.find(q => q.by === sp); if (s && i % 5 === 0) trace.push([+(s.x - px).toFixed(1), +(s.z - pz).toFixed(1), +s.y.toFixed(1), s.stuck]); }
  out.wardTrace = trace;
  sw.ward[3] = 0;
  out.ward = { shotsCut: F._cut.stats.shots - s0, pieces: F._cut.shotHalves.filter(q => q.on).length, wardDoors: F._cut.stats.wardDoors, hits: F.hits.length };
  await step(60);
  { const q = F._cut.shotHalves.filter(q => q.on).pop(); if (q) look(q.row[0] + 1.2, q.row[2] + 1.6, q.row[0], q.row[2], 0.55, 1.4); }
  await shot('ward-spear');
  out.wardPieces = F._cut.shotHalves.filter(q => q.on).map(q => [+(q.row[0] - g.player.x).toFixed(1), +(q.row[1] - map.solidAt(q.row[0], q.row[2])).toFixed(2), +(q.row[2] - g.player.z).toFixed(1), q.row[3], q.stuck, +q.row[7].toFixed(2), Array.from(q.pl).map(v => +v.toFixed(2))]);
  out.wardDrawn = E.folk._cutN[4];
}

// ---- 6. Iaido: one slash plane through a line of creatures; nothing moves for 0.6 s, then all fall together
if (want('iaido')) {
  calm();
  const x0 = g.player.x + 6, z0 = g.player.z + 6, gy = map.solidAt(x0, z0);
  for (const c of F.creatures) if (!c.village && Math.hypot(c.x - g.player.x, c.z - g.player.z) > 120) c.gone = true;
  await step(1);
  const row = []; for (let i = 0; i < 5; i++) { const c = F.spawn(i % 2 ? 0 : 15, x0 + i * 2.2, z0 + (i % 2) * 0.6, { village: v }); if (c) { c.yaw = i * 0.7; row.push(c); } }
  look(x0 + 4, z0 + 6, x0 + 4, z0, 0.25, 3);
  await step(2);
  // (tilted 25 degrees about the path, rising to the right)
  const a = 25 * Math.PI / 180, n = [0, Math.cos(a), -Math.sin(a)];
  ev({ type: 4, kind: 0, x0: x0 - 2, z0, x1: x0 + 11, z1: z0, reach: 2, p: [x0, gy + 1.1, z0], n, delay: 0.6, half: 0 });
  await step(12);
  out.iaido = { row: row.length, cut: row.filter(c => c.gone).length, still: F._cut.halves.filter(q => q.on && q.t < q.delay).length };
  await shot('iaido-04');
  await step(18);
  await shot('iaido-1');
}

// ---- 7. Folk walking into a drawn bore fall in
if (want('bore')) {
  calm();
  const c = people()[0], bx = c.x + 1.5, bz = c.z;
  recs.push({ kind: 'shaft', x: bx, z: bz, r: 1.4, depth: 6 });
  c.gx = bx + 6; c.gz = bz; c.vx = 1.3; c.vz = 0; c.yaw = Math.PI / 2; c.state = 'calm'; c.t = 9;
  const y0 = c.y;
  for (let i = 0; i < 45; i++) { if (!c.air) { c.x = Math.min(c.x + 0.06, bx); c.z = bz; } await step(1); }
  out.bore = { fell: +(y0 - c.y).toFixed(2), air: c.air };
  look(bx + 4, bz + 5, bx, bz, 0.5, 5);
  await shot('bore');
  recs.length = 0;
}

// ---- 8. A second stroke through a wolf's halves splits them again; through a person's halves it knocks them
if (want('again')) {
  calm();
  const x = g.player.x + 8, z = g.player.z - 6;
  const w = F.spawn(11, x, z), p = F.spawn(0, x + 4, z, { village: v });
  w.yaw = 0; p.yaw = 0;
  await step(1);
  line(w.x, w.z, 0, 1); line(p.x, p.z, 0, 1);
  await step(30);
  const n1 = halves(), k1 = F._cut.stats.knocked;
  line(w.x + 0.3, w.z, 1, 0, { len: 3 }); line(p.x, p.z + 0.2, 1, 0, { len: 3 });
  await step(1);
  out.again = { halvesBefore: n1, halvesAfter: halves(), split: F._cut.halves.filter(q => q.on && (q.pl2[0] || q.pl2[1] || q.pl2[2])).length, knocked: F._cut.stats.knocked - k1 };
  look(x + 2, z + 5, x + 2, z, 0.35, 3);
  await step(14);
  await shot('again');
}

// ---- 9. The door: once per event; a whole-map line's ends clipped to the window; a 30 degree sector's bisector stroke
if (want('door')) {
  F.cutLog.length = 0;
  const x = g.player.x, z = g.player.z, S = map.size;
  ev({ kind: 0, x0: x + 5, z0: z + 5, x1: x + 25, z1: z + 15, half: 7.5, y: 1e4, flags: 8 });               // F_INFINITE
  ev({ kind: 1, x0: x, z0: z, half: 60, y: map.solidAt(x, z) + 30, a0: 0.3, a1: 30 * Math.PI / 180 });       // a 30 degree sector
  ev({ kind: 2, x0: x + 3, z0: z + 3, half: 1.2, depth: 6, y: map.solidAt(x, z) + 3 });                     // a bore
  sw.ward[0] = x; sw.ward[1] = z; sw.ward[2] = 6; sw.ward[3] = 0;
  await step(1);
  const L = F.cutLog;
  const inWin = e => e.x0 >= -0.01 && e.x0 <= S + 0.01 && e.z0 >= -0.01 && e.z0 <= S + 0.01 && e.x >= -0.01 && e.x <= S + 0.01 && e.z >= -0.01 && e.z <= S + 0.01;
  const onEdge = e => [e.x0, e.z0, e.x, e.z].filter(v => Math.abs(v) < 0.01 || Math.abs(v - S) < 0.01).length >= 2;
  const sec = L[1];
  out.door = { calls: L.length, line: L[0] && { inWindow: inWin(L[0]), onEdges: onEdge(L[0]) }, sector: sec && { r: +sec.r.toFixed(2), want: +(60 * Math.sin(15 * Math.PI / 180)).toFixed(2), len: +Math.hypot(sec.x - sec.x0, sec.z - sec.z0).toFixed(1) },
    shaft: L[2] && { r: L[2].r, hasStart: Number.isFinite(L[2].x0) } };
}
// ---- 10. Costs: CPU of the folk's frame with no halves and with a full pool; a whole-map line's tree cuts; draws
if (want('cost')) {
  const ctx = { dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world, leap: { how: '' } };
  const time = (fn, n) => { const t0 = performance.now(); for (let i = 0; i < n; i++) fn(); return +((performance.now() - t0) / n).toFixed(3); };
  F._cut.clear();
  const idle = time(() => F.update(ctx), 60);
  for (let i = 0; i < 24; i++) { const c = F.spawn(0, g.player.x + 10 + (i % 6) * 2, g.player.z + 10 + Math.floor(i / 6) * 2, { village: v }); }
  await step(1);
  ev({ kind: 1, x0: g.player.x + 15, z0: g.player.z + 13, half: 12, y: map.solidAt(g.player.x + 15, g.player.z + 13) + 1.1, a0: 0, a1: 6.2832 });
  F.update(ctx); sw.nEvents = 0; await step(30);
  for (let i = 0; i < 24; i++) F.spawn(0, g.player.x + 10 + (i % 6) * 2, g.player.z + 30 + Math.floor(i / 6) * 2, { village: v });
  ev({ kind: 1, x0: g.player.x + 15, z0: g.player.z + 33, half: 12, y: map.solidAt(g.player.x + 15, g.player.z + 33) + 1.1, a0: 0, a1: 6.2832 });
  const tCut = time(() => F.update(ctx), 1); sw.nEvents = 0;
  const full = time(() => F.update(ctx), 60);
  const fillT = time(() => F.fill(E.folk, g.camera), 60);
  const bodiesT = time(() => F._cut.bodies(1 / 30, sw), 200), severT = time(() => F._cut.sever(ctx, sw), 200), cutFillT = time(() => F._cut.fill(E.folk, sw), 200);
  const wb = time(() => E.device.queue.writeBuffer(E.folk.bCutPeople, 0, E.folk._cutP, 0, 48 * 52), 200);
  out.costParts = { bodiesT, severT, cutFillT, writeBuffer10KB: wb };
  E.folk.prepare(g.camera, 540);
  const prepT = time(() => E.folk._prepareCut(g.camera), 60);
  // a whole-map line across the window through the player's spot
  const P = E.plants, q0 = P.cutStats.queued;
  ev({ kind: 0, x0: g.player.x, z0: g.player.z - 10, x1: g.player.x + 1, z1: g.player.z + 10, half: 7.5, y: 1e4, flags: 8 });
  // (once to warm the code up, then measured on a second line 60 m on)
  const coldMs = time(() => P.cutTrees(sw, map, 1 / 30), 1); sw.nEvents = 0; let coldWorst = coldMs; for (let i = 0; i < 40; i++) coldWorst = Math.max(coldWorst, time(() => P.cutTrees(sw, map, 1 / 30), 1)); out.coldEventMs = coldMs; out.coldWorstMs = coldWorst;
  ev({ kind: 0, x0: g.player.x + 60, z0: g.player.z - 10, x1: g.player.x + 61, z1: g.player.z + 10, half: 7.5, y: 1e4, flags: 8 });
  const tFind = time(() => P.cutTrees(sw, map, 1 / 30), 1); sw.nEvents = 0;
  const tNext = time(() => P.cutTrees(sw, map, 1 / 30), 1);
  let frames = 0;
  let worst = Math.max(tFind, tNext); const per = [];
  // (a control: the same moments, a fixed small piece of plain work that allocates nothing; pauses of the page show in
  // it as much as in the trees' work)
  let ctrl = 0, acc = 0; const control = () => { const t0 = performance.now(); for (let i = 0; i < 20000; i++) acc += Math.sqrt(i); ctrl = Math.max(ctrl, performance.now() - t0); };
  while ((P._qN > 0 || P._scans.some(S => S.on)) && frames < 400) { control(); const t0 = performance.now(); P.cutTrees(sw, map, 1 / 30); const d = performance.now() - t0; control(); worst = Math.max(worst, d); per.push(d); frames++; }
  per.sort((a, b) => a - b); out.medianFrameMs = per.length ? +per[per.length >> 1].toFixed(2) : 0; out.worstFrameMs = +worst.toFixed(2); out.controlWorstMs = +ctrl.toFixed(2); out.frames = frames; 
  const tIdleTrees = time(() => P.cutTrees(sw, map, 1 / 30), 60);
  await h.show(2);
  out.cost = { folkUpdateMs: { noHalves: idle, cutFrame: tCut, with48Halves: full }, fillMs: fillT, prepareCutMs: prepT, halves: halves(), twinsDrawn: Array.from(E.folk._cutN),
    wholeMapLine: { findMs: tFind, nextFrameMs: tNext, trees: P.cutStats.queued - q0, framesToTake: frames + 1, uploads: P.cutStats.uploads, idleMs: tIdleTrees, pieces: P._nPieces, treeDraws: P.cutDraws },
    bytesPerFrame: { people: E.folk._cutN[0] * 208, animals: (E.folk._cutN[1] + E.folk._cutN[2]) * 128, houses: E.folk._cutN[3] * 96, shots: E.folk._cutN[4] * 64 } };
}
// ---- 11. A whole-map line's queued trees survive a window move: none stands whole again
if (want('move')) {
  const P = E.plants, wp = E.worldPos;
  ev({ kind: 0, x0: g.player.x + 60, z0: g.player.z - 10, x1: g.player.x + 61, z1: g.player.z + 10, half: 7.5, y: 1e4, flags: 8 });
  P.cutTrees(sw, map, 1 / 30); sw.nEvents = 0;
  for (let i = 0; i < 40 && P._qN < 600; i++) P.cutTrees(sw, map, 1 / 30, true);
  // what waits in the queue now (world places), and what is still being searched
  const waiting = []; for (let n = 0; n < P._qN; n++) { const j = ((P._qHead + n) % 16384) * 14; waiting.push([P._queue[j], P._queue[j + 12], P._queue[j + 13]]); }
  const w0 = [wp[0], wp[1]];
  g.player.x += 380; g.player.z += 60;
  out.hasStream = !!g.stream;
  for (let i = 0; i < 600 && wp[0] === w0[0] && wp[1] === w0[1]; i++) { g.follow(); await new Promise(r => setTimeout(r, 50)); }
  const moved = wp[0] !== w0[0] || wp[1] !== w0[1];
  let frames = 0; while ((P._qN > 0 || P._scans.some(S => S.on)) && frames < 600) { P.cutTrees(sw, map, 1 / 30); frames++; }
  let standing = 0, gone = 0, checked = 0;
  for (const [ki, ax, az] of waiting) {
    const x = ax - wp[0], z = az - wp[1]; if (!map.inside(x, z, 2)) { gone++; continue; }
    const i = P._find(ki, x, z); if (i < 0) { gone++; continue; } checked++;
    if (P._data[i * 4 + 2] > 0) standing++;
  }
  out.move = { moved, by: [wp[0] - w0[0], wp[1] - w0[1]], waiting: waiting.length, checked, outOfWindow: gone, standing, frames };
}
// ---- 12. (review things-1) A whole-map upright line through more trees than the pool holds: no tree is lost
// standing; a stump row of an upright cut is a half lying at its final angle
if (want('pool')) {
  const P = E.plants, h0 = P.cutStats.hits;
  for (let b = 0; b < 2; b++) {
    for (let j = 0; j < 12; j++) ev({ kind: 0, x0: g.player.x - 400 + (b * 12 + j) * 37, z0: g.player.z - 10, x1: g.player.x - 399 + (b * 12 + j) * 37, z1: g.player.z + 10, half: 7.5, y: 1e4, flags: 8 });
    P.cutTrees(sw, map, 1 / 30); sw.nEvents = 0;
  }
  let frames = 0; while ((P._qN > 0 || P._scans.some(S => S.on)) && frames < 3000) { P.cutTrees(sw, map, 1 / 30); frames++; }
  for (let i = 0; i < 90; i++) P.cutTrees(sw, map, 1 / 30);
  let frozen = 0, lying = 0, level = 0;
  for (let s = 0; s < P.nStumps; s++) { if (P._stumpKi[s] < 0) continue; const R = P._stumpRow, o = s * 20; if (R[o + 5] > 0.3) level++; else if (R[o + 9] > 1.3) lying++; else frozen++; }
  out.pool = { hits: P.cutStats.hits - h0, frames, pool: P.cutTreesList.filter(T => T.on).length, stumps: P.nStumps, uprightLying: lying, levelStumps: level, frozenUpright: frozen };
}

// ---- 13. (review things-2) A second stroke 0.1 s after the first, while the halves are still: they still topple
if (want('knock2')) {
  calm();
  const p = F.spawn(0, g.player.x + 8, g.player.z + 8, { village: v }); p.yaw = 0; p.state = 'calm';
  await step(1);
  ev({ kind: 0, x0: p.x - 6, z0: p.z, x1: p.x + 6, z1: p.z, half: 12, y: 1e4 });
  await step(3);
  ev({ kind: 0, x0: p.x - 6, z0: p.z + 8, x1: p.x + 6, z1: p.z + 8, half: 12, y: 1e4 });
  await step(150);
  const hs = F._cut.halves.filter(q => q.on && q.row[0] === p.x - 0 || (q.on && Math.abs(q.row[0] - p.x) < 0.01 && Math.abs(q.row[2] - p.z) < 0.01));
  out.knock2 = { halves: hs.length, upAxisY: hs.map(q => +q.M[4].toFixed(2)), modes: hs.map(q => q.mode) };
}

// ---- 14. (review things-4, spec-4) A house planed to rubble by a Leveller comes back on the shelf after its
// village sleeps and wakes; a cut through a village asleep is written into what befell it
if (want('wake')) {
  calm();
  const hs = v.houses.find(h => h.style !== 4 && !h.cut && h.damage < 0.3), y = hs.y - 3, idx = hs.i;
  recs.push({ kind: 'level', x: hs.x, z: hs.z, r: 60, y });
  ev({ kind: 1, x0: hs.x, z0: hs.z, half: 60, y, a0: 0, a1: 6.2832, realm: 2 });
  await step(1);
  const before = { y: +(hs.y - y).toFixed(2), damage: hs.damage };
  F._sleep(v);
  F._wake(v, v.lx, v.lz);
  const back = v.houses.find(h => h.i === idx);
  out.wake = { before, after: back ? { y: +(back.y - y).toFixed(2), damage: back.damage } : 'gone (a cut under it)' };
  // a village asleep, inside the window (this one, put to sleep)
  F._sleep(v);
  const asleep = v;
  if (asleep) {
    const x = asleep.x - map.world.x0, z = asleep.z - map.world.z0, gy = map.solidAt(x, z), a0 = F._cut.stats.asleep;
    const st0 = F.state.get(asleep.id); if (st0) st0.damage = [];
    ev({ kind: 1, x0: x, z0: z, half: 300, y: gy + 1.5, a0: 0, a1: 6.2832, realm: 2 });
    F._cut._cutAsleep(sw.events, 0); sw.nEvents = 0;          // (straight in: a step would wake the village first, the player being near)
    const st = F.state.get(asleep.id);
    out.wake.asleep = { housesBroken: F._cut.stats.asleep - a0, damage: st ? st.damage.filter(d => d >= 1).length : 0 };
  } else out.wake.asleep = 'no village asleep in the window';
  recs.length = 0;
}

// ---- 16. A person walking along a cleft's floor toward its closed end stays down on the floor (the Sword's pushOut
// holds it short of the end; folk.js asks it before setting the body on the ground at its new place). Walking at
// 2.5 m/s in 1/30 s frames, running at 6 m/s in slow 0.1 s frames, and shoved at 40 m/s (the grip takes the speed
// down to walking within a frame or two, so only the shove steps past the 0.4 m margin in one frame: ~1 m)
if (want('cleft') && real && typeof sw._add === 'function') {
  calm();
  const p = people()[0];
  const x0 = p.x + 6, z0 = p.z + 6, half = 4, depth = 20;
  // a drawn One Line kerf, 40 m along x, closed at both ends (K_LINE 0, flags 0)
  sw._add(0, x0, z0, x0 + 40, z0, half, depth, 1e4, 0, 3, 1e4, 0, 0, 0, 0);
  const fl = (x, z) => sw.floorAt(x, z, map.solidAt(x, z) + p.fix, false);
  out.cleft = {};
  for (const [speed, dt] of [[2.5, 1 / 30], [6, 0.1], [40, 1 / 30]]) {
    p.x = x0 + (speed > 10 ? 0.6 : 5); p.z = z0 + 1; p.y = fl(p.x, p.z); p.vx = p.vz = 0; p.air = false;
    let worstUp = -Infinity, minX = Infinity, rimAt = -1, air = 0;
    for (let k = 0; k < 90; k++) {
      // on toward the closed end at x0 (and past it, if let)
      p.state = 'calm'; p.gx = x0 - 20; p.gz = z0 + 1; p.t = 9; p.vx = speed > 10 && k ? p.vx : -speed; p.vz = 0;
      F.update({ dt, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world, leap: { how: '' } }); sw.nEvents = 0;
      const f = fl(p.x, p.z), up = p.y - f; worstUp = Math.max(worstUp, up); minX = Math.min(minX, p.x); if (p.air) air++;
      if (rimAt < 0 && p.y > map.solidAt(p.x, p.z) - 1) rimAt = k;
    }
    out.cleft[speed + 'm/s'] = { ok: rimAt < 0 && worstUp < 0.3 && minX > x0, rimAtFrame: rimAt, worstAboveFloor: +worstUp.toFixed(2), closestToEnd: +(minX - x0).toFixed(2), yBelowRim: +(map.solidAt(p.x, p.z) - p.y).toFixed(1), airFrames: air };
  }
  sw._remove(sw.count - 1);
}

// ---- 17. (coordinator 13:15) What one stroke's frame costs: 20 strokes near the village, each a One Line 40 m through
// a group of 3 people or a Crescent of 12 m round them (alternately, every 5th through a house). Per stroke: the folk's
// update and the trees' cutTrees on the frame the stroke lands, against the frame just before it (no stroke), and the
// worst of the 20 frames after it; a plain-math control around each shows the page's own pauses.
if (want('strokes')) {
  const P = E.plants, ctx = { dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world, leap: { how: '' } };
  let sev = 0, door = 0; const oSev = F._cut.sever.bind(F._cut), oDoor = F.happened.bind(F);
  F._cut.sever = (...a) => { const t0 = performance.now(); const r = oSev(...a); sev += performance.now() - t0; return r; };
  F.happened = (...a) => { const t0 = performance.now(); const r = oDoor(...a); door += performance.now() - t0; return r; };
  let acc = 0; const control = () => { const t0 = performance.now(); for (let i = 0; i < 20000; i++) acc += Math.sqrt(i); return performance.now() - t0; };
  // (each sub-step's time on this frame, to tell a slow step from a pause of the page)
  const parts = {}; const wrapT = (o, names, pre) => { for (const n of names) { const f = o[n].bind(o); o['__' + n] = f; o[n] = (...a) => { const t0 = performance.now(); const r = f(...a); parts[pre + n] = (parts[pre + n] || 0) + performance.now() - t0; return r; }; } };
  wrapT(P, ['_scan', '_takeQueue', '_fall', '_stageCuts', '_comeBack'], 'tree');
  wrapT(F._cut, ['_cutEvent', '_cutAsleep', '_tell', '_knockPieces', '_giveBodies', 'bodies'], 'cut');
  wrapT(F, ['_villages', '_watch', '_sense', '_bodies'], 'folk');
  const slow = [];
  const frame = () => { sev = 0; door = 0; for (const k in parts) parts[k] = 0; const t0 = performance.now(); F.update(ctx); const t1 = performance.now(); P.cutTrees(sw, map, 1 / 30); const t2 = performance.now(); sw.nEvents = 0; sw.ward[3] = 0; if (t2 - t0 > 4) { const o = { all: +(t2 - t0).toFixed(1) }; for (const k in parts) if (parts[k] > 0.5) o[k] = +parts[k].toFixed(1); slow.push(o); } return { folk: t1 - t0, trees: t2 - t1, all: t2 - t0, sever: sev, door }; };
  const rows = [];
  const N = +(new URLSearchParams(location.search).get('strokes') || 20);
  // (&settle=ms: idle first, so that what loading left to do (its compiling and collecting) is over before the first stroke)
  { const ms = +(new URLSearchParams(location.search).get('settle') || 0); if (ms) await new Promise(r => setTimeout(r, ms)); }
  for (let s = 0; s < N; s++) {
    calm();
    const hs = houses[s % houses.length], a = s * 2.4, cx = hs.x + Math.cos(a) * (hs.rad + 8), cz = hs.z + Math.sin(a) * (hs.rad + 8);
    for (let i = 0; i < 3; i++) F.spawn(i === 2 ? 2 : 0, cx + i * 1.2, cz + (i & 1) * 0.8, { village: v });
    await step(10);
    const c0 = control(), ctl = frame(), c1 = control();
    const gy = map.solidAt(cx, cz);
    if (s % 5 === 4) ev({ kind: 0, x0: hs.x - 20, z0: hs.z - 3, x1: hs.x + 20, z1: hs.z + 3, half: 0.15, y: gy + 40 });
    else if (s & 1) ev({ kind: 1, x0: cx, z0: cz, half: 12, y: gy + 1.1, a0: 0, a1: 6.2832 });
    else ev({ kind: 0, x0: cx - 20 * Math.cos(a + 1.3), z0: cz - 20 * Math.sin(a + 1.3), x1: cx + 20 * Math.cos(a + 1.3), z1: cz + 20 * Math.sin(a + 1.3), half: 0.15, y: gy + 40 });
    const c2 = control(), hit = frame(), c3 = control();
    let after = 0, afterCtl = 0; for (let k = 0; k < 20; k++) { const f = frame(); after = Math.max(after, f.all); afterCtl = Math.max(afterCtl, control()); }
    rows.push({ ctl: ctl.all, hit: hit.all, folk: hit.folk, trees: hit.trees, sever: hit.sever, door: hit.door, after, ctlLoop: Math.max(c0, c1, c2, c3), afterCtl });
    await new Promise(r => setTimeout(r, 0));
  }
  F._cut.sever = oSev; F.happened = oDoor;
  for (const [o, names] of [[P, ['_scan', '_takeQueue', '_fall', '_stageCuts', '_comeBack']], [F._cut, ['_cutEvent', '_cutAsleep', '_tell', '_knockPieces', '_giveBodies', 'bodies']], [F, ['_villages', '_watch', '_sense', '_bodies']]]) for (const n of names) { o[n] = o['__' + n]; delete o['__' + n]; }
  out.slowFrames = slow;
  const all = rows.slice();
  const statOf = (R, k) => { const a = R.map(r => r[k]).sort((x, y) => x - y); return { median: +a[a.length >> 1].toFixed(2), worst: +a[a.length - 1].toFixed(2) }; };
  let stat = k => statOf(rows, k);
  if (rows.length > 20) { out.strokesCold = { first20: ['hit', 'folk', 'trees', 'sever', 'ctlLoop'].map(k => k + ' ' + JSON.stringify(statOf(rows.slice(0, 20), k))) }; rows.splice(0, rows.length - 20); }
  out.strokes = { n: rows.length, strokeFrame: stat('hit'), noStrokeFrame: stat('ctl'), strokeFolk: stat('folk'), strokeTrees: stat('trees'), sever: stat('sever'), door: stat('door'),
    worstOf20After: stat('after'), plainControl: stat('ctlLoop'), first: { hit: +rows[0].hit.toFixed(2), ctl: +rows[0].ctl.toFixed(2), sever: +rows[0].sever.toFixed(2) },
    each: all.map(r => [+r.hit.toFixed(1), +r.ctl.toFixed(1), +r.sever.toFixed(1), +r.trees.toFixed(1), +r.ctlLoop.toFixed(1)]) };
}

// ---- 15. (review integration-01) A cut tree, then a window move with it still inside: Reset and rewind give back
// its size as built
if (want('reset')) {
  const P = E.plants, D = () => P._data, wp = E.worldPos, ki = P.kinds.findIndex(k => k.reach > 1000);
  // two trees near the player, kept in the window by the move
  const near = []; { const K = P.kinds[ki]; for (let c = 0; c < K.chunks.length / 4 && near.length < 400; c++) { const a = K.chunks[c * 4], e = a + K.chunks[c * 4 + 1]; for (let i = a; i < e; i++) if (D()[i * 4 + 2] > 0 && Math.hypot(D()[i * 4] - g.player.x - 200, D()[i * 4 + 1] - g.player.z - 60) < 150) near.push(i); } }
  const pick = near.slice(0, 2).map(i => ({ ax: D()[i * 4] + wp[0], az: D()[i * 4 + 1] + wp[1], size: D()[i * 4 + 2] }));
  for (const t of pick) line(t.ax - wp[0], t.az - wp[1], 1, 0.2, { half: 0.3 });
  await step(30);
  const w0 = [wp[0], wp[1]];
  g.player.x += 380; g.player.z += 60;
  for (let i = 0; i < 600 && wp[0] === w0[0] && wp[1] === w0[1]; i++) { g.follow(); await new Promise(r => setTimeout(r, 50)); }
  const sizeAt = t => { const i = P._find(ki, t.ax - wp[0], t.az - wp[1]); return i < 0 ? 'gone' : +D()[i * 4 + 2].toFixed(2); };
  const afterMove = pick.map(sizeAt);
  // rewind over the first, Reset for the rest
  const t0 = pick[0];
  if (t0) {
    h.brush(1, { kind: 16, x: t0.ax - wp[0], z: t0.az - wp[1], r: 1.5, s: 1, mode: 2 });
    for (let i = 0; i < 50; i++) P.cutTrees(sw, map, 1 / 30);
    h.brush(1, { kind: 0, x: 0, z: 0, s: 0 });
  }
  const afterRewind = pick.map(sizeAt);
  P.clearCuts();
  out.reset = { moved: wp[0] !== w0[0] || wp[1] !== w0[1], built: pick.map(t => +t.size.toFixed(2)), afterMove, afterRewind, afterReset: pick.map(sizeAt) };
}
if (location.search.includes('nocompile')) out.createdDuringCuts = made.length ? made.slice(0, 20) : 'none';
out.stats = F._cut.stats;
out.garbage = 'see the node test for allocation';
return out;
