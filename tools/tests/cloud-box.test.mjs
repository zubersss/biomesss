// The powers' marks on the clouds: the box the engine paints in (Engine._editStampAt) and its texel spans
// (Engine._editSpans), on a stub, in node: the box grows round each stamp by the most its rim reaches, stays one
// unwrapped stretch across the map's wrap (32768 m), and its spans (a texel's margin round it) split where the map wraps
// into pieces that cover exactly the box's texels and the margin, never more than the map.
// node tools/tests/cloud-box.test.mjs
import { Engine } from '../../src/gpu/engine.js';
import { EDIT_N, EDIT_TEXEL, EDIT_FLOATS } from '../../src/gpu/wgsl/clouds.js';
const T = EDIT_N * EDIT_TEXEL;
let fails = 0;
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ' ' + JSON.stringify(info) : '')); if (!ok) fails++; };
const stub = () => ({ cloudEdit: { n: 0, sb: 0, sg: 0, has: false, box: new Float64Array(4), ox: 0, oz: 0, rx: new Int32Array(4), ry: new Int32Array(4) }, editUBO: { data: new Float32Array(EDIT_FLOATS) } });
const stamp = (e, x, z, R, b, g, h) => Engine.prototype._editStampAt.call(e, x, z, R, b, g, h);
const spans = (e, s, n, out) => Engine.prototype._editSpans.call(e, out, s, n);
const texels = (out, n) => { const set = new Set(); for (let i = 0; i < n; i++) for (let k = 0; k < out[i * 2 + 1]; k++) set.add(out[i * 2] + k); return set; };
const boxSpans = e => {
  const bx = e.cloudEdit.box, x0 = Math.floor(bx[0] / EDIT_TEXEL) - 1, z0 = Math.floor(bx[1] / EDIT_TEXEL) - 1;
  const nx = spans(e, x0, Math.ceil(bx[2] / EDIT_TEXEL) + 1 - x0, e.cloudEdit.rx), ny = spans(e, z0, Math.ceil(bx[3] / EDIT_TEXEL) + 1 - z0, e.cloudEdit.ry);
  return { x0, z0, nx, ny, wx: Math.ceil(bx[2] / EDIT_TEXEL) + 1 - x0, wz: Math.ceil(bx[3] / EDIT_TEXEL) + 1 - z0 };
};
{ // one stamp in the middle: a box of its reach (1.25 R), spans of one piece each with a texel's margin
  const e = stub(); stamp(e, 10000, 12000, 400, 1, 0, 0);
  const bx = e.cloudEdit.box, s = boxSpans(e);
  check('one stamp: box is its reach', e.cloudEdit.has && bx[0] === 10000 - 500 && bx[2] === 10000 + 500 && bx[1] === 12000 - 500 && bx[3] === 12000 + 500, Array.from(bx));
  const xs = texels(e.cloudEdit.rx, s.nx);
  check('one stamp: one span each way, margin of a texel', s.nx === 1 && s.ny === 1 && xs.has(Math.floor(9500 / EDIT_TEXEL) - 1) && xs.has(Math.ceil(10500 / EDIT_TEXEL)), { nx: s.nx, rx: Array.from(e.cloudEdit.rx) });
}
{ // a heal only never makes or widens the box
  const e = stub(); stamp(e, 10000, 12000, 400, 0, 0, 1);
  check('heal alone: no box', !e.cloudEdit.has);
}
{ // stamps either side of the wrap: one box, unwrapped, about its middle, no wider than the two reaches
  const e = stub(); stamp(e, T - 200, 5000, 300, 1, 0, 0); stamp(e, 150, 5000, 300, 0, 1, 0);
  const bx = e.cloudEdit.box, w = bx[2] - bx[0];
  check('across the wrap: one stretch', Math.abs(w - (350 + 2 * 375)) < 1e-6, { box: Array.from(bx), w });
  const s = boxSpans(e), xs = texels(e.cloudEdit.rx, s.nx);
  check('across the wrap: two spans that cover box and margin exactly', s.nx === 2 && xs.size === s.wx && [...xs].every(t => t >= 0 && t < EDIT_N), { nx: s.nx, rx: Array.from(e.cloudEdit.rx), wx: s.wx });
  // every texel the stamps' reach touches is inside the spans
  let miss = 0;
  for (const [cx, R] of [[T - 200, 375], [T + 150, 375]]) for (let x = cx - R; x <= cx + R; x += 16) if (!xs.has(((Math.floor(x / EDIT_TEXEL)) % EDIT_N + EDIT_N) % EDIT_N)) miss++;
  check('across the wrap: every reached texel in the spans', miss === 0, { miss });
}
{ // a box wider than the map: one span, the whole map
  const e = stub(); stamp(e, 1000, 1000, 30000, 1, 0, 0);
  const s = boxSpans(e);
  check('wider than the map: the whole map once', s.nx === 1 && e.cloudEdit.rx[0] === 0 && e.cloudEdit.rx[1] === EDIT_N, { rx: Array.from(e.cloudEdit.rx) });
}
{ // growth: stamps in a row widen the box by each one's reach, never shrink it
  const e = stub(); let prev = 0, grew = true;
  for (let k = 0; k < 8; k++) { stamp(e, 5000 + 700 * k, 9000, 200, 0.5, 0, 0); const w = e.cloudEdit.box[2] - e.cloudEdit.box[0]; if (w < prev) grew = false; prev = w; e.cloudEdit.n = 0; }
  check('growth: never shrinks, ends at the row and its reaches', grew && Math.abs(prev - (700 * 7 + 500)) < 1e-6, { w: prev });
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
