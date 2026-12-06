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

// ---- WIND: the tornado (a whirl held past full), and sending it (rule 2)
{ fresh(); const R = radiusOf(0.2, WIND);
  press(WIND, 0.2, 2600);
  check('wind held still to the full: a whirl, as ever', hint === 'Whirl' && B(0).kind === 1 && B(0).mode === 1 && near(B(0).s, 50.5, 1) && near(B(0).r, R, 0.6) && P.over < 0.1, { hint, b: B(0), over: P.over });
  keep(4300);
  check('... held on four seconds more: a tornado, 70 m/s, 1.6 times as wide (and so as tall), the mark grown with it', hint === 'Tornado: full' && near(B(0).s, 70, 0.5) && near(B(0).r, 1.6 * R, 0.2) && P.over === 1 && near(P.reticle.r, 1.6 * R, 0.2) && P.found.has('tornado'), { hint, b: B(0), over: P.over, ret: P.reticle.r });
  keep(400, [1, 0], 1);
  { const t = pulses().find(b => b.kind === 1 && b.mode === 1);
    check('... then slid east: sent. The held brush is empty, the tornado is a thing of its own, as it was built', hint === 'Tornado: sent' && P.sent && B(0).s === 0 && t && near(t.s, 70, 1) && near(t.r, 1.6 * R, 0.2) && P.charge > 0.95, { hint, b0: B(0), t });
    const x0 = t.x; keep(1000, [1, 0], 1); const t1 = pulses().find(b => b.kind === 1 && b.mode === 1);
    check('... it walks east at about 14 m/s', t1 && t1.x - x0 > 10 && t1.x - x0 < 18, { x0, t1 });
    const z0 = t1.z; keep(1000, [0, 1], 0); const t2 = pulses().find(b => b.kind === 1 && b.mode === 1);
    check('... the thumb turned up, barely slid: it turns north and slows to about 5 m/s', t2 && z0 - t2.z > 2.5 && z0 - t2.z < 8.5 && Math.abs(t2.x - t1.x) < 3.5, { t1, t2 }); }
  letGo();
  check('... the thumb lifted: no second wind is left behind, the tornado walks on', pulses().filter(b => b.kind === 1).length === 1 && P.active === -1 && P.over === 0 && !P.sent, pulses());
  idle(30 * 7);
  check('... still walking seven seconds later', pulses().some(b => b.kind === 1 && b.mode === 1 && b.s > 60), pulses());
  idle(30 * 4);
  check('... and gone twelve seconds after it was sent', !pulses().some(b => b.kind === 1), pulses());
  check('the powers watch where the walking whirl stands (for what it stands on) only while there is one', P.watch.on === false, P.watch);
  fresh(); press(WIND, 0.2, 600); keep(1500, [1, 0], 1);
  check('wind slid at once: a stream east, as ever (nothing sent)', hint === 'Wind' && B(0).kind === 1 && B(0).mode === 0 && B(0).dx > 0.99 && !P.sent && pulses().length === 0, { hint, b: B(0), p: pulses() });
  letGo(); idle(300);
  fresh(); press(WIND, 0.2, 2600); keep(300); keep(600, [1, 0], 1);
  check('wind held to the full but hardly past it, then slid: a stream too', hint === 'Wind' && !P.sent && P.over === 0, { hint, over: P.over });
  letGo(); idle(300);
  fresh(); press(WIND, 1.0, 2600); keep(5000);
  check('a whirl over the whole map never becomes a tornado (it is a storm already)', hint === 'Whirl' && P.over === 0 && near(B(0).s, 50, 0.5), { hint, b: B(0) });
  letGo(); idle(300);
  fresh(); press(WIND, 0.2, 2600); keep(4300); letGo();
  { const t = pulses().find(b => b.kind === 1 && b.mode === 1);
    check('a tornado let go where it stands: it stays as built (63 m/s at first) ...', t && near(t.s, 63, 1) && near(t.r, 1.6 * R, 0.2), t);
    idle(30 * 8); check('... and is still turning eight seconds on (a whirl let go lasts six)', pulses().some(b => b.kind === 1 && b.mode === 1 && b.s > 5), pulses());
    idle(30 * 5); check('... gone after twelve', !pulses().some(b => b.kind === 1), pulses()); }
  fresh(); press(WIND, 0.2, 2600); keep(4300); keep(300, [1, 0], 1); letGo();
  press(WIND, 0.2, 2600); keep(4300); keep(300, [-1, 0], 1);
  check('a second tornado sent while one walks: the first ends (one walks at a time)', pulses().filter(b => b.kind === 1 && b.mode === 1).length === 1, pulses());
  letGo(); idle(400);
  check('the tip for the wind names the tornado', NEWS[WIND].length === 1 && NEWS[WIND][0][0] === 'tornado' && /tornado/.test(NEWS[WIND][0][1]), NEWS[WIND]);
  fresh(); }

console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
