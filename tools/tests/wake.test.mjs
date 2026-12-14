// Wakes and splashes (physics round F2): the JS twin of the picture's Kelvin wake (game/wake.js kelvinAt, the same
// arithmetic as painted.js kelvinWake) and the splash's sizes. node tools/tests/wake.test.mjs
import { kelvinAt, wedgeTan, splashOf, WAKE } from '../../src/game/wake.js';
import { terrainPainted } from '../../src/gpu/wgsl/painted.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const G = 9.81, deg = Math.PI / 180;
// a body heading -z (yaw 0) at U over deep water; a point at distance r behind, at angle a off the track
const at = (U, r, a, depth = 5) => kelvinAt(Math.sin(a) * r, Math.cos(a) * r, 0, -1, U, depth);

// 1. the wedge: 19.47 deg whatever the speed
for (const U of [0.8, 1.5, 2.5]) {
  let edge = 0;
  for (let a = 0; a <= 30 * deg; a += 0.1 * deg) { let m = 0; for (let r = 3; r <= 7; r += 0.02) m = Math.max(m, Math.abs(at(U, r, a).h)); if (m > 0) edge = a; }
  check(`the wake's half-angle at ${U} m/s is 19.47 deg (within 0.3)`, Math.abs(edge / deg - 19.47) < 0.3, { edge: edge / deg });
}
// 2. the transverse waves along the track: their wavelength is 2 pi U^2 / g
for (const U of [1.0, 1.5, 2.0]) {
  const zs = []; let last = at(U, 1.5, 0).h;
  for (let x = 1.5; x <= 8; x += 0.002) { const h = at(U, x, 0).h; if (last < 0 && h >= 0) zs.push(x); last = h; }
  const lam = zs.length > 1 ? (zs[zs.length - 1] - zs[0]) / (zs.length - 1) : NaN, want = 2 * Math.PI * U * U / G;
  check(`transverse wavelength at ${U} m/s is 2 pi U^2 / g = ${want.toFixed(3)} m (within 2%)`, Math.abs(lam / want - 1) < 0.02, { lam });
}
// 3. the cusp: on a ring behind, the tallest wave lies near the wedge's edge
{
  let best = 0, bestA = 0;
  for (let a = 0; a < 19.47 * deg; a += 0.05 * deg) for (let r = 5; r < 6; r += 0.01) { const h = Math.abs(at(1.5, r, a).h); if (h > best) { best = h; bestA = a; } }
  check('the tallest waves stand on the cusp line (within 3 deg of 19.47)', Math.abs(bestA / deg - 19.47) < 3, { at: bestA / deg });
}
// 4. the slope it returns is the slope of its height (the twin's gradient: stationary phase, away from the cusp)
{
  let worst = 0, n = 0;
  for (const [r, a] of [[3, 3], [4, 8], [5, 12], [6.5, 15], [2.5, 6]]) {
    const ax = Math.sin(a * deg) * r, az = Math.cos(a * deg) * r, e = 1e-4;
    const w = kelvinAt(ax, az, 0, -1, 1.5, 5);
    const dx = (kelvinAt(ax + e, az, 0, -1, 1.5, 5).h - kelvinAt(ax - e, az, 0, -1, 1.5, 5).h) / (2 * e);
    const dz = (kelvinAt(ax, az + e, 0, -1, 1.5, 5).h - kelvinAt(ax, az - e, 0, -1, 1.5, 5).h) / (2 * e);
    const mag = Math.hypot(dx, dz); if (mag < 1e-4) continue; n++;
    worst = Math.max(worst, Math.hypot(w.gx - dx, w.gz - dz) / mag);
  }
  check('its slope follows its height (the phase\'s gradient is the wavenumber: within 25%)', n >= 4 && worst < 0.25, { worst, n });
}
// 5. shallow water opens the wedge (Havelock): a Mach cone asin(1 / Fr_h) past the wave speed
check('past sqrt(g h) the wedge is a cone asin(sqrt(g h) / U)', Math.abs(Math.atan(wedgeTan(1.25)) - Math.asin(0.8)) < 1e-9 && wedgeTan(0.5) === WAKE.tanHalf && wedgeTan(0.9) > wedgeTan(0.7));
// 6. how tall: little at a crawl, growing with the length Froude number; nothing out of water or standing still
const peak = U => { let m = 0; for (let r = 1; r < 6; r += 0.05) for (let a = 0; a < 19.4 * deg; a += 1 * deg) m = Math.max(m, Math.abs(at(U, r, a).h)); return m; };
const p05 = peak(0.5), p15 = peak(1.5), p25 = peak(2.5);
check('the wake grows with speed (Froude) and stays under the pressure head U^2 / 2g', p05 < p15 && p15 < p25 && p25 < 2.5 * 2.5 / (2 * G) && p15 < 1.5 * 1.5 / (2 * G), { p05, p15, p25 });
check('no wake standing still, ahead of the body, or on dry ground', at(0.1, 3, 0).h === 0 && kelvinAt(0, -3, 0, -1, 1.5, 5).h === 0 && at(1.5, 3, 5 * deg, 0).h === 0);
let bad = 0; for (let i = 0; i < 20000; i++) { const w = kelvinAt((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.6, -0.8, Math.random() * 4, Math.random() * 3); if (!Number.isFinite(w.h + w.gx + w.gz)) bad++; }
check('every value a number', bad === 0, { bad });
// 7. the picture's shader carries the same constants and the same formula
const wg = terrainPainted(true);
check('painted.js draws the wake with the same numbers', wg.includes('fn kelvinWake') && wg.includes(String(WAKE.tanHalf)) && wg.includes('* sqrt(' + WAKE.length + ' / (' + WAKE.length + ' + r))'));

// splashes
const v = splashOf(8, 1), r = splashOf(12, 1), rab = splashOf(8, 0.3), drop = { ...splashOf(4, 0.004 / 0.45) };
check('a villager at 8 m/s: crown 1.6 m (0.25 V^2 / g), rim some 0.66 m', Math.abs(v.H - 0.25 * 64 / G) < 1e-9 && Math.abs(v.R - 0.75 * 0.45 * Math.pow(64 / (G * 0.45), 0.25)) < 1e-9);
check('the spray\'s fastest drop leaves at sqrt(2 g H)', Math.abs(7 * Math.sqrt(v.z) - Math.sqrt(2 * G * v.H)) < 1e-9);
check('faster, higher; smaller, as high (its crown smaller: fewer drops)', r.H > v.H && Math.abs(rab.H - v.H) < 1e-9 && rab.R < v.R);
check('a raindrop (4 mm at 4 m/s, We some 900) still crowns; one at 1 m/s (We 56) barely', splashOf(4, 0.004 / 0.45).H > 0 && splashOf(1, 0.004 / 0.45).H < 0.5 * 0.25 / G, { drop, slow: splashOf(1, 0.004 / 0.45) });
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
