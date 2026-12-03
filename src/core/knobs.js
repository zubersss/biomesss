// The governor's knobs: what it may turn down, how much look each step costs, and what each step does.
// Shared by the game (main.js) and the governor's test (tools/tests/governor.test.mjs), so the test steers the real table.
// An apply function only sets engine properties or calls engine.setResolution: never a compile, never an upload.
//
// Engine properties read by other parts (each reads them with a default, so a missing one changes nothing):
//   plantReach  how far grass and scrub are drawn, as a share of their full reach   1 | 0.72 | 0.5 | 0.36
//   treeLetGo   how many times bigger a tree must look on screen before it is let go   1 | 1.25 | 1.6 | 2
//   landDetail  the far land's detail (the ground pieces' first range, as a share)    1 | 0.8 | 0.65
//   groveReach  how far the far groves are drawn, as a share                          1 | 0.6 | 0.35
//   farFolk     far houses, smoke and far animals: 0 all, 1 fewer and nearer, 2 fewest   0 | 1 | 2

// Bump when the table's levels change meaning: levels remembered under an older version are then ignored.
export const KNOBS_VERSION = 1;

const PLANT_REACH = [1, 0.72, 0.5, 0.36], TREE_LET_GO = [1, 1.25, 1.6, 2];
const LAND_DETAIL = [1, 0.8, 0.65], GROVE_REACH = [1, 0.6, 0.35], FAR_FOLK = [0, 1, 2];
// The far knob's look lost per step: dear on the ground (the far land is the view), cheap high up (where its costs grow).
// Until its saving is measured it is ranked as saving 0.32 ms a step on the ground (so it comes after the last step of
// resolution and before the simulation is coarsened) and 1 ms high up (so it comes first there).
const FAR_GROUND = [3, 6], FAR_HIGH = [0.8, 2], FAR_RANK_GROUND = 0.32, FAR_RANK_HIGH = 1;
const HIGH = 150;     // m over the land

// Whether the levels settled on are remembered per place: not for tests and fixed settings (?nogov, ?res, ?sched),
// benchmarks (?bench) or the software test GPU, unless asked for with ?govmem=1.
export function memoryAllowed(params, software) {
  if (params.get('govmem') === '1') return true;
  return !(params.has('nogov') || params.has('res') || params.has('sched') || params.has('bench') || software);
}

export function addKnobs(governor, engine, { params = new URLSearchParams(), resSteps }) {
  const pixels = resSteps.map(s => s * s);
  governor.addKnob({ name: 'resolution', kind: 'pixels', levels: resSteps.length, level: engine.resLevel,
    loss: [1, 1.5, 2.5, 4, 6, 9], gain: 0.5, pixels, apply: l => engine.setResolution(l) });
  governor.addKnob({ name: 'particles', kind: 'work', levels: 3, level: 0, loss: [3, 6], gain: 0.3,
    apply: l => { engine.sim.particleCount = engine.sim.maxParticles >> l; } });
  // The simulation starts "in turns of 2": the eye cannot tell, and it is the last thing spare capacity is spent on.
  governor.addKnob({ name: 'simulation', kind: 'work', levels: 3, level: 1, loss: [0.6, 10], gain: 1.5, apply: l => engine.sim.setSchedule(l) });
  // the clouds: fewer steps along each ray (they settle over a few more frames; little is lost)
  governor.addKnob({ name: 'clouds', kind: 'work', levels: 3, level: 0, loss: [1.2, 3.5], gain: 0.25, apply: l => { engine.cloudQuality = l; } });
  // grass and scrub drawn less far, and trees let go while they still look bigger
  if (engine.plants && engine.plants.count) governor.addKnob({ name: 'plants', kind: 'work', levels: 4, level: 0, loss: [2, 5, 8], gain: 0.4,
    apply: l => { engine.plantReach = PLANT_REACH[l]; engine.treeLetGo = TREE_LET_GO[l]; } });
  // the far costs: far land detail, far groves, far folk
  governor.addKnob({ name: 'far', kind: 'work', levels: 3, level: 0, loss: FAR_GROUND, gain: 0.5, rankGain: FAR_RANK_GROUND,
    apply: l => { engine.landDetail = LAND_DETAIL[l]; engine.groveReach = GROVE_REACH[l]; engine.farFolk = FAR_FOLK[l]; },
    context: (ctx, k) => { const high = ctx.above > HIGH; k.loss = high ? FAR_HIGH : FAR_GROUND; k.rankGain = high ? FAR_RANK_HIGH : FAR_RANK_GROUND; } });
  if (params.has('sched')) governor.force('simulation', +params.get('sched'));
  return governor;
}
