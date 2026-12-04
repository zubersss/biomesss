// Nothing is made on the GPU when a power first marks the clouds (BRIEF.md: "no shader compiles during play"; nor a
// texture, buffer or bind group): the marked cloud shaders and the paint pass are all built while loading, and the
// engine only switches to them (see `marks` in wgsl/clouds.js, Engine._cloudEdits). After load it wraps the device's
// creating calls, draws 6 frames with no power, then holds a heat 600 m ahead for 10 frames (the map is painted, the
// march and the shadow go over to the marked pair), then clears it with Reset and draws 4 more (back to the plain
// pair). Any call is a failure. Last, one module made on purpose shows the wrapper sees it.
// node tools/phys.cjs tools/tests/no-compile-marks.js --url "?place=prairie&nogov&nofolk" --out shots/ncm.png --w 1204 --h 540
const dev = g.gpu.device, E = g.engine;
const NAMES = ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createShaderModule', 'createBindGroupLayout', 'createPipelineLayout', 'createBindGroup', 'createTexture', 'createBuffer', 'createSampler'];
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
const out = { steps: [] };
const step = async (label, frames) => { at = label; const c0 = calls.length; await h.show(frames); out.steps.push(`${label}: ${calls.length - c0} (marks live: ${E.cloudEdit.live})`); };
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
try {
  await step('no power', 6);
  out.liveBefore = E.cloudEdit.live;
  h.clearBrushes(); h.brush(0, { x: sx + Math.sin(yaw) * 600, z: sz - Math.cos(yaw) * 600, r: 40, kind: 2, s: 3500, mode: 1, last: 1 });
  await step('heat held', 10);
  out.liveHeld = E.cloudEdit.live;
  h.clearBrushes();
  document.querySelector('#menu [data-act="reset"]').click();
  await step('after Reset', 4);
  out.liveAfter = E.cloudEdit.live;
} finally {
  at = 'self-check'; const n0 = calls.length;
  dev.createShaderModule({ label: 'no-compile self-check', code: '@compute @workgroup_size(1) fn main() {}' });
  out.wrapperSees = calls.length === n0 + 1; calls.pop();
  for (const n of NAMES) dev[n] = orig[n];
}
out.calls = calls.slice(0, 12); out.count = calls.length;
out.ok = out.wrapperSees && calls.length === 0 && !out.liveBefore && out.liveHeld && !out.liveAfter;
return out;
