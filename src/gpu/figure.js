// The player's figure: a few capsules in a long hooded robe of dark blue (the owner, 2026-12-07: "give me a flowly
// robe make it dark blue make sure it sways in the wind and cover my characters head make it hard to see the facial
// features because of the ominous robe"), with its walk, its flight, its landings and the robe's sway done in the
// vertex shader. Vertex: position (3), normal (3), part (1).
//   part 0 body, 1 head, 2 left leg, 3 right leg, 4 left arm, 5 right arm, 6 the Sword's blade (6.0 along its spine,
//   6.8 at its edges: the shader reads the edge from it), 7 its guard and grip, 8 the robe's skirt, 9 the hood; the
//   cloth (the skirt, the hood, the sleeves: 4 and 5 past their integer) carries how far along it is from where it
//   hangs, 0..1, as 0.4 times that after the part's number (clothT): the further, the freer it sways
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

// A cone of cloth about a vertical axis at (cx, cz): rings from (y0, r0) to (y1, r1), open at both ends; its part
// carries how far along from y0 each ring is (part + 0.4 t). fr(t): how much wider (or narrower) it bells there.
function cone(out, idx, cx, cz, y0, y1, r0, r1, part, seg, rows, fr = () => 1) {
  const base = out.length / 7;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, y = y0 + (y1 - y0) * t, r = (r0 + (r1 - r0) * t) * fr(t);
    const slope = (r1 - r0) / (y0 - y1);      // (the normal leans up where the cone widens downward)
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), l = Math.hypot(1, slope);
      out.push(cx + c * r, y, cz + sn * r, c / l, slope / l, sn / l, part + 0.4 * t);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const a = base + j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
}
// The hood: a shell over the head, peaked at the back, its rim brought forward over the face, open in front where
// the face is (seen into, the face lies in its shadow), falling at the back and sides into a cowl over the
// shoulders. Its part carries how far down it is (9 + 0.4 v).
function hood(out, idx) {
  const rows = 16, seg = 32, cy = 1.655, R = 0.2, P = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, sx = Math.sin(a), sz = -Math.cos(a), back = 0.5 - 0.5 * Math.cos(a);   // (a 0: the front, -z)
      let x, y, z;
      if (v <= 0.6) {
        const ph = v / 0.6 * Math.PI * 0.56, rr = R * Math.sin(ph);
        x = sx * rr * 0.97; z = sz * rr * 1.06; y = cy + R * 1.04 * Math.cos(ph);
        // (peaked at the back of the crown; the rim over the brow brought forward)
        z += 0.08 * Math.max(0, 1 - v / 0.32) ** 2 * (0.4 + 0.6 * back);
        z -= 0.045 * (1 - back) * Math.max(0, Math.sin(ph));
      } else {
        // the cowl: from under the shell down to the shoulders, widening over them
        const u = (v - 0.6) / 0.4, y0 = cy + R * 1.04 * Math.cos(Math.PI * 0.56), rr0 = R * Math.sin(Math.PI * 0.56);
        const rr = rr0 + (0.27 - rr0) * u * u;
        x = sx * rr * (0.97 + 0.25 * u); z = sz * rr * 1.06 - 0.045 * (1 - back) * (1 - u) + 0.02 * u * back; y = y0 + (1.37 - y0) * u;
      }
      P.push([x, y, z, v, back]);
    }
  }
  const base = out.length / 7, at = (i, j) => P[j * (seg + 1) + i];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const p = at(i, j), pi0 = at(Math.max(0, i - 1), j), pi1 = at(Math.min(seg, i + 1), j), pj0 = at(i, Math.max(0, j - 1)), pj1 = at(i, Math.min(rows, j + 1));
    const ux = pi1[0] - pi0[0], uy = pi1[1] - pi0[1], uz = pi1[2] - pi0[2], wx = pj1[0] - pj0[0], wy = pj1[1] - pj0[1], wz = pj1[2] - pj0[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (nx * p[0] + ny * (p[1] - cy + 0.1) + nz * p[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
    if (j === 0) { nx = 0; ny = 1; nz = 0; }
    out.push(p[0], p[1], p[2], nx, ny, nz, 9 + 0.4 * p[3]);
  }
  // (the face's opening: no cloth in front from the brow down to the chin, nor down the front of the cowl)
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const p = at(i, j), q = at(i + 1, j + 1), front = Math.min(p[4], q[4], at(i + 1, j)[4], at(i, j + 1)[4]);
    if (front < 0.16 && p[3] >= 0.3) continue;
    const a = base + j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
}

export function buildFigure() {
  const v = [], idx = [];
  capsule(v, idx, 0, 0.98, 1.36, 0, 0.19, 0.23, 0);            // body (the robe's top)
  capsule(v, idx, 0, 1.63, 1.66, 0, 0.14, 0.14, 1, 10, 4);     // head (in the hood's shadow)
  capsule(v, idx, -0.11, 0.10, 0.88, 0, 0.075, 0.10, 2, 8, 2); // legs
  capsule(v, idx, 0.11, 0.10, 0.88, 0, 0.075, 0.10, 3, 8, 2);
  capsule(v, idx, -0.31, 0.86, 1.38, 0, 0.055, 0.07, 4, 8, 2); // arms
  capsule(v, idx, 0.31, 0.86, 1.38, 0, 0.055, 0.07, 5, 8, 2);
  // the robe: higher-res sculpted flowing skirt with rich billowing drape, wide sleeves, ominous hood
  cone(v, idx, 0, 0.0, 1.10, 0.05, 0.215, 0.42, 8, 36, 14, t => 1 + 0.07 * Math.sin(t * Math.PI));
  cone(v, idx, -0.31, 0, 1.42, 0.82, 0.085, 0.145, 4, 16, 7);
  cone(v, idx, 0.31, 0, 1.42, 0.82, 0.085, 0.145, 5, 16, 7);
  hood(v, idx);
  const accessoryFirst = idx.length;
  blade(v, idx);                                                // the Sword: 12 triangles of blade,
  box(v, idx, -0.022, 0.022, BLADE_TOP, -0.05, -0.095, 0.095, 7);   // 12 of guard
  box(v, idx, -0.015, 0.015, -0.05, 0.11, -0.015, 0.015, 7);       // and 12 of grip, in the fist
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx), accessoryFirst };
}

// ---- the swings (DESIGN.md 8.1). Degrees, but ln in radians. Rows 0..10 are SWING_* (row 0: realm I's sword held at
// rest, row 8: realm II's float); rows 11..14 are realm II's super chop, sweep, thrust and guide (1.5 x the arc and
// the twist of rows 1, 2, 3, 7). The strike lands at phase 0.5.
export const KEY_PH = [0, 0.2, 0.4, 0.5, 0.6, 1];
// How far behind the arm the wrist's keys are read (phase): the hand leads and the blade follows it through.
export const WRIST_LAG = 0.04;
// The blow's key (phase 0.5) is passed this much faster than the slope between its neighbours: the cut is at its
// fastest where it lands, not in the middle of the frames either side. (H6b: the keys either side of the blow sit
// nearer it than they did, and the follow-through carries on past the rest pose before coming back to it, so the tip
// tops out at the speed a real blade reaches, 30-45 m/s in a cut and 10-15 in a thrust, spread over the cut;
// tools/tests/sword-cuts.test.mjs.)
export const BLOW_STEEP = 1.2;
const PARAMS = ['a', 'b', 'c', 'w', 'r', 'tw', 'la', 'lb', 'lc', 'ln'], NP = PARAMS.length, NK = KEY_PH.length;
const REST = { a: 14, w: 70 };
const G = (o) => ({ ...o });
const ROWS = [
  /* 0 held */      [REST, REST, REST, REST, REST, REST],
  /* 1 chop */      [REST, { a: 110, w: 40 }, { a: 150, w: 20, tw: -8, ln: -0.05 }, { a: 90, w: 10, ln: 0.12 }, { a: 45, w: -15, ln: 0.17 }, REST],
  /* 2 sweep */     [REST, { a: 80, c: -70, r: 90, tw: -14 }, { a: 88, c: -40, r: 90, tw: -20 }, { a: 90, c: 0, r: 90, ln: 0.05 }, { a: 88, c: 30, r: 90, tw: 20 }, REST],
  // (review 7: a thrust drives along the blade's own line, the blade level from the chamber at the hip to full
  // extension, the body lunging in (ln < 0 leans forward), the tip 0.8 m past its reach at rest)
  /* 3 thrust */    [REST, { a: -25, w: 112, ln: 0.05 }, { a: 14, w: 74, ln: -0.06 }, { a: 52, w: 38, ln: -0.2 }, { a: 88, w: 2, ln: -0.34 }, REST],   // (mid-extension at the blow: still driving)
  /* 4 dash */      [REST, { a: -40, w: 30, tw: -15, ln: 0.35 }, { a: -40, w: 30, tw: -15, ln: 0.35 }, { a: -42, w: 30, tw: -15, ln: 0.36 }, { a: -42, w: 30, tw: -15, ln: 0.36 }, { a: -40, w: 30, tw: -15, ln: 0.3 }],
  /* 5 sheathe */   [{ a: 40, w: 60 }, { a: 40, c: 40, w: 70, tw: 5 }, { a: 25, c: 75, w: 100, tw: 10 }, { a: 25, c: 75, w: 100, tw: 10 }, { a: 25, c: 75, w: 100, tw: 10 }, { a: 25, c: 75, w: 100, tw: 10 }],
  /* 6 guard */     Array(6).fill({ b: 80, w: 90, la: 10, lb: -40 }),
  /* 7 guide */     Array(6).fill({ a: 85, tw: -10 }),
  /* 8 float */     Array(6).fill({}),
  /* 9 tear */      [{}, { a: 80, c: 40, la: 80, lc: -40 }, { a: 88, c: 55, la: 88, lc: -55, ln: 0.1 }, { a: 90, b: 20, c: -30, la: 90, lb: -20, lc: 30 },
                     { a: 90, b: 35, c: -70, la: 90, lb: -35, lc: 70, ln: -0.1 }, { a: 80, b: 30, c: -80, la: 80, lb: -30, lc: 80, ln: -0.05 }],
  /* 10 still */    [{}, { a: 110, c: 25, w: 70, la: 95, lc: -30 }, { a: 110, c: 25, w: 70, la: 95, lc: -30 }, { a: 110, c: 25, w: 70, la: 95, lc: -30 },
                     { a: 110, c: 25, w: 70, la: 95, lc: -30 }, { a: 90, c: -80, w: 0, r: 90, tw: -15, la: 10 }],
  /* 11 chop II */  [REST, { a: 120, w: 40, ln: -0.08 }, { a: 180, w: 20, tw: -12, ln: -0.1 }, { a: 90, w: 10, ln: 0.15 }, { a: 28, w: 8, ln: 0.22 }, REST],   // (the follow-through's key raised: the tip went 12 cm into the ground, review 14)
  /* 12 sweep II */ [REST, { a: 80, c: -110, r: 90, tw: -21 }, { a: 88, c: -48, r: 90, tw: -30 }, { a: 90, c: 0, r: 90, ln: 0.08 }, { a: 88, c: 40, r: 90, tw: 30 }, REST],
  /* 13 thrust II */[REST, { a: -30, w: 118, ln: 0.06 }, { a: 2, w: 86, ln: -0.04 }, { a: 50, w: 40, ln: -0.22 }, { a: 92, w: -2, ln: -0.42 }, REST],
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
// xyz + facing ; stride (m), speed (m/s), off the ground 0..1, flying 0..1 ; the Sword: drawn, swing phase, swing
// kind, realm ; the robe: how far its hem is carried (x, y, z m, the figure's own axes: x right, z back), how hard it
// flutters ; x how far the figure is crouched by a landing 0..1, y how fast it flies over its cruise (fast flight)
struct Fig { pos : vec4f, anim : vec4f, sword : vec4f, cloth : vec4f, more : vec4f, attachment : vec4f }
@group(1) @binding(0) var<uniform> O : Fig;
@group(1) @binding(1) var tSh : texture_2d<f32>;      // light: the top of the land's shadow, and of the shade under crowns
@group(1) @binding(2) var sLin : sampler;
struct VOut { @builtin(position) pos : vec4f, @location(0) world : vec3f, @location(1) nrm : vec3f, @location(2) part : f32 }

// the cloth: how far along from where it hangs, 0..1 (see buildFigure); which cloth
fn clothT(part : f32) -> f32 { return clamp((part - floor(part + 0.5)) / 0.4, 0.0, 1.0); }
fn isSkirt(part : f32) -> bool { return part > 7.5 && part < 8.5; }
fn isHood(part : f32) -> bool { return part > 8.5; }
fn isSleeve(part : f32) -> bool { return part > 3.5 && part < 5.5 && part - floor(part + 0.5) > 0.0001; }
// The skirt, in the figure's own axes before it leans: the legs push it as they swing, a landing flares it out, and
// waves run round its hem (harder the harder it flutters: the wind, the speed)
fn skirtVs(p : vec3f, t : f32, legA : f32) -> vec3f {
  var q = p;
  let r = max(length(p.xz), 1e-3); let xn = p.x / r; let w = t * t;
  q.z += (p.y - 0.92) * sin(legA) * (-xn) * 0.7 * smoothstep(0.92, 0.6, p.y);
  let fl = 1.0 + 0.32 * O.more.x * t;
  q = vec3f(q.x * fl, q.y + 0.06 * O.more.x * w, q.z * fl);
  let a = atan2(p.z, p.x); let tm = F.cam.w;
  let wave = sin(a * 5.0 + tm * 7.0 + t * 2.5) * 0.6 + sin(a * 3.0 - tm * 4.3 + 1.7) * 0.4;
  let k = wave * (0.012 + 0.05 * O.cloth.w) * w;
  q.x += xn * k; q.z += (p.z / r) * k;
  return q;
}
// how freely a cloth part is carried by the air (the hem of the skirt most, the hood's cowl a little)
fn clothFree(part : f32) -> f32 {
  let t = clothT(part);
  if (isSkirt(part)) { return t * t; }
  if (isHood(part)) { return 0.18 * t * t; }
  if (isSleeve(part)) { return 0.35 * t * t; }
  return 0.0;
}
fn rotX(p : vec3f, pivotY : f32, a : f32) -> vec3f {
  let c = cos(a); let s = sin(a); let y = p.y - pivotY;
  return vec3f(p.x, pivotY + y * c - p.z * s, y * s + p.z * c);
}
// ---- the Sword's swings (figure.js: the table and its sums are the same on the CPU, figTip)
@group(1) @binding(3) var<uniform> KEYS : array<vec4f, ${SWING_KEYS_VEC4}>;   // SWING_KEYS, 4 to a vec4
@group(1) @binding(4) var tArtAlb : texture_2d_array<f32>; // Colab AI Round 2 WorldArt (Layer 10=Hero Cloak, 11=Damascus Steel)
@group(1) @binding(5) var tArtNrm : texture_2d_array<f32>;
@group(1) @binding(6) var sArt : sampler;
fn mx(a : f32) -> mat3x3f { let c = cos(a); let s = sin(a); return mat3x3f(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
fn my(a : f32) -> mat3x3f { let c = cos(a); let s = sin(a); return mat3x3f(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
fn mz(a : f32) -> mat3x3f { let c = cos(a); let s = sin(a); return mat3x3f(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
fn keyN(k : u32) -> f32 { return KEYS[k / 4u][k % 4u]; }
// A swing's key at phase q: a cubic through the keys (the tangent at each inner key the slope between its
// neighbours, steeper at the blow's own key, still at the first and the last), so the blade goes through the blow's
// key at its fastest instead of stopping on it. The same sum as swingKey on the CPU.
fn keyAt(row : u32, prm : u32, q : f32) -> f32 {
  let i = u32(step(0.2, q) + step(0.4, q) + step(0.5, q) + step(0.6, q));
  let t0 = select(select(select(select(0.6, 0.5, i == 3u), 0.4, i == 2u), 0.2, i == 1u), 0.0, i == 0u);
  let t1 = select(select(select(select(1.0, 0.6, i == 3u), 0.5, i == 2u), 0.4, i == 1u), 0.2, i == 0u);
  let tm = select(select(select(select(0.5, 0.4, i == 3u), 0.2, i == 2u), 0.0, i == 1u), 0.0, i == 0u);
  let tp = select(select(select(select(1.0, 1.0, i == 3u), 0.6, i == 2u), 0.5, i == 1u), 0.4, i == 0u);
  let k = (row * ${NP}u + prm) * ${NK}u + i;
  let p0 = keyN(k); let p1 = keyN(k + 1u);
  let m0 = select((p1 - keyN(max(k, 1u) - 1u)) / (t1 - tm), 0.0, i == 0u) * select(1.0, ${BLOW_STEEP}, i == 3u);
  let m1 = select((keyN(min(k + 2u, k - i + ${NK - 1}u)) - p0) / (tp - t0), 0.0, i == ${NK - 2}u) * select(1.0, ${BLOW_STEEP}, i == 2u);
  let h = t1 - t0; let s = clamp((q - t0) / h, 0.0, 1.0); let s2 = s * s; let s3 = s2 * s;
  return (2.0 * s3 - 3.0 * s2 + 1.0) * p0 + (s3 - 2.0 * s2 + s) * h * m0 + (3.0 * s2 - 2.0 * s3) * p1 + (s3 - s2) * h * m1;
}
fn swordVs(p : vec3f, nrm : vec3f, part : f32, armA : f32, rArm : f32, lean0 : f32, go : f32, ph : f32) -> VOut {
  let sw = O.sword;
  let kind = u32(clamp(sw.z, 0.0, 10.0) + 0.5); let two = sw.w > 1.5;
  var row = kind;
  if (two && kind == 0u) { row = 8u; }
  if (two && (kind == 1u || kind == 2u || kind == 3u)) { row = 10u + kind; }
  if (two && kind == 7u) { row = 14u; }
  let q = clamp(sw.y, 0.0, 1.0);
  let walkR = select(select(0.0, 1.0, row == 8u), 0.5, row == 0u);
  let ownL = row == 9u || row == 10u || row == 6u || row == 14u;
  // (the wrist a little behind the arm in the chops and the sweeps: the hand leads and the blade follows it through;
  // a thrust drives with the wrist locked)
  let qw = max(0.0, q - select(0.0, ${WRIST_LAG}, row == 1u || row == 2u || row == 11u || row == 12u));
  let aR = keyAt(row, 0u, q) + rArm * walkR; let bR = keyAt(row, 1u, q); let cR = keyAt(row, 2u, q);
  let wr = keyAt(row, 3u, qw); let rl = keyAt(row, 4u, qw); let tw = keyAt(row, 5u, q);
  let aL = select(armA, keyAt(row, 6u, q), ownL); let bL = keyAt(row, 7u, q); let cL = keyAt(row, 8u, q);
  let lean = lean0 + keyAt(row, 9u, q);
  let spin = select(0.0, q * 6.2831853, kind == 6u);
  let S = vec3f(0.31, 1.40, 0.0); let H = vec3f(0.31, 0.80, 0.0);
  var w = p; var n = nrm;
  if (part > 5.5 && part < 7.5) {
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
  } else if (part > 4.5 && part < 5.5) {
    let Ma = my(cR) * mz(bR) * mx(aR);
    w = Ma * (p - S) + S; n = Ma * n;
  } else if (part > 3.5 && part < 4.5) {
    let L = vec3f(-0.31, 1.40, 0.0); let Ma = my(cL) * mz(bL) * mx(aL);
    w = Ma * (p - L) + L; n = Ma * n;
  }
  // the legs are as the walk sets them (see vs); the trunk, head, arms, robe and blade twist with the swing (the
  // skirt by half: it hangs from the hips)
  if (part < 1.5 || part > 3.5) { let Mt = my(tw * select(1.0, 0.5, isSkirt(part))); w = Mt * w; n = Mt * n; }
  let Ms = my(spin); w = Ms * w; n = Ms * n;
  return finishVs(w, n, part, lean, go, ph);
}
fn finishVs(q0 : vec3f, nn0 : vec3f, part : f32, lean0 : f32, go : f32, ph : f32) -> VOut {
  let fly = clamp(O.anim.w, 0.0, 1.0);
  // (a landing crouches it: lower, leaning into it, then up again)
  let land = O.more.x;
  let lean = lean0 - 0.30 * land;
  var q0c = q0; q0c.y *= 1.0 - 0.13 * land;
  var q = rotX(q0c, 0.95 * fly, lean); var nn = rotX(nn0, 0.0, lean);
  q.y += abs(sin(ph)) * 0.05 * go;
  // (hovering it bobs gently)
  let spd = clamp(O.anim.y / 30.0, 0.0, 1.0) * fly;
  q.y += sin(F.cam.w * 2.2) * 0.035 * fly * (1.0 - spd);
  // the robe carried by the air: its hem trails, and rises as it does
  let free = clothFree(part);
  if (free > 0.0) { let tr = O.cloth.xyz; q += tr * free; q.y += 0.55 * dot(tr.xz, tr.xz) * free; }
  // (banked into a turn in flight, about the way it goes)
  let r = O.more.z * fly; let cr = cos(r); let sr = sin(r);
  let rq = vec3f(q.x * cr + (q.y - 0.95) * sr, 0.95 - q.x * sr + (q.y - 0.95) * cr, q.z);
  let rn = vec3f(nn.x * cr + nn.y * sr, -nn.x * sr + nn.y * cr, nn.z);
  q = rq; nn = rn;
  if (part > 5.5 && part < 7.5) { q += O.attachment.xyz; }
  let c = cos(O.pos.w); let s = sin(O.pos.w);
  let w = vec3f(c * q.x - s * q.z, q.y, s * q.x + c * q.z) + O.pos.xyz;
  var o : VOut;
  o.world = w; o.nrm = vec3f(c * nn.x - s * nn.z, nn.y, s * nn.x + c * nn.z); o.part = part;
  o.pos = toClipWhole(w, O.pos.xyz);              // (whole: the bend moves a body, it does not squash it; common.js)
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
  // (in fast flight the arms are swept back along the sides instead, the legs together)
  let legA = mix(swing, drift, fly) * (1.0 - 0.8 * O.more.y);
  let armA = mix(-swing * 0.8, mix(mix(0.45, 2.75, spd), -0.25, O.more.y) + drift * 0.5, fly);
  // the Sword drawn or swinging: its own arms, blade and twist (the legs walk as below)
  if (O.sword.x > 0.0 || O.sword.z > 0.5) {
    let lean = -0.16 * clamp(O.anim.y / 8.0, 0.0, 1.0) * (1.0 - fly) - mix(0.12, 1.35, spd) * fly;
    var pl = p; var nl = nrm;
    if (part > 1.5 && part < 2.5) { pl = rotX(p, 0.92, legA); nl = rotX(nrm, 0.0, legA); }
    else if (part > 2.5 && part < 3.5) { pl = rotX(p, 0.92, -legA * mix(1.0, 0.6, fly)); nl = rotX(nrm, 0.0, -legA * mix(1.0, 0.6, fly)); }
    else if (isSkirt(part)) { pl = skirtVs(p, clothT(part), legA); }
    return swordVs(pl, nl, part, armA, mix(swing * 0.8, armA, fly), lean, go, ph);
  }
  if (part > 5.5 && part < 7.5) { var o : VOut; o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.world = vec3f(0.0); o.nrm = vec3f(0.0, 1.0, 0.0); o.part = part; return o; }   // (no Sword: no blade)
  var q = p; var nn = nrm;
  if (part > 1.5 && part < 2.5) { q = rotX(q, 0.92, legA); nn = rotX(nn, 0.0, legA); }
  else if (part > 2.5 && part < 3.5) { q = rotX(q, 0.92, -legA * mix(1.0, 0.6, fly)); nn = rotX(nn, 0.0, -legA * mix(1.0, 0.6, fly)); }
  else if (part > 3.5 && part < 4.5) { q = rotX(q, 1.40, armA + 0.5 * O.more.x); nn = rotX(nn, 0.0, armA + 0.5 * O.more.x); }
  else if (part > 4.5 && part < 5.5) { let a = mix(swing * 0.8, armA, fly) + 0.5 * O.more.x; q = rotX(q, 1.40, a); nn = rotX(nn, 0.0, a); }
  else if (isSkirt(part)) { q = skirtVs(p, clothT(part), legA); }
  // lean into the run, bob with the steps (in flight: lie along the way it goes, about the hips)
  let lean = -0.16 * clamp(O.anim.y / 8.0, 0.0, 1.0) * (1.0 - fly) - mix(0.12, 1.35, spd) * fly;
  return finishVs(q, nn, part, lean, go, ph);
}
@fragment fn fs(v : VOut) -> @location(0) vec4f {
  var n = normalize(v.nrm);
  let toEye = F.cam.xyz - v.world; let dist = length(toEye); let view = toEye / dist;
  // (the cloth is a single sheet: seen from within, up the skirt or into the hood, it is its inner side, in shadow)
  let cloth = isSkirt(v.part) || isHood(v.part) || isSleeve(v.part);
  let inner = cloth && dot(n, view) < 0.0;
  if (inner) { n = -n; }
  if (v.part > 5.5 && v.part < 7.5) {
    // the Sword: forged Damascus steel (gold in realm II) that glows along its edges; the guard and grip dark
    let gold = O.sword.w > 1.5;
    let hue = select(vec3f(0.80, 0.86, 1.0), vec3f(1.0, 0.70, 0.26), gold);
    let edge = select(clamp((v.part - 6.0) / 0.8, 0.0, 1.0), 0.0, v.part > 6.9);
    var base = select(hue * 0.55, vec3f(0.10, 0.09, 0.08) + hue * 0.06, v.part > 6.9);
    var nSw = n;
    let dimS = textureDimensions(tArtAlb).x;
    if (dimS >= 32u && v.part < 6.9) {
      let lpS = v.world - O.pos.xyz;
      let sUv = vec2f(edge * 0.8, (lpS.y + lpS.z) * 2.8);
      let lodS = clamp(log2(max(dist * F.misc.w * 2.8 * f32(dimS), 1.0)), 0.0, 8.0);
      let taS = textureSampleLevel(tArtAlb, sArt, sUv, 11, lodS);
      let tnS = textureSampleLevel(tArtNrm, sArt, sUv, 11, lodS);
      let aLinS = taS.rgb * taS.rgb;
      let aLumS = max(dot(aLinS, vec3f(0.2126, 0.7152, 0.0722)), 0.02);
      base *= clamp(0.60 + 1.6 * aLumS, 0.55, 1.55) * mix(0.75, 1.08, tnS.b);
      let upS = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(nSw.y) > 0.92);
      let tgS = normalize(cross(upS, nSw)); let btS = cross(nSw, tgS);
      nSw = normalize(nSw + (tgS * (tnS.r * 2.0 - 1.0) + btS * (tnS.g * 2.0 - 1.0)) * 0.35);
    }
    let spec = pow(max(dot(reflect(-F.sunDir.xyz, nSw), view), 0.0), 28.0) * F.sunColor.a;
    var col = base * (F.sunColor.rgb * max(dot(nSw, F.sunDir.xyz), 0.0) * F.sunColor.a * 0.65 + F.skyTop.rgb * 0.55) + F.sunColor.rgb * spec * 0.95;
    col += hue * select(0.0, (0.7 + 3.3 * edge * edge * edge) * select(1.0, 1.7, gold), v.part < 6.9);
    return vec4f(airBetween(col, v.world, view, dist), 1.0);
  }
  // the robe: a deep blue, with a band of paler blue at its hem, its cuffs and round the hood's opening, and a dark
  // sash at the waist; the face in the hood's shadow, hardly seen; the legs and boots dark
  let robe = vec3f(0.030, 0.052, 0.155);
  let trim = vec3f(0.17, 0.22, 0.40);
  var c = robe;
  var nf = n;
  let t = clothT(v.part);
  let lp = v.world - O.pos.xyz;
  if (v.part > 0.5 && v.part < 1.5) { c = vec3f(0.016, 0.014, 0.018); }                    // the face, in shadow
  else if (v.part > 1.5 && v.part < 3.5) { c = vec3f(0.028, 0.030, 0.042); }               // legs, boots
  else if (v.part < 0.5) { c = mix(robe, vec3f(0.012, 0.014, 0.03), smoothstep(0.012, 0.0, abs(lp.y / (1.0 - 0.13 * O.more.x) - 1.02) - 0.035)); }   // the sash
  else if (isSkirt(v.part)) {
    c = mix(robe, trim, smoothstep(0.90, 0.94, t));
    // (folds running down it, deeper toward the hem)
    let a = atan2(lp.z, lp.x) - O.pos.w;
    let tg = vec3f(-sin(a + O.pos.w), 0.0, cos(a + O.pos.w));
    nf = normalize(n + tg * sin(a * 11.0 + t * 1.5) * (0.18 + 0.40 * t));
  }
  else if (isSleeve(v.part)) { c = mix(robe, trim, smoothstep(0.86, 0.92, t)); }
  else if (isHood(v.part)) {
    // (its rim round the face, where the cloth turns: the trim)
    let fwd = vec2f(sin(O.pos.w), -cos(O.pos.w));
    let toward = dot(normalize(lp.xz + vec2f(1e-4)), fwd);
    c = mix(robe, trim, smoothstep(0.6, 0.8, toward) * smoothstep(0.24, 0.30, t) * 0.8);
  }
  // Colab AI Round 2 WorldArt: Real SDXL + Marigold heavy woven royal cloak cloth micro-weave & normals!
  let dimC = textureDimensions(tArtAlb).x;
  if (dimC >= 32u && (cloth || v.part < 0.5)) {
    let angC = atan2(lp.z, lp.x) - O.pos.w;
    let cUv = vec2f(angC * 0.72, lp.y * 2.4);
    let lodC = clamp(log2(max(dist * F.misc.w * 2.4 * f32(dimC), 1.0)), 0.0, 8.0);
    let taC = textureSampleLevel(tArtAlb, sArt, cUv, 10, lodC);
    let tnC = textureSampleLevel(tArtNrm, sArt, cUv, 10, lodC);
    let aLinC = taC.rgb * taC.rgb;
    let aLumC = max(dot(aLinC, vec3f(0.2126, 0.7152, 0.0722)), 0.02);
    c *= clamp(0.62 + 1.15 * aLumC, 0.62, 1.42) * mix(0.74, 1.06, tnC.b);
    let upC = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(nf.y) > 0.92);
    let tgC = normalize(cross(upC, nf)); let btC = cross(nf, tgC);
    nf = normalize(nf + (tgC * (tnC.r * 2.0 - 1.0) + btC * (tnC.g * 2.0 - 1.0)) * 0.40);
  }
  // in the land's shadow or under the palms, the sun does not reach
  let Sh = textureSampleLevel(tSh, sLin, v.world.xz / F.map.x, 0.0);
  let lit = (1.0 - smoothstep(0.0, 1.2, Sh.x - v.world.y)) * (1.0 - 0.55 * smoothstep(0.0, 2.0, Sh.w - v.world.y));
  // (inside the hood, the face takes hardly any light at all)
  let hoodShade = select(1.0, 0.15, v.part > 0.5 && v.part < 1.5) * select(1.0, select(0.3, 0.12, isHood(v.part)), inner);
  let sun = max(dot(nf, F.sunDir.xyz), 0.0) * lit * hoodShade;
  var col = c * (F.sunColor.rgb * sun * F.sunColor.a + mix(vec3f(0.30, 0.27, 0.24), F.skyTop.rgb * 1.1, 0.5 + 0.5 * nf.y) * 0.5 * hoodShade);
  // the cloth's sheen at grazing angles (a soft blue), and a little rim light so it reads against anything
  let graze = pow(1.0 - abs(dot(nf, view)), 3.0);
  col += select(vec3f(0.0), vec3f(0.05, 0.08, 0.20) * (0.4 + 0.6 * lit) * graze * (F.sunColor.a * 0.25 + 0.5) * hoodShade, v.part > 3.5 || v.part < 0.5);
  col += F.skyHorizon.rgb * graze * 0.12 * hoodShade;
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
// A swing's key at phase q (the shader's keyAt): a cubic through the keys, the tangent at each inner key the slope
// between its neighbours (still at the first and the last), so the blow's key is passed at speed.
// (q comes in and the key goes out through typed arrays: this runs ten times a frame, and a double passed or returned
// across a call is boxed, as a closure is)
const _kq = new Float64Array(2);
function keyInto(row, prm, which, out, at) {
  const q = Math.min(1, Math.max(0, _kq[which]));
  const i = (q >= 0.2) + (q >= 0.4) + (q >= 0.5) + (q >= 0.6), k = (row * NP + prm) * NK + i;
  const t0 = KEY_PH[i], t1 = KEY_PH[i + 1], p0 = SWING_KEYS[k], p1 = SWING_KEYS[k + 1];
  const m0 = (i === 0 ? 0 : (p1 - SWING_KEYS[k - 1]) / (t1 - KEY_PH[i - 1])) * (i === 3 ? BLOW_STEEP : 1);
  const m1 = (i === NK - 2 ? 0 : (SWING_KEYS[k + 2] - p0) / (KEY_PH[i + 2] - t0)) * (i === 2 ? BLOW_STEEP : 1);
  const h = t1 - t0, x = Math.min(1, Math.max(0, (q - t0) / h)), x2 = x * x, x3 = x2 * x;
  out[at] = (2 * x3 - 3 * x2 + 1) * p0 + (x3 - 2 * x2 + x) * h * m0 + (3 * x2 - 2 * x3) * p1 + (x3 - x2) * h * m1;
}
const _key1 = new Float64Array(1);
export function swingKey(row, prm, q) { _kq[0] = q; keyInto(row, prm, 0, _key1, 0); return _key1[0]; }
const LEADS = row => row === 1 || row === 2 || row === 11 || row === 12;     // (the cuts whose wrist trails the arm)
function keys(row) {               // the row's ten keys at phase _kq[0] into _p (the wrist's a little behind in the cuts)
  const lag = LEADS(row) ? WRIST_LAG : 0;
  _kq[1] = _kq[0] - lag;
  for (let prm = 0; prm < NP; prm++) keyInto(row, prm, prm === 3 || prm === 4 ? 1 : 0, _p, prm);
}
// The robe's hang and the figure's landings and banks, for the shader's Fig.cloth and Fig.more (fu[12..19]): the hem
// swings like a pendulum (about 3 rad/s, lightly damped) toward where the air carries it, back from the way the
// figure goes through the air (the wind counted), more the faster, never more than ROBE.most; a landing crouches it
// for a moment, as deep as the fall was hard; a turn in flight banks it, as a bird banks.
export const ROBE = { w: 3.2, damp: 0.35, per: 0.035, most: 0.75, up: 0.25, flutter: 12, land: [3, 14], landIn: 0.07, landOut: 5.5, bank: 0.75, bankEase: 4 };
export class Robe {
  constructor() { this.x = 0; this.y = 0; this.z = 0; this.vx = 0; this.vy = 0; this.vz = 0; this.land = 0; this.landT = 9; this.bank = 0; this.yaw = null; this.fast = 0; }
  // dt s; pl: the player (x, y, z, vx, vy, vz, yaw, flying, fast, landed, windX, windZ); writes fu[12..19]
  step(dt, pl, fu) {
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    const c = Math.cos(pl.yaw), s = Math.sin(pl.yaw);
    // the air past them (their own way less the wind's), in their own axes (x right, z back)
    const rx = (pl.vx || 0) - (pl.windX || 0), rz = (pl.vz || 0) - (pl.windZ || 0), ry = pl.vy || 0;
    const lx = c * rx + s * rz, lz = -s * rx + c * rz, sp = Math.hypot(lx, lz, ry);
    const sat = sp > 1e-3 ? ROBE.most * (1 - Math.exp(-sp * ROBE.per / ROBE.most)) / sp : ROBE.per;
    const tx = -lx * sat, tz = -lz * sat, ty = Math.max(0, -ry) * ROBE.up * sat / ROBE.per * 0.02;
    const w = ROBE.w, k = w * w, d = 2 * ROBE.damp * w;
    this.vx += (k * (tx - this.x) - d * this.vx) * dt; this.x += this.vx * dt;
    this.vz += (k * (tz - this.z) - d * this.vz) * dt; this.z += this.vz * dt;
    this.vy += (k * (Math.min(ty, 0.3) - this.y) - d * this.vy) * dt; this.y += this.vy * dt;
    const L = Math.hypot(this.x, this.z); if (L > ROBE.most * 1.2) { const f = ROBE.most * 1.2 / L; this.x *= f; this.z *= f; }
    // a landing: down within landIn s, then up again
    if (pl.landed > 0) { const a = Math.min(1, Math.max(0, (pl.landed - ROBE.land[0]) / (ROBE.land[1] - ROBE.land[0]))); if (a > 0.05) { this.land = Math.max(0.3, a); this.landT = 0; } }
    this.landT += dt;
    const t = this.landT, crouch = t < ROBE.landIn ? this.land * (t / ROBE.landIn) ** 2 * (3 - 2 * t / ROBE.landIn) : this.land * Math.exp(-(t - ROBE.landIn) * ROBE.landOut);
    // a bank into a turn in flight: as a bird's, by the speed times how fast it turns (eased)
    let want = 0;
    if (this.yaw !== null && pl.flying && dt > 0) {
      let dy = pl.yaw - this.yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
      const v = Math.hypot(pl.vx || 0, pl.vz || 0);
      want = Math.max(-ROBE.bank, Math.min(ROBE.bank, Math.atan(v * (dy / dt) / 9.8)));
    }
    this.yaw = pl.yaw;
    this.bank += (want - this.bank) * Math.min(1, dt * ROBE.bankEase);
    this.fast += ((pl.flying && pl.fast ? 1 : 0) - this.fast) * Math.min(1, dt * 2);
    fu[12] = this.x; fu[13] = this.y; fu[14] = this.z; fu[15] = Math.min(1.5, sp / ROBE.flutter);
    fu[16] = crouch; fu[17] = this.fast; fu[18] = this.bank; fu[19] = 0;
    return fu;
  }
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
  const fa = 0.45 + (2.75 - 0.45) * spd, ff = fu[17] || 0, armA = (-swing * 0.8) + ((fa + (-0.25 - fa) * ff) + drift * 0.5 - (-swing * 0.8)) * fly;
  const rArm = swing * 0.8 + (armA - swing * 0.8) * fly;
  const lean0 = -0.16 * Math.min(1, Math.max(0, fu[5] / 8)) * (1 - fly) - (0.12 + (1.35 - 0.12) * spd) * fly;
  let row = kind;
  if (two && kind === 0) row = 8;
  if (two && (kind === 1 || kind === 2 || kind === 3)) row = 10 + kind;
  if (two && kind === 7) row = 14;
  const q = Math.min(1, Math.max(0, fu[9]));
  _kq[0] = q; keys(row);
  const walkR = row === 0 ? 0.5 : row === 8 ? 1 : 0;
  const aR = _p[0] + rArm * walkR, bR = _p[1], cR = _p[2], wr = _p[3], rl = _p[4], tw = _p[5], lean = lean0 + _p[9];
  const spin = kind === 6 ? q * 6.2831853 : 0;
  let hand = 1;
  if (two) {
    let u0 = Math.min(1, Math.max(0, q / 0.2)); u0 = u0 * u0 * (3 - 2 * u0);
    const e0 = row === 14 ? 0.9 : 0.75; let u1 = Math.min(1, Math.max(0, (q - e0) / (1 - e0))); u1 = u1 * u1 * (3 - 2 * u1);
    hand = row >= 10 ? u0 * (1 - u1) : (row === 8 || row === 9) ? 0 : 1;
  }
  const dy = frac === null ? 0 : BLADE_TOP + (BLADE_TIP - BLADE_TOP) * Math.min(vis, 1) * frac;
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
  { const land = fu[16] || 0, ln = lean - 0.30 * land; w[1] *= 1 - 0.13 * land;
    const pv = 0.95 * fly, c = Math.cos(ln), s = Math.sin(ln), y = w[1] - pv, z = w[2]; w[1] = pv + y * c - z * s; w[2] = y * s + z * c; }
  w[1] += Math.abs(Math.sin(ph)) * 0.05 * go;
  w[1] += Math.sin(time * 2.2) * 0.035 * fly * (1 - spd);
  { const r = (fu[18] || 0) * fly, cr = Math.cos(r), sr = Math.sin(r), x = w[0], y = w[1] - 0.95; w[0] = x * cr + y * sr; w[1] = 0.95 - x * sr + y * cr; }
  // The rig can ask for the old animation's local palm position, including the turn, and (out[6..8]) the way the
  // blade points from it, through the same turns: the traveller closes its hand round the hilt that way.
  if (frac === null) {
    out[0]=w[0]; out[1]=w[1]; out[2]=w[2]; out[3]=hand; out[4]=tw; out[5]=spin;
    if (out.length >= 11) { out[9] = tw * hand; out[10] = _p[9] * hand; }     // (the trunk's turn and lean into the cut)
    if (out.length >= 9) {
      const d = _g; d[0] = 0; d[1] = -1; d[2] = 0; apply(_n, d); apply(_m, d);
      _ang[0] = -0.15; rot(2, _a); _ang[0] = 3.14159265; rot(0, _b); mul(_a, _b, _c);
      const f = _v; f[0] = 0; f[1] = -1; f[2] = 0; apply(_c, f);
      for (let k = 0; k < 3; k++) d[k] = f[k] + (d[k] - f[k]) * hand;
      _ang[0] = tw + spin; rot(1, _a); apply(_a, d);
      const ln = lean - 0.30 * (fu[16] || 0), c = Math.cos(ln), s = Math.sin(ln), y = d[1], z = d[2]; d[1] = y * c - z * s; d[2] = y * s + z * c;
      const r = (fu[18] || 0) * fly, cr = Math.cos(r), sr = Math.sin(r), x = d[0], y2 = d[1]; d[0] = x * cr + y2 * sr; d[1] = -x * sr + y2 * cr;
      const l = Math.hypot(d[0], d[1], d[2]) || 1; out[6] = d[0] / l; out[7] = d[1] / l; out[8] = d[2] / l;
    }
    return hand > 0;
  }
  if (fu.length >= 24) { w[0]+=fu[20]; w[1]+=fu[21]; w[2]+=fu[22]; }
  const c = Math.cos(fu[3]), s = Math.sin(fu[3]);
  out[0] = c * w[0] - s * w[2] + fu[0]; out[1] = w[1] + fu[1]; out[2] = s * w[0] + c * w[2] + fu[2];
  return true;
}
