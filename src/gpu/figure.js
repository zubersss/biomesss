// A stand-in figure for the player until the owner's own model arrives: a few capsules and a sphere, with a
// walking swing done in the vertex shader. Vertex: position (3), normal (3), part (1).
//   part 0 body, 1 head, 2 left leg, 3 right leg, 4 left arm, 5 right arm
import { FRAME, SKY } from './wgsl/common.js';

function capsule(out, idx, x, y0, y1, z, r0, r1, part, seg = 10, rings = 4) {
  const base = out.length / 7;
  const ring = (y, r, ny) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = Math.sqrt(Math.max(0, 1 - ny * ny)); out.push(x + c * r, y, z + s * r, c * k, ny, s * k, part); } };
  const rows = [];
  for (let k = rings; k >= 1; k--) { const t = k / rings * Math.PI / 2; rows.push([y0 - Math.sin(t) * r0, Math.cos(t) * r0, -Math.sin(t)]); }
  rows.push([y0, r0, 0]); rows.push([y1, r1, 0]);
  for (let k = 1; k <= rings; k++) { const t = k / rings * Math.PI / 2; rows.push([y1 + Math.sin(t) * r1, Math.cos(t) * r1, Math.sin(t)]); }
  for (const [y, r, ny] of rows) ring(y, r, ny);
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = base + j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
}

export function buildFigure() {
  const v = [], idx = [];
  capsule(v, idx, 0, 0.98, 1.36, 0, 0.19, 0.23, 0);            // body
  capsule(v, idx, 0, 1.63, 1.66, 0, 0.14, 0.14, 1, 10, 4);     // head
  capsule(v, idx, -0.11, 0.10, 0.88, 0, 0.075, 0.10, 2, 8, 2); // legs
  capsule(v, idx, 0.11, 0.10, 0.88, 0, 0.075, 0.10, 3, 8, 2);
  capsule(v, idx, -0.31, 0.86, 1.38, 0, 0.055, 0.07, 4, 8, 2); // arms
  capsule(v, idx, 0.31, 0.86, 1.38, 0, 0.055, 0.07, 5, 8, 2);
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}

export const FIGURE = /* wgsl */`
${FRAME}
${SKY}
struct Fig { pos : vec4f, anim : vec4f }      // xyz + facing ; stride (m), speed (m/s), off the ground 0..1, flying 0..1
@group(1) @binding(0) var<uniform> O : Fig;
@group(1) @binding(1) var tSh : texture_2d<f32>;      // light: the top of the land's shadow, and of the shade under crowns
@group(1) @binding(2) var sLin : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) world : vec3f, @location(1) nrm : vec3f, @location(2) part : f32 }

fn rotX(p : vec3f, pivotY : f32, a : f32) -> vec3f {
  let c = cos(a); let s = sin(a); let y = p.y - pivotY;
  return vec3f(p.x, pivotY + y * c - p.z * s, y * s + p.z * c);
}
@vertex fn vs(@location(0) p : vec3f, @location(1) nrm : vec3f, @location(2) part : f32) -> VOut {
  let fly = clamp(O.anim.w, 0.0, 1.0);
  let go = clamp(O.anim.y / 3.0, 0.0, 1.0) * (1.0 - fly);
  let ph = O.anim.x * 2.4;
  let swing = sin(ph) * (0.35 + 0.45 * clamp(O.anim.y / 8.0, 0.0, 1.0)) * go + O.anim.z * 0.25 * (1.0 - fly);
  // flying: hovering upright with the arms a little out and the legs hanging loose; faster, lying out along the way
  // it goes with the arms reaching ahead and the legs trailing (anim.y is then the speed through the air)
  let spd = clamp(O.anim.y / 30.0, 0.0, 1.0) * fly;
  let drift = sin(F.cam.w * 3.1) * 0.10 * fly;
  let legA = mix(swing, drift, fly); let armA = mix(-swing * 0.8, mix(0.45, 2.75, spd) + drift * 0.5, fly);
  var q = p; var nn = nrm;
  if (part > 1.5 && part < 2.5) { q = rotX(q, 0.92, legA); nn = rotX(nn, 0.0, legA); }
  else if (part > 2.5 && part < 3.5) { q = rotX(q, 0.92, -legA * mix(1.0, 0.6, fly)); nn = rotX(nn, 0.0, -legA * mix(1.0, 0.6, fly)); }
  else if (part > 3.5 && part < 4.5) { q = rotX(q, 1.40, armA); nn = rotX(nn, 0.0, armA); }
  else if (part > 4.5) { let a = mix(swing * 0.8, armA, fly); q = rotX(q, 1.40, a); nn = rotX(nn, 0.0, a); }
  // lean into the run, bob with the steps (in flight: lie along the way it goes, about the hips)
  let lean = -0.16 * clamp(O.anim.y / 8.0, 0.0, 1.0) * (1.0 - fly) - mix(0.12, 1.35, spd) * fly;
  q = rotX(q, 0.95 * fly, lean); nn = rotX(nn, 0.0, lean);
  q.y += abs(sin(ph)) * 0.05 * go;
  let c = cos(O.pos.w); let s = sin(O.pos.w);
  let w = vec3f(c * q.x - s * q.z, q.y, s * q.x + c * q.z) + O.pos.xyz;
  var o : VOut;
  o.world = w; o.nrm = vec3f(c * nn.x - s * nn.z, nn.y, s * nn.x + c * nn.z); o.part = part;
  o.pos = F.viewProj * vec4f(w, 1.0);
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let n = normalize(v.nrm);
  var c = vec3f(0.78, 0.30, 0.16);                        // jacket
  if (v.part > 0.5 && v.part < 1.5) { c = vec3f(0.86, 0.66, 0.52); }      // head
  else if (v.part > 1.5 && v.part < 3.5) { c = vec3f(0.16, 0.19, 0.26); } // legs
  // in the land's shadow or under the palms, the sun does not reach
  let Sh = textureSampleLevel(tSh, sLin, v.world.xz / F.map.x, 0.0);
  let lit = (1.0 - smoothstep(0.0, 1.2, Sh.x - v.world.y)) * (1.0 - 0.55 * smoothstep(0.0, 2.0, Sh.w - v.world.y));
  let sun = max(dot(n, F.sunDir.xyz), 0.0) * lit;
  var col = c * (F.sunColor.rgb * sun * F.sunColor.a + mix(vec3f(0.30, 0.27, 0.24), F.skyTop.rgb * 1.1, 0.5 + 0.5 * n.y) * 0.5);
  let toEye = F.cam.xyz - v.world; let dist = length(toEye); let view = toEye / dist;
  col += F.skyHorizon.rgb * pow(1.0 - max(dot(n, view), 0.0), 3.0) * 0.25;   // a little rim light so it reads against anything
  return vec4f(airBetween(col, v.world, view, dist), 1.0);
}
`;
