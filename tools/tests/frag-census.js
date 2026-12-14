// How many pixels each part of the picture asks the GPU to shade in one frame: the fragment shader's runs, pipeline
// by pipeline. frame-census.js counts what is handed over (draws, triangles, corners); this counts what that work
// becomes once it is cut into pixels, which is where a part made of cards and cutouts spends its time. The frame
// is the engine's own: for one frame its 'picture' pass is given another target and every pipeline in it a
// stand-in made from the same descriptor and the same vertex shader (kept by keep-pipelines.init.js). A part being
// counted gets a fragment shader that adds 1 to its pixel and nothing else; every other part keeps its own
// fragment shader (so what it cuts away with `discard` is cut away) and writes depth only. The sum over the target
// is the number of times the part's fragment shader would run.
//
// Two ways of counting a part whose shader discards (leaf cards, the trees from afar, flowers), because GPUs differ:
//   shaded  the phone's way. A shader that may discard cannot write depth before it has run, and the phone's chip
//           (Adreno) then tests depth after it too, pixel by pixel; before it only the coarse test against what
//           was drawn without discard. So parts that discard hide nothing from each other: every pixel of a card
//           not behind the land or a trunk is shaded, however many cards lie in front. Counted against the depth
//           of the parts that do not discard alone (a little under the phone's: its coarse test works in blocks).
//   ideal   were every pixel tested against all drawn before it (what near-first order could at best reach on a
//           GPU that tests early; counted instance by instance, ?fine=6 a cutout mesh six indices at a time).
// A part that does not discard is tested early on both: one count (its own depth, in the order drawn). So is a part
// that discards but writes no depth (the leaf cards' second pass, plantsCover in plants.js, build 1135): the phone
// tests it before it runs, against all the depth written before it, its first pass's included.
//
//   node tools/phys.cjs tools/tests/frag-census.js --init tools/tests/keep-pipelines.init.js --port P --w 1162 --h 644 --out x.png \
//     --url "?place=jungle&nogov&nostream&res=0&levels=plants:3,far:3,clouds:3,simulation:2,particles:0"
// (?levels= and ?sets=costs,costs-up as frame-census.js; ?only=a|b counts those pipelines alone; ?ideal=0 leaves
// the instance-by-instance count out; the counts are the same on any GPU at the same picture size)
const prm = new URLSearchParams(location.search);
const sets = (prm.get('sets') || 'costs,costs-up').split(',');
const only = prm.get('only') ? prm.get('only').split('|') : null;
const fine = +(prm.get('fine') || 0), wantIdeal = prm.get('ideal') !== '0';
const E = g.engine, dev = E.device, M = g.map, K = window.__kept, out = {};
if (!K) return 'run with --init tools/tests/keep-pipelines.init.js';
g.pause(true); await h.run(10);
const levels = {};
for (const part of (prm.get('levels') || '').split(',').filter(Boolean)) { const [k, v] = part.split(':'); g.governor.force(k, +v); levels[k] = +v; }
// (the trees' let-go and the groves' reach glide to a new level over a second, plants.js glide(): here they are
// set at once, or the count is of a frame the phone never holds)
const settle = () => { if (E.plants) { E.plants.letGo = 0; E.plants.groveR = 0; } };
if (prm.get('levels')) settle();
if (prm.get('levels')) { out.levels = { asked: levels, plantReach: E.plantReach, treeLetGo: E.treeLetGo, landDetail: E.landDetail, groveReach: E.groveReach }; await h.run(4); }
const COSTS = { prairie: { at: [1560, 1536], yaw: 0.785, pitch: 0.08, to: [2100, 1536] }, snow: { at: [1392, 1716], yaw: 0.72, pitch: 0.04, to: [1800, 1150] },
  desert: { at: [734, 2236], yaw: 0.82, pitch: 0.16, to: [1536, 1536] }, jungle: { at: [1717, 2002], yaw: 1.8, pitch: 0.04, to: [1536, 1536] } };
const W = E.color.width, H = E.color.height, FMT = 'rgba16float';
const tex = dev.createTexture({ size: [W, H], format: FMT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }), target = tex.createView();
const rowBytes = Math.ceil(W * 8 / 256) * 256, back = dev.createBuffer({ size: rowBytes * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const half = new Float32Array(65536);
for (let i = 0; i < 65536; i++) { const s = i & 0x8000 ? -1 : 1, e = (i >> 10) & 31, m = i & 1023; half[i] = s * (e === 0 ? m * 2 ** -24 : e === 31 ? Infinity : (1 + m / 1024) * 2 ** (e - 15)); }
const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
const UNIT = ['1.0, 0.0, 0.0, 0.0', '0.0, 1.0, 0.0, 0.0', '0.0, 0.0, 1.0, 0.0', '0.0, 0.0, 0.0, 1.0'];
// ---- what a pipeline is, and its stand-ins
const infos = new Map();
const info = p => {
  let i = infos.get(p); if (i) return i;
  const d = K.desc.get(p); if (!d) throw new Error('a pipeline made before the keeper ran: ' + (p.label || '?'));
  if (!d.fragment) throw new Error('no fragment shader: ' + d.label);
  const fsrc = (K.code.get(d.fragment.module) || '').replace(/\/\/[^\n]*/g, '');
  infos.set(p, i = { d, label: d.label || 'unlabelled', discard: /\bdiscard\b/.test(fsrc), depthOut: /frag_depth/.test(fsrc), writes: !!(d.depthStencil && d.depthStencil.depthWriteEnabled), made: new Map() });
  i.late = i.discard && i.writes;
  return i;
};
// kind: 'mask' its own fragment shader, no colour; 'count' adds 1 in channel ch; z: false = writes no depth
const standIn = (p, kind, ch, z) => {
  const i = info(p), key = kind + ch + (z ? 'z' : ''); let v = i.made.get(key); if (v) return v;
  const d = i.d, ds = d.depthStencil && (z ? d.depthStencil : { ...d.depthStencil, depthWriteEnabled: false });
  if (kind === 'mask') v = dev.createRenderPipeline({ ...d, label: i.label + ' (depth only)', depthStencil: ds, fragment: { ...d.fragment, targets: [{ format: FMT, writeMask: 0 }] } });
  else {
    const module = dev.createShaderModule({ code: K.code.get(d.vertex.module) + `\n@fragment fn fsCount() -> @location(0) vec4f { return vec4f(${UNIT[ch]}); }\n` });
    v = dev.createRenderPipeline({ ...d, label: i.label + ' (count)', depthStencil: ds, vertex: { ...d.vertex, module }, fragment: { module, entryPoint: 'fsCount', targets: [{ format: FMT, blend: ADD }] } });
  }
  i.made.set(key, v); return v;
};
// ---- one frame with the stand-ins. job: { late, counted: Map(label -> channel), split: bool }
const CE = GPUCommandEncoder.prototype, RP = GPURenderPassEncoder.prototype;
const o = { brp: CE.beginRenderPass, sp: RP.setPipeline, d: RP.draw, di: RP.drawIndexed };
async function replay(job) {
  job.rows = new Map(); let pass = null, cur = null, two = null;
  const row = l => { let r = job.rows.get(l); if (!r) job.rows.set(l, r = { draws: 0, inst: 0 }); return r; };
  CE.beginRenderPass = function (d) {
    if (d.label !== 'picture') return o.brp.call(this, d);
    return pass = o.brp.call(this, { ...d, colorAttachments: [{ view: target, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
  };
  RP.setPipeline = function (p) {
    if (this !== pass) return o.sp.call(this, p);
    cur = info(p); two = null;
    const ch = job.counted.get(cur.label);
    if (ch === undefined) return o.sp.call(this, standIn(p, 'mask', 0, cur.late ? !job.late : true));
    if (!cur.late) return o.sp.call(this, standIn(p, 'count', ch, true));
    if (job.late) return o.sp.call(this, standIn(p, 'count', ch, false));
    two = [standIn(p, 'count', ch, false), standIn(p, 'mask', 0, true)];
    return o.sp.call(this, two[0]);
  };
  RP.draw = function (v, n = 1, fv = 0, fi = 0) {
    if (this !== pass) return o.d.call(this, v, n, fv, fi);
    const r = row(cur.label); r.draws++; r.inst += n;
    if (!two) return o.d.call(this, v, n, fv, fi);
    for (let i = 0; i < n; i++) { o.sp.call(this, two[0]); o.d.call(this, v, 1, fv, fi + i); o.sp.call(this, two[1]); o.d.call(this, v, 1, fv, fi + i); }
  };
  RP.drawIndexed = function (n, inst = 1, first = 0, base = 0, fi = 0) {
    if (this !== pass) return o.di.call(this, n, inst, first, base, fi);
    const r = row(cur.label); r.draws++; r.inst += inst;
    if (!two) return o.di.call(this, n, inst, first, base, fi);
    const step = fine > 0 ? fine : n;
    for (let i = 0; i < inst; i++) for (let k = 0; k < n; k += step) {
      const m = Math.min(step, n - k);
      o.sp.call(this, two[0]); o.di.call(this, m, 1, first + k, base, fi + i); o.sp.call(this, two[1]); o.di.call(this, m, 1, first + k, base, fi + i);
    }
  };
  dev.pushErrorScope('validation');
  try { g.scene.dt = 1 / 30; if (g.folk) g.folk.fill(E.folk, g.camera); E.frame(g.scene); await dev.queue.onSubmittedWorkDone(); }
  finally { CE.beginRenderPass = o.brp; RP.setPipeline = o.sp; RP.draw = o.d; RP.drawIndexed = o.di; }
  const err = await dev.popErrorScope(); if (err) throw new Error('the stand-in frame was refused: ' + err.message.slice(0, 600));
  const enc = dev.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: tex }, { buffer: back, bytesPerRow: rowBytes, rowsPerImage: H }, [W, H]);
  dev.queue.submit([enc.finish()]);
  await back.mapAsync(GPUMapMode.READ);
  const u = new Uint16Array(back.getMappedRange()), sum = [0, 0, 0, 0], cov = [0, 0, 0, 0], most = [0, 0, 0, 0], per = rowBytes / 2;
  for (let y = 0; y < H; y++) for (let x = 0, k = y * per; x < W; x++, k += 4) for (let c = 0; c < 4; c++) {
    const v = half[u[k + c]]; if (v > 0) { sum[c] += v; cov[c]++; if (v > most[c]) most[c] = v; }
  }
  back.unmap();
  return { sum, cov, most };
}
async function census() {
  // (first with nothing counted: which pipelines the picture uses, in the order drawn)
  const first = { late: false, counted: new Map() }; await replay(first);
  const all = [...first.rows.keys()], labels = all.filter(l => !only || only.includes(l));
  const byLabel = new Map([...infos.values()].map(i => [i.label, i]));
  const parts = new Map(labels.map(l => [l, { pipeline: l, discards: byLabel.get(l).discard, draws: first.rows.get(l).draws, inst: first.rows.get(l).inst }]));
  const run = async (list, late, field) => {
    for (let k = 0; k < list.length; k += 4) {
      const grp = list.slice(k, k + 4), r = await replay({ late, counted: new Map(grp.map((l, c) => [l, c])) });
      grp.forEach((l, c) => { const p = parts.get(l); p[field] = Math.round(r.sum[c]);
        if (field !== 'ideal') { p.screens = +(r.sum[c] / (W * H)).toFixed(3); p.pixels = r.cov[c]; p.deepest = r.most[c]; } });
    }
  };
  const cut = labels.filter(l => byLabel.get(l).late), plain = labels.filter(l => !byLabel.get(l).late);
  await run(plain, false, 'shaded');
  await run(cut, true, 'shaded');
  if (wantIdeal) await run(cut, false, 'ideal');
  const list = [...parts.values()].sort((a, b) => b.shaded - a.shaded);
  for (const p of list) if (p.deepest >= 2040) p.note = 'a pixel reached the count\'s ceiling (2048): the sum is short';
  const odd = [...infos.values()].filter(i => i.depthOut).map(i => i.label);
  return { picture: [W, H], pixels: W * H, order: all, shadedInAll: list.reduce((s, p) => s + p.shaded, 0), ...(odd.length ? { writesDepthItself: odd } : {}), parts: list };
}
async function view(name, x, z, yaw, pitch, dist, up = 0) {
  h.look(x, z, yaw, pitch, dist);
  if (up) { g.player.y = M.solidAt(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => M.solidAt(a, b)); }
  await h.run(3); g.pause(false); await h.show(2); g.pause(true);
  out[name] = { at: [Math.round(x), Math.round(z)], letGo: +E.plants.letGo.toFixed(3), groveReach: Math.round(E.plants.groveR), ...(await census()) };
}
{ const c = COSTS[M.meta.id];
  if (c && sets.includes('costs')) await view('costs', c.at[0], c.at[1], c.yaw, c.pitch, 6);
  if (c && sets.includes('costs-up')) await view('costs-up', c.to[0], c.to[1], c.yaw, 0.1, 6, 300); }
return out;
