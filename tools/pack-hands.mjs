// Offline: the traveller pack with hands (format 2; baked as -v3, -v4 ...). The supplied rig has 24 joints and no finger bones, so this gives each hand five
// digits of two joints each (44 joints in all) by re-weighting the vertices of v1 in place. Nothing else changes:
// the meshes, the clips and the textures are the same bytes, so the pack is the same size give or take the header.
//   node tools/pack-hands.mjs [site/assets/hero/traveller-v1.bin.gz] [site/assets/hero/traveller-v3.bin.gz]
//   then python3 tools/inpaint-robe.py site/assets/hero/traveller-v3.bin.gz site/assets/hero/traveller-v4.bin.gz (the shipped pack)
// How the digits are found. The mesh is low-poly and its fingers are fused at the webbing, so connectivity does not
// separate them. Each hand gets a frame from its own vertices (principal axes of the vertices weighted mostly to the
// hand: along the fingers, across the knuckles, and the palm's normal), and each digit is a line from its first
// joint to its tip in that frame, read from the mesh (centroids of slices along the fingers; see DIGITS). A vertex
// near a line beyond its base goes to that digit by how near it is (a Gaussian across the line, shared with the next
// digit in the webbing) and is split between the digit's two joints across the knuckle with a smoothstep, so
// nothing tears and nothing collapses. The palm and the wrist keep their own weights.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

// (each bake gets a new name, -v3, -v4 ...: the game fetches the pack with the browser's cache forced, so a fixed
// name would keep the old weights on a phone that has it)
const [source = 'site/assets/hero/traveller-v1.bin.gz', target = 'site/assets/hero/traveller-v3.bin.gz'] = process.argv.slice(2);
const bin = gunzipSync(readFileSync(source));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
assert.equal(meta.version, 1); assert.equal(meta.parents.length, 24);
const HANDS = [{ name: 'Left', hand: 15, palm: 1 }, { name: 'Right', hand: 23, palm: -1 }];
const DIGIT_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
// Per hand, in that hand's frame, cm: [across, along, normal] of the first joint, the second joint, the tip.
// Thumb: its first joint is deep in the palm (the base of the thumb), the second where it leaves the palm.
const DIGITS = {
  Left: [
    [[2.0, 3.6, .8], [3.0, 8.6, 1.1], [1.7, 13.1, 1.2]],
    [[-.1, 10.6, -2.5], [-.1, 14.3, -2.7], [-.2, 18.6, -2.2]],
    [[-2.7, 11.0, -2.4], [-2.9, 14.6, -2.5], [-2.5, 18.9, -1.9]],
    [[-4.8, 10.4, -1.6], [-4.9, 13.6, -1.6], [-4.7, 17.4, -1.1]],
    [[-6.1, 9.4, -1.4], [-6.4, 11.9, -1.1], [-6.6, 14.8, -.1]]],
  Right: [
    [[-4.6, 4.0, -.4], [-6.3, 9.0, -.2], [-6.2, 13.9, -.4]],
    [[-5.2, 11.6, 2.7], [-5.1, 15.5, 2.8], [-5.5, 20.1, 2.4]],
    [[-3.1, 12.2, 3.0], [-3.0, 16.3, 2.7], [-3.2, 21.3, 2.0]],
    [[-1.1, 11.6, 2.5], [-.9, 15.5, 2.0], [-.8, 20.4, 1.2]],
    [[1.6, 10.5, 1.7], [1.4, 13.9, 1.4], [1.3, 18.1, .2]]]
};
const sub = (a, b) => a.map((x, i) => x - b[i]), add = (a, b) => a.map((x, i) => x + b[i]), mul = (a, s) => a.map(x => x * s);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => mul(a, 1 / Math.hypot(...a));
const sat = x => Math.max(0, Math.min(1, x)), smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const round = a => a.map(x => Math.round(x * 1e5) / 1e5);
const joint = j => meta.joints.slice(3 * j, 3 * j + 3);

// The frame of a hand: the principal axes of the vertices of the full mesh weighted mostly to it, along the
// fingers (pointing away from the wrist), across the knuckles, and the palm's normal (pointing out of the palm).
function frame({ hand, palm }) {
  const m = meta.lod[0], pts = [];
  for (let i = 0; i < m.vertices; i++) {
    const at = 4096 + m.v + 32 * i; let w = 0;
    for (let k = 0; k < 4; k++) if (bin[at + 24 + k] === hand) w += bin[at + 28 + k];
    if (w > 200) pts.push([0, 1, 2].map(l => bin.readFloatLE(at + 4 * l)));
  }
  const c = [0, 1, 2].map(l => pts.reduce((s, p) => s + p[l], 0) / pts.length);
  const C = [0, 1, 2].map(a => [0, 1, 2].map(b => pts.reduce((s, p) => s + (p[a] - c[a]) * (p[b] - c[b]), 0) / pts.length));
  const axes = [];
  for (let e = 0; e < 3; e++) {
    let v = [1, .3, .2];
    for (let it = 0; it < 400; it++) {
      let w = C.map(r => dot(r, v));
      for (const u of axes) w = sub(w, mul(u, dot(w, u)));
      v = unit(w);
    }
    axes.push(v);
  }
  const origin = joint(hand);
  let [along, across, normal] = axes;
  if (dot(along, sub(c, origin)) < 0) along = mul(along, -1);
  // DIGITS were read in exactly this frame: the signs the iteration gives for this mesh, checked here.
  assert(normal[0] > .8 && across[2] * palm < -.9, 'hand frame changed');
  return { origin, along, across, normal };
}

const names = [...meta.names], parents = [...meta.parents], joints = [...meta.joints];
const digits = [], grips = [], lines = [];
for (const H of HANDS) {
  const F = frame(H), world = q => add(F.origin, add(mul(F.across, q[0] / 100), add(mul(F.along, q[1] / 100), mul(F.normal, q[2] / 100))));
  // the palm's side: it faces the body in the rest pose (the rig's A pose)
  const P = mul(F.normal, H.palm);
  assert(P[0] * F.origin[0] < 0);
  DIGITS[H.name].forEach(([a, b, tip], d) => {
    const j1 = names.length, j2 = j1 + 1, A = world(a), B = world(b), T = world(tip);
    names.push(H.name + 'Hand' + DIGIT_NAMES[d] + '1', H.name + 'Hand' + DIGIT_NAMES[d] + '2');
    parents.push(H.hand, j1);
    joints.push(...A, ...B);
    const dir = unit(sub(T, A));
    // Curl: a positive turn takes the tip toward the palm. Spread: a positive turn takes it away from the middle
    // finger (the thumb: away from the index). Oppose (thumb): across the palm toward the little finger.
    const curl = unit(cross(dir, P));
    const middle = world(DIGITS[H.name][2][0]), index = world(DIGITS[H.name][1][0]);
    const out = d === 2 ? sub(index, middle) : d === 0 ? sub(A, index) : sub(A, middle);
    let spread = unit(P); if (dot(cross(spread, dir), out) < 0) spread = mul(spread, -1);
    const pinkyward = sub(world(DIGITS[H.name][4][0]), index);
    let oppose = unit(F.along); if (dot(cross(oppose, dir), pinkyward) < 0) oppose = mul(oppose, -1);
    digits.push({ j: j1, curl: round(curl), spread: round(spread), ...(d === 0 ? { oppose: round(oppose) } : {}) });
    lines.push({ hand: H.hand, j1, j2, A, B, T, dir, len: Math.hypot(...sub(T, A)), thumb: d === 0 });
  });
  // The grip: the point the sword's hilt passes through in a closed hand, and the hilt's way through the fist
  // (from the little finger toward the index: the blade comes out on the thumb's side).
  const knuckles = [1, 2, 3, 4].map(d => DIGITS[H.name][d][0]);
  const mid = mul(knuckles.reduce((s, q) => add(s, q), [0, 0, 0]), .25);
  const centre = world([mid[0], mid[1] - .8, mid[2]]);
  grips.push({ centre: round(add(centre, mul(P, .028))), axis: round(unit(sub(world(knuckles[0]), world(knuckles[3])))), palm: round(P) });
}

// Re-weight. For every vertex with weight on a hand: a share for each digit it is near beyond that digit's base,
// split across the knuckle between the digit's joints. The hand keeps the rest. At most four influences remain.
const stats = { moved: 0, pruned: 0 };
for (const m of meta.lod) {
  for (let i = 0; i < m.vertices; i++) {
    const at = 4096 + m.v + 32 * i;
    const w = new Map();
    for (let k = 0; k < 4; k++) if (bin[at + 28 + k]) w.set(bin[at + 24 + k], (w.get(bin[at + 24 + k]) || 0) + bin[at + 28 + k] / 255);
    const p = [0, 1, 2].map(l => bin.readFloatLE(at + 4 * l));
    let changed = false;
    for (const H of HANDS) {
      const wh = w.get(H.hand); if (!wh) continue;
      const near = lines.filter(l => l.hand === H.hand).map(l => {
        const v = sub(p, l.A), t = dot(v, l.dir), r = Math.hypot(...sub(v, mul(l.dir, t)));
        const knuckle = dot(sub(l.B, l.A), l.dir);
        const sigma = l.thumb ? .011 : .011;
        // beyond the base (the thumb's base is in the palm: it takes the ball of the thumb more gently)
        const gate = l.thumb ? smooth(-.004, .03, t) : smooth(-.018, .022, t);
        const reach = 1 - smooth(l.thumb ? .016 : .016, l.thumb ? .024 : .026, r);
        const past = gate * sat(1 - (t - l.len - .02) / .03);
        return { l, near: Math.exp(-((r / sigma) ** 2)), gate: past * reach, past, split: smooth(knuckle - .016, knuckle + .024, t) };
      });
      const total = near.reduce((s, n) => s + n.near, 0);
      if (total < 1e-9) continue;
      let given = 0;
      for (const n of near) {
        const share = wh * n.gate * n.near / total;
        if (share < 1e-4) continue;
        w.set(n.l.j1, (w.get(n.l.j1) || 0) + share * (1 - n.split));
        w.set(n.l.j2, (w.get(n.l.j2) || 0) + share * n.split);
        given += share;
      }
      // What is left beyond a digit's base, far from every line (the knuckles' outer skin, a fused web), goes to the
      // nearest digit too, by the same split: the hand keeps weight only before the digits begin, so a curled
      // finger's skin does not stay behind with the palm (that left spikes past the second knuckle).
      const best = near.reduce((a, b) => (b.near > a.near ? b : a));
      const rest = (wh - given) * best.past;
      if (rest > 1e-4) {
        w.set(best.l.j1, (w.get(best.l.j1) || 0) + rest * (1 - best.split));
        w.set(best.l.j2, (w.get(best.l.j2) || 0) + rest * best.split);
        given += rest;
      }
      if (given > 0) { w.set(H.hand, wh - given); changed = true; }
    }
    if (!changed) continue;
    stats.moved++;
    let list = [...w.entries()].filter(([, x]) => x > 1e-4).sort((a, b) => b[1] - a[1]);
    if (list.length > 4) { stats.pruned++; list = list.slice(0, 4); }
    const sum = list.reduce((s, [, x]) => s + x, 0);
    // bytes that add up to 255 exactly: the largest takes the rounding
    const bytes = list.map(([, x]) => Math.round(x / sum * 255));
    bytes[0] += 255 - bytes.reduce((s, x) => s + x, 0);
    for (let k = 0; k < 4; k++) { bin[at + 24 + k] = k < list.length ? list[k][0] : 0; bin[at + 28 + k] = k < list.length ? bytes[k] : 0; }
  }
}
const next = { ...meta, version: 2, names, parents, joints: round(joints), clipJoints: 24, digits, grips };
const header = Buffer.from(JSON.stringify(next));
assert(header.length <= 4092, 'header ' + header.length);
const start = Buffer.alloc(4096); start.writeUInt32LE(header.length, 0); header.copy(start, 4);
const packed = gzipSync(Buffer.concat([start, bin.subarray(4096)]), { level: 7 });
writeFileSync(target, packed);
console.log('Joints', names.length, 'header', header.length, 'vertices re-weighted', stats.moved, 'pruned to four', stats.pruned,
  'packed', packed.length, 'bytes (v1', readFileSync(source).length + ')');
