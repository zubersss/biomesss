// The ten newer powers on the lab, each measured in the fields: lightning, earth, lava, growth, snow, sand, geyser,
// meteor, mist, shockwave. Run: node tools/phys.cjs tools/tests/lab-powers2.js --url "?place=lab&nogov&look=desert"
const n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
const k4 = (x, z) => (Math.floor(z / cell) * n + Math.floor(x / cell)) * 4;
const k1 = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const P = g.powers;
// cast a power through the powers' own logic: held `ms` (dir: slid that way on the pad), or tapped
const cast = async (sel, x, z, area, ms, dir, str = 1) => {
  // (the player steps up near it first: an aim further than 150 m is drawn back toward the player)
  g.player.x = x - 18; g.player.z = z + 18;
  const input = { sel, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag: str, peak: str } };
  const aim = { x, y: g.map.solidAt(x, z), z };
  for (let t = 0; t <= ms; t += 33.3) { input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; await h.run(1); }
  input.cast.down = false; input.cast.released = true; input.cast.heldMs = ms; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
  input.cast.released = false;
  const idle = { sel, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
  return async steps => { for (let i = 0; i < steps; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); await h.run(1); } };
};
g.pause(true);
await h.run(20);
// ---- lightning: a bolt on the meadow sets it alight
await h.stand(200, 520, 0, 0.25, 9);
{ const after = await cast(5, 200, 500, 0.3, 60); await after(4); const S = await h.read('S'); out.bolt = { temp: Math.round(S[k4(200, 500) + 1]), fire: +S[k4(200, 500) + 3].toFixed(2) }; await h.shot('1-bolt'); await after(60);
  want('a bolt sets what it strikes alight', out.bolt.temp > 400 || out.bolt.fire > 0.2, out.bolt); }
// ---- earth: a ridge rises, a chasm opens, a quake brings a steep pile of sand down
{ const E0 = await h.read('E'); const after = await cast(6, 600, 380, 0.4, 2600, [1, 0]); await after(30); const E = await h.read('E');
  let most = 0; for (let x = 600; x < 640; x += 3) most = Math.min(most, E[k4(x, 380) + 1]); out.ridge = +(-most).toFixed(2);
  want('a ridge of rock rises (metres)', out.ridge > 4, out.ridge); }
{ const after = await cast(6, 560, 440, 0.4, 100); await after(50); const E = await h.read('E'); let deep = 0; for (let x = 520; x < 600; x += 3) for (let z = 400; z < 480; z += 3) deep = Math.max(deep, E[k4(x, z) + 1]); out.chasm = +deep.toFixed(2);
  want('a chasm opens (metres deep)', out.chasm > 2, out.chasm); }
{ // (the tallest pile of sand in the dunes, before and after a quake over them)
  const tallest = L => { let m = 0; for (let x = 610; x < 690; x += 3) for (let z = 260; z < 340; z += 3) if (Math.hypot(x - 650, z - 300) < 30) m = Math.max(m, L[k4(x, z)]); return m; };
  const top0 = tallest(await h.read('L'));
  const after = await cast(6, 650, 300, 1.0, 4000); await after(30);
  const top = tallest(await h.read('L'));
  out.quake = { tallestSandBefore: +top0.toFixed(2), after: +top.toFixed(2) };
  want('a quake brings the dunes down (their tallest sand inside it is lower)', top < top0 - 0.3, out.quake); }
// ---- lava: poured on the meadow, it runs, sets the grass alight, cools to rock; in the pond it boils the water
await h.stand(330, 560, -1.57, 0.25, 10);
{ const after = await cast(7, 300, 560, 0.4, 4000); await after(10); await h.shot('2-lava'); const Lv = await h.read('Lv'), S = await h.read('S');
  let molten = 0, far = 0; for (let x = 270; x < 330; x += 3) for (let z = 530; z < 590; z += 3) { const v = Lv[k4(x, z)]; molten += v; if (v > 0.01 && Math.hypot(x - 300, z - 560) > 8) far++; }
  out.lava = { moltenM3: Math.round(molten * cell * cell), cellsBeyond8m: far, groundTemp: Math.round(S[k4(300, 560) + 1]) };
  want('lava pours, spreads and heats the ground', out.lava.moltenM3 > 20 && out.lava.cellsBeyond8m > 3 && out.lava.groundTemp > 500, out.lava);
  await after(900); const Lv2 = await h.read('Lv'); let rock = 0, mol2 = 0; for (let x = 270; x < 330; x += 3) for (let z = 530; z < 590; z += 3) { rock += Lv2[k4(x, z) + 1]; mol2 += Lv2[k4(x, z)]; }
  out.lavaLater = { rockM3: Math.round(rock * cell * cell), moltenM3: Math.round(mol2 * cell * cell) };
  want('half a minute later most of it has set as rock', out.lavaLater.rockM3 > out.lavaLater.moltenM3, out.lavaLater); await h.shot('3-lava-set'); }
{ const D0 = await h.read('D'); let w0 = 0; for (let x = 400; x < 440; x += 3) for (let z = 620; z < 660; z += 3) w0 += D0[k1(x, z)];
  const after = await cast(7, 420, 640, 0.4, 3000); await after(60); const D = await h.read('D'); let w1 = 0; for (let x = 400; x < 440; x += 3) for (let z = 620; z < 660; z += 3) w1 += D[k1(x, z)];
  const Lv = await h.read('Lv'); let rock = 0; for (let x = 400; x < 440; x += 3) for (let z = 620; z < 660; z += 3) rock += Lv[k4(x, z) + 1];
  out.lavaInPond = { waterBefore: Math.round(w0 * 9), waterAfter: Math.round(w1 * 9), rockM3: Math.round(rock * 9) };
  want('lava in the pond boils water off and sets as rock', w1 < w0 && rock > 0.5, out.lavaInPond); }
// ---- growth: the burnt patch from the bolt grows back
{ const S0 = await h.read('S'), X0 = await h.read('X'); const before = { fuel: +S0[k4(200, 500) + 2].toFixed(2), char: +X0[k4(200, 500)].toFixed(2) };
  const after = await cast(8, 200, 500, 0.4, 4000); await after(30); const S = await h.read('S'), X = await h.read('X');
  out.growth = { before, after: { fuel: +S[k4(200, 500) + 2].toFixed(2), char: +X[k4(200, 500)].toFixed(2) } };
  want('growth brings the fuel back and the char goes', out.growth.after.fuel > before.fuel + 0.1 && out.growth.after.char < before.char * 0.6 + 0.01, out.growth); }
// ---- snow and sand from the sky
{ const L0 = await h.read('L'); const after = await cast(9, 250, 300, 0.3, 4000); await after(20); const L = await h.read('L');
  out.snowfall = +(L[k4(250, 300) + 1] - L0[k4(250, 300) + 1]).toFixed(3); want('snow falls (m)', out.snowfall > 0.05, out.snowfall); }
{ const L0 = await h.read('L'); const after = await cast(10, 150, 300, 0.3, 4000); await after(40); const L = await h.read('L');
  out.sandfall = +(L[k4(150, 300)] - L0[k4(150, 300)]).toFixed(3); want('sand pours down (m)', out.sandfall > 0.05, out.sandfall); }
// ---- geyser: water and heat at the vent
await h.stand(200, 460, 3.14, 0.12, 9);
{ const D0 = await h.read('D'); const after = await cast(11, 200, 420, 0.3, 3000); await h.shot('4-geyser'); await after(1); const D = await h.read('D'), S = await h.read('S');
  out.geyser = { water: +(D[k1(200, 420)] - D0[k1(200, 420)]).toFixed(2), ventTemp: Math.round(S[k4(200, 420) + 1]) };
  want('a geyser brings water and its vent is boiling hot', out.geyser.water > 0.05 && out.geyser.ventTemp > 90, out.geyser); }
// ---- meteor: a crater with a rim, and fire
await h.stand(380, 470, 0, 0.2, 12);
{ const after = await cast(12, 380, 420, 0.5, 100); await after(42); await h.shot('5-meteor'); await after(20); const E = await h.read('E');
  out.crater = { middle: +E[k4(380, 420) + 1].toFixed(2), rim: +Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map(a => E[k4(380 + Math.cos(a) * 8.5, 420 + Math.sin(a) * 8.5) + 1])).toFixed(2) };
  want('a meteor leaves a crater with a raised rim', out.crater.middle > 1.5 && out.crater.rim < -0.1, out.crater); }
// ---- mist: a fog bank damps the ground
{ const S0 = await h.read('S'); const after = await cast(13, 470, 470, 0.4, 3000); await after(60); const S = await h.read('S');
  out.mist = { wetBefore: +S0[k4(470, 470)].toFixed(2), wetAfter: +S[k4(470, 470)].toFixed(2), fog: +P.fogs[3].toFixed(2) };
  want('mist lies on the ground and damps it', out.mist.fog > 0.1 && out.mist.wetAfter > out.mist.wetBefore + 0.05, out.mist); await h.shot('6-mist'); }
// ---- shockwave: it flattens the grass and blows the leaves off the grove
{ const X0 = await h.read('X'); let c0 = 0; for (let x = 180; x < 240; x += 3) for (let z = 520; z < 580; z += 3) c0 += X0[k4(x, z) + 1];
  const after = await cast(14, 210, 550, 0.6, 100); await after(10); await h.shot('7-shockwave'); await after(30); const X = await h.read('X'), E = await h.read('E');
  let c1 = 0, flat = 0; for (let x = 180; x < 240; x += 3) for (let z = 520; z < 580; z += 3) { c1 += X[k4(x, z) + 1]; flat = Math.max(flat, E[k4(x, z) + 2]); }
  out.shock = { crownsBefore: +c0.toFixed(1), crownsAfter: +c1.toFixed(1), mostFlattened: +flat.toFixed(2) };
  want('a ring of force strips the crowns and flattens what grows', c1 < c0 * 0.97 && flat > 0.2, out.shock); }
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
