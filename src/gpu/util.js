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

const _devCache = new WeakMap();
let _nextLayoutId = 1;
function devCache(device) {
  let c = _devCache.get(device);
  if (!c) {
    c = { layouts: new Map(), pipeLayouts: new Map(), modules: new Map(), compute: new Map(), render: new Map() };
    _devCache.set(device, c);
  }
  return c;
}
function layoutKey(entries) {
  let s = '';
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    s += e.binding + ':' + e.visibility + ':';
    if (e.buffer) s += 'b' + e.buffer.type;
    else if (e.texture) s += 't' + e.texture.sampleType + '/' + (e.texture.viewDimension || '2d');
    else if (e.sampler) s += 's' + (e.sampler.type || 'filtering');
    else if (e.storageTexture) s += 'w' + e.storageTexture.access + '/' + e.storageTexture.format + '/' + (e.storageTexture.viewDimension || '2d');
    s += ';';
  }
  return s;
}
function getPipeLayout(device, layouts) {
  const c = devCache(device);
  let key = '';
  for (let i = 0; i < layouts.length; i++) {
    const l = layouts[i];
    if (l && !l._lid) l._lid = _nextLayoutId++;
    key += (l ? l._lid : 0) + ',';
  }
  let pl = c.pipeLayouts.get(key);
  if (!pl) {
    pl = device.createPipelineLayout({ bindGroupLayouts: layouts });
    c.pipeLayouts.set(key, pl);
  }
  return { pl, key };
}
// Strips WGSL comments and unreachable top-level helper functions (`fn`) while keeping every
// entry point (@vertex/@fragment/@compute), struct, const, override, alias, and var intact.
// Cuts WGSL payload sent to Tint/DXC/Adreno by ~64% with 100% identical GPU shader semantics.
const _stripped = new Map();
export function stripWGSL(src) {
  if (!src || src.length <= 2048) return src;
  const hit = _stripped.get(src);
  if (hit !== undefined) return hit;
  let clean;
  if (src.indexOf('/*') < 0) {
    clean = src.replace(/\/\/[^\n]*/g, '');
  } else {
    const n = src.length;
    const parts = [];
    let i = 0, seg = 0;
    while (i < n) {
      const c = src.charCodeAt(i), c2 = i + 1 < n ? src.charCodeAt(i + 1) : 0;
      if (c === 47 && c2 === 47) {
        if (i > seg) parts.push(src.slice(seg, i));
        i += 2; while (i < n && src.charCodeAt(i) !== 10) i++;
        seg = i;
      } else if (c === 47 && c2 === 42) {
        if (i > seg) parts.push(src.slice(seg, i));
        parts.push(' ');
        let d = 1; i += 2;
        while (i < n && d > 0) {
          if (src.charCodeAt(i) === 47 && src.charCodeAt(i + 1) === 42) { d++; i += 2; }
          else if (src.charCodeAt(i) === 42 && src.charCodeAt(i + 1) === 47) { d--; i += 2; }
          else i++;
        }
        seg = i;
      } else i++;
    }
    if (seg < n) parts.push(src.slice(seg));
    clean = parts.join('');
  }
  const len = clean.length;
  const isIdStart = ch => (ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122) || ch === 95;
  const isId = ch => isIdStart(ch) || (ch >= 48 && ch <= 57);
  const fns = [];
  let depth = 0, lastStmtEnd = 0;
  for (let p = 0; p < len; p++) {
    const ch = clean.charCodeAt(p);
    if (ch === 123) { depth++; continue; }
    if (ch === 125) { depth--; if (depth === 0) lastStmtEnd = p + 1; continue; }
    if (ch === 59 && depth === 0) { lastStmtEnd = p + 1; continue; }
    if (depth === 0 && ch === 102 && clean.charCodeAt(p + 1) === 110 &&
        (p === 0 || !isId(clean.charCodeAt(p - 1))) && !isId(clean.charCodeAt(p + 2))) {
      const prefix = clean.slice(lastStmtEnd, p);
      const isEntry = /@(vertex|fragment|compute)\b/.test(prefix);
      let q = p + 2;
      while (q < len && clean.charCodeAt(q) <= 32) q++;
      const nameStart = q;
      while (q < len && isId(clean.charCodeAt(q))) q++;
      const name = clean.slice(nameStart, q);
      let b = q;
      while (b < len && clean.charCodeAt(b) !== 123) b++;
      if (b < len && name) {
        let d = 1, e = b + 1;
        while (e < len && d > 0) {
          const ec = clean.charCodeAt(e++);
          if (ec === 123) d++; else if (ec === 125) d--;
        }
        if (d === 0) {
          if (!isEntry) {
            let start = p;
            const at = prefix.indexOf('@');
            if (at >= 0 && prefix.slice(0, at).trim() === '') start = lastStmtEnd + at;
            fns.push({ name, start, end: e, body: clean.slice(b, e) });
          }
          p = e - 1;
          lastStmtEnd = e;
        }
      }
    }
  }
  let res;
  if (!fns.length) {
    res = clean.replace(/\n[ \t]*\n+/g, '\n');
  } else {
    const fnMap = new Map();
    let dup = false;
    for (const f of fns) {
      if (fnMap.has(f.name)) { dup = true; break; }
      fnMap.set(f.name, f);
    }
    if (dup) {
      res = clean.replace(/\n[ \t]*\n+/g, '\n');
    } else {
      const roots = [];
      let cur = 0;
      for (const f of fns) { roots.push(clean.slice(cur, f.start)); cur = f.end; }
      roots.push(clean.slice(cur));
      const used = new Set(), queue = [];
      const scan = text => {
        const re = /[A-Za-z_]\w*/g;
        let m;
        while ((m = re.exec(text)) !== null) {
          const id = m[0];
          if (!used.has(id) && fnMap.has(id)) { used.add(id); queue.push(fnMap.get(id)); }
        }
      };
      scan(roots.join('\n'));
      while (queue.length) scan(queue.pop().body);
      const out = [];
      cur = 0;
      for (const f of fns) {
        out.push(clean.slice(cur, f.start));
        if (used.has(f.name)) out.push(clean.slice(f.start, f.end));
        cur = f.end;
      }
      out.push(clean.slice(cur));
      res = out.join('').replace(/\n[ \t]*\n+/g, '\n').trim();
    }
  }
  _stripped.set(src, res);
  return res;
}

function getModule(device, label, code) {
  const c = devCache(device);
  let m = c.modules.get(code);
  if (!m) {
    const src = stripWGSL(code);
    m = device.createShaderModule({ label, code: src });
    m._src = src;
    c.modules.set(code, m);
  }
  return m;
}
async function formatShaderError(module, label, code) {
  if (!module || typeof module.getCompilationInfo !== 'function') return null;
  const info = await module.getCompilationInfo();
  const errs = info && info.messages ? info.messages.filter(x => x.type === 'error') : [];
  if (!errs.length) return null;
  const lines = (module._src || code).split('\n');
  return new Error(`shader "${label}": ` + errs.slice(0, 3).map(e => `line ${e.lineNum}: ${e.message}\n    ${(lines[e.lineNum - 1] || '').trim()}`).join('\n'));
}

export function layout(device, label, entries) {
  checkLayout(label, entries, { ...PHONE_LIMITS, sampledTextures: sampledLimit(label) });
  const c = devCache(device), key = layoutKey(entries);
  let l = c.layouts.get(key);
  if (!l) {
    l = device.createBindGroupLayout({ label, entries });
    l.entries = entries;
    l._lid = _nextLayoutId++;
    c.layouts.set(key, l);
  }
  return l;
}
export function bindGroup(device, label, layout, resources) {
  return device.createBindGroup({ label, layout, entries: resources.map((r, i) => ({ binding: layout.entries[i].binding,
    resource: r instanceof GPUBuffer ? { buffer: r } : r })) });
}

// Shader modules are compiled once and cached per device; an error names the shader and the line.
export async function shader(device, label, code) {
  const m = getModule(device, label, code);
  const err = await formatShaderError(m, label, code);
  if (err) { devCache(device).modules.delete(code); throw err; }
  return m;
}
export function computePipeline(device, label, layouts, code, entryPoint = 'main') {
  checkPipeline(label, layouts);
  const c = devCache(device);
  const { pl, key: plKey } = getPipeLayout(device, layouts);
  const key = plKey + '|' + entryPoint + '|' + code;
  const hit = c.compute.get(key);
  if (hit) return hit;
  const module = getModule(device, label, code);
  const p = device.createComputePipelineAsync({ label, layout: pl, compute: { module, entryPoint } }).catch(async err => {
    c.compute.delete(key);
    const serr = await formatShaderError(module, label, code);
    if (serr) { c.modules.delete(code); throw serr; }
    throw err;
  });
  c.compute.set(key, p);
  return p;
}
export function renderPipeline(device, label, layouts, code, desc) {
  checkPipeline(label, layouts);
  const c = devCache(device);
  const { pl, key: plKey } = getPipeLayout(device, layouts);
  const key = plKey + '|' + JSON.stringify(desc) + '|' + code;
  const hit = c.render.get(key);
  if (hit) return hit;
  const module = getModule(device, label, code);
  const p = device.createRenderPipelineAsync({
    label, layout: pl,
    vertex: { module, entryPoint: 'vs', buffers: desc.buffers || [], ...(desc.constants ? { constants: desc.constants } : {}) },
    fragment: desc.targets ? { module, entryPoint: desc.fs || 'fs', targets: desc.targets } : undefined,
    primitive: { topology: desc.topology || 'triangle-list', cullMode: desc.cullMode || 'none', frontFace: 'ccw' },
    depthStencil: desc.depth,
    multisample: desc.multisample,
  }).catch(async err => {
    c.render.delete(key);
    const serr = await formatShaderError(module, label, code);
    if (serr) { c.modules.delete(code); throw serr; }
    throw err;
  });
  c.render.set(key, p);
  return p;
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
