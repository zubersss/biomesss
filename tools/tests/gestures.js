// Film strips of the traveller casting each power and ability (game/gestures.js) in the game's own picture: frames
// through the charge, the release and the settle, and one at the normal play distance.
// node tools/phys.cjs tools/tests/gestures.js --url "?place=lab&look=prairie&nogov&nofolk&nostream&unroll=0" --w 480 --h 480 --out shots/gest.png
// &only=wind,fire.ball to limit the casts, &play=0 to leave out the play-distance frames, &gest=0 for the old gestures,
// &near=0 for the play-distance frames alone, &playAt=release&playDist=4.5 for them 0.15 s after letting go at 4.5 m.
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
// [name, power, ability, form, events]. Times in s from the press; `up` lets go; `sent` what left the hand; `strike` a bolt.
const CASTS = [
  ['wind', 0, '', 'Whirl', { up: 1.1 }], ['wind.tornado', 0, 'tornado', 'Tornado', { sent: .8, up: 1.6 }],
  ['fire', 1, '', 'Heat', { up: 1.1 }], ['fire.ball', 1, 'fireball', 'Fireball', { up: 1.1 }], ['fire.out', 1, 'out', 'Fire out', { up: 1.1 }],
  ['water', 2, '', 'Pour', { up: 1.1 }], ['gravity', 3, '', 'Gather', { up: 1.1 }], ['gravity.throw', 3, 'throw', 'Throw', { sent: .7, up: 1.4 }],
  ['gravity.hole', 3, 'hole', 'Black hole', { up: 1.1 }], ['gravity.heavy', 3, 'fields', 'Field: heavy', { up: 1.1 }],
  ['gravity.light', 3, 'fields', 'Field: light', { up: 1.1 }], ['ice', 4, '', 'Ice', { up: 1.1 }], ['storm', 5, '', 'Storm', { strike: .7, up: 1.3 }],
  ['storm.orb', 5, 'orb', 'Ball lightning', { up: 1.1 }], ['mist', 6, '', 'Mist', { up: 1.1 }], ['bloom', 7, '', 'Bloom', { up: 1.1 }],
  ['bloom.grow', 7, 'grow', 'Overgrowth', { sent: .7, up: 1.4 }], ['bloom.revive', 7, 'revive', 'Revive', { up: 1.1 }],
  ['bloom.giant', 7, 'giant', 'Giant trees', { up: 1.1 }], ['time', 8, '', 'Slow time', { up: 1.1 }], ['time.stop', 8, '', 'Stop time', { up: .1, tap: true }],
  ['space', 9, '', 'Bend', { up: 1.1 }],
  // no power: a hard landing, one hand put down to the ground
  ['land', -1, '', '', { up: 0, land: .5, shots: [.45, .55, .62, .7, .8, 1.0, 1.3, 1.6] }],
];
const only = params.get('only') ? params.get('only').split(',') : null;
const M = T.motion, u = E.figUBO.data, rows = {}, aim = new Float64Array([x + 2.5, y, z - 10]);
async function picture(name, view) {
  Object.assign(C, { yaw: view.yaw, pitch: view.pitch, fov: view.fov ?? .7, dist: view.dist, _d: view.dist,
    _fx: x - Math.cos(view.yaw) * .55 + (view.dx || 0), _fy: y + view.at - 1.72, _fz: z - Math.sin(view.yaw) * .55, fly: 0, _flying: false, _level: 0 });
  C.update(0, 0, 0, P, innerWidth / innerHeight, (a, b) => map.solidAt(a, b));
  E.shown = 2.0;
  const shown = gpu.framesShown;
  // the frame must not step the traveller again: it is stepped below at the rig's own times
  const step = T.step; T.step = function () {};
  W.time += W.dt;
  try { E.frame(g.scene); } finally { T.step = step; }
  await dev.queue.onSubmittedWorkDone();
  for (let i = 0; i < 180 && gpu.framesShown === shown; i++) await new Promise(r => setTimeout(r, 10));
  if (gpu.framesShown === shown || gpu.errors || gpu.lost) throw Error('frame failed ' + name);
  await window.__shot(name);
}
const near = { yaw: params.has('yaw') ? +params.get('yaw') : Math.PI * .78, pitch: .08, dist: +(params.get('dist') || 3.0), at: +(params.get('at') || 1.05) };
const play = { yaw: 0, pitch: .22, dist: +(params.get('playDist') || 6.2), at: 1.72, fov: C.fov, play: true };
let cpu = 0, steps = 0;
await picture('warm', near);     // (the first frame after the rig takes the camera is not yet its own)
for (const [name, kind, ability, form, ev] of CASTS) {
  if (only && !only.includes(name)) continue;
  Object.assign(P, { x, z, y, yaw: 0, vx: 0, vy: 0, vz: 0, stride: 0, speed: 0, windX: 0, windZ: 0, onGround: true, flying: false, airSpeed: 0, flyBlend: 0, altitude: 0, landed: 0 });
  M.reset();
  const shots = ev.shots ?? (ev.tap ? [.05, .12, .2, .3, .45, .7] : [.1, .4, .9, ev.up + .05, ev.up + .15, ev.up + .3, ev.up + .7, ev.up + 1.3]);
  // (&playAt=release: the play-distance frame 0.15 s after letting go, as tools/tests/silhouettes.mjs measures)
  const peak = ev.land !== undefined ? ev.land + .15 : params.get('playAt') === 'release' ? ev.up + .15 : ev.tap ? .2 : ev.up - .1;
  let t = 0, next = 0;
  for (let f = 0; t < shots.at(-1) + 1e-6; f++) {
    t = f / 30;
    const held = t < ev.up && kind >= 0;
    if (ev.land !== undefined) {
      const air = t < ev.land;
      P.onGround = !air; P.vy = air ? -9 : 0; P.landed = Math.abs(t - ev.land) < 1 / 60 ? 9 : 0; P.y = y + (air ? 9 * (ev.land - t) * .5 : 0);
    }
    W.castKind = held ? kind : -1; W.castCharge = held ? Math.min(1, t / 1.0) : 0;
    W.castAbility = held ? ability : ''; W.castForm = held ? form : '';
    W.castSent = held && ev.sent !== undefined && t >= ev.sent; W.castStrike = ev.strike !== undefined && Math.abs(t - ev.strike) < 1 / 60;
    W.castLetGo = kind >= 0 && !held && t - 1 / 30 < ev.up ? kind : -1; W.castLetGoAbility = ability; W.castLetGoTap = !!ev.tap; W.castTap = -1;
    W.castAim = aim; W.castDir = new Float64Array([0, -1, W.castSent ? 1 : 0]);
    E.robe.step(1 / 30, P, u); g.scene.playerDt = 1 / 30;
    const t0 = performance.now(); T.step(E, g.scene, u); cpu += performance.now() - t0; steps++;
    if (next < shots.length && t >= shots[next] - 1e-6) { if (params.get('near') !== '0') await picture(name + '-' + String(next).padStart(2, '0'), near); next++; }
    if (params.get('play') !== '0' && Math.abs(t - peak) < 1 / 60) await picture(name + '-play', play);
  }
  rows[name] = { frames: shots.length };
}
W.castKind = W.castLetGo = -1; W.castAim = null;
return { rows, errors: gpu.errors, travellerStepMs: +(cpu / steps).toFixed(4), steps };
