// Third-person camera: follows over the right shoulder, the right thumb turns it, and the middle of the picture
// is the aim. It stays above the ground and the water, and comes closer when the land, the water or a tree's trunk is
// in the way.
// In flight it hangs further back and a little above, further the faster and the higher (8 m at a hover near the
// ground, about 30 m flying fast high up), so the land below fills the picture; it can look straight down.
import { clamp, damp, smoothstep, lookAt, perspectiveZO, perspectiveNO, mul, invert, mat4 } from '../core/math.js';
import { bendUnwarp } from './bendwarp.js';

const PITCH_DOWN = 1.25, PITCH_DOWN_FLYING = 1.55, PITCH_UP = -1.05;
// A tree's trunk behind the player, on foot: the eye comes in before it, eased at `ease` a second, once the line to
// the eye has been cut for `hold` s (a trunk the line only swings across, running through a wood, is let be), or at
// once where it stands within `look` m of the eye (it nears the eye over several frames: the eye is brought in as it
// does); and the eye is never left in the bark. As near as `near` m (over the shoulder, where a trunk stands right at
// the player's back; the land's least is 0.8 m, but there the eye would be in the bark).
export const TRUNK_EYE = { ease: 5, hold: 0.15, look: 2.5, near: 0.35 };
export const FAR_AIM = 12000;          // m: how far a far aim looks (see farAim)
// The view's shake is a rumble, not a buzz. Until build 1045 it was a new random turn every frame (up to 0.4 degrees at
// a shake of 1), and it lived only while the game asked for it: a slam, a giant bolt or a thrown gather landing asked
// for one frame, so the picture flicked once and stood still. Now what is asked for raises a level that dies away by
// `fade` a second (a blow is felt for half a second or so, and what goes on shaking, a gather held, holds it up), and the
// view turns by a smooth noise: a sway of 4-6 Hz and a tremor of 11-18 Hz, as the ground's own rumble would, sized by
// the level to the power `curve` (a faint tremor stays faint, a blow is a blow). `turn`: the most it turns, radians
// (about the old shake's size: its spread was 0.014 at a shake of 1).
export const QUAKE = { fade: 3.2, curve: 1.5, turn: 0.0125 };
// The two smooth noises at time t (s), each between -1 and 1: [yaw, pitch]. (Sums of waves whose rates share no
// common beat, so the pattern does not repeat in any time one would notice.)
export function quakeAt(t, out = [0, 0]) {
  const P = 6.2832;
  out[0] = 0.55 * Math.sin(P * 4.7 * t + 1.3) + 0.3 * Math.sin(P * 11.3 * t + 0.4) + 0.15 * Math.sin(P * 17.9 * t + 2.2);
  out[1] = 0.55 * Math.sin(P * 5.9 * t + 0.2) + 0.3 * Math.sin(P * 13.7 * t + 2.9) + 0.15 * Math.sin(P * 16.3 * t + 1.1);
  return out;
}

// The water's surface over a cell of the coarse report the simulation reads back about twice a second (gpu/sim.js
// coverWater: each cell's mean depth at four spots of it), for the eye; -Infinity where the cell is dry. It is the
// level surface that stands, over the solid ground at those four spots, as deep as they say on the whole: the lowest m
// of them under it, by (4 x depth + their sum) / m, the rest above it, dry. Exact for a level surface whatever the bed
// under it, a shore in the cell or not. (Until the review of round 3 it was the mean of the four plus the depth, and
// each dry spot of a bank added a quarter of its height over the water: over a river 8 m wide between banks 8 m high it
// stood 4 m over the river.) Over water running down a slope it is a mean level, off by no more than the depth there.
// (water: the depths, nw cells across, each k of the map's cells across; map: its cell (m) and solidAt(x, z))
const TAPS = new Float64Array(4);
export function coverWaterLevel(water, nw, k, map, x, z) {
  const cell = map.cell, c = k * cell, i = Math.max(0, Math.min(nw - 1, Math.floor(x / c))), j = Math.max(0, Math.min(nw - 1, Math.floor(z / c))), d = water[j * nw + i];
  if (!(d > 0.05)) return -Infinity;
  const a = (Math.floor(k / 4) + 0.5) * cell, b = a + Math.floor(k / 2) * cell, x0 = i * c, z0 = j * c, T = TAPS;
  T[0] = map.solidAt(x0 + a, z0 + a); T[1] = map.solidAt(x0 + b, z0 + a); T[2] = map.solidAt(x0 + a, z0 + b); T[3] = map.solidAt(x0 + b, z0 + b);
  T.sort();
  let sum = 0;
  for (let m = 1; m < 4; m++) { sum += T[m - 1]; const lv = (4 * d + sum) / m; if (lv <= T[m]) return lv; }
  return d + 0.25 * (sum + T[3]);
}

// The water's surface for the eye at (x, z) (main.js camera.waterAt): within 24 m of where the probe last looked under
// the player (probe: { level, x, z }; level -Infinity where it found no water), the level it found there (a frame or two
// old, and exact); elsewhere, and where it found none (the player on a bank, the eye swung out over the pond), the
// coarse level coverAt(x, z) gives (coverWaterLevel over the report read back; null: none).
export function eyeWaterLevel(probe, x, z, coverAt) {
  if (probe.level > -Infinity && Math.abs(x - probe.x) + Math.abs(z - probe.z) < 24) return probe.level;
  return coverAt ? coverAt(x, z) : -Infinity;
}

export class FollowCamera {
  constructor() {
    this.yaw = 0; this.pitch = 0.22;          // pitch > 0 looks down at the player
    this.dist = 6.2; this.fov = 62 * Math.PI / 180;
    this.near = 0.25; this.far = 9000;        // (the game sets it further for a world)
    this.x = 0; this.y = 0; this.z = 0;       // eye
    this.tx = 0; this.ty = 0; this.tz = 0;    // point looked at (a little above and right of the head)
    this.dx = 0; this.dy = 0; this.dz = -1;   // unit view direction
    this.view = mat4(); this.proj = mat4(); this.viewProj = mat4(); this.invViewProj = mat4();
    this.sens = 0.0052;                        // radians per CSS pixel of drag
    this.aim = { x: 0, y: 0, z: 0, hit: false, dist: 0 };
    this._d = this.dist;
    this.zeroToOne = true;                     // depth range of the graphics API
    this.fly = 0;                              // 0 walking .. 1 flying: eases between the two ways of following
    this.flyDist = 8;                          // how far back it hangs in flight, m
    this.altitude = 0;                         // height of the eye over the ground under it, m
    this._flying = false; this._level = 0;
    this._cut = 0;                             // how long a trunk has stood between the player and the eye, s
    this.fovScale = 1;                         // the field of view is multiplied by this (the Sword's steadier aim and punch)
    this.pull = 0;                             // and the eye pulled this much further back, m (the Sword's realm-II intent)
    // the aim reaches the land as far as the eye looks (up to FAR_AIM m), not the few hundred metres the powers use:
    // while the Space power is chosen (main.js), so that a bend can be cast to anywhere in sight
    this.farAim = false;
  }
  // The window moved through the world: the eye and what it looks at move with everything else.
  shift(dx, dz) {
    this.x -= dx; this.z -= dz; this.tx -= dx; this.tz -= dz; this.aim.x -= dx; this.aim.z -= dz;
    if (this._fx !== undefined) { this._fx -= dx; this._fz -= dz; }
  }
  snap(player) { this.yaw = player.yaw; this._fx = player.x; this._fy = player.y; this._fz = player.z; }
  // Carried through a doorway of space: turned by turn, the point it follows put where the doorway carries it (fx, fy,
  // fz); how far back it hangs, its pitch and its flight are kept, so the picture goes on as it was (the game calls
  // update(0, ...) right after, to rebuild the eye and the matrices for this frame).
  carry(turn, fx, fy, fz) { this.yaw += turn; this._fx = fx; this._fy = fy; this._fz = fz; }
  // A doorway of space just come out of (wallK: which, in the doorways' array `portals`; -1 none): the eye is not let
  // behind its plane (where it would look at the doorway's back) while it stands there; main.js sets and clears it.
  wallK = -1; portals = null;
  // The Space power's bend (game/bendwarp.js): the picture is bent round the player, so the ground the eye keeps clear
  // of and the ground the aim falls on are the ground as drawn (the aim is then given where that place truly is).
  // main.js sets bendP (a lane's numbers, or null) and bendAim (false while the bend is being cast: its own aim is
  // where the eye looks in the world unbent, or it would run away from the eye as the fold grows).
  bendP = null; bendAim = true; _bt = [0, 0];
  // The water's surface at a spot (m; -Infinity where there is none), or null (main.js sets it): the eye keeps above
  // it as it keeps above the ground, and comes closer rather than dip under it (no picture is drawn from under water).
  waterAt = null;
  // Trees' trunks (game/trunks.js), or null: the eye comes closer rather than look through one.
  trunks = null;

  // heightAt(x, z): solid surface height, used to keep the eye out of the ground and to find the aim point.
  update(dt, lookDX, lookDY, player, aspect, heightAt0) {
    const bent = this.bendP && this.bendP[7] > 0;
    this._hAt = heightAt0; this._bpx = player.x; this._bpz = player.z;
    this._bentH ??= (x, z) => { bendUnwarp(this.bendP, this._bpx, this._bpz, x, z, this._bt); return this._hAt(this._bt[0], this._bt[1]); };
    const heightAt = bent ? this._bentH : heightAt0;
    // (what the eye keeps above: the ground, or the water's surface over it)
    this._topF ??= (x, z) => { const h = this._hAt(x, z), w = this.waterAt(x, z); return w > h ? w : h; };
    this._topB ??= (x, z) => { bendUnwarp(this.bendP, this._bpx, this._bpz, x, z, this._bt); const ux = this._bt[0], uz = this._bt[1], h = this._hAt(ux, uz), w = this.waterAt(ux, uz); return w > h ? w : h; };
    const topAt = !this.waterAt ? heightAt : bent ? this._topB : this._topF;
    const flying = !!player.flying;
    // taking off, the camera comes up level behind the player for a second (unless the thumb is turning it), so that
    // the stick pushed then flies straight ahead and not back down to the ground
    if (flying && !this._flying && !(player.flyBlend >= 1)) this._level = 1;
    this._flying = flying;
    if (this._level > 0) { this._level = flying ? this._level - dt : 0; if (lookDX === 0 && lookDY === 0 && this.pitch > 0) this.pitch = damp(this.pitch, 0, 3, dt); else this._level = 0; }
    this.fly = clamp(this.fly + (flying ? dt : -dt) * 1.5, 0, 1);
    this.yaw += lookDX * this.sens;
    // in flight the camera can look straight down; once landed it eases back into the walking range
    const was = this.pitch;
    this.pitch = Math.max(PITCH_UP, this.pitch + lookDY * this.sens);
    if (flying) this.pitch = Math.min(this.pitch, PITCH_DOWN_FLYING);
    else if (this.pitch > PITCH_DOWN) this.pitch = was > PITCH_DOWN ? Math.max(PITCH_DOWN, Math.min(this.pitch, damp(was, PITCH_DOWN - 0.02, 3, dt))) : PITCH_DOWN;
    // follow the player a little softly, so footsteps do not shake the picture (in flight, more closely: at speed a
    // soft follow would trail far behind)
    if (this._fx === undefined) { this._fx = player.x; this._fy = player.y; this._fz = player.z; }
    const follow = 18 + 22 * this.fly;
    this._fx = damp(this._fx, player.x, follow, dt); this._fz = damp(this._fz, player.z, follow, dt); this._fy = damp(this._fy, player.y, 9 + 31 * this.fly, dt);
    // (a shake, when the ground nearby is being crushed: the view trembles; see QUAKE)
    const { jy, jp } = this._quakeStep(dt);
    const sy = Math.sin(this.yaw + jy), cy = Math.cos(this.yaw + jy), sp = Math.sin(this.pitch + jp), cp = Math.cos(this.pitch + jp);
    // forward (view direction), right
    const fx = sy * cp, fy = -sp, fz = -cy * cp, rx = cy, rz = sy;
    this.dx = fx; this.dy = fy; this.dz = fz;
    // in flight: further back the faster and the higher
    const speed = player.airSpeed === undefined ? player.speed : player.airSpeed;
    const far = clamp(0.55 * smoothstep(0, 300, player.altitude || 0) + 0.45 * clamp(speed / 60, 0, 1), 0, 1);
    this.flyDist = damp(this.flyDist, 8 + 22 * far, 1.5, dt);
    const back = this.dist + (this.flyDist - this.dist) * this.fly + (this.pull || 0);
    const shoulder = 0.55, lift = 0.12 * back * this.fly;      // (in flight the point looked at is raised: the eye is a little above)
    this.tx = this._fx + rx * shoulder; this.ty = this._fy + 1.72 + lift; this.tz = this._fz + rz * shoulder;
    // pull the eye back as far as the ground (and the water over it) allows
    let want = back * (1 + Math.min(0.5, player.speed * 0.02) * (1 - this.fly));
    let free = want;
    const steps = this.fly > 0 ? 16 : 8;
    for (let i = 1; i <= steps; i++) {
      const d = want * i / steps, ex = this.tx - fx * d, ey = this.ty - fy * d, ez = this.tz - fz * d;
      if (ey < topAt(ex, ez) + 0.35 + 0.4 * this.fly) { free = Math.max(0.8, want * (i - 1) / steps); break; }
    }
    // (and in front of the doorway just come out of: no further back than 0.3 m before its plane)
    if (this.wallK >= 0 && this.portals) {
      const p = this.portals, o = this.wallK * 4, nx = Math.sin(p[8 + this.wallK]), nz = -Math.cos(p[8 + this.wallK]);
      const st = (this.tx - p[o]) * nx + (this.tz - p[o + 1]) * nz, fn = fx * nx + fz * nz;
      if (fn > 1e-3) free = Math.min(free, Math.max(0.8, (st - 0.3) / fn));
    }
    let d = free < this._d ? free : damp(this._d, free, 4, dt);
    // (and no further back than a tree's trunk behind the player, kept 0.3 m off its bark: on foot only (in flight the
    // boom is 8-30 m long and the posts of a wood flown low over crossed it all the time, pumping the picture in and
    // out), and eased in, so a trunk the line swings across does not jerk the picture; but never left inside the
    // bark, from where all the picture is bark: there it comes in at once, as near as over the shoulder if it must
    // (the land lifts an eye it would be inside, a trunk does not). Not through a bend, which draws the trunks elsewhere)
    if (this.trunks && !bent && !flying && this.fly <= 0) {
      const E = TRUNK_EYE, t = this.trunks.lineFree(this.tx, this.ty, this.tz, -fx, -fy, -fz, free, 0.3);
      this._cut = t < free ? this._cut + dt : 0;
      if (t < free && (this._cut >= E.hold || t > this._d - E.look)) {
        const near = Math.max(E.near, t);
        if (d > near) d = Math.max(near, Math.min(d, damp(this._d, near, E.ease, dt)));
      }
      // (in the bark: in at once, to just before the trunk it is in)
      for (let k = 0; k < 12 && d > E.near && t < d && this.trunks.inBark(this.tx - fx * d, this.ty - fy * d, this.tz - fz * d, 0.15); k++) d = Math.max(E.near, t, d - 0.3);
    } else this._cut = 0;
    this._d = d;
    this.x = this.tx - fx * this._d; this.y = this.ty - fy * this._d; this.z = this.tz - fz * this._d;
    const ground = heightAt(this.x, this.z), floor = (topAt === heightAt ? ground : topAt(this.x, this.z)) + 0.3 + 0.4 * this.fly; if (this.y < floor) this.y = floor;
    this.altitude = this.y - ground;
    // (the camera's own up, so that looking straight down still has a way up in the picture)
    lookAt(this.view, this.x, this.y, this.z, this.x + fx, this.y + fy, this.z + fz, sy * sp, cp, -cy * sp);
    const fov = this.fov * (this.fovScale || 1);
    if (this.zeroToOne) perspectiveZO(this.proj, fov, aspect, this.near, this.far, true);
    else perspectiveNO(this.proj, fov, aspect, this.near, this.far);
    mul(this.viewProj, this.proj, this.view);
    invert(this.invViewProj, this.viewProj);
    this._findAim(bent && !this.bendAim ? heightAt0 : heightAt, flying ? this.altitude : 0);
    if (bent && this.bendAim) { const a = this.aim; bendUnwarp(this.bendP, player.x, player.z, a.x, a.z, this._bt); a.x = this._bt[0]; a.z = this._bt[1]; }
  }

  // The shake this frame (see QUAKE): the level, raised to what the game asks for and dying away, and the turn it
  // gives the view, yaw and pitch (radians; one object, rewritten).
  _quakeStep(dt) {
    const want = clamp(this.shake || 0, 0, 1.5);
    this.quake = Math.max(want, (this.quake || 0) * Math.exp(-QUAKE.fade * dt));
    if (this.quake < 1e-3) this.quake = 0;
    this._qt = (this._qt || 0) + dt;
    const o = this._qo || (this._qo = { jy: 0, jp: 0 }), n = quakeAt(this._qt, this._qn || (this._qn = [0, 0]));
    const k = QUAKE.turn * Math.pow(this.quake, QUAKE.curve);
    o.jy = n[0] * k; o.jp = n[1] * k;
    return o;
  }

  // Where the middle of the picture meets the ground (or a point in the air if it meets none). Flying high, it looks
  // further (high: the eye's height over the ground): from a few hundred metres up the ground below is still found.
  _findAim(heightAt, high = 0) {
    const a = this.aim, ox = this.x, oy = this.y, oz = this.z, dx = this.dx, dy = this.dy, dz = this.dz, far = this.farAim;
    // (far: steps growing to some 800 m by 12 km, found to under a metre by halving)
    const reach = far ? FAR_AIM : high > 0 ? Math.min(4000, high * 3 + 420) : 420, tries = far ? 150 : high > 0 ? 110 : 72, halve = far ? 11 : high > 0 ? 9 : 6;
    let t = this._d + 0.5, prev = t, step = 0.75;
    a.hit = false;
    for (let i = 0; i < tries && t < reach; i++) {
      const h = heightAt(ox + dx * t, oz + dz * t);
      if (oy + dy * t < h) { // crossed the surface between prev and t: halve the gap a few times
        let lo = prev, hi = t;
        for (let k = 0; k < halve; k++) { const m = (lo + hi) * 0.5; if (oy + dy * m < heightAt(ox + dx * m, oz + dz * m)) hi = m; else lo = m; }
        t = hi; a.hit = true; break;
      }
      prev = t; t += step; step *= 1.07;
    }
    // (meeting nothing: a point 160 m along the view; looking for a far aim, as far as it looked: a bend then runs as
    // far as the eye can see that way)
    if (!a.hit) t = far ? Math.min(t, reach) : Math.min(t, 160);
    a.dist = t; a.x = ox + dx * t; a.y = oy + dy * t; a.z = oz + dz * t;
  }
}
