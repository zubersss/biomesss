// Pictures of the powers' marks on the clouds (CLOUD_EDIT in wgsl/clouds.js): the same views before and after a mark,
// from the ground looking up at it and flying at 300 m looking across and down (the clouds' shadow on the land
// follows the marks). ?mark=burn (heat held at full: a hole), gather (a lift held: cloud heaped up), slam
// (cleared, as by a crush). The power's brush is held far off the map (the simulation does not see it) and
// its stamp is moved to ?ahead=m ahead of the player (default 1300), painted ?fast times faster than in play (default
// 6) for ?paint frames (default 20), so the test stays short. ?cloudy=0..1 sets the sky (default 1 for burn, 0.2 for
// gather).
// node tools/phys.cjs tools/tests/cloud-marks-view.js --url "?place=prairie&nogov&nofolk&mark=burn" --out shots/cm.png --w 1204 --h 540
// (?turn=radians: turns the view and the mark's place from the start's own way)
const prm = new URLSearchParams(location.search);
const E = g.engine, out = {}, fast = +(prm.get('fast') || 6), D = +(prm.get('ahead') || 1300), mark = prm.get('mark') || 'burn';
const views = (prm.get('views') || 'up,across,down').split(',');
const [sx, sz] = g.map.meta.start, yaw = +(prm.get('yaw') || g.map.meta.startYaw || 0) + +(prm.get('turn') || 0);
const tx = sx + Math.sin(yaw) * D, tz = sz - Math.cos(yaw) * D;
g.world.sky = g.world.sky || {};
g.world.sky.cloudiness = prm.has('cloudy') ? +prm.get('cloudy') : (mark === 'gather' ? 0.2 : 1);
const orig = E._editStamp;
E._editStamp = (x, z, R, b, ga, he) => orig(x < -4000 ? tx : x, x < -4000 ? tz : z, R, b * fast, ga * fast, he * fast);
const cam = async v => {
  for (let i = 0; i < 2; i++) {
    if (v === 'up') await h.stand(sx, sz, yaw, -0.5, 9);
    else {
      h.look(sx, sz, yaw, v === 'down' ? 0.8 : -0.02, 24);
      g.player.y = g.map.solidAt(sx, sz) + 300; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
      g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
      await h.run(2);
    }
    await h.show(2);
  }
};
g.pause(true); await h.run(6);
for (const v of views) { await cam(v); await h.show(10); await h.shot(v + '-before'); }
h.clearBrushes();
const far = { x: -9000, z: -9000 };
if (mark === 'burn') h.brush(0, { ...far, r: 40, kind: 2, s: 3500, mode: 1, last: 1 });
else if (mark === 'gather') h.brush(0, { ...far, r: 50, kind: 4, s: 3, mode: 3, last: -1 });
else if (mark === 'slam') h.brush(0, { ...far, r: 40, kind: 4, s: 6, mode: 1 });
await h.show(+(prm.get('paint') || 20));
h.clearBrushes();
const ed = E.cloudEdit;
out.edit = { live: ed.live, boundB: +ed.bx.toFixed(3), boundG: +ed.by.toFixed(3), box: Array.from(ed.box, v => Math.round(v)), rx: Array.from(ed.rx), ry: Array.from(ed.ry) };
for (const v of views) { await cam(v); await h.show(10); await h.shot(v + '-after'); }
E._editStamp = orig;
return out;
