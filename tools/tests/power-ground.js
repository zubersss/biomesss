// What the powers leave on the ground (round G4) on the lab, at the phone's schedule. Before / after on the same build:
// add &powerground=0. node tools/phys.cjs tools/tests/power-ground.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/pg.png --w 640 --h 360
//   ice     an Ice burst over the pond's damp sandy shore: cells frozen hard, then 6 s of 16 m/s wind over them: the
//           sand the wind took from the frozen patch (none, cemented) against the same shore unfrozen
//   thaw    then the cold lets go: how long the patch stays at freezing (the latent heat of its pores' water)
//   wind    the Wind power driven over the dunes: the sand moves down its way
//   water   a pour high on a sandy slope: the sand goes down the slope
//   bolt    a bolt on dry bare sand: glass and char round where it struck
//   bloom   bloom over burnt ground: the fuel comes back
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
if (map.meta.id !== 'lab') throw Error('Use ?place=lab');
const n = map.n, cell = map.cell, A = cell * cell, out = {}, fails = [], params = new URLSearchParams(location.search);
const on = params.get('powerground') !== '0';
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
const reset = async () => { sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes(); world.time = 0; world.dt = 1 / 30; world.wind = [0.5, 0.2]; world.rain = 0; world.gust = 0; await h.run(16); };
const cellsIn = (x, z, r) => { const ks = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot((i + 0.5) * cell - x, (j + 0.5) * cell - z) < r) ks.push(j * n + i); return ks; };
// (16-bit floats, as the fields hold them)
const f32a = new Float32Array(1), u32a = new Uint32Array(f32a.buffer);
const half = x => { f32a[0] = x; const b = u32a[0], s = (b >>> 16) & 0x8000, e = ((b >>> 23) & 0xff) - 127 + 15, m = b & 0x7fffff; if (e <= 0) return s; if (e >= 31) return s | 0x7c00; return s | (e << 10) | (m >> 13); };
const put = (name, arr) => { const d = new Uint16Array(arr.length); for (let k = 0; k < arr.length; k++) d[k] = half(arr[k]); for (const t of sim.fields[name].tex) gpu.device.queue.writeTexture({ texture: t }, d, { bytesPerRow: n * 8 }, [n, n, 1]); sim.wake?.(); };
async function makeDamp(x, z) { const L = await h.read('L'), S = await h.read('S'); for (const k of cellsIn(x, z, 22)) { L[k * 4] = 0.5; L[k * 4 + 1] = 0; S[k * 4] = 0.3; } put('L', L); put('S', S); await h.run(4); }
let bad = 0; const finite = a => { for (let k = 0; k < a.length; k++) if (!Number.isFinite(a[k])) bad++; };

// ---- ice over the damp shore, then wind, then the thaw
await reset();
{
  // (a patch of damp sand laid on the lab's flat ground: wet 0.3, frozen hard below -1 degree, 0.5 m of sand; damp
  // enough to freeze, dry enough that a 16 m/s wind lifts it when not frozen)
  const X = 300, Z = 420; await makeDamp(X, Z);
  const best = [X, Z], patch = cellsIn(X, Z, 14);
  out.ice = { at: best, cells: patch.length };
  h.brush(0, { kind: 5, x: X, z: Z, r: 20, s: 3, mode: 1, last: 3 }); await h.run(90); h.clearBrushes(); await h.run(4);
  const S1 = await h.read('S');
  out.ice.frozenCells = patch.filter(k => S1[k * 4 + 1] <= -1 && S1[k * 4] > 0.25).length;
  out.ice.meanT = +(patch.reduce((s, k) => s + S1[k * 4 + 1], 0) / patch.length).toFixed(2);
  await h.shot('ice');
  // wind over it, 14 m/s for 6 s
  const La = await h.read('L');
  world.wind = [16, 0]; await h.run(180); world.wind = [0.5, 0.2];
  const Lb = await h.read('L'); finite(Lb);
  out.ice.sandTakenM3 = +(patch.reduce((s, k) => s + Math.max(La[k * 4] - Lb[k * 4], 0), 0) * A).toFixed(3);
  // the thaw: how long the patch's mean stays at or under nought, in the sun, up to 40 s
  let secs = 0;
  for (; secs < 40; secs += 2) { await h.run(60); const S = await h.read('S'); const m = patch.reduce((s, k) => s + S[k * 4 + 1], 0) / patch.length; if (m > 0.05) break; }
  out.ice.atFreezingSecs = secs;
}
// ---- the same shore, the same wind, not frozen (the reference: how much sand that wind takes there)
await reset();
{
  const [X, Z] = out.ice.at; await makeDamp(X, Z); const L0 = await h.read('L');
  const patch = cellsIn(X, Z, 14);
  world.wind = [16, 0]; await h.run(180); world.wind = [0.5, 0.2];
  const Lb = await h.read('L');
  out.ice.sandTakenUnfrozenM3 = +(patch.reduce((s, k) => s + Math.max(L0[k * 4] - Lb[k * 4], 0), 0) * A).toFixed(3);
}
if (on) {
  want('ice: the damp shore freezes hard', out.ice.frozenCells >= 0.5 * out.ice.cells, out.ice);
  want('ice: the wind takes no sand from frozen ground (under a tenth of what it takes unfrozen)', out.ice.sandTakenM3 <= 0.1 * Math.max(out.ice.sandTakenUnfrozenM3, 1e-3) + 0.01, out.ice);
}

// ---- wind over the dunes: the sand goes its way
await reset();
{
  const L0 = await h.read('L'), box = cellsIn(630, 400, 25);
  h.brush(0, { kind: 1, x: 630, z: 400, r: 25, s: 22, dx: 1, dz: 0, mode: 0 }); await h.run(90); h.clearBrushes(); await h.run(30);
  const L1 = await h.read('L'); let lost = 0, gainE = 0, gainW = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = (i + 0.5) * cell, z = (j + 0.5) * cell, d = L1[k * 4] - L0[k * 4];
    if (Math.abs(z - 400) > 30) continue; if (Math.hypot(x - 630, z - 400) < 25) { if (d < 0) lost -= d * A; } else if (x > 655 && x < 720) gainE += Math.max(d, 0) * A; else if (x < 605 && x > 540) gainW += Math.max(d, 0) * A; }
  out.wind = { strippedM3: +lost.toFixed(2), laidDownWindM3: +gainE.toFixed(2), laidUpWindM3: +gainW.toFixed(2) };
  want('wind: it strips the dunes and lays the sand down its way', lost > 0.5 && gainE > 2 * gainW, out.wind);
}
// ---- water poured high on a sandy slope (the dunes' flank)
await reset();
{
  const L0 = await h.read('L'), H0 = await h.read('H');
  h.brush(0, { kind: 3, x: 640, z: 300, r: 5, s: 4 }); await h.run(240); h.clearBrushes(); await h.run(60);
  const L1 = await h.read('L'); let dz = 0, w = 0, moved = 0;
  for (const k of cellsIn(640, 300, 60)) { const d = L1[k * 4] - L0[k * 4]; dz += d * H0[k]; w += d; moved += Math.abs(d) * A; }
  out.water = { sandMovedM3: +(moved / 2).toFixed(2), heightWeightedChange: +dz.toFixed(3) };
  want('water: the sand it moves goes down the slope (sand gained low, lost high)', out.water.sandMovedM3 > 0.1 && dz < 0, out.water);
}
// ---- a bolt on dry bare sand
await reset();
{
  h.brush(1, { kind: 6, x: 630, z: 520, r: 2.2 + 2.6, s: 1 }); h.brush(2, { kind: 15, x: 630, z: 520, r: 7, s: 0.35 }); await h.run(6); h.clearBrushes(); await h.run(20);
  const X = await h.read('X'); let glass = 0, char = 0, far = 0;
  for (const k of cellsIn(630, 520, 20)) { const i = k % n, j = Math.floor(k / n), d = Math.hypot((i + 0.5) * cell - 630, (j + 0.5) * cell - 520);
    if (X[k * 4 + 2] > 0.05) glass++; if (X[k * 4] > 0.05) { char++; far = Math.max(far, d); } }
  out.bolt = { glassCells: glass, charCells: char, charReachM: +far.toFixed(1) };
}
// ---- bloom over burnt ground
await reset();
{
  const S0 = await h.read('S'), ks = cellsIn(200, 540, 12);
  h.brush(0, { kind: 2, x: 200, z: 540, r: 12, s: 3000, mode: 1 }); await h.run(150); h.clearBrushes();
  // (until the fire has burnt out there: bloom held where it still burns is held back, and the fire eats what grows)
  for (let t = 0; t < 40; t++) { await h.run(30); const S = await h.read('S'); if (!ks.some(k => S[k * 4 + 3] > 0.01)) break; }
  const S1 = await h.read('S');
  h.brush(0, { kind: 9, x: 200, z: 540, r: 12, s: 1, mode: 0 }); await h.run(150); h.clearBrushes();
  const S2 = await h.read('S');
  const fuel = S => +(ks.reduce((s, k) => s + S[k * 4 + 2], 0) / ks.length).toFixed(3);
  out.bloom = { fuelBefore: fuel(S0), afterFire: fuel(S1), afterBloom: fuel(S2) };
  want('bloom: the fuel comes back after the fire', out.bloom.afterBloom > out.bloom.afterFire + 0.1, out.bloom);
}
out.powerground = on;
out.notNumbers = bad; want('every value a number', !bad, bad);
out.errors = gpu.errors || 0; want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
