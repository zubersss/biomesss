// The powers' new things (batch 2, notes/powers-new.md) in the world: the real game is played frame by frame with
// thumbs put down, slid and lifted by the test, and the fields are read before and after.
// Each frame played costs seconds on the software GPU, so a case holds its thumb down "since" some seconds ago
// (held()) and sets how far a power has built (the unit test tools/tests/powers2.test.mjs covers the building) to get
// to what the world does with it. Run one case at a time (each takes about ten minutes on the rig):
//   node tools/phys.cjs tools/tests/powers2-phys.js --port 8092 --url "?place=prairie&nogov&t=wind" --out shot.png --w 1204 --h 540
// t: layout | wind | buttons | gravity | gdraw | holepow | fields | fire (or several, with commas between). layout: the sub-abilities button and the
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
// (a power chosen is its plain self; `sub` is the ability wanted, reached by its gesture on the pad (game/powers.js
// ABILITIES `on`): 'double' as if a tap had just been made (the unit test covers the real double tap), 'small' the
// smallest size; 'send' is the case's own: it holds, then slides)
const GESTURE = { '0:1': 'send', '1:1': 'send', '1:2': 'double', '3:1': 'send', '3:2': 'small', '3:3': 'double' };
let want = '';
const choose = (sel, area, sub = 0) => { want = GESTURE[sel + ':' + sub] || ''; T.sel = sel; T.area = want === 'small' ? 0 : area; T.sub = 0; for (const el of T.elSel) el._p = -1; T._showSel(); };
const press = () => { if (want === 'double') { P._tapAt = P._padT; P._tapSel = T.sel; P._tapNo = P._tapEnd = P._no; } c.down = true; c.pressed = true; c.released = false; c.since = vt; c.heldMs = 0; c.hasDir = false; c.dx = 0; c.dy = 0; c.mag = 0; c.peak = 0; };
// the thumb has been down this many seconds already (call after a frame has seen the press)
const held = s => { c.since = vt - s * 1000; };
const t00 = Date.now(), took = () => Math.round((Date.now() - t00) / 1000);
const slide = (dx, dy, mag = 1) => { const l = Math.hypot(dx, dy) || 1; c.hasDir = true; c.dx = dx / l; c.dy = dy / l; c.mag = mag; c.peak = Math.max(c.peak, mag); };
const still = () => { c.hasDir = false; c.mag = 0; };
const lift = () => { c.down = false; c.released = true; c.heldMs = vt - c.since; };
const tap = async () => { press(); await play(2); lift(); await play(1); };
// a fireball at a spot on the ground: heat held still, then slid that way as far as the spot is (15 m at the least,
// 110 m at the rim) and let go. The slide is turned from the camera's way to the world's as the powers turn it back.
async function throwAt(x, z, area = 0.3) {
  choose(1, area, 0); press(); await play(2); held(0.8); await play(2);
  const wx = x - pl.x, wz = z - pl.z, d = Math.hypot(wx, wz) || 1, co = Math.cos(cam.yaw), si = Math.sin(cam.yaw);
  slide(wx * co + wz * si, wx * si - wz * co, Math.min(1, Math.max(0, (d - 0.9 - 15) / 95))); await play(2); lift(); await play(1);
}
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
  // The controls after the sub-abilities button was withdrawn (the owner: "just keep it how it was before hand with
  // the master control being the one that does all the abilities"): no such button can be touched or seen, the arc
  // holds the five power buttons, the page and Sword buttons are there, arming refuses, and a tap on a power button
  // chooses it. A picture of the controls, and one with Gravity chosen.
  const bs = T.buttons.filter(b => !(b.el && b.el._off));
  out.layout = { more: bs.some(b => b.kind === 'more'), hidden: !T.elMore || T.elMore.style.display === 'none', arc: bs.filter(b => typeof b.kind === 'number').length,
    page: bs.some(b => b.kind === 'page'), sword: bs.some(b => b.kind === 'sword'), arms: T.setSub(1), sub: T.sub };
  await stand(g.map.meta.start[0], g.map.meta.start[1], 0, 0.22); await play(3); await shot('layout-1-controls');
  const b3 = bs.find(b => b.kind === 3);
  if (b3 && T._hit) { T.setSel(3); out.layout.chose = T.sel; }
  await play(3); await shot('layout-2-gravity');
  (out.pass = out.pass || {}).layout = { noButton: !out.layout.more && out.layout.hidden, arcAsBefore: out.layout.arc === 5 && out.layout.page && out.layout.sword, armingRefused: out.layout.arms === false && out.layout.sub === 0, chooses: out.layout.chose === 3 };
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
  // Gravity's sub-abilities, each from its button, shortly: the Throw (a gather, then slid: it flies), the Fields tapped (the
  // player's weight there is a quarter: a light field), the Hole (it opens where it is aimed, at once).
  const [sx, sz] = g.map.meta.start;
  await stand(sx, sz, 0, 0.2, 9); aimAt(sx, sz - 40);
  choose(3, 0.5, 1); press(); await play(2); held(3); await play(8);
  out.gather = { hint: P.hint, ability: P.ability, b: brushesNow()[0], meter: T.elMeter.textContent };
  slide(1, 0, 1); await play(5);
  out.thrown = { hint: P.hint, sent: P.sent, b: brushesNow(), tags: (P._tagged('throw') ? 1 : 0) + (P._tagged('throwWind') ? 1 : 0) };
  lift(); await play(3);
  aimAt(pl.x, pl.z); choose(3, 0.4, 3); await tap(); await play(10);       // (a tap of the Fields: a light field, the moon patch that was)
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
if (which.includes('fields')) {
  // Gravity fields. Three laid at once at three levels: what things weigh in each, by the game's own reading
  // (weightAt) and by the simulation's, where the player stands. Then what they do to other powers:
  // a Tornado held on a pond under a Crushing field is pressed flat (it lifts next to nothing), and the same
  // tornado with the field gone draws the pond up; water burst into a Weightless field lifts off and hangs.
  const pd = pond(); out.pond = pd;
  const A = { x: pd.x - 70, z: pd.z + 40 }, Hq = { x: pd.x - 70, z: pd.z - 20 };
  await stand(pd.x - 20, pd.z + 85, 0.1, 0.2, 9);
  const lay = async (x, z, area, dir, mag) => { aimAt(x, z); choose(3, area, 3); press(); await play(2); held(0.4); await play(2); if (dir) slide(0, dir, mag); await play(2); const f = P.hint; lift(); await play(2); return f; };
  const f1 = await lay(A.x, A.z, 0.6, 1, 0.9), f2 = await lay(Hq.x, Hq.z, 0.6, -1, 0.3), f3 = await lay(pd.x, pd.z, 0.8, -1, 0.95);
  const fb = () => brushesNow().filter(q => q.kind === 4 && q.mode < 1.5);
  out.laid = { forms: [f1, f2, f3], b: fb(), weights: [P.weightAt(A.x, A.z), P.weightAt(Hq.x, Hq.z), P.weightAt(pd.x, pd.z), P.weightAt(pd.x + 80, pd.z + 80)].map(v => +v.toFixed(2)) };
  // the simulation's own word, where the player stands (the probe): in the heavy one, then outside every field
  await stand(Hq.x, Hq.z, 0.1, 0.2, 9); await play(4); const gHeavy = +g.around.gravity.toFixed(2);
  await stand(pd.x - 20, pd.z + 85, 0.1, 0.2, 9); await play(4); const gOut = +g.around.gravity.toFixed(2);
  out.sim = { gHeavy, gOut };
  // a tornado held on the pond, under the crushing field
  const lifted = async () => { const M = await h.read('M'); return { water_m3: Math.round(sumIn(M, 4, 3, pd.x, pd.z, 45)), loft: +maxIn(M, 4, 2, pd.x, pd.z, 25).toFixed(1) }; };
  const D0 = await h.read('D');
  aimAt(pd.x, pd.z); choose(0, 0.33, 1); press(); await play(2); held(3); await play(40);
  const t1 = { hint: P.hint, b: brushesNow().find(q => q.kind === 1), air: await lifted() };
  await shot('fields-1-tornado-pressed-flat');
  lift(); await play(1); for (const q of P.pulses) if (q.tag === 'tornado' || (q.tag === 'field' && q.level === 3)) q.t = 0;
  await play(8);
  const D1 = await h.read('D');
  // ... and the same with the field gone
  press(); await play(2); held(3); await play(40);
  const t2 = { hint: P.hint, b: brushesNow().find(q => q.kind === 1), air: await lifted() };
  await shot('fields-2-tornado-free');
  lift(); await play(1); for (const q of P.pulses) if (q.tag === 'tornado') q.t = 0;
  await play(4);
  const D2 = await h.read('D'), pondV = D => Math.round(sumIn(D, 1, 0, pd.x, pd.z, 30));
  out.tornado = { pressed: t1, free: t2, pond_m3: [pondV(D0), pondV(D1), pondV(D2)] };
  // water burst into the weightless field, and the same burst on plain ground beside it
  const C = { x: A.x, z: A.z + 70 };
  const burst = async q => { aimAt(q.x, q.z); choose(2, 0.3, 0); await tap(); await play(28); const M = await h.read('M'), D = await h.read('D'); return { inAir_m3: +sumIn(M, 4, 3, q.x, q.z, 40).toFixed(1), loft: +maxIn(M, 4, 2, q.x, q.z, 30).toFixed(1), onGround_m3: +sumIn(D, 1, 0, q.x, q.z, 40).toFixed(1) }; };
  out.water = { weightless: await burst(A), plain: await burst(C), fieldStill: fb().length };
  await stand(A.x + 10, A.z + 60, 0.0, 0.2, 9); aimAt(A.x, A.z); await play(3);
  await shot('fields-3-water-in-weightless');
  choose(3, 0.4, 0);
  (out.pass = out.pass || {}).fields = { threeAtOnce: out.laid.b.length === 3 && out.laid.forms.join() === 'Field: weightless,Field: heavy,Field: crushing',
    weights: out.laid.weights[0] < 0 && Math.abs(out.laid.weights[1] - 2) < 0.05 && Math.abs(out.laid.weights[2] - 5) < 0.05 && out.laid.weights[3] === 1,
    simAgrees: Math.abs(gHeavy - 2) < 0.3 && Math.abs(gOut - 1) < 0.1,
    tornadoPressedFlat: t1.b && t2.b && t1.b.s < t2.b.s * 0.3 && t1.air.loft < 2 && t2.air.loft > 6 && (out.tornado.pond_m3[0] - out.tornado.pond_m3[1]) < 0.25 * (out.tornado.pond_m3[1] - out.tornado.pond_m3[2]),
    waterHangs: out.water.weightless.inAir_m3 > 3 * Math.max(out.water.plain.inAir_m3, 0.3) && out.water.weightless.loft > 3 };
}
if (which.includes('fire')) {
  // Fire. (1) The plain heat held at full on a small area for two and a half seconds: how hot the ground gets (it
  // could not pass 1600 degrees), what the line under the aim says, how warm the ground two areas away is (white
  // heat is felt from afar) and how much burns round it. (2) Fire out on that fire: how much burns before and after.
  // (3) The Fireball: held, let go, it flies 50 m and bursts: what burns there. (4) A fireball onto the pond: steam.
  // (5) A fireball thrown at a walking tornado: a fire whirl.
  const [sx, sz] = g.map.meta.start, pd = pond();
  const fireIn = (S, x, z, r) => +sumIn(S, 4, 3, x, z, r).toFixed(1), hotIn = (S, x, z, r) => Math.round(maxIn(S, 4, 1, x, z, r));
  const fogsNow = () => { let k = 0; for (let i = 0; i < P.fogs.length / 4; i++) if (P.fogs[i * 4 + 3] > 0) k++; return k; };
  await stand(sx, sz, 0, 0.25, 9); const ax = sx, az = sz - 28; aimAt(ax, az);
  choose(1, 0.1, 0); press(); await play(2); held(2.6); await play(75);
  const S1 = await h.read('S'), b1 = brushesNow()[0], R1 = b1 ? b1.r : 5;
  out.heat = { hint: P.hint, b: b1, T: hotIn(S1, ax, az, R1 * 0.5), T2: hotIn(S1, ax + R1 * 2, az, 1.5), T3: hotIn(S1, ax + R1 * 3.3, az, 1.5), s: took() };
  await shot('fire-1-white-heat');
  lift(); await play(36);
  const S2 = await h.read('S');
  out.heat.later = { T: hotIn(S2, ax, az, R1 * 0.5), burning_m2: fireIn(S2, ax, az, R1 * 3), burningBeyond_m2: +(fireIn(S2, ax, az, R1 * 3) - fireIn(S2, ax, az, R1 * 1.1)).toFixed(1) };
  // (2) Fire out
  choose(1, 0.3, 2); press(); await play(2); held(0.4); await play(3);
  const bo = brushesNow()[0], Ro = bo ? bo.r : 20, before = { burning_m2: fireIn(S2, ax, az, Ro * 0.8), T: hotIn(S2, ax, az, Ro * 0.8) };
  await play(22);
  const S3 = await h.read('S');
  out.fireOut = { hint: P.hint, b: bo, before, after: { burning_m2: fireIn(S3, ax, az, Ro * 0.8), T: hotIn(S3, ax, az, Ro * 0.8) }, s: took() };
  await shot('fire-2-out');
  lift(); await play(8);
  // (3) the Fireball
  const tx = sx + 42, tz = sz - 26; aimAt(tx, tz);
  choose(1, 0.4, 1); press(); await play(2); held(2.4); await play(3);
  { const wx = tx - pl.x, wz = tz - pl.z, d = Math.hypot(wx, wz), co = Math.cos(cam.yaw), si = Math.sin(cam.yaw); slide(wx * co + wz * si, wx * si - wz * co, Math.min(1, Math.max(0, (d - 0.9 - 15) / 95))); await play(2); }
  const inHand = P.balls[0] ? { r: +P.balls[0].r.toFixed(2), burstR: +P.balls[0].burstR.toFixed(1), hint: P.hint, b: brushesNow().find(q => q.kind === 2 && q.mode === 2) } : null;
  await shot('fire-3-ball-in-hand');
  lift(); await play(22);
  const mid = P.balls[0] ? { x: Math.round(P.balls[0].x), y: +(P.balls[0].y - g.map.solidAt(P.balls[0].x, P.balls[0].z)).toFixed(1), z: Math.round(P.balls[0].z) } : null, flames = (await census(2));
  await shot('fire-4-ball-flying');
  let nb = 0; while (P.balls.length && nb < 60) { await play(2); nb += 2; }
  const lb = P.lastBurst ? { ...P.lastBurst } : null;
  await play(24);
  const S4 = await h.read('S');
  out.fireball = { inHand, mid, flamesInView: flames[8], burst: lb, off_m: lb ? +Math.hypot(lb.x - tx, lb.z - tz).toFixed(1) : null, burning_m2: lb ? fireIn(S4, lb.x, lb.z, lb.r * 1.5) : 0, T: lb ? hotIn(S4, lb.x, lb.z, lb.r) : 0, s: took() };
  await shot('fire-5-burst');
  // (4) onto the pond
  if (pd) {
    await stand(pd.x - 6, pd.z + 55, 0.1, 0.25, 9); aimAt(pd.x, pd.z);
    const f0 = fogsNow();
    await throwAt(pd.x, pd.z, 0.4);
    nb = 0; while (P.balls.length && nb < 80) { await play(2); nb += 2; }
    const lw = P.lastBurst ? { ...P.lastBurst } : null;
    await play(4);
    out.onWater = { burst: lw, fogsBefore: f0, fogs: fogsNow(), waterThere: +P.waterAt(pd.x, pd.z).toFixed(2), s: took() };
    await shot('fire-6-on-water');
    // (5) at a walking tornado
    const wx = pd.x - 70, wz = pd.z + 45;
    await stand(wx + 10, wz + 60, 0.0, 0.25, 9); aimAt(wx, wz);
    choose(0, 0.33, 1); press(); await play(2); held(2.4); await play(3); slide(1, 0, 0.3); await play(2); lift(); await play(2);
    const tw = P.pulses.find(q => q.t > 0 && q.tag === 'tornado');
    if (tw) {
      const Tf = 0.9 + 60 / 50;
      aimAt(tw.args[0] + tw.vx * Tf, tw.args[1] + tw.vz * Tf);
      await throwAt(tw.args[0] + tw.vx * Tf, tw.args[1] + tw.vz * Tf);
      nb = 0; while (P.balls.length && nb < 90) { await play(2); nb += 2; }
      const lt = P.lastBurst ? { ...P.lastBurst } : null;
      await play(20);
      const c5 = await census(2), patch = P.pulses.find(q => q.t > 0 && q.tag === 'burst');
      out.fireWhirl = { tornado: { x: Math.round(tw.args[0]), z: Math.round(tw.args[1]), v: [+tw.vx.toFixed(1), +tw.vz.toFixed(1)], alive: tw.t > 0 }, burst: lt, hint: P.hint, patchRides: !!(patch && patch.ride), patchOff_m: patch ? +Math.hypot(patch.args[0] - tw.args[0], patch.args[1] - tw.args[1]).toFixed(1) : null, flamesInView: c5[8], embersInView: c5[5], s: took() };
      await stand(tw.args[0] + 8, tw.args[1] + 48, 0.0, 0.2, 9); aimAt(tw.args[0], tw.args[1]); await play(2);
      await shot('fire-7-fire-whirl');
    }
  }
  choose(1, 0.4, 0);
  const fo = out.fireOut, fbl = out.fireball;
  (out.pass = out.pass || {}).fire = {
    tenTimesHotter: out.heat.T > 4000 && out.heat.hint === 'Heat: white hot',
    feltFromAfar: out.heat.T2 > 280 && out.heat.later.burningBeyond_m2 > 5,
    staysHot: out.heat.later.T > 1600,
    fireOut: fo.before.burning_m2 > 20 && fo.after.burning_m2 < 0.05 * fo.before.burning_m2 && fo.after.T < 200,
    fireballFlies: !!(fbl.inHand && fbl.mid && fbl.mid.y > 2 && fbl.flamesInView > 40),
    fireballBursts: !!(fbl.burst && fbl.off_m < 6 && fbl.burning_m2 > 10),
    steamOnWater: !!(out.onWater && out.onWater.burst && out.onWater.burst.water && out.onWater.fogs >= out.onWater.fogsBefore + 3),
    fireWhirl: !!(out.fireWhirl && out.fireWhirl.burst && out.fireWhirl.burst.whirl && out.fireWhirl.patchRides && out.fireWhirl.patchOff_m < 1) };
}
return out;
