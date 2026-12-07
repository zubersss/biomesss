// A storm's thundercloud (CB in src/gpu/wgsl/cloudbody.js; the owner on build 933: "the top of them are weak not
// enough high storm cloud colunimbus"): a storm of ?r m (default 300) put in the storm list at full strength, ?d m
// ahead of the start (default 1500; it may lie beyond the volume, in the far sky), ?age s old (default 60: its tower
// fully grown), the cloud body made afresh, ?frames frames drawn (default 30), then a picture looking at it from the
// ground (?up: the eye's pitch, negative looks up; default -0.18). ?side: the storm that many metres to the right.
// node tools/phys.cjs tools/tests/storm-cb.js --url "?place=desert&nogov&nofolk&d=1500" --out shots/cb.png --w 1204 --h 540
const prm = new URLSearchParams(location.search), d = +(prm.get('d') || 1500), R = +(prm.get('r') || 300), frames = +(prm.get('frames') || 30);
const age = +(prm.get('age') ?? 60), up = +(prm.get('up') || -0.18), side = +(prm.get('side') || 0);
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0, P = g.powers, E = g.engine;
const x = sx + Math.sin(yaw) * d + Math.cos(yaw) * side, z = sz - Math.cos(yaw) * d + Math.sin(yaw) * side;
const list = g.world.sky.storms;
if (!list) return { error: 'no storm list (world.sky.storms)' };
const put = () => { list.fill(0); list[0] = x; list[1] = z; list[2] = R; list[3] = 1; list[4] = 1; list[5] = age; list[6] = 1; list[7] = 100; list[10] = 1; };
const u = P.update; P.update = function (...a) { const r = u.apply(this, a); put(); return r; };
g.pause(true); put();
try {
  await h.stand(sx, sz, yaw, up, 7);
  E._volFresh = E.sim.steps + 4;          // (the body takes what the weather and the storm want at once)
  for (let i = 0; i < frames; i++) { put(); await h.show(1); }
  await h.shot('cb');
} finally { P.update = u; list.fill(0); }
const cp = E._cpData;
return { d, R, age, tower: Array.from(cp.slice(40, 44)).map(v => +v.toFixed(1)), band: E.cloudBand.map(v => Math.round(v)), base: Math.round(cp[5]), y0: Math.round(cp[4]) };
