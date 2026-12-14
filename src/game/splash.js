// SPLASHES (from build 1064). Something that comes down into water makes a splash where it strikes: a villager or an
// animal the powers throw into a pond, the player plunging in from a jump or a flight. Until then it went in without
// a drop thrown up or a ring on the water. Two at a time are told to the simulation (U.splash, gpu/wgsl/sim.js): its
// particles throw up a crown of spray there, drops that fly up and out and fall back (PARTICLES, kind 14), and the
// fine ripples near the player are pushed down there, so a ring runs out over the water (FINE).
// A splash: x, z (m), how big 0..SPLASH.most (a grown villager striking at 12 m/s about 1), radius (m). It dies away
// over 1 / fade s: that long the spray is born and the water pushed.
export const SPLASH = { slots: 2, fade: 3, least: 3, most: 1.2 };
import { splashOf } from './wake.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// ?wake=0: the splash sized as until physics round F2 (and no wake drawn: painted.js)
export const WAKES = typeof location === 'undefined' || new URLSearchParams(location.search).get('wake') !== '0';

export class Splashes {
  constructor() { this.a = new Float32Array(SPLASH.slots * 4); }
  // something of `size` (a grown villager 1, a rabbit some 0.3, a bison some 1.6) struck water at (x, z) coming
  // down at `hit` m/s: in the slot of the fainter of the two
  add(x, z, hit, size) {
    if (!(hit > SPLASH.least) || !(size > 0) || !Number.isFinite(x) || !Number.isFinite(z)) return;
    const a = this.a; let k = 0;
    for (let j = 4; j < a.length; j += 4) if (a[j + 2] < a[k + 2]) k = j;
    a[k] = x; a[k + 1] = z;
    if (WAKES) { const sp = splashOf(hit, size); a[k + 2] = Math.min(SPLASH.most, sp.z); a[k + 3] = sp.R; return; }   // (game/wake.js)
    a[k + 2] = Math.min(SPLASH.most, clamp((hit - 2) / 10, 0.2, 1) * size);
    a[k + 3] = 0.5 + 0.6 * Math.sqrt(Math.min(size, 2));
  }
  step(dt) { const a = this.a; for (let k = 2; k < a.length; k += 4) a[k] = Math.max(0, a[k] - dt * SPLASH.fade); }
  // the window the world is held through moved by (dx, dz)
  shift(dx, dz) { const a = this.a; for (let k = 0; k < a.length; k += 4) { a[k] -= dx; a[k + 1] -= dz; } }
}
