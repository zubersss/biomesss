// The powers' new things (batch 2, notes/powers-new.md), without the game: thumbs in, brushes out.
// Run: node tools/tests/powers2.test.mjs
import { Powers, radiusOf, areaFor, NAMES, NEWS, OVER, THROW, MOON, FIRESTORM, STEAM, WIND, FIRE, WATER, GRAVITY, ICE, LIGHTNING, MIST, BLOOM, TIME, SPACE, SWORD } from '../../src/game/powers.js';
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

// ---- GRAVITY: the throw (a gather held past full, then slid), leading the black hole, the moon patch
{ fresh(); const R = radiusOf(0.5, GRAVITY);
  press(GRAVITY, 0.5, 2600); keep(2000);
  const g0 = B(0);
  check('a gather held two seconds past full has begun to build', hint === 'Great gather' && P.might > 0.3 && g0.kind === 4 && g0.mode === 2 && near(g0.last, P.might, 0.01), { hint, g0, might: P.might });
  keep(300, [1, 0], 1);
  { const t = pulses().find(b => b.kind === 4 && b.mode === 2), w = pulses().find(b => b.kind === 1 && b.mode === 0);
    check('... then slid east: thrown. The held brush is empty; the gather flies as it was built, a wind of its own speed with it',
      hint === 'Throw' && P.sent && B(0).s === 0 && t && near(t.s, g0.s, 0.5) && near(t.last, g0.last, 0.02) && near(t.r, R, 0.1) && w && near(w.s, 40, 0.5) && w.dx > 0.99 && near(w.r, THROW.wide * R, 0.2) && P.found.has('throw'), { hint, t, w });
    keep(1000, [1, 0], 1);
    const t1 = pulses().find(b => b.kind === 4 && b.mode === 2), w1 = pulses().find(b => b.kind === 1 && b.mode === 0);
    check('... it flies east at 40 m/s, its wind with it', t1 && near(t1.x - t.x, 40, 3) && w1 && near(w1.x, t1.x, 0.5), { t, t1, w1 });
    keep(500, [0, 1], 0);
    const t2 = pulses().find(b => b.kind === 4 && b.mode === 2), w2 = pulses().find(b => b.kind === 1 && b.mode === 0);
    check('... the thumb turned up, barely slid: it turns north at 20 m/s, and its wind blows north', t2 && near(t1.z - t2.z, 10, 2) && near(t2.x, t1.x, 2) && w2 && w2.dz < -0.99 && near(w2.s, 20, 0.5), { t1, t2, w2 }); }
  letGo();
  check('... the thumb lifted: it flies on, and nothing bursts yet', pulses().some(b => b.kind === 4 && b.mode === 2) && !pulses().some(b => b.kind === 15) && P.active === -1, pulses());
  idle(20);
  check('... still flying at 2.5 s', pulses().some(b => b.kind === 4 && b.mode === 2), pulses());
  idle(6);
  check('... at 2.6 s it has flown its course: the gather is gone and a ring of force runs out where it stopped', !pulses().some(b => b.kind === 4) && pulses().some(b => b.kind === 15), pulses());
  idle(60);
  check('... and nothing of it is left', pulses().length === 0, pulses());
  fresh(); press(GRAVITY, 0.5, 2600); keep(500); keep(600, [1, 0], 1);
  check('a gather hardly past full, then slid: a pull sideways, as ever (nothing thrown)', hint === 'Pull' && !P.sent && pulses().length === 0, { hint, p: pulses() });
  letGo(); idle(60);
  // the moon patch
  fresh(); press(GRAVITY, 0.5, 300); keep(2500, [0, 1], 1);
  check('a lift held at the rim: full', hint === 'Lift' && P.charge > 0.95 && B(0).mode === 3 && B(0).last === -1, { hint, b: B(0) });
  letGo();
  { const m = pulses().find(b => b.kind === 4);
    check('... let go at full: a moon patch is left: a quarter of the weight over the area (gravity mode 0, last -1)', m && m.mode === 0 && near(m.s, 1 - MOON.weight, 0.01) && m.last === -1 && near(m.r, R, 0.1) && P.found.has('moon'), m);
    idle(30 * 5); const m1 = pulses().find(b => b.kind === 4);
    check('... still there five seconds on, as light', m1 && near(m1.s, 0.75, 0.01), m1);
    idle(30 * 2); const m2 = pulses().find(b => b.kind === 4);
    check('... fading at seven', m2 && m2.s < 0.45 && m2.s > 0.2, m2);
    idle(40); check('... gone after eight', !pulses().some(b => b.kind === 4), pulses()); }
  fresh(); press(GRAVITY, 0.5, 300); keep(2500, [0, 1], 0.5); letGo();
  check('a lift at half strength let go: no moon patch', !pulses().some(b => b.kind === 4), pulses());
  // the black hole led
  fresh(); press(GRAVITY, 0, 2600);
  check('a gather on the smallest area collapses into a black hole at the aim', P.hole.on && near(P.hole.x, 500, 0.1) && near(P.hole.z, 470, 0.1), P.hole);
  aim.x = 560; keep(2000);
  check('... held on, the aim moved 60 m east: it is led that way at 6 m/s', hint === 'Black hole: led' && near(P.hole.x - 500, 12, 1.5) && near(P.hole.z, 470, 0.5) && P.found.has('steer'), { hint, x: P.hole.x, z: P.hole.z });
  { const age = P.hole.age; keep(2000);
    check('... and lives at half its pace while it is led', near(P.hole.age - age, 1, 0.1), { age, now: P.hole.age }); }
  letGo();
  { const x = P.hole.x, age = P.hole.age; idle(60);
    check('... let go: it stays where it is and runs its course at its own pace', P.hole.on && near(P.hole.x, x, 0.01) && near(P.hole.age - age, 2, 0.1), { x, now: P.hole.x, age, a: P.hole.age }); }
  idle(300); check('... and is gone in its time', !P.hole.on, P.hole);
  check('the tips for gravity: the throw, the black hole led, the moon patch', NEWS[GRAVITY].map(q => q[0]).join() === 'throw,steer,moon', NEWS[GRAVITY]);
  aim.x = 500; fresh(); }

// ---- FIRE: the firestorm (heat held past full where the ground burns), steam (heat held on water)
{ fresh(); const R = radiusOf(0.5, FIRE), whirl = () => pulses().find(b => b.kind === 1 && b.mode === 1);
  press(FIRE, 0.5, 2600); keep(3000);
  check('heat held past full on ground that does not burn: heat, as ever', hint === 'Heat' && P.over === 0 && pulses().length === 0 && B(0).kind === 2, { hint, over: P.over, p: pulses() });
  P.aimIs.fire = 0.6; keep(1000);
  check('... the ground catches fire: a firestorm begins, a whirl at the aim beside the heat', hint === 'Firestorm' && whirl() && near(whirl().x, 500, 3) && near(whirl().z, 470, 3) && B(0).kind === 2 && P.found.has('firestorm'), { hint, w: whirl(), b: B(0) });
  keep(2500);
  check('... full three seconds on: 36 m/s, and 1.6 times as wide as it began', hint === 'Firestorm: full' && near(whirl().s, 36, 0.5) && near(whirl().r, Math.max(FIRESTORM.wide * R, FIRESTORM.least) * 1.6, 0.3), { hint, w: whirl() });
  check('the powers ask the simulation what the firestorm stands on', P.watch.on && P.watch.tag === 'firestorm' && near(P.watch.x, whirl().x, 0.1), P.watch);
  P.watch.fire = 0.6; letGo(); P.aimIs.fire = 0;
  check('let go: the heat is gone, the firestorm stays', B(0).s === 0 && whirl() && P.active === -1, { b: B(0), w: whirl() });
  idle(30 * 10);
  check('... ten seconds on, fire still under it: it turns as it did (it lives on what burns)', whirl() && near(whirl().s, 36, 1), whirl());
  P.watch.fire = 0; idle(30 * 3);
  check('... the fire under it out: it fades', whirl() && whirl().s < 30 && whirl().s > 3, whirl());
  idle(30 * 3);
  check('... and is gone within five seconds', !whirl(), pulses());
  fresh(); P.aimIs.fire = 0.6; P.watch.fire = 0.6; press(FIRE, 0.5, 2600); keep(4000); letGo(); idle(30 * 23);
  check('fed without end, it still turns at 23 s ...', !!whirl(), pulses());
  idle(30 * 9);
  check('... and is gone by 32 s (25 s is its longest)', !whirl(), pulses());
  fresh(); P.aimIs.fire = 0.6; press(FIRE, 0.5, 2600); keep(2000); keep(600, [1, 0], 1);
  check('a firestorm, then the thumb slid: driven fire as ever, and the firestorm is left to itself', hint === 'Driven fire' && !P.sent && whirl() && B(0).kind === 2 && B(0).dx > 0.99, { hint, w: whirl(), b: B(0) });
  letGo(); idle(300);
  fresh(); P.aimIs.water = 0.5; press(FIRE, 0.5, 2600);
  { const f = fogs();
    check('heat held on water: steam, puffs of fog just outside the heated area', hint === 'Heat: steam' && f.length >= 2 && f.every(q => Math.hypot(q.x - 500, q.z - 470) > R) && P.found.has('steam'), { hint, f }); }
  letGo(); idle(60);
  fresh(); P.aimIs.water = 0.5; press(FIRE, 0.5, 600); keep(1500, [1, 0], 0.3);
  check('weak or driven heat on water makes no steam', fogs().length === 0, fogs());
  letGo(); idle(60);
  check('the tips for fire: the firestorm, steam', NEWS[FIRE].map(q => q[0]).join() === 'firestorm,steam', NEWS[FIRE]);
  fresh(); }

console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
