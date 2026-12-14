// Round L3, wet and dry (game/wet.js): Penman's evaporation, the wet skin's drying at every schedule, the grip of wet
// ground for the player and for a skidding body. node --test tools/tests/wet.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { penman, netRadiation, esat, esatSlope, dryRate, footMu, boilStep, BOIL, PEN, GRIP } from '../../src/game/wet.js';
import { Player, WALK } from '../../src/game/player.js';
import { groundMu, LAND } from '../../src/game/folk.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
const mmh = E => E * 1000 * 3600;

test('Penman for open water: as worked by hand, in the range of measured summer evaporation', () => {
  near(esat(20), 2.3383, 1e-3, 'es(20 C), kPa (FAO 56 table: 2.338)');
  near(esatSlope(20), 0.1447, 1e-3, 'its slope, kPa/K (FAO 56: 0.145)');
  // 20 C, half-humid air, 3 m/s, 400 W/m2 net: E = (D Rn / lambda + gamma Ea) / (D + gamma)
  const es = esat(20), D = esatSlope(20), Ea = 0.26 * (1 + 0.54 * 3 * PEN.windAt2m) * es * 0.5 * 10 / 86400;
  near(penman(400, 20, 0.5, 3), (D * 400 / PEN.lambda + PEN.gamma * Ea) / (D + PEN.gamma) / 1000, 1e-15, 'Penman');
  // a summer noon (sun 53 degrees up, clear): some 0.5 to 1 mm an hour; a damp still night: nothing
  const noon = penman(netRadiation(0.8, 1), 20, 0.6, 3);
  assert.ok(mmh(noon) > 0.5 && mmh(noon) < 1.2, 'noon: ' + mmh(noon));
  assert.equal(penman(netRadiation(-0.3, 1), 10, 0.9, 0.5), 0, 'a damp still night');
  assert.ok(penman(300, 30, 0.2, 8) > penman(300, 30, 0.2, 1), 'windier, faster');
  assert.ok(penman(300, 20, 0.3, 3) > penman(300, 20, 0.9, 3), 'drier air, faster');
  assert.ok(penman(600, 20, 0.6, 3) > penman(200, 20, 0.6, 3), 'more sun, faster');
  for (const v of [NaN, Infinity, -Infinity]) assert.ok(Number.isFinite(penman(v, v, v, v)), 'never NaN');
});

test('the wet skin dries at the same rate at every schedule, in hours not minutes', () => {
  const E = penman(netRadiation(0.8, 1), 20, 0.6, 3);
  const dry = dt => { let w = 1; for (let t = 0; t < 3600; t += dt) w -= dt * dryRate(E, w); return w; };
  const left = [1 / 30, 2 / 30, 4 / 30].map(dry);
  for (const w of left) near(w, Math.exp(-E / PEN.film * 3600), 0.002, 'an hour of noon sun leaves');
  assert.ok(left[0] > 0.6 && left[0] < 0.85, 'still damp after an hour: ' + left[0]);
  // the old law: some four minutes to an e-fold at 20 C in a 3 m/s wind
  let w = 1; for (let t = 0; t < 600; t += 1 / 30) w -= w * (1 / 30) * (0.004 + 0.0006 * 20 + 0.0004 * 3); assert.ok(w < 0.01, 'was dry in ten minutes');
});

test('wet ground is slick: the player takes up speed and stops slower, the same at 20, 30 and 60 fps', () => {
  assert.equal(footMu(0), GRIP.dry); assert.equal(footMu(1), GRIP.wet);
  const still = { moveX: 0, moveY: 0, sprint: false, jumpPressed: false, jumpHeld: false, flyPressed: false, descend: false };
  const walk = { ...still, moveY: 0.55 };
  const ground = wet => ({ solid: 0, water: 0, ice: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, heightAt: () => 0, top: 1400, wet });
  const stop = (wet, fps) => { const p = new Player(); p.place(0, 0, 0); const a = ground(wet);
    for (let i = 0; i < fps * 2; i++) p.update(1 / fps, walk, 0, a);
    const z0 = p.z; for (let i = 0; i < fps * 3; i++) p.update(1 / fps, still, 0, a); return Math.abs(p.z - z0); };
  const dry = [20, 30, 60].map(f => stop(0, f)), soaked = [20, 30, 60].map(f => stop(1, f));
  // dry ground: exactly as before this round (no wetness given at all)
  for (const f of [20, 30, 60]) { const p = new Player(); p.place(0, 0, 0); const a = ground(undefined);
    for (let i = 0; i < f * 2; i++) p.update(1 / f, walk, 0, a); const z0 = p.z; for (let i = 0; i < f * 3; i++) p.update(1 / f, still, 0, a);
    near(Math.abs(p.z - z0), dry[[20, 30, 60].indexOf(f)], 1e-12, 'dry as before'); }
  // soaked: the grip's rate 0.35 / 0.9 of the dry, so the slide to a stop more than twice as long
  for (let i = 0; i < 3; i++) assert.ok(soaked[i] > 2 * dry[i], `stopping on soaked ground: ${soaked[i]} against ${dry[i]}`);
  // (within a quarter: the dry stop itself, as the player has always stopped, runs 0.13 to 0.16 m from 20 to 60 fps)
  for (const r of [dry, soaked]) assert.ok(Math.max(...r) - Math.min(...r) < 0.25 * Math.max(...r), 'about the same at every frame rate: ' + r.map(x => x.toFixed(3)).join(' '));
});

test('a skidding body goes further on soaked ground', () => {
  near(groundMu(0, 0, 0, 0, 0), LAND.mu, 1e-12, 'dry: as always');
  near(groundMu(0, 0, 0, 0, 1), 0.35, 1e-12, 'soaked');
  assert.equal(groundMu(0.1, 0, 0, 0, 1), LAND.ice, 'ice is ice, wet or not');
});

test('a fire\'s heat boils the wet off, paid for, in minutes, the same at every schedule', () => {
  near(BOIL, 1000 * 2.45e6 / 160, 1e-6, 'K of the skin per m of water');
  // a soaked skin under a grass fire's 220 K/s of heat (35 kW/m2), the sun's warmth 20 C: as GROUND steps it
  const run = dt => { let T = 20, wet = 1, t = 0, Tmax = 20;
    while (wet > 0.01 && t < 1000) { T += 220 * dt; const w = boilStep(wet, T - 20, dt); T -= w * BOIL; wet -= w / PEN.film; t += dt; Tmax = Math.max(Tmax, T); }
    return { t, Tmax }; };
  const r = [1 / 30, 2 / 30, 4 / 30].map(run);
  // heat in over rho_w lambda: 2.5 mm x 2.45e9 J/m3 / 35.2 kW/m2 = 174 s
  for (const x of r) { near(x.t, 0.99 * PEN.film * BOIL / 220, 5, 'dried in'); assert.ok(x.Tmax < 20 + 220 * 0.4 + 30, 'held cool while it dries: ' + x.Tmax); }
  assert.equal(boilStep(1, 0, 1 / 30), 0, 'no heat beyond the sun, no boiling');
  assert.ok(boilStep(0.001, 1e6, 1) <= 0.001 * PEN.film + 1e-15, 'never more than the water there');
});
