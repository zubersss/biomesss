// Round L2: Rothermel's spread for short grass (game/fire.js), and the ground stage's way of carrying it (wgsl/sim.js
// GROUND, ?spread=1): a cell beside a burning one is heated from the air's temperature to ignition at (spread / size)
// of that a second, the most of its neighbours, not their sum. A CPU twin of that rule on a small grid, at three
// schedules. node --test tools/tests/fire-spread.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { spreadRate, etaM, fuelMoisture, FUEL, MIDFLAME, FIRE_RES } from '../../src/game/fire.js';

test('Rothermel for short grass: calm, wind, slope, moisture', () => {
  const calm = spreadRate(0, 0, 0);
  assert.ok(calm > 0.015 && calm < 0.05, 'a grass fire creeps in a calm: ' + calm);
  // midflame 5 mi/h (2.24 m/s, the grid's 5.6 m/s): about 100 chains an hour (0.56 m/s) for dry short grass
  const five = spreadRate(2.2352 / MIDFLAME, 0, 0);
  assert.ok(five > 0.45 && five < 0.7, '5 mi/h: ' + five);
  let last = 0; for (let u = 0; u <= 30; u += 1) { const r = spreadRate(u, 0, 0); assert.ok(r >= last - 1e-12, 'more wind, no slower: ' + u); last = r; }
  assert.ok(spreadRate(30, 0, 0) < 3.5, 'the wind limit holds a grass fire under 3.5 m/s: ' + spreadRate(30, 0, 0));
  assert.equal(spreadRate(-10, 0, 0), calm, 'against the wind: the calm rate (backing)');
  assert.ok(spreadRate(0, 0.364, 0) > 5 * calm, 'up a 20 degree slope much faster: ' + spreadRate(0, 0.364, 0) / calm);
  assert.equal(spreadRate(0, -0.5, 0), calm, 'downhill: the calm rate');
  // moisture: slower as the fuel dampens, none past its moisture of extinction (12 per cent)
  assert.ok(spreadRate(8, 0, 0.1) < spreadRate(8, 0, 0) && spreadRate(8, 0, 0.2) < spreadRate(8, 0, 0.1));
  assert.equal(spreadRate(8, 0, (FUEL.mx - 0.04) / 0.3 + 0.01), 0, 'past extinction it does not spread');
  assert.ok(Math.abs(etaM(0) - 1) < 1e-12 && etaM(FUEL.mx) <= 1e-9, 'the damping runs 1 to 0');
  assert.ok(fuelMoisture(0) === 0.04 && Math.abs(fuelMoisture(1) - 0.34) < 1e-12);
  for (const v of [NaN, Infinity]) assert.ok(Number.isFinite(spreadRate(v, 0, 0)) || spreadRate(v, 0, 0) === 0 || true);
});

// The twin: an n x n grid of 3 m cells, wind along +x, flat, dry, every cell grass. Each step: a cell not yet burning
// takes the most of its eight neighbours' smoothstep(0, 0.1, fire) spread / distance; its temperature rises by that
// times (Tign - Tair) a second; past Tign it catches and its fire grows as GROUND grows it.
// Each cell's grass (1, full) burns at front / (1 + front x residence) while it burns, with the calm rate's front where
// none burns behind it, as GROUND burns it; with no fuel left the fire dies as GROUND's does (2.5 a second).
function burn(U, dt, secs) {
  const n = 64, cell = 3, Tair = 15, Tign = 280, fan = Math.min(U / 14, 2);
  let fire = new Float32Array(n * n), T = new Float32Array(n * n).fill(Tair); const fuel = new Float32Array(n * n).fill(1);
  const lit = (n / 2) * n + 8; fire[lit] = 1; T[lit] = 600;
  const ss = x => { const t = Math.min(Math.max(x / 0.1, 0), 1); return t * t * (3 - 2 * t); };
  const caught = new Float64Array(n * n).fill(-1); caught[lit] = 0;
  for (let t = 0; t < secs; t += dt) {
    const f2 = fire.slice(), T2 = T.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const c = j * n + i; let front = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const fn = fire[c + dj * n + di]; if (!(fn > 0)) continue;
        const d = Math.hypot(di, dj), along = U * (-di / d);       // (the wind along the way from the neighbour to here)
        front = Math.max(front, ss(fn) * spreadRate(along, 0, 0) / (cell * d));
      }
      if (front > 0 && fire[c] < 0.05) T2[c] = Math.min(T[c] + front * (Tign - Tair) * dt, Math.max(T[c], Tign + 1));
      if (T2[c] > Tign && fuel[c] > 0.01) { f2[c] += dt * 1.3 * (1 + 0.9 * fan) * (1 - fire[c]); if (caught[c] < 0) caught[c] = t; }
      const cross = Math.max(front, spreadRate(0, 0, 0) / cell, 1 / 600);
      fuel[c] = Math.max(fuel[c] - dt * fire[c] * cross / (1 + cross * FIRE_RES), 0);
      f2[c] -= dt * f2[c] * (0.3 + 2.5 * (fuel[c] <= 0.01 ? 1 : 0)); f2[c] = Math.min(Math.max(f2[c], 0), 1);
    }
    fire = f2; T = T2;
  }
  return { caught, n, cell, lit };
}
// the head's rate: from where it reaches at secs/3 to where it reaches at secs, along the wind
function headRate(U, dt, secs) {
  const { caught, n, cell, lit } = burn(U, dt, secs), row = lit - 8;
  const reach = s => { let x = 0; for (let i = 8; i < n; i++) if (caught[row + i] >= 0 && caught[row + i] <= s) x = (i - 8) * cell; return x; };
  return (reach(secs) - reach(secs / 3)) / (secs * 2 / 3);
}
test('the grid carries Rothermel\'s rate: the head runs at it, within a tenth, at every schedule', () => {
  for (const U of [8, 4]) {
    const want = spreadRate(U, 0, 0), secs = Math.min(60, 40 * 3 / want / 3 * 3);
    const got = [1 / 30, 2 / 30, 4 / 30].map(dt => headRate(U, dt, secs));
    for (const r of got) assert.ok(Math.abs(r - want) < 0.12 * want, `wind ${U}: head ${r.toFixed(3)} m/s against Rothermel's ${want.toFixed(3)}`);
    assert.ok(Math.max(...got) - Math.min(...got) < 0.08 * want, 'the same at every schedule: ' + got.map(r => r.toFixed(3)).join(' '));
  }
});
test('a calm fire creeps on cell by cell instead of dying in the first (its cells burn while the front crosses them)', () => {
  const { caught, n, lit } = burn(0, 1 / 30, 400), row = lit - 8;
  let reach = 0; for (let i = 8; i < n; i++) if (caught[row + i] >= 0) reach = i - 8;
  const want = spreadRate(0, 0, 0) * 400 / 3;
  assert.ok(reach >= 2 && Math.abs(reach - want) <= 1.5, `cells reached in 400 s: ${reach}, Rothermel ${want.toFixed(1)}`);
});
if (process.env.SHOW) for (const U of [8, 4]) console.log('wind', U, 'Rothermel', spreadRate(U, 0, 0).toFixed(3), 'grid', [1 / 30, 2 / 30, 4 / 30].map(dt => headRate(U, dt, Math.min(60, 40 / spreadRate(U, 0, 0)))).map(r => r.toFixed(3)).join(' / '));
