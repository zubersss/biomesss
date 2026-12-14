// Wakes and splashes (physics round F2, and its review): the JS twin of the picture's Kelvin wake (game/wake.js
// kelvinAt, the same arithmetic as KELVIN_WGSL's kelvinWake) and the splash's sizes. node tools/tests/wake.test.mjs
import { kelvinAt, wedgeTan, splashOf, WAKE, HAVELOCK, packWake, unpackWake, KELVIN_WGSL } from '../../src/game/wake.js';
import { terrainPainted } from '../../src/gpu/wgsl/painted.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const G = 9.81, deg = Math.PI / 180;
// a body heading -z (yaw 0) at U through water `depth` deep; a point at distance r behind, at angle a off the track
const at = (U, r, a, depth = 5) => kelvinAt(Math.sin(a) * r, Math.cos(a) * r, 0, -1, U, depth);
const env = (U, a, depth = 5) => { let m = 0; for (let r = 3; r <= 7; r += 0.01) m = Math.max(m, Math.abs(at(U, r, a, depth).h)); return m; };

// 1. deep water: the wedge is 19.47 deg whatever the speed; its edge fades over a short tail (no seam)
for (const U of [0.8, 1.5, 2.5]) {
  let best = 0; for (let a = 0; a <= 21 * deg; a += 0.25 * deg) best = Math.max(best, env(U, a));
  const edge = env(U, 19.3 * deg), past = env(U, 23 * deg);
  check(`at ${U} m/s the wake reaches the 19.47 deg line (at 19.3 deg over a fifth of its tallest) and 3.5 deg past it (the Airy tail is wider near the body, as (k0 r)^(-2/3)) under a tenth`, edge > 0.2 * best && past < 0.1 * best, { edge, past, best });
}
{
  const a0 = 19.47 * deg; let jump = 0;
  for (let r = 4; r < 6; r += 0.002) { const i = at(1.5, r, a0 - 0.02 * deg), o = at(1.5, r, a0 + 0.02 * deg); jump = Math.max(jump, Math.abs(i.h - o.h)); }
  check('no seam at the wedge line (height across 0.04 deg changes under 2 mm)', jump < 0.002, { jump });
}
// 2. the transverse waves along the track: their wavelength is 2 pi U^2 / g
for (const U of [1.0, 1.5, 2.0]) {
  const zs = []; let last = at(U, 1.5, 0).h;
  for (let x = 1.5; x <= 8; x += 0.002) { const h = at(U, x, 0).h; if (last < 0 && h >= 0) zs.push(x); last = h; }
  const lam = zs.length > 1 ? (zs[zs.length - 1] - zs[0]) / (zs.length - 1) : NaN, want = 2 * Math.PI * U * U / G;
  check(`transverse wavelength at ${U} m/s is 2 pi U^2 / g = ${want.toFixed(3)} m (within 2%)`, Math.abs(lam / want - 1) < 0.02, { lam });
}
// 3. shallow water: Havelock's solved half-angles, a Mach cone past 1, no transverse waves past 1
{
  let worst = 0;
  for (let i = 1; i < HAVELOCK.F.length; i++) worst = Math.max(worst, Math.abs(Math.atan(wedgeTan(HAVELOCK.F[i])) / deg - HAVELOCK.deg[i]));
  check('the wedge follows Havelock\'s solved half-angles (0.6 to 0.99) to 0.01 deg', worst < 0.01, { worst });
  check('...19.6 deg at a depth Froude number of 0.6, 20.5 at 0.7 (not 42)', Math.abs(Math.atan(wedgeTan(0.7)) / deg - 20.5) < 0.01);
  check('past sqrt(g h) the wedge is a cone asin(sqrt(g h) / U)', Math.abs(Math.atan(wedgeTan(1.25)) - Math.asin(0.8)) < 1e-9 && wedgeTan(0.9) > wedgeTan(0.7));
  // (U 2 m/s over 0.3 m: Fr_h 1.17; along the track the transverse waves are gone, only the cone's edges stand)
  let along = 0; for (let x = 2; x < 6; x += 0.01) along = Math.max(along, Math.abs(at(2, x, 0, 0.3).h));
  check('past Fr_h 1 there are no transverse waves along the track', along < 1e-6, { along });
}
// 4. the slope it returns is the slope of its height (deep, and in the stretched shallow wedge)
for (const [U, d, pts] of [[1.5, 5, [[3, 3], [4, 8], [5, 12], [6.5, 15], [2.5, 6]]], [1.5, 0.26, [[3, 5], [4, 15], [5, 25], [6, 35]]]]) {
  let worst = 0, n = 0;
  for (const [r, a] of pts) {
    const ax = Math.sin(a * deg) * r, az = Math.cos(a * deg) * r, e = 1e-4;
    const w = kelvinAt(ax, az, 0, -1, U, d);
    const dx = (kelvinAt(ax + e, az, 0, -1, U, d).h - kelvinAt(ax - e, az, 0, -1, U, d).h) / (2 * e);
    const dz = (kelvinAt(ax, az + e, 0, -1, U, d).h - kelvinAt(ax, az - e, 0, -1, U, d).h) / (2 * e);
    const mag = Math.hypot(dx, dz); if (mag < 1e-4) continue; n++;
    worst = Math.max(worst, Math.hypot(w.gx - dx, w.gz - dz) / mag);
  }
  check(`its slope follows its height (${d > 1 ? 'deep' : 'shallow, Fr_h ' + (U / Math.sqrt(G * d)).toFixed(2)}: within 25%)`, n >= 3 && worst < 0.25, { worst, n });
}
// 5. no wave steeper than it can stand, nor taller than 0.39 of the depth: U to 8 m/s, 0.1 to 2 m deep
{
  let most = 0, tall = 0, where = null;
  for (const U of [0.5, 1, 1.5, 2, 3, 4, 6, 8]) for (const d of [0.1, 0.2, 0.3, 0.5, 1, 2]) for (let r = 0.3; r < 10; r += 0.07) for (let a = 0; a < 80; a += 0.7) {
    const w = at(U, r, a * deg, d), sl = Math.hypot(w.gx, w.gz);
    if (sl > most) { most = sl; where = [U, d, r, a]; } tall = Math.max(tall, Math.abs(w.h) / d);
  }
  check('slope under 0.44 everywhere (Stokes), U to 8 m/s, 0.1 to 2 m deep', most < 0.44, { most, where });
  check('height under 0.39 of the depth (half McCowan)', tall <= 0.39 + 1e-9, { tall });
  console.log('  most slope', most.toFixed(3), 'at U, depth, r, deg', where.map(v => +v.toFixed(2)).join(' '));
}
// 6. how tall: little at a crawl, growing with the length Froude number; nothing standing still, ahead, or dry
const peak = U => { let m = 0; for (let r = 1; r < 6; r += 0.05) for (let a = 0; a < 19.4 * deg; a += 1 * deg) m = Math.max(m, Math.abs(at(U, r, a).h)); return m; };
const p05 = peak(0.5), p15 = peak(1.5), p25 = peak(2.5);
check('the wake grows with speed (Froude) and stays under the pressure head U^2 / 2g', p05 < p15 && p15 < p25 && p25 < 2.5 * 2.5 / (2 * G) && p15 < 1.5 * 1.5 / (2 * G), { p05, p15, p25 });
check('no wake standing still, ahead of the body, or on dry ground', at(0.1, 3, 0).h === 0 && kelvinAt(0, -3, 0, -1, 1.5, 5).h === 0 && at(1.5, 3, 5 * deg, 0).h === 0);
let bad = 0; for (let i = 0; i < 20000; i++) { const w = kelvinAt((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.6, -0.8, Math.random() * 8, Math.random() * 3); if (!Number.isFinite(w.h + w.gx + w.gz)) bad++; }
check('every value a number', bad === 0, { bad });
// 7. the lane: speed through the water and its heading in one float, exact
{
  let worst = 0; for (let i = 0; i < 2000; i++) { const sp = (1 + Math.round(Math.random() * 1999)) / 100, yw = Math.random() * 12 - 6, u = unpackWake(Math.fround(packWake(sp, yw))); const dd = u.yaw - yw, dy = Math.abs(dd - 2 * Math.PI * Math.round(dd / (2 * Math.PI))); worst = Math.max(worst, Math.abs(u.speed - sp) * 100, dy / (2 * Math.PI / 1024)); }
  check('the lane packs speed (to the cm/s) and heading (to a 1024th of a turn) through a float32', worst <= 0.5 + 1e-9 && packWake(0, 1) === 0, { worst });
}
// 8. the picture's shader carries the same constants and the same formula
const wg = terrainPainted(true);
check('painted.js draws the wake with the same numbers', wg.includes(KELVIN_WGSL) && KELVIN_WGSL.includes('* sqrt(' + WAKE.length + ' / (' + WAKE.length + ' + r))') && KELVIN_WGSL.includes(WAKE.steep + ' / kTe') && wg.includes('wakeOf(F.grass[0].w)'));

// splashes
const v = splashOf(8, 1), r = splashOf(12, 1), rab = splashOf(8, 0.3);
check('a villager at 8 m/s: crown 1.6 m (0.25 V^2 / g), rim some 0.66 m', Math.abs(v.H - 0.25 * 64 / G) < 1e-9 && Math.abs(v.R - 0.75 * 0.45 * Math.pow(64 / (G * 0.45), 0.25)) < 1e-9);
check('the spray\'s fastest drop leaves at sqrt(2 g H)', Math.abs(7 * Math.sqrt(v.z) - Math.sqrt(2 * G * v.H)) < 1e-9);
check('faster, higher; smaller, as high (its crown smaller: fewer drops)', r.H > v.H && Math.abs(rab.H - v.H) < 1e-9 && rab.R < v.R);
check('a raindrop (4 mm at 4 m/s, We some 900) still crowns; one at 1 m/s (We 56) barely', splashOf(4, 0.004 / 0.45).H > 0 && splashOf(1, 0.004 / 0.45).H < 0.5 * 0.25 / G);
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
