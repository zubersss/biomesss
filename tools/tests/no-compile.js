// No pipeline, shader module or bind group layout is made after loading, at any level of any knob (BRIEF.md: "no
// shader compiles during play"). After load it wraps the device's creating calls, draws 8 frames at the start, then
// walks every level of every knob of the governor (governor.force), drawing 4 frames at each (the simulation's slowest
// fields run every 4th frame), and puts each knob back before the next (drawn with the next knob's first level); then
// every knob at its cheapest and every knob at its best together. After the first 8 frames heat and then a lift mark the clouds, so the marks' painting pass and the clouds' reading of them run through the walk. (About 116 frames: some 20 minutes in software.) Any call is a failure, listed
// with the knob and level it came at and where it was made. Last, one module made on purpose shows the wrapper sees it.
// node tools/phys.cjs tools/tests/no-compile.js --url "?place=prairie&nogov" --out shots/nc.png --w 1204 --h 540
// (other packages' new pipelines are checked by running it on the merged tree; also ?place=snow, desert, test)
const dev = g.gpu.device, gov = g.governor;
const NAMES = ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createShaderModule', 'createBindGroupLayout'];
const calls = []; let at = 'after load';
const orig = {};
for (const n of NAMES) {
  orig[n] = dev[n];
  dev[n] = function (desc) {
    const where = (new Error().stack || '').split('\n').slice(2, 5).map(s => s.trim().replace(/\(?https?:\/\/[^/]+\//, '(')).join(' < ');
    calls.push({ call: n, at, label: (desc && desc.label) || '', where: where.slice(0, 300) });
    return orig[n].call(this, desc);
  };
}
const perLevel = []; let marks = false;
const step = async (label, frames) => { at = label; const c0 = calls.length; await h.show(frames); perLevel.push(`${label}: ${calls.length - c0}`); };
try {
  await step('start (default levels)', 8);
  // a burst of powers: heat and a lift mark the clouds (the marks' painting pass and the clouds'
  // reading of them start here, and last through the walk below: they heal over minutes)
  const [px, pz] = g.map.meta.start;
  // (slot 0, the held power's, one after another: the game's own powers rewrite the other slots each frame)
  h.brush(0, { x: px, z: pz, r: 30, kind: 2, s: 3500, mode: 1, last: 1 });
  await step('heat marking the clouds', 4);
  h.brush(0, { x: px + 120, z: pz, r: 30, kind: 4, s: 3, mode: 3, last: -1 });
  await step('a lift marking the clouds', 3);
  h.clearBrushes();
  marks = g.engine.cloudEdit.live;
  for (const k of gov.knobs) {
    for (let l = 0; l < k.levels; l++) { gov.force(k.name, l); await step(`${k.name} ${l}`, 4); }
    gov.force(k.name, k.def);
  }
  // all knobs at their cheapest together, then all at their best (the corners the walk above does not reach)
  for (const k of gov.knobs) gov.force(k.name, k.levels - 1);
  await step('every knob at its cheapest', 8);
  for (const k of gov.knobs) gov.force(k.name, 0);
  await step('every knob at its best', 4);
  for (const k of gov.knobs) gov.force(k.name, k.def);
} finally {
  // the wrapper itself: a module made here must be seen (then the wrapped calls are taken off)
  at = 'self-check'; const n0 = calls.length;
  dev.createShaderModule({ label: 'no-compile self-check', code: '@compute @workgroup_size(1) fn main() {}' });
  var seen = calls.length === n0 + 1; calls.pop();
  for (const n of NAMES) dev[n] = orig[n];
}
const levels = gov.knobs.map(k => `${k.name}: ${k.levels}`).join(', ');
// (the marks must have been live, or the walk proved nothing about the map's painting and the clouds' reading of it)
return { result: !marks ? 'FAIL: no mark was ever live (the powers did not mark the clouds)' : calls.length === 0 && seen ? 'PASS: 0 creations at every level' : (seen ? `FAIL: ${calls.length} creations` : 'FAIL: the wrapper saw nothing'),
  knobs: levels, steps: perLevel.length, perLevel, calls: calls.slice(0, 20), wrapperSeesACall: seen,
  farShape: g.engine.farShape, cloudQuality: g.engine.cloudQuality, cloudMarksLive: marks, cloudMarksLiveAtEnd: g.engine.cloudEdit.live };
