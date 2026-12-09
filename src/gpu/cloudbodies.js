// The clouds as BODIES (2026-12-06, the owner on build 885: "a lot more particle physics like 10x I want them to
// interact with the wind if pushed against or pulled with I want gravity to gather them and turn them into a dark
// thunder cloud"; record: notes/clouds-small.md, step B).
//
// A cloud a force reaches is taken off its cell of the weather's grid (gpu/cloudseeds.js) and becomes a body with a
// place and a speed of its own: the wind pushes it, a whirl spins it round and ropes it down, the Gather pulls it in
// and down, the black hole swallows it, a Slam throws it out. It coasts and slows when the force stops, stands where
// it came to rest for a while (drifting with the sky, as every cloud does), then thins out, while the weather grows a
// new cloud in the cell it left. Clouds the Gather brings together merge into ONE: the thunderhead (this.head), which
// grows wider, taller, heavier and darker with every cloud it takes.
//
// The bodies are the seeds' own numbers (x, z, r, h, s, base, flat, lump: the same eight), kept after the grid's
// seeds in the same array and the same GPU buffer; the seed map's shader looks at them besides the nine cells round
// a spot (wgsl/cloudbody.js), only as many as there are: none on an idle frame. The cloud volume follows the seed
// map fast while any of them moves (`quick`), so real cloud is where the body is within about a second.
// Stepped on the CPU: a few dozen bodies, a handful of forces.
import { SEED_GRID, SEED_CELL, SEED_PERIOD, SEED_COUNT, SEED_FLOATS, FREE_MAX } from './cloudseeds.js';

// A force, FORCE_FLOATS numbers: kind, x, z (WORLD metres), r (its own radius, m), k (how strong, 0..1 and a little
// over), dx, dz (the way it blows, a unit), m (the Gather's might 0..1; the black hole's height over the clouds' base, m).
export const FORCE_FLOATS = 8, FORCE_MAX = 10;
export const F_STREAM = 1, F_WHIRL = 2, F_GATHER = 3, F_HOLE = 4, F_BURST = 5, F_PRESS = 6, F_LIFT = 7, F_CHARGE = 8;
// (and: water poured into them, ice, bent time (m: its mode, 0 slow, 1 fast, 2 rewound, 3 stopped), a Sword's cut (x, z
// its start, dx, dz its way, r its length, m its half width; k 1 while the cut is fresh))
export const F_WET = 9, F_COLD = 10, F_TIME = 11, F_CUT = 12;
// (and heat under them (k how hot 0..1), and the player's own body flying through them (dx, dz the way it flies, k its
// speed over 40 m/s, m its speed, m/s))
export const F_HEAT = 13, F_BODY = 14;
// HOW FAR, HOW HARD (the owner on build 946: the clouds "aren't reacting as well as I like to the powers while also
// reacting where they only need to be"). Until build 946 every force took hold of the clouds hundreds of metres round
// it whatever its size (a stream 150 m and more, a whirl 350, a Slam 300, bent time 300, a storm 250: a power 10 m
// wide stirred the whole sky round it, a little), and moved them gently. Now each takes hold of the clouds over its
// own circle and a margin (`margin` m, the least `least` m), and moves them hard: the speeds below.
export const REACH = { margin: 30, least: 40 };
// The thunderhead, ONE cloud of all the Gather has brought in (the owner, 2026-12-06 19:15: "it should gather better
// and closer ... gathering clouds with gravity till it becomes a ball of water"). Its radius and height by how many
// clouds it holds (n; a fair cloud is 1): first + per * sqrt(n) (radius) or per * n (height), never over the last;
// full weight (darkest) at `heavy` clouds. Kept small: at 430 m wide and 800 m tall (until build 903) one stood over
// the whole near sky, which went white; at 560 m wide and 420 m tall (a first try, never published) it still filled the sky
// from the ground, and a few clouds in it were too few to darken it. Now a dozen clouds make a dark tower some 250 m
// across.
// A STORM FIRST (the owner on build 950: "the clouds I gather should first make a storm cloud since im gathering them
// before becoming a waterball holding it is what makes it"): what the Gather brings together brews as a storm cloud,
// dark, raining out of its base and throwing lightning (game/cloudpush.js), whatever it holds: its storminess comes
// with the seconds it is held, full in `dark` s (or with what it holds: full at half a cloud over `heavy`), and it
// stands so for at least `brew` s. Only then does holding on make the ball: once it has `least` clouds and the
// Gather has had nothing new for `idle` seconds, or once it has `full` clouds, or once it has been held `wait`
// seconds, whatever still comes (the clouds of a wide ring went on streaming in for half a minute and more: it never
// became a ball while the owner held on), the Gather held on squeezes it (over `squeeze` seconds)
// into a dark ball a third as wide; squeezed all the way it is a ball of water, handed to the game (`formed`, which
// game/cloudpush.js hands the powers: game/waterball.js): held at the aim, sent flying, or let go back into clouds
// (expand). (Until build 905 it dropped by itself and burst on the land.) Let go before then it swells back, and
// lives on as the storm cloud it was. A tower now, taller than it is wide, up to `h[2]` m.
// (Until build 950: { r: [70, 16, 150], h: [80, 12, 240], heavy: 6, least: 1, idle: 1.2, full: 12, wait: 5,
// squeeze: 3 }, no `dark` nor `brew`: it was squeezed as soon as nothing new had come for 1.2 s, a ball within about
// 4 s, and a gather of fewer than four clouds was never dark enough to rain or strike.)
// (brew 5, idle 1.2 and squeeze 3.5 until build 1016: with three to five clouds gathered the ball was made by about
// 8.5 s, while the cloud was still filling, and from 800 m it never stood as a storm: a thin white tower at 3 s of
// holding, at 11 s only a small ball hard to see (round 2's reviewers; the investigator "gravity and clouds", round 3).
// Now the storm stands dark for some 8 s and holding on makes the ball by about 12 s.)
export const HEAD = { r: [80, 18, 180], h: [150, 30, 420], heavy: 3, dark: 2.5, least: 1, idle: 2.5, full: 12, brew: 8, wait: 11, squeeze: 4 };
// How stormy the thunderhead is, 0..1 (dark, raining, striking): by the seconds it has been held, or by what it holds.
const headK = H => Math.max(clamp((H.n - 0.5) / HEAD.heavy, 0, 1), ss(0, HEAD.dark, H.age || 0));
// A ball of water let go turns back into clouds (the owner: "expand back into clouds"): `most` at most, each as much
// water as its share, flung out from where it was at `speed` m/s.
export const EXPAND = { most: 8, speed: 42 };
// The wind pulls clouds apart (the owner: "I want to be able to pull the clouds apart with wind"): a strong stream
// tears a cloud it carries wider than `least` m into two that fly apart (each with half its water: a radius 0.72 of
// it), at most once in `every` seconds a cloud, down to `least`.
export const TEAR = { least: 80, every: 1.1, push: 22 };
// And a cloud driven fast sheds puffs of itself, which trail behind it and thin out: cloud as stuff, not as solid
// lumps (the owner: "a lot more particle style physics"). Over `speed` m/s it sheds one every `every` seconds, a
// `size` of its radius (never under `least` m), losing `loss` of its own radius each; they keep `drag` of its speed
// and live `life` seconds, then thin away over `thin`. At most `most` at once, and only while `room` slots are left for
// whole clouds.
export const PUFF = { speed: 22, every: 1.0, size: 0.32, least: 32, loss: 0.02, drag: 0.45, life: 6, most: 14, room: 10, thin: 2.5 };
// Lightning poured into clouds (a storm held over them, F_CHARGE) charges them: they darken and tower as they take it
// (to full in `take` seconds), and keep it for `keep` seconds after; a charged cloud is a storm cloud of its own
// (heavy: dark grey through; it flashes and rains: game/cloudpush.js).
export const CHARGE = { take: 4, keep: 90 };
// Water poured into clouds swells them, grey and heavy (full in `take` s; kept `keep` s after); ice freezes them into
// flat still sheets (full in `take` s; kept `keep` s after); each lets go over `fade` s. Water draws them gently
// together toward where it falls besides (at `draw[0]` of their distance a second, at most `draw[1]` m/s), so they
// bunch into one denser, darker heap there, and a soaked one rains and flashes (game/cloudpush.js RAIN_CLOUD): the
// owner on build 950, "where the water touches the clouds should be much more denser and interactive though but only
// at the places I initiate with" (its reach stays its own circle and a margin, REACH). (take 3 and no draw until
// build 950: a cloud swelled a quarter wider and half as heavy again, grey, and never rained.)
export const WET = { take: 1.5, keep: 60, fade: 20, draw: [0.3, 8] }, ICE = { take: 2.5, keep: 60, fade: 20 };
// The player's own body flying through a cloud (F_BODY; the owner on build 946: the clouds should react "through
// touch"). On build 950 the owner: "they dont keep a consistent shape whenever im flying around them they change shape
// by themselves not the natural changing of clouds keep that always this just changes rapidly like a glitch". Until
// then every cloud whose middle stood within 30 m and half its radius of the flight's track, at ANY height from 35 to
// 280 m over the ground, was taken and shoved aside at 0.6 times the flying speed with no limit (150 to 400 m/s in fast
// flight: a cloud flung 150 to 380 m), dragged along at 0.3 times it, split, and shed puffs (a CPU run of build 950's
// own code: a cloud 142 m wide, flown through at 40 m/s, moved 145 m and came apart into 3 halves and 8 puffs; on the
// rig, flying 35 m OVER a cloud's top changed a fifth of it in 2 s). Now only a cloud the flyer is really in: at its
// height (from `below` m under its base to `above` m over its top) and within its width at that height; shoved by
// `side` and dragged by `drag` times the flying speed, that speed counted to `most` m/s at most and less for a big
// cloud (a cloud `big` m wide and wider takes it at big / its radius, down to `least` of it); split in two only flown
// straight through its middle (faster than `split` m/s), once, the halves parting at `push` m/s (the wind's tear
// throws them apart at TEAR.push); and no puffs (they come from the winds).
export const FLYER = { below: 20, above: 25, most: 40, side: 0.35, drag: 0.15, big: 125, least: 0.4, split: 22, push: 8 };
// Heat under a cloud (F_HEAT) boils it up (the owner on build 950: "when I raise a cloud with heat it should still form
// a natural cloud shape not a direct line going up"). Until then it lifted the cloud's base 110 m and drew it 1.84
// times as tall and 0.825 times as narrow (with `tall`, as a whirl's rope): a heap 300 m tall and 150 m in radius stood
// as a spire 550 m tall and 175 m wide over its neighbours, and the volume carried cloud on up the fire's updraft over
// its top into a pole (CLOUD_BODY). Now it grows as a cumulus does over a fire: its base where it was (`lift` m at the
// most), `wide` and `tall` more of its radius and height at full heat (`most`: the share a full heat gives), never
// taller than `top` m unless it was already, growing over `grow` s (tau) and settling back over `fall` s once the heat
// is gone.
export const BOIL = { lift: 20, most: 0.7, wide: 0.3, tall: 1.1, top: 560, grow: 3, fall: 20 };
// The Gather (gravity) reaches a little past its ring (the owner on build 950: "unless its something powerful like
// gravity then some clouds a little bit further away can also be pulled in not the whole map just a little bit"):
// `share` of the ring's radius and `plus` m more, at most `most` m more (a ring of 100 m reaches 165 m, one of 300 m
// 415 m, the widest, 480 m, 640 m), pulling there at `pull` of its pull, less and less out to that edge. (Until
// build 950 it took the clouds inside its ring and no others; the black hole reaches further, as it did.)
export const GATHER_OUT = { share: 0.25, plus: 40, most: 200, pull: 0.45 };
// How long a body left alone coasts (s to a third of its speed), how long it then stands before it thins out (s),
// how long the thinning takes (s), and how long the cloud volume goes on following fast after the last motion (s).
const COAST = 2.2, STAND = 75, THIN = 9, QUICK = 3;
// Where the volume follows fast: round each body that moved in the last QUICK seconds, `margin` m past its radius
// and `ahead` seconds of its speed, gathered into at most two circles (HOT; their middles in the drifting frame, m),
// none wider than `most` m. Until build 950 it followed fast EVERYWHERE while any body moved: a power on one cloud,
// or the flyer touching one, set every cloud of the 6 km box relaxing to its seed's smooth shape in 0.6 s instead of
// 18 to 70 s (the investigator "stable" on build 950: an untouched cloud 2.5 km from the one moving changed a twentieth
// of its cells in half a second), the clouds "changing shape by themselves". A circle round a cloud a power pulls DOWN
// (the Gather, a tornado's rope, a Slam, a Crush, a black hole drawing it lower: its height under its own level, or
// held there) also lets the clouds there come down under the floor (FLOOR_PULLED, wgsl/cloudbody.js: "unless I pull
// the clouds down"); one round a cloud the wind, heat or the flyer moves does not (hotP). (Until the review of this
// round every power's circle let the floor down: heat boiling a heap up let the clouds round it sink to 61 m over the
// dunes on the rig, and its underside dropped over their crests and rose again as the circle came and went.)
export const HOT = { margin: 150, ahead: 3, most: 5000 };
// A cloud only the flyer has moved (FLYER) drifts back to the cell it left once it stands still, over `glide` s (tau),
// and is the grid's own cloud again within `home` m of it: it does not stand 75 s and thin out, leaving its cell empty
// for minutes, as a cloud the powers have moved does.
const GLIDE = { tau: 15, home: 6 };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mod = (a, m) => a - Math.floor(a / m) * m;
const wrap = d => d - SEED_PERIOD * Math.round(d / SEED_PERIOD);

// How far from its middle (or its line) a force takes hold of clouds, m.
export function reachOf(F, o) {
  const kind = F[o], r = F[o + 3], k = F[o + 4], own = Math.max(r + REACH.margin, REACH.least);
  if (kind === F_STREAM) return Math.max(1.2 * r, REACH.least);
  if (kind === F_WHIRL) return clamp(1.4 * r + REACH.margin, REACH.least, 900);
  if (kind === F_GATHER) { const ring = Math.max(r, 60); return ring + Math.min(GATHER_OUT.share * ring + GATHER_OUT.plus, GATHER_OUT.most); }      // (its ring, game/powers.js SKY_GATHER, and a little more)
  if (kind === F_HOLE) return 300 + 1100 * k;
  if (kind === F_BURST) return Math.max(1.3 * r + REACH.margin, REACH.least);
  if (kind === F_CHARGE) return clamp(r + REACH.margin, 80, 1800);
  if (kind === F_WET || kind === F_COLD || kind === F_TIME || kind === F_HEAT) return clamp(own, REACH.least, 1500);
  if (kind === F_CUT) return F[o + 7] + 60;
  if (kind === F_BODY) return r;
  return own;
}
// How far down its way a stream carries what it has taken hold of, m (no further than a few times its own width).
const streamLen = (k, r) => Math.min(250 + 550 * Math.min(k, 1), 3 * r + 60);
// How far from a cloud's middle the flyer takes hold of it (FLYER), m, at the flyer's height y over the layer's base
// (NaN: not known, as in the tests: every height), the cloud's base b (against the layer's), height h and radius r;
// rc the flyer's own reach (BODY_CLOUD.r), k the share of the radius (0.5 to take it, 0.6 to push it). 0: the flyer
// is under or over it. The cloud is a dome (the seed map's): its width at a height falls as a circle's does.
export function flyReach(y, b, h, r, rc, k) {
  if (!(y === y)) return rc + k * r;
  const u = (y - b) / Math.max(h, 1);
  if (y < b - FLYER.below || y > b + h + FLYER.above) return 0;
  return rc + k * r * Math.sqrt(Math.max(0, 1 - Math.min(Math.max(u, 0), 1) ** 2));
}

export class CloudBodies {
  constructor(seeds) {
    this.seeds = seeds; seeds.bodies = this;
    const N = FREE_MAX, f = () => new Float32Array(N);
    this.n = 0;                       // bodies now (their numbers: seeds.data from SEED_COUNT on)
    this.home = new Int32Array(N);    // the cell each left (-1: none, the thunderhead)
    this.vx = f(); this.vz = f();     // its speed against the drifting sky, m/s
    this.y = f();                     // how far it has been moved up (+) or down (-) from its own base, m
    this.r0 = f(); this.h0 = f(); this.s0 = f(); this.b0 = f();     // as it was when it was taken off its cell
    this.rest = f(); this.out = f();  // seconds standing still; how far thinned out, 0..1
    this.tall = f();                  // how far drawn out upward or downward (a rope, a spout), 0..1
    this.boil = f();                  // how far heat under it has boiled it up into a tower (BOIL), 0..1
    this.fw = f(); this.shed = f();   // how firmly a force holds it this step 0..1; the wisps it sheds a second (cloudwisps.js)
    this.ch = f(); this.chT = f();    // its charge (a storm cloud: CHARGE) 0..1; seconds since it was last charged
    this.torn = f();                  // seconds since the wind last tore it (TEAR)
    this.wet = f(); this.wetT = f(); this.ice = f(); this.iceT = f(); this.fl0 = f();
    this.onlyF = new Uint8Array(N);   // 1 while only the flyer has moved it (FLYER, GLIDE)
    this.splitF = new Uint8Array(N);  // 1 once the flyer has split it (or it is a half of one the flyer split): not again
    this.hot = new Float32Array(8);   // the two circles where the volume follows fast: x, z (drifting frame), radius (m), seconds left (HOT)
    this.hotP = new Float32Array(2);  // and the seconds each still holds a cloud a power pulls down: there the clouds' floor comes down (HOT)
    this.life = f(); this.shedT = f(); this.isP = new Uint8Array(N);   // a puff's seconds left (0: a whole cloud); seconds since a cloud last shed one   // swollen with water, frozen 0..1; seconds since; its own flatness
    this.formed = [];                 // the thunderhead squeezed into a ball of water this step: { x, z (WORLD m), n } (game/cloudpush.js empties it)
    this.ballHeld = false;            // a ball of water is held at the Gather's point (game/cloudpush.js): what it brings in swells that
    this.fed = 0;                     // clouds brought in to it since game/cloudpush.js last looked (a fair cloud is 1)
    this.quick = 0;                   // seconds the volume is still to follow fast
    this.driftV = null;               // the sky's drift, m/s (the engine's: bent time moves a body against it)
    this.flyY = NaN;                  // the flyer's height over the layer's base, m (the engine's; NaN: not known)
    this.moved = false;               // any body's numbers changed this step (the engine sends them)
    // the thunderhead: on, its slot, how many clouds it holds (a fair cloud is 1), where (drifting frame), whether
    // the Gather still holds it, the seconds it has left once let go and how long that was at the start
    this.head = { on: false, k: -1, n: 0, x: 0, z: 0, held: false, left: 0, T: 0, took: 0, idle: 0, sq: 0 };
    this._fx = new Float32Array(FORCE_MAX); this._fz = new Float32Array(FORCE_MAX); this._rc = new Float32Array(FORCE_MAX);
  }
  reset() {
    const sd = this.seeds;
    for (let k = 0; k < this.n; k++) if (this.home[k] >= 0) sd.freed[this.home[k]] = 0;
    sd.data.fill(0, SEED_COUNT * SEED_FLOATS); this.n = 0; sd.nFree = 0; this.quick = 0; this.moved = true; this.hot.fill(0); this.hotP.fill(0);
    const H = this.head; H.on = false; H.k = -1; H.n = 0; H.held = false; H.left = 0; H.sq = 0; this.formed.length = 0; this.fed = 0;
  }

  // Takes the cloud of cell q off the grid: a body from now on. Its slot, or -1 (no cloud there, or no room).
  wake(q) {
    const sd = this.seeds, d = sd.data, o = q * SEED_FLOATS;
    if (sd.freed[q] || d[o + 4] < 0.3 || d[o + 6] > 0.5) return -1;
    if (this.n >= FREE_MAX) { this._makeRoom(); return -1; }
    const k = this.n++, f = (SEED_COUNT + k) * SEED_FLOATS;
    for (let i = 0; i < SEED_FLOATS; i++) d[f + i] = d[o + i];
    this.home[k] = q; this.vx[k] = 0; this.vz[k] = 0; this.y[k] = 0; this.tall[k] = 0; this.boil[k] = 0; this.fw[k] = 0; this.shed[k] = 0; this.ch[k] = 0; this.chT[k] = 0; this.torn[k] = 0; this.wet[k] = 0; this.wetT[k] = 0; this.ice[k] = 0; this.iceT[k] = 0; this.fl0[k] = d[o + 6]; this.life[k] = 0; this.shedT[k] = 0; this.isP[k] = 0; this.onlyF[k] = 0; this.splitF[k] = 0;
    this.r0[k] = d[o + 2]; this.h0[k] = d[o + 3]; this.s0[k] = Math.min(d[o + 4], 1); this.b0[k] = d[o + 5]; this.rest[k] = 0; this.out[k] = 0;
    sd.freed[q] = k + 1; d[o + 4] = 0; sd.touch(q); sd.nFree = this.n; this.moved = true;
    return k;
  }
  // (the list is full: the body that has stood longest goes fast, and its slot is free a moment later)
  _makeRoom() {
    let best = -1, t = 2;
    for (let k = 0; k < this.n; k++) if (k !== this.head.k && this.out[k] < 0.7 && this.rest[k] > t) { t = this.rest[k]; best = k; }
    if (best >= 0) this.out[best] = 0.7;
  }
  // A body goes: the cell it left stands empty for some minutes (as a burnt one does), then the weather's own cloud
  // grows there. The last body takes its slot.
  _remove(k, heat = true) {
    const sd = this.seeds, d = sd.data, q = this.home[k], last = this.n - 1, H = this.head, f0 = (SEED_COUNT + k) * SEED_FLOATS;
    // (the volume follows fast where it was: its cloud goes)
    if (heat) this._heat(d[f0], d[f0 + 1], d[f0 + 2] + HOT.margin, this.y[k] < -2);
    if (q >= 0) { sd.freed[q] = 0; sd.emptied(q); }
    if (H.k === k) { H.on = false; H.k = -1; H.n = 0; H.held = false; H.left = 0; H.sq = 0; }
    if (k !== last) {
      const a = (SEED_COUNT + k) * SEED_FLOATS, b = (SEED_COUNT + last) * SEED_FLOATS;
      for (let i = 0; i < SEED_FLOATS; i++) d[a + i] = d[b + i];
      this.home[k] = this.home[last]; this.vx[k] = this.vx[last]; this.vz[k] = this.vz[last]; this.y[k] = this.y[last]; this.tall[k] = this.tall[last]; this.boil[k] = this.boil[last]; this.fw[k] = this.fw[last]; this.shed[k] = this.shed[last];
      this.ch[k] = this.ch[last]; this.chT[k] = this.chT[last]; this.torn[k] = this.torn[last];
      this.wet[k] = this.wet[last]; this.wetT[k] = this.wetT[last]; this.ice[k] = this.ice[last]; this.iceT[k] = this.iceT[last]; this.fl0[k] = this.fl0[last]; this.life[k] = this.life[last]; this.shedT[k] = this.shedT[last]; this.isP[k] = this.isP[last]; this.onlyF[k] = this.onlyF[last]; this.splitF[k] = this.splitF[last];
      this.r0[k] = this.r0[last]; this.h0[k] = this.h0[last]; this.s0[k] = this.s0[last]; this.b0[k] = this.b0[last]; this.rest[k] = this.rest[last]; this.out[k] = this.out[last];
      if (this.home[k] >= 0) sd.freed[this.home[k]] = k + 1;
      if (H.k === last) H.k = k;
    }
    d.fill(0, (SEED_COUNT + last) * SEED_FLOATS, (SEED_COUNT + last + 1) * SEED_FLOATS);
    this.n = last; sd.nFree = last; this.moved = true;
  }

  // One step. F: nF forces (see FORCE_FLOATS; world metres). The seeds' drift is the sky's own motion: the bodies'
  // places are kept in the drifting frame, as the seeds' are, so a body left alone drifts with the rest of the sky.
  step(dt, F, nF) {
    const sd = this.seeds, d = sd.data, G = SEED_GRID, C = SEED_CELL, H = this.head;
    this.moved = false;
    // (the circles cool by the seconds that pass either way: under rewound time the step's are under 0, and they
    // grew instead, holding the volume fast and the floor down for as long again once the rewind ended)
    this._cool(Math.abs(dt));
    if (!nF && !this.n) { this.quick = this._hotLeft(); return; }
    if (dt > 0.1) dt = 0.1;
    // ---- the clouds each force reaches leave the grid
    let gather = -1;
    for (let i = 0; i < nF; i++) {
      const o = i * FORCE_FLOATS, kind = F[o], fx = mod(F[o + 1] - sd.drift[0], SEED_PERIOD), fz = mod(F[o + 2] - sd.drift[1], SEED_PERIOD), rc = reachOf(F, o);
      this._fx[i] = fx; this._fz[i] = fz; this._rc[i] = rc;
      if (kind === F_GATHER && gather < 0) gather = i;
      const L = kind === F_STREAM ? streamLen(F[o + 4], F[o + 3]) : kind === F_CUT ? F[o + 3] : 0, ex = fx + F[o + 5] * L, ez = fz + F[o + 6] * L;
      if (kind === F_CUT && !(F[o + 4] > 0)) continue;      // (an old cut takes no more clouds)
      const i0 = Math.floor((Math.min(fx, ex) - rc - C) / C), i1 = Math.floor((Math.max(fx, ex) + rc + C) / C), j0 = Math.floor((Math.min(fz, ez) - rc - C) / C), j1 = Math.floor((Math.max(fz, ez) + rc + C) / C);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 1600) continue;
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        const q = mod(j, G) * G + mod(ii, G), s = q * SEED_FLOATS;
        if (sd.freed[q] || d[s + 4] < 0.3) continue;
        const bx = wrap(d[s] - fx), bz = wrap(d[s + 1] - fz);
        const t = L > 0 ? clamp(bx * F[o + 5] + bz * F[o + 6], 0, L) : 0;
        // (the flyer takes only a cloud it is in: at its height and inside its width there, FLYER)
        const reach = kind === F_BODY ? flyReach(this.flyY, d[s + 5], d[s + 3], d[s + 2], rc, 0.5) : rc + 0.5 * d[s + 2];
        if (Math.hypot(bx - F[o + 5] * t, bz - F[o + 6] * t) < reach) { const k = this.wake(q); if (k >= 0) this.onlyF[k] = kind === F_BODY ? 1 : 0; }
      }
    }
    // ---- the thunderhead: it stands at the Gather's point while that is held, and has a life of its own after
    if (gather >= 0) {
      const gx = this._fx[gather], gz = this._fz[gather];
      if (H.on) { const a = 1 - Math.exp(-dt * 2); H.x = mod(H.x + wrap(gx - H.x) * a, SEED_PERIOD); H.z = mod(H.z + wrap(gz - H.z) * a, SEED_PERIOD); H.held = true; H.left = 0; }
    } else if (H.on && H.held) { H.held = false; H.T = H.left = clamp(25 + 3 * H.n, 30, 110); }
    // ---- each body: pushed, carried, coasting, standing, thinning
    let any = false, glide = false;
    this._puffs = 0; for (let k = 0; k < this.n; k++) this._puffs += this.isP[k];
    for (let k = this.n - 1; k >= 0; k--) {
      if (k === H.k) continue;
      const f = (SEED_COUNT + k) * SEED_FLOATS, r0 = this.r0[k];
      let x = d[f], z = d[f + 1], vx = this.vx[k], vz = this.vz[k], tx = 0, tz = 0, w = 0, wB = 0, yT = 0, yw = 0, tallT = 0, boilT = 0, eat = 0, gone = false, chg = 0, tearG = 0, tux = 0, tuz = 0, wt = 0, ic = 0, tf = 1, back = false, cut = false, cutB = false, cux = 0, cuz = 0;
      for (let i = 0; i < nF; i++) {
        const o = i * FORCE_FLOATS, kind = F[o], r = F[o + 3], kk = F[o + 4], rc = this._rc[i];
        const bx = wrap(x - this._fx[i]), bz = wrap(z - this._fz[i]), dist = Math.hypot(bx, bz), nx = dist > 1 ? bx / dist : 1, nz = dist > 1 ? bz / dist : 0;
        if (kind === F_STREAM) {
          // a stream: what stands in it, and down its way from it, is carried along
          const L = streamLen(kk, r), t = clamp(bx * F[o + 5] + bz * F[o + 6], 0, L), dd = Math.hypot(bx - F[o + 5] * t, bz - F[o + 6] * t);
          const g = (1 - ss(0.55, 1, dd / (rc + 0.5 * r0))) * (1 - 0.6 * ss(0.5 * L, L, t));
          if (g > 0) { const V = 45 + 90 * Math.min(kk, 1.2); tx += F[o + 5] * V * g; tz += F[o + 6] * V * g; w += g; if (kk >= 0.6 && g * kk > tearG) { tearG = g * kk; tux = F[o + 5]; tuz = F[o + 6]; } }
        } else if (kind === F_WHIRL) {
          // a whirl: round it, and in to a ring; a tornado (over 1) ropes the cloud down to the ground besides
          const g = 1 - ss(0.6, 1, dist / (rc + 0.5 * r0));
          if (g > 0) {
            const ring = clamp(1.3 * r, 60, 320), Vt = (35 + 55 * Math.min(kk, 1.4)) * Math.min(1, dist / ring), Vr = clamp((ring - dist) * 0.5, -45, 25);
            tx += (-nz * Vt + nx * Vr) * g; tz += (nx * Vt + nz * Vr) * g; w += g;
            const rope = ss(1.0, 1.3, kk) * (1 - ss(1.2 * ring, 2.6 * ring, dist));
            if (rope > 0) { yT -= 60 * rope; yw += rope; tallT = Math.max(tallT, rope); }
          }
        } else if (kind === F_GATHER) {
          // the Gather: in to its point, and down; what arrives is the thunderhead's (in full inside its ring, a little
          // past it at GATHER_OUT.pull and less, out to its reach)
          const ring = Math.max(r, 60), g = Math.max(1 - ss(0.75, 1, dist / (ring + 0.5 * r0)), GATHER_OUT.pull * (1 - ss(ring, rc + 0.5 * r0, dist)));
          if (g > 0) {
            const V = Math.min(dist * 1.5, 20 + 50 * kk + 30 * F[o + 7]);
            tx -= nx * V * g; tz -= nz * V * g; w += g; yT -= 28 * kk * g; yw += g;
            if (dist < 60 + 0.3 * (H.on ? d[(SEED_COUNT + H.k) * SEED_FLOATS + 2] : 0) && kk > 0.25) eat = 1;
          }
        } else if (kind === F_HOLE) {
          // the black hole: round and in, drawn out toward its height, and gone in its heart
          const g = 1 - ss(0.7, 1, dist / (rc + 0.5 * r0));
          if (g > 0) {
            const V = Math.min(dist, 30 + 60 * kk), Vt = 34 * kk * Math.min(1, dist / 200);
            tx += (-nz * Vt - nx * V) * g; tz += (nx * Vt - nz * V) * g; w += g;
            const near = 1 - ss(0.15, 0.6, dist / rc);
            yT += clamp(F[o + 7], -60, 500) * near; yw += near; tallT = Math.max(tallT, near);
            if (dist < 110) { this.out[k] = Math.max(this.out[k], 0.7); }
          }
        } else if (kind === F_BURST || kind === F_PRESS) {
          // a Slam, a Crush: outward and down
          const g = 1 - ss(0.5, 1, dist / (rc + 0.5 * r0));
          if (g > 0) { const V = (kind === F_BURST ? 110 : 50) * kk; tx += nx * V * g; tz += nz * V * g; w += g; yT -= 55 * kk * g; yw += g; }
        } else if (kind === F_CHARGE) {
          // lightning poured in (a storm held over them): drawn slowly together under it, and charged
          const g = 1 - ss(0.6, 1, dist / (rc + 0.5 * r0));
          if (g > 0) { const V = Math.min(dist * 0.3, 8 * kk); tx -= nx * V * g; tz -= nz * V * g; w += g; chg = Math.max(chg, Math.min(kk, 1) * g); }
        } else if (kind === F_WET || kind === F_COLD) {
          // water poured in: it swells, and is drawn gently in toward where the water falls (WET.draw); ice: it freezes
          // still (no pull, a brake)
          const g = 1 - ss(0.6, 1, dist / (rc + 0.5 * r0));
          if (g > 0) {
            if (kind === F_WET) { wt = Math.max(wt, Math.min(kk, 1) * g); const V = Math.min(dist * WET.draw[0], WET.draw[1] * Math.min(kk, 1)); tx -= nx * V * g; tz -= nz * V * g; w += g; }
            else { ic = Math.max(ic, Math.min(kk, 1) * g); w += g; }
          }
        } else if (kind === F_TIME) {
          // bent time: the cloud's own clock (stopped, slowed, hurried); rewound, it goes back to its place
          const g = 1 - ss(0.6, 1, dist / (rc + 0.5 * r0)), m = Math.round(F[o + 7]);
          if (g > 0) { if (m === 3) tf = Math.min(tf, 1 - 0.98 * g); else if (m === 0) tf = Math.min(tf, 1 - Math.min(kk, 0.95) * g); else if (m === 1) tf = Math.max(tf, 1 + Math.min(kk, 11) * g); else if (g > 0.5) back = true; }
        } else if (kind === F_CUT) {
          // a Sword's cut through it: two halves either side of the line
          const L = F[o + 3], t = clamp(bx * F[o + 5] + bz * F[o + 6], 0, L), dd = Math.hypot(bx - F[o + 5] * t, bz - F[o + 6] * t);
          if (kk > 0 && dd < 0.6 * r0 + F[o + 7]) { cut = true; cux = F[o + 5]; cuz = F[o + 6]; }
        } else if (kind === F_LIFT) {
          const g = 1 - ss(0.5, 1, dist / (rc + 0.5 * r0));
          if (g > 0) { tx += nx * 8 * kk * g + vx * g; tz += nz * 8 * kk * g + vz * g; w += g; yT += 240 * kk * g; yw += g; tallT = Math.max(tallT, 0.6 * kk * g); }
        } else if (kind === F_HEAT) {
          // heat under it: the hot air rises through it, so it boils up into a tower (BOIL), drawn in a little at its
          // foot, its base hardly raised (and the heat burns it through from below: its mark, gpu/engine.js _cloudEdits)
          const g = 1 - ss(0.5, 1, dist / (rc + 0.5 * r0));
          if (g > 0) { tx -= nx * 6 * kk * g; tz -= nz * 6 * kk * g; w += 0.5 * g; yT += BOIL.lift * kk * g; yw += g; boilT = Math.max(boilT, BOIL.most * kk * g); }
        } else if (kind === F_BODY) {
          // the player flying through it (only when in it: FLYER): shoved gently aside, off the line of flight, and
          // dragged a little along it; fast and straight through its middle, it splits in two along that line
          const ux = F[o + 5], uz = F[o + 6], sp = F[o + 7], along = bx * ux + bz * uz, sx = bx - ux * along, sz = bz - uz * along, sd2 = Math.hypot(sx, sz);
          const ins = flyReach(this.flyY, d[f + 5], d[f + 3], r0, rc, 0.6);
          const g = ins > 0 ? 1 - ss(0.4, 1, dist / ins) : 0;
          if (g > 0) {
            const sc = Math.min(sp, FLYER.most) * clamp(FLYER.big / Math.max(r0, 1), FLYER.least, 1);
            const px = sd2 > 1 ? sx / sd2 : -uz, pz = sd2 > 1 ? sz / sd2 : ux, V = FLYER.side * sc;
            tx += (px * V + ux * FLYER.drag * sc) * g; tz += (pz * V + uz * FLYER.drag * sc) * g; w += g; wB += g;
            if (sp > FLYER.split && dist < 0.5 * ins) { cutB = true; cux = ux; cuz = uz; }
          }
        }
      }
      if (eat && this.out[k] <= 0) {
        // (taken by the thunderhead: a fair cloud counts 1)
        const mass = clamp((r0 / 125) * (r0 / 125) * (this.h0[k] / 90), 0.4, 2.5);
        if (this.ballHeld && !H.on) { this.fed += mass; this._remove(k); }
        else if (!H.on) { this._remove(k); this._headNew(mass, this._fx[gather], this._fz[gather]); } else { H.n += mass; H.took++; H.idle = 0; this._remove(k); }
        any = true; continue;
      }
      if (back && this.home[k] >= 0 && k !== H.k) { this._home(k); any = true; continue; }
      this.fw[k] = Math.min(w, 1);
      // (anything but the flyer: it is the powers' from now on)
      if (w - wB > 0.01 || yw > 0 || chg > 0 || wt > 0 || ic > 0 || tf !== 1) this.onlyF[k] = 0;
      // (its own clock: what bent time makes of this step)
      const dk = dt * tf;
      // (swollen, frozen: taken while the power is on it, kept a while, then let go)
      if (wt > 0) { this.wet[k] = Math.min(1, this.wet[k] + dk * wt / WET.take); this.wetT[k] = 0; }
      else if (this.wet[k] > 0) { this.wetT[k] += dk; if (this.wetT[k] > WET.keep) this.wet[k] = Math.max(0, this.wet[k] - dk / WET.fade); }
      if (ic > 0) { this.ice[k] = Math.min(1, this.ice[k] + dk * ic / ICE.take); this.iceT[k] = 0; }
      else if (this.ice[k] > 0) { this.iceT[k] += dk; if (this.iceT[k] > ICE.keep) this.ice[k] = Math.max(0, this.ice[k] - dk / ICE.fade); }
      // (charged: it takes the lightning while the storm is over it, keeps it a while after, then loses it)
      if (chg > 0) { this.ch[k] = Math.min(1, this.ch[k] + dk * chg / CHARGE.take); this.chT[k] = 0; }
      else if (this.ch[k] > 0) { this.chT[k] += dk; if (this.chT[k] > CHARGE.keep) this.ch[k] = Math.max(0, this.ch[k] - dk / 20); }
      // (torn by a strong wind: two that fly apart; the other half is the newest body)
      this.torn[k] += dk;
      // (the flyer splits a cloud once as it flies through, not its halves again while still in one of them)
      const flySplit = cutB && !cut && !this.splitF[k];
      if (flySplit) cut = true;
      if (((tearG > 0.45 && this.torn[k] > TEAR.every) || (cut && this.torn[k] > 2)) && this.r0[k] > TEAR.least && this.out[k] <= 0 && this._tear(k, cut ? cux : tux, cut ? cuz : tuz, flySplit ? FLYER.push : TEAR.push)) {
        vx = this.vx[k]; vz = this.vz[k]; x = d[f]; z = d[f + 1]; any = true; this.onlyF[k] = 0;
        if (flySplit) this.splitF[k] = this.splitF[this.n - 1] = 1;
      }
      // (driven fast: it sheds a puff, which trails behind)
      this.shedT[k] += dk;
      if (w - wB > 0.01 && !this.isP[k] && this._puffs < PUFF.most && this.shedT[k] > PUFF.every && vx * vx + vz * vz > PUFF.speed * PUFF.speed && this.n < FREE_MAX - PUFF.room && this.out[k] <= 0) { this._puff(k); any = true; }
      // (a puff's life runs out: it thins away)
      if (this.life[k] > 0) { this.life[k] -= dk; if (this.life[k] <= 0 && this.out[k] <= 0) this.out[k] = 1e-3; }
      // (frozen: a brake on it, whatever else holds it)
      const iceK = this.ice[k];
      if (iceK > 0) { tx *= 1 - iceK; tz *= 1 - iceK; }
      if (w > 0) {
        const a = 1 - Math.exp(-dk * 2.6 * Math.min(w, 1)); vx += (tx / w - vx) * a; vz += (tz / w - vz) * a; this.rest[k] = 0;
      } else {
        const g = Math.exp(-dk / (COAST * (1 - 0.8 * iceK))); vx *= g; vz *= g;
        if (vx * vx + vz * vz < 2.5) this.rest[k] += dk; else this.rest[k] = 0;
      }
      x = mod(x + vx * dk, SEED_PERIOD); z = mod(z + vz * dk, SEED_PERIOD);
      // (moved only by the flyer, and standing: back to the cell it left, slowly (GLIDE), and the grid's own cloud again
      // once there, as it was)
      if (this.onlyF[k] && w <= 0 && this.home[k] >= 0 && this.out[k] <= 0 && vx * vx + vz * vz < 2.5) {
        const q = this.home[k] * SEED_FLOATS, ex = wrap(d[q] - x), ez = wrap(d[q + 1] - z);
        if (ex * ex + ez * ez < GLIDE.home * GLIDE.home) { this.vx[k] = vx; this.vz[k] = vz; d[f] = x; d[f + 1] = z; this._homeQuiet(k); continue; }
        // (by the seconds that pass either way: under rewound time, dk under 0, it drifted away from its cell instead)
        const a = 1 - Math.exp(-Math.abs(dk) / GLIDE.tau);
        x = mod(x + ex * a, SEED_PERIOD); z = mod(z + ez * a, SEED_PERIOD); glide = true;
        // (and takes on the numbers the weather has grown there since, so nothing jumps when it is the cell's again)
        this.r0[k] += (d[q + 2] - this.r0[k]) * a; this.h0[k] += (d[q + 3] - this.h0[k]) * a; this.b0[k] += (d[q + 5] - this.b0[k]) * a;
      }
      // (and bent time moves it against the sky, which drifts on at the usual pace: hurried it races on ahead of the
      // others, slowed it lags behind, stopped it stands still over the land while they drift past)
      if (tf !== 1 && this.driftV) { x = mod(x + (tf - 1) * this.driftV[0] * dt, SEED_PERIOD); z = mod(z + (tf - 1) * this.driftV[1] * dt, SEED_PERIOD); this.rest[k] = 0; }
      // (up and down: fast while a force holds it there, back to its own level slowly when let go; never into the land)
      let y = this.y[k]; y += ((yw > 0 ? yT / yw : 0) - y) * (1 - Math.exp(-dk * (yw > 0 ? 1.6 : 0.2)));
      const floor = sd.floorAt ? sd.floorAt(x, z) - this.b0[k] : -1e9; if (y < floor) y = floor;
      this.y[k] = y;
      this.tall[k] += (tallT - this.tall[k]) * (1 - Math.exp(-dk * 1.5));
      // (by the seconds that pass either way: under rewound time, dk under 0, a boiled cloud's boil grew without end
      // once the heat was gone, and its width, which nothing caps, with it)
      this.boil[k] += (boilT - this.boil[k]) * (1 - Math.exp(-Math.abs(dk) / (boilT > this.boil[k] ? BOIL.grow : BOIL.fall)));
      // (standing: a while, then it thins out: a smaller solid cloud, not a faint one; not while it holds a charge, water
      // or ice)
      if (this.rest[k] > STAND && this.out[k] <= 0 && this.ch[k] < 0.05 && this.wet[k] < 0.05 && this.ice[k] < 0.05) this.out[k] = 1e-3;
      if (this.out[k] > 0) this.out[k] += dk / (this.out[k] >= 0.7 ? 1.2 : this.isP[k] ? PUFF.thin : THIN);
      if (this.out[k] >= 1) { this._remove(k); any = true; continue; }
      const keep = 1 - ss(0, 1, this.out[k]), tl = this.tall[k], bo = this.boil[k], c = this.ch[k], we = this.wet[k];
      this.vx[k] = vx; this.vz[k] = vz;
      const mv = vx * vx + vz * vz > 1 || (tf !== 1 && this.driftV) || Math.abs(y - (d[f + 5] - this.b0[k])) > 0.02 || this.out[k] > 0 || tl > 0.01 || bo > 0.01 || chg > 0 || wt > 0 || ic > 0
        || (c > 0 && this.chT[k] > CHARGE.keep) || (we > 0 && this.wetT[k] > WET.keep) || (iceK > 0 && this.iceT[k] > ICE.keep);
      if (mv) any = true;
      // (charged: wider, far taller, and heavy, which the march shades dark grey through; swollen with water: wider,
      // taller and twice as heavy, dark as a storm's (0.25, 0.3, 0.55 of r, h, s until build 950: a pale grey that never
      // read as a rain cloud); frozen: a wide flat sheet, thin and pale)
      d[f] = x; d[f + 1] = z;
      // (boiled up by heat: wider AND taller, a cauliflower tower on its own base (BOIL; the seed map draws a heap
      // taller than it is wide with fuller sides and turrets round its crown))
      d[f + 2] = this.r0[k] * (0.45 + 0.55 * keep) * (1 - 0.25 * tl) * (1 + BOIL.wide * bo) * (1 + 0.2 * c + 0.3 * we + 0.35 * iceK);
      d[f + 3] = Math.min(this.h0[k] * (0.6 + 0.4 * keep) * (1 + 1.2 * tl) * (1 + 1.4 * c + 0.45 * we) * (1 - 0.6 * iceK) * (1 + BOIL.tall * bo), Math.max(this.h0[k] * (1 + 1.2 * tl) * (1 + 1.4 * c + 0.45 * we), BOIL.top));
      d[f + 4] = Math.min(2, this.s0[k] * (1 + 0.85 * c + 1.0 * we) * (1 - 0.35 * iceK)) * ss(0, 0.2, keep); d[f + 5] = this.b0[k] + y;
      d[f + 6] = this.fl0[k] + (0.9 - this.fl0[k]) * iceK;
      // (the volume follows fast round it, and as far as it will coast in a moment: HOT; the floor comes down there only
      // round a cloud a power pulls down, or holds under its own level)
      if (mv) this._heat(x, z, d[f + 2] + HOT.margin + HOT.ahead * Math.hypot(vx, vz), (yw > 0 && yT < 0) || y < -2);
    }
    this._headStep(dt);
    if (H.on && (H.held || H.left > 0)) { any = true; this._heat(H.x, H.z, d[(SEED_COUNT + H.k) * SEED_FLOATS + 2] + HOT.margin); }
    if (any || glide) this.moved = true;
    this.quick = this._hotLeft();
    sd.nFree = this.n;
  }
  // The volume is to follow fast round x, z (the drifting frame) out to R m for the next QUICK seconds: taken into the
  // nearer of the two circles (HOT) that already holds or nearly touches it, which grows to hold both; else a free one;
  // else the nearer. pull: a power pulls the cloud there down (the volume's floor comes down in that circle,
  // wgsl/cloudbody.js FLOOR_PULLED); not for one the wind, heat or the flyer (FLYER) moves, which keeps the floor: a
  // cloud flown through over a dune's crest had its base drop to 20 m over the crest for the few seconds the circle
  // held, and rise to 80 m again after, its shape changing as he flew through it.
  _heat(x, z, R, pull = true) {
    const c = this.hot; let best = -1, bd = 1e9, free = -1;
    for (let i = 0; i < 2; i++) {
      const o = i * 4; if (c[o + 3] <= 0) { if (free < 0) free = i; continue; }
      const dd = Math.hypot(wrap(x - c[o]), wrap(z - c[o + 1])) - c[o + 2] - R; if (dd < bd) { bd = dd; best = i; }
    }
    if (best < 0 || (bd > 300 && free >= 0)) { const o = free * 4; c[o] = x; c[o + 1] = z; c[o + 2] = Math.min(R, HOT.most); c[o + 3] = QUICK; this.hotP[free] = pull ? QUICK : 0; return; }
    const o = best * 4, ex = wrap(x - c[o]), ez = wrap(z - c[o + 1]), dd = Math.hypot(ex, ez), r1 = c[o + 2];
    c[o + 3] = QUICK; if (pull) this.hotP[best] = QUICK;
    if (dd + R <= r1) return;
    if (dd + r1 <= R) { c[o] = x; c[o + 1] = z; c[o + 2] = Math.min(R, HOT.most); return; }
    const Rn = 0.5 * (dd + r1 + R), m = (Rn - r1) / Math.max(dd, 1e-3);
    c[o] = mod(c[o] + ex * m, SEED_PERIOD); c[o + 1] = mod(c[o + 1] + ez * m, SEED_PERIOD); c[o + 2] = Math.min(Rn, HOT.most);
  }
  _cool(dt) { const c = this.hot, p = this.hotP; for (let i = 0; i < 2; i++) { const o = i * 4 + 3; if (c[o] > 0) c[o] = Math.max(0, c[o] - dt); p[i] = c[o] > 0 ? Math.max(0, p[i] - dt) : 0; } }
  _hotLeft() { return Math.max(this.hot[3], this.hot[7]); }

  // Body k sheds a puff of itself (PUFF): behind it, slower, short-lived.
  _puff(k) {
    const sd = this.seeds, d = sd.data, j = this.n++, f = (SEED_COUNT + k) * SEED_FLOATS, g = (SEED_COUNT + j) * SEED_FLOATS;
    for (let i = 0; i < SEED_FLOATS; i++) d[g + i] = d[f + i];
    const v = Math.hypot(this.vx[k], this.vz[k]) || 1, ux = this.vx[k] / v, uz = this.vz[k] / v, r = Math.max(PUFF.least, this.r0[k] * PUFF.size);
    const side = ((this.n * 0.618) % 1) - 0.5, off = this.r0[k] * 0.8;
    d[g] = mod(d[f] - ux * off - uz * side * off, SEED_PERIOD); d[g + 1] = mod(d[f + 1] - uz * off + ux * side * off, SEED_PERIOD); d[g + 7] = (d[f + 7] + 0.61) % 1;
    this.home[j] = -1; this.y[j] = this.y[k] + 10 * side; this.tall[j] = 0; this.boil[j] = 0; this.fw[j] = 0; this.shed[j] = 0;
    this.ch[j] = this.ch[k]; this.chT[j] = this.chT[k]; this.torn[j] = 0; this.wet[j] = this.wet[k]; this.wetT[j] = this.wetT[k]; this.ice[j] = 0; this.iceT[j] = 0; this.fl0[j] = this.fl0[k];
    this.r0[j] = r; this.h0[j] = Math.max(30, this.h0[k] * 0.45); this.s0[j] = this.s0[k] * 0.9; this.b0[j] = this.b0[k]; this.rest[j] = 0; this.out[j] = 0;
    this.vx[j] = this.vx[k] * PUFF.drag; this.vz[j] = this.vz[k] * PUFF.drag; this.life[j] = PUFF.life * (0.7 + 0.6 * ((this.n * 0.381) % 1)); this.shedT[j] = 0; this.isP[j] = 1; this.onlyF[j] = 0; this.splitF[j] = this.splitF[k]; this._puffs++;
    this.r0[k] *= 1 - PUFF.loss; this.shedT[k] = 0;
    sd.nFree = this.n; this.moved = true;
  }
  // Body k, standing where the cell it left would have its cloud, is that cell's cloud again: nothing changes in the
  // sky (GLIDE).
  _homeQuiet(k) {
    const sd = this.seeds, q = this.home[k];
    this.home[k] = -1; sd.freed[q] = 0; sd.one(q); sd.touch(q);
    this._remove(k, false); this.moved = true;
  }
  // Rewound: body k is back in the cell it left, as it was (no cell left empty), at once.
  // (the volume follows fast there too, where the cloud is back: until build 950 the whole box followed fast while any
  // body moved; since then only round the bodies (HOT), and _remove marks only where this one was)
  _home(k) {
    const sd = this.seeds, q = this.home[k], o = q * SEED_FLOATS, d = sd.data;
    this.home[k] = -1; sd.freed[q] = 0; sd.one(q); sd.touch(q);
    this._heat(d[o], d[o + 1], d[o + 2] + HOT.margin, false);
    this.out[k] = 1; this._remove(k);
  }
  // The wind tears body k in two across its way (ux, uz: a unit): each half as much water (a radius 0.72 of it), side
  // by side across the wind, flying apart. The new half is the newest body; it has no cell of its own to go back to.
  _tear(k, ux, uz, push = TEAR.push) {
    if (this.n >= FREE_MAX || k === this.head.k) return false;
    const sd = this.seeds, d = sd.data, j = this.n++, f = (SEED_COUNT + k) * SEED_FLOATS, g = (SEED_COUNT + j) * SEED_FLOATS;
    for (let i = 0; i < SEED_FLOATS; i++) d[g + i] = d[f + i];
    const r = this.r0[k] * 0.72, px = -uz, pz = ux, off = 0.5 * r, sp = push;
    this.r0[k] = r; this.h0[k] *= 0.92; this.torn[k] = 0;
    d[f] = mod(d[f] - px * off, SEED_PERIOD); d[f + 1] = mod(d[f + 1] - pz * off, SEED_PERIOD);
    d[g] = mod(d[g] + px * off, SEED_PERIOD); d[g + 1] = mod(d[g + 1] + pz * off, SEED_PERIOD); d[g + 7] = (d[f + 7] + 0.37) % 1;
    this.home[j] = -1; this.y[j] = this.y[k]; this.tall[j] = this.tall[k]; this.boil[j] = this.boil[k]; this.fw[j] = this.fw[k]; this.shed[j] = 0;
    this.ch[j] = this.ch[k]; this.chT[j] = this.chT[k]; this.torn[j] = 0;
    this.wet[j] = this.wet[k]; this.wetT[j] = this.wetT[k]; this.ice[j] = this.ice[k]; this.iceT[j] = this.iceT[k]; this.fl0[j] = this.fl0[k]; this.life[j] = this.life[k]; this.shedT[j] = 0; this.isP[j] = this.isP[k]; this.onlyF[j] = 0; this.splitF[j] = this.splitF[k];
    this.r0[j] = r; this.h0[j] = this.h0[k]; this.s0[j] = this.s0[k]; this.b0[j] = this.b0[k]; this.rest[j] = 0; this.out[j] = 0;
    // (the half ahead runs on faster, the one behind lags: they part along the wind as well as across it)
    this.vx[j] = this.vx[k] + (px * 0.6 + ux * 0.5) * sp; this.vz[j] = this.vz[k] + (pz * 0.6 + uz * 0.5) * sp;
    this.vx[k] += (-px * 0.6 - ux * 0.3) * sp; this.vz[k] += (-pz * 0.6 - uz * 0.3) * sp;
    sd.nFree = this.n; this.moved = true;
    return true;
  }

  // ---- the thunderhead
  _headNew(mass, x, z) {
    const H = this.head; if (this.n >= FREE_MAX) return;
    const k = this.n++; this.home[k] = -1; this.vx[k] = 0; this.vz[k] = 0; this.y[k] = 0; this.tall[k] = 0; this.boil[k] = 0; this.rest[k] = 0; this.out[k] = 0; this.fw[k] = 1; this.shed[k] = 0;
    this.r0[k] = 0; this.h0[k] = 0; this.s0[k] = 1; this.b0[k] = 0;
    H.on = true; H.k = k; H.n = mass; H.x = x; H.z = z; H.held = true; H.left = 0; H.T = 0; H.took = 1; H.idle = 0; H.sq = 0; H.age = 0;
    this.ch[k] = 0; this.chT[k] = 0; this.torn[k] = 0; this.wet[k] = 0; this.wetT[k] = 0; this.ice[k] = 0; this.iceT[k] = 0; this.fl0[k] = 0; this.life[k] = 0; this.shedT[k] = 0; this.isP[k] = 0; this.onlyF[k] = 0; this.splitF[k] = 0;
    this.seeds.nFree = this.n;
  }
  // Its size by what it holds: wider, taller, heavier (darker: the march shades heavy cloud as a far deeper one),
  // lower. Let go, it lives on for half a minute to two, then thins out as any body does.
  _headStep(dt) {
    const H = this.head; if (!H.on) return;
    const sd = this.seeds, d = sd.data, k = H.k, f = (SEED_COUNT + k) * SEED_FLOATS;
    if (!H.held) {
      H.left -= dt; H.sq = Math.max(0, H.sq - dt / 3);
      if (H.left <= 0 && this.out[k] <= 0) this.out[k] = 1e-3;
      if (this.out[k] > 0) { this.out[k] += dt / 14; if (this.out[k] >= 1) { this._remove(k); return; } }
    } else {
      this.out[k] = 0; H.idle += dt; H.age = (H.age || 0) + dt;
      // (a storm first, for `brew` s at least: then the hold squeezes it)
      if (H.n >= HEAD.least && ((H.age > HEAD.brew && (H.idle > HEAD.idle || H.n >= HEAD.full)) || H.age > HEAD.wait)) H.sq = Math.min(1, H.sq + dt / HEAD.squeeze);
    }
    this.fw[k] = H.held ? 1 : 0;
    const n = H.n, keep = 1 - ss(0, 1, this.out[k]), sq = H.sq;
    const rN = Math.min(HEAD.r[0] + HEAD.r[1] * Math.sqrt(n), HEAD.r[2]), hN = Math.min(HEAD.h[0] + HEAD.h[1] * n, HEAD.h[2]), heavy = headK(H);
    // (squeezed: narrower, and as tall as it is wide, a ball; heavier, darker; it hangs at the height of the cloud's
    // middle, where it was squeezed to)
    const r = rN * (1 - 0.66 * sq), h = hN + (1.7 * r - hN) * sq;
    // (it grows into its size over a second or so, not at a jump, as each cloud arrives)
    const a = 1 - Math.exp(-dt * (1.2 + 2 * sq));
    this.r0[k] += (r - this.r0[k]) * a; this.h0[k] += (h - this.h0[k]) * a; this.s0[k] += (Math.min(2, 1.2 + 0.8 * heavy + sq) - this.s0[k]) * a;
    const lift = sd.liftAt ? sd.liftAt(H.x, H.z) : 0, low = -22 * clamp(n / 10, 0, 1);
    this.b0[k] = lift + low + 0.3 * (hN - h) * sq;
    d[f] = H.x; d[f + 1] = H.z; d[f + 2] = this.r0[k] * (0.5 + 0.5 * keep); d[f + 3] = this.h0[k] * (0.5 + 0.5 * keep); d[f + 4] = this.s0[k] * ss(0, 0.2, keep);
    d[f + 5] = this.b0[k]; d[f + 6] = 0; d[f + 7] = 0.37;
    // (squeezed all the way while the Gather holds it: it is water, the game's from now on)
    if (sq >= 1 && H.held) {
      this.formed.push({ x: mod(H.x + sd.drift[0], SEED_PERIOD), z: mod(H.z + sd.drift[1], SEED_PERIOD), n: H.n });
      this._remove(k);
    }
  }
  // A ball of water of n clouds let go at x, z (WORLD m): clouds again, flung out round it (EXPAND), at the clouds'
  // own height there; they coast, stand and thin out as any body does.
  expand(x, z, n) {
    const sd = this.seeds, d = sd.data, fx = mod(x - sd.drift[0], SEED_PERIOD), fz = mod(z - sd.drift[1], SEED_PERIOD);
    const m = Math.min(EXPAND.most, FREE_MAX - this.n, Math.max(2, Math.round(1.2 * n)));
    if (m <= 0) return 0;
    const each = n / m, lift = sd.liftAt ? sd.liftAt(fx, fz) : 0;
    for (let i = 0; i < m; i++) {
      const k = this.n++, f = (SEED_COUNT + k) * SEED_FLOATS, a = 6.2832 * (i + 0.37 * ((i * 0.618) % 1)) / m;
      const r = clamp(125 * Math.sqrt(each), 60, 200), h = clamp(90 * each / ((r / 125) * (r / 125)), 50, 260), sp = EXPAND.speed * (0.8 + 0.4 * ((i * 0.381) % 1));
      this.home[k] = -1; this.vx[k] = Math.cos(a) * sp; this.vz[k] = Math.sin(a) * sp; this.y[k] = 0; this.tall[k] = 0; this.boil[k] = 0; this.fw[k] = 0; this.shed[k] = 0;
      this.ch[k] = 0; this.chT[k] = 0; this.torn[k] = 0; this.wet[k] = 0.4; this.wetT[k] = 0; this.ice[k] = 0; this.iceT[k] = 0; this.fl0[k] = 0.1; this.life[k] = 0; this.shedT[k] = 0; this.isP[k] = 0; this.onlyF[k] = 0; this.splitF[k] = 0;
      this.r0[k] = r; this.h0[k] = h; this.s0[k] = 1; this.b0[k] = lift; this.rest[k] = 0; this.out[k] = 0;
      d[f] = mod(fx + Math.cos(a) * 0.25 * r, SEED_PERIOD); d[f + 1] = mod(fz + Math.sin(a) * 0.25 * r, SEED_PERIOD);
      d[f + 2] = 0.45 * r; d[f + 3] = 0.6 * h; d[f + 4] = 1; d[f + 5] = lift; d[f + 6] = 0.1; d[f + 7] = (i * 0.618 + 0.21) % 1;
    }
    sd.nFree = this.n; this.moved = true; this._heat(fx, fz, 300); this.quick = this._hotLeft();
    return m;
  }
  // How dark and loaded the thunderhead is, 0..1 (rain and lightning follow it), and where (WORLD metres into out).
  headAt(out) {
    const H = this.head, sd = this.seeds;
    if (!H.on) { out.on = false; out.k = 0; return out; }
    out.on = true; out.x = mod(H.x + sd.drift[0], SEED_PERIOD); out.z = mod(H.z + sd.drift[1], SEED_PERIOD);
    out.r = sd.data[(SEED_COUNT + H.k) * SEED_FLOATS + 2]; out.h = sd.data[(SEED_COUNT + H.k) * SEED_FLOATS + 3];
    out.k = headK(H) * (1 - ss(0, 1, this.out[H.k])); out.n = H.n; out.held = H.held; out.left = H.left; out.T = H.T;
    out.sq = H.sq; out.base = sd.data[(SEED_COUNT + H.k) * SEED_FLOATS + 5];
    return out;
  }
}
