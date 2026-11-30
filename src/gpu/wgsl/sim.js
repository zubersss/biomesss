// The simulation: compute shaders that step the shared fields. One step = one thirtieth of a second.
//
// Fields (all over the whole map, one texel per cell):
//   ground  r32      height of the hard ground (never changes)
//   L       rgba32   sand, snow, fallen leaves, ash          (depths in m)
//   W       rgba32   water depth (m), velocity x, velocity z (m/s), ice thickness (m)
//   F       rgba32   water leaving the cell each second toward -x, +x, -z, +z (m3/s)
//   S       rgba16   wetness 0..1, temperature (deg C), fuel 0..1, fire 0..1
//   X       rgba16   char 0..1, leaves still on the trees 0..1, glass 0..1, embers in the air
// Every stage reads the fields as they were at the start of the step and writes new copies; the copies swap
// at the end. Quantities that two stages must agree on (how much snow melted, how much water soaked in) are
// computed by the same function from the same old values in both.

export const SIM_FLOATS = 24 + 8 * 12 + 4 * 4 + 4 * 4;
export const PROBES = 4, PROBE_FLOATS = 16;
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
  sun : vec4f,    // direction to the sun xyz, strength 0..1
  sea : vec4f,    // tide offset (m), swell height (m), swell period (s), swell direction (radians)
  c : vec4f,      // spare
  brushes : array<Brush, 8>,
  sources : array<vec4f, 4>,     // springs: x, z, metres of water per second, radius
  probes : array<vec4f, 4>,      // places the game wants to know about: x, z
}
@group(0) @binding(0) var<uniform> U : Sim;

const G0 = 9.81;
fn cellPos(p : vec2i) -> vec2f { return (vec2f(p) + 0.5) * U.a.z; }

// Distance from point q to the stroke of a brush (a segment from its previous to its present position).
fn strokeDist(b : Brush, q : vec2f) -> f32 {
  let a = b.e.xy; let ab = b.p.xy - a;
  let t = clamp(dot(q - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return distance(q, a + ab * t);
}
fn falloff(d : f32, r : f32) -> f32 { let x = clamp(1.0 - d / max(r, 0.01), 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }

// ---- amounts that more than one stage needs (always from the old values)
// Snow that melts this step (m of snow).
fn meltOf(snow : f32, temp : f32) -> f32 { let t = max(temp, 0.0); return min(snow, (0.00004 * t + 0.0000004 * t * t) * U.a.x); }
// Water that soaks into the ground this step (m).
fn soakOf(depth : f32, wet : f32, sand : f32, ice : f32) -> f32 {
  let porous = 0.25 + 0.75 * clamp(sand * 2.0, 0.0, 1.0);
  return min(depth, 0.0016 * porous * (1.0 - wet) * U.a.x) * step(ice, 0.02);
}
// Water that freezes (positive) or ice that thaws (negative) this step (m).
fn freezeOf(depth : f32, ice : f32, temp : f32) -> f32 {
  if (temp < 0.0) { return min(depth, -temp * 0.0025 * U.a.x); }
  return -min(ice, temp * 0.0012 * U.a.x);
}
// Water that boils or dries off this step (m).
fn evapOf(depth : f32, temp : f32) -> f32 {
  let boil = max(temp - 100.0, 0.0) * 0.004;
  let dry = max(temp, 0.0) * 0.0000012;
  return min(depth, (boil + dry) * U.a.x);
}
// Leaves torn from the crowns this step (fraction of a full crown).
fn stripOf(canopy : f32, u : f32) -> f32 { return canopy * (0.0005 + 0.012 * max(u - 8.0, 0.0)) * U.a.x; }
// Fallen leaves burnt this step (m).
fn burnLeavesOf(leaves : f32, fire : f32) -> f32 { return min(leaves, fire * 0.006 * U.a.x); }
// Part of what lies on the ground that a patch of reversed gravity lifts off this step (0..0.5).
fn liftOf(g : f32) -> f32 { return clamp(-g * U.a.x * 1.5, 0.0, 0.5); }
// Part of what hangs in the air that comes down this step, given how high it hangs.
fn settleOf(loft : f32) -> f32 { return (1.0 - smoothstep(0.3, 1.2, loft)) * clamp(U.a.x * 6.0, 0.0, 1.0); }
fn hash21(q : vec2f) -> f32 { return fract(sin(dot(q, vec2f(127.1, 311.7))) * 43758.5453); }
fn vnoise(q : vec2f) -> f32 {
  let i = floor(q); let f = q - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), u.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), u.x), u.y);
}
// Height of the sea at a place and time: tide plus swell.
fn seaAt(q : vec2f) -> f32 {
  let dir = vec2f(cos(U.sea.w), sin(U.sea.w));
  let k = 6.2832 / 95.0;
  return U.b.x + U.sea.x + U.sea.y * sin(dot(q, dir) * k - U.a.y * 6.2832 / max(U.sea.z, 1.0));
}
`;

const NEIGH = /* wgsl */`
  let n = i32(U.a.w); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let m = vec2i(n - 1);
  let pL = max(p + vec2i(-1, 0), vec2i(0)); let pR = min(p + vec2i(1, 0), m);
  let pD = max(p + vec2i(0, -1), vec2i(0)); let pU = min(p + vec2i(0, 1), m);
  let dt = U.a.x; let cell = U.a.z;
`;

// Stage 1 of the water: how much leaves each cell toward each neighbour ("pipes" between columns of water).
// Water is pushed by the difference in surface height, only as deep as the column stands above the lip
// between the two cells, so it pools behind a rim and spills over the lowest point of it.
export const WATER_FLUX = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tGround : texture_2d<f32>;
@group(1) @binding(1) var tL : texture_2d<f32>;
@group(1) @binding(2) var tW : texture_2d<f32>;
@group(1) @binding(3) var tF : texture_2d<f32>;
@group(1) @binding(4) var tGrav : texture_2d<f32>;
@group(1) @binding(5) var tWind : texture_2d<f32>;
@group(1) @binding(6) var sLin : sampler;
@group(1) @binding(7) var oF : texture_storage_2d<rgba32float, write>;

fn solidAt(q : vec2i) -> f32 { let l = textureLoad(tL, q, 0); return textureLoad(tGround, q, 0).r + l.x + l.y; }

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  ${NEIGH}
  let w0 = textureLoad(tW, p, 0);
  if (w0.r <= 0.0) { textureStore(oF, p, vec4f(0.0)); return; }
  let wL = textureLoad(tW, pL, 0); let wR = textureLoad(tW, pR, 0); let wD = textureLoad(tW, pD, 0); let wU = textureLoad(tW, pU, 0);
  let s0 = solidAt(p) + w0.a;
  let sn = vec4f(solidAt(pL) + wL.a, solidAt(pR) + wR.a, solidAt(pD) + wD.a, solidAt(pU) + wU.a);
  let dn = vec4f(wL.r, wR.r, wD.r, wU.r);
  let icen = vec4f(wL.a, wR.a, wD.a, wU.a);
  let h0 = s0 + w0.r;
  let uv = (vec2f(p) + 0.5) / f32(n);
  let grav = textureSampleLevel(tGrav, sLin, uv, 0.0);
  let wnd = textureSampleLevel(tWind, sLin, uv, 0.0).xy;
  let g = G0 * grav.x;
  let dh = vec4f(h0) - (sn + dn);
  // the part of this column that stands above the lip toward each neighbour (all of it when gravity is reversed)
  var dflow = clamp(vec4f(h0) - max(vec4f(s0), sn), vec4f(0.0), vec4f(w0.r));
  if (g < 0.0) { dflow = vec4f(w0.r); }
  // sideways pushes: the pull of a gravity point on the whole column, and the wind dragging on the surface
  let side = grav.yw * w0.r + wnd * length(wnd) * 0.0003;
  let push = vec4f(-side.x, side.x, -side.y, side.y) * cell;
  // friction: thin sheets of water drag on the ground, deep water hardly at all
  let speed = length(w0.yz);
  let fr = exp(-dt * (0.30 + 0.14 * speed / max(w0.r, 0.04)));
  var f = textureLoad(tF, p, 0) * fr + dt * (dflow * g * dh + push * step(0.002, w0.r));
  f = max(f, vec4f(0.0));
  // ice is a lid: nothing moves where either side is frozen over
  f *= step(vec4f(w0.a), vec4f(0.04)) * step(icen, vec4f(0.04));
  // the edge of the map lets nothing through (the sea is held at its level in the next stage)
  if (p.x == 0) { f.x = 0.0; } if (p.x == n - 1) { f.y = 0.0; } if (p.y == 0) { f.z = 0.0; } if (p.y == n - 1) { f.w = 0.0; }
  // never send out more than there is
  let total = (f.x + f.y + f.z + f.w) * dt;
  let have = w0.r * cell * cell;
  f *= min(1.0, 0.98 * have / max(total, 1e-9));
  textureStore(oF, p, f);
}
`;

// Stage 2 of the water: the new depth from what flowed in and out, plus rain, springs, soaking in, freezing.
export const WATER_DEPTH = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tGround : texture_2d<f32>;
@group(1) @binding(1) var tL : texture_2d<f32>;
@group(1) @binding(2) var tW : texture_2d<f32>;
@group(1) @binding(3) var tF : texture_2d<f32>;      // the new outflows
@group(1) @binding(4) var tS : texture_2d<f32>;
@group(1) @binding(5) var tM : texture_2d<f32>;
@group(1) @binding(6) var tGrav : texture_2d<f32>;
@group(1) @binding(7) var sLin : sampler;
@group(1) @binding(8) var oW : texture_storage_2d<rgba32float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  ${NEIGH}
  let w0 = textureLoad(tW, p, 0);
  let f0 = textureLoad(tF, p, 0);
  var inL = textureLoad(tF, pL, 0).y; var inR = textureLoad(tF, pR, 0).x;
  var inD = textureLoad(tF, pD, 0).w; var inU = textureLoad(tF, pU, 0).z;
  if (p.x == 0) { inL = 0.0; } if (p.x == n - 1) { inR = 0.0; } if (p.y == 0) { inD = 0.0; } if (p.y == n - 1) { inU = 0.0; }
  let l = textureLoad(tL, p, 0);
  let s = textureLoad(tS, p, 0);
  let q = cellPos(p);
  var d = w0.r + dt * (inL + inR + inD + inU - f0.x - f0.y - f0.z - f0.w) / (cell * cell);
  d = max(d, 0.0);
  // speed of the water through the cell, from what crossed its sides
  let dm = max(0.5 * (w0.r + d), 0.03);
  var vel = vec2f((inL - f0.x) + (f0.y - inR), (inD - f0.z) + (f0.w - inU)) * 0.5 / (cell * dm);
  let vmax = 0.45 * cell / dt;
  let vl = length(vel); if (vl > vmax) { vel *= vmax / vl; }
  if (d < 0.0015) { vel *= d / 0.0015; }

  // springs
  for (var i = 0; i < 4; i++) { let src = U.sources[i]; if (src.w > 0.0) { d += src.z * dt * falloff(distance(q, src.xy), src.w); } }
  // the water power
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w == 3.0) { d += b.d.z * dt * falloff(strokeDist(b, q), b.p.z); }
  }
  // rain
  if (s.y > 0.5) { d += U.wind.w * dt; }
  // reversed gravity lifts water off; what was lifted comes back down when the lift ends
  let m0 = textureLoad(tM, p, 0);
  let g0 = textureSampleLevel(tGrav, sLin, (vec2f(p) + 0.5) / f32(n), 0.0).x;
  d += m0.w * settleOf(m0.z) - w0.r * liftOf(g0);
  d = max(d, 0.0);
  // melting snow becomes water (snow is about a third as dense)
  d += meltOf(l.y, s.y) * 0.35;
  // soaking into the ground, drying, boiling
  d -= soakOf(d, s.x, l.x, w0.a);
  d -= evapOf(d, s.y);
  // freezing and thawing
  var ice = w0.a;
  let fz = freezeOf(d, ice, s.y);
  d -= fz; ice += fz;
  d = max(d, 0.0); ice = max(ice, 0.0);

  // the rim of the map: the sea stands at its level, anything else drains away
  if (p.x == 0 || p.y == 0 || p.x == n - 1 || p.y == n - 1) {
    let solid = textureLoad(tGround, p, 0).r + l.x + l.y + ice;
    if (solid < U.b.x) { d = max(seaAt(q) - solid, 0.0); } else { d *= 0.5; }
  }
  textureStore(oW, p, vec4f(d, vel, ice));
}
`;

// Sand, snow, fallen leaves and ash: sliding where too steep, carried by the wind, floated by water, lifted by
// reversed gravity. Also what hangs in the air over each cell.
//   A  rgba16  in the air: sand, snow, leaves (mm of depth each), embers
//   M  rgba16  sand sliding 0..1, snow sliding 0..1, height that lifted matter hangs at (m), lifted water (m)
export const GRANULAR = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tGround : texture_2d<f32>;
@group(1) @binding(1) var tL : texture_2d<f32>;
@group(1) @binding(2) var tW : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tX : texture_2d<f32>;
@group(1) @binding(5) var tA : texture_2d<f32>;
@group(1) @binding(6) var tM : texture_2d<f32>;
@group(1) @binding(7) var tWind : texture_2d<f32>;
@group(1) @binding(8) var tGrav : texture_2d<f32>;
@group(1) @binding(9) var sLin : sampler;
@group(1) @binding(10) var oL : texture_storage_2d<rgba32float, write>;
@group(1) @binding(11) var oA : texture_storage_2d<rgba16float, write>;
@group(1) @binding(12) var oM : texture_storage_2d<rgba16float, write>;

// Steepest slope each material holds (as rise over run). "hold" is how firmly the ground state grips the sand
// (damp sand stands steep, glass does not move at all); "slide" is how much of it is already moving.
fn tanSand(hold : f32, slide : f32, g : f32) -> f32 {
  let base = mix(0.66, 0.57, slide);
  return (base * (1.0 + 2.2 * min(hold, 1.0)) + max(hold - 1.0, 0.0) * 60.0) / pow(clamp(g, 0.2, 5.0), 0.8);
}
fn tanSnow(slide : f32, g : f32) -> f32 { return mix(0.84, 0.34, slide) / pow(clamp(g, 0.2, 5.0), 0.8); }
fn slip(hc : f32, hn : f32, depth : f32, tanp : f32, rate : f32, cell : f32) -> f32 {
  return min(rate * max(hc - hn - cell * tanp, 0.0), depth * 0.24);
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  ${NEIGH}
  let P = array<vec2i, 5>(p, pL, pR, pD, pU);
  let E = array<vec2f, 5>(vec2f(0.0), vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, -1.0), vec2f(0.0, 1.0));
  var gnd : array<f32, 5>; var lay : array<vec4f, 5>; var mob : array<vec4f, 5>; var hold : array<f32, 5>; var grv : array<f32, 5>; var wat : array<vec4f, 5>;
  for (var i = 0; i < 5; i++) {
    gnd[i] = textureLoad(tGround, P[i], 0).r; lay[i] = textureLoad(tL, P[i], 0); mob[i] = textureLoad(tM, P[i], 0);
    hold[i] = textureLoad(tX, P[i], 0).w; wat[i] = textureLoad(tW, P[i], 0);
    grv[i] = textureSampleLevel(tGrav, sLin, (vec2f(P[i]) + 0.5) / f32(n), 0.0).x;
  }
  let s0 = textureLoad(tS, p, 0);
  let x0 = textureLoad(tX, p, 0);
  let uv = (vec2f(p) + 0.5) / f32(n);
  let wnd = textureSampleLevel(tWind, sLin, uv, 0.0);
  let grav = textureSampleLevel(tGrav, sLin, uv, 0.0);
  let u = length(wnd.xy);

  var sand = lay[0].x; var snow = lay[0].y; var leaves = lay[0].z; var ash = lay[0].w;
  var moveSand = 0.0; var moveSnow = 0.0;
  let hs0 = gnd[0] + lay[0].x; let hn0 = hs0 + lay[0].y;
  let wetHere = step(0.05, wat[0].r);
  for (var i = 1; i < 5; i++) {
    if (all(P[i] == p)) { continue; }
    // sand slides on sand; the pair of cells agree on the angle, so what one loses the other gains
    let hsn = gnd[i] + lay[i].x;
    let sl = max(mob[0].x, mob[i].x);
    let tp = 0.5 * (tanSand(hold[0], sl, grv[0]) + tanSand(hold[i], sl, grv[i]));
    let rs = 0.05 + 0.10 * sl;
    let outS = slip(hs0, hsn, lay[0].x, tp, rs, cell); let inS = slip(hsn, hs0, lay[i].x, tp, rs, cell);
    sand += inS - outS; moveSand += inS + outS;
    // snow slides on whatever is under it; once moving it keeps going on much gentler slopes (an avalanche)
    let hnn = hsn + lay[i].y;
    let ss = max(mob[0].y, mob[i].y);
    let ts = 0.5 * (tanSnow(ss, grv[0]) + tanSnow(ss, grv[i]));
    let rn = 0.04 + 0.19 * ss;
    let outN = slip(hn0, hnn, lay[0].y, ts, rn, cell); let inN = slip(hnn, hn0, lay[i].y, ts, rn, cell);
    snow += inN - outN; moveSnow += inN + outN;
    // leaves and ash on water drift with it
    let vf = dot(0.5 * (wat[0].yz + wat[i].yz), E[i]) * dt / cell;
    let wetThere = step(0.05, wat[i].r);
    if (vf > 0.0) { leaves -= lay[0].z * wetHere * min(vf, 0.24); ash -= lay[0].w * wetHere * min(vf, 0.24); }
    else { leaves += lay[i].z * wetThere * min(-vf, 0.24); ash += lay[i].w * wetThere * min(-vf, 0.24); }
  }

  // ---- what the wind carries
  let pull = grav.yw;                                           // sideways pull of a gravity point
  let back = uv - (wnd.xy + pull * 1.5) * dt / U.a.z / f32(n);
  let a = textureSampleLevel(tA, sLin, back, 0.0);
  let mAdv = textureSampleLevel(tM, sLin, back, 0.0);
  var loft = mAdv.z; var wair = mAdv.w;
  let g0 = grv[0];
  if (g0 < 0.0) { loft = min(loft + (-g0) * dt * 9.0, 24.0); } else { loft = max(loft - dt * (1.5 + 9.0 * g0), 0.0); }
  let low = 1.0 - smoothstep(0.3, 1.2, loft);                    // 1 when nothing is being held up here

  let bare = step(wat[0].r, 0.01);
  let dry = 1.0 - min(s0.x * 1.15, 0.97);
  // sand: picked up where the wind is strong and the sand is bare, dry and not glass; dropped where it slackens
  let openSand = bare * step(snow, 0.01) * step(x0.z, 0.5);
  let es = min(0.2 * pow(max(u - 7.0, 0.0), 2.0) * dt * openSand * dry, sand * 400.0);
  let ds = a.x * clamp(dt * (0.10 + 1.8 * max(0.0, 1.0 - u / 7.0)), 0.0, 1.0) * low;
  // snow
  let en = min(0.3 * pow(max(u - 5.0, 0.0), 2.0) * dt * bare, snow * 400.0);
  let dn = a.y * clamp(dt * (0.06 + 1.2 * max(0.0, 1.0 - u / 5.0)), 0.0, 1.0) * low;
  // leaves: off the ground when dry, and torn from the crowns
  let el = min(1.5 * max(u - 3.5, 0.0) * dt * bare * step(s0.x, 0.6), leaves * 400.0);
  let dl = a.z * clamp(dt * (0.25 + 2.0 * max(0.0, 1.0 - u / 3.5)), 0.0, 1.0) * low;
  let torn = stripOf(x0.y, u) * 60.0;
  // reversed gravity lifts what lies on top
  let lf = liftOf(g0);
  let ls = sand * lf * openSand; let ln = snow * lf * bare; let ll = leaves * lf;
  sand += (ds - es) * 0.001 - ls;
  snow += (dn - en) * 0.001 - ln;
  leaves += (dl - el) * 0.001 - ll;
  var air = vec4f(a.x - ds + es + ls * 1000.0, a.y - dn + en + ln * 1000.0, a.z - dl + el + torn + ll * 1000.0, a.w);
  // embers: thrown up by fire, carried on, dying out
  air.w = a.w * exp(-dt * 0.4) + s0.w * (0.3 + 0.12 * u) * dt * 6.0;
  // lifted water: taken from the water under it, and let down again when the lift ends
  wair = wair * (1.0 - settleOf(loft)) + wat[0].r * lf;

  // ---- melting, burning, ash
  snow -= meltOf(lay[0].y, s0.y);
  snow += U.wind.w * dt * 3.0 * step(s0.y, 0.5);               // snowfall when it is cold enough
  leaves -= burnLeavesOf(lay[0].z, s0.w);
  ash += s0.w * 0.0012 * dt;
  ash -= min(ash, 0.00002 * max(u - 6.0, 0.0) * dt * bare);

  let slideS = max(mob[0].x * exp(-dt * 2.2), clamp(moveSand / 0.006, 0.0, 1.0));
  let slideN = max(mob[0].y * exp(-dt * 1.2), clamp(moveSnow / 0.004, 0.0, 1.0));
  textureStore(oL, p, max(vec4f(sand, snow, leaves, ash), vec4f(0.0)));
  textureStore(oA, p, max(air, vec4f(0.0)));
  textureStore(oM, p, vec4f(slideS, slideN, loft, max(wair, 0.0)));
}
`;

// The state of the ground: wetness, temperature, fuel and fire; char, leaves on the trees, glass, and how
// firmly the ground grips loose sand.
export const GROUND = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tGround : texture_2d<f32>;
@group(1) @binding(1) var tL : texture_2d<f32>;
@group(1) @binding(2) var tW : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tX : texture_2d<f32>;
@group(1) @binding(5) var tA : texture_2d<f32>;
@group(1) @binding(6) var tWind : texture_2d<f32>;
@group(1) @binding(7) var sLin : sampler;
@group(1) @binding(8) var oS : texture_storage_2d<rgba16float, write>;
@group(1) @binding(9) var oX : texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  ${NEIGH}
  let s0 = textureLoad(tS, p, 0);
  let sn = array<vec4f, 4>(textureLoad(tS, pL, 0), textureLoad(tS, pR, 0), textureLoad(tS, pD, 0), textureLoad(tS, pU, 0));
  let E = array<vec2f, 4>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, -1.0), vec2f(0.0, 1.0));
  let PN = array<vec2i, 4>(pL, pR, pD, pU);
  let x0 = textureLoad(tX, p, 0);
  let l0 = textureLoad(tL, p, 0);
  let w0 = textureLoad(tW, p, 0);
  let a0 = textureLoad(tA, p, 0);
  let uv = (vec2f(p) + 0.5) / f32(n);
  let wnd = textureSampleLevel(tWind, sLin, uv, 0.0);
  let u = length(wnd.xy);
  let q = cellPos(p);
  let h0 = textureLoad(tGround, p, 0).r + l0.x + l0.y;

  var wet = s0.x; var T = s0.y; var fuel = s0.z; var fire = s0.w;
  var char = x0.x; var canopy = x0.y; var glass = x0.z;
  let underWater = step(0.012, w0.r);
  let snowy = step(0.02, l0.y);
  let covered = max(underWater, snowy);

  // ---- heat: spreads a little by itself, much more from burning neighbours down the wind and up the slope
  let Tamb = U.b.y - U.b.z * max(h0, 0.0);
  var heatIn = 0.0; var lap = 0.0;
  for (var i = 0; i < 4; i++) {
    lap += sn[i].y - T;
    let toMe = -E[i];
    let hn = textureLoad(tGround, PN[i], 0).r;
    let climb = max((h0 - hn) / cell, 0.0);
    heatIn += sn[i].w * (75.0 + 12.0 * max(dot(toMe, wnd.xy), 0.0) + 160.0 * climb);
  }
  // flames only get so hot: the nearer the ground is to flame heat, the less a fire next door adds
  let room = clamp(1.0 - T / 950.0, 0.0, 1.0);
  T += lap * 0.0015 + heatIn * dt * room;
  // ---- fire
  let litter = min(l0.z * 8.0, 1.0);
  let burnable = (fuel + litter + canopy * smoothstep(0.4, 0.8, fire)) * (1.0 - covered);
  let Tign = 280.0 + 600.0 * wet;
  if (T > Tign && burnable > 0.01) { fire += dt * 1.3 * (1.0 - fire) * min(burnable * 4.0, 1.0); }
  fire -= dt * fire * (0.3 + 2.5 * step(burnable, 0.01) + 8.0 * covered + 3.0 * wet * wet);
  fire = clamp(fire, 0.0, 1.0);
  fuel = max(fuel - dt * 0.085 * fire, 0.0);
  canopy = max(canopy - dt * 0.06 * fire * smoothstep(0.4, 0.8, fire) - stripOf(canopy, u), 0.0);
  char = min(char + dt * fire * 0.3, 1.0);
  T += dt * fire * 220.0 * room;
  // embers that come down on dry fuel start new fires
  T += a0.w * dt * 55.0 * (1.0 - wet) * min(fuel + litter, 1.0) * (1.0 - covered);
  // the fire power
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w == 2.0) { T += b.d.z * dt * falloff(strokeDist(b, q), b.p.z); }
  }
  // cooling toward the air; water boils off heat, snow soaks it up while it melts
  T += (Tamb - T) * (1.0 - exp(-dt * (0.25 + 0.01 * u)));
  if (underWater > 0.5 && T > 100.0) { T -= (T - 100.0) * min(dt * 6.0, 1.0); }
  if (snowy > 0.5 && T > 0.0) { T -= T * min(dt * 2.5, 1.0); }
  if (w0.a > 0.02 && T > 0.0) { T -= T * min(dt * 2.5, 1.0); }
  T = clamp(T, -60.0, 1600.0);
  // sand that gets hot enough while dry fuses to glass
  if (T > 1000.0 && l0.x > 0.05 && wet < 0.25) { glass = min(glass + dt * (T - 1000.0) * 0.006, 1.0); }

  // ---- wetness: soaked under water and by rain or melt, dried by air, wind and heat
  wet += (1.0 - wet) * underWater * min(dt * 4.0, 1.0);
  wet += (U.wind.w * 400.0 + meltOf(l0.y, s0.y) * 40.0) * dt * (1.0 - wet);
  wet -= wet * dt * (0.004 + 0.0006 * max(T, 0.0) + 0.0004 * u) * (1.0 - underWater);
  wet -= dt * 0.0004 * max(T - 80.0, 0.0);
  wet = clamp(wet, 0.0, 1.0);
  // grip on loose sand: damp sand stands, sand under water slumps, glass is solid
  let hold = wet * (1.0 - underWater) + glass * 4.0;

  textureStore(oS, p, vec4f(wet, T, fuel, fire));
  textureStore(oX, p, vec4f(char, canopy, glass, hold));
}
`;

// The wind near the ground, 12 m to a cell: carried along by itself, kept from piling up by a pressure term,
// steered and sheltered by the land, slowed by trees, pulled toward fire, and pushed by the wind power.
//   wind  rgba16  velocity x, z (m/s), pressure, updraft (m/s)
export const WIND = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tWind : texture_2d<f32>;
@group(1) @binding(1) var tGround : texture_2d<f32>;
@group(1) @binding(2) var tL : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tX : texture_2d<f32>;
@group(1) @binding(5) var sLin : sampler;
@group(1) @binding(6) var oWind : texture_storage_2d<rgba16float, write>;

const C2 = 2500.0;      // square of the speed at which pressure evens out (m2/s2)
fn heightAt(q : vec2f) -> f32 {      // solid surface at a map position (nearest cell)
  let n = i32(U.a.w);
  let c = clamp(vec2i(q / U.a.z), vec2i(0), vec2i(n - 1));
  let l = textureLoad(tL, c, 0);
  return textureLoad(tGround, c, 0).r + l.x + l.y;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let nw = i32(textureDimensions(tWind).x); let p = vec2i(id.xy);
  if (p.x >= nw || p.y >= nw) { return; }
  let m = vec2i(nw - 1);
  let dt = U.a.x; let size = U.a.z * U.a.w; let cw = size / f32(nw);
  let uv = (vec2f(p) + 0.5) / f32(nw);
  let q = uv * size;
  let c0 = textureLoad(tWind, p, 0);
  let cL = textureLoad(tWind, max(p + vec2i(-1, 0), vec2i(0)), 0); let cR = textureLoad(tWind, min(p + vec2i(1, 0), m), 0);
  let cD = textureLoad(tWind, max(p + vec2i(0, -1), vec2i(0)), 0); let cU = textureLoad(tWind, min(p + vec2i(0, 1), m), 0);
  // carried along by itself
  let adv = textureSampleLevel(tWind, sLin, uv - c0.xy * dt / size, 0.0);
  var v = adv.xy;
  // pressure keeps air from piling up: it pushes out of crowded cells, and the push spreads at speed sqrt(C2)
  let div = (cR.x - cL.x + cU.y - cD.y) / (2.0 * cw);
  v -= dt * vec2f(cR.z - cL.z, cU.z - cD.z) / (2.0 * cw);
  var pr = (adv.z * 0.6 + 0.1 * (cL.z + cR.z + cD.z + cU.z)) * 0.985 - dt * C2 * div;
  v = mix(v, 0.25 * (cL.xy + cR.xy + cD.xy + cU.xy), 0.04);

  // the prevailing wind with gusts that travel along it
  let base = U.wind.xy;
  let bl = max(length(base), 0.01); let bd = base / bl;
  let gq = (q - base * U.a.y * 0.8) / 170.0;
  let gust = 1.0 + U.wind.z * (vnoise(gq) * 1.4 + vnoise(gq * 2.7 + 9.0) * 0.6 - 1.0);
  // the land: faster up the windward side and over the crest, slack in the lee
  let h0 = heightAt(q);
  let dirNow = normalize(v + bd * 0.5);
  let hUp1 = heightAt(q - dirNow * cw * 1.5); let hUp2 = heightAt(q - dirNow * cw * 4.0); let hUp3 = heightAt(q - dirNow * cw * 9.0);
  let hDn = heightAt(q + dirNow * cw * 1.5);
  let rise = (hDn - hUp1) / (3.0 * cw);                               // > 0 going uphill
  let shade = max(max((hUp1 - h0) / (1.5 * cw), (hUp2 - h0) / (4.0 * cw)), (hUp3 - h0) / (9.0 * cw)) - 0.10;
  let lee = clamp(shade * 3.5, 0.0, 1.0);
  let speedup = clamp(1.0 + 2.0 * rise, 0.45, 1.7);
  let want = base * gust * speedup * (1.0 - 0.88 * lee);
  v += (want - v) * (1.0 - exp(-dt / 2.5));
  // trees slow the air
  let canopy = textureSampleLevel(tX, sLin, uv, 0.0).y;
  v *= exp(-dt * 0.9 * canopy);
  // fire: hot air rises and the air around is drawn in
  let Tc = textureSampleLevel(tS, sLin, uv, 0.0).y;
  let e = 1.0 / f32(nw);
  let gT = vec2f(textureSampleLevel(tS, sLin, uv + vec2f(e, 0.0), 0.0).y - textureSampleLevel(tS, sLin, uv - vec2f(e, 0.0), 0.0).y,
                 textureSampleLevel(tS, sLin, uv + vec2f(0.0, e), 0.0).y - textureSampleLevel(tS, sLin, uv - vec2f(0.0, e), 0.0).y);
  v += clamp(gT, vec2f(-600.0), vec2f(600.0)) * 0.02 * dt;
  var up = mix(adv.w, clamp((Tc - 60.0) * 0.02, 0.0, 14.0), 0.2);

  // the wind power
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 1.0) { continue; }
    if (b.d.w < 0.5) {            // a gust or a stream: along its direction, in a band from the caster to the aim
      let f = falloff(strokeDist(b, q), b.p.z);
      v += b.d.xy * b.d.z * f * dt;
    } else {                      // a whirl: round the aim point, drawing in and up
      let r = q - b.p.xy; let d = length(r); let f = falloff(d, b.p.z);
      let rn = r / max(d, 0.5);
      v += (vec2f(-rn.y, rn.x) * 1.0 - rn * 0.35) * b.d.z * f * dt;
      up += b.d.z * 0.25 * f * dt;
    }
  }
  let sp = length(v); if (sp > 70.0) { v *= 70.0 / sp; }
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
  var want = vec4f(1.0, 0.0, 0.0, 0.0);
  for (var i = 0; i < 8; i++) {
    let b = U.brushes[i];
    if (b.p.w != 4.0) { continue; }
    let d = distance(q, b.p.xy); let f = falloff(d, b.p.z);
    if (b.d.w < 0.5) { want.x -= b.d.z * f; }                       // lighter (enough of it lifts)
    else if (b.d.w < 1.5) { want.x += b.d.z * f; }                  // heavier
    else {                                                          // pulled toward a point above the ground
      let r = b.p.xy - q;
      let wide = falloff(d, b.p.z * 2.2);
      want.x -= 1.25 * f + 0.6 * wide * (1.0 - f);
      let side = r / max(d, 1.0) * b.d.z * wide * (1.0 - f * 0.9);
      want = vec4f(want.x, want.y + side.x, want.z, want.w + side.y);
    }
  }
  let prev = textureLoad(tGrav, p, 0);
  textureStore(oGrav, p, mix(prev, want, 1.0 - exp(-U.a.x * 7.0)));
}
`;

// Reads the fields at a few places (the player, the aim point) into a small buffer for the game to read back.
// Per place, 16 numbers: solid height, water depth, ice, temperature | wind x, wind z, gravity, wetness |
//                        pull x, pull up, pull z, fire | sand, snow, leaves, height that lifted matter hangs at
export const PROBE = /* wgsl */`
${SIM_COMMON}
@group(1) @binding(0) var tGround : texture_2d<f32>;
@group(1) @binding(1) var tL : texture_2d<f32>;
@group(1) @binding(2) var tW : texture_2d<f32>;
@group(1) @binding(3) var tS : texture_2d<f32>;
@group(1) @binding(4) var tM : texture_2d<f32>;
@group(1) @binding(5) var tWind : texture_2d<f32>;
@group(1) @binding(6) var tGrav : texture_2d<f32>;
@group(1) @binding(7) var sLin : sampler;
@group(1) @binding(8) var<storage, read_write> outBuf : array<vec4f, 16>;
fn bil(t : texture_2d<f32>, q : vec2f) -> vec4f {
  let m = vec2i(i32(U.a.w) - 1);
  let f = q / U.a.z - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let a = textureLoad(t, clamp(i, vec2i(0), m), 0); let b = textureLoad(t, clamp(i + vec2i(1, 0), vec2i(0), m), 0);
  let c = textureLoad(t, clamp(i + vec2i(0, 1), vec2i(0), m), 0); let d = textureLoad(t, clamp(i + vec2i(1, 1), vec2i(0), m), 0);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
@compute @workgroup_size(1) fn main() {
  let size = U.a.z * U.a.w;
  for (var i = 0; i < 4; i++) {
    let q = U.probes[i].xy; let uv = q / size;
    let g = bil(tGround, q).r; let l = bil(tL, q); let w = bil(tW, q);
    let s = textureSampleLevel(tS, sLin, uv, 0.0); let mm = textureSampleLevel(tM, sLin, uv, 0.0);
    let wnd = textureSampleLevel(tWind, sLin, uv, 0.0); let gr = textureSampleLevel(tGrav, sLin, uv, 0.0);
    outBuf[i * 4] = vec4f(g + l.x + l.y + w.a, w.r, w.a, s.y);
    outBuf[i * 4 + 1] = vec4f(wnd.x, wnd.y, gr.x, s.x);
    outBuf[i * 4 + 2] = vec4f(gr.y, gr.z, gr.w, s.w);
    outBuf[i * 4 + 3] = vec4f(l.x, l.y, l.z, mm.z);
  }
}
`;
