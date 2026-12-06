// The powers' new things (batch 2, notes/powers-new.md), without the game: thumbs in, brushes out.
// Run: node tools/tests/powers2.test.mjs
import { Powers, radiusOf, areaFor, NAMES, ABILITIES, newsLine, TORNADO, THROW, MOON, STEAM, WIND, FIRE, WATER, GRAVITY, ICE, LIGHTNING, MIST, BLOOM, TIME, SPACE, SWORD } from '../../src/game/powers.js';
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
function press(sel, area, ms, sub = 0) {
  input.sel = sel; input.area = area; input.sub = sub; const c = input.cast;
  c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; c.dx = 0; c.dy = 0; c.mag = c.peak = 0;
  for (let t = 0; t <= ms; t += 33.3) { c.heldMs = t; step(); }
}
// it stays down `ms` more, slid (dx right, dy up; how far 0..1) or not (dir null)
function keep(ms, dir, mag = 1) {
  const c = input.cast, t0 = c.heldMs; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0; c.mag = dir ? mag : 0; c.peak = Math.max(c.peak, c.mag);
  for (let t = 33.3; t <= ms; t += 33.3) { c.heldMs = t0 + t; step(); }
}
function letGo() { const c = input.cast; c.down = false; c.released = true; step(); c.hasDir = false; }
function tap(sel, area = 0.2, sub = 0) { input.sel = sel; input.area = area; input.sub = sub; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; step(); c.heldMs = 120; c.down = false; c.released = true; step(); }
const fresh = () => { P.reset(); brushes.fill(0); player.x = 500; player.z = 500; aim.x = 500; aim.z = 470; P.aimIs.fire = P.aimIs.water = P.aimIs.heat = 0; P.watch.fire = P.watch.water = 0; idle(2); };
const fogs = () => { const o = []; for (let k = 0; k < P.fogs.length / 4; k++) if (P.fogs[k * 4 + 3] > 0) o.push({ x: P.fogs[k * 4], z: P.fogs[k * 4 + 1], r: P.fogs[k * 4 + 2], d: P.fogs[k * 4 + 3] }); return o; };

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

// ---- the abilities: every power has its own self first; nothing is reached by holding past full
{ check('every power, and the Sword, has its own self as its first ability, and five sub-abilities at most (the arc has five places), each named in one word', ABILITIES.length === 11 && ABILITIES.every(a => a.length >= 1 && a.length <= 6 && a[0].key === '' && a.every(q => q.name && /^[A-Z][a-z]+$/.test(q.name))), ABILITIES);
  check('the keys of a power\'s abilities differ', ABILITIES.every(a => new Set(a.map(q => q.key)).size === a.length), ABILITIES);
  check('what is new, in one line: "New for Wind: Tornado"', newsLine(WIND) === 'New for Wind: Tornado (the + button)' && newsLine(GRAVITY) === 'New for Gravity: Throw, Hole, Moon (the + button)' && newsLine(BLOOM) === '', [newsLine(WIND), newsLine(GRAVITY), newsLine(BLOOM)]);
  fresh(); press(WIND, 0.5, 2600); keep(8000);
  check('a whirl held ten seconds is the whirl it was at two: 50 m/s, the area chosen, nothing built past full', hint === 'Whirl' && P.over === 0 && near(B(0).s, 50, 0.5) && near(B(0).r, radiusOf(0.5, WIND), 0.1) && P.sub === 0 && P.ability === '', { hint, b: B(0), over: P.over });
  keep(600, [1, 0], 1);
  check('... slid then: a wind, as ever (nothing is sent)', hint === 'Wind' && !P.sent && pulses().length === 0, { hint, p: pulses() });
  letGo(); idle(300);
  fresh(); P.aimIs.fire = 0.8; press(FIRE, 0.5, 2600); keep(6000);
  check('heat held eight seconds on burning ground: heat, and no whirl of its own', hint === 'Heat' && P.over === 0 && pulses().length === 0 && B(0).kind === 2, { hint, p: pulses() });
  letGo(); idle(60);
  fresh(); input.sub = 0; press(GRAVITY, 0.6, 2600); keep(1500, [0, 1], 1); letGo();
  check('a lift let go leaves nothing behind (the moon is its own button)', pulses().length === 0, pulses());
  idle(30);
  press(GRAVITY, 0.6, 2600); keep(3000); keep(600, [1, 0], 1);
  check('a gather built up and then slid is a pull, as ever (the throw is its own button)', hint === 'Pull' && !P.sent && pulses().length === 0, { hint, p: pulses() });
  letGo(); idle(300);
  press(WIND, 0.5, 600, 9);
  check('an ability the power has not: its last one', P.sub === ABILITIES[WIND].length - 1, P.sub);
  letGo(); idle(400); input.sub = 0;
  fresh(); }

// ---- WIND, the Tornado (its second button)
{ fresh(); const R = radiusOf(0.5, WIND), Rt = Math.min(R, TORNADO.most) * TORNADO.wide, whirl = () => pulses().find(b => b.kind === 1 && b.mode === 1);
  press(WIND, 0.5, 2600, 1);
  check('held: a tornado spins up where it is aimed, to 70 m/s, about as wide as the area chosen', hint === 'Tornado' && P.ability === 'tornado' && P.sub === 1 && B(0).kind === 1 && B(0).mode === 1 && near(B(0).s, 70, 1) && near(B(0).r, Rt, 0.1) && Rt <= 36, { hint, b: B(0), Rt });
  check('the ring stops at full: nothing builds past it', P.over === 0 && near(P.charge, 1, 0.02), { over: P.over, ch: P.charge });
  keep(600, [1, 0], 1);
  check('slid: it leaves the hand and walks that way (east), the hand empty', hint === 'Tornado: walking' && P.sent && B(0).s === 0 && whirl() && whirl().x > 505 && near(whirl().s, 70, 1), { hint, w: whirl(), b: B(0) });
  const x1 = whirl().x; keep(1000, [0, 1], 1);
  check('... steered while the thumb stays down (north now)', whirl().z < 470 - 8 && whirl().x - x1 < 4, whirl());
  letGo(); const z1 = whirl().z; idle(60);
  check('let go: it walks on by itself', whirl() && whirl().z < z1 - 15 && P.active === -1, whirl());
  check('the powers ask the simulation what it stands on', P.watch.on && P.watch.tag === 'tornado' && near(P.watch.x, whirl().x, 0.1), P.watch);
  idle(30 * 12);
  check('... and is gone after twelve seconds', !whirl(), pulses());
  fresh(); press(WIND, 0.5, 300, 1); keep(300, [1, 0], 1);
  check('slid at once: a tornado all the same, walking from the aim', hint === 'Tornado: walking' && whirl() && near(whirl().s, 70, 1), { hint, w: whirl() });
  letGo(); idle(30 * 13);
  fresh(); press(WIND, 0.5, 2600, 1); letGo();
  check('let go where it stands: it stays, a thing by itself', whirl() && near(whirl().x, 500, 3) && near(whirl().s, 70, 2), whirl());
  idle(30 * 13);
  fresh(); tap(WIND, 0.5, 1); idle(30);
  check('tapped: a tornado at once, walking away from the eye', whirl() && whirl().z < 470 - 3 && near(whirl().s, 70, 1) && P.tapped === -1, whirl());
  press(WIND, 0.5, 300, 1); keep(300, [1, 0], 1);
  check('one walks at a time', pulses().filter(b => b.kind === 1 && b.mode === 1).length === 1, pulses());
  letGo(); idle(30 * 13);
  fresh(); press(WIND, 1, 2600, 1);
  check('on the whole-map size it is still a tornado of its own width', B(0).r <= TORNADO.most * TORNADO.wide + 0.1 && near(B(0).x, 500, 1), B(0));
  letGo(); idle(30 * 13);
  fresh(); }

// ---- GRAVITY: the Throw, the Hole, the Moon (its buttons)
{ fresh(); const thrown = () => pulses().find(b => b.kind === 4 && b.mode === 2), wind = () => pulses().find(b => b.kind === 1 && b.mode === 0);
  press(GRAVITY, 0.6, 2600, 1);
  check('Throw armed and held: a gather, and the line says how', hint === 'Gather: slide to throw' && B(0).kind === 4 && B(0).mode === 2 && P.ability === 'throw', { hint, b: B(0) });
  keep(2000); const mt = P.might, s0 = B(0).s;
  check('... it builds as a gather does (its own might)', mt > 0.3, mt);
  keep(400, [1, 0], 1);
  check('slid: the gather leaves the hand as it was built and flies that way, a wind of its own with it', hint === 'Throw' && P.sent && B(0).s === 0 && thrown() && near(thrown().s, s0, 3) && thrown().last >= mt - 0.01 && wind() && near(wind().s, 40, 0.5) && wind().dx > 0.99, { hint, t: thrown(), w: wind() });
  const x0 = thrown().x; keep(500, [1, 0], 1);
  check('... at 40 m/s', near((thrown().x - x0) / 0.5, 40, 4), thrown().x - x0);
  letGo(); idle(30 * 2);
  check('it lands: a ring of force, and nothing flies on', !thrown() && !wind() && pulses().some(b => b.kind === 15), pulses());
  idle(120);
  fresh(); press(GRAVITY, 0.6, 300, 1); keep(300, [0, 1], 1);
  check('slid at once: what is there is grabbed and thrown (away from the eye)', hint === 'Throw' && thrown() && thrown().last >= THROW.least - 0.01 && thrown().z < 470, { hint, t: thrown() });
  letGo(); idle(30 * 4);
  fresh(); tap(GRAVITY, 0.6, 1); idle(3);
  check('tapped: the same, at once', !!thrown() && !!wind() && P.tapped === -1, pulses());
  idle(30 * 4);
  fresh(); press(GRAVITY, 0.05, 4000, 1);
  check('Throw on the smallest size does not fall in on itself', !P.hole.on && hint === 'Gather: slide to throw', { hint, hole: P.hole.on });
  letGo(); idle(60);
  // the Hole
  fresh(); press(GRAVITY, 0.6, 400, 2);
  check('Hole armed and held: a black hole opens where it is aimed at once, whatever the size', P.hole.on && near(P.hole.x, 500, 0.1) && near(P.hole.z, 470, 0.1) && /^Black hole/.test(hint) && B(0).s === 0, { hint, hole: { ...P.hole } });
  aim.x = 540; keep(2000);
  check('... and follows the aim while the pad is held (6 m/s)', hint === 'Black hole: led' && near(P.hole.x, 512, 1.5) && P.hole.held, { hint, x: P.hole.x });
  letGo(); const hx = P.hole.x; idle(60);
  check('let go: it stays where it is', P.hole.on && near(P.hole.x, hx, 0.01), P.hole.x);
  idle(30 * 9);
  check('... and is gone when its time is up', !P.hole.on, P.hole);
  aim.x = 500;
  fresh(); tap(GRAVITY, 0.6, 2);
  check('tapped: it opens at once', P.hole.on && near(P.hole.z, 470, 0.1), { ...P.hole });
  idle(30 * 9);
  fresh(); input.sub = 0; press(GRAVITY, 0.05, 3000);
  check('the gather\'s own collapse on the smallest size is as it was', P.hole.on, P.hole.on);
  letGo(); idle(30 * 9);
  // the Moon
  fresh(); const moon = () => pulses().find(b => b.kind === 4 && b.mode === 0);
  press(GRAVITY, 0.6, 600, 3);
  check('Moon armed and held: a patch of low gravity where it is aimed, the area chosen wide', hint === 'Moon' && moon() && near(moon().x, 500, 0.1) && near(moon().r, radiusOf(0.6, GRAVITY), 0.1) && near(moon().s, 0.75, 0.01) && moon().last === -1 && B(0).s === 0, { hint, m: moon() });
  aim.x = 520; keep(300);
  check('... it follows the aim while held', near(moon().x, 520, 0.1), moon());
  letGo(); idle(30 * 5);
  check('let go: it lies there', moon() && near(moon().s, 0.75, 0.01) && hint === 'Moon', { hint, m: moon() });
  idle(30 * 4);
  check('... eight seconds, fading at the end', !moon(), pulses());
  aim.x = 500;
  fresh(); tap(GRAVITY, 0.6, 3); idle(3);
  check('tapped: there at once', !!moon(), pulses());
  tap(GRAVITY, 0.6, 3); idle(3);
  check('one lies at a time', pulses().filter(b => b.kind === 4 && b.mode === 0).length === 1, pulses());
  idle(30 * 9);
  fresh(); }

// ---- FIRE: steam (heat held on water); it is heat meeting water, not a thing of its own button
{ fresh(); const R = radiusOf(0.5, FIRE);
  P.aimIs.water = 0.5; press(FIRE, 0.5, 2600);
  { const f = fogs();
    check('heat held on water: steam, puffs of fog just outside the heated area', hint === 'Heat: steam' && f.length >= 2 && f.every(q => Math.hypot(q.x - 500, q.z - 470) > R), { hint, f }); }
  letGo(); idle(60);
  fresh(); P.aimIs.water = 0.5; press(FIRE, 0.5, 600); keep(1500, [1, 0], 0.3);
  check('weak or driven heat on water makes no steam', fogs().length === 0, fogs());
  letGo(); idle(60);
  fresh(); }

console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
