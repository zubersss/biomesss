// The traveller's hands, close up in the game's own picture: every hand shape (game/hands.js) from the front and the
// side as the hand hangs, and from the palm with the hand held up; then the sword hand closed on the hilt.
// node tools/phys.cjs tools/tests/hands.js --url "?place=lab&look=prairie&nogov&nofolk&nostream&unroll=0" --w 640 --h 640 --out shots/hands.png
// &shapes=fist,grip to limit the shapes, &views=palm to limit the views, &sword=0 to leave out the sword, &hands=0 the old hands.
g.pause(true);
const { engine: E, gpu, player: P, camera: C, world: W, map } = g;
const dev = gpu.device, params = new URLSearchParams(location.search), T = E.traveller;
if (!T) throw Error('Traveller did not load');
const style = document.createElement('style');
style.textContent = 'body > :not(#view){visibility:hidden!important}';
document.head.appendChild(style);
E.setResolution(0);
const [x, z] = map.meta.start, y = map.solidAt(x, z);
h.clearBrushes(); h.look(x, z, 0, 0.15, 6.2);
W.time = 0; W.dt = g.scene.dt = g.scene.playerDt = 1 / 30;
const M = T.motion, H = M.hands, cast = M.cast;
const names = ['relaxed', 'fist', 'grip', 'flat', 'cup', 'claw', 'point', 'two', 'spread', 'blade', 'hook'];
let force = -1, present = false;
const set = H.set.bind(H), mix = H.mix.bind(H), step = cast.step.bind(cast);
// the module's shape table, read through a wish of each shape
const shapes = names.map((_, k) => { set(0, k); return H.want[0].slice(); });
H.set = function (s, a, b, t, sc) { if (force >= 0) this.want[s].set(shapes[force]); else set(s, a, b, t, sc); };
H.mix = function (...a) { if (force < 0) mix(...a); };
cast.step = function (...a) {
  step(...a);
  if (!present) return;
  // the right hand held up in front, palm to the eye in front of the traveller
  const A = this.arm[1]; A.w = 1; A.glow = 0; A.p.set([.24, 1.34, -.36]); A.v.fill(0); A.along.set([0, 1, -.15]); A.palm.set([0, 0, -1]);
};
const views = {
  front: { yaw: Math.PI, pitch: .1, dist: .55, present: false },
  side: { yaw: -Math.PI / 2, pitch: .1, dist: .55, present: false },
  palm: { yaw: Math.PI, pitch: .05, dist: .6, present: true },
};
const rows = {};
async function shot(name, view, setup) {
  Object.assign(P, { x, z, y, yaw: 0, vx: 0, vy: 0, vz: 0, stride: 0, speed: 0, windX: 0, windZ: 0, onGround: true, flying: false, airSpeed: 0, flyBlend: 0, altitude: 0, landed: 0 });
  W.castKind = W.castTap = W.castLetGo = -1; W.castCharge = 0;
  setup?.();
  present = view.present;
  M.reset();
  const u = E.figUBO.data;
  for (let k = 0; k < 40; k++) { if (W.sword) u.set(W.sword.pose, 8); E.robe.step(1 / 30, P, u); g.scene.playerDt = 1 / 30; T.step(E, g.scene, u); }
  const c = M.palms, at = [x + c[3], y + c[4], z + c[5]];
  Object.assign(C, { yaw: view.yaw, pitch: view.pitch, fov: .5, dist: view.dist, _d: view.dist, _fx: at[0] - Math.cos(view.yaw) * .55, _fy: at[1] - 1.72, _fz: at[2] - Math.sin(view.yaw) * .55, fly: 0, _flying: false, _level: 0 });
  C.update(0, 0, 0, P, innerWidth / innerHeight, (a, b) => map.solidAt(a, b));
  E.shown = 2.0;
  const shown = gpu.framesShown;
  W.time += W.dt;
  E.frame(g.scene);
  await dev.queue.onSubmittedWorkDone();
  for (let i = 0; i < 180 && gpu.framesShown === shown; i++) await new Promise(r => setTimeout(r, 10));
  if (gpu.framesShown === shown || gpu.errors || gpu.lost) throw Error('frame failed ' + name);
  await window.__shot(name);
  rows[name] = { palm: [...c.slice(3, 6)].map(v => +v.toFixed(3)), level: T.level };
}
await shot('warm', views.front);     // (the first frame after the rig takes the camera is not yet its own)
const only = (params.get('views') || 'front,side,palm').split(',');
if (H.on) for (const s of (params.get('shapes') || names.join(',')).split(',')) {
  force = names.indexOf(s);
  for (const v of only) await shot(s + '-' + v, views[v]);
}
force = -1;
if (params.get('sword') !== '0' && W.sword) {
  // the sword hand: carried, and part way through two swings
  for (const [label, kind, phase] of [['carry', 0, 0], ['swing', 1, .45]]) {
    for (const v of ['front', 'side', 'top']) {
      const view = v === 'top' ? { yaw: Math.PI * .75, pitch: .75, dist: .6 } : views[v];
      await shot('sword-' + label + '-' + v, view, () => {
        const sw = W.sword.pose; sw[0] = 1; sw[1] = phase; sw[2] = kind; sw[3] = 1;
        W.sword.hold = true;
      });
    }
  }
  W.sword.pose[0] = 0;
}
cast.step = step; H.set = set; H.mix = mix;
return { rows, errors: gpu.errors, joints: M.count };
