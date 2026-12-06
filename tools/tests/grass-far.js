// The grass out to 200 m: pictures from the ground and from the air at each level of the plants knob, with what the
// grass costs (tiles, clumps drawn, triangles, draw calls) beside each.
// node tools/phys.cjs tools/tests/grass-far.js --url "?place=prairie&nogov" --out shots/gf.png --w 1204 --h 540
// &at=x,z (window metres)  &yaw=-1.2  &reaches=1,0.72,0.5,0.36 (the knob's levels)  &heights=0,12,40 (0: on foot)
// &nofar=1 the far grass off (the picture as it was)  &pitch=0.1  &wind=12 (a steady wind, m/s)
const prm = new URLSearchParams(location.search);
const at = (prm.get('at') || '1250,1560').split(',').map(Number);
const yaw = +(prm.get('yaw') || -1.2), pitch0 = prm.has('pitch') ? +prm.get('pitch') : null;
const reaches = (prm.get('reaches') || '1,0.36').split(',').map(Number);
const heights = (prm.get('heights') || '0,12,40').split(',').map(Number);
const E = g.engine, out = {};
g.pause(true); await h.run(30);
if (prm.has('nofar')) E.flowers.farOff = true;
if (prm.has('wind')) { g.world.wind = [+prm.get('wind'), 0]; g.world.windBase = [+prm.get('wind'), 0]; await h.run(60); }
for (const rc of reaches) {
  E.plantReach = rc;
  for (const H of heights) {
    const pitch = pitch0 ?? (H === 0 ? 0.10 : H < 20 ? 0.22 : 0.4);
    if (H === 0) await h.stand(at[0], at[1], yaw, pitch, 6.2);
    else {
      h.look(at[0], at[1], yaw, pitch, 12);
      g.player.y = g.map.solidAt(at[0], at[1]) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
      g.camera._fx = undefined;
      g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
    }
    await h.run(3);
    const name = `r${rc}-h${H}`;
    await h.shot(name);
    const f = E.flowers;
    out[name] = { tris: E.counts.tris, draws: E.counts.draws, floraTris: f.tris, floraDraws: f.draws, grassTiles: f.count3, far: f.farStats ? f.farStats() : null };
  }
}
return out;
