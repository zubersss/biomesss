// The player's body: walks, runs, sprints, jumps, wades and swims over whatever the world currently is, and flies.
// It does not own the world: each frame it is told what is under and around it (the "surroundings",
// read back from the GPU fields a frame or two ago) and answers with where it now stands.
import { clamp, damp, smoothstep, wrapAngle } from '../core/math.js';
import { LIFT, SNOW, snowSink, snowStand, snowPace, snowJump } from './lift.js';
// How far a boot goes down into fresh snow, as a share of its depth: 1 - 350/500 (game/lift.js SNOW)
export const SNOW_SINK = SNOW.share;
import { WET, footMu, GRIP } from './wet.js';
const MV = [0, 0];                  // (the bend's answer for a move: one array, rewritten)

export const WALK = 1.9, RUN = 4.8, SPRINT = 8.0, JUMP = 5.4, G = 9.81;
// ?body=0: the body as it moved until build 1138 (each frame's step as it was: a jump's height changed with the frame
// rate, a fall stopped dead at 55 m/s, fast flight could pass through a thin ridge, a wall left the run in the legs;
// main.js: the floor sampled where the player stood a frame or more ago, and slopes blind to the Sword's cuts).
export const BODY = typeof location === 'undefined' || new URLSearchParams(location.search).get('body') !== '0';
// The air's grip on a falling body: k v|v| with k = g / 55^2, so a fall tends to 55 m/s (a person spread out in the air)
// instead of stopping dead there; a jump loses about one per cent of its height to it.
export const AIR_K = G / (55 * 55);
// The body against what stands in the way (a tree's trunk): this round, this tall (m).
export const BODY_R = 0.35, BODY_TALL = 1.8;

// Flying. The speed grows with the height above the ground, so the whole map can be crossed from high up.
export const FLY = {
  takeOff: 7.5,      // the leap up into flight, m/s (it slows to a hover about four metres up)
  boost: 1.6,        // the stick pushed to its rim (or sprint) flies this many times faster
  // the fly button pressed again in flight: fast flight, this many times faster (the owner, 2026-12-07: "let me have a
  // faster flight option where im 6x faster to do it I have to press the flight button again"), answering this many
  // times as hard; a third press lands
  fast: 6, fastAccel: 4,
  respond: 1.6,      // how quickly the flight answers the stick (the speed wanted is reached in a second or two)
  accel: 28,         // ... but never changing speed by more than this, m/s each second
  low: 0.6,          // the feet skim no lower than this over the ground, m
  climb: 4,          // a face flown into is slid up no more steeply than this (rise over run); a steeper one holds the flyer at its foot
  level: 0.05,       // the camera this close to level (radians) flies level, so holding a height is easy
  top: 1400,         // no higher than this, m (the game sets it for each map)
};
// Cruising speed at a height above the ground: 10 m/s near it, 25 at 100 m, 60 from 400 m up.
export function flySpeed(h) { h = Math.max(0, h); return h < 100 ? 10 + 0.15 * h : Math.min(60, 25 + (h - 100) * 35 / 300); }

export class Player {
  constructor() {
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.bentX = 0; this.bentZ = 0;
    this.yaw = 0;                 // facing, radians (0 looks toward -z)
    this.onGround = true;
    this.speed = 0;               // horizontal speed, m/s
    this.gait = 0;                // 0 idle, 1 walk, 2 run, 3 sprint
    this.inWater = 0;             // depth of water at the feet, m
    this.swimming = false;
    this.airTime = 0;
    this.stride = 0;              // distance walked, for footsteps and animation
    this.landed = 0;              // > 0 on the frame of landing: fall speed
    this.flying = false;          // in flight (the fly button): no gravity, the stick flies where the camera looks
    this.flyBlend = 0;            // 0..1: eases in over half a second after taking off and out after stopping (for the pose)
    this.fast = false;            // fast flight (the fly button pressed again in flight: FLY.fast)
    this.altitude = 0;            // height of the feet over the land or the water under them, m
    this.airSpeed = 0;            // speed in any direction, m/s (speed above is along the ground only)
    this.sink = 0;                // how far the feet are down in deep snow, m (game/lift.js snowStand)
  }
  place(x, y, z, yaw = 0) { this.x = x; this.y = y; this.z = z; this.vx = this.vy = this.vz = 0; this.yaw = yaw; this.onGround = true; this.flying = false; this.fast = false; this.altitude = 0; this._sx = x; this._sz = z; }

  // Takes off: a leap up into flight (from the ground, from the water, or in mid-air).
  takeOff() {
    this.flying = true; this.fast = false; this.onGround = false; this.swimming = false; this.airTime = 0;
    this.vy = Math.max(this.vy, FLY.takeOff);
  }
  // Stops flying: the player falls as from a jump, keeping the way they were going.
  stopFlying() { this.flying = false; this.fast = false; this.airTime = 0; }

  // input: { moveX, moveY, sprint, jumpPressed, jumpHeld, flyPressed, descend }     camYaw: direction the camera looks
  // camPitch: how far it looks down (radians; below 0 looks up). Only flying uses it.
  // around: { solid, water, windX, windZ, gravity, pullX, pullY, pullZ, ... }
  //   solid   height of the solid surface under the player (ground + sand + snow)
  //   water   depth of water there
  //   wind    m/s            gravity  multiple of normal gravity (1 normal, 0 weightless, negative lifts)
  //   pull    extra acceleration toward a gravity point, m/s2
  //   slopeX, slopeZ   how the ground rises toward +x and +z (rise over run)
  //   ice     thickness of ice underfoot, m
  //   flowX, flowZ     the water's current there, m/s (0 if not known)
  //   shockX, shockZ   the push of a ring of force running past: which way, by how hard (about 0..1; 0 if none)
  //   heightAt(x, z)   the solid surface anywhere (for flying: the ground under where the flight has just taken them)
  //   top     the highest a flyer may go, m
  //   bends   what bends space here (the powers: Powers.bendMove), or none
  //   airUp   the air's own vertical speed where the player is, m/s (rising on a windward slope, over warm ground or a
  //           fire, sinking under heavy rain: game/lift.js airUp; main.js works it out for the player's height)
  //   snow    depth of snow underfoot, m: deep snow gives under the feet (game/lift.js snowSink)
  //   tread   the deepest print under the feet, m: trodden snow gives no more (the fine stage's probe lane)
  //   wet     how wet the ground underfoot is, 0..1: wet ground is slick (game/wet.js footMu)
  // A frame's move, as the Space power's bends carry it (around.bends: the powers, see Powers.bendMove; none: as it is)
  // (bentX, bentZ: how much further than its own move the bends carried this frame's, m: the folk near by go with it)
  // (vy0: the upward speed at the start of the step. Moved by the mean of the two, a body under steady gravity follows
  // its arc exactly at any frame rate: by the end speed alone, a jump came out 6 per cent low at 30 fps, 17 at 10)
  _move(around, dt, vy0 = this.vy) {
    let mx = this.vx * dt, mz = this.vz * dt;
    this.bentX = 0; this.bentZ = 0;
    if (around.bends) { const o = around.bends.bendMove(this.x, this.z, mx, mz, MV); this.bentX = o[0] - mx; this.bentZ = o[1] - mz; mx = o[0]; mz = o[1]; }
    this.x += mx; this.y += (BODY ? 0.5 * (vy0 + this.vy) : this.vy) * dt; this.z += mz;
  }
  // Pushed out of a wall (a house, a cut's side) by (ox, oz): the way into it is lost too, so the legs stop running
  // into it and the body slides along it.
  hitWall(ox, oz) {
    if (!BODY) return;
    const l = Math.hypot(ox, oz); if (l < 1e-6) return;
    const nx = ox / l, nz = oz / l, into = this.vx * nx + this.vz * nz;
    if (into < 0) { this.vx -= nx * into; this.vz -= nz * into; this.speed = Math.hypot(this.vx, this.vz); }
  }
  // Trees' trunks in the way (game/trunks.js; the game calls this after update): the way gone this frame, from where
  // update found the player, is stopped where it first meets a trunk and slid along it, and the way into it is lost as
  // at a wall, so the player stops at a trunk and slides round it, however long the frame's step (a sprint at 10 fps,
  // fast flight low over a wood). A move the bends of space carried is not a straight way: only where it ends is
  // looked at. Flying high over the trees (40 m up) there are none to look for.
  bump(trunks) {
    const way = this._sx !== undefined && !this.bentX && !this.bentZ, fx = way ? this._sx : this.x, fz = way ? this._sz : this.z;
    this._sx = this.x; this._sz = this.z;
    if (!trunks || (this.flying && this.altitude > 40)) return false;
    if (!trunks.pushOut(this.x, this.y, this.z, BODY_R, BODY_TALL, fx, fz)) return false;
    const p = trunks.push; this.x += p[0]; this.z += p[1]; this.hitWall(p[0], p[1]);
    this._sx = this.x; this._sz = this.z;
    return true;
  }
  update(dt, input, camYaw, around, camPitch = 0) {
    this._sx = this.x; this._sz = this.z;       // (where this frame's move starts: see bump)
    // (the fly button: take off; in flight, fast flight; in fast flight, land)
    if (input.flyPressed) { if (!this.flying) this.takeOff(); else if (!this.fast) this.fast = true; else this.stopFlying(); }
    this.flyBlend = clamp(this.flyBlend + (this.flying ? dt : -dt) * 2, 0, 1);
    this.windX = around.windX || 0; this.windZ = around.windZ || 0;    // (the air round them: the robe is blown by it, gpu/figure.js Robe)
    if (this.flying) { this._fly(dt, input, camYaw, camPitch, around); return; }
    const mag = Math.min(1, Math.hypot(input.moveX, input.moveY));
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    // stick forward = away from the camera
    let wx = input.moveX * cos + input.moveY * sin, wz = input.moveX * sin - input.moveY * cos;
    const wl = Math.hypot(wx, wz) || 1; wx /= wl; wz /= wl;

    // (water over the feet, from where the feet are: in deep snow they are down in it, which is not water)
    this.inWater = Math.max(0, around.solid + around.water - (this.y + this.sink));
    this.swimming = around.water > 1.25 && this.y < around.solid + around.water - 1.0;
    // (deep snow: the feet go down into it, and walking and jumping out of it is heavy going: game/lift.js)
    // (the depth the feet stand at, and the work of breaking new snow, which sets the pace and the jump)
    const sink = this.swimming ? 0 : snowSink(around.snow || 0, around.tread || 0);
    const stand = this.swimming ? 0 : snowStand(around.snow || 0, around.tread || 0);
    this.sink = stand;
    let top = mag < 0.02 ? 0 : input.sprint ? SPRINT : mag < 0.55 ? WALK * (mag / 0.55) : WALK + (RUN - WALK) * ((mag - 0.55) / 0.38);
    top = Math.min(top, input.sprint ? SPRINT : RUN);
    if (around.water > 0.25) top *= clamp(1.05 - around.water * 0.55, 0.3, 1);          // wading is slow
    if (this.swimming) top = Math.min(top, 1.7);
    // deep snow is heavy going (at knee depth about half speed); soft sand gives underfoot going uphill
    if (this.onGround && !this.swimming) {
      const snow = around.snow || 0, sand = around.sand || 0;
      if (LIFT) top *= snowPace(sink);
      else if (snow > 0.05) top /= 1 + 1.4 * Math.min(snow, 0.8);
      if (sand > 0.2) { const uphill = Math.max(0, wx * (around.slopeX || 0) + wz * (around.slopeZ || 0)); top *= 1 - Math.min(0.45, uphill * 1.2); }
    }
    this.gait = top < 0.1 ? 0 : top <= WALK + 0.01 ? 1 : top <= RUN + 0.01 ? 2 : 3;

    // a strong sideways pull of gravity takes the feet from under the player
    // ... and there is little grip on ice
    // ... and less on wet ground: the push a foot can make before it slips goes with the friction, mu g, so the rate the
    // body takes up the speed it wants goes as mu wet over mu dry (game/wet.js footMu: 0.9 dry, 0.35 on soaked grass and
    // mud; dry ground as it always was)
    const slick = WET && this.onGround && !(around.ice > 0.04) ? footMu(around.wet || 0) / GRIP.dry : 1;
    const grip = (this.onGround ? (around.ice > 0.04 ? 1.4 : 11 * slick) : this.swimming ? 3 : 1.6) / (1 + Math.hypot(around.pullX, around.pullZ) * 0.2);
    // a current carries whoever stands in it: hardly at the ankles, more the deeper, all of it swimming. The player
    // walks or swims against it as on ground that moves (a drag toward the current, never a jump), and still water
    // slows no more than wading does
    const carry = this.inWater > 0.1 ? (this.swimming ? 1 : 0.7 * clamp((this.inWater - 0.1) / 1.1, 0, 1)) : 0;
    const fx = carry * (around.flowX || 0), fz = carry * (around.flowZ || 0);
    this.vx = damp(this.vx, wx * top + fx, grip, dt); this.vz = damp(this.vz, wz * top + fz, grip, dt);

    // too steep to stand on (rock faces: sand never lies this steep): no way up, and a slide down
    const gx = around.slopeX || 0, gz = around.slopeZ || 0, steep = Math.hypot(gx, gz);
    if (this.onGround && steep > 1.05 && !this.swimming) {
      const ux = gx / steep, uz = gz / steep, up = this.vx * ux + this.vz * uz;
      if (up > 0) { this.vx -= ux * up; this.vz -= uz * up; }
      const slide = Math.min(1, (steep - 1.05) * 2) * 30 * dt;
      this.vx -= ux * slide; this.vz -= uz * slide;
    }
    // wind pushes: hardly at all in a breeze, hard in a storm, and much more when off the ground
    const rx = around.windX - this.vx, rz = around.windZ - this.vz, rs = Math.hypot(rx, rz);
    const drag = (this.onGround ? 0.012 + 0.03 * clamp((rs - 18) / 22, 0, 1) : 0.06) * rs;
    this.vx += rx * drag * dt; this.vz += rz * drag * dt;
    // a ring of force running past shoves the player away from where it began; a strong one lifts them off their
    // feet a little, so the shove is not lost at once to the grip of the ground
    const shx = around.shockX || 0, shz = around.shockZ || 0, sh = Math.hypot(shx, shz);
    if (sh > 0) {
      this.vx += shx * 20 * dt; this.vz += shz * 20 * dt;
      if (this.onGround && sh > 0.25 && !this.swimming) { this.vy = Math.max(this.vy, 3 * Math.min(sh, 1)); this.onGround = false; }
    }
    // a gravity point pulls sideways too
    this.vx += around.pullX * dt; this.vz += around.pullZ * dt;

    const g = G * around.gravity;
    if (input.jumpPressed && (this.onGround || this.swimming)) { this.vy = JUMP * (this.onGround ? snowJump(sink) : 1); this.onGround = false; }
    const vy0 = this.vy;
    this.vy += (-g + around.pullY) * dt;
    // (the air's grip on a body in the air: exact for the step, v / (1 + k|v| dt), so no frame rate can overshoot it;
    // against the air's own rise or fall (airUp), not against still air: a fall into rising air is slowed the more)
    if (BODY && !this.onGround && !this.swimming) { const up = around.airUp || 0, r = this.vy - up; this.vy = up + r / (1 + AIR_K * Math.abs(r) * dt); }
    if (this.swimming) { // float toward the surface
      const surface = around.solid + around.water - 1.15;
      this.vy = damp(this.vy, (surface - this.y) * 4, 6, dt);
    }
    this.vy = clamp(this.vy, -55, 40);

    this._move(around, dt, vy0);
    this.landed = 0;
    // (around.floorAt: the floor wherever the move has ended, main.js; else the one under where it began)
    // (deep snow: the body stands down in it, game/lift.js snowSink)
    const floor = (BODY && around.floorAt ? around.floorAt(this.x, this.z) : around.solid) - stand;
    if (this.y <= floor) {
      if (!this.onGround && this.vy < -2) this.landed = -this.vy;
      this.y = floor; if (this.vy < 0) this.vy = 0; this.onGround = true; this.airTime = 0;
    } else if (this.y > floor + 0.08 || this.vy > 0.5) {
      // walking down a slope keeps the feet on the ground
      if (this.onGround && this.vy <= 0 && this.y - floor < 0.45 && g > 2) { this.y = floor; this.vy = 0; }
      else { this.onGround = false; this.airTime += dt; }
    }
    this.speed = Math.hypot(this.vx, this.vz);
    if (this.speed > 0.3) { const want = Math.atan2(this.vx, -this.vz); this.yaw += wrapAngle(want - this.yaw) * Math.min(1, dt * 10); }
    if (this.onGround) this.stride += this.speed * dt;
    this.altitude = Math.max(0, this.y - floor - Math.max(0, around.water)); this.airSpeed = Math.hypot(this.vx, this.vy, this.vz);
  }

  // Flying: no gravity. Forward on the stick flies the way the camera looks, up or down with it (look down and push
  // to dive, look up to climb); sideways goes sideways, level. The jump button held rises straight up (on a keyboard
  // Space rises, Shift or C sinks). Let go of everything and the flight slows to a hover. The ground cannot be flown
  // into (the flight slides along it), nor the sky above `top`. Water flown into ends the flight in a swim.
  // What pushes a walker pushes a flyer more: a strong wind carries them off, the powers' gravity lifts, crushes and
  // draws them in (near the ground: high above it the powers' gravity does not reach).
  _fly(dt, input, camYaw, camPitch, around) {
    this.sink = 0;
    const solidHere = around.heightAt ? around.heightAt(this.x, this.z) : around.solid;
    const water = Math.max(0, around.water || 0);
    const h = this.y - solidHere - water, cruise = flySpeed(h);
    const top = around.top === undefined ? FLY.top : around.top;
    // the way the camera looks (a little either side of level counts as level)
    const p = Math.sign(camPitch) * Math.max(0, Math.abs(camPitch) - FLY.level);
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw), sp = Math.sin(p), cp = Math.cos(p);
    const fx = sy * cp, fy = -sp, fz = -cy * cp, rx = cy, rz = sy;
    const mx = clamp(input.moveX || 0, -1, 1), my = clamp(input.moveY || 0, -1, 1), mag = Math.hypot(mx, my), k = mag > 1 ? 1 / mag : 1;
    const fast = this.fast ? FLY.fast : 1;
    const go = cruise * (input.sprint ? FLY.boost : 1) * k * fast;
    let wx = (my * fx + mx * rx) * go, wy = my * fy * go, wz = (my * fz + mx * rz) * go;
    const climb = Math.max(5, 0.6 * cruise);
    if (input.jumpHeld) wy += climb;
    if (input.descend) wy -= climb;
    // near the top the climb eases off
    wy = Math.min(wy, (top - this.y) * 1.5);
    // the wind carries a flyer: hardly in a breeze, more than half its speed in a storm. The air's rise and fall
    // (airUp: up a windward slope, over warm ground, sinking under heavy rain) carries them the same way, by the same
    // share of the whole air's speed
    const up = around.airUp || 0;
    const wind = Math.hypot(around.windX, around.windZ, up), carried = Math.min(0.6, wind * 0.015);
    wx += around.windX * carried; wy += up * carried; wz += around.windZ * carried;
    // the flight answers smoothly, and never with a jolt
    const a = 1 - Math.exp(-FLY.respond * dt);
    let ax = (wx - this.vx) * a, ay = (wy - this.vy) * a, az = (wz - this.vz) * a;
    const al = Math.hypot(ax, ay, az), lim = FLY.accel * (this.fast ? FLY.fastAccel : 1) * dt;
    if (al > lim) { ax *= lim / al; ay *= lim / al; az *= lim / al; }
    this.vx += ax; this.vy += ay; this.vz += az;
    // the powers' gravity (beyond the ordinary pull, which a flyer does not feel), a gravity point's pull sideways,
    // and a ring of force running past. They act near the ground: in full up to 30 m over it, not at all from 60 m
    // (a lift has given out by 28 m already)
    const near = 1 - smoothstep(30, 60, h);
    this.vx += (around.pullX + 20 * (around.shockX || 0)) * near * dt; this.vz += (around.pullZ + 20 * (around.shockZ || 0)) * near * dt;
    this.vy += (-G * (around.gravity - 1) + around.pullY) * near * dt;
    const vh = 150 * fast, vv = 120 * Math.sqrt(fast);
    this.vx = clamp(this.vx, -vh, vh); this.vy = clamp(this.vy, -vv, vv); this.vz = clamp(this.vz, -vh, vh);

    const x0 = this.x, y0 = this.y, z0 = this.z;
    this._move(around, dt);
    // (the whole way flown this frame, not only where it ends: at fast flight's speeds a frame's move is tens of metres,
    // and a thin ridge or a spire between its ends was flown through, or the end landing inside a cliff lifted the flyer
    // to its top in one frame. Looked at every 1.5 m, end included: where the way goes under land that rises gently it
    // is lifted over it; at a face rising more than one and a half times as steeply as the way along it the flyer goes
    // no further than the first look inside it, lifted onto it there, and what of their speed went into it is turned
    // along it. Up to FLY.climb steep, a frame's move shorter than one look (under 45 m/s) is therefore as it always was:
    // flown level into a cliff the flyer creeps up its face, holding jump climbs it fast, flown down into it they stay at
    // its foot. A cliff lifts the flyer no more in a frame than it would at 45 m/s, and a sheer wall holds them)
    if (BODY && around.heightAt) {
      const dx = this.x - x0, dz = this.z - z0, d = Math.hypot(dx, dz);
      if (d > 1e-4) {
        const n = Math.min(64, Math.ceil(d / 1.5)), y1 = this.y, step = d / n;
        let lift = 0, py = y0, pf = around.heightAt(x0, z0) + FLY.low;
        for (let i = 1; i <= n; i++) {
          const t = i / n, sx = x0 + dx * t, sz = z0 + dz * t, f = around.heightAt(sx, sz) + FLY.low;
          const sy = y0 + (y1 - y0) * t + lift;
          if (sy < f) {
            const s = (f - Math.max(py, pf)) / step;
            if (s > 1.5) {
              // onto the face at that look if it rises no more steeply than FLY.climb; a steeper one holds the flyer at
              // its foot, rising up it no faster than that (and by whatever they climbed themselves)
              const most = FLY.climb * step;
              if (f - sy <= most) { this.x = sx; this.z = sz; this.y = f; }
              else { this.x = x0 + dx * (i - 1) / n; this.z = z0 + dz * (i - 1) / n; this.y = Math.max(sy, pf) + most; }
              const ux = dx / d, uz = dz / d, nl = Math.hypot(s, 1), nx = -s * ux / nl, ny = 1 / nl, nz = -s * uz / nl;
              const into = this.vx * nx + this.vy * ny + this.vz * nz;
              if (into < 0) { this.vx -= into * nx; this.vy -= into * ny; this.vz -= into * nz; }
              lift = -1; break;
            }
            lift += f - sy;
          }
          py = y0 + (y1 - y0) * t + lift; pf = f;
        }
        if (lift > 0) this.y = y1 + lift;
      }
    }
    // skim the ground: what would take the flyer into it is taken off, so a slope flown into is slid up or along
    const solid = around.heightAt ? around.heightAt(this.x, this.z) : around.solid, floor = solid + FLY.low;
    if (this.y < floor) {
      this.y = floor;
      let gx = around.slopeX || 0, gz = around.slopeZ || 0;
      if (around.heightAt) { gx = (around.heightAt(this.x + 0.7, this.z) - around.heightAt(this.x - 0.7, this.z)) / 1.4; gz = (around.heightAt(this.x, this.z + 0.7) - around.heightAt(this.x, this.z - 0.7)) / 1.4; }
      const nl = Math.hypot(gx, 1, gz), nx = -gx / nl, ny = 1 / nl, nz = -gz / nl;
      const into = this.vx * nx + this.vy * ny + this.vz * nz;
      if (into < 0) { this.vx -= into * nx; this.vy -= into * ny; this.vz -= into * nz; }
    }
    if (this.y > top) { this.y = top; if (this.vy > 0) this.vy = 0; }
    this.onGround = false; this.landed = 0; this.airTime = 0; this.gait = 0; this.inWater = 0; this.swimming = false;
    this.speed = Math.hypot(this.vx, this.vz); this.airSpeed = Math.hypot(this.vx, this.vy, this.vz);
    this.altitude = Math.max(0, this.y - solid - water);
    // facing: the way the flight goes; at a hover, the way the camera looks
    const want = this.speed > 2 ? Math.atan2(this.vx, -this.vz) : camYaw;
    this.yaw += wrapAngle(want - this.yaw) * Math.min(1, dt * (this.speed > 2 ? 6 : 2));
    // flown down into water (not rising out of it): a swim
    if (water > 0.3 && this.y < around.solid + water - 0.25 && this.vy < 0.5) this.stopFlying();
  }

  // The rim of the map is a wall of storm: within `zone` metres of the edge the air closes in and the wind there pushes
  // back toward the middle, harder the further out. A flyer meets it head on: the air thickens against flying
  // outward, so even at full speed they are stopped short of the edge. Returns how far into the storm the player
  // is, 0..1.
  // (lo, hi: the square the player is kept in, [x0, z0] to [x1, z1]; a plain number: 0 to it each way)
  stormWall(dt, size, zone = 150, lo = null) {
    const x0 = lo ? lo[0] : 0, z0 = lo ? lo[1] : 0, x1 = lo ? lo[2] : size, z1 = lo ? lo[3] : size;
    const rim = Math.min(this.x - x0, this.z - z0, x1 - this.x, z1 - this.z), edge = Math.max(0, Math.min(1, 1 - rim / zone));
    if (edge > 0) {
      const cx = (x0 + x1) / 2 - this.x, cz = (z0 + z1) / 2 - this.z, cl = Math.hypot(cx, cz) || 1, push = edge * edge * 150 * dt;
      this.vx += cx / cl * push; this.vz += cz / cl * push;
      if (this.flying) {
        const out = -(this.vx * cx + this.vz * cz) / cl;
        if (out > 0) { const cut = out * (1 - Math.exp(-4 * edge * dt)); this.vx += cx / cl * cut; this.vz += cz / cl * cut; }
      }
      this.x = Math.max(x0 + 6, Math.min(x1 - 6, this.x)); this.z = Math.max(z0 + 6, Math.min(z1 - 6, this.z));
      if (this.flying) {
        if ((this.x <= x0 + 6 && this.vx < 0) || (this.x >= x1 - 6 && this.vx > 0)) this.vx = 0;
        if ((this.z <= z0 + 6 && this.vz < 0) || (this.z >= z1 - 6 && this.vz > 0)) this.vz = 0;
      }
    }
    return edge;
  }
}
