// The feel pass of build 1049 (NOTES.md, "Smoother powers"), without the game: the camera's rumble, the strokes the
// held fire and water lay down, the things the thumb steers, and what winds and rain do to a fireball in the air.
// Run: node tools/tests/feel.test.mjs
import { Powers, FOLLOW, STEER, SEND_MS, WIND, FIRE, WATER, ICE, BLOOM, LIGHTNING, ORB, QUENCH } from '../../src/game/powers.js';
import { FollowCamera, QUAKE, quakeAt } from '../../src/game/camera.js';

let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;

// ---- the camera's rumble (camera.js QUAKE)
{
  const o = [0, 0]; let most = 0, jump = 0, prev = quakeAt(0, [0, 0]).slice();
  for (let t = 1 / 120; t < 20; t += 1 / 120) { quakeAt(t, o); most = Math.max(most, Math.abs(o[0]), Math.abs(o[1])); jump = Math.max(jump, Math.abs(o[0] - prev[0]), Math.abs(o[1] - prev[1])); prev[0] = o[0]; prev[1] = o[1]; }
  check('the rumble\'s wave stays within 1 either way', most <= 1.0001 && most > 0.6, { most });
  check('... and is smooth: from one frame to the next at 120 a second it moves a small part of its swing (white noise moved all of it)', jump < 0.6, { jump });
  const cam = { shake: 1 };
  const step = dt => FollowCamera.prototype._quakeStep.call(cam, dt);
  for (let i = 0; i < 30; i++) step(1 / 60);
  check('held shaking: the quake stands at the shake asked for', near(cam.quake, 1, 1e-9), cam);
  cam.shake = 0; let peak = 0;
  for (let i = 0; i < 9; i++) step(1 / 60);
  const q9 = cam.quake;
  check('a slam of one frame is felt on after it: after 0.15 s its quake has faded as QUAKE.fade says', near(q9, Math.exp(-QUAKE.fade * 0.15), 1e-6), { q9 });
  for (let i = 0; i < 120; i++) { const r = step(1 / 60); peak = Math.max(peak, Math.abs(r.jy), Math.abs(r.jp)); }
  check('... and is all but gone two seconds later', cam.quake < 0.003, cam);
  cam.shake = 9; const r = step(1 / 60);
  check('a shake beyond 1.5 is felt as 1.5 (the picture never swings more than QUAKE.turn times 1.5^curve rad)', cam.quake === 1.5 && Math.abs(r.jy) <= QUAKE.turn * Math.pow(1.5, QUAKE.curve) + 1e-9, { q: cam.quake, r });
}

// ---- the powers' harness (as powers2.test.mjs)
const brushes = new Float32Array(96), P = new Powers(brushes);
const player = { x: 500, y: 3, z: 500, inWater: 0 }, aim = { x: 500, y: 3, z: 470, hit: true }, yaw = 0;
const input = { sel: 0, area: 0.2, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const SIZE = 3072;
const B = k => ({ x: brushes[k * 12], z: brushes[k * 12 + 1], r: brushes[k * 12 + 2], kind: brushes[k * 12 + 3], dx: brushes[k * 12 + 4], dz: brushes[k * 12 + 5], s: brushes[k * 12 + 6], mode: brushes[k * 12 + 7], x0: brushes[k * 12 + 8], z0: brushes[k * 12 + 9] });
const pulses = () => [1, 2, 3, 4, 5, 6, 7].map(B).filter(b => b.kind && b.s > 0);
const step = () => { P.update(1 / 30, input, player, aim, yaw, SIZE); input.cast.pressed = false; input.cast.released = false; };
const idle = n => { for (let i = 0; i < n; i++) step(); };
function press(sel, area, ms) {
  input.sel = sel; input.area = area; const c = input.cast;
  c.down = true; c.pressed = true; c.heldMs = 0; c.hasDir = false; c.dx = 0; c.dy = 0; c.mag = c.peak = 0;
  for (let t = 0; t <= ms; t += 33.3) { c.heldMs = t; step(); }
}
function keep(ms, dir, mag = 1, each) {
  const c = input.cast, t0 = c.heldMs; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0; c.mag = dir ? mag : 0; c.peak = Math.max(c.peak, c.mag);
  for (let t = 33.3; t <= ms; t += 33.3) { c.heldMs = t0 + t; if (each) each(); step(); }
}
function letGo() { const c = input.cast; c.down = false; c.released = true; step(); c.hasDir = false; }
const fresh = () => { P.reset(); brushes.fill(0); player.x = 500; player.z = 500; aim.x = 500; aim.z = 470; P.aimIs.fire = P.aimIs.water = P.aimIs.heat = 0; idle(20); };

// ---- the held fire and water lay strokes (powers.js FOLLOW, _stroke)
{ fresh(); press(FIRE, 0.1, 2600);
  const still = B(0);
  check('heat held still: a round area as ever (the stroke starts where it is), at the full strength', still.kind === 2 && still.x0 === still.x && still.z0 === still.z && still.s > 0, still);
  aim.x += 3; step(); const swept = B(0);
  const R = swept.r, L = 3, want = still.s * FOLLOW.chord * R / (FOLLOW.chord * R + L);
  check('aim moved 3 m in a frame: the brush runs from where it was to where it is', near(swept.x0, 500, 1e-3) && near(swept.x, 503, 1e-3) && near(swept.z0, 470, 1e-3), swept);
  check('... and each spot of it takes the share the time over it calls for (the same heat in all)', near(swept.s, want, want * 0.01), { s: swept.s, want });
  aim.x += 40; step(); const fast = B(0);
  check('a quick sweep (40 m in a frame): a long stroke, each spot taking less', near(fast.x0, 503, 1e-3) && fast.s < swept.s * 0.5, fast);
  aim.x += 61; step(); const jump = B(0);
  check('a jump longer than FOLLOW.longest (the aim thrown onto a far slope): no stroke, the power is simply there', jump.x0 === jump.x && near(jump.x, 604, 1e-3) && near(jump.s, still.s, still.s * 0.01), jump);
  letGo(); idle(60);
  fresh(); press(WATER, 0.1, 1500); const p0 = B(0);
  aim.z -= 4; step(); const p1 = B(0);
  check('a pour carried 4 m: a wet lane from where it was, the same water in all', p1.kind === 3 && near(p1.z0, 470, 1e-3) && near(p1.z, 466, 1e-3) && p1.s < p0.s * 1.02 && p1.s > p0.s * 0.5, { p0, p1 });
  letGo(); idle(60);
  fresh(); press(WIND, 0.1, 1500); aim.x += 4; step(); const w = B(0);
  check('a held wind keeps its round area (its stroke is its own: only fire and water lay lanes)', w.kind === 1 && w.x0 === w.x, w);
  letGo(); idle(60);
}

// ---- what the thumb steers eases to the speed asked (STEER)
{ fresh(); press(WIND, 0.5, 2600); keep(600, [1, 0], 1);
  const t = P.pulses.find(p => p.tag === 'tornado');
  check('a tornado sent east walks east', t && t.vx > 10, t && { vx: t.vx, vz: t.vz });
  const vx0 = t.vx; keep(34, [0, 1], 1);
  const e = 1 - Math.exp(-(1 / 30) / STEER.tornado);
  check('the thumb turned north: in one frame it has turned part of the way (STEER.tornado), not all of it', near(t.vx, vx0 * (1 - e), 1e-6) && t.vz < 0 && t.vz > -14, { vx: t.vx, vz: t.vz, e });
  keep(600, [0, 1], 1);
  check('... and within a short while it walks north', Math.abs(t.vx) < 0.1 && near(t.vz, -14, 0.1), { vx: t.vx, vz: t.vz });
  // a thumb that trembles left and right of north: the walk stays close to north instead of zigzagging as much
  let swing = 0;
  const c = input.cast; c.hasDir = true; c.mag = 1;
  for (let i = 0; i < 30; i++) { c.dx = (i % 2 ? 0.3 : -0.3); c.dy = 1; c.heldMs += 33.3; step(); swing = Math.max(swing, Math.abs(t.vx)); }
  const raw = 14 * 0.3 / Math.hypot(0.3, 1);
  check('a trembling thumb: its tornado swings less than half as far sideways as the thumb asks', swing < raw * 0.5, { swing, raw });
  letGo(); idle(30 * 14);
}

// ---- a fireball in the air: winds blow it along, rain puts it out (FIREBALL.drift, wet, fizzle)
const throwBall = (mag, area = 0.2) => { press(FIRE, area, SEND_MS + 50); keep(66, [0, 1], mag); letGo(); };
const fly = () => { let n = 0; while (P.balls.length && n < 300) { step(); n++; } return n; };
{ fresh(); throwBall(0.474); fly(); const plain = P.lastBurst;
  fresh(); throwBall(0.474); P._pulse(4, 500, 455, 60, 1, 1, 0, 45, 0, 3, 1, 500, 455, 0, true); fly(); const blown = P.lastBurst;
  check('thrown north across a gust blowing east: it curves downwind and lands well east of its mark', plain && blown && blown.x > plain.x + 6 && near(plain.x, 500, 1.5), { plain, blown });
  fresh(); P._pulse(4, 500, 455, 60, 1, -1, 0, 45, 1, 3, 1, 500, 455, 0, true); throwBall(0.474); fly(); const whirled = P.lastBurst;
  check('... a whirl is not a wind to it: it takes it in instead (a fire whirl), as ever', whirled && whirled.whirl, whirled);
  fresh(); P._pulse(6, 500, 450, 80, 7, 0, 0, 0.9, 0, 3, 1, 500, 450, 0, true); throwBall(0.474); const r0 = P.balls[0] && P.balls[0].r; fly();
  check('thrown into heavy rain: it goes out in the air with a puff of steam (no burst, no burning patch)', P.lastBurst === null && P.balls.length === 0 && r0 > 0, { last: P.lastBurst, r0 });
  fresh(); P._pulse(6, 500, 445, 30, 7, 0, 0, 0.12, 0, 3, 1, 500, 445, 0, true); throwBall(0.474); const big = P.balls[0].burstR; fly();
  check('... a drizzle only shrinks it: it bursts, smaller than it would have', P.lastBurst && P.lastBurst.r < big * 0.97 && P.lastBurst.r > big * 0.3, { last: P.lastBurst, big });
  // (build 1050: its brush is a stroke from where it was a frame ago, so that its tail of flames is born all along)
  fresh(); throwBall(0.474); step(); step();
  const bl = P.balls[0], fb = bl && bl.p, a = fb && fb.args;
  const was = a && { x: a[0], z: a[1] }; step();
  const run = a && Math.hypot(a[0] - a[10], a[1] - a[11]);
  check('a fireball in flight: its brush runs from where it was a frame ago to where it is', a && near(a[10], was.x, 1e-3) && near(a[11], was.z, 1e-3) && run > 0.2 && run < 2 && near(a[0], bl.x, 1e-3) && near(a[1], bl.z, 1e-3), { a: a && Array.from(a), was, run });
  if (bl) { bl.x += 200; step(); }
  check('... a jump (a doorway or a bend) starts it afresh: no stroke across the map', a && Math.hypot(a[0] - a[10], a[1] - a[11]) < 2.5, { a: a && Array.from(a) });
  fly();
}

// ---- round 2 (build 1051): the frost and the bloom follow the aim; the Ice on fire flashes to steam; ball lightning
// gathers speed and comes to rest
const tap = (sel, area) => { press(sel, area, 0); letGo(); };
{ fresh(); press(ICE, 0.1, 2600); const f0 = B(0);
  aim.x += 3; step(); const f1 = B(0), want = f0.s * FOLLOW.chord * f1.r / (FOLLOW.chord * f1.r + 3);
  check('the Freeze held still is round; carried 3 m in a frame it lays frost along the way, as much in all', f0.kind === 5 && f0.x0 === f0.x && f1.kind === 5 && near(f1.x0, 500, 1e-3) && near(f1.x, 503, 1e-3) && near(f1.s, want, want * 0.02), { f0, f1, want });
  letGo(); idle(60);
  fresh(); press(BLOOM, 0.1, 2600); const g0 = B(0);
  aim.z -= 3; step(); const g1 = B(0);
  check('... and so does the Bloom', g0.kind === 9 && g0.x0 === g0.x && g1.kind === 9 && near(g1.z0, 470, 1e-3) && near(g1.z, 467, 1e-3) && g1.s < g0.s && g1.s > g0.s * 0.5, { g0, g1 });
  letGo(); idle(60);
  const steams = () => P._fogs.filter(f => f.steam).length;
  fresh(); press(ICE, 0.1, 3000); const cold = steams(); letGo(); idle(30);
  fresh(); P.aimIs.fire = 0.6; press(ICE, 0.1, 3000); const onFire = steams(); letGo(); idle(30);
  fresh(); P.aimIs.heat = QUENCH.hot + 200; press(ICE, 0.1, 3000); const onHot = steams(); letGo(); idle(30);
  check('the Freeze held on cool ground throws up no steam; held on fire or on hot ground it quenches it in puffs of steam', cold === 0 && onFire >= 2 && onHot >= 2, { cold, onFire, onHot });
  fresh(); P.aimIs.fire = 0.6; tap(ICE, 0.1); const tapped = steams();
  check('... and a tap of the Ice on fire flashes a puff of steam at once', tapped === 1, { tapped });
  // (build 1052: the Water too)
  fresh(); press(WATER, 0.1, 3000); const dry = steams(); letGo(); idle(30);
  fresh(); P.aimIs.fire = 0.6; press(WATER, 0.1, 3000); const doused = steams(); letGo(); idle(30);
  fresh(); P.aimIs.fire = 0.6; tap(WATER, 0.1); const burst = steams();
  check('a pour held on cool ground throws up no steam; held on fire it hisses up puffs of steam, and a burst tapped on it one at once', dry === 0 && doused >= 2 && burst === 1, { dry, doused, burst });
  fresh(); idle(30);
  fresh(); tap(LIGHTNING, 0.1); press(LIGHTNING, 0.1, 600); const o = P.orb;
  aim.x = 530; step(); const v1 = Math.hypot(o.vx, o.vz);
  check('ball lightning led off: in the first frame it is still gathering speed (it no longer leaps off at full)', o.on && o.held && v1 > 0.5 && v1 < ORB.led * 0.4, { v1 });
  let past = 0; for (let k = 0; k < 180; k++) { step(); past = Math.max(past, o.x - 530); }
  check('... and it comes to rest at the aim, never past it', near(o.x, 530, 0.05) && Math.hypot(o.vx, o.vz) < 0.2 && past <= 1e-6, { x: o.x, vx: o.vx, past });
  letGo(); idle(30);
}

console.log(ok ? '\nall passed' : '\nSOME FAILED');
process.exit(ok ? 0 : 1);
