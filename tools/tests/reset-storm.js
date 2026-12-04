// The menu's Reset under a storm: a storm is put over the land ahead of the eye (engine.skyFx.storm, the one tower
// the storm power's storms build) and drawn until it stands, then Reset is pressed (the menu's own button). On the next
// frame the storm (tower and list) and the cloud seeds' storms must read 0, and the cloud body must be being set
// afresh from the seeds (the clouds' shadow is drawn whole every frame now: no flag to watch). A storm power's storm is
// cast too, so the seeds hold a storm before Reset. Pictures before and after, frame by frame.
// ?freshhist: the cloud history is started afresh on Reset (as build 324 did) instead of kept, to compare the two
// (see notes/lifecycle.md)
// node tools/phys.cjs tools/tests/reset-storm.js --url "?place=prairie&nogov&nofolk&clouds=2" --out shots/rs.png --w 1204 --h 540
const prm = new URLSearchParams(location.search), E = g.engine, out = {};
if (prm.has('freshhist')) { const orig = E.resetSky.bind(E); E.resetSky = () => { orig(); E.cloudPrev = null; }; }
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
g.pause(true); await h.run(10);
await h.stand(sx, sz, yaw, -0.12, 7);
// the storm 2.5 km ahead (world metres), at full strength
const st = E.skyFx.storm, wp = E.worldPos || [0, 0];
st[0] = sx + Math.sin(yaw) * 2500 + wp[0]; st[1] = sz - Math.cos(yaw) * 2500 + wp[1]; st[2] = 2600; st[3] = 1;
// and a storm of the storm power's own (its list feeds the cloud seeds' storms): held 5.2 s at the aim, 400 m ahead
{ const P = g.powers, LIGHTNING = 5, aim = { x: sx + Math.sin(yaw) * 400, y: 0, z: sz - Math.cos(yaw) * 400 }; aim.y = g.map.solidAt(aim.x, aim.z);
  const input = { sel: LIGHTNING, area: 0.4, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
  for (let ms = 0; ms <= 5200; ms += 33.3) { input.cast.heldMs = ms; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; }
  input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); }
await h.show(14);
// (the seeds must hold the storm before Reset, or the check after it proves nothing)
out.seedStormsBefore = E.cloudSeeds ? Array.from(E.cloudSeeds.storms).some(v => v !== 0) : false;
out.stormBefore = +st[3].toFixed(3);
await h.shot('storm');
const btn = document.querySelector('#menu [data-act="reset"]');
out.button = !!btn;
btn.click();
out.stormAtReset = st[3];
const after = [];
for (const k of [1, 1, 2, 4]) { await h.show(k); after.push({ storm: st[3] }); await h.shot('after' + after.length); }
out.after = after;
// next frame: no storm anywhere; the shadow drawn whole every frame
const seedStorms = E.cloudSeeds ? Array.from(E.cloudSeeds.storms).some(v => v !== 0) : false;
out.fresh = E.sim.steps < E._volFresh; out.seedStorms = seedStorms;
out.ok = out.stormBefore > 0.9 && out.seedStormsBefore && after[0].storm === 0 && E.skyFx.storms.every(v => v === 0) && !seedStorms;
return out;
