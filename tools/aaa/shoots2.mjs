// Grow the second set of leaf sprays for the tree meshes: node tools/aaa/shoots2.mjs [preview.png]
//
// The first set (shoots.mjs) drew each spray with a hundred or so large blades. On a card three metres across an oak
// leaf came out 40 cm long, and a birch looked like a dozen giant leaves on poles. Here the leaves are half that size or
// less and many more, they sit in groups along forked twigs with sky between them, and each one shades those behind it.
// The tall pine gets tufts of long needles. All of it is drawn by this file; the only thing taken from the older packs
// is each layer's average colour, so the trees keep their place in the picture's colours and match the distant ones.
// The petiole is at (0.5, 1), where the card is pinned to its branch.
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { readAtlas } from '../../src/gpu/forest-light.js';

const n = 512, S = 3, N = n * S;
const olds = readAtlas(await readFile('site/assets/aaa/pen_forest_foliage_mobile.bin'), 0x47464d42, 3, 12);
const first = readAtlas(await readFile('site/assets/aaa/shoots_v1.bin'), 0x50534d42, 1, 4);
const { PI, sin, cos, exp, abs, max, min, pow, hypot, floor, atan2 } = Math;
const clamp = (x, a = 0, b = 255) => x < a ? a : x > b ? b : x;

// layer; leaf length in 512ths of the card; width over length; side shoots; leaves on each; how far shoots reach; colour from
const TYPES = [
  { layer: 0, name: 'oak', size: 40, ratio: .60, shoots: 14, leaves: 17, reach: 196, from: first[0] },
  { layer: 4, name: 'thorn', size: 23, ratio: .42, shoots: 18, leaves: 34, reach: 198, paired: true, from: first[1] },
  { layer: 6, name: 'birch', size: 32, ratio: .74, shoots: 14, leaves: 17, reach: 196, droop: .5, from: first[2] },
  { layer: 7, name: 'long-needled pine', needles: true, size: 64, shoots: 14, reach: 172, from: olds[7] },
  { layer: 9, name: 'rainforest', size: 50, ratio: .46, shoots: 12, leaves: 13, reach: 186, from: first[3] },
  { layer: 11, name: 'bush', size: 31, ratio: .62, shoots: 15, leaves: 18, reach: 200, from: olds[11] },
];
const curve = (a, b, c, t) => (1 - t) * ((1 - t) * a + t * b) + t * ((1 - t) * b + t * c);
const at = (p, t) => [curve(p[0], p[2], p[4], t), curve(p[1], p[3], p[5], t)];
const heading = (p, t) => atan2((1 - t) * (p[3] - p[1]) + t * (p[5] - p[3]), (1 - t) * (p[2] - p[0]) + t * (p[4] - p[2]));

// Half the width of a blade at s along it (0 stalk, 1 tip), on one side
function blade(layer, s, side, own) {
  if (s <= 0 || s >= 1) return 0;
  if (layer === 0) {              // oak: rounded lobes, broadest past the middle
    const lobes = pow(.5 - .5 * cos(2 * PI * (3.6 * s + .10 * side + .1 * own)), .75);
    return pow(sin(PI * pow(s, .86)), .62) * (.50 + .62 * s) * (.60 + .44 * lobes);
  }
  if (layer === 6) return min(1, 4.2 * s) * pow(1 - s, .78) * 1.42 * (.93 + .10 * abs(((s * 13 + .3 * side) % 1) * 2 - 1));   // birch: a toothed triangle
  if (layer === 9) return pow(sin(PI * pow(s, .82)), .74) * (1.08 - .22 * s);                                              // rainforest: long, with a drip tip
  return pow(sin(PI * pow(s, .92)), .70);
}

async function mean(row) {
  const [c, m] = await Promise.all([row[0], row[2]].map(b => sharp(b).removeAlpha().raw().toBuffer()));
  const sum = [0, 0, 0]; let k = 0;
  for (let i = 0; i < c.length; i += 3) if (m[i] >= 128) { k++; for (let j = 0; j < 3; j++) sum[j] += c[i + j]; }
  return sum.map(x => x / k);
}

async function bake(type) {
  const { layer, size, ratio, needles } = type, target = await mean(type.from);
  let seed = 90173 + 7 * layer;
  const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 1 | seed), seed ^= seed + Math.imul(seed ^ seed >>> 7, 61 | seed), seed ^ seed >>> 14) >>> 0) / 4294967296;
  // lum: brightness and warmth of the green; bark: 1 where wood; nrm: side to side and up-down lean; depth: shade under leaves
  const lum = new Float32Array(N * N), warm = new Float32Array(N * N), bark = new Uint8Array(N * N), on = new Uint8Array(N * N);
  const nx = new Float32Array(N * N), ny = new Float32Array(N * N), thin = new Float32Array(N * N);
  const twigs = [], leaves = [];

  const hang = (p, t, side, k, z) => leaves.push({ base: at(p, t), z: z + .25 * rnd(), len: size * k * (.74 + .46 * rnd()),
    angle: heading(p, t) + side * (1.02 - .50 * t + .55 * (rnd() - .5)) + (type.droop || 0) * (rnd() - .35) * .8,
    tilt: .50 + .50 * rnd(), light: .80 + .34 * rnd(), warm: rnd(), curl: (rnd() - .5) * .34, lean: [rnd() - .5, rnd() - .5], own: rnd() });
  const dress = (p, count, k, z) => {
    for (let i = 0; i < count; i++) {
      const pair = type.paired ? floor(i / 2) / (count / 2) : (i + .5 * rnd()) / count;
      hang(p, min(.97, .20 + .80 * pow(pair, .82)), i % 2 ? -1 : 1, k * (1 - .10 * pair), z);
    }
    for (const a of type.paired ? [0] : [-.5, .5, 0]) hang(p, 1, a, k, z + .1);
  };
  const tuft = (p, k, z) => {
    const h = heading(p, 1), [x, y] = at(p, 1), [bx, by] = at(p, .72);
    for (let i = 0; i < 92; i++) {
      const s = rnd(), a = h + (rnd() + rnd() - 1) * 1.75;
      leaves.push({ base: [bx + (x - bx) * s, by + (y - by) * s], z: z + .5 * rnd(), len: size * k * (.66 + .44 * rnd()), angle: a,
        tilt: 1, light: .66 + .60 * rnd(), warm: rnd(), curl: .20 * (rnd() - .5) + .10 * cos(a), lean: [cos(a + 1.57) * .5, sin(a + 1.57) * .5], own: rnd() });
    }
  };
  const main = [256, 513, 246 + 8 * rnd(), 330, 262, needles ? 118 : 74];
  twigs.push({ p: main, w: needles ? 7 : 5.4 });
  if (needles) tuft(main, 1.05, .75); else dress(main, 12, 1, .30);
  for (let i = 0; i < type.shoots; i++) {
    const f = (i + .30 * rnd()) / type.shoots, t = .16 + .80 * f, side = i % 2 ? 1 : -1, [x, y] = at(main, t);
    const span = type.reach * (.70 + .42 * rnd()) * (1 - .62 * pow(f, 1.8)) * (f < .12 ? .74 : 1);
    const lift = span * (.24 + .62 * f + .22 * (rnd() - .5));
    const tip = [clamp(x + side * span, 26, 486), clamp(y - lift, 24, 500)];
    const p = [x, y, x + side * span * .52, y - lift * (.18 + .16 * rnd()), tip[0], tip[1]], z = .2 + .6 * rnd();
    twigs.push({ p, w: (needles ? 3.6 : 2.7) - f });
    if (needles) { tuft(p, 1 - .14 * f, z); } else dress(p, type.leaves, 1 - .10 * f, z);
    // each shoot forks once or twice, so the leaves stand in groups with gaps between them
    for (const u of f < .72 ? [.24, .46, .70] : [.34, .62]) {
      const [a, b] = at(p, u), h = heading(p, u) - side * (.72 + .3 * rnd()) * (u > .5 ? -1 : 1), l = span * (.34 + .14 * rnd());
      const q = [a, b, a + cos(h) * l * .5, b + sin(h) * l * .5 - 3, clamp(a + cos(h) * l, 22, 490), clamp(b + sin(h) * l - 6, 20, 498)];
      twigs.push({ p: q, w: needles ? 2.4 : 1.5 });
      if (needles) tuft(q, .84, z - .1); else dress(q, floor(type.leaves * .62), .90, z - .08);
    }
  }
  for (const { p, w } of twigs) for (let i = 0; i <= 1400; i++) {
    const t = i / 1400, [x, y] = at(p, t).map(v => v * S), r = max(1.0, w * (1 - .74 * t)) * S * .5 + .5;
    for (let b = max(0, floor(y - r)); b <= min(N - 1, y + r); b++) for (let a = max(0, floor(x - r)); a <= min(N - 1, x + r); a++) {
      const d = hypot(a - x, b - y); if (d > r) continue;
      const j = b * N + a; on[j] = bark[j] = 1; lum[j] = 1.02 - .45 * d / r + .10 * sin(i * .21); nx[j] = (a - x) / r * .6; ny[j] = 0; thin[j] = .05;
    }
  }
  leaves.sort((a, b) => a.z - b.z);
  for (const L of leaves) {
    const len = L.len * S, [x, y] = L.base.map(v => v * S), dx = cos(L.angle), dy = sin(L.angle);
    const half = needles ? .72 * S : len * ratio * .5 * L.tilt, pad = half + len * .22 + 6 * S;
    const x0 = max(0, floor(x + min(0, len * dx) - pad)), x1 = min(N - 1, x + max(0, len * dx) + pad);
    const y0 = max(0, floor(y + min(0, len * dy) - pad)), y1 = min(N - 1, y + max(0, len * dy) + pad);
    // the shade it throws on what is already there, down and a little to one side
    const drop = (needles ? 1.5 : 4) * S, soft = (needles ? 1.2 : 5) * S, dark = needles ? .16 : .34;
    for (let b = floor(y0); b <= y1; b++) for (let a = floor(x0); a <= x1; a++) {
      const j = b * N + a; if (!on[j]) continue;
      const px = a - x - drop * .3, py = b - y - drop, t = (px * dx + py * dy) / len; if (t < 0 || t > 1) continue;
      const v = abs(py * dx - px * dy - len * L.curl * t * t) - half * sin(PI * t);
      if (v < soft) lum[j] *= 1 - dark * (1 - clamp(v / soft, 0, 1)) * (.5 + .5 * sin(PI * t));
    }
    for (let b = floor(y0); b <= y1; b++) for (let a = floor(x0); a <= x1; a++) {
      const t = ((a - x) * dx + (b - y) * dy) / len; if (t < 0 || t >= 1) continue;
      const off = (b - y) * dx - (a - x) * dy - len * L.curl * t * t, side = off > 0 ? 1 : -1;
      const s = needles ? t : (t - .10) / .90;
      const r = needles ? half * (1 - .55 * t) : max(t < .16 ? .62 * S : 0, half * blade(layer, s, side, L.own)); if (abs(off) > r || r <= 0) continue;
      const u = off / r, v = abs(u), j = b * N + a;
      if (needles) { lum[j] = L.light * (.70 + .38 * t) * (1.08 - .30 * v); warm[j] = .30 * L.warm + .35 * t; }
      else {
        const mid = exp(-off * off / (S * S * .55)), vein = pow(.5 + .5 * cos(s * 2 * PI * 5.5 - v * 3.2), 8) * (1 - v) * (1 - v);
        lum[j] = L.light * (.90 + .10 * s + .10 * u + .26 * mid + .12 * vein - .10 * v * v); warm[j] = .55 * L.warm + .30 * s + .20 * mid;
      }
      on[j] = 1; bark[j] = 0;
      const fold = side * (.18 + .30 * v);
      nx[j] = -dy * fold + L.lean[0] * .7; ny[j] = dx * fold + L.lean[1] * .7; thin[j] = needles ? .30 : .52 + .26 * s - .2 * exp(-off * off / (S * S));
    }
  }
  // down to 512: colour and lean averaged over the covered part, the cut from the share covered
  const rgb = new Float32Array(n * n * 3), nrm = new Float32Array(n * n * 3), cut = new Uint8ClampedArray(n * n * 3), full = new Uint8Array(n * n);
  let covered = 0; const sum = [0, 0, 0]; let green = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let k = 0, r = 0, g = 0, b = 0, ax = 0, ay = 0, sh = 0, th = 0, wood = 0;
    for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
      const j = (y * S + v) * N + x * S + u; if (!on[j]) continue; k++;
      const l = lum[j], w = warm[j];
      if (bark[j]) { r += 104 * l; g += 78 * l; b += 50 * l; wood++; }
      else { r += target[0] * l * (.84 + .42 * w); g += target[1] * l * (.97 + .07 * w); b += target[2] * l * (1.10 - .34 * w); }
      ax += nx[j]; ay += ny[j]; sh += clamp(l, .25, 1.15); th += thin[j];
    }
    const i = (y * n + x) * 3; if (!k) continue;
    full[y * n + x] = 1; rgb[i] = r / k; rgb[i + 1] = g / k; rgb[i + 2] = b / k; nrm[i] = ax / k; nrm[i + 1] = ay / k; nrm[i + 2] = sh / k;
    cut[i] = 255 * k / S / S; cut[i + 1] = 255 * th / k; cut[i + 2] = 178;
    if (cut[i] >= 128) { covered++; if (!wood) { green++; for (let c = 0; c < 3; c++) sum[c] += rgb[i + c]; } }
  }
  // the older layer's average colour, exactly
  const gain = target.map((t, c) => t / (sum[c] / green));
  const data = new Uint8ClampedArray(n * n * 3), xyz = new Uint8ClampedArray(n * n * 3);
  for (let i = 0; i < n * n * 3; i += 3) if (full[i / 3]) for (let c = 0; c < 3; c++) {
    data[i + c] = rgb[i + c] * gain[c]; xyz[i + c] = c < 2 ? 128 + 105 * nrm[i + c] : 92 + 150 * (nrm[i + 2] - .25);
  }
  // carry the paint a few pixels outwards, so nothing dark shows at the edges from afar
  let ring = full.slice();
  for (let step = 0; step < 10; step++) {
    const next = ring.slice();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x; if (ring[i]) continue;
      for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (a >= 0 && b >= 0 && a < n && b < n && ring[b * n + a]) {
        const f = (b * n + a) * 3; for (let c = 0; c < 3; c++) { data[i * 3 + c] = data[f + c]; xyz[i * 3 + c] = xyz[f + c]; if (c) cut[i * 3 + c] = cut[f + c]; }
        next[i] = 1; break;
      }
    }
    ring = next;
  }
  for (let i = 0; i < n * n; i++) if (!ring[i]) { data.set(target, 3 * i); xyz.set([128, 128, 190], 3 * i); cut.set([0, 120, 178], 3 * i); }
  console.log(type.name.padEnd(18), 'layer', layer, leaves.length, 'leaves, covers', (covered / n / n).toFixed(3), 'mean', target.map(x => x | 0).join(','));
  const pack = (px, mask) => sharp(Buffer.from(px.buffer), { raw: { width: n, height: n, channels: 3 } }).webp(mask ? { lossless: true, effort: 5 } : { quality: 86, effort: 5 }).toBuffer();
  const shown = Buffer.alloc(n * n * 4); for (let i = 0; i < n * n; i++) { shown.set(data.subarray(3 * i, 3 * i + 3), 4 * i); shown[4 * i + 3] = cut[3 * i]; }
  return { streams: await Promise.all([pack(data), pack(xyz), pack(cut, true)]), shown };
}

const done = await Promise.all(TYPES.map(bake));
const header = Buffer.alloc(64 + TYPES.length * 12);
header.write('BMSP'); header.writeUInt32LE(2, 4); header.writeUInt32LE(n, 12); header.writeUInt32LE(TYPES.length, 16);
done.flatMap(d => d.streams).forEach((s, i) => header.writeUInt32LE(s.length, 64 + 4 * i));
const file = Buffer.concat([header, ...done.flatMap(d => d.streams)]);
await writeFile('site/assets/aaa/shoots_v2.bin', file); console.log(file.length, 'bytes');
if (process.argv[2]) await sharp({ create: { width: n * 3, height: n * 2, channels: 3, background: '#8aa0c0' } })
  .composite(done.map((d, i) => ({ input: d.shown, raw: { width: n, height: n, channels: 4 }, left: i % 3 * n, top: floor(i / 3) * n }))).png().toFile(process.argv[2]);
