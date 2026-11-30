import { FRAME, FIELD_READ, SKY } from './common.js';
import { GRID } from '../terrainlod.js';

// The ground and the water on it are one surface, drawn plainly: grey land, and each material in its own flat
// colour so the physics can be seen. Shading is from the true shape of the triangles (no normal maps yet).
export const TERRAIN = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tGround : texture_2d<f32>;   // ground height (m)
@group(1) @binding(1) var tL : texture_2d<f32>;        // sand, snow, leaves, ash (depths, m)
@group(1) @binding(2) var tW : texture_2d<f32>;        // water depth, velocity x, velocity z, ice
@group(1) @binding(3) var tS : texture_2d<f32>;        // wetness, temperature, fuel, fire
@group(1) @binding(4) var tX : texture_2d<f32>;        // char, canopy, glass, embers
@group(1) @binding(5) var sLin : sampler;
${FIELD_READ}
${SKY}

struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) water : f32,        // water depth at this vertex
}

fn surfaceAt(xz : vec2f) -> vec2f {     // x: height of the top surface, y: water depth
  let g = fieldBilinear(tGround, xz).r;
  let l = fieldBilinear(tL, xz);
  let w = fieldBilinear(tW, xz);
  let solid = g + l.x + l.y + w.a;
  return vec2f(solid + w.r, w.r);
}

@vertex fn vs(@location(0) grid : vec2f, @location(1) inst : vec4f) -> VOut {
  var xz = inst.xy + grid * inst.z;
  // slide the in-between vertices onto the coarser grid as this level reaches the end of its range
  let range = F.lod.x * exp2(inst.w);
  let d = distance(xz, F.cam.xz);
  let k = clamp((d - range * F.lod.y) / (range * (1.0 - F.lod.y)), 0.0, 1.0);
  xz -= fract(grid * 0.5) * 2.0 * inst.z * k;
  let s = surfaceAt(xz);
  var o : VOut;
  o.world = vec3f(xz.x, s.x, xz.y);
  o.water = s.y;
  o.pos = F.viewProj * vec4f(o.world, 1.0);
  return o;
}

@fragment fn fs(v : VOut) -> @location(0) vec4f {
  var n = normalize(cross(dpdx(v.world), dpdy(v.world)));
  if (n.y < 0.0) { n = -n; }
  let xz = v.world.xz;
  let uv = xz / F.map.x;
  let L = fieldBilinear(tL, xz);
  let W = fieldBilinear(tW, xz);
  let S = textureSampleLevel(tS, sLin, uv, 0.0);
  let X = textureSampleLevel(tX, sLin, uv, 0.0);

  // what is on top, from the ground up
  var c = vec3f(0.36, 0.37, 0.39);                                   // bare grey ground
  // a measuring grid on the test ground: a line every 12 m, a bolder one every 96 m
  let gw = fwidth(xz);
  let g12 = abs(fract(xz / 12.0 + 0.5) - 0.5) * 12.0 / max(gw, vec2f(1e-4));
  let g96 = abs(fract(xz / 96.0 + 0.5) - 0.5) * 96.0 / max(gw, vec2f(1e-4));
  let fade12 = clamp(1.0 - max(gw.x, gw.y) / 3.0, 0.0, 1.0);
  let fade96 = clamp(1.0 - max(gw.x, gw.y) / 24.0, 0.0, 1.0);
  c *= 1.0 - 0.16 * fade12 * (1.0 - clamp(min(g12.x, g12.y), 0.0, 1.0)) - 0.22 * fade96 * (1.0 - clamp(min(g96.x, g96.y) * 0.6, 0.0, 1.0));
  c = mix(c, vec3f(0.42, 0.43, 0.30), clamp(S.z, 0.0, 1.0) * 0.8);   // dry grass and other fuel
  c = mix(c, vec3f(0.07, 0.065, 0.06), clamp(X.x, 0.0, 1.0));        // char
  c = mix(c, vec3f(0.80, 0.66, 0.42), smoothstep(0.0, 0.25, L.x));   // sand
  c = mix(c, vec3f(0.35, 0.62, 0.58), clamp(X.z, 0.0, 1.0) * smoothstep(0.0, 0.1, L.x));   // glass
  c = mix(c, vec3f(0.62, 0.30, 0.10), smoothstep(0.0, 0.04, L.z));   // fallen leaves
  c = mix(c, vec3f(0.30, 0.29, 0.28), smoothstep(0.0, 0.03, L.w));   // ash
  c = mix(c, vec3f(0.93, 0.95, 0.98), smoothstep(0.0, 0.12, L.y));   // snow
  c *= 1.0 - 0.45 * clamp(S.x, 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.1, L.y));   // wet is darker
  c = mix(c, vec3f(0.72, 0.86, 0.94), smoothstep(0.0, 0.08, W.a));   // ice

  let sun = max(dot(n, F.sunDir.xyz), 0.0);
  let sky = 0.5 + 0.5 * n.y;
  var col = c * (F.sunColor.rgb * sun * F.sunColor.a + mix(vec3f(0.30, 0.27, 0.24), F.skyTop.rgb * 1.1, sky) * 0.5);

  // water: deeper is bluer and darker; the sky shows on it at a glancing angle
  let view = normalize(F.cam.xyz - v.world);
  if (W.r > 0.002) {
    let depth = W.r;
    let through = exp(-depth * vec3f(0.9, 0.35, 0.22));
    var wc = col * through + vec3f(0.02, 0.10, 0.14) * (1.0 - through.b) * (0.4 + 0.6 * sun);
    let fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, view), 0.0), 5.0);
    let refl = skyColor(reflect(-view, n));
    wc = mix(wc, refl, fres);
    let speed = length(W.yz);
    wc += vec3f(0.9) * smoothstep(1.5, 5.0, speed) * 0.35;           // fast water shows white
    col = mix(col, wc, smoothstep(0.002, 0.03, depth));
  }
  // fire glows
  col += vec3f(4.0, 1.3, 0.25) * clamp(S.w, 0.0, 2.0);
  col += vec3f(1.2, 0.25, 0.05) * smoothstep(250.0, 900.0, S.y) * 0.6;   // hot ground

  // air in between
  let dist = distance(F.cam.xyz, v.world);
  let fogAmt = 1.0 - exp(-dist * F.fog.a);
  col = mix(col, skyColor(-view) * 0.9 + F.fog.rgb * 0.1, fogAmt);
  return vec4f(col, 1.0);
}
`;

export const SKY_PASS = /* wgsl */`
${FRAME}
${SKY}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);          // depth 0 = the far end (reversed depth)
}
@fragment fn fs(v : SOut) -> @location(0) vec4f {
  let a = F.invViewProj * vec4f(v.ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(v.ndc, 0.25, 1.0);
  let dir = normalize(b.xyz / b.w - a.xyz / a.w);
  return vec4f(skyColor(dir), 1.0);
}
`;
export { GRID };
