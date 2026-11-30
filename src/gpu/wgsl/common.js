// WGSL shared by the drawing shaders.
export const FRAME_FLOATS = 108;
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
  wind : vec4f,         // the prevailing wind: direction x, z; speed (m/s); gustiness
  air : vec4f,          // dust around the eye 0..1 (a storm); height over which the haze thins (m); height where it is thickest; how far small plants are drawn (1 = full)
  skyMid : vec4f,       // the sky a little above the horizon (between skyHorizon and skyTop)
  devils : array<vec4f, 2>,   // dust devils: x, z, height of the ground there, strength 0..1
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

// Sky colour for a view direction: a soft gradient and a big soft sun. Shared by the sky, the water and the air.
export const SKY = /* wgsl */`
fn skyBase(dir : vec3f) -> vec3f {       // without the sun's disc (for reflections and for air in front of things)
  let up = clamp(dir.y, -0.2, 1.0);
  // three colours, so that a warm horizon under a blue sky passes through light, not through grey
  let u0 = max(up, 0.0);
  var c = mix(mix(F.skyHorizon.rgb, F.skyMid.rgb, 1.0 - exp(-u0 * 9.0)), F.skyTop.rgb, 1.0 - exp(-u0 * 2.6));
  c = mix(c, F.fog.rgb, smoothstep(0.06, -0.04, up));
  let s = max(dot(dir, F.sunDir.xyz), 0.0);
  // a big soft sun: a wide warm glow low in the sky, a nearer bright one
  c += F.sunColor.rgb * (pow(s, 3.0) * 0.10 * (1.0 - smoothstep(0.0, 0.6, up)) + pow(s, 12.0) * 0.16 + pow(s, 70.0) * 0.5);
  return c;
}
fn skyColor(dir : vec3f) -> vec3f {
  let s = max(dot(dir, F.sunDir.xyz), 0.0);
  return skyBase(dir) + F.sunColor.rgb * smoothstep(0.9990, 0.9996, s) * 30.0;
}
// The air between the eye and a point: thickest low down, thinning with height, glowing toward the sun.
// In a sandstorm (F.air.x) it closes in and takes the colour of the dust.
fn airBetween(col : vec3f, world : vec3f, view : vec3f, dist : f32) -> vec3f {
  let H = max(F.air.y, 1.0);
  let k = (world.y - F.cam.y) / H;
  var f = 1.0 - k * 0.5;
  if (abs(k) > 0.01) { f = (1.0 - exp(-k)) / k; }
  let tau = F.fog.a * dist * exp(-max(F.cam.y - F.air.z, -H) / H) * f * (1.0 + 14.0 * F.air.x);
  let amt = 1.0 - exp(-tau);
  let dust = (F.sunColor.rgb * F.sunColor.a * 0.5 + F.skyHorizon.rgb * 0.5) * vec3f(0.80, 0.60, 0.40);
  let airC = mix(skyBase(-view) * 0.92 + F.fog.rgb * 0.08, dust, F.air.x);
  return mix(col, airC, amt);
}
`;
