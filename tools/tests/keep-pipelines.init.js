// For the rig (node tools/phys.cjs <test> --init tools/tests/keep-pipelines.init.js): run in the page before the
// game's own script, it keeps what every render pipeline was made from (its descriptor, and each shader module's
// text), so that a test can make its own variants of the game's pipelines: the same corners, another fragment
// shader (tools/tests/frag-census.js counts the pixels each part of the frame asks to be shaded that way).
// Nothing of the game is changed: the three calls are passed on as they came.
(() => {
  if (typeof GPUDevice === 'undefined') return;
  const D = GPUDevice.prototype, code = new WeakMap(), desc = new WeakMap();
  const csm = D.createShaderModule, crp = D.createRenderPipeline, crpa = D.createRenderPipelineAsync;
  D.createShaderModule = function (d) { const m = csm.call(this, d); code.set(m, d.code); return m; };
  D.createRenderPipeline = function (d) { const p = crp.call(this, d); desc.set(p, d); return p; };
  D.createRenderPipelineAsync = function (d) { return crpa.call(this, d).then(p => { desc.set(p, d); return p; }); };
  window.__kept = { code, desc };
})();
