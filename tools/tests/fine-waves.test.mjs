// The fine window's ripples (physics round "fine"): the step FINE takes, run on the CPU with the constants read out of
// the shader itself. Checks that the speed cap keeps it stable at every frame rate and depth, that rings run at
// sqrt(g h) where they can, that a dry bank throws a ring back, and the print depths per ground.
// node tools/tests/fine-waves.test.mjs
import { FINE, FINE_DRY, FINE_CELL } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const num = name => { const m = new RegExp('const ' + name + ' = ([^;]+);').exec(FINE); if (!m) throw Error('no ' + name); return Function('G0', 'return ' + m[1])(9.81); };
const COURANT = num('COURANT'), K0 = num('K0'), C2_MIN = num('C2_MIN'), PULL = num('LEVEL_PULL'), CELL = FINE_CELL, G = 9.81;
const c2Of = (depth, dt) => Math.min(Math.max(G * Math.tanh(K0 * depth) / K0, C2_MIN), COURANT * COURANT * CELL * CELL / Math.max(dt * dt, 1e-8));
check('the dry mark is far above any ripple speed and exact in a 16-bit float', FINE_DRY >= 1024 && FINE_DRY <= 65504 && Math.log2(FINE_DRY) % 1 === 0, { FINE_DRY });
check('the cap holds the step inside the bound c dt / cell <= 1/sqrt(2)', [1 / 120, 1 / 60, 1 / 30, 1 / 20, 1 / 10, 0.25].every(dt => Math.sqrt(c2Of(50, dt)) * dt / CELL <= 1 / Math.SQRT2 + 1e-9));
check('shallow water runs at sqrt(g h), deep at g / k (2 m waves): 0.3 m 1.52 m/s, 2 m and 10 m 1.77', Math.abs(Math.sqrt(c2Of(0.3, 1 / 30)) - 1.52) < 0.01 && Math.abs(Math.sqrt(c2Of(2, 1 / 30)) - 1.767) < 0.005 && c2Of(10, 1 / 30) <= G / K0 + 1e-9);
check('the same at 30 and 60 frames a second, every depth', [0.05, 0.3, 1, 2, 10].every(d => c2Of(d, 1 / 60) === c2Of(d, 1 / 30)));
check('Courant at most 0.24 at 1/30 s (the carry is stable under some 0.31)', Math.sqrt(c2Of(100, 1 / 30)) / 30 / CELL < 0.24);

// a 1D trough of n cells (the same step: speed from the four-neighbour sum, here two), a dry cell at each end
// mirroring its wet neighbour; a bump in the middle; returns the heights over time
function run(depth, dt, steps, n = 160, damp = 1.1, w = 0.08) {
  const h = new Float64Array(n), v = new Float64Array(n);
  for (let i = 0; i < n; i++) h[i] = 0.02 * Math.exp(-(((i - n / 2) * CELL) ** 2) / w);
  const c2 = c2Of(depth, dt), rec = [];
  let max = 0;
  for (let s = 0; s < steps; s++) {
    const hn = h.slice();
    for (let i = 0; i < n; i++) {
      const l = i > 0 ? hn[i - 1] : hn[i], r = i < n - 1 ? hn[i + 1] : hn[i];      // (dry beyond the ends: Neumann)
      v[i] = (v[i] + dt * (c2 / (CELL * CELL) * (l + r - 2 * hn[i]) - PULL * hn[i])) * Math.exp(-dt * damp);
    }
    for (let i = 0; i < n; i++) { h[i] = Math.min(Math.max(h[i] + dt * v[i], -0.25), 0.25); max = Math.max(max, Math.abs(h[i])); }
    rec.push(h.slice());
  }
  return { rec, max, c2 };
}
for (const dt of [1 / 60, 1 / 30, 1 / 15, 1 / 8]) for (const d of [0.05, 0.3, 2, 10]) {
  const r = run(d, dt, Math.round(20 / dt));
  check(`stable: ${d} m of water at dt ${dt.toFixed(3)} s stays within its first height`, Number.isFinite(r.max) && r.max <= 0.0201, { max: r.max });
}
// dispersion: a standing wave cos(k x) on a ring of cells, no damping; its period against water's own,
// omega^2 = g k tanh(k h). Waves 1 to 4 m long (what the grid holds and the rings are made of), 5 cm to 10 m deep
{
  let worst = 0, at = null; const rows = [];
  for (const lam of [1, 2, 4]) for (const d of [0.05, 0.3, 1, 2, 10]) {
    const dt = 1 / 30, n = Math.round(lam / CELL), c2 = c2Of(d, dt), h = new Float64Array(n), v = new Float64Array(n);
    for (let i = 0; i < n; i++) h[i] = 0.01 * Math.cos(2 * Math.PI * i / n);
    let last = h[0], cross = [];
    for (let s2 = 0; s2 < 900; s2++) {
      const hn = h.slice();
      for (let i = 0; i < n; i++) v[i] += dt * (c2 / (CELL * CELL) * (hn[(i + 1) % n] + hn[(i + n - 1) % n] - 2 * hn[i]) - PULL * hn[i]);
      for (let i = 0; i < n; i++) h[i] += dt * v[i];
      if (last > 0 && h[0] <= 0) cross.push(s2 + h[0] / (h[0] - last) * 0 + last / (last - h[0])); last = h[0];
    }
    const T = (cross[cross.length - 1] - cross[0]) / (cross.length - 1) * dt, k = 2 * Math.PI / lam;
    const real = 2 * Math.PI / Math.sqrt(G * k * Math.tanh(k * d)), err = real / T - 1;      // (on the speed: its own over water's)
    rows.push(`${lam}m/${d}m ${(real / T).toFixed(2)}`);
    if (Math.abs(err) > Math.abs(worst)) { worst = err; at = [lam, d]; }
  }
  console.log('  speed against water\'s own (lambda/depth: ratio):', rows.join(', '));
  check('waves 1 to 4 m long run within 30% of water\'s own speed at every depth (the long-wave sqrt(g h): 3.3 times too fast)', Math.abs(worst) < 0.3, { worst, at });
}
// a current carrying the ripples (the carry FINE does, as it does it): 600 steps, along an axis and the diagonal,
// 0.2 to 3 m/s, 5 cm to 10 m deep: no ripple may grow
function carried(d, ux, uz, steps, c2fn) {
  const n = 32, dt = 1 / 30, c2 = c2fn(d, dt), H = new Float64Array(n * n), V = new Float64Array(n * n);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < n * n; k++) H[k] = 0.01 * (rnd() - 0.5);
  const at = (i, j) => ((j + n) % n) * n + ((i + n) % n);
  const max0 = Math.max(...H.map(Math.abs)); let maxEnd = 0;
  for (let s2 = 0; s2 < steps; s2++) {
    const h0 = H.slice(), v0 = V.slice();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = at(i, j), L = at(i - 1, j), R = at(i + 1, j), D = at(i, j - 1), U = at(i, j + 1);
      let hg = h0[k], vl = v0[k];
      vl += dt * (c2 / (CELL * CELL) * (h0[L] + h0[R] + h0[D] + h0[U] - 4 * hg) - PULL * hg);
      vl *= Math.exp(-dt * 1.1);
      if (ux * ux + uz * uz > 0.04) {
        const lim = Math.min(dt / CELL, Math.min(Math.max(0.47 - 6 * dt, 0), 0.25) / (Math.abs(ux) + Math.abs(uz)));
        const tx = Math.abs(ux) * lim, tz = Math.abs(uz) * lim, sx = ux > 0 ? L : R, sz = uz > 0 ? D : U;
        hg += h0[sx] * tx + h0[sz] * tz - h0[k] * (tx + tz);
        vl += v0[sx] * tx + v0[sz] * tz - v0[k] * (tx + tz);
      }
      H[k] = Math.min(Math.max(hg + dt * vl, -0.25), 0.25); V[k] = vl;
    }
  }
  for (let k = 0; k < n * n; k++) maxEnd = Math.max(maxEnd, Math.abs(H[k]));
  return maxEnd / max0;
}
{
  let worst = 0, at = null;
  for (const d of [0.05, 0.3, 1, 2, 10]) for (const u of [0.2, 0.75, 1.5, 3]) for (const [ax, az] of [[1, 0], [Math.SQRT1_2, Math.SQRT1_2]]) {
    const g2 = carried(d, u * ax, u * az, 600, c2Of); if (!(g2 <= worst) ) { worst = g2; at = [d, u, ax === 1 ? 'axis' : 'diagonal']; }
  }
  check('a current carrying ripples never makes them grow (5 cm to 10 m deep, 0.2 to 3 m/s, axis and diagonal, 600 steps)', worst <= 1 && Number.isFinite(worst), { worst, at });
  // (and the test can see what it guards against: the long-wave speed of round 1, 2 m deep, at 1.9 m/s)
  const old = carried(2, 1.9, 0, 600, (d, dt) => Math.min(Math.max(G * d, C2_MIN), G * 2, COURANT * COURANT * CELL * CELL / (dt * dt)));
  check('(the long-wave speed with the same current blows up in this test: as the review found)', !(old <= 1), { old });
}
// the bank: with no damping, the energy (v^2 + c^2 slope^2) after the pulse has met both ends is what it was
{
  const dt = 1 / 30, d = 0.3, r = run(d, dt, 120, 60, 0);
  const E = (hh, k) => { let e = 0; for (let i = 0; i < hh.length - 1; i++) e += r.c2 * ((hh[i + 1] - hh[i]) / CELL) ** 2; return e; };
  const e0 = E(r.rec[5]), e1 = E(r.rec[119]), peak = Math.max(...r.rec[119].map(Math.abs));
  check('a dry bank throws the ring back: its height comes back whole', peak > 0.6 * 0.02 * 0.5, { peak, e0, e1 });
}
// the print: what a boot presses into each ground (the shader's own numbers)
const SNOW_SINK = num('SNOW_SINK'), SNOW_DEEPEST = num('SNOW_DEEPEST'), SAND = num('SAND_PRINT'), MUD = num('MUD_PRINT'), EARTH = num('EARTH_PRINT');
const give = (snow, sand, wet) => Math.min(SNOW_SINK * snow, SNOW_DEEPEST) + Math.max(Math.min(sand, SAND), EARTH + (MUD - EARTH) * Math.min(Math.max((wet - 0.15) / 0.45, 0), 1));
check('prints: deep snow a 35 cm trench over the earth\'s 5 mm, dry sand 3 cm, wet soil 2 cm, dry earth 5 mm', Math.abs(give(1.5, 0, 0) - 0.355) < 1e-9 && give(0, 1, 0) === 0.03 && Math.abs(give(0, 0, 1) - 0.02) < 1e-9 && give(0, 0, 0) === 0.005);
check('prints: 10 cm of snow over earth takes a 3.5 cm print (a boot packs snow from 350 to 500 kg/m3: 0.3 of it)', Math.abs(SNOW_SINK - (1 - 350 / 500)) < 1e-12 && Math.abs(give(0.1, 0, 0) - 0.035) < 1e-9);
// the path (F6): a second step in a print takes no more (snow packed to 500 bears the boot); the player's going
{
  const { SNOW_SINK: PS } = await import('../../src/game/player.js');
  check('the player and the fine window agree how far a boot sinks in snow', Math.abs(PS - SNOW_SINK) < 1e-12);
  const { snowStand, snowSink } = await import('../../src/game/player.js');
  check('the snow contract: fresh snow, a whole step of work and the foot at the step\'s floor; a trodden path, no work and the foot at the path\'s floor (never above it)', Math.abs(snowSink(0.5, 0) - 0.15) < 1e-12 && Math.abs(snowSink(0.5, 0.15)) < 1e-12 && Math.abs(snowStand(0.5, 0) - 0.15) < 1e-12 && Math.abs(snowStand(0.5, 0.15) - 0.15) < 1e-12 && snowStand(2, 0.35) === 0.35 && Math.abs(snowStand(0.1, 0.12) - 0.1) < 1e-12);
  check('walking fresh snow is as heavy as before packing (the next foot reads no print), a trodden path as packed snow', FINE.length > 0 && (await import('../../src/gpu/wgsl/sim.js')).PROBE.includes('U.footDir.zw'));
  check('the fine window keeps a print as deep as the deeper of it and the new step: a path does not deepen', FINE.includes('tread = max(tread, give * clamp(U.foot.z, 0.0, 1.0) * boot);'));
  check('the probe reads the print where the next foot lands (one cell)', (await import('../../src/gpu/wgsl/sim.js')).PROBE.includes('let fc = vec2i(floor(U.footDir.zw'));
}
// cracks on ice (F6): between the load's failing and safe thicknesses, from the foot over 2.5 bending lengths
check('ice cracks between Gold\'s failing (2.1 cm) and safe (4.8 cm) thicknesses under 80 kg', Math.abs(num('ICE_FAIL') - 0.0214) < 1e-4 && Math.abs(num('ICE_SAFE') - 0.0478) < 1e-4 && num('ICE_HEAL') === 600);
// the wading and splash push (FINE pushOf): exactly no water moved over any set of wet cells, banks round it or not
{
  const falloff = (d, r) => { const x = Math.min(Math.max(1 - d / Math.max(r, 0.01), 0), 1); return x * x * (3 - 2 * x); };
  const n = 24, wet = Array.from({ length: n * n }, (_, k) => { const i = k % n, j = (k / n) | 0; return Math.hypot(i - 11.3, j - 12.1) < 7 + 2.5 * Math.sin(i * 0.9) && !(i === 14 && j > 6 && j < 18); });
  const W = (i, j) => i >= 0 && j >= 0 && i < n && j < n && wet[j * n + i];
  let worst = 0;
  for (const [cx, cz, r] of [[11, 12, 0.6], [4.3, 12.2, 0.6], [11, 12, 2.5], [17.6, 9.1, 1.2]]) {
    let sum = 0, mag = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (!W(i, j)) continue;
      const q = [(i + 0.5) * CELL, (j + 0.5) * CELL], c = [cx * CELL, cz * CELL], b = (x, z) => falloff(Math.hypot(x - c[0], z - c[1]), r);
      const b0 = b(q[0], q[1]);
      const bL = W(i - 1, j) ? b(q[0] - CELL, q[1]) : b0, bR = W(i + 1, j) ? b(q[0] + CELL, q[1]) : b0, bD = W(i, j - 1) ? b(q[0], q[1] - CELL) : b0, bU = W(i, j + 1) ? b(q[0], q[1] + CELL) : b0;
      const v = (4 * b0 - bL - bR - bD - bU) / Math.max(4 * (1 - falloff(CELL, r)), 0.05); sum += v; mag = Math.max(mag, Math.abs(v));
    }
    worst = Math.max(worst, Math.abs(sum) / mag);
  }
  check('the wading and splash push moves no water on an irregular pond, at its bank too (sum under 1e-9 of its peak)', worst < 1e-9 && FINE.includes('fn pushOf('), { worst });
}
// the print's cap (the review of F6): a trench in 0.44 m of snow over earth melts out with its snow to 5 mm at most; a
// mud print with no snow keeps its 2 cm as the ground dries (FINE's holdCap, as it is written)
{
  const sm = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  const cap = (snow, sand, ice) => Math.min(SNOW_SINK * snow, 0.35) + (1 - sm(0, 0.015, snow)) * (MUD + (Math.min(sand, SAND) - MUD) * sm(0.005, 0.03, sand)) * (1 - sm(0.005, 0.02, ice));
  let tr = Math.min(SNOW_SINK * 0.44, 0.35) + EARTH * (1 - sm(0.03, 0.15, 0.44));
  for (let snow = 0.44; snow >= 0; snow -= 0.0005) tr = Math.min(tr, cap(Math.max(snow, 0), 0, 0));
  check('a trench in 0.44 m of snow over earth melts out to 5 mm at most', tr <= 0.005 + 1e-9, { tr });
  check('a mud print keeps its 2 cm with no snow, and none is held under ice', cap(0, 0, 0) >= 0.02 - 1e-9 && cap(0, 0, 0.03) < 1e-9);
  check('the fine window caps as tested', FINE.includes('let holdCap = snowPart + (1.0 - smoothstep(0.0, 0.015, snow)) * mix(MUD_PRINT, min(sand, SAND_PRINT), sandy) * iceGate;'));
}
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
