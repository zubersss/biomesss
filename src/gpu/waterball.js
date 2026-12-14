// The ball of water the Gather squeezes out of the clouds (the owner, 2026-12-07: "the clouds should all gather to
// that point and turn into a waterball that I can control and send out or expand back into clouds"; the game's
// part: game/waterball.js). A sphere of water: its surface wobbles in slow waves (harder while it forms or flies),
// stretches along its flight, reflects the sky (strongly at its rims), shows the deep blue-green of the water through
// its middle, glows where the sun shines through it and glints where the sun is mirrored in it. Drawn solid (it writes
// depth), with the haze and the clouds between it and the eye over it, as the figure is.
// One pipeline made at load; per frame one small uniform write and one draw, only while a ball is out.
import { layout, bindGroup, renderPipeline, uniformBuffer, L } from './util.js';
import { FRAME, SKY } from './wgsl/common.js';

export const WB_MAX = 3;          // balls drawn at once (one held at the aim, one flying, and the small one in the traveller's hands)
const LAT = 20, LON = 36;         // the sphere's rings and segments

const WATERBALL = /* wgsl */`
${FRAME}
${SKY}
struct Balls { b : array<vec4f, ${WB_MAX * 3}> }
@group(1) @binding(0) var<uniform> B : Balls;
const LAT = ${LAT}u;
const LON = ${LON}u;
struct VOut { @builtin(position) pos : vec4f, @location(0) world : vec3f, @location(1) n : vec3f, @location(2) @interpolate(flat) k : u32 }

@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VOut {
  // (P: x, y, z, radius; Q: how hard it wobbles, how far formed 0..1, its velocity x, z (m/s); a radius of 0: none;
  // B.b[ii * 3u + 2u].x how frozen it is, 0..1: game/waterball.js)
  let P = B.b[ii * 3u]; let Q = B.b[ii * 3u + 1u];
  var o : VOut; o.k = ii; o.world = vec3f(0.0); o.n = vec3f(0.0, 1.0, 0.0);
  if (P.w <= 0.0) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let quad = vi / 6u; let c = vi % 6u;
  let qi = quad % LON; let qj = quad / LON;
  let du = select(0u, 1u, c == 1u || c == 4u || c == 5u);
  let dv = select(0u, 1u, c == 2u || c == 3u || c == 5u);
  let u = f32(qi + du) / f32(LON) * 6.2831853; let v = f32(qj + dv) / f32(LAT) * 3.14159265;
  let n = vec3f(sin(v) * cos(u), cos(v), sin(v) * sin(u));
  let t = F.cam.w + f32(ii) * 7.3;
  // (slow waves running over the surface: a ball of water is never quite round)
  let wob = Q.x;
  let d = 1.0 + wob * (0.055 * sin(3.0 * n.x + 2.1 * t) * sin(2.0 * n.y + 1.7 * t + 1.0) + 0.045 * sin(4.0 * n.z - 2.6 * t + 2.0 * n.x)
    + 0.03 * sin(5.0 * n.y + 3.3 * t + n.z));
  var p = n * d * P.w * (0.25 + 0.75 * Q.y);
  // (flying: drawn out along its way, a little narrower across it)
  let vel = vec3f(Q.z, 0.0, Q.w); let sp = length(vel);
  if (sp > 1.0) {
    let a = vel / sp; let s = 1.0 + min(sp / 140.0, 0.3);
    let along = dot(p, a);
    p = (p - a * along) / sqrt(s) + a * along * s;
  }
  o.world = P.xyz + p;
  o.n = n;
  o.pos = toClip(o.world);
  return o;
}

@fragment fn fs(v : VOut) -> @location(0) vec4f {
  let P = B.b[v.k * 3u]; let ice = clamp(B.b[v.k * 3u + 2u].x, 0.0, 1.0);
  let toP = v.world - F.cam.xyz; let dist = length(toP); let view = toP / max(dist, 1e-3);
  // (the normal from the ball's middle, nudged by the surface's waves: smooth whatever the mesh)
  let t = F.cam.w + f32(v.k) * 7.3;
  var N = normalize(v.world - P.xyz);
  N = normalize(N + 0.08 * vec3f(sin(9.0 * N.y + 3.1 * t), sin(8.0 * N.z - 2.7 * t), sin(10.0 * N.x + 2.3 * t)));
  let sun = F.sunDir.xyz; let sc = F.sunColor.rgb * F.sunColor.a;
  let ndv = clamp(dot(N, -view), 0.0, 1.0);
  let fres = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);
  // the sky mirrored in it
  let R = reflect(view, N);
  let refl = skyBase(R) * 0.95;
  // what is seen through it: the sky behind bent through the water, darkened and tinted by the depth of water it
  // passes through (thickest through the middle)
  let rf = refract(view, N, 0.75);
  let thick = 2.0 * ndv;
  let absorb = exp(-vec3f(0.55, 0.16, 0.10) * thick * 2.2);
  let behind = skyBase(normalize(rf + vec3f(0.0, 0.05, 0.0))) * absorb;
  // the light it scatters inside: a deep blue-green, brighter on the sun's side, and a glow at its rims where the sun
  // stands behind it
  let lit = clamp(dot(N, sun) * 0.5 + 0.5, 0.0, 1.0);
  let back = pow(clamp(dot(view, sun), 0.0, 1.0), 3.0) * (1.0 - ndv * 0.6);
  let body = vec3f(0.02, 0.13, 0.17) * (0.35 + 0.65 * lit) * (sc * 0.35 + F.skyTop.rgb * 0.6) + vec3f(0.06, 0.42, 0.48) * sc * back * 0.5;
  // (a shimmer of light through it: bright threads that move as the water turns)
  let q = N * 5.0 + vec3f(0.0, t * 0.6, 0.0);
  let threads = pow(abs(sin(q.x + sin(q.y * 1.3) * 1.7) * sin(q.z + sin(q.x * 1.1 + t * 0.4) * 1.9)), 6.0);
  var col = mix(behind * 0.75 + body + vec3f(0.10, 0.35, 0.38) * sc * threads * 0.10 * lit, refl, fres);
  // the sun's glint
  let h = normalize(sun - view);
  col += sc * (pow(clamp(dot(N, h), 0.0, 1.0), 600.0) * 18.0 + pow(clamp(dot(N, h), 0.0, 1.0), 60.0) * 0.25);
  // frozen (Ice on it): white-blue ice, the light scattered through it and a dull sheen, not the clear water's look
  // (the waves are stilled on the game's side: its wobble goes with the water). A mix, no read.
  let frost = (sc * (0.45 + 0.5 * lit) + F.skyTop.rgb * 0.5) * vec3f(0.78, 0.88, 0.97) * (0.55 + 0.45 * lit) + refl * fres * 0.5;
  col = mix(col, frost, ice * 0.9);
  return vec4f(airBetween(col, v.world, view, dist), 1.0);
}
`;

export class WaterBallView {
  constructor(engine) { this.e = engine; this.count = 0; this.ubo = null; }
  destroy() { this.ubo?.destroy(); this.ubo = null; this.bg = null; this.pipe = null; }
  async load(hdrFormat, depthState) {
    const device = this.e.device;
    this.ubo = uniformBuffer(device, 'water balls', WB_MAX * 12);
    this.lay = layout(device, 'water balls', [L.ubo(0, 'vf')]);
    this.bg = bindGroup(device, 'water balls', this.lay, [this.ubo]);
    this.pipe = await renderPipeline(device, 'water balls', [this.e.lFrame, this.lay], WATERBALL, {
      targets: [{ format: hdrFormat }], cullMode: 'back',
      depth: { format: depthState.format, depthWriteEnabled: true, depthCompare: 'greater' } });
  }
  // balls: the game's list (game/waterball.js WaterBalls.list: { x, y, z, r, wob, form, vx, vz, ice }), in the window's metres
  // hand: the small one drawn between the traveller's palms while the Gather holds a ball (game/held.js, main.js)
  prepare(balls, hand = null) {
    this.count = 0;
    if (!this.pipe || ((!balls || !balls.length) && !hand)) return;
    const d = this.ubo.data; d.fill(0);
    let n = 0;
    for (const b of hand ? [...(balls || []), hand] : balls) {
      if (n >= WB_MAX || !(b.r > 0)) continue;
      const o = n * 12, ice = b.ice || 0; d[o] = b.x; d[o + 1] = b.y; d[o + 2] = b.z; d[o + 3] = b.r;
      d[o + 4] = b.wob * (1 - ice); d[o + 5] = b.form; d[o + 6] = b.vx; d[o + 7] = b.vz; d[o + 8] = ice; n++;
    }
    if (!n) return;
    this.e.device.queue.writeBuffer(this.ubo, 0, d);
    this.count = n;
  }
  draw(pass, c) {
    if (!this.count) return;
    pass.setPipeline(this.pipe); pass.setBindGroup(1, this.bg); pass.draw(6 * LAT * LON, this.count);
    if (c) { c.draws++; c.tris += this.count * LAT * LON * 2; }
  }
}
