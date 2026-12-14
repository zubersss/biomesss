// The neighbour loops of the sand and snow and ground state stages, written out (gpu/unroll.js): each copy is the
// loop's body with its counter fixed, nothing else changed, and anything the writer cannot be sure of is refused.
import assert from 'node:assert';
import { unrollLoop, unrollAll } from '../../src/gpu/unroll.js';
import { GRANULAR, GROUND } from '../../src/gpu/wgsl/sim.js';

// a small loop with a guard
const src = 'fn main() {\n  var s = 0.0;\n  for (var i = 1; i < 4; i++) {\n    if (all(P[i] == p)) { continue; }\n    // a comment with a { brace\n    s += a[i] * b[i];\n  }\n  s += 1.0;\n}\n';
const out = unrollLoop(src, 'for (var i = 1; i < 4; i++) {', 'fn main(');
assert.ok(out, 'the small loop is written out');
assert.ok(!/for \(var i/.test(out), 'no loop left');
for (const k of [1, 2, 3]) {
  assert.ok(out.includes(`if (!(all(P[${k}] == p))) {`), 'guard ' + k);
  assert.ok(out.includes(`s += a[${k}] * b[${k}];`), 'body ' + k);
}
assert.ok(out.trimEnd().endsWith('s += 1.0;\n}'), 'what follows the loop is kept');
// refused: the counter used other than as an index, a break, a missing loop, a marker twice
assert.strictEqual(unrollLoop('fn main() { for (var i = 0; i < 2; i++) { s += f32(i); } }', 'for (var i = 0; i < 2; i++) {', 'fn main('), null);
assert.strictEqual(unrollLoop('fn main() { for (var i = 0; i < 2; i++) { if (a[i] > 0.0) { break; } } }', 'for (var i = 0; i < 2; i++) {', 'fn main('), null);
assert.strictEqual(unrollLoop('fn main() { }', 'for (var i = 0; i < 2; i++) {', 'fn main('), null);
assert.strictEqual(unrollLoop('fn main() { } fn main() { for (var i = 0; i < 2; i++) { s += a[i]; } }', 'for (var i = 0; i < 2; i++) {', 'fn main('), null);

// the real stages: written out, and each copy rolled back is the loop's body again
const loopsG = [['for (var j = 0; j < 5; j++) {', 'fn main('], ['for (var i = 1; i < 5; i++) {', 'fn main(']];
const gran = unrollAll(GRANULAR, loopsG);
assert.ok(gran, 'sand and snow written out');
const body = code => { const a = code.indexOf('for (var i = 1; i < 5; i++) {'); return code.slice(a, code.indexOf('// what falls into the portal here', a)); };
const loopBody = body(GRANULAR).replace(/^for \(var i = 1; i < 5; i\+\+\) \{\n\s*if \(all\(P\[i\] == p\)\) \{ continue; \}\n/, '');
for (const k of [1, 2, 3, 4]) {
  const a = gran.indexOf(`if (!(all(P[${k}] == p))) {      // (i = ${k})\n`);
  assert.ok(a > 0, 'copy ' + k);
  const from = a + `if (!(all(P[${k}] == p))) {      // (i = ${k})\n`.length;
  const copy = gran.slice(from, from + loopBody.length - 4).replaceAll(`[${k}]`, '[i]');
  assert.strictEqual(copy, loopBody.slice(0, loopBody.length - 4), 'copy ' + k + ' is the body');
}
assert.ok(!/for \(var i = 1; i < 5; i\+\+\)/.test(gran) && !/for \(var j = 0; j < 5; j\+\+\)/.test(gran), 'both loops gone');
// outside the loops nothing changed
const outside = c => c.slice(0, c.indexOf('if (U.portal[0].w > 0.0) {')) + c.slice(c.indexOf('// what falls into the portal here'));
assert.strictEqual(outside(gran), outside(GRANULAR), 'sand and snow outside its loops unchanged');

const ground = unrollAll(GROUND, [['for (var i = 0; i < 4; i++) {', 'var heatIn = 0.0; var lap = 0.0;']]);
assert.ok(ground, 'ground state written out');
// (round L2's spread: a neighbour that is part of the front spreads no warmth, so lap's line takes a select)
for (const k of [0, 1, 2, 3]) assert.ok((ground.includes(`lap += sn[${k}].y - T;`) || ground.includes(`lap += select(sn[${k}].y - T, 0.0, sn[${k}].w <`)) && ground.includes(`let hn = hN4[${k}];`), 'ground copy ' + k);
assert.ok(ground.includes('for (var i = 0; i < 4; i++) { let sp = U.sources[i];'), 'the springs loop after it is kept');
console.log('unroll: ok (sand and snow', gran.length - GRANULAR.length, 'chars more; ground state', ground.length - GROUND.length, ')');
