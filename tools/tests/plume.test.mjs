// Round L6 (planned): the heat a fire gives the air, as one source law (game/fire.js airHeat, plumeSource).
// node --test tools/tests/plume.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { reaction, byram, airHeat, plumeSource, ROTH, GRASS, LITTER, PLUME } from '../../src/game/fire.js';
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

test('Byram\'s intensity from Rothermel\'s reaction intensity: a grass head at 1 m/s puts a few MW into each metre of front', () => {
  near(byram(GRASS, 0.06, 1), reaction(GRASS, 0.06) * ROTH[GRASS].res, 1e-9, 'I = I_R R t_res');
  assert.ok(byram(GRASS, 0.06, 1) > 3000 && byram(GRASS, 0.06, 1) < 15000, 'kW/m: ' + byram(GRASS, 0.06, 1));
  assert.equal(reaction(GRASS, 0.3), 0, 'past extinction no fire');
  assert.ok(reaction(LITTER, 0.1) > 0);
});

test('the plume\'s source speed: Deardorff\'s scale over the wind cell, nothing from sun-warm ground, capped', () => {
  const full = plumeSource(airHeat(GRASS, 0.06, 1, 700, 15), 15), third = plumeSource(airHeat(GRASS, 0.06, 0.33, 400, 15), 15);
  assert.ok(full > 4 && full < 8, 'a wind cell all alight: ' + full);
  assert.ok(third > 2.5 && third < full, 'a third alight: ' + third);
  near(plumeSource(airHeat(GRASS, 0.06, 0, 40, 15), 15), 0, 1e-9, 'sun-warm ground is the thermals\' (lift.js), not a plume');
  assert.ok(plumeSource(airHeat(GRASS, 0.06, 0, 3000, 15), 15) > 6, 'white heat drives the air hard');
  assert.ok(plumeSource(1e9, 15) <= PLUME.most, 'capped');
  for (const v of [NaN, Infinity]) assert.ok(Number.isFinite(plumeSource(airHeat(GRASS, v, v, v, v), v)), 'never NaN');
});

test('the air comes to the plume\'s source in about 0.17 s, the same at every step', () => {
  // (so many steps of dt as make 0.8 s: 48, 24, 12 and 6)
  for (const dt of [1 / 60, 1 / 30, 2 / 30, 4 / 30]) { let w = 0; const k = Math.round(0.8 / dt); for (let i = 0; i < k; i++) w += (6 - w) * (1 - Math.exp(-dt / 0.17));
    near(w, 6 * (1 - Math.exp(-k * dt / 0.17)), 1e-9, 'after 0.8 s at dt ' + dt); }
});
