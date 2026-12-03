// Villages from the ground and from the air: the village near the start, and villages further off (asleep, drawn
// from their layouts), with their fields, paths, fences and chimney smoke.
// node tools/phys.cjs tools/tests/villages-view.js --url "?place=prairie&nogov" --out shots/vil.png --w 1204 --h 540
// (?views=ground,home60,home300,air1000,far,near,plans picks the pictures; plans: one of each plan, from 120 m up;
// &nocull draws the folk rows out of view too, to compare; &sunel=0.25 puts the sun that high, radians)
// It prints the same counts on every run: the game is held, each view's rows are written once (F.fill) and then held
// while a fixed number of frames is drawn by hand (no frame loop, which drew as many frames as the clock let it and
// moved the window behind the eye, so the counts changed from run to run). It also counts the pipelines and shader
// modules made after loading (there must be none: no compiling during play).
const F = g.folk; if (!F) return 'no folk';
const E = g.engine, sim = E.sim, out = {}, P = new URLSearchParams(location.search);
const only = (P.get('views') || 'ground,home60,home300,air1000,far').split(',');
const FRAMES = 4;
g.pause(true);
await new Promise(r => setTimeout(r, 300));
E.parts.figure = false;                   // (the player's figure would stand in front of what is looked at)
if (P.has('nocull')) E.folk.cull = false;
if (P.has('sunel')) g.setSun(+P.get('sunel'));
// (no pipeline or shader may be made from here on)
const dev = E.device, made = { pipelines: 0, shaders: 0 };
for (const k of ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync']) {
  const f = dev[k].bind(dev); dev[k] = (...a) => { made.pipelines++; return f(...a); };
}
{ const f = dev.createShaderModule.bind(dev); dev.createShaderModule = (...a) => { made.shaders++; return f(...a); }; }
E.time = 0; E.frameNo = 0; g.world.time = 0;
// (the village life's chances are Math.random's: here a fixed sequence, and the village life started afresh with it,
// so its people and animals are the same on every run too)
{ let s = 20261203; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
F.reset();
async function step(n) {
  for (let i = 0; i < n; i++) {
    F.update({ dt: 1 / 30, player: g.player, cam: g.camera, powers: g.powers, sim, world: g.world });
    await E.simulate(1, g.world);
    if ((i & 3) === 3) await new Promise(r => setTimeout(r, 0));
  }
  await E.device.queue.onSubmittedWorkDone();
}
const [ox, oz] = F.origin;
const home = F.villages.find(v => v.home);
out.plan = { villages: F.villages.length, home: home && [home.size, home.plan, Math.round(home.x - ox), Math.round(home.z - oz)] };
// the eye at (x, z), H m over the land, looking at (tx, tz)
const view = async (name, x, z, H, tx, tz, pitch, dist = 10) => {
  const yaw = Math.atan2(tx - x, -(tz - z));
  h.look(x, z, yaw, pitch, dist);
  if (H > 0) { g.player.y += H; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; }
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await step(3);
  // (the rows written once for this eye, then held: every frame below draws the same)
  F.fill(E.folk, g.camera);
  E.folk.hold = true;
  g.scene.dt = 1 / 30;
  for (let i = 0; i < FRAMES; i++) { E.frame(g.scene); await E.device.queue.onSubmittedWorkDone(); }
  await new Promise(r => setTimeout(r, 200));
  await window.__shot(name);
  const fo = E.folk, st = fo.stats || {};
  out[name] = { far: fo.nFar, ground: fo.nGround, fences: fo.nFences, smoke: fo.nSmoke, houses: fo.nHouses, creatures: fo.nCreatures,
    drawn: { houses: fo._nHouses, shadows: fo._nShadows, groundCoarse: fo._v[1], nearFields: fo._nNear, pathPieces: st.pathPieces, groundVerts: st.groundVerts, idxVerts: st.idxVerts,
      culled: st.culledCreatures === undefined ? undefined : [st.culledCreatures, st.culledHouses, st.culledShadows, st.culledGround] } };
  E.folk.hold = false;
};
const st = g.map.meta.start, hx = home.x - ox, hz = home.z - oz;
await step(4);
if (only.includes('ground')) await view('ground', st[0], st[1], 0, hx, hz, 0.12, 6);
if (only.includes('home60')) { const a = Math.atan2(hz - st[1], hx - st[0]); await view('home60', hx - Math.cos(a) * 160, hz - Math.sin(a) * 160, 60, hx, hz, 0.35); }
if (only.includes('home300')) { const a = Math.atan2(hz - st[1], hx - st[0]); await view('home300', hx - Math.cos(a) * 500, hz - Math.sin(a) * 500, 300, hx, hz, 0.5); }
// the nearest village asleep (beyond 1.5 km)
const byDist = F.villages.filter(v => !v.home).map(v => [Math.hypot(v.x - ox - st[0], v.z - oz - st[1]), v]).sort((a, b) => a[0] - b[0]);
const far = byDist.find(p => p[0] > 1600 && g.map.inside(p[1].x - ox - (p[1].x - ox - st[0]) / p[0] * 700, p[1].z - oz - (p[1].z - oz - st[1]) / p[0] * 700, 100));
if (far) out.farVillage = [far[1].size, far[1].plan, Math.round(far[0])];
const any = byDist.find(p => p[0] > 1600);
if (only.includes('air1000') && any) { const v = any[1]; await view('air1000', st[0], st[1], 1000, v.x - ox, v.z - oz, 0.45); }
if (only.includes('far') && far) { const v = far[1], vx = v.x - ox, vz = v.z - oz, a = Math.atan2(vz - st[1], vx - st[0]); await view('far', vx - Math.cos(a) * 700, vz - Math.sin(a) * 700, 120, vx, vz, 0.22); }
if (only.includes('near')) { const a = Math.atan2(hz - st[1], hx - st[0]) + 0.6; await view('near', hx - Math.cos(a) * 70, hz - Math.sin(a) * 70, 28, hx, hz, 0.45, 6); }
if (only.includes('plans')) for (const plan of ['shore', 'road', 'square', 'scatter', 'farm']) {
  const v = F.villages.filter(v => v.plan === plan && !v.home && g.map.inside(v.x - ox - 160, v.z - oz + 160, 30) && g.map.inside(v.x - ox, v.z - oz, 0)).sort((a, b) => Math.hypot(a.x - ox - st[0], a.z - oz - st[1]) - Math.hypot(b.x - ox - st[0], b.z - oz - st[1]))[0];
  if (!v) continue;
  const vx = v.x - ox, vz = v.z - oz;
  await view('plan-' + plan, vx - 160, vz + 160, 120, vx, vz, 0.55, 6);
  out['plan-' + plan].size = v.size; out['plan-' + plan].awake = !!v.on;
}
out.madeAfterLoad = made;
return out;
