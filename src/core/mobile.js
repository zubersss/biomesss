// Numbered test links retain earlier defaults after the next preview goes up.
const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const inBrowser = typeof document !== 'undefined';
const vNum = q.has('v') ? Number(q.get('v')) : Infinity;
// A shared performance link uses the same rendering budget on a phone,
// a tablet in desktop mode and a computer. Input detection stays separate.
// Opt-in maximum detail. Keep the same mobile shader features on a laptop.
export const ultra = q.get('quality') === 'ultra' && !q.has('bench');
export const performanceMode = !ultra && q.get('performance') === '1';
export const arcana = (q.get('arcana') ?? (!q.has('v') || vNum >= 1223 ? '1' : '0')) !== '0';
const through = Number(q.get('phase')) || Infinity;
export const dawn = q.get('dawn') === '1'
  || (q.get('bench')==='all' && !q.has('dawn'))
  || (inBrowser && !q.has('dawn') && vNum >= 1233);
// Retain the previous grade on numbered links for matched captures.
export const clearLight = dawn && (q.get('clear') ?? (vNum >= 1237 ? '1' : '0')) !== '0';
// Build 1240: grey, not navy, folds in the clouds, and ground filtered along the view instead of by its longest
// stretch. Each can be turned off alone, and an older numbered link keeps its picture.
const release40 = name => (q.get(name) ?? (vNum >= 1240 ? '1' : '0')) !== '0';
export const softCloud = clearLight && release40('softcloud');
export const crispGround = dawn && release40('crisp');
// Keep existing versioned review links reproducible. Full sandbox & 1M particles default on for v>=1233.
export const wildPhysics = dawn && (q.get('fusion') ?? (!q.has('v') || vNum >= 1232 ? '1' : '0')) !== '0';
export const sandboxV2 = wildPhysics && (q.get('sandbox') ?? ((inBrowser || q.has('v')) && vNum >= 1233 ? '1' : '0')) !== '0';
// The 500k reserve halves the work of a full bank while preserving all
// four draw lists and their per-frame visibility limits. Allow an A/B.
export const million = wildPhysics && (q.get('million') ?? (!performanceMode && (inBrowser || q.has('v')) && vNum >= 1233 ? '1' : '0')) !== '0';
export const rayBake = dawn && q.get('rt') !== '0';
export const lightPower = dawn && q.get('light') !== '0';
export const castShadow = lightPower && q.get('castshadow') !== '0';
export const wideLight = lightPower && q.get('spread') !== '0';
export const lantern = wideLight && q.get('lantern') !== '0';
export const twilight = dawn && q.get('twilight') !== '0';
export const steadySky = dawn && q.get('steady') !== '0';
export const nightAir = twilight && q.get('nightair') !== '0';
export const afterglow = nightAir && q.get('atmosphere') !== '0';
// The wide depth sequence gives the cloud volume softer edges, especially
// when seen from below. Keep viewport sizing independent of the sky look.
export const skyFit = steadySky && q.get('skyfit') !== '0';
export const stillClouds = steadySky && (q.get('balance') === '1' || (q.get('skyfix') === '1' && q.get('balance') !== '0'));
export const skyfix = stillClouds && q.get('skyfix') === '1';
// Restore the pre-Dawn cloud rendering independently of camera precision,
// viewport fitting, night lighting and the opt-in depth experiments.
// Keep the approved 1213 links usable when a new preview replaces the page.
const cloudChoice = q.get('classicclouds') ?? (q.get('v') === '1213' ? '0' : '1');
export const classicClouds = !steadySky || (!stillClouds && cloudChoice !== '0');
// Explicit Classic links in the 1214 comparison still open the unmodified
// banks. New games use their relief with continuous coverage through turns.
export const smoothClouds = steadySky && classicClouds &&
  (q.get('smoothclouds') ?? (q.get('v') === '1214' || q.has('classicclouds') ? '0' : '1')) !== '0';
export const cloudHistoryWeight = classicClouds && !smoothClouds ? .10 : .06;
export const corona = lightPower && q.get('corona') !== '0';
export const valleyFlow = rayBake && q.get('flow') !== '0';
export const fronts = valleyFlow && q.get('front') !== '0';
export const relief = rayBake && q.get('relief') !== '0' && !q.has('ground');
export const transport = relief && q.get('transport') !== '0';
export const forestLight = dawn && q.get('forestlight') !== '0' && q.get('imp') !== '1024' && q.get('canopy') !== '0';
export const wood = forestLight && q.get('wood') !== '0';
export const penumbra = dawn && q.get('penumbra') !== '0';
// One switch returns the whole picture to the 1207 preview. The grade
// can also be tested alone with gpulight=0&natural=1.
export const gpuLight = penumbra && q.get('gpulight') !== '0';
export const naturalGrade = dawn && (q.get('natural') === '1' || (gpuLight && q.get('natural') !== '0'))
  && q.get('pp') !== '0' && Number(q.get('grade') || '1') > 0;
export const boughs = dawn && q.get('boughs') !== '0' && q.get('treefar') !== '0' && q.get('trees') !== 'block';
export const orbit = dawn && q.get('orbit') !== '0';
export const columns = orbit && q.get('columns') !== '0';
export const motes = columns && q.get('motes') !== '0';
export const canopyMist = boughs && q.get('veil') !== '0';
export const localForces = dawn && q.get('bounds') !== '0';
export const phaseOn = (step, flag) => through >= step && q.get(flag) !== '0';
export const terrainDetail = phaseOn(2,'terrain');
export const lowLod = q.get('lod') === 'low';
const phone = ultra || performanceMode || (typeof navigator !== 'undefined' &&
  (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints>0));
export const cappedDisplay = phone;
const requestedParticles = q.get('particlepath');
export const particlePath = ['single','split','basic'].includes(requestedParticles)
  ? requestedParticles : phone ? 'split' : 'single';
// Compare resolution handling alone. The old vegetation shaders were removed.
export const protectResolution = phone && q.get('restore') !== '0';
// Before the mobile changes the browser scaled the presented scene once at
// low resolution. Keep the current DPR ceiling even with that path restored.
export const directPicture = phone && q.get('direct') !== '0';
export const wildlife = q.get('wild') !== '0';
export const pilot = q.get('pilot') !== '0';
export const closeFlight = pilot && q.get('chase') === '1';
// The earlier phone preset stops at 92%. The pace preset can reduce
// further for sustained misses, and clarity=1 keeps the full canvas.
// Explicit bench sweeps still sample every level.
export const clarity = directPicture && protectResolution && q.get('clarity') !== '0';
// Budget the volume independently of the scene. Keep the old toggles for
// same-device comparisons. The desktop and WebGL paths keep their settings.
export const phonePace = directPicture && q.get('pace') !== '0';
export const canopyFit = boughs && (q.get('canopyfit') === '1' || (phonePace && q.get('canopyfit') !== '0'));
export const mobileLand = phonePace && q.get('fastland') !== '0';
export const skyScale = ultra ? .40 : phone && q.get('budget') === '1' ? .30 :
  phonePace && q.get('budget') !== '0' ? (clearLight && !stillClouds ? .315 : .26) : .40;
export const performancePixels = performanceMode && phonePace && !q.has('res') && q.get('clarity') !== '1';
export const startResolution = ultra ? 0 : performancePixels ? 5 : phonePace && !q.has('res') && q.get('clarity') !== '1' ? 2 : 0;
export const village = q.get('village') !== '0';
export const homes = village && q.get('homes') !== '0';
export const sameHomes = homes && q.get('samehomes') !== '0';
export const wallCore = sameHomes && q.get('interior') !== '0';
export const meadow = q.get('meadow') !== '0';
export const fields = meadow && (q.get('fields') === '1' || (dawn && q.get('fields') !== '0'));
export const swath = fields && q.get('swath') !== '0';
export const skim = swath && q.get('skim') !== '0';
export const rooted = fields && q.get('rooted') !== '0';
export const wild = swath && q.get('wild') !== '0';
export const sward = dawn && rooted && wild && q.get('sward') !== '0';
export const breeze = sward && q.get('breeze') !== '0';
export const shoots = boughs && q.get('shoots') !== '0' && q.get('trees') !== 'block';
export const packing = orbit && q.get('packing') !== '0';
export const particleCarry = packing && (q.get('carry') ?? (q.get('v') === '1215' ? '0' : '1')) !== '0';
export const grains = dawn && q.get('grains') !== '0';
export const dense = particleCarry && grains && (q.get('dense') ?? (q.get('v') === '1216' ? '0' : '1')) !== '0';
export const swarm = dense && (q.get('swarm') ?? (q.get('v') === '1217' ? '0' : '1')) !== '0';
const previousCast = q.get('v') === '1218';
export const surge = swarm && (q.get('surge') ?? (previousCast ? '0' : '1')) !== '0';
export const fastCast = swarm && (q.get('fastcast') ?? (previousCast ? '0' : '1')) !== '0';
export const flightTrails = (q.get('flighttrails') ?? (previousCast ? '1' : '0')) === '1';
export const sprigs = shoots && (q.get('sprigs') ?? (previousCast ? '0' : '1')) !== '0';
// The second set of leaf sprays (tools/aaa/shoots2.mjs): many small leaves on forked twigs, needles on the tall pine.
// ?leaves=0: the first set, a few big blades to a spray.
export const leafy = shoots && dawn && release40('leaves');
// fur drawn on the animals, their markings feathered and the joins between their parts smoothed (&fur=0: plain coats)
export const fur = wildlife && dawn && release40('fur');
// the guardians' curved parts rounded, and stone, hide and metal given a surface of their own (&carved=0: bare flat facets)
export const carved = dawn && release40('carved');
const current = !q.has('v') || Number(q.get('v')) >= 1220;
const preview = name => (q.get(name) ?? (current ? '1' : '0')) !== '0';
export const steadyTrees = preview('steadytrees');
export const softGrade = dawn && preview('softgrade');
export const firefly = lantern && preview('firefly');
export const fineDust = surge && preview('points');
const release21 = name => (q.get(name) ?? (!q.has('v') || Number(q.get('v')) >= 1221 ? '1' : '0')) !== '0';
export const longDrift = fineDust && release21('longdrift');
export const grainMotion = longDrift &&
  (q.get('grainmotion') ?? (!q.has('v') || Number(q.get('v'))>=1224 ? '1' : '0')) !== '0';
// Compare on the phone first. Workgroup barriers vary in cost by GPU.
export const grainWork = grainMotion && q.get('grainwork') === '1';
export const grainFlow = grainMotion &&
  (q.get('grainflow') ?? (!q.has('v') || Number(q.get('v'))>=1228 ? '1' : '0')) !== '0';
export const wildHerd = release21('wildherd');
export const meadowLight = release21('meadowlight');
export const meadowAir = mobileLand && meadowLight && breeze &&
  (q.get('meadowair') ?? (!q.has('v') || Number(q.get('v'))>=1225 ? '1' : '0')) !== '0';
export const meadowTone = meadowAir &&
  (q.get('meadowtone') ?? (!q.has('v') || Number(q.get('v'))>=1229 ? '1' : '0')) !== '0';
export const villageDetail = release21('villagedetail');
const release30 = name => (q.get(name) ?? (!q.has('v') || Number(q.get('v'))>=1230 ? '1' : '0')) !== '0';
export const grainContact = grainFlow && release30('graincontact');
export const houseTone = sameHomes && villageDetail && release30('housetone');
export const fieldTexture = meadowTone && release30('fieldtexture');
export const meadowReach = fieldTexture && (q.get('meadowreach') ?? (!q.has('v') || Number(q.get('v'))>=1231 ? '1' : '0')) !== '0';
export const joinery = sameHomes && villageDetail &&
  (q.get('joinery') ?? (!q.has('v') || Number(q.get('v'))>=1222 ? '1' : '0')) !== '0';
export const eaves = joinery &&
  (q.get('eaves') ?? (!q.has('v') || Number(q.get('v'))>=1227 ? '1' : '0')) !== '0';
export const skyRelief = !ultra && swarm && phonePace && skyFit && !q.has('nogov') && !q.has('clouds') &&
  (!q.has('bench') || q.get('bench')==='flow' || q.get('bench')==='all') && q.get('skyrelief')!=='0';
export const casterSafe = dawn && (q.get('selfgravity') ?? (q.get('v') === '1216' ? '1' : '0')) !== '1';
export const scatter = !ultra && q.get('scatter') !== '0';
export const blockTrees = village && q.get('trees') === 'block';
export const film = phaseOn(5,'pp');
export const bypass = q.get('pp') === '0';
export const phoneScales = [1,.96,.92,.87,.82,.75,.68];
