// Unified loader for offline Colab-baked AAA studio asset packs (tools/colab/bake_all_aaa.ipynb):
//   - worldpack_<biome>.bin.gz (BMWP v2): 1024^2 4-bounce World GI + Sky AO + 384-ray Bent Normals + Cavity,
//                                         512x512x4 3D Navier-Stokes Terrain CFD Wind, and 32^3 Biome Cinema 3D LUT
//   - pbrpack_v1.bin.gz        (BMPB v1): 4 x 512^2 Physically Simulated Terrain PBR Materials (Desert, Prairie, Snow, Jungle)
//   - waterpack_v1.bin.gz      (BMWT v1): 128x128x32 Seamless JONSWAP FFT Spectral Water Waves + Photon-Mapped Caustics
// All large terrain/water/wind packs bind as compact read-only storage buffers (0 extra sampled texture slots!),
// keeping painted.js strictly inside the 16-texture mobile budget for locked 30 fps on Samsung Galaxy S23 Ultra.
// Pass ?aaa=0 in the URL to disable all AAA packs for instant A/B comparison.

const MAGIC_WP = 0x50574D42; // 'BMWP'
const MAGIC_PB = 0x42504D42; // 'BMPB'
const MAGIC_WT = 0x54574D42; // 'BMWT'

const _cache = new Map();

function aaaDisabled() {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('aaa') === '0';
}

function undeltaRGBA(a) {
  for (let i = 4, n = a.length; i < n; i++) a[i] = (a[i] + a[i - 4]) & 255;
  return a;
}

async function fetchGz(url) {
  if (typeof fetch !== 'function') return null;
  if (_cache.has(url)) return _cache.get(url);
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    let buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
      if (typeof DecompressionStream !== 'function') return null;
      const ds = new DecompressionStream('gzip');
      buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer());
    }
    _cache.set(url, buf);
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
  // Interleave GI+AO and BentNormal+Cavity into vec2u (8 bytes/cell) for single cache-line GPU fetch!
  const giU32 = new Uint32Array(giRaw.buffer, giRaw.byteOffset, giN * giN);
  const bnU32 = new Uint32Array(bnRaw.buffer, bnRaw.byteOffset, giN * giN);
  const giInterleaved = new Uint32Array(giN * giN * 2);
  for (let i = 0, n = giN * giN; i < n; i++) {
    giInterleaved[i * 2] = giU32[i];
    giInterleaved[i * 2 + 1] = bnU32[i];
  }
  return { giN, windN, windLayers, lutN, worldSize, giGain, windMax, upMax, giInterleaved, windRaw, lutRaw };
}

function parsePbrPack(buf) {
  if (!buf || buf.byteLength < 64) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== MAGIC_PB || dv.getUint32(4, true) !== 1) return null;
  const flags = dv.getUint32(8, true);
  const pbrN = dv.getUint32(12, true), count = dv.getUint32(16, true);
  const bytes = count * pbrN * pbrN * 4;
  if (buf.byteLength < 64 + bytes) return null;
  const data = new Uint8Array(buf.subarray(64, 64 + bytes));
  if (flags & 1) undeltaRGBA(data);
  return { pbrN, count, data };
}

function parseWaterPack(buf) {
  if (!buf || buf.byteLength < 64) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== MAGIC_WT || dv.getUint32(4, true) !== 1) return null;
  const flags = dv.getUint32(8, true);
  const w = dv.getUint32(12, true), h = dv.getUint32(16, true), frames = dv.getUint32(20, true);
  const period = dv.getFloat32(36, true) || 8.0;
  const bytes = frames * w * h * 4;
  if (buf.byteLength < 64 + bytes) return null;
  const data = new Uint8Array(buf.subarray(64, 64 + bytes));
  if (flags & 1) undeltaRGBA(data);
  return { w, h, frames, period, data };
}

function makeBuf(device, label, data) {
  const bytes = Math.max(16, data.byteLength);
  const b = device.createBuffer({ label, size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(b, 0, data);
  return b;
}

export async function loadAAAPacks(device, biomeId) {
  const off = aaaDisabled();
  const validBiome = biomeId === 'desert' || biomeId === 'prairie' || biomeId === 'snow' || biomeId === 'jungle';
  const [wpBuf, pbBuf, wtBuf] = off ? [null, null, null] : await Promise.all([
    validBiome ? fetchGz(`./assets/aaa/worldpack_${biomeId}.bin.gz`) : Promise.resolve(null),
    fetchGz('./assets/aaa/pbrpack_v1.bin.gz'),
    fetchGz('./assets/aaa/waterpack_v1.bin.gz'),
  ]);
  const wp = parseWorldPack(wpBuf);
  const pb = parsePbrPack(pbBuf);
  const wt = parseWaterPack(wtBuf);

  // Neutral fallback buffers (1 element; shaders check arrayLength(buf) > 16u to enable seamlessly!)
  const giBuf = makeBuf(device, 'aaa far GI + bent normals', wp ? wp.giInterleaved : new Uint32Array([0xff000000, 0x80ff8080]));
  const windBuf = makeBuf(device, 'aaa 3d cfd wind', wp ? new Uint32Array(wp.windRaw.buffer, wp.windRaw.byteOffset, wp.windRaw.byteLength >> 2) : new Uint32Array([0x00808080]));
  const pbrBuf = makeBuf(device, 'aaa terrain pbr', pb ? new Uint32Array(pb.data.buffer, pb.data.byteOffset, pb.data.byteLength >> 2) : new Uint32Array([0xff808080]));
  const waterBuf = makeBuf(device, 'aaa fft water + caustics', wt ? new Uint32Array(wt.data.buffer, wt.data.byteOffset, wt.data.byteLength >> 2) : new Uint32Array([0x80008080]));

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

  const hasGI = !!wp, hasWind = !!wp, hasLut = !!wp, hasPbr = !!pb, hasWater = !!wt;
  const activeCount = (hasGI ? 1 : 0) + (hasPbr ? 1 : 0) + (hasWater ? 1 : 0);

  return {
    giBuf, windBuf, pbrBuf, waterBuf, lutTex,
    hasGI, hasWind, hasLut, hasPbr, hasWater, activeCount,
    giN: wp ? wp.giN : 1,
    windN: wp ? wp.windN : 1,
    worldSize: wp ? wp.worldSize : 21504,
    destroy() {
      giBuf.destroy(); windBuf.destroy(); pbrBuf.destroy(); waterBuf.destroy(); lutTex.destroy();
    },
  };
}
