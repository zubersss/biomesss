import {
  casterSafe,
  columns,
  dawn,
  flightTrails,
  lantern,
  orbit,
  particleCarry,
  phaseOn,
  pilot,
  sandboxV2,
  surge
} from "./chunk.URYNQW55.js";

// src/core/math.js
var clamp = (x, a, b) => x < a ? a : x > b ? b : x;
var lerp = (a, b, t) => a + (b - a) * t;
var saturate = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
var smoothstep = (a, b, x) => {
  const t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
var TAU = Math.PI * 2;
var wrapAngle = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};
var damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
var mat4 = () => {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};
function perspectiveZO(out, fovY, aspect, near, far, reversed = true) {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[11] = -1;
  if (reversed) {
    out[10] = near / (far - near);
    out[14] = far * near / (far - near);
  } else {
    out[10] = far / (near - far);
    out[14] = far * near / (near - far);
  }
  return out;
}
function perspectiveNO(out, fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = 2 * far * near / (near - far);
  return out;
}
function lookAt(out, ex, ey, ez, tx, ty, tz, ux = 0, uy = 1, uz = 0) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz;
  let l = Math.hypot(zx, zy, zz) || 1;
  zx /= l;
  zy /= l;
  zz /= l;
  let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx;
  l = Math.hypot(xx, xy, xz) || 1;
  xx /= l;
  xy /= l;
  xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
  return out;
}
function mul(out, a, b) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    out[i * 4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[i * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[i * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[i * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  }
  return out;
}
function invert(out, m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1 / det;
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

// src/game/bendwarp.js
var BENDW = {
  edge: 0.65,
  // the share of the half width over which it eases out across the lane (at least)
  side: 0.6,
  // ... and out to at least this many times the most it moves the land, from the whole part
  sideMost: 700,
  // m: but no further than this from the whole part
  knee: 6,
  // m: how far round the knees at a and b are rounded (no more than a quarter of the lane)
  run: 1.5,
  // the run beyond b, in times the difference it gives back (at least the lane's own length)
  kneeF: 0.25
  // the knee at the run's end, as a share of the run
};
var hk = (x, e) => x <= -e ? 0 : x >= e ? x : (x + e) * (x + e) / (4 * e);
var hd = (x, e) => x <= -e ? 0 : x >= e ? 1 : (x + e) / (2 * e);
var ss = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function bendParams(b, out) {
  const ex = b.bx - b.ax, ez = b.bz - b.az, L = Math.hypot(ex, ez);
  if (L < 1 || !(b.on > 0)) return null;
  out[0] = b.ax;
  out[1] = b.az;
  out[2] = ex / L;
  out[3] = ez / L;
  out[4] = L;
  out[5] = b.k;
  out[6] = b.w;
  out[7] = b.on;
  return out;
}
function bendAtPoint(p, x, z, res) {
  res[0] = 0;
  res[1] = 1;
  res[2] = 0;
  const rx = x - p[0], rz = z - p[1], t = rx * p[2] + rz * p[3], s = Math.abs(rx * p[3] - rz * p[2]);
  const L = p[4], k = p[5], r = 1 / k - 1, D = L * r, w0 = p[6] * (1 - BENDW.edge), w1 = bendSide(p[6], D);
  if (s >= w1) return res;
  const F = Math.max(L, BENDW.run * Math.abs(D)), q2 = D / F;
  const e = Math.min(BENDW.knee, 0.25 * L), eF = BENDW.kneeF * F;
  if (t <= -e || t >= L + F + eF) return res;
  const G = (1 - ss(w0, w1, s)) * p[7];
  const o = r * hk(t, e) - (r + q2) * hk(t - L, e) + q2 * hk(t - L - F, eF);
  const d = r * hd(t, e) - (r + q2) * hd(t - L, e) + q2 * hd(t - L - F, eF);
  res[0] = G * o;
  res[1] = 1 + G * d;
  res[2] = G;
  return res;
}
var TMP = new Float32Array(3);
function bendUnwarp(p, px, pz, x, z, out) {
  out[0] = x;
  out[1] = z;
  if (!p || !(p[7] > 0)) return out;
  const oa = bendAtPoint(p, px, pz, TMP)[0];
  const ux = p[2], uz = p[3], tq = (x - p[0]) * ux + (z - p[1]) * uz, bx = x - ux * tq, bz = z - uz * tq;
  const M = bendMost(p) + Math.abs(oa) + 1;
  let lo = tq - M, hi = tq + M;
  for (let i = 0; i < 28; i++) {
    const m = (lo + hi) * 0.5;
    if (m + bendAtPoint(p, bx + ux * m, bz + uz * m, TMP)[0] - oa < tq) lo = m;
    else hi = m;
  }
  const t = (lo + hi) * 0.5;
  out[0] = bx + ux * t;
  out[1] = bz + uz * t;
  return out;
}
function bendSide(w, D) {
  return Math.max(w, w * (1 - BENDW.edge) + Math.min(BENDW.sideMost, BENDW.side * Math.abs(D)));
}
function bendMost(p) {
  return p ? Math.abs(p[4] * (1 / p[5] - 1)) * p[7] : 0;
}

// src/game/sword.js
var REC = 16;
var MAX_RECORDS = 512;
var EV = 24;
var MAX_EVENTS = 16;
var MAX_STAMPS = 64;
var FX = 16;
var MAX_FX = 64;
var K_LINE = 0;
var K_LEVEL = 1;
var K_SHAFT = 2;
var K_VOID = 3;
var F_CARVED = 1;
var F_RELEASED = 2;
var F_REALM2 = 4;
var F_INFINITE = 8;
var F_PENDING = 16;
var F_JOIN_A = 32;
var F_JOIN_B = 64;
var F_SEAM = 128;
var F_RAY = 256;
var F_FOLDED = 512;
var E_CUT = 1;
var E_RELEASE = 2;
var E_SEAL = 3;
var E_THING = 4;
var R_X0 = 0;
var R_Z0 = 1;
var R_X1 = 2;
var R_Z1 = 3;
var R_HALF = 4;
var R_DEPTH = 5;
var R_Y = 6;
var R_KIND = 7;
var R_FLAGS = 8;
var R_BORN = 9;
var R_HOLD = 10;
var R_A0 = 11;
var R_A1 = 12;
var R_GOLD = 13;
var R_HEAL = 14;
var R_ID = 15;
var V_TYPE = 0;
var V_REC = 1;
var V_KIND = 2;
var V_REALM = 3;
var V_X0 = 4;
var V_Z0 = 5;
var V_X1 = 6;
var V_Z1 = 7;
var V_HALF = 8;
var V_DEPTH = 9;
var V_Y = 10;
var V_REACH = 11;
var V_PX = 12;
var V_PY = 13;
var V_PZ = 14;
var V_DELAY = 15;
var V_NX = 16;
var V_NY = 17;
var V_NZ = 18;
var V_A0 = 19;
var V_A1 = 20;
var V_OX = 21;
var V_OZ = 22;
var V_FLAGS = 23;
var FX_SLASH = 0;
var FX_PHANTOM = 1;
var FX_RING = 2;
var FX_FLYING = 3;
var FX_RIFT = 4;
var FX_TIME = 5;
var FX_HALFRIM = 6;
var FX_SPARKS = 8;
var FX_ARC = 9;
var SWING_NONE = 0;
var SWING_CHOP = 1;
var SWING_SWEEP = 2;
var SWING_THRUST = 3;
var SWING_DASH = 4;
var SWING_SHEATHE = 5;
var SWING_GUARD = 6;
var SWING_GUIDE = 7;
var SWING_FLOAT = 8;
var SWING_TEAR = 9;
var SWING_STILL = 10;
var ABILITY_NAMES = [
  ["One Line", "Side Slash", "Flying Sword", "Iaido Dash", "Sword Ward"],
  ["Heaven Splitter", "Mountain Leveller", "Ten-Thousand Swords", "Space Cut", "Time Cut"]
];
var SWORD_WHOLE = 0.95;
var IAIDO_REACH = 500;
var SLIDERS = [
  // (the Side Slash reaches 3 to 150 m round the player: the Crescent's radius was 2 to 30 m)
  [
    { what: "depth", lo: 2, hi: 40, def: 12 },
    { what: "reach", lo: 3, hi: 150, def: 25 },
    { what: "depth", lo: 2, hi: 40, def: 6 },
    { what: "dash", lo: 6, hi: IAIDO_REACH, def: 40 },
    { what: "radius", lo: 3, hi: 12, def: 6 }
  ],
  [
    { what: "length", lo: 4, hi: 1500, whole: true, def: 600 },
    { what: "radius", lo: 10, hi: 1500, whole: true, def: 60 },
    { what: "depth", lo: 4, hi: 60, def: 12 },
    { what: "length", lo: 40, hi: 600, def: 120 },
    { what: "reach", lo: 50, hi: 1500, whole: true, def: Infinity }
  ]
];
var metres = (r) => (r < 20 ? r.toFixed(0) : r < 200 ? String(Math.round(r / 5) * 5) : String(Math.round(r / 50) * 50)) + " m";
var _slider = { value: 0, label: "", short: "" };
function swordSlider(realm, ability, area) {
  const s = SLIDERS[realm - 1][ability], a = clamp(area, 0, 1);
  if (s.whole && a >= SWORD_WHOLE) {
    _slider.value = Infinity;
    _slider.label = _slider.short = "whole map";
    return _slider;
  }
  const v = s.lo * Math.pow(s.hi / s.lo, s.whole ? a / SWORD_WHOLE : a);
  _slider.value = v;
  _slider.short = metres(v);
  _slider.label = s.what + " " + _slider.short;
  return _slider;
}
var CUT_DEPTH = { lo: 1, hi: 100, def: 30 };
var cutDepthAt = (a) => CUT_DEPTH.lo * Math.pow(CUT_DEPTH.hi / CUT_DEPTH.lo, clamp(a, 0, 1));
var cutDepthArea = (v) => clamp(Math.log(clamp(v, CUT_DEPTH.lo, CUT_DEPTH.hi) / CUT_DEPTH.lo) / Math.log(CUT_DEPTH.hi / CUT_DEPTH.lo), 0, 1);
function swordAreaFor(realm, ability, value) {
  const s = SLIDERS[realm - 1][ability];
  if (value === Infinity) return 1;
  const t = clamp(Math.log(Math.max(value, s.lo) / s.lo) / Math.log(s.hi / s.lo), 0, 1);
  return s.whole ? Math.min(t, 0.999) * SWORD_WHOLE : t;
}
var endsOf = (f) => (f | 0) & F_INFINITE ? 1 : (f | 0) & F_RAY ? 2 : 0;
function segDist(ev, o, x, z, ends) {
  const ax = ev[o + V_X0], az = ev[o + V_Z0], dx = ev[o + V_X1] - ax, dz = ev[o + V_Z1] - az, L2 = dx * dx + dz * dz;
  let t = L2 > 0 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0;
  if (ends === 0) t = clamp(t, 0, 1);
  else if (ends === 2) t = Math.max(t, 0);
  const px = ax + dx * t - x, pz = az + dz * t - z;
  return Math.sqrt(px * px + pz * pz);
}
function eventHits(ev, k, x, y0, y1, z, r) {
  const o = k * EV, type = ev[o + V_TYPE], kind = ev[o + V_KIND];
  if (type === E_THING) {
    if (segDist(ev, o, x, z, 0) > ev[o + V_REACH] + r) return false;
    const ny = ev[o + V_NY];
    if (Math.abs(ny) < 1e-4) return true;
    const y = ev[o + V_PY] - (ev[o + V_NX] * (x - ev[o + V_PX]) + ev[o + V_NZ] * (z - ev[o + V_PZ])) / ny;
    return y > y0 && y < y1;
  }
  if (type !== E_CUT) return false;
  if (kind === K_LEVEL) {
    const ox = x - ev[o + V_X0], oz = z - ev[o + V_Z0], d = Math.sqrt(ox * ox + oz * oz), y = ev[o + V_Y];
    if (d > ev[o + V_HALF] + r || y1 <= y) return false;
    const sweep = ev[o + V_A1];
    if (Math.abs(sweep) >= 6.2831 || d < 1e-3) return true;
    let a = Math.atan2(oz, ox) - ev[o + V_A0];
    if (sweep < 0) a = -a;
    a = (a % 6.283185 + 6.283185) % 6.283185;
    const pad = Math.min(Math.PI, r / d);
    return a <= Math.abs(sweep) + pad || a >= 6.283185 - pad;
  }
  if (y0 >= ev[o + V_Y]) return false;
  if (kind === K_SHAFT) {
    const ox = x - ev[o + V_X0], oz = z - ev[o + V_Z0], R = ev[o + V_HALF] + r;
    return ox * ox + oz * oz <= R * R;
  }
  return segDist(ev, o, x, z, endsOf(ev[o + V_FLAGS])) <= ev[o + V_HALF] + r;
}
function eventPlane(ev, k, x, y, z, seed, out) {
  const o = k * EV, kind = ev[o + V_KIND];
  let nx = ev[o + V_NX], ny = ev[o + V_NY], nz = ev[o + V_NZ], px = ev[o + V_PX], py = ev[o + V_PY], pz = ev[o + V_PZ];
  if (nx === 0 && ny === 0 && nz === 0) {
    if (ev[o + V_TYPE] === E_CUT && kind === K_LEVEL) {
      ny = 1;
      px = x;
      py = ev[o + V_Y];
      pz = z;
    } else if (kind === K_SHAFT) {
      nx = 1;
      px = ev[o + V_X0];
      py = y;
      pz = ev[o + V_Z0];
    } else {
      let dx = ev[o + V_X1] - ev[o + V_X0], dz = ev[o + V_Z1] - ev[o + V_Z0];
      const L = Math.sqrt(dx * dx + dz * dz) || 1;
      dx /= L;
      dz /= L;
      nx = -dz;
      nz = dx;
      px = ev[o + V_X0];
      py = y;
      pz = ev[o + V_Z0];
      const half = ev[o + V_HALF];
      if (half >= 1.2 && segDist(ev, o, x, z, endsOf(ev[o + V_FLAGS])) <= half) {
        const a = (seed - 0.5) * 2.0943951, c = Math.cos(a), s = Math.sin(a), tx = nx * c - nz * s;
        nz = nx * s + nz * c;
        nx = tx;
        px = x;
        pz = z;
      }
    }
  }
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  nx /= l;
  ny /= l;
  nz /= l;
  out[0] = nx;
  out[1] = ny;
  out[2] = nz;
  out[3] = -(nx * px + ny * py + nz * pz);
  return out;
}
function taperAt(u, L, half, flags) {
  const T = Math.min(0.5 * L, Math.max(0.25 * L, 8 * half)), f = flags | 0;
  let s = 1;
  if (!(f & (F_JOIN_A | F_INFINITE))) s = Math.min(s, u / T);
  if (!(f & (F_JOIN_B | F_INFINITE | F_RAY))) s = Math.min(s, (L - u) / T);
  s = s < 0 ? 0 : s > 1 ? 1 : s;
  return s * (2 - s);
}
var CARVE_HALF = 6.5;
var CORE_IN = 4.25;
var TAP_MS = 240;
var REACH1 = 150;
var HOLD = [1, 1];
var INTENT = 0.3;
var SPLIT_HOLD = 0.4;
var VOID_LIFE = 6;
var STOP_LIFE = 8;
var REWIND_LIFE = 3;
var STAMP_LIFE = 2;
var DIVE_T = 0.3;
var RING_SPEED = 42;
var STEEL = 0;
var GOLD = 1;
var QUEUE = 256;
var B_N = 96;
var B_M = 32;
var B_POOL = 65536;
var FOLD_AT = MAX_RECORDS - 16;
var RESCUE = 12;
var SAME = F_RELEASED | F_CARVED | F_REALM2 | F_SEAM;
var TAU2 = 6.283185307179586;
var SIDE_FAN = 3.49;
var hyp = (a, b) => Math.sqrt(a * a + b * b);
var wrap = (a) => {
  a = (a + Math.PI) % TAU2;
  if (a < 0) a += TAU2;
  return a - Math.PI;
};
var areaOf = (d, r) => 1 - smoothstep(0.5, 1, d / Math.max(r, 0.01));
var side = (b, o, x, z) => (b[o + 4] !== 0 || b[o + 5] !== 0) && (x - b[o]) * b[o + 4] + (z - b[o + 1]) * b[o + 5] < 0 ? 0 : 1;
function timeInto(b, x, z, out) {
  let scale = 1, rewind = 0;
  if (b) for (let k = 0; k < 8; k++) {
    const o = k * 12, s = b[o + 6];
    if (b[o + 3] !== 16 || s <= 0) continue;
    const f = areaOf(hyp(x - b[o], z - b[o + 1]), b[o + 2]) * side(b, o, x, z);
    if (f <= 0) continue;
    const mode = Math.round(b[o + 7]);
    if (mode === 1) scale = Math.max(scale, 1 + s * f);
    else if (mode === 2) rewind = Math.max(rewind, s * f);
    else scale *= 1 - s * f;
  }
  out.scale = scale;
  out.rewind = Math.min(1, rewind);
  return out;
}
var SWORD_HINTS = [
  [
    "hold and turn to draw the cut, let go to strike \xB7 tap cuts straight ahead \xB7 realm I cuts stay below the clouds",
    "hold on what to cut and turn: a level sweep round you at its height, out past it \xB7 tap: a full circle at the waist (the slider sets how far)",
    "hold: the sword follows your aim \xB7 tap: a bore straight down",
    "hold and turn to aim the dash, let go to cross \xB7 tap dashes straight ahead",
    "hold: blades circle you and cut what comes \xB7 tap: one parry all round"
  ],
  [
    "hold and turn to draw the cleft, let go to split the land \xB7 tap splits straight ahead (the slider sets how far)",
    "hold on the height to level and turn: everything above it round you is cut away, out past it \xB7 tap: a full circle at the aim's height",
    "hold: twelve swords follow your aim and cut a wide swath \xB7 tap: they pierce the ground at the aim",
    "hold and turn to draw the tear, let go to cut space \xB7 its two ends become one place",
    "stroke: stop time beyond the line \xB7 stroke again: cut the frozen world \xB7 tap: let it fall"
  ]
];
var Sword = class {
  constructor(powers) {
    this.powers = powers;
    this.clock = 0;
    this.realm = 1;
    this.ability = 0;
    this.active = false;
    this.warm = 0;
    this.records = new Float32Array(MAX_RECORDS * REC);
    this.count = 0;
    this.gen = 0;
    this.mitre = new Float32Array(MAX_RECORDS * 2);
    this.events = new Float32Array(MAX_EVENTS * EV);
    this.nEvents = 0;
    this.stamps = new Float32Array(MAX_STAMPS * 4);
    this.nStamps = 0;
    this.cloudBase = Infinity;
    this.fx = new Float32Array(MAX_FX * FX);
    this.nFx = 0;
    this.pose = new Float32Array([0, 0, 0, 1]);
    this.post = new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]);
    this.cam = new Float32Array([1, 0, 0, 0]);
    this.ward = new Float32Array(4);
    this.push = new Float32Array(2);
    this._t = { scale: 1, rewind: 0 };
    this._sliderV = 0;
    this._slR = 0;
    this._slA = -1;
    this._slX = -1;
    this._pendThing = new Float32Array(4 * EV);
    this._nPendThing = 0;
    this._lo = 0;
    this._hi = 0;
    this._tm = new Float64Array(2);
    this._aq = new Float64Array(3);
    this._meterQ = -1;
    this._meterS = "";
    this._areaNow = 0.5;
    this._cutDepth = CUT_DEPTH.def;
    this.meter = "";
    this.sounds = Array.from({ length: 8 }, () => ({ what: "", power: 0 }));
    this.nSounds = 0;
    this.flash = 0;
    this.dash = { on: false, t: 0, T: 0.15, x0: 0, z0: 0, x1: 0, z1: 0 };
    this.used = -1;
    this.held = false;
    this._nextId = 1;
    this._frame = 0;
    this._castFrame = -10;
    this._ev = new Float32Array(EV);
    this._q = new Float32Array(QUEUE * EV);
    this._qn = 0;
    this._fl = new Float32Array(MAX_FX * FX);
    this._flT = new Float32Array(MAX_FX);
    this._flA = new Float32Array(MAX_FX);
    this._flStill = new Uint8Array(MAX_FX);
    this._nfl = 0;
    this._stA = new Float32Array(MAX_STAMPS);
    this._born = new Float32Array(MAX_RECORDS);
    this._ox = new Float32Array(MAX_RECORDS * 2);
    this._s = { ab: 0, realm: 1, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, bear0: 0, sweep: 0, lastBear: 0, moved: false, started: false };
    this._due = {
      on: false,
      t: 0,
      ab: 0,
      realm: 1,
      tap: false,
      ax: 0,
      ay: 0,
      az: 0,
      bx: 0,
      by: 0,
      bz: 0,
      px: 0,
      pz: 0,
      py: 0,
      bear0: 0,
      sweep: 0,
      value: 0,
      whole: false,
      vx: 0,
      vz: 0,
      rx: 0,
      rz: 0
    };
    this._fly = { on: false, swarm: false, t: 0, x: 0, y: 0, z: 0, lx: 0, lz: 0, last: -1, depth: 6, sinceStamp: 0, startAt: 0, sig: false };
    this._wardS = { on: false, t: 0, r: 6 };
    this._dive = { on: false, t: 0, ax: 0, az: 0, g: 0 };
    this._rift = { on: false, t: 0, id: 0, ax: 0, az: 0, bx: 0, bz: 0, y: 0 };
    this._stop = { on: false, t: 0, mx: 0, mz: 0, nx: 0, nz: 0, R: 0, ax: 0, az: 0, bx: 0, bz: 0, y: 0, ox: 0, oz: 0, pending: 0, p: null };
    this._sheath = 0;
    this._swing = { kind: 0, t: 0, T: 1, hold: false };
    this._v = new Float64Array(8);
    this._v[3] = 0;
    this._v[4] = 1;
    this._v[1] = 0;
    this._v[2] = 0;
    this._shift = 0;
    this._v[5] = 1;
    this._v[0] = 0;
    this._ward2 = false;
    this._bOff = new Int32Array(B_N * B_N + 1);
    this._bPool = new Int16Array(B_POOL);
    this._bGen = -1;
    this._bAll = new Uint8Array(B_N * B_N);
    this._bSize = 3072;
    this._bDirty = true;
    this._tmp = { scale: 1, rewind: 0 };
    this._clip = new Float32Array(4);
    this._aim = { x: 0.5, y: 0.5, z: 0.5, hit: false, dist: 0.5, what: 0 };
    this._said = /* @__PURE__ */ new Set();
    this._ax = 0.5;
    this._az = 0.5;
    this._px = 0.5;
    this._pz = 0.5;
    this._far = false;
    this._inTick = false;
    this._what = 0;
    this._dt = 0.03;
  }
  // ---- the map and its size (the window)
  _map() {
    return this.powers && this.powers.map;
  }
  _size() {
    const m = this._map();
    return m && m.size ? m.size : this._bSize;
  }
  _ground(x, z) {
    const m = this._map();
    return m ? m.solidAt(x, z) : 0;
  }
  // ======== records ========
  // A new record; returns its index (or -1). Fields not given are 0, R_A0 1e4.
  _add(kind, x0, z0, x1, z1, half, depth, y, flags, hold, a0, a1, gold, ox, oz) {
    if (this.count >= FOLD_AT) this._full();
    if (this.count >= MAX_RECORDS) return -1;
    const i = this.count++, r = this.records, o = i * REC;
    r[o + R_X0] = x0;
    r[o + R_Z0] = z0;
    r[o + R_X1] = x1;
    r[o + R_Z1] = z1;
    r[o + R_HALF] = half;
    r[o + R_DEPTH] = depth;
    r[o + R_Y] = y;
    r[o + R_KIND] = kind;
    r[o + R_FLAGS] = flags;
    r[o + R_BORN] = this.clock;
    r[o + R_HOLD] = hold;
    r[o + R_A0] = a0;
    r[o + R_A1] = a1;
    r[o + R_GOLD] = gold;
    r[o + R_HEAL] = 0;
    r[o + R_ID] = this._nextId++;
    this.mitre[i * 2] = 0;
    this.mitre[i * 2 + 1] = 0;
    this._born[i] = 0;
    this._ox[i * 2] = ox;
    this._ox[i * 2 + 1] = oz;
    this.gen++;
    return i;
  }
  // Removes record i: the last moves into its place
  _remove(i) {
    const n = --this.count, r = this.records;
    if (i !== n) {
      r.copyWithin(i * REC, n * REC, n * REC + REC);
      this.mitre[i * 2] = this.mitre[n * 2];
      this.mitre[i * 2 + 1] = this.mitre[n * 2 + 1];
      this._born[i] = this._born[n];
      this._ox[i * 2] = this._ox[n * 2];
      this._ox[i * 2 + 1] = this._ox[n * 2 + 1];
      if (this._fly.last === n) this._fly.last = i;
    }
    for (let k = 0; k < this.nEvents; k++) {
      const o = k * EV + V_REC;
      if (this.events[o] === i) this.events[o] = -1;
      else if (this.events[o] === n) this.events[o] = i;
    }
    for (let k = 0; k < this._qn; k++) {
      const o = k * EV + V_REC;
      if (this._q[o] === i) this._q[o] = -1;
      else if (this._q[o] === n) this._q[o] = i;
    }
    if (this._fly.last === i && i === n) this._fly.last = -1;
    this.gen++;
  }
  _flags(i) {
    return this.records[i * REC + R_FLAGS] | 0;
  }
  _setFlags(i, f) {
    this.records[i * REC + R_FLAGS] = f;
    this.gen++;
  }
  _find(id) {
    for (let i = 0; i < this.count; i++) if (this.records[i * REC + R_ID] === id) return i;
    return -1;
  }
  // The list is nearly full (3.10): joined path records nearly in line are merged first; then the oldest records
  // that are not a live rift are folded (F_FOLDED: drawn no more, living in the fields only) and go on the next frame.
  _full() {
    const r = this.records;
    for (let i = 0; i < this.count && this.count >= FOLD_AT; i++) {
      const o = i * REC, f = r[o + R_FLAGS] | 0;
      if (r[o + R_KIND] !== K_LINE || !(f & F_JOIN_B) || f & (F_FOLDED | F_PENDING)) continue;
      for (let j = 0; j < this.count; j++) {
        const q2 = j * REC, g = r[q2 + R_FLAGS] | 0;
        if (j === i || r[q2 + R_KIND] !== K_LINE || !(g & F_JOIN_A) || g & (F_FOLDED | F_PENDING)) continue;
        if (Math.abs(r[q2 + R_X0] - r[o + R_X1]) > 1e-3 || Math.abs(r[q2 + R_Z0] - r[o + R_Z1]) > 1e-3) continue;
        if (r[q2 + R_HALF] !== r[o + R_HALF] || r[q2 + R_DEPTH] !== r[o + R_DEPTH]) break;
        if ((f & SAME) !== (g & SAME) || !(f & F_RELEASED) && Math.abs(r[q2 + R_BORN] - r[o + R_BORN]) > 0.5 || r[q2 + R_HOLD] !== r[o + R_HOLD]) break;
        const a1 = Math.atan2(r[o + R_Z1] - r[o + R_Z0], r[o + R_X1] - r[o + R_X0]), a2 = Math.atan2(r[q2 + R_Z1] - r[q2 + R_Z0], r[q2 + R_X1] - r[q2 + R_X0]);
        if (Math.abs(wrap(a2 - a1)) > 2 * Math.PI / 180) break;
        r[o + R_X1] = r[q2 + R_X1];
        r[o + R_Z1] = r[q2 + R_Z1];
        r[o + R_Y] = Math.max(r[o + R_Y], r[q2 + R_Y]);
        r[o + R_FLAGS] = f & ~F_JOIN_B | g & F_JOIN_B;
        this.mitre[i * 2 + 1] = this.mitre[j * 2 + 1];
        if (j === this._fly.last) this._fly.last = i;
        const last = this.count - 1;
        this._remove(j);
        if (i === last) i = j;
        i--;
        break;
      }
    }
    if (this.count < FOLD_AT) return;
    for (let n = 0; n < 16; n++) {
      let best = -1, bt = Infinity;
      for (let i = 0; i < this.count; i++) {
        const o = i * REC, f = r[o + R_FLAGS] | 0;
        if (f & (F_FOLDED | F_PENDING) || r[o + R_KIND] === K_VOID && this._rift.on && r[o + R_ID] === this._rift.id) continue;
        if (r[o + R_ID] < bt) {
          bt = r[o + R_ID];
          best = i;
        }
      }
      if (best < 0) break;
      r[best * REC + R_FLAGS] = r[best * REC + R_FLAGS] | 0 | F_FOLDED;
      this._born[best] = this._frame + 1;
    }
    this.gen++;
    if (this.count >= MAX_RECORDS) {
      for (let i = 0; i < this.count && this.count >= MAX_RECORDS; i++) if (this._flags(i) & F_FOLDED) {
        this._remove(i);
        i--;
      }
    }
  }
  // Joins record j to record i (j's A at i's B): flags and the mitres at the joint (the tangent of half the turn)
  _join(i, j) {
    const r = this.records, o = i * REC, q2 = j * REC;
    const a1 = Math.atan2(r[o + R_Z1] - r[o + R_Z0], r[o + R_X1] - r[o + R_X0]), a2 = Math.atan2(r[q2 + R_Z1] - r[q2 + R_Z0], r[q2 + R_X1] - r[q2 + R_X0]);
    const turn = -wrap(a2 - a1), m = Math.tan(turn / 2);
    r[o + R_FLAGS] = r[o + R_FLAGS] | 0 | F_JOIN_B;
    r[q2 + R_FLAGS] = r[q2 + R_FLAGS] | 0 | F_JOIN_A;
    this.mitre[i * 2 + 1] = m;
    this.mitre[j * 2] = m;
    this.gen++;
  }
  // ======== events ========
  // The event being made (this._ev) goes out: into this frame's list, or the queue. The CPU cuts happen as it goes out.
  _send() {
    if (this.nEvents < MAX_EVENTS) {
      this.events.set(this._ev, this.nEvents * EV);
      this._cpuCut(this.events, this.nEvents);
      this.nEvents++;
    } else if (this._qn < QUEUE) {
      this._q.set(this._ev, this._qn * EV);
      this._qn++;
    }
  }
  // An event for record i
  _recEvent(type, i) {
    const r = this.records, o = i * REC, e = this._ev;
    e.fill(0);
    e[V_TYPE] = type;
    e[V_REC] = i;
    e[V_KIND] = r[o + R_KIND];
    e[V_REALM] = (r[o + R_FLAGS] | 0) & F_REALM2 ? 2 : 1;
    e[V_X0] = r[o + R_X0];
    e[V_Z0] = r[o + R_Z0];
    e[V_X1] = r[o + R_X1];
    e[V_Z1] = r[o + R_Z1];
    e[V_HALF] = r[o + R_HALF];
    e[V_DEPTH] = r[o + R_DEPTH];
    e[V_Y] = r[o + R_Y];
    e[V_A0] = r[o + R_A0];
    e[V_A1] = r[o + R_A1];
    e[V_OX] = this._ox[i * 2];
    e[V_OZ] = this._ox[i * 2 + 1];
    e[V_FLAGS] = r[o + R_FLAGS];
    return e;
  }
  // ======== the CPU cuts (5.11): mist, bolts, the black hole, portals ========
  _cpuCut(ev, k) {
    const P = this.powers;
    if (!P) return;
    const o = k * EV, type = ev[o + V_TYPE];
    if (type !== E_CUT && type !== E_THING) return;
    const fogs = P._fogs;
    if (fogs) for (let n = fogs.length - 1; n >= 0; n--) {
      const p = fogs[n];
      if (p._cutAt === this._frame || !eventHits(ev, k, p.x, -1e4, 1e4, p.z, p.r)) continue;
      this._normalAt(ev, k, p.x, p.z);
      const nx = this._n0, nz = this._n1;
      p.r *= 0.7;
      p._cutAt = this._frame;
      p.vx += nx * 2;
      p.vz += nz * 2;
      if (P._puff) {
        P._puff(p.x - nx * p.r * 0.5, p.z - nz * p.r * 0.5, p.r, p.d, p.life, p.vx - nx * 4, p.vz - nz * 4);
        const q2 = fogs[fogs.length - 1];
        if (q2) {
          q2._cutAt = this._frame;
          q2.rise = p.rise;
          q2.steam = p.steam;
        }
      }
      p.x += nx * p.r * 0.5;
      p.z += nz * p.r * 0.5;
    }
    if (P._bolts) {
      for (const bt of P._bolts) if (eventHits(ev, k, bt.x, -1e4, 1e4, bt.z, 3)) bt.age = 1;
    }
    const h = P.hole;
    if (h && h.on && eventHits(ev, k, h.x, -1e4, 1e4, h.z, 12)) h.age = Math.max(h.age, 7.5 - 0.5);
    const E = P._ends;
    if (E && E.length && !(this._rift.on && ev[o + V_KIND] === K_VOID)) {
      let hit = false;
      for (const e of E) if (eventHits(ev, k, e.x, -1e4, 1e4, e.z, Math.max(0, P._pr * 0.9))) hit = true;
      if (hit) {
        for (const e of E) {
          this._normalAt(ev, k, e.x, e.z);
          const y = this._ground(e.x, e.z) + 0.5, tx = -this._n1, tz = this._n0;
          for (const sgn of [1, -1]) this._fxAdd(FX_HALFRIM, 0.5, 1, 0.5, e.x, y, e.z, e.x + this._n0 * sgn, y, e.z + this._n1 * sgn, P._pr, tx, tz, 0.5 + 0.5 * sgn);
        }
        E.length = 0;
        P._hold = null;
        if (this._rift.on) this._rift.portals = false;
      }
    }
  }
  // The cut's own horizontal normal at (x, z): into this._n0, this._n1 (for the mist and the portals)
  _normalAt(ev, k, x, z) {
    const o = k * EV;
    let nx = ev[o + V_NX], nz = ev[o + V_NZ];
    if (ev[o + V_TYPE] === E_CUT && ev[o + V_KIND] !== K_LINE && ev[o + V_KIND] !== K_VOID) {
      nx = x - ev[o + V_X0];
      nz = z - ev[o + V_Z0];
    } else if (!(nx || nz) || ev[o + V_TYPE] === E_THING) {
      const dx = ev[o + V_X1] - ev[o + V_X0], dz = ev[o + V_Z1] - ev[o + V_Z0];
      nx = -dz;
      nz = dx;
    }
    let l = hyp(nx, nz);
    if (l < 1e-6) {
      nx = 1;
      nz = 0;
      l = 1;
    }
    nx /= l;
    nz /= l;
    const s = (x - ev[o + V_X0]) * nx + (z - ev[o + V_Z0]) * nz < 0 ? -1 : 1;
    this._n0 = nx * s;
    this._n1 = nz * s;
  }
  // ======== sword light (8.2) ========
  // A sword-light instance that lives T seconds (still: it hangs unaging while time is stopped)
  _fxAdd(kind, T, realm, width, x0, y0, z0, x1, y1, z1, p2x = 0, p2y = 0, p2z = 0, seed = Math.random(), still = false) {
    let n = this._nfl;
    if (n >= MAX_FX) {
      let best = 0;
      for (let i = 1; i < n; i++) if (this._flA[i] / this._flT[i] > this._flA[best] / this._flT[best]) best = i;
      n = best;
    } else this._nfl++;
    const f = this._fl, o = n * FX;
    f[o] = kind;
    f[o + 1] = 0;
    f[o + 2] = realm;
    f[o + 3] = width;
    f[o + 4] = x0;
    f[o + 5] = y0;
    f[o + 6] = z0;
    f[o + 7] = 0;
    f[o + 8] = x1;
    f[o + 9] = y1;
    f[o + 10] = z1;
    f[o + 11] = 0;
    f[o + 12] = p2x;
    f[o + 13] = p2y;
    f[o + 14] = p2z;
    f[o + 15] = seed;
    this._flT[n] = Math.max(T, 1e-3);
    this._flA[n] = this._inTick ? -this._dt : 0;
    if (!this._inTick && this.nFx < MAX_FX) {
      this.fx.set(f.subarray(o, o + FX), this.nFx * FX);
      this.nFx++;
    }
  }
  // An instance for this frame only (the flying swords, the ward's blades, the rift, the time sheet)
  _fxNow(kind, age, realm, width, x0, y0, z0, x1, y1, z1, p2x = 0, p2y = 0, p2z = 0, seed = 0) {
    if (this.nFx >= MAX_FX) return;
    const f = this.fx, o = this.nFx++ * FX;
    f[o] = kind;
    f[o + 1] = age;
    f[o + 2] = realm;
    f[o + 3] = width;
    f[o + 4] = x0;
    f[o + 5] = y0;
    f[o + 6] = z0;
    f[o + 7] = 0;
    f[o + 8] = x1;
    f[o + 9] = y1;
    f[o + 10] = z1;
    f[o + 11] = 0;
    f[o + 12] = p2x;
    f[o + 13] = p2y;
    f[o + 14] = p2z;
    f[o + 15] = seed;
  }
  _say(what, power = 1) {
    if (this.nSounds < this.sounds.length) {
      const s = this.sounds[this.nSounds++];
      s.what = what;
      s.power = power;
    }
  }
  _stamp(x, z, R, burn) {
    let n = this.nStamps;
    if (n >= MAX_STAMPS) {
      let old = 0;
      for (let i = 1; i < n; i++) if (this._stA[i] > this._stA[old]) old = i;
      n = old;
    } else this.nStamps++;
    const s = this.stamps;
    s[n * 4] = x;
    s[n * 4 + 1] = z;
    s[n * 4 + 2] = R;
    s[n * 4 + 3] = burn;
    this._stA[n] = 0;
  }
  // a stamp every 120 m along a line to the sky, inside the window (8.6)
  _stampLine(ax, az, bx, bz, ends) {
    if (!this._clipLine(ax, az, bx, bz, ends)) return;
    const c = this._clip, L = hyp(c[2] - c[0], c[3] - c[1]), n = Math.min(MAX_STAMPS, Math.floor(L / 120) + 1);
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0.5;
      this._stamp(c[0] + (c[2] - c[0]) * t, c[1] + (c[3] - c[1]) * t, 160, 1.5);
    }
  }
  // The part of a line inside the window, into this._clip (x0, z0, x1, z1); ends: 0 the segment, 1 the whole line,
  // 2 the ray from A. False when none of it is inside.
  _clipLine(ax, az, bx, bz, ends) {
    const S = this._size(), dx = bx - ax, dz = bz - az;
    this._lo = ends === 1 ? -1e9 : 0;
    this._hi = ends === 0 ? 1 : 1e9;
    if (!this._slab(ax, dx, 0, S) || !this._slab(az, dz, 0, S)) return false;
    const t0 = this._lo, t1 = this._hi, c = this._clip;
    c[0] = ax + dx * t0;
    c[1] = az + dz * t0;
    c[2] = ax + dx * t1;
    c[3] = az + dz * t1;
    return true;
  }
  // The lowest built ground on a line inside the window, sampled every 24 m (Heaven Splitter's floor, 5)
  _lowest(ax, az, bx, bz, ends) {
    if (!this._clipLine(ax, az, bx, bz, ends)) return this._ground(ax, az);
    const c = this._clip, L = hyp(c[2] - c[0], c[3] - c[1]), n = Math.max(1, Math.ceil(L / 24));
    let lo = Infinity;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      lo = Math.min(lo, this._ground(c[0] + (c[2] - c[0]) * t, c[1] + (c[3] - c[1]) * t));
    }
    return lo;
  }
  // The highest built ground along a segment (for a line's top: rim + 40 m), every 6 m
  _highest(ax, az, bx, bz) {
    const L = hyp(bx - ax, bz - az), n = Math.max(1, Math.min(64, Math.ceil(L / 6)));
    let hi = -Infinity;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      hi = Math.max(hi, this._ground(ax + (bx - ax) * t, az + (bz - az) * t));
    }
    return hi;
  }
  // ======== every frame ========
  tick(dt, player, cam) {
    this._frame++;
    if (this.warm > 0) this.warm--;
    this.clock += dt;
    this.nEvents = 0;
    this.nFx = 0;
    this.nSounds = 0;
    this.flash = 0;
    this.used = -1;
    this._inTick = true;
    this._dt = dt;
    this.ward[3] = 0;
    const chosen = this._castFrame >= this._frame - 1;
    for (let i = this.count - 1; i >= 0; i--) if (this._born[i] && this._born[i] <= this._frame && this._flags(i) & F_FOLDED) this._remove(i);
    if (this._qn) {
      let n = 0;
      while (n < this._qn && this.nEvents < MAX_EVENTS) {
        const o = n * EV, q2 = this.nEvents * EV;
        for (let k = 0; k < EV; k++) this.events[q2 + k] = this._q[o + k];
        this._cpuCut(this.events, this.nEvents);
        this.nEvents++;
        n++;
      }
      this._q.copyWithin(0, n * EV, this._qn * EV);
      this._qn -= n;
    }
    const r = this.records;
    for (let i = 0; i < this.count; i++) {
      const o = i * REC, f = r[o + R_FLAGS] | 0, k = r[o + R_KIND];
      if (k !== K_LINE && k !== K_SHAFT || f & (F_RELEASED | F_PENDING | F_FOLDED)) continue;
      if (this.clock >= r[o + R_BORN] + r[o + R_HOLD]) {
        r[o + R_FLAGS] = f | F_RELEASED;
        this.gen++;
        this._recEvent(E_RELEASE, i);
        this._send();
      }
    }
    this._heal(dt);
    if (this._dive.on) {
      this._dive.t += dt;
      if (this._dive.t >= DIVE_T) this._dive.on = false;
      else this._diveDraw();
    }
    const d = this._due;
    if (d.on) {
      d.t -= dt;
      if (d.t <= 0) {
        d.on = false;
        this._strike(d, player, cam);
      }
    }
    if (this._sheath > 0) {
      this._sheath -= dt;
      if (this._sheath <= 0) {
        this._sheath = 0;
        this._say("sheath");
        this._say("cut", 1);
        this._swingTo(SWING_SHEATHE, 0.5);
      }
    }
    if (this.dash.on) {
      this.dash.t += dt;
      if (this.dash.t >= this.dash.T) this.dash.on = false;
    }
    this._riftTick(dt);
    this._stopTick(dt);
    for (let i = this.nStamps - 1; i >= 0; i--) {
      this._stA[i] += dt;
      if (this._stA[i] >= STAMP_LIFE) {
        const n = --this.nStamps;
        if (i !== n) {
          this.stamps.copyWithin(i * 4, n * 4, n * 4 + 4);
          this._stA[i] = this._stA[n];
        }
      }
    }
    const stopped = this._stop.on;
    for (let i = this._nfl - 1; i >= 0; i--) {
      if (!(stopped && this._flStill[i])) this._flA[i] += dt;
      if (this._flA[i] >= this._flT[i]) {
        const n = --this._nfl;
        if (i !== n) {
          this._fl.copyWithin(i * FX, n * FX, n * FX + FX);
          this._flT[i] = this._flT[n];
          this._flA[i] = this._flA[n];
          this._flStill[i] = this._flStill[n];
        }
      }
    }
    for (let i = 0; i < this._nfl && this.nFx < MAX_FX; i++) {
      const o = i * FX, q2 = this.nFx * FX, f = this.fx, l = this._fl;
      for (let k = 0; k < FX; k++) f[q2 + k] = l[o + k];
      f[q2 + 1] = this._flA[i] / this._flT[i];
      this.nFx++;
    }
    this._inTick = false;
    if (this._rift.on) {
      const R = this._rift;
      this._fxNow(FX_RIFT, R.t / VOID_LIFE, 2, 5, R.ax, R.y, R.az, R.bx, R.y, R.bz, 0, 40, 0, 0.37);
    }
    if (this._stop.on) {
      const S = this._stop;
      this._fxNow(FX_TIME, S.t / STOP_LIFE, 2, 30, S.ax, S.y, S.az, S.bx, S.y, S.bz, 0, 30, 0, 0.61);
    }
    this._showTick(dt, chosen, player);
    this.active = this.held || this._fly.on || this._wardS.on || this._rift.on || this._stop.on || d.on || this.dash.on || this._sheath > 0;
  }
  // The heal under rewind (3.9): only on frames where a rewind brush lives
  _heal(dt) {
    const b = this.powers && this.powers.b;
    if (!b || !this.count) return;
    let any = false;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] === 16 && b[o + 6] > 0 && Math.round(b[o + 7]) === 2) {
        any = true;
        break;
      }
    }
    if (!any) return;
    const r = this.records, t = this._tmp;
    for (let i = this.count - 1; i >= 0; i--) {
      const o = i * REC, k = r[o + R_KIND], f = r[o + R_FLAGS] | 0;
      if (f & F_PENDING) continue;
      let rw = 0;
      if (k === K_LINE || k === K_VOID) {
        const L = hyp(r[o + R_X1] - r[o + R_X0], r[o + R_Z1] - r[o + R_Z0]);
        rw = timeInto(b, (r[o + R_X0] + r[o + R_X1]) / 2, (r[o + R_Z0] + r[o + R_Z1]) / 2, t).rewind;
        if (L > 60) rw = Math.max(rw, Math.min(timeInto(b, r[o + R_X0], r[o + R_Z0], t).rewind, timeInto(b, r[o + R_X1], r[o + R_Z1], t).rewind));
      } else rw = timeInto(b, r[o + R_X0], r[o + R_Z0], t).rewind;
      if (rw <= 0) continue;
      const h = 1 - (1 - r[o + R_HEAL]) * Math.exp(-1.2 * rw * dt);
      r[o + R_HEAL] = h;
      if (h > 0.97 && !(k === K_VOID && this._rift.on && r[o + R_ID] === this._rift.id)) this._remove(i);
    }
  }
  // ======== the gesture (4) ========
  // cast(dt, input, player, aim, cam, mapSize) -> hint: only while the Sword is chosen or its stroke is held.
  cast(dt, input, player, aim, cam, mapSize) {
    this._castFrame = this._frame;
    if (mapSize) this._bSize = mapSize;
    const c = input.cast, s = this._s;
    if (!this.held) {
      this.realm = input.realm === 2 ? 2 : 1;
      this.ability = Math.max(0, Math.min(4, input.ability | 0));
    }
    const realm = this.held ? s.realm : this.realm, ab = this.held ? s.ab : this.ability;
    const area = input.area === void 0 ? 0.5 : input.area;
    if (realm !== this._slR || ab !== this._slA || area !== this._slX) {
      this._slR = realm;
      this._slA = ab;
      this._slX = area;
      this._sliderV = swordSlider(realm, ab, area).value;
    }
    const value = this._sliderV, sl = null;
    if (!this.held) this._cutDepth = input.cutDepth > 0 ? clamp(input.cutDepth, CUT_DEPTH.lo, CUT_DEPTH.hi) : CUT_DEPTH.def;
    let hint = "";
    if (!this.held) this.meter = "";
    let ax = aim.x, az = aim.z, ay = aim.y;
    const miss = aim.hit === false;
    if (realm === 1 && ab === 3) {
      this._dashAim(ax, ay, az, player, value, miss);
      const q2 = this._aq;
      ax = q2[0];
      ay = q2[1];
      az = q2[2];
    } else if (realm === 1) {
      const dx = ax - player.x, dz = az - player.z, d = hyp(dx, dz);
      if (d > REACH1) {
        ax = player.x + dx / d * REACH1;
        az = player.z + dz / d * REACH1;
        ay = this.floorAt(ax, az, this._ground(ax, az), true);
      }
    }
    if (miss) ay = this.floorAt(ax, az, this._ground(ax, az), true);
    this._far = miss && realm === 2;
    this._ax = ax;
    this._az = az;
    this._px = player.x;
    this._pz = player.z;
    if (c.pressed && !this.held) {
      this.held = true;
      s.ab = this.ability;
      s.realm = this.realm;
      s.ax = ax;
      s.ay = ay;
      s.az = az;
      s.bx = ax;
      s.by = ay;
      s.bz = az;
      s.bear0 = s.lastBear = Math.atan2(az - player.z, ax - player.x);
      s.sweep = 0;
      s.moved = false;
      s.started = false;
      this._say("draw", 0.5);
    }
    if (this.held && c.down) {
      if (!(this._far && s.realm === 2)) {
        s.bx = ax;
        s.by = ay;
        s.bz = az;
      }
      const bear = Math.atan2(az - player.z, ax - player.x);
      s.sweep = Math.max(-TAU2, Math.min(TAU2, s.sweep + wrap(bear - s.lastBear)));
      s.lastBear = bear;
      const L = hyp(s.bx - s.ax, s.bz - s.az);
      if (c.moved || L > 2) s.moved = true;
      if (c.heldMs > TAP_MS) hint = this._holding(dt, input, player, aim, cam, value, sl, L) || ABILITY_NAMES[s.realm - 1][s.ab];
    }
    if (this.held && c.released) {
      this.held = false;
      const tap = c.heldMs <= TAP_MS;
      if (this._fly.on) this._flyEnd();
      if (this._wardS.on) {
        this._wardS.on = false;
        this._say("ward", 0);
        this._swing.hold = false;
      }
      if (c.cancelled) hint = "cancelled";
      else if (tap) hint = this._tap(player, cam, ax, ay, az, value, input) || ABILITY_NAMES[s.realm - 1][s.ab];
      else if (!this._heldKind(s.ab, s.realm)) {
        if (hyp(s.bx - s.ax, s.bz - s.az) < 1.5 && !(s.ab === 1 && Math.abs(s.sweep) > 0.05)) hint = "cancelled";
        else hint = this._release(player, cam, value, input) || ABILITY_NAMES[s.realm - 1][s.ab];
      }
    }
    return hint;
  }
  _heldKind(ab, realm) {
    return ab === 4 && realm === 1 || ab === 2;
  }
  // I-3, I-5, II-3 act while held
  busy() {
    return this.held || this._fly.on || this._wardS.on;
  }
  // While held: the preview, the meter, and the held abilities' own work
  // The meter's words, made only when what they say changes (no garbage while a stroke is held)
  _meter(kind, v) {
    const q2 = kind * 1e6 + Math.round(v * 10);
    if (q2 !== this._meterQ) {
      this._meterQ = q2;
      this._meterS = kind === 0 ? v.toFixed(0) + " m" : kind === 1 ? "at " + v.toFixed(1) + " m" : kind === 2 ? "depth " + swordSlider(this._s.realm, this._s.ab, this._areaNow).short : kind === 3 ? "radius " + swordSlider(this._s.realm, this._s.ab, this._areaNow).short : kind === 5 ? "too far" : "beyond the line";
    }
    this.meter = this._meterS;
  }
  _holding(dt, input, player, aim, cam, value, sl, L) {
    this._areaNow = input.area === void 0 ? 0.5 : input.area;
    const s = this._s;
    if (s.ab === 2) {
      if (!s.started) {
        s.started = true;
        this._flyStart(player, cam, s.realm === 2, value);
      }
      this._flyMove(dt, player, cam, s.bx, s.by, s.bz);
      this._meter(2, value);
      return "";
    }
    if (s.ab === 4 && s.realm === 1) {
      if (!s.started) {
        s.started = true;
        this._wardS.on = true;
        this._wardS.t = 0;
        this._say("ward", 1);
        this.used = 4;
      }
      const W = this._wardS;
      W.t += dt;
      W.r = value;
      if (W.t > 20) {
        W.on = false;
        this._say("ward", 0);
        this._swing.hold = false;
        return "";
      }
      this._ward(player, 1);
      this._swing.kind = SWING_GUARD;
      this._swing.hold = true;
      this._swing.t = W.t % 1;
      this._swing.T = 1;
      this._meter(3, value);
      return "";
    }
    if (this._far && s.realm === 2) {
      this._meter(5, 0);
      return "";
    }
    if (s.ab === 1) this._meter(1, s.ay - this._ground(player.x, player.z));
    else if (s.ab === 3 && s.realm === 1) this._meter(0, Math.min(L, value));
    else if (s.ab === 4 && s.realm === 2 && this._stop.on && this._beyond((s.ax + s.bx) / 2, (s.az + s.bz) / 2) < 0) {
      this._meter(4, 0);
      return "beyond the line";
    } else this._meter(0, L);
    return "";
  }
  // The mark on the ground while the Sword is shown (4): kind 5 or 6. The ring abilities (Crescent, Leveller, the held
  // Ward) cut round the player, so their ring is round the player, as far as the cut will reach, with the arrow along
  // the stroke's bearing (review spec-1); the lines show A and the way to B, and before a press the Sword's own aim,
  // unclamped in realm II (review spec-7).
  mark(m) {
    const s = this._s, realm = this.held ? s.realm : this.realm, ab = this.held ? s.ab : this.ability;
    m.kind = realm === 2 ? 6 : 5;
    if (ab === 1 || ab === 4 && realm === 1) {
      const px = this._px, pz = this._pz, R = ab === 1 && this.held ? this._reach(this._sliderV, s.ax, s.az, px, pz) : this._sliderV;
      m.x = px;
      m.z = pz;
      m.r = R < 1e4 ? R : 0;
      m.arrow = 0;
      if (this.held && ab === 1) {
        const dx = s.bx - px, dz = s.bz - pz, L = hyp(dx, dz);
        if (L > 1e-3 && R < 1e4) {
          m.dx = dx / L;
          m.dz = dz / L;
          m.arrow = R;
        }
        m.glow = 1;
      }
      return;
    }
    if (this.held) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, L = hyp(dx, dz);
      m.x = s.ax;
      m.z = s.az;
      m.dx = L > 1e-3 ? dx / L : 0;
      m.dz = L > 1e-3 ? dz / L : 0;
      m.arrow = L;
      m.glow = 1;
    } else {
      m.x = this._ax;
      m.z = this._az;
      m.arrow = 0;
    }
    m.r = 0;
  }
  // How far a drawn Crescent or Leveller reaches round the player: the slider's radius, or out past what was pressed on
  _reach(value, ax, az, px, pz) {
    return value === Infinity ? value : Math.max(value, hyp(ax - px, az - pz) + 2);
  }
  // ---- a tap: the ability's quick form, along the view
  _tap(player, cam, ax, ay, az, value, input) {
    if (this._due.on) return "wait";
    const s = this._s, realm = s.realm, ab = s.ab;
    const yaw = cam && cam.yaw !== void 0 ? cam.yaw : player.yaw || 0, vx = Math.sin(yaw), vz = -Math.cos(yaw);
    const gy = this._ground(player.x, player.z), py = player.y === void 0 ? gy : player.y;
    const d = this._due;
    d.tap = true;
    d.ab = ab;
    d.realm = realm;
    d.px = player.x;
    d.pz = player.z;
    d.py = py;
    d.vx = vx;
    d.vz = vz;
    d.rx = -vz;
    d.rz = vx;
    d.value = value;
    d.whole = value === Infinity;
    d.ax = ax;
    d.ay = ay;
    d.az = az;
    d.bear0 = 0;
    d.sweep = TAU2;
    if (realm === 1) {
      if (ab === 0) {
        d.ax = player.x + vx * 1;
        d.az = player.z + vz * 1;
        d.bx = d.ax + vx * 12;
        d.bz = d.az + vz * 12;
      } else if (ab === 1) {
        d.ay = py + 1.1;
        this._lastR = value;
      } else if (ab === 3) {
        d.ax = player.x;
        d.az = player.z;
        d.bx = player.x + vx * value;
        d.bz = player.z + vz * value;
      } else if (ab === 4) {
        this._lastR = value;
      }
      this._strike(d, player, cam);
      return "";
    }
    if (ab === 0 || ab === 3) {
      const len = ab === 0 ? d.whole ? 600 : value : value;
      const half = ab === 0 ? d.whole ? 7.5 : Math.min(15, Math.max(1.5, len / 10)) / 2 : 2.5;
      d.ax = player.x + vx * (half + 4);
      d.az = player.z + vz * (half + 4);
      d.bx = d.ax + vx * len;
      d.bz = d.az + vz * len;
    }
    if (ab === 4) {
      if (this._stop.on) {
        this._stopEnd();
        return "time resumes";
      }
      const R = value === Infinity ? 1e5 : value;
      const P = this.powers;
      if (P && P._pulse) P._pulse(REWIND_LIFE, ax, az, R, 16, vx, vz, 1, 2, ay, 1, void 0, void 0, 0, true);
      this._say("resume", 0.6);
      this._blow(SWING_STILL, 0.8);
      return "drawn back toward how it was";
    }
    this._intentFor(d, player);
    return "";
  }
  // ---- a release of a drawn stroke (I-1, I-2, I-4, II-1, II-2, II-4, II-5)
  _release(player, cam, value, input) {
    if (this._due.on) return "wait";
    const s = this._s, d = this._due;
    const yaw = cam && cam.yaw !== void 0 ? cam.yaw : player.yaw || 0;
    d.tap = false;
    d.ab = s.ab;
    d.realm = s.realm;
    d.px = player.x;
    d.pz = player.z;
    d.py = player.y === void 0 ? this._ground(player.x, player.z) : player.y;
    d.vx = Math.sin(yaw);
    d.vz = -Math.cos(yaw);
    d.rx = -d.vz;
    d.rz = d.vx;
    d.ax = s.ax;
    d.ay = s.ay;
    d.az = s.az;
    d.bx = s.bx;
    d.by = s.by;
    d.bz = s.bz;
    d.bear0 = s.bear0;
    d.sweep = s.sweep;
    d.value = value;
    d.whole = value === Infinity;
    if (s.ab === 1) {
      d.value = this._reach(value, s.ax, s.az, player.x, player.z);
      this._lastR = d.value;
    }
    if (s.realm === 1) {
      if (s.ab === 3) {
        const dx = s.bx - player.x, dz = s.bz - player.z, L = hyp(dx, dz) || 1, k = Math.min(1, value / L);
        d.ax = player.x;
        d.az = player.z;
        d.bx = player.x + dx * k;
        d.bz = player.z + dz * k;
      }
      this._strike(d, player, cam);
      return "";
    }
    if (s.ab === 4 && this._stop.on) {
      return this._sever(d, player);
    }
    if (s.ab === 3 && hyp(d.bx - d.ax, d.bz - d.az) < 8) {
      const dx = d.bx - d.ax, dz = d.bz - d.az, L = hyp(dx, dz) || 1;
      d.bx = d.ax + dx / L * 8;
      d.bz = d.az + dz / L * 8;
    }
    this._intentFor(d, player);
    return "";
  }
  // The realm-II intent (8.5): 0.3 s (Heaven Splitter: 0.4 s of stopped time) before the strike
  _intentFor(d, player) {
    const P = this.powers;
    const swing = [SWING_CHOP, SWING_SWEEP, d.tap ? SWING_THRUST : SWING_GUIDE, SWING_TEAR, SWING_STILL][d.ab];
    if (d.ab === 0) {
      const L = d.whole ? 3e3 : hyp(d.bx - d.ax, d.bz - d.az);
      if (P && P._pulse) P._pulse(SPLIT_HOLD, (d.ax + d.bx) / 2, (d.az + d.bz) / 2, Math.min(L / 2 + 60, 1500), 16, 0, 0, 0.98, 3, d.ay, 1);
      d.t = SPLIT_HOLD;
    } else {
      if (P && P._pulse) P._pulse(0.5, player.x, player.z, 120, 16, 0, 0, 0.6, 0, d.ay, 1);
      d.t = INTENT;
    }
    d.on = true;
    this._v[1] = d.t;
    this._v[6] = d.t;
    this._swingTo(swing, 2 * d.t);
  }
  // ======== the strikes ========
  _strike(d, player, cam) {
    const realm = d.realm, ab = d.ab, P = this.powers, gold = realm === 2 ? GOLD : STEEL, f2 = realm === 2 ? F_REALM2 : 0;
    const hold = HOLD[realm - 1];
    this.used = (realm - 1) * 5 + ab;
    if (realm === 1) {
      this._v[3] = 1;
      this._v[4] = 0.92;
      this.cam[2] = Math.max(this.cam[2], 0.25);
      this.flash = Math.max(this.flash, 0.2);
    } else {
      this._v[3] = 1;
      this._v[4] = 0.85;
      this.cam[2] = Math.max(this.cam[2], 0.6);
      this.flash = Math.max(this.flash, 0.8);
      if (!(ab === 4 && d.tap)) this._say("heavy", 1);
    }
    const ox = d.px, oz = d.pz;
    if (realm === 1 && ab === 0) {
      const top = this._highest(d.ax, d.az, d.bx, d.bz) + 40;
      const i = this._line(d.ax, d.az, d.bx, d.bz, 0.15, d.value, top, 0, hold, 1e4, STEEL, ox, oz);
      this._fxAdd(FX_SLASH, 0.25, 1, 0.6, d.ax, this._ground(d.ax, d.az) + 1.2, d.az, d.bx, this._ground(d.bx, d.bz) + 1.2, d.bz, 0, 0, 0, Math.random(), i >= 0 && this._isPending(i));
      this._blow(SWING_CHOP, 0.4);
      this._say("cut", 0.6);
    } else if (ab === 1) {
      const R = d.value === Infinity ? 1e5 : d.value, y = d.ay;
      let a0 = d.bear0, sw = d.sweep;
      if (d.tap) {
        if (realm === 1) {
          sw = SIDE_FAN;
          a0 = Math.atan2(d.vz, d.vx) - sw / 2;
        } else {
          a0 = 0;
          sw = TAU2;
        }
      } else if (Math.abs(sw) < 0.05) {
        a0 = d.bear0 - 0.0873;
        sw = 0.1745;
      }
      this._level(d.px, d.pz, R, y, a0, sw, f2, gold, ox, oz);
      const fr = Math.min(R, 1500);
      this._fxAdd(FX_ARC, realm === 2 ? 0.35 / 0.4 : 0.2 / 0.4, realm, realm === 2 ? 3 : 1.2, d.px, y, d.pz, fr, a0, sw, realm === 2 ? 3 : 1.2, 0, 0);
      if (realm === 2) {
        const ns = Math.max(1, Math.min(8, Math.ceil(Math.abs(sw) / (Math.PI / 4))));
        for (let k = 0; k < ns; k++) {
          const b0 = a0 + sw * k / ns, b1 = a0 + sw * (k + 1) / ns;
          this._fxAdd(FX_SPARKS, 0.6, 2, 2, d.px + Math.cos(b0) * fr, y, d.pz + Math.sin(b0) * fr, d.px + Math.cos(b1) * fr, y, d.pz + Math.sin(b1) * fr);
        }
        this._fxAdd(FX_RING, fr / RING_SPEED + 0.25, 2, 2, d.px, y, d.pz, fr, 0, 0);
        if (P && P._pulse) P._pulse(fr * 1 / RING_SPEED + 0.25, d.px, d.pz, fr, 15, 0, 0, 0.5, 0, y, 0, void 0, void 0, RING_SPEED);
        this._say("heavy", 1);
        this._say("whoosh", 1);
        const pr = Math.min(fr, 40), ps = Math.sign(sw) * Math.min(Math.abs(sw), Math.PI / 2);
        this._phantom(d.px + Math.cos(a0) * pr, y, d.pz + Math.sin(a0) * pr, d.px + Math.cos(a0 + ps) * pr, y, d.pz + Math.sin(a0 + ps) * pr);
        if (y >= this.cloudBase - 40) this._stampDisc(d.px, d.pz, R, a0, sw, player);
      } else this._say("cut", 0.8);
      this._blow(SWING_SWEEP, 0.45);
    } else if (ab === 2) {
      const rad = realm === 2 ? 15 : 1.2, depth = realm === 2 ? 150 : d.value, g = this._ground(d.ax, d.az);
      const i = this._add(K_SHAFT, d.ax, d.az, 0, 0, rad, depth, realm === 2 ? 1e4 : g + 3, f2 | (rad >= 6.5 ? F_CARVED : 0), hold, 1e4, 0, gold, ox, oz);
      if (i >= 0) {
        if (this._pendingAt(d.ax, d.az, rad)) {
          this._setFlags(i, this._flags(i) | F_PENDING);
          this._stop.pending++;
        } else {
          const e = this._recEvent(E_CUT, i);
          e[V_NX] = d.rx;
          e[V_NY] = 0;
          e[V_NZ] = d.rz;
          e[V_PX] = d.ax;
          e[V_PY] = g;
          e[V_PZ] = d.az;
          this._send();
        }
      }
      this._fxAdd(FX_SLASH, 0.3, realm, realm === 2 ? 3 : 0.5, d.ax, g + (realm === 2 ? 300 : 12), d.az, d.ax, g, d.az);
      if (realm === 2) {
        this._fxAdd(FX_RING, 0.8, 2, 2, d.ax, g, d.az, 40, 0, 0);
        const V = this._dive;
        V.on = true;
        V.t = 0;
        V.ax = d.ax;
        V.az = d.az;
        V.g = g;
        this._diveDraw();
        this._phantom(d.ax - d.rx * 30, g, d.az - d.rz * 30, d.ax + d.rx * 30, g, d.az + d.rz * 30);
      } else this._say("thrust", 1);
      this._blow(SWING_THRUST, 0.35);
    } else if (realm === 1 && ab === 3) {
      const gx = (d.ax + d.bx) / 2, gz = (d.az + d.bz) / 2, py = this._ground(gx, gz) + 1.1;
      let tx = d.bx - d.ax, tz = d.bz - d.az;
      const L = hyp(tx, tz) || 1;
      tx /= L;
      tz /= L;
      const c = Math.cos(25 * Math.PI / 180), sn = Math.sin(25 * Math.PI / 180), rx = -tz, rz = tx;
      const ux = rx * c, uy = sn, uz = rz * c;
      let nx = uy * tz - uz * 0, ny = uz * tx - ux * tz, nz = ux * 0 - uy * tx;
      if (ny < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      const e = this._ev;
      e.fill(0);
      e[V_TYPE] = E_THING;
      e[V_REC] = -1;
      e[V_REALM] = 1;
      e[V_X0] = d.ax;
      e[V_Z0] = d.az;
      e[V_X1] = d.bx;
      e[V_Z1] = d.bz;
      e[V_REACH] = 2;
      e[V_PX] = gx;
      e[V_PY] = py;
      e[V_PZ] = gz;
      e[V_DELAY] = 0.6;
      e[V_NX] = nx;
      e[V_NY] = ny;
      e[V_NZ] = nz;
      e[V_A0] = 1e4;
      e[V_OX] = ox;
      e[V_OZ] = oz;
      if (!this._pendingAt(gx, gz, 0)) this._send();
      else if (this._nPendThing < 4) {
        this._pendThing.set(e, this._nPendThing * EV);
        this._nPendThing++;
      }
      const D = this.dash;
      D.on = true;
      D.t = 0;
      D.T = 0.15 + hyp(d.bx - d.ax, d.bz - d.az) / 800;
      D.x0 = d.ax;
      D.z0 = d.az;
      D.x1 = d.bx;
      D.z1 = d.bz;
      this._fxAdd(FX_SLASH, 0.6, 1, 0.08, d.ax, this._ground(d.ax, d.az) + 1.1, d.az, d.bx, this._ground(d.bx, d.bz) + 1.1, d.bz);
      {
        const wl = hyp(d.bx - d.ax, d.bz - d.az);
        if (wl > 10) this._wake(d.ax, d.az, d.bx - (d.bx - d.ax) / wl * 6, d.bz - (d.bz - d.az) / wl * 6, 5, 30);
      }
      this._sheath = 0.6;
      this._say("whoosh", 1);
      this._blow(SWING_DASH, 0.15);
      this._v[3] = 0;
      this.flash = 0;
    } else if (realm === 1 && ab === 4) {
      this._ward(player, 2);
      if (P && P._pulse) P._pulse(d.value / RING_SPEED + 0.25, player.x, player.z, d.value, 15, 0, 0, 0.3, 0, this._ground(player.x, player.z), 0, void 0, void 0, RING_SPEED);
      this._fxAdd(FX_RING, 0.4, 1, 1, player.x, this._ground(player.x, player.z) + 1, player.z, d.value, 0, 0);
      this._say("parry", 1);
      this._blow(SWING_GUARD, 0.4);
    } else if (realm === 2 && ab === 0) {
      this._splitter(d, ox, oz);
    } else if (realm === 2 && ab === 3) {
      this._tear(d, ox, oz);
    } else if (realm === 2 && ab === 4) {
      this._stopStart(d, player);
    }
    if (P) P.flash = Math.max(P.flash || 0, this.flash);
  }
  // A LINE record (with the pending rule of 6.2) and its E_CUT
  _line(ax, az, bx, bz, half, depth, top, flags, hold, a0, gold, ox, oz) {
    const i = this._add(K_LINE, ax, az, bx, bz, half, depth, top, flags | (half >= 6.5 ? F_CARVED : 0), hold, a0, 0, gold, ox, oz);
    if (i < 0) return i;
    if (!(flags & (F_INFINITE | F_RAY)) && this._pendingSeg(ax, az, bx, bz, half)) {
      this._setFlags(i, this._flags(i) | F_PENDING);
      this._stop.pending++;
    } else {
      this._recEvent(E_CUT, i);
      this._send();
    }
    return i;
  }
  _isPending(i) {
    return !!(this._flags(i) & F_PENDING);
  }
  // Does a cut lie more than `half` beyond a live stop's line (and within its reach)? Then it waits (6.2).
  _beyond(x, z) {
    const S = this._stop;
    return (x - S.mx) * S.nx + (z - S.mz) * S.nz;
  }
  _pendingSeg(ax, az, bx, bz, half) {
    const S = this._stop;
    if (!S.on) return false;
    const R = S.R, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    return Math.min(this._beyond(ax, az), this._beyond(bx, bz)) > half && hyp(mx - S.mx, mz - S.mz) < R;
  }
  _pendingAt(x, z, r) {
    const S = this._stop;
    return S.on && this._beyond(x, z) > r && hyp(x - S.mx, z - S.mz) < S.R;
  }
  _level(cx, cz, R, y, a0, sw, f2, gold, ox, oz) {
    const i = this._add(K_LEVEL, cx, cz, 0, 0, R, 0, y, f2 | F_CARVED, 0, a0, sw, gold, ox, oz);
    if (i < 0) return i;
    if (this._pendingAt(cx, cz, Math.min(R, 1e4))) {
      this._setFlags(i, this._flags(i) | F_PENDING);
      this._stop.pending++;
    } else {
      this._recEvent(E_CUT, i);
      this._send();
    }
    return i;
  }
  // a Leveller's disc stamps: round the rim every 120 m and over the disc on a 240 m grid, nearest the player first
  _stampDisc(cx, cz, R, a0, sw, player) {
    const S = this._size(), r = Math.min(R, S * 1.5), inSector = (x, z) => {
      const dx = x - cx, dz = z - cz, d = hyp(dx, dz);
      if (d > r) return false;
      if (Math.abs(sw) >= TAU2 - 1e-3 || d < 1) return true;
      let a = Math.atan2(dz, dx) - a0;
      if (sw < 0) a = -a;
      a = (a % TAU2 + TAU2) % TAU2;
      return a <= Math.abs(sw);
    };
    const pts = [];
    const n = Math.min(400, Math.ceil(Math.abs(sw) * r / 120));
    for (let k = 0; k <= n; k++) {
      const a = a0 + sw * k / Math.max(1, n), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (x > -200 && z > -200 && x < S + 200 && z < S + 200) pts.push(x, z);
    }
    for (let x = Math.max(0, cx - r); x <= Math.min(S, cx + r); x += 240) for (let z = Math.max(0, cz - r); z <= Math.min(S, cz + r); z += 240) if (inSector(x, z)) pts.push(x, z);
    const idx = [];
    for (let k = 0; k < pts.length; k += 2) idx.push(k);
    idx.sort((a, b) => hyp(pts[a] - player.x, pts[a + 1] - player.z) - hyp(pts[b] - player.x, pts[b + 1] - player.z));
    for (let k = 0; k < Math.min(MAX_STAMPS, idx.length); k++) this._stamp(pts[idx[k]], pts[idx[k] + 1], 160, 1.5);
  }
  // the realm-II phantom blade along a cut, with its afterimages (the show draws them from one instance)
  _phantom(x0, y0, z0, x1, y1, z1) {
    this._fxAdd(FX_PHANTOM, 0.45, 2, 2.5, x0, y0 + 2, z0, x1, y1 + 2, z1);
  }
  // the Sky Piercer's twelve swords this frame: from a ring 300 m up down onto the aim in DIVE_T s (p2.x = 1: their
  // trails keep their places across the long steps of the dive)
  _diveDraw() {
    const V = this._dive, e = smoothstep(0, 1, V.t / DIVE_T);
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU2, sx = V.ax + Math.cos(a) * 12, sy = V.g + 300, sz = V.az + Math.sin(a) * 12;
      const x = sx + (V.ax - sx) * e, y = sy + (V.g - sy) * e, z = sz + (V.az - sz) * e, dx = V.ax - sx, dy = V.g - sy, dz = V.az - sz, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      this._fxNow(FX_FLYING, V.t / DIVE_T, 2, 3, x, y, z, x + dx / l, y + dy / l, z + dz / l, 1, 0, 0, k / 12);
    }
  }
  // II-1 Heaven Splitter (5)
  _splitter(d, ox, oz) {
    let ax = d.ax, az = d.az, bx = d.bx, bz = d.bz, flags = F_REALM2;
    const L = hyp(bx - ax, bz - az);
    let half = Math.min(15, Math.max(1.5, L / 10)) / 2;
    if (d.whole) {
      half = 7.5;
      if (d.tap) flags |= F_RAY;
      else {
        const da = hyp(ax - d.px, az - d.pz), db = hyp(bx - d.px, bz - d.pz);
        if (db < da) {
          let t2 = ax;
          ax = bx;
          bx = t2;
          t2 = az;
          az = bz;
          bz = t2;
        }
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = ((d.px - ax) * dx + (d.pz - az) * dz) / l2;
        const cx = ax + dx * Math.min(t, 0), cz = az + dz * Math.min(t, 0);
        flags |= hyp(d.px - cx, d.pz - cz) <= half + 3 ? F_RAY : F_INFINITE;
        if (flags & F_INFINITE) {
          ax = d.ax;
          az = d.az;
          bx = d.bx;
          bz = d.bz;
        }
      }
    }
    const ends = endsOf(flags);
    const top = 1e4;
    const i = this._line(ax, az, bx, bz, half, this._cutDepth || CUT_DEPTH.def, top, flags, HOLD[1], 1e4, GOLD, ox, oz);
    const gy = this._ground((ax + bx) / 2, (az + bz) / 2);
    let x0 = ax, z0 = az, x1 = bx, z1 = bz;
    if (ends && this._clipLine(ax, az, bx, bz, ends)) {
      const c = this._clip;
      x0 = c[0];
      z0 = c[1];
      x1 = c[2];
      z1 = c[3];
    }
    this._phantom(x0, gy, z0, x1, gy, z1);
    this._fxAdd(FX_SLASH, 0.35, 2, 3, x0, gy + 1.5, z0, x1, gy + 1.5, z1, 0, 0, 0, Math.random(), i >= 0 && this._isPending(i));
    this._stampLine(ax, az, bx, bz, ends);
    this._blow(SWING_CHOP, 0.45);
    const wr = half + 5, wl = hyp(x1 - x0, z1 - z0);
    if (wl > wr + 8) this._wake(x0 + (x1 - x0) / wl * (wr + 3), z0 + (z1 - z0) / wl * (wr + 3), x1, z1, wr, 25);
  }
  // The blade's wake: the air it parted rushes along the cut after it, from the near end toward the far one. It is a
  // gust of the Wind's own kind (a body of wind that travels, with a small fan of force where it sets out), so
  // everything the wind already moves answers a cut: the grass bows along it and torn blades and petals fly, dust and
  // snow rise along the stroke, flames, embers, smoke and mist lean and stream that way, water is ruffled. It runs at
  // 80 m/s for at most 220 m (under three seconds), and leaves nothing behind.
  // (DUST: a wind brush's last value is how thickly dust is born under it. The Wind's gust passes 1, a chance of one
  // in two a step, and under a wake that laid one pale sheet over the dunes, wider than the cut and hiding it. An
  // eighth of that: streaks along the lips.)
  _wake(ax, az, bx, bz, r, s) {
    const P = this.powers;
    if (!P || !P._pulse) return;
    const L = hyp(bx - ax, bz - az);
    if (L < 2) return;
    const tx = (bx - ax) / L, tz = (bz - az) / L, sp = 80, run = Math.min(L, 220), y = this._ground(ax, az);
    const p = P._pulse(0.4 + run / sp, ax, az, r, 1, tx, tz, s, 0, y, 0.12);
    p.vx = tx * sp;
    p.vz = tz * sp;
    const fr = Math.min(r * 1.5, run + 40);
    P._pulse(fr / RING_SPEED + 0.25, ax, az, fr, 15, tx, tz, 0.25, 0, y, 0.55, void 0, void 0, RING_SPEED);
  }
  // II-4 Space Cut (6.1)
  _tear(d, ox, oz) {
    const P = this.powers;
    if (this._rift.on) this._seal();
    const i = this._add(K_VOID, d.ax, d.az, d.bx, d.bz, 2.5, 1e4, 1e4, F_REALM2, VOID_LIFE, 1e4, 0, GOLD, ox, oz);
    if (i < 0) return;
    this._recEvent(E_CUT, i);
    this._send();
    const R = this._rift;
    R.on = true;
    R.t = 0;
    R.id = this.records[i * REC + R_ID];
    let ax = d.ax, az = d.az, bx = d.bx, bz = d.bz;
    if (-(bz - az) * (d.px - ax) + (bx - ax) * (d.pz - az) > 0) {
      let t = ax;
      ax = bx;
      bx = t;
      t = az;
      az = bz;
      bz = t;
    }
    R.ax = ax;
    R.az = az;
    R.bx = bx;
    R.bz = bz;
    R.y = this._ground((ax + bx) / 2, (az + bz) / 2);
    if (P && P._exit) {
      const a = { x: d.ax, z: d.az, open: 0 }, b = { x: d.bx, z: d.bz, open: 0 };
      P._exit(b, a, d.bx, d.bz, this._size());
      P._ends.length = 0;
      P._ends.push(a, b);
      P._pr = Math.min(8, 0.45 * hyp(d.bx - d.ax, d.bz - d.az));
      P._plife = VOID_LIFE;
      P._hold = null;
      R.portals = true;
      R.endA = a;
      R.endB = b;
    }
    this._phantom(d.ax, R.y, d.az, d.bx, R.y, d.bz);
    this._stampLine(d.ax, d.az, d.bx, d.bz, 0);
    this._say("rift", 1);
    this._blow(SWING_TEAR, 0.9);
  }
  _riftTick(dt) {
    const R = this._rift;
    if (!R.on) return;
    R.t += dt;
    const i = this._find(R.id);
    if (i < 0) {
      R.on = false;
      return;
    }
    if (R.t >= VOID_LIFE) this._seal();
  }
  // The rift seals: a flash, a ring of force, E_SEAL, and the record becomes a hairline seam
  _seal() {
    const R = this._rift, P = this.powers, i = this._find(R.id);
    R.on = false;
    if (i < 0) return;
    const r = this.records, o = i * REC, mx = (r[o + R_X0] + r[o + R_X1]) / 2, mz = (r[o + R_Z0] + r[o + R_Z1]) / 2, L = hyp(r[o + R_X1] - r[o + R_X0], r[o + R_Z1] - r[o + R_Z0]);
    this._recEvent(E_SEAL, i);
    this._send();
    r[o + R_KIND] = K_LINE;
    r[o + R_HALF] = 0.15;
    r[o + R_DEPTH] = 20;
    r[o + R_FLAGS] = (r[o + R_FLAGS] | 0 | F_SEAM | F_RELEASED) & ~F_PENDING;
    r[o + R_BORN] = this.clock;
    r[o + R_HOLD] = 0;
    r[o + R_A0] = 1e4;
    r[o + R_Y] = this._ground(mx, mz) + 40;
    this.gen++;
    if (P) {
      P.flash = Math.max(P.flash || 0, 1);
      this.flash = Math.max(this.flash, 1);
      if (P._pulse) P._pulse(0.5 * L / RING_SPEED + 0.25, mx, mz, 0.5 * L, 15, 0, 0, 0.6, 0, this._ground(mx, mz), 0, void 0, void 0, RING_SPEED);
      if (R.portals && P._ends && P._ends.length === 2 && P._ends[0] === R.endA && P._ends[1] === R.endB) {
        P._ends.length = 0;
        P._hold = null;
      }
    }
    R.portals = false;
    this._say("seal", 1);
  }
  // Where a player who fell 8 m into the open rift comes out: the far end (from where they fell in), or null
  riftFall(x, y, z) {
    const R = this._rift;
    if (!R.on) return null;
    const dx = R.bx - R.ax, dz = R.bz - R.az, L = hyp(dx, dz) || 1, u = ((x - R.ax) * dx + (z - R.az) * dz) / L, v = (-(x - R.ax) * dz + (z - R.az) * dx) / L;
    if (u < 0 || u > L || Math.abs(v) > 2.5 || y > this._ground(x, z) - 8) return null;
    const toB = u < L / 2, ex = toB ? R.bx + dx / L * 4 : R.ax - dx / L * 4, ez = toB ? R.bz + dz / L * 4 : R.az - dz / L * 4;
    const out = this._fall || (this._fall = [0, 0]);
    out[0] = ex;
    out[1] = ez;
    return out;
  }
  // II-5 Time Cut: the stop (6.2)
  _stopStart(d, player) {
    const P = this.powers, S = this._stop;
    const dx = d.bx - d.ax, dz = d.bz - d.az, L = hyp(dx, dz) || 1;
    let nx = -dz / L, nz = dx / L;
    const mx = (d.ax + d.bx) / 2, mz = (d.az + d.bz) / 2;
    if ((d.px - mx) * nx + (d.pz - mz) * nz > 0) {
      nx = -nx;
      nz = -nz;
    }
    const R = d.value === Infinity ? 1e5 : d.value;
    S.on = true;
    S.t = 0;
    S.mx = mx;
    S.mz = mz;
    S.nx = nx;
    S.nz = nz;
    S.R = R;
    S.pending = 0;
    S.ox = d.px;
    S.oz = d.pz;
    if (-dz * nx + dx * nz >= 0) {
      S.ax = d.ax;
      S.az = d.az;
      S.bx = d.bx;
      S.bz = d.bz;
    } else {
      S.ax = d.bx;
      S.az = d.bz;
      S.bx = d.ax;
      S.bz = d.az;
    }
    S.y = this._ground(mx, mz);
    S.p = P && P._pulse ? P._pulse(STOP_LIFE, mx, mz, R, 16, nx, nz, 0.98, 3, d.ay, 1, void 0, void 0, 0, true) : null;
    this._say("stop", 1);
    this._blow(SWING_STILL, 1.2);
  }
  // A severing stroke into the frozen world: a pending LINE exactly A -> B, or refused on the running side
  _sever(d, player) {
    const S = this._stop, mx = (d.ax + d.bx) / 2, mz = (d.az + d.bz) / 2;
    if (this._beyond(mx, mz) < 0) {
      this.meter = "beyond the line";
      return "beyond the line";
    }
    if (S.pending >= 8) return "eight cuts wait already";
    const L = hyp(d.bx - d.ax, d.bz - d.az), half = Math.min(15, Math.max(1.5, L / 10)) / 2;
    const low = this._lowest(d.ax, d.az, d.bx, d.bz, 0);
    const i = this._add(K_LINE, d.ax, d.az, d.bx, d.bz, half, 60, 1e4, F_PENDING | F_REALM2 | (half >= 6.5 ? F_CARVED : 0), HOLD[1], low - 20, 0, GOLD, d.px, d.pz);
    if (i >= 0) S.pending++;
    const gy = this._ground(mx, mz);
    this._fxAdd(FX_SLASH, 0.6, 2, 1.5, d.ax, gy + 1.5, d.az, d.bx, gy + 1.5, d.bz, 0, 0, 0, Math.random(), true);
    this.used = 9;
    this._say("cut", 0.7);
    this._blow(SWING_STILL, 0.6);
    return "the cut waits in stopped time";
  }
  _stopTick(dt) {
    const S = this._stop;
    if (!S.on) return;
    S.t += dt;
    if (S.t >= STOP_LIFE) this._stopEnd();
  }
  // Time resumes: the stop's pulse ends, every pending record lands in this frame (past 16, on the next ones)
  _stopEnd() {
    const S = this._stop, p = S.p;
    S.on = false;
    if (p && p.args[3] === 16 && Math.round(p.args[7]) === 3 && Math.abs(p.args[4] - S.nx) < 1e-4 && Math.abs(p.args[5] - S.nz) < 1e-4 && Math.abs(p.args[0] - S.mx) < 0.01 && Math.abs(p.args[1] - S.mz) < 0.01) p.t = 0;
    S.p = null;
    const r = this.records;
    for (let i = 0; i < this.count; i++) {
      const o = i * REC, f = r[o + R_FLAGS] | 0;
      if (!(f & F_PENDING)) continue;
      r[o + R_FLAGS] = f & ~F_PENDING;
      r[o + R_BORN] = this.clock;
      this.gen++;
      this._recEvent(E_CUT, i);
      this._send();
    }
    S.pending = 0;
    for (let k = 0; k < this._nPendThing; k++) {
      this._ev.set(this._pendThing.subarray(k * EV, k * EV + EV));
      this._send();
    }
    this._nPendThing = 0;
    this._say("resume", 1);
  }
  // ---- the flying sword and the swarm (I-3, II-3)
  _flyStart(player, cam, swarm, value) {
    const F = this._fly, s = this._s;
    F.on = true;
    F.swarm = swarm;
    F.t = 0;
    F.x = s.ax;
    F.z = s.az;
    F.y = s.ay + 1;
    F.lx = s.ax;
    F.lz = s.az;
    F.last = -1;
    F.depth = value;
    F.sinceStamp = 1e9;
    F.sig = false;
    F.startAt = swarm ? INTENT : 0;
    this.used = swarm ? 7 : 2;
    if (swarm) {
      const P = this.powers;
      if (P && P._pulse) P._pulse(0.5, player.x, player.z, 120, 16, 0, 0, 0.6, 0, s.ay, 1);
      this._v[1] = INTENT;
      this._v[6] = INTENT;
      this._say("swarm", 1);
    } else this._say("fly", 1);
    this._swingTo(SWING_GUIDE, 0.5, true);
  }
  _flyMove(dt, player, cam, tx, ty, tz) {
    const F = this._fly;
    if (!F.on) return;
    F.t += dt;
    const swarm = F.swarm, life = swarm ? 10 : 6, speed = swarm ? 90 : 45, keep = swarm ? 1500 : REACH1, step = swarm ? 8 : 4;
    if (F.t > life + F.startAt) {
      this._flyEnd();
      return;
    }
    if (F.t >= F.startAt) {
      if (swarm && !F.sig) {
        F.sig = true;
        const hx = tx - F.x, hz = tz - F.z, hl = hyp(hx, hz) || 1, y = this._ground(F.x, F.z);
        this._phantom(F.x, y, F.z, F.x + hx / hl * 40, y, F.z + hz / hl * 40);
        this._say("heavy", 1);
        this.flash = Math.max(this.flash, 0.8);
        this._v[3] = 1;
        this._v[4] = 0.85;
        this.cam[2] = Math.max(this.cam[2], 0.6);
        const P = this.powers;
        if (P) P.flash = Math.max(P.flash || 0, this.flash);
      }
      let dx = tx - F.x, dz = tz - F.z;
      const d = hyp(dx, dz), m = Math.min(d, speed * dt);
      if (d > 1e-4) {
        F.x += dx / d * m;
        F.z += dz / d * m;
      }
      const px = F.x - player.x, pz = F.z - player.z, pd = hyp(px, pz);
      if (pd > keep) {
        F.x = player.x + px / pd * keep;
        F.z = player.z + pz / pd * keep;
      }
      F.y = this._ground(F.x, F.z) + (swarm ? 4 : 1);
      const run = hyp(F.x - F.lx, F.z - F.lz);
      if (run >= step) {
        const half = swarm ? 12 : 0.3, top = swarm ? 1e4 : this._highest(F.lx, F.lz, F.x, F.z) + 3;
        const i = this._line(F.lx, F.lz, F.x, F.z, half, F.depth, top, swarm ? F_REALM2 : 0, HOLD[swarm ? 1 : 0], 1e4, swarm ? GOLD : STEEL, player.x, player.z);
        const prev = F.last;
        if (i >= 0 && prev >= 0 && prev < this.count && this.records[prev * REC + R_KIND] === K_LINE && Math.abs(this.records[prev * REC + R_X1] - F.lx) < 1e-3 && Math.abs(this.records[prev * REC + R_Z1] - F.lz) < 1e-3) this._join(prev, i);
        F.last = i;
        F.lx = F.x;
        F.lz = F.z;
        if (swarm) {
          F.sinceStamp += run;
          if (F.sinceStamp >= 120) {
            F.sinceStamp = 0;
            this._stamp(F.x, F.z, 160, 1.5);
          }
        } else this._say("tick", 0.3);
      }
    }
    const vx = tx - F.x, vz = tz - F.z, vl = hyp(vx, vz) || 1;
    if (!swarm) this._fxNow(FX_FLYING, 0, 1, 0.6, F.x, F.y, F.z, F.x + vx / vl, F.y, F.z + vz / vl, 0, 0, 0, 0.1);
    else for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU2 + F.t * 1.5 * TAU2, x = F.x + Math.cos(a) * 12, z = F.z + Math.sin(a) * 12, ta = a + Math.PI / 2;
      this._fxNow(FX_FLYING, 0, 2, 0.8, x, F.y, z, x + Math.cos(ta), F.y, z + Math.sin(ta), 0, 0, 0, k / 12);
    }
  }
  _flyEnd() {
    const F = this._fly;
    if (!F.on) return;
    F.on = false;
    this._say(F.swarm ? "swarm" : "fly", 0);
    this._swing.hold = false;
  }
  // ---- the ward: published for the things; its mist and bolts are the core's
  _ward(player, mode) {
    const W = this.ward, r = this._wardS.on ? this._wardS.r : this._due.value;
    W[0] = player.x;
    W[1] = player.z;
    W[2] = r;
    W[3] = mode;
    const P = this.powers;
    if (!P) return;
    if (P._fogs) {
      for (const p of P._fogs) if (p._cutAt !== this._frame && p._warded !== true && hyp(p.x - player.x, p.z - player.z) < r + p.r) {
        p._warded = true;
        const nx = (p.x - player.x) / (hyp(p.x - player.x, p.z - player.z) || 1), nz = (p.z - player.z) / (hyp(p.x - player.x, p.z - player.z) || 1);
        p.r *= 0.7;
        p.vx += -nz * 2;
        p.vz += nx * 2;
        if (P._puff) {
          P._puff(p.x, p.z, p.r, p.d, p.life, p.vx + nz * 4, p.vz - nx * 4);
          const q2 = P._fogs[P._fogs.length - 1];
          if (q2) {
            q2._warded = true;
            q2.rise = p.rise;
            q2.steam = p.steam;
          }
        }
      }
    }
    if (P._bolts) {
      for (const bt of P._bolts) if (hyp(bt.x - player.x, bt.z - player.z) < r) bt.age = 1;
    }
    const y = this._ground(player.x, player.z) + 1.1, t = this.clock * TAU2;
    for (let k = 0; k < 3; k++) {
      const a = t + k * TAU2 / 3, x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
      this._fxNow(FX_FLYING, 0, 1, 0.6, x, y, z, x - Math.sin(a), y, z + Math.cos(a), 0, 0, 0, k / 3);
    }
    this._fxNow(FX_RING, 0.5, 1, 0.3, player.x, y - 1, player.z, r, 0, 0);
  }
  // ======== the show's numbers: pose, post, camera (8.1, 8.3-8.5) ========
  _swingTo(kind, T, hold = false) {
    const w = this._swing;
    w.kind = kind;
    w.t = 0;
    w.T = T;
    w.hold = hold;
  }
  // A swing whose blow lands now: the figure lands its blow at phase 0.5 (DESIGN.md 8.1), so the swing is played from
  // there. A realm-II intent's own swing of the same kind, wound up to land here, runs on through the strike.
  _blow(kind, T) {
    const w = this._swing;
    if (w.kind === kind && !w.hold && w.t < w.T && Math.abs(w.t - 0.5 * w.T) < 0.08) return;
    w.kind = kind;
    w.T = T;
    w.t = 0.5 * T;
    w.hold = false;
  }
  _showTick(dt, chosen, player) {
    const w = this._swing, pose = this.pose, realm = this.held ? this._s.realm : this.realm;
    if (w.kind) {
      w.t += dt;
      if (w.t >= w.T && !w.hold) {
        w.kind = 0;
        w.t = 0;
      }
    }
    this._v[0] += ((chosen || w.kind ? 1 : 0) - this._v[0]) * Math.min(1, dt * 8);
    if (this._v[0] < 1e-3 && !chosen && !w.kind) this._v[0] = 0;
    pose[0] = this._v[0];
    pose[1] = w.kind ? Math.min(1, w.t / w.T) : 0;
    pose[2] = w.kind ? w.kind : chosen && realm === 2 ? SWING_FLOAT : SWING_NONE;
    pose[3] = realm;
    if (this._v[1] > 0) this._v[1] = Math.max(0, this._v[1] - dt);
    const inI = this._v[1] > 0 ? 1 : 0;
    const post = this.post, S = this._stop, R = this._rift;
    this._v[2] += ((S.on ? 0.65 : inI ? 0.25 : 0) - this._v[2]) * Math.min(1, dt / 0.1);
    post[0] = inI ? 0.55 : 1;
    post[1] = this._v[2] < 5e-3 ? 0 : this._v[2];
    if (S.on) {
      post[2] = S.ax;
      post[3] = S.az;
      post[4] = S.bx;
      post[5] = S.bz;
      post[7] = S.y;
    } else if (R.on) {
      post[2] = R.ax;
      post[3] = R.az;
      post[4] = R.bx;
      post[5] = R.bz;
      post[7] = R.y + 20;
    } else if (!this._v[2]) {
      post[2] = post[3] = post[4] = post[5] = 0;
      post[7] = 0;
    } else if (inI) {
      post[2] = post[3] = post[4] = post[5] = 0;
    }
    post[6] = R.on ? 0.02 * Math.min(1, R.t / 0.3, Math.max(0, VOID_LIFE - R.t) / 0.3) : 0;
    const easing = this.held && this._s.moved && !this._heldKind(this._s.ab, this._s.realm) && this._s.ab !== 1;
    this._v[5] += ((easing ? 0.6 : 1) - this._v[5]) * Math.min(1, dt / (easing ? 0.25 : 0.2) * 2.5);
    if (this._v[3] > 0) this._v[3] = Math.max(0, this._v[3] - dt / 0.4);
    this.cam[0] = this._v[5] * (1 - (1 - this._v[4]) * this._v[3]);
    this.cam[1] += ((inI ? 3 : 0) - this.cam[1]) * Math.min(1, dt * 8);
    this.cam[2] *= Math.exp(-6 * dt);
  }
  // ======== shift, reset ========
  shift(dx, dz) {
    const r = this.records;
    for (let i = 0; i < this.count; i++) {
      const o = i * REC;
      r[o + R_X0] -= dx;
      r[o + R_Z0] -= dz;
      if (r[o + R_KIND] === K_LINE || r[o + R_KIND] === K_VOID) {
        r[o + R_X1] -= dx;
        r[o + R_Z1] -= dz;
      }
      this._ox[i * 2] -= dx;
      this._ox[i * 2 + 1] -= dz;
    }
    if (this.count) this.gen++;
    for (const [a, n] of [[this._q, this._qn], [this.events, this.nEvents]]) for (let i = 0; i < n; i++) {
      const o = i * EV;
      a[o + V_X0] -= dx;
      a[o + V_Z0] -= dz;
      a[o + V_X1] -= dx;
      a[o + V_Z1] -= dz;
      a[o + V_OX] -= dx;
      a[o + V_OZ] -= dz;
      if (a[o + V_NX] || a[o + V_NY] || a[o + V_NZ]) {
        a[o + V_PX] -= dx;
        a[o + V_PZ] -= dz;
      }
    }
    for (let i = 0; i < this._nPendThing; i++) {
      const a = this._pendThing, o = i * EV;
      a[o + V_X0] -= dx;
      a[o + V_Z0] -= dz;
      a[o + V_X1] -= dx;
      a[o + V_Z1] -= dz;
      a[o + V_OX] -= dx;
      a[o + V_OZ] -= dz;
      a[o + V_PX] -= dx;
      a[o + V_PZ] -= dz;
    }
    for (let i = 0; i < this._nfl; i++) {
      const o = i * FX;
      this._fl[o + 4] -= dx;
      this._fl[o + 6] -= dz;
      if (this._fl[o] !== FX_ARC && this._fl[o] !== FX_RING) {
        this._fl[o + 8] -= dx;
        this._fl[o + 10] -= dz;
      }
    }
    for (let i = 0; i < this.nStamps; i++) {
      this.stamps[i * 4] -= dx;
      this.stamps[i * 4 + 1] -= dz;
    }
    const s = this._s;
    s.ax -= dx;
    s.az -= dz;
    s.bx -= dx;
    s.bz -= dz;
    const d = this._due;
    d.ax -= dx;
    d.az -= dz;
    d.bx -= dx;
    d.bz -= dz;
    d.px -= dx;
    d.pz -= dz;
    const F = this._fly;
    F.x -= dx;
    F.z -= dz;
    F.lx -= dx;
    F.lz -= dz;
    const R = this._rift;
    R.ax -= dx;
    R.az -= dz;
    R.bx -= dx;
    R.bz -= dz;
    this._dive.ax -= dx;
    this._dive.az -= dz;
    const S = this._stop;
    S.mx -= dx;
    S.mz -= dz;
    S.ax -= dx;
    S.az -= dz;
    S.bx -= dx;
    S.bz -= dz;
    S.ox -= dx;
    S.oz -= dz;
    const D = this.dash;
    D.x0 -= dx;
    D.z0 -= dz;
    D.x1 -= dx;
    D.z1 -= dz;
    this.ward[0] -= dx;
    this.ward[1] -= dz;
    this.post[2] -= dx;
    this.post[3] -= dz;
    this.post[4] -= dx;
    this.post[5] -= dz;
    this._bDirty = true;
  }
  reset() {
    this.count = 0;
    this.gen++;
    this.nEvents = 0;
    this._qn = 0;
    this.nStamps = 0;
    this.nFx = 0;
    this._nfl = 0;
    this.ward.fill(0);
    this.push.fill(0);
    this.post.set([1, 0, 0, 0, 0, 0, 0, 0]);
    this.cam.set([1, 0, 0, 0]);
    this.held = false;
    this._due.on = false;
    this._fly.on = false;
    this._dive.on = false;
    this._wardS.on = false;
    this._rift.on = false;
    this._rift.portals = false;
    this._stop.on = false;
    this._stop.p = null;
    this._stop.pending = 0;
    this._nPendThing = 0;
    this._sheath = 0;
    this.dash.on = false;
    this._swing.kind = 0;
    this._swing.hold = false;
    this._v[1] = 0;
    this._v[2] = 0;
    this._v[3] = 0;
    this._v[5] = 1;
    this.active = false;
    this.meter = "";
    this._bDirty = true;
    this.nSounds = 0;
  }
  // ======== floors, walls and the aim (3.7) ========
  // The record's own box (window m), widened by w: into this._box
  _boxOf(i, w) {
    const r = this.records, o = i * REC, k = r[o + R_KIND], S = this._size(), b = this._box || (this._box = new Float32Array(4));
    if (k === K_LEVEL || k === K_SHAFT) {
      const R = r[o + R_HALF] + w;
      b[0] = r[o + R_X0] - R;
      b[1] = r[o + R_Z0] - R;
      b[2] = r[o + R_X0] + R;
      b[3] = r[o + R_Z0] + R;
      return b;
    }
    const ends = endsOf(r[o + R_FLAGS]);
    let x0 = r[o + R_X0], z0 = r[o + R_Z0], x1 = r[o + R_X1], z1 = r[o + R_Z1];
    if (ends) {
      if (this._clipLine(x0, z0, x1, z1, ends)) {
        const c = this._clip;
        x0 = c[0];
        z0 = c[1];
        x1 = c[2];
        z1 = c[3];
      } else {
        b[0] = b[1] = 1;
        b[2] = b[3] = 0;
        return b;
      }
    }
    const h = r[o + R_HALF] + w;
    b[0] = Math.min(x0, x1) - h;
    b[1] = Math.min(z0, z1) - h;
    b[2] = Math.max(x0, x1) + h;
    b[3] = Math.max(z0, z1) + h;
    if (ends) {
      b[0] = Math.max(b[0], -h);
      b[1] = Math.max(b[1], -h);
      b[2] = Math.min(b[2], S + h);
      b[3] = Math.min(b[3], S + h);
    }
    return b;
  }
  // Rebuilds the buckets when the records changed or the window moved (at most once a frame)
  _buckets() {
    if (this._bGen === this.gen && !this._bDirty) return;
    this._bGen = this.gen;
    this._bDirty = false;
    const off = this._bOff, pool = this._bPool, all = this._bAll, S = this._size(), cell = Math.max(B_M, S / B_N);
    this._bCell = cell;
    off.fill(0);
    all.fill(0);
    const r = this.records;
    for (let pass = 0; pass < 2; pass++) {
      if (pass === 1) {
        let acc = 0;
        for (let k = 0; k < B_N * B_N; k++) {
          const n = off[k];
          off[k] = acc;
          acc += n;
          if (acc > B_POOL) {
            all[k] = 1;
          }
        }
        off[B_N * B_N] = acc;
        this._bFill = this._bFill || new Int32Array(B_N * B_N);
        this._bFill.set(off.subarray(0, B_N * B_N));
      }
      for (let i = 0; i < this.count; i++) {
        const o = i * REC, f = r[o + R_FLAGS] | 0, k = r[o + R_KIND];
        if (f & (F_FOLDED | F_PENDING)) continue;
        if (k !== K_LEVEL && r[o + R_HALF] < 1.2) continue;
        const b = this._boxOf(i, 2);
        const i0 = Math.max(0, Math.floor(b[0] / cell)), j0 = Math.max(0, Math.floor(b[1] / cell)), i1 = Math.min(B_N - 1, Math.floor(b[2] / cell)), j1 = Math.min(B_N - 1, Math.floor(b[3] / cell));
        for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
          const q2 = j * B_N + ii;
          if (pass === 0) off[q2]++;
          else if (!all[q2]) {
            const at = this._bFill[q2]++;
            if (at < B_POOL) pool[at] = i;
            else all[q2] = 1;
          }
        }
      }
    }
  }
  // The ground at (x, z): the lower of `ground` and the floors of the live records counted there (3.7)
  floorAt(x, z, ground, all = false) {
    if (!this.count) return ground;
    this._buckets();
    const cell = this._bCell, bi = Math.min(B_N - 1, Math.max(0, Math.floor(x / cell))), bj = Math.min(B_N - 1, Math.max(0, Math.floor(z / cell)));
    let y = ground;
    const q2 = bj * B_N + bi;
    if (this._bAll[q2]) {
      for (let i = 0; i < this.count; i++) y = this._floorOf(i, x, z, ground, all, y);
      return y;
    }
    const a = this._bOff[q2], b = this._bOff[q2 + 1];
    for (let n = a; n < b; n++) y = this._floorOf(this._bPool[n], x, z, ground, all, y);
    return y;
  }
  // The plain loop over every record (for the test that the buckets agree)
  floorAtAll(x, z, ground, all = false) {
    let y = ground;
    for (let i = 0; i < this.count; i++) y = this._floorOf(i, x, z, ground, all, y);
    return y;
  }
  // (u, v) of (x, z) in record i's slot, and whether it is inside it: into this._u, this._v; returns 0 outside, 1 in
  // the slot, 2 in its carved core
  _inSlot(i, x, z) {
    const r = this.records, o = i * REC, k = r[o + R_KIND], half = r[o + R_HALF];
    this._tp = 1;
    this._hw = half;
    this._av = 0;
    if (k === K_SHAFT) {
      const d = hyp(x - r[o + R_X0], z - r[o + R_Z0]);
      if (d > half) return 0;
      return half >= 6.5 && d <= half - 4.25 ? 2 : 1;
    }
    const ax = r[o + R_X0], az = r[o + R_Z0], dx = r[o + R_X1] - ax, dz = r[o + R_Z1] - az, L = hyp(dx, dz) || 1e-6;
    const u = ((x - ax) * dx + (z - az) * dz) / L, v = (-(x - ax) * dz + (z - az) * dx) / L, f = r[o + R_FLAGS] | 0;
    const tp = taperAt(u, L, half, f), hw = half * tp, av = Math.abs(v);
    this._tp = tp;
    this._hw = hw;
    this._av = av;
    if (av > hw) return 0;
    const openA = !!(f & F_INFINITE), openB = !!(f & (F_INFINITE | F_RAY));
    if (u < 0 && !openA) {
      if (!(f & F_JOIN_A) || hyp(x - ax, z - az) > half) return 0;
    }
    if (u > L && !openB) {
      if (!(f & F_JOIN_B) || hyp(x - ax - dx, z - az - dz) > half) return 0;
    }
    if (hw < CARVE_HALF || av > hw - CORE_IN) return 1;
    return 2;
  }
  _floorOf(i, x, z, ground, all, y) {
    const r = this.records, o = i * REC, k = r[o + R_KIND], f = r[o + R_FLAGS] | 0;
    if (f & (F_FOLDED | F_PENDING)) return y;
    if (k === K_LEVEL) {
      const dx = x - r[o + R_X0], dz = z - r[o + R_Z0], d = hyp(dx, dz);
      if (d > r[o + R_HALF]) return y;
      const sw = r[o + R_A1];
      if (Math.abs(sw) < TAU2 - 1e-4 && d > 1e-3) {
        let a = Math.atan2(dz, dx) - r[o + R_A0];
        if (sw < 0) a = -a;
        a = (a % TAU2 + TAU2) % TAU2;
        if (a > Math.abs(sw)) return y;
      }
      if (!all && this.clock - r[o + R_BORN] > 2) return y;
      const fl2 = r[o + R_Y], h = r[o + R_HEAL], g2 = Math.min(ground, fl2), v2 = ground - (ground - g2) * (1 - h);
      return v2 < y ? v2 : y;
    }
    if (r[o + R_HALF] < 1.2) return y;
    const at = this._inSlot(i, x, z);
    if (!at) return y;
    if (at === 2 && !all && this.clock - r[o + R_BORN] > 2 && k !== K_VOID) return ground < y ? ground : y;
    let fl;
    if (k === K_VOID) fl = ground - 1e4;
    else if (k === K_SHAFT) fl = Math.min(this._ground(x, z) - r[o + R_DEPTH], r[o + R_A0]);
    else {
      const rim = this._ground(x, z), deep = Math.max(r[o + R_DEPTH], rim - r[o + R_A0]) * this._tp;
      fl = rim - deep;
      if (all && this._hw > 1e-3) fl += deep * Math.min(1, this._av / this._hw);
    }
    const g = Math.min(ground, fl), v = ground - (ground - g) * (1 - r[o + R_HEAL]);
    return v < y ? v : y;
  }
  // A body more than 0.5 m below the rim inside a LINE or SHAFT kerf (half >= 1.2 m) is kept r inside its walls and
  // short of its closed ends. A body that has got into solid ground beside a kerf, however fast it moved (a slow
  // frame, a dash), is put back inside the nearest one within RESCUE m (review core-05: a swept test, not a point).
  pushOut(x, z, y, r) {
    this.push[0] = 0;
    this.push[1] = 0;
    if (!this.count) return 0;
    const g = this._ground(x, z);
    if (y > g - 0.5) return 0;
    this._buckets();
    const cell = this._bCell, bi = Math.floor(x / cell), bj = Math.floor(z / cell);
    if (bi < 0 || bj < 0 || bi >= B_N || bj >= B_N) return 0;
    const q2 = bj * B_N + bi, rec = this.records, every = this._bAll[q2];
    const a = every ? 0 : this._bOff[q2], b = every ? this.count : this._bOff[q2 + 1];
    let pushed = 0, inside = false;
    for (let n = a; n < b; n++) {
      const i = every ? n : this._bPool[n], o = i * REC, k = rec[o + R_KIND], f = rec[o + R_FLAGS] | 0, half = rec[o + R_HALF];
      if (k !== K_LINE && k !== K_SHAFT || half < 1.2 || half <= r || f & (F_FOLDED | F_PENDING)) continue;
      if (!this._inSlot(i, x, z)) continue;
      inside = true;
      if (k === K_SHAFT) {
        const dx = x - rec[o + R_X0], dz = z - rec[o + R_Z0], d = hyp(dx, dz);
        if (d > half - r && d > 1e-4) {
          const m = d - (half - r);
          this.push[0] -= dx / d * m;
          this.push[1] -= dz / d * m;
          pushed = 1;
        }
      } else {
        const ax = rec[o + R_X0], az = rec[o + R_Z0], dx = rec[o + R_X1] - ax, dz = rec[o + R_Z1] - az, L = hyp(dx, dz) || 1;
        const tx = dx / L, tz = dz / L, v = -(x - ax) * tz + (z - az) * tx;
        const deep = Math.max(rec[o + R_DEPTH], g - rec[o + R_A0]) * this._tp, up = deep > 1e-3 ? Math.min(1, Math.max(0, (y - (g - deep)) / deep)) : 1;
        const lim = rec[o + R_KIND] === K_VOID ? Math.max(0, this._hw - r) : Math.max(0, this._hw * up - r);
        if (Math.abs(v) > lim) {
          const m = Math.abs(v) - lim, s = v > 0 ? -1 : 1;
          this.push[0] += -tz * s * m;
          this.push[1] += tx * s * m;
          pushed = 1;
        }
      }
    }
    if (inside) return pushed;
    if (y >= this.floorAt(x, z, g, true) - 0.5) return 0;
    let best = RESCUE * RESCUE, px = 0, pz = 0, wide = false;
    for (let j = Math.max(0, bj - 1); j <= Math.min(B_N - 1, bj + 1); j++) for (let ii = Math.max(0, bi - 1); ii <= Math.min(B_N - 1, bi + 1); ii++) if (this._bAll[j * B_N + ii]) wide = true;
    for (let j = Math.max(0, bj - 1); j <= Math.min(B_N - 1, bj + 1); j++) for (let ii = Math.max(0, bi - 1); ii <= Math.min(B_N - 1, bi + 1); ii++) {
      const qq = j * B_N + ii, n0 = wide ? 0 : this._bOff[qq], n1 = wide ? this.count : this._bOff[qq + 1];
      for (let n = n0; n < n1; n++) {
        const i = wide ? n : this._bPool[n], o = i * REC, k = rec[o + R_KIND], f = rec[o + R_FLAGS] | 0, half = rec[o + R_HALF];
        if (k !== K_LINE && k !== K_SHAFT || half < 1.2 || half <= r || f & (F_FOLDED | F_PENDING)) continue;
        let wx, wz;
        if (k === K_SHAFT) {
          const dx = x - rec[o + R_X0], dz = z - rec[o + R_Z0], d = hyp(dx, dz) || 1e-4, R = half - r;
          if (d <= R) continue;
          wx = rec[o + R_X0] + dx / d * R;
          wz = rec[o + R_Z0] + dz / d * R;
        } else {
          const ax = rec[o + R_X0], az = rec[o + R_Z0], dx = rec[o + R_X1] - ax, dz = rec[o + R_Z1] - az, L = hyp(dx, dz) || 1;
          const tx = dx / L, tz = dz / L;
          let u = (x - ax) * tx + (z - az) * tz, v = 0;
          const lo = f & F_INFINITE ? -Infinity : f & F_JOIN_A ? 0 : Math.min(r, L / 2), hi = f & (F_INFINITE | F_RAY) ? Infinity : f & F_JOIN_B ? L : Math.max(L - r, L / 2);
          u = u < lo ? lo : u > hi ? hi : u;
          v = 0;
          wx = ax + tx * u - tz * v;
          wz = az + tz * u + tx * v;
        }
        const m = (wx - x) * (wx - x) + (wz - z) * (wz - z);
        const gw = this._ground(wx, wz), fw = this._floorOf(i, wx, wz, gw, true, Infinity);
        if (m < best && y <= fw + 1 && fw < gw - 1.5) {
          best = m;
          px = wx - x;
          pz = wz - z;
        }
      }
      if (wide) {
        j = B_N;
        break;
      }
    }
    if (best >= RESCUE * RESCUE) return 0;
    this.push[0] = px;
    this.push[1] = pz;
    return 1;
  }
  // The refined aim (3.7): the camera's ray over carved ground, folk, houses and trees. One object, made once.
  // The ground along the camera's ray (cuts included): the distance to it, and whether it was met (this._hit)
  // The Iaido Dash's aim (x, y, z into this._aq): within the slider's reach (at most IAIDO_REACH), and an aim at the
  // sky as far as that along its bearing. (Its own small call: in cast, this grew the frame's code past what the
  // engine optimises whole, and a number a frame was boxed.)
  _dashAim(ax, ay, az, player, value, miss) {
    const q2 = this._aq, reach2 = value < IAIDO_REACH ? value : IAIDO_REACH;
    const dx = ax - player.x, dz = az - player.z, d = hyp(dx, dz);
    q2[0] = ax;
    q2[1] = ay;
    q2[2] = az;
    if (d > reach2 || miss && d > 1) {
      q2[0] = player.x + dx / d * reach2;
      q2[2] = player.z + dz / d * reach2;
      q2[1] = this.floorAt(q2[0], q2[2], this._ground(q2[0], q2[2]), true);
    }
  }
  _march(cam, map) {
    const ox = cam.x, oy = cam.y, oz = cam.z, dx = cam.dx, dy = cam.dy, dz = cam.dz;
    const reach2 = 4e3, tries = 110, halve = 9;
    let t = (cam._d || 0) + 0.5, prev = t, step = 0.75, hit = false, lo = 0, hi = 0, k = -1;
    for (let i = 0; ; ) {
      if (k < 0 && (i >= tries || t >= reach2)) break;
      const m = k < 0 ? t : (lo + hi) * 0.5, x = ox + dx * m, z = oz + dz * m;
      const under = oy + dy * m < this.floorAt(x, z, map.solidAt(x, z), true);
      if (k < 0) {
        if (under) {
          lo = prev;
          hi = t;
          k = 0;
          hit = true;
        } else {
          prev = t;
          t += step;
          step *= 1.07;
          i++;
        }
      } else {
        if (under) hi = m;
        else lo = m;
        if (++k >= halve) {
          t = hi;
          break;
        }
      }
    }
    this._hit = hit;
    this._tm[0] = hit ? t : Math.min(t, 160);
  }
  // (in parts, each small, so that the engine inlines the ray tests into them: a call that is not inlined boxes every
  // number worked out for it. The nearest so far is this._tm[0], what it is this._what.)
  aimAt(cam, map, folk, plants) {
    const a = this._aim;
    this._march(cam, map);
    const hit = this._hit;
    this._what = 0;
    if (folk && folk.creatures) this._aimFolk(cam, folk.creatures);
    if (folk && folk.houses) this._aimHouses(cam, folk.houses);
    const P = map && map.plants;
    if (P && P.data && P.kinds) for (let ki = 0; ki < P.kinds.length; ki++) {
      const k = P.kinds[ki];
      if (k.name === "pine" || k.name === "palm" || k.name === "thorn" || k.name === "douglas" || k.name === "larch" || k.name === "birch" || k.name === "oak" || k.name === "ponderosa" || k.name === "leanpalm" || k.name === "junglepalm" || k.name === "broadleaf" || k.name === "kapok") this._aimTrees(cam, map, P, k.chunks);
    }
    const best = this._tm[0], what = this._what;
    a.hit = hit || what > 0;
    a.dist = best;
    a.what = what;
    a.x = cam.x + cam.dx * best;
    a.y = cam.y + cam.dy * best;
    a.z = cam.z + cam.dz * best;
    return a;
  }
  // folk: upright capsules, feet to head, each kind its own height; a four-legged body as two uprights along its yaw,
  // nose and rump (review core-03)
  _aimFolk(cam, FC) {
    const T = this._tm, t0 = (cam._d || 0) + 0.3;
    for (let ci = 0; ci < FC.length; ci++) {
      const c = FC[ci];
      if (c.gone) continue;
      const sc = c.scale || 1, person = c.kind <= 3, K = c.K, yw = c.yaw === void 0 ? 0 : c.yaw;
      let kh = person ? 1.74 : 1.1;
      if (K !== void 0 && K.h > 0) kh = K.h;
      const two = !person && kh >= 0.6, n = two ? 2 : 1, hl = two ? 0.45 * kh * sc : 0, fx = Math.sin(yw) * hl, fz = -Math.cos(yw) * hl;
      const rad = (two ? Math.max(0.2, 0.28 * kh) : person ? 0.3 : Math.max(0.15, 0.4 * kh)) * sc;
      for (let q2 = 0; q2 < n; q2++) {
        const sgn = q2 === 0 ? 1 : -1, top = c.y + kh * sc * (q2 === 0 ? 1 : 0.8), best = T[0];
        this._rayCyl(cam.x, cam.y, cam.z, cam.dx, cam.dy, cam.dz, c.x + fx * sgn, c.z + fz * sgn, rad, c.y, top, t0, best);
        if (T[1] < best) {
          T[0] = T[1];
          this._what = 1;
        }
      }
    }
  }
  // houses: boxes turned by their yaw, walls and roof; fallen ones are rubble, as the sight skips them (review core-04)
  _aimHouses(cam, FH) {
    const T = this._tm, t0 = (cam._d || 0) + 0.3;
    for (let hi = 0; hi < FH.length; hi++) {
      const h = FH[hi];
      if (h.cut || h.damage > 0.7) continue;
      const best = T[0];
      this._rayBox(cam.x, cam.y, cam.z, cam.dx, cam.dy, cam.dz, h, t0, best);
      if (T[1] < best) {
        T[0] = T[1];
        this._what = 2;
      }
    }
  }
  // trees: trunk capsules, from the chunks of one kind near the ray's ground track
  _aimTrees(cam, map, P, C) {
    const T = this._tm, t0 = (cam._d || 0) + 0.3, ox = cam.x, oz = cam.z, ch = P.chunk || 64, data = P.data;
    const ex = ox + cam.dx * T[0], ez = oz + cam.dz * T[0], sx = ex - ox, sz = ez - oz, l2 = sx * sx + sz * sz || 1;
    for (let n = 0; n < C.length; n += 4) {
      const cx = C[n + 2], cz = C[n + 3];
      const tt = Math.max(0, Math.min(1, ((cx - ox) * sx + (cz - oz) * sz) / l2)), qx = ox + sx * tt - cx, qz = oz + sz * tt - cz;
      if (qx * qx + qz * qz > ch * ch * 0.6) continue;
      for (let m = C[n], e = C[n] + C[n + 1]; m < e; m++) {
        const sz2 = data[m * 4 + 2];
        if (!(sz2 > 0)) continue;
        const x = data[m * 4], z = data[m * 4 + 1], g = map.solidAt(x, z), best = T[0];
        this._rayCyl(ox, cam.y, oz, cam.dx, cam.dy, cam.dz, x, z, Math.max(0.12 * sz2, 0.15), g, g + 6 * sz2, t0, best);
        if (T[1] < best) {
          T[0] = T[1];
          this._what = 3;
        }
      }
    }
  }
  // The first t in [t0, t1) where a ray meets an upright cylinder (axis at x, z, from y0 to y1), or Infinity, into this._tm[1]
  // (a number returned from a call that is not inlined is boxed: the result goes into a typed array)
  _rayCyl(ox, oy, oz, dx, dy, dz, cx, cz, r, y0, y1, t0, t1) {
    const T = this._tm;
    T[1] = Infinity;
    const px = ox - cx, pz = oz - cz, A = dx * dx + dz * dz, B = px * dx + pz * dz, C = px * px + pz * pz - r * r;
    if (A < 1e-9) return;
    const D = B * B - A * C;
    if (D < 0) return;
    const s = Math.sqrt(D), ta = (-B - s) / A, tb = (-B + s) / A;
    if (ta >= t0 && ta < t1) {
      const y = oy + dy * ta;
      if (y >= y0 && y <= y1) {
        T[1] = ta;
        return;
      }
    }
    if (Math.abs(dy) > 1e-6) {
      const tc = (y1 - oy) / dy;
      if (tc >= t0 && tc < t1) {
        const x = px + dx * tc, z = pz + dz * tc;
        if (x * x + z * z <= r * r) {
          T[1] = tc;
          return;
        }
      }
    }
    if (ta < t0 && tb >= t0) {
      const y = oy + dy * t0;
      if (y >= y0 && y <= y1) {
        T[1] = t0;
        return;
      }
    }
    return;
  }
  // one slab of a ray-box test, narrowing this._lo .. this._hi (no closure: no garbage)
  _slab(p, d, a, b) {
    if (Math.abs(d) < 1e-9) return p >= a && p <= b;
    let u0 = (a - p) / d, u1 = (b - p) / d;
    if (u0 > u1) {
      const t = u0;
      u0 = u1;
      u1 = t;
    }
    if (u0 > this._lo) this._lo = u0;
    if (u1 < this._hi) this._hi = u1;
    return this._lo <= this._hi;
  }
  _rayBox(ox, oy, oz, dx, dy, dz, h, t0, t1) {
    this._tm[1] = Infinity;
    const c = Math.cos(h.yaw || 0), s = Math.sin(h.yaw || 0);
    const px = ox - h.x, pz = oz - h.z, lx = px * c + pz * s, lz = -px * s + pz * c, ldx = dx * c + dz * s, ldz = -dx * s + dz * c;
    let dm = 0;
    const hd0 = h.damage;
    if (hd0 > 0.5) dm = hd0 >= 1 ? 1 : (hd0 - 0.5) * 2;
    const low = 1 - 0.7 * dm * dm * (3 - 2 * dm);
    const hw = (h.w || 4) / 2, hd2 = (h.d || 4) / 2, y0 = (h.y || 0) - 0.5, y1 = (h.y || 0) + (h.hh || 3) * 1.6 * low;
    this._lo = t0;
    this._hi = t1;
    if (!this._slab(lx, ldx, -hw, hw) || !this._slab(lz, ldz, -hd2, hd2) || !this._slab(oy, dy, y0, y1)) return;
    this._tm[1] = this._lo;
  }
  // The time where (x, z) is, half-planes included: one object, used again by the next call
  timeAt(x, z) {
    return timeInto(this.powers && this.powers.b, x, z, this._t);
  }
  // Does any of this frame's E_CUT or E_THING events cut a thing standing there?
  cuts(x, y0, y1, z, r) {
    for (let k = 0; k < this.nEvents; k++) {
      const t = this.events[k * EV + V_TYPE];
      if ((t === E_CUT || t === E_THING) && eventHits(this.events, k, x, y0, y1, z, r)) return true;
    }
    return false;
  }
};

// src/game/light.js
var sat = (x) => Math.min(1, Math.max(0, x));
var lightModes = ["Orb", "Day", "Night", "Clear"];
var reach = (r, q2) => lantern ? r * (1 + 11 * q2 * q2) : r;
var lightCharge = (ms) => sat((ms - 240) / 2200);
var shadowRadius = 24;
function surface(map, x, z) {
  const bed = map?.solidAt(x, z) || 0;
  if (!lantern || !map?.layers || !map.inside?.(x, z)) return bed;
  return bed + Math.max(0, map._bilinear(map.layers, x, z, 4, 3));
}
var SunLight = class {
  constructor() {
    this.visibility = new Uint32Array(16 * 16);
    this.vertices = new Uint8Array(17 * 17);
    this.zone = new Float32Array(4);
    this.reset();
  }
  reset() {
    this.zone.fill(0);
    this.phase = 0;
    this.extinguish();
  }
  extinguish() {
    this.change = false;
    this.time = this.life = this.power = this.charge = this.delay = 0;
    this.x = this.y = this.z = this.vx = this.vy = this.vz = 0;
    this.radius = 12;
  }
  shift(dx, dz) {
    this.x -= dx;
    this.z -= dz;
    this.zone[0] -= dx;
    this.zone[1] -= dz;
  }
  // One persistent local sky. It may coexist with the movable orb.
  setZone(mode, x, z, r) {
    if (mode === 3) {
      this.phase = 0;
      return;
    }
    this.zone[0] = x;
    this.zone[1] = z;
    this.zone[2] = r;
    this.zone[3] = 0;
    this.phase = mode === 1 ? 1 : -1;
  }
  place(map, x, z, r, q2 = 0) {
    this.x = x;
    this.z = z;
    this.vx = this.vy = this.vz = 0;
    this.y = surface(map, x, z) + 1.8;
    this.fresh = true;
    this.time = this.delay = 0;
    this.aim(0, x, z, r, q2);
    this.update(0, map);
  }
  aim(dt, x, z, r, q2) {
    const k = 1 - Math.exp(-13 * dt);
    this.x += (x - this.x) * k;
    this.z += (z - this.z) * k;
    this.charge = sat(q2);
    this.radius = reach(r, this.charge);
    this.life = 18 + 20 * this.charge;
  }
  launch(dx, dz, speed) {
    this.vx = dx * speed;
    this.vz = dz * speed;
    this.vy = 2.7;
  }
  // A spell supplies its own world-space pose. Reset the filtered terrain
  // mask after a jump, including a change of altitude over the same spot.
  traceSource(map, x, y, z, dt) {
    this.delay -= dt;
    if (Math.abs(this.lastY - y) > 2 || Math.hypot(x - this.lastX, z - this.lastZ) > 3) this.fresh = true;
    if (!this.fresh && this.delay > 0) return;
    this.x = x;
    this.y = this.lastY = y;
    this.z = z;
    this.trace(map);
    this.delay = 1 / 12;
  }
  update(dt, map) {
    if (this.zone[3] !== this.phase) {
      const delta = this.phase - this.zone[3];
      this.zone[3] += Math.sign(delta) * Math.min(Math.abs(delta), dt * 1.65);
    }
    if (this.life <= 0) return;
    this.time += dt;
    this.life = Math.max(0, this.life - dt);
    this.power = (1 + (lantern ? 9 * this.charge * this.charge : this.charge * 1.6)) * sat(this.life / 2.2);
    const drag = Math.exp(-1.35 * dt), step = (1 - drag) / 1.35;
    this.x += this.vx * step;
    this.z += this.vz * step;
    this.vx *= drag;
    this.vz *= drag;
    const floor = surface(map, this.x, this.z);
    const target = floor + 1.7 + 0.12 * Math.sin(this.time * 2.7) + this.charge * 0.67;
    const h = this.y - target, a = this.vy + 9 * h, f = Math.exp(-9 * dt);
    this.y = Math.max(floor + 0.85, target + (h + a * dt) * f);
    this.vy = (this.vy - 9 * a * dt) * f;
    this.delay -= dt;
    if (this.delay <= 0) {
      this.trace(map);
      this.delay = 1 / 12;
    }
  }
  // 17 x 17 short visibility rays against the current height field. Each
  // 16 x 16 cell stores its four corners in a single uniform word. No depth
  // readback or shadow render pass. Only runs during a cast and its afterglow.
  trace(map) {
    if (!map) {
      this.visibility.fill(4294967295);
      return;
    }
    const a = this.vertices, step = (lantern ? shadowRadius : this.radius) / 8;
    const smooth2 = lantern && !this.fresh && Math.hypot(this.x - this.lastX, this.z - this.lastZ) < step;
    this.lastX = this.x;
    this.lastZ = this.z;
    this.fresh = false;
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
      const x = i * step, z = j * step, d = Math.max(Math.abs(i), Math.abs(j));
      const end = map.solidAt(this.x + x, this.z + z);
      let trans = 1;
      for (let k = 1; k < d && trans > 0; k++) {
        const t = k / d;
        const margin = this.y + (end - this.y) * t - map.solidAt(this.x + x * t, this.z + z * t);
        trans = Math.min(trans, sat(0.69 + margin / (lantern ? 0.38 + 0.55 * t : 0.14 + 0.24 * t)));
      }
      const index = (j + 8) * 17 + i + 8;
      a[index] = Math.round(smooth2 ? 0.6 * a[index] + 0.4 * trans * 255 : trans * 255);
    }
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      const o = j * 17 + i;
      this.visibility[j * 16 + i] = a[o] | a[o + 1] << 8 | a[o + 17] << 16 | a[o + 18] << 24;
    }
  }
  write(u, words, base) {
    u[600] = this.x;
    u[601] = this.y;
    u[602] = this.z;
    u[603] = this.power;
    u[604] = this.radius;
    u[605] = this.charge;
    u[606] = this.time;
    u[607] = base;
    words.set(this.visibility, 608);
  }
};

// src/game/rift-shape.js
var widths = [0, 0.27, 0.43, 0.62, 0.73, 0.84, 0.9, 1, 0.89, 0.77, 0.55, 0.39, 0.21, 0.08, 0];
var riftSegments = 2 * (widths.length - 1);
function riftWidth(h) {
  if (Math.abs(h) >= 1) return 0;
  const t = (h + 1) * riftSegments / 4, low = Math.floor(t);
  return widths[low] + (widths[low + 1] - widths[low]) * (t - low);
}
var riftOutline = (
  /* wgsl */
  `
const seamWidths=array<f32,${widths.length}>(${widths.map((v) => v.toFixed(3)).join(",")});
fn seamCorner(index:u32)->vec2f{
  let row=min(index,${riftSegments}u-index);
  let x=select(seamWidths[row],-seamWidths[row],index>${riftSegments / 2}u);
  return vec2f(x,f32(row)*(4./${riftSegments}.)-1.);
}`
);

// src/game/particle-ball.js
var DRIFT_SECONDS = 3.6;
var BALL_HELD = 1;
var BALL_DRIFT = 2;
var BALL_THROW = 3;
var ParticleBall = class {
  constructor() {
    this.data = new Float32Array(12);
    this.enabled = true;
    this._impactTravel = null;
    this.reset();
  }
  reset() {
    this.data.fill(0);
    this.discontinuous = false;
    this.returning = false;
    this.driftSeconds = DRIFT_SECONDS;
    this.elapsed = 0;
    this.vx = this.vz = 0;
    this.fireHeat = 0;
    this.waterMass = 0;
    this.iceMass = 0;
  }
  shift(x, z) {
    if (this.data[3] > 0) {
      this.data[0] -= x;
      this.data[2] -= z;
    }
  }
  noteImpactTravel(dx, dy, dz) {
    this._impactTravel = [dx, dy, dz];
  }
  release() {
    const a = this.data;
    if (!this.enabled || a[6] !== BALL_HELD) return false;
    a[6] = BALL_DRIFT;
    this.driftSeconds = DRIFT_SECONDS + (surge ? Math.min(2.4, this.elapsed * 0.6) : 0);
    a[4] = a[3] * 1.65;
    this.elapsed = 0;
    return true;
  }
  step(powers, dt) {
    if (!this.enabled) return;
    const a = this.data, b = powers.b;
    const x = a[0], y = a[1], z = a[2], live = a[3] > 0;
    let slot = -1;
    for (let i = 0; i < 96; i += 12) {
      if (b[i + 3] !== 4 || b[i + 7] !== 2 || b[i + 6] <= 0) continue;
      if (i && powers.pulses[i / 12 - 1]?.tag === "throw" && powers.pulses[i / 12 - 1].detached) continue;
      slot = i;
      break;
    }
    if (slot !== -1) {
      const r = b[slot + 2], strength = clamp(b[slot + 6] / 32, 0.08, 1);
      const thrown = slot !== 0 && powers.pulses[slot / 12 - 1]?.tag === "throw";
      const mode = thrown ? BALL_THROW : BALL_HELD;
      if (!live || a[6] !== mode) {
        this.returning = live && mode === BALL_HELD && Math.hypot(x - b[slot], z - b[slot + 1]) < r * (1.6 + clamp(b[slot + 11], 0, 1));
        this.elapsed = 0;
        this.vx = this.vz = 0;
        if (mode === BALL_HELD) {
          this.fireHeat = 0;
          this.waterMass = 0;
          this.iceMass = 0;
        }
      }
      this.elapsed += dt;
      const radius = clamp(r * 0.205, 0.88, 6) * (0.72 + 0.28 * strength);
      a[0] = b[slot];
      a[2] = b[slot + 1];
      a[3] = radius;
      const floor = thrown ? powers._height(a[0], a[2]) : b[slot + 10];
      const height = floor + 1.52 * radius + 0.62;
      a[1] = thrown && powers.massFlight ? powers.pulses[slot / 12 - 1].cy : thrown && live ? Math.max(floor + radius + 0.2, y + (height - y) * Math.min(1, dt * 5)) : height;
      if (this.returning) {
        const distance = Math.hypot(a[0] - x, a[1] - y, a[2] - z);
        if (distance < 0.05 || distance > r * 3.5) this.returning = false;
        else {
          const k = Math.min(1 - Math.exp(-10 * dt), 38 * dt / distance);
          a[0] = x + (a[0] - x) * k;
          a[2] = z + (a[2] - z) * k;
          a[1] = Math.max(y + (a[1] - y) * k, powers._height(a[0], a[2]) + radius + 0.2);
        }
      }
      a[4] = thrown ? radius * 2.15 : Math.min(79, r * (1.6 + clamp(b[slot + 11], 0, 1)));
      a[5] = strength;
      a[6] = mode;
      a[7] = 1;
      if (mode === BALL_HELD) {
        const aim = powers.aimIs;
        if (aim && (aim.fire > 0.1 || aim.heat > 260)) this.fireHeat = Math.min(1, this.fireHeat + dt * (0.6 + aim.fire));
        const depth = powers.waterAt?.(a[0], a[2]) || 0;
        if (depth > 0.12) this.waterMass = Math.min(1, this.waterMass + dt * 0.75);
        const m = powers.map;
        const iceH = m?.ice && m.inside(a[0], a[2]) ? m._bilinear(m.ice, a[0], a[2], 1, 0) : 0;
        if (iceH > 0.03) this.iceMass = Math.min(1, this.iceMass + dt * 0.85);
        for (let j = 0; j < 96; j += 12) {
          const k = b[j + 3], s = b[j + 6];
          if (!k || s <= 0) continue;
          const d = Math.hypot(b[j] - a[0], b[j + 1] - a[2]);
          if (d > b[j + 2] + a[4]) continue;
          if (k === 2 && b[j + 7] < 2.5) this.fireHeat = Math.min(1, this.fireHeat + dt * 0.9);
          else if (k === 5) this.iceMass = Math.min(1, this.iceMass + dt * 0.95);
          else if (k === 3) this.waterMass = Math.min(1, this.waterMass + dt * 0.85);
        }
        if (this.fireHeat > 0 && this.iceMass > 0) {
          const q2 = Math.min(this.fireHeat, this.iceMass);
          this.fireHeat -= q2;
          this.iceMass -= q2;
          this.waterMass = Math.min(1, this.waterMass + q2 * 0.6);
        }
      }
    } else if (a[6] === BALL_DRIFT && !powers.hole.on) {
      const t = dt * clamp(powers.timeAt(x, z).scale, 0, 3);
      this.elapsed += t;
      if (this.elapsed >= this.driftSeconds) {
        this.reset();
        return;
      }
      const air = powers.windAt(x, z, powers._w) || powers._w;
      const speed = Math.min(0.49, 5 / Math.max(0.1, Math.sqrt(air[0] * air[0] + air[1] * air[1])));
      const k = 1 - Math.exp(-3.8 * t);
      this.vx += (air[0] * speed - this.vx) * k;
      this.vz += (air[1] * speed - this.vz) * k;
      a[0] += this.vx * t;
      a[2] += this.vz * t;
      a[7] = clamp((this.driftSeconds - this.elapsed) / 1.35, 0, 1);
      a[1] = Math.max(powers._height(a[0], a[2]) + a[3], y + t * (0.38 - 0.24 * this.elapsed));
    } else {
      if (live) {
        this.reset();
        if (this._impactTravel) {
          a[8] = this._impactTravel[0];
          a[9] = this._impactTravel[1];
          a[10] = this._impactTravel[2];
          this._impactTravel = null;
        }
      } else if (a[8] || a[9] || a[10]) {
        a[8] = a[9] = a[10] = 0;
      }
      return;
    }
    this._impactTravel = null;
    const dx = a[0] - x, dy = a[1] - y, dz = a[2] - z;
    const follow = live && dx * dx + dy * dy + dz * dz < Math.max(25, 4 * a[3] * a[3]);
    this.discontinuous = !follow;
    a[8] = follow ? a[0] - x : 0;
    a[9] = follow ? a[1] - y : 0;
    a[10] = follow ? a[2] - z : 0;
    a[11] = a[6] === BALL_DRIFT ? this.elapsed * (DRIFT_SECONDS / this.driftSeconds) : this.elapsed;
  }
};

// src/game/waterball.js
var WBM = [0, 0];
var WATER_BALL = {
  r: [6, 10, 40],
  follow: 3.5,
  grow: 0.6,
  speed: [35, 80],
  toss: 6,
  fall: 9.8,
  steer: 2.5,
  life: 30,
  wobble: [0.35, 1],
  keep: 3,
  freeze: 1,
  boil: 0.3,
  puff: 0.3,
  blow: 0.5
};
var WATER_BURST = { wide: 2.2, r: [25, 80], secs: 1.6, rate: 0.9, per: 0.12, most: 5, ring: 0.6 };
var clamp2 = (x, a, b) => x < a ? a : x > b ? b : x;
var ballRadius = (n) => Math.min(WATER_BALL.r[0] + WATER_BALL.r[1] * Math.cbrt(Math.max(n, 0.1)), WATER_BALL.r[2]);
function brushOn(b, dt, q2, k) {
  const kind = q2[k + 3], s = q2[k + 6], mode = q2[k + 7];
  if (!(s > 0) || kind !== 1 && kind !== 2 && kind !== 5) return;
  const ox = q2[k] - b.x, oz = q2[k + 1] - b.z, reach2 = q2[k + 2] + b.r;
  if (ox * ox + oz * oz > reach2 * reach2) return;
  if (kind === 5) b.ice = Math.min(1, b.ice + dt * (0.4 + 0.6 * clamp2(mode, 0, 1)) / WATER_BALL.freeze);
  else if (kind === 2 && mode < 2.5) {
    const f = clamp2(0.25 + s / 1500, 0, 1);
    if (b.ice > 0) b.ice = Math.max(0, b.ice - dt * 1.5 * f);
    else {
      const n = Math.min(b.n, WATER_BALL.boil * b.n * dt * f);
      b.n -= n;
      b.boiled += n;
    }
  } else if (kind === 1 && mode < 0.5) {
    const dx = q2[k + 4], dz = q2[k + 5], L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-3) return;
    const a = WATER_BALL.blow * s * dt / L;
    if (b.held) {
      b.x += dx * a * 0.5;
      b.z += dz * a * 0.5;
    } else {
      b.vx += dx * a;
      b.vz += dz * a;
    }
  }
}
var WaterBalls = class {
  constructor() {
    this.list = [];
    this.hand = null;
    this.bursts = [];
    this.expands = [];
    this.last = null;
  }
  reset() {
    this.list.length = 0;
    this.hand = null;
    this.bursts.length = 0;
    this.expands.length = 0;
    this.last = null;
  }
  // A ball squeezed out of the clouds at x, y, z, of n clouds: in the hand (one at a time: a second joins the first).
  form(x, y, z, n) {
    if (this.hand) {
      this.hand.n += n;
      return this.hand;
    }
    const b = { x, y, z, r: ballRadius(n), n, wob: WATER_BALL.wobble[1], form: 0, vx: 0, vy: 0, vz: 0, held: true, sent: false, age: 0, steer: null, ice: 0, boiled: 0 };
    this.list.push(b);
    this.hand = b;
    return b;
  }
  // More cloud brought in to the one held.
  feed(n) {
    if (this.hand && n > 0) {
      this.hand.n += n;
      this.hand.wob = Math.max(this.hand.wob, 0.8);
    }
  }
  // The held one sent off the way dx, dz (a unit, on the ground), slid `slid` of the way (0..1).
  send(dx, dz, slid) {
    const b = this.hand;
    if (!b) return null;
    const v = WATER_BALL.speed[0] + (WATER_BALL.speed[1] - WATER_BALL.speed[0]) * clamp2(slid, 0, 1);
    b.vx = dx * v;
    b.vz = dz * v;
    b.vy = WATER_BALL.toss;
    b.held = false;
    b.sent = true;
    b.wob = WATER_BALL.wobble[1];
    b.steer = null;
    this.hand = null;
    return b;
  }
  // While the thumb stays down after a send: the way it is steered (null: left to fly).
  steer(b, dx, dz, slid) {
    if (b) b.steer = dx === null ? null : { dx, dz, v: WATER_BALL.speed[0] + (WATER_BALL.speed[1] - WATER_BALL.speed[0]) * clamp2(slid, 0, 1) };
  }
  // The held one let go: back into clouds. (Frozen: it falls where it hangs, a block of ice, and bursts as ice.)
  release() {
    const b = this.hand;
    if (!b) return;
    if (b.ice >= 0.5) {
      b.held = false;
      b.sent = true;
      b.vx = b.vz = b.vy = 0;
      b.steer = null;
      this.hand = null;
      return;
    }
    this.expands.push({ x: b.x, y: b.y, z: b.z, n: b.n });
    this._drop(b);
  }
  // The powers' brushes on one ball (P: the powers; P.b, the eight brushes and lasting things, 12 numbers each: x, z,
  // radius, kind, dx, dz, strength, mode ..., as wgsl/sim.js reads them; P.skyB the one aimed at the air). A brush
  // stands as a column: the ball is in it when its middle is within the brush's radius and its own across.
  // (brushOn, below, a plain function: no closure made for each ball each frame)
  _powersOn(b, dt, P) {
    if (P.b) for (let k = 0; k + 11 < P.b.length; k += 12) brushOn(b, dt, P.b, k);
    if (P.skyB) brushOn(b, dt, P.skyB, 0);
    if (b.boiled >= WATER_BALL.puff || b.boiled > 0 && b.n < 0.05) {
      this.expands.push({ x: b.x, y: b.y + b.r, z: b.z, n: b.boiled });
      b.boiled = 0;
    }
  }
  _drop(b) {
    const k = this.list.indexOf(b);
    if (k >= 0) this.list.splice(k, 1);
    if (this.hand === b) this.hand = null;
  }
  // One step. aim: where the held one hangs ({ x, y, z } or null: it stays); ground(x, z): the height of the land or
  // the water there; size: the window's width (a ball that leaves it bursts at its rim).
  // (bends: the powers, whose bends of space carry a ball in flight: Powers.bendMove)
  update(dt, aim, ground, size = 0, bends = null) {
    this.bursts.length = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.age += dt;
      b.form = Math.min(1, b.form + dt / WATER_BALL.grow);
      const R = ballRadius(b.n);
      b.r += (R - b.r) * Math.min(1, dt * 2);
      b.wob += (WATER_BALL.wobble[b.sent ? 1 : 0] * (b.sent ? 0.8 : 1) - b.wob) * Math.min(1, dt * 1.2);
      if (bends) {
        this._powersOn(b, dt, bends);
        if (b.n < 0.05) {
          this.expands.push({ x: b.x, y: b.y + b.r, z: b.z, n: b.n });
          this._drop(b);
          continue;
        }
      }
      if (b.held) {
        if (aim) {
          const a = 1 - Math.exp(-dt * WATER_BALL.follow), floor = ground(aim.x, aim.z) + b.r + 4;
          b.vx = (aim.x - b.x) * a / Math.max(dt, 1e-3);
          b.vz = (aim.z - b.z) * a / Math.max(dt, 1e-3);
          b.x += (aim.x - b.x) * a;
          b.z += (aim.z - b.z) * a;
          b.y += (Math.max(aim.y, floor) - b.y) * a;
        }
        continue;
      }
      if (b.steer) {
        const k = Math.min(1, dt * WATER_BALL.steer);
        b.vx += (b.steer.dx * b.steer.v - b.vx) * k;
        b.vz += (b.steer.dz * b.steer.v - b.vz) * k;
      }
      const hole = bends?.hole;
      if (hole?.on && hole.reach > 0) {
        const hx = hole.x - b.x, hz = hole.z - b.z, hd2 = Math.hypot(hx, hz);
        if (hd2 < hole.reach) {
          const pull = dt * 65 * hole.pull * (1 - hd2 / hole.reach) / Math.max(2, hd2);
          b.vx += (hx + 0.35 * hz) * pull;
          b.vz += (hz - 0.35 * hx) * pull;
          b.vy += (hole.y - b.y) * pull * 0.4;
          if (hd2 < hole.eventR + b.r * 0.6) {
            this._drop(b);
            continue;
          }
        }
      }
      b.vy -= WATER_BALL.fall * dt;
      const sx = b.x, sz = b.z;
      if (bends) {
        bends.bendMove(b.x, b.z, b.vx * dt, b.vz * dt, WBM);
        b.x += WBM[0];
        b.z += WBM[1];
      } else {
        b.x += b.vx * dt;
        b.z += b.vz * dt;
      }
      b.y += b.vy * dt;
      if (bends?.portalSide && bends.portals?.[7] > 0 && (b.warps || 0) < 2) {
        for (let pk = 0; pk < 2; pk++) {
          const s0 = bends.portalSide(pk, sx, sz), s1 = bends.portalSide(pk, b.x, b.z);
          if (!bends.portalCross(pk, s0, s1, b.x, b.y, b.z)) continue;
          const tr = bends.portalCarry(pk, b.x, b.y, b.z, b.vx, b.vz);
          b.x = tr.x;
          b.y = Math.max(ground(tr.x, tr.z) + b.r, tr.y);
          b.z = tr.z;
          b.vx = tr.vx;
          b.vz = tr.vz;
          b.warps = (b.warps || 0) + 1;
          break;
        }
      }
      const g = ground(b.x, b.z), out = size > 0 && (b.x < 0 || b.z < 0 || b.x > size || b.z > size);
      if (b.y - 0.5 * b.r <= g || out || b.age > WATER_BALL.life) {
        const bu = { x: clamp2(b.x, 1, size > 0 ? size - 1 : 1e9), z: clamp2(b.z, 1, size > 0 ? size - 1 : 1e9), y: g, r: b.r, n: b.n, ice: b.ice };
        this.bursts.push(bu);
        this.last = bu;
        this._drop(b);
      }
    }
  }
};

// src/game/powers.js
var hyp2 = (a, b) => Math.sqrt(a * a + b * b);
var BMV = [0, 0];
var AIR_MOTION = typeof location === "undefined" || new URLSearchParams(location.search).get("air") !== "0";
var WIND = 0;
var FIRE = 1;
var WATER = 2;
var GRAVITY = 3;
var ICE = 4;
var LIGHTNING = 5;
var MIST = 6;
var BLOOM = 7;
var TIME = 8;
var SPACE = 9;
var SWORD = 10;
var LIGHT = 11;
var NAMES = ["Wind", "Fire", "Water", "Gravity", "Ice", "Storm", "Mist", "Bloom", "Time", "Space", "Sword", "Light"];
var TAP_MS2 = 240;
var GROW_S = 2.2;
var REACH = 150;
var R_MIN = 4;
var R_MAX = 1500;
var FOLLOW = { chord: 1.5, longest: 60 };
var LIMIT = 50;
var WHOLE = 0.95;
var WIDE = [true, false, true, false, true, true, true, true, true, false, false, false];
var CRUSH_REACH = 50;
var HOLE = { under: 5.2, after: 2.2, life: 9, long: 14, reach: 320, deep: 20, steer: 9, slow: 0.5, heart: 6.5, grow: 4 };
var GATHER = { build: surge ? 2.5 : 7, pull: surge ? 1.65 : 1.2, reach: 1.3, more: 1.3, great: 0.3, burst: 0.15 };
function gatherReach(R, might = 0) {
  return R * (GATHER.reach + GATHER.more * clamp(might, 0, 1));
}
var SKY_GATHER = { wide: 5, r: [100, 300], more: 0.6 };
var skyGatherR = (R, might = 0) => clamp(R * SKY_GATHER.wide, SKY_GATHER.r[0], SKY_GATHER.r[1]) * (1 + SKY_GATHER.more * clamp(might, 0, 1));
var fallOf = (Rs) => !beyond(Rs) ? Math.min(1, Math.pow(10 / Rs, 1.5)) : Math.pow(10 / LIMIT, 1.5) * Math.pow(LIMIT / Rs, 0.88);
var surgeOf = (R, ch) => 1 + (0.15 + 0.3 * ch - 1) * smoothstep(LIMIT, 200, R);
var iceTall = (R) => !beyond(R) ? clamp(R * 0.45, 1.2, 9) : Math.max(0.04, 9 * Math.pow(LIMIT / R, 2.2));
var beyond = (R) => R > LIMIT + 0.01;
var WALL = { most: 1500, thick: 15 };
var FREEZE_SPREAD = { least: 0.12, s0: 1.6, per: 90, most: 9, slow: 0.45 };
var freezeSpread = (R) => Math.min(FREEZE_SPREAD.most, FREEZE_SPREAD.s0 + R / FREEZE_SPREAD.per);
var tapOf = (Rs, most) => 0.6 + (most - 0.6) * smoothstep(LIMIT, 400, Rs);
function radiusOf(area, power = 0) {
  return WIDE[power] ? R_MIN * Math.pow(R_MAX / R_MIN, clamp(area / WHOLE, 0, 1)) : R_MIN * Math.pow(LIMIT / R_MIN, clamp(area, 0, 1));
}
function sizeLabel(area, power = 0) {
  if (WIDE[power] && area >= WHOLE) return "whole map";
  const r = radiusOf(area, power);
  return r < 10 ? r.toFixed(0) + " m" : r < 100 ? Math.round(r / 5) * 5 + " m" : Math.round(r / 50) * 50 + " m";
}
function areaFor(r, power = 0) {
  const t = Math.log(Math.max(r, R_MIN) / R_MIN);
  return WIDE[power] ? Math.min(t / Math.log(R_MAX / R_MIN), 0.999) * WHOLE : clamp(t / Math.log(LIMIT / R_MIN), 0, 1);
}
function benchArea(area, power = 0) {
  return power === WIND || !WIDE[power] ? area : areaFor(R_MIN * Math.pow(LIMIT / R_MIN, clamp(area, 0, 1)), power);
}
var SEND_MS = 450;
var DOUBLE_S = 0.35;
var ABILITIES = [
  [{ key: "", name: "Wind" }, { key: "tornado", name: "Tornado", on: "send", tip: "hold, then slide: a tornado walks off" }],
  [
    { key: "", name: "Fire" },
    { key: "fireball", name: "Fireball", on: "send", tip: "hold, then slide and let go: a fireball" },
    { key: "out", name: "Fire out", on: "double", tip: "double tap and hold: fire out" }
  ],
  [{ key: "", name: "Water" }],
  [
    { key: "", name: "Gather" },
    { key: "throw", name: "Throw", on: "send", tip: "hold, then slide: throw it" },
    { key: "hole", name: "Black hole", on: "small", tip: "smallest size, hold: a black hole you lead" },
    { key: "fields", name: "Gravity field", on: "double", tip: "double tap and hold: gravity fields" }
  ],
  [{ key: "", name: "Ice" }],
  [{ key: "", name: "Storm" }, { key: "orb", name: "Ball lightning", on: "double", tip: "double tap and hold: ball lightning" }],
  [{ key: "", name: "Mist" }],
  // (Bloom's three, round 3: the owner, "make the grass growing ability more powerful make it be able to revive the
  // dead and grow trees beyond normal height and taller grass"; see OVERGROW, REVIVE and GIANTS)
  [
    { key: "", name: "Bloom" },
    { key: "grow", name: "Overgrowth", on: "send", tip: "hold, then slide: overgrowth runs that way" },
    { key: "revive", name: "Revive", on: "double", tip: "double tap and hold: revive the fallen" },
    { key: "giant", name: "Giant trees", on: "small", tip: "smallest size, hold on trees: giant trees" }
  ],
  [{ key: "", name: "Time" }],
  [{ key: "", name: "Space" }],
  [{ key: "", name: "Sword" }],
  [
    { key: "", name: "Light" },
    { key: "sunshift", name: "Time of day", on: "double", tip: "Double tap for dusk, night and day" }
  ]
];
function abilityOn(power, on) {
  const a = ABILITIES[power];
  if (!a) return -1;
  for (let k = 1; k < a.length; k++) if (a[k].on === on) return k;
  return -1;
}
function newsLine(power) {
  if (power === LIGHT) return lantern ? "Hold for range \xB7 flick to send \xB7 tap the small sun again for local day or night" : "Tap to place \xB7 hold to brighten \xB7 flick to send \xB7 double tap to change the sky";
  const a = ABILITIES[power];
  return a && a.length > 1 ? a.slice(1).map((q2) => q2.tip).join(" \xB7 ") : "";
}
var TORNADO = { speed: [24, 70], wide: 1.2, most: 30, walk: [5, 14], life: 12, tail: 3 };
var whirlBonus = (heldMs) => surge ? 1.5 * clamp(heldMs * 1e-3, 0, 12) : 0;
var THROW = { speed: [20, 40], life: 2.6, wind: 1, wide: 1.3, least: 0.5 };
var STEER = { tornado: 0.12, throw: 0.15, grow: 0.2 };
var FIELD = {
  life: 30,
  tail: 3,
  most: 3,
  far: 0.6,
  levels: [{ name: "Weightless", mode: 0, s: 1.1 }, { name: "Light", mode: 0, s: 0.75 }, { name: "Heavy", mode: 1, s: 1 }, { name: "Crushing", mode: 1, s: 4 }]
};
function fieldLevel(hasDir, dy, mag) {
  return !hasDir ? 1 : dy >= 0 ? mag >= FIELD.far ? 0 : 1 : mag >= FIELD.far ? 3 : 2;
}
var STEAM = { from: 0.5, water: 0.1, every: 0.7, at: 0.4, rise0: 6, rise: 3, thick: 0.75, life: 9 };
var QUENCH = { hot: 120, least: 0.35 };
var HOT = { white: 3e3 };
var FIREBALL = {
  size: [0.8, 3.2],
  flight: [0.9, 50],
  range: [15, 110],
  most: 3,
  life: 10,
  burst: [3, 14],
  heat: 2600,
  burn: 2.4,
  whirl: 8,
  ring: 0.4,
  carry: 14,
  hand: 1.5,
  drift: [0.6, 50],
  wet: 0.7,
  fizzle: 0.5
};
var FIREOUT = { wide: 2, life: 4 };
var BLOOM_GROW = { spread: 1.6, from: 0.2, tap: [0.35, 2.2], tapS: 1.5 };
var OVERGROW = { speed: [6, 14], life: 7, tail: 2, wide: 0.6, least: 8, most: 36, trail: 1.5 };
var REVIVE = { tap: 1.5, wake: 0.6, heal: 0.8, rejoin: 1.2, every: 0.5, reach: 60, lost: 64, house: 0.25, grow: 1.5, rewound: 0.6 };
var GIANTS = { r: 14, most: 3, rate: 0.25, places: 32, writes: 48, shrink: 0.5 };
var LASTING_MOST = 4;
var PULSE_SLOTS = [1, 2, 3, 4, 5, 6, 7];
var STRIKE_S = 0.2;
var BOLT = { life: 0.42, lead: 0.3, top: 150, side: 0.6, reach: 2.5, rise: 2, share: 0.45, most: 8 };
var PLAIN = { life: 0.3, top: 140 };
var CLOUD_BOLT = { into: 130, most: 700 };
var SHEET = { life: 0.45, flash: 0.3, every: [1, 3], near: 1200 };
var STORM_GREEN = { fill: 6, keep: 120, big: [150, 600] };
var GIANT = { under: 5, size: 3.5, top: 320, life: 0.6, heat: 16, burn: 3, hold: 0.9, ring: 144, push: 3, shake: 420, flash: 2.2, roll: 12, hit: 12 };
var VOLLEY = { from: 70, to: 150, n: 24, over: 1.6, look: 10 };
var ORB = { r: 0.8, hover: 2.4, led: 9, drift: 0.6, flick: 4, life: 14, tail: 2.5, stun: 9, stunS: 3.5, arc: 0.14, ease: 0.15, settle: 0.3 };
var RUSH = { after: 1, double: 1.2, most: 512, sim: 12, sky: 24, back: 16 };
var RUSH_LABEL = (v) => "\xD7" + Math.pow(2, Math.max(1, Math.round(Math.log2(Math.max(v, 2)))));
var GIANT_HOW = "giant";
var QUIET = "quiet";
var RING_SPEED2 = 42;
var GUST_FAN = 0.55;
var DRAWN = 40;
var FOG = { most: 8, every: 0.35, life: 30, tapLife: 10, widest: 90 };
var BANK = {
  most: 2,
  quick: 0.5,
  first: 0.3,
  grow: 0.13,
  come: 0.8,
  tap: 0.75,
  rim: 0.35,
  rimMost: 250,
  rimSent: 100,
  front: 1.5,
  lead: 150,
  clears: 2,
  open: 2,
  shut: 0.15,
  dense: 0.066,
  denser: 0.154,
  deep: [15, 30],
  felt: 0.3,
  feltNear: 0.7
};
var BEND = {
  fold: 10,
  stretch: 10,
  far: 1200,
  wide: 0.6,
  lane: 0.35,
  least: 4,
  mostW: 80,
  step: 30,
  life: 40,
  back: 3,
  grow: 0.6,
  most: 1,
  near: 40,
  foldMost: 400,
  rim: 300,
  spring: 0.35,
  ease: 0.12
};
var PORTAL = { most: 12, open: 0.6, life: 45, close: 1.5, edge: 10 };
var PORTAL_STEP = 6;
var PORTAL_TALL = 2.2;
var PORTAL_SINK = 0.1;
var PORTAL_DISK = 0.6;
var STORM = { most: 3, low: 0.2, build: 5, life: [45, 120], fade: 0.4, near: 220, drift: 0.3 };
var STORM_FLOATS = 12;
var STORM_SLOTS = 4;
var ICE_SNOW = { from: 30, full: 150, fall: 24e-4 };
var STORM_RAIN = [0.35, 1];
var stormRain = (r, s) => s * (STORM_RAIN[0] + (STORM_RAIN[1] - STORM_RAIN[0]) * clamp((r - 4) / 296, 0, 1));
var GUST = 0.25;
var BEND_P = new Float32Array(8);
var BEND_R = new Float32Array(3);
var BEND_HINT = {};
var WHOLE_HINT = {};
var WIDE_CLOCK = [40, 250];
var rnd = () => Math.random();
var stormLife = (s) => STORM.life[0] + (STORM.life[1] - STORM.life[0]) * clamp((s - STORM.low) / (1 - STORM.low), 0, 1);
var areaOf2 = (d, r) => 1 - smoothstep(0.5, 1, d / Math.max(r, 0.01));
var timeSide = (b, o, x, z) => (b[o + 4] !== 0 || b[o + 5] !== 0) && (x - b[o]) * b[o + 4] + (z - b[o + 1]) * b[o + 5] < 0 ? 0 : 1;
function timeShown(s, mode, r, last) {
  const how = clamp(mode === 1 ? s / 7 : s, 0, 1);
  return Math.min(1, how / 0.25) * (0.35 + 0.65 * how) * (1 - 0.45 * smoothstep(WIDE_CLOCK[0], WIDE_CLOCK[1], r)) * clamp(last, 0, 1);
}
var Powers = class {
  constructor(brushes) {
    this.b = brushes;
    this.particleBall = particleCarry ? new ParticleBall() : null;
    this.pulses = PULSE_SLOTS.map((slot) => ({ slot, t: 0, T: 1, grow: 0, keep: false, vx: 0, vz: 0, wob: 0, linger: false, gust: false, no: 0, tag: "", tail: 0, age: 0, held: false, args: new Float32Array(12) }));
    this._mine = null;
    this.balls = [];
    this._ball = null;
    this._ballNo = 0;
    this.lastBurst = null;
    this.wb = new WaterBalls();
    this._wbOut = null;
    this._wbKeep = 0;
    this.waterAt = () => 0;
    this._no = 0;
    this.active = -1;
    this.light = new SunLight();
    this.charge = 0;
    this.might = 0;
    this.over = 0;
    this.sent = false;
    this._padT = 0;
    this._tapAt = -9;
    this._tapSel = -1;
    this._tapNo = 0;
    this._tapEnd = 0;
    this._dirSeen = false;
    this._sending = false;
    this._sendCh = 0;
    this.sub = 0;
    this.ability = "";
    this.found = /* @__PURE__ */ new Set();
    this.tapped = -1;
    this.form = "";
    this.hint = "";
    this.casts = 0;
    this.sky = { rainX: 0, rainZ: 0, rain: 0, radius: 90 };
    this.reticle = { x: 0, z: 0, r: 10, kind: 1, dx: 0, dz: 0, arrow: 0, glow: 0.2 };
    this.air = null;
    this.skyB = new Float32Array(12);
    this._sky = false;
    this.hole = { on: false, x: 0, y: 0, z: 0, age: 0, charge: 0, pull: 0, flash: 0, eventR: 0, reach: HOLE.reach, deep: HOLE.deep, born: false, up: 4.5, held: false, life: HOLE.life };
    this.shake = 0;
    this.bolts = new Float32Array(16);
    this.flash = 0;
    this._bolts = [];
    this.bolts2 = new Float32Array(16);
    this.boltx = new Float32Array(BOLT.most * 12);
    this._volley = null;
    this.orb = { on: false, x: 0, y: 0, z: 0, age: 0, vx: 0, vz: 0, held: false, seed: 0, arcT: 0, ax: 0, ay: 0, az: 0, arcK: 1, near: null, nearAt: { x: 0, y: 0, z: 0 } };
    this.orbF = new Float32Array(8);
    this._ffT = 0;
    this._rwT = 0;
    this.thunder = [];
    this.fogs = new Float32Array(FOG.most * 4);
    this.fogRise = new Float32Array(FOG.most);
    this.fogSteam = new Uint8Array(FOG.most);
    this._fogs = [];
    this.banks = new Float32Array(BANK.most * 4);
    this.bankIn = new Float32Array(BANK.most);
    this.clears = new Float32Array(BANK.clears * 4);
    this.wide = new Float32Array((BANK.most + BANK.clears) * 4);
    this._banks = [];
    this._bank = null;
    this._slot = new Array(BANK.most).fill(null);
    this._clears = [];
    for (let k = 0; k < BANK.clears; k++) this._clears.push({ by: -1, x: 0, z: 0, r: 0, k: 0, on: false });
    this._mid = 0;
    this.windAt = (x, z, out = [0, 0]) => {
      out[0] = 0;
      out[1] = 0;
      return out;
    };
    this._w = [0, 0];
    this.portals = new Float32Array(12);
    this.portalCells = [0, 0];
    this.portalGen = 0;
    this._carry = { x: 0, y: 0, z: 0, vx: 0, vz: 0, turn: 0, dy: 0 };
    this._ends = [];
    this._pr = 0;
    this._plife = 0;
    this._hold = null;
    this.bends = [];
    this._bendOut = { m: 1, ux: 1, uz: 0 };
    this.blink = null;
    this._next = 0;
    this.storms = new Float32Array(STORM_SLOTS * STORM_FLOATS);
    this._storms = [];
    this._held = null;
    this._aside = null;
    this.stormGreen = new Float32Array(4);
    this.falls = new Float32Array(STORM_SLOTS);
    this._fallAge = 0;
    this.skyWind = null;
    this._rang = false;
    this._chain = null;
    this.map = null;
    this.aimIs = { water: 0, fire: 0, heat: 0 };
    this.watch = { on: false, x: 0, z: 0, water: 0, fire: 0, heat: 0, tag: "" };
    this.sword = new Sword(this);
    this.clock = { pace: 1, look: 0 };
    this.bankNo = 0;
    this.bankNew = null;
    this._fol = { on: false, sky: false, x: 0, z: 0, px: 0, pz: 0 };
    this._st = { x0: 0, z0: 0, k: 1 };
  }
  setMap(map) {
    this.map = map;
  }
  // The window the simulation holds has moved through the world by (dx, dz) m: everything held in its coordinates
  // moves the other way.
  shift(dx, dz) {
    const b = this.b;
    for (let i = 0; i < 8; i++) {
      const k = i * 12;
      b[k] -= dx;
      b[k + 1] -= dz;
      b[k + 8] -= dx;
      b[k + 9] -= dz;
    }
    for (const p of this.pulses) {
      p.args[0] -= dx;
      p.args[1] -= dz;
      p.args[10] -= dx;
      p.args[11] -= dz;
    }
    this.sky.rainX -= dx;
    this.sky.rainZ -= dz;
    this.reticle.x -= dx;
    this.reticle.z -= dz;
    this.hole.x -= dx;
    this.hole.z -= dz;
    this.watch.x -= dx;
    this.watch.z -= dz;
    for (let i = 0; i < 4; i++) {
      this.bolts[i * 4] -= dx;
      this.bolts[i * 4 + 2] -= dz;
      this.bolts2[i * 4] -= dx;
      this.bolts2[i * 4 + 2] -= dz;
    }
    for (const bt of this._bolts) {
      bt.s[0] -= dx;
      bt.s[2] -= dz;
      bt.s[4] -= dx;
      bt.s[6] -= dz;
    }
    {
      const o = this.orb;
      o.x -= dx;
      o.z -= dz;
      o.ax -= dx;
      o.az -= dz;
      if (o.near) o.near = null;
      if (this._volley) {
        this._volley.x -= dx;
        this._volley.z -= dz;
      }
    }
    for (let i = 0; i < this.fogs.length / 4; i++) {
      this.fogs[i * 4] -= dx;
      this.fogs[i * 4 + 1] -= dz;
    }
    this.portals[0] -= dx;
    this.portals[1] -= dz;
    this.portals[4] -= dx;
    this.portals[5] -= dz;
    for (const o of this._fogs) {
      o.px -= dx;
      o.pz -= dz;
    }
    for (const o of [...this._bolts, ...this._fogs, ...this._banks, ...this._clears, ...this._ends, ...this.thunder, ...this._storms]) {
      o.x -= dx;
      o.z -= dz;
    }
    for (let i = 0; i < BANK.most; i++) {
      this.banks[i * 4] -= dx;
      this.banks[i * 4 + 1] -= dz;
    }
    for (let i = 0; i < BANK.clears; i++) {
      this.clears[i * 4] -= dx;
      this.clears[i * 4 + 1] -= dz;
    }
    for (let i = 0; i < BANK.most + BANK.clears; i++) {
      this.wide[i * 4] -= dx;
      this.wide[i * 4 + 1] -= dz;
    }
    if (this._aside) {
      this._aside.st.x -= dx;
      this._aside.st.z -= dz;
    }
    if (this._chain) {
      this._chain.x -= dx;
      this._chain.z -= dz;
    }
    if (this.blink) {
      this.blink.x -= dx;
      this.blink.z -= dz;
    }
    for (const b2 of this.bends) {
      b2.ax -= dx;
      b2.az -= dz;
      b2.bx -= dx;
      b2.bz -= dz;
    }
    for (const b2 of this.wb.list) {
      b2.x -= dx;
      b2.z -= dz;
    }
    {
      const f = this._fol;
      f.x -= dx;
      f.z -= dz;
      f.px -= dx;
      f.pz -= dz;
    }
    this.sword.shift(dx, dz);
    this.light.shift(dx, dz);
    this.particleBall?.shift(dx, dz);
  }
  reset() {
    this.b.fill(0);
    this._tapAt = -9;
    for (const p of this.pulses) {
      p.t = 0;
      p.vx = p.vz = 0;
    }
    this.balls.length = 0;
    this._ball = null;
    this.lastBurst = null;
    this.active = -1;
    this._rang = false;
    this.charge = 0;
    this.might = 0;
    this.over = 0;
    this.sent = false;
    this.hole.on = false;
    this.hole.charge = 0;
    this.hole.pull = 0;
    this._bolts.length = 0;
    this._fogs.length = 0;
    this._chain = null;
    this.flash = 0;
    this._volley = null;
    this.orb.on = false;
    this.orb.near = null;
    this._ffT = this._rwT = 0;
    this._banks.length = 0;
    this._bank = null;
    this._slot.fill(null);
    this.banks.fill(0);
    this.bankIn.fill(0);
    this.clears.fill(0);
    this.wide.fill(0);
    for (const c of this._clears) {
      c.by = -1;
      c.k = 0;
      c.on = false;
    }
    this._storms.length = 0;
    this._held = null;
    this._aside = null;
    this.storms.fill(0);
    this.falls.fill(0);
    this._fallAge = 0;
    this._ends.length = 0;
    this._pr = 0;
    this._plife = 0;
    this._hold = null;
    this.blink = null;
    this.bends.length = 0;
    this.bolts.fill(0);
    this.bolts2.fill(0);
    this.boltx.fill(0);
    this.orbF.fill(0);
    this.fogs.fill(0);
    this.fogRise.fill(0);
    this.fogSteam.fill(0);
    this.portals.fill(0);
    this.portalCells[0] = this.portalCells[1] = 0;
    this.sword.reset();
    this.wb.reset();
    this._wbOut = null;
    this._wbKeep = 0;
    this.light.reset();
    this.particleBall?.reset();
    this.clock.pace = 1;
    this.clock.look = 0;
    this._fol.on = false;
  }
  // The held power's stroke this frame (see FOLLOW): it starts where its middle was a frame ago (x0, z0) and each spot
  // of it takes k of the strength. A power not being followed, over the whole map or aimed at the clouds, or one that
  // jumped further than a stroke may run, is a round area as before (x0, z0 its middle, k 1).
  _stroke(mx, mz, R, whole) {
    const f = this._fol, S = this._st;
    S.x0 = mx;
    S.z0 = mz;
    S.k = 1;
    if (!f.on || whole || this._sky) return S;
    const L = hyp2(mx - f.px, mz - f.pz);
    if (L < 1e-3 || L > FOLLOW.longest) return S;
    S.x0 = f.px;
    S.z0 = f.pz;
    S.k = FOLLOW.chord * R / (FOLLOW.chord * R + L);
    return S;
  }
  // A thing the thumb steers eases to the speed it is asked for (see STEER)
  _steer(p, vx, vz, tau, dt) {
    const e = 1 - Math.exp(-Math.max(dt, 0) / tau);
    p.vx += (vx - p.vx) * e;
    p.vz += (vz - p.vz) * e;
  }
  _set(slot, x, z, r, kind, dx, dz, s, mode, x0, z0, y, last) {
    if (slot === 0 && this._sky) {
      this.b[3] = 0;
      this.b[6] = 0;
      const q2 = this.skyB;
      q2[0] = x;
      q2[1] = z;
      q2[2] = r;
      q2[3] = kind;
      q2[4] = dx;
      q2[5] = dz;
      q2[6] = s;
      q2[7] = mode;
      q2[8] = x0;
      q2[9] = z0;
      q2[10] = y;
      q2[11] = last;
      return;
    }
    const b = this.b, k = slot * 12;
    b[k] = x;
    b[k + 1] = z;
    b[k + 2] = r;
    b[k + 3] = kind;
    b[k + 4] = dx;
    b[k + 5] = dz;
    b[k + 6] = s;
    b[k + 7] = mode;
    b[k + 8] = x0;
    b[k + 9] = z0;
    b[k + 10] = y;
    b[k + 11] = last;
  }
  _clear(slot) {
    this.b[slot * 12 + 3] = 0;
    this.b[slot * 12 + 6] = 0;
  }
  // A pulse rings on for `seconds`, its strength fading over the second half (keep: it does not fade); grow: its
  // mode grows this much a second (a ring's radius). x0, z0: where a stroke starts (none: a round area).
  // It stays where it is put unless it is given a speed (p.vx, p.vz, m/s) after.
  // Which of the seven slots it gets (the one rule, written once):
  // - a tap, a strike or a ring always gets one: a free slot; with none free, the place of a tap or ring in its last
  //   half second (it has all but faded); failing that the oldest lingering thing gives way to it; failing that the
  //   one nearest its end, as it always was;
  // - a thing that lasts (linger: a wind let go, a walking tornado, a moon patch ...; high: a storm's gusts, which
  //   hold theirs for minutes) takes a free slot only while fewer than LASTING_MOST of the seven hold lasting things;
  //   beyond that the oldest lingering thing gives way to it (never a storm's gusts), so three slots are always
  //   left to the taps and rings.
  // (high: of the free slots, the last one, so that the driven winds let go before the gusts keep their order,
  // which the sky's push on the clouds follows)
  _pulse(seconds, x, z, r, kind, dx, dz, s, mode, y, last, x0, z0, grow = 0, keep = false, high = false, linger = false) {
    const L = this.pulses;
    let free = null, soon = null, oldest = null, lasting = 0;
    for (let i = 0; i < L.length; i++) {
      const q2 = L[i];
      if (q2.t <= 0) {
        if (!free || high || q2.t < free.t) free = q2;
        continue;
      }
      if (q2.gust || q2.linger) {
        lasting++;
        if (q2.linger && (!oldest || q2.no < oldest.no)) oldest = q2;
      } else if (!soon || q2.t < soon.t) soon = q2;
    }
    let p;
    if (high || linger) p = lasting >= LASTING_MOST && oldest ? oldest : free || soon || oldest;
    else p = free || (soon && soon.t < 0.5 ? soon : oldest) || soon;
    if (!p) {
      p = L[0];
      for (const q2 of L) if (q2.t < p.t) p = q2;
    }
    p.t = seconds;
    p.T = seconds;
    p.grow = grow;
    p.keep = keep;
    p.vx = 0;
    p.vz = 0;
    p.wob = rnd() * 6.2832;
    p.linger = linger;
    p.gust = high;
    p.no = ++this._no;
    p.tag = "";
    p.tail = 0;
    p.age = 0;
    p.held = false;
    p.spread = 0;
    const a = p.args;
    a[0] = x;
    a[1] = z;
    a[2] = r;
    a[3] = kind;
    a[4] = dx;
    a[5] = dz;
    a[6] = s;
    a[7] = mode;
    a[8] = y;
    a[9] = last;
    a[10] = x0 === void 0 ? x : x0;
    a[11] = z0 === void 0 ? z : z0;
    return p;
  }
  // The lingering thing with this tag that is still running (the walking tornado, the moon patch ...), or none.
  _tagged(tag) {
    for (const p of this.pulses) if (p.t > 0 && p.tag === tag) return p;
    return null;
  }
  // A new thing has been done: the game stops telling how (the black hole led).
  _found(key) {
    if (!this.found.has(key)) this.found.add(key);
  }
  // The sideways pull of the gathers being held and of the black hole at a spot, m/s2 (x, z into out), as the
  // simulation works it out (gravityWant in gpu/wgsl/sim.js; without the turning): for what the simulation does not
  // carry, the pieces the Sword has cut.
  pullAt(x, z, out) {
    const b = this.b, hole = this.hole;
    let px = 0, pz = 0;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] !== 4 || b[o + 7] !== 2 || b[o + 6] <= 0) continue;
      const ox = b[o] - x, oz = b[o + 1] - z, d = hyp2(ox, oz), R = Math.max(b[o + 2], 0.01);
      const f = b[o + 6] * areaOf2(d, gatherReach(R, b[o + 11])) * smoothstep(0.05, 0.4, d / R) / Math.max(d, 0.5);
      px += ox * f;
      pz += oz * f;
    }
    if (hole.on && hole.pull > 0) {
      const ox = hole.x - x, oz = hole.z - z, d = hyp2(ox, oz), f = 150 * hole.pull * clamp(1 - d / hole.reach, 0, 1) * smoothstep(0, 4, d) / Math.max(d, 0.5);
      px += ox * f;
      pz += oz * f;
    }
    out[0] = px;
    out[1] = pz;
    return out;
  }
  _height(x, z) {
    return this.map ? this.map.solidAt(x, z) : 0;
  }
  _cell() {
    return this.map && this.map.cell ? this.map.cell : 1;
  }
  // how thick the tree crowns are at a spot 0..1 (as the map was built: the CPU does not see them burn)
  _crown(x, z) {
    const m = this.map;
    if (!m || !m.soil || !m.n) return 0;
    const n = m.n, i = clamp(Math.floor(x / m.cell), 0, n - 1), j = clamp(Math.floor(z / m.cell), 0, n - 1);
    return m.soil[(j * n + i) * 4 + 3] || 0;
  }
  // How time runs at a spot, read from the time brushes as the simulation reads them: scale is its pace (1 as
  // usual, under 1 slowed, 0.02 stopped, over 1 fast forward); rewind 0..1 is how hard the spot is drawn back.
  timeAt(x, z) {
    let scale = 1, rewind = 0;
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, s = b[o + 6];
      if (b[o + 3] !== 16 || s <= 0) continue;
      const f = areaOf2(hyp2(x - b[o], z - b[o + 1]), b[o + 2]) * timeSide(b, o, x, z);
      if (f <= 0) continue;
      const mode = Math.round(b[o + 7]);
      if (mode === 1) scale = Math.max(scale, 1 + Math.min(s, RUSH.sim - 1) * f);
      else if (mode === 2) rewind = Math.max(rewind, s * f);
      else scale *= 1 - s * f;
    }
    const t = this._time || (this._time = { scale: 1, rewind: 0, back: 0 });
    t.scale = scale;
    t.rewind = Math.min(1, rewind);
    t.back = Math.min(RUSH.back, rewind);
    return t;
  }
  // How hard the fallen are brought back at a spot (see REVIVE): Bloom's Revive there (its strength 0..1), or 1 where
  // time is turned back hard (a rewind of 0.5 or more). 0: nothing brings them back here. (Read per creature and per
  // cut half each frame: eight brushes looked at, nothing made.)
  reviveAt(x, z) {
    const b = this.b;
    let s = 0;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, v = b[o + 6];
      if (v <= 0) continue;
      const kind = b[o + 3];
      if (kind === 9 && Math.round(b[o + 7]) === 4) {
        if (hyp2(x - b[o], z - b[o + 1]) < b[o + 2]) s = Math.max(s, Math.min(1, v));
      } else if (kind === 16 && Math.round(b[o + 7]) === 2 && v * areaOf2(hyp2(x - b[o], z - b[o + 1]), b[o + 2]) * timeSide(b, o, x, z) >= 0.5) s = 1;
    }
    return s;
  }
  // Where Bloom's Revive is cast now (the strongest), for bringing back the lost: { x, z, r, s } (one object, written
  // afresh each call), or null
  reviveSpot() {
    const b = this.b;
    let best = -1;
    for (let k = 0; k < 8; k++) {
      const o2 = k * 12;
      if (b[o2 + 3] === 9 && Math.round(b[o2 + 7]) === 4 && b[o2 + 6] > 0 && (best < 0 || b[o2 + 6] > b[best * 12 + 6])) best = k;
    }
    if (best < 0) return null;
    const o = best * 12, q2 = this._rvSpot || (this._rvSpot = { x: 0, z: 0, r: 0, s: 0 });
    q2.x = b[o];
    q2.z = b[o + 1];
    q2.r = b[o + 2];
    q2.s = b[o + 6];
    return q2;
  }
  // ---- the doorways, as the game, the folk and the drawing ask about them. k: 0 the way in, 1 the way out.
  // How far (m) a spot lies in front of portal k (behind: below 0). Unchanged by a window move.
  portalSide(k, x, z) {
    const p = this.portals, o = k * 4, y = p[8 + k];
    return (x - p[o]) * Math.sin(y) - (z - p[o + 1]) * Math.cos(y);
  }
  // Whether the doorway k can take anything through now: both are there, more than half open, and it is not being
  // held (a doorway dragged about does not sweep things through).
  portalOpen(k) {
    const p = this.portals;
    return p[7] >= 1 && p[3] > 0.5 && !this._hold && k >= 0 && k <= 1;
  }
  // Whether something that was s0 in front of doorway k and is now at (x, y, z), s1 in front of it, has gone through:
  // from its front to its back, inside the oval (y: the height of its middle; undefined: anything low on the ground).
  portalCross(k, s0, s1, x, y, z) {
    if (!(s0 > 0 && s1 <= 0) || s0 - s1 > PORTAL_STEP || !this.portalOpen(k)) return false;
    const p = this.portals, o = k * 4, r = p[2] * (0.25 + 0.75 * Math.min(1, p[3])), yw = p[8 + k];
    const t = (x - p[o]) * Math.cos(yw) + (z - p[o + 1]) * Math.sin(yw);
    if (y === void 0) return Math.abs(t) < r;
    const H = PORTAL_TALL * r, h = y - p[10 + k] - (0.5 - PORTAL_SINK) * H;
    return Math.abs(t) < r * riftWidth(h / (0.5 * H));
  }
  // Something gone into doorway k at (x, y, z), moving (vx, vz), comes out of the other's front: its place carried
  // by the pair (turned by turn = the other's facing - this one's + pi, the height by the grounds' difference), its
  // way turned as much, its speed kept. Writes this._carry and returns it (no garbage).
  portalCarry(k, x, y, z, vx, vz) {
    const p = this.portals, a = k * 4, b = (1 - k) * 4, turn = p[9 - k] - p[8 + k] + Math.PI;
    const c = Math.cos(turn), s = Math.sin(turn), ox = x - p[a], oz = z - p[a + 1], o = this._carry;
    o.x = p[b] + ox * c - oz * s;
    o.z = p[b + 1] + ox * s + oz * c;
    o.dy = p[11 - k] - p[10 + k];
    o.y = y + o.dy;
    o.vx = vx * c - vz * s;
    o.vz = vx * s + vz * c;
    o.turn = turn;
    return o;
  }
  // A point aimed at the foot of either doorway (a bolt striking, a puff drifting in): where it comes out (a little
  // in front of the other's foot, turned as the pair turns), in this._carry; null if it is not in either doorway.
  portalPoint(x, z) {
    const p = this.portals;
    if (!this.portalOpen(0)) return null;
    for (let k = 0; k < 2; k++) {
      const yw = p[8 + k], o = k * 4, s = this.portalSide(k, x, z), t = (x - p[o]) * Math.cos(yw) + (z - p[o + 1]) * Math.sin(yw);
      if (s > -0.3 && s < Math.max(1.5, 0.15 * p[2]) && Math.abs(t) < p[2]) {
        const c = this.portalCarry(k, x, 0, z, 0, 0), yo = p[9 - k];
        c.x += Math.sin(yo) * 1.5;
        c.z -= Math.cos(yo) * 1.5;
        return c;
      }
    }
    return null;
  }
  // How time runs for what has one clock for the whole world (the sway of the trees, the ripples on the water, the
  // waves over the grass, the weather, the clouds' drift): time as it is at the eye, each area of bent time counted
  // by how wide it is (one of 60 m or less not at all: only what is in it changes; from 400 m up in full: the eye
  // inside it sees nothing but it). Written into this.clock: pace (1 as usual, 0.02 stopped, up to 8 hurried, below
  // nought backward: rewound in full, one and a half times as fast as it ran) and look (what the sky is tinted as:
  // 1 slowed, 2 sped up, 3 turned back, 4 stopped, and how strongly as the part after the point; 0: as usual).
  _clock(x, z) {
    let scale = 1, rewind = 0, look = 0, most = 0;
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, s = b[o + 6];
      if (b[o + 3] !== 16 || s <= 0) continue;
      const f = areaOf2(hyp2(x - b[o], z - b[o + 1]), b[o + 2]) * smoothstep(WIDE_CLOCK[0], WIDE_CLOCK[1], b[o + 2]);
      if (f <= 0) continue;
      const mode = Math.round(b[o + 7]);
      if (mode === 1) scale = Math.max(scale, 1 + s * f);
      else if (mode === 2) rewind = Math.max(rewind, Math.min(1, s) * f);
      else scale *= 1 - Math.min(s, 0.99) * f;
      const shown = timeShown(s, mode, b[o + 2], b[o + 11]) * f;
      if (shown > most) {
        most = shown;
        look = (mode === 3 ? 4 : mode + 1) + Math.min(0.999, shown);
      }
    }
    this.clock.pace = clamp(Math.min(scale, RUSH.sky) * (1 - rewind) - 1.5 * rewind, -1.5, RUSH.sky);
    this.clock.look = look;
  }
  // ---- lightning: a bolt strikes the tallest thing within `look` m of where it is aimed (a crown, a crest, a
  // rock). Forty spots are looked at, spread evenly over the reach (a spiral out from the aim), and a few more round
  // the best of them. Each counts by its height, a crown 9 m more, less a little for being further off (5 m off
  // costs a third of a metre, 20 m off nearly six).
  // how: none for a plain bolt (the old look, PLAIN); GIANT_HOW for the giant one (the old look, GIANT); QUIET for one
  // of a volley (the new look, BOLT; no ring of force: two dozen of them would take every slot of the brushes)
  // top: how high over where it strikes it comes from (m; none: its look's own, PLAIN.top for a plain one); a bolt out
  // of a cloud gives its own (see CLOUD_BOLT)
  _strike(x, z, power, look = 6, lit = 1, how = null, top = null) {
    let bx = x, bz = z;
    if (this.map && look > 0) {
      const m = this.map, score = (px, pz) => m.solidAt(px, pz) + 9 * this._crown(px, pz) - ((px - x) ** 2 + (pz - z) ** 2) / 70;
      let best = score(x, z);
      const a0 = rnd() * 6.2832;
      for (let k = 0; k < 40; k++) {
        const d = Math.sqrt((k + 0.5) / 40) * look, a = a0 + k * 2.39996, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = score(px, pz);
        if (h > best) {
          best = h;
          bx = px;
          bz = pz;
        }
      }
      const near = 0.15 * look;
      for (let k = 0; k < 6; k++) {
        const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * near, px = bx + Math.cos(a) * d, pz = bz + Math.sin(a) * d, h = score(px, pz);
        if (h > best) {
          best = h;
          bx = px;
          bz = pz;
        }
      }
    }
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] === 4 && b[o + 7] === 2 && b[o + 6] > 0 && hyp2(b[o] - bx, b[o + 1] - bz) < Math.max(DRAWN, gatherReach(b[o + 2], b[o + 11]))) {
        bx = b[o];
        bz = b[o + 1];
        break;
      }
    }
    const hole = this.hole;
    if (hole.on && hyp2(hole.x - bx, hole.z - bz) < hole.reach) {
      bx = hole.x;
      bz = hole.z;
    }
    const out = this.portalPoint(bx, bz);
    if (out) {
      bx = out.x;
      bz = out.z;
    }
    const y = this._height(bx, bz), giant = how === GIANT_HOW, quiet = how === QUIET;
    if (look > 0 && top == null && !quiet && power > 0.58)
      this.groundImpact?.(bx, y, bz, giant ? 11 : 3.6, power, "lightning");
    this._pulse(giant ? GIANT.hold : STRIKE_S, bx, bz, giant ? GIANT.heat : 2.2 + 2.6 * power, 6, 0, 0, giant ? GIANT.burn * power : power, 0, y, 1);
    if (giant) this._pulse(GIANT.ring / RING_SPEED2 + 0.3, bx, bz, GIANT.ring, 15, 0, 0, GIANT.push * power, 0, y, 0, void 0, void 0, RING_SPEED2);
    else if (!quiet) this._pulse(0.4, bx, bz, 7, 15, 0, 0, 0.35 * power, 0, y, 0, void 0, void 0, RING_SPEED2);
    const bt = {
      x: bx,
      y,
      z: bz,
      age: 0,
      nu: quiet,
      life: quiet ? BOLT.life : giant ? GIANT.life : PLAIN.life,
      size: giant ? GIANT.size : 1,
      top: top > 0 ? top : quiet ? BOLT.top : giant ? GIANT.top : PLAIN.top,
      n: 0,
      s: [0, 0, 0, 0, 0, 0, 0, 0],
      seed: Math.floor(rnd() * 997)
    };
    if (this.map && quiet && rnd() < BOLT.side) this._sides(bt, look, power);
    this._bolts.push(bt);
    if (this._bolts.length > BOLT.most) this._bolts.shift();
    this.flash = Math.max(this.flash, (0.4 + 0.6 * power) * lit * (giant ? GIANT.flash : 1));
    const wetDepth = this.waterAt(bx, bz) || 0;
    this.thunder.push({ x: bx, z: bz, power, roll: giant ? GIANT.roll : void 0, hit: giant ? GIANT.hit : void 0, wet: wetDepth > 0.3 });
    if (sandboxV2 && !quiet && wetDepth > 0.25 && this.onWetBolt && (this._wetArcCool || 0) <= 0) {
      this._wetArcCool = 0.28;
      this.onWetBolt(bx, y + wetDepth, bz, power);
    }
    for (const p of this._fogs) if (hyp2(p.x - bx, p.z - bz) < p.r) p.d -= 0.1;
    for (const p of this._banks) if (hyp2(p.x - bx, p.z - bz) < p.r) p.d -= 0.1 * Math.min(1, (20 / p.r) ** 2);
  }
  // How high over the land at (x, z) a bolt out of the cloud there starts (see CLOUD_BOLT): `into` m over the clouds'
  // base there (base: that base, window y, when the caller knows it; else the clouds' own, cloudBaseAt), at least
  // PLAIN.top m; PLAIN.top where the clouds are not known (tests; the first frames, before the clouds are out: null,
  // which is not a number to compare, since null > -1e6 holds in JS).
  cloudTop(x, z, base = null) {
    const b = base ?? (this.cloudBaseAt ? this.cloudBaseAt(x, z) : null);
    if (b == null || !(b > -1e6)) return PLAIN.top;
    return clamp(b - this._height(x, z) + CLOUD_BOLT.into, PLAIN.top, CLOUD_BOLT.most);
  }
  // A flash inside the cloud over (x, z) (see SHEET): a bolt with no channel (top 0: wgsl/streaks.js draws none, the
  // land is not lit under it), standing 60 m under the clouds' base there, so that the clouds' march, which lights
  // them from every bolt from its foot up to the layer's base, lights only the cloud.
  _sheet(x, z, power, lit = 1) {
    const g = this._height(x, z), cb = this.cloudBaseAt ? this.cloudBaseAt(x, z) : null, y = cb != null && cb > -1e6 ? Math.max(g, cb - 60) : g + PLAIN.top - 60;
    const bt = { x, y, z, age: 0, nu: false, life: SHEET.life, size: 1, top: 0, n: 0, s: [0, 0, 0, 0, 0, 0, 0, 0], seed: Math.floor(rnd() * 997) };
    this._bolts.push(bt);
    if (this._bolts.length > BOLT.most) this._bolts.shift();
    this.flash = Math.max(this.flash, SHEET.flash * (0.4 + 0.6 * power) * lit);
  }
  // A bolt's branches find the tallest things round where it struck (see BOLT): up to two, apart from each other,
  // each struck too (a strike that hurts what stands there, and heat while a brush is free: two dozen bolts of a
  // volley would take every brush), as its own thing in the bolt's drawing (bt.s: x, y, z, - of each, y at the top
  // of what it struck: a crown's top).
  _sides(bt, look, power) {
    const m = this.map, R = Math.max(12, look * BOLT.reach), a0 = rnd() * 6.2832;
    let h1 = -1e9, x1 = 0, z1 = 0, h2 = -1e9, x2 = 0, z2 = 0;
    for (let k = 0; k < 40; k++) {
      const d = 3 + Math.sqrt((k + 0.5) / 40) * (R - 3), a = a0 + k * 2.39996, px = bt.x + Math.cos(a) * d, pz = bt.z + Math.sin(a) * d;
      const h = m.solidAt(px, pz) + 9 * this._crown(px, pz) - 0.04 * d;
      if (h < bt.y + BOLT.rise) continue;
      if (h > h1) {
        if (hyp2(px - x1, pz - z1) > 5) {
          h2 = h1;
          x2 = x1;
          z2 = z1;
        }
        h1 = h;
        x1 = px;
        z1 = pz;
      } else if (h > h2 && hyp2(px - x1, pz - z1) > 5) {
        h2 = h;
        x2 = px;
        z2 = pz;
      }
    }
    const hits = [[h1, x1, z1], [h2, x2, z2]];
    for (const [h, px, pz] of hits) {
      if (h < -1e8) continue;
      const gy = this._height(px, pz), o = bt.n * 4;
      bt.s[o] = px;
      bt.s[o + 1] = gy + 9 * this._crown(px, pz);
      bt.s[o + 2] = pz;
      bt.n++;
      if (this.pulses.some((q2) => q2.t <= 0)) this._pulse(STRIKE_S, px, pz, 1.5 + 1.5 * power, 6, 0, 0, power * BOLT.share, 0, gy, 1);
      this.thunder.push({ x: px, z: pz, power: power * BOLT.share });
    }
  }
  // Ball lightning (see ORB): made where it is aimed if there is none, else the one there is led toward the aim
  _orbAt(x, z, gy, dt, held) {
    const o = this.orb;
    if (!o.on) {
      o.on = true;
      o.x = x;
      o.z = z;
      o.y = gy + ORB.hover;
      o.age = 0;
      o.vx = 0;
      o.vz = 0;
      o.seed = rnd() * 100;
      o.arcT = 0;
      o.arcK = 1;
      o.near = null;
    }
    if (held) {
      const ex = x - o.x, ez = z - o.z, d = hyp2(ex, ez);
      if (d > 1e-6 && dt > 0) {
        const want = Math.min(ORB.led, d / ORB.settle), e = 1 - Math.exp(-dt / ORB.ease);
        o.vx += (ex / d * want - o.vx) * e;
        o.vz += (ez / d * want - o.vz) * e;
        const mx = o.vx * dt, mz = o.vz * dt;
        if (mx * ex + mz * ez >= d * d) {
          o.x = x;
          o.z = z;
          o.vx = o.vz = 0;
        } else {
          o.x += mx;
          o.z += mz;
        }
      } else if (dt > 0) {
        const e = 1 - Math.exp(-dt / ORB.ease);
        o.vx -= o.vx * e;
        o.vz -= o.vz * e;
      }
      o.age = Math.min(o.age, ORB.life - ORB.tail - 4);
    }
    o.held = held;
  }
  // Each frame: it drifts (let go) with the wind and wanders, bobs over the ground, crackles, and fades at its end;
  // written out for the drawing (orbF)
  _orbStep(dt) {
    const o = this.orb, F = this.orbF;
    if (!o.on) {
      F.fill(0);
      return;
    }
    const t = dt * this.timeAt(o.x, o.z).scale;
    if (!o.held) {
      o.age += t;
      const w = this.windAt(o.x, o.z, this._w) || this._w, k = Math.min(1, t * 0.6);
      const wx = (w[0] || 0) * ORB.drift + Math.sin(o.age * 0.7 + o.seed) * 0.8, wz = (w[1] || 0) * ORB.drift + Math.cos(o.age * 0.9 + o.seed * 1.3) * 0.8;
      o.vx += (wx - o.vx) * k;
      o.vz += (wz - o.vz) * k;
      o.x += o.vx * t;
      o.z += o.vz * t;
    }
    const want = this._height(o.x, o.z) + ORB.hover + 0.4 * Math.sin(o.age * 2.3 + o.seed);
    o.y += (want - o.y) * Math.min(1, t * 3);
    if (o.age >= ORB.life) {
      o.on = false;
      o.near = null;
      F.fill(0);
      return;
    }
    o.arcT -= t;
    o.arcK += t / 0.12;
    if (o.arcT <= 0) {
      o.arcT = ORB.arc * (0.4 + 1.2 * rnd());
      o.arcK = 0;
      if (o.near && rnd() < 0.6) {
        o.ax = o.near.x;
        o.ay = o.near.y;
        o.az = o.near.z;
      } else {
        let best = -1e9;
        for (let k = 0; k < 4; k++) {
          const a = rnd() * 6.2832, d = 1.5 + rnd() * (ORB.stun * 0.6), px = o.x + Math.cos(a) * d, pz = o.z + Math.sin(a) * d;
          const h = (this.map ? this.map.solidAt(px, pz) : 0) + 6 * this._crown(px, pz);
          if (h > best) {
            best = h;
            o.ax = px;
            o.az = pz;
            o.ay = Math.min(h, o.y + 4);
          }
        }
      }
    }
    const fade = clamp((ORB.life - o.age) / ORB.tail, 0, 1) * clamp(o.age / 0.25 + 0.3, 0, 1);
    o.near = null;
    F[0] = o.x;
    F[1] = o.y;
    F[2] = o.z;
    F[3] = Math.max(fade, 1e-3);
    F[4] = o.ax;
    F[5] = o.ay;
    F[6] = o.az;
    F[7] = o.arcK < 1 ? (1 - o.arcK) * fade : 0;
  }
  // A volley coming down (see VOLLEY): its next bolts, at random over its area
  _volleyStep(dt, mapSize) {
    const v = this._volley;
    if (!v) return;
    v.wait -= dt;
    while (v.wait <= 0 && v.left > 0) {
      const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * v.R;
      const px = clamp(v.x + Math.cos(a) * d, 8, mapSize - 8), pz = clamp(v.z + Math.sin(a) * d, 8, mapSize - 8);
      this._strike(px, pz, v.power * (0.7 + 0.3 * rnd()), VOLLEY.look, 1, QUIET);
      v.left--;
      v.wait += v.every * (0.3 + 1.4 * rnd());
    }
    if (v.left <= 0) this._volley = null;
  }
  // ---- storms
  // The storm the power takes hold of at (x, z): one of about that size already standing there (over the whole map:
  // the one there is), or a new one. One more than there may be takes the place of the one nearest its end.
  _storm(x, z, r, whole) {
    const L = this._storms;
    for (const st2 of L) {
      if (st2.whole !== whole) continue;
      if (whole || hyp2(st2.x - x, st2.z - z) < 0.5 * Math.max(st2.r, r) && r < 2 * st2.r && st2.r < 2 * r) {
        st2.was = st2.was || {};
        const w = st2.was;
        w.left = st2.left;
        w.T = st2.T;
        w.top = st2.top;
        w.s = st2.s;
        w.x = st2.x;
        w.z = st2.z;
        w.r = st2.r;
        st2.held = true;
        st2.heldT = 0;
        this._endGust(st2);
        return st2;
      }
    }
    this._aside = null;
    if (L.length >= STORM.most) {
      let k = 0;
      for (let j = 1; j < L.length; j++) if (L[j].left < L[k].left) k = j;
      this._endGust(L[k]);
      this._aside = { st: L[k], at: k };
      L.splice(k, 1);
    }
    const st = { x, z, r, whole, s: STORM.low, top: STORM.low, age: 0, heldT: 0, left: 1, T: 0, held: true, next: 0.15, t: rnd() * 20, p: null };
    L.push(st);
    return st;
  }
  _endGust(st) {
    if (st.p) {
      st.p.t = 0;
      st.p = null;
    }
  }
  // Every storm ends at once, its gusts with it (the benchmark, as it moves to its next place: a storm let go there
  // would otherwise strike and gust on into the next minutes of the run, which the old lightning never did)
  endStorms() {
    for (const st of this._storms) this._endGust(st);
    this._storms.length = 0;
    this._held = null;
    this._aside = null;
    this.storms.fill(0);
  }
  // Let go, a storm lives on by itself, the longer the stronger it was built.
  _letGo(st) {
    if (st.heldT >= 0.5) this._aside = null;
    st.held = false;
    st.top = st.s;
    st.T = st.left = stormLife(st.s);
    if (this._held === st) this._held = null;
  }
  // Each storm runs its course. One let go drifts with the wind (the weather's, and the winds the powers drive
  // over it), is worn down or fed by the powers that reach it (as they mark the clouds: engine._cloudEdits), and
  // weakens toward its end, all at the pace time runs where it stands. Every one strikes, each bolt at the tallest
  // thing within its reach (14 m for a weak bolt, 36 m for the strongest), and brings a gusty wind: the wind blowing
  // there (if there is next to none, from the west), rising to gusts and easing off again every few seconds, harder
  // the stronger the storm (even at its calmest a breeze of over 5 m/s). Then all are written out for the sky and
  // the simulation.
  _stormsStep(dt, player, mapSize) {
    const L = this._storms, b = this.b, hole = this.hole;
    for (let n = L.length - 1; n >= 0; n--) {
      const st = L[n];
      if (st.whole) {
        st.x = mapSize / 2;
        st.z = mapSize / 2;
        st.r = 1e5;
      }
      const px = st.whole ? player.x : st.x, pz = st.whole ? player.z : st.z, size = st.whole ? R_MAX : Math.max(st.r, 1);
      const tm = this.timeAt(px, pz), pace = tm.scale;
      let wear = 0, feed = 0, wx = 0, wz = 0, soak = 0;
      for (let k = 0; k < 8; k++) {
        const o2 = k * 12, kind = b[o2 + 3], s = b[o2 + 6];
        if (!kind || s <= 0) continue;
        const r = b[o2 + 2], md = b[o2 + 7], last = b[o2 + 11], d = hyp2(b[o2] - px, b[o2 + 1] - pz);
        const reach2 = 300 + 9 * Math.min(r, R_MAX), over = areaOf2(d, size + reach2) * Math.min(1, (reach2 / size) ** 2);
        const still = b[o2 + 4] === 0 && b[o2 + 5] === 0;
        if (kind === 1) {
          if (md === GUST) continue;
          if (md < 0.5) {
            const f = areaOf2(d, r);
            wx += b[o2 + 4] * s * f;
            wz += b[o2 + 5] * s * f;
            if (s > 25) wear += 0.4 * (s - 25) * over;
          } else {
            const wk = clamp((s * r - 400) / 2500, 0, 1);
            if (wk > 0.2) feed += 1.2 * wk * over;
          }
        } else if (kind === 2) wear += 12 * smoothstep(0.05, 0.5, last) * (0.4 + 0.6 * clamp((r - 4) / 30, 0, 1)) * over;
        else if (kind === 4) {
          if (md > 2.5) {
            if (last > 0.05) wear += 2.4 * s * last * over;
            else if (last < -0.05) feed += s * -last * over;
          } else if (md > 1.5) feed += Math.min(1.6, 0.05 * s) * over;
          else if (md > 0.5) wear += Math.min(10, 1.6 * s) * over;
        } else if ((kind === 3 || kind === 7) && k === 0 && md < 0.5 && still && r >= 12) {
          feed += 2 * Math.min(1, last) * over;
          soak += Math.min(1, last) * over;
        } else if (kind === 5 && still && r >= 12) wear += 3 * Math.min(1, md) * over;
      }
      if (hole.on && hyp2(hole.x - px, hole.z - pz) < 1600 + size) wear += 15 * hole.pull * Math.min(1, (1600 / size) ** 2);
      const sky = this.skyWind ? this.skyWind() : this.windAt(px, pz, this._w), ax = (sky && sky[0] || 0) + wx, az = (sky && sky[1] || 0) + wz;
      if (!st.held) {
        st.left -= dt * (pace * (1 + wear) + 40 * tm.rewind);
        if (feed > 0) st.left = Math.min(st.T, st.left + dt * pace * feed);
        if (st.left <= 0 || !st.whole && (st.x < -0.5 * mapSize || st.z < -0.5 * mapSize || st.x > 1.5 * mapSize || st.z > 1.5 * mapSize)) {
          this._endGust(st);
          L.splice(n, 1);
          continue;
        }
        st.s = st.top * clamp(st.left / (st.T * STORM.fade), 0, 1);
        if (!st.whole) {
          const k = STORM.drift * clamp(st.r / 60, 0.15, 1) * dt * Math.min(1, pace);
          st.x += ax * k;
          st.z += az * k;
        }
      }
      st.age += dt * pace;
      st.soak = soak > 0 ? Math.min(1, (st.soak || 0) + dt * Math.max(pace, 0) * Math.min(soak, 1) / STORM_GREEN.fill) : (st.soak || 0) * Math.exp(-dt * Math.abs(pace) / STORM_GREEN.keep);
      st.next -= dt * pace;
      if (st.next <= 0) {
        const pw = 0.4 + 0.6 * st.s, a = rnd() * 6.2832, q2 = Math.sqrt(rnd());
        const under = st.whole || st.r > STORM.near && hyp2(player.x - st.x, player.z - st.z) < st.r;
        let bx, bz;
        if (under && (st.whole || rnd() < 0.7)) {
          const d = st.whole && rnd() > 0.7 ? STORM.near + q2 * 700 : 15 + q2 * (STORM.near - 15);
          bx = player.x + Math.cos(a) * d;
          bz = player.z + Math.sin(a) * d;
        } else {
          const d = q2 * st.r * 0.9;
          bx = st.x + Math.cos(a) * d;
          bz = st.z + Math.sin(a) * d;
        }
        const lit = st.held ? 1 : 1 - smoothstep(300, 2500, hyp2(bx - player.x, bz - player.z));
        if ((st.held || st.s >= 0.12) && bx > 8 && bz > 8 && bx < mapSize - 8 && bz < mapSize - 8) this._strike(bx, bz, pw, 14 + 22 * pw, lit, null, this.cloudTop(bx, bz));
        st.next = st.held ? 2.4 - 2 * st.s + rnd() * 0.5 : 2.6 - 1.6 * st.s + rnd() * 1.2;
      }
      st.sheet = (st.sheet ?? rnd() * SHEET.every[0]) - dt * pace;
      if (st.sheet <= 0) {
        const a = rnd() * 6.2832, q2 = Math.sqrt(rnd()), under = st.whole || hyp2(player.x - st.x, player.z - st.z) < st.r;
        const d = under ? q2 * Math.min(st.whole ? SHEET.near : st.r, SHEET.near) : q2 * st.r * 0.9, cx = under ? player.x : st.x, cz = under ? player.z : st.z;
        let sx = cx + Math.cos(a) * d, sz = cz + Math.sin(a) * d;
        if (!st.whole) {
          const ox = sx - st.x, oz = sz - st.z, ol = hyp2(ox, oz), m = 0.9 * st.r;
          if (ol > m) {
            sx = st.x + ox * m / ol;
            sz = st.z + oz * m / ol;
          }
        }
        if ((st.held || st.s >= 0.12) && sx > 8 && sz > 8 && sx < mapSize - 8 && sz < mapSize - 8) this._sheet(sx, sz, 0.4 + 0.6 * st.s, 1 - smoothstep(600, 4e3, hyp2(sx - player.x, sz - player.z)));
        st.sheet = (SHEET.every[0] + (SHEET.every[1] - SHEET.every[0]) * (1 - st.s)) * (0.4 + 1.2 * rnd());
      }
      st.t += dt * pace;
      const wl = hyp2(ax, az), ux = wl > 0.3 ? ax / wl : 1, uz = wl > 0.3 ? az / wl : 0;
      const gust = 0.55 + 0.45 * Math.sin(st.t * 0.9) * Math.sin(st.t * 0.37 + 1);
      const gr = st.whole ? st.r : Math.max(st.r, 12) * 1.5, gs = (5 + (4 + 16 * st.s) * gust) * (st.held ? 1 : Math.min(1, st.left / 4));
      const gy = this._height(px, pz);
      if (st.held) this._set(0, st.x, st.z, gr, 1, ux, uz, gs, GUST, st.x, st.z, gy, 0.3);
      else {
        if (!st.p || st.p.t < 1e5) st.p = this._pulse(1e6, st.x, st.z, gr, 1, ux, uz, gs, GUST, gy, 0.3, void 0, void 0, 0, true, true);
        const a = st.p.args;
        a[0] = a[10] = st.x;
        a[1] = a[11] = st.z;
        a[2] = gr;
        a[4] = ux;
        a[5] = uz;
        a[6] = gs;
        a[8] = gy;
        st.p.t = 1e6;
      }
    }
    const o = this.storms;
    o.fill(0);
    const G = this.stormGreen;
    G[3] = 0;
    for (const st of L) {
      const gk = (st.soak || 0) * st.s * (st.whole ? 1 : smoothstep(STORM_GREEN.big[0], STORM_GREEN.big[1], st.r));
      if (gk > G[3]) {
        G[0] = st.whole ? player.x : st.x;
        G[1] = st.whole ? player.z : st.z;
        G[2] = st.r;
        G[3] = gk;
      }
    }
    for (let k = 0; k < L.length; k++) {
      const st = L[k], j = k * STORM_FLOATS;
      o[j] = st.x;
      o[j + 1] = st.z;
      o[j + 2] = st.r;
      o[j + 3] = st.s;
      o[j + 4] = st.held ? st.s : st.top;
      o[j + 5] = st.age;
      o[j + 6] = st.held ? 1 : clamp(st.left / st.T, 0, 1);
      o[j + 7] = st.held ? stormLife(st.s) : Math.max(0, st.left);
      o[j + 8] = st.held ? 1 : 0;
      o[j + 9] = st.whole ? 1 : 0;
      o[j + 10] = stormRain(st.r, st.s);
      o[j + 11] = 0;
    }
  }
  // The balls of water (game/waterball.js): the one in the hand hangs at the aim while the Gather is held and is let go
  // back into clouds when it is not (game/cloudpush.js turns it into clouds); those sent fly and burst where they come
  // down: a flood over a disc and a ring of force out of it.
  // (sel: the power chosen now. Another power chosen while the ball was held and the Gather then let go, the ball hangs
  // where it is for WATER_BALL.keep s, so that power can be cast on it: Ice freezes it, Fire boils it away, a Wind
  // blows it (game/waterball.js); then it is let go as before, and the Gather held again takes it back. Until build
  // 1016 it was let go the moment the Gather was, whatever was chosen: nothing could act on it.)
  _waterBalls(dt, i, c, ax, ay, az, mapSize, sel = GRAVITY) {
    const wb = this.wb, held = i === GRAVITY && c.down && !this._wbOut;
    if (!wb.hand || held) this._wbKeep = 0;
    else if (sel !== GRAVITY && this._wbKeep < WATER_BALL.keep) this._wbKeep += dt;
    else {
      wb.release();
      this._wbKeep = 0;
    }
    if (!wb.list.length) {
      wb.bursts.length = 0;
      return;
    }
    const ground = (x, z) => this._height(x, z) + (this.waterAt(x, z) || 0);
    wb.update(dt, wb.hand && held ? { x: ax, y: ay, z: az } : null, ground, mapSize, this);
    for (const u of wb.bursts) {
      const B = WATER_BURST, R = clamp(B.wide * u.r, B.r[0], B.r[1]);
      this._pulse(B.secs, u.x, u.z, R, 3, 0, 0, Math.min(B.most, B.rate + B.per * u.n), 0, u.y, 1);
      if (u.ice >= 0.5) {
        const Ri = R * 0.6;
        this._pulse(B.secs + 1, u.x, u.z, Ri, 5, 0, 0, 3 * Math.min(1, Math.sqrt(12 / Ri)), 1, u.y, iceTall(Ri));
      }
      this._pulse(R * 2.2 / RING_SPEED2 + 0.25, u.x, u.z, R * 2.2, 15, 0, 0, B.ring, R * 0.3, u.y, 0, void 0, void 0, RING_SPEED2).tag = "gravityRing";
      this._found("water ball");
    }
  }
  // The powers' own weather over a wide area, for the sky: slot 3 of this.storms and this.falls[3]. The Water's rain
  // (a brush of kind 7, held, tapped or easing off: its strength is the fall, m of water a second; its last, how much
  // of the power is used) or the snow of a wide freeze (a still brush of kind 5 wider than ICE_SNOW.from), whichever
  // falls faster. It rains the one way the storms do: its call loads the air over it (cloud gathers, darkens and
  // rains out: the Water's as much as the power is used, a freeze's snow cloud a third of that) and its fall comes
  // down besides; both through the sky map, as water where the ground is warm and as snow where it is cold.
  _skyFall(dt) {
    const b = this.b, o = this.storms, j = 3 * STORM_FLOATS;
    let k = -1, fall = 0, call = 0;
    for (let i = 0; i < 8; i++) {
      const q3 = i * 12, kind = b[q3 + 3], s = b[q3 + 6];
      if (s <= 0 || kind !== 7 && kind !== 5) continue;
      let f = 0, c = 0;
      if (kind === 7) {
        f = s;
        c = clamp(b[q3 + 11], 0, 1);
      } else if (b[q3 + 4] === 0 && b[q3 + 5] === 0) {
        const w = clamp(b[q3 + 7], 0, 1) * smoothstep(ICE_SNOW.from, ICE_SNOW.full, b[q3 + 2]);
        f = ICE_SNOW.fall * w * Math.sqrt(w);
        c = 0.3 * w;
      }
      if (f > fall) {
        k = i;
        fall = f;
        call = c;
      }
    }
    for (let n = 0; n < STORM_FLOATS; n++) o[j + n] = 0;
    this.falls[3] = 0;
    if (k < 0) {
      this._fallAge = 0;
      return;
    }
    const q2 = k * 12, r = b[q2 + 2], whole = r >= 1e5 - 1;
    this._fallAge += dt;
    o[j] = b[q2];
    o[j + 1] = b[q2 + 1];
    o[j + 2] = r;
    o[j + 3] = Math.max(call, 0.01);
    o[j + 4] = o[j + 3];
    o[j + 5] = this._fallAge;
    o[j + 6] = 1;
    o[j + 7] = 0;
    o[j + 8] = k === 0 && this.active >= 0 ? 1 : 0;
    o[j + 9] = whole ? 1 : 0;
    o[j + 10] = call;
    o[j + 11] = 1;
    this.falls[3] = fall;
  }
  // ---- mist: a puff of fog (vx, vz: its own drift, m/s); a new one past the eighth takes the place of the oldest
  // (steam: it rises by itself, STEAM, and the heat that makes it does not burn it off)
  // Explosive steam detonation when intense fire/lightning hits water or white-hot ground is drenched.
  steamDetonation(x, z, r, force = 0.8, depth = 0.5) {
    if (!(r > 0) || (this._steamCool || 0) > 0) return;
    this._steamCool = 0.22;
    const R = clamp(r * 1.65, 6, 36), y = this._height(x, z) + Math.max(0, depth);
    this._pulse(R / RING_SPEED2 + 0.28, x, z, R, 15, 0, 0, clamp(0.45 + 0.55 * force, 0.35, 1.15), R * 0.22, y, 0, void 0, void 0, RING_SPEED2);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.0944 + rnd() * 0.9, d = R * (0.18 + 0.24 * rnd());
      this._puff(x + Math.cos(a) * d, z + Math.sin(a) * d, clamp(r * 0.65, 4.5, 14), 0.78, 10, Math.cos(a) * 1.8, Math.sin(a) * 1.8, true);
    }
    if (this.map?.ice && this.map.inside(x, z) && this.map._bilinear(this.map.ice, x, z, 1, 0) > 0.04) {
      this.onIceShatter?.(x, y, z, r * 0.9, force);
    }
    this.shake = Math.max(this.shake, 0.22 * force);
    this._found("quench");
  }
  // Glowing hot thrown rocks/debris ignite dry ground where they land.
  igniteAt(x, z, heat = 0.8) {
    if (!sandboxV2 || !(heat > 0.3) || (this._igniteCool || 0) > 0) return;
    if ((this.waterAt(x, z) || 0) > 0.05) return;
    this._igniteCool = 0.25;
    if (this.pulses.some((q2) => q2.t <= 0)) {
      const y = this._height(x, z);
      const h = this._pulse(0.85, x, z, 2.8, 2, 0, 0, 1400 * clamp(heat, 0.4, 1.2), 1, y, 1);
      h.tag = "hotRock";
    }
  }
  // The Ice or the Water on fire or hot ground under the aim (see QUENCH): a puff of steam every STEAM.every s while there is any
  _quench(x, z, r, ch, dt) {
    const on = this.aimIs;
    if (!(on.fire > 0.05 || on.heat > QUENCH.hot)) return;
    this._next -= dt;
    if (this._next > 0) return;
    const a = rnd() * 6.2832, d = rnd() * STEAM.at * r, k = clamp(QUENCH.least + on.fire + (on.heat - QUENCH.hot) / 600, QUENCH.least, 1);
    this._puff(x + Math.cos(a) * d, z + Math.sin(a) * d, Math.max(4, r * 0.5), STEAM.thick * k * (0.5 + 0.5 * clamp(ch, 0, 1)), STEAM.life, 0, 0, true);
    if (sandboxV2 && on.heat > 500) this.steamDetonation(x, z, Math.max(5, r * 0.65), clamp((on.heat - 400) / 900, 0.4, 1), 0.3);
    this._next = STEAM.every;
    this._found("quench");
  }
  _puff(x, z, r, thick, life, vx, vz, steam = false) {
    this._fogs.push({ x, z, r, d: thick, vx, vz, life, T: life, rise: steam ? STEAM.rise0 : 0, steam });
    if (this._fogs.length > FOG.most) this._fogs.shift();
  }
  // ---- mist over a wide area: a bank of fog. The one a cast feeds: the bank already lying over much the same area
  // (the whole map's is always the same one), or a new one, which takes the place of the fainter of two.
  // (x, z, r: its middle and radius; whole: it lies over the whole map; life: how long it lasts once let go, s;
  // sent: it is sent one way, always a bank of its own)
  _bankAt(x, z, r, whole, life, sent = false) {
    let p = null;
    if (!sent) {
      for (const q2 of this._banks) if (whole ? q2.whole : !q2.whole && !q2.sent && hyp2(q2.x - x, q2.z - z) < 0.5 * Math.max(r, q2.r) && q2.r < 2 * r && r < 2 * q2.r) p = q2;
    }
    if (p) {
      p.d = this._shown(p);
      p.life = Math.max(p.life, life);
      p.T = p.life;
    } else {
      p = { x, z, r, over: -1, d: 0, want: 0, rate: BANK.grow, vx: 0, vz: 0, life, T: life, whole, sent, front: false, held: false, go: 0, lim: 0, next: 0 };
      for (let i = this._banks.length - 1; i >= 0; i--) if (this._banks[i].wait) {
        if (this._bank === this._banks[i]) this._bank = null;
        this._banks.splice(i, 1);
      }
      const live = this._banks.filter((q2) => !q2.wait && !q2.going);
      if (live.length >= BANK.most) {
        let v = live[0];
        for (const q2 of live) if ((q2.whole ? 1 : 0) < (v.whole ? 1 : 0) || (q2.whole ? 1 : 0) === (v.whole ? 1 : 0) && this._shown(q2) < this._shown(v)) v = q2;
        if (this._shown(v) > 0.03) {
          v.d = this._shown(v);
          v.T = 2.5;
          v.life = 1;
          v.want = 0;
          v.going = true;
          if (this._bank === v) this._bank = null;
        } else {
          this._banks.splice(this._banks.indexOf(v), 1);
          if (this._bank === v) this._bank = null;
        }
      }
      if (this._banks.filter((q2) => !q2.wait).length >= BANK.most) p.wait = true;
      this._banks.push(p);
      this.bankNo++;
      this.bankNew = p;
    }
    return p;
  }
  // how thick a bank (or a puff) shows: as thick as it is, fading over the last 40 % of its life
  _shown(p) {
    return clamp(p.d, 0, 1) * Math.min(1, p.life / (p.T * 0.4));
  }
  // How much of a bank a power's area covers 0..1: all of it when the power is as wide as the bank and over it, a
  // small share when the power is small (it cannot burn off, freeze out or blow away what it does not reach).
  _share(p, o, d) {
    const r = this.b[o + 2];
    return Math.min(1, (r / p.r) ** 2) * areaOf2(d, r + 0.5 * p.r);
  }
  // The banks: each rides the wind, is thinned by a gale, by heat and by ice by as much of it as they cover, runs at
  // the pace of the time over it, and lifts once its time is up. A power at work well inside a bank far wider than
  // itself acts on the fog where it is: heat, ice, a whirl's core, a gale's lane and the black hole make a clearing
  // (it opens fast, and closes slowly once the power stops); so do a crush and a slam (the fog is squeezed out from
  // under them); a lift makes one too and raises the fog it took as a puff, a cloud with a floor; a gather draws
  // the fog in: puffs gather at its middle. Then written out for the picture and the simulation.
  _mistWide(dt) {
    const b = this.b, hole = this.hole, C = this._clears;
    for (const c of C) c.on = false;
    for (const p of this._banks) {
      if (p.whole) {
        p.x = this._mid;
        p.z = this._mid;
      }
      const w = this.windAt(p.x, p.z, this._w) || this._w;
      let wx = w[0] || 0, wz = w[1] || 0, gx = 0, gz = 0, thin = 0;
      let scale = 1, rewind = 0;
      p.next -= dt;
      for (let k = 0; k < 8; k++) {
        const o = k * 12, kind = b[o + 3], s = b[o + 6];
        if (!kind || s <= 0) continue;
        const ox = p.x - b[o], oz = p.z - b[o + 1], d = hyp2(ox, oz), sh = this._share(p, o, d);
        const mode = b[o + 7], r = b[o + 2];
        const inside = 3 * r < p.r && d + r < p.r;
        let clear = 0, cr = r, puff = 0;
        if (kind === 1) {
          if (mode < 0.5) {
            wx += b[o + 4] * s * sh;
            wz += b[o + 5] * s * sh;
            clear = smoothstep(8, 25, s);
          } else {
            thin += 0.02 * s * sh;
            clear = smoothstep(4, 20, s);
            cr = 0.6 * r;
          }
        } else if (kind === 2) {
          if (b[o + 4] || b[o + 5]) {
            wx += b[o + 4] * 6 * sh;
            wz += b[o + 5] * 6 * sh;
          }
          if (s > 200) {
            thin += 1.5 * sh;
            clear = 1;
            cr = 1.2 * r;
          }
        } else if (kind === 4) {
          const up = b[o + 11];
          if (mode === 2) {
            if (d > 0.01) {
              gx -= ox / d * 6 * sh;
              gz -= oz / d * 6 * sh;
            }
            puff = 1;
          } else if (mode === 1) clear = Math.min(1, s / 3);
          else if (mode > 2.5) {
            if (up < 0) {
              thin += 0.1 * sh;
              clear = Math.min(1, -up) * Math.min(1, s / 1.5);
              puff = clear;
            } else if (up > 0) clear = Math.min(1, up) * Math.min(1, s / 3);
            gx += b[o + 4] * 0.3 * sh;
            gz += b[o + 5] * 0.3 * sh;
          }
        } else if (kind === 5) {
          thin += 0.6 * sh;
          clear = 1;
        } else if (kind === 16 && sh > 0) {
          const m = Math.round(mode);
          if (m === 1) scale = Math.max(scale, 1 + s * sh);
          else if (m === 2) rewind = Math.max(rewind, Math.min(1, s) * sh);
          else scale *= 1 - Math.min(s, 0.99) * sh;
        }
        if (clear > 0.05 && inside) this._clear2(k, b[o], b[o + 1], cr, clear, dt);
        if (puff > 0.05 && inside && p.next <= 0 && this._shown(p) > 0.1) {
          const a = rnd() * 6.2832, e = Math.sqrt(rnd()) * r * 0.7;
          this._puff(b[o] + Math.cos(a) * e, b[o + 1] + Math.sin(a) * e, Math.max(4, r * 0.5), 0.3 + 0.6 * this._shown(p), 6, 0, 0);
          p.next = 0.5;
        }
      }
      if (hole.on) {
        const d = hyp2(hole.x - p.x, hole.z - p.z);
        thin += 0.5 * Math.min(1, (hole.reach / p.r) ** 2) * areaOf2(d, hole.reach + 0.5 * p.r);
        if (3 * hole.reach < p.r && d + hole.reach < p.r) this._clear2(8, hole.x, hole.z, 0.8 * hole.reach, hole.pull, dt);
      }
      const u = hyp2(wx, wz);
      if (u > 8) thin += (u - 8) * 0.02;
      const slow = Math.min(1, scale), fast = Math.max(1, scale), pace = slow * fast, sdt = dt * slow;
      if (!p.whole) {
        p.x += (0.8 * wx * (p.held ? 0 : 1) + p.vx + gx) * sdt;
        p.z += (0.8 * wz * (p.held ? 0 : 1) + p.vz + gz) * sdt;
        if (p.held) p.go += hyp2(p.vx, p.vz) * sdt;
      }
      if (p.want > 0) {
        p.d = Math.max(p.d, Math.min(p.want, p.d + Math.max(p.rate, p.d < BANK.first ? BANK.quick : 0) * dt));
        if (!p.held && p.d >= p.want) p.want = 0;
      }
      p.d -= dt * (thin * pace + (fast > 1 ? 0.05 * fast : 0) + 0.6 * rewind);
      if (p.going) {
        p.life -= dt;
        p.held = false;
      } else if (p.held) {
        p.life = p.T;
        p.held = false;
      } else p.life -= dt * pace;
      if (p.wait) p.d = 0;
    }
    let any = false;
    for (const p of this._banks) if (!(p.life > 0 && (p.d > 5e-3 || p.want > 0))) any = true;
    if (any) {
      this._banks = this._banks.filter((p) => p.wait && p.life > 0 || p.life > 0 && (p.d > 5e-3 || p.want > 0));
      if (!this._banks.includes(this._bank)) this._bank = null;
    }
    {
      let n = 0;
      for (const p of this._banks) if (!p.wait) n++;
      for (const p of this._banks) if (p.wait && n < BANK.most) {
        p.wait = false;
        n++;
      }
    }
    for (const c of C) {
      if (!c.on) {
        c.k -= BANK.shut * dt;
        if (c.k <= 0) {
          c.k = 0;
          c.by = -1;
        }
      }
    }
    const B = this.banks, I = this.bankIn, O = this.clears;
    B.fill(0);
    I.fill(0);
    O.fill(0);
    const slot = this._slot;
    slot.fill(null);
    for (let j = 0, k = 0; j < this._banks.length && k < BANK.most; j++) {
      const p = this._banks[j];
      if (p.wait) continue;
      slot[k] = p;
      const o = k * 4, rim = p.whole ? p.r / 2 : Math.min(BANK.rim * p.r, p.sent ? BANK.rimSent : BANK.rimMost);
      B[o] = p.x;
      B[o + 1] = p.z;
      B[o + 2] = p.r;
      B[o + 3] = Math.max(1e-3, this._shown(p));
      I[k] = p.r * Math.sqrt(Math.max(0, 1 - 2 * rim / p.r));
      k++;
    }
    if (this._banks.length) for (let k = 0; k < C.length; k++) {
      const c = C[k], o = k * 4;
      if (c.k > 0) {
        O[o] = c.x;
        O[o + 1] = c.z;
        O[o + 2] = c.r;
        O[o + 3] = c.k;
      }
    }
    const W = this.wide;
    W.fill(0);
    for (let k = 0; k < BANK.most; k++) {
      const o = k * 4;
      if (!(B[o + 3] > 0)) continue;
      const p = slot[k], felt = p && !p.whole ? BANK.felt + (BANK.feltNear - BANK.felt) * (1 - smoothstep(LIMIT, 1200, B[o + 2])) : BANK.felt;
      W[o] = B[o];
      W[o + 1] = B[o + 1];
      W[o + 2] = B[o + 2];
      W[o + 3] = felt * B[o + 3] * B[o + 3];
    }
    for (let k = 0; k < BANK.clears; k++) {
      const o = k * 4, q2 = (BANK.most + k) * 4;
      if (!(O[o + 3] > 0)) continue;
      let t = 0;
      for (let j = 0; j < BANK.most; j++) if (W[j * 4 + 3] > 0) t += W[j * 4 + 3] * areaOf2(hyp2(O[o] - W[j * 4], O[o + 1] - W[j * 4 + 1]), W[j * 4 + 2]);
      W[q2] = O[o];
      W[q2 + 1] = O[o + 1];
      W[q2 + 2] = O[o + 2];
      W[q2 + 3] = -O[o + 3] * Math.min(1, t);
    }
  }
  // The banks and clearings as the picture wants them (the frame's `mist`, 28 numbers; see wgsl/common.js), for an
  // eye at (ex, ey, ez); heightAt(x, z): the ground's height. Returns whether there is any bank.
  // (The fog is a blanket on the ground. Seen from inside a bank, it is as deep over the eye as the eye stands under
  // its top; seen from outside, a bank lies on its own ground: the eye's height is taken over the ground at the
  // bank's nearest point, so a bank down in a valley, seen from the cliff over it, is not a column up to the eye.)
  wideFog(m, ex, ey, ez, heightAt, dt = 1 / 30) {
    const B = this.banks, I = this.bankIn, O = this.clears;
    let any = false;
    for (let k = 0; k < BANK.most; k++) {
      const o = k * 4, t = B[o + 3], r = B[o + 2], q2 = r > 0 ? I[k] / r : 0;
      m[o] = B[o];
      m[o + 1] = B[o + 1];
      m[o + 2] = r;
      m[o + 3] = t > 0 ? (BANK.dense + BANK.denser * (1 - smoothstep(50, 250, r))) * t * t : 0;
      m[8 + k * 2] = 1 / Math.max(1 - q2 * q2, 1e-3);
      m[9 + k * 2] = I[k];
      m[20 + k] = 0;
      m[22 + k] = 0;
      m[25 + k] = -1e6;
      const p = this._slot[k];
      if (!(t > 0) || !p) continue;
      any = true;
      const deep = clamp(0.2 * r, BANK.deep[0], BANK.deep[1]), dx = ex - B[o], dz = ez - B[o + 1], d = hyp2(dx, dz), f = d > r ? r / d : 1;
      const now = Math.max(ey - heightAt(B[o] + dx * f, B[o + 1] + dz * f), 0);
      p.over = p.over < 0 ? now : p.over + (now - p.over) * Math.min(1, dt * 2.5);
      const over = p.over;
      m[20 + k] = Math.max(0, 1 - deep / Math.max(over, 0.01));
      m[22 + k] = Math.max(deep - over, 0);
      m[25 + k] = ey - over + deep;
    }
    for (let k = 0; k < BANK.clears; k++) {
      const o = k * 4, q2 = 12 + o, kk = O[o + 3];
      let take = 0;
      if (kk > 0) for (let j = 0; j < BANK.most; j++) {
        const d2 = ((O[o] - m[j * 4]) ** 2 + (O[o + 1] - m[j * 4 + 1]) ** 2) / Math.max(m[j * 4 + 2] ** 2, 1);
        take += m[j * 4 + 3] * clamp(m[8 + j * 2] * (1 - d2), 0, 1);
      }
      m[q2] = O[o];
      m[q2 + 1] = O[o + 1];
      m[q2 + 2] = O[o + 2];
      m[q2 + 3] = kk * take;
    }
    m[24] = this.clock.look;
    return any;
  }
  // A clearing in a bank, made by brush `by` (8: the black hole) at (x, z), r wide, as far open as `much` allows:
  // the one that brush already has, or a free one.
  _clear2(by, x, z, r, much, dt) {
    let c = null;
    for (const q2 of this._clears) if (q2.by === by) c = q2;
    if (!c) {
      for (const q2 of this._clears) if (!c && q2.by < 0) c = q2;
    }
    if (!c) return;
    if (!c.on) c.k = Math.min(much, c.k + BANK.open * dt);
    c.by = by;
    c.x = x;
    c.z = z;
    c.r = r;
    c.on = true;
  }
  // Each puff is carried by the wind and worked on by every power near it, then written out for the picture.
  _mist(dt) {
    const b = this.b, hole = this.hole;
    this._mistWide(dt);
    for (const p of this._fogs) {
      const t = this.timeAt(p.x, p.z), slow = Math.min(1, t.scale), fast = Math.max(1, t.scale), pace = slow * fast;
      const w = this.windAt(p.x, p.z, this._w) || this._w;
      let wx = w[0] || 0, wz = w[1] || 0;
      let gx = 0, gz = 0;
      let thin = 0, spread = 0, lift = 0, press = 0;
      for (let k = 0; k < 8; k++) {
        const o = k * 12, kind = b[o + 3], s = b[o + 6];
        if (!kind || s <= 0) continue;
        const ox = p.x - b[o], oz = p.z - b[o + 1], d = hyp2(ox, oz);
        const at = areaOf2(d, b[o + 2]);
        const over = areaOf2(d, b[o + 2] + 0.5 * p.r);
        if (over <= 0 && !(kind === 4 && b[o + 7] === 2)) continue;
        if (kind === 1) {
          if (b[o + 7] < 0.5) {
            wx += b[o + 4] * s * at;
            wz += b[o + 5] * s * at;
          } else if (at > 0) {
            const nx = ox / Math.max(d, 0.3), nz = oz / Math.max(d, 0.3), q2 = d / Math.max(b[o + 2] * 0.33, 0.5);
            const v = s * q2 / (0.5 + 0.5 * q2 * q2) * at;
            wx += (-nz - 0.15 * nx) * v;
            wz += (nx - 0.15 * nz) * v;
            const core = 1 - smoothstep(0.1, 0.6, d / Math.max(b[o + 2], 0.01));
            lift += 0.25 * s * core * at;
            thin += 0.02 * s * core * over;
          }
        } else if (kind === 2) {
          if (b[o + 4] || b[o + 5]) {
            wx += b[o + 4] * 6 * at;
            wz += b[o + 5] * 6 * at;
          }
          if (s > 200 && !p.steam) thin += 1.5 * over;
        } else if (kind === 4) {
          const mode = b[o + 7], up = b[o + 11];
          if (mode === 2) {
            const g = areaOf2(d, gatherReach(b[o + 2], up) + 0.5 * p.r) * (6 + 9 * clamp(up, 0, 1));
            if (d > 0.01) {
              gx -= ox / d * g;
              gz -= oz / d * g;
            }
          } else if (mode === 1) press += 6 * s * over;
          else if (mode > 2.5) {
            if (up < 0) {
              lift += 4 * s * Math.min(1, -up) * over;
              thin += 0.1 * over;
            } else if (up > 0) press += 6 * s * Math.min(1, up) * over;
            gx += b[o + 4] * 0.3 * over;
            gz += b[o + 5] * 0.3 * over;
          }
        } else if (kind === 5) thin += (p.steam ? 0.15 : 0.6) * over;
      }
      if (hole.on) {
        const ox = hole.x - p.x, oz = hole.z - p.z, d = hyp2(ox, oz);
        if (d < hole.reach * 1.5 && d > 0.01) {
          const v = Math.min(15, d / Math.max(dt, 1e-3));
          gx += ox / d * v;
          gz += oz / d * v;
        }
        if (d < 10) thin += 0.5;
      }
      const u = hyp2(wx, wz);
      if (u > 8) {
        thin += (u - 8) * 0.02;
        spread += (u - 8) * 0.25;
      }
      if (p.rise < 1 && this.map) {
        const e = Math.max(3, p.r * 0.4), map = this.map;
        const sx = (map.solidAt(p.x + e, p.z) - map.solidAt(p.x - e, p.z)) / (2 * e);
        const sz = (map.solidAt(p.x, p.z + e) - map.solidAt(p.x, p.z - e)) / (2 * e);
        if (Number.isFinite(sx) && Number.isFinite(sz)) {
          gx -= clamp(sx * 8, -3, 3);
          gz -= clamp(sz * 8, -3, 3);
          const sl = hyp2(sx, sz), upw = wx * sx + wz * sz;
          if (upw > 0 && sl > 1e-4) {
            const k = clamp(upw / 3, 0, 0.8) * (1 - smoothstep(8, 16, u)), up = upw / sl;
            wx -= sx / sl * up * k;
            wz -= sz / sl * up * k;
          }
        }
      }
      const sdt = dt * slow;
      p.x += (0.8 * wx + p.vx + gx) * sdt;
      p.z += (0.8 * wz + p.vz + gz) * sdt;
      if (AIR_MOTION && p.T - p.life > 1.5 && (p.vx || p.vz)) {
        const drag = 1 / (1 + sdt * (0.8 + 0.05 * Math.min(u, 20)));
        p.vx *= drag;
        p.vz *= drag;
      }
      const grow = (0.4 * Math.max(0, p.d) + spread) * dt * pace, r1 = Math.min(FOG.widest, p.r + grow);
      if (r1 > p.r) {
        p.d *= (p.r / r1) ** 2;
        p.r = r1;
      }
      p.d -= dt * (thin * pace + (fast > 1 ? 0.05 * fast : 0) + 0.6 * t.rewind);
      if (p.steam) lift += STEAM.rise;
      if (lift > 0) p.rise += lift * sdt;
      else p.rise = Math.max(0, p.rise - sdt);
      if (press > 0) p.rise = Math.max(0, p.rise - press * sdt);
      p.life -= dt * pace;
      for (let k = 0; k < 2; k++) {
        if (p.px === void 0 || !this.portalOpen(k)) break;
        if (this.portalCross(k, this.portalSide(k, p.px, p.pz), this.portalSide(k, p.x, p.z), p.x, void 0, p.z)) {
          const c = this.portalCarry(k, p.x, 0, p.z, p.vx, p.vz);
          p.x = c.x;
          p.z = c.z;
          p.vx = c.vx;
          p.vz = c.vz;
          break;
        }
      }
      p.px = p.x;
      p.pz = p.z;
    }
    this.fogs.fill(0);
    this.fogRise.fill(0);
    this.fogSteam.fill(0);
    const fogs = this._fogs;
    let live = 0;
    for (let i = 0; i < fogs.length; i++) {
      const p = fogs[i];
      if (!(p.d > 5e-3 && p.life > 0)) continue;
      const k = live++, o = k * 4;
      fogs[k] = p;
      this.fogs[o] = p.x;
      this.fogs[o + 1] = p.z;
      this.fogs[o + 2] = p.r;
      this.fogs[o + 3] = Math.max(1e-3, clamp(p.d, 0, 1) * Math.min(1, p.life / (p.T * 0.4)));
      this.fogRise[k] = p.rise;
      this.fogSteam[k] = p.steam ? 1 : 0;
    }
    fogs.length = live;
  }
  // ---- space: an end of a portal pair placed at (x, z) as near as can be on a whole number of map cells from
  // `from` (so that what goes through lands cell for cell), and kept a little inside the map
  _exit(e, from, x, z, size) {
    const cell = this._cell(), lo = PORTAL.edge, hi = (size || (this.map ? this.map.size : 1e9)) - PORTAL.edge;
    const snap = (a, want) => {
      let n = Math.round((clamp(want, lo, hi) - a) / cell);
      while (n > 0 && a + n * cell > hi) n--;
      while (n < 0 && a + n * cell < lo) n++;
      return n;
    };
    e.di = snap(from.x, x);
    e.dj = snap(from.z, z);
    e.x = from.x + e.di * cell;
    e.z = from.z + e.dj * cell;
  }
  // The bends (see BEND): each held one follows the hand (set in update); once let go each lasts while the player is
  // in it (at most its life, at the pace time runs at its middle), and is gone at once when they come out of it;
  // coming out at the far end ends it even while held.
  // (one that is gone springs back over BEND.spring s: drawn fading, carrying nothing)
  _bends(dt, player) {
    const B = this.bends, last = B[B.length - 1];
    for (const b of B) {
      if (b.life <= 0) {
        b.spring = Math.max(0, (b.spring ?? BEND.spring) - dt);
        b.on = (b.g || 0) * b.spring / BEND.spring;
        continue;
      }
      b.held = b === last && this._hold === "bend";
      if (!b.held) b.life -= dt * this.timeAt((b.ax + b.bx) / 2, (b.az + b.bz) / 2).scale;
      if (player) {
        this._bendFollow(b, player.x, player.z);
        const where = this.bendWhere(b, player.x, player.z);
        if (where > 0) {
          b.life = 0;
          b.spring = 0;
          if (b.held) this._hold = "bendDone";
        } else if (!b.held && where < 0) b.life = 0;
      }
      b.g = Math.min(1, (b.g || 0) + dt / BEND.grow);
      b.on = b.life > 0 ? b.g : b.spring === 0 ? 0 : b.g;
      if (b.life <= 0 && b.spring === void 0) b.spring = BEND.spring;
    }
    for (let k = B.length - 1; k >= 0; k--) if (B[k].life <= 0 && !(B[k].spring > 0)) B.splice(k, 1);
  }
  // The lane's start follows the player along it: kept the knee's length behind them (or a third of what is left of
  // the lane, nearer its end), never moved back. So the player is always at the start of what is still bent: the
  // land behind them is drawn as it is, the bend holds only what lies ahead, and at the far end nothing is left.
  _bendFollow(b, x, z) {
    const ex = b.bx - b.ax, ez = b.bz - b.az, L = hyp2(ex, ez);
    if (L < 1) return;
    const ux = ex / L, uz = ez / L, rx = x - b.ax, rz = z - b.az, t = rx * ux + rz * uz;
    if (t <= 0 || t >= L || Math.abs(rx * uz - rz * ux) >= b.w) return;
    const t0 = t - Math.min(BENDW.knee, (L - t) / 3);
    if (t0 > 0) {
      b.ax += ux * t0;
      b.az += uz * t0;
    }
  }
  // Where (x, z) is in a bend: 0 in it, 1 come out at its far end, -1 out of it any other way (behind where it was
  // cast, or beside it).
  bendWhere(b, x, z) {
    const ex = b.bx - b.ax, ez = b.bz - b.az, L = hyp2(ex, ez);
    if (L < 1) return -1;
    const ux = ex / L, uz = ez / L, rx = x - b.ax, rz = z - b.az, t = rx * ux + rz * uz, s = Math.abs(rx * uz - rz * ux);
    if (s >= b.w) return -1;
    return t >= L ? 1 : t > -BEND.back ? 0 : -1;
  }
  // What the bends do to a move at (x, z): every metre of it along u (ux, uz) covers m metres (1: none; the strongest
  // bend there): one over the length a metre there is drawn (game/bendwarp.js), so that a step drawn as a metre is a
  // metre in the picture. One object, rewritten each call.
  bendAt(x, z) {
    const o = this._bendOut;
    o.m = 1;
    o.ux = 1;
    o.uz = 0;
    let best = 0;
    for (const b of this.bends) {
      if (b.life <= 0) continue;
      const p = bendParams(b, BEND_P);
      if (!p) continue;
      const dl = bendAtPoint(p, x, z, BEND_R)[1];
      const m = 1 / Math.max(dl, 1 / BEND.foldMost), how = Math.abs(Math.log(m));
      if (how > best) {
        best = how;
        o.m = m;
        o.ux = p[2];
        o.uz = p[3];
      }
    }
    return o;
  }
  // A move (mx, mz) made at (x, z), as the bends there carry it: written into out[0], out[1] (no more than BEND.step m
  // more than the move itself).
  bendMove(x, z, mx, mz, out) {
    const b = this.bendAt(x, z);
    out[0] = mx;
    out[1] = mz;
    if (b.m === 1) return out;
    const a = mx * b.ux + mz * b.uz, add = clamp(a * (b.m - 1), -BEND.step, BEND.step);
    out[0] += add * b.ux;
    out[1] += add * b.uz;
    return out;
  }
  // The portals open, last their time once let go (at the pace time runs at the way in), close over their last
  // moments, and are written out.
  _portals(dt) {
    const E = this._ends, P = this.portals;
    if (!this._hold && E.length) {
      this._plife -= dt * this.timeAt(E[0].x, E[0].z).scale;
      if (this._plife <= 0) E.length = 0;
    }
    if (!E.length) {
      P.fill(0);
      this.portalCells[0] = this.portalCells[1] = 0;
      return;
    }
    for (const e of E) e.open = Math.min(1, e.open + dt / PORTAL.open);
    const a = E[0], linked = E.length === 2, b = linked ? E[1] : a;
    const r = linked ? Math.min(this._pr, 0.45 * hyp2(b.x - a.x, b.z - a.z)) : this._pr;
    P[0] = a.x;
    P[1] = a.z;
    P[2] = r;
    P[3] = Math.min(a.open, b.open) * clamp(this._plife / PORTAL.close, 0, 1);
    P[4] = b.x;
    P[5] = b.z;
    P[6] = this._plife;
    P[7] = linked ? 1 : 0;
    P[8] = a.yaw;
    P[9] = b.yaw;
    P[10] = this._height(a.x, a.z);
    P[11] = this._height(b.x, b.z);
    this.portalCells[0] = linked ? b.di : 0;
    this.portalCells[1] = linked ? b.dj : 0;
  }
  // The tornado leaves the hand at (x, z), r wide, turning at s m/s: a thing that lasts by itself and walks the way
  // (dx, dz) by how far the thumb is slid (mag; 0: it stands, and wanders with the wind). See TORNADO.
  // (one walks at a time: the simulation turns two whirls of the wind's at most, the one held and one let go)
  _tornado(x, z, r, y, s, dx, dz, mag, heldMs = 0) {
    const old = this._tagged("tornado");
    if (old) old.t = 0;
    const seconds = TORNADO.life + whirlBonus(heldMs);
    const p = this._pulse(seconds, x, z, r, 1, 0, 0, s, 1, y, 0.7, void 0, void 0, 0, true, false, true);
    const v = mag > 0 ? TORNADO.walk[0] + (TORNADO.walk[1] - TORNADO.walk[0]) * mag : 0;
    p.tag = "tornado";
    p.tail = TORNADO.tail;
    p.vx = dx * v;
    p.vz = dz * v;
    return p;
  }
  // The Overgrowth leaves the hand at (x, z), w its half-width, as strong as the hold that built it (ch): a thing that lasts by
  // itself and runs the way (dx, dz) by how far the thumb is slid (mag). See OVERGROW. One runs at a time.
  _overgrow(x, z, w, y, dx, dz, mag, ch) {
    const old = this._tagged("overgrow");
    if (old) old.t = 0;
    const p = this._pulse(OVERGROW.life, x, z, w, 9, dx, dz, 0.55 + 0.45 * ch, 3, y, 1, void 0, void 0, 0, true, false, true);
    const v = OVERGROW.speed[0] + (OVERGROW.speed[1] - OVERGROW.speed[0]) * mag;
    p.tag = "overgrow";
    p.tail = OVERGROW.tail;
    p.vx = dx * v;
    p.vz = dz * v;
    return p;
  }
  // (the front is a stroke from where it was to where it is, OVERGROW.trail times its width long: its back follows it)
  _overgrowStep() {
    const p = this._tagged("overgrow");
    if (!p) return;
    const a = p.args, ex = a[0] - a[10], ez = a[1] - a[11], l = hyp2(ex, ez), most = a[2] * OVERGROW.trail;
    if (l > most) {
      a[10] = a[0] - ex / l * most;
      a[11] = a[1] - ez / l * most;
    }
  }
  // The throw: a gather at (x, z), r wide, pulling at s with a might of mt (its last number: it goes on bearing up
  // what hangs in it), now flying the way (dx, dz), and the wind that carries what it holds along with it (see
  // THROW). One flies at a time.
  _throw(x, z, r, y, s, mt, dx, dz, mag) {
    for (const q2 of this.pulses) if (q2.t > 0 && (q2.tag === "throw" || q2.tag === "throwWind")) q2.t = 0;
    const v = THROW.speed[0] + (THROW.speed[1] - THROW.speed[0]) * mag;
    const seconds = THROW.life + (surge ? 0.8 * clamp((mt - 0.8) / 0.2, 0, 1) : 0);
    const p = this._pulse(seconds, x, z, r, 4, 0, 0, s, 2, y, mt, void 0, void 0, 0, true, false, true);
    p.tag = "throw";
    p.detached = false;
    p.vx = dx * v;
    p.vz = dz * v;
    this.massFlight?.launch(this, p);
    const w = this._pulse(seconds, x, z, r * THROW.wide, 1, dx, dz, v * THROW.wind, 0, y, 0.5, void 0, void 0, 0, true, false, true);
    w.tag = "throwWind";
    w.vx = p.vx;
    w.vz = p.vz;
    return p;
  }
  // A new fireball in the hand (see FIREBALL), as big as the area chosen (R) makes it. With `most` already about, the
  // oldest in the air bursts where it is to make room; none if all are in hands.
  _newBall(player, R) {
    if (this.balls.length >= FIREBALL.most) {
      const old = this.balls.find((q2) => !q2.inHand);
      if (!old) return null;
      this._burst(old, false);
    }
    const bl = { x: player.x, y: player.y + FIREBALL.hand, z: player.z, vx: 0, vy: 0, vz: 0, r: 1, burstR: 3, power: 0.45, area: R, age: 0, inHand: true, caught: 0, p: null, no: ++this._ballNo };
    this.balls.push(bl);
    return bl;
  }
  // ... it keeps to the hand, a step ahead of the player the way they aim, and is as big as its power makes it
  _inHand(bl, player, dx, dz) {
    bl.x = player.x + dx * 0.9;
    bl.z = player.z + dz * 0.9;
    bl.y = player.y + FIREBALL.hand;
    bl.burstR = clamp(bl.area * 0.45, FIREBALL.burst[0], FIREBALL.burst[1]) * (0.6 + 0.4 * bl.power);
    bl.r = clamp(bl.burstR * 0.23, FIREBALL.size[0], FIREBALL.size[1]);
  }
  // ... and is thrown: in an arc that comes down at (tx, ty, tz), or, slid, the way (dx, dz) as far as it was slid
  _loose(bl, tx, tz, ty, hasDir, dx, dz, mag) {
    bl.inHand = false;
    if (hasDir) {
      const d = FIREBALL.range[0] + (FIREBALL.range[1] - FIREBALL.range[0]) * mag;
      tx = bl.x + dx * d;
      tz = bl.z + dz * d;
    }
    if (hasDir || !this._sky) ty = this._height(tx, tz) + (this.waterAt(tx, tz) || 0);
    const T = FIREBALL.flight[0] + hyp2(tx - bl.x, tz - bl.z) / FIREBALL.flight[1];
    bl.vx = (tx - bl.x) / T;
    bl.vz = (tz - bl.z) / T;
    bl.vy = (ty - bl.y) / T + 4.9 * T;
  }
  // URL previews release one ordinary cast. The pulse fades on its own,
  // and picking a new power, casting or changing maps works as usual.
  previewFlow(kind, x, z, y, launch = false, radius = 15) {
    const wh = kind === WIND;
    if (!wh && kind !== GRAVITY) return;
    if (wh && launch) {
      const p2 = this._pulse(2, x, z, 4, 1, 0, 0, 23, 1, y, 1, x, z, 0, true, false, true);
      p2.tag = "previewWhirl";
      return;
    }
    const show = !wh && this.particleBall?.enabled;
    const p = this._pulse(show ? 5 : 12, x, z, radius, wh ? 1 : 4, 0, 0, wh ? 38 : 32, wh ? 1 : 2, y, 1, x, z, 0, true, false, true);
    if (show) p.tag = launch ? "previewThrow" : "previewDrift";
    else p.tail = 2;
  }
  // The fireballs fly (see FIREBALL), each at the pace time runs where it is.
  _balls(dt) {
    if (this._steamCool > 0) this._steamCool = Math.max(0, this._steamCool - dt);
    if (this._igniteCool > 0) this._igniteCool = Math.max(0, this._igniteCool - dt);
    if (this._wetArcCool > 0) this._wetArcCool = Math.max(0, this._wetArcCool - dt);
    const L = this.balls, b = this.b;
    let tornadoHasFire = false;
    const torn = this._tagged("tornado");
    for (const p of this.pulses) {
      if (p.t <= 0 || p.tag !== "burst" || !p.ride) continue;
      const w = p.ride, on = w.args === b ? b[3] === 1 && b[7] >= 0.5 && b[6] > 0 : w.t > 0 && w.args[3] === 1;
      if (!on) {
        const t = w.args === b ? torn : null;
        if (t && hyp2(t.args[0] - p.args[0], t.args[1] - p.args[1]) < t.args[2]) p.ride = t;
        else {
          p.ride = null;
          p.t = Math.min(p.t, 1);
          continue;
        }
      }
      if (p.ride === torn) tornadoHasFire = true;
      const k = p.slot * 12, j = p.ride.args === b ? 0 : p.ride.slot * 12;
      p.args[0] = p.args[10] = b[k] = b[k + 8] = b[j];
      p.args[1] = p.args[11] = b[k + 1] = b[k + 9] = b[j + 1];
    }
    if (sandboxV2 && torn && !tornadoHasFire && torn.args[2] < 100 && (this.watch.fire > 0.25 || this.watch.heat > 400)) {
      if (this.pulses.some((q2) => q2.t <= 0)) {
        const tx = torn.args[0], tz = torn.args[1], ty = this._height(tx, tz);
        const h = this._pulse(FIREBALL.whirl, tx, tz, Math.max(4, torn.args[2] * 0.55), 2, 0, 0, FIREBALL.heat * 0.85, 1, ty, 1);
        h.tag = "burst";
        h.ride = torn;
      }
    }
    if (!L.length) return;
    const hole = this.hole, g = this._bg || (this._bg = [0, 0]);
    for (const p of this.pulses) if (p.t > 0 && p.tag === "out") this._snuff(p.args[0], p.args[1], p.args[2]);
    for (let n = L.length - 1; n >= 0; n--) {
      const bl = L[n];
      if (!bl.p || bl.p.t <= 0 || bl.p.tag !== "fireball") {
        bl.p = this._pulse(1e6, bl.x, bl.z, bl.r, 2, 0, 0, 1, 2, bl.y, 0, void 0, void 0, 0, true);
        bl.p.tag = "fireball";
      }
      if (!bl.inHand) {
        const d = dt * this.timeAt(bl.x, bl.z).scale;
        bl.age += d;
        let held = false;
        for (let k = 0; k < 8 && !held; k++) {
          const o = k * 12;
          if (b[o + 3] !== 4 || b[o + 7] !== 2 || b[o + 6] <= 0) continue;
          const R = Math.max(b[o + 2], 1), ox = b[o] - bl.x, oz = b[o + 1] - bl.z;
          if (hyp2(ox, oz) > R * 0.5) continue;
          held = true;
          const e = Math.min(1, d * 8), top = this._height(b[o], b[o + 1]) + clamp(R * 0.5, 3, 16) * 0.6;
          bl.x += ox * e;
          bl.z += oz * e;
          bl.y += (top - bl.y) * Math.min(1, d * 3);
          bl.vx = bl.vy = bl.vz = 0;
          bl.caught += d;
        }
        if (!held) {
          bl.caught = 0;
          if (this._ballAir(bl, d)) {
            this._puff(bl.x, bl.z, Math.max(4, bl.r * 3), 0.5, 6, 0, 0);
            this._endBall(bl);
            continue;
          }
          this.pullAt(bl.x, bl.z, g);
          bl.vx += g[0] * d;
          bl.vz += g[1] * d;
          bl.vy -= 9.8 * this.weightAt(bl.x, bl.z) * d;
          const bx0 = bl.x, bz0 = bl.z;
          this.bendMove(bl.x, bl.z, bl.vx * d, bl.vz * d, BMV);
          bl.x += BMV[0];
          bl.y += bl.vy * d;
          bl.z += BMV[1];
          if (this.portals[7] > 0 && (bl.warps || 0) < 2) {
            for (let pk = 0; pk < 2; pk++) {
              const s0 = this.portalSide(pk, bx0, bz0), s1 = this.portalSide(pk, bl.x, bl.z);
              if (!this.portalCross(pk, s0, s1, bl.x, bl.y, bl.z)) continue;
              const tr = this.portalCarry(pk, bl.x, bl.y, bl.z, bl.vx, bl.vz);
              bl.x = tr.x;
              bl.y = tr.y;
              bl.z = tr.z;
              bl.vx = tr.vx;
              bl.vz = tr.vz;
              bl.px = void 0;
              bl.warps = (bl.warps || 0) + 1;
              break;
            }
          }
        }
        if (hole.on && hyp2(bl.x - hole.x, bl.z - hole.z) < hole.eventR + bl.r + 2 && Math.abs(bl.y - hole.y) < hole.eventR + bl.r + 4) {
          this._endBall(bl);
          continue;
        }
        let wh = null;
        for (const p of this.pulses) if (p.t > 0 && p.args[3] === 1 && p.args[7] >= 0.5 && p.args[6] > 0 && hyp2(p.args[0] - bl.x, p.args[1] - bl.z) < p.args[2] * 0.45) wh = p;
        if (!wh && b[3] === 1 && b[7] >= 0.5 && b[6] > 0 && hyp2(b[0] - bl.x, b[1] - bl.z) < b[2] * 0.45) wh = { args: b, vx: 0, vz: 0 };
        if (wh) {
          bl.x = wh.args[0];
          bl.z = wh.args[1];
          this._burst(bl, false, wh);
          continue;
        }
        const water = this.waterAt(bl.x, bl.z) || 0;
        if (bl.y - bl.r * 0.4 <= this._height(bl.x, bl.z) + water || bl.age > FIREBALL.life || bl.caught > FIREBALL.carry) {
          this._burst(bl, water > 0.05);
          continue;
        }
      }
      const a = bl.p.args, up = bl.y - this._height(bl.x, bl.z);
      const fresh = bl.px === void 0 || hyp2(bl.x - bl.px, bl.z - bl.pz) > FOLLOW.longest;
      a[0] = bl.x;
      a[1] = bl.z;
      a[2] = bl.r;
      a[8] = bl.y;
      a[9] = 0;
      a[10] = fresh ? bl.x : bl.px;
      a[11] = fresh ? bl.z : bl.pz;
      bl.px = bl.x;
      bl.pz = bl.z;
      a[6] = 1 + (bl.inHand ? 0 : FIREBALL.heat * 0.25 * clamp(1 - up / (3 * bl.r), 0, 1));
      bl.p.t = bl.p.T;
    }
  }
  // What the other powers' weather does to a fireball in the air over d s (see FIREBALL): true when it has gone out
  _ballAir(bl, d) {
    const b = this.b, up = bl.y - this._height(bl.x, bl.z);
    let wet = 0;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, kind = b[o + 3], s = b[o + 6];
      if (s <= 0 || kind !== 1 && kind !== 3 && kind !== 7) continue;
      const R = Math.max(b[o + 2], 1), f = 1 - smoothstep(0.5, 1, hyp2(b[o] - bl.x, b[o + 1] - bl.z) / R);
      if (f <= 0) continue;
      if (kind === 1) {
        if (b[o + 7] >= 0.5 || up > Math.max(R, 20)) continue;
        const ux = b[o + 4], uz = b[o + 5], ul = hyp2(ux, uz);
        if (ul < 0.5) continue;
        const v = Math.min(s, FIREBALL.drift[1]), along = (bl.vx * ux + bl.vz * uz) / ul;
        if (along < v) {
          const dv = (v - along) * (1 - Math.exp(-d * FIREBALL.drift[0] * f));
          bl.vx += ux / ul * dv;
          bl.vz += uz / ul * dv;
        }
      } else if (kind === 7 || up < Math.max(R, 30)) wet = Math.max(wet, f * Math.min(1, s * 2));
    }
    if (wet <= 0) return false;
    const e = Math.exp(-d * FIREBALL.wet * wet);
    bl.r *= e;
    bl.burstR *= e;
    bl.power *= e;
    return bl.r < FIREBALL.size[0] * FIREBALL.fizzle;
  }
  _endBall(bl) {
    const k = this.balls.indexOf(bl);
    if (k >= 0) this.balls.splice(k, 1);
    if (bl.p && bl.p.tag === "fireball") {
      bl.p.t = 0;
      bl.p.tag = "";
      this._clear(bl.p.slot);
    }
    if (this._ball === bl) this._ball = null;
  }
  // A fireball bursts where it is (see FIREBALL). whirl: the whirl that took it in (the burning patch goes with it).
  _burst(bl, onWater, whirl) {
    const x = bl.x, z = bl.z, y = this._height(x, z), R = bl.burstR, pw = bl.power;
    this._endBall(bl);
    if (!whirl && bl.y <= y + R + 0.8 + this.waterAt(x, z)) this.groundImpact?.(x, bl.y, z, R, pw, "fireball");
    if (bl.y - y < R * 2 + 6 || whirl) {
      const h = this._pulse(whirl ? FIREBALL.whirl : FIREBALL.burn, x, z, R, 2, 0, 0, FIREBALL.heat * pw, 1, y, 1);
      h.tag = "burst";
      h.ride = whirl || null;
      this._pulse(STRIKE_S, x, z, Math.max(2, R * 0.4), 6, 0, 0, 0.45 * pw, 0, y, 1);
    }
    this._pulse(R * 2.2 / RING_SPEED2 + 0.25, x, z, R * 2.2, 15, 0, 0, FIREBALL.ring * pw, R * 0.3, bl.y, 0, void 0, void 0, RING_SPEED2);
    if (onWater) for (let k = 0; k < 4; k++) {
      const a = k * 1.5708 + rnd() * 1.2;
      this._puff(x + Math.cos(a) * R * 0.6, z + Math.sin(a) * R * 0.6, Math.max(4, R * 0.7), 0.85, 12, Math.cos(a) * 1.5, Math.sin(a) * 1.5);
    }
    this.lastBurst = { x, y: bl.y, z, r: R, water: !!onWater, whirl: !!whirl, no: bl.no };
  }
  // Fire out, the game's part (the simulation's is the brush: see FIREOUT): fireballs in the air within r of (x, z)
  // go out in a puff, and the patches that bursts left burning there end. Returns how many things it ended.
  _snuff(x, z, r) {
    let n = 0;
    for (let k = this.balls.length - 1; k >= 0; k--) {
      const bl = this.balls[k];
      if (bl.inHand || hyp2(bl.x - x, bl.z - z) > r) continue;
      this._puff(bl.x, bl.z, Math.max(4, bl.r * 2), 0.5, 6, 0, 0);
      this._endBall(bl);
      n++;
    }
    for (const p of this.pulses) if (p.t > 0 && p.tag === "burst" && hyp2(p.args[0] - x, p.args[1] - z) <= r) {
      p.t = 0;
      p.tag = "";
      this._clear(p.slot);
      n++;
    }
    return n;
  }
  // ... tapped or let go: it lies there a few seconds more (nothing catches again at once), and where there was
  // fire, heat or water under the aim a puff of steam is left
  _out(x, z, r, y) {
    const p = this._pulse(FIREOUT.life, x, z, r, 2, 0, 0, 1, 3, y, 0, void 0, void 0, 0, true);
    p.tag = "out";
    p.tail = 0.5;
    const on = this.aimIs;
    if (this._snuff(x, z, r) > 0 || on.fire > 0.05 || on.heat > 150 || on.water > 0.1) this._puff(x, z, clamp(r * 0.35, 4, 14), 0.5, 8, 0, 0);
    return p;
  }
  // A gravity field at (x, z), r wide, of a level (see FIELD). `most` stand at once: one more ends the oldest; one
  // laid with its middle inside another takes that one's place.
  _field(x, z, r, y, level) {
    const all = this.pulses.filter((q2) => q2.t > 0 && q2.tag === "field");
    for (const q2 of all) if (hyp2(q2.args[0] - x, q2.args[1] - z) < q2.args[2]) q2.t = 0;
    const left = all.filter((q2) => q2.t > 0).sort((a, b) => a.no - b.no);
    while (left.length >= FIELD.most) left.shift().t = 0;
    for (const q2 of all) if (q2.t <= 0) this._clear(q2.slot);
    const L = FIELD.levels[level];
    const p = this._pulse(FIELD.life, x, z, r, 4, 0, 0, L.s, L.mode, y, L.mode ? 0 : -1, void 0, void 0, 0, true, false, true);
    p.tag = "field";
    p.tail = FIELD.tail;
    p.level = level;
    return p;
  }
  // What things weigh at a spot, in g, as the gravity fields (and a slam) have it: the brushes of gravity made
  // lighter or heavier, read as the simulation reads them (gravityWant in gpu/wgsl/sim.js). 1 where none acts.
  weightAt(x, z) {
    const b = this.b;
    let w = 1;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] !== 4 || b[o + 7] > 1.5 || b[o + 6] <= 0) continue;
      w += (b[o + 7] > 0.5 ? 1 : -1) * b[o + 6] * areaOf2(hyp2(b[o] - x, b[o + 1] - z), b[o + 2]);
    }
    return w;
  }
  // The black hole opens at (x, z), 4.5 m over the ground or the point aimed at in the air (y). One at a time.
  _open(x, z, y, life = HOLE.life) {
    const hole = this.hole;
    hole.on = true;
    hole.born = true;
    hole.age = 0;
    hole.life = life;
    hole.x = x;
    hole.z = z;
    hole.y = y + 4.5;
    hole.up = hole.y - this._height(x, z);
    hole.charge = 0;
    this._clear(0);
  }
  // ... and is led: while the power is held it creeps toward the aim, over the ground as high as it hung, and lives
  // on at a slower pace (see HOLE). Returns whether it moved.
  _lead(x, z, dt) {
    const hole = this.hole, hx = x - hole.x, hz = z - hole.z, hd2 = hyp2(hx, hz);
    hole.held = true;
    if (hd2 <= 2) return false;
    const st = Math.min(HOLE.steer * dt * this.timeAt(hole.x, hole.z).scale, hd2 - 2);
    hole.x += hx / hd2 * st;
    hole.z += hz / hd2 * st;
    hole.y = this._height(hole.x, hole.z) + hole.up;
    this._found("steer");
    return true;
  }
  // input: { sel: 0..9, area: 0..1, cast: { down, pressed, released, heldMs, dx, dy, hasDir, mag, peak } }   (dx right, dy up on the pad)
  // aim: { x, y, z } where the middle of the picture meets the ground. camYaw: the way the camera looks.
  update(dt, input, player, aim, camYaw, mapSize, cam) {
    const c = input.cast, sel = input.sel, area = input.area;
    this._padT += dt;
    const pw = this.active >= 0 && !c.pressed ? this.active : sel;
    const whole = WIDE[pw] && area >= WHOLE;
    let ax = aim.x, az = aim.z;
    const ddx = ax - player.x, ddz = az - player.z, dist = hyp2(ddx, ddz);
    const air = this.air, sky = !!(air && air.on && pw !== SWORD && pw !== SPACE && pw !== LIGHT && !whole);
    this._sky = sky && (pw === WIND || pw === FIRE || pw === GRAVITY || pw === TIME || pw === MIST);
    this.skyB[6] = 0;
    if (sky) {
      ax = air.x;
      az = air.z;
    } else if (pw === SPACE) {
      const wd = this.map && this.map.world, x0 = wd ? -wd.x0 : 0, z0 = wd ? -wd.z0 : 0, sz = wd ? wd.size : mapSize, m2 = BEND.rim;
      ax = clamp(ax, x0 + m2, x0 + sz - m2);
      az = clamp(az, z0 + m2, z0 + sz - m2);
    } else if (pw === LIGHT && !player.flying && (dist > 24 || aim.hit === false)) {
      const d = aim.hit === false ? 6 : 24;
      ax = player.x + Math.sin(camYaw) * d;
      az = player.z - Math.cos(camYaw) * d;
    } else if (dist > REACH) {
      ax = player.x + ddx / dist * REACH;
      az = player.z + ddz / dist * REACH;
    }
    const ay = sky ? this._sky ? air.y : this._height(ax, az) : player.flying && aim.hit === false ? this._height(ax, az) : aim.y;
    const R = whole ? 1e5 : radiusOf(area, pw), Rs = whole ? R_MAX : R;
    const sin2 = Math.sin(camYaw), cos2 = Math.cos(camYaw);
    let dx = sin2, dz = -cos2;
    const hasDir = !!c.hasDir;
    if (hasDir) {
      const wx = c.dx * cos2 + c.dy * sin2, wz = c.dx * sin2 - c.dy * cos2, l = hyp2(wx, wz) || 1;
      dx = wx / l;
      dz = wz / l;
    }
    {
      const fol = this._fol;
      if ((c.pressed ? sel : this.active) >= 0 && pw !== SPACE && pw !== SWORD) {
        if (c.pressed || !fol.on || fol.sky !== sky) {
          fol.x = fol.px = ax;
          fol.z = fol.pz = az;
          fol.on = true;
          fol.sky = sky;
        } else {
          fol.px = fol.x;
          fol.pz = fol.z;
          fol.x = ax;
          fol.z = az;
        }
      } else fol.on = false;
    }
    const mx = whole ? mapSize / 2 : ax, mz = whole ? mapSize / 2 : az;
    let hint = "", ringR = whole ? 0 : R;
    const hole = this.hole;
    this.tapped = -1;
    this.sky.rain = 0;
    this.shake = 0;
    hole.born = false;
    hole.held = false;
    this.blink = null;
    this.thunder.length = 0;
    this.sword.tick(dt, player, cam);
    let gathering = false, storming = false;
    if (c.pressed) {
      this.active = sel;
      this.charge = 0;
      this.might = 0;
      this.over = 0;
      this.sent = false;
      this._mine = null;
      this.casts++;
      this._next = 0.15;
      this._hold = null;
      this.form = "";
      this._rang = false;
      this._bank = null;
      this.lightMode = lantern && sel === LIGHT ? input.lightMode || 0 : 0;
      const dbl = !this.lightMode && this._padT - this._tapAt < DOUBLE_S && this._tapSel === sel ? abilityOn(sel, "double") : -1;
      this.sub = Math.max(0, dbl);
      this.ability = dbl > 0 ? ABILITIES[sel][dbl].key : "";
      this._tapAt = -9;
      if (dbl > 0) {
        for (const p of this.pulses) if (p.t > 0 && p.no > this._tapNo && p.no <= this._tapEnd) {
          p.t = 0;
          p.tag = "";
          this._clear(p.slot);
        }
      }
      if (dbl > 0) this._volley = null;
      this._ffT = this._rwT = 0;
      this._holed = false;
      this._ball = null;
      this._wbOut = null;
      this._dirSeen = false;
      this._sending = false;
      this._sendCh = 0;
    }
    if (this.active >= 0 && this.active !== SWORD && c.down && !this.ability) {
      const pw0 = this.active;
      if (hasDir && !this._dirSeen) {
        this._dirSeen = true;
        const k = c.heldMs >= SEND_MS ? abilityOn(pw0, "send") : -1;
        if (k > 0) {
          this.sub = k;
          this.ability = ABILITIES[pw0][k].key;
          this._sending = true;
          this._sendCh = this.charge;
        }
      } else if (!hasDir && !this._dirSeen && c.heldMs > TAP_MS2 && R <= HOLE.under) {
        const k = abilityOn(pw0, "small");
        if (k > 0) {
          this.sub = k;
          this.ability = ABILITIES[pw0][k].key;
        }
      }
    }
    this._mid = mapSize / 2;
    const i = this.active, able = i >= 0 ? this.ability : "";
    const slid = clamp(c.mag === void 0 ? 1 : c.mag, 0, 1);
    if (lantern && i === LIGHT) this.charge = lightCharge(c.heldMs);
    if (i >= 0 && i !== SWORD && c.down && c.heldMs > TAP_MS2) {
      const grow = surge && !this._sky && i === GRAVITY && !able && R > HOLE.under ? 1 : GROW_S;
      const want = this.sent ? 1 : this._sending ? this._sendCh : hasDir ? slid : clamp((c.heldMs - TAP_MS2) / 1e3 / grow, 0, 1);
      if (!lantern || i !== LIGHT) this.charge += (want - this.charge) * Math.min(1, dt * 10);
      const ch = this.charge, show = ch;
      if (i === LIGHT) {
        this.form = this.lightMode ? lightModes[this.lightMode] + " \xB7 local sky" : hasDir ? "Send light" : "Gather light";
      } else if (i === WIND && able === "tornado") {
        const Rt = Math.min(whole ? TORNADO.most : R, TORNADO.most) * TORNADO.wide, b2 = this.b;
        if (hasDir && !this.sent) {
          const there = !whole && b2[3] === 1 && b2[7] >= 0.5 && b2[6] > 0;
          this._tornado(there ? b2[0] : ax, there ? b2[1] : az, Rt, ay, TORNADO.speed[1], dx, dz, Math.max(slid, 0.01), c.heldMs);
          this.sent = true;
        }
        if (this.sent) {
          this._clear(0);
          this.form = "Tornado: walking";
          const p = this._tagged("tornado");
          if (surge && p) {
            const extra = Math.max(0, TORNADO.life + whirlBonus(c.heldMs) - p.T);
            p.T += extra;
            p.t += extra;
          }
          if (p && hasDir) {
            const v = TORNADO.walk[0] + (TORNADO.walk[1] - TORNADO.walk[0]) * slid;
            this._steer(p, dx * v, dz * v, STEER.tornado, dt);
          }
        } else {
          const wgt = Math.max(1, this.weightAt(ax, az));
          this.form = wgt >= 1.5 ? "Tornado: pressed flat" : "Tornado";
          this._set(0, ax, az, Rt, 1, 0, 0, (TORNADO.speed[0] + (TORNADO.speed[1] - TORNADO.speed[0]) * ch) / wgt, 1, ax, az, ay, show);
        }
        ringR = Rt;
      } else if (i === WIND) {
        if (hasDir) {
          this.form = "Wind";
          this._set(0, mx, mz, R, 1, dx, dz, 3 + 42 * ch, 0, mx, mz, ay, show);
        } else {
          this.form = "Whirl";
          this._set(0, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, 6 + 44 * ch, 1, mx, mz, ay, show);
        }
      } else if (i === FIRE && able === "fireball") {
        this.form = "Fireball";
        this._clear(0);
        let bl = this._ball && this._ball.inHand ? this._ball : null;
        if (!bl) bl = this._ball = this._newBall(player, R);
        if (bl) {
          bl.power = 0.45 + 0.55 * ch;
          this._inHand(bl, player, dx, dz);
          ringR = bl.burstR;
        }
      } else if (i === FIRE && able === "out") {
        this.form = "Fire out";
        ringR = R * FIREOUT.wide;
        this._set(0, mx, mz, ringR, 2, 0, 0, 1, 3, mx, mz, ay, 0);
        this._snuff(mx, mz, ringR);
      } else if (i === FIRE) {
        const rate = (40 + 3460 * ch * ch) * Math.min(1, Math.sqrt(12 / Rs));
        this.form = hasDir ? "Driven fire" : this.aimIs.heat >= HOT.white ? "Heat: white hot" : "Heat";
        const st = this._stroke(mx, mz, R, whole);
        this._set(0, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, rate * st.k, 1, st.x0, st.z0, ay, show);
        if (!hasDir && !this._sky) {
          const on = this.aimIs;
          if (ch >= STEAM.from && on.water >= STEAM.water) {
            this.form = "Heat: steam";
            this._next -= dt;
            if (this._next <= 0) {
              const a = rnd() * 6.2832, pr = Math.max(4, R * 0.5), d = rnd() * STEAM.at * R;
              this._puff(mx + Math.cos(a) * d, mz + Math.sin(a) * d, pr, STEAM.thick * ch, STEAM.life, 0, 0, true);
              this._next = STEAM.every;
              this._found("steam");
            }
          }
        }
      } else if (i === WATER) {
        const rate = (0.02 + 1.33 * Math.pow(ch, 1.5)) * fallOf(Rs);
        if (hasDir) {
          const push = surgeOf(R, ch);
          const st = this._stroke(mx, mz, R, whole);
          this.form = "Surge";
          this._set(0, mx, mz, R, 3, dx * push, dz * push, rate * st.k, 0, st.x0, st.z0, ay, show);
          if (!this._sky) this._quench(mx, mz, R, ch, dt);
        } else if (beyond(R)) {
          this.form = "Rain";
          this._set(0, mx, mz, R, 7, 0, 0, rate, 0, mx, mz, ay, show);
        } else {
          const st = this._stroke(mx, mz, R, whole);
          this.form = "Pour";
          this._set(0, mx, mz, R, 3, 0, 0, rate * st.k, 0, st.x0, st.z0, ay, show);
          if (!this._sky) this._quench(mx, mz, R, ch, dt);
        }
      } else if (i === GRAVITY) {
        const s = ch;
        if (able === "fields") {
          const lv = fieldLevel(hasDir, c.dy, slid), L = FIELD.levels[lv];
          this.form = "Field: " + L.name.toLowerCase();
          this._clear(0);
          let p = this._mine && this._mine.t > 0 && this._mine.tag === "field" ? this._mine : null;
          if (!p) p = this._mine = this._field(mx, mz, R, ay, lv);
          const a = p.args;
          a[0] = mx;
          a[1] = mz;
          a[2] = R;
          a[6] = L.s;
          a[7] = L.mode;
          a[8] = ay;
          a[9] = L.mode ? 0 : -1;
          p.level = lv;
          p.t = p.T;
          if (!casterSafe && lv === 3) this.shake = clamp(1 - hyp2(mx - player.x, mz - player.z) / (R + 30), 0, 1) * 0.6;
        } else if (able === "hole") {
          this._clear(0);
          this.form = "Black hole";
          if (!hole.on && !this._holed) {
            this._holed = true;
            this._open(mx, mz, ay, HOLE.long);
          }
          if (hole.on && this._lead(mx, mz, dt)) this.form = "Black hole: led";
        } else if (this._wbOut || this.wb.hand && hasDir && !hole.on) {
          if (!this._wbOut) {
            this._wbOut = this.wb.send(dx, dz, slid);
            this.sent = true;
          }
          this.form = "Water ball: sent";
          this._clear(0);
          if (this.wb.list.includes(this._wbOut)) this.wb.steer(this._wbOut, hasDir ? dx : null, dz, slid);
        } else if (able === "throw" && (this.sent || hasDir) && !hole.on) {
          if (!this.sent) {
            const b2 = this.b, there = b2[3] === 4 && b2[7] === 2 && b2[6] > 0, mt = Math.max(this.might, THROW.least);
            this._throw(there ? b2[0] : mx, there ? b2[1] : mz, R, ay, there ? b2[6] : 34 * (1 + GATHER.pull * mt), there ? Math.max(b2[11], THROW.least) : mt, dx, dz, slid);
            this.sent = true;
          }
          this.form = "Throw";
          this._clear(0);
          const p = this._tagged("throw"), w = this._tagged("throwWind");
          if (p && hasDir) {
            const v = THROW.speed[0] + (THROW.speed[1] - THROW.speed[0]) * slid;
            this._steer(p, dx * v, dz * v, STEER.throw, dt);
            const u = hyp2(p.vx, p.vz) || 1;
            if (w) {
              w.vx = p.vx;
              w.vz = p.vz;
              w.args[4] = p.vx / u;
              w.args[5] = p.vz / u;
              w.args[6] = u * THROW.wind;
            }
          }
        } else if (hasDir) {
          const l = hyp2(c.dx, c.dy) || 1, px = c.dx / l, py = c.dy / l;
          const crush = py < 0 && Math.abs(py) >= Math.abs(px);
          this.form = Math.abs(py) >= Math.abs(px) ? py > 0 ? "Lift" : "Crush" : "Pull";
          if (!casterSafe && crush) this.shake = clamp(1 - hyp2(ax - player.x, az - player.z) / (R + 30), 0, 1) * s;
          this._set(0, crush ? ax : mx, crush ? az : mz, R, 4, cos2 * px * 26 * s, sin2 * px * 26 * s, (py > 0 ? 3 : 5.5) * s, 3, mx, mz, ay, Math.abs(py) >= Math.abs(px) ? -py : 0);
          if (crush && s >= 0.3 && !this._rang) {
            this._rang = true;
            this.groundImpact?.(ax, ay, az, R * 0.55, s, "crush");
            this._pulse(R * 1.5 / RING_SPEED2 + 0.25, ax, az, R * 2.4, 15, 0, 0, 0.55, R * 0.8, ay, 0, void 0, void 0, RING_SPEED2).tag = "gravityRing";
          }
        } else if (hole.on) {
          this.form = "Black hole";
          this._clear(0);
          if (this._lead(mx, mz, dt)) this.form = "Black hole: led";
        } else {
          this.form = "Gather";
          gathering = true;
          if (ch > 0.95 && R > HOLE.under) this.might = Math.min(1, this.might + dt / GATHER.build);
          const mt = this.might, reach2 = gatherReach(R, mt);
          if (!this._sky && this.particleBall?.enabled) {
            const shot = this._tagged("throw");
            if (shot && hyp2(shot.args[0] - mx, shot.args[1] - mz) < reach2) {
              shot.t = 0;
              const gust = this._tagged("throwWind");
              if (gust) gust.t = 0;
            } else if (shot) {
              shot.detached = true;
            }
          }
          if (mt >= GATHER.great) this.form = mt >= 1 ? "Great gather: full" : "Great gather";
          const Rg = this._sky ? skyGatherR(R, mt) : R;
          this._set(0, mx, mz, Rg, 4, 0, 0, (4 + 30 * ch) * (1 + GATHER.pull * mt), 2, mx, mz, ay, mt);
          ringR = this._sky ? Rg : R * (1 + (GATHER.reach + GATHER.more - 1) * mt);
          if (this._sky) this.form = this.wb.hand ? "Water ball: slide to send, let go to free" : "Gather: clouds";
          if (!casterSafe) this.shake = clamp(1 - hyp2(mx - player.x, mz - player.z) / (reach2 + 30), 0, 1) * ch * (0.1 + 0.5 * mt);
          if (R <= HOLE.under && able !== "throw") {
            hole.charge += dt;
            if (hole.charge > HOLE.after * 0.4) this.form = "Gather: collapsing";
            if (hole.charge >= HOLE.after) this._open(mx, mz, ay);
          }
          if (able === "throw") this.form = "Gather: slide to throw";
        }
      } else if (i === ICE) {
        const grow2 = (0.01 + 1.49 * Math.pow(ch, 1.5)) * Math.min(1, Math.sqrt(12 / Rs)), tall = 0.12 + 0.88 * ch;
        if (hasDir) {
          const far = beyond(R), len = far ? Math.min(Rs, WALL.most) : Math.min(R * 3, LIMIT), wide = far ? WALL.thick : Math.max(4.5, R * 0.3);
          const up = (0.01 + 1.49 * Math.pow(ch, 1.5)) * Math.min(1, Math.sqrt(12 / Math.min(Rs, LIMIT))) * 1.6;
          this.form = "Ice wall";
          this._set(0, ax + dx * len, az + dz * len, wide, 5, dx, dz, up, ch, ax, az, ay, Math.min(clamp(R * 0.6, 2.5, 12), wide * 1.5) * tall);
        } else {
          const held = Math.max(0, (c.heldMs - TAP_MS2) / 1e3), go = Math.min(1, held / freezeSpread(R));
          const Rf = Math.max(Math.min(R, 3), R * (FREEZE_SPREAD.least + (1 - FREEZE_SPREAD.least) * (1 - (1 - go) * (1 - go))));
          const st = this._stroke(mx, mz, Rf, whole);
          this.form = go < 1 ? "Freeze: spreading" : "Freeze";
          this._set(0, mx, mz, Rf, 5, 0, 0, grow2 * FREEZE_SPREAD.slow * st.k, ch, st.x0, st.z0, ay, iceTall(R) * tall);
          if (!this._sky) this._quench(mx, mz, Rf, ch, dt);
        }
      } else if (i === LIGHTNING && able === "orb") {
        this._clear(0);
        this.form = this.orb.on && hyp2(this.orb.x - mx, this.orb.z - mz) > 3 ? "Ball lightning: led" : "Ball lightning";
        this._orbAt(mx, mz, ay, dt, true);
        ringR = ORB.stun;
      } else if (i === LIGHTNING) {
        this._clear(0);
        if (hasDir) {
          this.form = "Chain lightning";
          if (!this._chain) this._chain = { x: ax, z: az, d: 0, wait: 0 };
          const ch2 = this._chain, run = Math.min(R * 2, 200);
          ch2.wait -= dt;
          if (ch2.wait <= 0 && ch2.d <= run) {
            this._strike(ch2.x + dx * ch2.d, ch2.z + dz * ch2.d, 0.35 + 0.65 * ch, 4);
            ch2.d += 3 + 3 * ch;
            ch2.wait = 0.16 - 0.08 * ch;
          }
          if (ch2.d > run) {
            ch2.d = 0;
            ch2.x = ax;
            ch2.z = az;
            ch2.wait = 0.5;
          }
        } else {
          this.form = "Storm";
          storming = true;
          if (this._held && this._held.whole !== whole) this._letGo(this._held);
          const st = this._held || (this._held = this._storm(mx, mz, R, whole)), k = Math.min(1, dt * 3);
          st.x += (mx - st.x) * k;
          st.z += (mz - st.z) * k;
          st.r += (R - st.r) * k;
          st.s = Math.min(1, st.s + dt * (1 - STORM.low) / STORM.build);
          st.heldT += dt;
          this.charge = st.s;
        }
      } else if (i === MIST && this._sky) {
        this.form = "Gather cloud";
        this._set(0, mx, mz, R, 4, 0, 0, 34 * (0.25 + 0.75 * ch), 2, mx, mz, ay, show);
      } else if (i === MIST) {
        this._clear(0);
        this.form = hasDir ? "Fog bank" : "Mist";
        if (R > LIMIT) {
          let p = this._bank;
          if (p && p.sent && !p.front && p.go >= p.lim) p = this._bank = null;
          if (!p || p.sent !== hasDir || !hasDir && p.whole !== whole || !this._banks.includes(p)) {
            if (hasDir) {
              const rb = whole ? BANK.front * mapSize : R, lead = BANK.lead + Math.max(0, (ax - player.x) * dx + (az - player.z) * dz);
              p = this._bankAt(ax - dx * (rb + lead), az - dz * (rb + lead), rb, false, FOG.life, true);
              p.front = whole;
              p.lim = whole ? rb + lead : 2 * rb + lead + BANK.lead;
            } else p = this._bankAt(mx, mz, R, whole, FOG.life);
            this._bank = p;
          }
          if (hasDir) {
            const v = (0.4 + 0.6 * ch) * clamp(Rs / 8, 6, 50), on = p.go < p.lim ? v : 0;
            p.vx = dx * on;
            p.vz = dz * on;
            p.want = 0.3 + 0.7 * ch;
            p.rate = 3 * BANK.grow;
          } else {
            const e = Math.min(1, dt * 2);
            p.vx = p.vz = 0;
            p.want = 1;
            p.rate = BANK.grow;
            if (!whole) {
              p.x += (mx - p.x) * e;
              p.z += (mz - p.z) * e;
              p.r += (R - p.r) * e;
            }
          }
          p.held = true;
        } else {
          this._next -= dt;
          if (this._next <= 0) {
            const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * R * 0.8, v = hasDir ? 1.5 + 4 * ch : 0;
            this._puff(mx + Math.cos(a) * d, mz + Math.sin(a) * d, Math.max(4, R * 0.45), 0.4 + 0.8 * ch, FOG.life, dx * v, dz * v);
            this._next = FOG.every;
          }
        }
      } else if (i === BLOOM && able === "grow") {
        const w = clamp(R * OVERGROW.wide, OVERGROW.least, OVERGROW.most);
        if (hasDir && !this.sent) {
          this._overgrow(ax, az, w, ay, dx, dz, Math.max(slid, 0.01), this._sendCh);
          this.sent = true;
        }
        this._clear(0);
        this.form = "Overgrowth";
        const p = this._tagged("overgrow");
        if (p && hasDir) {
          const v = OVERGROW.speed[0] + (OVERGROW.speed[1] - OVERGROW.speed[0]) * slid;
          this._steer(p, dx * v, dz * v, STEER.grow, dt);
        }
        ringR = w;
      } else if (i === BLOOM && able === "revive") {
        this.form = "Revive";
        this._set(0, mx, mz, R, 9, 0, 0, 0.3 + 0.7 * ch, 4, mx, mz, ay, show);
      } else if (i === BLOOM && able === "giant") {
        this.form = "Giant trees";
        this._set(0, ax, az, GIANTS.r, 9, 0, 0, 0.3 + 0.7 * ch, 5, ax, az, ay, show);
        ringR = GIANTS.r;
      } else if (i === BLOOM) {
        const sp = whole ? 1 : BLOOM_GROW.from + (1 - BLOOM_GROW.from) * smoothstep(0, 1, (c.heldMs - TAP_MS2) / 1e3 / BLOOM_GROW.spread);
        if (hasDir) {
          const len = Math.min(R * 2, whole ? mapSize : 2 * R_MAX);
          this.form = "Wild growth";
          this._set(0, mx + dx * len, mz + dz * len, Math.max(2, R * 0.35), 9, dx, dz, 0.1 + 0.9 * ch, 1, mx, mz, ay, show);
        } else {
          const st = this._stroke(mx, mz, R * sp, whole);
          this.form = "Bloom";
          this._set(0, mx, mz, R * sp, 9, 0, 0, (0.1 + 0.9 * ch) * st.k, 0, st.x0, st.z0, ay, show);
        }
      } else if (i === TIME) {
        const back = hasDir && c.dy < 0 && Math.abs(c.dy) >= Math.abs(c.dx);
        let mode, s;
        if (back) {
          this._rwT += dt;
          this._ffT = 0;
          mode = 2;
          const m2 = Math.min(RUSH.back, Math.pow(2, Math.max(0, this._rwT - RUSH.after) / RUSH.double));
          s = (0.2 + 0.8 * ch) * m2;
          this.form = m2 >= 1.5 ? "Rewind " + RUSH_LABEL(m2) : "Rewind";
        } else if (hasDir) {
          this._ffT += dt;
          this._rwT = 0;
          mode = 1;
          s = Math.min(RUSH.most, (1 + 7 * ch) * Math.pow(2, Math.max(0, this._ffT - RUSH.after) / RUSH.double)) - 1;
          this.form = this._ffT > RUSH.after ? "Fast forward " + RUSH_LABEL(Math.max(8, 1 + s)) : "Fast forward";
        } else {
          this.form = "Slow time";
          mode = 0;
          s = 0.45 + 0.5 * ch;
          this._ffT = this._rwT = 0;
        }
        this._set(0, mx, mz, R, 16, 0, 0, s, mode, mx, mz, ay, 0.25 + 0.75 * ch);
      } else if (i === SPACE && this._hold === "bendDone") {
        this._clear(0);
        this.form = "Through";
      } else if (i === SPACE) {
        this._clear(0);
        const back = hasDir && c.dy < 0 && Math.abs(c.dy) >= Math.abs(c.dx);
        if (this._hold !== "bend") {
          if (this.bends.length >= BEND.most) this.bends.shift();
          this.bends.push({ ax: player.x, az: player.z, ay: this._height(player.x, player.z), bx: mx, bz: mz, by: 0, w: BEND.least, k: 1, on: 0, life: BEND.life, held: true, fresh: true });
          this._hold = "bend";
        }
        const b2 = this.bends[this.bends.length - 1];
        if (b2.fresh) {
          const fx = mx - b2.ax, fz = mz - b2.az, fl = hyp2(fx, fz);
          if (fl > 1) {
            const e = Math.min(BENDW.knee, 0.25 * fl);
            b2.ax -= fx / fl * e;
            b2.az -= fz / fl * e;
          }
          b2.bx = mx;
          b2.bz = mz;
          b2.fresh = false;
        } else {
          const f = 1 - Math.exp(-dt / BEND.ease);
          b2.bx += (mx - b2.bx) * f;
          b2.bz += (mz - b2.bz) * f;
          if (Math.abs(mx - b2.bx) + Math.abs(mz - b2.bz) < 0.05) {
            b2.bx = mx;
            b2.bz = mz;
          }
        }
        const L = hyp2(b2.bx - b2.ax, b2.bz - b2.az);
        b2.by = this._height(b2.bx, b2.bz);
        b2.w = clamp(Math.max(R * BEND.wide, L * BEND.lane), BEND.least, BEND.mostW);
        b2.held = true;
        b2.life = BEND.life;
        b2.k = back ? Math.max(1 / (1 + (BEND.stretch - 1) * ch), Math.min(1, L / BEND.far)) : Math.pow(clamp(L / BEND.near, BEND.fold, BEND.foldMost), ch);
        ringR = b2.w;
        const x = Math.max(1, Math.round(back ? 1 / b2.k : b2.k));
        this.form = BEND_HINT[(back ? "s" : "f") + x] ??= back ? "Stretch \xB7 " + x + " times as far" : "Fold \xB7 " + x + " times as near";
      }
      hint = whole && (i === TIME || i === MIST) ? WHOLE_HINT[this.form] ??= this.form + " \xB7 whole map" : this.form;
    }
    if (!gathering) hole.charge = 0;
    this.light.change = false;
    if (i === LIGHT) {
      const mode = this.lightMode;
      if (lantern && mode !== 3) ringR = reach(R, this.charge);
      if (!mode) {
        if (c.pressed) this.light.place(this.map, ax, az, R);
        if (c.down || lantern && c.released) this.light.aim(dt, ax, az, R, this.charge);
      }
      if (c.released) {
        if (c.cancelled) {
          if (!mode) this.light.extinguish();
        } else if (mode) {
          this.light.setZone(mode, ax, az, ringR);
          hint = mode === 3 ? "Local sky cleared" : lightModes[mode] + " \xB7 " + Math.round(ringR) + " m";
        } else {
          const l = this.light;
          if (!hasDir && c.heldMs <= TAP_MS2) {
            if (able === "sunshift") l.change = true;
            else {
              this._tapAt = this._padT;
              this._tapSel = LIGHT;
              this._tapNo = this._no;
            }
          }
          if (hasDir) l.launch(dx, dz, 12 + 24 * slid);
          this.tapped = LIGHT;
          hint = l.change ? "Time of day" : hasDir ? "Sun in flight" : "Light";
        }
        this.active = -1;
        this.charge = 0;
        this._hold = null;
        this.sub = 0;
        this.ability = "";
        this._clear(0);
      }
    }
    this.light.update(dt, this.map);
    if (i === SWORD || i < 0 && sel === SWORD) hint = this.sword.cast(dt, input, player, aim, cam, mapSize) || hint;
    if (c.released && i === SWORD) {
      this.active = -1;
      this.charge = 0;
    }
    if (c.released && i >= 0 && i !== SWORD && i !== LIGHT) {
      const gathered = i === GRAVITY && !this.sent && !this._sky && !hole.on && !this.wb.hand && c.heldMs > TAP_MS2 && this.particleBall?.enabled && this.b[3] === 4 && this.b[7] === 2;
      this._clear(0);
      this._chain = null;
      this._hold = null;
      if (c.heldMs <= TAP_MS2) {
        if (!able) {
          this._tapAt = this._padT;
          this._tapSel = i;
          this._tapNo = this._no;
        }
        const f = hasDir ? 0.12 + 0.88 * clamp(c.peak === void 0 ? 1 : c.peak, 0, 1) : 1;
        const fan = hasDir ? 0.3 : 0;
        if (able === "tornado") {
          this._tornado(ax, az, Math.min(whole ? TORNADO.most : R, TORNADO.most) * TORNADO.wide, ay, TORNADO.speed[1], dx, dz, 0.35 * f);
          hint = "Tornado";
        } else if (able === "throw") {
          if (!hole.on) {
            this._throw(mx, mz, R, ay, 34 * (1 + GATHER.pull * THROW.least), THROW.least, dx, dz, f);
            hint = "Throw";
          }
        } else if (able === "hole") {
          if (!hole.on) this._open(mx, mz, ay, HOLE.long);
          hint = "Black hole";
        } else if (able === "fields") {
          const lv = fieldLevel(hasDir, c.dy, 0);
          this._field(mx, mz, R, ay, lv);
          hint = "Field: " + FIELD.levels[lv].name.toLowerCase();
        } else if (able === "fireball") {
          const bl = this._newBall(player, R);
          if (bl) {
            bl.power = 0.45;
            this._inHand(bl, player, dx, dz);
            this._loose(bl, mx, mz, ay, hasDir, dx, dz, f);
          }
          hint = "Fireball";
        } else if (able === "out") {
          this._out(mx, mz, R * FIREOUT.wide, ay);
          hint = "Fire out";
        } else if (i === WIND) {
          if (whole) this._pulse(0.5, mx, mz, R, 1, dx, dz, 55 * f, 0, ay, 1);
          else {
            const sp = 25 + 20 * f, run = Math.min(1.4 * R, 2.6 * sp), back = run / 2;
            const p = this._pulse(0.4 + run / sp, mx - dx * back, mz - dz * back, Math.max(4, R * 0.6), 1, dx, dz, 55 * f, 0, ay, 1);
            p.vx = dx * sp;
            p.vz = dz * sp;
            this._pulse(run / RING_SPEED2 + 0.2, mx - dx * back, mz - dz * back, Math.min(R * 1.8, run + 40), 15, dx, dz, 0.4 * f, 0, ay, GUST_FAN, void 0, void 0, RING_SPEED2);
          }
          hint = "Gust";
        } else if (i === FIRE) {
          this._pulse(0.45, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, 9e3 * f * f * Math.min(1, Math.sqrt(12 / Rs)), 0, ay, f);
          hint = "Flame";
          this._pulse(R * 1.3 / RING_SPEED2 + 0.25, mx, mz, R * 1.3, 15, dx, dz, 0.3 * f, 0, ay, fan, void 0, void 0, RING_SPEED2);
        } else if (i === WATER) {
          if (beyond(R)) {
            this._pulse(tapOf(Rs, 4), mx, mz, R, 7, 0, 0, 2.5 * f * fallOf(Rs), 0, ay, 1);
            hint = "Cloudburst";
          } else {
            this._pulse(0.6, mx, mz, R, 3, hasDir ? dx : 0, hasDir ? dz : 0, 2.5 * f * fallOf(Rs), 0, ay, 1);
            hint = "Burst";
            if (!this._sky) {
              this._next = 0;
              this._quench(mx, mz, R, f, 0);
            }
            this._pulse(R * 1.3 / RING_SPEED2 + 0.25, mx, mz, R * 1.3, 15, dx, dz, 0.25 * f, 0, ay, fan, void 0, void 0, RING_SPEED2);
          }
        } else if (i === GRAVITY) {
          const rr = Math.min(R, CRUSH_REACH);
          this._pulse(1.1, ax, az, rr, 4, 0, 0, 5.5 * f, 1, ay, 0);
          hint = "Slam";
          if (!casterSafe) this.shake = clamp(1 - hyp2(ax - player.x, az - player.z) / (rr + 30), 0, 1) * f;
          this.groundImpact?.(ax, ay, az, rr * 0.55, f, "slam");
          this._pulse(rr * 1.5 / RING_SPEED2 + 0.25, ax, az, rr * 2.4, 15, 0, 0, 0.7 * f, rr * 0.8, ay, 0, void 0, void 0, RING_SPEED2).tag = "gravityRing";
        } else if (i === ICE) {
          this._pulse(tapOf(Rs, 2.5), mx, mz, R, 5, 0, 0, 3 * f * Math.min(1, Math.sqrt(12 / Rs)), f, ay, iceTall(R));
          hint = beyond(R) ? "Cold snap" : "Ice burst";
          if (!beyond(R) && !this._sky) {
            this._next = 0;
            this._quench(mx, mz, R, f, 0);
          }
        } else if (i === LIGHTNING && able === "orb") {
          this.orb.on = false;
          this._orbAt(mx, mz, ay, 0, false);
          if (hasDir) {
            this.orb.vx = dx * ORB.flick;
            this.orb.vz = dz * ORB.flick;
          }
          hint = "Ball lightning";
        } else if (i === LIGHTNING && !whole && R < GIANT.under) {
          this._strike(ax, az, 1, 6, 1, GIANT_HOW);
          hint = "Giant bolt";
          this.shake = Math.max(this.shake, clamp(1 - hyp2(ax - player.x, az - player.z) / GIANT.shake, 0, 1));
        } else if (i === LIGHTNING && !whole && R >= VOLLEY.from && R <= VOLLEY.to) {
          this._volley = { x: mx, z: mz, R, left: VOLLEY.n, wait: 0, every: VOLLEY.over / VOLLEY.n, power: 0.3 + 0.7 * f };
          this._volleyStep(0, mapSize);
          hint = "Volley";
        } else if (i === LIGHTNING) {
          this._strike(ax, az, 0.3 + 0.7 * f, Math.max(8, Math.min(R, 25)));
          hint = "Bolt";
        } else if (i === MIST && R > LIMIT) {
          const p = this._bankAt(mx, mz, R, whole, FOG.tapLife), v = hasDir && !whole ? 0.6 * clamp(Rs / 8, 6, 50) : 0;
          p.want = Math.max(p.want, BANK.tap * f);
          p.rate = BANK.come;
          p.vx = dx * v;
          p.vz = dz * v;
          hint = "Fog";
        } else if (i === MIST) {
          this._puff(mx, mz, Math.max(4, R * 0.6), 0.9 * f, FOG.tapLife, hasDir ? dx * 3 : 0, hasDir ? dz * 3 : 0);
          hint = "Puff of mist";
        } else if (i === BLOOM && able === "revive") {
          this._pulse(REVIVE.tap, mx, mz, R, 9, 0, 0, 1, 4, ay, 1);
          hint = "Revive";
        } else if (i === BLOOM) {
          const T = BLOOM_GROW, r0 = whole ? R : R * T.tap[0], p = this._pulse(T.tapS, mx, mz, r0, 9, 0, 0, f, 2, ay, 1);
          p.spread = whole ? 0 : (R * T.tap[1] - r0) / T.tapS;
          hint = "Burst of bloom";
        } else if (i === TIME) {
          this._pulse(3 + 5 * smoothstep(LIMIT, R_MAX, Rs), mx, mz, R, 16, 0, 0, 0.98, 3, ay, 1, void 0, void 0, 0, true);
          hint = "Stop time";
        } else if (i === SPACE) {
          const up = this.air && this.air.on && !whole ? this.air : null;
          let bx = up ? up.x : ax, bz = up ? up.z : az, by = up ? up.y : ay;
          const bd = hyp2(bx - player.x, bz - player.z);
          if (!up && bd > REACH) {
            bx = player.x + (bx - player.x) / bd * REACH;
            bz = player.z + (bz - player.z) / bd * REACH;
            by = this._height(bx, bz);
          }
          this.blink = { x: bx, z: bz, y: up ? by : void 0 };
          this._pulse(6 / RING_SPEED2 + 0.25, bx, bz, 6, 15, 0, 0, 0.5, 0, by, 0, void 0, void 0, RING_SPEED2);
          hint = "Blink";
        }
        this.tapped = able ? -1 : i;
      } else if (able === "fireball") {
        const bl = this._ball;
        if (bl && bl.inHand) this._loose(bl, mx, mz, ay, hasDir, dx, dz, slid);
        this._ball = null;
      } else if (able === "out") {
        this._out(mx, mz, R * FIREOUT.wide, ay);
      } else if (able === "orb") {
        const o = this.orb;
        if (o.on) {
          o.held = false;
          if (hasDir) {
            o.vx = dx * ORB.flick;
            o.vz = dz * ORB.flick;
          }
        }
      } else if (able === "tornado") {
        if (!this.sent && this.charge > 0.15) this._tornado(ax, az, Math.min(whole ? TORNADO.most : R, TORNADO.most) * TORNADO.wide, ay, TORNADO.speed[0] + (TORNADO.speed[1] - TORNADO.speed[0]) * this.charge, dx, dz, 0, c.heldMs);
      } else if (i === WIND && this.charge > 0.15) {
        if (this.form === "Wind") this._pulse(8, mx, mz, R, 1, dx, dz, (3 + 42 * this.charge) * 0.9, 0, ay, 0.7, void 0, void 0, 0, false, false, true);
        else {
          const linger = surge && !whole;
          const seconds = 6 + (linger ? whirlBonus(c.heldMs) : 0);
          const q2 = this._pulse(seconds, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, (6 + 44 * this.charge) * 0.9, 1, ay, 0.7, void 0, void 0, 0, linger, false, true);
          if (linger) q2.tail = TORNADO.tail;
        }
      } else if (gathered) {
        if (hasDir && c.heldMs >= SEND_MS) {
          this._throw(
            this.b[0],
            this.b[1],
            this.b[2],
            this.b[10],
            34 * (1 + GATHER.pull * this.might),
            Math.max(this.might, THROW.least),
            dx,
            dz,
            slid
          );
          hint = "Throw";
        } else if (this.particleBall.release()) hint = "Gather drifting";
      } else if (i === GRAVITY && this.might >= GATHER.burst && this.form.includes("ather") && !this._sky) {
        const mt = this.might;
        this._pulse(R * 1.3 / RING_SPEED2 + 0.25, mx, mz, R * 1.3, 15, 0, 0, 0.1 + 0.2 * mt, R * 0.25, ay, 0, void 0, void 0, RING_SPEED2).tag = "gravityRing";
        if (!casterSafe) this.shake = Math.max(this.shake, clamp(1 - hyp2(mx - player.x, mz - player.z) / (gatherReach(R, mt) + 30), 0, 1) * (0.3 + 0.5 * mt));
        hint = "Gather let go";
      } else if (i === MIST && this._bank) {
        const p = this._bank;
        if (p.sent && !p.front) {
          const v = (0.4 + 0.6 * this.charge) * clamp(Rs / 8, 6, 50);
          p.vx = dx * v;
          p.vz = dz * v;
        }
        p.want = 0;
      } else if (i === WATER && this.form === "Rain" && this.charge > 0.15) {
        this._pulse(3, mx, mz, R, 7, 0, 0, (0.02 + 1.33 * Math.pow(this.charge, 1.5)) * fallOf(Rs), 0, ay, 0.7 * this.charge);
      } else if (i === TIME && (this.form === "Slow time" || this.form.startsWith("Fast forward"))) {
        const slow = this.form === "Slow time", s = slow ? 0.45 + 0.5 * this.charge : 7 * this.charge;
        if (s > 0.02) this._pulse(1, mx, mz, R, 16, 0, 0, s, slow ? 0 : 1, ay, 0.25 + 0.75 * this.charge);
      } else if (i === TIME && this.form.startsWith("Rewind")) {
        this._pulse(0.6, mx, mz, R, 16, 0, 0, 0.2 + 0.8 * this.charge, 2, ay, 0.25 + 0.75 * this.charge);
      }
      this.active = -1;
      this.charge = 0;
      this.might = 0;
      this.over = 0;
      this.sent = false;
      this._bank = null;
      this.sub = 0;
      this.ability = "";
    }
    if (this._held && !storming) {
      const st = this._held;
      if (c.down && st.T === 0 && st.heldT < 0.5) {
        this._storms.splice(this._storms.indexOf(st), 1);
        this._held = null;
        const a = this._aside;
        if (a) {
          this._storms.splice(Math.min(a.at, this._storms.length), 0, a.st);
          this._aside = null;
        }
      } else if (c.down && st.T > 0 && st.heldT < 0.5 && st.was) {
        const w = st.was;
        st.left = w.left;
        st.T = w.T;
        st.top = w.top;
        st.s = w.s;
        st.x = w.x;
        st.z = w.z;
        st.r = w.r;
        st.held = false;
        this._held = null;
      } else this._letGo(st);
    }
    this._stormsStep(dt, player, mapSize);
    this._overgrowStep();
    let landed = null;
    for (const p of this.pulses) {
      if (p.t > 0 && p.tag === "previewWhirl" && (c.pressed || p.t <= dt)) {
        const a = p.args;
        p.t = 0;
        p.tag = "";
        if (!c.pressed) this._tornado(a[0], a[1], a[2] * TORNADO.wide, a[8], TORNADO.speed[1], sin2, -cos2, 0.81, 2e3);
      }
      if (p.t > 0 && (p.tag === "previewDrift" || p.tag === "previewThrow") && (c.pressed || p.t <= dt)) {
        const launch = p.tag === "previewThrow", a = p.args;
        p.t = 0;
        p.tag = "";
        if (!c.pressed && this.particleBall.release() && launch) {
          this._throw(a[0], a[1], a[2], a[8], a[6], a[9], 0.96 * sin2 + 0.28 * cos2, 0.28 * sin2 - 0.96 * cos2, 0.47);
        }
      }
      if (p.t > 0) {
        const a = p.args, env = p.keep ? p.tail > 0 ? Math.min(1, p.t / p.tail) : 1 : Math.min(1, p.t / (p.T * 0.5));
        const sdt = dt * (a[3] === 16 ? 1 : this.timeAt(a[0], a[1]).scale);
        if (p.tag === "throw" && this.massFlight) {
          this.massFlight.advance(this, p, Math.min(sdt, p.t));
          if (p.contact === "exit") {
            this._clear(p.slot);
            continue;
          }
        } else if (p.vx || p.vz) {
          a[0] += p.vx * sdt;
          a[1] += p.vz * sdt;
        }
        if (a[3] === 1 && a[7] >= 0.5) {
          const w = this.windAt(a[0], a[1], this._w) || this._w, age = p.T - p.t + p.wob;
          a[0] += (0.7 * (w[0] || 0) + 1.5 * Math.sin(age * 1.3)) * sdt;
          a[1] += (0.7 * (w[1] || 0) + 1.5 * Math.cos(age * 1.1)) * sdt;
        }
        a[7] += p.grow * sdt;
        if (p.spread) a[2] += p.spread * sdt;
        const press = a[3] === 1 && a[7] >= 0.5 ? 1 / Math.max(1, this.weightAt(a[0], a[1])) : 1;
        this._set(p.slot, a[0], a[1], a[2], a[3], a[4], a[5], a[6] * env * press, a[7], a[10], a[11], a[8], a[3] === 16 && p.keep ? a[9] * Math.min(1, p.t / 0.4) : a[9]);
        p.t -= sdt;
        if (!hint && a[3] === 16 && p.keep) hint = a[2] > 5e4 ? "Time stopped \xB7 whole map" : "Time stopped";
        if (p.tag === "throw") {
          if (!hint) hint = "Throw";
          if (p.t <= 0) landed = p;
        }
      } else this._clear(p.slot);
    }
    if (landed) {
      const a = landed.args, mt = clamp(a[9], 0, 1), k = Math.max(mt, THROW.least);
      this._clear(landed.slot);
      this._pulse(0.5, a[0], a[1], a[2] * 0.7, 4, 0, 0, 3 * k, 1, a[8], 0);
      this._pulse(a[2] * 1.6 / RING_SPEED2 + 0.25, a[0], a[1], a[2] * 1.6, 15, 0, 0, 0.25 + 0.35 * k, a[2] * 0.25, a[8], 0, void 0, void 0, RING_SPEED2).tag = "gravityRing";
      if (!casterSafe) this.shake = Math.max(this.shake, clamp(1 - hyp2(a[0] - player.x, a[1] - player.z) / (gatherReach(a[2], mt) + 30), 0, 1) * (0.45 + 0.55 * k));
    }
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] !== 1 || b[o + 7] < 0.5 || b[o + 6] <= 0) continue;
      let wx = 0, wz = 0;
      for (let j = 0; j < 8; j++) {
        const q2 = j * 12;
        if (j === k || b[q2 + 3] !== 1 || b[q2 + 7] > 0.5 || b[q2 + 6] <= 0) continue;
        const d = hyp2(b[o] - b[q2], b[o + 1] - b[q2 + 1]) / Math.max(b[q2 + 2], 0.01), f = 1 - clamp((d - 0.5) / 0.5, 0, 1);
        wx += b[q2 + 4] * b[q2 + 6] * f;
        wz += b[q2 + 5] * b[q2 + 6] * f;
      }
      const w = hyp2(wx, wz);
      if (w <= 0) continue;
      b[o + 6] *= 1 - clamp(w / (b[o + 6] * 1.1), 0, 0.85);
      const p = this.pulses.find((q2) => q2.slot === k);
      if (p && p.t > 0) {
        p.args[0] += wx * dt * 0.6;
        p.args[1] += wz * dt * 0.6;
      }
    }
    {
      const w = this.watch;
      w.on = false;
      w.tag = "";
      for (const p of this.pulses) if (p.t > 0 && p.args[3] === 1 && p.args[7] >= 0.5 && (!w.on || p.tag === "tornado")) {
        w.on = true;
        w.x = p.args[0];
        w.z = p.args[1];
        w.tag = p.tag;
      }
    }
    this._skyFall(dt);
    this._balls(dt);
    this._waterBalls(dt, i, c, ax, ay, az, mapSize, sel);
    if (!hint && this.wb.list.some((q2) => q2.sent)) hint = "Water ball";
    if (!hint && this.balls.length && !this.balls[0].inHand) hint = this.balls.some((q2) => q2.caught > 0) ? "Fireball: caught" : "Fireball";
    if (!hint && this.pulses.some((q2) => q2.t > 0 && q2.tag === "burst" && q2.ride)) hint = "Fire whirl";
    if (hole.on) {
      hole.age += dt * this.timeAt(hole.x, hole.z).scale * (hole.held ? HOLE.slow : 1);
      const a = hole.age, L = hole.life;
      hole.pull = clamp(a / 0.8, 0, 1) * clamp((L - a) / 0.35, 0, 1);
      hole.flash = clamp(1 - (L - a) / 0.5, 0, 1);
      hole.eventR = 1 + (HOLE.heart - 1) * clamp(a / HOLE.grow, 0, 1);
      if (!casterSafe) this.shake = Math.max(this.shake, clamp(1 - hyp2(hole.x - player.x, hole.z - player.z) / (HOLE.reach * 1.2), 0, 1) * (0.5 + 0.5 * hole.flash) * hole.pull);
      if (a >= L) {
        this.groundImpact?.(hole.x, this._height(hole.x, hole.z), hole.z, hole.eventR * 1.55, 1, "collapse");
        hole.on = false;
        hole.pull = 0;
        hole.flash = 0;
      }
      if (!hint) hint = "Black hole";
    }
    this._portals(dt);
    this._bends(dt, player);
    this._volleyStep(dt, mapSize);
    this._orbStep(dt);
    const bolts = this._bolts;
    let liveBolts = 0;
    for (let j = 0; j < bolts.length; j++) {
      const bt = bolts[j];
      bt.age += dt / bt.life * this.timeAt(bt.x, bt.z).scale;
      if (bt.age < 1) bolts[liveBolts++] = bt;
    }
    bolts.length = liveBolts;
    this.bolts.fill(0);
    this.bolts2.fill(0);
    this.boltx.fill(0);
    {
      const L = this._bolts, X = this.boltx;
      for (let k = 0; k < L.length; k++) {
        const bt = L[L.length - 1 - k], to = k < 4 ? this.bolts : this.bolts2, o = (k & 3) * 4, q2 = k * 12;
        to[o] = bt.x;
        to[o + 1] = bt.y;
        to[o + 2] = bt.z;
        to[o + 3] = Math.max(bt.age, 1e-3);
        X[q2] = bt.size;
        X[q2 + 1] = bt.top;
        X[q2 + 2] = bt.n;
        X[q2 + 3] = bt.seed;
        for (let j = 0; j < 8; j++) X[q2 + 4 + j] = bt.s[j];
        X[q2 + 7] = bt.nu ? 1 : 0;
      }
    }
    this.flash = Math.max(0, this.flash - dt * 4);
    this._mist(dt);
    this._clock(player.x, player.z);
    this.particleBall?.step(this, dt);
    const m = this.reticle, shown = i >= 0 ? i : sel;
    if (shown === SPACE && this._hold !== "bend") ringR = clamp(R * BEND.wide, BEND.least, BEND.mostW);
    m.x = ax;
    m.z = az;
    m.r = ringR;
    m.kind = shown + 1;
    const showDir = hasDir && shown !== TIME && !(shown === LIGHT && this.lightMode) && !(shown === GRAVITY && Math.abs(c.dy) > Math.abs(c.dx));
    m.dx = dx;
    m.dz = dz;
    m.arrow = showDir ? clamp(R * 0.8, 2.5, 30) : 0;
    m.glow = i >= 0 && c.down ? 0.55 + 0.45 * this.charge : 0.2;
    if (shown === SWORD) this.sword.mark(m);
    if (this._tapAt === this._padT) this._tapEnd = this._no;
    this.hint = hint;
    return hint;
  }
};

// src/core/weather.js
var weatherOn = phaseOn(4, "fx");
var q = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
var tempest = weatherOn && (q.get("tempest") === "1" || dawn && q.get("tempest") !== "0") && q.get("aaa") !== "0";
var windFit = {
  desert: { pollen: 0.57276, rain: 0.69427, snow: 0.67591 },
  prairie: { pollen: 0.54698, rain: 0.67842, snow: 0.6557 },
  snow: { pollen: 0.58328, rain: 0.68581, snow: 0.67122 },
  jungle: { pollen: 0.33297, rain: 0.53387, snow: 0.46706 }
};
var windProfile = (id) => weatherOn && (q.get("windfit") === "1" || tempest && q.get("windfit") !== "0") ? windFit[id] : null;
var rainDemo = typeof location !== "undefined" && new URLSearchParams(location.search).get("weather") === "storm";
var rainStrength = (rate) => Math.max(0, Math.min(1, rate * 1300));
var WeatherBudget = class {
  scale = 1;
  busy = 0;
  stable = 0;
  average = 1 / 60;
  update(seconds, work = 0, target = 1 / 30, lateAt = target * 1.22) {
    if (seconds <= 0 || seconds > 0.2) return;
    const paced = target > 1 / 45 && seconds < lateAt;
    const cost = paced ? work || 1 / 60 : Math.max(seconds, work);
    const high = target > 1 / 45 ? Math.min(target * 0.76, 0.0255) : 1 / 45;
    const low = target > 1 / 45 ? high * 0.82 : 1 / 52;
    this.average += (Math.min(0.1, cost) - this.average) * 0.14;
    if (this.average > high) {
      this.stable = 0;
      if ((this.busy += seconds) > 0.38) {
        this.scale = Math.max(0.25, this.scale - 0.25);
        this.busy = 0;
      }
    } else {
      this.busy = 0;
      if (this.average < low && (this.stable += seconds) > 2) {
        this.scale = Math.min(1, this.scale + 0.125);
        this.stable = 0;
      }
    }
  }
  prepare(u, s, rain, cold) {
    const p = s.player;
    this.update(s.playerDt, s.workSeconds, s.frameTarget, s.lateAt);
    const rate = Math.max(rain || 0, s.world.rain || 0);
    const wet = rainDemo ? 1 : tempest ? rainStrength(rate) : Math.max(0, Math.min(1, rate));
    const fly = flightTrails && p.flying ? Math.min(1, Math.max(0, (p.airSpeed - 5) / 27)) : 0;
    const motes = sandboxV2 ? 0 : Math.round((p.onGround ? 48 : 0) * (1 - wet) * this.scale);
    const streaks = Math.ceil(14 * fly * this.scale);
    u[417] = motes;
    u[418] = streaks;
    u[419] = cold ? -wet : wet;
    u[422] = fly;
    u[423] = Math.atan2(p.vy || 0, Math.hypot(p.vx || 0, p.vz || 0));
    u[79] = Math.atan2(p.vx || 0, -p.vz || 0);
    return motes + streaks + Math.round(184 * wet * this.scale);
  }
};

// src/core/column-pack.js
var packedColumns = "gICABnuQgAd6koAHeo+ABnqMgAV6iYAEeoiAA3qGgAN7hYACfISAAnyDgAJ9goABfoKAAYCAhxp5xYYbcc2EHWzCgxlotoIVZa2CEmSlgRBln4EOZpqADGmWgAprk4AIbo+AB3GMgAaAgIsbfsWPG3nWkSB0zo8dcMONGWy5ihZqsYgTaKuFEWimgw5oooEMaZ6ACmqafwlsln8IgICSGX+9lxl905sge9KaH3nKmBx3wZQYdbmQFXOzjBJyrYkPcaiFDXGkgwtxoIEJcpx/CICAlRaAspoWgM6eHYDUoCB/0J8efsmcG3zClxh7vJMVeraOEnmxig94rIcMeKiEC3ijgQqAgJMTgamXEoHFnBqC0Z8egtOgH4LQnh2BypsbgMSXGH+/kxR/uY4RfrSKDn2vhwx9qoQLgICNEIGhkA+Cu5UVg8uaGoTRnB2E0p0dhM+bG4TLmRmDxpUVgsGREoK8jQ+Bt4kOgbGGDoCAgw2BmoYMgrGKEITBjxWFy5MYhs+VGYbPlhiHzpYWh8qUFIfGkRKGwY4QhryKEYa2hxKAgHYMgZR4C4Omew2EtYAPhr+EEYfFhxKJyIoSisiLEYvGixGMw4oRjL+JE4y6hxaMtIUZgICABX6JgAl9iIALfIeACnyGgAh8hIAHfYSABn2DgAV+goAEfoKABH6BgAN/gYACf4GAAoCAhhJ4oYQQdZ6CDnScgQ1zloEMcpKBC3OQgQtzi4AJdYqACXeIgAZ4hoAGeoSABHuDgASAgJAdf8OQG3rUjR9zzYsdbsKJGWq4hxdosIUUZqqDEmalgg9noIANaJx/C2qYfwpslH8IgICRGX+8lRl905kfe9KYH3jKlhx1wZIYc7mPFXGzixJwrYcQcKiEDW+kggtwoIAJcJx/CICAlBaAs5kWgM6dHX/UnyB+0J4efcmbG3zClxh6vJIVebaOEnixig94rIYMd6iDCnejgQqAgJMTgamXEoHFnBmC0Z8egtOfH4HQnh2BypsbgMSXF3+/khR+uY4RfbSKDn2vhgx8qoMLgICMEIGhkA+Cu5UVg8uZGoPRnByE0pwchM+bG4PLmBiDxpUVgsGREoK8jQ+Bt4kOgbGGDoCAgw2BmoYMgrGKEITBjxWFy5MXhs+VGIbPlhiHzpYWh8qUFIfGkRKGwY4QhryKEYW2hxKAgHYMgZR4C4OmewyEtX8Phr+EEYfFhxKJyIoSisiLEYvGixGMw4oRjL+JE4y6hxaMtIQZgICBA3iEgQNzh4EFcYmABnKJgAZziIAFdYiABXaHgAR3hoAEeIWAA3iFgAN5hIADeoOAAoCAkAtmkY4NVZyJEk6hhRVPo4IVUaKBFFSggRNXnYESWZuAEVuYgA9dloAOX5OADWKRgAuAgMIXb5G7FWKcqhRaoZkUV6KPFFeiiRNXoIcTWJ6GElmchRFZmoQQW5iDD1yXgg1dlYEMgIDuJXmM5CJ0lcwbb5mzFGuaoRBpmpYPaJmRDmeXjg1nlosMZ5SJC2iThwpokYUJaZCDCICA9yqDhu4nhYrYH4WMvxaEjawQgoygDIGMmQmAi5QIf4qQBn6KjQV9iYoFfYiIBH2IhgSAgNIfh4HNHYyCwRiOg7ITj4OnD46DngyNg5gKjYOUCIyCkQeLgo4GioKLBYmCiQWJgoYFgICmDoSApA2HgKEMiYCcC4qAmAmKgJUIioCSB4qAjwaKgI0GioCLBYmAiQWJgIcEiYCFBICAkAWBgJAEgoCPBIOAjgSEgI0EhYCMBIWAiwSFgIkDhoCIA4aAhwOGgIYDhoCFA4aAgwKAgIcCgYCHAoGAhgKCgIYCgoCGAoOAhQKDgIUCg4CEAoOAhAKEgIMChICDAoSAggKEgIICgICBAnuDgQZ3hIALdoWADHeFgAt4hYALeYWACXqEgAl7g4AIfIOAB3yCgAZ9goAFfoGABICAjQhviokKZI2FDGOQgw5kkYENZpCBDWiQgA1qjYAMbI2ADG6LgApwiYAJcoiACHSGgAeAgLsUbZGxEl+coxRXoZQVVKKLFVSihxVVoIUUVZ6EE1ecgxJYmoIRWZiBEFqWgA9clIANgIDrI3mM3h9ylcgZbZmvE2manhBnmpQPZpmPDmaXjA1mlokMZpSHDGaThQtnkYQKZ5CCCYCA9CmDhuslhYrVHoSMvRWDjaoPgYyfC4CMlwl/i5MHfoqPBn2KjAV8iYkFfIiHBHyIhQSAgM8eh4HMHYuCvxiOg7ESjoOlDo6DnQuNg5cJjIOTCIuCkAeKgo0GiYKKBYmCiAWIgoYEgICkDYSApA2GgKAMiICcComAlwmKgJQIioCRB4qAjwaKgIwFiYCKBYmAiQSJgIcEiICFBICAjwSBgI8EgoCOBIOAjQSEgIwEhICLBIWAigOFgIkDhYCIA4aAhwOGgIYDhoCEAoaAgwKAgIYCgYCGAoGAhgKCgIYCgoCGAoKAhQKDgIUCg4CEAoOAhAKEgIMChICDAoSAggKEgIICgIB/AoiAfwOPgH8Gk4CAB5OAgAeSgIAHj4CABo2AgAWKgIADiICAA4aAgAKFgIABhICAAYCAbwiegHAMt4BzFMmAdxvRgHse0YB+HsuAgBzBgIEYuICBFK6AgRCmgIEMn4CBCZmAgQeAgDkZkIA8GJ2ARhaogFQUroBiE7GAbhGxgHYRsIB8EK2Afw+rgIEOqICCDaWAgwyjgIMKgIAcIoKAICCEgC4choBAFoeAUhCIgGIKiIBvBoiAdwSIgHwEiIB+BIiAgASIgIEFiICBBoCAGyOAgCAhf4AsHH+APhZ/gFEQf4BhCn+AbgZ/gHYDf4B7An+AfgJ/gH8Df4CAA3+AgASAgB0igIAhIH+ALht/gEAVf4BSD3+AYgl/gG8Ff4B3A3+AfAJ/gH4Cf4CAAn+AgAN/gIEDgIAiHX+AJht+gDIXfYBDEnyAVQ18gGUIfIBwBXyAeAR9gHwDfYB/A32AgAN9gIEDfYCCAoCAPw58gEINeIBKDHWAVgp0gGIIdIBsBnWAdAV2gHkEd4B9A3iAfwN5gIACeoCBAnuAggKAgGsEfYBsBHuAbgR5gHEDeIB0A3iAdwN4gHoCeIB8AnmAfQJ6gH4CeoB/AnuAgAJ7gIABgIB/AYWAfwWJgIALioCAC4qAgAyJgIALh4CACYaAgAiEgIAFg4CABIKAgAOBgIACgYCAAYCAdAWRgHYJn4B6DaKAfBCjgH4QoYB/EJyAgBCZgIEOkoCBC46AgQiLgIEGiICABYaAgASAgEEVkoBIFKKAUhOvgF8UuIBsFbyAdRe8gHsXuYCAFrWAgRWwgIMSq4CDD6aAgw2hgIMKgIAhIIOAJh6GgDMaiYBFFIuAVw6MgGYKjYByB42AeQWNgH4FjICABYyAgQWMgIIFjICDBoCAHSKAgCIggIAvHICAQBWAgFMPgIBjCYGAcAWBgHgDgYB8AoGAfwKBgIADgYCBA4GAgQSAgB4hgIAiIICALxuAgEEVf4BTD3+AYwl/gG8Ff4B4A3+AfAJ/gH8Cf4CAAn+AgQN/gIEDgIAiHH+AJht+gDMXfYBEEnyAVQx8gGUIfIBxBX2AeAR9gH0DfYB/A32AgAN9gIEDfoCCAoCAQA18gEINeIBLDHWAVgp0gGIIdIBsBnWAdAV2gHkEd4B9A3iAfwN5gIACeoCBAnuAggKAgGwEfYBsBHuAbgR5gHEDeIB1A3iAeAN4gHoCeIB8AnmAfQJ6gH4CeoB/AnuAgAJ7gIABjoCAC5CAgAyRgIANkYCADZGAgA2QgIANkICADI6AgAuNgIAKi4CACImAgAeHgIAFhoCABMKAgDHFgIAyx4CAMseAgDLHgIEyxoCBMcSAgTDCgIEvv4CBLbuAgSq2gIEmr4CBIaiAgRvVgIE414CCONeAgjjXgII414CCONeAgzfWgIM31YCDN9WAgzbUgIM10oCENNCAhDLNgIUwyoCBMMyAgjHNgIMxzYCDMc6AhDHOgIQxzoCEMc2AhDHNgIQxzYCFMM2AhTDMgIYuy4CHLZuAfxWdgIEWnoCCF56AgxefgIMXn4CDF5+AgxeggIMYoICEF6CAhBehgIQWooCEFqKAhRaAgH0EgYB/BIKAgQWCgIEFg4CCBYOAggWDgIIGg4CCBoOAggaEgIIGhICCB4SAggiFgIMKfIB8An2AfgJ9gH8CfoCAAn6AgAJ+gIECfoCBA36AgQN+gIEDfoCBBH6AgQV/gIEHf4CBCX2AfQF8gH4BfIB/AXyAfwF8gIABfICAAXyAgAF9gIEBfYCBAn2AgQJ9gIEDfYCBBXyAgQZ+gH8BfoB/AX2AfwF9gH8BfYCAAX2AgAF9gIABfYCAAX2AgAJ9gIECfYCBAn2AgQN9gIIDhoCACYqAgAyJgIANioCADomAgA2HgIAMiYCADoaAgAqFgIAHhYCAB4OAgAWCgIADgYCAApuAgBWggIAXoYCAGqJ/gBuhgIAYoICAGqCAgRicgIEVmICBEZSBgQ+QgIAPjICBComAgQfVgH8614CAOdaAgTjWgIE314CCOtaAgTjWgIQ51ICDN9KAgzPTgIU3z4CBM8qAgy/HgIUwy4CBMcyAgjHNgIIxzYCDMc2AgzHOgIQxzYCEMM2AhDHNgIUxzYCFMM2AhS/MgIYuy4CHLJuAfxWdgIEWnoCCF56AgxefgIMXn4CDF5+AgxeggIMYoICEGKCAhBehgIQWooCFFqOAhRSAgH0EgYB/BIKAgQWCgIEFg4CCBYOAggWDgIIGg4CCBoOAggaEgIIGhICCBoSAggiFgIMKfIB8An2AfgJ9gH8CfoCAAn6AgAJ+gIECfoCBAn6AgQN+gIEDfoCBBH6AgQV/gIEGf4CBCH2AfQF9gH4BfIB/AXyAfwF8gIABfICAAX2AgAF9gIEBfYCBAn2AgQJ9gIEDfYCBBHyAgQV+gH8BfoB/AX2AfwF9gH8BfYCAAX2AgAF9gIABfYCAAX2AgAJ9gIECfYCBAn2AgQN9gIID";

// src/core/columns.js
var columnBytes = columns ? Uint8Array.from(atob(packedColumns), (c) => c.charCodeAt(0)) : null;
var mix = (x, y, t) => x + (y - x) * t;
function shelter(map, x, z) {
  if (!map?.soil) return 0;
  const n = map.n, s = map.soil;
  const u = Math.max(0, Math.min(n - 1, x / map.cell - 0.5)), v = Math.max(0, Math.min(n - 1, z / map.cell - 0.5));
  const i = Math.min(n - 2, u | 0), j = Math.min(n - 2, v | 0);
  const a = 4 * (i + j * n) + 3, b = a + 4 * n;
  const cover = mix(mix(s[a], s[a + 4], u - i), mix(s[b], s[b + 4], u - i), v - j);
  return Math.min(1, Math.max(0, cover * 1.5));
}
function columnCover(u, base, map, whirls, streams, b) {
  for (let i = 0; i < 4; i++) {
    const w = 4 * i, k = 8 * i;
    u[base + i] = whirls?.[w + 3] > 0 ? shelter(map, whirls[w], whirls[w + 1]) : 0;
    u[base + 4 + i] = streams[k + 3] > 0 ? shelter(map, streams[k], streams[k + 1]) : 0;
  }
  for (let i = 0; i < 8; i++) {
    const k = 12 * i;
    u[base + 8 + i] = b[k + 3] === 4 ? shelter(map, b[k], b[k + 1]) : 0;
  }
}
function readColumn(out, mode, x, y, cover, src = columnBytes) {
  const u = Math.min(12, Math.max(0, 10 * x));
  const v = 8 * Math.sqrt(Math.min(1, Math.max(0, y / 2.4)));
  const i = Math.min(11, u | 0), j = Math.min(7, v | 0);
  let at = 4 * (mode * 234 + j * 13 + i);
  for (let c = 0; c < 4; c++, at++) {
    const a = mix(mix(src[at], src[at + 4], u - i), mix(src[at + 52], src[at + 56], u - i), v - j);
    const b = at + 468;
    const e = mix(mix(src[b], src[b + 4], u - i), mix(src[b + 52], src[b + 56], u - i), v - j);
    const f = mix(a, e, cover);
    out[c] = c === 3 ? f / 255 : (f - 128) / 88;
  }
  return out;
}

// src/game/traveller.js
var sat2 = (x) => Math.max(0, Math.min(1, x));
var smooth = (a, b, x) => {
  const t = sat2((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
var { sin, cos, min, max, sqrt } = Math;
var STRIDE = 97;
var COUNT = 24;
var PALETTE_OFFSET = 28;
var TRAVELLER_FLOATS = PALETTE_OFFSET + 16 * COUNT;
var GESTURES = [
  [1.12, 0.1, 0.42, 1.18, 0.08, 0.37, 0.06, 0.41, 0.9, 1],
  // Wind
  [0.16, 0.3, 0.72, 1.16, 0.06, 0.51, -0.28, 1, 0.24, 0.035],
  // Fire
  [0.65, 0.65, 0.76, 1.22, 0.5, 0.2, -0.16, 0.075, 0.5, 1],
  // Water
  [0.75, -0.04, 0.8, 0.75, -0.04, 0.8, 0, 0.55, 0.21, 1],
  // Gravity
  [1.33, 0.18, 0.24, 0.15, 0.44, 0.7, 0.24, 0.4, 0.8, 1],
  // Ice
  [2.04, 0.62, 0.35, 2.31, 0.44, 0.32, 0, 0.67, 0.77, 1],
  // Storm
  [0.52, 1.02, 0.28, 0.52, 1.02, 0.28, 0, 0.7, 0.94, 0.97],
  // Mist
  [0.62, 0.48, 1, 0.62, 0.48, 1, 0, 0.27, 1, 0.26],
  // Bloom
  [0.03, 0.31, 0.73, 1.71, 0.16, 0.33, -0.28, 1, 0.68, 0.18],
  // Time
  [1.36, 0.56, 0.24, 1.39, 0.56, 0.26, 0.04, 0.35, 0.33, 1],
  // Space
  null,
  [0.81, 0.47, 0.91, 1.62, 0.2, 0.38, -0.16, 1, 0.61, 0.19]
  // Light
];
function quaternion(p, i, x = 0, y = 0, z = 0) {
  const cx = cos(x * 0.5), sx = sin(x * 0.5), cy = cos(y * 0.5), sy = sin(y * 0.5), cz = cos(z * 0.5), sz = sin(z * 0.5);
  const k = 1 + 4 * i;
  p[k] = cy * sx * cz + sy * cx * sz;
  p[k + 1] = sy * cx * cz - cy * sx * sz;
  p[k + 2] = cy * cx * sz - sy * sx * cz;
  p[k + 3] = cy * cx * cz + sy * sx * sz;
}
function blend(a, i, b, j, t) {
  const d = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3];
  const u = 1 - t, v = d < 0 ? -t : t;
  const x = u * a[i] + v * b[j], y = u * a[i + 1] + v * b[j + 1], z = u * a[i + 2] + v * b[j + 2], w = u * a[i + 3] + v * b[j + 3];
  const inv = 1 / sqrt(x * x + y * y + z * z + w * w);
  a[i] = x * inv;
  a[i + 1] = y * inv;
  a[i + 2] = z * inv;
  a[i + 3] = w * inv;
}
function sample(c, phase, out) {
  const q2 = sat2(phase) * (c.frames - 1), lo = Math.floor(q2), a = lo * STRIDE, b = min(lo + 1, c.frames - 1) * STRIDE, t = q2 - lo;
  const src = c.data;
  out[0] = src[a] * (1 - t) + src[b] * t;
  for (let i = 1; i < STRIDE; i += 4) {
    out[i] = src[a + i];
    out[i + 1] = src[a + i + 1];
    out[i + 2] = src[a + i + 2];
    out[i + 3] = src[a + i + 3];
    blend(out, i, src, b + i, t);
  }
}
function blendAll(p, target, t) {
  p[0] += (target[0] - p[0]) * t;
  for (let i = 1; i < STRIDE; i += 4) blend(p, i, target, i, t);
}
function overlay(p, t, i, amount) {
  const k = 1 + 4 * i;
  blend(p, k, t, k, sat2(amount));
}
function resetPose(out) {
  out.fill(0);
  for (let i = 4; i < STRIDE; i += 4) out[i] = 1;
}
function soar(p, player, fu, clock, liftOff, flight) {
  resetPose(p);
  const speed = player.airSpeed || player.speed || 0;
  const glide = pilot ? flight.glide : smooth(1.2, 19, speed), fast = fu[17], bank = fu[18];
  const bob = sin(clock * 2.35), sweep = sin(clock * 2.35 - 0.82);
  const climb = pilot ? flight.climb : Math.atan2(player.vy || 0, max(8, player.speed || 0));
  const pitch = -0.065 - glide * (0.93 + 0.28 * fast) + climb * 0.58;
  p[0] = 1.105 + 0.054 * bob * (1 - glide) + 0.065 * liftOff;
  quaternion(p, 0, pitch, bank * 0.1, -bank * 0.95);
  quaternion(p, 9, -0.045 * glide, 0.075 + 0.066 * sweep, 0);
  quaternion(p, 11, 0.08 * glide, -0.18 * glide + 0.045 * bob, 0.14 * bank);
  quaternion(p, 16, 0.3 * glide - 0.2 * climb, 0.08 * bank, 0.13 * bank);
  quaternion(p, 17, 0.43 * glide - 0.25 * climb - 0.04 * bob, 0.12 * glide, 0.21 * bank);
  quaternion(p, 1, (0.39 + 0.54 * liftOff) * (1 - glide) + 0.04 * sweep, 0, 0.095 * glide);
  quaternion(p, 2, -0.78 + 0.66 * glide - 0.22 * liftOff + 0.075 * bob);
  quaternion(p, 3, -0.17 - 0.24 * glide);
  quaternion(p, 5, -0.1 + 0.055 * bob, 0, -0.085 * glide);
  quaternion(p, 6, -0.27 + 0.15 * glide + 0.035 * sweep);
  quaternion(p, 7, -0.12 - 0.26 * glide);
  if (pilot) {
    const spread = 0.22 + 0.34 * liftOff + glide * (0.74 - 0.6 * fast);
    const trail = glide * (0.31 + 0.055 * fast);
    for (let side2 = -1; side2 <= 1; side2 += 2) {
      const shoulder = side2 < 0 ? 12 : 20;
      const steer = side2 * bank;
      quaternion(p, shoulder, 0, side2 * (0.035 + trail * 0.16), side2 * (0.08 * spread + 0.045 * steer));
      quaternion(
        p,
        shoulder + 1,
        0.035 - trail + 0.038 * sweep + 0.11 * steer,
        side2 * (0.06 + 0.12 * glide),
        side2 * (spread - 0.46 + 0.19 * steer + 0.022 * bob)
      );
      quaternion(p, shoulder + 2, 0.29 - 0.16 * glide + 0.045 * sweep + 0.06 * steer, 0, -side2 * 0.07);
      quaternion(p, shoulder + 3, -0.055 + 0.028 * glide, side2 * (0.06 + 0.1 * glide), side2 * 0.025);
    }
    return;
  }
  const wide = (0.65 * glide + 0.36 * liftOff) * (1 - 0.74 * fast);
  quaternion(p, 13, 0.2 + (2.23 + 0.28 * fast) * glide + 0.06 * bob, -0.18 * glide, -0.07 - wide - 0.22 * bank);
  quaternion(p, 14, 0.32 - 0.17 * glide + 0.08 * sweep, 0, 0.13);
  quaternion(p, 15, 0.12 + 0.09 * bob, -0.14, 0.04);
  quaternion(p, 21, -0.27 - 0.18 * glide + 0.09 * sweep, 0.12, 0.13 + wide - 0.21 * bank);
  quaternion(p, 22, 0.39 - 0.22 * glide + 0.06 * bob, 0, -0.13);
  quaternion(p, 23, -0.08, 0.15, 0.09);
}
var TravellerMotion = class {
  constructor(meta, bytes, offset) {
    this.parent = meta.parents;
    this.bind = new Float32Array(meta.joints);
    this.clips = {};
    for (const [name, c] of Object.entries(meta.clips)) {
      this.clips[name] = { frames: c.frames, duration: c.duration, data: new Float32Array(bytes, offset + c.offset, c.frames * STRIDE).slice() };
    }
    this.pose = new Float32Array(STRIDE);
    this.temp = new Float32Array(STRIDE);
    this.global = new Float32Array(COUNT * 4);
    this.joints = new Float32Array(COUNT * 3);
    this.reset();
  }
  reset() {
    this.glide = 0;
    this.climb = 0;
    this.time = 0;
    this.cycle = 0;
    this.speed = 0;
    this.air = 0;
    this.take = 0;
    this.landing = 2;
    this.force = 0;
    this.action = -1;
    this.press = 0;
    this.weight = 0;
    this.release = 1;
    this.held = false;
    this.charge = 0;
    this.previousFly = false;
    this.previousGround = true;
  }
  step(dt, pl, fu, world, cam, u, palm = null) {
    dt = min(0.1, max(0, dt));
    const c = this.clips, p = this.pose, q2 = this.temp;
    this.time += dt;
    const speed = pl.speed || 0;
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt * 12));
    const run = smooth(2.45, 4.5, this.speed), sprint = smooth(5.1, 7.6, this.speed);
    const length = (2.05 + run * 0.99) * (1 - sprint) + 3.73 * sprint;
    this.cycle = (this.cycle + dt * min(speed, 9.5) / length) % 1;
    sample(c.Idle, this.time / c.Idle.duration % 1, p);
    const walk = smooth(0.04, 1.25, this.speed);
    if (walk > 0) {
      sample(c.Walk, this.cycle, q2);
      blendAll(p, q2, walk);
      if (run > 0) {
        sample(c.Run, this.cycle, q2);
        blendAll(p, q2, run);
      }
      if (sprint > 0) {
        sample(c.Sprint, this.cycle, q2);
        blendAll(p, q2, sprint);
      }
    }
    if (pl.flying && !this.previousFly) this.take = 0;
    this.previousFly = pl.flying;
    this.take += dt;
    if (!pl.onGround && !pl.flying && !pl.swimming) {
      this.air += dt;
      const jump = 0.28 + 0.33 * sat2((5.4 - (pl.vy || 0)) / 10.8);
      sample(c.Jump, jump, q2);
      q2[0] = min(1.04, q2[0]);
      blendAll(p, q2, smooth(0, 0.1, this.air));
    } else this.air = 0;
    if (pl.landed > 1.9 && !this.previousGround) {
      this.landing = 0;
      this.force = sat2((pl.landed - 1.6) / 9);
    }
    this.previousGround = pl.onGround;
    this.landing += dt;
    if (this.landing < 0.89 && pl.onGround) {
      sample(c.Landing, (39 + min(1, this.landing / 0.89) * 44) / (c.Landing.frames - 1), q2);
      q2[0] = min(q2[0], 1.08);
      blendAll(p, q2, this.force * smooth(0, 0.095, this.landing) * (1 - smooth(0.32, 0.89, this.landing)) * (1 - 0.52 * run));
    }
    const fly = sat2(pl.flyBlend || 0);
    if (fly > 0) {
      if (pilot) {
        const follow = 1 - Math.exp(-dt * 8.5);
        this.glide += (smooth(1.2, 19, speed) - this.glide) * follow;
        this.climb += (Math.atan2(pl.vy || 0, max(8, speed)) * this.glide - this.climb) * follow;
      }
      soar(q2, pl, fu, this.time, 1 - smooth(0.1, 0.86, this.take), this);
      blendAll(p, q2, smooth(0, 1, fly));
    } else this.glide = this.climb = 0;
    this.gesture(dt, world, cam, pl, fu, u);
    if (palm) {
      const amount = palm[3] * sat2(fu[8] * 2);
      quaternion(q2, 11, 0, palm[4], 0);
      overlay(p, q2, 11, amount);
      if (palm[5]) {
        const s = sin(palm[5] * 0.5), c2 = cos(palm[5] * 0.5);
        const x = p[1], y = p[2], z = p[3], w = p[4];
        p[1] = c2 * x + s * z;
        p[2] = c2 * y + s * w;
        p[3] = c2 * z - s * x;
        p[4] = c2 * w - s * y;
      }
    }
    this.skeleton(u, palm, fu);
    u[0] = pl.x;
    u[1] = pl.y;
    u[2] = pl.z;
    u[3] = pl.yaw;
    u[4] = fu[12];
    u[5] = fu[13];
    u[6] = fu[14];
    u[7] = fu[15];
    u[8] = this.time;
    u[9] = fly;
    u[10] = fu[18];
    u[11] = 0;
    const j = this.joints;
    u[12] = j[45];
    u[13] = j[46];
    u[14] = j[47];
    u[16] = j[69];
    u[17] = j[70];
    u[18] = j[71];
    if (pilot) {
      for (let hand = 15; hand <= 23; hand += 8) {
        const b = hand * 3, m = PALETTE_OFFSET + 16 * hand, i = hand === 15 ? 12 : 16;
        const x = (this.bind[b] - this.bind[b - 3]) * 0.31;
        const y = (this.bind[b + 1] - this.bind[b - 2]) * 0.31;
        const z = (this.bind[b + 2] - this.bind[b - 1]) * 0.31;
        for (let k = 0; k < 3; k++) u[i + k] += u[m + k] * x + u[m + k + 4] * y + u[m + k + 8] * z;
      }
    }
    u[24] = this.charge;
    u[25] = smooth(0, 0.43, this.release);
    u[26] = this.action;
    u[27] = fly * smooth(13, 41, pl.airSpeed || 0);
  }
  gesture(dt, world, cam, pl, fu, u) {
    const a = world.castKind ?? -1, tap = world.castTap ?? -1;
    const held = !!GESTURES[a], pulse = !!GESTURES[tap];
    if (held || pulse) {
      const kind = held ? a : tap;
      if (kind !== this.action || !this.held) {
        this.press = 0;
        this.weight = min(this.weight, 0.32);
        this.charge = 0;
      }
      this.action = kind;
      this.press += dt;
      this.release = 0;
      this.weight = min(1, this.weight + dt * 7.6);
      if (pulse) {
        this.weight = max(this.weight, 0.9);
        this.press = 0.22;
      }
    } else {
      this.release += dt;
      this.weight *= Math.exp(-dt * (this.release < 0.13 ? 1.8 : 8.4));
      if (this.weight < 4e-3) {
        this.action = -1;
        this.weight = 0;
      }
    }
    this.held = held;
    u[15] = 0;
    u[19] = 0;
    u[20] = u[21] = u[22] = u[23] = 0;
    if (this.action < 0 || fu[8] > 0.01) return;
    const style = GESTURES[this.action], t = this.temp, p = this.pose;
    this.charge += ((held ? sat2(world.castCharge || 0) : 0) - this.charge) * min(1, dt * (held ? 9 : 4));
    const w = this.weight, strength = this.charge, undulate = sin(this.time * 3.8);
    const lift = 0.09 * undulate + 0.18 * strength, attack = 1 - smooth(0.01, 0.21, this.press);
    const push = (held ? 0 : 1 - smooth(0, 0.18, this.release)) * 0.25;
    const view = cam.yaw - pl.yaw, twist = max(-0.67, min(0.67, -Math.atan2(sin(view), cos(view)))) + style[6];
    const up = max(-0.54, min(0.78, -cam.pitch)) + (pilot ? this.glide * (0.94 + 0.25 * fu[17] - 0.54 * this.climb) : 0.88) * fu[7];
    quaternion(t, 11, -0.07 * strength - push * 0.36, twist, 0.045 * undulate);
    overlay(p, t, 11, w * 0.8);
    quaternion(t, 17, 0.11 + up * 0.38, -style[6] * 0.78, 0);
    overlay(p, t, 17, w * 0.72);
    for (let side2 = -1; side2 <= 1; side2 += 2) {
      const i = side2 < 0 ? 13 : 21, k = side2 < 0 ? 0 : 3, reach2 = style[k];
      const effort = smooth(0.1, 0.94, reach2);
      quaternion(t, i, reach2 + effort * (up + lift + push - 0.66 * attack), -0.2 * side2 * effort, side2 * (style[k + 1] - 0.43 + 0.14 * attack));
      quaternion(t, i + 1, style[k + 2] + 0.66 * attack - push, 0, -side2 * 0.1);
      quaternion(t, i + 2, (pilot ? -0.16 : -0.31) * effort, side2 * 0.17, side2 * 0.06);
      overlay(p, t, i, w);
      overlay(p, t, i + 1, w);
      overlay(p, t, i + 2, w);
      u[side2 < 0 ? 15 : 19] = w * max(0.14, effort) * (0.72 + strength * 0.45 + push * 2);
    }
    u[20] = style[7];
    u[21] = style[8];
    u[22] = style[9];
    u[23] = w;
  }
  // Retarget the original carry animation in shoulder space. Reach with a bent elbow.
  // A small residual goes to the prop so the mesh never has to stretch to match another rig.
  reach(palm, u, amount) {
    const p = this.pose, q2 = this.temp, j = this.joints, bind = this.bind;
    const x = palm[0] - j[63], y = palm[1] - j[64], z = palm[2] - j[65], r = PALETTE_OFFSET + 20 * 16;
    const X = u[r] * x + u[r + 1] * y + u[r + 2] * z, Y = u[r + 4] * x + u[r + 5] * y + u[r + 6] * z, Z = u[r + 8] * x + u[r + 9] * y + u[r + 10] * z;
    const dist = Math.hypot(X, Y, Z), bend = 0.12 + 1.52 * (1 - smooth(0.25, 0.59, dist));
    quaternion(q2, 22, bend);
    quaternion(q2, 23);
    const vy = (bind[70] - bind[67]) * 1.34, vz = (bind[71] - bind[68]) * 1.34;
    const a = bind[66] - bind[63] + (bind[69] - bind[66]) * 1.34;
    const b = bind[67] - bind[64] + vy * cos(bend) - vz * sin(bend);
    const c = bind[68] - bind[65] + vy * sin(bend) + vz * cos(bend);
    const i = 1 + 21 * 4;
    q2[i] = b * Z - c * Y;
    q2[i + 1] = c * X - a * Z;
    q2[i + 2] = a * Y - b * X;
    q2[i + 3] = Math.hypot(a, b, c) * dist + a * X + b * Y + c * Z;
    const len = Math.hypot(q2[i], q2[i + 1], q2[i + 2], q2[i + 3]);
    if (len < 1e-6) quaternion(q2, 21, Math.PI);
    else for (let k = 0; k < 4; k++) q2[i + k] /= len;
    for (let k = 21; k <= 23; k++) overlay(p, q2, k, amount);
  }
  skeleton(u, palm, fu) {
    const p = this.pose, g = this.global, bind = this.bind, j = this.joints;
    for (let b = 0; b < COUNT; b++) {
      const parent = this.parent[b], k = b * 4, i = b * 3, m = PALETTE_OFFSET + b * 16;
      let x = p[k + 1], y = p[k + 2], z = p[k + 3], w = p[k + 4];
      if (parent < 0) {
        j[i] = 0;
        j[i + 1] = p[0];
        j[i + 2] = 0;
      } else {
        const a = parent * 4, r = PALETTE_OFFSET + parent * 16;
        const dx = bind[i], dy = bind[i + 1], dz = bind[i + 2];
        j[i] = u[r] * dx + u[r + 4] * dy + u[r + 8] * dz + u[r + 12];
        j[i + 1] = u[r + 1] * dx + u[r + 5] * dy + u[r + 9] * dz + u[r + 13];
        j[i + 2] = u[r + 2] * dx + u[r + 6] * dy + u[r + 10] * dz + u[r + 14];
        if (b === 21 && palm) {
          this.reach(palm, u, palm[3] * sat2(fu[8] * 2));
          x = p[k + 1];
          y = p[k + 2];
          z = p[k + 3];
          w = p[k + 4];
        }
        const X = g[a], Y = g[a + 1], Z = g[a + 2], W = g[a + 3];
        const xx = W * x + X * w + Y * z - Z * y, yy = W * y + Y * w + Z * x - X * z, zz = W * z + Z * w + X * y - Y * x;
        w = W * w - X * x - Y * y - Z * z;
        x = xx;
        y = yy;
        z = zz;
      }
      g[k] = x;
      g[k + 1] = y;
      g[k + 2] = z;
      g[k + 3] = w;
      u[m] = 1 - 2 * (y * y + z * z);
      u[m + 1] = 2 * (x * y + w * z);
      u[m + 2] = 2 * (x * z - w * y);
      u[m + 3] = 0;
      u[m + 4] = 2 * (x * y - w * z);
      u[m + 5] = 1 - 2 * (x * x + z * z);
      u[m + 6] = 2 * (y * z + w * x);
      u[m + 7] = 0;
      u[m + 8] = 2 * (x * z + w * y);
      u[m + 9] = 2 * (y * z - w * x);
      u[m + 10] = 1 - 2 * (x * x + y * y);
      u[m + 11] = 0;
      for (let l = 0; l < 3; l++) u[m + 12 + l] = j[i + l] - u[m + l] * bind[i] - u[m + 4 + l] * bind[i + 1] - u[m + 8 + l] * bind[i + 2];
      u[m + 15] = 1;
    }
    if (palm) for (let k = 0; k < 3; k++) fu[20 + k] = palm[3] * (j[69 + k] + 0.34 * (j[69 + k] - j[66 + k]) - palm[k]);
  }
};

// src/core/fluid.js
function fluidSlices(bytes) {
  if (!bytes || bytes.byteLength < 96) return null;
  const h = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (h.getUint32(0, true) !== 1481002306 || h.getUint32(4, true) !== 1 || h.getUint32(12, true) !== 1024 || h.getUint32(16, true) !== 4 || h.getUint32(20, true) !== 8 || h.getUint32(24, true) !== 64) return null;
  const slices = [];
  let offset = 96;
  for (let i = 0; i < 8; i++) {
    const size = h.getUint32(64 + 4 * i, true);
    if (size < 12 || offset + size > bytes.length || h.getUint32(offset, true) !== 1179011410 || h.getUint32(offset + 8, true) !== 1346520407) return null;
    slices.push(bytes.subarray(offset, offset + size));
    offset += size;
  }
  return offset === bytes.length ? slices : null;
}
var fluidUrl = "./assets/aaa/fluidfx_v2.bin";

// src/core/orbit.js
var section = new Float32Array(4);
function spinWord(phase, i, whirls, dt, kind, roof) {
  const speed = whirls[4 * i + 3], r = whirls[4 * i + 2];
  if (speed <= 0) {
    phase[i] = 0;
    return kind;
  }
  const turns = clamp(speed / Math.max(0.7 * Math.PI * r, 1), 0.07, 1.53);
  phase[i] = (phase[i] + turns * dt) % 1;
  return kind + (Math.round(clamp(roof, 0, 1) * 32) + phase[i]) / 64;
}
function columnAir(sources, x, z, height, out, map = null) {
  out.fill(0);
  if (!sources) return out;
  for (let j = 0; j < 16; j += 4) {
    const speed = sources[j + 3], R = sources[j + 2];
    if (!(speed > 0 && R > 0)) continue;
    const dx = x - sources[j], dz = z - sources[j + 1], r2 = dx * dx + dz * dz;
    if (r2 >= 1.3225 * R * R) continue;
    const d = Math.sqrt(r2), t = clamp(height / clamp(2.6 * R, 16, 260), 0, 1.2);
    const f = (1 - smoothstep(0.5, 1, d / (1.15 * R))) * (1 - smoothstep(0.83, 1.2, t));
    const grip = f * smoothstep(2, 14, speed);
    if (grip > out[6]) {
      out[4] = dx;
      out[5] = dz;
      out[6] = grip;
    }
    const ring = R * (0.192 + 0.47 * t);
    let tangent = Math.min(11 * d, speed * Math.min(d / Math.max(0.3, ring), ring / Math.max(0.3, d)));
    let radial = clamp((ring - d) * 4, -speed * 0.72, speed * 0.57);
    let rise = speed * 0.35 * (1 - 0.69 * smoothstep(0.46, 1.04, t));
    if (columns) {
      const a = readColumn(section, 0, d / Math.max(0.1, R), height / Math.max(0.1, R), shelter(map, sources[j], sources[j + 1]));
      tangent += 0.29 * (Math.min(11 * d, speed * Math.max(0, a[1])) - tangent);
      radial += clamp(a[0] * speed, -3, 3) * 0.55;
      rise += 0.36 * smoothstep(0.04, 0.29, t) * (speed * clamp(a[2], -0.05, 0.55) - rise);
    }
    const m = f / Math.max(0.08, d);
    out[0] += (dx * radial - dz * tangent) * m;
    out[1] += (dz * radial + dx * tangent) * m;
    out[2] += rise * f;
    out[3] += f;
  }
  return out;
}
function carryArc(out, dx, dz, vx, vz, dt, grip) {
  const x = vx * dt, z = vz * dt, D = Math.max(25e-4, dx * dx + dz * dz);
  const h = clamp(0.5 * (dx * z - dz * x) / D, -0.65, 0.65);
  const s = 2 * h / (1 + h * h), c = 1 - h * s;
  const radial = Math.max(0.04, 1 + (dx * x + dz * z) / D);
  out[0] = x + grip * ((dx * c - dz * s) * radial - dx - x);
  out[1] = z + grip * ((dz * c + dx * s) * radial - dz - z);
  out[2] = vx + grip * (vx * c - vz * s - vx);
  out[3] = vz + grip * (vz * c + vx * s - vz);
  return out;
}

// src/core/wake.js
var MAX_WAKES = 48;
var STRIDE2 = 12;
var GROUND = 0;
var VAPOUR = 1;
var SPRAY = 2;
var LIFT = 3;
var clamp3 = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi));
var WindWake = class {
  constructor(map, sim = null, extra = 0) {
    this.map = map;
    this.sim = sim;
    this.snow = map.meta.id === "snow";
    this.desert = map.meta.id === "desert";
    this.wind = new Float32Array(2);
    this.column = new Float32Array(7);
    this.pressure = new Float32Array(4);
    this.gravity = new Float32Array(6);
    this.arc = new Float32Array(4);
    this.data = new Float32Array(4 + STRIDE2 * MAX_WAKES + extra);
    this.puffs = Array.from({ length: MAX_WAKES }, () => ({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 0,
      size: 0,
      alpha: 0,
      spin: 0,
      kind: 0,
      side: 0
    }));
    this.reset();
  }
  reset() {
    this.count = this.next = this.air = this.skirt = this.power = 0;
    this.seed = 1831565813;
    for (const puff of this.puffs) puff.life = 0;
    this.lastX = this.lastY = this.lastZ = NaN;
  }
  shift(dx, dz) {
    for (const puff of this.puffs) {
      puff.x -= dx;
      puff.z -= dz;
    }
    this.lastX -= dx;
    this.lastZ -= dz;
  }
  random() {
    this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0;
    return this.seed / 4294967296;
  }
  emit(x, y, z, vx, vy, vz, life, size, opacity, kind, side2 = 0) {
    const puff = this.puffs[this.next];
    this.next = (this.next + 1) % MAX_WAKES;
    puff.x = x;
    puff.y = y;
    puff.z = z;
    puff.vx = vx;
    puff.vy = vy;
    puff.vz = vz;
    puff.life = life;
    puff.age = 0;
    puff.size = size;
    puff.alpha = opacity;
    puff.kind = kind;
    puff.side = side2;
    puff.spin = (this.random() - 0.5) * 0.78;
  }
  // Sample ground cover once at birth. Loose material over water becomes spray.
  ground(x, z, vx, vz, up, radius, opacity, lift = false) {
    const m = this.map;
    if (!m.inside(x, z, 1)) return;
    const water = this.sim?.coverFresh ? m._coarse(this.sim.coverWater, this.sim.coverN, x, z) : m._bilinear(m.layers, x, z, 4, 3);
    const wet = water > 0.12 && !this.snow;
    const y = m.solidAt(x, z) + (wet ? water : 0);
    const canopy = m._bilinear(m.soil, x, z, 4, 3);
    const opacityHere = opacity * (1 - 0.55 * clamp3(canopy));
    this.emit(
      x,
      y + radius * 0.13,
      z,
      vx,
      up,
      vz,
      lift ? 1.65 : 1.1 + this.random() * 0.82,
      radius,
      opacityHere,
      wet ? SPRAY : lift ? LIFT : GROUND
    );
  }
  // Follow an actual stream, funnel, or force ring. Only the closest
  // energetic source within the active area gets extra resolved spray.
  source(p, whirls, streams, rings) {
    let best = 0, wx = 0, wz = 0, r = 0, speed = 0, mode = 0, dirX = 0, dirZ = 0;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const src = j === 0 ? whirls : j === 1 ? streams : rings;
      if (!src) continue;
      const k = i * (j === 1 ? 8 : 4), s = src[k + 3] * (j === 2 ? 34 : 1);
      if (!(s > 5)) continue;
      const x = src[k], z = src[k + 1], rad = src[k + 2];
      const range = Math.hypot(x - p.x, z - p.z);
      if (range > 140 + Math.min(120, rad) || rad < 0.4) continue;
      const w2 = Math.min(s, 60) / (range + 12);
      if (w2 > best) {
        best = w2;
        wx = x;
        wz = z;
        r = Math.min(85, rad);
        speed = Math.min(s, 44);
        mode = j;
        if (j === 1) {
          dirX = src[k + 4];
          dirZ = src[k + 5];
        }
      }
    }
    const field = this.gravity;
    if (columns && field[3] > 0) {
      const range = Math.hypot(field[0] - p.x, field[1] - p.z);
      if (range < 140 + field[2] && field[3] / (range + 12) > best) {
        wx = field[0];
        wz = field[1];
        r = Math.min(85, field[2]);
        speed = field[3];
        mode = 3;
        best = 1;
      }
    }
    if (!best) return;
    const a = this.random() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    const w = clamp3(speed / 30, 0.25, 1.3);
    if (mode === 3) {
      const pull = field[4] === 2;
      const radius = r * (pull ? 0.58 + this.random() * 0.38 : 0.22 + this.random() * 0.47);
      const radial = speed * (pull ? -0.27 : field[4] === 0 ? -0.08 : 0.24);
      const turn = pull ? speed * 0.19 : 0;
      this.ground(
        wx + dx * radius,
        wz + dz * radius,
        dx * radial - dz * turn,
        dz * radial + dx * turn,
        (field[4] === 1 ? 1.2 : 3.2) * w,
        clamp3(0.16 * r, 0.75, 3),
        0.38 * w,
        true
      );
    } else if (mode === 1) {
      const length = Math.max(0.01, Math.hypot(dirX, dirZ));
      const along = (this.random() - 0.6) * 1.52 * r, across = (this.random() - 0.5) * r;
      this.ground(
        wx + (dirX * along - dirZ * across) / length,
        wz + (dirZ * along + dirX * across) / length,
        dirX * speed * 0.6 / length,
        dirZ * speed * 0.6 / length,
        1.3 * w,
        clamp3(0.3 * r, 1.25, 4.8),
        0.66 * w
      );
    } else if (mode === 0) {
      const ring = r * (0.21 + this.random() * 0.45);
      this.ground(
        wx + dx * ring,
        wz + dz * ring,
        -dz * speed * 0.35,
        dx * speed * 0.35,
        1.85 * w,
        clamp3(r * (0.38 + 0.17 * this.random()), 1.6, 6),
        0.59 * w,
        true
      );
    } else {
      this.ground(wx + r * dx, wz + r * dz, dx * speed * 0.42, dz * speed * 0.42, 1.9 * w, clamp3(r * 0.21, 1.1, 4.8), 0.73 * w);
    }
  }
  advance(a, dt, breeze, whirls) {
    const aloft = a.kind === VAPOUR;
    let wx = breeze[0], wz = breeze[1];
    if (aloft && this.valley) {
      const v = this.valley.plume;
      this.valley.windAt(v, a.x, a.z, a.y - this.map.solidAt(a.x, a.z), breeze, this.squall, this.sim.worldPos);
      wx = v[0];
      wz = v[1];
      a.vy += (v[2] - a.vy) * (1 - Math.exp(-1.65 * dt));
      a.spin += v[3] * dt * (a.side < 0 ? -1 : 1);
    }
    if (!aloft && this.sim?.coverFresh) {
      this.sim.windAt(a.x, a.z, this.wind);
      wx = 0.25 * wx + 0.75 * this.wind[0];
      wz = 0.25 * wz + 0.75 * this.wind[1];
    }
    const floor = aloft && !columns ? -Infinity : this.map.solidAt(a.x, a.z);
    let pull = 0;
    if (whirls && (!aloft || columns) && orbit) {
      const col = columnAir(whirls, a.x, a.z, a.y - floor, this.column, this.map);
      pull = col[6];
      if (pull > 0) {
        wx = wx * (1 - 0.87 * pull) + col[0];
        wz = wz * (1 - 0.87 * pull) + col[1];
        a.vy += (col[2] - a.vy) * pull * (1 - Math.exp(-6 * dt));
        a.spin += dt * 1.4 * pull;
      }
    } else if (whirls && !aloft) for (let i = 0; i < 16; i += 4) {
      const s = whirls[i + 3], r = whirls[i + 2];
      if (s <= 0 || r <= 0) continue;
      const dx = a.x - whirls[i], dz = a.z - whirls[i + 1];
      const d = Math.hypot(dx, dz);
      if (d >= r * 1.15) continue;
      const edge = clamp3(2 - 2 * d / (r * 1.15));
      const f = edge * edge * (3 - 2 * edge);
      const h = clamp3((a.y - floor) / clamp3(r * 2.6, 16, 260), 0, 1.2);
      const ring = r * 0.33 * (0.5 + 2.1 * h);
      const speed = Math.min(s, 45);
      const turn = speed * Math.min(d / Math.max(ring, 0.3), ring / Math.max(d, 0.3));
      const radial = clamp3((ring - d) * 3, -speed * 0.7, speed * 0.7);
      if (a.kind === LIFT && d > 0.05) {
        const angle = turn * dt / Math.max(d, 0.3);
        const scale = Math.max(0.01, d + radial * dt) / d;
        const c = scale * Math.cos(angle), sine = scale * Math.sin(angle);
        wx = wx * (1 - 0.9 * f) + f * ((c - 1) * dx - sine * dz) / dt;
        wz = wz * (1 - 0.9 * f) + f * ((c - 1) * dz + sine * dx) / dt;
      } else {
        const weight = f / Math.max(0.2, d);
        wx += (dx * radial - dz * turn) * weight;
        wz += (dz * radial + dx * turn) * weight;
      }
      const lift = speed * 0.42 * (1 - 0.75 * clamp3((h - 0.7) / 0.45));
      a.vy += (lift - a.vy) * f * Math.min(1, dt * 5);
      pull = Math.max(pull, f);
    }
    const g = this.gravity;
    if (columns && g[3] > 0) {
      const dx = a.x - g[0], dz = a.z - g[1], d = Math.sqrt(dx * dx + dz * dz);
      const r = d / g[2], h = Math.max(0, a.y - floor) / g[2], gather = g[4] === 2;
      const intensity = clamp3((gather ? 1.25 : 1.05) - r, 0, 0.45) / 0.45 * clamp3((2.4 - h) * 1.6);
      if (intensity > pull) {
        const m = readColumn(this.pressure, gather ? 1 : 2, r, h, g[5]);
        const v = g[3], inv = 1 / Math.max(0.08, d), w = intensity * clamp3(v / 16);
        const inward = gather ? clamp3((0.22 * g[2] - d) * 3.6, -0.7 * v, 0.48 * v) + m[0] * v * 0.17 : (g[4] === 0 ? -1 : 1) * v * (0.095 + 0.39 * m[0]);
        const tangent = gather ? Math.min(d * 4.1, v * (0.26 + 0.35 * m[1])) : 0;
        wx += ((dx * inward - dz * tangent) * inv - wx) * w;
        wz += ((dz * inward + dx * tangent) * inv - wz) * w;
        const up = gather ? clamp3((0.32 * g[2] + 0.09 * g[2] * m[2] - a.y + floor) * 2.5, -5, 9) : (g[4] === 0 ? 1 : -1) * v * (0.21 + 0.27 * Math.abs(m[2]));
        a.vy += (up - a.vy) * w * (1 - Math.exp(-6.2 * dt));
        if (gather) {
          this.column[4] = dx;
          this.column[5] = dz;
          pull = w;
        }
      }
    }
    const drag = 1 - Math.exp(-dt * ((aloft ? 1.85 : a.kind === LIFT ? 3.8 : 1.45) + 9 * pull));
    const response = a.kind === LIFT ? Math.max(pull, drag) : drag;
    a.vx += (wx - a.vx) * response;
    a.vz += (wz - a.vz) * response;
    a.vy += ((a.kind === SPRAY ? -2.4 : aloft ? 0.16 : -0.48) - a.vy * 0.65) * dt;
    if (orbit && pull > 0) {
      const col = this.column, move = carryArc(this.arc, col[4], col[5], a.vx, a.vz, dt, pull);
      a.x += move[0];
      a.z += move[1];
      a.vx = move[2];
      a.vz = move[3];
    } else {
      a.x += a.vx * dt;
      a.z += a.vz * dt;
    }
    a.y += a.vy * dt;
    if (!aloft) {
      if (!this.map.inside(a.x, a.z, 1)) {
        a.life = 0;
        return;
      }
      const next = this.map.solidAt(a.x, a.z);
      if (next - floor > 2.2) {
        a.life = 0;
        return;
      }
      if (a.y < next + 0.035) {
        a.y = next + 0.035;
        a.vy = Math.max(0, a.vy);
        const grip = Math.exp(-1.85 * dt);
        a.vx *= grip;
        a.vz *= grip;
      }
    }
    a.age += dt;
    if (a.age >= a.life) a.life = 0;
  }
  // Wingtip condensation and terrain downwash start at different heights.
  // Give the ground two outward jets that diverge in the slipstream.
  fly(p, speed) {
    const n = Math.hypot(p.vx, p.vz);
    const dx = n > 0.1 ? p.vx / n : Math.sin(p.yaw), dz = n > 0.1 ? p.vz / n : -Math.cos(p.yaw);
    const down = clamp3(1 - p.altitude / 12);
    for (let side2 = -1; side2 <= 1; side2 += 2) {
      const rx = -dz * side2, rz = dx * side2;
      const x = p.x + rx * 0.83, z = p.z + rz * 0.83;
      const spread = 0.95 + speed * 1.9;
      if (flightTrails) this.emit(
        x,
        p.y + 0.92 + 0.09 * this.random(),
        z,
        p.vx * 0.23 + rx * spread,
        p.vy * 0.19 + 0.15,
        p.vz * 0.23 + rz * spread,
        0.66,
        0.17 + 0.21 * speed,
        0.65 * speed,
        VAPOUR,
        side2
      );
      if (down > 0) {
        const out = 2 + 4.5 * speed;
        this.ground(
          x,
          z,
          rx * out + p.vx * 0.09,
          rz * out + p.vz * 0.09,
          0.9 + 1.3 * speed,
          1.5 + 1.95 * speed,
          (0.48 + 0.48 * speed) * down
        );
      }
    }
  }
  gust(p, breeze, wet) {
    const len = Math.hypot(breeze[0], breeze[1]);
    if (len < 0.01) return;
    const dx = breeze[0] / len, dz = breeze[1] / len;
    const along = 18 * this.random() - 14, across = (this.random() - 0.5) * 45;
    const drift = 0.6 + this.random() * 0.3;
    this.ground(
      p.x + along * dx - across * dz,
      p.z + along * dz + across * dx,
      breeze[0] * drift,
      breeze[1] * drift,
      0.38 + 0.53 * this.random(),
      2.6 + this.random() * 2.6,
      (0.32 + 0.32 * wet) * (0.8 + 0.2 * this.random())
    );
  }
  update(seconds, p, breeze, wet, scale, whirls, streams, rings, squall = 0, brushes = null) {
    this.squall = squall;
    if (Math.abs(p.x - this.lastX) > 60 || Math.abs(p.z - this.lastZ) > 60 || Math.abs(p.y - this.lastY) > 60) this.reset();
    this.lastX = p.x;
    this.lastY = p.y;
    this.lastZ = p.z;
    const dt = clamp3(seconds, 0, 0.0667);
    if (columns) {
      const field = this.gravity;
      field[3] = 0;
      let best = 0;
      if (brushes) for (let j = 0; j < 96; j += 12) {
        if (brushes[j + 3] !== 4 || brushes[j + 6] <= 0) continue;
        const direction = brushes[j + 11], held = brushes[j + 7] > 2.5;
        if (held && !direction) continue;
        const mode = held ? direction > 0 ? 1 : 0 : brushes[j + 7];
        const x = brushes[j], z = brushes[j + 1], r = Math.max(0.5, brushes[j + 2]);
        const strength = Math.min(42, brushes[j + 6] * (held ? Math.abs(direction) * 9 : mode === 2 ? 1 : 10));
        const dist = Math.hypot(x - p.x, z - p.z);
        const score = strength / (12 + dist);
        if (dist > 160 + r || score <= best) continue;
        best = score;
        field[0] = x;
        field[1] = z;
        field[2] = r;
        field[3] = strength;
        field[4] = mode;
        field[5] = shelter(this.map, x, z);
      }
    }
    const speed = p.flying && (flightTrails || p.altitude < 12) ? clamp3((p.airSpeed - 6) / 24) : 0;
    if (speed > 0) {
      this.air += (7 + 6 * speed) * scale * dt;
      if (this.air >= 1) {
        this.air--;
        this.fly(p, speed);
      }
    }
    if ((this.snow || this.desert) && p.altitude < 38) {
      const strength = Math.max(wet, clamp3((Math.hypot(breeze[0], breeze[1]) - 5.5) * 0.3));
      this.skirt += strength * 10 * scale * dt;
      if (this.skirt >= 1) {
        this.skirt--;
        this.gust(p, breeze, wet);
      }
    }
    this.power += 14 * scale * dt;
    if (this.power >= 1) {
      this.power--;
      this.source(p, whirls, streams, rings);
    }
    const u = this.data;
    u[1] = breeze[0];
    u[2] = breeze[1];
    u[3] = this.snow ? 1 : 0;
    if (this.valley && p.altitude > 5) {
      const v = this.valley.weather;
      this.valley.windAt(v, p.x, p.z, p.altitude, breeze, squall, this.sim.worldPos);
      u[1] = v[0];
      u[2] = v[1];
    }
    let count = 0, left = 0, right = 0;
    for (let i = 0; i < MAX_WAKES; i++) {
      const a = this.puffs[(this.next + i) % MAX_WAKES];
      if (a.life <= 0) continue;
      if (dt > 0) this.advance(a, dt, breeze, whirls);
      if (a.life <= 0) continue;
      const age = a.age / a.life, v = a.kind === VAPOUR;
      const k = 4 + STRIDE2 * count++;
      u[k] = a.x;
      u[k + 1] = a.y;
      u[k + 2] = a.z;
      u[k + 3] = v ? a.size : a.size * (0.52 + 0.86 * Math.sqrt(age));
      u[k + 4] = age;
      u[k + 5] = a.spin * (0.38 + age);
      u[k + 6] = a.alpha * (v ? 1 : Math.min(1, age * 6) * clamp3((1 - age) * 1.8)) * (0.7 + 0.3 * scale);
      u[k + 7] = a.kind;
      if (v) {
        const prev = a.side < 0 ? left : right;
        if (prev) this.link(prev, a.x, a.y, a.z, age);
        if (a.side < 0) left = k;
        else right = k;
      }
    }
    if (left || right) {
      const n = Math.hypot(p.vx, p.vz);
      const rx = (n > 0.1 ? -p.vz / n : Math.cos(p.yaw)) * 0.83;
      const rz = (n > 0.1 ? p.vx / n : Math.sin(p.yaw)) * 0.83;
      if (left) this.link(left, p.x - rx, p.y + 0.92, p.z - rz, 0);
      if (right) this.link(right, p.x + rx, p.y + 0.92, p.z + rz, 0);
      if (speed === 0) {
        if (left) u[left + 6] = 0;
        if (right) u[right + 6] = 0;
      }
    }
    this.count = count;
    return count;
  }
  link(k, x, y, z, age) {
    const u = this.data;
    u[k + 8] = x;
    u[k + 9] = y;
    u[k + 10] = z;
    u[k + 11] = age;
  }
};

export {
  clamp,
  lerp,
  saturate,
  smoothstep,
  TAU,
  wrapAngle,
  damp,
  mat4,
  perspectiveZO,
  perspectiveNO,
  lookAt,
  mul,
  invert,
  BENDW,
  bendParams,
  bendAtPoint,
  bendUnwarp,
  bendMost,
  widths,
  riftSegments,
  riftOutline,
  REC,
  MAX_RECORDS,
  EV,
  K_LINE,
  K_LEVEL,
  K_SHAFT,
  K_VOID,
  F_RELEASED,
  F_INFINITE,
  F_PENDING,
  F_JOIN_A,
  F_JOIN_B,
  F_SEAM,
  F_RAY,
  F_FOLDED,
  E_CUT,
  E_RELEASE,
  E_THING,
  R_X0,
  R_Z0,
  R_X1,
  R_Z1,
  R_HALF,
  R_DEPTH,
  R_Y,
  R_KIND,
  R_FLAGS,
  R_BORN,
  R_HOLD,
  R_A0,
  R_A1,
  R_ID,
  V_TYPE,
  V_REC,
  V_KIND,
  V_REALM,
  V_X0,
  V_Z0,
  V_X1,
  V_Z1,
  V_HALF,
  V_DEPTH,
  V_Y,
  V_REACH,
  V_DELAY,
  V_A0,
  V_A1,
  V_FLAGS,
  FX_SLASH,
  FX_RING,
  FX_SPARKS,
  FX_ARC,
  ABILITY_NAMES,
  SLIDERS,
  swordSlider,
  CUT_DEPTH,
  cutDepthAt,
  cutDepthArea,
  swordAreaFor,
  endsOf,
  eventHits,
  eventPlane,
  taperAt,
  SWORD_HINTS,
  lightModes,
  reach,
  lightCharge,
  shadowRadius,
  SunLight,
  BALL_HELD,
  BALL_DRIFT,
  BALL_THROW,
  AIR_MOTION,
  WIND,
  FIRE,
  WATER,
  GRAVITY,
  ICE,
  MIST,
  SPACE,
  SWORD,
  LIGHT,
  NAMES,
  gatherReach,
  radiusOf,
  sizeLabel,
  benchArea,
  ABILITIES,
  newsLine,
  REVIVE,
  BOLT,
  PLAIN,
  ORB,
  RUSH,
  GUST_FAN,
  BANK,
  PORTAL_TALL,
  PORTAL_SINK,
  PORTAL_DISK,
  timeShown,
  Powers,
  weatherOn,
  tempest,
  windProfile,
  rainDemo,
  WeatherBudget,
  columnBytes,
  columnCover,
  PALETTE_OFFSET,
  TRAVELLER_FLOATS,
  TravellerMotion,
  fluidSlices,
  fluidUrl,
  spinWord,
  columnAir,
  carryArc,
  MAX_WAKES,
  STRIDE2 as STRIDE,
  WindWake
};
