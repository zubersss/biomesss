// Things that float (physics round F3): game/float.js, the body afloat and what drifts on the water, and a villager
// thrown into a pond (folk.js). node tools/tests/float.test.mjs
import { floatStep, restDepth, driftStep, FLOAT, FLOAT_DRIFT, SURFACE_DRIFT } from '../../src/game/float.js';
import { PARTICLES } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const G = 9.81, r = FLOAT.rho / FLOAT.rhoBody;
const run = (y, vy, E, swim, dt, t, floor) => { const s = { y, vy }; let lo = y, hi = y; const tr = []; for (let k = 0; k < Math.round(t / dt); k++) { floatStep(s, dt, E, swim, floor); lo = Math.min(lo, s.y); hi = Math.max(hi, s.y); tr.push(s.y); } return { s, lo, hi, tr }; };

// rest
for (const swim of [true, false]) { const a = run(0, 0, 1.7, swim, 1 / 30, 10); check(`at rest it stays (${swim ? 'swimming' : 'knocked down'})`, Math.abs(a.s.y) < 1e-9 && Math.abs(a.s.vy) < 1e-9, a.s); }
check('knocked down it floats as deep as its density says (98.5% under)', Math.abs(restDepth(1, false) - 0.985) < 1e-12 && restDepth(1, true) === FLOAT.swimRest);
// small bobs: the period 2 pi sqrt(E (1 + Ca d/E) / (g rho/rhoB))
for (const [E, swim] of [[1.7, true], [0.27, false]]) {
  const dt = 1 / 120, a = run(swim ? 0.01 : 0.001, 0, E, swim, dt, 12);     // (knocked down it lies 98.5% under: a small bob, or it goes under whole)
  const ups = []; for (let k = 1; k < a.tr.length; k++) if (a.tr[k - 1] < 0 && a.tr[k] >= 0) ups.push(k * dt);
  const T = (ups[ups.length - 1] - ups[0]) / (ups.length - 1), d = restDepth(E, swim);
  const want = 2 * Math.PI * Math.sqrt(E * (1 + FLOAT.ca * d / E) / (G * r)) / Math.sqrt(1 - FLOAT.zeta * FLOAT.zeta);
  check(`it bobs with the period of its buoyancy, ${want.toFixed(2)} s (E ${E} m; within 3%)`, Math.abs(T / want - 1) < 0.03, { T, want });
}
// a plunge: feet first at 8 m/s goes some 2 to 3 m down, comes back up and settles
{
  const a = run(0, -8, 1.7, true, 1 / 30, 25);
  check('a feet-first plunge at 8 m/s goes 1.5 to 3.5 m under', -a.lo > 1.5 && -a.lo < 3.5, { deepest: a.lo });
  check('...comes back up and settles at its waterline within 25 s (to 2 cm)', Math.abs(a.s.y) < 0.02 && Math.abs(a.s.vy) < 0.05, a.s);
  const fast = run(0, -14, 1.7, true, 1 / 30, 3), slow = run(0, -4, 1.7, true, 1 / 30, 3);
  check('faster, deeper', fast.lo < a.lo && a.lo < slow.lo, { fast: fast.lo, slow: slow.lo });
}
// the same at every frame rate
{
  const ds = [1 / 15, 1 / 30, 1 / 60, 1 / 144].map(dt => run(0, -8, 1.7, true, dt, 4));
  const lo = ds.map(d => d.lo), end = ds.map(d => d.s.y);
  check('the same plunge at 15, 30, 60, 144 frames a second (deepest within 1 cm, where it is after 4 s within 2 cm)', Math.max(...lo) - Math.min(...lo) < 0.01 && Math.max(...end) - Math.min(...end) < 0.02, { lo, end });
}
// the bed
{ const a = run(0, -8, 1.7, true, 1 / 30, 2, -0.6); check('it goes no lower than the bed', a.lo >= -0.6 - 1e-9, { lo: a.lo }); }
// numbers only
{ let bad = 0; for (let i = 0; i < 5000; i++) { const s = { y: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 60 }; floatStep(s, Math.random() * 0.3, Math.random() * 3, Math.random() < 0.5, Math.random() < 0.5 ? -1e9 : -2); if (!Number.isFinite(s.y + s.vy)) bad++; } check('every value a number', bad === 0, { bad }); }

// drift on the water
{
  let v = [0, 0]; for (let k = 0; k < 300; k++) v = driftStep(v[0], v[1], 0.2, 0, 6, 0, 1 / 30, false);
  check('a leaf drifts at the current, the surface current (2.5%, windwater.js) and its 1.5% leeway: 0.2 + 0.24 m/s, 4% of the wind', Math.abs(v[0] - (0.2 + (0.015 + SURFACE_DRIFT) * 6)) < 1e-6 && SURFACE_DRIFT === 0.025 && Math.abs(v[1]) < 1e-9, v);
  let a = [0, 0], b = [0, 0]; for (let k = 0; k < 30; k++) a = driftStep(a[0], a[1], 0.5, 0, 0, 0, 1 / 30, true); for (let k = 0; k < 60; k++) b = driftStep(b[0], b[1], 0.5, 0, 0, 0, 1 / 60, true);
  check('a twig takes on the current over its 1 s, the same at 30 and 60 frames a second', Math.abs(a[0] - b[0]) < 1e-12 && Math.abs(a[0] - 0.5 * (1 - Math.exp(-1))) < 1e-9, { a, b });
}
const P = PARTICLES || '';
check('the particles drift with the same numbers', P.includes(FLOAT_DRIFT.leafLeeway.toFixed(4)) && P.includes(FLOAT_DRIFT.twigTau.toFixed(4)) && P.includes('pt.vel.xz + (vec2f(sf.z, sf.w) + ' + SURFACE_DRIFT.toFixed(4) + ' * wnd.xy + lee * wnd.xy - pt.vel.xz)'));

// a villager thrown into a pond 3 m deep (folk.js): under, back up, and at its waterline
{
  const { Folk } = await import('../../src/game/folk.js');
  const { Splashes } = await import('../../src/game/splash.js');
  const size = 3072, cell = 3, ground = 20;
  const map = { meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n: size / cell, world: null,
    solidAt: () => ground, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; }, _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null };
  const F = new Folk(map); F._whirls = null; F._spl = new Splashes();
  const c = F.spawn(0, 1000, 1000, {});
  const surface = ground + 3, pond = { ground, surface, wx: 0, wz: 0, g: 1, px: 0, py: 0, pz: 0, sx: 0, sz: 0, depth: 3, fx: 0, fz: 0 };
  c.air = true; c.vx = 0; c.vz = 0; c.vy = -9; c.y = surface + 0.5;
  for (let i = 0; i < 30 && c.air; i++) F._fly(c, 1 / 30, pond);
  check('it strikes the water still going down, not set at its waterline', !c.air && c.fvy < -5, { fvy: c.fvy, y: c.y });
  // the swim step's own float part, as folk.js runs it for a body deep in water
  const E = c.K.h * c.scale, rest = surface - restDepth(E, true);
  let lo = c.y; const s = { y: 0, vy: 0 };
  for (let i = 0; i < 600; i++) { s.y = c.y - rest; s.vy = c.fvy; floatStep(s, 1 / 30, E, true, ground - rest); c.y = rest + s.y; c.fvy = s.vy; lo = Math.min(lo, c.y); }
  check('it goes under (some 1 to 3 m below where it rests, no lower than the bed) and comes back to rest within 2 cm', rest - lo > 0.5 && lo >= ground - 1e-9 && Math.abs(c.y - rest) < 0.02, { under: rest - lo, end: c.y - rest });
}

// the review of F3: a lying body wholly under rises at its own terminal speed; damping really 0.15 of critical; no
// burst out of the water after a plunge
{
  const E = FLOAT.chest * 1.7, a = { y: -1.5, vy: 0 }; let vAt = 0;
  for (let k = 0; k < 600; k++) { floatStep(a, 1 / 30, E, false); if (a.y > -0.8 && !vAt) vAt = a.vy; }
  const want = Math.sqrt(2 * E * (r - 1) * G / (r * FLOAT.cd));
  check(`a body lying wholly under rises at 0.15 to 0.2 m/s (its terminal speed ${want.toFixed(3)})`, vAt > 0.14 && vAt < 0.2, { vAt });
  const b = { y: -1, vy: 0 }; let t = 0; for (let k = 0; k < 3000 && !(t && Math.abs(b.y) < 0.02 && Math.abs(b.vy) < 0.01); k++) { floatStep(b, 1 / 30, E, false); if (Math.abs(b.y) < 0.02 && Math.abs(b.vy) < 0.01) t = k / 30; }
  check('...and settles at its waterline within 15 s from a metre under', t > 0 && t < 15, { t });
  console.log('  lying body from 1 m under: rises at', vAt.toFixed(3), 'm/s, settles in', t.toFixed(1), 's');
  for (const [E2, swim, amp] of [[1.7, true, 0.01], [0.27, false, 0.001]]) {
    const c = { y: amp, vy: 0 }, peaks = []; let last = c.y, rising = false;
    for (let k = 0; k < 2400; k++) { floatStep(c, 1 / 240, E2, swim); if (c.y < last && rising) peaks.push(last); rising = c.y > last; last = c.y; }
    const dl = Math.log(peaks[0] / peaks[1]), z = dl / Math.sqrt(4 * Math.PI * Math.PI + dl * dl);
    check(`its bob is damped at 0.15 of critical at rest (${swim ? 'swimming' : 'lying'}; within 0.12 to 0.2, the drag adds a little)`, z > 0.12 && z < 0.2, { z, peaks: peaks.slice(0, 3) });
  }
  const p = { y: 0, vy: -8 }; let hi = -9, wentDown = false;
  for (let k = 0; k < 900; k++) { floatStep(p, 1 / 30, 1.7, true); if (p.y < -1) wentDown = true; if (wentDown) hi = Math.max(hi, p.y); }
  check('after an 8 m/s plunge it comes up without bursting out (overshoot under 15 cm)', hi < 0.15, { hi });
}
// through folk._walk itself: a swimmer at rest, one knocked down (no jump as it turns to lying), one frozen (held
// where it was set before F3), and one lying drifting from deep water into the shallows (no drop onto the bed)
{
  const { Folk } = await import('../../src/game/folk.js');
  const size = 3072, cell = 3, ground = 20;
  const map = { meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n: size / cell, world: null,
    solidAt: () => ground, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; }, _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null };
  const F = new Folk(map); F._whirls = null;
  const water = d => ({ ground, surface: ground + d, depth: d, wx: 0, wz: 0, g: 1, px: 0, py: 0, pz: 0, sx: 0, sz: 0, fx: 0, fz: 0, mu: 0.6, ice: 0, snow: 0 });
  const walk = (c, f, n) => { let jump = 0; for (let i = 0; i < n; i++) { const y = c.y; F._walk(c, 1 / 30, [0, 0], f); jump = Math.max(jump, Math.abs(c.y - y)); } return jump; };
  const a = F.spawn(0, 1000, 1000, {}); const H = a.K.h * a.scale; a.y = ground + 3 - 0.55 * H + 0.3; a.state = 'calm';
  walk(a, water(3), 600);
  check('a swimmer in 3 m of water comes to rest waist deep (through _walk)', Math.abs(a.y - (ground + 3 - 0.55 * H)) < 0.02, { off: a.y - (ground + 3 - 0.55 * H) });
  // (turning upright to lying or back while under, it keeps its middle where it was (the review of F3: scaling its
  // offset by the extents threw one still under metres down onto the bed, or a swimmer metres up))
  {
    let worst = 0;
    for (const under of [0.5, 0.75, 1.0]) for (const [from, to] of [['calm', 'down'], ['down', 'calm']]) {
      const c2 = F.spawn(0, 1030, 1000, {}); c2.state = from; c2.fvy = 0;
      const Eup = c2.K.h * c2.scale, Ely = FLOAT.chest * Eup;
      const E0 = from === 'down' ? Ely : Eup, swim0 = from !== 'down';
      c2.y = ground + 3 - restDepth(E0, swim0) - under; F._walk(c2, 1 / 30, [0, 0], water(3));     // (it settles into that state's float)
      c2.y = ground + 3 - restDepth(E0, swim0) - under; c2.fvy = 0;
      const mid0 = c2.y + 0.5 * E0; c2.state = to; F._walk(c2, 1 / 30, [0, 0], water(3));
      const E1 = to === 'down' ? Ely : Eup; worst = Math.max(worst, Math.abs(c2.y + 0.5 * E1 - mid0));
    }
    check('turning upright to lying and back, 0.5 to 1 m under, its middle moves under 10 cm', worst < 0.1, { worst });
  }
  a.state = 'down';
  walk(a, water(3), 900);
  const lyRest = ground + 3 - restDepth(FLOAT.chest * H, false);
  check('...and floats at its lying waterline, 98.5% of its chest under', Math.abs(a.y - lyRest) < 0.02, { off: a.y - lyRest });
  let most = 0; for (let d = 3; d > 0.05; d -= 0.01) { const y = a.y; F._walk(a, 1 / 30, [0, 0], water(d)); most = Math.max(most, Math.abs(a.y - y)); }
  check('drifting lying into the shallows it never drops more than 10 cm in a step', most < 0.1, { most });
  // (F7: a body that bobs is told to the fine window, its rise and its waterline)
  { const c3 = F.spawn(0, 1020, 1000, {}); c3.state = 'calm'; c3.y = ground + 3 - 0.55 * c3.K.h * c3.scale - 0.4; c3.fvy = 0; F._bobs = new Float32Array(8);
    F._walk(c3, 1 / 30, [0, 0], water(3));
    const bb = F._bobs, k = Math.abs(bb[2]) >= Math.abs(bb[6]) ? 0 : 4;
    check('a body bobbing up is told to the fine window (its place, its rise weighted by its waterline, its waterplane 0.08 m2 x (H / 1.7)^2)', bb[k] === c3.x && bb[k + 2] > 0.03 && Math.abs(bb[k + 3] - 0.08 * (c3.K.h * c3.scale / 1.7) ** 2) < 1e-6, Array.from(bb)); F._bobs = null; }
  { a.state = 'down'; walk(a, water(3), 900); const lyAt = a.y; a.state = 'frozen'; walk(a, water(3), 5); check('frozen as it lay, it stays where it lies (no snap to a swimmer\'s place)', Math.abs(a.y - lyAt) < 1e-9, { moved: a.y - lyAt }); a.state = 'down'; }
  // (and in water shallower than a swimmer's waist but deep enough for one lying, 0.5 and 0.8 m: frozen as it lay it
  // is still counted deep by its chest, held floating where it lies, not set down on the bed: the review of F6)
  for (const d of [0.5, 0.8]) {
    const c4 = F.spawn(0, 1040, 1000, {}); c4.state = 'down'; c4.y = ground + d - restDepth(FLOAT.chest * c4.K.h * c4.scale, false); c4.fvy = 0;
    walk(c4, water(d), 300); const lyAt = c4.y; c4.state = 'frozen'; walk(c4, water(d), 5);
    check(`frozen lying in ${d} m of water, it stays floating where it lies`, Math.abs(c4.y - lyAt) < 1e-9 && lyAt > ground + 0.1, { lyAt: lyAt - ground, moved: c4.y - lyAt });
  }
  const b = F.spawn(0, 1010, 1000, {}); b.state = 'frozen'; b.y = ground + 1;
  walk(b, water(3), 3);
  check('a frozen one is held by the ice where it was set before F3 (waist deep, upright)', Math.abs(b.y - (ground + 3 - 0.55 * b.K.h * b.scale)) < 1e-9, { y: b.y });
}
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
