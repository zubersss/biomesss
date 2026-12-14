// Stills that come out the same on every run of the same build, to hold two builds against each other pixel by pixel
// (a change that must not alter the picture: culling, draw order, a shader rewritten to the same arithmetic). The page's
// first frames run on the wall clock, so the world is first put back as it was at the start (the game's own Reset), the
// clocks are set, and every step and frame after that is counted: the same number of simulation steps and of drawn
// frames, each of 1/30 s, at each standpoint. Run it twice on one build first: the two sets must be identical, or the
// comparison means nothing (the rig's software GPU repeats itself; a real GPU need not).
//   node tools/phys.cjs tools/tests/stills-exact.js --url "?place=jungle&nogov" --out shots/a.png --w 1204 --h 540
// then the same with the other build's server and --out shots/b.png, and compare the pairs of files.
// ?sets=start,forest,forest-up,up60,up300,village picks the standpoints; ?steps=6 simulation steps before each still;
// ?frames=12 frames drawn for each (the clouds' picture settles over them); ?off=clouds,particles leaves parts of the
// picture out (engine.parts), to find which part a difference is in.
const prm = new URLSearchParams(location.search);
const sets = (prm.get('sets') || 'start,forest,forest-up,up60,up300').split(',');
const STEPS = +(prm.get('steps') || 6), FRAMES = +(prm.get('frames') || 12);
const E = g.engine, dev = E.device, out = {};
g.pause(true);
await dev.queue.onSubmittedWorkDone();
// (the build's number in the corner is the one thing that must differ between two builds)
{ const ver = document.getElementById('ver'); if (ver) ver.style.visibility = 'hidden'; }
for (const k of (prm.get('off') || '').split(',').filter(Boolean)) E.parts[k] = false;
// the world as it was at the start, and the clocks at a round number
if (g.folk && g.folk.reset) g.folk.reset();
E.sim.reset(); E.flowers.clearGrown(); if (g.powers && g.powers.reset) g.powers.reset(); E.resetSky();
const [sx, sz] = g.map.meta.start, Y = g.map.meta.startYaw || 0;
const ground = (x, z) => g.map.solidAt(x, z);
const canopy = (x, z) => g.map.inside(x, z) ? g.map._bilinear(g.map.soil, x, z, 4, 3) : 0;
let clock = 1000;
const draw = async n => {
  for (let i = 0; i < n; i++) {
    g.scene.dt = 1 / 30; E.time = clock * (1 / 30); E.frameNo = clock; clock++;
    if (g.folk) g.folk.fill(E.folk, g.camera);
    E.frame(g.scene); await dev.queue.onSubmittedWorkDone();
  }
  await new Promise(r => setTimeout(r, 150));
};
async function view(name, x, z, yaw, pitch, dist, up = 0) {
  h.look(x, z, yaw, pitch, dist);
  if (up) { g.player.y = ground(x, z) + up; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; }
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  g.world.time = 500; clock = 1000;
  await E.simulate(STEPS, g.world);
  await draw(FRAMES);
  await window.__shot(name);
  out[name] = { at: [Math.round(x), Math.round(z)], canopy: +canopy(x, z).toFixed(2), tris: Math.round(E.counts.tris), draws: E.counts.draws, simSteps: E.sim.steps };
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
if (sets.includes('village')) {
  const F = g.folk, v = F && F.villages.find(v => v.home);
  if (v) { const W = g.map.world, ox = W ? W.x0 : 0, oz = W ? W.z0 : 0; await view('village', v.x - ox, v.z - oz, Y, 0.25, 26); }
}
return out;
