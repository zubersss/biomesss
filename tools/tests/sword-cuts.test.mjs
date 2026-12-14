// Cuts that land (H6): the blade is at full speed through the blow. The figure's swing table (gpu/figure.js) is played
// as the Sword plays it (game/sword.js: realm I's blows start at phase 0.5, the blow, and run on; realm II's strikes
// are wound up through an intent so phase 0.5 comes at the strike), and the blade tip's speed is read from figTip, the
// very sum the shader draws and the trail follows. Its peak must fall within one frame of the hit frame, and at the
// hit it must be at 80 % of its top speed or more. And the speeds a blade really reaches (H6b): a chop or a slash tops
// out at 30-45 m/s, a thrust at 10-15 m/s, and the top is no more than 3 times the mean over the frames played (the
// speed spread through the cut, not one spike at the blow).
// Run: node tools/tests/sword-cuts.test.mjs
import assert from 'node:assert/strict';
import { figTip, swingKey, WRIST_LAG } from '../../src/gpu/figure.js';
import { SWING_CHOP, SWING_SWEEP, SWING_THRUST } from '../../src/game/sword.js';

const dt = 1 / 30, clock = [0], tip = new Float32Array(3);
// the tip in the figure's own axes at phase q (stance 1: realm I, 2: realm II)
function at(kind, stance, q) {
  const fu = new Float32Array(24); fu[8] = 1; fu[9] = Math.min(1, Math.max(0, q)); fu[10] = kind; fu[11] = stance;
  assert.ok(figTip(fu, clock, tip, 1)); return [tip[0], tip[1], tip[2]];
}
// how fast the tip moves at phase q of a swing T s long (m/s)
function speed(kind, stance, q, T) {
  const e = 1e-3, a = at(kind, stance, q - e), b = at(kind, stance, q + e);
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (2 * e) / T;
}
const CUT = [30, 45], THRUST = [10, 15];
const CUTS = [
  ['realm I chop (a blow, from the hit on)', SWING_CHOP, 1, .4, .5, CUT], ['realm I side slash', SWING_SWEEP, 1, .45, .5, CUT], ['realm I thrust', SWING_THRUST, 1, .35, .5, THRUST],
  ['realm II chop (wound up through an intent)', SWING_CHOP, 2, .6, 0, CUT], ['realm II sweep', SWING_SWEEP, 2, .6, 0, CUT], ['realm II thrust', SWING_THRUST, 2, .6, 0, THRUST]];
const rows = [];
for (const [name, kind, stance, T, from, band] of CUTS) {
  // the frames as they are played: from `from`, one a frame, to the end; the hit is the frame nearest phase 0.5
  // (realm II's sword floats at the shoulder and flies into the hand over the first fifth and back out over the last
  // quarter, figTip's `hand`: the cut is read while it is in the hand, from the wind-up key, phase 0.2, to 0.75)
  const qs = []; for (let q = from; q <= 1 + 1e-9; q += dt / T) if (stance === 1 || (q >= .2 - 1e-9 && q <= .75)) qs.push(q);
  const v = qs.map(q => speed(kind, stance, q, T));
  const hit = qs.reduce((b, q, i) => Math.abs(q - .5) < Math.abs(qs[b] - .5) ? i : b, 0);
  const peak = v.indexOf(Math.max(...v)), mean = v.reduce((a, b) => a + b, 0) / v.length;
  rows.push(`${name.padEnd(44)} hit frame ${hit}, fastest frame ${peak}, tip ${v[hit].toFixed(1)} m/s at the hit (fastest ${v[peak].toFixed(1)}, mean ${mean.toFixed(1)}, ${(v[peak] / mean).toFixed(2)}x)`);
  if (process.argv.includes('--table')) continue;
  assert.ok(Math.abs(peak - hit) <= 1, name + ': the tip is fastest at frame ' + peak + ', the hit is frame ' + hit);
  assert.ok(v[hit] > .8 * v[peak], name + ': at the hit the blade is at ' + (v[hit] / v[peak] * 100).toFixed(0) + '% of its top speed');
  assert.ok(v[peak] >= band[0] && v[peak] <= band[1], name + ': tops out at ' + v[peak].toFixed(1) + ' m/s, not ' + band.join('-'));
  assert.ok(v[peak] <= 3 * mean, name + ': the top speed is ' + (v[peak] / mean).toFixed(2) + ' times the mean');
}
if (process.argv.includes('--table')) { console.log(rows.join('\n')); process.exit(0); }
// the wrist leads: through the blow the wrist's keys are read a little behind the arm's
assert.ok(WRIST_LAG > 0 && WRIST_LAG < .1);
// the keys pass the blow's key at speed (the old smoothstep stopped there): the arm's chop key changes through 0.5
assert.ok(Math.abs(swingKey(SWING_CHOP, 0, .51) - swingKey(SWING_CHOP, 0, .49)) > .05);
console.log(rows.join('\n'));
console.log('sword-cuts: all passed');
