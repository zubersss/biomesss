// What the ground's shader does per pixel, counted from its own WGSL: texture reads, the integer hashes of the grass
// and flowers (flHash) and of the crowns and the grass's patchwork (crownHash), evaluations of the sky (skyBase) and
// reads of the far light, per pixel of the ground, split by path: inside the window, the edge band where the coarse
// world comes in, and beyond the window. (The shader is the source of this checkout, instrumented with counters and
// drawn over the picture just shown, into a picture of its own; the game's own picture is not touched.)
// Needs the repository root served, so that the page can import the shader's source:
//   node tools/serve.mjs 8082 . &
//   node tools/phys.cjs tools/tests/ground-gates.js --port 8082 --url "dist/?place=prairie&nogov" --out shots/gates.png --w 1204 --h 540
// (?views=ground,300,1000 picks the views: the start at the eye's height, and lifted 300 m and 1000 m; ?gatesrc=/src
// where the shader's source is)
const prm = new URLSearchParams(location.search);
const views = (prm.get('views') || 'ground,300,1000').split(',');
const src = prm.get('gatesrc') || '/src';
const e = g.engine, dev = e.device;
if (!e.painted) return 'this place is drawn plain: nothing to count';
const P = await import(src + '/gpu/wgsl/painted.js');
let code = P.TERRAIN_PAINTED;

// ---- the counters
const decl = {};
for (const m of code.matchAll(/var\s+(t\w+)\s*:\s*(texture_[\w<>]+)\s*;/g)) decl[m[1]] = m[2];
const wrappers = [];
const made = new Set();
function wrap(fn, tex) {
  const ty = decl[tex]; if (!ty) return null;
  const k = fn + '_' + tex; if (made.has(k)) return k;
  const dim = ty.startsWith('texture_3d') ? 3 : ty.startsWith('texture_2d_array') ? 'a' : 2;
  const vt = ty.includes('<u32>') ? 'vec4u' : ty.includes('<i32>') ? 'vec4i' : 'vec4f';
  const cf = dim === 3 ? 'vec3f' : 'vec2f', ci = dim === 3 ? 'vec3i' : 'vec2i';
  let sig, call;
  if (fn === 'textureSampleLevel') { sig = dim === 'a' ? `s : sampler, c : ${cf}, a : i32, l : f32` : `s : sampler, c : ${cf}, l : f32`; call = dim === 'a' ? `s, c, a, l` : `s, c, l`; }
  else if (fn === 'textureSample') { sig = dim === 'a' ? `s : sampler, c : ${cf}, a : i32` : `s : sampler, c : ${cf}`; call = dim === 'a' ? `s, c, a` : `s, c`; }
  else { sig = dim === 'a' ? `c : ${ci}, a : i32, l : i32` : `c : ${ci}, l : i32`; call = dim === 'a' ? `c, a, l` : `c, l`; }
  wrappers.push(`fn ${k}(${sig}) -> ${vt} { cntT += 1.0; return ${fn}(${tex}, ${call}); }`);
  made.add(k); return k;
}
code = code.replace(/\b(textureSampleLevel|textureSample|textureLoad)\(\s*(t\w+)\s*,\s*/g, (all, fn, tex) => { const k = wrap(fn, tex); return k ? k + '(' : all; });
// (a texture handed to a function as an argument, as fieldBilinear's four loads: counted where that function starts)
code = code.replace(/fn fieldBilinear\(t : texture_2d<f32>, xz : vec2f\) -> vec4f \{/, m => m + ' cntT += 4.0;');
const marks = [
  [/fn flHash\(i : vec2i, k : u32\) -> f32 \{/, 'cntH += 1.0;'],
  [/fn crownHash\(c : vec2i\) -> vec4f \{/, 'cntC += 1.0;'],
  [/fn skyBase\(dir : vec3f\) -> vec3f \{/, 'cntS += 1.0;'],
  [/fn farLightCell\(i : vec2i, n : i32\) -> vec4f \{/, 'cntL += 1.0;'],
  [/if \(gk > 0\.02\) \{/, 'cntG = 1.0;'],
];
const missing = [];
for (const [re, add] of marks) { if (!re.test(code)) missing.push(String(re)); code = code.replace(re, m => m + ' ' + add); }
// the pixel's path, and what the counters hold, instead of its colour
const ret = /return vec4f\(col, 1\.0\);\s*\}\s*$/;
if (!ret.test(code)) return 'the end of fs was not found';
code = code.replace(ret, `let path = select(select(0.0, 1.0, wk > 0.0), 2.0, wk >= 1.0);
  return vec4f(cntT + 1000.0 * path, cntH + 1000.0 * cntG, cntS + 100.0 * cntC, cntL + 100.0 * select(0.0, 1.0, dist > 60.0) + 1000.0 * select(select(select(0.0, 1.0, px >= 0.3), 2.0, px >= 6.0), 3.0, px >= 60.0));
}`);
code = code.replace(/(@fragment fn fs)/, 'var<private> cntT : f32; var<private> cntH : f32; var<private> cntC : f32; var<private> cntS : f32; var<private> cntL : f32; var<private> cntG : f32;\n' + wrappers.join('\n') + '\n$1');
const mod = dev.createShaderModule({ label: 'terrain, counted', code });
const info = await mod.getCompilationInfo();
const errs = info.messages.filter(m => m.type === 'error');
if (errs.length) { const L = code.split('\n'); return { compile: errs.slice(0, 4).map(m => `line ${m.lineNum}: ${m.message} | ${(L[m.lineNum - 1] || '').trim().slice(0, 160)}`) }; }
const W = innerWidth, H = innerHeight;
const pipe = await dev.createRenderPipelineAsync({
  label: 'terrain, counted', layout: dev.createPipelineLayout({ bindGroupLayouts: [e.lFrame, e.lTerrain] }),
  vertex: { module: mod, entryPoint: 'vs', buffers: [
    { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] },
    { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x4' }] }] },
  fragment: { module: mod, entryPoint: 'fs', targets: [{ format: 'rgba32float' }] },
  primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: 'ccw' },
  depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' } });
const tgt = dev.createTexture({ size: [W, H], format: 'rgba32float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
const dep = dev.createTexture({ size: [W, H], format: 'depth32float', usage: GPUTextureUsage.RENDER_ATTACHMENT });
const bpr = Math.ceil(W * 16 / 256) * 256;
const rb = dev.createBuffer({ size: bpr * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });

async function count() {
  const nInst = e.counts.instances;
  const enc = dev.createCommandEncoder();
  const p = enc.beginRenderPass({ colorAttachments: [{ view: tgt.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [-1, -1, -1, -1] }],
    depthStencilAttachment: { view: dep.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 } });
  // (the picture's own size and viewport: the render target is the window's, the game's may be smaller)
  p.setPipeline(pipe); p.setBindGroup(0, e.bgFrame); p.setBindGroup(1, e.bgTerrain[e.sim.schedule * 8 + e.sim.phase] || e.bgTerrain[0]   /* (Sim.CYCLE = 8) */);
  p.setVertexBuffer(0, e.gridVB); p.setVertexBuffer(1, e.instVB); p.setIndexBuffer(e.gridIB, 'uint16');
  p.drawIndexed(e.gridIndexCount, nInst); p.end();
  enc.copyTextureToBuffer({ texture: tgt }, { buffer: rb, bytesPerRow: bpr }, [W, H, 1]);
  dev.queue.submit([enc.finish()]);
  await rb.mapAsync(GPUMapMode.READ); const f = new Float32Array(rb.getMappedRange().slice(0)); rb.unmap();
  // per path (window, edge, beyond): pixels, and means of each count; and the grass's pixels by how big a pixel is
  const names = ['window', 'edge', 'beyond'];
  const acc = {}; const add = (key, t, hh, s, c, l) => { const a = acc[key] || (acc[key] = { px: 0, tex: 0, flHash: 0, crownHash: 0, skyBase: 0, farLight: 0 }); a.px++; a.tex += t; a.flHash += hh; a.crownHash += c; a.skyBase += s; a.farLight += l; };
  let ground = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * bpr / 4 + x * 4; const r = f[o]; if (r < 0) continue;
    ground++;
    const path = Math.floor(r / 1000), tex = r - path * 1000;
    const gG = f[o + 1] >= 1000 ? 1 : 0, hh = f[o + 1] - 1000 * gG;
    const cc = Math.floor(f[o + 2] / 100), ss = f[o + 2] - 100 * cc;
    const pb = Math.floor(f[o + 3] / 1000), rest = f[o + 3] - pb * 1000, far60 = Math.floor(rest / 100), ll = rest - far60 * 100;
    add('all', tex, hh, ss, cc, ll); add(names[path] || '?', tex, hh, ss, cc, ll);
    add(far60 ? 'beyond 60 m' : 'within 60 m', tex, hh, ss, cc, ll);
    if (gG) add(['grass, px<0.3', 'grass, px 0.3-6', 'grass, px 6-60', 'grass, px>60'][pb], tex, hh, ss, cc, ll);
  }
  const out = { groundShare: +(ground / (W * H)).toFixed(3) };
  for (const [k, a] of Object.entries(acc)) out[k] = { share: +(a.px / ground).toFixed(3), tex: +(a.tex / a.px).toFixed(2), flHash: +(a.flHash / a.px).toFixed(2), crownHash: +(a.crownHash / a.px).toFixed(2), skyBase: +(a.skyBase / a.px).toFixed(2), farLight: +(a.farLight / a.px).toFixed(2) };
  return out;
}

// ---- A/B: the ground's shader of another checkout (?ab=/src0: its source) and this one's, uninstrumented, drawn with
// the very same inputs into float pictures and compared pixel by pixel (the game's own picture moves on with the clock
// between runs: its clouds and the player's footing, so two runs never match; this does)
const ab = prm.get('ab');
let pipeA = null, pipeB = null;
async function plain(c) {
  const m = dev.createShaderModule({ code: c });
  const errs = (await m.getCompilationInfo()).messages.filter(x => x.type === 'error');
  if (errs.length) throw new Error('A/B shader: ' + errs[0].message + ' line ' + errs[0].lineNum);
  return dev.createRenderPipelineAsync({ layout: dev.createPipelineLayout({ bindGroupLayouts: [e.lFrame, e.lTerrain] }),
    vertex: { module: m, entryPoint: 'vs', buffers: [
      { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] },
      { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x4' }] }] },
    fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba32float' }] },
    primitive: { topology: 'triangle-list', cullMode: 'back', frontFace: 'ccw' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' } });
}
if (ab) { pipeA = await plain((await import(ab + '/gpu/wgsl/painted.js')).TERRAIN_PAINTED); pipeB = await plain(P.TERRAIN_PAINTED); }
async function drawWith(pp) {
  const enc = dev.createCommandEncoder();
  const p = enc.beginRenderPass({ colorAttachments: [{ view: tgt.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [-1, -1, -1, -1] }],
    depthStencilAttachment: { view: dep.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 } });
  p.setPipeline(pp); p.setBindGroup(0, e.bgFrame); p.setBindGroup(1, e.bgTerrain[e.sim.schedule * 8 + e.sim.phase] || e.bgTerrain[0]);
  p.setVertexBuffer(0, e.gridVB); p.setVertexBuffer(1, e.instVB); p.setIndexBuffer(e.gridIB, 'uint16');
  p.drawIndexed(e.gridIndexCount, e.counts.instances); p.end();
  enc.copyTextureToBuffer({ texture: tgt }, { buffer: rb, bytesPerRow: bpr }, [W, H, 1]);
  dev.queue.submit([enc.finish()]);
  await rb.mapAsync(GPUMapMode.READ); const f = new Float32Array(rb.getMappedRange().slice(0)); rb.unmap();
  return f;
}
async function compare() {
  const a = await drawWith(pipeA), b = await drawWith(pipeB);
  // (in the picture's own 8 bits after a plain tone curve, x / (1 + x): what a difference would look like)
  const tone = x => 255 * Math.max(x, 0) / (1 + Math.max(x, 0));
  let n = 0, same = 0, max8 = 0, over1 = 0, over2 = 0, maxAbs = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * bpr / 4 + x * 4; if (a[o] < 0 && b[o] < 0) continue;
    n++; let d8 = 0, eq = true;
    for (let c = 0; c < 3; c++) { const d = Math.abs(a[o + c] - b[o + c]); if (d !== 0) eq = false; maxAbs = Math.max(maxAbs, d); d8 = Math.max(d8, Math.abs(tone(a[o + c]) - tone(b[o + c]))); }
    if (eq) same++; max8 = Math.max(max8, d8); if (d8 > 1) over1++; if (d8 > 2) over2++;
  }
  return { pixels: n, identical: +(same / n).toFixed(4), maxAbs: +maxAbs.toExponential(2), max8bit: +max8.toFixed(2), over1of255: over1, over2of255: over2 };
}

const out = { missing };
const [sx, sz] = g.map.meta.start; const yaw = g.map.meta.startYaw || 0;
g.pause(true); await h.run(8);
for (const v of views) {
  if (v === 'ground') { await h.stand(sx, sz, yaw, 0.12, 6); }
  else {
    h.look(sx, sz, yaw, 0.25, 24);
    g.player.y = g.map.solidAt(sx, sz) + +v; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
    await h.run(2);
  }
  await h.shot(v);
  out[v] = await count();
  { const fl = e.farLight; out[v].farLight = { reaches: fl.reaches, cell: fl.cell, margin: fl.cell ? Math.round(32 + ((1 << fl.reaches) + 1.5 * fl.reaches + 3) * fl.cell) : 0, window: g.map.size, sun: fl.sun && fl.sun.map(x => +x.toFixed(2)) }; }
  if (ab) out[v].ab = await compare();
}
tgt.destroy(); dep.destroy(); rb.destroy();
return out;
