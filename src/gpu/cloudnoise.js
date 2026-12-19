import { stillClouds, skyfix, smoothClouds } from '../core/mobile.js';
import { depthSample, pairedDepth } from '../core/cloud-phase.js';
// The noise volumes, 3D Hero Cloud Archetype Atlas, and spectral multi-scattering LUTs the clouds are made of.
// Loads offline Colab-baked pack (site/assets/clouds/cloudpack_v4.bin.gz from bake_clouds_v4.ipynb, v4.2;
// falls back cleanly to cloudpack.bin.gz v1/v2 or instant GPU procedural generation when absent or ?cl_pack=0):
//   shape       3D 128^3       r: smooth cumulus billows; g, b, a: pre-baked smooth 3D UV-space normals
//   detail      3D 64^3        r: smooth cauliflower; g: feathery wisps; b: 256/384-ray 3D volumetric AO; a: cirrus
//   weather     2D 256^2       smooth synoptic weather & cirrus fronts
//   heroAtlas   3D 256x64x256  16 sculpted 3D hero cloud archetypes (4x4 of 64^3: 4 humilis, 4 mediocris, 4 congestus,
//                              stratobank, lenticular, 2 supercell anvils); a v3 pack's is 256x64x128 (4x2)
//   scatterLut  3D 64x64x32    (rgba16float) Chromatic R/G/B direct + low-order Mie solar & silver-lining corona + powder
//   scatterAmb  3D 64x64x16    (rgba16float) Chromatic R/G/B 64-bounce deep multi-scattering + cool sky shift + sky up
import { L, layout, bindGroup, computePipeline, toHalf } from './util.js';

export const SHAPE_GRAD_GAIN = 16.0;
export const LUT_U = 32, LUT_V = 64, LUT_W = 16, LUT_AMB_W = 8;
export const LUT_ODS_MAX = 10.0, LUT_ODK_MAX = 14.0;

let _halfTable = null;
function halfTable() {
  if (_halfTable) return _halfTable;
  const t = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) {
    const s = (i & 0x8000) ? -1 : 1, e = (i >> 10) & 31, m = i & 1023;
    t[i] = e === 0 ? s * Math.pow(2, -14) * (m / 1024) : e === 31 ? (m ? NaN : s * Infinity) : s * Math.pow(2, e - 15) * (1 + m / 1024);
  }
  return (_halfTable = t);
}
// Trilinearly resamples a packed rgba16float 3D LUT (bytes: [W][V][U][4]) to a compact L1/L2 cache-friendly size
// (e.g. 64x64x32 -> 32x64x16 = 256 KB; 64x64x16 -> 32x32x8 = 64 KB) with <0.2% error and full solar-peak sharpness.
function resampleHalf3D(srcBytes, sU, sV, sW, dU, dV, dW) {
  if (sU === dU && sV === dV && sW === dW) return srcBytes;
  const ht = halfTable();
  const src = new Uint16Array(srcBytes.buffer, srcBytes.byteOffset, srcBytes.byteLength >> 1);
  const dst = new Uint16Array(dU * dV * dW * 4);
  const clamp = (x, hi) => (x < 0 ? 0 : x > hi ? hi : x);
  const sUV = sU * sV;
  for (let z = 0; z < dW; z++) {
    const fz = ((z + 0.5) / dW) * sW - 0.5, z0 = clamp(Math.floor(fz), sW - 1), z1 = clamp(z0 + 1, sW - 1), tz = Math.max(0, Math.min(1, fz - z0)), itz = 1 - tz;
    const oz0 = z0 * sUV, oz1 = z1 * sUV;
    for (let y = 0; y < dV; y++) {
      const fy = ((y + 0.5) / dV) * sV - 0.5, y0 = clamp(Math.floor(fy), sV - 1), y1 = clamp(y0 + 1, sV - 1), ty = Math.max(0, Math.min(1, fy - y0)), ity = 1 - ty;
      const oy0 = y0 * sU, oy1 = y1 * sU;
      for (let x = 0; x < dU; x++) {
        const fx = ((x + 0.5) / dU) * sU - 0.5, x0 = clamp(Math.floor(fx), sU - 1), x1 = clamp(x0 + 1, sU - 1), tx = Math.max(0, Math.min(1, fx - x0)), itx = 1 - tx;
        const di = ((z * dV + y) * dU + x) << 2;
        const p000 = (oz0 + oy0 + x0) << 2, p100 = (oz0 + oy0 + x1) << 2;
        const p010 = (oz0 + oy1 + x0) << 2, p110 = (oz0 + oy1 + x1) << 2;
        const p001 = (oz1 + oy0 + x0) << 2, p101 = (oz1 + oy0 + x1) << 2;
        const p011 = (oz1 + oy1 + x0) << 2, p111 = (oz1 + oy1 + x1) << 2;
        for (let c = 0; c < 4; c++) {
          const c00 = ht[src[p000 + c]] * itx + ht[src[p100 + c]] * tx;
          const c10 = ht[src[p010 + c]] * itx + ht[src[p110 + c]] * tx;
          const c01 = ht[src[p001 + c]] * itx + ht[src[p101 + c]] * tx;
          const c11 = ht[src[p011 + c]] * itx + ht[src[p111 + c]] * tx;
          const v = (c00 * ity + c10 * ty) * itz + (c01 * ity + c11 * ty) * tz;
          dst[di + c] = toHalf(v);
        }
      }
    }
  }
  return new Uint8Array(dst.buffer);
}
// (one pack is deployed; the v3 file is gone from the site, so it is not asked for either: no second fetch on a miss)
const PACK_URLS = ['./assets/clouds/cloudpack_v4.bin.gz', './assets/clouds/cloudpack.bin.gz'];
const PACK_MAGIC = 0x4C434D42; // 'BMCL' little-endian

const GEN = /* wgsl */`
struct G { size : vec4f, kind : vec4f }            // size: cells per side (x, y, z); kind.x: 0 shape, 1 detail, 2 weather
@group(0) @binding(0) var<uniform> P : G;
@group(0) @binding(1) var out3 : texture_storage_3d<rgba8unorm, write>;
@group(0) @binding(2) var out2 : texture_storage_2d<rgba8unorm, write>;

fn pcg3(v0 : vec3u) -> vec3u {
  var v = v0 * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> vec3u(16u);
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
fn hash3(c : vec3i, seed : u32) -> vec3f { return vec3f(pcg3(vec3u(c + 4096) + vec3u(seed, seed * 7u, seed * 13u)) & vec3u(0xffffu)) / 65535.0; }
fn wrap(c : vec3i, n : i32) -> vec3i { return ((c % n) + n) % n; }
fn worley(p : vec3f, n : f32, seed : u32) -> f32 {
  let q = p * n; let id = vec3i(floor(q)); let f = fract(q);
  var md = 9.0;
  for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec3i(x, y, z);
    let d = vec3f(o) + hash3(wrap(id + o, i32(n)), seed) - f;
    md = min(md, dot(d, d));
  } } }
  return clamp(1.0 - sqrt(md), 0.0, 1.0);
}
fn worley2(p : vec2f, n : f32, seed : u32) -> f32 {
  let q = p * n; let id = vec2i(floor(q)); let f = fract(q);
  var md = 9.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec2i(x, y);
    let h = hash3(vec3i(wrap(vec3i(id + o, 0), i32(n)).xy, 0), seed).xy;
    let d = vec2f(o) + h - f;
    md = min(md, dot(d, d));
  } }
  return clamp(1.0 - sqrt(md), 0.0, 1.0);
}
fn grad(c : vec3i, n : i32, seed : u32) -> vec3f { return normalize(hash3(wrap(c, n), seed + 101u) * 2.0 - 1.0 + vec3f(1e-4)); }
fn perlin(p : vec3f, n : f32, seed : u32) -> f32 {
  let q = p * n; let i = vec3i(floor(q)); let f = fract(q); let N = i32(n);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = mix(mix(mix(dot(grad(i, N, seed), f), dot(grad(i + vec3i(1, 0, 0), N, seed), f - vec3f(1.0, 0.0, 0.0)), u.x),
                  mix(dot(grad(i + vec3i(0, 1, 0), N, seed), f - vec3f(0.0, 1.0, 0.0)), dot(grad(i + vec3i(1, 1, 0), N, seed), f - vec3f(1.0, 1.0, 0.0)), u.x), u.y),
              mix(mix(dot(grad(i + vec3i(0, 0, 1), N, seed), f - vec3f(0.0, 0.0, 1.0)), dot(grad(i + vec3i(1, 0, 1), N, seed), f - vec3f(1.0, 0.0, 1.0)), u.x),
                  mix(dot(grad(i + vec3i(0, 1, 1), N, seed), f - vec3f(0.0, 1.0, 1.0)), dot(grad(i + vec3i(1, 1, 1), N, seed), f - vec3f(1.0, 1.0, 1.0)), u.x), u.y), u.z);
  return a;
}
fn perlinFbm(p : vec3f, n : f32, seed : u32) -> f32 {
  var s = 0.0; var amp = 0.5; var f = n;
  for (var k = 0u; k < 4u; k++) { s += perlin(p, f, seed + k) * amp; amp *= 0.5; f *= 2.0; }
  return s * 0.5 + 0.5;
}
fn worleyFbm(p : vec3f, n : f32, seed : u32) -> f32 {
  return worley(p, n, seed) * 0.625 + worley(p, n * 2.0, seed + 1u) * 0.25 + worley(p, n * 4.0, seed + 2u) * 0.125;
}
fn nP(x : f32) -> f32 { return clamp((x - 0.37) / 0.26, 0.0, 1.0); }
fn nW(x : f32) -> f32 { return clamp((x - 0.28) / 0.40, 0.0, 1.0); }

@compute @workgroup_size(4, 4, 4) fn main3(@builtin(global_invocation_id) id : vec3u) {
  let n = vec3u(P.size.xyz);
  if (any(id >= n)) { return; }
  let p = (vec3f(id) + 0.5) / P.size.xyz;
  if (P.kind.x < 0.5) {
    let w = nW(worleyFbm(p, 4.0, 11u));
    let pf = nP(perlinFbm(p, 4.0, 3u));
    let pw = clamp(pf * 0.5 + w * 0.7 - 0.1, 0.0, 1.0);
    textureStore(out3, id, vec4f(pw, nW(worleyFbm(p, 8.0, 21u)), nW(worleyFbm(p, 16.0, 31u)), nW(worleyFbm(p, 32.0, 41u))));
  } else {
    textureStore(out3, id, vec4f(nW(worleyFbm(p, 4.0, 51u)), nW(worleyFbm(p, 8.0, 61u)), nW(worleyFbm(p, 16.0, 71u)), nP(perlinFbm(p, 4.0, 81u))));
  }
}
@compute @workgroup_size(8, 8) fn main2(@builtin(global_invocation_id) id : vec3u) {
  let n = vec2u(P.size.xy);
  if (any(id.xy >= n)) { return; }
  let p = (vec2f(id.xy) + 0.5) / P.size.xy;
  let p3 = vec3f(p, 0.37);
  let c1 = worley2(p, 24.0, 5u); let c2 = worley2(p + 0.31, 48.0, 9u);
  let slow = nP(perlinFbm(p3, 3.0, 17u));
  let cells = clamp(c1 * 0.75 + c2 * 0.35 - 0.05, 0.0, 1.0);
  textureStore(out2, id.xy, vec4f(cells, nP(perlinFbm(p3 + 0.2, 4.0, 23u)), slow, nP(perlinFbm(p3 + 0.5, 16.0, 29u))));
}
`;

const SHAPE_GRAD = /* wgsl */`
@group(0) @binding(0) var src : texture_3d<f32>;
@group(0) @binding(1) var dst : texture_storage_3d<rgba8unorm, write>;
fn rd(c : vec3i, n : i32) -> f32 {
  let w = ((c % n) + n) % n;
  return textureLoad(src, vec3u(w), 0).r;
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id : vec3u) {
  let dim = textureDimensions(dst);
  if (any(id >= dim)) { return; }
  let n = i32(dim.x); let nf = f32(n); let c = vec3i(id);
  let v0 = rd(c, n);
  let gx = 0.5 * (rd(c + vec3i(1, 0, 0), n) - rd(c - vec3i(1, 0, 0), n)) * nf;
  let gy = 0.5 * (rd(c + vec3i(0, 1, 0), n) - rd(c - vec3i(0, 1, 0), n)) * nf;
  let gz = 0.5 * (rd(c + vec3i(0, 0, 1), n) - rd(c - vec3i(0, 0, 1), n)) * nf;
  let g = clamp(vec3f(0.5) + 0.5 * vec3f(gx, gy, gz) / ${SHAPE_GRAD_GAIN.toFixed(1)}, vec3f(0.0), vec3f(1.0));
  textureStore(dst, id, vec4f(v0, g.x, g.y, g.z));
}
`;

// Unified chromatic fallback LUTs (tLut direct RGB + powder A, tLutAmb deep RGB + sky up A)
const FALLBACK_LUTS = /* wgsl */`
@group(0) @binding(0) var dstDir : texture_storage_3d<rgba16float, write>;
@group(0) @binding(1) var dstAmb : texture_storage_3d<rgba16float, write>;
fn hg4(c : f32, g : f32) -> f32 { let g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }
fn sunPhase(c : f32, k : f32) -> f32 { return mix(hg4(c, -0.15 * k), hg4(c, 0.80 * k), 0.55); }
@compute @workgroup_size(4, 4, 4) fn mainDir(@builtin(global_invocation_id) id : vec3u) {
  let dim = textureDimensions(dstDir);
  if (any(id >= dim)) { return; }
  let u = (f32(id.x) + 0.5) / f32(dim.x); let v = (f32(id.y) + 0.5) / f32(dim.y);
  let odS = ${LUT_ODS_MAX.toFixed(1)} * u * u;
  let cosT = 1.0 - 2.0 * (1.0 - v) * (1.0 - v);
  let e4 = exp(-odS * 0.25); let e2 = e4 * e4;
  let sunS = e2 * e2 * sunPhase(cosT, 1.0) + 0.4 * e2 * sunPhase(cosT, 0.6);
  let pw = clamp(1.0 - exp(-odS * 2.2), 0.18, 1.0);
  textureStore(dstDir, id, vec4f(sunS, sunS, sunS, pw));
}
@compute @workgroup_size(4, 4, 4) fn mainAmb(@builtin(global_invocation_id) id : vec3u) {
  let dim = textureDimensions(dstAmb);
  if (any(id >= dim)) { return; }
  let u = (f32(id.x) + 0.5) / f32(dim.x); let v = (f32(id.y) + 0.5) / f32(dim.y); let w = (f32(id.z) + 0.5) / f32(dim.z);
  let odS = ${LUT_ODS_MAX.toFixed(1)} * u * u;
  let cosT = 1.0 - 2.0 * (1.0 - v) * (1.0 - v);
  let odK = ${LUT_ODK_MAX.toFixed(1)} * w * w;
  let up = exp(-1.6 * odK);
  let e4 = exp(-odS * 0.25);
  let sunD = 0.16 * e4 * sunPhase(cosT, 0.36) + 0.3 * exp(-odS * 0.22) * (0.3 + 0.7 * up) + 0.4 * max(up, 0.15) * exp(-odS * 0.1);
  textureStore(dstAmb, id, vec4f(sunD, sunD, sunD, up));
}
`;

// Upgrades a legacy v1/v2 single scatterLut (r=sunS, g=sunD, b=up, a=coolK) into v3 (tLut direct + tLutAmb deep) at load time!
const SPLIT_LEGACY_LUT = /* wgsl */`
@group(0) @binding(0) var src : texture_3d<f32>;
@group(0) @binding(1) var dstDir : texture_storage_3d<rgba16float, write>;
@group(0) @binding(2) var dstAmb : texture_storage_3d<rgba16float, write>;
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id : vec3u) {
  let dim = textureDimensions(src);
  if (any(id >= dim)) { return; }
  let u = (f32(id.x) + 0.5) / f32(dim.x);
  let odS = ${LUT_ODS_MAX.toFixed(1)} * u * u;
  let lt = textureLoad(src, id, 0);
  let coolK = smoothstep(0.58, 0.94, lt.a);
  let sunS = lt.r * 1.35;
  let msScale = (0.14 + 0.34 * lt.b) * exp(-odS * 0.20);
  let coolTint = mix(vec3f(1.03, 1.01, 0.97), vec3f(0.76, 0.87, 1.14), coolK * 0.72);
  let sunD = lt.g * msScale * coolTint;
  let pw = clamp(1.0 - exp(-odS * 2.2), 0.18, 1.0);
  textureStore(dstDir, id, vec4f(sunS, sunS, sunS, pw));
  textureStore(dstAmb, id, vec4f(sunD, lt.b));
}
`;

const DOWN = /* wgsl */`
@group(0) @binding(0) var src : texture_3d<f32>;
@group(0) @binding(1) var dst : texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id : vec3u) {
  if (any(id >= textureDimensions(dst))) { return; }
  var s = vec4f(0.0);
  for (var k = 0u; k < 8u; k++) { s += textureLoad(src, id * 2u + vec3u(k & 1u, (k >> 1u) & 1u, k >> 2u), 0); }
  textureStore(dst, id, s * 0.125);
}
`;
const DOWN2 = /* wgsl */`
@group(0) @binding(0) var src : texture_2d<f32>;
@group(0) @binding(1) var dst : texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  if (any(id.xy >= textureDimensions(dst))) { return; }
  var s = vec4f(0.0);
  for (var k = 0u; k < 4u; k++) { s += textureLoad(src, id.xy * 2u + vec2u(k & 1u, k >> 1u), 0); }
  textureStore(dst, id.xy, s * 0.25);
}
`;

const BLUE64 = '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';

let _cloudPackPromise = null;
export function preloadCloudPack() {
  if (!_cloudPackPromise) _cloudPackPromise = loadCloudPack();
  return _cloudPackPromise;
}

async function loadCloudPack() {
  if (typeof fetch !== 'function') return null;
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('cl_pack') === '0') return null;
  for (const url of PACK_URLS) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      let buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
        if (typeof DecompressionStream !== 'function') return null;
        const ds = new DecompressionStream('gzip');
        buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(ds)).arrayBuffer());
      }
      if (buf.byteLength < 64) continue;
      const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      const ver = dv.getUint32(4, true);
      if (dv.getUint32(0, true) !== PACK_MAGIC || (ver !== 1 && ver !== 2 && ver !== 3 && ver !== 4)) continue;
      const flags = dv.getUint32(8, true);
      const shapeN = dv.getUint32(12, true), detailN = dv.getUint32(16, true), weatherN = dv.getUint32(20, true);
      const lutU = dv.getUint32(24, true), lutV = dv.getUint32(28, true), lutW = dv.getUint32(32, true);
      const gradGain = ver >= 2 ? (dv.getFloat32(40, true) || SHAPE_GRAD_GAIN) : 24.0;
      const hasV3 = ver >= 3 && !!(flags & 16);
      const atlasX = hasV3 ? dv.getUint16(52, true) : 1;
      const atlasY = hasV3 ? dv.getUint16(54, true) : 1;
      const atlasZ = hasV3 ? dv.getUint16(56, true) : 1;
      const lutAmbW = hasV3 ? dv.getUint16(58, true) : lutW;

      const shapeBytes = shapeN * shapeN * shapeN * 4;
      const detailBytes = detailN * detailN * detailN * 4;
      const weatherBytes = weatherN * weatherN * 4;
      const atlasBytes = hasV3 ? atlasX * atlasY * atlasZ * 4 : 0;
      const lutBytes = lutU * lutV * lutW * 8;
      const lutAmbBytes = hasV3 ? lutU * lutV * lutAmbW * 8 : 0;
      if (buf.byteLength < 64 + shapeBytes + detailBytes + weatherBytes + atlasBytes + lutBytes + lutAmbBytes) continue;

      let off = 64;
      const shapeData = buf.subarray(off, off + shapeBytes); off += shapeBytes;
      const detailData = buf.subarray(off, off + detailBytes); off += detailBytes;
      const weatherData = buf.subarray(off, off + weatherBytes); off += weatherBytes;
      const atlasData = hasV3 ? buf.subarray(off, off + atlasBytes) : null; off += atlasBytes;
      const lutData = buf.subarray(off, off + lutBytes); off += lutBytes;
      const lutAmbData = hasV3 ? buf.subarray(off, off + lutAmbBytes) : null;
      if (flags & 8) {
        const undelta = a => { for (let i = 4, n = a.length; i < n; i++) a[i] = (a[i] + a[i - 4]) & 255; };
        undelta(shapeData); undelta(detailData); undelta(weatherData);
        if (atlasData) undelta(atlasData);
      }
      const lU = hasV3 ? Math.min(lutU, LUT_U) : lutU;
      const lV = hasV3 ? Math.min(lutV, LUT_V) : lutV;
      const lW = hasV3 ? Math.min(lutW, LUT_W) : lutW;
      const lAU = hasV3 ? Math.min(lutU, 32) : lU;
      const lAV = hasV3 ? Math.min(lutV, 32) : lV;
      const lAW = hasV3 ? Math.min(lutAmbW, LUT_AMB_W) : lutAmbW;
      const lutUpload = hasV3 ? resampleHalf3D(lutData, lutU, lutV, lutW, lU, lV, lW) : lutData;
      const ambUpload = hasV3 ? resampleHalf3D(lutAmbData, lutU, lutV, lutAmbW, lAU, lAV, lAW) : null;
      return { ver, flags, gradGain, hasV3, shapeN, detailN, weatherN, atlasX, atlasY, atlasZ, lutU, lutV, lutW, lutAmbW, shapeData, detailData, weatherData, atlasData, lutData, lutAmbData, lutUpload, ambUpload };
    } catch (e) {
      console.warn('cloud pack load skipped:', url, e?.message || e);
    }
  }
  return null;
}

export async function makeCloudNoise(device) {
  const use = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST;
  const mips = n => Math.floor(Math.log2(n)) + 1;
  const lDown = layout(device, 'cloud noise mips', [L.tex(0, 'c', 'float', '3d'), L.store(1, 'rgba8unorm', '3d')]);
  const lDown2 = layout(device, 'cloud weather mips', [L.tex(0, 'c', 'float', '2d'), L.store(1, 'rgba8unorm', '2d')]);
  const [pack, pDown, pDown2] = await Promise.all([
    preloadCloudPack(),
    computePipeline(device, 'cloud noise mips', [lDown], DOWN),
    computePipeline(device, 'cloud weather mips', [lDown2], DOWN2),
  ]);
  const sN = pack ? pack.shapeN : 64;
  const dN = pack ? pack.detailN : 32;
  const wN = pack ? pack.weatherN : 256;
  // Compact cache-hot 3D scatter LUTs on mobile: tLut 32x64x16 (256 KB, preserves full 64-step solar corona sharpness)
  // and tLutAmb 32x32x8 (64 KB, ultra-smooth deep 64-bounce scatter) -> 320 KB total instead of 1.54 MB!
  const compactV3 = !!(pack && pack.hasV3);
  const lU = compactV3 ? Math.min(pack.lutU, LUT_U) : (pack ? pack.lutU : LUT_U);
  const lV = compactV3 ? Math.min(pack.lutV, LUT_V) : (pack ? pack.lutV : LUT_V);
  const lW = compactV3 ? Math.min(pack.lutW, LUT_W) : (pack ? pack.lutW : LUT_W);
  const lAU = compactV3 ? Math.min(pack.lutU, 32) : lU;
  const lAV = compactV3 ? Math.min(pack.lutV, 32) : lV;
  const lAW = compactV3 ? Math.min(pack.lutAmbW, LUT_AMB_W) : (pack ? pack.lutAmbW : LUT_AMB_W);
  const aX = pack && pack.hasV3 ? pack.atlasX : 1;
  const aY = pack && pack.hasV3 ? pack.atlasY : 1;
  const aZ = pack && pack.hasV3 ? pack.atlasZ : 1;

  const shape = device.createTexture({ label: 'cloud shape', size: [sN, sN, sN], dimension: '3d', format: 'rgba8unorm', mipLevelCount: mips(sN), usage: use });
  const detail = device.createTexture({ label: 'cloud detail', size: [dN, dN, dN], dimension: '3d', format: 'rgba8unorm', mipLevelCount: mips(dN), usage: use });
  const weather = device.createTexture({ label: 'cloud weather', size: [wN, wN], format: 'rgba8unorm', mipLevelCount: mips(wN), usage: use });
  const heroAtlas = device.createTexture({ label: 'cloud hero atlas', size: [aX, aY, aZ], dimension: '3d', format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const scatterLut = device.createTexture({ label: 'cloud scatter lut', size: [lU, lV, lW], dimension: '3d', format: 'rgba16float',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_DST });
  const scatterAmb = device.createTexture({ label: 'cloud scatter amb lut', size: [lAU, lAV, lAW], dimension: '3d', format: 'rgba16float',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_DST });

  const enc = device.createCommandEncoder({ label: 'cloud noise' });
  const buildMips = (tex, n, is3) => {
    for (let m = 1; m < tex.mipLevelCount; m++) {
      const s = tex.createView({ baseMipLevel: m - 1, mipLevelCount: 1 }), d = tex.createView({ baseMipLevel: m, mipLevelCount: 1 });
      const dn = Math.max(1, n >> m);
      const pd = enc.beginComputePass(); pd.setPipeline(is3 ? pDown : pDown2);
      pd.setBindGroup(0, bindGroup(device, 'mip', is3 ? lDown : lDown2, [s, d]));
      if (is3) pd.dispatchWorkgroups(Math.ceil(dn / 4), Math.ceil(dn / 4), Math.ceil(dn / 4));
      else pd.dispatchWorkgroups(Math.ceil(dn / 8), Math.ceil(dn / 8));
      pd.end();
    }
  };

  const cleanup = [];
  if (pack) {
    device.queue.writeTexture({ texture: shape, mipLevel: 0 }, pack.shapeData, { bytesPerRow: sN * 4, rowsPerImage: sN }, [sN, sN, sN]);
    device.queue.writeTexture({ texture: detail, mipLevel: 0 }, pack.detailData, { bytesPerRow: dN * 4, rowsPerImage: dN }, [dN, dN, dN]);
    device.queue.writeTexture({ texture: weather, mipLevel: 0 }, pack.weatherData, { bytesPerRow: wN * 4, rowsPerImage: wN }, [wN, wN]);
    if (pack.hasV3) {
      device.queue.writeTexture({ texture: heroAtlas }, pack.atlasData, { bytesPerRow: aX * 4, rowsPerImage: aY }, [aX, aY, aZ]);
      device.queue.writeTexture({ texture: scatterLut }, pack.lutUpload, { bytesPerRow: lU * 8, rowsPerImage: lV }, [lU, lV, lW]);
      device.queue.writeTexture({ texture: scatterAmb }, pack.ambUpload, { bytesPerRow: lAU * 8, rowsPerImage: lAV }, [lAU, lAV, lAW]);
    } else {
      // Seamlessly split legacy v1/v2 single scatterLut into v3 chromatic (scatterLut, scatterAmb) at load time
      const legacy = device.createTexture({ label: 'cloud lut legacy', size: [lU, lV, lW], dimension: '3d', format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      cleanup.push(legacy);
      device.queue.writeTexture({ texture: legacy }, pack.lutData, { bytesPerRow: lU * 8, rowsPerImage: lV }, [lU, lV, lW]);
      const lSplit = layout(device, 'cloud split lut', [L.tex(0, 'c', 'float', '3d'), L.store(1, 'rgba16float', '3d'), L.store(2, 'rgba16float', '3d')]);
      const pSplit = await computePipeline(device, 'cloud split lut', [lSplit], SPLIT_LEGACY_LUT);
      const ps = enc.beginComputePass(); ps.setPipeline(pSplit);
      ps.setBindGroup(0, bindGroup(device, 'cloud split lut', lSplit, [legacy.createView(), scatterLut.createView(), scatterAmb.createView()]));
      ps.dispatchWorkgroups(Math.ceil(lU / 4), Math.ceil(lV / 4), Math.ceil(lW / 4)); ps.end();
    }
    buildMips(shape, sN, true); buildMips(detail, dN, true); buildMips(weather, wN, false);
  } else {
    const shapeRaw = device.createTexture({ label: 'cloud shape raw', size: [sN, sN, sN], dimension: '3d', format: 'rgba8unorm', usage: use });
    const dummy3 = device.createTexture({ size: [1, 1, 1], dimension: '3d', format: 'rgba8unorm', usage: GPUTextureUsage.STORAGE_BINDING });
    const dummy2 = device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.STORAGE_BINDING });
    cleanup.push(shapeRaw, dummy3, dummy2);
    const lGen = layout(device, 'cloud noise', [L.ubo(0, 'c'), L.store(1, 'rgba8unorm', '3d'), L.store(2, 'rgba8unorm', '2d')]);
    const lGrad = layout(device, 'cloud shape grad', [L.tex(0, 'c', 'float', '3d'), L.store(1, 'rgba8unorm', '3d')]);
    const lLut = layout(device, 'cloud fallback lut', [L.store(0, 'rgba16float', '3d'), L.store(1, 'rgba16float', '3d')]);
    const [p3, p2, pGrad, pLutDir, pLutAmb] = await Promise.all([
      computePipeline(device, 'cloud noise 3d', [lGen], GEN, 'main3'),
      computePipeline(device, 'cloud noise 2d', [lGen], GEN, 'main2'),
      computePipeline(device, 'cloud shape grad', [lGrad], SHAPE_GRAD),
      computePipeline(device, 'cloud fallback lut dir', [lLut], FALLBACK_LUTS, 'mainDir'),
      computePipeline(device, 'cloud fallback lut amb', [lLut], FALLBACK_LUTS, 'mainAmb'),
    ]);
    const gen = (tex, kind, n, is3) => {
      const u = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); cleanup.push(u);
      device.queue.writeBuffer(u, 0, new Float32Array([n, n, is3 ? n : 1, 0, kind, 0, 0, 0]));
      const v = tex.createView({ baseMipLevel: 0, mipLevelCount: 1 });
      const bg = bindGroup(device, 'cloud noise', lGen, [u, is3 ? v : dummy3.createView(), is3 ? dummy2.createView() : v]);
      const pass = enc.beginComputePass(); pass.setPipeline(is3 ? p3 : p2); pass.setBindGroup(0, bg);
      if (is3) pass.dispatchWorkgroups(n / 4, n / 4, n / 4); else pass.dispatchWorkgroups(n / 8, n / 8);
      pass.end();
    };
    gen(shapeRaw, 0, sN, true);
    const pg = enc.beginComputePass(); pg.setPipeline(pGrad);
    pg.setBindGroup(0, bindGroup(device, 'cloud shape grad', lGrad, [shapeRaw.createView(), shape.createView({ baseMipLevel: 0, mipLevelCount: 1 })]));
    pg.dispatchWorkgroups(sN / 4, sN / 4, sN / 4); pg.end();
    gen(detail, 1, dN, true);
    gen(weather, 2, wN, false);
    const bgLut = bindGroup(device, 'cloud fallback lut', lLut, [scatterLut.createView(), scatterAmb.createView()]);
    const pl1 = enc.beginComputePass(); pl1.setPipeline(pLutDir); pl1.setBindGroup(0, bgLut);
    pl1.dispatchWorkgroups(lU / 4, lV / 4, lW / 4); pl1.end();
    const pl2 = enc.beginComputePass(); pl2.setPipeline(pLutAmb); pl2.setBindGroup(0, bgLut);
    pl2.dispatchWorkgroups(Math.ceil(lAU / 4), Math.ceil(lAV / 4), Math.ceil(lAW / 4)); pl2.end();
    buildMips(shape, sN, true); buildMips(detail, dN, true); buildMips(weather, wN, false);
  }

  device.queue.submit([enc.finish()]);
  if (cleanup.length) {
    await device.queue.onSubmittedWorkDone();
    for (const r of cleanup) r.destroy();
  }

  shape.view = shape.createView(); detail.view = detail.createView(); weather.view = weather.createView();
  heroAtlas.view = heroAtlas.createView(); scatterLut.view = scatterLut.createView(); scatterAmb.view = scatterAmb.createView();
  const blue = device.createTexture({ label: 'cloud blue noise', size: [64, 64], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const bb = atob(BLUE64), bn = new Uint8Array(bb.length);
  for(let i=0;i<bb.length;i++) {
    const v=bb.charCodeAt(i);
    bn[i]=smoothClouds ? pairedDepth(v,i & 63,i >> 6) : stillClouds ? depthSample(v,skyfix ? .23 : .46) : v;
  }
  device.queue.writeTexture({ texture: blue }, bn, { bytesPerRow: 64 }, [64, 64]);
  blue.view = blue.createView();

  // Keep every enumerable entry a GPUTexture (engine.destroy and tests/place-change.js iterate Object.values(cloudNoise))
  const out = { shape, detail, weather, blue, scatterLut, scatterAmb, heroAtlas };
  Object.defineProperty(out, 'baked', { value: !!pack, enumerable: false });
  Object.defineProperty(out, 'packVer', { value: pack ? pack.ver : 0, enumerable: false });
  Object.defineProperty(out, 'hasAO', { value: !!(pack && (pack.flags & 4)), enumerable: false });
  Object.defineProperty(out, 'hasHero', { value: !!(pack && pack.hasV3), enumerable: false });
  return out;
}
