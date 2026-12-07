// Pictures of time run far ahead and far back (game/powers.js RUSH, ERA; the owner on build 933: "it shows what it
// would look like in the future and same for the past and actually show that even after the time ability is gone
// ... the future should be more doom and bombs less tech"): fast forward held on over an area ahead (bombs falling
// in it), the same area after it is let go, and an area rewound far back beside it.
// node tools/phys.cjs tools/tests/time-views.js --url "?place=prairie&nogov&nofolk" --out shots/time.png --w 1204 --h 540
// (?r: the area's radius, m, default 40; ?d: how far ahead, m, default 70; ?up: the eye over the ground, m, default 30)
const P = g.powers, out = {}, prm = new URLSearchParams(location.search);
const R = +(prm.get('r') || 40), D = +(prm.get('d') || 70), UP = +(prm.get('up') ?? 30);
const [sx, sz] = g.map.meta.start, yaw = g.map.meta.startYaw || 0;
const ahead = (d, side = 0) => [sx + Math.sin(yaw) * d + Math.cos(yaw) * side, sz - Math.cos(yaw) * d + Math.sin(yaw) * side];
const area = 0.95 * Math.log(R / 4) / Math.log(1500 / 4);      // (the slider's place for R m: WHOLE is 0.95)
const TIME = 8;
const look = async pitch => { await h.stand(sx, sz, yaw, pitch, 9); g.player.flying = true; g.player.y += UP; await h.run(2); };
// cast time at (x, z) slid `dir` for `ms`, the simulation and the drawing going on (one step a frame); `shot` taken at `at` ms
const cast = async (x, z, dir, ms, at = -1, shot = '') => {
  const input = { sel: TIME, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir[0], dy: dir[1], hasDir: true, mag: 1, peak: 1 } };
  const aim = { x, y: g.map.solidAt(x, z), z };
  for (let t = 0; t <= ms; t += 33.3) {
    input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; await h.run(1);
    if (at >= 0 && Math.abs(t - at) < 17) {
      out[shot] = { form: P.form, era: +(P.eraF[3] % 1).toFixed(2) };
      // (h.shot lets the game run two frames on its own, with nothing held, which would drop the area being held from
      // what is drawn: it is kept as it is for the picture, and taken back after)
      const live = P.eraF[3] > 0 ? { x: P.eraF[0], z: P.eraF[1], r: P.eraF[2], what: Math.floor(P.eraF[3]), level: P.eraF[3] % 1 } : null;
      if (live) P.eras.push(live);
      await h.shot(shot);
      if (live) P.eras.splice(P.eras.indexOf(live), 1);
    }
  }
  input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
};
const idle = async n => { const inp = { sel: TIME, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } }; for (let i = 0; i < n; i++) { P.update(1 / 30, inp, g.player, { x: 0, y: 0, z: 0 }, g.camera.yaw, g.map.size); await h.run(1); } };
g.pause(true);
await look(0.22); await h.run(20);
await h.shot('before');
const [fx, fz] = ahead(D, -R * 1.1), [bx, bz] = ahead(D, R * 1.1);
await cast(fx, fz, [0, 1], 9000, 5000, 'ahead-held');
await idle(60); await h.shot('ahead-kept');
await cast(bx, bz, [0, -1], 9000, -1);
await idle(30); out.eras = P.eras.map(e => ({ what: e.what, level: +e.level.toFixed(2), r: Math.round(e.r) })); await h.shot('both-kept');
P.reset();
return out;
