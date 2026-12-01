// Flowers near the eye, drawn one by one. Where each clump stands and what state it is in is worked out by the
// simulation every frame ('flowers near' in wgsl/sim.js) and handed over as a buffer of clumps, tile by tile; here
// a small mesh is drawn once per clump. The vertex shader bends the stems with the wind they were given, drops
// petals one at a time as they are torn off, wilts, chars, frosts and flattens them, and lights them. It reads no
// fields itself, so a field of thousands of flowers costs little. Far flowers are painted onto the ground instead
// (wgsl/painted.js); the two meet at the rim of the square, where these shrink away.
// Vertex: where on its stem (clump x, share of the stem's height, clump z), offset from the middle of its head
// (in head-widths), and: part (0 stem, 1 petal, 2 the head's middle, 3 leaf), which petal 0..4, which flower of the
// clump, a tone 0..1. Instance: the four numbers-of-four the simulation writes per clump.
import { renderPipeline } from './util.js';
import { FRAME, SKY } from './wgsl/common.js';
import { FLORA_GRID, FLORA_TILE, FLORA_CELL } from './wgsl/sim.js';

const AHEAD = 15;            // the square's middle lies this far ahead of the eye (m): little of it is wasted behind
const NEAR = 9.5, MID = 24;  // tiles nearer than NEAR are drawn with the full mesh, to MID with a plain one, beyond with a single head
const TILE_M = FLORA_TILE * FLORA_CELL, TILES = FLORA_GRID / FLORA_TILE, HALF = TILES * TILE_M / 2;

// Far off, a clump is one flower with a bigger head: a stem and a five-cornered head, four triangles in all.
function single() {
  const v = [], idx = [];
  const vert = (ox, t, oz, hx, hy, hz, part, petal, flower, tone) => { v.push(ox, t, oz, hx, hy, hz, part, petal, flower, tone); return v.length / 10 - 1; };
  idx.push(vert(-0.02, 0, 0, 0, 0, 0, 0, 0, 0, 0), vert(0.02, 0, 0, 0, 0, 0, 0, 0, 0, 0), vert(0, 0.9, 0, 0, 0, 0, 0, 0, 0, 1));
  const rim = [0, 1, 2, 3, 4].map(j => vert(0, 0.9, 0, Math.cos(j / 5 * Math.PI * 2) * 1.45, 0, Math.sin(j / 5 * Math.PI * 2) * 1.45, 1, j, 0, 0.75));
  idx.push(rim[0], rim[1], rim[2], rim[0], rim[2], rim[3], rim[0], rim[3], rim[4]);
  return { v, idx };
}

// A clump: three flowers (two in the plain one) of different heights, each a stem, leaves, five petals and a middle.
function clump(plain) {
  const v = [], idx = [];
  const vert = (ox, t, oz, hx, hy, hz, part, petal, flower, tone) => { v.push(ox, t, oz, hx, hy, hz, part, petal, flower, tone); return v.length / 10 - 1; };
  const tri = (a, b, c) => idx.push(a, b, c);
  const stand = plain ? [[0.02, -0.03, 1.0], [-0.09, 0.10, 0.80]] : [[0, 0, 1.0], [0.115, 0.06, 0.76], [-0.07, 0.125, 0.88]];
  stand.forEach(([ox, oz, hRel], f) => {
    const w = 0.011;
    if (plain) {
      tri(vert(ox - w * 1.6, 0, oz, 0, 0, 0, 0, 0, f, 0), vert(ox + w * 1.6, 0, oz, 0, 0, 0, 0, 0, f, 0), vert(ox, hRel, oz, 0, 0, 0, 0, 0, f, 1));
    } else {
      const rows = [0, 0.55 * hRel, hRel].map(t => [vert(ox - w, t, oz, 0, 0, 0, 0, 0, f, t), vert(ox + w, t, oz, 0, 0, 0, 0, 0, f, t)]);
      for (let k = 0; k < 2; k++) { tri(rows[k][0], rows[k][1], rows[k + 1][1]); tri(rows[k][0], rows[k + 1][1], rows[k + 1][0]); }
    }
    // leaves at the foot
    for (let l = 0; l < (plain ? (f === 0 ? 1 : 0) : 2); l++) {
      const a = f * 2.1 + l * 2.6 + 0.4, dx = Math.cos(a), dz = Math.sin(a);
      tri(vert(ox - dz * 0.016, 0.02, oz + dx * 0.016, 0, 0, 0, 3, 0, f, 0), vert(ox + dz * 0.016, 0.02, oz - dx * 0.016, 0, 0, 0, 3, 0, f, 0), vert(ox + dx * 0.11, 0.30 * hRel, oz + dz * 0.11, 0, 0, 0, 3, 0, f, 1));
    }
    // the head: five petals round a middle
    for (let j = 0; j < 5; j++) {
      const a = j / 5 * Math.PI * 2 + f * 0.7;
      const at = (da, r, tone) => vert(ox, hRel, oz, Math.cos(a + da) * r, 0, Math.sin(a + da) * r, 1, j, f, tone);
      if (plain) tri(at(0, 0.06, 0.1), at(-0.42, 0.95, 0.85), at(0.42, 0.95, 0.85));
      else { const c = at(0, 0.05, 0), l = at(-0.38, 0.60, 0.55), t = at(0, 1.0, 1.0), r = at(0.38, 0.60, 0.55); tri(c, l, t); tri(c, t, r); }
    }
    if (plain) tri(vert(ox, hRel, oz, 0.30, 0.06, 0, 2, 0, f, 0.5), vert(ox, hRel, oz, -0.15, 0.06, 0.26, 2, 0, f, 0.5), vert(ox, hRel, oz, -0.15, 0.06, -0.26, 2, 0, f, 0.5));
    else {
      const top = vert(ox, hRel, oz, 0, 0.12, 0, 2, 0, f, 1), rim = [0, 1, 2, 3].map(k => vert(ox, hRel, oz, Math.cos(k * Math.PI / 2 + 0.6) * 0.30, 0.03, Math.sin(k * Math.PI / 2 + 0.6) * 0.30, 2, 0, f, 0.3));
      for (let k = 0; k < 4; k++) tri(top, rim[k], rim[(k + 1) % 4]);
    }
  });
  return { v, idx };
}

export const FLOWER_DRAW = /* wgsl */`
${FRAME}
${SKY}
struct VOut { @builtin(position) pos : vec4f, @location(0) color : vec3f }
@vertex fn vs(@location(0) a0 : vec3f, @location(1) hl0 : vec3f, @location(2) a2 : vec4f,
              @location(3) i0 : vec4f, @location(4) i1 : vec4f, @location(5) i2 : vec4f, @location(6) i3 : vec4f) -> VOut {
  var o : VOut;
  let scale = i0.w;
  if (scale <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let part = i32(a2.x + 0.5); let own = i3.z; let t = a0.y;
  let r = fract(own * 7.31 + a2.z * 0.37 + 0.13);                      // this flower's own number, and another
  let r2 = fract(own * 13.7 + a2.z * 0.61);
  // the clump stands turned its own way
  let ang = own * 6.2832; let ca = cos(ang); let sa = sin(ang);
  let foot = vec2f(ca * a0.x - sa * a0.z, sa * a0.x + ca * a0.z) * scale * 1.15;
  var hl = vec3f(ca * hl0.x - sa * hl0.z, hl0.y, sa * hl0.x + ca * hl0.z);
  let petals = i2.x; let scorch = i2.y; let frost = i2.z;
  let wilt = max(smoothstep(0.05, 0.5, scorch), frost * 0.8);
  let hgt = F.flora[3].w * scale * (0.82 + 0.36 * r) * (1.0 - 0.35 * wilt) * (1.0 + 0.12 * clamp(i3.w, -0.5, 2.5));
  // ---- the stem: it leans with the wind it was given (bending more toward the top), nods a little by itself,
  // and hangs its head its own way when wilted
  let time = F.cam.w;
  var lean = i1.xy;
  lean += vec2f(sin(time * (1.7 + r * 1.3) + r * 40.0), cos(time * (1.3 + r2) + r2 * 17.0)) * 0.03 * (1.0 + length(lean) * 3.0);
  lean += vec2f(cos(r * 6.2832), sin(r * 6.2832)) * wilt * 0.45;
  let l2 = min(dot(lean, lean), 1.3);
  var side = lean * hgt * t * t;
  var y = hgt * t * (1.0 - 0.42 * l2 * t);
  // flattened: it lies where it fell
  let flat = i1.z;
  side = mix(side, vec2f(cos(r * 6.2832 + 1.0), sin(r * 6.2832 + 1.0)) * hgt * t, flat); y *= 1.0 - 0.93 * flat;
  // ---- the head: petals stand open or as a cup (and close in frost), droop when wilted, curl when scorched,
  // and are gone one by one as they are torn off
  let head = F.flora[2].w * scale * (0.85 + 0.3 * r2);
  if (part == 1) {
    let keep = step((a2.y + r) / 5.0, petals + 0.0005);
    let rad = length(hl.xz);
    let cup = clamp(F.flora[1].w + frost * 0.5, 0.0, 1.0);
    hl = vec3f(hl.x * (1.0 - 0.5 * cup), rad * (cup - wilt * 0.7), hl.z * (1.0 - 0.5 * cup)) * keep * (1.0 - 0.45 * smoothstep(0.3, 0.9, scorch));
  }
  if (part == 1 || part == 2) { hl.y -= dot(hl.xz, lean) * 0.6 * (1.0 - flat); }          // the head turns the way it leans
  let world = vec3f(i0.x + foot.x + side.x + hl.x * head, i0.y + y + hl.y * head, i0.z + foot.y + side.y + hl.z * head);
  o.pos = F.viewProj * vec4f(world, 1.0);

  // ---- colour: the place's three flower colours, each flower one of them, every petal a little lighter at its tip
  var c = F.flora[4].rgb * (0.62 + 0.5 * t + 0.25 * a2.w * f32(part == 3));
  if (part == 1) {
    var tint = F.flora[2].rgb; if (r < i3.x) { tint = F.flora[0].rgb; } else if (r < i3.y) { tint = F.flora[1].rgb; }
    c = tint * (0.80 + 0.30 * r2) * mix(0.68, 1.10, a2.w);
  } else if (part == 2) { c = F.flora[3].rgb * (0.85 + 0.3 * a2.w); }
  c = mix(c, vec3f(0.40, 0.29, 0.12) * (0.7 + 0.3 * f32(part == 1)), smoothstep(0.05, 0.5, scorch) * 0.85);     // dried
  c = mix(c, vec3f(0.03, 0.028, 0.026), smoothstep(0.5, 0.95, scorch));                                          // charred
  c = mix(c, vec3f(0.82, 0.90, 1.0), frost * 0.7);                                                               // frosted
  // ---- light: the sun (petals let it through, and glow against it), the sky, the land's shadow
  let sunC = F.sunColor.rgb * F.sunColor.a; let sunDir = F.sunDir.xyz;
  let view = normalize(F.cam.xyz - world);
  let through = pow(max(dot(-view, sunDir), 0.0), 3.0) * 0.6 * f32(part == 1);
  let skyL = F.skyTop.rgb * 0.95 + F.skyHorizon.rgb * 0.22;
  var col = c * (sunC * (0.55 + 0.35 * max(sunDir.y, 0.0) + through) * i1.w + skyL * (0.55 + 0.25 * f32(part == 1)) + sunC * vec3f(0.80, 0.46, 0.24) * 0.08);
  col += vec3f(3.2, 1.0, 0.18) * clamp(i2.w, 0.0, 1.5) * (0.3 + 0.7 * t);                 // on fire
  o.color = airBetween(col, world, view, distance(F.cam.xyz, world));
  return o;
}
@fragment fn fs(v : VOut) -> @location(0) vec4f { return vec4f(v.color, 1.0); }
`;

// Is any of a box in view? planes: the four side planes of the view (a, b, c, d each).
function inView(p, x0, z0, s, y0, y1) {
  const x1 = x0 + s, z1 = z0 + s;
  for (let i = 0; i < 16; i += 4) {
    const a = p[i], b = p[i + 1], c = p[i + 2];
    if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
  }
  return true;
}

export class Flowers {
  constructor(engine) { this.engine = engine; this.count = 0; this.draws = 0; this.tris = 0; this.mid = [0, 0]; this.fade = HALF; }

  async load(map, hdrFormat, depthState) {
    const { device, lFrame } = this.engine;
    this.map = map;
    if (!map.bloom) return false;
    const full = clump(false), plain = clump(true), one = single();
    const verts = new Float32Array([...full.v, ...plain.v, ...one.v]);
    const all = [...full.idx, ...plain.idx, ...one.idx], ib = new Uint16Array(all.length + (all.length & 1)); ib.set(all);
    this.mesh = [{ first: 0, count: full.idx.length, base: 0 }, { first: full.idx.length, count: plain.idx.length, base: full.v.length / 10 },
      { first: full.idx.length + plain.idx.length, count: one.idx.length, base: (full.v.length + plain.v.length) / 10 }];
    this.vb = device.createBuffer({ label: 'flowers', size: verts.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.vb, 0, verts);
    this.ib = device.createBuffer({ label: 'flowers index', size: ib.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(this.ib, 0, ib);
    this.pipeline = await renderPipeline(device, 'flowers', [lFrame], FLOWER_DRAW, {
      buffers: [
        { arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }] },
        { arrayStride: 64, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }, { shaderLocation: 4, offset: 16, format: 'float32x4' },
          { shaderLocation: 5, offset: 32, format: 'float32x4' }, { shaderLocation: 6, offset: 48, format: 'float32x4' }] }],
      targets: [{ format: hdrFormat }], depth: depthState, cullMode: 'none' });
    this.list = new Int32Array(TILES * TILES * 2);        // per tile to draw: first clump, which mesh
    return true;
  }

  // Does any flower grow in this square of the map (as the map was built)?
  _grows(x0, z0, s) {
    const m = this.map, n = m.n, bl = m.bloom, c = m.cell;
    const i0 = Math.max(0, Math.floor(x0 / c - 0.5)), i1 = Math.min(n - 1, Math.ceil((x0 + s) / c + 0.5));
    const j0 = Math.max(0, Math.floor(z0 / c - 0.5)), j1 = Math.min(n - 1, Math.ceil((z0 + s) / c + 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (bl[j * n + i]) return true;
    return false;
  }

  // Before the frame: places the square of flower cells a little ahead of the eye, and lists the tiles of it that
  // grow something and are in view. Tells the simulation where the square is (it works out the clumps), and whether
  // there is anything to work out at all. reach: 1 = the full square; less draws a smaller one (the governor's knob).
  prepare(cam, look, planes, reach = 1) {
    this.count = 0; this.draws = 0; this.tris = 0;
    const sim = this.engine.sim;
    if (!this.pipeline) { sim.floraOn = false; return; }
    const hl = Math.hypot(look.dx, look.dz) || 1;
    const tx = Math.floor((cam.x + look.dx / hl * AHEAD) / TILE_M) - TILES / 2, tz = Math.floor((cam.z + look.dz / hl * AHEAD) / TILE_M) - TILES / 2;
    const mx = (tx + TILES / 2) * TILE_M, mz = (tz + TILES / 2) * TILE_M, fade = HALF * reach;
    this.mid[0] = mx; this.mid[1] = mz; this.fade = fade;
    sim.flora[0] = tx * FLORA_TILE; sim.flora[1] = tz * FLORA_TILE; sim.flora[2] = FLORA_CELL; sim.flora[3] = fade;
    let k = 0;
    for (let j = 0; j < TILES; j++) for (let i = 0; i < TILES; i++) {
      const x0 = (tx + i) * TILE_M, z0 = (tz + j) * TILE_M, cx = x0 + TILE_M / 2, cz = z0 + TILE_M / 2;
      if (Math.max(Math.abs(cx - mx), Math.abs(cz - mz)) - TILE_M / 2 > fade) continue;
      if (!this._grows(x0, z0, TILE_M)) continue;
      const g = this.map.solidAt(cx, cz);
      if (!inView(planes, x0, z0, TILE_M, g - 5, g + 14)) continue;
      this.list[k++] = (j * TILES + i) * FLORA_TILE * FLORA_TILE;
      const far = Math.hypot(cx - cam.x, cz - cam.z);
      this.list[k++] = far < NEAR ? 0 : far < MID ? 1 : 2;
    }
    this.count = k / 2;
    sim.floraOn = this.count > 0;
  }

  draw(pass) {
    this.draws = 0; this.tris = 0;
    if (!this.count) return;
    pass.setPipeline(this.pipeline);
    pass.setVertexBuffer(0, this.vb); pass.setVertexBuffer(1, this.engine.sim.flowerBuf); pass.setIndexBuffer(this.ib, 'uint16');
    const per = FLORA_TILE * FLORA_TILE;
    for (let k = 0; k < this.count; k++) {
      const m = this.mesh[this.list[k * 2 + 1]];
      pass.drawIndexed(m.count, per, m.first, m.base, this.list[k * 2]);
      this.tris += m.count / 3 * per;
    }
    this.draws = this.count;
  }

  destroy() { this.vb?.destroy(); this.ib?.destroy(); }
}
export const FLOWER_HALF = HALF;
