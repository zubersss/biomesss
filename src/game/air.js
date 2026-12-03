// The floor of the haze where the eye is. A place names the height at which its haze lies thickest (sky.hazeFloor),
// but in a world of mountains the land round the eye may lie a kilometre above that, and the haze would then be
// gone from every valley. So the floor is raised to the low ground round about: the height below which a fifth of
// the land within a few kilometres lies (read from the land as drawn, the coarse world beyond the window), followed
// slowly so that it never jumps. The valleys fill with haze, the ridges stand out of it, and flying on to other land
// the haze settles onto that land's own low ground.
const RINGS = [0, 1200, 2600, 4500], PER = 16;
export class HazeFloor {
  constructor() { this.floor = null; this._t = 0; this._h = new Float32Array(1 + (RINGS.length - 1) * PER); }
  // sky: the place's sky settings (hazeFloor read; hazeLow written: the floor the picture uses); heightAt(x, z): the
  // top of the land (window m); x, z: the eye
  update(sky, heightAt, x, z, dt) {
    this._t -= dt;
    if (this._t <= 0 || this.floor === null) {
      this._t = 0.5;
      const h = this._h; let n = 0;
      for (let r = 0; r < RINGS.length; r++) {
        const k = r === 0 ? 1 : PER;
        for (let i = 0; i < k; i++) { const a = (i + 0.5 * (r & 1)) / k * Math.PI * 2; h[n++] = heightAt(x + Math.cos(a) * RINGS[r], z + Math.sin(a) * RINGS[r]); }
      }
      h.sort();
      this.target = Math.max(sky.hazeFloor || 0, h[Math.floor(n * 0.2)]);
      if (this.floor === null) this.floor = this.target;
    }
    this.floor += (this.target - this.floor) * Math.min(1, dt * 0.25);
    sky.hazeLow = this.floor;
  }
}
