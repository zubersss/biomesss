// The powers' own logic, without the game: feeds it thumbs and reads the brushes it writes.
// Run: node tools/tests/powers.test.mjs
import { Powers, radiusOf, sizeLabel, WHOLE, CRUSH_REACH } from '../../src/game/powers.js';
const brushes = new Float32Array(96), P = new Powers(brushes);
const player = { x: 500, z: 500 }, aim = { x: 500, y: 3, z: 470 }, yaw = 0;       // looking north (-z)
const input = { sel: 0, area: 0.2, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
const B = k => ({ x: brushes[k * 12], z: brushes[k * 12 + 1], r: +brushes[k * 12 + 2].toFixed(1), kind: brushes[k * 12 + 3], dx: +brushes[k * 12 + 4].toFixed(2), dz: +brushes[k * 12 + 5].toFixed(2), s: +brushes[k * 12 + 6].toFixed(3), mode: brushes[k * 12 + 7], last: +brushes[k * 12 + 11].toFixed(2) });
// hold a power for `ms`, with the thumb slid (dx right, dy up) or not; returns the brush near the end and the form's name
function hold(sel, area, ms, dir) {
  input.sel = sel; input.area = area; const c = input.cast;
  c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0;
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
r = hold(2, 0.8, 2600); check('water over a wide area: rain, far gentler per square metre', r.form === 'Rain' && r.b.r > 300 && r.b.s < 0.02 && r.b.s > 0.0003, r);
r = hold(2, 1.0, 2600); check('water, whole map: centred on the map, covers all of it', r.b.x === 1536 && r.b.z === 1536 && r.b.r > 5000 && r.reticle.r === 0, r);
r = hold(3, 0.2, 2600); check('gravity, thumb still: gather', r.form === 'Gather' && r.b.mode === 2, r);
r = hold(3, 0.2, 2600, [0, 1]); check('gravity, thumb up: lift', r.form === 'Lift' && r.b.mode === 3 && r.b.last === -1 && r.b.s > 2.5, r);
r = hold(3, 0.2, 2600, [0, -1]); check('gravity, thumb down: crush', r.form === 'Crush' && r.b.last === 1 && r.b.s > 5, r);
r = hold(3, 0.2, 2600, [1, 0]); check('gravity, thumb right: pull east', r.form === 'Pull' && r.b.dx > 20 && Math.abs(r.b.last) < 0.01, r);
// crushing reaches 50 m at most
r = hold(3, 0.8, 2600, [0, -1]); check('crush with the slider at 600 m: 50 m, at the aim', r.b.r === CRUSH_REACH && r.b.x === 500 && r.b.z === 470 && r.reticle.r === CRUSH_REACH && r.form.startsWith('Crush'), r);
r = hold(3, 0.8, 2600, [0, 1]); check('... but a lift is as wide as the slider says', r.b.r > 300, r);
// a wind let go blows on and dies away
for (let i = 0; i < 40; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
r = hold(0, 0.2, 2600, [0, 1]);
const lingering = [4, 5, 6].map(B).find(b => b.kind === 1 && b.mode === 0);
check('a wind let go blows on', !!lingering && lingering.s > 30 && lingering.dz < -0.99, [4, 5, 6].map(B));
for (let i = 0; i < 260; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
check('... and has died away nine seconds later', ![4, 5, 6].map(B).some(b => b.kind === 1), [4, 5, 6].map(B));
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
r = hold(4, 0.2, 2600, [1, 0]); check('ice sent right: a wall east of the aim', r.form === 'Ice wall' && r.b.kind === 5 && r.b.x > 520 && Math.abs(r.b.z - 470) < 0.5 && r.b.r < radiusOf(0.2), r);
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
// a tap
input.sel = 0; input.cast.down = true; input.cast.pressed = true; input.cast.heldMs = 0; P.update(1 / 30, input, player, aim, yaw, 3072);
input.cast.pressed = false; input.cast.down = false; input.cast.released = true; input.cast.heldMs = 120; const hint = P.update(1 / 30, input, player, aim, yaw, 3072); input.cast.released = false;
check('wind tapped: a gust that rings on', hint === 'Gust' && P.tapped === 0 && [4, 5, 6].map(B).some(b => b.kind === 1 && b.s > 40), [4, 5, 6].map(B));
for (let i = 0; i < 30; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
check('... and dies away', ![4, 5, 6].map(B).some(b => b.kind === 1 && b.s > 40), [4, 5, 6].map(B));
for (let i = 0; i < 60; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
input.sel = 4; input.cast.down = true; input.cast.pressed = true; input.cast.heldMs = 0; P.update(1 / 30, input, player, aim, yaw, 3072);
input.cast.pressed = false; input.cast.down = false; input.cast.released = true; input.cast.heldMs = 100; const hint2 = P.update(1 / 30, input, player, aim, yaw, 3072); input.cast.released = false;
check('ice tapped: a burst', hint2 === 'Ice burst' && [4, 5, 6].map(B).some(b => b.kind === 5), [4, 5, 6].map(B));
check('size labels', sizeLabel(0) === '4 m' && sizeLabel(0.2) === '15 m' && sizeLabel(WHOLE) === 'whole map' && sizeLabel(0.9).endsWith(' m'), [sizeLabel(0), sizeLabel(0.2), sizeLabel(0.5), sizeLabel(0.9), sizeLabel(1)]);
console.log('sizes along the slider:', [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1].map(a => a + ': ' + sizeLabel(a)).join('  '));
process.exit(ok ? 0 : 1);
