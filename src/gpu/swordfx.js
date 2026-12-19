// The Sword's light (DESIGN.md 8.2): slashes, the phantom blade, rings, flying swords, the rift's black core, the time
// sheet, portal half rims, sparks, the level arc, and the blade tip's trail. One pipeline made at load, one draw a
// frame and only while there is light to draw (or while warming: one transparent instance). The core writes its
// instances into sword.fx each frame; this adds what it keeps from frame to frame itself: the flying swords' trails
// (by their order among the flying swords) and the blade tip's trail (from the figure's own pose, figure.js figTip).
import { layout, bindGroup, renderPipeline, L } from './util.js';
import { SWORDFX, SFX_SEG, SFX_INST, SFX_FLY_HIST, SFX_TIP_N, SFX_TRAIL_BASE, SFX_TIP_BASE, SFX_VEC4 } from './wgsl/swordfx.js';
import { figTip } from './figure.js';

const FX = 16, MAX_FX = 64, K_FLYING = 3, K_TRAIL = 7, K_SLASH = 0;
const TRAILED = [false, true, true, true, true, true, true, false, false, false, true];   // swing kinds that leave the tip's trail
const ADD = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };

export class SwordFx {
  // (its buffer let go with the place: Engine.destroy calls this; without it each place change kept one alive)
  destroy() { this.buf?.destroy(); this.buf = null; this.bg = null; this.pipe = null; }
  constructor(engine) {
    this.e = engine; this.count = 0; this.bytes = 0; this.frameNo = 0;
    this.data = new Float32Array(SFX_VEC4 * 4);
    this.hist = this.data.subarray(SFX_TRAIL_BASE * 4, SFX_TIP_BASE * 4);     // (views made once)
    this.seen = new Uint8Array(64);                 // flying sword slots seen last frame
    this.tipN = 0; this.tipOn = false; this._clock = new Float64Array(1); this._tip = new Float64Array(3); this._mid = new Float64Array(3);
  }
  async load(hdrFormat, depthState) {
    const device = this.e.device;
    this.buf = device.createBuffer({ label: 'sword light', size: SFX_VEC4 * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.lay = layout(device, 'sword light', [L.buf(0, 'vf', true)]);
    this.bg = bindGroup(device, 'sword light', this.lay, [this.buf]);
    this.pipe = await renderPipeline(device, 'sword light', [this.e.lFrame, this.lay], SWORDFX, {
      targets: [{ format: hdrFormat, blend: ADD }],
      depth: { format: depthState.format, depthWriteEnabled: false, depthCompare: 'greater' } });
  }

  // Each frame before the main pass: what to draw, uploaded. sw: the Sword (or undefined), cam: the camera, player.
  prepare(sw, cam, player) {
    this.count = 0; this.bytes = 0; this.frameNo++;
    if (!sw || !this.pipe || !this.buf) { this.tipN = 0; return; }
    const d = this.data, det = this.e.swordDetail | 0, src = sw.fx;
    let n = Math.min(sw.nFx | 0, MAX_FX), slots = 0;
    for (let i = 0; i < n * FX; i++) d[i] = src[i];
    // the flying swords' trails: 8 past places, one every other frame
    let fly = 0;
    for (let k = 0; k < n; k++) {
      const o = k * FX;
      d[o + 11] = det;
      if (Math.round(d[o]) !== K_FLYING || fly >= 64) continue;
      const j = fly++, h = j * SFX_FLY_HIST * 4, x = d[o + 4], y = d[o + 5], z = d[o + 6];
      d[o + 7] = j;
      const jump = (this.hist[h] - x) ** 2 + (this.hist[h + 1] - y) ** 2 + (this.hist[h + 2] - z) ** 2;
      // (a jump of over 30 m is the window moving or a new sword: the trail starts afresh; a diving sword, p2.x = 1,
      // steps up to 100 m a frame and keeps its trail)
      if (!this.seen[j] || jump > (d[o + 12] > 0.5 ? 1e4 : 900)) { for (let m = 0; m < SFX_FLY_HIST; m++) { this.hist[h + m * 4] = x; this.hist[h + m * 4 + 1] = y; this.hist[h + m * 4 + 2] = z; } }
      else {
        if ((this.frameNo & 1) === 0) for (let m = SFX_FLY_HIST - 1; m > 0; m--) { const a = h + m * 4; this.hist[a] = this.hist[a - 4]; this.hist[a + 1] = this.hist[a - 3]; this.hist[a + 2] = this.hist[a - 2]; }
        this.hist[h] = x; this.hist[h + 1] = y; this.hist[h + 2] = z;
      }
      this.seen[j] = 2;
    }
    for (let j = 0; j < 64; j++) this.seen[j] = this.seen[j] === 2 ? 1 : 0;
    slots = fly;
    // the blade tip's trail, from the figure's own pose (at the knob's level 1, every other frame)
    const fu = this.e.figUBO.data, kind = Math.round(fu[10]); this._clock[0] = this.e.time;
    const on = TRAILED[kind] === true && figTip(fu, this._clock, this._tip, 1) && figTip(fu, this._clock, this._mid, 0.45);
    let pushed = false;
    if (on) {
      const b = SFX_TIP_BASE * 4;
      // (a fresh swing, or the window moved under it: the trail starts afresh rather than joining old places)
      if (!this.tipOn || (d[b + 4] - this._tip[0]) ** 2 + (d[b + 5] - this._tip[1]) ** 2 + (d[b + 6] - this._tip[2]) ** 2 > 100) this.tipN = 0;
      if (this.tipN === 0 || det === 0 || (this.frameNo & 1) === 0) {
        d.copyWithin(b + 8, b, b + (SFX_TIP_N - 1) * 8);
        d[b] = this._mid[0]; d[b + 1] = this._mid[1]; d[b + 2] = this._mid[2]; d[b + 4] = this._tip[0]; d[b + 5] = this._tip[1]; d[b + 6] = this._tip[2];
        this.tipN = Math.min(SFX_TIP_N, this.tipN + 1); pushed = true;
      }
    } else if (this.tipN > 0) this.tipN = Math.max(0, this.tipN - 2);
    this.tipOn = on;
    if (this.tipN >= 2) {
      const o = n * FX; d[o] = K_TRAIL; d[o + 1] = 0; d[o + 2] = fu[11] > 1.5 ? 2 : 1; d[o + 3] = 0;
      d[o + 7] = this.tipN; d[o + 11] = det; n++;
    }
    // warming: one instance that draws nothing (a slash at the end of its age)
    if (sw.warm > 0 && n === 0) {
      const o = 0; d[o] = K_SLASH; d[o + 1] = 1; d[o + 2] = 1; d[o + 3] = 0.1;
      d[o + 4] = player.x; d[o + 5] = player.y + 1; d[o + 6] = player.z; d[o + 8] = player.x + 1; d[o + 9] = player.y + 1; d[o + 10] = player.z; d[o + 11] = 0; d[o + 15] = 0;
      n = 1;
    }
    this.count = n;
    if (!n) return;
    const q = this.e.device.queue;
    q.writeBuffer(this.buf, 0, d.buffer, 0, n * FX * 4); this.bytes = n * FX * 4;
    if (slots) { q.writeBuffer(this.buf, SFX_TRAIL_BASE * 16, d.buffer, SFX_TRAIL_BASE * 16, slots * SFX_FLY_HIST * 16); this.bytes += slots * SFX_FLY_HIST * 16; }
    if (this.tipN >= 2 && pushed) { q.writeBuffer(this.buf, SFX_TIP_BASE * 16, d.buffer, SFX_TIP_BASE * 16, SFX_TIP_N * 32); this.bytes += SFX_TIP_N * 32; }
  }

  // In the main pass, after the streaks: one draw, only while there is something to draw.
  draw(pass, c) {
    if (!this.count || !this.pipe) return;
    pass.setPipeline(this.pipe); pass.setBindGroup(1, this.bg); pass.draw(6 * SFX_SEG, this.count);
    if (c) { c.draws++; c.tris += this.count * SFX_SEG * 2; }
  }
}
