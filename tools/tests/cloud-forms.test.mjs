// The cloud shaders come in two forms (wgsl/clouds.js, `marks`): the plain pair, drawn with while no power has left a
// mark on the clouds, must never mention the marks (so an untouched sky runs the shaders the phone has always run,
// and costs what it always cost); the marked pair must read them. And the two differ in nothing else: taking the
// marks' lines out of the marked form gives the plain form's length back within the lines that were swapped.
// node tools/tests/cloud-forms.test.mjs
import * as C from '../../src/gpu/wgsl/clouds.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
for (const k of ['CLOUD_FIELD', 'CLOUD_MARCH', 'CLOUD_SHADOW', 'CLOUD_RESOLVE']) ok(!/tEdit|cloudEdit/.test(C[k]), k + ' mentions the marks');
for (const k of ['CLOUD_MARCH_MARKS', 'CLOUD_SHADOW_MARKS']) {
  ok(/@binding\(7\) var tEdit/.test(C[k]), k + ' has no marks texture');
  ok((C[k].match(/cloudEdit\(/g) || []).length >= 2, k + ' never reads the marks');
}
ok((C.CLOUD_MARCH_MARKS.match(/cloudEdit\(/g) || []).length === 3, 'the march reads the marks in the field and under the storm, once each');
// nothing but the marks differs: every line of the plain form is in the marked form, in order, but the two swapped
const sameBut = (plain, marked) => {
  const a = plain.split('\n'), b = marked.split('\n'); let j = 0, missing = 0;
  for (const line of a) { let k = j; while (k < b.length && b[k] !== line) k++; if (k < b.length) j = k + 1; else missing++; }
  return missing;
};
// (swapped: the storm's let/var twice and the cover line; and for the gathered heaps, thickC's let/var, the base
// line (it reads deckB) and the thickness line (kept under the layer's top))
ok(sameBut(C.CLOUD_MARCH, C.CLOUD_MARCH_MARKS) <= 6, 'the marked march differs from the plain one in more than the marks: ' + sameBut(C.CLOUD_MARCH, C.CLOUD_MARCH_MARKS) + ' lines');
ok(sameBut(C.CLOUD_SHADOW, C.CLOUD_SHADOW_MARKS) <= 5, 'the marked shadow differs from the plain one in more than the marks: ' + sameBut(C.CLOUD_SHADOW, C.CLOUD_SHADOW_MARKS) + ' lines');
console.log(bad ? bad + ' failed' : 'all passed', JSON.stringify({ march: [C.CLOUD_MARCH.length, C.CLOUD_MARCH_MARKS.length, sameBut(C.CLOUD_MARCH, C.CLOUD_MARCH_MARKS)], shadow: [C.CLOUD_SHADOW.length, C.CLOUD_SHADOW_MARKS.length, sameBut(C.CLOUD_SHADOW, C.CLOUD_SHADOW_MARKS)] }));
process.exit(bad ? 1 : 0);
