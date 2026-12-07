// Every form of the Sword's cut faces built from this checkout's source, with what the shader compiler says of each
// (a form the driver refuses was until now only a + or a - in the player's note). Needs the repository root served:
//   node tools/serve.mjs 8082 . &
//   node tools/phys.cjs tools/tests/cut-forms.js --port 8082 --url "dist/?place=prairie&nogov&bare"
const e = g.engine, dev = e.device, out = {};
const C = await import('/src/gpu/wgsl/cuts.js');
const U = 'unfilterable-float';
const vis = { v: GPUShaderStage.VERTEX, f: GPUShaderStage.FRAGMENT, vf: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT };
const tex = (b, v) => ({ binding: b, visibility: vis[v], texture: { sampleType: U } });
const lF = dev.createBindGroupLayout({ label: 'cut faces (test)', entries: [
  { binding: 0, visibility: vis.vf, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: vis.v, buffer: { type: 'read-only-storage' } },
  { binding: 2, visibility: vis.vf, buffer: { type: 'uniform' } }, tex(3, 'vf'), tex(4, 'vf'), tex(5, 'vf'), tex(6, 'f'), tex(7, 'f'), tex(8, 'f'), tex(9, 'f'), tex(10, 'f')] });
const layout = dev.createPipelineLayout({ bindGroupLayouts: [e.lFrame, lF] });
for (const lid of [false, true]) for (const kinds of ['L', 'S', 'CA']) for (const line of (kinds === 'L' ? [0, 1, 2, 3] : [0])) {
  const name = (lid ? 'lids ' : 'faces ') + kinds + (kinds === 'L' ? line : '');
  let code;
  try { code = C.facesCode(lid, { kinds, u32: true, local: true, line }); } catch (err) { out[name] = 'facesCode: ' + err.message; continue; }
  const module = dev.createShaderModule({ label: name, code });
  const info = await module.getCompilationInfo();
  const msgs = info.messages.filter(m => m.type === 'error').map(m => m.lineNum + ':' + m.linePos + ' ' + m.message + ' | ' + (code.split('\n')[m.lineNum - 1] || '').trim().slice(0, 120));
  dev.pushErrorScope('validation');
  let ok = '+';
  try { await dev.createRenderPipelineAsync({ label: name, layout, vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format: e.hdrFormat || 'rgba16float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' } }); }
  catch (err) { ok = '- ' + String(err.message).slice(0, 300); }
  const ve = await dev.popErrorScope();
  out[name] = ok + (msgs.length ? ' compile: ' + msgs.slice(0, 3).join(' ; ') : '') + (ve ? ' validation: ' + ve.message.slice(0, 300) : '');
}
return out;
