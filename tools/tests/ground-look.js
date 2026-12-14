// The ground's materials seen from near: stills of each of the 8 materials of the ground pack (site/assets/aaa/
// pbrpack_*.bin, read in wgsl/painted.js where a pixel is under 0.34 m: one material a pixel, picked by what lies
// there), at named spots of a place, that come out the same on every run of the same build. To hold a new pack against
// the old one: the same views before and after.
//   node tools/serve.mjs 8101 dist &
//   node tools/phys.cjs tools/tests/ground-look.js --port 8101 --url "?place=desert&nogov&nostream" --out shots/look/desert.png --w 1204 --h 540
// writes <out>-<view>-<camera>.png for every view of the place (VIEWS below) and both cameras, and returns for each
// which material the shader picks in front of the eye (worked out from the fields as the shader does: `ahead`, with
// `share`, how much of the ground 2 to 12 m ahead is that material, and `wall`, how much of it is steep enough for
// the rock's picture to be laid upright) and whether the material the view is meant to show is there (`meantShare`,
// `ok`).
// (places: desert, prairie, snow, jungle; one to three minutes a still on the rig, most of it the 12 frames)
//   ?nostream   keeps the window on the place's home (the views are in metres from the home's corner, as meta.start is)
//   ?nogov      the governor stands aside (quality at its starting levels)
//   ?views=start,dune     only these views          ?cams=walk,feet,game,near   which cameras (walk and feet where none are named)
//   ?at=name:x,z,yaw[:slot[:w]];...   views of one's own (yaw in radians: 0 looks toward -z, 1.57 toward +x; w: a
//                                 wall, see below), besides or instead of the named ones (?views=none)
//   ?steps=6 simulation steps before each still, ?frames=12 frames drawn for it (as stills-exact.js)
//   ?off=clouds,particles leaves parts of the picture out (engine.parts)
//   ?keep       the world is not put back to its start before each still (faster; a still then depends on those before it)
//   ?hud        the game's buttons stay in the picture (they are hidden: they cover the ground at the lower right)
// The cameras: `walk`, an eye 2 m over the ground at the spot looking along the heading 20 degrees down (what a walker
// sees ahead: the material from 1.6 m ahead to where it fades out, 11 to 17 m off at 1204 x 540); `feet`, an eye 3 m
// up looking 55 degrees down (the ground from under the eye to 7 m ahead; the picture's middle row is 2 m ahead and
// spans 10 m of ground, so one tile of a material, 2.5 to 4.2 m, is a quarter to under half the picture's width);
// `game`, the game's own view over the shoulder with the figure in it (for scale); `near`, an eye 0.7 m up looking
// 70 degrees down (with ?res=0 a pixel is 1.5 to 2.2 mm of ground: the pack's finest level, see below). But for
// `game` the figure is not drawn and the player stands 5 m behind the eye, so
// neither they nor their shadow nor their footprints are in the picture. A view may give a camera its own pitch and
// height. A wall (`wall: true`: a steep face, where the shader lays the rock's picture upright, u along the wall and
// v its height) has its spot on the face and its heading up it: `walk` then looks level at the face from 5 m over
// it, and `feet`, 3 m over it looking 55 degrees down, sees it nearly square on. A view may leave parts of the
// picture out (`off`: the grass that hides the ground).
// Deterministic as stills-exact.js is: the game paused, the world put back to its start, the clocks set, every step
// and frame counted at 1/30 s; the place's own sun. Here the world is put back before every still, the sky's clock
// and the clouds' drift with it, so the ground of a still does not depend on which others were taken (build 1133:
// a view taken third in one run and fifth in another had every row of ground identical; a view taken alone and as
// the last of eight differed in 0.06 % of the pixels, by 2/255 at most). The sky may: the clouds' picture gathers
// over frames from the one before, and after a still from another spot was up to 8/255 off in a tenth of the
// picture, all of it sky. The first still of two runs is identical. The rig's software GPU repeats itself; a real
// GPU need not.
// The rig has 16 sampled textures a shader, so it reads the pack through the storage-buffer path (pbrMipTap), at 512;
// a phone with 18 or more reads two texture arrays with the sampler's own filtering. The materials are the same,
// **the levels shown are not**: here lod = log2(px * N / scale) plus a little noise, rounded to one of five levels;
// on the phone lod = log2(px * 0.68 * N / scale), trilinear over all ten. And with ?nogov the engine stays at its
// starting resolution level 2 (engine.js RES_STEPS[2] = 0.8): a 1204 x 540 still is drawn at 962 x 432 and
// stretched (?res=0 draws every pixel), where the phone draws 546 rows at the governor's floor, 874 at the starting
// level and 1093 at most. So `walk`, `feet` and `game` show the pack's levels 2 to 4 (level 1 on the 4.2 m rock
// tiles only, level 0 nowhere) where the phone is 0.9 to 1.9 levels finer near the player, and at its floor
// sharpens the picture besides: these stills understate how sharp and how much in relief the near ground is on the
// phone. `near` with ?res=0 puts level 0 on nearly all of this screen (a reviewer's count: 97 to 100 %; the same
// camera at 1.2 m without ?res=0 showed level 1 on the 2.5 to 2.8 m tiles). The phone's own picture is the judge.
// Which place shows which: the shader tells the places apart by their trees (F.crown.w: 1 pines, 2 broad-leaved,
// 3 palms; plants.js CROWN_STYLE), and the Prairie's are the Jungle's 2. So the Prairie's open ground is the
// rainforest's floor (7) and its rock the Jungle's (6), not dry earth (3) and grey rock (4) (build 1133): dry earth
// shows only in the Desert and the Snow, grey rock only in the Snow. The views say what is drawn, not what was meant.
const prm = new URLSearchParams(location.search);
const STEPS = +(prm.get('steps') || 6), FRAMES = +(prm.get('frames') || 12);
const E = g.engine, dev = E.device, M = g.map, cam = g.camera, place = M.meta.id, out = {};

// The materials: 0 sand, 1 desert sandstone, 2 dried mud, 3 dry earth (the default), 4 grey rock, 5 snow, 6 jungle
// rock, 7 the rainforest's floor. Each view: a spot (m from the home's corner), a heading, the material meant to
// fill the foreground there (`least`: the share of the ground ahead it must have for the view to count as showing
// it, 0.7 where none is given), and for a camera its own pitch (radians down) and height over the ground (m).
const VIEWS = {
  desert: [
    { name: 'start', x: 734, z: 2236, yaw: 0.82, slot: 1 },          // the rock shelf the game opens on: level sandstone
    { name: 'dune', x: 602, z: 2222, yaw: 1.2, slot: 0 },            // open sand, the heading 40 degrees off the wind
    { name: 'playa', x: 2174, z: 2414, yaw: 0.8, slot: 2 },          // the dried lake's bed
    { name: 'cliff', x: 500, z: 2720, yaw: -2.8, slot: 1, wall: true },   // a face of the mesa south of the start (rise 1 in 1), lit from the side
    { name: 'cliff2', x: 530, z: 2042, yaw: 1.71, slot: 1, wall: true },  // a steeper face north-west of it, in the sun, seen from nearer
    { name: 'hard', x: 788, z: 2216, yaw: 0.8, slot: 3 },            // hard bare ground at the oasis: the default material
  ],
  prairie: [
    // (the Prairie draws the Jungle's two materials: see the head of this file)
    { name: 'start', x: 1536, z: 1560, yaw: 0.785, slot: 7 },        // the ground between the grass, where the game opens
    { name: 'bare', x: 1536, z: 1560, yaw: 0.785, slot: 7, off: ['grass', 'flowers'] },   // the same with the grass and flowers not drawn
    { name: 'rock', x: 2066, z: 1184, yaw: 0.0, slot: 6 },           // a level outcrop, the sun from the left: the one dry, level view of material 6
  ],
  snow: [
    { name: 'start', x: 1404, z: 1716, yaw: 0.72, slot: 5 },         // the moraine the game opens on, the sun behind the eye
    { name: 'snow', x: 1404, z: 1716, yaw: 2.6, slot: 5 },           // the same snow with the sun from the side
    { name: 'rock', x: 1592, z: 1688, yaw: 1.55, slot: 4, wall: true },   // the valley's side east of the start: grey rock, a face
    { name: 'bare', x: 878, z: 2402, yaw: 0.72, slot: 3 },           // snowless stony ground down the valley: the default material
  ],
  jungle: [
    { name: 'start', x: 1536, z: 1536, yaw: 0.6, slot: 7 },          // the start's glade (tall grass over the floor)
    { name: 'floor', x: 1717, z: 2002, yaw: 0.6, slot: 7 },          // under the roof of the forest
    { name: 'bare', x: 1717, z: 2002, yaw: 0.6, slot: 7, off: ['grass', 'flowers'] },   // the same with the grass not drawn
    // (rock: in the Jungle's home there is none but the rims of its lakes' bowls, 0.06 % of its cells: a ring one
    // cell wide whose face is under the water. This looks along the rim of the lake below the start, the lake to the
    // left: the rock shows through the water, and as a narrow band at its edge. Elsewhere the Jungle's rock shows
    // only on ground a power has drawn up.)
    { name: 'rock', x: 1709, z: 1283, yaw: 2.16, slot: 6, least: 0.05 },
  ],
};
const CAMS = {
  walk: { up: 2.0, pitch: 0.35 },
  feet: { up: 3.0, pitch: 0.96 },
  game: { follow: true, pitch: 0.22, dist: 6.2 },
  near: { up: 0.7, pitch: 1.22 },
};
const WALL = { walk: { up: 5.0, pitch: 0.0 } };

// ---- which material the shader picks at a spot (wgsl/painted.js, "Terrain PBR"): from the fields as they are now
const NAMES = ['sand', 'sandstone', 'dried mud', 'dry earth', 'grey rock', 'snow', 'jungle rock', 'forest floor'];
// with a pack of nine layers the loader hands the Prairie the grey rock as slot 6 and its own ground as slot 7
// (aaapacks.js groundLayersFor)
if (E.aaa && /, 9 layers/.test(E.aaa.groundPack || '') && g.map.meta.id === 'prairie') { NAMES[6] = 'grey rock'; NAMES[7] = 'prairie ground'; }
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// (as the shader has it: isDesert = F.crown.w > 2.5, isJungle = 1.5 < F.crown.w < 2.5; F.crown is engine.farView)
const trees = E.farView ? E.farView[3] : 0, asDesert = trees > 2.5, asJungle = trees > 1.5 && trees < 2.5;
const rockSlot = asDesert ? 1 : asJungle ? 6 : 4, baseSlot = asJungle ? 7 : 3;
let fL = null, fG = null, fV = null;
const n = M.n, cell = M.cell;
const at = (a, x, z, st = 1, off = 0) => M._bilinear(a, x, z, st, off);
const solid = (x, z) => at(fG, x, z) + at(fL, x, z, 4, 0) + at(fL, x, z, 4, 1);
function slotAt(x, z) {
  if (!M.inside(x, z, 2 * cell)) return { slot: -1 };
  const sand = at(fL, x, z, 4, 0), snowD = at(fL, x, z, 4, 1), water = at(fV, x, z, 4, 3);
  const pr = M.paint ? at(M.paint, x, z, 4, 0) / 255 : 0, pb = M.paint ? at(M.paint, x, z, 4, 2) / 255 : 0;
  const gx = (solid(x + cell, z) - solid(x - cell, z)) / (2 * cell), gz = (solid(x, z + cell) - solid(x, z - cell)) / (2 * cell), slope = Math.hypot(gx, gz);
  const rockAmt = Math.max(pr, ss(0.95, 1.3, slope) * (1 - pb));
  let slot = baseSlot;
  if (ss(0, 0.12, snowD) > 0.42) slot = 5; else if (pb > 0.34) slot = 2; else if (ss(0.015, 0.20, sand) > 0.42) slot = 0; else if (rockAmt > 0.34 || slope > 0.48) slot = rockSlot;
  return { slot, wall: (slot === 1 || slot === 4 || slot === 6) && slope > 0.55, water: water > 0.01, slope, sand, snow: snowD, rock: pr, mud: pb };
}
// (the ground 2 to 12 m ahead of the eye, a fan 50 degrees wide: the share of each material in it; ground under
// water counts as water, not as its material)
function ahead(x, z, yaw) {
  const c = new Array(8).fill(0); let tot = 0, wall = 0, water = 0;
  for (let d = 2; d <= 12; d += 1) for (let a = -0.44; a <= 0.441; a += 0.11) {
    const s = slotAt(x + Math.sin(yaw + a) * d, z - Math.cos(yaw + a) * d); if (s.slot < 0) continue;
    tot++; if (s.water) { water++; continue; }
    c[s.slot]++; if (s.wall) wall++;
  }
  let best = 0; for (let k = 1; k < 8; k++) if (c[k] > c[best]) best = k;
  return { slot: best, of: k => tot ? +(c[k] / tot).toFixed(2) : 0, share: tot ? +(c[best] / tot).toFixed(2) : 0, wall: tot ? +(wall / tot).toFixed(2) : 0, water: tot ? +(water / tot).toFixed(2) : 0,
    others: c.map((v, k) => v && k !== best ? NAMES[k] + ' ' + (v / tot).toFixed(2) : '').filter(Boolean).join(', ') };
}

// ---- the stills
g.pause(true);
await dev.queue.onSubmittedWorkDone();
for (const id of prm.has('hud') ? ['ver'] : ['ver', 'hud', 'touch']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; }
for (const k of (prm.get('off') || '').split(',').filter(Boolean)) E.parts[k] = false;
function fresh() {
  if (g.folk && g.folk.reset) g.folk.reset();
  // (the sky's own clock, the clouds' drift and the eased gloom run on through the game's Reset: put back as well,
  // so that the clouds and their shadows are the same whichever stills were taken before, and however many frames
  // the page drew before this script stopped it)
  if (E.cloudDrift) { E.cloudDrift[0] = 0; E.cloudDrift[1] = 0; } E.gloom = 0; E._heavyT = -1e9;
  if (E.cloudSeeds) E.cloudSeeds.clock = (g.scene.sky.clouds && g.scene.sky.clouds.clock0) || 0;
  E.sim.reset(); E.flowers.clearGrown(); if (g.powers && g.powers.reset) g.powers.reset(); E.resetSky();
}
let clock = 1000;
const draw = async k => {
  for (let i = 0; i < k; i++) {
    g.scene.dt = 1 / 30; E.time = clock * (1 / 30); E.shown = E.time; E.frameNo = clock; clock++;
    if (g.folk) g.folk.fill(E.folk, cam);
    E.frame(g.scene); await dev.queue.onSubmittedWorkDone();
  }
  await new Promise(r => setTimeout(r, 150));
};
const heightAt = (a, b) => M.solidAt(a, b);
// (the window's corner against the home's: the views are in the home's metres, wherever the window is)
const ox = M.world && M.meta.home ? M.meta.home[0] - M.world.x0 : 0, oz = M.world && M.meta.home ? M.meta.home[1] - M.world.z0 : 0;

async function still(v, cn) {
  const c = CAMS[cn], own = v[cn] || (v.wall ? WALL[cn] : null) || {}, name = v.name + '-' + cn, t0 = performance.now();
  const x = v.x + ox, z = v.z + oz, yaw = v.yaw, pitch = own.pitch ?? c.pitch;
  if (!M.inside(x, z, 60)) { out[name] = 'outside the window (open the place with ?nostream)'; return; }
  if (!prm.has('keep')) fresh();
  const t1 = performance.now();
  const fx = Math.sin(yaw), fz = -Math.cos(yaw);
  cam.shake = 0; cam.quake = 0; cam.pull = 0; cam.fovScale = 1; cam.fly = 0; cam._level = 0; cam._flying = false; cam.wallK = -1;
  if (c.follow) {
    E.parts.figure = true;
    h.look(x, z, yaw, pitch, own.dist ?? c.dist); cam._d = cam.dist; cam._fx = undefined;
    cam.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, heightAt);
  } else {
    // the player 5 m behind the eye, out of the picture; the eye itself at the spot, as high over it as the camera says
    E.parts.figure = false;
    h.look(x - fx * 5, z - fz * 5, yaw, pitch, 6.2);
    const up = own.up ?? c.up, rx = Math.cos(yaw), rz = Math.sin(yaw);
    // (the game's camera looks at a point 1.72 m over and 0.55 m right of whom it follows, from `dist` behind it:
    // followed here is a point that puts that eye where it is wanted)
    const eye = { x: x - rx * 0.55, y: M.solidAt(x, z) + up - 1.72, z: z - rz * 0.55, yaw, flying: false, flyBlend: 0, airSpeed: undefined, speed: 0, altitude: 0 };
    cam.dist = 0.001; cam._d = 0.001; cam._fx = undefined; cam.yaw = yaw; cam.pitch = pitch;
    cam.update(1 / 30, 0, 0, eye, innerWidth / innerHeight, heightAt);
  }
  const was = {}; for (const k of v.off || []) { was[k] = E.parts[k]; E.parts[k] = false; }
  g.world.time = 500; clock = 1000;
  await E.simulate(STEPS, g.world);
  const t2 = performance.now();
  await draw(FRAMES);
  const t3 = performance.now();
  await window.__shot(name);
  for (const k in was) E.parts[k] = was[k];
  fL = await h.read('L'); fG = await h.read('G'); fV = await h.read('V');
  const here = slotAt(x, z), a = ahead(x, z, yaw);
  out[name] = { at: [v.x, v.z], yaw: +yaw.toFixed(2), pitch: +pitch.toFixed(2), eye: [+(cam.x - ox).toFixed(1), +cam.y.toFixed(1), +(cam.z - oz).toFixed(1)], overGround: +(cam.y - M.solidAt(cam.x, cam.z)).toFixed(2),
    meant: v.slot === undefined ? null : v.slot + ' ' + NAMES[v.slot], ahead: a.slot + ' ' + NAMES[a.slot], share: a.share, wall: a.wall, water: a.water, others: a.others,
    meantShare: v.slot === undefined ? null : a.of(v.slot), ok: v.slot === undefined ? null : a.of(v.slot) >= (v.least ?? 0.7),
    here: { slope: +here.slope.toFixed(2), sand: +here.sand.toFixed(2), snow: +here.snow.toFixed(2), rock: +here.rock.toFixed(2), mud: +here.mud.toFixed(2) },
    canopy: +(M.inside(x, z) ? M._bilinear(M.soil, x, z, 4, 3) : 0).toFixed(2), tris: Math.round(E.counts.tris), draws: E.counts.draws, seconds: [t1 - t0, t2 - t1, t3 - t2, performance.now() - t3].map(t => Math.round(t / 1000)) };
}

const want = (prm.get('views') || '').split(',').filter(Boolean);
let views = (VIEWS[place] || []).filter(v => !want.length || want.includes(v.name));
for (const t of (prm.get('at') || '').split(';').filter(Boolean)) {
  const [name, pos, slot, w] = t.split(':'), [x, z, yaw] = pos.split(',').map(Number);
  views.push({ name, x, z, yaw: yaw || 0, slot: slot === undefined || slot === '' ? undefined : +slot, wall: w === 'w' });
}
const cams = (prm.get('cams') || 'walk,feet').split(',').filter(c => CAMS[c]);
out.place = place; out.build = window.BUILD ? window.BUILD.build : null; out.pack = E.aaa ? (E.aaa.groundPack || 'pbr v' + E.aaa.pbrVer) : 'none';
out.window = M.world ? [M.world.x0, M.world.z0] : null; out.trees = trees; out.rock = rockSlot + ' ' + NAMES[rockSlot]; out.open = baseSlot + ' ' + NAMES[baseSlot];
for (const v of views) for (const c of cams) await still(v, c);
return out;
