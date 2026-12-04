// A stand-in figure for the player until the owner's own model arrives: a few capsules and a sphere, with a
// walking swing done in the vertex shader. Vertex: position (3), normal (3), part (1).
//   part 0 body, 1 head, 2 left leg, 3 right leg, 4 left arm, 5 right arm, 6 the Sword's blade (6.0 along its spine,
//   6.8 at its edges: the shader reads the edge from it), 7 its guard and grip
// The Sword (DESIGN.md 8.1): Fig.sword = drawn 0..1, swing phase 0..1, swing kind (SWING_* in game/sword.js), realm.
// Each swing is a row of keys at the phases KEY_PH, eased between: the right arm's turn forward (a), out to the side
// (b) and about the shoulder (c), the wrist's pitch (w) and roll (r), the trunk's twist (tw), the left arm's a, b, c,
// and a lean of the whole figure (ln). The same table and the same sums run in the vertex shader and on the CPU
// (figTip, for the blade tip's trail), so the trail leaves the very tip that is drawn.
import { FRAME, SKY } from './wgsl/common.js';

function capsule(out, idx, x, y0, y1, z, r0, r1, part, seg = 10, rings = 4) {
  const base = out.length / 7;
  const ring = (y, r, ny) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = Math.sqrt(Math.max(0, 1 - ny * ny)); out.push(x + c * r, y, z + s * r, c * k, ny, s * k, part); } };
  const rows = [];
  for (let k = rings; k >= 1; k--) { const t = k / rings * Math.PI / 2; rows.push([y0 - Math.sin(t) * r0, Math.cos(t) * r0, -Math.sin(t)]); }
  rows.push([y0, r0, 0]); rows.push([y1, r1, 0]);
  for (let k = 1; k <= rings; k++) { const t = k / rings * Math.PI / 2; rows.push([y1 + Math.sin(t) * r1, Math.cos(t) * r1, Math.sin(t)]); }
  for (const [y, r, ny] of rows) ring(y, r, ny);
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = base + j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
}

// ---- the Sword in the hand: built hanging straight down from the fist (HAND), its flat across z
export const HAND = [0.31, 0.80, 0], SHOULDER = [0.31, 1.40, 0], L_SHOULDER = [-0.31, 1.40, 0];
export const BLADE_TOP = -0.075, BLADE_TIP = -1.075;          // below the fist (m): the blade is 1.0 m long
// a flat-shaded triangle, wound so that it faces away from `inside`
function tri(out, idx, A, B, C, pa, pb, pc, inside) {
  const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  const mx = (A[0] + B[0] + C[0]) / 3 - inside[0], my = (A[1] + B[1] + C[1]) / 3 - inside[1], mz = (A[2] + B[2] + C[2]) / 3 - inside[2];
  let P = [[A, pa], [B, pb], [C, pc]];
  if (nx * mx + ny * my + nz * mz < 0) { P = [P[0], P[2], P[1]]; nx = -nx; ny = -ny; nz = -nz; }
  const base = out.length / 7;
  for (const [p, part] of P) out.push(HAND[0] + p[0], HAND[1] + p[1], HAND[2] + p[2], nx, ny, nz, part);
  idx.push(base, base + 1, base + 2);
}
function box(out, idx, x0, x1, y0, y1, z0, z1, part) {
  const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], P = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  for (const [a, b, cc, d] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) {
    tri(out, idx, P(a), P(b), P(cc), part, part, part, c); tri(out, idx, P(a), P(cc), P(d), part, part, part, c);
  }
}
function blade(out, idx) {
  const t = 0.006, w = 0.025, y0 = BLADE_TOP, y1 = BLADE_TIP + 0.12, tip = [0, BLADE_TIP, 0], k = 0.8;   // spine half-thickness, half-width, taper
  const S = 6.0, E = 6.8;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const sp0 = [sx * t, y0, 0], ed0 = [0, y0, sz * w], sp1 = [sx * t * k, y1, 0], ed1 = [0, y1, sz * w * k];
    tri(out, idx, sp0, ed0, ed1, S, E, E, [0, y0, 0]); tri(out, idx, sp0, ed1, sp1, S, E, S, [0, y0, 0]);
    tri(out, idx, sp1, ed1, tip, S, E, E, [0, y1, 0]);                    // the tip's wedge: sharp to its point
  }
}

export function buildFigure() {
  const v = [], idx = [];
  capsule(v, idx, 0, 0.98, 1.36, 0, 0.19, 0.23, 0);            // body
  capsule(v, idx, 0, 1.63, 1.66, 0, 0.14, 0.14, 1, 10, 4);     // head
  capsule(v, idx, -0.11, 0.10, 0.88, 0, 0.075, 0.10, 2, 8, 2); // legs
  capsule(v, idx, 0.11, 0.10, 0.88, 0, 0.075, 0.10, 3, 8, 2);
  capsule(v, idx, -0.31, 0.86, 1.38, 0, 0.055, 0.07, 4, 8, 2); // arms
  capsule(v, idx, 0.31, 0.86, 1.38, 0, 0.055, 0.07, 5, 8, 2);
  blade(v, idx);                                                // the Sword: 12 triangles of blade,
  box(v, idx, -0.022, 0.022, BLADE_TOP, -0.05, -0.095, 0.095, 7);   // 12 of guard
  box(v, idx, -0.015, 0.015, -0.05, 0.11, -0.015, 0.015, 7);       // and 12 of grip, in the fist
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}

// ---- the swings (DESIGN.md 8.1). Degrees, but ln in radians. Rows 0..10 are SWING_* (row 0: realm I's sword held at
// rest, row 8: realm II's float); rows 11..14 are realm II's super chop, sweep, thrust and guide (1.5 x the arc and
// the twist of rows 1, 2, 3, 7). The strike lands at phase 0.5.
export const KEY_PH = [0, 0.2, 0.4, 0.5, 0.6, 1];
const PARAMS = ['a', 'b', 'c', 'w', 'r', 'tw', 'la', 'lb', 'lc', 'ln'], NP = PARAMS.length, NK = KEY_PH.length;
const REST = { a: 14, w: 70 };
const G = (o) => ({ ...o });
const ROWS = [
  /* 0 held */      [REST, REST, REST, REST, REST, REST],
  /* 1 chop */      [REST, { a: 110, w: 40 }, { a: 170, w: 20, tw: -8, ln: -0.05 }, { a: 90, w: 10, ln: 0.12 }, { a: 10, w: 10, ln: 0.18 }, REST],
  /* 2 sweep */     [REST, { a: 80, c: -70, r: 90, tw: -14 }, { a: 88, c: -100, r: 90, tw: -20 }, { a: 90, c: 0, r: 90, ln: 0.05 }, { a: 88, c: 100, r: 90, tw: 20 }, REST],
  /* 3 thrust */    [REST, { a: -20, w: 60 }, { a: -35, w: 80, ln: -0.05 }, { a: 40, w: 20, ln: 0.15 }, { a: 60, w: 10, ln: 0.25 }, REST],
  /* 4 dash */      [REST, { a: -40, w: 30, tw: -15, ln: 0.35 }, { a: -40, w: 30, tw: -15, ln: 0.35 }, { a: -42, w: 30, tw: -15, ln: 0.36 }, { a: -42, w: 30, tw: -15, ln: 0.36 }, { a: -40, w: 30, tw: -15, ln: 0.3 }],
  /* 5 sheathe */   [{ a: 40, w: 60 }, { a: 40, c: 40, w: 70, tw: 5 }, { a: 25, c: 75, w: 100, tw: 10 }, { a: 25, c: 75, w: 100, tw: 10 }, { a: 25, c: 75, w: 100, tw: 10 }, { a: 25, c: 75, w: 100, tw: 10 }],
  /* 6 guard */     Array(6).fill({ b: 80, w: 90, la: 10, lb: -40 }),
  /* 7 guide */     Array(6).fill({ a: 85, tw: -10 }),
  /* 8 float */     Array(6).fill({}),
  /* 9 tear */      [{}, { a: 80, c: 40, la: 80, lc: -40 }, { a: 88, c: 55, la: 88, lc: -55, ln: 0.1 }, { a: 90, b: 20, c: -30, la: 90, lb: -20, lc: 30 },
                     { a: 90, b: 35, c: -70, la: 90, lb: -35, lc: 70, ln: -0.1 }, { a: 80, b: 30, c: -80, la: 80, lb: -30, lc: 80, ln: -0.05 }],
  /* 10 still */    [{}, { a: 110, c: 25, w: 70, la: 95, lc: -30 }, { a: 110, c: 25, w: 70, la: 95, lc: -30 }, { a: 110, c: 25, w: 70, la: 95, lc: -30 },
                     { a: 110, c: 25, w: 70, la: 95, lc: -30 }, { a: 90, c: -80, w: 0, r: 90, tw: -15, la: 10 }],
  /* 11 chop II */  [REST, { a: 120, w: 40, ln: -0.08 }, { a: 210, w: 20, tw: -12, ln: -0.1 }, { a: 90, w: 10, ln: 0.15 }, { a: -30, w: 10, ln: 0.27 }, REST],
  /* 12 sweep II */ [REST, { a: 80, c: -110, r: 90, tw: -21 }, { a: 88, c: -150, r: 90, tw: -30 }, { a: 90, c: 0, r: 90, ln: 0.08 }, { a: 88, c: 150, r: 90, tw: 30 }, REST],
  /* 13 thrust II */[REST, { a: -30, w: 60 }, { a: -52, w: 80, ln: -0.08 }, { a: 50, w: 20, ln: 0.22 }, { a: 78, w: 5, ln: 0.38 }, REST],
  /* 14 guide II */ Array(6).fill({ a: 128, tw: -15, la: 40 }),
].map(r => r.map(G));
export const SWING_KEYS = new Float32Array(ROWS.length * NP * NK);
ROWS.forEach((row, ri) => PARAMS.forEach((p, pi) => row.forEach((k, ki) => {
  const v = k[p] || 0; SWING_KEYS[(ri * NP + pi) * NK + ki] = p === 'ln' ? v : v * Math.PI / 180;
})));
// The shader reads the same table from a uniform buffer made once at load (engine.js: SWING_KEYS_VEC4 vec4s): a const
// array read at a runtime index would be copied into every vertex's own memory on the phone's compiler.
export const SWING_KEYS_VEC4 = Math.ceil(SWING_KEYS.length / 4);

export const FIGURE = /* wgsl */`
${FRAME}
${SKY}
struct Fig { pos : vec4f, anim : vec4f, sword : vec4f }      // xyz + facing ; stride (m), speed (m/s), off the ground 0..1, flying 0..1 ; the Sword: drawn, swing phase, swing kind, realm
@group(1) @binding(0) var<uniform> O : Fig;
@group(1) @binding(1) var tSh : texture_2d<f32>;      // light: the top of the land's shadow, and of the shade under crowns
@group(1) @binding(2) var sLin : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) world : vec3f, @location(1) nrm : vec3f, @location(2) part : f32 }

fn rotX(p : vec3f, pivotY : f32, a : f32) -> vec3f {
  let c = cos(a); let s = sin(a); let y = p.y - pivotY;
  return vec3f(p.x, pivotY + y * c - p.z * s, y * s + p.z * c);
}
// ---- the Sword's swings (figure.js: the table and its sums are the same on the CPU, figTip)
@group(1) @binding(3) var<uniform> KEYS : array<vec4f, ${SWING_KEYS_VEC4}>;   // SWING_KEYS, 4 to a vec4
fn mx(a : f32) -> mat3x3f { let c = cos(a); let s = sin(a); return mat3x3f(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
fn my(a : f32) -> mat3x3f { let c = cos(a); let s = sin(a); return mat3x3f(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
fn mz(a : f32) -> mat3x3f { let c = cos(a); let s = sin(a); return mat3x3f(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
fn keyAt(row : u32, prm : u32, i : u32, t : f32) -> f32 {
  let k = (row * ${NP}u + prm) * ${NK}u + i;
  let k1 = k + 1u;
  return mix(KEYS[k / 4u][k % 4u], KEYS[k1 / 4u][k1 % 4u], t);
}
fn swordVs(p : vec3f, nrm : vec3f, part : f32, armA : f32, rArm : f32, lean0 : f32, go : f32, ph : f32) -> VOut {
  let sw = O.sword;
  let kind = u32(clamp(sw.z, 0.0, 10.0) + 0.5); let two = sw.w > 1.5;
  var row = kind;
  if (two && kind == 0u) { row = 8u; }
  if (two && (kind == 1u || kind == 2u || kind == 3u)) { row = 10u + kind; }
  if (two && kind == 7u) { row = 14u; }
  let q = clamp(sw.y, 0.0, 1.0);
  let i = u32(step(0.2, q) + step(0.4, q) + step(0.5, q) + step(0.6, q));
  let lo = select(select(select(select(0.6, 0.5, i == 3u), 0.4, i == 2u), 0.2, i == 1u), 0.0, i == 0u);
  let hi = select(select(select(select(1.0, 0.6, i == 3u), 0.5, i == 2u), 0.4, i == 1u), 0.2, i == 0u);
  let t = smoothstep(0.0, 1.0, (q - lo) / (hi - lo));
  let walkR = select(select(0.0, 1.0, row == 8u), 0.5, row == 0u);
  let ownL = row == 9u || row == 10u || row == 6u || row == 14u;
  let aR = keyAt(row, 0u, i, t) + rArm * walkR; let bR = keyAt(row, 1u, i, t); let cR = keyAt(row, 2u, i, t);
  let wr = keyAt(row, 3u, i, t); let rl = keyAt(row, 4u, i, t); let tw = keyAt(row, 5u, i, t);
  let aL = select(armA, keyAt(row, 6u, i, t), ownL); let bL = keyAt(row, 7u, i, t); let cL = keyAt(row, 8u, i, t);
  let lean = lean0 + keyAt(row, 9u, i, t);
  let spin = select(0.0, q * 6.2831853, kind == 6u);
  let S = vec3f(0.31, 1.40, 0.0); let H = vec3f(0.31, 0.80, 0.0);
  var w = p; var n = nrm;
  if (part > 5.5) {
    // the blade: out of the guard as far as it is drawn; in the hand (the arm's turn) or floating at the shoulder
    var vis = sw.x;
    if (!two && kind == 7u) { vis = 0.0; }                        // (realm I's guide: the sword itself is flying)
    if (vis < 0.001) { var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.world = vec3f(0.0); o.nrm = vec3f(0.0, 1.0, 0.0); o.part = part; return o; }
    var d = p - H;
    if (part < 6.9) { d.y = ${BLADE_TOP} + (d.y - ${BLADE_TOP}) * min(vis, 1.0); }
    var hand = 1.0;
    if (two) {
      let swingIn = smoothstep(0.0, 0.2, q) * (1.0 - smoothstep(select(0.75, 0.9, row == 14u), 1.0, q));
      hand = select(select(1.0, 0.0, row == 8u || row == 9u), swingIn, row >= 10u);
    }
    let Ma = my(cR) * mz(bR) * mx(aR); let Mw = mx(wr) * my(rl);
    let gH = Ma * (H - S) + S; let rH = Ma * (Mw * d); let nH = Ma * (Mw * n);
    let Mf = mz(-0.15) * mx(3.14159265);
    let gF = vec3f(0.68, 1.15 + 0.015 * sin(F.cam.w * 3.14159265), 0.20); let rF = Mf * d; let nF = Mf * n;
    let r = mix(rF, rH, hand); let lr = length(r);
    w = mix(gF, gH, hand) + select(r, r * (length(d) / lr), lr > 1e-5);
    n = normalize(mix(nF, nH, hand) + vec3f(1e-5));
  } else if (part > 4.5) {
    let Ma = my(cR) * mz(bR) * mx(aR);
    w = Ma * (p - S) + S; n = Ma * n;
  } else if (part > 3.5) {
    let L = vec3f(-0.31, 1.40, 0.0); let Ma = my(cL) * mz(bL) * mx(aL);
    w = Ma * (p - L) + L; n = Ma * n;
  }
  // the legs are as the walk sets them (see vs); the trunk, head, arms and blade twist with the swing
  if (part < 1.5 || part > 3.5) { let Mt = my(tw); w = Mt * w; n = Mt * n; }
  let Ms = my(spin); w = Ms * w; n = Ms * n;
  return finishVs(w, n, part, lean, go, ph);
}
fn finishVs(q0 : vec3f, nn0 : vec3f, part : f32, lean : f32, go : f32, ph : f32) -> VOut {
  let fly = clamp(O.anim.w, 0.0, 1.0);
  var q = rotX(q0, 0.95 * fly, lean); let nn = rotX(nn0, 0.0, lean);
  q.y += abs(sin(ph)) * 0.05 * go;
  let c = cos(O.pos.w); let s = sin(O.pos.w);
  let w = vec3f(c * q.x - s * q.z, q.y, s * q.x + c * q.z) + O.pos.xyz;
  var o : VOut;
  o.world = w; o.nrm = vec3f(c * nn.x - s * nn.z, nn.y, s * nn.x + c * nn.z); o.part = part;
  o.pos = F.viewProj * vec4f(w, 1.0);
  return o;
}
@vertex fn vs(@location(0) p : vec3f, @location(1) nrm : vec3f, @location(2) part : f32) -> VOut {
  let fly = clamp(O.anim.w, 0.0, 1.0);
  let go = clamp(O.anim.y / 3.0, 0.0, 1.0) * (1.0 - fly);
  let ph = O.anim.x * 2.4;
  let swing = sin(ph) * (0.35 + 0.45 * clamp(O.anim.y / 8.0, 0.0, 1.0)) * go + O.anim.z * 0.25 * (1.0 - fly);
  // flying: hovering upright with the arms a little out and the legs hanging loose; faster, lying out along the way
  // it goes with the arms reaching ahead and the legs trailing (anim.y is then the speed through the air)
  let spd = clamp(O.anim.y / 30.0, 0.0, 1.0) * fly;
  let drift = sin(F.cam.w * 3.1) * 0.10 * fly;
  let legA = mix(swing, drift, fly); let armA = mix(-swing * 0.8, mix(0.45, 2.75, spd) + drift * 0.5, fly);
  // the Sword drawn or swinging: its own arms, blade and twist (the legs walk as below)
  if (O.sword.x > 0.0 || O.sword.z > 0.5) {
    let lean = -0.16 * clamp(O.anim.y / 8.0, 0.0, 1.0) * (1.0 - fly) - mix(0.12, 1.35, spd) * fly;
    var pl = p; var nl = nrm;
    if (part > 1.5 && part < 2.5) { pl = rotX(p, 0.92, legA); nl = rotX(nrm, 0.0, legA); }
    else if (part > 2.5 && part < 3.5) { pl = rotX(p, 0.92, -legA * mix(1.0, 0.6, fly)); nl = rotX(nrm, 0.0, -legA * mix(1.0, 0.6, fly)); }
    return swordVs(pl, nl, part, armA, mix(swing * 0.8, armA, fly), lean, go, ph);
  }
  if (part > 5.5) { var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.world = vec3f(0.0); o.nrm = vec3f(0.0, 1.0, 0.0); o.part = part; return o; }   // (no Sword: no blade)
  var q = p; var nn = nrm;
  if (part > 1.5 && part < 2.5) { q = rotX(q, 0.92, legA); nn = rotX(nn, 0.0, legA); }
  else if (part > 2.5 && part < 3.5) { q = rotX(q, 0.92, -legA * mix(1.0, 0.6, fly)); nn = rotX(nn, 0.0, -legA * mix(1.0, 0.6, fly)); }
  else if (part > 3.5 && part < 4.5) { q = rotX(q, 1.40, armA); nn = rotX(nn, 0.0, armA); }
  else if (part > 4.5) { let a = mix(swing * 0.8, armA, fly); q = rotX(q, 1.40, a); nn = rotX(nn, 0.0, a); }
  // lean into the run, bob with the steps (in flight: lie along the way it goes, about the hips)
  let lean = -0.16 * clamp(O.anim.y / 8.0, 0.0, 1.0) * (1.0 - fly) - mix(0.12, 1.35, spd) * fly;
  q = rotX(q, 0.95 * fly, lean); nn = rotX(nn, 0.0, lean);
  q.y += abs(sin(ph)) * 0.05 * go;
  let c = cos(O.pos.w); let s = sin(O.pos.w);
  let w = vec3f(c * q.x - s * q.z, q.y, s * q.x + c * q.z) + O.pos.xyz;
  var o : VOut;
  o.world = w; o.nrm = vec3f(c * nn.x - s * nn.z, nn.y, s * nn.x + c * nn.z); o.part = part;
  o.pos = F.viewProj * vec4f(w, 1.0);
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let n = normalize(v.nrm);
  let toEye = F.cam.xyz - v.world; let dist = length(toEye); let view = toEye / dist;
  if (v.part > 5.5) {
    // the Sword: polished steel (gold in realm II) that glows, brightest along its edges; the guard and grip dark
    let gold = O.sword.w > 1.5;
    let hue = select(vec3f(0.80, 0.86, 1.0), vec3f(1.0, 0.70, 0.26), gold);
    let edge = select(clamp((v.part - 6.0) / 0.8, 0.0, 1.0), 0.0, v.part > 6.9);
    let base = select(hue * 0.55, vec3f(0.10, 0.09, 0.08) + hue * 0.06, v.part > 6.9);
    let spec = pow(max(dot(reflect(-F.sunDir.xyz, n), view), 0.0), 24.0) * F.sunColor.a;
    var col = base * (F.sunColor.rgb * max(dot(n, F.sunDir.xyz), 0.0) * F.sunColor.a * 0.6 + F.skyTop.rgb * 0.5) + F.sunColor.rgb * spec * 0.8;
    col += hue * select(0.0, (0.7 + 3.3 * edge * edge * edge) * select(1.0, 1.7, gold), v.part < 6.9);
    return vec4f(airBetween(col, v.world, view, dist), 1.0);
  }
  var c = vec3f(0.78, 0.30, 0.16);                        // jacket
  if (v.part > 0.5 && v.part < 1.5) { c = vec3f(0.86, 0.66, 0.52); }      // head
  else if (v.part > 1.5 && v.part < 3.5) { c = vec3f(0.16, 0.19, 0.26); } // legs
  // in the land's shadow or under the palms, the sun does not reach
  let Sh = textureSampleLevel(tSh, sLin, v.world.xz / F.map.x, 0.0);
  let lit = (1.0 - smoothstep(0.0, 1.2, Sh.x - v.world.y)) * (1.0 - 0.55 * smoothstep(0.0, 2.0, Sh.w - v.world.y));
  let sun = max(dot(n, F.sunDir.xyz), 0.0) * lit;
  var col = c * (F.sunColor.rgb * sun * F.sunColor.a + mix(vec3f(0.30, 0.27, 0.24), F.skyTop.rgb * 1.1, 0.5 + 0.5 * n.y) * 0.5);
  col += F.skyHorizon.rgb * pow(1.0 - max(dot(n, view), 0.0), 3.0) * 0.25;   // a little rim light so it reads against anything
  return vec4f(airBetween(col, v.world, view, dist), 1.0);
}
`;

// ---- the same pose on the CPU: where the blade's tip is in the world (for the tip trail, swordfx.js). fu: the
// figure's 12 floats as the engine writes them; clock[0]: the shader's F.cam.w (engine.time; in a typed array, so
// that no number is boxed for the call); frac: how far along the
// blade from the guard (1: the tip). Into out[0..2]; returns
// whether the blade is seen. No allocation.
// (no number is handed to or returned from a helper here: numbers crossing a call that is not inlined are boxed, and
// that would be garbage every frame. Angles go through _ang, vectors are turned in place, the keys land in _p.)
const _m = new Float64Array(9), _n = new Float64Array(9), _v = new Float64Array(3), _g = new Float64Array(3);
const _a = new Float64Array(9), _b = new Float64Array(9), _c = new Float64Array(9), _ang = new Float64Array(1), _p = new Float64Array(NP);
function mul(A, B, out) {          // out = A * B (3x3, column-major as WGSL's), out may be neither
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[c * 3 + r] = A[r] * B[c * 3] + A[3 + r] * B[c * 3 + 1] + A[6 + r] * B[c * 3 + 2];
}
function rot(axis, out) {           // the turn by _ang[0] about x (0), y (1) or z (2)
  const c = Math.cos(_ang[0]), s = Math.sin(_ang[0]);
  out.fill(0);
  if (axis === 0) { out[0] = 1; out[4] = c; out[5] = s; out[7] = -s; out[8] = c; }
  else if (axis === 1) { out[0] = c; out[2] = -s; out[4] = 1; out[6] = s; out[8] = c; }
  else { out[0] = c; out[1] = s; out[3] = -s; out[4] = c; out[8] = 1; }
  return out;
}
function apply(M, v) { const x = v[0], y = v[1], z = v[2]; v[0] = M[0] * x + M[3] * y + M[6] * z; v[1] = M[1] * x + M[4] * y + M[7] * z; v[2] = M[2] * x + M[5] * y + M[8] * z; }
function keys(row, i) {            // the row's ten keys at segment i, eased by _ang[0], into _p
  const t = _ang[0];
  for (let prm = 0; prm < NP; prm++) { const k = (row * NP + prm) * NK + i; _p[prm] = SWING_KEYS[k] + (SWING_KEYS[k + 1] - SWING_KEYS[k]) * t; }
}
export function figTip(fu, clock, out, frac = 1) {
  const time = clock[0];
  const drawn = fu[8], kind = Math.round(Math.min(10, Math.max(0, fu[10]))), two = fu[11] > 1.5;
  if (!(drawn > 0) && !(fu[10] > 0.5)) return false;
  let vis = drawn; if (!two && kind === 7) vis = 0;
  if (vis < 0.001) return false;
  const fly = Math.min(1, Math.max(0, fu[7])), go = Math.min(1, Math.max(0, fu[5] / 3)) * (1 - fly), ph = fu[4] * 2.4;
  const swing = Math.sin(ph) * (0.35 + 0.45 * Math.min(1, Math.max(0, fu[5] / 8))) * go + fu[6] * 0.25 * (1 - fly);
  const spd = Math.min(1, Math.max(0, fu[5] / 30)) * fly, drift = Math.sin(time * 3.1) * 0.10 * fly;
  const armA = (-swing * 0.8) + ((0.45 + (2.75 - 0.45) * spd) + drift * 0.5 - (-swing * 0.8)) * fly;
  const rArm = swing * 0.8 + (armA - swing * 0.8) * fly;
  const lean0 = -0.16 * Math.min(1, Math.max(0, fu[5] / 8)) * (1 - fly) - (0.12 + (1.35 - 0.12) * spd) * fly;
  let row = kind;
  if (two && kind === 0) row = 8;
  if (two && (kind === 1 || kind === 2 || kind === 3)) row = 10 + kind;
  if (two && kind === 7) row = 14;
  const q = Math.min(1, Math.max(0, fu[9]));
  const i = (q >= 0.2) + (q >= 0.4) + (q >= 0.5) + (q >= 0.6), lo = KEY_PH[i], hi = KEY_PH[i + 1];
  let t = Math.min(1, Math.max(0, (q - lo) / (hi - lo))); t = t * t * (3 - 2 * t);
  _ang[0] = t; keys(row, i);
  const walkR = row === 0 ? 0.5 : row === 8 ? 1 : 0;
  const aR = _p[0] + rArm * walkR, bR = _p[1], cR = _p[2], wr = _p[3], rl = _p[4], tw = _p[5], lean = lean0 + _p[9];
  const spin = kind === 6 ? q * 6.2831853 : 0;
  let hand = 1;
  if (two) {
    let u0 = Math.min(1, Math.max(0, q / 0.2)); u0 = u0 * u0 * (3 - 2 * u0);
    const e0 = row === 14 ? 0.9 : 0.75; let u1 = Math.min(1, Math.max(0, (q - e0) / (1 - e0))); u1 = u1 * u1 * (3 - 2 * u1);
    hand = row >= 10 ? u0 * (1 - u1) : (row === 8 || row === 9) ? 0 : 1;
  }
  const dy = BLADE_TOP + (BLADE_TIP - BLADE_TOP) * Math.min(vis, 1) * frac;     // the tip (or a point frac along the blade), below the fist
  // in the hand: Ma = my(c) mz(b) mx(a), Mw = mx(w) my(r)
  _ang[0] = cR; rot(1, _a); _ang[0] = bR; rot(2, _b); mul(_a, _b, _c); _ang[0] = aR; rot(0, _a); mul(_c, _a, _m);   // _m = Ma
  _ang[0] = wr; rot(0, _a); _ang[0] = rl; rot(1, _b); mul(_a, _b, _n);                                         // _n = Mw
  _v[0] = 0; _v[1] = dy; _v[2] = 0; apply(_n, _v); apply(_m, _v);            // rH
  _g[0] = HAND[0] - SHOULDER[0]; _g[1] = HAND[1] - SHOULDER[1]; _g[2] = HAND[2] - SHOULDER[2]; apply(_m, _g);
  const gHx = _g[0] + SHOULDER[0], gHy = _g[1] + SHOULDER[1], gHz = _g[2] + SHOULDER[2], rHx = _v[0], rHy = _v[1], rHz = _v[2];
  // floating: Mf = mz(-0.15) mx(pi)
  _ang[0] = -0.15; rot(2, _a); _ang[0] = 3.14159265; rot(0, _b); mul(_a, _b, _c); _v[0] = 0; _v[1] = dy; _v[2] = 0; apply(_c, _v);
  const gFx = 0.68, gFy = 1.15 + 0.015 * Math.sin(time * 3.14159265), gFz = 0.20;
  let rx = _v[0] + (rHx - _v[0]) * hand, ry = _v[1] + (rHy - _v[1]) * hand, rz = _v[2] + (rHz - _v[2]) * hand;
  const lr = Math.sqrt(rx * rx + ry * ry + rz * rz); if (lr > 1e-5) { const k = Math.abs(dy) / lr; rx *= k; ry *= k; rz *= k; }
  const w = _v; w[0] = gFx + (gHx - gFx) * hand + rx; w[1] = gFy + (gHy - gFy) * hand + ry; w[2] = gFz + (gHz - gFz) * hand + rz;
  _ang[0] = tw; rot(1, _a); apply(_a, w); _ang[0] = spin; rot(1, _a); apply(_a, w);
  { const pv = 0.95 * fly, c = Math.cos(lean), s = Math.sin(lean), y = w[1] - pv, z = w[2]; w[1] = pv + y * c - z * s; w[2] = y * s + z * c; }
  w[1] += Math.abs(Math.sin(ph)) * 0.05 * go;
  const c = Math.cos(fu[3]), s = Math.sin(fu[3]);
  out[0] = c * w[0] - s * w[2] + fu[0]; out[1] = w[1] + fu[1]; out[2] = s * w[0] + c * w[2] + fu[2];
  return true;
}
