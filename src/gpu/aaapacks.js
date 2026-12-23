// Unified loader for offline Colab-baked AAA studio & AI asset packs:
//   - worldpack_<biome>.bin.gz (BMWP v2): 1024^2 4-bounce World GI + Sky AO + 576-ray Bent Normals + Cavity,
//                                         512x512x4 3D Navier-Stokes Terrain CFD Wind, and 32^3 Biome Cinema 3D LUT
//   - pbrpack_v4.bin           (BMPB v3): 9 x 1024^2 photo-scanned ground materials (CC0: Poly Haven, ambientCG),
//                                         built by tools/aaa/ground_build.py; WebP albedo, normal+AO, height+roughness.
//                                         pbrpack_v3.bin (8 SDXL + Marigold AI pictures) stays for ?ground=3.
//   - waterpack_v1.bin.gz      (BMWT v1): 128x128x32 Seamless JONSWAP FFT Spectral Water Waves + Photon-Mapped Caustics
// All large terrain/water/wind packs bind as compact read-only storage buffers (0 extra sampled texture slots!),
// keeping painted.js strictly inside the 16-texture mobile budget for locked 30 fps on Samsung Galaxy S23 Ultra.
// Pass ?aaa=0 in the URL to disable all AAA packs for instant A/B comparison.

import { pineTrial, readPine } from './pine.js';
import { tempest } from '../core/weather.js';
import { rayBake, valleyFlow, forestLight, relief, corona, boughs, transport, fronts, afterglow, wood, canopyFit, penumbra, gpuLight, naturalGrade } from '../core/mobile.js';
import { gradePalette } from './palette.js';
import { atmosphere, lightingPacks, skyIrradiance } from './woodland.js';
import { Front, FRONT_BYTES, SURFACE_OFFSET } from '../core/front.js';
import { forestLayers,frondLayers,includeTreeMip,readAtlas } from './forest-light.js';
import { shoots, leafy } from '../core/mobile.js';
import { ValleyWind } from '../core/valley.js';
import { readRadiance } from './radiance.js';
import { fluidUrl, fluidSlices } from '../core/fluid.js';
import { L, layout, bindGroup, computePipeline } from './util.js';
import { PackCache } from './pack-cache.js';
const MAGIC_WP = 0x50574D42; // 'BMWP'
const MAGIC_PB = 0x42504D42; // 'BMPB'
const MAGIC_WA = 0x41574D42; // 'BMWA' (WorldArt: Flora, Fauna, Villages & Hero AI PBR 2D-Array!)
const MAGIC_FG = 0x47464D42; // 'BMFG' (UE5 SpeedTree Alpha-Cutout Foliage Branch/Frond/Vine/Bush 2D-Array!)
const MAGIC_BK = 0x4B424D42; // 'BMBK' (6-Species Megascans Tree Bark PBR 2D-Array!)
const MAGIC_IM = 0x4D494D42; // 'BMIM' (12-Species 8x8 Hemispherical Octahedral 3D Tree Impostors!)
const MAGIC_WT = 0x54574D42; // 'BMWT'
const MAGIC_FX = 0x58464D42; // 'BMFX' (4x 3D Navier-Stokes 6-Point Volumetric Fluid Flipbooks!)

const _cache = new PackCache();
const _canvasPool = new Map();
const _waterCache = new WeakMap();
const _alphaHist = new Uint32Array(256);

const MIP_2D_ARRAY = /* wgsl */`
@group(0) @binding(0) var src : texture_2d_array<f32>;
@group(0) @binding(1) var dst : texture_storage_2d_array<rgba8unorm, write>;
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id : vec3u) {
  let dim = textureDimensions(dst);
  if (id.x >= dim.x || id.y >= dim.y || id.z >= textureNumLayers(dst)) { return; }
  let b = vec2u(id.x * 2u, id.y * 2u);
  let c = 0.25 * (
    textureLoad(src, b, id.z, 0) +
    textureLoad(src, b + vec2u(1u, 0u), id.z, 0) +
    textureLoad(src, b + vec2u(0u, 1u), id.z, 0) +
    textureLoad(src, b + vec2u(1u, 1u), id.z, 0));
  textureStore(dst, id.xy, id.z, c);
}
`;

function canGpuMip(device) {
  return !!(typeof GPUTextureUsage !== 'undefined' && GPUTextureUsage.STORAGE_BINDING &&
    typeof device.createComputePipelineAsync === 'function' && typeof device.createCommandEncoder === 'function');
}

async function generateArrayMipsGPU(device, list) {
  if (!list.length) return;
  const lay = layout(device, 'aaa 2d-array mips', [
    L.tex(0, 'c', 'float', '2d-array'),
    L.store(1, 'rgba8unorm', '2d-array'),
  ]);
  const pipe = await computePipeline(device, 'aaa 2d-array mips', [lay], MIP_2D_ARRAY);
  const enc = device.createCommandEncoder({ label: 'aaa 2d-array mips' });
  for (const item of list) {
    const { tex, size, layers, mips } = item;
    for (let m = 1; m < mips; m++) {
      const sz = Math.max(1, size >> m);
      const sv = tex.createView({ dimension: '2d-array', baseMipLevel: m - 1, mipLevelCount: 1 });
      const dv = tex.createView({ dimension: '2d-array', baseMipLevel: m, mipLevelCount: 1 });
      const pass = enc.beginComputePass();
      pass.setPipeline(pipe);
      pass.setBindGroup(0, bindGroup(device, 'aaa mip', lay, [sv, dv]));
      pass.dispatchWorkgroups(Math.ceil(sz / 8), Math.ceil(sz / 8), layers);
      pass.end();
    }
  }
  device.queue.submit([enc.finish()]);
}

// Fast 256-bin histogram alpha-coverage binary search (100% identical multiplier, ~250x fewer pixel reads).
function alphaCoverageMult(curA, cnt, cut, targetCov, hiMax, iters) {
  _alphaHist.fill(0);
  for (let i = 3, end = cnt * 4; i < end; i += 4) _alphaHist[curA[i]]++;
  let lo = 1.0, hi = hiMax;
  for (let it = 0; it < iters; it++) {
    const mid = 0.5 * (lo + hi);
    const thresh = Math.ceil(cut / mid);
    let pass = 0;
    for (let a = thresh < 0 ? 0 : thresh; a < 256; a++) pass += _alphaHist[a];
    if (pass / cnt < targetCov) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

function aaaDisabled() {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('aaa') === '0';
}

// The ground's eight materials. v4: photo-scanned surfaces (CC0, Poly Haven and ambientCG), built by
// tools/aaa/ground_build.py in the layout of v3, so nothing on the GPU changes: the same textures, sizes, reads and
// cost (the download is 9.59 MB where v3's was 6.30 MB). ?ground=3 loads the pictures of v3 instead, to compare the
// two on the phone. Only the chosen file is requested. If recovery fails, the ground is drawn without materials,
// and `groundPack` in the loader's answer says so (it is printed in the Costs report).
function groundPackUrl(version) {
  if(version>4)return './assets/aaa/pbrpack_v'+version+'.bin';
  const v = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('ground');
  return v === '3' ? './assets/aaa/pbrpack_v3.bin' : './assets/aaa/pbrpack_v4.bin';
}

function pbrRequestedSize() {
  if (typeof location === 'undefined') return 512;
  const v = +(new URLSearchParams(location.search).get('pbr') || 0);
  return v === 1024 ? 1024 : 512;
}

function artRequestedSize() {
  if (typeof location === 'undefined') return 512;
  const v = +(new URLSearchParams(location.search).get('art') || 0);
  return v === 1024 ? 1024 : 512;
}

function folRequestedSize() {
  if (typeof location === 'undefined') return 512;
  const v = +(new URLSearchParams(location.search).get('fol') || 0);
  return v === 1024 ? 1024 : 512;
}
function barkRequestedSize() {
  if (typeof location === 'undefined') return 512;
  const v = +(new URLSearchParams(location.search).get('bark') || 0);
  return v === 1024 ? 1024 : 512;
}
function impRequestedSize() {
  if (typeof location === 'undefined') return 512;
  const v = +(new URLSearchParams(location.search).get('imp') || 0);
  return v === 1024 ? 1024 : 512;
}
function fxRequestedSize() {
  if (typeof location === 'undefined') return 512;
  const v = +(new URLSearchParams(location.search).get('fx') || 0);
  return v === 1024 ? 1024 : 512;
}

function undeltaRGBA(a) {
  for (let i = 4, n = a.length; i < n; i++) a[i] = (a[i] + a[i - 4]) & 255;
  return a;
}

async function fetchBin(url, gunzip = true) {
  if (typeof fetch !== 'function') return null;
  try { return await _cache.read(url, gunzip); }
  catch (e) {
    if (e.status === undefined) console.warn('aaa pack skipped:', url, e?.message || e);
    return null;
  }
}

function parseWorldPack(buf) {
  if (!buf || buf.byteLength < 64) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== MAGIC_WP || dv.getUint32(4, true) !== 2) return null;
  const flags = dv.getUint32(8, true);
  const giN = dv.getUint32(12, true), windN = dv.getUint32(16, true);
  const windLayers = dv.getUint32(20, true), lutN = dv.getUint32(24, true);
  const worldSize = dv.getFloat32(32, true) || 21504;
  const giGain = dv.getFloat32(36, true) || 2.0;
  const windMax = dv.getFloat32(40, true) || 24.0;
  const upMax = dv.getFloat32(44, true) || 10.0;
  const giBytes = giN * giN * 4;
  const bnBytes = giN * giN * 4;
  const windBytes = windLayers * windN * windN * 4;
  const lutBytes = lutN * lutN * lutN * 4;
  if (buf.byteLength < 64 + giBytes + bnBytes + windBytes + lutBytes) return null;
  let off = 64;
  const giRaw = new Uint8Array(buf.subarray(off, off + giBytes)); off += giBytes;
  const bnRaw = new Uint8Array(buf.subarray(off, off + bnBytes)); off += bnBytes;
  const windRaw = new Uint8Array(buf.subarray(off, off + windBytes)); off += windBytes;
  const lutRaw = new Uint8Array(buf.subarray(off, off + lutBytes));
  if (flags & 16) {
    undeltaRGBA(giRaw); undeltaRGBA(bnRaw); undeltaRGBA(windRaw); undeltaRGBA(lutRaw);
  }
  const giU32 = new Uint32Array(giRaw.buffer, giRaw.byteOffset, giN * giN);
  const bnU32 = new Uint32Array(bnRaw.buffer, bnRaw.byteOffset, giN * giN);
  const giInterleaved = new Uint32Array(giN * giN * 2);
  for (let i = 0, n = giN * giN; i < n; i++) {
    giInterleaved[i * 2] = giU32[i];
    giInterleaved[i * 2 + 1] = bnU32[i];
  }
  return { giN, windN, windLayers, lutN, worldSize, giGain, windMax, upMax, giInterleaved, windRaw, lutRaw };
}

async function decodeWebpRGBA(bytes, dstN) {
  const mime = (bytes[0] === 0x89 && bytes[1] === 0x50) ? 'image/png'
    : (bytes[0] === 0xff && bytes[1] === 0xd8) ? 'image/jpeg' : 'image/webp';
  const blob = new Blob([bytes], { type: mime });
  const bmp = await createImageBitmap(blob, { resizeWidth: dstN, resizeHeight: dstN, resizeQuality: 'high' });
  let entry = _canvasPool.get(dstN);
  if (!entry) {
    let canvas, ctx;
    if (typeof OffscreenCanvas !== 'undefined') {
      canvas = new OffscreenCanvas(dstN, dstN);
      ctx = canvas.getContext('2d', { willReadFrequently: true });
    } else {
      canvas = document.createElement('canvas');
      canvas.width = dstN; canvas.height = dstN;
      ctx = canvas.getContext('2d', { willReadFrequently: true });
    }
    entry = { canvas, ctx };
    _canvasPool.set(dstN, entry);
  }
  try { entry.ctx.drawImage(bmp, 0, 0, dstN, dstN); }
  finally { bmp.close(); }
  return entry.ctx.getImageData(0, 0, dstN, dstN).data;
}

// Builds a clean 5-level box-filtered mip pyramid (baseN -> baseN/16) interleaved as vec2u (8 bytes/texel)
// Inputs are 100% opaque RGB images (zero Canvas2D alpha-premultiplication loss!):
//   alb0: RGB = Albedo | nrm0: R = Normal.x, G = Normal.z, B = Micro-AO | aux0: R = Height, G = Roughness
function buildPbrMipTile(alb0, nrm0, aux0, baseN, outU32, tileBaseU32) {
  const n0 = baseN * baseN * 4;
  let curA = new Uint8ClampedArray(n0);
  let curN = new Uint8ClampedArray(n0);
  for (let i = 0; i < n0; i += 4) {
    curA[i] = alb0[i]; curA[i + 1] = alb0[i + 1]; curA[i + 2] = alb0[i + 2]; curA[i + 3] = aux0[i + 1]; // Albedo RGB + Roughness
    curN[i] = nrm0[i]; curN[i + 1] = nrm0[i + 1]; curN[i + 2] = aux0[i];     curN[i + 3] = nrm0[i + 2]; // Nx, Nz, Height, AO
  }
  let sz = baseN, dst = tileBaseU32;
  for (let m = 0; m < 5; m++) {
    const cnt = sz * sz;
    for (let i = 0; i < cnt; i++) {
      const o = i << 2;
      outU32[dst++] = (curA[o] | (curA[o + 1] << 8) | (curA[o + 2] << 16) | (curA[o + 3] << 24)) >>> 0;
      outU32[dst++] = (curN[o] | (curN[o + 1] << 8) | (curN[o + 2] << 16) | (curN[o + 3] << 24)) >>> 0;
    }
    if (m === 4) break;
    const hsz = sz >> 1;
    const nxtA = new Uint8ClampedArray(hsz * hsz * 4);
    const nxtN = new Uint8ClampedArray(hsz * hsz * 4);
    for (let y = 0; y < hsz; y++) {
      const y0 = (y << 1) * sz, y1 = y0 + sz;
      for (let x = 0; x < hsz; x++) {
        const x0 = x << 1, x1 = x0 + 1;
        const i00 = (y0 + x0) << 2, i10 = (y0 + x1) << 2, i01 = (y1 + x0) << 2, i11 = (y1 + x1) << 2;
        const d = (y * hsz + x) << 2;
        for (let c = 0; c < 4; c++) {
          nxtA[d + c] = (curA[i00 + c] + curA[i10 + c] + curA[i01 + c] + curA[i11 + c] + 2) >> 2;
          nxtN[d + c] = (curN[i00 + c] + curN[i10 + c] + curN[i01 + c] + curN[i11 + c] + 2) >> 2;
        }
      }
    }
    curA = nxtA; curN = nxtN; sz = hsz;
  }
}

// Which of the file's layers fills each of the shader's eight materials. A file of eight is taken as it is.
// A ninth layer is the Prairie's open ground (dead grass thatch): the shader tells the Jungle from the rest by its
// trees' style, the Prairie's trees have the Jungle's style (CROWN_STYLE in plants.js), and so the Prairie is drawn
// with the Jungle's two materials, 7 (forest floor) and 6 (wet mossy rock). With a ninth layer in the file the
// Prairie is handed that layer as 7 and the grey rock (4) as 6. Nothing in the shader changes; the old pack (eight
// layers, ?ground=3) is drawn as it always was.
export function groundLayersFor(biomeId, cnt) {
  const take = [];
  for (let t = 0; t < 8; t++) take.push(Math.min(t, cnt - 1));
  if (biomeId === 'prairie' && cnt >= 9) { take[7] = 8; take[6] = 4; }
  // Only the desert samples slot 1, and it never uses 7. Spend the free
  // slot on this biome's close-up relief instead of widening the atlas.
  if(cnt===13){
    const idx=['desert','snow','prairie','jungle'].indexOf(biomeId);
    if(idx>=0)take[idx===0?7:1]=9+idx;
  }
  return take;
}

// Validate all offsets before scheduling any image decodes. Even a 200
// response can be incomplete. Only retain a complete, decoded file for
// reuse on later biome changes.
function groundHeader(bytes) {
  if (bytes.byteLength < 64) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = dv.getUint32(4, true), size = dv.getUint32(12, true), layers = dv.getUint32(16, true);
  if (dv.getUint32(0, true) !== MAGIC_PB || (version !== 2 && version !== 3) ||
      size < 64 || layers < 1 || layers > 16 || bytes.byteLength < 64 + layers * 12) return null;
  let end = 64 + layers * 12;
  for (let i = 0; i < layers * 3; i++) {
    const length = dv.getUint32(64 + i * 4, true);
    if (!length) return null;
    end += length;
  }
  return end === bytes.byteLength ? { dv, version, size, layers } : null;
}

async function decodeGround(bytes, header, biome, maxSize) {
  const { dv, version, size, layers } = header;
  const take = groundLayersFor(biome, layers);
  const dstN = Math.min(maxSize, size);
  let off = 64 + layers * 12;
  const jobs = new Array(layers);
  for (let t = 0; t < layers; t++) {
    const images = [];
    const used = take.includes(t);
    for (let i = 0; i < 3; i++) {
      const len = dv.getUint32(64 + t * 12 + 4 * i, true);
      if (used) images.push(decodeWebpRGBA(bytes.subarray(off, off + len), dstN));
      off += len;
    }
    if (used) jobs[t] = Promise.all(images);
  }
  const got = await Promise.all(jobs);
  const decoded = take.slice(0, Math.min(layers, 8)).map(t => got[t]);
  return { decoded, dstN, pbrVer: version, fileLayers: layers, bytes: bytes.byteLength };
}

async function readGround(biome, usePbrTex, maxBindBytes,version=transport?6:relief?5:4) {
  if (typeof createImageBitmap !== 'function') return { status: 'image decoder unavailable' };
  if (typeof fetch !== 'function') return { status: 'fetch unavailable' };
  const url = groundPackUrl(version);
  const enhanced = version > 4;
  const retry = typeof location === 'undefined' || new URLSearchParams(location.search).get('packretry') !== '0';
  let first = '';
  for (let attempt = 0; attempt < (retry ? 2 : 1); attempt++) {
    let reason = 'network error';
    let bytes;
    try {
      bytes = await _cache.read(url, false, attempt > 0);
      if (bytes) {
        const header = groundHeader(bytes);
        if (header && (!enhanced||header.layers===13)) {
          let maxSize = pbrRequestedSize();
          const tileBytes = maxSize * maxSize * 341 / 256 * 8;
          if (!usePbrTex && maxSize === 1024 && Math.min(header.layers, 8) * tileBytes > Math.min(maxBindBytes || 134217728, 120000000)) maxSize = 512;
          reason = 'image decode failed';
          const data = await decodeGround(bytes, header, biome, maxSize);
          return { ...data, url, status: first ? 'recovered after ' + first : 'ready' };
        }
        reason = 'invalid ground file (' + bytes.byteLength + ' bytes)';
      }
    } catch (error) {
      if (error.status !== undefined) {
        reason = error.message;
        if ((error.status !== 408 && error.status < 500) || error.retryAfter) {
          if(enhanced)return readGround(biome,usePbrTex,maxBindBytes,version-1);
          return { status: first ? first + ' then ' + reason : reason };
        }
      } else console.warn('Ground pack:', reason, error?.message);
    }
    _cache.discard(url, bytes);
    if(enhanced)return readGround(biome,usePbrTex,maxBindBytes,version-1);
    if (first) return { status: first + ' then ' + reason };
    first = reason;
  }
  return { status: first };
}

function uploadGround(device, pack, usePbrTex, gpuMipQueue = null) {
  const count = 8;
  const { decoded, dstN = 1, pbrVer, fileLayers } = pack;
  const hasPbr = !!decoded;
  // On GPUs with >= 18 sampled textures (S23 Ultra grants 24, iPhone/desktop 24+), upload PBR terrain materials into
  // real hardware-swizzled, full-mipmapped 2D texture arrays (10x faster than unswizzled SSBO on Adreno 740!).
  const tN = (hasPbr && usePbrTex) ? dstN : 1;
  const tMips = (hasPbr && usePbrTex) ? (Math.floor(Math.log2(dstN)) + 1) : 1;
  const gpuMips = !!(gpuMipQueue && hasPbr && usePbrTex && tMips > 1);
  const texUsage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | (gpuMips ? GPUTextureUsage.STORAGE_BINDING : 0);
  const pbrAlbTex = device.createTexture({
    label: 'aaa ai pbr terrain albedo+rough 2d-array',
    size: [tN, tN, count],
    mipLevelCount: tMips,
    format: 'rgba8unorm',
    usage: texUsage,
  });
  const pbrNrmTex = device.createTexture({
    label: 'aaa ai pbr terrain normal+h+ao 2d-array',
    size: [tN, tN, count],
    mipLevelCount: tMips,
    format: 'rgba8unorm',
    usage: texUsage,
  });
  let packed = null;
  if (hasPbr && usePbrTex) {
    const n0 = dstN * dstN * 4;
    const baseA = new Uint8ClampedArray(n0), baseN = new Uint8ClampedArray(n0);
    for (let t = 0; t < count; t++) {
      const [alb0, nrm0, aux0] = decoded[Math.min(t, decoded.length - 1)];
      for (let i = 0; i < n0; i += 4) {
        baseA[i] = alb0[i]; baseA[i + 1] = alb0[i + 1]; baseA[i + 2] = alb0[i + 2]; baseA[i + 3] = aux0[i + 1]; // Albedo RGB + Roughness
        baseN[i] = nrm0[i]; baseN[i + 1] = nrm0[i + 1]; baseN[i + 2] = aux0[i];     baseN[i + 3] = nrm0[i + 2]; // Nx, Nz, Height, Micro-AO
      }
      if (gpuMips) {
        device.queue.writeTexture({ texture: pbrAlbTex, mipLevel: 0, origin: [0, 0, t] }, baseA, { bytesPerRow: dstN * 4, rowsPerImage: dstN }, [dstN, dstN, 1]);
        device.queue.writeTexture({ texture: pbrNrmTex, mipLevel: 0, origin: [0, 0, t] }, baseN, { bytesPerRow: dstN * 4, rowsPerImage: dstN }, [dstN, dstN, 1]);
      } else {
        let curA = baseA, curN = baseN, sz = dstN;
        for (let m = 0; m < tMips; m++) {
          device.queue.writeTexture({ texture: pbrAlbTex, mipLevel: m, origin: [0, 0, t] }, curA, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
          device.queue.writeTexture({ texture: pbrNrmTex, mipLevel: m, origin: [0, 0, t] }, curN, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
          if (sz <= 1) break;
          const hsz = sz >> 1;
          const nxtA = new Uint8ClampedArray(hsz * hsz * 4), nxtN = new Uint8ClampedArray(hsz * hsz * 4);
          for (let y = 0; y < hsz; y++) {
            const y0 = (y << 1) * sz, y1 = y0 + sz;
            for (let x = 0; x < hsz; x++) {
              const x0 = x << 1, x1 = x0 + 1;
              const i00 = (y0 + x0) << 2, i10 = (y0 + x1) << 2, i01 = (y1 + x0) << 2, i11 = (y1 + x1) << 2;
              const d = (y * hsz + x) << 2;
              for (let c = 0; c < 4; c++) {
                nxtA[d + c] = (curA[i00 + c] + curA[i10 + c] + curA[i01 + c] + curA[i11 + c] + 2) >> 2;
                nxtN[d + c] = (curN[i00 + c] + curN[i10 + c] + curN[i01 + c] + curN[i11 + c] + 2) >> 2;
              }
            }
          }
          curA = nxtA; curN = nxtN; sz = hsz;
        }
      }
    }
    if (gpuMips) {
      gpuMipQueue.push({ tex: pbrAlbTex, size: tN, layers: count, mips: tMips });
      gpuMipQueue.push({ tex: pbrNrmTex, size: tN, layers: count, mips: tMips });
    }
  } else {
    const defA = new Uint8Array(count * 4), defN = new Uint8Array(count * 4);
    for (let t = 0; t < count; t++) {
      defA[t * 4] = 128; defA[t * 4 + 1] = 128; defA[t * 4 + 2] = 128; defA[t * 4 + 3] = 200;
      defN[t * 4] = 128; defN[t * 4 + 1] = 128; defN[t * 4 + 2] = 128; defN[t * 4 + 3] = 255;
    }
    device.queue.writeTexture({ texture: pbrAlbTex }, defA, { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, count]);
    device.queue.writeTexture({ texture: pbrNrmTex }, defN, { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, count]);
    if (hasPbr) {
      const strideTexels = (dstN * dstN * 341) / 256;
      packed = new Uint32Array(decoded.length * strideTexels * 2);
      for (let t = 0; t < decoded.length; t++) {
        buildPbrMipTile(decoded[t][0], decoded[t][1], decoded[t][2], dstN, packed, t * strideTexels * 2);
      }
    }
  }
  pbrAlbTex.view = pbrAlbTex.createView({ dimension: '2d-array' });
  pbrNrmTex.view = pbrNrmTex.createView({ dimension: '2d-array' });
  return { hasPbr, pbrVer: hasPbr ? pbrVer : 0, layers: hasPbr ? fileLayers : 0, bytes: pack.bytes || 0, dstN, count, data: packed, pbrAlbTex, pbrNrmTex };
}

function parseWaterPack(buf) {
  if (!buf || buf.byteLength < 64) return null;
  if (_waterCache.has(buf)) return _waterCache.get(buf);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== MAGIC_WT || dv.getUint32(4, true) !== 1) return null;
  const flags = dv.getUint32(8, true);
  const w = dv.getUint32(12, true), h = dv.getUint32(16, true), frames = dv.getUint32(20, true);
  const period = dv.getFloat32(36, true) || 8.0;
  const bytes = frames * w * h * 4;
  if (buf.byteLength < 64 + bytes) return null;
  // This private water buffer is decoded only once per cache entry.
  const data = buf.subarray(64, 64 + bytes);
  if (flags & 1) undeltaRGBA(data);
  const parsed = { w, h, frames, period, data };
  _waterCache.set(buf, parsed);
  return parsed;
}

function makeBuf(device, label, data) {
  const bytes = Math.max(16, data.byteLength);
  const b = device.createBuffer({ label, size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(b, 0, data);
  return b;
}

async function parseWorldArtPack(device, buf, gpuMipQueue = null) {
  const LAYERS = 12;
  let dstN = 1, mips = 1, layers = null;
  if (buf && buf.byteLength >= 64 && typeof createImageBitmap === 'function') {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    if (dv.getUint32(0, true) === MAGIC_WA && dv.getUint32(4, true) === 1) {
      const srcN = dv.getUint32(12, true), count = dv.getUint32(16, true);
      if (count >= 1 && count <= LAYERS && srcN >= 64 && buf.byteLength >= 64 + count * 12) {
        dstN = Math.min(artRequestedSize(), srcN);
        mips = Math.floor(Math.log2(dstN)) + 1;
        let off = 64 + count * 12;
        const jobs = [];
        let ok = true;
        for (let t = 0; t < count; t++) {
          const lenA = dv.getUint32(64 + t * 12, true);
          const lenB = dv.getUint32(64 + t * 12 + 4, true);
          const lenC = dv.getUint32(64 + t * 12 + 8, true);
          if (off + lenA + lenB + lenC > buf.byteLength) { ok = false; break; }
          const bA = buf.subarray(off, off + lenA); off += lenA;
          const bB = buf.subarray(off, off + lenB); off += lenB;
          const bC = buf.subarray(off, off + lenC); off += lenC;
          jobs.push(Promise.all([decodeWebpRGBA(bA, dstN), decodeWebpRGBA(bB, dstN), decodeWebpRGBA(bC, dstN)]));
        }
        if (ok) layers = await Promise.all(jobs);
      }
    }
  }
  const hasArt = !!layers;
  const aN = hasArt ? dstN : 1;
  const aMips = hasArt ? mips : 1;
  const gpuMips = !!(gpuMipQueue && hasArt && aMips > 1);
  const texUsage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | (gpuMips ? GPUTextureUsage.STORAGE_BINDING : 0);
  const artAlbTex = device.createTexture({
    label: 'aaa worldart albedo+rough 2d-array',
    size: [aN, aN, LAYERS],
    mipLevelCount: aMips,
    format: 'rgba8unorm',
    usage: texUsage,
  });
  const artNrmTex = device.createTexture({
    label: 'aaa worldart normal+ao+h 2d-array',
    size: [aN, aN, LAYERS],
    mipLevelCount: aMips,
    format: 'rgba8unorm',
    usage: texUsage,
  });
  if (hasArt) {
    const n0 = aN * aN * 4;
    const baseA = new Uint8ClampedArray(n0), baseN = new Uint8ClampedArray(n0);
    for (let t = 0; t < LAYERS; t++) {
      const [alb0, nrm0, aux0] = layers[Math.min(t, layers.length - 1)];
      for (let i = 0; i < n0; i += 4) {
        baseA[i] = alb0[i]; baseA[i + 1] = alb0[i + 1]; baseA[i + 2] = alb0[i + 2]; baseA[i + 3] = aux0[i + 1];
        baseN[i] = nrm0[i]; baseN[i + 1] = nrm0[i + 1]; baseN[i + 2] = nrm0[i + 2]; baseN[i + 3] = aux0[i];
      }
      if (gpuMips) {
        device.queue.writeTexture({ texture: artAlbTex, mipLevel: 0, origin: [0, 0, t] }, baseA, { bytesPerRow: aN * 4, rowsPerImage: aN }, [aN, aN, 1]);
        device.queue.writeTexture({ texture: artNrmTex, mipLevel: 0, origin: [0, 0, t] }, baseN, { bytesPerRow: aN * 4, rowsPerImage: aN }, [aN, aN, 1]);
      } else {
        let curA = baseA, curN = baseN, sz = aN;
        for (let m = 0; m < aMips; m++) {
          device.queue.writeTexture({ texture: artAlbTex, mipLevel: m, origin: [0, 0, t] }, curA, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
          device.queue.writeTexture({ texture: artNrmTex, mipLevel: m, origin: [0, 0, t] }, curN, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
          if (sz <= 1) break;
          const hsz = sz >> 1;
          const nxtA = new Uint8ClampedArray(hsz * hsz * 4), nxtN = new Uint8ClampedArray(hsz * hsz * 4);
          for (let y = 0; y < hsz; y++) {
            const y0 = (y << 1) * sz, y1 = y0 + sz;
            for (let x = 0; x < hsz; x++) {
              const x0 = x << 1, x1 = x0 + 1;
              const i00 = (y0 + x0) << 2, i10 = (y0 + x1) << 2, i01 = (y1 + x0) << 2, i11 = (y1 + x1) << 2;
              const d = (y * hsz + x) << 2;
              for (let c = 0; c < 4; c++) {
                nxtA[d + c] = (curA[i00 + c] + curA[i10 + c] + curA[i01 + c] + curA[i11 + c] + 2) >> 2;
                nxtN[d + c] = (curN[i00 + c] + curN[i10 + c] + curN[i01 + c] + curN[i11 + c] + 2) >> 2;
              }
            }
          }
          curA = nxtA; curN = nxtN; sz = hsz;
        }
      }
    }
    if (gpuMips) {
      gpuMipQueue.push({ tex: artAlbTex, size: aN, layers: LAYERS, mips: aMips });
      gpuMipQueue.push({ tex: artNrmTex, size: aN, layers: LAYERS, mips: aMips });
    }
  } else {
    const defA = new Uint8Array(LAYERS * 4), defN = new Uint8Array(LAYERS * 4);
    for (let t = 0; t < LAYERS; t++) {
      defA[t * 4] = 128; defA[t * 4 + 1] = 128; defA[t * 4 + 2] = 128; defA[t * 4 + 3] = 200;
      defN[t * 4] = 128; defN[t * 4 + 1] = 128; defN[t * 4 + 2] = 255; defN[t * 4 + 3] = 128;
    }
    device.queue.writeTexture({ texture: artAlbTex }, defA, { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, LAYERS]);
    device.queue.writeTexture({ texture: artNrmTex }, defN, { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, LAYERS]);
  }
  artAlbTex.view = artAlbTex.createView({ dimension: '2d-array' });
  artNrmTex.view = artNrmTex.createView({ dimension: '2d-array' });
  return { hasArt, artN: aN, artAlbTex, artNrmTex };
}

// UE5 / SpeedTree Alpha-Cutout Foliage Pack v2 (8 layers) or v3 (12 species + vines + bushes!):
//   N layers x 3 opaque WebP/PNG streams (zero Canvas2D premultiplied-alpha bleed!):
//     alb: Edge-dilated RGB leaf/twig/vine/bush photograph
//     nrm: R = Marigold Normal.x, G = Normal.z, B = Overlap Micro-AO
//     msk: R = BiRefNet Cutout Alpha, G = Subsurface Translucency, B = Roughness
// Uses Castano/UE5 Alpha-Coverage-Preserving Mipmaps so distant tree canopies stay lush and NEVER thin out!
const SHOOT_SLOT=leafy ? [0,-1,-1,-1,1,-1,2,3,-1,4,-1,5] : [0,-1,-1,-1,1,-1,2,-1,-1,3,-1,-1];
const SHOOT_FILE='./assets/aaa/shoots_v'+(leafy?2:1)+'.bin';
async function parseFoliagePack(device, buf, pine, sprays) {
  let LAYERS = 8, folVer = 0;
  let used=0;
  let dstN = 1, mips = 1, layers = null;
  if (buf && buf.byteLength >= 64 && typeof createImageBitmap === 'function') {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const ver = dv.getUint32(4, true);
    if (dv.getUint32(0, true) === MAGIC_FG && (ver === 2 || ver === 3)) {
      const srcN = dv.getUint32(12, true), count = dv.getUint32(16, true);
      const maxL = ver === 3 ? 12 : 8;
      if (count >= 1 && count <= maxL && srcN >= 64 && buf.byteLength >= 64 + count * 12) {
        LAYERS = maxL; folVer = ver;
        dstN = Math.min(folRequestedSize(), srcN);
        mips = Math.floor(Math.log2(dstN)) + 1;
        let off = 64 + count * 12;
        const jobs = [];
        let ok = true;
        for (let t = 0; t < count; t++) {
          const lenA = dv.getUint32(64 + t * 12, true);
          const lenB = dv.getUint32(64 + t * 12 + 4, true);
          const lenC = dv.getUint32(64 + t * 12 + 8, true);
          if (off + lenA + lenB + lenC > buf.byteLength) { ok = false; break; }
          const bA = buf.subarray(off, off + lenA); off += lenA;
          const bB = buf.subarray(off, off + lenB); off += lenB;
          const bC = buf.subarray(off, off + lenC); off += lenC;
          // Snow has no banana, palm or desert scrub. Keep juniper in layer 1.
          const replacement = pine && ver === 3 && pine.foliage[t];
          const row=ver===3 && sprays?.[SHOOT_SLOT[t]];
          const original=()=>Promise.all([decodeWebpRGBA(bA,dstN),decodeWebpRGBA(bB,dstN),decodeWebpRGBA(bC,dstN)]);
          // Preserve the trial conifers where they occupy a shared slot.
          // Each successful replacement saves decoding its old layer.
          if(replacement)jobs.push(replacement);
          else if(row)jobs.push(Promise.all(row.map(bytes=>decodeWebpRGBA(bytes,dstN)))
            .then(layer=>{used++;return layer;},original));
          else jobs.push(original());
        }
        if (ok) layers = await Promise.all(jobs);
      }
    }
  }
  const hasFoliage = !!layers;
  const fN = hasFoliage ? dstN : 1;
  const fMips = hasFoliage ? mips : 1;
  const folAlbTex = device.createTexture({
    label: 'aaa ue5 foliage albedo+alpha 2d-array',
    size: [fN, fN, LAYERS],
    mipLevelCount: fMips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const folNrmTex = device.createTexture({
    label: 'aaa ue5 foliage normal+ao+sss 2d-array',
    size: [fN, fN, LAYERS],
    mipLevelCount: fMips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  if (hasFoliage) {
    const CUT = 128; // ~0.50 alpha-test cutoff used in PLANTS & FLOWER_DRAW
    for (let t = 0; t < LAYERS; t++) {
      const [alb0, nrm0, msk0] = layers[Math.min(t, layers.length - 1)];
      const n0 = fN * fN * 4;
      let curA = new Uint8ClampedArray(n0), curN = new Uint8ClampedArray(n0);
      let opaque0 = 0;
      for (let i = 0; i < n0; i += 4) {
        const a = msk0[i];
        if (a >= CUT) opaque0++;
        curA[i] = alb0[i]; curA[i + 1] = alb0[i + 1]; curA[i + 2] = alb0[i + 2]; curA[i + 3] = a; // RGB + Cutout Alpha
        curN[i] = nrm0[i]; curN[i + 1] = nrm0[i + 1]; curN[i + 2] = nrm0[i + 2]; curN[i + 3] = msk0[i + 1]; // Nx, Nz, AO, Translucency
      }
      const targetCov = opaque0 / (fN * fN);
      let sz = fN;
      for (let m = 0; m < fMips; m++) {
        // Alpha-coverage-preserving mip scaling (m >= 1): keeps distant foliage silhouettes lush!
        let upA = curA;
        if (m >= 1 && sz >= 4 && targetCov > 0.05) {
          const cnt = sz * sz;
          const mult = alphaCoverageMult(curA, cnt, CUT, targetCov, 2.25, 6);
          upA = new Uint8ClampedArray(curA);
          for (let i = 3, end = cnt * 4; i < end; i += 4) upA[i] = (curA[i] * mult + 0.5) | 0;
        }
        device.queue.writeTexture({ texture: folAlbTex, mipLevel: m, origin: [0, 0, t] }, upA, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
        device.queue.writeTexture({ texture: folNrmTex, mipLevel: m, origin: [0, 0, t] }, curN, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
        if (sz <= 1) break;
        const hsz = sz >> 1;
        const nxtA = new Uint8ClampedArray(hsz * hsz * 4), nxtN = new Uint8ClampedArray(hsz * hsz * 4);
        for (let y = 0; y < hsz; y++) {
          const y0 = (y << 1) * sz, y1 = y0 + sz;
          for (let x = 0; x < hsz; x++) {
            const x0 = x << 1, x1 = x0 + 1;
            const i00 = (y0 + x0) << 2, i10 = (y0 + x1) << 2, i01 = (y1 + x0) << 2, i11 = (y1 + x1) << 2;
            const d = (y * hsz + x) << 2;
            const w00 = curA[i00 + 3] + 1, w10 = curA[i10 + 3] + 1, w01 = curA[i01 + 3] + 1, w11 = curA[i11 + 3] + 1;
            const ws = w00 + w10 + w01 + w11, half = ws >> 1;
            nxtA[d]     = ((curA[i00]     * w00 + curA[i10]     * w10 + curA[i01]     * w01 + curA[i11]     * w11 + half) / ws) | 0;
            nxtA[d + 1] = ((curA[i00 + 1] * w00 + curA[i10 + 1] * w10 + curA[i01 + 1] * w01 + curA[i11 + 1] * w11 + half) / ws) | 0;
            nxtA[d + 2] = ((curA[i00 + 2] * w00 + curA[i10 + 2] * w10 + curA[i01 + 2] * w01 + curA[i11 + 2] * w11 + half) / ws) | 0;
            nxtA[d + 3] = (curA[i00 + 3] + curA[i10 + 3] + curA[i01 + 3] + curA[i11 + 3] + 2) >> 2;
            nxtN[d]     = ((curN[i00]     * w00 + curN[i10]     * w10 + curN[i01]     * w01 + curN[i11]     * w11 + half) / ws) | 0;
            nxtN[d + 1] = ((curN[i00 + 1] * w00 + curN[i10 + 1] * w10 + curN[i01 + 1] * w01 + curN[i11 + 1] * w11 + half) / ws) | 0;
            nxtN[d + 2] = ((curN[i00 + 2] * w00 + curN[i10 + 2] * w10 + curN[i01 + 2] * w01 + curN[i11 + 2] * w11 + half) / ws) | 0;
            nxtN[d + 3] = ((curN[i00 + 3] * w00 + curN[i10 + 3] * w10 + curN[i01 + 3] * w01 + curN[i11 + 3] * w11 + half) / ws) | 0;
          }
        }
        curA = nxtA; curN = nxtN; sz = hsz;
      }
    }
  } else {
    const defA = new Uint8Array(LAYERS * 4), defN = new Uint8Array(LAYERS * 4);
    for (let t = 0; t < LAYERS; t++) {
      defA[t * 4] = 128; defA[t * 4 + 1] = 128; defA[t * 4 + 2] = 128; defA[t * 4 + 3] = 255;
      defN[t * 4] = 128; defN[t * 4 + 1] = 128; defN[t * 4 + 2] = 255; defN[t * 4 + 3] = 140;
    }
    device.queue.writeTexture({ texture: folAlbTex }, defA, { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, LAYERS]);
    device.queue.writeTexture({ texture: folNrmTex }, defN, { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, LAYERS]);
  }
  folAlbTex.view = folAlbTex.createView({ dimension: '2d-array' });
  folNrmTex.view = folNrmTex.createView({ dimension: '2d-array' });
  return { hasFoliage, folVer: hasFoliage ? folVer : 0, folN: fN, folAlbTex, folNrmTex, shoots:used };
}

// 6-Species Megascans Tree Bark PBR Pack (forest_bark_v1.bin, BMBK v1):
//   0: Silver Birch white lenticels | 1: Redwood/Douglas/Ponderosa cinnamon furrows | 2: Oak/Spruce dark craggy
//   3: Coconut/Date Palm rings      | 4: Pale smooth Rainforest Kapok               | 5: Mossy dark Mahogany
async function parseBarkPack(device, buf, fallbackAlb, fallbackNrm, gpuMipQueue = null) {
  const LAYERS = 6;
  let dstN = 1, mips = 1, layers = null;
  if (buf && buf.byteLength >= 64 && typeof createImageBitmap === 'function') {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    if (dv.getUint32(0, true) === MAGIC_BK && dv.getUint32(4, true) === 1) {
      const srcN = dv.getUint32(12, true), count = dv.getUint32(16, true);
      if (count >= 1 && count <= LAYERS && srcN >= 64 && buf.byteLength >= 64 + count * 12) {
        dstN = Math.min(barkRequestedSize(), srcN);
        mips = Math.floor(Math.log2(dstN)) + 1;
        let off = 64 + count * 12;
        const jobs = [];
        let ok = true;
        for (let t = 0; t < count; t++) {
          const lenA = dv.getUint32(64 + t * 12, true);
          const lenB = dv.getUint32(64 + t * 12 + 4, true);
          const lenC = dv.getUint32(64 + t * 12 + 8, true);
          if (off + lenA + lenB + lenC > buf.byteLength) { ok = false; break; }
          const bA = buf.subarray(off, off + lenA); off += lenA;
          const bB = buf.subarray(off, off + lenB); off += lenB;
          const bC = buf.subarray(off, off + lenC); off += lenC;
          jobs.push(Promise.all([decodeWebpRGBA(bA, dstN), decodeWebpRGBA(bB, dstN), decodeWebpRGBA(bC, dstN)]));
        }
        if (ok) layers = await Promise.all(jobs);
      }
    }
  }
  if (!layers) return { hasBark: false, barkN: 1, barkAlbTex: fallbackAlb, barkNrmTex: fallbackNrm, own: false };
  const gpuMips = !!(gpuMipQueue && mips > 1);
  const texUsage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | (gpuMips ? GPUTextureUsage.STORAGE_BINDING : 0);
  const barkAlbTex = device.createTexture({
    label: 'aaa forest bark albedo+rough 2d-array',
    size: [dstN, dstN, LAYERS],
    mipLevelCount: mips,
    format: 'rgba8unorm',
    usage: texUsage,
  });
  const barkNrmTex = device.createTexture({
    label: 'aaa forest bark normal+ao+h 2d-array',
    size: [dstN, dstN, LAYERS],
    mipLevelCount: mips,
    format: 'rgba8unorm',
    usage: texUsage,
  });
  const n0 = dstN * dstN * 4;
  const baseA = new Uint8ClampedArray(n0), baseN = new Uint8ClampedArray(n0);
  for (let t = 0; t < LAYERS; t++) {
    const [alb0, nrm0, aux0] = layers[Math.min(t, layers.length - 1)];
    for (let i = 0; i < n0; i += 4) {
      baseA[i] = alb0[i]; baseA[i + 1] = alb0[i + 1]; baseA[i + 2] = alb0[i + 2]; baseA[i + 3] = aux0[i + 1];
      baseN[i] = nrm0[i]; baseN[i + 1] = nrm0[i + 1]; baseN[i + 2] = nrm0[i + 2]; baseN[i + 3] = aux0[i];
    }
    if (gpuMips) {
      device.queue.writeTexture({ texture: barkAlbTex, mipLevel: 0, origin: [0, 0, t] }, baseA, { bytesPerRow: dstN * 4, rowsPerImage: dstN }, [dstN, dstN, 1]);
      device.queue.writeTexture({ texture: barkNrmTex, mipLevel: 0, origin: [0, 0, t] }, baseN, { bytesPerRow: dstN * 4, rowsPerImage: dstN }, [dstN, dstN, 1]);
    } else {
      let curA = baseA, curN = baseN, sz = dstN;
      for (let m = 0; m < mips; m++) {
        device.queue.writeTexture({ texture: barkAlbTex, mipLevel: m, origin: [0, 0, t] }, curA, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
        device.queue.writeTexture({ texture: barkNrmTex, mipLevel: m, origin: [0, 0, t] }, curN, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
        if (sz <= 1) break;
        const hsz = sz >> 1;
        const nxtA = new Uint8ClampedArray(hsz * hsz * 4), nxtN = new Uint8ClampedArray(hsz * hsz * 4);
        for (let y = 0; y < hsz; y++) {
          const y0 = (y << 1) * sz, y1 = y0 + sz;
          for (let x = 0; x < hsz; x++) {
            const x0 = x << 1, x1 = x0 + 1;
            const i00 = (y0 + x0) << 2, i10 = (y0 + x1) << 2, i01 = (y1 + x0) << 2, i11 = (y1 + x1) << 2;
            const d = (y * hsz + x) << 2;
            for (let c = 0; c < 4; c++) {
              nxtA[d + c] = (curA[i00 + c] + curA[i10 + c] + curA[i01 + c] + curA[i11 + c] + 2) >> 2;
              nxtN[d + c] = (curN[i00 + c] + curN[i10 + c] + curN[i01 + c] + curN[i11 + c] + 2) >> 2;
            }
          }
        }
        curA = nxtA; curN = nxtN; sz = hsz;
      }
    }
  }
  if (gpuMips) {
    gpuMipQueue.push({ tex: barkAlbTex, size: dstN, layers: LAYERS, mips });
    gpuMipQueue.push({ tex: barkNrmTex, size: dstN, layers: LAYERS, mips });
  }
  barkAlbTex.view = barkAlbTex.createView({ dimension: '2d-array' });
  barkNrmTex.view = barkNrmTex.createView({ dimension: '2d-array' });
  return { hasBark: true, barkN: dstN, barkAlbTex, barkNrmTex, own: true };
}

// 12-Species 8x8 Hemispherical Octahedral 3D Tree Impostors (tree_impostors_v1.bin, BMIM v1):
//   12 layers x 3 opaque WebP/PNG streams: alb (RGB), nrm (local-space XYZ), msk (R=Cutout Alpha, G=Canopy AO).
//   Capped at 4 mip levels so mipmaps NEVER bleed across neighboring 8x8 octahedral view cells!
async function parseImpostorPack(device, buf, pine, fronds) {
  const LAYERS = 12;
  let understorey=false;
  let dstN = 1, mips = 1, layers = null;
  if(forestLight && typeof createImageBitmap === 'function'){
    const selected=forestLayers(buf,pine?.canopy);
    if(selected){
      try{
        // There are no pine or Douglas fir instances in the jungle. Reuse
        // those two slots for actual tree ferns and bananas at distance.
        const extra=frondLayers(fronds);
        if(extra){selected[1]=extra[0];selected[5]=extra[1];}
        layers=await Promise.all(selected.map(planes=>Promise.all(planes.map(bytes=>decodeWebpRGBA(bytes,512)))));
        understorey=!!extra;
        dstN=512; mips=4;
      }catch(error){console.warn('Forest lighting fallback',error.message);}
    }
    if(buf && !layers && buf[4]!==1)buf=await fetchBin('./assets/aaa/tree_impostors_v1.bin',false);
  }
  const traced=!!layers;
  if (!traced && buf && buf.byteLength >= 64 && typeof createImageBitmap === 'function') {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    if (dv.getUint32(0, true) === MAGIC_IM && dv.getUint32(4, true) === 1) {
      const srcN = dv.getUint32(12, true), count = dv.getUint32(16, true);
      if (count >= 1 && count <= LAYERS && srcN >= 128 && buf.byteLength >= 64 + count * 12) {
        dstN = Math.min(impRequestedSize(), srcN);
        mips = Math.min(4, Math.max(1, Math.floor(Math.log2(dstN / 8)) - 1));
        let off = 64 + count * 12;
        const jobs = [];
        let ok = true;
        for (let t = 0; t < count; t++) {
          const lenA = dv.getUint32(64 + t * 12, true);
          const lenB = dv.getUint32(64 + t * 12 + 4, true);
          const lenC = dv.getUint32(64 + t * 12 + 8, true);
          if (off + lenA + lenB + lenC > buf.byteLength) { ok = false; break; }
          const bA = buf.subarray(off, off + lenA); off += lenA;
          const bB = buf.subarray(off, off + lenB); off += lenB;
          const bC = buf.subarray(off, off + lenC); off += lenC;
          jobs.push(pine?.far[t] || pine?.fallback?.(t) ||
            Promise.all([decodeWebpRGBA(bA, dstN), decodeWebpRGBA(bB, dstN), decodeWebpRGBA(bC, dstN)]));
        }
        if (ok) layers = await Promise.all(jobs);
      }
    }
  }
  const hasImpostors = !!layers;
  const iN = hasImpostors ? dstN : 1;
  const iMips = hasImpostors ? mips : 1;
  const boxes=traced && canopyFit ? new Uint32Array(LAYERS*64) : null;
  const impAlbTex = device.createTexture({
    label: 'aaa 8x8 octahedral tree impostor albedo+alpha 2d-array',
    size: [iN, iN, LAYERS],
    mipLevelCount: iMips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const impNrmTex = device.createTexture({
    label: 'aaa 8x8 octahedral tree impostor normal+ao 2d-array',
    size: [iN, iN, LAYERS],
    mipLevelCount: iMips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  if (hasImpostors) {
    const CUT = 108;
    for (let t = 0; t < LAYERS; t++) {
      const [alb0, nrm0, msk0] = layers[Math.min(t, layers.length - 1)];
      const n0 = iN * iN * 4;
      let curA = new Uint8ClampedArray(n0), curN = new Uint8ClampedArray(n0);
      let opaque0 = 0;
      for (let i = 0; i < n0; i += 4) {
        const a = msk0[i];
        if (a >= CUT) opaque0++;
        curA[i] = alb0[i]; curA[i + 1] = alb0[i + 1]; curA[i + 2] = alb0[i + 2]; curA[i + 3] = a;
        curN[i] = nrm0[i]; curN[i + 1] = nrm0[i + 1]; curN[i + 2] = nrm0[i + 2]; curN[i + 3] = msk0[i + 1];
      }
      const targetCov = opaque0 / (iN * iN);
      let sz = iN;
      for (let m = 0; m < iMips; m++) {
        let upA = curA;
        if (m >= 1 && sz >= 32 && targetCov > 0.03) {
          const cnt = sz * sz;
          const mult = alphaCoverageMult(curA, cnt, CUT, targetCov, 2.0, 5);
          upA = new Uint8ClampedArray(curA);
          for (let i = 3, end = cnt * 4; i < end; i += 4) upA[i] = (curA[i] * mult + 0.5) | 0;
        }
        if(boxes)includeTreeMip(boxes,t,upA,sz);
        device.queue.writeTexture({ texture: impAlbTex, mipLevel: m, origin: [0, 0, t] }, upA, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
        device.queue.writeTexture({ texture: impNrmTex, mipLevel: m, origin: [0, 0, t] }, curN, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
        if (m + 1 >= iMips || sz <= 16) break;
        const hsz = sz >> 1;
        const nxtA = new Uint8ClampedArray(hsz * hsz * 4), nxtN = new Uint8ClampedArray(hsz * hsz * 4);
        for (let y = 0; y < hsz; y++) {
          const y0 = (y << 1) * sz, y1 = y0 + sz;
          for (let x = 0; x < hsz; x++) {
            const x0 = x << 1, x1 = x0 + 1;
            const i00 = (y0 + x0) << 2, i10 = (y0 + x1) << 2, i01 = (y1 + x0) << 2, i11 = (y1 + x1) << 2;
            const d = (y * hsz + x) << 2;
            const w00 = curA[i00 + 3] + 1, w10 = curA[i10 + 3] + 1, w01 = curA[i01 + 3] + 1, w11 = curA[i11 + 3] + 1;
            const ws = w00 + w10 + w01 + w11, half = ws >> 1;
            nxtA[d]     = ((curA[i00]     * w00 + curA[i10]     * w10 + curA[i01]     * w01 + curA[i11]     * w11 + half) / ws) | 0;
            nxtA[d + 1] = ((curA[i00 + 1] * w00 + curA[i10 + 1] * w10 + curA[i01 + 1] * w01 + curA[i11 + 1] * w11 + half) / ws) | 0;
            nxtA[d + 2] = ((curA[i00 + 2] * w00 + curA[i10 + 2] * w10 + curA[i01 + 2] * w01 + curA[i11 + 2] * w11 + half) / ws) | 0;
            nxtA[d + 3] = (curA[i00 + 3] + curA[i10 + 3] + curA[i01 + 3] + curA[i11 + 3] + 2) >> 2;
            nxtN[d]     = ((curN[i00]     * w00 + curN[i10]     * w10 + curN[i01]     * w01 + curN[i11]     * w11 + half) / ws) | 0;
            nxtN[d + 1] = ((curN[i00 + 1] * w00 + curN[i10 + 1] * w10 + curN[i01 + 1] * w01 + curN[i11 + 1] * w11 + half) / ws) | 0;
            nxtN[d + 2] = ((curN[i00 + 2] * w00 + curN[i10 + 2] * w10 + curN[i01 + 2] * w01 + curN[i11 + 2] * w11 + half) / ws) | 0;
            nxtN[d + 3] = ((curN[i00 + 3] * w00 + curN[i10 + 3] * w10 + curN[i01 + 3] * w01 + curN[i11 + 3] * w11 + half) / ws) | 0;
          }
        }
        curA = nxtA; curN = nxtN; sz = hsz;
      }
    }
  } else {
    const defA = new Uint8Array(LAYERS * 4), defN = new Uint8Array(LAYERS * 4);
    for (let t = 0; t < LAYERS; t++) {
      defA[t * 4] = 128; defA[t * 4 + 1] = 128; defA[t * 4 + 2] = 128; defA[t * 4 + 3] = 0;
      defN[t * 4] = 128; defN[t * 4 + 1] = 255; defN[t * 4 + 2] = 128; defN[t * 4 + 3] = 255;
    }
    device.queue.writeTexture({ texture: impAlbTex }, defA, { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, LAYERS]);
    device.queue.writeTexture({ texture: impNrmTex }, defN, { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, LAYERS]);
  }
  impAlbTex.view = impAlbTex.createView({ dimension: '2d-array' });
  impNrmTex.view = impNrmTex.createView({ dimension: '2d-array' });
  const impBounds=boxes ? makeBuf(device,'tree view bounds',boxes) : null;
  return { hasImpostors, impN: iN, impAlbTex, impNrmTex, traced, understorey, impBounds };
}

// 4x Real 3D CUDA Navier-Stokes Volumetric Fluid Flipbooks (fluidfx_v1.bin, BMFX v1):
//   4 layers x 8x8 (64 frames): 0:Blackbody Fire | 1:6-pt Smoke | 2:6-pt Swirling Dust | 3:6-pt Splash/Steam
//   Capped at 3 mip levels so neighboring 8x8 flipbook cells NEVER bleed!
async function parseFluidFxPack(device, buf, sun = null) {
  let dstN = 1, mips = 1, layers = null;
  if (buf && buf.byteLength >= 64 && typeof createImageBitmap === 'function') {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    if (dv.getUint32(0, true) === MAGIC_FX && dv.getUint32(4, true) === 1) {
      const srcN = dv.getUint32(12, true), count = dv.getUint32(16, true);
      if (count >= 1 && count <= 4 && srcN >= 128 && buf.byteLength >= 64 + count * 8) {
        dstN = Math.min(fxRequestedSize(), srcN);
        mips = Math.min(3, Math.max(1, Math.floor(Math.log2(dstN / 8)) - 1));
        let off = 64 + count * 8;
        const jobs = [];
        let ok = true;
        for (let t = 0; t < count; t++) {
          const lenR = dv.getUint32(64 + t * 8, true);
          const lenA = dv.getUint32(64 + t * 8 + 4, true);
          if (off + lenR + lenA > buf.byteLength) { ok = false; break; }
          const bR = buf.subarray(off, off + lenR); off += lenR;
          const bA = buf.subarray(off, off + lenA); off += lenA;
          jobs.push(Promise.all([decodeWebpRGBA(bR, dstN), decodeWebpRGBA(bA, dstN)]));
        }
        if (ok) layers = await Promise.all(jobs);
      }
    }
  }
  const hasCorona=!!sun && layers?.length===4;
  if(hasCorona)layers.push([sun,sun]);
  const LAYERS=hasCorona?5:4;
  const hasFluidFx = !!layers;
  const fN = hasFluidFx ? dstN : 1;
  const fMips = hasFluidFx ? mips : 1;
  const fluidFxTex = device.createTexture({
    label: 'aaa 3d navier-stokes fluid flipbooks 2d-array',
    size: [fN, fN, LAYERS],
    mipLevelCount: fMips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  if (hasFluidFx) {
    for (let t = 0; t < LAYERS; t++) {
      const [rgb0, alp0] = layers[Math.min(t, layers.length - 1)];
      const n0 = fN * fN * 4;
      let cur = new Uint8ClampedArray(n0);
      for (let i = 0; i < n0; i += 4) {
        cur[i] = rgb0[i]; cur[i + 1] = rgb0[i + 1]; cur[i + 2] = rgb0[i + 2]; cur[i + 3] = alp0[i];
      }
      let sz = fN;
      for (let m = 0; m < fMips; m++) {
        device.queue.writeTexture({ texture: fluidFxTex, mipLevel: m, origin: [0, 0, t] }, cur, { bytesPerRow: sz * 4, rowsPerImage: sz }, [sz, sz, 1]);
        if (m + 1 >= fMips || sz <= 16) break;
        const hsz = sz >> 1;
        const nxt = new Uint8ClampedArray(hsz * hsz * 4);
        for (let y = 0; y < hsz; y++) {
          const y0 = (y << 1) * sz, y1 = y0 + sz;
          for (let x = 0; x < hsz; x++) {
            const x0 = x << 1, x1 = x0 + 1;
            const i00 = (y0 + x0) << 2, i10 = (y0 + x1) << 2, i01 = (y1 + x0) << 2, i11 = (y1 + x1) << 2;
            const d = (y * hsz + x) << 2;
            if (t === 0 || t === 4) {
              for (let c = 0; c < 4; c++) nxt[d + c] = (cur[i00 + c] + cur[i10 + c] + cur[i01 + c] + cur[i11 + c] + 2) >> 2;
            } else {
              const w00 = cur[i00 + 3] + 1, w10 = cur[i10 + 3] + 1, w01 = cur[i01 + 3] + 1, w11 = cur[i11 + 3] + 1;
              const ws = w00 + w10 + w01 + w11;
              for (let c = 0; c < 3; c++) nxt[d + c] = Math.round((cur[i00 + c] * w00 + cur[i10 + c] * w10 + cur[i01 + c] * w01 + cur[i11 + c] * w11) / ws);
              nxt[d + 3] = (cur[i00 + 3] + cur[i10 + 3] + cur[i01 + 3] + cur[i11 + 3] + 2) >> 2;
            }
          }
        }
        cur = nxt; sz = hsz;
      }
    }
  } else {
    const def = new Uint8Array(LAYERS * 4);
    for (let t = 0; t < LAYERS; t++) { def[t * 4] = 128; def[t * 4 + 1] = 128; def[t * 4 + 2] = 255; def[t * 4 + 3] = 0; }
    device.queue.writeTexture({ texture: fluidFxTex }, def, { bytesPerRow: 4, rowsPerImage: 1 }, [1, 1, LAYERS]);
  }
  fluidFxTex.view = fluidFxTex.createView({ dimension: '2d-array' });
  return { hasFluidFx, fxN: fN, fluidFxTex, hasCorona };
}

// Never keep two fluid textures on the GPU. A missing or broken trial pack
// falls back to the earlier effects even on a partially refreshed site.
async function loadFluid(device, bytes, trial, star) {
  if (trial && fluidSlices(bytes)) {
    try {
      let sun=null;
      if(star){
        try{sun=await decodeWebpRGBA(star,fxRequestedSize());}
        catch(err){console.warn('Using analytic corona',err.message);}
      }
      const pack = await parseFluidFxPack(device,bytes,sun);
      pack.fluidV2 = pack.hasFluidFx;
      return pack;
    } catch (err) {
      console.warn('Fluid v2 decode failed',err);
    }
  }
  const base = trial ? await fetchBin('./assets/aaa/fluidfx_v1.bin',false) : bytes;
  return parseFluidFxPack(device,base);
}

// Kick off network fetches and gzip decompression immediately when play(placeId) begins,
// overlapping asset downloads with GPU init, pacer calibration, and map generation.
export function preloadAAAPacks(biomeId) {
  if (aaaDisabled() || typeof fetch !== 'function') return;
  const validBiome = biomeId === 'desert' || biomeId === 'prairie' || biomeId === 'snow' || biomeId === 'jungle';
  const leafSize = folRequestedSize(), barkSize = barkRequestedSize();
  const light = lightingPacks(fetchBin, penumbra, gpuLight);
  const prevLeaves = () => fetchBin('./assets/aaa/forest_foliage_v3.bin', false).then(b => b || fetchBin('./assets/aaa/foliage_v2.bin', false));
  const prevBark = () => fetchBin('./assets/aaa/forest_bark_v1.bin', false);
  const prevTrees = () => forestLight
    ? fetchBin('./assets/aaa/forest_light.bin', false).then(b => b || fetchBin('./assets/aaa/tree_impostors_v1.bin', false))
    : fetchBin('./assets/aaa/tree_impostors_v1.bin', false);
  const prevFronds = () => fetchBin('./assets/aaa/fronds.bin', false);
  if (validBiome) {
    const query = typeof location !== 'undefined' && new URLSearchParams(location.search);
    if (query && pineTrial(biomeId,query)) {
      fetchBin(query.get('canopy')==='0' ? './assets/pine-v1.bin' : './assets/pine-v2.bin',false);
    }
    if (rayBake) fetchBin(`./assets/aaa/radiance_${biomeId}.bin.gz?v=4`, true);
    else fetchBin(`./assets/aaa/worldpack_${biomeId}.bin.gz`, true);
    if (fronts) fetchBin(`./assets/aaa/front_${biomeId}.bin.gz`, true);
    if (afterglow) light.sky(biomeId);
  }
  fetchBin(groundPackUrl(transport ? 6 : relief ? 5 : 4), false);
  fetchBin('./assets/aaa/worldart_v1.bin', false);
  if (wood) {
    light.atlas('leaves', leafSize === 512 ? 'forest_foliage_mobile.bin' : 'forest_foliage_v4.bin', 'BMFG', 3, leafSize, 12, prevLeaves);
    light.atlas('bark', barkSize === 512 ? 'forest_bark_mobile.bin' : 'forest_bark_v2.bin', 'BMBK', 1, barkSize, 6, prevBark);
    light.atlas('crowns', 'forest_light_v2.bin', 'BMIM', 2, 512, 15, prevTrees);
  } else {
    prevLeaves(); prevBark(); prevTrees();
  }
  fetchBin('./assets/aaa/waterpack_v1.bin.gz', true);
  fetchBin(tempest ? fluidUrl : './assets/aaa/fluidfx_v1.bin', false);
  if (corona && tempest) fetchBin('./assets/aaa/corona.webp', false);
  if (boughs && forestLight && biomeId === 'jungle') {
    if (wood) light.atlas('fronds', 'fronds_v2.bin', 'BMFN', 1, 512, 2, prevFronds);
    else prevFronds();
  }
  if (shoots) fetchBin(SHOOT_FILE, false);
}

export async function loadAAAPacks(device, biomeId, usePbrTex = true) {
  const off = aaaDisabled();
  const validBiome = biomeId === 'desert' || biomeId === 'prairie' || biomeId === 'snow' || biomeId === 'jungle';
  const fetchFirst = async (a, b) => (await fetchBin(a, false)) || (await fetchBin(b, false));
  const trial = !off && typeof location !== 'undefined' && pineTrial(biomeId, new URLSearchParams(location.search));
  const lighting = async () => {
    if (!validBiome) return null;
    if (rayBake) {
      const rays = readRadiance(await fetchBin(`./assets/aaa/radiance_${biomeId}.bin.gz?v=4`),biomeId);
      if(rays?.sunPath && new URLSearchParams(location.search).get('sunpath')!=='0'){
        // Bent normals point into the sky. The two horizontal components
        // determine y, freeing a byte for two low solar positions.
        const gi=new Uint8Array(rays.giInterleaved.buffer);
        for(let i=0;i<rays.sunPath.length;i++)gi[8*i+5]=rays.sunPath[i];
        rays.bakeSun[3]=3;
      }
      if (rays) return rays;
    }
    return parseWorldPack(await fetchBin(`./assets/aaa/worldpack_${biomeId}.bin.gz`));
  };
  const leafSize=folRequestedSize(),barkSize=barkRequestedSize();
  const light=lightingPacks(fetchBin,penumbra,gpuLight);
  const prevLeaves=()=>fetchFirst('./assets/aaa/forest_foliage_v3.bin', './assets/aaa/foliage_v2.bin');
  const prevBark=()=>fetchBin('./assets/aaa/forest_bark_v1.bin',false);
  const prevTrees=()=>forestLight ? fetchFirst('./assets/aaa/forest_light.bin','./assets/aaa/tree_impostors_v1.bin') : fetchBin('./assets/aaa/tree_impostors_v1.bin',false);
  const prevFronds=()=>fetchBin('./assets/aaa/fronds.bin',false);
  // Let each texture group start decoding as soon as its inputs arrive.
  // A long world or water download no longer stalls unrelated image work.
  const gpuMipQueue = canGpuMip(device) ? [] : null;
  const uploadTiles = ground => {
    const pb = uploadGround(device,ground,usePbrTex,gpuMipQueue);
    return { pb, status: ground.status, url: ground.url };
  };
  const [world, tiles, art, leaves, bark, crowns, water, fluid, tree, star, fronds, wind, sky, sprays] = off ? [null, uploadTiles({ status: 'disabled by aaa=0' })] : [
    lighting(),
    readGround(biomeId, usePbrTex, device.limits?.maxStorageBufferBindingSize).then(uploadTiles),
    fetchBin('./assets/aaa/worldart_v1.bin', false),
    wood ? light.atlas('leaves',leafSize===512?'forest_foliage_mobile.bin':'forest_foliage_v4.bin','BMFG',3,leafSize,12,prevLeaves) : prevLeaves(),
    wood ? light.atlas('bark',barkSize===512?'forest_bark_mobile.bin':'forest_bark_v2.bin','BMBK',1,barkSize,6,prevBark) : prevBark(),
    wood ? light.atlas('crowns','forest_light_v2.bin','BMIM',2,512,15,prevTrees) : prevTrees(),
    fetchBin('./assets/aaa/waterpack_v1.bin.gz', true),
    fetchBin(tempest ? fluidUrl : './assets/aaa/fluidfx_v1.bin', false),
    trial ? readPine(fetchBin, decodeWebpRGBA, folRequestedSize(), impRequestedSize(), new URLSearchParams(location.search).get('canopy')!=='0',forestLight) : null,
    corona && tempest ? fetchBin('./assets/aaa/corona.webp',false) : null,
    boughs && forestLight && biomeId==='jungle' ?
      (wood ? light.atlas('fronds','fronds_v2.bin','BMFN',1,512,2,prevFronds) : prevFronds()) : null,
    fronts && validBiome ? fetchBin(`./assets/aaa/front_${biomeId}.bin.gz`) : null,
    afterglow && validBiome ? light.sky(biomeId) : null,
    shoots ? fetchBin(SHOOT_FILE,false).then(b=>leafy?readAtlas(b,0x50534d42,2,6):readAtlas(b,0x50534d42,1,4)) : null,
  ];
  const pineReady = tree && Promise.all([tree, leaves, crowns]).then(([p, fg, im]) => fg?.[4] === 3 && im ? p : null);
  // Only these three arrays share the GPU mip pass.
  const arrays = Promise.all([
    tiles,
    Promise.resolve(art).then(buf => parseWorldArtPack(device, buf, gpuMipQueue)),
    Promise.resolve(bark).then(buf => parseBarkPack(device, buf, null, null, gpuMipQueue)),
  ]).then(async result => {
    if (gpuMipQueue?.length) await generateArrayMipsGPU(device, gpuMipQueue);
    return result;
  });
  const [wp, [ground, wa, bkRaw], fg, im, fx, wt, pine, atmWind, skyBytes] = await Promise.all([
    world, arrays,
    Promise.all([leaves,pineReady,sprays]).then(([buf,p,s]) => parseFoliagePack(device,buf,p,s)),
    Promise.all([crowns,pineReady,fronds]).then(([buf,p,f]) => parseImpostorPack(device,buf,p,f)),
    Promise.all([fluid,star]).then(([buf,s]) => loadFluid(device,buf,!off && tempest,s)),
    Promise.resolve(water).then(parseWaterPack),
    pineReady, wind, sky,
  ]);
  const pb = ground.pb;
  const bk = bkRaw.hasBark ? bkRaw : { hasBark: false, barkN: 1, barkAlbTex: wa.artAlbTex, barkNrmTex: wa.artNrmTex, own: false };

  // Neutral fallback buffers (1 element; shaders check arrayLength(buf) to enable seamlessly!)
  const giBuf = makeBuf(device, 'aaa far GI + bent normals', wp ? wp.giInterleaved : new Uint32Array([0xff000000, 0x80ff8080]));
  const front=atmWind?.length===FRONT_BYTES&&wp?.aloft&&wp.windRaw.byteLength===SURFACE_OFFSET ? new Front(atmWind) : null;
  const windBuf = makeBuf(device, 'aaa 3d cfd wind', front ? front.extend(wp.windRaw) : wp ? new Uint32Array(wp.windRaw.buffer, wp.windRaw.byteOffset, wp.windRaw.byteLength >> 2) : new Uint32Array([0x00808080]));
  const pbrBuf = makeBuf(device, 'aaa ai pbr terrain atlas', pb.data ? pb.data : new Uint32Array([0xc0808080, 0xff808080]));
  pb.data = null; // writeBuffer copied it. The destroy callback only needs the textures.
  const waterBuf = makeBuf(device, 'aaa fft water + caustics', wt ? new Uint32Array(wt.data.buffer, wt.data.byteOffset, wt.data.byteLength >> 2) : new Uint32Array([0x80008080]));

  const lN = wp ? wp.lutN : 1;
  // The decoder gives each load a private table. The compressed cache
  // stays intact when the same world is opened a second time.
  const natural = !!(naturalGrade && wp && gradePalette(wp.lutRaw,lN,biomeId));
  const lutTex = device.createTexture({
    label: 'aaa cinema 3d lut',
    size: [lN, lN, lN],
    dimension: '3d',
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: lutTex },
    wp ? wp.lutRaw : new Uint8Array([255, 255, 255, 255]),
    { bytesPerRow: lN * 4, rowsPerImage: lN },
    [lN, lN, lN],
  );
  lutTex.view = lutTex.createView();
  const skyProfile=atmosphere(skyBytes,device);

  const hasGI = !!wp, hasWind = !!wp, hasLut = !!wp, hasPbr = pb.hasPbr, hasArt = wa.hasArt, hasFoliage = fg.hasFoliage, hasBark = bk.hasBark, hasImpostors = im.hasImpostors, hasWater = !!wt, hasFluidFx = fx.hasFluidFx;
  const activeCount = (hasGI ? 1 : 0) + (hasPbr ? 1 : 0) + (hasArt ? 1 : 0) + (hasFoliage ? 1 : 0) + (hasBark ? 1 : 0) + (hasImpostors ? 1 : 0) + (hasWater ? 1 : 0) + (hasFluidFx ? 1 : 0);

  return {
    giBuf, windBuf, pbrBuf, waterBuf, lutTex, skyProfile,
    penumbra:light.used.sort().join(', '), shoots:fg.shoots,
    colabLighting:light.colab.sort().join(', '),natural,
    indirectSky:skyBytes ? skyIrradiance(skyBytes) : null,
    pbrAlbTex: pb.pbrAlbTex, pbrNrmTex: pb.pbrNrmTex,
    artAlbTex: wa.artAlbTex, artNrmTex: wa.artNrmTex,
    folAlbTex: fg.folAlbTex, folNrmTex: fg.folNrmTex,
    barkAlbTex: bk.barkAlbTex, barkNrmTex: bk.barkNrmTex,
    impAlbTex: im.impAlbTex, impNrmTex: im.impNrmTex, impBounds: im.impBounds,
    forestLight:im.traced,understorey:im.understorey,
    fluidFxTex: fx.fluidFxTex, fluidV2: !!fx.fluidV2,
    corona:!!fx.hasCorona,
    hasGI, hasWind, hasLut, hasPbr, pbrVer: pb.pbrVer,
    bakeSun: wp?.bakeSun, radiance: !!wp?.bakeSun,
    valley: valleyFlow && wp?.aloft ? new ValleyWind(wp.aloft,front) : null,
    groundStatus: ground.status,
    pine: pine && hasFoliage && hasImpostors ? { close: pine.close, mid: pine.mid, canopy: pine.canopy } : null,
    // which ground file is on the GPU, for reports: 'pbrpack_v4.bin, 9 layers, 9594340 bytes' | 'pbrpack_v3.bin, 8 layers,
    // 6302358 bytes' | 'none' (the bytes tell two builds of one name apart)
    groundPack: hasPbr ? `${ground.url.split('/').pop()}, ${pb.layers} layers, ${pb.bytes} bytes` : 'none',
    micro:hasPbr && pb.layers===13 && !!wp?.bakeSun,
    hasArt, hasFoliage, folVer: fg.folVer, hasBark, hasImpostors, hasWater, hasFluidFx, activeCount,
    giN: wp ? wp.giN : 1,
    windN: wp ? wp.windN : 1,
    pbrN: pb.dstN,
    artN: wa.artN,
    folN: fg.folN,
    barkN: bk.barkN,
    impN: im.impN,
    fxN: fx.fxN,
    worldSize: wp ? wp.worldSize : 21504,
    destroy() {
      giBuf.destroy(); windBuf.destroy(); pbrBuf.destroy(); waterBuf.destroy(); lutTex.destroy();
      skyProfile?.destroy();
      pb.pbrAlbTex.destroy(); pb.pbrNrmTex.destroy();
      wa.artAlbTex.destroy(); wa.artNrmTex.destroy();
      fg.folAlbTex.destroy(); fg.folNrmTex.destroy();
      if (bk.own) { bk.barkAlbTex.destroy(); bk.barkNrmTex.destroy(); }
      im.impAlbTex.destroy(); im.impNrmTex.destroy(); im.impBounds?.destroy();
      fx.fluidFxTex.destroy();
    },
  };
}
