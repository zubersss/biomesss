import { FULLSCREEN_VS } from './common.js';
// The last pass: stretches the picture to the screen, and maps bright light into what a screen can show.
export const POST = /* wgsl */`
${FULLSCREEN_VS}
// uv scale x, y (part of the texture in use), uv max x, y | exposure, hurt (0..1), sharpen, grey 0..1 (the Sword's stopped
// time) | the Sword's seam on the screen: its line n.uv = c (n.x, n.y, c; n = 0: no line, the whole screen) and the shift
// along it (uv) | the rift's two ends as places t0, t1 along the line, and the half-width of the band that shears (uv)
// | the Space power's bend (engine._bendLens): the middle of its lens on the screen (uv: the aim), - | the lens's radius
// (uv, across the height), -, how much it draws larger (over 1: folded; under 1: stretched), the screen's width over
// its height | how far it is on 0..1, the time (s)
struct P { scale : vec4f, grade : vec4f, seam : vec4f, band : vec4f, bendA : vec4f, bendB : vec4f, bendC : vec4f }
@group(0) @binding(0) var<uniform> U : P;
@group(0) @binding(1) var tColor : texture_2d<f32>;
@group(0) @binding(2) var sLin : sampler;
fn tonemap(x : vec3f) -> vec3f {        // filmic curve (ACES fit), then display gamma
  let a = x * (2.51 * x + 0.03);
  let b = x * (2.43 * x + 0.59) + 0.14;
  return pow(clamp(a / b, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
}
@fragment fn fs(v : FsOut) -> @location(0) vec4f {
  // the Sword's seam (DESIGN.md 8.3; all 0 without the Sword, and then this is the picture as before): s across its
  // line, t along it; beyond the line, between the rift's ends and inside its band, the picture slides along it
  let tg = vec2f(-U.seam.y, U.seam.x);
  let s = dot(v.uv, U.seam.xy) - U.seam.z;
  let t = dot(v.uv, tg);
  let side = select(step(0.0, s), 1.0, dot(U.seam.xy, U.seam.xy) == 0.0);
  let past = max(max(U.band.x - t, t - U.band.y), 0.0);
  let shear = side * U.seam.w * (1.0 - smoothstep(0.7, 1.0, abs(s) / max(U.band.z, 1e-4))) * (1.0 - smoothstep(0.0, 0.05, past));
  var suv = v.uv + shear * tg;
  // The Space power's bend: round the far end of its lane (the aim) the picture is a lens. Folded, that place is
  // drawn larger, as if brought near (the distance to it shrunk); stretched, smaller, as if pushed away. It fades out
  // over the lens's rim, where a shimmer of violet light runs round; inside the light is a little violet.
  var bendGlow = 0.0; var bendIn = 0.0;
  if (U.bendC.x > 0.0) {
    let asp = vec2f(U.bendB.w, 1.0);
    let q = (v.uv - U.bendA.xy) * asp;
    let r = U.bendB.x; let d = length(q);
    if (d < r * 1.3) {
      let M = U.bendB.z;
      bendIn = (1.0 - smoothstep(0.55 * r, r, d)) * U.bendC.x;
      // (the lens's power falls off toward its rim, so the picture runs on unbroken into what is round it)
      let Me = mix(1.0, M, bendIn);
      suv = U.bendA.xy + q / Me / asp;
      let ang = atan2(q.y, q.x);
      let rim = exp(-pow((d - 0.92 * r) / max(0.07 * r, 1e-4), 2.0));
      bendGlow = rim * (0.55 + 0.45 * sin(ang * 9.0 + U.bendC.y * 3.0 * sign(M - 1.0))) * U.bendC.x;
      // (and a faint second ring further in, turning the other way: the space inside is drawn in)
      bendGlow += exp(-pow((d - 0.6 * r) / max(0.05 * r, 1e-4), 2.0)) * (0.5 + 0.5 * sin(-ang * 6.0 + U.bendC.y * 2.0 * sign(M - 1.0))) * 0.45 * U.bendC.x;
    }
  }
  let uv = clamp(suv * U.scale.xy, vec2f(0.0), U.scale.zw);
  var o = tonemap(textureSampleLevel(tColor, sLin, uv, 0.0).rgb * U.grade.x);
  o = mix(o, o * vec3f(0.86, 0.80, 1.16) + vec3f(0.03, 0.0, 0.07), bendIn * 0.7) + vec3f(0.62, 0.42, 1.0) * bendGlow * 0.75;
  // sharpen (only at the two lowest sharpness steps, where the browser stretches a small picture to the screen; else
  // 0 and skipped): the centre and its 4 neighbours one picture texel apart, a negative lobe limited by local contrast
  // (CAS), worked on the tonemapped values so the sun and the bright sky cannot halo.
  if (U.grade.z > 0.0) {
    let d = 1.0 / vec2f(textureDimensions(tColor));
    let n = tonemap(textureSampleLevel(tColor, sLin, min(uv - vec2f(0.0, d.y), U.scale.zw), 0.0).rgb * U.grade.x);
    let s = tonemap(textureSampleLevel(tColor, sLin, min(uv + vec2f(0.0, d.y), U.scale.zw), 0.0).rgb * U.grade.x);
    let w = tonemap(textureSampleLevel(tColor, sLin, min(uv - vec2f(d.x, 0.0), U.scale.zw), 0.0).rgb * U.grade.x);
    let e = tonemap(textureSampleLevel(tColor, sLin, min(uv + vec2f(d.x, 0.0), U.scale.zw), 0.0).rgb * U.grade.x);
    let mn = min(o, min(min(n, s), min(w, e)));
    let mx = max(o, max(max(n, s), max(w, e)));
    let amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3f(1e-4)), vec3f(0.0), vec3f(1.0)));
    let k = -amp * U.grade.z;
    o = clamp((o + k * (n + s + w + e)) / (1.0 + 4.0 * k), vec3f(0.0), vec3f(1.0));
  }
  o = mix(o, vec3f(dot(o, vec3f(0.2126, 0.7152, 0.0722))), U.grade.w * side);   // the Sword's stopped time: grey
  // struck: the rim of the picture flushes red for a moment
  let rim = smoothstep(0.25, 0.75, length((v.uv - 0.5) * vec2f(1.0, 1.3)));
  return vec4f(mix(o, vec3f(0.72, 0.06, 0.04), U.grade.y * rim * 0.75), 1.0);
}
`;
