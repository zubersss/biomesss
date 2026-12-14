// What the powers leave on the ground (round G4, game/powerground.js), without a GPU: damp ground freezes and thaws
// through its latent heat (an enthalpy, so that one big step and many small ones agree, and a bolt pays the same toll
// as the sun), and frozen damp ground is cemented. Run: node tools/tests/powerground.test.mjs
import { PG, thawStep, frozenOf, crushRun, crushRingAt, crushPick } from '../../src/game/powerground.js';
import { SLAM_MARK } from '../../src/game/crater.js';
import { GROUND, GRANULAR } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;
check('the latent heat of soaked ground is rho_w L 0.3 / C = 50.1 degrees\' worth', near(PG.latent, 50.1, 0.01), { latent: PG.latent });
const L = PG.latent * 1;      // (soaked)
check('dry ground (no latent heat) passes through as it would', thawStep(-5, 3, 0) === 3 && thawStep(2, -4, 0) === -4, {});
check('outside the band nothing changes', near(thawStep(-10, -5, L), -5, 1e-9) && near(thawStep(5, 20, L), 20, 1e-9), {});
check('frozen soaked ground warmed by 10 degrees\' worth from -1 stays in the band, a fifth of the ice melted', near(thawStep(-1, 9, L), -1 + 10 / (1 + L), 1e-9) && thawStep(-1, 9, L) < 0, { t: thawStep(-1, 9, L) });
// many small steps and one large agree (an enthalpy: what goes in is all spent)
let t = -5; for (let k = 0; k < 1000; k++) t = thawStep(t, t + 0.1, L);
check('a hundred degrees\' worth in a thousand steps or in one ends at the same heat (1e-6)', near(t, thawStep(-5, 95, L), 1e-6) && near(t, 95 - L, 1e-6), { t, one: thawStep(-5, 95, L) });
check('a bolt\'s 1600 degrees on frozen soaked ground pays only the latent toll', near(thawStep(-5, 1595, L), 1595 - L, 1e-6), {});
// freezing back takes the same heat out
let u = 5; for (let k = 0; k < 1000; k++) u = thawStep(u, u - 0.1, L);
check('cooling by a hundred degrees\' worth from 5 ends at 5 - 100 + latent heat (1e-6)', near(u, 5 - 100 + L, 1e-6), { u });
// how long the sun takes: warming at 1 degree a minute, soaked frozen ground sits at freezing ~50 minutes, dry not at all
let w = -3, mins = 0; while (w < -0.001 && mins < 1000) { w = thawStep(w, w + 1, L); mins++; }
let dry = -3, dm = 0; while (dry < -0.001 && dm < 1000) { dry = thawStep(dry, dry + 1, PG.latent * 0.02); dm++; }
check('at a degree a minute, soaked frozen ground takes ~53 min to thaw from -3, dry ~3', mins >= 52 && mins <= 54 && dm <= 4, { mins, dm });
check('frozen: all at -1 and below with water in the pores, none above nought or when dry', frozenOf(-1, 0.5) === 1 && frozenOf(-0.5, 0.5) === 0.5 && frozenOf(1, 0.5) === 0 && frozenOf(-5, 0.1) === 0, {});
check('the shaders: GROUND spends the step through thawStep and cements frozen ground; the sand stage takes none from it',
  GROUND.includes('if (s0.x > 0.02 && v0.w < 0.012) { T = thawStep(s0.y, T, ' + PG.latent + ' * s0.x); }') && GROUND.includes('hold = max(hold, 0.0) + frozen * 4.0;') && GRANULAR.includes('let cemented = clamp((x0.w - 1.0) * 30.0, 0.0, 1.0)'), {});

// the ground's heat is kept as a half float: in the band a sun's step moves it by ~1e-5 degree, far under a half
// float's spacing there (~1e-3), so stored to the nearest it would never thaw; stored up or down at random in
// proportion (the shader's dither16, here twinned) the small steps add up and it thaws when the heat says it should
{
  const ulp = x => Math.pow(2, Math.floor(Math.log2(x)) - 10);
  const nearest = x => { const a = Math.abs(x); if (a < 0.000062) return 0; const u = ulp(a); return Math.sign(x) * Math.round(a / u) * u; };
  let seed = 7; const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let z = Math.imul(seed ^ (seed >>> 15), 1 | seed); z ^= z + Math.imul(z ^ (z >>> 7), 61 | z); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
  const dither = x => { const a = Math.abs(x); if (a < 0.000062) return 0; const u = ulp(a); return Math.sign(x) * Math.floor(a / u + rand() * 0.999) * u; };
  const rate = 1 / 60 / 30;      // (a degree a minute, at 30 steps a second)
  const run = (store, steps) => { let t = -1.5; for (let k = 0; k < steps; k++) { t = store(thawStep(t, t + rate, L)); if (t >= 0) return k; } return -1; };
  const due = Math.round((1.5 + L) / rate), d = run(dither, due * 2), n = run(nearest, due * 2);
  check('heat stored at random in proportion thaws soaked ground in its time (within 5 %); to the nearest it stalls', n < 0 && d > 0 && Math.abs(d / due - 1) < 0.05, { due, dithered: d, nearest: n });
}

// the crush: compaction at most 0.5 m, the rest pushed out into a heaved rim on a ring outside the footprint, as much
// as was pushed (mass closure), however the crush is held, let go, slid, dragged, or a Throw lands and fades
{
  const n = 96, cs = 3, R = 12, dt = 4 / 30;
  const scene = (name, path) => {      // path(run) -> brushes this run ([] once let go)
    const down = new Float64Array(n * n), everPressed = new Uint8Array(n * n);
    let last = { pushed: 0, ring: 0 }, lay = null, compacted = 0, pushed = 0, laid = 0;
    for (let r = 0; r < 90; r++) {
      const br = path(r);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const b of br) if (Math.hypot((i + 0.5) * cs - b.x, (j + 0.5) * cs - b.z) < b.R && b.s > 0.6) everPressed[j * n + i] = 1;
      const t = crushRun(down, n, cs, br, lay, last, dt);
      compacted += t.compacted; pushed += t.pushed; laid += t.laid;
      last = t; lay = t.count;
      if (!br.length && !lay) break;      // (one run after it is let go lays the last push)
    }
    let net = 0, hollow = 0, rim = 0, deepest = 0, cells = 0;
    for (let k = 0; k < n * n; k++) { net += down[k]; if (down[k] > 0) hollow += down[k]; else rim -= down[k]; deepest = Math.max(deepest, down[k]); cells += everPressed[k]; }
    return { name, net, compacted, pushed, laid, hollow, rim, deepest, cells };
  };
  const c0 = n * cs / 2, hold = 60;
  const held = scene('held', r => r < hold ? [{ x: c0, z: c0, R, s: 4 }] : []);
  check('a 4 g crush still presses its hollow as deep (3.4 m)', Math.abs(held.deepest - 3.4) < 0.05, held);
  const scenes = [held,
    scene('slid (1 m a run)', r => r < hold ? [{ x: c0 - 30 + r, z: c0, R, s: 4 }] : []),
    scene('dragged (6 m a run)', r => r < 20 ? [{ x: c0 - 60 + 6 * r, z: c0, R, s: 4 }] : []),
    scene('dragged to and fro (3 m a run, 4 passes)', r => r < 80 ? [{ x: c0 - 30 + 3 * Math.abs(((r + 10) % 40) - 20), z: c0, R, s: 4 }] : []),
    scene('a Throw landing, fading over 30 runs', r => r < 30 ? [{ x: c0, z: c0, R, s: 4 * (1 - r / 30) }] : [])];
  for (const t of scenes) {
    check(`${t.name}: what was laid is what was pushed (1e-9), and the ground holds all but the compaction (1e-9 of the hollow)`, Math.abs(t.laid - t.pushed) < 1e-9 * t.hollow && Math.abs(t.net - t.compacted) < 1e-9 * t.hollow, t);
    check(`${t.name}: compaction no more than 0.5 m a pressed cell; the rim holds the rest`, t.compacted <= PG.compact * t.cells + 1e-9 && t.rim > 0.4 * t.hollow, t);
  }
  check('the rim\'s ring lies outside the footprint (nought inside the radius)', crushRingAt(0.99) === 0 && crushRingAt(1.15) === 1 && crushRingAt(1.6) === 0, {});
  const bs = new Float32Array(36); bs.set([10, 20, 12, 4, 0, 0, 4, 1, 0, 0, 0, 0.5], 0); bs.set([50, 60, 8, 4, 0, 0, 5, 1, 0, 0, 0, 0], 12); bs.set([90, 90, 9, 4, 0, 0, 6, 3, 0, 0, 0, 0.5], 24);
  const pk = crushPick(bs, 3, SLAM_MARK);
  check('the ring is the strongest pressing brush\'s: a Slam\'s pulse is not, a Throw by its fade', pk && pk.x === 50 && pk.R === 8, pk);
  check('the shader counts after the clamp and lays after it, on the two rings Sim passes', GROUND.includes('crushRing(q, U.crater[2])') && GROUND.includes('crushRing(q, U.crater[3])') && GROUND.includes('let inc = max(min(down, pressTo) - dPress, 0.0);'), {});
}
console.log(ok ? 'all passed' : 'SOME FAILED');
if (!ok) process.exitCode = 1;
