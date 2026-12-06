// The game on the least device WebGPU allows (no optional features, the guaranteed limits only): what an iPhone without
// 'float32-filterable' or the stopwatch gets. node tools/phys.cjs tools/tests/bare-device.js --url "?place=prairie&nogov&bare"
// must return errors 0 (and the rehearsal: node tools/bench-dry.cjs check "&bare" must end "errors: none").
// a few drawn frames, a cast of each kind of thing, and what the GPU complained about
await h.show(4);
const feats = [...g.gpu.features];
await h.shot('a');
return { features: feats, errors: g.gpu.errors, hdr: g.engine.hdrFormat, timer: !!g.engine.timer, texLimit: g.gpu.texLimit };
