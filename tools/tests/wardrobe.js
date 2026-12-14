// Fixed wardrobe and animation poses in the game's figure pass, including the normal play distance.
// node tools/phys.cjs tools/tests/wardrobe.js --url "?place=lab&look=prairie&nogov&nofolk&nostream&unroll=0" --w 1080 --h 720 --out shots/wardrobe.png
// Repeat with &hero=0 for the previous mesh and shaders, &only=front,back to limit the frames.
g.pause(true);
const { engine: E, gpu, player: P, camera: C, world: W, map } = g, { sim, timer } = E;
const dev = gpu.device, params = new URLSearchParams(location.search);
if (params.get('hero') !== '0' && !E.traveller) throw Error('Traveller did not load');
const style = document.createElement('style');
style.textContent = 'body > :not(#view){visibility:hidden!important}';
document.head.appendChild(style);
await dev.queue.onSubmittedWorkDone();
const rows = {}, times = {};
E.setResolution(0);
const [x,z] = map.meta.start, y = map.solidAt(x,z);
h.clearBrushes(); h.look(x,z,0,0.15,6.2);
W.time = 0; W.dt = g.scene.dt = g.scene.playerDt = 1/30;
sim.setSchedule(2); sim.reset();
const captured = new Set();
if (timer) {
  timer.maxMs = 60000;
  timer.onResult = (n, ms, busy, ran) => {
    if (captured.has(n)) return;
    captured.add(n);
    timer.names.forEach((name, i) => {
      if (ran[i] && /picture|post|clouds$/.test(name)) (times[name] ??= []).push(ms[i]);
    });
  };
}
const base = E.robe.step;
let crouch = 0, bank = 0;
E.robe.step = function(dt, p, u) {
  base.call(this, dt, p, u);
  if (crouch) u[16] = crouch;
  if (bank) u[18] = bank;
  return u;
};
const poses = {
  back:   [0, 0, 1.00, 3.25, 0.65, 1.8],
  front:  [Math.PI, 0, 0.98, 3.25, 0.65, 1.5],
  face:   [2.83, 0, 1.55, 1.34, 0.63, 0.7],
  wind:   [1.2, 0, 1.03, 3.6, 0.68, 12],
  run:    [0.53, 0, 0.99, 3.7, 0.67, 2],
  land:   [2.49, 0, 0.89, 3.3, 0.68, -4],
  fly:    [1.57, 0, 4.02, 3.4, 0.72, 0],
  hover:  [2.71, 0, 4.00, 3.73, 0.70, 2],
  bank:   [0.23, 0, 4.08, 3.45, 0.68, 0],
  fast:   [1.08, 0, 4.02, 3.72, 0.68, 0],
  jump:   [2.85, 0, 1.57, 3.5, 0.68, 1],
  fire:   [2.32, 0, 1.02, 3.50, 0.68, 2],
  carry:  [2.74, 0, 0.98, 3.75, 0.68, 2],
  ice:    [0.8, 0, 1.02, 3.50, 0.68, 2],
  storm:  [0.36, 0, 1.15, 3.72, 0.72, 3],
  far:    [2.7, 0, 1.05, 16.8, 1.0, 1.5],
  mid:    [2.7, 0, 1.05, 6.2, 0.77, 1.5],
  play:   [0, 0, 1.72, 6.2, C.fov, 4],
};
for (const pose of (params.get('only') || Object.keys(poses).join(',')).split(',')) {
  const [yaw, camYaw, height, distance, fov, wind] = poses[pose];
  const fly = ['fly','hover','bank','fast'].includes(pose), jump = pose==='jump';
  const speed = pose==='fast'?65:fly && pose!=='hover'?30:pose==='run'?7:0;
  Object.assign(P, { x, z, y:y+(fly?3:jump?.68:0), yaw, vx:speed*Math.sin(yaw), vy:0, vz:-speed*Math.cos(yaw),
    stride:speed?0.50:0, speed, windX:wind, windZ:0, onGround:!fly&&!jump, flying:fly, airSpeed:fly?speed:0,
    flyBlend:fly?1:0, altitude:fly?3:0, landed:0, fast:pose==='fast' });
  W.castKind=pose==='fire'?1:pose==='storm'?5:pose==='ice'?4:-1;W.castTap=-1;W.castCharge=W.castKind>=0?.85:0;
  if(W.sword)W.sword.pose[0]=pose==='carry'?1:0;
  crouch = pose === 'land' ? 0.95 : 0; bank = pose==='bank'?.67:0;
  Object.assign(C, { yaw:camYaw, pitch:pose==='play'?0.22:0.04, fov, dist:distance, _d:distance, _fx:x-(pose==='play'?0:0.55), _fy:y+height-1.72, _fz:z, fly:0, _flying:fly, _level:0 });
  C.update(0,0,0,P,innerWidth/innerHeight,(a,b)=>map.solidAt(a,b));
  const u = E.figUBO.data;
  u[7] = P.flyBlend;
  const T = E.traveller;
  T?.motion.reset();
  for (let k=0;k<60;k++) {
    E.robe.step(1/30,P,u);
    T?.motion.step(1/30,P,u,W,C,T.ubo.data);
  }
  if (T && crouch) { T.motion.landing=.17; T.motion.force=crouch; }
  style.disabled = pose==='play';
  E.shown = 2.0;
  const shown = gpu.framesShown;
  W.time += W.dt;
  E.frame(g.scene);
  await dev.queue.onSubmittedWorkDone();
  for(let i=0; i<180 && gpu.framesShown===shown; i++) await new Promise(r=>setTimeout(r,10));
  if (gpu.framesShown===shown || gpu.errors || gpu.lost) throw Error('frame failed ' + pose);
  await window.__shot(pose);
  rows[pose] = { cloth: +Math.hypot(u[12],u[14]).toFixed(3), bend:+u[16].toFixed(2), triangles:T?T.mesh[T.level].count/3:E.figCount/3 };
  console.log('row ' + pose, JSON.stringify(rows[pose]));
}
E.robe.step = base;
for (const [name, values] of Object.entries(times)) {
  values.sort((a,b)=>a-b); const n = values.length;
  times[name] = { runs:n, medianMs:+((values[(n-1)>>1]+values[n>>1])/2).toFixed(2) };
}
return { rows, times, errors:gpu.errors, triangles:E.figCount / 3, width:E.renderW, height:E.renderH };
