// The powers' new things (batch 2, notes/powers-new.md), without the game: thumbs in, brushes out.
// Run: node tools/tests/powers2.test.mjs
import { Powers, radiusOf, areaFor, NAMES, NEWS, OVER, WIND, FIRE, WATER, GRAVITY, ICE, LIGHTNING, MIST, BLOOM, TIME, SPACE, SWORD } from '../../src/game/powers.js';
const brushes = new Float32Array(96), P = new Powers(brushes);
const player = { x: 500, y: 3, z: 500, inWater: 0 }, aim = { x: 500, y: 3, z: 470, hit: true }, yaw = 0;       // looking north (-z)
const input = { sel: 0, area: 0.2, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const SIZE = 3072;
const B = k => ({ x: +brushes[k * 12].toFixed(1), z: +brushes[k * 12 + 1].toFixed(1), r: +brushes[k * 12 + 2].toFixed(1), kind: brushes[k * 12 + 3], dx: +brushes[k * 12 + 4].toFixed(2), dz: +brushes[k * 12 + 5].toFixed(2), s: +brushes[k * 12 + 6].toFixed(3), mode: brushes[k * 12 + 7], last: +brushes[k * 12 + 11].toFixed(2) });
const pulses = () => [1, 2, 3, 4, 5, 6, 7].map(B).filter(b => b.kind && b.s > 0);
let ok = true, hint = '';
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;
const step = () => { hint = P.update(1 / 30, input, player, aim, yaw, SIZE) || ''; input.cast.pressed = false; input.cast.released = false; return hint; };
const idle = n => { for (let i = 0; i < n; i++) step(); };
// the thumb comes down (not slid), stays `ms`, and is still down afterwards
function press(sel, area, ms) {
  input.sel = sel; input.area = area; const c = input.cast;
  c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; c.dx = 0; c.dy = 0; c.mag = c.peak = 0;
  for (let t = 0; t <= ms; t += 33.3) { c.heldMs = t; step(); }
}
// it stays down `ms` more, slid (dx right, dy up; how far 0..1) or not (dir null)
function keep(ms, dir, mag = 1) {
  const c = input.cast, t0 = c.heldMs; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0; c.mag = dir ? mag : 0; c.peak = Math.max(c.peak, c.mag);
  for (let t = 33.3; t <= ms; t += 33.3) { c.heldMs = t0 + t; step(); }
}
function letGo() { const c = input.cast; c.down = false; c.released = true; step(); c.hasDir = false; }
function tap(sel, area = 0.2) { input.sel = sel; input.area = area; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; step(); c.heldMs = 120; c.down = false; c.released = true; step(); }
const fresh = () => { P.reset(); brushes.fill(0); player.x = 500; player.z = 500; aim.x = 500; aim.z = 470; idle(2); };

// ---- the slot rule (Powers._pulse): seven slots; a tap or a ring always gets one; lasting things hold four at most
{ fresh();
  const tapP = (t, x) => P._pulse(t, x, 100, 5, 15, 0, 0, 0.5, 0, 0, 0);
  const lingerP = (t, x) => P._pulse(t, x, 100, 10, 1, 1, 0, 20, 0, 0, 0.7, undefined, undefined, 0, false, false, true);
  const xs = () => P.pulses.filter(p => p.t > 0).map(p => p.args[0]).sort((a, b) => a - b);
  for (let k = 0; k < 4; k++) lingerP(8, 10 + k);
  for (let k = 0; k < 3; k++) tapP(3, 20 + k);
  check('seven wants (four that linger, three taps): every one has its slot', xs().join() === '10,11,12,13,20,21,22', xs());
  tapP(3, 30);
  check('an eighth, a tap, with no tap near its end: the oldest lingering thing gives way to it', xs().join() === '11,12,13,20,21,22,30', xs());
  P.pulses.find(p => p.args[0] === 21).t = 0.3; tapP(3, 31);
  check('... but a tap in its last half second gives way first', xs().join() === '11,12,13,20,22,30,31', xs());
  fresh();
  for (let k = 0; k < 4; k++) lingerP(8, 10 + k);
  lingerP(8, 14);
  check('a fifth lingering thing: the oldest gives way, and three slots stay free for taps', xs().join() === '11,12,13,14' && P.pulses.filter(p => p.t <= 0).length === 3, xs());
  fresh();
  const gust = k => P._pulse(1e6, 50 + k, 100, 30, 1, 1, 0, 9, 0.25, 0, 0.3, undefined, undefined, 0, true, true);
  for (let k = 0; k < 3; k++) gust(k);
  lingerP(8, 10); lingerP(8, 11);
  check('three storms\' gusts and two lingering things: the gusts stay, the older lingering one gave way', xs().join() === '11,50,51,52', xs());
  for (let k = 0; k < 4; k++) tapP(3, 20 + k);
  check('... and four taps still all get a slot (the last takes the lingering one\'s)', xs().join() === '20,21,22,23,50,51,52', xs());
  check('a storm\'s gusts took the last slots, a tap the first free one', P.pulses[6].args[0] === 50 && P.pulses[5].args[0] === 51, P.pulses.map(p => p.args[0]));
  fresh(); }

console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
