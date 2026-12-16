// The powers' new things (batch 2, notes/powers-new.md), without the game: thumbs in, brushes out.
// Run: node tools/tests/powers2.test.mjs
// Every ability is reached from the one pad by its gesture (game/powers.js ABILITIES, `on`): 'send' = held still
// SEND_MS then slid; 'double' = a tap and the thumb back down at once; 'small' = the smallest size, held.
import { Powers, radiusOf, areaFor, NAMES, ABILITIES, SEND_MS, DOUBLE_S, abilityOn, newsLine, TORNADO, THROW, FIELD, fieldLevel, STEAM, FIREBALL, FIREOUT, HOT, OVERGROW, REVIVE, GIANTS, BLOOM_GROW, WIND, FIRE, WATER, GRAVITY, ICE, LIGHTNING, MIST, BLOOM, TIME, SPACE, SWORD } from '../../src/game/powers.js';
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
const on = (sel, sub) => sub ? ABILITIES[sel][sub].on : '';
// one plain tap (two frames)
function tap1(sel, area) { input.sel = sel; input.area = area; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; step(); c.heldMs = 120; c.down = false; c.released = true; step(); }
// the thumb comes down (not slid), stays `ms`, and is still down afterwards; `sub` is the ability wanted, by its
// gesture: a double tap's first tap goes first; the smallest size is taken; a send needs SEND_MS still before the
// slide that keep() then gives
function press(sel, area, ms, sub = 0) {
  const g = on(sel, sub);
  if (g === 'double') tap1(sel, area);
  if (g === 'small') area = 0;
  if (g === 'send') ms = Math.max(ms, SEND_MS + 50);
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
// a tap; for a 'double' ability, a double tap let go at once (that ability's quick form)
function tap(sel, area = 0.2, sub = 0) { if (on(sel, sub) === 'double') tap1(sel, area); tap1(sel, area); }
// a fireball: heat held still, then slid north (away from the eye) `mag` of the way and let go: it lands
// 15 + 95 mag m beyond the hand (0.16: 30 m; 0.47: 60 m; 1: 110 m)
function throwBall(mag, area = 0.2) { press(FIRE, area, SEND_MS + 50); keep(66, [0, 1], mag); letGo(); }
const fresh = () => { P.reset(); brushes.fill(0); player.x = 500; player.z = 500; aim.x = 500; aim.z = 470; P.aimIs.fire = P.aimIs.water = P.aimIs.heat = 0; P.watch.fire = P.watch.water = 0; idle(20); };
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

// ---- the abilities and the pad's grammar: every power has its own self first; nothing is reached by holding past full
{ check('every power, and the Sword, has its own self first, and each ability a name, a gesture and a tip', ABILITIES.length === 12 && ABILITIES[11][0].name === 'Light' && ABILITIES.every(a => a.length >= 1 && a[0].key === '' && a.slice(1).every(q => q.name && q.tip && ['send', 'double', 'small'].includes(q.on))), ABILITIES);
  check('the keys of a power\'s abilities differ, and no two of them share a gesture', ABILITIES.every(a => new Set(a.map(q => q.key)).size === a.length && new Set(a.slice(1).map(q => q.on)).size === a.length - 1), ABILITIES);
  check('what is new, in one line, says how', newsLine(WIND) === 'hold, then slide: a tornado walks off' && /overgrowth/.test(newsLine(BLOOM)) && /revive/.test(newsLine(BLOOM)) && /giant trees/.test(newsLine(BLOOM)) && /double tap and hold: gravity fields/.test(newsLine(GRAVITY)), [newsLine(WIND), newsLine(GRAVITY), newsLine(BLOOM)]);
  fresh(); press(WIND, 0.5, 2600); keep(8000);
  check('a whirl held ten seconds is the whirl it was at two: 50 m/s, the area chosen, nothing built past full', hint === 'Whirl' && P.over === 0 && near(B(0).s, 50, 0.5) && near(B(0).r, radiusOf(0.5, WIND), 0.1) && P.sub === 0 && P.ability === '', { hint, b: B(0), over: P.over });
  letGo(); idle(300);
  fresh(); press(WIND, 0.5, SEND_MS - 200); keep(600, [1, 0], 1);
  check('slid at once (before SEND_MS): the power\'s own slid form, a wind, as ever; nothing is sent', hint === 'Wind' && !P.sent && P.ability === '' && pulses().length === 0, { hint, a: P.ability, p: pulses() });
  letGo(); idle(60);
  fresh(); P.aimIs.fire = 0.8; press(FIRE, 0.5, 2600); keep(6000);
  check('heat held eight seconds on burning ground: heat, and no whirl of its own', /^Heat/.test(hint) && P.over === 0 && pulses().length === 0 && B(0).kind === 2, { hint, p: pulses() });
  letGo(); idle(60);
  fresh(); press(GRAVITY, 0.6, 100); keep(1500, [0, 1], 1); letGo();
  check('a lift (slid at once) let go leaves nothing behind', pulses().length === 0, pulses());
  idle(30);
  fresh(); tap(GRAVITY, 0.6); idle(15); press(GRAVITY, 0.6, 400);
  check('two taps half a second apart: two taps, not a double tap', P.ability === '' && /Gather/.test(hint), { hint, a: P.ability });
  letGo(); idle(60);
  fresh(); tap(FIRE, 0.6); press(GRAVITY, 0.6, 400);
  check('a tap of one power and a press of another at once: not a double tap', P.ability === '' && /Gather/.test(hint), { hint, a: P.ability });
  letGo(); idle(60);
  fresh(); tap1(GRAVITY, 0.6); press(GRAVITY, 0.6, 400);
  check('a tap and the thumb back down at once, held: the power\'s other ability (a gravity field)', P.ability === 'fields' && P.sub === abilityOn(GRAVITY, 'double') && /^Field/.test(hint), { hint, a: P.ability });
  check('... and the first tap is taken back: no slam is left', !pulses().some(b => b.kind === 4 && b.s >= 5), pulses());
  letGo(); idle(60);
  fresh(); tap1(GRAVITY, 0.6); tap1(GRAVITY, 0.6); tap1(GRAVITY, 0.6); idle(2);
  check('three quick taps: a tap, a double tap (a field), and a tap again (not a second double)', pulses().filter(b => b.kind === 4 && b.mode < 1.5 && b.s < 5).length === 1, pulses());
  idle(30 * 31);
  fresh(); }

// ---- WIND, the Tornado: a whirl held still, then slid
{ fresh(); const R = radiusOf(0.5, WIND), Rt = Math.min(R, TORNADO.most) * TORNADO.wide, whirl = () => pulses().find(b => b.kind === 1 && b.mode === 1);
  press(WIND, 0.5, 2600);
  check('held still: the whirl, as ever, the ring full and no further', hint === 'Whirl' && P.ability === '' && P.over === 0 && near(P.charge, 1, 0.02), { hint, over: P.over, ch: P.charge });
  keep(600, [1, 0], 1);
  check('then slid: the whirl becomes a tornado, leaves the hand where it stood and walks that way (east), the hand empty', hint === 'Tornado: walking' && P.ability === 'tornado' && P.sub === 1 && P.sent && B(0).s === 0 && whirl() && whirl().x > 505 && near(whirl().s, 70, 1) && near(whirl().r, Rt, 0.1) && Rt <= 36, { hint, w: whirl(), b: B(0), Rt });
  const x1 = whirl().x; keep(1000, [0, 1], 1);
  check('... steered while the thumb stays down (north now)', whirl().z < 470 - 8 && whirl().x - x1 < 4, whirl());
  letGo(); const z1 = whirl().z; idle(60);
  check('let go: it walks on by itself', whirl() && whirl().z < z1 - 15 && P.active === -1, whirl());
  check('the powers ask the simulation what it stands on', P.watch.on && P.watch.tag === 'tornado' && near(P.watch.x, whirl().x, 0.1), P.watch);
  idle(30 * 12);
  check('... and is gone after twelve seconds', !whirl(), pulses());
  fresh(); press(WIND, 0.5, 600); keep(300, [1, 0], 1); letGo(); press(WIND, 0.5, 600); keep(300, [1, 0], 1);
  check('one walks at a time', pulses().filter(b => b.kind === 1 && b.mode === 1).length === 1, pulses());
  letGo(); idle(30 * 13);
  fresh(); press(WIND, 1, 2600); keep(200, [1, 0], 1);
  check('on the whole-map size it is still a tornado of its own width, and starts where it is aimed', whirl() && whirl().r <= TORNADO.most * TORNADO.wide + 0.1 && near(whirl().z, 470, 3) && near(whirl().x, 500, 12), whirl());
  letGo(); idle(30 * 13);
  fresh(); }

// ---- GRAVITY: the Throw (held, then slid), the Black hole (smallest size, held), the Fields (double tap and hold)
{ fresh(); const thrown = () => pulses().find(b => b.kind === 4 && b.mode === 2), wind = () => pulses().find(b => b.kind === 1 && b.mode === 0);
  press(GRAVITY, 0.6, 2600);
  check('held still: a gather, as ever', /Gather/.test(hint) && B(0).kind === 4 && B(0).mode === 2 && P.ability === '', { hint, b: B(0) });
  keep(2000); const mt = P.might, s0 = B(0).s;
  check('... it builds as a gather does (its own might)', mt > 0.3, mt);
  keep(400, [1, 0], 1);
  check('then slid: the Throw: the gather leaves the hand as it was built and flies that way, a wind of its own with it', hint === 'Throw' && P.ability === 'throw' && P.sent && B(0).s === 0 && thrown() && near(thrown().s, s0, 3) && thrown().last >= mt - 0.01 && wind() && near(wind().s, 40, 0.5) && wind().dx > 0.99, { hint, t: thrown(), w: wind() });
  const x0 = thrown().x; keep(500, [1, 0], 1);
  check('... at 40 m/s', near((thrown().x - x0) / 0.5, 40, 4), thrown().x - x0);
  letGo(); idle(30 * 2);
  check('it lands: a ring of force, and nothing flies on', !thrown() && !wind() && pulses().some(b => b.kind === 15), pulses());
  idle(120);
  fresh(); press(GRAVITY, 0.6, 100); keep(300, [0, 1], 1);
  check('slid at once: a lift, as ever (no throw)', hint === 'Lift' && !thrown() && P.ability === '', { hint, t: thrown() });
  letGo(); idle(60);
  fresh(); tap(GRAVITY, 0.6); idle(3);
  check('tapped: the slam, as ever (no throw)', !thrown() && pulses().some(b => b.kind === 4 && b.mode === 1), pulses());
  idle(60);
  // the Black hole
  fresh(); press(GRAVITY, 0, 400);
  check('the smallest size, held: a black hole opens where it is aimed, at once', P.hole.on && P.ability === 'hole' && near(P.hole.x, 500, 0.1) && near(P.hole.z, 470, 0.1) && /^Black hole/.test(hint) && B(0).s === 0, { hint, a: P.ability, hole: { ...P.hole } });
  aim.x = 540; keep(2000);
  check('... and follows the aim while the pad is held (9 m/s)', hint === 'Black hole: led' && near(P.hole.x, 518, 1.5) && P.hole.held, { hint, x: P.hole.x });
  letGo(); const hx = P.hole.x; idle(60);
  check('let go: it stays where it is', P.hole.on && near(P.hole.x, hx, 0.01), P.hole.x);
  idle(30 * 7);
  check('... it lives fourteen seconds (it lived seven and a half), its heart growing to 6.5 m (it was 2.5), pulling from 320 m (it was 140)', P.hole.on && near(P.hole.eventR, 6.5, 0.01) && P.hole.reach === 320 && P.hole.deep === 20 && P.hole.life === 14, { ...P.hole });
  { const g = P.pullAt(P.hole.x + 250, P.hole.z, [0, 0]); check('... 250 m away it pulls, hard (33 m/s2)', near(Math.hypot(g[0], g[1]), 150 * (1 - 250 / 320), 1), g); }
  idle(30 * 9);
  check('... and is gone when its time is up', !P.hole.on, P.hole);
  aim.x = 500;
  fresh(); tap(GRAVITY, 0); idle(3);
  check('the smallest size tapped: a slam, as ever (no hole)', !P.hole.on && pulses().some(b => b.kind === 4 && b.mode === 1), { hole: P.hole.on, p: pulses() });
  idle(60);
  // the Fields
  fresh(); const fields = () => pulses().filter(b => b.kind === 4 && b.mode < 1.5).sort((a, b) => a.x - b.x), fld = () => fields()[0];
  check('the thumb chooses the level: still Light; up Light then Weightless; down Heavy then Crushing', [fieldLevel(false, 0, 0), fieldLevel(true, 1, 0.3), fieldLevel(true, 1, 0.9), fieldLevel(true, -1, 0.3), fieldLevel(true, -1, 0.9)].join() === '1,1,0,2,3', 0);
  press(GRAVITY, 0.6, 600, 3);
  check('double tap and hold, still: a light field where it is aimed, the area chosen wide (the moon patch that was)', hint === 'Field: light' && fields().length === 1 && near(fld().x, 500, 0.1) && near(fld().r, radiusOf(0.6, GRAVITY), 0.1) && near(fld().s, 0.75, 0.01) && fld().mode === 0 && fld().last === -1 && B(0).s === 0, { hint, m: fields() });
  check('... things weigh a quarter there, and their own weight beside it', near(P.weightAt(500, 470), 0.25, 0.01) && P.weightAt(500, 470 + 3 * radiusOf(0.6, GRAVITY)) === 1, P.weightAt(500, 470));
  aim.x = 520; keep(300);
  check('... it follows the aim while held', near(fld().x, 520, 0.1), fld());
  keep(300, [0, 1], 0.9);
  check('slid far up: weightless (a little less than nothing: what is there drifts up)', hint === 'Field: weightless' && fld().mode === 0 && near(fld().s, 1.1, 0.01) && P.weightAt(520, 470) < 0, { hint, m: fld() });
  keep(300, [0, -1], 0.3);
  check('slid down: heavy, twice the weight', hint === 'Field: heavy' && fld().mode === 1 && near(fld().s, 1, 0.01) && near(P.weightAt(520, 470), 2, 0.01), { hint, m: fld() });
  keep(300, [0, -1], 0.95);
  check('slid far down: crushing, five times', hint === 'Field: crushing' && fld().mode === 1 && near(fld().s, 4, 0.01) && near(P.weightAt(520, 470), 5, 0.01) && P.shake > 0, { hint, m: fld(), shake: P.shake });
  letGo(); idle(30 * 20);
  check('let go: it lies there, at the level it had, and the line under the aim is free again', fld() && near(fld().s, 4, 0.01) && hint === '', { hint, m: fld() });
  idle(30 * 11);
  check('... thirty seconds, fading at the end', !fld(), pulses());
  aim.x = 500;
  fresh(); tap(GRAVITY, 0.3, 3); idle(3);
  check('a double tap let go at once: a light field at once', fields().length === 1 && near(fld().s, 0.75, 0.01), pulses());
  aim.x = 560; press(GRAVITY, 0.3, 300, 3); keep(200, [0, -1], 0.3); letGo();
  aim.x = 620; press(GRAVITY, 0.3, 300, 3); keep(200, [0, 1], 0.9); letGo(); idle(3);
  check('three fields of three levels stand at once, each where it was laid', fields().length === 3 && fields().map(f => f.mode + ':' + f.s.toFixed(2)).join() === '0:0.75,1:1.00,0:1.10' && near(P.weightAt(500, 470), 0.25, 0.01) && near(P.weightAt(560, 470), 2, 0.01) && near(P.weightAt(620, 470), -0.1, 0.01), fields());
  aim.x = 680; tap(GRAVITY, 0.3, 3); idle(3);
  check('a fourth: the oldest gives way', fields().length === 3 && fields()[0].x === 560, fields());
  aim.x = 562; tap(GRAVITY, 0.3, 3); idle(3);
  check('one laid in another takes its place', fields().length === 3 && near(fields()[0].x, 562, 0.1) && fields()[0].mode === 0, fields());
  // a whirl that goes by itself, under a field
  fresh(); aim.x = 500; press(WIND, 0.5, 2600, 1); keep(300, [0, 1], 1); letGo(); idle(5);
  const tw = () => pulses().find(b => b.kind === 1 && b.mode >= 0.5), tws = tw().s;
  aim.x = tw().x; aim.z = tw().z - 2; press(GRAVITY, 0.6, 200, 3); keep(200, [0, -1], 0.95); letGo(); idle(2);
  check('a walking tornado under a crushing field is pressed flat: it turns a fifth as fast', tw() && tw().s < tws * 0.35 && tw().s > tws * 0.1, { tws, now: tw() });
  aim.x = 500; aim.z = 470;
  idle(30 * 9);
  fresh(); }

// ---- FIRE: steam (heat held on water); it is heat meeting water, not an ability of its own
{ fresh(); const R = radiusOf(0.5, FIRE);
  P.aimIs.water = 0.5; press(FIRE, 0.5, 2600);
  { const f = fogs();
    // (round 2 changed this, as the owner asked the powers' meetings made more natural: the steam rises off the heated
    // water as a plume, where until then it was born just outside the heated area and crept outward along the ground)
    const rise = Array.from(P.fogRise.slice(0, f.length));
    check('heat held on water: steam, puffs of fog over the heated water, rising off it', hint === 'Heat: steam' && f.length >= 2 && f.every(q => Math.hypot(q.x - 500, q.z - 470) <= STEAM.at * R + 0.01) && rise.every(v => v > STEAM.rise0), { hint, f, rise }); }
  letGo(); idle(60);
  fresh(); P.aimIs.water = 0.5; press(FIRE, 0.5, 100); keep(1500, [1, 0], 0.3);
  check('weak or driven heat on water makes no steam', fogs().length === 0, fogs());
  letGo(); idle(60);
  fresh(); }

// ---- FIRE: the Fireball (heat held, then slid and let go) and Fire out (double tap and hold); white heat
{ fresh();
  const ball = () => P.balls[0], fb = () => pulses().find(b => b.kind === 2 && b.mode === 2), bursts = () => pulses().filter(b => b.kind === 2 && b.mode === 1);
  const fly = (most = 400) => { let top = 0, n = 0; while (P.balls.length && n++ < most) { step(); if (P.balls.length) top = Math.max(top, ball().y); } return top; };
  check('what is new for Fire, in one line', newsLine(FIRE) === 'hold, then slide and let go: a fireball · double tap and hold: fire out', newsLine(FIRE));
  press(FIRE, 0.5, 600); keep(100, [0, 1], 0.16);
  check('heat held, then slid: a ball of fire at the hand; nothing on the ground is heated', hint === 'Fireball' && P.ability === 'fireball' && P.balls.length === 1 && ball().inHand && near(ball().y, 4.5, 0.01) && fb() && near(fb().s, 1, 0.01) && B(0).s === 0, { hint, a: P.ability, ball: ball(), fb: fb() });
  const r0 = ball().burstR; keep(1500, [0, 1], 0.16);
  check('... it stays the size the hold made it while the thumb aims', near(ball().burstR, r0, 0.01), [r0, ball().burstR]);
  letGo();
  check('let go: it leaves the hand, rising, the way the thumb went (north)', !ball().inHand && ball().vy > 0 && ball().vz < 0 && Math.abs(ball().vx) < 0.01, { ...ball(), p: null });
  { const top = fly(); idle(1);
    check('... in an arc, and bursts 30 m off (slid a sixth of the way): a burning patch there, a ring of force, a flash of heat', P.lastBurst && near(P.lastBurst.x, 500, 1) && near(P.lastBurst.z, 470, 2) && top > 5 && bursts().length === 1 && near(bursts()[0].z, P.lastBurst.z, 0.1) && bursts()[0].s > 1000 && pulses().some(b => b.kind === 15) && pulses().some(b => b.kind === 6) && !fb(), { last: P.lastBurst, top, p: pulses() }); }
  idle(30 * 3);
  check('... the patch burns two and a half seconds', bursts().length === 0, pulses());
  fresh(); press(FIRE, 0.5, 2600); keep(100, [0, 1], 0.16);
  check('heat held longer before the slide: a bigger ball', ball().burstR > r0 * 1.15 && ball().r <= FIREBALL.size[1], [r0, ball().burstR, ball().r]);
  letGo(); fly(); idle(30 * 3);
  fresh(); press(FIRE, 0.3, 600, 1); keep(300, [1, 0], 1); letGo(); fly();
  check('slid to the rim: thrown the way the thumb went, as far as it goes (110 m)', P.lastBurst && near(P.lastBurst.x, 500.9 + FIREBALL.range[1], 3) && near(P.lastBurst.z, 500, 1), P.lastBurst);
  fresh(); tap(FIRE, 0.2); idle(1);
  check('tapped: the flame, as ever (no fireball)', P.balls.length === 0 && P.ability === '', { n: P.balls.length });
  idle(60);
  fresh(); throwBall(1); throwBall(1); const first = P.balls[0].no; throwBall(1); throwBall(1);
  check('three in the air at most: a fourth makes the oldest burst where it is', P.balls.length === 3 && P.balls.every(q => q.no !== first), P.balls.map(q => q.no));
  // what the other powers do to one in the air
  const landing = setup => { fresh(); if (setup) setup(); throwBall(0.474); const top = fly(); return { z: P.lastBurst ? P.lastBurst.z : null, top, last: P.lastBurst }; };
  const plain = landing(), light = landing(() => P._field(500, 470, 14, 0, 0)), heavy = landing(() => P._field(500, 470, 14, 0, 3));
  check('thrown 60 m over plain ground: it lands there', near(plain.z, 440, 2.5), plain);
  check('... through a weightless field on the way: it does not fall there, rises, and comes down far beyond', light.z !== null && light.z < plain.z - 6 && light.top > plain.top + 1, { plain, light });
  check('... through a crushing field: it is dragged down, short of the mark', heavy.z !== null && heavy.z > plain.z + 8, { plain, heavy });
  fresh(); throwBall(0.474); press(GRAVITY, 0.6, 2400);
  check('a gather held in its way catches it: it hangs in the gather\'s still middle, burning', P.balls.length === 1 && ball().caught > 0.5 && near(ball().x, 500, 0.5) && near(ball().z, 470, 0.5) && ball().y > 2, { ...ball(), p: null });
  letGo(); fly();
  check('... and let go there it falls and bursts under where it hung', P.lastBurst && near(P.lastBurst.z, 470, 1.5), P.lastBurst);
  fresh(); throwBall(0.474); press(WIND, 0.5, 1500);
  check('a whirl held in its way takes it in: the fire is the whirl\'s (a burning patch under it, no ball)', hint === 'Whirl' && P.balls.length === 0 && P.lastBurst && P.lastBurst.whirl && bursts().length === 1 && near(bursts()[0].z, 470, 0.5), { hint, last: P.lastBurst, p: pulses() });
  keep(300, [1, 0], 1); letGo(); idle(60);
  { const tw = pulses().find(b => b.kind === 1 && b.mode >= 0.5), f = bursts()[0];
    check('... then slid, the whirl walks off as a tornado and takes its fire along: a fire whirl', hint === 'Fire whirl' && tw && f && tw.x > 505 && near(f.x, tw.x, 0.6) && near(f.z, tw.z, 0.6), { hint, tw, f }); }
  idle(30 * 9);
  check('... for eight seconds', bursts().length === 0, pulses());
  fresh(); P._open(500, 470, 0); throwBall(0.474); fly();
  check('a black hole in its way swallows it: no burst', P.balls.length === 0 && P.lastBurst === null && bursts().length === 0, { last: P.lastBurst, p: pulses() });
  fresh(); P.waterAt = () => 0.6; throwBall(0.16, 0.4); fly();
  check('on water it bursts into steam: puffs of fog round where it came down', P.lastBurst && P.lastBurst.water && fogs().length >= 3, { last: P.lastBurst, f: fogs() });
  P.waterAt = () => 0;
  // Fire out
  fresh(); throwBall(0.16, 0.3); fly();
  throwBall(0.474, 0.3); idle(8);
  check('(a patch burning at 470, a ball in the air on its way to 440)', bursts().length === 1 && P.balls.length === 1 && ball().z < 500 && ball().z > 455, { p: pulses(), b: P.balls.map(q => q.z) });
  aim.z = 475; press(FIRE, 0.5, 300, 2);
  check('double tap and hold: Fire out, its own kind of brush, twice the area chosen', hint === 'Fire out' && P.ability === 'out' && B(0).kind === 2 && B(0).mode === 3 && near(B(0).r, FIREOUT.wide * radiusOf(0.5, FIRE), 0.2) && B(0).s > 0, { hint, b: B(0) });
  check('... the ball in the air there is gone with no burst, the patch has stopped burning, and the double tap\'s first tap lit nothing', P.balls.length === 0 && bursts().length === 0 && !fb() && !pulses().some(b => b.kind === 2 && b.mode !== 3), { p: pulses(), n: P.balls.length });
  letGo();
  { const o = pulses().filter(b => b.kind === 2 && b.mode === 3);
    check('let go: it lies there four seconds more, so that nothing lights again from the embers', o.length === 1 && near(o[0].z, 475, 0.1), pulses());
    idle(30 * 5);
    check('... and is gone', pulses().filter(b => b.kind === 2).length === 0, pulses()); }
  fresh(); aim.z = 470; tap(FIRE, 0.3, 2); idle(2);
  check('a double tap let go at once: the same, at once', pulses().filter(b => b.kind === 2 && b.mode === 3).length === 1, pulses());
  // white heat
  fresh(); P.aimIs.heat = HOT.white + 500; press(FIRE, 0.2, 2600);
  check('the plain heat on ground past three thousand degrees: "Heat: white hot" (the brush is the heat it always was)', hint === 'Heat: white hot' && B(0).kind === 2 && B(0).mode === 1 && P.sub === 0, { hint, b: B(0) });
  letGo(); idle(30); fresh(); }

// ---- the Gather aimed at the clouds (game/waterball.js): its ring there is what it draws in; the ball of water the
// clouds are squeezed into hangs at the aim, is sent flying by a slide and bursts where it lands, and let go is clouds again
{ fresh();
  P.air = { on: true, cloud: true, x: 500, y: 900, z: 2600, dist: 300 };
  press(GRAVITY, 0.8, 400);
  const sb = P.skyB;
  check('the Gather at the clouds: the sky brush, a ring wider than the area (' + sb[2].toFixed(0) + ' m)', P._sky && sb[3] === 4 && sb[7] === 2 && sb[2] >= 100 && sb[2] <= 300 && near(P.reticle.r, sb[2], 0.5), { r: sb[2], ring: P.reticle.r });
  P.wb.form(500, 900, 2600, 4);
  keep(600, null);
  const b = P.wb.hand;
  check('the ball of water hangs at the aim while held', b && near(b.x, 500, 2) && near(b.z, 2600, 2) && b.y > 800 && b.r > 15, b);
  P.air.x = 560; keep(1500, null);
  check('... and follows it', b && near(b.x, 560, 3), b);
  keep(66, [0, 1], 1);
  check('slid: it leaves the hand and flies away from the eye', !P.wb.hand && b.sent && b.vz < -30 && hint.startsWith('Water ball'), { b, hint });
  letGo();
  let t = 0; while (P.wb.list.length && t < 40) { step(); t += 1 / 30; }
  step();
  const L = P.wb.last;
  check('it falls in an arc and bursts where it comes down: a flood and a ring of force', L && L.z < 2600 - 500 && L.z > 5 && pulses().some(q => q.kind === 3) && pulses().some(q => q.kind === 15), { L, t });
  idle(90); fresh();
  P.air = { on: true, cloud: true, x: 500, y: 900, z: 200, dist: 300 };
  press(GRAVITY, 0.8, 400); P.wb.form(500, 900, 200, 3); keep(300, null);
  letGo();
  check('let go: the ball is gone from the hand, to be clouds again', !P.wb.hand && P.wb.list.length === 0 && P.wb.expands.length === 1 && near(P.wb.expands[0].n, 3, 0.01), P.wb.expands);
  P.wb.expands.length = 0;
  P.air = null; press(GRAVITY, 0.8, 400);
  check('the Gather on the ground: no sky brush, its own size', !P._sky && !(P.skyB[6] > 0) && B(0).kind === 4 && B(0).r < 60, B(0));
  letGo(); idle(30); P.air = null; fresh(); }

// ---- BLOOM (round 3): Overgrowth (held still, then slid), Revive (double tap and hold), Giant trees (smallest size,
// held); the plain Bloom spreads over seconds. (Review of round 3: none of it was tested without the game.)
{ fresh();
  const R = radiusOf(0.4, BLOOM), w = Math.min(OVERGROW.most, Math.max(OVERGROW.least, R * OVERGROW.wide));
  const over = () => pulses().filter(b => b.kind === 9 && b.mode === 3);
  press(BLOOM, 0.4, 0, 1); keep(400, [1, 0], 1);
  const o1 = over()[0];
  check('held still, then slid right: an Overgrowth front leaves the aim, half the width chosen, running right', hint === 'Overgrowth' && P.ability === 'grow' && over().length === 1 && near(o1.r, w, 0.1) && o1.x > 500 && near(o1.z, 470, 0.5) && B(0).s === 0, { hint, a: P.ability, p: pulses() });
  letGo(); idle(30);
  const o2 = over()[0];
  check('... let go, it runs on by itself (some 14 m in a second, its back a stroke behind it)', o2 && o2.x > o1.x + 10 && o2.s > 0.5, { o1, o2 });
  idle(OVERGROW.life * 30);
  check('... and is gone after its life', over().length === 0, pulses());
  fresh();
  press(BLOOM, 1, 0, 1); keep(200, [1, 0], 1);
  check('sent at the whole map\'s size: it leaves from the aim, not the map\'s middle', over().length === 1 && Math.abs(over()[0].x - 500) < 20 && near(over()[0].z, 470, 1), pulses());
  letGo(); idle(30); fresh();

  // Revive: a double tap and hold; the double tap's first tap (a burst of bloom) is taken back
  const Rr = radiusOf(0.3, BLOOM);
  press(BLOOM, 0.3, 600, 2);
  check('double tap and hold: Revive over the area (a bloom brush of mode 4), and the first tap\'s burst taken back', hint === 'Revive' && P.ability === 'revive' && B(0).kind === 9 && B(0).mode === 4 && near(B(0).r, Rr, 0.1) && B(0).s > 0.3 && !pulses().some(b => b.kind === 9 && b.mode === 2), { hint, b: B(0), p: pulses() });
  const sp = P.reviveSpot();
  check('... the fallen are brought back inside it and not outside; reviveSpot says where', P.reviveAt(500, 470) > 0.3 && P.reviveAt(500 + Rr + 5, 470) === 0 && sp && near(sp.x, 500, 0.1) && near(sp.z, 470, 0.1) && near(sp.r, Rr, 0.1), { at: P.reviveAt(500, 470), sp });
  letGo(); idle(10);
  check('... let go, it is over', P.reviveAt(500, 470) === 0 && P.reviveSpot() === null, B(0));
  tap(BLOOM, 0.3, 2);
  check('a double tap let go at once: a Revive pulse of REVIVE.tap s', pulses().filter(b => b.kind === 9 && b.mode === 4).length === 1 && P.reviveAt(500, 470) > 0, pulses());
  idle(60); fresh();
  // time turned back hard brings them back too
  press(TIME, 0.3, 0); keep(1500, [0, -1], 1);
  check('a rewind held on (0.5 and more): the fallen are brought back there as by Revive', P.timeAt(500, 470).rewind >= 0.5 && P.reviveAt(500, 470) === 1, { t: { ...P.timeAt(500, 470) } });
  letGo(); idle(60); fresh();

  // Giant trees: the smallest size, held
  press(BLOOM, 0, 800, 3);
  check('the smallest size, held: Giant trees round the aim (a bloom brush of mode 5, GIANTS.r round)', hint === 'Giant trees' && P.ability === 'giant' && B(0).kind === 9 && B(0).mode === 5 && near(B(0).r, GIANTS.r, 0.01) && near(B(0).x, 500, 0.1) && near(B(0).z, 470, 0.1), { hint, b: B(0) });
  letGo(); idle(10); fresh();

  // the plain Bloom spreads out over seconds; its tap rolls out
  press(BLOOM, 0.4, 300);
  const r0 = B(0).r; keep(BLOOM_GROW.spread * 1000 + 300, null); const r1 = B(0).r;
  check('the plain Bloom held: from a fifth of the area to all of it over BLOOM_GROW.spread s', hint === 'Bloom' && r0 < R * 0.25 && near(r1, R, 0.1), { r0, r1, R });
  letGo(); idle(10); fresh();
  tap(BLOOM, 0.4);
  const t0 = pulses().find(b => b.kind === 9 && b.mode === 2); idle(30); const t1 = pulses().find(b => b.kind === 9 && b.mode === 2);
  check('a tap rolls out: from a third of the area to past it within a second', t0 && t1 && t0.r >= R * BLOOM_GROW.tap[0] - 0.5 && t0.r < R * BLOOM_GROW.tap[0] + 3 && t1.r > R * 1.3, { t0, t1, R });
  idle(60); fresh(); }

console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
