// The powers' new things (batch 2, notes/powers-new.md) in the world: the real game is played frame by frame with
// thumbs put down, slid and lifted by the test, and the fields are read before and after.
// Each frame played costs seconds on the software GPU, so a case holds its thumb down "since" some seconds ago
// (held()) and sets how far a power has built (the unit test tools/tests/powers2.test.mjs covers the building) to get
// to what the world does with it. Run one case at a time (each takes about ten minutes on the rig):
//   node tools/phys.cjs tools/tests/powers2-phys.js --port 8092 --url "?place=prairie&nogov&t=wind" --out shot.png --w 1204 --h 540
// t: layout | wind | buttons | gravity | gdraw | holepow (or several, with commas between). layout: the sub-abilities button and the
// swap it makes, against everything else that is pressed, for every power, and the thumbs' way through them (also
// run it in a 915 x 412 window: --w 915 --h 412).
const params = new URLSearchParams(location.search), which = (params.get('t') || 'wind').split(',');
const e = g.engine, sim = e.sim, P = g.powers, pl = g.player, cam = g.camera, T = g.touch, c = T.cast;
const n = g.map.n, cell = g.map.cell, size = g.map.size;
const out = { which: which.join() };
// ---- playing the game by hand: a frame of the game (thumbs, powers, folk; nothing drawn) and a step of the simulation
let vt = performance.now();
const realFrame = e.frame;
const noDraw = function () { this.frameNo++; const no = this.frameNo; Promise.resolve().then(() => this.onGpuDone && this.onGpuDone(no, 5)); };
g.setClock(() => vt);
async function play(frames, each) {
  e.frame = noDraw;
  for (let k = 0; k < frames; k++) {
    vt += 33.3333; if (each) each(k);
    g.pause(false); g.pacer.onFrame(vt, 33.3333); g.pause(true);
    await e.simulate(1, g.world);
    if ((k & 15) === 15) await new Promise(r => setTimeout(r, 0));
  }
  e.frame = realFrame;
}
const secs = s => Math.round(s * 30);
// a picture of the game as it is now (a few real frames are drawn; the thumbs stay as they are)
async function shot(name) { e.frame = realFrame; await h.shot(name); await new Promise(r => setTimeout(r, 400)); }
// the thumbs
// (a power chosen is its plain self; `sub` arms one of its sub-abilities, as its button does)
const choose = (sel, area, sub = 0) => { T.sel = sel; T.area = area; T.sub = sub; for (const el of T.elSel) el._p = -1; T._showSel(); };
const press = () => { c.down = true; c.pressed = true; c.released = false; c.since = vt; c.heldMs = 0; c.hasDir = false; c.dx = 0; c.dy = 0; c.mag = 0; c.peak = 0; };
// the thumb has been down this many seconds already (call after a frame has seen the press)
const held = s => { c.since = vt - s * 1000; };
const t00 = Date.now(), took = () => Math.round((Date.now() - t00) / 1000);
const slide = (dx, dy, mag = 1) => { const l = Math.hypot(dx, dy) || 1; c.hasDir = true; c.dx = dx / l; c.dy = dy / l; c.mag = mag; c.peak = Math.max(c.peak, mag); };
const still = () => { c.hasDir = false; c.mag = 0; };
const lift = () => { c.down = false; c.released = true; c.heldMs = vt - c.since; };
const tap = async () => { press(); await play(2); lift(); await play(1); };
// the aim put where the test wants it (the middle of the picture meets the ground there)
let aimX = 0, aimZ = 0;
cam._findAim = function () { const a = this.aim; a.x = aimX; a.z = aimZ; a.y = g.map.solidAt(aimX, aimZ); a.hit = true; a.dist = Math.hypot(aimX - this.x, a.y - this.y, aimZ - this.z); };
const aimAt = (x, z) => { aimX = x; aimZ = z; };
// the player put somewhere, looking a way (yaw 0 looks north, toward -z)
async function stand(x, z, yaw, pitch = 0.25, dist) { await h.stand(x, z, yaw, pitch, dist); pl.y = g.map.solidAt(x, z); }
const idx = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
// the sum of one number of a field within r of a spot, times the cell's area (stride: numbers a cell)
const sumIn = (a, stride, ch, x0, z0, r) => { let s = 0; const i0 = Math.max(0, Math.floor((x0 - r) / cell)), i1 = Math.min(n - 1, Math.ceil((x0 + r) / cell)), j0 = Math.max(0, Math.floor((z0 - r) / cell)), j1 = Math.min(n - 1, Math.ceil((z0 + r) / cell));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = (i + 0.5) * cell, z = (j + 0.5) * cell; if (Math.hypot(x - x0, z - z0) <= r) s += a[(j * n + i) * stride + ch]; } return s * cell * cell; };
const maxIn = (a, stride, ch, x0, z0, r) => { let m = -1e9; for (let j = Math.max(0, Math.floor((z0 - r) / cell)); j <= Math.min(n - 1, Math.ceil((z0 + r) / cell)); j++) for (let i = Math.max(0, Math.floor((x0 - r) / cell)); i <= Math.min(n - 1, Math.ceil((x0 + r) / cell)); i++) m = Math.max(m, a[(j * n + i) * stride + ch]); return m; };
const brushesNow = () => { const o = []; for (let k = 0; k < 8; k++) { const b = g.brushes, q = k * 12; if (b[q + 3] && b[q + 6] > 0) o.push({ slot: k, x: Math.round(b[q]), z: Math.round(b[q + 1]), r: +b[q + 2].toFixed(1), kind: b[q + 3], s: +b[q + 6].toFixed(2), mode: b[q + 7], last: +b[q + 11].toFixed(2) }); } return o; };
// the deepest standing water near the start: a pond to work over (the place's springs with a level are its ponds)
const pond = () => { const s = g.map.sources.filter(q => q.level).sort((a, b) => Math.hypot(a.x - pl.x, a.z - pl.z) - Math.hypot(b.x - pl.x, b.z - pl.z))[0]; return s ? { x: s.x, z: s.z, r: s.radius } : null; };
g.world.wind = [1.5, 0.5]; g.world.windBase = [1.5, 0.5]; g.world.gust = 0;

if (which.includes('layout')) {
  // The sub-abilities button and the swap. Numbers, for every power and the Sword: where the button sits against
  // every other button, the slider's touch strip and the page's edges, how big it and the sub-abilities' buttons
  // are, and that the page and Sword buttons are away while the sub-abilities are shown. Then the thumbs, as the
  // page takes them: the plus puts the power's sub-abilities where the powers were and arms the first; a tap arms
  // another; the hidden page and Sword buttons take nothing; "Regular" is the way back, to the same power as its
  // plain self; a power with no sub-ability: the button is dim and does nothing.
  const hitR = b => b.r * Math.sqrt(1.3);
  const lay = () => {
    const bs = T.buttons.filter(b => !(b.el && b.el._off)), more = bs.find(b => b.kind === 'more'), z = T.size, o = { more: !!more, arc: bs.filter(b => typeof b.kind === 'number').length, bad: [] };
    const zone = { x: z.x - 12, y: z.y - 10, w: z.w + 26, h: z.h + 20 };       // the slider's touch strip
    const circRect = (b, q, r) => { const cx = Math.max(q.x, Math.min(b.cx, q.x + q.w)), cy = Math.max(q.y, Math.min(b.cy, q.y + q.h)); return Math.hypot(b.cx - cx, b.cy - cy) < r; };
    o.page = bs.some(b => b.kind === 'page'); o.sword = bs.some(b => b.kind === 'sword');
    o.cls = more ? more.el.className.replace('tc-btn tc-more', '').trim() : '';
    if (more) {
      o.moreAt = [Math.round(more.cx), Math.round(more.cy), +(more.r * 2).toFixed(1)];
      for (const b of bs) if (b !== more && Math.hypot(b.cx - more.cx, b.cy - more.cy) < hitR(b) + hitR(more)) o.bad.push('the button on ' + b.kind);
      if (circRect(more, zone, hitR(more))) o.bad.push('the button on the slider');
      if (more.cx + more.r > T.W - T.safe.r || more.cy - more.r < T.safe.t) o.bad.push('the button off the page');
      if (Math.abs(T.W / 2 - more.cx) < more.r + 12 && Math.abs(T.H / 2 - more.cy) < more.r + 30) o.bad.push('the button on the aim');
    }
    o.least = Math.min(...bs.filter(b => typeof b.kind === 'number' || b.kind === 'more').map(b => +(b.r * 2).toFixed(1)));
    return o;
  };
  out.page = [T.W, T.H, +T.s.toFixed(2)];
  out.layout = {};
  for (let p = 0; p <= 10; p++) {
    if (p < 10) { T.setPage(p < 5 ? 0 : 1); T.setSel(p); } else T.setSword(true);
    const reg = lay(), did = T.toggleSubs(), sub = lay(), names = T.elSel.filter(el => !el._off).map(el => el.textContent);
    if (T.sub) T.toggleSubs();
    out.layout[p] = { reg: reg.cls, arc: reg.arc, entered: !!did, subsArc: did ? sub.arc : 0, names: did ? names : [], back: did ? sub.cls : '', pageAway: did ? !sub.page && !sub.sword : null, least: Math.min(reg.least, sub.least), moreAt: reg.moreAt, bad: reg.bad.concat(sub.bad) };
    if (p === 10) T.setSword(false);
  }
  let id = 90;
  const tapAt = (x, y) => { const r = T.root.getBoundingClientRect(), ev = { pointerId: ++id, clientX: x + r.left, clientY: y + r.top, preventDefault() {} }; T._down(ev); T._up(ev); };
  const btn = k => T.buttons.find(b => b.kind === k), shown = () => T.elSel.filter(el => !el._off).length;
  T.setPage(0); T.setSel(1); T.setSel(0);
  const more = btn('more'), pageB = btn('page'), swordB = btn('sword');
  await play(2); await shot('layout-1-regular-wind');
  tapAt(more.cx, more.cy); const o1 = { sub: T.sub, sel: T.sel, shown: shown() };
  await play(3); await shot('layout-2-wind-sub-abilities');
  tapAt(pageB.cx, pageB.cy); tapAt(swordB.cx, swordB.cy); const o2 = { sub: T.sub, sel: T.sel, page: T.page, sword: T.sword };   // away: they take nothing
  tapAt(more.cx, more.cy); const o3 = { sub: T.sub, sel: T.sel, shown: shown() };                                         // "Regular"
  tapAt(btn(3).cx, btn(3).cy); tapAt(more.cx, more.cy); const o4 = { sub: T.sub, sel: T.sel };                           // gravity's
  tapAt(btn(2).cx, btn(2).cy); const o5 = { sub: T.sub };                                                                 // its third
  await play(3); await shot('layout-3-gravity-third-armed');
  tapAt(btn(0).cx, btn(0).cy); const o5b = { sub: T.sub };                                                                // and its first again
  tapAt(more.cx, more.cy); const o6 = { sub: T.sub, sel: T.sel };                                                         // "Regular": gravity, plain
  tapAt(btn(1).cx, btn(1).cy); tapAt(more.cx, more.cy); const o7 = { sel: T.sel, sub: T.sub, cls: more.el.className };    // fire has none yet
  await play(2); await shot('layout-4-fire-none-yet');
  tapAt(btn(3).cx, btn(3).cy); const o8 = { sel: T.sel, sub: T.sub };                                                     // gravity chosen again: plain
  out.taps = { o1, o2, o3, o4, o5, o5b, o6, o7, o8 };
  const L = Object.values(out.layout);
  (out.pass = out.pass || {}).layout = { noOverlap: L.every(q => q.bad.length === 0), bigEnough: L.every(q => q.least >= 44 || T.s < 1.2), buttonAlways: L.every(q => !!q.moreAt),
    dimWhereNone: L.every(q => q.entered !== /none/.test(q.reg)), backReads: L.every(q => !q.entered || /back/.test(q.back)),
    pageAndSwordAway: L.every(q => !q.entered || q.pageAway === true), windHasTornado: out.layout[0].names.join() === 'Tornado',
    enters: o1.sub === 1 && o1.sel === 0 && o1.shown === out.layout[0].subsArc, hiddenTakeNothing: o2.sub === 1 && o2.sel === 0 && o2.page === 0 && !o2.sword,
    regular: o3.sub === 0 && o3.sel === 0 && o3.shown === 5, gravity: o4.sub === 1 && o4.sel === 3, third: o5.sub === 3, firstAgain: o5b.sub === 1,
    back: o6.sub === 0 && o6.sel === 3, noneDoesNothing: o7.sel === 1 && o7.sub === 0 && /none/.test(o7.cls), plainAgain: o8.sel === 3 && o8.sub === 0 };
  T.setSel(0);
}
if (which.includes('wind')) {
  // The Tornado, from its button: spun up 30 m west of a pond and slid east, it walks over the pond with nobody
  // holding it: the pond is lowered and the ground down wind of it is wetted (the spout rains out).
  const pd = pond(); out.pond = pd;
  const wx = pd.x - 30, wz = pd.z;
  await stand(wx - 5, wz + 70, 0.2, 0.16, 9); aimAt(wx, wz);
  const D0 = await h.read('D'), S0 = await h.read('S');
  out.before = { pond_m3: Math.round(sumIn(D0, 1, 0, pd.x, pd.z, 30)), wetEast: +sumIn(S0, 4, 0, pd.x + 45, pd.z, 25).toFixed(0) };
  choose(0, 0.3, 1); press(); await play(2); held(3); await play(14);
  out.tornado = { hint: P.hint, ability: P.ability, over: P.over, b: brushesNow()[0], meter: T.elMeter.textContent, s: took() };
  await shot('wind-1-tornado');
  slide(1, 0, 1); await play(6);
  out.sent = { hint: P.hint, sent: P.sent, b: brushesNow() };
  lift(); await play(secs(1.9));
  out.walking = { hint: P.hint, b: brushesNow(), watch: { ...P.watch }, whirlOn: Array.from(g.scene.whirlOn), s: took() };
  await shot('wind-2-over-the-pond');
  await play(secs(2.2));
  out.beyond = { b: brushesNow(), s: took() };
  const D1 = await h.read('D'), S1 = await h.read('S');
  out.after = { pond_m3: Math.round(sumIn(D1, 1, 0, pd.x, pd.z, 30)), wetEast: +sumIn(S1, 4, 0, pd.x + 45, pd.z, 25).toFixed(0) };
  (out.pass = out.pass || {}).wind = { tornado: out.tornado.hint === 'Tornado' && out.tornado.b && out.tornado.b.s > 60, ringStopsAt100: out.tornado.meter === '100%' && out.tornado.over === 0, sent: out.sent.sent === true && out.sent.hint === 'Tornado: walking',
    walked: !!out.beyond.b.find(q => q.kind === 1 && q.x > pd.x + 10), waterspout: out.walking.whirlOn.includes(1), pondLowered: out.after.pond_m3 < out.before.pond_m3 * 0.97, wetterDownWind: out.after.wetEast > out.before.wetEast * 1.05 };
}
if (which.includes('buttons')) {
  // Gravity's sub-abilities, each from its button, shortly: the Throw (a gather, then slid: it flies), the Moon (the
  // player's weight there is a quarter), the Hole (it opens where it is aimed, at once).
  const [sx, sz] = g.map.meta.start;
  await stand(sx, sz, 0, 0.2, 9); aimAt(sx, sz - 40);
  choose(3, 0.5, 1); press(); await play(2); held(3); await play(8);
  out.gather = { hint: P.hint, ability: P.ability, b: brushesNow()[0], meter: T.elMeter.textContent };
  slide(1, 0, 1); await play(5);
  out.thrown = { hint: P.hint, sent: P.sent, b: brushesNow(), tags: (P._tagged('throw') ? 1 : 0) + (P._tagged('throwWind') ? 1 : 0) };
  lift(); await play(3);
  aimAt(pl.x, pl.z); choose(3, 0.4, 3); await tap(); await play(10);
  out.moon = { hint: P.hint, b: brushesNow().filter(q => q.kind === 4 && q.mode === 0), weight: +g.around.gravity.toFixed(2) };
  aimAt(sx + 60, sz - 60); choose(3, 0.4, 2); await tap(); await play(2);
  out.hole = { on: P.hole.on, at: [Math.round(P.hole.x - sx), Math.round(P.hole.z - sz)], hint: P.hint };
  choose(3, 0.4, 0);
  (out.pass = out.pass || {}).buttons = { gather: out.gather.hint === 'Gather: slide to throw' && out.gather.b && out.gather.b.kind === 4, thrown: out.thrown.sent === true && out.thrown.tags === 2,
    moon: out.moon.b.length === 1 && out.moon.weight < 0.6, hole: out.hole.on && out.hole.at[0] === 60 };
}
if (which.includes('gravity')) {
  // The Throw over a pond: the gather draws its water up; slid, it is thrown: the water flies east with it and comes
  // down some 80 m off.
  const pd = pond(); out.pond = pd;
  await stand(pd.x + 30, pd.z + 75, 0, 0.2, 9); aimAt(pd.x, pd.z);
  const land = { x: pd.x + 78, z: pd.z };
  const D0 = await h.read('D');
  out.before = { pond_m3: Math.round(sumIn(D0, 1, 0, pd.x, pd.z, 30)), land_m3: Math.round(sumIn(D0, 1, 0, land.x, land.z, 35)) };
  choose(3, 0.55, 1); press(); await play(2); held(3); await play(10); P.might = 0.6; await play(45);
  out.gather = { hint: P.hint, might: +P.might.toFixed(2), b: brushesNow()[0], s: took() };
  slide(1, 0, 0.5); await play(20);
  out.thrown = { hint: P.hint, sent: P.sent, b: brushesNow(), tags: (P._tagged('throw') ? 1 : 0) + (P._tagged('throwWind') ? 1 : 0) };
  await shot('gravity-1-thrown');
  await play(30); lift(); await play(30);
  out.landing = { hint: P.hint, b: brushesNow(), s: took() };
  await play(30);
  await shot('gravity-2-landed');
  const D1 = await h.read('D');
  out.after = { pond_m3: Math.round(sumIn(D1, 1, 0, pd.x, pd.z, 30)), land_m3: Math.round(sumIn(D1, 1, 0, land.x, land.z, 35)) };
  (out.pass = out.pass || {}).gravity = { thrown: out.thrown.sent === true, pondLowered: out.after.pond_m3 < out.before.pond_m3 * 0.97, waterLanded: out.after.land_m3 > out.before.land_m3 + 3 };
}
// how many particles of each kind are in view (the census the particles' stage keeps), averaged over some frames
const census = async frames => { const s = new Array(16).fill(0); await play(frames, () => { const c = sim.census; for (let i = 0; i < 16; i++) s[i] += c[i]; }); return s.map(v => Math.round(v / frames)); };
const small = c => c[1] + c[2] + c[3] + c[11] + c[15];        // dust, powder, leaves, petals, blades
if (which.includes('gdraw')) {
  // The Gather's draw on what flies. Held to full on open ground 45 m ahead and two seconds more: how many small
  // particles are in view, against the same view just before (the count is the measure of "far more particles");
  // then the same over the pond (its water drawn up as drops); a picture of each.
  const [sx, sz] = g.map.meta.start;
  await stand(sx, sz, 0, 0.2, 9); aimAt(sx, sz - 45);
  out.calm = await census(10);
  choose(3, 0.5, 0); press(); await play(2); held(3); await play(8); P.might = 0.5;
  await play(36); const c1 = await census(24);
  out.gathering = { hint: P.hint, might: +P.might.toFixed(2), b: brushesNow()[0], census: c1, small: small(c1), calmSmall: small(out.calm), gate: +sim.smallGate.toFixed(2), s: took() };
  await shot('gdraw-1-gather');
  lift(); await play(3);
  (out.pass = out.pass || {}).gdraw = { more: out.gathering.small > 3 * Math.max(out.gathering.calmSmall, 200) };
}
if (which.includes('holepow')) {
  // The black hole's power, measured: opened at a pond's edge and left four seconds: how much water and sand it took
  // from within 60 m, how deep the pit under it, how much grass it tore out within 120 m, how hard it pulls at
  // 100 m and at 250 m (the Sword's cut pieces and the folk go by pullAt), how many particles are in view; a picture.
  const pd = pond(); out.pond = pd;
  const hx = pd.x + 22, hz = pd.z;
  await stand(pd.x + 30, pd.z + 80, 0, 0.2, 9); aimAt(hx, hz);
  const D0 = await h.read('D'), L0 = await h.read('L'), G0 = await h.read('G'), R0 = await h.read('Gr');
  const calm = await census(8);
  choose(3, 0.4, 2); await tap();
  const at0 = { on: P.hole.on, reach: P.hole.reach, deep: P.hole.deep };
  await play(60);
  const pull = [100, 250].map(d => +Math.hypot(...P.pullAt(P.hole.x + d, P.hole.z, [0, 0])).toFixed(1));
  const c1 = await census(20);
  await shot('holepow-1-three-seconds');
  await play(40);
  const D1 = await h.read('D'), L1 = await h.read('L'), G1 = await h.read('G'), R1 = await h.read('Gr');
  const pit = (a, b) => { let m = 0; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const k = idx(hx + i * cell, hz + j * cell); m = Math.max(m, a[k] - b[k]); } return +m.toFixed(2); };
  out.hole = { at0, age: +P.hole.age.toFixed(1), on: P.hole.on, eventR: +P.hole.eventR.toFixed(1), pullAt100: pull[0], pullAt250: pull[1],
    water_m3: Math.round(sumIn(D0, 1, 0, hx, hz, 60) - sumIn(D1, 1, 0, hx, hz, 60)), sand_m3: Math.round(sumIn(L0, 4, 0, hx, hz, 60) - sumIn(L1, 4, 0, hx, hz, 60)),
    pit_m: pit(G0, G1), grass: Math.round((sumIn(R0, 4, 0, hx, hz, 120) - sumIn(R1, 4, 0, hx, hz, 120)) / (cell * cell)), census: c1, small: small(c1), calmSmall: small(calm), s: took() };
  (out.pass = out.pass || {}).holepow = { open: at0.on, took: out.hole.water_m3 + out.hole.sand_m3 > 0 };
}
return out;
