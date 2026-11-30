// WGSL shared by the drawing shaders.
export const FRAME_FLOATS = 88;
export const FRAME = /* wgsl */`
struct Frame {
  viewProj : mat4x4f,
  invViewProj : mat4x4f,
  cam : vec4f,          // eye xyz, time
  sunDir : vec4f,       // toward the sun
  sunColor : vec4f,     // rgb, strength
  skyTop : vec4f,
  skyHorizon : vec4f,
  fog : vec4f,          // rgb, density per metre
  map : vec4f,          // size m, cell m, cells per side, sea level
  viewport : vec4f,     // w, h, 1/w, 1/h of the picture being drawn
  lod : vec4f,          // range of finest level, morph start fraction, -, -
  player : vec4f,       // xyz, facing
  misc : vec4f,         // frame number, dt, exposure, metres per pixel at one metre away
  camRight : vec4f,
  camUp : vec4f,
  fine : vec4f,         // the fine window: width in metres, centre x, centre z, -
}
@group(0) @binding(0) var<uniform> F : Frame;
`;

// Bilinear read of a field that the GPU cannot filter itself (32-bit float textures), in map metres.
export const FIELD_READ = /* wgsl */`
fn fieldBilinear(t : texture_2d<f32>, xz : vec2f) -> vec4f {
  let m = vec2i(i32(F.map.z) - 1);
  let f = xz / F.map.y - 0.5;
  let fl = floor(f);
  let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0);
  let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0);
  let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

export const FULLSCREEN_VS = /* wgsl */`
struct FsOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> FsOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return FsOut(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}
`;

// Sky colour for a view direction: a soft gradient and a big soft sun. Shared by the sky and by fog.
export const SKY = /* wgsl */`
fn skyColor(dir : vec3f) -> vec3f {
  let up = clamp(dir.y, -0.2, 1.0);
  var c = mix(F.skyHorizon.rgb, F.skyTop.rgb, pow(max(up, 0.0), 0.55));
  c = mix(c, F.fog.rgb, smoothstep(0.12, -0.05, up));
  let s = max(dot(dir, F.sunDir.xyz), 0.0);
  c += F.sunColor.rgb * (pow(s, 6.0) * 0.18 + pow(s, 48.0) * 0.5 + smoothstep(0.9993, 0.9997, s) * 30.0);
  return c;
}
`;
