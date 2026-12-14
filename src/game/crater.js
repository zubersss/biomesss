// CRATERS (physics round "ground"). What strikes the ground hard enough throws it out: a bowl, and round it a lip that
// holds exactly what came out of the bowl. Until then a giant bolt, a fireball's burst and the Slam left the land as
// it was (the Slam pressed a hollow that went nowhere: its rim held about a twentieth of it).
//
// THE SHAPE, a simple crater's, by the game's choice of proportions: from the rim crest down to the floor a fifth of
// its width (depth / diameter 0.2, as Melosh, "Impact Cratering", 1989, ch. 6 gives), the rim 0.048 of the width
// above the land as it was and the floor 0.152 below it (Pike 1977 measures 0.036 and 0.160 on the Moon: a little
// higher a rim here, so that it reads from the air). The bowl is a paraboloid from the floor, `floor` R below the land, up to the crest, `rim` R above it, at the
// radius R; outside it the thrown-out ground thins as the cube of the distance (ejecta thickness ~ (r / R)^-3, McGetchin
// et al. 1973), down to nothing at `reach` R. With reach 3 the blanket holds 1.0769 pi R^2 x the crest height, and the
// bowl below the old land (pi R^2 / 2)(floor - rim): equal when floor = 3.1538 x rim, and with floor + rim = 0.4 R
// that is floor 0.3037 R, rim 0.0963 R. ((pi R^2 / 2)(floor - rim) is the net change inside R, the part of the bowl
// above the old land between the paraboloid's crossing and the crest counted against it; the volume below the old
// land is the larger V below.) The steepest wall is the bowl's at its crest, 2 x 0.4 = 0.8 (rise over run),
// under the 1.2 a cell the ground's marks hold against their neighbours (GROUND), and the sand's 0.66 once running.
//
// THE SIZE from the energy that goes into throwing the ground out (the rest is heat, light and sound): the bowl's
// volume below the old land (inside the radius where the paraboloid crosses it, R sqrt(floor / (floor + rim))) is
// V = pi floor^2 / (2 (floor + rim)) R^3 = 0.3622 R^3 (the lip holds the same), and throwing it out to land a radius or
// two away takes about g R a kilogram (a throw at 45 degrees carries v^2 / g, so v^2 / 2 = g R for a range of 2R).
// So E = rho g R V = 0.3622 rho g R^4, and R = (E / (0.3622 rho g))^(1/4): the gravity regime's quarter power.
// (Holsapple 1993's dry sand, mu 0.41, gives E^0.28 at a fixed impact speed: a little steeper; the quarter is this
// simple energy balance's own.) rho = 1600 kg/m3, dry soil or sand.
//   giant bolt: 3e7 J at full power, R 8.52 m (floor 2.59 m, rim 0.82 m). A STATED GAME VALUE, not derived: a natural
//     stroke dissipates about 1 GJ (Rakov & Uman 2003), mostly as heat and light, and real strikes leave a pit of
//     fused sand, not a bowl; the giant is the game's. A plain bolt digs none (its pit would be under a cell).
//   a fireball's burst: as much TNT as burns out to its burst radius by the cube-root rule, (R_burst / 3 m)^3 kg at
//     4.184 MJ/kg, and 0.15 % of it throws out the crater: R 1.0 m (none) to 3.25 m. A GAME CHOICE: the field rule for
//     a contact charge in dry soil (Kinney & Graham) gives a crater DIAMETER of 0.6..0.8 W^(1/3) m, so 100 kg digs a
//     radius of 1.4..1.9 m; this radius, 3.2 m, is about twice that, so that a fireball's burst is seen to dig.
//   the Slam: its extra weight, (s - 0) g on top of the land's own, on the top metre of ground under its disk, driven
//     down that metre: E = s g rho pi r^2 (1 m)^2. At its full 5.5 g over 12 m, 3.9e7 J and R 9.1 m; over 50 m, R 18.6 m.
//     (Its old hollow is not pressed as well: that is the crush's alone now.)
// The simulation takes it in a single step of each stage (gpu/sim.js Sim._craterLanes, wgsl/sim.js craterAt): the
// ground state digs the earth and raises the lip where no sand or snow lies; the sand and snow stage, reading the same
// layers, takes the snow first and then the sand out of the bowl and lays the lip as the sand or snow that lies there.
// The Slam's own pulse carries this in its brush's last lane (gravity of mode 1 is also a heavy field, Crushing, and
// what a landed Throw leaves: those press their old hollow; only the Slam's is a crater). A heavy brush of mode 1 does
// not read that lane otherwise; the people's alarm reads it only as at least -0.05, as it was.
export const SLAM_MARK = 0.5;
export const CRATER = { rho: 1600, g: 9.81, floor: 0.3037, rim: 0.0963, reach: 3, fill: 0.3622, giant: 3e7, tnt: 4.184e6, burst: 0.0015, slamDepth: 1, least: 1, most: 4 };

// Radius (m) of the crater that E joules of throw dig.
export function craterRadius(E) {
  if (!(E > 0)) return 0;
  return Math.pow(E / (CRATER.fill * CRATER.rho * CRATER.g), 0.25);
}
// Its energy for a fireball bursting with a burst radius of Rb m.
export function burstEnergy(Rb) { return Rb > 0 ? CRATER.tnt * (Rb / 3) ** 3 * CRATER.burst : 0; }
// For the Slam: s g beyond the land's own over a disk of r m.
export function slamEnergy(r, s) { return s > 0 && r > 0 ? s * CRATER.g * CRATER.rho * Math.PI * r * r * CRATER.slamDepth ** 2 : 0; }

// The change of the surface x = (distance / R) from the middle, in units of R (below nought in the bowl), before the
// lip's scale (lip = 1). The shader's craterAt is the same.
export function craterShape(x, lip = 1) {
  const f = CRATER.floor, h = CRATER.rim, a = CRATER.reach;
  if (x < 1) return -f + (f + h) * x * x;
  if (x >= a) return 0;
  const a3 = 1 / (a * a * a);
  return lip * h * (1 / (x * x * x) - a3) / (1 - a3);
}

// How far down a bowl takes the earth at a cell already `prior` m down (below nought: raised by an earlier lip), for a
// bowl `deep` m below the land as built there, after `cover` m of sand and snow have gone: as deep again, but never
// below the bowl's own floor under the land as built (as the old hollow's max: a crater dug into one already as deep
// digs nothing more there). The ground state's rule (wgsl/sim.js GROUND).
export function bowlDown(prior, deep, cover = 0) { return Math.min(prior + Math.max(deep - cover, 0), Math.max(prior, deep)); }

// The shape's raised part summed over the cells of a grid (n x n cells of `cell` m, centres at (i + 0.5) cell), m: the
// lip is laid as this shape scaled by what the bowl really took over this sum (the simulation adds up what it took:
// wgsl/sim.js craterAt), so that it holds exactly that whatever lay there, by the window's rim too.
export function lipShapeSum(x, z, R, n, cell) {
  const a = CRATER.reach * R, i0 = Math.max(0, Math.floor((x - a) / cell)), i1 = Math.min(n - 1, Math.ceil((x + a) / cell));
  const j0 = Math.max(0, Math.floor((z - a) / cell)), j1 = Math.min(n - 1, Math.ceil((z + a) / cell));
  let lip = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) lip += Math.max(craterShape(Math.hypot((i + 0.5) * cell - x, (j + 0.5) * cell - z) / R) * R, 0);
  return lip;
}
// The lip's scale for a bowl dug whole into bare flat land (the shape alone, without what lay there): near 1.
export function lipScale(x, z, R, n, cell) {
  const a = CRATER.reach * R, i0 = Math.max(0, Math.floor((x - a) / cell)), i1 = Math.min(n - 1, Math.ceil((x + a) / cell));
  const j0 = Math.max(0, Math.floor((z - a) / cell)), j1 = Math.min(n - 1, Math.ceil((z + a) / cell));
  let bowl = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) bowl -= Math.min(craterShape(Math.hypot((i + 0.5) * cell - x, (j + 0.5) * cell - z) / R) * R, 0);
  const lip = lipShapeSum(x, z, R, n, cell);
  return lip > 0 ? bowl / lip : 0;
}

// The CPU twin of the two passes (wgsl/sim.js GROUND and GRANULAR, cell for cell, without the 16-bit rounding): on an
// n x n grid of the marks `down` (m, how far the earth is below the land as built), sand and snow lying `cover` (m;
// the lip is laid as cover where at least CRATER_COVER of it lies), dig the bowl, add up what it took, lay the lip.
// Returns what the bowl took and what the lip holds (m x cells).
export const CRATER_COVER = 0.02;
export function digTwin(down, cover, n, cell, x, z, R) {
  const lipSum = lipShapeSum(x, z, R, n, cell);
  const shape = (i, j) => craterShape(Math.hypot((i + 0.5) * cell - x, (j + 0.5) * cell - z) / R) * R;
  let took = 0, laid = 0;
  const c0 = Float64Array.from(cover);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, v = shape(i, j); if (!(v < 0)) continue;
    const t = Math.min(cover[k], -v); cover[k] -= t; took += t;
    const d = bowlDown(down[k], -v, c0[k]); took += d - down[k]; down[k] = d;
  }
  const s = lipSum > 0 ? took / lipSum : 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, v = shape(i, j); if (!(v > 0)) continue;
    if (cover[k] >= CRATER_COVER) cover[k] += v * s; else down[k] -= v * s;
    laid += v * s;
  }
  return { took, laid };
}

// The craters waiting for the simulation (window metres). The powers add them; the simulation takes one at a time.
export class Craters {
  constructor() { this.list = []; }
  // E joules of throw at (x, z); none if it is not a number or digs nothing
  add(x, z, E) {
    const R = craterRadius(E);
    if (!(R > 0) || !Number.isFinite(x) || !Number.isFinite(z)) return null;
    const c = { x, z, R, E };
    this.list.push(c);
    if (this.list.length > CRATER.most) this.list.shift();
    return c;
  }
  next() { return this.list.shift() || null; }
  // the window the world is held through moved by (dx, dz)
  shift(dx, dz) { for (const c of this.list) { c.x -= dx; c.z -= dz; } }
  clear() { this.list.length = 0; }
}
