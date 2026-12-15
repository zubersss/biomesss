// Local rig only. Load the standalone WebGPU Inspector script with
// webgpuInspector.initialize() appended via tools/phys.cjs --init.
// Use ?present=canvas&trace=1 and --trace to collect a Perfetto-compatible Chrome trace too.
g.pause(true);
const inspector = globalThis.webgpuInspector;
if (!inspector) throw Error('Missing WebGPU Inspector init script');
const {engine, gpu, scene} = g;
await gpu.device.queue.onSubmittedWorkDone();
const canvas = gpu.canvas;
const height = Number(new URLSearchParams(location.search).get('testHeight'));
if (height > 0) {
  canvas.style.height = height + 'px';
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 250)));
}
if (new URLSearchParams(location.search).get('trace') === '1') await h.show(1);
scene.dt = scene.playerDt = scene.world.dt = 1 / 30;
engine.frame(scene);
await gpu.device.queue.onSubmittedWorkDone();
inspector.beginFrameCapture({maxBufferSize:128, maxTextureSize:16, passType:'render', passLabel:/picture|to screen/});
engine.frame(scene);
inspector.endFrameCapture();
await gpu.device.queue.onSubmittedWorkDone();
const {metadata} = await inspector.saveCaptureData('picture.wgpuc', {download:false});
const passes = [];
let pass;
for (const c of metadata.commands) {
  if (c.method === 'beginRenderPass') {
    pass = {label:c.args[0].label, draws:0};
    passes.push(pass);
  } else if (pass && c.method === 'setViewport') pass.viewport = c.args.slice(2,4);
  else if (pass && c.method.startsWith('draw')) pass.draws++;
  else if (c.method === 'end') pass = null;
}
const picture = passes.find(p => p.label === 'picture');
if (!picture?.draws || !passes.some(p => p.label === 'to screen')) throw Error('Incomplete frame');
return {errors:gpu.errors, validation:metadata.validationErrors, commands:metadata.commands.length,
  css:[canvas.clientWidth,canvas.clientHeight], canvas:[canvas.width,canvas.height], passes};
