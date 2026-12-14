// What one frame hands to the GPU, pipeline by pipeline: draw calls, instances, triangles (indexed draws: indices / 3
// x instances) and vertices run (plain draws: vertices x instances), and the compute passes' work groups. Counted by
// standing in for the render pass's own setPipeline / draw / drawIndexed for one frame, so it is the frame as the
// engine encodes it, and the same on any GPU (the rig's timings mean little; these counts are the phone's too).
// At several standpoints of the place: the start, the thickest forest near it (looking level and up into the roof),
// and from 60 m and 300 m up.
//   node tools/phys.cjs tools/tests/frame-census.js --url "?place=jungle&nogov" --out shots/census.png --w 1204 --h 540
// (?sets=start,forest,forest-up,up60,up300 picks the standpoints; ?pics=1 saves a picture of each)
// The phone's own frame: ?levels=plants:3,far:3,clouds:3,simulation:2,particles:0 sets the governor's knobs as a
// Costs report's line 'quality held still' gives them (with ?nogov they then stay), and ?sets=costs,costs-up stands
// where the Costs run stands in this place (benchscript.js COST_SPOTS: on the ground, then 300 m up toward `to`).
// Give the rig the phone's picture, not its canvas: --w 1162 --h 644 with &res=0 is the 0.75 MP of sharpness 6.
const prm = new URLSearchParams(location.search);
const sets = (prm.get('sets') || 'start,forest,forest-up,up60,up300').split(',');
const pics = prm.get('pics') === '1';
const E = g.engine, dev = E.device;
const [sx, sz] = g.map.meta.start, Y = g.map.meta.startYaw || 0;
const out = {};
g.pause(true); await h.run(10);
const levels = {};
for (const part of (prm.get('levels') || '').split(',').filter(Boolean)) { const [k, v] = part.split(':'); g.governor.force(k, +v); levels[k] = +v; }
// (the trees' let-go and the groves' reach glide to a new level over a second, plants.js glide(): here they are
// set at once, or the count is of a frame the phone never holds)
const settle = () => { if (E.plants) { E.plants.letGo = 0; E.plants.groveR = 0; } };
if (prm.get('levels')) settle();
if (prm.get('levels')) { out.levels = { asked: levels, plantReach: E.plantReach, treeLetGo: E.treeLetGo, landDetail: E.landDetail, groveReach: E.groveReach, cloudQuality: E.cloudQuality, res: E.resLevel, particles: E.sim.particleCount }; await h.run(4); }
// (the Costs run's spots, as src/game/benchscript.js has them)
const COSTS = { prairie: { at: [1560, 1536], yaw: 0.785, pitch: 0.08, to: [2100, 1536] }, snow: { at: [1392, 1716], yaw: 0.72, pitch: 0.04, to: [1800, 1150] },
  desert: { at: [734, 2236], yaw: 0.82, pitch: 0.16, to: [1536, 1536] }, jungle: { at: [1717, 2002], yaw: 1.8, pitch: 0.04, to: [1536, 1536] } };
const ground = (x, z) => g.map.solidAt(x, z);
const canopy = (x, z) => g.map.inside(x, z) ? g.map._bilinear(g.map.soil, x, z, 4, 3) : 0;
const RP = GPURenderPassEncoder.prototype, CP = GPUComputePassEncoder.prototype;
const census = async () => {
  const rows = new Map(); let cur = '?';
  const row = k => { let r = rows.get(k); if (!r) rows.set(k, r = { draws: 0, inst: 0, tris: 0, verts: 0, groups: 0 }); return r; };
  const o = { sp: RP.setPipeline, d: RP.draw, di: RP.drawIndexed, csp: CP.setPipeline, cd: CP.dispatchWorkgroups };
  RP.setPipeline = function (p) { cur = (p && p.label) || 'unlabelled'; return o.sp.call(this, p); };
  RP.draw = function (v, i = 1, ...a) { const r = row(cur); r.draws++; r.inst += i; r.verts += v * i; return o.d.call(this, v, i, ...a); };
  RP.drawIndexed = function (n, i = 1, ...a) { const r = row(cur); r.draws++; r.inst += i; r.tris += n / 3 * i; return o.di.call(this, n, i, ...a); };
  CP.setPipeline = function (p) { cur = 'compute: ' + ((p && p.label) || 'unlabelled'); return o.csp.call(this, p); };
  CP.dispatchWorkgroups = function (x, y = 1, z = 1) { const r = row(cur); r.draws++; r.groups += x * y * z; return o.cd.call(this, x, y, z); };
  try { g.scene.dt = 1 / 30; if (g.folk) g.folk.fill(E.folk, g.camera); E.frame(g.scene); await dev.queue.onSubmittedWorkDone(); }
  finally { RP.setPipeline = o.sp; RP.draw = o.d; RP.drawIndexed = o.di; CP.setPipeline = o.csp; CP.dispatchWorkgroups = o.cd; }
  const list = [...rows].map(([k, r]) => ({ pipeline: k, draws: r.draws, inst: r.inst, tris: Math.round(r.tris), verts: r.verts, groups: r.groups }))
    .sort((a, b) => (b.tris + b.verts / 3) - (a.tris + a.verts / 3));
  const sum = list.reduce((s, r) => { s.draws += r.draws; s.tris += r.tris; s.verts += r.verts; return s; }, { draws: 0, tris: 0, verts: 0 });
  return { total: sum, engine: { tris: Math.round(E.counts.tris), draws: E.counts.draws, passes: E.counts.passes, landInst: E.counts.instances }, size: [E.w ?? null, E.h ?? null, E.cw, E.ch], list };
};
async function view(name, x, z, yaw, pitch, dist, up = 0) {
  h.look(x, z, yaw, pitch, dist);
  if (up) {
    g.player.y = ground(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
    g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  }
  await h.run(3);
  if (pics) await h.shot(name); else { g.pause(false); await h.show(2); g.pause(true); }
  out[name] = { at: [Math.round(x), Math.round(z)], canopy: +canopy(x, z).toFixed(2), letGo: +(E.plants.letGo || 0).toFixed(3), groveReach: Math.round(E.plants.groveR || 0), ...(await census()) };
}
if (sets.includes('start')) await view('start', sx, sz, Y, 0.06, 6);
let best = null;
for (let r = 250; r <= 600; r += 50) for (let a = 0; a < 6.283; a += 0.3) {
  const x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r, c = canopy(x, z);
  if (!best || c > best.c) best = { x, z, c };
}
if (best && sets.includes('forest')) await view('forest', best.x, best.z, Y + 1.2, 0.0, 5);
if (best && sets.includes('forest-up')) await view('forest-up', best.x, best.z, Y + 1.2, -0.45, 5);
if (sets.includes('up60')) await view('up60', sx, sz, Y, 0.35, 8, 60);
if (sets.includes('up300')) await view('up300', sx, sz, Y, 0.5, 8, 300);
{ const c = COSTS[g.map.meta.id];
  if (c && sets.includes('costs')) await view('costs', c.at[0], c.at[1], c.yaw, c.pitch, 6);
  if (c && sets.includes('costs-up')) await view('costs-up', c.to[0], c.to[1], c.yaw, 0.1, 6, 300); }
return out;
