// The powers' own logic, without the game: feeds it thumbs and reads the brushes it writes.
// Run: node tools/tests/powers.test.mjs
import { Powers, radiusOf, sizeLabel, WHOLE } from '../../src/game/powers.js';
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
check('... and the game is told of it', P.whirl.speed === 0, P.whirl);   // (released by now)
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
// a tap
input.sel = 0; input.cast.down = true; input.cast.pressed = true; input.cast.heldMs = 0; P.update(1 / 30, input, player, aim, yaw, 3072);
input.cast.pressed = false; input.cast.down = false; input.cast.released = true; input.cast.heldMs = 120; const hint = P.update(1 / 30, input, player, aim, yaw, 3072); input.cast.released = false;
check('wind tapped: a gust that rings on', hint === 'Gust' && P.tapped === 0 && B(4).kind === 1 && B(4).s > 40, B(4));
for (let i = 0; i < 30; i++) P.update(1 / 30, input, player, aim, yaw, 3072);
check('... and dies away', B(4).kind === 0, B(4));
check('size labels', sizeLabel(0) === '4 m' && sizeLabel(0.2) === '15 m' && sizeLabel(WHOLE) === 'whole map' && sizeLabel(0.9).endsWith(' m'), [sizeLabel(0), sizeLabel(0.2), sizeLabel(0.5), sizeLabel(0.9), sizeLabel(1)]);
console.log('sizes along the slider:', [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1].map(a => a + ': ' + sizeLabel(a)).join('  '));
process.exit(ok ? 0 : 1);
