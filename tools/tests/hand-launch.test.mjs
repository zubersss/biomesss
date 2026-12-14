// What a power makes leaves the casting hand (H4): the real Powers and the real TravellerMotion run together frame by
// frame as the game runs them (main.js: the traveller's palm of the frame before is Powers.castHand), and on the frame
// each power and each ability is let go, what leaves (Powers.launch: the fireball's start, the stream's root) is
// within 10 cm of that palm. Without the traveller (castHand null) the old anchors stay.
// The fireball that left also starts there (the ball's own place is checked against the palm as drawn).
// Run: node tools/tests/hand-launch.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Powers, ABILITIES, SEND_MS, SWORD, FIRE, FIREBALL } from '../../src/game/powers.js';
import { Trunks } from '../../src/game/trunks.js';
import { mapOf } from './trees-map.mjs';
import { TravellerMotion, TRAVELLER_FLOATS } from '../../src/game/traveller.js';

const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const brushes = new Float32Array(96), P = new Powers(brushes);
const player = { x: 500, y: 3, z: 500, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0, inWater: 0 };
const aim = { x: 503, y: 3, z: 476, hit: true };
const input = { sel: 0, area: 0.2, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
let guess = 0, balls = 0, drawn = null, M, world, u, fu, ahead = new Float32Array(6), hands = new Float32Array(6), normals = new Float32Array(6), worst = 0;
const rows = [];
function fresh(withHero) {
  P.reset(); brushes.fill(0);
  M = withHero ? new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096) : null;
  world = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1 }; u = new Float32Array(TRAVELLER_FLOATS); fu = new Float32Array(24);
  P.castHand = P.castPalm = null;
}
// one frame as main.js runs it: the powers with the palm of the frame before, then the traveller
function step(label) {
  P.update(1 / 30, input, player, aim, 0, 3072);
  input.cast.pressed = input.cast.released = false;
  Object.assign(world, { castKind: P.active, castTap: P.tapped, castCharge: P.charge, castAbility: P.ability, castForm: P.form, castSent: P.sent,
    castLetGo: P.letGo, castLetGoAbility: P.letGoAbility, castLetGoTap: P.letGoTap, castAim: P.aimAt, castDir: P.aimDir, castStrike: P.thunder.length > 0 });
  const from = P.castHand ? [...P.castHand] : null;
  if (M) {
    M.step(1 / 30, player, fu, world, { yaw: 0, pitch: 0 }, u);
    M.handsInWorld(player, hands); M.handsInWorld(player, ahead, M.ahead); M.handsInWorld(player, normals, M.palmN, true);
    const c = M.cast, on = c.kind >= 0;
    if (on) P.fromHand(hands[3 * c.lead], hands[3 * c.lead + 1], hands[3 * c.lead + 2]);
    P.castHand = on ? ahead.subarray(3 * c.lead, 3 * c.lead + 3) : null; drawn = on ? hands.subarray(3 * c.lead, 3 * c.lead + 3) : null; P.castPalm = on ? normals.subarray(3 * c.lead, 3 * c.lead + 3) : null;
  }
  const launched = P.launch[3] ? [...P.launch.slice(0, 3)] : null;
  if (launched && label) {
    assert.ok(from, label + ': the casting hand is known on the release frame');
    // against the palm Powers was given (the frame before) and the palm as drawn this frame
    const now = drawn || from;
    const d = Math.hypot(launched[0] - from[0], launched[1] - from[1], launched[2] - from[2]);   // (the estimate Powers had)
    const e = Math.hypot(launched[0] - now[0], launched[1] - now[1], launched[2] - now[2]);
    worst = Math.max(worst, e); guess = Math.max(guess, d); rows.push(label + ' ' + (d * 100).toFixed(1) + ' cm, drawn ' + (e * 100).toFixed(1) + ' cm');
    assert.ok(e < .10, label + ': left ' + d.toFixed(3) + ' / ' + e.toFixed(3) + ' m from the palm');
    const bl = P._loosed;
    if (bl) {
      // (it grows out of the hand: drawn FIREBALL.small across at first, its edge within 10 cm of the palm)
      const b = Math.hypot(bl.sx - now[0], bl.sy - now[1], bl.sz - now[2]) - FIREBALL.small;
      rows[rows.length - 1] += ', the ball\'s edge ' + (b * 100).toFixed(1) + ' cm';
      worst = Math.max(worst, b); balls++;
      assert.ok(b < .10, label + ': the fireball starts ' + b.toFixed(3) + ' m from the palm');
      assert.ok(bl.grown !== undefined && bl.r >= FIREBALL.size[0], label + ': grown from the hand, its own size for what it hits');
    }
    return true;
  }
  return false;
}
function cast(sel, sub, label) {
  const on = sub ? ABILITIES[sel][sub].on : '', c = input.cast;
  input.sel = sel; input.area = on === 'small' ? 0 : 0.2;
  let seen = false;
  const go = (n, fn) => { for (let i = 0; i < n; i++) { fn?.(i); seen = step(label) || seen; } };
  if (on === 'double') { c.down = true; c.pressed = true; c.heldMs = 0; go(1); c.heldMs = 120; c.down = false; c.released = true; go(1); }
  c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; c.dx = c.dy = 0; c.mag = c.peak = 0;
  go(on === 'send' ? 17 : 24, i => { c.heldMs = i * 33.3; });
  if (on === 'send') { c.hasDir = true; c.dy = 1; c.mag = c.peak = .6; go(6, () => { c.heldMs += 33.3; }); }
  c.down = false; c.released = true; go(1); c.hasDir = false;
  go(40);
  assert.ok(seen, label + ': something was let go');
}
fresh(true);
for (let i = 0; i < 30; i++) step();
for (let sel = 0; sel < ABILITIES.length; sel++) {
  if (sel === SWORD) continue;
  for (let sub = 0; sub < ABILITIES[sel].length; sub++) cast(sel, sub, ABILITIES[sel][sub].name);
}
// the fireball's flight starts at the palm and still goes where it was thrown
assert.ok(balls >= 1, 'a fireball was thrown from the hand');
// without the traveller the fireball keeps its old anchor: a step ahead of the player, FIREBALL.hand up
fresh(false);
for (let i = 0; i < 5; i++) step();
input.sel = FIRE; input.area = .2; const c = input.cast;
c.down = true; c.pressed = true; c.heldMs = 0; for (let i = 0; i < 17; i++) { c.heldMs = i * 33.3; step(); }
c.hasDir = true; c.dy = 1; c.mag = .6; for (let i = 0; i < 4; i++) { c.heldMs += 33.3; step(); }
const ball = P.balls.find(b => b.inHand);
assert.ok(ball && Math.abs(ball.y - (player.y + FIREBALL.hand)) < 1e-6 && Math.abs(Math.hypot(ball.x - player.x, ball.z - player.z) - .9) < 1e-6, 'old anchor');
// thrown from under a tree, a hand inside its crown and a trunk at the elbow: the ball does not burst on the tree it
// was thrown from under nor on the ground at the hand; it still flies to the aim (the launch moved, the play did not)
for (const trees of [[{ name: 'broadleaf', x: 500.3, z: 499.6 }], [{ name: 'kapok', x: 500.9, z: 500 }]]) {
  const Q = new Powers(new Float32Array(96)), map = mapOf(trees), pl = { x: 500, y: 0, z: 500, inWater: 0 };
  Q.setMap(map); Q.trunks = new Trunks(); Q.trunks.setMap(map);
  Q.castHand = new Float64Array([500.28, 1.32, 499.7]); Q.castPalm = new Float64Array([0, .45, -1]);
  const ball = Q._newBall(pl, 20); Q._inHand(ball, pl, 0, -1); Q._loose(ball, 500, 440, 0, false, 0, 0, 0);
  if (ball.pend) Q._loose(ball, ...ball.pend.a);      // (it waits HELD.launch.lag for the hand's peak: let it go now)
  let frames = 0; for (; frames < 400 && Q.balls.length; frames++) Q._balls(1 / 30);
  const b = Q.lastBurst;
  assert.ok(b && b.hit === '' && Math.abs(b.z - 440) < 3 && frames > 10, 'thrown from under a ' + trees[0].name + ': ' + JSON.stringify(b) + ' after ' + frames + ' frames');
}
console.log(rows.join('\n'));
console.log('hand-launch: all passed (' + rows.length + ' releases, the farthest ' + (worst * 100).toFixed(1) + ' cm from the palm as drawn; the frame-ahead palm Powers aims from was off by ' + (guess * 100).toFixed(1) + ' cm at most)');
