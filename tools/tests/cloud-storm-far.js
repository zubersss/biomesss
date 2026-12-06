// A storm seen from afar (clouds-new): a storm of ?r m (default 300) at full strength put in the storm list
// (world.sky.storms, the storm power's format, notes/storm.md) ?d m ahead of the start (default 3000; it may lie beyond
// the window), drawn ?frames frames (default 40), then a picture looking at it from the ground: its dark mass and its
// rain curtains under it, near or far. ?H: the eye that many metres up (flying), looking level.
// node tools/phys.cjs tools/tests/cloud-storm-far.js --url "?place=prairie&nogov&nofolk&d=6000" --out shots/sf.png --w 1204 --h 540
const prm = new URLSearchParams(location.search), d = +(prm.get('d') || 3000), R = +(prm.get('r') || 300), frames = +(prm.get('frames') || 40);
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0, P = g.powers;
const x = sx + Math.sin(yaw) * d, z = sz - Math.cos(yaw) * d;
const list = g.world.sky.storms;
if (!list) return { error: 'no storm list (world.sky.storms)' };
const put = () => { list.fill(0); list[0] = x; list[1] = z; list[2] = R; list[3] = 1; list[4] = 1; list[6] = 1; list[7] = 100; list[10] = 1; };
const u = P.update; P.update = function (...a) { const r = u.apply(this, a); put(); return r; };
g.pause(true); put();
const H = +(prm.get('H') || 0);
try { await h.stand(sx, sz, yaw, -0.06, 7);
  if (H > 0) { h.look(sx, sz, yaw, 0.02, 24); g.player.y = g.map.solidAt(sx, sz) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); } for (let i = 0; i < frames; i++) { put(); await h.show(1); } await h.shot('storm'); }
finally { P.update = u; list.fill(0); }
return { d, R, rainShafts: Array.from(g.engine.cloudUBO.data.slice(68, 72)).map(v => +v.toFixed(1)), band: g.engine.cloudBand.map(v => Math.round(v)) };
