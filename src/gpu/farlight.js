// Light on the distant land: the sun's shadow cast by the whole world's heights, the sky shut out of valleys and
// creases, and the lie of ridges and gullies, precomputed over the coarse world (one value per coarse cell, 21 m)
// so that the ground's painting reads it once per pixel instead of marching toward the sun.
//
// Why: the simulation's own light field (Sh, wgsl/sim.js LIGHT) covers only the 3 km window. Beyond it nothing cast
// a shadow, valleys took the same sky as crests, and far mountains looked flat, worst from the air. Inside the
// window the near light stays as it is; this adds only the shadows of land outside the window falling into it.
//
// What is kept, per coarse cell of the world, packed in one u32 (four bytes, read by hand in the ground's shader):
//   r  sunlit 0..1, all of the world's land casting
//   g  sunlit 0..1, only the land outside the window casting (inside the window its own light field draws the rest)
//   b  how much of the sky is open over it 0..1 (the horizon all round, out to 1.3 km)
//   a  ridge (1) or gully (0) at a scale of 40 to 170 m, 0.5 level
// It is kept in world cells, so it stays put when the window moves; only g depends on where the window is.
// After the cells, four more numbers (f32): the box, in world metres, inside which g is lit throughout (the shadows of
// the land beyond the window cannot reach so far in, as far as the passes that made it looked). The ground does not
// read the far light near the eye inside that box: there it would multiply by exactly one (see farLightNear).
//
// How the shadow is found: the height of the top of the shadow over each cell is the highest of the land toward
// the sun, less the sun's climb over the distance. That maximum is gathered in passes that look 1, 2, 4, 8 ...
// cells toward the sun (each pass sees what the one before had gathered, so ten passes reach 1023 cells), stopping
// once the sun's climb over the reach is more than the whole world's relief. Done when the window moves or the sun
// turns, a pass or two a frame (the old values stay in use until the new ones are whole). The sky's openness and the
// ridges are found once, while loading.
import { L, layout, bindGroup, computePipeline } from './util.js';

const WG = 8;
const PASSES_PER_FRAME = 1;

const PARAMS = /* wgsl */`
struct P { a : vec4f, b : vec4f, c : vec4f }   // a: cells a side, metres a cell, world size, sun's climb per metre
                                               // b: way to the sun (x, z), this pass's reach (cells), ridge scale (m)
                                               // c: the window's corner in the world (x, z), its size, (the pack:) how
                                               //    far in from the window's edge g is lit throughout (m)
@group(0) @binding(0) var<uniform> U : P;
fn worldH(t : texture_2d<u32>, i : vec2i) -> f32 {
  let m = i32(textureDimensions(t).x) - 1; let c = textureLoad(t, clamp(i, vec2i(0), vec2i(m)), 0);
  return bitcast<f32>(c.x) + waterOn(bitcast<f32>(c.y));     // the top of the land, or of the water on it
}
// (the coarse world's second number is the water's code, see stream.js shoreCode: its depth over water, 8192 and up
// over lake ice (whose top is the land's already), minus the distance to the shore over dry land)
fn waterOn(w : f32) -> f32 { return select(max(w, 0.0), 0.0, w > 4096.0); }
`;

// Once: the sky's openness and the ridges, from the coarse world.
const STATIC = /* wgsl */`
${PARAMS}
@group(0) @binding(1) var tW : texture_2d<u32>;
@group(0) @binding(2) var oS : texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(${WG}, ${WG}) fn main(@builtin(global_invocation_id) id : vec3u) {
  let n = i32(U.a.x); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let cs = U.a.y; let h0 = worldH(tW, p);
  // the horizon in eight ways, out to 64 cells: how much of the sky the land round about hides, above the plane the
  // land itself lies in here (a plain slope is not a valley: its tilt already turns it from the sky, see skyL)
  let gx = (worldH(tW, p + vec2i(1, 0)) - worldH(tW, p - vec2i(1, 0))) / (2.0 * cs);
  let gz = (worldH(tW, p + vec2i(0, 1)) - worldH(tW, p - vec2i(0, 1))) / (2.0 * cs);
  var shut = 0.0; var ring = 0.0;
  for (var k = 0; k < 8; k++) {
    let an = f32(k) * 0.785398 + 0.39;
    let d = vec2f(cos(an), sin(an));
    let tilt = d.x * gx + d.y * gz;
    var best = 0.0;
    var r = 1.0;
    for (var s = 0; s < 7; s++) {
      let o = vec2i(round(d * r));
      let hh = worldH(tW, p + o);
      if (s == 1 || s == 3) { ring += hh; }
      best = max(best, (hh - h0) / (length(vec2f(o)) * cs) - tilt);
      r *= 2.0;
    }
    shut += best / sqrt(1.0 + best * best);                // the sine of the horizon's angle over the plane
  }
  let open = 1.0 - shut / 8.0;
  // ridges and gullies: the land against the mean of two rings round it (2 and 8 cells off)
  // (scaled by how much the land of this world rises and falls at that size: the prairie's gentle rolls are shown
  // as plainly as the snow's ridges)
  let conv = (h0 - ring / 16.0) / U.b.w;
  textureStore(oS, p, vec4f(open, clamp(conv * 0.5 + 0.5, 0.0, 1.0), 0.0, 0.0));
}
`;

// When the window moves or the sun turns: the top of the shadow starts as the land itself (x: all of it; y: only
// the land outside the window, the rest far below).
const SEED = /* wgsl */`
${PARAMS}
@group(0) @binding(1) var tW : texture_2d<u32>;
@group(0) @binding(2) var oT : texture_storage_2d<rg32float, write>;
@compute @workgroup_size(${WG}, ${WG}) fn main(@builtin(global_invocation_id) id : vec3u) {
  let n = i32(U.a.x); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let h = worldH(tW, p);
  let w = (vec2f(p) + 0.5) * U.a.y - U.c.xy;               // window coordinates of the cell's middle
  // (the window's own land casts its shadows through the light field; its last 32 m are the coarse world's already)
  let inWin = all(w > vec2f(32.0)) && all(w < vec2f(U.c.z - 32.0));
  textureStore(oT, p, vec4f(h, select(h, -1.0e4, inWin), 0.0, 0.0));
}
`;

// One pass: what the land a reach toward the sun casts (from what that cell had gathered), less the sun's climb.
const MARCH = /* wgsl */`
${PARAMS}
@group(0) @binding(1) var tT : texture_2d<f32>;
@group(0) @binding(2) var oT : texture_storage_2d<rg32float, write>;
fn at(i : vec2i, n : i32) -> vec2f {
  if (any(i < vec2i(0)) || any(i >= vec2i(n))) { return vec2f(-1.0e4); }
  return textureLoad(tT, i, 0).xy;
}
@compute @workgroup_size(${WG}, ${WG}) fn main(@builtin(global_invocation_id) id : vec3u) {
  let n = i32(U.a.x); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let here = textureLoad(tT, p, 0).xy;
  let d = U.b.z;
  let f = vec2f(p) + U.b.xy * d; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  let v = mix(mix(at(i, n), at(i + vec2i(1, 0), n), u.x), mix(at(i + vec2i(0, 1), n), at(i + vec2i(1, 1), n), u.x), u.y);
  textureStore(oT, p, vec4f(max(here, v - U.a.w * d * U.a.y), 0.0, 0.0));
}
`;

// Last: sunlit or not, from how far under the top of the shadow the land lies, packed with the static part.
const PACK = /* wgsl */`
${PARAMS}
@group(0) @binding(1) var tW : texture_2d<u32>;
@group(0) @binding(2) var tT : texture_2d<f32>;
@group(0) @binding(3) var tS : texture_2d<f32>;
@group(0) @binding(4) var<storage, read_write> oL : array<u32>;
@compute @workgroup_size(${WG}, ${WG}) fn main(@builtin(global_invocation_id) id : vec3u) {
  let n = i32(U.a.x); let p = vec2i(id.xy);
  if (p.x >= n || p.y >= n) { return; }
  let h = worldH(tW, p);
  let t = textureLoad(tT, p, 0).xy - h;
  // (a few metres under before it is called shade: the coarse land is smoothed between cells, and a slope that only
  // just turns from the sun is dark from its own lie already)
  let lit = vec2f(1.0) - smoothstep(vec2f(1.0), vec2f(7.0), t);
  let s = textureLoad(tS, p, 0);
  oL[p.y * n + p.x] = pack4x8unorm(vec4f(lit, s.x, s.y));
  // (and the box inside which g is lit throughout: the window, less that margin, in world metres)
  if (p.x == 0 && p.y == 0) {
    let k = n * n; let m = U.c.w;
    oL[k] = bitcast<u32>(U.c.x + m); oL[k + 1] = bitcast<u32>(U.c.y + m);
    oL[k + 2] = bitcast<u32>(U.c.x + U.c.z - m); oL[k + 3] = bitcast<u32>(U.c.y + U.c.z - m);
  }
}
`;

// For the ground's shader: the far light at a spot in window coordinates (bilinear between the coarse cells).
// Its storage buffer is bound as farL, with as many cells a side as the coarse world (tWorld).
export const FAR_LIGHT_READ = /* wgsl */`
// (beyond the world's edge the land is the world mirrored, worldCell in painted.js: so is its light, else the edge
// cells' light ran out to the horizon in stripes. Inside the world, the common case, no integer division at all)
fn farLightCell(i : vec2i, n : i32) -> vec4f {
  var c = i;
  if (any(i < vec2i(0)) || any(i >= vec2i(n))) {
    let p = 2 * n;
    c = ((i % vec2i(p)) + vec2i(p)) % vec2i(p);
    c = select(c, vec2i(p - 1) - c, c >= vec2i(n));
  }
  return unpack4x8unorm(farL[c.y * n + c.x]);
}
fn farLightAt(xz : vec2f) -> vec4f {
  if (F.world.z <= 0.0) { return vec4f(1.0, 1.0, 1.0, 0.5); }
  let n = i32(textureDimensions(tWorld).x);
  let f = (xz + F.world.xy) / (F.world.z / f32(n)) - 0.5; let fl = floor(f); let i = vec2i(fl); let u = f - fl;
  return mix(mix(farLightCell(i, n), farLightCell(i + vec2i(1, 0), n), u.x), mix(farLightCell(i + vec2i(0, 1), n), farLightCell(i + vec2i(1, 1), n), u.x), u.y);
}
// The same where the ground's light needs it. Near the eye (dist under 60 m) and inside the window (wk 0) the ground
// uses only g, multiplied in, and farShade weighs the rest by nought; inside the box after the cells g is 1 throughout
// (the land beyond the window casts no shadow so far in). There it is all lit, without the four reads.
fn farLightNear(xz : vec2f, dist : f32, wk : f32) -> vec4f {
  if (dist <= 60.0 && wk <= 0.0 && F.world.z > 0.0) {
    let k = i32(textureDimensions(tWorld).x) * i32(textureDimensions(tWorld).x);
    let b = vec4f(bitcast<f32>(farL[k]), bitcast<f32>(farL[k + 1]), bitcast<f32>(farL[k + 2]), bitcast<f32>(farL[k + 3]));
    let w = xz + F.world.xy;
    if (all(w > b.xy) && all(w < b.zw)) { return vec4f(1.0); }
  }
  return farLightAt(xz);
}
`;

const FAR_PASS = { label: 'far light' };

export class FarLight {
  constructor(engine) { this.engine = engine; this.off = false; }

  // world: map.world (or null); worldTex: the coarse world on the GPU
  async load(W, worldTex) {
    const device = this.device = this.engine.device;
    const n = this.n = W ? W.coarse.n : 1;
    this.active = !!W;
    // the buffer the ground reads: one u32 per coarse cell (one, all lit, where the place is not a world)
    // (and four numbers after them: the box where g is lit throughout, see the top)
    this.buf = device.createBuffer({ label: 'far light', size: n * n * 4 + 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
    this.clear();
    if (!this.active) return;
    this.cell = W.size / n; this.size = W.size;
    // the world's relief: no shadow reaches further than it takes the sun to climb that high
    { const f = new Float32Array(W.coarse.data.buffer); let lo = 1e9, hi = -1e9;
      const wet = (w) => (w > 4096 ? 0 : Math.max(w, 0));     // (as waterOn in the shaders)
      for (let k = 0; k < f.length; k += 4) { const v = f[k] + wet(f[k + 1]); if (v < lo) lo = v; if (v > hi) hi = v; }
      this.relief = Math.max(hi - lo, 1);
      // and how far the land stands above or below the mean round it, typically (as the static pass measures it,
      // on every fourth cell): ridges and gullies are shown against that
      const H = (i, j) => { i = Math.max(0, Math.min(n - 1, i)); j = Math.max(0, Math.min(n - 1, j)); const k = (j * n + i) * 4; return f[k] + wet(f[k + 1]); };
      let s2 = 0, cnt = 0;
      for (let j = 0; j < n; j += 4) for (let i = 0; i < n; i += 4) {
        let ring = 0;
        for (let k = 0; k < 8; k++) { const an = k * 0.785398 + 0.39, c = Math.cos(an), sn = Math.sin(an);
          ring += H(i + Math.round(c * 2), j + Math.round(sn * 2)) + H(i + Math.round(c * 8), j + Math.round(sn * 8)); }
        const d = H(i, j) - ring / 16; s2 += d * d; cnt++;
      }
      this.ridgeScale = Math.max(2.5 * Math.sqrt(s2 / cnt), 0.5); }
    const tex = (label, format) => { const t = device.createTexture({ label, size: [n, n], format, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }); t.view = t.createView(); return t; };
    this.tStatic = tex('far light: sky and ridges', 'rgba8unorm');
    this.tTop = [tex('far light: shadow top a', 'rg32float'), tex('far light: shadow top b', 'rg32float')];
    // a block of uniforms per pass (256 bytes apart): the seed, ten reaches, the pack
    this.ubo = device.createBuffer({ label: 'far light params', size: 256 * 13, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const ub = i => ({ buffer: this.ubo, offset: 256 * i, size: 48 });
    const uboE = { binding: 0, visibility: 4, buffer: { type: 'uniform' } };
    const lStatic = layout(device, 'far light static', [uboE, L.tex(1, 'c', 'uint'), L.store(2, 'rgba8unorm')]);
    const lSeed = layout(device, 'far light seed', [uboE, L.tex(1, 'c', 'uint'), L.store(2, 'rg32float')]);
    const lMarch = layout(device, 'far light march', [uboE, L.tex(1, 'c', 'unfilterable-float'), L.store(2, 'rg32float')]);
    const lPack = layout(device, 'far light pack', [uboE, L.tex(1, 'c', 'uint'), L.tex(2, 'c', 'unfilterable-float'), L.tex(3, 'c', 'unfilterable-float'), L.buf(4, 'c')]);
    const [pStatic, pSeed, pMarch, pPack] = await Promise.all([
      computePipeline(device, 'far light static', [lStatic], STATIC), computePipeline(device, 'far light seed', [lSeed], SEED),
      computePipeline(device, 'far light march', [lMarch], MARCH), computePipeline(device, 'far light pack', [lPack], PACK)]);
    const bg = (label, l, res) => device.createBindGroup({ label, layout: l, entries: res.map((r, i) => ({ binding: l.entries[i].binding, resource: r })) });
    const wv = worldTex.view;
    // the passes in order: seed into a, then each reach from one copy into the other, then pack from where it ended
    this.passes = [{ pipe: pSeed, bg: bg('far light seed', lSeed, [ub(0), wv, this.tTop[0].view]) }];
    for (let k = 0; k < 10; k++) {
      const src = this.tTop[k & 1], dst = this.tTop[(k + 1) & 1];
      this.passes.push({ pipe: pMarch, bg: bg(`far light reach ${1 << k}`, lMarch, [ub(1 + k), src.view, dst.view]) });
    }
    this.pPack = pPack;
    this.bgPack = [0, 1].map(e => bg('far light pack', lPack, [ub(11), wv, this.tTop[e].view, this.tStatic.view, { buffer: this.buf }]));
    // the static part, now
    const u = this._params(0); device.queue.writeBuffer(this.ubo, 0, u);
    const enc = device.createCommandEncoder({ label: 'far light static' });
    const cp = enc.beginComputePass(); cp.setPipeline(pStatic); cp.setBindGroup(0, bg('far light static', lStatic, [ub(0), wv, this.tStatic.view]));
    cp.dispatchWorkgroups(Math.ceil(n / WG), Math.ceil(n / WG)); cp.end();
    device.queue.submit([enc.finish()]);
    this.sun = null; this.win = null; this.next = -1;
  }

  // All lit, all open, neither ridge nor gully: as if there were no far light (also for before-and-after pictures:
  // set off, then clear).
  clear() {
    const a = new Uint32Array(this.n * this.n + 4).fill(0x80ffffff);
    new Float32Array(a.buffer, this.n * this.n * 4, 4).set([-1e30, -1e30, 1e30, 1e30]);     // (lit throughout, everywhere)
    this.device.queue.writeBuffer(this.buf, 0, a); this.sun = null;
  }

  _params(reach) {
    const u = new Float32Array(12), s = this.sun || [0, 1, 0], hl = Math.max(Math.hypot(s[0], s[2]), 1e-3);
    u[0] = this.n; u[1] = this.cell; u[2] = this.size; u[3] = Math.max(s[1], 0) / hl;
    u[4] = s[0] / hl; u[5] = s[2] / hl; u[6] = reach; u[7] = this.ridgeScale || 1;
    const wp = this.engine.worldPos; u[8] = wp[0]; u[9] = wp[1]; u[10] = this.engine.map.size;
    return u;
  }

  // The pack's margin (m): how far in from the window's edge a shadow cast by land outside it can reach, so that g is
  // exactly 1 beyond it. The casting cells lie up to 32 m inside the edge. The passes carry a value at most their
  // reaches (2^reaches - 1 cells) plus a cell and a half of sideways spread from each bilinear read; and a value
  // carried d m has dropped by the sun's climb times d (less that spread), so it shades nothing (t under 1 m, see PACK)
  // once that drop is more than the whole world's relief. The lesser of the two, and the cells a pixel reads round it.
  _margin() {
    const s = this.sun, spread = (1.5 * this.reaches + 3) * this.cell;
    const climb = Math.max(s[1], 0) / Math.max(Math.hypot(s[0], s[2]), 1e-3);       // (as _params: the march's own)
    const byReach = ((1 << this.reaches) - 1) * this.cell;
    const byRelief = climb > 0 ? this.relief / climb : Infinity;
    return 32 + Math.min(byReach, byRelief) + spread;
  }

  // Each frame, before the picture: starts the work over when the sun has turned or the window has moved, and
  // encodes the next pass or two of it. now: every pass at once (while loading, in tests). timer, slot: the GPU's
  // stopwatch and this pass's slot in it, marked as run only on the frames a pass is really encoded (on the others
  // the slot reads 0 and is left out of the GPU's work).
  encode(enc, sunDir, now = false, timer = null, slot = -1) {
    if (!this.active || this.off) return;
    const wp = this.engine.worldPos, s = sunDir;
    const sunMoved = !this.sun || Math.abs(s[0] - this.sun[0]) + Math.abs(s[1] - this.sun[1]) + Math.abs(s[2] - this.sun[2]) > 0.004;
    if (sunMoved || !this.win || this.win[0] !== wp[0] || this.win[1] !== wp[1]) {
      this.sun = [s[0], s[1], s[2]]; this.win = [wp[0], wp[1]];
      // (as many reaches as the shadow of the world's highest land over its lowest can be long)
      const climb = Math.max(s[1], 0.02) / Math.max(Math.hypot(s[0], s[2]), 1e-3);
      this.reaches = Math.min(10, Math.max(1, Math.ceil(Math.log2(this.relief / (climb * this.cell) + 1))));
      const all = new Float32Array(64 * 13);
      for (let i = 0; i < 12; i++) all.set(this._params(i >= 1 && i <= 10 ? 1 << (i - 1) : 0), i * 64);
      all[11 * 64 + 11] = this._margin();
      this.device.queue.writeBuffer(this.ubo, 0, all);
      this.next = 0;
    }
    if (this.next < 0) return;
    const g = Math.ceil(this.n / WG);
    const cp = enc.beginComputePass(timer && slot >= 0 ? timer.compute(slot) : FAR_PASS);
    // (the first time, all at once: there is nothing older to show meanwhile)
    const all = now || !this.ready; this.ready = true;
    for (let k = 0; k < (all ? 99 : PASSES_PER_FRAME) && this.next >= 0; k++) {
      if (this.next <= this.reaches) { const p = this.passes[this.next]; cp.setPipeline(p.pipe); cp.setBindGroup(0, p.bg); this.next++; }
      else { cp.setPipeline(this.pPack); cp.setBindGroup(0, this.bgPack[this.reaches & 1]); this.next = -1; }
      cp.dispatchWorkgroups(g, g);
    }
    cp.end();
  }

  // Everything it made on the GPU (the engine's destroy calls this; the pipelines and bind groups need nothing).
  destroy() {
    this.buf?.destroy(); this.ubo?.destroy(); this.tStatic?.destroy();
    for (const t of this.tTop || []) t.destroy();
    this.buf = this.ubo = this.tStatic = this.tTop = null; this.active = false;
  }
}
