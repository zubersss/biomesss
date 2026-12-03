import { FRAME, SKY } from './common.js';
// The clouds: a layer of them over the whole world, from a map of the weather and small noise pictures (the way
// Horizon and Nubis do it), and the simulation's air box worked into it (vapour the land and the powers send up,
// smoke, the cloud a lift or a storm makes). Marched along each line of sight at a quarter of the picture's size,
// then settled over frames into a history at half its size (each frame's march takes one of the four half-size
// pixels under each of its own, and starts at a different point along the ray, so the grain of a few steps
// averages away). The weather map lays weather systems kilometres across over the world: fair heaps, broken
// cloud, overcast decks, towers; over them thin altocumulus and cirrus (highLayers). Everything drawn afterwards reads the result from the frame's bind group
// (see cloudsOver in common.js), and so does the sky.
//
// The frame's sky slots (F.sky, written by the engine):
//   0  the part of the cloud picture in use: scale x, y; largest uv x, y
//   1  the clouds' shadow map (layer 2 of the picture): its corner x, z (world m); uv per metre x, z
//   2  how far the clouds have drifted (world m, x, z); how much of the sky they cover 0..1; what kind 0 flat ..
//      0.5 heaped .. 1 towers
//   3  the base of the heaped clouds (m); how thick they grow (m); how dense (extinction per metre at full);
//      steps along each ray
//   4  the storm the lightning power builds: x, z (window m), radius (m), how far it has grown 0..1
//   5  how far each whirl has turned the clouds over it (radians)
//   6  how far each driven wind has pushed the clouds (m, along its way)
//   7  how far behind the wind the clouds over each bubble of bent time have fallen (m)
export const CLOUD_SAMPLE = /* wgsl */`
const BOX_TOP = 1920.0;
fn boxUVW(p : vec3f) -> vec3f { let bs = 2.0 * F.map.x; return vec3f((p.x + 0.5 * F.map.x) / bs, (p.z + 0.5 * F.map.x) / bs, p.y / BOX_TOP); }
`;

// The density of the clouds at a point (window metres). The including shader binds tC (the air box), tShape,
// tDetail (3D noise), tWeather (2D), sLin (clamping) and sRep (repeating, with mips).
export const CLOUD_FIELD = /* wgsl */`
${CLOUD_SAMPLE}
const WTILE = 32768.0;      // the weather map spans this (m); the drift wraps round at it
const STILE = 4096.0;       // the shape noise
const DTILE = 640.0;        // the detail noise
fn rot2(v : vec2f, a : f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(c * v.x - s * v.y, s * v.x + c * v.y); }
fn remap01(x : f32, a : f32, b : f32) -> f32 { return clamp((x - a) / max(b - a, 1e-4), 0.0, 1.0); }
// The highest any cloud may reach now (a storm's tower far higher than the rest).
fn cloudTopMax() -> f32 { return F.sky[3].x + 140.0 + max(max(F.sky[3].y, 2600.0 * smoothstep(0.15, 0.6, F.sky[2].w)), 600.0 + 3800.0 * F.sky[4].w) + 60.0; }
fn cloudFloor() -> f32 { return F.sky[3].x - 280.0 - max(450.0 * F.sky[4].w, 260.0 * F.hole.w); }

// Where the clouds seen at a spot have come from: the powers turn, draw in, push and hold back the clouds over them.
fn cloudMove(q0 : vec2f) -> vec2f {
  var q = q0;
  // whirls (the wind power held still): the clouds over them turn, and are drawn in toward the middle
  for (var i = 0; i < 4; i++) {
    let w = F.whirls[i];
    let k = clamp((w.w * w.z - 400.0) / 2500.0, 0.0, 1.0);      // (not a dust devil: too small to reach the clouds)
    if (k < 0.01) { continue; }
    let R = max(w.z * 2.5, 900.0);
    let r = q - w.xy; let d = length(r);
    if (d >= R) { continue; }
    let f = 1.0 - d / R; let f2 = f * f * (3.0 - 2.0 * f);
    q = w.xy + rot2(r, -F.sky[5][i] * f2 * k) * (1.0 + 0.45 * k * f2);
  }
  // the black hole: a spiral of cloud wound into it, tighter the longer it lives
  if (F.hole.w > 0.0) {
    let R = 2400.0; let r = q - F.hole.xz; let d = length(r);
    if (d < R) {
      let f = 1.0 - d / R; let f2 = f * f * (3.0 - 2.0 * f); let k = F.hole.w * smoothstep(0.0, 0.2, F.hole2.z);
      q = F.hole.xz + rot2(r, -(2.0 + F.hole2.z * 9.0) * f2 * k) * (1.0 + 1.3 * k * f2);
    }
  }
  // driven winds push the clouds along
  for (var i = 0; i < 4; i++) {
    let s = F.streams[i * 2]; let push = F.sky[6][i];
    if (s.w <= 0.0 || push == 0.0) { continue; }
    let f = 1.0 - smoothstep(0.4, 1.0, distance(q, s.xy) / max(s.z * 1.5, 600.0));
    q -= F.streams[i * 2 + 1].xy * push * f * min(s.w / 6.0, 1.0);
  }
  // over bent time the clouds fall behind the wind (or run ahead, or back)
  if (F.fx.w > 0.0) {
    for (var i = 0; i < 4; i++) {
      let t = F.times[i]; let lag = F.sky[7][i];
      if (t.w <= 0.0 || lag == 0.0) { continue; }
      let f = 1.0 - smoothstep(0.35, 1.0, distance(q, t.xy) / max(t.z * 6.0, 320.0));
      q += F.wind.xy * lag * f;
    }
  }
  return q;
}

// The storm the lightning power builds: a tower over its area that rises as it grows and spreads out at the top
// into an anvil carried down wind; its base comes down low over the storm's middle, and the sky round it clouds over.
struct Storm { cov : f32, base : f32, top : f32, anvil : f32, near : f32 }
fn stormAt(p : vec2f) -> Storm {
  var o = Storm(0.0, 0.0, 1.0, 0.0, 0.0);
  let S = F.sky[4].w;
  if (S <= 0.002) { return o; }
  let R = F.sky[4].z;
  let rel = p - F.sky[4].xy;
  let d = length(rel) / R;
  o.cov = S * (1.0 - smoothstep(0.25, 0.7, d));
  o.near = S * (1.0 - smoothstep(0.6, 1.6, d));
  o.base = F.sky[3].x - 450.0 * S * (1.0 - smoothstep(0.0, 0.8, d));
  o.top = F.sky[3].x + 600.0 + 3800.0 * S;
  let ad = length(rel - F.wind.xy * R * 0.6) / (R * 1.5);
  o.anvil = smoothstep(0.45, 0.85, S) * (1.0 - smoothstep(0.45, 1.0, ad));
  return o;
}

// The weather over a spot (world metres, after the drift): how much of the sky the clouds there cover, what kind
// they are, how much of it is an overcast deck, and the cells (one cloud each, roughly). The slow channel (b) lays
// weather systems some kilometres across over the world: fair, broken, overcast; within them the place's own
// cover (F.sky[2].z) decides how much stands. Decks lie where it is cloudiest and the air is not building towers.
struct Wx { cov : f32, kind : f32, deck : f32, field : f32, reg : f32 }
fn weatherAt(wm : vec4f, C0 : f32) -> Wx {
  var o : Wx;
  o.reg = wm.b;
  let C = clamp(C0 + (wm.b - 0.5) * 1.15, 0.0, 1.0);
  o.kind = clamp(F.sky[2].w + (wm.g - 0.5) * 0.8, 0.0, 1.0);
  o.deck = smoothstep(0.58, 0.88, C) * (1.0 - smoothstep(0.55, 0.85, o.kind));
  o.field = wm.r * 0.9 + (wm.a - 0.5) * 0.3;
  // (a cell's cover rises from its rim to its middle, so that the noise carves it into a heap, not a block)
  // (heaped clouds stay apart however cloudy it is: where it is cloudier still, decks take over)
  let Cc = min(C, 0.66);
  var cov = smoothstep(0.95 - Cc, 1.22 - Cc, o.field);
  cov = mix(cov, 0.80 + 0.20 * smoothstep(0.2, 0.7, o.field), o.deck);
  o.cov = cov;
  return o;
}

// x: how dense (0..1, times F.sky[3].z per metre), y: how high in its cloud 0..1, z: how much of it is the storm,
// w: the shape noise there (for the box's own cloud). detail: how much the fine noise erodes it (0 far away).
fn cloudAt(p : vec3f, lod : f32, detail : f32) -> vec4f {
  var o = vec4f(0.0);
  let lo = cloudFloor(); let hi = cloudTopMax();
  if (p.y < lo || p.y > hi) { return o; }
  let q = cloudMove(p.xz);
  let wp = q + F.world.xy - F.sky[2].xy;
  // the weather: where clouds stand, and what kind
  let wm = textureSampleLevel(tWeather, sRep, wp / WTILE, lod * 0.5);
  let st = stormAt(p.xz);
  // (the black hole gathers cloud round itself and drags it down toward it as it winds it in)
  var hk = 0.0;
  if (F.hole.w > 0.0) {
    let f = clamp(1.0 - distance(p.xz, F.hole.xz) / 2400.0, 0.0, 1.0);
    hk = F.hole.w * smoothstep(0.0, 0.2, F.hole2.z) * f * f * (3.0 - 2.0 * f);
  }
  let C0 = mix(mix(F.sky[2].z, 0.92, st.near), 0.85, hk * 0.7);
  let w = weatherAt(wm, C0);
  let cov = w.cov; let kind = w.kind; let deck = w.deck;
  // heights: one flat base over a region (lower where it is cloudier), heaped clouds domed (taller where denser),
  // towers where the air builds them; a deck a few hundred metres thick, its top lumpy
  let towers = smoothstep(0.55, 1.0, kind);
  // (fair-weather heaps a few hundred metres deep, a flyer can go over them; where the air builds, taller)
  let thickC = mix(F.sky[3].y * (0.25 + 0.75 * cov * cov) * mix(0.4, 1.0, smoothstep(0.3, 0.7, kind)), 2600.0 * (0.35 + 0.65 * cov), towers);
  let thickD = 230.0 + 220.0 * smoothstep(0.3, 0.9, w.field);
  let thick = mix(thickC, thickD, deck);
  let base = F.sky[3].x - (w.reg - 0.5) * 260.0 + (wm.a - 0.5) * 50.0 - 120.0 * deck - 260.0 * hk;
  let top = base + thick;
  let inW = p.y > base && p.y < top && cov > 0.0;
  let inS = st.cov + st.anvil > 0.0 && p.y > st.base && p.y < st.top;
  if (!inW && !inS) { return o; }
  // the shape: billows, leaning down wind with height (the wind is stronger up there), changing slowly
  let hw = (p.y - F.sky[3].x) / 1000.0;
  let sp = vec3f(wp.x + F.wind.x * hw * 180.0, p.y + F.cam.w * 0.4, wp.y + F.wind.y * hw * 180.0) / STILE;
  let s = textureSampleLevel(tShape, sRep, sp, lod);
  let fbm = s.g * 0.625 + s.b * 0.25 + s.a * 0.125;
  let shape = remap01(s.r, (1.0 - fbm) * 0.35, 1.0);
  var d = 0.0; var h = 0.0;
  if (inW) {
    h = (p.y - base) / max(top - base, 1.0);
    // a flat base (the cloud starts within a few metres of it) and a round top: higher up it takes more of the
    // billows to make cloud, so a heap narrows into a dome and a tower into cauliflower turrets
    // (a deck's top is lumpy: rolls and turrets a few hundred metres across, from the finer cells of the shape)
    let topH = mix(1.0, 0.35 + 0.65 * smoothstep(0.15, 0.75, fbm), deck);
    let prof = smoothstep(0.0, mix(0.035, 0.12, deck), h) * (1.0 - smoothstep(mix(0.80, 0.45, deck) * topH, topH, h));
    let narrow = h * h * mix(0.55, 0.25, deck);
    d = remap01(shape * prof, 1.0 - cov + narrow, 1.0) * min(cov * 1.6, 1.0);
    // denser in the middle of a heap than at its rim, and the deck dense through
    d = min(d * mix(1.6, 2.2, deck), 1.0);
  }
  if (inS) {
    let hs = (p.y - st.base) / max(st.top - st.base, 1.0);
    let prof = smoothstep(0.0, 0.05, hs) * (1.0 - smoothstep(0.86, 1.0, hs));
    let ds = remap01(shape * prof, 1.0 - st.cov, 1.0) * st.cov;
    let an = st.anvil * smoothstep(0.76, 0.84, hs) * (1.0 - smoothstep(0.93, 1.0, hs));
    let da = remap01(shape * (0.6 + 0.4 * an), 1.0 - an, 1.0) * an;
    let dd = max(ds * 1.4, da);
    if (dd > d) { d = dd; h = hs; o.z = 1.0; }
  }
  if (d <= 0.0) { o.w = shape; return o; }
  // the fine noise eats the edges: wisps at the base, cauliflower higher up
  if (detail > 0.01) {
    let dp = vec3f(wp.x, p.y - F.cam.w * 1.5, wp.y) / DTILE;
    let n = textureSampleLevel(tDetail, sRep, dp, lod);
    // (mostly the largest cells: lumps tens of metres across read as cauliflower from afar, the finest as fur)
    let nf = n.r * 0.72 + n.g * 0.22 + n.b * 0.06;
    let m = mix(nf, 1.0 - nf, clamp(h * 4.0, 0.0, 1.0));
    d = remap01(d, m * 0.40 * detail, 1.0);
  }
  return vec4f(d, h, o.z, shape);
}
`;

export const CLOUD_MARCH = /* wgsl */`
${FRAME}
${SKY}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var tShape : texture_3d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
struct RU { prevViewProj : mat4x4f, prevCU : vec4f, shift : vec4f, size : vec4f, shadow : vec4f, sub : vec4f }
@group(2) @binding(0) var<uniform> R : RU;
${CLOUD_FIELD}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);
}
struct MOut { @location(0) light : vec4f, @location(1) depth : vec4f }
// The state of a march: light added, how much shows through, where the cloud starts, its mean distance.
struct Ray { o : vec3f, d : vec3f, C : vec3f, T : f32, d0 : f32, dsum : f32, wsum : f32, air : vec3f, cosT : f32, pix : f32 }
fn hg4(c : f32, g : f32) -> f32 { let g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }   // (x 4 pi: 1 = the same every way)
fn sunPhase(c : f32, k : f32) -> f32 { return mix(hg4(c, -0.15 * k), hg4(c, 0.80 * k), 0.55); }

// One step of the march, of length ds at distance t.
fn marchStep(r : ptr<function, Ray>, t : f32, ds : f32) {
  let p = (*r).o + (*r).d * t;
  let foot = max(ds, t * (*r).pix);
  let lod = log2(max(foot / 64.0, 1.0));
  let detail = 1.0 - smoothstep(2500.0, 9000.0, t);
  var cl = cloudAt(p, lod, detail);
  let sig0 = F.sky[3].z;
  // (thinned round the eye: flying through a cloud is a mist that the figure can still be seen in)
  var sigC = cl.x * sig0 * (0.18 + 0.82 * smoothstep(10.0, 90.0, t));
  var sigS = 0.0;               // smoke
  var sigR = 0.0;               // rain
  var boxLight = 1.0;
  // the air box: the cloud and smoke of the simulation, given the clouds' own shapes
  let uvw = boxUVW(p);
  if (all(uvw > vec3f(0.0)) && all(uvw < vec3f(1.0))) {
    let c = textureSampleLevel(tC, sLin, uvw, 0.0);
    if (c.y + c.z > 0.004) {
      var shape = cl.w;
      if (shape == 0.0) {
        let q = cloudMove(p.xz); let wp = q + F.world.xy - F.sky[2].xy;
        let s = textureSampleLevel(tShape, sRep, vec3f(wp.x, p.y + F.cam.w * 0.4, wp.y) / STILE, lod);
        shape = remap01(s.r, (1.0 - (s.g * 0.625 + s.b * 0.25 + s.a * 0.125)) * 0.35, 1.0);
      }
      let bc = clamp(c.y * 1.6 - (1.0 - shape) * 0.35, 0.0, 2.0);
      sigC += bc * 0.018;
      sigS = c.z * (0.3 + 0.9 * shape) * 0.006;
      boxLight = c.a;
      if (cl.x <= 0.0) { cl.y = 0.5; }
    }
  }
  // rain falling from the storm: grey curtains in streaks, under its base
  let st = stormAt(p.xz);
  if (st.cov > 0.05 && p.y < st.base + 50.0) {
    let rp = vec3f(p.x + F.world.x, p.y * 0.04 + F.cam.w * 3.0, p.z + F.world.y) / vec3f(90.0, 3.0, 90.0);
    let n = textureSampleLevel(tDetail, sRep, rp, 0.0);
    sigR = smoothstep(0.35, 0.95, st.cov) * (0.25 + 0.75 * smoothstep(0.35, 0.7, n.r)) * 0.0011 * (0.5 + 0.5 * smoothstep(st.base + 50.0, st.base - 300.0, p.y));
  }
  let sig = sigC + sigS + sigR;
  if (sig < 1e-6) { return; }
  // sunlight reaching this point: a few steps toward the sun through the clouds (and the box's own shadow)
  var od = 0.0;
  if (sigC > 0.0) {
    let sd = F.sunDir.xyz;
    let steps = select(2, 3, F.sky[3].w > 16.0);
    var dl = 45.0; var tl = 0.0;
    for (var k = 0; k < steps; k++) {
      tl += dl;
      let lp = p + sd * (tl - dl * 0.5);
      od += cloudAt(lp, lod + 0.5 + f32(k) * 0.7, 0.0).x * dl;
      dl *= 3.6;
    }
    od *= sig0;
  }
  let cosT = (*r).cosT;
  let sunL = F.sunColor.rgb * F.sunColor.a * boxLight;
  // light scattered many times inside cloud: weaker and less sharply forward each time, but it gets deeper in
  var sunS = 0.0; var a = 1.0; var b = 1.0; var g = 1.0;
  // (the later ones kept weak, so that the sides of the billows away from the sun stay shaded)
  for (var k = 0; k < 3; k++) { sunS += a * exp(-od * b) * sunPhase(cosT, g); a *= 0.4; b *= 0.45; g *= 0.6; }
  // and what diffuses through the whole of a thick cloud: the grey, not black, of a deck seen from under it
  sunS += 0.26 * exp(-od * 0.025) * (0.55 + 0.45 * clamp(cl.y, 0.0, 1.0));
  // a cloud's edges toward the eye catch less of the light than its insides ("powder"), unless looking at the sun
  let powder = 1.0 - exp(-sigC * 260.0);
  sunS *= mix(1.0, 0.35 + 0.65 * powder, 0.75 * (0.5 - 0.5 * cosT));
  // light from the sky: blue from above at the tops, darker under the base; much darker in the storm
  let hgt = clamp(cl.y, 0.0, 1.0);
  let ambTop = F.skyTop.rgb * 0.75 + F.skyMid.rgb * 0.5;
  // (under the base the sky's blue is mostly hidden: a grey from the cloud above and the land below)
  let ambG = dot(ambTop, vec3f(0.30, 0.59, 0.11));
  let ambLow = mix(ambTop, vec3f(ambG), 0.7) * 0.42 + F.fog.rgb * 0.05;
  let amb = mix(ambLow, ambTop * 0.62, sqrt(hgt)) * (1.0 - 0.6 * cl.z) * (0.62 + 0.38 * exp(-sigC * 40.0));
  var Lc = (sunL * sunS * mix(1.0, 0.45, cl.z) + amb) * 0.95;
  // lightning lights the cloud from inside: each bolt a column of light from where it struck up into the cloud
  for (var i = 0; i < 4; i++) {
    let bo = F.bolts[i];
    if (bo.w <= 0.0 || bo.w >= 1.0) { continue; }
    let flick = (1.0 - bo.w) * (0.55 + 0.45 * step(0.5, fract(bo.w * 6.0 + 0.2)));
    let dxz = distance(p.xz, bo.xz);
    Lc += vec3f(0.75, 0.80, 1.0) * 9.0 * flick * exp(-dxz / 220.0) * smoothstep(bo.y, bo.y + 300.0, p.y) * exp(-max(p.y - bo.y - 900.0, 0.0) / 500.0);
  }
  Lc += vec3f(0.7, 0.75, 1.0) * 2.0 * F.fx.x * cl.z;
  let Ls = (sunL * 0.35 * (0.3 + 0.7 * hg4(cosT, 0.5)) + amb * 0.5) * vec3f(0.46, 0.42, 0.38);     // smoke: dark, brownish
  let Lr = amb * 0.75 + sunL * 0.04;
  let Lin = (Lc * sigC + Ls * sigS + Lr * sigR) / sig;
  let Ts = exp(-sig * ds);
  // the air between the eye and this point (and, far off, the whole depth of the air: clouds tens of kilometres
  // away fade into the sky at the horizon)
  let amt = max(airAmt(p.y, t), 1.0 - exp(-pow(t / 50000.0, 1.5)));
  let dA = (*r).T * (1.0 - Ts);
  (*r).C += dA * mix(Lin, (*r).air, amt);
  if ((*r).d0 < 0.0 && 1.0 - (*r).T * Ts > 0.03) { (*r).d0 = t; }
  (*r).dsum += t * dA; (*r).wsum += dA;
  (*r).T *= Ts;
}

// The high layers, thin sheets far over the heaped clouds, laid behind everything else (two reads each, once per
// ray): altocumulus in flocks some 3 km over the heaped clouds' base, cirrus in streaks along the wind at 7 km.
// Both are thicker in the cloudier weather systems and drift faster than the clouds below.
fn highLayers(r : ptr<function, Ray>) {
  let ro = (*r).o; let rd = (*r).d;
  if (rd.y <= 0.004) { return; }
  let sunL = F.sunColor.rgb * F.sunColor.a;
  let ambTop = F.skyTop.rgb * 0.75 + F.skyMid.rgb * 0.5;
  let wd = normalize(F.wind.xy + vec2f(1e-4, 0.0));
  for (var k = 0; k < 2; k++) {
    let H = F.sky[3].x + select(3200.0, 6800.0, k == 1);
    if (ro.y >= H) { continue; }
    let t = (H - ro.y) / rd.y;
    if (t > 70000.0) { continue; }
    let wp = ro.xz + rd.xz * t + F.world.xy - F.sky[2].xy * (1.6 + 0.8 * f32(k));
    let lod = log2(max(t * (*r).pix / 48.0, 1.0));
    let wm = textureSampleLevel(tWeather, sRep, wp / (WTILE * 1.3) + vec2f(0.37, 0.61) * f32(k + 1), 1.0 + lod * 0.5);
    var a = 0.0;
    if (k == 0) {
      let cov = clamp(F.sky[2].z * 0.6 + (wm.b - 0.5) * 1.3 + (wm.g - 0.5) * 0.5 - 0.12, 0.0, 1.0);
      let s = textureSampleLevel(tShape, sRep, vec3f(wp.x / 2600.0, 0.5, wp.y / 2600.0), lod);
      a = remap01(s.r * (0.55 + 0.45 * s.b), 1.0 - cov * 0.8, 1.0) * 0.9;
    } else {
      let cov = clamp((wm.g - 0.38) * 1.6 + F.sky[2].z * 0.25, 0.0, 1.0);
      let along = dot(wp, wd); let across = dot(wp, vec2f(-wd.y, wd.x));
      let n = textureSampleLevel(tDetail, sRep, vec3f(along / 16000.0, across / 1500.0, 0.3), lod);
      a = smoothstep(1.0 - cov, 1.05, n.a * 0.65 + n.r * 0.35) * 0.5;
    }
    // (seen edge on near the horizon a thin sheet is all haze)
    a *= smoothstep(0.004, 0.05, rd.y);
    if (a < 0.002) { continue; }
    let L = sunL * (0.30 + 0.55 * hg4((*r).cosT, 0.40)) * select(0.75, 0.6, k == 1) + ambTop * 0.9;
    let amt = max(airAmt(H, t), 1.0 - exp(-pow(t / 50000.0, 1.5)));
    let dA = (*r).T * a;
    (*r).C += dA * mix(L, (*r).air, amt);
    if ((*r).d0 < 0.0) { (*r).d0 = t; }
    (*r).dsum += t * dA; (*r).wsum += dA;
    (*r).T *= 1.0 - a;
  }
}

const MAXD = 46000.0;
@fragment fn fs(v : SOut) -> MOut {
  // the half-size pixel this one stands for this frame (one of the four it covers: R.sub.xy)
  let hp = floor(v.pos.xy) * 2.0 + R.sub.xy + 0.5;
  let ndc = vec2f(hp.x / R.sub.z * 2.0 - 1.0, 1.0 - hp.y / R.sub.w * 2.0);
  let a = F.invViewProj * vec4f(ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(ndc, 0.25, 1.0);
  let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  var r : Ray;
  r.o = F.cam.xyz; r.d = rd; r.C = vec3f(0.0); r.T = 1.0; r.d0 = -1.0; r.dsum = 0.0; r.wsum = 0.0;
  r.air = airColor(-rd); r.cosT = dot(rd, F.sunDir.xyz); r.pix = F.misc.w * 4.0;
  // a different start along the ray every frame and every pixel (interleaved gradient noise, turned by the golden ratio)
  // (on the march's own pixels: the noise is made for neighbours one apart, and on every other pixel it is a ramp;
  // shifted for each of the four half-size pixels, so that the four side by side do not share its pattern)
  let jp = floor(v.pos.xy) + R.sub.xy * vec2f(37.0, 17.0);
  let jit = fract(52.9829189 * fract(dot(jp, vec2f(0.06711056, 0.00583715))) + F.misc.x * 0.61803399);
  let ro = r.o;
  // the cloud layer: the stretch of the ray between its lowest base and its highest top
  let lo = cloudFloor(); let hi = cloudTopMax();
  var s0 = 0.0; var s1 = -1.0;
  if (abs(rd.y) > 1e-5) {
    let ta = (lo - ro.y) / rd.y; let tb = (hi - ro.y) / rd.y;
    s0 = max(min(ta, tb), 0.0); s1 = min(max(ta, tb), MAXD);
  } else if (ro.y > lo && ro.y < hi) { s0 = 0.0; s1 = MAXD; }
  // below the cloud layer, the box: smoke, steam, the rain of a storm (near: within 9 km)
  var b0 = 0.0; var b1 = -1.0;
  {
    let bo = -0.5 * F.map.x; let bs = 2.0 * F.map.x;
    let inv = 1.0 / (rd + vec3f(1e-6));
    let ta = (vec3f(bo, max(F.map.w, 0.0), bo) - ro) * inv; let tb = (vec3f(bo + bs, lo, bo + bs) - ro) * inv;
    let tn = min(ta, tb); let tf = max(ta, tb);
    b0 = max(max(max(tn.x, tn.y), tn.z), 0.0); b1 = min(min(min(tf.x, tf.y), tf.z), 9000.0);
  }
  let N = i32(F.sky[3].w);
  let boxFirst = b0 < s0;
  for (var seg = 0; seg < 2; seg++) {
    let isBox = (seg == 0) == boxFirst;
    let t0 = select(s0, b0, isBox); let t1 = select(s1, b1, isBox);
    if (t1 <= t0 || r.T < 0.01) { continue; }
    let n = select(N, 7, isBox);
    let len = t1 - t0;
    // long stretches (toward the horizon) are stepped finely near and coarsely far; middling ones a little so, so
    // that a cloud close to the eye is not met in a few coarse steps (whose grain then shows)
    let curve = select(select(1.0, 1.45, len > 1200.0), 1.8, len > 6000.0);
    var prev = t0;
    for (var i = 0; i < n; i++) {
      let x1 = pow((f32(i) + 1.0) / f32(n), curve);
      let tn = t0 + len * x1;
      let ds = tn - prev;
      marchStep(&r, prev + ds * jit, ds);
      prev = tn;
      if (r.T < 0.01) { break; }
    }
  }
  if (r.T > 0.01) { highLayers(&r); }
  let A = 1.0 - r.T;
  var o : MOut;
  o.light = vec4f(r.C, r.T);
  let dm = select(30000.0, r.dsum / max(r.wsum, 1e-6), r.wsum > 1e-5);
  let d0 = select(dm, r.d0, r.d0 >= 0.0);
  o.depth = vec4f(d0 * A * 0.001, dm * A * 0.001, 0.0, 0.0);
  return o;
}
`;

// Settles each frame's march into the history, at half the size of the main picture: what was there, moved to where
// it is seen now (by the camera's last matrix and the window's last place in the world), held within what the new
// march finds around the pixel, and blended with it. Each frame's march stands for one of the four half-size
// pixels in each of its own: that one takes the new march; the other three keep their history, drawn slowly toward
// the march read smoothly between its pixels (and take that alone where there is no history). Also: the clouds'
// shadow on the land, made fresh each frame in layer 2.
export const CLOUD_RESOLVE = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tMarch : texture_2d_array<f32>;
struct RU { prevViewProj : mat4x4f, prevCU : vec4f, shift : vec4f, size : vec4f, shadow : vec4f, sub : vec4f }
// shift: the window's move since the last frame (x, z, m), how much of the new march to take, 1 if there is a history
// size: the history's size (w, h), the march's (w, h); shadow: the shadow map's corner (world x, z), metres per texel
// sub: which of the four half-size pixels the march took this frame (x, y), the half-size picture's size (w, h)
@group(1) @binding(1) var<uniform> R : RU;
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);
}
struct ROut { @location(0) light : vec4f, @location(1) depth : vec4f }
@fragment fn fs(v : SOut) -> ROut {
  let hp = vec2i(v.pos.xy);
  let qp = hp / 2;
  let mx = vec2i(R.size.zw) - 1;
  let own = all(hp - qp * 2 == vec2i(R.sub.xy));
  // the march read smoothly at this pixel from its four nearest samples (which stand at 2 q + sub + 0.5 in half-size
  // pixels), and the range they span: the history is held within it (a little widened), so that the bounds change
  // smoothly from pixel to pixel and do not show the march's own squares
  let f = (vec2f(hp) - R.sub.xy) * 0.5;
  let q0 = vec2i(floor(f)); let w = f - floor(f);
  let a00 = textureLoad(tMarch, clamp(q0, vec2i(0), mx), 0, 0);
  let a10 = textureLoad(tMarch, clamp(q0 + vec2i(1, 0), vec2i(0), mx), 0, 0);
  let a01 = textureLoad(tMarch, clamp(q0 + vec2i(0, 1), vec2i(0), mx), 0, 0);
  let a11 = textureLoad(tMarch, clamp(q0 + vec2i(1, 1), vec2i(0), mx), 0, 0);
  let up = mix(mix(a00, a10, w.x), mix(a01, a11, w.x), w.y);
  let msz = vec2f(textureDimensions(tMarch).xy);
  let upD = textureSampleLevel(tMarch, sSkyPic, clamp(f + 0.5, vec2f(0.5), R.size.zw - 0.5) / msz, 1, 0.0);
  let cq = clamp(qp, vec2i(0), mx);
  let cur = select(up, textureLoad(tMarch, cq, 0, 0), own);
  let curD = select(upD, textureLoad(tMarch, cq, 1, 0), own);
  var o : ROut; o.light = cur; o.depth = curD;
  if (R.shift.w < 0.5) { return o; }
  let lo = min(min(a00, a10), min(a01, a11)); let hi = max(max(a00, a10), max(a01, a11));
  let pad = (hi - lo) * 0.35 + 0.004;
  // where this pixel's cloud was seen last frame
  let ndc = vec2f((f32(hp.x) + 0.5) / R.sub.z * 2.0 - 1.0, 1.0 - (f32(hp.y) + 0.5) / R.sub.w * 2.0);
  let a = F.invViewProj * vec4f(ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(ndc, 0.25, 1.0);
  let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  let A = 1.0 - cur.a;
  let dist = select(30000.0, curD.y / A * 1000.0, A > 0.02);
  let pw = F.cam.xyz + rd * dist + vec3f(R.shift.x, 0.0, R.shift.y);
  let clip = R.prevViewProj * vec4f(pw, 1.0);
  if (clip.w <= 0.0) { return o; }
  let pn = clip.xy / clip.w;
  let uv = vec2f(pn.x * 0.5 + 0.5, 0.5 - pn.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return o; }
  let huv = min(uv * R.prevCU.xy, R.prevCU.zw);
  var h = textureSampleLevel(tSkyPic, sSkyPic, huv, 0, 0.0);
  let hd = textureSampleLevel(tSkyPic, sSkyPic, huv, 1, 0.0);
  h = clamp(h, lo - pad, hi + pad);
  // (moving fast across the picture, the history counts for less)
  let moved = length((uv - (ndc * vec2f(0.5, -0.5) + 0.5)) * R.sub.zw);
  let k = clamp(select(0.03, R.shift.z, own) + moved * 0.02, 0.0, 1.0);
  o.light = mix(h, cur, k);
  o.depth = mix(hd, curD, k);
  return o;
}
`;

// The clouds' shadow on the land: for each texel, the sunlight left after passing up through the clouds from the
// layer's base (the land under a spot is shadowed by the cloud its own ray to the sun meets; see cloudShade).
export const CLOUD_SHADOW = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var tShape : texture_3d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
@group(2) @binding(0) var tMarch : texture_2d_array<f32>;
struct RU { prevViewProj : mat4x4f, prevCU : vec4f, shift : vec4f, size : vec4f, shadow : vec4f, sub : vec4f }
@group(2) @binding(1) var<uniform> R : RU;
${CLOUD_FIELD}
struct SOut { @builtin(position) pos : vec4f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0));
}
struct ShOut { @location(2) shade : vec4f }
@fragment fn fs(v : SOut) -> ShOut {
  let xz = R.shadow.xy + v.pos.xy * R.shadow.z - F.world.xy;
  let sd = F.sunDir.xyz;
  let lo = cloudFloor(); let hi = cloudTopMax();
  let len = min((hi - lo) / max(sd.y, 0.12), 7000.0);
  var od = 0.0;
  let n = 8;
  for (var i = 0; i < n; i++) {
    let t = (f32(i) + 0.5) / f32(n) * len;
    od += cloudAt(vec3f(xz.x, lo + 1.0, xz.y) + sd * t, 1.0, 0.0).x;
  }
  // (strong: a heaped cloud's shadow is dark enough to read from high up; its edge soft, the map's texels 90 m)
  let T = exp(-od * len / f32(n) * F.sky[3].z * 1.1);
  var o : ShOut; o.shade = vec4f(T, T, T, 1.0);
  return o;
}
`;
