// Film strips of the traveller casting each power and ability (game/gestures.js) in the game's own picture: frames
// through the charge, the release and the settle, and one at the normal play distance.
// node tools/phys.cjs tools/tests/gestures.js --url "?place=lab&look=prairie&nogov&nofolk&nostream&unroll=0" --w 480 --h 480 --out shots/gest.png
// &only=wind,fire.ball to limit the casts, &play=0 to leave out the play-distance frames, &gest=0 for the old gestures,
// &near=0 for the play-distance frames alone, &playAt=release&playDist=4.5 for them 0.15 s after letting go at 4.5 m
// (&playAt=both: held and let go). &aims=all casts each at the aim ahead, left, right and behind (or a list of those).
// What the hands hold is drawn as the game draws it (game/held.js): a fireball kept in the claw through the real
// Powers (Fireball), the ball of water between the palms (gravity.ball), the orb's light (storm.orb, by the traveller).
// Every frame stepped is checked for a joint turning more than 25 degrees in it (at 30 fps; a digit reckoned from its
// hand): `jumps` in the result lists each cast and aim that did, with the joint and the time. The landing is also shot
// from its left side and from the front (the braced hand is the left), and its row logs the lowest the left hand goes.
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
  ['fire', 1, '', 'Heat', { up: 1.1 }], ['fire.ball', 1, 'fireball', 'Fireball', { up: 1.1, fireball: true }], ['fire.out', 1, 'out', 'Fire out', { up: 1.1 }],
  ['water', 2, '', 'Pour', { up: 1.1 }], ['gravity', 3, '', 'Gather', { up: 1.1 }], ['gravity.throw', 3, 'throw', 'Throw', { sent: .7, up: 1.4 }],
  ['gravity.hole', 3, 'hole', 'Black hole', { up: 1.1 }], ['gravity.ball', 3, '', 'Gather', { up: 1.1, ball: true }], ['gravity.heavy', 3, 'fields', 'Field: heavy', { up: 1.1 }],
  ['gravity.light', 3, 'fields', 'Field: light', { up: 1.1 }], ['ice', 4, '', 'Ice', { up: 1.1 }], ['storm', 5, '', 'Storm', { strike: .7, up: 1.3 }],
  ['storm.orb', 5, 'orb', 'Ball lightning', { up: 1.1 }], ['mist', 6, '', 'Mist', { up: 1.1 }], ['bloom', 7, '', 'Bloom', { up: 1.1 }],
  ['bloom.grow', 7, 'grow', 'Overgrowth', { sent: .7, up: 1.4 }], ['bloom.revive', 7, 'revive', 'Revive', { up: 1.1 }],
  ['bloom.giant', 7, 'giant', 'Giant trees', { up: 1.1 }], ['time', 8, '', 'Slow time', { up: 1.1 }], ['time.stop', 8, '', 'Stop time', { up: .1, tap: true }],
  ['space', 9, '', 'Bend', { up: 1.1 }], ['water.surge', 2, '', 'Surge', { up: 1.1 }],
  // no power: a hard landing, one hand put down to the ground
  ['land', -1, '', '', { up: 0, land: .5, shots: [.45, .55, .62, .7, .8, 1.0, 1.3, 1.6] }],
];
const only = params.get('only') ? params.get('only').split(',') : null;
const M = T.motion, u = E.figUBO.data, rows = {}, jumps = [];
const AIMS = { ahead: [2.5, -10], left: [-10, -1], right: [10, -1], behind: [1, 10] };
const aimList = !params.get('aims') ? ['ahead'] : params.get('aims') === 'all' ? Object.keys(AIMS) : params.get('aims').split(',');
// (a joint's turn in the world, a digit's from its hand)
const handOf = b => { while (b >= 0 && b !== 15 && b !== 23) b = M.parent[b]; return b; };
const turnOf = (g, b) => {
  if (b < 24) return [g[4 * b], g[4 * b + 1], g[4 * b + 2], g[4 * b + 3]];
  const h = 4 * handOf(b), x = -g[h], y = -g[h + 1], z = -g[h + 2], w = g[h + 3], X = g[4 * b], Y = g[4 * b + 1], Z = g[4 * b + 2], W = g[4 * b + 3];
  return [w * X + x * W + y * Z - z * Y, w * Y + y * W + z * X - x * Z, w * Z + z * W + x * Y - y * X, w * W - x * X - y * Y - z * Z];
};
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
let cpu = 0, steps = 0, rigBall = null;
const HELD_WATER_R = .13, HELD_WATER_SHRINK = .15;   // (game/held.js HELD.water.r, .shrink)
const rigHb = { x: 0, y: 0, z: 0, r: 0, wob: .3, form: 1, vx: 0, vz: 0, ice: 0, on: false, shrink: 0, grow: 0 };
await picture('warm', near);     // (the first frame after the rig takes the camera is not yet its own)
for (const aimName of aimList) for (const [cast, kind, ability, form, ev] of CASTS) {
  if (only && !only.includes(cast)) continue;
  const name = aimName === 'ahead' ? cast : cast + '@' + aimName;
  const aim = new Float64Array([x + AIMS[aimName][0], y, z + AIMS[aimName][1]]);
  let last = null, worst = 0, worstAt = '', lowHand = 9;
  Object.assign(P, { x, z, y, yaw: 0, vx: 0, vy: 0, vz: 0, stride: 0, speed: 0, windX: 0, windZ: 0, onGround: true, flying: false, airSpeed: 0, flyBlend: 0, altitude: 0, landed: 0 });
  M.reset(); rigHb.on = false;
  const shots = ev.shots ?? (ev.tap ? [.05, .12, .2, .3, .45, .7] : [.1, .4, .9, ev.up + .05, ev.up + .15, ev.up + .3, ev.up + .7, ev.up + 1.3]);
  // (&playAt=release: the play-distance frame 0.15 s after letting go, as tools/tests/silhouettes.mjs measures)
  const peaks = ev.land !== undefined ? [ev.land + .15] : ev.tap ? [.2] : params.get('playAt') === 'release' ? [ev.up + .15]
    : params.get('playAt') === 'both' ? [ev.up - .1, ev.up + .15] : [ev.up - .1];
  let t = 0, next = 0; const pending = [];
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
    // (H10: the body's lean in the air at the hero (?heroWind), stepped as main.js does)
    if (W.bodyAir && W.heroAir) { const BA = W.bodyAir; BA.on = true; BA._rigAir ??= { wx: 0, wz: 0 }; BA._rigAir.wx = W.heroAir.wx; BA._rigAir.wz = W.heroAir.wz; BA.step(W.dt || 1 / 30, P, BA._rigAir, 0, 0); }
    const t0 = performance.now(); T.step(E, g.scene, u); cpu += performance.now() - t0; steps++;
    // (the held things, as main.js and Powers draw them)
    W.castBall = held && !!ev.ball;
    // (as main.js: grown in over 0.3 s, no bigger than the palms' gap leaves room for, and let go, shrunk away over
    // HELD.water.shrink s: review 8, 9)
    { const H = W.heroHands, hb = rigHb;
      if (W.castBall && H) { if (!hb.on) hb.grow = 0; hb.shrink = 0; hb.on = true; hb.grow += 1 / 30; }
      else if (hb.on) { hb.shrink += 1 / 30; if (hb.shrink >= HELD_WATER_SHRINK || !H) hb.on = false; }
      if (hb.on && H) { hb.x = (H[0] + H[3]) * .5; hb.y = (H[1] + H[4]) * .5; hb.z = (H[2] + H[5]) * .5;
        hb.r = HELD_WATER_R * (1 - hb.shrink / HELD_WATER_SHRINK) * Math.min(1, Math.max(0, ((W.heroBothW ?? 1) - .05) / .5));
        const k = Math.min(1, hb.grow / .3); hb.r *= k * k * (3 - 2 * k);
        const gx = H[3] - H[0], gy = H[4] - H[1], gz = H[5] - H[2]; hb.r = Math.min(hb.r, Math.max(0, Math.sqrt(gx * gx + gy * gy + gz * gz) * .5 - .04)); }
      W.handBall = hb.on && H ? hb : null; }
    if (ev.fireball && g.powers) {
      const Pw = g.powers, c = M.cast;
      if (held && c.kind >= 0 && W.heroHands) {
        if (!rigBall) { Pw.reset(); rigBall = Pw._newBall(P, 20); }
        Pw.castHand = W.heroCastHand; Pw.castPalm = W.heroCastPalm; Pw.castW = W.heroCastW;
        Pw._inHand(rigBall, P, 0, -1); Pw._balls(0);
        const L = c.lead, H = W.heroHands; Pw.holdOnHand(H[3 * L], H[3 * L + 1], H[3 * L + 2], W.heroPalmN.subarray(3 * L, 3 * L + 3));
        const q = rigBall.p, a = q.args; Pw._set(q.slot, a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[10], a[11], a[8], a[9]);
      } else if (rigBall) { Pw.reset(); rigBall = null; }
    }
    { const gl = M.global, n = M.count || 0;
      if (last) for (let b = 0; b < n; b++) {
        const A = turnOf(gl, b), B = turnOf(last, b), d = Math.min(1, Math.abs(A[0] * B[0] + A[1] * B[1] + A[2] * B[2] + A[3] * B[3]));
        const a = 2 * Math.acos(d) * 180 / Math.PI;
        if (a > worst) { worst = a; worstAt = 'joint ' + b + ' at ' + t.toFixed(2) + ' s'; }
      }
      last = gl.slice(0, 4 * n); lowHand = Math.min(lowHand, M.joints[15 * 3 + 1]); }
    if (next < shots.length && t >= shots[next] - 1e-6) {
      if (params.get('near') !== '0') await picture(name + '-' + String(next).padStart(2, '0'), near);
      if (cast === 'land' && params.get('near') !== '0') {
        await picture(name + '-left-' + String(next).padStart(2, '0'), { ...near, yaw: -Math.PI / 2, at: .5, dist: 2.6 });
        await picture(name + '-front-' + String(next).padStart(2, '0'), { ...near, yaw: Math.PI, at: .5, dist: 2.6 });
      }
      next++;
    }
    if (params.get('play') !== '0') peaks.forEach((pk, i) => { if (Math.abs(t - pk) < 1 / 60) pending.push(name + '-play' + (i ? '-' + i : '')); });
    while (pending.length) await picture(pending.shift(), play);
  }
  rows[name] = { frames: shots.length, jump: +worst.toFixed(1), at: worstAt };
  if (cast === 'land') rows[name].lowestLeftHand = +lowHand.toFixed(3);
  if (worst > 25) jumps.push(name + ': ' + worst.toFixed(1) + ' degrees, ' + worstAt);
}
W.castKind = W.castLetGo = -1; W.castAim = null;
return { rows, jumps, errors: gpu.errors, travellerStepMs: +(cpu / steps).toFixed(4), steps };
