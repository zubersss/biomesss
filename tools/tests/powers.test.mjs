// The powers' own logic, without the game: feeds it thumbs and reads the brushes it writes.
// Run: node tools/tests/powers.test.mjs
import { Powers, radiusOf, sizeLabel, WHOLE, CRUSH_REACH, LIMIT, NAMES, WIND, FIRE, WATER, GRAVITY, ICE, LIGHTNING, MIST, BLOOM, TIME, SPACE } from '../../src/game/powers.js';
const brushes = new Float32Array(96), P = new Powers(brushes);
const player = { x: 500, z: 500 }, aim = { x: 500, y: 3, z: 470 }, yaw = 0;       // looking north (-z)
const input = { sel: 0, area: 0.2, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const B = k => ({ x: brushes[k * 12], z: brushes[k * 12 + 1], r: +brushes[k * 12 + 2].toFixed(1), kind: brushes[k * 12 + 3], dx: +brushes[k * 12 + 4].toFixed(2), dz: +brushes[k * 12 + 5].toFixed(2), s: +brushes[k * 12 + 6].toFixed(3), mode: brushes[k * 12 + 7], last: +brushes[k * 12 + 11].toFixed(2) });
// hold a power for `ms`, with the thumb slid (dx right, dy up) or not; returns the brush near the end and the form's name
function hold(sel, area, ms, dir, str) {
  input.sel = sel; input.area = area; const c = input.cast;
  c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0; c.mag = c.peak = str === undefined ? 1 : str;
  let hint = '', b = null;
  for (let t = 0; t <= ms; t += 33.3) { c.heldMs = t; hint = P.update(1 / 30, input, player, aim, yaw, 3072) || hint; c.pressed = false; b = B(0); }
  const reticle = { ...P.reticle };
  c.down = false; c.released = true; P.update(1 / 30, input, player, aim, yaw, 3072); c.released = false;
  return { form: hint, b, reticle };
}
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
let r;
r = hold(0, 0.2, 2600, [0, 1]); check('wind sent away: a stream north at storm speed', r.form === 'Wind' && r.b.kind === 1 && r.b.mode === 0 && r.b.dz < -0.99 && r.b.s > 40 && Math.abs(r.b.r - radiusOf(0.2)) < 0.1, r);
r = hold(0, 0.2, 1500, [1, 0]); check('wind sent right: east', r.b.dx > 0.99 && Math.abs(r.b.dz) < 0.01 && r.reticle.arrow > 0, r);
r = hold(0, 0.2, 1500); check('wind, thumb still: a whirl', r.form === 'Whirl' && r.b.mode === 1 && r.reticle.arrow === 0, r);
r = hold(1, 0.2, 2600); check('fire: heat over the area', r.form === 'Heat' && r.b.kind === 2 && r.b.s > 2500 && r.b.dx === 0, r);
r = hold(1, 0.2, 1500, [-1, 0]); check('fire sent left: driven west', r.form === 'Driven fire' && r.b.dx < -0.99, r);
r = hold(2, 0.2, 2600); check('water: pours', r.form === 'Pour' && r.b.kind === 3 && r.b.s > 0.8 && r.b.s < 1.5, r);
r = hold(2, 0.2, 1500, [0, -1]); check('water sent toward the eye: a surge south', r.form === 'Surge' && r.b.dz > 0.99, r);
r = hold(2, 1.0, 2600); check('water with the slider at the top: 50 m, at the aim, gentler per square metre', r.b.x === 500 && r.b.z === 470 && Math.abs(r.b.r - LIMIT) < 0.1 && r.b.s < 0.2, r);
r = hold(0, 1.0, 2600, [0, 1]); check('only the wind covers the whole map', r.b.x === 1536 && r.b.z === 1536 && r.b.r > 5000 && r.reticle.r === 0, r);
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
r = hold(4, 0.2, 2600); check('ice, thumb still: it grows over the area, to a set height', r.form === 'Freeze' && r.b.kind === 5 && r.b.s > 1 && r.b.last > 1, r);
r = hold(4, 0.4, 2600, [1, 0]); check('ice sent right: a wall east of the aim', r.form === 'Ice wall' && r.b.kind === 5 && r.b.x > 520 && Math.abs(r.b.z - 470) < 0.5 && r.b.r < radiusOf(0.4, 4), r);
// the black hole: a gather held on the smallest area
r = hold(3, 0.2, 4000); check('a gather at 15 m held 4 s stays a gather', r.form === 'Gather' && !P.hole.on, { form: r.form, hole: P.hole.on });
{
  input.sel = 3; input.area = 0; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false;
  let born = -1, forms = new Set();
  for (let t = 0; t <= 3600; t += 33.3) { c.heldMs = t; forms.add(P.update(1 / 30, input, player, aim, yaw, 3072)); c.pressed = false; if (P.hole.born) born = t; }
  check('a gather at 4 m held: a black hole after about two and a half seconds', born > 2200 && born < 2900 && P.hole.on && P.hole.x === 500 && P.hole.z === 470, { born, forms: [...forms] });
  c.down = false; c.released = true; P.update(1 / 30, input, player, aim, yaw, 3072); c.released = false;
  let maxPull = 0, flashed = 0, lasted = 0;
  for (let i = 0; i < 300 && P.hole.on; i++) { P.update(1 / 30, input, player, aim, yaw, 3072); maxPull = Math.max(maxPull, P.hole.pull); flashed = Math.max(flashed, P.hole.flash); lasted++; }
  check('... it runs its course by itself, flashes and is gone', maxPull > 0.99 && flashed > 0.9 && !P.hole.on && lasted > 150 && lasted < 260 && P.hole.pull === 0, { maxPull, flashed, lasted });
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
check('every power but the wind: 4 m to 50 m, never the whole map', [1, 2, 3, 4, 5, 6, 7, 8, 9].every(p => sizeLabel(0, p) === '4 m' && sizeLabel(1, p) === '50 m' && sizeLabel(WHOLE, p) !== 'whole map'), [1, 5, 9].map(p => [sizeLabel(0, p), sizeLabel(0.5, p), sizeLabel(1, p)]));

// ---- the newer five: lightning, mist, bloom, time, space; and how they meet the others
const ALL = [1, 2, 3, 4, 5, 6, 7];
const pulses = () => ALL.map(B).filter(b => b.kind > 0);
const step = () => P.update(1 / 30, input, player, aim, yaw, 3072);
const idle = n => { for (let i = 0; i < n; i++) step(); };
const tap = (sel, area = 0.5) => { input.sel = sel; input.area = area; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; c.mag = c.peak = 1; step();
  c.pressed = false; c.down = false; c.released = true; c.heldMs = 120; const h = step(); c.released = false; return h; };
// press and keep holding (keep: for so many more ms), then let go
const press = (sel, area, dir, str) => { input.sel = sel; input.area = area; const c = input.cast; c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0; c.mag = c.peak = str === undefined ? 1 : str; step(); c.pressed = false; };
const keep = ms => { const c = input.cast, t0 = c.heldMs; for (let t = 33.3; t <= ms; t += 33.3) { c.heldMs = t0 + t; step(); } };
const letGo = () => { const c = input.cast; c.down = false; c.released = true; const h = step(); c.released = false; c.hasDir = false; return h; };
const puffs = () => { const o = []; for (let k = 0; k < 8; k++) if (P.fogs[k * 4 + 3] > 0) o.push({ x: +P.fogs[k * 4].toFixed(2), z: +P.fogs[k * 4 + 1].toFixed(2), r: +P.fogs[k * 4 + 2].toFixed(2), d: +P.fogs[k * 4 + 3].toFixed(3), rise: +P.fogRise[k].toFixed(2) }); return o; };
const at = (x, z) => { aim.x = x; aim.z = z; };
const lastBolt = () => P.thunder[P.thunder.length - 1];
const near = (a, b, e) => Math.abs(a - b) <= e;

check('ten powers, named, in this order', NAMES.join() === 'Wind,Fire,Water,Gravity,Ice,Lightning,Mist,Bloom,Time,Space' && WIND === 0 && FIRE === 1 && WATER === 2 && GRAVITY === 3 && ICE === 4 && LIGHTNING === 5 && MIST === 6 && BLOOM === 7 && TIME === 8 && SPACE === 9, NAMES);
P.reset(); at(500, 470);

// lightning
{ let strikes = 0, rain = 0; press(LIGHTNING, 0.6);
  // (the bolts come at random: the third is sure to have struck by 4.1 s)
  for (let t = 0; t <= 4500; t += 33.3) { input.cast.heldMs = t; step(); strikes += P.thunder.length; rain = Math.max(rain, P.sky.rain); }
  const form = P.form; letGo();
  check('lightning held: a thunderstorm, rain and several bolts', strikes >= 3 && rain > 0.5 && form === 'Thunderstorm', { strikes, rain, form }); }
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
press(MIST, 0.5); keep(3000);
{ const f = puffs(), R = radiusOf(0.5, MIST);
  check('mist held: puffs of fog settle at random over the area, several of them', P.form === 'Mist' && f.length >= 6 && f.every(p => Math.hypot(p.x - 500, p.z - 470) <= R && near(p.r, Math.max(4, R * 0.45), 0.01)), f);
  check('... with no brush of its own', B(0).kind === 0, B(0));
  keep(3000); const g = puffs();
  check('... eight at most, the later ones thicker', g.length === 8 && g[7].d > 0.85 && g[7].d <= 0.9 && g.every(p => p.d >= 0.3), g); }
letGo(); idle(300);
check('... they stay when let go: still there ten seconds later', puffs().length === 8 && puffs().every(p => p.d > 0.2), puffs());
idle(700);
check('... and gone after half a minute', puffs().length === 0, puffs());
press(MIST, 0.5, [1, 0]); keep(1500);
{ const form = P.form; letGo(); const a = puffs(); idle(30); const b = puffs(), moved = b[b.length - 1].x - a[a.length - 1].x;
  check('mist sent right: a fog bank, its puffs drifting east at a few metres a second', form === 'Fog bank' && moved > 4.5 && moved < 6 && near(b[b.length - 1].z, a[a.length - 1].z, 0.01), { form, moved }); }
P.reset();
{ const h = tap(MIST), f = puffs();
  check('mist tapped: one thick puff at the aim', h === 'Puff of mist' && P.tapped === MIST && f.length === 1 && f[0].x === 500 && f[0].z === 470 && near(f[0].r, radiusOf(0.5, MIST) * 0.6, 0.01) && near(f[0].d, 0.75, 0.005), f);
  idle(240); check('... thinning away over its last seconds', puffs().length === 1 && puffs()[0].d < 0.45, puffs());
  idle(70); check('... and gone after ten seconds', puffs().length === 0, puffs()); }
// the wind carries it
P.reset(); tap(MIST);
P._pulse(1.0, 500, 470, 30, 1, 1, 0, 20, 0, 3, 1, undefined, undefined, 0, true);          // a stream east at 20 m/s over it, held steady
idle(15);
{ const f = puffs()[0]; check('a 20 m/s stream over a puff carries it down wind, tears it thin and spreads it', f && f.x > 506 && f.x < 510 && near(f.z, 470, 0.01) && f.d < 0.6 && f.d > 0.4 && f.r > 9.5, f); }
P.reset(); P.windAt = () => [0, -5]; tap(MIST); idle(30);
{ const f = puffs()[0]; check('the weather\'s wind carries it too (at 0.8 of its speed); a breeze does not thin it', f && f.z > 465.5 && f.z < 466.5 && f.d === 0.75, f); }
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
P.reset(); tap(MIST); press(TIME, 0.5, [1, 0]); keep(1800);
check('fast forward over a puff: it thins and lives out its ten seconds eight times as fast (gone in under two)', puffs().length === 0, puffs());
letGo();
P.reset(); tap(MIST); press(TIME, 0.5, [0, -1]); keep(1800);
check('rewound, a puff fades away (drawn back to how it was: no mist)', puffs().length === 0, puffs());
letGo();

// bloom
P.reset();
r = hold(BLOOM, 0.5, 2000); check('bloom held: everything grows back over the area', r.form === 'Bloom' && r.b.kind === 9 && r.b.mode === 0 && r.b.s > 0.6 && r.b.x === 500 && r.reticle.kind === BLOOM + 1, r);
r = hold(BLOOM, 0.5, 1500, [1, 0]); check('bloom sent right: wild growth runs out east', r.form === 'Wild growth' && r.b.kind === 9 && r.b.mode === 1 && r.b.x > 510, r);
check('bloom tapped: a burst of bloom', tap(BLOOM) === 'Burst of bloom' && pulses().some(b => b.kind === 9 && b.mode === 2 && b.s > 0.9), pulses());

// time
P.reset();
press(TIME, 0.5); keep(300);
{ const b = B(0); check('time held still: slow time; barely held, a little under half the pace (0.45 .. 0.5 of it taken out)', P.form === 'Slow time' && b.kind === 16 && b.mode === 0 && b.s >= 0.45 && b.s < 0.5 && b.x === 500 && b.z === 470 && near(b.r, radiusOf(0.5, TIME), 0.1) && b.dx === 0 && b.dz === 0, b); }
keep(3000);
{ const b = B(0), t = P.timeAt(500, 470), far = P.timeAt(800, 470);
  check('... held long: a twentieth of the pace (0.95 taken out)', b.s > 0.94 && b.s <= 0.951 && b.last > 0.99, b);
  check('timeAt: in the middle of slow time its pace; far off as usual', near(t.scale, 1 - b.s, 0.002) && t.rewind === 0 && far.scale === 1 && far.rewind === 0, { t, far }); }
letGo();
{ const p = pulses().find(b => b.kind === 16); check('... let go, it comes back to the usual pace over a second', p && p.mode === 0 && p.s > 0.9, pulses());
  idle(24); const q = pulses().find(b => b.kind === 16); check('... (fading: the pace nearly back)', q && q.s < 0.5 && P.timeAt(500, 470).scale > 0.5, q);
  idle(8); check('... (gone)', !pulses().some(b => b.kind === 16), pulses()); }
press(TIME, 0.5, [1, 0]); keep(1500);
{ const b = B(0); check('time sent sideways: fast forward, up to eight times the pace, and no arrow on the ground', P.form === 'Fast forward' && b.kind === 16 && b.mode === 1 && b.s > 6.9 && near(P.timeAt(500, 470).scale, 1 + b.s, 0.01) && P.reticle.arrow === 0, { b, reticle: P.reticle }); }
letGo(); check('... let go, it eases back too', pulses().some(b => b.kind === 16 && b.mode === 1), pulses()); idle(40);
r = hold(TIME, 0.5, 1500, [0, 1], 0.5); check('time sent away, half way: fast forward at four and a half times the pace', r.form === 'Fast forward' && r.b.mode === 1 && near(r.b.s, 3.5, 0.05), r);
idle(40);
press(TIME, 0.5, [0, -1], 0.5); keep(1500);
{ const b = B(0), t = P.timeAt(500, 470); check('time slid toward the eye: rewind, drawn back with 0.2 + 0.8 x how far it slid', P.form === 'Rewind' && b.kind === 16 && b.mode === 2 && near(b.s, 0.6, 0.01) && near(t.rewind, b.s, 0.001) && t.scale === 1, { b, t }); }
letGo(); check('... let go, nothing lingers', !pulses().some(b => b.kind === 16), pulses());
r = hold(TIME, 0.5, 1500, [1, -0.5]); check('slid down but more sideways: fast forward, not rewind', r.form === 'Fast forward', r);
idle(40);
{ const h = tap(TIME), s = pulses().find(b => b.kind === 16), R = radiusOf(0.5, TIME);
  check('time tapped: it stops over the area', h === 'Stop time' && P.tapped === TIME && s && s.mode === 3 && near(s.s, 0.98, 0.001) && near(s.r, R, 0.1), s);
  const mid = P.timeAt(500, 470), half = P.timeAt(500 + 0.75 * R, 470), out = P.timeAt(500 + R + 0.5, 470);
  check('timeAt: stopped in the middle (0.02), half of it three quarters of the way out, as usual beyond', near(mid.scale, 0.02, 0.001) && near(half.scale, 0.51, 0.01) && out.scale === 1, { mid, half, out });
  idle(73); const s2 = pulses().find(b => b.kind === 16); check('... still stopped after two and a half seconds (it does not fade)', s2 && near(s2.s, 0.98, 0.001), s2);
  idle(19); check('... and running again after three', !pulses().some(b => b.kind === 16), pulses()); }
P.reset(); tap(TIME); tap(LIGHTNING); idle(15);
check('a bolt struck where time is stopped hangs there', P.bolts[3] > 0 && P.bolts[3] < 0.1, Array.from(P.bolts.slice(0, 4)));
P.reset(); tap(LIGHTNING); idle(15);
check('... where it is not, it is gone in a third of a second', P.bolts[3] === 0, Array.from(P.bolts.slice(0, 4)));

// space
P.setMap({ cell: 3, n: 1024, size: 3072, solidAt: () => 0, soil: new Float32Array(1024 * 1024 * 4) });
P.reset(); at(500, 470);
press(SPACE, 0.5); keep(3000);
{ const p = Array.from(P.portals); check('space held still: a portal opens at the aim, 12 m across held long, on its own (not linked)', P.form === 'Portal' && p[0] === 500 && p[1] === 470 && p[2] > 11.5 && p[2] <= 12 && p[3] > 0.99 && p[7] === 0 && p[6] === 45 && P.throughPortal(500, 470) === null && near(P.reticle.r, p[2], 1e-4) && P.reticle.kind === SPACE + 1 && B(0).kind === 0, { p, reticle: P.reticle }); }
letGo();
at(531.7, 455.2); press(SPACE, 0.5); keep(400);
{ const p = Array.from(P.portals), cells = [...P.portalCells];
  check('a second held: its exit, linked, a whole number of map cells from the entrance', p[7] === 1 && p[0] === 500 && p[1] === 470 && near(p[4], 531.7, 1.5) && near(p[5], 455.2, 1.5) && cells[0] === 11 && cells[1] === -5 && near(p[4] - p[0], cells[0] * 3, 1e-3) && near(p[5] - p[1], cells[1] * 3, 1e-3), { p, cells });
  check('... sized by the newest (small, held briefly), nothing through until it is half open', p[2] < 6 && p[3] < 0.5 && P.throughPortal(500, 470) === null, p); }
letGo(); idle(20);
{ const p = Array.from(P.portals), w = P.throughPortal(503, 471);
  check('throughPortal: in the entrance, out of the exit at the same offset; elsewhere, nowhere', p[3] > 0.99 && w && w[0] === 536 && w[1] === 456 && P.throughPortal(500, 470 + p[2] + 0.5) === null && P.throughPortal(533, 455) === null, { p, w }); }
at(480, 420); press(SPACE, 0.5); keep(1000);
{ const p = Array.from(P.portals), cells = [...P.portalCells];
  check('a third held: the older is gone, the other is now the entrance and the new one its exit', p[7] === 1 && p[0] === 533 && p[1] === 455 && near(p[4], 480, 1.5) && near(p[5], 420, 1.5) && cells[0] === -18 && cells[1] === -12 && near(p[4] - p[0], -54, 1e-3), { p, cells }); }
letGo(); idle(30);
{ const life = P.portals[6]; check('let go, they last 45 s', life > 43.9 && life < 45, life); }
idle(1283);
{ const p = Array.from(P.portals); check('... closing over their last second and a half', p[7] === 1 && p[3] > 0.7 && p[3] < 0.9 && near(p[6], 1.2, 0.05), p); }
idle(45);
check('... then gone', P.portals.every(v => v === 0) && P.portalCells[0] === 0 && P.portalCells[1] === 0, Array.from(P.portals));
P.reset(); at(500, 470); press(SPACE, 0.5, [0, 1], 0.6); keep(1000);
{ const p = Array.from(P.portals), d = Math.hypot(p[4] - p[0], p[5] - p[1]);
  check('space sent away: a pair, the exit 96 m off (15 m + 135 m x 0.6) the way it was sent, on whole cells', P.form === 'Portal pair' && p[7] === 1 && p[0] === 500 && p[1] === 470 && near(d, 96, 2.5) && p[5] < 470 && near(p[4], 500, 1e-3) && P.portalCells[1] === Math.round((p[5] - p[1]) / 3) && p[6] === 45 && near(p[2], 12, 0.01) && p[3] > 0.99, { p, d, form: P.form }); }
letGo(); idle(2);
{ tap(LIGHTNING); const t = lastBolt(), out = P.throughPortal(500, 470);
  check('a bolt that falls in the entrance strikes out of the exit', t && out && t.x === out[0] && t.z === out[1] && t.z < 400, { t, out }); }
{ tap(MIST); const f = puffs(); check('a puff of mist in the entrance comes out of the exit', f.length === 1 && f[0].x === 500 && f[0].z === +P.portals[5].toFixed(2), { f, p: Array.from(P.portals) }); }
P.reset(); player.z = 100; at(500, 70); press(SPACE, 0.5, [0, 1], 1); keep(1000);
{ const p = Array.from(P.portals), n = (p[5] - p[1]) / 3;
  check('... sent toward the map\'s edge: the exit kept 10 m inside it, still on whole cells', p[7] === 1 && p[5] >= 10 && p[5] < 13 && near(n, Math.round(n), 1e-4), p); }
letGo(); player.z = 500; at(500, 470);
P.reset();
{ const h = tap(SPACE), ring = pulses().find(b => b.kind === 15);
  check('space tapped: a blink to the aim, with a small ring of force where you arrive', h === 'Blink' && P.tapped === SPACE && P.blink && P.blink.x === 500 && P.blink.z === 470 && ring && ring.r === 6 && near(ring.s, 0.5, 0.01) && ring.x === 500 && ring.z === 470 && P.portals[7] === 0, { blink: P.blink, ring });
  step(); check('... for that one frame only', P.blink === null, P.blink);
  at(500, 100); tap(SPACE); check('... and never further than 150 m', P.blink && P.blink.x === 500 && near(P.blink.z, 350, 1e-6), P.blink); at(500, 470); }
// reset clears it all
press(SPACE, 0.5); keep(1000); letGo(); tap(MIST); tap(LIGHTNING); tap(SPACE);
{ const before = P.portals[2] > 0 && P.fogs[3] > 0 && P.bolts[3] > 0 && P.blink !== null;
  P.reset();
  check('reset clears portals, the blink, mist and bolts', before && P.portals.every(v => v === 0) && P.portalCells[0] === 0 && P.blink === null && P.fogs.every(v => v === 0) && P.fogRise.every(v => v === 0) && P.bolts.every(v => v === 0), { before }); }

// every power in every form writes only the brushes the simulation knows
{ const seen = new Set(), up = P.update.bind(P);
  P.update = (...a) => { const h = up(...a); for (let k = 0; k < 8; k++) if (brushes[k * 12 + 3]) seen.add(brushes[k * 12 + 3]); return h; };
  for (let p = 0; p < 10; p++) { hold(p, 0.5, 1500); hold(p, 0.5, 1500, [1, 0]); hold(p, 0.5, 1500, [0, -1]); tap(p); idle(30); }
  P.update = up;
  const known = [1, 2, 3, 4, 5, 6, 9, 15, 16];
  check('every power in every form: only brush kinds 1-6, 9, 15 and 16', [...seen].every(k => known.includes(k)) && [6, 9, 15, 16].every(k => seen.has(k)), [...seen].sort((a, b) => a - b)); }

console.log('sizes along the slider:', [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1].map(a => a + ': ' + sizeLabel(a)).join('  '));
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
