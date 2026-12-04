import { FRAME, SKY, CLOUD_DIP, CLOUD_STORM_DIP, CLOUD_HOLE_DIP } from './common.js';
import { VOL_COMMON } from './cloudbody.js';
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
// The clouds' own uniforms (the history's, shared by the march, the history and the shadow):
// prevViewProj, prevCU: last frame's camera and the part of its history in use; shift: the window's move since the
// last frame (x, z, m), how much of the new march to take, 1 if there is a history; size: the history's size (w, h),
// the march's (w, h); shadow: the shadow map's corner (world x, z), metres per texel; sub: which of the four
// half-size pixels the march took this frame (x, y), the half-size picture's size (w, h); slab: the cloud layer's
// lowest floor and highest top (m), 1 if any power moves the clouds (cloudMove), 1 if any bolt is in flight;
// drA, drB, drC: how far the clouds have drifted, reduced in turn by the tile of each noise that reads it (so that
// none jumps when the drift is wrapped): the fine noise (x, z); the altocumulus' weather (x, z) | its shape (x, z);
// the cirrus' weather (x, z) | the cirrus along and across the wind; picture pixels per half-size pixel (1, more
// where the clouds' picture is capped: RES_STEPS[2]), 1 while the powers' marks on the clouds hold anything (see
// CLOUD_EDIT: the engine then draws with the shaders that read them; no shader reads this number); shd: the shadow map's move since last frame (whole texels
// x, z), the first row of this frame's band of it to march afresh, 1 if all of it must be marched afresh
export const SHADOW_N = 256, SHADOW_TEXEL = 90;      // the clouds' shadow map: texels a side, metres a texel
export const EDIT_N = 512, EDIT_TEXEL = 64;          // the powers' marks on the clouds: texels a side, metres a texel
export const EDIT_STAMPS = 12, EDIT_FLOATS = 4 + EDIT_STAMPS * 8;   // (and the uniforms of the pass that paints them)
export const CLOUD_RU = /* wgsl */`
struct RU { prevViewProj : mat4x4f, prevCU : vec4f, shift : vec4f, size : vec4f, shadow : vec4f, sub : vec4f, slab : vec4f, drA : vec4f, drB : vec4f, drC : vec4f, shd : vec4f, vol : vec4f, vol2 : vec4f, band : vec4f, rain : array<vec4f, 4> }
`;
export const CLOUD_RU_FLOATS = 84;
// (vol, vol2, band, rain: the cloud body's, see VOL_MARCH: offV x, z, Y0, extinction per metre | offM x, z, the layer's
// base, the box's middle (window m) | the band the clouds stand in: lowest base, highest top (m), sun's height factor,
// 1 while any rain falls | the storms' rain shafts: x, z (window m), radius (m), how hard 0..1)

export const CLOUD_SAMPLE = /* wgsl */`
const BOX_TOP = 1920.0;
fn boxUVW(p : vec3f) -> vec3f { let bs = 2.0 * F.map.x; return vec3f((p.x + 0.5 * F.map.x) / bs, (p.z + 0.5 * F.map.x) / bs, p.y / BOX_TOP); }
`;

// The density of the clouds at a point (window metres). The including shader binds tC (the air box), tShape,
// tDetail (3D noise), tWeather (2D), sLin (clamping) and sRep (repeating, with mips).
// (marks: with the powers' marks read, see CLOUD_EDIT. Each shader that includes this is built twice while loading:
// without them, the very text the phone has always run, used while the map is empty; and with them, used only while
// it holds anything. So an empty map costs nothing and changes no shader the phone runs then: a change of shape in
// the sand shader alone made it several times slower on the phone's GPU, build 426.)
const cloudField = marks => /* wgsl */`
${CLOUD_SAMPLE}
const WTILE = 32768.0;      // the weather map spans this (m); its drift (F.sky[2].xy) wraps round at it
const STILE = 4096.0;       // the shape noise
const DTILE = 640.0;        // the detail noise
fn rot2(v : vec2f, a : f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(c * v.x - s * v.y, s * v.x + c * v.y); }
fn remap01(x : f32, a : f32, b : f32) -> f32 { return clamp((x - a) / max(b - a, 1e-4), 0.0, 1.0); }
// The highest any cloud may reach now (a storm's tower far higher than the rest), and the lowest base: worked out
// once a frame by the engine (_skyUniforms: base + 140 + max(thick, 2600 x towers, 600 + 3800 x storm) + 60, and
// base - 280 - max(450 x storm, 260 x hole); cloudShadow in common.js has its own copy of the floor).
fn cloudTopMax() -> f32 { return R.slab.y; }
fn cloudFloor() -> f32 { return R.slab.x; }
${marks ? `
// The marks the powers have left on the clouds over a spot (p: window metres): x how much of the cloud is burnt or
// cleared away 0..1, y how much cloud has been gathered 0..1 (see CLOUD_EDIT). Read where the spot is in the world
// less the clouds' drift, so a mark drifts with the clouds (and stands over the power that made it: not moved as
// cloudMove moves the clouds). The map is one tile of the weather map across (it repeats with it), so a mark fades
// out beyond 15 km of the eye, where its copy would otherwise show.
// (The march's first two steps toward the sun, 22 and 126 m from its sample, take the marks the sample read: a mark
// is hundreds of metres across. cloudEdUse is set only round those steps, see marchStep.)
var<private> cloudEdKept : vec2f;
var<private> cloudEdUse : bool = false;
fn cloudEdit(p : vec2f) -> vec2f {
  if (cloudEdUse) { return cloudEdKept; }
  let e = textureSampleLevel(tEdit, sRep, (p + F.world.xy - F.sky[2].xy) / WTILE, 0.0).xy;
  let far = 1.0 - smoothstep(13000.0, 15500.0, distance(p, F.cam.xz));
  cloudEdKept = clamp(e * far, vec2f(0.0), vec2f(1.0));
  return cloudEdKept;
}
` : ''}
// Where the clouds seen at a spot have come from: the powers turn, draw in, push and hold back the clouds over them.
fn cloudMove(q0 : vec2f) -> vec2f {
  var q = q0;
  if (R.slab.z < 0.5) { return q; }         // (no power acts on the clouds: the usual case)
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
  o.base = F.sky[3].x - ${CLOUD_STORM_DIP}.0 * S * (1.0 - smoothstep(0.0, 0.8, d));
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
// soft: how far up and down the sample reaches (m; 0 for the light and shadow samples): a cloud's flat base is
// spread over at least that, so that far off, where one row of the march spans more than its few metres of ramp, the
// base is a gradient over a row or two, not an edge that each row is wholly in or out of (streaks at the horizon).
var<private> cloudWm : vec4f;     // (the weather the last cloudAt read: the nearest light sample reuses it)
fn cloudAt(p : vec3f, lod : f32, detail : f32, soft : f32) -> vec4f {
  if (p.y < cloudFloor() || p.y > cloudTopMax()) { cloudWm = vec4f(-1.0); return vec4f(0.0); }
  let q = cloudMove(p.xz);
  let wp = q + F.world.xy - F.sky[2].xy;
  // the weather: where clouds stand, and what kind
  let wm = textureSampleLevel(tWeather, sRep, wp / WTILE, lod * 0.5);
  cloudWm = wm;
  return cloudAtW(p, q, wp, wm, lod, detail, soft);
}
// The same with the weather already read (wm, at wp: world metres after the drift; q: after the powers' moves).
fn cloudAtW(p : vec3f, q : vec2f, wp : vec2f, wm : vec4f, lod : f32, detail : f32, soft : f32) -> vec4f {
  var o = vec4f(0.0);
  ${marks ? 'var' : 'let'} st = stormAt(p.xz);
  // (the black hole gathers cloud round itself and drags it down toward it as it winds it in)
  var hk = 0.0;
  if (F.hole.w > 0.0) {
    let f = clamp(1.0 - distance(p.xz, F.hole.xz) / 2400.0, 0.0, 1.0);
    hk = F.hole.w * smoothstep(0.0, 0.2, F.hole2.z) * f * f * (3.0 - 2.0 * f);
  }
  let C0 = mix(mix(F.sky[2].z, 0.92, st.near), 0.85, hk * 0.7);
  let w = weatherAt(wm, C0);
${marks ? `  // (the powers' marks: gathered cloud fills in the clear sky, and what is burnt or cleared away goes, the storm's
  // too; they change how much cloud stands and how deep it grows, never where its base is)
  let ed = cloudEdit(p.xz);
  let cov = (w.cov + ed.y * (1.0 - w.cov)) * (1.0 - ed.x); let kind = w.kind;
  st.cov *= 1.0 - ed.x; st.anvil *= 1.0 - ed.x;
  // (gathered cloud is rising air: it heaps up, and a deck's flat top breaks into heaps; the base stays the deck's:
  // deckB)
  let deckB = w.deck; let deck = w.deck * (1.0 - 0.85 * ed.y);` : `  let cov = w.cov; let kind = w.kind; let deck = w.deck;`}
  // heights: one flat base over a region (lower where it is cloudier), heaped clouds domed (taller where denser),
  // towers where the air builds them; a deck a few hundred metres thick, its top lumpy
  let towers = smoothstep(0.55, 1.0, kind);
  // (fair-weather heaps a few hundred metres deep, a flyer can go over them; where the air builds, taller)
  ${marks ? 'var' : 'let'} thickC = mix(F.sky[3].y * (0.25 + 0.75 * cov * cov) * mix(0.4, 1.0, smoothstep(0.3, 0.7, kind)), 2600.0 * (0.35 + 0.65 * cov), towers);${marks ? `
  thickC = mix(thickC, max(thickC, 1500.0 * (0.4 + 0.6 * cov)), ed.y);` : ''}
  let thickD = 230.0 + 220.0 * smoothstep(0.3, 0.9, w.field);
${marks ? `  let base = F.sky[3].x - (w.reg - 0.5) * 160.0 + (wm.a - 0.5) * 50.0 - 80.0 * deckB - ${CLOUD_HOLE_DIP}.0 * hk;
  // (a heap gathered taller stays within the layer's top, so that it keeps its round top: cloudAt cuts flat at
  // cloudTopMax; elsewhere as it always was)
  let thick0 = mix(thickC, thickD, deck);
  let thick = min(thick0, max(cloudTopMax() - 40.0 - base, mix(thick0, 60.0, ed.y)));   // (the cap grows with the gather: no seam at a mark's rim)` : `  let thick = mix(thickC, thickD, deck);
  let base = F.sky[3].x - (w.reg - 0.5) * 160.0 + (wm.a - 0.5) * 50.0 - 80.0 * deck - ${CLOUD_HOLE_DIP}.0 * hk;      // (at most CLOUD_DIP under it, but at a hole)`}
  let top = base + thick;
  // (the base's ramp, spread over at least the sample's reach up and down, about its own middle: what it takes from
  // above the base it gives below it, so a cloud keeps its mass and its flat look; see soft)
  let r0 = mix(0.035, 0.12, deck); let rw = clamp(soft / max(thick, 1.0), r0, 0.3);
  let r0s = 0.05; let rws = clamp(soft / max(st.top - st.base, 1.0), r0s, 0.3);
  let inW = p.y > base - (rw - r0) * 0.5 * thick && p.y < top && cov > 0.0;
  let inS = st.cov + st.anvil > 0.0 && p.y > st.base - (rws - r0s) * 0.5 * (st.top - st.base) && p.y < st.top;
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
    let prof = smoothstep(0.5 * (r0 - rw), 0.5 * (r0 + rw), h) * (1.0 - smoothstep(mix(0.80, 0.45, deck) * topH, topH, h));
    let narrow = h * h * mix(0.55, 0.25, deck);
    d = remap01(shape * prof, 1.0 - cov + narrow, 1.0) * min(cov * 1.6, 1.0);
    // denser in the middle of a heap than at its rim, and the deck dense through
    d = min(d * mix(1.6, 2.2, deck), 1.0);
  }
  if (inS) {
    let hs = (p.y - st.base) / max(st.top - st.base, 1.0);
    let prof = smoothstep(0.5 * (r0s - rws), 0.5 * (r0s + rws), hs) * (1.0 - smoothstep(0.86, 1.0, hs));
    let ds = remap01(shape * prof, 1.0 - st.cov, 1.0) * st.cov;
    let an = st.anvil * smoothstep(0.76, 0.84, hs) * (1.0 - smoothstep(0.93, 1.0, hs));
    let da = remap01(shape * (0.6 + 0.4 * an), 1.0 - an, 1.0) * an;
    let dd = max(ds * 1.4, da);
    if (dd > d) { d = dd; h = hs; o.z = 1.0; }
  }
  if (d <= 0.0) { o.w = shape; return o; }
  // the fine noise eats the edges: wisps at the base, cauliflower higher up
  if (detail > 0.01) {
    // (its own drift, reduced by its own tile: R.drA.xy)
    let dw = q + F.world.xy - R.drA.xy;
    let dp = vec3f(dw.x, p.y - F.cam.w * 1.5, dw.y) / DTILE;
    let n = textureSampleLevel(tDetail, sRep, dp, lod);
    // (mostly the largest cells: lumps tens of metres across read as cauliflower from afar, the finest as fur)
    let nf = n.r * 0.72 + n.g * 0.22 + n.b * 0.06;
    let m = mix(nf, 1.0 - nf, clamp(h * 4.0, 0.0, 1.0));
    d = remap01(d, m * 0.40 * detail, 1.0);
  }
  return vec4f(d, h, o.z, shape);
}
`;
export const CLOUD_FIELD = cloudField(false);

const MARCH_HELPERS = /* wgsl */`
// The state of a march: light added, how much shows through, where the cloud starts, its mean distance; and what
// stays the same all along the ray (worked out once: the sun's phase for the three orders of scattering and for
// smoke, how much the "powder" darkening counts, the sky's light at the tops and under the base). dyn: how much of
// what it found was lit by lightning (which changes from frame to frame: the history follows it faster).
struct Ray { o : vec3f, d : vec3f, C : vec3f, T : f32, d0 : f32, dsum : f32, wsum : f32, air : vec3f, cosT : f32, pix : f32,
  ph : vec3f, smokePh : f32, powderK : f32, ambTop : vec3f, ambLow : vec3f, dyn : f32 }
fn hg4(c : f32, g : f32) -> f32 { let g2 = g * g; return (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }   // (x 4 pi: 1 = the same every way)
fn sunPhase(c : f32, k : f32) -> f32 { return mix(hg4(c, -0.15 * k), hg4(c, 0.80 * k), 0.55); }
fn lum3(c : vec3f) -> f32 { return dot(c, vec3f(0.30, 0.59, 0.11)); }
`;
const HIGH_LAYERS = /* wgsl */`
// The high layers, thin sheets far over the heaped clouds, laid behind everything else (two reads each, once per
// ray): altocumulus in flocks some 3 km over the heaped clouds' base, cirrus in streaks along the wind at 7 km.
// Both are thicker in the cloudier weather systems and drift faster than the clouds below (each read moved by the
// drift reduced by its own tile, R.drA..drC, so that none jumps when the drift is wrapped).
fn highLayers(r : ptr<function, Ray>) {
  let ro = (*r).o; let rd = (*r).d;
  if (rd.y <= 0.004) { return; }
  let sunL = F.sunColor.rgb * F.sunColor.a;
  let wd = normalize(F.wind.xy + vec2f(1e-4, 0.0));
  for (var k = 0; k < 2; k++) {
    let H = F.sky[3].x + select(3200.0, 6800.0, k == 1);
    if (ro.y >= H) { continue; }
    let t = (H - ro.y) / rd.y;
    if (t > 70000.0) { continue; }
    let P = ro.xz + rd.xz * t + F.world.xy;
    let lod = log2(max(t * (*r).pix / 48.0, 1.0));
    let wm = textureSampleLevel(tWeather, sRep, (P - select(R.drA.zw, R.drB.zw, k == 1)) / (WTILE * 1.3) + vec2f(0.37, 0.61) * f32(k + 1), 1.0 + lod * 0.5);
    var a = 0.0;
    if (k == 0) {
      let cov = clamp(F.sky[2].z * 0.6 + (wm.b - 0.5) * 1.3 + (wm.g - 0.5) * 0.5 - 0.12, 0.0, 1.0);
      let wp = P - R.drB.xy;
      let s = textureSampleLevel(tShape, sRep, vec3f(wp.x / 2600.0, 0.5, wp.y / 2600.0), lod);
      a = remap01(s.r * (0.55 + 0.45 * s.b), 1.0 - cov * 0.8, 1.0) * 0.9;
    } else {
      let cov = clamp((wm.g - 0.38) * 1.6 + F.sky[2].z * 0.25, 0.0, 1.0);
      let along = dot(P, wd) - R.drC.x; let across = dot(P, vec2f(-wd.y, wd.x)) - R.drC.y;
      let n = textureSampleLevel(tDetail, sRep, vec3f(along / 16000.0, across / 1500.0, 0.3), lod);
      a = smoothstep(1.0 - cov, 1.05, n.a * 0.65 + n.r * 0.35) * 0.5;
    }
    // (seen edge on near the horizon a thin sheet is all haze)
    a *= smoothstep(0.004, 0.05, rd.y);
    if (a < 0.002) { continue; }
    let L = sunL * (0.30 + 0.55 * hg4((*r).cosT, 0.40)) * select(0.75, 0.6, k == 1) + (*r).ambTop * 0.9;
    let amt = max(airAmt(H, t), 1.0 - exp(-pow(t / 50000.0, 1.5)));
    let dA = (*r).T * a;
    (*r).C += dA * mix(L, (*r).air, amt);
    if ((*r).d0 < 0.0) { (*r).d0 = t; }
    (*r).dsum += t * dA; (*r).wsum += dA;
    (*r).T *= 1.0 - a;
  }
}

`;

const cloudMarch = marks => /* wgsl */`
${FRAME}
${SKY}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var tShape : texture_3d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
@group(1) @binding(6) var tBlue : texture_2d<f32>;${marks ? `
@group(1) @binding(7) var tEdit : texture_2d<f32>;` : ''}
${CLOUD_RU}
@group(2) @binding(0) var<uniform> R : RU;
${cloudField(marks)}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);
}
struct MOut { @location(0) light : vec4f, @location(1) depth : vec4f }
${MARCH_HELPERS}

// One step of the march, of length ds at distance t.
fn marchStep(r : ptr<function, Ray>, t : f32, ds : f32) {
  let p = (*r).o + (*r).d * t;
  let tp = t * (*r).pix;                  // (one march pixel across, at this distance, m)
  let foot = max(ds, tp);
  let lod = log2(max(foot / 64.0, 1.0));
  // (the fine noise: none far off, and none behind the front 70 % of a cloud, which hides it)
  let detail = (1.0 - smoothstep(2500.0, 9000.0, t)) * step(0.3, (*r).T);
  // (how far up and down this sample reaches: a row across, and as far as the ray climbs along the step)
  let soft = tp + ds * abs((*r).d.y);
  var cl = cloudAt(p, lod, detail, soft);
  let wm0 = cloudWm;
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
  ${marks ? 'var' : 'let'} st = stormAt(p.xz);${marks ? `
  if (st.cov > 0.05 && p.y < st.base + 50.0) { st.cov *= 1.0 - cloudEdit(p.xz).x; }      // (no rain under a hole burnt in the storm)` : ''}
  if (st.cov > 0.05 && p.y < st.base + 50.0) {
    let rp = vec3f(p.x + F.world.x, p.y * 0.04 + F.cam.w * 3.0, p.z + F.world.y) / vec3f(90.0, 3.0, 90.0);
    // (read at the mip of the step's footprint across the picture: the noise's texels are about 2.8 m; read finer
    // than a row it sparkles from frame to frame)
    let n = textureSampleLevel(tDetail, sRep, rp, log2(max(tp, 2.8) / 2.8));
    sigR = smoothstep(0.35, 0.95, st.cov) * (0.25 + 0.75 * smoothstep(0.35, 0.7, n.r)) * 0.0011 * (0.5 + 0.5 * smoothstep(st.base + 50.0, st.base - 300.0, p.y));
  }
  let sig = sigC + sigS + sigR;
  if (sig < 1e-6) { return; }
  // sunlight reaching this point: a few steps toward the sun through the clouds (and the box's own shadow)
  // (the first, 22 m toward the sun, reads the weather the sample itself read; the light is smooth, so they read the
  // noise a mip coarser than the sample)
  var od = 0.0;
  if (sigC > 0.0) {
    let sd = F.sunDir.xyz;
    let steps = select(2, 3, F.sky[3].w > 16.0);
    var dl = 45.0; var tl = 0.0;
    for (var k = 0; k < steps; k++) {${marks ? `
      cloudEdUse = k < 2 && cl.x > 0.0;` : ''}
      tl += dl;
      let lp = p + sd * (tl - dl * 0.5);
      let ll = lod + 1.0 + f32(k) * 0.7;
      if (k == 0 && wm0.x >= 0.0) {
        if (lp.y >= cloudFloor() && lp.y <= cloudTopMax()) {
          let lq = cloudMove(lp.xz);
          od += cloudAtW(lp, lq, lq + F.world.xy - F.sky[2].xy, wm0, ll, 0.0, 0.0).x * dl;
        }
      } else {
        od += cloudAt(lp, ll, 0.0, 0.0).x * dl;
      }
      dl *= 3.6;
    }${marks ? `
    cloudEdUse = false;` : ''}
    od *= sig0;
  }
  let sunL = F.sunColor.rgb * F.sunColor.a * boxLight;
  // light scattered many times inside cloud: weaker and less sharply forward each time, but it gets deeper in
  // (the later ones kept weak, so that the sides of the billows away from the sun stay shaded)
  var sunS = exp(-od) * (*r).ph.x + 0.4 * exp(-od * 0.45) * (*r).ph.y + 0.16 * exp(-od * 0.2025) * (*r).ph.z;
  // and what diffuses through the whole of a thick cloud: the grey, not black, of a deck seen from under it
  sunS += 0.26 * exp(-od * 0.025) * (0.55 + 0.45 * clamp(cl.y, 0.0, 1.0));
  // a cloud's edges toward the eye catch less of the light than its insides ("powder"), unless looking at the sun
  let powder = 1.0 - exp(-sigC * 260.0);
  sunS *= mix(1.0, 0.35 + 0.65 * powder, (*r).powderK);
  // light from the sky: blue from above at the tops, darker under the base; much darker in the storm
  // (under the base the sky's blue is mostly hidden: a grey from the cloud above and the land below)
  let hgt = clamp(cl.y, 0.0, 1.0);
  let amb = mix((*r).ambLow, (*r).ambTop * 0.62, sqrt(hgt)) * (1.0 - 0.6 * cl.z) * (0.62 + 0.38 * exp(-sigC * 40.0));
  var Lc = (sunL * sunS * mix(1.0, 0.45, cl.z) + amb) * 0.95;
  // lightning lights the cloud from inside: each bolt a column of light from where it struck up into the cloud
  var Lb = vec3f(0.7, 0.75, 1.0) * 2.0 * F.fx.x * cl.z;
  if (R.slab.w > 0.5) {
    for (var i = 0; i < 4; i++) {
      let bo = F.bolts[i];
      if (bo.w <= 0.0 || bo.w >= 1.0) { continue; }
      let flick = (1.0 - bo.w) * (0.55 + 0.45 * step(0.5, fract(bo.w * 6.0 + 0.2)));
      let dxz = distance(p.xz, bo.xz);
      Lb += vec3f(0.75, 0.80, 1.0) * 9.0 * flick * exp(-dxz / 220.0) * smoothstep(bo.y, bo.y + 300.0, p.y) * exp(-max(p.y - bo.y - 900.0, 0.0) / 500.0);
    }
  }
  Lc += Lb;
  let Ls = (sunL * 0.35 * (0.3 + 0.7 * (*r).smokePh) + amb * 0.5) * vec3f(0.46, 0.42, 0.38);     // smoke: dark, brownish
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
  // (the share of this step that changes from frame to frame: cloud lit by lightning. Not the rain: its streaks are
  // read at their footprint's mip and settle like the rest; followed faster, the march's own grain showed through)
  let litK = clamp(lum3(Lb) / max(lum3(Lc), 1e-4), 0.0, 1.0);
  (*r).dyn += dA * clamp(sigC * litK / sig, 0.0, 1.0);
  (*r).T *= Ts;
}

${HIGH_LAYERS}
const MAXD = 46000.0;
@fragment fn fs(v : SOut) -> MOut {
  // the half-size pixel this one stands for this frame (one of the four it covers: R.sub.xy)
  let hp = floor(v.pos.xy) * 2.0 + R.sub.xy + 0.5;
  let ndc = vec2f(hp.x / R.sub.z * 2.0 - 1.0, 1.0 - hp.y / R.sub.w * 2.0);
  let a = F.invViewProj * vec4f(ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(ndc, 0.25, 1.0);
  let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  var r : Ray;
  r.o = F.cam.xyz; r.d = rd; r.C = vec3f(0.0); r.T = 1.0; r.d0 = -1.0; r.dsum = 0.0; r.wsum = 0.0; r.dyn = 0.0;
  r.air = airColor(-rd); r.cosT = dot(rd, F.sunDir.xyz); r.pix = F.misc.w * 4.0 * R.drC.z;
  r.ph = vec3f(sunPhase(r.cosT, 1.0), sunPhase(r.cosT, 0.6), sunPhase(r.cosT, 0.36)); r.smokePh = hg4(r.cosT, 0.5);
  r.powderK = 0.75 * (0.5 - 0.5 * r.cosT);
  r.ambTop = F.skyTop.rgb * 0.75 + F.skyMid.rgb * 0.5;
  r.ambLow = mix(r.ambTop, vec3f(lum3(r.ambTop)), 0.7) * 0.42 + F.fog.rgb * 0.05;
  // a different start along the ray for every pixel and every new march of it: the march pixel's own value in a tile
  // of blue noise (no pattern in space: interleaved gradient noise here showed as a comb of stripes 9-13 pixels apart
  // on every cloud side; and no clumps, as a plain hash has, so that the four march samples round each history pixel,
  // which bound its history, are well spread), plus a quarter for each of its four half-size pixels in turn (the four
  // together take evenly spread starts), stepped on by the golden ratio each time the same half-size pixel is marched
  // again (every fourth frame), so that its history averages an even spread of starts
  let bq = vec2i(floor(v.pos.xy)) & vec2i(63);
  let si = u32(R.sub.x + 2.0 * R.sub.y);
  let strat = select(select(0.75, 0.5, si == 3u), select(0.0, 0.25, si == 1u), si < 2u);
  let jit = fract(textureLoad(tBlue, bq, 0).r + strat + f32(((u32(F.misc.x) >> 2u) * 2654435769u) >> 8u) / 16777216.0);
  let ro = r.o;
  // the cloud layer: the stretch of the ray between its lowest base and its highest top; never further than the
  // deep air lets anything be seen (about twice the place's haze distance: beyond it a sample only paints the sky's
  // own colour), so that the steps fall where clouds can still be seen
  let maxd = min(MAXD, 1.9 * max(F.skyMid.w, 8000.0));
  let lo = cloudFloor(); let hi = cloudTopMax();
  var s0 = 0.0; var s1 = -1.0;
  if (abs(rd.y) > 1e-5) {
    let ta = (lo - ro.y) / rd.y; let tb = (hi - ro.y) / rd.y;
    s0 = max(min(ta, tb), 0.0); s1 = min(max(ta, tb), maxd);
  } else if (ro.y > lo && ro.y < hi) { s0 = 0.0; s1 = maxd; }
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
  let inside = ro.y > lo && ro.y < hi;
  for (var seg = 0; seg < 2; seg++) {
    let isBox = (seg == 0) == boxFirst;
    let t0 = select(s0, b0, isBox); let t1 = select(s1, b1, isBox);
    if (t1 <= t0 || r.T < 0.01) { continue; }
    let n = select(N, 7, isBox);
    let len = t1 - t0;
    // long stretches (toward the horizon) are stepped finely near and coarsely far; middling ones a little so, so
    // that a cloud close to the eye is not met in a few coarse steps (whose grain then shows)
    let curve = select(select(1.0, 1.45, len > 1200.0), 1.8, len > 6000.0);
    // (from inside the layer, looking out level along it, the steps grow by a constant factor from some 100 m: the
    // power curve gave the first two near kilometres only two samples at the phone's 15 steps; it comes in with the
    // stretch's length, so that rays looking down onto the clouds keep the power curve's finer steps inside them)
    // (and not for rays that end at the layer's floor within the cap: looking down past near wisps, finer near steps
    // set where the cloud starts too near, and the land under a deck took a veil of the cloud beyond it)
    let gDown = select(1.0, smoothstep(0.6, 1.0, (lo - ro.y) / min(rd.y, -1e-5) / maxd), rd.y < 0.0);
    let g = select(0.0, smoothstep(6000.0, 15000.0, len) * gDown, inside && !isBox);
    let kg = clamp(0.7 * log(len / 40.0), 0.05, 8.0); let eg = exp(kg) - 1.0;
    var prev = t0;
    for (var i = 0; i < n; i++) {
      let xf = (f32(i) + 1.0) / f32(n);
      var x1 = pow(xf, curve);
      if (g > 0.0) { x1 = mix(x1, (exp(kg * xf) - 1.0) / eg, g); }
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
  o.depth = vec4f(d0 * A * 0.001, dm * A * 0.001, clamp(r.dyn / max(A, 1e-4), 0.0, 1.0), 0.0);
  return o;
}
`;
export const CLOUD_MARCH = cloudMarch(false), CLOUD_MARCH_MARKS = cloudMarch(true);

// Settles each frame's march into the history, at half the size of the main picture: what was there, moved to where
// it is seen now (by the camera's last matrix and the window's last place in the world), held within what the new
// march finds around the pixel, and blended with it. Each frame's march stands for one of the four half-size
// pixels in each of its own: that one takes the new march; the other three keep their history, drawn slowly toward
// the march read smoothly between its pixels (and take that alone where there is no history). Each pixel counts the
// marches it holds (layer 1 .w, up to 8): a pixel with few takes a new one at 1/(n+1), so that after a turn or a
// jump the clouds are sharp in four frames, not thirty. Cloud lit by lightning (layer 1 .z, from the march) follows
// the march faster, so that a flash lights all four pixels of a block together, not one in four (a checker). Also: the clouds' shadow on the land, made fresh
// each frame in layer 2.
export const CLOUD_RESOLVE = /* wgsl */`
${FRAME}
@group(1) @binding(0) var tMarch : texture_2d_array<f32>;
${CLOUD_RU}
@group(1) @binding(1) var<uniform> R : RU;
// (the line of sight through each pixel: the two points it passes, before the divide, which are linear across the
// picture, so they are worked out at the corners and divided per pixel)
struct SOut { @builtin(position) pos : vec4f, @location(0) a : vec4f, @location(1) b : vec4f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), F.invViewProj * vec4f(p, 1.0, 1.0), F.invViewProj * vec4f(p, 0.25, 1.0));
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
  // (for the pixel the march took this frame the smooth read is exactly its own sample: f falls on it)
  let f = (vec2f(hp) - R.sub.xy) * 0.5;
  let q0 = vec2i(floor(f)); let w = f - floor(f);
  let a00 = textureLoad(tMarch, clamp(q0, vec2i(0), mx), 0, 0);
  let a10 = textureLoad(tMarch, clamp(q0 + vec2i(1, 0), vec2i(0), mx), 0, 0);
  let a01 = textureLoad(tMarch, clamp(q0 + vec2i(0, 1), vec2i(0), mx), 0, 0);
  let a11 = textureLoad(tMarch, clamp(q0 + vec2i(1, 1), vec2i(0), mx), 0, 0);
  let cur = mix(mix(a00, a10, w.x), mix(a01, a11, w.x), w.y);
  let msz = vec2f(textureDimensions(tMarch).xy);
  let curD = textureSampleLevel(tMarch, sSkyPic, clamp(f + 0.5, vec2f(0.5), R.size.zw - 0.5) / msz, 1, 0.0);
  var o : ROut; o.light = cur; o.depth = vec4f(curD.xyz, select(0.0, 1.0, own));
  if (R.shift.w < 0.5) { return o; }
  // (the box the history is held in: the least and greatest of the nine march samples round the pixel (the four
  // nearest and the ring beyond them on the far side), a plain box: a rim's history no longer collapses onto one
  // frame's grain when its few nearest samples happen to agree)
  let qo = q0 + vec2i(select(-1, 2, w.x >= 0.5), select(-1, 2, w.y >= 0.5));
  let b0 = textureLoad(tMarch, clamp(vec2i(qo.x, q0.y), vec2i(0), mx), 0, 0);
  let b1 = textureLoad(tMarch, clamp(vec2i(qo.x, q0.y + 1), vec2i(0), mx), 0, 0);
  let b2 = textureLoad(tMarch, clamp(vec2i(q0.x, qo.y), vec2i(0), mx), 0, 0);
  let b3 = textureLoad(tMarch, clamp(vec2i(q0.x + 1, qo.y), vec2i(0), mx), 0, 0);
  let b4 = textureLoad(tMarch, clamp(qo, vec2i(0), mx), 0, 0);
  let lo = min(min(min(a00, a10), min(a01, a11)), min(min(b0, b1), min(min(b2, b3), b4)));
  let hi = max(max(max(a00, a10), max(a01, a11)), max(max(b0, b1), max(max(b2, b3), b4)));
  let pad = (hi - lo) * 0.2 + 0.004;
  // where this pixel's cloud was seen last frame
  let ndc = vec2f((f32(hp.x) + 0.5) / R.sub.z * 2.0 - 1.0, 1.0 - (f32(hp.y) + 0.5) / R.sub.w * 2.0);
  let rd = normalize(v.b.xyz / v.b.w - v.a.xyz / v.a.w);
  let A = 1.0 - cur.a;
  let dist = select(30000.0, curD.y / A * 1000.0, A > 0.02);
  let pw = F.cam.xyz + rd * dist + vec3f(R.shift.x, 0.0, R.shift.y);
  let clip = R.prevViewProj * vec4f(pw, 1.0);
  if (clip.w <= 0.0) { return o; }
  let pn = clip.xy / clip.w;
  let uv = vec2f(pn.x * 0.5 + 0.5, 0.5 - pn.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return o; }
  let huv = min(uv * R.prevCU.xy, R.prevCU.zw);
  let h0 = textureSampleLevel(tSkyPic, sSkyPic, huv, 0, 0.0);
  let hd = textureSampleLevel(tSkyPic, sSkyPic, huv, 1, 0.0);
  let h = clamp(h0, lo - pad, hi + pad);
  // (the marches the history holds)
  let n = hd.w;
  // (moving fast across the picture, the history counts for less)
  let moved = length((uv - (ndc * vec2f(0.5, -0.5) + 0.5)) * R.sub.zw);
  let dyn = curD.z;
  let kOwn = max(max(R.shift.z, 1.0 / (n + 1.0)), 0.35 * dyn);
  let k = clamp(select(mix(0.03, 0.35, dyn), kOwn, own) + moved * 0.02, 0.0, 1.0);
  o.light = mix(h, cur, k);
  o.depth = vec4f(mix(hd.xyz, curD.xyz, k), select(n, min(n + 1.0, 16.0), own));
  return o;
}
`;

// The clouds' shadow on the land: for each texel, the sunlight left after passing up through the clouds from the
// layer's base (the land under a spot is shadowed by the cloud its own ray to the sun meets; see cloudShade).
// The clouds drift some 0.3 m a frame over texels of 90 m, so each frame marches only a band of 64 rows of it afresh
// (in turn: all of it every four frames) and the rows and columns its move has just brought in; the rest is last
// frame's map (the history this pass reads, layer 2), moved by whole texels with the map. All of it is marched
// afresh when a power moves the clouds, a storm is up, the weather jumps, or there was no map last frame.
const cloudShadow = marks => /* wgsl */`
${FRAME}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var tShape : texture_3d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;${marks ? `
@group(1) @binding(7) var tEdit : texture_2d<f32>;` : ''}
@group(2) @binding(0) var tMarch : texture_2d_array<f32>;
${CLOUD_RU}
@group(2) @binding(1) var<uniform> R : RU;
${cloudField(marks)}
struct SOut { @builtin(position) pos : vec4f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0));
}
struct ShOut { @location(2) shade : vec4f }
@fragment fn fs(v : SOut) -> ShOut {
  var o : ShOut;
  if (R.shd.w < 0.5) {
    let tx = vec2i(v.pos.xy);
    let src = tx + vec2i(R.shd.xy);
    let band = tx.y >= i32(R.shd.z) && tx.y < i32(R.shd.z) + 64;
    if (!band && all(src >= vec2i(0)) && all(src < vec2i(${SHADOW_N}))) { o.shade = textureLoad(tSkyPic, src, 2, 0); return o; }
  }
  let xz = R.shadow.xy + v.pos.xy * R.shadow.z - F.world.xy;
  let sd = F.sunDir.xyz;
  let lo = cloudFloor(); let hi = cloudTopMax();
  let len = min((hi - lo) / max(sd.y, 0.12), 7000.0);
  var od = 0.0;
  let n = 8;
  for (var i = 0; i < n; i++) {
    let t = (f32(i) + 0.5) / f32(n) * len;
    od += cloudAt(vec3f(xz.x, lo + 1.0, xz.y) + sd * t, 1.0, 0.0, 0.0).x;
  }
  // (strong: a heaped cloud's shadow is dark enough to read from high up; its edge soft, the map's texels 90 m)
  let T = exp(-od * len / f32(n) * F.sky[3].z * 1.1);
  o.shade = vec4f(T, T, T, 1.0);
  return o;
}
`;
export const CLOUD_SHADOW = cloudShadow(false), CLOUD_SHADOW_MARKS = cloudShadow(true);

// The marks the powers leave on the clouds (after SunshineClouds2's effectors and painted mask, MIT, David House: the
// idea only, written anew here): a map one tile of the weather map across (EDIT_N texels of EDIT_TEXEL m), laid in
// world metres after the clouds' drift, so a mark drifts away with the clouds it was made in. x: how much of the cloud
// has been burnt or cleared away, y: how much cloud has been gathered (both 0..1). The engine paints it while it holds
// anything (every other frame while a power is at it, every two seconds while it only fades; see
// Engine._cloudEdits): each texel fades (EU.k: x the share kept, y a further amount taken, 1 and 0 but on the fading's
// own ticks: a mark at its fullest is down to a fifth five minutes after the power stops and gone in eight, so that
// a hole burnt overhead has the time to drift out where it is seen; z the number of stamps) and takes what the
// stamps add. A stamp (two vec4: x, z in the map's
// metres, radius m, - | burn, gather, heal this painting at its middle, -) is a power reaching the clouds over it:
// heat and flame burn, a crush (sinking air) clears, the black hole swallows; a lift and called rain gather cloud;
// time rewound heals. Gathering fills a burnt hole first, and burning takes gathered cloud first.
// Every texel is stored as a whole number of 2048ths, rounded down: exact in a 16-bit float, so the engine's own
// bound on the largest value in the map, put through the same steps, holds, and when that bound reaches 0 the map
// is known to be empty and the clouds go back to the shaders that do not read it. (So fading must not run on every
// painting: rounded down each time, a mark would lose a 2048th a painting however slowly it should fade.)
export const CLOUD_EDIT = /* wgsl */`
struct EU { k : vec4f, s : array<vec4f, ${EDIT_STAMPS * 2}> }
@group(0) @binding(0) var tOld : texture_2d<f32>;
@group(0) @binding(1) var<uniform> E : EU;
@vertex fn vs(@builtin(vertex_index) i : u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return vec4f(p, 0.0, 1.0);
}
// (a lumpy rim, the same for a texel whatever stamps it: value noise in cells of 1/78 and 1/192 of the map, which
// repeat with it; a stamp reaches 0.75 to 1.25 of its radius)
fn eHash(c : vec2f, k : f32) -> f32 {
  let m = vec2u(c - k * floor(c / k));
  var h = (m.x * 73856093u) ^ (m.y * 19349663u) ^ (u32(k) * 83492791u);
  h = (h ^ (h >> 16u)) * 2246822519u; h = h ^ (h >> 13u);
  return f32(h & 0xffffu) / 65535.0;
}
fn eNoise(x : vec2f, k : f32) -> f32 {
  let c = x * (k / ${EDIT_N * EDIT_TEXEL}.0); let i = floor(c); var f = c - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(eHash(i, k), eHash(i + vec2f(1.0, 0.0), k), f.x), mix(eHash(i + vec2f(0.0, 1.0), k), eHash(i + vec2f(1.0, 1.0), k), f.x), f.y);
}
@fragment fn fs(@builtin(position) pos : vec4f) -> @location(0) vec4f {
  let tx = vec2i(pos.xy);
  var e = max(textureLoad(tOld, tx, 0).xy * E.k.x - E.k.y, vec2f(0.0));
  let x = (vec2f(tx) + 0.5) * ${EDIT_TEXEL}.0;
  let n = i32(E.k.z);
  let lump = 0.75 + 0.5 * (eNoise(x, 78.0) * 0.65 + eNoise(x, 192.0) * 0.35);
  for (var i = 0; i < n; i++) {
    let a = E.s[i * 2]; let b = E.s[i * 2 + 1];
    var d = x - a.xy; d -= ${EDIT_N * EDIT_TEXEL}.0 * round(d / ${EDIT_N * EDIT_TEXEL}.0);    // (the map repeats)
    let f = 1.0 - smoothstep(0.3, 1.0, length(d) / max(a.z * lump, 1.0));
    if (f <= 0.0) { continue; }
    let burn = min(b.x * f, 1.0); let gather = min(b.y * f, 1.0);
    // (each takes from the other before it adds to its own)
    let eat = min(burn, e.y); let fill = min(gather, e.x);
    e = vec2f(e.x - fill + (burn - eat) * (1.0 - e.x), e.y - eat + (gather - fill) * (1.0 - e.y));
    e *= 1.0 - min(b.z * f, 1.0);
  }
  e = floor(clamp(e, vec2f(0.0), vec2f(1.0)) * 2048.0) / 2048.0;
  return vec4f(e, 0.0, 1.0);
}
`;

// ---- The new clouds (clouds-new): the march through the cloud body (wgsl/cloudbody.js) ----
// One read of the volume a step (cloud, murk, light toward the sun, light from above: the light is carried through the
// volume by its own compute stage, so no step goes toward the sun), and one read of the fine noise only where it
// shapes a rim. The cloud is carved into heaps from what the volume holds at each spot (a fraction of the cell that is
// cloud, rounded with an inset and a smoothstep: after weather3d and newb-x-mcbe's rounded clouds, MIT, the idea only)
// and only its rim is eaten by the noise: the inside is solid (no grain), its base flat.
// Three stretches along each ray, each a fixed number of steps whatever the eye's height (so it costs the same from
// under the base, inside the cloud and above it): the band the clouds stand in, inside the volume (N steps); under the
// band, the volume's murk (smoke, fog; 4 steps); beyond the volume, the far sky worked out from the seed map alone
// (6 steps: a column from each spot's base to its top, lit by its depth).
// Group 1: 0 tV the volume, 1 tM the seed map, 2 tDetail, 3 tWeather, 4 sLin, 5 sRep, 6 tBlue, 7 tShape.
const VOL_FIELD = /* wgsl */`
${VOL_COMMON}
const SPM = 21504.0;
const NEAR_IN = 2640.0; const NEAR_OUT = 2960.0;     // (the near volume fades out between these, the far sky in)
fn volAt(p : vec3f) -> vec4f {
  let uv = vec3f((p.xz + R.vol.xy) / VOL_SPAN, clamp(volW(p.y, R.vol.z), 0.5 / VOL_L, 1.0 - 0.5 / VOL_L));
  return textureSampleLevel(tV, sRep, uv, 0.0);
}
fn boxFar(p : vec2f) -> f32 { let d = abs(p - vec2f(R.vol2.w)); return smoothstep(NEAR_IN, NEAR_OUT, max(d.x, d.y)); }
// The far sky at a spot: x how dense, y optical depth toward the sun, z from above, w how high in its cloud 0..1.
fn farAt(p : vec3f) -> vec4f {
  let m = textureSampleLevel(tM, sRep, (p.xz + R.vol2.xy) / SPM, 0.0);
  let base = R.vol2.z + m.y; let top = base + m.z;
  if (m.x < 0.01 || p.y < base - 20.0 || p.y > top) { return vec4f(0.0); }
  let d = m.x * smoothstep(base - 12.0, base + 22.0, p.y) * (1.0 - smoothstep(top - 45.0, top + 5.0, p.y));
  let above = (top - p.y) * min(m.x, 2.0) * R.vol.w;
  // (toward the sun a heap's light comes in mostly through its side, nearer than up its column)
  return vec4f(d, min(above * min(R.band.z, 2.0) * 0.6, OD_MAX), min(above, OD_MAX), clamp((p.y - base) / max(m.z, 1.0), 0.0, 1.0));
}
`;
const volMarch = () => /* wgsl */`
${FRAME}
${SKY}
@group(1) @binding(0) var tV : texture_3d<f32>;
@group(1) @binding(1) var tM : texture_2d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
@group(1) @binding(6) var tBlue : texture_2d<f32>;
@group(1) @binding(7) var tShape : texture_3d<f32>;
${CLOUD_RU}
@group(2) @binding(0) var<uniform> R : RU;
const WTILE = 32768.0;
fn remap01(x : f32, a : f32, b : f32) -> f32 { return clamp((x - a) / max(b - a, 1e-4), 0.0, 1.0); }
${VOL_FIELD}
struct SOut { @builtin(position) pos : vec4f, @location(0) ndc : vec2f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0), p);
}
struct MOut { @location(0) light : vec4f, @location(1) depth : vec4f }
${MARCH_HELPERS}
${HIGH_LAYERS}
var<private> eyeIn : f32 = 0.0;      // (how deep in cloud the eye is 0..1)
// Light a sample of cloud (density sigC per m, optical depths odS toward the sun and odK from above, its height in the
// cloud h) and of murk (sigS), over a step ds at distance t, into the ray.
fn shade(r : ptr<function, Ray>, p : vec3f, t : f32, ds : f32, sigC : f32, sigS : f32, odS : f32, odK : f32) { shadeR(r, p, t, ds, sigC, sigS, 0.0, odS, odK); }
fn shadeR(r : ptr<function, Ray>, p : vec3f, t : f32, ds : f32, sigC : f32, sigS : f32, sigR : f32, odS : f32, odK : f32) {
  let sig = sigC + sigS + sigR;
  if (sig < 1e-6) { return; }
  let sunL = F.sunColor.rgb * F.sunColor.a;
  let up = exp(-0.35 * odK);
  // light scattered once and many times inside cloud: weaker and less forward each time, but deeper in; and the grey
  // that diffuses through a thick body (a deck seen from under it is grey, not black)
  // (the stored depths stop at OD_MAX: deep enough that the sun's own light is gone; the many-times-scattered part
  // fades over the whole of it, so a body is lit on its sun side and grey in its depths)
  var sunS = exp(-odS) * (*r).ph.x + 0.4 * exp(-odS * 0.5) * (*r).ph.y + 0.16 * exp(-odS * 0.25) * (*r).ph.z;
  sunS += 0.3 * exp(-odS * 0.22) * (0.4 + 0.6 * up);
  let powder = 1.0 - exp(-sigC * 260.0);
  sunS *= mix(1.0, 0.35 + 0.65 * powder, (*r).powderK);
  // the sky's light: blue-white at the tops, a dark grey under a deep body
  let amb = mix((*r).ambLow * 0.75, (*r).ambTop * 0.62, up) * (0.62 + 0.38 * exp(-sigC * 40.0));
  var Lc = (sunL * sunS + amb) * 0.95;
  // lightning lights the cloud from inside: each bolt a column of light from where it struck up into the cloud
  if (R.slab.w > 0.5) {
    var Lb = vec3f(0.0);
    for (var i = 0; i < 4; i++) {
      let bo = F.bolts[i];
      if (bo.w <= 0.0 || bo.w >= 1.0) { continue; }
      let flick = (1.0 - bo.w) * (0.55 + 0.45 * step(0.5, fract(bo.w * 6.0 + 0.2)));
      let dxz = distance(p.xz, bo.xz);
      Lb += vec3f(0.75, 0.80, 1.0) * 9.0 * flick * exp(-dxz / 220.0) * smoothstep(bo.y, bo.y + 300.0, p.y) * exp(-max(p.y - bo.y - 900.0, 0.0) / 500.0);
    }
    Lc += Lb;
    (*r).dyn += (*r).T * (1.0 - exp(-sig * ds)) * clamp(lum3(Lb) / max(lum3(Lc), 1e-4), 0.0, 1.0) * sigC / sig;
  }
  let Ls = (sunL * 0.35 * exp(-odS * 0.5) * (0.3 + 0.7 * (*r).smokePh) + amb * 0.5) * vec3f(0.46, 0.42, 0.38);     // smoke: dark, brownish
  let Lr = amb * 0.75 + sunL * 0.04;      // rain: grey curtains
  let Lin = (Lc * sigC + Ls * sigS + Lr * sigR) / sig;
  let Ts = exp(-sig * ds);
  let amt = max(airAmt(p.y, t), 1.0 - exp(-pow(t / 50000.0, 1.5)));
  let dA = (*r).T * (1.0 - Ts);
  (*r).C += dA * mix(Lin, (*r).air, amt);
  if ((*r).d0 < 0.0 && 1.0 - (*r).T * Ts > 0.03) { (*r).d0 = t; }
  (*r).dsum += t * dA; (*r).wsum += dA;
  (*r).T *= Ts;
}
// (thinned round the eye: inside a cloud one sees some hundreds of metres of it, lit and shaded, not a grey screen;
// and the figure can be seen in it)
fn nearThin(t : f32) -> f32 { return (0.15 + 0.85 * smoothstep(10.0, 90.0, t)) * mix(1.0, 0.2 + 0.8 * smoothstep(80.0, 450.0, t), eyeIn); }
// One step in the band: the volume, carved at its rims.
fn bandStep(r : ptr<function, Ray>, t : f32, ds : f32) {
  let p = (*r).o + (*r).d * t;
  let near = 1.0 - boxFar(p.xz);
  if (near <= 0.0) { return; }
  let v = volAt(p);
  let f = v.r * 2.0; let murk = v.g;
  if (f < 0.01 && murk < 0.004) { return; }
  var odS = v.b * OD_MAX; var odK = v.a * OD_MAX;
  var d = 0.0;
  if (f >= 0.01) {
    // how deep in the body the spot is: under a top (light from above already dimmed) or well inside (full)
    let body = max(smoothstep(0.9, 1.6, f), smoothstep(1.2, 3.2, odK));
    // the noise eats the rim: much at the tops and sides, nothing deep inside or along the base; round the eye more,
    // so that flying through one passes lumps and gaps
    let er = (1.0 - body) * 0.5;
    let nearEye = eyeIn * (1.0 - smoothstep(150.0, 600.0, t));
    var n = 0.5;
    if ((er > 0.02 || nearEye > 0.02) && t < 6000.0) {
      let wp = p.xz + R.vol.xy;      // (in the drifting frame: the lumps travel with the cloud)
      let foot = max(ds, t * (*r).pix);
      let dn = textureSampleLevel(tDetail, sRep, vec3f(wp.x, p.y * 1.3, wp.y) / 760.0, log2(max(foot / 24.0, 1.0)));
      n = dn.r * 0.78 + dn.g * 0.22;
    }
    // the cell's share that is cloud, rounded into heaps (inset + smoothstep); round the eye inside a cloud the body
    // itself is carved into lumps and gaps
    let carve = er * (1.0 - n);
    d = smoothstep(0.12, 0.42, f * (1.0 - 0.7 * nearEye * (1.0 - n)) - carve) * min(0.55 + 0.45 * f, 1.4);
    // (where the noise carves a rim the light gets in: its depths shallower, so carved rims stay bright, not grey)
    let cs = smoothstep(0.0, 0.5, er) * 0.5;
    odS *= 1.0 - cs; odK *= 1.0 - 0.6 * cs;
  }
  let sigC = d * R.vol.w * near * nearThin(t);
  let sigS = murk * murk * 0.03 * near;
  shade(r, p, t, ds, sigC, sigS, odS, odK);
}
// One step of the far sky: the seed map's column.
fn farStep(r : ptr<function, Ray>, t : f32, ds : f32) {
  let p = (*r).o + (*r).d * t;
  let k = boxFar(p.xz);
  if (k <= 0.0) { return; }
  let c = farAt(p);
  if (c.x <= 0.0) { return; }
  let d = smoothstep(0.12, 0.42, c.x) * min(0.55 + 0.45 * c.x, 1.4);
  // (seen from far off a heap's sun side shows: its depths are taken less deep than the column's)
  shade(r, p, t, ds, d * R.vol.w * k, 0.0, c.y, c.z);
}
// (t where a ray meets the slab y in [lo, hi]: x enter, y leave; leave < enter if never)
fn slabT(ro : vec3f, rd : vec3f, lo : f32, hi : f32, maxd : f32) -> vec2f {
  if (abs(rd.y) > 1e-5) {
    let ta = (lo - ro.y) / rd.y; let tb = (hi - ro.y) / rd.y;
    return vec2f(max(min(ta, tb), 0.0), min(max(ta, tb), maxd));
  }
  if (ro.y > lo && ro.y < hi) { return vec2f(0.0, maxd); }
  return vec2f(0.0, -1.0);
}
// (t where a ray leaves the square of half side h round the box's middle, looking along xz)
fn squareOut(ro : vec3f, rd : vec3f, h : f32) -> f32 {
  let c = vec2f(R.vol2.w);
  let inv = 1.0 / (rd.xz + vec2f(1e-7));
  let ta = (c - h - ro.xz) * inv; let tb = (c + h - ro.xz) * inv;
  let tf = max(ta, tb);
  return max(min(tf.x, tf.y), 0.0);
}
const MAXD = 46000.0;
@fragment fn fs(v : SOut) -> MOut {
  let hp = floor(v.pos.xy) * 2.0 + R.sub.xy + 0.5;
  let ndc = vec2f(hp.x / R.sub.z * 2.0 - 1.0, 1.0 - hp.y / R.sub.w * 2.0);
  let a = F.invViewProj * vec4f(ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(ndc, 0.25, 1.0);
  let rd = normalize(b.xyz / b.w - a.xyz / a.w);
  var r : Ray;
  r.o = F.cam.xyz; r.d = rd; r.C = vec3f(0.0); r.T = 1.0; r.d0 = -1.0; r.dsum = 0.0; r.wsum = 0.0; r.dyn = 0.0;
  r.air = airColor(-rd); r.cosT = dot(rd, F.sunDir.xyz); r.pix = F.misc.w * 4.0 * R.drC.z;
  r.ph = vec3f(sunPhase(r.cosT, 1.0), sunPhase(r.cosT, 0.6), sunPhase(r.cosT, 0.36)); r.smokePh = hg4(r.cosT, 0.5);
  r.powderK = 0.75 * (0.5 - 0.5 * r.cosT);
  r.ambTop = F.skyTop.rgb * 0.75 + F.skyMid.rgb * 0.5;
  r.ambLow = mix(r.ambTop, vec3f(lum3(r.ambTop)), 0.7) * 0.42 + F.fog.rgb * 0.05;
  let bq = vec2i(floor(v.pos.xy)) & vec2i(63);
  let si = u32(R.sub.x + 2.0 * R.sub.y);
  let strat = select(select(0.75, 0.5, si == 3u), select(0.0, 0.25, si == 1u), si < 2u);
  let jit = fract(textureLoad(tBlue, bq, 0).r + strat + f32(((u32(F.misc.x) >> 2u) * 2654435769u) >> 8u) / 16777216.0);
  let ro = r.o;
  eyeIn = smoothstep(0.1, 0.6, volAt(ro).r * 2.0) * (1.0 - boxFar(ro.xz));
  let maxd = min(MAXD, 1.9 * max(F.skyMid.w, 8000.0));
  let lo = R.band.x; let hi = R.band.y;
  let band = slabT(ro, rd, lo, hi, maxd);
  let nearEnd = squareOut(ro, rd, NEAR_OUT);
  let farStart = squareOut(ro, rd, NEAR_IN);
  let N = i32(F.sky[3].w);
  // under the band: the murk (smoke, steam, fog) in the volume, 4 steps
  {
    let mb = slabT(ro, rd, R.vol.z, lo, min(nearEnd, 2500.0));
    let len = mb.y - mb.x;
    if (len > 1.0) {
      var prev = mb.x;
      for (var i = 0; i < 4; i++) {
        let tn = mb.x + len * pow((f32(i) + 1.0) / 4.0, 1.5);
        let ds = tn - prev;
        let t = prev + ds * jit;
        let p = ro + rd * t;
        let vv = volAt(p);
        let f = vv.r * 2.0;
        // rain falling from the storms: grey curtains in streaks under their base
        var sigR = 0.0;
        if (R.band.w > 0.5) {
          var rk = 0.0;
          for (var k = 0; k < 4; k++) { let rs = R.rain[k]; if (rs.w > 0.0) { rk = max(rk, rs.w * (1.0 - smoothstep(0.35, 0.8, distance(p.xz, rs.xy) / max(rs.z, 1.0)))); } }
          if (rk > 0.01) {
            let rp = vec3f(p.x + F.world.x, p.y * 0.04 + F.cam.w * 3.0, p.z + F.world.y) / vec3f(90.0, 3.0, 90.0);
            let n = textureSampleLevel(tDetail, sRep, rp, log2(max(t * r.pix, 2.8) / 2.8));
            sigR = rk * (0.25 + 0.75 * smoothstep(0.35, 0.7, n.r)) * 0.0014 * (1.0 - smoothstep(R.vol2.z - 30.0, R.vol2.z + 40.0, p.y));
          }
        }
        shadeR(&r, p, t, ds, smoothstep(0.12, 0.42, f) * R.vol.w * 0.6 * nearThin(t), vv.g * vv.g * 0.03, sigR, vv.b * OD_MAX, vv.a * OD_MAX);
        prev = tn;
      }
    }
  }
  // the band, in the volume: N steps, finer near, from where the ray enters it
  {
    let t0 = band.x; let t1 = min(band.y, nearEnd);
    let len = t1 - t0;
    if (len > 1.0 && r.T > 0.01) {
      let kg = clamp(0.7 * log(len / 30.0), 0.05, 7.0); let eg = exp(kg) - 1.0;
      var prev = t0;
      for (var i = 0; i < N; i++) {
        let xf = (f32(i) + 1.0) / f32(N);
        let tn = t0 + len * (exp(kg * xf) - 1.0) / eg;
        let ds = tn - prev;
        bandStep(&r, prev + ds * jit, ds);
        prev = tn;
        if (r.T < 0.01) { break; }
      }
    }
  }
  // beyond the volume: the far sky from the seed map, 6 steps
  {
    let t0 = max(band.x, farStart); let t1 = band.y;
    let len = t1 - t0;
    if (len > 1.0 && r.T > 0.01) {
      let kg = clamp(0.7 * log(len / 300.0), 0.05, 5.0); let eg = exp(kg) - 1.0;
      var prev = t0;
      for (var i = 0; i < 8; i++) {
        let xf = (f32(i) + 1.0) / 8.0;
        let tn = t0 + len * (exp(kg * xf) - 1.0) / eg;
        let ds = tn - prev;
        farStep(&r, prev + ds * jit, ds);
        prev = tn;
        if (r.T < 0.01) { break; }
      }
    }
  }
  if (r.T > 0.01) { highLayers(&r); }
  let A = 1.0 - r.T;
  var o : MOut;
  o.light = vec4f(r.C, r.T);
  let dm = select(30000.0, r.dsum / max(r.wsum, 1e-6), r.wsum > 1e-5);
  let d0 = select(dm, r.d0, r.d0 >= 0.0);
  o.depth = vec4f(d0 * A * 0.001, dm * A * 0.001, clamp(r.dyn / max(A, 1e-4), 0.0, 1.0), 0.0);
  return o;
}
`;

// The clouds' shadow on the land from the body: for each texel, the light left toward the sun from the height the
// readers project to (cloudShadow in common.js: the band's floor), read once from the volume's own optical depth; beyond
// the volume from the seed map's columns. All of it each frame (one read a texel).
const volShadow = () => /* wgsl */`
${FRAME}
@group(1) @binding(0) var tV : texture_3d<f32>;
@group(1) @binding(1) var tM : texture_2d<f32>;
@group(1) @binding(2) var tDetail : texture_3d<f32>;
@group(1) @binding(3) var tWeather : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var sRep : sampler;
@group(2) @binding(0) var tMarch : texture_2d_array<f32>;
${CLOUD_RU}
@group(2) @binding(1) var<uniform> R : RU;
${VOL_FIELD}
struct SOut { @builtin(position) pos : vec4f }
@vertex fn vs(@builtin(vertex_index) i : u32) -> SOut {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return SOut(vec4f(p, 0.0, 1.0));
}
struct ShOut { @location(2) shade : vec4f }
@fragment fn fs(v : SOut) -> ShOut {
  var o : ShOut;
  let xz = R.shadow.xy + v.pos.xy * R.shadow.z - F.world.xy;
  let hp = F.sky[3].x - ${CLOUD_DIP}.0 - max(${CLOUD_STORM_DIP}.0 * F.sky[4].w, ${CLOUD_HOLE_DIP}.0 * F.hole.w);
  let p = vec3f(xz.x, hp, xz.y);
  let k = boxFar(xz);
  var od = 0.0;
  if (k < 1.0) { od = volAt(p).b * OD_MAX * (1.0 - k); }
  if (k > 0.0) {
    // (the far columns: the sun's ray from the floor meets the column some way toward the sun; read there)
    let sd = F.sunDir.xyz;
    let q = p + sd * (max(R.vol2.z + 150.0 - hp, 0.0) / max(sd.y, 0.12));
    od += farAt(vec3f(q.x, R.vol2.z + 30.0, q.z)).y * k;
  }
  let T = exp(-od);
  o.shade = vec4f(T, T, T, 1.0);
  return o;
}
`;
export const VOL_MARCH = volMarch(), VOL_SHADOW = volShadow();
