// The Tornado made honest (physics round W12, game/tornado.js).
//   swirl      Burgers-Rott: still in the middle, turning as a solid body in the core (v / r the same), fastest at
//              1.1209 rc, where it is v_max, and r v constant (the circulation) beyond 3 rc within 2 %
//   inflow     u_r = 0.4 v (22 degrees across the circles); near the middle it is Burgers' alpha r / 2
//   updraft    what runs in through any circle in the inflow layer (depth rc) goes up through it: to 1e-3 at
//              0.5, 1, 2, 3 and 4 rc; above the layer w0 = 1.25 v_max
//   WGSL       the shaders' profile has the same numbers
//   steering   the mean of the W9 wind from the ground to 3 km is faster than the 10 m wind and turned to its right
//              (1.6 to 2.6 times it by the land, 24 degrees)
//   spin-down  let go, the ground's drag takes it down as v0 / (1 + Cd v0 t / delta): the same after 12 s whether
//              stepped at 30 or 60 Hz (to 1e-9), and faster the rougher the land
//   felling    a tornado walking over a forest: the trees whose crowns feel more than U_crit fall along a swath; on
//              both sides of the track they fall in toward it (the convergent pattern that tells a tornado from a
//              downburst's starburst): all of them on the side where its turning adds to its walk, where they also
//              fall forward, and more of them (the swath is lopsided); on the other side, where the turning runs
//              against the walk, on the whole still in (the old whirl's fell out there). The same field through the
//              old whirl (?tornado=0) for the record.
// node tools/tests/tornado.test.mjs (exits 1 on a failure)
import { PEAK_X, F_PEAK, CORE, INFLOW, SPEED, coreOf, gammaOf, swirlAt, inflowAt, updraftAt, updraftTop, steerOf, dragOf, SPIN, tornadoWGSL, swirlLetWGSL } from '../../src/game/tornado.js';
import { windAtHeight, landOf } from '../../src/game/shear.js';
import { uCrit, fellStep } from '../../src/game/treeload.js';
const fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const R = 30 * 1.2, V = SPEED[1], rc = coreOf(R), G = gammaOf(R, V);

// swirl
let best = 0, at = 0; for (let r = 0; r <= 6 * R; r += 0.005) { const v = swirlAt(r, R, V); if (v > best) { best = v; at = r; } }
out.swirl = { rc: +rc.toFixed(3), peakAt: +(at / rc).toFixed(4), peakShareOfR: +(at / R).toFixed(4), peak: +best.toFixed(3), middle: swirlAt(0, R, V),
  solid: +((swirlAt(0.05 * rc, R, V) / 0.05) / (swirlAt(0.1 * rc, R, V) / 0.1)).toFixed(4),
  rv3: +(3 * rc * swirlAt(3 * rc, R, V)).toFixed(2), rv6: +(6 * rc * swirlAt(6 * rc, R, V)).toFixed(2), gammaOver2pi: +(G / (2 * Math.PI)).toFixed(2) };
check('swirl: still in the middle, a solid body in the core, peak v_max at 1.1209 rc (a third of the radius)', out.swirl.middle === 0 && Math.abs(out.swirl.solid - 1) < 0.01 && Math.abs(at / rc - PEAK_X) < 0.002 && Math.abs(at / R - CORE) < 0.001 && Math.abs(best - V) < 1e-3, out.swirl);
check('swirl: r v the circulation beyond 3 rc (within 2 %)', Math.abs(out.swirl.rv3 / out.swirl.gammaOver2pi - 1) < 0.02 && Math.abs(out.swirl.rv6 / out.swirl.gammaOver2pi - 1) < 1e-3, out.swirl);

// inflow and updraft
const alpha = updraftTop(R, V) / rc;
out.inflow = { burgers: +((inflowAt(0.02 * rc, R, V)) / (alpha * 0.02 * rc / 2)).toFixed(4), angleDeg: +(Math.atan(INFLOW) * 180 / Math.PI).toFixed(1) };
check("inflow: near the middle it is Burgers' alpha r / 2", Math.abs(out.inflow.burgers - 1) < 2e-3, out.inflow);
const mass = [0.5, 1, 2, 3, 4].map(k => {
  const r = k * rc, inflow = 2 * Math.PI * r * rc * inflowAt(r, R, V);
  let up = 0; const n = 4000; for (let i = 0; i < n; i++) { const s = (i + 0.5) * r / n; up += updraftAt(s, rc, R, V) * 2 * Math.PI * s * r / n; }
  return [k, +(up / inflow).toFixed(5)];
});
out.updraft = { w0: +updraftTop(R, V).toFixed(2), w0OverVmax: +(updraftTop(R, V) / V).toFixed(4), alpha: +alpha.toFixed(3), mass, atHalf: +updraftAt(0, rc / 2, R, V).toFixed(2) };
check('updraft: what runs in through every circle goes up through it (to 1e-3)', mass.every(([, q]) => Math.abs(q - 1) < 1e-3), out.updraft);
check('updraft: w0 = 0.4 Gamma / (pi rc) = 1.25 v_max above the layer, alpha z in it', Math.abs(updraftTop(R, V) - INFLOW * G / (Math.PI * rc)) < 1e-9 && Math.abs(out.updraft.atHalf - alpha * rc / 2) < 0.01, out.updraft);

// the shaders' numbers
const w = tornadoWGSL(), nums = (w.match(/[0-9]+\.[0-9]{6}/g) || []).map(Number);
out.wgsl = nums;
check('WGSL: the core share, 1 / F(x_p), the inflow and w0 / v_max as the CPU has them', [CORE / PEAK_X, 1 / F_PEAK, INFLOW, updraftTop(R, V) / V].every(v => nums.some(n => Math.abs(n - v) < 2e-6)) && swirlLetWGSL('d', 'w.z', 'w.w').includes((1 / F_PEAK).toFixed(6)), out.wgsl);

// steering
out.steer = {};
for (const id of ['desert', 'snow', 'prairie', 'jungle']) {
  const l = landOf({ id }), s = steerOf(l.z0, l.d, windAtHeight);
  out.steer[id] = { factor: +Math.hypot(s[0], s[1]).toFixed(3), turnDeg: +(Math.atan2(s[1], s[0]) * 180 / Math.PI).toFixed(1) };
}
check('steering: the 0-3 km mean is faster than the 10 m wind and turned to its right, 10 to 25 degrees', Object.values(out.steer).every(s => s.factor > 1.1 && s.turnDeg > 10 && s.turnDeg < 25), out.steer);

// spin-down
const spin = (z0, hz) => { let v = V; const dt = 1 / hz; for (let i = 0; i < 12 * hz; i++) v = SPIN(v, dt, rc, z0); return v; };
out.spin = {};
for (const id of ['desert', 'snow', 'prairie', 'jungle']) { const z0 = landOf({ id }).z0; out.spin[id] = { cd: +dragOf(rc, z0).toFixed(4), kept12s: +(spin(z0, 30) / V).toFixed(3), d3060: Math.abs(spin(z0, 30) - spin(z0, 60)) }; }
check('spin-down: the same at 30 and 60 Hz (to 1e-9), exact, and the rougher land takes more', Object.values(out.spin).every(s => s.d3060 < 1e-9) && out.spin.snow.kept12s > out.spin.desert.kept12s && out.spin.desert.kept12s > out.spin.prairie.kept12s && out.spin.prairie.kept12s > out.spin.jungle.kept12s, out.spin);

// felling: a tornado walks along +x over a forest. The air at each crown: the weather's wind w, the whirl's swirl and
// inflow, and (new) its own ground speed in place of the weather's wind over its area. A cell's trees fall when the
// felling law has built to one (treeload.js fellStep), along the wind of that moment.
const areaOf = (d, r) => { const x = Math.min(Math.max((d / r - 0.5) / 0.5, 0), 1); return 1 - x * x * (3 - 2 * x); };
function fell(honest, slide) {
  const l = landOf({ id: 'prairie' }), wind = [6, 0], s = steerOf(l.z0, l.d, windAtHeight);
  const go = honest ? [s[0] * wind[0] - s[1] * wind[1] + slide, s[1] * wind[0] + s[0] * wind[1]] : [0.7 * wind[0] + slide, 0.7 * wind[1]];
  const vmax = honest ? V : 70, dt = 1 / 30, Uc = uCrit(), trees = [];
  // (the forest laid out along the track: s along it, n across, +n to its left looking along it)
  const gl = Math.hypot(go[0], go[1]), gx = go[0] / gl, gz = go[1] / gl, nx0 = -gz, nz0 = gx;
  for (let n = -1.2 * R; n <= 1.2 * R; n += 1.5) for (let s = 0; s <= 60; s += 3) trees.push({ x: s * gx + n * nx0, z: s * gz + n * nz0, n, flat: 0, fall: null });
  let cx = -2 * R * gx, cz = -2 * R * gz;
  for (let t = 0; t < 14; t += dt) {
    cx += go[0] * dt; cz += go[1] * dt;
    for (const q of trees) {
      if (q.fall) continue;
      const rx = q.x - cx, rz = q.z - cz, d = Math.hypot(rx, rz), f = areaOf(d, R); let ux = wind[0], uz = wind[1];
      if (f > 0) {
        const nx = rx / Math.max(d, 0.3), nz = rz / Math.max(d, 0.3);
        let sw, inn;
        if (honest) { sw = swirlAt(d, R, vmax); inn = inflowAt(d, R, vmax); ux += (go[0] - wind[0]) * f; uz += (go[1] - wind[1]) * f; }
        else { const x = d / Math.max(R * 0.33, 0.5); sw = vmax * x / (0.5 + 0.5 * x * x); inn = 0.4 * sw; }
        ux += (-nz * sw - nx * inn) * f; uz += (nx * sw - nz * inn) * f;
      }
      const u = Math.hypot(ux, uz);
      q.flat += fellStep(u, dt);
      // (the way it falls, along the track and across it, + in toward the track)
      if (q.flat >= 1) { const a = (ux * gx + uz * gz) / u, c = (ux * nx0 + uz * nz0) / u; q.fall = [a, -c * Math.sign(q.n)]; }
    }
  }
  const fallen = trees.filter(q => q.fall), side = sgn => fallen.filter(q => Math.sign(q.n) === sgn && Math.abs(q.n) > 0.15 * R);
  const sum = (a, f) => a.length ? a.reduce((s, q) => s + f(q), 0) / a.length : 0;
  // (the game's turning: (-rn.z, rn.x), so on the track's right (-n) it runs with the walk)
  const strong = side(-1), weak = side(1);
  return { go: go.map(v => +v.toFixed(2)), fallen: fallen.length, of: trees.length,
    strong: { n: strong.length, inward: +sum(strong, q => q.fall[1] > 0 ? 1 : 0).toFixed(3), forward: +sum(strong, q => q.fall[0]).toFixed(3), inwardMean: +sum(strong, q => q.fall[1]).toFixed(3) },
    weak: { n: weak.length, inward: +sum(weak, q => q.fall[1] > 0 ? 1 : 0).toFixed(3), forward: +sum(weak, q => q.fall[0]).toFixed(3), inwardMean: +sum(weak, q => q.fall[1]).toFixed(3) } };
}
out.fell = { standing: fell(true, 0), slid: fell(true, 10), oldStanding: fell(false, 0), oldSlid: fell(false, 10) };
const conv = p => p.strong.n > 0 && p.weak.n > 0 && p.strong.inward === 1 && p.strong.inwardMean > 0.5 && p.weak.inwardMean > 0;
check('felling: a swath where it walked; the trees fall in toward the track (convergent): all on the strong side, on the whole on the weak', conv(out.fell.standing) && conv(out.fell.slid), out.fell);
check('felling: lopsided: where its turning adds to its walk more trees fall, and forward', [out.fell.standing, out.fell.slid].every(p => p.strong.n >= p.weak.n && p.strong.forward > 0.3 && p.strong.forward > p.weak.forward), out.fell);
for (const v of [out.swirl, out.updraft, out.steer, out.spin, out.fell]) if (JSON.stringify(v).includes('null') || JSON.stringify(v).includes('NaN')) check('no NaN', false, v);
console.log(JSON.stringify(out, null, 1));
if (fails.length) { console.log(fails.length + ' FAILED'); process.exit(1); }
console.log('all passed');
