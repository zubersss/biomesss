// The land beyond the world's rim from high up, clouds off (for the far light there: mirrored as the land is).
// node tools/phys.cjs tools/tests/far-edge.js --url "?place=prairie&nogov" --out shots/edge.png --w 1204 --h 540
// (?height=1400, ?yaw=0, ?pitch=0.12; ?nofar: far light off, for the difference it makes)
const prm = new URLSearchParams(location.search);
const [sx, sz] = g.map.meta.start;
const H = +(prm.get('height') || 1400), yaw = +(prm.get('yaw') || 0), pitch = +(prm.get('pitch') || 0.12);
g.pause(true); await h.run(8);
g.engine.parts.clouds = false;
if (prm.has('nofar')) { g.engine.farLight.off = true; g.engine.farLight.clear(); }
h.look(sx, sz, yaw, pitch, 24);
g.player.y = g.map.solidAt(sx, sz) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
await h.run(2);
await h.shot('');
return { tris: g.engine.counts.tris, worldPos: Array.from(g.engine.worldPos) };
