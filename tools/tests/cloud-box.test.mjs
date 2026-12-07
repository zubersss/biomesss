// The powers' marks on the clouds: the box the engine paints in (Engine._editStampAt) and its texel spans
// (Engine._editSpans), on a stub, in node: the box grows round each stamp by the most its rim reaches, stays one
// unwrapped stretch across the map's wrap (32768 m), and its spans (a texel's margin round it) split where the map wraps
// into pieces that cover exactly the box's texels and the margin, never more than the map. And the pace of the
// paintings (Engine._cloudEdits, perf-lean): once EDIT_EVERY seconds of stamping (every fourth frame at 30 fps),
// the stamps' rates times the seconds painted, so a power marks the clouds as much a second at any frame rate, and a
// stamp shorter than EDIT_EVERY, or a hold's last frames, still land.
// node tools/tests/cloud-box.test.mjs
import { Engine, EDIT_EVERY, EDIT_MOST, STORMS, STORM_FLOATS } from '../../src/gpu/engine.js';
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
// The pace of the paintings: a heat brush (kind 2, 34 m, full: a burn of 0.6 a second at its middle) held for some
// frames over a stub engine, then let go. Returns the frames painted on and the burn painted in all (the stamp's
// rate times the seconds each painting stood for).
const paintStub = () => {
  const e = stub();
  Object.assign(e.cloudEdit, { bx: 0, by: 0, acc: 0, fade: 0, run: false, live: false, sh: 0 });
  e.parts = { clouds: true }; e._editStamp = Engine.prototype._editStampAt.bind(e); e._editSpans = Engine.prototype._editSpans;
  e._gath = { on: false, hole: false, heal: [0, 1, 2, 3].map(() => ({ mx: 0, mz: 0, R: 0, left: 0, wait: 0 })), next: 0 };
  e.skyFx = { storms: new Float32Array(STORMS * STORM_FLOATS) }; e.device = { queue: { writeBuffer() {} } };
  return e;
};
const hold = (frames, dt) => {
  const e = paintStub(), brushes = new Float32Array(96), u = new Float32Array(400);
  const scene = { world: { brushes, dt, skyB: null, sky: null, sword: null }, hole: null };
  const painted = []; let burn = 0;
  for (let f = 0; f < frames + 3; f++) {
    brushes.fill(0);
    if (f < frames) brushes.set([3000, 3000, 34, 2, 0, 0, 1, 0, 0, 0, 0, 1], 0);
    Engine.prototype._cloudEdits.call(e, scene, u, 0, 0);
    if (e.cloudEdit.run) { painted.push(f); burn += e.editUBO.data[8]; }
  }
  return { painted, burn };
};
check('pace: painted once 0.12 s of stamping has gathered, and one painting never stands for more than EDIT_MOST, which stays above it', EDIT_EVERY === 0.12 && EDIT_MOST > EDIT_EVERY, { EDIT_EVERY, EDIT_MOST });
{ const h = hold(90, 1 / 30);
  check('pace, 30 fps: every fourth frame (not every other), and the burn painted is the rate times the 3 s held', h.painted.slice(0, 5).join() === '3,7,11,15,19' && h.painted.length <= 25 && Math.abs(h.burn - 0.6 * 3) < 1e-4, { painted: h.painted, burn: h.burn }); }
{ const h = hold(180, 1 / 60);
  check('pace, 60 fps: every eighth frame, the same burn a second', h.painted.slice(0, 3).join() === '7,15,23' && Math.abs(h.burn - 0.6 * 3) < 1e-4, { painted: h.painted.slice(0, 6), burn: h.burn }); }
{ const h = hold(20, 0.1);
  check('pace, 10 fps: every other frame (0.2 s each), the same burn a second', h.painted.slice(0, 3).join() === '1,3,5' && Math.abs(h.burn - 0.6 * 2) < 1e-4, { painted: h.painted.slice(0, 6), burn: h.burn }); }
{ const h = hold(2, 1 / 30);
  check('pace: a stamp held two frames (under 0.12 s) lands on the frame after, for the seconds it was held', h.painted.join() === '2' && Math.abs(h.burn - 0.6 * 2 / 30) < 1e-5, h); }
{ const h = hold(5, 1 / 30);
  check('pace: a hold\'s last frames past its last painting land on the frame after it ends', h.painted.join() === '3,5' && Math.abs(h.burn - 0.6 * 5 / 30) < 1e-5, h); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
