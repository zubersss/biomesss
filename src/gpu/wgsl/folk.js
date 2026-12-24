// The shaders that draw villagers, animals, houses and thrown weapons (../folk.js holds the meshes, the numbers the
// game writes for each one, and the table of animal shapes). Each family is one mesh drawn once for all of its
// members; the vertex shader poses each copy from its row of numbers. Colours come from rules per part, not from
// pictures: two colours per part and a line between them (the split), so a sleeve ends in a hand and a hoof is dark.
import { wildlife, village, homes, sameHomes, villageDetail, houseTone, wallCore, packing, lantern, eaves } from '../../core/mobile.js';
import { tailoring, architecture, paving, villageMap, housePalette, houseFinish } from './settlement.js';
import { FRAME, SKY, FIELD_READ } from './common.js';
import { LAND_WGSL } from './painted.js';
import { fieldTexture, crispGround, fur } from '../../core/mobile.js';

const personPaint = homes ? /* wgsl */`let du=dpdx(l.xy); let dv=dpdy(l.xy);
  if (part == 27) { base *= localPaint(l.xy,du,dv,0); }` : '';

// Shared by every folk shader: the uniforms (the place, the clothes' colours, the animal table), turns, the light.
const HEAD = /* wgsl */`
${FRAME}
${SKY}
${FIELD_READ}
// info: x the place (0 prairie, 1 desert, 2 snow), y how big its birds are, z, w -
// pal: the people's colours for this place (see PEOPLE_PALETTE in ../folk.js); kinds: 16 rows per animal kind 10..20
struct FolkU { info : vec4f, pal : array<vec4f, 40>, kinds : array<vec4f, 176> }
@group(1) @binding(0) var<uniform> U : FolkU;
@group(1) @binding(1) var tSh : texture_2d<f32>;      // the land's shadow (and the shade under crowns)
@group(1) @binding(2) var sLin : sampler;
@group(1) @binding(3) var tH : texture_2d<f32>;       // the solid ground's height (for shadows lying on it)
const PI = 3.14159265;
fn hash1(x : f32) -> f32 { return fract(sin(x * 91.3458 + 1.7) * 47453.5453); }
fn hash3(p : vec3f) -> f32 { return fract(sin(dot(p, vec3f(12.9898, 78.233, 37.719))) * 43758.5453); }
// turns about x (positive: +y toward +z, a hanging limb swings forward), y (positive: forward toward -x, to the
// left) and z (positive: +x toward +y)
fn rotX(v : vec3f, a : f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
fn rotY(v : vec3f, a : f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
fn rotZ(v : vec3f, a : f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
// from a body's own frame (x right, y up, -z forward) to the world's, facing yaw (forward = (sin yaw, 0, -cos yaw))
fn toWorld(v : vec3f, yaw : f32) -> vec3f { let c = cos(yaw); let s = sin(yaw); return vec3f(c * v.x - s * v.z, v.y, s * v.x + c * v.z); }
fn toLocal(v : vec3f, yaw : f32) -> vec3f { let c = cos(yaw); let s = sin(yaw); return vec3f(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
fn hidden() -> vec4f { return vec4f(2.0, 2.0, 2.0, 1.0); }
// a limb's turn: swung forward, rolled outward (side: -1 left, 1 right), twisted about its own length
fn limbTurn(v : vec3f, swing : f32, roll : f32, tw : f32, side : f32) -> vec3f { return rotX(rotZ(rotY(v, tw * side), roll * side), swing); }
// in the land's shadow or under crowns the sun does not reach (as for the player's figure)
fn landLit(w : vec3f) -> f32 {
  let Sh = textureSampleLevel(tSh, sLin, w.xz / F.map.x, 0.0);
  return (1.0 - smoothstep(0.0, 1.2, Sh.x - w.y)) * (1.0 - 0.55 * smoothstep(0.0, 2.0, Sh.w - w.y));
}
fn K(kind : i32, i : i32) -> vec4f { return U.kinds[(kind - 10) * 16 + i]; }
// Lit like the player's figure: the sun (a little wrapped, so the shade side is not flat), the sky from above,
// a rim of sky light, a highlight when wet, icy or metal, then the air between it and the eye.
fn shadeLit(albedo : vec3f, n : vec3f, world : vec3f, lit : f32, gloss : f32, glow : vec3f) -> vec3f {
  let L = F.sunDir.xyz;
  let toEye = F.cam.xyz - world; let dist = max(length(toEye), 0.001); let view = toEye / dist;
  let sun = clamp(dot(n, L) * 0.85 + 0.15, 0.0, 1.0) * lit;
  // Naturalistic grounded sky + bounce ambient (richer shadow contrast, zero plastic toy wash!)
  let amb = mix(vec3f(0.20, 0.18, 0.16), F.skyTop.rgb * 0.95, 0.5 + 0.5 * n.y) * 0.72
          + F.sunColor.rgb * F.sunColor.a * max(F.sunDir.y, 0.0) * 0.09 * (1.0 - max(n.y, 0.0));
  var col = albedo * (F.sunColor.rgb * F.sunColor.a * sun + amb);
  col += F.skyHorizon.rgb * pow(1.0 - max(dot(n, view), 0.0), 3.4) * 0.11;
  let hv = normalize(L + view);
  col += F.sunColor.rgb * F.sunColor.a * pow(max(dot(n, hv), 0.0), 42.0) * gloss * 0.36 * lit;
  ${lantern?'col=localLit(col,albedo,localSkyAt(world.xz),n.y);':''}
  return airBetween(col + glow + sunLamp(world,n,albedo,false), world, view, dist);
}
`;

// Colab AI Round 2 WorldArt 12-layer hardware-mipmapped PBR textures (bound at 4,5,6 on folk.layout only — zero vLayout collision!)
const ART_BIND = /* wgsl */`
@group(1) @binding(4) var tArtAlb : texture_2d_array<f32>;
@group(1) @binding(5) var tArtNrm : texture_2d_array<f32>;
@group(1) @binding(6) var sArt : sampler;
struct ArtOut { alb : vec3f, nrm : vec3f, gloss : f32 }
fn artSurface(albedo : vec3f, n : vec3f, uv : vec2f, layer : i32, pxUV : f32, albW : f32, nrmW : f32, glossIn : f32) -> ArtOut {
  let dim = textureDimensions(tArtAlb).x;
  if (dim < 32u) { return ArtOut(albedo, n, glossIn); }
  let lod = clamp(log2(max(pxUV * f32(dim), 1.0)), 0.0, 8.0);
  let ta = textureSampleLevel(tArtAlb, sArt, uv, layer, lod);
  let tn = textureSampleLevel(tArtNrm, sArt, uv, layer, lod);
  let aLin = ta.rgb * ta.rgb;
  let aLum = max(dot(aLin, vec3f(0.2126, 0.7152, 0.0722)), 0.02);
  let cLum = max(dot(albedo, vec3f(0.2126, 0.7152, 0.0722)), 0.01);
  let pTint = albedo * clamp(aLum * 2.8, 0.40, 1.40);
  let pMatch = aLin * clamp((cLum / aLum) * 0.78 + 0.24, 0.36, 1.45);
  let ao = mix(0.48, 1.05, tn.b);
  let outAlb = mix(albedo, mix(pTint, pMatch, 0.34), albW) * ao;
  let up = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(n.y) > 0.92);
  let tg = normalize(cross(up, n)); let bt = cross(n, tg);
  let outN = normalize(n + (tg * (tn.r * 2.0 - 1.0) + bt * (tn.g * 2.0 - 1.0)) * nrmW);
  let outG = mix(glossIn, max(glossIn, clamp(1.0 - ta.a, 0.0, 1.0) * 0.22), 0.35);
  return ArtOut(outAlb, outN, outG);
}
`;

// What every creature hands its fragment shader.
const CREATURE_OUT = /* wgsl */`
struct CVOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) nrm : vec3f,
  @location(2) loc : vec3f,                       // where on its part, at rest (for small marks: eyes)
  @location(3)${fur ? '' : ' @interpolate(flat)'} colA : vec3f,   // the part's colour ...
  @location(4)${fur ? '' : ' @interpolate(flat)'} colB : vec3f,   // ... and its second colour, where split > 0
  @location(5) split : f32,
  @location(6) @interpolate(flat) fx : vec4f,     // on fire, soot, ice, wet
  @location(7) @interpolate(flat) fx2 : vec4f,    // struck flash, gloss, its own number, part
  @location(8) lu : vec2f,                        // sunlit 0..1; how high up the body 0..1 (fire glows most there)
}
// Soot, wet, ice, fire and a struck flash over the part's own colour, then the light.
fn creatureShadeN(v : CVOut, base : vec3f, nIn : vec3f, furSheen : f32) -> vec4f {
  var a = base;
  let ch = v.fx.y;
  a = mix(a, a * vec3f(0.50, 0.36, 0.24), smoothstep(0.0, 0.45, ch));
  a = mix(a, vec3f(0.032, 0.03, 0.028), smoothstep(0.3, 1.0, ch) * 0.93);
  a *= 1.0 - 0.38 * v.fx.w;
  a = mix(a, a * vec3f(0.55, 0.32, 0.16), v.fx.x * 0.7);
  a = mix(a, vec3f(0.70, 0.85, 0.98), v.fx.z * 0.72);
  let gloss = v.fx2.y + v.fx.w * 0.4 + v.fx.z * 1.1;
  let t = F.cam.w;
  let fl = 0.62 + 0.38 * sin(t * 19.0 + v.fx2.z * 50.0 + v.world.y * 7.0) * sin(t * 7.3 + v.fx2.z * 21.0 + v.world.x * 5.0);
  var glow = v.fx.x * vec3f(3.6, 1.2, 0.2) * (0.25 + 0.75 * v.lu.y) * fl;
  let hurt = clamp(v.fx2.x, 0.0, 1.0);
  glow += hurt * vec3f(2.2, 0.22, 0.14);
  a = mix(a, vec3f(1.0, 0.55, 0.5), hurt * 0.35);
  let zap = clamp(-v.fx2.x, 0.0, 1.0);
  glow += zap * vec3f(0.9, 1.1, 2.8) * max(sin(t * 47.0 + v.fx2.z * 30.0 + v.world.y * 9.0), 0.0);
  // Soft velvet fur/feather rim scatter so wildlife silhouettes catch warm sunlight naturally
  if (furSheen > 0.01) {
    let view = normalize(F.cam.xyz - v.world);
    let rim = pow(1.0 - max(dot(nIn, view), 0.0), 2.4) * furSheen * (0.35 + 0.65 * v.lu.x);
    glow += a * (F.sunColor.rgb * 0.45 + F.skyHorizon.rgb * 0.35) * rim;
  }
  return vec4f(shadeLit(a, nIn, v.world, v.lu.x, gloss, glow), 1.0);
}
fn creatureShade(v : CVOut, base : vec3f) -> vec4f { return creatureShadeN(v, base, normalize(v.nrm), 0.0); }
${fur ? /* wgsl */`
fn tuft(p : vec3f) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f);
  let a = vec4f(hash3(i), hash3(i + vec3f(1.0, 0.0, 0.0)), hash3(i + vec3f(0.0, 1.0, 0.0)), hash3(i + vec3f(1.0, 1.0, 0.0)));
  let b = vec4f(hash3(i + vec3f(0.0, 0.0, 1.0)), hash3(i + vec3f(1.0, 0.0, 1.0)), hash3(i + vec3f(0.0, 1.0, 1.0)), hash3(i + vec3f(1.0, 1.0, 1.0)));
  let c = mix(a, b, u.z); let d = mix(c.xy, c.zw, u.y);
  return mix(d.x, d.y, u.x);
}
// An animal's coat: hair laid along the part it grows on (toward the tail along the body, down the neck and the legs),
// each lock darker at its root, in curls on a sheep; the markings feather into each other along the hairs. The coat
// kind comes 64 to a step over the animal's own number (0 short hair, 1 shaggy, 2 wool). Horns and hooves go bare.
// near: 1 close by, 0 where a hair is finer than a pixel and only its mean colour is left.
struct Coat { col : vec3f, sheen : f32 }
fn furCoat(v : CVOut, near : f32) -> Coat {
  let part = i32(v.fx2.w + 0.5); let kind = i32(v.fx2.z / 64.0);
  if (part >= 7 && part <= 10) {
    let ring = 0.86 + 0.14 * sin(v.loc.y * 70.0);
    return Coat(select(v.colA, v.colB, v.split > 0.0) * mix(1.0, ring, near), 0.0);
  }
  var lay = vec3f(46.0, 40.0, 7.0);
  if (part == 3 || part == 12) { lay = vec3f(6.0, 9.0, 6.0); }
  else if (part == 4 || part == 5) { lay = vec3f(22.0, 22.0, 8.0); }
  else if (part == 6 || part == 11) { lay = vec3f(18.0, 5.0, 18.0); }
  else if (part == 13) { lay = vec3f(5.0, 5.0, 5.0); }
  else if (part >= 20) { lay = vec3f(5.0, 4.0, 5.0); }
  else if (part == 2) { lay = vec3f(9.0, 5.0, 9.0); }
  if (kind == 1) { lay *= vec3f(0.55, 0.55, 0.7); }
  if (kind == 2 && part < 3) { lay = vec3f(30.0, 30.0, 17.0); }
  let P = v.loc * lay + vec3f(v.fx2.z * 7.0, 0.0, f32(part) * 3.1);
  let big = tuft(P * vec3f(0.31, 0.31, 0.43) + 5.3);
  let hair = tuft(P + vec3f(big * 1.7, big * 1.1, 0.0));
  let lock = mix(0.5, hair * 0.65 + big * 0.35, near);
  let soft = select(0.05, 0.10, part >= 20);
  var c = mix(v.colA, v.colB, smoothstep(-soft, soft, v.split + (lock - 0.5) * soft * 4.0));
  let deep = select(select(0.34, 0.52, kind == 1), 0.62, kind == 2);
  c *= 1.0 + deep * (lock - 0.5) * 2.0 * mix(0.6, 1.0, near) + (big - 0.5) * 0.16;
  return Coat(c, 0.30);
}` : ''}
`;

// ---------------------------------------------------------------------------------------------------------------
// People: villagers, children, spearmen, archers. The pose is worked out on the CPU (../folkpose.js) and comes here as
// joint angles; this only bends the mesh to it, dresses each person by the place and its own number, and draws a face.
// Rest pose (scale 1): feet at y 0, hips 0.92, shoulders 1.40, neck 1.50, head top 1.75; facing -z. Parts: 0 torso,
// 1 head, 2/3 left/right leg, 4/5 left/right arm, 6 brimmed hat, 7 a cover over the head (cloth, fur hat, helmet,
// hood, bonnet, turban, scarf), 8 skirt, robe or coat below the waist, 9 scarf or collar, 10 spear, 11 bow,
// 12 bowstring, 13 quiver, 14 a tool's shaft, 15 club, 16 stone, 17 hair down the back, 18 nose, 19 ears, 20 fork
// tines, 21 hoe blade, 22 axe head, 23 jar or bucket, 24 firewood, 25 an arrow on the string. Vertex: position,
// normal, part, weight.
// Instance (see PeoplePoser.pose): 0 x, y, z, yaw | 1 size, own number, on fire, burnt | 2 frozen, wet, struck, kind
// + 4 * weapon + 16 * held | 3 the body's pitch, roll, offset x, y | 4 pelvis lowered, sideways, turned, rolled | 5 spine lean,
// twist, bend, shoulders up | 6 head turn, pitch, tilt, bowstring drawn | 7, 8 legs: swing, roll, knee, foot |
// 9, 10 arms: swing, roll, elbow, twist | 11 wrists left and right (two turns each, packed), the body's offset z,
// what it wears (packed: see PeoplePoser.outfit).
// (kind + 4 * weapon + 16 * what is held: 0 nothing, 1 a stone, 2 a jar on the head, 3 a bucket, 4 firewood, 5 a hoe, 6 an axe)
export const PEOPLE = /* wgsl */`
${HEAD}
${ART_BIND}
${villageMap}
struct PVOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) nrm : vec3f,
  @location(2) loc : vec3f,                       // where on its part, at rest (the face, belts, trims)
  @location(3) @interpolate(flat) colA : vec3f,   // the part's colour ...
  @location(4) @interpolate(flat) colB : vec3f,   // ... and its second colour, where split > 0
  @location(5) split : f32,
  @location(6) @interpolate(flat) fx : vec4f,     // on fire, soot, ice, wet
  @location(7) @interpolate(flat) fx2 : vec4f,    // struck flash, gloss, its own number, part
  @location(8) lu : vec2f,                        // sunlit 0..1; how high up the body 0..1 (fire glows most there)
  @location(9) @interpolate(flat) dress : vec4f,  // what is drawn on it: x patterns (bits), y face (bits), z far off 0..1, w skin's share
  @location(10) @interpolate(flat) colC : vec3f,  // a third colour: a vest, a belt, an apron, fur trim, eyebrows
}
// the body's frames (as PeoplePoser has them)
fn pelvisPt(p : vec3f, b : vec4f) -> vec3f { return vec3f(b.y, 0.92 - b.x, 0.0) + rotZ(rotY(p - vec3f(0.0, 0.92, 0.0), b.z), b.w); }
fn pelvisDir(d : vec3f, b : vec4f) -> vec3f { return rotZ(rotY(d, b.z), b.w); }
fn spinePt(p : vec3f, s : vec4f) -> vec3f { let o = vec3f(0.0, 1.0, 0.0); return o + rotX(rotZ(rotY(p - o, s.y), s.z), -s.x); }
fn spineDir(d : vec3f, s : vec4f) -> vec3f { return rotX(rotZ(rotY(d, s.y), s.z), -s.x); }
fn headLoc(p : vec3f, h : vec4f) -> vec3f { let n = vec3f(0.0, 1.50, 0.0); return n + rotX(rotZ(rotY(p - n, h.x), h.z), -h.y); }
fn headDir(d : vec3f, h : vec4f) -> vec3f { return rotX(rotZ(rotY(d, h.x), h.z), -h.y); }
// an arm's point in the chest's frame (wgt 0 upper arm, 1 forearm and hand, between: the elbow)
fn armLoc(v : vec3f, wgt : f32, side : f32, A : vec4f, shrug : f32) -> vec3f {
  let S0 = vec3f(0.21 * side, 1.40, 0.0); let E0 = vec3f(0.21 * side, 1.12, 0.0);
  let S = S0 + vec3f(0.0, shrug, 0.0);
  let up = S + limbTurn(v - S0, A.x, A.y, A.w, side);
  let lo = S + limbTurn(E0 - S0 + rotX(v - E0, A.z), A.x, A.y, A.w, side);
  return mix(up, lo, clamp(wgt, 0.0, 1.0));
}
fn armNrm(n : vec3f, wgt : f32, side : f32, A : vec4f) -> vec3f {
  return mix(limbTurn(n, A.x, A.y, A.w, side), limbTurn(rotX(n, A.z), A.x, A.y, A.w, side), clamp(wgt, 0.0, 1.0));
}
// a direction held in the hand, in the chest's frame: wrist x the hand bent, y the forearm turned about its length
fn handDir(d : vec3f, side : f32, A : vec4f, wrist : vec2f) -> vec3f { return limbTurn(rotX(rotY(rotX(d, wrist.x), wrist.y), A.z), A.x, A.y, A.w, side); }
// two angles packed in one number (see pack2 in folkpose.js)
fn unpack2(x : f32) -> vec2f { let i = i32(x + 0.5); return vec2f(f32(i / 2048), f32(i % 2048)) / 256.0 - 4.0; }
// a leg's point in the pelvis's frame (wgt 0 thigh, 0.5 knee, 1 shin, 2 foot)
fn legLoc(v : vec3f, wgt : f32, side : f32, G : vec4f) -> vec3f {
  let H = vec3f(0.095 * side, 0.92, 0.0); let Kn = vec3f(0.095 * side, 0.50, 0.0); let An = vec3f(0.095 * side, 0.08, 0.0);
  let lo = H + limbTurn(Kn - H + rotX(v - Kn, G.z), G.x, G.y, 0.0, side);
  if (wgt <= 1.0) { let up = H + limbTurn(v - H, G.x, G.y, 0.0, side); return mix(up, lo, wgt); }
  let ft = H + limbTurn(Kn - H + rotX(An - Kn + rotX(v - An, G.w), G.z), G.x, G.y, 0.0, side);
  return mix(lo, ft, wgt - 1.0);
}
fn legNrm(n : vec3f, wgt : f32, side : f32, G : vec4f) -> vec3f {
  let lo = limbTurn(rotX(n, G.z), G.x, G.y, 0.0, side);
  if (wgt <= 1.0) { return mix(limbTurn(n, G.x, G.y, 0.0, side), lo, wgt); }
  return mix(lo, limbTurn(rotX(rotX(n, G.w), G.z), G.x, G.y, 0.0, side), wgt - 1.0);
}
// how much larger than life a person is drawn where a pixel is px metres across (FolkDraw.prepare has the same, for
// the shadows)
fn peopleGrow(px : f32) -> f32 { return 1.0 + smoothstep(0.06, 0.55, px) + 0.35 * smoothstep(0.55, 1.0, px); }
// The cover over the head, one dome reshaped. hat: 10 head cloth with a cord, 11 fur hat, 12 helmet, 13 hood, 14 bonnet,
// 15 turban, 16 a woman's head scarf; flaps: a fur hat's ear flaps down
fn coverShape(p : vec3f, hat : i32, flaps : bool) -> vec3f {
  var q = p;
  if (hat == 11) {
    // a tall fur hat (its ear flaps down, or tied up)
    if (flaps && abs(q.x) > 0.07 && q.z > -0.07 && q.y < 1.66) { q = vec3f(q.x * 1.12, 1.655 - (1.655 - q.y) * 1.25, q.z * 1.05); }
    else { q.y = max(q.y, 1.655); let k = smoothstep(1.66, 1.74, q.y); q = vec3f(q.x * mix(1.15, 1.04, k), 1.655 + (q.y - 1.655) * 1.95, q.z * mix(1.15, 1.04, k)); }
  } else if (hat == 12) {
    q.y = max(q.y, 1.64);
    q = vec3f(q.x * 1.03, 1.63 + (q.y - 1.63) * 1.03, q.z * 1.03);
    q.y += max(q.y - 1.72, 0.0) * 0.9;
  } else if (hat == 15) {
    // wound cloth: a broad, flat-topped crown above the brow
    q.y = max(q.y, 1.672);
    q = vec3f(q.x * 1.2, 1.67 + (q.y - 1.67) * 0.95, q.z * 1.16 + 0.006);
  } else {
    // a cloth, hood, bonnet or scarf: open round the face, falling behind to the shoulders
    if (q.z < -0.03 && q.y < 1.69) {
      let open = select(-0.05, -0.005, hat == 14);
      q.z = max(q.z, open) - select(0.0, 0.07 * smoothstep(1.62, 1.7, q.y), hat == 14);
      q.x *= select(1.06, 1.1, hat == 14);
    }
    if (q.z > 0.03 && q.y < 1.6 && hat != 14) { q = vec3f(q.x * 1.32, select(select(1.44, 1.38, hat == 13), 1.36, hat == 16), q.z * 1.5); }
    if (hat == 16 && q.y < 1.6 && q.z <= 0.03) { q = vec3f(q.x * 1.05, max(q.y - 0.05, 1.5), q.z); }
  }
  return q;
}

@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) pw : vec2f,
  @location(3) i0 : vec4f, @location(4) i1 : vec4f, @location(5) i2 : vec4f, @location(6) i3 : vec4f, @location(7) i4 : vec4f, @location(8) i5 : vec4f,
  @location(9) i6 : vec4f, @location(10) i7 : vec4f, @location(11) i8 : vec4f, @location(12) i9 : vec4f, @location(13) i10 : vec4f, @location(14) i11 : vec4f) -> PVOut {
  var o : PVOut;
  let part = i32(pw.x)${village ? ' % 32' : ''}; let wgt = pw.y;
  let flags = i32(i2.w + 0.5); let kind = flags % 4; let weapon = (flags / 4) % 4; let prop = flags / 16;
  let dist = distance(F.cam.xyz, i0.xyz);
  if (dist > 640.0) { o.pos = hidden(); return o; }
  let scale = max(i1.x, 0.05); let seed = i1.y; let heat = clamp(i1.z, 0.0, 1.0); let frozen = clamp(i2.x, 0.0, 1.0);
  let biome = i32(U.info.x + 0.5);
  let t = F.cam.w;
  let guard = kind == 2 || kind == 3; let child = kind == 1;
  let fork = weapon == 3 && fract(seed * 7.77) < 0.6;
  // how big a pixel is there (m): far off, small parts are left out and the body thickens to stay a pixel or two wide
  let px = dist * F.misc.w;
  let far = smoothstep(0.035, 0.12, px);

  // ---- what this one wears (chosen by PeoplePoser.outfit, packed in i11.w): robe how low the skirt, robe or coat
  // reaches (0 none); hat (1 straw, 2 felt, 10.. see coverShape); hair 0 short, 1 long, 2 a bun, 3 a braid; pat: bits
  // drawn on the body (1 belt, 2 vest, 4 braces, 8 apron, 16 sash, 32 fur trim); face: bits (1 beard, 2 rosy cheeks,
  // 4 moustache)
  let ob = i32(i11.w + 0.5);
  let hat = ob & 31; let hair = (ob >> 5) & 3; let scarf = ((ob >> 7) & 1) == 1; let flaps = ((ob >> 8) & 1) == 1;
  let fem = ((ob >> 9) & 1) == 1; let face = (ob >> 10) & 7; let pat = (ob >> 13) & 63;
  var robes = array<f32, 8>(0.0, 0.07, 0.28, 0.3, 0.36, 0.42, 0.5, 0.1);
  let robe = robes[(ob >> 19) & 7];

  // ---- which parts show
  var show = true;
  if (part == 6) { show = hat == 1 || hat == 2; }
  else if (part == 7) { show = hat >= 10; }
  else if (part == 8) { show = robe > 0.0 || pw.x >= 8388608.0; }
  else if (part == 9) { show = scarf; }
  else if (part == 10) { show = weapon == 1; }
  else if (part >= 11 && part <= 13) { show = weapon == 2; }
  else if (part == 14) { show = fork || prop == 5 || prop == 6; }
  else if (part == 15) { show = weapon == 3 && !fork; }
  else if (part == 16) { show = prop == 1; }
  else if (part == 17) { show = hair > 0; }
  else if (part == 18) { show = far < 0.6; }
  else if (part == 19) { show = far < 0.6 && (hat < 10 || hat == 15 || hat == 14); }
  else if (part == 20) { show = fork; }
  else if (part == 21) { show = prop == 5; }
  else if (part == 22) { show = prop == 6; }
  else if (part == 23) { show = prop == 2 || prop == 3; }
  else if (part == 24) { show = prop == 4; }
  else if (part == 25) { show = weapon == 2 && i6.w > 0.01; }
  if (part == 12 && far > 0.5) { show = false; }
  if (!show) { o.pos = hidden(); return o; }
  // (its own numbers, for colours and build: only for what shows)
  let h1 = hash1(seed * 7.13); let h2 = hash1(seed * 13.7 + 3.0); let h3 = hash1(seed * 3.31 + 7.0);
  let h4 = hash1(seed * 23.9 + 11.0); let h5 = hash1(seed * 5.77 + 17.0); let h6 = hash1(seed * 41.3 + 23.0);

  // ---- reshaping: the build, the hat, the robe's length, the hair, a child's bigger head, a shell of ice
  var q = p0; var nn = n0;
  // (broad or slight in the shoulders, stout or lean at the waist, by its own number)
  if (part == 0 || part == 8) {
    let sh = mix(0.9, 1.1, h5) * select(1.0, 0.93, fem); let st = mix(0.94, 1.16, h6 * h6);
    let kx = mix(mix(1.0, st, smoothstep(0.86, 1.05, q.y) * (1.0 - smoothstep(1.12, 1.3, q.y))), sh, smoothstep(1.2, 1.38, q.y) * (1.0 - smoothstep(1.42, 1.5, q.y)));
    q = vec3f(q.x * kx * select(1.0, 1.06, fem && q.y < 1.02), q.y, q.z * mix(1.0, st, 0.6 * smoothstep(0.86, 1.05, q.y) * (1.0 - smoothstep(1.12, 1.3, q.y))));
  }
  if (part == 7) { q = coverShape(q, hat, flaps); }
  if (part == 8 && wgt > 0.3 && pw.x < 8388608.0) {
    let k = (wgt - 0.25) / 0.75;
    let hy = mix(0.86, robe, k);
    let flare = mix(0.78, 1.0, (0.96 - robe) / 0.86);
    q = vec3f(q.x * mix(1.0, flare, k), hy, q.z * mix(1.0, flare, k));
  }
  if (part == 17) {
    if (hair == 2) { q = vec3f(0.0, 1.68, 0.115) + (q - vec3f(0.0, 1.58, 0.1)) * vec3f(0.55, 0.4, 0.9); }
    else if (hair == 3) { q = vec3f(q.x * 0.32, select(q.y, q.y - (1.6 - q.y) * 0.8, q.y < 1.6), q.z + select(0.0, 0.02, q.y < 1.6)); }
  }
  if (child && (part == 1 || part == 6 || part == 7 || part == 17 || part == 18 || part == 19)) { q = vec3f(0.0, 1.50, 0.0) + (q - vec3f(0.0, 1.50, 0.0)) * 1.18; }
  if (part < 10 || part == 17) { q += nn * frozen * 0.028; }

  // ---- the skeleton: legs and skirt in the pelvis's frame, arms, head and the rest in the chest's
  let side = select(1.0, -1.0, part == 2 || part == 4);
  var lp : vec3f; var ln : vec3f;
  if (part == 2 || part == 3) {
    let G = select(i8, i7, part == 2);
    lp = pelvisPt(legLoc(q, wgt, side, G), i4); ln = pelvisDir(legNrm(nn, wgt, side, G), i4);
  } else if (part == 4 || part == 5) {
    let A = select(i10, i9, part == 4);
    lp = pelvisPt(spinePt(armLoc(q, wgt, side, A, i5.w), i5), i4); ln = pelvisDir(spineDir(armNrm(nn, wgt, side, A), i5), i4);
  } else if (part == 1 || part == 6 || part == 7 || (part >= 17 && part <= 19) || (part == 23 && prop == 2)) {
    var hq = q;
    if (part == 23) { hq = vec3f(q.x, q.y + 1.745, q.z + 0.005); }
    lp = pelvisPt(spinePt(headLoc(hq, i6), i5), i4); ln = pelvisDir(spineDir(headDir(nn, i6), i5), i4);
  } else if (part == 8) {
    // the hem follows the legs as they swing (each side its own leg, the middle both)
    var sq = q;
    if (wgt > 0.2) {
      let ly = clamp(q.y, 0.1, 0.9); let lw = 1.0 - smoothstep(0.42, 0.58, ly);
      let dL = legLoc(vec3f(-0.095, ly, 0.0), lw, -1.0, i7) - vec3f(-0.095, ly, 0.0);
      let dR = legLoc(vec3f(0.095, ly, 0.0), lw, 1.0, i8) - vec3f(0.095, ly, 0.0);
      let d = mix(dL, dR, smoothstep(-0.12, 0.12, q.x));
      let dm = (dL + dR) * 0.5;
      sq += mix(dm, d, 0.6) * smoothstep(0.2, 1.0, wgt);
    }
    lp = pelvisPt(sq, i4); ln = pelvisDir(nn, i4);
    lp.y = max(lp.y, 0.03);            // (a hem rests on the ground when crouching)
  } else if (part == 0) {
    let pl = pelvisPt(q, i4); let ch = pelvisPt(spinePt(q, i5), i4);
    lp = mix(pl, ch, wgt); ln = pelvisDir(mix(nn, spineDir(nn, i5), wgt), i4);
  } else if (part == 23 && prop == 3) {
    // a bucket hangs upright from the right hand
    let grip = pelvisPt(spinePt(armLoc(vec3f(0.21, 0.82, 0.0), 1.0, 1.0, i10, i5.w), i5), i4);
    let bq = vec3f(q.x * 1.05, q.y * 0.85, q.z * 1.05);
    lp = grip + vec3f(bq.x, select(bq.y, 0.27, q.y > 0.22) - 0.3, bq.z); ln = nn;
  } else if (part == 24) {
    // firewood across the right shoulder, front to back
    let lq = vec3f(0.19 + q.y * 0.4, 1.53 + q.y + q.x * 0.12, q.x * 0.9 + q.z * 0.6);
    lp = pelvisPt(spinePt(lq, i5), i4); ln = pelvisDir(spineDir(vec3f(nn.y, nn.y * 0.3, nn.x), i5), i4);
  } else if (part == 25) {
    // the arrow: from the drawing hand through the bow's grip
    let rg = armLoc(vec3f(0.21, 0.82, 0.0), 1.0, 1.0, i10, i5.w); let lg = armLoc(vec3f(-0.21, 0.82, 0.0), 1.0, -1.0, i9, i5.w);
    let ay = normalize(lg - rg + vec3f(0.0, 0.0, -1e-4)); let ax = normalize(cross(ay, vec3f(0.0, 1.0, 0.0)) + vec3f(1e-4, 0.0, 0.0)); let az = cross(ax, ay);
    let th = max(1.0, px * 0.8 / (0.014 * scale));
    lp = pelvisPt(spinePt(rg + ax * q.x * th + ay * q.y + az * q.z * th, i5), i4); ln = pelvisDir(spineDir(ax * nn.x + ay * nn.y + az * nn.z, i5), i4);
  } else if (part >= 10 && part != 13) {
    // held things: each in its own frame (y along it, the hand at 0), turned with the hand that holds it
    let lft = part == 11 || part == 12;
    let sd = select(1.0, -1.0, lft);
    let A = select(i10, i9, lft); let wr = unpack2(select(i11.y, i11.x, lft));
    let grip = armLoc(vec3f(0.21 * sd, 0.82, 0.0), 1.0, sd, A, i5.w);
    let ay = handDir(vec3f(0.0, 0.0, -1.0), sd, A, wr); let az = handDir(vec3f(0.0, 1.0, 0.0), sd, A, wr); let ax = cross(ay, az);
    // (thin shafts stay a pixel or two wide far off)
    let th = select(max(1.0, px * 0.8 / (0.022 * scale)), 1.0, part == 16 || part >= 20);
    var cl = grip + ax * q.x * th + ay * q.y + az * q.z * th;
    if (part == 12 && wgt > 0.5) { cl = mix(cl, armLoc(vec3f(0.21, 0.82, 0.0), 1.0, 1.0, i10, i5.w), i6.w); }
    lp = pelvisPt(spinePt(cl, i5), i4); ln = pelvisDir(spineDir(ax * nn.x + ay * nn.y + az * nn.z, i5), i4);
  } else {
    lp = pelvisPt(spinePt(q, i5), i4); ln = pelvisDir(spineDir(nn, i5), i4);
  }
  // the whole body: knocked over, tumbling, lunging, getting up
  lp = rotX(rotZ(lp, i3.y), i3.x) + vec3f(i3.z, i3.w, i11.z); ln = rotX(rotZ(ln, i3.y), i3.x);
  // far off, larger than life (up to twice as tall where a pixel is half a metre or more: it stays a figure rather
  // than a speck), and thicker (each limb a pixel or so wide)
  let grow = peopleGrow(px);
  var wpos = i0.xyz + toWorld(lp * scale * grow, i0.w);
  let wn = toWorld(ln, i0.w);
  if (part < 10 || part == 17 || part == 23 || part == 24) { wpos += wn * clamp(px * 0.42 - 0.03, 0.0, 0.2); }
  // flames: little tongues licking up off the upper body
  let upper = clamp((p0.y - 0.7) / 0.9, 0.0, 1.0) * select(1.0, 0.0, part >= 10 && part != 17);
  if (heat > 0.02) {
    let fl = 0.5 + 0.5 * sin(t * 13.0 + hash3(p0) * 40.0 + seed * 9.0);
    wpos.y += heat * 0.16 * scale * max(wn.y, 0.0) * max(wn.y, 0.0) * fl * upper;
  }

  // ---- colours (the place's palette: see PEOPLE_PALETTE)
  let skin = mix(U.pal[18].rgb, U.pal[19].rgb, h3);
  var hairC = U.pal[20 + i32(h4 * 3.99)].rgb;
  if (h2 > 0.88 && !child) { hairC = vec3f(0.62, 0.60, 0.58); }      // grey with age
  var top = U.pal[i32(h5 * 5.99)].rgb;
  var bottom = U.pal[6 + i32(h2 * 3.99)].rgb;
  if (kind == 2) { top = U.pal[28].rgb; bottom = U.pal[29].rgb; }
  if (kind == 3) { top = U.pal[31].rgb; bottom = U.pal[29].rgb; }
  top *= 0.9 + 0.2 * h4;
  let dressC = U.pal[10 + i32(h4 * 3.99)].rgb;
  // (the jungle's natives, biome 3: a wrap from the waist (to the shins for the women, over the breast too), bare
  // above it for the men: their top colour is a skin tone or a body paint, see PEOPLE_PALETTE.jungle)
  var robeC = select(top, dressC, biome == 0 || (biome == 1 && fem) || biome == 3);
  var hatC = U.pal[14 + i32(h1 * 3.99)].rgb;
  if (hat == 1) { hatC = U.pal[38].rgb; } else if (hat == 11) { hatC = U.pal[39].rgb * mix(0.45, 1.0, h1 * h1); } else if (hat == 12) { hatC = U.pal[36].rgb; }
  else if (hat == 13) { hatC = select(U.pal[32].rgb, top * 0.85, biome == 2 && kind != 3); } else if (hat == 14) { hatC = U.pal[17].rgb; }
  else if (hat == 16) { hatC = U.pal[24 + i32(h6 * 3.99)].rgb; }
  let scarfC = U.pal[24 + i32(h1 * 3.99)].rgb;
  let fur = U.pal[39].rgb;
  let boots = select(select(U.pal[33].rgb, fur * 0.55, biome == 2), skin * 0.85, biome == 1);
  let leather = U.pal[34].rgb; let wood = U.pal[35].rgb; let metal = U.pal[36].rgb;
  // the third colour: a vest or braces (prairie), the sash (desert), fur (snow); an apron's is cream
  var cC = select(select(U.pal[30].rgb, scarfC, biome == 1), fur, biome == 2);
  if ((pat & 4) != 0) { cC = vec3f(0.12, 0.09, 0.07); }
  let sleeve = select(select(top, robeC, robe > 0.0 && biome != 0), skin, biome == 3);
   var cA = top; var cB = top; var sp = -1.0; var gloss = 0.04;
  switch (part) {
    case 0: { cA = select(top, robeC, ((robe > 0.0 && biome != 0 && biome != 3) || (fem && biome == 0)) || (fem && biome == 3)); cB = select(bottom, robeC, robe > 0.0); sp = 0.955 - p0.y;
              if (fem && biome == 0) { cA = dressC; cB = dressC; } }
    case 1: { cA = skin; cB = hairC; sp = dot(p0 - vec3f(0.0, 1.628, 0.0), normalize(vec3f(0.0, 0.62, 0.78))) - 0.028 - select(0.0, 0.03, h2 > 0.93 && !fem && !child); }
    case 2, 3: { cA = select(bottom, U.pal[6].rgb, biome == 1); cB = boots; sp = select(0.15 - p0.y, 0.4 - p0.y, biome == 2); if (biome == 1) { cB = vec3f(0.3, 0.2, 0.12); sp = 0.025 - p0.y; cA = select(cA, skin, p0.y < 0.17); } }
    case 4, 5: { cA = sleeve; cB = select(skin, select(leather * 0.8, fur * 0.75, h4 < 0.5), biome == 2); sp = 0.872 - p0.y; if (fem && biome == 0) { cA = dressC; } }
    case 6: { cA = hatC; cB = select(leather * 0.7, vec3f(0.55, 0.16, 0.12), hat == 1 && h3 < 0.4); sp = (1.758 - p0.y) - abs(n0.y) * 0.5; }
    case 7: { cA = hatC; cB = hatC * 0.62; sp = select(-1.0, 1.66 - q.y, hat == 11 || hat == 12);
              if (hat == 10) { cB = vec3f(0.07, 0.06, 0.06); sp = 0.013 - abs(q.y - 1.715); }
              if (hat == 15) { cB = hatC * 0.75; sp = sin(q.y * 150.0 + q.x * 30.0 + q.z * 20.0); }
              if (hat == 11) { cB = mix(fur, vec3f(0.9, 0.86, 0.8), 0.5); sp = 1.715 - q.y; }
              if (hat == 13 && biome == 2) { cB = fur; sp = 0.025 - abs(q.z - (-0.045)) - select(1.0, 0.0, q.y < 1.72); }
              gloss = select(0.04, 0.8, hat == 12); }
    case 8: { cA = robeC; cB = select(robeC * 0.62, fur, biome == 2); sp = wgt - 0.86;
              if (biome == 0 && (pat & 8) != 0) { cB = U.pal[2].rgb; sp = -p0.z - 0.07 - wgt * 0.1; }
              if (biome == 1) { cB = scarfC; sp = 0.03 - abs(wgt - 0.9); } }
    case 9: { cA = scarfC; cB = scarfC * 0.65; sp = p0.y - 1.48; if (biome == 2 && !scarf) { cA = fur; } }
    case 10: { cA = wood; cB = metal; sp = p0.y - 1.345; gloss = 0.3; }
    case 11: { cA = U.pal[37].rgb; cB = leather; sp = 0.07 - abs(p0.y); }
    case 12: { cA = vec3f(0.85, 0.82, 0.72); cB = cA; }
    case 13: { cA = leather; cB = select(vec3f(0.95, 0.93, 0.88), vec3f(0.80, 0.18, 0.12), h3 < 0.5); sp = p0.y - 1.40; }
    case 14: { cA = wood; cB = cA; }
    case 15: { cA = wood * 0.75; cB = wood * 0.6; sp = p0.y - 0.45; }
    case 17: { cA = hairC; cB = select(hairC, vec3f(0.7, 0.15, 0.12), hair == 3 && biome == 0); sp = 0.01 - abs(p0.y - 1.4); }
    case 18, 19: { cA = skin; cB = skin; }
    case 20, 21, 22: { cA = metal * 0.75; cB = cA; gloss = 0.35; }
    case 23: { cA = select(vec3f(0.62, 0.34, 0.2), wood * 1.1, prop == 3); cB = select(vec3f(0.85, 0.75, 0.55), metal * 0.6, prop == 3); sp = 0.012 - abs(p0.y - select(0.2, 0.08, prop == 3)); }
    case 25: { cA = vec3f(0.72, 0.6, 0.42); cB = metal; sp = p0.y - 0.695; }
    case 24: { cA = wood * 1.15; cB = vec3f(0.78, 0.66, 0.46); sp = abs(p0.x) - 0.425; }
    default: { cA = vec3f(0.46, 0.44, 0.41); cB = cA; }
  }
  // (far off, colours a little stronger, so a figure stands out from the ground it is on)
  let pop = 1.0 + 0.25 * far;
  o.pos = toClipWhole(wpos, i0.xyz);              // (moved whole by the bend: common.js)
  o.world = wpos; o.nrm = wn; o.loc = select(p0, q, part == 7 || part == 17);
  o.colA = cA * pop; o.colB = cB * pop; o.split = sp; o.colC = cC * pop;
  o.fx = vec4f(heat, clamp(i1.w, 0.0, 1.0), frozen, clamp(i2.y, 0.0, 1.0));
  o.fx2 = vec4f(clamp(i2.z, -1.0, 1.0), gloss, seed, f32(part));
  ${village ? tailoring : ''}
  o.dress = vec4f(f32(pat), f32(face), far, f32(biome));
  o.lu = vec2f(landLit(wpos), upper);
  return o;
}
@fragment fn fs(v : PVOut) -> @location(0) vec4f {
  var base = select(v.colA, v.colB, v.split > 0.0);
  let part = i32(v.fx2.w + 0.5); let pat = i32(v.dress.x + 0.5); let face = i32(v.dress.y + 0.5); let near = v.dress.z < 0.6;
  let l = v.loc;
  ${personPaint}
  if (part == 0 && near) {
    // the body's clothes: a belt, a vest open in front, braces, an apron, a sash, fur trim, an open neck
    let front = l.z < 0.0;
    if ((pat & 2) != 0 && l.y > 0.99 && l.y < 1.42 && !(front && abs(l.x) < 0.04 + (l.y - 1.0) * 0.05)) { base = v.colC; }
    if ((pat & 4) != 0 && l.y > 0.99 && l.y < 1.40 && abs(abs(l.x) - 0.075 + (l.y - 1.2) * 0.03) < 0.017) { base = v.colC; }
    if ((pat & 8) != 0 && front && l.y < 1.3 && l.y > 0.96 && abs(l.x) < 0.11) { base = vec3f(0.9, 0.87, 0.8); }
    if ((pat & 1) != 0 && abs(l.y - 0.975) < 0.022 && (pat & 16) == 0) { base = select(vec3f(0.16, 0.11, 0.07), vec3f(0.85, 0.85, 0.8), (pat & 8) != 0 && front && abs(l.x) < 0.11); }
    if ((pat & 16) != 0 && abs(l.y - 0.98) < 0.035) { base = v.colC; }
    if ((pat & 32) != 0 && front && abs(l.x) < 0.02 && l.y < 1.42) { base = v.colC; }
  }
  if (part == 8 && (pat & 32) != 0 && l.y < 0.6 && abs(l.x) < 0.02 && l.z < 0.0) { base = v.colC; }
  if (part == 1 && near && l.z < -0.05) {
    // the face: eyes, brows, a mouth, cheeks, a beard or moustache
    let ax = abs(l.x);
    let e = vec2f((ax - 0.041) * 1.0, (l.y - 1.641) * 0.8);
    if (dot(e, e) < 0.00022) { base = vec3f(0.035, 0.03, 0.03); }
    else if (abs(l.y - 1.672 + (ax - 0.04) * 0.15) < 0.0075 && abs(ax - 0.042) < 0.026) { base = v.colB * 0.6; }
    else if (abs(l.y - 1.584 - l.x * l.x * 6.0) < 0.0058 && ax < 0.027) { base = vec3f(0.36, 0.13, 0.11); }
    else {
      if ((face & 2) != 0) { let c = vec2f(ax - 0.062, l.y - 1.603); base = mix(base, vec3f(0.92, 0.45, 0.42), 0.4 * (1.0 - smoothstep(0.0, 0.028, length(c)))); }
      if ((face & 1) != 0 && l.y < 1.598 - (0.1 - ax) * 0.05) { base = v.colB; }
      if ((face & 4) != 0 && abs(l.y - 1.596) < 0.008 && ax < 0.04) { base = v.colB; }
    }
  }
  // soot, wet, ice, fire and a struck flash over the part's own colour, then the light
  let pwArt = max(distance(F.cam.xyz, v.world) * F.misc.w, 1e-4);
  var a = base;
  var nP = normalize(v.nrm);
  var gP = v.fx2.y;
  let isClothP = part == 0 || (part >= 2 && part <= 9);
  let isWoodP = part == 10 || part == 11 || part == 14 || part == 15 || part == 24;
  if (${village ? 'isWoodP' : 'isClothP || isWoodP'}) {
    let pUv = vec2f(atan2(l.x, l.z + 1e-4) * 0.65 + l.x * 1.4, l.y * select(2.6, 3.2, isWoodP));
    let ar = artSurface(a, nP, pUv, select(5, 7, isWoodP), pwArt * 2.8, select(0.76, 0.80, isWoodP), select(0.45, 0.48, isWoodP), gP);
    a = ar.alb; nP = ar.nrm; gP = ar.gloss;
  }
  let ch = v.fx.y;
  a = mix(a, a * vec3f(0.50, 0.36, 0.24), smoothstep(0.0, 0.45, ch));
  a = mix(a, vec3f(0.032, 0.03, 0.028), smoothstep(0.3, 1.0, ch) * 0.93);
  a *= 1.0 - 0.38 * v.fx.w;
  a = mix(a, a * vec3f(0.55, 0.32, 0.16), v.fx.x * 0.7);
  a = mix(a, vec3f(0.70, 0.85, 0.98), v.fx.z * 0.72);
  let gloss = gP + v.fx.w * 0.4 + v.fx.z * 1.1;
  let t = F.cam.w;
  let fl = 0.62 + 0.38 * sin(t * 19.0 + v.fx2.z * 50.0 + v.world.y * 7.0) * sin(t * 7.3 + v.fx2.z * 21.0 + v.world.x * 5.0);
  var glow = v.fx.x * vec3f(3.6, 1.2, 0.2) * (0.25 + 0.75 * v.lu.y) * fl;
  let hurt = clamp(v.fx2.x, 0.0, 1.0);
  glow += hurt * vec3f(2.2, 0.22, 0.14);
  a = mix(a, vec3f(1.0, 0.55, 0.5), hurt * 0.35);
  // (stunned by ball lightning, game/powers.js ORB: the struck flash's number below 0; it crackles blue-white)
  let zap = clamp(-v.fx2.x, 0.0, 1.0);
  glow += zap * vec3f(0.9, 1.1, 2.8) * max(sin(t * 47.0 + v.fx2.z * 30.0 + v.world.y * 9.0), 0.0);
  return vec4f(shadeLit(a, nP, v.world, v.lu.x, gloss, glow), 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// Four-legged animals: one mesh whose parts take each kind's sizes from the table (../folk.js, ANIMALS).
// Parts: 0 body, 1 chest (forequarters), 2 hump, 3 neck, 4 head, 5 jaw, 6 ears (weight: side), 7 antlers,
// 8 goat horns, 9 bison horns, 10 ram's horns, 11 beard, 12 mane, 13 tail, 20..23 legs (left fore, right fore,
// left hind, right hind; built down -y from the hip, a unit a bone: weight is how far down, 0..3). Each part is
// built at a unit size and placed here.
// The legs are not swung as stiff sticks: the gait says where each foot is (planted on the ground and left behind as
// the body goes on, or lifted and carried forward), and each leg is bent to reach it (a knee that folds forward, a
// hock that points back), so feet do not slide and the body can bob, pitch, crouch and lie down over them.
export const BEASTS = /* wgsl */`
${HEAD}
${ART_BIND}
${CREATURE_OUT}
// the middle line of a neck bent evenly from angle a0 at its base to a1 at its tip (from upright toward forward)
fn neckLine(a0 : f32, a1 : f32, s : f32, L : f32) -> vec3f {
  let k = a1 - a0;
  if (abs(k) < 0.01) { return vec3f(0.0, cos(a0), -sin(a0)) * s * L; }
  let a = a0 + k * s;
  return vec3f(0.0, (sin(a) - sin(a0)) / k, (cos(a) - cos(a0)) / k) * L;
}
// a tail's: from level backward (0) to hanging straight down (PI/2), g0 at its root and g1 at its tip
fn tailLine(g0 : f32, g1 : f32, s : f32, L : f32) -> vec3f {
  let k = g1 - g0;
  if (abs(k) < 0.01) { return vec3f(0.0, -sin(g0), cos(g0)) * s * L; }
  let g = g0 + k * s;
  return vec3f(0.0, (cos(g) - cos(g0)) / k, (sin(g) - sin(g0)) / k) * L;
}
${fur ? `// which way the surface of a barrel of half sizes h faces at p (xyz), and how near p is to it (w: 1 on it, less outside)
fn barrelBend(p : vec3f, h : vec3f) -> vec4f {
  let r = p / h; let a = max(length(r.xy), 1e-4); let z = abs(r.z);
  let g = vec3f(r.xy / a * 2.4 * pow(a, 1.4), 3.0 * r.z * z * smoothstep(0.2, 0.95, z)) / h;
  return vec4f(normalize(g + vec3f(0.0, 1e-4, 0.0)), exp(-4.5 * max(pow(pow(a, 2.4) + z * z * z, 0.38) - 1.0, -0.2)));
}
` : ''}fn bump(u : f32, c : f32, w : f32) -> f32 { let d = (u - c) / w; let k = max(1.0 - d * d, 0.0); return k * k; }
// a two-boned limb from H reaching for T (z, y: seen from the side), its joint pushed out behind (bulge 1, a hock)
// or ahead (-1, a knee); out of reach, it stretches straight toward T
fn joint2(H : vec2f, T : vec2f, l1 : f32, l2 : f32, bulge : f32) -> vec2f {
  let d = T - H; let len = max(length(d), 1e-4); let u = d / len; let D = min(len, (l1 + l2) * 0.999);
  let ca = clamp((l1 * l1 + D * D - l2 * l2) / (2.0 * l1 * D), -1.0, 1.0);
  return H + l1 * (u * ca + vec2f(-u.y, u.x) * bulge * sqrt(max(1.0 - ca * ca, 0.0)));
}
// the body's own movement: bent along its spine (ends down for bend > 0), pitched (nose up +) about its middle, moved
fn bodyPose(p : vec3f, midY : f32, half : f32, bend : f32, pitch : f32, shift : vec3f) -> vec3f {
  let mid = vec3f(0.0, midY, 0.0);
  return mid + rotX(p - mid, pitch + bend * clamp(p.z / half, -1.0, 1.0)) + shift;
}
fn bodyTurn(n : vec3f, z : f32, half : f32, bend : f32, pitch : f32) -> vec3f { return rotX(n, pitch + bend * clamp(z / half, -1.0, 1.0)); }

@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) pw : vec2f,
  @location(3) c0 : vec4f, @location(4) c1 : vec4f, @location(5) c2 : vec4f, @location(6) c3 : vec4f, @location(7) c4 : vec4f, @location(8) c5 : vec4f) -> CVOut {
  var o : CVOut;
  let part = i32(pw.x + 0.5); let wgt = pw.y;
  let kind = i32(c1.x + 0.5);
  let dist = distance(F.cam.xyz, c0.xyz);
  if (kind < 10 || kind > 20 || kind == 16 || kind == 18 || dist > 1300.0) { o.pos = hidden(); return o; }
  let B = K(kind, 0);    // body: length, height, width, height of its middle
  let C = K(kind, 1);    // forequarters: z, y (from the body's middle), size (of the body's girth), length
  let NK = K(kind, 2);   // neck: base z, base y (from the body's middle), length, radius
  let NA = K(kind, 3);   // neck: angle at base, at tip (from upright toward forward), radius at tip, mane height
  let HD = K(kind, 4);   // head: length, radius, snout (radius at the nose, of the head's), pitch (nose down)
  let LG = K(kind, 5);   // legs: fore hip z, hind hip z, half the spread, thickness
  let LG2 = K(kind, 6);  // legs: fore hip y, hind hip y (from the body's middle), hind foot behind the hip, foot kind
  let TL = K(kind, 7);   // tail: length, radius, droop at root, droop at tip
  let ER = K(kind, 8);   // ears: length, width, out, back
  let HN = K(kind, 9);   // horns: kind (1 antlers, 2 goat, 3 bison, 4 ram), length, -, -
  let C0 = K(kind, 10);  // coat; w: the speed it trots at (m/s)
  let C1 = K(kind, 11);  // second colour; w: pattern (1 pale belly and throat, 2 dark shaggy front, 4 woolly)
  let C2 = K(kind, 12);  // dark (nose, hooves, horns, mane); w: hump height
  let MS = K(kind, 13);  // tail bushiness, beard, wool, rears up (1)
  let SH = K(kind, 14);  // outline: chest drop, belly tuck, withers, rump
  let GT = K(kind, 15);  // gait family, thigh, markings, -
  let horn = i32(HN.x + 0.5); let pat = i32(C1.w + 0.5); let fam = i32(GT.x + 0.5); let mark = i32(GT.z + 0.5);
  let foot = i32(LG2.w + 0.5);
  let seed = c1.w; let spd = max(c1.z, 0.0); let ph = c1.y;
  let tilt = clamp(c2.x, 0.0, 1.0); let act = i32(c2.z + 0.5); let at = clamp(c2.w, 0.0, 1.0);
  let heat = clamp(c3.y, 0.0, 1.0); let frozen = clamp(c4.x, 0.0, 1.0);
  let rise = clamp(c3.w, 0.0, 1.0); let limp = clamp(c5.w, 0.0, 1.0);
  var scale = max(c5.x, 0.05);
  let t = F.cam.w;
  let live = 1.0 - smoothstep(0.1, 0.6, frozen);
  let h1 = hash1(seed * 7.13); let h2 = hash1(seed * 13.7 + 3.0); let h3 = hash1(seed * 3.31 + 7.0);
  let h4 = hash1(seed * 23.9 + 11.0); let h5 = hash1(seed * 5.77 + 17.0);
  var show = true;
  if (part == 2) { show = C2.w > 0.0; }
  else if (part == 7) { show = horn == 1 && h2 < 0.6; }        // stags carry antlers
  else if (part == 8) { show = horn == 2; }
  else if (part == 9) { show = horn == 3; }
  else if (part == 10) { show = horn == 4 && h2 < 0.45; }      // rams
  else if (part == 11) { show = MS.y > 0.0; }
  else if (part == 12) { show = NA.w > 0.0; }
  if (!show) { o.pos = hidden(); return o; }

  // ---- the gait, by speed for its size: walk, then trot (a camel paces, a bear ambles), canter or lope, gallop
  let trotV = C0.w * sqrt(scale);
  let mv = smoothstep(0.05, 0.3 * trotV, spd) * live;
  let r = spd / trotV;
  let wT = smoothstep(0.55, 0.85, r); let wC = smoothstep(1.35, 1.7, r); let wG = smoothstep(2.1, 2.7, r);
  let cyc = ph / (2.0 * PI);
  let legH = B.w + LG2.x;                                       // the fore leg's length, standing (m at size 1)
  // the stride: as folkPhaseRate in ../folk.js, so that a planted foot stays where it was put down
  let stride = legH * (1.25 + 0.85 * spd / sqrt(9.8 * legH * scale));
  let duty = mix(mix(mix(select(0.62, 0.66, fam == 3), select(0.42, 0.5, fam >= 2 && fam <= 3), wT), 0.38, wC), select(0.28, 0.3, fam == 4), wG);
  let lift = mix(mix(mix(0.10, 0.17, wT), 0.2, wC), select(0.22, 0.3, fam == 4), wG) * mv;
  var bodyY = 0.0; var bodyZ = 0.0; var bodyPitch = 0.0; var bend = 0.0; var rear = 0.0;
  {
    // up and down twice a cycle walking and trotting (most at a trot, between the diagonal pairs); rocking once a
    // cycle at a canter and a gallop, nose up as the hind feet land; the back flexing in a lope and bounds
    let two = -cos(4.0 * PI * (cyc - 0.21));
    let one = cos(2.0 * PI * (cyc - 0.12));
    bodyY = mv * legH * (two * mix(0.012, 0.03, wT) * (1.0 - wC) + wC * mix(0.035, 0.06, wG) * -cos(2.0 * PI * (cyc - 0.15)));
    bodyPitch = mv * wC * mix(0.07, 0.10, wG) * one;
    var flex = 0.04;
    if (fam == 1) { flex = 0.24; } else if (fam == 3) { flex = 0.14; } else if (fam == 4) { flex = 0.2; } else if (fam == 2) { flex = 0.07; }
    bend = mv * wC * flex * one;
  }
  var a0 = NA.x; var a1 = NA.y;
  // a nod with each step at a walk and at a gallop (the horse's head swings with its legs), none at a trot
  a0 += mv * (0.05 * (1.0 - wT) * cos(4.0 * PI * (cyc - 0.05)) + 0.10 * wC * cos(2.0 * PI * (cyc - 0.4)));
  a0 += 0.18 * mv * wG * select(1.0, 0.4, fam == 1);            // the neck reaching out at speed
  var headPitch = HD.w - 0.25 * mv * wG; let lk = clamp(c3.x, -1.0, 1.0);
  var neckYaw = -lk * 0.45; var headYaw = -lk * 0.6;
  var jaw = 0.0; var earUp = 0.0; var earBack = 0.35 * mv * wG; var tailUp = 0.0;
  // standing about: the head moves a little, the ears flick, it shifts its weight
  let idle = (1.0 - mv) * live;
  neckYaw += 0.18 * sin(t * 0.31 + seed * 40.0) * idle;
  a0 += 0.05 * sin(t * 0.47 + seed * 20.0) * idle;
  let flick = pow(max(sin(t * 0.9 + seed * 30.0), 0.0), 12.0) * live;
  // where each foot goes, as the gait has it, can be changed by what it does: (z, y) taken from the gait, or set
  // outright (fT: the foot's place, fW: how much of it)
  var foreLift = 0.0; var hindLift = 0.0; var foreFwd = 0.0; var hindBack = 0.0;
  var foldF = 0.0; var foldH = 0.0;                // lying with the legs folded under (0 standing)
  var graze = 0.0;
  // ---- what it is doing
  let ease = smoothstep(0.0, 0.08, at) * (1.0 - smoothstep(0.92, 1.0, at));
  if (act == 1) {                // grazing: the muzzle down to the grass, a fore foot forward, chewing, a step now and then
    let hb = B.w + NK.y;
    let down = acos(clamp((hb - 0.04) / (NK.z + HD.x * 0.75), -1.0, 1.0));
    let ang = PI - down;
    graze = ease * (1.0 - mv);
    let up = smoothstep(0.55, 0.6, fract(at * 3.0 + h1)) * (1.0 - smoothstep(0.7, 0.78, fract(at * 3.0 + h1)));   // a look round now and then
    a0 = mix(a0, mix(ang - 0.12, NA.x - 0.1, up), graze); a1 = mix(a1, mix(ang + 0.12, NA.y, up), graze);
    headPitch = mix(headPitch, mix(1.3, HD.w, up), graze);
    jaw = 0.12 * (0.5 + 0.5 * sin(t * 9.0 + seed * 20.0)) * graze * live * (1.0 - up);
    bodyPitch -= 0.04 * graze; neckYaw *= 1.0 - graze; neckYaw += 0.25 * sin(t * 0.2 + seed * 9.0) * graze;
  } else if (act == 2) {
    if (kind == 11 || kind == 17) {              // wolf, bear: crouch, lunge, bite
      let crouch = smoothstep(0.0, 0.3, at) * (1.0 - smoothstep(0.35, 0.45, at));
      let lunge = smoothstep(0.32, 0.5, at) * (1.0 - smoothstep(0.65, 0.95, at));
      bodyZ = (0.12 * crouch - 0.45 * lunge) * B.x;
      bodyPitch += -0.12 * crouch + 0.12 * lunge; bodyY -= 0.14 * crouch * B.w;
      a0 = mix(a0, 1.4, ease); a1 = mix(a1, 1.45, ease); headPitch = mix(headPitch, -0.05, ease);
      jaw = 0.6 * smoothstep(0.25, 0.45, at) * (1.0 - smoothstep(0.5, 0.56, at)) + 0.35 * smoothstep(0.6, 0.68, at) * (1.0 - smoothstep(0.76, 0.86, at));
      earBack = ease; foreFwd = 0.35 * lunge; foreLift = 0.25 * lunge; neckYaw = 0.0; headYaw = 0.0; tailUp = -0.4 * ease;
    } else if (kind == 12 || kind == 14 || kind == 19) {   // goat, bison, sheep: head down, a stamp, charge, butt
      let low = smoothstep(0.0, 0.3, at) * ease;
      let ram = smoothstep(0.4, 0.55, at) * (1.0 - smoothstep(0.6, 0.9, at));
      a0 = mix(a0, 1.85, low); a1 = mix(a1, 1.95, low);
      headPitch = mix(headPitch, 1.2, low) - 0.8 * ram * smoothstep(0.52, 0.6, at);
      bodyZ = -0.35 * ram * B.x; bodyPitch -= 0.08 * low;
      foreLift = 0.25 * smoothstep(0.1, 0.2, at) * (1.0 - smoothstep(0.25, 0.35, at));
      earBack = 0.6 * low; neckYaw = 0.0; headYaw = 0.0; tailUp = 0.5 * low;
    } else {                                      // horse, deer, camel: a kick with the hind legs
      let kk = smoothstep(0.3, 0.45, at) * (1.0 - smoothstep(0.55, 0.85, at));
      bodyPitch -= 0.22 * kk; hindLift = 0.5 * kk; hindBack = 0.65 * kk;
      a0 += 0.5 * kk; headPitch += 0.25 * kk; earBack = ease;
    }
  } else if (act == 3) {         // startled: up on the hind legs, a leap away, or the head flung up
    let r3 = smoothstep(0.0, 0.25, at) * (1.0 - smoothstep(0.75, 1.0, at));
    if (MS.w > 0.5 && kind != 10) {
      rear = r3 * select(0.75, 1.2, kind == 17);
      foreLift = r3 * 0.5 + 0.12 * r3 * sin(t * 9.0 + seed * 5.0) * live; foreFwd = -0.1 * r3;
      a0 = mix(a0, select(0.2, 0.9, kind == 17), r3); a1 = mix(a1, 0.1, r3); headPitch = mix(headPitch, select(0.45, 0.2, kind == 17), r3);
      tailUp = 0.6 * r3;
    } else if (kind == 10) {     // a deer springs up on all four legs, its white tail raised
      let hop = sin(min(at * 2.0, 1.0) * PI);
      bodyY += hop * 0.45 * B.w; foreLift = 0.35 * hop; hindLift = 0.35 * hop; bend += 0.12 * hop;
      a0 = mix(a0, 0.15, ease); headPitch = mix(headPitch, 0.35, ease); tailUp = 1.4 * ease;
    } else {
      a0 = mix(a0, 0.12, ease); a1 = mix(a1, 0.0, ease); headPitch = mix(headPitch, 0.15, ease);
      bodyY += 0.06 * B.w * sin(min(at * 10.0, PI)) * ease;
    }
    earUp = ease;
  } else if (act == 4) {         // alert: the head high and still, the ears forward, looking at what it heard
    a0 = mix(a0, a0 - 0.35, ease); a1 = mix(a1, a1 - 0.35, ease); headPitch = mix(headPitch, headPitch - 0.2, ease);
    neckYaw += 0.3 * sin(t * 0.9 + seed * 20.0) * ease * live * (1.0 - abs(lk)); headYaw += 0.2 * sin(t * 1.3 + seed * 20.0 + 0.6) * ease * live;
    earUp = ease; tailUp = select(0.0, 0.6, kind == 10) * ease;
  } else if (act == 5) {         // lying down to rest, legs folded under, chewing
    foldF = ease; foldH = ease; jaw = 0.08 * (0.5 + 0.5 * sin(t * 6.0 + seed * 20.0)) * ease * live;
    a0 = mix(a0, NA.x - 0.1, ease);
  }
  // getting up: from lying folded, the fore legs straighten first, then the hind (rise 1 lying .. 0 up)
  foldF = max(foldF, smoothstep(0.45, 0.8, rise)); foldH = max(foldH, smoothstep(0.1, 0.45, rise));
  // fleeing a deer raises its white tail; a horse at the gallop carries its tail high
  tailUp += wG * mv * select(select(0.4, 0.9, kind == 15), 1.2, kind == 10);
  let lie = smoothstep(0.2, 0.9, tilt);
  let above = c0.y - c5.z;
  // thrown: kicking, or limp (not a monkey up a tree: climbing, or sitting out on a bough)
  let air = smoothstep(0.3, 1.2, above) * live * select(1.0, 0.0, kind == 20 && (act == 5 || act == 6));
  // the folded body lies low: front and back each lowered by how folded its legs are
  {
    let low = -(B.w - B.y * 0.55);
    let fd = low * foldF; let hd = low * foldH;
    bodyY += 0.5 * (fd + hd); bodyPitch += (fd - hd) / max(LG.y - LG.x, 0.2);
  }
  // knocked out or thrown limp: the neck and ears hang
  let slack = max(limp, lie * 0.6);
  a0 = mix(a0, 1.75, slack * select(0.5, 1.0, air > 0.5)); a1 = mix(a1, 2.1, slack * 0.7); headPitch = mix(headPitch, 0.9, slack * 0.6);
  earBack = mix(earBack, 0.9, slack);

  // ---- where the part goes, in the body's frame (origin on the ground under its middle), before the body's pose
  var q = p0; var nn = n0;
  var lp = vec3f(0.0); var ln = nn;
  let neckBase = vec3f(0.0, B.w + NK.y, NK.x);
  let tip = neckBase + rotY(neckLine(a0, a1, 1.0, NK.z), neckYaw);
  let hs = vec3f(2.0 * HD.y, 2.0 * HD.y, HD.x);                // the head's own size (it is built 1 long, 0.5 round)
  let hpiv = vec3f(0.0, 0.15, 0.32) * hs;
  let hyaw = neckYaw + headYaw;
  let half = B.x * 0.5;
  var posed = false;                                            // (legs are placed already posed)
  if (part == 0 || part == 1) {
    var sz = vec3f(B.z * 2.0, B.y * 2.0, B.x); var at0 = vec3f(0.0, B.w, 0.0);
    if (part == 1) { sz = vec3f(B.z * 2.0 * C.z, B.y * 2.0 * C.z, C.w); at0 = vec3f(0.0, B.w + C.y, C.x); }
    if (MS.z > 0.0) { q += nn * MS.z * 0.06 * (0.6 + 0.4 * sin(p0.x * 41.0 + p0.y * 37.0 + p0.z * 29.0)); }   // wool, in lumps
    if (part == 0) {
      // its outline: a deep chest, the belly tucked up before the hind legs, withers and rump
      let u = q.z * 2.0;
      if (q.y < 0.0) { q.y *= 1.0 + SH.x * 2.0 * bump(u, -0.45, 0.6) - SH.y * 2.0 * bump(u, 0.42, 0.42); }
      else { q.y *= 1.0 + SH.z * 2.0 * bump(u, -0.6, 0.45) + SH.w * 2.0 * bump(u, 0.62, 0.42); }
    }
    lp = at0 + q * sz; ln = normalize(nn / sz);
  } else if (part == 2) {
    lp = vec3f(0.0, B.w + B.y * 0.32, -0.04 * B.x) + q * vec3f(B.z * 0.42, C2.w, B.x * 0.27); ln = normalize(nn / vec3f(B.z, C2.w * 2.0, B.x * 0.6));
  } else if (part == 3 || part == 12) {
    let sN = clamp(q.y, 0.0, 1.0); let rN = mix(NK.w, NA.z, sN); let al = a0 + (a1 - a0) * sN;
    var off = vec3f(q.x * rN, 0.0, q.z * rN);
    if (part == 12) { off = vec3f(q.x * 0.03, 0.0, rN * 0.75 + q.z * NA.w); }
    lp = neckBase + rotY(neckLine(a0, a1, sN, NK.z) + rotX(off, -al), neckYaw); ln = rotY(rotX(nn, -al), neckYaw);
  } else if (part == 13) {
    let sT = clamp(q.z, 0.0, 1.08);
    let swish = (0.3 * sin(t * 2.1 + seed * 9.0) * (1.0 - 0.6 * mv) + 0.12 * mv * sin(ph)) * live * (1.0 - slack);
    let g0 = TL.z - 0.6 * tailUp - 0.3 * wG * mv; let g1 = TL.w - 0.5 * tailUp - 0.6 * wG * mv;
    let rT = TL.y * (1.0 + MS.x * sin(PI * min(sT, 1.0))) * (1.0 - 0.45 * min(sT, 1.0));
    let gg = g0 + (g1 - g0) * min(sT, 1.0);
    let root = vec3f(0.0, B.w + B.y * (0.22 + 0.5 * SH.w), B.x * 0.47);
    lp = root + rotY(tailLine(g0, g1, min(sT, 1.0), TL.x) + rotX(vec3f(q.x * rT, q.y * rT, max(sT - 1.0, 0.0) * TL.x), gg), swish);
    ln = rotY(rotX(nn, gg), swish);
  } else if (part >= 20) {
    // ---- a leg: where its foot goes, then the leg bent to reach it
    let li = part - 20; let fore = li < 2; let side = select(1.0, -1.0, li == 0 || li == 2);
    let hipY = B.w + select(LG2.y, LG2.x, fore); let hipZ = select(LG.y, LG.x, fore);
    let hip = bodyPose(vec3f(side * LG.z, hipY, hipZ), B.w, half, bend, bodyPitch, vec3f(0.0, bodyY, bodyZ));
    // bones (of the hip's height): upper, cannon, pastern and hoof (or the paw, or a bear's foot), and how the last
    // one stands (radians from upright, the foot ahead of the joint above it)
    var l = select(vec3f(0.58, 0.41, 0.13), vec3f(0.56, 0.33, 0.14), fore);
    var a3 = 0.5;
    if (foot == 1) { l = select(vec3f(0.55, 0.42, 0.12), vec3f(0.55, 0.34, 0.14), fore); a3 = 0.45; }
    else if (foot == 2) { l = select(vec3f(0.56, 0.32, 0.24), vec3f(0.55, 0.35, 0.2), fore); a3 = 1.38; }
    else if (foot == 3) { l = select(vec3f(0.58, 0.40, 0.12), vec3f(0.56, 0.34, 0.12), fore); a3 = 0.75; }
    l *= hipY;
    // the gait: each foot's turn (left fore, right fore, left hind, right hind) in each gait
    let oW = vec4f(0.25, 0.75, 0.0, 0.5);
    var oT = vec4f(0.0, 0.5, 0.5, 0.0);                          // trot: the diagonal pairs
    if (fam == 2) { oT = vec4f(0.0, 0.5, 0.0, 0.5); }            // pace: the pairs on each side
    else if (fam == 3) { oT = vec4f(0.12, 0.62, 0.0, 0.5); }     // amble
    let rot = vec4f(0.5, 0.6, 0.1, 0.0);                         // rotary gallop: hinds right, left; fores left, right
    var oC = vec4f(0.62, 0.36, 0.36, 0.0);                       // canter: a hind, the diagonal pair, the leading fore
    var oG = vec4f(0.6, 0.5, 0.1, 0.0);                          // transverse gallop
    if (fam >= 1 && fam <= 3) { oC = rot; oG = rot; }
    else if (fam == 4) { oG = vec4f(0.55, 0.58, 0.03, 0.0); }    // bounds: the hinds together, then the fores
    let offs = mix(mix(mix(oW, oT, wT), oC, wC), oG, wG);
    let sPh = fract(cyc + offs[li]);
    let home = hipZ + select(LG2.z * hipY, 0.0, fore);
    let S = stride * duty * mv;
    var fz = home; var fy = 0.0;
    var fold = 0.0;
    if (sPh < duty) {
      let u = sPh / duty;
      fz = home + (u - 0.5) * S;
      fold = 0.35 * smoothstep(0.7, 1.0, u) * mv;                // the heel lifts as it pushes off
    } else {
      let v = (sPh - duty) / (1.0 - duty);
      fz = home + (0.5 - smoothstep(0.0, 1.0, v)) * S;
      fy = lift * hipY * pow(sin(PI * v), 0.8) * select(0.75, 1.0, fore);
      fold = sin(PI * pow(v, 0.7)) * mv * select(0.9, 1.7, fore);   // a fore hoof flicks back as the knee folds
    }
    if (graze > 0.0 && li == 0) { fz -= 0.14 * hipY * graze; }
    if (fore) { fy += foreLift * hipY; fz -= foreFwd * hipY; fold += 1.3 * foreLift; }
    else { fy += hindLift * hipY; fz += hindBack * hipY; }
    // folded under, lying: a fore hoof tucked back under the chest, a hind one forward under the belly
    let fo = select(foldH, foldF, fore);
    fz = mix(fz, hipZ + select(-0.42, 0.12, fore) * hipY, fo); fy = mix(fy, 0.0, fo); fold = mix(fold, select(0.6, 1.8, fore), fo);
    var F3 = vec3f(side * LG.z * 0.9, fy, fz);
    // lying on its side the legs stick out stiffly (twitching as it struggles); thrown they kick, or hang limp
    let reachL = l.x + l.y + l.z;
    let wob = sin(t * 7.0 + f32(li) * 1.9) * live;
    let stiff = hip + vec3f(0.0, -0.9 * reachL, select(0.12, -0.18, fore) * hipY + 0.08 * hipY * wob * (1.0 - lie) * step(0.05, tilt));
    F3 = mix(F3, stiff, lie);
    let kick = hip + reachL * vec3f(0.0, -0.75 + 0.1 * sin(t * 11.0 + f32(li) * 1.7), 0.35 * sin(t * 11.0 + f32(li) * 1.7));
    let hang = hip + reachL * vec3f(0.0, -0.8, select(0.15, -0.1, fore) + 0.06 * sin(t * 2.0 + f32(li)));
    F3 = mix(F3, mix(kick, hang, limp), air);
    fold = mix(fold, 0.3, max(lie, air));
    a3 += fold;
    // the bones: the last from the foot up, the other two bent to meet it
    let F2 = vec2f(F3.z, F3.y);
    let J2 = F2 + l.z * vec2f(sin(a3), cos(a3));
    let J1 = joint2(vec2f(hip.z, hip.y), J2, l.x, l.y, select(1.0, -1.0, fore));
    let x0 = hip.x; let x3 = F3.x;
    let P0 = hip; let P1 = vec3f(mix(x0, x3, 0.5), J1.y, J1.x); let P2 = vec3f(mix(x0, x3, 0.85), J2.y, J2.x); let P3 = F3;
    let s = clamp(-q.y, 0.0, 3.0);
    let si = i32(min(floor(s), 2.0)); let f = s - f32(si);
    let d0 = normalize(P1 - P0); let d1 = normalize(P2 - P1); let d2 = normalize(P3 - P2);
    var A = P0; var Bq = P1; var dir = d0; var prev = d0; var next = d1;
    if (si == 1) { A = P1; Bq = P2; dir = d1; prev = d0; next = d2; } else if (si == 2) { A = P2; Bq = P3; dir = d2; prev = d1; next = d2; }
    var tt = dir;
    if (f < 0.15) { tt = normalize(mix(prev, dir, 0.5 + f / 0.3)); } else if (f > 0.85) { tt = normalize(mix(dir, next, (f - 0.85) / 0.3)); }
    // its girth down the leg: a thick thigh or forearm, a bony joint, the slim cannon, a hoof or a paw
    let T = LG.w; let thigh = T * GT.y * select(1.0, 0.8, fore);
    var rr = T;
    if (si == 0) { rr = mix(thigh, T * 1.12, smoothstep(0.0, 0.9, f)); }
    else if (si == 1) { rr = T * (1.06 - 0.2 * sin(PI * f)); }
    else {
      var fr = 1.28; if (foot == 1) { fr = 1.35; } else if (foot == 2) { fr = 1.25; } else if (foot == 3) { fr = 1.8; }
      rr = T * mix(0.92, fr, smoothstep(0.5, 0.9, f));
    }
    if (q.y < -2.999) { rr = 0.0; }
    ${fur ? `// (the leg's root is rounded over, and broad from front to back where the haunch lies on the body)
    let root = 1.0 - smoothstep(0.0, 0.34, s);
    rr *= mix(1.0, 0.42, root * root);
    let broad = 1.0 + 0.30 * (1.0 - smoothstep(0.1, 0.75, s));` : ''}
    let X = vec3f(1.0, 0.0, 0.0); let W = cross(tt, X)${fur ? ' * broad' : ''};
    let rq = vec2f(q.x, q.z) / max(length(vec2f(q.x, q.z)), 1e-4) * step(1e-3, length(vec2f(q.x, q.z)));
    lp = mix(A, Bq, f) + (X * rq.x + W * rq.y) * rr;
    ln = select(normalize(X * rq.x + W * rq.y), tt, length(rq) < 0.5);
    ${fur ? `// (it sinks into the flank as it rises, and takes on the flank's bend of light there)
    let sunk = 1.0 - smoothstep(0.0, 0.62, s);
    lp -= dir * thigh * 0.5 * root; lp.x -= side * thigh * 0.45 * sunk;
    let nb = barrelBend(lp - bodyPose(vec3f(0.0, B.w, 0.0), B.w, half, bend, bodyPitch, vec3f(0.0, bodyY, bodyZ)), vec3f(B.z, B.y, B.x * 0.5));
    ln = normalize(ln + nb.xyz * min(nb.w, 1.0) * 2.2 * (1.0 - smoothstep(0.15, 0.8, s)));` : ''}
    posed = true;
  } else {
    // the head and what grows on it, in the head's own frame (built 1 long, 0.5 round; the snout tapers)
    var hq = q;
    if (part == 4 || part == 5) {
      let tp = mix(1.0, HD.z, clamp((0.12 - q.z) / 0.62, 0.0, 1.0));
      hq = vec3f(q.x * tp, q.y * mix(1.0, tp, 0.7), q.z) * hs;
      if (part == 5) { let hinge = vec3f(0.0, -0.15, 0.05) * hs; hq = hinge + rotX(hq - hinge, -jaw); nn = rotX(nn, -jaw); }
    } else if (part == 6) {
      let side = wgt;
      var e = vec3f(q.x * ER.y, q.y * ER.x, q.z * ER.y * 0.5);
      var en = nn;
      let back = ER.w + earBack * 0.9 - earUp * 0.25 + flick * 0.3;
      let out = ER.z * (1.0 - 0.45 * earUp) + flick * 0.2 + slack * 0.5;
      e = rotZ(rotX(e, back), -side * out); en = rotZ(rotX(en, back), -side * out);
      hq = vec3f(side * 0.30, 0.36, 0.26) * hs + e; nn = en;
    } else if (part >= 7 && part <= 10) {
      hq = vec3f(0.0, 0.40, 0.20) * hs + q * HN.y;
    } else {   // beard
      hq = q * hs;
    }
    lp = tip + rotY(rotX(hq - hpiv, -headPitch), hyaw); ln = rotY(rotX(nn, -headPitch), hyaw);
  }
  ${fur ? `// where parts run into each other they share one bend of light, worked out from the place alone, so no edge shows
  // between them: the barrel, the forequarters and the hump each count by how near their surface is
  if (part <= 3) {
    let nb = barrelBend(lp - vec3f(0.0, B.w, 0.0), vec3f(B.z, B.y, B.x * 0.5));
    let nc = barrelBend(lp - vec3f(0.0, B.w + C.y, C.x), vec3f(B.z * C.z, B.y * C.z, C.w * 0.5));
    var sum = nb.xyz * nb.w + nc.xyz * nc.w;
    if (C2.w > 0.0) {
      let hh = vec3f(B.z * 0.42, C2.w, B.x * 0.27); let rh = (lp - vec3f(0.0, B.w + B.y * 0.32, -0.04 * B.x)) / hh;
      sum += normalize(rh / hh + vec3f(0.0, 1e-4, 0.0)) * exp(-4.5 * max(length(rh) - 1.0, -0.2)) * smoothstep(-0.1, 0.35, rh.y);
    }
    if (part == 3) { sum = ln + sum * 0.8; }
    ln = normalize(sum + ln * 1e-3);
  }` : ''}
  if (!posed) {
    let z0 = lp.z;
    lp = bodyPose(lp, B.w, half, bend, bodyPitch, vec3f(0.0, bodyY, bodyZ)); ln = bodyTurn(ln, z0, half, bend, bodyPitch);
  }
  if (part < 7) { lp += ln * frozen * 0.03; }
  // rearing: about its hind feet
  let hf = vec3f(0.0, 0.0, LG.y);
  lp = hf + rotX(lp - hf, rear); ln = rotX(ln, rear);
  // knocked over: onto its side (the spine stays over its place); tumbling: about its middle
  let mid = vec3f(0.0, B.w, 0.0);
  let fall = tilt * 1.5708 * select(1.0, -1.0, h5 < 0.5);
  lp = mid + rotZ(lp - mid, fall); ln = rotZ(ln, fall);
  lp.y -= (B.w - B.z * 0.5) * (1.0 - cos(fall));
  lp = mid + rotX(rotZ(lp - mid, c2.y), c2.y * 0.5); ln = rotX(rotZ(ln, c2.y), c2.y * 0.5);
  // a monkey on a trunk: turned nose up about where its feet stand, so that they grip the trunk's face before it
  // (game/monkeys.js puts it there; its time: how upright)
  if (act == 6) { let upr = at * 1.5708; lp = rotX(lp, upr); ln = rotX(ln, upr); }
  // far off it is drawn a little bigger, so that a herd still reads as animals from the air and across the plain
  let grow = clamp(dist * F.misc.w * 7.0 / (max(B.x, B.w) * scale), 1.0, 3.2);
  var wpos = c0.xyz + toWorld(lp * scale * grow, c0.w);
  let wn = toWorld(ln, c0.w);
  let upper = clamp((lp.y / max(B.w + B.y * 0.5, 0.1) - 0.4) / 0.8, 0.0, 1.0);
  if (heat > 0.02) {
    let fl = 0.5 + 0.5 * sin(t * 13.0 + hash3(p0 + f32(part)) * 40.0 + seed * 9.0);
    wpos.y += heat * 0.14 * scale * max(wn.y, 0.0) * max(wn.y, 0.0) * fl * upper;
  }

  // ---- colours: the kind's coat, a shade of its own, its markings (a colour may change from facet to facet: the
  // first colour is not blended across a triangle)
  var coat = C0.rgb * (0.88 + 0.24 * h3); var second = C1.rgb; var dark = C2.rgb;
  if (kind == 15) {          // horses: bay, chestnut, black, grey, palomino, dun
    var hc = array<vec3f, 6>(vec3f(0.42, 0.21, 0.10), vec3f(0.60, 0.30, 0.13), vec3f(0.09, 0.08, 0.08), vec3f(0.78, 0.77, 0.74), vec3f(0.84, 0.66, 0.38), vec3f(0.58, 0.47, 0.32));
    var hm = array<vec3f, 6>(vec3f(0.05, 0.04, 0.04), vec3f(0.50, 0.24, 0.10), vec3f(0.05, 0.05, 0.05), vec3f(0.92, 0.92, 0.90), vec3f(0.95, 0.92, 0.82), vec3f(0.12, 0.10, 0.08));
    let i = i32(h1 * 5.99);
    coat = hc[i] * (0.92 + 0.16 * h3); dark = hm[i];
  }
  // goats come in black, brown, white and patched; some sheep are dark-faced
  var patched = false;
  if (kind == 12 && mark == 5) {
    if (h4 < 0.3) { coat = vec3f(0.12, 0.10, 0.09); } else if (h4 < 0.5) { coat = vec3f(0.90, 0.88, 0.83); second = vec3f(0.90, 0.88, 0.83); }
    patched = h4 > 0.72;
  }
  if (kind == 19 && h4 < 0.35) { second = coat; }    // a white-faced sheep
  let blot = hash3(floor(p0 * 3.0 + vec3f(f32(part) * 7.0 + seed * 31.0)));
  if (patched && blot > 0.55 && part != 13) { coat = vec3f(0.90, 0.88, 0.83); }
  var cA = coat; var cB = second; var sp = -1.0; var gloss = 0.04;
  if (part == 0) {
    if (pat == 1) { sp = -(q.y + 0.06); } else if (pat == 2) { cB = second; sp = -(q.z + 0.12); }
    if (mark == 1) { sp = max(sp, min(q.z - 0.36, 0.16 - q.y) * 2.0); }                     // a deer's pale rump
    if (mark == 2) { cA = mix(coat, dark, 0.75 * smoothstep(-0.02, 0.12, q.y) * bump(q.z * 2.0, -0.1, 1.3)); }   // a wolf's saddle
    if (mark == 4) { cA = mix(coat, coat * 1.35, smoothstep(0.05, 0.2, q.y) * smoothstep(0.1, -0.2, q.z)); }   // a bison's cape
    if (mark == 7) { cA = mix(coat, second, 0.7 * smoothstep(0.12, 0.24, q.y)); }           // a bear's grizzled back
    if (mark == 6) { cA = mix(coat, coat * 0.85, smoothstep(0.1, 0.2, q.y)); }
  } else if (part == 1) {
    if (pat == 2) { cA = second; } else if (pat == 1) { sp = -(q.y + 0.1); }
    if (mark == 7 || mark == 4) { cA = mix(cA, select(second, coat * 1.35, mark == 4), smoothstep(0.08, 0.22, q.y)); }
  } else if (part == 2) { cB = coat * 0.82; sp = q.y - 0.7; if (mark == 7) { cA = second; } if (mark == 4) { cA = coat * 1.3; } }
  else if (part == 3) {
    if (pat == 2) { cA = second; } else if (pat == 1) { sp = -q.z - 0.35; }
    if (mark == 2) { cA = mix(coat, dark, 0.4 * smoothstep(0.3, 0.9, q.z)); }
  } else if (part == 4 || part == 5) {
    if (pat == 2 || kind == 19) { cA = second; }
    cB = dark; sp = -(q.z + 0.42);
    if (kind == 13 || kind == 10) { cB = mix(coat, dark, 0.6); }
    if (mark == 2) { cB = second; sp = -(q.y + 0.02); if (q.z < -0.44) { cA = dark; } }      // a pale muzzle and cheeks
    if (mark == 8) { cB = vec3f(0.74, 0.56, 0.46); sp = -(q.z + 0.1); if (q.z < -0.47) { cB = dark; } }   // a monkey's bare face
    if (mark == 7) { cB = mix(coat, second, 0.8); sp = -(q.z + 0.3); }
    if (mark == 3 && h2 < 0.55) { cB = vec3f(0.92, 0.91, 0.88); sp = min(0.11 - abs(q.x), q.y + 0.05) * 3.0; }   // a blaze
    if (mark == 5 && kind == 12 && h4 > 0.5 && h4 < 0.72) { cA = dark; }
  } else if (part == 6) { cA = select(coat, second, pat == 2 || kind == 19); cB = mix(dark, vec3f(0.55, 0.35, 0.32), 0.5); sp = -q.z - 0.04; if (mark == 2) { cB = dark; sp = q.y - 0.6; } }
  else if (part == 7) { cA = vec3f(0.50, 0.40, 0.28); cB = vec3f(0.86, 0.82, 0.70); sp = q.y - 0.75; gloss = 0.1; }
  else if (part >= 8 && part <= 10) { cA = select(dark, vec3f(0.62, 0.56, 0.45), part == 10); cB = cA * 0.7; gloss = 0.15; }
  else if (part == 11) { cA = select(dark, second, pat == 2); if (kind == 12 && mark == 0) { cA = coat; } }
  else if (part == 12) { cA = dark; }
  else if (part == 13) {
    cA = select(coat, dark, kind == 15 || kind == 14); cB = select(dark, second, pat == 1); sp = q.z - 0.72;
    if (kind == 19) { cA = coat; }
    if (mark == 1) { cB = second; sp = -q.y; }                    // a deer's tail: white beneath
    if (mark == 2) { cA = mix(coat, dark, 0.3); cB = dark; sp = q.z - 0.8; }   // a wolf's: a dark tip
  } else if (part >= 20) {
    let s = -q.y;
    cA = select(coat, second, pat == 2 && part < 22); cB = dark; sp = s - select(2.6, 2.7, foot != 0);
    if (foot == 2) { sp = s - 2.85; }
    if (kind == 15) {               // socks
      let sock = hash1(seed * 3.7 + f32(part) * 1.3) < 0.35;
      if (sock) { cB = vec3f(0.92, 0.91, 0.88); sp = s - 1.75; } else { sp = s - 2.62; }
    }
    if (kind == 19) { cA = second; }
    if (mark == 2) { cB = second; sp = s - 1.3; }                 // a wolf's pale lower legs
    if (mark == 5 && kind == 12 && h4 > 0.5 && h4 < 0.72) { cA = dark; }
    if (kind == 10 || kind == 13) { cA = mix(coat, second, 0.25 * smoothstep(1.0, 2.0, s)); }
  }
  // far off a little darker than it is, so the herd stands out from the hazed grass as dark shapes do
  let deep = mix(1.0, 0.62, smoothstep(120.0, 600.0, dist));
  o.pos = toClipWhole(wpos, c0.xyz);
  o.world = wpos; o.nrm = wn; o.loc = q;
  o.colA = cA * deep; o.colB = cB * deep; o.split = sp;
  o.fx = vec4f(heat, clamp(c3.z, 0.0, 1.0), frozen, clamp(c4.y, 0.0, 1.0));
  // (a big cat's rosettes are drawn in the fragment: told by its gloss put 10 lower, near enough to make them out)
  let spots = mark == 9 && dist < 160.0 && part != 5 && part != 6;
  o.fx2 = vec4f(clamp(c4.z, -1.0, 1.0), gloss - select(0.0, 10.0, spots), seed${fur ? ' + 64.0 * select(select(0.0, 1.0, kind == 12 || (kind == 14 && part < 6)), 2.0, kind == 19)' : ''}, f32(part));
  o.lu = vec2f(landLit(wpos), upper);
  return o;
}
${wildlife ? `@fragment fn fs(v : CVOut) -> @location(0) vec4f {
  ${fur ? `let pw = distance(F.cam.xyz, v.world) * F.misc.w;
  let coat = furCoat(v, 1.0 - smoothstep(0.004, 0.022, pw));
  var base = coat.col;` : 'var base = select(v.colA, v.colB, v.split > 0.0);'}
  if (v.fx2.w > 3.5 && v.fx2.w < 4.5) {          // eyes
    let e = vec2f(abs(v.loc.x) - 0.40, v.loc.y - 0.17);
    if (dot(e, e) < 0.006 && v.loc.z > -0.12 && v.loc.z < 0.1) { base = vec3f(0.03, 0.025, 0.02); }
  }
  var w = v;
  if (v.fx2.y < -5.0) {
    // a jaguar's coat: rosettes (dark rings round a middle a shade darker than the coat) on its body and neck, solid
    // spots on its head, legs and tail (cells of jittered points in the part's own unit frame; the nearest point's
    // distance, of the eight cells round it)
    w.fx2.y += 10.0;
    let solid = (v.fx2.w > 3.5 && v.fx2.w < 13.5 && !(v.fx2.w > 11.5 && v.fx2.w < 12.5)) || v.fx2.w > 19.5;
    let P = v.loc * select(vec3f(9.0, 9.0, 5.5), vec3f(7.0, 7.0, 7.0), solid) + vec3f(v.fx2.z * 13.0);
    let b0 = floor(P - 0.5); var best = 9.0;
    for (var k = 0; k < 8; k++) {
      let c = b0 + vec3f(f32(k & 1), f32((k >> 1) & 1), f32((k >> 2) & 1));
      let j = c + 0.5 + (vec3f(hash3(c), hash3(c + 7.1), hash3(c + 3.7)) - 0.5) * 0.6;
      best = min(best, distance(P, j));
    }
    let pale = v.split > 0.0;                      // (the pale belly and throat: fewer, smaller marks)
    var dark = 0.0;
    if (solid) { dark = 1.0 - smoothstep(0.17, 0.21, best); }
    else { dark = smoothstep(0.15, 0.18, best) * (1.0 - smoothstep(0.28, 0.31, best)); if (best < 0.16) { base *= 0.82; } }
    if (pale) { dark *= 1.0 - smoothstep(0.1, 0.2, best); }
    base = mix(base, base * 0.12, dark);
  }
  ${fur ? `let n = normalize(v.nrm);
  base *= mix(0.72, 1.04, smoothstep(-0.75, 0.35, n.y));     // (its own belly and inner legs lie in its shade)
  return creatureShadeN(w, base, n, coat.sheen);` : 'return creatureShade(w, base);'}
}` : `@fragment fn fs(v : CVOut) -> @location(0) vec4f {
  var base = select(v.colA, v.colB, v.split > 0.0);
  var w = v;
  var isEye = false;
  if (v.fx2.w > 3.5 && v.fx2.w < 4.5) {          // eyes with living specular catchlight
    let e = vec2f(abs(v.loc.x) - 0.40, v.loc.y - 0.17);
    let ed2 = dot(e, e);
    if (ed2 < 0.006 && v.loc.z > -0.12 && v.loc.z < 0.1) {
      let glint = smoothstep(0.0014, 0.0002, dot(e - vec2f(0.018, 0.020), e - vec2f(0.018, 0.020)));
      base = mix(vec3f(0.025, 0.020, 0.016), vec3f(0.95, 0.96, 1.0), glint * 0.85);
      isEye = true;
    }
  }
  if (v.fx2.y < -5.0) {
    // a jaguar's coat: rosettes (dark rings round a middle a shade darker than the coat) on its body and neck, solid
    // spots on its head, legs and tail (cells of jittered points in the part's own unit frame; the nearest point's
    // distance, of the eight cells round it)
    w.fx2.y += 10.0;
    let solid = (v.fx2.w > 3.5 && v.fx2.w < 13.5 && !(v.fx2.w > 11.5 && v.fx2.w < 12.5)) || v.fx2.w > 19.5;
    let P = v.loc * select(vec3f(9.0, 9.0, 5.5), vec3f(7.0, 7.0, 7.0), solid) + vec3f(v.fx2.z * 13.0);
    let b0 = floor(P - 0.5); var best = 9.0;
    for (var k = 0; k < 8; k++) {
      let c = b0 + vec3f(f32(k & 1), f32((k >> 1) & 1), f32((k >> 2) & 1));
      let j = c + 0.5 + (vec3f(hash3(c), hash3(c + 7.1), hash3(c + 3.7)) - 0.5) * 0.6;
      best = min(best, distance(P, j));
    }
    let pale = v.split > 0.0;                      // (the pale belly and throat: fewer, smaller marks)
    var dark = 0.0;
    if (solid) { dark = 1.0 - smoothstep(0.17, 0.21, best); }
    else { dark = smoothstep(0.15, 0.18, best) * (1.0 - smoothstep(0.28, 0.31, best)); if (best < 0.16) { base *= 0.82; } }
    if (pale) { dark *= 1.0 - smoothstep(0.1, 0.2, best); }
    base = mix(base, base * 0.12, dark);
  }
  if (isEye) { w.fx2.y = 1.6; }
  let pwF = max(distance(F.cam.xyz, v.world) * F.misc.w, 1e-4);
  var nB = normalize(v.nrm);
  let bPart = i32(v.fx2.w + 0.5);
  var furS = 0.0;
  if (bPart < 7 || bPart > 10) {
    let fUv = vec2f(v.loc.z * 2.8 + v.loc.x * 1.1, v.loc.y * 2.8);
    let ar = artSurface(base, nB, fUv, 4, pwF * 2.8, 0.84, 0.62, w.fx2.y);
    // Rich anatomical underbelly & chest shadow AO + soft velvet backlit fur rim
    let bellyAO = mix(0.60, 1.06, smoothstep(-0.52, 0.38, nB.y));
    base = ar.alb * bellyAO; nB = ar.nrm; furS = 0.36;
  }
  return creatureShadeN(w, base, nB, furS);
}`}
`;

// ---------------------------------------------------------------------------------------------------------------
// Small creatures: birds (parts 0 body, 1 head, 2 beak, 3 tail, 4 inner wing, 5 outer wing, 6 legs; wings and legs:
// weight = side) and rabbits (10 body, 11 head, 12 ears (weight: side), 13 fore legs, 14 hind legs, 15 tail).
export const SMALL = /* wgsl */`
${HEAD}
${ART_BIND}
${CREATURE_OUT}
@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) pw : vec2f,
  @location(3) c0 : vec4f, @location(4) c1 : vec4f, @location(5) c2 : vec4f, @location(6) c3 : vec4f, @location(7) c4 : vec4f, @location(8) c5 : vec4f) -> CVOut {
  var o : CVOut;
  let part = i32(pw.x + 0.5); let side = pw.y;
  let kind = i32(c1.x + 0.5);
  let dist = distance(F.cam.xyz, c0.xyz);
  let bird = kind == 18;
  if ((kind != 16 && kind != 18) || (bird != (part < 10)) || dist > 1300.0) { o.pos = hidden(); return o; }
  let seed = c1.w; let spd = max(c1.z, 0.0); let ph = c1.y;
  let tilt = clamp(c2.x, 0.0, 1.0); let act = i32(c2.z + 0.5); let at = clamp(c2.w, 0.0, 1.0);
  let heat = clamp(c3.y, 0.0, 1.0); let frozen = clamp(c4.x, 0.0, 1.0);
  let biome = i32(U.info.x + 0.5);
  let t = F.cam.w;
  let live = 1.0 - smoothstep(0.1, 0.6, frozen);
  let h1 = hash1(seed * 7.13); let h2 = hash1(seed * 13.7 + 3.0); let h5 = hash1(seed * 5.77 + 17.0);
  let ease = smoothstep(0.0, 0.08, at) * (1.0 - smoothstep(0.92, 1.0, at));
  let lk = clamp(c3.x, -1.0, 1.0);
  let above = c0.y - c5.z;
  var scale = max(c5.x, 0.05);
  // (a bird's kind by place: a raven in the snow, a vulture in the desert, a crow or a hawk on the prairie)
  let hawk = biome == 0 && h2 > 0.6;
  if (bird) { scale *= select(select(1.0, 1.2, hawk), select(1.3, 1.8, biome == 1), biome != 0); }
  var q = p0; var nn = n0;
  var lp = q; var ln = nn;
  var cA = vec3f(0.5); var cB = cA; var sp = -1.0; var gloss = 0.05;
  var mid = vec3f(0.0, 0.15, 0.0);
  if (bird) {
    // (the game says how it flies: c3.w gliding 0..1, c5.w landing (+: wings spread and swept up, tail fanned, legs
    // down) or taking off (-: beating hard))
    let flareP = clamp(c5.w, 0.0, 1.0); let beat = clamp(-c5.w, 0.0, 1.0);
    let fly = max(max(smoothstep(0.15, 0.6, above), smoothstep(2.5, 4.0, spd) * (1.0 - smoothstep(0.0, 0.1, tilt))), max(flareP, beat));
    let glide = clamp(c3.w, 0.0, 1.0) * live;
    // flapping: the downstroke quicker than the upstroke, the outer wing trailing and folding in on the way up;
    // gliding the wings are held a little raised (a vulture's and a hawk's more)
    let wb = sin(ph + 0.45 * cos(ph));
    var flap = mix(1.0 + 0.25 * beat, 0.0, glide) * wb + mix(0.1, select(0.16, 0.26, hawk || biome == 1), glide);
    var outer = mix(0.6, 0.0, glide) * sin(ph - 0.9) - 0.03 * glide;
    flap = mix(flap, 0.95 + 0.3 * sin(t * 15.0 + seed * 20.0), flareP); outer = mix(outer, -0.25, flareP);
    let perch = 1.0 - fly;
    // on the ground: hopping along, pecking
    let hop = abs(sin(ph)) * 0.06 * smoothstep(0.05, 0.4, spd) * perch;
    var pitch = 0.6 * flareP - 0.25 * beat * fly;
    if (act == 1) { pitch = -0.7 * ease * (0.5 + 0.5 * sin(t * 7.0 + seed * 9.0)) * perch; }
    if (part == 4 || part == 5) {
      let sh = vec3f(side * 0.045, 0.19, 0.0); let wr = vec3f(side * 0.25, 0.19, 0.0);
      var w = q;
      if (part == 5) { w = wr + rotZ(q - wr, side * outer * fly); nn = rotZ(nn, side * outer * fly); }
      w = sh + rotZ(w - sh, side * flap * fly);
      nn = rotZ(nn, side * flap * fly);
      // landing, the wings reach forward
      w = sh + rotY(w - sh, side * 0.45 * flareP); nn = rotY(nn, side * 0.45 * flareP);
      // folded: swept back along the body
      let fw = sh + rotY(rotZ((w - sh) * vec3f(0.42, 1.0, 1.0), -side * 0.35), -side * 1.35);
      lp = mix(w, fw, perch); ln = normalize(mix(nn, rotY(rotZ(nn, -side * 0.35), -side * 1.35), perch));
      if (act == 3) { lp = mix(lp, sh + rotZ(w - sh, side * 0.9), ease * perch); }      // startled: wings up
    } else if (part == 6) {
      let tuck = -1.4 * fly * (1.0 - flareP) + 0.5 * flareP;
      lp = vec3f(0.0, 0.11, 0.0) + rotX(q - vec3f(0.0, 0.11, 0.0), tuck);
      ln = rotX(nn, tuck);
    } else if (part == 3) {
      // the tail fanned and lowered to land
      let tb = vec3f(0.0, 0.17, 0.12);
      lp = tb + rotX((q - tb) * vec3f(1.0 + 0.9 * flareP, 1.0, 1.0), -0.5 * flareP); ln = rotX(nn, -0.5 * flareP);
    } else if (part == 1 || part == 2) {
      let hn = vec3f(0.0, 0.2, -0.13);
      lp = hn + rotY(q - hn, -lk * 0.7 + select(0.0, 0.6 * sin(t * 1.4 + seed * 9.0) * ease, act == 4));
      ln = rotY(nn, -lk * 0.7);
    }
    let pv = vec3f(0.0, 0.1, 0.0);
    lp = pv + rotX(lp - pv, pitch); ln = rotX(ln, pitch);
    lp.y += hop;
    mid = vec3f(0.0, 0.16, 0.0);
    // colours: raven black, vulture brown with a pale head, crow black, hawk brown with a pale breast
    var body = vec3f(0.07, 0.07, 0.085); var head = body; gloss = 0.35;
    if (biome == 1) { body = vec3f(0.30, 0.22, 0.16); head = vec3f(0.78, 0.60, 0.52); gloss = 0.05; }
    if (hawk) { body = vec3f(0.42, 0.28, 0.16); head = vec3f(0.48, 0.34, 0.20); gloss = 0.05; }
    // (the jungle's: parrots, scarlet with yellow and blue in the wings, or green with a yellow head, or blue and gold)
    if (biome == 3) {
      gloss = 0.25;
      if (h2 < 0.4) { body = vec3f(0.78, 0.08, 0.06); head = vec3f(0.85, 0.10, 0.07); }
      else if (h2 < 0.75) { body = vec3f(0.08, 0.50, 0.12); head = vec3f(0.92, 0.80, 0.12); }
      else { body = vec3f(0.10, 0.30, 0.78); head = vec3f(0.95, 0.72, 0.12); }
    }
    cA = body;
    if (part == 1) { cA = head; }
    else if (part == 2) { cA = select(vec3f(0.12, 0.11, 0.1), vec3f(0.80, 0.70, 0.25), hawk || biome == 1); }
    else if (part == 6) { cA = select(vec3f(0.12, 0.11, 0.1), vec3f(0.75, 0.65, 0.30), hawk); }
    else if (part == 0 && hawk) { cB = vec3f(0.85, 0.78, 0.66); sp = -(q.y - 0.15); }
    else if (part == 5) { cB = select(body * 0.5, select(vec3f(0.10, 0.28, 0.80), vec3f(0.95, 0.80, 0.15), h2 >= 0.4), biome == 3); sp = abs(q.x) - 0.37; }
    else if (part == 3 && hawk) { cA = vec3f(0.62, 0.30, 0.16); }
  } else {
    // a rabbit bounds (one bound a cycle): the hind legs push off and it flies stretched out, lands on its fore feet
    // one after the other, and the hind legs swing past them to push off again; nibbling, sitting up, thumping
    let go = smoothstep(0.05, 0.4, spd);
    let u = fract(ph / (2.0 * PI));
    let far = clamp(spd / 3.0, 0.5, 1.5);
    let up = sin(PI * clamp((u - 0.15) / 0.55, 0.0, 1.0)) * go * far;
    var pitch = go * 0.32 * sin(2.0 * PI * (u - 0.12));
    let stretch = 1.0 + go * 0.2 * sin(2.0 * PI * (u - 0.2));
    var sit = 0.0;
    if (act == 3 || act == 4) { sit = ease * (1.0 - go); }
    let hindA = go * mix(mix(0.75, -1.05, smoothstep(0.0, 0.3, u)), 0.75, smoothstep(0.6, 0.95, u));
    let foreA = go * (1.0 * smoothstep(0.25, 0.5, u) - 1.6 * smoothstep(0.58, 0.82, u) + 0.6 * smoothstep(0.85, 1.0, u));
    if (part == 10) { lp = vec3f(q.x, q.y, 0.03 + (q.z - 0.03) * stretch); }
    else if (part == 14) {               // hind legs: pushing out back, then swung forward under it
      let hp = vec3f(0.0, 0.09, 0.09 * stretch);
      lp = hp + rotX(q - vec3f(0.0, 0.09, 0.09), -hindA + select(0.0, -0.5 * ease * step(0.5, fract(t * 3.0)), act == 2)); ln = nn;
    } else if (part == 13) {        // fore legs: reaching forward in the air, then sweeping back
      let hp = vec3f(0.0, 0.14, -0.10 * stretch);
      lp = hp + rotX(q - vec3f(0.0, 0.14, -0.10), foreA - 0.6 * sit); ln = nn;
    } else if (part == 15) {        // the tail: flashing white as it runs
      let tb = vec3f(0.0, 0.15, 0.17);
      lp = vec3f(0.0, 0.0, 0.03 + 0.14 * (stretch - 1.0)) + tb + rotX(q - tb, -0.8 * go);
    } else if (part == 11 || part == 12) {
      let hn = vec3f(0.0, 0.22, -0.12);
      var hq = q;
      if (part == 12) {             // ears: up, laid back when running
        let eb = vec3f(side * 0.025, 0.28, -0.12);
        hq = eb + rotZ(rotX(q - eb, 0.9 * go * smoothstep(1.5, 4.0, spd) + 0.2 - 0.3 * sit), -side * 0.15 * (1.0 + 0.5 * sin(t * 2.0 + seed * 9.0) * live));
      }
      var nod = 0.0;
      if (act == 1) { nod = 0.7 * ease; }
      lp = vec3f(0.0, 0.0, -0.13 * (stretch - 1.0)) + hn + rotY(rotX(hq - hn, nod), -lk * 0.6 + select(0.0, 0.7 * sin(t * 1.5 + seed * 9.0) * ease * live, act == 4)); ln = nn;
    }
    // sitting up on the hind legs, about the hind feet
    let hf = vec3f(0.0, 0.0, 0.12);
    lp = hf + rotX(lp - hf, pitch * (1.0 - sit) + 0.95 * sit + select(0.0, -0.25 * ease, act == 1)); ln = rotX(ln, pitch * (1.0 - sit) + 0.95 * sit);
    lp.y += up * 0.13;
    mid = vec3f(0.0, 0.17, 0.0);
    // white in the snow (black ear tips), sandy elsewhere with a white tail
    let coat = select(vec3f(0.60, 0.48, 0.34) * (0.9 + 0.2 * h1), vec3f(0.92, 0.92, 0.94), biome == 2);
    cA = coat;
    if (part == 15) { cA = vec3f(0.94, 0.93, 0.90); }
    else if (part == 12) { cB = select(vec3f(0.75, 0.55, 0.52), vec3f(0.05), biome == 2); sp = select(-q.z - 0.13, q.y - 0.385, biome == 2); }
    else if (part == 11) { cB = vec3f(0.3, 0.2, 0.2); sp = -(q.z + 0.225); }
    else if (part == 10 && biome != 2) { cB = vec3f(0.85, 0.80, 0.72); sp = -(q.y - 0.1); }
  }
  if (part != 4 && part != 5 && part != 3 && part != 12) { lp += ln * frozen * 0.015; }
  // knocked over: onto its side; tumbling about its middle
  let fall = tilt * 1.5708 * select(1.0, -1.0, h5 < 0.5);
  lp = mid + rotZ(lp - mid, fall); ln = rotZ(ln, fall);
  lp.y -= (mid.y - 0.07) * (1.0 - cos(fall));
  lp = mid + rotX(rotZ(lp - mid, c2.y), c2.y * 0.5); ln = rotX(rotZ(ln, c2.y), c2.y * 0.5);
  var wpos = c0.xyz + toWorld(lp * scale, c0.w);
  let wn = toWorld(ln, c0.w);
  if (heat > 0.02) { wpos.y += heat * 0.06 * scale * max(wn.y, 0.0) * (0.5 + 0.5 * sin(t * 13.0 + hash3(p0) * 40.0)); }
  // (far off a bird is drawn at least a few pixels across, so a flock still shows)
  if (bird) { let grow = max(1.0, dist * F.misc.w * 6.0 / (0.9 * scale)); wpos = c0.xyz + (wpos - c0.xyz) * grow; }
  o.pos = toClipWhole(wpos, c0.xyz);
  o.world = wpos; o.nrm = wn; o.loc = q;
  o.colA = cA; o.colB = cB; o.split = sp;
  o.fx = vec4f(heat, clamp(c3.z, 0.0, 1.0), frozen, clamp(c4.y, 0.0, 1.0));
  o.fx2 = vec4f(clamp(c4.z, -1.0, 1.0), gloss, seed, f32(part));
  o.lu = vec2f(landLit(wpos), 0.6);
  return o;
}
${wildlife ? `@fragment fn fs(v : CVOut) -> @location(0) vec4f {
  var base = select(v.colA, v.colB, v.split > 0.0);
  if (v.fx2.w > 10.5 && v.fx2.w < 11.5) {        // a rabbit's eyes
    let e = vec2f(abs(v.loc.x) - 0.042, v.loc.y - 0.245);
    if (dot(e, e) < 0.00018 && v.loc.z > -0.2) { base = vec3f(0.03); }
  }
  return creatureShade(v, base);
}` : `@fragment fn fs(v : CVOut) -> @location(0) vec4f {
  var base = select(v.colA, v.colB, v.split > 0.0);
  if (v.fx2.w > 10.5 && v.fx2.w < 11.5) {        // a rabbit's glossy eyes with catchlight
    let e = vec2f(abs(v.loc.x) - 0.042, v.loc.y - 0.245);
    if (dot(e, e) < 0.00018 && v.loc.z > -0.2) {
      let glint = smoothstep(0.000045, 0.00001, dot(e - vec2f(0.003, 0.004), e - vec2f(0.003, 0.004)));
      base = mix(vec3f(0.025), vec3f(0.95), glint * 0.85);
    }
  }
  let pwS = max(distance(F.cam.xyz, v.world) * F.misc.w, 1e-4);
  var nS = normalize(v.nrm);
  let sPart = i32(v.fx2.w + 0.5);
  var furSm = 0.0;
  if (sPart != 2 && sPart != 6) {
    let sUv = vec2f(v.loc.z * 6.5 + v.loc.x * 2.5, v.loc.y * 6.5);
    let ar = artSurface(base, nS, sUv, 4, pwS * 6.5, 0.76, 0.48, v.fx2.y);
    base = ar.alb * mix(0.76, 1.05, smoothstep(-0.45, 0.35, nS.y)); nS = ar.nrm; furSm = 0.38;
  }
  return creatureShadeN(v, base, nS, furSm);
}`}
`;

// ---------------------------------------------------------------------------------------------------------------
const detailedHomes = homes && villageDetail;
// Houses: one mesh holding every style (and a heap of rubble every house shares); a house shows its own style's
// parts. Each style is built at a size of its own (CANON) and stretched to the house's width, depth and wall height
// (roofs keep their pitch). Vertex: position (m, at the style's own size), part, style (-1: the rubble), zone (how
// its height is stretched), 1 on a roof's top (snow lies there).
// Parts: 0 wall, 1 roof top, 2 roof edge and underside, 3 wood (beams, posts, awning, frames), 4 chimney stone,
// 5 gable, 6 door box, 7 water, 8 rubble heap, 9 rubble planks, 10 rubble posts, 11 well stone, 12 roof cap
export const HOUSES = /* wgsl */`
${HEAD}
${ART_BIND}
${villageMap}
${detailedHomes ? housePalette : ''}
struct HOut {
  ${homes ? (houseTone ? '@location(11) sheet : vec4f,' : '@location(11) sheet : vec3f,') : ''}
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) loc : vec3f,                       // where on the house, m, in its own frame (before damage)
  @location(2) @interpolate(flat) info : vec4f,   // style, part, its own number, damage
  @location(3) @interpolate(flat) fx : vec4f,     // soot, burning, ice, snow on the roof
  @location(4) @interpolate(flat) dims : vec4f,   // width, depth, wall height, yaw
  @location(5) lit : f32,
}
fn canon(style : i32) -> vec3f {
  switch (style) {
    case 0: { return vec3f(6.0, 5.0, 3.0); }
    case 1: { return vec3f(6.0, 5.0, 2.4); }
    case 2: { return vec3f(7.0, 5.5, 2.8); }
    case 3: { return vec3f(9.0, 12.0, 4.0); }
    case 4: { return vec3f(1.8, 1.8, 0.8); }
    case 6: { return vec3f(5.0, 5.0, 1.5); }
    default: { return vec3f(5.5, 5.5, 1.7); }
  }
}
@vertex fn vs(@location(0) p0 : vec3f, @location(1) a : vec4f,
  @location(2) h0 : vec4f, @location(3) h1 : vec4f, @location(4) h2 : vec4f, @location(5) h3 : vec4f) -> HOut {
  var o : HOut;
  let style = i32(h1.w + 0.5); let own = i32(a.y + 100.5) - 100; let part = i32(a.x + 0.5); let zone = i32(a.z + 0.5);
  let dist = distance(F.cam.xyz, h0.xyz);
  // (an awake village's houses: villages wake and sleep by the distance across the land (1100 / 1500 m from the player,
  // to the village's middle), and asleep ones are drawn as far houses; so the cut is across the land too, with room
  // for a house standing off its village's middle and the eye behind the player: seen from high up, no hole is left in
  // the ring of far houses)
  if ((own >= 0 && own != style && a.w < 2.0) || length(h0.xz - F.cam.xz) > 1800.0) { o.pos = hidden(); return o; }
  let W = max(h1.x, 0.5); let D = max(h1.y, 0.5); let Hw = max(h1.z, 0.3);
  let seed = h2.x; let dmg = clamp(h2.y, 0.0, 1.0);
  let d1 = smoothstep(0.05, 0.6, dmg); let d2 = smoothstep(0.5, 1.0, dmg);
  let cn = canon(select(style,own,a.w > 2.0));
  let sx = W / cn.x; let sz = D / cn.y; let sy = Hw / cn.z;
  let rubble = own < 0;
  if (rubble && d2 < 0.01) { o.pos = hidden(); return o; }
  let roof = part == 1 || part == 2 || part == 12;      // (a gable or chimney stretched with the roof is still wall: it breaks)
  if (!rubble && roof && d2 > 0.9) { o.pos = hidden(); return o; }
  var q = vec3f(p0.x * sx, p0.y * sy, p0.z * sz);
  if (zone == 1) { q.y = -h3.z - 0.05; }
  else if (zone == 2) { q.y = Hw + (p0.y - cn.z) * sz; }
  else if (zone == 3) { q.y = Hw + (p0.y - cn.z) * sx; }
  else if (zone == 4) { q.y = p0.y; }
  else if (zone == 7) { q.y = Hw + (p0.y - cn.z); }
  ${eaves ? `else if (zone == 9 && roof) {
    // Bury each raised lip as snow fills the step. Keep the painted
    // surface alone when the supporting roof starts to buckle.
    if (d1 > .01 || h3.y >= .45) { o.pos = hidden(); return o; }
    q.y -= sy * .05 * smoothstep(.0,.45,h3.y);
  }` : ''}
  let rnd = hash3(p0 * 3.7 + vec3f(seed * 17.0, select(f32(part), 0.0, part == 5), 0.0));     // (a gable breaks where its wall does)
  if (rubble) {
    // the heap, its planks and posts: as wide as the house, rising as it comes down
    let flip = select(-1.0, 1.0, seed > 0.5);
    q = vec3f(p0.x * W * flip, p0.y, p0.z * D);
    let heap = clamp(min(W, D) * 0.16, 0.4, 1.6) * d2;
    if (zone == 5) { q.y = p0.y * heap; } else if (zone == 6) { q.y = -h3.z - 0.1; } else { q.y = p0.y * Hw * 0.8 * d2; }
  }
  let loc = q;
  if (a.w > 0.5 && (a.w < 2.0 || roof)) {
    ${packing ? `// More settles on the sheltered eave. Use the same position
    // for coincident vertices so the seams stay shut.
    let slope=clamp(dot(toWorld(q,h0.w).xz,F.wind.xy)*1.8/max(W,D),-1.,1.);
    q.y+=clamp(h3.y,0.,1.)*(.16+.075*slope);`
    : 'q.y += clamp(h3.y, 0.0, 1.0) * 0.14;'}
  }
  ${homes ? `let code=i32(a.w);
  let chart=vec3f(f32(code & 1023)*0.5,f32((code >> 10) & 1023)*0.5,f32(code >> 20));
  ${houseTone ? `// The lighter meshes can span unrelated UV islands. Classify
  // lattice panels on the source corners before interpolating UVs.
  let lattice=chart.z==2. && chart.x>=211. && chart.x<=229. && chart.y>=142. && chart.y<=230.;
  o.sheet=vec4f(chart,select(0.,1.,lattice));` : 'o.sheet=chart;'}` : ''}
  if (!rubble) {
    // damaged: the walls lean and crack, the roof sags in the middle; then all of it comes down to stumps
    let fx = clamp(2.0 * loc.x / W, -1.0, 1.0); let fz = clamp(2.0 * loc.z / D, -1.0, 1.0);
    q.x += d1 * (1.0 - d2) * 0.1 * select(-1.0, 1.0, seed > 0.5) * max(q.y, 0.0);
    if (roof) {
      let inner = (1.0 - fx * fx) * (1.0 - 0.6 * fz * fz);
      q.y = mix(q.y, min(q.y, Hw * (0.75 + 0.2 * rnd)), d1 * inner);
      q.y = mix(q.y, min(q.y, 0.4 + 0.8 * rnd), d2);
    } else if (q.y > 0.05) {
      q.y = mix(q.y, min(q.y, (0.12 + 0.6 * rnd) * min(Hw, 2.2)), d2);
    }
  }
  let wpos = h0.xyz + toWorld(q, h0.w);
  o.pos = toClipWhole(wpos, h0.xyz);
  o.world = wpos; o.loc = loc;
  // Prairie rows can use a lodge in place of a courtyard. The visible
  // model determines both the finish and the shape of a cut through it.
  o.info = vec4f(f32(${detailedHomes ? 'select(style,own,a.w>2.)' : 'style'}), f32(part), seed, dmg);
  o.fx = vec4f(clamp(h2.z, 0.0, 1.0), clamp(h2.w, 0.0, 1.0), clamp(h3.x, 0.0, 1.0), clamp(h3.y, 0.0, 1.0));
  o.dims = vec4f(W, D, Hw, h0.w);
  o.lit = landLit(wpos);
  return o;
}
// (how many metres of wall one pixel spans here, set at the top of fs: stripes, seams and frames finer than about two
// pixels are drawn as their average shade, not as a flicker. Seen from high up the shingles, logs and boards were
// finer than the pixels and crawled in moire bands over every roof as the eye moved; build 1053.)
var<private> pwG : f32 = 0.0;
// a stripe across x, period long, the first share of it (duty) dark: 0 there, 1 elsewhere, and its average where the
// stripes are too fine to draw
fn stripe(x : f32, period : f32, duty : f32) -> f32 {
  return mix(step(duty, fract(x / period)), 1.0 - duty, smoothstep(0.28, 0.65, pwG / period));
}
// a window: a dark pane in a frame (u across the wall, y up; centre, half width, sill, top); 1 frame, 2 glass (the
// frame left out where it is under a pixel)
fn pane(u : f32, y : f32, cu : f32, hw : f32, y0 : f32, y1 : f32) -> f32 {
  let du = abs(u - cu); if (du > hw || y < y0 || y > y1) { return 0.0; }
  if (pwG < 0.06 && (du > hw - 0.07 || y < y0 + 0.07 || y > y1 - 0.07)) { return 1.0; }
  return 2.0;
}
@fragment fn fs(v : HOut) -> @location(0) vec4f {
  // the face's own (flat) normal, toward the eye
  var n = normalize(cross(dpdx(v.world), dpdy(v.world)));
  pwG = max(length(fwidth(v.loc)), 1e-4);
  ${homes ? 'let du=dpdx(v.sheet.xy); let dv=dpdy(v.sheet.xy);' : ''}
  let toEye = F.cam.xyz - v.world;
  if (dot(n, toEye) < 0.0) { n = -n; }
  let style = i32(v.info.x + 0.5); let part = i32(v.info.y + 0.5); let seed = v.info.z; let dmg = v.info.w;
  let W = v.dims.x; let D = v.dims.y; let Hw = v.dims.z;
  let ln = toLocal(n, v.dims.w);
  let L = v.loc;
  let t = F.cam.w;
  let h1 = hash1(seed * 7.13); let h2 = hash1(seed * 13.7 + 3.0);
  // which wall: the front (-z, where the door is), back, or a side; u runs across it
  let frontish = abs(ln.z) > abs(ln.x);
  let u = select(L.z, L.x, frontish);
  let front = frontish && ln.z < 0.0;
  let wallish = abs(ln.y) < 0.5;
  var base = vec3f(0.6); var glowAt = 0.0; var gloss = 0.03;
  let doorU = select((h2 - 0.5) * W * 0.25, 0.0, style == 2);     // (the timber house's porch is over the middle)
  var win = 0.0;
  ${houseTone ? 'var windowLight=0.;' : ''}
  ${homes ? `if (v.sheet.z > 0.5) {
    let paint=localPaint(v.sheet.xy,du,dv,i32(v.sheet.z+0.5));
    let foot=mix(0.48,1.0,smoothstep(-0.12,0.62,L.y));
    ${houseTone ? `// Some wall triangles carry the roof's damage code above
    // mid-height. A single local gradient avoids a diagonal light seam.
    let lip=select(select(1.,.62,style==1 || style==3),.57,style==6);
    let shade=smoothstep(.61,1.,L.y/(Hw*lip))*select(0.,1.,wallish);
    let eaves=vec3f(1.)-shade*vec3f(.32,.29,.23);` :
    'let eaves=select(1.0,1.0-0.22*smoothstep(0.65,1.0,L.y/Hw),wallish && part==0);'}
    base=paint*foot*eaves*(0.91+0.17*h1);
    ${detailedHomes ? houseFinish : ''}
    glowAt=select(0.0,0.85,wallish && L.y>0.4 && L.y<Hw && paint.g<0.07);
  } else {` : ''}
  let stone = vec3f(0.47, 0.45, 0.42) * mix(0.85 + 0.3 * hash1(floor(L.y / 0.22) * 7.0 + floor(u / 0.35 + 0.5 * fract(L.y / 0.44)) * 3.0), 1.0, smoothstep(0.08, 0.16, pwG));
  if (part == 8 || part == 9 || part == 10) {
    // rubble: earth, broken planks, posts; embers glow in it while it burns
    var heap = vec3f(0.34, 0.27, 0.21);
    if (style == 0) { heap = vec3f(0.66, 0.50, 0.36); } else if (style == 4) { heap = vec3f(0.50, 0.48, 0.45); }
    else if (style == 5) { heap = select(vec3f(0.85, 0.82, 0.76), vec3f(0.20, 0.16, 0.14), U.info.x > 0.5 && U.info.x < 1.5); }
    base = heap * (0.8 + 0.4 * hash3(floor(L * 2.5)));
    if (part == 9) { base = select(vec3f(0.42, 0.30, 0.20), vec3f(0.70, 0.54, 0.38), style == 0); }
    if (part == 10) { base = vec3f(0.36, 0.25, 0.16); }
    glowAt = smoothstep(0.55, 0.9, hash3(floor(L * 3.0)));
  } else if (style == 0) {
    // adobe: plaster, mottled, darker low down; small dark windows; a wooden door, beams and awning
    // (about half are whitewashed: a village of them shows on the sand from afar, where bare mud would not)
    base = select(vec3f(0.80, 0.62, 0.44), vec3f(0.90, 0.86, 0.78), h2 > 0.45) * (0.9 + 0.15 * h1) * (0.93 + 0.07 * sin(L.x * 2.1 + L.y * 1.3) * sin(L.z * 1.7 - L.y * 2.3));
    if (L.y < 0.35) { base *= 0.8; }
    if (part == 3) { base = vec3f(0.40, 0.27, 0.16); }
    else if (part == 0 && wallish) {
      if (front) {
        if (abs(u - doorU) < 0.5 && L.y < 1.95) { base = select(vec3f(0.30, 0.18, 0.10), vec3f(0.22, 0.13, 0.08), abs(u - doorU) > 0.43 || L.y > 1.88); glowAt = 0.6; }
        win = max(pane(u, L.y, -W * 0.3, 0.3, 1.25, 1.85), pane(u, L.y, W * 0.3, 0.3, 1.25, 1.85));
      } else { win = pane(u, L.y, 0.0, 0.28, 1.3, 1.85); }
      win = max(win, pane(u, L.y, 0.0, 0.25, Hw + 0.6, Hw + 1.1));
      if (win > 0.0) { base = select(vec3f(0.36, 0.24, 0.14), vec3f(0.05, 0.04, 0.035), win > 1.5); glowAt = 1.0; }
    }
  } else if (style == 1) {
    // log cabin: logs with dark seams (and a little roundness), a steep shingled roof, a stone chimney
    let f = fract(L.y / 0.27);
    base = vec3f(0.46, 0.31, 0.19) * (0.88 + 0.12 * h1) * (0.78 + 0.22 * sin(f * PI));
    if (f < 0.08) { base = vec3f(0.18, 0.12, 0.08); }
    base = mix(base, vec3f(0.46, 0.31, 0.19) * (0.88 + 0.12 * h1) * 0.88, smoothstep(0.08, 0.18, pwG));
    if (part == 0 && wallish) {
      if (front && abs(u - doorU) < 0.45 && L.y < 1.9) { base = vec3f(0.34, 0.21, 0.12) * (0.85 + 0.15 * step(0.5, fract(u * 4.0))); glowAt = 0.6; }
      win = select(pane(u, L.y, 0.0, 0.35, 0.95, 1.6), max(pane(u, L.y, doorU - 1.3, 0.32, 0.95, 1.6), pane(u, L.y, doorU + 1.3, 0.32, 0.95, 1.6)), front);
      if (win > 0.0) { base = select(vec3f(0.55, 0.45, 0.32), vec3f(0.07, 0.08, 0.10), win > 1.5); glowAt = 1.0; }
    }
    if (part == 4) { base = stone; }
  } else if (style == 2) {
    // timber house: painted boards, a stone footing, white trim, a door, framed windows; shingles
    var paint = vec3f(0.86, 0.84, 0.78);
    let pk = i32(h1 * 3.99);
    if (pk == 1) { paint = vec3f(0.60, 0.68, 0.72); } else if (pk == 2) { paint = vec3f(0.84, 0.74, 0.46); } else if (pk == 3) { paint = vec3f(0.62, 0.30, 0.22); }
    base = paint * (0.9 + 0.1 * stripe(L.y, 0.2, 0.08));
    if (part == 0 && wallish) {
      if (L.y < 0.35) { base = stone; }
      if (abs(u) > select(D, W, frontish) * 0.5 - 0.14) { base = vec3f(0.92, 0.91, 0.88); }
      if (front && abs(u - doorU) < 0.5 && L.y < 2.0) { base = select(vec3f(0.48, 0.22, 0.12), vec3f(0.92, 0.91, 0.88), abs(u - doorU) > 0.42 || L.y > 1.92); glowAt = 0.6; }
      win = select(pane(u, L.y, 0.0, 0.42, 1.0, 1.85), max(pane(u, L.y, doorU - W * 0.3, 0.42, 1.0, 1.85), pane(u, L.y, doorU + W * 0.3, 0.42, 1.0, 1.85)), frontish);
      if (win > 1.5 && (abs(u - round(u * 2.0) * 0.5) < 0.0 || abs(L.y - 1.43) < 0.03)) { win = 1.0; }
      if (win > 0.0) { base = select(vec3f(0.92, 0.91, 0.88), vec3f(0.10, 0.13, 0.17), win > 1.5); gloss = select(0.03, 0.5, win > 1.5); glowAt = 1.0; }
    }
    if (part == 5) { base = paint; win = pane(u, L.y, 0.0, 0.3, Hw + 0.5, Hw + 1.05); if (win > 0.0) { base = select(vec3f(0.92, 0.91, 0.88), vec3f(0.1, 0.12, 0.16), win > 1.5); glowAt = 1.0; } }
    if (part == 4) { base = vec3f(0.55, 0.26, 0.18) * (0.85 + 0.15 * stripe(L.y, 0.18, 0.12)); }
    if (part == 3) { base = vec3f(0.42, 0.28, 0.17); }
  } else if (style == 3) {
    // barn: red (or brown) upright boards, white trim, big doors with crossed braces, a loft door; dark roof
    let red = select(vec3f(0.62, 0.17, 0.12), vec3f(0.42, 0.27, 0.16), h1 > 0.7);
    base = red * (0.88 + 0.12 * stripe(u, 0.3, 0.06));
    let white = vec3f(0.92, 0.90, 0.86);
    if ((part == 0 || part == 5) && wallish) {
      if (abs(u) > select(D, W, frontish) * 0.5 - 0.2) { base = white; }
      if (frontish) {
        let dw = W * 0.2; let dh = min(Hw * 0.78, 3.4);
        let du = abs(u); let ry = L.y;
        if (du < dw && ry < dh) {
          let x = du / dw; let y = ry / dh;
          let brace = min(abs(fract(x * 0.5 + 0.0) * 2.0 - y), abs(1.0 - fract(x * 0.5) * 2.0 - y));
          base = select(red * 0.85, white, du > dw - 0.15 || ry > dh - 0.15 || du < 0.05 || brace < 0.06);
          base = mix(base, mix(red * 0.85, white, 0.3), smoothstep(0.08, 0.2, pwG));
          glowAt = 0.7;
        }
        let ly = Hw + 0.4;
        if (du < 0.75 && ry > ly && ry < ly + 1.5) { base = select(red * 0.7, white, du > 0.62 || ry < ly + 0.13 || ry > ly + 1.37); glowAt = 0.8; }
      }
    }
    if (part == 1 || part == 2) { base = select(vec3f(0.28, 0.29, 0.30), vec3f(0.36, 0.24, 0.18), h2 > 0.6); }
    if (part == 12) { base = white; }
  } else if (style == 4) {
    // well: a ring of stones, dark water, wooden posts and a little roof
    base = stone;
    if (part == 7) { base = vec3f(0.04, 0.08, 0.10); gloss = 0.8; }
    if (part == 3) { base = vec3f(0.40, 0.27, 0.16); }
  } else if (style == 6) {
    // the jungle's hut: walls of wattle daubed with red-brown clay, a cone of thatch in ragged rows, a knot of grass at
    // the top, a dark doorway
    let mud = vec3f(0.46, 0.30, 0.19) * (0.85 + 0.25 * hash3(floor(L * vec3f(3.0, 6.0, 3.0))));
    base = mud;
    if (part == 0 && L.y < 0.25) { base = mud * 0.7; }
    let thatch = vec3f(0.55, 0.44, 0.24) * (0.8 + 0.25 * stripe(L.y + 0.094 * sin(atan2(L.z, L.x) * 9.0), 0.3125, 0.5)) * (0.9 + 0.2 * h1);
    if (part == 1) { base = thatch; }
    if (part == 2) { base = thatch * 0.55; }
    if (part == 12) { base = thatch * 0.75; }
    if (part == 6) { base = vec3f(0.08, 0.06, 0.05); }
  } else {
    // tent or yurt: felt (white in the snow, dark goat hair in the desert, canvas elsewhere), a bright band, ropes
    let place = i32(U.info.x + 0.5);
    var felt = vec3f(0.82, 0.78, 0.66);
    if (place == 2) { felt = vec3f(0.88, 0.86, 0.80); } else if (place == 1) { felt = vec3f(0.22, 0.17, 0.14) * (1.0 + 0.25 * stripe(L.y, 0.4545, 0.5)); }
    base = felt;
    let band = select(vec3f(0.62, 0.12, 0.10), vec3f(0.12, 0.22, 0.50), h1 > 0.5);
    if (part == 0 && abs(L.y - Hw * 0.55) < 0.14) { base = band; }
    let fine = 1.0 - smoothstep(0.03, 0.08, pwG);           // (ropes and seams: gone where under a pixel)
    if (part == 0 && (abs(L.y - Hw * 0.2) < 0.025 || abs(L.y - Hw * 0.85) < 0.025)) { base = mix(felt, felt * 0.45, fine); }
    if (part == 1 && fract(atan2(L.z, L.x) * 1.273) < 0.06) { base = mix(felt, felt * 0.55, fine); }
    if (part == 6) { base = vec3f(0.75, 0.28, 0.10) * (0.9 + 0.1 * stripe(L.y, 0.2, 0.5)); glowAt = 0.6; }
    if (part == 12) { base = vec3f(0.42, 0.28, 0.17); }
  }
  // roofs: rows of shingles or boards
  if ((part == 1 || part == 2) && style != 0 && style != 5 && style != 4 && style != 6) {
    var rc = vec3f(0.34, 0.22, 0.17);
    if (style == 1) { rc = vec3f(0.30, 0.25, 0.21); } else if (style == 2 && h2 > 0.5) { rc = vec3f(0.33, 0.33, 0.35); }
    // (each roof weathered its own way, darker or paler, and patched with moss and old shingles in broad patches: from
    // above a village's roofs were one colour, alike as tiles)
    rc *= 0.86 + 0.28 * hash1(seed * 3.31 + 0.7);
    let mossy = smoothstep(0.55, 0.85, sin(v.world.x * 1.7 + seed * 11.0) * sin(v.world.z * 1.3 - seed * 7.0) * 0.5 + 0.5 + 0.2 * sin(v.world.x * 4.1 + v.world.z * 3.3));
    rc = mix(rc, rc * vec3f(0.78, 0.86, 0.70), mossy * 0.6);
    if (style != 3) { base = rc * (0.85 + 0.15 * stripe(L.y, 0.2, 0.12)); }
    if (part == 2) { base *= 0.7; }
  }
  if (style == 4 && part == 1) { base = vec3f(0.38, 0.27, 0.18) * (0.85 + 0.15 * stripe(L.y, 0.15, 0.12)); }
  // (a wall darkens toward its foot and softly under the roof eaves so architecture reads richly grounded & sculpted)
  if (part == 0 && wallish) {
    base *= mix(0.70, 1.0, smoothstep(0.0, 0.9, L.y)) * mix(0.72, 1.0, smoothstep(0.0, 0.52, max(Hw - L.y, 0.0)));
  }
  // Subtle sky reflection glint on dark glass window panes
  if (${village ? 'pwG >= 0.14 && ' : ''}win > 1.5 && part == 0 && wallish) {
    let refl = reflect(-normalize(toEye), n);
    base = mix(base, skyBase(refl) * 0.42 + base * 0.65, 0.55);
    gloss = max(gloss, 0.85);
  }
  // cracks in a damaged wall
  let d1 = smoothstep(0.05, 0.6, dmg);
  if (d1 > 0.0 && part != 8 && part != 9 && part != 10) {
    let cr = abs(sin(u * 2.3 + sin(L.y * 3.1 + seed * 20.0) * 1.4 + seed * 9.0));
    if (cr < 0.05 * d1 && fract(L.y * 0.7 + u * 0.13) < 0.7) { base *= 0.2; }
  }
  // Colab AI Round 2 WorldArt PBR for architecture (Adobe stucco, Cabin timber, Stone masonry, Roof shingles/thatch, Tent cloth!)
  if (${village ? 'pwG < 0.18 && ' : ''}part != 7 && win < 1.5) {
    var hLayer = 7; var hScale = 2.2; var hAlbW = 0.78; var hNrmW = 0.55;
    if (style == 0) { hLayer = select(6, 7, part == 3); hScale = 2.4; }
    else if (style == 4) { hLayer = select(select(8, 7, part == 3), 9, part == 1 || part == 2); hScale = 1.8; }
    else if (style == 5) { hLayer = 5; hScale = 2.0; hNrmW = 0.42; }
    else if (style == 6) { hLayer = select(6, 9, part == 1 || part == 2 || part == 12); hScale = 2.0; }
    else {
      if (part == 1 || part == 2 || part == 12) { hLayer = 9; hScale = 2.2; }
      else if (part == 4 || (style == 2 && part == 0 && wallish && L.y < 0.35)) { hLayer = 8; hScale = 1.9; }
      else { hLayer = 7; hScale = 2.4; }
    }
    let hUv = select(vec2f(L.x, L.z), vec2f(u, L.y), wallish) / hScale;
    let arH = artSurface(base, n, hUv, hLayer, pwG / hScale, hAlbW, hNrmW, gloss);
    base = arH.alb; n = arH.nrm; gloss = arH.gloss;
  }
  ${village ? architecture : ''}
  ${homes ? '}' : ''}
  // soot (and a burning roof blackens), ice, snow on the roof
  let roofish = part == 1 || part == 2 || part == 12;
  let soot = clamp(v.fx.x + select(0.0, v.fx.y * 0.7, roofish), 0.0, 1.0);
  base = mix(base, base * vec3f(0.45, 0.33, 0.24), smoothstep(0.0, 0.5, soot));
  base = mix(base, vec3f(0.035, 0.03, 0.028), smoothstep(0.35, 1.0, soot) * 0.9);
  base = mix(base, vec3f(0.72, 0.85, 0.97), v.fx.z * 0.7); gloss += v.fx.z * 0.9;
  let snowy = v.fx.w * smoothstep(0.3, 0.6, n.y) * select(0.0, 1.0, roofish || (style == 0 && part != 8));
  ${packing ? `let cap=clamp(snowy*(1.03-.23*dot(n.xz,F.wind.xy)),0.,1.);
  base=mix(base,vec3f(.82,.90,1.)*(.93+.07*n.y),cap);`
  : 'base = mix(base, vec3f(0.92, 0.94, 0.97), clamp(snowy * (1.2 - 0.4 * hash3(floor(v.world * 2.0))), 0.0, 1.0));'}
  // burning: the windows and door glow orange and flicker; a heap's embers glow
  let fl = 0.6 + 0.4 * sin(t * 17.0 + seed * 30.0 + L.x * 2.0) * sin(t * 6.3 + L.y * 3.0);
  let glow = v.fx.y * glowAt * fl * vec3f(3.0, 1.1, 0.22)${houseTone ? ' + windowLight*vec3f(1.08,.455,.132)' : ''};
  return vec4f(shadeLit(base, n, v.world, v.lit, gloss, glow), 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// Thrown things: arrows, spears, stones, burning arrows (parts 0 shaft, 1 head, 2 feathers, 3 stone, 4 flame), built
// along y with the middle at 0; they point the way they fly. Thin ones stay a pixel or two wide far off.
export const SHOTS = /* wgsl */`
${HEAD}
struct SOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) nrm : vec3f,
  @location(2) @interpolate(flat) col : vec4f,    // colour; w: 1 a flame (it glows, unlit)
  @location(3) @interpolate(flat) vis : f32,
}
@vertex fn vs(@location(0) p0 : vec3f, @location(1) n0 : vec3f, @location(2) pw : vec2f, @location(3) s0 : vec4f, @location(4) s1 : vec4f) -> SOut {
  var o : SOut;
  let part = i32(pw.x + 0.5); let kind = i32(s0.w + 0.5);
  let dist = distance(F.cam.xyz, s0.xyz);
  var show = s1.w >= 0.05 && dist < 400.0;
  if (kind == 2) { show = show && part == 3; } else { show = show && part != 3 && (part != 2 || kind != 1) && (part != 4 || kind == 3); }
  if (!show) { o.pos = hidden(); return o; }
  let spear = kind == 1;
  let px = dist * F.misc.w;
  var q = p0;
  var col = vec4f(0.55, 0.42, 0.28, 0.0);
  if (part == 3) {
    // a stone, turning as it goes (its turn follows where it is, so it stops when it lands)
    let spin = s0.x * 2.1 + s0.z * 1.7 + s0.y * 2.9;
    q = rotY(rotX(q, spin), spin * 0.7) * max(0.09, px * 1.5);
    col = vec4f(0.47, 0.44, 0.41, 0.0);
  } else {
    let len = select(1.0, 2.6, spear);
    let r = max(select(0.008, 0.022, spear), px * 0.9);
    q = vec3f(q.x * r, q.y * len, q.z * r);
    if (part == 1) { col = select(vec4f(0.26, 0.25, 0.24, 0.0), vec4f(0.42, 0.42, 0.44, 0.0), spear); }
    else if (part == 2) { col = vec4f(0.85, 0.22, 0.15, 0.0); q = vec3f(p0.x * max(0.008, px * 0.9), p0.y, p0.z * max(0.008, px * 0.9)); }
    else if (part == 4) {
      let fl = 0.8 + 0.3 * sin(F.cam.w * 23.0 + s0.x * 9.0);
      q = vec3f(p0.x, p0.y - 0.42, p0.z) * max(0.05, px * 2.0) * fl + vec3f(0.0, 0.40, 0.0);
      col = vec4f(3.0, 1.3, 0.3, 1.0);
    }
    if (spear && part == 0) { col = vec4f(0.45, 0.32, 0.20, 0.0); }
  }
  let Y = normalize(s1.xyz + vec3f(0.0, 1e-5, 0.0));
  let up = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(Y.y) > 0.95);
  let X = normalize(cross(Y, up)); let Z = cross(X, Y);
  let wpos = s0.xyz + X * q.x + Y * q.y + Z * q.z;
  o.pos = toClipWhole(wpos, s0.xyz);
  o.world = wpos; o.nrm = X * n0.x + Y * n0.y + Z * n0.z;
  o.col = col; o.vis = s1.w;
  return o;
}
@fragment fn fs(v : SOut) -> @location(0) vec4f {
  // fading out: fewer and fewer of its pixels are drawn
  if (v.vis < 0.999 && fract(sin(dot(floor(v.pos.xy), vec2f(12.9898, 78.233))) * 43758.5453) > v.vis) { discard; }
  if (v.col.w > 0.5) { return vec4f(v.col.rgb, 1.0); }
  return vec4f(shadeLit(v.col.rgb, normalize(v.nrm), v.world, landLit(v.world), 0.1, vec3f(0.0)), 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// Soft dark blobs on the ground under creatures (round) and houses (a rounded rectangle), lying over the land's
// own height so they follow a slope (vertices 0-53), and the shadow each casts away from the sun (54-107: the same
// shape drawn out along the sun's way by the caster's height). Instance: x, z, the caster's height (m), yaw | half
// length (along yaw), half width, darkness, shape (0 round, 1 a rounded rectangle).
export const SHADOWS = /* wgsl */`
${HEAD}
struct BOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) @interpolate(flat) k : vec4f, @location(2) t : f32 }
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) s0 : vec4f, @location(1) s1 : vec4f) -> BOut {
  var o : BOut;
  let thrown = vid >= 54u;
  let qd = (vid % 54u) / 6u; let cr = vid % 6u;
  var off = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(0u, 1u));
  let ij = vec2u(qd % 3u, qd / 3u) + off[cr];
  let uv = vec2f(ij) / 3.0 * 2.0 - 1.0;
  let lx = uv.x * s1.y; let lz = uv.y * s1.x;
  let c = cos(s0.w); let s = sin(s0.w);
  let rel = vec2f(c * lx - s * lz, s * lx + c * lz);
  var xz = s0.xy + rel;
  var dark = s1.z; var t = 0.0; var lift = 0.06;
  if (thrown) {
    // the shadow it casts: the footprint drawn out away from the sun, by as much as it stands tall (at most three times
    // that, the sun low); none with the sun near the horizon, nor where the caster already stands in the land's or a
    // cloud's shadow (that would be dark twice over)
    let sd = F.sunDir.xyz; let h = s0.z;
    let foot = vec3f(s0.x, fieldBilinear(tH, s0.xy).x + 0.3, s0.y);
    ${crispGround ? `// (what the shadow takes away is the sun's part of the light there, against the sky's that stays: under a thin
    // cloud or a low sun it pales, and does not vanish while the traveller's own still shows)
    let sunny = smoothstep(0.04, 0.22, sd.y) * landLit(foot) * cloudShadow(foot);
    dark = min(s1.z * 1.75, 0.62) * sunny * 1.6 / (0.6 + sunny);` : `let strength = smoothstep(0.05, 0.3, sd.y) * landLit(foot) * cloudShadow(foot);
    dark = min(s1.z * 1.5, 0.55) * strength;`}
    if (dark < 0.01 || h < 0.05) { o.pos = hidden(); return o; }
    var sv = -sd.xz / max(sd.y, 0.25) * h;
    let L = length(sv); if (L > 3.0 * h) { sv *= 3.0 * h / L; }
    // (t: 0 on the side toward the sun, 1 on the far side; the vertices move by that share of the way)
    let away = sv / max(length(sv), 1e-4);
    let reach = s1.y * abs(c * away.x + s * away.y) + s1.x * abs(-s * away.x + c * away.y);
    t = clamp(0.5 + 0.5 * dot(rel, away) / max(reach, 1e-3), 0.0, 1.0);
    xz += sv * t;
    ${crispGround ? '// (a long one is a few flat pieces: over a rounded hill they would dip under the land)\n    lift += min(0.013 * length(sv), 0.5);' : ''}
  }
  let gy = fieldBilinear(tH, xz).x;
  let sw = vec3f(xz.x, gy + select(0.04, lift, thrown), xz.y);
  dark *= 1.0 - cloudsBetween(sw, distance(F.cam.xyz, sw)).a;
  o.pos = toClip(sw);
  o.pos.z *= 1.004;            // (a little toward the eye, so the land's own triangles do not cut it)
  o.uv = uv; o.k = vec4f(dark, s1.w, select(0.0, 1.0, thrown), 0.0); o.t = t;
  return o;
}
@fragment fn fs(v : BOut) -> @location(0) vec4f {
  var r = length(v.uv);
  if (v.k.y > 0.5) { let a = abs(v.uv); r = pow(pow(a.x, 4.0) + pow(a.y, 4.0), 0.25); }
  var k = 1.0 - smoothstep(select(0.15, 0.55, v.k.y > 0.5), 1.0, r);
  k *= k;
  // (a cast shadow: a firmer edge, paler toward its far end)
  if (v.k.z > 0.5) { k = (1.0 - smoothstep(select(0.5, 0.75, v.k.y > 0.5), 1.0, r)) * (1.0 - ${crispGround ? '0.25' : '0.4'} * v.t); }
  let a = v.k.x * k;
  return vec4f(0.0, 0.0, 0.0, a);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// Marks over heads: "?" (puzzled, yellow), "!" (alarmed, white), "!" (angry, red), three stars circling a head
// (knocked out). Cards that face the eye, drawn as shapes, bright and unlit, with a dark rim so they read against
// sky or snow. Instance: x, y, z (the card's middle), size (m) | kind, how strongly 0..1, its own number, the radius
// the stars circle at.
export const MARKS = /* wgsl */`
${HEAD}
struct MOut { @builtin(position) pos : vec4f, @location(0) uv : vec2f, @location(1) @interpolate(flat) k : vec4f }
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) m0 : vec4f, @location(1) m1 : vec4f) -> MOut {
  var o : MOut;
  let card = vid / 6u; let cr = vid % 6u;
  let kind = i32(m1.x + 0.5);
  if (kind != 4 && card > 0u) { o.pos = hidden(); return o; }
  var off = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
  let uv = off[cr];
  var centre = m0.xyz; var sz = m0.w;
  if (kind == 4) {
    let ang = F.cam.w * 3.2 + f32(card) * 2.094 + m1.z * 6.28;
    centre += vec3f(cos(ang) * m1.w, 0.06 * sin(ang * 2.0), sin(ang) * m1.w);
    sz *= 0.42;
  }
  let p = centre + (F.camRight.xyz * uv.x + F.camUp.xyz * uv.y) * sz * 0.5;
  o.pos = toClip(p);
  o.pos.z *= 1.002;
  o.uv = uv * vec2f(1.0, 1.0); o.k = vec4f(f32(kind), m1.y, 0.0, 0.0);
  return o;
}
fn seg(p : vec2f, a : vec2f, b : vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
fn star5(p0 : vec2f, r : f32, rf : f32) -> f32 {
  let k1 = vec2f(0.809016994375, -0.587785252292); let k2 = vec2f(-k1.x, k1.y);
  var p = vec2f(abs(p0.x), p0.y);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x); p.y -= r;
  let ba = rf * vec2f(-k1.y, k1.x) - vec2f(0.0, 1.0);
  let h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
@fragment fn fs(v : MOut) -> @location(0) vec4f {
  let kind = i32(v.k.x + 0.5); let p = v.uv;
  var d = 1.0; var col = vec3f(1.0);
  if (kind == 1) {
    // "?": a hook round to the right and down to the middle, and a dot
    let c = vec2f(0.0, 0.36); let q = p - c; let r = 0.30;
    let ang = atan2(q.y, q.x);
    var dh = abs(length(q) - r);
    if (ang < -0.9 && ang > -2.9) { dh = 1.0; }
    let e = c + r * vec2f(cos(-0.9), sin(-0.9));
    dh = min(dh, min(length(q - r * vec2f(cos(-2.9), sin(-2.9))), seg(p, e, vec2f(0.0, -0.18))));
    d = min(dh - 0.115, length(p - vec2f(0.0, -0.56)) - 0.14);
    col = vec3f(2.2, 1.75, 0.25);
  } else if (kind == 2 || kind == 3) {
    // "!": a bar and a dot
    d = min(seg(p, vec2f(0.0, -0.12), vec2f(0.0, 0.66)) - mix(0.10, 0.16, clamp((p.y + 0.12) / 0.78, 0.0, 1.0)), length(p - vec2f(0.0, -0.56)) - 0.15);
    col = select(vec3f(2.4, 2.4, 2.3), vec3f(2.6, 0.35, 0.22), kind == 3);
  } else {
    d = star5(p * 1.1, 0.75, 0.45) / 1.1;
    col = vec3f(2.4, 2.1, 0.6);
  }
  let w = max(fwidth(d), 0.02);
  let fill = 1.0 - smoothstep(-w, w, d);
  let rim = 1.0 - smoothstep(0.1 - w, 0.1 + w, d);
  let a = rim * clamp(v.k.y, 0.0, 1.0);
  let c = mix(vec3f(0.06, 0.05, 0.05), col, fill / max(rim, 0.001));
  return vec4f(c * a, a);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// Villages seen from afar, and what lies round every village: the houses of villages not awake (a box and a roof
// each, from the village's layout), the trodden ground, paths, roads, fields, pastures and gardens laid on the land,
// fences, and chimney smoke rising. All of it stands on the land as drawn: the window's own heights inside it, the
// coarse world's beyond (as landAt does in painted.js), so it needs the coarse world too (binding 4).
const VILLAGE_HEAD = /* wgsl */`
${HEAD}
@group(1) @binding(4) var tWorld : texture_2d<u32>;
@group(1) @binding(5) var tV : texture_2d<f32>;       // water: velocity x, z, ice, depth
@group(1) @binding(6) var tL : texture_2d<f32>;       // sand, snow, leaves, ash
@group(1) @binding(7) var tS : texture_2d<f32>;       // wetness, temperature, fuel, fire
@group(1) @binding(8) var tX : texture_2d<f32>;       // char, ...
@group(1) @binding(9) var tNoise : texture_2d<f32>;   // four tiling noises (for the made-up relief beyond the window)
@group(1) @binding(10) var sTri : sampler;
${LAND_WGSL}
// the height of the land as the terrain draws it (painted.js's own landAt: the window's heights inside, the coarse
// world's beyond with the relief the terrain adds there)
fn groundY(xz : vec2f) -> f32 { return landAt(xz); }
// in the land's shadow (only known inside the window)
fn vLit(w : vec3f) -> f32 { return select(1.0, landLit(w), outsideBy(w.xz) < -8.0); }
`;

// Houses of villages not awake, seen from afar: walls and a roof (pitched, flat, or a cone as a pyramid) and a
// chimney, in each style's colours (as HOUSES has them), standing on the land as drawn. Far off a house is drawn a
// little larger than it is (up to three times), so a village still shows as a cluster of roofs a few pixels across
// instead of vanishing between them. Vertex: x, y, z, part (0 wall: x, z corners +-1, y 0 foot, 1 top; 1 roof:
// y 0 an eave corner (x, z), 1 the ridge's end (x); 2 chimney: a unit box). Instance: x, -, z, yaw | width, depth,
// wall height, style | its own number, snow on the roof, soot, - | chimney x, z (in its frame), top y, -
export const FAR_HOUSES = /* wgsl */`
${VILLAGE_HEAD}
${detailedHomes && sameHomes ? housePalette : ''}
struct FOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) @interpolate(flat) col : vec3f,
  @location(2) @interpolate(flat) info : vec4f,   // part, snow on the roof, soot, -
}
@vertex fn vs(@location(0) a : vec4f, @location(1) h0 : vec4f, @location(2) h1 : vec4f, @location(3) h2 : vec4f, @location(4) h3 : vec4f) -> FOut {
  var o : FOut;
  ${detailedHomes && sameHomes ? `// Same seeded house choice as HomeRows.sort.
  let original = i32(h1.w + .5);
  let style = select(original, 1, original == 2 && fract(h2.x * 7.13) > .53);` : 'let style = i32(h1.w + 0.5);'}
  let part = i32(a.w + 0.5);
  var W = h1.x; var D = h1.y; var Hw = h1.z; var yaw = h0.w;
  // the roof's shape: how high its ridge rises, how far it reaches past the walls, how long the ridge is (half)
  var rise = 0.0; var over = 0.0; var ridge = 0.0;
  if (style == 1) { rise = 2.8 * D / 5.0; over = 0.4; ridge = W * 0.5 + 0.35; }
  else if (style == 2) { rise = 2.1 * D / 5.5; over = 0.45; ridge = W * 0.5 + 0.35; }
  else if (style == 3) { yaw += PI * 0.5; let t = W; W = D; D = t; rise = 3.3 * D / 9.0; over = 0.4; ridge = W * 0.5 + 0.4; }
  else if (style == 5) { rise = 1.5 * W / 5.5; over = 0.23; ridge = 0.0; }
  else { ridge = W * 0.5; }
  ${detailedHomes && sameHomes ? `// The mapped lodge and hall both have their ridge along local Z.
  // At village sleep distance use the measured eaves and ridge heights.
  if (style == 1 || style == 3) {
    if (style == 1) { yaw += PI * .5; let t = W; W = D; D = t; }
    ridge = W * .5; over = .12; rise = 1.22 * Hw; Hw *= .58;
  } else if (style == 6) {
    rise = 1.94 * Hw; Hw *= .56; over = .12; ridge = 0.;
  } else if (style == 0) { Hw *= 1.10; }` : ''}
  let dist = distance(F.cam.xyz, vec3f(h0.x, F.cam.y, h0.z));
  if (part == 2 && (h3.z <= 0.0 || dist > 2500.0)) { o.pos = hidden(); return o; }
  let gy = groundY(h0.xz);
  // far off: larger, so it stays a few pixels across; and its walls go deeper (the land is drawn coarsely there)
  let px = max(W, D) / max(dist * F.misc.w, 1e-4);
  // (h2.w: 1, or less over the last of the governor's reach for far houses, where they shrink away into the ground)
  let grow = clamp(3.0 / px, 1.0, 3.0) * h2.w;
  let found = 1.0 + dist * 0.004;
  var q = vec3f(0.0);
  if (part == 0) { q = vec3f(a.x * W * 0.5, select(-found, Hw, a.y > 0.5), a.z * D * 0.5); }
  else if (part == 1) {
    if (a.y < 0.5) { q = vec3f(a.x * (W * 0.5 + over), Hw - over * rise / max(D * 0.5, 0.1), a.z * (D * 0.5 + over)); }
    else { q = vec3f(a.x * ridge, Hw + rise, 0.0); }
  } else { q = vec3f(h3.x + a.x * 0.3, mix(Hw * 0.7, h3.z, a.y), h3.y + a.z * 0.3); }
  q *= grow;
  let wpos = vec3f(h0.x, gy, h0.z) + toWorld(q, yaw);
  o.pos = toClipWhole(wpos, vec3f(h0.x, gy, h0.z));
  o.world = wpos;
  // the colours (as HOUSES paints them, without the small things)
  let seed = h2.x; let k1 = hash1(seed * 7.13); let k2 = hash1(seed * 13.7 + 3.0);
  var wall = vec3f(0.6); var roof = vec3f(0.34, 0.22, 0.17);
  // (adobe is the sand's own colour: from afar a little warmer and darker, with a paler roof, so it shows on sand)
  ${detailedHomes && sameHomes ? `if (style <= 3 || style == 6) {
    wall = houseColour(style,false,k1)*.9;
    roof = houseColour(style,true,k1);
  } else {` : ''}
  if (style == 0) { wall = select(vec3f(0.74, 0.53, 0.37), vec3f(0.90, 0.86, 0.78), k2 > 0.45) * (0.9 + 0.15 * k1); roof = select(vec3f(0.86, 0.74, 0.60), vec3f(0.94, 0.91, 0.85), k2 > 0.45); }
  else if (style == 1) { wall = vec3f(0.46, 0.31, 0.19) * (0.88 + 0.12 * k1) * 0.9; roof = vec3f(0.30, 0.25, 0.21); }
  else if (style == 2) {
    let pk = i32(k1 * 3.99);
    wall = vec3f(0.86, 0.84, 0.78);
    if (pk == 1) { wall = vec3f(0.60, 0.68, 0.72); } else if (pk == 2) { wall = vec3f(0.84, 0.74, 0.46); } else if (pk == 3) { wall = vec3f(0.62, 0.30, 0.22); }
    roof = select(vec3f(0.34, 0.22, 0.17), vec3f(0.33, 0.33, 0.35), k2 > 0.5) * 0.92;
  } else if (style == 3) {
    wall = select(vec3f(0.62, 0.17, 0.12), vec3f(0.42, 0.27, 0.16), k1 > 0.7);
    roof = select(vec3f(0.28, 0.29, 0.30), vec3f(0.36, 0.24, 0.18), k2 > 0.6);
  } else {
    let place = i32(U.info.x + 0.5);
    wall = vec3f(0.82, 0.78, 0.66);
    if (place == 2) { wall = vec3f(0.88, 0.86, 0.80); } else if (place == 1) { wall = vec3f(0.22, 0.17, 0.14); }
    roof = wall * 0.95;
  }
  // (each roof weathered its own way, as HOUSES has it)
  if (style == 1 || style == 2) { roof *= 0.86 + 0.28 * hash1(seed * 3.31 + 0.7); }
  ${detailedHomes && sameHomes ? '}' : ''}
  o.col = select(select(wall, roof, part == 1), vec3f(0.47, 0.45, 0.42), part == 2);
  o.info = vec4f(f32(part), clamp(h2.y, 0.0, 1.0), clamp(h2.z, 0.0, 1.0), vLit(wpos));
  return o;
}
@fragment fn fs(v : FOut) -> @location(0) vec4f {
  var n = normalize(cross(dpdx(v.world), dpdy(v.world)));
  if (dot(n, F.cam.xyz - v.world) < 0.0) { n = -n; }
  var base = v.col;
  // snow lies on the roof (less than near: from afar a snowy roof would vanish into the snowy land round it)
  if (v.info.x > 0.5 && v.info.x < 1.5) { base = mix(base, vec3f(0.86, 0.88, 0.92), v.info.y * 0.7 * smoothstep(0.3, 0.6, n.y)); }
  base = mix(base, base * vec3f(0.3, 0.25, 0.2), v.info.z);
  return vec4f(shadeLit(base, n, v.world, v.info.w, 0.03, vec3f(0.0)), 1.0);
}
`;

// What lies on the land round a village: trodden ground, paths and roads, fields of wheat, green crops and ploughed
// earth, pastures, kitchen gardens, paddocks in the snow, green gardens by desert water. Each is a rectangle laid on
// the land (a grid of cells following its heights: 2 x 8 far off, 6 x 24 for fields within about 400 m, FIELDS_NEAR),
// soft at its edges, drawn over the land (after it; no depth written). A long path near the eye comes as several
// pieces of one rectangle (g2: the stretch along it that this piece covers), so its cells stay short enough to follow
// the land, and the pieces meet with no seam: each works out its look in the whole rectangle's own coordinates. Rows and furrows fade out where they would be finer than a pixel; the dark line round a field
// (its hedge, ditch or fence) and a road are kept at least about a pixel wide, so from the air the fields show as a
// patchwork and the roads as lines. Instance: x, z, yaw, kind (0 path or road, 1 wheat, 2 green crop, 3 ploughed,
// 4 pasture, 5 kitchen garden, 6 trodden yard, 7 paddock, 8 desert garden) | half length (along yaw), half width,
// its own number, how strongly 0..1 | the stretch along it this piece covers (from, to: -half length..half length), -, -
// (The game's rows, engine.folk.ground, have only the first two parts: FolkDraw.prepare adds the third.)
const loam = fieldTexture && crispGround;
const fieldsWgsl = (gx, gy) => /* wgsl */`
${VILLAGE_HEAD}
${loam ? `@group(1) @binding(11) var tGround : texture_2d_array<f32>;        // the open ground's own photographed materials (painted.js)
@group(1) @binding(12) var tGroundShape : texture_2d_array<f32>;   // and their slopes, heights and crevices` : ''}
const GX = ${gx}u;                                 // (cells across)
const GY = ${gy}u;                                 // (cells along)
struct GOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) loc : vec2f,                       // along, across (m, from the middle)
  @location(2) @interpolate(flat) k : vec4f,      // kind, half length, half width, its own number
  @location(3) @interpolate(flat) k2 : vec4f,     // strength, metres per pixel there, sunlit, -
  @location(4) nrm : vec3f,
}
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) g0 : vec4f, @location(1) g1 : vec4f, @location(2) g2 : vec4f) -> GOut {
  var o : GOut;
  let qd = vid / 6u; let cr = vid % 6u;
  var off = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(1u, 1u), vec2u(0u, 0u), vec2u(1u, 1u), vec2u(0u, 1u));
  let ij = vec2u(qd % GX, qd / GX) + off[cr];
  let uv = vec2f(f32(ij.x) / f32(GX) * 2.0 - 1.0, f32(ij.y) / f32(GY));       // across -1..1, along 0..1 (of this piece)
  let c = cos(g0.z); let s = sin(g0.z);
  let mid = vec3f(g0.x, F.cam.y, g0.y);
  let dist = max(distance(F.cam.xyz, mid) - g1.x, 1.0);
  let mpp = dist * F.misc.w;
  // a road or a field's edge is kept a pixel or two wide: the rectangle grows by the soft rim it needs
  var hw = g1.y; var hl = g1.x;
  let rim = max(0.6, mpp * 1.2);
  let kind = i32(g0.w + 0.5);
  var strength = g1.w;
  if (kind == 0) { let want = max(hw, mpp * 0.7); strength *= clamp(hw / want, 0.25, 1.0); hw = want; }
  // (the rim only at the rectangle's own ends, not where one piece meets the next)
  let a0 = select(g2.x, -hl - rim, g2.x <= 0.01 - hl); let a1 = select(g2.y, hl + rim, g2.y >= hl - 0.01);
  let al = mix(a0, a1, uv.y); let ac = uv.x * (hw + rim);
  let xz = vec2f(g0.x + c * al - s * ac, g0.y + s * al + c * ac);
  let y = groundY(xz);
  // the land's slope (lit as the land is); far off the light on a slope hardly shows, and it is not worth the reads
  var n = vec3f(0.0, 1.0, 0.0);
  if (dist < 1500.0) { let e = 2.0; n = normalize(vec3f(y - groundY(xz + vec2f(e, 0.0)), e, y - groundY(xz + vec2f(0.0, e)))); }
  let wpos = vec3f(xz.x, y + 0.05, xz.y);
  o.pos = toClip(wpos);
  o.pos.z *= 1.005;            // (a little toward the eye, so the land's own triangles do not cut it)
  o.world = wpos; o.loc = vec2f(al, ac);
  o.k = vec4f(g0.w, hl, hw, g1.z); o.k2 = vec4f(strength, mpp, vLit(wpos), 0.0); o.nrm = n;
  return o;
}
fn vHash(p : vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn vNoise(p : vec2f) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(vHash(i), vHash(i + vec2f(1.0, 0.0)), u.x), mix(vHash(i + vec2f(0.0, 1.0)), vHash(i + vec2f(1.0, 1.0)), u.x), u.y);
}
// rows of period p (m) across a coordinate: 1 on a row, 0 between, faded to its mean where finer than a pixel
fn rows(x : f32, p : f32, mpp : f32) -> f32 {
  let r = 0.5 + 0.5 * cos(x / p * 6.2831853);
  return mix(r, 0.5, smoothstep(0.25, 0.6, mpp / p));
}
@fragment fn fs(v : GOut) -> @location(0) vec4f {
  let kind = i32(v.k.x + 0.5); let hl = v.k.y; let hw = v.k.z; let seed = v.k.w;
  // (a pixel's footprint both ways: the rows run along the field and vary across it, and seen end on their footprint
  // across is what matters; along alone they shimmered when flying over)
  let mpp = max(v.k2.y, max(fwidth(v.loc.x), fwidth(v.loc.y)));
  let place = i32(U.info.x + 0.5);
  // the edge: how far inside the rectangle (m)
  let inside = min(hl - abs(v.loc.x), hw - abs(v.loc.y));
  let soft = max(0.5, mpp);
  var a = smoothstep(-soft, soft * 0.5, inside);
  // the place's trodden earth (in the snow: snow trodden grey and brown)
  var earth = vec3f(0.50, 0.41, 0.29);
  if (place == 1) { earth = vec3f(0.55, 0.41, 0.29); } else if (place == 2) { earth = vec3f(0.56, 0.53, 0.50); }
  else if (place == 3) { earth = vec3f(0.36, 0.20, 0.11); }       // (the jungle's: red earth, trodden dark)
  let wl = v.world.xz + F.world.xy;                 // (patterns stay put in the world)
  ${fieldTexture ? `// The variable that controls the track width is conservative
  // near the horizon. Use actual pixel derivatives for the grain instead.
  // Reuse the village noise atlas in place of eight hash evaluations.
  let bed=textureSample(tNoise,sTri,v.world.xz/26.+fract(F.world.xy/26.));
  let grit=textureSample(tNoise,sTri,v.world.xz/3.25+fract(F.world.xy/3.25));
  let mott=clamp(dot(bed.rg,vec2f(.63,.37))+.24*(grit.r-.5),0.,1.);
  let wear=grit.b-.5;
  let chips=smoothstep(.56,.82,grit.a+.19*wear);
  let earthGrain=1.+.40*wear+.26*(grit.g-.5)+.18*(chips-.27);
  if(place==0){
    earth*=mix(vec3f(.77,.76,.74),vec3f(1.04,.93,.74),bed.g);
  }`:'let mott = vNoise(wl * 0.35) * 0.6 + vNoise(wl * 1.3) * 0.4;'}
  // Worn earth close by is the open ground's loam, pebbles and all, in this place's own colour. (Until build 1240 these
  // patches were one flat brown laid over the ground's photographed grain, and the villages stood on a blur.)
  var clods = vec3f(1.0); var lift = 0.0; var tilt = vec2f(0.0);
  ${loam ? `let gx = dpdx(v.world.xz) / 2.6; let gy = dpdy(v.world.xz) / 2.6;
  let seen = (1.0 - smoothstep(0.03, 0.11, mpp)) * select(0.0, 1.0, kind == 0 || kind == 3 || kind >= 5);
  if (seen > 0.01 && textureDimensions(tGround).x >= 64u) {
    let at = v.world.xz / 2.6 + fract(F.world.xy / 2.6) + (bed.rg - 0.5) * 0.32;
    let photo = textureSampleGrad(tGround, sTri, at, 3, gx, gy).rgb;
    let shape = textureSampleGrad(tGroundShape, sTri, at, 3, gx, gy);
    clods = mix(vec3f(1.0), clamp(photo * photo / vec3f(0.127, 0.101, 0.064), vec3f(0.28), vec3f(2.3)) * (0.35 + 0.76 * shape.w), 0.88 * seen);
    lift = (shape.z - 0.5) * seen; tilt = (shape.xy * 2.0 - 1.0) * seen;
  }` : ''}
  var col = earth; var edge = 0.0;
  if (kind == 0) {
    // a path or road: two worn wheel tracks on wide ones, darker earth, soft sides
    col = earth * (0.9 + 0.2 * mott);
    if (hw > 1.2) { col *= 1.0 - 0.15 * (1.0 - smoothstep(0.15, 0.45, abs(abs(v.loc.y) - hw * 0.45))) * (1.0 - smoothstep(0.3, 0.6, mpp)); }
    a *= 0.85 * smoothstep(0.0, 0.5, mott + 0.35);
    ${village ? paving : ''}
    ${fieldTexture?'col*=earthGrain;':''}
    ${loam ? '// (a paved street keeps its stones: only grit lies on them)\n    col *= mix(vec3f(1.0), clods, select(1.0, 0.35, hw >= 1.05 && (place == 0 || place == 3)));' : ''}
  } else if (kind == 6) {
    // trodden ground round the houses: a rough round patch, thinning out at its rim
    let r = length(vec2f(v.loc.x / hl, v.loc.y / hw));
    a = (1.0 - smoothstep(0.45 + 0.25 * mott, 1.05, r)) * 0.75 * smoothstep(0.2, 0.55, mott + 0.25 * (1.0 - r));
    ${fieldTexture ? `col=earth*earthGrain*(.88+.23*bed.a);
    // Let the actual lit ground peek through along the worn edge.
    a*=.64+.28*bed.g;${loam ? '\n    col *= clods; a = clamp(a + 4.0 * a * (1.0 - a) * lift, 0.0, 1.0);' : ''}` : 'col = earth * (0.92 + 0.16 * vNoise(wl * 2.1));'}
  } else {
    let k = hash1(seed * 31.7);
    var field = vec3f(0.0);
    if (kind == 1) {
      // wheat: gold, some fields greener (not yet ripe); rows along its length; darker where the wind lays it
      field = mix(vec3f(0.86, 0.71, 0.36), vec3f(0.70, 0.66, 0.34), k * 0.6) * (0.9 + 0.14 * mott);
      field *= 0.93 + 0.07 * rows(v.loc.y, 0.8, mpp);
    } else if (kind == 2) {
      // green crops in rows, the earth between them
      field = mix(vec3f(0.36, 0.28, 0.18), mix(vec3f(0.24, 0.45, 0.13), vec3f(0.38, 0.52, 0.16), k), 0.35 + 0.65 * rows(v.loc.y, 1.1, mpp)) * (0.92 + 0.12 * mott);
    } else if (kind == 3) {
      // ploughed: furrows of dark and lighter earth
      field = mix(vec3f(0.25, 0.18, 0.12), vec3f(0.40, 0.30, 0.20), rows(v.loc.y, 0.7, mpp)) * (0.9 + 0.15 * mott);
    } else if (kind == 4) {
      // pasture: grazed grass, a little lighter and patchy
      field = vec3f(0.46, 0.56, 0.26) * (0.85 + 0.25 * mott);
      a *= 0.55;
    } else if (kind == 5) {
      // kitchen garden: beds of greens with paths of earth between
      let beds = mix(step(0.35, fract(v.loc.y / 1.2)), 0.6, smoothstep(0.3, 0.7, mpp));
      field = mix(earth * 0.8, vec3f(0.20, 0.36, 0.13) * (0.8 + 0.4 * vNoise(wl * 3.0)), beds);
    } else if (kind == 7) {
      // a paddock in the snow: trodden snow, grey with mud
      field = mix(vec3f(0.80, 0.80, 0.82), vec3f(0.50, 0.46, 0.42), smoothstep(0.35, 0.8, mott));
      a *= 0.75;
    } else {
      // a garden by desert water: rows of green (palms, vines) on dark watered earth
      field = mix(vec3f(0.40, 0.33, 0.22), vec3f(0.24, 0.44, 0.14) * (0.85 + 0.3 * mott), 0.6 + 0.4 * rows(v.loc.y, 2.2, mpp));
    }
    col = field;
    ${fieldTexture ? `// Break up distant rectangular crops with harvest swathes.
    // Keep their world position independent of field subdivision and LOD.
    let seedHeads=smoothstep(.29,.74,.61*bed.b+.39*bed.a);
    col*=.77+.29*seedHeads+.20*wear+.12*bed.r;
    if(kind==1 || kind==2 || kind==4){
      let swath=rows(v.loc.y+bed.r*1.4,6.+k*4.,mpp);
      let shoulder=.51*swath+.49*seedHeads;
      col*=mix(vec3f(.85,.91,.95),vec3f(1.12,1.04,.88),shoulder);
    }`:''}
    ${loam ? 'if (kind == 3 || kind == 7) { col *= clods; }' : ''}
    // the dark line round it (a hedge, a ditch, the fence's foot), at least about a pixel wide
    let bw = max(0.9, mpp * 0.9);
    edge = (1.0 - smoothstep(bw * 0.6, bw * 1.3, inside)) * select(0.45, 0.25, kind == 4 || kind == 7) * min(1.0, 0.9 / bw * 2.0);
    col = mix(col, select(vec3f(0.18, 0.20, 0.10), vec3f(0.35, 0.33, 0.32), place == 2 || kind == 7), edge);
    a = max(a * 0.94, 0.0);
  }
  a *= clamp(v.k2.x, 0.0, 1.0);
  // inside the window: what the powers did shows through (burnt black, flooded, snowed or iced over, ash, fire;
  // not sand, which in the desert is the ground itself)
  if (outsideBy(v.world.xz) < -2.0 && a > 0.003) {
    let uv = v.world.xz / F.map.x;
    let wv = textureSampleLevel(tV, sLin, uv, 0.0); let ly = textureSampleLevel(tL, sLin, uv, 0.0);
    let sv = textureSampleLevel(tS, sLin, uv, 0.0); let xv = textureSampleLevel(tX, sLin, uv, 0.0);
    a *= clamp(1.0 - xv.x * 1.3 - sv.w * 2.0 - wv.w * 8.0 - wv.z * 4.0 - ly.y * select(6.0, 0.0, place == 2) - ly.w * 4.0, 0.0, 1.0);
  }
  if (a < 0.003) { discard; }
  let c = shadeLit(col, normalize(v.nrm + vec3f(tilt.x, 0.0, tilt.y) * 0.62), v.world, v.k2.z, 0.0, vec3f(0.0));
  return vec4f(c * a, a);
}
`;

export const FIELDS = fieldsWgsl(2, 8), FIELDS_NEAR = fieldsWgsl(6, 24);

// Fences round pastures, gardens and paddocks (near only): a post at the start of each span and two rails along
// it, weathered wood. Instance: ax, az, bx, bz | height, -, -, -
export const FENCES = /* wgsl */`
${VILLAGE_HEAD}
struct EOut { @builtin(position) pos : vec4f, @location(0) world : vec3f, @location(1) lit : f32 }
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) e0 : vec4f, @location(1) e1 : vec4f) -> EOut {
  var o : EOut;
  let box = vid / 30u; let f = (vid % 30u) / 6u; let cr = vid % 6u;
  var off = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
  let st = off[cr];
  // a unit box's face f (0..3 the sides, 4 the top): corner (x, y, z) in 0..1
  var p = vec3f(0.0);
  if (f == 0u) { p = vec3f(st.x, st.y, 0.0); } else if (f == 1u) { p = vec3f(1.0, st.y, st.x); }
  else if (f == 2u) { p = vec3f(1.0 - st.x, st.y, 1.0); } else if (f == 3u) { p = vec3f(0.0, st.y, 1.0 - st.x); }
  else { p = vec3f(st.x, 1.0, st.y); }
  let a = e0.xy; let b = e0.zw; let L = max(distance(a, b), 0.01); let dir = (b - a) / L; let side = vec2f(-dir.y, dir.x);
  let H = e1.x;
  var xz = vec2f(0.0); var y = 0.0;
  if (box == 0u) {
    // the post
    xz = a + (dir * (p.x - 0.5) + side * (p.z - 0.5)) * 0.13;
    y = groundY(a) - 0.3 + p.y * (H + 0.3);
  } else {
    let ry = select(0.85, 0.45, box == 1u) * H;
    xz = a + dir * (p.x * L) + side * (p.z - 0.5) * 0.06;
    y = mix(groundY(a), groundY(b), p.x) + ry + (p.y - 0.5) * 0.11;
  }
  let w = vec3f(xz.x, y, xz.y);
  o.pos = toClip(w);
  o.world = w; o.lit = vLit(w);
  return o;
}
@fragment fn fs(v : EOut) -> @location(0) vec4f {
  var n = normalize(cross(dpdx(v.world), dpdy(v.world)));
  if (dot(n, F.cam.xyz - v.world) < 0.0) { n = -n; }
  let wl = v.world.xz + F.world.xy;
  let base = vec3f(0.46, 0.37, 0.27) * (0.85 + 0.25 * hash3(floor(vec3f(wl.x, v.world.y * 3.0, wl.y) * 0.5)));
  return vec4f(shadeLit(base, n, v.world, v.lit, 0.02, vec3f(0.0)), 1.0);
}
`;

// Smoke rising from chimneys (and from a tent's crown): a ribbon facing the eye that climbs some tens of metres,
// widening and thinning as it goes and leaning down the wind, its puffs drifting up it. Far off a plume is drawn
// wider (and fainter), so the smoke of a village shows from kilometres away. Instance: x, z, height of its foot
// over the land, how strong 0..1 | its own number, size, -, -
export const SMOKE = /* wgsl */`
${VILLAGE_HEAD}
struct SOut {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,                        // across -1..1, up 0..1
  @location(1) @interpolate(flat) k : vec4f,      // strength, own number, how much it was widened, sunlit
  @location(2) world : vec3f,
}
const SEGS = 8u;
fn plumeAt(t : f32, foot : vec3f, lean : vec2f, H : f32, seed : f32, time : f32) -> vec3f {
  // it rises straight from the chimney a little way, then bends down the wind; it sways as it goes
  let wob = vec2f(sin(time * 0.7 + seed * 40.0 + t * 5.0), cos(time * 0.53 + seed * 23.0 + t * 4.3)) * t * H * 0.07;
  let drift = lean * pow(t, 1.7) * H + wob;
  return foot + vec3f(drift.x, t * H * (1.0 - 0.25 * min(length(lean), 2.0) * t * t), drift.y);
}
@vertex fn vs(@builtin(vertex_index) vid : u32, @location(0) s0 : vec4f, @location(1) s1 : vec4f) -> SOut {
  var o : SOut;
  let seg = vid / 6u; let cr = vid % 6u;
  var off = array<vec2f, 6>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(-1.0, 0.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0));
  let c = off[cr];
  let t = (f32(seg) + c.y) / f32(SEGS);
  let size = s1.y;
  let foot = vec3f(s0.x, groundY(s0.xy) + s0.z, s0.y);
  // near, a wisp some 26 m tall (wood smoke thins out within a few house heights); from 150 m on it grows back to the
  // 42 m column that marks a village from afar
  let Hn = mix(26.0, 42.0, smoothstep(150.0, 1000.0, distance(F.cam.xyz, foot))) * size;
  let H = Hn * (0.75 + 0.5 * fract(s1.x * 7.31));      // (no two the same height)
  // the wind lays it over: a breeze bends it, a strong wind lays it nearly flat
  let ws = F.wind.z;
  let lean = normalize(F.wind.xy + vec2f(1e-4, 0.0)) * clamp(ws / 6.0, 0.12, 2.5);
  let time = F.cam.w;
  let p = plumeAt(t, foot, lean, H, s1.x, time);
  let p2 = plumeAt(min(t + 0.05, 1.0), foot, lean, H, s1.x, time) - plumeAt(max(t - 0.05, 0.0), foot, lean, H, s1.x, time);
  let toEye = F.cam.xyz - p; let dist = length(toEye);
  var side = cross(normalize(p2), toEye / dist);
  if (dot(side, side) < 1e-4) { side = F.camRight.xyz; }
  side = normalize(side);
  // wider as it rises; far off wider still (a plume a couple of pixels across at least), and fainter for it
  let w0 = ${crispGround ? '(0.45 + t * 2.2 + t * t * 4.6)' : '(0.6 + t * 2.5 + t * t * 8.0)'} * size;
  let wMin = dist * F.misc.w * 2.0 * (0.5 + t);
  let w = max(w0, wMin);
  let pos = p + side * c.x * w;
  o.pos = toClip(pos);
  o.uv = vec2f(c.x, t);
  o.k = vec4f(s0.w, s1.x, w0 / w, vLit(foot + vec3f(0.0, 2.0, 0.0)));
  o.world = pos;
  return o;
}
fn sHash(p : vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn sNoise(p : vec2f) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2f(1.0, 0.0)), u.x), mix(sHash(i + vec2f(0.0, 1.0)), sHash(i + vec2f(1.0, 1.0)), u.x), u.y);
}
@fragment fn fs(v : SOut) -> @location(0) vec4f {
  let t = v.uv.y; let x = v.uv.x;
  let time = F.cam.w;
  // puffs drifting up the plume (each a round blob that swells as it climbs), a soft edge across it, thickest a
  // little above the chimney and thinning to nothing at the top
  ${crispGround ? `// (measured in metres, so a curl is as wide as it is tall; the slow curls push the thread of smoke from side to
  // side and the finer ones tear its edges, where until build 1240 it stood as an even grey cone)
  let m = vec2f(x * (0.45 + t * 2.2 + t * t * 4.6) * 0.62 + v.k.y * 17.0, t * 13.0 - time * 0.62);
  let curl = sNoise(m); let fine = sNoise(m * vec2f(2.6, 2.1) + vec2f(curl * 1.7, -time * 0.35));
  let puff = curl * 0.55 + fine * 0.45;
  let thread = x + (curl - 0.5) * 1.15 * smoothstep(0.02, 0.35, t);
  let across = (1.0 - smoothstep(0.05 + 0.35 * puff, 0.78, abs(thread))) * (1.0 - smoothstep(0.8, 1.0, abs(x)))
    * mix(1.0, smoothstep(0.24, 0.66, puff), smoothstep(0.02, 0.4, t));` :
  `let q = vec2f(x * (1.4 - 0.5 * t) + v.k.y * 17.0, t * 8.0 - time * 0.45);
  let puff = sNoise(q) * 0.6 + sNoise(q * 2.3 + 5.1) * 0.4;
  let across = 1.0 - smoothstep(0.15 + 0.45 * puff, 1.0, abs(x));`}
  let along = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.25 + 0.3 * puff, 1.0, t));
  // (near it thins out faster as it rises, a wisp rather than a pillar, but stays plain to see low down: smoke is a
  // sign of life in a village)
  let dist = distance(F.cam.xyz, v.world); let near = 1.0 - smoothstep(150.0, 1000.0, dist);
  var a = across * along * smoothstep(0.2, 0.75, puff + 0.3 - 0.3 * t) * mix(0.6, 0.75, near) * clamp(v.k.x, 0.0, 1.0);
  a *= 1.0 - near * 0.4 * smoothstep(0.3, 0.95, t);
  // (widened far off: fainter by as much, but not below a half, so it still shows)
  a *= mix(0.5, 1.0, clamp(v.k.z, 0.0, 1.0));
  if (a < 0.004) { discard; }
  // wood smoke: blue-grey, lit by the sun from the side it faces and the sky
  let L = F.sunDir.xyz; let view = normalize(F.cam.xyz - v.world);
  let fwd = 0.5 + 0.5 * dot(-view, L);              // (brighter with the sun behind it: light through the smoke)
  let base = mix(vec3f(0.62, 0.65, 0.72), vec3f(0.82, 0.83, 0.86), t);
  let sun = mix(F.sunColor.rgb, vec3f(dot(F.sunColor.rgb, vec3f(0.333))), 0.5) * F.sunColor.a;   // (half its warmth: smoke greys the light)
  var col = base * (sun * (0.35 + 0.45 * fwd) * v.k.w + F.skyTop.rgb * 0.6 + vec3f(0.08));
  // (toward its top it takes the colour of the air it is thinning into)
  col = mix(col, airColor(view), 0.25 * t * t);
  col = airBetween(col, v.world, view, dist);
  return vec4f(col * a, a);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// The cut twins (the Sword, sword-things; DESIGN.md 9.2): the same shaders, made at load, for the halves of what the
// Sword cut. Each takes one plane (people) or two (the rest) at the end of its row, in the body's own frame before its
// whole-body turn (people: before the pose's pitch, roll and lunge; animals: after rearing; houses: their frame
// before the yaw; thrown things: their frame along the shaft). The far side of each plane is discarded, exactly, per
// pixel; with nothing culled, the inside of what is left shows through the opening, and those faces are painted flat
// and pale (the cloth, the coat, the wood: no blood) and lit by the plane's normal, so the cut reads as a flat face.
// Beyond the test, one change is made to the animals' text: their whole-body turn takes the row's 8 and 9 as a roll
// and a pitch (radians) about the middle, so a half can lie any way; its legs keep the standing pose it was cut in.
// A plane of (0, 0, 0, 1) discards everything (the warm-up's instance).
function must(text, from, to, label) {
  const n = text.split(from).length - 1;
  if (n !== 1) throw new Error(`folk cut twin (${label}): expected one "${from.slice(0, 60)}", found ${n}`);
  return text.replace(from, () => to);
}
// (where on the body, its own frame before the turn; the plane, keeping n.p + w < 0; the second plane, 0: none; the
// planes' normals, world. People have one plane only.)
const cutOut = (at, two) => `
  @location(${at}) cutp : vec3f,
  @location(${at + 1}) @interpolate(flat) cut : vec4f,
  @location(${at + 2}) @interpolate(flat) cutN : vec3f,${two ? `
  @location(${at + 3}) @interpolate(flat) cut2 : vec4f,
  @location(${at + 4}) @interpolate(flat) cutN2 : vec3f,` : ''}
}`;
// the test, and the cut face: albedo of the face where this pixel shows the inside (back), else nothing
const CUT_FS = /* wgsl */`
  let cd1 = dot(v.cut.xyz, v.cutp) + v.cut.w;
  let two = dot(v.cut2, v.cut2) > 0.0;
  let cd2 = select(-1.0, dot(v.cut2.xyz, v.cutp) + v.cut2.w, two);
  if (cd1 > 0.0 || cd2 > 0.0) { discard; }
  let faceN = normalize(select(v.cutN, v.cutN2, two && abs(cd2) < abs(cd1)));`;
const CUT_FS1 = /* wgsl */`
  if (dot(v.cut.xyz, v.cutp) + v.cut.w > 0.0) { discard; }
  let faceN = normalize(v.cutN);`;
function cutCreatures(text, label, people) {
  let t = text;
  // This draw uses the original mesh. Keep texture derivatives out of
  // its nonuniform, early-return fragment path.
  if (people && homes) t = must(t, personPaint, '', label);
  // the output: the body point and the planes
  if (people) t = must(t, `  @location(10) @interpolate(flat) colC : vec3f,  // a third colour: a vest, a belt, an apron, fur trim, eyebrows\n}`,
    `  @location(10) @interpolate(flat) colC : vec3f,  // a third colour: a vest, a belt, an apron, fur trim, eyebrows${cutOut(11, false)}`, label);
  else t = must(t, `  @location(8) lu : vec2f,                        // sunlit 0..1; how high up the body 0..1 (fire glows most there)\n}`,
    `  @location(8) lu : vec2f,                        // sunlit 0..1; how high up the body 0..1 (fire glows most there)${cutOut(9, true)}`, label);
  if (people) {
    t = must(t, `@location(14) i11 : vec4f) -> PVOut {`, `@location(14) i11 : vec4f, @location(15) cutA : vec4f) -> PVOut {`, label);
    t = must(t, `  // the whole body: knocked over, tumbling, lunging, getting up\n  lp = rotX(rotZ(lp, i3.y), i3.x)`,
      `  o.cutp = lp; o.cut = cutA; o.cutN = toWorld(rotX(rotZ(cutA.xyz, i3.y), i3.x), i0.w);
  // the whole body: knocked over, tumbling, lunging, getting up\n  lp = rotX(rotZ(lp, i3.y), i3.x)`, label);
    t = must(t, `@fragment fn fs(v : PVOut) -> @location(0) vec4f {`, `@fragment fn fs(v : PVOut, @builtin(front_facing) ff : bool) -> @location(0) vec4f {${CUT_FS1}
  if (!ff) { return vec4f(shadeLit(mix(v.colA, vec3f(0.86, 0.82, 0.75), 0.55), faceN, v.world, v.lu.x, 0.02, vec3f(0.0)), 1.0); }`, label);
  } else {
    t = must(t, `@location(8) c5 : vec4f) -> CVOut {`, `@location(8) c5 : vec4f, @location(9) cutA : vec4f, @location(10) cutB : vec4f) -> CVOut {`, label);
    t = must(t, `  let tilt = clamp(c2.x, 0.0, 1.0);`, `  let tilt = 0.0;`, label);
    const turn = label === 'animals'
      ? `  // knocked over: onto its side (the spine stays over its place); tumbling: about its middle
  let mid = vec3f(0.0, B.w, 0.0);
  let fall = tilt * 1.5708 * select(1.0, -1.0, h5 < 0.5);
  lp = mid + rotZ(lp - mid, fall); ln = rotZ(ln, fall);
  lp.y -= (B.w - B.z * 0.5) * (1.0 - cos(fall));
  lp = mid + rotX(rotZ(lp - mid, c2.y), c2.y * 0.5); ln = rotX(rotZ(ln, c2.y), c2.y * 0.5);`
      : `  // knocked over: onto its side; tumbling about its middle
  let fall = tilt * 1.5708 * select(1.0, -1.0, h5 < 0.5);
  lp = mid + rotZ(lp - mid, fall); ln = rotZ(ln, fall);
  lp.y -= (mid.y - 0.07) * (1.0 - cos(fall));
  lp = mid + rotX(rotZ(lp - mid, c2.y), c2.y * 0.5); ln = rotX(rotZ(ln, c2.y), c2.y * 0.5);`;
    t = must(t, turn, `  o.cutp = lp; o.cut = cutA; o.cut2 = cutB;
  o.cutN = toWorld(rotX(rotZ(cutA.xyz, c2.x), c2.y), c0.w); o.cutN2 = toWorld(rotX(rotZ(cutB.xyz, c2.x), c2.y), c0.w);
  // (a half: rolled by the row's 8 and pitched by its 9, radians, about its middle)
  ${label === 'animals' ? 'let mid = vec3f(0.0, B.w, 0.0);\n  ' : ''}lp = mid + rotX(rotZ(lp - mid, c2.x), c2.y); ln = rotX(rotZ(ln, c2.x), c2.y);`, label);
    t = must(t, `@fragment fn fs(v : CVOut) -> @location(0) vec4f {`, `@fragment fn fs(v : CVOut, @builtin(front_facing) ff : bool) -> @location(0) vec4f {${CUT_FS}
  if (!ff) { return vec4f(shadeLit(mix(v.colA, vec3f(0.84, 0.78, 0.70), 0.6), faceN, v.world, v.lu.x, 0.02, vec3f(0.0)), 1.0); }`, label);
  }
  return t;
}
export const PEOPLE_CUT = cutCreatures(PEOPLE, 'people', true);
export const BEASTS_CUT = cutCreatures(BEASTS, 'animals', false);
export const SMALL_CUT = cutCreatures(SMALL, 'small', false);
function cutHouses(text) {
  let t = text;
  const label = 'houses';
  t = must(t, `  @location(5) lit : f32,\n}`, `  @location(5) lit : f32,
  @location(6) cutp : vec3f,
  @location(7) @interpolate(flat) cut : vec4f,
  @location(8) @interpolate(flat) cut2 : vec4f,
  @location(9) @interpolate(flat) cutN : vec3f,
  @location(10) @interpolate(flat) cutN2 : vec3f,
}`, label);
  t = must(t, `@location(5) h3 : vec4f) -> HOut {`, `@location(5) h3 : vec4f, @location(6) cutA : vec4f, @location(7) cutB : vec4f) -> HOut {`, label);
  t = must(t, `  let wpos = h0.xyz + toWorld(q, h0.w);`, `  o.cutp = q; o.cut = cutA; o.cut2 = cutB; o.cutN = toWorld(cutA.xyz, h0.w); o.cutN2 = toWorld(cutB.xyz, h0.w);
  let wpos = h0.xyz + toWorld(q, h0.w);`, label);
  // The inside shows where the eye, on the side a plane took away, looks through the opening it left: the line of
  // sight crosses that plane within the house (its walls and its roof's slope), and the face it meets turns its back
  // on the house's middle (a house's faces are not wound one way). Elsewhere the half is drawn as the house it was:
  // the eye on the kept side sees only the outside. (Deciding by the middle alone painted a half's outer roof by the
  // ridge with the cut face's colour, above a bowed line, whenever the eye was lower than the ridge: look-1.)
  t = must(t, `@fragment fn fs(v : HOut) -> @location(0) vec4f {`, `// the top of the house's solid at (x, z) of its own frame: the walls' height, under a pitched roof the slope's
fn cutRoofTop(style : i32, p : vec3f, W : f32, D : f32, Hw : f32, mapped : bool) -> f32 {
  ${detailedHomes ? `// Fit the five imported silhouettes in the same scaled coordinates
  // as the vertices. The lodge ridge runs along Z and the courtyard
  // ridge sits in the front third of its footprint.
  if (mapped) {
    if (style == 0) { return 1.10 * Hw; }
    if (style == 1 || style == 3) { return Hw * max(.50,1.80-2.44*abs(p.x)/W); }
    if (style == 2) { return Hw * max(1.13,1.76-1.5*abs(p.z/D+.33)); }
    if (style == 6) { return Hw * max(.48,2.50-3.88*length(p.xz)/W); }
  }` : ''}
  if (style == 1) { return Hw + 2.8 * D / 5.0 * (1.0 - 2.0 * abs(p.z) / D); }
  if (style == 2) { return Hw + 2.1 * D / 5.5 * (1.0 - 2.0 * abs(p.z) / D); }
  if (style == 3) { return Hw + 3.3 * W / 9.0 * (1.0 - 2.0 * abs(p.x) / W); }
  if (style == 5) { return Hw + 1.5 * W / 5.5 * (1.0 - 2.0 * length(p.xz) / W); }
  return Hw;
}
// is the pixel at p (the eye at e, both in the house's frame) seen through the opening the plane pl left?
fn cutSeenThrough(pl : vec4f, other : vec4f, e : vec3f, p : vec3f, style : i32, dims : vec4f, mapped : bool) -> bool {
  let de = dot(pl.xyz, e) + pl.w;
  if (de <= 0.0) { return false; }
  let x = mix(e, p, de / max(de - (dot(pl.xyz, p) + pl.w), 1e-5));
  if (dot(other, other) > 0.0 && dot(other.xyz, x) + other.w > 0.0) { return false; }
  let W = max(dims.x, 0.5); let D = max(dims.y, 0.5);
  return abs(x.x) < W * 0.5 + 0.05 && abs(x.z) < D * 0.5 + 0.05 && x.y < cutRoofTop(style, x, W, D, max(dims.z, 0.3), mapped);
}
@fragment fn fs(v : HOut) -> @location(0) vec4f {`, label);
  t = must(t, `  if (dot(n, toEye) < 0.0) { n = -n; }\n  let style = i32(v.info.x + 0.5);`, `  if (dot(n, toEye) < 0.0) { n = -n; }${CUT_FS}
  {
    let cs = i32(v.info.x + 0.5); let eye = v.cutp + toLocal(toEye, v.dims.w);
    let mid = vec3f(v.cutp.x / max(v.dims.x, 0.5), (v.cutp.y - v.dims.z * 0.55) / max(v.dims.z, 0.5), v.cutp.z / max(v.dims.y, 0.5));
    let mapped = ${detailedHomes ? 'v.sheet.z > 0.5' : 'false'};
    let s1 = cutSeenThrough(v.cut, v.cut2, eye, v.cutp, cs, v.dims, mapped);
    let s2 = two && cutSeenThrough(v.cut2, v.cut, eye, v.cutp, cs, v.dims, mapped);
    if ((s1 || s2) && dot(toLocal(n, v.dims.w), mid) < 0.0) {
      let side=s2 && !s1;
      let normal=normalize(select(v.cutN,v.cutN2,side));
      ${wallCore?`// Project each visible point back onto the exposed plane.
      // All triangles on a wall use the same local metre coordinates.
      let plane=select(v.cut,v.cut2,side);
      let de=dot(plane.xyz,eye)+plane.w;
      let t=clamp(de/max(de-select(cd1,cd2,side),.00001),0.,1.);
      let pt=mix(eye,v.cutp,t);
      let hit=mix(F.cam.xyz,v.world,t);
      let timber=pt.y>=v.dims.z-.11 || abs(pt.y-.24)<.085 || cs==1;
      let stone=pt.y<.16 || (cs==4 && !timber);
      let board=select(vec3f(.29,.218,.147),vec3f(.36,.22,.11),timber);
      var shade=select(board,vec3f(.23,.205,.168),stone);
      let layer=select(select(6,7,timber),8,stone);
      let u=select(pt.x,pt.z,abs(plane.x)>abs(plane.z));
      let uv=select(vec2f(u,pt.y),pt.xz,abs(plane.y)>.82);
      let fillet=abs(fract(uv.x*.74+v.info.z)-.5);
      let frame=(1.-smoothstep(.024,.059,fillet))*(1.-smoothstep(.055,.19,pwG));
      shade=mix(shade,vec3f(.116,.067,.033),frame);
      let tex=artSurface(shade,normal,uv*.5,layer,.5*pwG,.93,.42,.018);
      let charred=clamp(v.fx.x+v.fx.y*.25,0.,1.);
      let fill=tex.alb*mix(.46,.89,smoothstep(-.05,.63,pt.y))*(1.-.85*charred);
      return vec4f(shadeLit(fill,tex.nrm,hit,v.lit,tex.gloss,vec3f(0.)),1.);`:
        'return vec4f(shadeLit(vec3f(0.66, 0.55, 0.40), normal, v.world, v.lit, 0.02, vec3f(0.0)), 1.0);'}
    }
  }
  let style = i32(v.info.x + 0.5);`, label);
  return t;
}
export const HOUSES_CUT = cutHouses(HOUSES);
function cutShots(text) {
  let t = text;
  const label = 'shots';
  t = must(t, `  @location(3) @interpolate(flat) vis : f32,\n}`, `  @location(3) @interpolate(flat) vis : f32,
  @location(4) cutp : vec3f,
  @location(5) @interpolate(flat) cut : vec4f,
  @location(6) @interpolate(flat) cut2 : vec4f,
  @location(7) @interpolate(flat) cutN : vec3f,
  @location(8) @interpolate(flat) cutN2 : vec3f,
}`, label);
  t = must(t, `@location(4) s1 : vec4f) -> SOut {`, `@location(4) s1 : vec4f, @location(5) cutA : vec4f, @location(6) cutB : vec4f) -> SOut {`, label);
  t = must(t, `  let wpos = s0.xyz + X * q.x + Y * q.y + Z * q.z;`, `  o.cutp = q; o.cut = cutA; o.cut2 = cutB;
  o.cutN = X * cutA.x + Y * cutA.y + Z * cutA.z; o.cutN2 = X * cutB.x + Y * cutB.y + Z * cutB.z;
  let wpos = s0.xyz + X * q.x + Y * q.y + Z * q.z;`, label);
  t = must(t, `@fragment fn fs(v : SOut) -> @location(0) vec4f {`, `@fragment fn fs(v : SOut) -> @location(0) vec4f {${CUT_FS}
  if (dot(v.nrm, F.cam.xyz - v.world) < 0.0 && v.col.w < 0.5) { return vec4f(shadeLit(mix(v.col.rgb, vec3f(0.8, 0.72, 0.58), 0.5), faceN, v.world, 1.0, 0.02, vec3f(0.0)), 1.0); }`, label);
  return t;
}
export const SHOTS_CUT = cutShots(SHOTS);
