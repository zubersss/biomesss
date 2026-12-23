import { FRAME, FIELD_READ, SKY, MARK, CLOUD_DIP, DITHER } from './common.js';
import { CLOUD_SAMPLE } from './clouds.js';
import { FLORA, FLORA_CELL, GIANT_CELL, GIANT_TALL, GIANT_HEAD, LIQUIDS, blossomDensity } from './sim.js';
import { LOD_WGSL } from '../terrainlod.js';
import { FAR_LIGHT_READ } from '../farlight.js';
import { BOLT, ORB } from '../../game/powers.js';
import { village, meadow, fields, swath, rooted, wild, mobileLand, relief, transport, lantern, sward, breeze, meadowAir } from '../../core/mobile.js';
import { fieldColour, fieldStrokes, phoneWater } from './mobile-land.js';
import { fieldLight } from './breeze.js';
import { fieldTexture, meadowReach, wildPhysics, clearLight, crispGround } from '../../core/mobile.js';
// ?near=0: the ground close by without its fine grains and clods (build 1053's; the ground's fs, "the ground close by")
const NEAR_K = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('near') === '0') ? '0.0' : '1.0';
const HOT_K = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('hot') === '0') ? '0.0' : '1.0';   // (the hot spot: ?hot=0 off)
// ?litter=0: the grass's colour worked out under fallen leaves too, as until build 1131 (the same picture: for the
// phone to weigh the gate; the ground's fs, "tall grass")
const LITTER_GATE = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('litter') === '0');
// (the two values the rock's streaks are read with: worked out inside their own branch with the gate, before it without)
const STREAK_LETS = `let lodS = max(log2(max(px * 256.0 / 9.0, 1.0)), log2(max(wpxH * 256.0 / 70.0, 1.0)));
    let contour = normalize(vec2f(-n.z, n.x) + vec2f(1e-4, 0.0));`;
// a fair cloud's shadow on the land (?cshade=0: as before build 1065): the sun's share kept under it, and the sky's
const CSHADE_OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).get('cshade') === '0';
const FAIR_FLOOR = CSHADE_OLD ? '0.25' : '0.10', FAIR_SLOPE = CSHADE_OLD ? '0.75' : '0.90', FAIR_SKY = CSHADE_OLD ? '1.0' : '0.75';

// The ground and the water on it, painted: one surface, one pass, every material read from the simulation's fields.
//   - the lie of the land comes from the heights around each vertex (smooth shading, crisp crests)
//   - the sun's shadow comes from the light field: the height of the shadow's top over each spot
//   - sunlit sides are warm, shaded sides take the sky's blue and the warm light thrown back by the sand around
//   - air between the eye and the ground: thicker low down and far off, glowing toward the sun
// Per pixel: 7 field reads, 3 reads of a small tiling noise picture, and near the player 3 of the fine window.
// The land's height as the terrain draws it, and the coarse world it reads beyond the window (with the made-up relief
// there): shared with what must stand on that land (villages afar, in wgsl/folk.js). Needs F, tH, tWorld, tNoise,
// sTri and FIELD_READ.
export const LAND_WGSL = /* wgsl */`
// Beyond the map's edge the land goes on to the horizon: hills of the place's own kind (low dunes and mesas past the
// desert, mountains round the snow, rolling ground round the prairie), from noise, rising out of the map's own edge
// over a few hundred metres. (Stretching the edge outward made a flat plain with straight seams running off it.)
fn outsideBy(xz : vec2f) -> f32 { return max(max(-xz.x, xz.x - F.map.x), max(-xz.y, xz.y - F.map.x)); }
fn farHeight(xz : vec2f) -> f32 {
  let q = xz / F.farLand.z;
  let a = textureSampleLevel(tNoise, sTri, q * 0.37 + vec2f(0.13, 0.71), 0.0);
  let b = textureSampleLevel(tNoise, sTri, q + vec2f(0.41, 0.27), 0.0);
  let c = textureSampleLevel(tNoise, sTri, q * 2.7 + vec2f(0.77, 0.05), 0.0);
  var n = a.r * 0.55 + b.g * 0.30 + c.b * 0.15;
  n = mix(n, 1.0 - abs(n * 2.0 - 1.0), F.farLand.w);
  return F.farLand.x + (n - 0.35) * F.farLand.y;
}
// A place that is a world: beyond the window the land is the world's own, from its coarse map (whole numbers, read
// by hand): x the height of the top of the land, y the water's depth, a: sand, snow, growth, canopy, b: rock, gravel,
// tall grass, how green. Over the window's last 64 m the window's own land runs into it.
struct Far { h : f32, water : f32, a : vec4f, b : vec4f, ice : f32, shore : f32, g : vec2f }   // (g: the slope of the land, rise per metre in x and z)
// (beyond the world's edge the land is the world mirrored: held at its edge, the last cells were smeared outward to
// the horizon in straight stripes)
// (inside the world, nearly every read, the mirror is the identity: its four signed modulos run only outside it)
fn worldCell(i : vec2i) -> vec4u {
  let n = i32(textureDimensions(tWorld).x);
  if (all(i >= vec2i(0)) && all(i < vec2i(n))) { return textureLoad(tWorld, i, 0); }
  let p = 2 * n;
  var k = ((i % vec2i(p)) + vec2i(p)) % vec2i(p);
  k = select(k, vec2i(p - 1) - k, k >= vec2i(n));
  return textureLoad(tWorld, k, 0);
}
fn worldUV(xz : vec2f) -> vec3f {
  let f = (xz + F.world.xy) / (F.world.z / f32(textureDimensions(tWorld).x)) - 0.5;
  return vec3f(f, 0.0);
}
fn worldHeight(xz : vec2f) -> vec2f {
  let f = worldUV(xz).xy; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = worldCell(i); let b = worldCell(i + vec2i(1, 0)); let c = worldCell(i + vec2i(0, 1)); let d = worldCell(i + vec2i(1, 1));
  let ha = vec2f(bitcast<f32>(a.x), bitcast<f32>(a.y)); let hb = vec2f(bitcast<f32>(b.x), bitcast<f32>(b.y));
  let hc = vec2f(bitcast<f32>(c.x), bitcast<f32>(c.y)); let hd = vec2f(bitcast<f32>(d.x), bitcast<f32>(d.y));
  return mix(mix(ha, hb, u.x), mix(hc, hd, u.x), u.y);
}
fn worldAt(xz : vec2f) -> Far {
  let f = worldUV(xz).xy; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = worldCell(i); let b = worldCell(i + vec2i(1, 0)); let c = worldCell(i + vec2i(0, 1)); let d = worldCell(i + vec2i(1, 1));
  var o : Far;
  let hw = mix(mix(vec2f(bitcast<f32>(a.x), bitcast<f32>(a.y)), vec2f(bitcast<f32>(b.x), bitcast<f32>(b.y)), u.x),
               mix(vec2f(bitcast<f32>(c.x), bitcast<f32>(c.y)), vec2f(bitcast<f32>(d.x), bitcast<f32>(d.y)), u.x), u.y);
  o.h = hw.x;
  let fw = farWaterMix(a.y, b.y, c.y, d.y, u);
  o.water = fw.x; o.ice = fw.y; o.shore = fw.z;
  let ha = bitcast<f32>(a.x); let hb = bitcast<f32>(b.x); let hc = bitcast<f32>(c.x); let hd = bitcast<f32>(d.x);
  o.g = vec2f(mix(hb - ha, hd - hc, u.y), mix(hc - ha, hd - hb, u.x)) / (F.world.z / f32(textureDimensions(tWorld).x));
  o.a = mix(mix(unpack4x8unorm(a.z), unpack4x8unorm(b.z), u.x), mix(unpack4x8unorm(c.z), unpack4x8unorm(d.z), u.x), u.y);
  o.b = mix(mix(unpack4x8unorm(a.w), unpack4x8unorm(b.w), u.x), mix(unpack4x8unorm(c.w), unpack4x8unorm(d.w), u.x), u.y);
  return o;
}
// The water's number in the coarse world, per cell (see stream.js shoreCode): over water its depth, over lake ice
// 8192 + its thickness, over dry land minus its distance to the water (/64 m). Read for each of the four cells round
// a spot and mixed: the depth of open water, the ice's thickness, and the shore's signed distance (crossing nothing
// at the water's edge; below nothing on the land near it). (A world packed without the code reads the same: its
// water's depth, no ice, no shore.)
fn farCode(u : u32) -> vec3f {
  let w = bitcast<f32>(u);
  if (w > 4096.0) { return vec3f(0.25, min(w - 8192.0, 4.0), 1.0); }   // (ice: as if a shallow water, for the shore)
  return vec3f(w, 0.0, 0.0);
}
fn farWaterMix(a : u32, b : u32, c : u32, d : u32, u : vec2f) -> vec3f {
  let ca = farCode(a); let cb = farCode(b); let cc = farCode(c); let cd = farCode(d);
  let m = mix(mix(ca, cb, u.x), mix(cc, cd, u.x), u.y);
  // (the shore a few metres out from where the number crosses nothing: a stream one cell wide keeps about the width
  // it has; open water stops short of ice; the ice ends at the shore)
  let dry = mix(mix(step(ca.x, -0.001), step(cb.x, -0.001), u.x), mix(step(cc.x, -0.001), step(cd.x, -0.001), u.x), u.y);
  let sh = m.x + 0.15 * dry;
  let open = max(sh, 0.0) * (1.0 - smoothstep(0.0, 0.5, m.z));
  let ice = m.y * smoothstep(0.3, 0.7, m.z) * smoothstep(-0.03, 0.04, sh);
  return vec3f(open, ice, sh);
}
// how far the world's own land has taken over from the window's: 0 inside, 1 at the window's edge and beyond
fn worldBlend(xz : vec2f) -> f32 { return select(0.0, smoothstep(-64.0, 0.0, outsideBy(xz)), F.world.z > 0.0); }
// ...and how far what the land is made of (rock, gravel, sand, snow, what grows) has: over a wider band that wanders in
// and out, between about 80 and 400 m inside the window's edge, so that where the window's ground and the coarse
// world's differ a little no straight line shows from the air. (What has happened there, burnt, glassed, marked, stays
// the window's own but for the last 64 m.)
fn worldBlendMat(xz : vec2f, wk : f32) -> f32 {
  let o = outsideBy(xz);
  if (F.world.z <= 0.0 || o < -420.0 || o >= 0.0) { return wk; }
  let e0 = -80.0 - 280.0 * textureSampleLevel(tNoise, sTri, wuv(xz, 1900.0) + vec2f(0.61, 0.37), 0.0).r;
  return max(wk, smoothstep(e0, e0 + 60.0, o));
}
// The lie of the world's land at a spot, read per pixel from the coarse world over a reach of s metres (at least a
// cell). Far off the mesh is coarser than the world's cells (a piece 10 km off is 100 m across), so the shape between
// its vertices, ridges and gullies of a few cells, is given by the light. (Differences across the spot, so the light
// runs smoothly over the cells' edges: no grid.) w: the mean height round the spot, so that h - w tells a crest (+)
// from a hollow (-), as the light field's smoothed height does inside the window.
// (three reads on a triangle round the spot: the plane through them is centred on it, as two pairs across it would be)
fn worldShape(xz : vec2f, s : f32) -> vec4f {
  let a0 = vec2f(s, 0.0); let a1 = vec2f(-0.5, 0.8660254) * s; let a2 = vec2f(-0.5, -0.8660254) * s;
  let h0 = worldHeight(xz + a0).x; let h1 = worldHeight(xz + a1).x; let h2 = worldHeight(xz + a2).x;
  let g = (a0 * h0 + a1 * h1 + a2 * h2) * (2.0 / (3.0 * s * s));
  return vec4f(normalize(vec3f(-g.x, 1.0, -g.y)), (h0 + h1 + h2) / 3.0);
}
// ---- what the world's coarse cells cannot hold: the land's smaller shapes, of the place's own kind and following its
// lie (in world metres, so they stay put as the window moves). Dunes lie across the prevailing wind where there is sand;
// steep and rocky ground is broken into crags and ribs (far more round the mountains); everywhere the ground swells a
// little. Beyond the window only, coming in over its first 400 m. Each part fades where it would be finer than the mesh
// (vertices) or a pixel (light): nothing shimmers far off, nothing pops.
// (the dunes' way: across the prevailing wind of every place, west by a little north; fixed, as the wind veers in play)
const DUNE_DIR = vec2f(0.963, 0.270);
// How much of each kind of shape a spot of the coarse world has: dunes, crags, swells (metres of height).
fn reliefAmp(fw : Far, ob : f32) -> vec3f {
  let slope = length(fw.g);
  // (none on water or ice, and coming in over the first 60 m or so of shore, so that lakes keep a level rim; a world
  // packed without the shore's code reads nothing there, and has the shapes everywhere off the water)
  let shoreK = select(smoothstep(0.02, 1.0, -fw.shore), 1.0, fw.shore == 0.0);
  let dry = (1.0 - smoothstep(0.02, 0.4, fw.water)) * (1.0 - smoothstep(0.05, 0.5, fw.ice)) * shoreK;
  let sand = smoothstep(0.15, 0.7, fw.a.x) * (1.0 - smoothstep(0.35, 0.7, slope));
  let rugged = F.farLand.w;                       // (how sharp this place's hills are: the mountains most)
  let crag = (2.0 + 26.0 * rugged) * smoothstep(0.15, 0.8, slope) + 5.0 * fw.b.x * (1.0 - sand);
  return vec3f(12.0 * sand, crag, 2.5 + 3.0 * rugged) * dry * smoothstep(0.0, 400.0, ob);
}
// The dunes: a long gentle back to the wind, a sharp brink, a steep slip face; their crests bent by a slow noise and
// broken into lengths, in fields with flat floors between. (height 0..1 and its slope per metre, from the profile)
fn duneAt(q : vec2f) -> vec3f {
  let w = textureSampleLevel(tNoise, sTri, q / 3100.0 + vec2f(0.21, 0.57), 0.0);
  let p = dot(q, DUNE_DIR) / 150.0 + w.r * 3.0 + w.b * 1.2;
  let s = fract(p); let c = 0.72;
  let back = 1.0 - (1.0 - s / c) * (1.0 - s / c);
  let h = select((1.0 - s) / (1.0 - c), back, s < c);
  let dh = select(-1.0 / (1.0 - c), 2.0 * (1.0 - s / c) / c, s < c);
  let field = smoothstep(0.30, 0.62, w.g) * (0.55 + 0.45 * smoothstep(0.25, 0.65, textureSampleLevel(tNoise, sTri, q / 900.0 + vec2f(0.43, 0.09), 0.0).a));
  return vec3f(h - 0.5, DUNE_DIR * dh / 150.0) * field;
}
// Crags and ribs (ridged noise, two sizes) and swells (plain noise): x crag, y swell, each about -0.5..0.5.
// (texel of the first: 1500 m / 256 = 5.9 m; lod is the mip level read)
// (the smaller ribs are read only while they are bigger than a pixel or a piece: lod under 2.5)
fn cragAt(q : vec2f, lod : f32) -> vec2f {
  let a = textureSampleLevel(tNoise, sTri, q / 1500.0 + vec2f(0.31, 0.83), lod);
  var b = 0.5;
  if (lod < 2.5) { b = mix(textureSampleLevel(tNoise, sTri, q / 420.0 + vec2f(0.67, 0.29), lod - 1.84).g, 0.5, smoothstep(1.5, 2.5, lod)); }
  let ra = 1.0 - abs(2.0 * a.r - 1.0); let rb = 1.0 - abs(2.0 * b - 1.0);
  return vec2f((ra * ra - 0.42) * 0.7 + (rb * rb - 0.42) * 0.3, a.a - 0.5);
}
// Height of these shapes at a spot, for a vertex of the mesh (whose pieces are about d / 66 m across at d m off).
fn reliefHeight(xz : vec2f, fw : Far, ob : f32) -> f32 {
  let amp = reliefAmp(fw, ob);
  if (amp.x + amp.y + amp.z < 0.01) { return 0.0; }
  let q = xz + F.world.xy;
  let cell = distance(xz, F.cam.xz) / 66.0;
  // (the dunes, 150 m from crest to crest, while a piece is under a quarter of that; the crags read from the mips that
  // a piece spans, and let go as those become a blur)
  var h = 0.0;
  let dk = amp.x * (1.0 - smoothstep(24.0, 40.0, cell));
  if (dk > 0.01) { h = duneAt(q).x * dk; }
  let lod = log2(max(cell * 1.5, 1.0) / 5.86);
  let k = cragAt(q, lod);
  h += (k.x * amp.y * (1.0 - smoothstep(2.5, 4.5, lod)) + k.y * amp.z) ;
  return h;
}
// The same shapes for the light, at a pixel spanning px metres: their slope (rise per metre in x, z).
// (pxD: how far a pixel reaches across the dunes' crests, which is what makes them shimmer, not the pixel's length)
fn reliefSlope(xz : vec2f, fw : Far, ob : f32, px : f32, pxD : f32) -> vec2f {
  let amp = reliefAmp(fw, ob);
  if (amp.x + amp.y + amp.z < 0.01) { return vec2f(0.0); }
  let q = xz + F.world.xy;
  var g = vec2f(0.0);
  let dk = amp.x * (1.0 - smoothstep(35.0, 70.0, pxD));
  if (dk > 0.01) { g = duneAt(q).yz * dk; }
  let s = max(px * 0.5, 4.0);
  let lod = log2(max(px * 0.5, 1.0) / 5.86);
  let k0 = cragAt(q, lod); let kx = cragAt(q + vec2f(s, 0.0), lod); let kz = cragAt(q + vec2f(0.0, s), lod);
  let fade = 1.0 - smoothstep(3.0, 5.0, lod);
  g += (vec2f(kx.x - k0.x, kz.x - k0.x) * amp.y * fade + vec2f(kx.y - k0.y, kz.y - k0.y) * amp.z) / s;
  return g;
}
// The land's height at a spot (x), and the coarse world's open water there (y: read from the same four cells; 0 where
// the world's land is not read, as inside the window or where the place is one map).
fn landAtW(xz : vec2f) -> vec2f {
  let o = outsideBy(xz);
  if (F.world.z > 0.0) {
    if (o < -64.0) { return vec2f(fieldBilinear(tH, xz).r, 0.0); }
    let fw = worldAt(xz);
    var wh = fw.h;
    if (o > 0.0) { wh += reliefHeight(xz, fw, o); }
    if (o >= 0.0) { return vec2f(wh, fw.water); }
    return vec2f(mix(fieldBilinear(tH, xz).r, wh, smoothstep(-64.0, 0.0, o)), fw.water);
  }
  let h = fieldBilinear(tH, xz).r;
  if (o <= 0.0 || F.farLand.z <= 0.0) { return vec2f(h, 0.0); }
  return vec2f(mix(h, farHeight(xz), smoothstep(0.0, 400.0, o)), 0.0);
}
fn landAt(xz : vec2f) -> f32 {
  let o = outsideBy(xz);
  if (F.world.z > 0.0) {
    if (o < -64.0) { return fieldBilinear(tH, xz).r; }
    let fw = worldAt(xz);
    var wh = fw.h;
    if (o > 0.0) { wh += reliefHeight(xz, fw, o); }
    if (o >= 0.0) { return wh; }
    return mix(fieldBilinear(tH, xz).r, wh, smoothstep(-64.0, 0.0, o));
  }
  let h = fieldBilinear(tH, xz).r;
  if (o <= 0.0 || F.farLand.z <= 0.0) { return h; }
  return mix(h, farHeight(xz), smoothstep(0.0, 400.0, o));
}
// (where the land beyond borrows what lies on it: the map's own ground, mirrored out from its edge)
// Where a tiling noise is read at a spot, at a scale (m): the same wherever the window is in the world (the window's
// corner is added as the fraction of a tile it is, so the numbers stay small and exact).
fn wuv(xz : vec2f, s : f32) -> vec2f { return xz / s + fract(F.world.xy / s); }
`;

// The same materials run on both ground packs. Inputs are already sampled
// for this pixel. The cut mask belongs to the journal, not to gravity's
// cracks and missing grass (which can both be present on intact ground).
const EXPOSED_BED = /* wgsl */`
// Exposed bed.
var scar = 0.;
if (excavated > .01) {
  let edge = excavated + (nMid.b-.5)*.17 + (nNear.r-.5)*.12;
  let face = smoothstep(.2,1.05,slope + .26*(nMid.g-.5));
  let debris = max(sandCover,snow)*(1.-face);
  scar = smoothstep(.035,.76,edge)*(1.-max(ice,glass))*(1.-.44*debris);
  let strataPx = max(px,wpxH);
  let close = 1.-smoothstep(.08,.42,strataPx);
  let grade = ground*.87 + dot(xz+F.world.xy,vec2f(.028,-.046));
  let bed = fract(grade+(nMid.g-.5)*.75+(nNear.a-.5)*.11);
  let width = min(.24,.022+.73*strataPx);
  let seam = (1.-smoothstep(.012,.04+width,abs(bed-.31)))*close*face;
  let lip = (1.-smoothstep(0.,.07+width,abs(bed-.40)))*close*face;
  let hue = smoothstep(.08,.84,bed)*smoothstep(.0,.15,1.-bed)*close;
  let mineral = clamp(.27+.48*nMid.r+(hue-.36)*.32+.22*(grain-.5),.0,1.);
  // The same sand, snow and vegetation channels as the distant ground.
  var soilTone = vec3f(.226,.112,.052); // prairie loam over limestone
  var stoneTone = vec3f(.36,.279,.192);
  if (F.farMat.x>.5) { soilTone=vec3f(.43,.208,.088); stoneTone=vec3f(.54,.288,.136); }
  else if (F.farMat.y>.5) { soilTone=vec3f(.181,.156,.139); stoneTone=vec3f(.345,.384,.422); }
  else if (F.farMat.z>.9) { soilTone=vec3f(.204,.076,.039); stoneTone=vec3f(.151,.158,.145); }
  let pocket = smoothstep(.18,4.8,-hollow);
  let rockFace = smoothstep(.21,.86,face+.31*nNear.g+.17*nMid.b);
  let clay = mix(soilTone,stoneTone,rockFace)*(.69+.55*mineral);
  let dark = (1.-.36*wet)*(1.-.49*clamp(X.x,0.,1.))*(1.-.21*pocket);
  c = mix(c,clay*(1.+.21*lip-.34*seam)*dark,scar);
  cav *= 1.-scar*(.33*pocket+.27*seam+.13*(1.-face));
  // Orient the ledges on the real land normal. Light from a moving orb
  // and the sun then trace the same facet, even across a projection seam.
  let ledge = vec3f((nNear.g-.5)*.34, .31*lip-.24*seam, (nNear.b-.5)*.34);
  n = normalize(mix(n,normalize(v.nrm+ledge*close),scar*.83));
  canopy *= 1.-scar;
}
// End exposed bed.
`;

export function terrainPainted(usePbrTex = true, fast = mobileLand, canopy = false, crowns = false) {
  const crisp = crispGround && relief;
  const footprint = usePbrTex ? (transport?'microPx * .94':'px * 0.68') : (transport?'microPx * 1.22':'px');
  const bedFootprint = wildPhysics ? `max(select(0.,wpxH,scar>.32),${footprint})` : footprint;
  return /* wgsl */`
${FRAME}
@group(1) @binding(0) var tH : texture_2d<f32>;        // height of the solid surface: ground + sand + snow + ice (32-bit, read by hand)
@group(1) @binding(1) var tD : texture_2d<f32>;        // water depth (32-bit, read by hand)
@group(1) @binding(2) var tL : texture_2d<f32>;        // sand, snow, leaves, ash (depths, m)
@group(1) @binding(3) var tS : texture_2d<f32>;        // wetness, temperature, fuel, fire
@group(1) @binding(4) var tX : texture_2d<f32>;        // char, canopy, glass, grip
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var tK : texture_2d<f32>;        // sky map: rain, sunlight reaching the ground, cloud, smoke
@group(1) @binding(8) var tFi : texture_2d<f32>;       // the fine window: trodden, ripple height, ripple speed, brushed
@group(1) @binding(9) var sRep : sampler;
@group(1) @binding(10) var tV : texture_2d<f32>;       // water velocity x, z, ice, depth
@group(1) @binding(11) var tSh : texture_2d<f32>;      // light: top of the shadow, its height above the ground, smoothed ground height
@group(1) @binding(12) var tPaint : texture_2d<f32>;   // what the bare ground is: rock, gravel, cracked mud, how green
@group(1) @binding(13) var tNoise : texture_2d<f32>;   // four tiling noises
@group(1) @binding(14) var sTri : sampler;
@group(1) @binding(15) var tWind : texture_2d<f32>;    // the wind near the ground: x, z (m/s)
@group(1) @binding(16) var tE : texture_2d<f32>;       // marks: cracked 0..1, pressed down (m), flattened 0..1
@group(1) @binding(17) var tB : texture_2d<f32>;       // flowers: how thickly they grow, petals left, scorched, frosted
@group(1) @binding(19) var tGr : texture_2d<f32>;      // grass: height, overgrowth and bend
@group(1) @binding(18) var tKind : texture_2d<f32>;    // which kind of flower grows where (from the map; read cell by cell)
@group(1) @binding(20) var tWorld : texture_2d<u32>;   // a place that is a world: the whole of it, coarsely (see stream.js packWorld)
@group(1) @binding(21) var<storage, read> farL : array<u32>;   // light on the distant land, a cell of the coarse world each (farlight.js)
@group(1) @binding(23) var<storage, read> farGI : array<vec2u>;  // Colab AAA 1024^2: .x=(4-bounce GI sqrt RGB, SkyAO), .y=(BentNormal XYZ, Cavity) [vertex-sampled!]
@group(1) @binding(24) var<storage, read> pbrAtlas : array<vec2u>; // Colab AI 8x(512^2+mips): fallback SSBO when texLimit < 18
@group(1) @binding(25) var<storage, read> waterPack : array<u32>;// Colab AAA 32x128^2: JONSWAP FFT wave normals (xy), crest foam (z), photon caustics (w)
${usePbrTex ? `@group(1) @binding(26) var tPbrAlb : texture_2d_array<f32>; // Colab AI 8x512^2 hardware-mipmapped Albedo RGB + Roughness
@group(1) @binding(27) var tPbrNrm : texture_2d_array<f32>; // Colab AI 8x512^2 hardware-mipmapped Normal XZ + Height + Micro-AO` : ''}
${FIELD_READ}
${LOD_WGSL}
${SKY}
${MARK}
${CLOUD_SAMPLE}
${FLORA}
${FAR_LIGHT_READ}
${DITHER}
// The large-scale light on land seen from some way off (farlight.js): x for the sky's light (how much of the sky the
// valley it lies in leaves open, and its ridge or gully), y for the sun's (the ridge or gully only). Near the eye the
// land's own shapes carry this and it fades out, so the near light stays as it was.
fn farShade(fl : vec4f, dist : f32) -> vec2f {
  let w = smoothstep(60.0, 600.0, dist);
  let ridge = 1.0 + (fl.w - 0.5) * (0.7 * w + 0.4 * smoothstep(3000.0, 9000.0, dist));
  return vec2f(mix(1.0, 0.15 + 0.85 * fl.z * fl.z, w) * ridge, ridge);
}
// Colab AAA 4-Bounce World GI + 384-Ray Sky AO + Directional Bent Normal + Multi-Scale Cavity (0 texture slots!)
struct FarGI { gi : vec3f, ao : f32, bn : vec3f, cav : f32 }
fn farGICell(i : vec2i, n : i32, offset : i32) -> vec2u {
  var c = i;
  if (any(i < vec2i(0)) || any(i >= vec2i(n))) {
    let p = 2 * n;
    c = ((i % vec2i(p)) + vec2i(p)) % vec2i(p);
    c = select(c, vec2i(p - 1) - c, c >= vec2i(n));
  }
  return farGI[offset+c.y * n + c.x];
}
fn farGIAt(xz : vec2f) -> FarGI {
  let coord=xz+F.world.xy;
  let home=F.raySun.w>0. && all(coord>=vec2f(9216.)) && all(coord<vec2f(12288.));
  let n=select(1024,512,F.raySun.w>0. && !home);
  let offset=select(0,262144,home);
  let f=select(coord*(f32(n)/F.world.z),(coord-9216.)/3.,home)-.5;
  let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let w00 = farGICell(i, n, offset); let w10 = farGICell(i + vec2i(1, 0), n, offset);
  let w01 = farGICell(i + vec2i(0, 1), n, offset); let w11 = farGICell(i + vec2i(1, 1), n, offset);
  let a = mix(mix(unpack4x8unorm(w00.x), unpack4x8unorm(w10.x), u.x), mix(unpack4x8unorm(w01.x), unpack4x8unorm(w11.x), u.x), u.y);
  let b = mix(mix(unpack4x8unorm(w00.y), unpack4x8unorm(w10.y), u.x), mix(unpack4x8unorm(w01.y), unpack4x8unorm(w11.y), u.x), u.y);
  var o : FarGI;
  o.gi = min(a.rgb * a.rgb * 2.0, vec3f(1.8));
  o.ao = a.a;
  if(F.raySun.w>=3.){
    let xzDir=b.rb*2.-1.;
    o.bn=normalize(vec3f(xzDir.x,sqrt(max(.0001,1.-dot(xzDir,xzDir))),xzDir.y));
    let angles=(vec4u(w00.y,w10.y,w01.y,w11.y)>>vec4u(8u))&vec4u(255u);
    let low=vec4f(angles&vec4u(15u))/15.;
    let mid=vec4f(angles>>vec4u(4u))/15.;
    let fSun=clamp((F.sunDir.y-.075)/max(.06,F.raySun.y-.075),0.,1.);
    let trans=mix(low,mid,smoothstep(0.,.5,fSun));
    let proj=mix(mix(trans.x,trans.y,u.x),mix(trans.z,trans.w,u.x),u.y);
    o.cav=mix(proj,b.a,smoothstep(.5,1.,fSun));
  }else{
    o.bn = normalize(b.rgb * 2.0 - 1.0 + vec3f(0.0, 1e-4, 0.0));
    o.cav = b.a;
  }
  return o;
}
// Colab AI Photorealistic 8-Material Mipmapped Terrain PBR lookup (SDXL + Marigold AI Normals/Roughness/AO, 0 texture slots!)
struct PbrTap { alb : vec3f, rough : f32, nrm : vec2f, h : f32, ao : f32 }
fn pbrMipTap(tile : u32, uvIn : vec2f, lodIn : f32) -> PbrTap {
  let is1k = arrayLength(&pbrAtlas) >= 10000000u;
  let baseN = select(512u, 1024u, is1k);
  let tileStride = select(349184u, 1396736u, is1k);
  let m = u32(clamp(round(lodIn), 0.0, 4.0));
  var mOff = tile * tileStride;
  var sz = baseN;
  if (m >= 1u) { mOff += sz * sz; sz >>= 1u; }
  if (m >= 2u) { mOff += sz * sz; sz >>= 1u; }
  if (m >= 3u) { mOff += sz * sz; sz >>= 1u; }
  if (m >= 4u) { mOff += sz * sz; sz >>= 1u; }
  let mask = sz - 1u;
  let g = fract(uvIn) * f32(sz) - 0.5; let fl = floor(g); let i = vec2i(fl); let f = g - fl;
  let x0 = u32(i.x) & mask; let x1 = (x0 + 1u) & mask;
  let y0 = u32(i.y) & mask; let y1 = (y0 + 1u) & mask;
  let row0 = mOff + y0 * sz; let row1 = mOff + y1 * sz;
  let t00 = pbrAtlas[row0 + x0]; let t10 = pbrAtlas[row0 + x1];
  let t01 = pbrAtlas[row1 + x0]; let t11 = pbrAtlas[row1 + x1];
  let a = mix(mix(unpack4x8unorm(t00.x), unpack4x8unorm(t10.x), f.x), mix(unpack4x8unorm(t01.x), unpack4x8unorm(t11.x), f.x), f.y);
  let b = mix(mix(unpack4x8unorm(t00.y), unpack4x8unorm(t10.y), f.x), mix(unpack4x8unorm(t01.y), unpack4x8unorm(t11.y), f.x), f.y);
  return PbrTap(a.rgb, a.a, b.xy * 2.0 - 1.0, b.z, b.w);
}
// Colab AAA JONSWAP FFT Spectral Water Waves + 134M-Photon Refractive Caustics (32 x 128^2 seamless 8 s loop!)
fn waterFrameAt(fr : u32, uvIn : vec2f) -> vec4f {
  let g = fract(uvIn) * 128.0 - 0.5; let fl = floor(g); let i = vec2i(fl); let f = g - fl;
  let x0 = u32(i.x & 127); let x1 = (x0 + 1u) & 127u;
  let y0 = u32(i.y & 127); let y1 = (y0 + 1u) & 127u;
  let base = fr * 16384u;
  let c00 = unpack4x8unorm(waterPack[base + (y0 << 7u) + x0]);
  let c10 = unpack4x8unorm(waterPack[base + (y0 << 7u) + x1]);
  let c01 = unpack4x8unorm(waterPack[base + (y1 << 7u) + x0]);
  let c11 = unpack4x8unorm(waterPack[base + (y1 << 7u) + x1]);
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}
fn waterPackAt(uvIn : vec2f, tSec : f32) -> vec4f {
  let ft = fract(tSec * 0.125) * 32.0;
  let f0 = u32(floor(ft)) & 31u; let f1 = (f0 + 1u) & 31u;
  return mix(waterFrameAt(f0, uvIn), waterFrameAt(f1, uvIn), fract(ft));
}
// The lie of the land as the sun sees it, steeper the further off: haze and distance flatten slopes that up close read
// plainly (the rolls of the prairie, a mountain's flanks), so far off the land's broad lie (the mesh's own normal, not
// the small ripples painted on it) is tilted further, and sunward sides stay brighter than the sides turned away.
fn farSlope(n : vec3f, nm : vec3f, dist : f32) -> vec3f {
  let m = normalize(nm);
  // (more again kilometres off, where the haze has most of the colour: there the light and shade are all that is left)
  return normalize(n + vec3f(m.x, 0.0, m.z) * (1.2 * smoothstep(200.0, 2500.0, dist) + 0.9 * smoothstep(3000.0, 9000.0, dist)));
}
// The wind at a spot as flowers feel it: the field's, with the winds and whirls a power drives worked in as the
// simulation works them in (they are too small for the wind's own grid).
fn flWind(base : vec2f, field : vec2f) -> vec2f {
  var wnd = field; var Sx = vec2f(0.0); var Fx = 0.0;
  for (var i = 0; i < 4; i++) {
    let s4 = F.streams[i * 2]; if (s4.w <= 0.0) { continue; }
    let f = 1.0 - smoothstep(0.5, 1.0, distance(base, s4.xy) / max(s4.z, 0.01));
    Sx += F.streams[i * 2 + 1].xy * (s4.w * f); Fx += f;
  }
  if (Fx > 0.0) { wnd = mix(wnd, Sx / Fx, min(Fx, 1.0)); }
  for (var i = 0; i < 4; i++) {
    let w = F.whirls[i]; if (w.w <= 0.0) { continue; }
    let r = base - w.xy; let d = length(r); let f = 1.0 - smoothstep(0.5, 1.0, d / max(w.z, 0.01));
    if (f <= 0.0) { continue; }
    let rn = r / max(d, 0.3); let x = d / max(w.z * 0.33, 0.5); let swirl = w.w * x / (0.5 + 0.5 * x * x);
    wnd += (vec2f(-rn.y, rn.x) * swirl - rn * swirl * 0.4) * f;
  }
  return wnd;
}

struct VOut {
  @builtin(position) pos : vec4f,
  @location(0) world : vec3f,
  @location(1) nrm : vec3f,        // of the solid ground (the water's own surface is worked out per pixel)
  @location(2) water : f32,        // water depth at this vertex
  @location(3) shore : vec3f,      // a pond at rest near the eye: x its level times y, y how sure 0..1, z how much of it to use
  @location(4) giAo : vec4f,       // Colab AAA 4-bounce GI (rgb) + Sky AO (a), evaluated per vertex (21 m/cell -> ~50x faster!)
  @location(5) bnCav : vec4f,      // Colab AAA Bent Normal (xyz) + Multi-Scale Cavity (w; <0 when inactive)
  ${relief?'@location(6) detailOffset:vec2f,':''}
}

${LAND_WGSL}fn mirrorUV(uv : vec2f) -> vec2f { let t = fract(uv * 0.5) * 2.0; return select(t, 2.0 - t, t > vec2f(1.0)); }
// The level of a pond at rest about a spot of the window, from the four cells round it (those fieldBilinear reads):
// x the level times y, y how sure 0..1 (every wet cell at one level within 2-4 cm), z how much of it to use (y where
// there is water; 1 on bone-dry ground, which has no level of its own but takes its wet neighbours'). A cell's say
// grows over its first 4 mm of water, so the first film of rain fades the edge out over a second or so and never
// switches it in a frame. (Where it is used the depth drawn is never more than the cells' own: at rest that never
// binds, as the cells' depth read across a rim is at least the level's; but a dry hollow below a pond's level, which
// the map leaves beyond the pond's rim and the water has not reached, stays dry instead of taking the pond's level.)
fn shoreLevel(xz : vec2f) -> vec3f {
  let m = vec2i(i32(F.map.z) - 1);
  let fl = floor(xz / F.map.y - 0.5);
  let i0 = clamp(vec2i(fl), vec2i(0), m); let i1 = clamp(vec2i(fl) + 1, vec2i(0), m);
  let a = vec2i(i1.x, i0.y); let b = vec2i(i0.x, i1.y);
  let d = vec4f(textureLoad(tD, i0, 0).r, textureLoad(tD, a, 0).r, textureLoad(tD, b, 0).r, textureLoad(tD, i1, 0).r);
  if (all(d == vec4f(0.0))) { return vec3f(0.0, 0.0, 1.0); }
  let hc = vec4f(textureLoad(tH, i0, 0).r, textureLoad(tH, a, 0).r, textureLoad(tH, b, 0).r, textureLoad(tH, i1, 0).r);
  let say = smoothstep(vec4f(0.0), vec4f(0.004), d);
  let L = dot(hc + d, say) / max(dot(say, vec4f(1.0)), 1e-6);
  let off = abs(hc + d - vec4f(L)) * say;
  // (running water keeps the cells' depth: a creek one cell wide is level in its own block and would be drawn a
  // thread; the speed of the deepest of the four cells, which is the stream's own where there is one)
  let ib = select(select(i1, b, d.z > d.w), select(a, i0, d.x > d.y), max(d.x, d.y) > max(d.z, d.w));
  let flow = 1.0 - smoothstep(0.05, 0.2, length(textureLoad(tV, ib, 0).xy));
  let y = (1.0 - smoothstep(0.02, 0.04, max(max(off.x, off.y), max(off.z, off.w)))) * flow;
  return vec3f(L * y, y, y);
}

@vertex fn vs(@location(0) grid : vec2f, @location(1) inst : vec4f) -> VOut {
  var xz = inst.xy + grid * inst.z;
  // slide the in-between vertices onto the coarser grid as this level reaches the end of its range
  let k = lodMorph(grid, inst, xz);
  xz -= fract(grid * 0.5) * 2.0 * inst.z * k;
  let hw = landAtW(xz);
  let h = hw.x;
  // (beyond the window of a world only the world's water counts: the window's is not read there. hw.y is the world's
  // water wherever wb > 0, read from the same cells as the height)
  let wb = worldBlend(xz);
  var depth = 0.0;
  if (wb >= 1.0) { depth = hw.y; }
  else {
    // (the window's water read once, and only where it is used)
    let out = outsideBy(xz) > 0.0;
    var d0 = 0.0;
    if (!(out && F.farLand.z > 0.0)) { d0 = fieldBilinear(tD, xz).r; }
    depth = d0;
    if (wb > 0.0) { depth = mix(select(d0, 0.0, out), hw.y, wb); }
  }
  // (ponds at rest are level to their edge: near the eye the pond's own level is drawn where it meets the ground, not
  // the depth read over 3 m cells, which drew stairs at every rim with the water a metre or two up the bank. Running
  // water, a spreading flood and the first film of rain keep the cells' depth, faded in and out, never in one frame)
  var shore = vec3f(0.0);
  let lw = select(0.0, select(1.0 - k, 1.0, inst.z < 3.0), inst.z < 6.0);
  if (lw > 0.0 && wb < 1.0 && outsideBy(xz) <= 0.0) {
    let sl = shoreLevel(xz);
    let own = select(0.0, min(max(sl.x / max(sl.y, 1e-4) - h, 0.0), depth), sl.y > 1e-4);
    shore = vec3f(sl.x, sl.y, sl.z * lw * (1.0 - wb));      // (faded out over a world's 64 m blend to its coarse water)
    depth = mix(depth, own, shore.z);
  }
  // the lie of the land, from the heights a little way off on each side (further off where the pieces are coarse)
  let e = max(F.map.y, inst.z * (1.0 + k));
  let hx0 = landAt(xz - vec2f(e, 0.0)); let hx1 = landAt(xz + vec2f(e, 0.0));
  let hz0 = landAt(xz - vec2f(0.0, e)); let hz1 = landAt(xz + vec2f(0.0, e));
  var o : VOut;
  o.world = vec3f(xz.x, h + depth, xz.y);
  ${relief?'o.detailOffset=xz-F.cam.xz;':''}
  o.nrm = vec3f(hx0 - hx1, 2.0 * e, hz0 - hz1);
  o.water = depth;
  o.shore = shore;
  if (F.world.z > 0.0 && arrayLength(&farGI) >= 65536u) {
    let fgi = farGIAt(xz);
    o.giAo = vec4f(fgi.gi, fgi.ao);
    o.bnCav = vec4f(fgi.bn, fgi.cav);
  } else {
    o.giAo = vec4f(0.0, 0.0, 0.0, 1.0);
    o.bnCav = vec4f(0.0, 1.0, 0.0, -1.0);
  }
  o.pos = toClip(o.world);
  // (cloud and smoke in front of the ground come from the clouds' picture, in airBetween)
  return o;
}

// The clouds' shadow map (how clear the sky is over a spot) read smoothly: a cubic B-spline from four reads, over
// pairs of its texels (they are 90 m, and read as they are their steps showed as jagged rims on the clouds
// reflected in water; a reflection on a ruffled surface is soft anyway).
fn cloudMapSmooth(uv : vec2f) -> f32 {
  let size = vec2f(textureDimensions(tSkyPic).xy) * 0.5;
  let x = clamp(uv, vec2f(0.0), vec2f(1.0)) * size - 0.5; let i = floor(x); let f = x - i;
  let f2 = f * f; let f3 = f2 * f;
  let w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0; let w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  let w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0; let w3 = f3 / 6.0;
  let g0 = w0 + w1; let g1 = w2 + w3;
  let a = (i + w1 / g0 - 0.5) / size; let b = (i + 1.5 + w3 / g1) / size;
  return (textureSampleLevel(tSkyPic, sSkyPic, a, 2, 0.0).r * g0.x + textureSampleLevel(tSkyPic, sSkyPic, vec2f(b.x, a.y), 2, 0.0).r * g1.x) * g0.y
       + (textureSampleLevel(tSkyPic, sSkyPic, vec2f(a.x, b.y), 2, 0.0).r * g0.x + textureSampleLevel(tSkyPic, sSkyPic, b, 2, 0.0).r * g1.x) * g1.y;
}
// A number 0..1 from a cell and a seed (the water's sparkles).
fn hash2i(c : vec2i, k : i32) -> f32 {
  var h = u32(c.x) * 374761393u + u32(c.y) * 668265263u + u32(k) * 2246822519u;
  h = (h ^ (h >> 13u)) * 1274126177u; h = h ^ (h >> 16u);
  return f32(h & 0xffffu) / 65535.0;
}
// Distance from p to the segment a-b.
fn segDist(p : vec2f, a : vec2f, b : vec2f) -> f32 {
  let ab = b - a; let t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return distance(p, a + ab * t);
}

// ---- forests seen from afar (helpers for the crowns painted in fs)
// A crown's own numbers: one hash of its cell in the world, four bytes of it.
fn crownHash(c : vec2i) -> vec4f {
  var h = (u32(c.x) * 1597334677u) ^ (u32(c.y) * 3812015801u);
  h = h * 747796405u + 2891336453u; h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; h = (h >> 22u) ^ h;
  return unpack4x8unorm(h);
}
// How thickly trees stand at a spot (0..1): the window's canopy, the world's own beyond it (its nearest coarse cell:
// the caller wobbles the spot, so the cells' squares do not show), the map's own mirrored past a lone map's edge.
fn crownCanopy(p : vec2f) -> f32 {
  let o = outsideBy(p);
  var k = 0.0;
  if (o < 0.0) { k = textureSampleLevel(tX, sLin, p / F.map.x, 0.0).y; }
  if (F.world.z > 0.0) {
    let wb = smoothstep(-64.0, 0.0, o);
    if (wb > 0.0) { k = mix(k, unpack4x8unorm(worldCell(vec2i(floor(worldUV(p).xy + 0.5))).z).w, wb); }
  } else if (o >= 0.0 && F.farLand.z > 0.0) { k = textureSampleLevel(tX, sLin, mirrorUV(p / F.map.x), 0.0).y * F.farMat.w; }
  return k;
}
// The crowns of a forest seen from above, at q (world m): a jittered lattice of crowns s apart, as many standing
// as the canopy is thick (dens). Of the topmost crown at q: its surface's normal (xyz) and how much of q it covers
// (w: 0 in a gap between crowns); that crown's own tone 0..1; and how much of q lies in the shadow of a crown (sh: the
// way to the sun, in m over the ground, as far as a crown's shadow falls).
struct Crown { n : vec4f, tone : f32, shadow : f32 }
fn crownAt(q : vec2f, s : f32, style : f32, dens : f32, sh : vec2f) -> Crown {
  let g0 = vec2i(floor(q / s - 0.5));
  var o : Crown; o.n = vec4f(0.0, 1.0, 0.0, 0.0); o.tone = 0.5; o.shadow = 0.0;
  var best = -1.0;
  for (var j = 0; j < 2; j++) { for (var i = 0; i < 2; i++) {
    let c = g0 + vec2i(i, j);
    let hs = crownHash(c);
    if (hs.w > dens * 1.35) { continue; }
    let mid = (vec2f(c) + 0.5 + (hs.xy - 0.5) * 0.75) * s;
    // (a pine is a narrow cone, the ground shows between them; broad-leaved crowns nearly meet; palms are stars)
    var r = s * select(select(0.35 + 0.20 * hs.z, 0.38 + 0.26 * hs.z, style > 1.5 && style < 2.5), 0.28 + 0.20 * hs.z, style < 1.5);
    var d = (q - mid) / r;
    // (a palm's crown is a star of fronds, not a ball)
    var star = 1.0;
    if (style > 2.5) { let a = atan2(d.y, d.x); star = 1.0 / (0.72 + 0.28 * cos(a * 7.0 + hs.x * 40.0)); d *= star; }
    // (its shadow: the same crown, moved away from the sun, a little softer)
    let ds = (q + sh * (0.6 + 0.4 * hs.z) - mid) / r * star;
    o.shadow = max(o.shadow, 1.0 - smoothstep(0.6, 1.1, dot(ds, ds)));
    let dd = dot(d, d);
    if (dd >= 1.0) { continue; }
    let top = (1.0 - dd) * r * (0.7 + 0.6 * hs.z);           // (taller crowns stand over smaller ones)
    if (top > best) {
      best = top;
      // a pine's is a cone, the others' a dome
      let nn = select(normalize(vec3f(d.x, sqrt(1.0 - dd) + 0.25, d.y)), normalize(vec3f(d.x * 1.3, 0.85, d.y * 1.3)), style < 1.5);
      o.n = vec4f(nn, 1.0 - smoothstep(0.72, 1.0, dd)); o.tone = hs.z;
    }
  } }
  return o;
}

// ---- tall grass seen from afar (helpers for fs)
// The prairie is a patchwork of grasses, not one sward: stands some tens of metres across, each its own tint (bronze
// bluestem, blue-green, pale straw, deep green), running softly into the next. In world metres; 4 hashes.
fn grassPatch(p : vec2f) -> vec3f {
  let sz = 64.0;
  let g = p / sz - 0.5; let g0 = vec2i(floor(g));
  var tint = vec3f(0.0); var wsum = 0.0;
  for (var j = 0; j < 2; j++) { for (var i = 0; i < 2; i++) {
    let c = g0 + vec2i(i, j);
    let h = crownHash(c + vec2i(7919, 104729));
    let d = distance(p / sz, vec2f(c) + 0.5 + (h.xy - 0.5) * 0.9);
    let w = exp(-d * d * 9.0);
    var t = vec3f(1.0);
    if (h.z < 0.22) { t = vec3f(1.09, 0.95, 0.84); } else if (h.z < 0.40) { t = vec3f(0.92, 1.00, 0.98); }
    else if (h.z < 0.58) { t = vec3f(1.09, 1.07, 0.95); } else if (h.z < 0.74) { t = vec3f(0.88, 0.96, 0.86); }
    tint += t * mix(0.6, 1.0, h.w) * w; wsum += w * mix(0.6, 1.0, h.w);
  } }
  return tint / max(wsum, 1e-4);
}

// ---- ground crazed into plates (helper for fs): the nearest of a scatter of points, one in each square of side 1,
// the squares counted from the world's corner, so the plates stay put as the window moves and nowhere repeat. p: the
// spot in squares from the window's corner (as wuv gives it), o: the square the window's corner is in, jit: how far a
// point may stray in its square, salt: a different scatter. x: how far the spot is from the border with the next
// plate (in squares), y: the plate's own random value 0..1, zw: the way across that border, out of this plate.
// (One pass over the 3 x 3 squares round the spot; the border is the one between the nearest two points, which is
// the true border everywhere but close by a corner where three plates meet.)
fn crazed(p : vec2f, o : vec2i, jit : f32, salt : i32) -> vec4f {
  let ip = floor(p); let fp = p - ip;
  let c0 = vec2i(ip) + o + vec2i(salt * 131, salt * 337);
  var d1 = 9.0; var d2 = 9.0; var q1 = vec2f(0.0); var q2 = vec2f(1.0, 0.0); var t1 = 0.0;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let h = crownHash(c0 + vec2i(i, j));
    let q = vec2f(f32(i), f32(j)) + 0.5 + (h.xy - 0.5) * jit - fp;
    let d = dot(q, q);
    if (d < d1) { d2 = d1; q2 = q1; d1 = d; q1 = q; t1 = h.z; } else if (d < d2) { d2 = d; q2 = q; }
  } }
  let g = normalize(q2 - q1 + vec2f(1e-5, 0.0));
  return vec4f(dot(0.5 * (q1 + q2), g), t1, g);
}

@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let xz = v.world.xz;
  let beyond = (F.farLand.z > 0.0 || F.world.z > 0.0) && outsideBy(xz) > 0.0;
  let uv = select(xz / F.map.x, mirrorUV(xz / F.map.x), beyond && F.world.z <= 0.0);
  let toEye = F.cam.xyz - v.world;
  let dist = length(toEye);
  let view = toEye / dist;
  var n = normalize(v.nrm);
  // (a world: beyond the window the shape between the mesh's vertices is read per pixel from the coarse world, over
  // about a pixel's reach; where a pixel spans many cells the mesh's own smooth shape is the better average)
  let wk = worldBlend(xz);
  let wpx = fwidth(xz.x) + fwidth(xz.y);
  let wpxD = abs(dot(dpdx(xz), DUNE_DIR)) + abs(dot(dpdy(xz), DUNE_DIR));
  let wpxH = fwidth(v.world.y);                                         // how much height a pixel spans (steep faces far off)
  var farHollow = 0.0;
  let wkM = worldBlendMat(xz, wk);
  var fw : Far;
  if (wkM > 0.0) { fw = worldAt(xz); }
  if (wk > 0.0) {
    let cellW = F.world.z / f32(textureDimensions(tWorld).x);
    // (only while a pixel spans under three cells or so: further off the cells are too small to show one by one, and
    // the mesh's smooth shape is as good and costs no reads)
    var wn = normalize(v.nrm);
    var near3 = 1.0 - smoothstep(2.0 * cellW, 3.0 * cellW, wpx * 0.5);
    // (the far knob's top step skips this beyond the window, F.worldx[0].x = 0: exactly what near3 = 0 gives)
    if (beyond && F.worldx[0].x < 0.5) { near3 = 0.0; }
    if (near3 > 0.0) {
      let ws = worldShape(xz, clamp(wpx * 0.5, cellW, 3.0 * cellW));
      farHollow = (fw.h - ws.w) * 3.0 * near3;
      wn = normalize(mix(wn, ws.xyz, near3));
    }
    // (and the smaller shapes the coarse world has no room for)
    ${fast ? 'if (wpx < 24.0) {' : ''}
    let rs = reliefSlope(xz, fw, outsideBy(xz), wpx, wpxD);
    wn = normalize(wn - vec3f(rs.x, 0.0, rs.y) * wn.y ${fast ? '* (1.0 - smoothstep(12.0, 24.0, wpx))' : ''});
    ${fast ? '}' : ''}
    n = normalize(mix(n, wn, wk));
  }
  let slope = sqrt(max(1.0 - n.y * n.y, 0.0)) / max(n.y, 0.05);        // rise over run

  // ---- noise, at three sizes (read first: these need to know how big a pixel is on the ground)
  let nFar = textureSample(tNoise, sTri, wuv(xz, 331.0) + vec2f(0.37, 0.11));
  let nMid = textureSample(tNoise, sTri, wuv(xz, 41.0));
  let nNear = textureSample(tNoise, sTri, wuv(xz, 4.7));
  let wd = F.wind.xy;
  let along = dot(xz, wd);
  // sand ripples: big ones a couple of metres apart that show from afar, fine ones under the feet
  // (the ripples' phase from the window's corner, a whole number of ripples off: so they stay put as it moves)
  let ph1 = along / 2.7 + fract(dot(F.world.xy, wd) / 2.7) + nMid.r * 1.0 + nFar.b * 2.2;
  let ph2 = along / 0.21 + fract(dot(F.world.xy, wd) / 0.21) + nNear.r * 0.55 + nMid.g * 1.6;
  let aa1 = 1.0 - smoothstep(0.16, 0.45, fwidth(ph1));
  let aa2 = 1.0 - smoothstep(0.16, 0.45, fwidth(ph2));
  let px = fwidth(xz.x) + fwidth(xz.y);                                // metres a pixel spans on the ground, roughly
  ${relief?'let microPx=max(fwidth(v.detailOffset.x),fwidth(v.detailOffset.y));':''}
  ${crisp?`// How the ground runs across a pixel, both ways. Seen from a low camera a pixel is a long thin strip of land,
  // and a picture read for its longest side alone is a blur a few steps from the feet.
  let bedX=dpdx(v.detailOffset); let bedY=dpdy(v.detailOffset);
  let bedUp=vec2f(dpdx(v.world.y),dpdy(v.world.y));`:''}

  // ---- the fields
  // (beyond the window of a world they are not read: there wk = wkM = 1, and the world's own values below replace
  // every one of them; X.w, the one lane carried over, is read by nothing)
  let winRead = !(beyond && F.world.z > 0.0);
  var L = vec4f(0.0); var Vw = vec4f(0.0); var S = vec4f(0.0); var X = vec4f(0.0); var P = vec4f(0.0);
  var Sh = vec4f(0.0); var E = vec4f(0.0);
  if (winRead) {
    L = textureSampleLevel(tL, sLin, uv, 0.0);
    Vw = textureSampleLevel(tV, sLin, uv, 0.0);
    S = textureSampleLevel(tS, sLin, uv, 0.0);
    X = textureSampleLevel(tX, sLin, uv, 0.0);
    P = textureSampleLevel(tPaint, sLin, uv, 0.0);
    if (F.farLand.z > 0.0) { P = mix(P, vec4f(0.0, 0.0, 0.0, P.a), smoothstep(-80.0, 40.0, outsideBy(xz))); }
    // (read a metre or so off at random: the trees' shadows are held cell by cell, 3 m squares, and read in place a
    // sparse wood's shade lay on the ground as a checkerboard; the owner's pictures of the wadi, build 916)
    Sh = textureSampleLevel(tSh, sLin, uv + (nNear.gb - 0.5) * (2.6 / F.map.x), 0.0);
    E = textureSampleLevel(tE, sLin, uv, 0.0);
  }
  // (the sky map covers twice the window: read beyond it too)
  let skyMap = cloudSky(textureSampleLevel(tK, sLin, xz / (2.0 * F.map.x) + 0.25, 0.0), v.world);
  // (from afar thin snow lying cell by cell is seen as a whole: four reads spread over a few cells)
  // (spread wider the further off, and turned a different way at every spot: a fixed square of reads kept the cells'
  // shape, and the snow's edge showed as rows of scallops from high up)
  if (F.farMat.y > 0.0 && px > 0.12 && !beyond) {
    let rr = clamp(px / F.map.y * 0.7, 0.9, 2.6) / F.map.z;
    let an = nNear.r * 6.2832 + nMid.b * 3.0;
    let o1 = vec2f(cos(an), sin(an)) * rr;
    let pair = textureSampleLevel(tL, sLin, uv + o1, 0.0).y + textureSampleLevel(tL, sLin, uv - o1, 0.0).y;
    ${canopy && fast ? `// Reuse the central bilinear sample on phones. The axis rotates in
    // world space, so panning the camera doesn't reshuffle the filter.
    L.y = (L.y + pair) * (1.0 / 3.0);` : `let o2 = vec2f(-o1.y, o1.x);
    L.y = 0.25 * (pair + textureSampleLevel(tL, sLin, uv + o2, 0.0).y + textureSampleLevel(tL, sLin, uv - o2, 0.0).y);`}
  }
  // (beyond the edge: plain ground of the place's own kind, nothing that has happened, none of the map's landmarks;
  // across a band at the edge the map's own ground turns into it, so that no straight line shows where the map ends)
  let bk = select(0.0, smoothstep(-80.0, 40.0, outsideBy(xz)), F.farLand.z > 0.0);
  if (bk > 0.0) {
    L = mix(L, vec4f(F.farMat.x, F.farMat.y * (1.0 - smoothstep(0.8, 1.3, slope)), 0.0, 0.0), bk);
    S.z = mix(S.z, F.farMat.z, bk); X.y = mix(X.y, X.y * F.farMat.w, bk);
  }
  // (a world: what lies on the land beyond is the world's own, from its coarse map)
  // (everything else read from the fields there would be their edge smeared outward in straight stripes)
  var farTall = 0.0; var farShore = 0.0;
  if (wkM > 0.0) {
    farShore = fw.shore;
    L = vec4f(mix(L.xy, fw.a.xy, wkM), mix(L.zw, vec2f(0.0), wk));
    S = vec4f(mix(S.x, select(0.2, 1.0, fw.water > 0.01), wk), S.y, mix(S.z, fw.a.z, wkM), mix(S.w, 0.0, wk));
    X = vec4f(mix(X.x, 0.0, wk), mix(X.y, fw.a.w, wkM), mix(X.z, 0.0, wk), X.w);
    P = mix(P, vec4f(fw.b.x, fw.b.y, 0.0, fw.b.w), wkM);
    Vw = mix(Vw, vec4f(0.0, 0.0, fw.ice, fw.water), wk);
    E = mix(E, vec4f(0.0), wk);
    farTall = fw.b.z;
  }
  if (beyond) { Vw = select(vec4f(0.0), Vw, F.world.z > 0.0); S = vec4f(S.x, 20.0, S.z, 0.0); X = vec4f(0.0, X.y, 0.0, X.w); E = vec4f(0.0); Sh = vec4f(v.world.y, 0.0, v.world.y - v.water - farHollow, -1.0e6); }
  // (the world's land from afar: what lies on it varies at every size, following its lie, so that no stretch of it is
  // one flat colour and nothing repeats. Patches of a few hundred metres to a few kilometres, in world metres:
  // pavements of dark gravel and streaks of sand blown out along the wind over bare rock and hard ground; greener and
  // drier ground, and bare earth on steep and stony ground, where things grow; snow blown off the crests and sliding
  // off the steepest faces, kept in the hollows)
  var farTone = 1.0; var farDry = 0.0;
  // (the broadest of them, patches of some hundreds of metres, are read inside the window too: see 'the lie of the
  // land from the air', below)
  let q = xz + F.world.xy;
  let lv = log2(max(wpx, 1.0) / 10.2);                                     // (texel of a 2600 m tile: 10.2 m)
  let m1 = textureSampleLevel(tNoise, sTri, q / 2600.0 + vec2f(0.11, 0.47), lv);
  if (wkM > 0.0) {
    let m2 = textureSampleLevel(tNoise, sTri, q / 9100.0 + vec2f(0.73, 0.19), lv - 1.81);
    let ax = vec2f(dot(q, DUNE_DIR), dot(q, vec2f(-DUNE_DIR.y, DUNE_DIR.x)));
    var st = 0.0;
    if (F.farMat.x > 0.5) { st = textureSampleLevel(tNoise, sTri, ax / vec2f(2600.0, 900.0) + vec2f(0.5, 0.3), max(lv - 0.4, 1.0)).g; }
    let flat = 1.0 - smoothstep(0.12, 0.45, slope);
    let bare = (1.0 - smoothstep(0.1, 0.5, L.x)) * (1.0 - smoothstep(0.1, 0.5, L.y));
    // pavement: dark gravel over level hard ground
    P.g = mix(P.g, max(P.g, smoothstep(0.48, 0.70, m1.r * 0.7 + m2.b * 0.3) * 0.8 * flat * bare), wkM);
    // sand blown out in streaks along the wind, where the place has sand
    let streaks = smoothstep(0.52, 0.80, st + (m1.g - 0.5) * 0.5) * smoothstep(0.35, 0.65, m2.a) * flat * clamp(F.farMat.x * 0.5, 0.0, 1.0);
    L.x = mix(L.x, max(L.x, 0.11 * streaks), wkM);
    // growth: broad patches greener and drier, thinner on stony and steep ground
    P.a = mix(P.a, clamp(P.a + (m2.g - 0.5) * 0.7 + (m1.a - 0.5) * 0.3, 0.0, 1.0), wkM);
    S.z = mix(S.z, S.z * (0.55 + 0.7 * smoothstep(0.2, 0.7, m1.b)) * (1.0 - 0.7 * smoothstep(0.35, 0.9, slope)) * (1.0 - 0.6 * P.g), wkM);
    farTall *= (0.45 + 0.55 * smoothstep(0.22, 0.5, m1.g * 0.6 + m2.r * 0.4)) * (1.0 - 0.7 * smoothstep(0.4, 0.8, slope));
    farDry = ((m2.g - 0.5) * 0.55 + (m1.b - 0.5) * 0.35) * wkM;
    // snow: blown off the crests, sliding off the steepest faces (keeping to its gullies), lying deep in the hollows
    let off = smoothstep(0.85, 1.5, slope + (m1.r - 0.5) * 0.5 + (nMid.a - 0.5) * 0.5) + smoothstep(2.0, 8.0, farHollow) * 0.5;
    L.y = mix(L.y, L.y * clamp(1.0 - off, 0.0, 1.0) + smoothstep(-1.0, -6.0, farHollow) * 0.3 * step(0.05, L.y), wkM);
    // (and the tone of it all, a little darker or paler in broad patches: weathered, varnished, washed)
    farTone = mix(1.0, (0.84 + 0.32 * (m1.a * 0.55 + m2.r * 0.45)) * (1.0 - 0.18 * smoothstep(0.55, 0.8, m1.r * 0.7 + m2.b * 0.3) * flat * bare), wkM);
  }
  // desert pavement: stretches of level, bare, hard ground where the wind has taken the fine earth and left a skin of
  // stones, dark with varnish; some tens to hundreds of metres across, their edges ragged at every size, in the
  // window and beyond alike (close by, its stones are the gravel's; on level rock the same stretches are its varnish,
  // below). From high up a patchwork with edges, where the land was one soft blur (build 1080).
  let flatL = 1.0 - smoothstep(0.10, 0.40, slope);
  let bareL = (1.0 - smoothstep(0.08, 0.4, L.x)) * (1.0 - smoothstep(0.1, 0.5, L.y)) * (1.0 - smoothstep(0.1, 0.4, S.z));
  let pave = smoothstep(0.588, 0.642, m1.r * 0.62 + nFar.g * 0.22 + nMid.r * 0.10 + nNear.r * 0.06) * flatL * bareL;
  P.g = max(P.g, pave * 0.75 * (1.0 - P.b) * (1.0 - P.r));
  // (the land beyond is too far off for its smaller hills to be drawn as shapes: they are given by the light, dunes
  // lying across the wind beyond the desert, broken ground elsewhere)
  if (bk > 0.0) {
    n = normalize(n + (vec3f(nFar.g - 0.5, 0.0, nFar.b - 0.5) * 0.55 + vec3f(nMid.r - 0.5, 0.0, nMid.a - 0.5) * 0.12) * bk);
    let dune = sin(dot(xz, F.wind.xy) / 55.0 + nFar.r * 8.0 + nFar.a * 5.0);
    n = normalize(n + vec3f(F.wind.x, 0.0, F.wind.y) * dune * 0.28 * smoothstep(0.25, 0.75, nFar.a) * bk * step(0.5, F.farMat.x));
  }
  var depth = Vw.w;
  // (near the eye a pond at rest is drawn to its own level where it meets the drawn ground: see shoreLevel. Only the
  // corners that know the level count: the ratio of the two interpolated values is their level, perspective-correct)
  // (and faded out where the water runs, as the vertices are: see shoreLevel)
  let shoreW = v.shore.z * (1.0 - smoothstep(0.05, 0.2, length(Vw.xy)));
  if (shoreW > 0.0) {
    // (where no corner knows a level, as round a running creek, the cells' depth stays)
    let lvl = select(Vw.w, min(max(v.shore.x / max(v.shore.y, 1e-4) - (v.world.y - v.water), 0.0), Vw.w), v.shore.y > 1e-4);
    depth = mix(Vw.w, lvl, shoreW);
  }
  let ground = v.world.y - v.water;                                    // height of the solid surface here
  let wet = clamp(S.x, 0.0, 1.0);

  // near the player: footprints and ripples on water from the fine window
  let fuv = xz / F.fine.x;
  let nearWin = 1.0 - smoothstep(0.36, 0.47, max(abs(xz.x - F.fine.y), abs(xz.y - F.fine.z)) / F.fine.x);
  var tread = 0.0; var fineTilt = vec2f(0.0); var waveTilt = vec2f(0.0); var waveLap = 0.0;
  if (nearWin > 0.0) {
    let e = 0.25 / F.fine.x;
    let f0 = textureSampleLevel(tFi, sRep, fuv, 0.0);
    let fx = textureSampleLevel(tFi, sRep, fuv + vec2f(e, 0.0), 0.0);
    let fz = textureSampleLevel(tFi, sRep, fuv + vec2f(0.0, e), 0.0);
    tread = f0.x * nearWin;
    fineTilt = vec2f(fx.x - f0.x, fz.x - f0.x) * -0.5 * nearWin;
    waveTilt = vec2f(fx.y - f0.y, fz.y - f0.y) * 5.0 * nearWin;
    // (and how the ripples curve, for the light they gather on the bed under them: two more reads, over water only)
    if (depth > 0.002) {
      let fxm = textureSampleLevel(tFi, sRep, fuv - vec2f(e, 0.0), 0.0);
      let fzm = textureSampleLevel(tFi, sRep, fuv - vec2f(0.0, e), 0.0);
      waveLap = (fx.y + fxm.y + fz.y + fzm.y - 4.0 * f0.y) * 16.0 * nearWin;   // per m (cells of 0.25 m: 1 / 0.0625)
    }
  }

  // ---- what the bare ground is
  let grain = nNear.b;
  // packed earth
  var c = mix(F.pal[3].rgb, F.pal[4].rgb, nMid.a) * (0.9 + 0.2 * grain);
  // gravel of the riverbed: pale and dark stones
  // (stones the size of stones, a noise of its own 1.3 m a tile, read only on gravel near enough to see them: until
  // build 923 they came from the 4.7 m noise and lay as blotches a metre or two across, pale and dark, a camouflage
  // over the wadi's floor; the owner's pictures of build 916)
  var pebble = 0.0;
  if (P.g > 0.01 && px < 0.1) {
    let nP = textureSampleLevel(tNoise, sTri, wuv(xz, 1.3) + vec2f(0.61, 0.17), log2(max(px * 256.0 / 1.3, 1.0)));
    pebble = smoothstep(0.44, 0.64, nP.b) * (1.0 - smoothstep(0.03, 0.1, px));
  }
  let gravel = mix(F.pal[7].rgb, F.pal[8].rgb, nMid.r) * (0.84 + 0.36 * pebble + 0.08 * (nNear.g - 0.5));
  c = mix(c, gravel, P.g);
  // the playa: pale mud dried and crazed into plates, with dark cracks between, at three sizes: plates a hand or two
  // across under the feet, curled up and paler at their rims; slabs some metres across split by wider cracks; and
  // the great polygons tens of metres across, with low ridges along their borders, that show from the air. Paler
  // where salt has come up through it, darker and hardly cracked where it is still damp. Each size drawn only while a
  // pixel is small enough to see it, eased out before it could shimmer. (Until build 1080 the cracks were the contour
  // lines of the tiling noise at 1.9 m and 7.3 m: from the air an even lattice of worms that read as paving or cloth;
  // the owner's pictures of build 1076.)
  var cav = 1.0;                      // (down in a crack: the sky's light and the land's reach less of it)
  var mudK = 0.0; var salt = 0.0;
  if (P.b > 0.01) {
    salt = smoothstep(0.56, 0.72, nFar.g * 0.5 + nMid.b * 0.3 + m1.b * 0.2);
    let damp = smoothstep(0.58, 0.74, nFar.a * 0.55 + nMid.g * 0.45) * (1.0 - salt);
    var mud = mix(vec3f(0.69, 0.59, 0.46), vec3f(0.84, 0.75, 0.61), clamp(nMid.r * 0.55 + nFar.r * 0.45, 0.0, 1.0));
    mud = mix(mud, vec3f(0.90, 0.88, 0.83), salt * 0.8);
    mud = mix(mud, mud * vec3f(0.74, 0.68, 0.62), damp * 0.85);
    let crisp = 1.0 - 0.6 * damp - 0.35 * salt;          // (damp mud has hardly cracked; a salt crust half fills them)
    var crack = 0.0; var tilt = vec2f(0.0);
    // (the great polygons and the hand-sized plates only on a true playa, not on a skin of mud over other ground:
    // there neither forms, and the two searches they each take were most of what the cracks cost)
    let deep = smoothstep(0.3, 0.6, P.b);
    if (px < 7.0 && deep > 0.0) {
      let s = 23.0;
      let G = crazed(wuv(xz, s) + (nMid.rg - 0.5) * 0.30 + (nNear.rg - 0.5) * 0.02, vec2i(floor(F.world.xy / s)), 0.85, 17);
      let k = (1.0 - smoothstep(3.0, 7.0, px)) * deep;
      let w = 0.008 + 0.006 * nNear.a;
      crack = max(crack, (1.0 - smoothstep(w, w + px / s * 1.2, G.x)) * k * 0.6 * crisp);
      mud *= mix(1.0, 0.94 + 0.12 * G.y, (1.0 - smoothstep(5.0, 7.0, px)) * deep);
      tilt += G.zw * (1.0 - smoothstep(0.0, 0.07, G.x)) * 0.22 * k;
    }
    if (px < 0.7) {
      let s = 3.1;
      let Sb = crazed(wuv(xz, s) + (nNear.rg - 0.5) * 0.22, vec2i(floor(F.world.xy / s)), 0.9, 5);
      let k = 1.0 - smoothstep(0.25, 0.7, px);
      // (narrower and fainter where only a skin of mud lies on the ground, and seen as their share of the pixel once
      // they are thinner than one, not as a pixel-wide line)
      let w = (0.004 + 0.014 * crisp) * (0.3 + 0.7 * deep); let aa = px / s;
      crack = max(crack, (1.0 - smoothstep(w, w + aa, Sb.x)) * k * crisp * clamp(3.0 * w / (w + aa), 0.35, 1.0) * (0.35 + 0.65 * deep));
      mud *= mix(1.0, 0.95 + 0.10 * Sb.y, k);
      tilt += Sb.zw * (1.0 - smoothstep(0.0, 0.12, Sb.x)) * 0.30 * k * crisp;
    }
    if (px < 0.1 && deep > 0.0) {
      let s = 0.55;
      let Pl = crazed(wuv(xz, s) + (nNear.gr - 0.5) * 0.9, vec2i(floor(F.world.xy / s)), 0.9, 0);
      let k = (1.0 - smoothstep(0.035, 0.1, px)) * deep;
      let w = 0.01 + 0.035 * crisp;
      let rim = smoothstep(w, w + 0.05, Pl.x) * (1.0 - smoothstep(w + 0.05, w + 0.2, Pl.x));
      crack = max(crack, (1.0 - smoothstep(w, w + px / s, Pl.x)) * k * crisp);
      mud *= mix(1.0, (0.93 + 0.14 * Pl.y) * (1.0 + 0.10 * rim * crisp), k);
      tilt += Pl.zw * (1.0 - smoothstep(w, w + 0.25, Pl.x)) * 0.45 * k * crisp;
    }
    crack = clamp(crack, 0.0, 1.0);
    mud *= 1.0 - 0.62 * crack;
    cav = 1.0 - 0.5 * crack * P.b;
    c = mix(c, mud, P.b);
    mudK = P.b;
    n = normalize(n - vec3f(tilt.x, 0.0, tilt.y) * P.b);
  }
  // rock: sandstone in level bands, darker seams between them, streaks down the steep faces
  // (and the ground the earth power drew up: fresh rock)
  let rockAmt = max(max(P.r, smoothstep(0.95, 1.3, slope) * (1.0 - P.b)), smoothstep(0.6, 2.6, -E.y) * 0.9);
  // streaks down the fall line of steep ground (the weathering of rock faces; the gullies snow keeps to on them),
  // read along whichever diagonal runs nearer the slope's contour (one alone runs along the contour on some faces,
  // and its streaks became stripes along the slope). In world metres.
  // (and as much as the height a pixel spans needs: on a steep face far off the streaks' other way runs through many
  // of its texels in a pixel, and shimmered as combs)
  ${LITTER_GATE ? '' : STREAK_LETS}
  // (wandering across the slope with the slow noise: the noise repeats every 9 m across, and unwarped the streaks, and
  // the snow kept to them, ran in a perfectly even comb over a whole mountainside)
  // (read only where they are used: on rock, and for snow lying on a steep face; elsewhere both uses weigh them by
  // nought. faceS is the snow's own weight for them, below)
  var streak = 0.5;
  if (rockAmt > 0.01 || (L.y > 0.0 && slope > 0.6)) {
    ${LITTER_GATE ? STREAK_LETS : ''}
    let sW = (nFar.g - 0.5) * 5.0 + (nMid.r - 0.5) * 0.4;
    let sA = textureSampleLevel(tNoise, sTri, vec2f((xz.x + xz.y) / 9.0 + fract((F.world.x + F.world.y) / 9.0) + sW, ground / 70.0), lodS).a;
    let sB = textureSampleLevel(tNoise, sTri, vec2f((xz.x - xz.y) / 9.0 + fract((F.world.x - F.world.y) / 9.0) + sW, ground / 70.0 + 0.5), lodS).a;
    streak = mix(sB, sA, smoothstep(0.35, 0.65, abs(dot(contour, vec2f(0.7071, 0.7071)))));
  }
  if (rockAmt > 0.01) {
    let band = ground * 0.075 + nMid.g * 0.55 + nFar.r * 1.6;
    let bt = fract(band); var tone = fract(floor(band) * 0.618 + 0.3);
    // (bands thinner than a few pixels are seen as their average: a stack of seams under a pixel is a moire of combs)
    let bandSeen = 1.0 - smoothstep(0.12, 0.35, wpxH * 0.075);
    tone = mix(0.5, tone, bandSeen);
    // (the bands show on faces; level rock is weathered to one tone)
    let face = smoothstep(0.25, 0.75, slope);
    let rockMid = mix(F.pal[0].rgb, F.pal[1].rgb, 0.5);
    var rock = mix(rockMid, mix(F.pal[0].rgb, F.pal[1].rgb, tone), F.pal[0].w);
    rock = mix(rock, F.pal[2].rgb, smoothstep(0.75, 0.95, tone) * 0.6 * F.pal[0].w);
    rock *= 1.0 - 0.40 * smoothstep(0.80, 0.94, bt) * smoothstep(1.0, 0.94, bt) * F.pal[0].w * bandSeen - 0.04 * (1.0 - bandSeen) * F.pal[0].w;
    // (level rock is not smooth either: weathered paler and darker in patches, split by joints, spotted with lichen;
    // plain, it read as poured concrete)
    // (the joints split it into blocks some metres across, longer one way than the other, their lines wandering, and
    // only in stretches of it; each block weathered a shade of its own. Until build 1080 they were the contour lines
    // of the tiling noise at 6 m, an even lattice of worms over every level rock)
    var joint = 0.0; var block = 1.0;
    if (px < 0.8 && face < 0.99) {
      let sj = vec2f(4.4, 2.6);
      let J = crazed(xz / sj + fract(F.world.xy / sj) + (nNear.rg - 0.5) * 0.35, vec2i(floor(F.world.xy / sj)), 0.7, 11);
      let k = 1.0 - smoothstep(0.3, 0.8, px);
      let aa = px / 2.6;
      joint = (1.0 - smoothstep(0.010, 0.010 + aa * 1.2, J.x)) * k * smoothstep(0.40, 0.62, nFar.g * 0.6 + nMid.a * 0.4) * clamp(0.025 / (0.010 + aa), 0.25, 1.0);
      block = mix(1.0, 0.93 + 0.14 * J.y, k);
      cav = min(cav, 1.0 - 0.35 * joint * rockAmt * (1.0 - face));
    }
    var flatRock = mix(rockMid * 0.80, rockMid * 1.14, smoothstep(0.2, 0.8, nFar.a * 0.5 + nMid.a * 0.3 + nNear.g * 0.2)) * (0.90 + 0.2 * grain) * block;
    flatRock *= 1.0 - 0.30 * joint;
    // (level rock from the air: stretches dark with varnish, and others under a skim of blown sand, both with ragged
    // edges, some tens to hundreds of metres across; until build 1080 a mesa's top was one even red-brown)
    flatRock *= mix(vec3f(1.0), vec3f(0.66, 0.60, 0.56), pave * 0.85);
    let skim = smoothstep(0.60, 0.64, m1.b * 0.58 + nFar.a * 0.22 + nMid.g * 0.12 + nNear.a * 0.08) * flatL * (1.0 - pave);
    flatRock = mix(flatRock, mix(F.pal[5].rgb, F.pal[6].rgb, 0.45 + 0.3 * nMid.r) * (0.95 + 0.1 * grain), skim * 0.8);
    let lichen = smoothstep(0.62, 0.74, nMid.b * 0.7 + nNear.r * 0.3) * (1.0 - joint);
    flatRock = mix(flatRock, flatRock * mix(vec3f(0.78, 0.80, 0.66), vec3f(1.12, 1.06, 0.84), nNear.a), lichen * 0.6);
    rock = mix(flatRock, rock, face);
    let steep = smoothstep(0.7, 1.6, slope);
    rock *= mix(1.0, 0.62 + 0.6 * streak, steep);
    rock *= 0.90 + 0.20 * nNear.r * face + 0.08 * grain;
    c = mix(c, rock, rockAmt);
    // craggy: the rock's face is not smooth
    n = normalize(n + (vec3f(nNear.g - 0.5, 0.0, nNear.a - 0.5) * 0.5 + vec3f(nMid.b - 0.5, 0.0, nMid.r - 0.5) * 0.5) * rockAmt * (0.25 + 0.75 * face));
  }
  // growth: the ground under grass and scrub, straw-dry or green
  let turf = mix(F.pal[9].rgb, F.pal[10].rgb, P.a) * (0.8 + 0.4 * nNear.g);
  c = mix(c, turf, clamp(S.z * 1.3, 0.0, 1.0) * (0.5 + 0.5 * P.a) * (1.0 - rockAmt));

  // ---- sand
  // (its edge read through a little noise, where there is some sand to speak of: a thin drift over the wadi's floor,
  // its depth held cell by cell and cut at a set depth, lay in blotches with stepped, checkered edges, the owner's
  // pictures of build 916. Bare ground stays bare.)
  let sandEdge = ((nNear.r - 0.5) * 0.10 + (nNear.a - 0.5) * 0.06) * smoothstep(0.004, 0.03, L.x) * (1.0 - smoothstep(0.14, 0.35, L.x));
  let sandCover = smoothstep(0.015, 0.20, L.x + sandEdge);
  // (from afar thin snow is a grey-white blend, mottled: a hard edge at a set depth turned the 3 m cells into specks)
  let farK = smoothstep(0.6, 2.5, px);
  // (and its edge is mottled, so that the 3 m cells under it do not show as steps where it thins out)
  // (the mottling only where there is some snow: on bare ground it must add none)
  // (on steep faces it keeps to the gullies down the fall line, crisply: blurred over half a metre of depth and
  // mottled in broad blobs, a snowy wall read from the air as grey smudges)
  let faceS = smoothstep(0.6, 1.0, slope);
  let snowCover = smoothstep(0.0, 0.12 * mix(1.0, mix(4.0, 1.5, faceS), farK), L.y + ((nMid.g - 0.5) * 0.12 * (1.0 - faceS) + (nNear.b - 0.5) * 0.05 + (streak - 0.5) * 0.32 * faceS) * smoothstep(0.0, 0.03, L.y)) * mix(1.0, mix(0.8 + 0.4 * nMid.g, 1.0, faceS), farK);
  let hollow = ground - Sh.z;                                          // above (+) or below (-) the land around
  var sand = mix(F.pal[5].rgb, F.pal[6].rgb, clamp(0.55 + hollow * 0.05 + (nFar.g - 0.5) * 0.9 + (nMid.a - 0.5) * 0.25, 0.0, 1.0));
  let smoothFace = smoothstep(0.50, 0.62, slope);                      // slip faces are swept smooth
  let ripple = sandCover * (1.0 - 0.85 * wet) * (1.0 - tread) * (1.0 - smoothFace) * (1.0 - clamp(X.z, 0.0, 1.0)) * (1.0 - smoothstep(0.0, 0.06, Vw.z));
  let r1 = sin(ph1 * 6.2832); let r2 = sin(ph2 * 6.2832);
  let t1 = cos(ph1 * 6.2832) * (1.0 + 0.6 * r1); let t2 = cos(ph2 * 6.2832) * (1.0 + 0.6 * r2);
  sand *= 1.0 + (r1 * 0.035 * aa1 + r2 * 0.06 * aa2) * ripple + (grain - 0.5) * 0.10;
  c = mix(c, sand, sandCover);
  // ---- the lie of the land from the air: the land varies in patches at every size from some metres to a kilometre
  // across, a little darker or paler, redder or greyer (weathered, varnished, washed; sand fresher or older), so that
  // from high up no stretch of it is one flat colour. (On the world's land beyond the window too, under its own
  // broader farTone. Until build 1080 the window's ground varied only within 40 m or so, and from a few hundred metres
  // up it and the land beyond read as one flat brown; the owner's pictures of build 1076.)
  let mT = clamp((m1.a * 0.45 + nFar.r * 0.35 + nFar.a * 0.2 - 0.5) * 1.8 + 0.5, 0.0, 1.0);
  let mH = smoothstep(0.30, 0.70, m1.g * 0.5 + nFar.g * 0.5);
  c *= mix(vec3f(1.0), mix(vec3f(0.93, 0.98, 1.05), vec3f(1.07, 0.96, 0.87), mH) * (0.82 + 0.36 * mT), (1.0 - 0.5 * mudK) * (1.0 - 0.45 * sandCover) * (1.0 - 0.5 * clamp(S.z * 1.3, 0.0, 1.0)));
  // (nor is the bare land dead level between the map's points: low swells and hollows from a few metres to some
  // hundreds across, a few degrees of slope, for the sun to model from the air; rougher in some stretches than
  // others. Seen from too far for them, the noise read for them is its own average and they go)
  let bareR = (1.0 - 0.5 * rockAmt) * (1.0 - 0.4 * sandCover - 0.6 * smoothFace * sandCover) * (1.0 - mudK) * (1.0 - clamp(S.z * 1.3, 0.0, 1.0));
  if (bareR > 0.01) {
    let rough = 0.5 + 0.8 * smoothstep(0.3, 0.7, m1.b);
    n = normalize(n + (vec3f(nFar.g - 0.5, 0.0, nFar.b - 0.5) * 0.30 + vec3f(m1.r - 0.5, 0.0, m1.g - 0.5) * 0.22 + vec3f(nMid.a - 0.5, 0.0, nMid.r - 0.5) * 0.14) * bareR * rough);
  }
  // sand on the move: where the wind over open dry sand is strong enough to lift it, pale wisps of it skim the
  // ground the way the wind goes (two copies of the pattern take turns sliding, so it never has to jump back)
  ${fast ? `var wv = F.wind.xy * F.wind.z;
  if (winRead) { wv=textureSampleLevel(tWind,sLin,uv,0.0).xy; }` : 'let wv = textureSampleLevel(tWind, sLin, uv, 0.0).xy;'}
  let blowing = smoothstep(6.5, 14.0, length(wv)) * sandCover * (1.0 - wet) * (1.0 - clamp(X.z, 0.0, 1.0));
  if (blowing > 0.01) {
    let T = 2.6; let f0 = fract(F.cam.w / T); let f1 = fract(F.cam.w / T + 0.5);
    let go = wv * 0.5 * T;
    let lodB = log2(max(px * 256.0 / 6.5, 1.0));
    let n0 = textureSampleLevel(tNoise, sTri, (xz - go * (f0 - 0.5)) / 6.5 + fract(F.world.xy / 6.5), lodB).r + textureSampleLevel(tNoise, sTri, (xz - go * (f0 - 0.5) - wv * 0.12) / 6.5 + fract(F.world.xy / 6.5), lodB).r;
    let n1 = textureSampleLevel(tNoise, sTri, (xz - go * (f1 - 0.5)) / 6.5 + fract(F.world.xy / 6.5) + vec2f(0.37, 0.19), lodB).r + textureSampleLevel(tNoise, sTri, (xz - go * (f1 - 0.5) - wv * 0.12) / 6.5 + fract(F.world.xy / 6.5) + vec2f(0.37, 0.19), lodB).r;
    let w1 = abs(f0 * 2.0 - 1.0);
    let wisp = smoothstep(0.98, 1.36, mix(n0, n1, w1)) * blowing;
    c = mix(c, vec3f(0.88, 0.70, 0.48), wisp * 0.8);
  }
  // ---- tall grass (the prairie's, and wherever bloom grows it): from afar the ground is its colour, green or straw
  // in broad swathes, and the wind's waves pass over it as paler bands (the same waves the grass near the eye leans
  // in). Near the eye, where the clumps themselves are drawn, it is the shaded ground between them. Mowed by a hard
  // wind or burnt, it is gone (the char shows).
  var gustK = 0.0;                                                     // (the gusts here, for the flowers too)
  // (Fallen leaves 4 cm deep and more hide the ground's own colour whole: the litter line further down is then
  // mix(c, litter, 1.0), and whatever c was is gone. Under a closed forest that is every pixel of the floor (the Jungle
  // lays 0.05 x wood of leaves and keeps tall grass 0.25 under its trees), and the grass's colour, 20 to 44 hashes a
  // pixel, was worked out there to be multiplied by nought. So where the leaves hide it all (bare false) only what is
  // used past the litter line is worked out: grown, canopy, and the gusts where flowers are painted (gustK; hence the
  // flowers' field is read here, the same read with the same arguments as the flowers' block made). Build 1132;
  // ?litter=0 works the colour out everywhere as before.)
  let litterK = smoothstep(0.0, 0.04, L.z);
  let bare = ${LITTER_GATE ? 'litterK < 1.0' : 'true'};
  var B = vec4f(0.0);
  if (F.flora[0].w > 0.5 ${fast ? '&& !beyond' : ''}) {
    B = textureSampleLevel(tB, sLin, uv, 0.0);
    if (beyond) { B.x = 0.0; }
    B.x *= 1.0 - wkM;
  }
  var grown = 0.0;                                                     // (how far bloom has raised the grass past the map's own: rock does not hide that)
  var canopy = 0.0;                                                    // (how much of the ground here is standing tall grass: lit as blades are, see the light)
  ${wildPhysics?'var excavated = 0.;':''}
  ${fast ? 'var fieldLean=vec2f(0.0);' : ''}
  {
    var gr = 0.0; var ovg = 0.0;
    ${rooted && fast ? 'var lodged=vec2f(0.);' : ''}
    if (winRead) {
      // (and how overgrown, from the same sample: round 3)
      let gS = textureSampleLevel(tGr, sLin, uv, 0.0); gr = gS.x; ovg = gS.y;
      ${rooted && fast ? 'lodged=gS.zw;' : ''}
      // (the map's own grass filtered the same way as the field, so that the two agree between cells: read unfiltered,
      // every cell edge where the map's grass steps up showed a metre-wide band of 'grown' where nothing grew)
      if (gr > 0.02 ${wildPhysics?'|| !beyond':''}) {
        ${wildPhysics?`let flora = textureSampleLevel(tKind, sLin, uv, 0.0);
        let mapGr = flora.g;
        excavated = select(flora.a*(1.-wkM),0.,beyond);`:'let mapGr = textureSampleLevel(tKind, sLin, uv, 0.0).g;'}
        grown = smoothstep(0.02, 0.1, gr - mapGr) * (1.0 - wkM);
      }
    }
    let gk = mix(gr, farTall, wkM);
    ${fast ? `// Bloom can grow flowers on ground without grass, too.
    ${meadowAir ? `// Sample the four wind phases once for both the stems and
    // the ground. Keep the front in world space as the window shifts.
    var front=vec2f(0.);
    if(gk>.02 || B.x>.004){front=movingFront(xz+F.world.xy-F.drift.xy);}` : ''}
    if ((gk>.02 && px<1.7) || B.x>.004) {
      fieldLean=${meadowAir?'bendInFront(front,flWind(xz,wv))':'floraLean(xz+F.world.xy,flWind(xz,wv),F.drift.xy)'};
      ${rooted ? 'fieldLean=fieldLean*(1.-.88*length(lodged))+lodged;' : ''}
    }` : ''}
    if (gk > 0.02) {
      let alive = smoothstep(0.012, 0.10, S.z);
      let gw = xz + F.world.xy;
      // (broad swathes of green and gold a few hundred metres across, a little variety within them: patches of
      // the same size as the eye's distance to them read as blotches. Golden on the crests, green in the swales.)
      // (the finest of them only while a pixel is smaller than they are: further off they flickered)
      // (each part below is worked out only where its weight is not nought: where it is, it would add exactly nothing.
      // From 300 m that spares the 7 m octave beyond about 0.9 km and the gusts beyond about 3 km; near the feet the
      // patchwork)
      let wnd = select(wv, F.wind.xy * F.wind.z, beyond);
      ${fast ? fieldColour : `
      let wl = length(wnd);
      // gusts: broad bands across the wind, travelling with the waves, paler and silvery where the grass is bent over
      // (most when looked at along the wind or against it), in clusters that come and go; far too broad to flicker
      // (only where they can show: some wind (wl over 1 m/s), and a pixel between 0.3 and 60 m: gustK's one other
      // use, the flowers', is weighted by smoothstep(0.3, 1.2, px) too)
      // (the gust itself first: it does not hang on the grass's colour, and the flowers want it where the leaves hide
      // the grass)
      let gustOn = wl > 1.0 && px > 0.3 && px < 60.0;
      let wdir = normalize(F.wind.xy + vec2f(1e-4, 0.0));
      var gust = 0.0;
      if (gustOn && (bare || B.x > 0.004)) {
        // (the bands lie across the prevailing wind: the local wind's own way, times a position kilometres out in
        // the world, would wind them into whorls like the grain of wood)
        let gp = gw - F.drift.xy;
        let al = dot(gp, wdir); let cr = dot(gw, vec2f(-wdir.y, wdir.x));
        let bend = flNoise(vec2f(cr / 260.0, al / 400.0), 58u) * 1.8 + flNoise(vec2f(cr / 90.0, al / 160.0), 59u) * 0.45;
        let band = 0.5 + 0.5 * sin((al / 55.0 + bend) * 6.2832);
        // (in clusters a couple of hundred metres across with calm between: bands everywhere at once read as corduroy)
        gust = smoothstep(0.3, 1.0, band) * smoothstep(0.52, 0.78, flNoise(vec2f(cr / 210.0, al / 170.0), 60u) * 0.75 + flNoise(vec2f(cr / 70.0, al / 60.0), 61u) * 0.25);
        gustK = gust * smoothstep(1.0, 7.0, wl) * (1.0 - smoothstep(25.0, 60.0, px));
      }
      let gWeight = smoothstep(0.02, 0.12, gk) * (0.2 + 0.8 * alive) * (1.0 - rockAmt * (1.0 - grown)) * (1.0 - sandCover * (1.0 - grown)) * (1.0 - smoothstep(0.7, 1.3, slope)) * (1.0 - smoothstep(1.5, 3.0, abs(E.y)));
      if (bare) {
        var fine7 = 0.0;
        if (px < 6.0) { fine7 = (flNoise(gw / 7.0, 56u) - 0.5) * 0.12 * (1.0 - smoothstep(2.0, 6.0, px)); }
        var dry = clamp(0.42 + (flNoise(gw / 173.0, 57u) - 0.5) * 0.7 + (flNoise(gw / 31.0, 55u) - 0.5) * 0.30 + fine7 + clamp(hollow * 0.08, -0.25, 0.25) + farDry, 0.0, 1.0);
        // (overgrown, the ground is the canes' own dark green, as the grass stage paints them (wgsl/sim.js, its mean): until
        // round 3 it stayed the meadow's straw and green, so from the air the canes stood on golden ground and the patch
        // ended at the edge of the drawn clumps. One mix; the sample above already read it)
        dry = mix(dry, 0.12, 0.85 * ovg);
        var gc = mix(F.grass[0].rgb, F.grass[1].rgb, dry) * (0.84 + 0.32 * nNear.g) * (0.94 + 0.12 * nMid.r);
        // a patchwork of grasses, from afar (near the eye it would only stain the clumps' ground)
        // (half as much again since build 917: from 200 m up the stands were too alike to tell apart)
        if (px > 0.15) { gc *= vec3f(1.0) + (grassPatch(gw + (vec2f(nMid.g, nFar.b) - 0.5) * 40.0) - 1.0) * 1.6 * smoothstep(0.15, 0.8, px); }
        // Seen from the air, 50 to 300 m up, a sward is not a felt: clumps a metre or two across with darker hollows
        // between them (the grass's own shade), and drifts some metres across where it stands thicker or thinner. Near
        // the feet the blades themselves show this; it comes in as a pixel grows past a few centimetres and goes again
        // before a pixel is wide enough for it to flicker (the clumps by 0.9 m a pixel, the drifts by 3.5 m).
        if (px > 0.04 && px < 3.5) {
          let cl1 = (flNoise(gw / 1.6, 62u) - 0.5) * (1.0 - smoothstep(0.35, 0.9, px));
          let cl2 = (flNoise(gw / 6.0, 63u) - 0.5) * (1.0 - smoothstep(1.4, 3.5, px));
          let mot = (cl1 * 0.8 + cl2) * smoothstep(0.04, 0.2, px);
          // (the hollows a little bluer, as shade is; the tops a little straw)
          gc *= vec3f(1.0) + mot * vec3f(0.42, 0.38, 0.30);
        }
        gc *= 0.88 + 0.30 * min(length(floraLean(gw, flWind(xz, wnd), F.drift.xy)), 1.0);
        if (gustOn) {
          let lookAlong = abs(dot(wdir, view.xz / max(length(view.xz), 1e-3)));
          let sheen = gust * smoothstep(1.0, 7.0, wl) * (0.45 + 0.55 * lookAlong) * (1.0 - 0.5 * view.y) * (1.0 - smoothstep(25.0, 60.0, px)) * smoothstep(0.3, 1.5, px);
          gc = mix(gc, gc * vec3f(1.30, 1.25, 1.08) + vec3f(0.025, 0.025, 0.02), sheen * 0.65);
        }
        let rim3 = F.flora[7].z - distance(xz, F.flora[7].xy);       // (round, as the clumps' own rim)
        gc *= 1.0 - 0.42 * smoothstep(0.3, 9.0, rim3);
        // (and where the rings' tufts stand, out to some 180 m, the ground between them is the grass's own shade, a
        // little greener: lit as open ground it was a pale floor that made the tufts stand apart)
        gc *= mix(vec3f(1.0), vec3f(0.70, 0.76, 0.68), (1.0 - smoothstep(0.3, 9.0, rim3)) * (1.0 - smoothstep(120.0, 200.0, dist)) * smoothstep(0.05, 0.3, gk));
        c = mix(c, gc, gWeight);
      }
      canopy = gWeight * alive * smoothstep(0.05, 0.4, gk) * (1.0 - smoothstep(300.0, 900.0, dist));
      `}
    }
  }
  // (wind-packed snow has the big ripples too, fainter)
  let rippleSnow = snowCover * (1.0 - tread) * (1.0 - smoothFace) * (1.0 - smoothstep(0.0, 0.06, Vw.z)) * 0.6;
  n = normalize(n + vec3f(wd.x, 0.0, wd.y) * ((t1 * 0.085 * aa1 + t2 * 0.20 * aa2) * ripple + t1 * 0.085 * aa1 * rippleSnow * (1.0 - smoothstep(0.25, 0.7, px))) + vec3f(-fineTilt.x, 0.0, -fineTilt.y));

  // ---- pressed by heavy gravity: cracks that widen the harder it was pressed, packed and darkened ground
  if (E.x > 0.015 ${wildPhysics?'&& excavated<.12':''}) {
    let lodK = log2(max(px * 256.0 / 2.4, 1.0));
    let k1 = textureSampleLevel(tNoise, sTri, wuv(xz, 2.4) + vec2f(0.13, 0.71), lodK);
    let k2 = textureSampleLevel(tNoise, sTri, wuv(xz, 8.5) + vec2f(0.5, 0.2), lodK - 1.82);
    let wide = 0.02 + 0.10 * E.x;
    let lines = max((1.0 - smoothstep(wide * 0.4, wide + px * 0.2, abs(k1.r - k1.a))) * (1.0 - smoothstep(0.25, 0.8, px)),
                    1.0 - smoothstep(wide * 0.3, wide * 0.8 + px * 0.05, abs(k2.g - k2.r)));
    c *= 1.0 - 0.8 * lines * smoothstep(0.015, 0.3, E.x) * (1.0 - 0.6 * sandCover);
  }
  c *= 1.0 - 0.16 * clamp(E.y * 0.6, 0.0, 1.0);
  c *= mix(1.0, 0.28, smoothstep(1.5, 7.0, E.y));                       // a chasm's depths are dark
  // ---- what lies or has happened on top
  c = mix(c, vec3f(0.045, 0.04, 0.038), clamp(X.x, 0.0, 1.0));                                         // char
  let glass = clamp(X.z, 0.0, 1.0) * sandCover;
  c = mix(c, mix(vec3f(0.07, 0.15, 0.13), vec3f(0.24, 0.30, 0.19), nMid.a), glass);                    // sand fused to glass: dark, green-brown
  // (broken glass, X.z under nought: shards strewn in the sand, sea-green specks that glint; the wind carries them off
  // as glass grit, sim.js GLASS_GRIT)
  let shards = clamp(-X.z, 0.0, 1.0) * sandCover;
  c = mix(c, mix(vec3f(0.20, 0.42, 0.38), vec3f(0.42, 0.62, 0.55), nNear.g), shards * 0.55 * smoothstep(0.35, 0.75, nNear.b));
  c = mix(c, mix(vec3f(0.18, 0.105, 0.050), vec3f(0.30, 0.19, 0.085), nNear.g), litterK); // damp organic fallen leaf litter
  // soot: a thin fall of it blackens whatever it lies on; where ash lies thick it is grey
  c = mix(c, vec3f(0.035, 0.032, 0.030), smoothstep(0.0, 0.003, L.w) * 0.8 * (1.0 - glass));
  c = mix(c, vec3f(0.30, 0.29, 0.28), smoothstep(0.012, 0.05, L.w) * 0.7);
  // (grass bloom has grown stands up through the snow: hidden under it, it showed only where the clumps are drawn one by
  // one near the eye, a patch that moved with the eye)
  let snow = snowCover * (1.0 - 0.85 * grown);
  c = mix(c, vec3f(0.92, 0.94, 0.98), snow);
  c *= 1.0 - 0.32 * tread * clamp((L.x + L.y) * 8.0 + wet, 0.0, 1.0);                                   // footprints
  c *= 1.0 - 0.52 * wet * (1.0 - snow);                                                                 // wet is darker
  ${LIQUIDS ? `// Snow holds a dark, blue-grey slush line where the wash passed.
  c *= vec3f(1.0) - vec3f(0.38, 0.26, 0.15) * (snow * wet * wet);` : ''}
  // rime where the ground is bitterly cold
  c = mix(c, vec3f(0.86, 0.92, 0.98), (1.0 - smoothstep(-28.0, -3.0, S.y)) * 0.45 * (1.0 - snow));
  // ice: frost-white where it is thin, bluer the thicker it is, with pale veins and bubbles in it
  let ice = smoothstep(0.0, 0.06, Vw.z);
  if (ice > 0.0) {
    let lodI = log2(max(px * 256.0 / 3.3, 1.0));
    let ki = textureSampleLevel(tNoise, sTri, wuv(xz, 3.3) + vec2f(0.21, 0.63), lodI);
    let veins = (1.0 - smoothstep(0.012, 0.05 + px * 0.2, abs(ki.r - ki.g))) * (1.0 - smoothstep(0.3, 1.0, px));
    var iceC = mix(vec3f(0.78, 0.89, 0.96), vec3f(0.16, 0.44, 0.70), 1.0 - exp(-Vw.z * 0.5));
    iceC = mix(iceC, vec3f(0.92, 0.97, 1.0), veins * 0.65 + 0.10 * ki.b);
    c = mix(c, iceC, ice);
    // a dusting of snow on the ice lies in drifts
    // (from afar the drifts' edges are soft: a hard edge drawn a few pixels across made scales of the ice far off)
    let dw = smoothstep(0.4, 4.0, px) * 0.22;
    c = mix(c, vec3f(0.92, 0.94, 0.98), snow * smoothstep(0.42 - dw, 0.68 + dw, nMid.r + (nNear.g - 0.5) * 0.2) * 0.85);
  }

  // ---- flowers. Near the eye they are drawn one by one; everywhere else they are painted here: each one a dab
  // of its colour where it stands (the same ones, by the same numbers, as those drawn one by one), running
  // together into strokes of colour further off and into a wash of the field's mixed colour far away. The dabs
  // lean with the wind as the flowers do, so a far field ripples as the wind passes over it. The giants (dandelion,
  // daisy, sunflower) are painted the same way, a metre to a flower, in their own colours.
  ${meadow ? 'var flowerMask=0.0;' : ''}
  if (F.flora[0].w > 0.5) {
    if (B.x > 0.004) {
      // (looked up a cell at a time, a little off by a noise: else the rim of a field of giants is a stair of 3 m steps)
      let kind = i32(textureLoad(tKind, clamp(vec2i(uv * F.map.z + (nNear.ga - 0.5) * 1.4), vec2i(0), vec2i(i32(F.map.z) - 1)), 0).r * 255.0 + 0.5);
      var c0 = F.flora[0].rgb; var c1 = F.flora[1].rgb; var c2 = F.flora[2].rgb; var eye = F.flora[3].rgb; var eyeR = 0.0;
      var stems = F.flora[4].rgb * 0.8; var cs = ${FLORA_CELL}; var seed = 0u; var sq = F.flora[5];
      var headR = F.flora[2].w * 1.1 + 0.05; var tall = F.flora[3].w * 0.9; var band = 7.0;
      var headH = 0.0; var face = 1.0;                   // (a giant's: how high its head stands, m; how much of a sunflower's face shows)
      if (kind > 0) {
        cs = ${GIANT_CELL}; seed = 20u; sq = F.flora[6]; band = 14.0; stems = vec3f(0.14, 0.30, 0.09);
        if (kind == 1) { c0 = vec3f(0.97, 0.97, 0.94); headR = ${(GIANT_HEAD[1] * 1.05).toFixed(3)}; tall = ${(GIANT_TALL[1] * 0.45).toFixed(2)}; }
        else if (kind == 2) { c0 = vec3f(0.98, 0.98, 0.95); eye = vec3f(1.0, 0.76, 0.08); eyeR = 0.32; headR = ${(GIANT_HEAD[2] * 1.05).toFixed(3)}; tall = ${(GIANT_TALL[2] * 0.45).toFixed(2)}; }
        else { c0 = vec3f(1.0, 0.70, 0.03); eye = vec3f(0.22, 0.12, 0.04); eyeR = 0.46; headR = ${(GIANT_HEAD[3] * 1.05).toFixed(3)}; tall = ${(GIANT_TALL[3] * 0.4).toFixed(2)}; }
        c1 = c0; c2 = c0;
        headH = ${GIANT_TALL[1].toFixed(2)}; if (kind == 2) { headH = ${GIANT_TALL[2].toFixed(2)}; } else if (kind == 3) { headH = ${GIANT_TALL[3].toFixed(2)}; }
        // (a sunflower's head faces the sun, tipped 60 degrees from the sky (as the ones drawn one by one): looked at
        // from the sun's side its face shows, from the other its green back ringed with the tips of its petals.
        // Painted always as faces, a field looked at against the sun was brown blots round a ring of green backs)
        if (kind == 3) { let sx = normalize(F.sunDir.xz + vec2f(1e-4, 0.0)); face = smoothstep(-0.25, 0.25, view.y * 0.5 + dot(view.xz, sx) * 0.87); eye = mix(vec3f(0.20, 0.30, 0.09), eye, face); eyeR = mix(0.62, eyeR, face); }
      }
      ${meadow ? `if (kind == 0) {
        eyeR = 0.23;
        ${breeze ? 'headR=F.flora[2].w*1.97; tall=F.flora[3].w*1.36; band=23.;' : sward ? 'headR=F.flora[2].w*1.73; tall=F.flora[3].w*1.31; band=23.;' : wild ? 'headR=F.flora[2].w*1.52; tall=F.flora[3].w*1.19; band=18.;' : ''}
        headH = tall;
      } else if (kind == 3) {
        c0=vec3f(0.87,0.49,0.046); c1=c0; c2=c0;
      }` : ''}
      let big = ${wild ? 'select(1.,cs * (872./384.),kind>0)' : `cs / ${FLORA_CELL}`};
      // (a giant's dabs, a metre and more across, are drawn with edges as soft as a pixel is wide, out to where a
      // pixel spans nearly two of them: as strokes of noise further in they were worms of green across a field)
      ${wild ? `// Inside the model region a second projected head is hidden.
      // Limit the four-cell lookup to the handoff and the fields beyond.
      let outside=1.-smoothstep(6.,band,sq.z-distance(xz,sq.xy));` : ''}
      let fine = select(${sward ? 'outside * (1.0 - smoothstep(.29,.68,px))' : wild ? 'outside * (1.0 - smoothstep(.16,.40,px))' : '1.0 - smoothstep(0.10 * big, 0.28 * big, px)'}, ${fieldLight ? 'outside * (1.0 - smoothstep(0.6 * cs, 1.8 * cs, px))' : '1.0 - smoothstep(0.6 * cs, 1.8 * cs, px)'}, kind > 0);
      let strokes = 1.0 - smoothstep(0.6 * big, 1.7 * big, px);
      // (in world metres: the same flowers, by the same numbers, wherever the window is)
      var q = xz + F.world.xy;
      ${fieldLight ? `// The model leans about the root through its full height.
      // Use the same stiffness and length as flowersNear before looking
      // up a projected head. A sunflower is stiffer than a daisy.
      let stiffness=select(select(1.,.62,kind==1),select(.55,.34,kind==3),kind>=2);
      let headLean=${fast ? 'fieldLean' : 'floraLean(xz + F.world.xy, flWind(xz, wv), F.drift.xy)'}*stiffness;
      q-=headLean*headH;
      headH*=1.-.42*min(dot(headLean,headLean),1.3);` :
      `if (strokes > 0.0) { q = q - ${fast ? 'fieldLean' : 'floraLean(xz + F.world.xy, flWind(xz, wv), F.drift.xy)'} * tall; }`}
      // (a giant's head stands its height over the ground: it is read where the line of sight passes at that height,
      // so the heads slide over the land as the eye moves, as things standing up do, and a field looked at aslant
      // rises over the ground behind it. Once a pixel is as wide as they are tall it no longer shows)
      let rise = select(0.0, 1.0 - smoothstep(0.5 * max(headH, 0.1), 1.5 * max(headH, 0.1), px), ${meadow ? 'headH > 0.0' : 'kind > 0'});
      if (rise > 0.0) {
        let lv = length(view.xz);
        q += view.xz / max(lv, 1e-4) * min(lv / max(view.y, 0.12), 5.0) * headH * 0.92 * rise;
      }
      ${fast ? `var tone = vec2f(.33,.67);
      if (kind==0) { tone=floraTone(xz+F.world.xy); }` : 'let tone = floraTone(xz + F.world.xy);'}
      // far away: the colours mixed as they grow here; seen low across a field the heads hide the ground between them
      var fcol = c0 * tone.x + c1 * (tone.y - tone.x) + c2 * (1.0 - tone.y);
      if (kind > 1) { fcol = mix(fcol, eye, eyeR * eyeR * 0.8); }
      // (a field of giants seen from above is their heads and their leaves between them, not one colour: the heads
      // hide the leaves when looked at low across the field, a good half of them show from straight above)
      // (0.42 from straight above until build 903: from 250 m a sunflower field was a faint stain. Looked down on, a
      // field of giants is mostly heads: they stand a metre and more across, a cell of 1.3 m apart)
      // (a dandelion's puffs are thinner, see-through balls with their leaves low between them: fewer show)
      let headsShow = mix(0.9, ${meadow ? '0.51' : '0.72'}, smoothstep(0.12, 0.8, view.y)) * select(1.0, 0.72, kind == 1);
      if (kind > 0) { fcol = mix(stems * select(0.8, 1.1, kind == 1), fcol, headsShow) * (0.75 + 0.5 * nNear.r); }
      // (the small flowers are sparse over the grass: from a little way off a tint of colour, not a carpet)
      // (and their mixed colour is muted: three bright colours mixed read as a grey-violet stain from afar)
      // (but where bloom has grown them past any meadow of the map (over 1), they are a carpet in their own colours)
      // (seen from afar the carpet's three colours run together and soften: their drifts with hard edges read as
      // camouflage from a few hundred metres)
      let carpet = smoothstep(1.0, 1.35, B.x) * (1.0 - 0.45 * smoothstep(0.6, 4.0, px));
      if (kind == 0 && carpet > 0.0) { fcol = mix(fcol, (c0 + c1 + c2) / 3.0, 0.45 * carpet); }
      if (kind == 0) { fcol = mix(vec3f(dot(fcol, vec3f(0.3, 0.5, 0.2))), fcol, 0.65 + 0.2 * carpet); }
      var cover = (1.0 - exp(-0.55 * B.x / max(view.y, 0.14))) * select(mix(0.24, 0.75, carpet), 1.0, kind > 0);
      ${fast ? fieldStrokes : `if (strokes > 0.0) {
        // nearer: strokes of single colours, about a metre across
        let k = smoothstep(0.22, 0.78, flNoise(q / (0.95 * big), 21u));
        var sc = c2; if (k < tone.x) { sc = c0; } else if (k < tone.y) { sc = c1; }
        sc *= select(0.84, 0.66, kind > 0) + select(0.32, 0.68, kind > 0) * flNoise(q / (0.31 * big), 23u);
        // (the small flowers' strokes are speckled, a colour leaning one way, not solid blots of one colour a metre
        // across: from above those read as camouflage)
        if (kind == 0) { sc = mix(fcol, sc, 0.5); }
        // (seen from above a daisy's or a sunflower's dark middle shows, and its leaves between the heads)
        if (kind > 1) { sc = mix(sc, eye, eyeR * eyeR * 0.7 * smoothstep(0.05, 0.6, view.y)); }
        // (the giants: heads here and there, their dark leaves between, so a field seen from the air has a grain)
        if (kind > 0) {
          // (mostly the grain of single heads: a coarser octave as strong drew green blots over the field from the air)
          let hn = flNoise(q / (0.45 * big), 24u) * 0.88 + flNoise(q / (1.4 * big), 25u) * 0.12;
          // (the heads' share, with a soft grain: a hard cut of the noise drew worms of green across the field)
          let head = clamp(headsShow + (0.5 - hn) * 0.9, 0.0, 1.0);
          // (between the heads their leaves, in the heads' shade)
          sc = mix(stems * (select(0.38, 0.85, kind == 1) + 0.3 * flNoise(q / (0.8 * big), 26u)), sc, head);
        }
        // (looked at from above the heads cover only part of the ground, the green between them shows; low across a
        // field they hide it)
        // (softly: a hard cut where the field thins drew a hairy ring round the nearer part of a field, seen from the air.
        // On average as much as the wash further off covers, so that no ring shows where the one gives way to the other)
        let scov = smoothstep(-0.15, 0.45, B.x * 1.25 - flNoise(q / (0.6 * big), 22u) * 0.75 + 0.08) * (1.0 - exp(-0.55 * max(B.x, 0.25) / max(view.y, 0.14))) * 1.15;
        fcol = mix(fcol, sc, strokes); cover = mix(cover, scov * select(mix(0.22, 0.75, carpet), 1.0, kind > 0), strokes);
      }`}
      if (kind > 0) { cover *= mix(0.92, 0.85, smoothstep(0.1, 0.9, view.y)); }      // (0.85, 0.6 until build 903)
      ${wild ? `// Integrate the small heads' footprint as they disappear into
      // a pixel. Let Bloom thicken it without dyeing the entire meadow.
      if(kind==0){cover*=${sward?'.37+.19*carpet':'.23+.18*carpet'};}` : ''}
      if (fine > 0.0) {
        // nearer still: every one its own dab (a daisy's or a sunflower's with its middle)
        let gq = q / cs; let g0 = vec2i(floor(gq - 0.5));
        var dcol = vec3f(0.0); var dcov = 0.0;
        // (a giant's head is lit as it stands: a dandelion's ball bright on its sunny side and grey beneath, a flat head
        // a little darker toward its rim)
        let sunH = normalize(F.sunDir.xyz + vec3f(0.0, 1e-3, 0.0));
        for (var j = 0; j < 2; j++) { for (var i = 0; i < 2; i++) {
          let g = g0 + vec2i(i, j);
          if (select(B.x * ${blossomDensity}, smoothstep(0.0, 0.45, B.x), kind > 0) <= 0.01 + 0.98 * flHash(g, 13u + seed)) { continue; }
          let r4 = flHash(g, 14u + seed);
          let mid = (vec2f(g) + vec2f(0.1 + 0.8 * flHash(g, 11u + seed), 0.1 + 0.8 * flHash(g, 12u + seed))) * cs;
          ${fieldLight ? `// Same seed, plant size and head variation as the mesh.
          let size=select(.72+.60*r4,.82+.36*r4,kind>0);
          let rad=headR*size*(.85+.30*fract(r4*13.7))*select(1.,.82,kind==1);` :
          'let rad = headR * (0.72 + 0.6 * r4) * select(1.0, 0.82, kind == 1);'}
          let dd = distance(q, mid);
          var a = 1.0 - smoothstep(rad * 0.7, rad, dd);
          ${wild ? `if(kind==0){
            let width=max(.23*rad,px*.52);
            a=(1.-smoothstep(rad-width,rad+width,dd))*min(1.,rad/max(width,.001));
          }` : ''}
          // (a giant's: its rim as soft as a pixel is wide, about the same area whatever the pixel)
          if (kind > 0) { a = clamp((rad + 0.5 * px - dd) / max(px, 0.3 * rad), 0.0, 1.0); }
          if (a <= dcov) { continue; }
          ${meadow ? `// Match the petal notches to the close models. Fold the
          // projected head into sectors instead of taking more texture taps.
          if (kind != 1) {
            let relative = px/rad;
            let shaped=1.0-smoothstep(0.20,0.65,relative);
            if (shaped > 0.0) {
              let o=(q-mid)/rad;
              let folded=abs(o+vec2f(o.y,-o.x)*((r4-0.5)*1.25));
              let gap=min(min(folded.x,folded.y),abs(folded.x-folded.y)*0.707);
              let cut=smoothstep(0.30,0.90,dd/rad)*(1.0-smoothstep(0.025,0.18,gap));
              a*=1.0-0.88*cut*shaped;
            }
            if (kind>1) { a *= 0.84+0.16*r4; }
            if (a <= dcov) { continue; }
          }` : village ? `// Keep the far meadow from reading as solid round discs. Only
          // resolve the breaks between petals while they span several pixels.
          if (kind == 0 && px < 0.29 * rad) {
            let d = abs(q-mid) / rad;
            let cleft = min(min(d.x,d.y), abs(d.x-d.y)*0.707);
            let split = smoothstep(0.32,0.76,dd/rad)*(1.0-smoothstep(0.09,0.29,px/rad));
            a *= 0.88 - split * 0.64 * (1.0-smoothstep(0.0,0.105,cleft));
            if (a <= dcov) { continue; }
          }` : ''}
          let r = fract(r4 * 7.31 + 0.13);
          var dc = c2; if (r < tone.x) { dc = c0; } else if (r < tone.y) { dc = c1; }
          ${meadow ? `let softness=max(0.5*px,0.04*rad);
          let centre=select(1.0-smoothstep(rad*eyeR-softness,rad*eyeR+softness,dd),0.0,kind==1);
          let depthTone=0.82+0.28*fract(r4*13.7)+0.15*(q.y-mid.y)/rad;
          dcol=mix(dc*depthTone,eye,centre);
          dcov=a;` : `dcol = mix(dc * (0.80 + 0.30 * fract(r4 * 13.7)), eye, step(dd, rad * eyeR)); dcov = a;`}
          if (kind > 0) {
            let o = (q - mid) / rad; let o2 = min(dot(o, o), 1.0);
            let ball = vec3f(o.x, sqrt(1.0 - o2), o.y);
            let lit = select(0.94 - 0.24 * smoothstep(0.45, 1.0, o2), clamp(0.62 + 0.5 * dot(ball, sunH), 0.5, 1.15), kind == 1);
            dcol *= lit;
          }
        } }
        // (a giant field: where no head is, its leaves in the heads' shade, not the open grass)
        // (a dandelion's leaves lie low in the open, in the sun: a lit green, or its field was grey frost from the air)
        if (kind > 0) { dcol = mix(stems * (select(0.36, 0.9, kind == 1) + 0.22 * flNoise(q / 0.9, 29u)), dcol, dcov); dcov = max(dcov, smoothstep(0.1, 0.5, B.x) * 0.92); }
        ${meadow ? `else {
          // A bloom smaller than a pixel contributes tint rather than flashing.
          let tiny=smoothstep(${sward?'1.28,3.1':'0.52,1.45'},px/headR);
          dcol=mix(dcol,fcol,tiny*0.65);
          dcov=mix(dcov,cover,tiny*0.68);
        }` : ''}
        fcol = mix(fcol, dcol, fine * step(0.001, dcov)); cover = mix(cover, dcov, fine);
      }
      // their state: petals gone (stems and leaves are left), dried, charred, frosted
      // (where they are drawn one by one a dab is the plant's leaves on the ground, not its flowers: those stand above
      // it there. For the small flowers that is right at the feet; for the giants, wherever they stand tall)
      let rim = sq.z - distance(xz, sq.xy);                       // (round, as the flowers' own rim)
      let inSquare = ${sward?'smoothstep(3.,select(25.,21.,kind>0),rim)':'smoothstep(select(0.3, 0.5, kind > 0), band, rim)'};
      ${fields ? `// Beyond a single resolved head, trade its area for a drift
      // of colour. Wind, water, frost, fire and detachment still apply below.
      if (kind == 0) {
        let patchWeight=(1.0-fine)*smoothstep(0.05,${fast && meadowReach?'mix(.59,.47,smoothstep(.42,2.3,px))':'0.59'},B.x);
        let ribbon=smoothstep(0.21,0.79,nMid.r*0.65+nNear.a*0.35);
        let driftColour=c0*tone.x+c1*(tone.y-tone.x)+c2*(1.0-tone.y);
        ${wild ? `// Use the same mip-filtered field variation as the grass.
        // The visible heads already come from the world lattice above.
        let speck=smoothstep(.26,.85,mix(nMid.b,nFar.b,smoothstep(.48,1.9,px)));
        ${sward?`// Beyond individual heads, preserve drifts of the actual
        // species. Subpixel patches converge to their mean colour.
        let openPetals=smoothstep(.30,.79,.46*speck+.54*ribbon);
        ${fast && meadowAir ? `// Keep groups of flowers legible after individual heads have
        // disappeared into the filtered ground. The live petal mask below
        // still removes them when the player strips the field.
        let clumps=smoothstep(.32,.77,nMid.b*.54+nMid.a*.25+nFar.b*.21);
        let petalBed=mix(openPetals,clumps,smoothstep(.22,1.4,px));
        ${meadowReach?`// Spill the same live flowers across nearby swales as the
        // individual heads become subpixel. Preserve patches around
        // 5-10 m across before merging into the distant field colour.
        let wide=smoothstep(.34,.75,.41*nMid.a+.43*nFar.b+.16*nFar.r);
        let pasture=smoothstep(.66,3.8,px);
        let bed=mix(mix(petalBed,wide,pasture),.36,smoothstep(6.,15.,px));`:
        'let bed=mix(petalBed,.36,smoothstep(2.1,6.5,px));'}` :
        'let bed=mix(openPetals,.36,smoothstep(.86,3.4,px));'}
        ${fieldLight ? `// Preserve scattered groups in the 100–300 m view without
        // turning the spaces between them into a solid colour.
        ${fieldTexture ? `// Keep the strong colour on small groups of heads.
        // Between groups the leaf colour shows through, especially at 150 m.
        let cluster=smoothstep(.51,.85,nMid.a*.53+nFar.g*.19+nMid.b*.28);
        let grouping=mix(bed,cluster,.63*smoothstep(.22,.75,px)*(1.-smoothstep(1.7,4.,px)));
        let flecks=(.009+.52*grouping*grouping)*patchWeight*min(1.,1.42*B.x);` :
        'let flecks=(.022+.39*bed*bed)*patchWeight*min(1.,1.42*B.x);'}` :
        'let flecks=(.014+.28*bed*bed)*patchWeight*min(1.,1.42*B.x);'}
        ${breeze ? `// Filter the colour boundary as more roots share a pixel.
        let cuts=smoothstep(tone-vec2f(.13),tone+vec2f(.13),vec2f(${fast && meadowReach?'mix(nMid.b,.62*nFar.a+.38*nMid.g,pasture)':'nMid.b'}));
        let localColour=mix(c0,mix(c1,c2,cuts.y),cuts.x);
        ${fast && meadowReach?`let species=mix(.56,.29,smoothstep(.41,1.7,px))*(1.-smoothstep(5.,13.,px));
        let drift=mix(driftColour,localColour,species);`:
        'let drift=mix(driftColour,localColour,.56*(1.-smoothstep(.41,1.7,px)));'}` :
        `let localColour=select(select(c2,c1,nMid.b<tone.y),c0,nMid.b<tone.x);
        let drift=mix(driftColour,localColour,.64*(1.-smoothstep(.65,2.1,px)));`}
        fcol=mix(fcol,drift*(.95+.30*bed),patchWeight*.92);`:`
        let flecks=(.016+.018*ribbon+.078*speck*speck)*patchWeight;
        fcol=mix(fcol,driftColour*(.94+.23*speck),patchWeight*.5);`}
        cover=max(cover,flecks);` : swath ? `// Mip-filtered flecks keep the head/leaf contrast in a
        // meadow visible after individual stems are smaller than a pixel.
        let clump=mix(nMid.b,nFar.b,smoothstep(1.2,3.2,px));
        let speck=smoothstep(.25,.84,clump+.09*(ribbon-.5));
        // Petal groups. Break the grid up with the same soil noise.
        // Fade to the integrated area before a group aliases.
        let bed=q*.94+nMid.ga*.80+nFar.rg;
        let cell=floor(bed);
        let seed0=flHash(vec2i(cell),39u);
        let offset=vec2f(seed0,fract(seed0*73.7))-.5;
        let local=bed-cell-.5-.48*offset;
        let radius=.048+.058*fract(seed0*31.8);
        let spread=.024+.125*min(px,1.);
        let petal=1.-smoothstep(radius-spread,radius+spread,dot(local,local));
        let cluster=mix(petal,.28,smoothstep(.39,1.55,px));
        let drift=driftColour*(.89+.17*ribbon+.18*speck+.12*cluster);
        fcol=mix(fcol,drift,patchWeight*.76);
        cover=max(cover,patchWeight*(.048+.136*ribbon+.195*speck+.236*cluster));`
        : `fcol=mix(fcol,driftColour*(0.83+0.36*ribbon),patchWeight*0.53);
        cover=max(cover,patchWeight*(0.13+0.23*ribbon));`}
      } else {
        ${fieldLight ? `// Keep irregular groups of stems in the distance,
        // without drawing a smooth disk at the boundary of a field.
        let openings=smoothstep(.26,.67,nMid.g*.53+nFar.b*.27+nNear.a*.20);
        let clusters=mix(.32,1.18,openings);
        cover*=mix(1.,clusters,1.-fine);` : 'cover*=1.0+0.19*(1.0-fine);'}
      }` : ''}
      let atFeet = inSquare${wild ? '' : ` * select(${meadow ? '1.0 - 0.45*smoothstep(8.0, 34.0, dist)' : '1.0 - smoothstep(5.0, 15.0, dist)'}, 1.0, kind > 0)`};
      fcol = mix(fcol, stems * 0.9, atFeet); cover *= 1.0 - 0.35 * atFeet;
      fcol = mix(stems, fcol, smoothstep(0.0, 0.6, B.y)); cover *= 0.3 + 0.7 * B.y;
      fcol = mix(fcol, vec3f(0.40, 0.29, 0.12), smoothstep(0.05, 0.5, B.z) * 0.85);
      fcol = mix(fcol, vec3f(0.03, 0.028, 0.026), smoothstep(0.5, 0.95, B.z));
      fcol = mix(fcol, vec3f(0.82, 0.90, 1.0), B.w * 0.7);
      // from afar: the gusts pass over a field as over the grass (the heads nod, and their leaves show); a field of
      // giants has a ragged rim, not a ring, and seen from the side its rim is the stems and leaves of the outermost
      fcol = mix(fcol, stems * select(1.1, 0.85, kind > 0), gustK * select(0.3, 0.45, kind > 0) * smoothstep(0.3, 1.2, px));
      if (kind > 0) {
        let rimN = flNoise(q / 2.7, 27u) * 0.6 + flNoise(q / 8.0, 28u) * 0.4 - 0.5;
        cover *= smoothstep(0.12, 0.42, B.x + rimN * 0.45);
        let side = (1.0 - smoothstep(0.35, 0.85, B.x + rimN * 0.25)) * (1.0 - smoothstep(0.25, 0.8, view.y));
        fcol = mix(fcol, stems * 0.55, side * 0.7 * smoothstep(0.08, 0.3, px));
      }
      // less is painted under those drawn one by one (enough that the ground between them is never bare);
      // none under water or ice, or where they were torn out
      cover *= 1.0 - 0.5 * inSquare * select(1.0, 0.0, kind > 0);
      // (on ice only those bloom keeps open: frost-bitten under it they are gone)
      cover *= (1.0 - smoothstep(0.08, 0.4, depth + Vw.z * smoothstep(0.5, 0.9, B.w))) * (1.0 - clamp(E.w, 0.0, 1.0));
      // (none on cliffs, fresh rock walls, chasms; rock hides the map's own, not what bloom grew there: bloom raises the
      // grass wherever it raises the flowers, so the grass says which)
      cover *= (1.0 - rockAmt * (1.0 - grown)) * (1.0 - smoothstep(0.7, 1.3, slope)) * (1.0 - smoothstep(1.5, 3.0, abs(E.y)));
      ${meadow ? `// Soil material was painted back over the distant petals,
      // turning the field brown wherever it reached the ground LOD.
      flowerMask=clamp(cover*B.y,0.0,1.0);
      if (kind>1) { fcol*=1.13; }` : ''}
      c = mix(c, fcol, clamp(cover, 0.0, 1.0));
    }
  }

  // ---- tree crowns seen from afar: where the trees are too far off to draw one by one (a few pixels each), the
  // forest is painted as its crowns, and stood up: each crown lit on its sunny side and shaded on the other, dark
  // gaps between them; seen aslant, the canopy stands its trees' height over the ground (read along the line of
  // sight, as the eye would meet it), so a forest's far side rises over the land behind it, its near side shows a dark
  // wall of trunks, and it casts its shadow on the open ground beside it. Near, where the trees themselves are drawn,
  // none of it. (F.crown.w: 1 pines, 2 broad-leaved trees, 3 palms)
  // (per pixel near forests: 2 reads of the canopy for its soft edge, 3 more along the line of sight and toward the sun,
  // and the 4 nearest crowns' hashes worked out)
  if (F.crown.w > 0.5) {
    // Baked views keep real tree positions down to about one effective
    // pixel. Wait until they are 2-5 pixels tall to paint the stand below.
    let farW = smoothstep(${canopy || crowns ? '2.1, 4.9' : '0.6, 1.6'}, dist * F.misc.w * max(F.fine.w, 1.0));
    // (two taps at a reach and a turn that wander, so that the forest's edge is soft over some metres; then cut
    // with noise, so that it runs ragged in and out instead of along the cells' straight lines)
    let an = nMid.a * 6.2832 + nNear.r * 2.0;
    let o1 = vec2f(cos(an), sin(an)) * (1.2 + 3.0 * nMid.b) / F.map.z;
    var xb = 0.0;
    if (farW > 0.0) {
      ${fast ? 'if (winRead) {' : ''}
      xb = 0.5 * (textureSampleLevel(tX, sLin, uv + o1, 0.0).y + textureSampleLevel(tX, sLin, uv - o1, 0.0).y);
      ${fast ? '}' : ''}
      if (beyond) { xb = select(xb * F.farMat.w, X.y, F.world.z > 0.0); }
      // (far over a world the coarse cells grow smaller than a pixel along the line of sight, and read one to a pixel
      // they line up into stripes running away from the eye: a second read, thrown along the line of sight by as far as
      // a pixel reaches there, turns them into grain)
      if (beyond && F.world.z > 0.0 && px > 6.0) {
        let hj = crownHash(vec2i(floor((xz + F.world.xy) / 5.0)));
        let dv = -view.xz / max(length(view.xz), 1e-4);
        xb = 0.5 * (xb + crownCanopy(xz + (dv * (hj.x - 0.5) * 2.0 + vec2f(-dv.y, dv.x) * (hj.y - 0.5) * 0.6) * min(px, 90.0)));
      }
    }
    let style = F.crown.w;
    var s = 5.0; var tall = 11.0;                               // how far apart the crowns stand, how tall the trees (m)
    if (style > 2.5) { s = 7.0; tall = 10.0; } else if (style > 1.5) { s = 8.5; tall = 8.0; }
    let wob = (vec2f(nNear.g, nMid.b) - 0.5) * 7.0;            // (the coarse world's cells must not show as squares)
    // along the line of sight toward the eye: ground metres per metre of height (aslant it reaches further; capped,
    // for low over the land it would reach kilometres)
    let lv = length(view.xz);
    let along = view.xz / max(lv, 1e-4) * min(lv / max(view.y, 0.12), 5.0);
    // (once a pixel is as wide as the trees are tall their standing up no longer shows: only the canopy here is read)
    let raise = 1.0 - smoothstep(0.4 * tall, 1.2 * tall, px);
    var kTop = xb; var kSun = xb; var kMid = xb;
    let toSun = F.sunDir.xz / max(F.sunDir.y, 0.25) * tall * 0.75;
    if (farW > 0.0 && raise > 0.0) {
      kTop = mix(xb, crownCanopy(xz + along * tall * 0.8 + wob), raise); kSun = mix(xb, crownCanopy(xz + toSun + wob), raise);
    }
    if (max(xb, max(kTop, kSun)) > 0.05) {
      if (raise > 0.0) { kMid = mix(xb, crownCanopy(xz + along * tall * 0.35 + wob), raise); }
      let ragged = ((nMid.r - 0.5) * 0.5 + (nNear.g - 0.5) * 0.2);
      // (where the trees stand thin, as many crowns as there are trees, scattered; where they stand thick, the edge of
      // the wood, ragged)
      // (from 0.05: the coarse world keeps a faint canopy of a few hundredths over open land, read cell by cell far off
      // it drew stripes)
      let top = smoothstep(0.05, 0.18, kTop + ragged * 0.25 * smoothstep(0.2, 0.4, kTop));
      let wallHi = smoothstep(0.22, 0.50, kMid + ragged * 0.6) * (1.0 - top);
      let wallLo = smoothstep(0.22, 0.50, xb + ragged * 0.6) * (1.0 - top) * (1.0 - wallHi);
      let shade = smoothstep(0.15, 0.50, kSun - xb) * (1.0 - top) * (1.0 - wallHi);
      let cover = (top + wallHi + wallLo) * farW * (1.0 - 0.5 * smoothstep(30.0, 100.0, px));
      // the crowns where the line of sight meets the canopy's top, in world metres (so they move as things in front
      // of the land move, and stay put as the window moves)
      let q = xz + along * tall * 0.8 + F.world.xy;
      let detail = 1.0 - smoothstep(0.5 * s, 1.3 * s, px);
      var cr = Crown(vec4f(0.0, 1.0, 0.0, 0.0), 0.5, 0.0);
      if (detail > 0.01) {
        let shadowTo = clamp(F.sunDir.xz / max(F.sunDir.y, 0.2) * tall * 0.5, vec2f(-0.8 * s), vec2f(0.8 * s));
        cr = crownAt(q, s, style, clamp(kTop * 1.7, 0.08, 1.0), shadowTo);
      }
      var leaf = F.crown.rgb * (0.80 + 0.40 * cr.tone) * (0.88 + 0.24 * nMid.b);
      // (broad-leaved trees are not all one green: some yellower, some bluer)
      if (style > 1.5 && style < 2.5) { leaf *= mix(vec3f(1.15, 1.08, 0.78), vec3f(0.86, 1.0, 1.12), fract(cr.tone * 7.3)); }
      // (nor are palms: grey-green, deep green, and here and there one yellowed by its dead fronds)
      if (style > 2.5) { leaf *= mix(vec3f(1.22, 1.10, 0.72), vec3f(0.84, 0.98, 1.10), fract(cr.tone * 5.3)); }
      // snow on the boughs where it is cold (the snow's far land is all cold), most on the crowns' upper sides
      // (as the trees drawn one by one carry it: by the cold; beyond the window, where there is no temperature, by the
      // snow lying under them)
      let cold = select(1.0 - smoothstep(-3.0, 1.0, S.y), 0.6 * smoothstep(0.2, 1.0, L.y), beyond);
      let snowy = cold * step(style, 1.5) * smoothstep(0.80, 1.05, cr.n.y + 0.30 * fract(cr.tone * 5.1) - 0.1) * 0.6;
      // the gaps between the crowns: the ground in their shade looked down on; seen aslant, the sides of the trees
      // beyond, more of them the lower the eye
      let aslant = 1.0 - smoothstep(0.2, 1.0, view.y);
      let thick = smoothstep(0.15, 0.55, kTop);
      // (under palms the floor lies in their shade more deeply: their crowns are wide umbrellas on bare stems)
      let gapC = mix(c * mix(1.0, select(0.6, 0.45, style > 2.5), thick), F.crown.rgb * 0.75, aslant * 0.85 * thick);
      var topC = mix(gapC * (1.0 - 0.55 * cr.shadow * (1.0 - aslant * thick)), mix(leaf, vec3f(0.80, 0.84, 0.90), snowy * 0.75), cr.n.w);
      // (far off, the mean of crowns and gaps: as much ground shows between them as the crowns leave, the thinner
      // the forest the more)
      let covMean = select(select(0.62, 0.80, style > 1.5 && style < 2.5), 0.55, style < 1.5) * smoothstep(0.0, 0.6, kTop);
      let covMeanA = covMean + (1.0 - covMean) * aslant * smoothstep(0.1, 0.5, kTop);
      // (the ground between the crowns is partly in their shadows: as the crowns are too small to see, so are those)
      var meanC = mix(gapC * (1.0 - 0.45 * covMean), mix(leaf, vec3f(0.80, 0.84, 0.90), cold * step(style, 1.5) * 0.12) * 0.85, covMeanA);
      // (and further off still a wood is not one flat colour: broad patches lighter and darker, some tens to a few
      // hundred metres across; read from the noise already at hand, filtered as it shrinks, so it cannot shimmer)
      meanC *= mix(1.0, 0.80 + 0.40 * nMid.g * (0.6 + 0.8 * nFar.a), smoothstep(0.1, 0.45, kTop));
      var topN = normalize(mix(n, cr.n.xyz, detail * cr.n.w));
      // (further off, where single crowns are too small, the canopy still has a grain: clumps of crowns a few times as
      // wide, each lit on its sunny side, and darker hollows between them)
      if (detail < 1.0 ${fast ? '&& kTop > 0.1 && px < 4.5 * s' : ''}) {
        let cl = crownAt(q + vec2f(17.0, 5.0), s * 3.2, 2.0, max(kTop, 0.3) * 1.2, vec2f(0.0));
        let grain = 1.0 - smoothstep(1.6 * s, 4.5 * s, px);
        // (only as thickly as the trees stand: over a thin scatter the clumps' bumps fell on the bare sand between
        // the trees, and lit it as pale domes)
        let clK = grain * smoothstep(0.1, 0.45, kTop);
        meanC *= mix(1.0, mix(0.72, 1.0 + 0.25 * cl.tone, cl.n.w), clK);
        topN = normalize(mix(topN, cl.n.xyz, (1.0 - detail) * clK * cl.n.w * 0.7));
      }
      topC = mix(meanC, topC, detail);
      // the wall: the crowns' sides facing the eye, and lower down the trunks in their shade
      let wallN = normalize(vec3f(view.x, 0.25, view.z));
      let hiC = leaf * (0.70 + 0.25 * nNear.r) * mix(1.0, 1.4, cold * step(style, 1.5) * 0.3);
      let loC = mix(leaf * 0.32, vec3f(0.09, 0.07, 0.05), 0.4);
      let fc = (topC * top + hiC * wallHi + loC * wallLo) / max(top + wallHi + wallLo, 1e-4);
      c = mix(c, fc, clamp(cover, 0.0, 1.0));
      n = normalize(mix(n, normalize(topN * top + wallN * (wallHi + wallLo) + vec3f(0.0, 1e-3, 0.0)), clamp(cover, 0.0, 1.0)));
      // the forest's shadow on the open ground beside it, on the side away from the sun
      c *= 1.0 - 0.5 * shade * farW * step(cover, 0.999);
    }
  }
  ${wildPhysics?EXPOSED_BED:''}
  // ---- rings of force running out over the ground: a band of dust, pale, thrown up as it passes
  var ringDust = 0.0;
  for (var i = 0; i < 4; i++) { let r = F.rings[i]; if (r.w > 0.0) { ringDust += r.w * (1.0 - smoothstep(0.0, 3.0, abs(distance(xz, r.xy) - r.z))); } }
  c = mix(c, mix(F.pal[11].rgb, vec3f(0.85, 0.82, 0.76), 0.5), clamp(ringDust, 0.0, 0.8));

  c *= farTone;
  ${transport?`// Finer relief no longer resolves in flight. Use the already
  // filtered, world-anchored 41 and 331 metre bands instead of
  // looking up the close material again at a larger scale.
  let reliefFar=smoothstep(.13,.65,px)*(1.-max(ice,glass))*(1.-.74*canopy);
  let strata=(nMid.r-nMid.b)*.28+(nFar.g-nFar.r)*.32;
  c*=1.+reliefFar*clamp(strata,-.15,.15);`:''}
  // ---- Colab AI Photorealistic 8-Material Mipmapped Terrain PBR (SDXL + Marigold AI Normals, Roughness, Height & AO!)
  // Tiles: 0=Desert Sand Ripples, 1=Red Sandstone Cliffs, 2=Cracked Alkali Mud, 3=Prairie Loam & Grass Thatch,
  //        4=Alpine Granite Rock, 5=Snow Sastrugi & Ice Crystals, 6=Wet Jungle Basalt, 7=Tropical Rainforest Floor
  // Tightened aerial cutoff (0.18..0.46 m/px) keeps full Megascans detail out to ~120 m while dropping 300 m aerial
  // PBR cost to ~0 ms on S23 Ultra, and skips duplicate procedural nearK micro-noise when AI PBR is active!
  var pbrGlint = 0.0; var pbrSpec = 0.0;
  let hasPbr = ${usePbrTex ? 'textureDimensions(tPbrAlb).x >= 64u' : 'arrayLength(&pbrAtlas) >= 2000000u'};
  let pbrK = (1.0 - smoothstep(0.14, 0.34, px)) * (1.0 - glass) * (1.0 - ice) * (1.0 - 0.48 * canopy) * ${NEAR_K}${meadow ? ' * (1.0 - flowerMask)' : ''};
  let nearK = (1.0 - smoothstep(0.025, 0.08, px)) * ${NEAR_K} * select(1.0, 1.0 - smoothstep(0.35, 0.85, pbrK), hasPbr);
  if (nearK > 0.005) {
    let nF = textureSampleLevel(tNoise, sTri, wuv(xz, 0.83) + vec2f(0.43, 0.91), log2(max(px * 256.0 / 0.83, 1.0)));
    let smoothG = max(sandCover * (1.0 - 0.5 * wet), snow);
    let rough = (1.0 - smoothG) * (1.0 - canopy) * (1.0 - 0.7 * mudK);
    let clod = (nF.r - 0.5) * mix(0.10, 0.24, rough) + smoothstep(0.72, 0.86, nF.b) * 0.12 * rough - smoothstep(0.70, 0.84, 1.0 - nF.b) * 0.06 * rough;
    c *= 1.0 + clod * nearK;
    n = normalize(n + vec3f(nF.g - 0.5, 0.0, nF.a - 0.5) * mix(0.10, 0.42, rough) * nearK * (1.0 - glass) * (1.0 - ice));
  }
  if (pbrK > 0.005 && hasPbr) {
    var pTile = 3u; var pScale = 2.8; var pNrmW = 0.52; var pAlbW = 0.68;
    let isDesert = F.crown.w > 2.5;
    let isJungle = F.crown.w > 1.5 && F.crown.w < 2.5;
    var pCoord = xz + F.world.xy;
    var wallMode = false;
    if (snow > 0.42) {
      pTile = 5u; pScale = 3.8; pNrmW = 0.48; pAlbW = 0.76;
    } else if (mudK > 0.34) {
      pTile = 2u; pScale = 2.6; pNrmW = 0.62; pAlbW = 0.88;
    } else if (sandCover > 0.42) {
      pTile = 0u; pScale = ${transport?'3.25':'2.5'}; pNrmW = 0.58 * (1.0 - 0.55 * tread); pAlbW = 0.84;
      ${transport?`// Move the grid origin in whole tiles. At the 10 km world
      // offset a single float increment used to cover several close pixels.
      let centre=floor(F.cam.xz);
      let offset=F.world.xy+centre;
      let delta=v.detailOffset+fract(F.cam.xz);
      let side=vec2f(-wd.y,wd.x);
      let origin=fract(vec2f(dot(offset,wd),dot(offset,side))/pScale);
      // Uneven wind combs out short ridges. Both warps are world-locked.
      pCoord=vec2f(dot(delta,wd),dot(delta,side))+origin*pScale+
        .38*(nMid.gb-.5)+.135*(nNear.ab-.5);`:`pCoord = vec2f(dot(pCoord, wd), dot(pCoord, vec2f(-wd.y, wd.x)));`}
    } else if (rockAmt > 0.34 || slope > 0.48) {
      pTile = select(select(4u, 6u, isJungle), 1u, isDesert);
      pScale = 4.2; pNrmW = 0.74; pAlbW = 0.90;
      wallMode = slope > 0.55;
    } else if (isJungle) {
      pTile = 7u; pScale = 3.6; pNrmW = 0.62; pAlbW = 0.86;
    }
    ${fieldTexture && relief ? `// The prairie uses the thatch layer in this slot.
    // Rebase at the camera so fine straw stays fixed even 10 km from home.
    if(pTile==7u && F.grass[0].w>0.){
      let origin=floor(F.cam.xz);
      pCoord=v.detailOffset+fract(F.cam.xz)+fract((F.world.xy+origin)/pScale)*pScale;
      pNrmW=.74;
    }` : ''}
    // Triplanar cliff projection + anti-tiling macro warp eliminates grid repeat & vertical UV stretch!
    ${wildPhysics?`if (scar > 0.) {
      // Replace surface cover with the biome's existing cliff layer.
      // Prairie shares jungle slot 6, remapped to granite by groundLayersFor.
      // Use one oblique projection through every corner, without flipping
      // UV axes as the slope changes around the rim.
      if (scar > .32) {
        pTile = select(select(4u,6u,isJungle),1u,isDesert);
        wallMode = false;
        pScale = 3.90;
        pCoord = xz + fract(F.world.xy/pScale)*pScale + ground*vec2f(.38,.84);
        pNrmW = .67;
        pAlbW = .45;
      }
      // Blend through the continuous procedural bed at tile changes.
      let fade = smoothstep(0.,.22,abs(scar-.32));
      pAlbW *= fade; pNrmW *= fade;
    }`:''}
    ${crisp?`// The same strip in the material's own directions (the wind's on sand, the face's on a wall).
    var gx=bedX; var gy=bedY;
    ${wildPhysics?'if(scar>.32){gx+=bedUp.x*vec2f(.38,.84);gy+=bedUp.y*vec2f(.38,.84);}':''}
    if(pTile==0u){
      let across=vec2f(-wd.y,wd.x);
      gx=vec2f(dot(gx,wd),dot(gx,across));gy=vec2f(dot(gy,wd),dot(gy,across));
    }
    if(wallMode){
      let turned=abs(n.x)>abs(n.z);
      gx=vec2f(select(gx.x,gx.y,turned),bedUp.x*1.176);gy=vec2f(select(gy.x,gy.y,turned),bedUp.y*1.176);
    }
    gx*=.94/pScale;gy*=.94/pScale;`:''}
    let warpAmt = select(0.45, 0.16, pTile == 0u);
    var pUv = (pCoord + (nFar.rg - 0.5) * (pScale * warpAmt)) / pScale;
    if (wallMode) {
      let wallX = select(pCoord.x, pCoord.y, abs(n.x) > abs(n.z));
      pUv = vec2f(wallX / pScale + (nFar.r - 0.5) * 0.25, ground / (pScale * 0.85));
    }
    ${usePbrTex ? `let baseNf = f32(textureDimensions(tPbrAlb).x);
    ${crisp?`let pa=textureSampleGrad(tPbrAlb,sTri,pUv,i32(pTile),gx,gy);
    let pn=textureSampleGrad(tPbrNrm,sTri,pUv,i32(pTile),gx,gy);`:`let lodP = max(log2(max(${bedFootprint} * baseNf / pScale, 1.0)), 0.0);
    let pa = textureSampleLevel(tPbrAlb, sTri, pUv, i32(pTile), lodP);
    let pn = textureSampleLevel(tPbrNrm, sTri, pUv, i32(pTile), lodP);`}
    let pb = PbrTap(pa.rgb, pa.a, pn.xy * 2.0 - 1.0, pn.z, pn.w);` : `let baseNf = select(512.0, 1024.0, arrayLength(&pbrAtlas) >= 10000000u);
    ${crisp?`// Without a texture sampler, two reads along the strip stand in for it.
    let lx=dot(gx,gx); let ly=dot(gy,gy);
    let long=select(gy,gx,lx>ly);
    let ratio=clamp(sqrt(max(lx,ly)/max(min(lx,ly),1e-12)),1.,2.);
    let lodP=log2(max(length(long)/ratio*baseNf,1.0))+(nNear.r-.5)*.32;
    var pb=pbrMipTap(pTile,pUv-long*.25*(ratio-1.),lodP);
    if(ratio>1.3){
      let two=pbrMipTap(pTile,pUv+long*.25*(ratio-1.),lodP);
      pb=PbrTap(.5*(pb.alb+two.alb),.5*(pb.rough+two.rough),.5*(pb.nrm+two.nrm),.5*(pb.h+two.h),.5*(pb.ao+two.ao));
    }`:`let lodP = log2(max(${bedFootprint} * baseNf / pScale, 1.0)) + (nNear.r - 0.5) * 0.32;
    let pb = pbrMipTap(pTile, pUv, lodP);`}`}
    // Exposure-balanced Megascans albedo transfer + macro organic tone variation (zero tiling, zero neon blow-out!)
    let pbrLin = pb.alb * pb.alb;
    let pbrLuma = max(dot(pbrLin, vec3f(0.2126, 0.7152, 0.0722)), 0.018);
    let cLum = max(dot(c, vec3f(0.2126, 0.7152, 0.0722)), 0.015);
    // Match exposure without dividing away most of the material grain.
    let pbrMatch = pbrLin * clamp((cLum / pbrLuma) * ${transport?'0.63 + 0.39':'0.82 + 0.24'}, 0.36, 1.80) * (0.88 + 0.24 * nFar.r);
    let pbrTint = c * clamp(pbrLuma * 2.8, 0.38, 1.48);
    ${fieldLight ? `// The packed height and occlusion are already mip-filtered.
    // Keep their relief in the albedo when matching the local exposure,
    // then hand back to the hillside colours before the texture ends.
    let localRelief=clamp((pb.h-.5)*.40-(1.-pb.ao)*.21,-.21,.17);
    let material=mix(pbrTint,pbrMatch,.68)*(1.+localRelief);
    ${fieldTexture?`if(pTile==7u && F.grass[0].w>0.){
      // Retain the dry fibre relief without covering green plants in brown.
      let blades=clamp(canopy,0.,1.);
      let fibre=clamp((pb.h-.5)*.64+(pb.ao-.81)*.29+(pbrLuma-.05)*1.8,-.33,.37);
      let bed=mix(material,c*(1.+fibre),.25+.59*blades);
      c=mix(c,bed,pbrK*pAlbW);
    }else{`:''}
    c=mix(c,material,pbrK*pAlbW);${fieldTexture?'}':''}` :
    'c = mix(c, mix(pbrTint, pbrMatch, 0.68), pbrK * pAlbW);'}
    // Marigold AI surface normal perturbation (oriented in wind space on sand, world space on terrain/cliffs)
    let pNx = pb.nrm.x * pNrmW * pbrK;
    let pNz = pb.nrm.y * pNrmW * pbrK;
    let pTilt = select(vec2f(pNx, pNz), wd * pNx + vec2f(-wd.y, wd.x) * pNz, pTile == 0u);
    n = normalize(n + vec3f(pTilt.x, 0.0, pTilt.y));
    // GPU-baked AI micro-AO carves crisp crevice shadows between rocks, twigs, leaf litter, ripples & cracks
    cav *= mix(1.0, 0.42 + 0.64 * pb.ao, pbrK * 0.86);
    let smoothSurf = clamp(1.0 - pb.rough, 0.0, 1.0);
    pbrSpec = smoothSurf * smoothSurf * pbrK * select(0.18, 0.42, pTile == 5u || pTile == 6u);
    if (pTile == 5u || pTile == 0u) { pbrGlint = smoothstep(0.62, 0.95, smoothSurf * 0.65 + pb.h * 0.35) * pbrK; }
    ${relief?`
    // One local material, only within arm's reach. Reconstruct in camera
    // space so tiny grains do not snap to the millimetre grid of world UVs.
    if((F.raySun.w==2. || F.raySun.w==4.) && dist<1.7 && microPx<.004){
      let fineAt=select(1u,7u,isDesert);
      let tex=fract(F.cam.xz*8.)+v.detailOffset*8.;
      let lod=max(0.,log2(max(1.,microPx*baseNf*6.4)));
      ${usePbrTex?`let fnrm=textureSampleLevel(tPbrNrm,sTri,tex,i32(fineAt),lod);
      let fSlope=fnrm.xy*2.-1.;
      let fH=fnrm.z;
      let fAo=fnrm.w;`:`let grainMat=pbrMipTap(fineAt,tex,lod);
      let fSlope=grainMat.nrm;
      let fH=grainMat.h;
      let fAo=grainMat.ao;`}
      let a=pbrK*(1.-smoothstep(.48,1.7,dist))*(1.-smoothstep(.0015,.004,microPx));
      n=normalize(n+vec3f(fSlope.x,0.,fSlope.y)*a*.69);
      cav*=1.-a*(1.-fAo)*.64;
      c*=1.+a*(.26*(fH-.5)+.27*(fAo-.84));
      pbrGlint+=smoothstep(.63,.88,fH)*a*.28;
      // Only the inch camera can see through the normal 25 cm near plane.
      // Resolve the smallest facets there using a finer, rotated footprint
      // from this material. Integer basis keeps seams at camera wraps closed.
      if(dist<.125){
        let small=vec2f(tex.x*3.-tex.y*2.,tex.x*2.+tex.y*3.)+vec2f(.24,.41);
        let grad=max(0.,log2(max(1.,microPx*baseNf*23.)));
        ${usePbrTex?`let grainFine=textureSampleLevel(tPbrNrm,sTri,small,i32(fineAt),grad);
        let f=grainFine.xy*2.-1.;
        let faceH=grainFine.z;let faceAO=grainFine.w;`:`let grainFine=pbrMipTap(fineAt,small,grad);
        let f=grainFine.nrm;
        let faceH=grainFine.h;let faceAO=grainFine.ao;`}
        let tilt=vec2f(f.x*3.+f.y*2.,-f.x*2.+f.y*3.)*.27735;
        let weight=a*(1.-smoothstep(.046,.125,dist));
        let facets=smoothstep(.495,.77,faceH);
        n=normalize(n+vec3f(tilt.x,0.,tilt.y)*weight*.85);
        c*=1.+weight*(.48*(faceH-.5)+.23*(faceAO-.96)+.13*(facets-.4));
        pbrGlint+=facets*facets*weight*.66;
      }
    }`:''}
  }
  // ---- light
  let sunDir = F.sunDir.xyz;
  let sunC = F.sunColor.rgb * F.sunColor.a;
  // the land's own shadow, the clouds', and the player's
  var lit = 1.0 - smoothstep(0.08, 1.5, Sh.y);
  // (under a storm the cloud's shadow goes below a fair heap's (STORM_FLOOR in wgsl/clouds.js): the land's own floor of
  // a quarter of the sun goes with it, so a storm's land is in its gloom, not half in sunshine. Until build 981 the
  // quarter always stood: under the darkest storm the land kept half the sun. A fair heap's shade, at 0.34 or more,
  // is as it was.) (Only where the cloud layer's own shadow (layerShade, common.js) is a storm's, under a fair heap's
  // 0.34, where rain falls (the sky map's rain, skyMap.x), or while the eye stands in a storm's gloom (F.skyTop.w,
  // engine.js _stormGloom): the sky map's sunlight is dimmed by smoke and steam too, and read alone, a fair heap's
  // shade over a fire's smoke went half way to a storm's gloom, the land near black and lit grey-blue. Under a storm,
  // and under any rain called down, the call halves the sky map's sunlight (sim.js, the K map): a storm's own dark
  // where its cloud's shadow, cast along a low sun, misses the land under it. On the rig's views under the Storm
  // power's storm the land in front of the figure is 103, 75, 55 (storm-bolt) and 158, 124, 89 (flash2, where the
  // shadow misses it) by this rule, and 103, 75, 55 and 154, 119, 86 with the sky map's sunlight read everywhere;
  // build 981: 200, 166, 132 and 189, 159, 130 (review, round 2).)
  let stormy = max(max(1.0 - smoothstep(0.2, 0.34, layerShade), smoothstep(5e-6, 5e-5, skyMap.x)), F.skyTop.w);
  let gloom = (1.0 - smoothstep(0.08, 0.34, skyMap.y)) * stormy;
  // (under a fair heap the land keeps a tenth of the sun and the sun let through it, not a quarter as until build 1064:
  // a cloud's shadow then reads from the air as the cloud's own shape, a quarter darker on the screen than the sunlit
  // land beside it, not a sixth; under a storm's gloom it is as it was)
  lit *= mix(${FAIR_FLOOR}, 0.03, gloom) + mix(${FAIR_SLOPE}, 0.75, gloom) * skyMap.y;
  // (the shadows the whole world's land casts, from farlight.js: inside the window only those of the land beyond it,
  // whose own shadows the light field above draws; beyond the window all of them)
  let farL4 = farLightAt(xz);
  lit *= mix(farL4.y, farL4.x, wk);
  // under the palms: dappled shade that stirs a little (from afar the painted crowns carry the shade instead)
  let leafy = smoothstep(0.0, 2.5, Sh.w - ground) * (1.0 - smoothstep(${canopy || crowns ? '2.1, 4.9' : '0.7, 1.8'}, dist * F.misc.w * max(F.fine.w, 1.0)));
  // (two scales of noise that do not line up: one alone repeats every few metres and tiles the shade into a lattice)
  if (leafy > 0.001) {
    let nL = ${canopy ? 'nMid.g' : 'textureSampleLevel(tNoise, sTri, wuv(xz, 11.3) + vec2f(0.29, 0.63), log2(max(px * 256.0 / 11.3, 1.0))).g'};
    lit *= 1.0 - leafy * (0.38 + 0.44 * smoothstep(0.34, 0.64, nNear.r * 0.45 + nL * 0.55 + 0.05 * sin(F.cam.w * 1.7 + xz.x * 0.9 + xz.y * 0.6)));
  }
  let foot = F.player.xz - sunDir.xz / max(sunDir.y, 0.08) * max(F.player.y - ground, 0.0);
  let blob = segDist(xz, foot, foot - sunDir.xz / max(sunDir.y, 0.08) * 1.75);
  lit *= 1.0 - 0.85 * (1.0 - smoothstep(0.16, 0.42, blob)) * step(F.player.y - ground, 30.0);
  let nl = dot(farSlope(n, v.nrm, dist), sunDir);
  let soft = mix(0.0, 0.22, max(sandCover, snow));                     // sand and snow take light a little past the edge
  var direct = clamp((nl + soft) / (1.0 + soft), 0.0, 1.0) * lit;
  // tall grass stands up into the light: its blades catch a low sun that only grazes the ground they stand on, glow
  // when the sun is behind them, and see less of the sky. Lit as the clumps and tufts drawn blade by blade are
  // (flowers.js), so that where those thin out and end the ground goes on in their colour. (Fading out some
  // hundreds of metres off, where the land's own light and shade are the picture.)
  var skyShare = 1.0;
  if (canopy > 0.0) {
    let through = pow(max(dot(-view, sunDir), 0.0), 2.0) * 0.9 * 0.3;
    direct = mix(direct, (0.55 + 0.35 * max(sunDir.y, 0.0) + through) * lit * 0.8, canopy);
    skyShare = mix(1.0, 0.45, canopy);
  }
  // the hot spot: with the sun at the eye's back, every blade, leaf, clod and grain hides its own shadow behind itself,
  // and the land round the point straight away from the sun (round the eye's own shadow) stands brighter, a few degrees
  // across with a wide soft skirt (the opposition effect: strongest on grass, leaves and sand, weak on snow, none on
  // glass, ice or a wet sheen). Only on what the sun lights.
  let opp = max(dot(view, sunDir), 0.0);
  let opp2 = opp * opp; let opp6 = opp2 * opp2 * opp2; let opp48 = pow(opp, 48.0);
  direct *= 1.0 + (opp48 * 0.30 + opp6 * 0.07) * clamp(1.0 - 0.75 * snow - glass - ice - 0.6 * wet, 0.0, 1.0) * ${HOT_K};
  // open sky above, and warm light thrown back by sunlit ground around (strongest on sides and in hollows)
  let open = clamp(1.0 + hollow * 0.045, 0.55, 1.12);
  // (under a storm's gloom the sky's light too is the storm's: its dark grey-blue underside, not the open sky; and the
  // land round about, in the same gloom, throws little back)
  // (and under a fair heap the middle of the sky overhead, its brightest part, is the cloud's grey underside: the sky's
  // light there is three quarters of the open sky's)
  let skyL = (F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22) * (0.30 + 0.70 * n.y) * mix(vec3f(1.0), vec3f(0.40, 0.43, 0.50), gloom)
           * mix(mix(${FAIR_SKY}, 1.0, smoothstep(0.34, 1.0, layerShade)), 1.0, gloom);
  // (the light thrown back is the colour of the ground that throws it, taken as this ground's own: warm off sand and
  // red earth, green off grass, near white off snow and salt; and as much of it as that ground is pale. Until build
  // 1080 it was always the desert's orange, at a desert's strength.)
  let alb = max(dot(c, vec3f(0.3333)), 0.03);
  let bTint = mix(vec3f(0.80, 0.46, 0.24), c * (0.5 / alb) * clamp(alb / 0.40, 0.55, 1.8), 0.75);
  var bounce = sunC * bTint * (0.05 + 0.13 * (1.0 - n.y)) * (0.4 + 0.6 * skyMap.y) * (1.0 - 0.8 * gloom);
  // (and the large-scale light from farlight.js: the sky shut out of valleys, ridges lit and gullies dim, from afar)
  var farS = farShade(farL4, dist);
  var skyLUse = skyL;
  // ---- Colab AAA 1024^2 4-Bounce Path-Traced World GI + 576-Ray Directional Bent Normals & Cavity (vertex-interpolated: 0 fragment SSBO reads!)
  if (v.bnCav.w >= 0.0) {
    let fgiBn = normalize(v.bnCav.xyz + vec3f(0.0, 1e-4, 0.0));
    let dynSky = (0.38 + 0.62 * skyMap.y) * (1.0 - 0.80 * gloom);
    // 576-Ray Directional Bent Normal + Deep Sky AO sculpts ambient sky light dramatically into canyons, cliffs & valleys
    let bnSky = clamp(dot(n, fgiBn) * 0.62 + 0.38 * fgiBn.y, 0.10, 1.18);
    let skySculpt = (0.24 + 0.86 * bnSky) * (0.18 + 0.82 * v.giAo.a);
    skyLUse = skyL * mix(1.0, skySculpt, 0.88);
    // 4-bounce physically colored terrain radiosity — attenuated smoothly into cool sky fill at dusk/midnight
    // so baked noon GI never bleeds warm sunlight across moonlit ground!
    let dayGI = 1.0 - smoothstep(0.35, 0.88, F.sunDir.w);
    let giCol = mix(F.skyTop.rgb * 0.42, v.giAo.rgb, dayGI) * dynSky * (1.05 + 0.55 * (1.0 - direct));
    bounce = mix(bounce, giCol, 0.90);
    if(F.raySun.w>0.){
      // BMRT stores solar visibility instead of cavity. Release the static
      // penumbra as the live sun moves away from its baked direction.
      let matchSun=select(smoothstep(.90,.998,dot(F.raySun.xyz,sunDir)),1.,F.raySun.w>=3.) * dayGI;
      let sh=1.-(1.-v.bnCav.w)*matchSun*.89;
      farS=vec2f(farS.x*mix(.75,1.,v.giAo.a),farS.y*sh);
      skyLUse*=vec3f(.86,.96,1.11);
      let sunHeight=smoothstep(.025,.45,sunDir.y) * dayGI;
      bounce=mix(bounce,giCol*(1.12+.4*(1.-sh)),.75)*(.28+.72*sunHeight);
    }else{
      let giCav = 1.0 + (v.bnCav.w - 0.5) * 0.66;
      farS = vec2f(farS.x * giCav, farS.y * mix(1.0, giCav, 0.45));
    }
  }
  ${clearLight && breeze ? `// The distant sward shares the sway, sunlight and shelter of the
  // individual stems. Ground in shadow gets skylight, never a gold rim.
  let sunShare = direct * farS.y;
  let meadowMix = canopy * (1.-smoothstep(.05,.65,F.sunDir.w))*(1.-gloom);
  let crestLight = ${fast?'smoothstep(.12,.51,length(fieldLean))':'smoothstep(.12,.51,length(floraLean(xz+F.world.xy, flWind(xz,wv), F.drift.xy)))'};
  let warmEdge = meadowMix * crestLight;
  let diffuseSky = (skyLUse*skyShare+bounce)*open*farS.x*cav;
  let grassSky = diffuseSky * (vec3f(1.)+meadowMix*vec3f(-.24,-.08,.21));
  let grassSun = c + warmEdge * vec3f(.095,.058,.006);
  var col = c*grassSky + grassSun*sunC*sunShare;` :
  'var col = c * (sunC * direct * farS.y + (skyLUse * skyShare + bounce) * open * farS.x * cav);'}
  // a sheen where the light skims the sand, glints off single grains near by, and a hard shine on wet ground and glass
  let hv = normalize(view + sunDir);
  let nh = max(dot(n, hv), 0.0);
  // (and off the playa's smooth crust, salt most of all; plus Marigold AI roughness micro-specular on wet rock/snow/sand)
  // (worked out only where it has a weight: on the forest's floor, on grass and on dry rock the weight is nought, and
  // the whole sum was multiplied by it. The same for the glass below. Build 1132; ?litter=0 is the old form)
  let sheenW = max(max(sandCover * (1.0 - wet), snow), mudK * (0.35 + 0.65 * salt) * (1.0 - wet));
  if (${LITTER_GATE ? 'sheenW != 0.0' : 'true'}) {
    let glint = max(smoothstep(0.90, 0.98, nNear.b * (0.6 + 0.4 * nNear.a) + 0.35 * pow(nh, 24.0)) * (1.0 - smoothstep(6.0, 28.0, dist)), pbrGlint * pow(nh, 20.0) * 1.6);
    col += sunC * lit * sheenW * (pow(nh, 14.0) * 0.07 + glint * 0.5 * max(nl, 0.0));
  }
  if (pbrSpec > 0.005) { col += sunC * lit * pbrSpec * pow(nh, 36.0) * 0.55 * max(nl, 0.0); }
  if (${LITTER_GATE ? 'shards != 0.0' : 'true'}) {
    col += sunC * lit * shards * smoothstep(0.80, 0.95, nNear.b * 0.7 + 0.45 * pow(nh, 10.0)) * 1.6 * max(nl, 0.0) * (1.0 - smoothstep(10.0, 60.0, dist));
  }
  // (damp ground under grass is darker, not a mirror: only bare wet ground shines)
  var shine = max(max(wet * (1.0 - sandCover * 0.5) * 0.35 * (1.0 - smoothstep(0.08, 0.35, S.z)), glass * 0.9), ice * 0.85);
  // (the sky in it worked out only where something shines: on dry ground both would add exactly nothing, and the sky
  // is costly. The air's own look at the sky, in airBetween, is then the one left on most of the ground)
  if (shine > 0.0) {
    col += sunC * lit * shine * pow(nh, 90.0) * 2.0 + ${fast ? 'mix(F.skyHorizon.rgb, F.skyTop.rgb, clamp(reflect(-view,n).y,0.0,1.0))' : 'skyColor(reflect(-view, n))'} * shine * 0.10 * pow(1.0 - max(dot(n, view), 0.0), 3.0);
  }
  // glass mirrors the sky at a glancing angle
  if (glass > 0.0) {
    col = mix(col, skyBase(reflect(-view, n) * vec3f(1.0, -1.0, 1.0) * vec3f(1.0, sign(reflect(-view, n).y) * -1.0, 1.0)), glass * (0.06 + 0.6 * pow(1.0 - max(dot(n, view), 0.0), 3.0)));
  }

  // ---- water: the ground shows through the shallows; deeper it turns blue-green; the sky and its clouds lie on it,
  // mirror-bright at a glancing angle and faint looking down from the air; the sun's glitter on it
  // (round the far world's water the ground at its edge is dark with wet, a band given by the coarse world's shore
  // distance; the window's own shores are wet as the simulation has them)
  let shoreBand = select(0.0, smoothstep(-0.16, -0.005, farShore), farShore < 0.0) * wk * (1.0 - smoothstep(0.002, 0.012, depth));
  col *= 1.0 - 0.40 * shoreBand * (1.0 - ice) * (1.0 - snow * 0.7);
  let pxAcross = min(length(dpdx(xz)), length(dpdy(xz)));             // a pixel's width on the ground, across the line of sight
  ${lantern?`// Light the bed before applying the water's transmission.
  let skyShift=localSkyAt(xz);
  col=localLit(col,c,skyShift,n.y);
  col+=sunLamp(v.world-vec3f(0.,depth,0.),n,c,true);
  if(F.lamp.w>0.){
    let sheen=max(ice,max(glass,.13*wet));
    if(sheen>.01 && depth<.025){
      let f=1.-clamp(dot(n,view),0.,1.);
      col+=sheen*lampMirror(v.world,reflect(-view,n),f*f*f*f*f,.118-.070*ice,pxAcross);
    }
  }`:''}
  if (depth > 0.002) {
    let flow = Vw.xy; let speed = length(flow);
    // (thin water lies in the ground's small hollows first: as much water as the veil shows on average, gathered into
    // puddles near by; where it runs, on slopes, under grass and far off it is the veil over the cell as before.
    // After Lagarde's flood level against a height: our depth against our own noise)
    let microH = nMid.a * 0.6 + mix(nNear.b, 0.5, smoothstep(0.015, 0.06, px)) * 0.4;
    let thr = 0.18 + depth * 23.0;
    let pe = 0.015 + px * 0.6;
    let pud = 1.0 - smoothstep(thr - pe, thr + pe, microH);
    let still = (1.0 - smoothstep(0.10, 0.30, slope)) * (1.0 - smoothstep(0.4, 1.2, speed)) * (1.0 - smoothstep(0.25, 1.0, px)) * (1.0 - smoothstep(0.08, 0.35, S.z));
    // (far off, a film of rain is wet land, not water: the owner on build 950, "when I use rain on the whole map
    // things really far away look horrible wet like the mountains and hills". After a minute of the whole map's rain
    // some 3 cm of water lies on nearly every cell; 2.5 cm counted as all water, so every far pixel was a mirror of the
    // sky, and on the far mountains' coarse steep faces the ledges' pools drew stripes. Now, from a quarter of a metre
    // a pixel to 2 m, it takes from 4 cm to 30 cm of water to count as water, and a steep face far off (from 0.35 to
    // 0.8 of slope) is never water at all: wet dark rock and sand, the darkening of wet ground above. Until build 950
    // it was 2 mm to 2.5 cm everywhere. A far lake or river is deeper and looks as it did.)
    let farK = smoothstep(0.25, 2.0, px);
    let wAmt = mix(smoothstep(mix(0.002, 0.04, farK), mix(0.025, 0.30, farK), depth), pud, still) * (1.0 - smoothstep(0.35, 0.8, slope) * farK);
    ${fast ? phoneWater : `
    // ripples: two layers of noise sliding with the wind and the current, and the rings from the fine window
    let t = F.cam.w;
    let drift = wd * 0.35 ${LIQUIDS ? '* (1.0 - smoothstep(0.35, 1.7, speed)) ' : ''}+ flow * 0.6;
    let lodW = log2(max(px * 256.0 / 3.1, 1.0));
    // (two copies of each layer take turns, each sliding for three seconds, centred on its turn, and fading out before
    // it jumps back: the current differs from place to place, and slid for the whole game the ripples of neighbours
    // would drift apart. Each turn starts somewhere new in the noise, so there is no 3 s loop; copy B reads the
    // channels the other way round, so the two copies never match; the mix is scaled back to full strength where they
    // are half and half, without which all water went calm and rough together every 1.5 s (van Hoesel's normalisation))
    let u1 = t / 3.0; let u2 = u1 + 0.5;
    let ph = fract(u1); let ph2 = fract(u2); let wA = 1.0 - abs(2.0 * ph - 1.0);
    let jA = fract(vec2f(0.618034, 0.381966) * floor(u1));
    let jB = fract(vec2f(0.754878, 0.569840) * floor(u2));
    let nrmW = inverseSqrt(wA * wA + (1.0 - wA) * (1.0 - wA));
    let offA = (ph - 0.5) * 3.0; let offB = (ph2 - 0.5) * 3.0;
    let side2 = drift.yx * vec2f(-0.6, 0.6);
    let tB1 = textureSampleLevel(tNoise, sTri, (xz - drift * offB) / 3.1 + fract(F.world.xy / 3.1) + vec2f(0.31, 0.17) + jB, lodW);
    let tA1 = textureSampleLevel(tNoise, sTri, (xz - drift * offA) / 3.1 + fract(F.world.xy / 3.1) + jA, lodW);
    let w1 = (mix(tB1.gr, tA1.rg, wA) - 0.5) * nrmW;
    let w2 = (mix(textureSampleLevel(tNoise, sTri, (xz + side2 * offB) / 1.3 + fract(F.world.xy / 1.3) + vec2f(0.71, 0.23) + jB.yx, lodW + 1.25).ra,
                  textureSampleLevel(tNoise, sTri, (xz + side2 * offA) / 1.3 + fract(F.world.xy / 1.3) + vec2f(0.4, 0.7) + jA.yx, lodW + 1.25).ga, wA) - 0.5) * nrmW;
    // the wind on open water seen from afar: rougher patches (cat's paws) running with the wind and calm slicks
    // between, in streaks along it. Two reads of the noise, carried by how far the wind has blown (so they stay put
    // in the world and move as the wind does), read at the size of a pixel (no shimmer).
    let wdir = F.wind.xy; let wside = vec2f(-wdir.y, wdir.x);
    let blown = F.world.xy - F.drift.zw;                                 // the world's corner, less the wind's travel
    let gS = vec2f(dot(xz, wdir) / 170.0 + fract(dot(blown, wdir) / 170.0), dot(xz, wside) / 34.0 + fract(dot(blown, wside) / 34.0));
    let gA = textureSampleLevel(tNoise, sTri, gS + vec2f(0.23, 0.61), log2(max(px * 256.0 / 34.0, 1.0))).r;
    let gB = textureSampleLevel(tNoise, sTri, xz / 83.0 + fract((F.world.xy - F.drift.zw * 0.7) / 83.0) + vec2f(0.57, 0.09), log2(max(px * 256.0 / 83.0, 1.0))).g;
    let gust = smoothstep(0.30, 0.72, gA * 0.55 + gB * 0.45 + (nFar.a - 0.5) * 0.25);
    // (a pond in the lee is calmer than open water; a current roughens it)
    let rf = (0.35 + 1.25 * gust) * (0.75 + 0.25 * F.wind.w);
    let rough = (0.05 + 0.04 * F.wind.z * 0.2) * mix(1.0, rf, 0.6) + 0.13 * smoothstep(0.5, 5.0, speed);
    var wn = normalize(vec3f((w1.x + w2.x * 0.6) * rough - waveTilt.x, 1.0, (w1.y + w2.y * 0.6) * rough - waveTilt.y));
    // ---- Colab AAA JONSWAP FFT Spectral Water Waves & Crest Foam (seamless 8 s loop, 0 texture slots!)
    let hasWaterP = arrayLength(&waterPack) >= 65536u;
    var wpData = vec4f(0.5, 0.5, 0.0, 0.42);
    let wpFade = 1.0 - smoothstep(0.18, 0.95, px);
    if (hasWaterP && wpFade > 0.01) {
      ${LIQUIDS ? `// Accumulated wind travel for the long waves. Multiplying a local current by elapsed
      // game time kept stretching these waves and their light on the bottom as play went on.
      let wpUV = (xz + F.world.xy - F.drift.zw * 0.016) / 14.0;` :
      'let wpUV = (xz + F.world.xy - drift * t * 0.14) / 14.0;'}
      wpData = waterPackAt(wpUV, t);
      let fftSlope = (wpData.xy * 2.0 - 1.0) * (0.42 * rf + 0.18 * smoothstep(0.4, 4.0, speed)) * wpFade * smoothstep(0.02, 0.18, depth);
      wn = normalize(wn + vec3f(fftSlope.x, 0.0, fftSlope.y));
    }
    // the slope the ripples have that is too fine to be drawn at this distance (read away by the noise's smaller
    // copies): it widens the sun's glitter and blurs the sky in the water instead
    let unres = smoothstep(2.5, 6.5, lodW);
    let sig = max((0.035 + 0.011 * F.wind.z) * rf + 0.06 * smoothstep(0.5, 5.0, speed), 0.02) * unres;
    let nv = max(dot(wn, view), 0.0);
    // (from far off the water must still read as water: a thin stream's shallows, a pixel across, are given a little
    // of the colour of deeper water)
    // (and a far film is not given the deep colour: from 4 cm to 25 cm far off, 2 mm to 4 cm until build 950)
    let dLook = max(depth, smoothstep(0.15, 1.2, px) * 0.7 * smoothstep(mix(0.002, 0.04, farK), mix(0.04, 0.25, farK), depth));
    let through = exp(-dLook * vec3f(1.6, 0.42, 0.30));
    // (a pond's few metres are green-blue; a lake deeper than that is dark blue, seen from the air)
    let deep = mix(vec3f(0.01, 0.16, 0.19), vec3f(0.008, 0.075, 0.15), smoothstep(1.5, 6.0, depth)) * (sunC * (0.25 + 0.75 * lit) * 0.35 + skyL * 0.6);
    // the shallows: the bed shows pale and warm through a hand's depth of clear water in the sun
    let shoal = smoothstep(0.01, 0.10, dLook) * (1.0 - smoothstep(0.25, 1.4, dLook)) * (1.0 - snow);
    // caustics: the ripples gather the sun into bright lines on the bed and spread it thin between them. Light through
    // a crest lands on less bed than the crest's area: to first order the bed is 1 / (1 + g d curvature) as bright (the
    // shadowgraph law; the idea after evanw/webgl-water's light mesh, no code taken), g from the sun's refraction, d the
    // depth. Near the player the fine window's ripples (rings, wind bands), not in rain (drops churn it cell by cell);
    // near the eye the ripples too small for any grid, two layers of noise. Only in sunlight (none under a cloud's
    // shadow or the player's), only the sun's own share of the bed's light, capped at 3x, the noise's part divided by
    // its mean so the shallows are not brighter overall.
    var bed = col;
    let cK = (1.0 - unres) * smoothstep(0.02, 0.08, depth) * exp(-depth / 3.0) * (1.0 - snow) * smoothstep(0.3, 0.9, lit);
    if (cK * direct > 0.001) {
      if (hasWaterP && wpFade > 0.01) {
        // 268M-Photon 3-cascade Snell-law refracted underwater caustics projected along refracted sun vector onto the bed!
        let refShift = sunDir.xz / max(sunDir.y, 0.28) * min(depth, 3.5) * 0.48;
        let cUV = (xz + F.world.xy + refShift - ${LIQUIDS ? 'F.drift.zw * 0.016' : 'drift * t * 0.14'}) / 11.0;
        let pc = waterPackAt(cUV, t).w;
        let brightP = clamp(pc * (1.85 + 1.15 * pc), 0.28, 2.85);
        bed += c * sunC * direct * farS.y * (brightP - 0.85) * cK * wpFade;
      } else {
        let ct = sqrt(1.0 - (1.0 - sunDir.y * sunDir.y) * 0.5628);          // cos of the refracted sun (1/1.333^2)
        let gd = (1.0 - sunDir.y / (1.333 * ct)) / ct * depth;
        let rk = clamp(rough * 8.0, 0.5, 1.5);
        var lapN = 0.0; var sx = 0.0;
        let pxK = 1.0 - smoothstep(0.015, 0.06, px);
        if (pxK > 0.0) {
          let lc = log2(max(px * 256.0 / 1.7, 1.0));
          let cdr = F.drift.zw * 0.05;                                         // (drifting at a twentieth of the wind)
          let na = textureSampleLevel(tNoise, sTri, xz / 1.7 + fract((F.world.xy - cdr) / 1.7) + vec2f(0.13, 0.57), lc).a;
          let nb = textureSampleLevel(tNoise, sTri, xz / 1.1 + fract((F.world.xy + cdr * 0.7) / 1.1) + vec2f(0.71, 0.29), lc + 0.63).a;
          lapN = (na + nb - 1.0) * 8.0 * rk * pxK;                             // (curvature, per m)
          sx = gd * 1.9 * rk * pxK;                                            // (its spread: 0.237 x 8)
        }
        let focus = gd * (waveLap * 1.5 * (1.0 - smoothstep(5e-6, 5e-5, skyMap.x)) + lapN);
        let bright = clamp(1.0 / max(abs(1.0 + focus), 0.33), 0.3, 3.0) / (1.0 + min(1.1 * sx * sx, 0.33));
        bed += c * sunC * direct * farS.y * (bright - 1.0) * cK;
      }
    }
    var wc = bed * through * (1.0 + 0.55 * shoal * (0.4 + 0.6 * lit)) + deep * (1.0 - through.g);
    // the sky in it, and the clouds: where the reflected ray meets the clouds' floor, how much cloud the clouds'
    // shadow map has there (its texels are 90 m: blurred, as a ruffled surface blurs a reflection anyway)
    let rdir = reflect(-view, wn);
    let ry = length(vec2f(max(rdir.y, 0.0), 1.0 * sig));
    let rd = normalize(vec3f(rdir.x, max(ry, 0.004), rdir.z));
    var refl = skyBase(rd);
    let base = F.sky[3].x - ${CLOUD_DIP}.0 + 60.0;      // (the band's floor + 60 m: about the clouds' bases; 90 while their own offsets reached 50 m lower)
    let reach = min(max(base - v.world.y, 50.0) / rd.y, 9000.0);
    // (the ripples break up the clouds' rims in it, as they break the sky's in a real lake)
    let hit = xz + rd.xz * reach + (w1 + w2 * 0.6) * reach * 0.10;
    let cuv = (hit + F.world.xy - F.sky[1].xy) * F.sky[1].zw;
    let clear = cloudMapSmooth(cuv);
    let cloud = (1.0 - clear) * (1.0 - smoothstep(8000.0, 9500.0, reach + distance(xz, F.cam.xz) * 0.3)) * (1.0 - smoothstep(0.0, 0.02, -rdir.y));
    // (clouds seen from under: sunlit at their edges and grey in their middles, a little warm toward the sun)
    let toSun = max(dot(rd.xz, normalize(F.sunDir.xz + 1e-4)), 0.0);
    let cloudC = mix(F.skyHorizon.rgb * 0.55 + vec3f(0.30, 0.31, 0.34), sunC * 0.30 + vec3f(0.18), smoothstep(0.15, 0.75, clear + 0.3 * toSun)) * (0.85 + 0.25 * F.sunDir.y);
    refl = mix(refl, cloudC, smoothstep(0.05, 0.85, cloud) * 0.85);
    // (just above the horizon the far shore lies in it, dark under the haze, not the bright sky's rim)
    refl = mix(refl, mix(F.pal[9].rgb * (sunC * 0.25 + skyL * 0.5), mix(F.skyHorizon.rgb, F.fog.rgb, 0.5), 0.55), (1.0 - smoothstep(0.004, 0.03, rd.y)) * 0.5 * (1.0 - smoothstep(0.03, 0.10, sig)));
    // Fresnel (Schlick), with the facets too fine to draw: a ruffled surface never shows a perfectly glancing mirror
    // (and the rougher patches, seen from above, catch a little more of the sky than the slicks between)
    let fres = 0.02 + 0.98 * pow(1.0 - max(nv, 0.7 * sig), 5.0) + 0.025 * (gust - 0.4) * unres;
    wc = mix(wc, refl, fres);
    // the sun's glitter: near the eye each ripple's glint; further off the same glints, too small to draw one by one,
    // spread into a broad path of light toward the sun (the wider the rougher the water), sparkling where a pixel
    // still holds only a few of them (in cells of a pixel or so, put in the world, each flashing for a moment)
    let wh = max(dot(wn, hv), 0.0);
    let near = (1.0 - unres) * (pow(wh, 380.0) * 14.0 + pow(wh, 40.0) * 0.12);
    let s2 = max(sig * sig, 0.0004);
    let ch = max(wh, 0.05); let ch2 = ch * ch;
    let beck = exp(-(1.0 - ch2) / (ch2 * s2)) / (3.1416 * s2 * ch2 * ch2);
    let fh = 0.02 + 0.98 * pow(1.0 - max(dot(view, hv), 0.0), 5.0);
    var broad = min(beck * fh / (4.0 * max(nv, 0.1)), 40.0) * unres * smoothstep(-0.02, 0.06, sunDir.y);
    // (the cells as wide as a pixel is across the line of sight: a pixel's length along it, at a glancing angle,
    // made long bright bars of them)
    let cs = exp2(round(log2(max(pxAcross * 0.9, 0.05))));
    let cid = vec2i(floor((xz + fract(F.world.xy / 1024.0) * 1024.0) / cs));
    let hs = hash2i(cid, i32(floor(t * 7.0 + hash2i(cid, 3) * 7.0)));
    let sparkle = unres * (1.0 - smoothstep(1.0, 5.0, px));
    broad *= mix(1.0, step(hs, 0.2) / 0.2, sparkle * 0.6);
    wc += sunC * lit * (near + broad);
    // white where it runs fast, and a thin line of foam at the edge
    ${LIQUIDS ? `// Use the spare blue channels of the two ripple reads. Where it runs fast, the current
    // alone carries both. The two copies still take turns to keep the streaks short.
    let fN1 = tA1.b; let fN2 = tB1.b;` : `
    // (the foam's flecks slide with the current alone, not the wind: two copies taking turns as the ripples' do (ph,
    // ph2, wA, jA, jB, nrmW above), each centred on its turn, their mix kept as contrasty as one copy. Slid by the
    // seconds played, they were squeezed into streaks and then static within a minute or two)
    let fN1 = textureSampleLevel(tNoise, sTri, (xz - flow * offA * 0.6) / 3.1 + fract(F.world.xy / 3.1) + vec2f(0.53, 0.29) + jA, lodW).b;
    let fN2 = textureSampleLevel(tNoise, sTri, (xz - flow * offB * 0.6) / 3.1 + fract(F.world.xy / 3.1) + vec2f(0.19, 0.83) + jB, lodW).b;`}
    let foamN = 0.5 + (mix(fN2, fN1, wA) - 0.5) * nrmW;
    let fftFoam = select(0.0, smoothstep(0.24, 0.74, wpData.z) * 0.42 * smoothstep(3.5, 14.0, F.wind.z) * wpFade * smoothstep(0.18, 0.9, depth), hasWaterP);
    ${LIQUIDS ? `// The current overruns shallow waves first. The fine window gives the real crests
    // (negative curvature), the two banks of moving noise break them up into flecks downstream.
    let breaker = smoothstep(0.45, 6.0, speed * speed - 9.81 * depth);
    let froth = max(breaker, smoothstep(2.5, 7.0, speed) * 0.54);
    let foam = fftFoam + froth * smoothstep(0.47, 0.79, foamN + 0.55 * w1.x - clamp(waveLap * 0.085, -0.08, 0.11))
      * (0.40 + 0.34 * wpFade) * smoothstep(0.004, 0.034, depth);
    // Locally stirred sand clouds the running shallows. The bed clears as the current eases.
    let silt = breaker * sandCover * (1.0 - snow) * (1.0 - smoothstep(0.15, 1.1, depth)) * wpFade;
    wc = mix(wc, vec3f(0.36, 0.22, 0.10) * (skyL + sunC * lit * 0.55), 0.68 * silt);` :
    'let foam = smoothstep(2.5, 7.0, speed) * 0.5 * smoothstep(0.45, 0.8, foamN) + (1.0 - smoothstep(0.012, 0.06, depth)) * smoothstep(0.45, 0.75, foamN) * 0.35 * smoothstep(0.05, 0.6, speed) + fftFoam;'}
    // boiling: the surface seethes white
    var seethe = 0.0;
    if (S.y > 92.0) { seethe = smoothstep(92.0, 108.0, S.y) * smoothstep(0.35, 0.65, textureSampleLevel(tNoise, sTri, wuv(xz, 0.9) + vec2f(sin(t * 7.0), cos(t * 6.1)) * 0.2, lodW + 1.5).b); }
    ${lantern?`wc=localLit(wc,vec3f(.057,.165,.248),skyShift,1.);
    if(F.lamp.w>0.){wc+=lampMirror(v.world,rdir,fres,.032+sig,pxAcross);}`:''}
    wc += dynLightsMirror(v.world, rdir, fres);
    wc = mix(wc, (sunC * (0.3 + 0.7 * lit) + skyL) * 0.85, clamp(foam + seethe * 0.8, 0.0, 1.0));
    col = mix(col, wc, wAmt * (1.0 - ice));
    `}
  }
  // fire glows, and ground hot enough glows too
  // (the glow of the fire on the ground flickers. Round 2: burning ground glows orange-red in patches, as embers and
  // burning stems do, and the flames over it are the bright yellow part. Until then it was (4.0, 1.3, 0.25) x 0.72..1.22,
  // which the picture's tone curve turned into one flat yellow-white sheet over the whole of a grass fire)
  let ember = 0.45 + 0.9 * smoothstep(0.3, 0.75, nNear.r);
  col += vec3f(2.8, 0.7, 0.1) * clamp(S.w, 0.0, 2.0) * ember * (0.75 + 0.25 * sin(F.cam.w * 13.0 + xz.x * 1.7 + xz.y * 1.3));
  col += vec3f(1.2, 0.25, 0.05) * smoothstep(250.0, 900.0, S.y) * 0.6;
  // a bolt lights the ground round where it strikes, blue-white, for its moment
  // (the giant's as much more as it is bigger, and further; nothing yet while a volley bolt's leader is coming down;
  // nothing under a flash inside a cloud, game/powers.js SHEET, whose top is 0)
  for (var i = 0; i < 8; i++) {
    let bt = select(F.bolts2[max(i - 4, 0)], F.bolts[min(i, 3)], i < 4);
    if (bt.w > select(0.0, ${BOLT.lead.toFixed(3)}, F.boltx[i * 3 + 1].w > 0.5) && bt.w < 1.0 && F.boltx[i * 3].y > 0.5) {
      let sz = max(F.boltx[i * 3].x, 1.0); let d2 = dot(xz - bt.xz, xz - bt.xz);
      col += c * vec3f(2.2, 2.4, 3.2) * (1.0 - bt.w) * (1.0 - bt.w) * 14.0 * sz / (1.0 + d2 / (40.0 * sz * sz));
    }
  }
  // ball lightning lights the land under it, violet-blue, and each arc it throws flashes where it lands
  { let ob = F.orb[0]; if (ob.w > 0.0) { let d2 = dot(xz - ob.xz, xz - ob.xz) + ${(ORB.hover * ORB.hover).toFixed(2)}; col += c * vec3f(1.1, 1.3, 3.0) * ob.w * 4.0 / (1.0 + d2 / 10.0);
    let ar = F.orb[1]; if (ar.w > 0.0) { let e2 = dot(xz - ar.xz, xz - ar.xz); col += c * vec3f(2.0, 2.2, 3.2) * ar.w * 5.0 / (1.0 + e2 / 3.0); } } }

  // ---- time bent: shown on the ground it lies on (the doorways of space stand upright: drawn by their own pass)
  if (F.fx.w > 0.0) {
    for (var i = 0; i < 4; i++) {
      let t = F.times[i]; if (t.w <= 0.0) { continue; }
      let d = distance(xz, t.xy) / max(t.z, 0.5);
      if (d < 1.05) {
        // (the colour inside is the air's business: airBetween tints everything there, ground, plants and water alike)
        let what = i32(floor(t.w));
        var hue = vec3f(0.55, 0.80, 1.0);
        if (what == 2) { hue = vec3f(1.0, 0.80, 0.35); } else if (what == 3) { hue = vec3f(1.0, 0.62, 0.40); } else if (what == 4) { hue = vec3f(0.85, 0.90, 1.0); }
        // its rim: a thin ring of light in twelve ticks, like a clock's face
        let ang = atan2(xz.y - t.y, xz.x - t.x) * 1.9098593;
        let tick = 0.45 + 0.55 * (1.0 - smoothstep(0.08, 0.16, abs(fract(ang) - 0.5)));
        col += hue * (1.0 - smoothstep(0.0, 0.006 + 1.2 * px / t.z, abs(d - 1.0))) * tick * 1.1;
      }
    }
  }

  // ---- the air in between
  ${lantern?'':'col += sunLamp(v.world,n,c,true);'}
  col = airBetween(col, v.world, view, dist);
  // the mark of the chosen power
  let mark = groundMark(xz, px);
  col = mix(col, mark.rgb, mark.a);
  // (dithered against banding: the picture holds some six bits a channel, and haze, mist and dark water showed them as
  // contours; picDitherHdr in common.js)
  return vec4f(col * picDitherHdr(v.pos.xy), 1.0);
}
`;
}
export const TERRAIN_PAINTED = terrainPainted(true);
