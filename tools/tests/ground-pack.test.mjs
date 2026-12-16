// The ground's material pack, in node (no GPU):
//   - the table of which layer fills which of the shader's eight materials (groundLayersFor);
//   - the two facts in the shader and plants.js that make the Prairie need its own table;
//   - the shipped files: header, images, size, and that pbrpack_v4.bin is the file the recipe says it built;
//   - the recipe: nine CC0 layers, every source pinned by its sha256;
//   - the real loader (loadAAAPacks) run on a stub GPU device with a fake image decoder, both ways of handing the
//     pack to the GPU (texture arrays as on the phone, the storage buffer as on the rig): which layer lands in
//     which tile, that one ground file is asked for and none twice, what is decoded, and what the loader reports.
// Usage: node tools/tests/ground-pack.test.mjs
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { groundLayersFor } from '../../src/gpu/aaapacks.js';

let failures = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { failures++; console.log('  FAIL ' + msg); } };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root));

// ---- which layer fills which of the shader's eight materials
for (const id of ['prairie', 'desert', 'snow', 'jungle', '', 'nowhere'])
  ok(same(groundLayersFor(id, 8), [0, 1, 2, 3, 4, 5, 6, 7]), `a file of eight is taken as it is (${id || 'no place'})`);
for (const id of ['desert', 'snow', 'jungle', ''])
  ok(same(groundLayersFor(id, 9), [0, 1, 2, 3, 4, 5, 6, 7]), `a file of nine: ${id || 'no place'} takes the first eight`);
ok(same(groundLayersFor('prairie', 9), [0, 1, 2, 3, 4, 5, 4, 8]), 'a file of nine: the Prairie takes the ninth as 7 and the grey rock as 6');
ok(same(groundLayersFor('prairie', 16), [0, 1, 2, 3, 4, 5, 4, 8]), 'a file of sixteen: the same');
ok(same(groundLayersFor('jungle', 3), [0, 1, 2, 2, 2, 2, 2, 2]), 'a short file: the last layer fills the rest');

// ---- why the Prairie needs it: it is drawn with the Jungle's two materials. If either line below changes, the
// ---- remap in groundLayersFor has to be looked at again (the Prairie may then read slots 3 and 4 by itself).
const plants = read('src/gpu/plants.js').toString();
const painted = read('src/gpu/wgsl/painted.js').toString();
const style = /CROWN_STYLE\s*=\s*\{([^}]*)\}/.exec(plants);
ok(!!style, 'plants.js has CROWN_STYLE');
if (style) {
  const st = Object.fromEntries(style[1].split(',').map(s => s.split(':').map(x => x.trim())).filter(p => p.length === 2));
  ok(st.prairie === '2' && st.jungle === '2', `the Prairie's trees still have the Jungle's style, 2 (prairie ${st.prairie}, jungle ${st.jungle}): if not, see groundLayersFor`);
  ok(st.snow !== '2' && st.desert !== '2', `no other place has it (snow ${st.snow}, desert ${st.desert})`);
}
ok(painted.includes('let isJungle = F.crown.w > 1.5 && F.crown.w < 2.5;'), 'the ground shader still tells the Jungle by the trees\' style: if not, see groundLayersFor');
ok(/pTile = select\(select\(4u, 6u, isJungle\), 1u, isDesert\)/.test(painted) && /else if \(isJungle\) \{\s*pTile = 7u;/.test(painted),
  'the ground shader still gives the Jungle (and so the Prairie) slots 6 and 7');
ok(plants.includes('this.engine.farView[3] = CROWN_STYLE[map.meta.id] || 2;'), 'the style still reaches the shader from CROWN_STYLE alone: if not, see groundLayersFor');
// the whole choice of material, from its first line to the end of the chain, as one pinned text (spaces aside): a new
// branch ahead of the Jungle's, or a slot changed, has to be looked at beside groundLayersFor; then put the new pin in
{
  const a = painted.indexOf('var pTile = 3u;'), b = a < 0 ? -1 : painted.indexOf('pTile = 7u;', a), c = b < 0 ? -1 : painted.indexOf('}', b);
  const block = c < 0 ? '' : painted.slice(a, c + 1).replace(/\s+/g, ' ');
  const pin = createHash('sha256').update(block).digest('hex');
  // Transport changes the sand UV and scale. Sand still uses slot 0,
  // desert rock slot 1, and only jungle uses slot 7 for ground cover.
  ok(pin === 'd5395b7dd6deb6eef6fe9929b1e67694d3acbde4d1bf17ad8ad226d742724902', `unexpected change to ground material selection (now ${pin})`);
}

// ---- the shipped files
function pack(path) {
  const b = read(path);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const h = { magic: dv.getUint32(0, true), version: dv.getUint32(4, true), srcN: dv.getUint32(12, true), count: dv.getUint32(16, true), bytes: b.byteLength, blobs: [] };
  let off = 64 + h.count * 12;
  for (let t = 0; t < h.count; t++) for (let k = 0; k < 3; k++) {
    const len = dv.getUint32(64 + t * 12 + k * 4, true);
    h.blobs.push({ t, k, off, len, head: b.subarray(off, off + 30) });
    off += len;
  }
  h.end = off;
  return h;
}
function webp(blob) {     // -> { lossy, w, h } of a simple lossy WebP ('RIFF' size 'WEBP' 'VP8 ' ...), or null
  const d = blob.head, s = (i, n) => String.fromCharCode(...d.subarray(i, i + n));
  if (blob.len < 30 || s(0, 4) !== 'RIFF' || s(8, 4) !== 'WEBP') return null;
  if (s(12, 4) !== 'VP8 ') return { lossy: false };
  if (d[23] !== 0x9d || d[24] !== 0x01 || d[25] !== 0x2a) return { lossy: false };
  return { lossy: true, w: (d[26] | (d[27] << 8)) & 0x3fff, h: (d[28] | (d[29] << 8)) & 0x3fff };
}
for (const [path, count] of [['site/assets/aaa/pbrpack_v4.bin', 9], ['site/assets/aaa/pbrpack_v3.bin', 8]]) {
  const p = pack(path);
  ok(p.magic === 0x42504D42, `${path}: magic 'BMPB'`);
  ok(p.version === 3, `${path}: version 3 (${p.version})`);
  ok(p.srcN === 1024, `${path}: images of 1024 (${p.srcN})`);
  ok(p.count === count, `${path}: ${count} layers (${p.count})`);
  ok(p.end === p.bytes, `${path}: the lengths in the table add up to the file (${p.end} of ${p.bytes})`);
  let bad = 0;
  for (const bl of p.blobs) { const w = webp(bl); if (!w || !w.lossy || w.w !== p.srcN || w.h !== p.srcN) bad++; }
  ok(bad === 0, `${path}: every image is a lossy WebP of ${p.srcN} x ${p.srcN} without alpha (${bad} are not)`);
  ok(p.bytes < 10e6, `${path}: under 10 MB (${(p.bytes / 1e6).toFixed(2)} MB)`);
}

// ---- the recipe
const man = JSON.parse(read('tools/aaa/ground_v4.json').toString());
const sha256 = (u8) => createHash('sha256').update(u8).digest('hex');
ok(/^[0-9a-f]{64}$/.test(man._pack_sha256 || '') && sha256(read('site/assets/aaa/pbrpack_v4.bin')) === man._pack_sha256,
  'site/assets/aaa/pbrpack_v4.bin is the file the recipe built (ground_v4.json _pack_sha256): after a rebuild, put the new one in');
// the recipe itself is pinned too (what the pack is made from: size, quality, layers, sources, prep steps; keys in order,
// as JSON): a recipe changed without a rebuild would else pass for the shipped file's. After rebuilding from a changed
// recipe (tools/aaa/ground_build.py) put both new values in: _pack_sha256 from the build's last line, this one from here.
{
  const canon = (v) => Array.isArray(v) ? v.map(canon) : (v && typeof v === 'object') ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
  const made = {}; for (const k of ['size', 'quality', 'precompensate', 'layers', '_sources', '_prep']) made[k] = man[k];
  const now = sha256(JSON.stringify(canon(made)));
  ok(now === man._recipe_sha256, `ground_v4.json is the recipe the shipped pack was built from (_recipe_sha256; the recipe is now ${now})`);
}
ok(man._sources.every(s => s.sha256 && Object.keys(s.sha256).length > 0 && Object.values(s.sha256).every(h => /^[0-9a-f]{64}$/.test(h))),
  'ground_v4.json: every source file is pinned by its sha256');
ok(man._sources.every(s => s.from !== 'ambientcg' || (Object.keys(s.sha256 || {}).length === 1 && s.sha256[s.file])),
  'ground_v4.json: each ambientCG zip is pinned under its own name');
ok(man._sources.every(s => s.from !== 'polyhaven' || Object.keys(s.sha256 || {}).length === s.maps.length),
  'ground_v4.json: each Poly Haven entry pins as many files as it has maps');
ok(Array.isArray(man.layers) && man.layers.length === 9, 'ground_v4.json: nine layers');
ok(man.layers.every(l => l.license === 'CC0 1.0' && /polyhaven\.com|ambientcg\.com/.test(l.url || '')), 'ground_v4.json: every layer names its CC0 source');
ok(Array.isArray(man._sources) && man._sources.length > 0 && man._sources.every(s => s.from === 'polyhaven' || s.from === 'ambientcg'),
  'ground_v4.json: scans come from Poly Haven and ambientCG only');
const dirs = new Set(man._sources.map(s => s.dir));
const prepOut = new Set((man._prep || []).map(st => st.find(a => a.startsWith('prep/') && !/\.(png|jpg)$/.test(a) && st.indexOf(a) >= 2)).filter(Boolean));
let loose = [];
for (const l of man.layers) for (const k of ['albedo', 'height', 'rough', 'ao', 'normal']) {
  const v = l[k];
  if (typeof v !== 'string') continue;
  const dir = v.split('#')[0].split('/').slice(0, -1).join('/');
  if (!dirs.has(dir) && ![...prepOut].some(p => dir === p) && !(man._prep || []).some(st => st.includes(dir))) loose.push(v);
}
ok(loose.length === 0, 'ground_v4.json: every map comes from a fetched scan or a prep step (' + loose.join(', ') + ')');

// ---- the real loader on a stub device. The fake decoder knows each image of the file by its bytes and paints it
// ---- with one number, layer * 10 + (1 albedo | 2 normal | 3 height and roughness), so what reaches the GPU says
// ---- which layer it came from.
const sha1 = (u8) => createHash('sha1').update(u8).digest('hex');
globalThis.GPUTextureUsage = { TEXTURE_BINDING: 4, COPY_DST: 2, RENDER_ATTACHMENT: 16, COPY_SRC: 1 };
globalThis.GPUBufferUsage = { STORAGE: 128, COPY_DST: 8 };
const blobId = new Map();
let decodes = [], fetched = [];
globalThis.createImageBitmap = async (blob, opt) => {
  const id = blobId.get(sha1(new Uint8Array(await blob.arrayBuffer())));
  decodes.push(id === undefined ? -1 : id);
  return { id: id === undefined ? 255 : id, n: opt.resizeWidth, close() {} };
};
globalThis.OffscreenCanvas = class {
  constructor(w, h) { this.w = w; this.h = h; }
  getContext() {
    const self = this;
    return { drawImage(bmp) { self.bmp = bmp; }, getImageData() { return { data: new Uint8ClampedArray(self.w * self.h * 4).fill(self.bmp.id) }; } };
  }
};
function stubDevice() {
  const log = { tex: [], writes: [], bufs: [] };
  const device = {
    limits: { maxStorageBufferBindingSize: 134217728 },
    createTexture(desc) { log.tex.push(desc); return { desc, createView() { return {}; }, destroy() {} }; },
    createBuffer(desc) { return { desc, destroy() {} }; },
    queue: {
      writeTexture(dst, data, layout, size) {
        const label = dst.texture.desc.label;
        if (/pbr terrain/.test(label)) log.writes.push({ alb: label.includes('albedo'), mip: dst.mipLevel || 0, layer: dst.origin ? dst.origin[2] : -1, n: size[0], px: Array.from(data.subarray(0, 4)) });
      },
      writeBuffer(buf, off, data) { if (/pbr terrain atlas/.test(buf.desc.label)) log.bufs.push(data); },
    },
  };
  return { device, log };
}
let runs = 0;
async function load({ place, tex, search, missing = false, issues = [], revisit = false }) {
  const file = search.includes('ground=3') ? 'pbrpack_v3.bin' : 'pbrpack_v4.bin';
  const bytes = read('site/assets/aaa/' + file), p = pack('site/assets/aaa/' + file);
  blobId.clear();
  for (const bl of p.blobs) blobId.set(sha1(bytes.subarray(bl.off, bl.off + bl.len)), bl.t * 10 + bl.k + 1);
  decodes = []; fetched = [];
  const requests = [];
  globalThis.location = { search };
  globalThis.fetch = async (url, init) => {
    fetched.push(url);
    const m = /^\.\/assets\/aaa\/(pbrpack_v\d+\.bin)$/.exec(url);
    if (!m || missing) return { ok: false, status: 404 }; // absent files have neutral textures
    const issue = issues[requests.length];
    requests.push(init?.cache || 'default');
    if (issue === 'network') throw new TypeError('offline');
    if (typeof issue === 'number') return {ok:false,status:issue};
    const b = read('site/assets/aaa/' + m[1]);
    const end = b.byteOffset + b.byteLength - (issue === 'short' ? 1 : 0);
    return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, end) };
  };
  const mod = await import(`../../src/gpu/aaapacks.js?run=${runs++}`);   // a fresh module: its fetch cache starts empty
  const { device, log } = stubDevice();
  const aaa = await mod.loadAAAPacks(device, place, tex);
  if (revisit) await mod.loadAAAPacks(stubDevice().device, place, tex);
  const tiles = [];        // per tile: the layer its albedo, its normal and its height+roughness came from
  if (tex) {
    for (let t = 0; t < 8; t++) {
      const a = log.writes.find(w => w.alb && w.layer === t && w.mip === 0), n = log.writes.find(w => !w.alb && w.layer === t && w.mip === 0);
      // albedo texel = [A, A, A, C]; normal texel = [B, B, C, B]
      tiles.push(a && n ? [a.px[0], n.px[0], a.px[3], n.px[2]] : null);
    }
  } else if (log.bufs.length === 1) {
    const d = log.bufs[0], stride = (512 * 512 * 341 / 256) * 2;
    for (let t = 0; t * stride < d.length; t++) tiles.push([d[t * stride] & 255, d[t * stride + 1] & 255, d[t * stride] >>> 24, (d[t * stride + 1] >>> 16) & 255]);
  }
  const layerOf = tiles.map(x => (x && x[0] % 10 === 1 && x[1] === x[0] + 1 && x[2] === x[0] + 2 && x[3] === x[0] + 2) ? (x[0] - 1) / 10 : -1);
  return { aaa, log, layerOf, file, requests, decodes: decodes.slice(), fetched: fetched.filter(u => /pbrpack/.test(u)) };
}
const realLog = console.warn;
for (const tex of [true, false]) {
  const how = tex ? 'texture arrays' : 'storage buffer';
  for (const search of ['', '?ground=3']) {
    for (const place of ['prairie', 'desert', 'snow', 'jungle']) {
      const r = await load({ place, tex, search });
      const nine = r.file === 'pbrpack_v4.bin';
      const want = (nine && place === 'prairie') ? [0, 1, 2, 3, 4, 5, 4, 8] : [0, 1, 2, 3, 4, 5, 6, 7];
      const tag = `${how}, ${r.file}, ${place}`;
      ok(same(r.layerOf, want), `${tag}: tiles hold layers ${want.join(' ')} (${r.layerOf.join(' ')}), each tile's three images from one layer`);
      ok(r.fetched.length === 1 && r.fetched[0] === './assets/aaa/' + r.file, `${tag}: one ground file asked for, this one (${r.fetched.join(', ')})`);
      const wantDec = [...new Set(want)].flatMap(l => [l * 10 + 1, l * 10 + 2, l * 10 + 3]).sort((a, b) => a - b);
      ok(same(r.decodes.slice().sort((a, b) => a - b), wantDec), `${tag}: decodes the ${wantDec.length} images it shows, each once (${r.decodes.length})`);
      ok(r.aaa.hasPbr === true && r.aaa.groundPack === `${r.file}, ${nine ? 9 : 8} layers, ${read('site/assets/aaa/' + r.file).byteLength} bytes`, `${tag}: reports the pack (${r.aaa.groundPack})`);
      if (tex) {
        const sizes = r.log.tex.filter(d => /pbr terrain/.test(d.label)).map(d => d.size.join('x') + '/' + d.mipLevelCount);
        ok(same(sizes, ['512x512x8/10', '512x512x8/10']), `${tag}: two arrays of eight 512 tiles with all their mips, as with the old pack (${sizes.join(', ')})`);
      } else {
        ok(r.log.bufs.length === 1 && r.log.bufs[0].byteLength === 8 * (512 * 512 * 341 / 256) * 8, `${tag}: a buffer of eight 512 tiles, as with the old pack`);
      }
    }
  }
  // the new file missing: no other file is asked for in its place, and the loader says the ground has none
  console.warn = () => {};
  const r = await load({ place: 'jungle', tex, search: '', missing: true });
  console.warn = realLog;
  ok(r.fetched.length === 1 && r.fetched[0] === './assets/aaa/pbrpack_v4.bin', `${how}, pack missing: asked for once, nothing in its place (${r.fetched.join(', ')})`);
  ok(r.aaa.hasPbr === false && r.aaa.groundPack === 'none' && r.decodes.length === 0, `${how}, pack missing: reported as none (${r.aaa.groundPack})`);
  ok(r.aaa.groundStatus === 'HTTP 404', 'permanent HTTP failure recorded');
}
// A transient failure, a partial response, an intentional opt-out and an
// unavailable server must all be distinguishable in the phone report.
const probe = (issues, search = '', revisit = false) => load({place:'prairie',tex:true,issues,search,revisit});
console.warn = () => {};
for (const issue of [503, 'network', 'short']) {
  const r = await probe([issue]);
  ok(same(r.requests, ['default','reload']), `${issue}: one fresh retry`);
  ok(r.fetched.every(u => u === './assets/aaa/pbrpack_v4.bin'), 'no substitution');
  ok(r.aaa.hasPbr && r.aaa.groundStatus.startsWith('recovered after '), `${issue}: visible recovery`);
  ok(r.decodes.length === 21 && r.layerOf[7] === 8, `${issue}: no partial decode or changed layers`);
}
const failed = await probe(['short',503]);
ok(!failed.aaa.hasPbr && failed.requests.length === 2 && failed.aaa.groundStatus.endsWith('then HTTP 503'), 'stop on second failure');
const off = await probe([], '?aaa=0');
ok(!off.aaa.hasPbr && !off.fetched.length && off.aaa.groundStatus.includes('disabled'), 'disabled packs stay off');
const before = await probe([503], '?packretry=0');
ok(before.aaa.groundStatus === 'HTTP 503' && before.fetched.length === 1 && !before.aaa.hasPbr, 'compare single request');
const saved = await probe([503], '?ground=3', true);
ok(saved.fetched.length === 2 && saved.aaa.groundPack.startsWith('pbrpack_v3.bin'), 'reuse recovered v3 file across loads');
const clean = await probe([], '', true);
ok(clean.aaa.groundStatus === 'ready' && clean.fetched.length === 1, 'healthy load still fetches once');
console.warn = realLog;
delete globalThis.location;

console.log(failures ? `ground-pack: ${failures} FAILED of ${checks}` : `ground-pack: ${checks} checks PASS`);
process.exit(failures ? 1 : 0);
