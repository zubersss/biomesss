// The world from high above the window's middle (after a move east if ?move): seams at the window's edges show.
// node tools/phys.cjs tools/tests/world-above.js --url "?place=proto&nogov&move" --out shots/above.png --w 1204 --h 540
const prm = new URLSearchParams(location.search);
const st = g.stream; g.pause(true); await h.run(4);
if (prm.has('move') && st) { const m0 = st.moves; g.player.x += 450; const t0 = performance.now(); while (st.moves === m0 && performance.now() - t0 < 120000) { g.follow(); await new Promise(r => setTimeout(r, 50)); } }
const H = +(prm.get('H') || 2600), pitch = +(prm.get('pitch') || 1.2);
const x = +(prm.get('x') || 1536), z = +(prm.get('z') || 1536);
h.look(x, z, +(prm.get('yaw') || 1.57), pitch, 30);
g.player.y = g.map.solidAt(x, z) + H; g.player.flying = true; g.player.onGround = false; g.camera._fx = undefined;
g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
await h.run(2); await h.shot('');
return st ? [st.x0, st.z0, st.moves] : 'one map';
