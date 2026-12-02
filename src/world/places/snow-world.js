// The snow world's ground at large: the valleys of snow-net.js made into mountains. Worked out at the nodes of a
// lattice anchored to the world (12 m for a window of the game, 42 m for the whole world at a coarse grain) and
// blended smoothly between them; the detail finer than that is added per cell (snow.js).
//   - the valley sides' lowest (snow-net), the sides raised by the relief of the range there, gives floors, troughs
//     and ridges where the sides of two valleys meet
//   - crags on the mountainsides, couloirs down the valley sides (worked out from how far along the valley a spot
//     is, so that they run straight down the slope into it)
//   - the world's edge: a wall of the highest peaks in its last kilometre or two
//   - glaciers lying in the high valleys; the lake each low spot belongs to
import { noiseOf, smooth } from './snow-noise.js';
import { network, lowest } from './snow-net.js';

// what each lattice node holds
export const W_H = 0, W_FLOOR = 1, W_U = 2, W_REL = 3, W_LAKE = 4, W_GLACIER = 5, W_EDGE = 6;
export const W_CHANNELS = 7;

const cache = new Map();
export function worldOf(seed) {
  let w = cache.get(seed);
  if (!w) { w = make(seed); cache.set(seed, w); if (cache.size > 4) cache.delete(cache.keys().next().value); }
  return w;
}

function make(seed) {
  const net = network(seed), relief = net.relief;
  const N2 = noiseOf(seed + 503), N3 = noiseOf(seed + 507);
  const tmp = new Float64Array(10);
  // couloirs down a valley's side: a pattern across the valley's length, bent as it climbs (m deep)
  let phase = 0;
  const couloir = (s, u) => {
    const c = 1 - Math.abs(N2.gn(s / 210 + phase, u / 520));
    return 46 * c * c * c * smooth(25, 170, u);
  };
  // node(x, z, out, o): the world's ground and what goes with it at a node
  const node = (x, z, out, o) => {
    const R = relief(x, z), amp = R[0], rg = R[1], edge = R[2], mass = R[3], wx = R.wx, wz = R.wz;
    phase = 7 * N3.gn(x / 1500 + 9.1, z / 1500);       // (the two sides of a valley get different couloirs)
    lowest(net, x, z, amp, tmp, couloir);
    const e = tmp[0], f = tmp[1], u = tmp[2], nd = tmp[4], d = tmp[5], w = tmp[7], cou = tmp[8];
    const rel = e - f;
    let h = e;
    // crags on the mountainsides (more the higher above the floor)
    const up = smooth(10, 260, rel);
    h += 120 * mass * N3.ridged(wx / 820, wz / 820, 3) * up;
    h -= cou * (0.6 + 0.4 * up);
    // the world's edge: the highest peaks stand in its last kilometres
    const lift = edge * edge * (520 + 430 * rg);
    h += lift;
    out[o + W_H] = h; out[o + W_FLOOR] = f + lift; out[o + W_U] = u; out[o + W_REL] = h - f - lift;
    const lk = net.lakeOf[nd]; out[o + W_LAKE] = lk >= 0 ? lk : -1;
    // a glacier in a high valley: thickest in the middle of its floor, none toward its sides
    let gl = 0;
    const fe = f + lift;
    if (fe > 430) {
      const A = net.A[nd], q = d / (w + 40), across = 1 - q * q;
      if (across > 0) gl = Math.min(45, 7 + 1.7 * Math.sqrt(A)) * smooth(430, 640, fe) * across * (0.75 + 0.25 * across);
    }
    out[o + W_GLACIER] = gl; out[o + W_EDGE] = edge;
  };
  return { net, node };
}
