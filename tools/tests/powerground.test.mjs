// What the powers leave on the ground (round G4, game/powerground.js), without a GPU: damp ground freezes and thaws
// through its latent heat (an enthalpy, so that one big step and many small ones agree, and a bolt pays the same toll
// as the sun), and frozen damp ground is cemented. Run: node tools/tests/powerground.test.mjs
import { PG, thawStep, frozenOf } from '../../src/game/powerground.js';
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
  GROUND.includes('T = thawStep(s0.y, T, ' + PG.latent + ' * s0.x)') && GROUND.includes('hold += frozen * 4.0;') && GRANULAR.includes('* (1.0 - smoothstep(1.0, 2.0, x0.w))'), {});
console.log(ok ? 'all passed' : 'SOME FAILED');
if (!ok) process.exitCode = 1;
