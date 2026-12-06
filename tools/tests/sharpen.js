// The sharpen at the two lowest sharpness steps (levels 5-6), on and off, for the same still picture: the game is
// held and each view is drawn by a fixed number of frames by hand, as in still-ab.js, once with the sharpen
// at each amount of ?amounts= (default: the engine's own) and once without (amount 0), so they differ only by it. Views: start, h300out, grass (low over the grass at the
// start, for shimmer), lowsun (toward a low sun, for halos); in the snow: start, h300.
// node tools/phys.cjs tools/tests/sharpen.js --url "?place=prairie&nogov&nofolk&res=6&present=canvas" --out shots/sh.png --w 1204 --h 540
// (leave out &present=canvas for the read-back presenter, where the shader does the stretch; ?views=, ?frames=6)
const prm = new URLSearchParams(location.search), id = g.map.meta.id, st = g.map.meta.start, sy = g.map.meta.startYaw || 0;
const sd = g.scene.sky.sunDir, sunYaw = Math.atan2(sd[0], -sd[2]);
const VIEWS = {
  prairie: { start: [1536, 1560, 0.785, 0.08, 6.2, 0], h300out: [st[0], st[1], sy, 0.25, 24, 300], grass: [1536, 1560, 0.785, 0.32, 3.5, 0],
    lowsun: [1536, 1560, sunYaw + 0.25, -0.02, 6.2, 0, 0.1] },     // (last: the low sun stays)
  snow: { start: [st[0], st[1], sy, 0.08, 6.2, 0], h300: [st[0], st[1], sy + 1.5, 0.25, 24, 300] },
};
const views = VIEWS[id] || { start: [st[0], st[1], sy, 0.08, 6.2, 0], h300: [st[0], st[1], sy, 0.25, 24, 300] };
const only = (prm.get('views') || '').split(',').filter(Boolean), frames = +(prm.get('frames') || 6);
const E = g.engine, base = E.sharpen ?? 0.07, amounts = (prm.get('amounts') || String(base)).split(',').map(Number), out = { level: E.resLevel, readback: !!g.gpu.readback, picture: [E.renderW, E.renderH], screen: [E.cw, E.ch] };
g.pause(true); await new Promise(r => setTimeout(r, 300));
for (const [name, v] of Object.entries(views)) {
  if (only.length && !only.includes(name)) continue;
  const [x, z, yaw, pitch, dist, H, el] = v;
  if (el !== undefined) g.setSun(el);
  for (const [k, amt] of [0, ...amounts, 0].entries()) {     // (the first is drawn and not kept: the camera settles from the last view)
    E.sharpen = amt; const tag = name + (amt ? '-' + amt : '-off');
    E.sim.reset(); E.time = 0; E.frameNo = 0; g.world.time = 0;
    h.look(x, z, yaw, pitch, dist);
    if (H > 0) { g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true; }
    g.camera._fx = undefined;
    g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
    g.scene.dt = 1 / 30;
    for (let i = 0; i < frames; i++) { E.frame(g.scene); await E.device.queue.onSubmittedWorkDone(); }
    await new Promise(r => setTimeout(r, 200));
    if (k === 0) continue;
    await window.__shot(tag);
    out[tag] = +E.postUBO.data[6].toFixed(3);
  }
}
E.sharpen = base;
return out;
