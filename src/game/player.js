// The player's body: walks, runs, sprints, jumps, wades and swims over whatever the world currently is.
// It does not own the world: each frame it is told what is under and around it (the "surroundings",
// read back from the GPU fields a frame or two ago) and answers with where it now stands.
import { clamp, damp, wrapAngle } from '../core/math.js';

export const WALK = 1.9, RUN = 4.8, SPRINT = 8.0, JUMP = 5.4, G = 9.81;

export class Player {
  constructor() {
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0;                 // facing, radians (0 looks toward -z)
    this.onGround = true;
    this.speed = 0;               // horizontal speed, m/s
    this.gait = 0;                // 0 idle, 1 walk, 2 run, 3 sprint
    this.inWater = 0;             // depth of water at the feet, m
    this.swimming = false;
    this.airTime = 0;
    this.stride = 0;              // distance walked, for footsteps and animation
    this.landed = 0;              // > 0 on the frame of landing: fall speed
  }
  place(x, y, z, yaw = 0) { this.x = x; this.y = y; this.z = z; this.vx = this.vy = this.vz = 0; this.yaw = yaw; this.onGround = true; }

  // input: { moveX, moveY, sprint, jumpPressed }     camYaw: direction the camera looks
  // around: { solid, water, windX, windZ, gravity, pullX, pullY, pullZ, ... }
  //   solid   height of the solid surface under the player (ground + sand + snow)
  //   water   depth of water there
  //   wind    m/s            gravity  multiple of normal gravity (1 normal, 0 weightless, negative lifts)
  //   pull    extra acceleration toward a gravity point, m/s2
  //   slopeX, slopeZ   how the ground rises toward +x and +z (rise over run)
  //   ice     thickness of ice underfoot, m
  //   flowX, flowZ     the water's current there, m/s (0 if not known)
  //   shockX, shockZ   the push of a ring of force running past: which way, by how hard (about 0..1; 0 if none)
  update(dt, input, camYaw, around) {
    const mag = Math.min(1, Math.hypot(input.moveX, input.moveY));
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    // stick forward = away from the camera
    let wx = input.moveX * cos + input.moveY * sin, wz = input.moveX * sin - input.moveY * cos;
    const wl = Math.hypot(wx, wz) || 1; wx /= wl; wz /= wl;

    this.inWater = Math.max(0, around.solid + around.water - this.y);
    this.swimming = around.water > 1.25 && this.y < around.solid + around.water - 1.0;
    let top = mag < 0.02 ? 0 : input.sprint ? SPRINT : mag < 0.55 ? WALK * (mag / 0.55) : WALK + (RUN - WALK) * ((mag - 0.55) / 0.38);
    top = Math.min(top, input.sprint ? SPRINT : RUN);
    if (around.water > 0.25) top *= clamp(1.05 - around.water * 0.55, 0.3, 1);          // wading is slow
    if (this.swimming) top = Math.min(top, 1.7);
    // deep snow is heavy going (at knee depth about half speed); soft sand gives underfoot going uphill
    if (this.onGround && !this.swimming) {
      const snow = around.snow || 0, sand = around.sand || 0;
      if (snow > 0.05) top /= 1 + 1.4 * Math.min(snow, 0.8);
      if (sand > 0.2) { const uphill = Math.max(0, wx * (around.slopeX || 0) + wz * (around.slopeZ || 0)); top *= 1 - Math.min(0.45, uphill * 1.2); }
    }
    this.gait = top < 0.1 ? 0 : top <= WALK + 0.01 ? 1 : top <= RUN + 0.01 ? 2 : 3;

    // a strong sideways pull of gravity takes the feet from under the player
    // ... and there is little grip on ice
    const grip = (this.onGround ? (around.ice > 0.04 ? 1.4 : 11) : this.swimming ? 3 : 1.6) / (1 + Math.hypot(around.pullX, around.pullZ) * 0.2);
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
    if (input.jumpPressed && (this.onGround || this.swimming)) { this.vy = JUMP; this.onGround = false; }
    this.vy += (-g + around.pullY) * dt;
    if (this.swimming) { // float toward the surface
      const surface = around.solid + around.water - 1.15;
      this.vy = damp(this.vy, (surface - this.y) * 4, 6, dt);
    }
    this.vy = clamp(this.vy, -55, 40);

    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    this.landed = 0;
    const floor = around.solid;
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
  }
}
