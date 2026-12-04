// The menu's Reset under a storm: a storm's tower is put over the land ahead of the eye (engine.skyFx.storm, as the
// storm power's storms build it) and drawn until it stands, then Reset is pressed (the menu's own button). On the next
// frame the storm must read 0 and the cloud shadow must be marched afresh in full (the cloud uniforms' r[55] = 1,
// then 0 again once the storm is gone); pictures before and after, frame by frame.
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
// next frame: no storm, and the first frame after Reset marched the shadow in full; later frames did not need to
out.ok = out.stormBefore > 0.9 && after[0].storm === 0 && fullAt[0] === 1 && fullAt.slice(1).some(v => v === 0);
out.fullFlags = fullAt;
return out;
