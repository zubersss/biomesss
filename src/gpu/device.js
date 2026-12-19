// WebGPU start-up: adapter, device, the canvas, and plain-words reporting of anything that goes wrong.
//
// Presenting: on the phone the final pass draws straight to the canvas. In the software test browser used
// during development the canvas path does not work, so there the final picture is drawn to an off-screen
// texture, read back and copied to a 2D canvas (slow, but it makes true screenshots possible).

import { setTexLimit } from './util.js';

export class Problem extends Error {
  constructor(title, text, detail) { super(text); this.title = title; this.detail = detail || ''; }
}

const WANTED = ['float32-filterable', 'timestamp-query', 'rg11b10ufloat-renderable', 'float32-blendable'];

export async function initGPU(canvas, opt = {}) {
  if (!navigator.gpu) {
    throw new Problem('This browser has no WebGPU', 'The game needs WebGPU, which this browser does not offer. ' + (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      ? 'On the iPhone: update iOS to the newest version (Settings, General, Software Update), then open the game in Safari or from its home-screen icon.'
      : 'On the phone, use an up-to-date Chrome.'));
  }
  let adapter = null;
  try { adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); } catch (e) {}
  if (!adapter) {
    await new Promise(r => setTimeout(r, 350));
    try { adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); } catch (e) {}
    if (!adapter) try { adapter = await navigator.gpu.requestAdapter(); } catch (e) {}
  }
  if (!adapter) throw new Problem('The graphics chip was not offered', 'The browser has WebGPU but did not hand over the graphics chip. Closing other tabs and reloading sometimes helps.');
  const info = adapter.info || {};
  // (?bare: a device with none of the optional features and only WebGPU's guaranteed limits, the least any phone may
  // offer. Many iPhones lack 'float32-filterable', and Safari may lack the stopwatch: the tests run the game this way
  // to prove it needs none of them. ?without=a,b drops just those features.)
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');
  const bare = q.has('bare'), without = (q.get('without') || '').split(',');
  const features = bare ? [] : WANTED.filter(f => adapter.features.has(f) && !without.includes(f));
  const lim = adapter.limits;
  const tex16 = bare || q.has('tex16');
  const requiredLimits = {
    maxStorageTexturesPerShaderStage: Math.min(8, lim.maxStorageTexturesPerShaderStage),
    maxStorageBuffersPerShaderStage: Math.min(10, lim.maxStorageBuffersPerShaderStage),
    maxColorAttachmentBytesPerSample: Math.min(64, lim.maxColorAttachmentBytesPerSample),
    maxTextureDimension2D: Math.min(8192, lim.maxTextureDimension2D),
    maxBufferSize: Math.min(1 << 29, lim.maxBufferSize),
    maxStorageBufferBindingSize: Math.min(1 << 29, lim.maxStorageBufferBindingSize),
    // (more than WebGPU's 16 sampled textures a shader where the chip has them, up to 24: the phone offers 48. Only the
    // ground's shader may then use a 17th, and only on the device that grants it; ?tex16 keeps to 16, see util.js)
    maxSampledTexturesPerShaderStage: Math.min(tex16 ? 16 : 24, lim.maxSampledTexturesPerShaderStage),
  };
  for (const k of Object.keys(requiredLimits)) if (!Number.isFinite(requiredLimits[k])) delete requiredLimits[k];   // a limit this browser does not know
  if (bare) for (const k of Object.keys(requiredLimits)) delete requiredLimits[k];
  let device;
  try { device = await adapter.requestDevice({ requiredFeatures: features, requiredLimits }); }
  catch (e) { throw new Problem('The graphics chip refused to start', 'WebGPU would not start on this device.', String(e && e.message || e)); }

  // (what the chip offers and what the device was given: the shaders are checked against the latter while loading)
  const texLimit = tex16 ? 16 : (device.limits.maxSampledTexturesPerShaderStage || 16);
  setTexLimit(texLimit);
  console.log(`sampled textures per shader: adapter ${lim.maxSampledTexturesPerShaderStage}, device ${device.limits.maxSampledTexturesPerShaderStage}, used ${texLimit}${tex16 ? ' (?tex16)' : ''}`);
  const gpu = {
    adapter, device, info, features: new Set(features), limits: device.limits, texLimit,
    software: info.architecture === 'swiftshader' || !!adapter.isFallbackAdapter || !!info.isFallbackAdapter,
    canvas, format: navigator.gpu.getPreferredCanvasFormat(), context: null, readback: null,
    lost: false, errors: 0, onError: opt.onError || (() => {}),
    describe() { return `${info.vendor || '?'} ${info.architecture || ''} ${info.device || ''} ${info.description || ''}`.replace(/\s+/g, ' ').trim(); },
  };
  device.lost.then(i => {
    gpu.lost = true;
    if (i.reason !== 'destroyed' || !gpu.closing) gpu.onError('lost', 'The graphics chip stopped answering (' + (i.reason || 'unknown') + '). ' + (i.message || ''));
  });
  device.addEventListener('uncapturederror', e => {
    gpu.errors++;
    if (gpu.errors <= 3) gpu.onError('error', String(e.error && e.error.message || e.error));
  });

  const useReadback = opt.present === 'readback' || (opt.present !== 'canvas' && gpu.software);
  if (useReadback) {
    gpu.readback = { ctx2d: canvas.getContext('2d'), busy: false, buffer: null, image: null, w: 0, h: 0 };
    gpu.format = 'rgba8unorm';
  } else {
    gpu.context = canvas.getContext('webgpu');
    if (!gpu.context) throw new Problem('The picture could not be set up', 'The browser would not give the page a WebGPU picture.');
    gpu.context.configure({ device, format: gpu.format, alphaMode: 'opaque' });
  }
  return gpu;
}

// Read-back presenter (development only): copies a finished rgba8 texture to the 2D canvas.
export function readbackPresent(gpu, encoder, texture, w, h) {
  const rb = gpu.readback; if (!rb || rb.busy) return null;
  const bpr = Math.ceil(w * 4 / 256) * 256;
  if (!rb.buffer || rb.w !== w || rb.h !== h) {
    rb.buffer?.destroy();
    rb.buffer = gpu.device.createBuffer({ size: bpr * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    rb.image = new ImageData(w, h); rb.w = w; rb.h = h;
  }
  encoder.copyTextureToBuffer({ texture }, { buffer: rb.buffer, bytesPerRow: bpr }, [w, h, 1]);
  rb.busy = true;
  return async () => {
    try {
      await rb.buffer.mapAsync(GPUMapMode.READ);
      const src = new Uint8Array(rb.buffer.getMappedRange()), dst = rb.image.data;
      for (let y = 0; y < h; y++) dst.set(src.subarray(y * bpr, y * bpr + w * 4), y * w * 4);
      rb.buffer.unmap();
      if (gpu.canvas.width !== w || gpu.canvas.height !== h) { gpu.canvas.width = w; gpu.canvas.height = h; }
      rb.ctx2d.putImageData(rb.image, 0, 0);
      gpu.framesShown = (gpu.framesShown || 0) + 1;
    } finally { rb.busy = false; }
  };
}
