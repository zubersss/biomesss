// Round L2: Rothermel's spread (game/fire.js) and GROUND's way of carrying it (wgsl/sim.js, ?spread=1), with a CPU twin
// of groundCell's fire path in the GPU's order: the warmth spread to the neighbours (lap), the front's preheat, catching
// (seeded at CATCH.seed, held out of the cooling until CATCH.held), the fire's growth and decay, the fuel burnt over
// (size / spread + residence), the fire's own heat against room, the cooling to the sun's warmth, a thick fog's quench,
// and the 16-bit store (the temperature of a warming cell rounded at random). At 1/30, 2/30 and 4/30 s steps.
// node --test tools/tests/fire-spread.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { head, along, alongGrid, spreadRate, etaM, emc, fuelMoisture, ROTH, FUELS, GRASS, LITTER, SOAKED, CATCH } from '../../src/game/fire.js';

test('Rothermel, per fuel: calm, wind, slope, moisture, the wind limit, the ellipse', () => {
  const o = [0, 0, 0, 0];
  const r = (u, t = 0, m = 0.06, k = GRASS) => head(k, m, u, 0, t, 0, o)[0];
  assert.ok(r(0) > 0.01 && r(0) < 0.05, 'tall grass creeps in a calm: ' + r(0));
  let last = 0; for (let u = 0; u <= 40; u += 1) { const x = r(u); assert.ok(x >= last - 1e-12, 'more wind, no slower: ' + u); last = x; }
  assert.ok(r(40) < 4, 'the wind limit: ' + r(40));
  assert.ok(r(0, 0.364) > 3 * r(0), 'up a 20 degree slope much faster');
  assert.ok(r(8, 0, 0.12) < r(8, 0, 0.06) && r(8, 0, 0.2) < r(8, 0, 0.12), 'damper, slower');
  assert.equal(r(8, 0, 0.26), 0, 'past extinction (25 per cent) it does not spread');
  assert.ok(r(8, 0, 0.06, LITTER) < 0.2 * r(8, 0, 0.06), 'litter under the crowns, sheltered, creeps');
  // the ellipse: length to breadth 1 in a calm, about 3.7 at 8 m/s open (midflame 2.5 m/s: Anderson 1983)
  head(GRASS, 0.06, 0, 0, 0, 0, o); assert.equal(o[3], 0);
  head(GRASS, 0.06, 8, 0, 0, 0, o); const lb = 1 / Math.sqrt(1 - o[3] * o[3]); assert.ok(lb > 3 && lb < 4.5, 'L/B at 8 m/s: ' + lb);
  near(along(o, 1, 0), o[0], 1e-12, 'the head'); assert.ok(along(o, -1, 0) < 0.2 * o[0], 'the back creeps');
  // the slope and the wind add as vectors: a crosswind up a slope runs between them
  head(GRASS, 0.06, 5, 0, 0, 0.3, o); assert.ok(o[1] > 0 && o[2] > 0, 'between the wind and the slope');
  for (const v of [NaN, Infinity]) assert.equal(spreadRate(v, 0, 0.06), 0, 'never NaN');
});

test('the fuel\'s moisture: Simard with the air, soaked by soaked ground, rain, fog and frost', () => {
  near(emc(21, 0.5), (21.0606 + 0.005565 * 2500 - 0.00035 * 50 * 69.8 - 0.483199 * 50) / 100, 1e-12, 'Simard at 50 per cent');
  assert.ok(emc(35, 0.3) < 0.07 && emc(28, 0.88) > 0.17, 'desert dry, jungle damp');
  assert.ok(fuelMoisture(28, 0.88, 0.5, 0, 0, 25) < FUELS[LITTER].mx, 'the jungle\'s litter on its damp floor can burn');
  for (const [w, r, f, t] of [[1, 0, 0, 20], [0, 2e-4, 0, 20], [0, 0, 0.9, 20], [0, 0, 0, -12]]) assert.ok(fuelMoisture(20, 0.5, w, r, f, t) >= SOAKED - 1e-12, 'soaked');
});

// ---- the twin
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
const half = (x, r) => { if (x === 0 || !Number.isFinite(x)) return x; const a = Math.abs(x), u = 2 ** (Math.max(Math.floor(Math.log2(a)), -14) - 10);
  return Math.sign(x) * (r === undefined ? Math.round(a / u) : Math.floor(a / u + r * 0.999)) * u; };
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
// A grid nx by nz of 3 m cells of tall grass (fuel 0.8), the air 15 C, the sun's warmth 20 C, the wind U m/s along +x,
// the fuel's moisture m; lit at (lx, lz). fog(t): a thick fog over it all from then. Returns the time each cell caught,
// its peak fire and its fuel left, sampled each second.
function burn({ U = 8, ang = 0, dt = 1 / 30, secs = 60, m = 0.06, nx = 80, nz = 48, lx = 6, lz0, fog = () => 0, rng = mulberry(7), tap = null }) {
  const n = nx * nz, cell = 3, Tair = 15, Tsun = 20, fan = Math.min(U / 14, 2), P = dt * 30, res = ROTH[GRASS].res;
  let T = new Float32Array(n).fill(Tsun), F = new Float32Array(n), Fu = new Float32Array(n).fill(0.8);
  const caught = new Float64Array(n).fill(-1), peak = new Float32Array(n);
  const lz = lz0 === undefined ? nz >> 1 : lz0, l = lz * nx + lx; F[l] = 1; T[l] = 600; caught[l] = 0;
  const hd = head(GRASS, m, U * Math.cos(ang), U * Math.sin(ang), 0, 0, [0, 0, 0, 0]), Tign = 280 + 2000 * Math.min(Math.max(m - 0.04, 0), 0.3);
  const W = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (let t = 0; t < secs - 1e-9; t += dt) {
    const T2 = new Float32Array(n), F2 = new Float32Array(n), fogHere = fog(t), thick = ss(0.3, 0.65, fogHere);
    const mf = Math.max(m, SOAKED * ss(0.1, 0.6, fogHere)), hdm = mf > m ? head(GRASS, mf, U * Math.cos(ang), U * Math.sin(ang), 0, 0, [0, 0, 0, 0]) : hd;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const c = j * nx + i, s0T = T[c], s0F = F[c];
      let Tc = s0T, fire = s0F, fuel = Fu[c], lap = 0, front = 0;
      for (let k = 0; k < 8; k++) {
        const ii = Math.min(Math.max(i + W[k][0], 0), nx - 1), jj = Math.min(Math.max(j + W[k][1], 0), nz - 1), cn = jj * nx + ii;
        if (k < 4 && !(F[cn] < CATCH.held && T[cn] > Tair + 15 && (F[cn] > 0 || Tc < T[cn]))) lap += T[cn] - Tc;
        if (F[cn] > 0) { const d = Math.hypot(W[k][0], W[k][1]); front = Math.max(front, ss(0, 0.1, F[cn]) * alongGrid(hdm, -W[k][0] / d, -W[k][1] / d) / (cell * d)); }
      }
      const TignC = 280 + 2000 * Math.min(Math.max(mf - 0.04, 0), 0.3);
      const room = Math.min(Math.max(1 - Tc / (950 + 280 * Math.min(fan, 1.25)), 0), 1);
      const lit = s0F > 0 && s0F < CATCH.held && mf < ROTH[GRASS].mx, preheat = front > 0 && s0F < CATCH.held && fuel > 0.01;
      Tc += preheat || lit ? 0 : lap * 0.0015 * P;
      if (preheat) Tc = Math.min(Tc + front * (TignC - Tair) * dt, Math.max(Tc, TignC + 1));
      const burnable = fuel;
      if (Tc > TignC && burnable > 0.01) { fire += dt * 1.3 * (1 + 0.9 * fan) * (1 - fire) * Math.min(burnable * 4, 1); fire = Math.max(fire, CATCH.seed); }
      fire -= dt * fire * (0.3 + 2.5 * (burnable <= 0.01 ? 1 : 0) + (mf >= ROTH[GRASS].mx ? 3 : 0));
      fire = Math.min(Math.max(fire, 0), 1);
      if (fire > 0) { const x = Math.max(front, along(hdm, -hdm[1], -hdm[2]) / cell, 1 / 600); fuel = Math.max(fuel - dt * fire * x / (1 + x * res), 0); }
      Tc += dt * fire * 220 * (1 + 0.5 * fan) * room;
      // (a Fire cast: while it acts within `tap.r` cells of the lit cell it burns there, its own fuel, and heats the ground)
      if (tap && t < tap.life && Math.hypot(i - lx, j - lz) <= tap.r) { fire = Math.max(fire, 1); Tc = Math.max(Tc, 900); }
      if (!(preheat || lit)) Tc += (Tsun - Tc) * (1 - Math.exp(-dt * (0.25 + 0.01 * U)));
      if (fogHere > 0) { fire = Math.max(fire - fire * fogHere * dt * (1.2 + 1.3 * thick), 0); Tc += (Math.min(Tc, Tair - 3) - Tc) * fogHere * Math.min(1, dt * 0.3); }
      T2[c] = half(Math.min(Math.max(Tc, -60), 16000), preheat || lit ? rng() : undefined); F2[c] = half(fire); Fu[c] = half(fuel, fire > 0 ? rng() : undefined);
      if (F2[c] > 0 && caught[c] < 0) caught[c] = t + dt;
      peak[c] = Math.max(peak[c], F2[c]);
    }
    T = T2; F = F2;
  }
  return { caught, peak, fuel: Fu, fire: F, nx, nz, lx, lz, hd, cell };
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// how far the head has reached along +x from the lit cell by time s (m)
const reachAt = (r, s) => { let x = 0; for (let i = r.lx; i < r.nx; i++) { const c = r.lz * r.nx + i; if (r.caught[c] >= 0 && r.caught[c] <= s) x = (i - r.lx) * r.cell; } return x; };

test('the grid carries Rothermel\'s head rate at every wind and schedule, and every cell it reaches burns', () => {
  const out = [];
  for (const U of [0, 2, 4, 8]) {
    const R = head(GRASS, 0.06, U, 0, 0, 0, [0, 0, 0, 0])[0];
    // a window long enough for the head to cross twenty cells or more (at least 60 s, at most 6 minutes), measured from a
    // third of the way in, so a cell is a twentieth of the rate
    const secs = Math.min(360, Math.max(60, 60 / R)), dts = [1 / 30, 2 / 30, 4 / 30];
    for (const dt of dts) {
      const r = burn({ U, dt, secs, nx: Math.min(120, 8 + Math.ceil(R * secs / 3) + 4) });
      const a = reachAt(r, secs / 3), b = reachAt(r, secs), rate = (b - a) / (secs * 2 / 3);
      // within a cell over the window, or a tenth
      assert.ok(Math.abs(rate - R) <= Math.max(0.1 * R, 3 / (secs * 2 / 3)), `wind ${U}, dt ${dt.toFixed(3)}: head ${rate.toFixed(4)} m/s against Rothermel's ${R.toFixed(4)}`);
      // every cell caught at least (size / spread + two residence times) before the end burnt hard and used its fuel
      let n = 0, lowPeak = 0, lowUse = 0;
      // (not the lit cell: a point lit in its middle burns until its back has crept out of it, at the backing rate)
      for (let c = 0; c < r.caught.length; c++) if (c !== r.lz * r.nx + r.lx && r.caught[c] >= 0 && r.caught[c] < secs - 3 / Math.max(R, 0.01) - 2 * ROTH[GRASS].res) {
        n++; if (r.peak[c] < 0.5) lowPeak++; if (r.fuel[c] > 0.4) lowUse++; }
      assert.ok(n === 0 || (lowPeak === 0 && lowUse === 0), `wind ${U}, dt ${dt.toFixed(3)}: of ${n} cells long caught, ${lowPeak} peaked under 0.5 and ${lowUse} kept over half their fuel`);
      out.push({ U, dt: +dt.toFixed(3), rate: +rate.toFixed(4), R: +R.toFixed(4), cells: n });
    }
  }
  if (process.env.SHOW) console.log(JSON.stringify(out));
});

// (the grid carries each cell's ellipse along eight ways only; each takes the fastest of the ellipse within 22.5 degrees
// of it, alongGrid, so the head runs at Rothermel's rate whatever the wind's angle to the grid, and the burnt shape comes
// out fatter than Anderson's: no correction of eight ways got both within a quarter, round L4's fit)
test('the head runs at Rothermel\'s rate with the wind at 0, 22.5 and 45 degrees to the grid; the shape a long, fat ellipse', () => {
  const out = [];
  for (const U of [4, 8]) for (const ang of [0, Math.PI / 8, Math.PI / 4]) {
    const R = head(GRASS, 0.06, U, 0, 0, 0, [0, 0, 0, 0])[0], secs = 40;
    const r = burn({ U, ang, dt: 2 / 30, secs, nx: 100, nz: 100, lx: 10, lz0: 10 });
    let a = 0, b = 0;      // how far the head reached along its way by secs / 3 and by secs
    for (let c = 0; c < r.caught.length; c++) if (r.caught[c] >= 0) { const x = (c % r.nx - r.lx) * 3, z = (Math.floor(c / r.nx) - r.lz) * 3, p = x * r.hd[1] + z * r.hd[2];
      if (r.caught[c] <= secs / 3) a = Math.max(a, p); b = Math.max(b, p); }
    const rate = (b - a) / (secs * 2 / 3); out.push([U, ang, rate / R]);
    assert.ok(Math.abs(rate / R - 1) < 0.15 + 3 / (secs * 2 / 3) / R, `wind ${U} at ${(ang * 180 / Math.PI).toFixed(1)} degrees: head ${rate.toFixed(3)} against ${R.toFixed(3)}`);
  }
  const r = burn({ U: 8, dt: 1 / 30, secs: 60, nx: 120, nz: 60 });
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let c = 0; c < r.caught.length; c++) if (r.caught[c] >= 0) { const i = c % r.nx, j = Math.floor(c / r.nx); x0 = Math.min(x0, i); x1 = Math.max(x1, i); z0 = Math.min(z0, j); z1 = Math.max(z1, j); }
  const lb = (x1 - x0 + 1) / (z1 - z0 + 1), want = 1 / Math.sqrt(1 - r.hd[3] * r.hd[3]);
  if (process.env.SHOW) console.log('heads', JSON.stringify(out.map(([u, a, k]) => [u, +(a * 180 / Math.PI).toFixed(1), +k.toFixed(2)])), 'L/B', lb.toFixed(2), 'Anderson', want.toFixed(2));
  assert.ok(lb > 1.8 && lb < want * 1.1, `L/B ${lb.toFixed(2)} against ${want.toFixed(2)}`);
});

test('a thick fog over a young grass fire puts it out within four seconds', () => {
  const r = burn({ U: 4, dt: 1 / 30, secs: 7, fog: t => (t >= 3 ? 0.9 : 0) });
  let burning = 0; for (let c = 0; c < r.fire.length; c++) if (r.fire[c] > 0.05) burning++;
  assert.equal(burning, 0, 'cells still burning 4 s after the fog');
});

test('a spot fire lit by an ember, with no front beside it, catches and burns', () => {
  // (the cell is lit at CATCH.seed and well over ignition, then left alone: no burning neighbour)
  let T = 280 + 2000 * 0.02 + 100, fire = CATCH.seed, peak = 0; const dt = 1 / 30, fan = 4 / 14;
  for (let t = 0; t < 5; t += dt) {
    const room = Math.min(Math.max(1 - T / (950 + 280 * fan), 0), 1), lit = fire > 0 && fire < CATCH.held;
    if (T > 320) { fire += dt * 1.3 * (1 + 0.9 * fan) * (1 - fire); fire = Math.max(fire, CATCH.seed); }
    fire -= dt * fire * 0.3; T += dt * fire * 220 * (1 + 0.5 * fan) * room;
    if (!lit) T += (20 - T) * (1 - Math.exp(-dt * 0.29));
    peak = Math.max(peak, fire);
  }
  assert.ok(peak > 0.5 && fire > 0.5, 'it burns: ' + fire);
});

test('the place\'s fine fuel: an hour\'s lag after the air, soaked by rain in minutes, the same at every step', async () => {
  const { Fuel1h, FUEL1H } = await import('../../src/game/fire.js');
  for (const dt of [1 / 30, 4 / 30, 1]) {
    const f = new Fuel1h(20, 0.4); near(f.step(dt, 20, 0.4, 0), 0, 1e-9, 'at rest with the air');
    // ten minutes of rain: soaked most of the way (1 - e^-1)
    let off = 0; for (let t = 0; t < 600; t += dt) off = f.step(dt, 20, 0.4, 1e-4);
    near(off + emc(20, 0.4), emc(20, 0.4) + (SOAKED - emc(20, 0.4)) * (1 - Math.exp(-1)), 0.005, 'after ten minutes of rain, dt ' + dt);
    // an hour after: a third of the way back (e^-1 of the wet left)
    const wet = off; for (let t = 0; t < FUEL1H.tau; t += dt) off = f.step(dt, 20, 0.4, 0);
    near(off, wet * Math.exp(-1), 0.005, 'an hour later, dt ' + dt);
  }
  const f = new Fuel1h(20, 0.4); for (const v of [NaN, Infinity]) assert.ok(Number.isFinite(f.step(v, v, v, v)), 'never NaN');
});

test('a Fire cast shows fire for its life on fuel at extinction, then goes out and spreads nothing; on dry grass it spreads', () => {
  const count = (r, f) => { let n = 0; for (let c = 0; c < r.caught.length; c++) if (f(c)) n++; return n; };
  const tapLife = 2, near = (r, c) => Math.hypot(c % r.nx - r.lx, Math.floor(c / r.nx) - r.lz) <= 1.5;
  // during the cast: fire where it acts, at fuel past extinction
  const during = burn({ U: 4, m: 0.27, secs: 1.5, tap: { r: 1, life: tapLife } });
  assert.ok(count(during, c => during.fire[c] > 0.5) >= 4, 'it shows fire while cast');
  // a few seconds after it ends: out, and nothing beyond the cast's own cells caught
  const after = burn({ U: 4, m: 0.27, secs: tapLife + 4, tap: { r: 1, life: tapLife } });
  assert.equal(count(after, c => after.fire[c] > 0.05), 0, 'out within four seconds of the cast');
  assert.equal(count(after, c => after.caught[c] >= 0 && !near(after, c)), 0, 'spread to no cell');
  // the same cast on dry tall grass: the fire carries on and spreads
  const dry = burn({ U: 4, m: 0.06, secs: tapLife + 20, tap: { r: 1, life: tapLife } });
  assert.ok(count(dry, c => dry.caught[c] >= 0 && !near(dry, c)) > 3, 'on dry grass it spreads');
});
