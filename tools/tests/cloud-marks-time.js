// The life of a hole burnt in the clouds (CLOUD_EDIT in wgsl/clouds.js): heat held for about 3 s over the player
// (its stamp painted 6 times faster for 15 frames: the same burn), then pictures at 0, 1, 3 and 5 minutes, looking
// level-ish down wind from the ground (does the hole drift into the frame?) and from flight 400 m up. Time is run
// forward between pictures: each fast frame stands for 8 s of the marks' fading (a fading tick of 8 s, as the engine
// takes them after a long frame) and of the clouds' drift down wind (the drift's own step, times 8 s / dt). The clouds'
// slow change of shape (F.cam.w) does not run forward. Each picture has a twin with the marks hidden (-plain). ?at=0,1,3,5 sets the minutes; ?pitch the ground view's.
// node tools/phys.cjs tools/tests/cloud-marks-time.js --url "?place=prairie&nogov&nofolk" --out shots/cmt.png --w 1204 --h 540
const prm = new URLSearchParams(location.search);
const E = g.engine, ed = E.cloudEdit, out = { shots: [] };
const at = (prm.get('at') || '0,1,3,5').split(',').map(Number), pitch = +(prm.get('pitch') || -0.18);
const [sx, sz] = g.map.meta.start;
g.pause(true); await h.run(6);
const wb = g.world.windBase || g.world.wind, yaw = Math.atan2(wb[0], -wb[1]);      // (down wind: where the clouds drift)
out.downwindYaw = +yaw.toFixed(2);
// fast forward: the drift's step this frame stretched to 8 s, and a fading tick of 8 s
let ff = false; const sky0 = E._skyPowers;
E._skyPowers = function (world) {
  const dr = this.cloudDrift, x0 = dr[0], z0 = dr[1]; const r = sky0.call(this, world);
  if (ff) { const k = 8 / (world.dt || 1 / 30) - 1; dr[0] += (dr[0] - x0) * k; dr[1] += (dr[1] - z0) * k; if (ed.live) ed.fade = 8; }
  return r;
};
const cam = async v => {
  for (let i = 0; i < 2; i++) {
    if (v === 'ground') await h.stand(sx, sz, yaw, pitch, 9);
    else {
      h.look(sx, sz, yaw, 0.1, 24);
      g.player.y = g.map.solidAt(sx, sz) + 400; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
      g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
      await h.run(2);
    }
    await h.show(2);
  }
};
// (a picture with the marks hidden, the same moment: the plain shaders drawn, nothing painted)
const plain = async name => {
  const ce = E._cloudEdits, live = ed.live; E._cloudEdits = () => { ed.live = false; return false; };
  try { await h.show(8); await h.shot(name); } finally { E._cloudEdits = ce; ed.live = live; }
};
// the heat: its brush held off the map (the simulation does not see it), its stamp moved over the player
const st0 = E._editStamp;
E._editStamp = (x, z, R, b, ga, he) => st0(x < -4000 ? sx : x, x < -4000 ? sz : z, R, b * 6, ga * 6, he * 6);
h.clearBrushes(); h.brush(0, { x: -9000, z: -9000, r: 40, kind: 2, s: 3500, mode: 1, last: 1 });
await h.show(15);
h.clearBrushes(); E._editStamp = st0;
let mins = 0;
for (const m of at) {
  const frames = Math.round((m - mins) * 60 / 8);
  if (frames > 0) { ff = true; await h.show(frames); ff = false; }
  mins = m;
  const dr = E.cloudDrift;
  out.shots.push({ min: m, live: ed.live, boundB: +ed.bx.toFixed(3), drift: [Math.round(dr[0]), Math.round(dr[1])] });
  for (const v of (m === at[0] || m === at[at.length - 1] || prm.has('allfly')) ? ['ground', 'fly'] : ['ground']) { await cam(v); await h.show(8); await h.shot(`${m}min-${v}`); await plain(`${m}min-${v}-plain`); }
}
E._skyPowers = sky0;
return out;
