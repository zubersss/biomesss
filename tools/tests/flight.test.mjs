// Flying, without the game: the player's flight, the camera that follows it, the aim from high up, the fly button
// and keys, and the quick check's flight flown by itself over every map (each built as the game builds it).
// Run: node tools/tests/flight.test.mjs [--quick]   (--quick: the flight over the maps is left out)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Player, FLY, flySpeed, G } from '../../src/game/player.js';
import { FollowCamera } from '../../src/game/camera.js';
import { Powers, GRAVITY } from '../../src/game/powers.js';
import { BenchDriver } from '../../src/core/bench.js';
import { checkScript, FlightPilot, FLIGHT_NAME } from '../../src/game/benchscript.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;
const r2 = v => Math.round(v * 100) / 100;

// ---- the player's flight, over land given as a height function
const flat = () => 10;
function surroundings(heightAt, p, more = {}) {
  const s = heightAt(p.x, p.z);
  return { solid: s, water: 0, ice: 0, windX: 0, windZ: 0, gravity: 1, pullX: 0, pullY: 0, pullZ: 0,
    slopeX: (heightAt(p.x + 0.7, p.z) - heightAt(p.x - 0.7, p.z)) / 1.4, slopeZ: (heightAt(p.x, p.z + 0.7) - heightAt(p.x, p.z - 0.7)) / 1.4,
    flowX: 0, flowZ: 0, shockX: 0, shockZ: 0, heightAt, top: 1400, ...(typeof more === 'function' ? more(p) : more) };
}
const thumbs = (o = {}) => ({ moveX: 0, moveY: 0, sprint: false, jumpPressed: false, jumpHeld: false, flyPressed: false, descend: false, ...o });
// runs `secs` of play; each(p, i) may change the thumbs; returns what was seen on the way
function fly(p, secs, input, { heightAt = flat, yaw = 0, pitch = 0, more = {}, fps = 30, each } = {}) {
  const seen = { lowest: 1e9, highest: -1e9, maxJerk: 0, landings: 0, below: 0 };
  const dt = 1 / fps;
  for (let i = 0; i < secs * fps; i++) {
    if (each) each(p, i, input);
    const vx = p.vx, vy = p.vy, vz = p.vz;
    p.update(dt, input, yaw, surroundings(heightAt, p, more), pitch);
    input.flyPressed = false; input.jumpPressed = false;
    const g = heightAt(p.x, p.z);
    seen.lowest = Math.min(seen.lowest, p.y - g); seen.highest = Math.max(seen.highest, p.y);
    if (p.flying) seen.maxJerk = Math.max(seen.maxJerk, Math.hypot(p.vx - vx, p.vy - vy, p.vz - vz) / dt);
    if (p.landed > 0) seen.landings++;
    if (p.y < g - 1e-6) seen.below++;
  }
  return seen;
}
const takeOff = (p, o = {}) => { const input = thumbs({ flyPressed: true }); fly(p, 0.05, input, o); return input; };

{ // taking off: a leap up into a hover a few metres up
  const p = new Player(); p.place(500, 10, 500); const input = takeOff(p);
  const s = fly(p, 5, input);
  check('the fly button takes off: up into a hover about four metres over the ground, then still', p.flying && near(p.y - 10, 4.5, 1.5) && Math.abs(p.vy) < 0.05 && !p.onGround && s.highest - 10 < 6, { y: p.y, vy: p.vy, top: s.highest });
  check('... the pose eases in (flyBlend 0 to 1), the height is told (altitude)', p.flyBlend === 1 && near(p.altitude, p.y - 10, 1e-9), { blend: p.flyBlend, alt: p.altitude });
}
{ // the speed grows with the height: 10 m/s near the ground, 25 at 100 m, 60 from 400 m; the stick at its rim 1.6 times
  check('cruising speeds: 10 near the ground, 25 at 100 m, 60 at 400 m and above', flySpeed(0) === 10 && flySpeed(100) === 25 && flySpeed(400) === 60 && flySpeed(1200) === 60 && flySpeed(250) > 25 && flySpeed(250) < 60, [flySpeed(0), flySpeed(100), flySpeed(250), flySpeed(400)]);
  const at = (h, sprint) => { const p = new Player(); p.place(500, 10 + h, 500); p.flying = true; p.onGround = false; const input = thumbs({ moveY: 1, sprint }); const s = fly(p, 8, input); return { v: p.airSpeed, h: p.altitude, jerk: s.maxJerk }; };
  const low = at(3, false), mid = at(100, false), high = at(400, false), highFast = at(400, true), lowFast = at(3, true);
  check('flying level, the stick pushed: about 10 m/s low, 25 at 100 m, 60 at 400 m (level: the height is kept)', near(low.v, flySpeed(low.h), 0.3) && near(low.v, 10.5, 0.6) && near(mid.v, 25, 0.5) && near(high.v, 60, 0.5) && near(mid.h, 100, 0.5) && near(high.h, 400, 0.5), { low, mid, high });
  check('... the stick at its rim (sprint): 1.6 times as fast', near(highFast.v, 96, 1) && near(lowFast.v, 1.6 * low.v, 0.6), { highFast, lowFast });
  check('... and speeding up never faster than 28 m/s each second (no jolt)', Math.max(low.jerk, mid.jerk, high.jerk, highFast.jerk) <= FLY.accel + 0.01, [low.jerk, highFast.jerk]);
}
{ // the stick flies where the camera looks: down to dive, up to climb; sideways stays level
  const go = (pitch, moveX, moveY) => { const p = new Player(); p.place(500, 210, 500); p.flying = true; p.onGround = false; fly(p, 4, thumbs({ moveX, moveY }), { pitch }); return { dx: r2(p.x - 500), dy: r2(p.y - 210), dz: r2(p.z - 500) }; };
  const dive = go(0.6, 0, 1), climb = go(-0.6, 0, 1), level = go(0.03, 0, 1), side = go(0.6, 1, 0);
  check('looking down and pushing forward dives; looking up climbs; looking about level flies level; the camera yaw 0 is north (-z)', dive.dy < -20 && dive.dz < -30 && climb.dy > 20 && climb.dz < -30 && level.dy === 0 && level.dz < -40, { dive, climb, level });
  check('sideways on the stick goes sideways and level, whatever the camera\'s pitch', side.dx > 40 && side.dy === 0 && Math.abs(side.dz) < 0.01, side);
}
{ // the jump button held rises straight up; let go of everything and the flight comes to a hover
  const p = new Player(); p.place(500, 10, 500); const input = takeOff(p); fly(p, 3, input);
  input.jumpHeld = true; const y0 = p.y; fly(p, 4, input); input.jumpHeld = false;
  check('the jump button held rises straight up (and only up)', p.y - y0 > 15 && near(p.x, 500, 1e-6) && near(p.z, 500, 1e-6), { rise: p.y - y0 });
  input.moveY = 1; input.sprint = true; fly(p, 6, input); input.moveY = 0; input.sprint = false;
  const v0 = p.airSpeed; let t = 0; fly(p, 8, input, { each: q => { if (q.airSpeed > 0.3) t += 1 / 30; } });
  check('let go at speed, the flight slows to a gentle hover in a few seconds', v0 > 20 && t < 4 && p.airSpeed < 0.05 && p.flying, { v0, t, v: p.airSpeed });
  input.descend = true; const y1 = p.y; fly(p, 2, input); input.descend = false;
  check('shift or C (descend) sinks', p.y < y1 - 5, { y1, y: p.y });
}
{ // never below the ground: flown into a slope it slides up it; into a cliff, up and along it
  const hill = (x, z) => 10 + Math.max(0, (x - 560) * 0.6);                 // a slope rising east from x = 560
  const cliff = (x, z) => 10 + (x > 560 ? Math.min(120, (x - 560) * 4) : 0);   // a wall 120 m high
  const run = (ground, pitch, rise = false) => { const p = new Player(); p.place(500, 12, 500); p.flying = true; p.onGround = false; p.yaw = Math.PI / 2;
    const s = fly(p, 10, thumbs({ moveY: 1, sprint: true, jumpHeld: rise }), { heightAt: ground, yaw: Math.PI / 2, pitch }); return { s, x: r2(p.x), y: r2(p.y), flying: p.flying }; };
  const a = run(hill, 0.3), b = run(cliff, 0), c = run(cliff, 0.3), d = run(cliff, 0, true);
  check('flown down into the ground and along it: never below it, skimming 0.6 m over it', [a, b, c, d].every(q => q.s.below === 0 && near(q.s.lowest, FLY.low, 1e-6)), { a: a.s, b: b.s, c: c.s, d: d.s });
  check('... flown down into a slope it slides up the slope; flown level into a cliff it creeps up the face; rising, it climbs it fast; down into a cliff, it stays at its foot',
    a.x > 600 && a.flying && b.y > 30 && b.x < 600 && d.y > b.y + 40 && d.flying && c.x < 567 && c.flying, { a, b, c, d });
}
{ // the top of the sky
  const p = new Player(); p.place(500, 1300, 500); p.flying = true; p.onGround = false;
  const s = fly(p, 30, thumbs({ jumpHeld: true, moveY: 1, sprint: true }), { pitch: -1.2 });
  check('no higher than the top (1400 m here), however hard the climb', s.highest <= 1400 + 1e-6 && p.y > 1390 && p.vy <= 0.5, { top: s.highest, y: p.y, vy: p.vy });
}
{ // stopping: a fall, and a landing as from a jump, from high up too
  const p = new Player(); p.place(500, 10, 500); const input = takeOff(p); fly(p, 1, input);
  input.jumpHeld = true; fly(p, 20, input); input.jumpHeld = false; const high = p.y - 10;
  input.flyPressed = true; fly(p, 0.05, input);
  check('the fly button again in flight: fast flight', p.flying && p.fast, { flying: p.flying, fast: p.fast });
  input.moveY = 1; fly(p, 8, input, { pitch: 0.02 });
  const fastV = p.speed; input.moveY = 0; fly(p, 6, input);
  check('... six times as fast as the cruise there (' + Math.round(fastV) + ' m/s at ' + Math.round(p.altitude) + ' m)', fastV > 5 * flySpeed(p.altitude) && fastV < 7 * flySpeed(p.altitude) * 1.6, { fastV });
  input.flyPressed = true; let landedAt = -1, fall = 0;
  const s = fly(p, 20, input, { each: (q, i) => { if (q.landed > 0 && landedAt < 0) { landedAt = i / 30; fall = q.landed; } } });
  check('the fly button a third time: flight stops, the player falls and lands once, and stays on the ground (no bounce)', high > 100 && !p.flying && p.onGround && s.landings === 1 && near(p.y, 10, 1e-9) && p.vy === 0 && fall > 30 && fall <= 55, { high, landedAt, fall, landings: s.landings, y: p.y });
  check('... the pose eases out, and the feet are on the ground again', p.flyBlend === 0 && p.altitude === 0 && p.airTime === 0, { blend: p.flyBlend, alt: p.altitude });
}
{ // water: over it is fine; down into it is a swim; from a swim the fly button takes off out of it
  const lake = { water: 6 }, bed = () => 4;                                 // a lake 6 m deep over a bed at 4 m (surface 10 m)
  const p = new Player(); p.place(500, 14, 500); p.flying = true; p.onGround = false;
  fly(p, 4, thumbs({ moveY: 1 }), { heightAt: bed, more: lake, pitch: 0.02 });
  check('flying over water is flying (low over a lake)', p.flying && p.y > 10, { y: p.y });
  const input = thumbs({ moveY: 1 }); fly(p, 3, input, { heightAt: bed, more: lake, pitch: 0.9 });
  input.moveY = 0; fly(p, 4, input, { heightAt: bed, more: lake });
  check('... flown down into it, a swim (floating as a swimmer does)', !p.flying && p.swimming && p.y < 10 - 1 && p.y > 10 - 2, { flying: p.flying, swimming: p.swimming, y: p.y });
  input.flyPressed = true; fly(p, 4, input, { heightAt: bed, more: lake });
  check('... and from a swim the fly button takes off, up out of the water', p.flying && p.y > 11.5, { flying: p.flying, y: p.y });
}
{ // the wind: a breeze hardly moves a flyer; a storm carries them off, much more than a walker
  const drift = (wind, flying) => { const p = new Player(); p.place(500, flying ? 60 : 10, 500); if (flying) { p.flying = true; p.onGround = false; } fly(p, 6, thumbs(), { more: { windX: wind } }); return r2(p.vx); };
  const breeze = drift(4, true), storm = drift(40, true), walker = drift(40, false);
  check('a breeze (4 m/s) hardly moves a hovering flyer; a storm (40 m/s) carries them at more than half its speed, a walker standing in it at about 5 m/s', breeze < 0.5 && storm > 20 && storm < 30 && walker < 6 && storm > 4 * walker, { breeze, storm, walker });
}
{ // the powers' gravity: a lift carries a flyer up, a crush pulls them down, a pull or the black hole draws them in;
  // high over the ground (from 60 m) none of it reaches
  const run = (h, more, secs = 4) => { const p = new Player(); p.place(500, 10 + h, 500); p.flying = true; p.onGround = false; fly(p, secs, thumbs(), { more }); return { dy: r2(p.y - 10 - h), dx: r2(p.x - 500), h: r2(p.y - 10) }; };
  const crush = run(10, { gravity: 6.5 }), crushHigh = run(200, { gravity: 6.5 }), lift = run(5, { gravity: -2 }, 2), pull = run(10, { pullX: 60 }), pullHigh = run(200, { pullX: 60 });
  check('a crush pulls a flyer down to the ground; 200 m over it nothing', crush.h < FLY.low + 0.01 && crushHigh.dy === 0, { crush, crushHigh });
  check('a lift carries a flyer up', lift.dy > 10, lift);
  check('a gravity point (or the black hole) draws a flyer in; 200 m over it nothing', pull.dx > 40 && pullHigh.dx === 0, { pull, pullHigh });
}
{ // the storm wall at the rim: even at full speed a flyer is stopped before the edge and pushed back
  const p = new Player(); p.place(2600, 300, 1536); p.flying = true; p.onGround = false; p.vx = 96; p.yaw = Math.PI / 2;
  let far = 0, back = 0; const input = thumbs({ moveY: 1, sprint: true });
  for (let i = 0; i < 30 * 12; i++) { p.update(1 / 30, input, Math.PI / 2, surroundings(flat, p), 0); p.stormWall(1 / 30, 3072); far = Math.max(far, p.x); }
  input.moveY = 0; input.sprint = false;
  for (let i = 0; i < 30 * 8; i++) { p.update(1 / 30, input, Math.PI / 2, surroundings(flat, p), 0); p.stormWall(1 / 30, 3072); }
  back = p.x;
  check('flying flat out at the rim: stopped by the storm short of the edge, and pushed back in when let go', far <= 3072 - 6 && far > 3072 - 150 && back < far - 40, { far, back });
  const w = new Player(); w.place(3000, 10, 1536); const e = w.stormWall(1 / 30, 3072);
  check('... a walker there is pushed back as before (the same sum)', near(e, 1 - 72 / 150, 1e-9) && near(w.vx, -e * e * 150 / 30, 1e-9), { e, vx: w.vx });
}
{ // the same flight at 30 and at 60 frames a second
  const go = fps => { const p = new Player(); p.place(500, 10, 500); const input = takeOff(p, { fps }); fly(p, 2, input, { fps }); input.moveY = 1; input.sprint = true; fly(p, 6, input, { fps, pitch: -0.4 }); return { x: p.x, y: p.y, z: p.z }; };
  const a = go(30), b = go(60);
  check('the flight is the same at 30 and at 60 frames a second (within a metre over 8 s)', Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1, { a, b });
}
{ // walking is as it was: a walker who never flies
  const p = new Player(); p.place(500, 10, 500); fly(p, 3, thumbs({ moveY: 1, sprint: true }));
  check('walking: no flight unless the fly button is pressed (sprint is 8 m/s less a little drag of the air, on the ground)', !p.flying && p.onGround && near(p.speed, 7.93, 0.02) && p.flyBlend === 0, { speed: p.speed, flying: p.flying });
}

// ---- the camera
const cam = (p, steps, { heightAt = flat, lookDY = 0, fps = 30 } = {}) => { const c = new FollowCamera(); c.snap(p); for (let i = 0; i < steps; i++) c.update(1 / fps, 0, lookDY, p, 16 / 7, heightAt); return c; };
{
  const p = new Player(); p.place(500, 10, 500);
  const c = cam(p, 60);
  check('walking: the camera hangs 6.2 m back over the right shoulder, as before', near(c._d, 6.2, 0.01) && c.fly === 0 && c.pitch === 0.22, { d: c._d, fly: c.fly });
  p.flying = true; p.flyBlend = 1; p.y = 14.5; p.altitude = 4.5; p.airSpeed = 0;            // (a flight under way)
  const c2 = cam(p, 90);
  check('flying, at a hover near the ground: about 8 m back', near(c2._d, 8, 0.3) && c2.fly === 1, { d: c2._d });
  p.y = 410; p.altitude = 400; p.airSpeed = 90;
  const c3 = cam(p, 150);
  check('... flying fast high up: about 30 m back, the eye above the point looked at', near(c3._d, 30, 0.5) && c3.ty > p.y + 1.72 + 3, { d: c3._d, ty: c3.ty });
  const c4 = new FollowCamera(); c4.snap(p);
  for (let i = 0; i < 90; i++) c4.update(1 / 30, 0, 200, p, 16 / 7, flat);
  check('flying, the camera can look straight down (and the picture keeps its way up)', c4.pitch > 1.5 && c4.dy < -0.99 && c4.view.every(Number.isFinite), { pitch: c4.pitch, dy: c4.dy });
  p.flying = false; let most = 0;
  for (let i = 0; i < 90; i++) { c4.update(1 / 30, 0, 0, p, 16 / 7, flat); if (i === 10) most = c4.pitch; }
  check('... landed, it eases back to the walking range (no jump)', most < 1.5 && most > 1.25 && c4.pitch <= 1.25, { at10: most, end: c4.pitch });
  const c5 = new FollowCamera(); c5.snap(p); for (let i = 0; i < 60; i++) c5.update(1 / 30, 0, 200, p, 16 / 7, flat);
  check('walking, it still looks down no further than before (1.25)', c5.pitch === 1.25, c5.pitch);
}
{ // taking off: the camera comes up level behind the player, so the stick pushed then flies straight ahead
  const p = new Player(); p.place(500, 10, 500); const c = new FollowCamera(); c.snap(p);
  for (let i = 0; i < 30; i++) c.update(1 / 30, 0, 0, p, 16 / 7, flat);
  const input = thumbs({ flyPressed: true }); const before = c.pitch;
  for (let i = 0; i < 45; i++) { p.update(1 / 30, input, c.yaw, surroundings(flat, p), c.pitch); input.flyPressed = false; c.update(1 / 30, 0, 0, p, 16 / 7, flat); }
  const after = c.pitch; input.moveY = 1;
  for (let i = 0; i < 90; i++) { p.update(1 / 30, input, c.yaw, surroundings(flat, p), c.pitch); c.update(1 / 30, 0, 0, p, 16 / 7, flat); }
  check('taking off, the camera comes up level (from 0.22) and the stick then flies straight ahead, not down to the ground', before === 0.22 && after < 0.06 && p.altitude > 4 && p.z < 480, { before, after, alt: p.altitude, z: p.z });
  const q = new Player(); q.place(500, 10, 500); const d = new FollowCamera(); d.snap(q); const inp = thumbs({ flyPressed: true });
  for (let i = 0; i < 45; i++) { q.update(1 / 30, inp, d.yaw, surroundings(flat, q), d.pitch); inp.flyPressed = false; d.update(1 / 30, 0, 4, q, 16 / 7, flat); }
  check('... unless the thumb is turning it then', d.pitch > 0.22 + 0.5, d.pitch);
}
{ // skimming fast over hills: the eye never goes under the ground, nor does the line of sight to the player
  const hills = (x, z) => 10 + 12 * Math.sin(x / 37) * Math.cos(z / 53) + 0.3 * (x - 500) * (x > 700 ? 1 : 0);
  const p = new Player(); p.place(500, 12, 500); p.flying = true; p.onGround = false;
  const c = new FollowCamera(); c.snap(p); c.yaw = Math.PI / 2;
  let lowest = 1e9, blocked = 0, frames = 0;
  const input = thumbs({ moveY: 1, sprint: true });
  for (let i = 0; i < 30 * 20; i++) {
    p.update(1 / 30, input, c.yaw, surroundings(hills, p), c.pitch);
    c.update(1 / 30, (i % 200 < 100 ? 3 : -3), (i % 90 < 45 ? 2 : -2), p, 16 / 7, hills);
    lowest = Math.min(lowest, c.y - hills(c.x, c.z));
    // the line from the eye to the player's middle
    for (let k = 1; k < 20; k++) { const f = k / 20, x = c.x + (p.x - c.x) * f, y = c.y + (p.y + 1 - c.y) * f, z = c.z + (p.z - c.z) * f; if (y < hills(x, z) - 0.05) { blocked++; break; } }
    frames++;
  }
  check('skimming fast over hills, the eye stays above the ground', lowest >= 0.69, { lowest });
  check('... and the ground hardly ever stands between the eye and the player (under 2 % of frames)', blocked / frames < 0.02, { blocked, frames });
}
{ // the aim from high up: found on the ground below; open sky is a point in the air, and the powers act on the ground
  const p = new Player(); p.place(500, 310, 500); p.flying = true; p.flyBlend = 1; p.onGround = false; p.altitude = 300; p.airSpeed = 0;
  const c = new FollowCamera(); c.snap(p); c.pitch = 0.8;
  for (let i = 0; i < 60; i++) c.update(1 / 30, 0, 0, p, 16 / 7, flat);
  check('flying 300 m up looking down at 45 degrees: the aim is on the ground (about 300 m ahead)', c.aim.hit && near(c.aim.y, 10, 0.05) && c.aim.dist > 300, c.aim);
  c.pitch = -0.2; c.update(1 / 30, 0, 0, p, 16 / 7, flat);
  check('... looking up: no ground, a point in the air', !c.aim.hit && c.aim.y > 310, c.aim);
  const brushes = new Float32Array(96), P = new Powers(brushes); P.setMap({ size: 3072, cell: 3, n: 1024, solidAt: () => 10 });
  const input = { sel: GRAVITY, area: 0, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
  let born = false;
  for (let t = 0; t < 3000 && !born; t += 33.3) { input.cast.heldMs = t; P.update(1 / 30, input, p, c.aim, c.yaw, 3072); input.cast.pressed = false; born = P.hole.on; }
  check('... a power cast at the open sky in flight acts on the ground under the aim, not up in the air (the black hole stands 4.5 m over the ground)', born && near(P.hole.y, 14.5, 1e-6) && Math.hypot(P.hole.x - 500, P.hole.z - 500) <= 150.01, P.hole);
  const far = { x: 500, y: 10, z: 100, hit: true };
  input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, p, far, 0, 3072); P.reset();
  input.sel = 1; input.area = 0.2; input.cast.down = true; input.cast.pressed = true; input.cast.released = false;
  for (let t = 0; t < 1500; t += 33.3) { input.cast.heldMs = t; P.update(1 / 30, input, p, far, 0, 3072); input.cast.pressed = false; }
  check('... the reach (150 m) is along the ground: aimed 400 m off, a flyer 300 m up casts 150 m off', near(brushes[1], 350, 0.01) && brushes[0] === 500 && brushes[3] === 2, Array.from(brushes.slice(0, 12)));
}

// ---- the fly button and the keys (a stand-in for the page, enough for the controls to build and lay out)
class El {
  constructor() { this.style = { setProperty() {} }; this.dataset = {}; this.className = ''; this.textContent = ''; this._html = ''; this._kids = []; this.clientWidth = 0; this.clientHeight = 0;
    const set = this._cls = new Set(); this.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c), toggle: (c, on) => { if (on === undefined ? !set.has(c) : on) set.add(c); else set.delete(c); } }; }
  set innerHTML(h) { this._html = h; this._kids = []; }
  get innerHTML() { return this._html; }
  get children() { while (this._kids.length < 3) this._kids.push(new El()); return this._kids; }
  get firstChild() { return this.children[0]; }
  appendChild(c) { this._kids.push(c); return c; }
  addEventListener() {} setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0 }; }
}
globalThis.window = globalThis.window || { addEventListener() {} };
globalThis.document = globalThis.document || { createElement: () => new El(), addEventListener() {}, hidden: false };
const { TouchControls } = await import('../../src/ui/touch.js');
{
  // pages: the touch test's, the phone's page and full screen, and a few other phones held sideways
  const pages = [[802, 319], [732, 291], [748, 298], [823, 384], [640, 360], [915, 412], [568, 320], [1280, 720]];
  const bad = [];
  for (const [W, H] of pages) {
    const el = new El(); el.clientWidth = W; el.clientHeight = H; globalThis.innerWidth = W; globalThis.innerHeight = H;
    const t = new TouchControls(el), B = t.buttons, f = B.find(b => b.kind === 'fly'), j = B.find(b => b.kind === 'jump');
    if (!f) { bad.push(`${W}x${H}: no fly button`); continue; }
    for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) { const A = B[a], C = B[b]; if (!(Math.hypot(A.cx - C.cx, A.cy - C.cy) > A.r + C.r + 2)) bad.push(`${W}x${H}: ${A.kind} and ${C.kind} overlap`); }
    for (const q of B) if (!(q.cx - q.r >= 0 && q.cx + q.r <= W && q.cy - q.r >= 0 && q.cy + q.r <= H)) bad.push(`${W}x${H}: ${q.kind} off the page`);
    const z = t.size; if (f.cx + f.r > z.x - 12 && f.cy - f.r < z.y + z.h + 10) bad.push(`${W}x${H}: fly on the slider`);
    if (f.cx - f.r < W * 0.42) bad.push(`${W}x${H}: fly where the stick is`);
    if (!(near(f.cy + f.r, j.cy + j.r, 0.01) && f.cx < j.cx && f.r < j.r && f.r > 19)) bad.push(`${W}x${H}: fly not beside jump`);
  }
  check('the fly button sits left of the jump button on every page tried, on the page, clear of every other button, the slider and the stick', bad.length === 0, bad);
  { const sb = [];
    for (const [W, H] of pages) { const el = new El(); el.clientWidth = W; el.clientHeight = H; const t = new TouchControls(el), B = t.buttons, sw = B.find(b => b.kind === 'sword');
      if (!sw) { sb.push(`${W}x${H}: no Sword button`); continue; }
      for (const q of B) if (q !== sw && !(Math.hypot(q.cx - sw.cx, q.cy - sw.cy) > q.r + sw.r + 2)) sb.push(`${W}x${H}: the Sword button and ${q.kind} overlap`);
      const z = t.size; if (sw.cx + sw.r > z.x - 12 && sw.cy - sw.r < z.y + z.h + 10) sb.push(`${W}x${H}: the Sword button on the slider`); }
    check('the Sword button: on every page tried, at least 2 px clear of every button and off the slider', sb.length === 0, sb); }
  { const el = new El(); el.clientWidth = 802; el.clientHeight = 319; const t = new TouchControls(el);
    t.setSel(3); t.setPage(0); t.setSword(true);
    // (round 3: three buttons, the owner asked for "a side slash ability that cuts everything": SWORD_KEPT)
    const shown = t.elSel.map(e => !e._off).join(), inSword = t.sword && t.sel === 10 && shown === 'true,true,true,false,false' && t.elPage._off === true
      && t.realm === 1 && t.ability === 3 && t.elSel[0].className.includes('tc-r1') && t.elSel[0].className.includes(' sel') && t.elSel[1].className.includes('tc-r2') && t.elSel[1].className.includes('tc-super');
    const hidHit = t.buttons.filter(b => b.el && b.el._off).every(b => t._hit(b.cx, b.cy) !== t.buttons.indexOf(b));
    const none = !t.setAbility(3) && !t.setAbility(4) && t.realm === 1 && t.ability === 3;
    const side = t.setAbility(2) && t.realm === 1 && t.ability === 1 && t.elSel[2].className.includes(' sel');
    const hs = t.setAbility(1) && t.realm === 2 && t.ability === 0 && t.elSel[1].className.includes(' sel') && !t.elSel[0].className.includes(' sel');
    t._castBegin(0, 0, 0); const refused = !t.setAbility(0) && t.realm === 2; t._castEnd(100);
    t.setSword(false); const back = !t.sword && t.sel === 3 && t.elPage.innerHTML.includes('tc-dots') && !t.elPage._off && t.elSel.every(e => !e._off);
    check('the Sword chosen: three ability buttons (Iaido Dash, Heaven Splitter, Side Slash), the rest and the page button hidden and untouchable, refused mid-cast; leaving brings the power back', inSword && hidHit && none && side && hs && refused && back, { inSword, hidHit, none, side, hs, refused, back }); }

  const el = new El(); el.clientWidth = 802; el.clientHeight = 319; globalThis.innerWidth = 802; globalThis.innerHeight = 319;
  const t = new TouchControls(el), f = t.buttons.find(b => b.kind === 'fly');
  const ev = (id, x, y) => ({ pointerId: id, clientX: x, clientY: y, preventDefault() {} });
  t._down(ev(1, f.cx + 3, f.cy - 2));
  const pressed = t.flyPressed, lit = t.elFly.classList.contains('on'); t.take(0); const cleared = !t.flyPressed; t._up(ev(1, f.cx, f.cy));
  check('a tap on the fly button: one press (cleared after the frame), the button shows the touch', pressed && cleared && lit && !t.elFly.classList.contains('on') && !t.jumpPressed && !t.cast.down, { pressed, cleared, lit });
  t.setFlying(true);
  check('... lit while flying, and not after', t.elFly.classList.contains('flying') && (t.setFlying(false), !t.elFly.classList.contains('flying')), t.elFly._cls);
  const key = (k, down) => t._key({ key: k, repeat: false }, down);
  key('f', true); const fk = t.flyPressed; key('f', false); t.take(0);
  key('e', true); const cast = t.cast.down; key('e', false);
  check('keys: F takes off or lands, E casts', fk && cast && !t.cast.down, { fk, cast });
  t.setFlying(true); key('w', true); key('shift', true);
  const flyingShift = { descend: t.descend, sprint: t.sprint, moveY: t.moveY }; key('shift', false); key('c', true); const c = t.descend; key('c', false);
  t.setFlying(false); key('shift', true); const walkingShift = { descend: t.descend, sprint: t.sprint }; key('shift', false); key('w', false);
  key(' ', true); const rise = t.jumpHeld; key(' ', false);
  check('... in flight shift or C sinks (and shift no longer sprints); on foot shift sprints; space held rises', flyingShift.descend && !flyingShift.sprint && flyingShift.moveY === 1 && c && !walkingShift.descend && walkingShift.sprint && rise && !t.jumpHeld, { flyingShift, c, walkingShift, rise });
  t.moveY = 0.8; t.setFlying(true);
  check('... taking off does not drop what the stick is doing', t.moveY === 0.8, t.moveY);
}

// ---- the quick check's flight, flown by itself over each map as the game builds it
const quick = process.argv.includes('--quick');
for (const id of quick ? [] : ['prairie', 'desert', 'snow', 'test']) {
  const scene = checkScript(id).at(-1);
  const others = checkScript(id).slice(0, -1).map(s => s.name);
  if (!scene || scene.name !== FLIGHT_NAME || !scene.fly) { check(`${id}: the quick check ends with the flight`, false, scene && scene.name); continue; }
  const place = await import(pathToFileURL(path.join(root, 'src/world/places', id + '.js')));
  const { GameMap } = await import('../../src/world/map.js');
  const { buildView } = await import('../../src/world/build.js');
  // (as the game builds it: for a world, its home window with the margin the game gives it)
  const meta = place.meta, out = buildView(place, null, 7, meta.world ? 64 : 0, false);
  const map = new GameMap({ meta, ...out }), heightAt = (x, z) => map.solidAt(x, z);
  const waterAt = (x, z) => { const k = Math.min(meta.n - 1, Math.max(0, Math.floor(z / map.cell))) * meta.n + Math.min(meta.n - 1, Math.max(0, Math.floor(x / map.cell))); return out.layers[k * 4 + 3]; };
  const p = new Player(), c = new FollowCamera(), d = new BenchDriver(), pilot = new FlightPilot(scene);
  // as the benchmark begins a segment: the jump there, the camera turned that way
  p.place(scene.at[0], heightAt(scene.at[0], scene.at[1]), scene.at[1], scene.yaw); c.yaw = scene.yaw; c.snap(p); c._fx = undefined; d.begin(scene);
  const top = Math.max(0, meta.seaLevel) + 1400, steps = {}, dt = 1 / 30;
  let lowest = 1e9, eyeLowest = 1e9, highest = 0, hoverPitch = 0, crossedMiddle = 1e9, maxDist = 0, landedAt = -1, end = null;
  for (let i = 0; i < scene.dur / dt; i++) {
    const t = i * dt;
    d.update(t, dt, p, c, t * 1000); pilot.drive(t, dt, d, p, c);
    steps[pilot.step] = (steps[pilot.step] || 0) + dt;
    const around = surroundings(heightAt, p, { water: waterAt(p.x, p.z), top });
    p.update(dt, d, c.yaw, around, c.pitch); p.stormWall(dt, meta.size);
    c.update(dt, d.lookDX, d.lookDY, p, 16 / 7, heightAt);
    d.take(); d.flyPressed = false;
    if (p.flying) lowest = Math.min(lowest, p.y - heightAt(p.x, p.z) - FLY.low); eyeLowest = Math.min(eyeLowest, c.y - heightAt(c.x, c.z));
    highest = Math.max(highest, p.flying ? p.altitude : 0); maxDist = Math.max(maxDist, c._d);
    if (pilot.step === 'hover') hoverPitch = Math.max(hoverPitch, c.pitch);
    crossedMiddle = Math.min(crossedMiddle, Math.hypot(p.x - meta.size / 2, p.z - meta.size / 2));
    if (landedAt < 0 && pilot.step === 'land' && p.onGround) landedAt = t;
  }
  end = { flying: p.flying, onGround: p.onGround, x: Math.round(p.x), z: Math.round(p.z) };
  const s = Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, r2(v)]));
  check(`${id}: the quick check keeps its scenes in order and ends with the flight (${others.length} before it)`, !others.includes(FLIGHT_NAME), others);
  check(`${id}: the flight takes off, climbs to about 300 m, crosses the middle, hovers looking steeply down, dives and lands within its ${scene.dur} s`,
    highest > 285 && highest < 340 && s.hover >= 4.9 && hoverPitch > 1.2 && s.dive > 3 && landedAt > 0 && !end.flying && end.onGround && crossedMiddle < 450,
    { steps: s, highest: r2(highest), hoverPitch: r2(hoverPitch), crossedMiddle: Math.round(crossedMiddle), landedAt: r2(landedAt), end });
  check(`${id}: ... flying, never below the ground (nor nearer than 0.6 m), the eye never under it, and the camera at most about 30 m back`, lowest >= -1e-6 && eyeLowest >= 0.29 && maxDist < 32, { lowest, eyeLowest, maxDist });
  console.log(`      ${id}: steps ${JSON.stringify(s)}, highest ${highest.toFixed(0)} m, landed at ${landedAt.toFixed(1)} s, at (${end.x}, ${end.z})`);
}

console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
