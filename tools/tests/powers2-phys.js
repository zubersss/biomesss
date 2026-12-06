// The powers' new things (batch 2, notes/powers-new.md) in the world: the real game is played frame by frame with
// thumbs put down, slid and lifted by the test, and the fields are read before and after.
// Each frame played costs seconds on the software GPU, so a case holds its thumb down "since" some seconds ago
// (held()) and sets how far a power has built (the unit test tools/tests/powers2.test.mjs covers the building) to get
// to what the world does with it. Run one power at a time (each takes about ten minutes on the rig):
//   node tools/phys.cjs tools/tests/powers2-phys.js --port 8092 --url "?place=prairie&nogov&t=wind" --out shot.png --w 1204 --h 540
// t: wind | gravity | fire | water | ice | storm | mist | time | space (or several, with commas between)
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
const choose = (sel, area) => { T.sel = sel; T.area = area; };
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

if (which.includes('wind')) {
  // A whirl held past full by a pond becomes a tornado; slid east it walks over the pond: the pond is lowered and
  // the ground down wind of it is wetted (the spout rains out), with nobody holding it.
  const pd = pond(); out.pond = pd;
  const wx = pd.x - 30, wz = pd.z;                      // the whirl begins 30 m west of the pond's middle
  await stand(wx - 5, wz + 70, 0.2, 0.16, 9); aimAt(wx, wz);
  const D0 = await h.read('D'), S0 = await h.read('S');
  out.before = { pond_m3: Math.round(sumIn(D0, 1, 0, pd.x, pd.z, 30)), wetEast: +sumIn(S0, 4, 0, pd.x + 45, pd.z, 25).toFixed(0) };
  choose(0, 0.3); press(); await play(2); held(3); await play(10); P.over = 0.97; await play(6);
  out.tornado = { hint: P.hint, over: +P.over.toFixed(2), b: brushesNow()[0], meter: T.elMeter.textContent, s: took() };
  slide(1, 0, 1); await play(6);
  out.sent = { hint: P.hint, sent: P.sent, b: brushesNow() };
  lift(); await play(secs(1.9));
  out.walking = { hint: P.hint, b: brushesNow(), watch: { ...P.watch }, whirlOn: Array.from(g.scene.whirlOn), whirls: Array.from(g.world.whirls).map(v => +v.toFixed(1)), s: took() };
  await shot('wind-2-over-the-pond');
  await play(secs(3));
  out.beyond = { b: brushesNow(), s: took() };
  const D1 = await h.read('D'), S1 = await h.read('S');
  out.after = { pond_m3: Math.round(sumIn(D1, 1, 0, pd.x, pd.z, 30)), wetEast: +sumIn(S1, 4, 0, pd.x + 45, pd.z, 25).toFixed(0) };
  out.pass = { becameTornado: out.tornado.hint === 'Tornado: full', sent: out.sent.sent === true, walked: !!out.beyond.b.find(q => q.kind === 1 && q.x > pd.x + 15), pondLowered: out.after.pond_m3 < out.before.pond_m3 * 0.97, wetterDownWind: out.after.wetEast > out.before.wetEast * 1.05 };
  await shot('wind-3-after');
}
if (which.includes('gravity')) {
  // A gather held over a pond draws its water up; slid, it is thrown: the water flies east with it and comes down
  // some 80 m off. Then a lift let go at full leaves the ground light: the player's weight there is a quarter.
  const pd = pond(); out.pond = pd;
  await stand(pd.x + 30, pd.z + 75, 0, 0.2, 9); aimAt(pd.x, pd.z);
  const land = { x: pd.x + 78, z: pd.z };
  const D0 = await h.read('D');
  out.before = { pond_m3: Math.round(sumIn(D0, 1, 0, pd.x, pd.z, 30)), land_m3: Math.round(sumIn(D0, 1, 0, land.x, land.z, 35)) };
  choose(3, 0.55); press(); await play(2); held(3); await play(10); P.might = 0.6; await play(45);
  out.gather = { hint: P.hint, might: +P.might.toFixed(2), b: brushesNow()[0], s: took() };
  slide(1, 0, 0.5); await play(20);
  out.thrown = { hint: P.hint, sent: P.sent, b: brushesNow() };
  await shot('gravity-1-thrown');
  await play(30); lift(); await play(30);
  out.landing = { hint: P.hint, b: brushesNow(), s: took() };
  await play(30);
  await shot('gravity-2-landed');
  const D1 = await h.read('D');
  out.after = { pond_m3: Math.round(sumIn(D1, 1, 0, pd.x, pd.z, 30)), land_m3: Math.round(sumIn(D1, 1, 0, land.x, land.z, 35)) };
  // the moon patch: where the player stands
  aimAt(pl.x, pl.z);
  choose(3, 0.4); press(); await play(2); slide(0, 1, 1); held(1); await play(12);
  out.lift = { hint: P.hint, charge: +P.charge.toFixed(2) };
  lift(); await play(20);
  out.moon = { hint: P.hint, b: brushesNow(), weight: +g.around.gravity.toFixed(2), up: +(pl.y - g.map.solidAt(pl.x, pl.z)).toFixed(1), s: took() };
  out.pass = { thrown: out.thrown.sent === true, pondLowered: out.after.pond_m3 < out.before.pond_m3 * 0.97, waterLanded: out.after.land_m3 > out.before.land_m3 + 3,
    moonPatch: !!out.moon.b.find(q => q.kind === 4 && q.mode === 0), moonLight: out.moon.weight < 0.6 };
}
if (which.includes('fire')) {
  // Heat held on grass sets it alight; held on past full, a firestorm rises out of the fire: a whirl the simulation
  // draws as a fire whirl. Let go, it lives on what burns under it. Then heat held on a pond: steam, puffs of fog.
  const [sx, sz] = g.map.meta.start;
  await stand(sx, sz, 0, 0.2, 9); const fx = sx, fz = sz - 28; aimAt(fx, fz);
  choose(1, 0.45); press(); await play(2); held(3); await play(36);
  out.heat = { hint: P.hint, fireAtAim: +P.aimIs.fire.toFixed(2), over: +P.over.toFixed(2), s: took() };
  P.over = Math.max(P.over, 0.9); await play(14);
  out.firestorm = { hint: P.hint, over: +P.over.toFixed(2), b: brushesNow(), watch: { ...P.watch }, whirlOn: Array.from(g.scene.whirlOn), whirls: Array.from(g.world.whirls).map(v => +v.toFixed(1)) };
  await shot('fire-1-firestorm');
  lift(); await play(60);
  out.alone = { hint: P.hint, b: brushesNow(), watch: { ...P.watch }, whirlOn: Array.from(g.scene.whirlOn), s: took() };
  await shot('fire-2-by-itself');
  const pd = pond();
  await stand(pd.x, pd.z + 45, 0, 0.2, 9); aimAt(pd.x, pd.z);
  choose(1, 0.3); press(); await play(2); held(3); await play(40);
  out.steam = { hint: P.hint, waterAtAim: +P.aimIs.water.toFixed(2), fogs: Array.from(P.fogs).filter((v, k) => k % 4 === 3 && v > 0).length, s: took() };
  await shot('fire-3-steam');
  lift(); await play(2);
  out.pass = { caught: out.heat.fireAtAim >= 0.15 || out.firestorm.watch.fire >= 0.15, firestorm: /Firestorm/.test(out.firestorm.hint), fireWhirl: out.firestorm.whirlOn.includes(2),
    livesOn: !!out.alone.b.find(q => q.kind === 1 && q.mode === 1 && q.s > 20), steam: out.steam.hint === 'Heat: steam' && out.steam.fogs >= 2 };
}
return out;
