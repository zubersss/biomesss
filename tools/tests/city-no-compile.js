// No pipeline, shader module or bind group layout is made after loading with the city awake and in view: its
// people (the fine figure and the coarse one), its houses, their smoke, and the far knob's three levels.
// tools/tests/no-compile.js walks every knob of the governor at the start, where no city is (some 20 minutes on a
// slow rig); this is the short one for the city's own drawing, run where the game opens on the square.
// node tools/phys.cjs tools/tests/city-no-compile.js --port 8091 --url "?place=prairie&nogov&at=square" --w 600 --h 300
const F = g.folk, C = F && F.city; if (!C) return 'no city in this place';
const dev = g.gpu.device, sim = g.engine.sim;
const NAMES = ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createShaderModule', 'createBindGroupLayout'];
const calls = []; let at = 'after load';
for (const n of NAMES) { const o = dev[n]; dev[n] = function (desc) { calls.push({ call: n, at, label: (desc && desc.label) || '' }); return o.call(this, desc); }; }
g.pause(true);
async function step(n) { for (let i = 0; i < n; i++) { F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world }); await g.engine.simulate(1, g.world); } }
const out = { steps: [] };
const shown = async (label, frames) => { at = label; const c0 = calls.length; await h.show(frames); const d = g.engine.folk; out.steps.push(`${label}: ${calls.length - c0} (people drawn ${d._fam[0]}, of them fine ${d._nFine})`); };
await step(20);
await shown('on the square', 6);
// up the High Street from its end: the crowd far off (coarse figures), rows of shops both sides
const P = C.plan, x = P.x - 150 * P.ux - g.map.world.x0, z = P.z - 150 * P.uz - g.map.world.z0;
h.look(x, z, Math.atan2(P.ux, -P.uz), 0.05, 5); await step(4);
await shown('down the High Street', 4);
for (const k of [1, 2, 0]) { g.engine.farFolk = k; await step(2); await shown('far knob ' + k, 3); }
out.city = F.count().city; out.made = calls.length; out.calls = calls.slice(0, 12);
// (the wrapper sees a module made on purpose)
dev.createShaderModule({ label: 'made on purpose', code: 'fn f() {}' }); out.wrapperSees = calls.length === out.made + 1;
return out;
