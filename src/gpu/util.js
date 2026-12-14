// Helpers for building GPU resources while loading. Everything here runs before play starts.
const TU = () => GPUTextureUsage, BU = () => GPUBufferUsage;

export function texture2D(device, label, w, h, format, usage) {
  const t = device.createTexture({ label, size: [w, h], format, usage });
  t.view = t.createView();
  return t;
}
export const USE = {
  get sim() { return TU().STORAGE_BINDING | TU().TEXTURE_BINDING | TU().COPY_DST | TU().COPY_SRC; },
  get sampled() { return TU().TEXTURE_BINDING | TU().COPY_DST; },
  get still() { return TU().TEXTURE_BINDING | TU().COPY_DST | TU().COPY_SRC; },      // a picture that is only moved along with the window
  get target() { return TU().RENDER_ATTACHMENT | TU().TEXTURE_BINDING; },
  get targetRead() { return TU().RENDER_ATTACHMENT | TU().TEXTURE_BINDING | TU().COPY_SRC; },
};
export function uniformBuffer(device, label, floats) {
  const b = device.createBuffer({ label, size: Math.ceil(floats * 4 / 16) * 16, usage: BU().UNIFORM | BU().COPY_DST });
  b.data = new Float32Array(Math.ceil(floats / 4) * 4);
  b.u32 = new Uint32Array(b.data.buffer);
  return b;
}

// Layout entries, written short. Counts what each stage uses so it can be checked against the phone's limits.
const VIS = { v: 1, f: 2, c: 4, vf: 3 };
export const L = {
  ubo: (binding, vis) => ({ binding, visibility: VIS[vis], buffer: { type: 'uniform' } }),
  tex: (binding, vis, sampleType = 'float', dim = '2d') => ({ binding, visibility: VIS[vis], texture: { sampleType, viewDimension: dim } }),
  samp: (binding, vis, type = 'filtering') => ({ binding, visibility: VIS[vis], sampler: { type } }),
  store: (binding, format, dim = '2d', access = 'write-only') => ({ binding, visibility: 4, storageTexture: { access, format, viewDimension: dim } }),
  buf: (binding, vis, readOnly = false) => ({ binding, visibility: VIS[vis], buffer: { type: readOnly ? 'read-only-storage' : 'storage' } }),
};

// The limits every shader is held to. The phone's probe (2026-11-30) reported for WebGPU: 48 sampled textures,
// 16 samplers, 8 storage textures and 16 storage buffers per shader stage. The game's layouts stay inside WebGPU's
// guaranteed minimums anyway (16 / 16 / 4 / 8), which is also the 16 textures per shader the brief warns about,
// so a breach is a mistake in the game and stops it with a message while loading. (device.js asks the device for
// more than these: 10 storage buffers, 8 storage textures and up to 24 sampled textures where the chip has them.
// Those are what the device allows, not the design budget: layouts are still held to 8 and 4 here, and only the
// ground's shader may use a 17th sampled texture, see sampledLimit below.)
export const PHONE_LIMITS = { sampledTextures: 16, samplers: 16, storageTextures: 4, storageBuffers: 8, uniformBuffers: 12 };

// The device's own limit on sampled textures per shader (set by device.js from what the device was given; 16 until
// then). The ground's shader alone may use a 17th, and only where the device grants it (a texture over the limit
// draws nothing on the phone, silently): today no shader does, so every one is held to 16.
let texLimit = 16;
export function setTexLimit(n) { texLimit = Math.max(16, n | 0); }
export function sampledLimit(label) {
  return (label === 'terrain' || label === 'terrain fields') && texLimit >= 18 ? 18
    : label === 'terrain' && texLimit >= 17 ? 17
    : PHONE_LIMITS.sampledTextures;
}

export function checkLayout(label, entries, limits = PHONE_LIMITS) {
  const stages = { 1: 'vertex', 2: 'fragment', 4: 'compute' };
  for (const bit of [1, 2, 4]) {
    const c = { sampledTextures: 0, samplers: 0, storageTextures: 0, storageBuffers: 0, uniformBuffers: 0 };
    for (const e of entries) {
      if (!(e.visibility & bit)) continue;
      if (e.texture) c.sampledTextures++; else if (e.sampler) c.samplers++; else if (e.storageTexture) c.storageTextures++;
      else if (e.buffer) { if (e.buffer.type === 'uniform') c.uniformBuffers++; else c.storageBuffers++; }
    }
    for (const k in c) if (c[k] > limits[k]) throw new Error(`"${label}" uses ${c[k]} ${k} in its ${stages[bit]} shader; the phone allows ${limits[k]}`);
  }
}

// The same for a whole pipeline: a shader stage sees every group's bindings at once, so the counts are summed over
// its layouts (each layout alone can be inside the limits while the shader is not).
export function checkPipeline(label, layouts) {
  const entries = [];
  for (const l of layouts) if (l && l.entries) entries.push(...l.entries);
  checkLayout(label, entries, { ...PHONE_LIMITS, sampledTextures: sampledLimit(label) });
}

export function layout(device, label, entries) {
  checkLayout(label, entries, { ...PHONE_LIMITS, sampledTextures: sampledLimit(label) });
  const l = device.createBindGroupLayout({ label, entries });
  l.entries = entries;
  return l;
}
export function bindGroup(device, label, layout, resources) {
  return device.createBindGroup({ label, layout, entries: resources.map((r, i) => ({ binding: layout.entries[i].binding,
    resource: r instanceof GPUBuffer ? { buffer: r } : r })) });
}

// Shader modules are compiled once and their messages collected; an error names the shader and the line.
export async function shader(device, label, code) {
  const m = device.createShaderModule({ label, code });
  const info = await m.getCompilationInfo();
  const errs = info.messages.filter(x => x.type === 'error');
  if (errs.length) {
    const lines = code.split('\n');
    throw new Error(`shader "${label}": ` + errs.slice(0, 3).map(e => `line ${e.lineNum}: ${e.message}\n    ${(lines[e.lineNum - 1] || '').trim()}`).join('\n'));
  }
  return m;
}
export async function computePipeline(device, label, layouts, code, entryPoint = 'main') {
  checkPipeline(label, layouts);
  const module = await shader(device, label, code);
  return device.createComputePipelineAsync({ label, layout: device.createPipelineLayout({ bindGroupLayouts: layouts }), compute: { module, entryPoint } });
}
export async function renderPipeline(device, label, layouts, code, desc) {
  checkPipeline(label, layouts);
  const module = await shader(device, label, code);
  return device.createRenderPipelineAsync({
    label, layout: device.createPipelineLayout({ bindGroupLayouts: layouts }),
    vertex: { module, entryPoint: 'vs', buffers: desc.buffers || [], ...(desc.constants ? { constants: desc.constants } : {}) },
    fragment: desc.targets ? { module, entryPoint: desc.fs || 'fs', targets: desc.targets } : undefined,
    primitive: { topology: desc.topology || 'triangle-list', cullMode: desc.cullMode || 'none', frontFace: 'ccw' },
    depthStencil: desc.depth,
    multisample: desc.multisample,
  });
}

// 32-bit float -> 16-bit half float, for filling half-float textures while loading.
const _f = new Float32Array(1), _u = new Uint32Array(_f.buffer);
export function toHalf(v) {
  _f[0] = v; const x = _u[0];
  const sign = (x >>> 16) & 0x8000; let exp = ((x >>> 23) & 0xff) - 112; let man = x & 0x7fffff;
  if (exp <= 0) { if (exp < -10) return sign; man = (man | 0x800000) >> (1 - exp); return sign | ((man + 0x1000) >> 13); }
  if (exp >= 31) return sign | 0x7c00;
  const h = sign | (exp << 10) | ((man + 0x1000) >> 13);
  return h;
}
export function halfArray(src) { const out = new Uint16Array(src.length); for (let i = 0; i < src.length; i++) out[i] = toHalf(src[i]); return out; }
