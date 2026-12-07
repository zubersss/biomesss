// The player's robe close up (the owner, 2026-12-07: "give me a flowly robe make it dark blue make sure it sways in
// the wind and cover my characters head make it hard to see the facial features because of the ominous robe and give
// me better animations when it comes to landing and flight"). The player held still in a pose (its own update
// stopped, so the pose stays), the camera close, a picture of each:
//   front (the face in the hood), side in a wind, a run seen from behind, a landing's crouch, flight at 30 m/s seen
//   from the side, banked in a turn, and fast flight.
// node tools/phys.cjs tools/tests/robe-look.js --url "?place=prairie&nogov&nofolk" --out shots/rl.png --w 1204 --h 540
//   ?only=front,side   which pictures
const prm = new URLSearchParams(location.search);
const only = prm.get('only') ? prm.get('only').split(',') : null;
const P = g.player, E = g.engine, out = {};
g.pause(true); await h.run(4);
const x0 = P.x, z0 = P.z;
const upd = P.update; P.update = function () { this.altitude = this.flying ? 30 : 0; };    // (held in its pose)
const robeStep = E.robe.step; let crouch = null, bank = null;
E.robe.step = function (dt, pl, fu) { robeStep.call(this, dt, pl, fu); if (crouch !== null) fu[16] = crouch; if (bank !== null) fu[18] = bank; return fu; };
const pose = async (name, camYaw, faceYaw, pitch, dist, set) => {
  if (only && !only.includes(name)) return;
  h.look(x0, z0, camYaw, pitch, dist);
  P.yaw = faceYaw; P.flying = false; P.fast = false; P.flyBlend = 0; P.speed = 0; P.airSpeed = 0; P.vx = P.vy = P.vz = 0; P.windX = P.windZ = 0; P.stride = 0; P.onGround = true; P.landed = 0;
  crouch = null; bank = null; E.robe.x = E.robe.z = E.robe.y = E.robe.vx = E.robe.vz = E.robe.vy = 0;
  set && set();
  await h.show(30);
  out[name] = { fu: Array.from(E.figUBO.data.slice(12, 20)).map(v => +v.toFixed(2)) };
  await h.shot(name);
};
const PI = Math.PI;
await pose('front', 0, PI, 0.08, 3.2);
await pose('side', 0, PI / 2, 0.08, 3.4, () => { P.windX = 9; });
await pose('run', 0, 0, 0.12, 3.6, () => { P.vz = -7; P.speed = 7; P.stride = 0.4; });
await pose('land', 0.6, PI + 0.6, 0.1, 3.4, () => { crouch = 1; });
await pose('fly', 0, PI / 2, 0.05, 4.5, () => { P.flying = true; P.flyBlend = 1; P.onGround = false; P.y += 3; P.vx = 30; P.airSpeed = 30; P.speed = 30; });
await pose('bank', 0, PI, 0.15, 4.5, () => { P.flying = true; P.flyBlend = 1; P.onGround = false; P.y += 3; P.vz = 30; P.airSpeed = 30; P.speed = 30; bank = 0.6; });
await pose('fast', 0, PI / 2, 0.05, 5, () => { P.flying = true; P.fast = true; P.flyBlend = 1; P.onGround = false; P.y += 3; P.vx = 150; P.airSpeed = 150; P.speed = 150; E.robe.fast = 1; });
P.update = upd; E.robe.step = robeStep;
out.errors = g.gpu.errors;
return out;
