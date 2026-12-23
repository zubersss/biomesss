// Villagers, animals, houses and thrown weapons: how they look and how their bodies move. What they do is the game's
// (src/game/folk.js): each frame it writes one row of numbers per creature, house and thrown thing into the arrays
// below, and sets how many rows are in use. Here those rows become pictures: one mesh per family (people, four-legged
// animals, birds and rabbits, houses, thrown things), each drawn once for all its members, posed in the vertex shader
// (wgsl/folk.js), plus soft shadows under them and marks over heads. Units are metres in the window's coordinates,
// y up; a yaw of 0 faces -z, and forward is (sin yaw, 0, -cos yaw).
import { wildlife, wildHerd, village, homes, sameHomes, fieldTexture, crispGround, fur } from '../core/mobile.js';
import { loadVillage, HomeRows, localOutfit } from './homes.js';
import { dressPeople, outfitIndex, outfits } from './village-models.js';
import { L, layout, bindGroup, renderPipeline, uniformBuffer } from './util.js';
import { Sim } from './sim.js';
import { PEOPLE, BEASTS, SMALL, HOUSES, SHOTS, SHADOWS, MARKS, FAR_HOUSES, FIELDS, FIELDS_NEAR, FENCES, SMOKE, PEOPLE_CUT, BEASTS_CUT, SMALL_CUT, HOUSES_CUT, SHOTS_CUT } from './wgsl/folk.js';
import { PeoplePoser, PERSON_FLOATS } from './folkpose.js';
// (lengths of 2 and 3 parts: Math.hypot builds an arguments list on every call, garbage on the per-frame paths)
const hyp = (a, b) => Math.sqrt(a * a + b * b), hyp3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);

export const MAX_CREATURES = 256, CREATURE_FLOATS = 24;
export const MAX_HOUSES = 160, HOUSE_FLOATS = 16;
export const MAX_SHOTS = 64, SHOT_FLOATS = 8;
// The halves of what the Sword cut (written by src/game/folkcut.js each frame; its header has the rows): creature
// halves, house halves, shot pieces; drawn by the cut twins (drawCut)
export const MAX_HALVES = 48, CUT_FLOATS = 48, MAX_HOUSE_HALVES = 32, HOUSE_CUT_FLOATS = 24, MAX_SHOT_HALVES = 64, SHOT_CUT_FLOATS = 16;
// What lies round the villages and villages seen from afar (written by the game each frame, see _fillVillages in
// src/game/folk.js): houses of villages not awake (FAR_HOUSES in wgsl/folk.js has the row), what lies on the land
// (FIELDS), fences (FENCES) and chimney smoke (SMOKE)
export const MAX_FAR = 1536, FAR_FLOATS = 16, MAX_GROUND = 1536, GROUND_FLOATS = 8, MAX_FENCES = 768, FENCE_FLOATS = 8, MAX_SMOKE = 256, SMOKE_FLOATS = 8;
// A creature's row: 0 x, 1 y (feet, its lowest point), 2 z, 3 yaw | 4 kind (people: 0 villager, 1 child, 2 spearman,
// 3 archer; animals: 10 deer, 11 wolf, 12 goat, 13 camel, 14 bison, 15 horse, 16 rabbit, 17 bear, 18 bird, 19 sheep)
// | 5 phase of its gait (radians; one cycle is a pair of strides; a bird's wing beat) | 6 speed (m/s) | 7 a number of
// its own 0..1 (clothes, coat, antlers...) | 8 knocked over 0..1 (people onto the back, animals onto a side) | 9 tumble
// (radians) | 10 action, 11 how far through it 0..1 | 12 look -1..1 (right +) | 13 on fire 0..1 | 14 burnt 0..1 | 15 a
// second detail of what it does (people: 20 swimming, 1 letting a spear fly, else the chore it is at; birds: gliding
// 0..1; other animals: getting up 0..1) | 16 frozen 0..1 | 17 wet 0..1 | 18 struck (a flash) 0..1 | 19 mark over the head (1 "?", 2 white "!", 3 red "!",
// 4 knocked out; a fraction fades it: 1.5 is a white "!" at half strength) | 20 size (1 a grown-up) | 21 what it
// carries (0 nothing, 1 spear, 2 bow, 3 pitchfork or club) | 22 the ground's height under it | 23 people: its slot + 1,
// plus how fast time runs where it stands / 16 (for its pose clock and the pose cache); birds: flaring to land 0..1;
// other animals: gone limp 0..1
// A house's: 0 x, 1 y (the ground at its middle), 2 z, 3 yaw (the door faces forward) | 4 width, 5 depth, 6 wall height
// | 7 style (0 adobe, 1 log cabin, 2 timber house, 3 barn, 4 well, 5 tent) | 8 a number of its own | 9 damage 0..1
// | 10 soot | 11 burning | 12 frozen | 13 snow on the roof | 14 how far its walls reach below y (m) | 15 -
// A thrown thing's: 0 x, 1 y, 2 z (its middle) | 3 kind (0 arrow, 1 spear, 2 stone, 3 burning arrow) | 4..6 the way it
// points (unit) | 7 how much of it shows (below 0.05 it is not drawn)

// ---------------------------------------------------------------------------------------------------------------
// The people's clothes, per place: 0-5 shirts, coats or robes; 6-9 trousers; 10-13 dresses; 14-17 hats or head
// cloths; 18-19 skin, the range; 20-23 hair; 24-27 scarves and sashes; 28 a spearman's coat, 29 the guards' trousers,
// 30 -, 31 an archer's coat, 32 an archer's hood, 33 boots, 34 leather, 35 wood, 36 iron, 37 a bow's wood, 38 straw,
// 39 fur.
const C = (r, g, b) => [r, g, b];
const SHARED = [C(0.42, 0.30, 0.18), C(0.25, 0.22, 0.18), C(0.5, 0.5, 0.5)];
export const PEOPLE_PALETTE = {
  prairie: [
    C(0.30, 0.40, 0.62), C(0.62, 0.18, 0.14), C(0.86, 0.84, 0.78), C(0.48, 0.32, 0.20), C(0.30, 0.42, 0.26), C(0.74, 0.56, 0.22),
    C(0.20, 0.25, 0.40), C(0.36, 0.25, 0.16), C(0.54, 0.47, 0.34), C(0.22, 0.21, 0.20),
    C(0.34, 0.44, 0.66), C(0.62, 0.22, 0.20), C(0.36, 0.48, 0.32), C(0.52, 0.36, 0.24),
    C(0.38, 0.27, 0.18), C(0.13, 0.12, 0.11), C(0.46, 0.43, 0.40), C(0.90, 0.88, 0.82),
    C(0.90, 0.70, 0.56), C(0.55, 0.37, 0.26),
    C(0.30, 0.20, 0.12), C(0.12, 0.09, 0.07), C(0.72, 0.54, 0.28), C(0.52, 0.26, 0.12),
    C(0.72, 0.16, 0.12), C(0.20, 0.30, 0.62), C(0.82, 0.66, 0.20), C(0.24, 0.46, 0.26),
    ...SHARED, C(0.26, 0.38, 0.20), C(0.22, 0.32, 0.18),
    C(0.24, 0.16, 0.10), C(0.46, 0.31, 0.18), C(0.50, 0.36, 0.22), C(0.40, 0.41, 0.44), C(0.44, 0.27, 0.14), C(0.88, 0.76, 0.44), C(0.58, 0.47, 0.36)],
  desert: [
    C(0.92, 0.90, 0.84), C(0.18, 0.22, 0.50), C(0.82, 0.71, 0.52), C(0.52, 0.64, 0.80), C(0.68, 0.36, 0.22), C(0.88, 0.82, 0.68),
    C(0.82, 0.77, 0.66), C(0.62, 0.52, 0.40), C(0.86, 0.82, 0.74), C(0.40, 0.34, 0.28),
    C(0.92, 0.90, 0.84), C(0.18, 0.22, 0.50), C(0.82, 0.71, 0.52), C(0.68, 0.36, 0.22),
    C(0.94, 0.92, 0.88), C(0.16, 0.20, 0.48), C(0.80, 0.70, 0.50), C(0.74, 0.26, 0.20),
    C(0.74, 0.53, 0.37), C(0.40, 0.26, 0.17),
    C(0.12, 0.09, 0.07), C(0.20, 0.14, 0.10), C(0.08, 0.07, 0.06), C(0.30, 0.20, 0.12),
    C(0.18, 0.24, 0.56), C(0.74, 0.22, 0.16), C(0.86, 0.66, 0.24), C(0.20, 0.44, 0.44),
    C(0.18, 0.22, 0.50), C(0.80, 0.74, 0.60), C(0.5, 0.5, 0.5), C(0.80, 0.68, 0.48), C(0.72, 0.62, 0.45),
    C(0.30, 0.20, 0.12), C(0.52, 0.35, 0.20), C(0.52, 0.38, 0.24), C(0.42, 0.42, 0.44), C(0.46, 0.28, 0.14), C(0.86, 0.74, 0.44), C(0.66, 0.54, 0.40)],
  // the jungle's natives: the men bare above the waist (their `top`: skin tones, red ochre and white clay paint), wraps
  // of bark cloth, red, yellow and indigo, feathered headbands, bright sashes
  jungle: [
    C(0.40, 0.25, 0.16), C(0.34, 0.21, 0.13), C(0.46, 0.29, 0.18), C(0.52, 0.20, 0.12), C(0.38, 0.24, 0.15), C(0.70, 0.64, 0.56),
    C(0.56, 0.44, 0.30), C(0.50, 0.18, 0.12), C(0.30, 0.22, 0.14), C(0.62, 0.50, 0.22),
    C(0.70, 0.20, 0.14), C(0.86, 0.64, 0.16), C(0.20, 0.24, 0.48), C(0.58, 0.46, 0.30),
    C(0.78, 0.18, 0.12), C(0.16, 0.42, 0.24), C(0.90, 0.72, 0.18), C(0.22, 0.30, 0.62),
    C(0.46, 0.29, 0.18), C(0.28, 0.17, 0.10),
    C(0.06, 0.05, 0.04), C(0.10, 0.07, 0.05), C(0.08, 0.06, 0.05), C(0.16, 0.10, 0.06),
    C(0.82, 0.16, 0.12), C(0.94, 0.70, 0.12), C(0.14, 0.50, 0.30), C(0.20, 0.30, 0.70),
    C(0.52, 0.20, 0.12), C(0.40, 0.30, 0.18), C(0.5, 0.5, 0.5), C(0.44, 0.27, 0.16), C(0.30, 0.42, 0.20),
    C(0.32, 0.20, 0.13), C(0.40, 0.27, 0.16), C(0.46, 0.33, 0.20), C(0.40, 0.40, 0.42), C(0.44, 0.27, 0.14), C(0.80, 0.68, 0.40), C(0.48, 0.36, 0.24)],
  snow: [
    C(0.32, 0.23, 0.16), C(0.24, 0.24, 0.26), C(0.48, 0.15, 0.12), C(0.17, 0.21, 0.34), C(0.58, 0.44, 0.29), C(0.21, 0.30, 0.23),
    C(0.20, 0.18, 0.16), C(0.30, 0.23, 0.16), C(0.16, 0.16, 0.18), C(0.34, 0.29, 0.24),
    C(0.32, 0.23, 0.16), C(0.48, 0.15, 0.12), C(0.17, 0.21, 0.34), C(0.58, 0.44, 0.29),
    C(0.30, 0.22, 0.16), C(0.20, 0.20, 0.22), C(0.50, 0.38, 0.26), C(0.88, 0.86, 0.82),
    C(0.92, 0.76, 0.64), C(0.70, 0.52, 0.40),
    C(0.32, 0.22, 0.14), C(0.14, 0.11, 0.09), C(0.76, 0.62, 0.38), C(0.58, 0.30, 0.14),
    C(0.74, 0.14, 0.12), C(0.18, 0.32, 0.68), C(0.64, 0.10, 0.14), C(0.22, 0.42, 0.72),
    C(0.38, 0.31, 0.26), C(0.22, 0.20, 0.18), C(0.5, 0.5, 0.5), C(0.42, 0.35, 0.27), C(0.54, 0.45, 0.34),
    C(0.18, 0.13, 0.10), C(0.42, 0.30, 0.20), C(0.48, 0.35, 0.22), C(0.42, 0.43, 0.46), C(0.42, 0.26, 0.14), C(0.86, 0.74, 0.44), C(0.80, 0.74, 0.64)],
};

// ---------------------------------------------------------------------------------------------------------------
// The four-legged animals' shapes (sizes in metres for a size of 1), 16 rows of four per kind:
//  0 body: length, height, width, height of its middle
//  1 forequarters: z, y (from the body's middle), girth (of the body's), length
//  2 neck: base z, base y (from the body's middle), length, radius at the base
//  3 neck: angle at the base, at the tip (radians from upright toward forward), radius at the tip, mane height
//  4 head: length, radius, radius of the nose (of the head's), pitch (nose down)
//  5 legs: fore hip z, hind hip z, half the spread, thickness (of the cannon bone, or the wrist)
//  6 legs: fore hip y, hind hip y (from the body's middle), how far behind the hip a hind foot stands (of the hip's
//    height), foot (0 hoof, 1 paw, 2 a bear's flat foot, 3 a camel's pad)
//  7 tail: length, radius, droop at the root, droop at the tip (0 level backward, 1.57 straight down)
//  8 ears: length, width, how far out (radians), how far back
//  9 horns: kind (1 antlers, 2 goat, 3 bison, 4 ram), length, -, -
// 10 coat (rgb), the speed it trots at (m/s)
// 11 second colour (rgb), pattern (1 pale belly and throat, 2 dark shaggy front, 4 woolly)
// 12 dark colour: nose, hooves, horns, mane (rgb); hump height (m)
// 13 tail bushiness, beard (1), wool (1), rears up (1)
// 14 the body's outline (shares of its height): chest deeper below the shoulders, belly tucked up before the hind
//    legs, withers raised over the shoulders, rump raised over the hips (negative: sloping away)
// 15 gait (0 walk, trot, canter, gallop: the hoofed; 1 a dog's lope and rotary gallop, the back flexing; 2 a camel's
//    pace; 3 a bear's amble and rotary gallop; 4 a deer's bounds), thigh (times the leg's thickness), markings (see
//    BEASTS: 1 a deer's pale rump, 2 a wolf's dark saddle, 3 a horse's socks and blaze, 4 a bison's pale cape, 5 a
//    goat's or sheep's dark face and legs, 6 a camel's darker hump, 7 a bear's pale tips), -
// Keep the original wildlife silhouettes. The three species without their own
// wildlife profiles get tailored proportions on both meshes and the cut rig.
const kin = wildlife && wildHerd;
const ANIMALS = {
  10: { // deer
    body: [1.10, 0.44, 0.34, 0.92], chest: [-0.27, 0.02, 1.06, 0.58], neck: [-0.47, 0.11, 0.52, 0.085], neckA: [0.45, 0.22, 0.055, 0],
    head: [0.32, 0.080, 0.46, 0.62], legs: [-0.39, 0.38, 0.10, 0.040], legs2: [-0.06, 0.02, 0.10, 0], tail: [0.16, 0.045, 0.35, 0.70],
    ears: [0.16, 0.085, 0.80, 0.30], horns: [1, 0.58, 0, 0], misc: [0.3, 0, 0, 1],
    ...(wildlife ? {
      coat: { all: [0.55, 0.38, 0.24], snow: [0.46, 0.38, 0.30] }, trot: 2.2,
      second: { all: [0.92, 0.88, 0.80], snow: [0.88, 0.85, 0.80] }, pattern: 1, dark: [0.12, 0.10, 0.08], hump: 0,
    } : {
      coat: { all: [0.42, 0.27, 0.16], snow: [0.36, 0.29, 0.22] }, trot: 2.2,
      second: { all: [0.78, 0.73, 0.64], snow: [0.76, 0.73, 0.68] }, pattern: 1, dark: [0.09, 0.075, 0.06], hump: 0,
    }),
    shape: [0.12, 0.30, 0.06, 0.08], gait: [4, 2.1, 1, 0] },
  11: { // wolf, jackal, coyote
    body: [0.94, 0.38, 0.28, 0.62], chest: [-0.23, 0.03, 1.18, 0.50], neck: [-0.38, 0.08, 0.28, 0.13], neckA: [0.95, 1.25, 0.095, 0],
    head: [0.33, 0.092, 0.38, 0.08], legs: [-0.31, 0.32, 0.085, 0.039], legs2: [0.0, 0.02, 0.14, 1], tail: [0.46, 0.06, 1.0, 1.15],
    ears: [0.14, 0.085, 0.14, 0.0], horns: [0, 0, 0, 0], misc: [0.9, 0, 0, 0],
    ...(wildlife ? {
      coat: { snow: [0.55, 0.55, 0.55], desert: [0.76, 0.57, 0.34], prairie: [0.64, 0.51, 0.37], jungle: [0.80, 0.56, 0.22] }, trot: 2.5,
      second: { snow: [0.88, 0.87, 0.85], desert: [0.92, 0.84, 0.68], prairie: [0.88, 0.81, 0.68], jungle: [0.93, 0.86, 0.70] }, pattern: 1,
    } : {
      coat: { snow: [0.40, 0.40, 0.41], desert: [0.58, 0.42, 0.24], prairie: [0.46, 0.36, 0.25], jungle: [0.64, 0.43, 0.16] }, trot: 2.5,
      second: { snow: [0.74, 0.73, 0.71], desert: [0.78, 0.70, 0.54], prairie: [0.74, 0.68, 0.56], jungle: [0.80, 0.72, 0.56] }, pattern: 1,
    }),

    dark: { snow: [0.16, 0.15, 0.15], desert: [0.30, 0.22, 0.15], prairie: [0.22, 0.18, 0.15], jungle: [0.07, 0.05, 0.04] }, hump: 0,
    shape: [0.18, 0.34, 0.08, -0.04], gait: [1, 2.2, { all: 2, jungle: 9 }, 0],
    // (in the jungle the hunter is a big cat, a jaguar: a rounder head, small round ears, a long thin tail with its
    // end turned up, a golden coat with dark rosettes (markings 9))
    by: { jungle: { head: [0.27, 0.11, 0.72, 0.05], ears: [0.085, 0.075, 0.45, 0.15], tail: [0.78, 0.045, 1.05, 0.55], misc: [0.0, 0, 0, 0], body: [1.02, 0.36, 0.30, 0.56] } } },
  12: { // goat
    ...(kin ? {
      body: [0.90, 0.46, 0.35, 0.56], chest: [-0.24, 0.025, 1.02, 0.44], neck: [-0.33, 0.08, 0.33, 0.10], neckA: [0.75, 0.45, 0.070, 0],
      head: [0.29, 0.093, 0.54, 0.74], legs: [-0.30, 0.31, 0.10, 0.037], legs2: [-0.04, 0.015, 0.10, 0], tail: [0.14, 0.036, -0.74, -0.14],
      ears: [0.128, 0.072, 1.30, 0.27], horns: [2, 0.30, 0, 0], misc: [0, 1, 0, 0],
      shape: [0.12, 0.18, 0.085, 0.04], gait: [0, 2.18, { snow: 0, desert: 5, prairie: 5 }, 0],
    } : {
    body: [0.86, 0.43, 0.33, 0.52], chest: [-0.20, 0.03, 1.08, 0.45], neck: [-0.36, 0.09, 0.28, 0.085], neckA: [0.55, 0.45, 0.065, 0],
    head: [0.26, 0.082, 0.58, 0.75], legs: [-0.28, 0.29, 0.085, 0.040], legs2: [-0.02, 0.02, 0.10, 0], tail: [0.10, 0.03, -0.4, 0.1],
    ears: [0.10, 0.05, 1.15, 0.20], horns: [2, 0.30, 0, 0], misc: [0, 1, 0, 0],
    shape: [0.08, 0.10, 0.04, 0.06], gait: [0, 1.9, { snow: 0, desert: 5, prairie: 5 }, 0],
    }),
    coat: { snow: [0.93, 0.92, 0.88], desert: [0.40, 0.28, 0.18], prairie: [0.62, 0.48, 0.34] }, trot: 2.0,
    second: { snow: [0.93, 0.92, 0.88], desert: [0.86, 0.78, 0.64], prairie: [0.92, 0.90, 0.86] }, pattern: { snow: 0, desert: 1, prairie: 1 },
    dark: { snow: [0.07, 0.07, 0.07], desert: [0.10, 0.08, 0.07], prairie: [0.15, 0.12, 0.10] }, hump: 0, hornLen: { snow: 0.28, desert: 0.52, prairie: 0.38 },
  },
  13: { // camel
    body: [1.55, 0.66, 0.54, 1.55], chest: [-0.40, 0.0, 1.0, 0.60], neck: [-0.70, -0.05, 1.00, 0.12], neckA: [2.05, 0.10, 0.085, 0],
    head: [0.46, 0.11, 0.62, 0.05], legs: [-0.50, 0.52, 0.17, 0.055], legs2: [-0.08, 0.0, 0.06, 3], tail: [0.50, 0.03, 1.2, 1.4],
    ears: [0.07, 0.05, 0.6, 0.4], horns: [0, 0, 0, 0], misc: [0.3, 0, 0, 0],
    ...(wildlife ? {
      coat: { all: [0.78, 0.62, 0.42] }, trot: 2.6, second: [0.88, 0.76, 0.58], pattern: 1, dark: [0.38, 0.28, 0.18], hump: 0.50,
    } : {
      coat: { all: [0.62, 0.48, 0.31] }, trot: 2.6, second: [0.74, 0.62, 0.46], pattern: 1, dark: [0.30, 0.22, 0.14], hump: 0.50,
    }),
    shape: [0.04, 0.32, -0.04, -0.06], gait: [2, 1.9, 6, 0] },
  14: { // bison
    body: [1.80, 0.95, 0.80, 1.05], chest: [-0.45, 0.12, 1.25, 0.90], neck: [-0.85, -0.05, 0.30, 0.28], neckA: [1.85, 2.05, 0.24, 0],
    head: [0.55, 0.25, 0.75, 1.0], legs: [-0.55, 0.60, 0.20, 0.062], legs2: [-0.15, -0.05, 0.08, 0], tail: [0.50, 0.04, 1.3, 1.45],
    ears: [0.10, 0.07, 1.3, 0.3], horns: [3, 0.38, 0, 0], misc: [0.8, 1, 0, 0],
    ...(wildlife ? {
      coat: { all: [0.31, 0.20, 0.12] }, trot: 2.8, second: [0.13, 0.09, 0.06], pattern: 2, dark: [0.07, 0.06, 0.05], hump: 0.35,
    } : {
      coat: { all: [0.22, 0.14, 0.085] }, trot: 2.8, second: [0.10, 0.07, 0.048], pattern: 2, dark: [0.05, 0.045, 0.04], hump: 0.35,
    }),
    shape: [0.22, 0.10, 0.22, -0.18], gait: [0, 1.7, 4, 0] },
  15: { // horse
    body: [1.50, 0.68, 0.48, 1.18], chest: [-0.37, 0.04, 1.06, 0.70], neck: [-0.64, 0.13, 0.80, 0.135], neckA: [0.62, 0.85, 0.09, 0.15],
    head: [0.58, 0.11, 0.60, 1.12], legs: [-0.50, 0.52, 0.14, 0.054], legs2: [-0.05, 0.02, 0.10, 0], tail: [0.80, 0.065, 0.75, 1.40],
    ears: [0.13, 0.06, 0.2, 0.1], horns: [0, 0, 0, 0], misc: [0.7, 0, 0, 1],
    ...(wildlife ? {
      coat: { all: [0.42, 0.21, 0.10] }, trot: 3.5, second: [0.90, 0.90, 0.88], pattern: 0, dark: [0.05, 0.04, 0.04], hump: 0,
    } : {
      coat: { all: [0.32, 0.16, 0.078] }, trot: 3.5, second: [0.80, 0.78, 0.75], pattern: 0, dark: [0.045, 0.038, 0.035], hump: 0,
    }),
    shape: [0.10, 0.10, 0.08, 0.10], gait: [0, 2.2, 3, 0] },
  17: { // bear
    body: [1.30, 0.80, 0.70, 0.84], chest: [-0.30, 0.08, 1.14, 0.75], neck: [-0.58, 0.06, 0.24, 0.24], neckA: [1.20, 1.45, 0.19, 0],
    head: [0.42, 0.21, 0.42, 0.25], legs: [-0.40, 0.42, 0.20, 0.095], legs2: [-0.10, -0.04, 0.0, 2], tail: [0.08, 0.05, 0.9, 1.0],
    ears: [0.10, 0.13, 0.65, 0.0], horns: [0, 0, 0, 0], misc: [0, 0, 0, 1],
    ...(wildlife ? {
      coat: { all: [0.36, 0.24, 0.15], desert: [0.46, 0.33, 0.21], snow: [0.30, 0.21, 0.14] }, trot: 2.5,
      second: { all: [0.52, 0.40, 0.28], snow: [0.62, 0.52, 0.40] }, pattern: 0, dark: [0.10, 0.08, 0.06], hump: 0.14,
    } : {
      coat: { all: [0.26, 0.17, 0.105], desert: [0.34, 0.24, 0.15], snow: [0.22, 0.15, 0.10] }, trot: 2.5,
      second: { all: [0.40, 0.30, 0.20], snow: [0.48, 0.40, 0.30] }, pattern: 0, dark: [0.08, 0.06, 0.045], hump: 0.14,
    }),
    shape: [0.06, 0.02, 0.12, 0.04], gait: [3, 1.5, 7, 0] },
  19: kin ? { // sheep: full fleece with a narrow shorn face, drooping ears and dark stockings
    body: [1.00, 0.62, 0.54, 0.60], chest: [-0.255, 0.045, 1.03, 0.52], neck: [-0.39, 0.11, 0.245, 0.145], neckA: [1.02, 0.78, 0.094, 0],
    head: [0.30, 0.103, 0.68, 0.82], legs: [-0.34, 0.34, 0.135, 0.038], legs2: [-0.10, -0.08, 0.08, 0], tail: [0.17, 0.062, 1.18, 1.45],
    ears: [0.14, 0.085, 1.78, 0.16], horns: [4, 0.28, 0, 0], misc: [0.35, 0, 0.84, 0],
    coat: { all: [0.88, 0.81, 0.70], snow: [0.83, 0.78, 0.71] }, trot: 1.8, second: [0.17, 0.135, 0.11], pattern: 4, dark: [0.075, 0.067, 0.060], hump: 0,
    shape: [0.085, 0.04, 0.06, 0.085], gait: [0, 1.9, 5, 0] } : {
    body: [0.95, 0.56, 0.50, 0.62], chest: [-0.22, 0.02, 1.0, 0.50], neck: [-0.42, 0.08, 0.18, 0.10], neckA: [1.0, 0.9, 0.08, 0],
    head: [0.25, 0.08, 0.60, 0.60], legs: [-0.30, 0.31, 0.10, 0.030], legs2: [-0.12, -0.10, 0.08, 0], tail: [0.12, 0.05, 1.3, 1.4],
    ears: [0.08, 0.045, 1.4, 0.2], horns: [4, 0.22, 0, 0], misc: [0, 0, 1, 0],
    coat: { all: [0.90, 0.87, 0.78] }, trot: 1.8, second: [0.12, 0.11, 0.10], pattern: 4, dark: [0.10, 0.09, 0.08], hump: 0,
    shape: [0.04, 0.02, 0.04, 0.04], gait: [0, 1.3, 5, 0] },
  20: kin ? { // monkey: domed crown, deep shoulders, long forearms and a prehensile tail
    body: [0.44, 0.235, 0.19, 0.32], chest: [-0.115, 0.045, 1.13, 0.22], neck: [-0.17, 0.065, 0.105, 0.085], neckA: [0.66, 0.34, 0.073, 0],
    head: [0.165, 0.103, 0.75, 0.02], legs: [-0.15, 0.145, 0.075, 0.027], legs2: [0.08, -0.035, 0.0, 2], tail: [0.72, 0.024, 0.65, -2.05],
    ears: [0.064, 0.084, 1.40, 0.0], horns: [0, 0, 0, 0], misc: [0.12, 0, 0, 1],
    coat: { all: [0.39, 0.245, 0.135] }, trot: 1.5, second: [0.88, 0.73, 0.52], pattern: 1, dark: [0.10, 0.073, 0.056], hump: 0,
    shape: [0.085, 0.18, 0.075, 0.04], gait: [1, 2.05, 8, 0] } : {
    body: [0.46, 0.25, 0.21, 0.34], chest: [-0.10, 0.03, 1.08, 0.26], neck: [-0.20, 0.07, 0.08, 0.075], neckA: [0.35, 0.55, 0.065, 0],
    head: [0.17, 0.088, 0.66, 0.05], legs: [-0.16, 0.17, 0.085, 0.030], legs2: [0.07, -0.03, 0.0, 2], tail: [0.62, 0.022, 0.25, -1.25],
    ears: [0.05, 0.05, 1.35, 0.0], horns: [0, 0, 0, 0], misc: [0, 0, 0, 1],
    coat: { all: [0.33, 0.23, 0.14] }, trot: 1.5, second: [0.80, 0.66, 0.52], pattern: 1, dark: [0.11, 0.08, 0.07], hump: 0,
    shape: [0.02, 0.08, 0.03, 0.0], gait: [1, 1.5, 8, 0] },
};
const PLACES = ['prairie', 'desert', 'snow', 'jungle'];
const byPlace = (v, place) => (Array.isArray(v) || typeof v !== 'object') ? v : (v[place] ?? v.all ?? v.prairie);

function animalTable(place) {
  const t = new Float32Array(176 * 4);
  for (const k in ANIMALS) {
    const a0 = ANIMALS[k], o = (k - 10) * 64, a = { ...a0, ...(a0.by && a0.by[place] || {}) };
    const rows = [a.body, a.chest, a.neck, a.neckA, a.head, a.legs, a.legs2, a.tail, a.ears,
      [a.horns[0], a.hornLen ? byPlace(a.hornLen, place) : a.horns[1], 0, 0],
      [...byPlace(a.coat, place), a.trot], [...byPlace(a.second, place), byPlace(a.pattern, place)], [...byPlace(a.dark, place), a.hump], a.misc,
      a.shape, a.gait.map(g => byPlace(g, place))];
    rows.forEach((r, i) => t.set(r, o + i * 4));
  }
  return t;
}

// ---------------------------------------------------------------------------------------------------------------
// For the game: sizes to aim at, and how fast the gait turns over.
const rotXv = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
function neckLine(a0, a1, L) {
  const k = a1 - a0;
  if (Math.abs(k) < 0.01) return [0, Math.cos(a0) * L, -Math.sin(a0) * L];
  return [0, (Math.sin(a1) - Math.sin(a0)) / k * L, (Math.cos(a1) - Math.cos(a0)) / k * L];
}
// Where an animal's head is, standing, for a size of 1 (its own frame: forward -z): [y, z] of the middle of the head.
function animalHead(kind) {
  const a = ANIMALS[kind]; if (!a) return [0.3, -0.2];
  const B = a.body, N = a.neck, NA = a.neckA, H = a.head;
  const tip = neckLine(NA[0], NA[1], N[2]);
  const hs = [2 * H[1], 2 * H[1], H[0]];
  const back = rotXv([0, -0.15 * hs[1], -0.32 * hs[2]], -H[3]);
  return [B[3] + N[1] + tip[1] + back[1], N[0] + tip[2] + back[2]];
}
// How big each kind stands, for a size of 1 (m): height (to the top of the head or the back, whichever is higher),
// the middle of the body (aim here), the head's height, length (nose to tail), width.
export function folkBody(kind) {
  if (kind >= 0 && kind <= 3) return { height: 1.74, middle: 1.15, head: 1.62, length: 0.30, width: 0.48 };
  if (kind === 16) return { height: 0.30, middle: 0.14, head: 0.22, length: 0.40, width: 0.14 };
  if (kind === 18) return { height: 0.28, middle: 0.17, head: 0.22, length: 0.45, width: 0.85 };
  const a = ANIMALS[kind]; if (!a) return { height: 1, middle: 0.5, head: 1, length: 1, width: 0.5 };
  const h = animalHead(kind);
  return { height: Math.max(h[0] + a.head[1], a.body[3] + a.body[1] / 2 + (a.hump || 0)), middle: a.body[3], head: h[0],
    length: Math.max(a.body[0] / 2 - h[1] + a.head[0] / 2, a.body[0]) + a.tail[0] * 0.5, width: a.body[2] };
}
// A four-legged animal's stride (m a cycle: each foot lands once): longer as it goes faster, for its legs' length, as
// a horse's runs from 1.8 m walking to 5 m at a gallop. BEASTS (wgsl/folk.js) works out the same to set its feet down
// where they stay put.
function beastStride(kind, speed, scale) {
  const a = ANIMALS[kind], leg = (a ? a.body[3] + a.legs2[0] : 0.8) * scale;
  return leg * (1.25 + 0.85 * speed / Math.sqrt(9.8 * leg));
}
// How fast to turn a creature's gait phase (radians per second) so its feet do not slide: one cycle is a pair of
// strides, longer as it goes faster.
export function folkPhaseRate(kind, speed, scale = 1) {
  if (speed <= 0) return 0;
  let L;
  if (kind >= 0 && kind <= 3) L = (0.8 + 0.45 * Math.min(speed / scale, 7)) * scale;     // (as the feet in folkpose.js)
  else if (kind === 18) return 2 * Math.PI * 3.2;                       // a bird beats its wings about three times a second
  else if (kind === 16) L = (0.25 + 0.18 * speed) * scale;               // a rabbit: one hop a cycle
  else L = beastStride(kind, speed, scale);
  return 2 * Math.PI * speed / L;
}

// ---------------------------------------------------------------------------------------------------------------
// Meshes. Creatures and thrown things: position (3), normal (3), part, weight. Triangles face outward (the side the
// normals point to is the front, culled behind).
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = hyp3(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function mesh() {
  const v = [], idx = [];
  const m = {
    v, idx,
    vert(p, nr, part, w = 0) { const n = norm(nr); v.push(p[0], p[1], p[2], n[0], n[1], n[2], part, w); return v.length / 8 - 1; },
    // (wound so that it faces the way its normals point)
    tri(a, b, c) {
      const P = i => [v[i * 8], v[i * 8 + 1], v[i * 8 + 2]], N = i => [v[i * 8 + 3], v[i * 8 + 4], v[i * 8 + 5]];
      const cr = cross(sub(P(b), P(a)), sub(P(c), P(a)));
      if (dot(cr, add(add(N(a), N(b)), N(c))) < 0) idx.push(a, c, b); else idx.push(a, b, c);
    },
    // a flat face (both sides when two)
    face(pts, nr, part, w = 0, twoSided = false) {
      const ids = pts.map(p => m.vert(p, nr, part, w));
      for (let i = 1; i < ids.length - 1; i++) m.tri(ids[0], ids[i], ids[i + 1]);
      if (twoSided) { const back = pts.map(p => m.vert(p, mul(nr, -1), part, w)); for (let i = 1; i < back.length - 1; i++) m.tri(back[0], back[i], back[i + 1]); }
    },
  };
  return m;
}
// A tube through points, each { p, r (a radius, or [across, other way]), w }; a radius of 0 closes it to a point.
function tube(m, part, pts, seg, { ref = null, phase = 0 } = {}) {
  const n = pts.length;
  const dir = norm(sub(pts[n - 1].p, pts[0].p));
  const R = ref || (Math.abs(dir[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]);
  const rr = q => Array.isArray(q.r) ? (q.r[0] + q.r[1]) / 2 : q.r;
  const rings = [];
  for (let i = 0; i < n; i++) {
    const { p, r, w = 0 } = pts[i];
    const pa = pts[Math.max(i - 1, 0)], pb = pts[Math.min(i + 1, n - 1)];
    const t = norm(sub(pb.p, pa.p));
    const ru = Array.isArray(r) ? r[0] : r, rv = Array.isArray(r) ? r[1] : r;
    if (ru <= 0) { rings.push(m.vert(p, i === 0 ? mul(t, -1) : t, part, w)); continue; }
    const slope = (rr(pb) - rr(pa)) / (Math.hypot(...sub(pb.p, pa.p)) || 1);
    const U = norm(sub(R, mul(t, dot(R, t)))), V = cross(U, t);
    const ring = [];
    for (let k = 0; k < seg; k++) {
      const a = k / seg * 2 * Math.PI + phase, c = Math.cos(a), s = Math.sin(a);
      const pos = add(p, add(mul(U, c * ru), mul(V, s * rv)));
      const nr = add(norm(add(mul(U, c / ru), mul(V, s / rv))), mul(t, -slope));
      ring.push(m.vert(pos, nr, part, w));
    }
    rings.push(ring);
  }
  for (let i = 0; i < n - 1; i++) {
    const A = rings[i], B = rings[i + 1];
    if (typeof A === 'number' && typeof B === 'number') continue;
    for (let k = 0; k < seg; k++) {
      const k1 = (k + 1) % seg;
      if (typeof A === 'number') m.tri(A, B[k], B[k1]);
      else if (typeof B === 'number') m.tri(A[k], A[k1], B);
      else { m.tri(A[k], A[k1], B[k]); m.tri(A[k1], B[k1], B[k]); }
    }
  }
}
// An egg shape about c with radii r (x, y, z), its rings round the axis ('y' or 'z'); normals exact.
function blob(m, part, c, r, seg, rings, { axis = 'y', w = 0, phase = 0, squash = null } = {}) {
  const first = m.v.length / 8;
  const pts = [];
  for (let j = 0; j <= rings + 1; j++) {
    const th = Math.PI * j / (rings + 1), al = -Math.cos(th), rad = Math.sin(th) * (squash ? squash(al) : 1);
    if (axis === 'y') pts.push({ p: [c[0], c[1] + al * r[1], c[2]], r: rad < 1e-6 ? 0 : [r[0] * rad, r[2] * rad], w });
    else pts.push({ p: [c[0], c[1], c[2] + al * r[2]], r: rad < 1e-6 ? 0 : [r[0] * rad, r[1] * rad], w });
  }
  tube(m, part, pts, seg, { phase });
  for (let i = first; i < m.v.length / 8; i++) {
    const d = [m.v[i * 8] - c[0], m.v[i * 8 + 1] - c[1], m.v[i * 8 + 2] - c[2]];
    const n = norm([d[0] / (r[0] * r[0]), d[1] / (r[1] * r[1]), d[2] / (r[2] * r[2])]);
    m.v[i * 8 + 3] = n[0]; m.v[i * 8 + 4] = n[1]; m.v[i * 8 + 5] = n[2];
  }
}
function octa(m, part, c, r, w = 0, jitter = 0, seed = 1) {
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(d => add(c, mul(d, r * (1 - jitter + 2 * jitter * rnd()))));
  const F = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
  for (const f of F) { const a = P[f[0]], b = P[f[1]], d = P[f[2]]; const nr = norm(sub(add(add(a, b), d), mul(c, 3))); m.tri(m.vert(a, nr, part, w), m.vert(b, nr, part, w), m.vert(d, nr, part, w)); }
}

// People (see PEOPLE in wgsl/folk.js for the parts, and folkpose.js for the skeleton). A sturdy, slightly toy-like
// build, the head a little large, so that a figure still reads as a person when it is only a few pixels tall.
// Weights: torso 0 moves with the pelvis .. 1 with the chest; legs 0 thigh, 0.5 knee, 1 shin, 2 foot; arms 0 upper,
// 0.5 elbow, 1 forearm and hand; skirt 0 waist .. 1 hem; the bowstring 1 at its middle.
// Two of them, as of the animals: the fine one, and a coarse one (about a quarter of the triangles) for a city's
// people seen from further off than COARSE_PEOPLE, where a street holds a hundred of them a few pixels tall. The
// coarse one has the same parts and weights, so the same poses and the same shader move it; it leaves out what does
// not show at that size (nose, ears, fists, the bow and its quiver, tools, club, stone).
function buildPeople(fine = true) {
  const m = mesh();
  const S = (f, c) => fine ? f : c;
  // 0 torso: hips, waist, chest, shoulders, neck
  tube(m, 0, S([{ p: [0, 0.79, 0.0], r: 0, w: 0 }, { p: [0, 0.83, 0.0], r: [0.135, 0.095], w: 0 }, { p: [0, 0.93, 0.0], r: [0.158, 0.108], w: 0 },
    { p: [0, 1.05, 0.0], r: [0.142, 0.098], w: 0.35 }, { p: [0, 1.18, 0.0], r: [0.158, 0.108], w: 0.8 }, { p: [0, 1.30, -0.005], r: [0.182, 0.118], w: 1 },
    { p: [0, 1.395, 0.0], r: [0.19, 0.108], w: 1 }, { p: [0, 1.45, 0.0], r: [0.12, 0.08], w: 1 }, { p: [0, 1.49, 0.0], r: [0.055, 0.052], w: 1 },
    { p: [0, 1.56, 0.0], r: [0.05, 0.048], w: 1 }, { p: [0, 1.57, 0.0], r: 0, w: 1 }],
    [{ p: [0, 0.79, 0.0], r: 0, w: 0 }, { p: [0, 0.88, 0.0], r: [0.156, 0.108], w: 0 }, { p: [0, 1.06, 0.0], r: [0.146, 0.1], w: 0.35 },
      { p: [0, 1.36, 0.0], r: [0.192, 0.116], w: 1 }, { p: [0, 1.48, 0.0], r: [0.07, 0.06], w: 1 }, { p: [0, 1.57, 0.0], r: 0, w: 1 }]),
    S(8, 5), { ref: [1, 0, 0], phase: Math.PI / S(8, 5) });
  // 1 head: round, the jaw a little narrower, the chin forward
  blob(m, 1, [0, 1.628, -0.004], [0.104, 0.124, 0.114], S(12, 5), S(6, 2), { phase: Math.PI / 2, squash: al => al < 0 ? 1 - 0.16 * al * al : 1 });
  // 18 nose: a small wedge
  if (fine) { const tip = [0, 1.607, -0.142], b = [[-0.021, 1.632, -0.108], [0.021, 1.632, -0.108], [0, 1.592, -0.112]];
    m.tri(m.vert(b[0], [-0.6, 0.3, -0.7], 18), m.vert(b[1], [0.6, 0.3, -0.7], 18), m.vert(tip, [0, 0.4, -1], 18));
    m.tri(m.vert(b[1], [0.7, -0.3, -0.6], 18), m.vert(b[2], [0, -0.7, -0.6], 18), m.vert(tip, [0.3, -0.3, -1], 18));
    m.tri(m.vert(b[2], [0, -0.7, -0.6], 18), m.vert(b[0], [-0.7, -0.3, -0.6], 18), m.vert(tip, [-0.3, -0.3, -1], 18)); }
  // 19 ears
  if (fine) for (const s of [-1, 1]) blob(m, 19, [0.104 * s, 1.622, 0.008], [0.016, 0.034, 0.026], 4, 1, { phase: Math.PI / 4 });
  // 17 hair down the back (reshaped in the shader: long, a bun, a braid, or none)
  tube(m, 17, S([{ p: [0, 1.73, 0.03], r: 0, w: 0 }, { p: [0, 1.70, 0.075], r: [0.098, 0.06], w: 0 }, { p: [0, 1.58, 0.105], r: [0.104, 0.05], w: 0.5 },
    { p: [0, 1.44, 0.105], r: [0.09, 0.04], w: 1 }, { p: [0, 1.36, 0.1], r: 0, w: 1 }],
    [{ p: [0, 1.73, 0.03], r: 0, w: 0 }, { p: [0, 1.66, 0.09], r: [0.102, 0.058], w: 0.2 }, { p: [0, 1.44, 0.105], r: [0.09, 0.04], w: 1 }, { p: [0, 1.36, 0.1], r: 0, w: 1 }]),
    S(6, 4), { ref: [1, 0, 0] });
  // 2, 3 legs: thigh, knee, calf, ankle; then the foot (a shoe) along the ground
  for (const [part, x] of [[2, -0.095], [3, 0.095]]) {
    tube(m, part, S([{ p: [x, 1.0, 0], r: 0.075, w: 0 }, { p: [x, 0.86, 0], r: 0.082, w: 0 }, { p: [x, 0.68, 0.0], r: 0.07, w: 0 },
      { p: [x, 0.50, 0.0], r: 0.056, w: 0.5 }, { p: [x, 0.36, 0.008], r: 0.057, w: 1 }, { p: [x, 0.17, 0.004], r: 0.044, w: 1 },
      { p: [x, 0.09, 0.0], r: 0.046, w: 1.5 }],
      [{ p: [x, 1.0, 0], r: 0.08, w: 0 }, { p: [x, 0.50, 0.0], r: 0.062, w: 0.5 }, { p: [x, 0.09, 0.0], r: 0.05, w: 1.5 }]), S(8, 4), { ref: [1, 0, 0] });
    tube(m, part, S([{ p: [x, 0.05, 0.075], r: 0, w: 2 }, { p: [x, 0.05, 0.062], r: [0.045, 0.05], w: 2 }, { p: [x, 0.055, -0.02], r: [0.052, 0.055], w: 2 },
      { p: [x, 0.04, -0.12], r: [0.048, 0.04], w: 2 }, { p: [x, 0.035, -0.165], r: 0, w: 2 }],
      [{ p: [x, 0.05, 0.075], r: 0, w: 2 }, { p: [x, 0.055, -0.02], r: [0.054, 0.056], w: 2 }, { p: [x, 0.035, -0.165], r: 0, w: 2 }]), S(6, 3), { ref: [1, 0, 0], phase: Math.PI / 6 });
  }
  // 4, 5 arms: shoulder, upper arm, elbow, forearm; then a fist
  for (const [part, s] of [[4, -1], [5, 1]]) {
    tube(m, part, S([{ p: [0.205 * s, 1.465, 0], r: 0, w: 0 }, { p: [0.21 * s, 1.425, 0], r: 0.066, w: 0 }, { p: [0.21 * s, 1.30, 0], r: 0.058, w: 0 },
      { p: [0.21 * s, 1.12, 0], r: 0.049, w: 0.5 }, { p: [0.21 * s, 1.0, -0.004], r: 0.047, w: 1 }, { p: [0.21 * s, 0.875, 0], r: 0.036, w: 1 },
      { p: [0.21 * s, 0.86, 0], r: 0, w: 1 }],
      [{ p: [0.205 * s, 1.465, 0], r: 0, w: 0 }, { p: [0.21 * s, 1.40, 0], r: 0.068, w: 0 }, { p: [0.21 * s, 1.12, 0], r: 0.053, w: 0.5 },
        { p: [0.21 * s, 0.84, 0], r: 0.044, w: 1 }, { p: [0.21 * s, 0.78, 0], r: 0, w: 1 }]), S(8, 3), { ref: [1, 0, 0] });
    if (fine) blob(m, part, [0.21 * s, 0.825, -0.006], [0.036, 0.05, 0.044], 5, 2, { w: 1, phase: Math.PI / 5 });
  }
  // 6 a brimmed hat (straw or felt)
  tube(m, 6, [{ p: [0, 1.705, 0.0], r: 0 }, { p: [0, 1.705, 0.0], r: 0.215 }, { p: [0, 1.722, 0.0], r: 0.212 }, { p: [0, 1.728, 0.0], r: 0.12 },
    { p: [0, 1.835, 0.0], r: 0.104 }, { p: [0, 1.845, 0.0], r: 0 }].filter((q, i) => fine || i !== 2), S(8, 5), { ref: [1, 0, 0] });
  // 7 a cover over the head (reshaped in the shader: head cloth, fur hat, helmet, hood, bonnet, turban)
  blob(m, 7, [0, 1.635, 0.004], [0.128, 0.13, 0.136], S(8, 5), S(4, 2), { phase: Math.PI / 2 });
  // 8 skirt, robe or coat below the waist (fuller flowing drape)
  tube(m, 8, [{ p: [0, 1.04, 0.0], r: [0.152, 0.106], w: 0 }, { p: [0, 0.86, 0.0], r: [0.19, 0.14], w: 0.25 }, { p: [0, 0.48, 0.0], r: [0.23, 0.18], w: 0.65 }, { p: [0, 0.10, 0.0], r: [0.275, 0.225], w: 1 }], S(14, 6), { ref: [1, 0, 0], phase: Math.PI / S(14, 6) });
  // 9 scarf (or a collar)
  tube(m, 9, [{ p: [0, 1.43, 0.0], r: [0.13, 0.095] }, { p: [0, 1.535, 0.0], r: [0.078, 0.072] }], S(10, 5), { ref: [1, 0, 0] });
  // 10 spear (in its own frame: y along it, the hand at 0)
  tube(m, 10, S([{ p: [0, -1.0, 0], r: 0 }, { p: [0, -0.98, 0], r: 0.018 }, { p: [0, 1.34, 0], r: 0.018 }, { p: [0, 1.36, 0], r: 0.036 }, { p: [0, 1.64, 0], r: 0 }],
    [{ p: [0, -1.0, 0], r: 0.022 }, { p: [0, 1.36, 0], r: 0.034 }, { p: [0, 1.64, 0], r: 0 }]), 3);
  if (fine) {
    // 11 bow, 12 its string (the middle follows the drawing hand), 13 quiver on the back
    { const pts = []; for (let k = -2; k <= 2; k++) pts.push({ p: [0, 0.68 * k / 2, 0.16 * (k / 2) ** 2], r: 0.018 - 0.004 * Math.abs(k) });
      tube(m, 11, pts, 3, { ref: [1, 0, 0] }); }
    tube(m, 12, [{ p: [0, 0.68, 0.16], r: 0.005, w: 0 }, { p: [0, 0, 0.16], r: 0.005, w: 1 }, { p: [0, -0.68, 0.16], r: 0.005, w: 0 }], 3, { ref: [1, 0, 0] });
    tube(m, 13, [{ p: [0.10, 0.99, 0.15], r: 0 }, { p: [0.10, 1.0, 0.15], r: 0.050 }, { p: [-0.06, 1.385, 0.17], r: 0.055 }, { p: [-0.065, 1.405, 0.17], r: 0.072 },
      { p: [-0.08, 1.50, 0.17], r: 0 }], 4);
    // 14 a tool's shaft (pitchfork, hoe, axe), 20 fork tines, 21 hoe blade, 22 axe head (in the tool's frame)
    tube(m, 14, [{ p: [0, -0.3, 0], r: 0 }, { p: [0, -0.28, 0], r: 0.017 }, { p: [0, 1.0, 0], r: 0.017 }], 3);
    tube(m, 20, [{ p: [-0.10, 0.99, 0], r: 0.013 }, { p: [0.10, 0.99, 0], r: 0.013 }], 3, { ref: [0, 0, 1] });
    for (const x of [-0.09, 0, 0.09]) tube(m, 20, [{ p: [x, 0.99, 0], r: 0.011 }, { p: [x * 1.1, 1.30, -0.01], r: 0 }], 3);
    m.face([[-0.09, 1.0, 0.0], [0.09, 1.0, 0.0], [0.08, 0.99, 0.2], [-0.08, 0.99, 0.2]], [0, 1, 0], 21, 0, true);
    m.face([[0, 0.92, 0.0], [0, 1.02, 0.0], [0, 0.99, 0.16], [0, 0.86, 0.16]], [1, 0, 0], 22, 0, true);
    // 15 club (hanging from the hand), 16 a stone in the hand
    tube(m, 15, [{ p: [0, -0.06, 0], r: 0 }, { p: [0, -0.04, 0], r: 0.022 }, { p: [0, 0.30, 0], r: 0.033 }, { p: [0, 0.53, 0], r: 0.056 }, { p: [0, 0.63, 0], r: 0 }], 4);
    octa(m, 16, [0, 0.035, 0], 0.045, 0, 0.25, 7);
  }
  // 23 a jar (on the head) or a bucket (in the hand): its own frame, the base at 0
  tube(m, 23, S([{ p: [0, 0, 0], r: 0 }, { p: [0, 0.0, 0], r: 0.075 }, { p: [0, 0.10, 0], r: 0.12 }, { p: [0, 0.22, 0], r: 0.1 }, { p: [0, 0.27, 0], r: 0.05 },
    { p: [0, 0.31, 0], r: 0.06 }, { p: [0, 0.31, 0], r: 0 }],
    [{ p: [0, 0.0, 0], r: 0.08 }, { p: [0, 0.11, 0], r: 0.122 }, { p: [0, 0.28, 0], r: 0.058 }, { p: [0, 0.31, 0], r: 0 }]), S(7, 4));
  // 25 an arrow on the string (y along it from the nock)
  if (fine) tube(m, 25, [{ p: [0, 0, 0], r: 0 }, { p: [0, 0.01, 0], r: 0.007 }, { p: [0, 0.70, 0], r: 0.007 }, { p: [0, 0.70, 0], r: 0.016 }, { p: [0, 0.76, 0], r: 0 }], 3);
  // 24 a bundle of firewood (on the shoulder, along x)
  for (const [y, z] of S([[0, 0], [0.07, 0.03], [0.02, 0.075], [0.08, -0.04]], [[0.01, 0.03], [0.075, -0.01]])) {
    const r = S(0.038, 0.05);
    tube(m, 24, [{ p: [-0.45, y, z], r: 0 }, { p: [-0.44, y, z], r }, { p: [0.42, y, z], r }, { p: [0.43, y, z], r: 0 }], S(4, 3), { ref: [0, 1, 0] });
  }
  return m;
}

// Four-legged animals, each part at a unit size (see BEASTS in wgsl/folk.js). Two of them: a fine one for those near
// the eye, and a coarse one (about a quarter of the triangles) for those far off, where a fine one would only cost
// the graphics chip tiny triangles it shades several times over.
function buildBeasts(fine = true) {
  const m = mesh();
  const S = (f, c) => fine ? f : c;
  // 0 body, 1 forequarters: a barrel 0.5 round, 1 long, its ends rounded (the shader gives each kind its outline)
  const barrel = (part, seg, zs) => tube(m, part, zs.map(z => { const r = 0.245 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * z), 3)), 0.42); return { p: [0, 0, z], r: r < 1e-3 ? 0 : r }; }),
    seg, { ref: [1, 0, 0], phase: Math.PI / seg });
  barrel(0, S(wildlife ? 10 : 14, 6), S([-0.5, -0.475, -0.40, -0.27, -0.10, 0.08, 0.24, 0.37, 0.45, 0.49, 0.5], [-0.5, -0.43, -0.15, 0.22, 0.44, 0.5]));
  barrel(1, S(wildlife ? 8 : 12, 5), S([-0.5, -0.45, -0.28, 0.0, 0.25, 0.42, 0.5], [-0.5, -0.35, 0.2, 0.5]));
  // 2 hump
  tube(m, 2, fine && fur ? [{ p: [0, -0.3, 0], r: 1.0 }, { p: [0, 0.2, 0], r: 0.90 }, { p: [0, 0.55, 0], r: 0.66 }, { p: [0, 0.82, 0], r: 0.38 }, { p: [0, 0.96, 0], r: 0.14 }, { p: [0, 1.0, 0], r: 0 }]
    : [{ p: [0, -0.3, 0], r: 1.0 }, { p: [0, 0.4, 0], r: 0.78 }, { p: [0, 1.0, 0], r: 0 }], S(fur ? 9 : wildlife ? 7 : 10, 5));
  // 3 neck (rings round the unit circle, from its base at 0 to its tip at 1)
  tube(m, 3, S(wildlife ? [0, 0.25, 0.5, 0.75, 1.0] : [0, 0.2, 0.4, 0.6, 0.8, 1.0], [0, 0.5, 1.0]).map(y => ({ p: [0, y, 0], r: 1 })), S(wildlife ? 7 : 10, 4), { ref: [1, 0, 0], phase: Math.PI / (wildlife ? 7 : 10) });
  // 12 mane: a thin crest along the neck
  { const rows = S([0, 0.33, 0.67, 1.0], [0, 1.0]).map(s => [[-1, s, 0], [1, s, 0], [1, s, 1], [-1, s, 1]]);
    const nrm = [[-1, 0, -0.3], [1, 0, -0.3], [1, 0, 0.6], [-1, 0, 0.6]];
    const ids = rows.map(r => r.map((p, i) => m.vert(p, nrm[i], 12)));
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < 4; i++) { const a = ids[j][i], b = ids[j][(i + 1) % 4], c = ids[j + 1][i], d = ids[j + 1][(i + 1) % 4]; m.tri(a, b, c); m.tri(b, d, c); } }
  // 4 head (1 long, 0.5 round; the shader narrows the nose), 5 jaw
  tube(m, 4, S([{ p: [0, 0.10, 0.50], r: 0 }, { p: [0, 0.10, 0.44], r: [0.30, 0.30] }, { p: [0, 0.06, 0.30], r: [0.48, 0.46] }, { p: [0, 0.03, 0.06], r: [0.50, 0.48] },
    { p: [0, 0.02, -0.18], r: [0.46, 0.42] }, { p: [0, 0.03, -0.40], r: [0.44, 0.36] }, { p: [0, 0.0, -0.49], r: [0.24, 0.2] }, { p: [0, 0.0, -0.51], r: 0 }],
    [{ p: [0, 0.10, 0.50], r: 0 }, { p: [0, 0.04, 0.2], r: [0.5, 0.48] }, { p: [0, 0.03, -0.40], r: [0.44, 0.36] }, { p: [0, 0.0, -0.51], r: 0 }]),
    S(wildlife ? 7 : 10, 4), { ref: [1, 0, 0], phase: Math.PI / 2 });
  if (fine) tube(m, 5, [{ p: [0, -0.20, 0.12], r: 0 }, { p: [0, -0.25, 0.0], r: [0.30, 0.11] }, { p: [0, -0.30, -0.38], r: [0.24, 0.08] }, { p: [0, -0.28, -0.47], r: 0 }], wildlife ? 5 : 6, { ref: [1, 0, 0] });
  // 6 ears (weight: the side, -1 left, 1 right), built at the origin
  for (const s of [-1, 1]) tube(m, 6, S([{ p: [0, -0.05, 0], r: [0.30, 0.18], w: s }, { p: [0, 0.45, 0], r: [0.5, 0.26], w: s }, { p: [0, 1.0, 0], r: 0, w: s }],
    [{ p: [0, -0.05, 0], r: [0.4, 0.2], w: s }, { p: [0, 1.0, 0], r: 0, w: s }]), S(wildlife ? 4 : 6, 3), { ref: [1, 0, 0], phase: Math.PI / 4 });
  // 7 antlers: a beam each side, with tines
  for (const s of [-1, 1]) {
    tube(m, 7, [{ p: [s * 0.10, -0.05, 0.02], r: 0.085 }, { p: [s * 0.36, 0.36, 0.12], r: 0.075 }, { p: [s * 0.54, 0.74, 0.06], r: 0.06 }, { p: [s * 0.56, 1.04, -0.10], r: 0.04 },
      { p: [s * 0.50, 1.18, -0.22], r: 0 }], 3);
    tube(m, 7, [{ p: [s * 0.35, 0.34, 0.11], r: 0.05 }, { p: [s * 0.30, 0.62, -0.22], r: 0 }], 3);
    if (fine) {
      tube(m, 7, [{ p: [s * 0.53, 0.72, 0.05], r: 0.045 }, { p: [s * 0.74, 0.98, -0.02], r: 0 }], 3);
      tube(m, 7, [{ p: [s * 0.55, 0.92, -0.02], r: 0.035 }, { p: [s * 0.40, 1.12, -0.10], r: 0 }], 3);
    }
  }
  // 8 goat horns: back-swept
  for (const s of [-1, 1]) tube(m, 8, kin ? [
    { p: [s * 0.10, -0.07, 0.0], r: 0.108 }, { p: [s * 0.19, 0.42, 0.10], r: 0.084 },
    { p: [s * 0.27, 0.70, 0.41], r: 0.049 }, { p: [s * 0.29, 0.79, 0.81], r: 0 },
  ] : [{ p: [s * 0.12, -0.05, 0.0], r: 0.13 }, { p: [s * 0.16, 0.45, 0.20], r: 0.095 }, { p: [s * 0.15, 0.72, 0.55], r: 0.05 }, { p: [s * 0.13, 0.80, 0.90], r: 0 }], 3);
  // 9 bison horns: short, out to the side and up
  for (const s of [-1, 1]) tube(m, 9, [{ p: [s * 0.28, 0, 0], r: 0.15 }, { p: [s * 0.62, 0.02, 0], r: 0.11 }, { p: [s * 0.80, 0.25, -0.05], r: 0.07 }, { p: [s * 0.82, 0.48, -0.10], r: 0 }], 3);
  // 10 ram's horns: curled round beside the ears
  for (const s of [-1, 1]) {
    const pts = [], n = S(5, 3);
    for (let i = 0; i <= n; i++) {
      const t = i / n, ph = Math.PI / 2 - t * 1.65 * Math.PI, R = 0.34 * (1 - 0.45 * t);
      pts.push({ p: [s * (0.20 + (kin ? 0.39 : 0.32) * t), -0.18 + R * Math.sin(ph), (kin ? 0.035 : 0.16) + R * Math.cos(ph)], r: i === n ? 0 : 0.13 * (1 - 0.6 * t) });
    }
    tube(m, 10, pts, 3, { ref: [1, 0, 0] });
  }
  // 11 beard (in the head's frame)
  tube(m, 11, [{ p: [0, -0.30, -0.18], r: 0.10 }, { p: [0, -0.55, -0.22], r: 0.065 }, { p: [0, -0.78, -0.24], r: 0 }], S(4, 3));
  // 13 tail (rings round the unit circle along z, from its root at 0 to its tip at 1)
  tube(m, 13, S([0, 0.25, 0.5, 0.75, 1.0], [0, 0.5, 1.0]).map(z => ({ p: [0, 0, z], r: 1 })).concat([{ p: [0, 0, 1.08], r: 0 }]), S(wildlife ? 5 : 7, 3), { ref: [1, 0, 0], phase: Math.PI / 4 });
  // 20..23 legs: left fore, right fore, left hind, right hind. Each is a jointed column the shader bends to put its
  // foot where the gait wants it: y runs from 0 at the hip down to -3 at the ground, a unit down each bone (the
  // upper leg, the cannon, the pastern and hoof, or the paw); the rings are unit circles the shader sizes.
  const legS = S(fur ? [0, 0.12, 0.34, 0.72, 1.0, 1.3, 1.7, 2.0, 2.3, 2.6, 2.84, 2.96, 3.0] : [0, 0.35, 0.72, 1.0, 1.3, 1.7, 2.0, 2.3, 2.6, 2.84, 2.96, 3.0], [0, 1.0, 2.0, 2.8, 3.0]);
  for (let li = 0; li < 4; li++) {
    tube(m, 20 + li, legS.map((s, i) => ({ p: [0, -s, 0], r: i === legS.length - 1 ? 0 : 1, w: s })), S(wildlife ? 6 : 8, 3), { ref: [1, 0, 0], phase: Math.PI / S(wildlife ? 6 : 8, 3) });
  }
  return m;
}

// Birds and rabbits, in metres for a size of 1 (see SMALL in wgsl/folk.js).
function buildSmall() {
  if (!wildlife) return small1153();
  const m = mesh();
  // ---- a bird (a crow's size; the shader grows ravens, hawks and vultures)
  blob(m, 0, [0, 0.165, 0.0], [0.062, 0.058, 0.15], 6, 2, { axis: 'z', phase: Math.PI / 6 });
  octa(m, 1, [0, 0.215, -0.165], 0.045);
  tube(m, 2, [{ p: [0, 0.212, -0.20], r: 0.016 }, { p: [0, 0.205, -0.255], r: 0 }], 3, { ref: [1, 0, 0] });
  m.face([[-0.05, 0.17, 0.12], [0.05, 0.17, 0.12], [0.07, 0.16, 0.27], [-0.07, 0.16, 0.27]], [0, 1, 0], 3, 0, true);
  for (const s of [-1, 1]) {
    m.face([[s * 0.04, 0.19, -0.065], [s * 0.25, 0.19, -0.06], [s * 0.25, 0.19, 0.075], [s * 0.04, 0.19, 0.09]], [0, 1, 0], 4, s, true);
    m.face([[s * 0.25, 0.19, -0.06], [s * 0.44, 0.19, -0.005], [s * 0.45, 0.19, 0.045], [s * 0.25, 0.19, 0.075]], [0, 1, 0], 5, s, true);
    tube(m, 6, [{ p: [s * 0.025, 0.12, 0.01], r: 0.008, w: s }, { p: [s * 0.03, 0.0, 0.0], r: 0, w: s }], 3);
  }
  // ---- a rabbit
  blob(m, 10, [0, 0.13, 0.03], [0.072, 0.080, 0.135], 6, 2, { axis: 'z', phase: Math.PI / 6 });
  blob(m, 11, [0, 0.22, -0.125], [0.046, 0.050, 0.062], 4, 2, { axis: 'z', phase: Math.PI / 4 });
  for (const s of [-1, 1]) {
    tube(m, 12, [{ p: [s * 0.022, 0.255, -0.12], r: [0.018, 0.009], w: s }, { p: [s * 0.028, 0.34, -0.12], r: [0.025, 0.010], w: s }, { p: [s * 0.032, 0.42, -0.115], r: 0, w: s }], 3, { ref: [1, 0, 0] });
    tube(m, 13, [{ p: [s * 0.03, 0.12, -0.08], r: 0.016 }, { p: [s * 0.032, 0.005, -0.10], r: 0 }], 3);
    tube(m, 14, [{ p: [s * 0.05, 0.10, 0.10], r: 0.036 }, { p: [s * 0.055, 0.012, -0.01], r: 0 }], 3);
  }
  octa(m, 15, [0, 0.15, 0.17], 0.032);
  return m;
}

function small1153() {
  const m = mesh();
  // ---- a sculpted bird (smooth aerodynamic body, swept tapered feathered wings & fanned tail)
  blob(m, 0, [0, 0.165, 0.0], [0.064, 0.058, 0.155], 10, 4, { axis: 'z', phase: Math.PI / 10 });
  blob(m, 1, [0, 0.215, -0.162], [0.042, 0.042, 0.052], 8, 3, { axis: 'z', phase: Math.PI / 8 });
  tube(m, 2, [{ p: [0, 0.212, -0.198], r: 0.015 }, { p: [0, 0.202, -0.258], r: 0 }], 4, { ref: [1, 0, 0] });
  m.face([[-0.048, 0.17, 0.12], [0.048, 0.17, 0.12], [0.082, 0.162, 0.275], [0, 0.158, 0.29], [-0.082, 0.162, 0.275]], [0, 1, 0], 3, 0, true);
  for (const s of [-1, 1]) {
    m.face([[s * 0.04, 0.19, -0.068], [s * 0.25, 0.195, -0.055], [s * 0.25, 0.188, 0.082], [s * 0.04, 0.185, 0.09]], [0, 1, 0], 4, s, true);
    m.face([[s * 0.25, 0.195, -0.055], [s * 0.45, 0.192, 0.008], [s * 0.47, 0.186, 0.048], [s * 0.36, 0.186, 0.082], [s * 0.25, 0.188, 0.082]], [0, 1, 0], 5, s, true);
    tube(m, 6, [{ p: [s * 0.025, 0.12, 0.01], r: 0.008, w: s }, { p: [s * 0.03, 0.0, 0.0], r: 0, w: s }], 3);
  }
  // ---- a sculpted rabbit (smooth haunches, rounded head, long gracefully arched ears, fluffy cotton tail)
  blob(m, 10, [0, 0.13, 0.03], [0.074, 0.082, 0.138], 10, 4, { axis: 'z', phase: Math.PI / 10 });
  blob(m, 11, [0, 0.22, -0.125], [0.048, 0.052, 0.065], 8, 3, { axis: 'z', phase: Math.PI / 8 });
  for (const s of [-1, 1]) {
    tube(m, 12, [{ p: [s * 0.022, 0.255, -0.118], r: [0.018, 0.009], w: s }, { p: [s * 0.030, 0.335, -0.110], r: [0.026, 0.011], w: s }, { p: [s * 0.034, 0.425, -0.095], r: 0, w: s }], 5, { ref: [1, 0, 0] });
    tube(m, 13, [{ p: [s * 0.03, 0.12, -0.08], r: 0.016 }, { p: [s * 0.032, 0.005, -0.10], r: 0 }], 4);
    tube(m, 14, [{ p: [s * 0.05, 0.10, 0.10], r: 0.038 }, { p: [s * 0.055, 0.012, -0.01], r: 0 }], 5);
  }
  blob(m, 15, [0, 0.15, 0.172], [0.032, 0.032, 0.032], 6, 3);
  return m;
}

// Thrown things, built along y with the middle at 0 (see SHOTS in wgsl/folk.js).
function buildShots() {
  const m = mesh();
  tube(m, 0, [{ p: [0, -0.5, 0], r: 1 }, { p: [0, 0.37, 0], r: 1 }], 3);
  tube(m, 1, [{ p: [0, 0.36, 0], r: 0 }, { p: [0, 0.375, 0], r: 1.8 }, { p: [0, 0.5, 0], r: 0 }], 3);
  for (const [a, b] of [[[1, 0, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0]], [[0, 0, -1], [1, 0, 0]]]) {
    m.face([mul(a, 0.8), add(mul(a, 3.4), [0, -0.02, 0]), add(mul(a, 3.4), [0, 0.06, 0]), add(mul(a, 0.8), [0, 0.12, 0])].map(p => add(p, [0, -0.47, 0])), b, 2, 0, true);
  }
  octa(m, 3, [0, 0, 0], 1, 0, 0.3, 3);
  tube(m, 4, [{ p: [0, 0.42 - 2.8, 0], r: 0 }, { p: [0, 0.42, 0], r: 1 }, { p: [0, 0.42 + 1.1, 0], r: 0 }], 4);
  return m;
}

// ---------------------------------------------------------------------------------------------------------------
// Houses: every style in one mesh, and a heap of rubble. Vertex: position (m, at the style's own size), part,
// style (-1 the rubble), zone (how its height stretches; see HOUSES in wgsl/folk.js), 1 on a roof's top, -.
function houseMesh() {
  const v = [], idx = [];
  const h = {
    v, idx, style: 0,
    vert(p, part, zone, k = 0) { v.push(p[0], p[1], p[2], part, h.style, zone, k, 0); return v.length / 8 - 1; },
    tri(a, b, c) { idx.push(a, b, c); },
    quad(a, b, c, d) { idx.push(a, b, c, a, c, d); },
    // walls round a footprint: each side in columns, the bottom down to the foundation, the top at height H
    walls(pts, H, part = 0, cols = null) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const n = cols ? cols(hyp(b[0] - a[0], b[1] - a[1])) : 3;
        let pb = null, pt = null;
        for (let j = 0; j <= n; j++) {
          const x = a[0] + (b[0] - a[0]) * j / n, z = a[1] + (b[1] - a[1]) * j / n;
          const bo = h.vert([x, 0, z], part, 1), to = h.vert([x, H, z], part, 0);
          if (pb !== null) h.quad(pb, bo, to, pt);
          pb = bo; pt = to;
        }
      }
    },
    // a box, x0..x1, y0..y1, z0..z1 (zones for its bottom and top); without its bottom
    box(x0, x1, y0, y1, z0, z1, part, zb, zt, top = true) {
      const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      const B = P.map(p => h.vert([p[0], y0, p[1]], part, zb)), T = P.map(p => h.vert([p[0], y1, p[1]], part, zt));
      for (let i = 0; i < 4; i++) h.quad(B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]);
      if (top) h.quad(T[0], T[1], T[2], T[3]);
    },
    // a roof panel with thickness: rows of points from its low edge (0) to its high edge (last), each row from one
    // gable to the other; edges closed on the low side and both ends (not the high side, where it meets its fellow)
    slab(rows, t, zone, part = 1, closeHigh = false) {
      const top = rows.map(r => r.map(p => h.vert(p, part, zone, 1)));
      const bot = rows.map(r => r.map(p => h.vert([p[0], p[1] - t, p[2]], 2, zone)));
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[0].length - 1; j++) {
        h.quad(top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j]);
        h.quad(bot[i][j], bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j]);
      }
      const edge = (A, B) => { for (let j = 0; j < A.length - 1; j++) h.quad(A[j], A[j + 1], B[j + 1], B[j]); };
      const low = rows[0].map(p => h.vert([p[0], p[1] - t, p[2]], 2, zone)), lowT = rows[0].map(p => h.vert(p, 2, zone));
      edge(lowT, low);
      if (closeHigh) { const L2 = rows.length - 1; edge(rows[L2].map(p => h.vert(p, 2, zone)), rows[L2].map(p => h.vert([p[0], p[1] - t, p[2]], 2, zone))); }
      for (const j of [0, rows[0].length - 1]) {
        const A = rows.map(r => h.vert(r[j], 2, zone)), B = rows.map(r => h.vert([r[j][0], r[j][1] - t, r[j][2]], 2, zone));
        edge(A, B);
      }
    },
  };
  return h;
}
const RECT = (W, D) => [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
// a pitched roof with its ridge along x: two panels, each split at x = 0 so the ridge can sag in the middle
function pitched(h, W, D, H, rise, over, overEnd, t, zone) {
  const slope = rise / (D / 2), eaveY = H - over * slope;
  for (const s of [-1, 1]) {
    const xs = [-(W / 2 + overEnd), 0, W / 2 + overEnd];
    h.slab([xs.map(x => [x, eaveY, s * (D / 2 + over)]), xs.map(x => [x, H + rise, 0])], t, zone);
  }
}
// gable ends for a ridge along x: a fan over the wall's columns up to the apex
function gables(h, W, D, H, rise, part, zone) {
  for (const s of [-1, 1]) {
    const x = s * W / 2, apex = h.vert([x, H + rise, 0], part, zone);
    const base = [0, 1, 2, 3].map(j => h.vert([x, H, -D / 2 + D * j / 3], part, 0));
    for (let j = 0; j < 3; j++) h.tri(apex, base[j], base[j + 1]);
  }
}
function buildHouses() {
  const h = houseMesh();
  // ---- 0 adobe (6 x 5, walls 3): rounded corners, a flat roof, beams poking out, an awning on posts
  h.style = 0;
  { const W = 6, D = 5, H = 3.0, c = 0.4;
    const fp = [[-W / 2 + c, -D / 2], [W / 2 - c, -D / 2], [W / 2, -D / 2 + c], [W / 2, D / 2 - c], [W / 2 - c, D / 2], [-W / 2 + c, D / 2], [-W / 2, D / 2 - c], [-W / 2, -D / 2 + c]];
    h.walls(fp, H, 0, len => len > 1 ? 3 : 1);
    // the roof: a fan over the wall's top edge (shared heights), slightly below a low parapet
    const ring = [];
    for (let i = 0; i < fp.length; i++) { const a = fp[i], b = fp[(i + 1) % fp.length], n = hyp(b[0] - a[0], b[1] - a[1]) > 1 ? 3 : 1;
      for (let j = 0; j < n; j++) ring.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
    const mid = h.vert([0, H - 0.12, 0], 1, 0, 1), rv = ring.map(p => h.vert([p[0] * 0.97, H - 0.12, p[1] * 0.97], 1, 0, 1));
    for (let i = 0; i < rv.length; i++) h.tri(mid, rv[i], rv[(i + 1) % rv.length]);
    // the parapet's top: a thin band inside the wall's top edge
    const inner = ring.map(p => h.vert([p[0] * 0.97, H - 0.12, p[1] * 0.97], 0, 0)), outer = ring.map(p => h.vert([p[0] * 0.97, H, p[1] * 0.97], 0, 0));
    for (let i = 0; i < ring.length; i++) { const j = (i + 1) % ring.length; h.quad(inner[i], inner[j], outer[j], outer[i]); }
    // beams through the front wall
    for (const x of [-2.1, -0.7, 0.7, 2.1]) h.box(x - 0.08, x + 0.08, 2.55, 2.71, -D / 2 - 0.45, -D / 2 + 0.01, 3, 0, 0);
    // the awning over the door, on two posts
    const aw = [[-1.9, 2.32, -D / 2], [1.9, 2.32, -D / 2], [1.9, 2.12, -D / 2 - 1.35], [-1.9, 2.12, -D / 2 - 1.35]];
    const at = aw.map(p => h.vert(p, 3, 0)), ab = aw.map(p => h.vert([p[0], p[1] - 0.07, p[2]], 3, 0));
    h.quad(at[0], at[1], at[2], at[3]); h.quad(ab[0], ab[1], ab[2], ab[3]);
    for (let i = 1; i < 4; i++) h.quad(at[i], at[(i + 1) % 4], ab[(i + 1) % 4], ab[i]);
    for (const x of [-1.8, 1.8]) h.box(x - 0.06, x + 0.06, 0, 2.08, -D / 2 - 1.30, -D / 2 - 1.18, 3, 1, 0, false); }
  // ---- 1 log cabin (6 x 5, walls 2.4, a steep roof rising 2.8 to the ridge): crossed log ends, a stone chimney
  h.style = 1;
  { const W = 6, D = 5, H = 2.4, R = 2.8;
    h.walls(RECT(W, D), H, 0);
    gables(h, W, D, H, R, 0, 2);
    pitched(h, W, D, H, R, 0.4, 0.35, 0.16, 2);
    if (village) {
      h.box(-3.38, 3.38, H + R - 0.10, H + R + 0.12, -0.15, 0.15, 3, 2, 2);
      h.box(2.94, 3.7, H + R + 0.48, H + R + 0.68, -0.4, 0.4, 4, 1, 2);
    }
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) h.box(x * W / 2 - 0.16, x * W / 2 + 0.16, 0, H + 0.05, z * D / 2 - 0.16, z * D / 2 + 0.16, 3, 1, 0);
    h.box(W / 2 + 0.02, W / 2 + 0.62, 0, H + R + 0.55, -0.32, 0.32, 4, 1, 2); }
  // ---- 2 timber house (7 x 5.5, walls 2.8, a roof rising 2.1): a brick chimney, a porch roof on posts over the door
  h.style = 2;
  { const W = 7, D = 5.5, H = 2.8, R = 2.1;
    h.walls(RECT(W, D), H, 0);
    gables(h, W, D, H, R, 5, 2);
    pitched(h, W, D, H, R, 0.45, 0.35, 0.13, 2);
    if (village) {
      h.box(-3.88, 3.88, H + R - 0.09, H + R + 0.10, -0.15, 0.15, 3, 2, 2);
      h.box(-1.98, -1.27, H + R + 0.38, H + R + 0.56, 0.47, 1.18, 4, 0, 2);
    }
    h.box(-1.9, -1.35, H, H + R + 0.45, 0.55, 1.1, 4, 0, 2);
    h.slab([[[-1.5, 2.20, -D / 2 - 1.5], [1.5, 2.20, -D / 2 - 1.5]], [[-1.5, 2.55, -D / 2], [1.5, 2.55, -D / 2]]], 0.08, 0, 1, true);
    for (const x of [-1.38, 1.38]) h.box(x - 0.06, x + 0.06, 0, 2.15, -D / 2 - 1.42, -D / 2 - 1.30, 3, 1, 0, false); }
  // ---- 3 barn (9 x 12, walls 4, a gambrel roof with its ridge along the depth): the doors are on the gable end
  h.style = 3;
  { const W = 9, D = 12, H = 4.0;
    h.walls(RECT(W, D), H, 0);
    // the roof's profile across: eave, knee, ridge (y is stretched with the width)
    const prof = [[-4.85, 3.55], [-3.0, 6.0], [0, 7.3], [3.0, 6.0], [4.85, 3.55]];
    for (const s of [-1, 1]) {
      const z = s * D / 2, apex = h.vert([0, 7.3, z], 5, 3), knee = [h.vert([-3.0, 6.0, z], 5, 3), h.vert([3.0, 6.0, z], 5, 3)];
      const base = [0, 1, 2, 3].map(j => h.vert([-W / 2 + W * j / 3, H, z], 5, 0));
      h.tri(apex, knee[0], base[0]); for (let j = 0; j < 3; j++) h.tri(apex, base[j], base[j + 1]); h.tri(apex, base[3], knee[1]);
    }
    const zs = [-D / 2 - 0.4, 0, D / 2 + 0.4];
    for (let i = 0; i < 4; i++) {
      const a = prof[i], b = prof[i + 1], low = a[1] < b[1] ? a : b, high = a[1] < b[1] ? b : a;
      h.slab([zs.map(z => [low[0], low[1], z]), zs.map(z => [high[0], high[1], z])], 0.15, 3);
    }
    h.box(-0.25, 0.25, 7.25, 7.45, -D / 2 - 0.4, D / 2 + 0.4, 12, 3, 3); }
  // ---- 4 well (1.8 across, its wall 0.8 high): a ring of stones, water, two posts, a little roof
  h.style = 4;
  { const H = 0.8, R = 0.9, r = 0.66, n = 8;
    const ang = i => (i + 0.5) / n * 2 * Math.PI;
    const ob = [], ot = [], it = [], ib = [];
    for (let i = 0; i < n; i++) { const c = Math.cos(ang(i)), s = Math.sin(ang(i));
      ob.push(h.vert([c * R, 0, s * R], 0, 1)); ot.push(h.vert([c * R, H, s * R], 0, 0)); it.push(h.vert([c * r, H, s * r], 0, 0)); ib.push(h.vert([c * r, H * 0.55, s * r], 0, 0)); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; h.quad(ob[i], ob[j], ot[j], ot[i]); h.quad(ot[i], ot[j], it[j], it[i]); h.quad(it[i], it[j], ib[j], ib[i]); }
    const wc = h.vert([0, H * 0.6, 0], 7, 0), wr = [];
    for (let i = 0; i < n; i++) wr.push(h.vert([Math.cos(ang(i)) * r, H * 0.6, Math.sin(ang(i)) * r], 7, 0));
    for (let i = 0; i < n; i++) h.tri(wc, wr[i], wr[(i + 1) % n]);
    for (const x of [-0.78, 0.78]) h.box(x - 0.06, x + 0.06, H, 2.15, -0.06, 0.06, 3, 0, 4);
    h.box(-0.72, 0.72, 1.55, 1.65, -0.05, 0.05, 3, 4, 4);
    for (const s of [-1, 1]) h.slab([[[-1.05, 1.95, s * 0.78], [1.05, 1.95, s * 0.78]], [[-1.05, 2.40, 0], [1.05, 2.40, 0]]], 0.06, 4); }
  // ---- 5 tent or yurt (5.5 across, its wall 1.7 high, a cone rising 1.5 more): a door, a crown at the top
  h.style = 5;
  { const H = 1.7, R = 2.75, n = 8, Ro = 2.98;
    const ang = i => (i + 0.5) / n * 2 * Math.PI;
    const fp = []; for (let i = 0; i < n; i++) fp.push([Math.cos(ang(i)) * R, Math.sin(ang(i)) * R]);
    h.walls(fp, H, 0, () => 1);
    const apex = h.vert([0, H + 1.5, 0], 1, 3, 1), rim = [], rimB = [], wallTop = [];
    for (let i = 0; i < n; i++) { const c = Math.cos(ang(i)), s = Math.sin(ang(i));
      rim.push(h.vert([c * Ro, H - 0.1, s * Ro], 1, 3, 1)); rimB.push(h.vert([c * Ro, H - 0.1, s * Ro], 2, 3)); wallTop.push(h.vert([c * R, H, s * R], 2, 3)); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; h.tri(apex, rim[i], rim[j]); h.quad(rimB[i], rimB[j], wallTop[j], wallTop[i]); }
    // the crown: a short ring of wood at the top
    const cr = [], ct = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI; cr.push(h.vert([Math.cos(a) * 0.32, H + 1.36, Math.sin(a) * 0.32], 12, 3)); ct.push(h.vert([Math.cos(a) * 0.32, H + 1.62, Math.sin(a) * 0.32], 12, 3, 1)); }
    for (let i = 0; i < 6; i++) h.quad(cr[i], cr[(i + 1) % 6], ct[(i + 1) % 6], ct[i]);
    for (let i = 1; i < 5; i++) h.tri(ct[0], ct[i], ct[i + 1]);
    // the door's frame, standing out from the wall
    h.box(-0.48, 0.48, 0, 1.45, -R - 0.22, -R + 0.25, 6, 1, 0); }
  // ---- 6 the jungle's hut (5 across, its wall of wattle and daub 1.5 high, a tall cone of thatch rising 2.8 more
  // over a wide eave, a knot of grass at the top): a dark doorway
  h.style = 6;
  { const H = 1.5, R = 2.5, n = 9, Ro = 3.3;
    const ang = i => (i + 0.5) / n * 2 * Math.PI;
    const fp = []; for (let i = 0; i < n; i++) fp.push([Math.cos(ang(i)) * R, Math.sin(ang(i)) * R]);
    h.walls(fp, H, 0, () => 1);
    const apex = h.vert([0, H + 2.8, 0], 1, 3, 1), mid = [], rim = [], rimB = [], wallTop = [];
    for (let i = 0; i < n; i++) { const c = Math.cos(ang(i)), s = Math.sin(ang(i)), rag = 1 + 0.05 * Math.sin(i * 2.7);
      mid.push(h.vert([c * Ro * 0.55, H + 1.5, s * Ro * 0.55], 1, 3, 1));
      rim.push(h.vert([c * Ro * rag, H - 0.3, s * Ro * rag], 1, 3, 1)); rimB.push(h.vert([c * Ro * rag, H - 0.3, s * Ro * rag], 2, 3)); wallTop.push(h.vert([c * R * 0.96, H + 0.15, s * R * 0.96], 2, 3)); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; h.tri(apex, mid[i], mid[j]); h.quad(mid[i], rim[i], rim[j], mid[j]); h.quad(rimB[i], rimB[j], wallTop[j], wallTop[i]); }
    // the knot of grass at the top
    const kr = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI; kr.push(h.vert([Math.cos(a) * 0.28, H + 2.55, Math.sin(a) * 0.28], 12, 3)); }
    const kt = h.vert([0, H + 3.15, 0], 12, 3, 1);
    for (let i = 0; i < 6; i++) h.tri(kt, kr[i], kr[(i + 1) % 6]);
    // the doorway
    h.box(-0.42, 0.42, 0, 1.25, -R - 0.12, -R + 0.15, 6, 1, 0); }
  // ---- the rubble every house becomes (-1): a heap, broken planks lying on it, a few posts still standing
  h.style = -1;
  { const N = 3, hv = [];
    const bump = (x, z) => (1 - 4 * x * x) * (1 - 4 * z * z) * (0.75 + 0.25 * Math.sin(x * 17 + z * 11) * Math.cos(z * 13 - x * 5));
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = i / N - 0.5, z = j / N - 0.5; hv.push(h.vert([x * 1.04, bump(x, z), z * 1.04], 8, 5)); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; h.quad(hv[a], hv[a + 1], hv[a + N + 2], hv[a + N + 1]); }
    // the skirt round its edge, down into the ground
    const edge = [];
    for (let i = 0; i < N; i++) edge.push(i); for (let j = 0; j < N; j++) edge.push(j * (N + 1) + N);
    for (let i = N; i > 0; i--) edge.push(N * (N + 1) + i); for (let j = N; j > 0; j--) edge.push(j * (N + 1));
    const top = edge.map(k => hv[k]);
    const low = edge.map(k => h.vert([h.v[hv[k] * 8], 0, h.v[hv[k] * 8 + 2]], 8, 6));
    for (let i = 0; i < top.length; i++) { const j = (i + 1) % top.length; h.quad(top[i], top[j], low[j], low[i]); }
    // planks: tilted boards across the heap (x, z in the house's width and depth; y in heights of the heap)
    const planks = [[-0.25, -0.18, 0.5, 0.5, 0.35], [0.15, 0.1, -0.6, 0.45, 0.62], [0.05, -0.28, 1.2, 0.38, 0.5], [-0.12, 0.24, 2.0, 0.42, 0.75]];
    for (const [cx, cz, a, len, y] of planks) {
      const dx = Math.cos(a) * len / 2, dz = Math.sin(a) * len / 2, wx = -Math.sin(a) * 0.035, wz = Math.cos(a) * 0.035;
      const P = [[cx - dx - wx, y - 0.25, cz - dz - wz], [cx + dx - wx, y + 0.25, cz + dz - wz], [cx + dx + wx, y + 0.25, cz + dz + wz], [cx - dx + wx, y - 0.25, cz - dz + wz]];
      const T = P.map(p => h.vert([p[0], p[1] + 0.1, p[2]], 9, 5)), B = P.map(p => h.vert(p, 9, 5));
      h.quad(T[0], T[1], T[2], T[3]); for (let i = 0; i < 4; i++) h.quad(B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]);
    }
    // posts (y: share of the wall's height)
    for (const [x, z, y] of [[-0.44, -0.43, 1.0], [0.45, -0.40, 0.55], [0.42, 0.44, 0.8]]) {
      const P = [[x - 0.018, z - 0.022], [x + 0.018, z - 0.022], [x + 0.018, z + 0.022], [x - 0.018, z + 0.022]];
      const B = P.map(p => h.vert([p[0], -0.05, p[1]], 10, 6)), T = P.map((p, i) => h.vert([p[0], y * (i === 1 ? 0.8 : 1), p[1]], 10, 8));
      for (let i = 0; i < 4; i++) h.quad(B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]);
      h.quad(T[0], T[1], T[2], T[3]);
    } }
  return h;
}

// A house seen from afar: walls, a roof and a chimney, as triangles (x, y, z, part; see FAR_HOUSES in wgsl/folk.js)
function buildFarHouse() {
  const v = [], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const tri = (...p) => { for (const q of p) v.push(...q); };
  const quad = (a, b, c, d) => tri(a, b, c, a, c, d);
  for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; quad([a[0], 0, a[1], 0], [b[0], 0, b[1], 0], [b[0], 1, b[1], 0], [a[0], 1, a[1], 0]); }
  const E = (x, z) => [x, 0, z, 1], R = x => [x, 1, 0, 1];
  quad(E(-1, -1), E(1, -1), R(1), R(-1)); quad(E(-1, 1), E(1, 1), R(1), R(-1));
  tri(E(-1, -1), E(-1, 1), R(-1)); tri(E(1, -1), E(1, 1), R(1));
  for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; quad([a[0], 0, a[1], 2], [b[0], 0, b[1], 2], [b[0], 1, b[1], 2], [a[0], 1, a[1], 2]); }
  quad([-1, 1, -1, 2], [1, 1, -1, 2], [1, 1, 1, 2], [-1, 1, 1, 2]);
  return new Float32Array(v);
}

// ---------------------------------------------------------------------------------------------------------------
const FAMILY_PEOPLE = 0, FAMILY_BEASTS = 1, FAMILY_SMALL = 2, FAMILY_BEASTS_FAR = 3;
const BEAST_FINE = 70;                     // (m: animals nearer than this are drawn with the fine mesh)
// (m: nothing is drawn further off than this; the governor's far knob, engine.farFolk 0..2, draws them less far, and
// far houses, fields and village smoke too; the reaches move to its steps over about a second, and over the last 15 %
// of each reach things shrink away instead of popping)
const ANIMAL_FAR = [1300, 900, 600], PEOPLE_FAR = [600, 450, 300];
const HOUSES_FAR = [9000, 5000, 3000], GROUND_FAR = [7000, 4500, 3000], VILLAGES_FAR = [14000, 8000, 5000];
const easeTo = (a, b) => Math.abs(b - a) < 1 ? b : a + (b - a) * 0.1;
const POSE_HALF = 150;                     // (m: people further off than this are posed every other frame)
// A city's people (the game marks them: their kind + 0.25) are drawn with the coarse figure from COARSE_PEOPLE m off;
// and while more people are in view than the game's poseMost (a city's valve: 0 none), those further off than
// POSE_NEAR take turns at being posed afresh, that many a frame, and keep their last pose in between as the far do.
const COARSE_PEOPLE = 45, POSE_NEAR = 25;
const familyOf = k => (k >= 0 && k <= 3) ? FAMILY_PEOPLE : (k === 16 || k === 18) ? FAMILY_SMALL : (k >= 10 && k <= 20) ? FAMILY_BEASTS : -1;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// (and the practice tower's: one for the standing tower, one for each loose block near the eye, see stoneShadows)
const STONE_SHADOWS = 97, STONE_SHADOW_REACH = 45;
const SHADOW_MAX = MAX_CREATURES + MAX_HOUSES + STONE_SHADOWS;
// What lies on the land, as drawn: each of the game's ground rows (GROUND_FLOATS) gets a third part, the stretch along
// it that a piece covers (FIELDS in wgsl/folk.js). Fields within NEAR_FIELD m are drawn on a finer grid (6 x 24 cells
// instead of 2 x 8: the coarse one let the land rise through them between its corners), while the far knob is at its
// levels 0-1 (engine.farFolk < 2: that knob owns what it costs). NEAR_FIELD lies where what the coarse grid cuts out of
// a field is a pixel or less, so the switch does not show in flight (at 400 m it did: strips came and went). Paths and
// roads are cut into pieces of PATH_PIECE m near the eye, longer with distance (PATH_GROW of it), on every knob level:
// the pieces' cells stay about as many pixels long anywhere, so no step in that shows either.
const DRAW_FLOATS = 12, NEAR_FIELD = 1500, PATH_PIECE = 24, PATH_GROW = 0.06, PATH_FAR = 160 / PATH_GROW, MAX_NEAR_FIELDS = 512, MAX_GROUND_DRAW = MAX_GROUND + 1024;
// A roof's rise over the walls (m) for each house style at its canonical size (adobe, log cabin, timber house, barn,
// well, tent), and what it is stretched with: 1 the house's depth over the canonical 5 / 5 / 5.5, 2 the width over 9,
// 0 nothing (as HOUSES stretches its roof)
const ROOF_RISE = [0.4, 2.8, 2.1, 3.3, 1.6, 1.5, 3.15], ROOF_BY = [1, 1, 1, 2, 0, 1, 1], CANON_D = [5, 5, 5.5, 12, 1.8, 5.5, 5];
// Whether a box (x0..x1, y0..y1, z0..z1) is at least partly inside the 4 side planes of the view (as
// TerrainLOD._visible tests its squares: the corner furthest along each plane's normal)
function boxSeen(p, x0, y0, z0, x1, y1, z1) {
  for (let i = 0; i < 16; i += 4) {
    const a = p[i], b = p[i + 1], c = p[i + 2];
    if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + p[i + 3] < 0) return false;
  }
  return true;
}

// A turn M (3 x 3, rows) as yaw . rotX(a) . rotZ(b), the order the folk shaders turn a body in (toWorld, rotX, rotZ):
// writes the yaw at out[iy], a at out[ia], b at out[ib]
function eulerYXZ(M, out, iy, ia, ib) {
  const sa = Math.max(-1, Math.min(1, -M[5]));
  if (Math.abs(sa) > 0.99999) { out[ia] = Math.asin(sa); out[ib] = 0; out[iy] = Math.atan2(M[6], M[0]); return; }
  out[ia] = Math.asin(sa); out[iy] = Math.atan2(-M[2], M[8]); out[ib] = Math.atan2(M[3], M[4]);
}

export class FolkDraw {
  constructor(engine) {
    this.engine = engine; this.device = engine.device;
    this.creatures = new Float32Array(MAX_CREATURES * CREATURE_FLOATS);
    this.houses = new Float32Array(MAX_HOUSES * HOUSE_FLOATS);
    this.shots = new Float32Array(MAX_SHOTS * SHOT_FLOATS);
    this.nCreatures = 0; this.nHouses = 0; this.nShots = 0;
    this.far = new Float32Array(MAX_FAR * FAR_FLOATS); this.ground = new Float32Array(MAX_GROUND * GROUND_FLOATS);
    this.fences = new Float32Array(MAX_FENCES * FENCE_FLOATS); this.smoke = new Float32Array(MAX_SMOKE * SMOKE_FLOATS);
    this.nFar = 0; this.nGround = 0; this.nFences = 0; this.nSmoke = 0;
    this._v = [0, 0, 0, 0];                   // (how many of each of those are drawn this frame)
    this.hold = false;                        // (for tests: the game leaves the rows alone while this is set)
    // what is drawn this frame: the creatures sorted by family, the shadows, the marks
    this._rows = new Float32Array(MAX_CREATURES * CREATURE_FLOATS);
    this._shadows = new Float32Array(SHADOW_MAX * 8);
    this._marks = new Float32Array(MAX_CREATURES * 8);
    this._fam = new Int32Array(4); this._first = new Int32Array(4); this._at = new Int32Array(4);
    this._nShadows = 0; this._nMarks = 0; this._nHouses = 0; this._nShots = 0;
    // (the houses in view this frame, and which creatures are; how tall each kind stands and how long it is, for size 1)
    this._houseRows = new Float32Array(MAX_HOUSES * HOUSE_FLOATS); this._seen = new Uint8Array(MAX_CREATURES);
    this._bodyH = new Float32Array(21); this._bodyL = new Float32Array(21);
    for (let k = 0; k < 21; k++) { const b = folkBody(k); this._bodyH[k] = b.height; this._bodyL[k] = Math.max(b.length, b.width); }
    // what lies on the land as drawn this frame: far rows (and near paths' pieces) on the coarse grid, near fields on
    // the fine one
    this._gFar = new Float32Array(MAX_GROUND_DRAW * DRAW_FLOATS); this._gNear = new Float32Array(MAX_NEAR_FIELDS * DRAW_FLOATS); this._nNear = 0;
    // (for tests: false draws everything round the eye, in view or not; the counts of what this frame drew)
    this.cull = true;
    this.stats = { culledCreatures: 0, culledHouses: 0, culledShadows: 0, culledGround: 0, nearFields: 0, pathPieces: 0, idxVerts: 0, groundVerts: 0 };
    // the people's poses, worked out here and handed to their shader (see folkpose.js)
    this.poser = new PeoplePoser(MAX_CREATURES); this._people = new Float32Array(MAX_CREATURES * PERSON_FLOATS);
    // (the last pose of each person by their slot, for the frames a far one is not posed afresh, and what they were at)
    this._posed = new Float32Array((MAX_CREATURES + 1) * PERSON_FLOATS); this._posedAt = new Float32Array((MAX_CREATURES + 1) * 4).fill(-1);
    this._posedFrame = new Int32Array(MAX_CREATURES + 1).fill(-100);   // (the frame each slot was last posed: a cache older than 2 frames is not used)
    this._fadeP = new Float32Array(MAX_CREATURES); this.posedNow = 0;
    this.poseMost = 0; this._nFine = 0;      // (the most people posed afresh a frame, 0: no limit; how many of the people in view are drawn fine)
    // the reaches now (m), eased toward the far knob's step
    this.reachPeople = PEOPLE_FAR[0]; this.reachAnimals = ANIMAL_FAR[0];
    this.reachHouses = HOUSES_FAR[0]; this.reachGround = GROUND_FAR[0]; this.reachVillages = VILLAGES_FAR[0];
    // what the Sword cut (the game writes these; see folkcut.js), the Sword (for its warm-up), and what drawCut draws
    this.cuts = new Float32Array(MAX_HALVES * CUT_FLOATS); this.nCuts = 0;
    this.cutHouses = new Float32Array(MAX_HOUSE_HALVES * HOUSE_CUT_FLOATS); this.nCutHouses = 0;
    this.cutShots = new Float32Array(MAX_SHOT_HALVES * SHOT_CUT_FLOATS); this.nCutShots = 0;
    this.sword = null;
    this._cutP = new Float32Array(MAX_HALVES * (PERSON_FLOATS + 4)); this._cutA = new Float32Array(MAX_HALVES * 32);
    this._cutPose = new Float32Array(MAX_HALVES * PERSON_FLOATS); this._cutSid = new Float64Array(MAX_HALVES).fill(-1);
    this._cutRow = new Float32Array(CREATURE_FLOATS); this._cutN = new Int32Array(5); this._cutM = new Float64Array(9);
  }
  // The reaches ease toward the far knob's step (engine.farFolk 0, 1 or 2) by a tenth a frame: about a second.
  _glide() {
    const l = Math.max(0, Math.min(2, Math.round(this.engine.farFolk ?? 0))), e = easeTo;
    this.reachPeople = e(this.reachPeople, PEOPLE_FAR[l]); this.reachAnimals = e(this.reachAnimals, ANIMAL_FAR[l]);
    this.reachHouses = e(this.reachHouses, HOUSES_FAR[l]); this.reachGround = e(this.reachGround, GROUND_FAR[l]); this.reachVillages = e(this.reachVillages, VILLAGES_FAR[l]);
  }

  static prewarm(device, lFrame, hdrFormat, depthState) {
    const layF = layout(device, 'folk', [L.ubo(0, 'vf'), L.tex(1, 'vf'), L.samp(2, 'vf'), L.tex(3, 'v', 'unfilterable-float'),
      L.tex(4, 'f', 'float', '2d-array'), L.tex(5, 'f', 'float', '2d-array'), L.samp(6, 'f'),
      L.tex(7, 'f', 'float', '2d-array')]);
    const lay = [lFrame, layF];
    const meshBuf = { arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] };
    const inst = (first, n, stride) => ({ arrayStride: stride, stepMode: 'instance', attributes: Array.from({ length: n }, (_, i) => ({ shaderLocation: first + i, offset: i * 16, format: 'float32x4' })) });
    const target = [{ format: hdrFormat }];
    const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
    const over = { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' };
    const vLayout = layout(device, 'villages', [L.ubo(0, 'vf'), L.tex(1, 'vf'), L.samp(2, 'vf'), L.tex(3, 'v', 'unfilterable-float'), L.tex(4, 'v', 'uint'),
      L.tex(5, 'f'), L.tex(6, 'f'), L.tex(7, 'f'), L.tex(8, 'f'), L.tex(9, fieldTexture?'vf':'v'), L.samp(10, fieldTexture?'vf':'v'),
      ...(fieldTexture && crispGround ? [L.tex(11, 'f', 'float', '2d-array'), L.tex(12, 'f', 'float', '2d-array')] : [])]);
    const vLay = [lFrame, vLayout];
    return Promise.all([
      renderPipeline(device, 'folk people', lay, PEOPLE, { buffers: [meshBuf, inst(3, 12, PERSON_FLOATS * 4)], targets: target, depth: depthState, cullMode: 'back' }).catch(() => {}),
      renderPipeline(device, 'folk animals', lay, BEASTS, { buffers: [meshBuf, inst(3, 6, 96)], targets: target, depth: depthState, cullMode: 'back' }).catch(() => {}),
      renderPipeline(device, 'folk birds and rabbits', lay, SMALL, { buffers: [meshBuf, inst(3, 6, 96)], targets: target, depth: depthState, cullMode: 'back' }).catch(() => {}),
      renderPipeline(device, 'folk houses', lay, HOUSES, { buffers: [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x4' }] }, inst(2, 4, 64)],
        targets: target, depth: depthState, cullMode: 'none' }).catch(() => {}),
      renderPipeline(device, 'folk thrown things', lay, SHOTS, { buffers: [meshBuf, inst(3, 2, 32)], targets: target, depth: depthState, cullMode: 'none' }).catch(() => {}),
      renderPipeline(device, 'folk shadows', lay, SHADOWS, { buffers: [inst(0, 2, 32)], targets: [{ format: hdrFormat, blend }], depth: over }).catch(() => {}),
      renderPipeline(device, 'folk marks', lay, MARKS, { buffers: [inst(0, 2, 32)], targets: [{ format: hdrFormat, blend }], depth: over }).catch(() => {}),
      renderPipeline(device, 'far houses', vLay, FAR_HOUSES, { buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }, inst(1, 4, 64)], targets: target, depth: depthState, cullMode: 'none' }).catch(() => {}),
      renderPipeline(device, 'village ground', vLay, FIELDS, { buffers: [inst(0, 3, DRAW_FLOATS * 4)], targets: [{ format: hdrFormat, blend }], depth: over }).catch(() => {}),
      renderPipeline(device, 'village ground near', vLay, FIELDS_NEAR, { buffers: [inst(0, 3, DRAW_FLOATS * 4)], targets: [{ format: hdrFormat, blend }], depth: over }).catch(() => {}),
      renderPipeline(device, 'fences', vLay, FENCES, { buffers: [inst(0, 2, 32)], targets: target, depth: depthState, cullMode: 'none' }).catch(() => {}),
      renderPipeline(device, 'chimney smoke', vLay, SMOKE, { buffers: [inst(0, 2, 32)], targets: [{ format: hdrFormat, blend }], depth: over }).catch(() => {}),
    ]);
  }

  async load(map, hdrFormat, depthState, opts = null) {
    const deferWave2 = !!(opts && opts.deferWave2);
    const { device, engine } = this, sim = engine.sim;
    const loading = homes ? loadVillage(device,sameHomes) : null;
    const id = map.meta && map.meta.id;
    const placeIx = id === 'desert' ? 1 : id === 'snow' ? 2 : id === 'jungle' ? 3 : 0, place = PLACES[placeIx];
    // Start compiling all Wave-1 folk & village shaders IMMEDIATELY in parallel with loadVillage() and CPU mesh building!
    this.layout = layout(device, 'folk', [L.ubo(0, 'vf'), L.tex(1, 'vf'), L.samp(2, 'vf'), L.tex(3, 'v', 'unfilterable-float'),
      L.tex(4, 'f', 'float', '2d-array'), L.tex(5, 'f', 'float', '2d-array'), L.samp(6, 'f'),
      L.tex(7, 'f', 'float', '2d-array')]);
    const lay = [engine.lFrame, this.layout];
    const meshBuf = { arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] };
    const inst = (first, n, stride) => ({ arrayStride: stride, stepMode: 'instance', attributes: Array.from({ length: n }, (_, i) => ({ shaderLocation: first + i, offset: i * 16, format: 'float32x4' })) });
    const target = [{ format: hdrFormat }];
    const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
    const over = { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' };
    this._wave2Args = deferWave2 ? { device, lay, meshBuf, inst, target, depthState, hdrFormat, blend, over } : null;
    const basePipeP = Promise.all([
      renderPipeline(device, 'folk people', lay, PEOPLE, { buffers: [meshBuf, inst(3, 12, PERSON_FLOATS * 4)], targets: target, depth: depthState, cullMode: 'back' }),
      renderPipeline(device, 'folk animals', lay, BEASTS, { buffers: [meshBuf, inst(3, 6, 96)], targets: target, depth: depthState, cullMode: 'back' }),
      renderPipeline(device, 'folk birds and rabbits', lay, SMALL, { buffers: [meshBuf, inst(3, 6, 96)], targets: target, depth: depthState, cullMode: 'back' }),
      renderPipeline(device, 'folk houses', lay, HOUSES, { buffers: [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x4' }] }, inst(2, 4, 64)],
        targets: target, depth: depthState, cullMode: 'none' }),
      renderPipeline(device, 'folk thrown things', lay, SHOTS, { buffers: [meshBuf, inst(3, 2, 32)], targets: target, depth: depthState, cullMode: 'none' }),
      renderPipeline(device, 'folk shadows', lay, SHADOWS, { buffers: [inst(0, 2, 32)], targets: [{ format: hdrFormat, blend }], depth: over }),
      renderPipeline(device, 'folk marks', lay, MARKS, { buffers: [inst(0, 2, 32)], targets: [{ format: hdrFormat, blend }], depth: over }),
    ]);
    const cutPipeP = deferWave2 ? Promise.resolve() : this._loadCut(device, lay, meshBuf, inst, target, depthState);
    // the place, its clothes and its animals
    this.ubo = uniformBuffer(device, 'folk', 4 + 160 + 704);
    this.poser.biome = placeIx;
    const u = this.ubo.data;
    u[0] = placeIx; u[1] = [1, 1.8, 1.3, 0.9][placeIx];
    PEOPLE_PALETTE[place].forEach((c, i) => u.set(c, 4 + i * 4));
    u.set(animalTable(place), 4 + 160);
    device.queue.writeBuffer(this.ubo, 0, u);
    const villagePipeP = this._loadVillages(device, engine, hdrFormat, depthState, blend, over, target);
    this._head = {};
    for (const k in ANIMALS) this._head[k] = animalHead(+k);
    // meshes
    const upload = (label, m) => {
      const vb = device.createBuffer({ label, size: m.v.length * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(vb, 0, new Float32Array(m.v));
      const iArr = m.idx.length && m.v.length / 8 > 65535 ? new Uint32Array(m.idx) : new Uint16Array(m.idx.length + (m.idx.length & 1));
      iArr.set(m.idx);
      const ib = device.createBuffer({ label: label + ' index', size: iArr.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(ib, 0, iArr);
      return { vb, ib, count: m.idx.length, format: iArr instanceof Uint32Array ? 'uint32' : 'uint16' };
    };
    const original = buildPeople();
    this.mPeople = upload('folk people', original);
    this.mPeopleFar = upload('folk people far off', buildPeople(false));
    this.mBeasts = upload('folk animals', buildBeasts(true));
    this.mBeastsFar = upload('folk animals far off', buildBeasts(false));
    this.mSmall = upload('folk birds and rabbits', buildSmall());
    this.mShots = upload('folk thrown things', buildShots());
    this.mHouses = upload('folk houses', buildHouses());
    const art = await loading;
    this.homeTexture = art?.texture;
    this.pickOutfit = art ? localOutfit : outfitIndex;
    if (art) {
      this.mHomes = upload('close village buildings', art.houses);
      this.homeRanges = art.houses.ranges;
      const levels=sameHomes ? (this.homeRanges.length>6?3:1) : 0;
      this.homeRows = new HomeRows(MAX_HOUSES,HOUSE_FLOATS,levels);
      if(levels)this.homeCutRows=new HomeRows(MAX_HOUSE_HALVES,HOUSE_CUT_FLOATS,levels);
    }
    if (village) {
      const m = dressPeople(original, art?.people);
      this.dressed = upload('village outfits', m);
      this.ranges = m.ranges;
      this.byOutfit = new Float32Array(MAX_CREATURES * PERSON_FLOATS);
      this.outfitEnds = new Uint32Array(outfits.length);
    }
    // (triangles a member shows, at most, for the counts: the rest of its mesh is other kinds' parts, folded away)
    // (the last: a person drawn coarse)
    this.shown = [720, 760, 80, 130, 32, 240, 200];
    this._meshes = [this.dressed || this.mPeople, this.mBeasts, this.mSmall, this.mBeastsFar];
    const VB = GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST;
    this.bCreatures = device.createBuffer({ label: 'folk creatures', size: MAX_CREATURES * CREATURE_FLOATS * 4, usage: VB });
    this.bHouses = device.createBuffer({ label: 'folk houses', size: MAX_HOUSES * HOUSE_FLOATS * 4, usage: VB });
    this.bShots = device.createBuffer({ label: 'folk thrown things', size: MAX_SHOTS * SHOT_FLOATS * 4, usage: VB });
    this.bShadows = device.createBuffer({ label: 'folk shadows', size: SHADOW_MAX * 32, usage: VB });
    this.bMarks = device.createBuffer({ label: 'folk marks', size: MAX_CREATURES * 32, usage: VB });
    this.bPeople = device.createBuffer({ label: 'folk people poses', size: MAX_CREATURES * PERSON_FLOATS * 4, usage: VB });
    const homeView = this.homeTexture?.createView({dimension:'2d-array'}) ?? engine.aaa.artAlbTex.view;
    this.groups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++)
      this.groups.push(bindGroup(device, `folk ${k}.${c}`, this.layout, [this.ubo, sim.viewAt('Sh', c, k), engine.sLin, sim.viewAt('H', c, k),
        engine.aaa.artAlbTex.view, engine.aaa.artNrmTex.view, engine.sTri, homeView]));
    const [[pPeople, pBeasts, pSmall, pHouses, pShots, pShadows, pMarks]] = await Promise.all([basePipeP, cutPipeP, villagePipeP]);
    this.pPeople = pPeople; this.pBeasts = pBeasts; this.pSmall = pSmall;
    this.pHouses = pHouses; this.pShots = pShots; this.pShadows = pShadows; this.pMarks = pMarks;
    this._pipes = [this.pPeople, this.pBeasts, this.pSmall, this.pBeasts];
  }
  async loadWave2(pause = null) {
    const a = this._wave2Args;
    if (!a || this._destroyed) return;
    this._wave2Args = null;
    const { device, lay, meshBuf, inst, target, depthState } = a;
    await this._loadCut(device, lay, meshBuf, inst, target, depthState, pause);
  }
  // The cut twins (the Sword: see CUT in wgsl/folk.js) and their rows, made here once: people with one plane, the
  // rest with two, nothing culled
  async _loadCut(device, lay, meshBuf, inst, target, depthState, pause = null) {
    const VB = GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST;
    this.bCutPeople = device.createBuffer({ label: 'folk people cut', size: MAX_HALVES * (PERSON_FLOATS + 4) * 4, usage: VB });
    this.bCutBeasts = device.createBuffer({ label: 'folk animals cut', size: MAX_HALVES * 128, usage: VB });
    this.bCutHouses = device.createBuffer({ label: 'folk houses cut', size: MAX_HOUSE_HALVES * HOUSE_CUT_FLOATS * 4, usage: VB });
    this.bCutShots = device.createBuffer({ label: 'folk thrown things cut', size: MAX_SHOT_HALVES * SHOT_CUT_FLOATS * 4, usage: VB });
    const houseMesh = { arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x4' }] };
    if (pause) {
      const [pPeople, pBeasts] = await Promise.all([
        renderPipeline(device, 'folk people cut', lay, PEOPLE_CUT, { buffers: [meshBuf, inst(3, 13, PERSON_FLOATS * 4 + 16)], targets: target, depth: depthState, cullMode: 'none' }),
        renderPipeline(device, 'folk animals cut', lay, BEASTS_CUT, { buffers: [meshBuf, inst(3, 8, 128)], targets: target, depth: depthState, cullMode: 'none' }),
      ]);
      if (this._destroyed) return;
      await pause(50);
      if (this._destroyed) return;
      const [pSmall, pHouses, pShots] = await Promise.all([
        renderPipeline(device, 'folk birds and rabbits cut', lay, SMALL_CUT, { buffers: [meshBuf, inst(3, 8, 128)], targets: target, depth: depthState, cullMode: 'none' }),
        renderPipeline(device, 'folk houses cut', lay, HOUSES_CUT, { buffers: [houseMesh, inst(2, 6, HOUSE_CUT_FLOATS * 4)], targets: target, depth: depthState, cullMode: 'none' }),
        renderPipeline(device, 'folk thrown things cut', lay, SHOTS_CUT, { buffers: [meshBuf, inst(3, 4, SHOT_CUT_FLOATS * 4)], targets: target, depth: depthState, cullMode: 'none' }),
      ]);
      if (this._destroyed) return;
      this.pPeopleCut = pPeople; this.pBeastsCut = pBeasts; this.pSmallCut = pSmall; this.pHousesCut = pHouses; this.pShotsCut = pShots;
      return;
    }
    [this.pPeopleCut, this.pBeastsCut, this.pSmallCut, this.pHousesCut, this.pShotsCut] = await Promise.all([
      renderPipeline(device, 'folk people cut', lay, PEOPLE_CUT, { buffers: [meshBuf, inst(3, 13, PERSON_FLOATS * 4 + 16)], targets: target, depth: depthState, cullMode: 'none' }),
      renderPipeline(device, 'folk animals cut', lay, BEASTS_CUT, { buffers: [meshBuf, inst(3, 8, 128)], targets: target, depth: depthState, cullMode: 'none' }),
      renderPipeline(device, 'folk birds and rabbits cut', lay, SMALL_CUT, { buffers: [meshBuf, inst(3, 8, 128)], targets: target, depth: depthState, cullMode: 'none' }),
      renderPipeline(device, 'folk houses cut', lay, HOUSES_CUT, { buffers: [houseMesh, inst(2, 6, HOUSE_CUT_FLOATS * 4)], targets: target, depth: depthState, cullMode: 'none' }),
      renderPipeline(device, 'folk thrown things cut', lay, SHOTS_CUT, { buffers: [meshBuf, inst(3, 4, SHOT_CUT_FLOATS * 4)], targets: target, depth: depthState, cullMode: 'none' }),
    ]);
  }
  // What lies round the villages, and villages from afar: these shaders also read the coarse world (binding 4)
  async _loadVillages(device, engine, hdrFormat, depthState, blend, over, target) {
    const sim = engine.sim, VB = GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST;
    // (and what the simulation has done to the land, so a field shows the fire, the flood or the snow on it)
    this.vLayout = layout(device, 'villages', [L.ubo(0, 'vf'), L.tex(1, 'vf'), L.samp(2, 'vf'), L.tex(3, 'v', 'unfilterable-float'), L.tex(4, 'v', 'uint'),
      L.tex(5, 'f'), L.tex(6, 'f'), L.tex(7, 'f'), L.tex(8, 'f'), L.tex(9, fieldTexture?'vf':'v'), L.samp(10, fieldTexture?'vf':'v'),
      ...(fieldTexture && crispGround ? [L.tex(11, 'f', 'float', '2d-array'), L.tex(12, 'f', 'float', '2d-array')] : [])]);
    this.vGroups = [];
    for (let k = 0; k < Sim.SCHEDULES; k++) for (let c = 0; c < Sim.CYCLE; c++)
      this.vGroups.push(bindGroup(device, `villages ${k}.${c}`, this.vLayout, [this.ubo, sim.viewAt('Sh', c, k), engine.sLin, sim.viewAt('H', c, k), engine.worldTex.view,
        sim.viewAt('V', c, k), sim.viewAt('L', c, k), sim.viewAt('S', c, k), sim.viewAt('X', c, k), engine.noiseTex.view, engine.sLand,
        ...(fieldTexture && crispGround ? [engine.aaa.pbrAlbTex.view, engine.aaa.pbrNrmTex.view] : [])]));
    const fm = buildFarHouse();
    this.mFar = device.createBuffer({ label: 'far houses mesh', size: fm.byteLength, usage: VB }); device.queue.writeBuffer(this.mFar, 0, fm); this.nFarVerts = fm.length / 4;
    this.bFar = device.createBuffer({ label: 'far houses', size: MAX_FAR * FAR_FLOATS * 4, usage: VB });
    this.bGround = device.createBuffer({ label: 'village ground', size: MAX_GROUND_DRAW * DRAW_FLOATS * 4, usage: VB });
    this.bGroundNear = device.createBuffer({ label: 'village ground near', size: MAX_NEAR_FIELDS * DRAW_FLOATS * 4, usage: VB });
    this.bFences = device.createBuffer({ label: 'fences', size: MAX_FENCES * FENCE_FLOATS * 4, usage: VB });
    this.bSmoke = device.createBuffer({ label: 'chimney smoke', size: MAX_SMOKE * SMOKE_FLOATS * 4, usage: VB });
    const lay = [engine.lFrame, this.vLayout];
    const inst = (first, n, stride) => ({ arrayStride: stride, stepMode: 'instance', attributes: Array.from({ length: n }, (_, i) => ({ shaderLocation: first + i, offset: i * 16, format: 'float32x4' })) });
    [this.pFar, this.pGround, this.pGroundNear, this.pFences, this.pSmoke] = await Promise.all([
      renderPipeline(device, 'far houses', lay, FAR_HOUSES, { buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }, inst(1, 4, 64)], targets: target, depth: depthState, cullMode: 'none' }),
      renderPipeline(device, 'village ground', lay, FIELDS, { buffers: [inst(0, 3, DRAW_FLOATS * 4)], targets: [{ format: hdrFormat, blend }], depth: over }),
      renderPipeline(device, 'village ground near', lay, FIELDS_NEAR, { buffers: [inst(0, 3, DRAW_FLOATS * 4)], targets: [{ format: hdrFormat, blend }], depth: over }),
      renderPipeline(device, 'fences', lay, FENCES, { buffers: [inst(0, 2, 32)], targets: target, depth: depthState, cullMode: 'none' }),
      renderPipeline(device, 'chimney smoke', lay, SMOKE, { buffers: [inst(0, 2, 32)], targets: [{ format: hdrFormat, blend }], depth: over }),
    ]);
  }

  // Sorts this frame's creatures by family (leaving out those too far to see), works out their shadows and the marks
  // over their heads, and sends the rows in use to the graphics chip. Makes no garbage.
  prepare(cam, viewH) {
    const Cr = this.creatures, rows = this._rows, fam = this._fam, first = this._first, Sd = this._shadows, Mk = this._marks;
    const n = Math.min(Math.max(this.nCreatures | 0, 0), MAX_CREATURES);
    const cx = cam.x, cy = cam.y, cz = cam.z, st = this.stats, seen = this._seen;
    this._glide();
    // (over the last 15 % of the reach a creature shrinks away)
    const rP = this.reachPeople, rA = this.reachAnimals, cutP = rP, cutA = rA;
    const mpp = 2 * Math.tan((cam.fov || 1.08) / 2) / Math.max(viewH || 540, 1);
    // the view's side planes (set this frame by the land's choice of pieces; without the land drawn nothing is culled)
    const E = this.engine, lod = E.lod, P = this.cull && lod && lod._planes && (!E.parts || E.parts.terrain !== false) ? lod._planes : null;
    // the sun, for how far shadows reach (m per m of a caster's height, at most 3)
    const fu = E.frameUBO && E.frameUBO.data, sunY = fu ? fu[37] : 1, sunXZ = fu ? hyp(fu[36], fu[38]) : 0;
    const castK = Math.min(3, sunXZ / Math.max(sunY, 0.25)) * (sunY > 0.05 ? 1 : 0);
    st.culledCreatures = 0; st.culledHouses = 0; st.culledShadows = 0;
    fam[0] = fam[1] = fam[2] = fam[3] = 0;
    let nFine = 0;
    for (let i = 0; i < n; i++) {
      const o = i * CREATURE_FLOATS, kind = Math.round(Cr[o + 4]); let f = familyOf(kind);
      seen[i] = 0;
      if (f < 0) continue;
      const x = Cr[o], y = Cr[o + 1], z = Cr[o + 2];
      const dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > (f === FAMILY_PEOPLE ? cutP * cutP : cutA * cutA)) continue;
      if (P) {
        // a box round it as drawn: grown far off as the shaders grow it (people up to about 2.35 times, animals 3.2),
        // lying down as long as it is tall
        const sc = Cr[o + 20] > 0 ? Cr[o + 20] : 1, pxm = Math.sqrt(d2) * mpp;
        let R, top;
        if (f === FAMILY_PEOPLE) { const gr = 1 + smooth(0.06, 0.55, pxm) + 0.35 * smooth(0.55, 1, pxm); R = 2 * sc * gr; top = 2 * sc * gr; }
        else if (f === FAMILY_SMALL) { const big = kind === 18 ? this.ubo.data[1] : 1; R = 1.2 * sc * big; top = R; }
        else { const L = Math.max(this._bodyL[kind], this._bodyH[kind]) * sc, grow = Math.min(3.2, Math.max(1, pxm * 7 / L)); R = L * grow; top = this._bodyH[kind] * sc * grow; if (kind === 20) top = Math.max(top, R); }    // (a monkey stands up a trunk)
        // (and the mark over its head, up to about 2.5 m over the head)
        if (Cr[o + 19] > 0.01 && d2 < 150 * 150) top += 2.5;
        if (!boxSeen(P, x - R - 0.5, y - 1, z - R - 0.5, x + R + 0.5, y + top + 0.5, z + R + 0.5)) { st.culledCreatures++; seen[i] = 2; continue; }
      }
      seen[i] = 1;
      if (f === FAMILY_BEASTS && d2 > BEAST_FINE * BEAST_FINE) f = FAMILY_BEASTS_FAR;
      fam[f]++;
      // Imported outfits use the crowd distance cutoff in every village.
      if (f === FAMILY_PEOPLE && !((village || Cr[o + 4] - kind > 0.1) && d2 > COARSE_PEOPLE * COARSE_PEOPLE)) nFine++;
    }
    first[0] = 0; first[1] = fam[0]; first[2] = fam[0] + fam[1]; first[3] = first[2] + fam[2];
    const at = this._at; at[0] = first[0]; at[1] = first[1]; at[2] = first[2]; at[3] = first[3];
    // Keep the detailed rows before the coarse rows in the same pose buffer.
    this._nFine = nFine; let atCoarse = nFine;
    let ns = 0, nm = 0;
    for (let i = 0; i < n; i++) {
      // (1 in view; 2 out of view, though its shadow may reach into it)
      const vis = seen[i]; if (!vis) continue;
      const o = i * CREATURE_FLOATS, kind = Math.round(Cr[o + 4]), f = familyOf(kind);
      const x = Cr[o], y = Cr[o + 1], z = Cr[o + 2];
      const dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
      let slot = -1;
      // (shrinking away over the last of the reach: people's poses take it after posing, the rest their size here)
      const R = f === FAMILY_PEOPLE ? rP : rA, fade = d2 > 0.7225 * R * R ? Math.max(1e-3, 1 - smooth(0.85 * R, R, Math.sqrt(d2))) : 1;
      if (vis === 1) {
        if (f === FAMILY_PEOPLE && (village || Cr[o + 4] - kind > 0.1) && d2 > COARSE_PEOPLE * COARSE_PEOPLE) slot = atCoarse++;
        else slot = at[f === FAMILY_BEASTS && d2 > BEAST_FINE * BEAST_FINE ? FAMILY_BEASTS_FAR : f]++;
        const r = slot * CREATURE_FLOATS;
        for (let k = 0; k < CREATURE_FLOATS; k++) rows[r + k] = Cr[o + k];
        if (f === FAMILY_PEOPLE) this._fadeP[slot] = fade; else if (fade < 1) rows[r + 20] = (Cr[o + 20] > 0 ? Cr[o + 20] : 1) * fade;
      }
      // the shadow: a soft blob under it, longer as it lies down, fading as it rises off the ground; and the shadow it
      // casts away from the sun, as long as it stands tall (s0.z: that height)
      const yaw = Cr[o + 3], tilt = Math.min(1, Math.max(0, Cr[o + 8])), sc = (Cr[o + 20] > 0 ? Cr[o + 20] : 1) * fade, above = y - Cr[o + 22];
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      let hl, hw, dark = 0.5, ox = 0, oz = 0, gr = 1, tall;
      if (f === FAMILY_PEOPLE) { const pxm = Math.sqrt(d2) * mpp; gr = 1 + smooth(0.06, 0.55, pxm) + 0.35 * smooth(0.55, 1, pxm); hl = (0.30 + 0.62 * tilt) * sc * gr; hw = (0.30 + 0.05 * tilt) * sc * gr; oz = 0.85 * tilt * sc * gr; tall = 1.74 * sc * gr; }
      else if (f === FAMILY_SMALL) { const big = kind === 18 ? this.ubo.data[1] : 1; hl = 0.20 * sc * big; hw = (kind === 18 ? 0.17 : 0.10) * sc * big; dark = 0.42; tall = this._bodyH[kind] * sc * big; }
      else {
        // (grown far off as BEASTS grows the animal, and longer lying folded)
        const a = ANIMALS[kind], grow = Math.min(3.2, Math.max(1, Math.sqrt(d2) * mpp * 7 / (Math.max(a.body[0], a.body[3]) * sc)));
        hl = a.body[0] * 0.62 * sc * grow; hw = (a.body[2] * 0.75 + a.body[1] * 0.45 * tilt) * sc * grow; dark = 0.55; tall = this._bodyH[kind] * sc * grow;
      }
      dark *= 1 - smooth(0.2, kind === 18 ? 6 : 3.5, above);
      tall *= 1 - 0.8 * tilt;
      if (dark > 0.02 && ns < SHADOW_MAX) {
        // (the shadow's box: as far as it is cast, and as high or low, for one lying up or down a slope)
        const sx = x - sn * oz, sz = z + cs * oz, gy = Cr[o + 22], cast = castK * tall, Rs = Math.max(hl, hw) + cast + 0.5;
        if (vis === 1 || !P || boxSeen(P, sx - Rs, gy - cast - 2, sz - Rs, sx + Rs, gy + cast + 2, sz + Rs)) {
          const s = ns++ * 8;
          Sd[s] = sx; Sd[s + 1] = sz; Sd[s + 2] = tall; Sd[s + 3] = yaw;
          Sd[s + 4] = hl; Sd[s + 5] = hw; Sd[s + 6] = dark; Sd[s + 7] = 0;
        } else st.culledShadows++;
      }
      // the mark over its head: near enough, and in view
      const mark = Cr[o + 19];
      if (vis === 1 && mark > 0.01 && d2 < 150 * 150 && dx * cam.dx + dy * cam.dy + dz * cam.dz > 0 && nm < MAX_CREATURES) {
        const mk = Math.min(4, Math.ceil(mark - 1e-4)), alpha = Math.min(1, 1 - (mk - mark));
        // where its head is: standing, or lying (people fall onto their backs, the head behind the feet)
        let hy, hz, ring;
        if (f === FAMILY_PEOPLE) {
          const fa = tilt * Math.PI / 2, c = Math.cos(fa), s = Math.sin(fa);
          hy = (1.615 * c + 0.12 * s) * gr; hz = (1.615 * s - 0.12 * c + 0.12) * gr; ring = 0.2;   // (far off, people are drawn larger)
          if (kind === 1) hy = 1.5 * c + 0.12 * s + 0.14 * c;
        } else if (f === FAMILY_SMALL) { hy = 0.24 * (kind === 18 ? this.ubo.data[1] : 1); hz = -0.12; ring = 0.14; }
        else { const hp = this._head[kind], a = ANIMALS[kind]; hy = hp[0] + (a.body[2] * 0.5 + a.head[1] - hp[0]) * tilt; hz = hp[1]; ring = Math.max(0.2, a.head[1] * 1.6); }
        const dist = Math.sqrt(d2), size = Math.min(1.5, Math.max(0.42, dist * mpp * 20));
        const s = nm++ * 8;
        const top = mk === 4 ? 0.16 * sc : 0.26 * sc + size * 0.55;
        Mk[s] = x - sn * hz * sc; Mk[s + 1] = y + hy * sc + top; Mk[s + 2] = z + cs * hz * sc; Mk[s + 3] = size;
        Mk[s + 4] = mk; Mk[s + 5] = alpha; Mk[s + 6] = Cr[o + 7]; Mk[s + 7] = ring * sc;
      }
    }
    // the houses in view, and their shadows: a soft rounded square round the walls, and the shadow cast away from the
    // sun as tall as the walls and the roof over them
    const H = this.houses, HR = this._houseRows, nh = Math.min(Math.max(this.nHouses | 0, 0), MAX_HOUSES);
    let nhv = 0;
    for (let i = 0; i < nh; i++) {
      const o = i * HOUSE_FLOATS, style = Math.min(6, Math.max(0, Math.round(H[o + 7]))), x = H[o], y = H[o + 1], z = H[o + 2];
      const W = H[o + 4], D = H[o + 5], by = ROOF_BY[style];
      const tall = Math.max(H[o + 6], 0.3) + ROOF_RISE[style] * (by === 1 ? D / CANON_D[style] : by === 2 ? W / 9 : 1);
      const half = 0.5 * hyp(W, D) + 0.8;
      // (the box: the walls, the roof and a chimney over it, and the walls' foot below the middle's ground)
      if (!P || boxSeen(P, x - half, y - Math.max(H[o + 14], 0) - 1, z - half, x + half, y + tall + 2.5, z + half)) {
        for (let k = 0; k < HOUSE_FLOATS; k++) HR[nhv * HOUSE_FLOATS + k] = H[o + k];
        nhv++;
      } else st.culledHouses++;
      if (ns >= SHADOW_MAX) continue;
      const cast = castK * tall, Rs = half + cast + 0.5;
      if (P && !boxSeen(P, x - Rs, y - cast - 3, z - Rs, x + Rs, y + cast + 3, z + Rs)) { st.culledShadows++; continue; }
      const s = ns++ * 8, round = style === 4 || style === 5 || style === 6;
      Sd[s] = x; Sd[s + 1] = z; Sd[s + 2] = tall; Sd[s + 3] = H[o + 3];
      Sd[s + 4] = D / 2 + (round ? 0.5 : 0.7); Sd[s + 5] = W / 2 + (round ? 0.5 : 0.7); Sd[s + 6] = 0.34; Sd[s + 7] = round ? 0 : 1;
    }
    if (this.stones?.n) ns = this.stoneShadows(this.stones, ns, cam, castK, P);
    this._nShadows = ns; this._nMarks = nm; this._nHouses = nhv;
    this._nShots = Math.min(Math.max(this.nShots | 0, 0), MAX_SHOTS);
    const q = this.device.queue, nc = fam[0] + fam[1] + fam[2] + fam[3];
    if (nc) q.writeBuffer(this.bCreatures, 0, rows, 0, nc * CREATURE_FLOATS);
    // (the people, first among the rows: their poses)
    // (people further off than POSE_HALF are posed every other frame, half of them each frame by their slot, and in
    // between keep their pose where they now stand; always afresh when what they are at changes)
    if (fam[0]) {
      const now = this.engine.time || 0, fno = this.engine.frameNo || 0, odd = fno & 1, PF = this._posedFrame, P = this._people, PC = this._posed, PA = this._posedAt;
      // (a city's valve: with more people in view than poseMost, those beyond POSE_NEAR are posed one frame in `every`)
      const most = this.poseMost | 0, every = most > 0 && fam[0] > most ? Math.min(8, Math.ceil(fam[0] / most)) : 1;
      let posed = 0;
      for (let i = 0; i < fam[0]; i++) {
        const r = i * CREATURE_FLOATS, o = i * PERSON_FLOATS, slot = Math.floor(rows[r + 23]);
        const dx = rows[r] - cx, dy = rows[r + 1] - cy, dz = rows[r + 2] - cz, d2 = dx * dx + dy * dy + dz * dz;
        const rest = every > 1 && d2 > POSE_NEAR * POSE_NEAR ? (fno + slot) % every !== 0 && fno - PF[slot] <= every + 1
          : (slot & 1) !== odd && d2 > POSE_HALF * POSE_HALF && fno - PF[slot] <= 2;
        const keep = slot > 0 && slot <= MAX_CREATURES && rest &&
          PA[slot * 4] === rows[r + 7] && PA[slot * 4 + 1] === rows[r + 10] && PA[slot * 4 + 2] === rows[r + 15] && PA[slot * 4 + 3] === rows[r + 21];
        if (keep) {
          const c = slot * PERSON_FLOATS;
          for (let k = 0; k < PERSON_FLOATS; k++) P[o + k] = PC[c + k];
          P[o] = rows[r]; P[o + 1] = rows[r + 1]; P[o + 2] = rows[r + 2]; P[o + 3] = rows[r + 3];
          P[o + 6] = Math.min(1, Math.max(0, rows[r + 13])); P[o + 7] = Math.min(1, Math.max(0, rows[r + 14]));
          P[o + 8] = Math.min(1, Math.max(0, rows[r + 16])); P[o + 9] = Math.min(1, Math.max(0, rows[r + 17])); P[o + 10] = Math.min(1, Math.max(0, rows[r + 18]));
        } else {
          this.poser.pose(rows, r, P, o, now); posed++;
          if (slot > 0 && slot <= MAX_CREATURES) {
            const c = slot * PERSON_FLOATS;
            for (let k = 0; k < PERSON_FLOATS; k++) PC[c + k] = P[o + k];
            PA[slot * 4] = rows[r + 7]; PA[slot * 4 + 1] = rows[r + 10]; PA[slot * 4 + 2] = rows[r + 15]; PA[slot * 4 + 3] = rows[r + 21]; PF[slot] = fno;
          }
        }
        P[o + 4] *= this._fadeP[i];
      }
      this.posedNow = posed;
      if (this.dressed && nFine) {
        const ends = this.outfitEnds, len = nFine * PERSON_FLOATS;
        ends.fill(0);
        for (let o=0; o<len; o+=PERSON_FLOATS) ends[this.pickOutfit(P,o)]++;
        let at=0;
        for (let j=0; j<ends.length; j++) { const n=ends[j]; ends[j]=at; at+=n; }
        for (let o=0; o<len; o+=PERSON_FLOATS) {
          const offset=ends[this.pickOutfit(P,o)]++ * PERSON_FLOATS;
          for (let k=0; k<PERSON_FLOATS; k++) this.byOutfit[offset+k]=P[o+k];
        }
        for (let k=0; k<len; k++) P[k]=this.byOutfit[k];
      }
      q.writeBuffer(this.bPeople, 0, P, 0, fam[0] * PERSON_FLOATS);
    }
    if (nhv) {
      const rows=this.homeRows ? this.homeRows.sort(HR,nhv,cx,cy,cz) : HR;
      q.writeBuffer(this.bHouses, 0, rows, 0, nhv * HOUSE_FLOATS);
    }
    if (this._nShots) q.writeBuffer(this.bShots, 0, this.shots, 0, this._nShots * SHOT_FLOATS);
    if (ns) q.writeBuffer(this.bShadows, 0, Sd, 0, ns * 8);
    if (nm) q.writeBuffer(this.bMarks, 0, Mk, 0, nm * 8);
    // villages afar and what lies round them
    const vn = this._v;
    vn[0] = Math.min(Math.max(this.nFar | 0, 0), MAX_FAR); vn[1] = Math.min(Math.max(this.nGround | 0, 0), MAX_GROUND);
    vn[2] = Math.min(Math.max(this.nFences | 0, 0), MAX_FENCES); vn[3] = Math.min(Math.max(this.nSmoke | 0, 0), MAX_SMOKE);
    if (this.bFar) {
      this._prepareGround(cx, cy, cz, vn[1], P);
      if (vn[0]) q.writeBuffer(this.bFar, 0, this.far, 0, vn[0] * FAR_FLOATS);
      if (vn[1]) q.writeBuffer(this.bGround, 0, this._gFar, 0, vn[1] * DRAW_FLOATS);
      if (this._nNear) q.writeBuffer(this.bGroundNear, 0, this._gNear, 0, this._nNear * DRAW_FLOATS);
      if (vn[2]) q.writeBuffer(this.bFences, 0, this.fences, 0, vn[2] * FENCE_FLOATS);
      if (vn[3]) q.writeBuffer(this.bSmoke, 0, this.smoke, 0, vn[3] * SMOKE_FLOATS);
    }
    this._prepareCut(cam);
  }

  // The halves of what the Sword cut, as the cut twins draw them (nothing while there are none). People: their pose is
  // worked out once (frozen as they were cut), then the half's turn is laid into the pose's own whole-body turn and its
  // plane carried into the frame before it; animals: the half's turn into the row's 8 and 9 (see the twins). While the
  // Sword warms up, each twin draws one instance in front of the eye whose plane discards every pixel.
  _prepareCut(cam) {
    const N = this._cutN; N[0] = N[1] = N[2] = N[3] = N[4] = 0;
    const sw = this.sword, warm = !!(sw && sw.warm > 0) && !!this.pPeopleCut;
    const n = Math.min(this.nCuts | 0, MAX_HALVES), nh = Math.min(this.nCutHouses | 0, MAX_HOUSE_HALVES), ns = Math.min(this.nCutShots | 0, MAX_SHOT_HALVES);
    if (!this.pPeopleCut || (!n && !nh && !ns && !warm)) return;
    const C = this.cuts, P = this._cutP, A = this._cutA, M = this._cutM, PF = PERSON_FLOATS, now = this.engine.time || 0;
    let np = 0, na = 0;
    // people
    for (let i = 0; i < n; i++) {
      const o = i * CUT_FLOATS; if (C[o + 47] !== 0) continue;
      const slot = C[o + 44] | 0, sid = C[o + 45], pose = this._cutPose, po = slot * PF;
      if (this._cutSid[slot] !== sid) {
        const R = this._cutRow; for (let k = 0; k < CREATURE_FLOATS; k++) R[k] = C[o + k];
        R[23] = 0;                                       // (no memory: posed afresh, once)
        this.poser.pose(R, 0, pose, po, now); this._cutSid[slot] = sid;
      }
      const r = np++ * (PF + 4);
      for (let k = 0; k < PF; k++) P[r + k] = pose[po + k];
      // the pose's turn R0 = rotX(p0) rotZ(r0) and lunge off0, under the half's frame Mf: M = Mf R0
      const p0 = pose[po + 12], r0 = pose[po + 13], cp = Math.cos(p0), sp = Math.sin(p0), cr = Math.cos(r0), sr = Math.sin(r0);
      // (R0 rows: [cr, -sr, 0], [cp sr, cp cr, -sp], [sp sr, sp cr, cp])
      const R00 = cr, R01 = -sr, R02 = 0, R10 = cp * sr, R11 = cp * cr, R12 = -sp, R20 = sp * sr, R21 = sp * cr, R22 = cp;
      const f = o + 27;
      for (let a = 0; a < 3; a++) {
        const m0 = C[f + a * 3], m1 = C[f + a * 3 + 1], m2 = C[f + a * 3 + 2];
        M[a * 3] = m0 * R00 + m1 * R10 + m2 * R20; M[a * 3 + 1] = m0 * R01 + m1 * R11 + m2 * R21; M[a * 3 + 2] = m0 * R02 + m1 * R12 + m2 * R22;
      }
      const s = C[o + 20] > 0 ? C[o + 20] : 1, ox = pose[po + 14], oy = pose[po + 15], oz = pose[po + 46];
      P[r] = C[o + 24] + s * (C[f] * ox + C[f + 1] * oy + C[f + 2] * oz);
      P[r + 1] = C[o + 25] + s * (C[f + 3] * ox + C[f + 4] * oy + C[f + 5] * oz);
      P[r + 2] = C[o + 26] + s * (C[f + 6] * ox + C[f + 7] * oy + C[f + 8] * oz);
      eulerYXZ(M, P, r + 3, r + 12, r + 13);
      P[r + 14] = 0; P[r + 15] = 0; P[r + 46] = 0;
      P[r + 4] *= C[o + 46];
      // the plane: n_l = R0^T n_f, d_l = d_f + n_f . off0
      const nx = C[o + 36], ny = C[o + 37], nz = C[o + 38];
      P[r + PF] = R00 * nx + R10 * ny + R20 * nz; P[r + PF + 1] = R01 * nx + R11 * ny + R21 * nz; P[r + PF + 2] = R02 * nx + R12 * ny + R22 * nz;
      P[r + PF + 3] = C[o + 39] + nx * ox + ny * oy + nz * oz;
    }
    // animals, then birds and rabbits
    for (let fam = 1; fam <= 2; fam++) {
      for (let i = 0; i < n; i++) {
        const o = i * CUT_FLOATS; if (C[o + 47] !== fam) continue;
        const r = na++ * 32, kind = Math.round(C[o + 4]);
        for (let k = 0; k < CREATURE_FLOATS; k++) A[r + k] = C[o + k];
        for (let k = 0; k < 9; k++) M[k] = C[o + 27 + k];
        const s = C[o + 20] > 0 ? C[o + 20] : 1, mid = (kind === 18 ? 0.16 : kind === 16 ? 0.17 : ANIMALS[kind] ? ANIMALS[kind].body[3] : 0.5) * s;
        eulerYXZ(M, A, r + 3, r + 9, r + 8);
        // (turned about its middle: the origin moved so the frame's own origin is where the half's is)
        A[r] = C[o + 24] + mid * M[1]; A[r + 1] = C[o + 25] + mid * (M[4] - 1); A[r + 2] = C[o + 26] + mid * M[7];
        A[r + 20] = s * C[o + 46];
        for (let k = 0; k < 8; k++) A[r + 24 + k] = C[o + 36 + k];
      }
      N[fam] = fam === 1 ? na : na - N[1];
    }
    N[0] = np;
    const q = this.device.queue;
    // (the warm-up: one instance each, 4 m before the eye, discarding every pixel)
    if (warm) {
      const wx = cam.x + (cam.dx || 0) * 4, wy = cam.y + (cam.dy || 0) * 4 - 1, wz = cam.z + (cam.dz || 1) * 4;
      if (!N[0]) { P.fill(0, 0, PF + 4); P[0] = wx; P[1] = wy; P[2] = wz; P[4] = 1; P[PF + 3] = 1; N[0] = 1; np = 1; }
      // (only with no animal halves at all: an animal first, a rabbit after it)
      if (!na) for (let j = 0; j < 2; j++) { const r = j * 32; A.fill(0, r, r + 32); A[r] = wx; A[r + 1] = wy; A[r + 2] = wz; A[r + 4] = j ? 16 : 11; A[r + 20] = 1; A[r + 27] = 1; N[1 + j] = 1; na++; }
    }
    if (np) q.writeBuffer(this.bCutPeople, 0, P, 0, np * (PF + 4));
    if (na) q.writeBuffer(this.bCutBeasts, 0, A, 0, na * 32);
    let H = this.cutHouses, S = this.cutShots, nH = nh, nS = ns;
    if (warm && !nH) { H = this._warmH || (this._warmH = new Float32Array(HOUSE_CUT_FLOATS)); H.fill(0); H[0] = cam.x + (cam.dx || 0) * 6; H[1] = cam.y - 1; H[2] = cam.z + (cam.dz || 1) * 6; H[4] = 6; H[5] = 5; H[6] = 2.6; H[7] = 1; H[19] = 1; nH = 1; }
    if (warm && !nS) { S = this._warmS || (this._warmS = new Float32Array(SHOT_CUT_FLOATS)); S.fill(0); S[0] = cam.x + (cam.dx || 0) * 3; S[1] = cam.y; S[2] = cam.z + (cam.dz || 1) * 3; S[6] = 1; S[7] = 1; S[11] = 1; nS = 1; }
    if (nH) {
      if(this.homeCutRows)H=this.homeCutRows.sort(H,nH,cam.x,cam.y,cam.z);
      q.writeBuffer(this.bCutHouses, 0, H, 0, nH * HOUSE_CUT_FLOATS);
    }
    if (nS) q.writeBuffer(this.bCutShots, 0, S, 0, nS * SHOT_CUT_FLOATS);
    N[3] = nH; N[4] = nS;
  }

  // What lies on the land, as drawn (see DRAW_FLOATS): the game's rows (left as they are: the grass reads them too)
  // copied with the stretch each piece covers, those out of view left out, near fields to the fine grid's rows and
  // near paths cut into pieces. Sets this._v[1] (rows on the coarse grid) and this._nNear.
  _prepareGround(cx, cy, cz, n, P) {
    const G = this.ground, A = this._gFar, B = this._gNear, st = this.stats, lod = this.engine.lod, map = this.engine.map;
    const fine = (this.engine.farFolk ?? 0) < 2, y0 = lod ? lod.yMin : -1e4, y1 = lod ? lod.yMax : 1e4;
    let na = 0, nb = 0, cut = 0, culled = 0;
    for (let i = 0; i < n; i++) {
      const o = i * GROUND_FLOATS, x = G[o], z = G[o + 1], hl = G[o + 4], hw = G[o + 5], R = hyp(hl, hw) + 2;
      // (the rim a field or road grows far off, to stay a pixel or two wide, is part of its box: about 1.2 pixels)
      const dh = Math.max(hyp(x - cx, z - cz) - R, 0), rim = Math.max(0.6, hyp(dh, cy - y1) * 0.006);
      if (P && !boxSeen(P, x - R - rim, y0, z - R - rim, x + R + rim, y1, z + R + rim)) { culled++; continue; }
      // (how far off it is, height and all: fields a kilometre below the eye are as far as a kilometre across the land;
      // the land's height under its middle only where it can matter)
      const d = map && dh < PATH_FAR ? Math.max(hyp3(x - cx, cy - map.solidAt(x, z), z - cz) - R, 0) : dh;
      const kind = Math.round(G[o + 3]);
      if (kind !== 0 && fine && d < (this.nearField ?? NEAR_FIELD) && nb < MAX_NEAR_FIELDS) {
        const b = nb++ * DRAW_FLOATS;
        for (let k = 0; k < 8; k++) B[b + k] = G[o + k];
        B[b + 8] = -hl; B[b + 9] = hl; B[b + 10] = 0; B[b + 11] = 0;
        continue;
      }
      // (a path: in pieces of PATH_PIECE m near the eye, longer further off, as long as there is room)
      let pieces = kind === 0 ? Math.ceil(2 * hl / Math.max(PATH_PIECE, d * PATH_GROW)) : 1;
      if (na + pieces > MAX_GROUND_DRAW) pieces = 1;
      if (na >= MAX_GROUND_DRAW) break;
      for (let p = 0; p < pieces; p++) {
        const a = na++ * DRAW_FLOATS;
        for (let k = 0; k < 8; k++) A[a + k] = G[o + k];
        A[a + 8] = p === 0 ? -hl : -hl + 2 * hl * p / pieces; A[a + 9] = p === pieces - 1 ? hl : -hl + 2 * hl * (p + 1) / pieces; A[a + 10] = 0; A[a + 11] = 0;
      }
      if (pieces > 1) cut += pieces;
    }
    this._v[1] = na; this._nNear = nb;
    st.culledGround = culled; st.nearFields = nb; st.pathPieces = cut;
  }

  // The window the simulation holds moved through the world: every row in use moves the other way with it (so the
  // game need not move them itself; it may simply write them afresh each frame from its own, moved, state).
  shift(dx, dz) {
    const C = this.creatures, H = this.houses, S = this.shots;
    for (let i = 0, n = Math.min(this.nCreatures | 0, MAX_CREATURES); i < n; i++) { C[i * CREATURE_FLOATS] -= dx; C[i * CREATURE_FLOATS + 2] -= dz; }
    for (let i = 0, n = Math.min(this.nHouses | 0, MAX_HOUSES); i < n; i++) { H[i * HOUSE_FLOATS] -= dx; H[i * HOUSE_FLOATS + 2] -= dz; }
    for (let i = 0, n = Math.min(this.nShots | 0, MAX_SHOTS); i < n; i++) { S[i * SHOT_FLOATS] -= dx; S[i * SHOT_FLOATS + 2] -= dz; }
    const Fa = this.far, Gr = this.ground, Fe = this.fences, Sm = this.smoke;
    for (let i = 0, n = Math.min(this.nFar | 0, MAX_FAR); i < n; i++) { Fa[i * FAR_FLOATS] -= dx; Fa[i * FAR_FLOATS + 2] -= dz; }
    for (let i = 0, n = Math.min(this.nGround | 0, MAX_GROUND); i < n; i++) { Gr[i * GROUND_FLOATS] -= dx; Gr[i * GROUND_FLOATS + 1] -= dz; }
    for (let i = 0, n = Math.min(this.nFences | 0, MAX_FENCES); i < n; i++) { const o = i * FENCE_FLOATS; Fe[o] -= dx; Fe[o + 1] -= dz; Fe[o + 2] -= dx; Fe[o + 3] -= dz; }
    for (let i = 0, n = Math.min(this.nSmoke | 0, MAX_SMOKE); i < n; i++) { Sm[i * SMOKE_FLOATS] -= dx; Sm[i * SMOKE_FLOATS + 1] -= dz; }
  }

  _group() { const s = this.engine.sim; return this.groups[s.schedule * Sim.CYCLE + s.phase]; }

  // The bodies, houses and thrown things (they write depth). c: the engine's counts.
  // (the engine's switches, for measuring what each costs: folkNear, folkFar, folkGround, smoke; false leaves it out)
  _on(part) { const p = this.engine.parts; return !p || p[part] !== false; }

  drawSolid(pass, c) {
    this.stats.idxVerts = 0;
    if (!this._on('folkNear')) return;
    const fam = this._fam, first = this._first;
    if (!(fam[0] + fam[1] + fam[2] + fam[3] + this._nHouses + this._nShots)) return;
    pass.setBindGroup(1, this._group());
    const meshes = this._meshes, pipes = this._pipes;
    for (let f = 0; f < 4; f++) {
      if (!fam[f]) continue;
      const m = meshes[f];
      pass.setPipeline(pipes[f]); pass.setVertexBuffer(0, m.vb); pass.setVertexBuffer(1, f === FAMILY_PEOPLE ? this.bPeople : this.bCreatures); pass.setIndexBuffer(m.ib, m.format);
      if (f === FAMILY_PEOPLE) {
        // (the fine figures, then a city's coarse ones: the same shader and poses, another mesh)
        const nf = this._nFine, nc = fam[0] - nf, mc = this.mPeopleFar;
        if (nf && this.dressed) {
          let start=0;
          for (let j=0; j<this.ranges.length; j++) {
            const n=this.outfitEnds[j]-start, r=this.ranges[j];
            if (n) {
              pass.drawIndexed(r.count,n,r.start,0,start);
              c.draws++; c.tris+=r.count*n/3; this.stats.idxVerts+=r.count*n;
              start+=n;
            }
          }
        } else if (nf) { pass.drawIndexed(m.count, nf, 0, 0, 0); c.draws++; c.tris += this.shown[0] * nf; this.stats.idxVerts += m.count * nf; }
        if (nc) { pass.setVertexBuffer(0, mc.vb); pass.setIndexBuffer(mc.ib, mc.format); pass.drawIndexed(mc.count, nc, 0, 0, nf); c.draws++; c.tris += this.shown[6] * nc; this.stats.idxVerts += mc.count * nc; }
        continue;
      }
      pass.drawIndexed(m.count, fam[f], 0, 0, first[f]); c.draws++; c.tris += this.shown[f === 3 ? 5 : f] * fam[f]; this.stats.idxVerts += m.count * fam[f];
    }
    if (this._nHouses) this._drawHomes(pass,c,this.pHouses,this.bHouses,this.homeRows,this._nHouses);
    if (this._nShots && this.pShots) {
      const m = this.mShots;
      pass.setPipeline(this.pShots); pass.setVertexBuffer(0, m.vb); pass.setVertexBuffer(1, this.bShots); pass.setIndexBuffer(m.ib, m.format);
      pass.drawIndexed(m.count, this._nShots); c.draws++; c.tris += this.shown[4] * this._nShots; this.stats.idxVerts += m.count * this._nShots;
    }
  }
  // The halves of what the Sword cut (in the main pass after the folk; sword-ground's hook calls it): one draw per twin
  // that has any
  _drawHomes(pass,c,pipe,buf,rows,total){
    const ends=rows?.ends;
    pass.setPipeline(pipe);pass.setVertexBuffer(1,buf);
    let first=0,previous=null;
    for(let j=0;j<(ends?.length??1);j++){
      const n=(ends?ends[j]:total)-first;
      if(!n)continue;
      const m=j?this.mHomes:this.mHouses;
      if(m!==previous){
        pass.setVertexBuffer(0,m.vb);pass.setIndexBuffer(m.ib,m.format);
        previous=m;
      }
      const count=j?this.homeRanges[j].count:m.count;
      pass.drawIndexed(count,n,j?this.homeRanges[j].start:0,0,first);
      c.draws++;c.tris+=(j?count/3:this.shown[3])*n;this.stats.idxVerts+=count*n;
      first+=n;
    }
  }
  drawCut(pass, c) {
    const N = this._cutN; if (!this.pPeopleCut || !(N[0] + N[1] + N[2] + N[3] + N[4]) || !this._on('folkNear')) return;
    pass.setBindGroup(1, this._group());
    if (N[0]) this._drawCutOne(pass, c, this.pPeopleCut, this.mPeople, this.bCutPeople, N[0], 0, this.shown[0]);
    if (N[1]) this._drawCutOne(pass, c, this.pBeastsCut, this.mBeasts, this.bCutBeasts, N[1], 0, this.shown[1]);
    if (N[2]) this._drawCutOne(pass, c, this.pSmallCut, this.mSmall, this.bCutBeasts, N[2], N[1], this.shown[2]);
    if (N[3]) this._drawHomes(pass,c,this.pHousesCut,this.bCutHouses,this.homeCutRows,N[3]);
    if (N[4]) this._drawCutOne(pass, c, this.pShotsCut, this.mShots, this.bCutShots, N[4], 0, this.shown[4]);
  }
  _drawCutOne(pass, c, pipe, m, buf, n, first, shown) {
    pass.setPipeline(pipe); pass.setVertexBuffer(0, m.vb); pass.setVertexBuffer(1, buf); pass.setIndexBuffer(m.ib, m.format);
    pass.drawIndexed(m.count, n, 0, 0, first); c.draws++; c.tris += shown * n;
  }
  // The practice tower's shadows, in the same draw: the standing tower's as one round caster, and one under each loose
  // block of a size to see, paler the higher it flies, so that a falling stone can be read against the ground it will
  // meet and a lying one sits on it. Returns how many shadows there are now.
  stoneShadows(keep, ns, cam, castK, P) {
    const Sd = this._shadows, end = Math.min(SHADOW_MAX, ns + STONE_SHADOWS), map = this.engine.map;
    let top = keep.y;
    for (let i = 0; i < keep.n; i++) {
      const b = keep.blocks[i];
      if (b.state === 0) { top = Math.max(top, b.y + b.h / 2); continue; }
      const wide = Math.max(b.w, b.d);
      if (wide < 0.45 || ns >= end - 1) continue;
      const dx = b.x - cam.x, dz = b.z - cam.z, d2 = dx * dx + dz * dz;
      if (d2 > STONE_SHADOW_REACH * STONE_SHADOW_REACH) continue;
      const floor = map ? map.solidAt(b.x, b.z) : keep.y, thick = Math.min(b.w, b.h, b.d);
      const above = b.y - floor - thick / 2, dark = 0.46 * (1 - smooth(0.3, 9, above)) * (1 - smooth(0.7 * STONE_SHADOW_REACH, STONE_SHADOW_REACH, Math.sqrt(d2)));
      if (dark < 0.02) continue;
      // (the two of its sides that lie flattest are its footprint: across.. its width, or its height where it stands on end)
      let ax = Math.cos(b.yaw), az = Math.sin(b.yaw), flat = 1;
      if (b.qw !== undefined) {
        ax = 1 - 2 * (b.qy * b.qy + b.qz * b.qz); az = 2 * (b.qx * b.qz - b.qw * b.qy); flat = Math.sqrt(ax * ax + az * az);
      }
      const spread = 1 + 0.25 * Math.max(0, above), hw = (0.5 * b.w * flat + 0.5 * b.h * (1 - flat) + 0.12) * spread;
      const hl = (0.25 * (b.d + Math.max(b.d, b.h)) + 0.12) * spread;
      const tall = Math.min(thick + Math.max(0, above), 6), cast = castK * tall + wide + 1;
      if (P && !boxSeen(P, b.x - cast, floor - 2, b.z - cast, b.x + cast, floor + 2, b.z + cast)) { this.stats.culledShadows++; continue; }
      const s = ns++ * 8;
      Sd[s] = b.x; Sd[s + 1] = b.z; Sd[s + 2] = tall; Sd[s + 3] = flat > 0.05 ? Math.atan2(az, ax) : 0;
      Sd[s + 4] = hl; Sd[s + 5] = hw; Sd[s + 6] = dark; Sd[s + 7] = 1;
    }
    const tall = top - keep.y;
    if (tall > 0.3 && ns < SHADOW_MAX) {
      const R = 3.5 + castK * tall;
      if (!P || boxSeen(P, keep.x - R, keep.y - 4, keep.z - R, keep.x + R, top, keep.z + R)) {
        const s = ns++ * 8;
        Sd[s] = keep.x; Sd[s + 1] = keep.z; Sd[s + 2] = tall; Sd[s + 3] = 0;
        Sd[s + 4] = Sd[s + 5] = 3.3; Sd[s + 6] = 0.40; Sd[s + 7] = 0;
      }
    }
    return ns;
  }
  // The soft shadows on the ground (after the land): under each creature and house, and cast away from the sun.
  drawShadows(pass, c) {
    if (!this._nShadows || !this._on('folkNear')) return;
    pass.setBindGroup(1, this._group());
    pass.setPipeline(this.pShadows); pass.setVertexBuffer(0, this.bShadows);
    pass.draw(108, this._nShadows); c.draws++; c.tris += 36 * this._nShadows;     // (the blob under it, the shadow it casts)
  }
  // The marks over heads (last: they write no depth, so the sky must already be drawn).
  drawMarks(pass, c) {
    if (!this._nMarks || !this.pMarks || !this._on('folkNear')) return;
    pass.setBindGroup(1, this._group());
    pass.setPipeline(this.pMarks); pass.setVertexBuffer(0, this.bMarks);
    pass.draw(18, this._nMarks); c.draws++; c.tris += 6 * this._nMarks;
  }

  _vGroup() { const s = this.engine.sim; return this.vGroups[s.schedule * Sim.CYCLE + s.phase]; }
  // Houses of villages not awake, and fences (they write depth: before the land, like the rest)
  drawFar(pass, c) {
    const vn = this._v; if (!this.pFar || !(vn[0] + vn[2]) || !this._on('folkFar')) return;
    pass.setBindGroup(1, this._vGroup());
    if (vn[0]) { pass.setPipeline(this.pFar); pass.setVertexBuffer(0, this.mFar); pass.setVertexBuffer(1, this.bFar); pass.draw(this.nFarVerts, vn[0]); c.draws++; c.tris += vn[0] * this.nFarVerts / 3; }
    if (vn[2]) { pass.setPipeline(this.pFences); pass.setVertexBuffer(0, this.bFences); pass.draw(90, vn[2]); c.draws++; c.tris += vn[2] * 30; }
  }
  // Fields, paths, roads and trodden ground (after the land, before the shadows)
  drawGround(pass, c) {
    // (part of 'villages afar' in the Costs run too, near ones and all)
    const n = this._v[1], nn = this._nNear; this.stats.groundVerts = 0;
    if (!this.pGround || !(n + nn) || !this._on('folkGround') || !this._on('folkFar')) return;
    pass.setBindGroup(1, this._vGroup());
    // (fields near the eye, on the fine grid, first: the game writes a village's fields before its paths and the roads,
    // and a path is drawn over the field it crosses; the near paths' pieces are among the coarse rows)
    if (nn) { pass.setPipeline(this.pGroundNear); pass.setVertexBuffer(0, this.bGroundNear); pass.draw(864, nn); c.draws++; c.tris += nn * 288; }
    if (n) { pass.setPipeline(this.pGround); pass.setVertexBuffer(0, this.bGround); pass.draw(96, n); c.draws++; c.tris += n * 32; }
    this.stats.groundVerts = n * 96 + nn * 864;
  }
  // Chimney smoke (after the sky: it writes no depth)
  drawSmoke(pass, c) {
    // (part of 'villages afar' in the Costs run too, near ones and all)
    const n = this._v[3]; if (!this.pSmoke || !n || !this._on('smoke') || !this._on('folkFar')) return;
    pass.setBindGroup(1, this._vGroup());
    pass.setPipeline(this.pSmoke); pass.setVertexBuffer(0, this.bSmoke); pass.draw(48, n); c.draws++; c.tris += n * 16;
  }

  destroy() {
    this._destroyed = true;
    this._wave2Args = null;
    for (const b of [this.mFar, this.bFar, this.bGround, this.bGroundNear, this.bFences, this.bSmoke]) b?.destroy();
    this.homeTexture?.destroy();
    for (const m of [this.dressed, this.mPeople, this.mPeopleFar, this.mBeasts, this.mBeastsFar, this.mSmall, this.mShots, this.mHouses, this.mHomes]) if (m) { m.vb.destroy(); m.ib.destroy(); }
    for (const b of [this.ubo, this.bCreatures, this.bHouses, this.bShots, this.bShadows, this.bMarks, this.bPeople, this.bCutPeople, this.bCutBeasts, this.bCutHouses, this.bCutShots]) b?.destroy();
  }
}
