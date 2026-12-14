// People, animals and villages, and how they answer the powers.
//
// Villages stand in the world where the land is dry and gentle (one near the start of each place). Their houses
// are fuel to the simulation, so fire takes them like grass and trees; a crush, a slam, a storm or a strike breaks
// them; rewound time mends them. Herds and packs roam the land round the player and come and go with distance.
//
// WHAT THEY FEEL. Every creature feels the simulation where it stands (read back from the GPU a frame or two late,
// see FOLK_PROBE in wgsl/sim.js): fire sets it alight and water puts it out, a strong wind or a ring of force knocks
// it down and a storm throws it, a lift carries it up and lets it fall, a crush flattens it, ice freezes it in place,
// a current carries it, slow time slows it and stopped time holds it. Knocked out, it lies still for a while with
// stars round its head, and gets up again. The black hole swallows it; a portal takes it through. None of that asks
// who did it.
//
// WHAT THEY PERCEIVE (awareness: _aware, _clear, _thin). A creature sees ahead of it and hears close by all round:
// - sight: as far as its kind sees (KINDS: see; people 70-100 m, a flyer against the sky 1.6 times that), within the
//   arc ahead of it (people 80 degrees each side; grazers nearly all round; hunters 100 degrees), and only with a
//   clear line: the land between (a hill), a standing house, or some thirty metres of wood hide what is behind them;
// - hearing: within KINDS.hear (people 12 m, animals 12-28 m), all round, through anything;
// - dulled: mist on the line of sight takes up to nine tenths of the sight, a called storm's rain half, the dark
//   (should the sun ever set) seven tenths, being on fire seven tenths; hiding in a house it looks out of it, all
//   round, some thirty metres; lying knocked down, or an animal lying at rest, it sees nothing; these hear half as
//   far; knocked out, frozen hard, or held in stopped time, it perceives nothing at all.
// Each frame every creature within 220 m of the player has `eye` (0 not perceived, 1 heard, 2 seen) and `sawT` (how
// long since it last perceived them); a village has `seesT` (how long since any of its people did). Everything a
// creature does about the player goes by these: the shy move off, a herd stares, hunters come at one who walks up
// to them, people turn to a stranger, a fighter that has lost the player for some seconds gives up.
//
// WHAT THEY TAKE THE PLAYER FOR (proof: _watch, _learn, _word). At first the player is a stranger, and what the
// powers do is weather and wonders: nobody's doing. A person comes to KNOW the player has powers when it sees them do
// what no ordinary person can:
// - fly (in flight, off the ground, in sight for a moment);
// - vanish or appear out of the air (a blink, a step through a portal);
// - let a power loose from where they stand: a thrown form (a tap: flame, burst of water, ice burst, slam; or a form
//   sent one way: driven fire, surge, ice wall, crush, pull) that starts within a few paces of them (PROOF), seen
//   from near;
// - a plain act told through the door below (a stroke of the Sword).
// Never proof, whatever their form, because nature does them too or they show no author: mist, lightning and
// storms, rain, wind, heat that grows, a freeze, growth, bent time, a portal standing open, a gather, a lift, the
// black hole. Those who saw tell the people of their village near them (some seconds each); once a third of a
// village knows, all of it does, the game says so once (`news`), and it keeps knowing for as long as the game runs
// (`state`, with what befell it; Reset forgets). People who know do not wave at the player: they watch. Animals do
// not reason and never know.
//
// WHOM THEY BLAME (_blames, _react, _hurt, _house). What a power does near them frightens them whoever did it: people
// run from the fire, take shelter from the storm and hide in their houses, herds bolt, the strange is stared at
// (a "?"). They turn on the player (the village's anger: its armed and its brave come at them) only when
//   they know (or their village does) AND perceive the player now (or did a moment ago) AND harm is done to them:
//   one of theirs is hurt, a house of theirs is broken or set alight, or a harmful power is on top of them;
// or at once, knowing or not, when the player plainly does it before their eyes (the door's `fromPlayer`).
// Before that nothing is held against the player. An animal answers what hurts it and the threat it perceives: one
// the player plainly struck turns on them (wolves, bears; a bison or a goat charges once), as does one hurt with the
// player right beside it; otherwise it runs from where it hurt. Hunters still come at whoever walks up to them.
// Its anger passes; it does not remember.
//
// THE ONE DOOR (happened): everything the powers do reaches the folk's minds through it: the brushes, strikes,
// mist, portals and the black hole every frame (_sense), and whatever another power's own code tells it (the Sword).
//
// Coordinates are the window's (like the player's); villages are kept in world metres so they stay put as the
// window moves. What befell a village (houses broken or burnt, people swallowed, what it knows) is remembered for as
// long as the game runs.
import { floatStep, restDepth, FLOAT, FLOATS, surfaceDrift } from './float.js';
import { clamp, smoothstep } from '../core/math.js';
import { FOLK_POINTS, FOLK_OUT } from '../gpu/wgsl/sim.js';
import { folkPhaseRate, folkBody } from '../gpu/folk.js';
import { planWorld, settleHome, planRoads, layout, coarseReader, checkLayout, houseFits, F_GARDEN, F_WHEAT, F_GREEN, F_PLOUGH, F_OASIS } from './villages.js';
import { planErrand, ALT, REACH } from './errands.js';
import { FIRE, WATER, GRAVITY, ICE, BANK, ORB, REVIVE, RUSH, gatherReach } from './powers.js';
import { MAX_FAR, FAR_FLOATS, MAX_GROUND, GROUND_FLOATS, MAX_FENCES, FENCE_FLOATS, MAX_SMOKE, SMOKE_FLOATS } from '../gpu/folk.js';
import { FolkCut } from './folkcut.js';
const BM = [0, 0];                    // (a move through the Space power's bends: one array, rewritten)
import { CLIMB, makeFor, towardTree, climbStep, climbPose } from './monkeys.js';
import { CITIES, planCity, CityLife } from './city.js';
const FS = { y: 0, vy: 0 };
// (lengths of 2 and 3 parts: Math.hypot builds an arguments list on every call, garbage on the per-frame paths)
const hyp = (a, b) => Math.sqrt(a * a + b * b), hyp3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
const G = 9.8;
// A WHIRL and one it has thrown (from build 1058): how the air of a whirl's funnel carries it, as the particles feel it
// (funnel in gpu/wgsl/sim.js, the same numbers): round the funnel's wall, which is narrow at the foot and widens with
// height, drawn in to that wall from outside and out to it from inside, and up, less near the funnel's top. Until
// then one thrown by a whirl felt only the whirl's air at the foot, as a wind it took on at an eighth a second, so it
// flew straight out of the side of the funnel and fell: a whirl threw things, it did not whirl them. side, up: how
// fast (a second) a grown villager (knocked over by a 20 m/s wind: man) takes on the funnel's air; a child or a rabbit
// more readily, a bison less. (side 3.4 since round 3: 3 until then, when the flat drag of an eighth a second toward
// the air at the foot, which the funnel's own air feels too, held it in as well; the air's drag is now its own, KINDS.vt)
// wh: the whirls as main.js keeps them (world.whirls: x, z, radius, speed of the air, four of them); o: four numbers
// out, the air's x, z and up (m/s) and how far inside a funnel it is (0 outside).
export const WHIRL_HOLD = { side: 3.4, up: 1.2, bear: 0.85, foot: 0.8, man: 20 };
export function funnelAir(wh, x, z, hag, o) {
  o[0] = 0; o[1] = 0; o[2] = 0; o[3] = 0;
  if (!wh) return o;
  for (let i = 0; i < 4; i++) {
    const s = wh[i * 4 + 3]; if (!(s > 0)) continue;
    const rx = x - wh[i * 4], rz = z - wh[i * 4 + 1], d = hyp(rx, rz), R = wh[i * 4 + 2];
    const f = 1 - smoothstep(0.5, 1, d / Math.max(R * 1.15, 0.01)); if (f <= 0) continue;
    const t = clamp(hag / clamp(R * 2.6, 16, 260), 0, 1.2), ring = R * 0.33 * (0.5 + 2.1 * t);
    const nx = rx / Math.max(d, 0.2), nz = rz / Math.max(d, 0.2);
    const round = s * Math.min(d / Math.max(ring, 0.3), ring / Math.max(d, 0.3)), inout = clamp((ring - d) * 3, -s * 0.7, s * 0.7);
    const rise = s * 0.42 * (1 - 0.75 * smoothstep(0.7, 1.15, t));
    o[0] += (-nz * round + nx * inout) * f; o[1] += (nx * round + nz * inout) * f; o[2] += rise * f; o[3] += f;
  }
  return o;
}
const FW = [0, 0, 0, 0];             // (funnelAir's numbers for the one being moved: one array, rewritten)
// How a thrown body meets the ground (from build 1062; until then it stopped dead where it fell, keeping a third of its
// speed for a moment). The hit's friction takes off its way along the ground at most `grab` times the hit's own speed
// (bounce included: Coulomb, the impulse law; `grab`, less than the skid's mu, as a tumbling body turns part of it into
// its roll); hard enough, it bounces up again, `bounce` of the speed it hit with, and tumbles on; once down it skids to
// a stop, losing mu g a second, so a villager the wind flings at 20 m/s goes over and over for some metres. One that
// comes down on its feet catches itself, unless it still goes faster than `feet`: then it goes over and skids too.
// (tools/tests/land-skid.test.mjs)
// Round 3: the hit and the skid are along the ground as it lies (its normal from four taps round the body, _slope),
// not along the level: one that comes down on a hillside turns its fall into a slide down it, and on a slope one
// lying slides as a block does, drawn down it by g sin(theta) and held by mu g cos(theta). mu is the ground's: `mu`
// on earth, `sand`, `snow` and `ice` on those (until round 3 earth 0.7, ice a fifth of it, and snow two and a half
// times it), more in water; the landing's grab goes with it (a body hitting ice keeps its way).
export const LAND = { grab: 0.55, mu: 0.6, bounce: 0.22, hop: 1.8, feet: 6.5, ice: 0.05, snow: 0.15, plough: 0.6, sand: 0.45, water: 2 };
// the ground's friction under a body: ice (the simulation's, over 4 cm), snow (its depth, m), sand (as the map has
// it, m) and the water it lies in (m). A body skids over a skin of snow as on a sledge run, but deeper than about
// 30 cm it ploughs into it and is held more the deeper it is (`plough` more by a metre)
export function groundMu(ice, snow, sand, depth) {
  let mu = ice > 0.04 ? LAND.ice : LAND.mu + (LAND.sand - LAND.mu) * smoothstep(0.02, 0.25, sand);
  if (ice <= 0.04 && snow > 0.02) mu += (LAND.snow - mu) * smoothstep(0.02, 0.15, snow) + LAND.plough * smoothstep(0.3, 1.0, snow);
  return mu + (depth > 0.15 ? Math.min(depth, 1) * LAND.water : 0);
}
// A body sliding on the ground over dt s, its friction mu, on a slope rising (gx, gz) a metre along x and z: its
// speed left. Its way (vx, vz) is along the level; along the slope it goes 1/cos(theta) as fast, so both gravity's
// draw down it, g sin(theta), and the friction, mu g cos(theta), act along the level times cos(theta).
export function slide(c, dt, mu, gx = 0, gz = 0) {
  const c2 = 1 / (1 + gx * gx + gz * gz);
  if (c2 < 1) { c.vx -= G * gx * c2 * dt; c.vz -= G * gz * c2 * dt; }
  const sp = hyp(c.vx, c.vz); if (sp < 1e-6) return 0;
  const k = Math.max(0, sp - mu * G * c2 * dt) / sp; c.vx *= k; c.vz *= k; return sp * k;
}
// The skid of one that lies on the ground after a hard landing over dt s: its speed left
export function skid(c, dt, ice, snow, depth, sand = 0, gx = 0, gz = 0) { return slide(c, dt, groundMu(ice, snow, sand, depth), gx, gz); }
const SL = [0, 0];                    // (the ground's rise under a body, x and z: one array, rewritten)
// The air on a body in flight (round 3): drag a = ka |v - w| (v - w) on its way through the wind w, ka = G / vt^2 for
// its kind (KINDS.vt: how fast it falls at most through still air) over its size (scale: a smaller one has more
// area for its weight), so a man falls at most some 50 m/s, a rabbit or a dead bird much slower, a bison faster; a
// strong wind sweeps a rabbit along and hardly moves a bison. Until round 3 every kind took on the wind alike, at an
// eighth a second (a third for the smallest).
// A ring of force (the simulation's shock, sx, sz: which way it runs and how hard, 0..1) pushes a body along the way it
// runs, `push` m/s2 at full strength for a man, times its area for its weight against a man's (at most `most` times):
// a passing ring at full strength gives a man some 5 m/s along the ground, a rabbit 12, a bison 2. One it throws
// leaves the ground at 2 m/s and `up` m/s at full strength on top (that times its area too). Until round 3 a ring
// threw everything up at 2 + 4 times its strength, and pushed it along at 20 m/s2 whatever it weighed.
const KA_MAN = G / (50 * 50);
export const SHOCK = { push: 66, up: 1.5, most: 2.5 };
// A walker or a sliding body whose ground falls away under it faster than it was following the ground (a cliff, a
// dune's lee, a cut bank) leaves it, going on as it went. The gap is the ground's fall below the line it was on (its
// rise or fall last step, gvy) over a step of dt s and s m, and it leaves only where that is more than both
//   G dt^2 / 2 + bend s: what its weight follows in the step anyway, and the ground turning down by `bend` (m a metre)
//     under it: past a crest steeper than that, a cliff's lip;
//   dt sqrt(2 G drop): the ground taking more than that off its rise or fall at once, as much as it gains falling
//     `drop` m: so its flight off the lip would carry it more than `drop` m over the ground.
// So it does not hang on the step's length (nor the frame rate, nor the Time power): at a kink of the ground the gap
// under a step is the kink times the step's length; on smooth rough ground it goes as the length squared, which `bend`
// outgrows. (Until the review of round 3 it was the gap alone, over 0.6 m: under time x12 or at 20 fps deer, wolves
// and horses running on ordinary ground left it, and coming down were knocked over.) One on its own feet takes its own
// height for `drop`, and comes down on its feet and runs on, unless it falls hard (_fly). `rearm` s after it last came
// down (or left the ground) it needs twice that gap, so it does not hop on rough ground at speed.
export const LEDGE = { drop: 0.6, bend: 1.2, rearm: 0.25, tap: 1.5 };
// Quick time (the Time power, up to RUSH.sim times): a body's step longer than `dt` s is cut into as many as `most`
// steps, the houses kept out after each.
export const SUB = { dt: 1 / 20, most: 4 };
// Bodies against each other (round 3): those within `near` m of the player (at most `most`, the city's crowd last) in a
// grid of `cell` m. Two that overlap (their rounds, their heights) are put apart, the lighter more (heft as weight);
// where one of them is in the air or sliding and they close faster than `slow` m/s, they trade an impulse with
// restitution `e`, and one whose speed changes by more than TOUCH.knock is knocked down (off its feet: thrown, as
// the player's own shove does). A thrown villager bowls over those it hits; two standing only step apart.
export const CROWD = { cell: 4, near: 80, most: 96, n: 42, slow: 1, e: 0.2 };
// A shot meets a body within its round and `pad` m, or a tree's trunk (the map's trees: TREES), on its way this step.
// A trunk: as the Sword's aim takes it (sword.aimAt), radius 0.12 times its size (0.15 m at least), 6 times its size
// high; sorted into a grid of `cell` m, `n` cells across round the player, made again when the player has gone
// `move` m from its middle (only while something is in flight).
export const SHOT_HIT = { pad: 0.12 };
export const TREES = { cell: 8, n: 20, most: 8192, move: 30,
  kinds: new Set(['pine', 'palm', 'thorn', 'douglas', 'larch', 'birch', 'oak', 'ponderosa', 'leanpalm', 'junglepalm', 'broadleaf', 'kapok']) };
// A bird killed in the air falls as a body does and lies where it fell `lie` s, then is gone (until round 3 it
// vanished in the air).
export const DEAD = { lie: 20 };
const STILL = [0, 0];                 // (the way a frozen body wants to go)

// what the drawing takes (see gpu/folk.js)
export const MAX_CREATURES = 256, CREATURE_FLOATS = 24, MAX_HOUSES = 160, HOUSE_FLOATS = 16, MAX_SHOTS = 64, SHOT_FLOATS = 8;      // (houses: 160 since the city, whose quarters hold 123 pieces between them)
// A body pushed out of a wall by (ox, oz) loses the way it had into it (a thrown one slides along the wall instead of
// pressing on into it every frame); the way along it and away from it is kept.
function wallHit(c, ox, oz) {
  const l = Math.sqrt(ox * ox + oz * oz); if (l < 1e-6) return;
  const nx = ox / l, nz = oz / l, into = c.vx * nx + c.vz * nz;
  if (into < 0) { c.vx -= nx * into; c.vz -= nz * into; }
}
const SLOT_HOUSE = MAX_CREATURES, SLOT_SHOT = MAX_CREATURES + MAX_HOUSES;      // probe slots: creatures, houses, shots
if (SLOT_SHOT + MAX_SHOTS > FOLK_POINTS) throw new Error('folk probe slots: ' + (SLOT_SHOT + MAX_SHOTS) + ' > FOLK_POINTS ' + FOLK_POINTS);

export const VILLAGER = 0, CHILD = 1, SPEAR = 2, ARCHER = 3;
export const DEER = 10, WOLF = 11, GOAT = 12, CAMEL = 13, BISON = 14, HORSE = 15, RABBIT = 16, BEAR = 17, BIRD = 18, SHEEP = 19, MONKEY = 20;
// h: height (m); walk, run: m/s; knock: the wind (m/s) that knocks it down (half as much again throws it); hp: how
// much it takes; react: what it does when hurt (flee, fight: comes at the player, charge: a short charge then flees);
// shy: how near the player may come before it moves off (m; 0: it does not mind); reach: of a bite or a thrust (m);
// see: how far it makes out a person (m); arc: the cosine of half the angle ahead of it that it sees in; hear: how
// far it hears, all round (m); vt: how fast it falls at most through still air at its full size (m/s; its area
// against its weight: the drag in the air, and how far a ring of force throws it)
const KINDS = {
  [VILLAGER]: { person: true, h: 1.7, walk: 1.3, run: 5.0, knock: 20, hp: 1, react: 'flee', shy: 0, see: 80, arc: 0.17, hear: 12, vt: 50 },
  [CHILD]: { person: true, h: 1.15, walk: 1.2, run: 4.2, knock: 14, hp: 0.7, react: 'flee', shy: 0, see: 70, arc: 0.17, hear: 12, vt: 50 },
  [SPEAR]: { person: true, h: 1.75, walk: 1.4, run: 5.6, knock: 23, hp: 1.5, react: 'fight', shy: 0, reach: 2.5, armed: true, see: 90, arc: 0.17, hear: 12, vt: 52 },
  [ARCHER]: { person: true, h: 1.72, walk: 1.4, run: 5.4, knock: 21, hp: 1.1, react: 'fight', shy: 0, range: [16, 40], armed: true, see: 100, arc: 0.17, hear: 12, vt: 50 },
  [DEER]: { h: 1.5, walk: 1.3, run: 11, knock: 22, hp: 1, react: 'flee', shy: 40, see: 80, arc: -0.87, hear: 24, vt: 55 },
  [WOLF]: { h: 0.85, walk: 1.6, run: 9.5, knock: 16, hp: 1, react: 'fight', shy: 0, reach: 1.9, bite: 5, hunter: 9, see: 80, arc: -0.17, hear: 28, vt: 45 },
  [GOAT]: { h: 0.9, walk: 1.0, run: 7, knock: 14, hp: 0.8, react: 'charge', shy: 18, reach: 1.5, bite: 5, see: 60, arc: -0.87, hear: 16, vt: 42 },
  [CAMEL]: { h: 2.2, walk: 1.2, run: 7, knock: 34, hp: 1.6, react: 'flee', shy: 14, see: 70, arc: -0.87, hear: 16, vt: 65 },
  [BISON]: { h: 1.8, walk: 1.1, run: 9, knock: 40, hp: 2.2, react: 'charge', shy: 12, reach: 2.2, bite: 10, see: 60, arc: -0.87, hear: 16, vt: 75 },
  [HORSE]: { h: 1.7, walk: 1.5, run: 13, knock: 30, hp: 1.5, react: 'flee', shy: 25, see: 80, arc: -0.87, hear: 22, vt: 65 },
  [RABBIT]: { h: 0.35, walk: 1.0, run: 9, knock: 9, hp: 0.35, react: 'flee', shy: 16, see: 50, arc: -0.94, hear: 18, vt: 22 },
  [BEAR]: { h: 1.3, walk: 1.2, run: 8.5, knock: 38, hp: 2.6, react: 'fight', shy: 0, reach: 2.3, bite: 9, hunter: 7, see: 60, arc: -0.17, hear: 26, vt: 62 },
  [BIRD]: { h: 0.4, walk: 0.6, run: 14, knock: 7, hp: 0.3, react: 'flee', shy: 25, bird: true, see: 110, arc: -1.01, hear: 12, vt: 14 },
  [SHEEP]: { h: 0.9, walk: 0.8, run: 5, knock: 14, hp: 0.7, react: 'flee', shy: 9, see: 50, arc: -0.87, hear: 12, vt: 42 },
  // (a monkey: up a tree when it can, see monkeys.js)
  [MONKEY]: { h: 0.55, walk: 1.1, run: 6.5, knock: 10, hp: 0.45, react: 'flee', shy: 14, see: 70, arc: -0.5, hear: 20, climber: true, vt: 32 },
};
// how heavy a body is against a grown villager (the wind that knocks it down, against a man's): its weight in a
// knock, a shove or a blow; its round on the ground (m) and its height (lying, half a metre)
const heftOf = c => clamp(c.K.knock / 20, 0.5, 2.5);
const radOf = c => (c.K.person ? 0.3 : clamp(0.42 * c.K.h, 0.25, 1.1)) * c.scale;
const tallOf = c => c.tilt > 0.5 ? 0.5 * c.scale : c.K.h * c.scale;
// Awareness, proof and blame, in figures (the header says what they are for).
// SENSE: creatures further from the player than `near` m are not asked; a flyer shows `flyer` times as far as a
//   walker; thick mist takes `mist` of the sight, a called storm's rain `rain`, being on fire leaves `burning` of it;
//   hiding in a house a person looks out of it all round as far as `peek` m; down or at rest (or hiding) a creature
//   hears `muffled` as far; a line of sight lower than `crowns` m over the land
//   under dense crowns (cover over `canopy`) is in the wood, and `wood` such samples of it hide what is beyond
// PROOF: a flyer more than `off` m off the ground, seen for `notice` s; a thrown power seen from within `far` m
//   that starts within `near` m of the player (or whose rim is within `rim` m of them and whose start within `most`
//   m), no wider than `widest` m: a tap at once, a form sent one way once it has been seen held past `charge` for
//   `held` s
// WORD: every `every` s those who know tell those of their village within `reach` m; `takes` s of it and they know;
//   a village that came to know while the player was away is told of within `said` m
// BLAME: the player counts as perceived for `memory` s after; a harmful power within `on` m of a creature's own
//   spot is on top of it (only for an aimed one, no wider than WEATHER.wide); an animal the player plainly struck holds them its foe for `foe` s; one hurt with the
//   player within `close` m turns on them; a fighter that has not perceived the player for `lost` s gives up
// WEATHER: a harmless happening wider than `wide` m is weather (nobody stares at it); from a harmful one wider than
//   `whole` m people take shelter and animals do not bolt (there is nowhere it is not). Frozen in place and a glazed
//   house go by the simulation's ice growing at that spot, at any size; a storm's gusts and the Water's rain are
//   weather whatever their size
const SENSE = { near: 220, flyer: 1.6, mist: 0.9, rain: 0.5, burning: 0.3, muffled: 0.5, peek: 30, crowns: 9, canopy: 0.6, wood: 3 };
const PROOF = { off: 1.5, notice: 1, held: 0.5, far: 35, near: 12, rim: 4, most: 18, widest: 60, charge: 0.15 };
const WORD = { every: 0.5, reach: 25, takes: 1.5, said: 150, apart: 3.5 };
// The player's body against the folk (_touch): its reach round the player (m) and its height; closing slower than
// `nudge` m/s only shoulders aside; how far up the push throws (m/s a m/s); past `knock` m/s (less the heft) knocked
// down, past `hurt` hurt a little.
// Who goes with the player through a bend of space (_carry): within `near` m of them and `tall` m of their height.
export const CARRY = { near: 9, tall: 6 };
export const TOUCH = { body: 0.42, tall: 1.8, nudge: 1.0, up: 0.32, knock: 3.2, hurt: 7 };
const BLAME = { memory: 3, on: 6, foe: 20, close: 6, lost: 8 };
const WEATHER = { wide: 60, whole: 400 };
// what the game says when a village comes to know, by what its people first saw
const SAW = { fly: 'They saw you fly.', blink: 'They saw you vanish into thin air.', portal: 'They saw you step through a doorway in the air.',
  cast: 'They saw it come from your hands.', sword: 'They saw your blade cut.', act: 'They saw what you did.' };
const newEvent = () => ({ x: 0, z: 0, r: 0, kind: 0, s: 0, harm: 0, fromPlayer: false, strike: false, bolt: false, wet: false, weather: false, rain: false, inside: false, hurt: null, x0: 0, z0: 0, dx: 0, dz: 0, why: 'act' });
// A bolt into water (round 2): the current spreads through it, so whoever is in the water is struck from much further
// off than on land: swimming, within `swim` m; wading, within `wade` m (in water `wadeD` m deep or more); by
// (1 - d / reach)^2: at the full within a few metres, stunned out to about two thirds of the reach. On land it is
// 4.5 m as it was (0.75 of the strike's 6 m event). Real lightning in a lake is dangerous out to tens of metres.
export const WET_BOLT = { swim: 25, wade: 12, wadeD: 0.1, hurt: 0.6, stun: 0.12 };
// the animals' ways: accel (how quickly it gets up to speed, 1/s), rest (how often it lies down to rest, standing
// about), startle (what it does when frightened: rear up, spring away, or toss its head and go), alert (how far off,
// in times its shyness, it stops to stare at someone coming)
const BEAST = {
  [DEER]: { accel: 6, rest: 0.12, startle: 'spring', alert: 2.5 }, [WOLF]: { accel: 6, rest: 0.3, alert: 0 },
  [GOAT]: { accel: 5, rest: 0.18, alert: 2 }, [CAMEL]: { accel: 2.5, rest: 0.35, alert: 2 }, [BISON]: { accel: 3, rest: 0.3, alert: 2.5 },
  [HORSE]: { accel: 4, rest: 0.08, startle: 'rear', alert: 2.2 }, [RABBIT]: { accel: 10, rest: 0, alert: 1.6 },
  [BEAR]: { accel: 4, rest: 0.25, startle: 'rear', alert: 0 }, [BIRD]: { accel: 4, rest: 0, alert: 0 }, [SHEEP]: { accel: 4, rest: 0.35, alert: 2 },
  [MONKEY]: { accel: 7, rest: 0.25, startle: 'rear', alert: 1.4 },
};
// house styles: 0 adobe, 1 log cabin, 2 timber house, 3 barn, 4 well, 5 tent or yurt. [w, d, h] and fuel
const HOUSE = { 0: { w: [5, 7], d: [4, 6], h: [2.6, 3.2], fuel: 0.35 }, 1: { w: [5, 7], d: [4.5, 6], h: [2.5, 2.9], fuel: 1 },
  2: { w: [5.5, 7.5], d: [4.5, 6], h: [2.8, 3.3], fuel: 1 }, 3: { w: [9, 11], d: [6.5, 8], h: [4.2, 5], fuel: 1 },
  4: { w: [2.2, 2.4], d: [2.2, 2.4], h: [1, 1.1], fuel: 0 }, 5: { w: [4, 5], d: [4, 5], h: [2.4, 2.9], fuel: 0.8 },
  6: { w: [4.4, 5.6], d: [4.4, 5.6], h: [1.6, 2.0], fuel: 1 } };
// what each place has: villages (share of world cells that hold one), houses (styles, chosen in turn), livestock,
// and the herds that roam it: [kind, fewest, most, weight]
const PLACES = {
  desert: { villages: 0.32, houses: [4, 0, 0, 5, 0, 0, 5, 0], stock: [GOAT, GOAT, CAMEL], snow: 0,
    herds: [[CAMEL, 3, 6, 3], [GOAT, 4, 8, 3], [RABBIT, 2, 4, 2], [WOLF, 3, 5, 2], [BIRD, 3, 6, 2]] },
  snow: { villages: 0.26, houses: [1, 1, 5, 1, 1, 5, 1], stock: [SHEEP], snow: 1,
    herds: [[DEER, 4, 8, 3], [GOAT, 3, 6, 2], [WOLF, 3, 6, 2], [BEAR, 1, 1, 1], [RABBIT, 2, 4, 2], [BIRD, 3, 6, 2]] },
  // (the jungle's natives: thatched huts; goats; deer, wild pigs (the goat's kin), birds (parrots), rabbits, a big cat
  // (the wolf's place) now and then; the monkeys are the trees': see game/monkeys.js)
  jungle: { villages: 0.36, houses: [6, 6, 6, 6, 6, 6], stock: [GOAT, GOAT], snow: 0,
    herds: [[MONKEY, 4, 8, 5], [DEER, 2, 5, 2], [GOAT, 3, 6, 2], [BIRD, 6, 12, 4], [RABBIT, 2, 4, 2], [WOLF, 1, 2, 1]] },
  prairie: { villages: 0.4, houses: [4, 2, 3, 2, 2, 2, 2], stock: [SHEEP, SHEEP, HORSE], snow: 0,
    herds: [[BISON, 6, 12, 3], [HORSE, 4, 8, 2], [DEER, 3, 6, 2], [RABBIT, 3, 6, 2], [WOLF, 2, 4, 2], [BIRD, 4, 8, 2]] },
};
const NEAR = 1100, FAR = 1500; // a village is lived in within this of the player, and put away beyond that
const HERD_NEAR = [260, 620], HERD_FAR = 950, HERDS_MOST = 5;
const DRAW_FAR = 650;          // creatures further from the eye than this are not drawn
const ANIMAL_FAR = 1300;       // (animals further than this: a herd still shows from the air)
// what people do when nothing is the matter (see CHORE in gpu/folkpose.js): standing about by place and kind, and
// what they carry when they walk somewhere
const HOE = 1, CHOP = 2, GATHER = 3, JAR = 4, BUCKET = 5, LOGS = 6, FOLD = 7, HIPS = 8, BACK = 9, WAVE = 10, HOP = 11;
const CHORES = {
  prairie: { work: [HOE, HOE, GATHER, FOLD, HIPS, BACK, 0, 0], carry: BUCKET },
  desert: { work: [GATHER, GATHER, FOLD, BACK, HIPS, 0, 0], carry: JAR },
  snow: { work: [CHOP, CHOP, GATHER, FOLD, BACK, 0, 0], carry: LOGS },
  jungle: { work: [GATHER, GATHER, CHOP, HOE, FOLD, HIPS, 0], carry: JAR },
};
// a villager's day (game/errands.js): the poses it uses, the field kinds that are hoed, what water is fetched in
const DAY_POSES = { HOE, CHOP, GATHER, FOLD, HIPS, BACK, WAVE, HOP };
const HOED = new Set([F_WHEAT, F_GREEN, F_PLOUGH, F_GARDEN, F_OASIS]);
const FETCH = { prairie: BUCKET, desert: JAR, snow: BUCKET, jungle: JAR };

const hash = (a, b, c) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const rngOf = seed => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const rnd = Math.random, pick = (a, r = rnd) => a[Math.floor(r() * a.length) % a.length];
const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };
const yawTo = (dx, dz) => Math.atan2(dx, -dz);       // facing (dx, dz); forward is (sin yaw, -cos yaw)
// How far to move a point at (x, z) to get it out of a long house's own rectangle (grown by m), the shorter way out,
// in BOX; false when it is not inside. (A row of shops is some 20 m long and 8 deep: the round that keeps people out
// of a village house would close half the street in front of it. Only the city's long pieces are `long`.)
const BOX = [0, 0];
function boxOut(h, x, z, m) {
  const cy = Math.cos(h.yaw), sy = Math.sin(h.yaw), dx = x - h.x, dz = z - h.z, lx = dx * cy + dz * sy, lz = -dx * sy + dz * cy;
  const px = h.w / 2 + m - Math.abs(lx), pz = h.d / 2 + m - Math.abs(lz);
  if (px <= 0 || pz <= 0) return false;
  if (px < pz) { const s = lx < 0 ? -px : px; BOX[0] = cy * s; BOX[1] = sy * s; } else { const s = lz < 0 ? -pz : pz; BOX[0] = -sy * s; BOX[1] = cy * s; }
  return true;
}

export class Folk {
  // far: for a game that opens elsewhere in the world than its home (?at=city, see cityStart in city.js): the start in
  // world m and the home village as it was planned on the home map (homeVillage), which this window does not hold
  constructor(map, far = null) {
    this.far = far && far.start ? far : null; this.city = null;
    this.map = map; this.place = PLACES[map.meta.id] || null;
    this.creatures = []; this.houses = []; this.shots = []; this.herds = [];
    this.villages = []; this.state = new Map();          // villages (world m) and what has befallen each (by id)
    this.hits = [];                                      // blows that reached the player this frame: { x, z, push, up, hurt, what }
    this.freeSlots = []; for (let i = MAX_CREATURES - 1; i >= 0; i--) this.freeSlots.push(i);
    this.houseSlots = []; for (let i = MAX_HOUSES - 1; i >= 0; i--) this.houseSlots.push(SLOT_HOUSE + i);
    this.shotSlots = []; for (let i = MAX_SHOTS - 1; i >= 0; i--) this.shotSlots.push(SLOT_SHOT + i);
    this.herdClock = 0; this.fuelDue = []; this._resetGen = -1; this._seq = 0;
    this.seen = { village: false, fight: false };
    this.news = [];                                      // things worth a word on screen, for the game to show
    this._told = []; this._sayT = 0;                     // (lines waiting their turn: one at a time, a few seconds apart)
    // awareness, proof and blame: the player as the folk last had them, the air between (light, mist, rain), this
    // frame's happenings (a fixed pool), the door's own happening and its answer, the clock of the villages' talk
    this._pl = { x: 0, y: 0, z: 0, alt: 0, flying: false };
    this._air = { light: 1, fogs: null, rise: null, nRain: 0, rains: new Float32Array(20) };      // (rains: x, z, r, how thick; up to 5)
    this._evs = []; for (let i = 0; i < 32; i++) this._evs.push(newEvent()); this._nEv = 0; this._evId = 0;
    this._door = newEvent(); this._res = { seen: 0, learned: 0, blamed: 0 }; this._res2 = { seen: 0, learned: 0, blamed: 0 };
    this._wordT = 0; this._hole = null;
    this._cut = new FolkCut(this); this._sw = null;      // the Sword's cuts through them (folkcut.js), and the Sword
    // what the simulation says is at a creature's spot, for its moves (one object, rewritten for each); the bodies near
    // the player in their grid (CROWD); the trees' trunks round the player (TREES, made when first needed)
    this._fa = { ground: 0, surface: 0, wx: 0, wz: 0, g: 1, px: 0, py: 0, pz: 0, sx: 0, sz: 0, depth: 0, ice: 0, snow: 0, fx: 0, fz: 0, mu: LAND.mu };
    const nc = CROWD.n * CROWD.n;
    this._hb = { head: new Int16Array(nc).fill(-1), next: new Int16Array(CROWD.most), cellOf: new Int16Array(CROWD.most), L: new Array(CROWD.most).fill(null),
      rad: new Float32Array(CROWD.most), tall: new Float32Array(CROWD.most), m: 0, x0: 0, z0: 0 };
    this._tg = null; this._hitC = null; this._hitTx = 0; this._hitTz = 0;
    this.enabled = !!this.place;
    if (this.enabled) this._plan();
  }
  get origin() { const W = this.map.world; return W ? [W.x0, W.z0] : [0, 0]; }

  // ---- where the villages stand (world m): the best spot of each square of the world that people would live on (by
  // water, at a forest's edge, low and sheltered; see villages.js), and one near the start, on the map itself, in the
  // way the player first looks. Each has its size and plan; its layout follows from them when it is first needed.
  _plan() {
    const map = this.map, W = map.world, seed = (map.meta.seed || 7) | 0, id = map.meta.id;
    // the village near the start first (always a full village: it is the one the player first meets)
    const [ox, oz] = this.origin, st = map.meta.start || [map.size / 2, map.size / 2], yaw0 = map.meta.startYaw || 0, far = this.far;
    const spot = far ? null : this._homeSpot(st[0], st[1], yaw0), keep = [far ? { x: far.start[0], z: far.start[1], r: 380 } : { x: st[0] + ox, z: st[1] + oz, r: 380 }];
    if (spot) {
      const v = { id: 'home', x: spot[0] + ox, z: spot[1] + oz, seed: 1234567 + seed, home: true };
      settleHome(v, this._reader(), id, spot[0], spot[1]);
      this.villages.push(v); keep.push({ x: v.x, z: v.z, r: 900 });
    } else if (far && far.home) { this.villages.push(far.home); keep.push({ x: far.home.x, z: far.home.z, r: 900 }); }
    // the city, where the place has one (city.js): planned by hand, and no village within its round
    const site = W ? CITIES[id] : null;
    if (site) keep.push({ x: site.x, z: site.z, r: 900 });
    // then the rest of the world (the home map too, kept clear round the start and the home village)
    if (W) for (const v of planWorld(W, id, seed, keep)) this.villages.push(v);
    if (W) this.roads = planRoads(W, this.villages, seed);
    // (the city's quarters stand among the villages from here on: each wakes, sleeps and is drawn from afar as a
    // village is. They come after the roads are planned: the streets join them, not village roads.)
    if (site) { this.city = new CityLife(this, planCity(site, seed)); for (const q of this.city.plan.quarters) this.villages.push(q); }
  }
  // The home village as planned here, for a game of the same place that opens elsewhere (its window does not hold the
  // home map the village's spot is found on): a fresh record with no layout or life in it; null if there is none
  homeVillage() {
    const v = this.villages[0]; if (!v || !v.home) return null;
    return { id: v.id, x: v.x, z: v.z, seed: v.seed, home: true, size: v.size, plan: v.plan, dir: v.dir, water: v.water };
  }
  _phase(c, sp) { return folkPhaseRate(c.kind, sp, c.scale); }
  // The map as built, read like the coarse world (window m)
  _reader() {
    const m = this.map;
    return { h: (x, z) => m.solidAt(x, z), water: (x, z) => Math.max(this._water(x, z), this._ice(x, z)), canopy: (x, z) => m.inside(x, z) ? m._bilinear(m.soil, x, z, 4, 3) : 0,
      rock: (x, z) => m.inside(x, z) ? m._bilinear(m.soil, x, z, 4, 1) : 0, giants: (x, z) => this._giants(x, z, 0) };
  }
  _homeSpot(sx, sz, yaw0) {
    const tries = [];
    for (const r of [110, 150, 190, 240, 300, 370, 450, 540]) for (let a = 0; a <= 180; a += 15) for (const s of a ? [1, -1] : [1]) tries.push([r, yaw0 + s * a * Math.PI / 180, a * 0.5 + r / 20 + (r < 150 ? 40 : 0)]);
    // the best of the dry gentle spots: in the way the player first looks, near, in sight from the start (its
    // roofs over the land between), out of the giant flowers, and where most of its houses can stand (not among
    // trees: a snowy valley may be wooded nearly everywhere)
    const cand = [];
    for (const [r, a, pen] of tries) {
      const x = sx + Math.sin(a) * r, z = sz - Math.cos(a) * r;
      if (!this._flatDry(x, z, 30, 6)) continue;
      let wet = 0; for (let k = 0; k < 12 && !wet; k++) for (const rr of [70, 110, 160]) if (this._water(x + Math.cos(k * 0.52) * rr, z + Math.sin(k * 0.52) * rr) > 0.1) { wet = 1; break; }
      cand.push([pen + this._wooded(x, z, 45) * 100 + (this._giants(x, z, 40) ? 60 : 0) + (this._giants(x, z, 75) ? 40 : 0) + (this._inSight(sx, sz, x, z) ? 0 : 90) - wet * 30, x, z]);
    }
    cand.sort((p, q) => p[0] - q[0]);
    let best = null, bs = 1e9;
    for (const [sc0, x, z] of cand.slice(0, 60)) {
      const v = { id: 'home', seed: 1234567 + ((this.map.meta.seed || 7) | 0), home: true };
      settleHome(v, this._reader(), this.map.meta.id, x, z);
      const lay = layout(v, this.map.meta.id); let fit = 0;
      for (const L of lay.houses) if (L.style !== 4 && this._fits(L, x + L.x, z + L.z)) fit++;
      const sc = sc0 - 30 * Math.min(fit, 8);
      if (sc < bs) { bs = sc; best = [x, z]; }
    }
    return best;
  }
  // Whether the roofs of a village at (x, z) show over the land from a person standing at (sx, sz)
  _inSight(sx, sz, x, z) {
    const m = this.map, y0 = m.solidAt(sx, sz) + 1.7, y1 = m.solidAt(x, z) + 4;
    let trees = 0;
    for (let k = 1; k < 24; k++) {
      const t = k / 24, px = sx + (x - sx) * t, pz = sz + (z - sz) * t;
      if (m.solidAt(px, pz) > y0 + (y1 - y0) * t - 0.3) return false;
      // (a wood in between hides it too)
      if (t < 0.85 && m._bilinear(m.soil, px, pz, 4, 3) > 0.5) trees++;
    }
    return trees < 3;
  }
  // How much of the land round here (radius r) lies under tree crowns, 0..1 (the map as built)
  _wooded(x, z, r) {
    const m = this.map; let w = 0;
    for (let k = 0; k < 13; k++) { const a = k * 2.4, rr = k === 0 ? 0 : r * (k < 7 ? 0.5 : 1); w += m._bilinear(m.soil, x + Math.cos(a) * rr, z + Math.sin(a) * rr, 4, 3); }
    return w / 13;
  }
  // Whether giant flowers grow round here (radius r; the map as built)
  _giants(x, z, r) {
    const m = this.map; if (!m.bloom || !m.bloomKind) return false;
    for (let k = 0; k < 9; k++) {
      const px = x + (k ? Math.cos(k * 0.785) * r : 0), pz = z + (k ? Math.sin(k * 0.785) * r : 0);
      if (!m.inside(px, pz)) continue;
      const i = Math.floor(px / m.cell), j = Math.floor(pz / m.cell), c = j * m.n + i;
      if (m.bloomKind[c] >= 1 && m.bloom[c] > 40) return true;
    }
    return false;
  }
  // Dry, gentle land over a round of radius r here (the map as built: heights within `rise` m, no water nor lake ice)
  _flatDry(x, z, r, rise) {
    const map = this.map; if (!map.inside(x, z, r + 30)) return false;
    let lo = 1e9, hi = -1e9;
    for (let k = 0; k < 13; k++) {
      const a = k * 2.4, rr = k === 0 ? 0 : r * (k < 7 ? 0.5 : 1);
      const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, h = map.solidAt(px, pz);
      lo = Math.min(lo, h); hi = Math.max(hi, h);
      if (this._water(px, pz) > 0.03 || this._ice(px, pz) > 0.05) return false;
    }
    return hi - lo <= rise;
  }
  // Whether a house of the layout can stand here (window m): by the one rule the far drawing uses too (houseFits in
  // villages.js: its corners within 3.5 m of each other in height, none in water, on ice or among trees, off rock,
  // out of the giant flowers), read from the map as built. Returns the lowest and highest corner, or null.
  _fits(L, hx, hz) {
    if (!this.map.inside(hx, hz, 8)) return null;
    return houseFits(this._reader(), L, hx, hz);
  }
  _water(x, z) { const m = this.map; return m._bilinear(m.layers, x, z, 4, 3); }
  _ice(x, z) { const m = this.map; return m.ice ? m._bilinear(m.ice, x, z) : 0; }

  // Behind the loading screen, before the first frame is seen: two frames of the village life and of filling the rows,
  // so that the work the first frame of play would otherwise do (every village's layout worked out and checked, the
  // home village waking with its people, animals and fuel, the first herds, and the code's first run) is done here.
  // What it did stays: the layouts, the woken village and its fuel. Its two frames' toasts and blows are dropped.
  // (The village life's chance is Math.random: there is no sequence of its own to put back; the world's clock is the
  // game's and is not moved here.)
  warm(draw, ctx) {
    if (!this.enabled) return;
    this._cut.warm(ctx, ctx.powers && ctx.powers.sword);          // (the Sword's cut, run once on its own two bodies)
    for (let i = 0; i < 2; i++) { this.update(ctx); this.fill(draw, ctx.cam); }
    this._cut.clearWarm();
    this.hits.length = 0; this.news.length = 0; this._told.length = 0; this._sayT = 0;
  }

  // ---- the frame
  // ctx: { dt, player, cam: {x, y, z}, powers, sim, world }
  update(ctx) {
    this.hits.length = 0; this.news.length = 0;
    if (!this.enabled) return;
    const { player, sim } = ctx, dt = ctx.dt, city = this.city, t0 = city ? performance.now() : 0;
    this._pw = ctx.powers;                                 // (the bends of space carry every move made here: _go)
    this._whirls = (ctx.world && ctx.world.whirls) || null;   // (the whirls: what one of them throws, it carries round: _fly)
    this._spl = (ctx.world && ctx.world.splashes) || null;
    // (the two bodies afloat that bob hardest this step, for the fine window's rings: F7, filled in _walk)
    if (ctx.world) { this._bobs = ctx.world.bobs || (ctx.world.bobs = new Float32Array(8)); this._bobs.fill(0); }
    // (main.js also clears them each frame before folk runs, so a place without folk keeps none from the last: review)   // (one thrown into water splashes: _fly, game/splash.js)
    // the world as it was again (the menu's reset): everything is put back
    if (sim.resetGen !== this._resetGen) { if (this._resetGen !== -1) this._clearAll(true); this._resetGen = sim.resetGen; }
    this.tick(dt);
    this._villages(player, sim);
    if (city) city.update(ctx, dt);                       // (the people in the city's streets: who is awake, who is crowd)
    this.herdClock -= dt; if (this.herdClock <= 0) { this.herdClock = 2 + rnd() * 2; this._roam(player); }
    if (this.fuelDue.length) { sim.addFuel(this.fuelDue.splice(0, 64)); }
    // who perceives the player and what they see them do; then what the powers are doing, through the door
    this._airNow(ctx);
    this._watch(ctx, dt);
    this._sense(ctx);
    this._sever(ctx);
    this._bodies(dt);
    for (const h of this.houses) this._house(h, dt, ctx);
    for (const g of this.herds) this._herd(g, dt, player);
    this._reviveLost(ctx, dt);
    this._carry(player);
    // (the city's crowd is stepped its own cheap way: city.js)
    for (let i = this.creatures.length - 1; i >= 0; i--) { const c = this.creatures[i]; if (c.gone) { this._remove(c, i); continue; } if (c.crowd) city.walk(c, dt, ctx); else this._creature(c, dt, ctx); if (c.gone) this._remove(c, i); }
    // (bodies against each other, near the player; the shots meet them in the same grid)
    this._grid(player); if (this._hb.m > 1) this._contacts();
    for (let i = this.shots.length - 1; i >= 0; i--) { const s = this.shots[i]; if (!s.gone) this._shot(s, dt, ctx); if (s.gone) { this.shotSlots.push(s.slot); this.shots.splice(i, 1); } }
    this._word(dt);
    // (what there is to say, one line at a time)
    this._sayT -= dt; if (this._told.length && this._sayT <= 0) { this.news.push(this._told.shift()); this._sayT = WORD.apart; }
    this._ask(sim);
    if (city) city.clock(performance.now() - t0, dt);     // (how long this step took: the city's valve steers on it)
  }

  // ---- awareness (see the header)
  // The air this frame (how light it is, the mist, a called storm's rain) and where the player is
  _airNow(ctx) {
    const A = this._air, w = ctx.world, pw = ctx.powers, pl = ctx.player, P = this._pl;
    A.light = w && w.sunDir ? 0.3 + 0.7 * smoothstep(-0.05, 0.15, w.sunDir[1]) : 1;
    A.fogs = pw.fogs || null; A.rise = pw.fogRise || null; A.banks = pw.banks || null;
    // (rain: the sky's call, a thunderstorm being held, and the storms and rains that live on (powers.storms, the
    // Storm package's list, notes/storm.md: 12 numbers a slot: x, z, radius (1e5 the whole map), strength (0: an empty
    // slot), ..., whole at 9, rain 0..1 at 10, kind at 11 (0 a storm, 1 rain only)), wherever there is one)
    const sky = w && w.sky && w.sky.rainCall !== undefined ? w.sky : null, ps = pw.sky;
    A.nRain = 0;
    if (sky) this._rain(sky.rainX, sky.rainZ, sky.rainRadius || 90, sky.rainCall);
    if (ps && ps.rain > 0) this._rain(ps.rainX, ps.rainZ, ps.radius || 90, ps.rain);
    const st = pw.storms;
    if (st && st.length) for (let j = 0; j + 11 < st.length; j += 12) if (st[j + 3] > 0) this._rain(st[j], st[j + 1], st[j + 9] > 0 ? 1e6 : st[j + 2], st[j + 10]);
    P.x = pl.x; P.y = pl.y; P.z = pl.z; P.alt = pl.y - this.map.solidAt(pl.x, pl.z); P.flying = !!pl.flying;
  }
  _rain(x, z, r, k) { const A = this._air, R = A.rains; if (k > 0.05 && A.nRain < 5) { const j = A.nRain++ * 4; R[j] = x; R[j + 1] = z; R[j + 2] = r; R[j + 3] = Math.min(1, k); } }
  // How much of a creature's sight is left along a line over the ground: less through mist the line passes through
  // (by its thickness; not mist lifted over their heads) and in a called storm's rain (1: all of it)
  _thin(x0, z0, x1, z1) {
    const A = this._air, f = A.fogs, B = A.banks; let k = 1;
    if (f || B) {
      const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1e-6; let m = 0;
      if (f) for (let i = 0; i < f.length; i += 4) {
        const th = f[i + 3]; if (th <= m || (A.rise && A.rise[i >> 2] > 3)) continue;
        let t = ((f[i] - x0) * dx + (f[i + 1] - z0) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = x0 + dx * t - f[i], qz = z0 + dz * t - f[i + 1], r = f[i + 2];
        if (qx * qx + qz * qz < r * r) m = th;
      }
      // a wide bank of fog (Powers.banks: x, z, radius, how thick it shows): it hides what lies across it as it hides it
      // from the player's eye, by how much of the line lies inside it (BANK: how much a metre of it hides at its
      // thickest, by the square of how thick it is). A whole-map fog that hides nineteen parts in twenty at 45 m from
      // the player hides as much from the folk
      if (B) for (let i = 0; i + 3 < B.length; i += 4) {
        const th = B[i + 3], r = B[i + 2]; if (!(th > 0) || !(r > 0)) continue;
        const ox = x0 - B[i], oz = z0 - B[i + 1], b = (ox * dx + oz * dz) / L2, c = (ox * ox + oz * oz - r * r) / L2, disc = b * b - c;
        if (disc <= 0) continue;
        const sq = Math.sqrt(disc), t0 = Math.max(0, -b - sq), t1 = Math.min(1, -b + sq); if (t1 <= t0) continue;
        const per = (BANK.dense + BANK.denser * (1 - smoothstep(50, 250, r))) * th * th;
        const hide = 1 - Math.exp(-per * (t1 - t0) * Math.sqrt(L2));
        if (hide > m) m = hide;
      }
      k = 1 - SENSE.mist * Math.min(1, m);
    }
    let wet = 0;
    for (let j = 0; j < A.nRain * 4; j += 4) {
      const R = A.rains, r2 = R[j + 2] * R[j + 2], ax = x0 - R[j], az = z0 - R[j + 1], bx = x1 - R[j], bz = z1 - R[j + 1];
      if ((ax * ax + az * az < r2 || bx * bx + bz * bz < r2) && R[j + 3] > wet) wet = R[j + 3];
    }
    if (wet > 0) k *= 1 - SENSE.rain * wet;
    return k;
  }
  // Whether the line from one point to another is clear: not through the land between (a few spots along it, more
  // the longer it is), not through some thirty metres of wood, not through a standing house
  _clear(x0, y0, z0, x1, y1, z1) {
    const m = this.map, dx = x1 - x0, dz = z1 - z0, dy = y1 - y0, d2 = dx * dx + dz * dz;
    const n = d2 < 144 ? 2 : d2 < 3600 ? 5 : 8, soil = m.soil;
    let wood = 0;
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1), px = x0 + dx * t, pz = z0 + dz * t, py = y0 + dy * t, g = m.solidAt(px, pz);
      if (g > py + 0.2) return false;
      if (soil && py - g < SENSE.crowns && m._bilinear(soil, px, pz, 4, 3) > SENSE.canopy && ++wood >= SENSE.wood) return false;
    }
    if (d2 < 1) return true;
    for (const h of this.houses) {
      if (h.damage > 0.7) continue;
      const hx = h.x - x0, hz = h.z - z0, t = (hx * dx + hz * dz) / d2;
      if (t <= 0.04 || t >= 0.96) continue;
      const qx = hx - dx * t, qz = hz - dz * t, rr = h.rad * 0.7;
      if (qx * qx + qz * qz < rr * rr && y0 + dy * t < h.y + h.hh) return false;
    }
    return true;
  }
  // How a creature perceives something at (x, y, z) just now: 0 not at all, 1 it hears it (close by, all round),
  // 2 it sees it. big: how much further than a person on foot the thing shows (a flyer against the sky).
  _aware(c, x, y, z, big = 1) {
    const K = c.K;
    if (c.gone || c.out > 0 || c.frozen > 0.6 || c.slow < 0.05) return 0;
    const dx = x - c.x, dz = z - c.z, ey = c.y + K.h * c.scale * 0.9, dy = y - ey, d2 = dx * dx + dz * dz, d3 = Math.sqrt(d2 + dy * dy);
    // (hiding in a house: it looks out of it, all round, as far as `peek` m, from the house)
    if (c.hidden && c.inside) {
      const h = c.inside, hx = x - h.x, hz = z - h.z, hd2 = hx * hx + hz * hz, pk = SENSE.peek * this._air.light;
      if (hd2 < pk * pk && hd2 > h.rad * h.rad && this._thin(h.x, h.z, x, z) * pk > Math.sqrt(hd2)) {
        const k = (h.rad + 0.5) / Math.sqrt(hd2), ox = h.x + hx * k, oz = h.z + hz * k;
        if (this._clear(ox, h.y + 1.5, oz, x, y, z)) return 2;
      }
    }
    const dull = c.hidden || c.state === 'down' || (!K.person && c.action === 5);
    // (thick mist muffles too: down to half as far)
    let heard = d3 < K.hear * (dull ? SENSE.muffled : 1) ? 1 : 0;
    if (heard && this._air.fogs && d3 > K.hear * 0.5 * (dull ? SENSE.muffled : 1) && this._thin(c.x, c.z, x, z) < 0.5) heard = 0;
    if (dull) return heard;
    let far = K.see * big * this._air.light * (c.heat > 0.3 ? SENSE.burning : 1);
    if (d3 > far) return heard;
    // (ahead of it; right beside it, or overhead, it does not take a turn of the head; a person running from danger
    // or fighting looks back all round)
    if (d2 > 4 && !(K.person && (c.state === 'flee' || c.state === 'hostile')) && dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw) < Math.sqrt(d2) * K.arc) return heard;
    far *= this._thin(c.x, c.z, x, z);
    if (d3 > far) return heard;
    return this._clear(c.x, ey, c.z, x, y, z) ? 2 : heard;
  }

  // ---- proof (see the header)
  // Who perceives the player this frame, and what they see them do: fly, vanish or appear (ctx.leap, set by the game
  // on the frame of a blink or a step through a portal: how, and where they left from), let a power loose from
  // where they stand
  _watch(ctx, dt) {
    const P = this._pl, leap = ctx.leap && ctx.leap.how ? ctx.leap : null;
    const flying = P.flying && P.alt > PROOF.off, py = P.y + 1.2, big = flying ? SENSE.flyer : 1;
    const own = this._ownCast(ctx.powers), near2 = SENSE.near * SENSE.near, far2 = PROOF.far * PROOF.far;
    for (const c of this.creatures) {
      if (c.crowd) continue;                             // (the city's crowd has no senses of its own)
      if (c.sawT < 999) c.sawT += dt;
      if (c.foeT > 0) c.foeT -= dt;
      const was = c.eye, dx = P.x - c.x, dz = P.z - c.z, d2 = dx * dx + dz * dz;
      const e = c.eye = d2 < near2 ? this._aware(c, P.x, py, P.z, big) : 0;
      if (e) { c.sawT = 0; c.lastX = P.x; c.lastZ = P.z; if (c.village && c.K.person) { c.village.seesT = 0; if (c.knows) c.village.knowSeesT = 0; c.village.lastX = P.x; c.village.lastZ = P.z; } }
      if (!c.K.person || c.knows) continue;
      // (gone from before its eyes, or there where no one was)
      if (leap && (was === 2 || e === 2)) { this._learn(c, leap.how); continue; }
      let why = '';
      if (e === 2 && flying) { c.notice += dt; why = 'fly'; }
      else if (e === 2 && own && d2 < far2) { c.notice += own === 2 ? PROOF.notice : dt * PROOF.notice / PROOF.held; why = 'cast'; }
      else if (c.notice > 0) c.notice = Math.max(0, c.notice - dt * 0.5);
      if (why && c.notice >= PROOF.notice) this._learn(c, why);
    }
  }
  // The player's own hand in a power: a thrown form (a tap; or a form sent one way) of fire, water, ice, or
  // gravity's slam, crush and pull, let loose where they stand. 0: none; 1: one being held; 2: a tap, on its frame.
  // (Read from what the powers write: the tap and the mark at the aim, the held brush and where its stroke starts.)
  _ownCast(pw) {
    const t = pw.tapped, m = pw.reticle, b = pw.b;
    if ((t === FIRE || t === WATER || t === ICE || t === GRAVITY) && m && m.r > 0 && this._atHand(m.x, m.z, m.r)) return 2;
    const kind = b[3];
    if (b[6] > 0 && pw.charge > PROOF.charge) {
      const sent = b[4] !== 0 || b[5] !== 0;
      if (((kind === 2 || kind === 3 || kind === 5) && sent) || (kind === 4 && b[7] > 2.5 && b[11] >= -0.05)) return this._atHand(b[8], b[9], kind === 5 ? 0 : b[2]) ? 1 : 0;
    }
    return 0;
  }
  _atHand(x, z, r) {
    if (r > PROOF.widest) return false;
    const d = hyp(x - this._pl.x, z - this._pl.z);
    return d <= PROOF.near || (d - r <= PROOF.rim && d <= PROOF.most);
  }
  // A person has seen what the player is: it knows from now on, and for a moment it only stares
  _learn(c, why) {
    if (!c.K.person || c.knows) return false;
    c.knows = true; c.notice = 0;
    const v = c.village; if (v && !v.why) v.why = why;
    if (c.state === 'calm' || c.state === 'confused') { this._puzzle(c, 3 + rnd() * 3); c.threatX = this._pl.x; c.threatZ = this._pl.z; }
    return true;
  }
  // Those who know tell the people of their village near them (or hiding in the same house); once enough of a village
  // knows, all of it does, for good, and the game says so
  _word(dt) {
    this._wordT -= dt; if (this._wordT > 0) return;
    this._wordT = WORD.every;
    const P = this._pl, reach2 = WORD.reach * WORD.reach;
    for (const v of this.villages) {
      if (!v.on) continue;
      const st = this.state.get(v.id);
      if (v.knows) {
        // (one that came to know while the player was away)
        if (!st.said && hyp(v.lx - P.x, v.lz - P.z) < WORD.said) { st.said = true; this._say('Word has gone round this village: they know what you are.'); }
        continue;
      }
      let know = 0, up = 0;
      for (const c of v.people) {
        if (c.gone || !c.K.person || c.out > 0 || c.frozen > 0.6) continue;
        up++;
        if (!c.knows) for (const o of v.people) {
          if (!o.knows || o.gone || !o.K.person || o.out > 0 || o.frozen > 0.6) continue;
          const dx = o.x - c.x, dz = o.z - c.z;
          if (c.hidden || o.hidden ? c.hidden && o.inside === c.inside : dx * dx + dz * dz < reach2) { c.told += WORD.every; break; }
        }
        if (!c.knows && c.told >= WORD.takes) c.knows = true;
        if (c.knows) know++;
      }
      if (know > 0 && know >= Math.min(up, Math.max(2, Math.ceil(up / 3)))) this._villageKnows(v, st);
    }
  }
  _villageKnows(v, st) {
    v.knows = true; st.knows = true; st.why = v.why || 'act'; st.said = true;
    for (const c of v.people) if (c.K.person) c.knows = true;
    this._say((SAW[st.why] || SAW.act) + ' This village knows what you are.');
  }
  // (a line for the game to show: one at a time, in their order)
  _say(text) { this._told.push(text); }

  // ---- blame (see the header)
  // Whether a creature holds the player to blame for what is hurting it now
  _blames(c) {
    const v = c.village;
    if (c.K.person) return (c.knows || (!!v && v.knows)) && (c.sawT < BLAME.memory || (!!v && v.seesT < BLAME.memory));
    // (its foe while it perceives them; in the first second after the blow, whether it has them in view or not)
    return (c.foeT > BLAME.foe - 1) || (c.eye > 0 && (c.foeT > 0 || hyp(this._pl.x - c.x, this._pl.z - c.z) < BLAME.close));
  }
  // (whether a fire it catches now is the player's: its own judgement, or for livestock its village's)
  _blamesFire(c) { return c.K.person || !c.village ? this._blames(c) : this._villageBlames(c.village, c.x, c.z); }
  // (a burning house beside it whose fire nobody blamed the player for: what catches from it is not theirs either)
  _unblamedFireNear(c) { const v = c.village; if (v) for (const h of v.houses) if (h.lit && !h.blamed && hyp(h.x - c.x, h.z - c.z) < h.rad + 10) return true; return false; }
  // ... and whether a village does, for what befalls its houses and its livestock
  // (it knows and its people perceive the player; or one of its people who knows perceives them)
  // (at a place (x, z), when given: one who knows must perceive that place too, not just the player)
  _villageBlames(v, x, z) {
    if (v.knows && v.seesT < BLAME.memory) return true;
    if (!(v.knowSeesT < BLAME.memory)) return false;
    if (x === undefined) return true;
    for (const c of v.people) if (c.knows && c.eye > 0 && this._aware(c, x, this.map.solidAt(x, z) + 2, z, 2)) return true;
    return false;
  }

  // ---- THE ONE DOOR for the powers and the Sword: something happened that the folk may perceive.
  //   folk.happened(what) -> { seen, learned, blamed }
  // what: {
  //   x, z          where: the middle of it, in the window's metres (as player.x, player.z)
  //   r             how big: its radius on the ground, m (default 0). With x0, z0: the half-width of the stroke
  //   kind          what kind, a word: 'sword', or any other ('fire', 'ice', 'storm', ...). It only chooses the
  //                 words of the news line; who perceives, learns and blames does not go by it
  //   harm          0 (default): only strange: those who see it stop and stare. Over 0 (up to 1): it frightens:
  //                 whoever is near runs from it (people to their houses), herds bolt
  //   fromPlayer    true when it plainly starts at the player's body (a stroke of the Sword); default false.
  //                 People who perceive it and the player then know what the player is, at once
  //   hurt          the creatures and houses it hurt (members of folk.creatures and folk.houses), or nothing.
  //                 The door harms no one itself: do that first (the Sword's own function), then call the door
  //   x0, z0        where a stroke starts when that is not (x, z): it then runs from (x0, z0) to (x, z)
  // }
  // Returns how many creatures perceived it, how many came to know the player by it, how many blame the player for it
  // (one object, used again by the next call: read it at once).
  // Who blames: see the header. In short: a person who knows (or learns here) and perceives the player, when it is
  // on top of it or hurt one of its village; an animal the player plainly struck (its pack with it).
  // Call it once for a thing that happens at once (a stroke, a burst), or every frame for as long as a thing lasts;
  // at any time: during a frame or between two.
  happened(what) {
    const e = this._door;
    if (!what || !Number.isFinite(what.x) || !Number.isFinite(what.z)) { const res = this._res; res.seen = 0; res.learned = 0; res.blamed = 0; return res; }
    e.x = what.x; e.z = what.z; e.r = what.r > 0 ? what.r : 0; e.kind = what.kind || 'strange'; e.s = 1;
    e.harm = what.harm > 0 ? what.harm : 0; e.fromPlayer = !!what.fromPlayer; e.hurt = what.hurt && what.hurt.length ? what.hurt : null;
    e.x0 = Number.isFinite(what.x0) ? what.x0 : what.x; e.z0 = Number.isFinite(what.z0) ? what.z0 : what.z;
    if (!(e.r < 1e7)) e.r = 0;
    e.dx = 0; e.dz = 0; e.strike = false; e.bolt = false; e.wet = false; e.weather = false; e.rain = false; e.inside = false; e.why = e.kind === 'sword' ? 'sword' : 'act';
    return this._react(e);
  }
  // What every creature makes of a happening (the door's, and each of this frame's from the powers)
  _react(e, res = this._res) {
    res.seen = 0; res.learned = 0; res.blamed = 0;
    if (!this.enabled) return res;
    const P = this._pl, id = ++this._evId, hurt = e.hurt, map = this.map;
    // (those it hurt, their villages and their herds: it was done to them)
    if (hurt) for (const h of hurt) { h.hitBy = id; const v = h.village || h.v; if (v) v.hitBy = id; if (h.herd) h.herd.hitBy = id; }
    const whole = e.r > WEATHER.whole, wide = e.r > WEATHER.wide;
    const sx = e.x - e.x0, sz = e.z - e.z0, s2 = sx * sx + sz * sz;
    for (const c of this.creatures) {
      if (c.gone || c.hidden) continue;                  // (those hiding in a house are out of it: see _hidden)
      const K = c.K;
      // how far from it: from its middle, or from the line of a stroke
      let qx = e.x, qz = e.z;
      if (s2 > 0.01) { let t = ((c.x - e.x0) * sx + (c.z - e.z0) * sz) / s2; t = t < 0 ? 0 : t > 1 ? 1 : t; qx = e.x0 + sx * t; qz = e.z0 + sz * t; }
      const dd = hyp(qx - c.x, qz - c.z);
      // (a bolt hurts whoever it falls on, whether they see it coming or not: within 4.5 m, the giant's further)
      if (e.strike && dd < 0.75 * e.r && c.slow >= 0.05) { this._hurt(c, 0.6, true); if (rnd() < 0.6) { if (c.heat < 0.5) c.burnBlamed = this._blamesFire(c); c.heat = 1; } this._knock(c, 0); }
      // (into water: whoever is in it is struck from much further off, see WET_BOLT)
      else if (e.strike && e.wet && c.slow >= 0.05 && !c.air && (c.swim || c.depth >= WET_BOLT.wadeD)) {
        const reach = c.swim ? WET_BOLT.swim : WET_BOLT.wade;
        if (dd < reach) {
          const k = (1 - dd / reach) * (1 - dd / reach);
          this._hurt(c, WET_BOLT.hurt * k, true);
          if (k > WET_BOLT.stun) { this._knock(c, 0); c.zap = Math.max(c.zap, Math.min(1, 0.4 + k)); }
        }
      }
      if (dd > e.r + (K.person ? 55 : Math.max(35, K.shy + 20))) continue;
      // (one of the city's crowd: an aimed thing at hand wakes it, and it answers as a villager from here on, if
      // there is room among the awake; else, and under weather, it only hurries on its way)
      if (c.crowd) { if (wide || dd > e.r + (e.harm > 0 ? 40 : 10) || !this.city.touch(c)) { if (e.harm > 0 || e.rain) c.walk.hurry = wide ? 4 : 8; continue; } }
      if (c.out > 0 || c.frozen > 0.6 || c.slow < 0.05) continue;
      const mine = c.hitBy === id, v = c.village;
      if (e.harm > 0) {
        // harm is loud and plain: whoever is near perceives it, all round
        if (whole && !K.person) continue;               // (weather over all the land: an animal answers what it feels of it)
        res.seen++;
        // plainly the player's doing before its eyes: a person knows from now on; an animal it struck (or one of
        // a pack it struck) has its foe
        // (an animal struck by it knows where the blow came from, whether it had the player in view or not)
        const saw = e.fromPlayer && (c.eye > 0 || (mine && !K.person));
        if (saw) { if (K.person) { if (this._learn(c, e.why)) res.learned++; } else if (mine || (c.herd && c.herd.hitBy === id && c.eye > 0)) c.foeT = BLAME.foe; }
        // done to it or to its own: on top of it, or one of its village hurt
        // (on top of it counts only for an aimed thing: weather over the whole land is on top of everyone)
        // (nor a bolt out of the sky: lightning is blamed only through what it hurts)
        const blame = (mine || (!wide && !e.bolt && !e.weather && dd < e.r + BLAME.on) || (!!v && v.hitBy === id)) && this._blames(c);
        if (blame) res.blamed++;
        if (v) {
          // (over all the land: they take shelter in the house nearest them, for a while after it ends)
          if (whole) { v.fear = Math.max(v.fear, 10); v.shelter = true; } else { v.fear = 30; v.fx = qx; v.fz = qz; v.shelter = false; }
          if (blame && K.person) v.angry = Math.max(v.angry, 40);
        }
        if (c.herd) c.herd.scared = 12;
        // it runs: from the player it saw do it; inside wide weather sent one way, along with it; over all the land,
        // to shelter near it; else from the thing
        let tx = qx, tz = qz;
        if (saw) { tx = P.x; tz = P.z; }
        else if (whole && !(e.dx !== 0 || e.dz !== 0)) { tx = c.x; tz = c.z; }
        else if (wide && dd < e.r && (e.dx !== 0 || e.dz !== 0)) { tx = c.x - e.dx * 40; tz = c.z - e.dz * 40; }
        this._alarm(c, tx, tz, 1);
        // (an animal that fights turns on the player it holds to blame; one that charges, when it was struck itself)
        if (blame && !K.person && (K.react === 'fight' || (mine && K.react === 'charge'))) this._anger(c, K.react === 'charge' ? 6 : 25);
      } else if (e.rain) {
        // rain: people under it (not animals) make for the nearest house of theirs while it falls
        if (!K.person || dd > e.r || e.s < 0.002) continue;
        res.seen++;
        if (v) { v.fear = Math.max(v.fear, 4); v.shelter = true; }
        if (c.state === 'calm' || c.state === 'confused') this._alarm(c, c.x, c.z, 0.3);
      } else {
        // only strange. Wide, it is weather. Else it must be seen, or be all about (mist), to be stared at
        if (wide) continue;
        if (dd >= e.r + (e.inside ? 4 : 30)) continue;
        if (!e.inside && dd > e.r + K.hear) {
          const k = dd > e.r ? 1 - e.r / dd : 0, px = c.x + (qx - c.x) * k, pz = c.z + (qz - c.z) * k;
          if (this._aware(c, px, map.solidAt(px, pz) + 1.5, pz) < 2) continue;
        }
        res.seen++;
        if (e.fromPlayer && c.eye > 0 && K.person && this._learn(c, e.why)) { res.learned++; continue; }
        if (c.state === 'calm' || (c.state === 'confused' && c.t < 1)) { this._puzzle(c, 4 + rnd() * 4); c.threatX = qx; c.threatZ = qz; }
      }
    }
    // a house it hurt: its village is afraid, and angry if someone of it holds the player to blame (see above), or
    // if the village as a whole does
    if (hurt) for (const h of hurt) if (h.v && h.v.on) { h.v.fear = 30; h.v.fx = h.x; h.v.fz = h.z; h.v.shelter = false; if (this._villageBlames(h.v, h.x, h.z)) { h.v.angry = Math.max(h.v.angry, 45); res.blamed++; } }
    return res;
  }

  // What the powers are doing this frame, each as a happening put through the door's own working (_react): the
  // brushes (harmful: fire, ice, strikes, rings of force, a crush, a slam, a gather, a strong lift, a wind of storm
  // force, a surge or a burst of water; the rest only strange: a breeze, pouring water, a gentle lift, bloom, bent
  // time), bolts, mist, the portals, the black hole. (A blink and a flight are the player's own doing: _watch.)
  // The frame's happenings stay in this._evs (this._nEv of them) for what the ice and the bolts do to bodies and
  // houses.
  _ev(x, z, r, kind, s, harm) {
    if (this._nEv >= this._evs.length) return null;
    const e = this._evs[this._nEv++];
    e.x = e.x0 = x; e.z = e.z0 = z; e.r = r; e.kind = kind; e.s = s; e.harm = harm;
    e.fromPlayer = false; e.strike = false; e.bolt = false; e.wet = false; e.weather = false; e.rain = false; e.inside = false; e.hurt = null; e.dx = 0; e.dz = 0; e.why = 'cast';
    return e;
  }
  _boltAt(b, x, z) { for (let j = 0; j < 8; j++) { const o = j * 12; if (b[o + 3] === 6 && b[o + 6] > 0 && Math.abs(b[o] - x) < 0.5 && Math.abs(b[o + 1] - z) < 0.5) return true; } return false; }
  _sense(ctx) {
    const { powers } = ctx, b = powers.b;
    this._nEv = 0;
    for (let i = 0; i < 8; i++) {
      const o = i * 12, kind = b[o + 3], s = b[o + 6]; if (kind === 0 || s <= 0) continue;
      const dir = b[o + 4] !== 0 || b[o + 5] !== 0;
      const bad = kind === 2 || kind === 5 || kind === 6 || (kind === 15 && s > 0.2) || (kind === 4 && (b[o + 11] >= -0.05 || s > 2.2)) || (kind === 1 && s > 22) || (kind === 3 && ((dir && s > 0.25) || s > 1.5));
      // (a gather is felt from as far as it pulls, which grows as it is held)
      const e = this._ev(b[o], b[o + 1], kind === 4 && b[o + 7] === 2 ? gatherReach(b[o + 2], b[o + 11]) : b[o + 2], kind, s, bad ? 1 : 0);
      // (a bolt's heat, and the ring of force where it strikes (r 7 at a bolt's spot): a bolt's, not an aimed power)
      if (e && (kind === 6 || (kind === 15 && b[o + 2] <= 7.01 && this._boltAt(b, b[o], b[o + 1])))) e.bolt = true;
      // (the gusts of a storm (a wind brush of mode GUST, 0.25) and the Water's rain from the sky (kind 7): weather.
      // They blow and wet as they do, people take shelter from them, and nobody blames the player for them)
      if (e && kind === 1 && Math.abs(b[o + 7] - 0.25) < 0.01) e.weather = true;
      if (e && kind === 7) { e.weather = true; e.rain = true; }
      if (e && dir) { const l = hyp(b[o + 4], b[o + 5]); e.dx = b[o + 4] / l; e.dz = b[o + 5] / l; }
    }
    const th = powers.thunder; for (let i = 0; i < th.length; i++) { const e = this._ev(th[i].x, th[i].z, th[i].hit ? th[i].hit / 0.75 : 6, 6, 1, 1); if (e) { e.strike = true; e.bolt = true; e.wet = !!th[i].wet; } }
    const fg = powers.fogs; for (let i = 0; i < fg.length / 4; i++) if (fg[i * 4 + 3] > 0) { const e = this._ev(fg[i * 4], fg[i * 4 + 1], fg[i * 4 + 2], 'mist', fg[i * 4 + 3], 0); if (e) e.inside = true; }
    const pt = powers.portals; if (pt[3] > 0) { this._ev(pt[0], pt[1], pt[2] + 5, 'portal', 1, 0); if (pt[7] > 0) this._ev(pt[4], pt[5], pt[2] + 5, 'portal', 1, 0); }
    const hole = powers.hole;
    if (hole.on) this._ev(hole.x, hole.z, hole.reach, 'hole', 1, 1);
    this._hole = hole.on ? hole : null;
    for (let k = 0; k < this._nEv; k++) this._react(this._evs[k], this._res2);
  }

  // ---- the Sword (sword-things: src/game/folkcut.js): what its strokes cut this frame comes apart, then the door is told
  _sever(ctx) { this._sw = (ctx.powers && ctx.powers.sword) || null; this._cut.sever(ctx, this._sw); }
  // the halves of what it cut, falling apart and lying
  _bodies(dt) { this._cut.bodies(dt, this._sw); }
  // the ground under a creature: the land as the simulation has it, and the Sword's cuts in it
  _ground(c, x, z) { const g = this.map.solidAt(x, z) + c.fix, sw = this._sw; return sw ? sw.floorAt(x, z, g, false) : g; }

  // ---- villages come to life near the player and are put away far from it
  _villages(player, sim) {
    const [ox, oz] = this.origin, map = this.map;
    let quarter = false;
    for (const v of this.villages) {
      const x = v.x - ox, z = v.z - oz, d = hyp(x - player.x, z - player.z);
      if (!v.on && !v.none && d < NEAR && map.inside(x, z, 90)) {
        // (the city's quarters come into reach all but together: one wakes a frame, so that its hundred and more
        // houses are not all stood up in the same one)
        if (v.quarter !== undefined) { if (quarter) continue; quarter = true; }
        // (the coarse world cannot tell a frozen lake from snow on the land: a village found standing on lake ice
        // moves to firm ground near by, once, the same way each time; with none near, there is no village there)
        if (!v.firm) {
          v.firm = true;
          if (!this._flatDry(x, z, 34, 6)) {
            let to = null;
            for (let rr = 70; rr <= 420 && !to; rr += 50) for (let k = 0; k < 12 && !to; k++) {
              const a = k / 12 * Math.PI * 2 + rr * 0.01, tx = x + Math.cos(a) * rr, tz = z + Math.sin(a) * rr;
              if (this._flatDry(tx, tz, 34, 6)) to = [tx, tz];
            }
            if (!to) { v.none = true; continue; }
            v.x += to[0] - x; v.z += to[1] - z; continue;
          }
        }
        this._wake(v, x, z);
      }
      else if (v.on && (d > FAR || !map.inside(x, z, 70))) this._sleep(v);
    }
  }
  _wake(v, x, z) {
    const st = this.state.get(v.id) || { pop: null, damage: [], burnt: [], angry: 0, knows: false, why: '', said: false, wronged: false };
    this.state.set(v.id, st);
    const r = rngOf(v.seed), P = this.place, map = this.map, lay = layout(v, map.meta.id);
    v.on = true; v.lx = x; v.lz = z; v.houses = []; v.people = []; v.angry = st.angry || 0; v.fear = 0;
    v.knows = !!st.knows; v.why = st.why || ''; v.wronged = !!st.wronged; v.seesT = 99; v.knowSeesT = 99; v.hitBy = 0; v.shelter = false;      // (what it knows of the player; how long since its people last perceived them)
    for (let i = 0; i < lay.houses.length && this.houseSlots.length; i++) {
      const L = lay.houses[i], hx = x + L.x, hz = z + L.z;
      const g = this._fits(L, hx, hz); if (!g) continue;
      // (on the ground as the Sword left it: on a shelf it planed, as rubble; gone where a cleft runs under it)
      const at = this._cut.wakeAt(L, hx, hz, g, this._sw); if (!at) continue;
      if (at.rubble) st.damage[i] = 1;
      const H = HOUSE[L.style];
      const h = { v, i, style: L.style, x: hx, z: hz, y: at.y, yaw: L.yaw, w: L.w, d: L.d, hh: L.hh, seed: L.seed, found: g.hi - g.lo + 0.5, rad: L.rad,
        smoke: L.smoke, damage: st.damage[i] || 0, burnt: st.burnt[i] || 0, char: st.burnt[i] || 0, fire: 0, lit: false, blamed: false, outT: 0, ice: 0, snowRoof: P.snow, slot: this.houseSlots.pop(), since: -1, long: !!L.long, reach: hyp(L.w, L.d) / 2 + 0.5 };
      h.since = this._seq;
      this.houses.push(h); v.houses.push(h);
      // fuel where it stands (none left in one that has burnt)
      if (H.fuel > 0 && h.burnt < 0.5) {
        const c = map.cell, i0 = Math.floor((hx - h.rad) / c), j0 = Math.floor((hz - h.rad) / c), cells = Math.min(8, Math.ceil(h.rad * 2 / c) + 1);
        this.fuelDue.push([i0, j0, cells, cells, H.fuel]);
      }
    }
    const n = v.houses.length;
    // its people: guards and archers by its size, children, the rest villagers; then its animals
    const nh = v.houses.filter(h => h.style !== 4).length;
    // (a quarter of the city wakes with its houses only: its people are the city's, in the streets (city.js); the one
    // with the common has the flock in its pasture)
    const cityQ = v.quarter !== undefined;
    const want = cityQ ? 0 : st.pop !== null ? st.pop : Math.min(22, Math.round(nh * (1.6 + r() * 0.8)));     // (a big village does not crowd the creatures' slots)
    const kinds = [];
    for (let i = 0; i < want; i++) {
      const k = i === 0 ? SPEAR : i === 1 && nh >= 3 ? ARCHER : i % 5 === 3 ? SPEAR : i % 7 === 5 ? ARCHER : i % 4 === 2 ? CHILD : VILLAGER;
      kinds.push(k);
    }
    for (const k of kinds) {
      const h = v.houses.length ? pick(v.houses, r) : null, a = r() * 6.3, rr = h ? h.rad + 2 + r() * 5 : r() * 20;
      const c = this._spawn(k, (h ? h.x : x) + Math.cos(a) * rr, (h ? h.z : z) + Math.sin(a) * rr, { village: v, brave: k === VILLAGER && r() < 0.3 });
      if (c) { c.knows = v.knows; v.people.push(c); c.home = h && h.style !== 4 ? h : v.houses.find(q => q.style !== 4) || null; }
    }
    if (st.pop === null) st.pop = want;
    // (its livestock in its pasture or paddock, if it has one)
    const nStock = cityQ && !lay.pasture ? 0 : st.stock !== undefined ? st.stock : (cityQ ? 6 : 3) + Math.floor(r() * 5), sk = pick(P.stock, r), pa = r() * 6.3, pr = 24 + n * 3;
    const pas = lay.pasture, px = pas ? x + pas.x : x + Math.cos(pa) * pr, pz = pas ? z + pas.z : z + Math.sin(pa) * pr, spread = pas ? Math.min(pas.hl, pas.hw) * 1.4 : 14;
    for (let i = 0; i < nStock; i++) {
      const c = this._spawn(i % 3 === 2 ? pick(P.stock, r) : sk, px + (r() - 0.5) * spread, pz + (r() - 0.5) * spread, { village: v, stock: true });
      if (c) v.people.push(c);
    }
    st.stock = nStock;
  }
  _sleep(v) {
    const st = this.state.get(v.id);
    st.burnt = []; for (const h of v.houses) st.burnt[h.i] = h.burnt;
    const dmg = []; for (const h of v.houses) dmg[h.i] = h.damage; st.damage = dmg;
    st.pop = v.people.filter(c => !c.gone && !c.stock).length; st.stock = v.people.filter(c => !c.gone && c.stock).length; st.angry = 0;
    // (one who saw what the player is tells the rest while the player is away)
    if (!st.knows && v.people.some(c => !c.gone && c.K.person && c.knows)) { st.knows = true; st.why = v.why || 'act'; st.said = false; }
    for (const c of v.people) c.gone = true;
    for (let i = this.creatures.length - 1; i >= 0; i--) if (this.creatures[i].gone) this._remove(this.creatures[i], i);
    for (const h of v.houses) { this.houseSlots.push(h.slot); const k = this.houses.indexOf(h); if (k >= 0) this.houses.splice(k, 1); }
    v.on = false; v.houses = []; v.people = [];
  }
  _clearAll(forget) {
    for (const v of this.villages) if (v.on) this._sleep(v);
    for (const c of this.creatures) c.gone = true;
    for (let i = this.creatures.length - 1; i >= 0; i--) this._remove(this.creatures[i], i);
    if (this.lost) for (const e of this.lost) e.on = false;
    for (const s of this.shots) this.shotSlots.push(s.slot);
    this.shots.length = 0; this.herds.length = 0; this.fuelDue.length = 0; this._told.length = 0;
    this._cut.clear(); if (this.city) this.city.clear();
    if (forget) { this.state.clear(); this.seen.fight = false; this.seen.village = false; }
  }
  reset() { this._clearAll(true); }

  // ---- herds and packs: a few roam within reach of the player; those left far behind go
  _roam(player) {
    const P = this.place, map = this.map;
    for (let i = this.herds.length - 1; i >= 0; i--) {
      const g = this.herds[i];
      if (hyp(g.x - player.x, g.z - player.z) > HERD_FAR || g.members.every(c => c.gone)) { for (const c of g.members) c.gone = true; this.herds.splice(i, 1); }
    }
    // (while the city's streets are full the wild herds are held to two: the creatures' pool is the city's)
    if (this.herds.length >= (this.city && this.city.on ? 2 : HERDS_MOST) || this.creatures.length > MAX_CREATURES - 24) return;
    let tot = 0; for (const h of P.herds) tot += h[3];
    let w = rnd() * tot, H = P.herds[0]; for (const h of P.herds) { w -= h[3]; if (w <= 0) { H = h; break; } }
    for (let t = 0; t < 10; t++) {
      const a = rnd() * 6.283, r = HERD_NEAR[0] + rnd() * (HERD_NEAR[1] - HERD_NEAR[0]), x = player.x + Math.sin(a) * r, z = player.z - Math.cos(a) * r;
      if (H[0] === MONKEY ? !(map.inside(x, z, 60) && map._bilinear(map.soil, x, z, 4, 3) > 0.45 && this._water(x, z) < 0.05) : !this._flatDry(x, z, 12, 9) && H[0] !== BIRD) continue;
      if (H[0] === BIRD && !map.inside(x, z, 120)) continue;
      // not on top of a village, nor in the city or its fields
      if (this.villages.some(v => v.on && hyp(v.lx - x, v.lz - z) < 90) || (this.city && this.city.near(x, z, 430))) continue;
      const g = { kind: H[0], x, z, gx: x, gz: z, t: 0, members: [], scared: 0 };
      const n = H[1] + Math.floor(rnd() * (H[2] - H[1] + 1));
      for (let k = 0; k < n; k++) {
        const c = this._spawn(H[0], x + (rnd() - 0.5) * 16, z + (rnd() - 0.5) * 16, { herd: g }); if (!c) continue;
        // (some of a herd are young: small, each keeping close to its mother; not among birds, nor the hunters)
        const ad = g.members.filter(m => !m.mother);
        if (k >= 2 && ad.length && H[0] !== BIRD && H[0] !== WOLF && H[0] !== BEAR && rnd() < 0.35) { c.mother = ad[Math.floor(rnd() * ad.length)]; c.scale = 0.5 + rnd() * 0.12; c.x = c.mother.x + 1.5; c.z = c.mother.z; }
        g.members.push(c);
      }
      this.herds.push(g);
      return;
    }
  }
  _herd(g, dt, player) {
    // the herd's middle wanders slowly; its members graze round it and keep together
    const alive = g.members.filter(c => !c.gone && !c.dead); if (!alive.length) return;
    let mx = 0, mz = 0; for (const c of alive) { mx += c.x; mz += c.z; } g.x = mx / alive.length; g.z = mz / alive.length;
    if (g.kind === BIRD) {
      // a flock comes down now and then to a dry spot under it, and goes up again together (at once if frightened)
      g.perchT = (g.perchT ?? 15 + rnd() * 25) - dt;
      if (g.scared > 0) { if (g.perch) { g.perch = false; g.perchT = 20 + rnd() * 25; } }
      else if (g.perchT <= 0) {
        if (g.perch) { g.perch = false; g.perchT = 25 + rnd() * 45; }
        else {
          const lx = g.x + (rnd() - 0.5) * 40, lz = g.z + (rnd() - 0.5) * 40;
          if (this.map.inside(lx, lz, 100) && this._water(lx, lz) < 0.02 && this._ice(lx, lz) < 0.1) { g.perch = true; g.lx = lx; g.lz = lz; g.perchT = 15 + rnd() * 20; } else g.perchT = 4;
        }
      }
    }
    // how far apart its members keep, and how widely the herd spreads
    const len = folkBody(g.kind).length;
    g.alive = alive.length; g.gap = len * 1.4; g.spread = Math.max(5, Math.sqrt(alive.length) * len * 1.7);
    g.t -= dt; g.alertT = Math.max(0, (g.alertT || 0) - dt);
    if (g.kind !== BIRD && !g.mode) { g.mode = 'graze'; g.t = 15 + rnd() * 30; }
    if (g.mode === 'travel') {
      // walking on together to fresh grazing (a herd of horses or deer may trot), then spreading out to graze
      const dx = g.gx - g.x, dz = g.gz - g.z, d = hyp(dx, dz) || 1;
      g.dirX += (dx / d - g.dirX) * Math.min(1, dt * 0.5); g.dirZ += (dz / d - g.dirZ) * Math.min(1, dt * 0.5);
      const l = hyp(g.dirX, g.dirZ) || 1; g.dirX /= l; g.dirZ /= l;
      if (d < 8 || g.t <= 0 || g.scared > 0) { g.mode = 'graze'; g.t = 25 + rnd() * 45; g.gx = g.x; g.gz = g.z; }
    } else if (g.t <= 0 || hyp(g.gx - g.x, g.gz - g.z) < 4) {
      if (g.mode === 'graze' && g.t <= 0 && g.scared <= 0) {
        let a = rnd() * 6.283, r = 60 + rnd() * 110, gx = g.x + Math.cos(a) * r, gz = g.z + Math.sin(a) * r;
        // (now and then to the nearest water instead, to drink: they graze at its edge, heads down to it)
        const wn = g.kind !== MONKEY && rnd() < 0.35 ? this._waterNear(g.x, g.z) : null;
        if (wn) { const dx = wn.bank[0] - g.x, dz = wn.bank[1] - g.z, d = hyp(dx, dz); if (d > 15) { gx = wn.bank[0] - dx / d * 4; gz = wn.bank[1] - dz / d * 4; r = d; a = Math.atan2(dz, dx); g.drink = true; } }
        if (this.map.inside(gx, gz, 100) && this._water(gx, gz) < 0.05 && this._water((gx + g.x) / 2, (gz + g.z) / 2) < 0.05) {
          g.mode = 'travel'; g.t = r / 0.8 + 20; g.gx = gx; g.gz = gz; g.dirX = Math.cos(a); g.dirZ = Math.sin(a);
          const K = KINDS[g.kind]; g.pace = K.walk * ((g.kind === HORSE || g.kind === DEER) && rnd() < 0.35 ? 2.4 : 1.05);
          return;
        }
      }
      g.t = 12 + rnd() * 20; const a = rnd() * 6.283, r = g.mode ? 4 + rnd() * 10 : 20 + rnd() * 50;
      g.gx = g.x + Math.cos(a) * r; g.gz = g.z + Math.sin(a) * r;
      if (!this.map.inside(g.gx, g.gz, 80) || this._water(g.gx, g.gz) > 0.05) { g.gx = g.x; g.gz = g.z; }
    }
    g.scared = Math.max(0, g.scared - dt);
    void player;
  }

  // ---- making and letting go of creatures
  _spawn(kind, x, z, o = {}) {
    if (!this.freeSlots.length || !this.map.inside(x, z, 40)) return null;
    const K = KINDS[kind], map = this.map, y = map.solidAt(x, z);
    const c = { kind, K, x, y, z, vx: 0, vy: 0, vz: 0, yaw: rnd() * 6.283, phase: rnd() * 6.283, speed: 0, seed: rnd(), scale: kind === CHILD ? 0.65 : 0.9 + rnd() * 0.22,
      village: o.village || null, herd: o.herd || null, stock: !!o.stock, brave: !!o.brave,
      state: 'calm', t: rnd() * 4, gx: x, gz: z, action: 0, actionT: 0, look: 0, mark: 0, markT: 0,
      hp: K.hp, heat: 0, char: 0, frozen: 0, wet: 0, depth: 0, swim: false, hurt: 0, zap: 0, tilt: 0, tumble: 0, spin: 0, air: false, skid: false, hidden: false, inside: null,
      // (how fast it rose or fell following the ground last step, and how long since it last left or came down on it:
      // LEDGE, and whether it left it on its own feet; a bird killed in the air, and how long it lies: DEAD)
      gvy: 0, lipT: 9, feet: false, dead: false, lieT: 0,
      threatX: x, threatZ: z, cool: 1 + rnd() * 2, slot: this.freeSlots.pop(), since: this._seq, fix: 0, gone: false, out: 0, lastHp: K.hp,
      qx: x, qz: z, slow: 1, rise: 0, limp: 0, alert: 0, startle: 0, actDur: 10, fo: [(rnd() - 0.5) * 2, (rnd() - 0.5) * 2], chore: 0, choreT: 0, greeted: false, cowered: false,
      // awareness, proof and blame: how it perceives the player now (0 not, 1 hears, 2 sees) and how long since it
      // did; how long it has watched them do the impossible; whether it knows what they are, and how long it has
      // been told; how long it still holds the player its foe (an animal); the happening that last hurt it
      eye: 0, sawT: 999, lastX: x, lastZ: z, burnBlamed: false, downBlamed: false, iceWas: 0, iceGrowT: 0, notice: 0, knows: false, told: 0, foeT: 0, hitBy: 0, wary: false };
    if (K.bird) { c.air = true; c.y = y + 20 + rnd() * 25; c.orbit = rnd() * 6.283; c.orbitR = 18 + rnd() * 26; }
    if (K.person) { c.chore = this._chore(c); c.action = c.chore ? 6 : 0; c.t += c.chore ? 3 + rnd() * 6 : 0; }      // (busy from the start)
    this.creatures.push(c);
    return c;
  }
  _remove(c, i) { this.freeSlots.push(c.slot); this.creatures.splice(i, 1); }
  // Test helpers: put a creature or a village somewhere (window m)
  spawn(kind, x, z, o) { return this._spawn(kind, x, z, o); }
  addVillage(x, z, seed = 99) { const [ox, oz] = this.origin; const v = { id: 'test' + this.villages.length, x: x + ox, z: z + oz, seed }; this.villages.push(v); return v; }

  // ---- where in sim.folkData the simulation's answer for a creature, house or shot starts (-1 until its first answer
  // has come back). An offset, not a view: a subarray per entity per frame was garbage.
  _answer(e, sim) {
    if (sim.folkGot <= e.since || e.slot === undefined) return -1;
    return e.slot * FOLK_OUT * 4;
  }
  // asks the simulation about everyone's spot for next time
  _ask(sim) {
    const p = sim.folkPoints; let top = 0;
    for (const c of this.creatures) { const k = (c.slot + 1) * 4; p[k] = c.x; p[k + 1] = c.z; p[k + 2] = 0.5; c.qx = c.x; c.qz = c.z; if (c.slot + 1 > top) top = c.slot + 1; }
    for (const h of this.houses) { const k = (h.slot + 1) * 4; p[k] = h.x; p[k + 1] = h.z; p[k + 2] = Math.max(2, h.rad); if (h.slot + 1 > top) top = h.slot + 1; }
    for (const s of this.shots) { const k = (s.slot + 1) * 4; p[k] = s.x; p[k + 1] = s.z; p[k + 2] = 0.3; if (s.slot + 1 > top) top = s.slot + 1; }
    // (slots no one holds now are asked about a harmless far corner)
    for (const sl of this.freeSlots) if (sl < top) { const k = (sl + 1) * 4; p[k] = 1; p[k + 1] = 1; p[k + 2] = 0; }
    for (const sl of this.houseSlots) if (sl < top) { const k = (sl + 1) * 4; p[k] = 1; p[k + 1] = 1; p[k + 2] = 0; }
    for (const sl of this.shotSlots) if (sl < top) { const k = (sl + 1) * 4; p[k] = 1; p[k + 1] = 1; p[k + 2] = 0; }
    sim.folkN = Math.min(top, FOLK_POINTS);
    this._seq = sim.folkSeq;
  }

  // ---- a house: burns with the fire round it, breaks under a crush, a slam, a storm, a strike or a hard gather, is mended by time
  // turned back; while it stands its people can hide in it
  _house(h, dt, ctx) {
    const a = this._answer(h, ctx.sim), d = ctx.sim.folkData, wasDamage = h.damage;
    if (a >= 0) {
      const fire = d[a + 3], temp = d[a + 4], wind = hyp(d[a + 6], d[a + 7]), g = d[a + 8], chr = d[a + 12], flat = d[a + 13], shock = hyp(d[a + 16], d[a + 17]), fuel = d[a + 19];
      h.fire += (clamp(fire * 1.6, 0, 1) - h.fire) * Math.min(1, dt * 3);
      h.char = Math.max(h.char * 0.999, chr);
      if (h.char > 0.55 && fuel < 0.35 && HOUSE[h.style].fuel > 0) h.burnt = Math.max(h.burnt, h.char);
      // a house burning hard sags as it goes (the roof falls in after some ten seconds of it), and falls once its
      // timber is spent
      if (h.char > 0.6 && h.fire > 0.5 && HOUSE[h.style].fuel > 0) h.damage = Math.min(0.62, h.damage + h.fire * dt * 0.06);
      if (h.burnt > 0.5) h.damage = Math.max(h.damage, 0.55 + 0.45 * smoothstep(0.5, 0.9, h.burnt));
      if (flat > 0.3 || g > 2.2) h.damage = Math.max(h.damage, clamp(Math.max(flat, (g - 2.2) / 2) * 1.3, 0, 1));
      if (wind > 42) h.damage = Math.min(1, h.damage + (wind - 42) / 30 * dt);
      // a hard sideways pull of gravity (a gather, the black hole) drags it apart: at a gather's first full strength
      // (34 m/s2) it creaks and loses a little over many seconds; one held to the full (75) has it down in three
      { const pull = hyp(d[a + 9], d[a + 11]); if (pull > 30) h.damage = Math.min(1, h.damage + (pull - 30) / 45 * dt * 0.35); }
      if (shock > 0.45) h.damage = Math.min(1, h.damage + (shock - 0.45) * 1.2 * dt * 6);
      if (temp > 2) h.ice = Math.max(0, h.ice - dt * 0.05 * (1 + temp / 10));
      h.snowRoof = this.place.snow ? clamp(h.snowRoof + (temp > 3 ? -dt * 0.2 : dt * 0.02), 0, 1) : clamp(d[a + 18] * 4, 0, 1);
    }
    for (let k = 0; k < this._nEv; k++) {
      const e = this._evs[k], dd = hyp(e.x - h.x, e.z - h.z);
      if (e.strike && dd < h.rad + e.r * 0.5) h.damage = Math.min(1, h.damage + 0.2 * Math.max(1, e.r / 6));
    }
    // (glazed where the simulation's ice grows at the house: the ice power over it, at whatever size)
    if (a >= 0) { const iceH = d[a + 2]; if (iceH > 0.03 && iceH > (h.iceWas || 0) + 0.0004) h.ice = Math.min(1, h.ice + dt * 1.5); h.iceWas = iceH; }
    // time turned back over it: it stands again
    const tm = ctx.powers.timeAt(h.x, h.z);
    if (tm.rewind > 0.05) { const k = Math.max(tm.rewind, tm.back || 0) * dt * 0.4; h.damage = Math.max(0, h.damage - k); h.burnt = Math.max(0, h.burnt - k); h.char = Math.min(h.char, h.burnt); }
    // Bloom's Revive over it: it mends as under rewind, whole in some four seconds (see REVIVE); the fire in it goes out
    else if (!h.cut && (h.damage > 0 || h.burnt > 0 || h.fire > 0)) {
      const rv = ctx.powers.reviveAt ? ctx.powers.reviveAt(h.x, h.z) : 0;
      if (rv > 0) { const k = rv * dt * REVIVE.house; h.damage = Math.max(0, h.damage - k); h.burnt = Math.max(0, h.burnt - k); h.char = Math.min(h.char, h.burnt); h.fire = Math.max(0, h.fire - dt * 2); }
    }
    // what befalls a house frightens its village, and angers it when it holds the player to blame
    // (a fire is the player's only if the village already held them to blame when it caught: one that started
    // before anyone knew does not become theirs as it goes on burning)
    // (out only once it has been below a tenth for a second and a half: a fire that flickers is the same fire; and a
    // fire that spread from a neighbour's unblamed one is unblamed too)
    if (h.fire > 0.3) h.outT = 0; else if (h.fire < 0.1) h.outT = (h.outT || 0) + dt;
    const caught = h.fire > 0.3 && !h.lit, burning = h.lit && !caught;
    if (caught) {
      h.lit = true; h.blamed = this._villageBlames(h.v, h.x, h.z);
      if (h.blamed) for (const o of h.v.houses) if (o !== h && o.lit && !o.blamed && hyp(o.x - h.x, o.z - h.z) < o.rad + h.rad + 12) { h.blamed = false; break; }
    } else if (h.lit && h.outT > 1.5) { h.lit = false; h.blamed = false; }
    if (h.damage > wasDamage + 0.02 || caught) {
      h.v.fear = 30; h.v.fx = h.x; h.v.fz = h.z; h.v.shelter = false;
      // (burning on: as the fire was judged; a fresh blow to it from an aimed power this frame is judged now)
      let blow = false;
      if (burning) for (let k = 0; k < this._nEv; k++) { const e = this._evs[k]; if (e.harm > 0 && !e.bolt && e.kind !== 2 && hyp(e.x - h.x, e.z - h.z) < e.r + h.rad) { blow = true; break; } }
      if (burning && !blow ? h.blamed : this._villageBlames(h.v, h.x, h.z)) h.v.angry = 45;
    }
  }

  // ---- a creature
  // Those close to the player go with them through a bend of space (the owner on build 933: "let them be able to come
  // with me through the space portals I make if there close enough not if there just in the circle"): within
  // CARRY.near m of the player (and CARRY.tall of their height), each is carried as far as the bend carried the
  // player this frame (Player.bentX, bentZ), and keeps its place beside them. Walking about in a bend's lane, one far
  // from the player is not carried by it (_go: only what flies through the air is).
  _carry(player) {
    const bx = player.bentX || 0, bz = player.bentZ || 0;
    if (bx * bx + bz * bz < 1e-4) return;
    const ox = player.x - bx, oz = player.z - bz, n2 = CARRY.near * CARRY.near;
    for (const c of this.creatures) {
      if (c.gone || c.hidden || c.inside || c.crowd) continue;
      const dx = c.x - ox, dz = c.z - oz;
      if (dx * dx + dz * dz > n2 || Math.abs(c.y - player.y) > CARRY.tall) continue;
      c.x += bx; c.z += bz;
      if (!c.air) c.y = this._ground(c, c.x, c.z);
      if (c.climb) c.climb = null;
    }
  }
  // A move (mx, mz) of a creature or a thrown thing, as the Space power's bends carry it (Powers.bendMove): through a
  // fold a deer runs ten strides in one, an arrow crosses a stretch at a crawl.
  _go(o, mx, mz, bent = true) {
    const p = this._pw;
    if (bent && p && p.bends && p.bends.length) { p.bendMove(o.x, o.z, mx, mz, BM); mx = BM[0]; mz = BM[1]; }
    o.x += mx; o.z += mz;
  }
  _creature(c, dt0, ctx) {
    const { player, powers, sim } = ctx, K = c.K, map = this.map;
    // time where it is: slow, fast, stopped (stopped: nothing about it moves, not even its fall)
    // (at the land's own pace at most, RUSH.sim: until round 3 at most 8 times, beside a fire running 12 times)
    const tm = powers.timeAt(c.x, c.z); c.slow = clamp(tm.scale, 0, RUSH.sim);
    const dt = dt0 * c.slow;
    if (c.hidden) { this._hidden(c, dt0, player); return; }
    c.hurt = Math.max(0, c.hurt - dt0 * 2.5);
    if (dt < 1e-4) { c.speed = 0; return; }
    // Bloom's Revive, or time turned back, over it: it is healed and stands (see REVIVE)
    if (powers.reviveAt) { const rv = powers.reviveAt(c.x, c.z); if (rv > 0) this._mend(c, rv, dt0); }
    // ---- what the simulation says is here
    const a = this._answer(c, sim), d = sim.folkData;
    let depth = 0, fire = 0, temp = 10, ice = 0, wx = 0, wz = 0, g = 1, px = 0, py = 0, pz = 0, flat = 0, fx = 0, fz = 0, sx = 0, sz = 0, snow = 0;
    if (a >= 0) {
      depth = d[a + 1]; ice = d[a + 2]; fire = d[a + 3]; temp = d[a + 4]; wx = d[a + 6]; wz = d[a + 7]; g = d[a + 8]; px = d[a + 9]; py = d[a + 10]; pz = d[a + 11];
      flat = d[a + 13]; fx = d[a + 14]; fz = d[a + 15]; sx = d[a + 16]; sz = d[a + 17]; snow = d[a + 18];
      // the surface as it is now (sand blown, a crater): the map's look-up is coarse there
      c.fix += ((d[a] - map.solidAt(c.qx, c.qz)) - c.fix) * 0.3;
    }
    // (the water it stands in, as `swim` below takes it: 0 where the simulation has no answer for it; a bolt into the
    // water reaches a wader, WET_BOLT)
    c.depth = depth;
    const ground = this._ground(c, c.x, c.z), surface = ground + (depth > 0.02 ? depth : 0);
    const wind = hyp(wx, wz), shock = hyp(sx, sz);
    // ---- fire, water and ice on the body
    // (set alight: whether the player is to blame for it is judged now, not again while it burns on)
    if (fire > 0.22 || temp > 75) { if (c.heat < 0.5) { c.burnBlamed = this._blamesFire(c) && !this._unblamedFireNear(c); this._hurt(c, 0.05, true); } c.heat = Math.max(c.heat, 1); }
    if (depth > 0.3 || c.wet > 0.6) { c.heat = Math.max(0, c.heat - dt * 3); }
    if (c.heat > 0) { c.heat = Math.max(0, c.heat - dt * 0.07); c.char = Math.min(1, c.char + dt * 0.12); this._hurt(c, dt * 0.07, false, true); }
    c.wet = depth > 0.2 ? 1 : Math.max(0, c.wet - dt * 0.03);
    // (frozen where ice grows round it (the simulation's ice at its spot rising: the ice power over it, at whatever
    // size; a frost too light to make ice does not hold it), or in deep cold; not by walking on a frozen lake or a
    // glacier, whose ice does not grow)
    if (a >= 0) { if (ice > c.iceWas + 0.0004) c.iceGrowT = 1.2; else c.iceGrowT = Math.max(0, c.iceGrowT - dt0); c.iceWas = ice; }
    const iced = temp < -28 || (ice > 0.03 && c.iceGrowT > 0);
    // (over a second and a half or so: the frost creeps up them, as it spreads over the land)
    if (iced) { c.frozen = Math.min(1, c.frozen + dt * 0.7); if (c.frozen >= 0.45 && c.state !== 'frozen') { c.action = 0; c.state = 'frozen'; } }
    else if (c.frozen > 0) c.frozen = Math.max(0, c.frozen - dt * (temp > 15 ? 0.3 : 0.07) - c.heat * dt);
    // ---- the black hole: drawn in, and gone
    if (this._hole) { const h = this._hole, dd = hyp(h.x - c.x, h.z - c.z); if (dd < 3 + 2 * h.pull) { this._swallowed(c); return; } }
    // ---- a portal takes it through
    // (one that crosses a doorway from its front, inside the oval, walking, thrown or flying, comes out of the other's
    // front, turned as the pair turns, going on as it went; it keeps its side of each doorway, started afresh when new
    // doorways are made: two numbers on it, no garbage)
    if (powers.portalSide && powers.portals[7] > 0) {
      if (c.pgen !== powers.portalGen) { c.pgen = powers.portalGen; c.ps0 = NaN; c.ps1 = NaN; }
      for (let k = 0; k < 2; k++) {
        const s1 = powers.portalSide(k, c.x, c.z), s0 = k ? c.ps1 : c.ps0;
        if (k) c.ps1 = s1; else c.ps0 = s1;
        if (!powers.portalCross(k, s0, s1, c.x, c.y + 0.8, c.z)) continue;
        const t = powers.portalCarry(k, c.x, c.y, c.z, c.vx || 0, c.vz || 0);
        c.x = t.x; c.z = t.z; c.y = Math.max(t.y, map.solidAt(c.x, c.z)); if (c.vx !== undefined) { c.vx = t.vx; c.vz = t.vz; }
        if (c.yaw !== undefined) c.yaw += t.turn;
        c.ps0 = powers.portalSide(0, c.x, c.z); c.ps1 = powers.portalSide(1, c.x, c.z);
        this._puzzle(c, 8);
        break;
      }
    }
    // ---- the player near it (what it makes of the powers: _react, before this)
    this._nearPlayer(c, player);
    this._touch(c, player);
    this._zap(c, powers, dt);
    // ---- thrown, knocked down, flattened
    const frozenHard = c.frozen > 0.6;
    if (!K.bird) {
      const lift = py - G * (g - 1);                                    // what holds it up beyond its weight
      if (!c.air && !frozenHard && (wind > K.knock * 1.5 || shock > 0.4 || lift > G * 0.55 || g < 0.3)) {
        // (a ring of force throws it more along the ground than up: SHOCK; the lighter for its size, the higher)
        const am = Math.min(G / (K.vt * K.vt * c.scale) / KA_MAN, SHOCK.most);
        c.air = true; c.vy = Math.max(c.vy, 2 + Math.max(0, lift) * 0.15 + shock * SHOCK.up * am); c.spin = (rnd() - 0.5) * 8; c.lipT = 0;
        this._alarm(c, c.x - wx, c.z - wz, 0.6);
      } else if (!c.air && (wind > K.knock || shock > 0.18) && c.state !== 'down') { this._knock(c, 0.08 + shock * 0.4); }
      if (flat > 0.35 || g > 2.4) { this._hurt(c, (Math.max(flat, (g - 2.4) / 2)) * dt * 3, true); if (c.state !== 'down') this._knock(c, 0.2); }
    }
    // ---- moving
    // (a monkey up a tree that is thrown, or knocked down, falls out of it)
    const up = c.climb && c.climb.mode !== 'to';
    if (up && (c.air || c.state === 'down' || c.heat > 0.3)) { c.climb = null; if (!c.air) { c.air = true; c.vy = 0; c.spin = (rnd() - 0.5) * 4; } }
    const f = this._fa;
    f.ground = ground; f.surface = surface; f.wx = wx; f.wz = wz; f.g = g; f.px = px; f.py = py; f.pz = pz; f.sx = sx; f.sz = sz; f.depth = depth;
    f.ice = ice; f.snow = snow; f.fx = fx; f.fz = fz;
    // (the ground's friction, for one that lands or lies: LAND, by the sand the map has here)
    f.mu = c.air || c.state === 'down' || c.dead ? groundMu(ice, snow, map.layers ? map._bilinear(map.layers, c.x, c.z, 4, 0) : 0, depth) : LAND.mu;
    // a bird killed in the air: it falls, lies a while, and is gone (DEAD)
    if (c.dead) { this._dead(c, dt, f); return; }
    if (c.climb && c.climb.mode !== 'to') {
      if (!frozenHard) climbStep(c, dt, this.map.solidAt(c.climb.x, c.climb.z), rnd); else c.climbSp = 0;
      this._keepOut(c);
      if (this._sw && this._sw.pushOut(c.x, c.z, c.y, 0.4 * c.scale)) { c.x += this._sw.push[0]; c.z += this._sw.push[1]; }
    } else {
      // (in quick time the step is cut in up to SUB.most, the houses kept out after each: one step of a body thrown at
      // 20 m/s under time x12 went 8 m, through a house)
      const n = dt > SUB.dt ? Math.min(SUB.most, Math.ceil(dt / SUB.dt)) : 1, h = dt / n;
      let want = null;
      for (let k = 0; k < n; k++) {
        const x0 = c.x, z0 = c.z;
        if (c.air) this._fly(c, h, f);
        else { if (!want) want = frozenHard ? STILL : this._think(c, dt, player, ground); this._walk(c, h, want, f); }
        this._keepOut(c, x0, z0);
        // (again after the house push, and for one in the air; on the floor it is already inside, a cheap no-op)
        if (this._sw && this._sw.pushOut(c.x, c.z, c.y, 0.4 * c.scale)) { c.x += this._sw.push[0]; c.z += this._sw.push[1]; }   // (inside a trench's walls)
        if (c.hidden || c.gone || (c.climb && c.climb.mode !== 'to')) break;
      }
    }
    // ---- the body's look
    const climbing = !!c.climb && c.climb.mode !== 'to';
    const sp = climbing ? c.climbSp || 0 : hyp(c.vx, c.vz); c.speed = ((c.air && !c.feet) || c.skid) && !K.bird ? 0 : sp;     // (skidding on its side it does not run; off a ledge on its feet it does)
    if (!frozenHard && !K.bird && !c.skid) c.phase += folkPhaseRate(c.kind, sp, c.scale) * dt;
    if (sp > 0.25 && !climbing && !c.air && c.state !== 'down' && !frozenHard && c.action !== 2) c.yaw = lerpA(c.yaw, yawTo(c.vx, c.vz), Math.min(1, dt * 6));
    // (lying while down; getting up, the body comes up off the ground over the action's course)
    const lying = c.state === 'down' ? (c.action === 5 ? 1 - smoothstep(0.15, 0.8, c.actionT) : 1) : 0;
    // (a person goes over like a felled tree: slowly at first, then fast)
    if (K.person && lying === 1 && c.tilt < 1) c.tilt = Math.min(1, c.tilt + dt * (0.9 + 2.6 * Math.sqrt(1 - Math.cos(c.tilt * 1.5708))));
    else c.tilt += (lying - c.tilt) * Math.min(1, dt * (lying ? 6 : 2));
    if (!K.person) {
      // an animal getting up rolls off its side onto its chest at once; thrown hard or out cold, it goes limp
      if (c.rise > 0) c.tilt = Math.max(0, c.tilt - dt * 5);
      const limp = c.air && !K.bird && (c.out > 0 || c.hp < K.hp * 0.35 || Math.abs(c.spin) > 3.5) ? 1 : 0;
      c.limp += (limp - c.limp) * Math.min(1, dt * 4);
      if (!K.bird) this._blendAct(c, dt);
    }
    if (!c.air) { c.tumble *= Math.exp(-dt * 6); c.spin = 0; }
    c.markT -= dt0;
    c.mark = c.state === 'down' && c.out > 0 ? 4 : c.state === 'hostile' ? 3 : c.state === 'flee' && c.markT > 0 ? 2 : c.state === 'confused' ? 1 : 0;
  }
  // A step of dt s on the ground: it goes the way it wants (want, m/s) with the grip of its feet, or, lying, slides as a
  // block; the wind, a current and a ring of force push it, a gather pulls; it is set on the ground where it ends up,
  // or leaves it where the ground falls away under it (LEDGE). f: what the simulation says is here (_creature).
  _walk(c, dt, want, f) {
    const K = c.K, depth = f.depth, y0 = c.y;
    if (c.state === 'down') {
      // (lying it has no grip of its own: drawn down a slope steeper than its friction, held on a gentler one, and
      // skidding to a stop after a hard landing, LAND; in deep water the slope is not felt)
      const sl = c.swim ? null : this._slope(c, c.x, c.z, c.y);
      c.skid = slide(c, dt, f.mu, sl ? sl[0] : 0, sl ? sl[1] : 0) > 0.3;
    } else {
      // ground under its feet: grip, less on ice; snow slows
      const grip = f.ice > 0.04 ? 1.5 : K.person ? 8 : BEAST[c.kind].accel, slow = 1 / (1 + f.snow * 1.5 + (depth > 0.3 ? depth * 1.5 : 0));
      c.skid = false; c.vx += (want[0] * slow - c.vx) * Math.min(1, grip * dt); c.vz += (want[1] * slow - c.vz) * Math.min(1, grip * dt);
    }
    // the wind, a current and a ring of force push it (the ring by its area for its weight, SHOCK); a gather pulls.
    // (lying, the wind's drag on it as in the air: a gale does not slide a man along the ground, a storm may)
    const ka = G / (K.vt * K.vt * c.scale), ring = SHOCK.push * Math.min(ka / KA_MAN, SHOCK.most), rx = f.wx - c.vx, rz = f.wz - c.vz;
    const push = c.state === 'down' ? ka * hyp(rx, rz) : smoothstep(K.knock * 0.4, K.knock, hyp(f.wx, f.wz)) * 0.5;
    c.vx += rx * push * dt + f.sx * ring * dt + f.px * dt; c.vz += rz * push * dt + f.sz * ring * dt + f.pz * dt;
    // (and, on its wet share, the water's wind-driven surface current: float.js surfaceDrift, the wind round's)
    if (depth > 0.15) { const cr = clamp(depth / 1.2, 0, 1) * 0.8, sd = surfaceDrift(f.wx, f.wz); c.vx += (f.fx + sd[0] - c.vx) * cr * dt; c.vz += (f.fz + sd[1] - c.vz) * cr * dt; }
    this._go(c, c.vx * dt, c.vz * dt, false);
    // inside a cleft's walls and short of its closed ends, BEFORE it is set on the ground at its new place: at its
    // old height (still down on the floor) the Sword's rescue holds it; snapped first, it stood on the rim
    if (this._sw && this._sw.pushOut(c.x, c.z, c.y, 0.4 * c.scale)) { c.x += this._sw.push[0]; c.z += this._sw.push[1]; }
    // standing in deep water it swims, its head above it
    // (one lying in the water floats as deep as its chest and a little more; until F3's review every body counted the
    // water deep from a swimmer's waist, and one lying drifting ashore dropped most of a metre onto the bed at once)
    // (frozen as it lay, it is held lying, and its water counted deep by that too: the review of F6)
    const lying = FLOATS && (c.state === 'down' || (c.state === 'frozen' && c.fE > 0 && !c.fSwim));
    const deep = lying ? depth > restDepth(FLOAT.chest * K.h * c.scale, false) + 0.05 : depth > K.h * 0.55 * c.scale;
    const under = this._ground(c, c.x, c.z);
    // (off a ledge: where it would be, following the ground as it did last step, against the ground now, LEDGE; walked
    // off the rim of a cut it falls in, LEDGE or not. One on its own feet does not run on up off a crest, its legs
    // hold it to the ground: it leaves only where the ground falls away below it)
    const feet = c.state !== 'down' && c.state !== 'frozen', line = feet ? Math.min(c.gvy, 0) : c.gvy, gap = y0 + line * dt - under;
    c.lipT += dt;
    const k = c.lipT < LEDGE.rearm ? 2 : 1, drop = feet ? Math.max(LEDGE.drop, K.h * c.scale) : LEDGE.drop;
    const lip = gap > k * (0.5 * G * dt * dt + LEDGE.bend * hyp(c.vx, c.vz) * dt) && gap > k * dt * Math.sqrt(2 * G * drop);
    const rim = under < c.y - 1 && under < this.map.solidAt(c.x, c.z) + c.fix - 0.5;
    if (!deep && !c.swim && (rim || lip)) {
      c.air = true; c.vy = clamp(line, -30, 8); c.lipT = 0; c.feet = feet && !rim;
    } else {
      if (deep && FLOATS && c.state !== 'frozen') {
        // (afloat: lifted as it displaces water, slowed by it, kicking if it can: game/float.js. Standing or treading
        // water its height is its extent; knocked down it lies, as deep as its chest. It goes no lower than the bed.
        // Frozen it is held by the ice, upright, where it was set before F3)
        const swimming = !lying, E = (swimming ? 1 : FLOAT.chest) * K.h * c.scale;
        const rest = f.surface - restDepth(E, swimming);
        FS.y = c.y - rest; FS.vy = c.fvy || 0;
        // (turning from upright to lying or back, it keeps its middle where it was: c.y is its lowest point, half its
        // extent below its middle. Scaling its offset from rest by the extents was right only at rest: one still under
        // as it stood up went metres down onto the bed. The bed holds it in floatStep)
        if (c.fE > 0 && c.fE !== E) { FS.y = c.y + 0.5 * (c.fE - E) - rest; }
        c.fE = E; c.fSwim = swimming;
        floatStep(FS, dt, E, swimming, under - rest);
        c.y = rest + FS.y; c.fvy = FS.vy;
        // (bobbing: the two that move fastest up or down are told to the fine window, F7: their rise times their
        // waterline's share of the waves they make (as float.js weighs its damping: all at rest, none wholly under or
        // out), and their waterplane's area: upright some 0.08 m2 for a grown body (a chest's section), lying its length
        // by a fifth of it)
        const bb = this._bobs, Hb = K.h * c.scale, sw = Math.min(Math.max(restDepth(E, swimming) - FS.y, 0), E) / E, sR = restDepth(E, swimming) / E;
        const wave = Math.min(1, sw * (1 - sw) / Math.max(sR * (1 - sR), 1e-4)), rise = FS.vy * wave;
        if (bb && Math.abs(rise) > 0.03) { const k = Math.abs(bb[2]) <= Math.abs(bb[6]) ? 0 : 4; if (Math.abs(rise) > Math.abs(bb[k + 2])) { bb[k] = c.x; bb[k + 1] = c.z; bb[k + 2] = rise; bb[k + 3] = swimming ? 0.08 * (Hb / 1.7) * (Hb / 1.7) : 0.2 * Hb * Hb; } }
      } else if (deep && FLOATS && c.state === 'frozen' && c.fE > 0 && !c.fSwim) {
        // (frozen as it lay in the water, it is held where it lies: until the review it took a swimmer's place, 0.2 to
        // 0.6 m lower)
        c.fvy = 0;
      } else { c.y = deep ? f.surface - K.h * 0.55 * c.scale : under; c.fvy = 0; c.fE = 0; }
      c.gvy = deep ? 0 : clamp((c.y - y0) / dt, -30, 8);
    }
    c.swim = deep;
  }
  // The ground's rise per metre under a body at (x, z), whose ground there is h0: along x and z, from four taps 1.5 m
  // round it, each side's own (the less steep of the two, none where they disagree: at a cliff's foot or lip, or a cut's
  // wall, the ground it lies on, not the face beside it). In SL.
  _slope(c, x, z, h0) {
    const e = LEDGE.tap;
    const xp = this._ground(c, x + e, z) - h0, xm = h0 - this._ground(c, x - e, z), zp = this._ground(c, x, z + e) - h0, zm = h0 - this._ground(c, x, z - e);
    SL[0] = (xp * xm <= 0 ? 0 : Math.abs(xp) < Math.abs(xm) ? xp : xm) / e;
    SL[1] = (zp * zm <= 0 ? 0 : Math.abs(zp) < Math.abs(zm) ? zp : zm) / e;
    return SL;
  }
  // A bird killed in the air (DEAD): it falls as a body does (_fly: its weight, the air's drag), comes down where it
  // falls and lies there on its side DEAD.lie s, then is gone (remembered for Revive). Revived while it lies, it flies
  // off again.
  _die(c) {
    c.dead = true; c.bmode = 'dead'; c.state = 'down'; c.out = Math.max(c.out, 999); c.t = c.out; c.lieT = DEAD.lie; c.action = 0;
    c.spin = (rnd() - 0.5) * 6; c.glide = 1; c.flare = 0; c.lipT = 0;
  }
  _dead(c, dt, f) {
    if (c.hp > 0) { c.dead = false; c.bmode = 'up'; c.air = true; c.out = 0; c.state = 'calm'; c.t = 0; c.tilt = 0; c.tumble = 0; return; }
    if (c.air) { this._fly(c, dt, f); this._keepOut(c); }
    else {
      slide(c, dt, f.mu); this._go(c, c.vx * dt, c.vz * dt, false);
      c.y = f.depth > 0.05 ? this._ground(c, c.x, c.z) + f.depth - c.K.h * 0.3 * c.scale : this._ground(c, c.x, c.z);
      c.lieT -= dt; if (c.lieT <= 0) { c.gone = true; this._lose(c); }
      c.tumble *= Math.exp(-dt * 6); c.spin = 0;
    }
    c.speed = 0; c.glide = 1; c.flare = 0;
    c.tilt += ((c.air ? 0 : 1) - c.tilt) * Math.min(1, dt * 6);
    c.mark = 0;
  }

  // hidden in a house: comes out when the danger has passed, or at once if the house burns or falls
  // (the armed, and the brave, come out to fight when their village is angry and the player comes near)
  _hidden(c, dt, player) {
    const h = c.inside; c.t -= dt;
    const bad = !h || h.damage > 0.5 || h.fire > 0.3;
    const fight = (c.K.armed || c.brave) && c.village && c.village.angry > 0 && c.village.seesT < BLAME.lost && hyp(player.x - c.x, player.z - c.z) < 60;
    if (fight) { c.hidden = false; c.inside = null; if (h) { const a = Math.atan2(player.z - h.z, player.x - h.x); c.x = h.x + Math.cos(a) * (h.rad + 1); c.z = h.z + Math.sin(a) * (h.rad + 1); c.y = this.map.solidAt(c.x, c.z); } c.since = this._seq; c.state = 'calm'; this._anger(c, 20); return; }
    if (bad || (c.t <= 0 && (!c.village || c.village.fear <= 0))) {
      c.hidden = false; c.inside = null;
      if (h) { const a = rnd() * 6.283; c.x = h.x + Math.cos(a) * (h.rad + 1); c.z = h.z + Math.sin(a) * (h.rad + 1); c.y = this.map.solidAt(c.x, c.z); }
      c.since = this._seq;
      if (bad) { if (h && h.fire > 0.3) { if (c.heat < 0.5) c.burnBlamed = !!h.blamed; c.heat = 1; } this._alarm(c, h ? h.x : c.x, h ? h.z : c.z, 1); } else { c.state = 'calm'; c.t = 2; }
    }
  }

  // The player near it, as far as it perceives them: the shy move off, a herd stares, hunters come at them; and
  // the armed (and the brave) of a village that is angry at the player turn on them
  _nearPlayer(c, player) {
    const K = c.K, aware = c.eye > 0, v = c.village;
    const pd = hyp(player.x - c.x, player.z - c.z), onFoot = !player.flying || player.y - this.map.solidAt(player.x, player.z) < 3;
    if (aware && (c.state === 'calm' || c.state === 'confused')) {
      if (K.shy && pd < K.shy && onFoot) { this._alarm(c, player.x, player.z, 0.5); if (c.herd) c.herd.scared = 6; }
      else if (!K.person && BEAST[c.kind].alert && c.state === 'calm' && c.alert <= 0 && hyp(pd, (player.y - c.y) * 0.6) < K.shy * BEAST[c.kind].alert) {
        // someone coming (or flying low over): it stops and stares, and so in turn does its herd
        c.alert = 2 + rnd() * 2; c.ax = player.x; c.az = player.z;
        if (c.herd) { c.herd.alertT = 4; c.herd.ax = player.x; c.herd.az = player.z; }
      }
      if (K.hunter && pd < K.hunter && onFoot) this._anger(c, 20);
    }
    // a village angry at the player: its armed (and its brave) fight, while they or their people have the player
    // in sight or hearing; the rest keep running
    if (v && v.angry > 0 && (K.armed || c.brave) && c.state !== 'down' && c.state !== 'frozen' && pd < 110 && (c.sawT < BLAME.lost || v.seesT < BLAME.memory)) this._anger(c, 20);
    // a herd that bolts bolts together
    if (c.herd && c.herd.scared > 0 && c.state === 'calm') this._alarm(c, c.herd.tx ?? c.herd.x * 2 - c.herd.gx, c.herd.tz ?? c.herd.z * 2 - c.herd.gz, 0.5);
  }
  // The player's body against it (the owner on build 933: "make it so my phsycibody interacts with the animals and
  // people through touch so if I run into them they'll get pushed based on my speed"). Overlapping the player's body
  // (TOUCH.body m round them, TOUCH.tall high) it is put out of it at once; coming at it faster than TOUCH.nudge m/s
  // the player gives it that much of their speed again, less as it is heavier (its heft: the wind that knocks it
  // down, against a villager's): a stagger at a walk, knocked off its feet at a run, thrown at a sprint or in flight
  // (hurt a little past TOUCH.hurt m/s). It is shoved along too by the player's own way.
  // Ball lightning (powers.js ORB) kills nothing: what is within its reach is stunned. It drops where it stands (out
  // of the air, out of a tree), and lies twitching while the ball stays near and ORB.stunS s after; its body crackles
  // (c.zap, drawn). The ball's next arc may leap to it (powers.orb.near, read once and dropped).
  _zap(c, powers, dt) {
    if (c.zap > 0) { c.zap = Math.max(0, c.zap - dt / ORB.stunS); if (c.state === 'down' && c.zap > 0.2) c.yaw += (rnd() - 0.5) * 0.12; }
    const o = powers.orb; if (!o || !o.on || c.state === 'frozen') return;
    const dx = c.x - o.x, dz = c.z - o.z, dy = c.y + 0.8 - o.y;
    if (dx * dx + dz * dz + dy * dy > ORB.stun * ORB.stun) return;
    if (c.state !== 'down') this._knock(c, 0);
    if (c.action === 5) { c.action = 0; c.actionT = 0; }
    c.t = Math.max(c.t, ORB.stunS); c.zap = 1; c.climb = null;
    if (!c.air && (c.K.bird || c.y > this.map.solidAt(c.x, c.z) + 1)) { c.air = true; c.vy = 0; }
    if (!o.near || rnd() < 0.15) { const n = o.nearAt; n.x = c.x; n.y = c.y + 0.9; n.z = c.z; o.near = n; }
  }
  _touch(c, player) {
    const K = c.K;
    if (c.gone || c.hidden || c.inside || (K.bird && c.air)) return;
    const rad = (K.person ? 0.3 : clamp(0.42 * K.h, 0.25, 1.1)) * c.scale, R = rad + TOUCH.body;
    const dx = c.x - player.x, dz = c.z - player.z;
    if (dx > R || dx < -R || dz > R || dz < -R) return;
    const d = hyp(dx, dz);
    if (d >= R || player.y > c.y + K.h * c.scale || player.y + TOUCH.tall < c.y) return;
    const pvx = player.vx || 0, pvz = player.vz || 0, ps = hyp(pvx, pvz);
    // (straight on, it goes the way the player was going; else away from the player's middle)
    const nx = d > 0.05 ? dx / d : ps > 0.1 ? pvx / ps : 1, nz = d > 0.05 ? dz / d : ps > 0.1 ? pvz / ps : 0;
    const out = R - d; this._go(c, nx * out, nz * out, false);
    const vin = pvx * nx + pvz * nz;
    if (vin <= TOUCH.nudge || c.air) return;
    const heft = clamp(K.knock / 20, 0.5, 2.5), hit = (vin - TOUCH.nudge) / heft;
    c.vx = nx * hit * 1.15 + pvx * 0.25 / heft; c.vz = nz * hit * 1.15 + pvz * 0.25 / heft;
    c.air = true; c.vy = Math.max(c.vy, 0.6 + hit * TOUCH.up); c.spin = (rnd() - 0.5) * hit * 1.2;
    if (c.climb) c.climb = null;
    if (hit > TOUCH.hurt) this._hurt(c, (hit - TOUCH.hurt) * 0.04, true);
    if (hit > TOUCH.knock && c.state !== 'down') this._knock(c, 0);
    else if (!K.person) this._alarm(c, player.x, player.z, 0.6);
  }
  _alarm(c, x, z, how) {
    if (c.state === 'down' || c.state === 'frozen' || c.state === 'hostile') return;
    c.threatX = x; c.threatZ = z;
    if (c.state !== 'flee') {
      c.markT = 3; c.hid = false;
      // an animal starts: a horse or a bear rears, a deer springs up, the rest fling up their heads, then they run
      if (!c.K.person && !c.K.bird && c.kind !== RABBIT && c.rise <= 0 && how >= 0.5) { const b = BEAST[c.kind]; c.startle = b.startle === 'rear' ? 1.1 : b.startle === 'spring' ? 0.75 : 0.45; c.startleOf = c.startle; }
      if (c.herd && !c.herd.scared) { c.herd.tx = x; c.herd.tz = z; }
    }
    c.alert = 0;
    c.state = 'flee'; c.t = Math.max(c.t, 6 + 6 * how + rnd() * 4); c.action = c.K.person ? 1 : c.startle > 0 ? 3 : 0;
  }
  _puzzle(c, secs) {
    if (c.state === 'down' || c.state === 'frozen' || c.state === 'hostile' || c.state === 'flee') return;
    c.state = 'confused'; c.t = secs; c.action = 4; c.actionT = 0;
  }
  _anger(c, secs) {
    if (c.state === 'down' || c.state === 'frozen') return;
    // (a village that fights the player knows what they are: the fighters cry it out; it says so first, then that they
    // fight; and it holds what was done against them from now on: no more waving)
    const v = c.village;
    if (c.K.person && v && v.on) { const st = this.state.get(v.id); if (!v.knows) this._villageKnows(v, st); v.wronged = true; if (st) st.wronged = true; }
    if (c.state !== 'hostile') { c.markT = 3; c.cool = Math.min(c.cool, 0.8 + rnd()); c.action = 0; if (!this.seen.fight && c.K.person) { this.seen.fight = true; this._say('The villagers are fighting back!'); } }
    c.state = 'hostile'; c.t = Math.max(c.t, secs);
  }
  _knock(c, hurt) {
    this._hurt(c, hurt, true);
    if (c.state === 'down') { if (c.action === 5) { c.action = 0; c.actionT = 0; c.t = 1.5 + rnd() * 2; } return; }
    c.state = 'down'; c.t = 1.5 + rnd() * 2; c.action = 0;
    c.downBlamed = c.downBlamed || (hurt > 0 && this._blames(c));
  }
  // burning: the hurt of a fire it is burning in (blamed as it was when it caught: c.burnBlamed); own: a hurt the player
  // is not to blame for at all (a villager's own shot gone astray)
  _hurt(c, amount, flash, burning = false, own = false) {
    if (amount <= 0) return;
    c.hp -= amount; if (flash) c.hurt = 1;
    // its village is afraid; it is angry at the player, and a fighter turns on them, only when the player is held
    // to blame (_blames): else even a fighter runs from what hurt it
    const v = c.village, blame = own ? false : burning ? c.burnBlamed && this._blames(c) : this._blames(c);
    if (v) { v.fear = 30; v.shelter = false; if (!own && (c.K.person ? blame : burning ? c.burnBlamed && this._villageBlames(v, c.x, c.z) : this._villageBlames(v, c.x, c.z))) v.angry = Math.max(v.angry, 40); }
    if (blame && (c.K.react === 'fight' || c.K.react === 'charge' || c.brave)) { if (c.state !== 'down') this._anger(c, c.K.react === 'charge' ? 6 : 30); }
    else if (c.state !== 'down') this._alarm(c, c.threatX, c.threatZ, 1);
    if (c.hp <= 0 && c.out <= 0) { c.out = 25 + rnd() * 15; c.state = 'down'; c.t = c.out; c.action = 0; }
    // (down or out: whether it holds the player to blame when it gets up is judged now, at the harm)
    if (c.state === 'down' || c.out > 0) c.downBlamed = c.downBlamed || blame;
  }
  _swallowed(c) {
    c.gone = true;
    if (c.village && !c.stock) { const st = this.state.get(c.village.id); if (st && st.pop > 0) st.pop--; }
    this._lose(c);
  }
  // ---- Revive (Bloom's third ability, game/powers.js REVIVE; and time turned back)
  // One being revived: its burns, frost and hurt go, and one knocked out stands within REVIVE.wake s. Its village's
  // anger at what was done falls (it forgives what is mended; the wrong it was done it still remembers).
  _mend(c, rv, dt) {
    const K = c.K, was = c.hp;
    c.heat = 0; c.char = Math.max(0, c.char - dt * 0.8); c.frozen = Math.max(0, c.frozen - dt * 0.8);
    c.hp = Math.min(K.hp, c.hp + K.hp * REVIVE.heal * rv * dt);
    if (c.out > 0) { c.out = Math.min(c.out, REVIVE.wake); c.t = Math.min(c.t, REVIVE.wake); c.downBlamed = false; c.revived = true; }
    else if (c.state === 'down') c.t = Math.min(c.t, REVIVE.wake);
    if (c.hp > was && c.village && c.village.angry > 0) c.village.angry = Math.max(0, c.village.angry - 4 * dt);
  }
  // What was taken out of the world (swallowed by the black hole, cut by the Sword, lost in a rift, a bird that fell) is
  // remembered, the last REVIVE.lost of them, in the world's metres: what it was, its village, herd and home
  _lose(c) {
    const L = this.lost || (this.lost = []), [ox, oz] = this.origin;
    let e;
    if (L.length < REVIVE.lost) { e = {}; L.push(e); } else { e = L[this._lostHead | 0]; this._lostHead = ((this._lostHead | 0) + 1) % REVIVE.lost; }
    e.on = true; e.id = this._lostSeq = (this._lostSeq | 0) + 1; e.kind = c.kind; e.v = c.village || null; e.herd = c.herd || null; e.stock = !!c.stock; e.brave = !!c.brave;
    e.home = c.home || null; e.wx = c.x + ox; e.wz = c.z + oz;
    c.lostId = e.id;
  }
  // One of the lost stands again at (x, z) (window m): back in its village and its herd, if they are still about.
  // id: its record (the halves of one the Sword cut carry it); kind: what it was, if its record has gone.
  revive(id, x, z, kind) {
    let e = null; if (this.lost && id > 0) for (const q of this.lost) if (q.on && q.id === id) { e = q; break; }
    if (e) e.on = false;
    const v = e && e.v && e.v.on ? e.v : null, herd = e && e.herd && this.herds.includes(e.herd) ? e.herd : null;
    const c = this._spawn(e ? e.kind : kind, x, z, { village: v, herd, stock: e ? e.stock : false, brave: e ? e.brave : false });
    if (!c) return null;
    if (v) { v.people.push(c); c.knows = v.knows; c.home = e.home && v.houses.includes(e.home) ? e.home : null; }
    if (herd) herd.members.push(c);
    c.state = 'confused'; c.t = 2 + Math.random() * 1.5; c.revived = true;
    this.revivedN = (this.revivedN | 0) + 1;
    return c;
  }
  // While Bloom's Revive is held, the lost come back, one every REVIVE.every s: the nearest of them to it (within its
  // area and REVIVE.reach m beyond), at its own spot if that is inside the area, else at the area's edge nearest it,
  // walking in. One whose body the Sword left lying comes back by its halves instead (game/folkcut.js), and one whose
  // village is away waits until it is about again.
  _reviveLost(ctx, dt) {
    const L = this.lost; if (!L || !L.length || !ctx.powers.reviveSpot) return;
    const s = ctx.powers.reviveSpot(); if (!s) { this._lostT = 0; return; }
    this._lostT = (this._lostT || 0) - dt; if (this._lostT > 0) return;
    this._lostT = REVIVE.every;
    const [ox, oz] = this.origin;
    let best = null, bd = Infinity;
    for (const e of L) {
      if (!e.on || (e.v && !e.v.on)) continue;
      const d = hyp(e.wx - ox - s.x, e.wz - oz - s.z);
      if (d > s.r + REVIVE.reach || d >= bd || this._cut.hasBody(e.id)) continue;
      best = e; bd = d;
    }
    if (!best) return;
    let x = best.wx - ox, z = best.wz - oz;
    if (bd > s.r * 0.9) { const k = s.r * 0.9 / bd; x = s.x + (x - s.x) * k; z = s.z + (z - s.z) * k; }
    const c = this.revive(best.id, x, z, best.kind);
    if (c && !c.K.bird) { c.gx = s.x; c.gz = s.z; }
  }

  // In the air: thrown by a storm, carried by a lift, falling. It tumbles; landing hard hurts.
  _fly(c, dt, f) {
    const K = c.K;
    if (K.bird && !c.dead) { this._bird(c, dt, f); return; }
    // caught in a whirl's funnel: carried round it and up it (WHIRL_HOLD), a heavy beast less than a light one. Inside
    // it the funnel's own air bears it up (a share of its weight, the lighter the more), in place of the whirl's lift
    // at the foot, which threw it (that alone shot it straight up to the ceiling below, round nothing)
    const wf = funnelAir(this._whirls, c.x, c.z, c.y - f.ground, FW);
    const inF = wf[3] > 0.02 ? Math.min(wf[3], 1) : 0, light = clamp(WHIRL_HOLD.man / Math.max(K.knock, 1), 0.4, 1.6);
    const borne = Math.min(WHIRL_HOLD.bear * inF * light, 0.95);
    // a gather's pull, and a ring of force running past along the way it runs (SHOCK), by the body's area for its weight
    const ka = G / (K.vt * K.vt * c.scale), ring = SHOCK.push * Math.min(ka / KA_MAN, SHOCK.most);
    c.vx += (f.px + f.sx * ring) * dt;
    c.vz += (f.pz + f.sz * ring) * dt;
    c.vy += (-G * f.g * (1 - borne) + f.py * (1 - inF * WHIRL_HOLD.foot)) * dt;
    // the air's drag against the wind it is in (ka: its kind's, KINDS.vt), exact for the step: v / (1 + ka |v| dt) of
    // its way through the air, so no frame rate overshoots it (the player's own body, AIR_K, the same way)
    { const rx = c.vx - f.wx, rz = c.vz - f.wz, ry = c.vy, k = 1 / (1 + ka * hyp3(rx, ry, rz) * dt); c.vx = f.wx + rx * k; c.vy = ry * k; c.vz = f.wz + rz * k; }
    if (inF > 0) {
      const k = inF * light;
      c.vx += (wf[0] - c.vx) * Math.min(1, WHIRL_HOLD.side * k * dt); c.vz += (wf[1] - c.vz) * Math.min(1, WHIRL_HOLD.side * k * dt);
      c.vy += (wf[2] - c.vy) * Math.min(1, WHIRL_HOLD.up * k * dt);
      if (inF > 0.3 && Math.abs(c.spin) < 6) c.spin += 3 * dt * Math.sign(c.spin || 1);     // (and tumbles faster)
    }
    // (no higher than 45 m over the land: the lift's own ceiling is lower)
    if (c.y > f.ground + 45 && c.vy > 0) c.vy *= Math.exp(-dt * 3);
    this._go(c, c.vx * dt, c.vz * dt); c.y += c.vy * dt;
    // (one that went off a ledge on its own feet, LEDGE, does not tumble or flail: it bounds down)
    if (!c.feet || c.state === 'down') { c.tumble += c.spin * dt; c.spin += (rnd() - 0.5) * dt * 4; c.action = c.K.person ? 1 : 0; }
    const floor = this._ground(c, c.x, c.z), water = f.depth > 0.5 ? floor + f.depth : floor;
    if (c.y <= water) {
      const hit = -c.vy, feet = c.feet && c.state !== 'down' && c.state !== 'frozen';
      c.feet = false;
      if (f.depth > 0.5) {
        // (it splashes: the bigger and the faster, the more; a grown villager is 1, by how hard a wind must blow to throw it)
        if (this._spl) this._spl.add(c.x, c.z, hit, clamp(K.knock / WHIRL_HOLD.man, 0.3, 1.6) * c.scale);
        // (afloat, it goes on down as far as its speed and the water's drag take it: game/float.js; ?float=0 set it at
        // its waterline at once)
        if (FLOATS) { c.y = Math.max(c.y, water - K.h * c.scale); c.fvy = c.vy; } else c.y = water - K.h * 0.55 * c.scale;
        c.air = false; c.vy = 0; c.wet = 1; c.heat = 0; this._alarm(c, c.x - c.vx, c.z - c.vz, 1);
        c.vx *= 0.3; c.vz *= 0.3; return;
      }
      // on the land (LAND): the hit's friction, then a bounce if it was hard enough, else down (or on its feet). The hit
      // is its way into the ground along the ground's normal (_slope), the friction acts along the ground, the bounce
      // goes out along the normal: on a hillside a fall becomes a slide down it.
      const sl = this._slope(c, c.x, c.z, floor), nl = Math.sqrt(1 + sl[0] * sl[0] + sl[1] * sl[1]), nx = -sl[0] / nl, ny = 1 / nl, nz = -sl[1] / nl;
      const vn = c.vx * nx + c.vy * ny + c.vz * nz, into = Math.max(-vn, 0);
      // (one that went off a ledge on its own feet comes down on them, unless it fell as hard as knocks anyone down:
      // more than 7 m/s faster than it ran down the ground before it left (2.5 m below the way it was going; not its
      // run down a slope, nor into a rise: it runs up that). Its way along the level kept, its rise or fall the
      // ground's, no alarm; it runs on)
      if (feet && Math.min(c.gvy, 0) - c.vy <= 7) { c.y = floor; c.air = false; c.vy = 0; c.lipT = 0; c.gvy = clamp(c.vx * sl[0] + c.vz * sl[1], -30, 8); return; }
      let tx = c.vx - vn * nx, ty = c.vy - vn * ny, tz = c.vz - vn * nz;
      const h = hyp3(tx, ty, tz), mu = f.mu === undefined ? LAND.mu : f.mu;
      const cut = Math.min(h, LAND.grab * (mu / LAND.mu) * (1 + LAND.bounce) * into), k = h > 1e-6 ? (h - cut) / h : 0;
      tx *= k; ty *= k; tz *= k; c.y = floor;
      if (into > 7) this._knock(c, (into - 7) * 0.08);
      if (into * LAND.bounce > LAND.hop) { const b = into * LAND.bounce; c.vx = tx + nx * b; c.vy = ty + ny * b; c.vz = tz + nz * b; c.spin = c.spin * 0.7 + (rnd() - 0.5) * 3; return; }
      // (on the ground its way is along the level; its rise or fall along the ground is the ground's own)
      c.vx = tx; c.vz = tz; c.air = false; c.vy = 0; c.gvy = clamp(ty, -30, 8); c.lipT = 0;
      const along = hyp(tx, tz);
      if (along > LAND.feet && c.state !== 'down') this._knock(c, 0);
      if (c.state === 'down') c.skid = along > 0.4;
      else { this._alarm(c, c.threatX, c.threatZ, 0.5); c.vx *= 0.3; c.vz *= 0.3; c.gvy *= 0.3; }
    }
  }
  // A bird: it circles with its flock over the flock's ground, keeping a little apart from the others and flying the
  // way they fly, flapping to climb or catch up and gliding when it can (a vulture or a hawk soars most of the time);
  // now and then the flock comes down together to peck about on the ground, and goes up again together, at once
  // when frightened. c.glide (0 flapping .. 1 gliding) and c.flare (wings and tail spread to land, or beating hard
  // to get up) are for the drawing.
  _bird(c, dt, f) {
    const g = c.herd, scared = c.state === 'flee', ground = f.ground, above = c.y - ground;
    if (c.soar === undefined) { c.soar = this.place === PLACES.desert ? 0.75 : this.place === PLACES.snow ? 0.35 : 0.2 + 0.4 * (c.seed > 0.6 ? 1 : 0); c.bmode = 'fly'; c.peck = 0; }
    if (scared && c.bmode !== 'fly') c.bmode = 'up';
    if (c.bmode === 'fly' && g && g.perch && !scared) c.bmode = 'land';
    if ((c.bmode === 'land' || c.bmode === 'ground') && !(g && g.perch)) c.bmode = 'up';
    let flap = 0, flare = 0;
    if (c.bmode === 'fly') {
      const cx = g ? g.x : c.x, cz = g ? g.z : c.z;
      c.orbit += dt * (scared ? 0.5 : 0.22) * (c.seed > 0.5 ? 1 : -1);
      const r = c.orbitR * (scared ? 3 : 1), tx = cx + Math.cos(c.orbit) * r, tz = cz + Math.sin(c.orbit) * r;
      const ty = ground + (scared ? 70 : 28 + c.seed * 25);
      let ax = (tx - c.x) * 0.6 - c.vx * 0.8 + f.wx * 0.3, az = (tz - c.z) * 0.6 - c.vz * 0.8 + f.wz * 0.3;
      // the flock: apart from those too near, along with the way the rest fly
      if (g) {
        let mx = 0, mz = 0, n = 0;
        for (const o of g.members) {
          if (o === c || o.gone || o.bmode !== 'fly') continue;
          const dx = c.x - o.x, dy = c.y - o.y, dz = c.z - o.z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < 16 && d2 > 1e-4) { const d = Math.sqrt(d2), k = (4 - d) * 3; ax += dx / d * k; az += dz / d * k; c.vy += dy / d * k * dt; }
          if (d2 < 900) { mx += o.vx; mz += o.vz; n++; }
        }
        if (n) { ax += (mx / n - c.vx) * 0.5; az += (mz / n - c.vz) * 0.5; }
      }
      c.vx += ax * dt; c.vz += az * dt; c.vy += ((ty - c.y) * 0.8 - c.vy * 1.2 + f.py) * dt;
      if (f.wx * f.wx + f.wz * f.wz > 400) { c.vx += f.wx * dt; c.vz += f.wz * dt; }
      // flapping to climb or speed up; gliding while level or sinking
      flap = clamp(c.vy * 0.6 + 0.4 * Math.max(0, hyp(ax, az) - 2) / 4, 0, 1);
      if (scared) flap = Math.max(flap, 0.7);
    } else if (c.bmode === 'land') {
      // gliding in to its spot near the others, slowing, then wings spread and legs down to settle
      const sx = g.lx + c.fo[0] * 5, sz = g.lz + c.fo[1] * 5, dx = sx - c.x, dz = sz - c.z, d = hyp(dx, dz) || 1;
      const want = Math.min(9, 1 + d * 0.5), gy = this.map.solidAt(sx, sz);
      c.vx += (dx / d * want - c.vx) * Math.min(1, dt * 2); c.vz += (dz / d * want - c.vz) * Math.min(1, dt * 2);
      const vyWant = -clamp((c.y - gy) / Math.max(d / want, 0.6), 0, 6);
      c.vy += (vyWant - c.vy) * Math.min(1, dt * 3);
      flare = smoothstep(4, 0.5, above) * smoothstep(8, 2, d);
      if (above < 0.15 && d < 2.5) { c.bmode = 'ground'; c.vx = c.vz = c.vy = 0; c.peck = 0; }
    } else if (c.bmode === 'ground') {
      // pecking about, a hop now and then, looking up
      c.peck -= dt; c.actionT = (c.actionT + dt * 0.7) % 1;
      if (c.peck <= 0) {
        const w = rnd(); c.peck = 0.6 + rnd() * 2;
        if (w < 0.5) { c.action = 1; c.hop = 0; } else if (w < 0.75) { c.action = 0; c.hop = 0.45; c.yaw += (rnd() - 0.5) * 2.5; } else { c.action = 4; c.hop = 0; }
      }
      c.hop = Math.max(0, (c.hop || 0) - dt);
      const v = c.hop > 0 ? 0.9 : 0;
      c.vx = Math.sin(c.yaw) * v; c.vz = -Math.cos(c.yaw) * v; c.vy = 0;
      c.phase += dt * 2 * Math.PI * 3.5 * (v > 0 ? 1 : 0);
    } else {
      // up: beating hard, climbing away
      c.action = 0;
      c.vy += (4.5 - c.vy) * Math.min(1, dt * 4);
      const fwd = 6; c.vx += (Math.sin(c.yaw) * fwd - c.vx) * dt * 1.5; c.vz += (-Math.cos(c.yaw) * fwd - c.vz) * dt * 1.5;
      flap = 1; flare = -1 + smoothstep(2, 10, above);
      if (above > 10) c.bmode = 'fly';
    }
    this._go(c, c.vx * dt, c.vz * dt); c.y += c.vy * dt;
    if (c.bmode === 'ground') c.y = this.map.solidAt(c.x, c.z);
    else c.y = Math.max(this.map.solidAt(c.x, c.z) + (c.bmode === 'fly' ? 3 : 0), c.y);
    const sp = hyp(c.vx, c.vz); if (sp > 0.5 && c.bmode !== 'ground') c.yaw = lerpA(c.yaw, yawTo(c.vx, c.vz), Math.min(1, dt * 4));
    if (c.bmode !== 'ground') {
      // the wing beat: about three a second for a crow, slower for the big ones; held still while gliding
      const glide = c.bmode === 'fly' ? clamp(c.soar + 0.8 * (1 - flap) - 0.4, 0, 1) * (1 - flap * 0.8) : c.bmode === 'land' ? 1 - flare * 0.6 : 0;
      c.glide = (c.glide || 0) + (glide - (c.glide || 0)) * Math.min(1, dt * 2.5);
      c.phase += dt * 2 * Math.PI * (this.place === PLACES.desert ? 1.8 : 3.2) * (1.2 - c.glide) * (flap > 0.9 ? 1.25 : 1);
      if (c.bmode !== 'land') c.action = 0;
    } else c.glide = 0;
    c.flare = flare;
    if (c.state !== 'calm') { c.t -= dt; if (c.t <= 0) c.state = 'calm'; }
    // (killed, burnt or struck: it falls out of the sky, DEAD; until round 3 it was gone where it was)
    if (c.hp <= 0) this._die(c);
  }

  // What it wants to do now, as a velocity along the ground (m/s)
  _think(c, dt, player, ground) {
    const K = c.K; c.t -= dt; c.cool -= dt;
    if (c.plan && c.state !== 'calm') { c.plan = null; c.talking = false; }       // (anything that frightens them drops what they were about)
    const run = K.run * (c.heat > 0 ? 1.1 : 1) * (c.hp < 0.3 ? 0.6 : 1), walk = K.walk;
    const toward = (x, z, v) => { const dx = x - c.x, dz = z - c.z, d = hyp(dx, dz); return d < 0.3 ? [0, 0] : [dx / d * v, dz / d * v]; };
    if (c.state === 'down' || c.state === 'frozen') return this._still(c, dt);
    if (c.rise > 0) { c.rise = Math.max(0, c.rise - dt / 1.6); c.action = 0; return [0, 0]; }
    // on fire: runs about wildly, arms flailing
    if (c.heat > 0.3 && !K.bird) {
      c.action = K.person ? 1 : 0; c.actionT = (c.actionT + dt * 3) % 1;
      if (c.t <= 0) { c.t = 0.6 + rnd() * 0.8; c.gx = c.x + (rnd() - 0.5) * 30; c.gz = c.z + (rnd() - 0.5) * 30; }
      return toward(c.gx, c.gz, run);
    }
    if (!K.person && (c.state === 'calm' || c.state === 'flee')) return this._beast(c, dt, player, run, walk, toward);
    switch (c.state) {
      case 'flee': {
        c.action = K.person ? (c.markT > 0 ? 1 : 0) : 0; c.actionT = (c.actionT + dt * 3) % 1;
        if (c.t <= 0) { c.state = 'calm'; c.t = 2 + rnd() * 3; c.action = 0; c.cowered = false; c.chore = 0; return [0, 0]; }
        // people make for a house of theirs that stands away from the danger, and hide in it
        // (the danger all about them, a storm over the whole land: the nearest house, whichever way it lies)
        const onMe = c.village && (c.village.shelter || hyp(c.x - c.threatX, c.z - c.threatZ) < 2);
        if (K.person && c.village && !c.hid) {
          let best = null, bd = 60;
          for (const h of c.village.houses) {
            if (h.style === 4 || h.damage > 0.4 || h.fire > 0.2) continue;
            const dh = hyp(h.x - c.x, h.z - c.z), away = (h.x - c.x) * (c.x - c.threatX) + (h.z - c.z) * (c.z - c.threatZ);
            if (dh < bd && (onMe || away > -0.2 * dh * hyp(c.x - c.threatX, c.z - c.threatZ) || dh < 12)) { best = h; bd = dh; }
          }
          if (best) {
            if (bd < best.rad + 1.2) { c.hidden = true; c.inside = best; c.t = 14 + rnd() * 14; c.vx = c.vz = 0; return [0, 0]; }
            return toward(best.x, best.z, run);
          }
          c.hid = true;           // (none to hide in: run)
          // (nowhere to run from what is all about them: they crouch where they are)
          if (onMe && !c.cowered) { c.cowered = true; c.choreT = 4 + rnd() * 3; }
        }
        // the timid (and children), caught close with nowhere to hide, crouch where they are and cover their heads
        if (K.person && !K.armed && c.hid && !c.cowered && c.heat < 0.3 && (c.kind === CHILD || c.seed < 0.3) && hyp(c.x - c.threatX, c.z - c.threatZ) < 16) { c.cowered = true; c.choreT = 2.5 + rnd() * 2.5; }
        if (c.choreT > 0 && c.cowered) { c.choreT -= dt; c.action = c.choreT > 0 ? 3 : 1; if (c.choreT > 0) return [0, 0]; }
        // away from the danger, turning aside from water and the map's rim
        let ax = c.x - c.threatX, az = c.z - c.threatZ, al = hyp(ax, az) || 1; ax /= al; az /= al;
        for (let k = 0; k < 6; k++) {
          const tx = c.x + ax * 8, tz = c.z + az * 8;
          if (this.map.inside(tx, tz, 60) && this._water(tx, tz) < 0.3) break;
          const a = (k % 2 ? 1 : -1) * (k + 1) * 0.5, ca = Math.cos(a), sa = Math.sin(a); [ax, az] = [ax * ca - az * sa, ax * sa + az * ca];
        }
        return [ax * run, az * run];
      }
      case 'confused': {
        c.action = K.person ? 4 : 4; c.actionT = (c.actionT + dt * 0.5) % 1;
        c.look = Math.sin(c.t * 2.3 + c.seed * 6) * 0.9;
        if (c.t <= 0) { c.state = 'calm'; c.action = 0; c.look = 0; c.t = 1 + rnd() * 3; return [0, 0]; }
        // a few uncertain steps, now and then
        if (Math.sin(c.t * 1.3 + c.seed * 10) > 0.6) { const a = c.yaw + Math.sin(c.t * 0.7) * 2; return [Math.sin(a) * walk * 0.5, -Math.cos(a) * walk * 0.5]; }
        return [0, 0];
      }
      case 'hostile': return this._fight(c, dt, player, ground);
      default: break;
    }
    // ---- calm: people potter about their village; animals graze about their herd (or their village's pasture)
    c.look *= Math.exp(-dt * 2);
    // (a stranger walking up: people stop and turn to look at them, and some wave)
    if (K.person) {
      const pdx = player.x - c.x, pdz = player.z - c.z, pd2 = pdx * pdx + pdz * pdz;
      if (pd2 < 110 && !player.flying && c.eye > 0) {
        // (one who knows what the stranger is, of a village the player has wronged, does not wave: it turns and
        // watches, and the timid keep out of reach. Knowing alone, with nothing done to them, they greet as before)
        if (c.knows && c.village && c.village.wronged) {
          if (c.chore === WAVE || c.chore === HOE || c.chore === CHOP || c.chore === GATHER || c.chore === HOP) c.chore = 0;
          c.action = 0;
          if (!K.armed && (c.kind === CHILD || c.seed < 0.5)) {
            if (pd2 < 25) c.wary = true; else if (pd2 > 64) c.wary = false;
            if (c.wary) { const pd = Math.sqrt(pd2) || 1; return [-pdx / pd * walk, -pdz / pd * walk]; }
          }
          c.yaw = lerpA(c.yaw, yawTo(pdx, pdz), Math.min(1, dt * 3));
          return [0, 0];
        }
        c.yaw = lerpA(c.yaw, yawTo(pdx, pdz), Math.min(1, dt * 3));
        if (!c.greeted) { c.greeted = true; c.choreT = rnd() < 0.6 ? 1.8 + rnd() * 1.5 : 0; }
        c.choreT -= dt;
        if (c.choreT > 0) { c.action = 6; c.chore = WAVE; } else { c.action = 0; if (c.chore === WAVE || c.chore === HOE || c.chore === CHOP || c.chore === GATHER || c.chore === HOP) c.chore = 0; }
        return [0, 0];
      }
      if (pd2 > 900) c.greeted = false;
    }
    if (c.village && c.village.fear > 0 && K.person) { const v = c.village; this._alarm(c, v.shelter ? c.x : v.fx || c.threatX, v.shelter ? c.z : v.fz || c.threatZ, 0.5); return [0, 0]; }
    // (a villager going about its day: one errand after another, game/errands.js)
    if (!c.walk && c.village && !c.stock && K.person && c.village.on) return this._day(c, dt, walk, run, toward);
    // (one of the city's people, awake: it goes on along its street instead of pottering about a village's middle)
    if (c.walk) {
      if (c.walk.pause > 0) c.walk.pause -= dt; else if (c.t <= 0 || hyp(c.gx - c.x, c.gz - c.z) < 2) this.city.goal(c);
    } else if (c.t <= 0) {
      c.t = 3 + rnd() * 8;
      const home = c.herd ? [c.herd.gx, c.herd.gz] : c.village ? [c.village.lx, c.village.lz] : [c.x, c.z];
      const r = c.herd ? 10 : c.stock ? 18 : 32, a = rnd() * 6.283;
      if (rnd() < (K.person ? 0.45 : 0.3)) {
        c.gx = c.x; c.gz = c.z; c.action = K.person ? 0 : 1;
        // people stand at some work or other: hoeing, chopping wood, gathering, or just standing about
        if (K.person) { c.chore = this._chore(c); c.action = c.chore ? 6 : 0; if (c.chore) c.t += 4 + rnd() * 6; }
      }
      else {
        c.gx = home[0] + Math.cos(a) * r * rnd(); c.gz = home[1] + Math.sin(a) * r * rnd(); c.action = 0; if (c.stock && c.village) { c.gx += (c.x - c.village.lx) * 0.6; c.gz += (c.z - c.village.lz) * 0.6; }
        // (villagers walking somewhere often carry something: a bucket, a jar on the head, firewood)
        if (K.person) c.chore = c.kind === VILLAGER && rnd() < 0.35 ? (CHORES[this.map.meta.id] || CHORES.prairie).carry : 0;
      }
      if (this._water(c.gx, c.gz) > 0.1) { c.gx = c.x; c.gz = c.z; }
    }
    const dd = hyp(c.gx - c.x, c.gz - c.z);
    if (dd < 1) { if (!K.person && c.action === 0 && rnd() < dt * 0.3) c.action = 1; return [0, 0]; }
    return toward(c.gx, c.gz, walk * (dd > 25 ? 1.6 : 1));
  }

  // ---- an animal's own ways, calm or fleeing: it grazes, lies down to rest, stops and stares at someone coming,
  // starts when frightened, keeps its place in its herd as the herd moves on, and bolts with it
  _beast(c, dt, player, run, walk, toward) {
    const K = c.K, B = BEAST[c.kind], g = c.herd && c.herd.alive > 1 ? c.herd : null;
    if (K.climber) { const w = this._monkey(c, dt, run, walk); if (w) return w; }
    if (c.state === 'flee') {
      if (c.startle > 0) {
        c.startle -= dt; c.action = 3; c.actionT = clamp(1 - c.startle / (c.startleOf || 1), 0, 1);
        if (c.startle <= 0) { c.action = 0; c.actionT = 0; }
        else if (B.startle === 'rear') return [0, 0];         // (up on its hind legs where it stood)
      } else { c.action = 0; c.actionT = (c.actionT + dt * 3) % 1; }
      if (c.t <= 0) { c.state = 'calm'; c.t = 2 + rnd() * 3; c.action = 0; c.alert = 1.5 + rnd() * 2; c.ax = c.threatX; c.az = c.threatZ; return [0, 0]; }
      // (a young one runs at its mother's side)
      { const w = this._young(c, run, true); if (w) return w; }
      // away from the danger; a herd runs one way together, each keeping near the others
      let ax = c.x - c.threatX, az = c.z - c.threatZ, al = hyp(ax, az) || 1; ax /= al; az /= al;
      let sp = run * (0.93 + 0.12 * c.seed);
      if (g) {
        const hx0 = g.x - (g.tx ?? c.threatX), hz0 = g.z - (g.tz ?? c.threatZ), hl = hyp(hx0, hz0) || 1, hx = hx0 / hl, hz = hz0 / hl;
        ax = ax * 0.35 + hx * 0.65; az = az * 0.35 + hz * 0.65;
        const dx = g.x - c.x, dz = g.z - c.z, d = hyp(dx, dz) || 1, pull = smoothstep(g.spread, g.spread * 2.5, d);
        ax += dx / d * pull * 0.8; az += dz / d * pull * 0.8;
        // behind the herd's middle it hurries; ahead it eases off
        sp *= clamp(1 - ((c.x - g.x) * hx + (c.z - g.z) * hz) / (g.spread * 4), 0.8, 1.15);
        const l = hyp(ax, az) || 1; ax /= l; az /= l;
      }
      if (c.startle > 0) sp *= 0.5;
      // turning aside from water and the map's rim
      for (let k = 0; k < 6; k++) {
        const tx = c.x + ax * 8, tz = c.z + az * 8;
        if (this.map.inside(tx, tz, 60) && this._water(tx, tz) < 0.3) break;
        const a = (k % 2 ? 1 : -1) * (k + 1) * 0.5, ca = Math.cos(a), sa = Math.sin(a); [ax, az] = [ax * ca - az * sa, ax * sa + az * ca];
      }
      const [px, pz] = this._apart(c);
      return [ax * sp + px, az * sp + pz];
    }
    // a young one that has strayed from its mother goes back to her side
    { const w = this._young(c, run, false); if (w) return w; }
    // ---- calm
    c.look *= Math.exp(-dt * 2);
    // the herd has seen something: one after another they lift their heads to look
    if (g && g.alertT > 0 && c.alert <= 0 && rnd() < dt * 2.5) { c.alert = Math.min(g.alertT, 2 + rnd() * 2); c.ax = g.ax; c.az = g.az; }
    if (c.alert > 0) {
      // staring: the head up and turned to it; well round to the side or behind, it turns its body
      c.alert -= dt; c.action = 4; c.actionT = 0.5;
      if (hyp(player.x - c.x, player.z - c.z) < 80) { c.ax = player.x; c.az = player.z; }
      let dy = yawTo(c.ax - c.x, c.az - c.z) - c.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
      if (Math.abs(dy) > 1.0) c.yaw = lerpA(c.yaw, c.yaw + dy, Math.min(1, dt * 1.5));
      c.look += (clamp(dy, -1, 1) - c.look) * Math.min(1, dt * 4);
      if (c.alert <= 0) { c.action = 0; c.actionT = 0; c.t = Math.min(c.t, 1); }
      return [0, 0];
    }
    if (g && g.mode === 'travel') {
      // the herd on the move: each keeps its own place in it, following the way it goes
      if (c.action === 1 || c.action === 5) { c.action = 0; c.actionT = 0; }
      const hx = g.dirX, hz = g.dirZ, sx = g.x + (c.fo[0] * -hz + c.fo[1] * hx) * g.spread, sz = g.z + (c.fo[0] * hx + c.fo[1] * hz) * g.spread;
      let vx = hx * g.pace + (sx - c.x) * 0.35, vz = hz * g.pace + (sz - c.z) * 0.35;
      const v = hyp(vx, vz), most = g.pace * 1.5; if (v > most) { vx *= most / v; vz *= most / v; }
      const [px, pz] = this._apart(c);
      return [vx + px, vz + pz];
    }
    // grazing or resting, for a while
    if (c.action === 1 || c.action === 5) {
      c.actionT += dt / c.actDur;
      if (c.actionT < 1) { const [px, pz] = c.herd ? this._apart(c) : this._stockApart(c); return [px * 0.3, pz * 0.3]; }
      c.action = 0; c.actionT = 0; c.t = 0;
    }
    if (c.t <= 0) {
      c.t = 3 + rnd() * 8;
      const home = c.herd ? [c.herd.gx, c.herd.gz] : c.village ? [c.village.lx, c.village.lz] : [c.x, c.z];
      const r = c.herd ? (c.herd.spread || 10) : c.stock ? 18 : 32, a = rnd() * 6.283, w = rnd();
      // (livestock wander within their pasture or paddock: anywhere in it, 2 m in from the fence; those of a
      // village with none, about its middle)
      const pas = c.stock && c.village && !c.herd && c.village.lay ? c.village.lay.pasture : null;
      c.action = 0; c.actionT = 0;
      if (w < 0.5) { c.gx = c.x; c.gz = c.z; c.action = 1; c.actDur = 8 + rnd() * 16; }
      else if (w < 0.5 + B.rest * 0.4) { c.gx = c.x; c.gz = c.z; c.action = 5; c.actDur = 15 + rnd() * 25; }
      else if (pas && pas.ok !== false) {
        const ca = Math.cos(pas.yaw), sa = Math.sin(pas.yaw), u = (rnd() * 2 - 1) * Math.max(0, pas.hl - 2), s = (rnd() * 2 - 1) * Math.max(0, pas.hw - 2);
        c.gx = c.village.lx + pas.x + ca * u - sa * s; c.gz = c.village.lz + pas.z + sa * u + ca * s;
      }
      else { c.gx = home[0] + Math.cos(a) * r * rnd(); c.gz = home[1] + Math.sin(a) * r * rnd(); }
      if (this._water(c.gx, c.gz) > 0.1) { c.gx = c.x; c.gz = c.z; }
    }
    const dd = hyp(c.gx - c.x, c.gz - c.z), [px, pz] = c.herd ? this._apart(c) : this._stockApart(c);
    if (dd < 1) return [px * 0.3, pz * 0.3];
    const v = toward(c.gx, c.gz, walk * (dd > 25 ? 1.6 : 1));
    return [v[0] + px, v[1] + pz];
  }
  // A young animal (c.mother): at its mother's side, a little behind her shoulder. Fleeing, it runs with her; calm,
  // it comes back when it has strayed more than 3.5 m. The way it wants to go, or null.
  _young(c, run, fleeing) {
    const mo = c.mother && !c.mother.gone && !c.mother.air ? c.mother : null; if (!mo) return null;
    const side = c.seed < 0.5 ? 1 : -1, fx = Math.sin(mo.yaw), fz = -Math.cos(mo.yaw);
    const tx = mo.x - fz * side * 1.1 - fx * 0.3, tz = mo.z + fx * side * 1.1 - fz * 0.3, d = hyp(tx - c.x, tz - c.z);
    if (!fleeing && hyp(mo.x - c.x, mo.z - c.z) < 3.5) return null;
    c.action = 0; c.alert = 0;
    if (d < 0.3) return [mo.vx || 0, mo.vz || 0];
    const sp = Math.min(run * 1.1, hyp(mo.vx || 0, mo.vz || 0) + d * 0.9 + 0.4);
    return [(tx - c.x) / d * sp, (tz - c.z) / d * sp];
  }
  // A monkey (monkeys.js): on its way to a tree it goes on to it; frightened, it makes for a tree near if there is
  // one (once it has reared up to look); calm, now and then it goes up one. The way it wants to go, or null for an
  // animal's usual ways.
  _monkey(c, dt, run, walk) {
    if (c.climb && c.climb.mode === 'to') {
      if (c.state === 'flee') c.climb.scared = true;
      return towardTree(c, dt, run, walk);
    }
    const plants = this.map.plants;
    if (c.state === 'flee') {
      if (c.startle > 0) return null;
      c.treeT = (c.treeT || 0) - dt;
      if (c.treeT <= 0) { c.treeT = 1.5; if (makeFor(c, plants, CLIMB.flee, true)) { c.action = 0; c.actionT = 0; return towardTree(c, dt, run, walk); } }
      return null;
    }
    if (c.state === 'calm' && c.t <= 0 && c.alert <= 0 && !(c.herd && c.herd.mode === 'travel') && rnd() < CLIMB.every) {
      if (makeFor(c, plants, CLIMB.reach, false)) { c.action = 0; c.actionT = 0; c.t = 30; return towardTree(c, dt, run, walk); }
    }
    return null;
  }
  // What an animal is seen doing (c.dAct, c.dAt, for the drawing) follows what it does (c.action, c.actionT) without
  // jumps: the pose it holds (grazing, staring, lying to rest) is eased out before the next begins, and eased in
  // (BEASTS eases a pose in over the first 0.08 of its time and out over the last).
  _blendAct(c, dt) {
    const want = c.action, held = want === 1 || want === 4 || want === 5;
    if (c.dAct === undefined) { c.dAct = want; c.dAt = c.actionT; return; }
    if (c.dAct !== want) {
      if (c.dAct === 0 || c.dAt >= 1) { c.dAct = want; c.dAt = held ? 0 : c.actionT; return; }
      const out = c.dAct === 5 ? 1.2 : want === 2 || want === 3 ? 0.12 : 0.3;
      c.dAt = Math.min(1, Math.max(c.dAt, 0.92) + dt * 0.08 / out);
      return;
    }
    const to = want === 4 ? 0.5 : c.actionT;            // (staring or puzzled, the pose is simply held)
    c.dAt = held && c.dAt < 0.08 ? Math.min(to, c.dAt + dt * 0.08 / (want === 5 ? 1.2 : 0.3)) : to;
  }
  // a step aside from those of its herd that stand too close
  _apart(c) {
    const g = c.herd; if (!g || !g.gap) return [0, 0];
    const R = g.gap; let sx = 0, sz = 0;
    for (const o of g.members) {
      if (o === c || o.gone) continue;
      const dx = c.x - o.x, dz = c.z - o.z, d2 = dx * dx + dz * dz;
      if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2), k = (R - d) / R; sx += dx / d * k; sz += dz / d * k; }
    }
    return [sx * 1.5, sz * 1.5];
  }

  // a step aside from the other livestock of its village that stand too close (3-7 of them; [0, 0] for any other
  // creature without a herd). Returns a shared pair, read at once.
  _stockApart(c) {
    const out = this._sa || (this._sa = [0, 0]); out[0] = 0; out[1] = 0;
    if (!c.stock || !c.village) return out;
    const R = folkBody(c.kind).length * 1.4;
    for (const o of c.village.people) {
      if (o === c || o.gone || !o.stock) continue;
      const dx = c.x - o.x, dz = c.z - o.z, d2 = dx * dx + dz * dz;
      if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2), k = (R - d) / R; out[0] += dx / d * k * 1.5; out[1] += dz / d * k * 1.5; }
    }
    return out;
  }

  // ---- a villager's day (game/errands.js): to each step's place, carrying what it carries on the way, and there at
  // the step's work for its time, facing what it works at; a step it cannot reach in good time is given up
  _day(c, dt, walk, run, toward) {
    // (between errands it stands a little while at whatever it was doing: c.t, as before)
    if (c.plan && c.planI >= c.plan.steps.length) { c.plan = null; c.talking = false; c.t = 1 + rnd() * 4; }
    if (!c.plan && c.t > 0) return [0, 0];
    if (!c.plan) { c.plan = planErrand(c, this._dayOf(c), rnd); c.planI = 0; c.stepT = -1; c.stuckT = 0; }
    const s = c.plan.steps[c.planI];
    c.talking = !!s.talk;
    const next = () => { c.planI++; c.stepT = -1; c.stuckT = 0; };
    if (s.follow) {
      const m = s.follow;
      if (m.gone || m.state !== 'calm' || !this.creatures.includes(m)) { next(); return [0, 0]; }
      if (c.stepT < 0) c.stepT = s.dur;
      c.stepT -= dt; if (c.stepT <= 0) next();
      const x = m.x + s.ox, z = m.z + s.oz, d = hyp(x - c.x, z - c.z);
      c.chore = 0; c.action = 0;
      if (d > 1.2) return toward(x, z, d > 6 ? run * 0.55 : walk);
      c.yaw = lerpA(c.yaw, yawTo(m.x - c.x, m.z - c.z), Math.min(1, dt * 3));
      return [0, 0];
    }
    const d = hyp(s.x - c.x, s.z - c.z);
    if (c.stepT < 0) {
      if (d > (s.near || 0.8)) {
        c.chore = s.carry || 0; c.action = 0; c.gx = s.x; c.gz = s.z;
        c.stuckT += dt; if (c.stuckT > 20 + d / Math.max(walk, 0.5)) { next(); return [0, 0]; }
        return toward(s.x, s.z, s.run ? run * 0.6 : walk * (d > 25 ? 1.4 : 1));
      }
      c.stepT = s.dur; c.stuckT = 0;
    }
    c.stepT -= dt;
    const work = s.alt ? s.alt[Math.floor((s.dur - Math.max(c.stepT, 0)) / ALT) % s.alt.length] : s.work;
    c.chore = work || 0; c.action = work ? 6 : 0;
    if (s.fx !== undefined) c.yaw = lerpA(c.yaw, yawTo(s.fx - c.x, s.fz - c.z), Math.min(1, dt * 3));
    if (c.stepT <= 0) next();
    return [0, 0];
  }
  // what a villager knows of its village, for planning an errand (game/errands.js planErrand)
  _dayOf(c) {
    const v = c.village, lay = layout(v, this.map.meta.id), id = this.map.meta.id, ch = CHORES[id] || CHORES.prairie;
    let R = 12; for (const h of v.houses) R = Math.max(R, hyp(h.x - v.lx, h.z - v.lz) + h.rad);
    const mates = [], stock = [];
    for (const p of v.people) { if (p === c || p.gone) continue; if (p.stock) stock.push(p); else if (p.K.person && hyp(p.x - c.x, p.z - c.z) < REACH.mate) mates.push(p); }
    return {
      v, R, home: c.home && v.houses.includes(c.home) ? c.home : null, houses: v.houses, well: v.houses.find(h => h.style === 4 && h.damage < 0.4) || null,
      fields: (lay.fields || []).map(f => ({ x: v.lx + f.x, z: v.lz + f.z, yaw: f.yaw || 0, hl: f.hl, hw: f.hw, kind: f.kind })),
      stock, mates, child: c.kind === CHILD, armed: !!c.K.armed, P: DAY_POSES, carry: FETCH[id] || BUCKET, logs: LOGS, hoe: HOED,
      wet: (x, z) => this._water(x, z), waterNear: (x, z) => this._waterNear(x, z), treeNear: (x, z) => this._treeNear(x, z),
      give: (m, steps) => { m.plan = { kind: 'talk', steps }; m.planI = 0; m.stepT = -1; m.stuckT = 0; m.talking = true; },
    };
  }
  // the nearest open water within REACH.water m: a spot on its bank and one in it, or null
  _waterNear(x, z) {
    const m = this.map;
    for (const rad of [15, 30, 50, 75, 105, REACH.water]) for (let k = 0; k < 16; k++) {
      const a = k * 0.3927 + rad * 0.013, px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
      if (!m.inside(px, pz, 10) || this._water(px, pz) < 0.2) continue;
      let bx = px, bz = pz;
      for (let st = 0; st < 30 && this._water(bx, bz) > 0.03; st++) { bx -= Math.cos(a) * 1.2; bz -= Math.sin(a) * 1.2; }
      return { bank: [bx, bz], water: [px, pz] };
    }
    return null;
  }
  // a tree within REACH.tree m (a spot under dense crowns), or null
  _treeNear(x, z) {
    const m = this.map;
    for (const rad of [8, 16, 28, 45, 62, REACH.tree]) for (let k = 0; k < 12; k++) {
      const a = k * 0.5236 + rad * 0.017, px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
      if (m.inside(px, pz, 10) && m._bilinear(m.soil, px, pz, 4, 3) > 0.55 && this._water(px, pz) < 0.05) return [px, pz];
    }
    return null;
  }

  // what a person does standing about in its village (see CHORES)
  _chore(c) {
    const P = CHORES[this.map.meta.id] || CHORES.prairie;
    if (c.kind === CHILD) return pick([HOP, HOP, GATHER, 0]);
    if (c.K.armed) return pick([0, 0, FOLD, BACK, HIPS]);
    return pick(P.work);
  }

  // lying knocked down (out cold for a while if badly hurt), or frozen: gets up, or thaws, in time
  _still(c, dt) {
    const K = c.K;
    if (c.state === 'frozen') { if (c.frozen < 0.3) { c.state = 'confused'; c.t = 4; c.action = 4; } return [0, 0]; }
    if (c.out > 0) { c.out -= dt; if (c.out > 0) return [0, 0]; c.hp = Math.max(c.hp, K.hp * 0.35); c.t = 0; }
    if (c.t <= 0 && c.heat < 0.3) {
      // people get up in their own time: sitting up, onto a knee, up (the drawing follows actionT)
      if (K.person && c.tilt > 0.5 && c.action !== 5) { c.action = 5; c.actionT = 0; }
      if (c.action === 5) { c.actionT += dt / (1.6 + c.seed * 0.6); if (c.actionT < 1) return [0, 0]; c.action = 0; c.actionT = 0; }
      c.state = 'calm'; c.t = 0;
      if (!K.person && !K.bird && c.kind !== RABBIT) c.rise = 1;      // (an animal gets up fore legs first: see _think)
      const was = c.downBlamed; c.downBlamed = false;
      if ((K.react === 'fight' || c.brave) && c.hp > K.hp * 0.3 && was && this._blames(c)) this._anger(c, 20); else this._alarm(c, c.threatX, c.threatZ, 1);
    }
    return [0, 0];
  }

  // Turned on the player: spearmen and hunters close in and strike; archers keep their distance and shoot; the brave
  // throw stones; a grazer charges once
  _fight(c, dt, player, ground) {
    const K = c.K;
    const dx = player.x - c.x, dz = player.z - c.z, d = hyp(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const alt = player.y - this.map.solidAt(player.x, player.z);
    // the anger passes when the player is far off for a while, or it is badly hurt (then it runs)
    if (d > 130 || c.t <= 0) { if (d > 60 || c.t <= -10) { c.state = 'calm'; c.t = 2; c.action = 0; if (c.village) c.village.angry = Math.min(c.village.angry, 5); return [0, 0]; } }
    if (c.hp < K.hp * 0.25 && K.person) { c.state = 'calm'; this._alarm(c, player.x, player.z, 1); return [0, 0]; }
    // lost: neither it nor its people have seen or heard the player for a while (behind a hill, in the mist, far
    // up): it looks about, and lets it be
    if (c.sawT > BLAME.lost && !(c.village && c.village.seesT < BLAME.memory)) { c.state = 'confused'; c.t = 3 + rnd() * 2; c.action = 4; c.actionT = 0; if (c.village) c.village.angry = Math.min(c.village.angry, 5); return [0, 0]; }
    // (out of its senses just now: it makes for where it last saw or heard the player, and looks about there; it
    // does not strike at what it cannot perceive)
    if (c.eye === 0 && c.action !== 2) {
      // (its own last sight of them, or its people's if theirs is newer: they call out where the player is)
      const v = c.village, own = !v || v.lastX === undefined || c.sawT <= v.seesT;
      const lx = (own ? c.lastX : v.lastX) - c.x, lz = (own ? c.lastZ : v.lastZ) - c.z, ld = hyp(lx, lz);
      if (ld < 2.5) { c.yaw += dt * 1.5; return [0, 0]; }
      c.yaw = lerpA(c.yaw, yawTo(lx, lz), Math.min(1, dt * 8));
      return [lx / ld * K.run * 0.8, lz / ld * K.run * 0.8];
    }
    c.t = Math.max(c.t, d < 70 ? 4 : c.t);
    c.yaw = lerpA(c.yaw, yawTo(dx, dz), Math.min(1, dt * 8));
    // an attack under way runs its course
    if (c.action === 2) {
      const was = c.actionT; c.actionT += dt / (K.range ? 0.9 : c.kind === SPEAR ? 0.55 : 0.5);
      // (the moment the drawing's swing or draw lets go: the bow at about two-thirds, a throw, a thrust, a bite, a butt
      // or a kick about halfway)
      const at = K.range ? 0.68 : K.person ? 0.52 : K.react === 'charge' ? 0.57 : 0.5;
      if (was < at && c.actionT >= at) this._strike(c, player, d, alt);
      if (c.actionT >= 1) { c.action = 0; c.actionT = 0; c.cool = K.range ? 1.6 + rnd() * 1.2 : 1 + rnd() * 0.8; if (K.react === 'charge') { c.state = 'calm'; this._alarm(c, player.x, player.z, 0.3); } }
      return K.reach && !K.person ? [ux * K.run * 0.6, uz * K.run * 0.6] : [0, 0];
    }
    const thrower = K.range || (c.brave && !K.reach) || (c.kind === SPEAR && (alt > 3 || d > 14) && d < 28);
    if (K.range || (c.brave && c.kind !== SPEAR)) {
      // archers and stone throwers: within their range, a shot as soon as they are ready
      const [lo, hi] = K.range || [7, 18];
      if (c.cool <= 0 && d >= lo * 0.6 && d <= hi * 1.15) { c.action = 2; c.actionT = 0; return [0, 0]; }
      if (d < lo) return [-ux * K.run * 0.7, -uz * K.run * 0.7];
      if (d > hi) return [ux * K.run * 0.8, uz * K.run * 0.8];
      return [-uz * K.walk * 0.5 * (c.seed > 0.5 ? 1 : -1), ux * K.walk * 0.5 * (c.seed > 0.5 ? 1 : -1)];
    }
    if (thrower && c.cool <= 0) { c.action = 2; c.actionT = 0; c.throwNow = true; return [0, 0]; }
    // close in; strike when in reach (a flyer out of reach is looked up at, puzzled)
    const reach = K.reach || 2;
    if (alt > reach + 1.5) { c.look = Math.sin(performance.now() / 600 + c.seed * 9) * 0.6; return d > 6 ? [ux * K.walk, uz * K.walk] : [0, 0]; }
    if (d < reach + 0.4 && c.cool <= 0) { c.action = 2; c.actionT = 0; c.throwNow = false; return [0, 0]; }
    // hunters circle a little before going in again
    if (!K.person && c.cool > 0 && d < 7) return [-uz * K.run * 0.5 + -ux * 2, ux * K.run * 0.5 - uz * 2];
    return [ux * K.run, uz * K.run];
  }
  // the blow lands (or the shot leaves)
  _strike(c, player, d, alt) {
    const K = c.K, chest = player.y + 1.1;
    if (K.range || (c.brave && c.kind !== SPEAR) || c.throwNow) {
      const kind = K.range ? (rnd() < 0.15 ? 3 : 0) : c.kind === SPEAR ? 1 : 2, speed = kind === 2 ? 15 : kind === 1 ? 21 : 34;
      const sx = c.x + Math.sin(c.yaw) * 0.4, sy = c.y + 1.45 * c.scale, sz = c.z - Math.cos(c.yaw) * 0.4;
      // where the player will be when it gets there (a little off: they are not perfect shots)
      const T = d / speed, tx = player.x + player.vx * T * 0.8 + (rnd() - 0.5) * d * 0.04, tz = player.z + player.vz * T * 0.8 + (rnd() - 0.5) * d * 0.04, ty = chest + (player.flying ? player.vy * T * 0.5 : 0);
      this._launch(kind, sx, sy, sz, tx, ty, tz, speed, c);
      return;
    }
    // a thrust, a bite, a butt: it lands if the player is still there
    if (d < (K.reach || 2) + 0.8 && alt < (K.reach || 2) + 1) {
      const push = K.bite || 6, ux = (player.x - c.x) / (d || 1), uz = (player.z - c.z) / (d || 1);
      this.hits.push({ x: ux, z: uz, push, up: push * 0.45, hurt: 0.5 + push / 20, what: c.kind === SPEAR ? 'spear' : c.kind === BEAR ? 'claw' : !K.person && K.react === 'fight' ? 'bite' : 'butt' });
    }
  }
  _launch(kind, x, y, z, tx, ty, tz, v, by) {
    if (!this.shotSlots.length) return;
    const dx = tx - x, dz = tz - z, dy = ty - y, dh = hyp(dx, dz) || 1;
    // the lower of the two arcs that reach the mark at this speed (the higher, if that is all there is: a lob)
    const g = G, v2 = v * v, disc = v2 * v2 - g * (g * dh * dh + 2 * dy * v2);
    const ang = disc >= 0 ? Math.atan((v2 - Math.sqrt(disc)) / (g * dh)) : Math.PI / 4;
    const ch = Math.cos(ang) * v, s = { kind, x, y, z, vx: dx / dh * ch, vy: Math.sin(ang) * v, vz: dz / dh * ch, life: 0, stuck: 0, fade: 1, by, slot: this.shotSlots.pop(), since: this._seq, bounced: false };
    this.shots.push(s);
  }
  // A thing in flight: falls, drifts in the wind (a storm sweeps it away), burns in a fire, sticks in the ground;
  // one that reaches the player knocks them back
  _shot(s, dt, ctx) {
    const { player, sim } = ctx, map = this.map;
    s.life += dt;
    if (s.stuck) { s.fade -= dt / 8; if (s.fade <= 0) s.gone = true; return; }
    const a = this._answer(s, sim), d = sim.folkData;
    let wx = 0, wz = 0, fire = 0, wpy = 0;
    if (a >= 0) { wx = d[a + 6]; wz = d[a + 7]; fire = d[a + 3]; wpy = d[a + 10] - G * (d[a + 8] - 1); }
    if (fire > 0.4 && s.kind !== 2) { s.gone = true; return; }
    const drag = s.kind === 0 || s.kind === 3 ? 0.18 : s.kind === 1 ? 0.08 : 0.04;
    const ox = s.x, oy = s.y, oz = s.z;
    s.vx += (wx - s.vx) * drag * dt; s.vz += (wz - s.vz) * drag * dt; s.vy += (-G + wpy) * dt;
    this._go(s, s.vx * dt, s.vz * dt); s.y += s.vy * dt;
    // the player: nearest approach of this step to their body (a stick from the knees to the head)
    const bx = player.x, bz = player.z, by0 = player.y + 0.3, by1 = player.y + 1.7;
    const sx = s.x - ox, sy = s.y - oy, sz = s.z - oz, L2 = sx * sx + sy * sy + sz * sz || 1e-6;
    let t = ((bx - ox) * sx + (clamp(oy, by0, by1) - oy) * sy + (bz - oz) * sz) / L2; t = clamp(t, 0, 1);
    const qx = ox + sx * t, qy = oy + sy * t, qz = oz + sz * t, dd = hyp3(qx - bx, Math.max(0, qy - by1, by0 - qy), qz - bz);
    const push = s.kind === 1 ? 7 : s.kind === 2 ? 3.5 : 4.5, hurt = s.kind === 1 ? 0.8 : 0.5;
    // (round 3: a body or a tree's trunk on the way before the player takes it instead: SHOT_HIT, TREES)
    const tp = dd < 0.5 && s.life > 0.05 ? t : 2;
    const tb = this._shotBodies(s, ox, oy, oz, Math.min(tp, 1.0001)), hc = this._hitC;
    const tt = this._shotTrees(s, ox, oy, oz, Math.min(tp, tb, 1.0001));
    if (tt < Math.min(tp, tb, 1.0001)) {
      // into a trunk: an arrow or a spear sticks in it, its point in the wood; a stone drops off it
      const sp = hyp3(s.vx, s.vy, s.vz) || 1, ux = s.vx / sp, uy = s.vy / sp, uz = s.vz / sp;
      s.x = ox + sx * tt; s.y = oy + sy * tt; s.z = oz + sz * tt; s.tree = true;
      if (s.kind === 2) { s.x -= ux * 0.15; s.z -= uz * 0.15; s.vx *= -0.15; s.vz *= -0.15; s.vy = Math.min(s.vy, 0) * 0.5; s.bounced = true; return; }
      s.x -= ux * 0.3; s.y -= uy * 0.3; s.z -= uz * 0.3; s.dx = ux; s.dy = uy; s.dz = uz; s.stuck = 1; return;
    }
    if (hc && tb < Math.min(tp, 1.0001)) {
      // into a body: it takes the blow; the shot falls at its feet
      this._shotHit(hc, s, push, hurt);
      const ux = s.vx, uz = s.vz, ul = hyp(ux, uz) || 1;
      s.x = ox + sx * tb; s.z = oz + sz * tb; s.y = this._ground(hc, s.x, s.z) + (s.kind === 2 ? 0.08 : 0.05);
      s.dx = ux / ul; s.dy = 0; s.dz = uz / ul; s.stuck = 1; s.hit = hc; return;
    }
    if (tp <= 1) {
      const sp = hyp(s.vx, s.vz) || 1;
      this.hits.push({ x: s.vx / sp, z: s.vz / sp, push, up: push * 0.35, hurt, what: ['arrow', 'spear', 'stone', 'arrow'][s.kind], burn: s.kind === 3 });
      s.gone = true; return;
    }
    // (on the floor as the Sword left it: an arrow over a cut falls into it, as the cut pieces of a shot do, folkcut.js)
    const floor = this._sw ? this._sw.floorAt(s.x, s.z, map.solidAt(s.x, s.z), false) : map.solidAt(s.x, s.z);
    if (s.y <= floor) {
      if (s.kind === 2 && !s.bounced) { s.bounced = true; s.y = floor + 0.05; s.vy = Math.abs(s.vy) * 0.3; s.vx *= 0.4; s.vz *= 0.4; return; }
      s.y = floor + (s.kind === 2 ? 0.08 : 0.25); s.stuck = 1;
    }
    if (s.life > 12 || !map.inside(s.x, s.z, 5)) s.gone = true;
  }

  // keeps creatures out of the houses (unless hiding in one) and inside the window. (x0, z0): where it was before this
  // step: one that was outside a round house (or on its wall) and whose way this step runs into it meets the wall
  // where its way does (round 3), not pushed out of whichever side is nearer its end, which past the middle is the far
  // one; the rest of its way goes on along the wall (only the part into it is lost), so a walker on an errand or a
  // runner whose way lies behind a house slides round it, as it did when it was pushed out from its end
  _keepOut(c, x0 = c.x, z0 = c.z) {
    // (its way this step, as far as the houses before have left it)
    let mx = c.x - x0, mz = c.z - z0, ml = Math.abs(mx) + Math.abs(mz);
    for (const h of this.houses) {
      // (first the cheap test, which nearly every house fails: with a city awake this runs for a hundred people
      // against a hundred and thirty houses a frame)
      const dx = c.x - h.x, dz = c.z - h.z, R = h.reach + ml;
      if (dx > R || dx < -R || dz > R || dz < -R || h.damage > 0.7) continue;
      // (over the roof: a bird circling, a body thrown over the village. Until build 1145 they were pushed sideways to
      // the house's rim at any height, as the player never was: pushOut)
      if (c.y > h.y + h.hh + 1.5) continue;
      if (h.long) { if (boxOut(h, c.x, c.z, 0.4)) { c.x += BOX[0]; c.z += BOX[1]; wallHit(c, BOX[0], BOX[1]); mx = c.x - x0; mz = c.z - z0; ml = Math.abs(mx) + Math.abs(mz); } continue; }
      const r = h.rad + 0.4;
      if (ml > 1e-6) {
        // (on the wall within a hair, as the last step left it, counts as outside: its way is swept from the wall)
        const qx = x0 - h.x, qz = z0 - h.z, q2 = qx * qx + qz * qz - r * r;
        if (q2 >= -1e-6 * r * r) {
          const a = mx * mx + mz * mz, b = qx * mx + qz * mz, disc = b * b - a * q2;
          if (b < 0 && disc > 0) {
            const t = Math.max(0, (-b - Math.sqrt(disc)) / a);
            if (t < 1) {
              // where its way meets the wall, then the rest of its way less the part into the wall: along the wall's
              // tangent there, which keeps clear of the house
              const ex = qx + mx * t, ez = qz + mz * t, el = hyp(ex, ez) || r, nx = ex / el, nz = ez / el;
              let rx = mx * (1 - t), rz = mz * (1 - t); const rn = rx * nx + rz * nz;
              if (rn < 0) { rx -= rn * nx; rz -= rn * nz; }
              c.x = h.x + nx * r + rx; c.z = h.z + nz * r + rz; wallHit(c, nx, nz);
              mx = c.x - x0; mz = c.z - z0; ml = Math.abs(mx) + Math.abs(mz);
            }
          }
          continue;
        }
      }
      const d = hyp(c.x - h.x, c.z - h.z);
      if (d < r && d > 0.01) { const ox = h.x + (c.x - h.x) / d * r - c.x, oz = h.z + (c.z - h.z) / d * r - c.z; c.x += ox; c.z += oz; wallHit(c, ox, oz); mx = c.x - x0; mz = c.z - z0; ml = Math.abs(mx) + Math.abs(mz); }
    }
    const m = 30, s = this.map.size;
    if (c.x < m || c.z < m || c.x > s - m || c.z > s - m) { if (!c.village) c.gone = true; c.x = clamp(c.x, m, s - m); c.z = clamp(c.z, m, s - m); }
  }
  // the player is kept out of standing houses too: returns how far to move them [dx, dz]
  pushOut(x, z, y) {
    let ox = 0, oz = 0;
    for (const h of this.houses) {
      if (h.damage > 0.7 || y > h.y + h.hh + 1.5) continue;
      if (h.long) { if (boxOut(h, x, z, 0.35)) { ox += BOX[0]; oz += BOX[1]; } continue; }
      const dx = x - h.x, dz = z - h.z, d = hyp(dx, dz), r = h.rad + 0.35;
      if (d < r && d > 0.01) { ox += dx / d * (r - d); oz += dz / d * (r - d); }
    }
    return [ox, oz];
  }

  // ---- bodies against each other (CROWD)
  // The bodies within CROWD.near m of the player into their grid (at most CROWD.most: the folk first, then the city's
  // crowd), with their rounds and heights. Not the hidden, those up a tree, nor the birds.
  _grid(player) {
    const H = this._hb, n = CROWD.n, cs = CROWD.cell, near2 = CROWD.near * CROWD.near;
    H.head.fill(-1); H.m = 0; H.x0 = player.x - n * cs / 2; H.z0 = player.z - n * cs / 2;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.creatures.length && H.m < CROWD.most; i++) {
        const c = this.creatures[i];
        if (c.gone || c.hidden || c.inside || c.K.bird || (c.climb && c.climb.mode !== 'to') || (pass === 0) === !!c.crowd) continue;
        const dx = c.x - player.x, dz = c.z - player.z; if (dx * dx + dz * dz > near2) continue;
        const gi = Math.floor((c.x - H.x0) / cs), gj = Math.floor((c.z - H.z0) / cs); if (gi < 0 || gj < 0 || gi >= n || gj >= n) continue;
        const k = H.m++, cell = gj * n + gi;
        H.L[k] = c; H.cellOf[k] = cell; H.next[k] = H.head[cell]; H.head[cell] = k; H.rad[k] = radOf(c); H.tall[k] = tallOf(c);
      }
    }
  }
  // Every pair in neighbouring cells, once
  _contacts() {
    const H = this._hb, n = CROWD.n;
    for (let i = 0; i < H.m; i++) {
      const ci = H.cellOf[i], gi = ci % n, gj = (ci - gi) / n;
      for (let qj = Math.max(0, gj - 1); qj <= Math.min(n - 1, gj + 1); qj++) {
        for (let qi = Math.max(0, gi - 1); qi <= Math.min(n - 1, gi + 1); qi++) {
          for (let j = H.head[qj * n + qi]; j >= 0; j = H.next[j]) if (j > i) this._pair(H.L[i], H.L[j], H.rad[i] + H.rad[j], H.tall[i], H.tall[j]);
        }
      }
    }
  }
  // Two bodies that may touch: apart, and an impulse where one comes at the other (CROWD)
  _pair(a, b, R, ta, tb) {
    const dx = b.x - a.x, dz = b.z - a.z;
    if (dx >= R || dx <= -R || dz >= R || dz <= -R) return;
    const d2 = dx * dx + dz * dz; if (d2 >= R * R) return;
    if (a.y >= b.y + tb || b.y >= a.y + ta) return;                   // (one passes over the other)
    // (one off a ledge on its own feet, LEDGE, is still on them)
    const standA = (!a.air || a.feet) && !(a.state === 'down' && a.skid), standB = (!b.air || b.feet) && !(b.state === 'down' && b.skid);
    if (standA && standB && (a.crowd || b.crowd)) return;              // (the city's crowd keeps its own lanes)
    const d = Math.sqrt(d2), nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
    const wa = 1 / heftOf(a), wb = 1 / heftOf(b), ws = wa + wb, over = R - d;
    a.x -= nx * over * wa / ws; a.z -= nz * over * wa / ws; b.x += nx * over * wb / ws; b.z += nz * over * wb / ws;
    if (standA && standB) return;
    const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;                // (closing: below 0)
    if (vn > -CROWD.slow) return;
    const J = -(1 + CROWD.e) * vn / ws;
    a.vx -= J * wa * nx; a.vz -= J * wa * nz; b.vx += J * wb * nx; b.vz += J * wb * nz;
    this._struck(a, J * wa); this._struck(b, J * wb);
  }
  // A body whose speed a blow changed by dv m/s: past TOUCH.knock it is off its feet and down (hurt past TOUCH.hurt),
  // as the player's own shove does it (_touch)
  _struck(c, dv) {
    if (dv <= TOUCH.knock) return;
    if (!c.air) { c.air = true; c.vy = Math.max(c.vy, 0.6 + dv * TOUCH.up); c.spin = (rnd() - 0.5) * dv * 1.2; c.lipT = 0; if (c.climb) c.climb = null; }
    if (dv > TOUCH.hurt) this._hurt(c, (dv - TOUCH.hurt) * 0.04, true);
    if (c.state !== 'down') this._knock(c, 0);
  }
  // ---- shots against bodies and trees (SHOT_HIT, TREES)
  // The first body the way (ox, oy, oz) -> (s.x, s.y, s.z) meets before t = best (0..1), in this frame's grid: its
  // nearest approach to the body's upright stick (as the player's, _shot), within its round. this._hitC, or null.
  _shotBodies(s, ox, oy, oz, best) {
    const H = this._hb; this._hitC = null; if (!H.m) return best;
    const n = CROWD.n, cs = CROWD.cell, m = 1.4 + SHOT_HIT.pad, mx = s.x - ox, my = s.y - oy, mz = s.z - oz, L2 = mx * mx + my * my + mz * mz || 1e-6;
    const i0 = Math.max(0, Math.floor((Math.min(ox, s.x) - m - H.x0) / cs)), i1 = Math.min(n - 1, Math.floor((Math.max(ox, s.x) + m - H.x0) / cs));
    const j0 = Math.max(0, Math.floor((Math.min(oz, s.z) - m - H.z0) / cs)), j1 = Math.min(n - 1, Math.floor((Math.max(oz, s.z) + m - H.z0) / cs));
    for (let gj = j0; gj <= j1; gj++) for (let gi = i0; gi <= i1; gi++) {
      for (let k = H.head[gj * n + gi]; k >= 0; k = H.next[k]) {
        const c = H.L[k]; if (c === s.by || c.gone) continue;
        const y0 = c.y, y1 = c.y + H.tall[k], r = H.rad[k] + SHOT_HIT.pad;
        const t = clamp(((c.x - ox) * mx + (clamp(oy, y0, y1) - oy) * my + (c.z - oz) * mz) / L2, 0, 1);
        if (t >= best) continue;
        const qx = ox + mx * t - c.x, qy = oy + my * t, qz = oz + mz * t - c.z, up = Math.max(0, qy - y1, y0 - qy);
        if (qx * qx + qz * qz + up * up < r * r) { best = t; this._hitC = c; }
      }
    }
    return best;
  }
  // The trees' trunks within TREES.n * TREES.cell / 2 m of (px, pz), in their grid: made again when that has moved
  // TREES.move m, or the map's plants are new (the window moved). Cut trees keep their places at size 0.
  _trees(px, pz) {
    const P = this.map.plants; if (!P || !P.data || !P.kinds) return null;
    let T = this._tg;
    if (!T) T = this._tg = { head: new Int32Array(TREES.n * TREES.n), next: new Int32Array(TREES.most), idx: new Int32Array(TREES.most), m: 0, x0: 0, z0: 0, cx: 0, cz: 0, pl: null, data: null, ok: false };
    if (T.ok && T.pl === P && T.data === P.data && Math.abs(px - T.cx) < TREES.move && Math.abs(pz - T.cz) < TREES.move) return T;
    const n = TREES.n, cs = TREES.cell, half = n * cs / 2, ch = (P.chunk || 96) / 2, D = P.data;
    T.ok = true; T.pl = P; T.data = D; T.cx = px; T.cz = pz; T.x0 = px - half; T.z0 = pz - half; T.head.fill(-1); T.m = 0;
    for (let ki = 0; ki < P.kinds.length; ki++) {
      if (!TREES.kinds.has(P.kinds[ki].name)) continue;
      const C = P.kinds[ki].chunks;
      for (let q = 0; q < C.length; q += 4) {
        if (Math.abs(C[q + 2] - px) > half + ch || Math.abs(C[q + 3] - pz) > half + ch) continue;
        for (let i = C[q], e = C[q] + C[q + 1]; i < e && T.m < TREES.most; i++) {
          const gi = Math.floor((D[i * 4] - T.x0) / cs), gj = Math.floor((D[i * 4 + 1] - T.z0) / cs);
          if (gi < 0 || gj < 0 || gi >= n || gj >= n) continue;
          const k = T.m++, cell = gj * n + gi; T.idx[k] = i; T.next[k] = T.head[cell]; T.head[cell] = k;
        }
      }
    }
    return T;
  }
  // The first trunk the way meets before t = best: where the way first comes within its round, at a height on it.
  // The trunk's middle in this._hitTx, _hitTz; best as it was when there is none.
  _shotTrees(s, ox, oy, oz, best) {
    const T = this._trees(this._pl.x, this._pl.z); if (!T) return best;
    const n = TREES.n, cs = TREES.cell, m = 0.8, D = T.data, map = this.map, mx = s.x - ox, my = s.y - oy, mz = s.z - oz, a = mx * mx + mz * mz;
    if (a < 1e-9) return best;
    const i0 = Math.max(0, Math.floor((Math.min(ox, s.x) - m - T.x0) / cs)), i1 = Math.min(n - 1, Math.floor((Math.max(ox, s.x) + m - T.x0) / cs));
    const j0 = Math.max(0, Math.floor((Math.min(oz, s.z) - m - T.z0) / cs)), j1 = Math.min(n - 1, Math.floor((Math.max(oz, s.z) + m - T.z0) / cs));
    for (let gj = j0; gj <= j1; gj++) for (let gi = i0; gi <= i1; gi++) {
      for (let k = T.head[gj * n + gi]; k >= 0; k = T.next[k]) {
        const i = T.idx[k], sz = D[i * 4 + 2]; if (!(sz > 0)) continue;
        const x = D[i * 4], z = D[i * 4 + 1], r = Math.max(0.12 * sz, 0.15), qx = ox - x, qz = oz - z, q2 = qx * qx + qz * qz - r * r;
        if (q2 <= 0) continue;                                         // (it set off inside the round: not this trunk)
        const b = qx * mx + qz * mz, disc = b * b - a * q2; if (b >= 0 || disc <= 0) continue;
        const t = (-b - Math.sqrt(disc)) / a; if (t >= best) continue;
        const y = oy + my * t, g = map.solidAt(x, z); if (y < g || y > g + 6 * sz) continue;
        best = t; this._hitTx = x; this._hitTz = z;
      }
    }
    return best;
  }
  // A shot that struck a body: the blow the player would have had (_shot), on it: hurt, pushed along the shot's way by
  // its heft, knocked down past TOUCH.knock. The player is not blamed for it (the shot was a villager's).
  _shotHit(c, s, push, hurt) {
    const sp = hyp(s.vx, s.vz) || 1, dv = push / heftOf(c);
    c.vx += s.vx / sp * dv; c.vz += s.vz / sp * dv;
    if (s.kind === 3 && c.heat < 0.5) { c.burnBlamed = false; c.heat = 1; }
    this._hurt(c, hurt, true, false, true);
    if (dv > TOUCH.knock && c.state !== 'down') this._knock(c, 0);
  }

  // The window moved by (dx, dz) metres: everything here moves with it
  shift(dx, dz) {
    if (this._tg) this._tg.ok = false;
    for (const c of this.creatures) {
      c.x -= dx; c.z -= dz; c.gx -= dx; c.gz -= dz; c.threatX -= dx; c.threatZ -= dz; c.lastX -= dx; c.lastZ -= dz; c.qx -= dx; c.qz -= dz; c.since = this._seq;
      if (c.plan) for (const s of c.plan.steps) { s.x -= dx; s.z -= dz; if (s.fx !== undefined) { s.fx -= dx; s.fz -= dz; } }
      if (c.climb) { c.climb.x -= dx; c.climb.z -= dz; }
    }
    for (const h of this.houses) { h.x -= dx; h.z -= dz; h.since = this._seq; }
    for (const s of this.shots) { s.x -= dx; s.z -= dz; s.since = this._seq; }
    this._cut.shift(dx, dz);
    for (const g of this.herds) { g.x -= dx; g.z -= dz; g.gx -= dx; g.gz -= dz; }
    for (const v of this.villages) if (v.on) { v.lx -= dx; v.lz -= dz; if (v.fx !== undefined) { v.fx -= dx; v.fz -= dz; } if (v.lastX !== undefined) { v.lastX -= dx; v.lastZ -= dz; } }
    this._pl.x -= dx; this._pl.z -= dz;
    if (this.city) this.city.place();
  }
  // Ages the villages' moods (call once a frame)
  tick(dt) { for (const v of this.villages) if (v.on) { v.angry = Math.max(0, v.angry - dt); v.fear = Math.max(0, v.fear - dt); if (v.seesT < 999) v.seesT += dt; if (v.knowSeesT < 999) v.knowSeesT += dt; if (v.fear <= 0) v.shelter = false; } }

  // ---- for the drawing: fills the arrays (nothing beyond what can be seen well)
  fill(draw, cam) {
    if (!draw || draw.hold) return;
    let n = 0; const C = draw.creatures;
    if (this.enabled) for (const c of this.creatures) {
      if (c.hidden || n >= MAX_CREATURES) continue;
      if (hyp(c.x - cam.x, c.z - cam.z) > (c.K.person ? DRAW_FAR : ANIMAL_FAR)) continue;
      const o = n * CREATURE_FLOATS; n++;
      C[o] = c.x; C[o + 1] = c.y; C[o + 2] = c.z; C[o + 3] = c.yaw;
      // (a quarter over its kind marks one of the city's crowd: the drawing may give it the coarse figure, gpu/folk.js)
      C[o + 4] = c.city ? c.kind + 0.25 : c.kind; C[o + 5] = c.phase; C[o + 6] = c.speed; C[o + 7] = c.seed;
      C[o + 8] = c.tilt; C[o + 9] = c.tumble; C[o + 10] = c.action; C[o + 11] = c.actionT;
      C[o + 12] = c.look; C[o + 13] = clamp(c.heat, 0, 1); C[o + 14] = c.char; C[o + 15] = 0;
      C[o + 16] = c.frozen; C[o + 17] = c.wet; C[o + 18] = c.zap > 0 && c.hurt < 0.3 ? -c.zap : c.hurt; C[o + 19] = c.mark;
      C[o + 20] = c.scale; C[o + 21] = c.kind === SPEAR ? 1 : c.kind === ARCHER ? 2 : 0;
      // (the ground under it: for one up a tree too, so that its shadow fades as it climbs; BEASTS knows a climbing
      // monkey by its pose, not by its height)
      C[o + 22] = c.air || c.K.bird || c.climb ? this.map.solidAt(c.x, c.z) : c.y; C[o + 23] = 0;
      // (people: what they are at, a chore or a throw, and their slot, by which the drawing remembers their pose)
      if (c.K.person) { C[o + 15] = c.swim && !c.air ? 20 : c.action === 2 ? (c.throwNow && c.kind === SPEAR ? 1 : 0) : c.state === 'calm' ? c.chore : 0; C[o + 23] = c.slot + 1 + Math.min(c.slow, 15.9) / 16; }    // (and how fast time runs where it stands, for its pose clock: up to the land's x12 since round 3, as the body moves; at most 7.99 until then, and the legs walked at x8 under a body running x12)
      if (!c.K.person) {
        C[o + 15] = c.K.bird ? c.glide || 0 : c.rise || 0; C[o + 23] = c.K.bird ? c.flare || 0 : c.limp || 0;
        if (!c.K.bird && c.dAct !== undefined) { C[o + 10] = c.dAct; C[o + 11] = c.dAt; }
        if (c.climb && c.climb.mode !== 'to') { const [act, at] = climbPose(c); C[o + 10] = act; C[o + 11] = at; }
      }
    }
    draw.nCreatures = n;
    // (the city: how many figures may be posed afresh in a frame, 0: as many as there are; and the governor's far knob,
    // which draws people less far when the phone is short of time, takes the crowd down as many rungs)
    if (this.city) { draw.poseMost = this.city.on ? this.city.poses : 0; this.city.asked(draw.engine ? draw.engine.farFolk : 0); } else draw.poseMost = 0;
    let m = 0; const H = draw.houses;
    if (this.enabled) for (const h of this.houses) {
      if (m >= MAX_HOUSES) break;
      if (h.cut) continue;                                // (cut by the Sword: its halves are drawn instead)
      const o = m * HOUSE_FLOATS; m++;
      H[o] = h.x; H[o + 1] = h.y; H[o + 2] = h.z; H[o + 3] = h.yaw;
      H[o + 4] = h.w; H[o + 5] = h.d; H[o + 6] = h.hh; H[o + 7] = h.style;
      H[o + 8] = h.seed; H[o + 9] = h.damage; H[o + 10] = Math.max(h.char, h.burnt); H[o + 11] = h.fire;
      H[o + 12] = h.ice; H[o + 13] = h.snowRoof; H[o + 14] = h.found; H[o + 15] = 0;
    }
    draw.nHouses = m;
    let k = 0; const S = draw.shots;
    for (const s of this.shots) {
      if (k >= MAX_SHOTS) break;
      const o = k * SHOT_FLOATS; k++;
      const sp = hyp3(s.vx, s.vy, s.vz) || 1;
      if (!s.stuck) { s.dx = s.vx / sp; s.dy = s.vy / sp; s.dz = s.vz / sp; }
      S[o] = s.x; S[o + 1] = s.y; S[o + 2] = s.z; S[o + 3] = s.kind;
      S[o + 4] = s.dx || 0; S[o + 5] = s.dy || 0; S[o + 6] = s.dz || 1; S[o + 7] = s.stuck ? Math.max(0.06, s.fade) : 1;
    }
    draw.nShots = k;
    if (this.enabled) this._cut.fill(draw, this._sw);
    if (this.enabled) this._fillVillages(draw, cam);
  }
  // Every planned village in sight, from its layout: the houses of those not awake (afar), and for all of them what
  // lies on the land round them, their fences (near) and the smoke of their chimneys; and the roads between them
  _fillVillages(draw, cam) {
    if (!draw.far) return;
    const [ox, oz] = this.origin, id = this.map.meta.id, map = this.map, W = map.world;
    const Fa = draw.far, Gr = draw.ground, Fe = draw.fences, Sm = draw.smoke;
    let nf = 0, ng = 0, ne = 0, ns = 0;
    const fx = cam.dx, fy = cam.dy, fz = cam.dz;
    const seen = (x, y, z, R) => { const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d = hyp3(dx, dy, dz); return dx * fx + dy * fy + dz * fz > d * 0.42 - R * 1.3; };
    const ground = (x, z, yaw, kind, hl, hw, seed, str) => {
      if (ng >= MAX_GROUND) return; const o = ng++ * GROUND_FLOATS;
      Gr[o] = x; Gr[o + 1] = z; Gr[o + 2] = yaw; Gr[o + 3] = kind; Gr[o + 4] = hl; Gr[o + 5] = hw; Gr[o + 6] = seed; Gr[o + 7] = str;
    };
    const smoke = (x, z, foot, str, seed, size) => {
      if (ns >= MAX_SMOKE) return; const o = ns++ * SMOKE_FLOATS;
      Sm[o] = x; Sm[o + 1] = z; Sm[o + 2] = foot; Sm[o + 3] = str; Sm[o + 4] = seed; Sm[o + 5] = size; Sm[o + 6] = 0; Sm[o + 7] = 0;
    };
    // (how far villages, their fields and paths, and their houses afar are drawn: the governor's far knob draws them
    // less far, eased by the drawing over a second or so; over the last 15 % of each reach they shrink or thin away)
    const reachV = draw.reachVillages || 14000, reachG = draw.reachGround || 7000, reachH = draw.reachHouses || 9000;
    const edge = (d, R) => 1 - smoothstep(0.85 * R, R, d);
    const path = (ax, az, bx, bz, w, str) => {
      const L = hyp(bx - ax, bz - az); if (L < 0.5) return;
      const yaw = Math.atan2(bz - az, bx - ax), k = Math.max(1, Math.ceil(L / 160));
      for (let i = 0; i < k; i++) { const t = (i + 0.5) / k; ground(ax + (bx - ax) * t, az + (bz - az) * t, yaw, 0, L / k / 2 + w * 0.3, w / 2, 0.5, str); }
    };
    for (const v of this.villages) {
      if (v.none) continue;
      const x = v.x - ox, z = v.z - oz, lay = layout(v, id);
      // (which of its parts can lie where they are: by the map once it is in the window, by the coarse world till then)
      const fine = map.inside(x, z, 60);
      if (lay.R === undefined || (fine && !lay.fine)) {
        if (fine) checkLayout(lay, this._reader(), x, z); else checkLayout(lay, coarseReader(W), v.x, v.z);
        lay.fine = fine;
      }
      if (!fine && !W) continue;
      if (v.gy === undefined || fine) v.gy = map.solidAt(x, z);
      const d = hyp(x - cam.x, z - cam.z), R = lay.R;
      if (d - R > reachV || !seen(x, v.gy, z, R)) continue;
      const st = this.state.get(v.id);
      // the land round it: trodden ground, fields, paths (the small ones only nearer)
      const fg = edge(d - R, reachG);
      if (d - R < reachG) for (const f of lay.fields) {
        if (!f.ok || (f.kind === F_GARDEN && d > 2500)) continue;
        ground(x + f.x, z + f.z, f.yaw, f.kind, f.hl, f.hw, f.seed, fg);
      }
      if (d - R < reachG) for (const p of lay.paths) if (p.ok && (p.w >= 2 || d < 2500)) path(x + p.ax, z + p.az, x + p.bx, z + p.bz, p.w, fg);
      // fences, near
      if (d - R < 450 && lay.fenceOk) for (const e of lay.fences) {
        if (ne >= MAX_FENCES) break; const o = ne++ * FENCE_FLOATS;
        Fe[o] = x + e.ax; Fe[o + 1] = z + e.az; Fe[o + 2] = x + e.bx; Fe[o + 3] = z + e.bz; Fe[o + 4] = this.place.snow ? 1.25 : 1.1; Fe[o + 5] = 0; Fe[o + 6] = 0; Fe[o + 7] = 0;
      }
      // its houses: awake, they are drawn as themselves and smoke as they stand; asleep, from the layout (and what
      // befell them)
      const size = (1 + Math.min(1.5, d / 4000)) * edge(d - R, reachV), fh = edge(d, reachH);
      if (v.on) {
        for (const h of v.houses) {
          if (!h.smoke || h.cut || h.seed > 0.62 || h.damage > 0.3 || h.fire > 0.2 || h.burnt > 0.3) continue;
          const c = Math.cos(h.yaw), s = Math.sin(h.yaw), sx = h.x + c * h.smoke[0] - s * h.smoke[2], sz = h.z + s * h.smoke[0] + c * h.smoke[2];
          smoke(sx, sz, h.y + h.smoke[1] - map.solidAt(sx, sz), 1, h.seed, size);
        }
        continue;
      }
      let plumes = 0;
      for (let i = 0; i < lay.houses.length; i++) {
        const h = lay.houses[i]; if (!h.ok || h.style === 4) continue;
        const dmg = st ? st.damage[i] || 0 : 0, burnt = st ? st.burnt[i] || 0 : 0;
        if (dmg > 0.7) continue;
        const hx = x + h.x, hz = z + h.z;
        if (d < reachH && nf < MAX_FAR) {
          const o = nf++ * FAR_FLOATS;
          Fa[o] = hx; Fa[o + 1] = 0; Fa[o + 2] = hz; Fa[o + 3] = h.yaw;
          Fa[o + 4] = h.w; Fa[o + 5] = h.d; Fa[o + 6] = h.hh; Fa[o + 7] = h.style;
          Fa[o + 8] = h.seed; Fa[o + 9] = this.place.snow; Fa[o + 10] = clamp(burnt, 0, 1); Fa[o + 11] = fh;
          Fa[o + 12] = h.smoke ? h.smoke[0] : 0; Fa[o + 13] = h.smoke ? h.smoke[2] : 0; Fa[o + 14] = h.smoke && h.style !== 5 && h.style !== 0 ? h.smoke[1] : 0; Fa[o + 15] = 0;
        }
        if (h.smoke && h.seed <= 0.62 && dmg < 0.3 && burnt < 0.3 && (d < 2500 || plumes < 2)) {
          const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
          smoke(hx + c * h.smoke[0] - s * h.smoke[2], hz + s * h.smoke[0] + c * h.smoke[2], h.smoke[1], 1, h.seed, size); plumes++;
        }
      }
    }
    // the roads between villages
    // (each in two legs, from its first village to its bend and on to the other; no arrays made per frame)
    if (this.roads) for (let r = 0; r < this.roads.length; r++) {
      const rd = this.roads[r];
      for (let leg = 0; leg < 2; leg++) {
        const P = leg ? rd.m : rd.a, Q = leg ? rd.b : rd.m;
        const px = P[0] - ox, pz = P[1] - oz, qx = Q[0] - ox, qz = Q[1] - oz;
        const mx = (px + qx) / 2, mz = (pz + qz) / 2, L = hyp(qx - px, qz - pz);
        const dm = hyp(mx - cam.x, mz - cam.z) - L / 2;
        if (dm > reachG) continue;
        // (it starts and ends at the villages' edges, not in their middles)
        const t0 = leg === 0 ? Math.min(0.4, 60 / L) : 0, t1 = leg === 1 ? 1 - Math.min(0.4, 60 / L) : 1;
        path(px + (qx - px) * t0, pz + (qz - pz) * t0, px + (qx - px) * t1, pz + (qz - pz) * t1, 3.2, 0.9 * edge(dm, reachG));
      }
    }
    // the road down the creek to the city's North Gate, from the home village's edge (a little wider than a village road)
    if (this.city) {
      const rd = this.city.plan.road, hv = this.villages[0] && this.villages[0].home ? this.villages[0] : null;
      for (let i = hv ? -1 : 0; i + 1 < rd.length; i++) {
        let ax = (i < 0 ? hv.x : rd[i][0]) - ox, az = (i < 0 ? hv.z : rd[i][1]) - oz; const bx = rd[i + 1][0] - ox, bz = rd[i + 1][1] - oz;
        const L = hyp(bx - ax, bz - az), dm = hyp((ax + bx) / 2 - cam.x, (az + bz) / 2 - cam.z) - L / 2;
        if (dm > reachG || L < 1) continue;
        if (i < 0) { const t0 = Math.min(0.4, 60 / L); ax += (bx - ax) * t0; az += (bz - az) * t0; }
        path(ax, az, bx, bz, 4.2, 0.95 * edge(dm, reachG));
      }
    }
    draw.nFar = nf; draw.nGround = ng; draw.nFences = ne; draw.nSmoke = ns;
  }
  // How many of each there are now (for tests and the meter)
  count() {
    const o = { people: 0, animals: 0, houses: this.houses.length, villages: this.villages.filter(v => v.on).length, shots: this.shots.length, states: {}, know: 0, see: 0, villagesKnow: this.villages.filter(v => v.on && v.knows).length };
    for (const c of this.creatures) { if (c.K.person) o.people++; else o.animals++; o.states[c.state] = (o.states[c.state] || 0) + 1; if (c.knows) o.know++; if (c.eye > 0) o.see++; }
    // (the city: its people in the streets, crowd and awake; the rung of its valve; the folk's step, ms, smoothed)
    if (this.city) { o.city = { on: this.city.on, crowd: 0, awake: 0, level: this.city.level, ms: this.city.ms }; for (const c of this.creatures) if (c.city) { if (c.crowd) o.city.crowd++; else o.city.awake++; } }
    return o;
  }
}
