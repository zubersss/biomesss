import { FRAME, SKY } from './common.js';
import { PARTICLE_STRUCT, GLASS_GRIT } from './sim.js';
// Draws every particle as a small card facing the eye (rain as a streak along its fall).
// One pipeline for all kinds: colours are multiplied by their alpha, so alpha 0 with colour means "glow".
export const PARTICLE_DRAW = /* wgsl */`
${FRAME}
${PARTICLE_STRUCT}
${SKY}
@group(1) @binding(0) var<storage, read> parts : array<Particle>;
@group(1) @binding(1) var tNoise : texture_2d<f32>;
@group(1) @binding(2) var sTri : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) color : vec4f, @location(2) @interpolate(flat) shape : f32, @location(3) @interpolate(flat) own : f32 }

@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let pt = parts[ii];
  var o : VOut;
  let kind = i32(floor(pt.kind)); let own = fract(pt.kind);
  if (pt.life <= 0.0 || kind < 1) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32(vi >> 1u) * 2.0 - 1.0);
  var col = vec4f(1.0); var shape = 0.0; var lit = 1.0;
  var fade = smoothstep(0.0, 0.4, pt.life);
  switch kind {
    case 1 { col = vec4f(F.pal[11].rgb, 0.55); shape = 4.0;              // (dust is the colour of the place's storms)
             // glass grit (broken glass the wind carries, sim.js GLASS_GRIT): clear sea-green flakes, tumbling, each
             // flashing white now and then as a face turns to the sun
             if (own > ${GLASS_GRIT}) {
               let tw = pow(max(sin(F.cam.w * (7.0 + own * 40.0) + own * 300.0), 0.0), 12.0);
               col = vec4f(mix(vec3f(0.36, 0.78, 0.70), vec3f(0.62, 0.95, 0.90), fract(own * 37.0)) * (1.0 + 3.5 * tw) + vec3f(1.6) * tw, 0.85); shape = 1.0;
             } }
    case 2 { col = vec4f(0.92, 0.94, 0.97, 0.85); }
    case 3 { shape = 1.0;
             // (the place gives the leaves their colour: autumn reds and golds in a forest, green and straw from palms)
             col = vec4f(mix(F.leaf.rgb, mix(mix(vec3f(0.80, 0.28, 0.06), vec3f(0.90, 0.62, 0.10), fract(own * 7.3)), vec3f(0.55, 0.16, 0.05), step(0.7, own)), F.leaf.a) * (0.75 + 0.5 * fract(own * 3.1)), 1.0); }
    case 4 { col = vec4f(0.55, 0.62, 0.72, 0.38); shape = 2.0; }
    case 5 { col = vec4f(1.6, 0.34, 0.03, 0.0); lit = 0.0; }
    case 6 { col = vec4f(0.85, 0.88, 0.92, 0.30); }
    case 7 { col = vec4f(0.30, 0.52, 0.66, 0.75); shape = 3.0; }
    // a flame is a plain small glow: yellow-white when new, orange, then red as it dies (many together make the fire)
    case 8 { let age = clamp(pt.life / 0.8, 0.0, 1.0);
             col = vec4f(mix(mix(vec3f(1.05, 0.10, 0.008), vec3f(1.9, 0.55, 0.045), smoothstep(0.1, 0.45, age)), vec3f(2.0, 1.0, 0.22), smoothstep(0.55, 0.98, age)) * 0.16, 0.0); lit = 0.0;
             fade = smoothstep(0.0, 0.15, pt.life); }
    case 9 { col = vec4f(0.05, 0.05, 0.055, 0.30); }
    // a petal: one of the place's three flower colours (its own number says which), a little lighter or darker each
    case 11 { shape = 5.0; let ci = i32(floor(own * 6.0)); let r = fract(own * 6.0);
              var pc = F.flora[min(ci, 2)].rgb;
              if (ci == 3) { pc = vec3f(0.95, 0.96, 0.98); shape = 6.0; }            // a dandelion's seed: a tuft of white down
              else if (ci == 4) { pc = vec3f(0.99, 0.99, 0.96); }                    // a daisy's petal
              else if (ci >= 5) { pc = vec3f(1.0, 0.76, 0.06); }                     // a sunflower's
              col = vec4f(pc * (0.82 + 0.36 * fract(r * 7.3)), select(1.0, 0.85, ci == 3)); }
    // a spark of a bolt (blue-white), a mote of bloom (green-gold) or a glint at the rim of a hole of space (violet): glows
    case 12 { lit = 0.0; col = select(vec4f(0.45, 0.95, 0.20, 0.0) * 0.5, vec4f(1.3, 1.5, 2.6, 0.0) * 0.8, own < 0.33);
              if (own > 0.66) { col = vec4f(1.0, 0.55, 2.2, 0.0) * 0.6; } fade = smoothstep(0.0, 0.25, pt.life); }
    // a chunk of rock; a red-hot one glows, darker as it cools
    case 13 { shape = 1.0; if (own < 0.5) { col = vec4f(0.20, 0.18, 0.16, 1.0); } else { lit = 0.0; col = vec4f(mix(vec3f(0.6, 0.08, 0.01), vec3f(2.2, 0.7, 0.12), clamp(pt.life / 3.0, 0.0, 1.0)), 0.0) * 0.7; } }
    // a drop of a geyser's jet
    case 14 { col = vec4f(0.62, 0.76, 0.88, 0.7); shape = 3.0; }
    // a blade of grass the wind has torn loose: the place's grass, green or straw, tumbling
    case 15 { shape = 1.0; col = vec4f(mix(F.grass[0].rgb, F.grass[1].rgb, fract(own * 5.7)) * (0.8 + 0.4 * fract(own * 13.1)), 1.0); }
    default { col = vec4f(0.80, 0.82, 0.86, 0.24); }
  }
  // sizes come from the rule shared with the count of what the particles cover: at least a pixel or two wide,
  // and never more than a set share of the picture, however near
  var lk = particleLook(kind, pt.life);
  if (kind == 1 && own > ${GLASS_GRIT}) { lk.size = vec2f(0.05, 0.065); lk.minPx = 2.0; }
  // (where what the wind tears loose is dry grass, not leaves, it is a thin blade, not a flake)
  if (kind == 3 && F.leaf.a < 0.5) { lk.size = vec2f(0.025, 0.18); lk.minPx = 1.4; }
  let centre = toClip(pt.pos);
  let px = centre.w * F.misc.w;                 // size of one pixel in metres at this distance
  var size = clamp(lk.size, vec2f(lk.minPx * px), vec2f(px * F.viewport.y * lk.maxFrac));
  // big soft puffs fade out right in front of the eye instead of filling the picture
  if (kind == 6 || (kind >= 8 && kind != 11)) { fade *= smoothstep(1.0, 4.0, centre.w); }
  if (kind == 1) { fade *= smoothstep(0.8, 2.5, centre.w); }                // and blown sand does not streak across the lens
  // falling snow far off is a soft veil, not flakes: from about 8 m a flake fades, to a tenth by 35 m (a pixel or two
  // each, densest toward the horizon, they read as screen static at full strength), and past 200-320 m it is not
  // drawn at all (the haze has it); near flakes are as they were
  // (to a third by 50 m since build 937, flakes a half larger: the owner could barely see a freeze's snow)
  if (kind == 2) { fade *= mix(1.0, 0.33, smoothstep(12.0, 50.0, centre.w)) * (1.0 - smoothstep(200.0, 320.0, centre.w)); }
  col.a *= fade; if (lit < 0.5) { col = vec4f(col.rgb * fade, 0.0); }
  if (fade <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  var right = F.camRight.xyz; var up = F.camUp.xyz;
  if (shape == 2.0) {                           // a streak along the way it falls
    up = normalize(pt.vel + vec3f(0.0, -0.001, 0.0));
    right = normalize(cross(up, F.cam.xyz - pt.pos));
  } else if (shape == 4.0) {                    // blown sand: a short streak along the way it flies, longer the faster
    let sp = length(pt.vel);
    if (sp > 1.5) {
      up = pt.vel / sp; right = normalize(cross(up, F.cam.xyz - pt.pos));
      size.y = min(min(size.y * (1.0 + sp * 0.45), 0.5), px * F.viewport.y * 0.035);
    }
    shape = 0.0;
  } else if (shape == 1.0 || shape == 5.0) {    // a leaf or a petal tumbles
    let a = F.cam.w * (2.0 + own * 5.0) * step(0.2, length(pt.vel)) + own * 40.0;
    let c = cos(a); let s = sin(a);
    let r2 = right * c + up * s; up = (up * c - right * s) * (0.35 + 0.65 * abs(cos(a * 0.7 + own * 9.0))); right = r2;
  }
  let world = pt.pos + right * corner.x * size.x + up * corner.y * size.y;
  o.pos = toClip(world);
  o.uv = corner;
  // lit by the sun and the sky like everything else (a glow is its own light)
  var light = mix(vec3f(1.0), F.sunColor.rgb * F.sunColor.a * 0.55 + F.skyTop.rgb * 0.7 + F.skyHorizon.rgb * 0.3, lit);
  if (kind == 11) { light += F.sunColor.rgb * F.sunColor.a * 0.35 * pow(max(dot(normalize(pt.pos - F.cam.xyz), F.sunDir.xyz), 0.0), 3.0); }      // the sun shines through a petal
  o.color = vec4f(col.rgb * light, col.a);
  // the air between the eye and it, as for everything else (smoke seen from afar fades into the haze with the land
  // behind it; a glow only dims)
  let toEye = F.cam.xyz - pt.pos; let de = max(length(toEye), 0.01);
  if (de > 60.0) {
    if (lit < 0.5) { o.color = vec4f(o.color.rgb * hazeThrough(airTau(pt.pos.y, de)), o.color.a); }
    else { o.color = vec4f(hazeOver(o.color.rgb, pt.pos, toEye / de, de), o.color.a); }
  }
  // and the mist's fog between (puffs and banks): a lit one goes the fog's colour as the land behind it does, a glow
  // only dims (one call: what the fog adds over black is its colour times how much it hides)
  if (F.fx.z > 0.0) {
    let fogC = F.sunColor.rgb * F.sunColor.a * 0.30 + F.skyHorizon.rgb * 0.55 + F.skyTop.rgb * 0.15;
    let over = fogBanks(vec3f(0.0), toEye / de, de);
    let left = clamp(1.0 - dot(over, vec3f(1.0)) / max(dot(fogC, vec3f(1.0)), 1e-3), 0.0, 1.0);
    o.color = vec4f(select(o.color.rgb * left, o.color.rgb * left + over, lit >= 0.5), o.color.a);
  }
  // and the clouds between: seen from over a deck or from inside a cloud, smoke and sparks below are hidden as much
  // as the land behind them (the picture there already carries the cloud's own light). A lit particle has its
  // see-through scaled (the pixel stage multiplies its colour by it); a glow its light. (One that is wholly hidden
  // is dropped: at see-through 0 it would read as a glow.)
  let cb = cloudsBetween(pt.pos, de);
  if (cb.a > 0.0) {
    if (lit < 0.5) { o.color = vec4f(o.color.rgb * (1.0 - cb.a), 0.0); }
    else {
      let ca = o.color.a * (1.0 - cb.a);
      if (ca < 0.002) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
      o.color.a = ca;
    }
  }
  o.shape = shape; o.own = own;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  var a = 1.0;
  let r = length(v.uv);
  let sh = i32(v.shape + 0.5);
  if (sh == 1) { a = step(abs(v.uv.x) * 1.5 + abs(v.uv.y), 1.0); }
  else if (sh == 5) { a = step(v.uv.x * v.uv.x + v.uv.y * v.uv.y * (0.75 + 0.5 * step(0.0, v.uv.y)), 1.0); }       // a petal: broad at one end
  // a dandelion's seed: a soft round tuft with a thin stalk hanging from it
  else if (sh == 6) { a = max(smoothstep(0.62, 0.25, length(v.uv - vec2f(0.0, 0.32))), step(abs(v.uv.x), 0.07) * step(v.uv.y, 0.3) * step(-0.95, v.uv.y) * 0.8); }
  else if (sh == 2) { a = (1.0 - abs(v.uv.x)) * (1.0 - v.uv.y * v.uv.y); }
  else if (sh == 3) { a = smoothstep(1.0, 0.75, r) * (0.75 + 0.5 * smoothstep(0.9, 0.2, distance(v.uv, vec2f(-0.3, 0.35)))); }
  else { a = smoothstep(1.0, 0.35, r); }
  if (v.color.a == 0.0) { return vec4f(v.color.rgb * a, 0.0); }        // glow: adds light
  return vec4f(v.color.rgb * v.color.a * a, v.color.a * a);
}
`;
