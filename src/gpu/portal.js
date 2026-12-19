// The view through a doorway of space: when a linked pair is open and the front of one stands in view, a second,
// small picture is drawn before the main one, from the eye carried through the pair (where the eye would be had it
// already gone through: its place and its way turned by the pair), of the land (with its water and the far land;
// forests painted as their crowns), the sky with the clouds borrowed from the main eye's cloud picture, and the
// player. Its projection is cropped to the doorway's box on the picture, so all its pixels land in the doorway (a
// small doorway: a sharp picture of a narrow view, few pieces of land), and its near plane is slanted onto the way
// out's plane, so that nothing behind the way out shows. The doorway itself, drawn first in the main picture (see
// wgsl/portal.js), reads it where each of its pixels falls.
// Everything is made at load: two targets at most half the picture's size, a second frame-uniform buffer, a second
// choice of the land's pieces with its own instance buffer, two pipelines. Per frame: a few small matrices (made
// once), one select of the land, one uniform write, and on frames that draw it one pass of three draws.
import { texture2D, USE, uniformBuffer, layout, L, bindGroup, renderPipeline } from './util.js';
import { FRAME_FLOATS } from './wgsl/common.js';
import { TerrainLOD } from './terrainlod.js';
import { PORTAL_SKY, PORTAL_OVAL, OVAL_SEG } from './wgsl/portal.js';
import { mul, invert } from '../core/math.js';
import { PORTAL_TALL, PORTAL_SINK } from '../game/powers.js';
import { Sim } from './sim.js';

const RIM = 16;              // points round the doorway projected to find its box on the picture
const SLANT = 0.6;           // how the slanted near plane is weighed (see _oblique): keeps the far land in front of the far plane
export class PortalView {
  constructor(engine) {
    this.e = engine;
    this.scale = 0.75;       // the view's pixels to the doorway's on the picture (the governor's knob: 0.75, 0.5, 0 = a swirl)
    this.coarse = 2;         // the land drawn this much coarser than in the main picture (its first range divided by it)
    this.drawn = false; this.seen = false; this.which = -1; this.w = 0; this.h = 0; this.pieces = 0;
    this.box = new Float32Array(4);
    this._M = new Float32Array(16); this._V = new Float32Array(16); this._PV = new Float32Array(16);
    this._C = new Float32Array(16); this._VP = new Float32Array(16); this._inv = new Float32Array(16); this._tmp = new Float32Array(16);
    this._eye = new Float32Array(3);
    this.noSlant = typeof location !== 'undefined' && new URLSearchParams(location.search).has('noslant');      // (tests)
  }
  async load(map, W, heights, opts = null) {
    const deferWave2 = !!(opts && opts.deferWave2);
    const e = this.e, device = e.device;
    this.texW = e.halfW; this.texH = e.halfH;
    this.color = texture2D(device, 'portal view', this.texW, this.texH, e.hdrFormat, USE.target);
    this.depth = texture2D(device, 'portal depth', this.texW, this.texH, 'depth32float', GPUTextureUsage.RENDER_ATTACHMENT);
    this.ubo = uniformBuffer(device, 'portal frame', FRAME_FLOATS);
    this.bgFrames = e.cloudHist.map((t, i) => bindGroup(device, 'portal frame ' + i, e.lFrame, [this.ubo, t.view, e.sCloudPic]));
    this.lod = new TerrainLOD(map, W);
    this.lod.yMin = e.lod.yMin; this.lod.yMax = e.lod.yMax; this.lod.use3d = e.lod.use3d;
    this.lod.setHeights(map, W, heights[0], heights[1]);
    this.instVB = device.createBuffer({ label: 'portal terrain instances', size: this.lod.inst.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    // the doorways in the main picture
    this.ovalUBO = uniformBuffer(device, 'portal oval', 8);
    this.lOval = layout(device, 'portal oval', [L.tex(0, 'f'), L.samp(1, 'f'), L.ubo(2, 'vf')]);
    this.bgOval = bindGroup(device, 'portal oval', this.lOval, [this.color.view, e.sLin, this.ovalUBO]);
    this._pass = { label: 'portal view', colorAttachments: [{ view: this.color.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: { view: this.depth.view, depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 } };
    if (!deferWave2) await this.loadWave2();
  }
  async loadWave2() {
    if (this._destroyed || (this.pSky && this.pOval)) return;
    const e = this.e, device = e.device;
    const [pSky, pOval] = await Promise.all([
      renderPipeline(device, 'portal sky', [e.lFrame], PORTAL_SKY, {
        targets: [{ format: e.hdrFormat }], depth: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'equal' } }),
      renderPipeline(device, 'portal oval', [e.lFrame, this.lOval], PORTAL_OVAL, {
        targets: [{ format: e.hdrFormat }], depth: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' } }),
    ]);
    if (!this._destroyed) { this.pSky = pSky; this.pOval = pOval; }
  }
  setWindow(size, x0, z0) { this.lod.setWindow(size, x0, z0); }
  destroy() { this._destroyed = true; for (const b of [this.color, this.depth, this.ubo, this.ovalUBO, this.instVB]) b?.destroy(); }

  // Decides what this frame draws, and prepares it. pt: the powers' portals (12 floats; see game/powers.js), u: this
  // frame's uniforms (already written), cam: the main camera, w, h: the picture's size.
  prepare(pt, u, cam, w, h) {
    const e = this.e, ov = this.ovalUBO.data;
    this.drawn = false; this.seen = false; this.which = -1;
    ov[6] = -1; ov[7] = 0;
    if (!pt || pt[3] <= 0 || !this.pSky || !this.pOval) { e.device.queue.writeBuffer(this.ovalUBO, 0, ov); return false; }
    if (pt[7] >= 1 && pt[3] > 0.5 && e.parts.terrain !== false) {
      // the doorway to look through: the one whose front faces the eye and fills more of the picture
      let best = -1, bestA = 0;
      for (let k = 0; k < 2; k++) {
        const ya = pt[8 + k], s = (cam.x - pt[k * 4]) * Math.sin(ya) - (cam.z - pt[k * 4 + 1]) * Math.cos(ya);
        if (s <= 0.05) continue;
        const a = this._boxOf(pt, k, cam);
        if (a > bestA) { bestA = a; best = k; }
      }
      // (a doorway under about 32 pixels tall, or further than 300 m, shows its swirl)
      if (best >= 0) { this._boxOf(pt, best, cam); }
      const bh = (this.box[3] - this.box[1]) * 0.5 * h;
      const far = best >= 0 && Math.hypot(cam.x - pt[best * 4], cam.z - pt[best * 4 + 1]) > 300;
      // (seen: a view would be drawn but for the governor; it ranks its knob by this)
      this.seen = best >= 0 && bh > 32 && !far;
      if (this.seen && this.scale > 0) {
        this.which = best;
        const b = this.box, bw = (b[2] - b[0]) * 0.5 * w;
        // (at most the texture's share for this scale: the texture is the picture's half, 0.75's ceiling; a doorway
        // filling the picture is drawn at texW x texH full, at 2/3 of it for 0.5)
        const cap = this.scale / 0.75;
        this.w = Math.max(8, Math.min(Math.floor(this.texW * cap), Math.ceil(bw * this.scale)));
        this.h = Math.max(8, Math.min(Math.floor(this.texH * cap), Math.ceil(bh * this.scale)));
        this._frame(pt, best, u, cam);
        this.drawn = this.pieces > 0;
        ov[0] = b[0]; ov[1] = b[1]; ov[2] = b[2]; ov[3] = b[3];
        ov[4] = this.w / this.texW; ov[5] = this.h / this.texH; ov[6] = this.drawn ? best : -1; ov[7] = Math.min(1, pt[3]);
      }
    }
    e.device.queue.writeBuffer(this.ovalUBO, 0, ov);
    return this.drawn;
  }
  // The doorway k's box on the picture (ndc x0, y0, x1, y1 into this.box), padded a little and kept on the picture;
  // the whole picture when it reaches round behind the eye. Returns its area (ndc squared).
  _boxOf(pt, k, cam) {
    const r = pt[2] * (0.25 + 0.75 * Math.min(1, pt[3])), H = PORTAL_TALL * r, ya = pt[8 + k];
    const cx = Math.cos(ya), cz = Math.sin(ya), fx = pt[k * 4], fz = pt[k * 4 + 1], my = pt[10 + k] + (0.5 - PORTAL_SINK) * H;
    const m = cam.viewProj; let x0 = 9, y0 = 9, x1 = -9, y1 = -9, behind = false;
    for (let i = 0; i < RIM; i++) {
      const a = i / RIM * 6.2831853, px = fx + cx * Math.cos(a) * r, py = my + Math.sin(a) * 0.5 * H, pz = fz + cz * Math.cos(a) * r;
      const X = m[0] * px + m[4] * py + m[8] * pz + m[12], Y = m[1] * px + m[5] * py + m[9] * pz + m[13], Wc = m[3] * px + m[7] * py + m[11] * pz + m[15];
      if (Wc < 0.3) { behind = true; break; }
      const nx = X / Wc, ny = Y / Wc;
      if (nx < x0) x0 = nx; if (nx > x1) x1 = nx; if (ny < y0) y0 = ny; if (ny > y1) y1 = ny;
    }
    const b = this.box;
    if (behind) { b[0] = -1; b[1] = -1; b[2] = 1; b[3] = 1; return 4; }
    const px = (x1 - x0) * 0.04 + 0.01, py = (y1 - y0) * 0.04 + 0.01;
    b[0] = Math.max(-1, x0 - px); b[1] = Math.max(-1, y0 - py); b[2] = Math.min(1, x1 + px); b[3] = Math.min(1, y1 + py);
    return b[2] > b[0] && b[3] > b[1] ? (b[2] - b[0]) * (b[3] - b[1]) : 0;
  }
  // The carried eye's matrices and frame uniforms, and its choice of the land's pieces.
  _frame(pt, k, u, cam) {
    const e = this.e, o = (1 - k) * 4, ia = k * 4;
    // M: the far side of the pair laid onto this side (the pair undone): q -> R(-turn)(q - B) + A, its height by the grounds
    const back = pt[8 + k] - pt[9 - k] + Math.PI, c = Math.cos(back), s = Math.sin(back), M = this._M;
    M.fill(0); M[0] = c; M[2] = s; M[8] = -s; M[10] = c; M[5] = 1; M[15] = 1;
    const bx = pt[o], bz = pt[o + 1];
    M[12] = pt[ia] - (bx * c - bz * s); M[14] = pt[ia + 1] - (bx * s + bz * c); M[13] = pt[10 + k] - pt[11 - k];
    mul(this._V, cam.view, M);
    // the eye carried through: M's undoing applied to the eye
    const turn = -back, ct = Math.cos(turn), st = Math.sin(turn), ex = cam.x - pt[ia], ez = cam.z - pt[ia + 1], eye = this._eye;
    eye[0] = bx + ex * ct - ez * st; eye[2] = bz + ex * st + ez * ct; eye[1] = cam.y + pt[11 - k] - pt[10 + k];
    // the crop to the doorway's box: ndc box -> -1..1
    const b = this.box, sx = 2 / (b[2] - b[0]), sy = 2 / (b[3] - b[1]), mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, C = this._C;
    C.fill(0); C[0] = sx; C[5] = sy; C[10] = 1; C[15] = 1; C[12] = -sx * mx; C[13] = -sy * my;
    mul(this._PV, cam.proj, this._V); mul(this._VP, C, this._PV);
    // the near plane slanted onto the way out's plane (keep what lies in front of it): in reversed depth the near plane
    // is z = w, so row 2 becomes row 3 - a P (P the plane in the far side's world coordinates)
    const yb = pt[9 - k], nx = Math.sin(yb), nz = -Math.cos(yb), pd = -(nx * bx + nz * bz) + 0.05, VP = this._VP;
    if (!this.noSlant) for (let col = 0; col < 4; col++) {
      const pc = col === 0 ? nx : col === 1 ? 0 : col === 2 ? nz : pd;
      VP[col * 4 + 2] = VP[col * 4 + 3] - SLANT * pc;
    }
    invert(this._inv, VP);
    // the land's pieces for this eye, coarser, within the cropped view
    const L2 = this.lod; L2.setDetail(e.lod.range0 / this.coarse);
    const n = e.parts.terrain ? L2.select(VP, eye[0], eye[2], eye[1], e.parts.farLand === false) : 0;
    if (n) e.device.queue.writeBuffer(this.instVB, 0, L2.inst, 0, n * 4);
    this.pieces = n;
    // the frame's uniforms: this frame's, with the eye, its view, its picture's size and the land's detail its own
    const q = this.ubo.data; q.set(u.subarray(0, FRAME_FLOATS));
    q.set(VP, 0); q.set(this._inv, 16);
    q[32] = eye[0]; q[33] = eye[1]; q[34] = eye[2];
    q[60] = this.w; q[61] = this.h; q[62] = 1 / this.w; q[63] = 1 / this.h;
    q[64] = L2.range0; q[66] = L2.hc;
    q[75] = 2 * Math.tan(cam.fov / 2) / (sy * this.h);
    const V = this._V; q[76] = V[0]; q[77] = V[4]; q[78] = V[8]; q[80] = V[1]; q[81] = V[5]; q[82] = V[9];
    q[87] = 1000;            // (no trees drawn one by one here: the forests painted as their crowns, near ones too)
    q.set(cam.viewProj, 460);
    e.device.queue.writeBuffer(this.ubo, 0, q);
  }
  // The pass that draws the view (before the main picture; cur: the cloud history this frame reads).
  encode(enc, cur, c) {
    if (!this.drawn) return;
    const e = this.e, p = enc.beginRenderPass(this._pass); c.passes++; if (e.timer) e.timer.mark(e._tPortal);
    p.setViewport(0, 0, this.w, this.h, 0, 1); p.setScissorRect(0, 0, this.w, this.h);
    p.setBindGroup(0, this.bgFrames[cur]);
    const set = e.sim.schedule * Sim.CYCLE + e.sim.phase;
    p.setPipeline(e.pTerrain); p.setBindGroup(1, e.bgTerrain[set]);
    p.setVertexBuffer(0, e.gridVB); p.setVertexBuffer(1, this.instVB); p.setIndexBuffer(e.gridIB, 'uint16');
    p.drawIndexed(e.gridIndexCount, this.pieces); c.draws++; c.tris += this.lod.tris;
    if (e.parts.figure) e.drawFigure(p, set, c);
    if (e.parts.sky) { p.setPipeline(this.pSky); p.draw(3); c.draws++; c.tris++; }
    p.end();
  }
  // The doorways in the main picture (first in it: see wgsl/portal.js).
  drawOvals(mp, c) {
    if (!this.pOval) return;
    mp.setPipeline(this.pOval); mp.setBindGroup(1, this.bgOval); mp.draw(OVAL_SEG * 3, 2); c.draws++; c.tris += OVAL_SEG * 2;
  }
}
