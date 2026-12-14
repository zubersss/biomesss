// Wind with height (physics round W9; ?shear=0 for the build before). The wind grid holds the wind at a reference
// height, z_r = d + 10 m (the 10 m wind the weather and Wu's drag over water are given at, W8; the crowns' U_crit, W7,
// is at 13 m above d). Everything that feels the wind at another height scales and turns it from there, by arithmetic
// on the wind it already reads: no new fields, no new loads.
//   speed  the surface layer's log law, u(z) = (u* / kappa) ln((z - d) / z0), up to 100 m: u(z) / u(z_r) =
//          ln((z - d) / z0) / ln(10 / z0). Above it a power law of 1/7 (the outer layer) to the top of the boundary
//          layer at 1 km, and the same above that. Within a forest (under its top, h = d / 0.7) it dies away into
//          the crowns as exp(-a (1 - z / h)), a = 2.5 (Cionco 1965; Inoue 1963): some 8 % of the crown top's at the
//          ground. z0, the roughness length, by the land: open water 0.0002 m, snow 0.0005, desert flats 0.001,
//          prairie grass 0.03, forest 1 m with d = 0.7 h, some 21 m in the jungle (Stull 1988, Garratt 1992).
//   veer   the wind turns with height, to its right in the northern half of the world (the Ekman spiral): 25 degrees
//          from z_r to the top of the boundary layer (20 to 30 over land), growing with ln z. In the game's x, z a turn
//          to the right is +theta: (x, z) -> (x cos - z sin, x sin + z cos) (looking along -z, the right is +x).
export const SHEAR = typeof location === 'undefined' || new URLSearchParams(location.search).get('shear') !== '0';
export const PROFILE = { zr: 10, surfaceTop: 100, top: 1000, alpha: 1 / 7, veerDeg: 25, canopyA: 2.5 };
// z0 and d by place (a place's meta may set its own: meta.z0, meta.d)
const LAND = { desert: [0.001, 0], snow: [0.0005, 0], prairie: [0.03, 0], jungle: [1.0, 21], lab: [0.03, 0], test: [0.03, 0] };
export const WATER_Z0 = 0.0002;
export function landOf(meta) {
  const l = LAND[meta && meta.id] || [0.03, 0];
  return { z0: meta && meta.z0 !== undefined ? meta.z0 : l[0], d: meta && meta.d !== undefined ? meta.d : l[1] };
}
// The wind's speed at height z above the ground (m) as a share of the grid's (at z_r above d)
export function speedAt(z, z0, d = 0) {
  if (!SHEAR) return 1;
  const P = PROFILE;
  if (d > 0) { const h = d / 0.7; if (z < h) return speedAt(h, z0, d) * Math.exp(-P.canopyA * (1 - Math.max(z, 0) / h)); }
  const zz = Math.max(z - d, z0 * 1.0001), ln = x => Math.log(Math.max(x, z0 * 1.0001) / z0), ref = ln(P.zr);
  if (zz <= P.surfaceTop) return Math.max(ln(zz), Math.log(1.0001)) / ref;
  const top = ln(P.surfaceTop) / ref;
  return top * Math.pow(Math.min(zz, P.top) / P.surfaceTop, P.alpha);
}
// The turn (radians, to the right) at height z above the ground
export function veerAt(z, d = 0) {
  if (!SHEAR) return 0;
  const P = PROFILE, zz = Math.max(z - d, P.zr);
  return P.veerDeg * Math.PI / 180 * Math.min(Math.log(zz / P.zr) / Math.log(P.top / P.zr), 1);
}
// The grid's wind (wx, wz) as it blows at height z: out written into
export function windAtHeight(wx, wz, z, z0, d = 0, out = [0, 0]) {
  const f = speedAt(z, z0, d), a = veerAt(z, d), c = Math.cos(a), s = Math.sin(a);
  out[0] = (wx * c - wz * s) * f; out[1] = (wx * s + wz * c) * f;
  return out;
}
// The same as WGSL: fn shearAt(w : vec2f, z : f32, z0 : f32, d : f32) -> vec2f (z0 and d as the caller has them)
export function shearWGSL() {
  const P = PROFILE, f = x => x.toFixed(6);
  return SHEAR ? `fn shearAt(w : vec2f, z : f32, z0 : f32, d : f32) -> vec2f {
  // (within a forest, under its top h = d / 0.7, the wind dies away into the crowns from the top's)
  let hc = d / 0.7; let zt = select(z, max(z, hc), d > 0.0);
  let zz = max(zt - d, z0 * 1.0001); let lref = log(${f(P.zr)} / z0);
  var s = max(log(min(zz, ${f(P.surfaceTop)}) / z0), 0.0001) / lref;
  if (zz > ${f(P.surfaceTop)}) { s *= pow(min(zz, ${f(P.top)}) / ${f(P.surfaceTop)}, ${f(P.alpha)}); }
  if (d > 0.0 && z < hc) { s *= exp(-${f(P.canopyA)} * (1.0 - max(z, 0.0) / hc)); }
  let a = ${f(P.veerDeg * Math.PI / 180)} * clamp(log(max(z - d, ${f(P.zr)}) / ${f(P.zr)}) / ${f(Math.log(P.top / P.zr))}, 0.0, 1.0);
  let c = cos(a); let sn = sin(a);
  return vec2f(w.x * c - w.y * sn, w.x * sn + w.y * c) * s;
}` : `fn shearAt(w : vec2f, z : f32, z0 : f32, d : f32) -> vec2f { return w; }`;
}
