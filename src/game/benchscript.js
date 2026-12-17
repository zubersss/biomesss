// The benchmark's route over the test ground: about ten minutes, every power in every form, on every material.
// It opens and closes with a "ladder" (pure load added step by step until frames come late: once cool, once
// warm), and near the start each part of the engine is switched off alone for a moment to see what it costs.
// A segment: { name, dur (s), at: [x, z] (jump there first), yaw, face (direction to look when standing),
//              go: [[x, z, gait]...], gait, pitch, jumpEvery, cost (measure parts here), ladder: [units...], rung (s),
//              casts: [{ t, power, hold (s; none = tap), area, dir, pitch, yaw, sweep, jump }] }
// Powers: 0 wind, 1 fire, 2 water, 3 gravity, 4 ice, 5 storm (once lightning), 6 mist, 7 bloom, 8 time, 9 space. area: place on the
// size slider, 0 (4 m) .. 1 (the whole map); 0.2 (about 13 m) if none. dir: the way the thumb slides on the cast pad,
// [right, up]; none = the thumb stays put.
// Pitch: > 0 looks down (0.06 aims about 50 m ahead).
// fly: { to: [x, z], back: [x, z], high } makes a segment a flight that flies itself (see FlightPilot below);
// fly: { to: [x, z], hold: { height } } climbs toward `to` and then hovers there, looking across (the Costs run).
// costs: { parts: [...], leg, sweep, wait } makes a segment a block of the Costs run (see bench.js).
import { clamp, wrapAngle } from '../core/math.js';

const WIND = 0, FIRE = 1, WATER = 2, GRAV = 3, ICE = 4, BOLT = 5, MIST = 6, GROW = 7, TIME = 8, SPACE = 9;

// Units of pure load added per frame on each rung of the ladder (one unit is about 0.14 ms of work at full clock).
const LADDER = [0, 10, 20, 30, 45, 60, 80, 100, 125, 150, 180];

export function testScript(totalSeconds = 600) {
  const s = [
    { name: 'ladder, cool', dur: 2, at: [1536, 1500], yaw: 0.6, face: 0.6, ladder: LADDER, rung: 4 },
    { name: 'parts switched off one by one', dur: 2, face: 0.6, cost: true },
    { name: 'walk, run, jump', dur: 25, go: [[1520, 1525, 'walk'], [1490, 1600], [1440, 1640, 'sprint']], jumpEvery: 4,
      casts: [{ t: 6, power: WIND }, { t: 14, power: GRAV }, { t: 20, power: WATER }] },
    { name: 'hollow: water, gravity, wind', dur: 45, at: [1440, 1650], yaw: 0.4, face: 0.4,
      casts: [{ t: 1, power: WATER, hold: 16, pitch: 0.06 }, { t: 19, power: GRAV, hold: 8, pitch: 0.06, dir: [0, 1] }, { t: 29, power: WIND, hold: 8, pitch: 0.06, sweep: 0.3, dir: [0, 1] },
              { t: 39, power: GRAV, pitch: 0.06 }, { t: 41, power: FIRE, hold: 3, pitch: 0.06 }] },
    { name: 'dunes: wind, whirl, slam, glass', dur: 75, at: [2300, 1300], yaw: 1.3, go: [[2380, 1310, 'sprint'], [2440, 1270, 'sprint']], face: 1.3,
      casts: [{ t: 12, power: WIND, hold: 10, pitch: 0.05, sweep: 0.35, dir: [0, 1] }, { t: 24, power: WIND, hold: 9, pitch: 0.07 }, { t: 35, power: GRAV, pitch: 0.06 },
              { t: 38, power: WATER, hold: 6, pitch: 0.08 }, { t: 46, power: FIRE, hold: 8, pitch: 0.08 }, { t: 56, power: GRAV, hold: 9, pitch: 0.07, dir: [0, 1] }, { t: 67, power: WIND }, { t: 70, power: WIND }] },
    { name: 'meadow: fire, wind, water, rain', dur: 80, at: [900, 2150], yaw: 3.0, face: 3.0, go: [[900, 2170, 'walk']],
      casts: [{ t: 3, power: FIRE, pitch: 0.09 }, { t: 6, power: FIRE, hold: 5, pitch: 0.07, sweep: 0.5 }, { t: 20, power: WIND, hold: 10, pitch: 0.06, sweep: 0.2, dir: [0, 1] },
              { t: 34, power: GRAV, hold: 6, pitch: 0.07, dir: [0, 1] }, { t: 44, power: WATER, hold: 9, pitch: 0.07, sweep: 0.4 }, { t: 56, power: WATER, hold: 10, pitch: 0.06, area: 0.72 }, { t: 70, power: FIRE, hold: 6, pitch: 0.05, sweep: 0.6 }] },
    { name: 'snow slope: slam, heat, blizzard', dur: 75, at: [1536, 800], yaw: 0, face: 0, go: [[1536, 770, 'run']],
      casts: [{ t: 4, power: GRAV, pitch: -0.02 }, { t: 12, power: FIRE, hold: 9, pitch: 0.0 }, { t: 24, power: WIND, hold: 10, pitch: -0.02, sweep: 0.4, dir: [0, 1] },
              { t: 37, power: WATER, hold: 6, pitch: 0.0 }, { t: 46, power: GRAV, hold: 9, pitch: 0.0 }, { t: 58, power: GRAV, pitch: -0.05 }, { t: 62, power: WATER, hold: 9, pitch: 0.06, area: 0.72 }] },
    { name: 'lake: waves, gather, rain', dur: 60, at: [905, 1500], yaw: -1.57, face: -1.57, go: [[880, 1500, 'run']],
      casts: [{ t: 4, power: WIND, hold: 9, pitch: 0.05, sweep: 0.3, dir: [0, 1] }, { t: 15, power: GRAV, hold: 11, pitch: 0.05, dir: [0, 1] }, { t: 28, power: WATER, pitch: 0.06 },
              { t: 31, power: WATER, hold: 8, pitch: 0.06, area: 0.72 }, { t: 42, power: FIRE, hold: 8, pitch: 0.05 }, { t: 52, power: GRAV, pitch: 0.05 }] },
    { name: 'everything at once', dur: 110, at: [860, 2300], yaw: 2.4, jumpEvery: 5,
      go: [[900, 2330, 'sprint'], [960, 2300, 'sprint'], [960, 2240, 'sprint'], [900, 2210, 'sprint'], [850, 2250, 'sprint'], [880, 2320, 'sprint'], [950, 2330, 'sprint'], [980, 2260, 'sprint'], [920, 2200, 'sprint'], [860, 2240, 'sprint'], [900, 2300, 'run']],
      casts: [{ t: 2, power: FIRE, hold: 6, pitch: 0.06, sweep: 0.6 }, { t: 10, power: WIND, hold: 9, pitch: 0.05, sweep: 0.4, dir: [0, 1] }, { t: 21, power: WATER, hold: 8, pitch: 0.06, area: 0.72 },
              { t: 31, power: GRAV, hold: 8, pitch: 0.06, dir: [0, 1] }, { t: 41, power: FIRE, hold: 7, pitch: 0.05, sweep: 0.7 }, { t: 50, power: WIND, hold: 10, pitch: 0.06 }, { t: 62, power: GRAV },
              { t: 65, power: WATER, hold: 8, pitch: 0.07, sweep: 0.3 }, { t: 75, power: FIRE, hold: 8, pitch: 0.06, sweep: 0.5 }, { t: 85, power: WIND, hold: 9, pitch: 0.04, sweep: 0.5, dir: [0, 1] },
              { t: 96, power: GRAV, hold: 8, pitch: 0.05, dir: [0, 1] }, { t: 106, power: WIND }] },
  ];
  // the rest of the time: a long sprint with the powers still going, so the heat keeps building; then the ladder again, warm
  const ladderSecs = LADDER.length * 4;
  const used = s.reduce((a, x) => a + x.dur, 0) + 21 + 2 * ladderSecs + 2;
  const rest = Math.max(20, totalSeconds - used);
  const casts = [];
  // every power in turn, at growing sizes, sent a different way each time
  const ways = [[0, 1], undefined, [1, 0], [0, -1], [-1, 0]];
  for (let t = 3, i = 0; t < rest - 8; t += 11, i++) casts.push({ t, power: i % 5, hold: 7, pitch: 0.06, sweep: 0.4, area: 0.15 + 0.12 * (i % 6), dir: ways[i % 5] });
  s.push({ name: 'long run', dur: rest, go: [[1000, 2150, 'sprint'], [1200, 1900, 'sprint'], [1400, 1700, 'sprint'], [1536, 1500, 'sprint'], [1700, 1400, 'sprint'], [1900, 1350, 'sprint'], [2150, 1320, 'sprint'], [2400, 1300, 'sprint']], jumpEvery: 6, casts });
  s.push({ name: 'ladder, warm', dur: 2, at: [1536, 1500], yaw: 0.6, face: 0.6, ladder: LADDER, rung: 4 });
  return s;
}

// A flight, the last scene of every quick check: take off, climb to about 300 m over the ground while flying across
// the middle of the map (from `from` toward `to`), hover there looking steeply down while turning round, then a long
// dive back toward `back`, down to the ground and a landing.
export const FLIGHT_NAME = 'flight: climb to 300 m, across the map, look down, dive';
function flight(from, to, back) {
  const yaw = Math.atan2(to[0] - from[0], -(to[1] - from[1]));
  return { name: FLIGHT_NAME, dur: 48, at: from, yaw, face: yaw, pitch: 0.1, fly: { to, back, high: 300 } };
}

// Flies a flight scene by itself. Each frame, after the benchmark's driver has set its thumbs, the pilot takes over
// the stick, the jump and fly buttons, and the way the camera looks. It goes on to its next step when the flight has
// got there (high enough, near enough, low enough), not by the clock, so the same flight works over every map.
export class FlightPilot {
  constructor(seg) { this.seg = seg; this.step = 'take off'; this.since = 0; this.pressedAt = -1e9; this.t = -1; this.low = 0; this.holdYaw = 0; }
  // A flight with hold: at its height and still for a moment (the Costs run measures from then on).
  get holding() { return this.step === 'hold' && this.since > 2; }
  // t: seconds into the scene. input: the driver standing in for the thumbs (its fields are overwritten).
  drive(t, dt, input, player, camera) {
    if (t < this.t) { this.step = 'take off'; this.since = 0; this.pressedAt = -1e9; this.low = 0; }   // (the scene began again)
    this.t = t; this.since += dt;
    const f = this.seg.fly, high = (f.hold && f.hold.height) || f.high || 300, to = f.to, back = f.back || f.to;
    const toward = p => Math.atan2(p[0] - player.x, -(p[1] - player.z));
    const next = step => { this.step = step; this.since = 0; };
    let yaw = toward(to), pitch = 0.1, moveY = 0, sprint = false, rise = false, press = false;
    // (one press of the fly button at a time: a second is only tried if the first did nothing for a second)
    const tap = (gap = 1) => { if (t - this.pressedAt > gap) { press = true; this.pressedAt = t; } };
    switch (this.step) {
      case 'take off':
        if (!player.flying && this.since > 0.3) tap();
        if (player.flying && this.since > 1) next('climb');
        break;
      case 'climb':           // looking up a little, the stick pushed all the way and the jump button held (let go near the top)
        pitch = -0.35; moveY = 1; sprint = true; rise = player.altitude < high - 60;
        if (player.altitude > high - 10) { this.holdYaw = toward(to); next(f.hold ? 'hold' : 'across'); }
        break;
      case 'hold':            // (hold only) let go: a hover at the height, looking across toward `to`, the height kept
        yaw = this.holdYaw; pitch = f.hold.pitch ?? 0.1;
        rise = player.altitude < high - 15;
        break;
      case 'across': {        // level at the height, at full speed
        pitch = clamp((player.altitude - high) / 80, -0.35, 0.35); moveY = 1; sprint = true;
        // (the way down is chosen once, as the hover begins, so the camera does not swing round when it is passed)
        if (Math.hypot(to[0] - player.x, to[1] - player.z) < 120 || this.since > 12) { this.down = toward(back); next('hover'); }
        break;
      }
      case 'hover':           // let go: the flight slows to a hover; the camera looks steeply down and turns round
        yaw = this.down; pitch = 1.3;
        if (this.since > 5) next('dive');
        break;
      case 'dive':            // a long dive toward `back`, at full speed
        yaw = this.down; pitch = 0.62; moveY = 1; sprint = true;
        if (player.altitude < 15) next('skim');
        break;
      case 'skim':            // eased down near the ground, then along it for a moment
        yaw = this.down; pitch = player.altitude > 3 ? 0.45 : 0.06; moveY = 0.7;
        this.low = player.altitude < 4 ? this.low + dt : 0;
        if (this.low > 1.5 || this.since > 8) next('land');
        break;
      default:                // stop flying: a fall to the ground, then standing
        yaw = camera.yaw; pitch = 0.2;
        // (the button's second press is fast flight, its third lands: pressed again at once)
        if (player.flying) tap(player.fast ? 0.05 : 1);
    }
    input.moveX = 0; input.moveY = moveY; input.sprint = sprint; input.jumpHeld = rise; input.jumpPressed = false;
    input.flyPressed = press; input.descend = false;
    // turning the camera, through the same path a thumb would use (as the driver does)
    const k = Math.min(1, dt * 3.5);
    input.lookDX = wrapAngle(yaw - camera.yaw) * k / camera.sens; input.lookDY = (pitch - camera.pitch) * k / camera.sens;
  }
}

// The quick check, a little over two minutes: no ladder and no parts table, only the places where the last
// benchmark stuttered or the governor wavered. Enough to tell whether a fix worked.
export function checkScript(place = 'test') {
  if (place === 'snow') return [
    { name: 'from the moraine: the lake and the peak, then down onto the ice', dur: 16, at: [1392, 1716], yaw: 0.72, face: 0.72, pitch: 0.04, go: [[1450, 1640, 'walk']] },
    { name: 'on the ice: heat, wind over the melt, a crush', dur: 30, at: [1560, 1500], yaw: 0.9, face: 0.9,
      casts: [{ t: 2, power: FIRE, hold: 6, pitch: 0.08 }, { t: 10, power: WIND, hold: 6, pitch: 0.07, dir: [1, 0], area: 0.3 }, { t: 18, power: GRAV, hold: 4, pitch: 0.08, dir: [0, -1], area: 0.25 }, { t: 24, power: ICE, hold: 4, pitch: 0.08, dir: [0, 1] }] },
    { name: 'among the pines: fire, wind into it, water on it, a lift', dur: 36, at: [1010, 2240], yaw: 0.6, face: 0.6,
      casts: [{ t: 2, power: FIRE, hold: 5, pitch: 0.06, area: 0.25 }, { t: 9, power: WIND, hold: 7, pitch: 0.05, dir: [0, 1], area: 0.3 }, { t: 18, power: WATER, hold: 7, pitch: 0.06, area: 0.3 }, { t: 27, power: GRAV, hold: 6, pitch: 0.06, dir: [0, 1], area: 0.1 }] },
    { name: 'on the slope: a slam for a slide, a whirl in the snow, two winds', dur: 36, at: [1820, 1560], yaw: -0.9, face: -0.9, pitch: 0.0,
      casts: [{ t: 2, power: GRAV, pitch: -0.02, area: 0.3 }, { t: 6, power: WIND, hold: 7, pitch: 0.04, area: 0.22 }, { t: 15, power: WIND, hold: 5, pitch: 0.04, dir: [1, 0], area: 0.3 }, { t: 21, power: WIND, hold: 5, pitch: 0.04, dir: [-1, 0], area: 0.3 }, { t: 28, power: WATER, hold: 6, pitch: 0.04, area: 0.3 }] },
    { name: 'a gather that falls in on itself, and a run down the valley', dur: 34, at: [1392, 1716], yaw: 3.9, jumpEvery: 6,
      go: [[1340, 1790, 'walk'], [1250, 1920, 'sprint'], [1150, 2060, 'sprint'], [1040, 2200, 'sprint']],
      casts: [{ t: 1, power: GRAV, hold: 3.2, pitch: 0.10, area: 0 }, { t: 14, power: ICE }, { t: 16, power: FIRE }, { t: 18, power: WATER }] },
    flight([1300, 1900], [1800, 1150], [1560, 1500]),
  ];
  // the prairie: tall grass, flowers and the giant fields. (str: how far the thumb slides on the pad, which is how much of the power is used)
  if (place === 'prairie') return [
    { name: 'from the hill: grass and flowers, then a walk into them', dur: 12, at: [1536, 1560], yaw: 0.785, face: 0.785, pitch: 0.08, go: [[1570, 1526, 'walk']] },
    // (what each part of the picture costs is no longer measured here: forcing quality up for it cost the check 4
    // hitches and 8 s of overload, and it timed the finish, which follows the clock. The Costs run measures it.)
    { name: 'in the flowers: a breeze, a storm, a whirl, a touch of heat, a lift', dur: 34, at: [1560, 1536], yaw: 0.785, face: 0.785,
      casts: [{ t: 1, power: WIND, hold: 5, pitch: 0.10, dir: [1, 0], area: 0.3, str: 0.15 }, { t: 7, power: WIND, hold: 6, pitch: 0.10, dir: [1, 0], area: 0.3, str: 1 }, { t: 14, power: WIND, hold: 6, pitch: 0.10, area: 0.22 },
              { t: 21, power: FIRE, hold: 5, pitch: 0.12, dir: [0, 1], str: 0.05 }, { t: 27, power: GRAV, hold: 5, pitch: 0.10, dir: [0, 1], area: 0.25, str: 0.9 }] },
    { name: 'giant dandelions: a moderate wind blows them away, then a storm', dur: 16, at: [1752, 1662], yaw: 2.03, face: 2.03,
      casts: [{ t: 2, power: WIND, hold: 6, pitch: 0.06, dir: [0, 1], area: 0.5, str: 0.28 }, { t: 9.5, power: WIND, hold: 5, pitch: 0.06, dir: [1, 0], area: 0.5, str: 1 }] },
    { name: 'tall grass: fire with the wind behind it, then water on it', dur: 36, at: [1250, 1560], yaw: -1.2, face: -1.2,
      casts: [{ t: 2, power: FIRE, hold: 5, pitch: 0.08, area: 0.25 }, { t: 9, power: WIND, hold: 8, pitch: 0.06, dir: [0, 1], area: 0.4, str: 0.6 }, { t: 20, power: WATER, hold: 9, pitch: 0.07, area: 0.5 }, { t: 31, power: ICE, hold: 4, pitch: 0.08 }] },
    { name: 'among the sunflowers: a crush, two winds against each other, a black hole', dur: 36, at: [1600, 1496], yaw: 0.785, face: 0.785,
      casts: [{ t: 2, power: GRAV, hold: 4, pitch: 0.06, dir: [0, -1], area: 0.3 }, { t: 8, power: WIND, hold: 5, pitch: 0.05, dir: [1, 0], area: 0.3 }, { t: 13.5, power: WIND, hold: 5, pitch: 0.05, dir: [-1, 0], area: 0.3 },
              { t: 20, power: GRAV, hold: 3.2, pitch: 0.08, area: 0 }, { t: 32, power: WATER }, { t: 34, power: ICE }] },
    // (a storm (30 m: benchArea keeps the old slider place's size); mist, then a wind that blows it away; bloom; time slowed, then rewound; a pair of portals, a
    // blink, and water poured into the entrance. The blink is held 0.15 s, still a tap, while the view tips down:
    // a hop of a few metres that stays out of the entrance, so the water at the same aim as the pair falls into it)
    { name: 'lightning, mist, bloom, time and space at the pond', dur: 40, at: [1480, 1838], yaw: 3.14, face: 3.14,
      casts: [{ t: 1, power: BOLT, hold: 5, pitch: 0.10, area: 0.8 }, { t: 6.5, power: MIST, hold: 4, pitch: 0.10, area: 0.8 }, { t: 11.5, power: WIND, hold: 4.5, pitch: 0.10, dir: [1, 0], area: 0.6, str: 0.7 },
              { t: 17, power: GROW, hold: 4, pitch: 0.16, area: 0.6 }, { t: 22.5, power: TIME, hold: 3, pitch: 0.12, area: 0.6 }, { t: 27, power: TIME, hold: 3, pitch: 0.12, dir: [0, -1], area: 0.6 },
              { t: 31.5, power: SPACE, hold: 2, pitch: 0.12, dir: [0, 1], str: 0.6, area: 0.3 }, { t: 35, power: SPACE, hold: 0.15, pitch: 1.2 }, { t: 36.5, power: WATER, hold: 3, pitch: 0.12 }] },
    flight([1000, 1536], [2100, 1536], [1536, 1536]),
  ];
  if (place === 'desert') return [
    { name: 'oasis from the rock, then down into the grass', dur: 16, at: [734, 2236], yaw: 0.82, face: 0.82, pitch: 0.16, go: [[790, 2180, 'walk']] },
    { name: 'under the palms: wind, fire in the grass, water on it', dur: 32, at: [985, 2140], yaw: -1.0, face: -1.0,
      casts: [{ t: 2, power: WIND, hold: 6, pitch: 0.05, area: 0.3 }, { t: 10, power: FIRE, hold: 5, pitch: 0.10, sweep: 0.5, dir: [1, 0] }, { t: 19, power: WATER, hold: 7, pitch: 0.10, sweep: 0.3 }, { t: 28, power: GRAV, pitch: 0.08 }] },
    { name: 'dunes: wind, then water and heat close by', dur: 34, at: [1500, 1420], yaw: 1.2, face: 1.2,
      casts: [{ t: 3, power: WIND, hold: 7, pitch: 0.05, sweep: 0.35, dir: [0, 1], area: 0.38 }, { t: 12, power: WATER, hold: 6, pitch: 0.08 }, { t: 20, power: FIRE, hold: 8, pitch: 0.08 }, { t: 29, power: GRAV, hold: 4.5, pitch: 0.06, dir: [0, 1], area: 0.3 }] },
    { name: 'riverbed: a jet, ice on it, heat on the ice, a crush', dur: 34, at: [1010, 1560], yaw: 2.75, face: 2.75,
      casts: [{ t: 2, power: WATER, hold: 7, pitch: 0.07, dir: [0, 1] }, { t: 10, power: ICE, hold: 6, pitch: 0.07, area: 0.25 }, { t: 17, power: FIRE, hold: 6, pitch: 0.07 },
              { t: 24, power: ICE, hold: 4, pitch: 0.07, dir: [0, 1] }, { t: 29, power: GRAV, hold: 4, pitch: 0.07, dir: [0, -1], area: 0.3 }] },
    { name: 'dunes: two winds against each other, a whirl, a black hole', dur: 40, at: [1500, 1420], yaw: 1.2, face: 1.2,
      casts: [{ t: 2, power: WIND, hold: 5, pitch: 0.05, dir: [1, 0], area: 0.3 }, { t: 7.5, power: WIND, hold: 5, pitch: 0.05, dir: [-1, 0], area: 0.3 }, { t: 14, power: WIND, hold: 6, pitch: 0.06, area: 0.2 },
              { t: 22, power: GRAV, hold: 3.2, pitch: 0.07, area: 0 }, { t: 34, power: FIRE }, { t: 36, power: WATER }, { t: 38, power: ICE }] },
    flight([1000, 1536], [2100, 1536], [1536, 1536]),
  ];
  return [
    { name: 'calm: standing, then walking', dur: 14, at: [1536, 1500], yaw: 0.6, face: 0.6, go: [[1522, 1522, 'walk']] },
    { name: 'dunes: wind, then water and heat close by', dur: 34, at: [2420, 1280], yaw: 1.3, face: 1.3,
      casts: [{ t: 3, power: WIND, hold: 7, pitch: 0.05, sweep: 0.35, dir: [0, 1] }, { t: 12, power: WATER, hold: 6, pitch: 0.08 }, { t: 20, power: FIRE, hold: 8, pitch: 0.08 }, { t: 30, power: GRAV, pitch: 0.06 }] },
    { name: 'meadow: fire, wind, rain', dur: 32, at: [900, 2150], yaw: 3.0, face: 3.0,
      casts: [{ t: 2, power: FIRE, hold: 5, pitch: 0.07, sweep: 0.5 }, { t: 9, power: WIND, hold: 7, pitch: 0.06, sweep: 0.2, dir: [0, 1] }, { t: 18, power: WATER, hold: 8, pitch: 0.06, area: 0.72 }, { t: 28, power: GRAV, pitch: 0.06 }] },
    { name: 'snow slope: heat, blizzard', dur: 22, at: [1536, 800], yaw: 0, face: 0,
      casts: [{ t: 2, power: FIRE, hold: 7, pitch: 0.0 }, { t: 11, power: WIND, hold: 8, pitch: -0.02, sweep: 0.4, dir: [0, 1] }] },
    { name: 'everything at once', dur: 38, at: [860, 2300], yaw: 2.4, jumpEvery: 5,
      go: [[900, 2330, 'sprint'], [960, 2300, 'sprint'], [960, 2240, 'sprint'], [900, 2210, 'sprint'], [850, 2250, 'sprint'], [880, 2320, 'run']],
      casts: [{ t: 2, power: FIRE, hold: 6, pitch: 0.06, sweep: 0.6 }, { t: 10, power: WIND, hold: 7, pitch: 0.05, sweep: 0.4, dir: [0, 1] }, { t: 19, power: WATER, hold: 7, pitch: 0.07, sweep: 0.3 },
              { t: 28, power: FIRE, hold: 6, pitch: 0.06, sweep: 0.5 }, { t: 35, power: GRAV }] },
    flight([1536, 2050], [1536, 1000], [1536, 1500]),
  ];
}

// The Costs run, about five and a half minutes: what each part of the picture (and the simulation's resting tiles)
// costs, as work at full clock, at the quality the governor had chosen (held still). First on the ground where the
// quick check begins (no casts, the player and the camera still), with a sweep through the steps of sharpness; then
// hovering 300 m up, looking across; then back on the ground under the heaviest sky the powers make (the owner, build
// 929: "things start to slow down when the storm and a bunch of abilities are used through out the whole map"): a
// wide fire and a wide freeze, a bloom, the whole map's mist, slowed time, wind and rain, and the storm over the whole
// map cast last (casting any other power ends the benchmark's storms), then the parts that weather can make dearer
// off and on while it rages (the storm lives two minutes: the 8 parts take about 70 s). The parts are the engine's
// own switches (engine.parts, sim.rest): skipping a draw changes no shader, so nothing is compiled during the run.
export const COST_PARTS = ['terrain', 'farLand', 'trees', 'groves', 'plants', 'flowers', 'folkNear', 'folkFar', 'sky', 'clouds', 'particles', 'rest'];
export const HEAVY_PARTS = ['particles', 'clouds', 'sky', 'terrain', 'plants', 'trees', 'flowers', 'rest'];
// (a forest's own layers, weighed apart where a place names them (the Jungle): the leaf cards, bushes and ferns drawn
// after the land; the trees from afar, one card each; the trees' shadows. Each is part of 'trees' and 'plants' above;
// never timed alone on the phone before build 1131. With the leaf cards off the land behind them is shaded instead:
// read that row beside the land's.)
export const FOREST_PARTS = ['leafCards', 'farTrees', 'treeShadows'];
// (t s into the segment, held for hold s; area: the slider's place; yaw: off the spot's own bearing, so that the fire
// and the freeze do not meet; the storm last)
const HEAVY_CASTS = [[0.5, FIRE, 3, 0.8, -0.4], [4.5, ICE, 3, 0.8, 0.4], [8.5, GROW, 2, 0.8, 0], [11.5, MIST, 3, 1, 0], [15.5, TIME, 2, 1, 0],
  [18.5, WIND, 3, 1, 0, [1, 0]], [22.5, WATER, 4, 1, 0], [27.5, BOLT, 5.3, 1, 0]];
const COST_SPOTS = {
  prairie: { at: [1560, 1536], yaw: 0.785, pitch: 0.08, to: [2100, 1536] },
  snow: { at: [1392, 1716], yaw: 0.72, pitch: 0.04, to: [1800, 1150] },
  desert: { at: [734, 2236], yaw: 0.82, pitch: 0.16, to: [1536, 1536] },
  test: { at: [1536, 1500], yaw: 0.6, pitch: 0.2, to: [1536, 1000] },
  // (under the roof, 500 m from the glade the Jungle starts in, where the forest stands thickest within reach of it
  // (canopy 0.9: tools/tests/stills-exact.js 'forest', the same spot and bearing); then up, toward the glade)
  jungle: { at: [1717, 2002], yaw: 1.8, pitch: 0.04, to: [1536, 1536], parts: [...COST_PARTS, ...FOREST_PARTS] },
};
// settle: seconds the governor is first left at work at the ground spot to find the phone's own levels (when it had
// none remembered for the place); quality is frozen from the first block on.
export function costsScript(place = 'test', { settle = 0, light = false } = {}) {
  const p = COST_SPOTS[place] || COST_SPOTS.test;
  return [
    ...(settle > 0 ? [{ name: 'the governor finds its levels', dur: settle, at: p.at, yaw: p.yaw, face: p.yaw, pitch: p.pitch }] : []),
    { name: 'on the ground: each part off and on', dur: 1, at: p.at, yaw: p.yaw, face: p.yaw, pitch: p.pitch, costs: { parts: p.parts || COST_PARTS, leg: 'on the ground', sweep: true } },
    { name: 'up to 300 m, then each part off and on', dur: 1, at: p.at, yaw: p.yaw, face: p.yaw, pitch: 0.1, fly: { to: p.to, hold: { height: 300 } }, costs: { parts: p.parts || COST_PARTS, leg: 'hovering 300 m up', wait: true } },
    { name: 'every power over the whole map, the storm last', dur: 34, at: p.at, yaw: p.yaw, face: p.yaw, pitch: p.pitch,
      casts: HEAVY_CASTS.map(([t, power, hold, area, dy, dir]) => ({ t, power, hold, area, yaw: p.yaw + dy, pitch: 0.08, ...(dir ? { dir } : {}) })) },
    { name: 'under the storm: each part off and on', dur: 1, face: p.yaw, pitch: p.pitch, costs: { parts: HEAVY_PARTS, leg: 'under a storm over the whole map, every power cast', sweep: false } },
    // Finish the normal route first. Casting another power ends the storm.
    ...(light ? [
      { name: 'charge Light nearby', at: p.at, yaw:p.yaw, face:p.yaw, pitch:.32, dur:4,
        casts:[{ t:.7, power:11, hold:2.5, area:.57, pitch:.32 }] },
      { name: 'Light on and off', face:p.yaw, pitch:.32, dur:1,
        costs:{ parts:['lamp'], leg:'charged Light nearby', sweep:false } },
    ] : []),
  ];
}

// One minute of actual play. Leave the governor and the sky running
// throughout, including the climb through the storm. No part switches.
export function flowScript(place, light, throws=false) {
  const p = COST_SPOTS[place] || COST_SPOTS.prairie;
  const spot = { face:p.yaw, pitch:.16 };
  const hold = (power, seconds, dir, t=.6) => ({ t, power, hold:seconds, dir, area:.23, pitch:.16 });
  return [
    { ...spot, name:light?'Charge Light':'At rest', at:p.at, yaw:p.yaw, dur:7,
      casts:light?[{ t:1, power:11, hold:3, area:.57, pitch:.32 }]:[] },
    { ...spot, name:'Whirl and release', dur:7, casts:[hold(WIND,4.5)] },
    { ...spot, name:'Gather and release', dur:7, casts:[hold(GRAV,4.5)] },
    ...(throws ? [
      // Slide only after packing. First send it straight back past
      // the player, then across the field while the debris is settling.
      { ...spot, name:'Throw past camera', dur:6, casts:[{...hold(GRAV,3.35,[.03,-1],.23),slide:3,area:.39,pitch:.21}] },
      { ...spot, name:'Throw across field', dur:6, casts:[{...hold(GRAV,3.35,[1,.12],.23),slide:3,area:.39,pitch:.21}] },
    ] : [
      { ...spot, name:'Lift and crush', dur:7, casts:[hold(GRAV,2.5,[0,1]), hold(GRAV,2,[0,-1],4)] },
      { ...spot, name:'Crosswind', dur:5, casts:[hold(WIND,3.5,[1,0])] },
    ]),
    { ...spot, name:'Storm', dur:8, casts:[{ t:.5, power:BOLT, hold:5.3, pitch:.08, area:1 }] },
    { name:'Climb through the storm', dur:19, fly:{ to:p.to, hold:{ height:300, pitch:.6 } } },
  ];
}

// A half-minute version for trying the benchmark itself.
export function quickScript(seconds = 12) {
  return [
    { name: 'ladder, cool', dur: 1, ladder: [0, 2, 4], rung: 1.2 },
    { name: 'parts switched off one by one', dur: 1, cost: true },
    { name: 'a bit of everything', dur: seconds, go: [[0, 0, 'run']], relative: true,
      casts: [{ t: 1, power: WIND, hold: 2, pitch: 0.06 }, { t: 4, power: WATER, hold: 2, pitch: 0.08 }, { t: 7, power: FIRE, pitch: 0.08 }, { t: 9, power: GRAV, hold: 2, pitch: 0.07, dir: [0, 1] }] },
  ];
}

// &benchsword: the Sword's own segment, at the end of the chosen script: ten realm-I cuts and two realm-II cuts (a
// Heaven Splitter and a Leveller), then a Costs block that switches the Sword's drawing (engine.parts.sword) off and on.
// The Quick check itself does not change. A stroke is drawn by turning the view while held (sweep).
export function swordSegment(at = [1536, 1536], yaw = 0.6) {
  const S = 10, I = (t, ability, extra = {}) => ({ t, power: S, realm: 1, ability, pitch: 0.12, ...extra });
  return [
    { name: 'the Sword', dur: 26, at, yaw, face: yaw, pitch: 0.12,
      casts: [I(1, 0), I(2, 0, { hold: 0.8, sweep: 0.5 }), I(3.5, 1), I(4.5, 1, { hold: 0.8, sweep: 0.8, area: 0.4 }), I(6, 2), I(7, 2, { hold: 2, sweep: 0.6 }),
              I(10, 3), I(11.5, 4), I(12.5, 4, { hold: 1.5 }), I(15, 0, { hold: 0.6, sweep: 0.4, area: 0.8 }),
              { t: 17, power: S, realm: 2, ability: 0, area: 0.5, pitch: 0.1 }, { t: 20, power: S, realm: 2, ability: 1, hold: 0.8, sweep: 0.6, area: 0.3, pitch: 0.2 }] },
    { name: 'the Sword: its drawing off and on', dur: 1, at, yaw, face: yaw, pitch: 0.12, costs: { parts: ['sword'], leg: 'the Sword', sweep: false } },
  ];
}

