// Still pictures that two builds draw alike, for comparing them pixel by pixel: the game is held, the simulation is
// put back to the map as built, and each view is drawn by a fixed number of frames by hand (no frame loop, so no
// timing changes what is seen). Best with &nofolk (the village life has chances of its own).
// node tools/phys.cjs tools/tests/still-ab.js --url "?place=prairie&nogov&nofolk" --out shots/ab.png --w 1204 --h 540
// (?views=start,daisies,...; a view: x, z, yaw, pitch, distance, height over the ground; ?frames=6 frames per view)
const prm = new URLSearchParams(location.search), id = g.map.meta.id, st = g.map.meta.start, sy = g.map.meta.startYaw || 0;
const VIEWS = {
  prairie: { start: [1536, 1560, 0.785, 0.08, 6.2, 0], daisies: [1350, 1364, -0.75, 0.08, 7.0, 0], dandelions: [1752, 1662, 2.03, 0.08, 7.0, 0],
    sunward: [1536, 1560, -2.3, 0.06, 6.2, 0], h300out: [st[0], st[1], sy, 0.25, 24, 300], h300down: [st[0], st[1], sy, 0.85, 24, 300], h60: [st[0], st[1], sy, 0.3, 24, 60] },
  snow: { start: [st[0], st[1], sy, 0.08, 6.2, 0], h60: [st[0], st[1], sy, 0.25, 24, 60], h300: [st[0], st[1], sy + 1.5, 0.25, 24, 300], h300b: [st[0], st[1], sy - 1.5, 0.3, 24, 300] },
  desert: { start: [st[0], st[1], sy, 0.08, 6.2, 0], h300: [st[0], st[1], sy, 0.25, 24, 300] },
};
const views = VIEWS[id] || { start: [st[0], st[1], sy, 0.08, 6.2, 0], h300: [st[0], st[1], sy, 0.25, 24, 300] };
const only = (prm.get('views') || '').split(',').filter(Boolean), frames = +(prm.get('frames') || 6);
const E = g.engine, out = {};
g.pause(true); await new Promise(r => setTimeout(r, 300));
for (const [name, v] of Object.entries(views)) {
  if (only.length && !only.includes(name)) continue;
  const [x, z, yaw, pitch, dist, H] = v;
  E.sim.reset(); E.time = 0; E.shown = 0; E.frameNo = 0; g.world.time = 0;
  h.look(x, z, yaw, pitch, dist);
  if (H > 0) { g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true; }
  g.camera._fx = undefined;
  g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  g.scene.dt = 1 / 30;
  for (let i = 0; i < frames; i++) { E.frame(g.scene); await E.device.queue.onSubmittedWorkDone(); }
  await new Promise(r => setTimeout(r, 200));
  await window.__shot(name);
  out[name] = { draws: E.counts.draws, tris: E.counts.tris };
}
return out;
