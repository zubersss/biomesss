// A fireball bursts on what it flies into (game/powers.js _ballHits): a tree's crown or trunk (game/trunks.js) and a
// person or an animal (bodyOnWay, over the folk the game hands the powers), there in the air, by the existing burst.
// Until then it flew through crowns and people alike and burst only on the ground, water, a whirl or the hole, so
// the treetop it was thrown at never caught and the ground behind a villager burned instead. The tree it was thrown
// from under is let be, and a ball in flight moves with the window. node --test tools/tests/fireball-hits.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { Powers, bodyOnWay } from '../../src/game/powers.js';
import { Trunks, TREES } from '../../src/game/trunks.js';
import { mapOf } from './trees-map.mjs';

const player = { x: 500, y: 0, z: 500, inWater: 0 };
const VILLAGER = { h: 1.7 }, RABBIT = { h: 0.35 };
// a fireball of `area` thrown from the player's hand toward (tx, tz) on the ground (ty in the air, aimed at the sky),
// flown until it bursts (on the ground: as its underside touches it, a metre or two short of the aim); trees: a list for the map, or none; bodies: folk, or none
function throwAt(tx, tz, { trees = null, bodies = null, ty, lx, lz, area = 20 } = {}) {
  const P = new Powers(new Float32Array(96)), map = mapOf(trees || []);
  P.setMap(map);
  if (trees) { P.trunks = new Trunks(); P.trunks.setMap(map); }
  P.bodies = bodies;
  const bl = P._newBall(player, area); P._inHand(bl, player, 0, -1);
  if (ty !== undefined) P._sky = true;
  P._loose(bl, tx, tz, ty ?? 0, false, 0, 0, 0);
  if (lx !== undefined) { bl.lx = lx; bl.lz = lz; }
  const path = [];
  for (let i = 0; i < 400 && P.balls.length; i++) { P._balls(1 / 30); if (P.balls.length) path.push([bl.x, bl.y, bl.z]); }
  return { P, b: P.lastBurst, bl, path };
}

test('thrown through a tree\'s crown: it bursts in the crown, not on the ground beyond', () => {
  const free = throwAt(500, 440);
  assert.ok(free.b && free.b.hit === '' && Math.abs(free.b.z - 440) < 3 && free.b.y < 2, 'open ground: on the ground at the aim ' + JSON.stringify(free.b));
  // a broadleaf 30 m out on the way (size 1, own 0: 0.84 as tall as drawn at size 1)
  const t = TREES.broadleaf, hv = 0.84, { b } = throwAt(500, 440, { trees: [{ name: 'broadleaf', x: 500, z: 470 }] });
  assert.ok(b && b.hit === 'tree', 'met the tree: ' + JSON.stringify(b));
  assert.ok(Math.abs(b.z - 470) < t.cr / Math.sqrt(hv) + 1 && Math.abs(b.x - 500) < 0.01, 'in the crown: ' + JSON.stringify(b));
  assert.ok(b.y > t.lo * hv - 1.5 && b.y < t.hi * hv, 'at the crown\'s height: ' + b.y.toFixed(2));
});

test('thrown low past a trunk: it bursts at the trunk', () => {
  // a kapok 15 m out on a 30 m throw: the ball goes by about 3.5 m up, under its crown (19 m up)
  const { b } = throwAt(500, 470, { trees: [{ name: 'kapok', x: 500, z: 485 }] });
  assert.ok(b && b.hit === 'tree' && Math.abs(b.z - 485) < 2.2 && b.y > 1 && b.y < 8, JSON.stringify(b));
});

test('a cut tree (size 0) is not there to meet', () => {
  const trees = [{ name: 'broadleaf', x: 500, z: 470, size: 0 }];
  const { b } = throwAt(500, 440, { trees });
  assert.ok(b && b.hit === '' && Math.abs(b.z - 440) < 3, JSON.stringify(b));
});

test('thrown through a villager: it bursts on them, not on the ground behind', () => {
  const man = { kind: 0, K: VILLAGER, scale: 0.95, x: 500, y: 0, z: 483 };
  const free = throwAt(500, 480);
  assert.ok(free.b.hit === '' && Math.abs(free.b.z - 480) < 3, 'no one there: at the aim ' + JSON.stringify(free.b));
  const { b } = throwAt(500, 480, { bodies: [man] });
  assert.ok(b && b.hit === 'body' && Math.hypot(b.x - man.x, b.z - man.z) < 1.5 && b.y < 2.5, 'on the villager: ' + JSON.stringify(b));
  // one gone, or hiding in a house, is not there
  const { b: b2 } = throwAt(500, 480, { bodies: [{ ...man, gone: true }, { ...man, hidden: true }] });
  assert.ok(b2.hit === '', JSON.stringify(b2));
});

test('a rabbit under the arc is flown over; bodies off the way are left alone', () => {
  // 10 m out on a 30 m throw the ball is about 3.4 m up: a rabbit there is under it
  const rabbit = { kind: 16, K: RABBIT, scale: 1, x: 500, y: 0, z: 490 }, aside = { kind: 0, K: VILLAGER, scale: 1, x: 506, y: 0, z: 483 };
  const { b } = throwAt(500, 470, { bodies: [rabbit, aside] });
  assert.ok(b.hit === '' && Math.abs(b.z - 470) < 3, JSON.stringify(b));
  // (bodyOnWay itself: the first along the way, and which)
  const out = { i: -1 }, list = [{ kind: 0, K: VILLAGER, scale: 1, x: 10, y: 0, z: 0 }, { kind: 0, K: VILLAGER, scale: 1, x: 4, y: 0, z: 0.2 }];
  const u = bodyOnWay(list, 0, 1, 0, 20, 1, 0, 0.4, out);
  assert.ok(out.i === 1 && Math.abs(u * 20 - 4) < 1, `${u} ${out.i}`);
  assert.equal(bodyOnWay(list, 0, 5, 0, 20, 5, 0, 0.4, out), -1, 'over their heads');
});

test('the tree the ball was thrown from under is let be', () => {
  // the player under a broadleaf's crown (its trunk 1 m away), throwing up into the sky over it: as it climbs it
  // passes through that crown; another tree's crown in its way it still meets
  const trees = [{ name: 'broadleaf', x: 501, z: 500 }];
  const own = throwAt(503, 494, { trees, ty: 40 });
  assert.ok(own.path.some(([x, y, z]) => Math.hypot(x - 501, z - 500) < 3 && y > 7 && y < 11), 'it went up through the crown');
  assert.ok(!own.b || own.b.hit !== 'tree', 'not burst in its own tree: ' + JSON.stringify(own.b));
  const other = throwAt(503, 494, { trees, ty: 40, lx: 520, lz: 520 });
  assert.ok(other.b && other.b.hit === 'tree', 'as thrown from elsewhere it meets it: ' + JSON.stringify(other.b));
});

test('a fireball in flight moves with the window', () => {
  const P = new Powers(new Float32Array(96)); P.setMap(mapOf([]));
  const bl = P._newBall(player, 20); P._inHand(bl, player, 0, -1); P._loose(bl, 500, 400, 0, false, 0, 0, 0);
  for (let i = 0; i < 10; i++) P._balls(1 / 30);
  const x = bl.x, lx = bl.lx;
  P.shift(384, 0);
  assert.ok(Math.abs(bl.x - (x - 384)) < 1e-9 && Math.abs(bl.lx - (lx - 384)) < 1e-9, `${bl.x} ${bl.lx}`);
});

test('a fireball across crowns an earlier one burnt flies through them (they were met in the air, invisible)', () => {
  // (review of round 3: a burnt tree's crown is gone as drawn; the trunks knew nothing of it, and every fireball
  // thrown over a wood it had burnt burst in mid-air on crowns no longer there)
  const map = mapOf([{ name: 'broadleaf', x: 500, z: 470 }]), P = new Powers(new Float32Array(96));
  P.setMap(map); P.trunks = new Trunks(); P.trunks.setMap(map);
  // (main.js steps the trunks each frame after the powers)
  const frame = () => { P._balls(1 / 30); P.trunks.step(1 / 30, P); };
  const fly = () => { const bl = P._newBall(player, 20); P._inHand(bl, player, 0, -1); P._loose(bl, 500, 440, 0, false, 0, 0, 0); for (let i = 0; i < 400 && P.balls.length; i++) frame(); return P.lastBurst; };
  const a = fly();
  assert.ok(a && a.hit === 'tree', 'the first bursts in the crown: ' + JSON.stringify(a));
  for (let i = 0; i < 90; i++) frame();       // (its patch burns out, FIREBALL.burn s, and the crown with it)
  const b = fly();
  assert.ok(b && b.hit === '' && Math.abs(b.z - 440) < 3, 'the second flies on to the ground at its aim: ' + JSON.stringify(b));
  // a fireball that bursts on water burns nothing
  const W = new Trunks(); W.setMap(map); const Q = new Powers(new Float32Array(96)); Q.setMap(map); Q.trunks = W; Q.waterAt = () => 1;
  const bl = Q._newBall(player, 20); Q._inHand(bl, player, 0, -1); Q._loose(bl, 500, 440, 0, false, 0, 0, 0);
  for (let i = 0; i < 400 && Q.balls.length; i++) { Q._balls(1 / 30); W.step(1 / 30, Q); }
  for (let i = 0; i < 90; i++) W.step(1 / 30, Q);
  assert.ok(W.wayHit(500, 8.5, 450, 500, 8.5, 490, 1) >= 0, 'the crown is still there');
});
