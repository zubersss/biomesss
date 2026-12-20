// The governor's knobs: what it may turn down, how much look each step costs, and what each step does.
// Shared by the game (main.js) and the governor's test (tools/tests/governor.test.mjs), so the test steers the real table.
// An apply function only sets engine properties or calls engine.setResolution: never a compile, never an upload.
//
// Engine properties read by other parts (each reads them with a default, so a missing one changes nothing):
//   plantReach  how far grass and scrub are drawn, as a share of their full reach   1 | 0.72 | 0.5 | 0.36
//               (the grass's far rings, out to some 200 m, are never shortened by it: they are drawn with plainer
//               tufts instead, see flowers.js RING_MESH)
//   treeLetGo   how many times bigger a tree must look on screen before it is let go   1 | 1.25 | 1.6 | 2
//   landDetail  the far land's detail (the ground pieces' first range, as a share)    1 | 0.8 | 0.65 | 0.65
//   groveReach  how far the far groves are drawn, as a share                          1 | 0.6 | 0.35 | 0.35
//   farFolk     far houses, smoke and far animals: 0 all, 1 fewer and nearer, 2 fewest   0 | 1 | 2 | 2
//   farShape    the far land's light on ridges and gullies beyond the window (worldShape): 1 on, 0 off   1 | 1 | 1 | 0
//   portal.scale, portal.coarse  the view through a doorway of space: its pixels to the doorway's, and how much coarser
//               its land is than the main picture's                                  0.75, 2 | 0.5, 3 | 0 (a swirl)
//   cloudQuality  the clouds' steps through their band, as an index into VOL_STEPS (engine.js)   0 | 1 | 2 | 3 (15, 12, 10, 8)
//   swordDetail   the Sword's faces and light: 0 full, 1 longer pieces and fewer afterimages, 2 far cuts as hairlines   0 | 1 | 2

// Bump when the table's levels change meaning: levels remembered under an older version are then ignored.
import {cappedDisplay,protectResolution,directPicture,clarity,phonePace,canopyFit,performanceMode,performancePixels,clearLight,ultra} from './mobile.js';
export const KNOBS_VERSION = performanceMode ? 8 : phonePace ? 7 : clarity ? 6 : protectResolution ? (directPicture ? 5 : 4) : cappedDisplay ? 3 : 2;

const PLANT_REACH = [1, 0.72, 0.5, 0.36], TREE_LET_GO = [1, 1.25, 1.6, 2];
// (the far knob's 4th level keeps the 3rd's reaches and turns the far land's worldShape off beyond the window)
const LAND_DETAIL = [1, 0.8, 0.65, 0.65], GROVE_REACH = [1, 0.6, 0.35, 0.35], FAR_FOLK = [0, 1, 2, 2], FAR_SHAPE = [1, 1, 1, 0];
// The far knob's look lost per step: dear on the ground (the far land is the view), cheap high up (where its costs grow).
// Until its saving is measured it is ranked as saving 0.32 ms a step on the ground (so it comes after the last step of
// resolution and before the simulation is coarsened) and 1 ms high up (so it comes first there).
const FAR_GROUND = [3, 6, 9], FAR_HIGH = [0.8, 2, 3], FAR_RANK_GROUND = 0.32, FAR_RANK_HIGH = 1;
const HIGH = 150;     // m over the land
// The view through a doorway: smaller, then a swirl. Ranked only while a view is seen (a doorway of a pair facing the
// eye, big enough on the picture): otherwise its steps would save nothing, so they are ranked as losing everything.
// Seen, its steps are ranked the cheapest losses of all, so that the view through is shed before anything else visible.
const PORTAL_SCALE = [0.75, 0.5, 0], PORTAL_COARSE = [2, 3, 3], PORTAL_LOSS = [0.3, 0.8], PORTAL_UNSEEN = [99, 99];

// Whether the levels settled on are remembered per place: not for tests and fixed settings (?nogov, ?res, ?sched),
// benchmarks (?bench) or the software test GPU, unless asked for with ?govmem=1.
export function memoryAllowed(params, software) {
  if (ultra) return false;
  if (params.get('govmem') === '1') return true;
  return !(params.has('nogov') || params.has('res') || params.has('sched') || params.has('bench') || software);
}

export function addKnobs(governor, engine, { params = new URLSearchParams(), resSteps }) {
  const pixels = resSteps.map(s => s * s);
  const speed = performanceMode && phonePace;
  const adaptive = performancePixels && !params.has('res') && params.get('clarity') !== '1';
  const limit = clarity && !params.has('res') && !adaptive ? (params.get('clarity') === '1' ? 1 : phonePace ? 5 : 3) : resSteps.length;
  // A cold jungle start can reallocate the canvas twice during a cast.
  // Start one step above the measured steady resolution on larger phones.
  // Only the initial choice changes. All levels stay available for play.
  const forestStart=canopyFit && phonePace && engine.map?.meta?.id==='jungle' &&
    !params.has('res') && !params.has('nogov') && params.get('clarity')!=='1';
  const responsive=phonePace && params.get('startfit')!=='0';
  const poolFit=responsive && params.get('poolfit')!=='0';
  const start=forestStart && engine.resLevel===2 && engine.cw*engine.ch*pixels[2]>560000 ? 3 : engine.resLevel;
  const resolution = governor.addKnob({ name: 'resolution', kind: 'pixels', levels: Math.min(limit,resSteps.length), level: Math.min(limit-1,start),
    // Leave room for a cast even after a long spell of standing still.
    // A sustained quiet view can earn one more step of grass and cloth
    // detail. Keep the same starting scale, overload response and floor.
    min: adaptive ? (clearLight ? 3 : 4) : 0,
    loss: adaptive ? [2, 3, 4, 6, 2, 2.5] : cappedDisplay ? [2, 3, 4, 6, 8, 11] : [1, 1.5, 2.5, 4, 6, 9], gain: 0.5, pixels, apply: l => engine.setResolution(l) });
  // The old 3 MP canvas at its last step still had 750k scene pixels.
  // A small 1.5x phone canvas can start below that even at full resolution.
  governor.compactPixels = protectResolution && engine.cw*engine.ch <= 750000 ? resolution : null;
  if (phonePace && !params.has('res')) governor.phonePixels = resolution;
  governor.performancePixels = adaptive;
  if (directPicture) engine.onPictureResize = () => {
    governor.compactPixels = protectResolution && engine.cw*engine.ch <= 750000 ? resolution : null;
    // Android often reports the smaller browser area during load and
    // enters fullscreen on the first tap, after addKnobs has already run.
    if(responsive && forestStart && governor.frame<45 && resolution.level===2 &&
        engine.cw*engine.ch*pixels[2]>560000)governor.force('resolution',3);
    governor.settle();
  };
  const particles=governor.addKnob({ name: 'particles', kind: 'work', levels: 3, level: 0, loss: [3, 6], gain: 0.3,
    apply: l => { engine.sim.particleCount = engine.sim.maxParticles >> l; engine.sim.powderDrawScale = [1, .65, .38][l] ?? 1; },
    context: responsive ? (ctx,k)=>{
      // The probe measures actual screen coverage. Testing a quarter
      // pool over empty air can mistake an unrelated hitch for its cost.
      // lateRecent is a fading count per 90 frames, not a fraction.
      const comfortable=poolFit ? governor.utilLong<1 && governor.lateRecent<3 :
        governor.utilLong<.94 && governor.lateRecent<3;
      if(engine.sim.seeThrough<.025 || comfortable)
        k.uselessUntil=Math.max(k.uselessUntil,governor.frame+2);
    } : null });
  if(poolFit)governor.phoneParticles=particles;
  // The simulation starts "in turns of 2": the eye cannot tell, and it is the last thing spare capacity is spent on.
  governor.addKnob({ name: 'simulation', kind: 'work', levels: 3, level: ultra ? 0 : phonePace ? 2 : 1, min: speed && !params.has('sched') ? 2 : 0, loss: [0.6, 10], gain: 1.5, apply: l => engine.sim.setSchedule(l) });
  // the clouds: fewer steps along each ray (they settle over a few more frames; little is lost: a body is lit at its
  // skin whatever the steps, see VOL_MARCH; the fewest steps make thin wisps fainter)
  // The ground has less sky than flight. Never infer a 15-step flight budget
  // from a quiet start on the prairie. Respect an explicit cloud comparison.
  const phoneClouds = !ultra && phonePace && !params.has('clouds');
  governor.addKnob({ name: 'clouds', kind: 'work', levels: 4, level: phoneClouds ? 3 : 0, min: phoneClouds ? (speed ? 3 : 2) : 0, loss: [1.2, 3.5, 5], gain: 0.25, apply: l => { engine.cloudQuality = l; } });
  // grass and scrub drawn less far, and trees let go while they still look bigger
  if (engine.plants && engine.plants.count) governor.addKnob({ name: 'plants', kind: 'work', levels: 4, level: (speed || forestStart) ? 3 : phonePace ? 2 : 0, min: speed ? 3 : 0, loss: [2, 5, 8], gain: 0.4,
    apply: l => { engine.plantReach = PLANT_REACH[l]; engine.treeLetGo = TREE_LET_GO[l]; } });
  // the far costs: far land detail, far groves, far folk; last, the far land's ridge light beyond the window
  governor.addKnob({ name: 'far', kind: 'work', levels: 4, level: phonePace ? 3 : 0, min: speed ? 3 : 0, loss: FAR_GROUND, gain: 0.5, rankGain: FAR_RANK_GROUND,
    apply: l => { engine.landDetail = LAND_DETAIL[l]; engine.groveReach = GROVE_REACH[l]; engine.farFolk = FAR_FOLK[l]; engine.farShape = FAR_SHAPE[l]; },
    context: (ctx, k) => { const high = ctx.above > HIGH; k.loss = high ? FAR_HIGH : FAR_GROUND; k.rankGain = high ? FAR_RANK_HIGH : FAR_RANK_GROUND; } });
  // the Sword's cuts drawn coarser: longer pieces; at level 2 records beyond 1200 m as hairlines (sword light sheds
  // its afterimages, sparks and trails too). Cuts themselves, the carve and the things never change with it.
  // (never tried while no cut is drawn: it would save nothing then, and the trial would cost the others their turn)
  if (engine.cuts) governor.addKnob({ name: 'sword', kind: 'work', levels: 3, level: 0, loss: [0.6, 2], gain: 0.3, apply: l => { engine.swordDetail = l; },
    context: (ctx, k) => { if (!(engine.cuts && engine.cuts.count > 0)) k.uselessUntil = Math.max(k.uselessUntil, governor.frame + 2); } });
  // the view through a doorway of space: fewer pixels and coarser land, then a plain swirl
  if (engine.portal) governor.addKnob({ name: 'portals', kind: 'work', levels: 3, level: 0, loss: PORTAL_UNSEEN, gain: 0.3, rankGain: 0.5,
    apply: l => { engine.portal.scale = PORTAL_SCALE[l]; engine.portal.coarse = PORTAL_COARSE[l]; },
    context: (ctx, k) => {
      k.loss = engine.portal.seen ? PORTAL_LOSS : PORTAL_UNSEEN;
      if(responsive && !engine.portal.seen)k.uselessUntil=Math.max(k.uselessUntil,governor.frame+2);
    } });
  if (params.has('sched')) governor.force('simulation', +params.get('sched'));
  if (ultra) {
    // Level zero is the highest setting in every detail ladder.
    for (const knob of governor.knobs) governor.force(knob.name,0);
    governor.enabled=false;
  }
  return governor;
}
