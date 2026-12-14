// CRATERS (physics round "ground"). What strikes the ground hard enough throws it out: a bowl, and round it a lip that
// holds exactly what came out of the bowl. Until then a giant bolt, a fireball's burst and the Slam left the land as
// it was (the Slam pressed a hollow that went nowhere: its rim held about a twentieth of it).
//
// THE SHAPE (a simple crater, Melosh, "Impact Cratering", 1989, ch. 6): from the rim crest down to the floor it is
// a fifth of its width (depth / diameter 0.2), and the rim stands about a twentieth of the width above the land as it
// was. The bowl is a paraboloid from the floor, `floor` R below the land, up to the crest, `rim` R above it, at the
// radius R; outside it the thrown-out ground thins as the cube of the distance (ejecta thickness ~ (r / R)^-3, McGetchin
// et al. 1973), down to nothing at `reach` R. With reach 3 the blanket holds 1.0769 pi R^2 x the crest height, and the
// bowl below the old land (pi R^2 / 2)(floor - rim): equal when floor = 3.1538 x rim, and with floor + rim = 0.4 R
// that is floor 0.3037 R, rim 0.0963 R. The steepest wall is the bowl's at its crest, 2 x 0.4 = 0.8 (rise over run),
// under the 1.2 a cell the ground's marks hold against their neighbours (GROUND), and the sand's 0.66 once running.
//
// THE SIZE from the energy that goes into throwing the ground out (the rest is heat, light and sound): the bowl's
// volume below the old land (inside the radius where the paraboloid crosses it, R sqrt(floor / (floor + rim))) is
// V = pi floor^2 / (2 (floor + rim)) R^3 = 0.3622 R^3 (the lip holds the same), and throwing it out to land a radius or
// two away takes about g R a kilogram (a throw at 45 degrees carries v^2 / g, so v^2 / 2 = g R for a range of 2R).
// So E = rho g R V = 0.3622 rho g R^4, and R = (E / (0.3622 rho g))^(1/4): the gravity regime's quarter power
// (Holsapple 1993 gives 0.22 for dry sand). rho = 1600 kg/m3, dry soil or sand.
//   giant bolt: a natural stroke dissipates about 1 GJ (Rakov & Uman 2003); the giant is three of them, and about a
//     hundredth of that is the blast where it vaporises the ground: 3e7 J at full power, R 8.52 m (floor 2.59 m, rim
//     0.82 m). A plain bolt's pit, with a hundredth of the energy, would be under a metre: smaller than a cell, none.
//   a fireball's burst: as much TNT as burns out to its burst radius by the cube-root rule, (R_burst / 3 m)^3 kg at
//     4.184 MJ/kg, and 0.15 % of a surface burst's energy throws out its crater (with it 100 kg digs 3.2 m, as the
//     field rule for a contact charge in dry soil, 0.6..0.8 W^(1/3) m, has it): R 1.0 m (none) to 3.25 m.
//   the Slam: its extra weight, (s - 0) g on top of the land's own, on the top metre of ground under its disk, driven
//     down that metre: E = s g rho pi r^2 (1 m)^2. At its full 5.5 g over 12 m, 3.9e7 J and R 9.1 m; over 50 m, R 18.6 m.
//     (Its old hollow is not pressed as well: that is the crush's alone now.)
// The simulation takes it in a single step of each stage (gpu/sim.js Sim._craterLanes, wgsl/sim.js craterAt): the
// ground state digs the earth and raises the lip where no sand or snow lies; the sand and snow stage, reading the same
// layers, takes the snow first and then the sand out of the bowl and lays the lip as the sand or snow that lies there.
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

// The lip's scale that makes the cells of a grid (n x n cells of `cell` m, cell centres at (i + 0.5) cell) hold exactly
// what the bowl lost, for a crater of radius R at (x, z): the shape above is balanced over the plane, but a grid of
// cells three metres wide sums a bowl of a few cells some per cent off it, and a crater by the window's rim loses part
// of its lip. 0 when the grid holds no lip at all.
export function lipScale(x, z, R, n, cell) {
  const a = CRATER.reach * R, i0 = Math.max(0, Math.floor((x - a) / cell)), i1 = Math.min(n - 1, Math.ceil((x + a) / cell));
  const j0 = Math.max(0, Math.floor((z - a) / cell)), j1 = Math.min(n - 1, Math.ceil((z + a) / cell));
  let bowl = 0, lip = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const d = Math.hypot((i + 0.5) * cell - x, (j + 0.5) * cell - z) / R;
    const v = craterShape(d, 1);
    if (d < 1) bowl += v; else lip += v;
  }
  return lip > 0 ? -bowl / lip : 0;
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
