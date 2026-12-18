import { FRAME, SKY } from './common.js';
import { orbit, particleCarry, swarm } from '../../core/mobile.js';
// A whirl seen from afar (the wind power's, or a dust devil): a column of turning dust round the funnel the
// particles ride. What the whirl really lifts is there as particles turning in its air. This is a see-through layer:
// four columns at most.
// (From build 1054 the column is a tube, SEG faces round by LEVELS high, its near and far walls both drawn, where it
// was one upright strip turned to face the eye. The owner: "the whirl looks horrible". The strip was flat: seen from
// above or at a slant it was a ribbon, its pattern slid sideways as on a screen, and its foot was a straight edge.
// Now the dust on its near wall goes one way and on its far wall the other, as a turning column's does; it turns
// faster where it is narrow, as the air does (the funnel's own speed); bands of it wind up it; the side toward the sun
// is lit; and from above it is a ring of dust round its eye. Each wall takes about half of what the strip drew, so the
// two together are as thick as it was through the middle and fade softly at its sides.)
export const DEVIL_SEG = 14;
const DEVIL_LEVELS = 13;
export const DEVIL_VERTS = DEVIL_SEG * (DEVIL_LEVELS - 1) * 6;
export const DEVILS = /* wgsl */`
${FRAME}
${SKY}
@group(1) @binding(0) var tNoise : texture_2d<f32>;
@group(1) @binding(1) var sTri : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) world : vec3f, @location(2) str : f32, @location(3) on : f32, @location(4) tall : vec3f, @location(5) nrm : vec2f, @location(6) spin : f32 }
const LEVELS = ${DEVIL_LEVELS}u;
const SEG = ${DEVIL_SEG}u;
// A TORNADO (round 2): a whirl of 40 m/s and more is not a dust devil but a funnel hanging from the cloud. The owner's
// Tornado was a short faint tan strip that stopped at about a hundred metres, under clouds 120 to 250 m up, and was tan
// on the snow. Now, where a cloud hangs over it (main.js whirlRoof, from the review), its column reaches the cloud base
// (F.sky[3].z, the base near the eye; at most 700 m up), as a real funnel hangs from the base of its cloud, widening
// into it; a debris cloud skirts its foot (the levels are packed toward the ground so that the skirt is drawn); the
// upper part takes the grey of the condensation funnel; and
// it is coloured by what it stands on (main.js whirlGround): tan over sand, white over snow, brown-grey over earth.
// A slower whirl (a dust devil, a light whirl) is drawn as it was. Same 13 levels: the cost is the pixels it covers.
fn twister(speed : f32) -> f32 { return smoothstep(36.0, 44.0, speed); }
@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  let d = F.whirls[ii];                       // x, z, radius, speed of its air
  var o : VOut;
  if (d.w <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let str = clamp(d.w / 30.0, 0.0, 1.5);
  let R = min(d.z, 400.0);
  // (what it stands on, the whole part; and a quarter of how much cloud hangs over it, the fraction: engine.js packs
  // main.js whirlRoof in at upload)
  let on = floor(F.whirlOn[ii] + 0.001);
  let roof = ${orbit?'floor(fract(F.whirlOn[ii])*64.)/32.':'clamp((F.whirlOn[ii] - on) * 4.0, 0.0, 1.0)'};
  // (a fire whirl keeps its own look: its flames climb it, see the fragment stage)
  let tw = twister(d.w) * (1.0 - step(1.5, on) * step(on, 2.5));
  // which face of the tube, and which corner of it: two triangles a face, SEG faces round, LEVELS - 1 bands up
  let quad = vi / 6u; let c = vi % 6u;
  let da = select(0u, 1u, c == 1u || c == 4u || c == 5u); let dl = select(0u, 1u, c == 2u || c == 3u || c == 5u);
  let a = quad % SEG + da; let lv = quad / SEG + dl;
  let k = f32(lv) / f32(LEVELS - 1u); let u = f32(a) / f32(SEG);
  // (a tornado's levels are packed toward the ground: its skirt and foot are drawn, its long upper column needs few)
  let t = mix(k, pow(k, 1.6), tw);
  let devilH = clamp(R * 2.6, 16.0, 260.0) * (0.6 + 0.4 * min(str, 1.0));
  let toCloud = select(0.0, F.sky[3].z - F.whirlY[ii] + 15.0, F.sky[3].z > 0.0);
  // (only where there is cloud over it to hang from, the roof. Round 2's review: under a clear sky the funnel flared out
  // flat-topped into the blue at the clouds' height; there it is drawn to a dust devil's height and thins away over its
  // upper half, as before. The clouds' shadow map was tried first and would not do: it tells whether the sun's ray is
  // shaded, which a cloud off toward the sun does as well, and over the desert's broken cumulus it said "cloud" for a
  // whirl under open sky)
  let hang = tw * roof;
  let height = mix(devilH, clamp(toCloud, devilH, 700.0), hang);
  // the funnel the particles ride (see funnel() in the simulation): narrow at the foot, widening upward; a tornado's
  // widens more near the cloud, and its foot is a debris cloud half as wide again as its reach
  let rope = ${orbit?'R*(.192+.47*t)*1.12':'R * 0.33 * (0.5 + 2.1 * t) * 1.25'};
  let funnelW = R * 0.41 * (0.6 + 1.3 * pow(t, 1.6) + 1.2 * roof * pow(t, 8.0)) + R * 1.2 * (1.0 - smoothstep(0.0, 0.12, t));
  let width = mix(rope, funnelW, ${orbit?'tw*(.29+.71*hang)':'tw'})${swarm?'*(1.+tw*(.16+.59*t*t)*(1.-hang))':''};
  let time = F.cam.w;
  let sway = vec2f(sin(time * 0.9 + t * 3.2 + f32(ii) * 2.0), cos(time * 0.7 + t * 2.7 + f32(ii))) * R * (0.03 + 0.30 * t * t);
  let centre = vec3f(d.x, F.whirlY[ii] + t * height, d.y) + vec3f(sway.x,0.,sway.y)${orbit?'*(.28+.72*hang)':''};
  let th = u * 6.2832; let out = vec2f(cos(th), sin(th));
  // (its wall wobbles a little in and out round it, turning with it, so that its outline is not a lathe's)
  let wob = 1.0 + 0.10 * sin(th * 3.0 - time * 1.3 + t * 5.0 + f32(ii)) * (0.4 + 0.6 * t);
  let world = centre + vec3f(out.x, 0.0, out.y) * width * wob;
  o.pos = toClip(world);
  o.uv = vec2f(u, t); o.world = world; o.str = str; o.on = on; o.tall = vec3f(tw, height, hang); o.nrm = out;
  // how fast its dust goes round (turns a second): the air's speed over the funnel's girth there, eased (the eye
  // cannot follow a pattern that turns many times a second; the particles show that speed)
  o.spin = ${orbit?'fract(F.whirlOn[ii]*64.)':'clamp(d.w / max(6.2832 * width, 1.0), 0.05, 0.6)'};
  return o;
}
@fragment fn fs(v : VOut, @builtin(front_facing) front : bool) -> @location(0) vec4f {
  let time = F.cam.w;
  let tw = v.tall.x;
  let toEye = F.cam.xyz - v.world; let dist = length(toEye); let V = toEye / dist;
  let N = vec3f(v.nrm.x, 0.0, v.nrm.y) / max(length(v.nrm), 1e-4);
  // its dust, carried round it (its near wall one way across the picture, its far wall the other) and up it
  let u = v.uv.x - ${orbit?'v.spin + .69*v.uv.y':'time * v.spin'};
  let vy = v.uv.y * mix(1.0, max(v.tall.y / 110.0, 1.0), tw);
  let n1 = textureSample(tNoise, sTri, vec2f(u * 3.0, vy * 1.3 - time * 0.16)).r;
  let n2 = textureSample(tNoise, sTri, vec2f(u * 6.0 + 0.3, vy * 2.9 - time * 0.30)).g;
  // bands that wind up it (a whirl's dust climbs in a spiral), broken by the noise
  let band = 0.5 + 0.5 * sin(6.2832 * (u * 4.0 + vy * 2.2 - time * 0.25) + n1 * 3.0);
  // seen from the side its walls fade toward its outline (the eye looks through little dust there); seen from above
  // there is no such outline, and its whole ring shows
  let side = length(V.xz);
  let face = abs(dot(N, V));
  let soft = mix(1.0, smoothstep(0.0, 0.5, face) * (0.75 + 0.25 * face), side);
  var a = soft * ${orbit?'(.055 + .85*n1*n2 + .56*band*band*n2)*.50':'(0.12 + 1.0 * n1 * n2 + 0.35 * band * n2) * 0.55'};
  ${particleCarry?'a *= mix(.22,.86,smoothstep(52.,155.,dist));':''}
  // (a dust devil thins away over its upper half; a tornado hanging from a cloud only where it meets the cloud, and
  // a tornado's skirt is thinner; the foot fades into the ground's own dust, not a straight edge)
  a *= smoothstep(0.0, 0.06, v.uv.y) * (1.0 - smoothstep(mix(0.5, 0.86, v.tall.z), 1.0, v.uv.y));
  a *= 1.0 - 0.4 * tw * (1.0 - smoothstep(0.03, 0.12, v.uv.y));
  a = clamp(a * v.str * 0.8, 0.0, mix(0.42, 0.55, tw));
  let sunC = F.sunColor.rgb * F.sunColor.a;
  // dust over dry ground, white spray over water, powder over snow, brown-grey earth, and over fire the column glows;
  // lit on its side toward the sun, its far wall seen through the near in its own shade
  let lit = 0.25 + 0.3 * n1 + 0.45 * max(dot(N, F.sunDir.xyz), 0.0) * select(0.45, 1.0, front);
  let light = sunC * lit + F.skyTop.rgb * 0.6 + F.skyHorizon.rgb * 0.25${orbit?' + lampFill(v.world)*.45':''};
  let kind = i32(v.on + 0.5);
  var stuff = vec3f(0.78, 0.54, 0.32);
  if (kind == 1) { stuff = vec3f(0.80, 0.86, 0.92); }
  else if (kind == 3) { stuff = vec3f(0.90, 0.93, 0.98); }
  else if (kind == 4) { stuff = vec3f(0.46, 0.40, 0.33); }
  // (a tornado's upper part is the cloud's own water: the grey of a condensation funnel)
  stuff = mix(stuff, vec3f(0.60, 0.62, 0.66), v.tall.z * smoothstep(0.35, 0.85, v.uv.y));
  var col = stuff * light * select(0.85, 1.0, front);
  if (kind == 2) { col = vec3f(3.2, 1.1, 0.2) * (0.5 + n2) * (1.0 - v.uv.y * 0.7); }
  col = airBetween(col, v.world, V, dist);
  return vec4f(col * a, a);
}
`;

// The black hole: a disc that nothing comes back from, a thin bright ring round it, and the glow of what is
// falling in, turning. In its last moment it flares.
export const HOLE = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tNoise : texture_2d<f32>;
@group(1) @binding(1) var sTri : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f }
const SPAN = 7.0;                              // the card is this many radii of no return across, each way
@vertex fn vs(@builtin(vertex_index) vi : u32) -> VOut {
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32(vi >> 1u) * 2.0 - 1.0);
  let half = F.hole2.x * SPAN * (1.0 + 2.5 * F.hole2.w);
  let world = F.hole.xyz + (F.camRight.xyz * corner.x + F.camUp.xyz * corner.y) * half;
  var o : VOut; o.pos = toClip(world); o.uv = corner;
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let flash = F.hole2.w; let pull = F.hole.w;
  let r = length(v.uv) * SPAN * (1.0 + 2.5 * flash);          // distance from the middle, in radii of no return
  let ang = atan2(v.uv.y, v.uv.x);
  let t = F.cam.w;
  // what falls in: streaks that wind inward, faster nearer
  let n = textureSample(tNoise, sTri, vec2f(ang * 0.4775 + t * 0.35 + 1.4 / max(r, 0.3), log(max(r, 0.2)) * 0.55 - t * 0.5));
  let disc = (1.0 - smoothstep(1.05, 4.6, r)) * smoothstep(1.0, 1.25, r);
  let glow = disc * (0.4 + 2.6 * n.r * n.g) * pull;
  let ring = exp(-pow((r - 1.12) / 0.07, 2.0)) * pull;
  var col = vec3f(4.2, 2.0, 0.7) * glow * (1.0 - smoothstep(1.2, 4.0, r) * 0.6) + vec3f(1.0, 0.5, 1.6) * glow * smoothstep(1.6, 4.4, r) + vec3f(9.0, 7.5, 6.0) * ring;
  col += vec3f(10.0, 9.0, 12.0) * flash * exp(-r * 0.6);
  let dark = (1.0 - smoothstep(0.98, 1.06, r)) * min(pull * 3.0, 1.0) * (1.0 - flash);
  return vec4f(col * (1.0 - dark), dark);
}
`;
