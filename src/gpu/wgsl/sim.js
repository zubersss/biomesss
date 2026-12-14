import { PORTAL_DISK, PORTAL_TALL, PORTAL_SINK, RUSH, AIR_MOTION } from '../../game/powers.js';
import { GUSTS, GUST, gustVelWGSL } from '../../game/gusts.js';
import { TREELOAD, TREE, uCrit } from '../../game/treeload.js';
import { WINDWATER, WW } from '../../game/windwater.js';
import { SHEAR, PROFILE, shearWGSL, speedAt as shearSpeed } from '../../game/shear.js';
import { DOWNBURST, BURST_WGSL, F_PEAK, AT_TEN, DUSTWALL, WALL, BURST } from '../../game/downburst.js';
export { GUSTS, GUST, gustModes } from '../../game/gusts.js';
import { DRIFT, USTAR_PER_U, SNOW_RHO } from '../../game/drift.js';
import { TORNADO_ON, tornadoWGSL } from '../../game/tornado.js';
import { SLOPES as SLOPE_TAN } from '../../game/slopes.js';
import { SLAM_MARK, CRATER } from '../../game/crater.js';
import { PG } from '../../game/powerground.js';
import { AVAL } from '../../game/avalanche.js';
// The simulation: compute shaders that step the shared fields. One step = one thirtieth of a second.
//
// Fields (all over the whole map, one texel per cell). The phone's probe showed that textures of four 32-bit
// floats cost three times what four 16-bit floats cost, so everything is 16-bit except two single-number
// 32-bit fields that must be exact: the depth of the water (a lake has to lie flat) and the height of the land.
//   ground  r32      height of the hard ground (never changes)
//   H       r32      height of the solid surface: ground + sand + snow + ice (written by the sand-and-snow stage)
//   D       r32      water depth (m)
//   V       rgba16   water velocity x, z (m/s), ice thickness (m), water depth again (for drawing)
//   F       rgba16   water leaving the cell each second toward -x, +x, -z, +z (m3/s)
//   L       rgba16   sand, snow, fallen leaves, ash (depths in m; small additions are rounded at random, see dither16)
//   S       rgba16   wetness 0..1, temperature (deg C), fuel 0..1, fire 0..1
//   X       rgba16   char 0..1, leaves still on the trees 0..1, glass 0..1, grip on loose sand
// Every stage reads the fields as they were at the start of the step and writes new copies; the copies swap
// at the end. Quantities that two stages must agree on (how much snow melted, how much water soaked in) are
// computed by the same function from the same old values in both.

export const SIM_HEAD = 48;
export const FINE_N = 512, FINE_CELL = 0.25;
// (the far grass's four lanes, `flora4`, come last: SIM_FAR is where they start)
export const SIM_FAR = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16 + 16 + 32 + 12 + 32 + 4 + 8 + 4 + 4 + 4 + 16 + 4;
export const SIM_SPLASH = SIM_FAR + 16;                                                   // and `splash` (from build 1064)
export const SIM_CFD = SIM_SPLASH + 8;                                                    // and `cfd`
export const SIM_WHIRLGO = SIM_CFD + 4;                                                   // and `whirlGo` (round W12)
export const SIM_CRATER = SIM_WHIRLGO + 16;                                               // and `crater`
export const SIM_FLOATS = SIM_CRATER + 8;
export const SIM_FOGS = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16 + 16 + 32 + 12;        // where `fogs` starts
export const SIM_MORE = SIM_FOGS + 32;                                                    // and `more`
export const SIM_PORTAL = SIM_MORE + 4;                                                   // and `portal`
export const SIM_DRIFT = SIM_PORTAL + 8;                                                  // and `drift`
export const SIM_WORLD = SIM_DRIFT + 4;                                                   // and `world`
export const SIM_REST = SIM_WORLD + 4;                                                    // and `rest`
export const SIM_STORMS = SIM_REST + 4;                                                   // and `storms`
export const SIM_FALLS = SIM_STORMS + 16;                                                 // and `falls`
// the slots of world.sky.storms and the numbers in each (game/powers.js STORM_SLOTS, STORM_FLOATS: tested equal)
export const STORM_SLOTS = 4, STORM_FLOATS = 12;
export const SIM_FLORA = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16 + 16 + 32;      // where `flora` starts
export const SIM_STREAMS = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16 + 16;      // where `streams` starts
export const SIM_WHIRLS = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16 + 16;      // where `whirls` starts
export const SIM_EXTRA = SIM_HEAD + 8 * 12 + 4 * 4 + 4 * 4 + 16;       // where `extra` starts
export const CENSUS_SLOTS = 32;
export const PROBES = 4, PROBE_FLOATS = 16;
// ?impact=0 keeps the build 1124 response, independently of ?sand=0.
export const IMPACTS = typeof location === 'undefined' || new URLSearchParams(location.search).get('impact') !== '0';
// ?liquid=0 for the water of build 1125. The solver's volume, outflow caps and ice exchange stay its own.
export const LIQUIDS = typeof location === 'undefined' || new URLSearchParams(location.search).get('liquid') !== '0';
// ?plants=0 restores build 1127. Leaves, broken twigs and petals share the existing pool.
// ?memory=0 builds the shaders before the ground's memory round (craters, game/crater.js; the desert's pickup, the
// sheet's slump and the window's rim; lifted water moved by sides): the Slam presses its old hollow again.
export const MEMORY = typeof location === 'undefined' || new URLSearchParams(location.search).get('memory') !== '0';
export const CRATERS = MEMORY;
// ?avalanche=0 builds the snow's slides before round G6 (game/avalanche.js: release and a dense flow)
export const AVALANCHE = typeof location === 'undefined' || new URLSearchParams(location.search).get('avalanche') !== '0';
// ?wetsand=0 builds the sand's grip before the wet-sand slide law (round G4w; the fine helper's prints and mud use the
// same switch: game/wetsand.js on its branch)
export const WETSAND = typeof location === 'undefined' || new URLSearchParams(location.search).get('wetsand') !== '0';
// ?powerground=0 builds the ground before round G4 (what the powers leave on the ground: game/powerground.js)
export const POWERGROUND = typeof location === 'undefined' || new URLSearchParams(location.search).get('powerground') !== '0';
// ?slopes=0 builds the ground state before round G3 (the earth the powers moved does not slump: game/slopes.js)
export const SLOPES = typeof location === 'undefined' || new URLSearchParams(location.search).get('slopes') !== '0';
// ?drift=0 builds the sand and snow's pickup as before round G2 (Owen's flux, game/drift.js)
export const DRIFTS = typeof location === 'undefined' || new URLSearchParams(location.search).get('drift') !== '0';
const f32s = x => { const t = String(x); return /[.e]/.test(t) ? t : t + '.0'; };
export const PLANT_MOTION = typeof location === 'undefined' || new URLSearchParams(location.search).get('plants') !== '0';
// The shape of one running ring, shared by the existing shock sum and the stages that already have a
// brush in hand. Keep it inline in the sum so the big sand and ground stages compile as before.
// (a stage that runs every 2nd or 4th frame sees the front only every 5.6 m at the phone's pace, and a band some 3 m
// wide left rings of blasted and untouched sand, grass and crowns. So it takes the whole stretch the front has run since
// that stage's last run, as thin as it is wide, so each cell gets the same push in all as at every frame: until build
// 1145 it was the band where the front is now only. RING_RUN is powers.js RING_SPEED. A stage run every frame sees
// exactly the band it always did)
const RING_BAND = /* wgsl */`
    let rel = q - b.p.xy; let d = length(rel);
    let swept = RING_RUN * U.a.x * (PERIOD - 1.0);
    var band = (1.0 - smoothstep(0.0, 3.2, max(d - b.d.w, 0.0) + max(b.d.w - swept - d, 0.0))) * (3.2 / (3.2 + swept)) * (1.0 - 0.6 * clamp(d / max(b.p.z, 1.0), 0.0, 1.0)) * (1.0 - smoothstep(b.p.z, b.p.z * 1.1, d)) * b.d.z;
    let away = rel / max(d, 0.3);
    if (b.e.w > 0.0) { band *= smoothstep(b.e.w - 0.12, b.e.w + 0.02, dot(away, b.d.xy)); }`;
const SINGLE_RING = IMPACTS ? /* wgsl */`
fn ringForce(b : Brush, q : vec2f) -> vec3f {${RING_BAND}
    return vec3f(away * band, band);
}
` : '';
export const SIM_COMMON = /* wgsl */`
struct Brush {
  p : vec4f,      // x, z, radius, kind (0 none, 1 wind, 2 fire, 3 water, 4 gravity)
  d : vec4f,      // direction x, z, strength, mode
  e : vec4f,      // previous x, z (for strokes), height of the aim point, spare
}
struct Sim {
  a : vec4f,      // dt, time, cell size, cells per side
  b : vec4f,      // sea level, air temperature at sea level, cooling per metre of height, frame number
  wind : vec4f,   // prevailing wind x, z, gustiness, rain everywhere (m/s of water)
  sun : vec4f,    // direction to the sun xyz; 1 while a power is changing gravity somewhere (2: and one of them is a gather)
  sea : vec4f,    // tide offset (m), swell height (m), swell period (s), swell direction (radians)
  cam : vec4f,    // the eye: x, y, z; metres that one pixel spans at one metre away
  camDir : vec4f, // the way it looks: x, y, z; height of the picture in pixels
  sky : vec4f,    // how cloudy the weather is 0..1, humidity 0..1, rain being called down 0..1, its radius (m)
  rainAt : vec4f, // where rain is being called down: x, z; how freely small particles may be born 0..1; 1 while a power makes gravity heavy somewhere
  fine : vec4f,   // the fine window: its first cell x, z now, and where it was last step
  foot : vec4f,   // where the player's feet are: x, z; a foot just put down, how firmly (0 = none); how hard the player stirs water
  c1 : vec4f,     // 1 while the player is on the ground; the player's speed (m/s); how freely big puffs may be born 0..1; width of the picture in pixels
  brushes : array<Brush, 8>,
  sources : array<vec4f, 4>,     // springs: x, z, metres of water per second, radius
  probes : array<vec4f, 4>,      // places the game wants to know about: x, z
  viewProj : mat4x4f,            // the camera, for counting how much of the picture the particles cover
  extra : array<vec4f, 4>,       // [0]: the black hole: x, z, how far it pulls (m), strength 0..1; [1]: radius inside which things are gone,
                                 // its height, how far through its life 0..1, depth of the hole it leaves (m); [2]: the level each spring fills to (0: no limit); [3]: x how readily crowns shed leaves in a calm; y, z, w: 1 while there is a whirl / a driven wind / a lift anywhere
  whirls : array<vec4f, 4>,      // whirls (the wind power held still, and dust devils): x, z, radius, speed of the air (m/s; 0: none)
  streams : array<vec4f, 8>,     // winds a power drives, two entries each: x, z, radius, speed (0: none) | direction x, z, -, -
  flora : vec4f,                 // the flowers drawn one by one: first cell of their square x, z (in flower cells); size of a flower cell (m); half the width of the square they fade out within (m)
  flora2 : vec4f,                // the same for the giant flowers, which have a wider square of bigger cells
  flora3 : vec4f,                // and for the tall grass, which has the finest cells
  fogs : array<vec4f, 8>,        // puffs of fog the mist power has laid: x, z, radius, how thick 0..1 where it touches the ground (0: none;
                                 // below nought: a clearing in a bank of fog)
  more : vec4f,                  // 1 while there is anywhere: x the time power, y a bolt or a ring of force, z bloom, w fog
  portal : array<vec4f, 2>,      // the space power's doorways: entrance x, z, the radius of the disk at its foot that is carried (PORTAL_DISK x
                                 // the doorway's half-width), how far open 0..1 | the entrance's facing, the exit's (yaw); the exit's
                                 // offset from the entrance in whole cells x, z (what falls into the one comes out of the other)
  drift : vec4f,                 // how far the waves over grass and water have travelled (x, z, m) | how far the prevailing wind
                                 // has blown (x, z, m): summed a frame at a time, so a pattern carried by them moves smoothly
                                 // however the wind changes (a product of wind and clock jumps when the wind does)
  world : vec4f,                 // a place that is a world: the window's corner in it (x, z, m); patterns that must stay put
                                 // in the world (where flowers stand, their colours, the grass's) are worked out from x + world.xy
  rest : vec4f,                  // tiles at rest (see REST below): x 1 when the water stages may let dry tiles rest (0: work every
                                 // tile in full this run), y the same for the water flux, z 1 when the ground state may leave the
                                 // marks (G, E) as they are (never while a water brush is held: its flood cuts), w 1 while there is a water brush anywhere + 2 while there is an ice brush
  storms : array<vec4f, 4>,      // where rain is called down (game/powers.js Powers.storms: the three storms, and the Water's
                                 // wide rain): x, z, the radius of its rain (m; no narrower than the air's columns can hold),
                                 // the rain it calls down 0..1 (0: none). Read by the air's two stages only
  falls : vec4f,                 // what falls straight down in each of those four besides (m of water a second, over the
                                 // inner half of its rain radius: the Water's rain, a wide freeze's snow). SKY2D only
  flora4 : array<vec4f, 4>,      // the grass further off, in two rings of bigger cells (GRASS_FAR), two lanes each: first cell of
                                 // the ring's square x, z (in its cells), the middle of the round field it fades out within
                                 // x, z (m) | the middle of the finer grass inside it x, z (m), the radius that one fades out
                                 // within (0: none inside), the radius the ring itself fades out within (m).
                                 // (flora4[1].xy is so the middle of the near grass's round field: its own stage reads it there)
  splash : array<vec4f, 2>,      // splashes (game/splash.js, from build 1064): where something came down into water x, z; how
                                 // big 0..1.2, dying away over a third of a second (0: none); its radius (m)
  cfd : vec4f,                   // the wind blowing now against the place's own, which a world's baked terrain wind was worked
                                 // out for: x, y the cosine and sine of the turn from that to this; z how much stronger it
                                 // blows now; w how far the baked flow still holds (1 near its own heading, 0 when the wind
                                 // has turned a right angle or more). Read where the baked wind is (WIND, CLOUD_BODY)
  whirlGo : array<vec4f, 4>,     // how each of the whirls goes over the ground (round W12, game/tornado.js): x, z (m/s); 1 when it
                                 // goes by itself (a tornado sent), its air going with it; 0 for one held still or a dust devil
${CRATERS ? `  crater : array<vec4f, 2>,      // a crater being dug (game/crater.js): x, z, its radius R (m), - | the floor below the land and
                                 // the rim's crest above it (m), the shape's raised part summed over the cells (m), which pass
                                 // runs this step (1 the ground state's bowl, 2 the sand and snow's, 4 and 8 their lips: see
                                 // Sim._craterLanes)` : ''}
}
// The baked terrain wind turned to the wind blowing now and scaled to its strength
fn cfdTurn(v : vec2f) -> vec2f { return vec2f(v.x * U.cfd.x - v.y * U.cfd.y, v.x * U.cfd.y + v.y * U.cfd.x) * U.cfd.z; }
@group(0) @binding(0) var<uniform> U : Sim;

const G0 = 9.81;
// (the most sideways pull water feels from a gravity power, m/s2: it stands no steeper than WATER_PULL / G0)
const WATER_PULL = 2.5;
// A stage that runs every 2nd or 4th frame advances its fields by that many steps at once.
const PERIOD = STAGE_PERIOD;
const RING_RUN = 42.0;
// How fast time runs at the cell (or particle) being worked on: 1 normally; the time power slows it, stops it or
// hurries it. Each stage sets it for its cell before anything else (see timeAt); what moves from one cell to the
// next is worked out at the side the two share instead, with baseDt, so that nothing is made or lost.
var<private> TS : f32 = 1.0;
fn stepDt() -> f32 { return U.a.x * PERIOD * TS; }
fn baseDt() -> f32 { return U.a.x * PERIOD; }
fn cellPos(p : vec2i) -> vec2f { return (vec2f(p) + 0.5) * U.a.z; }

// Distance from point q to the stroke of a brush (a segment from its previous to its present position).
fn strokeDist(b : Brush, q : vec2f) -> f32 {
  let a = b.e.xy; let ab = b.p.xy - a;
  let t = clamp(dot(q - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return distance(q, a + ab * t);
}
fn falloff(d : f32, r : f32) -> f32 { let x = clamp(1.0 - d / max(r, 0.01), 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
// How strongly a power acts at distance d from the middle of its area of radius r: full over the inner half,
// easing to nothing at the rim (so the ring drawn on the ground is where it ends).
fn areaOf(d : f32, r : f32) -> f32 { return 1.0 - smoothstep(0.5, 1.0, d / max(r, 0.01)); }
// A last guard: a value that is not a number (or is infinite) is replaced. (It tests the bits: a compiler may
// assume that a number always equals itself and drop a plainer test.)
fn finiteOr(x : f32, d : f32) -> f32 { return select(d, x, (bitcast<u32>(x) & 0x7f800000u) != 0x7f800000u); }
// A whirl's air at a spot. Most whirls are far too small for the wind's own grid (12 m to a cell) to hold, so
// everything that feels the wind adds this to it. Returns: sideways velocity x, z (round the middle, fastest a
// third of the way out, and drawing in); the updraft (m/s); how far inside the core 0..1.
// (drawIn: 1 to include the air drawn toward the middle, 0 for the turning alone, which neither piles the air up
// nor thins it, so that what the air carries can be moved by it without any being made or lost.)
${TORNADO_ON ? `// (round W12, game/tornado.js: the swirl is Burgers-Rott's, fastest where it always was, a third of the way out; the
// air runs in at 22 degrees across it and goes up the core as fast as what runs in; a whirl that goes by itself
// carries its air along: its ground speed, go.xy, in place of the weather's wind over its area)
${tornadoWGSL()}
fn oneWhirl(q : vec2f, c : vec2f, R : f32, speed : f32, drawIn : f32, go : vec4f) -> vec4f {
  let r = q - c; let d = length(r); let f = areaOf(d, R);
  if (f <= 0.0) { return vec4f(0.0); }
  let rn = r / max(d, 0.3);
  let pr = whirlProfile(d, R, speed);
  let core = (1.0 - smoothstep(0.1, 0.7, d / R)) * f;
  let carry = (go.xy - U.wind.xy) * go.z * drawIn;
  return vec4f((vec2f(-rn.y, rn.x) * pr.x - rn * pr.y * drawIn + carry) * f, pr.z * f, core * clamp(speed / 30.0, 0.0, 1.5));
}` : `fn oneWhirl(q : vec2f, c : vec2f, R : f32, speed : f32, drawIn : f32, go : vec4f) -> vec4f {
  let r = q - c; let d = length(r); let f = areaOf(d, R);
  if (f <= 0.0) { return vec4f(0.0); }
  let rn = r / max(d, 0.3);
  let x = d / max(R * 0.33, 0.5);
  let swirl = speed * x / (0.5 + 0.5 * x * x);
  let core = (1.0 - smoothstep(0.1, 0.7, d / R)) * f;
  return vec4f((vec2f(-rn.y, rn.x) * swirl - rn * swirl * 0.4 * drawIn) * f, speed * 0.5 * core, core * clamp(speed / 30.0, 0.0, 1.5));
}`}
fn whirlAt(q : vec2f, drawIn : f32) -> vec4f {
  var v = vec4f(0.0);
  if (U.extra[3].y <= 0.0) { return v; }          // (no whirl anywhere: nothing to work out)
  for (var i = 0; i < 4; i++) { let w = U.whirls[i]; if (w.w > 0.0) { v += oneWhirl(q, w.xy, w.z, w.w, drawIn, U.whirlGo[i]); } }
  return v;
}
// The wind a power drives, at a spot (most such winds are far smaller than the wind grid's 12 m cells, so, like the
// whirls, they are worked out wherever wind is felt). Inside a stream's area the air is brought to the stream's speed
// and direction. Where streams overlap, each counts by how firmly it holds there; what they cancel of each other
// does not vanish: it goes up, and churns (a wall of rising air where two winds meet head on).
struct PWind { v : vec2f, up : f32, clash : f32, hold : f32 }
${DOWNBURST ? BURST_WGSL : ''}
// (z: the height the power's wind is wanted at, m: a downburst's outflow is strongest some 30 m up; powerWind: at
// the grid's 10 m)
fn powerWind(q : vec2f, field : vec2f) -> PWind { return powerWindZ(q, field, 10.0); }
fn powerWindZ(q : vec2f, field : vec2f, z : f32) -> PWind {
  if (U.extra[3].z <= 0.0) { return PWind(field, 0.0, 0.0, 0.0); }      // (no driven wind anywhere)
  var S = vec2f(0.0); var F = 0.0; var M = 0.0;
  for (var i = 0; i < 4; i++) {
    let a = U.streams[i * 2]; if (a.w <= 0.0) { continue; }
    let f = areaOf(distance(q, a.xy), a.z);
    if (f <= 0.0) { continue; }
    ${DOWNBURST ? `// (round W10: a stream whose last lane holds a radius is a storm's downburst: its air runs straight out from its
    // middle as fast as game/downburst.js has it there, still under the column, strongest just outside it)
    let e = U.streams[i * 2 + 1];
    if (e.w > 0.0) { let r = q - a.xy; let d = length(r); let ub = burstAt(d, e.w, a.w, z); S += r / max(d, 0.5) * (ub * f); F += f; M += ub * f; continue; }` : ''}
    S += U.streams[i * 2 + 1].xy * (a.w * f); F += f; M += a.w * f;
  }
  var o : PWind; o.v = field; o.up = 0.0; o.clash = 0.0; o.hold = 0.0;
  if (F > 0.0) {
    let hold = min(F, 1.0); o.hold = hold;
    // against the wind that is already there it has to fight too
    let mean = S / F; let ml = length(mean);
    let against = max(-dot(field, mean) / max(ml, 0.1), 0.0) * (1.0 - hold) * hold * 2.0;
    o.clash = ((M - length(S)) / F) * hold + against;
    o.v = mix(field, mean, hold);
    o.up = o.clash * 0.55;
    let t = U.a.y;
    o.v += vec2f(vnoise(q / 6.0 + vec2f(t * 1.7, 0.0)) - 0.5, vnoise(q / 6.0 + vec2f(3.1, t * 1.9)) - 0.5) * o.clash * 1.5;
  }
  return o;
}
// How far a sideways pull of gravity lays a stem over (1: its tip as far out as it is tall), no further than flat.
fn pullLean(gr : vec4f) -> vec2f { let v = vec2f(gr.y, gr.w) * 0.02; let l = length(v); return v * min(1.0, 1.25 / max(l, 0.001)); }
// How far a gather pulls from (m). Its brush's last number is how long it has been held past its full strength,
// 0..1 (powers.js: its might): let go at once it reaches a third past its area, as it always did; held, twice as far
// again. Everything that asks where a gather acts asks here, so that all agree.
fn gatherReach(b : Brush) -> f32 { return b.p.z * (1.3 + 1.3 * clamp(b.e.w, 0.0, 1.0)); }
// The middle of a gather, where the pulls from all sides meet: x: the share of the water standing there that is
// drawn up into the air this step; y: how high (m) what hangs in the air there is held. Both grow with how long the
// gather has been held (none before that: a gather just begun only draws things along the ground), and both ease
// out from the middle to nothing at half the area, so that what is let go comes down as a mound and not a block.
fn gatherCore(q : vec2f) -> vec2f {
  var o = vec2f(0.0);
  if (U.sun.w < 1.5) { return o; }                 // (no gather anywhere)
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0 || b.d.w < 1.5 || b.d.w > 2.5 || b.e.w <= 0.0 || b.d.z <= 0.0) { continue; }
    let m = clamp(b.e.w, 0.0, 1.0);
    let c = 1.0 - smoothstep(0.1, 0.5, distance(q, b.p.xy) / max(b.p.z, 0.5));
    o = max(o, vec2f(c * m, c * smoothstep(0.0, 0.3, m) * clamp(b.p.z * 0.5, 3.0, 16.0)));
  }
  return vec2f(clamp(o.x * stepDt() * 0.9, 0.0, 0.3), o.y);
}
// Gravity as the powers have it at a spot: x: how strong and which way up (1 normal, 0 weightless, below nought it
// lifts); y, w: a sideways pull x, z (m/s2). Worked out from the powers themselves.
fn gravityWant(q : vec2f) -> vec4f {
  var want = vec4f(1.0, 0.0, 0.0, 0.0);
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0) { continue; }
    let d = distance(q, b.p.xy); let f = areaOf(d, b.p.z);
    if (b.d.w > 2.5) {                                              // pulled one way: b.d.xy sideways (m/s2), b.e.w up (-) or down (+)
      want = vec4f(want.x + b.e.w * b.d.z * f, want.y + b.d.x * f, want.z, want.w + b.d.y * f);
      continue;
    }
    if (b.d.w < 0.5) { want.x -= b.d.z * f; }                       // lighter (enough of it lifts)
    else if (b.d.w < 1.5) { want.x += b.d.z * f; }                  // heavier
    else {
      // gathered to a point: all round, a hard pull along the ground toward the middle (strongest part-way in, and
      // dying away toward the middle, where the pulls from all sides meet and cancel). What arrives keeps its
      // weight, so it heaps up as loose stuff does: a cone at its own angle of rest, not a spire
      // The longer it is held the further it reaches (gatherReach: from 1.3 times its area out to 2.6 times), and
      // what it draws turns about the middle as it comes in, more the longer it has been held: sand runs in curved
      // arms, water as a slow whirlpool, what flies circles
      let r = b.p.xy - q; let m = clamp(b.e.w, 0.0, 1.0);
      let ring = areaOf(d, gatherReach(b)) * smoothstep(0.05, 0.4, d / max(b.p.z, 0.01));
      let rn = r / max(d, 0.5);
      let side = (rn + vec2f(rn.y, -rn.x) * (0.1 + 0.25 * m)) * b.d.z * ring;
      want = vec4f(want.x, want.y + side.x, want.z, want.w + side.y);
    }
  }
  // the black hole: a pull toward it over its whole reach, far harder than any other, and gravity upside down near it
  let bh = U.extra[0];
  if (bh.w > 0.0) {
    let r = bh.xy - q; let d = length(r); let k = clamp(1.0 - d / bh.z, 0.0, 1.0);
    // (what falls in turns as it falls, faster the nearer: sand runs in spiral arms, water as a whirlpool)
    // (150 m/s2 at its heart, falling off evenly to nothing at its reach: at every distance harder than the hardest
    // gather held to the full, which pulls 75 m/s2 out to 65 m and nothing beyond 130 m; see HOLE in powers.js)
    let side = (r + vec2f(r.y, -r.x) * 0.4 * smoothstep(0.15, 0.6, k)) / max(d, 0.5) * 150.0 * bh.w * k * smoothstep(0.0, 4.0, d);
    // (upside down only within about 7 m of it, whatever its reach)
    want = vec4f(want.x - 3.2 * bh.w * (1.0 - smoothstep(2.3, 11.5, d)), want.y + side.x, want.z, want.w + side.y);
  }
  return want;
}
// Gravity at a spot. While a power is changing it, it is worked out exactly here (the gravity field has 12 m cells:
// a lift or a gather a few metres wide fell between them and did nothing); otherwise the field's value stands
// (it carries the easing back to normal after a power is let go).
fn gravityAt(q : vec2f, field : vec4f) -> vec4f {
  if (U.sun.w > 0.5) { return gravityWant(q); }
  return field;
}
// How hard driven winds are clashing at a spot (m/s of wind that cancels), from the winds alone.
fn streamClash(q : vec2f) -> f32 {
  if (U.extra[3].z <= 0.0) { return 0.0; }
  var S = vec2f(0.0); var F = 0.0; var M = 0.0;
  for (var i = 0; i < 4; i++) {
    let a = U.streams[i * 2]; if (a.w <= 0.0) { continue; }
    let f = areaOf(distance(q, a.xy), a.z);
    S += U.streams[i * 2 + 1].xy * (a.w * f); F += f; M += a.w * f;
  }
  if (F <= 0.0) { return 0.0; }
  return (M - length(S)) / F * min(F, 1.0);
}
// Part of the water under clashing winds that is thrown up into the air this step.
fn clashLiftOf(q : vec2f) -> f32 { return clamp(streamClash(q) * stepDt() * 0.02, 0.0, 0.25); }
// Gravity turned upward by the lift: x: how hard it lifts here (g); y: how far the ground itself heaves up here (m):
// bedrock does not float, so only a little: a low swell over the area, under a metre, cracked (what is loose on it
// is what the lift carries up).
fn lightAt(q : vec2f) -> vec2f {
  var o = vec2f(0.0);
  if (U.extra[3].w <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0 || b.d.w < 2.5 || b.e.w >= 0.0) { continue; }
    let R = max(b.p.z, 0.5); let x = distance(q, b.p.xy) / R;
    if (x >= 1.0) { continue; }
    let dome = (1.0 - x * x) * (1.0 - x * x);
    let cap = clamp(R * 0.05, 0.25, 0.8);
    o = max(o, vec2f(-b.e.w * b.d.z * (1.0 - smoothstep(0.5, 1.0, x)), cap * dome));
  }
  return o;
}
// Gravity made heavy by a power, read from the power itself (the gravity field is too coarse for a small crater):
${CRATERS ? `// x: how hard it bears down here, in g beyond normal; y: the same just outside its rim (where the ground is pushed up);
// z, w: the same without the slams (with the craters, a slam's hollow is the crater it digs: game/crater.js).
fn heavyAt(q : vec2f) -> vec4f {
  var h = vec4f(0.0);
  if (U.rainAt.w <= 0.0) { return h; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0) { continue; }
    var s = 0.0;
    let slam = b.d.w > 0.5 && b.d.w < 1.5 && b.e.w > ${f32s(SLAM_MARK * 0.5)};      // (the Slam's own pulse: game/crater.js SLAM_MARK)
    if (b.d.w > 0.5 && b.d.w < 1.5) { s = b.d.z; } else if (b.d.w > 2.5) { s = max(b.e.w, 0.0) * b.d.z; }
    if (s <= 0.0) { continue; }
    let d = distance(q, b.p.xy) / max(b.p.z, 0.01);
    let o = vec2f(s * (1.0 - smoothstep(0.5, 1.0, d)), s * smoothstep(0.8, 1.05, d) * (1.0 - smoothstep(1.05, 1.5, d)));
    h += vec4f(o, select(o, vec2f(0.0), slam${CRATERS ? '' : ' && false'}));
  }
  return min(h, vec4f(5.5));          // (slams tapped one on another do not add up without end)
}
` : `// x: how hard it bears down here, in g beyond normal; y: the same just outside its rim (where the ground is pushed up).
fn heavyAt(q : vec2f) -> vec2f {
  var h = vec2f(0.0);
  if (U.rainAt.w <= 0.0) { return h; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0) { continue; }
    var s = 0.0;
    if (b.d.w > 0.5 && b.d.w < 1.5) { s = b.d.z; } else if (b.d.w > 2.5) { s = max(b.e.w, 0.0) * b.d.z; }
    if (s <= 0.0) { continue; }
    let d = distance(q, b.p.xy) / max(b.p.z, 0.01);
    h += vec2f(s * (1.0 - smoothstep(0.5, 1.0, d)), s * smoothstep(0.8, 1.05, d) * (1.0 - smoothstep(1.05, 1.5, d)));
  }
  return min(h, vec2f(5.5));          // (slams tapped one on another do not add up without end)
}
`}// Ice broken up by heavy gravity this step (m of ice): it lies where it was, as rubble.
// (a ring of force or a bolt breaks it too, and a lift prises it loose)
fn shatterOf(q : vec2f, ice : f32) -> f32 {
  if (ice <= 0.0) { return 0.0; }
  let hit = heavyAt(q).x - 0.8 + 3.0 * shockAt(q).z + 2.0 * strikeAt(q) + 0.5 * lightAt(q).x;
  return ice * clamp(hit * stepDt() * 2.5, 0.0, 0.6);
}
// The black hole: the share of whatever lies or stands at a spot that it swallows this step. Water within three
// times its heart and 3 m; loose stuff (sand, snow, leaves, ash, what hangs in the air) within four times and 6 m, and
// faster: its pull drags the sand of the land round it in faster than the old reach swallowed it, so it piled up in a
// ring round the pit (the investigator "gravity and clouds", round 3: 10 s on the dunes, the sand within 50 m 22995 ->
// 40157 m3, within 100 m 90435 -> 105774; nothing went; the owner: "make the blackhole more powerful alot more").
// (Water as it was: by the sea a wider mouth would drain it as fast as it ran in.)
fn swallowOf(q : vec2f, loose : bool) -> f32 {
  let h = U.extra[0]; if (h.w <= 0.0) { return 0.0; }
  let r = select(U.extra[1].x * 3.0 + 3.0, U.extra[1].x * 4.0 + 6.0, loose);
  return clamp(stepDt() * select(5.0, 9.0, loose) * h.w * (1.0 - distance(q, h.xy) / r), 0.0, 0.5);
}
// The black hole: how hard it tears out what grows at a spot, 0..1. Over its life it tears out everything within
// a little over half its reach (some 75 m), and thins what stands further off.
fn holeRip(q : vec2f) -> f32 {
  let h = U.extra[0]; if (h.w <= 0.0) { return 0.0; }
  return h.w * pow(clamp(1.0 - distance(q, h.xy) / max(h.z, 1.0), 0.0, 1.0), 2.5);
}
// Part of the water under a whirl that it draws up into the air this step (a waterspout).
fn spoutOf(q : vec2f) -> f32 { return clamp(whirlAt(q, 0.0).w * stepDt() * 0.5, 0.0, 0.3); }

// ---- the newer powers, read from the powers themselves wherever they act (like the lift and the crush)
// Time as the time power has it at a spot: x how fast it runs (1 normally; under 1 slowed or stopped, over 1
// hurried), y how hard the spot is being drawn back to how it was when the map was made (rewound) 0..1.
// (A brush's strength is how much it changes time, so that one fading away fades back to normal speed.)
fn timeAt(q : vec2f) -> vec2f {
  var o = vec2f(1.0, 0.0);
  if (U.more.x <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 16.0 || b.d.z <= 0.0) { continue; }
    let f = areaOf(distance(q, b.p.xy), b.p.z) * select(1.0, step(0.0, dot(q - b.p.xy, b.d.xy)), dot(b.d.xy, b.d.xy) > 0.0);
    if (f <= 0.0) { continue; }
    if (b.d.w < 0.5 || b.d.w > 2.5) { o.x *= 1.0 - min(b.d.z, 0.99) * f; }      // slowed, or stopped
    else if (b.d.w < 1.5) { o.x = max(o.x, 1.0 + min(b.d.z, ${RUSH.sim - 1}.0) * f); }   // hurried (held on, further than the steps can follow: powers.js RUSH)
    else { o.y = max(o.y, min(b.d.z, ${RUSH.back}.0) * f); }                    // rewound (held on, faster: powers.js RUSH)
  }
  return o;
}
// The space power's portals: how far a spot is inside the entrance 0..1 (times how far it is open). What lies or
// flows there falls in; it comes out at the same place in the exit (the cell at the whole-cell offset).
fn portalIn(q : vec2f) -> f32 {
  let a = U.portal[0];
  if (a.w <= 0.0) { return 0.0; }
  return a.w * (1.0 - smoothstep(0.7, 1.0, distance(q, a.xy) / max(a.z, 0.5)));
}
// The cell of the entrance that comes out at cell p of the exit (p itself if p is not in the exit).
fn portalFrom(p : vec2i) -> vec2i { return p - vec2i(i32(U.portal[1].z), i32(U.portal[1].w)); }
// Part of what lies at a spot of the entrance that falls through this step (the same for every layer). Gently:
// about a sixth a second, so that what pours out of the exit can run off and spread instead of stacking.
fn portalTake(q : vec2f) -> f32 { return clamp(baseDt() * 1.1, 0.0, 0.25) * portalIn(q); }
// The air gravity powers move along the ground: heavy air pressed down by a crush or a slam spreads out from under
// it (a downburst); a lift is a rising column that draws air in toward its foot. m/s.
// A gather draws the air in with everything else: a wind toward its middle that turns as it comes (5 m/s for one
// just come to its strength, 12 m/s for one held to the full: enough to raise dust, powder snow and leaves and carry
// them in, to fan a fire and bend its flames inward; not the 30 m/s of a storm, which would strip a dune to the rock
// and hide the land under a sheet of dust), still in the middle, where what it carries is dropped.
fn gravAir(q : vec2f) -> vec2f {
  if (U.rainAt.w <= 0.0 && U.extra[3].w <= 0.0 && U.sun.w < 1.5) { return vec2f(0.0); }
  var v = vec2f(0.0);
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0 || b.d.w < 0.5) { continue; }
    if (b.d.w > 1.5 && b.d.w < 2.5) {
      let m = clamp(b.e.w, 0.0, 1.0); let r = b.p.xy - q; let d = length(r); let rn = r / max(d, 0.5);
      v += (rn + vec2f(rn.y, -rn.x) * 0.5) * b.d.z * (0.15 + 0.01 * m) * areaOf(d, gatherReach(b)) * smoothstep(0.1, 0.6, d / max(b.p.z, 0.5));
      continue;
    }
    let s = select(b.d.z, b.e.w * b.d.z, b.d.w > 2.5); let r = q - b.p.xy; let d = length(r); let R = max(b.p.z, 1.0);
    // (the downburst is strong; the draw of a lift is a gentle breeze in, or it would sweep a dune into its middle)
    v += r / max(d, 0.5) * s * select(0.8, 3.0, s > 0.0) * smoothstep(0.3, 1.0, d / R) * (1.0 - smoothstep(1.0, 2.5, d / R));
  }
  return v;
}
// The air the two holes move: it rushes in at the way in (strongest at the rim) and blows out of the way out,
// carrying dust, leaves and spray with it, m/s.
fn portalWind(q : vec2f) -> vec2f {
  if (U.portal[0].w <= 0.0) { return vec2f(0.0); }
  let r = max(U.portal[0].z, 0.5);
  var v = vec2f(0.0);
  let a = q - U.portal[0].xy; let da = length(a);
  if (da < 2.0 * r && da > 0.01) { v -= a / da * 6.0 * smoothstep(0.0, 0.8, da / r) * (1.0 - smoothstep(1.0, 2.0, da / r)); }
  let b = q - (U.portal[0].xy + U.portal[1].zw * U.a.z); let db = length(b);
  if (db < 2.4 * r && db > 0.01) { v += b / db * 10.0 * smoothstep(0.0, 0.5, db / r) * (1.0 - smoothstep(1.1, 2.4, db / r)); }
  return v * U.portal[0].w;
}

${CRATERS ? `${POWERGROUND ? `// The ground's temperature after a step that, without the ice in its pores, would take it from t0 to t1, with L
// degrees' worth of latent heat in the band of ${PG.band} degree under nought (game/powerground.js thawStep).
fn thawStep(t0 : f32, t1 : f32, L : f32) -> f32 {
  let b = ${f32s(PG.band)};
  // (the enthalpy in degrees: t, plus the latent heat taken in through the band)
  let h0 = t0 + L * clamp((t0 + b) / b, 0.0, 1.0);
  let h1 = h0 + (t1 - t0);
  if (h1 <= -b) { return h1; }
  if (h1 >= L) { return h1 - L; }
  return -b + (h1 + b) / (1.0 + L / b);
}
// How frozen hard damp ground is, 0..1: as much as the band under nought says its pores' ice has formed, with water in
// its pores (wet over 0.15, fully by 0.4), not under water (game/powerground.js frozenOf). For whatever reads the
// ground as wet or as slippery (mud, the foot's grip, drying): frozen ground is neither mud nor wet to dry, and is
// slick as ice (mu about 0.1).
fn frozenOf(t : f32, wet : f32, underWater : f32) -> f32 { return clamp(-t / ${f32s(PG.band)}, 0.0, 1.0) * smoothstep(0.15, 0.4, wet) * (1.0 - underWater); }
` : ''}${AVALANCHE ? `// Round G6 (game/avalanche.js speedStep): the speed of a dense flow h m deep after dt on a slope th (radians, falling
// that way), Voellmy-Salm: u' = g (sin - mu cos) - g u^2 / (xi h). Exact over the step while it gathers speed toward its
// terminal speed; implicit in the drag while it slows.
const AV_UMAX = ${f32s(AVAL.umax)};
fn avSpeed(u : f32, h : f32, th : f32, dt : f32) -> f32 {
  let acc = ${f32s(AVAL.g)} * (sin(th) - ${f32s(AVAL.mu)} * cos(th)); let drag = ${f32s(AVAL.g / AVAL.xi)} / h;
  if (acc > 0.0) { let ut = sqrt(acc / drag); let r = tanh(sqrt(acc * drag) * dt); return ut * (u + ut * r) / (ut + u * r); }
  let v = u + acc * dt; return select(0.0, v / (1.0 + drag * v * dt), v > 0.0);
}
` : ''}// A crater being dug this step (U.crater, game/crater.js craterShape): how the surface changes here (m), below nought
// in the bowl, above it on the lip. A paraboloid from the floor up to the rim's crest at R; outside, what was thrown out
// thins as the cube of the distance, to nothing at the lip's reach. The lip's scale makes the grid's cells hold
// exactly what the bowl lost (worked out on the CPU for this grid: Sim._craterLanes).
fn craterAt(q : vec2f) -> f32 {
  let c = U.crater[0]; let k = U.crater[1];
  let x = distance(q, c.xy) / max(c.z, 0.01);
  if (x < 1.0) { return -k.x + (k.x + k.y) * x * x; }
  if (x >= ${f32s(CRATER.reach)}) { return 0.0; }
  let a3 = ${f32s(1 / CRATER.reach ** 3)};
  return k.y * (1.0 / (x * x * x) - a3) / (1.0 - a3);
}
// The crater is dug in two passes (Sim._craterLanes): the bowl first, each stage adding up what it took out (the
// ground state the earth, the sand and snow stage the snow and sand, in 1/CRATER_FIX m over the cells: groundMem);
// then the lip, everything the shape raises, scaled so that it holds exactly that: the sum over U.crater[1].z, the
// shape's raised part summed over the grid's cells (worked out on the CPU). So whatever lay there, a crush's hollow,
// an older crater, a rewind, sand, the lip holds what the bowl really lost.
const CRATER_FIX = 262144.0;
fn craterLipScale(earth : u32, cover : u32) -> f32 { return (f32(earth) + f32(cover)) / CRATER_FIX / max(U.crater[1].z, 1e-6); }
// (the change a pass makes: the bowl's in the first, the lip's, scaled, in the second)
fn craterPass(dz : f32, dig : bool, lipK : f32) -> f32 { return select(max(dz, 0.0) * lipK, min(dz, 0.0), dig); }
// (the cover of sand and snow from which a lip is laid as that cover, not as earth: both stages ask the same of the
// same old layers, so what one leaves the other does)
const CRATER_COVER = 0.02;
// A cell's layers (sand, snow, leaves, ash) once a crater's change dz is made in them: the snow first and then the
// sand taken out of the bowl (the earth under them is the ground state's), the lip laid as the snow or sand that lies there.
fn craterLay(l : vec4f, dz : f32) -> vec4f {
  if (dz < 0.0) { let tn = min(l.y, -dz); let ts = min(l.x, -dz - tn); return l - vec4f(ts, tn, 0.0, 0.0); }
  if (dz > 0.0 && l.x + l.y >= CRATER_COVER) { return l + select(vec4f(dz, 0.0, 0.0, 0.0), vec4f(0.0, dz, 0.0, 0.0), l.y > 0.02); }
  return l;
}
` : ''}${SLOPES ? `// The steepest the earth the powers move stands (rise over run: 38.7 degrees; game/slopes.js)
const TAN_EARTH = ${f32s(SLOPE_TAN.tan)};
` : ''}// A bolt of lightning striking here, 0..1: its heat is what it does.// A bolt of lightning striking here, 0..1: its heat is what it does.
fn strikeAt(q : vec2f) -> f32 {
  var o = 0.0;
  if (U.more.y <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) { let b = U.brushes[i]; if (b.p.w == 6.0) { o += b.d.z * (1.0 - smoothstep(0.0, b.p.z, distance(q, b.p.xy))); } }
  return o;
}
// Rings of force (a bolt's thunderclap, a blink's arrival): x, y the way they push here (outward) times
// how hard; z how hard the ring bears here 0..1+. A ring is a band about three metres wide running outward; it
// weakens as it goes. A cone covers only its own side.
fn shockAt(q : vec2f) -> vec3f {
  var o = vec3f(0.0);
  if (U.more.y <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 15.0 || b.d.z <= 0.0) { continue; }${RING_BAND}
    o += vec3f(away * band, band);
  }
  return o;
}
// Part of the water lying here that a ring of force throws up this step (the water stage takes exactly this, and the
// sand and snow stage puts it in the air: same function, same old values).
fn splashOf(q : vec2f) -> f32 {
  if (U.more.y <= 0.0) { return 0.0; }
  return clamp(shockAt(q).z * 0.8 * stepDt(), 0.0, 0.4);
}
// How hard bloom works here 0..1 (round over its area; run out a strip the way it is sent).
fn growAt(q : vec2f) -> f32 {
  var o = 0.0;
  if (U.more.z <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) { let b = U.brushes[i]; if (b.p.w == 9.0) { o += b.d.z * areaOf(strokeDist(b, q), b.p.z); } }
  return min(o, 1.0);
}
// How hard Bloom's Overgrowth works here 0..1: its front (a bloom brush of mode 3, game/powers.js OVERGROW) raises
// the grass past anything a map grows (Gr.y: the flowers stage) and smothers a grass fire it runs over (the ground stage).
fn overAt(q : vec2f) -> f32 {
  var o = 0.0;
  if (U.more.z <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) { let b = U.brushes[i]; if (b.p.w == 9.0 && abs(b.d.w - 3.0) < 0.5) { o += b.d.z * areaOf(strokeDist(b, q), b.p.z); } }
  return min(o, 1.0);
}
// How thick the fog the mist power laid is here 0..1. (An entry below nought is a clearing another power has made
// in a bank of fog: it takes out what the bank has there.)
fn fogAt(q : vec2f) -> f32 {
  var o = 0.0;
  if (U.more.w <= 0.0) { return o; }
  for (var i = 0; i < 8; i++) { let f = U.fogs[i]; if (f.w != 0.0) { o += f.w * areaOf(distance(q, f.xy), f.z); } }
  return clamp(o, 0.0, 1.0);
}

// ---- amounts that more than one stage needs (always from the old values)
// Snow that melts this step (m of snow).
fn meltOf(snow : f32, temp : f32) -> f32 { let t = max(temp, 0.0); return min(snow, (0.00004 * t + 0.0000004 * t * t) * stepDt()); }
// How much faster a fire's heat crosses to a neighbour with the wind blowing along m/s from the burning cell toward
// it (below nought: against the wind), in a wind of u m/s. Straight down the wind (1 + 0.07 u)^2, at most 6 times,
// falling off as the eighth power of the cosine away from it (so a corner, at 45 degrees, gets a sixteenth of the
// extra: the fire runs out as a long tongue, not a fat blob); against the wind 1 / (1 + 0.1 u cos) (the back of a
// wind-driven grass fire only creeps). The ground stage's fire spread, round 2. (A CPU copy of the rule, 12 s from a
// small fire: at 22 m/s 45 m ahead, 3 behind, 6 to each side, 4 times as long as wide; at 16 m/s 2.2 times.)
fn fireWind(along : f32, u : f32) -> f32 {
  if (along < 0.0) { return 1.0 / (1.0 - 0.1 * along); }
  let k = 1.0 + 0.07 * u; let c = along / max(u, 0.1); let c2 = c * c; let c4 = c2 * c2;
  return 1.0 + (min(k * k, 6.0) - 1.0) * c4 * c4;
}
// Water that soaks into the ground this step (m).
fn soakOf(depth : f32, wet : f32, sand : f32, ice : f32) -> f32 {
  let sandy = clamp(sand * 2.0, 0.0, 1.0);
  let porous = 0.25 + 0.75 * sandy;
  // (soaked ground still passes water down, slowly: a pool on a dune sinks away over minutes, a flood loses some to its
  // bed. A pond or a lake on soil or rock does not: its bed is sealed with its own silt and it keeps its level. Until
  // build 1145 every built pond sank some 0.2 m an hour this way)
  let seep = 0.00015 * max(sandy, 1.0 - smoothstep(0.05, 0.3, depth));
  return min(depth, (0.0016 * (1.0 - wet) + seep) * porous * stepDt()) * step(ice, 0.02);
}
// Water that freezes (positive) or ice that thaws (negative) this step (m).
fn freezeOf(depth : f32, ice : f32, temp : f32, speed : f32) -> f32 {
  // (ice slows its own growth as it thickens, and running water hardly freezes)
  if (temp < 0.0) { return min(depth, -temp * 0.0025 / (1.0 + 12.0 * ice) * (1.0 - smoothstep(0.15, 0.6, speed)) * stepDt()); }
  return -min(ice, temp * 0.0012 * stepDt());
}
// Water that boils or dries off this step (m).
fn evapOf(depth : f32, temp : f32) -> f32 {
  let boil = max(temp - 100.0, 0.0) * 0.0012;
  // (a puddle dries in minutes, as it always did; open water loses some 7 mm an hour at 20 C, not 9 cm)
  let dry = max(temp, 0.0) * (0.0000001 + 0.0000011 * (1.0 - smoothstep(0.02, 0.2, depth)));
  return min(depth, (boil + dry) * stepDt());
}
// Leaves torn from the crowns this step (fraction of a full crown).
fn stripOf(canopy : f32, u : f32) -> f32 { return canopy * (0.0005 * U.extra[3].x + 0.012 * max(u - 8.0, 0.0)) * stepDt(); }
// Fallen leaves burnt this step (m).
fn burnLeavesOf(leaves : f32, fire : f32) -> f32 { return min(leaves, fire * 0.006 * stepDt()); }
// Part of what lies on the ground that a patch of reversed gravity lifts off this step (0..0.5).
fn liftOf(g : f32) -> f32 { return clamp(-g * stepDt() * 1.5, 0.0, 0.5); }
// Part of what hangs in the air that comes down this step, given how high it hangs.
fn settleOf(loft : f32) -> f32 { return (1.0 - smoothstep(0.3, 1.2, loft)) * clamp(stepDt() * 6.0, 0.0, 1.0); }
fn hash21(q : vec2f) -> f32 { return fract(sin(dot(q, vec2f(127.1, 311.7))) * 43758.5453); }
fn pcg(v : u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
// A random number 0..1 for a cell, different every step and for every k.
fn cellRand(p : vec2i, k : u32) -> f32 { return f32(pcg(u32(p.x) + u32(p.y) * 4099u + u32(U.b.w) * 12289u + k * 977u)) / 4294967296.0; }
// A 16-bit float cannot hold a millimetre added to ten metres: plain rounding would lose every small addition
// (rain, drifting sand). So values are rounded up or down at random, in proportion, and the additions add up
// on average. A value that has not changed is left exactly as it was.
fn dither16(x : f32, r : f32) -> f32 {
  if (x < 0.000062) { return max(x, 0.0); }
  let u = exp2(floor(log2(x)) - 10.0);
  return floor(x / u + r * 0.999) * u;
}
fn vnoise(q : vec2f) -> f32 {
  let i = floor(q); let f = q - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), u.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), u.x), u.y);
}
// Where a map position falls in the sky map (which spans twice the map's width).
fn skyUV(q : vec2f) -> vec2f { return q / (2.0 * U.a.z * U.a.w) + 0.25; }
// Height of the sea at a place and time: tide plus swell.
fn seaAt(q : vec2f) -> f32 {
  let dir = vec2f(cos(U.sea.w), sin(U.sea.w));
  let k = 6.2832 / 95.0;
  return U.b.x + U.sea.x + U.sea.y * sin(dot(q, dir) * k - U.a.y * 6.2832 / max(U.sea.z, 1.0));
}
`;

// ---------------------------------------------------------------------------------------------------------
// Flowers. A field of their own, B, at the map's 3 m cells:
//   B  rgba16  x: how thickly flowers grow here 0..1 (from the map; it only ever goes down: torn out by the black hole)
//              y: how many of their petals they still have 0..1
//              z: scorched 0..1 (up to a half: wilted by heat, dry and brown; beyond: charred)
//              w: frosted 0..1
// The flowers themselves are not stored: where each one stands, which colour it is and how it leans follow from
// numbers worked out from its place, the same in the simulation (which hands the ones near the eye to the picture
// one by one) and in the picture (which paints the far ones onto the ground as dabs). So these few functions are
// shared by both, and use whole-number arithmetic so that both get exactly the same answers.
export const FLORA_GRID = 160, FLORA_TILE = 16, FLORA_CELL = 384 / 872;     // (cells that divide the window's step of 384 m)
// Giant flowers (kinds 1 dandelion, 2 daisy, 3 sunflower; kind 0 is the place's own small flowers) stand one to a
// cell of 1.3 m, in a wider square, and are seen from much further off. Which kind grows where comes from the
// map (`bloomKind`), as a picture of its own that never changes.
export const GIANT_GRID = 128, GIANT_TILE = 16, GIANT_CELL = 384 / 295;
// How tall each giant stands and how wide its head is (m, at size 1): dandelion, daisy, sunflower.
export const GIANT_TALL = [0, 2.6, 2.2, 4.2], GIANT_HEAD = [0, 0.48, 0.60, 0.72];
// Tall grass (the prairie's): a clump to every cell of 0.3 m in a square round the eye; how tall it grows where
// comes from the map (`tall`), in the same never-changing picture as the kinds of flower (its second number).
export const GRASS_GRID = 176, GRASS_TILE = 16, GRASS_CELL = 384 / 872, GRASS_KIND = 4;
// The grass further off: two rings of bigger cells round the near square, a tuft to each cell that stands for all the
// clumps the cell would hold. (Cell sizes divide 384 m, as every lattice that must stay put in the world.)
//   in, out: over how many metres a ring's tufts grow in (as the finer grass inside shrinks away) and shrink away
export const GRASS_FAR = [
  { grid: 96, tile: 8, cell: 384 / 320, lift: 1.05 },      // to about 45 m: a tuft every 1.2 m
  { grid: 104, tile: 8, cell: 384 / 100, lift: 1.12 },     // to about 200 m: a tuft every 3.84 m
];
export const FLORA = /* wgsl */`
fn flPcg(v : u32) -> u32 { let s = v * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
fn flHash(i : vec2i, k : u32) -> f32 { return f32(flPcg((u32(i.x) * 1597334677u) ^ (u32(i.y) * 3812015801u) ^ (k * 2891336453u + 77u))) / 4294967296.0; }
fn flNoise(q : vec2f, k : u32) -> f32 {
  let f = floor(q); let i = vec2i(f); let u0 = q - f; let u = u0 * u0 * (3.0 - 2.0 * u0);
  return mix(mix(flHash(i, k), flHash(i + vec2i(1, 0), k), u.x), mix(flHash(i + vec2i(0, 1), k), flHash(i + vec2i(1, 1), k), u.x), u.y);
}
// Which colours grow where: broad drifts of one colour running into the next. Of a flower's own number 0..1,
// below x it is the first colour, below y the second, else the third.
fn floraTone(q : vec2f) -> vec2f {
  let a = flNoise(q / 17.0, 1u) * 0.6 + flNoise(q / 43.0, 2u) * 0.4;
  let first = 0.08 + 0.84 * smoothstep(0.32, 0.68, a);
  let second = (1.0 - first) * (0.12 + 0.76 * smoothstep(0.32, 0.68, flNoise(q / 25.0, 3u)));
  return vec2f(first, first + second);
}
// Which kind of flower grows at a spot (from the map): 0 the place's small flowers, 1 giant dandelion, 2 giant daisy, 3 sunflower.
// (This needs a picture called tKind where it is used.)
// What it takes to tear at each kind: x: the wind speed above which it loses petals (m/s); y: how fast per m/s over
// that (a dandelion's seeds go in a moderate wind, at once in a storm; a sunflower holds on longest); z: seconds to grow back.
fn floraHold(kind : i32) -> vec3f {
  if (kind == 1) { return vec3f(8.0, 0.06, 60.0); }
  if (kind == 3) { return vec3f(11.0, 0.010, 90.0); }
  return vec3f(9.0, 0.012, 80.0);
}
// How far over a flower leans (as a share of its height, x and z): the wind passes over a field in waves.
// (drift: how far the waves have travelled, summed a frame at a time by the game: one pattern that crosses the whole
// field at the speed of the gusts. Worked out from the local wind and the clock, neighbours drift apart as the game
// runs on, and after a few minutes the waves turn to shimmer.)
fn floraLean(q : vec2f, wnd : vec2f, drift : vec2f) -> vec2f {
  let sp = length(wnd); let dir = wnd / max(sp, 0.01);
  let wave = flNoise((q - drift) / 6.5, 4u) + 0.35 * flNoise((q - drift * 1.6) / 2.1, 5u);
  return dir * (1.0 - exp(-sp * 0.06)) * (0.22 + 0.95 * wave);
}
// The same for the clumps and flowers drawn one by one near the eye, with the gusts made distinct: the wave is
// remapped and squared, so calmer grass lies between patches that bow deep (and catch the light) as they run on with
// the waves; the mean lean is as above. (The ground painted further off keeps the gentle form: its 6.5 m patches seen
// from afar would sparkle.) The remap-and-square idea after 2Retr0/GodotGrass (MIT), written anew.
fn floraLeanNear(q : vec2f, wnd : vec2f, drift : vec2f) -> vec2f {
  let sp = length(wnd); let dir = wnd / max(sp, 0.01);
  let wave = flNoise((q - drift) / 6.5, 4u) + 0.35 * flNoise((q - drift * 1.6) / 2.1, 5u);
  let g = smoothstep(0.35, 1.05, wave);
  return dir * min((1.0 - exp(-sp * 0.06)) * (0.35 + 1.47 * g * g), 0.95);
}
`;

// (the same, with the cell's own time: for stages whose changes all stay in the cell)
const NEIGH_T = /* wgsl */`
  let n = i32(U.a.w); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let m = vec2i(n - 1);
  let pL = max(p + vec2i(-1, 0), vec2i(0)); let pR = min(p + vec2i(1, 0), m);
  let pD = max(p + vec2i(0, -1), vec2i(0)); let pU = min(p + vec2i(0, 1), m);
  let tq = timeAt(cellPos(p)); TS = tq.x;
  let dt = stepDt(); let cell = U.a.z;
`;
const NEIGH = /* wgsl */`
  let n = i32(U.a.w); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let m = vec2i(n - 1);
  let pL = max(p + vec2i(-1, 0), vec2i(0)); let pR = min(p + vec2i(1, 0), m);
  let pD = max(p + vec2i(0, -1), vec2i(0)); let pU = min(p + vec2i(0, 1), m);
  let dt = stepDt(); let cell = U.a.z;
`;

// ---- Tiles at rest. A tile is the 8 x 8 cells one workgroup works. A stage that rests keeps a word per tile in a
// pair of storage buffers (flipped like a field's two copies, by the stage that writes them), and other stages leave
// words for it about what they wrote (warm ground). Where a tile's word says that a run
// would only write what the tile already holds, the run skips its reads, and once both copies of the field hold it,
// its writes too. Everything a skipped tile would have worked out is exactly what is already stored: the physics
// is bit for bit the same (tools/tests/rest-ab.js runs every place with and without rest and compares the fields).
// Water depth's word: 1 every cell of the tile holds no water, no ice and no flow (all stored as +0); 2-6 how many
// runs in a row that has been so (0..3; from 2 on both copies hold it); 8 the tile was skipped (DRY) this run.
// The flux's word: 1-3 how many runs in a row the tile sent nothing (both copies hold zeros from 2 on).
// Ground state's: 1 some cell of the tile is above 0 degrees (snow can melt there, rain is rain, not snow).
const REST = /* wgsl */`
var<workgroup> wgFlag : atomic<u32>;
var<workgroup> wgRain : atomic<u32>;
var<workgroup> wgKeep : u32;
fn restTiles() -> i32 { return (i32(U.a.w) + 7) / 8; }
// The rectangle the middles of a tile's cells span (m).
fn tileLo(t : vec2i) -> vec2f { return (vec2f(t * 8) + 0.5) * U.a.z; }
fn tileHi(t : vec2i) -> vec2f { return (vec2f(min(t * 8 + 7, vec2i(i32(U.a.w) - 1))) + 0.5) * U.a.z; }
// Whether a circle of radius r round c reaches any of the rectangle lo..hi (with a cell to spare).
fn restNear(c : vec2f, r : f32, lo : vec2f, hi : vec2f) -> bool {
  return distance(clamp(c, lo, hi), c) < max(r, 0.01) + U.a.z;
}
`;

// Stage 1 of the water: how much leaves each cell toward each neighbour ("pipes" between columns of water).
// Water is pushed by the difference in surface height, only as deep as the column stands above the lip
// between the two cells, so it pools behind a rim and spills over the lowest point of it.
export const WATER_FLUX = /* wgsl */`
${SIM_COMMON}${SINGLE_RING}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tF : texture_2d<f32>;
@group(1) @binding(4) var tGrav : texture_2d<f32>;
@group(1) @binding(5) var tWind : texture_2d<f32>;
@group(1) @binding(6) var sLin : sampler;
@group(1) @binding(7) var oF : texture_storage_2d<rgba16float, write>;
@group(1) @binding(8) var<storage, read> wWater : array<u32>;      // water depth's tile words, as its last run left the water
@group(1) @binding(9) var<storage, read> wOld : array<u32>;        // this stage's own, from its last run
@group(1) @binding(10) var<storage, read_write> wNew : array<u32>;
${REST}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u, @builtin(workgroup_id) wid : vec3u, @builtin(local_invocation_index) li : u32) {
  let ti = i32(wid.y) * restTiles() + i32(wid.x);
  // a tile without a drop of water sends nothing anywhere (each cell would stop at the first test of fluxCell)
  let dry = (wWater[ti] & 1u) != 0u; let rest = U.rest.y > 0.5;
  let streak = wOld[ti] & 3u;
  if (rest && dry) {
    let p = vec2i(id.xy); let n = i32(U.a.w);
    if (streak < 2u && p.x < n && p.y < n) { textureStore(oF, p, vec4f(0.0)); }
  } else { fluxCell(id); }
  if (li == 0u) { wNew[ti] = select(0u, select(1u, min(streak + 1u, 3u), rest), dry); }
}

fn fluxCell(id : vec3u) {
  ${NEIGH}
  let d0 = textureLoad(tD, p, 0).r;
  if (d0 <= 0.0) { textureStore(oF, p, vec4f(0.0)); return; }
  let v0 = textureLoad(tV, p, 0);
  let dn = vec4f(textureLoad(tD, pL, 0).r, textureLoad(tD, pR, 0).r, textureLoad(tD, pD, 0).r, textureLoad(tD, pU, 0).r);
  let s0 = textureLoad(tH, p, 0).r;
  let sn = vec4f(textureLoad(tH, pL, 0).r, textureLoad(tH, pR, 0).r, textureLoad(tH, pD, 0).r, textureLoad(tH, pU, 0).r);
  let h0 = s0 + d0;
  let uv = (vec2f(p) + 0.5) / f32(n);
  let grav = gravityAt(cellPos(p), textureSampleLevel(tGrav, sLin, uv, 0.0));
  let pwf = powerWind(cellPos(p), textureSampleLevel(tWind, sLin, uv, 0.0).xy); let whw = whirlAt(cellPos(p), 1.0).xy;
  let wnd = pwf.v + whw;
  // (reversed gravity: the water floats, and is taken up into the air (liftOf, next stage). It does not run uphill
  // toward the highest water round it, as it once did: that fed every bump from its neighbours, the smallest bumps
  // fastest, and a lifted pond broke into one-cell spires. A tenth of its weight is kept, so that it stays one smooth
  // sheet while it goes)
  // (and no heavier than the step can carry: a wave on water d deep runs at sqrt(g d), and one that crosses much more
  // than half a cell a step overshoots, each cell over and under its neighbours in turn; a crush's heavy gravity broke
  // a pond into lone spikes so (tools/tests/water-spikes.js). Normal gravity is under this bound in water up to some
  // 70 m deep when the water runs every other frame, 300 m when every frame)
  let dDeep = max(d0, max(max(dn.x, dn.y), max(dn.z, dn.w)));
  let g = min(G0 * max(grav.x, 0.1), pow(0.6 * cell / max(dt, 1e-4), 2.0) / max(dDeep, 0.05));
  let dh = vec4f(h0) - (sn + dn);
  // the part of this column that stands above the lip toward each neighbour
  let dflow = clamp(vec4f(h0) - max(vec4f(s0), sn), vec4f(0.0), vec4f(d0));
  // sideways pushes: the pull of a gravity point on the whole column, and the wind dragging on the surface. The pull
  // is bounded for water (WATER_PULL): water stands at the slope its pull makes, and a gather's tens of m/s2 stood a
  // pond up in a mound with cliffs 7 m a cell (tools/tests/water-spikes.js); now it leans into a low swell and runs
  // in as a whirl
  let gpl = length(grav.yw);
  var side = grav.yw * (min(1.0, WATER_PULL / max(gpl, 1e-4)) * d0);
  // the wind's drag on the surface. A breeze drags lightly (the plain air's stress is a hundred times what it is on a
  // real lake, so a breeze is still seen to set the water drifting), the wind power and a whirl as hard as ever. It
  // acts only on the water that stands above the lip toward each side: until build 1145 it pushed on every side, the
  // wind's push alone had nothing to stand against at a dry bank, and a breeze pumped a lake up and over its lee shore
  ${WINDWATER ? `// (round W8, game/windwater.js: the honest stress tau / rho_w = 1.2e-3 Cd U2, Cd = (0.8 + 0.065 U) 1e-3 (Wu 1982),
  // and a power's stream or whirl presses ${WW.kStream} times as hard, so it is seen to shove the water aside. Only
  // the power's: a dust devil (whirls 1 and 2) is nature's and presses as its wind does: the review of W6-W8)
  let uw = length(wnd);
  let w0 = U.whirls[0]; let w3 = U.whirls[3]; let cq = cellPos(p);
  let mine = max(select(0.0, areaOf(distance(cq, w0.xy), w0.z), w0.w > 0.0), select(0.0, areaOf(distance(cq, w3.xy), w3.z), w3.w > 0.0));
  let cdw = ${WW.rhoRatio.toExponential(3)} * (0.8 + 0.065 * uw) * 1e-3 * mix(1.0, ${WW.kStream.toFixed(1)}, max(pwf.hold, smoothstep(2.0, 8.0, length(whw)) * mine));` : `let cdw = mix(0.0002, 0.006, max(pwf.hold, smoothstep(2.0, 8.0, length(whw))));`}
  let wst = wnd * length(wnd) * cdw;
  let lip = min(dflow / max(d0, 1e-4), vec4f(1.0));
  // the water power sends what it pours (and what is already there) the way it is pointed
  let q = cellPos(p); var hpush = vec2f(0.0);
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w == 3.0 && dot(b.d.xy, b.d.xy) > 0.01) { side += b.d.xy * 24.0 * min(d0, 1.5) * areaOf(strokeDist(b, q), b.p.z * 1.6); }
    // poured water lands with speed: it spreads out from where it falls as a running sheet (and what comes out of
    // a portal rushes out of it)
    if (b.p.w == 3.0 && dot(b.d.xy, b.d.xy) <= 0.01) { let r = q - b.p.xy; let dr = length(r);
      side += r / max(dr, 0.5) * 9.0 * clamp(b.e.w, 0.3, 1.0) * min(d0, 1.0) * areaOf(dr, b.p.z * 1.3) * smoothstep(0.0, 0.4 * b.p.z, dr); }
    // heavy gravity presses the water out from under it
    ${IMPACTS ? `// A travelling front also pushes the surface out, under the very same stability cap below.
    if (b.p.w == 15.0 && b.d.z > 0.0 && v0.z < 0.02) { hpush += ringForce(b, q).xy * (12.0 * min(d0, 1.0)); }` : ''}
    if (b.p.w == 4.0 && ((b.d.w > 0.5 && b.d.w < 1.5) || (b.d.w > 2.5 && b.e.w > 0.0))) { let r = q - b.p.xy; hpush += r / max(length(r), 0.5) * b.d.z * 2.5 * min(d0, 1.5) * areaOf(length(r), b.p.z); }
  }
  // (no harder than leans the water a third of its own weight's way: a crush or a slam drove a thin sheet out at some
  // 50 m/s2 a metre of depth, more than a step can carry, and it broke into lone spikes (tools/tests/water-spikes.js);
  // so bounded it still presses a hollow into the water, as deep as the pond is over a few metres of its middle)
  side += hpush * min(1.0, 0.35 * g * d0 / max(length(hpush), 1e-4));
  if (U.portal[0].w > 0.0) {
    let ex = U.portal[0].xy + U.portal[1].zw * U.a.z; let r = q - ex; let dr = length(r);
    side += r / max(dr, 0.5) * 6.0 * U.portal[0].w * min(d0, 1.0) * (1.0 - smoothstep(0.6, 1.2, dr / max(U.portal[0].z, 0.5))) * smoothstep(0.0, 0.3, dr / max(U.portal[0].z, 0.5));
  }
  let push = (vec4f(-side.x, side.x, -side.y, side.y) + vec4f(-wst.x, wst.x, -wst.y, wst.y) * lip) * cell;
  // friction: thin sheets of water drag on the ground, deep water hardly at all
  let speed = length(v0.xy);
  // (deeper water coasts on for many metres; a thin film still drags)
  let dmf = max(d0, 0.03);
  // (the flat drag fades out in water deeper than a hand: until build 1145 it held every river to some 3 cm/s, and
  // only the bed's own roughness, the last term, now sets how fast a river runs; a little is kept so that a pond's
  // sloshing still dies away)
  let fr = exp(-dt * (0.01 + 0.11 * (1.0 - smoothstep(0.05, 0.3, d0)) + 0.5 * (1.0 - smoothstep(0.02, 0.08, d0)) + 0.03 * speed / pow(dmf, 1.333)));
  // (slowed time: the water keeps its way and only goes slower; hurried time does not hurry it, it could not keep up)
  let tsw = select(1.0, clamp(timeAt(q).x, 0.0, 1.0), U.more.x > 0.0);
  var f = textureLoad(tF, p, 0) * pow(fr, tsw) + tsw * dt * (dflow * g * dh + push * step(0.002, d0));
  f = max(f, vec4f(0.0));
  // the edge of the map lets nothing through (the sea is held at its level in the next stage)
  if (p.x == 0) { f.x = 0.0; } if (p.x == n - 1) { f.y = 0.0; } if (p.y == 0) { f.z = 0.0; } if (p.y == n - 1) { f.w = 0.0; }
  // never send out more than there is (at the pace of this cell: what it sends this step is f * pace)
  let total = (f.x + f.y + f.z + f.w) * dt * tsw;
  let have = d0 * cell * cell;
  f *= min(1.0, 0.98 * have / max(total, 1e-9));
  textureStore(oF, p, min(f, vec4f(60000.0)));
}
`;

// Stage 2 of the water: the new depth from what flowed in and out, plus rain, springs, soaking in, freezing.
export const WATER_DEPTH = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tF : texture_2d<f32>;      // the new outflows
@group(1) @binding(4) var tL : texture_2d<f32>;
@group(1) @binding(5) var tS : texture_2d<f32>;
@group(1) @binding(6) var tM : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tK : texture_2d<f32>;
@group(1) @binding(9) var tL0 : texture_2d<f32>;      // as the map was built: sand, snow, water, ice (what rewind brings back)
@group(1) @binding(10) var sLin : sampler;
@group(1) @binding(11) var oD : texture_storage_2d<r32float, write>;
@group(1) @binding(12) var oV : texture_storage_2d<rgba16float, write>;
@group(1) @binding(13) var<storage, read> wOld : array<u32>;       // this stage's tile words from its last run
@group(1) @binding(14) var<storage, read_write> wNew : array<u32>;
@group(1) @binding(15) var<storage, read> wGround : array<u32>;    // ground state's: warm ground
${REST}

// Whether the tile and the four beside it held no water at the last run (so nothing flows in), and it is not on the
// rim (which the sea or the world beyond fills). The same in every cell of the tile.
fn tileDryRound(t : vec2i, ti : i32, nt : i32) -> bool {
  if (t.x == 0 || t.y == 0 || t.x >= nt - 1 || t.y >= nt - 1) { return false; }
  return (wOld[ti] & wOld[ti - 1] & wOld[ti + 1] & wOld[ti - nt] & wOld[ti + nt] & 1u) != 0u;
}

// Whether nothing can bring water to tile t this run (all but the rain, the melting snow and the lifted water, which
// main looks at cell by cell): it is dry all round (tileDryRound), and no spring or water or ice power reaches it. The
// time power, the portals, bolts and rings and the lift are looked for once, by Sim.writeUniforms (U.rest.x is 0 while
// any acts).
fn tileQuiet(t : vec2i, ti : i32, nt : i32) -> bool {
  if (!tileDryRound(t, ti, nt)) { return false; }
  let lo = tileLo(t); let hi = tileHi(t);
  for (var i = 0; i < 4; i++) { let src = U.sources[i]; if (src.w > 0.0 && restNear(src.xy, src.w, lo, hi)) { return false; } }
  if (U.rest.w > 0.0) {
    for (var i = 0; i < 8; i++) {
      let b = U.brushes[i];
      if (b.p.w != 3.0 && b.p.w != 5.0) { continue; }
      let r = max(b.p.z, 0.01) + U.a.z;
      if (all(max(b.e.xy, b.p.xy) + r > lo) && all(min(b.e.xy, b.p.xy) - r < hi)) { return false; }
    }
  }
  return true;
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u, @builtin(workgroup_id) wid : vec3u, @builtin(local_invocation_index) li : u32) {
  let nt = restTiles(); let t = vec2i(wid.xy); let ti = t.y * nt + t.x;
  let rest = U.rest.x > 0.5;
  // ---- is the tile DRY: nothing in it, and nothing can come to it this run? (then every cell would store +0)
  if (rest) {
    if (li == 0u) { wgKeep = select(0u, 1u, tileQuiet(t, ti, nt)); }
    // snow that can melt (on warm ground) and lifted water that can come down: each cell looks at its own, the very
    // numbers depthCell would read (the sand and snow stage is not asked: a word written there made that stage several
    // times slower on the phone's GPU, build 426)
    if (tileDryRound(t, ti, nt)) {
      let p = vec2i(id.xy); let n = i32(U.a.w);
      if (p.x < n && p.y < n) {
        if (textureLoad(tM, p, 0).w > 0.0 || ((wGround[ti] & 1u) != 0u && textureLoad(tL, p, 0).y > 0.0)) { atomicOr(&wgRain, 2u); }
      }
    }
    // rain falls on warm ground as water: look at every texel of the rain map the tile's cells sample between
    if (li < 16u) {
      let nk = vec2i(textureDimensions(tK)); let fk = vec2f(nk);
      let k0 = vec2i(floor(skyUV(tileLo(t)) * fk - 0.5 - 0.01)); let k1 = vec2i(floor(skyUV(tileHi(t)) * fk - 0.5 + 0.01)) + 1;
      let kk = k0 + vec2i(i32(li % 4u), i32(li / 4u));
      if (any(k1 - k0 > vec2i(3))) { atomicOr(&wgRain, 1u); }
      else if (all(kk <= k1)) { if (textureLoad(tK, clamp(kk, vec2i(0), nk - 1), 0).x != 0.0) { atomicOr(&wgRain, 1u); } }
    }
  }
  workgroupBarrier();
  if (li == 0u && wgKeep == 1u) {
    let wr = atomicLoad(&wgRain);
    if ((wr & 2u) != 0u || ((wGround[ti] & 1u) != 0u && ((wr & 1u) != 0u || U.wind.w != 0.0))) { wgKeep = 0u; }
  }
  let dry = workgroupUniformLoad(&wgKeep) == 1u;
  let streak = (wOld[ti] >> 1u) & 3u;
  // ---- the tile's cells: DRY ones store +0 (not even that once both copies hold it), the others are worked in full
  if (dry) {
    let p = vec2i(id.xy); let n = i32(U.a.w);
    if (streak < 2u && p.x < n && p.y < n) { textureStore(oD, p, vec4f(0.0)); textureStore(oV, p, vec4f(0.0)); }
  } else if (!depthCell(id)) { atomicOr(&wgFlag, 1u); }
  workgroupBarrier();
  if (li == 0u) {
    let none = atomicLoad(&wgFlag) == 0u;
    // (a run in full after a wake counts as the first of the row: what the other copy holds is not known)
    let st = select(0u, select(1u, min(streak + 1u, 3u), rest), none);
    wNew[ti] = select(0u, 1u, none) | (st << 1u) | select(0u, 8u, dry);
  }
}

// One cell of the water depth, in full. Returns whether it stored no water, no ice and no flow (all +0).
fn depthCell(id : vec3u) -> bool {
  let n = i32(U.a.w); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return true; }
  let m = vec2i(n - 1);
  let pL = max(p + vec2i(-1, 0), vec2i(0)); let pR = min(p + vec2i(1, 0), m);
  let pD = max(p + vec2i(0, -1), vec2i(0)); let pU = min(p + vec2i(0, 1), m);
  let dt = stepDt(); let cell = U.a.z;
  let d0 = textureLoad(tD, p, 0).r;
  let v0 = textureLoad(tV, p, 0);
  let f0 = textureLoad(tF, p, 0);
  var inL = textureLoad(tF, pL, 0).y; var inR = textureLoad(tF, pR, 0).x;
  var inD = textureLoad(tF, pD, 0).w; var inU = textureLoad(tF, pU, 0).z;
  if (p.x == 0) { inL = 0.0; } if (p.x == n - 1) { inR = 0.0; } if (p.y == 0) { inD = 0.0; } if (p.y == n - 1) { inU = 0.0; }
  let l = textureLoad(tL, p, 0);
  let s = textureLoad(tS, p, 0);
  let q = cellPos(p);
  // (each side's flow goes at the pace of the cell it leaves, the same number the sending cell works out)
  var ts4 = vec4f(1.0); var ts0 = 1.0;
  if (U.more.x > 0.0) {
    ts0 = clamp(timeAt(q).x, 0.0, 1.0);
    ts4 = clamp(vec4f(timeAt(cellPos(pL)).x, timeAt(cellPos(pR)).x, timeAt(cellPos(pD)).x, timeAt(cellPos(pU)).x), vec4f(0.0), vec4f(1.0));
    inL *= ts4.x; inR *= ts4.y; inD *= ts4.z; inU *= ts4.w;
  }
  let f0t = f0 * ts0;
  var d = d0 + dt * (inL + inR + inD + inU - f0t.x - f0t.y - f0t.z - f0t.w) / (cell * cell);
  d = max(d, 0.0);
  // speed of the water through the cell, from what crossed its sides
  let dm = max(0.5 * (d0 + d), 0.03);
  var vel = vec2f((inL - f0t.x) + (f0t.y - inR), (inD - f0t.z) + (f0t.w - inU)) * 0.5 / (cell * dm);
  let vmax = 0.45 * cell / dt;
  let vl = length(vel); if (vl > vmax) { vel *= vmax / vl; }
  if (d < 0.0015) { vel *= d / 0.0015; }

  // (what flowed in and out was worked out at the base step above; everything else here runs at the cell's own time)
  let tq = timeAt(q); TS = tq.x;
  // springs
  // (a spring with a level wells up only while the water over it stands below that level, as from a water table)
  for (var i = 0; i < 4; i++) {
    let src = U.sources[i]; if (src.w <= 0.0) { continue; }
    let f = falloff(distance(q, src.xy), src.w); if (f <= 0.0) { continue; }
    var open = 1.0; let lvl = U.extra[2][i];
    if (lvl != 0.0) { open = clamp((lvl - (textureLoad(tH, p, 0).r + d)) * 3.0, 0.0, 1.0); }
    d += src.z * stepDt() * f * open;
  }
  // the water power
  if (U.rest.w > 0.0) {
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w == 3.0) { d += b.d.z * stepDt() * areaOf(strokeDist(b, q), b.p.z); }
  }
  }
  // rain (when it is cold it falls as snow instead)
  let rainHere = textureSampleLevel(tK, sLin, skyUV(q), 0.0).x + U.wind.w;
  if (s.y > 0.5) { d += rainHere * stepDt(); }
  // reversed gravity lifts water off; what was lifted comes back down when the lift ends
  let m0 = textureLoad(tM, p, 0);
  let g0 = gravityAt(q, textureSampleLevel(tGrav, sLin, (vec2f(p) + 0.5) / f32(n), 0.0)).x;
  // (and the middle of a gather held a while draws water up: gatherCore)
  d += m0.w * settleOf(m0.z) - d0 * liftOf(g0) - d0 * spoutOf(q) - d0 * clashLiftOf(q) - d0 * splashOf(q) - d0 * gatherCore(q).x;
  // the space power: water at the entrance falls in, and pours out at the same place in the exit
  // (the two holes are joined at the bottom: water runs from the deeper side to the shallower, either way, until the
  // two stand alike; both cells of a pair work the same amount out from the same old depths)
  if (U.portal[0].w > 0.0) {
    let off = vec2i(i32(U.portal[1].z), i32(U.portal[1].w));
    let tk = portalTake(q); let pout = p + off;
    if (tk > 0.0 && all(pout == clamp(pout, vec2i(0), m))) { let dOut = textureLoad(tD, pout, 0).r; d -= clamp(0.5 * (d0 - dOut), -dOut, d0) * tk; }
    let pin = p - off; let tf = portalTake(cellPos(pin));
    if (tf > 0.0 && all(pin == clamp(pin, vec2i(0), m))) { let dIn = textureLoad(tD, pin, 0).r; d += clamp(0.5 * (dIn - d0), -d0, dIn) * tf; }
  }
  d = max(d, 0.0);
  // melting snow becomes water (snow is about a third as dense)
  d += meltOf(l.y, s.y) * ${f32s(SNOW_RHO / 1000)};          // (snow of SNOW_RHO melts to this much water: game/drift.js)
  // soaking into the ground, drying, boiling
  // (a pond or a lake the map was made with stands on its own water table: only what lies over the level it was made
  // at soaks away, as a flood does. Until build 1145 a pond on sand sank half a metre an hour, tools/tests/water-honest.js)
  d -= soakOf(max(d - textureLoad(tL0, p, 0).z, 0.0), s.x, l.x, v0.z);
  d -= evapOf(d, s.y);
  // freezing and thawing
  var ice = v0.z;
  let fz = freezeOf(d, ice, s.y, length(vel));
  d -= fz; ice += fz;
  // the ice power: ice grows out of the ground or over the water, up to a set height
  if (U.rest.w > 0.0) {
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    // (it grows highest in the middle of the area and lower toward its rim: a mound or a ridge, not a box)
    // (water there freezes first, where it lies: a pond turns to ice at its own level; then ice grows on)
    if (b.p.w == 5.0) { let f = areaOf(strokeDist(b, q), b.p.z); if (f > 0.0) {
      let fzw = min(d, b.d.z * dt * f * 1.2); d -= fzw; ice += fzw;
      let cap = b.e.w * f; ice += b.d.z * dt * f * (1.0 - smoothstep(cap * 0.7, cap, ice)) * (1.0 - smoothstep(0.0, 0.05, d)); } }
  }
  }
  if (ice > 0.0) {
    // warm air melts it slowly (a slab lasts minutes in the desert); heavy gravity breaks it up
    let warm = max(U.b.y - U.b.z * max(textureLoad(tH, p, 0).r, 0.0), 0.0);
    let melt = min(ice, warm * 0.00012 * dt);
    ice -= melt; d += melt;
    ice -= shatterOf(q, v0.z);
  }
  let eaten = swallowOf(q, false);
  d *= 1.0 - eaten; ice *= 1.0 - eaten;
  // rewind: the water and the ice go back to how they were when the map was made
  if (tq.y > 0.0) { let k = min(1.0, baseDt() * tq.y * 1.2); let l0 = textureLoad(tL0, p, 0); d = mix(d, l0.z, k); ice = mix(ice, l0.w, k);
    ice = select(ice, l0.w, abs(ice - l0.w) < 1e-4); }   // (stored as a half float, it would stall a few steps above how it was: once that near, it is so)
  d = max(finiteOr(d, d0), 0.0); ice = max(finiteOr(ice, v0.z), 0.0);

  // the rim of the map: the sea stands at its level, anything else drains away. (The rim of the window a world is
  // held through stays as the world was built there: a river that crosses it keeps flowing in, and what flows out
  // is gone on into the world beyond.)
  if (p.x == 0 || p.y == 0 || p.x == n - 1 || p.y == n - 1) {
    let solid = textureLoad(tH, p, 0).r;
    if (U.world.z > 0.0) { d = textureLoad(tL0, p, 0).z; }
    else if (solid < U.b.x) { d = max(seaAt(q) - solid, 0.0); } else { d *= 0.5; }
  }
  textureStore(oD, p, vec4f(d, 0.0, 0.0, 0.0));
  textureStore(oV, p, vec4f(vel, ice, d));
  return (bitcast<u32>(d) | bitcast<u32>(ice) | bitcast<u32>(vel.x) | bitcast<u32>(vel.y)) == 0u;
}
`;

// ?sand=0 builds the previous shaders. Choose once, including both of the phone's forms of GRANULAR.
export const SAND_MOTION = typeof location === 'undefined' || new URLSearchParams(location.search).get('sand') !== '0';

// Sand, snow, fallen leaves and ash: sliding where too steep, carried by the wind, floated by water, lifted by
// reversed gravity. Also what hangs in the air over each cell.
//   A  rgba16  in the air: sand, snow, leaves (mm of depth each), embers
//   M  rgba16  sand sliding 0..1, snow sliding 0..1, height that lifted matter hangs at (m), lifted water (m)
export const GRANULAR = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tGround : texture_2d<f32>;
@group(1) @binding(1) var tL : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tX : texture_2d<f32>;
@group(1) @binding(5) var tA : texture_2d<f32>;
@group(1) @binding(6) var tM : texture_2d<f32>;
@group(1) @binding(7) var tWind : texture_2d<f32>;
@group(1) @binding(8) var tGrav : texture_2d<f32>;
@group(1) @binding(9) var tK : texture_2d<f32>;
@group(1) @binding(10) var tL0 : texture_2d<f32>;       // as the map was built: sand, snow, water, ice (what rewind brings back)
@group(1) @binding(11) var tHs : texture_2d<f32>;       // the surface as it stood last step (for the wind's shelter and speed-up)
@group(1) @binding(12) var sLin : sampler;
@group(1) @binding(13) var oL : texture_storage_2d<rgba16float, write>;
@group(1) @binding(14) var oA : texture_storage_2d<rgba16float, write>;
@group(1) @binding(15) var oM : texture_storage_2d<rgba16float, write>;
@group(1) @binding(16) var oH : texture_storage_2d<r32float, write>;
${MEMORY ? `// the rim of a world's window (see the transport below): sand, snow and leaves the wind took out over it (in 1/RIM_MM
// mm, summed over the rim's cells), and how fast the air came in over it (the sum of the cells' k f, in 1/RIM_K):
// the last run's, and this run's (cleared before it: Sim.step)
@group(1) @binding(17) var<storage, read_write> groundMem : array<atomic<u32>>;      // what a crater's bowl took out (see craterAt)
@group(1) @binding(18) var<storage, read> rimLast : array<u32>;
@group(1) @binding(19) var<storage, read_write> rimNow : array<atomic<u32>>;
// (the sums must fit 32 bits: a world's window has at most 4 x 1024 cells on its rim, each counted at most RIM_CAP mm
// and k f of 1: 4096 x 20000 x 16 = 1.3e9, 4096 x 2^19 = 2.1e9)
const RIM_MM = 16.0; const RIM_K = 524288.0; const RIM_CAP = 20000.0;
// (the least load, mm over a pair of cells, a side carries: game/drift.js DRIFT.gate, scaled with morfac)
const GATE = ${f32s(DRIFT.gate * DRIFT.morfac)};

` : ''}${DRIFTS ? `// Drifting (game/drift.js, round G2): Owen's saltation flux, kg/m/s, for a friction velocity us over a bed whose
// threshold is ust: C (rho_air / g) us^3 (1 - ust^2 / us^2), nought below it.
fn owenFlux(us : f32, ust : f32) -> f32 {
  if (us <= ust) { return 0.0; }
  return ${f32s(DRIFT.C * DRIFT.rhoAir / DRIFT.g)} * us * us * us * (1.0 - (ust * ust) / (us * us));
}
// The load the air carries in equilibrium (mm of bed) in a wind of u m/s carried on at uT, over a bed of density rho:
// the flux sped up morfac times (game/drift.js), over rho uT
fn loadEq(u : f32, uT : f32, ust : f32, rho : f32) -> f32 { return ${f32s(DRIFT.morfac * 1000)} * owenFlux(${f32s(USTAR_PER_U)} * u, ust) / (rho * max(uT, 0.5)); }
// The share of the way there in dt at the carrying speed uT, for grains that fall at wf (saturation length L_s)
fn relaxOf(dt : f32, uT : f32, wf : f32) -> f32 { return 1.0 - exp(-dt * (max(uT, 0.0) + wf) / ${f32s(DRIFT.Ls)}); }

` : ''}// Steepest slope each material holds (as rise over run). "hold" is how firmly the ground state grips the sand
// (damp sand stands steep, glass does not move at all); "slide" is how much of it is already moving.
fn tanSand(hold : f32, slide : f32, g : f32) -> f32 {
  let base = mix(0.66, ${SAND_MOTION ? '0.51' : '0.57'}, slide);
  ${WETSAND ? `// (round G4w: the grip under 1 adds to the angle (roots, and damp sand's cohesion as a height over a cell: see
  // GROUND's hold); below nought the sand is saturated: at rest it stands as dry sand does under water, and once moving
  // it flows as a liquid, at 0.18 (10 degrees): quicksand, a beach's swash)
  if (hold < -0.5) { return mix(0.66, 0.18, slide) / pow(clamp(g, 0.2, 5.0), 0.8); }
  return min(base + ${f32s(2.2 * 0.66)} * min(hold, 1.0) + max(hold - 1.0, 0.0) * 60.0, 2.5) / pow(clamp(g, 0.2, 5.0), 0.8);` : `// (fused to glass it stands steep, but not as a pillar: sand dug out round it or blown onto it still slides)
  return min(base * (1.0 + 2.2 * min(hold, 1.0)) + max(hold - 1.0, 0.0) * 60.0, 2.5) / pow(clamp(g, 0.2, 5.0), 0.8);`}
}
fn tanSnow(slide : f32, g : f32) -> f32 { return mix(0.84, 0.34, slide) / pow(clamp(g, 0.2, 5.0), 0.8); }
fn slip(hc : f32, hn : f32, depth : f32, tanp : f32, rate : f32, cell : f32) -> f32 {
  return min(rate * max(hc - hn - cell * tanp, 0.0), depth * 0.24);
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  ${NEIGH_T}
  let P = array<vec2i, 5>(p, pL, pR, pD, pU);
  let E = array<vec2f, 5>(vec2f(0.0), vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, -1.0), vec2f(0.0, 1.0));
  // (every read is written out: reads inside a loop cost far more on the phone)
  let x0 = textureLoad(tX, p, 0);
  let gnd = array<f32, 5>(textureLoad(tGround, p, 0).r, textureLoad(tGround, pL, 0).r, textureLoad(tGround, pR, 0).r, textureLoad(tGround, pD, 0).r, textureLoad(tGround, pU, 0).r);
  ${CRATERS ? 'var' : 'let'} lay = array<vec4f, 5>(textureLoad(tL, p, 0), textureLoad(tL, pL, 0), textureLoad(tL, pR, 0), textureLoad(tL, pD, 0), textureLoad(tL, pU, 0));
${CRATERS ? `  // ---- a crater dug this step (game/crater.js; once, on the run Sim._craterLanes picks, which reads the same layers as
  // the ground state's run that dug its earth). Out of the bowl, the snow first and then the sand, as deep as the bowl
  // goes; the lip is laid as the snow or sand already lying there (where none lies, the ground state raised earth).
  // (Done to the five cells' layers before anything moves them, each cell and its neighbours alike, so that a pair
  // of cells still sees the same two heights for its slide: taken after the slides, a face's sand that slid out this
  // step was not there to take, and the lip came out 2 % more than the bowl on the lab's dunes.)
  let cf = u32(U.crater[1].w);
  if ((cf & 10u) != 0u) {
    let dig = (cf & 2u) != 0u;
    var lipK = 0.0;
    if (!dig) { lipK = craterLipScale(atomicLoad(&groundMem[0]), atomicLoad(&groundMem[1])); }
    let own = lay[0].x + lay[0].y;
    lay[0] = craterLay(lay[0], craterPass(craterAt(cellPos(P[0])), dig, lipK)); lay[1] = craterLay(lay[1], craterPass(craterAt(cellPos(P[1])), dig, lipK));
    lay[2] = craterLay(lay[2], craterPass(craterAt(cellPos(P[2])), dig, lipK)); lay[3] = craterLay(lay[3], craterPass(craterAt(cellPos(P[3])), dig, lipK));
    lay[4] = craterLay(lay[4], craterPass(craterAt(cellPos(P[4])), dig, lipK));
    // (what this cell gave up, counted at random up or down in proportion: see dither16)
    let taken = own - (lay[0].x + lay[0].y);
    if (dig && taken > 0.0) { atomicAdd(&groundMem[1], u32(taken * CRATER_FIX + cellRand(p, 11u))); }
  }
` : ''}  let mob = array<vec4f, 5>(textureLoad(tM, p, 0), textureLoad(tM, pL, 0), textureLoad(tM, pR, 0), textureLoad(tM, pD, 0), textureLoad(tM, pU, 0));
  let hold = array<f32, 5>(x0.w, textureLoad(tX, pL, 0).w, textureLoad(tX, pR, 0).w, textureLoad(tX, pD, 0).w, textureLoad(tX, pU, 0).w);
  let v0 = textureLoad(tV, p, 0);            // water here: velocity x, z, ice, depth
  let depth = v0.w;
  let s0 = textureLoad(tS, p, 0);
  let uv = (vec2f(p) + 0.5) / f32(n);
  let whirl = whirlAt(cellPos(p), 0.0);       // (the turning alone: see oneWhirl)
  let wField = textureSampleLevel(tWind, sLin, uv, 0.0);
  let pw = powerWind(cellPos(p), wField.xy);
  let wnd = vec4f(pw.v + whirl.xy + portalWind(cellPos(p)) + gravAir(cellPos(p)), wField.z, wField.w + pw.up);
  let grav = gravityAt(cellPos(p), textureSampleLevel(tGrav, sLin, uv, 0.0));
  let g0 = grav.x;                           // gravity here (read once; it changes too gently to matter between neighbours)
  let u = length(wnd.xy);

  var sand = lay[0].x; var snow = lay[0].y; var leaves = lay[0].z; var ash = lay[0].w;
  var moveSand = 0.0; var moveSnow = 0.0;
  ${AVALANCHE ? `// (round G6: snow that flows as an avalanche, its speed in M.y as 2 + u / AV_UMAX; what flows in from each side and
  // its momentum, what flows out, and the steepest drop of the snow's surface to a neighbour)
  let flowing0 = mob[0].y > 1.5; let u0Old = select(0.0, (mob[0].y - 2.0) * AV_UMAX, flowing0);
  var flowIn = 0.0; var momIn = 0.0; var flowOut = 0.0; var steepDrop = 0.0;` : ''}
  // Where a power has changed gravity, each pair of cells reads it at the side they share, so that both work out
  // the same slide and no sand is made or lost. (Elsewhere gravity is the same for all and need not be read again.)
  var gF = array<vec4f, 5>(grav, grav, grav, grav, grav);
  if (abs(g0 - 1.0) > 0.02 || dot(grav.yw, grav.yw) > 0.0025) {
    let e = 0.5 / f32(n);
    let qc = cellPos(p); let hcg = 0.5 * cell;
    gF[1] = gravityAt(qc - vec2f(hcg, 0.0), textureSampleLevel(tGrav, sLin, uv - vec2f(e, 0.0), 0.0)); gF[2] = gravityAt(qc + vec2f(hcg, 0.0), textureSampleLevel(tGrav, sLin, uv + vec2f(e, 0.0), 0.0));
    gF[3] = gravityAt(qc - vec2f(0.0, hcg), textureSampleLevel(tGrav, sLin, uv - vec2f(0.0, e), 0.0)); gF[4] = gravityAt(qc + vec2f(0.0, hcg), textureSampleLevel(tGrav, sLin, uv + vec2f(0.0, e), 0.0));
  }
  let hs0 = gnd[0] + lay[0].x; let hn0 = hs0 + lay[0].y;
  let wetHere = step(0.05, depth);
  let drift = v0.xy * dt / cell;               // how far the water here moves this step, in cells
  // (what falls into a portal this step is not there to slide: each cell of a pair knows the other's share, so the
  // two agree exactly and nothing is made or lost)
  var keep = array<f32, 5>(1.0, 1.0, 1.0, 1.0, 1.0);
  if (U.portal[0].w > 0.0) { for (var j = 0; j < 5; j++) { keep[j] = 1.0 - portalTake(cellPos(P[j])); } }
  for (var i = 1; i < 5; i++) {
    if (all(P[i] == p)) { continue; }
    // sand slides on sand; the pair of cells agree on the angle, so what one loses the other gains
    let hsn = gnd[i] + lay[i].x;
    // (the player's foot on a slip face or a loaded slope sets it going: read at the side both cells share)
    var trig = 0.0;
    if (U.c1.x > 0.5) { trig = falloff(distance(cellPos(p) + E[i] * 0.5 * cell, U.foot.xy), 2.5) * clamp(U.c1.y / 3.0, 0.4, 1.0); }
    let sl = max(max(mob[0].x, mob[i].x), trig);
    let gi = gF[i];
    var tp = 0.5 * (tanSand(hold[0], sl, gi.x) + tanSand(hold[i], sl, gi.x));
    // (no more than a fifth of the difference a step: beyond a quarter the update overshoots, and a heap breaks up
    // into a checkerboard of towers when the simulation runs in turns of 2 or 4)
    var rs = min((0.05 + 0.10 * sl) * PERIOD, 0.2);
    // slowed or stopped time slows the slide: both cells read it at the side they share, so neither makes or loses sand
    // (hurried time does not hurry it: a cell cannot pass on more in a step than it does)
    var side = 1.0;
    if (U.more.x > 0.0) { side = min(timeAt(cellPos(p) + E[i] * 0.5 * cell).x, 1.0); rs *= side; }
    // (a sideways pull of gravity is the same to them as ground tilted that way; but however hard it pulls, loose
    // stuff can climb no slope much steeper than it can stand: it heaps, it does not build walls)
    let lean0 = cell * dot(gi.yw, E[i]) / (G0 * clamp(gi.x, 0.35, 5.0));
    let lean = clamp(lean0, -cell * (tp + 0.8), cell * (tp + 0.8));
    let outS = slip(hs0 + lean, hsn, lay[0].x * keep[0], tp, rs, cell); let inS = slip(hsn - lean, hs0, lay[i].x * keep[i], tp, rs, cell);
    sand += inS - outS; moveSand += inS + outS;
    // snow slides on whatever is under it; once moving it keeps going on much gentler slopes (an avalanche)
    let hnn = hsn + lay[i].y;
    let ss = ${AVALANCHE ? 'min(max(max(mob[0].y, mob[i].y), trig * 0.5), 1.0)' : 'max(max(mob[0].y, mob[i].y), trig * 0.5)'};
    let ts = tanSnow(ss, gi.x);
    let rn = min((0.04 + 0.19 * ss) * PERIOD, 0.2) * side;
    let leanN = clamp(lean0, -cell * (ts + 0.8), cell * (ts + 0.8));
    ${AVALANCHE ? 'var' : 'let'} outN = slip(hn0 + leanN, hnn, lay[0].y * keep[0], ts, rn, cell); ${AVALANCHE ? 'var' : 'let'} inN = slip(hnn - leanN, hn0, lay[i].y * keep[i], ts, rn, cell);
    ${AVALANCHE ? `// (round G6: snow flowing as an avalanche leaves by the sides that fall away from it, at its own speed across them:
    // u cos(theta) of the slope down that side (a slope running across the grid's sides crosses two, and sends up to
    // root 2 too much), no more than a quarter of the cell's snow a side (four sides never send out more than it holds: at the phone's step, 3 m cells, a flow so moves no faster than 5.6 m/s); both cells of a side work it out from the same old
    // values. What comes in brings its speed with it.)
    let dropN = (hn0 + leanN) - hnn;
    steepDrop = max(steepDrop, dropN);
    let dtS = baseDt() * side;
    if (flowing0 && dropN > 0.0) { outN = min(lay[0].y * keep[0] * u0Old * dtS / cell * cell / sqrt(dropN * dropN + cell * cell), lay[0].y * keep[0] * 0.25); flowOut += outN; }
    if (mob[i].y > 1.5 && dropN < 0.0) {
      let ui = (mob[i].y - 2.0) * AV_UMAX;
      inN = min(lay[i].y * keep[i] * ui * dtS / cell * cell / sqrt(dropN * dropN + cell * cell), lay[i].y * keep[i] * 0.25);
      flowIn += inN; momIn += inN * ui;
    }` : ''}
    snow += inN - outN; moveSnow += inN + outN;
    // leaves and ash on water drift with it
    let vf = dot(drift, E[i]);
    if (vf > 0.0) { leaves -= lay[0].z * wetHere * min(vf, 0.24); ash -= lay[0].w * wetHere * min(vf, 0.24); }
    else { leaves += lay[i].z * wetHere * min(-vf, 0.24); ash += lay[i].w * wetHere * min(-vf, 0.24); }
  }
  // what falls into the portal here (the exit's cell adds exactly this, read from the same old values)
  if (keep[0] < 1.0) { sand -= lay[0].x * (1.0 - keep[0]); snow -= lay[0].y * (1.0 - keep[0]); leaves -= lay[0].z * (1.0 - keep[0]); ash -= lay[0].w * (1.0 - keep[0]); }

  // ---- what the wind carries
  // It is moved from cell to cell by what crosses each side between them: what leaves one cell is exactly what
  // the next receives, so that nothing is made or lost however the winds run together or apart. (Moving it by
  // looking back up wind lost a fifth of what a storm lifted, and made sand out of nothing where two winds met.)
  // Only the wind moves what hangs in the air; what gravity gathers travels on the ground.
  // Nothing leaves a cell that is under water (there the sand rides the water), but it may be blown in.
${MEMORY ? `  let aC = textureLoad(tA, p, 0);
  let aL = textureLoad(tA, pL, 0); let aR = textureLoad(tA, pR, 0); let aD = textureLoad(tA, pD, 0); let aU = textureLoad(tA, pU, 0);
  var a = aC;
  let dryC = step(depth, 0.05);
  // The water a power has lifted (M.w, m) moves by the same sides as what the wind carries, and how high it all hangs
  // (M.z) goes with the mass that carries it. (Until this round both were looked up a step up wind, bilinearly: where
  // the air ran together, as it does into a whirl, the look-ups spread over more ground than the cell, and lifted
  // water was lost; where it ran apart, made.) What settles this step is taken out first, from the old values: it is
  // what the water stage gives back to the water under it.
  // (each neighbour lets down as its own time runs: where time is bent, the water stage under it gives back by that
  // cell's time, not this one's)
  var tsN = vec4f(TS);
  if (U.more.x > 0.0) { tsN = vec4f(timeAt(cellPos(pL)).x, timeAt(cellPos(pR)).x, timeAt(cellPos(pD)).x, timeAt(cellPos(pU)).x); }
  let settleN = (vec4f(1.0) - smoothstep(vec4f(0.3), vec4f(1.2), vec4f(mob[1].z, mob[2].z, mob[3].z, mob[4].z))) * clamp(baseDt() * tsN * 6.0, vec4f(0.0), vec4f(1.0));
  let wl = vec4f(mob[1].w, mob[2].w, mob[3].w, mob[4].w) * (vec4f(1.0) - settleN);
  let wc0 = mob[0].w * (1.0 - settleOf(mob[0].z));
  var wair = wc0; var loft = mob[0].z;
  var byWater = 0.0;            // sand that running water brought in less what it took out (mm)
  let wo = U.world.z > 0.0;
  let rimCell = p.x == 0 || p.y == 0 || p.x == n - 1 || p.y == n - 1;
  if (dot(aC + aL + aR + aD + aU, vec4f(1.0)) + (wc0 + dot(wl, vec4f(1.0))) * 1000.0 > GATE || (wo && rimCell)) {
    let q0 = cellPos(p); let e = 0.5 / f32(n); let hc = 0.5 * cell;
    // the wind at the middle of each side (both cells that share a side work it out at the same spot)
    var wL = textureSampleLevel(tWind, sLin, uv - vec2f(e, 0.0), 0.0).xy; var wR = textureSampleLevel(tWind, sLin, uv + vec2f(e, 0.0), 0.0).xy;
    var wD = textureSampleLevel(tWind, sLin, uv - vec2f(0.0, e), 0.0).xy; var wU = textureSampleLevel(tWind, sLin, uv + vec2f(0.0, e), 0.0).xy;
    if (U.streams[0].w + U.streams[2].w + U.streams[4].w + U.streams[6].w > 0.0) {
      wL = powerWind(q0 - vec2f(hc, 0.0), wL).v; wR = powerWind(q0 + vec2f(hc, 0.0), wR).v;
      wD = powerWind(q0 - vec2f(0.0, hc), wD).v; wU = powerWind(q0 + vec2f(0.0, hc), wU).v;
    }
    if (U.whirls[0].w + U.whirls[1].w + U.whirls[2].w + U.whirls[3].w > 0.0) {
      wL += whirlAt(q0 - vec2f(hc, 0.0), 0.0).xy; wR += whirlAt(q0 + vec2f(hc, 0.0), 0.0).xy;
      wD += whirlAt(q0 - vec2f(0.0, hc), 0.0).xy; wU += whirlAt(q0 + vec2f(0.0, hc), 0.0).xy;
    }
    if (U.portal[0].w + U.rainAt.w + U.extra[3].w > 0.0) {
      wL += portalWind(q0 - vec2f(hc, 0.0)) + gravAir(q0 - vec2f(hc, 0.0)); wR += portalWind(q0 + vec2f(hc, 0.0)) + gravAir(q0 + vec2f(hc, 0.0));
      wD += portalWind(q0 - vec2f(0.0, hc)) + gravAir(q0 - vec2f(0.0, hc)); wU += portalWind(q0 + vec2f(0.0, hc)) + gravAir(q0 + vec2f(0.0, hc));
    }
    // no more than 0.45 of a cell a step each way, so that a cell can never send out more than it has
    // (at each side the air moves at the time there: slowed time slows what it carries)
    // (by a portal's exit the air blows out on all four sides: there each side gets less, so that the four together
    // never send out more than the cell holds; both cells of a side work its limit out at the same spot)
    var limS = vec4f(0.45);
    if (U.portal[0].w > 0.0) {
      let ex = U.portal[0].xy + U.portal[1].zw * U.a.z; let rr = max(U.portal[0].z, 0.5);
      limS -= 0.21 * vec4f(1.0 - smoothstep(1.4, 2.6, distance(q0 - vec2f(hc, 0.0), ex) / rr), 1.0 - smoothstep(1.4, 2.6, distance(q0 + vec2f(hc, 0.0), ex) / rr),
                           1.0 - smoothstep(1.4, 2.6, distance(q0 - vec2f(0.0, hc), ex) / rr), 1.0 - smoothstep(1.4, 2.6, distance(q0 + vec2f(0.0, hc), ex) / rr));
    }
    let lim = limS * cell / baseDt(); let k = baseDt() / cell;
    var tsd = vec4f(1.0);
    if (U.more.x > 0.0) { tsd = min(vec4f(timeAt(q0 - vec2f(hc, 0.0)).x, timeAt(q0 + vec2f(hc, 0.0)).x, timeAt(q0 - vec2f(0.0, hc)).x, timeAt(q0 + vec2f(0.0, hc)).x), vec4f(1.0)); }
    let fL0 = clamp(wL.x, -lim.x, lim.x) * tsd.x; let fR0 = clamp(wR.x, -lim.y, lim.y) * tsd.y; let fD0 = clamp(wD.y, -lim.z, lim.z) * tsd.z; let fU0 = clamp(wU.y, -lim.w, lim.w) * tsd.w;
    // (what blows along near the ground cannot climb a cliff or a butte's wall: it piles against it into a ramp;
    // only what a whirl or a lift holds high goes over. Both cells of a side see the same two heights and lofts.)
    let hC = gnd[0] + lay[0].x + lay[0].y;
    let hN = vec4f(gnd[1] + lay[1].x + lay[1].y, gnd[2] + lay[2].x + lay[2].y, gnd[3] + lay[3].x + lay[3].y, gnd[4] + lay[4].x + lay[4].y);
    let lf4 = vec4f(max(mob[0].z, mob[1].z), max(mob[0].z, mob[2].z), max(mob[0].z, mob[3].z), max(mob[0].z, mob[4].z));
    let climb = vec4f((hC - hN.x) * sign(fL0), (hN.y - hC) * sign(fR0), (hC - hN.z) * sign(fD0), (hN.w - hC) * sign(fU0));
    let over = 1.0 - smoothstep(vec4f(0.8 * cell), vec4f(1.4 * cell), climb) * (1.0 - smoothstep(vec4f(2.0), vec4f(6.0), lf4));
    // (a side carries only where the two cells together hold at least the gate's load: both judge it from the same pair,
    // so what one sends the other receives; it was the five cells' sum, judged by each cell for itself, at 0.02 mm, over
    // the loads Owen's flux gives near the threshold, and what crossed the edge of the judged region was lost)
    let gate = step(vec4f(GATE), vec4f(dot(aC + aL, vec4f(1.0)) + (wc0 + wl.x) * 1000.0, dot(aC + aR, vec4f(1.0)) + (wc0 + wl.y) * 1000.0,
                                       dot(aC + aD, vec4f(1.0)) + (wc0 + wl.z) * 1000.0, dot(aC + aU, vec4f(1.0)) + (wc0 + wl.w) * 1000.0));
    let fL = fL0 * over.x * gate.x; let fR = fR0 * over.y * gate.y; let fD = fD0 * over.z * gate.z; let fU = fU0 * over.w * gate.w;
    let vL = textureLoad(tV, pL, 0); let vR = textureLoad(tV, pR, 0); let vD = textureLoad(tV, pD, 0); let vU = textureLoad(tV, pU, 0);
    let dryN = vec4f(step(vL.w, 0.05), step(vR.w, 0.05), step(vD.w, 0.05), step(vU.w, 0.05));
    // (at the rim of the map nothing comes in and nothing goes out: what the wind brings to the rim stays there,
    // under the wall of storm, so that a long blow does not carry the map's sand and snow away)
    // (the rim of a world's window lets it out, on into the world beyond, where it is not followed)
    let inL = select(1.0, 0.0, p.x == 0); let inR = select(1.0, 0.0, p.x == n - 1); let inD = select(1.0, 0.0, p.y == 0); let inU = select(1.0, 0.0, p.y == n - 1);
    let wo = U.world.z > 0.0;
    let exL = select(inL, 1.0, wo); let exR = select(inR, 1.0, wo); let exD = select(inD, 1.0, wo); let exU = select(inU, 1.0, wo);
    let outK = k * (max(-fL, 0.0) * exL + max(fR, 0.0) * exR + max(-fD, 0.0) * exD + max(fU, 0.0) * exU);
    a = aC + k * (max(fL, 0.0) * aL * dryN.x * inL + max(-fR, 0.0) * aR * dryN.y * inR + max(fD, 0.0) * aD * dryN.z * inD + max(-fU, 0.0) * aU * dryN.w * inU)
           - outK * aC * dryC;
    // (the rim of a world's window: what the wind takes out over it goes on into the world beyond, unfollowed; and as
    // much comes in on the far side, out of the same world: the sides where the wind blows in bring, between them,
    // what the sides where it blew out let go on the last run, shared by how fast the air comes in over each (the sums
    // of both, rimLast, kept by the rim's cells on that run). Until this round nothing came in, and a desert blown
    // over for minutes lost its sand out of the down wind side. Sand, snow and leaves; embers die on the way.)
    var rimIn = vec3f(0.0);
    if (wo && rimCell) {
      let inK = k * (max(fL, 0.0) * (1.0 - inL) + max(-fR, 0.0) * (1.0 - inR) + max(fD, 0.0) * (1.0 - inD) + max(-fU, 0.0) * (1.0 - inU));
      let rimK = k * (max(-fL, 0.0) * (1.0 - inL) + max(fR, 0.0) * (1.0 - inR) + max(-fD, 0.0) * (1.0 - inD) + max(fU, 0.0) * (1.0 - inU));
      let sumIn = f32(rimLast[3]) / RIM_K;
      if (inK > 0.0 && sumIn > 1e-6) { rimIn = vec3f(f32(rimLast[0]), f32(rimLast[1]), f32(rimLast[2])) / RIM_MM * (inK / sumIn); }
      a += vec4f(rimIn, 0.0);
      // (counted at random up or down, in proportion, so that small amounts add up on average: see dither16)
      let gone = min(rimK * aC.xyz * dryC, vec3f(RIM_CAP)) * RIM_MM;
      if (gone.x + gone.y + gone.z > 0.0) {
        atomicAdd(&rimNow[0], u32(gone.x + cellRand(p, 7u))); atomicAdd(&rimNow[1], u32(gone.y + cellRand(p, 8u))); atomicAdd(&rimNow[2], u32(gone.z + cellRand(p, 9u)));
      }
      if (inK > 0.0) { atomicAdd(&rimNow[3], u32(min(inK, 1.0) * RIM_K + cellRand(p, 10u))); }
    }
    
    // lifted water: by the same sides (it hangs above the ground, so water under it does not stop it)
    let wIn4 = vec4f(max(fL, 0.0) * inL, max(-fR, 0.0) * inR, max(fD, 0.0) * inD, max(-fU, 0.0) * inU) * k;
    wair = wc0 + dot(wIn4, wl) - outK * wc0;
    // how high it hangs: the height each side brings, weighted by the mass (mm) it brings with it; what leaves takes
    // the cell's own height, so a cell's height changes only by what comes in (bounded by the heights round it)
    let mIn = wIn4 * (vec4f(dot(aL.xyz, vec3f(1.0)) * dryN.x, dot(aR.xyz, vec3f(1.0)) * dryN.y, dot(aD.xyz, vec3f(1.0)) * dryN.z, dot(aU.xyz, vec3f(1.0)) * dryN.w) + wl * 1000.0);
    let mNew = dot(aC.xyz, vec3f(1.0)) * (1.0 - outK * dryC) + wc0 * 1000.0 * (1.0 - outK) + dot(mIn, vec4f(1.0)) + dot(rimIn, vec3f(1.0));
    let loftN = vec4f(mob[1].z, mob[2].z, mob[3].z, mob[4].z);
    if (mNew > 1e-3) {
      loft = clamp(mob[0].z + dot(mIn, loftN - vec4f(mob[0].z)) / mNew, min(mob[0].z, min(min(loftN.x, loftN.y), min(loftN.z, loftN.w))), max(mob[0].z, max(max(loftN.x, loftN.y), max(loftN.z, loftN.w))));
    }
    // sand under water rides the water: by the same sides, at the water's speed there (the mean of the two cells'),
    // between cells that are both under water. (It was looked up a step up stream, which made and lost sand where a
    // current spread or narrowed.)
    if (depth > 0.05) {
      // (a quarter of a cell a step each side at most, so that the four sides together never send out more than the cell
      // holds: the wind's 0.45 a side relies on its field being smooth across a cell; a current's need not be)
      let wLim = vec4f(0.25 * cell / baseDt());
      let uw = clamp(vec4f(0.5 * (v0.x + vL.x), 0.5 * (v0.x + vR.x), 0.5 * (v0.y + vD.y), 0.5 * (v0.y + vU.y)), -wLim, wLim) * tsd * (vec4f(1.0) - dryN) * gate;
      byWater = k * (max(uw.x, 0.0) * aL.x * inL + max(-uw.y, 0.0) * aR.x * inR + max(uw.z, 0.0) * aD.x * inD + max(-uw.w, 0.0) * aU.x * inU
                   - (max(-uw.x, 0.0) * exL + max(uw.y, 0.0) * exR + max(-uw.z, 0.0) * exD + max(uw.w, 0.0) * exU) * aC.x);
    }
  }
  
  let loftIn = loft;            // (the height it came with, before this step lets it down: a gather's core bears up from it)
  if (g0 < 0.0) { loft = min(loft + (-g0) * dt * 9.0, 24.0); } else { loft = max(loft - dt * (1.5 + 9.0 * g0), 0.0); }
  // where winds clash, what they carry is thrown up
  if (pw.up > 1.5) { loft = max(loft, min(loft + pw.up * dt * 0.8 + dt * (1.5 + 9.0 * max(g0, 0.0)), 22.0)); }
  ${DOWNBURST && DUSTWALL ? `// (round W11: a downburst's gust front lifts what its outflow picked up into a wall: the head rises at a third of
  // the outflow there, to twice the outflow's depth, game/downburst.js WALL; the 1.5 m/s fall is held off while it does)
  if (U.extra[3].z > 0.0) {
    for (var i = 0; i < 4; i++) {
      let sa = U.streams[i * 2]; let se = U.streams[i * 2 + 1]; if (sa.w <= 0.0 || se.w <= 0.0) { continue; }
      let dd = distance(cellPos(p), sa.xy); let x = dd / max(se.w, 1.0);
      let wh = ${WALL.rise} * burstAt(dd, se.w, sa.w, 10.0) * smoothstep(${WALL.from.toFixed(2)}, ${(WALL.from + 0.3).toFixed(2)}, x) * (1.0 - smoothstep(${(WALL.to - 0.5).toFixed(2)}, ${WALL.to.toFixed(2)}, x));
      if (wh > 0.0) { loft = max(loft, min(loft + dt * (wh + 1.5 + 9.0 * max(g0, 0.0)), min(${WALL.headZm.toFixed(1)} * max(${BURST.zmShare} * se.w, ${BURST.zmMin.toFixed(1)}), ${WALL.top.toFixed(1)}))); }
    }
  }` : ''}
  // a whirl carries what is in its air up its column
  if (whirl.w > 0.0) { loft = max(loft, mob[0].z); loft = max(loft, min(loft + whirl.z * dt * 0.9 + dt * (1.5 + 9.0 * max(g0, 0.0)) * min(whirl.w * 3.0, 1.0), 40.0 * min(whirl.w, 1.0))); }
  // (gravity made heavy presses it down, a whirl's column too: under twice the weight nothing hangs higher than
  // 6 m, under five times 1 m)
  if (g0 > 1.5) { loft = min(loft, 24.0 / (g0 * g0)); }
  // the middle of a gather held a while bears up what is in its air (dust, snow, leaves, the water it draws up);
  // let go, it all comes down where it hung
  let gc = gatherCore(cellPos(p));
  if (gc.y > 0.0) { loft = max(loft, min(loftIn + dt * 8.0, gc.y)); }
  let low = 1.0 - smoothstep(0.3, 1.2, loft);                    // 1 when nothing is being held up here

  let bare = step(depth, 0.01);
  let dry = 1.0 - min(s0.x * 1.15, 0.97);
  // under water the sand in transport rides the water, not the wind
  let under = step(0.05, depth);
  let sw = length(v0.xy);
  let carried = a.x + byWater;
` : `  let aC = textureLoad(tA, p, 0);
  let aL = textureLoad(tA, pL, 0); let aR = textureLoad(tA, pR, 0); let aD = textureLoad(tA, pD, 0); let aU = textureLoad(tA, pU, 0);
  var a = aC;
  let dryC = step(depth, 0.05);
  if (dot(aC + aL + aR + aD + aU, vec4f(1.0)) > 0.02) {
    let q0 = cellPos(p); let e = 0.5 / f32(n); let hc = 0.5 * cell;
    // the wind at the middle of each side (both cells that share a side work it out at the same spot)
    var wL = textureSampleLevel(tWind, sLin, uv - vec2f(e, 0.0), 0.0).xy; var wR = textureSampleLevel(tWind, sLin, uv + vec2f(e, 0.0), 0.0).xy;
    var wD = textureSampleLevel(tWind, sLin, uv - vec2f(0.0, e), 0.0).xy; var wU = textureSampleLevel(tWind, sLin, uv + vec2f(0.0, e), 0.0).xy;
    if (U.streams[0].w + U.streams[2].w + U.streams[4].w + U.streams[6].w > 0.0) {
      wL = powerWind(q0 - vec2f(hc, 0.0), wL).v; wR = powerWind(q0 + vec2f(hc, 0.0), wR).v;
      wD = powerWind(q0 - vec2f(0.0, hc), wD).v; wU = powerWind(q0 + vec2f(0.0, hc), wU).v;
    }
    if (U.whirls[0].w + U.whirls[1].w + U.whirls[2].w + U.whirls[3].w > 0.0) {
      wL += whirlAt(q0 - vec2f(hc, 0.0), 0.0).xy; wR += whirlAt(q0 + vec2f(hc, 0.0), 0.0).xy;
      wD += whirlAt(q0 - vec2f(0.0, hc), 0.0).xy; wU += whirlAt(q0 + vec2f(0.0, hc), 0.0).xy;
    }
    if (U.portal[0].w + U.rainAt.w + U.extra[3].w > 0.0) {
      wL += portalWind(q0 - vec2f(hc, 0.0)) + gravAir(q0 - vec2f(hc, 0.0)); wR += portalWind(q0 + vec2f(hc, 0.0)) + gravAir(q0 + vec2f(hc, 0.0));
      wD += portalWind(q0 - vec2f(0.0, hc)) + gravAir(q0 - vec2f(0.0, hc)); wU += portalWind(q0 + vec2f(0.0, hc)) + gravAir(q0 + vec2f(0.0, hc));
    }
    // no more than 0.45 of a cell a step each way, so that a cell can never send out more than it has
    // (at each side the air moves at the time there: slowed time slows what it carries)
    // (by a portal's exit the air blows out on all four sides: there each side gets less, so that the four together
    // never send out more than the cell holds; both cells of a side work its limit out at the same spot)
    var limS = vec4f(0.45);
    if (U.portal[0].w > 0.0) {
      let ex = U.portal[0].xy + U.portal[1].zw * U.a.z; let rr = max(U.portal[0].z, 0.5);
      limS -= 0.21 * vec4f(1.0 - smoothstep(1.4, 2.6, distance(q0 - vec2f(hc, 0.0), ex) / rr), 1.0 - smoothstep(1.4, 2.6, distance(q0 + vec2f(hc, 0.0), ex) / rr),
                           1.0 - smoothstep(1.4, 2.6, distance(q0 - vec2f(0.0, hc), ex) / rr), 1.0 - smoothstep(1.4, 2.6, distance(q0 + vec2f(0.0, hc), ex) / rr));
    }
    let lim = limS * cell / baseDt(); let k = baseDt() / cell;
    var tsd = vec4f(1.0);
    if (U.more.x > 0.0) { tsd = min(vec4f(timeAt(q0 - vec2f(hc, 0.0)).x, timeAt(q0 + vec2f(hc, 0.0)).x, timeAt(q0 - vec2f(0.0, hc)).x, timeAt(q0 + vec2f(0.0, hc)).x), vec4f(1.0)); }
    let fL0 = clamp(wL.x, -lim.x, lim.x) * tsd.x; let fR0 = clamp(wR.x, -lim.y, lim.y) * tsd.y; let fD0 = clamp(wD.y, -lim.z, lim.z) * tsd.z; let fU0 = clamp(wU.y, -lim.w, lim.w) * tsd.w;
    // (what blows along near the ground cannot climb a cliff or a butte's wall: it piles against it into a ramp;
    // only what a whirl or a lift holds high goes over. Both cells of a side see the same two heights and lofts.)
    let hC = gnd[0] + lay[0].x + lay[0].y;
    let hN = vec4f(gnd[1] + lay[1].x + lay[1].y, gnd[2] + lay[2].x + lay[2].y, gnd[3] + lay[3].x + lay[3].y, gnd[4] + lay[4].x + lay[4].y);
    let lf4 = vec4f(max(mob[0].z, mob[1].z), max(mob[0].z, mob[2].z), max(mob[0].z, mob[3].z), max(mob[0].z, mob[4].z));
    let climb = vec4f((hC - hN.x) * sign(fL0), (hN.y - hC) * sign(fR0), (hC - hN.z) * sign(fD0), (hN.w - hC) * sign(fU0));
    let over = 1.0 - smoothstep(vec4f(0.8 * cell), vec4f(1.4 * cell), climb) * (1.0 - smoothstep(vec4f(2.0), vec4f(6.0), lf4));
    let fL = fL0 * over.x; let fR = fR0 * over.y; let fD = fD0 * over.z; let fU = fU0 * over.w;
    let dryN = vec4f(step(textureLoad(tV, pL, 0).w, 0.05), step(textureLoad(tV, pR, 0).w, 0.05), step(textureLoad(tV, pD, 0).w, 0.05), step(textureLoad(tV, pU, 0).w, 0.05));
    // (at the rim of the map nothing comes in and nothing goes out: what the wind brings to the rim stays there,
    // under the wall of storm, so that a long blow does not carry the map's sand and snow away)
    // (the rim of a world's window lets it out, on into the world beyond, where it is not followed)
    let inL = select(1.0, 0.0, p.x == 0); let inR = select(1.0, 0.0, p.x == n - 1); let inD = select(1.0, 0.0, p.y == 0); let inU = select(1.0, 0.0, p.y == n - 1);
    let wo = U.world.z > 0.0;
    let exL = select(inL, 1.0, wo); let exR = select(inR, 1.0, wo); let exD = select(inD, 1.0, wo); let exU = select(inU, 1.0, wo);
    a = aC + k * (max(fL, 0.0) * aL * dryN.x * inL + max(-fR, 0.0) * aR * dryN.y * inR + max(fD, 0.0) * aD * dryN.z * inD + max(-fU, 0.0) * aU * dryN.w * inU
                - (max(-fL, 0.0) * exL + max(fR, 0.0) * exR + max(-fD, 0.0) * exD + max(fU, 0.0) * exU) * aC * dryC);
  }
  // (how high things hang, and the water that has been lifted, drift with the wind the old way: looked up a step up wind)
  let mAdv = textureSampleLevel(tM, sLin, uv - wnd.xy * dt / U.a.z / f32(n), 0.0);
  var loft = mAdv.z; var wair = mAdv.w;
  if (g0 < 0.0) { loft = min(loft + (-g0) * dt * 9.0, 24.0); } else { loft = max(loft - dt * (1.5 + 9.0 * g0), 0.0); }
  // where winds clash, what they carry is thrown up
  if (pw.up > 1.5) { loft = max(loft, min(loft + pw.up * dt * 0.8 + dt * (1.5 + 9.0 * max(g0, 0.0)), 22.0)); }
  ${DOWNBURST && DUSTWALL ? `// (round W11: a downburst's gust front lifts what its outflow picked up into a wall: the head rises at a third of
  // the outflow there, to twice the outflow's depth, game/downburst.js WALL; the 1.5 m/s fall is held off while it does)
  if (U.extra[3].z > 0.0) {
    for (var i = 0; i < 4; i++) {
      let sa = U.streams[i * 2]; let se = U.streams[i * 2 + 1]; if (sa.w <= 0.0 || se.w <= 0.0) { continue; }
      let dd = distance(cellPos(p), sa.xy); let x = dd / max(se.w, 1.0);
      let wh = ${WALL.rise} * burstAt(dd, se.w, sa.w, 10.0) * smoothstep(${WALL.from.toFixed(2)}, ${(WALL.from + 0.3).toFixed(2)}, x) * (1.0 - smoothstep(${(WALL.to - 0.5).toFixed(2)}, ${WALL.to.toFixed(2)}, x));
      if (wh > 0.0) { loft = max(loft, min(loft + dt * (wh + 1.5 + 9.0 * max(g0, 0.0)), min(${WALL.headZm.toFixed(1)} * max(${BURST.zmShare} * se.w, ${BURST.zmMin.toFixed(1)}), ${WALL.top.toFixed(1)}))); }
    }
  }` : ''}
  // a whirl carries what is in its air up its column
  if (whirl.w > 0.0) { loft = max(loft, mob[0].z); loft = max(loft, min(loft + whirl.z * dt * 0.9 + dt * (1.5 + 9.0 * max(g0, 0.0)) * min(whirl.w * 3.0, 1.0), 40.0 * min(whirl.w, 1.0))); }
  // (gravity made heavy presses it down, a whirl's column too: under twice the weight nothing hangs higher than
  // 6 m, under five times 1 m)
  if (g0 > 1.5) { loft = min(loft, 24.0 / (g0 * g0)); }
  // the middle of a gather held a while bears up what is in its air (dust, snow, leaves, the water it draws up);
  // let go, it all comes down where it hung
  let gc = gatherCore(cellPos(p));
  if (gc.y > 0.0) { loft = max(loft, min(mAdv.z + dt * 8.0, gc.y)); }
  let low = 1.0 - smoothstep(0.3, 1.2, loft);                    // 1 when nothing is being held up here

  let bare = step(depth, 0.01);
  let dry = 1.0 - min(s0.x * 1.15, 0.97);
  // under water the sand in transport rides the water, not the wind
  let under = step(0.05, depth);
  let vw = v0.xy; let sw = length(vw);
  let aWater = textureSampleLevel(tA, sLin, uv - vw * dt / U.a.z / f32(n), 0.0).x;
  let carried = mix(a.x, aWater + (a.x - aC.x), under);
`}
  // sand: picked up where the wind is strong and the sand is bare, dry and not glass; dropped where it slackens
  let openSand = bare * step(snow, 0.01) * step(x0.z, 0.5) * step(v0.z, 0.02)${POWERGROUND ? ' * (1.0 - smoothstep(1.0, 2.0, x0.w))' : ''};     // (not under snow, glass or ice${POWERGROUND ? ', nor frozen hard (round G4: the grip over 1)' : ''})
  // (the shape of the ground: the wind speeds up climbing a windward face and drops in the lee of a crest or a wall
  // for several times its height; so the windward side is scoured and the lee fills: dunes walk, drifts build)
  var uS = u;
  ${SAND_MOTION ? 'var crest = 0.0;' : ''}
  if (u > 6.0 || dot(aC.xyz, vec3f(1.0)) > 0.01) {
    let wd = wnd.xy / max(u, 0.1); let upw = vec2i(i32(round(-wd.x)), i32(round(-wd.y)));
    let h0s = textureLoad(tHs, p, 0).r;
    let h1 = textureLoad(tHs, clamp(p + upw, vec2i(0), m), 0).r;
    let h3 = textureLoad(tHs, clamp(p + upw * 3, vec2i(0), m), 0).r;
    let hd = textureLoad(tHs, clamp(p - upw, vec2i(0), m), 0).r;
    let hd3 = textureLoad(tHs, clamp(p - upw * 3, vec2i(0), m), 0).r;
    // (only the slope too small for the 12 m wind grid to see: the grid already speeds the air up over hills)
    let riseFine = (hd - h1) / (2.0 * cell) - (hd3 - h3) / (6.0 * cell);
    let shade = max((h1 - h0s) / cell, (h3 - h0s) / (3.0 * cell)) - 0.12;
    uS = u * clamp(1.0 + 1.3 * riseFine, 0.75, 1.35) * (1.0 - 0.8 * clamp(shade * 3.5, 0.0, 1.0));
    ${SAND_MOTION ? `// A sharp break from rising to falling ground loosens the lip. The same five heights
    // distinguish it from a smooth flank. Only in a breeze, never digging harder in a storm.
    crest = clamp(((h0s - h1) + (h0s - hd)) / cell - 0.08, 0.0, 0.45) * clamp(12.0 - uS, 0.0, 4.0);` : ''}
  }
  // (what counts for picking things up: the wind, or how hard winds are clashing here; a storm digs three times as fast)
  let uLift = max(uS, pw.clash * 0.9);
  // More pickup in a gust off a crest. Same 7 m/s threshold on the flat and same rate in a full storm.
  // (The flat's rate is build 1123's again, 0.2 mm/s for each (m/s)^2 over the threshold, rising to 0.6 in a storm:
  // build 1124 raised it to 0.44 everywhere with the crest's, and a desert under a steady wind blew away more than
  // twice as fast. The crest keeps its bonus, through the wind it adds.)
  ${SAND_MOTION ? `let pickup = ${MEMORY ? '0.2 * (1.0 + 2.0 * smoothstep(12.0, 25.0, uLift))' : 'mix(0.44, 0.60, smoothstep(12.0, 25.0, uLift))'} * pow(max(max(uS + crest, uLift) - 7.0, 0.0), 2.0);
  var es = min(pickup * dt * openSand * dry, sand * 400.0);`
    : 'var es = min(0.2 * pow(max(uLift - 7.0, 0.0), 2.0) * (1.0 + 2.0 * smoothstep(12.0, 25.0, uLift)) * dt * openSand * dry, sand * 400.0);'}
  // (what grows there holds the sand down: a bloomed patch stands while the bare dune round it blows away; burn it
  // and it moves again)
  es *= 1.0 - 0.85 * smoothstep(0.15, 0.6, s0.z);
  // (a heavy load cannot stay up: it is dumped close to where it was lifted, which is what builds a bank down wind)
  var ds = carried * clamp(dt * (0.10 + 1.8 * max(0.0, 1.0 - uS / 7.0) + min(carried / 30.0, 1.5) * max(0.0, 1.0 - uS / 26.0)), 0.0, 1.0) * low;
  ${DRIFTS ? `// (the speed the air carries it on from cell to cell at: the transport's limit, 0.45 of a cell a step)
  // (each side carries its own component no faster than the transport's limit: off the axes the two together)
  let uT = length(clamp(wnd.xy, vec2f(-0.45 * cell / baseDt()), vec2f(0.45 * cell / baseDt())));
  // Round G2 (game/drift.js): the air's load goes toward what Owen's flux carries at this wind, over the saturation
  // length, instead of the pickup above and a drop that grew with the load. Where the wind slows (the lee of a crest,
  // the shelter of a wall: uS) what it can no longer carry comes down; it takes up only from open, dry sand (roots
  // hold it), but lays down anywhere. The threshold is the sand's own (u*t 0.22 m/s: 6.3 m/s at 10 m), and a crest's
  // lip adds to the wind as before. Nothing is made or lost: what the air gains the bed loses.
  {
    let eqS = loadEq(max(${SAND_MOTION ? 'uS + crest' : 'uS'}, uLift), uT, ${f32s(DRIFT.sand.ust)}, ${f32s(DRIFT.sand.rho)});
    let dS = (eqS - carried) * relaxOf(dt, uT, ${f32s(DRIFT.sand.fall)});
    // (no more than 40 % of the bed a step, as before: with a slide's knock, at most half, and the lift, at most half
    // again of the bed, they never take more than there is)
    es = min(max(dS, 0.0) * openSand * dry * (1.0 - 0.85 * smoothstep(0.15, 0.6, s0.z)), sand * 400.0);
    ds = max(-dS, 0.0) * low;
  }` : ''}
  if (under > 0.5) {      // running water: scours above about 0.7 m/s, drops its load below about 0.4 m/s
    es = min(14.0 * pow(max(sw - 0.7, 0.0), 2.0) * dt * step(x0.z, 0.5), sand * 400.0);
    ds = carried * clamp(dt * (0.05 + 2.5 * max(0.0, 1.0 - sw / 0.4)), 0.0, 1.0);
  }
  // snow
  // (snow that has lain a while is packed by the wind: a breeze that would lift fresh snow only smokes it off the
  // crests; a storm still strips it)
  var en = min(0.3 * pow(max(uLift - 6.0, 0.0), 2.0) * dt * bare, snow * 400.0);
  en *= (1.0 - smoothstep(-1.5, 0.0, s0.y)) * (1.0 - min(s0.x * 2.0, 1.0));     // (wet snow, near melting, sticks: it does not blow)
  ${DRIFTS ? 'var' : 'let'} dn = a.y * clamp(dt * (0.06 + 1.2 * max(0.0, 1.0 - uS / 5.0)), 0.0, 1.0) * low;
  ${DRIFTS ? `// (round G2: fresh snow drifts by the same law, threshold u*t 0.20 m/s, 300 kg/m3: drifts build behind what
  // shelters it; wet snow near melting is not taken up)
  {
    let eqN = loadEq(uLift, uT, ${f32s(DRIFT.snow.ust)}, ${f32s(DRIFT.snow.rho)});
    let dN = (eqN - a.y) * relaxOf(dt, uT, ${f32s(DRIFT.snow.fall)});
    en = min(max(dN, 0.0) * bare * (1.0 - smoothstep(-1.5, 0.0, s0.y)) * (1.0 - min(s0.x * 2.0, 1.0)), snow * 400.0);
    dn = max(-dN, 0.0) * low;
  }` : ''}
  // leaves: off the ground when dry, and torn from the crowns
  let el = min(1.5 * max(uLift - 6.5, 0.0) * dt * bare * step(s0.x, 0.6), leaves * 400.0);
  let dl = a.z * clamp(dt * (0.25 + 2.0 * max(0.0, 1.0 - u / 6.5)), 0.0, 1.0) * low;
  let torn = stripOf(x0.y, u) * 60.0;
  // the player running through loose stuff kicks it up (as much a second at every schedule: the amounts below are a
  // step's at the phone's, a step of 4/30 s; until build 1145 they were a step's at any schedule, so 4x as much a second
  // ran every frame)
  let kick = falloff(distance(cellPos(p), U.foot.xy), 2.6) * clamp(U.c1.y / 6.0, 0.0, 1.0) * U.c1.x * bare * (dt * 7.5);
  let kl = min(leaves * 1000.0 * 0.3, kick * 6.0); let kn = min(${DRIFTS ? 'max(snow * 500.0 - en, 0.0)' : 'snow * 400.0'}, kick * 1.5 * step(0.02, snow));
  // A slide also knocks fines loose, counted in mm like the kick. Pay for both from the bed left after
  // the wind and any lift, even where the three coincide on a thin layer.
  ${SAND_MOTION ? `let ks = min(max(sand * 500.0 - es, 0.0), (kick * 1.35 + min(moveSand * 2.0, dt * 1.5)) * openSand * dry);`
    : 'let ks = min(sand * 400.0, kick * 0.6 * openSand * dry);'}
  // reversed gravity lifts what lies on top
  let lf = liftOf(g0);
  let ls = sand * lf * openSand; let ln = snow * lf * bare; let ll = leaves * lf;
  sand += (ds - es - ks) * 0.001 - ls;
  snow += (dn - en - kn) * 0.001 - ln;
  leaves += (dl - el - kl) * 0.001 - ll;
  var air = vec4f(carried - ds + es + ks + ls * 1000.0, a.y - dn + en + kn + ln * 1000.0, a.z - dl + el + kl + torn + ll * 1000.0, a.w);
  // embers: thrown up by fire, carried on, dying out
  air.w = a.w * exp(-dt * 0.4) + s0.w * (0.3 + 0.12 * u) * dt * 6.0;
  // lifted water: taken from the water under it, and let down again when the lift ends
  // (what comes down is exactly what the water stage adds to the water under it: same amount, same old values)
  wair = max(wair${MEMORY ? '' : ' - mob[0].w * settleOf(mob[0].z)'}, 0.0) + depth * lf + depth * spoutOf(cellPos(p)) + depth * clashLiftOf(cellPos(p)) + depth * splashOf(cellPos(p)) + depth * gc.x;

  // ---- melting, burning, ash
  snow -= meltOf(lay[0].y, s0.y);
  let rainHere = textureSampleLevel(tK, sLin, skyUV(cellPos(p)), 0.0).x + U.wind.w;
  ${MEMORY ? `// snowfall when it is cold enough: the water that falls, as snow of SNOW_RHO (game/drift.js, 350 kg/m3: snow that has
  // settled a little; the same the melt gives back, 0.35 m of water a metre, and the wind drifts). Until this round it
  // came down at 3 times its water and melted at 0.35: each freeze and thaw made 5 % more water.
  snow += rainHere * dt * ${f32s(1000 / SNOW_RHO)} * step(s0.y, 0.5);` : 'snow += rainHere * dt * 3.0 * step(s0.y, 0.5);               // snowfall when it is cold enough'}
  leaves -= burnLeavesOf(lay[0].z, s0.w);
  ash += s0.w * 0.0012 * dt;
  ash += a.w * 0.00006 * dt;                                    // soot falls out of the smoke down wind
  ash -= min(ash, 0.00002 * max(u - 6.0, 0.0) * dt * bare);

  // ice broken by heavy gravity lies where it was as rubble (counted with the snow)
  if (v0.z > 0.0) { snow += shatterOf(cellPos(p), v0.z) * 1.4; }     // (rubble takes more room than the slab it was)
  // ---- the newer powers
  let qc = cellPos(p);
  if (U.more.y + U.more.z + U.more.w > 0.0) {
    // a ring of force throws up what lies loose
    let sh = shockAt(qc).z;
    let blast = clamp(sh * dt * 3.0, 0.0, 0.6);
    if (blast > 0.0) {
      let bs = sand * blast * step(x0.z, 0.5); let bn = snow * blast; let bl = leaves * blast;
      sand -= bs; snow -= bn; leaves -= bl;
      air += vec4f(bs, bn, bl, 0.0) * 1000.0;
      loft = max(loft, min(sh * 2.5, 7.0));
    }
    // bloom: soot and dead leaves go back into the soil
    let gr = growAt(qc);
    ash -= ash * min(1.0, dt * gr * 0.6); leaves -= leaves * min(1.0, dt * gr * 0.08);
    // fog over freezing ground freezes out of the air and falls as snow
    snow += fogAt(qc) * 0.004 * dt * step(s0.y, -0.5);
  }
  // ---- the space power: what lies loose at the entrance falls in, and comes out at the same place in the exit
  // (the exit's cell reads what its entrance cell gives up: the same amount, from the same old values)
  if (U.portal[0].w > 0.0) {
    let tk = portalTake(qc);
    if (tk > 0.0) { air -= aC * tk; }          // (what lay on the ground here was taken out before the slides)
    let pin = portalFrom(p); let tf = portalTake(cellPos(pin));
    if (tf > 0.0 && all(pin == clamp(pin, vec2i(0), m))) {
      // (it is thrown out into the air, a few metres up, on the wind the hole blows: it lands spread round the exit;
      // right in the middle, where that wind is still, it is let down at once rather than piling up in the air)
      let lf2 = textureLoad(tL, pin, 0);
      air += (vec4f(lf2.xyz, 0.0) * 1000.0 + textureLoad(tA, pin, 0)) * tf; ash += lf2.w * tf;
      let dx = distance(qc, U.portal[0].xy + U.portal[1].zw * U.a.z) / max(U.portal[0].z, 0.5);
      loft = max(loft, 4.0 * smoothstep(0.15, 0.5, dx));
    }
  }
  // ---- rewind: sand, snow and what lay on the ground go back to how they were; what hung in the air is gone
  if (tq.y > 0.0) {
    let k = min(1.0, baseDt() * tq.y * 1.2); let l0 = textureLoad(tL0, p, 0);
    sand = mix(sand, l0.x, k); snow = mix(snow, l0.y, k); leaves *= 1.0 - k; ash *= 1.0 - k; air *= 1.0 - k; wair *= 1.0 - k; loft *= 1.0 - k;
  }
  // ---- the black hole swallows what lies near it, and what hangs in the air there
  let eaten = swallowOf(qc, true);
  if (eaten > 0.0) { sand *= 1.0 - eaten; snow *= 1.0 - eaten; leaves *= 1.0 - eaten; ash *= 1.0 - eaten; air *= 1.0 - eaten; wair *= 1.0 - eaten; }
  // ---- more than twenty metres hanging over one cell cannot stay up (and would not fit the 16-bit store): it comes down
  let spill = max(air.xyz - vec3f(20000.0), vec3f(0.0));
  air = vec4f(air.xyz - spill, air.w); sand += spill.x * 0.001; snow += spill.y * 0.001; leaves += spill.z * 0.001;
  sand = finiteOr(sand, lay[0].x); snow = finiteOr(snow, lay[0].y); leaves = finiteOr(leaves, lay[0].z); ash = finiteOr(ash, lay[0].w);
  air = vec4f(finiteOr(air.x, 0.0), finiteOr(air.y, 0.0), finiteOr(air.z, 0.0), finiteOr(air.w, 0.0));
  let slideS = max(mob[0].x * exp(-dt * 2.2), clamp(moveSand / 0.006, 0.0, 1.0));
  // (snow that is running throws up a cloud of powder: an avalanche smokes)
  let powder = min(max(snow, 0.0), moveSnow * 0.02 * step(0.3, mob[0].y));     // (a small share of the snow: the cloud is mostly air)
  ${MEMORY ? `// (it hangs at 3 m as it is thrown up; what already hung there keeps its own height: the cell's height is the two's,
  // weighted by their mass. Until this round every step a slope kept running set the whole cloud over it back to 3 m,
  // and nothing over 1.2 m comes down, so the powder over a long avalanche hung there as long as it ran: on the lab's
  // hill two fifths of its snow, in a calm, coming down only when the snow stopped running)
  if (powder > 0.0) { let mAir = max(air.x + air.y + air.z, 0.0); snow -= powder; air.y += powder * 1000.0; loft = (loft * mAir + 3.0 * powder * 1000.0) / (mAir + powder * 1000.0); }` : 'if (powder > 0.0) { snow -= powder; air.y += powder * 1000.0; loft = max(loft, 3.0); }'}
  ${AVALANCHE ? 'var' : 'let'} slideN = max(${AVALANCHE ? 'min(mob[0].y, 1.0)' : 'mob[0].y'} * exp(-dt * 1.2), clamp(moveSnow / 0.004, 0.0, 1.0));
  ${AVALANCHE ? `// ---- round G6 (game/avalanche.js): a slab releases where the load on its weak layer, with what a trigger adds,
  // outgrows the layer (Foehn's index S = tau_p / (tau + dtau) under 1: tau = rho g h sin cos, over 0.3 m of snow on 30
  // to 50 degrees), and the flow runs at its Voellmy-Salm speed: gaining g (sin - mu cos), losing g u^2 / (xi h), out onto
  // the flat until it stops; the snow it runs over goes with it, the speed weighted by mass. Only where snow lies deep
  // or flows: nothing on bare ground.
  if (lay[0].y > ${f32s(AVAL.minDepth)} || flowing0 || flowIn > 0.0) {
    let th = atan2(steepDrop, cell);
    var going = flowing0; var u = u0Old;
    if (!going && lay[0].y > ${f32s(AVAL.minDepth)}) {
      let deg = degrees(th);
      if (deg >= ${f32s(AVAL.minSlope)} && deg <= ${f32s(AVAL.maxSlope)}) {
        let tau = ${f32s(AVAL.rho * AVAL.g)} * lay[0].y * sin(th) * cos(th);
        // (what triggers add at the weak layer: a foot on it some ${AVAL.foot} Pa (Foehn: a skier 0.2..0.6 kPa near the
        // surface), heavy gravity its own weight again, a ring of force or a bolt the blast's ${AVAL.blast} Pa)
        let foot = falloff(distance(cellPos(p), U.foot.xy), 2.5) * U.c1.x * ${f32s(AVAL.foot)};
        let dtau = foot + tau * max(heavyAt(cellPos(p)).x, 0.0) + (shockAt(cellPos(p)).z + strikeAt(cellPos(p))) * ${f32s(AVAL.blast)};
        if (${f32s(AVAL.tauP)} < tau + dtau) { going = true; u = 0.0; }
      }
    }
    if (going) {
      u = avSpeed(u, max(lay[0].y, 1e-3), th, dt);
      if (u < ${f32s(AVAL.stopU)} && sin(th) <= ${f32s(AVAL.mu)} * cos(th)) { going = false; u = 0.0; }
    }
    // (the speed of what is here after: its own flow's, if it flows, and what came in, by mass; what lay at rest goes
    // with what runs over it, entrained)
    let keepF = max(lay[0].y - flowOut, 0.0);
    let massF = keepF + flowIn;
    if (flowIn > 0.0) { u = (u * select(0.0, keepF, going) + momIn) / max(massF, 1e-6); going = true; }
    if (going && u > 0.0) { slideN = 2.0 + min(u / AV_UMAX, 1.0); }
  }` : ''}
  // stored as 16-bit floats, rounded at random so that small changes are not lost (see dither16)
  let stored = vec4f(dither16(sand, cellRand(p, 1u)), dither16(snow, cellRand(p, 2u)), dither16(leaves, cellRand(p, 3u)), max(ash, 0.0));
  textureStore(oL, p, stored);
  // (what is in the air is stored as 16-bit floats too, rounded at random: a dune's worth hanging over one cell
  // would otherwise lose every small amount added to it)
  let airS = max(air, vec4f(0.0));
  textureStore(oA, p, vec4f(dither16(airS.x, cellRand(p, 4u)), dither16(airS.y, cellRand(p, 5u)), dither16(airS.z, cellRand(p, 6u)), airS.w));
  textureStore(oM, p, vec4f(slideS, slideN, loft, max(wair, 0.0)));
  // the solid surface everything else stands on, flows over and is drawn from
  textureStore(oH, p, vec4f(gnd[0] + stored.x + stored.y + v0.z, 0.0, 0.0, 0.0));
}
`;

// The state of the ground: wetness, temperature, fuel and fire; char, leaves on the trees, glass, and how
// firmly the ground grips loose sand.
export const GROUND = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tL : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tX : texture_2d<f32>;
@group(1) @binding(5) var tA : texture_2d<f32>;
@group(1) @binding(6) var tWind : texture_2d<f32>;
@group(1) @binding(7) var tK : texture_2d<f32>;
@group(1) @binding(8) var tGround0 : texture_2d<f32>;   // the ground as the map was built
@group(1) @binding(9) var tE : texture_2d<f32>;         // marks: cracked 0..1, pressed down (m), flattened 0..1
@group(1) @binding(10) var tOrig : texture_2d<f32>;     // as the map was built: fuel, crowns, flowers, grass (what bloom and rewind bring back)
@group(1) @binding(11) var tM : texture_2d<f32>;        // how high what is in the air hangs (embers light only where they come down)
@group(1) @binding(12) var tKind : texture_2d<f32>;     // b: how damp the water under it keeps the ground (it never dries below that)
@group(1) @binding(13) var tSh : texture_2d<f32>;       // the land's shadow: y how far the top that shades a spot stands above it
@group(1) @binding(14) var sLin : sampler;
@group(1) @binding(15) var oS : texture_storage_2d<rgba16float, write>;
@group(1) @binding(16) var oX : texture_storage_2d<rgba16float, write>;
@group(1) @binding(17) var oG : texture_storage_2d<r32float, write>;      // the ground as it is now
@group(1) @binding(18) var oE : texture_storage_2d<rgba16float, write>;
${CRATERS || SLOPES || POWERGROUND ? `@group(1) @binding(19) var<storage, read_write> groundMem : array<atomic<u32>>;      // a crater's sums (see craterAt); [2] the earth slid (G3); [3..6] a crush's rim (G4)
@group(1) @binding(20) var<storage, read_write> wOut : array<u32>;     // the tile words it leaves for the water (see REST)` : `@group(1) @binding(19) var<storage, read_write> wOut : array<u32>;     // the tile words it leaves for the water (see REST)`}
${REST}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u, @builtin(workgroup_id) wid : vec3u, @builtin(local_invocation_index) li : u32) {
  let w = groundCell(id);
  if (w != 0u) { atomicOr(&wgFlag, w); }
  workgroupBarrier();
  if (li == 0u) { wOut[i32(wid.y) * restTiles() + i32(wid.x)] = atomicLoad(&wgFlag); }
}

// One cell of the ground state. Returns its bit of the tile word: 1 it is above 0 degrees.
fn groundCell(id : vec3u) -> u32 {
  ${NEIGH_T.replace('{ return; }', '{ return 0u; }')}
  // (the marks are left as they are while no power that makes them has acted for two runs: see U.rest.z)
  let marksRest = U.rest.z > 0.5;
  let s0 = textureLoad(tS, p, 0);
  let sn = array<vec4f, 4>(textureLoad(tS, pL, 0), textureLoad(tS, pR, 0), textureLoad(tS, pD, 0), textureLoad(tS, pU, 0));
  let E = array<vec2f, 4>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, -1.0), vec2f(0.0, 1.0));
  let PN = array<vec2i, 4>(pL, pR, pD, pU);
  let x0 = textureLoad(tX, p, 0);
  let l0 = textureLoad(tL, p, 0);
  let v0 = textureLoad(tV, p, 0);            // water here: velocity x, z, ice, depth
  let a0 = textureLoad(tA, p, 0);
  let uv = (vec2f(p) + 0.5) / f32(n);
  let q = cellPos(p);
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0);
  let wnd = vec4f(powerWindZ(q, wF.xy, 13.0).v + whirlAt(q, 1.0).xy + portalWind(q) + gravAir(q), wF.z, wF.w);      // (13 m: the crowns')
  let u = length(wnd.xy);
  // wind feeds a fire: fanned, it catches faster, burns hotter and eats its fuel sooner
  let fan = clamp(u / 14.0, 0.0, 2.0);
  let h0 = textureLoad(tH, p, 0).r;

  var wet = s0.x; var T = s0.y; var fuel = s0.z; var fire = s0.w;
  var char = x0.x; var canopy = x0.y; var glass = x0.z;
  let underWater = step(0.012, v0.w);
  let snowy = step(0.02, l0.y);
  let covered = max(underWater, snowy);

  // ---- heat: spreads a little by itself, much more from burning neighbours down the wind and up the slope
  let Tamb = max(U.b.y - U.b.z * max(h0, 0.0), -40.0);          // (no colder than -40 on the highest peaks of a world)
  let hN4 = vec4f(textureLoad(tH, pL, 0).r, textureLoad(tH, pR, 0).r, textureLoad(tH, pD, 0).r, textureLoad(tH, pU, 0).r);
  var heatIn = 0.0; var lap = 0.0;
  for (var i = 0; i < 4; i++) {
    lap += sn[i].y - T;
    let toMe = -E[i];
    let hn = hN4[i];
    // (round 2: a real grass fire in a strong wind is a long narrow tongue, 3 to 8 times as long as it is wide, and
    // its back only creeps; up a slope it runs about twice as fast for every ten degrees. Until then this was
    // 140 + 16 x the wind down the line + 160 x the climb: at 22 m/s the head ran only 3.5 times the calm rate, the
    // back as fast as in a calm (a fat blob, 2.1 long to 1 wide on the rig), and a 20 degree slope gave x1.4.
    // Now: downwind up to 6 times, against the wind a third at 22 m/s (fireWind); uphill 2^(5.7 x rise per metre),
    // x2 at 10 degrees and at most 8; downhill 2^(-2.9 x fall), never under a third.
    // The base went from 140 to 125 so that the calm spread stays about as it was.)
    // (worked out only beside a burning neighbour: everywhere else it adds nought, and this loop runs for every cell
    // of the window each step, so the phone skips it there. Review of round 2: unbranched, it cost every cell four
    // fireWinds and four exp2s)
    if (sn[i].w > 0.0) {
      let wf = fireWind(dot(toMe, wnd.xy), u);
      let dh = (h0 - hn) / cell;
      // (clamped before the power, not after: a cell beside a cliff, tens of metres a cell, would raise 2 past what a
      // float holds; 2^3 = 8, 2^-1.6 = 0.33)
      let slopeF = exp2(clamp(select(2.9, 5.7, dh > 0.0) * dh, -1.6, 3.0));
      heatIn += sn[i].w * 125.0 * wf * slopeF;
    }
  }
  // (fuel and damp differ from spot to spot, so a front runs on ragged, not as a diamond with straight edges; and
  // beside a front the corners catch too. The spread of it was 0.6..1.4 until round 2: narrowed to 0.75..1.25 so
  // that the wind's and the slope's shape reads through it)
  heatIn *= 0.75 + 0.5 * hash21(vec2f(p) * 0.618 + 17.0);
  // (the corners as the sides: down the wind more, against it less, else a fire's back went on creeping through them)
  if (T > Tamb + 15.0) {
    let wd = wnd.xy * 0.7071;
    heatIn += 45.0 * (textureLoad(tS, clamp(p + vec2i(-1, -1), vec2i(0), m), 0).w * fireWind(wd.x + wd.y, u) + textureLoad(tS, clamp(p + vec2i(1, -1), vec2i(0), m), 0).w * fireWind(wd.y - wd.x, u)
                    + textureLoad(tS, clamp(p + vec2i(-1, 1), vec2i(0), m), 0).w * fireWind(wd.x - wd.y, u) + textureLoad(tS, clamp(p + vec2i(1, 1), vec2i(0), m), 0).w * fireWind(-wd.x - wd.y, u));
  }
  // flames only get so hot: the nearer the ground is to flame heat, the less a fire next door adds
  let room = clamp(1.0 - T / (950.0 + 280.0 * min(fan, 1.25)), 0.0, 1.0);
  T += lap * 0.0015 * PERIOD + heatIn * dt * room;
  // ---- fire
  let litter = min(l0.z * 8.0, 1.0);
  let burnable = (fuel + litter + canopy * smoothstep(0.4, 0.8, fire)) * (1.0 - covered);
  let Tign = 280.0 + 600.0 * wet;
  // (not where time is being turned back: until round 3 the rewind gave the grass back while the ground was still
  // hotter than this, and the burnt ring blazed again under REWIND x2)
  if (T > Tign && burnable > 0.01 && tq.y < 0.05) { fire += dt * 1.3 * (1.0 + 0.9 * fan) * (1.0 - fire) * min(burnable * 4.0, 1.0); }
  // (a hard wind blows a small flame out, but only makes a big one roar)
  fire -= dt * fire * (0.3 + 2.5 * step(burnable, 0.01) + 8.0 * covered + 3.0 * wet * wet + 0.25 * max(u - 22.0, 0.0) * (1.0 - smoothstep(0.2, 0.55, fire)));
  fire = clamp(fire, 0.0, 1.0);
  fuel = max(fuel - dt * 0.055 * (1.0 + 0.6 * fan) * fire, 0.0);
  canopy = max(canopy - dt * 0.18 * fire * smoothstep(0.4, 0.8, fire) - stripOf(canopy, u), 0.0);
  char = min(char + dt * fire * 0.3, 1.0);
  T += dt * fire * 220.0 * (1.0 + 0.5 * fan) * room;
  // burnt ground greens again over some minutes, faster where it is damp; the char weathers away as it does
  if (char > 0.02 && fire < 0.01 && T < Tamb + 20.0) {
    let o = textureLoad(tOrig, p, 0);
    fuel = min(fuel + max(o.x - fuel, 0.0) * dt / 240.0 * (0.4 + 0.6 * wet), max(o.x, fuel));
    char = max(char - dt / 600.0 * smoothstep(0.3, 0.8, fuel / max(o.x, 0.05)), 0.0);
  }
  // embers that come down on dry fuel start new fires
  T += a0.w * dt * 55.0 * (1.0 - wet) * min(fuel + litter, 1.0) * (1.0 - covered) * room * (1.0 - smoothstep(1.0, 6.0, textureLoad(tM, p, 0).z));
  // the fire power
  var pourNear = 0.0;
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    // (the water power's pour or surge near by: for the water that wears bare ground away, below)
    if (b.p.w == 3.0) { pourNear = max(pourNear, areaOf(strokeDist(b, q), min(b.p.z, 300.0) + 90.0)); }
    if (b.p.w == 2.0) {
      let d2 = strokeDist(b, q);
      if (b.d.w > 2.5) {
        // FIRE OUT (powers.js FIREOUT, mode 3): every flame under it goes out at once, and every hot spot cools
        let f = areaOf(d2, b.p.z);
        fire = max(fire - fire * f * min(dt * 14.0, 1.0), 0.0);
        T = mix(T, min(T, Tamb + 25.0), f * min(dt * 7.0, 1.0));
      } else if (b.d.w > 1.5) {
        // a FIREBALL in the air (powers.js FIREBALL, mode 2): it heats the ground only where it skims it (its
        // strength above 1 says how much)
        T += max(b.d.z - 1.0, 0.0) * dt * areaOf(d2, b.p.z * 2.0);
      } else if (b.d.w > 0.5) {
        // the heat that is HELD (and the patch a fireball leaves burning): it may go on up to the new ceiling, and
        // past the old one it takes better (ground that glows soaks it up), so that held at the full on a small area
        // it gets to the top in six or seven seconds, against the cooling
        let f = areaOf(d2, b.p.z); T += b.d.z * dt * f * (1.0 + 0.6 * smoothstep(1200.0, 3000.0, T)); char = min(char + f * dt * 0.00012 * b.d.z * (1.0 - covered), 1.0);
        // WHITE HEAT is felt from afar: heat held hard on a small area (more than 1200 degrees a second) warms what
        // stands round it out to three times as far: at the full, enough to set dry grass, trees and houses
        // alight two areas away
        T += max(b.d.z - 1200.0, 0.0) * 0.1 * dt * areaOf(d2, b.p.z * 3.0) * (1.0 - covered);
      } else {
        // a tapped flame: as hot as it ever got, no hotter (the old ceiling is its own now)
        let f = areaOf(d2, b.p.z); T = max(T, min(T + b.d.z * dt * f, 1600.0)); char = min(char + f * dt * 0.00012 * b.d.z * (1.0 - covered), 1.0);
      }
    }
    // the ice power: deep cold over its area, and no fire lives in it
    // (how cold, by how much of the power is used: a touch of it is a frost; all of it, the deepest cold there is)
    if (b.p.w == 5.0) { let f = areaOf(strokeDist(b, q), b.p.z * 1.25); let k = clamp(b.d.w, 0.0, 1.0); T = min(T, mix(T, mix(-4.0, -45.0, k), f * (1.0 - exp(-dt * (0.45 + 1.1 * k))))); fire = max(fire - fire * f * dt * (1.0 + 5.0 * k), 0.0); }
  }
  // the sun warms what it falls on, most on slopes that face it; the land's shadow, cloud and snow keep it cool
  let nrm = normalize(vec3f((hN4.x - hN4.y) / (2.0 * cell), 1.0, (hN4.z - hN4.w) / (2.0 * cell)));
  let sunOn = max(dot(nrm, normalize(U.sun.xyz)), 0.0) * (1.0 - smoothstep(0.3, 1.5, textureSampleLevel(tSh, sLin, uv, 0.0).y))
            * textureSampleLevel(tK, sLin, skyUV(q), 0.0).y;
  let Tsun = Tamb - 1.5 + 16.0 * sunOn * mix(0.8 - 0.4 * wet, 0.15, max(snowy, step(0.02, v0.z))) * (1.0 - 0.7 * underWater);
  // cooling toward the air (water keeps its heat far longer); water boils off heat, snow soaks it up while it melts
  T += (Tsun - T) * (1.0 - exp(-dt * (0.25 + 0.01 * u) * (1.0 - 0.9 * underWater)));
  // (a spring's water comes out of the ground at about four degrees, whatever the air: it warms its own ring only.
  // Until round 2 this was T = max(T, 4 * falloff), which outside every ring is max(T, 0): on every map with springs
  // no ground could be colder than 0, so snow never blew (the lift below needs it under -1.5) and the Ice power's
  // cold was undone in the same step)
  for (var i = 0; i < 4; i++) { let sp = U.sources[i]; if (sp.w > 0.0) { T = mix(T, max(T, 4.0), falloff(distance(q, sp.xy), sp.w * 1.5)); } }
  if (underWater > 0.5 && T > 100.0) { T -= (T - 100.0) * min(dt * 6.0, 1.0); }
  if (snowy > 0.5 && T > 0.0) { T -= T * min(dt * 2.5, 1.0); }
  if (v0.z > 0.02 && T > 0.0) { T -= T * min(dt * 2.5, 1.0); }
  // ---- the newer powers
  let newer = U.more.x + U.more.y + U.more.z + U.more.w + U.portal[0].w;
  var shock = 0.0; var grow = 0.0; var fogHere = 0.0;
  if (newer > 0.0) {
    // a bolt of lightning: a few thousand degrees for a moment (it sets alight, fuses sand to glass, boils water)
    let st = strikeAt(q);
    // (as far as the old ceiling of 1600 degrees and no further: the new one is the fire power's)
    T = max(T, min(T + st * 26000.0 * dt, 1600.0)); char = min(char + st * dt * 3.0 * (1.0 - covered), 1.0);
    if (st > 0.0) {
      fire = max(fire, min(st, 1.0) * smoothstep(0.1, 0.4, canopy) * (1.0 - covered));
      canopy = max(canopy - canopy * min(st * dt * 3.0, 1.0), 0.0);
    }
    shock = shockAt(q).z; grow = growAt(q); fogHere = fogAt(q);
    // a ring of force blows a small fire out (a big one it only fans), and strips leaves from the crowns
    fire = max(fire - fire * shock * dt * 7.0 * (1.0 - smoothstep(0.5, 0.9, fire)), 0.0);
    canopy = max(canopy - canopy * min(shock * dt * 5.0, 1.0), 0.0);
    // fog: everything it lies on is damp and cool, and fires gutter in it
    // (round 2: a full Mist over a grass fire hardly checked it, 171 to 252 m2 burning on the rig while it was held:
    // the damp came at 0.35 a second and the flames died at 1.2 a second, and a front needs some 1.5 s of damp before
    // it fails to catch. Thick fog (a puff, or a bank laid over less than the whole map: game/powers.js BANK.feltNear) now
    // soaks at up to 0.9 and quenches at up to 2.5: on the rig a Mist held on a grass fire (a bank 430 m round) stops
    // its spread after about three seconds, 126 m2 burning at 3 s and still at 5 s, where it went on to 225 m2. Thin
    // fog, as the whole map's bank is at most, is as it was)
    let thickFog = smoothstep(0.3, 0.65, fogHere);
    ${POWERGROUND ? `// (round G4: fog wets what it lies on only as fast as its droplets settle and drip: 0.05..0.5 mm of water an hour
    // (fog deposition), here x10, a game's choice, labelled: 5 mm an hour at full fog, which the ground takes as its
    // rain does (400 x the water in m: 2.5 mm soaks dry ground): some half an hour to soak it. It puts fires out by
    // cooling them and by its own quench below, not by soaking the ground in seconds as it did until this round.)
    wet += (1.0 - wet) * fogHere * dt * ${f32s(PG.fogWet)};` : 'wet += (1.0 - wet) * fogHere * dt * mix(0.35, 0.9, thickFog);'}
    T = mix(T, min(T, Tamb - 3.0), fogHere * min(1.0, dt * 0.3));
    fire = max(fire - fire * fogHere * dt * mix(1.2, 2.5, thickFog), 0.0);
    // bloom: what grew here grows back, the crowns of burnt trees too, and char and soot weather away; the soil is
    // made rich (fuel: grass and flowers), wherever it is not under water or ice
    if (grow > 0.0) {
      let orig = textureLoad(tOrig, p, 0);
      // (as the flowers stage: anywhere but under water, whatever the cold or the heat)
      let soil = 1.0 - underWater;
      // Overgrowth's front smothers a grass fire it runs over: the flames go out and the ground cools in a second or
      // two, and the green beats the burning (round 3; any other bloom is held back wherever it burns)
      let ov = overAt(q);
      if (ov > 0.0) { fire = max(fire - fire * min(1.0, dt * 2.5 * ov), 0.0); T = mix(T, min(T, Tamb), min(1.0, dt * 1.5 * ov)); }
      let thrive = (1.0 + 0.6 * wet) * (1.0 - smoothstep(0.02, 0.1, fire) * (1.0 - smoothstep(0.3, 0.7, ov)));
      fuel = max(fuel, mix(fuel, max(orig.x, 0.7 * soil), min(1.0, dt * grow * 3.0 * thrive)));
      canopy = max(canopy, mix(canopy, orig.y, min(1.0, dt * grow * 1.6) * (1.0 - step(0.1, fire))));
      char = char * (1.0 - min(1.0, dt * grow * 0.9));
      wet = min(wet + grow * dt * 0.06, 1.0);
    }
    // the space power: heat and wet come through a portal (a fire by the entrance sets the exit's side alight)
    if (U.portal[0].w > 0.0) {
      let pin = portalFrom(p); let k = portalIn(cellPos(pin));
      if (k > 0.0) { let sf = textureLoad(tS, clamp(pin, vec2i(0), m), 0); T = mix(T, sf.y, 0.5 * k); wet = max(wet, sf.x * k); }
      // (and the other way: what is at the way out is felt at the way in)
      let kin = portalIn(q); let pout = p + vec2i(i32(U.portal[1].z), i32(U.portal[1].w));
      if (kin > 0.0) { let sx = textureLoad(tS, clamp(pout, vec2i(0), m), 0); T = mix(T, sx.y, 0.5 * kin); }
    }
  }
  // (the owner: "make it get 10x hotter": the ground may reach 16 000 degrees; it could reach 1600. The fire power
  // held at full on a small area gets there in some ten seconds; a bolt of lightning and a tapped flame stop at
  // 1600 as before. Ground that hot is dry at once, any sand on it is glass, it glows white (the terrain's shader),
  // drives the air up hard (the wind's stage) and takes a quarter of a minute to stop glowing.)
  ${POWERGROUND ? `// ---- round G4 (game/powerground.js): the water in damp ground freezes and thaws at 0 degrees, and that takes heat.
  // The step's change of heat (in degrees of the ground's own heat capacity, C 2.0 MJ/m3K) is spent through the
  // ground's enthalpy: in the band of 1 degree under nought the water's latent heat, rho_w L theta = 334 MJ/m3 x 0.3
  // wet (the pores' water), some 50 x wet degrees' worth, goes into melting or comes out of freezing, and the
  // temperature there says how much of the ice has melted. So the sun, a fire or a spring warming frozen damp ground
  // first melt its ice, and the Ice power or the air freezing it first take that heat out; a bolt's thousands of
  // degrees pay the same small toll. (Spent last, from what the step left: after the snow's melt and the water's ice,
  // which take their latent heat from the ground first: the lift round's meltOf x LATENT and thawOf x LATENT_ICE,
  // taken off T where the step begins. The soil's ice is theta x wet of the top's water: one budget.)
  if (s0.x > 0.02) { T = thawStep(s0.y, T, ${f32s(PG.latent)} * s0.x); }
  ` : ''}T = clamp(T, -60.0, 16000.0);
  // sand that gets hot enough while dry fuses to glass
  if (T > 1000.0 && l0.x > 0.05 && wet < 0.25) { glass = min(glass + dt * (T - 1000.0) * 0.006, 1.0); }

  // ---- wetness: soaked under water and by rain or melt, dried by air, wind and heat
  ${LIQUIDS ? `// A fast thin sheet may have passed by the time this stage comes round again. Soak the bed
  // at contact, including the last few millimetres of run-up. Still puddles, rain and ice as before.
  var wash = 0.0;
  if (v0.w > 0.002 && v0.z < 0.01) {
    wash = smoothstep(0.002, 0.012, v0.w) * smoothstep(0.35, 5.0, dot(v0.xy, v0.xy));
  }
  wet += (1.0 - wet) * min(dt * (underWater * 4.0 + wash * 13.0), 1.0);` :
  'wet += (1.0 - wet) * underWater * min(dt * 4.0, 1.0);'}
  let sky = textureSampleLevel(tK, sLin, skyUV(q), 0.0);
  // (meltOf is already this step's melt: times 40 x the phone's step, 4/30 s, so melt wets as fast at every schedule;
  // until build 1145 it was times dt again, as dt squared)
  wet += ((sky.x + U.wind.w) * 400.0 * dt + meltOf(l0.y, s0.y) * (40.0 * 4.0 / 30.0)) * (1.0 - wet);
  wet -= wet * dt * (0.004 + 0.0006 * max(T, 0.0) + 0.0004 * u) * (1.0 - underWater) * mix(1.0, 0.25, smoothstep(0.1, 0.4, l0.x));
  wet -= dt * 0.00008 * max(T - 80.0, 0.0);
  // (where the water lies close under the ground, it stays damp however dry the air: an oasis's rim, a pond's
  // shore, a wet swale; strong heat still bakes it dry)
  wet = max(wet, textureLoad(tKind, p, 0).b * (1.0 - smoothstep(60.0, 160.0, T)));
  wet = clamp(wet, 0.0, 1.0);
  // grip on loose sand: damp sand stands, sand under water slumps, glass is solid
  // (roots hold it too: ground that grows something stands steeper)
  var hold = min(wet * (1.0 - underWater) + 0.5 * smoothstep(0.2, 0.7, fuel) * (1.0 - underWater), 1.0) + max(glass, 0.0) * 4.0;

  // ---- gravity made heavy bears down. Soft ground is pressed into a hollow, deeper the harder and longer it is
  // pressed; hard ground gives less and cracks; whatever grows there is flattened. All of it stays.
  // (Read from the power itself, not from the gravity field: that is too coarse for a small crater.)
  let hv = heavyAt(q); let heavy = hv.x;
  var e0 = vec4f(0.0);
  if (!marksRest) { e0 = textureLoad(tE, p, 0); }
  let press = max(heavy - 0.6, 0.0);
  let soft = clamp(0.3 + l0.x * 1.2 + l0.y * 2.0, 0.3, 1.0);
  // (the second mark is how far down the ground has gone; where it was pushed up round a hollow, it is below nought)
  // (a slam's hollow is the crater it digs, below: only a crush held presses one)
  var down = e0.y;
  ${CRATERS && POWERGROUND ? `// (round G4, game/powerground.js: of the hollow a crush presses, only the first ${PG.compact} m is the ground giving up its
  // pores (the top ~3 m of loose ground losing some 15 %); the rest is a bearing failure: the ground under the load is
  // pushed out sideways and comes up round it as a heaved rim. Each run adds up what it pushed out (groundMem[5]) and
  // the rim's shape over its cells (heavyAt's ring, [6]); the next run raises the rim by exactly that, over that
  // ([3], [4], the last run's: Sim.step moves them across before the run). Glass does not yield. Until this round the
  // hollow went nowhere and its ring held a tenth of it.)
  let pressD = max(hv.z - 0.6, 0.0) * (1.0 - step(0.5, glass));
  let dPress = down;
  if (pressD > 0.0) { down = max(down, min(pressD * soft, down + dt * pressD * 1.3)); }
  let pushed = max(down - dPress, 0.0) - min(max(down - dPress, 0.0), max(${f32s(PG.compact)} - max(dPress, 0.0), 0.0));
  if (pushed > 0.0) { atomicAdd(&groundMem[5], u32(pushed * CRATER_FIX + cellRand(p, 71u))); }
  if (hv.w > 0.0) {
    atomicAdd(&groundMem[6], u32(hv.w * ${f32s(PG.ringFix)} + cellRand(p, 72u)));
    let ringSum = f32(atomicLoad(&groundMem[4])) / ${f32s(PG.ringFix)};
    if (ringSum > 0.0) { down -= hv.w * (f32(atomicLoad(&groundMem[3])) / CRATER_FIX) / ringSum; }
  }` : CRATERS ? `let pressD = max(hv.z - 0.6, 0.0);
  if (pressD > 0.0) { down = max(down, min(pressD * soft, down + dt * pressD * 1.3)); }
  else if (hv.w > 0.3 && down <= 0.02) { down = min(down, max(-hv.w * 0.3 * soft, down - dt * hv.w * 0.5)); }` :
  `if (press > 0.0) { down = max(down, min(press * soft, down + dt * press * 1.3)); }
  else if (hv.y > 0.3 && down <= 0.02) { down = min(down, max(-hv.y * 0.3 * soft, down - dt * hv.y * 0.5)); }`}
  // glass breaks under the weight and is sand again (and in a ring of force)
  let fused = max(glass, 0.0);
  let broke = min(fused, dt * (max(heavy - 0.8, 0.0) * 1.6 + shock * 6.0));
  glass -= broke;
  // (broken through, it lies as shards among the sand: the field under nought, how many. The owner, on build 933: "make
  // the glass the gets broken from the heated up sand a different color so when it gets taken in the wind it looks
  // better": the wind lifts them with the sand as glinting sea-green grit (the particles: blown sand whose own number
  // is over GLASS_GRIT); they thin as it carries them off, and over some minutes the sand buries the rest. Heat fuses
  // them again.)
  if (broke > 0.0 && glass < 0.15) { glass = -min(0.4 + 0.6 * fused, 1.0); }
  else if (glass < 0.0) { glass = min(glass + dt * (0.004 + 0.03 * smoothstep(7.0, 20.0, u)), 0.0); }
  ${WETSAND ? `// (round G4w: the grip is roots and damp sand's cohesion, no longer wetness itself. Bridges of water between the
  // grains hold them (capillary cohesion, c up to ~1 kPa: Lu & Likos), most at some tenths of the pores full and none
  // dry or full (= wetsand.js capillary()). A cohesive face stands upright to H_c = 4 c / gamma tan(45 + phi / 2) =
  // 4 x 1000 / 18600 x 1.86 = 0.40 m: so damp sand adds 0.40 m x c / c_max to the height a face holds, over a cell an
  // angle of 0.40 c / cell (3 m cells: 33 to 38 degrees); a step of a print's size stands, a tall slope does not. Until
  // this round any damp sand stood at 65 degrees however tall. Saturated (under water, under a running sheet, or
  // wetter than 0.97) it is marked below nought: see tanSand.)
  let capW = smoothstep(0.03, 0.2, wet) * (1.0 - smoothstep(0.7, 0.97, wet));      // = wetsand.js capillary()
  let saturated = max(max(underWater, step(0.97, wet)), ${LIQUIDS ? 'step(0.5, wash)' : '0.0'});
  hold = select(min(0.5 * smoothstep(0.2, 0.7, fuel) + ${f32s(0.40 / (2.2 * 0.66))} * capW / cell, 1.0), -1.0, saturated > 0.5) + max(glass, 0.0) * 4.0;`
  : `hold = min(wet * (1.0 - underWater) + 0.5 * smoothstep(0.2, 0.7, fuel) * (1.0 - underWater), 1.0)${LIQUIDS && MEMORY ? ' * (1.0 - wash)' : ''} + max(glass, 0.0) * 4.0;`}
  ${POWERGROUND ? `// (round G4: damp ground frozen hard is cemented, as glass is: it stands, the wind takes none of its sand and a foot
  // kicks none up (the sand and snow stage reads the grip over 1 as cemented). Frozen: as much as the band under nought
  // says its ice has formed (all of it at -1 degree and below: see thawStep), with water in the pores (wet over 0.15,
  // fully by 0.4); not under water, which freezes as the water stage's ice.)
  let frozen = frozenOf(T, wet, underWater);
  hold += frozen * 4.0;` : ''}
  ${LIQUIDS ? `// (a thin fast sheet running over sand does not let it stand steep, as damp sand does: it slumps under the
  // flow (the grains float on the sheet, their weight eased by the water's lift), so its grip goes as the sheet's wash.
  // Until this round the sheet's soaking made the bed it scoured hold steeper.)` : ''}
  // the lift heaves the ground a little (and cracks it), and pulls what grows there out by the roots
  let lt = lightAt(q);
  if (lt.x > 0.0 && down > -lt.y) { down = max(-lt.y, down - dt * lt.x * 1.0); }
  var crack = min(e0.x + dt * (press * 0.5 * (1.25 - soft) + hv.y * 0.2 + lt.x * 0.12 + shock * 0.3) + broke, 1.0);
  // (the third mark: up to 0.45, loosened by a lift: small plants come out of the ground, trees stand; beyond a
  // half, flattened by heavy gravity: trees fall too)
  // (a quake at full strength, a ring of force, a meteor's strike and a chasm opening under them fell trees too)
  var flat = min(e0.z + dt * (max(heavy - 1.0, 0.0) * 0.9 + shock * 12.0), 1.0);
  if (lt.x > 0.0) { flat = max(flat, min(e0.z + dt * lt.x * 0.35, 0.45)); }
  // a gather drags at what grows. Pulled past some 25 m/s2 (a gather at full strength on any area) small plants are
  // worked loose, as a lift loosens them; one held on until it pulls past 55 m/s2 tears the trees out too: they go
  // over and lie where they fell (growth or turning time back stands them up again, as after a crush)
  if (U.sun.w > 1.5) {
    let gp = length(gravityWant(q).yw);
    // (loosened no further than 0.28: from 0.3 on a house standing there counts as broken, and a gather breaks
    // houses by its pull, slowly; see _house in game/folk.js)
    if (gp > 25.0) { flat = max(flat, min(e0.z + dt * (gp - 25.0) * 0.03, 0.28)); }
    flat = min(flat + dt * max(gp - 55.0, 0.0) * 0.06, 1.0);
  }
  ${TREELOAD ? `// (round W7: the wind fells the trees where it blows over what their stems and roots hold, U_crit ${uCrit().toFixed(1)} m/s at
  // the crowns (game/treeload.js, ForestGALES-like): they go down within seconds over it, never under it. The wind
  // here is the air's with the powers' streams and whirls in it, u above, so a held stream fells the trees in its
  // path at once; the marks are awake while one that fast is held, Sim.writeUniforms)
  // (U_crit is at the crowns, 13 m above the forest's displacement; the grid's wind is at 10 m above it: round W9's
  // log law between, game/shear.js)
  let uCr = u * ${SHEAR ? 'log(13.0 / SHEAR_Z0) / log(10.0 / SHEAR_Z0)' : '1.0'};
  if (canopy > 0.05 && uCr > ${uCrit().toFixed(2)}) { flat = min(flat + dt * ${TREE.rate.toFixed(2)} * (uCr * uCr / ${(uCrit() ** 2).toFixed(2)} - 1.0), 1.0); }` : ''}
  // (at rest the crowns are already no higher than this allows: they only fall without bloom or rewind, and a value
  // that rounded above the bound on its way into 16 bits rounds to the same again)
  if (!marksRest) { canopy = min(canopy, 1.0 - 0.9 * smoothstep(0.5, 1.0, flat)); }
  // pressed flat, a fire has no air: it gutters out
  fire = max(fire - dt * fire * heavy * 1.5, 0.0);

  // the black hole: what grows in its reach is torn out (first near it, then further off) and what burns is put out;
  // under it the ground itself goes, deeper the longer it lasts: a wide hole is what it leaves
  var taken = e0.w;
  let bh = U.extra[0];
  if (bh.w > 0.0) {
    let dh = distance(q, bh.xy); let k = clamp(1.0 - dh / bh.z, 0.0, 1.0);
    let rip = holeRip(q) * dt * 1.1;
    taken = min(taken + rip, 1.0);
    canopy = max(canopy - rip, 0.0); fuel = max(fuel - rip * 0.7, 0.0); fire = max(fire - rip * 2.0, 0.0);
    let bowl = 1.0 - smoothstep(0.0, 45.0, dh);          // (the hole it leaves is some 45 m across at the top, however far it pulled from)
    down = max(down, U.extra[1].w * bowl * bowl * U.extra[1].z);
  }
  // growth stands flattened plants up again and brings back trees the black hole tore out; cracks close over
  if (grow > 0.0) { let k = min(1.0, dt * grow * 0.8); flat *= 1.0 - k; taken *= 1.0 - k * 0.6; crack *= 1.0 - k * 0.4; }
  // ---- the water power's floods wear bare ground away: water running fast (over about 0.7 m/s, at least 5 cm deep)
  // over rock or soil with no sand, snow or ice on it cuts a channel that stays. Never a pit (no more than half the
  // drop to the lowest cell beside it), no more than the water is deep, no more than 1.5 m in all; only near a water
  // brush (its reach, at most 300 m, plus 90 m) and only while one is held (the marks are awake then: see
  // Sim.writeUniforms), so rest on and off agree. (Rock cut under running water, gated by its cover: Nilles et al.,
  // VMV 2024; the half-drop and depth limits after joshbrew/webgpu_hydraulic_thermal_erosion_Jako2011. Ideas only.)
  if (pourNear > 0.0 && v0.w > 0.05 && down < 1.5) {
    let fast = min(max(length(v0.xy) - 0.7, 0.0), 3.0);
    let bareRock = max(1.0 - l0.x / 0.3, 0.0) * step(l0.y, 0.02) * step(v0.z, 0.02);
    let lowN = min(min(hN4.x, hN4.y), min(hN4.z, hN4.w));
    let cut = min(min(0.006 * fast * fast * dt * bareRock * pourNear, 0.5 * max(h0 - lowN, 0.0)), min(v0.w, 1.5 - down));
    if (cut > 0.0) { let dn = down + cut; down = sign(dn) * dither16(abs(dn), cellRand(p, 65u)); }
  }
  // ---- the ground pressed down or heaved up changes only so fast against its neighbours: no shaft one cell wide,
  // no spike (only what changed this step is held back, so this cannot swing to and fro)
  ${SLOPES ? `// (the neighbours' marks and the land as built here and round, read once for this and the earth's slide below)
  var eN4 = vec4f(0.0); var gN4 = vec4f(0.0); var g0c = 0.0;
  if (!marksRest) {
    eN4 = vec4f(textureLoad(tE, pL, 0).y, textureLoad(tE, pR, 0).y, textureLoad(tE, pD, 0).y, textureLoad(tE, pU, 0).y);
    gN4 = vec4f(textureLoad(tGround0, pL, 0).r, textureLoad(tGround0, pR, 0).r, textureLoad(tGround0, pD, 0).r, textureLoad(tGround0, pU, 0).r);
    g0c = textureLoad(tGround0, p, 0).r;
  }
  ` : ''}if (down != e0.y) {
    let eN = ${SLOPES ? 'eN4' : 'vec4f(textureLoad(tE, pL, 0).y, textureLoad(tE, pR, 0).y, textureLoad(tE, pD, 0).y, textureLoad(tE, pU, 0).y)'};
    let stepMax = 1.2 * cell;
    down = clamp(down, min(e0.y, max(max(eN.x, eN.y), max(eN.z, eN.w)) - stepMax), max(e0.y, min(min(eN.x, eN.y), min(eN.z, eN.w)) + stepMax));
  }
  down = finiteOr(down, e0.y);
${CRATERS ? `  // ---- a crater (game/crater.js), in two passes on the runs Sim._craterLanes picks (see craterAt). The bowl: the snow
  // and the sand go first (the sand and snow stage takes those, from these same layers), then the earth under them, as
  // deep again as the bowl but never below its floor under the land as built (one dug into another as deep digs nothing
  // more there; game/crater.js bowlDown); what it takes is added up. The lip, on a later run: everything the shape
  // raises, scaled to hold what the bowl took; earth where no sand or snow lies (elsewhere that stage lays it as the
  // sand or snow there). The crater's own walls are no steeper than 0.8, so they are not held back against their
  // neighbours as the marks above are.
  let cf = u32(U.crater[1].w);
  if ((cf & 5u) != 0u) {
    let dz = craterAt(q);
    let cover = l0.x + l0.y;
    let d0 = down;
    if ((cf & 1u) != 0u && dz < 0.0) {
      down = min(down + max(-dz - cover, 0.0), max(down, -dz));
      // (fresh earth: what grew in the bowl is thrown out with it, trees fall)
      fuel = 0.0; flat = 1.0; crack = 1.0;
    }
    if ((cf & 4u) != 0u && dz > 0.0) {
      let rise = dz * craterLipScale(atomicLoad(&groundMem[0]), atomicLoad(&groundMem[1]));
      if (cover < CRATER_COVER) { down -= rise; }
      // (what grew under the lip is buried: 30 cm of thrown ground and none shows)
      fuel *= 1.0 - smoothstep(0.05, 0.3, rise);
    }
    // (stored as a 16-bit float, rounded up or down at random so that the volume holds on average: see dither16; and
    // what the bowl took counted so, after the rounding, as it is stored)
    if (down != d0) { down = sign(down) * dither16(abs(down), cellRand(p, 66u)); }
    if ((cf & 1u) != 0u && down > d0) { atomicAdd(&groundMem[0], u32((down - d0) * CRATER_FIX + cellRand(p, 69u))); }
  }
` : ''}  ${SLOPES ? `// ---- round G3 (game/slopes.js): the earth the powers moved slumps to its angle of rest. Between each pair of cells
  // whose solid surfaces differ by more than a cell times TAN_EARTH (0.8: gravel and broken ground stand at 38..40
  // degrees), or than the land as built differs there if that is more, a share of the excess runs down, worked out by
  // both cells from the same old values, so that what one gives the other takes. Only loose ground moves: what a power
  // raised (the marks below nought) slides off, and a hole a power dug (above nought) takes in its wall, no further than
  // to fill it back to the land as it was; where the marks are nought the relief is the land's own and never moves (a
  // cliff, a hill's steep face). Worked only while the marks are awake (a power that makes them acts, or the earth slid
  // on the last run: groundMem[2], Sim._craterLanes); a twentieth of the excess a step, as slowed or stopped time
  // has it at the side the two share (as the sand's slides).
  if (!marksRest) {
    let dh = vec4f(g0c - e0.y) - (gN4 - eN4);          // > 0: this cell stands higher
    let dh0 = vec4f(g0c) - gN4;                          // (the same of the land as built)
    let excess = max(abs(dh) - max(vec4f(cell * TAN_EARTH), abs(dh0)), vec4f(0.0));
    // (what may move between the two: the higher one's raised earth and the lower one's hole; a quarter of it a pair,
    // so that four neighbours together cannot overfill a hole)
    let loose = select(max(-eN4, vec4f(0.0)) + vec4f(max(e0.y, 0.0)), vec4f(max(-e0.y, 0.0)) + max(eN4, vec4f(0.0)), dh > vec4f(0.0));
    // (no more than a fifth of the excess a run however coarse the schedule: more overshoots into a checkerboard)
    var rate = vec4f(min(${f32s(SLOPE_TAN.rate)} * PERIOD, 0.2));
    if (U.more.x > 0.0) {
      let hc = 0.5 * cell;
      rate *= min(vec4f(timeAt(q - vec2f(hc, 0.0)).x, timeAt(q + vec2f(hc, 0.0)).x, timeAt(q - vec2f(0.0, hc)).x, timeAt(q + vec2f(0.0, hc)).x), vec4f(1.0));
    }
    let give = min(excess * rate, loose * ${f32s(SLOPE_TAN.share)}) * sign(dh);
    let slid = give.x + give.y + give.z + give.w;
    if (slid != 0.0) { let dn = down + slid; down = sign(dn) * dither16(abs(dn), cellRand(p, 67u)); atomicMax(&groundMem[2], 1u); }
  }` : ''}
  // ---- rewind: the spot goes back to how it was when the map was made (cracks close, hollows and domes level, burnt
  // trees stand again, char and glass are gone, the fire is out, the ground's heat is the air's)
  if (tq.y > 0.0) {
    let k = min(1.0, baseDt() * tq.y * 1.2); let orig = textureLoad(tOrig, p, 0);
    crack *= 1.0 - k; down *= 1.0 - k; flat *= 1.0 - k; taken *= 1.0 - k;
    char *= 1.0 - k; glass *= 1.0 - k;
    // (the flames go first and the heat after them, and the grass comes back only once the ground is below half its
    // heat of catching: until round 3 all three came back at one rate, the grass returned to ground still hot enough
    // to light, and the burnt ring blazed again while it was being rewound)
    fire *= 1.0 - min(1.0, 4.0 * k); T = mix(T, Tamb, min(1.0, 3.0 * k));
    let back = k * (1.0 - smoothstep(0.5 * Tign, Tign, T));
    fuel = mix(fuel, orig.x, back); canopy = mix(canopy, orig.y, back);
  }
  textureStore(oS, p, vec4f(clamp(finiteOr(wet, 0.0), 0.0, 1.0), T, fuel, fire));
  textureStore(oX, p, vec4f(char, canopy, glass, hold));
  // (lava set hard is rock: it is part of the ground now)
  if (!marksRest) {
    textureStore(oG, p, vec4f(${SLOPES ? 'g0c' : 'textureLoad(tGround0, p, 0).r'} - down, 0.0, 0.0, 0.0));
    textureStore(oE, p, vec4f(crack, down, flat, taken));
  }
  return select(0u, 1u, T > 0.0);
}
`;

// How the wind keeps what it is given (physics round "wind"; the reasons are where each is used in WIND below.
// tools/tests/wind-memory.test.mjs steps a CPU twin of the stage with these same numbers):
//   eps       vorticity confinement, dimensionless: a push of eps x (the weather's wind speed) x |turn| m/s2
//   confTau   ... and never more in a step than 1 - exp(-dt / confTau) of the cell's departure from its local mean
//   hBL       depth of the layer of air the grid stands for (m): air rising out of it at w m/s draws in w / hBL a second
//   upCap     the most updraft that draws air in (m/s: an ordinary fire's; white-hot ground rises faster, not wider)
//   tauMin, tauMax  bounds on the time (s) in which the weather renews the large-scale wind: hBL / its speed
//   landHold  where the land shapes the air, the time (s) in which each cell is held to that shape (the old rate)
//   back      in the full lee of a crest steep enough to part the flow, the air near the ground runs back toward it
//             at this share of the wind
//   friction  plain friction toward the weather's wind on every cell (1/s)
export const WIND_KEEP = { eps: 0.1, confTau: 2, hBL: 80, upCap: 14, tauMin: 4, tauMax: 60, landHold: 2.5, back: 0.2, friction: 0.01 };
const wk = k => (Number.isInteger(WIND_KEEP[k]) ? WIND_KEEP[k].toFixed(1) : String(WIND_KEEP[k]));
// ?windmem=0 keeps the wind of the build before round "wind" (bilinear carry, every cell pulled to the target in
// 2.5 s, the pull toward hot ground), for comparison on the phone.
export const WIND_MEMORY = typeof location === 'undefined' || new URLSearchParams(location.search).get('windmem') !== '0';
// The gusts (physics round W3): see game/gusts.js, shared with everything on the CPU that feels the wind.
// ?heatadv=0 (or ?plume=0) keeps the heat in wind.w where it rose (round W5; see WIND)
export const PLUME = typeof location === 'undefined' || !['heatadv', 'plume'].some(k => new URLSearchParams(location.search).get(k) === '0');
export const PLUME_TAU = 12;

// The wind near the ground, 12 m to a cell: carried along by itself, kept from piling up by a pressure term,
// steered and sheltered by the land, slowed by trees, drawn in under rising heat, and pushed by the wind power.
//   wind  rgba16  velocity x, z (m/s), pressure, updraft (m/s)
export const WIND = /* wgsl */`
${SIM_COMMON}${SINGLE_RING}
@group(1) @binding(0) var tWind : texture_2d<f32>;
@group(1) @binding(1) var tH : texture_2d<f32>;
@group(1) @binding(2) var tS : texture_2d<f32>;
@group(1) @binding(3) var tX : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var oWind : texture_storage_2d<rgba16float, write>;
@group(1) @binding(6) var<storage, read> windCfd : array<u32>; // Colab AAA 4x512^2 3D Navier-Stokes Terrain CFD Wind (0 texture slots!)

fn cfdGroundAt(worldXZ : vec2f, worldSize : f32) -> vec4f {
  let g = fract(worldXZ / worldSize) * 512.0 - 0.5; let fl = floor(g); let i = vec2i(fl); let f = g - fl;
  let x0 = u32(i.x & 511); let x1 = (x0 + 1u) & 511u;
  let y0 = u32(i.y & 511); let y1 = (y0 + 1u) & 511u;
  let c00 = unpack4x8unorm(windCfd[(y0 << 9u) + x0]);
  let c10 = unpack4x8unorm(windCfd[(y0 << 9u) + x1]);
  let c01 = unpack4x8unorm(windCfd[(y1 << 9u) + x0]);
  let c11 = unpack4x8unorm(windCfd[(y1 << 9u) + x1]);
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}

${gustVelWGSL()}
const C2 = 2500.0;      // square of the speed at which pressure evens out (m2/s2)
fn heightAt(q : vec2f) -> f32 {      // solid surface at a map position (nearest cell)
  let n = i32(U.a.w);
  let c = clamp(vec2i(q / U.a.z), vec2i(0), vec2i(n - 1));
  return textureLoad(tH, c, 0).r;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let nw = i32(textureDimensions(tWind).x); let p = vec2i(id.xy);
  if (p.x >= nw || p.y >= nw) { return; }
  let m = vec2i(nw - 1);
  let dt = stepDt(); let size = U.a.z * U.a.w; let cw = size / f32(nw);
  let uv = (vec2f(p) + 0.5) / f32(nw);
  let q = uv * size;
  let c0 = textureLoad(tWind, p, 0);
  let cL = textureLoad(tWind, max(p + vec2i(-1, 0), vec2i(0)), 0); let cR = textureLoad(tWind, min(p + vec2i(1, 0), m), 0);
  let cD = textureLoad(tWind, max(p + vec2i(0, -1), vec2i(0)), 0); let cU = textureLoad(tWind, min(p + vec2i(0, 1), m), 0);
${WIND_MEMORY ? `  // (and the four corners of the 3 x 3 block: the turn of the air at the cell's corners, and the limiter's fourth cell)
  let cLD = textureLoad(tWind, clamp(p + vec2i(-1, -1), vec2i(0), m), 0); let cRD = textureLoad(tWind, clamp(p + vec2i(1, -1), vec2i(0), m), 0);
  let cLU = textureLoad(tWind, clamp(p + vec2i(-1, 1), vec2i(0), m), 0); let cRU = textureLoad(tWind, clamp(p + vec2i(1, 1), vec2i(0), m), 0);
  // carried along by itself. (The look-up falls less than a cell back, between this cell and the three up wind of
  // it, which are read already: it is worked out from them in full precision, as MacCormack below assumes. The
  // texture filter weighs to about 1/256 of a texel, 1.4 m/s steps at 12 m cells and 30 steps a second. Review of
  // round "wind", item 7)
  let fb = min(abs(c0.xy) * dt / cw, vec2f(1.0)); let fa = fb * (1.0 - fb);
  let bx = c0.x > 0.0; let bz = c0.y > 0.0;
  let nx = select(cR, cL, bx); let nz = select(cU, cD, bz);
  let nd = select(select(cRU, cLU, bx), select(cRD, cLD, bx), bz);
  let adv = mix(mix(c0, nx, fb.x), mix(nz, nd, fb.x), fb.y);
  var wMc = adv.w;      // (the rising heat, carried the same way: see PLUME)
  // (round "wind": the look-up alone smears the air as a diffusion of about u x cell / 2, 180 m2/s at 30 m/s, and a
  // stream's wake or an eddy was gone within a few cells. MacCormack's correction takes the smear back out: carry
  // back, carry that forward again, and add half the difference. For a look-up less than a cell back, with the
  // velocity steady over the step, that comes to taking f (1 - f) / 2 of the second difference across the cell
  // along each axis off the look-up, f the share of a cell looked back (exactly Lax-Wendroff along a line; only a
  // fourth-order cross term is left out), so it needs no second pass. Then the limiter: the result may not leave
  // the range of the four cells the look-up fell between, so it makes no new highs or lows and cannot ring)
  var v = adv.xy - 0.5 * (fa.x * (cL.xy + cR.xy - 2.0 * c0.xy) + fa.y * (cD.xy + cU.xy - 2.0 * c0.xy));
  {
    let lo4 = min(min(c0, nx), min(nz, nd)); let hi4 = max(max(c0, nx), max(nz, nd));
    v = clamp(v, lo4.xy, hi4.xy);
    wMc = clamp(adv.w - 0.5 * (fa.x * (cL.w + cR.w - 2.0 * c0.w) + fa.y * (cD.w + cU.w - 2.0 * c0.w)), lo4.w, hi4.w);
  }
` : `  let adv = textureSampleLevel(tWind, sLin, uv - c0.xy * dt / size, 0.0);
  var v = adv.xy;
`}  // pressure keeps air from piling up: it pushes out of crowded cells, and the push spreads at speed sqrt(C2)
  // (the push may cross no more than half a cell in one step, or it would feed on itself: on a small map, or when
  // this stage takes its turn only every 2nd or 4th frame, it is slowed to that)
  // (air rising out of the layer at w m/s takes w / hBL of the layer's air a second (m/s over m): the pressure asks
  // the air round to bring that in, so a fire, white-hot ground or lava draws the air in by the mass it lifts.
  // Until round "wind" a pull toward hot ground by the temperature's slope stood in for it, four reads of a field)
  // (round "wind" review, item 9: with no blend toward the neighbours to damp it, a push crossing half a cell a step
  // feeds on itself at the 2nd and 4th schedules; a quarter of that is held to (c dt / cw at most 0.28). At every
  // frame on 12 m cells C2 is under both bounds and nothing changes)
  let c2 = min(C2, ${WIND_MEMORY ? '0.08' : '0.25'} * cw * cw / (dt * dt));
  // (the heat rising from the ground here: its source, by the ground's temperature (up to 26 m/s over white-hot ground))
  let Tc = textureSampleLevel(tS, sLin, uv, 0.0).y;
  let src = clamp((Tc - 60.0) * 0.02, 0.0, 14.0) + clamp((Tc - 2500.0) * 0.0016, 0.0, 12.0);
  // (the air drawn in is that which rises out of the layer from this cell's own heat: the review of W5 found the
  // carried heat counted all along a plume's trail, drawing air in at 1 m/s 60 m down wind of a fire)
  // (?heatadv=0 takes the cell's held heat, c0.w, as before W5; and the baked terrain's rise, cfdUp, is read only
  // there: since the review of W5 the heat lane holds heat alone)
  var div = (cR.x - cL.x + cU.y - cD.y) / (2.0 * cw)${WIND_MEMORY ? ` + clamp(${PLUME ? 'src' : 'c0.w'}, 0.0, ${wk('upCap')}) / ${wk('hBL')}` : ''};
  ${DOWNBURST ? `// (round W10: a downburst's outflow spreads out of the air its column brings down, div u = 2 U exp(-x2) / (R F(1.12))
  // for its profile, at the grid's 10 m: that much the pressure takes as supplied from above and does not push back against)
  if (U.extra[3].z > 0.0) {
    for (var i = 0; i < 4; i++) {
      let a = U.streams[i * 2]; let e = U.streams[i * 2 + 1]; if (a.w <= 0.0 || e.w <= 0.0) { continue; }
      let x = distance(q, a.xy) / max(e.w, 1.0);
      div -= areaOf(distance(q, a.xy), a.z) * 2.0 * a.w * ${AT_TEN.toFixed(4)} * exp(-x * x) / (max(e.w, 1.0) * ${F_PEAK.toFixed(6)});
    }
  }` : ''}
  v -= dt * vec2f(cR.z - cL.z, cU.z - cD.z) / (2.0 * cw);
  var pr = (adv.z * 0.6 + 0.1 * (cL.z + cR.z + cD.z + cU.z)) * pow(0.985, PERIOD) - dt * c2 * div;
  // (no blend toward the neighbours any more: at 4 % a step it was a diffusion of some 43 m2/s on its own)
  ${WIND_MEMORY ? '' : 'v = mix(v, 0.25 * (cL.xy + cR.xy + cD.xy + cU.xy), 1.0 - pow(0.96, PERIOD));'}

  // the prevailing wind with gusts that travel along it
  let base = U.wind.xy;
  let bl = max(length(base), 0.01); let bd = base / bl;
  let gq = (q - U.drift.zw * 0.8) / 170.0;
  ${GUSTS && WIND_MEMORY ? `// (the Kaimal gusts, game/gusts.js: a field of velocity frozen in the air that has drifted, laid on the place's own
  // wind (U.cfd's turn takes the wind now back to it) at the world position, divergence free so that the pressure
  // leaves it be. The target asks for it (below), and the grid's own carrying moves what it holds along with the
  // pattern. (Until the review of W6-W8 the grid was also given the pattern's change at a fixed point each step,
  // gNow - gThen: but that change is the pattern's drift, which the carrying already makes, so the gusts moved twice
  // over and the grid held 1.9 times their variance, half out of step with them.) gust: its part along the wind,
  // as a factor, for what only scales)
  let b0 = vec2f(bd.x * U.cfd.x + bd.y * U.cfd.y, -bd.x * U.cfd.y + bd.y * U.cfd.x);
  let gS = min(${GUST.iPerGust} * U.wind.z, ${GUST.iMax}) * bl * (${GUST.grid[0].toFixed(4)} + ${GUST.grid[1].toFixed(5)} * min(bl, 40.0));
  let gx = q + U.world.xy - U.drift.zw;
  let gl0 = gustVel(vec2f(dot(gx, b0), dot(gx, vec2f(-b0.y, b0.x))));
  let gNow = (b0 * gl0.x + vec2f(-b0.y, b0.x) * gl0.y) * gS;
  let gust = max(1.0 + dot(gNow, bd) / bl, 0.2);` : GUSTS ? `// (W3's gusts, a scale on the wind: with ?windmem=0 only)
  var gu = 0.0;
  {
    let ga = q + U.world.xy - U.drift.zw; let along = dot(ga, bd); let across = dot(ga, vec2f(-bd.y, bd.x));
    gu = dot(gustVel(vec2f(along, across)), vec2f(1.0, 0.0));
  }
  let gust = max(1.0 + min(${GUST.iPerGust} * U.wind.z, ${GUST.iMax}) * gu, 0.2);` : `let gust = 1.0 + U.wind.z * (vnoise(gq) * 1.4 + vnoise(gq * 2.7 + 9.0) * 0.6 - 1.0);`}
  // the land: faster up the windward side and over the crest, slack in the lee
  let h0 = heightAt(q);
  // (the land is looked at along the weather's wind: until the review of round "wind" it was looked at along the
  // local air's, so once the air in a lee turned back, its up wind pointed down the lee slope, the lee was lost and
  // the target flipped forward again: the eddy undid itself. ?windmem=0 keeps the old)
  ${WIND_MEMORY ? 'let dirNow = bd;' : 'let dv = v + bd * 0.5; let dirNow = dv / max(length(dv), 1e-3);'}
  let hUp1 = heightAt(q - dirNow * cw * 1.5); let hUp2 = heightAt(q - dirNow * cw * 4.0); let hUp3 = heightAt(q - dirNow * cw * 9.0);
  let hDn = heightAt(q + dirNow * cw * 1.5);
  let rise = (hDn - hUp1) / (3.0 * cw);                               // > 0 going uphill
  let shade = max(max((hUp1 - h0) / (1.5 * cw), (hUp2 - h0) / (4.0 * cw)), (hUp3 - h0) / (9.0 * cw)) - 0.10;
  let lee = clamp(shade * 3.5, 0.0, 1.0);
  // (air goes round high steep ground rather than over it, and is led along a valley by its walls: where the land
  // rises steeply across its way, the part of its way that runs uphill is turned aside)
  let perp = vec2f(-dirNow.y, dirNow.x);
  let grad = dirNow * rise + perp * (heightAt(q + perp * cw * 1.5) - heightAt(q - perp * cw * 1.5)) / (3.0 * cw);
  let gl = length(grad); var wd = bd;
  if (gl > 0.25) { let gn = grad / gl; let t = bd - gn * max(dot(bd, gn), 0.0) * smoothstep(0.25, 0.8, gl); wd = t / max(length(t), 1e-3); }
  // (faster up a hillside and over its crest, but against a cliff it stalls: it does not race up the face)
  let riseW = dot(wd, grad);
  let speedup = clamp(1.0 + 2.0 * riseW - 3.5 * max(riseW - 0.4, 0.0), 0.45, 1.6);
  // (in the full lee of a crest the flow has parted from the ground, and under it the air turns back toward the
  // crest: separated flow behind steep ridges and hills runs back near the ground at some 10 to 30 % of the wind.
  // lee reaches 1 where the land up wind stands above the spot at a slope of 0.39 or more, about where flow parts
  // from a lee slope, so only there does the air run back: back x the weather's wind, outside the speed-up (which
  // is clamped at 0.45 on a lee slope and would shrink it). Until round "wind" the lee only slowed it to 12 %)
  var want = wd * bl * ${WIND_MEMORY ? `${GUSTS ? '' : 'gust * '}(speedup * (1.0 - lee) - ${wk('back')} * lee)` : 'gust * speedup * (1.0 - 0.88 * lee)'};
  var cfdUp = 0.0;
  // ---- Colab AAA 3D Navier-Stokes Terrain CFD Wind (Layer 0 ground: Venturi canyon jets, peak acceleration, lee shelter, LES turbulence!)
  if (U.world.z > 0.0 && arrayLength(&windCfd) >= 1048576u) {
    let cf = cfdGroundAt(q + U.world.xy, U.world.z);
    // (the bake was for the place's own wind: a squall or a veer of the weather turns and strengthens it, as the rest
    // of the target above. Until build 1145 the baked flow stood still in 72% of the target, so a squall reached the
    // ground at about a quarter of its strength)
    let cfdV = cfdTurn((cf.xy * 2.0 - 1.0) * 24.0);
    cfdUp = (cf.z * 2.0 - 1.0) * 10.0 * U.cfd.z;
    let cfdTurb = cf.w;
    // (with the Kaimal gusts the target is given them as a velocity, gNow below, over this too: so the gust's own
    // scale is left out of it, its mean 1 kept: the review of W6-W8 found the along-wind gust counted twice here)
    let gustMod = clamp(0.72 + ${GUSTS && WIND_MEMORY ? '0.36' : '0.36 * gust'} + 0.28 * cfdTurb * (vnoise(gq * 3.7 + vec2f(4.3, 1.9)) - 0.35), 0.35, 1.9);
    want = mix(want, cfdV * gustMod, 0.72 * U.cfd.w);
  }
  var conf = vec2f(0.0);
  // trees slow the air
  let canopy = textureSampleLevel(tX, sLin, uv, 0.0).y;
${WIND_MEMORY ? `  // (through the target: the crowns' drag of 0.9 c a second was set against the old 2.5 s hold, where the air
  // settled at 0.4 / (0.4 + 0.9 c) of the wind; against the new, slower hold it all but stopped the air in a forest,
  // and the trees there, which lean by this wind, stood still. So the target asks for that same share, and the land's
  // hold below holds each cell to it. Review of round "wind", item 4)
  want *= 1.0 / (1.0 + 2.25 * canopy);
  // The weather holds the air near the ground to its own wind, but only the large scale: until round "wind" every
  // cell was pulled to the target in 2.5 s, so whatever a power or the land set going was gone some 60 m down wind.
  // Now (a) the weather renews the local mean (half the cell, half its four neighbours: a mean whose response to
  // any pattern lies between 0 and 1, where the plain mean of the four would feed a checkerboard) in hBL / its speed,
  // the time its wind takes to cross the layer's depth (6.7 s at 12 m/s; within 4 s and a minute); (b) where the
  // land shapes the air (shelter, speed-up over a crest, turning round a steep side: by how far the target stands
  // from the weather's own wind, as a share of it) each cell is held to that shape at the old rate, so the land
  // reads as clearly as it did; (c) every cell is held at 0.01 a second (plain friction): nothing can grow for ever.
  // (each as 1 - exp(-dt k): the same at every schedule and frame rate)
  ${GUSTS ? `// (the gusts: as much as the land lets the wind through here, a fifth of it in a full lee, where the target is
  // the lee's backflow)
  let gSh = clamp(length(want) / max(bl, 0.5), 0.0, 1.6);` : ''}
  let large = 0.5 * v + 0.125 * (cL.xy + cR.xy + cD.xy + cU.xy);
  {
    let wx0 = bd * bl${GUSTS ? '' : ' * gust'};
    let shaped = min(length(want - wx0) / max(length(wx0), 0.5), 1.0);
    ${GUSTS ? 'want += gNow * gSh;' : ''}
    let tau = clamp(${wk('hBL')} / bl, ${wk('tauMin')}, ${wk('tauMax')});
    v += (want - large) * (1.0 - exp(-dt / tau)) + (want - v) * ((1.0 - exp(-dt * shaped / ${wk('landHold')})) + (1.0 - exp(-dt * ${wk('friction')})));
  }
  // vorticity confinement: the limiter still trims the peak of an eddy a little each step, so the turn is pushed
  // back toward where it is strongest: eps x the weather's wind speed x (N x turn), N the way |turn| grows. The turn
  // is worked out at the four corners of the cell, each from its 2 x 2 block (central differences, m/s per m), and
  // N from them. (Its size goes with the wind that carries the air, as the smear it makes up for does (u x cell / 2):
  // in still weather it does nothing, and the stirred air of a calm settles; as cell x |turn|, the usual form, it
  // grew a calm's small eddies without end.) The review of round "wind" found 0.25 x the shaped target (up to 2.9
  // times the wind over gusty crests) grew the grid's smallest eddies to the 70 m/s cap in any wind over 6 m/s: now
  // eps 0.1 x the weather's own speed, and never more in a step than 1 - exp(-dt / confTau) of the cell's departure
  // from its local mean, so it can sharpen an eddy that is there but not raise one out of a cell's noise.
  // Not inside a whirl's own area: whirlAt adds that turn already, below
  {
    let tSW = (cD.y + c0.y) - (cLD.y + cL.y) - ((cL.x + c0.x) - (cLD.x + cD.x));
    let tSE = (cRD.y + cR.y) - (cD.y + c0.y) - ((c0.x + cR.x) - (cD.x + cRD.x));
    let tNW = (c0.y + cU.y) - (cL.y + cLU.y) - ((cLU.x + cU.x) - (cL.x + c0.x));
    let tNE = (cR.y + cRU.y) - (c0.y + cU.y) - ((cU.x + cRU.x) - (c0.x + cR.x));
    let om = 0.25 * (tSW + tSE + tNW + tNE) / (2.0 * cw);
    let gw = vec2f((abs(tNE) + abs(tSE)) - (abs(tNW) + abs(tSW)), (abs(tNE) + abs(tNW)) - (abs(tSE) + abs(tSW)));
    let gwl = length(gw);
    if (gwl > 1e-4) {
      conf = ${wk('eps')} * bl * om * dt * vec2f(gw.y, -gw.x) / gwl;
      let most = length(v - large) * (1.0 - exp(-dt / ${wk('confTau')})); let cl = length(conf);
      if (cl > most) { conf *= most / max(cl, 1e-6); }
    }
  }
` : `  v += (want - v) * (1.0 - exp(-dt / 2.5));
  v *= exp(-dt * 0.9 * canopy);
`}
  // fire: hot air rises (and the air round is drawn in by the pressure, above)
  ${WIND_MEMORY ? '' : `let e = 1.0 / f32(nw);
  let gT = vec2f(textureSampleLevel(tS, sLin, uv + vec2f(e, 0.0), 0.0).y - textureSampleLevel(tS, sLin, uv - vec2f(e, 0.0), 0.0).y,
                 textureSampleLevel(tS, sLin, uv + vec2f(0.0, e), 0.0).y - textureSampleLevel(tS, sLin, uv - vec2f(0.0, e), 0.0).y);
  v += clamp(gT, vec2f(-600.0), vec2f(600.0)) * 0.02 * dt;`}
  // (over white-hot ground harder still: up to 26 m/s)
  ${PLUME && WIND_MEMORY ? `// (round W5: the heat that has risen drifts off with the wind and keeps rising as it goes, a plume that leans down
  // wind, in place of being pulled back to its own cell's in 0.15 s. Over its source it comes to the source's rise as
  // fast as before (a fifth a step); elsewhere it is what the air carried in (MacCormack, limited, above), eased away
  // in PLUME_TAU s. A bent-over plume rises as z = 1.6 F^1/3 x^2/3 / U (Briggs), x = U t, so its rise w = dz/dt
  // slows as t^-1/3: to 0.46 of its first second's by 10 s and 0.37 by 20 s. An exponential of 12 s keeps 0.47 at
  // 10 s and then lets go faster, so a plume ends within some 150 m of its fire at 12 m/s)
  // (review of W5: w holds the heat alone, as its readers take it; carrying the baked terrain's rise in it moved the
  // up wind cell's into the lee and turned the lee's sinking air to rising. And the long memory is for air that moves:
  // over a fire put out in still air the heat goes in 0.15 s as it always did, not in 12)
  let tauW = mix(0.15, ${PLUME_TAU.toFixed(1)}, smoothstep(1.0, 4.0, length(c0.xy)));
  let carried = wMc * exp(-dt / tauW);
  var up = max(carried, mix(carried, src, 1.0 - pow(0.8, PERIOD)));` : `var up = mix(adv.w, clamp((Tc - 60.0) * 0.02, 0.0, 14.0) + clamp((Tc - 2500.0) * 0.0016, 0.0, 12.0), 0.2) + cfdUp * 0.25 * dt;`}

  // the wind a power drives: the grid is brought to it over a moment (so that it carries on down wind, pushes the
  // clouds and dies away afterwards), with the same joining of overlapping streams as everywhere else
  let pw = powerWind(q, v);
  v = mix(v, pw.v, 1.0 - exp(-dt * 3.5));
  // (.w is the heat rising, as the clouds and the particles read it: a clash's churn and a whirl's lift are added by
  // each of them from pw.up and whirlAt themselves. Until build 1145 both were written here as well, and counted twice)
  ${IMPACTS ? `// One short push into the existing air grid. Its pressure and drag carry and slow the wake.
  // The coarse grid takes the strongest live front only. The finer impacts still add all of them.
  if (U.world.w > 0.0) {
    let hit = ringForce(U.brushes[u32(U.world.w) - 1u], q);
    if (hit.z > 0.0) {
      let impulse = min(6.0, 165.0 * dt * hit.z) * min(timeAt(q).x, 1.0);
      v += hit.xy * (impulse / max(hit.z, 0.001));
      // (no updraft into .w: the clouds read it as rising heat, and the particles get the ring's lift directly)
    }
  }` : ''}
  // The sharp core is still worked out directly (whirlAt).
  for (var i = 0; i < 4; i++) {
    let w = U.whirls[i]; if (w.w <= 0.0) { continue; }
    let r = q - w.xy; let d = length(r);
    // (physics-gpt also spun the grid's air round each whirl here; every reader of the grid adds whirlAt's own swirl
    // on top, so inside the core the turn was counted twice, and it was gone a second after release all the same)
    ${WIND_MEMORY ? `// (the air drawn in round it: its way toward the middle brought to a quarter of the whirl's speed, at 2 a second.
    // Until the review of round "wind" this was a push added every step, which the old 2.5 s hold kept near that;
    // under the new hold it built to several times it and lingered after the whirl was gone)
    let rn = r / max(d, 1.0);
    v += rn * (-w.w * 0.25 - dot(v, rn)) * areaOf(d, w.z * 2.5) * (1.0 - areaOf(d, w.z)) * (1.0 - exp(-dt * 2.0));` : `v -= r / max(d, 1.0) * w.w * 0.25 * areaOf(d, w.z * 2.5) * (1.0 - areaOf(d, w.z)) * (1.0 - exp(-dt * 2.0));`}
    conf *= 1.0 - areaOf(d, w.z);
  }
  v += conf;
  let sp = length(v); if (sp > 70.0) { v *= 70.0 / sp; }
  ${WIND_MEMORY ? `// (rounded to 16 bits at random, in proportion, as the other 16-bit fields are: the slow renewal and the friction
  // change a cell by less than half a 16-bit step at 8 to 16 m/s, and plain rounding lost them, so a streak under
  // some 0.7 m/s never died away. Review of round "wind", item 6)
  v = vec2f(sign(v.x) * dither16(abs(v.x), cellRand(p, 71u)), sign(v.y) * dither16(abs(v.y), cellRand(p, 72u)));` : ''}
  textureStore(oWind, p, vec4f(v, clamp(pr, -4000.0, 4000.0), up));
}
`;

// Gravity, 12 m to a cell: 1 is normal, 0 weightless, negative lifts; plus the pull of a gravity point.
//   grav  rgba16  strength (multiple of normal), pull x, pull up, pull z (m/s2)
export const GRAVITY = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tGrav : texture_2d<f32>;
@group(1) @binding(1) var oGrav : texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let ng = i32(textureDimensions(tGrav).x); let p = vec2i(id.xy);
  if (p.x >= ng || p.y >= ng) { return; }
  let size = U.a.z * U.a.w;
  let q = (vec2f(p) + 0.5) / f32(ng) * size;
  let want = gravityWant(q);
  let prev = textureLoad(tGrav, p, 0);
  textureStore(oGrav, p, mix(prev, want, 1.0 - exp(-stepDt() * 7.0)));
}
`;

// Reads the fields at a few places (the player, the aim point) into a small buffer for the game to read back.
// Per place, 16 numbers: solid height, water depth, ice, temperature | wind x, wind z, gravity, wetness |
//                        pull x, pull up, pull z, fire | sand, snow, leaves, height that lifted matter hangs at
export const PROBE = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tL : texture_2d<f32>;
@group(1) @binding(4) var tS : texture_2d<f32>;
@group(1) @binding(5) var tM : texture_2d<f32>;
@group(1) @binding(6) var tWind : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tA : texture_2d<f32>;
@group(1) @binding(9) var tK : texture_2d<f32>;
@group(1) @binding(10) var sLin : sampler;
@group(1) @binding(11) var<storage, read_write> outBuf : array<vec4f, 16>;
fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
@compute @workgroup_size(1) fn main() {
  let size = U.a.z * U.a.w;
  for (var i = 0; i < 3; i++) {
    let q = U.probes[i].xy; let uv = q / size;
    let solid = bil(tH, q).r; let depth = bil(tD, q).r;
    let l = textureSampleLevel(tL, sLin, uv, 0.0); let v = textureSampleLevel(tV, sLin, uv, 0.0);
    let s = textureSampleLevel(tS, sLin, uv, 0.0); let mm = textureSampleLevel(tM, sLin, uv, 0.0);
    let wh = whirlAt(q, 1.0);
    let wF = textureSampleLevel(tWind, sLin, uv, 0.0); let pw = powerWindZ(q, wF.xy, 1.5);      // (a body's middle: 1.5 m)
    // (the player feels all the air the particles do: a portal's rush and a downburst's or a gather's air as well,
    // from build 1146)
    let wnd = vec4f(pw.v + wh.xy + portalWind(q) + gravAir(q), wF.z, wF.w); let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
    outBuf[i * 4] = vec4f(solid, depth, v.z, s.y);
    outBuf[i * 4 + 1] = vec4f(wnd.x, wnd.y, gr.x, s.x);
    outBuf[i * 4 + 2] = vec4f(gr.y, gr.z + (wh.z + pw.up) * 1.4, gr.w, s.w);
    outBuf[i * 4 + 3] = vec4f(l.x, l.y, l.z, mm.z);
  }
  // The last place is used differently: it is the player's surroundings added up, for the sound.
  //   fire near, running water near, sliding sand and snow near, sand and snow in the air near | rain here, boiling near, -, -
  let c = U.probes[0].xy;
  var fire = 0.0; var water = 0.0; var slide = 0.0; var storm = 0.0; var boil = 0.0;
  for (var j = 0; j < 8; j++) { for (var i = 0; i < 8; i++) {
    let off = (vec2f(f32(i), f32(j)) - 3.5) * 9.0;
    let q = c + off; let uv = q / size;
    let near = 1.0 / (1.0 + dot(off, off) / 220.0);
    let s = textureSampleLevel(tS, sLin, uv, 0.0); let mm = textureSampleLevel(tM, sLin, uv, 0.0); let a = textureSampleLevel(tA, sLin, uv, 0.0);
    let w = textureSampleLevel(tV, sLin, uv, 0.0);
    fire += s.w * near; slide += (mm.x + mm.y) * near; storm += (a.x + a.y) * near;
    water += length(w.xy) * step(0.03, w.w) * near;
    boil += step(100.0, s.y) * step(0.01, w.w) * near;
  } }
  outBuf[12] = vec4f(finiteOr(fire, 0.0), finiteOr(water, 0.0), finiteOr(slide, 0.0), finiteOr(storm, 0.0)) / 8.0;
  outBuf[13] = vec4f(finiteOr(textureSampleLevel(tK, sLin, skyUV(c), 0.0).x + U.wind.w, 0.0), finiteOr(boil, 0.0) / 8.0, 0.0, 0.0);
  outBuf[14] = vec4f(textureSampleLevel(tV, sLin, U.probes[0].xy / size, 0.0).xy, shockAt(U.probes[0].xy).xy);
  // where the player's answers were asked, and how the solid surface rises there (across a metre: main.js carries
  // the floor from there to wherever the player has got to by the time the answer is used)
  let q0 = U.probes[0].xy;
  let rise = vec2f(bil(tH, q0 + vec2f(0.5, 0.0)).r - bil(tH, q0 - vec2f(0.5, 0.0)).r, bil(tH, q0 + vec2f(0.0, 0.5)).r - bil(tH, q0 - vec2f(0.0, 0.5)).r);
  outBuf[15] = vec4f(q0, finiteOr(rise.x, 0.0), finiteOr(rise.y, 0.0));
}
`;

// Particles: what can be seen of the air. They carry no matter of their own; the matter is in the fields. Each
// dead particle looks at a random spot near the player every other frame and may be born there as whatever the fields
// say is in the air at that spot: blown sand, drifting snow, leaves, rain, embers, flames, smoke, steam, spray,
// or water held up by reversed gravity. Alive, it rides the same wind and gravity fields as everything else.
// kind: 1 sand 2 snow 3 leaf 4 rain 5 ember 6 spray 7 lifted water 8 flame 9 smoke 10 steam 11 petal 12 spark or mote
// 13 a clod or stone a strike throws up (hot or cold; from build 1062) 14 a droplet of a raindrop's splash   (fraction = its own random number;
// a petal's says which of the place's three flower colours it is)
// (blown sand whose own number is over this is glass grit, from broken glass: drawn sea-green and glinting)
export const GLASS_GRIT = 0.9;
export const PARTICLE_STRUCT = /* wgsl */`
struct Particle { pos : vec3f, life : f32, vel : vec3f, kind : f32 }
// How big a particle of each kind is: half-size in metres, the fewest pixels it may be drawn at, and the most,
// as a share of the picture's height. Drawing and counting both use this, so they cannot disagree.
// The cap on size is what keeps a puff near the eye from covering the whole picture.
struct Look { size : vec2f, minPx : f32, maxFrac : f32 }
fn particleLook(kind : i32, life : f32${PLANT_MOTION ? ', own : f32' : ''}) -> Look {
  switch kind {
    case 1 { return ${SAND_MOTION ? 'Look(vec2f(0.022, 0.028), 1.05, 0.0075)' : 'Look(vec2f(0.035), 1.6, 0.010)'}; }
    case 2 { return Look(vec2f(0.052), 1.7, 0.012); }
    case 3 { ${PLANT_MOTION ? `if (own > 0.98) { return Look(vec2f(0.062, 0.31), 1.3, 0.05); }
             return Look(vec2f(0.079, 0.123), 1.95, 0.026);` : 'return Look(vec2f(0.10, 0.14), 2.5, 0.03);'} }
    case 4 { return Look(vec2f(0.018, 0.40), 1.2, 0.05); }
    case 5 { return Look(vec2f(0.05), 1.6, 0.012); }
    case 6 { return Look(vec2f(0.20), 1.6, 0.05); }
    case 7 { return Look(vec2f(0.24), 1.6, 0.03); }
    case 8 { return Look(vec2f(0.10 + life * 0.26), 1.5, 0.02); }
    case 9 { return Look(vec2f(clamp(5.0 - life * 0.45, 1.0, 5.0)), 1.6, 0.11); }       // (4.6 - 0.65 life until round 2, for lives of 3..6 s)
    case 11 { return ${PLANT_MOTION ? 'Look(vec2f(0.057, 0.088), 1.85, 0.019)' : 'Look(vec2f(0.07, 0.10), 2.4, 0.022)'}; }
    case 12 { return Look(vec2f(0.035), 1.6, 0.008); }
    case 13 { return Look(vec2f(0.11), 2.0, 0.02); }
    case 14 { return Look(vec2f(0.016), 1.1, 0.006); }       // (a splash's droplet, from build 1058: a geyser's drop until then, never born)
    case 15 { return Look(vec2f(0.022, 0.20), 1.4, 0.03); }
    default { return Look(vec2f(clamp(4.0 - life * 0.5, 0.8, 4.0)), 1.6, 0.10); }       // (3.4 - 0.7 life until round 2, for lives of 2..4 s)
  }
}
`;
// See-through layers are counted and capped (the build 15 benchmark stuttered for five seconds when steam puffs
// stacked dozens deep in front of the eye):
//   - only the first BIG_POOL particles may become big soft puffs (spray, flame, smoke, steam), and they can
//     become nothing else; only the next BLOB_POOL may become lifted water;
//   - every kind has a largest size on screen (particleLook);
//   - each frame the particles add up how much of the picture their cards cover; the game reads that back
//     and closes the gate on new puffs as the total nears a few screens' worth.
export const BIG_POOL = 512, BLOB_POOL = 3072;
export const PARTICLES = /* wgsl */`
${SIM_COMMON}${SINGLE_RING}${shearWGSL()}
${FLORA}
${PARTICLE_STRUCT}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tA : texture_2d<f32>;
@group(1) @binding(5) var tM : texture_2d<f32>;
@group(1) @binding(6) var tWind : texture_2d<f32>;
@group(1) @binding(7) var tGrav : texture_2d<f32>;
@group(1) @binding(8) var tK : texture_2d<f32>;
@group(1) @binding(9) var tX : texture_2d<f32>;
@group(1) @binding(10) var tB : texture_2d<f32>;          // flowers: how thickly, petals left, scorched, frosted
@group(1) @binding(11) var tKind : texture_2d<f32>;       // which kind of flower grows where (from the map)
@group(1) @binding(12) var tGr : texture_2d<f32>;         // grass: how tall it stands (a hard wind mows it: the blades fly)
@group(1) @binding(13) var sLin : sampler;
@group(1) @binding(14) var<storage, read_write> parts : array<Particle>;
@group(1) @binding(15) var<storage, read_write> census : array<atomic<u32>, 32>;     // per kind: how many in view; share of the picture covered x 65536

fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  ${SAND_MOTION ? `// The slope of this same bilinear patch. The water and doorway calls use only the height.
  let grade = vec2f(mix(b.x - a.x, d.x - c.x, u.y), mix(c.x - a.x, d.x - b.x, u.x)) / U.a.z;
  return vec4f(mix(mix(a.x, b.x, u.x), mix(c.x, d.x, u.x), u.y), clamp(grade, vec2f(-1.0), vec2f(1.0)), 0.0);`
    : 'return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);'}
}
// x: height of the top surface (ground, sand, snow, ice, water), y: water depth, zw: water velocity
${SAND_MOTION ? `fn surfaceAt(q : vec2f, bed : f32) -> vec4f {
  let depth = bil(tD, q).r;
  return vec4f(bed + depth, depth, textureSampleLevel(tV, sLin, q / (U.a.z * U.a.w), 0.0).xy);
}
fn surface(q : vec2f) -> vec4f { return surfaceAt(q, bil(tH, q).r); }` : `
fn surface(q : vec2f) -> vec4f {
  let depth = bil(tD, q).r;
  return vec4f(bil(tH, q).r + depth, depth, textureSampleLevel(tV, sLin, q / (U.a.z * U.a.w), 0.0).xy);
}`}
// A particle going from p0 to p1 (moving v) through doorway k (0 the way in, 1 the way out): where it comes out of
// the other (xyz) and 1 in w if it crossed from the doorway's front inside its oval this step, else w 0.
fn portalPass(p0 : vec3f, p1 : vec3f, v : vec3f, k : f32) -> vec4f {
  let off = U.portal[1].zw * U.a.z; let a = U.portal[0].xy + off * k; let b = U.portal[0].xy + off * (1.0 - k);
  let ya = select(U.portal[1].x, U.portal[1].y, k > 0.5); let yb = select(U.portal[1].y, U.portal[1].x, k > 0.5);
  let n = vec2f(sin(ya), -cos(ya)); let t = vec2f(cos(ya), sin(ya));
  let s0 = dot(p0.xz - a, n); let s1 = dot(p1.xz - a, n);
  if (!(s0 > 0.0 && s1 <= 0.0)) { return vec4f(0.0); }
  let r = U.portal[0].z / ${PORTAL_DISK}; let H = ${PORTAL_TALL} * r; let ga = surface(a).x;
  let along = dot(p1.xz - a, t) / r; let up = (p1.y - ga - ${(0.5 - PORTAL_SINK).toFixed(3)} * H) / (0.5 * H);
  if (along * along + up * up >= 1.0) { return vec4f(0.0); }
  let turn = yb - ya + 3.14159265; let c = cos(turn); let s = sin(turn); let o = p1.xz - a;
  let q = b + vec2f(o.x * c - o.y * s, o.x * s + o.y * c);
  return vec4f(q.x, p1.y - ga + surface(b).x, q.y, 1.0);
}
// A way (v) turned as doorway k turns it.
fn portalTurn(v : vec3f, k : f32) -> vec3f {
  let ya = select(U.portal[1].x, U.portal[1].y, k > 0.5); let yb = select(U.portal[1].y, U.portal[1].x, k > 0.5);
  let turn = yb - ya + 3.14159265; let c = cos(turn); let s = sin(turn);
  return vec3f(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
}

// A whirl as a particle feels it: drawn to the wall of a funnel (narrow at the ground, widening with height),
// carried round it, and up. q: where it is on the map; hag: how high above the ground.
// Returns its velocity sideways (x, z), upward, and how far inside the whirl it is.
fn funnel(q : vec2f, hag : f32) -> vec4f {
  var o = vec4f(0.0);
  if (U.extra[3].y <= 0.0) { return o; }
  for (var i = 0; i < 4; i++) {
    let w = U.whirls[i]; if (w.w <= 0.0) { continue; }
    let r = q - w.xy; let d = length(r); let R = w.z;
    let f = areaOf(d, R * 1.15);
    if (f <= 0.0) { continue; }
    let t = clamp(hag / clamp(R * 2.6, 16.0, 260.0), 0.0, 1.2);
    let ring = R * 0.33 * (0.5 + 2.1 * t);
    let rn = r / max(d, 0.2);
    let round = w.w * min(d / max(ring, 0.3), ring / max(d, 0.3));
    let inout = clamp((ring - d) * 3.0, -w.w * 0.7, w.w * 0.7);
    let rise = w.w * 0.42 * (1.0 - 0.75 * smoothstep(0.7, 1.15, t));
    o += vec4f((vec2f(-rn.y, rn.x) * round + rn * inout) * f, rise * f, f);
  }
  return o;
}

// What a gather does to what flies, beyond what it does to the ground and the air: over TWICE its reach (the
// ground's: gatherReach) the particles are drawn toward its middle, faster the nearer, turning as they come.
// xy: that velocity, m/s; z: how hard it draws here (nought at the edge of that reach, about 1 near the middle of one
// at first strength, 2.2 for one held to the full): how thickly they are born; w: in its still middle, how high (m)
// what arrives hangs: a ball that turns over the heap. (The owner: "I want the gather to gather more particles to
// have a stronger pull so have it effect more particles around it".) Only the particles read this: the sand, the
// water and the air are drawn as before (their bounds are the glitch-mountain guards, notes/gather.md).
// A black hole draws them likewise over three quarters of its own reach, and harder (z up to 2.6; no ball).
fn gatherDraw(q : vec2f) -> vec4f {
  var o = vec4f(0.0);
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0 || b.d.w < 1.5 || b.d.w > 2.5 || b.d.z <= 0.0) { continue; }
    let r = b.p.xy - q; let d = length(r); let far = gatherReach(b) * 2.0;
    if (d >= far) { continue; }
    let m = clamp(b.e.w, 0.0, 1.0); let rn = r / max(d, 0.5); let k = 1.0 - d / far;
    let s = clamp(b.d.z / 34.0, 0.0, 2.2);
    let mid = 1.0 - smoothstep(0.1, 0.5, d / max(b.p.z, 0.5));       // (the still middle, as gatherCore has it)
    // (in the still middle the turning slows to a tenth, the ball's own slow roll: at half, until build 1016, what
    // arrived was flung out by its own turning to where the inward pull held it, a ring, and stood as a wall)
    let turn = vec2f(rn.y, -rn.x) * (0.5 + 0.2 * m) * (1.0 - 0.9 * mid);
    o = vec4f(o.xy + (rn * (1.0 - mid) + turn) * (8.0 + 24.0 * k * k) * s, max(o.z, s * (0.3 + 0.7 * k)), max(o.w, mid * clamp(b.p.z * 0.5, 3.0, 16.0)));
  }
  let bh = U.extra[0];
  if (bh.w > 0.0) {
    let r = bh.xy - q; let d = length(r); let far = bh.z * 0.75;
    if (d < far) {
      let rn = r / max(d, 0.5); let k = 1.0 - d / far;
      o = vec4f(o.xy + (rn + vec2f(rn.y, -rn.x) * 0.6) * (10.0 + 30.0 * k * k) * bh.w, max(o.z, 2.6 * bh.w * (0.3 + 0.7 * k)), o.w);
    }
  }
  return o;
}
// Where in the ball a gather holds up what flies, for a thing of its own number own: .xy how fast it is drawn along
// the world's x and z (m/s) toward its own distance from the middle, .z how high it is held there (m; 0 outside the
// still middle), .w the share of the still middle it is in. The ball some 0.3 of the area across and as tall as the hang (clamp(R/2, 3, 16) m),
// its middle a little over half way up; each thing its own place in it (its distance out from the middle and its
// height in the ball's chord there, from its own number), denser toward the middle. Until build 1016 everything that
// came in circled at the one distance where the inward pull died, at heights spread evenly up to the same top: a
// shell of even density seen from the side, a tan box with straight sides and a flat top, sand-coloured with a blue
// rim of spray, from 3 s of any gather on sand or water and for a second after letting go (the investigator "gravity
// and clouds", round 3: it kept its colour with the clouds in their debug colours). A few operations a particle.
fn gatherBall(q : vec2f, own : f32) -> vec4f {
  var o = vec4f(0.0);
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0 || b.d.w < 1.5 || b.d.w > 2.5 || b.d.z <= 0.0) { continue; }
    let r = b.p.xy - q; let d = length(r);
    let mid = 1.0 - smoothstep(0.1, 0.5, d / max(b.p.z, 0.5));       // (the still middle, as gatherCore has it)
    if (mid <= o.w) { continue; }
    let H = clamp(b.p.z * 0.5, 3.0, 16.0);
    let Rb = min(b.p.z * 0.3, 1.2 * H);
    let u1 = fract(own * 7.31 + 0.13); let u2 = fract(own * 13.7 + 0.71);
    let rho = Rb * u1;
    let hgt = H * (0.55 + 0.45 * (2.0 * u2 - 1.0) * sqrt(max(1.0 - u1 * u1, 0.0)));
    let rn = r / max(d, 0.5);
    let to = rn * clamp((d - rho) * 2.0, -10.0, 10.0) * smoothstep(0.0, 0.4, mid);
    o = vec4f(to, hgt * smoothstep(0.0, 0.5, mid), mid);
  }
  return o;
}
// A gravity FIELD's doing on what flies (powers.js FIELD; a slam's too, for its second): how much heavier (above
// nought) or lighter (below) the brushes of gravity made heavier or lighter make this spot, in g.
fn fieldAt(q : vec2f) -> f32 {
  var o = 0.0;
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0 || b.d.w > 1.5 || b.d.z <= 0.0) { continue; }
    o += select(-b.d.z, b.d.z, b.d.w > 0.5) * areaOf(distance(q, b.p.xy), b.p.z);
  }
  return o;
}

@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id : vec3u, @builtin(num_workgroups) nwg : vec3u) {
  let i = id.x;
  if (i >= arrayLength(&parts)) { return; }
  // (petals and torn blades are born only above this slot, so that a field in a storm cannot use up every particle: a
  // share of the slots stepped, not a fixed 20000, which the phone's particle level, 16384 slots, never reached)
  let petalFrom = (nwg.x * 64u * 20000u) / 65536u;
  var pt = parts[i];
  var seed = pcg(i * 9781u + u32(U.b.w) * 6271u + 17u);
  let dt = stepDt(); let size = U.a.z * U.a.w; let cam = U.cam.xyz; let time = U.a.y;

  if (pt.life <= 0.0) {
    // ---- may be born: look at one random spot
    // (from build 1058 half the dead look on a frame, a whole group of 64 together, and each that looks has twice the
    // chance: r3 below is half its draw. As many are born a second as before (one waits a frame longer at most where
    // everything is born at once, as in a downpour), and the looks, a dozen texture reads and the powers' loops
    // apiece, cost half. A group of 64 runs as one on the GPU: lanes that skipped one by one would save nothing.)
    if ((((i >> 6u) + u32(U.b.w)) & 1u) != 0u) { return; }
    seed = pcg(seed); let r1 = f32(seed) / 4294967296.0; seed = pcg(seed); let r2 = f32(seed) / 4294967296.0;
    seed = pcg(seed); let r3 = f32(seed) / 4294967296.0 * 0.5; seed = pcg(seed); let r4 = f32(seed) / 4294967296.0;
    seed = pcg(seed); let r5 = f32(seed) / 4294967296.0; seed = pcg(seed); let r6 = f32(seed) / 4294967296.0;
    let nearby = r6 < 0.35;                                   // some look close to the eye, the rest further ahead
    var centre = cam.xz + U.camDir.xz * 26.0; var radius = 64.0;
    if (nearby) { centre = cam.xz + U.camDir.xz * 6.0; radius = 26.0; }
    let ang = r1 * 6.2832;
    var q = centre + vec2f(cos(ang), sin(ang)) * sqrt(r2) * radius;
    // While a gather is held (or flies, thrown) or a black hole is open, most of the dead small particles look for
    // their place round IT and not round the eye: anywhere within twice a gather's reach (three quarters of a
    // black hole's), thicker toward its middle. (Before, they drew only what was born in the eye's own circle, and
    // thinly: see the cap below.) gAt: such a look; gMid: its middle.
    var gAt = false; var gMid = vec2f(0.0); var gFar = 0.0;
    if (i >= ${BIG_POOL}u && r6 >= 0.3) {
      if (U.extra[0].w > 0.0) { gMid = U.extra[0].xy; gFar = U.extra[0].z * 0.75; gAt = true; }
      else if (U.sun.w > 1.5) {
        for (var k = 0; k < 8; k++) {
          let b = U.brushes[k];
          if (b.p.w != 4.0 || b.d.w < 1.5 || b.d.w > 2.5 || b.d.z <= 0.0) { continue; }
          gMid = b.p.xy; gFar = gatherReach(b) * 2.0; gAt = true; break;
        }
      }
      if (gAt) { q = gMid + vec2f(cos(ang), sin(ang)) * (0.04 + 0.96 * r2) * gFar; }
    }
    // A WHIRL of the wind power's (from build 1054; whirls slots 0 and 3) within sight (particles live within 120 m of
    // the eye) draws a share of them likewise: a quarter of the dead small ones look for their place under it, all
    // over its reach. Until then they were born only round the eye, so one whirl 15 m wide in the eye's 64 m circle
    // got a twentieth of them, and when much else was going on, next to none: the owner, "the whirl looks horrible
    // especially when a lot of stuff is happening, it doesn't whirl anything". (What each look may become: below.)
    var wAt = false; var wMid = vec2f(0.0); var wR = 0.0; var wS = 0.0;
    if (!gAt && i >= ${BIG_POOL}u && r6 >= 0.32 && r6 < 0.57 && U.extra[3].y > 0.0) {
      var w = U.whirls[0]; let w3 = U.whirls[3];
      if (w3.w > 0.0 && (w.w <= 0.0 || fract(r6 * 40.0) < 0.5)) { w = w3; }
      if (w.w > 6.0 && w.z > 1.0 && distance(w.xy, cam.xz) < 110.0 + w.z) {
        wAt = true; wMid = w.xy; wR = min(w.z, 120.0); wS = w.w;
        q = wMid + vec2f(cos(ang), sin(ang)) * sqrt(r2) * wR;
      }
    }
    pt.life = 0.0; pt.kind = 0.0;
    // A FIREBALL (powers.js FIREBALL: a heat brush of mode 2 whose height is the ball's): a few of the dead small
    // particles are born IN it, as flames, and one in eight as a spark it sheds. It flies on and they stay behind
    // for their moment, so it draws a tail of fire; the bigger the ball, the more of them. (From build 1050, anywhere
    // along the way it flew this frame, its stroke: a fast ball crosses a metre and more a frame, and the tail was a
    // row of clumps that far apart. As many as before; the height is the ball's now, within a frame's fall of it.)
    if (i >= ${BIG_POOL + BLOB_POOL}u && r6 >= 0.3 && r6 < 0.32) {
      let k0 = i32(r5 * 8.0);
      for (var kk = 0; kk < 8; kk++) {
        let b = U.brushes[(k0 + kk) % 8];
        if (b.p.w != 2.0 || b.d.w < 1.5 || b.d.w > 2.5 || b.d.z <= 0.0) { continue; }
        if (r3 < (0.03 + 0.022 * b.p.z * b.p.z) * U.rainAt.z) {
          let az = r1 * 6.2832; let cz = r2 * 2.0 - 1.0; let sz = sqrt(max(1.0 - cz * cz, 0.0));
          let dir3 = vec3f(cos(az) * sz, cz, sin(az) * sz);
          let spark = (r6 - 0.3) < 0.0025;
          seed = pcg(seed); let along = mix(b.e.xy, b.p.xy, f32(seed) / 4294967296.0);
          pt.pos = vec3f(along.x, b.e.z, along.y) + dir3 * b.p.z * sqrt(r4);
          pt.vel = dir3 * select(1.2, 5.0, spark) + vec3f(0.0, select(0.8, 2.0, spark), 0.0);
          pt.life = select(0.45 + 0.55 * r5, 1.2 + 1.6 * r5, spark);
          pt.kind = select(8.0, 5.0, spark) + r5 * 0.98;
          parts[i] = pt;
          return;
        }
        break;
      }
    }
    // A SPLASH (game/splash.js, from build 1064): where one thrown into water, or the player plunging in, struck it,
    // a few of the dead small particles are born as drops of spray in a crown round the spot, flying up and out, and
    // fall back into the water (kind 14, as a raindrop's splash); the bigger the splash, the more and the higher.
    // (About three hundred for a grown villager striking at 12 m/s; fewer while the governor holds the small ones back)
    if (i >= ${BIG_POOL + BLOB_POOL}u && r6 >= 0.57 && r6 < 0.6) {
      for (var k = 0; k < 2; k++) {
        let sp = U.splash[k];
        if (sp.z <= 0.0 || r3 > 0.05 * sp.z * U.rainAt.z || distance(sp.xy, cam.xz) > 115.0) { continue; }
        let ra = r1 * 6.2832; let at = sp.xy + vec2f(cos(ra), sin(ra)) * sqrt(r2) * sp.w;
        let sw = surface(at);
        if (sw.y < 0.05) { break; }
        let out = 0.8 + 2.5 * r4 * min(sp.z, 1.0);
        pt.pos = vec3f(at.x, sw.x + 0.05, at.y);
        pt.vel = vec3f(cos(ra) * out + sw.z * 0.5, (2.5 + 4.5 * r5) * sqrt(sp.z), sin(ra) * out + sw.w * 0.5);
        pt.life = 1.6; pt.kind = 14.0 + r5 * 0.98;
        parts[i] = pt;
        return;
      }
    }
    if (q.x > 0.0 && q.y > 0.0 && q.x < size && q.y < size) {
      let uv = q / size;
      let a = textureSampleLevel(tA, sLin, uv, 0.0);
      let mm = textureSampleLevel(tM, sLin, uv, 0.0);
      let s = textureSampleLevel(tS, sLin, uv, 0.0);
      let wh0 = funnel(q, 0.3);
      let wF0 = textureSampleLevel(tWind, sLin, uv, 0.0); let pw0 = powerWind(q, wF0.xy);
      let wnd = vec4f(pw0.v + wh0.xy + portalWind(q) + gravAir(q), wF0.z, wF0.w + pw0.up + wh0.z);
      ${SAND_MOTION ? 'let bed = bil(tH, q); let sf = surfaceAt(q, bed.x);' : 'let sf = surface(q);'}
      let xx = textureSampleLevel(tX, sLin, uv, 0.0);          // char, crown, glass, grip
      let rainNow = (textureSampleLevel(tK, sLin, skyUV(q), 0.0).x + U.wind.w) * 1300.0;
      let cold = step(s.y, 0.5);
      let fast = smoothstep(2.5, 7.0, length(sf.zw)) * step(0.05, sf.y);
      let boiling = step(100.0, s.y) * step(0.01, sf.y);
      // the powers show where they act, whatever the ground is: dust in a hard wind, flames, falling water, motes lifting
      var windy = 0.0; var spume = 0.0; var flamy = 0.0; var flamyAll = 0.0; var pouring = 0.0; var splash = 0.0; var lifting = 0.0; var frosty = 0.0;
      var sparks = 0.0; ${IMPACTS ? 'var front = vec3f(0.0);' : 'var dusty = 0.0;'} var motes = 0.0; var glints = 0.0; var snuff = 0.0;
      // heavy gravity throws up dust (most at its rim); the black hole tears loose whatever is round it
      let hvy = heavyAt(q);
      let bh = U.extra[0];
      let torn = bh.w * clamp(1.0 - distance(q, bh.xy) / max(bh.z, 1.0), 0.0, 1.0);
      lifting += hvy.x * 0.5 + hvy.y * 2.0 + torn * 3.0;
      // a gather's pull here (m/s2), over its whole reach: dust and motes come off the ground where it drags, grass
      // blades where it tears the grass out, petals as hard as the flowers' own stage loses them
      var dragP = 0.0;
      // (few of them: they are born all over its reach and fly in within a second or two, so they are seen as
      // streaks running in and as the ball they make over the middle; born thickly they lay a pale sheet on the land)
      if (U.sun.w > 1.5) { dragP = length(gravityWant(q).yw); lifting += min(dragP / 34.0, 2.2) * 0.04; }
      for (var k = 0; k < 8; k++) {
        let b = U.brushes[k];
        if (b.p.w == 0.0) { continue; }
        ${IMPACTS ? `// Already visiting every brush here. A ring's edge goes beyond its stroke, so test it first.
        if (b.p.w == 15.0 && b.d.z > 0.0) { front += ringForce(b, q); continue; }` : ''}
        // (a bolt's sparks run out over the water it strikes, 28 m round, beyond its own area: tested before the area's
        // own test, which until build 1145 kept them inside the strike's few metres)
        if (b.p.w == 6.0) { sparks += b.d.z * ((1.0 - smoothstep(0.0, b.p.z, distance(q, b.p.xy))) * 12.0 + step(0.05, sf.y) * areaOf(distance(q, b.p.xy), 28.0) * 2.5); continue; }
        let f = areaOf(strokeDist(b, q), b.p.z);
        if (f <= 0.0) { continue; }
        if (b.p.w == 1.0) { windy += f * b.e.w * clamp((b.d.z - 9.0) / 30.0, 0.0, 1.0); ${WINDWATER ? `spume += f * b.e.w * smoothstep(13.0, 17.0, b.d.z) * min(0.7 * pow(b.d.z / 30.0, 3.41), 1.0);` : ''} }
        // (Fire out makes no flames: it ends them; and a fireball's are its own, born in the air: see above)
        else if (b.p.w == 2.0) { if (b.d.w > 2.5) { snuff += f; } else { let hot = smoothstep(0.06, 0.3, b.e.w); flamy += f * hot * (1.0 - step(0.01, sf.y)); flamyAll += f * hot; } }      // (a touch of heat makes no flames: it only warms)
        else if (b.p.w == 3.0) { pouring += f * b.e.w; splash += f * b.e.w * step(b.p.z, 40.0); }
        else if (b.p.w == 5.0) { frosty += f * (0.25 + 0.75 * clamp(b.d.w, 0.0, 1.0)); }
        else if (b.p.w == 4.0 && (b.d.w < 0.5 || b.d.w > 1.5)) { lifting += f * select(1.0, max(-b.e.w, 0.0), b.d.w > 2.5); }
        // the newer powers show themselves: motes of bloom (and sparks where a bolt strikes, above)
        // (per square metre fewer the wider it is: a whole field of them read as a pale disc laid on the land)
        else if (b.p.w == 9.0) { motes += f * b.d.z * 0.1 * clamp(12.0 / max(b.p.z, 1.0), 0.02, 1.0); }
      }
      // (motes of growth only where it is still growing: they glitter at the spreading front and die away as the flowers
      // fill in; left on over a field in full bloom they read as a pale disc laid on the land)
      if (motes > 0.0) { motes *= (1.0 - smoothstep(0.3, 0.5, textureSampleLevel(tB, sLin, uv, 0.0).x)) * (1.0 - step(0.05, sf.y)); }
      // a ring of force raises dust as it runs; a hard wind mows the grass (the blades fly)
      ${IMPACTS ? 'let blow = min(front.z, 1.0);' : 'if (U.more.y > 0.0) { dusty += shockAt(q).z * 0.5; }'}
      let grassHere = textureSampleLevel(tGr, sLin, uv, 0.0).x;
      let blades = grassHere * (max(length(wnd.xy) - 15.0, 0.0) * 0.06 + max(dragP - 45.0, 0.0) * 0.03);
      var w : array<f32, 16>;
      var fkind = 0;            // the kind of flower at this spot, if a petal is born here
      var gd = vec4f(0.0); if (gAt) { gd = gatherDraw(q); }
      var wl = 0.0;                // (how hard a whirl lifts here, for one born under it: see below)
      if (i < ${512}u) {
        // one of the few that may become a big soft puff, and nothing else; the gate closes as the picture fills with them
        let gate = U.c1.z * 0.3;
        let gale = smoothstep(13.0, 30.0, length(wnd.xy));
        w[6] = (fast + splash * 0.35 + gale * 0.5 * step(0.05, sf.y)) * gate; 
        // smoke from what burns, and a thinner smoke from what is hot enough to smoulder but has not caught
        // (and from what Fire out has just put out: the charred ground under it smokes while it lies there)
        // (round 2: s.w x 0.3, was 0.12: a grass fire's smoke was a few blobs, not a column)
        w[9] = (s.w * 0.3 + smoothstep(110.0, 250.0, s.y) * step(0.03, s.z) * (1.0 - step(0.02, s.w)) * (1.0 - step(0.01, sf.y)) * 0.07 + snuff * smoothstep(0.03, 0.3, xx.x) * 0.5) * gate;
        let iceHere = textureSampleLevel(tV, sLin, uv, 0.0).z;
        // (steam: round 2 doubled it, boiling 2, simmering 0.3 and heat on ice 1.5 until then: a full fire held on a
        // frozen pond made some 90 puffs, a thin few, where real water boiling under a flame throws up a white plume)
        // (and the other way round, from build 1051: the Ice laid on fire or on hot ground quenches it, and the water in
        // it flashes to steam while there is fire or heat left there; until then the frost put a fire out with none.
        // From build 1052 a pour or surge does too, before the water stands deep enough to boil)
        let quench = (frosty + pouring) * (smoothstep(90.0, 300.0, s.y) + min(s.w * 4.0, 1.0)) * 2.0;
        w[10] = (boiling * 4.0 + smoothstep(60.0, 100.0, s.y) * step(0.01, sf.y) * 0.6 + flamyAll * step(0.05, iceHere) * 3.0 + quench) * gate;
      } else {
        let few = U.rainAt.z;       // closes as the small particles together cover more than a few screens' worth
        let onWater = step(0.05, sf.y);
        ${IMPACTS || LIQUIDS ? 'let ice = textureSampleLevel(tV, sLin, uv, 0.0).z;' : ''}
        w[1] = (a.x * ${DRIFTS ? f32s(0.25 * DRIFT.picture / DRIFT.morfac) : '0.25'} + windy * 0.5 + lifting * 0.15 + mm.x * 0.3) * (1.0 - onWater) * few;
        w[2] = (${DRIFTS ? `min(a.y * ${f32s(0.03 * DRIFT.snowPicture / DRIFT.morfac)}, ${f32s(DRIFT.snowCap)})` : 'a.y * 0.03'} + mm.y * 0.4 + rainNow * cold + frosty * 0.0012 + hvy.x * (step(0.05, ${IMPACTS || LIQUIDS ? 'ice' : 'textureSampleLevel(tV, sLin, uv, 0.0).z'}) + step(0.3, xx.z)) * 2.0) * few;
        w[3] = a.z * 0.06 * few * (1.0 - smoothstep(60.0, 150.0, s.y)); w[4] = (rainNow * (1.0 - cold) + pouring * 0.4) * few;
        w[5] = a.w * 0.002 * few;
        ${IMPACTS ? `// The travelling edge carries what it hits. Only a little dust leaves damp or rooted soil.
        if (blow > 0.0) {
          let hit = blow * few;
          w[1] += hit * 0.25 * (1.0 - onWater);
          w[3] += hit * 0.085 * xx.y * (1.0 - smoothstep(60.0, 150.0, s.y));
          if (i >= petalFrom) { w[15] += hit * 0.10 * grassHere; }
          w[14] = hit * 0.34 * smoothstep(0.02, 0.22, sf.y);
        }` : 'w[1] += dusty * 0.5 * (1.0 - onWater) * few;'}
        // (the wind power over frozen ground throws up powder, not the place's dust: as a gather does, below. Round 2:
        // a hard wind on the snow raised tan dust)
        if (windy > 0.0 && cold > 0.5) { w[2] += windy * 0.5 * (1.0 - onWater) * few; w[1] -= windy * 0.5 * (1.0 - onWater) * few; }
        ${IMPACTS ? `if (blow + lifting > 0.0) {
          if (ice >= 0.02 || cold > 0.5 || a.y + mm.y > 0.02) {
            w[2] += max(w[1], 0.0); w[1] = 0.0;
          } else {
            w[1] *= (1.0 - 0.9 * s.x) * (1.0 - 0.85 * clamp(s.z + xx.y, 0.0, 1.0));
          }
        }
        // Shatter an ice skin into white fragments, even above a lake that still holds liquid.
        if (ice >= 0.02) { w[2] += blow * 0.16 * few; w[14] = 0.0; }
        // A deep layer of torn leaves already fills the pool in seconds. Save room for the petals. (Only under a running
        // ring: everywhere, it also thinned the leaves a storm strips from the crowns.)
        if (blow > 0.0) { w[3] = min(w[3], 0.014 * few); }` : ''}
        ${LIQUIDS ? `// Short, ballistic spray at breaking shallows, only in the nearby birth circle.
        if (nearby && fast > 0.0 && ice < 0.01) {
          w[14] += fast * (1.0 - smoothstep(0.18, 1.2, sf.y)) * 0.048 * few;
        }` : ''}
        ${SAND_MOTION ? `// Skipping grains get several flights from one birth. Keep room in the pool for other
        // kinds, especially in the wider circle. Leave lifted bodies and the whirl's own arms alone.
        if (mm.z < 0.5 && a.x + mm.x > 0.001) {
          w[1] = min(w[1], select(0.036, 0.095, nearby) * few);
        }` : ''}
        // (in a gather's reach the sand runs and the air carries dust everywhere at once. A mote lives a few seconds,
        // so a chance of even a tenth a step fills every place there is with dust, and the land it runs over is
        // hidden under one pale sheet: there, a mote of dust or powder is born at most once in some eighty steps,
        // and they are seen as streaks running in. Not in the still middle, where the ball of it hangs.)
        if (dragP > 1.0) { w[1] = min(w[1], 0.012); w[2] = min(w[2], 0.02); }
        // ... but the looks a gather (or a black hole) called for are born far more thickly, and along three arms
        // that turn about its middle and wind in, so that they are seen as streams running in from all round and not
        // as a sheet: dust off dry ground, powder off cold ground, leaves from under trees and out of the air
        if (gAt) {
          let rel = q - gMid;
          let arm = smoothstep(0.2, 0.9, sin(atan2(rel.y, rel.x) * 3.0 + length(rel) * 0.07 - time * 1.4));
          let g = gd.z * (0.04 + 0.96 * arm) * few;
          w[1] = max(w[1], g * 0.014 * (1.0 - onWater) * (1.0 - cold)); w[2] = max(w[2], g * 0.014 * (1.0 - onWater) * cold);
          w[3] += g * 0.008 * clamp(xx.y + a.z * 4.0, 0.0, 1.0);
          // (blades off the grass, where it stands)
          if (i >= petalFrom) { w[15] += g * 0.012 * clamp(grassHere, 0.0, 1.0); }
        }
        w[12] = (sparks + motes + glints) * few;
        // (added to the gather's own blades above: until build 1058 this line came after them and wrote over them)
        if (i >= petalFrom) { w[15] += blades * few; }
        // ... and the looks a whirl called for are born thickly, along two arms that wind in to its foot and turn with
        // it: dust off dry ground, powder off snow, leaves from under trees, blades off the grass, water off water
        // (a waterspout), flames off a fire (a fire whirl). The stronger it turns, the more it lifts; when much else
        // is going on it still lifts some (the square root of the gate that holds everything else back).
        if (wAt) {
          let rel = q - wMid; let dn = length(rel) / max(wR, 1.0);
          let arm = smoothstep(0.1, 0.9, sin(atan2(rel.y, rel.x) * 2.0 - dn * 6.0 - time * clamp(wS / max(wR, 4.0), 0.3, 3.0)));
          wl = clamp((wS - 6.0) / 24.0, 0.0, 1.5) * areaOf(length(rel), wR) * (0.3 + 0.7 * arm) * sqrt(few);
          w[1] = max(w[1], wl * 0.02 * (1.0 - onWater) * (1.0 - cold) * (0.4 + 0.6 * clamp(a.x * 3.0, 0.0, 1.0)));
          w[2] = max(w[2], wl * 0.02 * (1.0 - onWater) * cold);
          w[3] += wl * 0.01 * clamp(xx.y + a.z * 4.0, 0.0, 1.0);
          if (i >= petalFrom) { w[15] += wl * 0.016 * clamp(grassHere, 0.0, 1.0) * (1.0 - onWater); }
          w[8] += wl * 0.03 * clamp(s.w, 0.0, 1.0);
        }
        // flames have a thousand places of their own beyond the big soft kinds' five hundred (a fire is mostly flame)
        // flames are small plain particles, and there are many of them
        // (added to a fire whirl's own flames above: build 1054 wrote over them here)
        w[8] += (s.w * 0.4 + flamy * 0.3) * few;
        // petals: wherever flowers still have theirs and something is tearing at them (the same things, and as hard, as in
        // the flowers' own stage), and now and then one on the breeze. The first slots never become petals, so that a
        // field in a storm cannot use up every particle there is.
        if (i >= petalFrom) {
          let fb = textureSampleLevel(tB, sLin, uv, 0.0);
          let bloom = fb.x * fb.y * (1.0 - smoothstep(0.3, 0.6, fb.z));
          if (bloom > 0.003) {
            let uw = length(wnd.xy);
            fkind = i32(textureLoad(tKind, clamp(vec2i(q / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1)), 0).r * 255.0 + 0.5);
            let hold = floraHold(fkind);
            let tearP = max(uw - hold.x, 0.0) * hold.y + pw0.clash * 0.05 + wh0.z * 0.03 + lightAt(q).x * 0.8 + max(hvy.x - 0.3, 0.0) * 0.7 + torn * 3.0 + dragP * 0.02;
            // (in a mere breeze only one now and then: they are natural flowers until something strong moves them)
            w[11] = bloom * (tearP * 1.6 ${IMPACTS ? '+ blow * 0.15 ' : ''}+ 0.00008 * smoothstep(3.0, 7.0, uw)) * few * (1.0 - smoothstep(60.0, 150.0, s.y));
            ${IMPACTS ? 'if (blow + hvy.x > 0.0) { w[11] = min(w[11], 0.065 * few); }' : ''}
          }
        }
        ${AIR_MOTION ? `// A whirl already has a quarter of the pool looking along its arms. A full rate of
        // brush dust and petals on top of that hid the turn and crowded out other materials.
        if (wh0.w > 0.0) {
          w[1] = min(w[1], (0.012 + 0.024 * min(a.x * 5.0, 1.0)) * few);
          w[11] = min(w[11], 0.024 * few);
        }
        if (windy > 0.0) { w[1] *= 1.0 - 0.90 * clamp(s.x + s.z + xx.y, 0.0, 1.0); }` : ''}
        if (i < ${512 + 3072}u) { w[7] = (mm.w * 4.0 + (${WINDWATER ? 'spume' : 'windy'} * 0.6 + lifting * 0.3 + gd.z * 0.15) * onWater) * few + wl * 0.03 * onWater; }
        // (round W8: the spray a wind tears off the water is spindrift from breaking crests, which begin at some 13 to
        // 17 m/s and cover the sea as U^3.41 above that (whitecap cover, Monahan & O'Muircheartaigh 1980): a stream's
        // spray comes as that, one at 30 m/s as much as before (0.7), no more than the old most (1, reached at 33 m/s),
        // none from a stream under 13 m/s. Until the review of W6-W8 it was 1.43 times the old at 30 m/s and twice
        // it by 38: the particles' budget was set for the old)
        ${IMPACTS ? `// Reserve the large drops for water actually suspended above the surface. Low spray falls freely.
        if (w[7] > 0.0) {
          let mist = w[7] * (1.0 - smoothstep(0.25, 1.8, mm.z));
          w[7] -= mist;
          if (ice < 0.02) { w[14] += 0.35 * mist; }
        }` : ''}
      }
      var total = 0.0;
      for (var k = 1; k < 16; k++) { total += w[k]; }
      if (r3 < total) {
        var pick = r4 * total; var kind = 1;
        for (var k = 1; k < 16; k++) { if (pick < w[k]) { kind = k; break; } pick -= w[k]; }
        let lofted = smoothstep(0.5, 2.0, mm.z);
        var hgt = 0.2; var life = 2.0; var v = vec3f(wnd.x, wnd.w, wnd.y);
        switch kind {
          case 1 {
            hgt = mix(0.05 + r5 * 0.9, mm.z * (0.4 + 0.8 * r5), lofted); life = 1.5 + 2.0 * r1;
            ${SAND_MOTION ? `// Loose sand leaves the face running down it. Coarse grains hop, a few fines ride high.
            // Keep the old loft for columns, lifts and the dust that powers raise off bare rock.
            if (lofted == 0.0 && a.x + mm.x > 0.001 && xx.z < 0.5) {
              let foot = q - U.foot.xy;
              let kick = falloff(length(foot), 1.9) * U.c1.x * clamp(U.c1.y / 5.0, 0.0, 1.0);
              let slide = mm.x;
              let along = wnd.xy * (0.32 + 0.46 * r5 - 0.2 * slide) - bed.yz * (slide * (4.0 + 3.0 * r2)) + foot * (kick * 6.0);
              hgt = 0.04 + r5 * r5 * (0.22 + 0.55 * r5) * (1.0 - 0.75 * slide);
              v = vec3f(along.x, wnd.w + clamp(dot(bed.yz, along), -3.0, 1.0) + 0.65 + 2.0 * r5 + 3.2 * kick, along.y);
            }` : ''}
          }
          case 2 { hgt = mix(0.1 + r5 * 1.6, mm.z * (0.4 + 0.8 * r5), lofted); life = 4.0 + 4.0 * r1; v.y += hvy.x * (2.0 + 5.0 * r4);       // (shards of shattered ice leap up)
                   if (r2 * w[2] < rainNow * cold * U.rainAt.z) { let eyeH = max(cam.y - sf.x, 0.0); hgt = mix(max(eyeH - 20.0, 0.0), eyeH + 16.0, r5); v.y = -1.0; life = 9.0; } }     // falling from the sky (from 20 m under the eye to 16 m over it: until build 1138, 9 to 25 m over it, and in its 9 s a flake falls 8 m, so none was ever seen against the land)
          case 3 { hgt = mix(0.2 + r5 * 3.0, mm.z * (0.4 + 0.8 * r5), lofted); life = 5.0 + 6.0 * r1; }
          case 4 { hgt = max(cam.y - sf.x, 0.0) + 8.0 + r5 * 16.0; life = 4.0; v = vec3f(wnd.x * 0.6, -9.0, wnd.y * 0.6); }
          case 5 { hgt = 0.3 + r5; life = 2.0 + 3.0 * r1; v.y += 2.5; }
          case 6 { hgt = 0.1; life = 0.6 + 0.6 * r1; v = vec3f(sf.z, 2.0 + 2.5 * r5, sf.w) + vec3f(r1 - 0.5, 0.0, r2 - 0.5) * 2.0; }
          case 7 { hgt = max(mm.z, 0.3) * (0.3 + 0.9 * r5); life = 1.2 + 1.5 * r1; v = vec3f(0.0); }
          ${IMPACTS || LIQUIDS ? `case 14 {
            hgt = 0.055; life = 0.9 + 0.7 * r1;
            v = vec3f(sf.z, 1.0 + 2.2 * r5, sf.w);
          }` : ''}
          // flames: most at the ground, some higher where the fire is fierce (what burns has height); they lean with the wind
          // (mostly at the ground; some higher where it is fierce; and up in the crown where a tree is burning)
          // (round 2: a third taller and quicker up, 0.05..0.55 m and 1.6..3.8 m/s until then: a grass fire's flames
          // stand a metre or two, and the low ones lay a flat sheet)
          case 8 { hgt = 0.08 + r5 * 0.75 + step(0.8, r4) * r5 * 1.8 * clamp(s.w, 0.0, 1.0) + step(0.55, r2) * xx.y * r5 * 8.0; life = 0.4 + 0.5 * r1; v = vec3f(wnd.x * 0.45, 2.1 + 2.5 * r5, wnd.y * 0.45); }
          // (smoke lives 5..9 s, 3..6 until round 2, so that it climbs into a column that leans with the wind)
          case 9 { hgt = 1.5 + r5 * 2.0; life = 5.0 + 4.0 * r1; v.y += 2.5; }
          // a petal leaves the flower's head and scatters: every one its own way to begin with, then with the wind
          // (from the head of a giant flower they start as high as it stands; a dandelion's seeds drift for longer)
          case 11 { var head = 0.12 + r5 * 0.35; if (fkind == 1) { head = ${GIANT_TALL[1]} * (0.85 + 0.3 * r5); } else if (fkind == 2) { head = ${GIANT_TALL[2]} * (0.85 + 0.25 * r5); } else if (fkind == 3) { head = ${GIANT_TALL[3]} * (0.85 + 0.25 * r5); }
                    hgt = mix(head, max(head, mm.z * (0.3 + 0.8 * r5)), lofted); life = select(5.0, 9.0, fkind == 1) + 6.0 * r1;
                    v = vec3f(wnd.x * 0.5, wnd.w + 0.4 + 2.2 * r2, wnd.y * 0.5) + vec3f(cos(r5 * 6.2832), 0.0, sin(r5 * 6.2832)) * (0.6 + 2.4 * r4); }
          // sparks of a bolt fly fast and die at once; motes of growth rise slowly and glow a while
          case 12 { if (r2 * w[12] < sparks * U.rainAt.z) { hgt = 0.2 + r5; life = 0.25 + 0.35 * r1; v = vec3f(cos(r5 * 6.28), 0.6 + r4, sin(r5 * 6.28)) * (4.0 + 7.0 * r1); }
                    else { hgt = 0.1 + r5 * 0.8; life = 2.0 + 2.0 * r1; v = vec3f(wnd.x * 0.2, 0.5 + 0.8 * r5, wnd.y * 0.2); } }
          // a blade of grass torn off by the wind: it flies off low and tumbles
          case 15 { hgt = 0.2 + r5 * 0.8; life = 4.0 + 4.0 * r1; v = vec3f(wnd.x * 0.6, 0.8 + 1.6 * r2, wnd.y * 0.6); }
          // (steam: 4..7 s and 3 m/s up, 2..4 s and 1.5 until round 2: it rose a little and was gone)
          default { hgt = 0.3 + r5 * 0.6; life = 4.0 + 3.0 * r1; v.y += 3.0; }
        }
        if (wh0.w > 0.0 && (kind == 8 || kind == 5)) { life *= 2.6; }      // caught in a whirl, fire lives long enough to climb it
        // (born of a gather or a black hole: already on its way in, a little off the ground, and living long enough to arrive)
        if (gAt && gd.z > 0.0 && (kind == 1 || kind == 2 || kind == 3 || kind == 15)) { hgt += r4 * r4 * 4.0; life = max(life, 2.6 + 2.4 * r1); v = vec3f(gd.x, 0.8 + 2.5 * r5, gd.y); }
        // (born of a whirl: some already up its column, so that it fills at once, and living long enough to climb it)
        ${AIR_MOTION ? `// Peel light powder and a few fines off the bed at the front of a gust.
        if (windy > 0.0 && wh0.w <= 0.0 && (kind == 1 || (kind == 2 && hgt < 2.0))) {
          v.y += min(windy, 1.0) * select(5.5, 10.0, kind == 2) * r5 * r5;
        }` : ''}
        if (wl > 0.0 && (kind == 1 || kind == 2 || kind == 3 || kind == 7 || kind == 15)) { hgt += r4 * r4 * min(wR * 0.8, 24.0); life = max(life, 3.0 + 3.0 * r1); }
        ${IMPACTS ? `// The front travels 1.4 m per frame. Waiting for drag alone let it pass before new
        // particles picked up speed. Launch along the net push, with a spread of angles and heights.
        if (blow > 0.0 && (kind <= 3 || kind == 6 || kind == 11 || kind == 14 || kind == 15)) {
          let push = front.xy / max(front.z, 1.0);
          let radial = push * (11.0 + 12.0 * r2) + vec2f(-push.y, push.x) * (r4 - 0.5) * 7.0;
          v += vec3f(radial.x, blow * (4.0 + 7.0 * r5), radial.y);
          if (kind == 3) { hgt = max(hgt, xx.y * (2.0 + 6.0 * r5)); }
        }` : ''}
        pt.pos = vec3f(q.x, sf.x + hgt, q.y);
        pt.vel = v + vec3f(r4 - 0.5, 0.0, r5 - 0.5) * 0.6;
        var own = r6 * 0.98;
        ${PLANT_MOTION ? `// In kind 3's fraction, ground litter below half, canopy leaves above, the last
        // two hundredths for twigs. A hard gust or shock can break wood only from a living crown.
        if (kind == 3) {
          own = r6 * 0.49;
          if (xx.y > 0.12 && (windy > 0.0 || dot(wnd.xy, wnd.xy) > 64.0${IMPACTS ? ' || blow > 0.0' : ''})) {
            own = 0.5 + 0.47 * r6;
            pt.pos.y = max(pt.pos.y, sf.x + (2.8 + 5.7 * r5) * (0.65 + 0.35 * xx.y));
            let snap = dot(wnd.xy, wnd.xy) > 484.0${IMPACTS ? ' || blow > 0.38' : ''};
            if (snap && fract(17.0 * r1) < 0.036 * xx.y && s.w < 0.1) {
              own = 0.981 + 0.018 * r6;
              pt.vel = pt.vel * 0.42 + vec3f(0.0, 0.6 + r5, 0.0);
              life = 3.5 + 1.5 * r1;
            }
          }
        }` : ''}
        // (blown sand off broken glass is glass grit: its own number over GLASS_GRIT, the more of it the more shards lie there)
        if (kind == 1) { own = select(r6 * ${GLASS_GRIT}, ${GLASS_GRIT} + 0.02 + r6 * 0.06, r2 < smoothstep(0.02, 0.3, -xx.z)); }
        // (a petal's own number says what it is: 0, 1, 2 the place's three flower colours; 3 a dandelion's seed, 4 a daisy's petal, 5 a sunflower's)
        if (kind == 11) { let tone = floraTone(q + U.world.xy); var ci = 2.0; if (r3 / max(min(total, 0.5), 1e-6) < tone.x) { ci = 0.0; } else if (r3 / max(min(total, 0.5), 1e-6) < tone.y) { ci = 1.0; }
          if (fkind > 0) { ci = f32(fkind) + 2.0; } own = (ci + r6 * 0.98) / 6.0; }
        // (a spark's own number says what made it: under a third a bolt, a third to two thirds bloom, above that a portal)
        // (smoke's own number: 0.5 and over where the crowns burn, dark; under, a grass fire's white-grey smoke)
        if (kind == 9) { own = select(r6 * 0.49, 0.5 + r6 * 0.49, xx.y > 0.2 && s.w > 0.5); }
        if (kind == 12) { let pk = r2 * w[12]; own = select(select(0.67 + r6 * 0.32, 0.34 + r6 * 0.3, pk < (sparks + motes) * U.rainAt.z), r6 * 0.32, pk < sparks * U.rainAt.z); }
        // (a strike, a bolt's or a fireball's burst, on bare ground throws up clods with its sparks (from build 1062): a
        // fifth of them there are clods of earth and stones, one in five still glowing, flung up and out; they fall back,
        // bounce and lie a moment. Until then a strike threw up only sparks, as if it struck nothing)
        if (kind == 12 && own < 0.33 && sf.y < 0.02 && r1 < 0.22) {
          kind = 13; own = select(r6 * 0.49, 0.5 + r6 * 0.49, r5 < 0.2); life = 2.0 + r4;
          pt.vel = vec3f(cos(r5 * 6.28) * (2.0 + 4.0 * r2), 4.0 + 5.0 * r4, sin(r5 * 6.28) * (2.0 + 4.0 * r2));
        }
        pt.life = life; pt.kind = f32(kind) + own;
      }
    }
    parts[i] = pt;
    return;
  }

  // ---- alive: ride the wind and the gravity where it is
  let kind = i32(floor(pt.kind)); let own = fract(pt.kind);
  let q = pt.pos.xz; let uv = q / size;
  // the time where it is: slowed or stopped it hangs in the air; rewound it flies back the way it came and fades
  let tp = timeAt(q); TS = clamp(tp.x, 0.0, 4.0);
  let dtp = stepDt();
  ${SAND_MOTION ? 'let bed = bil(tH, q); let sf = surfaceAt(q, bed.x);' : 'let sf = surface(q);'}
  let hag = pt.pos.y - sf.x;
  var gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
  // (a lift carries things up some twenty metres and holds them there: it does not fling them into the sky)
  if (gr.x < 1.0) { gr.x = mix(gr.x, 1.0, smoothstep(18.0, 28.0, hag)); }
  let wh = funnel(q, hag);
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0);
  // (round W9: the grid's wind is the wind 10 m up (above the forest's displacement); a particle feels it at its own
  // height, slower near the ground and faster and turned to the right above, game/shear.js. The powers' streams
  // stay as the power drives them)
  let pw = powerWindZ(q, ${SHEAR ? 'shearAt(wF.xy, max(hag, 0.0), SHEAR_Z0, SHEAR_D)' : 'wF.xy'}, max(hag, 0.0));
  ${AIR_MOTION && SAND_MOTION ? `// air driven up a windward face spills upward, and sinks into the lee: from the slope under the particle (the
  // patch already sampled), fading off 20 m above the ground. (ChatGPT's change kept this in the wind grid's .w, which
  // the clouds read as rising heat: every windy hillside lifted them.)
  let oro = clamp(0.55 * dot(pw.v, bed.yz), -1.6, 4.5) * exp(-max(hag, 0.0) / 20.0);
  let wnd = vec4f(pw.v + wh.xy + portalWind(q) + gravAir(q), wF.z, wF.w + pw.up + wh.z + oro);` : `
  let wnd = vec4f(pw.v + wh.xy + portalWind(q) + gravAir(q), wF.z, wF.w + pw.up + wh.z);`}
  var drag = 3.0; var fall = 1.0; var gusty = 0.5;
  ${SAND_MOTION ? 'var carry = 1.0;' : ''}
  switch kind {
    case 1 { drag = 5.0; fall = 1.6; gusty = 0.5;
      ${SAND_MOTION ? `if (own <= ${GLASS_GRIT} && hag < 1.5 && wh.w <= 0.0 && gr.x > 0.5 && U.sun.w < 1.5) {
        drag = 2.8; fall = 3.6; carry = 0.42 + 0.45 * fract(own * 17.0);
      }` : ''}
    }
    case 2 { drag = 3.0; fall = 0.9; gusty = 0.7; }
    case 3 { drag = 2.6; fall = 1.1; gusty = 1.4;${PLANT_MOTION ? `
      if (own > 0.98) { drag = 1.1; fall = 9.2; gusty = 0.25; }` : ''} }
    case 4 { drag = 3.0; fall = 9.0; gusty = 0.0; }
    case 5 { drag = 2.0; fall = -1.2; gusty = 0.8; }
    case 6 { drag = 0.6; fall = 0.0; gusty = 0.0; }
    case 7 { drag = 3.0; fall = 0.0; gusty = 0.3; }
    case 8 { drag = 2.5; fall = -3.2; gusty = 0.6; }
    case 9 { drag = 1.5; fall = -2.6; gusty = 0.5; }          // (-1.7 until round 2: the hot smoke rises faster)
    case 11 { drag = 2.3; fall = 0.55; gusty = 1.9; if (own >= 0.5 && own < 0.6667) { drag = 1.5; fall = 0.10; gusty = 1.2; } }       // (a dandelion's seed hardly falls at all)
    case 12 { drag = select(1.2, 0.8, own < 0.33); fall = select(select(-0.3, -1.0, own > 0.66), 1.5, own < 0.33); gusty = 0.6; }
    case 13 { drag = 0.15; fall = 0.0; gusty = 0.0; }
    case 14 { drag = 0.2; fall = 0.0; gusty = 0.1; }
    case 15 { drag = 2.0; fall = 0.7; gusty = 1.6; }
    default { drag = 1.5; fall = -2.2; gusty = 0.5; }
  }
  let higher = ${SAND_MOTION ? 'carry * (1.0 + min(max(hag, 0.0), 30.0) / 60.0)' : '1.0 + min(max(hag, 0.0), 30.0) / 60.0'};
  // (what rises of itself, flame and smoke and steam, leaps up where a power makes things light and is pressed flat
  // where it makes them heavy)
  var pullDown = fall * gr.x;
  if (fall < 0.0) { pullDown = fall * clamp(2.0 - gr.x, 0.15, 3.5); }
  var want = vec3f(wnd.x * higher, wnd.w - pullDown, wnd.y * higher);
  ${PLANT_MOTION ? `if (kind == 3) {
    if (own > 0.98) {
      want = vec3f(want.x * 0.36, want.y, want.z * 0.36);
    } else {
      // A leaf slips sideways as it falls, then stalls and tips back the other way: each leaf along its own heading
      // (until build 1145 every leaf in the world swung along x)
      let sway = 4.0 * abs(fract(pt.life * 0.92 + own * 7.0) - 0.5) - 1.0;
      let lh = vec2f(cos(own * 40.0), sin(own * 40.0));
      want += vec3f(1.8 * sway * lh.x, (0.5 - abs(sway)) * 1.5, 1.8 * sway * lh.y);
    }
  }` : ''}
  ${AIR_MOTION ? `// Neighbours ride the same rolls of air. A little individual flutter remains.
  // Three oscillations as before. Light flakes and leaves ride higher than grains.
  let airQ = q - U.drift.zw * 0.8;
  let gustRoll = min(dot(wnd.xy, wnd.xy) * 0.006, 2.6);
  let eddy = sin(airQ.y * 0.51 + pt.pos.y * 0.35 - time * 2.1 + own * 1.5);
  let toss = sin(airQ.x * 0.46 - airQ.y * 0.29 - time * 2.3 + own * 1.3);
  let flutter = cos(pt.pos.x * 0.33 - time * 1.9 + own * 6.28);
  // (the rolls toss things up a little more than down near the ground, where they tumble off it; higher up they toss
  // both ways alike: until build 1145 that lift held at every height, and leaves and petals climbed out of sight in a gale)
  want += vec3f(eddy * (1.0 + gustRoll), toss * (0.5 + gustRoll) + gustRoll * 0.48 * exp(-max(hag, 0.0) / 12.0), flutter + eddy * gustRoll) * gusty;` :
  'want += vec3f(sin(pt.pos.z * 0.31 + time * 1.7 + own * 6.28), sin(pt.pos.x * 0.27 + time * 1.3 + own * 12.6) * 0.5, cos(pt.pos.x * 0.33 - time * 1.9 + own * 3.1)) * gusty;'}
  // a petal in a storm is carried slower than the air itself moves (it tumbles and catches), is tossed up, and
  // swirls every which way: so a field's petals stay in the air, and in view, for a while
  if (kind == 11) {
    let ws = length(wnd.xy); let k = mix(1.0, 0.42, smoothstep(10.0, 40.0, ws));
    want = vec3f(want.x * k, want.y + smoothstep(8.0, 30.0, ws) * (1.2 + 2.2 * sin(time * 2.3 + own * 40.0 + pt.pos.x * 0.2)), want.z * k);
    want += vec3f(sin(time * 3.1 + own * 17.0 + pt.pos.z * 0.4), 0.0, cos(time * 2.7 + own * 29.0 + pt.pos.x * 0.4)) * min(ws * 0.12, 4.0);
  }
  // a fire's own plume: hot ground drives the air above it up, several metres a second over a big blaze; smoke,
  // embers and light things are drawn up it, and it bends over down wind as it climbs
  if (kind == 5 || kind == 8 || kind == 9 || kind == 10 || kind == 3 || kind == 11 || kind == 15) {
    let Tg = textureSampleLevel(tS, sLin, uv, 0.0).y;
    // (over white-hot ground the plume is twice as strong)
    if (Tg > 90.0) { want.y += (clamp((Tg - 90.0) * select(0.012, 0.005, kind == 8), 0.0, select(11.0, 4.0, kind == 8)) + clamp((Tg - 2500.0) * 0.002, 0.0, 12.0)) * exp(-max(hag, 0.0) / 30.0); }
  }
  // FIRE OUT: no flame and no ember lives in it
  var snuffed = false;
  if (kind == 5 || kind == 8) {
    for (var k = 0; k < 8; k++) { let b = U.brushes[k]; if (b.p.w == 2.0 && b.d.w > 2.5 && b.d.z > 0.0 && distance(q, b.p.xy) < b.p.z * 0.9) { snuffed = true; } }
  }
  // a ring of force throws what flies outward and up
  if (U.more.y > 0.0) { let sk = shockAt(q); want += vec3f(sk.x * 16.0, length(sk.xy) * 2.5, sk.y * 16.0); }
  // a sideways pull of gravity carries them along; inside a whirl they are held to its turning
  want += vec3f(gr.y, 0.0, gr.w) * 0.45;
  // in the middle of a gather that has been held a while, what flies is borne up to where the gathered mass hangs
  // (and sinks back to it from above): a ball of dust, leaves and spray over the heap
  // (and it draws what flies in from twice as far as it draws the ground, turning as it comes: gatherDraw; in the
  // middle what arrives hangs from the first, as a ball of its own, and ages a third as fast: the ball grows dense)
  var age = 1.0;
  if (U.sun.w > 1.5) {
    let gd = gatherDraw(q);
    want += vec3f(gd.x, 0.0, gd.y);
    // (each to its own place in the ball: gatherBall. The hang max(gc.y (0.5 + 0.5 own), gd.w (0.3 + 0.7 own)) until
    // build 1016: a slab with a flat top)
    let gb = gatherBall(q, own);
    want += vec3f(gb.x, 0.0, gb.y);
    let hang = gb.z;
    if (hang > 0.0) { want.y += clamp((hang - hag) * 1.5, -3.0, 7.0) + pullDown; age = 0.34; }
  }
  // a gravity field: made heavy, what flies is dragged down out of the air (twice the weight: 7 m/s; five times:
  // 28); made light, it rises a little and hangs
  if (U.sun.w > 0.5) { let fl = fieldAt(q); want.y -= select(fl * 1.8, fl * 7.0, fl > 0.0); }
  if (wh.w > 0.0) { drag = max(drag, 5.0); }
  // the black hole draws everything in its reach toward itself, faster the nearer, turning as it falls in
  var gone = false;
  let bh = U.extra[0];
  if (bh.w > 0.0) {
    let to = vec3f(bh.x, U.extra[1].y, bh.y) - pt.pos; let dist = length(to);
    if (dist < bh.z) {
      let k = 1.0 - dist / bh.z; let dirn = to / max(dist, 0.1);
      // falling in, faster the nearer; turning round it, ever faster close in: a disc that winds down into it
      let swirl = cross(vec3f(0.0, 1.0, 0.0), dirn);
      let vin = min(55.0, sqrt(18000.0 * max(1.0 / max(dist, 1.0) - 1.0 / bh.z, 0.0)));
      let vt = min(45.0, 250.0 / (dist + 3.0)) * smoothstep(0.0, 0.3, k);
      want = mix(want, dirn * (6.0 + 0.45 * vin) + swirl * vt, clamp(bh.w * (0.3 + k), 0.0, 1.0));
      drag = max(drag, 3.0 + 7.0 * k);
      gone = dist < U.extra[1].x * 1.3 + 0.4;
    }
  }
  var v = pt.vel + (want - pt.vel) * (1.0 - exp(-drag * dtp));
  if (kind == 6 || kind == 13 || kind == 14) { v.y -= G0 * gr.x * dtp; }
  // a petal that drifts into a fire, or over ground hot enough to burn it, shrivels and is gone
  var burntUp = false;
  // (leaves and dry grass likewise: over a fire they burn, they do not rise from it in a cloud)
  if (kind == 11 || kind == 3) { let s2 = textureSampleLevel(tS, sLin, uv, 0.0); burntUp = (s2.w > 0.12 || s2.y > 220.0) && hag < select(6.0, 14.0, kind == 3); }
  if (kind == 7) { let mm = textureSampleLevel(tM, sLin, uv, 0.0); v.y += ((sf.x + mm.z * (0.3 + 0.9 * own)) - pt.pos.y) * 5.0 * dtp - G0 * max(gr.x, 0.0) * dtp * step(mm.z, 0.5); }
  v += vec3f(gr.y, gr.z, gr.w) * dtp;
  var life = pt.life - dtp * age;
  // turned back, it goes back the way it came, at its old speed (smoke sinks into the fire, rain rises to the sky)
  var pos = pt.pos + v * dtp;
  if (tp.y > 0.3) { v = pt.vel; pos = pt.pos - pt.vel * baseDt() * min(tp.y, 1.0); life = pt.life - baseDt() * 1.5 * tp.y; }
  // through a doorway: what crosses one from its front, inside the oval, comes out of the other's front, turned as
  // the pair turns, its speed kept
  if (U.portal[0].w > 0.5 && (U.portal[1].z != 0.0 || U.portal[1].w != 0.0)) {
    let pa = portalPass(pt.pos, pos, v, 0.0); let pb = portalPass(pt.pos, pos, v, 1.0);
    if (pa.w > 0.5) { pos = pa.xyz; v = portalTurn(v, 0.0); } else if (pb.w > 0.5) { pos = pb.xyz; v = portalTurn(v, 1.0); }
  }
  if (gone || snuffed) { life = 0.0; }
  if (burntUp) { life = min(life, 0.25); }
  ${SAND_MOTION ? `// Predict contact on the patch already sampled. A grain gives up speed to the slope on each
  // hop, the wind can feed the next one. No hops in water, stopped or reversed time or across a doorway.
  if (kind == 1 && own <= ${GLASS_GRIT} && dtp > 0.0 && tp.y <= 0.3 && U.portal[0].w <= 0.0) {
    let floorY = sf.x + 0.02 + clamp(dot(bed.yz, pos.xz - q), -0.8, 0.8);
    if (pos.y < floorY) {
      let hit = max(dot(bed.yz, v.xz) - v.y, 0.0);
      let hop = min(2.3, hit * 0.36 + smoothstep(5.5, 15.0, length(wnd.xy)) * (0.6 + own));
      if (sf.y > 0.01 || hop < 0.42) { life = 0.0; }
      else {
        let roll = 0.65 * v.xz - bed.yz * min(hit, 2.0);
        v = vec3f(roll.x, dot(bed.yz, roll) + hop, roll.y); pos.y = floorY;
      }
    }
  } else ` : ''}if (pos.y < sf.x + 0.02) {
    if (kind == 3 || kind == 11 || kind == 15) {      // a leaf, a petal or a blade lies where it lands, drifts on water, and is picked up again by a strong wind
      pos.y = sf.x + 0.03;
      ${PLANT_MOTION ? `let wood = kind == 3 && own > 0.98;
      if (sf.y > 0.03) {
        v = vec3f(sf.z, 0.0, sf.w);
      } else if (wood && v.y < -3.5) {
        v = vec3f(v.x * 0.43, -v.y * 0.21, v.z * 0.43);
      } else if (length(wnd.xy) < select(select(7.0, 4.8, kind == 11), 18.0, wood)) {
        v = vec3f(0.0);
      } else { v.y = select(1.2, 0.5, wood); }` :
      'if (length(wnd.xy) < 7.0) { v = vec3f(sf.z, 0.0, sf.w) * step(0.05, sf.y); } else { v.y = 1.2; }'}
    }
    // A raindrop that lands bursts (from build 1058; until then it simply went out): on water about half of them,
    // on the ground a third, throw up a splash, a droplet that leaps a hand's breadth or two and falls back
    // (kind 14), so that rain is seen striking the pond and the land and not just ending above them. Not when time
    // runs back, when the rain rises to the sky.
    else if (kind == 4) {
      seed = pcg(seed ^ 0x9e3779b9u); let rs = f32(seed) / 4294967296.0;
      seed = pcg(seed); let ra = f32(seed) / 4294967296.0 * 6.2832; seed = pcg(seed); let rv = f32(seed) / 4294967296.0;
      if (tp.y <= 0.3 && rs < select(0.33, 0.55, sf.y > 0.02)) {
        pos.y = sf.x + 0.03; life = 0.6; pt.kind = 14.0 + own;
        v = vec3f(cos(ra) * (0.3 + 0.7 * rv) + v.x * 0.1, 1.2 + 1.7 * rv, sin(ra) * (0.3 + 0.7 * rv) + v.z * 0.1);
      } else { life = 0.0; }
    }
    // a spark of a bolt that comes down hard skips off the ground, slower each time, and dies glowing where it lies
    // (until build 1058 it slid along it at whatever speed it struck)
    else if (kind == 12 && own < 0.33 && v.y < -1.0) { pos.y = sf.x + 0.03; v = vec3f(v.x * 0.55, -v.y * 0.4, v.z * 0.55); }
    // a clod a strike threw up (from build 1062): it sinks in water; on the land it bounces lower and drags more than a
    // spark, then lies a moment where it stopped and is gone
    else if (kind == 13) {
      if (sf.y > 0.02) { life = 0.0; }
      else if (v.y < -1.5) { pos.y = sf.x + 0.03; v = vec3f(v.x * 0.45, -v.y * 0.3, v.z * 0.45); }
      else { pos.y = sf.x + 0.03; v = vec3f(0.0); life = min(life, 0.7); }
    }
    else if (kind == 14${IMPACTS ? ' || (kind == 7 && v.y < 0.0)' : ''}) { life = 0.0; }  // fallen spray is gone
    else if (kind == 7 || kind >= 8 || kind == 5) { pos.y = sf.x + 0.03; v.y = max(v.y, 0.0); }
    else { life = 0.0; }
  }
  if (distance(pos.xz, cam.xz) > 120.0) { life = 0.0; }
  pt.pos = pos; pt.vel = v; pt.life = life;
  parts[i] = pt;
  // count it, and how much of the picture its card covers, if it is in view
  if (life > 0.0) {
    let clip = U.viewProj * vec4f(pos, 1.0);
    if (clip.w > 0.3 && abs(clip.x) < clip.w * 1.05 && abs(clip.y) < clip.w * 1.05) {
      let lk = particleLook(kind, life${PLANT_MOTION ? ', own' : ''});
      let px = clamp(lk.size / (clip.w * U.cam.w), vec2f(lk.minPx), vec2f(lk.maxFrac * U.camDir.w));
      atomicAdd(&census[kind], 1u);
      atomicAdd(&census[16 + kind], u32(4.0 * px.x * px.y / (U.c1.w * U.camDir.w) * 65536.0));
    }
  }
}
`;

// ---------------------------------------------------------------------------------------------------------
// Flowers: their field's own stage, and the one that works out the flowers near the eye (see FLORA above).
// The field's own stage (every 4th frame). Petals are torn off by a hard wind (a breeze only sways them), by winds
// meeting, by a whirl, by gravity turned up, down or sideways, by fire and by running water; heat wilts and fire
// chars; a power's cold frosts them. Left alone they grow their petals back in a minute or two; scorched ones
// come back only where the ground is watered.
export const FLOWERS = /* wgsl */`
${SIM_COMMON}
${FLORA}
@group(1) @binding(0) var tB : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tWind : texture_2d<f32>;
@group(1) @binding(3) var tGrav : texture_2d<f32>;
@group(1) @binding(4) var tV : texture_2d<f32>;
@group(1) @binding(5) var tH : texture_2d<f32>;
@group(1) @binding(6) var tKind : texture_2d<f32>;       // which kind of flower grows here (from the map)
@group(1) @binding(7) var tOrig : texture_2d<f32>;       // as the map was built: z how thickly flowers grew, w how tall the grass grew
@group(1) @binding(8) var tGr : texture_2d<f32>;         // grass: x how tall it stands now 0..1; y how overgrown 0..1 (Bloom's Overgrowth)
@group(1) @binding(9) var sLin : sampler;
@group(1) @binding(10) var oB : texture_storage_2d<rgba16float, write>;
@group(1) @binding(11) var oGr : texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let n = i32(U.a.w); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let q = cellPos(p);
  let b0 = textureLoad(tB, p, 0);
  let g0v = textureLoad(tGr, p, 0); let g0 = g0v.x; let ov0 = g0v.y;
  let orig = textureLoad(tOrig, p, 0);
  // bloom grows flowers and grass wherever it is cast, on any ground but open water (sand, rock, snow, ice, a dry lake,
  // burnt ground, a street); its rim wanders (a noise some 20 m across lets it in further here, less there)
  var bloom = 0.0;
  // (its noises in world metres, on FLORA's integer hash: they stay put as the window moves, with no seam anywhere)
  let wq = q + U.world.xy;
  if (U.more.z > 0.0) { bloom = growAt(q); if (bloom > 0.0) { bloom *= smoothstep(0.0, 0.3, bloom + (flNoise(wq / 19.0, 33u) - 0.5) * 0.45); } }
  let tq = timeAt(q); TS = tq.x;
  // (most of the map grows neither flowers nor grass, and nothing is making them grow there: nothing to work out)
  if (b0.x <= 0.004 && g0 <= 0.004 && ov0 <= 0.004 && bloom <= 0.0 && orig.w <= 0.0 && orig.z <= 0.0 && tq.y <= 0.0) { textureStore(oB, p, vec4f(0.0)); textureStore(oGr, p, vec4f(0.0)); return; }
  let dt = stepDt(); let uv = (vec2f(p) + 0.5) / f32(n);
  let s = textureLoad(tS, p, 0);            // wetness, temperature, fuel, fire
  let v = textureLoad(tV, p, 0);            // water velocity x, z, ice, depth
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0);
  let pw = powerWind(q, wF.xy); let wh = whirlAt(q, 1.0);
  let u = length(pw.v + wh.xy);
  let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
  var grow = b0.x; var petals = b0.y; var scorch = b0.z; var frost = b0.w; var grass = g0; var over = ov0;
  if (grow <= 0.004) { petals = 1.0; scorch = 0.0; frost = 0.0; }

  // ---- what tears petals off (share of a full head per second)
  let hold = floraHold(i32(textureLoad(tKind, p, 0).r * 255.0 + 0.5));
  var tear = max(u - hold.x, 0.0) * hold.y + pw.clash * 0.05 + wh.z * 0.03;
  tear += lightAt(q).x * 0.8 + max(heavyAt(q).x - 0.3, 0.0) * 0.7 + length(gr.yw) * 0.02;
  let bh = U.extra[0];
  var rip = 0.0;
  if (bh.w > 0.0) { tear += bh.w * clamp(1.0 - distance(q, bh.xy) / max(bh.z, 1.0), 0.0, 1.0) * 3.0; rip = holeRip(q); }
  tear += s.w * 3.0 + smoothstep(0.2, 0.6, v.w) * (0.1 + length(v.xy) * 0.2);
  tear += smoothstep(0.6, 1.0, frost) * 0.06;                     // frost-bitten, they drop them one by one
  ${IMPACTS ? `let shock = shockAt(q).z;
  tear += shock * 3.0;` : 'if (U.more.y > 0.0) { tear += shockAt(q).z * 3.0; }'}             // a ring of force
  petals = max(petals - tear * dt, 0.0);

  // ---- heat: hot air wilts and dries them (as far as a half); fire and flame heat char them
  if (scorch < 0.5) { scorch = min(scorch + smoothstep(55.0, 120.0, s.y) * dt * 0.25, 0.5); }
  scorch = min(scorch + (s.w * 1.6 + smoothstep(220.0, 420.0, s.y) * 0.8) * dt, 1.0);
  // ---- cold: they are hardened to their own climate, not to a power's cold
  let Tamb = max(U.b.y - U.b.z * max(textureLoad(tH, p, 0).r, 0.0), -40.0);
  let bite = min(0.5, Tamb - 8.0);
  frost = clamp(frost + (smoothstep(bite, bite - 14.0, s.y) * 0.9 - smoothstep(bite, bite + 4.0, s.y) * 0.07) * dt, 0.0, 1.0);
  frost = max(frost, smoothstep(0.03, 0.25, v.z) * (1.0 - smoothstep(0.0, 0.05, bloom)));   // under ice (not while bloom works there)

  // ---- left in peace they come back
  let calm = step(tear, 0.001) * (1.0 - smoothstep(0.25, 0.5, scorch)) * (1.0 - smoothstep(0.2, 0.5, frost));
  petals = min(petals + calm * dt / hold.z, 1.0);
  let cool = step(s.y, 50.0) * (1.0 - step(0.02, s.w));
  scorch = max(scorch - cool * dt * (0.05 * s.x + 0.004 * step(scorch, 0.5)), 0.0);
  // ---- a gale tears whole flowers out (they fly as petals); the black hole tears them out by the roots
  // (and so does a gather held until it pulls past 45 m/s2: over a few seconds the meadow round it is stripped)
  let dragged = max(length(gr.yw) - 45.0, 0.0) * 0.012;
  grow = max(grow - (rip * 1.1 + max(u - 30.0, 0.0) * 0.008 + dragged) * dt, 0.0);

  // ---- grass: as tall as the map grew it, and it grows back toward that (slowly) when nothing is at it; a hard
  // wind mows it (the blades fly), fire burns it down, and the black hole tears it out
  let soil = (1.0 - smoothstep(0.05, 0.3, v.w + v.z)) * step(0.02, s.z + orig.w + bloom);
  let gLoss = (max(u - 15.0, 0.0) * 0.008 * (1.0 - 0.5 * s.x) + s.w * 0.6 + rip * 1.5 + dragged${IMPACTS ? ' + shock * 0.85 * grass' : ''}) * dt;
  grass -= gLoss;
  // (overgrowth goes with the grass that carries it, twice as fast: what is mown, burnt or torn out regrows ordinary)
  over = max(over - gLoss * 2.0, 0.0);
  grass += (orig.w - grass) * step(grass, orig.w) * calm * soil * dt / 150.0;
  // (and the flowers the map grew come back too, as slowly)
  grow += (orig.z - grow) * step(grow, orig.z) * calm * soil * dt / 150.0;

  // ---- bloom: flowers spring up and open, thick, with all their petals; the grass grows tall and dense. It is the
  // power's doing, not the weather's: cold, heat, dry ground, snow and ice do not hold it back (only a fire burning
  // there, and open water). Not one even carpet: as a meadow grows, in patches thicker and thinner, the grass taller
  // here and shorter there, a few gaps (two noises, some 9 m and 35 m across)
  if (bloom > 0.0) {
    let open = 1.0 - smoothstep(0.05, 0.3, v.w);
    let thrive = (1.0 + 0.6 * s.x) * (1.0 - smoothstep(0.02, 0.1, s.w));
    let k = min(1.0, dt * bloom * 3.5 * thrive) * open;
    let pn = flNoise(wq / 9.0, 30u) * 0.55 + flNoise(wq / 35.0, 31u) * 0.45;
    // (in its fullest patches past what any meadow of the map holds (1): a carpet of flowers, painted as one from afar)
    grow = mix(grow, max(grow, max(orig.z, 0.5 + 0.9 * smoothstep(0.2, 0.75, pn))), k);
    // (knee to waist high, as a meadow's: at the top of its range (over 0.55) grass stands head high with pale seed
    // heads, the prairie's tallest; grown so over a whole area it read from above as a pale disc, and from the
    // ground as a wall the flowers were lost in)
    grass = mix(grass, max(grass, 0.28 + 0.34 * smoothstep(0.15, 0.8, 1.0 - pn * 0.7 - flNoise(wq / 5.0, 32u) * 0.3)), k * 0.8);
    petals = mix(petals, 1.0, k); scorch = scorch * (1.0 - k); frost = frost * (1.0 - k);
    // Overgrowth (round 3: the owner, "taller grass"): under its front the grass rises past anything a map grows, full
    // in under two seconds (the grass stage makes canes of it up to some 4 m), thickest where the meadow's own noise
    // is; not on open water, and not while it still burns
    let ov = overAt(q) * open * (1.0 - smoothstep(0.02, 0.1, s.w));
    if (ov > 0.0) {
      over = min(1.0, over + dt * ov * (0.45 + 0.35 * pn));
      grass = mix(grass, 1.0, min(1.0, dt * ov * 2.0));
    }
  }
  // ---- what bloom grew past the map's own, in ground below freezing, once bloom has let go: the frost takes it
  // (a snowfield's flowers are bitten within half a minute and die back over a few minutes to what the map had)
  if (bloom <= 0.0 && s.y < 0.0 && grow > orig.z + 0.02) {
    // (it must outrun the thaw above, which takes 0.07 a second off the frost wherever the ground is warmer than
    // the climate's own bite, as a snowfield's is: else the frost sat at 0.007 and the flowers stayed for good)
    frost = min(frost + dt * (0.05 + 0.07 * smoothstep(bite, bite + 4.0, s.y)), 1.0);
    grow -= (grow - orig.z) * dt * 0.01 * frost; grass -= max(grass - orig.w, 0.0) * dt * 0.01 * frost;
    over -= over * dt * 0.01 * frost;
  }
  // ---- rewind: flowers and grass go back to how they were when the map was made
  if (tq.y > 0.0) {
    let k = min(1.0, baseDt() * tq.y * 1.2);
    // (and only where nothing burns now: grass given back to a burning cell was fuel for the flames it was undoing)
    let kg = k * (1.0 - smoothstep(0.01, 0.05, s.w));
    grow = mix(grow, orig.z, kg); grass = mix(grass, orig.w, kg); over *= 1.0 - k;
    petals = mix(petals, 1.0, k); scorch *= 1.0 - k; frost *= 1.0 - k;
  }
  grass = clamp(grass, 0.0, 1.0);
  over = clamp(min(over, grass * 4.0), 0.0, 1.0);
  textureStore(oGr, p, vec4f(dither16(grass, cellRand(p, 64u)), dither16(over, cellRand(p, 65u)), 0.0, 0.0));
  if (grow <= 0.004) { textureStore(oB, p, vec4f(0.0)); return; }
  textureStore(oB, p, vec4f(dither16(grow, cellRand(p, 60u)), dither16(petals, cellRand(p, 61u)), dither16(scorch, cellRand(p, 62u)), dither16(frost, cellRand(p, 63u))));
}
`;
// What the village lays on the land near the eye (look-5): the nearest of its ground rows (as the village code
// writes them for the picture, in window coordinates: see FIELDS in wgsl/folk.js), so that tall grass and small
// flowers keep off its yards, paths and crops, wheat stands even and straw-coloured, and pasture is grazed short.
// The rows buffer: [count, -, -, -], then per row x, z, yaw, kind | half length (along yaw), half width, its own
// number, how strongly 0..1 (Sim.setVillageRows picks at most 64, the nearest first; count 0 when the test is off).
// villageAt(q) -> x: bare 0..1 (a yard, a path or a crop: nothing grows), y: wheat 0..1, z: pasture 0..1.
// (vHash, vNoise and the mott are copies of FIELDS' own, so the grass's edge follows the painted one.)
// (all: every row uploaded, for the grass's far rings; otherwise only those near the eye, which come first)
const VILLAGE_ROWS = (binding, all = false) => /* wgsl */`
@group(1) @binding(${binding}) var<storage, read_write> vRows : array<vec4f>;
const V_ROWS = 64u;
fn vHash(p : vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn vNoise(p : vec2f) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(vHash(i), vHash(i + vec2f(1.0, 0.0)), u.x), mix(vHash(i + vec2f(0.0, 1.0)), vHash(i + vec2f(1.0, 1.0)), u.x), u.y);
}
fn villageAt(q : vec2f) -> vec3f {
  var r = vec3f(0.0);
  let n = min(u32(max(vRows[0].${all ? 'y' : 'x'}, 0.0)), V_ROWS);
  var mott = -1.0;
  for (var i = 0u; i < n; i++) {
    let g0 = vRows[1u + 2u * i]; let g1 = vRows[2u + 2u * i];
    let d = q - g0.xy;
    // (a circle round the rectangle and its soft rim first: most rows are far from most clumps)
    let rad = g1.x + g1.y + 1.0;
    if (dot(d, d) > rad * rad) { continue; }
    let c = cos(g0.z); let s = sin(g0.z);
    let loc = vec2f(c * d.x + s * d.y, c * d.y - s * d.x);      // along, across (m, from the middle)
    let kind = i32(g0.w + 0.5);
    let inside = min(g1.x - abs(loc.x), g1.y - abs(loc.y));
    if (inside < -0.8 && kind != 6) { continue; }
    if (mott < 0.0) { let wl = q + U.world.xy; mott = vNoise(wl * 0.35) * 0.6 + vNoise(wl * 1.3) * 0.4; }
    let str = clamp(g1.w, 0.0, 1.0);
    if (kind == 6) {
      // trodden ground round the houses: a rough round patch, thinning out at its rim (as FIELDS paints it)
      let e = length(vec2f(loc.x / max(g1.x, 0.1), loc.y / max(g1.y, 0.1)));
      if (e > 1.05) { continue; }
      let a = (1.0 - smoothstep(0.45 + 0.25 * mott, 1.05, e)) * smoothstep(0.2, 0.55, mott + 0.25 * (1.0 - e));
      r.x = max(r.x, smoothstep(0.1, 0.6, a) * str);
      continue;
    }
    // a soft edge about a metre wide, broken by the mott
    let w = smoothstep(-0.5, 0.5, inside + (mott - 0.5) * 0.8) * str;
    if (kind == 1) { r.y = max(r.y, w); } else if (kind == 4) { r.z = max(r.z, w); } else { r.x = max(r.x, w); }
  }
  return r;
}
`;
// The flowers near the eye, one by one: a square of cells that follows the camera (a little ahead of it), each cell
// with one clump whose place within the cell, size and colours follow from the cell's own number. Every frame this
// stage reads the fields at each clump's foot once and writes what the picture needs to draw it: where it stands,
// how it leans in the wind (waves pass over the field), how many petals it has, and whether it is scorched,
// frosted, flattened, lifted or on fire. Cells are stored tile by tile (16 x 16 cells) so that the picture can
// leave out the tiles that are out of view or grow nothing.
//   a: x, y, z of its foot; size (0: no flower here)      b: lean x, z (share of its height); flattened 0..1; in the light 0..1
//   c: petals 0..1; scorched 0..1; frosted 0..1; on fire   d: where its first and second colours end; its own number; how weightless
// (One piece of code makes both stages: the small flowers' square, and the giants' wider square of bigger cells.)
const flowersNear = giant => /* wgsl */`
${SIM_COMMON}
${FLORA}
struct Flower { a : vec4f, b : vec4f, c : vec4f, d : vec4f }
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tB : texture_2d<f32>;
@group(1) @binding(2) var tS : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tGrav : texture_2d<f32>;
@group(1) @binding(5) var tE : texture_2d<f32>;
@group(1) @binding(6) var tM : texture_2d<f32>;
@group(1) @binding(7) var tSh : texture_2d<f32>;
@group(1) @binding(8) var tV : texture_2d<f32>;
@group(1) @binding(9) var tKind : texture_2d<f32>;       // which kind of flower grows where (from the map)
@group(1) @binding(10) var tGr : texture_2d<f32>;        // grass: how tall it stands now (the grass stage's)
@group(1) @binding(11) var sLin : sampler;
@group(1) @binding(12) var<storage, read_write> flowers : array<Flower>;
${giant ? '' : VILLAGE_ROWS(13)}
const GRID = ${giant ? GIANT_GRID : FLORA_GRID};
const TILE = ${giant ? GIANT_TILE : FLORA_TILE};
const SEED = ${giant ? 20 : 0}u;
fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let c = vec2i(id.xy);
  if (c.x >= GRID || c.y >= GRID) { return; }
  let slot = ((c.y / TILE) * (GRID / TILE) + c.x / TILE) * TILE * TILE + (c.y % TILE) * TILE + (c.x % TILE);
  var o : Flower; o.a = vec4f(0.0); o.b = vec4f(0.0); o.c = vec4f(0.0); o.d = vec4f(0.0);
  let sq = ${giant ? 'U.flora2' : 'U.flora'};
  let g = vec2i(i32(sq.x), i32(sq.y)) + c;                  // which cell of the whole map's lattice of flower cells
  let cs = sq.z; let size = U.a.z * U.a.w;
  let gw = g + vec2i(round(U.world.xy / cs));               // (the same cell of the world wherever the window is)
  let r1 = flHash(gw, 11u + SEED); let r2 = flHash(gw, 12u + SEED); let r3 = flHash(gw, 13u + SEED); let r4 = flHash(gw, 14u + SEED);
  let q = (vec2f(g) + vec2f(0.1 + 0.8 * r1, 0.1 + 0.8 * r2)) * cs;
  let uv = q / size;
  if (q.x <= 0.0 || q.y <= 0.0 || q.x >= size || q.y >= size) { flowers[slot] = o; return; }
  // (the small flowers keep off a village's yards, paths and crops; they grow on in its pastures)
  ${giant ? '' : 'let vil = villageAt(q); let bare = max(vil.x, vil.y); if (bare >= 0.999) { flowers[slot] = o; return; }'}
  // this square is for the small flowers, or for the giants: the other kind is left to the other square
  let kind = i32(textureLoad(tKind, clamp(vec2i(q / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1)), 0).r * 255.0 + 0.5);
  if (${giant ? 'kind == 0' : 'kind != 0'}) { flowers[slot] = o; return; }
  let b = textureSampleLevel(tB, sLin, uv, 0.0);
  // the thicker they grow here, the likelier this cell has one (the giants: from about half thickness up, every cell;
  // the small flowers stay sparse even where they grow thickest, the grass between them shows)
  if (${giant ? 'smoothstep(0.0, 0.45, b.x)' : 'b.x * 0.5'} <= 0.01 + 0.98 * r3) { flowers[slot] = o; return; }
  let s = textureSampleLevel(tS, sLin, uv, 0.0);
  let e = textureSampleLevel(tE, sLin, uv, 0.0);
  let v = textureSampleLevel(tV, sLin, uv, 0.0);
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0);
  let pw = powerWind(q, wF.xy); let wh = whirlAt(q, 1.0);
  let wnd = pw.v + wh.xy;
  let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
  let mm = textureSampleLevel(tM, sLin, uv, 0.0);
  let sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  let h = bil(tH, q).r;
  // they fade out toward the rim of the square (beyond it the picture paints them on the ground)
  let mid = (vec2f(f32(sq.x), f32(sq.y)) + f32(GRID) * 0.5) * cs;
  // (a round rim, not the square's: a square edge of tall clumps showed as a patch that moved with the eye)
  let rim = sq.w - distance(q, mid);
  var scale = (${giant ? '0.82 + 0.36' : '0.72 + 0.6'} * r4) * (0.6 + 0.4 * smoothstep(0.0, 0.6, b.x)) * smoothstep(${giant ? '0.5, 14.0' : '0.3, 7.0'}, rim);
  // (nothing stands on the face of a rock wall the earth power drew up, or down in a chasm it opened)
  scale *= 1.0 - smoothstep(1.5, 3.0, abs(e.y));
  scale *= (1.0 - e.w) * (1.0 - smoothstep(${giant ? '0.7, 1.8' : '0.08, 0.4'}, v.w + v.z * smoothstep(0.5, 0.9, b.w)));    // torn out; under water, or ice that has frost-bitten them
  ${giant ? '' : 'scale *= 1.0 - bare;'}
  if (scale <= 0.02) { flowers[slot] = o; return; }
  // pulled out by the lift, they hang at their own height; pressed by heavy gravity they lie flat while it lasts, and after
  let hang = mm.z * smoothstep(0.05, 0.5, e.z) * (0.2 + 0.5 * r4);
  let heavy = heavyAt(q).x;
  let flat = clamp(e.z + heavy * 0.7, 0.0, 1.0);
  // (a tall stem is stiffer for its height than a small flower's: a sunflower sways, it does not lie down in a breeze)
  var stiff = 1.0; if (kind == 1) { stiff = 0.62; } else if (kind == 2) { stiff = 0.55; } else if (kind == 3) { stiff = 0.34; }
  // (a sideways pull of gravity lays them over toward it: at 34 m/s2 well over, past 60 flat along the ground)
  let lean = floraLeanNear(q + U.world.xy, wnd, U.drift.xy) * stiff + pullLean(gr);
  let y = h + hang;
  let lit = (1.0 - smoothstep(0.0, 1.4, sh.x - (y + ${giant ? '1.2' : '0.3'}))) * (1.0 - 0.5 * smoothstep(0.0, 1.5, sh.w - y));
  let tone = floraTone(q + U.world.xy);
  o.a = vec4f(q.x, y, q.y, scale);
  o.b = vec4f(lean, flat, lit);
  o.c = vec4f(b.y, b.z, b.w, s.w);
  o.d = vec4f(tone, f32(kind) + r4 * 0.99, clamp(1.0 - gr.x, -1.0, 2.5));         // (its kind, and after the point its own number)
  flowers[slot] = o;
}
`;
export const FLOWERS_NEAR = flowersNear(false), GIANTS_NEAR = flowersNear(true);

// Tall grass near the eye, clump by clump, written in the same form as the flowers (so the picture draws it with
// the same code): every cell of the square has a clump where the map grows grass. Its height comes from the map,
// what is left of it from the fuel on the ground (a fire burns it down to black stubble), its lean from the wind
// passing over in waves (the same waves the flowers lean in), and round the player's feet it is pushed aside.
//   a: x, y, z of its foot; height in m (0: none)       b: lean x, z (share of its height); flattened 0..1; in the light 0..1
//   c: -, charred 0..1, -, on fire                      d: how dry (straw) or green 0..1; -; 4 + its own number; how weightless
// (far: undefined for the clumps near the eye, or 0, 1: which ring of GRASS_FAR)
function grassStage(far) {
  const near = far === undefined, R = near ? null : GRASS_FAR[far];
  return /* wgsl */`
${SIM_COMMON}
${FLORA}
struct Flower { a : vec4f, b : vec4f, c : vec4f, d : vec4f }
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tS : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var tGrav : texture_2d<f32>;
@group(1) @binding(5) var tE : texture_2d<f32>;
@group(1) @binding(6) var tM : texture_2d<f32>;
@group(1) @binding(7) var tSh : texture_2d<f32>;
@group(1) @binding(8) var tV : texture_2d<f32>;
@group(1) @binding(9) var tKind : texture_2d<f32>;       // x: kind of flower; y: how tall grass grows here 0..1 (from the map)
@group(1) @binding(10) var tGr : texture_2d<f32>;        // grass: how tall it stands now 0..1 (it grows, is mowed and burnt)
${near ? '@group(1) @binding(11) var tFi : texture_2d<f32>;        // the fine window round the player: w where the grass has been brushed aside' : ''}
@group(1) @binding(${near ? 12 : 11}) var sLin : sampler;
@group(1) @binding(${near ? 13 : 12}) var<storage, read_write> grass : array<Flower>;
${VILLAGE_ROWS(near ? 14 : 13, !near)}
const GRID = ${near ? GRASS_GRID : R.grid};
const TILE = ${near ? GRASS_TILE : R.tile};
fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let c = vec2i(id.xy);
  if (c.x >= GRID || c.y >= GRID) { return; }
  let slot = ((c.y / TILE) * (GRID / TILE) + c.x / TILE) * TILE * TILE + (c.y % TILE) * TILE + (c.x % TILE);
  var o : Flower; o.a = vec4f(0.0); o.b = vec4f(0.0); o.c = vec4f(0.0); o.d = vec4f(0.0);
  let sq = ${near ? 'U.flora3' : `vec4f(U.flora4[${far * 2}].xy, ${R.cell}, U.flora4[${far * 2 + 1}].w)`};
  let g = vec2i(i32(sq.x), i32(sq.y)) + c;
  let cs = sq.z; let size = U.a.z * U.a.w;
  let gw = g + vec2i(round(U.world.xy / cs));
  ${near ? 'let r1 = flHash(gw, 51u); let r2 = flHash(gw, 52u); let r3 = flHash(gw, 53u); let r4 = flHash(gw, 54u);'
    : `let k0 = ${71 + far * 8}u; let r1 = flHash(gw, k0); let r2 = flHash(gw, k0 + 1u); let r3 = flHash(gw, k0 + 2u); let r4 = flHash(gw, k0 + 3u);
  let hole = U.flora4[${far * 2 + 1}];`}
  let q = (vec2f(g) + vec2f(r1, r2)) * cs;
  let uv = q / size;
  if (q.x <= 0.0 || q.y <= 0.0 || q.x >= size || q.y >= size) { grass[slot] = o; return; }
  ${near ? '' : `// (well inside the finer grass, or past this ring's own rim: none, and nothing is read)
  if (hole.z - distance(q, hole.xy) >= ${far ? '22.0' : '9.0'} || distance(q, U.flora4[${far * 2}].zw) >= sq.w) { grass[slot] = o; return; }`}
  // a village's yards, paths and crops have none; its wheat stands in every cell, even and straw-coloured, and its
  // pastures are grazed short
  let vil = villageAt(q);
  if (vil.x >= 0.999) { grass[slot] = o; return; }
  let gS = textureSampleLevel(tGr, sLin, uv, 0.0);
  let tallHere = gS.x;            // (the grass as it stands now: grown, mowed, burnt)
  let over = gS.y;                // (how far Bloom's Overgrowth has raised it past the map's own: canes up to some 4 m)
  // (thin only where it is very short: everywhere else every cell has its clump. Overgrown, a third of the clumps go:
  // each cane covers some five times the pixels of a meadow's blade, and the phone pays for the pixels)
  if (max(smoothstep(0.02, 0.10, tallHere), vil.y) <= r3 || r3 < 0.32 * smoothstep(0.35, 0.9, over)) { grass[slot] = o; return; }
  let s = textureSampleLevel(tS, sLin, uv, 0.0);
  let x = textureSampleLevel(tX, sLin, uv, 0.0);
  let e = textureSampleLevel(tE, sLin, uv, 0.0);
  let v = textureSampleLevel(tV, sLin, uv, 0.0);
  let wF = textureSampleLevel(tWind, sLin, uv, 0.0);
  let pw = powerWind(q, wF.xy); let wh = whirlAt(q, 1.0);
  let wnd = pw.v + wh.xy;
  let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
  let mm = textureSampleLevel(tM, sLin, uv, 0.0);
  let sh = textureSampleLevel(tSh, sLin, uv, 0.0);
  let h = bil(tH, q).r;
  // (a round rim, not the square's: a square edge of tall clumps showed as a patch that moved with the eye; and its
  // middle goes smoothly with the eye, not in steps with the square's tiles: a step made the whole rim jump)
  let mid = ${near ? 'U.flora4[1].xy' : `U.flora4[${far * 2}].zw`};
  let rim = sq.w - distance(q, mid);
  ${near ? 'let grow = smoothstep(0.3, 9.0, rim);'
    : `// (a ring: its tufts grow in where the finer grass inside it shrinks away, and shrink away at its own rim, so that
  // nowhere is there a line where one gives way to the other)
  let rimIn = hole.z - distance(q, hole.xy);
  let grow = smoothstep(0.5, ${far ? '50.0' : '22.0'}, rim) * (1.0 - smoothstep(${far ? '4.0, 22.0' : '2.0, 9.0'}, rimIn)) * ${R.lift};`}
  // what the fire has left of it: burnt, it is stubble
  let alive = smoothstep(0.012, 0.10, s.z);
  var tall = mix(0.20 + 1.45 * tallHere + 2.6 * over, 0.8 * (0.94 + 0.12 * r1) / (0.72 + 0.56 * r4), vil.y) * (0.72 + 0.56 * r4) * (0.22 + 0.78 * alive) * grow;
  tall *= (1.0 - vil.x) * (1.0 - 0.85 * vil.z);
  tall *= 1.0 - smoothstep(1.5, 3.0, abs(e.y));
  tall *= (1.0 - e.w) * (1.0 - smoothstep(0.35, 1.1, v.w + v.z));   // torn out by the black hole; under water or ice
  if (tall <= 0.03) { grass[slot] = o; return; }
  ${near ? '' : `// (none on a cliff: seen from afar, tufts standing out of a rock face were all one saw of it; the ground is
  // painted as grass only up to the same steepness)
  let steep = length(vec2f(bil(tH, q + vec2f(cs, 0.0)).r - h, bil(tH, q + vec2f(0.0, cs)).r - h)) / cs;
  tall *= 1.0 - smoothstep(0.7, 1.3, steep);
  if (tall <= 0.03) { grass[slot] = o; return; }`}
  let hang = mm.z * smoothstep(0.05, 0.5, e.z) * (0.2 + 0.5 * r4);
  var flat = clamp(e.z + heavyAt(q).x * 0.7, 0.0, 1.0);
  var lean = floraLeanNear(q + U.world.xy, wnd, U.drift.xy) * 0.9 + pullLean(gr);
${near ? `  // round the player's feet it is pushed aside and trodden down a little
  let away = q - U.foot.xy; let da = length(away);
  // (wider in overgrowth: the player walks in a green lane through canes over their head)
  let part = 1.25 + 1.1 * over;
  if (da < part) { let k = 1.0 - da / part; lean += away / max(da, 0.05) * k * 0.9; flat = max(flat, k * 0.45); }
  // where the player has walked, it stays bent for a minute and more: a trail through the grass. And it stays parted to
  // both sides: the slope of the brushed value points across the trail, so each clump leans away from the middle, as it
  // was pushed when the player went by (the idea from Bonkahe/DetailEnviromentInteractions, MIT; no code taken).
  // (slopes from both neighbours, so a clump on the middle is not pushed to one side; faded in by the slope's size, so the
  // flat middle, the rim and the slow fade along the trail give no direction; within the feet's reach the push round the
  // feet has it alone, so standing still changes nothing; not on the window's last texels, whose neighbours wrap round)
  let fc = vec2i(floor(q / ${FINE_CELL})); let fo = vec2i(U.fine.xy);
  if (all(fc >= fo) && all(fc < fo + vec2i(${FINE_N}))) {
    let fw = ((fc % ${FINE_N}) + ${FINE_N}) % ${FINE_N};
    let tr = textureLoad(tFi, fw, 0).w;
    flat = max(flat, 0.6 * tr); lean *= 1.0 - 0.5 * tr;
    if (tr > 0.0 && da > 0.9 && all(fc > fo) && all(fc < fo + vec2i(${FINE_N - 1}))) {
      let tL = textureLoad(tFi, (fw + vec2i(${FINE_N - 1}, 0)) % ${FINE_N}, 0).w; let tR = textureLoad(tFi, (fw + vec2i(1, 0)) % ${FINE_N}, 0).w;
      let tD = textureLoad(tFi, (fw + vec2i(0, ${FINE_N - 1})) % ${FINE_N}, 0).w; let tU = textureLoad(tFi, (fw + vec2i(0, 1)) % ${FINE_N}, 0).w;
      let sl = 0.5 * vec2f(tR - tL, tU - tD); let sll = length(sl);
      lean -= sl / max(sll, 0.001) * (smoothstep(0.02, 0.15, sll) * tr * 0.8 * smoothstep(0.9, 1.25, da));
    }
  }
` : ''}
  let y = h + hang;
  let lit = (1.0 - smoothstep(0.0, 1.4, sh.x - (y + 0.5))) * (1.0 - 0.5 * smoothstep(0.0, 1.5, sh.w - y));
  // broad swathes of greener and of drier, straw-coloured grass
  // (golden on the crests, green down in the swales where the damp gathers)
  let gq = q + U.world.xy;
  var dry = clamp(0.42 + (flNoise(gq / 173.0, 57u) - 0.5) * 0.7 + (flNoise(gq / 31.0, 55u) - 0.5) * 0.30 + (flNoise(gq / 7.0, 56u) - 0.5) * 0.12 + (r3 - 0.5) * 0.25 + clamp((h - sh.z) * 0.08, -0.25, 0.25), 0.0, 1.0);   // (as the ground is painted: see painted.js)
  dry = mix(dry, 0.06 + 0.12 * r3, 0.85 * over);           // (overgrowth is lush and dark green)
  dry = mix(dry, 0.9 + 0.1 * r3, vil.y);
  o.a = vec4f(q.x, y, q.y, tall);
  o.b = vec4f(lean, flat, lit);
  o.c = vec4f(1.0, clamp(x.x, 0.0, 1.0), 0.0, s.w);
  o.d = vec4f(dry, max(smoothstep(0.55, 0.95, tallHere) * (1.0 - over), vil.y), ${GRASS_KIND}.0 + r4 * 0.99, clamp(1.0 - gr.x, -1.0, 2.5));      // (no pale seed heads on overgrowth)
  grass[slot] = o;
}
`;
}
export const GRASS_NEAR = grassStage();
export const GRASS_RING = [grassStage(0), grassStage(1)];

// ---------------------------------------------------------------------------------------------------------
// The air above: a box of cells holding water vapour, cloud water, smoke, and how much sunlight reaches each cell.
// It spans twice the map's width (so there is sky beyond the shore), in 24 layers of 80 m.
//   C  rgba16 (3D: x, z, layer)  vapour, cloud, smoke, sunlight 0..1
// Vapour comes off water and wet ground (much more where water boils); it is carried by the wind, rises over
// heat, and turns to cloud where the air is too cold to hold it. Cloud that grows heavy rains out.
export const CLOUD_COMMON = /* wgsl */`
const LAYER = 80.0;        // metres per layer
const LAYERS = 24.0;
// Map position (metres) of a cell of the box.
fn boxOrigin() -> f32 { return -0.5 * U.a.z * U.a.w; }
fn boxSize() -> f32 { return 2.0 * U.a.z * U.a.w; }
// How much vapour the air can hold at a height (arbitrary units: 1 at sea level).
fn holds(y : f32) -> f32 { return exp(-y / 520.0); }
// Rain being called down over a spot, 0..1: the sky's one call (round U.rainAt.xy), and the four in U.storms, each full over
// the inner half of its area and nothing at its rim; where they overlap, the strongest.
fn rainCalled(q : vec2f) -> f32 {
  let a = U.storms[0]; let b = U.storms[1]; let c = U.storms[2]; let e = U.storms[3];
  return max(max(U.sky.z * falloff(distance(q, U.rainAt.xy), U.sky.w), max(a.w * areaOf(distance(q, a.xy), a.z), e.w * areaOf(distance(q, e.xy), e.z))),
             max(b.w * areaOf(distance(q, b.xy), b.z), c.w * areaOf(distance(q, c.xy), c.z)));
}
fn hash31(q : vec3f) -> f32 { return fract(sin(dot(q, vec3f(127.1, 311.7, 74.7))) * 43758.5453); }
fn vnoise3(q : vec3f) -> f32 {
  let i = floor(q); let f = q - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3f(1.0, 0.0, 0.0)), u.x), mix(hash31(i + vec3f(0.0, 1.0, 0.0)), hash31(i + vec3f(1.0, 1.0, 0.0)), u.x), u.y),
             mix(mix(hash31(i + vec3f(0.0, 0.0, 1.0)), hash31(i + vec3f(1.0, 0.0, 1.0)), u.x), mix(hash31(i + vec3f(0.0, 1.0, 1.0)), hash31(i + vec3f(1.0, 1.0, 1.0)), u.x), u.y), u.z);
}
`;
export const CLOUDS = /* wgsl */`
${SIM_COMMON}
${CLOUD_COMMON}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var tH : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tWind : texture_2d<f32>;
@group(1) @binding(5) var tGrav : texture_2d<f32>;
@group(1) @binding(6) var sLin : sampler;
@group(1) @binding(7) var oC : texture_storage_3d<rgba16float, write>;

@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id : vec3u) {
  let dim = vec3i(textureDimensions(tC));
  // The box is stepped a quarter at a time, one quarter each frame, into the copy that becomes current when
  // the fourth quarter is done: every frame carries the same load, and each cell still advances four steps at once.
  let quarter = (i32(U.b.w) + 7 - STAGE_PHASE) % 4;
  let p = vec3i(id) + vec3i(0, quarter * (dim.y / 4), 0);
  if (p.x >= dim.x || p.y >= dim.y || p.z >= dim.z) { return; }
  let size = U.a.z * U.a.w; let bs = boxSize(); let bo = boxOrigin();
  let cellH = bs / f32(dim.x);
  // where this cell is: x, z on the map (may be outside it), y up
  let pos = vec3f(bo + (f32(p.x) + 0.5) * cellH, (f32(p.z) + 0.5) * LAYER, bo + (f32(p.y) + 0.5) * cellH);
  // (time bent here: the air moves and changes as slowly, or as fast, as time runs)
  TS = timeAt(pos.xz).x;
  let dt = stepDt();
  let uvm = pos.xz / size;                                        // map uv (clamped by the samplers at the edge)
  let inMap = step(0.0, uvm.x) * step(uvm.x, 1.0) * step(0.0, uvm.y) * step(uvm.y, 1.0);
  let mc = clamp(vec2i(pos.xz / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1));
  let ground = max(textureLoad(tH, mc, 0).r, U.b.x);
  let hag = pos.y - ground;
  let wnd = textureSampleLevel(tWind, sLin, uvm, 0.0);
  let gr = textureSampleLevel(tGrav, sLin, uvm, 0.0);
  // the wind up here: the ground wind near the ground, the prevailing wind (stronger) higher up
  let aloft = smoothstep(150.0, 900.0, hag);
  var horiz = mix(wnd.xy * inMap + U.wind.xy * (1.0 - inMap), U.wind.xy * 1.6, aloft);
  // the powers' winds reach up into it: a driven wind (fading out with height), and a whirl's turning column, which
  // draws the air in at the bottom and carries it up its middle
  let low = 1.0 - smoothstep(300.0, 1400.0, hag);
  let pw = powerWind(pos.xz, horiz);
  horiz = mix(horiz, pw.v, low);
  let wh = whirlAt(pos.xz, 1.0);
  horiz += wh.xy * mix(0.5, 1.0, low);
  let old = textureLoad(tC, p, 0);
  // rising: over heat, inside growing cloud, in smoke (hot), up a whirl, where winds clash, where a lift raises the
  // air; sinking where gravity is heavy
  let lifted = lightAt(pos.xz).x;
  var rise = wnd.w * inMap * exp(-max(hag, 0.0) / 260.0) + old.y * 2.2 * smoothstep(1700.0, 1100.0, pos.y) - (gr.x - 1.0) * 3.0 * inMap * old.y
    + min(old.z, 2.0) * 1.6 * smoothstep(1500.0, 800.0, pos.y) + wh.z * smoothstep(1800.0, 900.0, pos.y) + pw.up * low
    + lifted * 7.0 * exp(-max(hag, 0.0) / 1200.0);
  // (wind pushed up a mountainside lifts the air with it: damp air cools into a cap of cloud on the windward side,
  // which may snow there; down the lee it sinks and clears)
  let hl = length(horiz);
  if (inMap > 0.5 && hl > 0.5 && hag < 900.0) {
    let upc = clamp(vec2i((pos.xz - horiz / hl * cellH) / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1));
    rise += hl * clamp((ground - max(textureLoad(tH, upc, 0).r, U.b.x)) / cellH, -0.5, 0.5) * exp(-max(hag, 0.0) / 350.0);
  }
  let back = pos - vec3f(horiz.x, rise, horiz.y) * dt;
  let buv = vec3f((back.x - bo) / bs, (back.z - bo) / bs, back.y / (LAYER * LAYERS));
  var c = textureSampleLevel(tC, sLin, buv, 0.0);
  // air that comes in over the edge of the box brings the weather with it
  let outside = max(max(-buv.x, buv.x - 1.0), max(-buv.y, buv.y - 1.0));
  let edge = smoothstep(-0.06, 0.0, outside);
  // (the weather's own cloud is drawn over the whole world by the sky, not held here: this air holds what the
  // land and the powers make)
  let humid = holds(pos.y) * U.sky.y;
  c = mix(c, vec4f(humid, 0.0, 0.0, 1.0), max(max(edge, dt / 240.0), step(U.b.w, 7.5)));     // (the first steps fill the whole box)

  var vap = c.x; var cloud = c.y; var smoke = c.z * exp(-dt * 0.03);
  if (hag < 0.0) { vap = 0.0; cloud = 0.0; smoke = 0.0; }
  // the layer just above the ground takes up vapour and smoke from it
  // (from all over the column's patch of ground, not its middle alone: a fire or a boiling pool is far smaller
  // than a column)
  if (hag >= 0.0 && hag < LAYER && inMap > 0.5) {
    var take = 0.0; var fume = 0.0;
    for (var j = 0; j < 4; j++) {
      for (var i = 0; i < 4; i++) {
        let q = pos.xz + (vec2f(f32(i), f32(j)) - 1.5) * cellH * 0.25;
        let qc = clamp(vec2i(q / U.a.z), vec2i(0), vec2i(i32(U.a.w) - 1));
        let s4 = textureLoad(tS, qc, 0);
        let open = step(0.01, textureLoad(tV, qc, 0).w);
        let boil = max(s4.y - 100.0, 0.0) * open;
        take += (open * 0.0012 + s4.x * 0.0004) * (1.0 + max(s4.y, 0.0) * 0.03) + boil * 0.004 + lifted * (open * 0.02 + 0.002);
        fume += s4.w;
      }
    }
    vap += dt * take / 16.0;
    smoke += dt * fume / 16.0;
  }
  // rain being called down over this spot (it loads the air with water: below)
  let call = rainCalled(pos.xz) * smoothstep(350.0, 600.0, pos.y) * smoothstep(1500.0, 1100.0, pos.y);
  // vapour the air cannot hold turns to cloud; cloud in dry air turns back
  let cap = holds(pos.y);
  if (vap > cap) { let k = (vap - cap) * min(dt * 0.6, 1.0); vap -= k; cloud += k; }
  else { let k = min(cloud, (cap - vap) * min(dt * 0.05, 1.0)); cloud -= k; vap += k; }
  // heavy cloud rains out (the rain reaching the ground is added up by the next stage); where rain is called down
  // it rains out faster, so that what is called stays a heavy rain, not a flood (a whole-map storm settles at about
  // 0.7 mm a second, a small one at about half that over its few columns)
  // (where rain is called, the excess and the load are stepped exactly, as e' = e x(1 - f) + call / k x f with
  // f = 1 - exp(-k dt): the excess then settles at call / k whatever the step, so the rain is the same under fast
  // or slow time and with the simulation in turns; with no call, as it always was)
  let kc = 0.25 + 3.0 * call;
  let fk = select(min(dt * 0.25, 1.0), 1.0 - exp(-dt * kc), call > 0.0);
  let heavy = max(cloud - 0.55 * (1.0 - 0.6 * call), 0.0);
  cloud -= heavy * fk;
  cloud += call / kc * fk;
  // sunlight: how much gets here through the cloud and smoke toward the sun
  var through = 0.0;
  let sdir = vec3f(U.sun.x, U.sun.y, U.sun.z);
  for (var k = 1; k <= 4; k++) {
    let sp = pos + sdir * (f32(k) * 110.0);
    let s = textureSampleLevel(tC, sLin, vec3f((sp.x - bo) / bs, (sp.z - bo) / bs, sp.y / (LAYER * LAYERS)), 0.0);
    through += (s.y * 1.6 + s.z * 0.8) * step(sp.y, LAYER * LAYERS);
  }
  let light = exp(-through * 0.9);
  // (a value that is not a number is never kept: the box feeds on itself, so one would stay for good and spread
  // through the sky, the rain on the ground and the sound of it; build 950 on the owner's S23)
  textureStore(oC, p, vec4f(max(finiteOr(vap, 0.0), 0.0), clamp(finiteOr(cloud, 0.0), 0.0, 4.0), clamp(finiteOr(smoke, 0.0), 0.0, 6.0), clamp(finiteOr(light, 1.0), 0.0, 1.0)));
}
`;

// What the sky does to the ground, per column of the box: the rain reaching the ground, the shadow of the clouds,
// and how much cloud and smoke hang overhead.
//   K  rgba16 (2D, one texel per column)  rain (m of water per second), sunlight reaching the ground 0..1, cloud, smoke
export const SKY2D = /* wgsl */`
${SIM_COMMON}
${CLOUD_COMMON}
@group(1) @binding(0) var tC : texture_3d<f32>;
@group(1) @binding(1) var sLin : sampler;
@group(1) @binding(2) var oK : texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let dim = vec3i(textureDimensions(tC)); let p = vec2i(id.xy);
  if (p.x >= dim.x || p.y >= dim.y) { return; }
  let bs = boxSize(); let bo = boxOrigin();
  let pos = vec2f(bo + (f32(p.x) + 0.5) * bs / f32(dim.x), bo + (f32(p.y) + 0.5) * bs / f32(dim.y));
  var rain = 0.0; var cloud = 0.0; var smoke = 0.0; var shade = 0.0;
  let call = rainCalled(pos);
  for (var k = 0; k < dim.z; k++) {
    let c = textureLoad(tC, vec3i(p, k), 0);
    cloud += c.y; smoke += c.z;
    rain += max(c.y - 0.55 * (1.0 - 0.6 * call), 0.0);
    // the shadow falls along the sun's rays, not straight down
    let y = (f32(k) + 0.5) * LAYER;
    let sp = vec3f(pos.x + U.sun.x / max(U.sun.y, 0.15) * y, y, pos.y + U.sun.z / max(U.sun.y, 0.15) * y);
    let s = textureSampleLevel(tC, sLin, vec3f((sp.x - bo) / bs, (sp.z - bo) / bs, sp.y / (LAYER * LAYERS)), 0.0);
    shade += s.y * 1.6 + s.z * 0.8;
  }
  // what falls straight from the sky besides (the Water's rain, a wide freeze's snow: U.falls, see game/powers.js
  // _skyFall), over the inner half of each slot's rain radius; it comes down as the rest does, as water where the
  // ground is warm and as snow where it is cold. Under rain being called down the light is dimmed by up to a half
  // besides: a storm's own dark, which its cloud, a few columns wide and its shadow cast along the sun, does not
  // always give the ground right under it.
  let s0 = U.storms[0]; let s1 = U.storms[1]; let s2 = U.storms[2]; let s3 = U.storms[3];
  let fall = U.falls.x * areaOf(distance(pos, s0.xy), s0.z) + U.falls.y * areaOf(distance(pos, s1.xy), s1.z)
           + U.falls.z * areaOf(distance(pos, s2.xy), s2.z) + U.falls.w * areaOf(distance(pos, s3.xy), s3.z);
  // (nothing that is not a number reaches the ground's wetness, the land's look or the sound: see the box above)
  textureStore(oK, p, vec4f(max(finiteOr(rain * 0.00016 + fall, 0.0), 0.0), clamp(finiteOr(exp(-shade * 0.55) * (1.0 - 0.5 * min(2.0 * call, 1.0)), 1.0), 0.0, 1.0),
    max(finiteOr(cloud, 0.0), 0.0), max(finiteOr(smoke, 0.0), 0.0)));
}
`;

// The fine window: a quarter-metre grid, 128 m across, that follows the player. It holds what is too small for
// the big fields: footprints, ripples on water, grass brushed aside. It wraps round, so only the strip that has
// just come into the window needs clearing as the player moves.
//   Fi  rgba16  how deeply trodden 0..1, ripple height, ripple speed, brushed aside 0..1
export const FINE = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tFi : texture_2d<f32>;
@group(1) @binding(1) var tV : texture_2d<f32>;
@group(1) @binding(2) var tK : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;
@group(1) @binding(4) var sLin : sampler;
@group(1) @binding(5) var oFi : texture_storage_2d<rgba16float, write>;
const N = 512;
const CELL = 0.25;
fn wrap(v : vec2i) -> vec2i { return ((v % N) + N) % N; }
fn hashf(q : vec2f) -> f32 { return fract(sin(dot(q, vec2f(127.1, 311.7))) * 43758.5453); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let p = vec2i(id.xy);
  if (p.x >= N || p.y >= N) { return; }
  let dt = stepDt();
  let o = vec2i(U.fine.xy); let po = vec2i(U.fine.zw);
  let c = o + wrap(p - o);                               // which cell of the world this texel holds now
  if (c.x < po.x || c.y < po.y || c.x >= po.x + N || c.y >= po.y + N) { textureStore(oFi, p, vec4f(0.0)); return; }
  let q = (vec2f(c) + 0.5) * CELL;
  let size = U.a.z * U.a.w; let uv = q / size;
  let f0 = textureLoad(tFi, p, 0);
  let fL = textureLoad(tFi, wrap(p + vec2i(-1, 0)), 0); let fR = textureLoad(tFi, wrap(p + vec2i(1, 0)), 0);
  let fD = textureLoad(tFi, wrap(p + vec2i(0, -1)), 0); let fU = textureLoad(tFi, wrap(p + vec2i(0, 1)), 0);
  let vw = textureSampleLevel(tV, sLin, uv, 0.0);
  let water = vw.w * step(vw.z, 0.01);                 // (open water: none ripples under ice)
  let rain = textureSampleLevel(tK, sLin, skyUV(q), 0.0).x + U.wind.w;
  let wnd2 = textureSampleLevel(tWind, sLin, uv, 0.0).xy; let wind = length(wnd2);

  // footprints: pressed in where a foot comes down; slowly filled by wind, rain and time
  var tread = f0.x * max(1.0 - dt * (0.004 + 0.002 * max(wind - 5.0, 0.0) + rain * 300.0), 0.0);      // (a cloudburst washes them out at once, never below nothing)
  if (U.foot.z > 0.0) { tread = max(tread, U.foot.z * falloff(distance(q, U.foot.xy), 0.24)); }
  // ripples: a small wave equation on the water, stirred by wading, by rain and by wind
  var hgt = f0.y; var vel = f0.z;
  if (water > 0.02) {
    vel += dt * 60.0 * (fL.y + fR.y + fD.y + fU.y - 4.0 * hgt);
    vel *= exp(-dt * 1.1);
    ${LIQUIDS ? `// The four cells already in hand give the upstream height and vertical speed. Carry
    // both together by at most a quarter cell. Back off at longer steps to keep the shortest
    // diagonal ripples damped. Only the flux solver moves actual water.
    let v2 = dot(vw.xy, vw.xy);
    if (v2 > 0.04) {
      let take = abs(vw.xy) * min(dt / CELL, clamp(0.47 - 6.0 * dt, 0.0, 0.25) / (abs(vw.x) + abs(vw.y)));
      let reach = select(fR.yz, fL.yz, vw.x > 0.0) * take.x + select(fU.yz, fD.yz, vw.y > 0.0) * take.y;
      hgt += reach.x - f0.y * (take.x + take.y);
      vel += reach.y - f0.z * (take.x + take.y);
    }` : ''}
    vel += U.foot.w * falloff(distance(q, U.foot.xy), 0.6) * dt * 14.0;
    // (where something came down into the water, it is pushed down while the splash lasts, and a ring runs out from
    // there: game/splash.js, from build 1064)
    for (var k = 0; k < 2; k++) { let sp = U.splash[k]; if (sp.z > 0.0) { vel -= sp.z * falloff(distance(q, sp.xy), sp.w) * dt * 9.0; } }
    // (a drop pushes its cell down and lifts the four round it by a quarter as much each: pushed one way only, rain
    // pressed a whole pond down onto the stop at -0.25 m, where it lay flat and showed no rings. Balanced cell by
    // cell, not by the drops' expected rate: a hash's share over a threshold is a few per cent off, and a pond's mean
    // level has almost no restoring force, so any imbalance carried it onto one stop or the other)
    let pDrop = min(rain * 900.0, 0.05) * dt * 30.0;
    if (pDrop > 0.0) {
      let tq = q + U.a.y * 7.13; let th = 1.0 - pDrop;
      let drop = step(th, hashf(tq));
      let around = step(th, hashf(tq + vec2f(CELL, 0.0))) + step(th, hashf(tq - vec2f(CELL, 0.0))) + step(th, hashf(tq + vec2f(0.0, CELL))) + step(th, hashf(tq - vec2f(0.0, CELL)));
      vel -= (drop - 0.25 * around) * 0.5;
    }
    // (the wind raises short crests that lie across it and run down wind, bigger over open water, not a random fizz)
    ${LIQUIDS ? `// As the current outruns shallow waves, short crests rise even in still air.
    // Break their phase up over rough water rather than raising an even comb across the stream.
    let breaking = smoothstep(1.0, 7.0, v2 - 9.81 * water);
    let phase = dot(q - U.fine.xy * CELL, wnd2 / max(wind, 0.1)) * 5.2;
    let crest = sin(phase - U.a.y * 10.1 + (4.0 + 14.0 * breaking) * (vnoise(q * 0.65) - 0.5));
    vel += crest * (smoothstep(1.5, 8.0, wind) * 1.2 + 1.65 * breaking) * min(water / 0.2, 1.0) * dt;` : `
    let crest = sin(dot(q - U.fine.xy * ${FINE_CELL}, wnd2 / max(wind, 0.1)) * 5.2 - U.a.y * 10.1 + 4.0 * vnoise(q * 0.45));
    vel += crest * smoothstep(1.5, 8.0, wind) * min(water / 0.2, 1.0) * dt * 1.2;`}
    hgt = clamp(hgt + dt * vel, -0.25, 0.25);
  } else { hgt *= 0.8; vel *= 0.8; }
  // grass and loose things brushed aside where the player passes
  // (grass brushed aside stays bent for a minute and more: a trail is left through tall grass)
  let brushed = max(f0.w * exp(-dt / 90.0), falloff(distance(q, U.foot.xy), 0.7) * U.c1.x);
  // (both fades take off less each step than a 16-bit float can hold near 1: plain rounding either keeps a print and a
  // trail for ever or takes a whole step off each time, as the GPU happens to round. So they are rounded at random, as
  // the ground's own fields are (dither16); what is left below 0.002 is let go to nothing)
  // (and a fade never rounds up past what was stored: a GPU whose log2 is approximate can take a step twice too big
  // just under a power of two)
  var treadS = 0.0; if (tread > 0.002) { treadS = dither16(tread, cellRand(p, 71u)); if (tread <= f0.x) { treadS = min(treadS, f0.x); } }
  var brushedS = 0.0; if (brushed > 0.002) { brushedS = dither16(brushed, cellRand(p, 72u)); if (brushed <= f0.w) { brushedS = min(brushedS, f0.w); } }
  textureStore(oFi, p, vec4f(treadS, hgt, vel, brushedS));
}
`;

// What lies on the ground (sand + snow + ice), averaged down to the wind's grid. The game reads this back about
// twice a second so that the camera and the aim follow dunes that have moved and snow that has gone.
// Where the sun does not reach, and how open to the sky each spot is. At half the map's fineness.
//   Sh  rgba16  x: height of the top of the shadow over this spot (m; the ground's own height where it is lit)
//               y: how far that is above the ground here (m; 0 = lit)
//               z: the ground's height smoothed over about 25 m (for telling hollows from crests)
//               w: height of the top of the shade under tree crowns (the ground's own height where there is none)
// The shadow is handed on from the sunward neighbours, dropping as the sunlight does: a near one (so nothing is
// missed) and a far one (so a long shadow is there within half a second). Bigger steps cost nothing extra.
export const LIGHT = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tSh : texture_2d<f32>;
@group(1) @binding(2) var tX : texture_2d<f32>;
@group(1) @binding(3) var sLin : sampler;
@group(1) @binding(4) var oSh : texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let ns = i32(textureDimensions(tSh).x); let p = vec2i(id.xy);
  if (p.x >= ns || p.y >= ns) { return; }
  let n = i32(U.a.w); let k = n / ns; let c = p * k; let m = vec2i(n - 1);
  let h00 = textureLoad(tH, c, 0).r; let h10 = textureLoad(tH, min(c + vec2i(1, 0), m), 0).r;
  let h01 = textureLoad(tH, min(c + vec2i(0, 1), m), 0).r; let h11 = textureLoad(tH, min(c + vec2i(1, 1), m), 0).r;
  let h = 0.25 * (h00 + h10 + h01 + h11);
  let size = U.a.z * U.a.w; let cs = size / f32(ns);
  let uv = (vec2f(p) + 0.5) / f32(ns);
  let sd = normalize(U.sun.xyz);
  let hl = max(length(sd.xz), 0.001); let dir = sd.xz / hl; let climb = sd.y / hl;
  let d1 = cs * 1.0; let d2 = cs * 6.0;
  let v1 = textureSampleLevel(tSh, sLin, uv + dir * (d1 / size), 0.0);
  let v2 = textureSampleLevel(tSh, sLin, uv + dir * (d2 / size), 0.0);
  let s1 = v1.x - climb * d1; let s2 = v2.x - climb * d2;
  // (at the rim of the map nothing lies beyond to cast a shadow)
  let q = uv + dir * (d1 / size);
  let inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
  let top = max(h, max(s1, s2) * inside + (1.0 - inside) * -1000.0);
  let mm = vec2i(ns - 1);
  let blur = 0.25 * (textureLoad(tSh, max(p - vec2i(1, 0), vec2i(0)), 0).z + textureLoad(tSh, min(p + vec2i(1, 0), mm), 0).z
                   + textureLoad(tSh, max(p - vec2i(0, 1), vec2i(0)), 0).z + textureLoad(tSh, min(p + vec2i(0, 1), mm), 0).z);
  // tree crowns: their shade is handed on the same way, but kept apart (it is dappled, not solid)
  let crown = h + 8.5 * smoothstep(0.10, 0.35, textureLoad(tX, c, 0).y);
  let shade = max(crown, max(v1.w - climb * d1, v2.w - climb * d2) * inside + (1.0 - inside) * -1000.0);
  textureStore(oSh, p, vec4f(top, top - h, mix(blur, h, 0.07), shade));
}
`;

export const COVER = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tL : texture_2d<f32>;
@group(1) @binding(1) var tV : texture_2d<f32>;
@group(1) @binding(2) var tE : texture_2d<f32>;
@group(1) @binding(3) var tWind : texture_2d<f32>;      // (the same coarse grid: the wind as it blows here, for the game to read back)
@group(1) @binding(4) var oCover : texture_storage_2d<rgba16float, write>;
// Four fixed reads per coarse cell (the phone's benchmark showed reads inside a counted loop cost many times more).
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let nc = i32(textureDimensions(oCover).x); let p = vec2i(id.xy);
  if (p.x >= nc || p.y >= nc) { return; }
  let k = i32(U.a.w) / nc; let h = k / 2; let q = p * k + vec2i(k / 4);
  let l = textureLoad(tL, q, 0) + textureLoad(tL, q + vec2i(h, 0), 0) + textureLoad(tL, q + vec2i(0, h), 0) + textureLoad(tL, q + vec2i(h, h), 0);
  let w = textureLoad(tV, q, 0) + textureLoad(tV, q + vec2i(h, 0), 0) + textureLoad(tV, q + vec2i(0, h), 0) + textureLoad(tV, q + vec2i(h, h), 0);
  let dent = textureLoad(tE, q, 0).y + textureLoad(tE, q + vec2i(h, 0), 0).y + textureLoad(tE, q + vec2i(0, h), 0).y + textureLoad(tE, q + vec2i(h, h), 0).y;
  let wd = textureLoad(tWind, p, 0).xy;
  textureStore(oCover, p, vec4f((l.x + l.y + w.z - dent) * 0.25, w.w * 0.25, wd.x, wd.y));
}
`;

// Which pieces of a world's window the player has changed: every other cell of each piece (TILE cells square) is
// set against the world as it was built there, and the cells that differ by more than the world's own weather would
// make them (a drift of sand, a puddle of rain) are counted. A piece with any such cells is kept as the window
// leaves it, and put back when the window comes back (see Sim.keepReady).
export const CHANGES = /* wgsl */`
@group(0) @binding(0) var tH : texture_2d<f32>;
@group(0) @binding(1) var tD : texture_2d<f32>;
@group(0) @binding(2) var tV : texture_2d<f32>;
@group(0) @binding(3) var tL : texture_2d<f32>;
@group(0) @binding(4) var tS : texture_2d<f32>;
@group(0) @binding(5) var tX : texture_2d<f32>;
@group(0) @binding(6) var tE : texture_2d<f32>;
@group(0) @binding(7) var tB : texture_2d<f32>;
@group(0) @binding(8) var tGr : texture_2d<f32>;
@group(0) @binding(9) var tG0 : texture_2d<f32>;     // the ground as built
@group(0) @binding(10) var tL0 : texture_2d<f32>;    // sand, snow, water, ice as built
@group(0) @binding(11) var tO : texture_2d<f32>;     // fuel, crowns, flowers, grass as built
@group(0) @binding(12) var<storage, read_write> tiles : array<atomic<u32>>;
@group(0) @binding(13) var<uniform> P : vec4u;       // cells across, cells across a piece, pieces across, stride
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id : vec3u) {
  let p = vec2i(id.xy * P.w);
  if (p.x >= i32(P.x) || p.y >= i32(P.x)) { return; }
  let l0 = textureLoad(tL0, p, 0); let o = textureLoad(tO, p, 0);
  let built = textureLoad(tG0, p, 0).r + l0.x + l0.y + l0.w;
  let v = textureLoad(tV, p, 0); let s = textureLoad(tS, p, 0); let x = textureLoad(tX, p, 0); let e = textureLoad(tE, p, 0);
  let l = textureLoad(tL, p, 0); let b = textureLoad(tB, p, 0); let gr = textureLoad(tGr, p, 0);
  var c = abs(textureLoad(tH, p, 0).r - built) / 0.25;                 // raised, dug, drifted deep, frozen over
  c = max(c, abs(textureLoad(tD, p, 0).r - l0.z) / 0.3);               // flooded or drained
  c = max(c, abs(v.z - l0.w) / 0.2);                                   // ice
  c = max(c, max(max(o.r - s.z, 0.0) / 0.3, s.w / 0.05));               // burnt, or burning
  c = max(c, max(max(x.x / 0.2, x.z / 0.1), abs(o.g - x.y) / 0.3));     // charred, glass, leaves torn from the trees
  c = max(c, l.w / 0.05);                                              // ash
  c = max(c, max(abs(o.b - b.x) / 0.25, b.z / 0.3));                    // flowers torn out, grown, scorched
  c = max(c, abs(o.a - gr.x) / 0.25);                                  // grass mown, burnt, grown
  c = max(c, max(max(e.x / 0.2, e.y / 0.2), e.z / 0.3));               // cracked, pressed down, flattened
  if (c >= 1.0) { let t = vec2u(p) / P.y; atomicAdd(&tiles[t.y * P.z + t.x], 1u); }
}
`;

// People, animals, houses and what they throw: what the simulation holds where each of them is, for the game to
// read back (a frame or two late). Points in: count, then x, z, reach (m; houses look over their whole floor, the
// rest at one spot). Out per point, five numbers of four:
//   0: solid surface, water depth, ice (most), fire (most)
//   1: temperature (most), wetness (most), wind x, z (with the powers' winds and the whirls)
//   2: gravity (1 as usual), pull x, pull up (with a whirl's updraft), pull z
//   3: char (most), flattened (most), water's flow x, z
//   4: a ring of force's push x, z, snow depth, fuel (least: a house burnt out has none left)
export const FOLK_POINTS = 480, FOLK_OUT = 5;      // (256 creatures + 160 houses + 64 shots: 448 until build 1145 left the last 32 shots unasked)
export const FOLK_PROBE = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tH : texture_2d<f32>;
@group(1) @binding(1) var tD : texture_2d<f32>;
@group(1) @binding(2) var tV : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tX : texture_2d<f32>;
@group(1) @binding(5) var tWind : texture_2d<f32>;
@group(1) @binding(6) var tGrav : texture_2d<f32>;
@group(1) @binding(7) var tE : texture_2d<f32>;
@group(1) @binding(8) var tL : texture_2d<f32>;
@group(1) @binding(9) var sLin : sampler;
@group(1) @binding(10) var<storage, read_write> pts : array<vec4f>;
@group(1) @binding(11) var<storage, read_write> outF : array<vec4f>;
fn at(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  return textureLoad(t, clamp(vec2i(floor(q / U.a.z)), vec2i(0), m), 0);
}
fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
@compute @workgroup_size(64) fn main(@builtin(local_invocation_index) li : u32) {
  let n = u32(pts[0].x); let size = U.a.z * U.a.w;
  for (var i = li; i < n; i += 64u) {
    let P = pts[i + 1u]; let q = P.xy; let r = P.z; let uv = q / size;
    var ice = 0.0; var fire = 0.0; var temp = -100.0; var wet = 0.0; var chr = 0.0; var flat = 0.0; var fuel = 1.0;
    // (a house looks at five spots over its floor; anything else at one)
    let taps = select(1, 5, r > 1.5);
    for (var k = 0; k < taps; k++) {
      var o = vec2f(0.0);
      if (k == 1) { o = vec2f(r, 0.0); } else if (k == 2) { o = vec2f(-r, 0.0); } else if (k == 3) { o = vec2f(0.0, r); } else if (k == 4) { o = vec2f(0.0, -r); }
      let p = q + o * 0.7;
      let s = at(tS, p); let x = at(tX, p); let v = at(tV, p); let e = at(tE, p);
      ice = max(ice, v.z); fire = max(fire, s.w); temp = max(temp, s.y); wet = max(wet, s.x);
      chr = max(chr, x.x); flat = max(flat, e.z); fuel = min(fuel, s.z);
    }
    let solid = bil(tH, q).r; let depth = at(tD, q).r;
    let v = textureSampleLevel(tV, sLin, uv, 0.0);
    let wh = whirlAt(q, 1.0);
    let wF = textureSampleLevel(tWind, sLin, uv, 0.0); let pw = powerWindZ(q, wF.xy, 1.0);      // (folk: 1 m)
    let gr = gravityAt(q, textureSampleLevel(tGrav, sLin, uv, 0.0));
    let sh = shockAt(q);
    let b = i * ${FOLK_OUT}u;
    outF[b] = vec4f(solid, depth, ice, fire);
    outF[b + 1u] = vec4f(temp, wet, pw.v + wh.xy + portalWind(q) + gravAir(q));
    outF[b + 2u] = vec4f(gr.x, gr.y, gr.z + (wh.z + pw.up) * 1.4, gr.w);
    outF[b + 3u] = vec4f(chr, flat, v.x, v.y);
    outF[b + 4u] = vec4f(sh.xy, at(tL, q).y, fuel);
  }
}
`;
// Fuel laid where the houses stand, so that fire takes them like anything else that burns: the cells of each floor
// (copied first into a little atlas of 8 x 8 slots of 8 x 8 cells) are written back with at least that much fuel.
export const FOLK_FUEL = /* wgsl */`
@group(0) @binding(0) var tIn : texture_2d<f32>;
@group(0) @binding(1) var tOut : texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<storage, read> rects : array<vec4f>;     // cell x, cell z, cells wide, cells deep | fuel, which, -, -
// (which 0: the S field, its fuel raised and its damp dried; which 1: the L field, the snow on it cleared, for a house
// stands under its own roof, and snow on the ground there would keep it from burning)
@compute @workgroup_size(8, 8) fn main(@builtin(workgroup_id) wg : vec3u, @builtin(local_invocation_id) lid : vec3u) {
  let r = rects[wg.x * 2u]; let f = rects[wg.x * 2u + 1u];
  if (f32(lid.x) >= r.z || f32(lid.y) >= r.w) { return; }
  let slot = vec2i(i32(wg.x % 8u), i32(wg.x / 8u)) * 8 + vec2i(lid.xy);
  var s = textureLoad(tIn, slot, 0);
  if (f.y < 0.5) { s.z = max(s.z, f.x); s.x = min(s.x, 0.15); } else { s.y = 0.0; }
  textureStore(tOut, vec2i(r.xy) + vec2i(lid.xy), s);
}
`;
