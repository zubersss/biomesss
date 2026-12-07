// node tools/tests/robe.test.mjs: the player's robe (gpu/figure.js buildFigure, Robe; the owner, 2026-12-07: "give me
// a flowly robe make it dark blue make sure it sways in the wind and cover my characters head ... and give me better
// animations when it comes to landing and flight").
//   the mesh: the skirt (part 8), the hood (part 9) and the sleeves are there, every number finite, the hood open in
//     front (no triangle of it crosses the face's middle), the skirt reaching the ankles;
//   the hem: trails back from the way the figure goes (more running than walking, never past ROBE.most), swings
//     forward when it stops, blows with the wind when the figure stands still;
//   a landing crouches it as deep as the fall was hard, and it is up again within a second;
//   a turn in flight banks it into the turn, level again flying straight.
globalThis.GPUBufferUsage = {}; globalThis.GPUTextureUsage = {};
const { buildFigure, Robe, ROBE } = await import('../../src/gpu/figure.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const f = buildFigure(), V = f.vertices, I = f.indices, nv = V.length / 7;
const parts = new Set(); let finite = true, skirtLow = 9, hoodTop = 0;
for (let i = 0; i < nv; i++) { for (let k = 0; k < 7; k++) if (!Number.isFinite(V[i * 7 + k])) finite = false; const p = V[i * 7 + 6]; parts.add(Math.floor(p + 1e-6));
  if (p > 7.5 && p < 8.5) skirtLow = Math.min(skirtLow, V[i * 7 + 1]); if (p > 8.5) hoodTop = Math.max(hoodTop, V[i * 7 + 1]); }
ok(finite, 'every vertex number is finite');
ok(parts.has(8) && parts.has(9), 'the skirt and the hood are there');
ok(skirtLow < 0.15, `the skirt reaches the ankles (${skirtLow.toFixed(2)} m)`);
ok(hoodTop > 1.82, `the hood covers the head (its top ${hoodTop.toFixed(2)} m)`);
let cross = 0, maxI = 0;
for (let t = 0; t < I.length; t += 3) {
  maxI = Math.max(maxI, I[t], I[t + 1], I[t + 2]);
  const vs = [I[t], I[t + 1], I[t + 2]];
  if (!vs.every(i => V[i * 7 + 6] > 8.5)) continue;
  // (the face's middle: in front of the head (z < -0.1), at the eyes' height, within 5 cm of the middle)
  const cx = vs.reduce((a, i) => a + V[i * 7], 0) / 3, cy = vs.reduce((a, i) => a + V[i * 7 + 1], 0) / 3, cz = vs.reduce((a, i) => a + V[i * 7 + 2], 0) / 3;
  if (Math.abs(cx) < 0.05 && cy > 1.55 && cy < 1.7 && cz < -0.1) cross++;
}
ok(maxI < nv, 'the indices are within the vertices');
ok(cross === 0, `the hood is open in front of the face (${cross} triangles across it)`);
// the hem
const run = (r, pl, secs, fu = new Float32Array(20)) => { for (let t = 0; t < secs; t += 1 / 30) r.step(1 / 30, pl, fu); return fu; };
const base = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, flying: false, fast: false, landed: 0, windX: 0, windZ: 0 });
{ const r = new Robe(), pl = base(); pl.vz = -3; const fu = run(r, pl, 3);   // (yaw 0: facing -z; walking forward)
  const walk = fu[14]; pl.vz = -8; run(r, pl, 3, fu); const runZ = fu[14];
  ok(walk > 0.04 && runZ > walk, `the hem trails back walking (${walk.toFixed(2)} m) and more running (${runZ.toFixed(2)} m)`);
  pl.vz = -150; run(r, pl, 3, fu); ok(fu[14] <= ROBE.most * 1.2 + 1e-6, `never past its most in fast flight (${fu[14].toFixed(2)} m)`);
  pl.vz = -8; run(r, pl, 3, fu); pl.vz = 0; let fwd = 1; for (let t = 0; t < 1.5; t += 1 / 30) { r.step(1 / 30, pl, fu); fwd = Math.min(fwd, fu[14]); }
  ok(fwd < -0.02, `stopping, the hem swings forward past the legs (${fwd.toFixed(2)} m)`);
  run(r, pl, 6, fu); ok(Math.abs(fu[14]) < 0.01 && Math.abs(fu[12]) < 0.01, 'standing still in still air it hangs straight');
  pl.windX = 10; run(r, pl, 4, fu); ok(fu[12] > 0.1, `the wind blows it (a wind from the left: ${fu[12].toFixed(2)} m to the right)`);
  ok(fu[15] > 0.5, `and it flutters (${fu[15].toFixed(2)})`); }
{ const r = new Robe(), pl = base(), fu = new Float32Array(20);
  pl.landed = 4; r.step(1 / 30, pl, fu); pl.landed = 0; let soft = 0; for (let t = 0; t < 0.3; t += 1 / 30) { r.step(1 / 30, pl, fu); soft = Math.max(soft, fu[16]); }
  run(r, pl, 1, fu);
  pl.landed = 20; r.step(1 / 30, pl, fu); pl.landed = 0; let hard = 0; for (let t = 0; t < 0.3; t += 1 / 30) { r.step(1 / 30, pl, fu); hard = Math.max(hard, fu[16]); }
  ok(hard > 0.9 && soft > 0.2 && soft < hard, `a landing crouches it, a hard one deeper (${soft.toFixed(2)}, ${hard.toFixed(2)})`);
  run(r, pl, 1, fu); ok(fu[16] < 0.02, `up again within a second (${fu[16].toFixed(3)})`); }
{ const r = new Robe(), pl = base(), fu = new Float32Array(20); pl.flying = true;
  let bank = 0; for (let t = 0; t < 2; t += 1 / 30) { pl.yaw += 0.6 / 30; pl.vx = 30 * Math.sin(pl.yaw); pl.vz = -30 * Math.cos(pl.yaw); r.step(1 / 30, pl, fu); bank = fu[18]; }
  ok(bank > 0.5 && bank <= ROBE.bank + 1e-6, `a right turn in flight banks it right (${bank.toFixed(2)} rad)`);
  run(r, pl, 3, fu); ok(Math.abs(fu[18]) < 0.02, 'level again flying straight');
  pl.fast = true; run(r, pl, 3, fu); ok(fu[17] > 0.95, 'fast flight takes the swept-back pose'); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
