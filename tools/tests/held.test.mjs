// Hands that hold the power (H7): what the hands are drawn holding (game/held.js) stays 2-6 cm from the palm's skin on
// every frame of the hold once the arm is up, every aim:
//   the fireball: the real Powers and TravellerMotion run together as main.js runs them (Powers.castHand is the
//     palm a frame on, and the held ball goes onto the palm as drawn: Powers.holdOnHand), the ball drawn HELD.fireball.r in the claw, its surface from the lead palm as drawn;
//   the ball of water the Gather holds: the sphere drawn between the palms (its centre half way), from each palm;
//   ball lightning: the orb's light over the lead palm (the hand light's place, u[12..] / u[16..]), from that palm;
//   Gravity's gather: the fists over the hand light (its press ring), from each palm.
// Run: node tools/tests/held.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Powers, FIRE, FIREBALL } from '../../src/game/powers.js';
import { TravellerMotion, TRAVELLER_FLOATS } from '../../src/game/traveller.js';
import { HELD, between } from '../../src/game/held.js';

const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const LO = .02, HI = .06, rows = [];
const AIMS = [[0, 0, -12], [-10, 0, -1], [10, 0, -1], [2, 0, 12]];
const dist = (a, i, b, j = 0) => Math.hypot(a[i] - b[j], a[i + 1] - b[j + 1], a[i + 2] - b[j + 2]);
function check(name, lo, hi) {
  rows.push(name.padEnd(34) + ' ' + (lo * 100).toFixed(1) + ' - ' + (hi * 100).toFixed(1) + ' cm');
  assert.ok(lo >= LO && hi <= HI, name + ': ' + (lo * 100).toFixed(1) + ' - ' + (hi * 100).toFixed(1) + ' cm from the palm');
}
// the traveller alone, holding `kind` (ability, ball) at an aim: f(motion, u) on every frame from the 25th
function hold(kind, ability, ball, aim, f) {
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 }, u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  const w = { castKind: kind, castAbility: ability, castTap: -1, castCharge: .8, castLetGo: -1, castBall: ball, castAim: new Float64Array(aim) };
  for (let i = 0; i < 60; i++) { m.step(1 / 30, pl, fu, w, { yaw: 0, pitch: 0 }, u); if (i >= 25) f(m, u); }
}
for (const aim of AIMS) {
  let lo = 9, hi = 0;
  hold(3, '', true, aim, m => { const c = between(m.palms); for (const s of [0, 1]) { const d = dist(m.palms, 3 * s, c) - HELD.water.r; lo = Math.min(lo, d); hi = Math.max(hi, d); } });
  check('water ball between the palms, aim ' + aim.join(','), lo, hi);
  lo = 9; hi = 0;
  hold(5, 'orb', false, aim, (m, u) => { const L = m.cast.lead, d = dist(u, 12 + 4 * L, m.palms, 3 * L) - HELD.orb.r; lo = Math.min(lo, d); hi = Math.max(hi, d); });
  check('orb over the palm, aim ' + aim.join(','), lo, hi);
  lo = 9; hi = 0;
  hold(3, '', false, aim, (m, u) => { for (const s of [0, 1]) { const d = dist(u, 12 + 4 * s, m.palms, 3 * s); lo = Math.min(lo, d); hi = Math.max(hi, d); } });
  check('gravity fists over the press ring, aim ' + aim.join(','), lo, hi);
}
// the fireball, held through a send (the pad held, then slid: it is in the hand until let go)
{
  const P = new Powers(new Float32Array(96));
  const player = { x: 500, y: 3, z: 500, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0, inWater: 0 };
  const aim = { x: 503, y: 3, z: 476, hit: true };
  const input = { sel: FIRE, area: 0.2, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
  const M = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096), u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  const world = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1 }, hands = new Float32Array(6), ahead = new Float32Array(6), normals = new Float32Array(6);
  let lo = 9, hi = 0, seen = 0;
  const step = () => {
    P.update(1 / 30, input, player, aim, 0, 3072); input.cast.pressed = input.cast.released = false;
    Object.assign(world, { castKind: P.active, castTap: P.tapped, castCharge: P.charge, castAbility: P.ability, castForm: P.form, castSent: P.sent,
      castLetGo: P.letGo, castLetGoAbility: P.letGoAbility, castLetGoTap: P.letGoTap, castAim: P.aimAt, castDir: P.aimDir });
    M.step(1 / 30, player, fu, world, { yaw: 0, pitch: 0 }, u);
    M.handsInWorld(player, hands); M.handsInWorld(player, ahead, M.ahead); M.handsInWorld(player, normals, M.palmN, true);
    const c = M.cast, on = c.kind >= 0;
    P.castHand = on ? ahead.subarray(3 * c.lead, 3 * c.lead + 3) : null; P.castPalm = on ? normals.subarray(3 * c.lead, 3 * c.lead + 3) : null; P.castW = on ? c.arm[c.lead].w : 0;
    if (on) P.holdOnHand(hands[3 * c.lead], hands[3 * c.lead + 1], hands[3 * c.lead + 2], normals.subarray(3 * c.lead, 3 * c.lead + 3));   // (as gpu/traveller.js does)
    const ball = P.balls.find(b => b.inHand);
    if (ball && ball.handDrawn && P.castW > .6) {
      const d = Math.hypot(ball.x - hands[3 * c.lead], ball.y - hands[3 * c.lead + 1], ball.z - hands[3 * c.lead + 2]) - FIREBALL.small;
      lo = Math.min(lo, d); hi = Math.max(hi, d); seen++;
    }
  };
  for (let i = 0; i < 30; i++) step();
  const c = input.cast; c.down = true; c.pressed = true;
  for (let i = 0; i < 17; i++) { c.heldMs = i * 33.3; step(); }
  c.hasDir = true; c.dy = 1; c.mag = c.peak = .6;
  for (let i = 0; i < 30; i++) { c.heldMs += 33.3; step(); }
  assert.ok(seen > 10, 'the fireball was held in the hand (' + seen + ' frames)');
  assert.equal(FIREBALL.small, HELD.fireball.r);
  check('fireball in the claw (' + seen + ' frames)', lo, hi);
}
console.log(rows.join('\n'));
console.log('held: all passed (every surface held 2-6 cm from the palm)');
