// The powers' own logic, without the game: feeds it thumbs and reads the brushes it writes.
// Run: node tools/tests/powers.test.mjs
import { Powers, radiusOf, areaFor, sizeLabel, WHOLE, WIDE, BANK, CRUSH_REACH, LIMIT, NAMES, STORM, STORM_FLOATS, STORM_SLOTS, GUST, WIND, FIRE, WATER, GRAVITY, ICE, LIGHTNING, MIST, BLOOM, TIME, SPACE, SWORD, timeSide, GATHER, gatherReach, BEND, freezeSpread, FREEZE_SPREAD } from '../../src/game/powers.js';
import { Player } from '../../src/game/player.js';
import { BENDW, bendSide } from '../../src/game/bendwarp.js';
const brushes = new Float32Array(96), P = new Powers(brushes);
const player = { x: 500, z: 500 }, aim = { x: 500, y: 3, z: 470 }, yaw = 0;       // looking north (-z)
const input = { sel: 0, area: 0.2, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const B = k => ({ x: brushes[k * 12], z: brushes[k * 12 + 1], r: +brushes[k * 12 + 2].toFixed(1), kind: brushes[k * 12 + 3], dx: +brushes[k * 12 + 4].toFixed(2), dz: +brushes[k * 12 + 5].toFixed(2), s: +brushes[k * 12 + 6].toFixed(3), mode: brushes[k * 12 + 7], last: +brushes[k * 12 + 11].toFixed(2), exact: brushes[k * 12 + 6] });       // (exact: the strength, unrounded)
// hold a power for `ms`, with the thumb slid (dx right, dy up) or not; returns the brush near the end and the form's name
function hold(sel, area, ms, dir, str) {
  input.sel = sel; input.area = area; const c = input.cast;
  c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0; c.mag = c.peak = str === undefined ? 1 : str;
  let hint = '', b = null;
  for (let t = 0; t <= ms; t += 33.3) { c.heldMs = t; hint = P.update(1 / 30, input, player, aim, yaw, 3072) || hint; c.pressed = false; b = B(0); }
  const reticle = { ...P.reticle }, sky = Array.from(P.storms.slice(36, 48)).map(v => +v.toFixed(4)), fall = P.falls[3];
  c.down = false; c.released = true; P.update(1 / 30, input, player, aim, yaw, 3072); c.released = false;
  return { form: hint, b, reticle, sky, fall };
}
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;
let r;
r = hold(0, 0.2, 2600, [0, 1]); check('wind sent away: a stream north at storm speed', r.form === 'Wind' && r.b.kind === 1 && r.b.mode === 0 && r.b.dz < -0.99 && r.b.s > 40 && Math.abs(r.b.r - radiusOf(0.2)) < 0.1, r);
r = hold(0, 0.2, 1500, [1, 0]); check('wind sent right: east', r.b.dx > 0.99 && Math.abs(r.b.dz) < 0.01 && r.reticle.arrow > 0, r);
r = hold(0, 0.2, 1500); check('wind, thumb still: a whirl', r.form === 'Whirl' && r.b.mode === 1 && r.reticle.arrow === 0, r);
r = hold(1, 0.2, 2600); check('fire: heat over the area', r.form === 'Heat' && r.b.kind === 2 && r.b.s > 2500 && r.b.dx === 0, r);
r = hold(1, 0.2, 1500, [-1, 0]); check('fire sent left: driven west', r.form === 'Driven fire' && r.b.dx < -0.99, r);
r = hold(2, 0.2, 2600); check('water: pours', r.form === 'Pour' && r.b.kind === 3 && r.b.s > 0.8 && r.b.s < 1.5, r);
r = hold(2, 0.2, 1500, [0, -1]); check('water sent toward the eye: a surge south', r.form === 'Surge' && r.b.dz > 0.99, r);
r = hold(2, areaFor(LIMIT, 2), 2600); check('water at 50 m: still a pour, at the aim, gentler per square metre (as before it was wide)', r.form === 'Pour' && r.b.kind === 3 && r.b.x === 500 && r.b.z === 470 && Math.abs(r.b.r - LIMIT) < 0.1 && r.b.s > 0.1 && r.b.s < 0.13, r);
r = hold(0, 1.0, 2600, [0, 1]); check('the wind covers the whole map', r.b.x === 1536 && r.b.z === 1536 && r.b.r > 5000 && r.reticle.r === 0, r);
// water beyond 50 m: rain from the sky (a brush of kind 7), a flood when sent one way, a cloudburst when tapped
r = hold(2, areaFor(300, 2), 2600); check('water at 300 m, thumb still: rain over the area, about 25 mm a second at full', r.form === 'Rain' && r.b.kind === 7 && r.b.x === 500 && r.b.z === 470 && Math.abs(r.b.r - 300) < 1 && r.b.s > 0.02 && r.b.s < 0.03 && r.b.dx === 0 && r.b.dz === 0 && r.reticle.r > 299, r);
check('... it rains the one way the storms do: slot 3 of the sky\'s list (over the area, the power\'s use as its call, held, kind 1) and its fall straight down', r.sky[0] === 500 && r.sky[1] === 470 && near(r.sky[2], 300, 1) && r.sky[10] > 0.95 && r.sky[8] === 1 && r.sky[11] === 1 && near(r.fall, r.b.exact, 1e-7), r);
{ let k = 0; for (let i = 0; i < 30 * 4; i++) { P.update(1 / 30, input, player, aim, yaw, 3072); if (P.falls[3] > 0) k++; }
  check('... let go, it eases off over three seconds and the slot empties', k > 80 && k < 95 && P.falls[3] === 0 && P.storms[36 + 3] === 0, { k }); }
r = hold(2, 1.0, 2600); check('water over the whole map: a cloudburst of about 6 mm a second, about the middle of the map, no ring', r.form === 'Rain' && r.b.kind === 7 && r.b.x === 1536 && r.b.z === 1536 && r.b.r > 5000 && r.b.s > 0.005 && r.b.s < 0.007 && r.b.last > 0.95 && r.reticle.r === 0, r);
r = hold(2, areaFor(1500, 2) - 0.001, 2600); check('... and as much at 1500 m as over the whole map', r.b.kind === 7 && r.b.r < 1500 && r.b.r > 1450 && r.b.s > 0.005 && r.b.s < 0.007, r);
r = hold(2, 1.0, 330); check('... held only a moment: a drizzle (under a fifth of a millimetre a second: it only wets)', r.b.kind === 7 && r.b.exact > 0 && r.b.exact < 0.0002, r);
{ const rates = [60, 100, 200, 400, 800, 1500].map(m => hold(2, areaFor(m, 2) - 1e-6, 2600).b.s), pour = hold(2, areaFor(LIMIT, 2), 2600).b.s;
  check('the fall per square metre eases off steadily with the size, with no jump where pour turns to rain', rates.every((v, k) => v < (k ? rates[k - 1] : pour) && v > 0.4 * (k ? rates[k - 1] : pour)), [pour, ...rates]); }
r = hold(2, areaFor(300, 2), 2600, [1, 0]); check('water at 300 m sent east: a flood: water poured over the area and driven east, under half as hard as a small surge', r.form === 'Surge' && r.b.kind === 3 && r.b.dx > 0.4 && r.b.dx < 0.5 && Math.abs(r.b.dz) < 0.01 && r.b.s > 0.02 && r.b.s < 0.03, r);
r = hold(2, 1.0, 1500, [1, 0], 0.05); check('... slid a hair over the whole map: a trickle, driven gently (and still a way: over a tenth)', r.b.kind === 3 && r.b.dx > 0.12 && r.b.dx < 0.2 && r.b.exact > 0 && r.b.exact < 0.0003, r);
r = hold(2, 0.2, 1500, [1, 0]); check('a small surge drives as hard as ever', r.b.kind === 3 && r.b.dx > 0.99, r);
r = hold(3, 0.2, 2600); check('gravity, thumb still: gather', r.form === 'Gather' && r.b.mode === 2, r);
r = hold(3, 0.2, 2600, [0, 1]); check('gravity, thumb up: lift', r.form === 'Lift' && r.b.mode === 3 && r.b.last === -1 && r.b.s > 2.5, r);
r = hold(3, 0.2, 2600, [0, -1]); check('gravity, thumb down: crush', r.form === 'Crush' && r.b.last === 1 && r.b.s > 5, r);
r = hold(3, 0.2, 2600, [1, 0]); check('gravity, thumb right: pull east', r.form === 'Pull' && r.b.dx > 20 && Math.abs(r.b.last) < 0.01, r);
// crushing reaches 50 m at most
r = hold(3, 1.0, 2600, [0, -1]); check('crush with the slider at the top: 50 m, at the aim', Math.abs(r.b.r - CRUSH_REACH) < 0.1 && r.b.x === 500 && r.b.z === 470 && r.form === 'Crush', r);
r = hold(3, 0.5, 2600, [0, 1]); check('a lift half way up the slider: 14 m', Math.abs(r.b.r - radiusOf(0.5, 3)) < 0.1 && r.b.r > 13 && r.b.r < 15, r);
// a wind let go blows on and dies away
for (let i = 0; i < 40; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
r = hold(0, 0.2, 2600, [0, 1]);
const lingering = [1, 2, 3, 4, 5, 6, 7].map(B).find(b => b.kind === 1 && b.mode === 0);
check('a wind let go blows on', !!lingering && lingering.s > 30 && lingering.dz < -0.99, [1, 2, 3, 4, 5, 6, 7].map(B));
for (let i = 0; i < 260; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
check('... and has died away nine seconds later', ![1, 2, 3, 4, 5, 6, 7].map(B).some(b => b.kind === 1), [1, 2, 3, 4, 5, 6, 7].map(B));
// a whirl with a wind blown through it weakens
r = hold(0, 0.2, 2600, [1, 0]);                                   // a wind east, let go: it lingers
{
  input.sel = 0; input.area = 0.2; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false;
  for (let t = 0; t <= 2600; t += 33.3) { c.heldMs = t; P.update(1 / 30, input, player, aim, yaw, 3072); c.pressed = false; }
  const w = B(0);
  check('a whirl held in a lingering wind is weakened by it', w.kind === 1 && w.mode === 1 && w.s < 30 && w.s > 3, w);
  c.down = false; c.released = true; P.update(1 / 30, input, player, aim, yaw, 3072); c.released = false;
  for (let i = 0; i < 300; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
}
// ice
r = hold(4, 0.2, 2600); check('ice, thumb still: it grows over the area, to a set height (at FREEZE_SPREAD.slow of the old rate)', r.form === 'Freeze' && r.b.kind === 5 && r.b.s > 0.5 && r.b.last > 1, r);
// (a freeze spreads from the aim: the owner on build 933, "slow down the freeze it freezes everything make it a gradual thing")
{ const rs = []; input.sel = 4; input.area = areaFor(300, 4); const c = input.cast; for (let k = 0; k < 30; k++) P.update(1 / 30, input, player, aim, yaw, 3072); c.down = true; c.pressed = true; c.hasDir = false; c.dx = c.dy = 0; c.mag = c.peak = 1;
  for (let f = 0; f <= 180; f++) { c.heldMs = f * 33.3; P.update(1 / 30, input, player, aim, yaw, 3072); c.pressed = false; if (f === 15 || (f % 30 === 0 && f > 0)) rs.push(+B(0).r.toFixed(1)); }
  c.down = false; c.released = true; P.update(1 / 30, input, player, aim, yaw, 3072); c.released = false;
  check('a 300 m freeze spreads from the aim: under a quarter of it in its first half second, all of it by about 5 s, never shrinking', rs[0] < 75 && rs[1] > rs[0] && rs[2] > rs[1] && rs[4] < 295 && Math.abs(rs[6] - 300) < 1 && rs.every((v, k) => k === 0 || v >= rs[k - 1]) && near(freezeSpread(300), 1.6 + 300 / 90, 1e-6), rs); }
r = hold(4, 0.4, 2600, [1, 0]); check('ice sent right: a wall east of the aim', r.form === 'Ice wall' && r.b.kind === 5 && r.b.x > 520 && Math.abs(r.b.z - 470) < 0.5 && r.b.r < radiusOf(0.4, 4), r);
// ice beyond 50 m: thin on the land, the whole map at the top of the slider, a long wall, a cold snap
r = hold(4, areaFor(LIMIT, 4), 2600); check('ice at 50 m: a mound up to 9 m, as before it was wide', r.form === 'Freeze' && r.b.kind === 5 && Math.abs(r.b.r - LIMIT) < 0.1 && near(r.b.last, 9, 0.05) && r.b.x === 500, r);
r = hold(4, areaFor(300, 4), 6000); check('ice at 300 m: the land takes under a fifth of a metre of ice, the deep cold all of it', r.form === 'Freeze' && r.b.kind === 5 && Math.abs(r.b.r - 300) < 1 && r.b.last > 0.1 && r.b.last < 0.2 && r.b.mode > 0.95 && r.b.s > 0.2 * FREEZE_SPREAD.slow, r);
r = hold(4, 1.0, 9600); check('ice over the whole map: about its middle, a glaze of a few centimetres on the land, no ring', r.form === 'Freeze' && r.b.kind === 5 && r.b.x === 1536 && r.b.z === 1536 && r.b.r > 5000 && r.b.last > 0.03 && r.b.last <= 0.05 && r.b.s > 0.1 * FREEZE_SPREAD.slow && r.reticle.r === 0, r);
{ const caps = [50, 70, 100, 200, 400, 800, 1500].map(m => hold(4, areaFor(m, 4) - 1e-6, 2600).b.last);
  check('the ice a freeze may grow sinks steadily with its size beyond 50 m, with no jump', caps.every((v, k) => !k || (v < caps[k - 1] + 1e-6 && v > 0.15 * caps[k - 1])) && caps[0] > 8.9, caps); }
r = hold(4, areaFor(300, 4), 2600, [1, 0]); check('an ice wall at 300 m: 300 m long from the aim, 30 m thick, 12 m high, growing as fast as one of 50 m', r.form === 'Ice wall' && near(r.b.x, 800, 0.5) && Math.abs(r.b.z - 470) < 0.5 && near(r.b.r, 15, 0.01) && near(r.b.last, 12, 0.05) && near(brushes[8], 500, 1e-3) && near(r.b.s, hold(4, areaFor(LIMIT, 4), 2600, [1, 0]).b.s, 1e-3), r);
r = hold(4, 1.0, 2600, [0, 1]); check('an ice wall over the whole map: 1500 m long, from the aim (not from the middle of the map)', r.form === 'Ice wall' && near(r.b.x, 500, 0.5) && near(r.b.z, 470 - 1500, 0.5) && near(r.b.r, 15, 0.01), r);
r = hold(4, areaFor(LIMIT, 4), 2600, [1, 0]); check('an ice wall at 50 m is what it was: 50 m long, 15 m to each side', near(r.b.x, 550, 0.5) && near(r.b.r, 15, 0.05) && near(r.b.last, 12, 0.05), r);
// the gather builds for as long as it is held (GATHER): harder, further, a growing mark; let go, a ring runs out
r = hold(3, 0.2, 2600); check('a gather just come to its full strength: about 34 m/s2, hardly any might yet, the mark its area', near(r.b.s, 34, 2) && r.b.last < 0.05 && near(r.reticle.r, radiusOf(0.2, GRAVITY), 0.6) && near(gatherReach(r.b.r, r.b.last), 1.3 * r.b.r, 1), r);
{ const a = hold(3, 0.2, 2400 + 3500), b = hold(3, 0.2, 2400 + 7500), R = radiusOf(0.2, GRAVITY);
  check('held 3.5 s on: a great gather, half built: about 1.6 times as hard, the mark about 1.8 times as wide', a.form === 'Great gather' && near(a.b.last, 0.5, 0.06) && near(a.b.s, 34 * 1.6, 3) && near(a.reticle.r, R * 1.8, R * 0.1), a);
  check('held 7.5 s on: full: 2.2 times as hard (75 m/s2), reaching 2.6 times its area, and the mark shows it', b.form === 'Great gather: full' && b.b.last === 1 && near(b.b.s, 74.8, 0.1) && near(gatherReach(b.b.r, b.b.last), 2.6 * R, 0.1) && near(b.reticle.r, 2.6 * R, 0.1), b);
  const ring = [1, 2, 3, 4, 5, 6, 7].map(B).find(q => q.kind === 15);
  check('... let go: a ring of force runs out from its middle, and the hint says so', !!ring && ring.x === 500 && ring.z === 470 && near(ring.s, 0.3, 0.02) && P.hint === 'Gather let go' && P.might === 0, { ring, hint: P.hint });
  for (let i = 0; i < 60; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
  const c = hold(3, 0.2, 2600); check('... the next gather starts from nothing again', c.form === 'Gather' && c.b.last < 0.05, c);
  for (let i = 0; i < 60; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
  check('a gather let go before it built anything sends no ring', ![1, 2, 3, 4, 5, 6, 7].map(B).some(q => q.kind === 15 && q.s > 0), [1, 2, 3, 4, 5, 6, 7].map(B)); }
{ const full = hold(3, 1.0, 2400 + 7500); for (let i = 0; i < 60; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
  check('the widest gather held to the full reaches 130 m; the black hole pulls from further still (140 m)', near(gatherReach(full.b.r, full.b.last), 130, 0.5) && P.hole.reach > 130, { r: full.b.r, last: full.b.last, hole: P.hole.reach }); }
// the black hole: a gather held on the smallest area
r = hold(3, 0.2, 4000); check('a gather at 15 m held 4 s stays a gather', r.form === 'Gather' && !P.hole.on, { form: r.form, hole: P.hole.on });
{
  input.sel = 3; input.area = 0; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false;
  let born = -1, forms = new Set();
  for (let t = 0; t <= 3600; t += 33.3) { c.heldMs = t; forms.add(P.update(1 / 30, input, player, aim, yaw, 3072)); c.pressed = false; if (P.hole.born) born = t; }
  check('a gather at 4 m held: a black hole at once (the smallest size held is the Black hole: powers2.test.mjs)', born > 200 && born < 400 && P.hole.on && P.hole.x === 500 && P.hole.z === 470, { born, forms: [...forms] });
  c.down = false; c.released = true; P.update(1 / 30, input, player, aim, yaw, 3072); c.released = false;
  let maxPull = 0, flashed = 0, lasted = 0;
  for (let i = 0; i < 600 && P.hole.on; i++) { P.update(1 / 30, input, player, aim, yaw, 3072); maxPull = Math.max(maxPull, P.hole.pull); flashed = Math.max(flashed, P.hole.flash); lasted++; }
  check('... it runs its course by itself, flashes and is gone', maxPull > 0.99 && flashed > 0.9 && !P.hole.on && lasted > 350 && lasted < 480 && P.hole.pull === 0, { maxPull, flashed, lasted });
}
// the meter: how far the thumb has slid is how much of the power is used
r = hold(0, 0.2, 1500, [0, 1], 0.05); check('wind, slid a hair: a breath (under 6 m/s)', r.form === 'Wind' && r.b.s > 3 && r.b.s < 6, r);
r = hold(0, 0.2, 1500, [0, 1], 0.5); check('wind, slid half way: half a storm', r.b.s > 20 && r.b.s < 28, r);
r = hold(1, 0.2, 1500, [0, 1], 0.05); check('fire, slid a hair: warmth, a fiftieth of the full heat', r.form === 'Driven fire' && r.b.s > 20 && r.b.s < 80, r);
{ const full = hold(1, 0.2, 1500, [0, 1], 1).b.s; check('fire, slid all the way: all of it', full > 3000, full); }
r = hold(2, 0.2, 1500, [0, 1], 0.05); check('water, slid a hair: a trickle', r.b.s > 0.01 && r.b.s < 0.05, r);
r = hold(3, 0.2, 1500, [0, 1], 0.1); check('lift, slid a little: a tenth of it', r.form === 'Lift' && r.b.s > 0.2 && r.b.s < 0.4, r);
r = hold(3, 0.2, 1500, [0, -1], 0.5); check('crush, slid half way: half of it', r.form === 'Crush' && r.b.s > 2.4 && r.b.s < 3.1, r);
r = hold(4, 0.2, 1500, [1, 0], 0.1); check('ice wall, slid a little: thin, and the brush says how little', r.form === 'Ice wall' && r.b.mode > 0.05 && r.b.mode < 0.15, r);
r = hold(0, 0.2, 500); check('held still, it builds up with time: little after half a second', r.form === 'Whirl' && r.b.s < 14, r);
for (let i = 0; i < 300; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
// a flick: as much of it as the flick was long
{
  const flick = (sel, str) => { input.sel = sel; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; c.mag = c.peak = 0; P.update(1 / 30, input, player, aim, yaw, 3072);
    c.pressed = false; c.down = false; c.released = true; c.heldMs = 120; c.hasDir = true; c.dx = 0; c.dy = 1; c.mag = c.peak = str; const h = P.update(1 / 30, input, player, aim, yaw, 3072); c.released = false; c.hasDir = false;
    const got = [1, 2, 3, 4, 5, 6, 7].map(B).filter(b => b.kind > 0).sort((a, b) => b.s - a.s)[0]; for (let i = 0; i < 300; i++) P.update(1 / 30, input, player, aim, yaw, 3072); return { h, got }; };
  const a = flick(0, 0.1), b = flick(0, 1);
  check('wind flicked a little: a puff; flicked far: a gust', a.h === 'Gust' && a.got.s < 14 && b.got.s > 50 && b.got.dz < -0.99, { a, b });
}
// a tap
input.sel = 0; input.cast.down = true; input.cast.pressed = true; input.cast.heldMs = 0; P.update(1 / 30, input, player, aim, yaw, 3072);
input.cast.pressed = false; input.cast.down = false; input.cast.released = true; input.cast.heldMs = 120; const hint = P.update(1 / 30, input, player, aim, yaw, 3072); input.cast.released = false;
check('wind tapped: a gust that rings on', hint === 'Gust' && P.tapped === 0 && [1, 2, 3, 4, 5, 6, 7].map(B).some(b => b.kind === 1 && b.s > 40), [1, 2, 3, 4, 5, 6, 7].map(B));
for (let i = 0; i < 30; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
check('... and dies away', ![1, 2, 3, 4, 5, 6, 7].map(B).some(b => b.kind === 1 && b.s > 40), [1, 2, 3, 4, 5, 6, 7].map(B));
for (let i = 0; i < 60; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
input.sel = 4; input.cast.down = true; input.cast.pressed = true; input.cast.heldMs = 0; P.update(1 / 30, input, player, aim, yaw, 3072);
input.cast.pressed = false; input.cast.down = false; input.cast.released = true; input.cast.heldMs = 100; const hint2 = P.update(1 / 30, input, player, aim, yaw, 3072); input.cast.released = false;
check('ice tapped: a burst', hint2 === 'Ice burst' && [1, 2, 3, 4, 5, 6, 7].map(B).some(b => b.kind === 5), [1, 2, 3, 4, 5, 6, 7].map(B));
check('size labels', sizeLabel(0) === '4 m' && sizeLabel(0.2) === '15 m' && sizeLabel(WHOLE) === 'whole map' && sizeLabel(0.9).endsWith(' m'), [sizeLabel(0), sizeLabel(0.2), sizeLabel(0.5), sizeLabel(0.9), sizeLabel(1)]);
// (which powers are wide is the table WIDE in powers.js: all but gravity, fire and space)
check('every power that is not wide: 4 m to 50 m, never the whole map', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(p => !WIDE[p]).every(p => sizeLabel(0, p) === '4 m' && sizeLabel(1, p) === '50 m' && sizeLabel(WHOLE, p) !== 'whole map'), [1, 5, 9].map(p => [sizeLabel(0, p), sizeLabel(0.5, p), sizeLabel(1, p)]));
check('every wide power: 4 m to 1500 m, then the whole map', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(p => WIDE[p]).every(p => sizeLabel(0, p) === '4 m' && sizeLabel(0.94, p) === '1400 m' && sizeLabel(WHOLE, p) === 'whole map' && sizeLabel(1, p) === 'whole map'), [0, 5].map(p => [sizeLabel(0, p), sizeLabel(0.94, p), sizeLabel(1, p)]));
check('the wind, the water, the ice, the storm, the mist, bloom and time are wide; gravity, fire and space are not', WIDE[WIND] && WIDE[WATER] && WIDE[ICE] && WIDE[LIGHTNING] && WIDE[MIST] && WIDE[BLOOM] && WIDE[TIME] && !WIDE[GRAVITY] && !WIDE[FIRE] && !WIDE[SPACE], WIDE);
check('areaFor is radiusOf the other way round (wide powers and the others)', [WIND, WATER, ICE, FIRE, GRAVITY].every(p => [4, 13, 50].every(m => near(radiusOf(areaFor(m, p), p), m, 1e-6))) && near(radiusOf(areaFor(700, WATER), WATER), 700, 1e-6) && areaFor(1e5, ICE) < WHOLE && sizeLabel(areaFor(1e5, ICE), ICE) !== 'whole map' && areaFor(1e5, FIRE) === 1, [areaFor(50, WATER), areaFor(50, FIRE), areaFor(700, WATER)]);

// ---- the newer five: lightning, mist, bloom, time, space; and how they meet the others
const ALL = [1, 2, 3, 4, 5, 6, 7];
const pulses = () => ALL.map(B).filter(b => b.kind > 0);
const step = () => P.update(1 / 30, input, player, aim, yaw, 3072);
const idle = n => { for (let i = 0; i < n; i++) step(); };
// (the checks of mist and time below were written when they reached 50 m at most: they are cast at the same metres
// still, the 14 m of the middle of that slider; their wide forms have their own checks further down)
const M14 = WHOLE * Math.log(Math.sqrt(LIMIT / 4)) / Math.log(1500 / 4);
const tap = (sel, area = WIDE[sel] && sel !== WIND ? M14 : 0.5) => { input.sel = sel; input.area = area; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; c.mag = c.peak = 1; step();
  c.pressed = false; c.down = false; c.released = true; c.heldMs = 120; const h = step(); c.released = false; return h; };
// press and keep holding (keep: for so many more ms), then let go
const press = (sel, area, dir, str) => { input.sel = sel; input.area = area; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0; c.mag = c.peak = str === undefined ? 1 : str; step(); c.pressed = false; };
const keep = ms => { const c = input.cast, t0 = c.heldMs; for (let t = 33.3; t <= ms; t += 33.3) { c.heldMs = t0 + t; step(); } };
const letGo = () => { const c = input.cast; c.down = false; c.released = true; const h = step(); c.released = false; c.hasDir = false; return h; };
const puffs = () => { const o = []; for (let k = 0; k < 8; k++) if (P.fogs[k * 4 + 3] > 0) o.push({ x: +P.fogs[k * 4].toFixed(2), z: +P.fogs[k * 4 + 1].toFixed(2), r: +P.fogs[k * 4 + 2].toFixed(2), d: +P.fogs[k * 4 + 3].toFixed(3), rise: +P.fogRise[k].toFixed(2) }); return o; };
const at = (x, z) => { aim.x = x; aim.z = z; };
const lastBolt = () => P.thunder[P.thunder.length - 1];

check('eleven powers, named, in this order (the sixth is the Storm, the Sword last)', NAMES.join() === 'Wind,Fire,Water,Gravity,Ice,Storm,Mist,Bloom,Time,Space,Sword' && SWORD === 10 && WIND === 0 && FIRE === 1 && WATER === 2 && GRAVITY === 3 && ICE === 4 && LIGHTNING === 5 && MIST === 6 && BLOOM === 7 && TIME === 8 && SPACE === 9, NAMES);
P.reset(); at(500, 470);

// ---- the storm power (LIGHTNING inside the code)
// the storms as the sky and the simulation are told them
const storms = () => { const o = []; for (let k = 0; k < STORM_SLOTS; k++) { const j = k * STORM_FLOATS, a = P.storms; if (a[j + 3] > 0) o.push({ x: +a[j].toFixed(2), z: +a[j + 1].toFixed(2), r: +a[j + 2].toFixed(1), s: +a[j + 3].toFixed(3), grown: +a[j + 4].toFixed(3), age: +a[j + 5].toFixed(2), left: +a[j + 6].toFixed(3), secs: +a[j + 7].toFixed(1), held: a[j + 8], whole: a[j + 9], rain: +a[j + 10].toFixed(3), kind: a[j + 11] }); } return o; };
const gusts = () => [0, ...ALL].map(B).filter(b => b.kind === 1 && b.mode === GUST);
const R6 = radiusOf(0.6, LIGHTNING);
{ let strikes = 0, s1 = 0, m1 = 0; press(LIGHTNING, 0.6);
  for (let t = 0; t <= 6000; t += 33.3) { input.cast.heldMs = t; step(); strikes += P.thunder.length; if (Math.abs(t - 1240) < 17) { s1 = storms()[0].s; m1 = P.charge; } }
  const st = storms(), form = P.form, meter = P.charge, g = B(0);
  check('the storm held: a storm at the aim, as wide as the slider says (169 m, shown as 150 m), with several bolts', form === 'Storm' && st.length === 1 && st[0].x === 500 && st[0].z === 470 && near(st[0].r, R6, 0.5) && near(R6, 169, 1) && sizeLabel(0.6, LIGHTNING) === '150 m' && st[0].held === 1 && st[0].whole === 0 && st[0].left === 1 && strikes >= 4, { form, st, strikes, R6 });
  check('... it builds while held: a fifth of its strength at first, all of it after five seconds; the meter shows it', near(s1, STORM.low + 0.8 / STORM.build, 0.02) && near(m1, s1, 1e-6) && st[0].s === 1 && meter === 1, { s1, m1, st, meter });
  check('... the old rain call is left alone for other powers (the storms go by Powers.storms)', P.sky.rain === 0, P.sky);
  check('... its gusts are the held brush: a wind over half as wide again, marked as a storm\'s', g.kind === 1 && g.mode === GUST && near(g.r, 1.5 * R6, 0.5) && g.s >= 5 && g.s <= 25 && g.last === 0.3, g);
  letGo();
  const free = storms(), gp = gusts();
  check('... the sky is told what it has grown to, the life it would have if let go now, and its rain (a 169 m storm: 0.71 of a wide one\'s)', st[0].grown === 1 && st[0].secs === 120 && near(st[0].rain, 0.35 + 0.65 * (R6 - 4) / 296, 0.005) && st[0].kind === 0, st);
  { const k = [1, 2, 3, 4, 5, 6, 7].find(i => B(i).kind === 1 && B(i).mode === GUST), above = [1, 2, 3, 4, 5, 6, 7].filter(i => i > k && B(i).kind === 0);
    check('... its gusts take the last free brush, so that winds let go before them keep their order (the sky\'s push follows it)', k > 0 && above.length === 0, { k, above }); }
  check('let go, it stays: a storm by itself, with two minutes to live and its gusts in a brush of their own', free.length === 1 && free[0].held === 0 && free[0].s === 1 && free[0].left > 0.99 && near(free[0].secs, 120, 0.1) && B(0).kind === 0 && gp.length === 1 && near(gp[0].r, 1.5 * R6, 0.5) && P.active === -1, { free, gp, b0: B(0) });
  let later = 0; for (let i = 0; i < 30 * 60; i++) { step(); later += P.thunder.length; }
  const mid = storms();
  check('... a minute later it is still at full strength, where it was made (no wind), and has gone on striking (a bolt every second and a half or so)', mid.length === 1 && mid[0].s === 1 && near(mid[0].left, 0.5, 0.01) && mid[0].x === 500 && mid[0].z === 470 && later > 25 && later < 75 && near(mid[0].age, 66, 0.5), { mid, later });
  idle(30 * 36); const weak = storms();
  check('... over the last two fifths of its life it weakens (24 s from its end: half strength; what it had grown to is kept, its rain falls with it)', weak.length === 1 && near(weak[0].s, 0.5, 0.02) && near(weak[0].left, 0.2, 0.01) && near(weak[0].secs, 24, 0.5) && weak[0].grown === 1 && near(weak[0].rain, 0.5 * st[0].rain, 0.01), weak);
  idle(30 * 23); const last = storms(), gl = gusts();
  check('... its gusts die away with it', last.length === 1 && last[0].s < 0.03 && gl.length === 1 && gl[0].s < 3, { last, gl });
  idle(40);
  check('... and after two minutes it is gone, its brush with it', storms().length === 0 && gusts().length === 0, { st: storms(), g: gusts() }); }
P.reset();
{ press(LIGHTNING, 0.4); keep(1000); letGo(); const st = storms();
  check('held a second and let go: a weak storm (a third of full) that lives a minute', st.length === 1 && near(st[0].s, 0.2 + 0.8 * 0.76 / 5, 0.02) && near(P._storms[0].T, STORM.life[0] + (STORM.life[1] - STORM.life[0]) * 0.152, 2), { st, T: P._storms[0].T }); }
// several at once
P.reset();
{ const spots = [[500, 470], [800, 470], [1100, 470], [1400, 470]];
  const go = k => { player.x = spots[k][0]; at(...spots[k]); };      // (the aim reaches 150 m from the player)
  for (let k = 0; k < 3; k++) { go(k); press(LIGHTNING, 0.4); keep(1000 + 1500 * k); letGo(); idle(30); }
  const three = storms();
  check('three storms stand at once, each where it was made', three.length === 3 && three.every((q, k) => q.x === spots[k][0] && q.held === 0) && gusts().length === 3, three);
  go(3); press(LIGHTNING, 0.4); keep(500);
  const four = storms();
  check('one more takes the place of the one nearest its end (the first, the weakest)', four.length === 3 && !four.some(q => q.x === 500) && four.some(q => q.x === 1400 && q.held === 1) && gusts().length === 3, { four, g: gusts().length });
  letGo(); idle(10);
  // held where one stands: it is taken hold of again
  go(2); at(1110, 470); press(LIGHTNING, 0.4); keep(600);
  const again = storms(), mine = again.find(q => q.held === 1);
  check('the power held where a storm of about that size stands takes hold of that one again (no new storm), and builds it up', again.length === 3 && mine && near(mine.x, 1110, 5) && mine.s > three[2].s && mine.age > 5, { again, three });
  letGo(); idle(5);
  at(1110, 470); press(LIGHTNING, 0.1); keep(600);
  check('... a much smaller one held inside it is a storm of its own (it takes the place of the one nearest its end)', storms().length === 3 && storms().some(q => q.held === 1 && q.r < 10 && q.age < 1), storms());
  letGo(); player.x = 500; at(500, 470); }
// the whole map (the player in the middle of it, as the window keeps them)
P.reset(); player.x = player.z = 1536; at(1536, 1506);
{ let strikes = [], far = 0; press(LIGHTNING, 1.0);
  for (let t = 0; t <= 6000; t += 33.3) { input.cast.heldMs = t; step(); for (const b of P.thunder) strikes.push(Math.hypot(b.x - player.x, b.z - player.z)); }
  const st = storms(), g = B(0);
  check('the storm with the slider at the top: one storm over the whole map (its middle the map\'s, no ring on the ground)', st.length === 1 && st[0].whole === 1 && st[0].x === 1536 && st[0].z === 1536 && st[0].r === 1e5 && P.reticle.r === 0 && sizeLabel(1, LIGHTNING) === 'whole map', { st, reticle: P.reticle });
  check('... its gusts blow over everything', g.kind === 1 && g.mode === GUST && g.r > 5000, g);
  letGo(); for (let i = 0; i < 30 * 60; i++) { step(); for (const b of P.thunder) strikes.push(Math.hypot(b.x - player.x, b.z - player.z)); }
  const nearBy = strikes.filter(d => d <= STORM.near + 36).length / strikes.length;
  check('... its bolts come down round the player: about seven in ten within 220 m, none further than a kilometre', strikes.length >= 30 && nearBy > 0.45 && nearBy < 0.92 && strikes.every(d => d < 1000), { n: strikes.length, nearBy });
  press(LIGHTNING, 1.0); keep(400);
  check('... held again, it is the same storm taken hold of (there is one storm over the whole map)', storms().length === 1 && storms()[0].whole === 1 && storms()[0].held === 1 && storms()[0].age > 60, storms());
  letGo();
  at(1560, 1420); press(LIGHTNING, 0.4); keep(600);
  check('... a storm of a set size can stand in it', storms().length === 2 && storms().some(q => q.whole === 0 && q.x === 1560 && q.held === 1), storms());
  letGo(); player.x = player.z = 500; at(500, 470);
  P.reset(); at(520, 400); P.setMap({ cell: 3, n: 1024, size: 3072, solidAt: () => 0, soil: new Float32Array(1024 * 1024 * 4) });
  const h = tap(LIGHTNING, 1.0), t = lastBolt();
  check('... tapped with the slider at the top: one bolt at the aim (not in the middle of the map)', h === 'Bolt' && t && near(t.x, 520, 25.5) && near(t.z, 400, 25.5), t);
  idle(30); let reach = 0; press(LIGHTNING, 1.0, [0, 1]);
  for (let t2 = 33.3; t2 <= 6000; t2 += 33.3) { input.cast.heldMs = t2; step(); for (const b of P.thunder) reach = Math.max(reach, 400 - b.z); }
  check('... slid: the chain runs from the aim out to 200 m and starts again', P.form === 'Chain lightning' && reach > 185 && reach < 212, { reach });
  letGo(); P.setMap(null); at(500, 470); }
// a storm drifts with the wind, and the powers reach it
P.reset(); P.skyWind = () => [10, 0];
{ press(LIGHTNING, 0.6); keep(2000); letGo(); const a = storms()[0]; idle(300); const b = storms()[0];
  check('a storm let go drifts with the weather\'s wind, at three tenths of its speed (10 m/s east: 30 m in ten seconds)', near(b.x - a.x, 30, 0.6) && b.z === a.z, { a, b });
  const g = gusts()[0];
  check('... its gusts blow the way the wind blows, and stay with it', g && g.dx === 1 && g.dz === 0 && near(g.x, b.x, 0.2), g); }
P.reset();
{ press(LIGHTNING, 0); keep(2000); letGo(); const a = storms()[0]; idle(300); const b = storms()[0];
  check('... a small one keeps nearer where it was made (4 m wide: a twentieth of the wind\'s speed)', near(b.x - a.x, 4.5, 0.3), { a, b }); }
P.skyWind = null; P.windAt = () => [0, 0];
P.reset();
{ press(LIGHTNING, 0.4); keep(2000); letGo(); const a = storms()[0];
  P._pulse(1.0, 500, 470, 80, 1, 0, 1, 20, 0, 3, 1, undefined, undefined, 0, true); idle(30); const b = storms()[0];
  check('a wind driven over a storm carries it along (20 m/s south; a storm 48 m wide rides it at a quarter: 4.7 m in a second), and its gusts turn that way', near(b.z - a.z, 0.3 * 20 * (a.r / 60) * 29 / 30, 0.1) && b.x === a.x && near(gusts()[0].dz, 1, 1e-6), { a, b, g: gusts() }); }
const lifeLost = (act, secs = 2) => { P.reset(); at(500, 470); press(LIGHTNING, 0.4); keep(5200); letGo(); const st = P._storms[0], l0 = st.left; act(); idle(Math.round(secs * 30)); return st ? +(l0 - st.left).toFixed(2) : -1; };
{ const calm = lifeLost(() => {});
  const gale = lifeLost(() => P._pulse(9, 500, 470, 60, 1, 1, 0, 45, 0, 3, 1, undefined, undefined, 0, true));
  const heat = lifeLost(() => P._pulse(9, 500, 470, 40, 2, 0, 0, 3000, 1, 3, 1, undefined, undefined, 0, true));
  const crush = lifeLost(() => P._pulse(9, 500, 470, 30, 4, 0, 0, 5.5, 3, 3, 1, undefined, undefined, 0, true));
  const lift = lifeLost(() => P._pulse(9, 500, 470, 30, 4, 0, 0, 3, 3, 3, -1, undefined, undefined, 0, true), 0) - lifeLost(() => {}, 0);
  P.reset(); press(LIGHTNING, 0.4); keep(5200); letGo(); idle(300); const stl = P._storms[0], l1 = stl.left; P._pulse(9, 500, 470, 30, 4, 0, 0, 3, 3, 3, -1, undefined, undefined, 0, true); idle(60); const fed = +(stl.left - l1).toFixed(2);
  const farHeat = lifeLost(() => P._pulse(9, 1400, 470, 40, 2, 0, 0, 3000, 1, 3, 1, undefined, undefined, 0, true));
  check('a storm let go loses a second of its life a second', near(calm, 2, 0.05), calm);
  check('... a gale over it tears at it (45 m/s: nine times as fast); strong heat under it burns it off faster still; a crush wears it down', near(gale, 18, 0.5) && near(heat, 26, 0.6) && near(crush, 2 + 2 * 2.4 * 5.5, 0.6), { gale, heat, crush });
  check('... a lift under it feeds it (its life runs back up, two seconds a second); heat a kilometre off does nothing to it', lift === 0 && near(fed, 4, 0.3) && near(farHeat, 2, 0.05), { lift, fed, farHeat }); }
{ P.reset(); at(500, 470); press(LIGHTNING, 0.4); keep(5200); letGo(); idle(300); const st = P._storms[0], l0 = st.left;
  press(WATER, areaFor(300, WATER)); keep(2000); const rained = +(st.left - l0).toFixed(2), form = P.form; letGo();
  check('... rain held over it beyond 50 m (the Water\'s rain from the sky) feeds it: it loses its life slower than the two seconds it would (and gains once the rain is full)', form === 'Rain' && rained > -1.2, { form, rained }); }
{ P.reset(); at(500, 470); press(LIGHTNING, 0.4); keep(5200); letGo(); const st = P._storms[0];
  tap(TIME); const l0 = st.left; idle(60); const stopped = +(l0 - st.left).toFixed(3);
  check('where time is stopped a storm\'s life stands still (and it strikes no more)', stopped < 0.06, stopped);
  P.reset(); press(LIGHTNING, 0.4); keep(5200); letGo(); press(TIME, 0.5, [0, -1], 1); keep(4000);
  check('turned back, a storm is gone in seconds', storms().length === 0, storms()); letGo();
  P.reset(); at(500, 470); press(GRAVITY, 0); keep(2800); letGo(); const on = P.hole.on; at(700, 470); press(LIGHTNING, 0.4); keep(1000); letGo(); idle(150);
  check('the black hole swallows a storm made near it', on && storms().length === 0, { on, st: storms() }); idle(200); at(500, 470); }
// the window moves under them; Reset
P.reset();
{ press(LIGHTNING, 0.4); keep(1000); letGo(); P.shift(384, -384); step(); const st = storms(), g = gusts();
  check('when the window moves, a storm stays where it is in the world (and its gusts with it)', st.length === 1 && st[0].x === 500 - 384 && st[0].z === 470 + 384 && g.length === 1 && g[0].x === st[0].x && g[0].z === st[0].z, { st, g });
  P.reset(); step();
  check('reset clears the storms and their gusts', storms().length === 0 && gusts().length === 0 && P.storms.every(v => v === 0), { st: storms(), g: gusts() }); }
P.reset(); at(500, 470);
{ press(LIGHTNING, 0.4); keep(5200); letGo(); let nearF = 0, n1 = 0; for (let i = 0; i < 30 * 15; i++) { step(); nearF = Math.max(nearF, P.flash); n1 += P.thunder.length; }
  player.x = 500 + 2600; let farF = 0, n2 = 0; for (let i = 0; i < 30 * 15; i++) { step(); if (i > 10) farF = Math.max(farF, P.flash); n2 += P.thunder.length; }
  player.x = 500;
  check('a storm let go flashes the sky as much as before near it, and not at all from 2.5 km off (its bolts go on)', nearF > 0.8 && n1 > 3 && n2 > 3 && farF < 0.01, { nearF, farF, n1, n2 }); }
P.reset(); at(500, 470);
{ press(LIGHTNING, 0.6); keep(1500); input.area = 1; keep(1000); const st = storms();
  check('the slider moved to the whole map while a storm is held: that one is let go where it stands, the whole map\'s is held', st.length === 2 && st.some(q => q.whole === 0 && q.held === 0 && q.x === 500) && st.some(q => q.whole === 1 && q.held === 1), st);
  letGo(); }
P.reset(); at(500, 470);
{ press(LIGHTNING, 0.4); keep(1000); letGo(); press(LIGHTNING, 0.2); input.cast.heldMs = 0; at(900, 470); keep(800); letGo(); idle(2); const two = storms().length;
  P.endStorms(); step();
  check('the benchmark\'s move to its next place ends every storm and its gusts', two === 2 && storms().length === 0 && gusts().length === 0 && P.storms.every(v => v === 0), { two, st: storms(), g: gusts() }); }
P.reset(); at(500, 470);
{ press(LIGHTNING, 0.4); keep(150); input.cast.hasDir = true; input.cast.dx = 0; input.cast.dy = 1; keep(300);
  check('a storm that had only just begun when the thumb slid is gone: it was the start of a chain', P.form === 'Chain lightning' && storms().length === 0, { form: P.form, st: storms() });
  letGo(); }
P.reset(); at(500, 470);
{ press(LIGHTNING, 0.4); keep(2000); letGo(); idle(30 * 30); const st = P._storms[0], l0 = st.left, T0 = st.T;
  press(LIGHTNING, 0.4); keep(150); input.cast.hasDir = true; input.cast.dx = 0; input.cast.dy = 1; keep(300); input.cast.hasDir = false; letGo();
  check('... chain lightning cast over a standing storm leaves it as it was (no new life)', P._storms.length === 1 && st.T === T0 && st.left <= l0 && st.left > l0 - 1 && st.held === false && st.x === 500, { l0, left: st.left, T0, T: st.T, x: st.x }); }
P.reset();
{ for (const x of [300, 600, 900]) { at(x, 470); press(LIGHTNING, 0.4); keep(1000); letGo(); }
  const before = storms().map(q => Math.round(q.x)).join(); at(1200, 470); press(LIGHTNING, 0.4); keep(300); input.cast.hasDir = true; input.cast.dx = 0; input.cast.dy = 1; keep(300);
  const after = storms().map(q => Math.round(q.x)).join(); input.cast.hasDir = false; letGo(); idle(2);
  check('... and with three storms up, the one it would have ended comes back (with its gusts)', after === before && storms().length === 3 && gusts().length === 3, { before, after, g: gusts().length }); at(500, 470); }
P.reset();
idle(30);
{ const h = tap(LIGHTNING), strike = pulses().find(b => b.kind === 6), ring = pulses().find(b => b.kind === 15);
  check('lightning tapped: one bolt, drawn, with a strike that heats the ground', h === 'Bolt' && P.bolts[3] > 0 && strike && strike.x === 500 && strike.z === 470 && P.tapped === LIGHTNING, pulses());
  check('... and a small ring of force (7 m, a third of the bolt\'s power) from where it struck', ring && ring.r === 7 && near(ring.s, 0.35, 0.01) && ring.x === 500 && ring.z === 470 && ring.last === 0, ring);
  idle(5); const r2 = pulses().find(b => b.kind === 15);
  check('... whose ring runs outward at 42 m/s', r2 && near(r2.mode, 42 * 6 / 30, 0.2), r2); }
idle(60);
r = hold(LIGHTNING, 0.5, 2000, [0, 1]); check('lightning sent away: a chain of strikes', r.form === 'Chain lightning' && r.reticle.kind === LIGHTNING + 1, r);
idle(60);
press(GRAVITY, 0.2); keep(1000);
{ const g = B(0); P._strike(520, 480, 1, 0); const t1 = { ...lastBolt() }; P._strike(560, 470, 1, 0); const t2 = { ...lastBolt() };
  check('a bolt striking near a gather being held is drawn to its middle; one more than 40 m off is not', g.kind === 4 && g.mode === 2 && t1.x === 500 && t1.z === 470 && t2.x === 560 && t2.z === 470, { g, t1, t2 }); }
letGo(); idle(60);

// mist
P.reset();
press(MIST, M14); keep(3000);
{ const f = puffs(), R = radiusOf(M14, MIST);
  check('mist held: puffs of fog settle at random over the area, several of them (each a little wider than it began: it spreads)', P.form === 'Mist' && f.length >= 6 && f.every(p => Math.hypot(p.x - 500, p.z - 470) <= R && p.r >= Math.max(4, R * 0.45) && p.r < Math.max(4, R * 0.45) + 1.5), f);
  check('... with no brush of its own', B(0).kind === 0, B(0));
  keep(3000); const g = puffs();
  check('... eight at most, the later ones thicker (held long, thicker than shows: full)', g.length === 8 && g[7].d > 0.99 && g[0].d < g[7].d && g.every(p => p.d >= 0.3), g); }
letGo(); idle(300);
check('... they stay when let go: still there ten seconds later', puffs().length === 8 && puffs().every(p => p.d > 0.2), puffs());
idle(700);
check('... and gone after half a minute', puffs().length === 0, puffs());
press(MIST, M14, [1, 0]); keep(1500);
{ const form = P.form; letGo(); const a = puffs(); idle(30); const b = puffs(), moved = b[b.length - 1].x - a[a.length - 1].x;
  check('mist sent right: a fog bank, its puffs drifting east at a few metres a second', form === 'Fog bank' && moved > 4.5 && moved < 6 && near(b[b.length - 1].z, a[a.length - 1].z, 0.01), { form, moved }); }
P.reset();
{ const h = tap(MIST), f = puffs();
  check('mist tapped: one thick puff at the aim', h === 'Puff of mist' && P.tapped === MIST && f.length === 1 && f[0].x === 500 && f[0].z === 470 && near(f[0].r, radiusOf(M14, MIST) * 0.6, 0.05) && near(f[0].d, 0.9, 0.01), f);
  idle(240); check('... thinning away over its last seconds', puffs().length === 1 && puffs()[0].d < 0.45, puffs());
  idle(70); check('... and gone after ten seconds', puffs().length === 0, puffs()); }
// the wind carries it
P.reset(); tap(MIST);
P._pulse(1.0, 500, 470, 30, 1, 1, 0, 20, 0, 3, 1, undefined, undefined, 0, true);          // a stream east at 20 m/s over it, held steady
idle(15);
{ const f = puffs()[0]; check('a 20 m/s stream over a puff carries it down wind, tears it thin and spreads it', f && f.x > 506 && f.x < 510 && near(f.z, 470, 0.01) && f.d < 0.6 && f.d > 0.4 && f.r > 9.5, f); }
P.reset(); P.windAt = () => [0, -5]; tap(MIST); idle(30);
{ const f = puffs()[0]; check('the weather\'s wind carries it too (at 0.8 of its speed); a breeze does not tear it (it only thins a little as it spreads)', f && f.z > 465.5 && f.z < 466.5 && f.d > 0.8 && f.d < 0.9 && f.r > 8.6, f); }
P.windAt = () => [0, 0];
P.reset(); at(510, 470); tap(MIST); at(500, 470); press(WIND, 0.3); keep(1500);
{ const f = puffs()[0], a = Math.atan2(f.z - 470, f.x - 500), d = Math.hypot(f.x - 500, f.z - 470);
  check('a whirl carries a puff round its middle (the way the simulation turns it) and draws it in a little', f && a > 0.3 && d > 3 && d < 10, { f, a, d }); }
letGo();
// fire, gravity, ice
P.reset(); tap(MIST); r = hold(FIRE, 0.2, 1500, [0, 1], 0.05);
check('a small warmth does not burn a puff off (its draft only drives it)', puffs().length === 1 && puffs()[0].d > 0.7 && puffs()[0].z < 468, { b: r.b, f: puffs() });
P.reset(); tap(MIST); hold(FIRE, 0.2, 2000);
check('strong heat over a puff burns it off', puffs().length === 0, puffs());
P.reset(); tap(MIST); press(GRAVITY, 0.2, [0, 1]); keep(1500);
{ const f = puffs()[0]; check('a lift under a puff raises it off the ground and thins it a little', f && f.rise > 5 && f.d < 0.73 && f.d > 0.5, f);
  letGo(); idle(30); const g = puffs()[0]; check('... let go, it sinks back at a metre a second', g && near(f.rise - g.rise, 31 / 30, 0.05), { f, g }); }
press(GRAVITY, 0.2, [0, -1]); keep(800);
check('a crush presses it back down to the ground', puffs().length === 1 && puffs()[0].rise === 0, puffs());
letGo();
P.reset(); at(500, 470); tap(MIST); at(510, 470); press(GRAVITY, 0.4); keep(1500);
check('a gather draws a puff toward its middle', puffs().length === 1 && puffs()[0].x > 502.5 && near(puffs()[0].z, 470, 0.01), puffs());
letGo(); at(500, 470);
// a great gather reaches further: a puff of mist, a bolt and the pull on the Sword's pieces 90 to 110 m from its middle
{ P.reset(); at(500, 470); tap(MIST); const f0 = puffs()[0]; at(610, 470); press(GRAVITY, 1.0); keep(2400); const f1 = puffs()[0], early = P.pullAt(520, 470, [0, 0]).slice();
  keep(7500); const f2 = puffs()[0], g = B(0), pull = P.pullAt(520, 470, [0, 0]).slice(), near50 = P.pullAt(560, 470, [0, 0]).slice(), far = P.pullAt(460, 470, [0, 0]).slice();
  check('a gather of 50 m just come to its strength leaves a puff 110 m off alone; held to the full it draws it in', f1 && Math.abs(f1.x - f0.x) < 0.5 && f2 && f2.x > f0.x + 5 && near(f2.z, 470, 0.01), { f0, f1, f2 });
  check('... the pull as the Sword\'s pieces feel it (pullAt): none 90 m off at first, some 50 m/s2 toward the middle at the full; all 75 at 50 m; none 150 m off', early[0] === 0 && pull[0] > 45 && pull[0] < 55 && pull[1] === 0 && near(near50[0], 74.8, 0.2) && far[0] === 0, { early, pull, near50, far });
  P._strike(520, 470, 1, 0); const t = { ...lastBolt() };
  check('... and a bolt 90 m off is drawn to its middle (as far as it pulls, not only 40 m)', g.last === 1 && t.x === 610 && t.z === 470, { g, t });
  letGo(); idle(60); at(500, 470); P.reset(); }
P.reset(); press(GRAVITY, 0); keep(2800); letGo();
{ const on = P.hole.on; at(530, 470); tap(MIST); idle(30); const f = puffs()[0];
  check('the black hole draws a puff in from far off (15 m/s)', on && f && f.x > 513 && f.x < 517, { on, f });
  idle(75); check('... and tears it apart close in', puffs().length === 0, puffs());
  tap(LIGHTNING); const t = lastBolt(); check('a bolt aimed 30 m from the black hole strikes its middle', t && t.x === 500 && t.z === 470, t); }
idle(200); at(500, 470);
P.reset(); tap(MIST); hold(ICE, 0.2, 2000);
check('ice over a puff freezes it out', puffs().length === 0, puffs());
P.reset(); tap(MIST); idle(3); { const d0 = puffs()[0].d; tap(LIGHTNING); const d1 = puffs()[0].d;
  check('a bolt striking in a puff thins it', near(d0 - d1, 0.1, 0.005), { d0, d1 }); }
// time and mist
P.reset(); tap(TIME); tap(MIST);
P._pulse(1.0, 500, 470, 30, 1, 1, 0, 20, 0, 3, 1, undefined, undefined, 0, true);
idle(15);
{ const f = puffs()[0]; check('where time is stopped a puff hardly stirs in a 20 m/s wind, nor thins', f && f.x < 500.3 && f.d > 0.74, f); }
P.reset(); tap(MIST); press(TIME, M14, [1, 0]); keep(1800);
check('fast forward over a puff: it thins and lives out its ten seconds eight times as fast (gone in under two)', puffs().length === 0, puffs());
letGo();
P.reset(); tap(MIST); press(TIME, M14, [0, -1]); keep(1800);
check('rewound, a puff fades away (drawn back to how it was: no mist)', puffs().length === 0, puffs());
letGo();

// bloom
check('bloom: 4 m to 1500 m, and the whole map', sizeLabel(0, BLOOM) === '4 m' && sizeLabel(1, BLOOM) === 'whole map' && sizeLabel(WHOLE, BLOOM) === 'whole map', [sizeLabel(0, BLOOM), sizeLabel(0.9, BLOOM), sizeLabel(1, BLOOM)]);
P.reset();
r = hold(BLOOM, 0.5, 2000); check('bloom held: everything grows back over the area', r.form === 'Bloom' && r.b.kind === 9 && r.b.mode === 0 && r.b.s > 0.6 && r.b.x === 500 && r.reticle.kind === BLOOM + 1, r);
r = hold(BLOOM, 0.5, 1500, [1, 0]); check('bloom sent right: wild growth runs out east', r.form === 'Wild growth' && r.b.kind === 9 && r.b.mode === 1 && r.b.x > 510, r);
check('bloom tapped: a burst of bloom', tap(BLOOM) === 'Burst of bloom' && pulses().some(b => b.kind === 9 && b.mode === 2 && b.s > 0.9), pulses());

// time
P.reset();
press(TIME, M14); keep(300);
{ const b = B(0); check('time held still: slow time; barely held, a little under half the pace (0.45 .. 0.5 of it taken out)', P.form === 'Slow time' && b.kind === 16 && b.mode === 0 && b.s >= 0.45 && b.s < 0.5 && b.x === 500 && b.z === 470 && near(b.r, radiusOf(M14, TIME), 0.1) && b.dx === 0 && b.dz === 0, b); }
keep(3000);
{ const b = B(0), t = { ...P.timeAt(500, 470) }, far = { ...P.timeAt(800, 470) };
  check('... held long: a twentieth of the pace (0.95 taken out)', b.s > 0.94 && b.s <= 0.951 && b.last > 0.99, b);
  check('timeAt: in the middle of slow time its pace; far off as usual', near(t.scale, 1 - b.s, 0.002) && t.rewind === 0 && far.scale === 1 && far.rewind === 0, { t, far }); }
letGo();
{ const p = pulses().find(b => b.kind === 16); check('... let go, it comes back to the usual pace over a second', p && p.mode === 0 && p.s > 0.9, pulses());
  idle(24); const q = pulses().find(b => b.kind === 16); check('... (fading: the pace nearly back)', q && q.s < 0.5 && P.timeAt(500, 470).scale > 0.5, q);
  idle(8); check('... (gone)', !pulses().some(b => b.kind === 16), pulses()); }
press(TIME, M14, [1, 0]); keep(1000);
{ const b = B(0); check('time sent sideways: fast forward, up to eight times the pace (its first second), and no arrow on the ground', P.form === 'Fast forward' && b.kind === 16 && b.mode === 1 && b.s > 6.9 && near(P.timeAt(500, 470).scale, 1 + b.s, 0.01) && P.reticle.arrow === 0, { b, reticle: P.reticle }); }
letGo(); check('... let go, it eases back too', pulses().some(b => b.kind === 16 && b.mode === 1), pulses()); idle(40);
r = hold(TIME, M14, 1000, [0, 1], 0.5); check('time sent away, half way: fast forward at four and a half times the pace', r.form === 'Fast forward' && r.b.mode === 1 && near(r.b.s, 3.5, 0.05), r);
idle(40);
press(TIME, M14, [0, -1], 0.5); keep(900);      // (within its first second: held on longer it speeds up, see RUSH)
{ const b = B(0), t = P.timeAt(500, 470); check('time slid toward the eye: rewind, drawn back with 0.2 + 0.8 x how far it slid', P.form.startsWith('Rewind') && b.kind === 16 && b.mode === 2 && near(b.s, 0.6, 0.01) && near(t.rewind, b.s, 0.001) && t.scale === 1, { b, t }); }
letGo(); check('... let go, it eases off over half a second (no pop over a wide area), and nothing lingers after', pulses().some(b => b.kind === 16 && b.mode === 2), pulses());
idle(24); check('... (gone)', !pulses().some(b => b.kind === 16), pulses());
r = hold(TIME, M14, 1500, [1, -0.5]); check('slid down but more sideways: fast forward, not rewind', r.form.startsWith('Fast forward'), r);
idle(40);
{ const h = tap(TIME), s = pulses().find(b => b.kind === 16), R = radiusOf(M14, TIME);
// (timeAt hands back one object it rewrites on every call: copy what is kept)
  check('time tapped: it stops over the area', h === 'Stop time' && P.tapped === TIME && s && s.mode === 3 && near(s.s, 0.98, 0.001) && near(s.r, R, 0.1), s);
  const mid = { ...P.timeAt(500, 470) }, half = { ...P.timeAt(500 + 0.75 * R, 470) }, out = { ...P.timeAt(500 + R + 0.5, 470) };
  check('timeAt: stopped in the middle (0.02), half of it three quarters of the way out, as usual beyond', near(mid.scale, 0.02, 0.001) && near(half.scale, 0.51, 0.01) && out.scale === 1, { mid, half, out });
  idle(73); const s2 = pulses().find(b => b.kind === 16); check('... still stopped after two and a half seconds (it does not fade)', s2 && near(s2.s, 0.98, 0.001), s2);
  idle(19); check('... and running again after three', !pulses().some(b => b.kind === 16), pulses()); }
P.reset(); tap(TIME); tap(LIGHTNING); idle(15);
check('a bolt struck where time is stopped hangs there', P.bolts[3] > 0 && P.bolts[3] < 0.1, Array.from(P.bolts.slice(0, 4)));
P.reset(); tap(LIGHTNING); idle(15);
check('... where it is not, it is gone in a third of a second', P.bolts[3] === 0, Array.from(P.bolts.slice(0, 4)));

// space: the Bend (see BEND in powers.js; until build 917 doorways)
P.setMap({ cell: 3, n: 1024, size: 3072, solidAt: () => 0, soil: new Float32Array(1024 * 1024 * 4) });
P.reset(); at(500, 470);
press(SPACE, 0.5); keep(3000);
// (build 933: its start is a knee's length behind where the player stood, so that they stand where it is whole: the
// lane runs from 506 to the aim at 470, 36 m)
{ const b = P.bends[0], m = { ...P.bendAt(500, 485) }, o = [...P.bendMove(500, 485, 0, -0.5, [0, 0])], side = [...P.bendMove(500, 485, 1, 0, [0, 0])];
  check('space held still: a Fold from a knee behind where you stand to the aim, ten times as near when held long, its mark as wide as the lane', P.bends.length === 1 && b.ax === 500 && near(b.az, 500 + BENDW.knee, 1e-9) && b.bx === 500 && b.bz === 470 && near(b.k, 10, 0.01) && P.form === 'Fold · 10 times as near' && near(P.reticle.r, b.w, 1e-6) && P.reticle.kind === SPACE + 1 && B(0).kind === 0 && P.portals.every(v => v === 0), { b, form: P.form, r: P.reticle.r });
  check('... a step along it covers ten (north, the way it runs), a step across it one', near(m.m, 10, 0.01) && near(m.uz, -1, 1e-6) && near(o[0], 0, 1e-6) && near(o[1], -5, 0.01) && near(side[0], 1, 1e-6) && near(side[1], 0, 1e-6), { m, o, side });
  const far = [...P.bendMove(500, 485, 0, -2, [0, 0])], farther = [...P.bendMove(500, 485, 0, -4, [0, 0])], back = [...P.bendMove(500, 485, 0, 0.5, [0, 0])];
  check('... never carried more than 30 m further in a frame (900 m/s, as fast flight); a step back along it covers as much the other way', near(far[1], -20, 0.01) && near(farther[1], -34, 1e-4) && near(back[1], 5, 0.01), { far, farther, back });
  const L = 36, D = L * (1 / b.k - 1), F = Math.max(L, 1.5 * Math.abs(D)), wide = bendSide(b.w, D), endZ = b.az - L - F - BENDW.kneeF * F, mid = P.bendAt(500 + b.w + 0.5, 485).m;
  check('... beside it space eases back over a wide band (no tear at its side), and beyond that nothing; nothing behind its start; past the aim the land gives it back (a step there covers less), and beyond that nothing', wide > b.w + 5 && mid > 1.05 && mid < 9.9 && P.bendAt(500 + wide + 0.5, 485).m === 1 && P.bendAt(500, b.az + BENDW.knee + 1).m === 1 && P.bendAt(500, 470 - 7).m < 0.7 && P.bendAt(500, 470 - 7).m > 0.5 && P.bendAt(500, endZ - 1).m === 1 && P.bendAt(500, 500).m > 1, { w: b.w, wide, mid, past: P.bendAt(500, 470 - 7).m, endZ }); }
letGo(); idle(30 * 30);
{ const b = P.bends[0]; check('let go, it holds while you are in it (standing where it was cast), 40 s at most', b && near(b.life, 10, 0.2) && b.on === 1 && P.bendAt(500, 485).m > 9.9, b); }
idle(30 * 10 + 3);
{ const b = P.bends[0]; check('... then it springs back over a third of a second (drawn easing back, carrying nothing)', b && b.life <= 0 && b.on > 0 && b.on < 1 && P.bendAt(500, 485).m === 1, b); }
idle(10);
check('... and is gone', P.bends.length === 0 && P.bendAt(500, 485).m === 1, P.bends);
// (only while it is used: the owner, build 928)
press(SPACE, 0.5); keep(1000); letGo(); idle(5);
player.z = 480; idle(1);
{ const b = P.bends[0]; check('... walked along it: still there, its start following you (a knee behind, or a third of what is left near its end): the land behind you is as it was', b && b.on === 1 && near(b.az, 480 + 10 / 3, 1e-6) && b.bz === 470 && P.bendAt(500, 490).m === 1 && P.bendAt(500, 476).m > 1.5, b);
  player.z = 474; idle(1); check('... nearer the end, nearer still (it never moves back)', b.on === 1 && near(b.az, 474 + 4 / 3, 1e-6), b);
  player.z = 478; idle(1); check('... (stepped back: it stays)', near(b.az, 474 + 4 / 3, 1e-6) && P.bends.length === 1, b); }
player.z = 469; idle(1);
check('... come out at the far end: gone that frame, nothing left bent', P.bends.length === 0 && P.bendAt(500, 471).m === 1, P.bends);
player.z = 500; press(SPACE, 0.5); keep(1000); letGo(); idle(5);
player.x = 500 + P.bends[0].w + 1; player.z = 490; idle(1);
{ const b = P.bends[0]; check('... stepped out of its side: over (it springs back, carrying nothing)', b && b.life <= 0 && P.bendAt(500, 485).m === 1 && P.bendMove(500, 485, 0, -1, [0, 0])[1] === -1, b); }
idle(11); check('... (gone)', P.bends.length === 0, P.bends);
player.x = 500; player.z = 500; press(SPACE, 0.5); keep(500); idle(0);
{ const c = input.cast; player.z = 469; c.heldMs += 33; P.update(1 / 30, input, player, aim, yaw, 3072); const gone = P.bends.length === 0;
  c.heldMs += 33; P.update(1 / 30, input, player, aim, yaw, 3072);
  check('... come out at the far end while still holding: gone, and no other made until let go', gone && P.bends.length === 0 && P.form === 'Through', { n: P.bends.length, form: P.form }); }
letGo(); player.x = 500; player.z = 500;
P.reset(); at(500, 470); press(SPACE, 0.5); keep(500); letGo();
player.z = 503; idle(1);
check('... let go and stepped back a little (still on its start): still there', P.bends.length === 1 && P.bends[0].life > 0, P.bends);
player.z = 506 + BEND.back + 1; idle(1);
{ const b = P.bends[0]; check('... stepped back behind its start: over', b && b.life <= 0 && P.bendAt(500, 485).m === 1, P.bends); }
idle(11); player.z = 500;
P.reset(); at(500, 470); press(SPACE, 0.5, [0, -1], 0.5); keep(1000);
{ const b = P.bends[0], o = [...P.bendMove(500, 485, 0, -1, [0, 0])];
  check('slid toward you: a Stretch, a step along it covering under a fifth of one (by how far the thumb slid)', b && near(b.k, 1 / 5.5, 1e-3) && P.form.startsWith('Stretch · ') && near(o[1], -1 / 5.5, 1e-3), { b, form: P.form, o }); }
letGo();
press(SPACE, 0.5, [0, 1], 0.5); keep(1000); letGo();
{ const b = P.bends[0]; check('slid away: a Fold, by how far it slid (half way: the square root of ten, a steady zoom); one at a time (it ends the last)', P.bends.length === 1 && near(b.k, Math.sqrt(10), 0.01), P.bends); }
// (build 933: anywhere the eye reaches, not 150 m)
P.reset(); at(500, 2500); press(SPACE, 0.5); keep(3000);
{ const b = P.bends[0], L = Math.hypot(b.bx - b.ax, b.bz - b.az);
  check('space aimed 2 km off: the lane reaches it, and held long it is drawn 40 m off (fifty times as near)', b && b.bx === 500 && b.bz === 2500 && near(b.k, L / BEND.near, 0.01) && P.form === 'Fold · 50 times as near' && near(P.bendAt(500, 1500).m, b.k, 0.01), { b, form: P.form });
  const o = [...P.bendMove(500, 1500, 0, 1, [0, 0])];
  check('... a step along it carried 30 m (as fast flight)', near(o[1], 31, 1e-6), o); }
letGo(); P.reset(); at(500, 470); press(SPACE, 0.5); keep(300); at(500, -1500); keep(40);
{ const b = P.bends[0], z1 = b.bz; keep(1000);
  check('... held, its end eases after the aim (an aim that jumps across a ridge: slid there, not jumped)', z1 < 470 && z1 > BEND.rim + 20 && b.bz === BEND.rim, { z1, z: b.bz }); }
letGo(); P.reset(); at(-400, 9000); press(SPACE, 0.5); keep(300);
{ const b = P.bends[0]; check('... aimed past the world: held a rim inside it', b && b.bx === BEND.rim && b.bz === 3072 - BEND.rim, b); }
letGo(); P.reset();
P.map.world = { size: 21504, x0: 9000, z0: 4000 }; at(-12000, 30000); press(SPACE, 0.5); keep(300);
{ const b = P.bends[0]; check('... in a big world, its rim (the window sits at 9000, 4000 in it)', b && b.bx === -9000 + BEND.rim && b.bz === -4000 + 21504 - BEND.rim, b); }
letGo(); P.reset(); P.map.world = null; at(500, 470);
at(520, 470); press(SPACE, 0.5); keep(500); letGo();
check('another: the last is gone', P.bends.length === 1 && P.bends[0].bx === 520, P.bends);
at(500, 470);
{ const P2 = new Powers(new Float32Array(96)); P2.reset(); P2.bends.push({ ax: 0, az: 0, bx: 0, bz: -60, w: 10, k: 10, on: 1, life: 40, held: false });
  const pl = new Player(); pl.x = 0; pl.z = -10; pl.y = 0; pl.vx = 0; pl.vz = -4; pl.onGround = true;
  const ar = { solid: 0, water: 0, ice: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, flowX: 0, flowZ: 0, shockX: 0, shockZ: 0, heightAt: () => 0, top: 1400, bends: P2 };
  const inp = { moveX: 0, moveY: 1, run: true, sprint: false, jump: false, flyPressed: false };
  const z0 = pl.z; for (let i = 0; i < 30; i++) pl.update(1 / 30, inp, 0, ar, 0);
  check('the player running along a fold goes several times as far in a second as off it', z0 - pl.z > 20, { z0, z: pl.z }); }
P.reset();
{ const h = tap(SPACE), ring = pulses().find(b => b.kind === 15);
  check('space tapped: a blink to the aim, with a small ring of force where you arrive', h === 'Blink' && P.tapped === SPACE && P.blink && P.blink.x === 500 && P.blink.z === 470 && ring && ring.r === 6 && near(ring.s, 0.5, 0.01) && ring.x === 500 && ring.z === 470 && P.portals[7] === 0, { blink: P.blink, ring });
  step(); check('... for that one frame only', P.blink === null, P.blink);
  at(500, 100); tap(SPACE); check('... and never further than 150 m', P.blink && P.blink.x === 500 && near(P.blink.z, 350, 1e-6), P.blink); at(500, 470); }
// reset clears it all
press(SPACE, 0.5); keep(1000); letGo(); tap(MIST); tap(LIGHTNING); tap(SPACE);
{ const before = P.bends.length > 0 && P.fogs[3] > 0 && P.bolts[3] > 0 && P.blink !== null;
  P.reset();
  check('reset clears the bends, the blink, mist and bolts', before && P.bends.length === 0 && P.blink === null && P.fogs.every(v => v === 0) && P.fogRise.every(v => v === 0) && P.bolts.every(v => v === 0), { before }); }

// ---- the finer physics: gusts travel, whirls let go drift, more pushes send rings, bolts seek the tallest thing,
// the storm's wind, mist that drains downhill and thins as it spreads, and time reaching what runs here
const soil = new Float32Array(1024 * 1024 * 4);
const flat = { cell: 3, n: 1024, size: 3072, solidAt: () => 0, soil };
const slotOf = kind => ALL.find(k => brushes[k * 12 + 3] === kind && brushes[k * 12 + 6] > 0);
const born = kind => P.pulses.filter(p => p.args[3] === kind && p.t > 0 && p.T - p.t < 0.05).length;   // (pulses started this frame)
P.setMap(flat); P.reset(); at(500, 470); P.windAt = () => [0, 0];
// 1. the gust
{ const R = radiusOf(0.2, WIND); tap(WIND, 0.2);
  const k = slotOf(1), g0 = B(k), x0 = brushes[k * 12 + 8], z0 = brushes[k * 12 + 9], ring = pulses().find(b => b.kind === 15);
  idle(6); const g1 = B(k), v = (g0.z - g1.z) * 5;
  check('wind tapped: a gust that starts behind the aim (0.7 of the area back) and runs north across it at 45 m/s', g0.kind === 1 && g0.mode === 0 && near(g0.z, 470 + 0.7 * R - 1.5, 0.05) && near(v, 45, 0.5) && g1.x === 500 && near(g1.r, Math.max(4, R * 0.6), 0.1) && g1.dz < -0.99, { g0, g1, v });
  check('... its start stays where it set out (for the dust it raises along its way)', near(x0, 500, 0.01) && near(z0, 470 + 0.7 * R, 0.05) && brushes[k * 12 + 8] === x0 && brushes[k * 12 + 9] === z0, { x0, z0 });
  check('... with a fan of force running out ahead of it (a ring of force sent one way)', ring && ring.last === 0.55 && ring.dz < -0.99 && near(ring.s, 0.4, 0.01) && near(ring.z, 470 + 0.7 * R, 0.05) && near(ring.r, R * 1.8, 0.1), ring);
  let last = g1, frames = 6; while (brushes[k * 12 + 3] === 1 && frames < 60) { last = B(k); step(); frames++; }
  check('... and is spent once it has crossed, well past the aim (37.5 m on from where it set out, in 0.83 s)', brushes[k * 12 + 3] !== 1 && near(last.z, 470 + 0.7 * R - 37.5, 2) && near(frames / 30, 0.4 + 1.4 * R / 45, 0.05), { last, frames }); }
P.reset(); { input.sel = WIND; input.area = 0.2; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; c.mag = c.peak = 1; step();
  c.pressed = false; c.down = false; c.released = true; c.heldMs = 120; c.hasDir = true; c.dx = 1; c.dy = 0; step(); c.released = false; c.hasDir = false;
  const g0 = B(slotOf(1)); idle(6); const g1 = B(slotOf(1));
  check('wind flicked right: the gust runs east', g1.x > g0.x + 7 && near(g1.z, 470, 0.01), { g0, g1 }); }
// 2. a whirl let go drifts with the wind and wanders
P.reset(); P.windAt = () => [10, 0];
press(WIND, 0.2); keep(1500); letGo();
{ const w0 = pulses().find(b => b.kind === 1 && b.mode === 1); idle(60); const w1 = pulses().find(b => b.kind === 1 && b.mode === 1);
  check('a whirl let go drifts off with the wind (0.7 of 10 m/s east: about 14 m in two seconds), wandering a little', w0 && w1 && near(w1.x - w0.x, 14, 3) && Math.abs(w1.z - w0.z) < 3 && (w1.x - w0.x !== 14 || w1.z !== w0.z), { w0, w1 }); }
P.reset(); P.windAt = () => [0, 0];
press(WIND, 0.2); keep(1500); letGo();
{ const w0 = pulses().find(b => b.kind === 1 && b.mode === 1); idle(90); const w1 = pulses().find(b => b.kind === 1 && b.mode === 1), d = Math.hypot(w1.x - w0.x, w1.z - w0.z);
  check('... in still air it only wanders about (a few metres at most)', w0 && w1 && d > 0.05 && d < 4.5, { w0, w1, d }); }
// 2b. the wide water and ice, tapped: a cloudburst and a cold snap
{ P.reset(); const h = tap(WATER, areaFor(300, WATER)), ps = pulses(), rain = ps.find(b => b.kind === 7);
  check('water tapped at 300 m: a cloudburst: rain from the sky over the area (no burst of water, no ring of force)', h === 'Cloudburst' && rain && ps.length === 1 && rain.x === 500 && rain.z === 470 && near(rain.r, 300, 1) && near(rain.s, 2.5 * 0.0894 * Math.pow(50 / 300, 0.88), 0.002), ps);
  let frames = 1; while (pulses().some(b => b.kind === 7) && frames < 400) { step(); frames++; }
  check('... it rains for about three seconds', near(frames / 30, 0.6 + 3.4 * 0.81, 0.3), frames);
  P.reset(); tap(WATER, 1); const all = pulses().find(b => b.kind === 7); frames = 1; while (pulses().some(b => b.kind === 7) && frames < 400) { step(); frames++; }
  check('water tapped over the whole map: four seconds of rain everywhere, harder than the held rain at full', all && all.x === 1536 && all.r > 5000 && all.exact > 0.009 && all.exact < 0.013 && near(frames / 30, 4, 0.15), [all, frames]);
  P.reset(); const hb = tap(WATER, areaFor(LIMIT, WATER)), small = pulses();
  check('water tapped at 50 m is the burst it was: water and a ring of force', hb === 'Burst' && small.some(b => b.kind === 3 && near(b.r, 50, 0.1)) && small.some(b => b.kind === 15) && !small.some(b => b.kind === 7), small);
  P.reset(); const hi = tap(ICE, 1), ice = pulses().find(b => b.kind === 5); frames = 1; while (pulses().some(b => b.kind === 5) && frames < 400) { step(); frames++; }
  check('ice tapped over the whole map: a cold snap of two and a half seconds, a glaze at most on the land', hi === 'Cold snap' && ice && ice.x === 1536 && ice.r > 5000 && ice.last <= 0.05 && ice.last > 0.03 && ice.mode === 1 && ice.s > 0.2 && near(frames / 30, 2.5, 0.15), [ice, frames]);
  P.reset(); const hs = tap(ICE, areaFor(LIMIT, ICE)), burst = pulses().find(b => b.kind === 5);
  check('ice tapped at 50 m is the burst it was', hs === 'Ice burst' && burst && near(burst.r, 50, 0.1) && near(burst.last, 9, 0.01), burst); P.reset(); }
// 3. more pushes send rings of force
for (const [sel, name, s, rr] of [[FIRE, 'a flame', 0.3, 1.3], [WATER, 'a burst of water', 0.25, 1.3], [GRAVITY, 'a slam', 0.7, 2.4]]) {
  P.reset(); tap(sel, 0.2);
  const R = radiusOf(0.2, sel), ring = pulses().find(b => b.kind === 15), m0 = sel === GRAVITY ? 0.8 * R : 0;
  check(name + ' tapped sends a ring of force (' + s + ', out to ' + rr + ' times the area' + (sel === GRAVITY ? ', from the slam\'s rim' : '') + ')', ring && near(ring.s, s, 0.01) && near(ring.r, R * rr, 0.1) && ring.x === 500 && ring.z === 470 && ring.last === 0 && near(ring.mode, m0 + 42 / 30, 0.05), ring);
}
P.reset();
{ let rings = 0, at3 = -1; press(GRAVITY, 0.2, [0, -1], 1);
  for (let t = 33.3; t <= 2500; t += 33.3) { input.cast.heldMs = t; step(); const n = born(15); if (n && at3 < 0) at3 = P.charge; rings += n; }
  const ring = pulses().find(b => b.kind === 15); letGo();
  check('a crush held sends one ring of force, once it has come down hard (past 0.3)', rings === 1 && at3 >= 0.3 && at3 < 0.6, { rings, at3, ring }); }
// 4. lightning seeks the tallest thing within its reach (tapped with the slider at 14 m: its reach is the area's)
{ const A14 = WHOLE * Math.log(14.14 / 4) / Math.log(1500 / 4);
  const spike = (cx, cz, h, w) => (x, z) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * w * w));
  let low = 99, aside = 0; const sp = spike(512, 466, 20, 2.5);
  P.setMap({ ...flat, solidAt: sp });
  for (let i = 0; i < 25; i++) { P.reset(); tap(LIGHTNING, A14); const t = lastBolt(); low = Math.min(low, sp(t.x, t.z)); aside += Math.hypot(t.x - 512, t.z - 466) / 25; }
  check('a bolt tapped strikes the tallest thing within its reach (a 20 m spike 12.6 m from the aim: high up it every time, mostly at its top)', low > 8 && aside < 1.5, { low, aside });
  P.setMap({ ...flat, solidAt: spike(540, 470, 20, 2.5) }); P.reset(); tap(LIGHTNING, A14); const far = lastBolt();
  check('... one beyond its reach (40 m off) does not draw it: on flat ground it strikes where it is aimed', far.x === 500 && far.z === 470, far);
  for (let j = 157; j <= 159; j++) for (let i = 167; i <= 169; i++) soil[(j * 1024 + i) * 4 + 3] = 1;      // crowns over 501..510, 471..480
  P.setMap(flat); P.reset(); tap(LIGHTNING, A14); const tree = lastBolt();
  check('... on flat ground a tree\'s crown draws it', tree.x >= 501 && tree.x < 510 && tree.z >= 471 && tree.z < 480, tree);
  soil.fill(0);
  const hill = spike(530, 470, 25, 8); P.setMap({ ...flat, solidAt: hill }); P.reset(); let hit = 0, off = 0, miss = 0;
  for (let i = 0; i < 20; i++) { P._strike(500, 470, 1, 14 + 22); const t = lastBolt(); if (hill(t.x, t.z) > 10) hit++; off += Math.hypot(t.x - 530, t.z - 470) / 20; }
  for (let i = 0; i < 20; i++) { P._strike(500, 470, 1, 4); if (Math.hypot(lastBolt().x - 500, lastBolt().z - 470) < 4.01) miss++; }
  check('... a storm\'s strongest bolts reach 36 m out for a hill (25 m high, 30 m off: struck high up it, near its top); a chain\'s only 4 m', hit === 20 && off < 5 && miss === 20, { hit, off, miss });
  P.setMap(flat); }
// 5. a storm brings a gusty wind
P.reset(); P.windAt = () => [3, 4];
{ press(LIGHTNING, 0.5); keep(2500);
  const w = B(0), R = radiusOf(0.5, LIGHTNING);
  check('a storm brings a wind of its own: the wind blowing there (here 3, 4: north-east-ish), over half as wide again as the storm', w.kind === 1 && w.mode === GUST && near(w.dx, 0.6, 0.01) && near(w.dz, 0.8, 0.01) && near(w.r, 1.5 * Math.max(R, 12), 0.1) && w.s >= 5 && w.s <= 25 && w.last === 0.3, w);
  let lo = 99, hi = 0; for (let i = 0; i < 300; i++) { input.cast.heldMs += 33.3; step(); lo = Math.min(lo, B(0).s); hi = Math.max(hi, B(0).s); }
  check('... gusting: over ten seconds from a breeze to a gale', lo >= 5 && lo < 12 && hi > 18 && hi <= 25, { lo, hi });
  letGo(); check('... let go, the held brush is free again and the gusts blow on in a brush of their own', B(0).kind === 0 && gusts().length === 1 && gusts()[0].s >= 5, { b0: B(0), g: gusts() }); }
P.windAt = () => [0, 0]; P.reset(); press(LIGHTNING, 0.5); keep(1000);
check('... in still air it blows from the west', B(0).kind === 1 && B(0).dx === 1 && B(0).dz === 0, B(0));
letGo();
// 6. mist drains downhill, pools, a light wind cannot push it uphill; spreading thins it; a whirl draws it up
P.setMap({ ...flat, solidAt: (x, z) => 0.2 * (x - 500) });          // rising to the east, 1 in 5
P.reset(); tap(MIST);
{ const a = puffs()[0]; idle(60); const b = puffs()[0];
  check('mist on a slope runs down it (1 in 5: 1.6 m/s, west)', b && near(b.x - a.x, -3.2, 0.3) && near(b.z, a.z, 0.01), { a, b }); }
P.reset(); P.windAt = () => [3, 0]; tap(MIST);
{ const a = puffs()[0]; idle(60); const b = puffs()[0];
  P.setMap(flat); P.reset(); tap(MIST); const c = puffs()[0]; idle(60); const d = puffs()[0];
  check('... a light wind (3 m/s) blowing it up the slope hardly moves it (it would carry it 4.8 m on flat ground)', b && d && b.x - a.x < 1 && b.x - a.x > -1 && near(d.x - c.x, 4.8, 0.1), { up: b.x - a.x, flat: d.x - c.x }); }
P.setMap({ ...flat, solidAt: (x, z) => 0.2 * (x - 500) }); P.reset(); P.windAt = () => [20, 0]; tap(MIST);
{ const a = puffs()[0]; idle(15); const b = puffs()[0];
  check('... a gale carries it up the slope all the same', b && b.x - a.x > 6, { a, b }); }
P.windAt = () => [0, 0];
P.setMap({ ...flat, solidAt: (x, z) => 0.3 * Math.abs(x - 500) }); P.reset(); at(512, 470); tap(MIST); idle(240);
{ const f = puffs()[0]; check('... and gathers in the bottom of a valley (tapped 12 m up its side)', f && Math.abs(f.x - 500) < 1, f); }
at(500, 470); P.setMap(flat); P.reset(); tap(MIST);
{ const a = puffs()[0]; idle(90); const b = puffs()[0];
  check('a puff spreads by itself and thins as it does (as much mist over a wider area)', b && b.r > a.r + 0.6 && near(b.d * b.r * b.r, a.d * a.r * a.r, a.d * a.r * a.r * 0.01), { a, b }); }
P.reset(); tap(MIST); press(WIND, 0.2); keep(1500);
{ const f = puffs()[0]; check('a whirl over a puff draws it up its column', f && f.rise > 3, f); }
letGo();
// 7. time reaches what runs here
P.reset(); tap(TIME); tap(LIGHTNING); idle(15);
{ const strike = P.pulses.find(p => p.args[3] === 6 && p.t > 0), ring = pulses().find(b => b.kind === 15);
  check('where time is stopped a strike goes on striking (its countdown hardly moves) and its ring hardly grows', strike && strike.t > 0.15 && ring && ring.mode < 1.5, { t: strike && strike.t, ring }); }
P.reset(); press(GRAVITY, 0); keep(2800); letGo();
{ const on = P.hole.on; idle(5); const a0 = P.hole.age; tap(TIME); idle(30); const a1 = P.hole.age; idle(90); const a2 = P.hole.age;
  check('the black hole\'s life stands still where time is stopped, and runs on after (the stop lasts three seconds)', on && P.hole.on && a1 - a0 < 0.1 && a2 - a1 > 0.9 && a2 - a1 < 1.2, { a0, a1, a2 }); }
idle(300);
P.reset(); at(500, 470); press(SPACE, 0.5); keep(1000); letGo(); idle(2); at(500, 485);
{ const l0 = P.bends[0].life; tap(TIME); idle(30); const l1 = P.bends[0].life;
  check('a bend\'s time runs out slowly where time is stopped at its middle', l0 - l1 < 0.1 && l1 > 38, { l0, l1 }); }
at(500, 470);
P.reset(); P._pulse(5, 500, 470, 40, 16, 0, 0, 0.95, 0, 3, 1, undefined, undefined, 0, true); tap(WIND, 0.2);       // (slow time held steady over it)
{ const g = B(slotOf(1)); idle(10); const g1 = B(slotOf(1));
  check('a gust in slow time runs slow (a twentieth of the pace)', g1 && near((g.z - g1.z) * 3, 45 * (1 - 0.95), 0.6), { g, g1 }); }
P.reset(); P.setMap(flat); P.windAt = () => [0, 0];

// the player in a current and hit by a ring of force (what the simulation reports there: flowX, flowZ, shockX, shockZ)
{ const walk = (water, flowX, moveY, fps, secs, shockFor = 0, shock = 0) => {
    const b = new Player(); b.place(0, 0, 0, 0); let top = 0;
    for (let i = 0; i < secs * fps; i++) {
      b.update(1 / fps, { moveX: 0, moveY, sprint: false, jumpPressed: false }, 0, { solid: 0, water, ice: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, flowX, flowZ: 0, shockX: i / fps < shockFor ? shock : 0, shockZ: 0 });
      top = Math.max(top, b.y);
    }
    return { x: b.x, z: b.z, vx: b.vx, vz: b.vz, top };
  };
  const ankle = walk(0.3, 3, 0, 30, 3), waist = walk(1.2, 3, 0, 30, 3), deep = walk(2, 3, 0, 30, 3), dry = walk(0, 3, 0, 30, 3);
  check('a current of 3 m/s carries whoever stands in it: hardly at the ankles, more at the waist, all of it swimming; none on dry ground', near(ankle.vx, 0.38, 0.05) && near(waist.vx, 2.1, 0.05) && near(deep.vx, 3, 0.2) && dry.vx === 0, { ankle, waist, deep, dry });
  const still = walk(0.8, 0, 1, 30, 3), across = walk(0.8, 3, 1, 30, 3), fast = walk(0.8, 3, 1, 60, 3);
  check('... still water slows walking no more than wading did; walking across a current is walking on ground that moves (the same at 30 and 60 frames a second)', near(still.vz, -2.92, 0.05) && near(across.vz, still.vz, 0.01) && near(across.vx, 1.33, 0.05) && near(fast.x, across.x, 0.05) && near(fast.z, across.z, 0.05), { still, across, fast });
  const hit = walk(0, 0, 0, 30, 2, 0.15, 0.7), hit60 = walk(0, 0, 0, 60, 2, 0.15, 0.7), soft = walk(0, 0, 0, 30, 2, 0.15, 0.2);
  check('a strong ring of force running past shoves the player along it and off their feet a little; a weak one only nudges', hit.x > 0.5 && hit.top > 0.1 && near(hit60.x, hit.x, 0.15) && soft.x > 0.05 && soft.x < 0.3 && soft.top === 0, { hit, hit60, soft }); }

// ---- mist and time over a wide area (the wide forms)
{ const bank = k => ({ x: +P.banks[k * 4].toFixed(1), z: +P.banks[k * 4 + 1].toFixed(1), r: +P.banks[k * 4 + 2].toFixed(1), t: +P.banks[k * 4 + 3].toFixed(3) });
  const A300 = WHOLE * Math.log(300 / 4) / Math.log(1500 / 4);
  P.reset(); at(500, 470); press(MIST, 1.0); keep(1000);
  { const b = bank(0); check('mist over the whole map, held a second: one bank over the map\'s middle, a thin mist already (0.25 .. 0.4), no puffs', near(b.x, 1536, 1) && near(b.z, 1536, 1) && b.r >= 1e5 && b.t > 0.25 && b.t < 0.4 && puffs().length === 0, { b, puffs: puffs() }); }
  keep(7000);
  { const b = bank(0), h = P.hint || ''; check('... held eight seconds: thick (over 0.95), and the hint says the whole map', b.t > 0.95 && /whole map/.test(h), { b, h }); }
  letGo(); idle(300);
  { const b = bank(0); check('... let go: ten seconds on it is still there, as thick', b.t > 0.9, b); }
  idle(630);
  check('... thirty-one seconds on it has lifted', !(P.banks[3] > 0) && !(P.banks[7] > 0), [bank(0), bank(1)]);
  P.reset(); press(MIST, A300); keep(4000);
  { const b = bank(0); check('mist held at 300 m: a bank of 300 m at the aim, half grown in four seconds', near(b.x, 500, 1) && near(b.z, 470, 1) && near(b.r, 300, 3) && b.t > 0.4 && b.t < 0.9 && puffs().length === 0, b); }
  letGo();
  P.reset(); tap(MIST, A300); idle(45);
  { const b = bank(0); check('mist tapped at 300 m: a fog that comes (thick but not blinding: 0.5 .. 0.75 a second and a half on)', near(b.r, 300, 3) && b.t > 0.5 && b.t <= 0.75, b); }
  idle(330);
  check('... and goes (gone eleven seconds on)', !(P.banks[3] > 0), bank(0));
  P.reset(); press(MIST, 1.0, [0, 1]); keep(600);
  { const b0 = bank(0); keep(2000); const b1 = bank(0); check('mist slid over the whole map: a fog front that rolls the way it is sent (north)', P.form === 'Fog bank' && b0.r > 3000 && b1.z < b0.z - 10 && b1.t > 0, { b0, b1 }); }
  letGo();
  P.reset(); idle(2);
  // time
  press(TIME, 1.0); keep(1500);
  { const b = B(0), far = P.timeAt(3000, 3000); check('time held over the whole map: slow time everywhere, the world\'s clock slowed with it, the hint says so', P.form === 'Slow time' && b.kind === 16 && b.r >= 1e5 && near(far.scale, 1 - b.s, 0.01) && near(P.clock.pace, 1 - b.s, 0.02) && /whole map/.test(P.hint || ''), { b, far, clock: P.clock, hint: P.hint }); }
  letGo(); idle(60);
  press(TIME, 1.0, [0, -1]); keep(1500);
  { const b = B(0); check('time turned back over the whole map: the clock runs backward', P.form.startsWith('Rewind') && b.mode === 2 && P.clock.pace < 0 && P.timeAt(10, 10).rewind > 0.5, { b, clock: P.clock }); }
  letGo(); idle(60);
  check('... let go, the world clock is back at the usual pace', near(P.clock.pace, 1, 0.01), P.clock);
  const h = tap(TIME, 1.0); idle(150);
  { const s = pulses().find(b => b.kind === 16); check('time tapped over the whole map: stopped, still five seconds on (up to eight seconds wide)', s && s.mode === 3 && P.clock.pace < 0.1, { h, s, clock: P.clock }); }
  idle(120);
  check('... and running again nine seconds on', !pulses().some(b => b.kind === 16) && near(P.clock.pace, 1, 0.01), { p: pulses(), clock: P.clock });
  P.reset(); idle(2); }

// every power in every form writes only the brushes the simulation knows
{ const seen = new Set(), up = P.update.bind(P);
  P.update = (...a) => { const h = up(...a); for (let k = 0; k < 8; k++) if (brushes[k * 12 + 3]) seen.add(brushes[k * 12 + 3]); return h; };
  for (let p = 0; p < 11; p++) { hold(p, 0.5, 1500); hold(p, 0.5, 1500, [1, 0]); hold(p, 0.5, 1500, [0, -1]); tap(p); idle(30); }
  P.update = up;
  const known = [1, 2, 3, 4, 5, 6, 7, 9, 15, 16];
  check('every power in every form: only brush kinds 1-7, 9, 15 and 16', [...seen].every(k => known.includes(k)) && [6, 9, 15, 16].every(k => seen.has(k)), [...seen].sort((a, b) => a - b)); }

// the Sword (sword-core): a tapped Sword never blinks; the CPU half-plane time; `active` back to -1 after a stroke
{ P.reset(); idle(2); tap(SWORD); check('a tapped Sword never blinks the player, and cuts', P.blink === null && P.sword.count === 1, { blink: P.blink, count: P.sword.count });
  hold(SWORD, 0.5, 800); idle(1);
  check('after a Sword stroke the power is let go', P.active === -1, P.active);
  input.sel = FIRE; idle(1);
  check('... and choosing fire shows fire\'s mark', P.reticle.kind === FIRE + 1, P.reticle);
  const hb = new Float32Array(12); hb[0] = 100; hb[1] = 100; hb[2] = 1e5; hb[3] = 16; hb[4] = 1; hb[5] = 0; hb[6] = 0.98; hb[7] = 3;
  check('a time brush with a direction acts only on its side (timeSide)', timeSide(hb, 0, 150, 100) === 1 && timeSide(hb, 0, 50, 100) === 0 && timeSide(new Float32Array(12), 0, 5, 5) === 1, [timeSide(hb, 0, 150, 100), timeSide(hb, 0, 50, 100)]);
  P.reset(); brushes.fill(0); brushes.set(hb, 0); const tA = { ...P.timeAt(400, 100) }, tB = { ...P.timeAt(-200, 100) };     // (timeAt hands back one reused object: copied at once)
  check('... and Powers.timeAt follows the side: stopped beyond, running behind', tA.scale < 0.05 && tB.scale === 1, [tA, tB]); brushes.fill(0); P.reset(); }

// ---- lightning, more (the owner on build 933: "make some the lightning branch out onto the highest things ... add
// lightning ball that floats doesnt kill but stuns ... a giant lightning strike of its under 5 and a volley of lighting
// like dense if its only at 100 meters")
// (and the owner after build 949: "make the regular chain lightning the old lightning it was before but the volley
// into the new one and make the big strike into the old one as well but make it more powerful like 3x")
{ const { BOLT, PLAIN, GIANT, VOLLEY, ORB } = await import('../../src/game/powers.js');
  P.setMap(flat); P.windAt = () => [0, 0]; at(500, 470); soil.fill(0);
  // 1. a volley's bolts (the new look) branch onto the tallest things: tree crowns every 9 m round where it strikes
  for (let j = 145; j <= 170; j += 3) for (let i = 155; i <= 180; i += 3) soil[(j * 1024 + i) * 4 + 3] = 1;
  let some = 0, onTrees = true, within = true, apart = true, last = true, extra = true, nu = true;
  for (let k = 0; k < 60; k++) {
    P.reset(); P._strike(500, 470, 1, 20, 1, 'quiet'); const th = P.thunder.slice(); idle(1); const heats = pulses().filter(b => b.kind === 6).length;
    if (P.boltx[7] !== 1 || P.boltx[1] !== BOLT.top) nu = false;
    const X = P.boltx, n = X[2], bx = P.bolts[0], bz = P.bolts[2];
    if (n > 0) some++;
    if (th.length !== n + 1 || heats !== n + 1) extra = false;
    if (Math.abs(th[th.length - 1].x - bx) > 1e-3 || Math.abs(th[th.length - 1].z - bz) > 1e-3) last = false;
    for (let q = 0; q < n; q++) { const sx = X[4 + q * 4], sy = X[5 + q * 4], sz = X[6 + q * 4]; if (sy < 8.9) onTrees = false; if (Math.hypot(sx - bx, sz - bz) > Math.max(12, 20 * BOLT.reach) + 0.01) within = false; }
    if (n === 2 && Math.hypot(X[4] - X[8], X[6] - X[10]) <= 5) apart = false;
  }
  check('a volley\'s bolt, in the new look, branches out onto the tallest things round it about ' + BOLT.side + ' of the time: up to two tree tops (apart), each struck too, the bolt\'s own strike told last',
    some > 60 * BOLT.side * 0.6 && some < 60 * Math.min(1, BOLT.side * 1.4) && onTrees && within && apart && last && extra && nu, { some, onTrees, within, apart, last, extra, nu });
  // a plain bolt among the same trees: the old look, never a branch
  let plainBranched = 0, plainNu = 0;
  for (let k = 0; k < 40; k++) { P.reset(); P._strike(500, 470, 1, 20); idle(1); if (P.boltx[2] > 0) plainBranched++; if (P.boltx[7] !== 0 || P.boltx[1] !== PLAIN.top) plainNu++; }
  check('a plain bolt (a tap, the Chain, a storm) is in the old look: from ' + PLAIN.top + ' m up, never branching', plainBranched === 0 && plainNu === 0, { plainBranched, plainNu });
  { P.reset(); P._strike(500, 470, 1, 20); let n = 0; do { idle(1); n++; } while (P.bolts[3] > 0 && n < 30);
    check('... drawn for ' + PLAIN.life + ' s (a volley bolt ' + BOLT.life + ' s)', Math.abs(n / 30 - PLAIN.life) < 0.04, { s: n / 30 }); }
  soil.fill(0); P.reset(); P._strike(500, 470, 1, 20, 1, 'quiet'); idle(1);
  check('... on flat open ground there is nothing to branch onto', P.boltx[2] === 0 && P.thunder.length === 0, Array.from(P.boltx.slice(0, 4)));
  // 2. the giant bolt
  for (let j = 145; j <= 170; j += 3) for (let i = 155; i <= 180; i += 3) soil[(j * 1024 + i) * 4 + 3] = 1;
  P.reset(); const hg = tap(LIGHTNING, 0), ring = pulses().find(b => b.kind === 15), heat = pulses().find(b => b.kind === 6);
  check('tapped at the smallest size (4 m, under ' + GIANT.under + ' m): the giant bolt in the old look (no branches, among trees too), thick, from high up, heat ' + GIANT.burn + ' times a plain strike\'s, a blast of force ' + GIANT.ring + ' m out, a long roll of thunder, struck ' + GIANT.hit + ' m round',
    hg === 'Giant bolt' && P.boltx[0] === GIANT.size && P.boltx[1] === GIANT.top && P.boltx[2] === 0 && P.boltx[7] === 0 && ring && ring.r === GIANT.ring && near(ring.s, GIANT.push, 1e-6) && heat && heat.r === GIANT.heat && near(heat.s, GIANT.burn, 1e-6)
      && P.thunder.length === 1 && P.thunder[0].roll === GIANT.roll && P.thunder[0].hit === GIANT.hit && P.flash >= 2, { hg, ring, heat, x: Array.from(P.boltx.slice(0, 8)), th: P.thunder });
  check('... about three times what it was (build 937: heat 9 m round at 1, a blast 48 m out at 1, shaking 140 m round, a 4.5 s roll)',
    GIANT.ring === 3 * 48 && GIANT.push === 3 && GIANT.burn === 3 && GIANT.heat * GIANT.heat >= 3 * 81 && GIANT.shake === 3 * 140 && GIANT.roll >= 2.5 * 4.5, GIANT);
  soil.fill(0);
  // 3. the volley
  P.reset(); const A100 = areaFor(100, LIGHTNING), hv = tap(LIGHTNING, A100);
  let total = P.thunder.length, most = 0, far = 0, rings = 0, oldLook = 0; const all = [...P.thunder];
  for (let f = 0; f < 75; f++) {
    step(); total += P.thunder.length; all.push(...P.thunder);
    let drawn = 0; for (let q = 0; q < 4; q++) { if (P.bolts[q * 4 + 3] > 0) drawn++; if (P.bolts2[q * 4 + 3] > 0) drawn++; }
    for (let q = 0; q < drawn; q++) if (P.boltx[q * 12 + 7] !== 1) oldLook++;
    most = Math.max(most, drawn); if (pulses().some(b => b.kind === 15)) rings++;
  }
  for (const t of all) far = Math.max(far, Math.hypot(t.x - 500, t.z - 470));
  check('tapped at 100 m: a volley, ' + VOLLEY.n + ' bolts over ' + VOLLEY.over + ' s all over the area, up to eight drawn at once, all in the new look, no rings of force',
    hv === 'Volley' && total === VOLLEY.n && far <= 100 + VOLLEY.look + 0.01 && far > 50 && most > 4 && most <= 8 && rings === 0 && oldLook === 0, { hv, total, far, most, rings, oldLook });
  P.reset(); const h14 = tap(LIGHTNING, M14), h300 = (P.reset(), tap(LIGHTNING, areaFor(300, LIGHTNING)));
  check('... at 14 m and at 300 m a tap is still one bolt', h14 === 'Bolt' && h300 === 'Bolt', { h14, h300 });
  // 4. ball lightning
  P.reset(); at(500, 470); tap(LIGHTNING, M14); press(LIGHTNING, M14); keep(600);
  const o = P.orb, y0 = o.y;
  check('the storm double tapped and held: ball lightning floats at the aim, ' + ORB.hover + ' m up, and is drawn', P.ability === 'orb' && o.on && o.held && P.form === 'Ball lightning' && near(o.x, 500, 0.01) && y0 > ORB.hover - 0.6 && y0 < ORB.hover + 1.6 && P.orbF[3] > 0, { ab: P.ability, form: P.form, o: { ...o } });
  at(530, 470); keep(1000);
  check('... led by the aim, at up to ' + ORB.led + ' m/s', o.x > 500 + ORB.led * 0.8 && o.x <= 500 + ORB.led * 1.05 && P.form === 'Ball lightning: led', { x: o.x, form: P.form });
  letGo(); P.windAt = () => [5, 0]; const x1 = o.x; let arcs = 0;
  for (let f = 0; f < 90; f++) { step(); if (P.orbF[7] > 0) arcs++; }
  check('... let go, it drifts with the wind and crackles (arcs leap from it)', !o.held && o.on && o.x > x1 + 1 && arcs > 10, { x1, x: o.x, arcs });
  idle(ORB.life * 30 + 10);
  check('... and is gone after ' + ORB.life + ' s', !o.on && P.orbF.every(v => v === 0), { on: o.on, age: o.age });
  P.reset(); tap(LIGHTNING, M14); const hq = tap(LIGHTNING, M14);
  check('... double tapped and let go at once: a ball there at once, drifting off', hq === 'Ball lightning' && P.orb.on && !P.orb.held, { hq, on: P.orb.on });
  P.reset(); P.windAt = () => [0, 0]; }

// ---- time made more (the owner on build 933: "if I keep holding forward it goes even faster"; on build 946: "get rid
// of the future and past look though just make it speed or reverse things")
{ const { RUSH } = await import('../../src/game/powers.js');
  P.setMap(flat); P.reset(); at(500, 470);
  const A50 = WHOLE * Math.log(50 / 4) / Math.log(1500 / 4);
  press(TIME, A50, [1, 0]); keep(1000); const s1 = B(0).s;
  let s5 = 0, booms = 0, fires = 0;
  for (let t = 0; t < 8000; t += 33.3) { input.cast.heldMs += 33.3; step(); booms += P.thunder.length; if (pulses().some(b => b.kind === 2)) fires++; if (Math.abs(t - 4000) < 17) s5 = B(0).s; }
  const b = B(0);
  check('fast forward held on keeps speeding up: 8 times at first, then doubling, to ' + RUSH.most + ' times (the simulation itself at most ' + RUSH.sim + ')',
    // (round 3: to the sky's x24, where the label used to climb on to x512 while nothing in the world went past x24)
    s1 < 8 && s5 >= RUSH.most - 1 - 1e-6 && b.s + 1 === RUSH.most && P.form === 'Fast forward ×' + RUSH.most && near(P.timeAt(500, 470).scale, RUSH.sim, 1e-6), { s1, s5, s: b.s, form: P.form });
  check('... and only that: no bombs, no flames, nothing kept of it', booms === 0 && fires === 0 && P.eras === undefined && P.eraF === undefined, { booms, fires });
  letGo(); idle(60);
  check('let go, time runs as usual again', !pulses().some(q => q.kind === 16) && near(P.timeAt(500, 470).scale, 1, 1e-6), pulses().map(q => q.kind));
  press(TIME, A50, [0, -1]); keep(1000); const r1 = B(0).s, f1 = P.form;
  keep(5000); const r6 = B(0).s, f6 = P.form, tm = P.timeAt(500, 470);
  check('a rewind held on goes back ever faster too (to ' + RUSH.back + ' times as fast as at first)', f1 === 'Rewind' && r1 <= 1 && r6 > 8 && r6 <= RUSH.back && /^Rewind ×(16|8)$/.test(f6) && tm.rewind === 1 && tm.back > 8, { r1, r6, f1, f6, back: tm.back });
  P.reset(); }

console.log('sizes along the slider:', [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1].map(a => a + ': ' + sizeLabel(a)).join('  '));
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
