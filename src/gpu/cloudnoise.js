// The small noise pictures the clouds are made of, made on the graphics chip while loading (a few milliseconds):
//   shape    3D 64^3  r: Perlin-Worley (billows), g, b, a: Worley at 2, 4, 8 times its frequency. Tiles in all three
//            directions; the clouds' big shapes are eroded from it.
//   detail   3D 32^3  r, g, b: Worley at three frequencies (the wisps and cauliflower edges); a: Perlin.
//   weather  2D 256^2 r: where clouds stand (cells of about a kilometre, bunched by a slower noise); g: what kind of
//            cloud (a slow noise: towers where it is high); b: a slower noise (fair and cloudy regions); a: a finer one.
// Every one tiles, so that sampling it with a repeating sampler has no seams. All have their smaller copies (mips),
// read far away, where a step of the march spans many of its cells.
import { L, layout, bindGroup, computePipeline } from './util.js';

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
// Worley: 1 - distance to the nearest of a point per cell (cells per side n, tiling), 0..1, high near the points.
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
// Gradient noise, tiling with period n cells, -1..1 roughly.
fn grad(c : vec3i, n : i32, seed : u32) -> vec3f { return normalize(hash3(wrap(c, n), seed + 101u) * 2.0 - 1.0 + vec3f(1e-4)); }
fn perlin(p : vec3f, n : f32, seed : u32) -> f32 {
  let q = p * n; let i = vec3i(floor(q)); let f = fract(q); let N = i32(n);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  var r = 0.0;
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
// (both spread over the whole 0..1 the texture holds: a sum of octaves keeps to the middle of it by itself)
fn nP(x : f32) -> f32 { return clamp((x - 0.37) / 0.26, 0.0, 1.0); }
fn nW(x : f32) -> f32 { return clamp((x - 0.28) / 0.40, 0.0, 1.0); }

@compute @workgroup_size(4, 4, 4) fn main3(@builtin(global_invocation_id) id : vec3u) {
  let n = vec3u(P.size.xyz);
  if (any(id >= n)) { return; }
  let p = (vec3f(id) + 0.5) / P.size.xyz;
  if (P.kind.x < 0.5) {
    // the shape: Perlin's soft hills given the billows of Worley's cells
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
  // cells (one cloud each, roughly), of two sizes, bunched by slow noise
  let c1 = worley2(p, 24.0, 5u); let c2 = worley2(p + 0.31, 48.0, 9u);
  let slow = nP(perlinFbm(p3, 3.0, 17u));
  let cells = clamp(c1 * 0.75 + c2 * 0.35 - 0.05, 0.0, 1.0);
  textureStore(out2, id.xy, vec4f(cells, nP(perlinFbm(p3 + 0.2, 4.0, 23u)), slow, nP(perlinFbm(p3 + 0.5, 16.0, 29u))));
}
`;
// A smaller copy: each cell the mean of the eight (or four) below it.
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

export async function makeCloudNoise(device) {
  const use = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC;      // (copied out by tools/tests/cloud-map.js)
  const mips = n => Math.floor(Math.log2(n)) + 1;
  const shape = device.createTexture({ label: 'cloud shape', size: [64, 64, 64], dimension: '3d', format: 'rgba8unorm', mipLevelCount: mips(64), usage: use });
  const detail = device.createTexture({ label: 'cloud detail', size: [32, 32, 32], dimension: '3d', format: 'rgba8unorm', mipLevelCount: mips(32), usage: use });
  const weather = device.createTexture({ label: 'cloud weather', size: [256, 256], format: 'rgba8unorm', mipLevelCount: mips(256), usage: use });
  // (a stand-in for whichever of the two outputs a dispatch does not write)
  const dummy3 = device.createTexture({ size: [1, 1, 1], dimension: '3d', format: 'rgba8unorm', usage: GPUTextureUsage.STORAGE_BINDING });
  const dummy2 = device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: GPUTextureUsage.STORAGE_BINDING });
  const lGen = layout(device, 'cloud noise', [L.ubo(0, 'c'), L.store(1, 'rgba8unorm', '3d'), L.store(2, 'rgba8unorm', '2d')]);
  const p3 = await computePipeline(device, 'cloud noise 3d', [lGen], GEN, 'main3');
  const p2 = await computePipeline(device, 'cloud noise 2d', [lGen], GEN, 'main2');
  const lDown = layout(device, 'cloud noise mips', [L.tex(0, 'c', 'float', '3d'), L.store(1, 'rgba8unorm', '3d')]);
  const pDown = await computePipeline(device, 'cloud noise mips', [lDown], DOWN);
  const lDown2 = layout(device, 'cloud weather mips', [L.tex(0, 'c', 'float', '2d'), L.store(1, 'rgba8unorm', '2d')]);
  const pDown2 = await computePipeline(device, 'cloud weather mips', [lDown2], DOWN2);
  const ubos = [];
  const enc = device.createCommandEncoder({ label: 'cloud noise' });
  const gen = (tex, kind, n, is3) => {
    const u = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); ubos.push(u);
    device.queue.writeBuffer(u, 0, new Float32Array([n, n, is3 ? n : 1, 0, kind, 0, 0, 0]));
    const v = tex.createView({ baseMipLevel: 0, mipLevelCount: 1 });
    const bg = bindGroup(device, 'cloud noise', lGen, [u, is3 ? v : dummy3.createView(), is3 ? dummy2.createView() : v]);
    const pass = enc.beginComputePass(); pass.setPipeline(is3 ? p3 : p2); pass.setBindGroup(0, bg);
    if (is3) pass.dispatchWorkgroups(n / 4, n / 4, n / 4); else pass.dispatchWorkgroups(n / 8, n / 8);
    pass.end();
    for (let m = 1; m < tex.mipLevelCount; m++) {
      const s = tex.createView({ baseMipLevel: m - 1, mipLevelCount: 1 }), d = tex.createView({ baseMipLevel: m, mipLevelCount: 1 });
      const dn = Math.max(1, n >> m);
      const pd = enc.beginComputePass(); pd.setPipeline(is3 ? pDown : pDown2); pd.setBindGroup(0, bindGroup(device, 'mip', is3 ? lDown : lDown2, [s, d]));
      if (is3) pd.dispatchWorkgroups(Math.ceil(dn / 4), Math.ceil(dn / 4), Math.ceil(dn / 4)); else pd.dispatchWorkgroups(Math.ceil(dn / 8), Math.ceil(dn / 8));
      pd.end();
    }
  };
  gen(shape, 0, 64, true); gen(detail, 1, 32, true); gen(weather, 2, 256, false);
  device.queue.submit([enc.finish()]);
  await device.queue.onSubmittedWorkDone();
  for (const u of ubos) u.destroy(); dummy3.destroy(); dummy2.destroy();
  shape.view = shape.createView(); detail.view = detail.createView(); weather.view = weather.createView();
  return { shape, detail, weather };
}
