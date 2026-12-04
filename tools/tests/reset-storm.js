// The menu's Reset under a storm: a storm is put over the land ahead of the eye (engine.skyFx.storm, the one tower
// the storm power's storms build) and drawn until it stands, then Reset is pressed (the menu's own button). On the next
// frame the storm (tower and list) and the cloud seeds' storms must read 0, and the cloud body must be being set
// afresh from the seeds (the clouds' shadow is drawn whole every frame now: no flag to watch); pictures before and
// after, frame by frame.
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
// (the full-march flag each frame, as the frame's cloud uniforms are written)
const fullAt = [];
const q = E.device.queue, wb = q.writeBuffer.bind(q);
q.writeBuffer = (buf, off, data, ...rest) => { if (buf === E.cloudUBO) fullAt.push(data[55]); return wb(buf, off, data, ...rest); };
await h.show(14);
out.stormBefore = +st[3].toFixed(3);
await h.shot('storm');
fullAt.length = 0;
const btn = document.querySelector('#menu [data-act="reset"]');
out.button = !!btn;
btn.click();
out.stormAtReset = st[3];
const after = [];
for (const k of [1, 1, 2, 4]) { await h.show(k); after.push({ storm: st[3], fullFlags: fullAt.slice() }); await h.shot('after' + after.length); }
out.after = after;
// next frame: no storm anywhere; the shadow drawn whole every frame
const seedStorms = E.cloudSeeds ? Array.from(E.cloudSeeds.storms).some(v => v !== 0) : false;
out.fresh = E.sim.steps < E._volFresh; out.seedStorms = seedStorms;
out.ok = out.stormBefore > 0.9 && after[0].storm === 0 && E.skyFx.storms.every(v => v === 0) && !seedStorms && fullAt.every(v => v === 1);
out.fullFlags = fullAt;
return out;
