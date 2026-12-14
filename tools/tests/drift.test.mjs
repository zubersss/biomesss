// Drifting sand and snow without a GPU (round G2, game/drift.js, the CPU twin of GRANULAR's pickup): Owen's flux and
// its threshold, the speed-up, and a strip of cells along the wind over a dune: scoured on the windward face, laid
// down in the lee, the crest walking down wind, nothing made or lost, the same at the phone's schedule as every frame.
// Run: node tools/tests/drift.test.mjs
import { DRIFT, USTAR_PER_U, owenFlux, loadEq, relax, stripStep } from '../../src/game/drift.js';
import { GRANULAR, WATER_DEPTH, PARTICLES } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;

check('u* = 0.4 u / ln(10 / 1e-4) = 0.0347 u', near(USTAR_PER_U, 0.03474, 1e-5), { USTAR_PER_U });
check('dry sand starts to move at 6.3 m/s (u*t 0.22), fresh snow at 5.8 (0.20)', near(DRIFT.sand.ust / USTAR_PER_U, 6.33, 0.01) && near(DRIFT.snow.ust / USTAR_PER_U, 5.76, 0.01), {});
check('no flux at or below the threshold, none for nonsense', owenFlux(0.22, 0.22) === 0 && owenFlux(0.1, 0.22) === 0 && owenFlux(NaN, 0.22) === 0, {});
const q12 = owenFlux(USTAR_PER_U * 12, 0.22);
// (field fluxes at u* 0.4: 0.01..0.03 kg/m/s, e.g. Sherman & Li 2012)
check('at 12 m/s Owen carries 0.017 kg/m/s', near(q12, 0.0166, 0.0005), { q12 });
check('far over the threshold the flux goes as u*^3', near(owenFlux(4, 0.22) / owenFlux(2, 0.22), 8, 0.1), {});
let mono = true; for (let u = 6; u < 40; u += 0.5) if (owenFlux(USTAR_PER_U * (u + 0.5), 0.22) < owenFlux(USTAR_PER_U * u, 0.22)) mono = false;
check('the flux never falls as the wind rises', mono, {});
check('morfac 100 by default: the load at 12 m/s is 100 times the real 0.00104 mm', DRIFT.morfac === 100 && near(loadEq(12, 10, DRIFT.sand), 0.1039, 0.001) && near(loadEq(12, 10, DRIFT.sand, 1), 0.001039, 1e-5), { eq: loadEq(12, 10, DRIFT.sand) });
check('a strong wind\'s lee fills by q morfac / (rho_bed L_s) = 3.1 cm a minute at 12 m/s', near(owenFlux(USTAR_PER_U * 12, 0.22) * DRIFT.morfac / (1600 * DRIFT.Ls) * 60, 0.031, 0.001), {});
check('the sand\'s picture reaches its birth cap (0.036) from about 7.3 m/s, as the old law did, whatever morfac', near(0.25 * DRIFT.picture / DRIFT.morfac * loadEq(7.3, 7.3, DRIFT.sand), 0.036, 0.004), {});
check('the snow\'s picture is 1 (a birth every time) at 10 m/s, as the old look, and capped there', near(0.03 * DRIFT.snowPicture / DRIFT.morfac * loadEq(10, 10, DRIFT.snow), 1, 0.01) && DRIFT.snowCap === 1
  && PARTICLES.includes('min(a.y * ' + String(0.03 * DRIFT.snowPicture / DRIFT.morfac)), {});
check('the relaxation is a share 0..1, larger the faster the wind', relax(0.1, 10, DRIFT.sand) > relax(0.1, 2, DRIFT.sand) && relax(0.1, 10, DRIFT.sand) < 1 && relax(0, 10, DRIFT.sand) === 0, {});
check('the shader takes the twin\'s numbers', GRANULAR.includes(String(USTAR_PER_U)) && GRANULAR.includes('0.22, 1600.0') && GRANULAR.includes('0.2, 350.0') && GRANULAR.includes(String(DRIFT.morfac * 1000) + '.0'), {});

// ---- a dune in a strip of 3 m cells along a 12 m/s wind
// The wind over it as the stage has it (uS): faster climbing the windward face, slower in the lee of the crest (the
// face that falls steeper than 0.12 in the wind's direction shelters the cells behind it, for some three cells).
const cell = 3, n = 120;
const windOver = (h, u0) => {
  const u = new Array(n);
  for (let i = 0; i < n; i++) {
    const up = i > 0 ? h[i - 1] : h[i], up3 = i > 2 ? h[i - 3] : h[0], dn = i < n - 1 ? h[i + 1] : h[i];
    const rise = (dn - up) / (2 * cell);
    const shade = Math.max((up - h[i]) / cell, (up3 - h[i]) / (3 * cell)) - 0.12;
    u[i] = u0 * Math.min(Math.max(1 + 1.3 * rise, 0.75), 1.35) * (1 - 0.8 * Math.min(Math.max(shade * 3.5, 0), 1));
  }
  return u;
};
const dune = () => Array.from({ length: n }, (_, i) => 1 + 4 * Math.exp(-((((i - 40) * cell) / 24) ** 2)));     // sand over the rock (m)
const run = (secs, dt, morfac = DRIFT.morfac) => {
  const bed = dune(), air = new Array(n).fill(0), m0 = bed.reduce((s, b) => s + b, 0);
  const eqIn = loadEq(12, Math.min(12, 0.45 * cell / dt), DRIFT.sand, morfac);
  let gone = 0, came = 0;
  for (let t = 0; t < secs - 1e-9; t += dt) {
    const u = windOver(bed, 12);
    // (what blows in at the up wind end carries the load of a flat bed at this wind: the dune is in a sand sea)
    const inflow = eqIn * Math.min(12, 0.45 * cell / dt) * dt / cell;
    came += inflow; gone += stripStep(bed, air, u, dt, cell, DRIFT.sand, inflow, morfac);
  }
  const m1 = bed.reduce((s, b) => s + b, 0) + air.reduce((s, a) => s + a, 0) / 1000;
  return { bed, air, balance: (m1 - m0) - (came - gone) / 1000, m0 };
};
const a = run(60, 4 / 30);
const b0 = dune(), crest0 = b0.indexOf(Math.max(...b0)), crest1 = a.bed.indexOf(Math.max(...a.bed));
let windward = 0, lee = 0;
for (let i = 0; i < n; i++) { const d = a.bed[i] - b0[i]; if (i >= crest0 - 10 && i <= crest0 - 4) windward += d; if (i > crest0 && i <= crest0 + 7) lee += d; }
check('a minute of 12 m/s wind: the windward face (4..10 cells up wind of the crest) is scoured and the lee (1..7 down wind) filled', windward < -0.002 && lee > 0.002, { windward, lee });
// (at morfac 1 the same, a hundredth as much: the factor only speeds it)
{ const r1 = run(60, 4 / 30, 1); let l1 = 0; for (let i = crest0 + 1; i <= crest0 + 7; i++) l1 += r1.bed[i] - b0[i];
  check('at morfac 1 the lee fills a hundredth as much (within 10 %)', near(lee / l1 / 100, 1, 0.1), { lee, l1 }); }
// (centre of mass of the dune above the flat, cells)
const com = b => { let s = 0, w = 0; for (let i = 0; i < n; i++) { const e = Math.max(b[i] - 1, 0); s += e * i; w += e; } return s / w; };
check('the dune walks down wind', com(a.bed) > com(b0) && crest1 >= crest0, { com0: com(b0), com1: com(a.bed), crest0, crest1 });
check('nothing made or lost: bed + air + what left - what came stays (m of bed x cells, 1e-9)', Math.abs(a.balance) < 1e-9 * a.m0, { balance: a.balance });
let finite = true; for (const v of [...a.bed, ...a.air]) if (!Number.isFinite(v) || v < -1e-12) finite = false;
check('every value a number, none below nought', finite, {});
// the same minute every frame and at the phone's four frames a step: the dune moves alike
const c = run(60, 1 / 30);
const moved = x => com(x.bed) - com(b0);
check('every frame or every fourth, the dune moves within 15 % alike', near(moved(c) / moved(a), 1, 0.15), { phone: moved(a), every: moved(c) });
// calm: what is in the air comes down within a few seconds and none is taken up
{
  const bed = new Array(n).fill(1), air = new Array(n).fill(20);
  for (let t = 0; t < 5; t += 4 / 30) stripStep(bed, air, new Array(n).fill(0), 4 / 30, cell);
  check('in a calm the air lets its load down within 5 s (to under 1 %: an e-fold of L_s / w_fall = 1 s)', Math.max(...air) < 0.2, { air: Math.max(...air) });
}
// below the threshold nothing is taken up
{
  const bed = new Array(n).fill(1), air = new Array(n).fill(0);
  for (let t = 0; t < 10; t += 4 / 30) stripStep(bed, air, new Array(n).fill(6), 4 / 30, cell);
  check('at 6 m/s (under 6.3) the bed does not move', bed.every(v => v === 1) && air.every(v => v === 0), {});
}
// snow drifts too, more of it for its lower density
check('fresh snow at 12 m/s carries more depth than sand (350 against 1600 kg/m3)', loadEq(12, 10, DRIFT.snow) > loadEq(12, 10, DRIFT.sand), {});
// one snow: what falls, what melts back and what drifts weigh the same (no water made by a freeze and thaw)
{ const m = /snow \+= rainHere \* dt \* ([0-9.e-]+) \* step/.exec(GRANULAR), melt = /d \+= meltOf\(l\.y, s\.y\) \* ([0-9.]+);/.exec(WATER_DEPTH);
  check('snowfall at 1000 / 350 its water, melt at 0.35: a freeze and thaw gives back what fell (1e-6)', !!m && !!melt && Math.abs(+m[1] * +melt[1] - 1) < 1e-6 && DRIFT.snow.rho === DRIFT.snowRho, { fall: m && m[1], melt: melt && melt[1] }); }
// near the threshold, with the gate between cells: nothing made or lost, and at morfac 1 sand still moves at 8 m/s
{ for (const [u0, mf] of [[6.5, 100], [8, 1], [12, 1]]) {
    const bed = new Array(n).fill(1), air = new Array(n).fill(0), m0 = n; let gone = 0;
    for (let t = 0; t < 30; t += 4 / 30) gone += stripStep(bed, air, new Array(n).fill(u0).map((v, i) => v * (1 + 0.1 * Math.sin(i / 7))), 4 / 30, cell, DRIFT.sand, 0, mf);
    const m1 = bed.reduce((s, b) => s + b, 0) + air.reduce((s, a) => s + a, 0) / 1000 + gone / 1000, moved = gone + air.reduce((s, a) => s + a, 0);
    check(`at ${u0} m/s, morfac ${mf}: nothing made or lost across the gated sides (1e-12), and sand moves`, Math.abs(m1 - m0) < 1e-12 * m0 && moved > 0, { d: m1 - m0, moved });
  } }
check('the shader gates each side by the pair, at the twin\'s load', GRANULAR.includes('let gate = step(vec4f(GATE)') && GRANULAR.includes('const GATE = ' + String(DRIFT.gate * DRIFT.morfac)), {});
// a thin bed: no more than 40 % of it a step, in the twin as in the shader
{ const bed = [2e-5, 2e-5, 2e-5], air = [0, 0, 0];
  stripStep(bed, air, [12, 12, 12], 4 / 30, cell, DRIFT.sand, 0, 100);
  check('a bed of 0.02 mm at 12 m/s, morfac 100: a step takes 40 % of it (twin), as the shader caps it', Math.abs(bed[1] - 1.2e-5) < 1e-12 && GRANULAR.includes('sand * 400.0);'), { bed }); }
console.log(ok ? 'all passed' : 'SOME FAILED');
if (!ok) process.exitCode = 1;
