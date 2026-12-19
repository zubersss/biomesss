// A unit of pure load: one step of a made-up 512 x 512 simulation (ten reads and two writes per cell) that changes
// nothing in the game. It is used for two things only:
//   - while loading, a burst of it makes the phone clock its GPU up, so the engine can learn how long its own
//     stages take at full clock (the phone clocks the GPU down when the load is light);
//   - in the benchmark's "ladder", more and more of it is added each few seconds to find how much work per
//     frame the phone can take before frames come late.
import { texture2D, USE, L, layout, bindGroup, computePipeline } from './util.js';

const N = 512;
const CODE = /* wgsl */`
@group(0) @binding(0) var tA : texture_2d<f32>;
@group(0) @binding(1) var tB : texture_2d<f32>;
@group(0) @binding(2) var oA : texture_storage_2d<rgba16float, write>;
@group(0) @binding(3) var oB : texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id : vec3u) {
  let p = vec2i(id.xy); let m = vec2i(${N - 1});
  if (p.x > m.x || p.y > m.y) { return; }
  let pL = max(p + vec2i(-1, 0), vec2i(0)); let pR = min(p + vec2i(1, 0), m);
  let pD = max(p + vec2i(0, -1), vec2i(0)); let pU = min(p + vec2i(0, 1), m);
  let a = textureLoad(tA, p, 0); let b = textureLoad(tB, p, 0);
  let an = textureLoad(tA, pL, 0) + textureLoad(tA, pR, 0) + textureLoad(tA, pD, 0) + textureLoad(tA, pU, 0);
  let bn = textureLoad(tB, pL, 0) + textureLoad(tB, pR, 0) + textureLoad(tB, pD, 0) + textureLoad(tB, pU, 0);
  textureStore(oA, p, mix(a, an * 0.25, 0.2) * 0.999 + b * 0.001);
  textureStore(oB, p, mix(b, bn * 0.25, 0.2) * 0.999 + a * 0.001);
}
`;

export class LoadUnit {
  constructor(device) { this.device = device; }
  static prewarm(device) {
    const lay = layout(device, 'load unit', [L.tex(0, 'c'), L.tex(1, 'c'), L.store(2, 'rgba16float'), L.store(3, 'rgba16float')]);
    return computePipeline(device, 'load unit', [lay], CODE).catch(() => {});
  }
  async load() {
    const d = this.device;
    this.tex = [0, 1, 2, 3].map(i => texture2D(d, 'load unit ' + i, N, N, 'rgba16float', USE.sim));
    const lay = layout(d, 'load unit', [L.tex(0, 'c'), L.tex(1, 'c'), L.store(2, 'rgba16float'), L.store(3, 'rgba16float')]);
    this.pipeline = await computePipeline(d, 'load unit', [lay], CODE);
    this.groups = [bindGroup(d, 'load unit 0', lay, [this.tex[0].view, this.tex[1].view, this.tex[2].view, this.tex[3].view]),
                   bindGroup(d, 'load unit 1', lay, [this.tex[2].view, this.tex[3].view, this.tex[0].view, this.tex[1].view])];
    this.flip = 0;
  }
  // Adds n units of load to the frame, as one compute pass.
  run(enc, n, desc) {
    if (!this.pipeline) return;
    const pass = enc.beginComputePass(desc);
    pass.setPipeline(this.pipeline);
    for (let i = 0; i < n; i++) { pass.setBindGroup(0, this.groups[this.flip]); pass.dispatchWorkgroups(N / 8, N / 8); this.flip = 1 - this.flip; }
    pass.end();
  }
  destroy() { for (const t of this.tex || []) t.destroy(); }
}
