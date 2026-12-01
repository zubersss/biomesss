// Third-person camera: follows over the right shoulder, the right thumb turns it, and the middle of the picture
// is the aim. It stays above the ground and comes closer when something is in the way.
import { clamp, damp, lookAt, perspectiveZO, perspectiveNO, mul, invert, mat4 } from '../core/math.js';

export class FollowCamera {
  constructor() {
    this.yaw = 0; this.pitch = 0.22;          // pitch > 0 looks down at the player
    this.dist = 6.2; this.fov = 62 * Math.PI / 180;
    this.near = 0.25; this.far = 9000;
    this.x = 0; this.y = 0; this.z = 0;       // eye
    this.tx = 0; this.ty = 0; this.tz = 0;    // point looked at (a little above and right of the head)
    this.dx = 0; this.dy = 0; this.dz = -1;   // unit view direction
    this.view = mat4(); this.proj = mat4(); this.viewProj = mat4(); this.invViewProj = mat4();
    this.sens = 0.0052;                        // radians per CSS pixel of drag
    this.aim = { x: 0, y: 0, z: 0, hit: false, dist: 0 };
    this._d = this.dist;
    this.zeroToOne = true;                     // depth range of the graphics API
  }
  snap(player) { this.yaw = player.yaw; this._fx = player.x; this._fy = player.y; this._fz = player.z; }

  // heightAt(x, z): solid surface height, used to keep the eye out of the ground and to find the aim point.
  update(dt, lookDX, lookDY, player, aspect, heightAt) {
    this.yaw += lookDX * this.sens;
    this.pitch = clamp(this.pitch + lookDY * this.sens, -1.05, 1.25);
    // follow the player a little softly, so footsteps do not shake the picture
    if (this._fx === undefined) { this._fx = player.x; this._fy = player.y; this._fz = player.z; }
    this._fx = damp(this._fx, player.x, 18, dt); this._fz = damp(this._fz, player.z, 18, dt); this._fy = damp(this._fy, player.y, 9, dt);
    // (a shake, when the ground nearby is being crushed: the view trembles, the aim does not wander)
    const k = (this.shake || 0) * 0.014, jy = (Math.random() - 0.5) * k, jp = (Math.random() - 0.5) * k;
    const sy = Math.sin(this.yaw + jy), cy = Math.cos(this.yaw + jy), sp = Math.sin(this.pitch + jp), cp = Math.cos(this.pitch + jp);
    // forward (view direction), right
    const fx = sy * cp, fy = -sp, fz = -cy * cp, rx = cy, rz = sy;
    this.dx = fx; this.dy = fy; this.dz = fz;
    const shoulder = 0.55;
    this.tx = this._fx + rx * shoulder; this.ty = this._fy + 1.72; this.tz = this._fz + rz * shoulder;
    // pull the eye back as far as the ground allows
    let want = this.dist * (1 + Math.min(0.5, player.speed * 0.02));
    let free = want;
    for (let i = 1; i <= 8; i++) {
      const d = want * i / 8, ex = this.tx - fx * d, ey = this.ty - fy * d, ez = this.tz - fz * d;
      if (ey < heightAt(ex, ez) + 0.35) { free = Math.max(0.8, want * (i - 1) / 8); break; }
    }
    this._d = free < this._d ? free : damp(this._d, free, 4, dt);
    this.x = this.tx - fx * this._d; this.y = this.ty - fy * this._d; this.z = this.tz - fz * this._d;
    const floor = heightAt(this.x, this.z) + 0.3; if (this.y < floor) this.y = floor;
    lookAt(this.view, this.x, this.y, this.z, this.x + fx, this.y + fy, this.z + fz);
    if (this.zeroToOne) perspectiveZO(this.proj, this.fov, aspect, this.near, this.far, true);
    else perspectiveNO(this.proj, this.fov, aspect, this.near, this.far);
    mul(this.viewProj, this.proj, this.view);
    invert(this.invViewProj, this.viewProj);
    this._findAim(heightAt);
  }

  // Where the middle of the picture meets the ground (or a point in the air if it meets none).
  _findAim(heightAt) {
    const a = this.aim, ox = this.x, oy = this.y, oz = this.z, dx = this.dx, dy = this.dy, dz = this.dz;
    let t = this._d + 0.5, prev = t, step = 0.75;
    a.hit = false;
    for (let i = 0; i < 72 && t < 420; i++) {
      const h = heightAt(ox + dx * t, oz + dz * t);
      if (oy + dy * t < h) { // crossed the surface between prev and t: halve the gap a few times
        let lo = prev, hi = t;
        for (let k = 0; k < 6; k++) { const m = (lo + hi) * 0.5; if (oy + dy * m < heightAt(ox + dx * m, oz + dz * m)) hi = m; else lo = m; }
        t = hi; a.hit = true; break;
      }
      prev = t; t += step; step *= 1.07;
    }
    if (!a.hit) t = Math.min(t, 160);
    a.dist = t; a.x = ox + dx * t; a.y = oy + dy * t; a.z = oz + dz * t;
  }
}
