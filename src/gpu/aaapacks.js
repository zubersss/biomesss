// Unified loader for offline Colab-baked AAA studio & AI asset packs:
//   - worldpack_<biome>.bin.gz (BMWP v2): 1024^2 4-bounce World GI + Sky AO + 576-ray Bent Normals + Cavity,
//                                         512x512x4 3D Navier-Stokes Terrain CFD Wind, and 32^3 Biome Cinema 3D LUT
//   - pbrpack_v4.bin           (BMPB v3): 9 x 1024^2 photo-scanned ground materials (CC0: Poly Haven, ambientCG),
//                                         built by tools/aaa/ground_build.py; WebP albedo, normal+AO, height+roughness.
//                                         pbrpack_v3.bin (8 SDXL + Marigold AI pictures) stays for ?ground=3.
//   - waterpack_v2.bin.gz      (BMWT v2, from build 1147): 32 frames of 256^2 waves on a 24 m tile (slopes, height,
//                                         foam), 32 of 256^2 caustics in colour (and the swash's lace), and a 256^2
//                                         optics table (each biome's water: what reaches the bed, what it scatters).
//                                         Baked by tools/colab/bake_water_v2.ipynb. ?waterpack=1 loads v1 instead.
//   - waterpack_v1.bin.gz      (BMWT v1): 128x128x32 Seamless JONSWAP FFT Spectral Water Waves + Photon-Mapped Caustics
//                                         (fetched only when v2 is not there, or for ?waterpack=1)
// All large terrain/water/wind packs bind as compact read-only storage buffers (0 extra sampled texture slots!),
// keeping painted.js strictly inside the 16-texture mobile budget for locked 30 fps on Samsung Galaxy S23 Ultra.
// Pass ?aaa=0 in the URL to disable all AAA packs for instant A/B comparison.

const MAGIC_WP = 0x50574D42; // 'BMWP'
const MAGIC_PB = 0x42504D42; // 'BMPB'
const MAGIC_WA = 0x41574D42; // 'BMWA' (WorldArt: Flora, Fauna, Villages & Hero AI PBR 2D-Array!)
const MAGIC_FG = 0x47464D42; // 'BMFG' (UE5 SpeedTree Alpha-Cutout Foliage Branch/Frond/Vine/Bush 2D-Array!)
const MAGIC_BK = 0x4B424D42; // 'BMBK' (6-Species Megascans Tree Bark PBR 2D-Array!)
const MAGIC_IM = 0x4D494D42; // 'BMIM' (12-Species 8x8 Hemispherical Octahedral 3D Tree Impostors!)
const MAGIC_WT = 0x54574D42; // 'BMWT'
const MAGIC_FX = 0x58464D42; // 'BMFX' (4x 3D Navier-Stokes 6-Point Volumetric Fluid Flipbooks!)

const _cache = new Map();

function aaaDisabled() {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('aaa') === '0';
}

// The ground's eight materials. v4: photo-scanned surfaces (CC0, Poly Haven and ambientCG), built by
// tools/aaa/ground_build.py in the layout of v3, so nothing on the GPU changes: the same textures, sizes, reads and
// cost (the download is 9.59 MB where v3's was 6.30 MB). ?ground=3 loads the pictures of v3 instead, to compare the
// two on the phone. One file is asked for, never both: if it does not come, the ground is drawn without materials,
// and `groundPack` in the loader's answer says so (it is printed in the Costs report).
function groundPackUrl() {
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

// (keep = false: the bytes are not kept for the next place; the water pack keeps its own read copy instead)
// (_arrived: the files the server sent in full, even where they then would not inflate: the water pack is not fetched
// again on the next place for a file that is there but cut off)
const _arrived = new Set();
async function fetchBin(url, gunzip = true, keep = true) {
  if (typeof fetch !== 'function') return null;
  if (_cache.has(url)) return _cache.get(url);
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    let buf = new Uint8Array(await res.arrayBuffer());
    _arrived.add(url);
    if (gunzip && buf.byteLength >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
      if (typeof DecompressionStream !== 'function') return null;
      const ds = new DecompressionStream('gzip');
      buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer());
    }
    if (keep) _cache.set(url, buf);
    return buf;
  } catch (e) {
    console.warn('aaa pack skipped:', url, e?.message || e);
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
  let canvas, ctx;
  if (typeof OffscreenCanvas !== 'undefined') {
    canvas = new OffscreenCanvas(dstN, dstN);
    ctx = canvas.getContext('2d', { willReadFrequently: true });
  } else {
    canvas = document.createElement('canvas');
    canvas.width = dstN; canvas.height = dstN;
    ctx = canvas.getContext('2d', { willReadFrequently: true });
  }
  ctx.drawImage(bmp, 0, 0, dstN, dstN);
  bmp.close();
  return ctx.getImageData(0, 0, dstN, dstN).data;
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
  return take;
}

async function parsePbrPackV2(device, buf, maxBindBytes, usePbrTex = true, biomeId = '') {
  const LAYERS = 8;
  const count = LAYERS;
  let dstN = 1, decoded = null, pbrVer = 0, fileLayers = 0;
  if (buf && buf.byteLength >= 64 && typeof createImageBitmap === 'function') {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const ver = dv.getUint32(4, true);
    if (dv.getUint32(0, true) === MAGIC_PB && (ver === 2 || ver === 3)) {
      pbrVer = ver;
      const srcN = dv.getUint32(12, true);
      const cnt = dv.getUint32(16, true);
      if (cnt >= 1 && cnt <= 16 && srcN >= 64 && buf.byteLength >= 64 + cnt * 12) {
        const take = groundLayersFor(biomeId, cnt);
        fileLayers = cnt;
        const shown = Math.min(cnt, LAYERS);   // as many tiles as before for a file of eight or fewer; eight for more
        dstN = Math.min(pbrRequestedSize(), srcN);
        const tileTexels = (dstN * dstN * 341) / 256;
        if (!usePbrTex && dstN === 1024 && shown * tileTexels * 8 > Math.min(maxBindBytes || 134217728, 120000000)) dstN = 512;
        let off = 64 + cnt * 12;
        const jobs = new Array(cnt).fill(null);
        let ok = true;
        for (let t = 0; t < cnt; t++) {
          const lenA = dv.getUint32(64 + t * 12, true);
          const lenB = dv.getUint32(64 + t * 12 + 4, true);
          const lenC = dv.getUint32(64 + t * 12 + 8, true);
          if (off + lenA + lenB + lenC > buf.byteLength) { ok = false; break; }
          const bA = buf.subarray(off, off + lenA); off += lenA;
          const bB = buf.subarray(off, off + lenB); off += lenB;
          const bC = buf.subarray(off, off + lenC); off += lenC;
          // a layer that fills none of this place's eight slots is not decoded (the Prairie skips 6 and 7)
          if (take.includes(t)) jobs[t] = Promise.all([decodeWebpRGBA(bA, dstN), decodeWebpRGBA(bB, dstN), decodeWebpRGBA(bC, dstN)]);
        }
        if (ok) {
          const got = await Promise.all(jobs);
          decoded = take.slice(0, shown).map(t => got[t]);
        }
      }
    }
  }
  const hasPbr = !!decoded;
  // On GPUs with >= 18 sampled textures (S23 Ultra grants 24, iPhone/desktop 24+), upload PBR terrain materials into
  // real hardware-swizzled, full-mipmapped 2D texture arrays (10x faster than unswizzled SSBO on Adreno 740!).
  const tN = (hasPbr && usePbrTex) ? dstN : 1;
  const tMips = (hasPbr && usePbrTex) ? (Math.floor(Math.log2(dstN)) + 1) : 1;
  const pbrAlbTex = device.createTexture({
    label: 'aaa ai pbr terrain albedo+rough 2d-array',
    size: [tN, tN, count],
    mipLevelCount: tMips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const pbrNrmTex = device.createTexture({
    label: 'aaa ai pbr terrain normal+h+ao 2d-array',
    size: [tN, tN, count],
    mipLevelCount: tMips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  let packed = null;
  if (hasPbr && usePbrTex) {
    for (let t = 0; t < count; t++) {
      const [alb0, nrm0, aux0] = decoded[Math.min(t, decoded.length - 1)];
      const n0 = dstN * dstN * 4;
      let curA = new Uint8ClampedArray(n0), curN = new Uint8ClampedArray(n0);
      for (let i = 0; i < n0; i += 4) {
        curA[i] = alb0[i]; curA[i + 1] = alb0[i + 1]; curA[i + 2] = alb0[i + 2]; curA[i + 3] = aux0[i + 1]; // Albedo RGB + Roughness
        curN[i] = nrm0[i]; curN[i + 1] = nrm0[i + 1]; curN[i + 2] = aux0[i];     curN[i + 3] = nrm0[i + 2]; // Nx, Nz, Height, Micro-AO
      }
      let sz = dstN;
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
  return { hasPbr, pbrVer: hasPbr ? pbrVer : 0, layers: hasPbr ? fileLayers : 0, bytes: hasPbr ? buf.byteLength : 0, dstN: hasPbr ? dstN : 1, count, data: packed, pbrAlbTex, pbrNrmTex };
}

// BMWT v2: a 64-byte header (magic, version 2, flags, wave_n, wave_frames, caust_n, caust_frames, optics_w, optics_h,
// seed, two reserved, then f32 loop_sec, max_slope, max_height_m, a reserved word), then delta-coded waves, delta-coded
// caustics and the optics table as it is (tools/colab/bake_water_v2.ipynb, cell 2). On the GPU it is one storage buffer
// (as v1 was: no texture slot), laid out as painted.js's WP2_* say: the waves' frames, the caustics' frames, the optics
// table. Its few numbers (max_slope, max_height_m, the frame correlation, this place's biome) are made constants of the
// ground's shader (painted.js terrainPainted), not words every water pixel reads.
// How alike two neighbouring frames are, the slopes' and the caustics' light (the shader keeps the contrast as strong
// between frames as on them): measured here on the pack's own frames, so it follows any rebake (this bake: slopes
// 0.364, as its notebook logs; caustics 0.132, their nets of light move on far more between frames). Every 16th texel
// of every frame with the next (the loop's last with its first): the correlation's mean over the 32 pairs (about 50 ms,
// once a page).
function frameCorr(bytes, frameBytes, channels, decode) {
  let sum = 0;
  for (let f = 0; f < 32; f++) {
    const a = f * frameBytes, b = ((f + 1) & 31) * frameBytes;
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let i = 0; i < frameBytes; i += 64) for (const k of channels) {
      const x = decode(bytes[a + i + k]), y = decode(bytes[b + i + k]);
      n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
    }
    const va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2;
    sum += va > 0 && vb > 0 ? (sab / n - (sa / n) * (sb / n)) / Math.sqrt(va * vb) : 1;
  }
  return Math.min(1, Math.max(0, sum / 32));
}
const WP2_BIOMES = { prairie: 0, desert: 1, snow: 2, jungle: 3 };
function parseWaterPackV2(buf, dv) {
  const flags = dv.getUint32(8, true), wn = dv.getUint32(12, true), wf = dv.getUint32(16, true);
  const cn = dv.getUint32(20, true), cf = dv.getUint32(24, true), ow = dv.getUint32(28, true), oh = dv.getUint32(32, true);
  const loop = dv.getFloat32(48, true), maxSlope = dv.getFloat32(52, true), maxHeight = dv.getFloat32(56, true), corrIn = dv.getFloat32(60, true);
  // (the shader is written for these sizes and this loop: a pack of any other shape is not used)
  if (flags !== 7 || wn !== 256 || wf !== 32 || cn !== 256 || cf !== 32 || ow !== 256 || oh !== 256 || Math.abs(loop - 8) > 1e-6) return null;
  if (!(maxSlope > 0 && maxSlope < 10 && maxHeight > 0 && maxHeight < 10)) return null;
  const nw = wf * wn * wn * 4, nc = cf * cn * cn * 4, no = ow * oh * 4;
  if (buf.byteLength < 64 + nw + nc + no) return null;
  // undeltaed where it lies (the fetched bytes are this pack's alone: fetchBin keeps no copy of them), so one 17 MB copy
  // is held, read once a page however often the place changes
  const at = buf.byteOffset + 64;
  const bytes = at % 4 === 0 ? new Uint8Array(buf.buffer, at, nw + nc + no) : buf.slice(64, 64 + nw + nc + no);
  undeltaRGBA(bytes.subarray(0, nw)); undeltaRGBA(bytes.subarray(nw, nw + nc));
  const slopeCorr = corrIn > 0 && corrIn < 1 ? corrIn : frameCorr(bytes.subarray(0, nw), nw / wf, [0, 1], v => v);
  const caustCorr = frameCorr(bytes.subarray(nw, nw + nc), nc / cf, [1], v => 3 * (v / 255) / Math.max(1 - v / 255, 0.08));
  return { ver: 2, words: new Uint32Array(bytes.buffer, bytes.byteOffset, (nw + nc + no) / 4), maxSlope, maxHeight, frameCorr: slopeCorr, caustCorr, bytes: buf.byteLength };
}

function parseWaterPack(buf) {
  if (!buf || buf.byteLength < 64) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) === MAGIC_WT && dv.getUint32(4, true) === 2) return parseWaterPackV2(buf, dv);
  if (dv.getUint32(0, true) !== MAGIC_WT || dv.getUint32(4, true) !== 1) return null;
  const flags = dv.getUint32(8, true);
  const w = dv.getUint32(12, true), h = dv.getUint32(16, true), frames = dv.getUint32(20, true);
  const period = dv.getFloat32(36, true) || 8.0;
  const bytes = frames * w * h * 4;
  if (buf.byteLength < 64 + bytes) return null;
  const data = new Uint8Array(buf.subarray(64, 64 + bytes));
  if (flags & 1) undeltaRGBA(data);
  return { ver: 1, w, h, frames, period, data, words: new Uint32Array(data.buffer, data.byteOffset, data.byteLength >> 2), bytes: buf.byteLength };
}

// The water pack, fetched and read: v2, or v1 only where v2 is not there or cannot be read (a pack of another shape, a
// cut-off file: then v1's waves rather than none; v1 is never fetched when v2 reads), or v1 alone for ?waterpack=1
// (a pack that came but cannot be read is remembered as such, so a change of place does not fetch it again; one that
// did not come is asked for again)
const _waterRead = new Map();
async function waterPackRead(url) {
  if (!_waterRead.has(url)) {
    const buf = await fetchBin(url, true, false);
    const p = parseWaterPack(buf);
    if (!p && buf) console.warn('water pack not used:', url);
    if (p || buf || _arrived.has(url)) _waterRead.set(url, p);
  }
  return _waterRead.get(url);
}
// The colour of deep water in a biome, from the optics table: its light scattered back up out of the water (rows
// biome * 32 + 0..15, the sun's height down them; sqrt(d / 12) along) is that of a column d deep over a black bed, so
// L_inf (1 - T(d)) channel by channel, T the light's way down and up again (rows biome * 32 + 16..31 are the sun's way
// down, over their first column to leave its entry through the surface out; down and up taken as T^2). The shader
// mixes L_bed T + L_deep (1 - T) itself, so the deep hue is L_inf = back-scatter / (1 - T^2), here at 12 m (T^2 there
// 0.001 to 0.06), averaged over the sun's upper half and a few columns (the bytes are small numbers, 4 to 75 of 255),
// as unit luminance (Rec. 709) for the shader to give the brightness it always had. (The first form took a pond's hue
// at 3 m without the division, so its (1 - T) was counted twice.)
function waterDeepHues(words, biome) {
  const opt = new Uint8Array(words.buffer, words.byteOffset + 4194304 * 4, 256 * 256 * 4);
  const xc = 255, sum = [0, 0, 0];
  for (let r = 8; r < 16; r++) {
    const b0 = ((biome * 32 + 16 + r) * 256) * 4;
    for (let x = xc - 6; x <= xc; x++) {
      const i = ((biome * 32 + r) * 256 + x) * 4, j = ((biome * 32 + 16 + r) * 256 + x) * 4;
      for (let k = 0; k < 3; k++) {
        const t = opt[b0 + k] > 0 ? Math.min(opt[j + k] / opt[b0 + k], 1) : 0;
        sum[k] += opt[i + k] / Math.max(1 - t * t, 0.05);
      }
    }
  }
  const lum = 0.2126 * sum[0] + 0.7152 * sum[1] + 0.0722 * sum[2];
  const hue = lum > 0 ? sum.map(v => v / lum) : null;
  return hue ? { pond: hue, lake: hue } : null;
}
async function loadWaterPack(biomeId) {
  const v1 = () => waterPackRead('./assets/aaa/waterpack_v1.bin.gz');
  const p = typeof location !== 'undefined' && new URLSearchParams(location.search).get('waterpack') === '1' ? await v1()
    : (await waterPackRead('./assets/aaa/waterpack_v2.bin.gz')) || await v1();
  // (the optics table's biome: -1 where the place is none of the four, and the water keeps its own colours)
  const biome = p && p.ver === 2 ? (WP2_BIOMES[biomeId] ?? -1) : -1;
  return p && { ...p, biome, deep: biome >= 0 ? waterDeepHues(p.words, biome) : null };
}

function makeBuf(device, label, data) {
  const bytes = Math.max(16, data.byteLength);
  const b = device.createBuffer({ label, size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(b, 0, data);
  return b;
}

async function parseWorldArtPack(device, buf) {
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
  const artAlbTex = device.createTexture({
    label: 'aaa worldart albedo+rough 2d-array',
    size: [aN, aN, LAYERS],
    mipLevelCount: aMips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const artNrmTex = device.createTexture({
    label: 'aaa worldart normal+ao+h 2d-array',
    size: [aN, aN, LAYERS],
    mipLevelCount: aMips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  if (hasArt) {
    for (let t = 0; t < LAYERS; t++) {
      const [alb0, nrm0, aux0] = layers[Math.min(t, layers.length - 1)];
      const n0 = aN * aN * 4;
      let curA = new Uint8ClampedArray(n0), curN = new Uint8ClampedArray(n0);
      for (let i = 0; i < n0; i += 4) {
        curA[i] = alb0[i]; curA[i + 1] = alb0[i + 1]; curA[i + 2] = alb0[i + 2]; curA[i + 3] = aux0[i + 1];
        curN[i] = nrm0[i]; curN[i + 1] = nrm0[i + 1]; curN[i + 2] = nrm0[i + 2]; curN[i + 3] = aux0[i];
      }
      let sz = aN;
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
async function parseFoliagePack(device, buf) {
  let LAYERS = 8, folVer = 0;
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
          jobs.push(Promise.all([decodeWebpRGBA(bA, dstN), decodeWebpRGBA(bB, dstN), decodeWebpRGBA(bC, dstN)]));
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
          let lo = 1.0, hi = 2.25;
          for (let it = 0; it < 6; it++) {
            const mid = 0.5 * (lo + hi);
            let pass = 0;
            for (let i = 3; i < cnt * 4; i += 4) if (curA[i] * mid >= CUT) pass++;
            if (pass / cnt < targetCov) lo = mid; else hi = mid;
          }
          const mult = 0.5 * (lo + hi);
          upA = new Uint8ClampedArray(curA);
          for (let i = 3; i < cnt * 4; i += 4) upA[i] = Math.min(255, Math.round(curA[i] * mult));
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
            // Alpha-weighted RGB/Normal average so transparent pixels never bleed dark or white!
            const w00 = curA[i00 + 3] + 1, w10 = curA[i10 + 3] + 1, w01 = curA[i01 + 3] + 1, w11 = curA[i11 + 3] + 1;
            const ws = w00 + w10 + w01 + w11;
            for (let c = 0; c < 3; c++) {
              nxtA[d + c] = Math.round((curA[i00 + c] * w00 + curA[i10 + c] * w10 + curA[i01 + c] * w01 + curA[i11 + c] * w11) / ws);
              nxtN[d + c] = Math.round((curN[i00 + c] * w00 + curN[i10 + c] * w10 + curN[i01 + c] * w01 + curN[i11 + c] * w11) / ws);
            }
            nxtA[d + 3] = (curA[i00 + 3] + curA[i10 + 3] + curA[i01 + 3] + curA[i11 + 3] + 2) >> 2;
            nxtN[d + 3] = Math.round((curN[i00 + 3] * w00 + curN[i10 + 3] * w10 + curN[i01 + 3] * w01 + curN[i11 + 3] * w11) / ws);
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
  return { hasFoliage, folVer: hasFoliage ? folVer : 0, folN: fN, folAlbTex, folNrmTex };
}

// 6-Species Megascans Tree Bark PBR Pack (forest_bark_v1.bin, BMBK v1):
//   0: Silver Birch white lenticels | 1: Redwood/Douglas/Ponderosa cinnamon furrows | 2: Oak/Spruce dark craggy
//   3: Coconut/Date Palm rings      | 4: Pale smooth Rainforest Kapok               | 5: Mossy dark Mahogany
async function parseBarkPack(device, buf, fallbackAlb, fallbackNrm) {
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
  const barkAlbTex = device.createTexture({
    label: 'aaa forest bark albedo+rough 2d-array',
    size: [dstN, dstN, LAYERS],
    mipLevelCount: mips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const barkNrmTex = device.createTexture({
    label: 'aaa forest bark normal+ao+h 2d-array',
    size: [dstN, dstN, LAYERS],
    mipLevelCount: mips,
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  for (let t = 0; t < LAYERS; t++) {
    const [alb0, nrm0, aux0] = layers[Math.min(t, layers.length - 1)];
    const n0 = dstN * dstN * 4;
    let curA = new Uint8ClampedArray(n0), curN = new Uint8ClampedArray(n0);
    for (let i = 0; i < n0; i += 4) {
      curA[i] = alb0[i]; curA[i + 1] = alb0[i + 1]; curA[i + 2] = alb0[i + 2]; curA[i + 3] = aux0[i + 1];
      curN[i] = nrm0[i]; curN[i + 1] = nrm0[i + 1]; curN[i + 2] = nrm0[i + 2]; curN[i + 3] = aux0[i];
    }
    let sz = dstN;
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
  barkAlbTex.view = barkAlbTex.createView({ dimension: '2d-array' });
  barkNrmTex.view = barkNrmTex.createView({ dimension: '2d-array' });
  return { hasBark: true, barkN: dstN, barkAlbTex, barkNrmTex, own: true };
}

// 12-Species 8x8 Hemispherical Octahedral 3D Tree Impostors (tree_impostors_v1.bin, BMIM v1):
//   12 layers x 3 opaque WebP/PNG streams: alb (RGB), nrm (local-space XYZ), msk (R=Cutout Alpha, G=Canopy AO).
//   Capped at 4 mip levels so mipmaps NEVER bleed across neighboring 8x8 octahedral view cells!
async function parseImpostorPack(device, buf) {
  const LAYERS = 12;
  let dstN = 1, mips = 1, layers = null;
  if (buf && buf.byteLength >= 64 && typeof createImageBitmap === 'function') {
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
          jobs.push(Promise.all([decodeWebpRGBA(bA, dstN), decodeWebpRGBA(bB, dstN), decodeWebpRGBA(bC, dstN)]));
        }
        if (ok) layers = await Promise.all(jobs);
      }
    }
  }
  const hasImpostors = !!layers;
  const iN = hasImpostors ? dstN : 1;
  const iMips = hasImpostors ? mips : 1;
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
          let lo = 1.0, hi = 2.0;
          for (let it = 0; it < 5; it++) {
            const mid = 0.5 * (lo + hi);
            let pass = 0;
            for (let i = 3; i < cnt * 4; i += 4) if (curA[i] * mid >= CUT) pass++;
            if (pass / cnt < targetCov) lo = mid; else hi = mid;
          }
          const mult = 0.5 * (lo + hi);
          upA = new Uint8ClampedArray(curA);
          for (let i = 3; i < cnt * 4; i += 4) upA[i] = Math.min(255, Math.round(curA[i] * mult));
        }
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
            const ws = w00 + w10 + w01 + w11;
            for (let c = 0; c < 3; c++) {
              nxtA[d + c] = Math.round((curA[i00 + c] * w00 + curA[i10 + c] * w10 + curA[i01 + c] * w01 + curA[i11 + c] * w11) / ws);
              nxtN[d + c] = Math.round((curN[i00 + c] * w00 + curN[i10 + c] * w10 + curN[i01 + c] * w01 + curN[i11 + c] * w11) / ws);
            }
            nxtA[d + 3] = (curA[i00 + 3] + curA[i10 + 3] + curA[i01 + 3] + curA[i11 + 3] + 2) >> 2;
            nxtN[d + 3] = Math.round((curN[i00 + 3] * w00 + curN[i10 + 3] * w10 + curN[i01 + 3] * w01 + curN[i11 + 3] * w11) / ws);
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
  return { hasImpostors, impN: iN, impAlbTex, impNrmTex };
}

// 4x Real 3D CUDA Navier-Stokes Volumetric Fluid Flipbooks (fluidfx_v1.bin, BMFX v1):
//   4 layers x 8x8 (64 frames): 0:Blackbody Fire | 1:6-pt Smoke | 2:6-pt Swirling Dust | 3:6-pt Splash/Steam
//   Capped at 3 mip levels so neighboring 8x8 flipbook cells NEVER bleed!
async function parseFluidFxPack(device, buf) {
  const LAYERS = 4;
  let dstN = 1, mips = 1, layers = null;
  if (buf && buf.byteLength >= 64 && typeof createImageBitmap === 'function') {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    if (dv.getUint32(0, true) === MAGIC_FX && dv.getUint32(4, true) === 1) {
      const srcN = dv.getUint32(12, true), count = dv.getUint32(16, true);
      if (count >= 1 && count <= LAYERS && srcN >= 128 && buf.byteLength >= 64 + count * 8) {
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
            if (t === 0) {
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
  return { hasFluidFx, fxN: fN, fluidFxTex };
}

export async function loadAAAPacks(device, biomeId, usePbrTex = true) {
  const off = aaaDisabled();
  const validBiome = biomeId === 'desert' || biomeId === 'prairie' || biomeId === 'snow' || biomeId === 'jungle';
  const fetchFirst = async (a, b) => (await fetchBin(a, false)) || (await fetchBin(b, false));
  const [wpBuf, pbBuf, waBuf, fgBuf, bkBuf, imBuf, wt, fxBuf] = off ? [null, null, null, null, null, null, null, null] : await Promise.all([
    validBiome ? fetchBin(`./assets/aaa/worldpack_${biomeId}.bin.gz`, true) : Promise.resolve(null),
    fetchBin(groundPackUrl(), false),
    fetchBin('./assets/aaa/worldart_v1.bin', false),
    fetchFirst('./assets/aaa/forest_foliage_v3.bin', './assets/aaa/foliage_v2.bin'),
    fetchBin('./assets/aaa/forest_bark_v1.bin', false),
    fetchBin('./assets/aaa/tree_impostors_v1.bin', false),
    loadWaterPack(biomeId),
    fetchBin('./assets/aaa/fluidfx_v1.bin', false),
  ]);
  const wp = parseWorldPack(wpBuf);
  const [pb, wa, fg, im, fx] = await Promise.all([
    parsePbrPackV2(device, pbBuf, device.limits?.maxStorageBufferBindingSize, usePbrTex, biomeId),
    parseWorldArtPack(device, waBuf),
    parseFoliagePack(device, fgBuf),
    parseImpostorPack(device, imBuf),
    parseFluidFxPack(device, fxBuf),
  ]);
  const bk = await parseBarkPack(device, bkBuf, wa.artAlbTex, wa.artNrmTex);

  // Neutral fallback buffers (1 element; shaders check arrayLength(buf) to enable seamlessly!)
  const giBuf = makeBuf(device, 'aaa far GI + bent normals', wp ? wp.giInterleaved : new Uint32Array([0xff000000, 0x80ff8080]));
  const windBuf = makeBuf(device, 'aaa 3d cfd wind', wp ? new Uint32Array(wp.windRaw.buffer, wp.windRaw.byteOffset, wp.windRaw.byteLength >> 2) : new Uint32Array([0x00808080]));
  const pbrBuf = makeBuf(device, 'aaa ai pbr terrain atlas', pb.data ? pb.data : new Uint32Array([0xc0808080, 0xff808080]));
  const waterBuf = makeBuf(device, wt && wt.ver === 2 ? 'aaa water v2: waves, caustics, optics' : 'aaa fft water + caustics', wt ? wt.words : new Uint32Array([0x80008080]));

  const lN = wp ? wp.lutN : 1;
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

  const hasGI = !!wp, hasWind = !!wp, hasLut = !!wp, hasPbr = pb.hasPbr, hasArt = wa.hasArt, hasFoliage = fg.hasFoliage, hasBark = bk.hasBark, hasImpostors = im.hasImpostors, hasWater = !!wt, hasFluidFx = fx.hasFluidFx;
  const activeCount = (hasGI ? 1 : 0) + (hasPbr ? 1 : 0) + (hasArt ? 1 : 0) + (hasFoliage ? 1 : 0) + (hasBark ? 1 : 0) + (hasImpostors ? 1 : 0) + (hasWater ? 1 : 0) + (hasFluidFx ? 1 : 0);

  return {
    giBuf, windBuf, pbrBuf, waterBuf, lutTex,
    pbrAlbTex: pb.pbrAlbTex, pbrNrmTex: pb.pbrNrmTex,
    artAlbTex: wa.artAlbTex, artNrmTex: wa.artNrmTex,
    folAlbTex: fg.folAlbTex, folNrmTex: fg.folNrmTex,
    barkAlbTex: bk.barkAlbTex, barkNrmTex: bk.barkNrmTex,
    impAlbTex: im.impAlbTex, impNrmTex: im.impNrmTex,
    fluidFxTex: fx.fluidFxTex,
    hasGI, hasWind, hasLut, hasPbr, pbrVer: pb.pbrVer,
    // which ground file is on the GPU, for reports: 'pbrpack_v4.bin, 9 layers, 9594340 bytes' | 'pbrpack_v3.bin, 8 layers,
    // 6302358 bytes' | 'none' (the bytes tell two builds of one name apart)
    groundPack: hasPbr ? `${groundPackUrl().split('/').pop()}, ${pb.layers} layers, ${pb.bytes} bytes` : 'none',
    hasArt, hasFoliage, folVer: fg.folVer, hasBark, hasImpostors, hasWater, waterVer: wt ? wt.ver : 0, hasFluidFx, activeCount,
    // the water pack as the ground's shader is made for it (painted.js terrainPainted), and for reports
    water: wt ? { ver: wt.ver, maxSlope: wt.maxSlope, maxHeight: wt.maxHeight, frameCorr: wt.frameCorr, caustCorr: wt.caustCorr, biome: wt.biome, deep: wt.deep } : null,
    waterPack: wt ? `v${wt.ver}, ${wt.bytes} bytes` : 'none',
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
      pb.pbrAlbTex.destroy(); pb.pbrNrmTex.destroy();
      wa.artAlbTex.destroy(); wa.artNrmTex.destroy();
      fg.folAlbTex.destroy(); fg.folNrmTex.destroy();
      if (bk.own) { bk.barkAlbTex.destroy(); bk.barkNrmTex.destroy(); }
      im.impAlbTex.destroy(); im.impNrmTex.destroy();
      fx.fluidFxTex.destroy();
    },
  };
}
