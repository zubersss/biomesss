// The ten powers. The player chooses three things: which power, how big an area (from a few metres up to 50 m;
// the wind's and the storm's up to the whole map), and which way it is sent (by sliding the thumb on the cast pad;
// none if the thumb stays put).
// A power only writes "brushes": places where the simulation is pushed (wind), heated (fire), given water, has
// its gravity changed, is frozen, struck, made to grow, or has its time changed. What happens next is up to the fields.
//
//            thumb stays put                         thumb slides: sent that way                      tap
//   Wind     a whirl round the middle of the area    a stream that way, driven up to a storm          a gust that runs
//            (let go, it drifts off with the wind)                                                    across the area
//   Fire     heat that grows (melts, boils, bakes)   the same, with a draft that drives it that way   a flash of flame
//   Water    pours down over the area; beyond 50 m    what pours is sent that way as a surge           a burst (wide: a
//            it is rain from the sky, to a cloudburst  (wide: a flood driven across the area)           short cloudburst)
//   Gravity  everything drawn to the middle, lifted  up: lifts   down: crushes   sideways: pulls      a slam
//   Ice      ice grows over the area, deep cold      a wall of ice thrown up that way (wide: a        a burst of ice
//            (wide: the land frosts, water ices       long one, up to 1500 m)                          (wide: a cold snap)
//            over, snow falls)
//   Storm    a storm builds: cloud, rain, bolts,     bolts strike one after another that way          one bolt
//            gusts (let go, it lives on by itself)
//   Mist     puffs of fog settle over the area       a fog bank: the puffs drift that way             a puff of mist
//   Bloom    everything grows back, even burnt trees growth runs out that way                         a burst of bloom
//   Time     time runs slow over the area            away or sideways: fast forward                   time stops there
//                                                    toward you: rewind (drawn back to how it was)    for three seconds
//   Space    the Bend: the land between you and the  toward you: the Stretch (the land between you    a blink: you are
//            aim folds, every step along it covers   and the aim drawn out, every step along it       at the aim at once
//            more (ten times, or the aim drawn 40 m  covers less, down to a tenth); away or           (150 m at most)
//            off: see BEND); anywhere in the world
//                                                    sideways: the Fold, by how far it slid
//            (Until build 917 Space made doorways, portals; the owner: "get rid of the portals for space and make it
//            a bending ability where you shrink the distance between two areas or you can increase it".)
//
// Batch 2 (2026-12-06, notes/powers-new.md): the table above is every power's one button, and stays as it is.
// Each power also has ABILITIES (see ABILITIES below): separate, named things of its element, reached from the
// same pad by how it is used (GESTURES). Nothing is reached by holding a power on past its full strength
// (`over` stays 0); only the gather's own `might` still builds.
// How much of the power is used: slid, it is how far the thumb has slid (just past the still zone: so little that
// things barely stir, fire only smokes, water trickles; at the rim: all of it). Not slid, it builds up while held,
// over a couple of seconds. The meter round the pad shows it. On the pad, up is away from the eye; for gravity up is up.
// - A wind let go keeps blowing for a few seconds and dies away, so a second wind can be sent against it.
// - A storm let go stays where it was made and lives on for a minute or two (the stronger it was built, the longer),
//   weakening over the last part of its life, drifting slowly with the wind, raining, striking and gusting. Three
//   at once at most (see STORM); one more takes the place of the one nearest its end. Held where one already
//   stands, the power takes hold of that one again and builds it up. Over the whole map there is one storm.
// - Crushing reaches 50 m at most.
// - A gather goes on building for as long as it is held (see GATHER): it pulls harder and from further off (the mark
//   on the ground grows with it), the air rushes in and turns about its middle, carrying dust, snow and leaves; what
//   is loose streams in and heaps up, water is drawn up into the air over the middle with what else hangs there;
//   grass and flowers are laid over toward it and then torn out, trees lean, come loose and at the full are torn out.
//   Let go, what hung there falls and a ring of force runs out.
// - A gather held on the smallest area (under 5 m) for a couple of seconds collapses into a black hole: for some
//   seconds it draws in everything in a wide reach and swallows it, then it is gone and a wide hole is left.
// How the powers meet here (the rest is up to the simulation):
// - A bolt strikes the tallest thing within its reach (a crown, a crest, a rock); it is drawn to a gather being
//   held near it and to the black hole; one that falls in a portal strikes out of the other; every strike sends
//   out a small ring of force and thins the mist it falls in. A storm brings a gusty wind with it.
// - A storm let go answers the powers as the clouds do: a wind carries it along, and a gale tears at it; strong heat,
//   a crush, a slam and a wide freeze under it wear it down; a lift, a gather, a great whirl and wide rain feed it;
//   the black hole swallows it. Its life runs at the pace of time where it stands (slowed, it lasts; hurried, it is
//   soon over; turned back, it is gone in seconds).
// - A push sends a ring of force out over the ground: a strike, a blink, a gust (ahead of it), a flame, a burst of
//   water, a slam (from its rim), and a crush once it comes down hard.
// - Mist rides the wind (the weather's and the powers'), is torn thin by a gale, burnt off by strong heat, frozen
//   out by ice, raised by a lift or up a whirl, pressed down by a crush, drawn in by a gather or the black hole, and
//   carried through a portal. On the ground it drains downhill and pools in hollows, and a light wind cannot push
//   it uphill; as it spreads it thins. In slow time it drifts and thins slowly, in fast forward it thins fast,
//   rewound it fades.
// - Time reaches everything here: in slow time a bolt fades slowly (stopped, it hangs in the air), a tap, a ring or
//   a wind let go runs its course slowly, the black hole lives longer, and the portals stay open longer.
// A brush is 12 numbers: x, z, radius, kind (1 wind, 2 fire, 3 water, 4 gravity, 5 ice, 6 a lightning strike,
// 7 rain from the sky (strength: m of water a second), 9 bloom, 15 a ring of force, 16 time) | dir x, dir z, strength, mode | start x, z (of a stroke), height, and a
// last one: how strongly the power shows itself 0..1 (gravity sent one way: up -1 .. down +1; a gather: how far it
// has built past its full strength, 0..1 (`might`); ice: how high it may grow, m; a ring of force: 0, a full ring). A ring of force's mode is the radius its ring has reached (m).
// A wind's mode: 0 a stream, 1 a whirl, GUST (0.25) a storm's gusts: a stream like any other to the simulation,
// which the sky does not let push the clouds along (engine._skyPowers).
// Time: the strength is how much time is changed (slow: 1 - the share of normal speed; fast forward: how many times
// faster, less one; rewind: how hard the area is drawn back to how it was; stopped: 0.98), the mode which:
// 0 slow, 1 fast forward, 2 rewind, 3 stopped.
import { clamp, smoothstep } from '../core/math.js';
import { bendParams, bendAtPoint, BENDW } from './bendwarp.js';
import { Sword } from './sword.js';
import { Craters, CRATER, SLAM_MARK, burstEnergy, slamEnergy } from './crater.js';
import { WaterBalls, WATER_BALL, WATER_BURST } from './waterball.js';
import { DRAG, ballK, dragStep, aimThrow } from './drag.js';
import { SHEAR, landOf, windAtHeight } from './shear.js';
import { TORNADO_ON, SPEED as T_SPEED, steerOf, layerOf, SPIN } from './tornado.js';
import { HELD, RECOIL, momentumOf } from './held.js';
import { DOWNBURST, BURST, BURST_MODE, downdraft, burstEnv, burstR, outflowAt, heightShare } from './downburst.js';
const STORM_BURST = 0.6;       // (how far a storm is built before its downbursts come: round W10)
// (lengths of 2 and 3 parts: Math.hypot builds an arguments list on every call, garbage on the per-frame paths)
const hyp = (a, b) => Math.sqrt(a * a + b * b);
const hyp3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
const BMV = [0, 0];                // (a move through the bends: one array, rewritten)
const BV = [0, 0, 0], BU = [0, 0, 0], BH = [0, 0];   // (a fireball's velocity and the air's, for the drag: rewritten)
// ?airmotion=0 restores the previous wind, airborne motion and mist together. (Not ?air=0: the cloud-push and
// cloud-gather rig scripts already read &air.)
export const AIR_MOTION = typeof location === 'undefined' || new URLSearchParams(location.search).get('airmotion') !== '0';

export const WIND = 0, FIRE = 1, WATER = 2, GRAVITY = 3, ICE = 4, LIGHTNING = 5, MIST = 6, BLOOM = 7, TIME = 8, SPACE = 9, SWORD = 10;
export const NAMES = ['Wind', 'Fire', 'Water', 'Gravity', 'Ice', 'Storm', 'Mist', 'Bloom', 'Time', 'Space', 'Sword'];     // (5: LIGHTNING inside the code; the player sees Storm)
const TAP_MS = 240;          // released sooner than this: a tap
const GROW_S = 2.2;          // seconds for a held power to reach full strength
const REACH = 150;           // how far the aim may be from the player, m
const R_MIN = 4, R_MAX = 1500;
// The held fire and water lay down a stroke, not a round mark (the owner on build 1045: "make sure every power runs
// smoother"). Until then each frame put the power's round area wherever the aim was that frame, so a power swept
// across the land left a string of beads: a small flame drawn quickly over a slope burned as dots, a pour carried along
// a lane wet it as puddles. Now each frame's brush runs from where the aim was a frame ago to where it is (the
// simulation draws a brush as that stroke) and each spot of it takes the share of the strength that the time the power
// spends over it calls for (`chord` times the radius, over that plus the stroke's length), so a power swept fast lays
// down as much in all as one held still, no more, and spread along its way. The aim still goes where it is put the
// moment it is put there: a jump longer than `longest` m (the aim thrown onto a far slope at once) is not a stroke, and
// the power is simply there.
export const FOLLOW = { chord: 1.5, longest: 60 };
export const LIMIT = 50;     // a power that is not wide reaches 50 m at most: its whole slider runs from 4 m to that
export const WHOLE = 0.95;   // from here up on the size slider: the whole map (the wide powers only)
// Which powers are wide: their size slider runs from 4 m to 1500 m and then the whole map, as the wind's does (in
// the order of NAMES). Gravity and fire stay at 50 m (the owner's word), and space.
export const WIDE = [true, false, true, false, true, true, true, true, true, false, false];
export const CRUSH_REACH = 50;        // crushing does nothing further out than this, m
// The black hole: area under (m), held for (s), lasts (s), pulls from (m), leaves a hole (m deep). It is the far end
// of the gather: it pulls from far further than the widest gather held to the full, and harder at every distance
// (see gravityWant in gpu/wgsl/sim.js).
// The owner: "make the blackhole more powerful, a lot more". So (before -> now): it pulls from 140 -> 320 m (five
// times the land); its heart (the radius nothing comes back from) grows to 2.5 -> 6.5 m over `grow` s, so that
// what it swallows outright (ground, water, sand, snow, what stands) lies within 10 -> 22 m of it; the pit it
// leaves is 7 -> 20 m deep and 25 -> 45 m across (the bowl is the simulation's); it tears out what grows within
// some 75 -> 170 m; it is led faster; and it lives 7.5 -> 9 s where a gather fell in on itself (`life`) and 14 s
// cast from its own button (`long`).
// steer, slow: held on while it lives, it creeps toward the aim at `steer` m/s and ages at `slow` of its pace (so a
// led one lasts up to twice as long, and can be walked some 250 m).
const HOLE = { under: 5.2, after: 2.2, life: 9, long: 14, reach: 320, deep: 20, steer: 9, slow: 0.5, heart: 6.5, grow: 4 };
// The gather builds for as long as it is held. Over the first couple of seconds it comes to its full strength, as
// every power does (`charge`); held on, it goes on building for `build` seconds more (`might`, 0..1): it pulls up
// to 1 + `pull` times as hard, and from further off: `reach` times its area at first (as it always did), `reach` +
// `more` times at the full. From `great` on it is called a great gather. Let go with at least `burst` of its might,
// what it held up comes down and a ring of force runs out from its middle.
export const GATHER = { build: 7, pull: 1.2, reach: 1.3, more: 1.3, great: 0.3, burst: 0.15 };
// How far a gather on an area of radius R pulls from, m (the simulation's gatherReach is the same rule).
export function gatherReach(R, might = 0) { return R * (GATHER.reach + GATHER.more * clamp(might, 0, 1)); }
// The Gather aimed at the clouds: its ring there is `wide` times the area's radius (within the two figures, m), wider
// by `more` at its full might, and it draws in the clouds inside that ring and no others (the owner, 2026-12-07: "rn
// the entire sky gets filled with clouds not just the area im collecting"; until build 905 it reached up to a
// kilometre round the aim whatever the ring showed, and gathered clouds from a gather on the ground too).
export const SKY_GATHER = { wide: 5, r: [100, 300], more: 0.6 };
export const skyGatherR = (R, might = 0) => clamp(R * SKY_GATHER.wide, SKY_GATHER.r[0], SKY_GATHER.r[1]) * (1 + SKY_GATHER.more * clamp(might, 0, 1));
// Water: how much falls on each square metre, as a share of what a pour of 10 m and under gives. Up to 50 m it
// thins fast with the size, as it always did (a pour). Beyond 50 m it is rain from the sky, and eases off slowly:
// at full about 25 mm a second over 300 m and 6 mm a second over 1500 m and the whole map, a cloudburst that fills
// the hollows and floods low ground within about a minute (the old rule would have left 0.7 mm there: a drizzle).
const fallOf = Rs => (!beyond(Rs) ? Math.min(1, Math.pow(10 / Rs, 1.5)) : Math.pow(10 / LIMIT, 1.5) * Math.pow(LIMIT / Rs, 0.88));
// A surge beyond 50 m drives the water of the whole area: gently when the thumb has barely slid, a flood wave at
// the rim (a share of the push a small surge gives; never under a tenth, or the simulation takes it for no way)
const surgeOf = (R, ch) => 1 + (0.15 + 0.3 * ch - 1) * smoothstep(LIMIT, 200, R);
// Ice: how high it may grow (m). Up to 50 m a mound, as it always was (9 m from 20 m on). Wider, the land must not
// be buried under a slab: the mound sinks fast with the size to a glaze of a few centimetres from about 500 m on
// (water still freezes as deep as it lies: thin on land, thick on water).
const iceTall = R => (!beyond(R) ? clamp(R * 0.45, 1.2, 9) : Math.max(0.04, 9 * Math.pow(LIMIT / R, 2.2)));
const beyond = R => R > LIMIT + 0.01;      // wider than 50 m (a slider place worked out for 50 m may give a hair more)
const WALL = { most: 1500, thick: 15 };   // a wide ice wall: longest (m), half as thick as this is wide (m)
// A held freeze spreads from the aim: from `least` of its area to all of it over `s0` s + 1 s for every `per` m of its
// radius (`most` s at the longest), and its ice builds at `slow` of the old rate (it froze all of it at once).
export const FREEZE_SPREAD = { least: 0.12, s0: 1.6, per: 90, most: 9, slow: 0.45 };
export const freezeSpread = R => Math.min(FREEZE_SPREAD.most, FREEZE_SPREAD.s0 + R / FREEZE_SPREAD.per);
// how long a wide tap lasts: a small one 0.6 s, as ever; from 400 m on `most` seconds (a cloudburst, a cold snap)
const tapOf = (Rs, most) => 0.6 + (most - 0.6) * smoothstep(LIMIT, 400, Rs);

// Radius in metres for a place on the size slider (0..1) and a power: each step along it multiplies the size.
// A wide power goes from 4 m to the whole map; every other power from 4 m to 50 m.
export function radiusOf(area, power = 0) { return WIDE[power] ? R_MIN * Math.pow(R_MAX / R_MIN, clamp(area / WHOLE, 0, 1)) : R_MIN * Math.pow(LIMIT / R_MIN, clamp(area, 0, 1)); }
export function sizeLabel(area, power = 0) { if (WIDE[power] && area >= WHOLE) return 'whole map'; const r = radiusOf(area, power); return r < 10 ? r.toFixed(0) + ' m' : r < 100 ? Math.round(r / 5) * 5 + ' m' : Math.round(r / 50) * 50 + ' m'; }

// The place on the size slider that gives a radius: the inverse of radiusOf, for the power as it is now.
export function areaFor(r, power = 0) { const t = Math.log(Math.max(r, R_MIN) / R_MIN); return WIDE[power] ? Math.min(t / Math.log(R_MAX / R_MIN), 0.999) * WHOLE : clamp(t / Math.log(LIMIT / R_MIN), 0, 1); }
// The benchmark's scripts give sizes as places on the slider of the time they were written, when only the wind was
// wide (4 m .. 50 m for the rest): the place on today's slider that gives the same size in metres, so that a Quick
// check goes on measuring the same casts as the builds before it.
export function benchArea(area, power = 0) { return power === WIND || !WIDE[power] ? area : areaFor(R_MIN * Math.pow(LIMIT / R_MIN, clamp(area, 0, 1)), power); }

// Every power has its ABILITIES: the first is the power as it always was (its tap, held and slid forms, unchanged:
// what its one button gives, always); the others are things of its own element, each a different kind of thing.
// Nothing is reached by holding a power on past its full strength (the owner: "you're just making the circle
// bigger"); the one thing that still builds there is the gather's own might, as before (see GATHER).
// HOW THE PAD REACHES THEM (the owner, 2026-12-06: "just keep it how it was before hand with the master control
// being the one that does all the abilities"; a button that swapped the power buttons for a power's abilities was
// built in build 894 and withdrawn). One grammar, the same on every power, so that learning one teaches the rest:
//   tap, hold still, slide at once: the power's own forms, as they always were;
//   'send'  : hold still for SEND_MS or more, THEN slide: what the hold built leaves the hand that way (the gather
//             is thrown, the whirl walks off as a tornado, a fireball is wound up and let fly);
//   'double': a tap, then the thumb back down within DOUBLE_S and held: the power's other ability (gravity fields,
//             fire out); a double tap let go at once is that ability's quick form;
//   'small' : at the smallest size (HOLE.under), held: the lasting thing (the black hole, led by the aim).
// Each entry: key (what the code calls it; '' is the power's own self), name (the line under the aim and the
// message), on (which of the three reaches it), tip (how, in a player's words, for the one message a visit).
// Its place in the row is Powers.sub for the cast it began (the clouds' builder reads Powers.ability, the key).
export const SEND_MS = 450, DOUBLE_S = 0.35;
// (how far the thumb is slid, 0..1, for the gestures)
const slid0 = c => clamp(c.mag === undefined ? 1 : c.mag, 0, 1);
export const ABILITIES = [
  [{ key: '', name: 'Wind' }, { key: 'tornado', name: 'Tornado', on: 'send', tip: 'hold, then slide: a tornado walks off' }],
  [{ key: '', name: 'Fire' }, { key: 'fireball', name: 'Fireball', on: 'send', tip: 'hold, then slide and let go: a fireball' },
    { key: 'out', name: 'Fire out', on: 'double', tip: 'double tap and hold: fire out' }],
  [{ key: '', name: 'Water' }],
  [{ key: '', name: 'Gather' }, { key: 'throw', name: 'Throw', on: 'send', tip: 'hold, then slide: throw it' },
    { key: 'hole', name: 'Black hole', on: 'small', tip: 'smallest size, hold: a black hole you lead' },
    { key: 'fields', name: 'Gravity field', on: 'double', tip: 'double tap and hold: gravity fields' }],
  [{ key: '', name: 'Ice' }],
  [{ key: '', name: 'Storm' }, { key: 'orb', name: 'Ball lightning', on: 'double', tip: 'double tap and hold: ball lightning' }], [{ key: '', name: 'Mist' }],
  // (Bloom's three, round 3: the owner, "make the grass growing ability more powerful make it be able to revive the
  // dead and grow trees beyond normal height and taller grass"; see OVERGROW, REVIVE and GIANTS)
  [{ key: '', name: 'Bloom' }, { key: 'grow', name: 'Overgrowth', on: 'send', tip: 'hold, then slide: overgrowth runs that way' },
    { key: 'revive', name: 'Revive', on: 'double', tip: 'double tap and hold: revive the fallen' },
    { key: 'giant', name: 'Giant trees', on: 'small', tip: 'smallest size, hold on trees: giant trees' }],
  [{ key: '', name: 'Time' }], [{ key: '', name: 'Space' }],
  [{ key: '', name: 'Sword' }]];
// The entry of a power's row that a gesture reaches ('send', 'double', 'small'), and its place; -1 if none.
export function abilityOn(power, on) { const a = ABILITIES[power]; if (!a) return -1; for (let k = 1; k < a.length; k++) if (a[k].on === on) return k; return -1; }
// What is new for a power, in one line the game says (after the power's name) the first time the power is chosen in
// a visit ("hold, then slide: throw it · ..."); '' while it has none.
export function newsLine(power) { const a = ABILITIES[power]; return a && a.length > 1 ? a.slice(1).map(q => q.tip).join(' · ') : ''; }
// The Tornado (Wind's second button): held, a whirl spins up where it is aimed, to `speed` m/s by how long it is
// held, `wide` times the area chosen across (no wider than `most` m: what makes it a tornado is that it travels and
// carries, not its width). Slid, it leaves the hand and walks the way the thumb went at `walk` m/s (by how far the
// thumb is slid; steered for as long as the thumb stays down) for `life` s, fading over its last `tail` s; let go
// where it stands it lives as long and wanders with the wind. Tapped, it is there at once and walks away from the
// eye. One walks at a time. The simulation is asked what it stands on (Powers.watch): over water it is a
// waterspout, over fire a fire whirl.
// (round W12, game/tornado.js: its swirl is Burgers-Rott's, `speed` its v_max, EF3 at full (the 3 s gust 61 to
// 74 m/s); let go, it goes with the storm's wind, the mean from the ground to 3 km, and the thumb's slide on top;
// fed while the thumb is down, the ground's drag spins it down once it is not)
export const TORNADO = { speed: T_SPEED, wide: 1.2, most: 30, walk: [5, 14], life: 12, tail: 3 };
// The Throw (Gravity's second button): held, a gather like any other; slid, the gather leaves the hand with what
// hangs in its middle and flies the way the thumb went at `speed` m/s (by how far the thumb is slid; steered while
// the thumb stays down) for `life` s, and where it stops everything comes down and a ring runs out, as from a
// gather let go. What hangs in the air drifts with the wind, so a wind of the throw's own speed goes with it (`wind`
// times it, over `wide` times its area): without it the gather would fly on and leave what it held behind. Slid at
// once, or tapped, it grabs what is there with a might of `least` and throws that.
// (least 0.3 until build 1016: thrown at once it carried too little to be seen land)
export const THROW = { speed: [20, 40], life: 2.6, wind: 1, wide: 1.3, least: 0.5 };
// What the thumb steers once it has left the hand (the walking Tornado, the Throw, the Overgrowth front) turns and
// speeds up as a thing with weight does: its speed eases to the one the thumb asks for over about `tornado` (`throw`,
// `grow`) s instead of being that speed the very frame the thumb moves. Until build 1045 it was, and a thumb that is
// never quite still on a phone's pad made it zigzag; now it runs in curves. (The water ball has always eased so:
// WATER_BALL.steer.)
export const STEER = { tornado: 0.12, throw: 0.15, grow: 0.2 };
// GRAVITY FIELDS (Gravity's fourth button). The owner: "give gravity the ability to change different levels of
// gravity in different fields". The player lays fields, each with its own level of gravity, in different places at
// once. The thumb chooses the level as the field is laid: held still, Light; slid up, lighter (`far` of the way to
// the rim and beyond: Weightless); slid down, Heavy (far down: Crushing); the line under the aim names it. A field
// lies where it is aimed for as long as the pad is held and `life` s after (fading over the last `tail`); `most`
// stand at once (one more ends the oldest; one laid with its middle in another takes that one's place).
// levels: name; mode and s: the gravity brush it is (mode 0 lighter, 1 heavier: the simulation's own modes, see
// gravityWant in gpu/wgsl/sim.js; s: how many g it takes off or puts on); what things weigh there is 1 -/+ s:
//   Weightless (a little less than nothing): what is there drifts up and hangs: standing water lifts off in
//               drops, dust and leaves rise, a jump does not come down (the player comes to float under the
//               lift's ceiling, some 20 m up), what is thrown or blown through it sails on.
//   Light     : a quarter of the weight, as on the moon (the moon patch that was): a jump goes four times as high.
//   Heavy     : twice the weight: what flies drops out of the air, grass lies flat, a whirl turns half as fast.
//   Crushing  : five times: the ground is pressed into a hollow and cracks, trees fall, ice and glass break, a
//               wind runs out from under it, nothing gets off the ground.
export const FIELD = { life: 30, tail: 3, most: 3, far: 0.6,
  levels: [{ name: 'Weightless', mode: 0, s: 1.1 }, { name: 'Light', mode: 0, s: 0.75 }, { name: 'Heavy', mode: 1, s: 1 }, { name: 'Crushing', mode: 1, s: 4 }] };
// Which level the thumb asks for: not slid, Light; slid up (or level), the lighter two; slid down, the heavier two.
export function fieldLevel(hasDir, dy, mag) { return !hasDir ? 1 : dy >= 0 ? (mag >= FIELD.far ? 0 : 1) : (mag >= FIELD.far ? 3 : 2); }
// Steam: strong heat (`from` of the power or more) held on water (`water` m deep or more at the aim) boils fog off
// it: a puff every `every` s over the heated water (within `at` of its radius of the middle), born `rise0` m up and
// rising at `rise` m/s, carried down wind as any fog, up to `thick` thick, lasting `life` s. The heat does not burn it
// off. Fog like any other: it hides, and where it still touches the ground it wets and chills.
// (Until round 2 the puffs were born just outside the heated area and crept outward along the ground at 1.5 m/s for
// 14 s, as mist sinks: a few low banks spreading out, where boiling water throws up a white plume that rises and leans
// with the wind.)
export const STEAM = { from: 0.5, water: 0.1, every: 0.7, at: 0.4, rise0: 6, rise: 3, thick: 0.75, life: 9 };
// Quenching (from build 1051): the Ice held or tapped on fire, or on ground hotter than `hot` degrees, puts it out
// (the simulation's doing, as ever) and flashes the water in it to steam: a puff as heat held on water throws up
// (STEAM: as often, born as high, rising as fast), as thick as the fire and the heat under the aim are (from `least`
// of STEAM.thick), for as long as there is fire or heat left there to quench. The simulation adds its own small puffs
// wherever any cold brush meets fire or hot ground. (From build 1052 the Water does the same: a pour or a surge held,
// or a burst tapped, on fire or hot ground hisses up steam as it puts it out.)
export const QUENCH = { hot: 120, least: 0.35 };
// FIRE'S SUB-ABILITIES. The owner: "for fire make it the regular heat but make it get 10x hotter, and fireball and
// a fire out ability".
// Ten times hotter is the simulation's doing: the ground the heat is held on may now reach 16 000 degrees, not
// 1600 (the heat stage in gpu/wgsl/sim.js). The power's own rate is as it was: held at full on a small area it
// passes the old ceiling in half a second and climbs on for some ten seconds more. HOT.white: from this many
// degrees under the aim the line there says "Heat: white hot".
export const HOT = { white: 3000 };
// The Fireball (Fire's second button). Held, a ball of fire gathers at the hand, bigger as the ring fills; let go,
// it is thrown in an arc to where it is aimed (slid: the way the thumb went, `range` m by how far it slid); a tap
// throws a small one at once. Up to `most` at a time. flight: how long it is in the air, s: [0] and a second for
// every [1] m it has to go (so a near throw still rises out of the hand before it falls, and a far one goes high).
// It is a body the game carries (Powers.balls), drawn by the particles (its brush is a heat brush of MODE 2 whose
// height is the ball's: see the particles' stage). It falls as things fall WHERE IT IS: not at all in a
// weightless field, short under a heavy one; a gather or a black hole draws it aside as it passes (pullAt), a
// black hole it reaches swallows it; the still middle of a gather CATCHES it and holds it up for `carry` s at
// most, and a thrown gather carries it along; time stopped holds it in the air; a whirl it flies into takes it in
// and stands on its fire for `whirl` s, the burning patch going where the whirl goes: a fire whirl. Where it comes
// down it BURSTS: the ground within `burst` m (by the area chosen and how
// long it was held) is heated at `heat` degrees a second for `burn` s (what can burn, burns; sand fuses; ice and
// snow go), a ring of force runs out, sparks fly; on water, steam. It bursts as soon, in the air, where it flies into
// a tree's crown or trunk (not the one it was thrown from under) or a person or an animal (Powers._ballHits): the
// treetop is lit, not the ground beyond it.
// In the AIR it meets the other powers' weather (from build 1049): the player's own WIND, a held stream or a gust
// (not a whirl, which takes it in), blows it along: its speed the way the wind blows eases toward the wind's own, at
// most `drift[1]` m/s, `drift[0]` of the way a second at the wind's middle (less toward its rim; only within the
// wind's own size of the ground, at least 20 m), so a fireball thrown across a gust curves downwind as a thrown
// thing does; and RAIN or a POUR it flies through puts it out bit by bit: it shrinks by `wet` of itself a second in
// the thick of it (by how hard it rains), burns and bursts the smaller for it, and gone below `fizzle` of the
// smallest size it goes out in a puff of steam.
// (physics round W2, with ?drag=0 for the old: in place of `drift`, the air it flies through drags on it, a =
// -k |v - u| (v - u) (game/drag.js), u the air where it is: the wind grid's (sim.windAt: the weather's wind, the
// land's shaping, what powers left moving) and, within a held stream's area, the stream's, joined as the wind stage
// joins them. A sphere's `cd` of 0.47 and a bulk density `rho` of 60 kg/m3 (a loose burning mass, between straw and
// charcoal) give k = 3 x 1.2 x 0.47 / (8 r 60) = 0.0035 / r per m: a ball of 1 m runs 280 m to lose all but 1/e of
// its speed through the air, so a 12 m/s crosswind bends a 100 m throw some 6 m, a big ball less. It is aimed to
// come down on the mark through still air with that drag (aimThrow), so it leaves the hand faster and slows; never
// faster than `fastest` m/s, nor half again the throw without drag: a mark too far for that it falls short of)
export const FIREBALL = { rho: 60, cd: 0.47, fastest: 90, size: [0.8, 3.2], flight: [0.9, 50], range: [15, 110], most: 3, life: 10,
  burst: [3, 14], heat: 2600, burn: 2.4, whirl: 8, ring: 0.4, carry: 14, hand: 1.5, small: HELD.fireball.r, grow: HELD.fireball.grow,
  drift: [0.6, 50], wet: 0.7, fizzle: 0.5 };
// Fire out (Fire's third button): every flame and hot spot within `wide` times the area chosen goes out and
// cools, for as long as the pad is held and `life` s after a tap or letting go (long enough for the embers still
// in the air to die, so that it does not light again from them): a fire's master can end it. It is
// a heat brush of MODE 3 (the heat stage puts fire out under it and draws the heat off; smoke rises from what was
// burning). It ends fireballs in the air there and the patches they left burning; where it meets fire, heat or
// water it leaves a puff of steam.
export const FIREOUT = { wide: 2, life: 4 };
// The people and animals a fireball flies into (bodies: game/folk.js creatures, each an upright from its feet, y, to its
// head, K.h x scale; a person 0.3 m x scale round, an animal half as round as it is high, at least 0.25 m): how far
// along the way from (x0, y0, z0) to (x1, y1, z1), 0..1, it first comes within r of one, or -1 (out.i: which). Those
// gone, or out of sight in a house, are not there to meet.
export function bodyOnWay(list, x0, y0, z0, x1, y1, z1, r, out) {
  const wx = x1 - x0, wz = z1 - z0, l2 = wx * wx + wz * wz, m = r + 2;
  const ax = Math.min(x0, x1) - m, bx = Math.max(x0, x1) + m, az = Math.min(z0, z1) - m, bz = Math.max(z0, z1) + m;
  let best = 2;
  for (let n = 0; n < list.length; n++) {
    const c = list[n];
    if (c.gone || c.hidden || c.inside || c.x < ax || c.x > bx || c.z < az || c.z > bz) continue;
    const sc = c.scale || 1, h = (c.K && c.K.h > 0 ? c.K.h : 1.7) * sc, rad = (c.kind <= 3 ? 0.3 * sc : Math.max(0.25, 0.5 * h)) + r;
    const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((c.x - x0) * wx + (c.z - z0) * wz) / l2)) : 1;
    if (t >= best) continue;
    const qx = x0 + wx * t - c.x, qz = z0 + wz * t - c.z, y = y0 + (y1 - y0) * t, dy = y < c.y ? c.y - y : y > c.y + h ? y - c.y - h : 0;
    if (qx * qx + qz * qz + dy * dy < rad * rad) { best = t; if (out) out.i = n; }
  }
  return best > 1 ? -1 : best;
}
// BLOOM'S ABILITIES (round 3). The owner (builds 906 to 950): "make the grass growing ability more powerful make it be
// able to revive the dead and grow trees beyond normal height and taller grass", and the round's goal: growth that
// spreads over seconds, not a switch. The bloom brush (kind 9) carries which it is in its mode: 0 held, 1 the slid
// strip, 2 a tap's burst, 3 overgrowth, 4 revive, 5 giant trees (the simulation counts every one of them as growth;
// gpu/wgsl/sim.js overAt reads 3, game/folk.js and gpu/plants.js read 4 and 5).
// The held Bloom itself now spreads: its growth runs out from the aim over `spread` s (from `from` of the area to all
// of it), a front one can watch, where it greened the whole disc at once. The tap rolls out: it starts at `tap[0]` of
// the area and its edge runs out to `tap[1]` times it in `tapS` s (it was a 0.7 s puff the size of the area).
export const BLOOM_GROW = { spread: 1.6, from: 0.2, tap: [0.35, 2.2], tapS: 1.5 };
// OVERGROWTH (Bloom's second button: hold, then slide). What the hold grew leaves the hand at the aim as a front whose
// half-width is `wide` times the area's radius (`least` to `most` m: 16 to 72 m across) and runs the way the thumb went
// at `speed` m/s (by how far the thumb is slid; steered while it stays down) for `life` s, fading over the last `tail`,
// its back `trail` times its half-width behind it (a stroke: _overgrowStep). Behind it the
// grass rises past anything a map grows: canes some 4 m tall in two seconds, thick, dark green, without the pale seed
// heads (the simulation keeps it in the grass field's second number, Gr.y: the flowers and grass stages); a grass
// fire it runs over is smothered. It stays until it is burnt, mown, torn out, bitten by frost or rewound.
export const OVERGROW = { speed: [6, 14], life: 7, tail: 2, wide: 0.6, least: 8, most: 36, trail: 1.5 };
// REVIVE (Bloom's third button: double tap and hold; a double tap let go at once is a `tap` s pulse). Over the area
// the fallen come back (game/folk.js, game/folkcut.js, gpu/plants.js):
// - one knocked out comes to within `wake` s and gets up as anyone does (on the rig, on its feet within 3 s of the
//   double tap), healed at `heal` of its health a second, its burns and frost gone;
// - the halves of one the Sword cut fade after `rejoin` s under it, and it stands up whole between them;
// - those the black hole swallowed, the birds that fell, those lost in a rift: one every `every` s walks (or flies)
//   back in from its own spot, or from the edge of the area if it was further (up to `reach` m beyond it); the game
//   remembers the last `lost` of them. They come back to their village and their herd;
// - a burnt, broken or cut house mends `house` of the way a second (whole in four);
// - a cut tree grows back out of its stump over `grow` s (rewind: `rewound` s) where it popped up whole.
// Time turned back over them (a rewind of 0.5 or more) does the same for the fallen and the cut: rewind no longer
// fades the halves away (the owner on build 946: "just make it speed or reverse things": a reverse undoes a cut, it
// does not wipe its pieces off the world).
export const REVIVE = { tap: 1.5, wake: 0.6, heal: 0.8, rejoin: 1.2, every: 0.5, reach: 60, lost: 64, house: 0.25, grow: 1.5, rewound: 0.6 };
// GIANT TREES (Bloom's fourth button: at the smallest size, held on trees). Trees within `r` m of the aim grow,
// those nearest the aim most, toward `most` times their size, `rate` of their size a second while it is held (a tree
// is three times its height in some nine seconds, the hold's strength building over the first two: on the rig
// 0.81 to 1.43 in four). A grove of giants is remembered by its places (at most `places`, in the
// world's metres) and stays when the player walks away and back; rewind takes it back down at `shrink` a second.
// gpu/plants.js sets the trees' own sizes (no new drawing work: the shapes, shadows, the lean in the wind and the
// Sword's cut pieces all follow the size), at most `writes` a frame.
export const GIANTS = { r: 14, most: 3, rate: 0.25, places: 32, writes: 48, shrink: 0.5 };
// Of the seven pulse slots, at most this many hold things that last (a storm's gusts, and what lingers by itself: a
// wind let go, a walking tornado, ...): the rest are always there for taps, strikes and rings. See _pulse.
const LASTING_MOST = 4;
const PULSE_SLOTS = [1, 2, 3, 4, 5, 6, 7];      // brush slots for taps, strikes, rings and winds let go (slot 0 is the held power)
const STRIKE_S = 0.2;                            // how long a lightning strike heats the ground, s
// LIGHTNING, MORE OF IT. The owner on build 933: "make some the lightning branch out onto the highest things and by
// its self like natural lightning before it comes down also add lightning ball that floats doesnt kill but stuns and
// electries everything near make a giant lightning strike of its under 5 and a volley of lighting like dense if its
// only at 100 meters though".
// TWO LOOKS (the owner after build 949: "make the regular chain lightning the old lightning it was before but the
// volley into the new one and make the big strike into the old one as well but make it more powerful like 3x").
// BOLT, the new look, the volley's alone: every bolt of it is drawn for `life` s. Over the first `lead` of that a
// leader feels its way down from the cloud, forking as it comes, faint; then the stroke, bright, flickering out.
// `side` of them branch out onto the tallest things round where they strike: up to two, from 3 m out to `reach` times
// the bolt's own reach (12 m at least), each standing `rise` m or more over the ground the bolt struck, struck with
// `share` of its power where a brush is free (see _sides). `top`: how high over where it strikes a bolt comes from
// (m); `most` bolts are drawn at once, of either look.
export const BOLT = { life: 0.42, lead: 0.3, top: 150, side: 0.6, reach: 2.5, rise: 2, share: 0.45, most: 8 };
// PLAIN, the old look (as before build 937), every other bolt (a tap, the Chain, a storm's): it strikes at once, a
// jagged line from a cloud `top` m up, drawn for `life` s, flickering out; no leader, no branches.
export const PLAIN = { life: 0.3, top: 140 };
// OUT OF THE CLOUD (the owner on build 950: "the storm clouds should be darker and have rain and actually lighting
// coming out of them same for the rain ones"). A storm's bolt, a storm cloud's, a rain cloud's and the thunderhead's
// start inside the cloud they come from, `into` m over its base where they strike (the base as the clouds have it
// there: cloudBaseAt, which game/cloudpush.js gives the powers), and so come out of its base, however high that
// stands; never from under PLAIN.top m, nor over `most` m. (Until build 950 every one came from PLAIN.top m over
// where it struck, whatever the cloud: with the clouds' bases 56 m over the land under a storm, 84 m of each bolt was
// in the cloud and only a stub showed under it; with higher bases one would start in the clear air under them.)
export const CLOUD_BOLT = { into: 130, most: 700 };
// SHEET: a flash inside a storm cloud, between its strikes (lightning that never leaves the cloud): no channel, nothing
// struck, no thunder's crack; the cloud is lit from inside for `life` s (wgsl/clouds.js, the bolts' light), and the
// eye's light flickers by `flash` of a bolt's. So a storm far off flickers, as real ones do, not only when it strikes.
// Every storm throws one every `every` s (a random share more or less; the first figure at full strength, the second
// for the weakest), anywhere in it (one standing over the player: within `near` m of them).
export const SHEET = { life: 0.45, flash: 0.3, every: [1.0, 3.0], near: 1200 };
// A big storm fed with rain turns green under (the owner on build 950: "or that green hue when its a big storm thats
// been infused with the storm and rain"): each storm keeps how much rain has fallen into it, `soak` 0..1, full after
// `fill` s of the Water's wide rain over it (whole-map rain counts), kept `keep` s (an e-fold) once it stops; its green
// is that times its strength, from storms `big[0]` m wide to all of it at `big[1]` m (the whole map's: all). The
// greenest is Powers.stormGreen (x, z window m, radius m, green 0..1), for the clouds' march to tint its base, belly
// and rain with. Nothing reads it yet: what the march and the engine would need is in notes/storms-rain-gather.md.
export const STORM_GREEN = { fill: 6, keep: 120, big: [150, 600] };
// GIANT: a bolt tapped with the area under `under` m (the slider's very bottom), in the old look, `size` times as
// thick and bright, from `top` m up, drawn for `life` s. About three times what it was in build 937 (heat 9 m round at
// 1, its ring of force 48 m out at 1, the ground shaken 140 m round, the thunder rolling 4.5 s): it heats `heat` m
// round at `burn` for `hold` s, its ring of force runs `ring` m out at `push` (a plain bolt's is 7 m at a third of its
// power), it shakes the ground up to `shake` m off, its flash is `flash` times a plain one's, and the thunder rolls
// on for `roll` s; whoever stands within `hit` m of it is struck.
export const GIANT = { under: 5, size: 3.5, top: 320, life: 0.6, heat: 16, burn: 3, hold: 0.9, ring: 144, push: 3, shake: 420, flash: 2.2, roll: 12, hit: 12 };
export const VOLLEY = { from: 70, to: 150, n: 24, over: 1.6, look: 10 };
// ORB, ball lightning (the Storm's double tap, held): a ball of light `r` m across floats `hover` m over the ground
// where it is aimed, led by the aim while the thumb is down (at up to `led` m/s); let go, it drifts on with the wind
// (`drift` of its speed; flicked, `flick` m/s that way) and wanders for `life` s, fading over the last `tail`. It
// kills nothing: every person and animal within `stun` m is stunned (falls, and lies twitching `stunS` s after it
// has gone), and it crackles: an arc leaps from it every `arc` s or so to what is near (a stunned body first), and
// its flash lights the land.
export const ORB = { r: 0.8, hover: 2.4, led: 9, drift: 0.6, flick: 4, life: 14, tail: 2.5, stun: 9, stunS: 3.5, arc: 0.14, ease: 0.15, settle: 0.3 };
// (led, from build 1051, it gathers speed and slows: its speed eases toward the speed it wants over `ease` s, and that
// is `led` m/s until it is within `settle` s of the aim at it, then less, so it comes to rest there; until then it
// went off at full speed in a frame and stopped dead, a jerk each time the aim moved)
// TIME MADE MORE (the owner on build 933: "make time more over powered make it so if I keep holding forward it goes
// even faster").
// RUSH: Fast forward held on keeps speeding up: as before for its first `after` s (up to 8 times the usual pace),
// then doubling every `double` s, to `most` times. The simulation runs at most `sim` times as fast (its steps would
// be too long to hold together beyond that), the world's one clock (the sway, the waves, the weather) at most `sky`
// times. A rewind held on goes back faster the same way: doubling every `double` s after `after`, to `back` times as
// fast as at first. (Build 937 also showed what the area came to, a doom ahead and a wild past, and kept it after;
// the owner on build 946: "get rid of the future and past look though just make it speed or reverse things".)
// (The line under the aim climbs x16, x32 ... x512 as the owner asked ("holding forward keeps speeding up"), while
// the land hurries at most x12 and the sky x24. Round 3 capped it at x24 and the coordinator put it back: the owner
// had not asked for it. Since round 3 the people run at the land's pace, x12, where they ran at most x8 beside a fire
// running x12.)
export const RUSH = { after: 1, double: 1.2, most: 512, sim: 12, sky: 24, back: 16 };
const RUSH_LABEL = v => '×' + Math.pow(2, Math.max(1, Math.round(Math.log2(Math.max(v, 2)))));
const GIANT_HOW = 'giant', QUIET = 'quiet';     // (how a bolt is struck: see _strike)
const RING_SPEED = 42;                           // how fast a ring of force runs out, m/s
const DRAWN = 40;                                // a bolt is drawn to a gather being held this near, m
const FOG = { most: 8, every: 0.35, life: 30, tapLife: 10, widest: 90 };   // mist: puffs at most, one every (s) while held, how long they last (s), widest (m)
// Mist over a wide area (a radius of more than LIMIT m) is a bank of fog, not puffs: two at most.
// quick, first, grow: a held bank thickens fast (a second) until it is `first` thick, a thin mist, then slowly, so
// that how long it is held is how thick it gets (six seconds to the full); come: how fast a tapped one comes (a
// second), tap: how thick; rim, rimMost, rimSent: how much of a bank's radius its thinning rim takes, the widest
// that rim gets (m), and for a bank sent one way (its rim is a front); front: the bank that rolls over the whole map
// is this many maps in radius; lead: a bank sent one way starts with its rim this far (m) up wind of the aim; clears:
// clearings the other powers make in a bank, at most; open, shut: how fast one opens and closes (a second).
// dense, denser: how much a bank at its thickest hides a metre: a wide one 0.066 (nineteen parts in twenty of what
// stands 45 m off), a small one up to 0.22 as a puff does; it goes by the square of how thick the bank is (at 0.3,
// what stands 500 m off). deep: how deep the fog lies over the ground, a fifth of the bank's radius, between these
// (m). felt: how much of a puff's damp, cold and rime the ground under a bank at its thickest gets (it too goes by
// the square: a thin mist over the whole map does not put every fire out); feltNear: as much for a bank laid over a
// small area (50 m round or so), easing to `felt` by 1200 m round; the bank over the whole map keeps `felt` (round 2: a
// Mist laid on a fire checks it. The Mist at three quarters of its area lays a bank some 430 m round).
export const BANK = { most: 2, quick: 0.5, first: 0.3, grow: 0.13, come: 0.8, tap: 0.75, rim: 0.35, rimMost: 250, rimSent: 100, front: 1.5, lead: 150,
  clears: 2, open: 2, shut: 0.15, dense: 0.066, denser: 0.154, deep: [15, 30], felt: 0.3, feltNear: 0.7 };
// THE BEND (Space). A bend is a lane of space from where the player stood when it was cast (a) to where it is aimed
// (b: the aim, followed while the pad is held), `wide` times the area chosen across (within `least` and `mostW` m
// either side of its line). Along it distances are changed: FOLDED, a metre gone along the lane covers up to `fold`
// metres (held still: more the longer it is held; slid away or sideways: by how far the thumb slid); STRETCHED (slid
// toward you), it covers as little as 1/`stretch` of a metre, but b is never pushed further than `far` m off. The
// lane's half width is `wide` times the area or `lane` times its length, whichever is more, within `least` and
// `mostW` m. The world itself is drawn bent (game/bendwarp.js): the land, the plants, the creatures and the player
// along the lane are squeezed toward a (folded) or drawn out (stretched), and beyond b the land gives the difference
// back. Only the part of a move along the lane is changed, as the land under it is drawn: a step is a step where it
// is drawn. It reaches the player, the villagers and the animals, what they throw, the fireballs and the water
// balls; a move is never carried more than `step` m in one frame by it. It is there only while it is used, as a
// way to travel (the owner, build 928: "only active while im using it not a second after it disappears the second I
// come out the other end"): it holds while the pad is held; let go, it lasts while the player is in it (from `back` m
// behind where it was cast to its far end, within its half width; at most `life` s, at the pace time runs at its
// middle), and it is gone the moment they come out of it, at the far end or anywhere else. Coming out at the far
// end ends it even while the pad is held, and no other is made until the pad is let go. It comes on over `grow` s;
// `most` at once (a new one ends the last).
// Build 933 (the owner on build 929: "refine it further to make it look less glitchey and more space being and also
// find a way to let me bend to anywhere not use 50 meters thr whole map when it comes to distance traveled not just
// the circle size keep that the same"):
//   - ANYWHERE: the Bend's aim is not held within REACH: the eye's aim reaches the land as far as it looks (camera
//     farAim: up to FAR_AIM m), anywhere in the world but its rim (`rim` m). A long lane folds more: held to the
//     full, the aimed spot is drawn `near` m off (at least `fold` times as near, at most `foldMost`), and the fold
//     grows by the same share every moment of the hold (k = most^charge: a steady zoom). A move is carried up to
//     `step` m a frame (900 m/s, as fast flight; the window the world is built in holds the player until it has
//     caught up, as it does a fast flyer). The width is the area's, as before.
//   - NOTHING JUMPS: the lane's start follows the player along it (it keeps the knee behind them), so the bend only
//     ever holds the land still ahead; at its far end nothing is left bent. Gone any other way, space springs back
//     over `spring` s (the picture only: nothing is carried meanwhile), where it was gone in one frame.
//     While held, its far end eases after the aim over `ease` s (a far aim jumps as the eye crosses a ridge).
export const BEND = { fold: 10, stretch: 10, far: 1200, wide: 0.6, lane: 0.35, least: 4, mostW: 80, step: 30, life: 40, back: 3, grow: 0.6, most: 1,
  near: 40, foldMost: 400, rim: 300, spring: 0.35, ease: 0.12 };
const PORTAL = { most: 12, open: 0.6, life: 45, close: 1.5, edge: 10 };   // space: widest portal (m), seconds to open, to last once let go, to close; kept this far inside the map (m)
// A portal is an upright doorway: an oval TALL x its half-width high, standing on the ground under its middle with
// SINK of its height below the ground (so that its foot is a good part of its width wide: one can walk through it),
// facing its yaw (its front looks along (sin yaw, -cos yaw), as the player's heading does). What the simulation
// carries (water, sand, air) goes through a disk of DISK x the half-width round each foot.
export const PORTAL_STEP = 6;       // m: the most a crossing may cover in one frame (180 m/s at 30 frames a second)
export const PORTAL_TALL = 2.2, PORTAL_SINK = 0.1, PORTAL_DISK = 0.6;
// Storms. most: how many at once (each holds one of the eight brushes for its gusts, and the simulation drives four
// winds at most: one is left for the power being held). low: the strength one starts at; build: seconds held from
// that to full. life: seconds it lives once let go, for one let go at once and for a full one; it weakens over the
// last `fade` of that. near: a wide storm's bolts mostly come down within this far of a player standing under it
// (m). drift: the share of the wind's speed it moves at (a small one less: it stays near where it was made).
export const STORM = { most: 3, low: 0.2, build: 5, life: [45, 120], fade: 0.4, near: 220, drift: 0.3 };
// The storms as the sky and the simulation are told them (Powers.storms): STORM_SLOTS slots of STORM_FLOATS numbers,
// rewritten every frame. Slots 0..2 are the storms (oldest first); slot 3 is kept for the Water power's wide rain (a
// rain without bolts or gusts: kind 1). A slot whose strength is 0 is empty. Each: x, z (window m; the whole map's:
// its middle), radius (m; the whole map's: 1e5), strength now 0..1, grown 0..1 (the strength it was built to: held,
// as strength; let go, what it was let go with), age (s), the share of its life left 0..1 (1 while held), its life
// left (s; held: the life it would have if let go now), 1 while held, 1 if it is the whole map's, its rain 0..1 (the
// call the simulation gets: strength x STORM_RAIN by size), kind (0 a storm, 1 rain only). See notes/storm.md,
// "Interface for the clouds".
export const STORM_FLOATS = 12, STORM_SLOTS = 4;
// The snow that falls in a wide freeze (the ice power held still or tapped): none in a freeze of `from` m and under,
// all of it from `full` m on; `fall`: m of water a second at full strength (it lies as three times as much snow:
// about 20 cm in half a minute). It falls through slot 3 as the Water's rain does (see _skyFall).
// (from: 50, full: 200, fall: 0.0011 until build 937: the owner, "make the snow ability more seeable I can barley see
// the snow for the ice")
export const ICE_SNOW = { from: 30, full: 150, fall: 0.0024 };
// a storm's rain by its size: a few metres a shower (the first figure), from 300 m up all of it (the second)
export const STORM_RAIN = [0.35, 1];
export const stormRain = (r, s) => s * (STORM_RAIN[0] + (STORM_RAIN[1] - STORM_RAIN[0]) * clamp((r - 4) / 296, 0, 1));
export const GUST = 0.25;                        // the mode of a storm's wind brush (see the brushes above)
const BEND_P = new Float32Array(8), BEND_R = new Float32Array(3);   // (bendAt's working numbers: rewritten)
const BEND_HINT = {};                            // the bend's line: its name and how far it has gone, made once each
const WHOLE_HINT = {};                           // a form's name with ' · whole map', made once each
const WIDE_CLOCK = [40, 250];                    // bent time this wide (m) begins to turn the world's one clock too, and to show less strongly; this wide, in full
const rnd = () => Math.random();
// the seconds a storm of strength s lives once let go
const stormLife = s => STORM.life[0] + (STORM.life[1] - STORM.life[0]) * clamp((s - STORM.low) / (1 - STORM.low), 0, 1);
// a power's area: full strength over its inner half, nothing at its rim (as the simulation has it)
const areaOf = (d, r) => 1 - smoothstep(0.5, 1, d / Math.max(r, 0.01));
// A time brush whose direction is set acts only on the side it points to (the Time Cut, sword.js): 1 there, 0 behind.
export const timeSide = (b, o, x, z) => (b[o + 4] !== 0 || b[o + 5] !== 0) && (x - b[o]) * b[o + 4] + (z - b[o + 1]) * b[o + 5] < 0 ? 0 : 1;

// How strongly bent time shows 0..1 (the tint over what is in it, and over the sky when it is wide): by how much
// time is changed (s, as the brush has it; mode 0 slow, 1 fast forward, 2 rewind, 3 stopped), down to nothing as a
// change fades away; half as strongly over a wide area (r, m), where there is no outside to tell it from; and by how
// far the power has come on (`last`, the brush's twelfth number).
export function timeShown(s, mode, r, last) {
  const how = clamp(mode === 1 ? s / 7 : s, 0, 1);
  return Math.min(1, how / 0.25) * (0.35 + 0.65 * how) * (1 - 0.45 * smoothstep(WIDE_CLOCK[0], WIDE_CLOCK[1], r)) * clamp(last, 0, 1);
}

export class Powers {
  constructor(brushes) {
    this.b = brushes;                         // Float32Array(8 * 12), read by the simulation
    // brush slots 1..7: taps, strikes, rings and winds let go, ringing on. args: x, z, r, kind, dx, dz, s, mode, y, last, x0, z0
    // (vx, vz: how fast it travels, m/s, as a gust does; wob: where a whirl let go is in its wandering)
    // (linger: it lives on by itself for seconds and gives way to a newer one when the slots are short; gust: a
    // storm's gusts; no: the order they were made in; tag: what it is, for the power that made it to find it again;
    // tail: one that does not fade over its second half fades over its last `tail` s instead)
    this.pulses = PULSE_SLOTS.map(slot => ({ slot, t: 0, T: 1, grow: 0, keep: false, vx: 0, vz: 0, wob: 0, linger: false, gust: false, no: 0, tag: '', tail: 0, age: 0, held: false, fed: false, args: new Float32Array(12) }));
    this._mine = null;                        // (the lasting thing this cast keeps up while it is held: a gravity field)
    this.go = new Float32Array(24);           // (how each brush's whirl goes over the ground, when it goes by itself: x, z m/s, 1; W12)
    this.craters = new Craters();             // what strikes the ground hard enough digs a crater (game/crater.js; the simulation takes them)
    this.balls = []; this._ball = null; this._ballNo = 0;      // fireballs in the hand and in the air (see FIREBALL); the one this cast holds
    this.lastBurst = null;                    // where the last fireball burst: { x, y, z, r, water, whirl, no, hit ('tree', 'body' or '') }
    this.wb = new WaterBalls(); this._wbOut = null; this._wbKeep = 0;     // the balls of water the Gather makes of the clouds (game/waterball.js); the one this cast sent
    this.waterAt = () => 0;                   // the water standing at a spot, m (the game sets this, from the simulation's coarse report)
    // What a fireball in the air bursts on before the ground (the game sets these): the trees (game/trunks.js Trunks: their
    // crowns and trunks) and the people and animals (game/folk.js creatures, as bodyOnWay reads them); null: none.
    this.trunks = null; this.bodies = null; this._bodyHit = { i: -1 };
    this._no = 0;
    this.active = -1;                         // the power being held, or -1
    this.charge = 0;                          // how much of it is used, 0..1
    this.might = 0;                           // a gather held on past its full strength: how far it has built, 0..1 (see GATHER)
    this.over = 0;                            // (always 0: nothing builds past full any more but the gather's might; kept for those who read it)
    this.sent = false;                        // what this cast made has left the hand (a tornado walking, a gather thrown) and the thumb, still down, steers it
    this._padT = 0; this._tapAt = -9; this._tapSel = -1; this._tapNo = 0; this._tapEnd = 0;        // (the pad's last plain tap: when, and of which power: a double tap is told by it)
    this._dirSeen = false; this._sending = false; this._sendCh = 0; // (this cast: slid yet; switched to its 'send' ability, with the charge it had then)
    this.sub = 0; this.ability = '';          // the ability the cast in hand was armed with: its place among the power's ABILITIES, and its key ('' for the power's own self, and when nothing is cast)
    this.found = new Set();                   // the new things the player has done (for the game's messages: the black hole led)
    this.tapped = -1;                         // a power tapped this frame, or -1
    // (for the traveller's gestures, game/gestures.js: what was let go this frame, its ability and whether it was a
    // tap; where the power acts this frame and which way the thumb slid; see main.js, world.cast*)
    this.letGo = -1; this.letGoAbility = ''; this.letGoTap = false; this.castHand = null; this.castPalm = null;
    this.launch = new Float64Array(4);     // [x, y, z, 1 if something left the hand this frame]
    this.aimAt = new Float64Array(3); this.aimDir = new Float64Array(3);
    this.form = ''; this.hint = '';
    this.casts = 0;
    this.sky = { rainX: 0, rainZ: 0, rain: 0, radius: 90 };
    // the mark on the ground: where, how wide, which power, which way, how brightly
    this.reticle = { x: 0, z: 0, r: 10, kind: 1, dx: 0, dz: 0, arrow: 0, glow: 0.2 };
    // the black hole: its place, how long it has lived; `pull` 0..1 is how hard it draws, `flash` its last moment
    this.air = null;                          // the aim in the air (main.js: game/airaim.js's point), or none
    this.skyB = new Float32Array(12); this._sky = false;     // the sky brush: the held power aimed at the clouds (as a brush; read by engine _cloudEdits only)
    // (up: how high over the ground it hangs; held: it is being steered this frame)
    this.hole = { on: false, x: 0, y: 0, z: 0, age: 0, charge: 0, pull: 0, flash: 0, eventR: 0, reach: HOLE.reach, deep: HOLE.deep, born: false, up: 4.5, held: false, life: HOLE.life };
    this.shake = 0;                           // how hard the ground is being shaken near the player, 0..1
    // bolts as drawn (x, y, z, age 0..1; age 0: none), and the flash of the last bolt 0..1
    this.bolts = new Float32Array(16); this.flash = 0; this._bolts = [];
    // (bolts 4..7 as bolts; and for each of the eight, three times four: its size, how high it comes from, how many
    // things it branches out onto, its seed | the first thing's x, y, z, - | the second's)
    this.bolts2 = new Float32Array(16); this.boltx = new Float32Array(BOLT.most * 12);
    this._volley = null;                      // a volley coming down (see VOLLEY)
    // ball lightning (see ORB): where it is, how far through its life (s), its drift, whether it is led; its arc now
    // (x, y, z, how far through 0..1); near: a body it has stunned, for the next arc (folk.js sets it). orbF: as drawn,
    // x, y, z, how bright 0..1 | the arc's x, y, z, how bright 0..1
    this.orb = { on: false, x: 0, y: 0, z: 0, age: 0, vx: 0, vz: 0, held: false, seed: 0, arcT: 0, ax: 0, ay: 0, az: 0, arcK: 1, near: null, nearAt: { x: 0, y: 0, z: 0 } };
    this.orbF = new Float32Array(8);
    // how long fast forward and the rewind have been held on (s; see RUSH)
    this._ffT = 0; this._rwT = 0;
    this.thunder = [];                        // bolts that struck this frame (the game plays thunder for them): { x, z, power }
    // puffs of mist (x, z, radius, how thick 0..1; 0: none) and how high each has been lifted off the ground (m)
    this.fogs = new Float32Array(FOG.most * 4); this.fogRise = new Float32Array(FOG.most); this.fogSteam = new Uint8Array(FOG.most); this._fogs = [];
    // banks of fog (mist over a wide area): x, z, radius, how thick 0..1 (0: none) | the radius inside which each is
    // at its thickest (m); and the clearings the other powers make in them: x, z, radius, how far open 0..1 (0: none)
    this.banks = new Float32Array(BANK.most * 4); this.bankIn = new Float32Array(BANK.most); this.clears = new Float32Array(BANK.clears * 4);
    // the same for the simulation, as entries like the puffs': x, z, radius, how thick (a clearing: below nought)
    this.wide = new Float32Array((BANK.most + BANK.clears) * 4);
    this._banks = []; this._bank = null;      // (the bank the power being held feeds)
    this._slot = new Array(BANK.most).fill(null);
    this._clears = []; for (let k = 0; k < BANK.clears; k++) this._clears.push({ by: -1, x: 0, z: 0, r: 0, k: 0, on: false });
    this._mid = 0;                            // the middle of the map (the whole map's fog lies about it)
    this.windAt = (x, z, out = [0, 0]) => { out[0] = 0; out[1] = 0; return out; };   // the weather's wind at a spot, m/s (the game sets this; out: written into)
    this._w = [0, 0];                         // (one array the per-frame callers of windAt write into: no garbage)
    // the portals: entrance x, z, half-width (both), how far open 0..1 | exit x, z, seconds left, 1 when there are two
    // | the entrance's facing, the exit's facing (yaw, radians), the ground under the entrance's foot, under the exit's.
    // The exit is a whole number of map cells from the entrance: portalCells is that offset (di, dj). portalGen
    // counts the portals made (a reader that keeps a side of each knows to start again when it changes).
    this.portals = new Float32Array(12); this.portalCells = [0, 0]; this.portalGen = 0;
    this._carry = { x: 0, y: 0, z: 0, vx: 0, vz: 0, turn: 0, dy: 0 };     // (portalCarry's answer: one object, rewritten)
    this._ends = []; this._pr = 0; this._plife = 0; this._hold = null;      // (the ends, oldest first: [0] the entrance)
    // the bends (see BEND), oldest first: { ax, az, ay, bx, bz, by (its ends and the ground under them), w (half width, m), k (what a metre along it covers), on
    // (0..1, coming on and fading; g: how far it has come on), life (s left once let go), held }; bendAt's answer (one object, rewritten)
    this.bends = []; this._bendOut = { m: 1, ux: 1, uz: 0 };
    this.blink = null;                        // where the player blinks to, on the frame of the tap: { x, z }
    this._next = 0;                           // seconds until the next puff of mist
    // the storms (see STORM): as the sky and the simulation are told them; the storms themselves, oldest first; the
    // one being held
    this.storms = new Float32Array(STORM_SLOTS * STORM_FLOATS); this._storms = []; this._held = null; this._aside = null;
    this.stormGreen = new Float32Array(4);      // the greenest storm (see STORM_GREEN): x, z (window m), radius (m), green 0..1
    // what falls straight from the sky in each slot besides the rain its call wrings out of the air, m of water a
    // second (only slot 3, the Water's rain or a wide freeze's snow, has any; see _skyFall)
    this.falls = new Float32Array(STORM_SLOTS); this._fallAge = 0;
    this.skyWind = null;                      // the weather's own wind, m/s: () => [x, z] (the game sets this): storms drift with it
    this._rang = false;                       // a crush being held has sent its ring of force
    this._chain = null;                       // bolts striking one after another along a line
    this.map = null;                          // the map, for where a bolt strikes (the highest thing near) and its cells
    // What lies at the aim, and at one more spot the powers ask the simulation about (`watch`: the whirl that walks
    // by itself): water (m deep), fire 0..1, heat (degrees). The game fills them from the simulation's report, a few
    // frames old (main.js: the aim's probe, and the third, which was free); in a test without the game they stay 0.
    this.aimIs = { water: 0, fire: 0, heat: 0 };
    this.watch = { on: false, x: 0, z: 0, water: 0, fire: 0, heat: 0, tag: '' };      // (tag: which whirl it is at)
    this.sword = new Sword(this);             // the Sword (game/sword.js): its records, events and abilities
    this.clock = { pace: 1, look: 0 };        // how time runs for the world's one clock, and the sky's look (see _clock)
    this.bankNo = 0; this.bankNew = null;     // how many banks casts have made, and the newest (for the folk: main.js)
    // the held power's aim this frame (x, z) and a frame ago (px, pz), whether a cast is being followed and whether it
    // is aimed in the air (see FOLLOW); _st: _stroke's answer (rewritten each time)
    this._fol = { on: false, sky: false, x: 0, z: 0, px: 0, pz: 0 };
    this._st = { x0: 0, z0: 0, k: 1 };
  }
  setMap(map) { this.map = map; }
  // The window the simulation holds has moved through the world by (dx, dz) m: everything held in its coordinates
  // moves the other way.
  shift(dx, dz) {
    const b = this.b;
    for (let i = 0; i < 8; i++) { const k = i * 12; b[k] -= dx; b[k + 1] -= dz; b[k + 8] -= dx; b[k + 9] -= dz; }
    for (const p of this.pulses) { p.args[0] -= dx; p.args[1] -= dz; p.args[10] -= dx; p.args[11] -= dz; }
    this.craters.shift(dx, dz);
    this.sky.rainX -= dx; this.sky.rainZ -= dz; this.reticle.x -= dx; this.reticle.z -= dz;
    this.hole.x -= dx; this.hole.z -= dz; this.watch.x -= dx; this.watch.z -= dz;
    for (let i = 0; i < 4; i++) { this.bolts[i * 4] -= dx; this.bolts[i * 4 + 2] -= dz; this.bolts2[i * 4] -= dx; this.bolts2[i * 4 + 2] -= dz; }
    for (const bt of this._bolts) { bt.s[0] -= dx; bt.s[2] -= dz; bt.s[4] -= dx; bt.s[6] -= dz; }
    { const o = this.orb; o.x -= dx; o.z -= dz; o.ax -= dx; o.az -= dz; if (o.near) o.near = null; if (this._volley) { this._volley.x -= dx; this._volley.z -= dz; } }
    for (let i = 0; i < this.fogs.length / 4; i++) { this.fogs[i * 4] -= dx; this.fogs[i * 4 + 1] -= dz; }
    this.portals[0] -= dx; this.portals[1] -= dz; this.portals[4] -= dx; this.portals[5] -= dz;
    for (const o of this._fogs) { o.px -= dx; o.pz -= dz; }
    for (const o of [...this._bolts, ...this._fogs, ...this._banks, ...this._clears, ...this._ends, ...this.thunder, ...this._storms]) { o.x -= dx; o.z -= dz; }
    for (let i = 0; i < BANK.most; i++) { this.banks[i * 4] -= dx; this.banks[i * 4 + 1] -= dz; }
    for (let i = 0; i < BANK.clears; i++) { this.clears[i * 4] -= dx; this.clears[i * 4 + 1] -= dz; }
    for (let i = 0; i < BANK.most + BANK.clears; i++) { this.wide[i * 4] -= dx; this.wide[i * 4 + 1] -= dz; }
    if (this._aside) { this._aside.st.x -= dx; this._aside.st.z -= dz; }
    if (this._chain) { this._chain.x -= dx; this._chain.z -= dz; }
    if (this.blink) { this.blink.x -= dx; this.blink.z -= dz; }
    for (const b of this.bends) { b.ax -= dx; b.az -= dz; b.bx -= dx; b.bz -= dz; }
    for (const b of this.wb.list) { b.x -= dx; b.z -= dz; }
    for (const bl of this.balls) { bl.x -= dx; bl.z -= dz; if (bl.px !== undefined) { bl.px -= dx; bl.pz -= dz; } if (bl.lx !== undefined) { bl.lx -= dx; bl.lz -= dz; } }
    { const f = this._fol; f.x -= dx; f.z -= dz; f.px -= dx; f.pz -= dz; }
    this.sword.shift(dx, dz);
  }
  reset() {
    this.b.fill(0); this.craters.clear(); this._launchIn = 0; this._pendBall = null; this._tapAt = -9; for (const p of this.pulses) { p.t = 0; p.vx = p.vz = 0; } this.balls.length = 0; this._ball = null; this.lastBurst = null; this.active = -1; this._rang = false; this.charge = 0; this.might = 0; this.over = 0; this.sent = false; this.hole.on = false; this.hole.charge = 0; this.hole.pull = 0;
    this._bolts.length = 0; this._fogs.length = 0; this._chain = null; this.flash = 0; this._volley = null; this.orb.on = false; this.orb.near = null; this._ffT = this._rwT = 0;
    this._banks.length = 0; this._bank = null; this._slot.fill(null); this.banks.fill(0); this.bankIn.fill(0); this.clears.fill(0); this.wide.fill(0);
    for (const c of this._clears) { c.by = -1; c.k = 0; c.on = false; }
    this._storms.length = 0; this._held = null; this._aside = null; this.storms.fill(0); this.falls.fill(0); this._fallAge = 0;
    this._ends.length = 0; this._pr = 0; this._plife = 0; this._hold = null; this.blink = null; this.bends.length = 0;
    this.bolts.fill(0); this.bolts2.fill(0); this.boltx.fill(0); this.orbF.fill(0); this.fogs.fill(0); this.fogRise.fill(0); this.fogSteam.fill(0); this.portals.fill(0); this.portalCells[0] = this.portalCells[1] = 0;
    this.sword.reset(); this.wb.reset(); this._wbOut = null; this._wbKeep = 0;
    this.clock.pace = 1; this.clock.look = 0;
    this._fol.on = false;
  }
  // The held power's stroke this frame (see FOLLOW): it starts where its middle was a frame ago (x0, z0) and each spot
  // of it takes k of the strength. A power not being followed, over the whole map or aimed at the clouds, or one that
  // jumped further than a stroke may run, is a round area as before (x0, z0 its middle, k 1).
  _stroke(mx, mz, R, whole) {
    const f = this._fol, S = this._st;
    S.x0 = mx; S.z0 = mz; S.k = 1;
    if (!f.on || whole || this._sky) return S;
    const L = hyp(mx - f.px, mz - f.pz);
    if (L < 1e-3 || L > FOLLOW.longest) return S;
    S.x0 = f.px; S.z0 = f.pz; S.k = FOLLOW.chord * R / (FOLLOW.chord * R + L);
    return S;
  }

  // A thing the thumb steers eases to the speed it is asked for (see STEER)
  _steer(p, vx, vz, tau, dt) { const e = 1 - Math.exp(-Math.max(dt, 0) / tau); p.vx += (vx - p.vx) * e; p.vz += (vz - p.vz) * e; }

  _set(slot, x, z, r, kind, dx, dz, s, mode, x0, z0, y, last) {
    // (the held power aimed at the clouds: into the sky brush, not onto the ground)
    if (slot === 0 && this._sky) { this.b[3] = 0; this.b[6] = 0; const q = this.skyB; q[0] = x; q[1] = z; q[2] = r; q[3] = kind; q[4] = dx; q[5] = dz; q[6] = s; q[7] = mode; q[8] = x0; q[9] = z0; q[10] = y; q[11] = last; return; }
    const b = this.b, k = slot * 12;
    b[k] = x; b[k + 1] = z; b[k + 2] = r; b[k + 3] = kind; b[k + 4] = dx; b[k + 5] = dz; b[k + 6] = s; b[k + 7] = mode; b[k + 8] = x0; b[k + 9] = z0; b[k + 10] = y; b[k + 11] = last;
  }
  _clear(slot) { this.b[slot * 12 + 3] = 0; this.b[slot * 12 + 6] = 0; }
  // A pulse rings on for `seconds`, its strength fading over the second half (keep: it does not fade); grow: its
  // mode grows this much a second (a ring's radius). x0, z0: where a stroke starts (none: a round area).
  // It stays where it is put unless it is given a speed (p.vx, p.vz, m/s) after.
  // Which of the seven slots it gets (the one rule, written once):
  // - a tap, a strike or a ring always gets one: a free slot; with none free, the place of a tap or ring in its last
  //   half second (it has all but faded); failing that the oldest lingering thing gives way to it; failing that the
  //   one nearest its end, as it always was;
  // - a thing that lasts (linger: a wind let go, a walking tornado, a moon patch ...; high: a storm's gusts, which
  //   hold theirs for minutes) takes a free slot only while fewer than LASTING_MOST of the seven hold lasting things;
  //   beyond that the oldest lingering thing gives way to it (never a storm's gusts), so three slots are always
  //   left to the taps and rings.
  // (high: of the free slots, the last one, so that the driven winds let go before the gusts keep their order,
  // which the sky's push on the clouds follows)
  _pulse(seconds, x, z, r, kind, dx, dz, s, mode, y, last, x0, z0, grow = 0, keep = false, high = false, linger = false) {
    const L = this.pulses; let free = null, soon = null, oldest = null, lasting = 0;
    for (let i = 0; i < L.length; i++) {
      const q = L[i];
      if (q.t <= 0) { if (!free || high || q.t < free.t) free = q; continue; }
      if (q.gust || q.linger) { lasting++; if (q.linger && (!oldest || q.no < oldest.no)) oldest = q; }
      else if (!soon || q.t < soon.t) soon = q;
    }
    let p;
    if (high || linger) p = lasting >= LASTING_MOST && oldest ? oldest : free || soon || oldest;
    else p = free || (soon && soon.t < 0.5 ? soon : oldest) || soon;
    if (!p) { p = L[0]; for (const q of L) if (q.t < p.t) p = q; }      // (every slot a storm's gusts: cannot be, there are three storms at most)
    p.t = seconds; p.T = seconds; p.grow = grow; p.keep = keep; p.vx = 0; p.vz = 0; p.wob = rnd() * 6.2832;
    p.linger = linger; p.gust = high; p.no = ++this._no; p.tag = ''; p.tail = 0; p.age = 0; p.held = false; p.spread = 0;
    const a = p.args; a[0] = x; a[1] = z; a[2] = r; a[3] = kind; a[4] = dx; a[5] = dz; a[6] = s; a[7] = mode; a[8] = y; a[9] = last;
    a[10] = x0 === undefined ? x : x0; a[11] = z0 === undefined ? z : z0;
    return p;
  }
  // The lingering thing with this tag that is still running (the walking tornado, the moon patch ...), or none.
  _tagged(tag) { for (const p of this.pulses) if (p.t > 0 && p.tag === tag) return p; return null; }
  // A new thing has been done: the game stops telling how (the black hole led).
  _found(key) { if (!this.found.has(key)) this.found.add(key); }
  // The sideways pull of the gathers being held and of the black hole at a spot, m/s2 (x, z into out), as the
  // simulation works it out (gravityWant in gpu/wgsl/sim.js; without the turning): for what the simulation does not
  // carry, the pieces the Sword has cut.
  pullAt(x, z, out) {
    const b = this.b, hole = this.hole; let px = 0, pz = 0;
    for (let k = 0; k < 8; k++) {
      const o = k * 12; if (b[o + 3] !== 4 || b[o + 7] !== 2 || b[o + 6] <= 0) continue;
      const ox = b[o] - x, oz = b[o + 1] - z, d = hyp(ox, oz), R = Math.max(b[o + 2], 0.01);
      const f = b[o + 6] * areaOf(d, gatherReach(R, b[o + 11])) * smoothstep(0.05, 0.4, d / R) / Math.max(d, 0.5);
      px += ox * f; pz += oz * f;
    }
    if (hole.on && hole.pull > 0) {
      const ox = hole.x - x, oz = hole.z - z, d = hyp(ox, oz), f = 150 * hole.pull * clamp(1 - d / hole.reach, 0, 1) * smoothstep(0, 4, d) / Math.max(d, 0.5);
      px += ox * f; pz += oz * f;
    }
    out[0] = px; out[1] = pz; return out;
  }
  _height(x, z) { return this.map ? this.map.solidAt(x, z) : 0; }
  _cell() { return this.map && this.map.cell ? this.map.cell : 1; }
  // how thick the tree crowns are at a spot 0..1 (as the map was built: the CPU does not see them burn)
  _crown(x, z) {
    const m = this.map;
    if (!m || !m.soil || !m.n) return 0;
    const n = m.n, i = clamp(Math.floor(x / m.cell), 0, n - 1), j = clamp(Math.floor(z / m.cell), 0, n - 1);
    return m.soil[(j * n + i) * 4 + 3] || 0;
  }

  // How time runs at a spot, read from the time brushes as the simulation reads them: scale is its pace (1 as
  // usual, under 1 slowed, 0.02 stopped, over 1 fast forward); rewind 0..1 is how hard the spot is drawn back.
  timeAt(x, z) {
    let scale = 1, rewind = 0;
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, s = b[o + 6];
      if (b[o + 3] !== 16 || s <= 0) continue;
      const f = areaOf(hyp(x - b[o], z - b[o + 1]), b[o + 2]) * timeSide(b, o, x, z);
      if (f <= 0) continue;
      const mode = Math.round(b[o + 7]);
      if (mode === 1) scale = Math.max(scale, 1 + Math.min(s, RUSH.sim - 1) * f);
      else if (mode === 2) rewind = Math.max(rewind, s * f);
      else scale *= 1 - s * f;
    }
    // (one object, written afresh on each call: no garbage per frame; read it before the next call)
    // (back: how fast it goes back, past 1 for a rewind held on: see RUSH)
    const t = this._time || (this._time = { scale: 1, rewind: 0, back: 0 }); t.scale = scale; t.rewind = Math.min(1, rewind); t.back = Math.min(RUSH.back, rewind);
    return t;
  }
  // How hard the fallen are brought back at a spot (see REVIVE): Bloom's Revive there (its strength 0..1), or 1 where
  // time is turned back hard (a rewind of 0.5 or more). 0: nothing brings them back here. (Read per creature and per
  // cut half each frame: eight brushes looked at, nothing made.)
  reviveAt(x, z) {
    const b = this.b; let s = 0;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, v = b[o + 6]; if (v <= 0) continue;
      const kind = b[o + 3];
      if (kind === 9 && Math.round(b[o + 7]) === 4) { if (hyp(x - b[o], z - b[o + 1]) < b[o + 2]) s = Math.max(s, Math.min(1, v)); }
      else if (kind === 16 && Math.round(b[o + 7]) === 2 && v * areaOf(hyp(x - b[o], z - b[o + 1]), b[o + 2]) * timeSide(b, o, x, z) >= 0.5) s = 1;
    }
    return s;
  }
  // Where Bloom's Revive is cast now (the strongest), for bringing back the lost: { x, z, r, s } (one object, written
  // afresh each call), or null
  reviveSpot() {
    const b = this.b; let best = -1;
    for (let k = 0; k < 8; k++) { const o = k * 12; if (b[o + 3] === 9 && Math.round(b[o + 7]) === 4 && b[o + 6] > 0 && (best < 0 || b[o + 6] > b[best * 12 + 6])) best = k; }
    if (best < 0) return null;
    const o = best * 12, q = this._rvSpot || (this._rvSpot = { x: 0, z: 0, r: 0, s: 0 }); q.x = b[o]; q.z = b[o + 1]; q.r = b[o + 2]; q.s = b[o + 6];
    return q;
  }
  // ---- the doorways, as the game, the folk and the drawing ask about them. k: 0 the way in, 1 the way out.
  // How far (m) a spot lies in front of portal k (behind: below 0). Unchanged by a window move.
  portalSide(k, x, z) {
    const p = this.portals, o = k * 4, y = p[8 + k];
    return (x - p[o]) * Math.sin(y) - (z - p[o + 1]) * Math.cos(y);
  }
  // Whether the doorway k can take anything through now: both are there, more than half open, and it is not being
  // held (a doorway dragged about does not sweep things through).
  portalOpen(k) { const p = this.portals; return p[7] >= 1 && p[3] > 0.5 && !this._hold && k >= 0 && k <= 1; }
  // Whether something that was s0 in front of doorway k and is now at (x, y, z), s1 in front of it, has gone through:
  // from its front to its back, inside the oval (y: the height of its middle; undefined: anything low on the ground).
  portalCross(k, s0, s1, x, y, z) {
    // (a step across the plane of more than PORTAL_STEP is a jump past it, a blink or a throw, not a passage)
    if (!(s0 > 0 && s1 <= 0) || s0 - s1 > PORTAL_STEP || !this.portalOpen(k)) return false;
    // (the oval as drawn: smaller while it opens or closes)
    const p = this.portals, o = k * 4, r = p[2] * (0.25 + 0.75 * Math.min(1, p[3])), yw = p[8 + k];
    const t = (x - p[o]) * Math.cos(yw) + (z - p[o + 1]) * Math.sin(yw);
    if (y === undefined) return Math.abs(t) < r;
    const H = PORTAL_TALL * r, h = y - p[10 + k] - (0.5 - PORTAL_SINK) * H;
    return (t / r) ** 2 + (h / (0.5 * H)) ** 2 < 1;
  }
  // Something gone into doorway k at (x, y, z), moving (vx, vz), comes out of the other's front: its place carried
  // by the pair (turned by turn = the other's facing - this one's + pi, the height by the grounds' difference), its
  // way turned as much, its speed kept. Writes this._carry and returns it (no garbage).
  portalCarry(k, x, y, z, vx, vz) {
    const p = this.portals, a = k * 4, b = (1 - k) * 4, turn = p[9 - k] - p[8 + k] + Math.PI;
    const c = Math.cos(turn), s = Math.sin(turn), ox = x - p[a], oz = z - p[a + 1], o = this._carry;
    o.x = p[b] + ox * c - oz * s; o.z = p[b + 1] + ox * s + oz * c;
    o.dy = p[11 - k] - p[10 + k]; o.y = y + o.dy;
    o.vx = vx * c - vz * s; o.vz = vx * s + vz * c; o.turn = turn;
    return o;
  }
  // A point aimed at the foot of either doorway (a bolt striking, a puff drifting in): where it comes out (a little
  // in front of the other's foot, turned as the pair turns), in this._carry; null if it is not in either doorway.
  portalPoint(x, z) {
    const p = this.portals; if (!this.portalOpen(0)) return null;
    for (let k = 0; k < 2; k++) {
      const yw = p[8 + k], o = k * 4, s = this.portalSide(k, x, z), t = (x - p[o]) * Math.cos(yw) + (z - p[o + 1]) * Math.sin(yw);
      if (s > -0.3 && s < Math.max(1.5, 0.15 * p[2]) && Math.abs(t) < p[2]) {      // (in front: nothing through the back)
        const c = this.portalCarry(k, x, 0, z, 0, 0), yo = p[9 - k];
        c.x += Math.sin(yo) * 1.5; c.z -= Math.cos(yo) * 1.5;
        return c;
      }
    }
    return null;
  }
  // How time runs for what has one clock for the whole world (the sway of the trees, the ripples on the water, the
  // waves over the grass, the weather, the clouds' drift): time as it is at the eye, each area of bent time counted
  // by how wide it is (one of 60 m or less not at all: only what is in it changes; from 400 m up in full: the eye
  // inside it sees nothing but it). Written into this.clock: pace (1 as usual, 0.02 stopped, up to 8 hurried, below
  // nought backward: rewound in full, one and a half times as fast as it ran) and look (what the sky is tinted as:
  // 1 slowed, 2 sped up, 3 turned back, 4 stopped, and how strongly as the part after the point; 0: as usual).
  _clock(x, z) {
    let scale = 1, rewind = 0, look = 0, most = 0;
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, s = b[o + 6];
      if (b[o + 3] !== 16 || s <= 0) continue;
      const f = areaOf(hyp(x - b[o], z - b[o + 1]), b[o + 2]) * smoothstep(WIDE_CLOCK[0], WIDE_CLOCK[1], b[o + 2]);
      if (f <= 0) continue;
      const mode = Math.round(b[o + 7]);
      if (mode === 1) scale = Math.max(scale, 1 + s * f);
      else if (mode === 2) rewind = Math.max(rewind, Math.min(1, s) * f);
      else scale *= 1 - Math.min(s, 0.99) * f;
      // (the sky takes the look of the one that holds the eye most, as strongly as the ground inside it is tinted)
      const shown = timeShown(s, mode, b[o + 2], b[o + 11]) * f;
      if (shown > most) { most = shown; look = (mode === 3 ? 4 : mode + 1) + Math.min(0.999, shown); }
    }
    // (a stop and a rewind over the same spot: the rewind wins, never faster backward than its own -1.5)
    this.clock.pace = clamp(Math.min(scale, RUSH.sky) * (1 - rewind) - 1.5 * rewind, -1.5, RUSH.sky); this.clock.look = look;
  }

  // ---- lightning: a bolt strikes the tallest thing within `look` m of where it is aimed (a crown, a crest, a
  // rock). Forty spots are looked at, spread evenly over the reach (a spiral out from the aim), and a few more round
  // the best of them. Each counts by its height, a crown 9 m more, less a little for being further off (5 m off
  // costs a third of a metre, 20 m off nearly six).
  // how: none for a plain bolt (the old look, PLAIN); GIANT_HOW for the giant one (the old look, GIANT); QUIET for one
  // of a volley (the new look, BOLT; no ring of force: two dozen of them would take every slot of the brushes)
  // top: how high over where it strikes it comes from (m; none: its look's own, PLAIN.top for a plain one); a bolt out
  // of a cloud gives its own (see CLOUD_BOLT)
  _strike(x, z, power, look = 6, lit = 1, how = null, top = null) {
    let bx = x, bz = z;
    if (this.map && look > 0) {
      const m = this.map, score = (px, pz) => m.solidAt(px, pz) + 9 * this._crown(px, pz) - ((px - x) ** 2 + (pz - z) ** 2) / 70;
      let best = score(x, z);
      const a0 = rnd() * 6.2832;
      for (let k = 0; k < 40; k++) {
        const d = Math.sqrt((k + 0.5) / 40) * look, a = a0 + k * 2.39996, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = score(px, pz);
        if (h > best) { best = h; bx = px; bz = pz; }
      }
      // (the spots are about a quarter of the reach apart: a few tries within half that round the best find its top)
      const near = 0.15 * look;
      for (let k = 0; k < 6; k++) {
        const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * near, px = bx + Math.cos(a) * d, pz = bz + Math.sin(a) * d, h = score(px, pz);
        if (h > best) { best = h; bx = px; bz = pz; }
      }
    }
    // a gather being held near draws the bolt to its middle; so does the black hole, from as far as it pulls
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      // (from DRAWN m, or from as far as it pulls if that is further)
      if (b[o + 3] === 4 && b[o + 7] === 2 && b[o + 6] > 0 && hyp(b[o] - bx, b[o + 1] - bz) < Math.max(DRAWN, gatherReach(b[o + 2], b[o + 11]))) { bx = b[o]; bz = b[o + 1]; break; }
    }
    const hole = this.hole;
    if (hole.on && hyp(hole.x - bx, hole.z - bz) < hole.reach) { bx = hole.x; bz = hole.z; }
    // one that falls in a portal strikes out of the other
    const out = this.portalPoint(bx, bz); if (out) { bx = out.x; bz = out.z; }
    const y = this._height(bx, bz), giant = how === GIANT_HOW, quiet = how === QUIET;
    this._pulse(giant ? GIANT.hold : STRIKE_S, bx, bz, giant ? GIANT.heat : 2.2 + 2.6 * power, 6, 0, 0, giant ? GIANT.burn * power : power, 0, y, 1);
    // and a ring of force runs out from where it struck: a small one (the giant's: a blast)
    if (giant) {
      this._pulse(GIANT.ring / RING_SPEED + 0.3, bx, bz, GIANT.ring, 15, 0, 0, GIANT.push * power, 0, y, 0, undefined, undefined, RING_SPEED);
      // (the giant digs a crater where it strikes, not under water, where its blast spends itself: game/crater.js
      // CRATER.giant; a plain bolt's pit would be under a cell)
      if (!((this.waterAt(bx, bz) || 0) > 0.05)) this.craters.add(bx, bz, CRATER.giant * power);
    } else if (!quiet) this._pulse(0.4, bx, bz, 7, 15, 0, 0, 0.35 * power, 0, y, 0, undefined, undefined, RING_SPEED);
    // (the volley's bolts in the new look, every other in the old: see BOLT, PLAIN)
    const bt = { x: bx, y, z: bz, age: 0, nu: quiet, life: quiet ? BOLT.life : giant ? GIANT.life : PLAIN.life, size: giant ? GIANT.size : 1,
      top: top > 0 ? top : quiet ? BOLT.top : giant ? GIANT.top : PLAIN.top, n: 0, s: [0, 0, 0, 0, 0, 0, 0, 0], seed: Math.floor(rnd() * 997) };
    if (this.map && quiet && rnd() < BOLT.side) this._sides(bt, look, power);
    this._bolts.push(bt);
    if (this._bolts.length > BOLT.most) this._bolts.shift();
    this.flash = Math.max(this.flash, (0.4 + 0.6 * power) * lit * (giant ? GIANT.flash : 1));      // (lit: how much of its flash reaches the eye, see _stormsStep)
    // (wet: it struck standing water, which carries it to whoever is in the water: folk.js WET_BOLT)
    this.thunder.push({ x: bx, z: bz, power, roll: giant ? GIANT.roll : undefined, hit: giant ? GIANT.hit : undefined, wet: (this.waterAt(bx, bz) || 0) > 0.3 });
    // the mist it strikes through is thinned
    for (const p of this._fogs) if (hyp(p.x - bx, p.z - bz) < p.r) p.d -= 0.1;
    for (const p of this._banks) if (hyp(p.x - bx, p.z - bz) < p.r) p.d -= 0.1 * Math.min(1, (20 / p.r) ** 2);     // (a bank: by how little of it a bolt reaches)
  }

  // How high over the land at (x, z) a bolt out of the cloud there starts (see CLOUD_BOLT): `into` m over the clouds'
  // base there (base: that base, window y, when the caller knows it; else the clouds' own, cloudBaseAt), at least
  // PLAIN.top m; PLAIN.top where the clouds are not known (tests; the first frames, before the clouds are out: null,
  // which is not a number to compare, since null > -1e6 holds in JS).
  cloudTop(x, z, base = null) {
    const b = base ?? (this.cloudBaseAt ? this.cloudBaseAt(x, z) : null);
    if (b == null || !(b > -1e6)) return PLAIN.top;
    return clamp(b - this._height(x, z) + CLOUD_BOLT.into, PLAIN.top, CLOUD_BOLT.most);
  }
  // A flash inside the cloud over (x, z) (see SHEET): a bolt with no channel (top 0: wgsl/streaks.js draws none, the
  // land is not lit under it), standing 60 m under the clouds' base there, so that the clouds' march, which lights
  // them from every bolt from its foot up to the layer's base, lights only the cloud.
  _sheet(x, z, power, lit = 1) {
    const g = this._height(x, z), cb = this.cloudBaseAt ? this.cloudBaseAt(x, z) : null, y = cb != null && cb > -1e6 ? Math.max(g, cb - 60) : g + PLAIN.top - 60;
    const bt = { x, y, z, age: 0, nu: false, life: SHEET.life, size: 1, top: 0, n: 0, s: [0, 0, 0, 0, 0, 0, 0, 0], seed: Math.floor(rnd() * 997) };
    this._bolts.push(bt);
    if (this._bolts.length > BOLT.most) this._bolts.shift();
    this.flash = Math.max(this.flash, SHEET.flash * (0.4 + 0.6 * power) * lit);
  }

  // A bolt's branches find the tallest things round where it struck (see BOLT): up to two, apart from each other,
  // each struck too (a strike that hurts what stands there, and heat while a brush is free: two dozen bolts of a
  // volley would take every brush), as its own thing in the bolt's drawing (bt.s: x, y, z, - of each, y at the top
  // of what it struck: a crown's top).
  _sides(bt, look, power) {
    const m = this.map, R = Math.max(12, look * BOLT.reach), a0 = rnd() * 6.2832;
    let h1 = -1e9, x1 = 0, z1 = 0, h2 = -1e9, x2 = 0, z2 = 0;
    for (let k = 0; k < 40; k++) {
      const d = 3 + Math.sqrt((k + 0.5) / 40) * (R - 3), a = a0 + k * 2.39996, px = bt.x + Math.cos(a) * d, pz = bt.z + Math.sin(a) * d;
      const h = m.solidAt(px, pz) + 9 * this._crown(px, pz) - 0.04 * d;
      if (h < bt.y + BOLT.rise) continue;
      if (h > h1) { if (hyp(px - x1, pz - z1) > 5) { h2 = h1; x2 = x1; z2 = z1; } h1 = h; x1 = px; z1 = pz; }
      else if (h > h2 && hyp(px - x1, pz - z1) > 5) { h2 = h; x2 = px; z2 = pz; }
    }
    const hits = [[h1, x1, z1], [h2, x2, z2]];
    for (const [h, px, pz] of hits) {
      if (h < -1e8) continue;
      const gy = this._height(px, pz), o = bt.n * 4;
      bt.s[o] = px; bt.s[o + 1] = gy + 9 * this._crown(px, pz); bt.s[o + 2] = pz; bt.n++;
      if (this.pulses.some(q => q.t <= 0)) this._pulse(STRIKE_S, px, pz, 1.5 + 1.5 * power, 6, 0, 0, power * BOLT.share, 0, gy, 1);
      this.thunder.push({ x: px, z: pz, power: power * BOLT.share });
    }
  }
  // Ball lightning (see ORB): made where it is aimed if there is none, else the one there is led toward the aim
  _orbAt(x, z, gy, dt, held) {
    const o = this.orb;
    if (!o.on) { o.on = true; o.x = x; o.z = z; o.y = gy + ORB.hover; o.age = 0; o.vx = 0; o.vz = 0; o.seed = rnd() * 100; o.arcT = 0; o.arcK = 1; o.near = null; }
    if (held) {
      const ex = x - o.x, ez = z - o.z, d = hyp(ex, ez);
      if (d > 1e-6 && dt > 0) {
        const want = Math.min(ORB.led, d / ORB.settle), e = 1 - Math.exp(-dt / ORB.ease);
        o.vx += (ex / d * want - o.vx) * e; o.vz += (ez / d * want - o.vz) * e;
        // (never past the aim: it stops there)
        const mx = o.vx * dt, mz = o.vz * dt;
        if (mx * ex + mz * ez >= d * d) { o.x = x; o.z = z; o.vx = o.vz = 0; } else { o.x += mx; o.z += mz; }
      } else if (dt > 0) { const e = 1 - Math.exp(-dt / ORB.ease); o.vx -= o.vx * e; o.vz -= o.vz * e; }
      o.age = Math.min(o.age, ORB.life - ORB.tail - 4);     // (held, it does not near its end)
    }
    o.held = held;
  }
  // Each frame: it drifts (let go) with the wind and wanders, bobs over the ground, crackles, and fades at its end;
  // written out for the drawing (orbF)
  _orbStep(dt) {
    const o = this.orb, F = this.orbF;
    if (!o.on) { F.fill(0); return; }
    const t = dt * this.timeAt(o.x, o.z).scale;
    if (!o.held) {
      o.age += t;
      const w = this.windAt(o.x, o.z, this._w) || this._w, k = Math.min(1, t * 0.6);
      const wx = (w[0] || 0) * ORB.drift + Math.sin(o.age * 0.7 + o.seed) * 0.8, wz = (w[1] || 0) * ORB.drift + Math.cos(o.age * 0.9 + o.seed * 1.3) * 0.8;
      o.vx += (wx - o.vx) * k; o.vz += (wz - o.vz) * k;
      o.x += o.vx * t; o.z += o.vz * t;
    }
    const want = this._height(o.x, o.z) + ORB.hover + 0.4 * Math.sin(o.age * 2.3 + o.seed);
    o.y += (want - o.y) * Math.min(1, t * 3);
    if (o.age >= ORB.life) { o.on = false; o.near = null; F.fill(0); return; }
    // (an arc: to a body it has stunned, if there is one, every other time; else to the tallest of a few spots near)
    o.arcT -= t; o.arcK += t / 0.12;
    if (o.arcT <= 0) {
      o.arcT = ORB.arc * (0.4 + 1.2 * rnd()); o.arcK = 0;
      if (o.near && rnd() < 0.6) { o.ax = o.near.x; o.ay = o.near.y; o.az = o.near.z; }
      else {
        let best = -1e9;
        for (let k = 0; k < 4; k++) {
          const a = rnd() * 6.2832, d = 1.5 + rnd() * (ORB.stun * 0.6), px = o.x + Math.cos(a) * d, pz = o.z + Math.sin(a) * d;
          const h = (this.map ? this.map.solidAt(px, pz) : 0) + 6 * this._crown(px, pz);
          if (h > best) { best = h; o.ax = px; o.az = pz; o.ay = Math.min(h, o.y + 4); }
        }
      }
    }
    const fade = clamp((ORB.life - o.age) / ORB.tail, 0, 1) * clamp(o.age / 0.25 + 0.3, 0, 1);
    o.near = null;
    F[0] = o.x; F[1] = o.y; F[2] = o.z; F[3] = Math.max(fade, 0.001);
    F[4] = o.ax; F[5] = o.ay; F[6] = o.az; F[7] = o.arcK < 1 ? (1 - o.arcK) * fade : 0;
  }
  // A volley coming down (see VOLLEY): its next bolts, at random over its area
  _volleyStep(dt, mapSize) {
    const v = this._volley; if (!v) return;
    v.wait -= dt;
    while (v.wait <= 0 && v.left > 0) {
      const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * v.R;
      const px = clamp(v.x + Math.cos(a) * d, 8, mapSize - 8), pz = clamp(v.z + Math.sin(a) * d, 8, mapSize - 8);
      this._strike(px, pz, v.power * (0.7 + 0.3 * rnd()), VOLLEY.look, 1, QUIET);
      v.left--; v.wait += v.every * (0.3 + 1.4 * rnd());
    }
    if (v.left <= 0) this._volley = null;
  }

  // ---- storms
  // The storm the power takes hold of at (x, z): one of about that size already standing there (over the whole map:
  // the one there is), or a new one. One more than there may be takes the place of the one nearest its end.
  _storm(x, z, r, whole) {
    const L = this._storms;
    for (const st of L) {
      if (st.whole !== whole) continue;
      if (whole || (hyp(st.x - x, st.z - z) < 0.5 * Math.max(st.r, r) && r < 2 * st.r && st.r < 2 * r)) {
        // (what it was is kept, in case the thumb slides at once: then it was a chain cast over it, not a hold)
        st.was = st.was || {}; const w = st.was; w.left = st.left; w.T = st.T; w.top = st.top; w.s = st.s; w.x = st.x; w.z = st.z; w.r = st.r;
        st.held = true; st.heldT = 0; this._endGust(st); return st;
      }
    }
    // (the one it ends is kept aside until the new one is sure: if the thumb slides at once, the new one was the start
    // of a chain and is dropped, and the old one comes back)
    this._aside = null;
    if (L.length >= STORM.most) { let k = 0; for (let j = 1; j < L.length; j++) if (L[j].left < L[k].left) k = j; this._endGust(L[k]); this._aside = { st: L[k], at: k }; L.splice(k, 1); }
    // (s: its strength now; top: the strength it was let go with; left, T: seconds of life left, and its whole life,
    // once let go; next: seconds to its next bolt; t: the clock of its gusts; p: the pulse that carries its gusts
    // once let go)
    const st = { x, z, r, whole, s: STORM.low, top: STORM.low, age: 0, heldT: 0, left: 1, T: 0, held: true, next: 0.15, t: rnd() * 20, p: null };
    L.push(st);
    return st;
  }
  _endGust(st) { if (st.p) { st.p.t = 0; st.p = null; } if (st.bp) { st.bp.t = 0; st.bp = null; } st.b = null; }
  // A held storm's downburst (round W10, game/downburst.js): once it is built past STORM_BURST of its strength, one at
  // a time under its cloud, every BURST.every s and at once when it strikes; each a wind brush of BURST_MODE that
  // spreads out from under the column for BURST.life s. W from the cloud's base over the ground there.
  _burstStep(st, d) {
    if (!DOWNBURST) return;
    if (!st.b && st.held && st.s >= STORM_BURST) {
      st.bNext = (st.bNext ?? 0) - d;
      if (st.bNext <= 0) {
        const a = rnd() * 6.2832, q = Math.sqrt(rnd()) * 0.5 * (st.whole ? 300 : st.r), x = st.x + Math.cos(a) * q, z = st.z + Math.sin(a) * q;
        const cb = this.cloudBaseAt ? this.cloudBaseAt(x, z) : null, g = this._height(x, z);
        const H = cb != null && cb > -1e6 ? clamp(cb - g, 600, 3000) : 1500;
        st.b = { x, z, age: 0, R0: clamp(0.5 * (st.whole ? 600 : st.r), BURST.rMin, BURST.rMax), U: BURST.outflow * downdraft(H) * (0.6 + 0.4 * st.s) };
        st.bNext = BURST.every;
      }
    }
    if (!st.b) return;
    const b = st.b; b.age += d;
    if (b.age > BURST.life) { if (st.bp) { st.bp.t = 0; st.bp = null; } st.b = null; return; }
    const R = burstR(b.R0, b.age), U = b.U * burstEnv(b.age);
    if (!st.bp || st.bp.t < 1e5) st.bp = this._pulse(1e6, b.x, b.z, 3 * R, 1, 0, 0, U, BURST_MODE, R, 0.3, undefined, undefined, 0, true, true);
    const a = st.bp.args; a[0] = a[10] = b.x; a[1] = a[11] = b.z; a[2] = 3 * R; a[6] = U; a[7] = BURST_MODE; a[8] = R; st.bp.t = 1e6;
  }
  // Every storm ends at once, its gusts with it (the benchmark, as it moves to its next place: a storm let go there
  // would otherwise strike and gust on into the next minutes of the run, which the old lightning never did)
  endStorms() { for (const st of this._storms) this._endGust(st); this._storms.length = 0; this._held = null; this._aside = null; this.storms.fill(0); }
  // Let go, a storm lives on by itself, the longer the stronger it was built.
  _letGo(st) {
    if (st.heldT >= 0.5) this._aside = null;
    st.held = false; st.top = st.s;
    st.T = st.left = stormLife(st.s);
    if (this._held === st) this._held = null;
  }
  // Each storm runs its course. One let go drifts with the wind (the weather's, and the winds the powers drive
  // over it), is worn down or fed by the powers that reach it (as they mark the clouds: engine._cloudEdits), and
  // weakens toward its end, all at the pace time runs where it stands. Every one strikes, each bolt at the tallest
  // thing within its reach (14 m for a weak bolt, 36 m for the strongest), and brings a gusty wind: the wind blowing
  // there (if there is next to none, from the west), rising to gusts and easing off again every few seconds, harder
  // the stronger the storm (even at its calmest a breeze of over 5 m/s). Then all are written out for the sky and
  // the simulation.
  _stormsStep(dt, player, mapSize) {
    const L = this._storms, b = this.b, hole = this.hole;
    for (let n = L.length - 1; n >= 0; n--) {
      const st = L[n];
      if (st.whole) { st.x = mapSize / 2; st.z = mapSize / 2; st.r = 1e5; }
      // (the whole map's storm is judged where the player is, and counts as 1500 m wide for what reaches it)
      const px = st.whole ? player.x : st.x, pz = st.whole ? player.z : st.z, size = st.whole ? R_MAX : Math.max(st.r, 1);
      const tm = this.timeAt(px, pz), pace = tm.scale;
      // what the powers are doing to it: wear and feed (seconds of its life a second), and the winds driven over it
      let wear = 0, feed = 0, wx = 0, wz = 0, soak = 0;
      for (let k = 0; k < 8; k++) {
        const o = k * 12, kind = b[o + 3], s = b[o + 6];
        if (!kind || s <= 0) continue;
        const r = b[o + 2], md = b[o + 7], last = b[o + 11], d = hyp(b[o] - px, b[o + 1] - pz);
        // (how much of the storm a power reaches: all of it when the mark it leaves on the clouds, some hundreds of
        // metres across, is as wide as the storm; none when it stands clear of it)
        const reach = 300 + 9 * Math.min(r, R_MAX), over = areaOf(d, size + reach) * Math.min(1, (reach / size) ** 2);
        const still = b[o + 4] === 0 && b[o + 5] === 0;
        if (kind === 1) {
          if (md === GUST || md === BURST_MODE) continue;            // (a storm's own gusts and downbursts)
          if (md < 0.5) { const f = areaOf(d, r); wx += b[o + 4] * s * f; wz += b[o + 5] * s * f; if (s > 25) wear += 0.4 * (s - 25) * over; }   // a gale tears at it
          else { const wk = clamp((s * r - 400) / 2500, 0, 1); if (wk > 0.2) feed += 1.2 * wk * over; }                                 // a great whirl's rising air feeds it
        }
        else if (kind === 2) wear += 12 * smoothstep(0.05, 0.5, last) * (0.4 + 0.6 * clamp((r - 4) / 30, 0, 1)) * over;                  // strong heat burns it off
        else if (kind === 4) {
          if (md > 2.5) { if (last > 0.05) wear += 2.4 * s * last * over; else if (last < -0.05) feed += s * -last * over; }             // a crush's sinking air; a lift
          else if (md > 1.5) feed += Math.min(1.6, 0.05 * s) * over;                                                                      // a gather
          else if (md > 0.5) wear += Math.min(10, 1.6 * s) * over;                                                                        // a slam
        }
        else if ((kind === 3 || kind === 7) && k === 0 && md < 0.5 && still && r >= 12) { feed += 2 * Math.min(1, last) * over; soak += Math.min(1, last) * over; }      // wide rain (beyond 50 m the Water's rain is kind 7)
        else if (kind === 5 && still && r >= 12) wear += 3 * Math.min(1, md) * over;                                                      // a wide freeze
      }
      // the black hole swallows a storm within the reach it clears the sky in
      if (hole.on && hyp(hole.x - px, hole.z - pz) < 1600 + size) wear += 15 * hole.pull * Math.min(1, (1600 / size) ** 2);
      const sky = this.skyWind ? this.skyWind() : this.windAt(px, pz, this._w), ax = ((sky && sky[0]) || 0) + wx, az = ((sky && sky[1]) || 0) + wz;
      if (!st.held) {
        st.left -= dt * (pace * (1 + wear) + 40 * tm.rewind);
        if (feed > 0) st.left = Math.min(st.T, st.left + dt * pace * feed);
        // (it is gone at its end, and when it has drifted out of the air the simulation holds)
        if (st.left <= 0 || (!st.whole && (st.x < -0.5 * mapSize || st.z < -0.5 * mapSize || st.x > 1.5 * mapSize || st.z > 1.5 * mapSize))) { this._endGust(st); L.splice(n, 1); continue; }
        st.s = st.top * clamp(st.left / (st.T * STORM.fade), 0, 1);
        if (!st.whole) { const k = STORM.drift * clamp(st.r / 60, 0.15, 1) * dt * Math.min(1, pace); st.x += ax * k; st.z += az * k; }
      }
      st.age += dt * pace;
      // (the rain that has fallen into it: see STORM_GREEN)
      st.soak = soak > 0 ? Math.min(1, (st.soak || 0) + dt * Math.max(pace, 0) * Math.min(soak, 1) / STORM_GREEN.fill) : (st.soak || 0) * Math.exp(-dt * Math.abs(pace) / STORM_GREEN.keep);
      // bolts: more often the stronger it is (held, as the power builds it: one every half second at full strength)
      st.next -= dt * pace;
      if (st.next <= 0) {
        const pw = 0.4 + 0.6 * st.s, a = rnd() * 6.2832, q = Math.sqrt(rnd());
        // (a wide storm's bolts mostly come down within sight of a player standing under it; the rest anywhere in
        // it: a flash and a late rumble)
        const under = st.whole || (st.r > STORM.near && hyp(player.x - st.x, player.z - st.z) < st.r);
        let bx, bz;
        if (under && (st.whole || rnd() < 0.7)) { const d = st.whole && rnd() > 0.7 ? STORM.near + q * 700 : 15 + q * (STORM.near - 15); bx = player.x + Math.cos(a) * d; bz = player.z + Math.sin(a) * d; }
        else { const d = q * st.r * 0.9; bx = st.x + Math.cos(a) * d; bz = st.z + Math.sin(a) * d; }
        // (a storm let go far off lights the sky less: from full within 300 m to nothing at 2.5 km; the one held flashes in full)
        const lit = st.held ? 1 : 1 - smoothstep(300, 2500, hyp(bx - player.x, bz - player.z));
        if ((st.held || st.s >= 0.12) && bx > 8 && bz > 8 && bx < mapSize - 8 && bz < mapSize - 8) this._strike(bx, bz, pw, 14 + 22 * pw, lit, null, this.cloudTop(bx, bz));
        if (st.held && !st.b) st.bNext = 0;      // (a strike under a held storm brings its downburst down now: round W10)
        st.next = st.held ? 2.4 - 2.0 * st.s + rnd() * 0.5 : 2.6 - 1.6 * st.s + rnd() * 1.2;
      }
      // and between its strikes it flashes inside its cloud (see SHEET): anywhere in it (over a player under it,
      // within SHEET.near m of them, and still inside the storm's own cloud when they stand near its rim), lighting
      // the sky as much less as it is further off
      st.sheet = (st.sheet ?? rnd() * SHEET.every[0]) - dt * pace;
      if (st.sheet <= 0) {
        const a = rnd() * 6.2832, q = Math.sqrt(rnd()), under = st.whole || hyp(player.x - st.x, player.z - st.z) < st.r;
        const d = under ? q * Math.min(st.whole ? SHEET.near : st.r, SHEET.near) : q * st.r * 0.9, cx = under ? player.x : st.x, cz = under ? player.z : st.z;
        let sx = cx + Math.cos(a) * d, sz = cz + Math.sin(a) * d;
        if (!st.whole) { const ox = sx - st.x, oz = sz - st.z, ol = hyp(ox, oz), m = 0.9 * st.r; if (ol > m) { sx = st.x + ox * m / ol; sz = st.z + oz * m / ol; } }
        if ((st.held || st.s >= 0.12) && sx > 8 && sz > 8 && sx < mapSize - 8 && sz < mapSize - 8) this._sheet(sx, sz, 0.4 + 0.6 * st.s, 1 - smoothstep(600, 4000, hyp(sx - player.x, sz - player.z)));
        st.sheet = (SHEET.every[0] + (SHEET.every[1] - SHEET.every[0]) * (1 - st.s)) * (0.4 + 1.2 * rnd());
      }
      // its gusts: the brush of the power while it is held, a pulse of its own after (fading out over its last seconds)
      st.t += dt * pace;
      const wl = hyp(ax, az), ux = wl > 0.3 ? ax / wl : 1, uz = wl > 0.3 ? az / wl : 0;
      const gust = 0.55 + 0.45 * Math.sin(st.t * 0.9) * Math.sin(st.t * 0.37 + 1);
      const gr = st.whole ? st.r : Math.max(st.r, 12) * 1.5, gs = (5 + (4 + 16 * st.s) * gust) * (st.held ? 1 : Math.min(1, st.left / 4));
      const gy = this._height(px, pz);
      this._burstStep(st, dt * pace);
      if (st.held) this._set(0, st.x, st.z, gr, 1, ux, uz, gs, GUST, st.x, st.z, gy, 0.3);
      else {
        // (its pulse never runs out while the storm lives, so no tap or strike takes its place: _pulse takes the
        // one nearest its end)
        if (!st.p || st.p.t < 1e5) st.p = this._pulse(1e6, st.x, st.z, gr, 1, ux, uz, gs, GUST, gy, 0.3, undefined, undefined, 0, true, true);
        const a = st.p.args; a[0] = a[10] = st.x; a[1] = a[11] = st.z; a[2] = gr; a[4] = ux; a[5] = uz; a[6] = gs; a[8] = gy; st.p.t = 1e6;
      }
    }
    const o = this.storms; o.fill(0);
    const G = this.stormGreen; G[3] = 0;
    for (const st of L) {
      const gk = (st.soak || 0) * st.s * (st.whole ? 1 : smoothstep(STORM_GREEN.big[0], STORM_GREEN.big[1], st.r));
      if (gk > G[3]) { G[0] = st.whole ? player.x : st.x; G[1] = st.whole ? player.z : st.z; G[2] = st.r; G[3] = gk; }
    }
    for (let k = 0; k < L.length; k++) {
      const st = L[k], j = k * STORM_FLOATS;
      o[j] = st.x; o[j + 1] = st.z; o[j + 2] = st.r; o[j + 3] = st.s; o[j + 4] = st.held ? st.s : st.top; o[j + 5] = st.age;
      o[j + 6] = st.held ? 1 : clamp(st.left / st.T, 0, 1); o[j + 7] = st.held ? stormLife(st.s) : Math.max(0, st.left);
      o[j + 8] = st.held ? 1 : 0; o[j + 9] = st.whole ? 1 : 0; o[j + 10] = stormRain(st.r, st.s); o[j + 11] = 0;
    }
  }

  // The balls of water (game/waterball.js): the one in the hand hangs at the aim while the Gather is held and is let go
  // back into clouds when it is not (game/cloudpush.js turns it into clouds); those sent fly and burst where they come
  // down: a flood over a disc and a ring of force out of it.
  // (sel: the power chosen now. Another power chosen while the ball was held and the Gather then let go, the ball hangs
  // where it is for WATER_BALL.keep s, so that power can be cast on it: Ice freezes it, Fire boils it away, a Wind
  // blows it (game/waterball.js); then it is let go as before, and the Gather held again takes it back. Until build
  // 1016 it was let go the moment the Gather was, whatever was chosen: nothing could act on it.)
  _waterBalls(dt, i, c, ax, ay, az, mapSize, sel = GRAVITY) {
    const wb = this.wb, held = i === GRAVITY && c.down && !this._wbOut;
    if (!wb.hand || held) this._wbKeep = 0;
    else if (sel !== GRAVITY && this._wbKeep < WATER_BALL.keep) this._wbKeep += dt;
    else { wb.release(); this._wbKeep = 0; }
    if (!wb.list.length) { wb.bursts.length = 0; return; }
    const ground = (x, z) => this._height(x, z) + (this.waterAt(x, z) || 0);
    wb.update(dt, wb.hand && held ? { x: ax, y: ay, z: az } : null, ground, mapSize, this);
    for (const u of wb.bursts) {
      const B = WATER_BURST, R = clamp(B.wide * u.r, B.r[0], B.r[1]);
      this._pulse(B.secs, u.x, u.z, R, 3, 0, 0, Math.min(B.most, B.rate + B.per * u.n), 0, u.y, 1);
      // (a frozen one lands as ice: an Ice burst at full charge over 0.6 of the flood, as a tap of Ice lays it)
      if (u.ice >= 0.5) { const Ri = R * 0.6; this._pulse(B.secs + 1, u.x, u.z, Ri, 5, 0, 0, 3 * Math.min(1, Math.sqrt(12 / Ri)), 1, u.y, iceTall(Ri)); }
      this._pulse(R * 2.2 / RING_SPEED + 0.25, u.x, u.z, R * 2.2, 15, 0, 0, B.ring, R * 0.3, u.y, 0, undefined, undefined, RING_SPEED);
      this._found('water ball');
    }
  }

  // The powers' own weather over a wide area, for the sky: slot 3 of this.storms and this.falls[3]. The Water's rain
  // (a brush of kind 7, held, tapped or easing off: its strength is the fall, m of water a second; its last, how much
  // of the power is used) or the snow of a wide freeze (a still brush of kind 5 wider than ICE_SNOW.from), whichever
  // falls faster. It rains the one way the storms do: its call loads the air over it (cloud gathers, darkens and
  // rains out: the Water's as much as the power is used, a freeze's snow cloud a third of that) and its fall comes
  // down besides; both through the sky map, as water where the ground is warm and as snow where it is cold.
  _skyFall(dt) {
    const b = this.b, o = this.storms, j = 3 * STORM_FLOATS;
    let k = -1, fall = 0, call = 0;
    for (let i = 0; i < 8; i++) {
      const q = i * 12, kind = b[q + 3], s = b[q + 6];
      if (s <= 0 || (kind !== 7 && kind !== 5)) continue;
      let f = 0, c = 0;
      if (kind === 7) { f = s; c = clamp(b[q + 11], 0, 1); }
      else if (b[q + 4] === 0 && b[q + 5] === 0) { const w = clamp(b[q + 7], 0, 1) * smoothstep(ICE_SNOW.from, ICE_SNOW.full, b[q + 2]); f = ICE_SNOW.fall * w * Math.sqrt(w); c = 0.3 * w; }
      if (f > fall) { k = i; fall = f; call = c; }
    }
    for (let n = 0; n < STORM_FLOATS; n++) o[j + n] = 0;
    this.falls[3] = 0;
    if (k < 0) { this._fallAge = 0; return; }
    const q = k * 12, r = b[q + 2], whole = r >= 1e5 - 1;
    this._fallAge += dt;
    o[j] = b[q]; o[j + 1] = b[q + 1]; o[j + 2] = r; o[j + 3] = Math.max(call, 0.01); o[j + 4] = o[j + 3]; o[j + 5] = this._fallAge;
    o[j + 6] = 1; o[j + 7] = 0; o[j + 8] = k === 0 && this.active >= 0 ? 1 : 0; o[j + 9] = whole ? 1 : 0; o[j + 10] = call; o[j + 11] = 1;
    this.falls[3] = fall;
  }

  // ---- mist: a puff of fog (vx, vz: its own drift, m/s); a new one past the eighth takes the place of the oldest
  // (steam: it rises by itself, STEAM, and the heat that makes it does not burn it off)
  // The Ice or the Water on fire or hot ground under the aim (see QUENCH): a puff of steam every STEAM.every s while there is any
  _quench(x, z, r, ch, dt) {
    const on = this.aimIs;
    if (!(on.fire > 0.05 || on.heat > QUENCH.hot)) return;
    this._next -= dt; if (this._next > 0) return;
    const a = rnd() * 6.2832, d = rnd() * STEAM.at * r, k = clamp(QUENCH.least + on.fire + (on.heat - QUENCH.hot) / 600, QUENCH.least, 1);
    this._puff(x + Math.cos(a) * d, z + Math.sin(a) * d, Math.max(4, r * 0.5), STEAM.thick * k * (0.5 + 0.5 * clamp(ch, 0, 1)), STEAM.life, 0, 0, true);
    this._next = STEAM.every; this._found('quench');
  }
  _puff(x, z, r, thick, life, vx, vz, steam = false) {
    this._fogs.push({ x, z, r, d: thick, vx, vz, life, T: life, rise: steam ? STEAM.rise0 : 0, steam });
    if (this._fogs.length > FOG.most) this._fogs.shift();
  }
  // ---- mist over a wide area: a bank of fog. The one a cast feeds: the bank already lying over much the same area
  // (the whole map's is always the same one), or a new one, which takes the place of the fainter of two.
  // (x, z, r: its middle and radius; whole: it lies over the whole map; life: how long it lasts once let go, s;
  // sent: it is sent one way, always a bank of its own)
  _bankAt(x, z, r, whole, life, sent = false) {
    let p = null;
    if (!sent) for (const q of this._banks) if (whole ? q.whole : !q.whole && !q.sent && hyp(q.x - x, q.z - z) < 0.5 * Math.max(r, q.r) && q.r < 2 * r && r < 2 * q.r) p = q;
    // (one that was fading is taken up as thick as it shows now: nothing jumps)
    if (p) { p.d = this._shown(p); p.life = Math.max(p.life, life); p.T = p.life; }
    else {
      p = { x, z, r, over: -1, d: 0, want: 0, rate: BANK.grow, vx: 0, vz: 0, life, T: life, whole, sent, front: false, held: false, go: 0, lim: 0, next: 0 };
      // (both places taken: one gives way, never the whole map's while another can, else the fainter. A bank still
      // to be seen is not dropped in one frame (a whole-map fog vanished at a stroke): it lifts over a second, and the
      // new one waits for its place, kept at nought till then. Going, it lifts at its own pace whatever time does.)
      // (one already waiting is not seen yet: the newer cast takes its turn instead)
      for (let i = this._banks.length - 1; i >= 0; i--) if (this._banks[i].wait) { if (this._bank === this._banks[i]) this._bank = null; this._banks.splice(i, 1); }
      const live = this._banks.filter(q => !q.wait && !q.going);
      if (live.length >= BANK.most) {
        let v = live[0];
        for (const q of live) if ((q.whole ? 1 : 0) < (v.whole ? 1 : 0) || ((q.whole ? 1 : 0) === (v.whole ? 1 : 0) && this._shown(q) < this._shown(v))) v = q;
        if (this._shown(v) > 0.03) { v.d = this._shown(v); v.T = 2.5; v.life = 1; v.want = 0; v.going = true; if (this._bank === v) this._bank = null; }
        else { this._banks.splice(this._banks.indexOf(v), 1); if (this._bank === v) this._bank = null; }
      }
      if (this._banks.filter(q => !q.wait).length >= BANK.most) p.wait = true;
      this._banks.push(p);
      // (a new bank by a cast: the folk near it may stop and puzzle at it, once; see main.js. Weather, never proof)
      this.bankNo++; this.bankNew = p;
    }
    return p;
  }
  // how thick a bank (or a puff) shows: as thick as it is, fading over the last 40 % of its life
  _shown(p) { return clamp(p.d, 0, 1) * Math.min(1, p.life / (p.T * 0.4)); }
  // How much of a bank a power's area covers 0..1: all of it when the power is as wide as the bank and over it, a
  // small share when the power is small (it cannot burn off, freeze out or blow away what it does not reach).
  _share(p, o, d) { const r = this.b[o + 2]; return Math.min(1, (r / p.r) ** 2) * areaOf(d, r + 0.5 * p.r); }
  // The banks: each rides the wind, is thinned by a gale, by heat and by ice by as much of it as they cover, runs at
  // the pace of the time over it, and lifts once its time is up. A power at work well inside a bank far wider than
  // itself acts on the fog where it is: heat, ice, a whirl's core, a gale's lane and the black hole make a clearing
  // (it opens fast, and closes slowly once the power stops); so do a crush and a slam (the fog is squeezed out from
  // under them); a lift makes one too and raises the fog it took as a puff, a cloud with a floor; a gather draws
  // the fog in: puffs gather at its middle. Then written out for the picture and the simulation.
  _mistWide(dt) {
    const b = this.b, hole = this.hole, C = this._clears;
    for (const c of C) c.on = false;
    for (const p of this._banks) {
      if (p.whole) { p.x = this._mid; p.z = this._mid; }
      const w = this.windAt(p.x, p.z, this._w) || this._w;
      let wx = w[0] || 0, wz = w[1] || 0, gx = 0, gz = 0, thin = 0;
      let scale = 1, rewind = 0;
      p.next -= dt;
      for (let k = 0; k < 8; k++) {
        const o = k * 12, kind = b[o + 3], s = b[o + 6];
        if (!kind || s <= 0) continue;
        const ox = p.x - b[o], oz = p.z - b[o + 1], d = hyp(ox, oz), sh = this._share(p, o, d);
        const mode = b[o + 7], r = b[o + 2];
        // (acted on where the power is: only where it is well inside a bank far wider than it)
        const inside = 3 * r < p.r && d + r < p.r;
        let clear = 0, cr = r, puff = 0;
        if (kind === 1) {
          if (mode < 0.5) { wx += b[o + 4] * s * sh; wz += b[o + 5] * s * sh; clear = smoothstep(8, 25, s); }
          else { thin += 0.02 * s * sh; clear = smoothstep(4, 20, s); cr = 0.6 * r; }
        } else if (kind === 2) {
          if (b[o + 4] || b[o + 5]) { wx += b[o + 4] * 6 * sh; wz += b[o + 5] * 6 * sh; }
          if (s > 200) { thin += 1.5 * sh; clear = 1; cr = 1.2 * r; }
        } else if (kind === 4) {
          const up = b[o + 11];
          if (mode === 2) { if (d > 0.01) { gx -= ox / d * 6 * sh; gz -= oz / d * 6 * sh; } puff = 1; }
          else if (mode === 1) clear = Math.min(1, s / 3);
          else if (mode > 2.5) {
            if (up < 0) { thin += 0.1 * sh; clear = Math.min(1, -up) * Math.min(1, s / 1.5); puff = clear; }
            else if (up > 0) clear = Math.min(1, up) * Math.min(1, s / 3);
            gx += b[o + 4] * 0.3 * sh; gz += b[o + 5] * 0.3 * sh;
          }
        } else if (kind === 5) { thin += 0.6 * sh; clear = 1; }
        else if (kind === 16 && sh > 0) {
          const m = Math.round(mode);
          if (m === 1) scale = Math.max(scale, 1 + s * sh); else if (m === 2) rewind = Math.max(rewind, Math.min(1, s) * sh); else scale *= 1 - Math.min(s, 0.99) * sh;
        }
        if (clear > 0.05 && inside) this._clear2(k, b[o], b[o + 1], cr, clear, dt);
        // (the fog a gather draws in, or a lift takes up: a puff of it, every half second, as thick as the bank is; the
        // gather then draws it to its middle, the lift raises it, as they do any puff)
        if (puff > 0.05 && inside && p.next <= 0 && this._shown(p) > 0.1) {
          const a = rnd() * 6.2832, e = Math.sqrt(rnd()) * r * 0.7;
          this._puff(b[o] + Math.cos(a) * e, b[o + 1] + Math.sin(a) * e, Math.max(4, r * 0.5), 0.3 + 0.6 * this._shown(p), 6, 0, 0); p.next = 0.5;
        }
      }
      if (hole.on) {
        const d = hyp(hole.x - p.x, hole.z - p.z);
        thin += 0.5 * Math.min(1, (hole.reach / p.r) ** 2) * areaOf(d, hole.reach + 0.5 * p.r);
        if (3 * hole.reach < p.r && d + hole.reach < p.r) this._clear2(8, hole.x, hole.z, 0.8 * hole.reach, hole.pull, dt);
      }
      // a gale tears it thin
      const u = hyp(wx, wz);
      if (u > 8) thin += (u - 8) * 0.02;
      const slow = Math.min(1, scale), fast = Math.max(1, scale), pace = slow * fast, sdt = dt * slow;
      if (!p.whole) {
        p.x += (0.8 * wx * (p.held ? 0 : 1) + p.vx + gx) * sdt; p.z += (0.8 * wz * (p.held ? 0 : 1) + p.vz + gz) * sdt;
        if (p.held) p.go += hyp(p.vx, p.vz) * sdt;
      }
      // (fed by the power: it thickens toward what the power gives it, fast while it is still thin; a tapped one
      // until it has come)
      if (p.want > 0) { p.d = Math.max(p.d, Math.min(p.want, p.d + Math.max(p.rate, p.d < BANK.first ? BANK.quick : 0) * dt)); if (!p.held && p.d >= p.want) p.want = 0; }
      p.d -= dt * (thin * pace + (fast > 1 ? 0.05 * fast : 0) + 0.6 * rewind);
      if (p.going) { p.life -= dt; p.held = false; }
      else if (p.held) { p.life = p.T; p.held = false; } else p.life -= dt * pace;     // (the power holding it says so afresh each frame)
      if (p.wait) p.d = 0;
    }
    // (a bank being fed is kept however thin it is yet)
    let any = false; for (const p of this._banks) if (!(p.life > 0 && (p.d > 0.005 || p.want > 0))) any = true;
    if (any) { this._banks = this._banks.filter(p => (p.wait && p.life > 0) || (p.life > 0 && (p.d > 0.005 || p.want > 0))); if (!this._banks.includes(this._bank)) this._bank = null; }
    // (a waiting bank takes the place one going has left)
    { let n = 0; for (const p of this._banks) if (!p.wait) n++; for (const p of this._banks) if (p.wait && n < BANK.most) { p.wait = false; n++; } }
    for (const c of C) { if (!c.on) { c.k -= BANK.shut * dt; if (c.k <= 0) { c.k = 0; c.by = -1; } } }
    const B = this.banks, I = this.bankIn, O = this.clears; B.fill(0); I.fill(0); O.fill(0);
    const slot = this._slot; slot.fill(null);                      // (which bank each place shows, for the picture)
    for (let j = 0, k = 0; j < this._banks.length && k < BANK.most; j++) {
      const p = this._banks[j]; if (p.wait) continue;              // (one waiting for its place is not shown yet)
      slot[k] = p;
      const o = k * 4, rim = p.whole ? p.r / 2 : Math.min(BANK.rim * p.r, p.sent ? BANK.rimSent : BANK.rimMost);
      B[o] = p.x; B[o + 1] = p.z; B[o + 2] = p.r; B[o + 3] = Math.max(0.001, this._shown(p));
      // (thickest within this radius, thinning over the rim outside it; see bankPath in wgsl/common.js)
      I[k] = p.r * Math.sqrt(Math.max(0, 1 - 2 * rim / p.r));
      k++;
    }
    if (this._banks.length) for (let k = 0; k < C.length; k++) { const c = C[k], o = k * 4; if (c.k > 0) { O[o] = c.x; O[o + 1] = c.z; O[o + 2] = c.r; O[o + 3] = c.k; } }
    // for the simulation: a bank wets, cools and rimes the ground under it less than a puff does; a clearing takes
    // out what the banks have at its middle
    const W = this.wide; W.fill(0);
    // (round 2: a bank laid over less than the whole map is felt more nearly as a puff is, up to feltNear, easing to
    // `felt` by 1200 m round; the whole map's keeps `felt`. Until then every bank was felt at 0.3 at the most, so a full
    // Mist laid over a grass fire hardly checked it: 171 to 252 m2 burning on the rig while it was held)
    for (let k = 0; k < BANK.most; k++) {
      const o = k * 4; if (!(B[o + 3] > 0)) continue;
      const p = slot[k], felt = p && !p.whole ? BANK.felt + (BANK.feltNear - BANK.felt) * (1 - smoothstep(LIMIT, 1200, B[o + 2])) : BANK.felt;
      W[o] = B[o]; W[o + 1] = B[o + 1]; W[o + 2] = B[o + 2]; W[o + 3] = felt * B[o + 3] * B[o + 3];
    }
    for (let k = 0; k < BANK.clears; k++) {
      const o = k * 4, q = (BANK.most + k) * 4; if (!(O[o + 3] > 0)) continue;
      let t = 0; for (let j = 0; j < BANK.most; j++) if (W[j * 4 + 3] > 0) t += W[j * 4 + 3] * areaOf(hyp(O[o] - W[j * 4], O[o + 1] - W[j * 4 + 1]), W[j * 4 + 2]);
      W[q] = O[o]; W[q + 1] = O[o + 1]; W[q + 2] = O[o + 2]; W[q + 3] = -O[o + 3] * Math.min(1, t);
    }
  }
  // The banks and clearings as the picture wants them (the frame's `mist`, 28 numbers; see wgsl/common.js), for an
  // eye at (ex, ey, ez); heightAt(x, z): the ground's height. Returns whether there is any bank.
  // (The fog is a blanket on the ground. Seen from inside a bank, it is as deep over the eye as the eye stands under
  // its top; seen from outside, a bank lies on its own ground: the eye's height is taken over the ground at the
  // bank's nearest point, so a bank down in a valley, seen from the cliff over it, is not a column up to the eye.)
  wideFog(m, ex, ey, ez, heightAt, dt = 1 / 30) {
    const B = this.banks, I = this.bankIn, O = this.clears; let any = false;
    for (let k = 0; k < BANK.most; k++) {
      const o = k * 4, t = B[o + 3], r = B[o + 2], q = r > 0 ? I[k] / r : 0;
      m[o] = B[o]; m[o + 1] = B[o + 1]; m[o + 2] = r;
      m[o + 3] = t > 0 ? (BANK.dense + BANK.denser * (1 - smoothstep(50, 250, r))) * t * t : 0;
      m[8 + k * 2] = 1 / Math.max(1 - q * q, 1e-3); m[9 + k * 2] = I[k];
      m[20 + k] = 0; m[22 + k] = 0; m[25 + k] = -1e6;
      const p = this._slot[k];
      if (!(t > 0) || !p) continue;
      any = true;
      const deep = clamp(0.2 * r, BANK.deep[0], BANK.deep[1]), dx = ex - B[o], dz = ez - B[o + 1], d = hyp(dx, dz), f = d > r ? r / d : 1;
      // (the eye's height over the bank's ground, eased over about a second: the eye swinging over a drop or a flyer
      // crossing a ridge would otherwise turn the fog on and off over the whole screen in one frame)
      const now = Math.max(ey - heightAt(B[o] + dx * f, B[o + 1] + dz * f), 0);
      // (kept with the bank, not its slot: a bank moved to the other slot keeps its own)
      p.over = p.over < 0 ? now : p.over + (now - p.over) * Math.min(1, dt * 2.5);
      const over = p.over;
      m[20 + k] = Math.max(0, 1 - deep / Math.max(over, 0.01)); m[22 + k] = Math.max(deep - over, 0);
      m[25 + k] = ey - over + deep;              // (the fog's top over the bank's ground near the eye, a height)
    }
    for (let k = 0; k < BANK.clears; k++) {
      const o = k * 4, q = 12 + o, kk = O[o + 3]; let take = 0;
      // (what the banks hide a metre at the clearing's middle, as the picture has them there)
      if (kk > 0) for (let j = 0; j < BANK.most; j++) { const d2 = ((O[o] - m[j * 4]) ** 2 + (O[o + 1] - m[j * 4 + 1]) ** 2) / Math.max(m[j * 4 + 2] ** 2, 1); take += m[j * 4 + 3] * clamp(m[8 + j * 2] * (1 - d2), 0, 1); }
      m[q] = O[o]; m[q + 1] = O[o + 1]; m[q + 2] = O[o + 2]; m[q + 3] = kk * take;
    }
    m[24] = this.clock.look;
    return any;
  }
  // A clearing in a bank, made by brush `by` (8: the black hole) at (x, z), r wide, as far open as `much` allows:
  // the one that brush already has, or a free one.
  _clear2(by, x, z, r, much, dt) {
    let c = null;
    for (const q of this._clears) if (q.by === by) c = q;
    if (!c) for (const q of this._clears) if (!c && q.by < 0) c = q;
    if (!c) return;
    // (opened once a frame, however many banks the power stands in)
    if (!c.on) c.k = Math.min(much, c.k + BANK.open * dt);
    c.by = by; c.x = x; c.z = z; c.r = r; c.on = true;
  }
  // Each puff is carried by the wind and worked on by every power near it, then written out for the picture.
  _mist(dt) {
    const b = this.b, hole = this.hole;
    this._mistWide(dt);
    for (const p of this._fogs) {
      const t = this.timeAt(p.x, p.z), slow = Math.min(1, t.scale), fast = Math.max(1, t.scale), pace = slow * fast;
      const w = this.windAt(p.x, p.z, this._w) || this._w;
      let wx = w[0] || 0, wz = w[1] || 0;         // the air it rides on
      let gx = 0, gz = 0;                         // what else draws it along, m/s
      let thin = 0, spread = 0, lift = 0, press = 0;
      for (let k = 0; k < 8; k++) {
        const o = k * 12, kind = b[o + 3], s = b[o + 6];
        if (!kind || s <= 0) continue;
        const ox = p.x - b[o], oz = p.z - b[o + 1], d = hyp(ox, oz);
        const at = areaOf(d, b[o + 2]);                       // the power where the puff's middle is
        const over = areaOf(d, b[o + 2] + 0.5 * p.r);         // how much the power and the puff overlap
        if (over <= 0 && !(kind === 4 && b[o + 7] === 2)) continue;        // (a gather reaches past its area: see below)
        if (kind === 1) {
          if (b[o + 7] < 0.5) { wx += b[o + 4] * s * at; wz += b[o + 5] * s * at; }
          else if (at > 0) {
            // a whirl: round and round its middle, fastest a third of the way out, drawing in a little; its column
            // draws the fog up off the ground and thins it
            const nx = ox / Math.max(d, 0.3), nz = oz / Math.max(d, 0.3), q = d / Math.max(b[o + 2] * 0.33, 0.5);
            const v = s * q / (0.5 + 0.5 * q * q) * at;
            wx += (-nz - 0.15 * nx) * v; wz += (nx - 0.15 * nz) * v;
            const core = 1 - smoothstep(0.1, 0.6, d / Math.max(b[o + 2], 0.01));
            lift += 0.25 * s * core * at; thin += 0.02 * s * core * over;
          }
        } else if (kind === 2) {
          if (b[o + 4] || b[o + 5]) { wx += b[o + 4] * 6 * at; wz += b[o + 5] * 6 * at; }   // the draft of a driven fire
          if (s > 200 && !p.steam) thin += 1.5 * over;                                       // strong heat burns it off (not its own steam)
        } else if (kind === 4) {
          const mode = b[o + 7], up = b[o + 11];
          // a gather draws it in, from as far as it pulls, and faster the longer it has been held (6 to 15 m/s)
          if (mode === 2) { const g = areaOf(d, gatherReach(b[o + 2], up) + 0.5 * p.r) * (6 + 9 * clamp(up, 0, 1)); if (d > 0.01) { gx -= ox / d * g; gz -= oz / d * g; } }
          else if (mode === 1) press += 6 * s * over;                                                  // a slam presses it down
          else if (mode > 2.5) {
            if (up < 0) { lift += 4 * s * Math.min(1, -up) * over; thin += 0.1 * over; }               // a lift raises it
            else if (up > 0) press += 6 * s * Math.min(1, up) * over;                                  // a crush presses it down
            gx += b[o + 4] * 0.3 * over; gz += b[o + 5] * 0.3 * over;                                  // a sideways pull drags it
          }
        } else if (kind === 5) thin += (p.steam ? 0.15 : 0.6) * over;                                  // ice freezes it out (its own steam of a quench, slowly)
      }
      // the black hole draws it in from far, and tears it apart close in
      if (hole.on) {
        const ox = hole.x - p.x, oz = hole.z - p.z, d = hyp(ox, oz);
        if (d < hole.reach * 1.5 && d > 0.01) { const v = Math.min(15, d / Math.max(dt, 1e-3)); gx += ox / d * v; gz += oz / d * v; }
        if (d < 10) thin += 0.5;
      }
      // a gale tears it thin and spreads it out
      const u = hyp(wx, wz);
      if (u > 8) { thin += (u - 8) * 0.02; spread += (u - 8) * 0.25; }
      // on the ground it is cold heavy air: it runs down a slope (up to 3 m/s) and gathers in the hollows; and a
      // light wind blowing it up a slope loses most of its way (a gale carries it up all the same)
      if (p.rise < 1 && this.map) {
        const e = Math.max(3, p.r * 0.4), h = (x, z) => this.map.solidAt(x, z);
        const sx = (h(p.x + e, p.z) - h(p.x - e, p.z)) / (2 * e), sz = (h(p.x, p.z + e) - h(p.x, p.z - e)) / (2 * e);
        if (Number.isFinite(sx) && Number.isFinite(sz)) {
          gx -= clamp(sx * 8, -3, 3); gz -= clamp(sz * 8, -3, 3);
          const sl = hyp(sx, sz), upw = wx * sx + wz * sz;        // (how fast the wind would carry it upward, m/s)
          if (upw > 0 && sl > 1e-4) {
            const k = clamp(upw / 3, 0, 0.8) * (1 - smoothstep(8, 16, u)), up = upw / sl;   // up: the wind's speed up the slope
            wx -= sx / sl * up * k; wz -= sz / sl * up * k;
          }
        }
      }
      // in slow time everything about it is slow; in fast forward it thins fast; rewound, it fades away
      const sdt = dt * slow;
      p.x += (0.8 * wx + p.vx + gx) * sdt; p.z += (0.8 * wz + p.vz + gz) * sdt;
      // The launch used to drive a small puff at full speed for all thirty seconds. Let the
      // surrounding air take over after the throw, including a breeze blowing back towards us.
      // (a bank's own way goes as its bulk and the air's grip on it as its face: a puff of 7 m loses it at the rate
      // ChatGPT's change chose, a thrown bank of 30 m coasts four times as long and still arrives)
      if (AIR_MOTION && p.T - p.life > 1.5 && (p.vx || p.vz)) {
        const drag = 1 / (1 + sdt * (0.8 + 0.05 * Math.min(u, 20)) * clamp(7 / Math.max(p.r, 1), 0.12, 1.5));
        p.vx *= drag; p.vz *= drag;
      }
      // it spreads by itself (slower as it thins) and faster in a gale; spread wider it is thinner (as much mist
      // over a wider area)
      const grow = (0.4 * Math.max(0, p.d) + spread) * dt * pace, r1 = Math.min(FOG.widest, p.r + grow);
      if (r1 > p.r) { p.d *= (p.r / r1) ** 2; p.r = r1; }
      p.d -= dt * (thin * pace + (fast > 1 ? 0.05 * fast : 0) + 0.6 * t.rewind);
      if (p.steam) lift += STEAM.rise;                                                     // (steam rises of itself)
      if (lift > 0) p.rise += lift * sdt; else p.rise = Math.max(0, p.rise - sdt);      // (it sinks back at 1 m/s)
      if (press > 0) p.rise = Math.max(0, p.rise - press * sdt);
      p.life -= dt * pace;
      // into a doorway's front and out of the other's (its foot: a puff drifts low)
      for (let k = 0; k < 2; k++) {
        if (p.px === undefined || !this.portalOpen(k)) break;
        if (this.portalCross(k, this.portalSide(k, p.px, p.pz), this.portalSide(k, p.x, p.z), p.x, undefined, p.z)) {
          const c = this.portalCarry(k, p.x, 0, p.z, p.vx, p.vz); p.x = c.x; p.z = c.z; p.vx = c.vx; p.vz = c.vz; break;
        }
      }
      p.px = p.x; p.pz = p.z;
    }
    this._fogs = this._fogs.filter(p => p.d > 0.005 && p.life > 0);
    this.fogs.fill(0); this.fogRise.fill(0); this.fogSteam.fill(0);
    this._fogs.forEach((p, k) => {
      const o = k * 4;
      this.fogs[o] = p.x; this.fogs[o + 1] = p.z; this.fogs[o + 2] = p.r;
      this.fogs[o + 3] = Math.max(0.001, clamp(p.d, 0, 1) * Math.min(1, p.life / (p.T * 0.4)));   // (it fades over the last 40 % of its life)
      this.fogRise[k] = p.rise; this.fogSteam[k] = p.steam ? 1 : 0;
    });
  }

  // ---- space: an end of a portal pair placed at (x, z) as near as can be on a whole number of map cells from
  // `from` (so that what goes through lands cell for cell), and kept a little inside the map
  _exit(e, from, x, z, size) {
    const cell = this._cell(), lo = PORTAL.edge, hi = (size || (this.map ? this.map.size : 1e9)) - PORTAL.edge;
    const snap = (a, want) => {
      let n = Math.round((clamp(want, lo, hi) - a) / cell);
      while (n > 0 && a + n * cell > hi) n--;
      while (n < 0 && a + n * cell < lo) n++;
      return n;
    };
    e.di = snap(from.x, x); e.dj = snap(from.z, z);
    e.x = from.x + e.di * cell; e.z = from.z + e.dj * cell;
  }
  // The bends (see BEND): each held one follows the hand (set in update); once let go each lasts while the player is
  // in it (at most its life, at the pace time runs at its middle), and is gone at once when they come out of it;
  // coming out at the far end ends it even while held.
  // (one that is gone springs back over BEND.spring s: drawn fading, carrying nothing)
  _bends(dt, player) {
    const B = this.bends, last = B[B.length - 1];
    for (const b of B) {
      if (b.life <= 0) { b.spring = Math.max(0, (b.spring ?? BEND.spring) - dt); b.on = (b.g || 0) * b.spring / BEND.spring; continue; }
      b.held = b === last && this._hold === 'bend';
      if (!b.held) b.life -= dt * this.timeAt((b.ax + b.bx) / 2, (b.az + b.bz) / 2).scale;
      if (player) {
        this._bendFollow(b, player.x, player.z);
        const where = this.bendWhere(b, player.x, player.z);
        // (come out at the far end: nothing is left bent there, see _bendFollow; it goes at once)
        if (where > 0) { b.life = 0; b.spring = 0; if (b.held) this._hold = 'bendDone'; }
        else if (!b.held && where < 0) b.life = 0;
      }
      b.g = Math.min(1, (b.g || 0) + dt / BEND.grow);
      b.on = b.life > 0 ? b.g : b.spring === 0 ? 0 : b.g;
      if (b.life <= 0 && b.spring === undefined) b.spring = BEND.spring;
    }
    for (let k = B.length - 1; k >= 0; k--) if (B[k].life <= 0 && !(B[k].spring > 0)) B.splice(k, 1);
  }
  // The lane's start follows the player along it: kept the knee's length behind them (or a third of what is left of
  // the lane, nearer its end), never moved back. So the player is always at the start of what is still bent: the
  // land behind them is drawn as it is, the bend holds only what lies ahead, and at the far end nothing is left.
  _bendFollow(b, x, z) {
    const ex = b.bx - b.ax, ez = b.bz - b.az, L = hyp(ex, ez);
    if (L < 1) return;
    const ux = ex / L, uz = ez / L, rx = x - b.ax, rz = z - b.az, t = rx * ux + rz * uz;
    if (t <= 0 || t >= L || Math.abs(rx * uz - rz * ux) >= b.w) return;
    const t0 = t - Math.min(BENDW.knee, (L - t) / 3);
    if (t0 > 0) { b.ax += ux * t0; b.az += uz * t0; }
  }
  // Where (x, z) is in a bend: 0 in it, 1 come out at its far end, -1 out of it any other way (behind where it was
  // cast, or beside it).
  bendWhere(b, x, z) {
    const ex = b.bx - b.ax, ez = b.bz - b.az, L = hyp(ex, ez);
    if (L < 1) return -1;
    const ux = ex / L, uz = ez / L, rx = x - b.ax, rz = z - b.az, t = rx * ux + rz * uz, s = Math.abs(rx * uz - rz * ux);
    if (s >= b.w) return -1;
    return t >= L ? 1 : t > -BEND.back ? 0 : -1;
  }
  // What the bends do to a move at (x, z): every metre of it along u (ux, uz) covers m metres (1: none; the strongest
  // bend there): one over the length a metre there is drawn (game/bendwarp.js), so that a step drawn as a metre is a
  // metre in the picture. One object, rewritten each call.
  bendAt(x, z) {
    const o = this._bendOut; o.m = 1; o.ux = 1; o.uz = 0;
    let best = 0;
    for (const b of this.bends) {
      if (b.life <= 0) continue;                 // (springing back: drawn only)
      const p = bendParams(b, BEND_P);
      if (!p) continue;
      const dl = bendAtPoint(p, x, z, BEND_R)[1];
      // (a fold's strength and a stretch's are compared by how many times they change a metre)
      const m = 1 / Math.max(dl, 1 / BEND.foldMost), how = Math.abs(Math.log(m));
      if (how > best) { best = how; o.m = m; o.ux = p[2]; o.uz = p[3]; }
    }
    return o;
  }
  // A move (mx, mz) made at (x, z), as the bends there carry it: written into out[0], out[1] (no more than BEND.step m
  // more than the move itself).
  bendMove(x, z, mx, mz, out) {
    const b = this.bendAt(x, z);
    out[0] = mx; out[1] = mz;
    if (b.m === 1) return out;
    const a = mx * b.ux + mz * b.uz, add = clamp(a * (b.m - 1), -BEND.step, BEND.step);
    out[0] += add * b.ux; out[1] += add * b.uz;
    return out;
  }
  // The portals open, last their time once let go (at the pace time runs at the way in), close over their last
  // moments, and are written out.
  _portals(dt) {
    const E = this._ends, P = this.portals;
    if (!this._hold && E.length) { this._plife -= dt * this.timeAt(E[0].x, E[0].z).scale; if (this._plife <= 0) E.length = 0; }
    if (!E.length) { P.fill(0); this.portalCells[0] = this.portalCells[1] = 0; return; }
    for (const e of E) e.open = Math.min(1, e.open + dt / PORTAL.open);
    const a = E[0], linked = E.length === 2, b = linked ? E[1] : a;
    // (one size for both; never so wide that the two overlap)
    const r = linked ? Math.min(this._pr, 0.45 * hyp(b.x - a.x, b.z - a.z)) : this._pr;
    P[0] = a.x; P[1] = a.z; P[2] = r; P[3] = Math.min(a.open, b.open) * clamp(this._plife / PORTAL.close, 0, 1);
    P[4] = b.x; P[5] = b.z; P[6] = this._plife; P[7] = linked ? 1 : 0;
    P[8] = a.yaw; P[9] = b.yaw; P[10] = this._height(a.x, a.z); P[11] = this._height(b.x, b.z);
    this.portalCells[0] = linked ? b.di : 0; this.portalCells[1] = linked ? b.dj : 0;
  }

  // The tornado leaves the hand at (x, z), r wide, turning at s m/s: a thing that lasts by itself and walks the way
  // (dx, dz) by how far the thumb is slid (mag; 0: it stands, and wanders with the wind). See TORNADO.
  // (one walks at a time: the simulation turns two whirls of the wind's at most, the one held and one let go)
  _tornado(x, z, r, y, s, dx, dz, mag) {
    const old = this._tagged('tornado'); if (old) old.t = 0;
    const p = this._pulse(TORNADO.life, x, z, r, 1, 0, 0, s, 1, y, 0.7, undefined, undefined, 0, true, false, true);
    const v = mag > 0 ? TORNADO.walk[0] + (TORNADO.walk[1] - TORNADO.walk[0]) * mag : 0;
    p.tag = 'tornado'; p.tail = TORNADO.tail; p.vx = dx * v; p.vz = dz * v;
    return p;
  }
  // The Overgrowth leaves the hand at (x, z), w its half-width, as strong as the hold that built it (ch): a thing that lasts by
  // itself and runs the way (dx, dz) by how far the thumb is slid (mag). See OVERGROW. One runs at a time.
  _overgrow(x, z, w, y, dx, dz, mag, ch) {
    const old = this._tagged('overgrow'); if (old) old.t = 0;
    const p = this._pulse(OVERGROW.life, x, z, w, 9, dx, dz, 0.55 + 0.45 * ch, 3, y, 1, undefined, undefined, 0, true, false, true);
    const v = OVERGROW.speed[0] + (OVERGROW.speed[1] - OVERGROW.speed[0]) * mag;
    p.tag = 'overgrow'; p.tail = OVERGROW.tail; p.vx = dx * v; p.vz = dz * v;
    return p;
  }
  // (the front is a stroke from where it was to where it is, OVERGROW.trail times its width long: its back follows it)
  _overgrowStep() {
    const p = this._tagged('overgrow'); if (!p) return;
    const a = p.args, ex = a[0] - a[10], ez = a[1] - a[11], l = hyp(ex, ez), most = a[2] * OVERGROW.trail;
    if (l > most) { a[10] = a[0] - ex / l * most; a[11] = a[1] - ez / l * most; }
  }
  // The throw: a gather at (x, z), r wide, pulling at s with a might of mt (its last number: it goes on bearing up
  // what hangs in it), now flying the way (dx, dz), and the wind that carries what it holds along with it (see
  // THROW). One flies at a time.
  _throw(x, z, r, y, s, mt, dx, dz, mag) {
    for (const q of this.pulses) if (q.t > 0 && (q.tag === 'throw' || q.tag === 'throwWind')) q.t = 0;
    const v = THROW.speed[0] + (THROW.speed[1] - THROW.speed[0]) * mag;
    const p = this._pulse(THROW.life, x, z, r, 4, 0, 0, s, 2, y, mt, undefined, undefined, 0, true, false, true);
    p.tag = 'throw'; p.vx = dx * v; p.vz = dz * v;
    const w = this._pulse(THROW.life, x, z, r * THROW.wide, 1, dx, dz, v * THROW.wind, 0, y, 0.5, undefined, undefined, 0, true, false, true);
    w.tag = 'throwWind'; w.vx = p.vx; w.vz = p.vz;
    return p;
  }
  // A new fireball in the hand (see FIREBALL), as big as the area chosen (R) makes it. With `most` already about, the
  // oldest in the air bursts where it is to make room; none if all are in hands.
  _newBall(player, R) {
    if (this.balls.length >= FIREBALL.most) { const old = this.balls.find(q => !q.inHand); if (!old) return null; this._burst(old, false); }
    const bl = { x: player.x, y: player.y + FIREBALL.hand, z: player.z, vx: 0, vy: 0, vz: 0, r: 1, burstR: 3, power: 0.45, area: R, age: 0, inHand: true, caught: 0, p: null, no: ++this._ballNo };
    this.balls.push(bl); return bl;
  }
  // ... it keeps to the hand, a step ahead of the player the way they aim, and is as big as its power makes it
  _inHand(bl, player, dx, dz) {
    bl.burstR = clamp(bl.area * 0.45, FIREBALL.burst[0], FIREBALL.burst[1]) * (0.6 + 0.4 * bl.power);
    bl.r = clamp(bl.burstR * 0.23, FIREBALL.size[0], FIREBALL.size[1]);
    // (with the traveller drawn, it sits on the casting hand's palm, just clear of it: main.js gives this.castHand,
    // the palm in the world, from the frame before; game/gestures.js holds that hand up under the ball)
    bl.x = player.x + dx * 0.9; bl.z = player.z + dz * 0.9; bl.y = player.y + FIREBALL.hand; bl.handDrawn = false;
    const h = this.castHand, n = this.castPalm;
    if (h && hyp(h[0] - player.x, h[2] - player.z) < 2) {
      // (on the palm's side, its edge a few centimetres off the skin; out along the aim where the palm faces the body;
      // moved onto the palm as the arm comes up, castW, so it does not jump there when the arm is half way)
      // (H7: drawn small in the cupped claw, HELD.fireball: its centre r + gap out along the palm's normal, its surface
      // a few centimetres off the skin; how big it is in the game is bl.r as ever)
      bl.handDrawn = true;
      const out = FIREBALL.small + HELD.fireball.gap, nx = n ? n[0] : dx, ny = n ? Math.max(0, n[1]) : 0.3, nz = n ? n[2] : dz;
      const k = 1 / (Math.hypot(nx, ny, nz) || 1), fwd = n ? 0 : 1;      // (on the palm itself: the claw holds it there)
      const on = this.castW === undefined ? 1 : clamp((this.castW - 0.05) / 0.5, 0, 1);
      bl.x += (h[0] + (nx * k + dx * fwd) * out - bl.x) * on; bl.z += (h[2] + (nz * k + dz * fwd) * out - bl.z) * on;
      bl.y += (Math.max(player.y + 0.6, h[1] + ny * k * out) - bl.y) * on;
    }
  }
  // Where what the power makes leaves the body this frame (the casting palm, or the player without the traveller):
  // the gestures' test (traveller.test.mjs) and the hand light's stream read it.
  _launch(x, y, z) { const L = this.launch; L[0] = x; L[1] = y; L[2] = z; L[3] = 1; }
  // ... and once the traveller has drawn this frame's hand (it moves after the powers do), what left it this frame
  // starts from that palm itself (main.js, world.fromHand): a fireball thrown this frame moves the little way there.
  fromHand(x, y, z) {
    const L = this.launch; if (!L[3]) return;
    const bl = this._loosed; if (bl && !bl.inHand) {
      // (it has already flown its first step: all of it moves by the same, its start onto the palm)
      const mx = x - L[0], my = y - L[1], mz = z - L[2];
      bl.x += mx; bl.y += my; bl.z += mz; bl.lx += mx; bl.lz += mz; bl.sx += mx; bl.sy += my; bl.sz += mz;
    }
    L[0] = x; L[1] = y; L[2] = z;
  }
  // ... and a fireball still held, drawn small in the claw (HELD.fireball), goes onto this frame's palm as drawn (x, y,
  // z; its normal n), as it is drawn after the powers run: a hand turning fast left it a few centimetres off its skin
  holdOnHand(x, y, z, n) {
    const bl = this.balls.find(b => b.inHand && b.handDrawn); if (!bl) return;
    const l = Math.hypot(n[0], n[1], n[2]) || 1, ny = Math.max(0, n[1]) / l, k = Math.hypot(n[0] / l, ny, n[2] / l) || 1;
    const out = FIREBALL.small + HELD.fireball.gap, on = this.castW === undefined ? 1 : clamp((this.castW - 0.05) / 0.5, 0, 1);
    const tx = x + n[0] / l / k * out, ty = y + ny / k * out, tz = z + n[2] / l / k * out;
    bl.x += (tx - bl.x) * on; bl.y += (ty - bl.y) * on; bl.z += (tz - bl.z) * on;
    const a = bl.p && bl.p.args; if (a) { a[0] = bl.x; a[1] = bl.z; a[8] = bl.y; a[10] = bl.x; a[11] = bl.z; }
    bl.px = bl.x; bl.pz = bl.z;
  }
  // ... and is thrown: in an arc that comes down at (tx, ty, tz), or, slid, the way (dx, dz) as far as it was slid
  _loose(bl, tx, tz, ty, hasDir, dx, dz, mag) {
    // (H8: with the traveller drawn, it leaves the hand when the hand is at its fastest, HELD.launch.lag s after the
    // release (the throw runs from the release on); until then it stays in the claw)
    if (this.castHand && !bl.pend) { bl.pend = { t: HELD.launch.lag, a: [tx, tz, ty, hasDir, dx, dz, mag] }; this._pendBall = bl; return; }
    bl.pend = null;
    bl.inHand = false;
    if (hasDir) { const d = FIREBALL.range[0] + (FIREBALL.range[1] - FIREBALL.range[0]) * mag; tx = bl.x + dx * d; tz = bl.z + dz * d; }
    // (with the traveller drawn it leaves from the casting palm, just out from it along the throw; where it is
    // going, and so how fast and how high, is as before)
    // (it grows out of the hand: it starts small, just off the palm on its open side, and swells to its full size
    // over FIREBALL.grow s on its way; only the drawn size grows: what it hits and burns is as big as ever)
    const h = this.castHand, n = this.castPalm;
    if (h && hyp(h[0] - bl.x, h[2] - bl.z) < 2.5) {
      const off = FIREBALL.small + HELD.fireball.gap, nl = n ? Math.hypot(n[0], n[1], n[2]) || 1 : 1;
      const nx = n ? n[0] / nl : dx, ny = n ? n[1] / nl : 0, nz = n ? n[2] / nl : dz;
      bl.x = h[0] + nx * off; bl.y = h[1] + ny * off; bl.z = h[2] + nz * off; bl.grown = 0;
    }
    bl.lx = bl.x; bl.lz = bl.z;       // (where it left the hand: the tree over it there is let be)
    bl.sx = bl.x; bl.sy = bl.y; bl.sz = bl.z;
    this._launch(h ? h[0] : bl.x, h ? h[1] : bl.y, h ? h[2] : bl.z); this._loosed = bl;
    // (it is aimed at the ground, or the water, that is there; aimed at the sky, at that point in the air)
    if (hasDir || !this._sky) ty = this._height(tx, tz) + (this.waterAt(tx, tz) || 0);
    const T = FIREBALL.flight[0] + hyp(tx - bl.x, tz - bl.z) / FIREBALL.flight[1];
    bl.vx = (tx - bl.x) / T; bl.vz = (tz - bl.z) / T; bl.vy = (ty - bl.y) / T + 4.9 * T;
    if (DRAG) {
      // (the time by the way there in three dimensions, and within the ball's life; a throw no faster than half again
      // the same throw without drag, nor than FIREBALL.most: review of W2, a mark in the sky 2 km off asked 1e7 m/s)
      const d = hyp(tx - bl.x, tz - bl.z), dy = ty - bl.y, T3 = Math.min(FIREBALL.flight[0] + Math.hypot(d, dy) / FIREBALL.flight[1], FIREBALL.life * 0.9);
      // (a mark below is thrown down to, no faster than FIREBALL.fastest; a longer flight, a lob, is looked for up to
      // the ball's life when the time by the way would need a throw over the cap: drag.js aimThrow)
      const most = dy < 0 ? FIREBALL.fastest : Math.min(1.5 * Math.hypot(d / T3, dy / T3 + 4.9 * T3), FIREBALL.fastest);
      const [va, vu] = aimThrow(d, dy, T3, ballK(bl.r, FIREBALL.rho, FIREBALL.cd), 9.8, 1 / 30, most, FIREBALL.life * 0.9);
      if (d > 1e-3) { bl.vx = (tx - bl.x) / d * va; bl.vz = (tz - bl.z) / d * va; } else { bl.vx = bl.vz = 0; }
      bl.vy = vu;
    }
    // (H8: the body's recoil, held.js: from the throw as it is finally made, drag's aim and all)
    this.thrown = momentumOf(RECOIL.fire, bl.r, hyp3(bl.vx, bl.vy, bl.vz));
  }
  // The fireballs fly (see FIREBALL), each at the pace time runs where it is.
  _balls(dt) {
    const L = this.balls, b = this.b;
    // (the burning patch of a ball that a whirl took in goes where the whirl goes, and ends with it)
    for (const p of this.pulses) {
      if (p.t <= 0 || p.tag !== 'burst' || !p.ride) continue;
      const w = p.ride, on = w.args === b ? b[3] === 1 && b[7] >= 0.5 && b[6] > 0 : w.t > 0 && w.args[3] === 1;
      if (on) { p.args[0] = p.args[10] = w.args[0]; p.args[1] = p.args[11] = w.args[1]; continue; }
      // (a tornado let go lives on by itself: the fire stays with it)
      const t = w.args === b ? this._tagged('tornado') : null;
      if (t && hyp(t.args[0] - p.args[0], t.args[1] - p.args[1]) < t.args[2]) p.ride = t; else { p.ride = null; p.t = Math.min(p.t, 1); }
    }
    if (!L.length) return;
    const hole = this.hole, g = this._bg || (this._bg = [0, 0]);
    // (fire out, still lying somewhere: no ball lives in it)
    for (const p of this.pulses) if (p.t > 0 && p.tag === 'out') this._snuff(p.args[0], p.args[1], p.args[2]);
    for (let n = L.length - 1; n >= 0; n--) {
      const bl = L[n];
      if (!bl.p || bl.p.t <= 0 || bl.p.tag !== 'fireball') { bl.p = this._pulse(1e6, bl.x, bl.z, bl.r, 2, 0, 0, 1, 2, bl.y, 0, undefined, undefined, 0, true); bl.p.tag = 'fireball'; }
      if (!bl.inHand) {
        const d = dt * this.timeAt(bl.x, bl.z).scale, x0 = bl.x, y0 = bl.y, z0 = bl.z;
        bl.age += d; if (bl.grown !== undefined && !bl.inHand) bl.grown += d;
        // the still middle of a gather catches it and holds it up; a gather that flies carries it along
        let held = false;
        for (let k = 0; k < 8 && !held; k++) {
          const o = k * 12; if (b[o + 3] !== 4 || b[o + 7] !== 2 || b[o + 6] <= 0) continue;
          const R = Math.max(b[o + 2], 1), ox = b[o] - bl.x, oz = b[o + 1] - bl.z;
          if (hyp(ox, oz) > R * 0.5) continue;
          held = true;
          const e = Math.min(1, d * 8), top = this._height(b[o], b[o + 1]) + clamp(R * 0.5, 3, 16) * 0.6;
          bl.x += ox * e; bl.z += oz * e; bl.y += (top - bl.y) * Math.min(1, d * 3); bl.vx = bl.vy = bl.vz = 0; bl.caught += d;
        }
        if (!held) {
          // (let go by the gather, it falls from where it hung)
          bl.caught = 0;
          // the powers' winds blow it along, and rain or a pour puts it out (see FIREBALL)
          if (this._ballAir(bl, d)) { this._puff(bl.x, bl.z, Math.max(4, bl.r * 3), 0.5, 6, 0, 0); this._endBall(bl); continue; }
          this.pullAt(bl.x, bl.z, g); bl.vx += g[0] * d; bl.vz += g[1] * d;
          bl.vy -= 9.8 * this.weightAt(bl.x, bl.z) * d;
          if (DRAG) { const u = this._ballWind(bl); BV[0] = bl.vx; BV[1] = bl.vy; BV[2] = bl.vz; dragStep(BV, u, ballK(bl.r, FIREBALL.rho, FIREBALL.cd), d); bl.vx = BV[0]; bl.vy = BV[1]; bl.vz = BV[2]; }
          this.bendMove(bl.x, bl.z, bl.vx * d, bl.vz * d, BMV); bl.x += BMV[0]; bl.y += bl.vy * d; bl.z += BMV[1];      // (through a bend: see BEND)
        }
        // a black hole it reaches swallows it whole
        if (hole.on && hyp(bl.x - hole.x, bl.z - hole.z) < hole.eventR + bl.r + 2 && Math.abs(bl.y - hole.y) < hole.eventR + bl.r + 4) { this._endBall(bl); continue; }
        // a whirl it flies into takes it in, and stands on its fire: a fire whirl
        let wh = null;
        for (const p of this.pulses) if (p.t > 0 && p.args[3] === 1 && p.args[7] >= 0.5 && p.args[6] > 0 && hyp(p.args[0] - bl.x, p.args[1] - bl.z) < p.args[2] * 0.45) wh = p;
        if (!wh && b[3] === 1 && b[7] >= 0.5 && b[6] > 0 && hyp(b[0] - bl.x, b[1] - bl.z) < b[2] * 0.45) wh = { args: b, vx: 0, vz: 0 };
        if (wh) { bl.x = wh.args[0]; bl.z = wh.args[1]; this._burst(bl, false, wh); continue; }
        // a tree it flies into, its crown or its trunk, or a person or an animal: it bursts there, where it met it
        if (!held && this._ballHits(bl, x0, y0, z0)) { this._burst(bl, false); continue; }
        const water = this.waterAt(bl.x, bl.z) || 0;
        if (bl.y - bl.r * 0.4 <= this._height(bl.x, bl.z) + water || bl.age > FIREBALL.life || bl.caught > FIREBALL.carry) { this._burst(bl, water > 0.05); continue; }
      }
      // its brush: where it is and how big, its height; it heats the ground only when it skims it
      // (and where it was a frame ago, as the start of its stroke: its tail of flames is born all along the way it
      // flew this frame, not in one clump a frame's flight apart. A jump, through a bend or a doorway, starts afresh)
      const a = bl.p.args, up = bl.y - this._height(bl.x, bl.z);
      const fresh = bl.px === undefined || hyp(bl.x - bl.px, bl.z - bl.pz) > FOLLOW.longest;
      // (the drawn size: grown out of the hand over its first FIREBALL.grow s, if it left the traveller's hand)
      const drawnR = bl.inHand ? (bl.handDrawn ? FIREBALL.small : bl.r)
        : bl.grown === undefined ? bl.r : FIREBALL.small + (bl.r - FIREBALL.small) * smoothstep(0, 1, bl.grown / FIREBALL.grow);
      bl.drawnR = drawnR;
      a[0] = bl.x; a[1] = bl.z; a[2] = drawnR; a[8] = bl.y; a[9] = 0; a[10] = fresh ? bl.x : bl.px; a[11] = fresh ? bl.z : bl.pz;
      bl.px = bl.x; bl.pz = bl.z;
      a[6] = 1 + (bl.inHand ? 0 : FIREBALL.heat * 0.25 * clamp(1 - up / (3 * bl.r), 0, 1));
      bl.p.t = bl.p.T;
    }
  }
  // Whether a fireball that flew from (x0, y0, z0) to where it is this frame met a tree (this.trunks: its crown, or its
  // trunk) or a body (this.bodies: within half its radius of one) on the way; if so it is put back to where it met the
  // first of them (bl.hit: 'tree' or 'body').
  _ballHits(bl, x0, y0, z0) {
    let t = 2, what = '';
    const T = this.trunks, L = this.bodies;
    if (T) { const u = T.wayHit(x0, y0, z0, bl.x, bl.y, bl.z, bl.r, bl.lx, bl.lz); if (u >= 0) { t = u; what = 'tree'; } }
    if (L && L.length) { const u = bodyOnWay(L, x0, y0, z0, bl.x, bl.y, bl.z, bl.r * 0.5, this._bodyHit); if (u >= 0 && u < t) { t = u; what = 'body'; } }
    if (!what) return false;
    bl.x = x0 + (bl.x - x0) * t; bl.y = y0 + (bl.y - y0) * t; bl.z = z0 + (bl.z - z0) * t; bl.hit = what;
    return true;
  }
  // What the other powers' weather does to a fireball in the air over d s (see FIREBALL): true when it has gone out
  _ballAir(bl, d) {
    const b = this.b, up = bl.y - this._height(bl.x, bl.z);
    let wet = 0;
    for (let k = 0; k < 8; k++) {
      const o = k * 12, kind = b[o + 3], s = b[o + 6];
      if (s <= 0 || (kind !== 1 && kind !== 3 && kind !== 7)) continue;
      const R = Math.max(b[o + 2], 1), f = 1 - smoothstep(0.5, 1, hyp(b[o] - bl.x, b[o + 1] - bl.z) / R);
      if (f <= 0) continue;
      if (kind === 1) {
        if (DRAG || b[o + 7] >= 0.5 || up > Math.max(R, 20)) continue;       // (with drag the air does it: _ballWind)
        const ux = b[o + 4], uz = b[o + 5], ul = hyp(ux, uz); if (ul < 0.5) continue;
        const v = Math.min(s, FIREBALL.drift[1]), along = (bl.vx * ux + bl.vz * uz) / ul;
        if (along < v) { const dv = (v - along) * (1 - Math.exp(-d * FIREBALL.drift[0] * f)); bl.vx += ux / ul * dv; bl.vz += uz / ul * dv; }
      } else if (kind === 7 || up < Math.max(R, 30)) wet = Math.max(wet, f * Math.min(1, s * 2));
    }
    if (wet <= 0) return false;
    const e = Math.exp(-d * FIREBALL.wet * wet);
    bl.r *= e; bl.burstR *= e; bl.power *= e;
    return bl.r < FIREBALL.size[0] * FIREBALL.fizzle;
  }
  // The air a fireball flies through (with DRAG, see FIREBALL): the wind grid's where it is and, within a held
  // stream's area (up to the stream's own size off the ground, at least 20 m, as `drift` was), the stream's, each
  // counting by how firmly it holds there, as the wind stage's powerWind joins them. Returns [x, y, z] m/s (rewritten).
  _ballWind(bl) {
    const w = this.windAt(bl.x, bl.z, this._w) || this._w, b = this.b, up = bl.y - this._height(bl.x, bl.z);
    const wx = w[0] || 0, wz = w[1] || 0;
    let sx = 0, sz = 0, F = 0;
    for (let k = 0; k < 8; k++) {
      const o = k * 12; if (b[o + 3] !== 1 || b[o + 6] <= 0 || b[o + 7] >= 0.5) continue;
      const R = Math.max(b[o + 2], 1), f = 1 - smoothstep(0.5, 1, hyp(b[o] - bl.x, b[o + 1] - bl.z) / R);
      if (f <= 0 || up > Math.max(R, 20)) continue;
      // (a downburst's air runs out from its middle: round W10)
      if (DOWNBURST && b[o + 7] === BURST_MODE) { const rx = bl.x - b[o], rz = bl.z - b[o + 1], dd = Math.max(hyp(rx, rz), 0.5), u = outflowAt(dd, b[o + 10], b[o + 6]) * heightShare(up, b[o + 10]); sx += rx / dd * u * f; sz += rz / dd * u * f; F += f; continue; }
      sx += b[o + 4] * b[o + 6] * f; sz += b[o + 5] * b[o + 6] * f; F += f;
    }
    const hold = Math.min(F, 1);
    // (round W9: the weather's wind at the ball's own height, game/shear.js; the streams as the power drives them)
    let ax = wx, az = wz;
    if (SHEAR && this.map) { const l = landOf(this.map.meta), hw = windAtHeight(wx, wz, Math.max(up, 0), l.z0, l.d, BH); ax = hw[0]; az = hw[1]; }
    BU[0] = F > 0 ? ax + (sx / F - ax) * hold : ax; BU[1] = 0; BU[2] = F > 0 ? az + (sz / F - az) * hold : az;
    return BU;
  }
  _endBall(bl) {
    const k = this.balls.indexOf(bl); if (k >= 0) this.balls.splice(k, 1);
    if (bl.p && bl.p.tag === 'fireball') { bl.p.t = 0; bl.p.tag = ''; this._clear(bl.p.slot); }
    if (this._ball === bl) this._ball = null;
  }
  // A fireball bursts where it is (see FIREBALL). whirl: the whirl that took it in (the burning patch goes with it).
  _burst(bl, onWater, whirl) {
    const x = bl.x, z = bl.z, y = this._height(x, z), R = bl.burstR, pw = bl.power;
    this._endBall(bl);
    // (one that ends high in the air only cracks: a ring and sparks, no burning patch on the ground far below)
    if (bl.y - y < R * 2 + 6 || whirl) {
      const h = this._pulse(whirl ? FIREBALL.whirl : FIREBALL.burn, x, z, R, 2, 0, 0, FIREBALL.heat * pw, 1, y, 1);
      h.tag = 'burst'; h.ride = whirl || null;
      this._pulse(STRIKE_S, x, z, Math.max(2, R * 0.4), 6, 0, 0, 0.45 * pw, 0, y, 1);
      // (the crowns over the patch burn with it: once it has burnt, the trees there are not met in the air again, nor
      // their trunks above the tenth left of them; not over water, nor where a whirl carries the patch away)
      if (!whirl && !onWater && !((this.waterAt(x, z) || 0) > 0.05) && this.trunks && this.trunks.burnt) this.trunks.burnt(x, z, R, FIREBALL.burn);
      // (one that bursts on the ground, not over water nor in a whirl's air, digs a crater: game/crater.js burstEnergy;
      // one that bursts higher than its own size couples too little of its blast into the ground to matter)
      if (!whirl && !onWater && !((this.waterAt(x, z) || 0) > 0.05) && bl.y - y < bl.r * 2) this.craters.add(x, z, burstEnergy(R));
    }
    this._pulse(R * 2.2 / RING_SPEED + 0.25, x, z, R * 2.2, 15, 0, 0, FIREBALL.ring * pw, R * 0.3, bl.y, 0, undefined, undefined, RING_SPEED);
    if (onWater) for (let k = 0; k < 4; k++) { const a = k * 1.5708 + rnd() * 1.2; this._puff(x + Math.cos(a) * R * 0.6, z + Math.sin(a) * R * 0.6, Math.max(4, R * 0.7), 0.85, 12, Math.cos(a) * 1.5, Math.sin(a) * 1.5); }
    this.lastBurst = { x, y: bl.y, z, r: R, water: !!onWater, whirl: !!whirl, no: bl.no, hit: bl.hit || '' };
  }
  // Fire out, the game's part (the simulation's is the brush: see FIREOUT): fireballs in the air within r of (x, z)
  // go out in a puff, and the patches that bursts left burning there end. Returns how many things it ended.
  _snuff(x, z, r) {
    let n = 0;
    for (let k = this.balls.length - 1; k >= 0; k--) {
      const bl = this.balls[k]; if (bl.inHand || hyp(bl.x - x, bl.z - z) > r) continue;
      this._puff(bl.x, bl.z, Math.max(4, bl.r * 2), 0.5, 6, 0, 0); this._endBall(bl); n++;
    }
    for (const p of this.pulses) if (p.t > 0 && p.tag === 'burst' && hyp(p.args[0] - x, p.args[1] - z) <= r) { p.t = 0; p.tag = ''; this._clear(p.slot); n++; }
    return n;
  }
  // ... tapped or let go: it lies there a few seconds more (nothing catches again at once), and where there was
  // fire, heat or water under the aim a puff of steam is left
  _out(x, z, r, y) {
    const p = this._pulse(FIREOUT.life, x, z, r, 2, 0, 0, 1, 3, y, 0, undefined, undefined, 0, true);
    p.tag = 'out'; p.tail = 0.5;
    const on = this.aimIs;
    if (this._snuff(x, z, r) > 0 || on.fire > 0.05 || on.heat > 150 || on.water > 0.1) this._puff(x, z, clamp(r * 0.35, 4, 14), 0.5, 8, 0, 0);
    return p;
  }
  // A gravity field at (x, z), r wide, of a level (see FIELD). `most` stand at once: one more ends the oldest; one
  // laid with its middle inside another takes that one's place.
  _field(x, z, r, y, level) {
    const all = this.pulses.filter(q => q.t > 0 && q.tag === 'field');
    for (const q of all) if (hyp(q.args[0] - x, q.args[1] - z) < q.args[2]) q.t = 0;
    const left = all.filter(q => q.t > 0).sort((a, b) => a.no - b.no);
    while (left.length >= FIELD.most) left.shift().t = 0;
    for (const q of all) if (q.t <= 0) this._clear(q.slot);
    const L = FIELD.levels[level];
    const p = this._pulse(FIELD.life, x, z, r, 4, 0, 0, L.s, L.mode, y, L.mode ? 0 : -1, undefined, undefined, 0, true, false, true);
    p.tag = 'field'; p.tail = FIELD.tail; p.level = level;
    return p;
  }
  // What things weigh at a spot, in g, as the gravity fields (and a slam) have it: the brushes of gravity made
  // lighter or heavier, read as the simulation reads them (gravityWant in gpu/wgsl/sim.js). 1 where none acts.
  weightAt(x, z) {
    const b = this.b; let w = 1;
    for (let k = 0; k < 8; k++) {
      const o = k * 12; if (b[o + 3] !== 4 || b[o + 7] > 1.5 || b[o + 6] <= 0) continue;
      w += (b[o + 7] > 0.5 ? 1 : -1) * b[o + 6] * areaOf(hyp(b[o] - x, b[o + 1] - z), b[o + 2]);
    }
    return w;
  }
  // The black hole opens at (x, z), 4.5 m over the ground or the point aimed at in the air (y). One at a time.
  _open(x, z, y, life = HOLE.life) {
    const hole = this.hole;
    hole.on = true; hole.born = true; hole.age = 0; hole.life = life; hole.x = x; hole.z = z; hole.y = y + 4.5; hole.up = hole.y - this._height(x, z); hole.charge = 0; this._clear(0);
  }
  // ... and is led: while the power is held it creeps toward the aim, over the ground as high as it hung, and lives
  // on at a slower pace (see HOLE). Returns whether it moved.
  _lead(x, z, dt) {
    const hole = this.hole, hx = x - hole.x, hz = z - hole.z, hd = hyp(hx, hz);
    hole.held = true;
    if (hd <= 2) return false;
    const st = Math.min(HOLE.steer * dt * this.timeAt(hole.x, hole.z).scale, hd - 2);
    hole.x += hx / hd * st; hole.z += hz / hd * st; hole.y = this._height(hole.x, hole.z) + hole.up;
    this._found('steer');
    return true;
  }

  // input: { sel: 0..9, area: 0..1, cast: { down, pressed, released, heldMs, dx, dy, hasDir, mag, peak } }   (dx right, dy up on the pad)
  // aim: { x, y, z } where the middle of the picture meets the ground. camYaw: the way the camera looks.
  update(dt, input, player, aim, camYaw, mapSize, cam) {
    const c = input.cast, sel = input.sel, area = input.area;
    this._padT += dt;
    const pw = this.active >= 0 && !c.pressed ? this.active : sel;           // the power the size is for
    const whole = WIDE[pw] && area >= WHOLE;
    // the middle of the area: the aim, kept within reach; the whole map has its middle in the middle
    // (the reach is measured along the ground, so a flyer a few hundred metres up can cast at the ground below)
    let ax = aim.x, az = aim.z;
    const ddx = ax - player.x, ddz = az - player.z, dist = hyp(ddx, ddz);
    // aimed in the air (main.js gives this.air: a cloud the middle of the picture meets, or the clouds' base under open
    // sky; game/airaim.js), the point itself, as far as it is (up to 2500 m along the view): wind, fire, gravity, time
    // and mist act on the clouds there (their held brush is the sky brush, which only the clouds read: engine
    // _cloudEdits), the black hole forms there and a blink goes there; water and ice fall from there onto the ground
    // under it, and lightning and growth act on that ground
    const air = this.air, sky = !!(air && air.on && pw !== SWORD && pw !== SPACE && !whole);
    this._sky = sky && (pw === WIND || pw === FIRE || pw === GRAVITY || pw === TIME || pw === MIST);
    this.skyB[6] = 0;
    if (sky) { ax = air.x; az = air.z; }
    else if (pw === SPACE) {
      // (the Bend reaches as far as the eye: anywhere in the world but its rim; see BEND)
      const wd = this.map && this.map.world, x0 = wd ? -wd.x0 : 0, z0 = wd ? -wd.z0 : 0, sz = wd ? wd.size : mapSize, m = BEND.rim;
      ax = clamp(ax, x0 + m, x0 + sz - m); az = clamp(az, z0 + m, z0 + sz - m);
    }
    else if (dist > REACH) { ax = player.x + ddx / dist * REACH; az = player.z + ddz / dist * REACH; }
    // (flying, an aim at the open sky that meets nothing acts on the ground under it)
    const ay = sky ? (this._sky ? air.y : this._height(ax, az)) : player.flying && aim.hit === false ? this._height(ax, az) : aim.y;
    const R = whole ? 1e5 : radiusOf(area, pw), Rs = whole ? R_MAX : R;           // Rs: the size that strengths are scaled by
    // which way: the pad's slide turned to the way the camera looks
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    let dx = sin, dz = -cos;                                                   // away from the eye, if no way is given
    const hasDir = !!c.hasDir;
    if (hasDir) { const wx = c.dx * cos + c.dy * sin, wz = c.dx * sin - c.dy * cos, l = hyp(wx, wz) || 1; dx = wx / l; dz = wz / l; }
    // (a power being held: where it was aimed the frame before, from the press through the frame it is let go on, for
    // the stroke its brush sweeps between the two: see _stroke)
    {
      const fol = this._fol;
      if ((c.pressed ? sel : this.active) >= 0 && pw !== SPACE && pw !== SWORD) {
        if (c.pressed || !fol.on || fol.sky !== sky) { fol.x = fol.px = ax; fol.z = fol.pz = az; fol.on = true; fol.sky = sky; }
        else { fol.px = fol.x; fol.pz = fol.z; fol.x = ax; fol.z = az; }
      } else fol.on = false;
    }
    const mx = whole ? mapSize / 2 : ax, mz = whole ? mapSize / 2 : az;
    let hint = '', ringR = whole ? 0 : R;
    const hole = this.hole;
    this.tapped = -1; this.sky.rain = 0; this.shake = 0; hole.born = false; hole.held = false; this.blink = null;
    this.letGo = -1; this.letGoAbility = ''; this.letGoTap = false; this.launch[3] = 0; this._loosed = null; this.thrown = 0;
    // (a send leaves the hand when it is slid: a tornado walking off, a gather thrown, overgrowth running)
    if (this.sent && !this._sentWas) { const h = this.castHand; if (h) this._launchIn = HELD.launch.lag; else this._launch(player.x, player.y + FIREBALL.hand, player.z); }
    this._sentWas = this.sent;
    // (H8: what leaves the hand, and the record of where it left from, waits HELD.launch.lag s for the hand's peak)
    if (this._launchIn > 0 && (this._launchIn -= dt) <= 1e-3) {
      this._launchIn = 0; const h = this.castHand;
      this._launch(h ? h[0] : player.x, h ? h[1] : player.y + FIREBALL.hand, h ? h[2] : player.z);
      const bl = this._pendBall; this._pendBall = null;
      if (bl && bl.pend && this.balls.includes(bl)) { const [tx, tz, ty, hasDir, dx, dz, mag] = bl.pend.a; this._loose(bl, tx, tz, ty, hasDir, dx, dz, mag); }
    }
    this.aimAt[0] = ax; this.aimAt[1] = ay; this.aimAt[2] = az; this.aimDir[0] = dx; this.aimDir[1] = dz; this.aimDir[2] = hasDir ? slid0(c) : 0;
    this.thunder.length = 0;
    this.sword.tick(dt, player, cam);
    let gathering = false, storming = false;

    if (c.pressed) {
      this.active = sel; this.charge = 0; this.might = 0; this.over = 0; this.sent = false; this._mine = null; this.casts++; this._next = 0.15; this._hold = null; this.form = ''; this._rang = false; this._bank = null;
      // (which ability: a press that follows a plain tap of the same power within DOUBLE_S is a double tap, and
      // takes the power's 'double' ability for this cast; otherwise the power's own self, which may yet become its
      // 'send' or its 'small' ability as it is held: below)
      const dbl = this._padT - this._tapAt < DOUBLE_S && this._tapSel === sel ? abilityOn(sel, 'double') : -1;
      this.sub = Math.max(0, dbl); this.ability = dbl > 0 ? ABILITIES[sel][dbl].key : ''; this._tapAt = -9;
      // (the first tap of a double tap is taken back: what it began is ended, so that a double tap for fire out
      // does not light a flame first, nor one for a gravity field slam the ground)
      if (dbl > 0) for (const p of this.pulses) if (p.t > 0 && p.no > this._tapNo && p.no <= this._tapEnd) { p.t = 0; p.tag = ''; this._clear(p.slot); }
      if (dbl > 0) this._volley = null;
      this._ffT = this._rwT = 0;
      this._holed = false; this._ball = null; this._wbOut = null; this._dirSeen = false; this._sending = false; this._sendCh = 0;
    }
    // (held still for SEND_MS and then slid: the 'send' ability takes over from the power's own self, with the
    // strength the hold built; slid at once, it stays the power's own slid form. Held still at the smallest size:
    // the 'small' ability.)
    if (this.active >= 0 && this.active !== SWORD && c.down && !this.ability) {
      const pw0 = this.active;
      if (hasDir && !this._dirSeen) {
        this._dirSeen = true;
        const k = c.heldMs >= SEND_MS ? abilityOn(pw0, 'send') : -1;
        if (k > 0) { this.sub = k; this.ability = ABILITIES[pw0][k].key; this._sending = true; this._sendCh = this.charge; }
      } else if (!hasDir && !this._dirSeen && c.heldMs > TAP_MS && R <= HOLE.under) {
        const k = abilityOn(pw0, 'small');
        if (k > 0) { this.sub = k; this.ability = ABILITIES[pw0][k].key; }
      }
    }
    this._mid = mapSize / 2;
    const i = this.active, able = i >= 0 ? this.ability : '';
    const slid = clamp(c.mag === undefined ? 1 : c.mag, 0, 1);                // how far the thumb is slid, if it is
    if (i >= 0 && i !== SWORD && c.down && c.heldMs > TAP_MS) {
      // (what has left the hand keeps its strength: the meter stays full while the thumb steers it)
      const want = this.sent ? 1 : this._sending ? this._sendCh : hasDir ? slid : clamp((c.heldMs - TAP_MS) / 1000 / GROW_S, 0, 1);
      this.charge += (want - this.charge) * Math.min(1, dt * 10);
      const ch = this.charge, show = ch;
      if (i === WIND && able === 'tornado') {
        // The Tornado (see TORNADO): it spins up where it is aimed; slid, it leaves the hand where it stands (where
        // it is aimed, if the thumb slid at once) and walks that way, steered while the thumb stays down
        const Rt = Math.min(whole ? TORNADO.most : R, TORNADO.most) * TORNADO.wide, b = this.b;
        if (hasDir && !this.sent) {
          const there = !whole && b[3] === 1 && b[7] >= 0.5 && b[6] > 0;     // (the whirl it grew from; a whole map's turns round the map's middle: then the aim)
          this._tornado(there ? b[0] : ax, there ? b[1] : az, Rt, ay, TORNADO.speed[1], dx, dz, Math.max(slid, 0.01)); this.sent = true;
        }
        if (this.sent) {
          this._clear(0); this.form = 'Tornado: walking';
          const p = this._tagged('tornado');
          if (p && hasDir) { const v = TORNADO.walk[0] + (TORNADO.walk[1] - TORNADO.walk[0]) * slid; this._steer(p, dx * v, dz * v, STEER.tornado, dt); }
          if (p) p.fed = true;
        } else {
          // (heavy gravity presses it flat, as it does one that walks: see the pulses below)
          const wgt = Math.max(1, this.weightAt(ax, az));
          this.form = wgt >= 1.5 ? 'Tornado: pressed flat' : 'Tornado';
          this._set(0, ax, az, Rt, 1, 0, 0, (TORNADO.speed[0] + (TORNADO.speed[1] - TORNADO.speed[0]) * ch) / wgt, 1, ax, az, ay, show);
        }
        ringR = Rt;
      } else if (i === WIND) {
        if (hasDir) { this.form = 'Wind'; this._set(0, mx, mz, R, 1, dx, dz, 3 + 42 * ch, 0, mx, mz, ay, show); }
        // (a whirl over the whole map is one great storm turning round its middle)
        else { this.form = 'Whirl'; this._set(0, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, 6 + 44 * ch, 1, mx, mz, ay, show); }
      } else if (i === FIRE && able === 'fireball') {
        // The Fireball (see FIREBALL): it gathers at the hand for as long as the pad is held
        this.form = 'Fireball'; this._clear(0);
        let bl = this._ball && this._ball.inHand ? this._ball : null;
        if (!bl) bl = this._ball = this._newBall(player, R);
        if (bl) { bl.power = 0.45 + 0.55 * ch; this._inHand(bl, player, dx, dz); ringR = bl.burstR; }
      } else if (i === FIRE && able === 'out') {
        // Fire out (see FIREOUT): where it is aimed, for as long as it is held
        this.form = 'Fire out'; ringR = R * FIREOUT.wide;
        this._set(0, mx, mz, ringR, 2, 0, 0, 1, 3, mx, mz, ay, 0);
        this._snuff(mx, mz, ringR);
      } else if (i === FIRE) {
        // (at the low end the ground only warms and what can burn only smokes; it takes about a tenth to set light to it)
        const rate = (40 + 3460 * ch * ch) * Math.min(1, Math.sqrt(12 / Rs));
        this.form = hasDir ? 'Driven fire' : this.aimIs.heat >= HOT.white ? 'Heat: white hot' : 'Heat';
        // (swept: the heat is laid along the way the aim came this frame, the same heat in all, see _stroke)
        const st = this._stroke(mx, mz, R, whole);
        this._set(0, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, rate * st.k, 1, st.x0, st.z0, ay, show);
        if (!hasDir && !this._sky) {
          const on = this.aimIs;
          // on water it boils steam off (see STEAM)
          if (ch >= STEAM.from && on.water >= STEAM.water) {
            this.form = 'Heat: steam'; this._next -= dt;
            if (this._next <= 0) {
              const a = rnd() * 6.2832, pr = Math.max(4, R * 0.5), d = rnd() * STEAM.at * R;
              this._puff(mx + Math.cos(a) * d, mz + Math.sin(a) * d, pr, STEAM.thick * ch, STEAM.life, 0, 0, true);
              this._next = STEAM.every; this._found('steam');
            }
          }
        }
      } else if (i === WATER) {
        const rate = (0.02 + 1.33 * Math.pow(ch, 1.5)) * fallOf(Rs);
        if (hasDir) {
          // what pours is driven the way it is sent; beyond 50 m all the water of the area with it: a flood
          const push = surgeOf(R, ch);
          const st = this._stroke(mx, mz, R, whole);
          this.form = 'Surge'; this._set(0, mx, mz, R, 3, dx * push, dz * push, rate * st.k, 0, st.x0, st.z0, ay, show);
          if (!this._sky) this._quench(mx, mz, R, ch, dt);
        } else if (beyond(R)) {
          // rain from the sky over the area (a brush of kind 7: the simulation lets it fall as the weather's rain
          // does: water where the ground is warm, snow where it is cold; a drizzle only wets)
          this.form = 'Rain'; this._set(0, mx, mz, R, 7, 0, 0, rate, 0, mx, mz, ay, show);
        } else {
          // (a pour carried across the land leaves a wet trail, not a row of puddles: the same water, laid along the way)
          const st = this._stroke(mx, mz, R, whole);
          this.form = 'Pour'; this._set(0, mx, mz, R, 3, 0, 0, rate * st.k, 0, st.x0, st.z0, ay, show);
          // (on fire or hot ground it hisses up steam as it puts it out: see QUENCH)
          if (!this._sky) this._quench(mx, mz, R, ch, dt);
        }
      } else if (i === GRAVITY) {
        const s = ch;
        if (able === 'fields') {
          // A gravity field (see FIELD): it lies where it is aimed for as long as the pad is held, at the level
          // the thumb asks for, and stays when the thumb lifts
          const lv = fieldLevel(hasDir, c.dy, slid), L = FIELD.levels[lv];
          this.form = 'Field: ' + L.name.toLowerCase(); this._clear(0);
          let p = this._mine && this._mine.t > 0 && this._mine.tag === 'field' ? this._mine : null;
          if (!p) p = this._mine = this._field(mx, mz, R, ay, lv);
          const a = p.args; a[0] = mx; a[1] = mz; a[2] = R; a[6] = L.s; a[7] = L.mode; a[8] = ay; a[9] = L.mode ? 0 : -1; p.level = lv; p.t = p.T;
          if (lv === 3) this.shake = clamp(1 - hyp(mx - player.x, mz - player.z) / (R + 30), 0, 1) * 0.6;
        } else if (able === 'hole') {
          // The Black hole (see HOLE): it opens where it is aimed as the pad is held, one to a cast, and follows the
          // aim for as long as the thumb stays down
          this._clear(0); this.form = 'Black hole';
          if (!hole.on && !this._holed) { this._holed = true; this._open(mx, mz, ay, HOLE.long); }
          if (hole.on && this._lead(mx, mz, dt)) this.form = 'Black hole: led';
        } else if (this._wbOut || (this.wb.hand && hasDir && !hole.on)) {
          // The ball of water the Gather made of the clouds (game/waterball.js): slid, it leaves the hand and flies
          // that way, steered while the thumb stays down and slid
          if (!this._wbOut) { this._wbOut = this.wb.send(dx, dz, slid); this.sent = true; const b = this._wbOut; if (b) this.thrown = momentumOf(RECOIL.water, b.r, Math.hypot(b.vx, b.vy || 0, b.vz)); }
          this.form = 'Water ball: sent'; this._clear(0);
          if (this.wb.list.includes(this._wbOut)) this.wb.steer(this._wbOut, hasDir ? dx : null, dz, slid);
        } else if (able === 'throw' && (this.sent || hasDir) && !hole.on) {
          // The Throw (see THROW): slid, the gather leaves the hand with what it holds (slid at once, it grabs what
          // is there and throws that) and flies by itself (two pulses: itself and its wind); the thumb, while it
          // stays down and slid, steers it
          if (!this.sent) {
            const b = this.b, there = b[3] === 4 && b[7] === 2 && b[6] > 0, mt = Math.max(this.might, THROW.least);
            this._throw(there ? b[0] : mx, there ? b[1] : mz, R, ay, there ? b[6] : 34 * (1 + GATHER.pull * mt), there ? Math.max(b[11], THROW.least) : mt, dx, dz, slid); this.sent = true;
          }
          this.form = 'Throw'; this._clear(0);
          const p = this._tagged('throw'), w = this._tagged('throwWind');
          if (p && hasDir) {
            const v = THROW.speed[0] + (THROW.speed[1] - THROW.speed[0]) * slid;
            this._steer(p, dx * v, dz * v, STEER.throw, dt);
            // (its wind goes with it, the way it is going now)
            const u = hyp(p.vx, p.vz) || 1;
            if (w) { w.vx = p.vx; w.vz = p.vz; w.args[4] = p.vx / u; w.args[5] = p.vz / u; w.args[6] = u * THROW.wind; }
          }
        } else if (hasDir) {
          // up and down on the pad are up and down; left and right pull sideways as the camera sees it
          const l = hyp(c.dx, c.dy) || 1, px = c.dx / l, py = c.dy / l;
          const crush = py < 0 && Math.abs(py) >= Math.abs(px);
          this.form = Math.abs(py) >= Math.abs(px) ? (py > 0 ? 'Lift' : 'Crush') : 'Pull';
          if (crush) this.shake = clamp(1 - hyp(ax - player.x, az - player.z) / (R + 30), 0, 1) * s;
          this._set(0, crush ? ax : mx, crush ? az : mz, R, 4, cos * px * 26 * s, sin * px * 26 * s, (py > 0 ? 3.0 : 5.5) * s, 3, mx, mz, ay, Math.abs(py) >= Math.abs(px) ? -py : 0);   // (a pull sideways neither lifts nor crushes)
          // a crush coming down hard sends a ring of force out over the ground from its rim, once
          if (crush && s >= 0.3 && !this._rang) { this._rang = true; this._pulse(R * 1.5 / RING_SPEED + 0.25, ax, az, R * 2.4, 15, 0, 0, 0.55, R * 0.8, ay, 0, undefined, undefined, RING_SPEED); }
        } else if (hole.on) {
          // held while the black hole lives: it is led (see _lead)
          this.form = 'Black hole'; this._clear(0);
          if (this._lead(mx, mz, dt)) this.form = 'Black hole: led';
        } else {
          this.form = 'Gather'; gathering = true;
          // held on past its full strength it goes on building: harder, and from further off (the smallest, which
          // collapses, has no time to)
          if (ch > 0.95 && R > HOLE.under) this.might = Math.min(1, this.might + dt / GATHER.build);
          const mt = this.might, reach = gatherReach(R, mt);
          if (mt >= GATHER.great) this.form = mt >= 1 ? 'Great gather: full' : 'Great gather';
          // (aimed at the clouds: its ring there, wider, is what it draws in: see SKY_GATHER)
          const Rg = this._sky ? skyGatherR(R, mt) : R;
          this._set(0, mx, mz, Rg, 4, 0, 0, (4 + 30 * ch) * (1 + GATHER.pull * mt), 2, mx, mz, ay, mt);
          // the mark on the ground grows with its reach, and the ground near it trembles, harder as it builds
          ringR = this._sky ? Rg : R * (1 + (GATHER.reach + GATHER.more - 1) * mt);
          if (this._sky) this.form = this.wb.hand ? 'Water ball: slide to send, let go to free' : 'Gather: clouds';
          this.shake = clamp(1 - hyp(mx - player.x, mz - player.z) / (reach + 30), 0, 1) * ch * (0.1 + 0.5 * mt);
          // held on the smallest area it falls in on itself (the gather's own; one armed to be thrown does not)
          if (R <= HOLE.under && able !== 'throw') {
            hole.charge += dt;
            if (hole.charge > HOLE.after * 0.4) this.form = 'Gather: collapsing';
            if (hole.charge >= HOLE.after) this._open(mx, mz, ay);
          }
          // (armed to be thrown: the line under the aim says how)
          if (able === 'throw') this.form = 'Gather: slide to throw';
        }
      } else if (i === ICE) {
        // (the brush's mode carries how much of the power is used: at the low end there is frost and no ice to speak of)
        const grow = (0.01 + 1.49 * Math.pow(ch, 1.5)) * Math.min(1, Math.sqrt(12 / Rs)), tall = 0.12 + 0.88 * ch;
        if (hasDir) {
          // a wall thrown up from the aim the way it is sent: three times as long as the area is wide (50 m at most);
          // beyond 50 m, as long as the area is wide (1500 m at most, the whole map's too) and 30 m thick
          // (no thinner than a few cells, and never much taller than it is thick: ice that stands as a blade breaks;
          // a long wall grows as fast as one of 50 m, or it would take minutes to stand)
          const far = beyond(R), len = far ? Math.min(Rs, WALL.most) : Math.min(R * 3, LIMIT), wide = far ? WALL.thick : Math.max(4.5, R * 0.3);
          const up = (0.01 + 1.49 * Math.pow(ch, 1.5)) * Math.min(1, Math.sqrt(12 / Math.min(Rs, LIMIT))) * 1.6;
          this.form = 'Ice wall'; this._set(0, ax + dx * len, az + dz * len, wide, 5, dx, dz, up, ch, ax, az, ay, Math.min(clamp(R * 0.6, 2.5, 12), wide * 1.5) * tall);
        } else {
          // (the frost spreads out from the aim over FREEZE_SPREAD s and more the wider it is, not all of the area at
          // once: the owner on build 933, "slow down the freeze it freezes everything make it a gradual thing")
          const held = Math.max(0, (c.heldMs - TAP_MS) / 1000), go = Math.min(1, held / freezeSpread(R));
          const Rf = Math.max(Math.min(R, 3), R * (FREEZE_SPREAD.least + (1 - FREEZE_SPREAD.least) * (1 - (1 - go) * (1 - go))));
          // (swept: the frost is laid along the way the aim came this frame, as the held fire and water are, see _stroke)
          const st = this._stroke(mx, mz, Rf, whole);
          this.form = go < 1 ? 'Freeze: spreading' : 'Freeze'; this._set(0, mx, mz, Rf, 5, 0, 0, grow * FREEZE_SPREAD.slow * st.k, ch, st.x0, st.z0, ay, iceTall(R) * tall);
          // held on fire or hot ground it quenches it, and steam flashes off (see QUENCH)
          if (!this._sky) this._quench(mx, mz, Rf, ch, dt);
        }
      } else if (i === LIGHTNING && able === 'orb') {
        // Ball lightning (see ORB): there at the aim, led by it while held
        this._clear(0); this.form = this.orb.on && hyp(this.orb.x - mx, this.orb.z - mz) > 3 ? 'Ball lightning: led' : 'Ball lightning';
        this._orbAt(mx, mz, ay, dt, true); ringR = ORB.stun;
      } else if (i === LIGHTNING) {
        this._clear(0);
        if (hasDir) {
          // bolts strike one after another along the way it is sent, each a few metres on (at the tallest thing
          // within 4 m), from the aim out to twice the area's width (200 m at most)
          this.form = 'Chain lightning';
          if (!this._chain) this._chain = { x: ax, z: az, d: 0, wait: 0 };
          const ch2 = this._chain, run = Math.min(R * 2, 200); ch2.wait -= dt;
          if (ch2.wait <= 0 && ch2.d <= run) { this._strike(ch2.x + dx * ch2.d, ch2.z + dz * ch2.d, 0.35 + 0.65 * ch, 4); ch2.d += 3 + 3 * ch; ch2.wait = 0.16 - 0.08 * ch; }
          if (ch2.d > run) { ch2.d = 0; ch2.x = ax; ch2.z = az; ch2.wait = 0.5; }
        } else {
          // a storm builds over the area (over the whole map: one storm over everything): the sky and the simulation
          // are told where it is, how wide and how strong (this.storms), and make its cloud and its rain; it strikes
          // and gusts (see _stormsStep). The longer it is held the stronger it gets, and the longer it will live
          // once let go. While held it stays at the aim. The meter round the pad shows the storm's own strength.
          this.form = 'Storm'; storming = true;
          // (the slider moved to or from the whole map while held: the storm held so far is let go, and the whole
          // map's (or a sized one) taken hold of: there is never more than one over the whole map)
          if (this._held && this._held.whole !== whole) this._letGo(this._held);
          const st = this._held || (this._held = this._storm(mx, mz, R, whole)), k = Math.min(1, dt * 3); st.x += (mx - st.x) * k; st.z += (mz - st.z) * k; st.r += (R - st.r) * k;
          st.s = Math.min(1, st.s + dt * (1 - STORM.low) / STORM.build); st.heldT += dt;      // (heldT: real seconds held)
          this.charge = st.s;
        }
      } else if (i === MIST && this._sky) {
        // aimed in the air: cloud gathers there (as a gather's rising air gathers it: the sky brush, kind 4 mode 2)
        this.form = 'Gather cloud';
        this._set(0, mx, mz, R, 4, 0, 0, 34 * (0.25 + 0.75 * ch), 2, mx, mz, ay, show);
      } else if (i === MIST) {
        // puffs of fog settle at random over the area, one every third of a second or so, thicker the longer it is
        // held (held long, thicker than shows: it spreads and thins as it lies, so it stays thick fog for a good
        // while); each lasts half a minute. Sent one way, they drift that way: a fog bank
        this._clear(0);
        this.form = hasDir ? 'Fog bank' : 'Mist';
        if (R > LIMIT) {
          // over a wide area: a bank of fog, not puffs. Held still it lies over the area and thickens the longer it
          // is held: a thin mist within a second, then slowly to the full, where the land stands in thick fog (sight
          // is down to some tens of metres). It lasts half a minute once let go.
          let p = this._bank;
          if (p && p.sent && !p.front && p.go >= p.lim) p = this._bank = null;      // (it has rolled over the area: let go, it rolls on, and the next sets out)
          if (!p || p.sent !== hasDir || (!hasDir && p.whole !== whole) || !this._banks.includes(p)) {
            if (hasDir) {
              // sent one way: a bank as wide as the area that starts up wind of the aim (and of the player, if they
              // stand up wind of it), rolls over it at up to 50 m/s and on; once it has passed, the next sets out.
              // (The whole map: a front, the rim of a bank far wider than the map, which rolls in and stays.)
              const rb = whole ? BANK.front * mapSize : R, lead = BANK.lead + Math.max(0, (ax - player.x) * dx + (az - player.z) * dz);
              p = this._bankAt(ax - dx * (rb + lead), az - dz * (rb + lead), rb, false, FOG.life, true);
              p.front = whole; p.lim = whole ? rb + lead : 2 * rb + lead + BANK.lead;
            } else p = this._bankAt(mx, mz, R, whole, FOG.life);
            this._bank = p;
          }
          if (hasDir) {
            // (how far the thumb has slid: how fast it rolls and how thick it is)
            const v = (0.4 + 0.6 * ch) * clamp(Rs / 8, 6, 50), on = p.go < p.lim ? v : 0;
            p.vx = dx * on; p.vz = dz * on; p.want = 0.3 + 0.7 * ch; p.rate = 3 * BANK.grow;
          } else {
            // (it lies where it is aimed: it follows the aim, and the size chosen)
            const e = Math.min(1, dt * 2); p.vx = p.vz = 0; p.want = 1; p.rate = BANK.grow;
            if (!whole) { p.x += (mx - p.x) * e; p.z += (mz - p.z) * e; p.r += (R - p.r) * e; }
          }
          p.held = true;
        } else {
        this._next -= dt;
        if (this._next <= 0) {
          const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * R * 0.8, v = hasDir ? 1.5 + 4 * ch : 0;
          this._puff(mx + Math.cos(a) * d, mz + Math.sin(a) * d, Math.max(4, R * 0.45), 0.4 + 0.8 * ch, FOG.life, dx * v, dz * v);
          this._next = FOG.every;
        }
        }
      } else if (i === BLOOM && able === 'grow') {
        // Overgrowth (see OVERGROW): slid after a hold, the front leaves the hand where it is aimed and runs that way,
        // steered while the thumb stays down
        // (at the whole map's size it leaves from the aim too, as the Tornado does: from the map's middle, kilometres off,
        // nothing of it was seen)
        const w = clamp(R * OVERGROW.wide, OVERGROW.least, OVERGROW.most);
        if (hasDir && !this.sent) { this._overgrow(ax, az, w, ay, dx, dz, Math.max(slid, 0.01), this._sendCh); this.sent = true; }
        this._clear(0); this.form = 'Overgrowth';
        const p = this._tagged('overgrow');
        if (p && hasDir) { const v = OVERGROW.speed[0] + (OVERGROW.speed[1] - OVERGROW.speed[0]) * slid; this._steer(p, dx * v, dz * v, STEER.grow, dt); }
        ringR = w;
      } else if (i === BLOOM && able === 'revive') {
        // Revive (see REVIVE): over the area the fallen stand, the cut rejoin, the lost come back, houses mend
        this.form = 'Revive'; this._set(0, mx, mz, R, 9, 0, 0, 0.3 + 0.7 * ch, 4, mx, mz, ay, show);
      } else if (i === BLOOM && able === 'giant') {
        // Giant trees (see GIANTS): the trees round the aim grow past their size while it is held (gpu/plants.js)
        this.form = 'Giant trees'; this._set(0, ax, az, GIANTS.r, 9, 0, 0, 0.3 + 0.7 * ch, 5, ax, az, ay, show); ringR = GIANTS.r;
      } else if (i === BLOOM) {
        // (bloom reaches the whole map: a strip of wild growth runs out twice the area's size, as far as the map is wide)
        // (held, it spreads out from the aim over BLOOM_GROW.spread s; the ring shows where it will reach)
        const sp = whole ? 1 : BLOOM_GROW.from + (1 - BLOOM_GROW.from) * smoothstep(0, 1, (c.heldMs - TAP_MS) / 1000 / BLOOM_GROW.spread);
        if (hasDir) { const len = Math.min(R * 2, whole ? mapSize : 2 * R_MAX); this.form = 'Wild growth'; this._set(0, mx + dx * len, mz + dz * len, Math.max(2, R * 0.35), 9, dx, dz, 0.1 + 0.9 * ch, 1, mx, mz, ay, show); }
        else { const st = this._stroke(mx, mz, R * sp, whole); this.form = 'Bloom'; this._set(0, mx, mz, R * sp, 9, 0, 0, (0.1 + 0.9 * ch) * st.k, 0, st.x0, st.z0, ay, show); }
      } else if (i === TIME) {
        // a bubble of changed time over the area. Held still it runs slow (at full strength a twentieth of the
        // usual pace); slid toward the eye it runs backward (the area is drawn back to how it was); slid any other
        // way it runs fast (up to eight times)
        // (held on, fast forward and the rewind go further: see RUSH)
        const back = hasDir && c.dy < 0 && Math.abs(c.dy) >= Math.abs(c.dx);
        let mode, s;
        if (back) {
          this._rwT += dt; this._ffT = 0; mode = 2;
          const m = Math.min(RUSH.back, Math.pow(2, Math.max(0, this._rwT - RUSH.after) / RUSH.double)); s = (0.2 + 0.8 * ch) * m;
          this.form = m >= 1.5 ? 'Rewind ' + RUSH_LABEL(m) : 'Rewind';
        } else if (hasDir) {
          this._ffT += dt; this._rwT = 0; mode = 1;
          s = Math.min(RUSH.most, (1 + 7 * ch) * Math.pow(2, Math.max(0, this._ffT - RUSH.after) / RUSH.double)) - 1;
          this.form = this._ffT > RUSH.after ? 'Fast forward ' + RUSH_LABEL(Math.max(8, 1 + s)) : 'Fast forward';
        }
        else { this.form = 'Slow time'; mode = 0; s = 0.45 + 0.5 * ch; this._ffT = this._rwT = 0; }
        this._set(0, mx, mz, R, 16, 0, 0, s, mode, mx, mz, ay, 0.25 + 0.75 * ch);
      } else if (i === SPACE && this._hold === 'bendDone') {
        // (come out at the far end of the bend while still holding: it is gone, and no other is made until let go)
        this._clear(0); this.form = 'Through';
      } else if (i === SPACE) {
        // the Bend: a lane from where the player stood when it began to the aim. Slid toward the eye it stretches
        // (as Time's rewind is the slide toward you); held still, or slid any other way, it folds
        this._clear(0);
        const back = hasDir && c.dy < 0 && Math.abs(c.dy) >= Math.abs(c.dx);
        if (this._hold !== 'bend') {
          if (this.bends.length >= BEND.most) this.bends.shift();
          const bh = this.castHand && hyp(this.castHand[0] - player.x, this.castHand[2] - player.z) < 2 ? this.castHand : null, bax = bh ? bh[0] : player.x, baz = bh ? bh[2] : player.z;
          this.bends.push({ ax: bax, az: baz, ay: this._height(bax, baz), bx: mx, bz: mz, by: 0, w: BEND.least, k: 1, on: 0, life: BEND.life, held: true, fresh: true });
          this._hold = 'bend';
        }
        const b = this.bends[this.bends.length - 1];
        // (new: its start a knee's length behind the player, so that they stand where it is whole)
        if (b.fresh) { const fx = mx - b.ax, fz = mz - b.az, fl = hyp(fx, fz); if (fl > 1) { const e = Math.min(BENDW.knee, 0.25 * fl); b.ax -= fx / fl * e; b.az -= fz / fl * e; } b.bx = mx; b.bz = mz; b.fresh = false; }
        else {
          // (its end eases after the aim: a far aim that jumps across a ridge slides there over `ease` s, not at once)
          const f = 1 - Math.exp(-dt / BEND.ease); b.bx += (mx - b.bx) * f; b.bz += (mz - b.bz) * f;
          if (Math.abs(mx - b.bx) + Math.abs(mz - b.bz) < 0.05) { b.bx = mx; b.bz = mz; }
        }
        const L = hyp(b.bx - b.ax, b.bz - b.az);
        b.by = this._height(b.bx, b.bz); b.w = clamp(Math.max(R * BEND.wide, L * BEND.lane), BEND.least, BEND.mostW); b.held = true; b.life = BEND.life;
        b.k = back ? Math.max(1 / (1 + (BEND.stretch - 1) * ch), Math.min(1, L / BEND.far)) : Math.pow(clamp(L / BEND.near, BEND.fold, BEND.foldMost), ch);
        ringR = b.w;
        // (the line under the aim names it and how far it has gone: "Fold · 4 times as near"; made once each)
        const x = Math.max(1, Math.round(back ? 1 / b.k : b.k));
        this.form = BEND_HINT[(back ? 's' : 'f') + x] ??= (back ? 'Stretch · ' + x + ' times as far' : 'Fold · ' + x + ' times as near');
      }
      hint = whole && (i === TIME || i === MIST) ? (WHOLE_HINT[this.form] ??= this.form + ' · whole map') : this.form;   // (made once each)
    }
    if (!gathering) hole.charge = 0;
    if (i === SWORD || (i < 0 && sel === SWORD)) hint = this.sword.cast(dt, input, player, aim, cam, mapSize) || hint;
    if (c.released && i === SWORD) { this.active = -1; this.charge = 0; }
    if (c.released && i >= 0 && i !== SWORD) {
      this.letGo = i; this.letGoAbility = able; this.letGoTap = c.heldMs <= TAP_MS;
      // (a send has already left the hand, when it was slid: only what leaves now is recorded)
      if (!this.sent) { const h = this.castHand; if (h) this._launchIn = HELD.launch.lag; else this._launch(player.x, player.y + FIREBALL.hand, player.z); }
      this._clear(0);
      this._chain = null; this._hold = null;
      if (c.heldMs <= TAP_MS) {
        // (a plain tap of the power's own self is remembered: the thumb back down soon after is a double tap)
        if (!able) { this._tapAt = this._padT; this._tapSel = i; this._tapNo = this._no; }
        // the quick form. A plain tap is all of it; a flick is as much of it as the flick was long (a short one: a puff)
        const f = hasDir ? 0.12 + 0.88 * clamp(c.peak === undefined ? 1 : c.peak, 0, 1) : 1;
        // (a push sends a ring of force out over the ground; one flicked a way runs out that way, in a fan)
        const fan = hasDir ? 0.3 : 0;
        if (able === 'tornado') {
          // a tornado there at once, walking away from the eye (or the way it was flicked)
          this._tornado(ax, az, Math.min(whole ? TORNADO.most : R, TORNADO.most) * TORNADO.wide, ay, TORNADO.speed[1], dx, dz, 0.35 * f); hint = 'Tornado';
        } else if (able === 'throw') {
          // what is there is grabbed and thrown away from the eye (or the way it was flicked)
          if (!hole.on) { this._throw(mx, mz, R, ay, 34 * (1 + GATHER.pull * THROW.least), THROW.least, dx, dz, f); hint = 'Throw'; }
        } else if (able === 'hole') {
          if (!hole.on) this._open(mx, mz, ay, HOLE.long);
          hint = 'Black hole';
        } else if (able === 'fields') {
          // (a tap: a light field; flicked down: a heavy one)
          const lv = fieldLevel(hasDir, c.dy, 0);
          this._field(mx, mz, R, ay, lv); hint = 'Field: ' + FIELD.levels[lv].name.toLowerCase();
        } else if (able === 'fireball') {
          // a small one, thrown at once
          const bl = this._newBall(player, R);
          if (bl) { bl.power = 0.45; this._inHand(bl, player, dx, dz); this._loose(bl, mx, mz, ay, hasDir, dx, dz, f); }
          hint = 'Fireball';
        } else if (able === 'out') {
          this._out(mx, mz, R * FIREOUT.wide, ay); hint = 'Fire out';
        } else if (i === WIND) {
          if (whole) this._pulse(0.5, mx, mz, R, 1, dx, dz, 55 * f, 0, ay, 1);
          else {
            // a gust: a body of wind that runs across the area the way it is sent (away from the eye if not
            // slid), at 25 to 45 m/s, from behind the middle to beyond it (never more than about three seconds
            // of running), with a fan of force running ahead of it that raises the dust
            const sp = 25 + 20 * f, run = Math.min(1.4 * R, 2.6 * sp), back = run / 2;
            const p = this._pulse(0.4 + run / sp, mx - dx * back, mz - dz * back, Math.max(4, R * 0.6), 1, dx, dz, 55 * f, 0, ay, 1);
            p.vx = dx * sp; p.vz = dz * sp;
            this._pulse(run / RING_SPEED + 0.2, mx - dx * back, mz - dz * back, Math.min(R * 1.8, run + 40), 15, dx, dz, 0.4 * f, 0, ay, 0.55, undefined, undefined, RING_SPEED);
          }
          hint = 'Gust';
        } else if (i === FIRE) {
          this._pulse(0.45, mx, mz, R, 2, hasDir ? dx : 0, hasDir ? dz : 0, 9000 * f * f * Math.min(1, Math.sqrt(12 / Rs)), 0, ay, f); hint = 'Flame';
          this._pulse(R * 1.3 / RING_SPEED + 0.25, mx, mz, R * 1.3, 15, dx, dz, 0.3 * f, 0, ay, fan, undefined, undefined, RING_SPEED);
        } else if (i === WATER) {
          if (beyond(R)) {
            // a short cloudburst over the area: rain from the sky for some seconds (no ring of force: nothing bursts)
            this._pulse(tapOf(Rs, 4), mx, mz, R, 7, 0, 0, 2.5 * f * fallOf(Rs), 0, ay, 1); hint = 'Cloudburst';
          } else {
            this._pulse(0.6, mx, mz, R, 3, hasDir ? dx : 0, hasDir ? dz : 0, 2.5 * f * fallOf(Rs), 0, ay, 1); hint = 'Burst';
            if (!this._sky) { this._next = 0; this._quench(mx, mz, R, f, 0); }
            this._pulse(R * 1.3 / RING_SPEED + 0.25, mx, mz, R * 1.3, 15, dx, dz, 0.25 * f, 0, ay, fan, undefined, undefined, RING_SPEED);
          }
        } else if (i === GRAVITY) {
          const rr = Math.min(R, CRUSH_REACH); this._pulse(1.1, ax, az, rr, 4, 0, 0, 5.5 * f, 1, ay, SLAM_MARK); hint = 'Slam'; this.shake = clamp(1 - hyp(ax - player.x, az - player.z) / (rr + 30), 0, 1) * f;
          this.craters.add(ax, az, slamEnergy(rr, 5.5 * f));      // (its hollow is a crater: game/crater.js; its pulse is marked so)
          // (its ring starts at the slam's rim and runs out from there)
          this._pulse(rr * 1.5 / RING_SPEED + 0.25, ax, az, rr * 2.4, 15, 0, 0, 0.7 * f, rr * 0.8, ay, 0, undefined, undefined, RING_SPEED);
        }
        // (wide, a cold snap of a couple of seconds: water skins over, the land frosts, a flurry of snow)
        else if (i === ICE) { this._pulse(tapOf(Rs, 2.5), mx, mz, R, 5, 0, 0, 3.0 * f * Math.min(1, Math.sqrt(12 / Rs)), f, ay, iceTall(R)); hint = beyond(R) ? 'Cold snap' : 'Ice burst';
          if (!beyond(R) && !this._sky) { this._next = 0; this._quench(mx, mz, R, f, 0); } }
        else if (i === LIGHTNING && able === 'orb') {
          // a ball there at once, drifting off (flicked: that way)
          this.orb.on = false; this._orbAt(mx, mz, ay, 0, false); if (hasDir) { this.orb.vx = dx * ORB.flick; this.orb.vz = dz * ORB.flick; } hint = 'Ball lightning';
        }
        else if (i === LIGHTNING && !whole && R < GIANT.under) {
          // the giant bolt (see GIANT): the ground shakes for hundreds of metres round
          this._strike(ax, az, 1, 6, 1, GIANT_HOW); hint = 'Giant bolt';
          this.shake = Math.max(this.shake, clamp(1 - hyp(ax - player.x, az - player.z) / GIANT.shake, 0, 1));
        }
        else if (i === LIGHTNING && !whole && R >= VOLLEY.from && R <= VOLLEY.to) {
          // a volley (see VOLLEY): the first of it at once
          this._volley = { x: mx, z: mz, R, left: VOLLEY.n, wait: 0, every: VOLLEY.over / VOLLEY.n, power: 0.3 + 0.7 * f };
          this._volleyStep(0, mapSize); hint = 'Volley';
        }
        else if (i === LIGHTNING) { this._strike(ax, az, 0.3 + 0.7 * f, Math.max(8, Math.min(R, 25))); hint = 'Bolt'; }
        else if (i === MIST && R > LIMIT) {
          // over a wide area: a fog that comes within a second and is gone again in ten (flicked: it drifts that way)
          const p = this._bankAt(mx, mz, R, whole, FOG.tapLife), v = hasDir && !whole ? 0.6 * clamp(Rs / 8, 6, 50) : 0;
          p.want = Math.max(p.want, BANK.tap * f); p.rate = BANK.come; p.vx = dx * v; p.vz = dz * v; hint = 'Fog';
        }
        else if (i === MIST) { this._puff(mx, mz, Math.max(4, R * 0.6), 0.9 * f, FOG.tapLife, hasDir ? dx * 3 : 0, hasDir ? dz * 3 : 0); hint = 'Puff of mist'; }
        else if (i === BLOOM && able === 'revive') { this._pulse(REVIVE.tap, mx, mz, R, 9, 0, 0, 1, 4, ay, 1); hint = 'Revive'; }
        // (a burst rolls out: see BLOOM_GROW; it was a 0.7 s puff the size of the area until round 3)
        else if (i === BLOOM) {
          const T = BLOOM_GROW, r0 = whole ? R : R * T.tap[0], p = this._pulse(T.tapS, mx, mz, r0, 9, 0, 0, f, 2, ay, 1);
          p.spread = whole ? 0 : (R * T.tap[1] - r0) / T.tapS; hint = 'Burst of bloom';
        }
        // (time stops for three seconds over a small area, for up to eight over a wide one: a world standing still
        // is there to be walked through)
        else if (i === TIME) { this._pulse(3 + 5 * smoothstep(LIMIT, R_MAX, Rs), mx, mz, R, 16, 0, 0, 0.98, 3, ay, 1, undefined, undefined, 0, true); hint = 'Stop time'; }
        else if (i === SPACE) {
          // a blink: the player is at the aim at once, and a small ring of force runs out from where they arrive.
          // Aimed in the air: there, in the air; on the land, within REACH (only the Bend reaches as far as the eye)
          const up = this.air && this.air.on && !whole ? this.air : null;
          let bx = up ? up.x : ax, bz = up ? up.z : az, by = up ? up.y : ay;
          const bd = hyp(bx - player.x, bz - player.z);
          if (!up && bd > REACH) { bx = player.x + (bx - player.x) / bd * REACH; bz = player.z + (bz - player.z) / bd * REACH; by = this._height(bx, bz); }
          this.blink = { x: bx, z: bz, y: up ? by : undefined };
          this._pulse(6 / RING_SPEED + 0.25, bx, bz, 6, 15, 0, 0, 0.5, 0, by, 0, undefined, undefined, RING_SPEED); hint = 'Blink';
        }
        this.tapped = able ? -1 : i;                       // (an ability's tap is not the power's own tap: the clouds and the sounds answer that one)
      } else if (able === 'fireball') {
        // the ball in the hand is thrown: to the aim, or the way the thumb slid
        const bl = this._ball; if (bl && bl.inHand) this._loose(bl, mx, mz, ay, hasDir, dx, dz, slid);
        this._ball = null;
      } else if (able === 'out') {
        this._out(mx, mz, R * FIREOUT.wide, ay);
      } else if (able === 'orb') {
        // let go, the ball drifts on by itself (slid as it is let go: off that way)
        const o = this.orb; if (o.on) { o.held = false; if (hasDir) { o.vx = dx * ORB.flick; o.vz = dz * ORB.flick; } }
      } else if (able === 'tornado') {
        // a tornado let go where it stands lives on there as it was spun up, and wanders with the wind
        if (!this.sent && this.charge > 0.15) this._tornado(ax, az, Math.min(whole ? TORNADO.most : R, TORNADO.most) * TORNADO.wide, ay, TORNADO.speed[0] + (TORNADO.speed[1] - TORNADO.speed[0]) * this.charge, dx, dz, 0);
      } else if (i === WIND && this.charge > 0.15) {
        // a wind let go blows on for a few seconds, dying away: time to send another against it
        if (this.form === 'Wind') this._pulse(8.0, mx, mz, R, 1, dx, dz, (3 + 42 * this.charge) * 0.9, 0, ay, 0.7, undefined, undefined, 0, false, false, true);
        else this._pulse(6.0, mx, mz, whole ? mapSize * 0.6 : R, 1, 0, 0, (6 + 44 * this.charge) * 0.9, 1, ay, 0.7, undefined, undefined, 0, false, false, true);
      } else if (i === GRAVITY && this.might >= GATHER.burst && this.form.includes('ather') && !this._sky) {
        // a gather that had built up, let go: what it held over its middle falls (the simulation's doing), and a
        // ring of force runs out from the heap to the rim of its area, harder the more it had built
        const mt = this.might;
        this._pulse(R * 1.3 / RING_SPEED + 0.25, mx, mz, R * 1.3, 15, 0, 0, 0.1 + 0.2 * mt, R * 0.25, ay, 0, undefined, undefined, RING_SPEED);
        this.shake = Math.max(this.shake, clamp(1 - hyp(mx - player.x, mz - player.z) / (gatherReach(R, mt) + 30), 0, 1) * (0.3 + 0.5 * mt));
        hint = 'Gather let go';
      } else if (i === MIST && this._bank) {
        // a bank let go lies half a minute more; one that was sent rolls on the way it was going
        const p = this._bank;
        if (p.sent && !p.front) { const v = (0.4 + 0.6 * this.charge) * clamp(Rs / 8, 6, 50); p.vx = dx * v; p.vz = dz * v; }
        p.want = 0;
      } else if (i === WATER && this.form === 'Rain' && this.charge > 0.15) {
        // a rain let go does not stop dead: it eases off over three seconds
        this._pulse(3.0, mx, mz, R, 7, 0, 0, (0.02 + 1.33 * Math.pow(this.charge, 1.5)) * fallOf(Rs), 0, ay, 0.7 * this.charge);
      } else if (i === TIME && (this.form === 'Slow time' || this.form.startsWith('Fast forward'))) {
        // slow or fast time let go comes back to the usual pace over a second
        const slow = this.form === 'Slow time', s = slow ? 0.45 + 0.5 * this.charge : 7 * this.charge;     // (from as fast as at first)
        if (s > 0.02) this._pulse(1.0, mx, mz, R, 16, 0, 0, s, slow ? 0 : 1, ay, 0.25 + 0.75 * this.charge);
      } else if (i === TIME && this.form.startsWith('Rewind')) {
        // a rewind let go eases off over half a second (over a wide area its look would otherwise be gone at a blow)
        this._pulse(0.6, mx, mz, R, 16, 0, 0, 0.2 + 0.8 * this.charge, 2, ay, 0.25 + 0.75 * this.charge);
      }
      this.active = -1; this.charge = 0; this.might = 0; this.over = 0; this.sent = false; this._bank = null; this.sub = 0; this.ability = '';
    }
    // a storm no longer held (the thumb lifted, or slid, or another power is being cast) lives on by itself; one
    // that had only just begun when the thumb slid was the start of a slide, and is gone
    if (this._held && !storming) {
      const st = this._held;
      if (c.down && st.T === 0 && st.heldT < 0.5) {
        this._storms.splice(this._storms.indexOf(st), 1); this._held = null;
        const a = this._aside; if (a) { this._storms.splice(Math.min(a.at, this._storms.length), 0, a.st); this._aside = null; }
      } else if (c.down && st.T > 0 && st.heldT < 0.5 && st.was) {
        // a standing storm taken hold of and slid from at once: it goes on as it was
        const w = st.was; st.left = w.left; st.T = w.T; st.top = w.top; st.s = w.s; st.x = w.x; st.z = w.z; st.r = w.r; st.held = false; this._held = null;
      } else this._letGo(st);
    }
    this._stormsStep(dt, player, mapSize);
    this._overgrowStep();
    // taps, strikes, rings and winds let go ring on and fade, at the pace time runs where each is (a stop of time
    // itself always runs its three seconds). A gust travels (its start, x0 z0, stays where it set out); a whirl let
    // go drifts off with the wind there (at seven tenths of its speed) and wanders a little from side to side
    let landed = null;
    this.go.fill(0);
    for (const p of this.pulses) {
      if (p.t > 0) {
        const a = p.args, env = p.keep ? (p.tail > 0 ? Math.min(1, p.t / p.tail) : 1) : Math.min(1, p.t / (p.T * 0.5));
        const sdt = dt * (a[3] === 16 ? 1 : this.timeAt(a[0], a[1]).scale);
        if (p.vx || p.vz) { a[0] += p.vx * sdt; a[1] += p.vz * sdt; }
        if (a[3] === 1 && a[7] >= 0.5) {
          const w = this.windAt(a[0], a[1], this._w) || this._w, age = p.T - p.t + p.wob;
          let gx = 0.7 * (w[0] || 0), gz = 0.7 * (w[1] || 0);
          // (round W12: a tornado goes with its storm's wind, the mean of the wind up to 3 km, faster than the wind at
          // 10 m and turned to its right (game/tornado.js steerOf); unfed (the thumb up), the ground's drag spins it down)
          if (TORNADO_ON && p.tag === 'tornado') {
            const l = landOf(this.map && this.map.meta), st = steerOf(l.z0, l.d, windAtHeight), wx = w[0] || 0, wz = w[1] || 0;
            gx = st[0] * wx - st[1] * wz; gz = st[1] * wx + st[0] * wz;
            if (!p.fed) a[6] = SPIN(a[6], sdt, layerOf(a[2]), l.z0);
            p.fed = false;
          }
          gx += 1.5 * Math.sin(age * 1.3); gz += 1.5 * Math.cos(age * 1.1);
          a[0] += gx * sdt; a[1] += gz * sdt;
          // (how it goes over the ground, for the simulation: its air goes along with it, wgsl/sim.js oneWhirl)
          if (p.tag === 'tornado') { const g = this.go, k = p.slot * 3; g[k] = gx + (p.vx || 0); g[k + 1] = gz + (p.vz || 0); g[k + 2] = 1; }
        }
        a[7] += p.grow * sdt;
        if (p.spread) a[2] += p.spread * sdt;            // (its area grows as it runs: a burst of bloom rolling out)
        // (heavy gravity presses a whirl that goes by itself flat: under twice the weight it turns half as fast,
        // and so lifts half as much half as high; under five times it is a breeze)
        const press = a[3] === 1 && a[7] >= 0.5 ? 1 / Math.max(1, this.weightAt(a[0], a[1])) : 1;
        // (time stopped shows less and less over its last moments: it is about to run again)
        this._set(p.slot, a[0], a[1], a[2], a[3], a[4], a[5], a[6] * env * press, a[7], a[10], a[11], a[8], a[3] === 16 && p.keep ? a[9] * Math.min(1, p.t / 0.4) : a[9]); p.t -= sdt;
        if (!hint && a[3] === 16 && p.keep) hint = a[2] > 5e4 ? 'Time stopped · whole map' : 'Time stopped';
        if (p.tag === 'throw') { if (!hint) hint = 'Throw'; if (p.t <= 0) landed = p; }
      } else this._clear(p.slot);
    }
    // a throw that has flown its course: what it held comes down there (the simulation's doing, as when a gather is
    // let go), a ring of force runs out from the heap and the ground shakes, by how far it had built
    // (Until build 1016 the ring a let-go gather sends, 0.1 + 0.2 of the might over 1.3 times the area, and nothing
    // else: a gather thrown on the dunes came down 87 m off with no mark one could see (the investigator "gravity and
    // clouds", round 3). Now what it carried lands as a blow: for half a second the ground there weighs 1 + 3 k times
    // as much (k its might, THROW.least at the least: 2.5 to 4 times; a slam: a dint, what stands knocked down, the
    // dust slapped out of the air), and the ring runs out harder and wider, as from something that fell.)
    if (landed) {
      const a = landed.args, mt = clamp(a[9], 0, 1), k = Math.max(mt, THROW.least);
      this._clear(landed.slot);
      this._pulse(0.5, a[0], a[1], a[2] * 0.7, 4, 0, 0, 3 * k, 1, a[8], 0);
      this._pulse(a[2] * 1.6 / RING_SPEED + 0.25, a[0], a[1], a[2] * 1.6, 15, 0, 0, 0.25 + 0.35 * k, a[2] * 0.25, a[8], 0, undefined, undefined, RING_SPEED);
      this.shake = Math.max(this.shake, clamp(1 - hyp(a[0] - player.x, a[1] - player.z) / (gatherReach(a[2], mt) + 30), 0, 1) * (0.45 + 0.55 * k));
    }
    // a whirl with a wind blown through it: the wind tears at it (it weakens) and, once let go, carries it off
    const b = this.b;
    for (let k = 0; k < 8; k++) {
      const o = k * 12;
      if (b[o + 3] !== 1 || b[o + 7] < 0.5 || b[o + 6] <= 0) continue;
      let wx = 0, wz = 0;
      for (let j = 0; j < 8; j++) {
        const q = j * 12;
        if (j === k || b[q + 3] !== 1 || b[q + 7] > 0.5 || b[q + 6] <= 0) continue;
        const d = hyp(b[o] - b[q], b[o + 1] - b[q + 1]) / Math.max(b[q + 2], 0.01), f = 1 - clamp((d - 0.5) / 0.5, 0, 1);
        wx += b[q + 4] * b[q + 6] * f; wz += b[q + 5] * b[q + 6] * f;
      }
      const w = hyp(wx, wz);
      if (w <= 0) continue;
      b[o + 6] *= 1 - clamp(w / (b[o + 6] * 1.1), 0, 0.85);
      const p = this.pulses.find(q => q.slot === k); if (p && p.t > 0) { p.args[0] += wx * dt * 0.6; p.args[1] += wz * dt * 0.6; }
    }
    // the whirl that walks by itself (a tornado, a whirl let go): the simulation is asked what it stands on
    // (if two walk, the tornado)
    { const w = this.watch; w.on = false; w.tag = '';
      for (const p of this.pulses) if (p.t > 0 && p.args[3] === 1 && p.args[7] >= 0.5 && (!w.on || p.tag === 'tornado')) { w.on = true; w.x = p.args[0]; w.z = p.args[1]; w.tag = p.tag; } }
    this._skyFall(dt);
    this._balls(dt);
    this._waterBalls(dt, i, c, ax, ay, az, mapSize, sel);
    if (!hint && this.wb.list.some(q => q.sent)) hint = 'Water ball';
    if (!hint && this.balls.length && !this.balls[0].inHand) hint = this.balls.some(q => q.caught > 0) ? 'Fireball: caught' : 'Fireball';
    if (!hint && this.pulses.some(q => q.t > 0 && q.tag === 'burst' && q.ride)) hint = 'Fire whirl';
    // the black hole runs its course whatever the thumbs do: it opens, draws everything in, and is gone in a flash
    // (at the pace time runs where it is: slowed, it lasts longer)
    if (hole.on) {
      hole.age += dt * this.timeAt(hole.x, hole.z).scale * (hole.held ? HOLE.slow : 1);
      const a = hole.age, L = hole.life;
      hole.pull = clamp(a / 0.8, 0, 1) * clamp((L - a) / 0.35, 0, 1);
      hole.flash = clamp(1 - (L - a) / 0.5, 0, 1);
      hole.eventR = 1 + (HOLE.heart - 1) * clamp(a / HOLE.grow, 0, 1);
      this.shake = Math.max(this.shake, clamp(1 - hyp(hole.x - player.x, hole.z - player.z) / (HOLE.reach * 1.2), 0, 1) * (0.5 + 0.5 * hole.flash) * hole.pull);
      if (a >= L) { hole.on = false; hole.pull = 0; hole.flash = 0; }
      if (!hint) hint = 'Black hole';
    }
    // the portals open and close (none are made now: see BEND); the bends come on and fade; bolts fade fast (slowly
    // where time is slow); the mist drifts and thins away
    this._portals(dt);
    this._bends(dt, player);
    this._volleyStep(dt, mapSize);
    this._orbStep(dt);
    for (const bt of this._bolts) bt.age += dt / bt.life * this.timeAt(bt.x, bt.z).scale;
    this._bolts = this._bolts.filter(bt => bt.age < 1);
    // (the newest first: the first four light the land and the clouds)
    this.bolts.fill(0); this.bolts2.fill(0); this.boltx.fill(0);
    { const L = this._bolts, X = this.boltx;
      for (let k = 0; k < L.length; k++) {
        const bt = L[L.length - 1 - k], to = k < 4 ? this.bolts : this.bolts2, o = (k & 3) * 4, q = k * 12;
        to[o] = bt.x; to[o + 1] = bt.y; to[o + 2] = bt.z; to[o + 3] = Math.max(bt.age, 0.001);
        X[q] = bt.size; X[q + 1] = bt.top; X[q + 2] = bt.n; X[q + 3] = bt.seed;
        for (let j = 0; j < 8; j++) X[q + 4 + j] = bt.s[j];
        X[q + 7] = bt.nu ? 1 : 0;      // (the new look: see BOLT; in the first branch's spare place)
      } }
    this.flash = Math.max(0, this.flash - dt * 4);
    this._mist(dt);
    this._clock(player.x, player.z);
    // the mark on the ground: always there faintly for the chosen power, bright while it is cast
    // (time has no way to point, so it shows no arrow)
    const m = this.reticle, shown = i >= 0 ? i : sel;
    // (the bend's mark: its width; the lane itself the picture shows)
    if (shown === SPACE && this._hold !== 'bend') ringR = clamp(R * BEND.wide, BEND.least, BEND.mostW);
    m.x = ax; m.z = az; m.r = ringR; m.kind = shown + 1;
    const showDir = hasDir && shown !== TIME && !(shown === GRAVITY && Math.abs(c.dy) > Math.abs(c.dx));
    m.dx = dx; m.dz = dz; m.arrow = showDir ? clamp(R * 0.8, 2.5, 30) : 0;
    m.glow = i >= 0 && c.down ? 0.55 + 0.45 * this.charge : 0.2;
    if (shown === SWORD) this.sword.mark(m);
    if (this._tapAt === this._padT) this._tapEnd = this._no;        // (what the tap just made: pulses _tapNo + 1 .. _tapEnd)
    this.hint = hint;
    return hint;
  }
}
