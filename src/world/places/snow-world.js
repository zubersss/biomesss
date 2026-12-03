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
// (W_GLACIER: a glacier's surface; W_ICE: how far it stands over the ground at the node, 0 or more)
// (W_RIDGE: how far above the ground the side of the next valley over would stand here, capped at 200 m: near 0 on a
// ridge between two valleys, for the crests the wind scours bare)
export const W_H = 0, W_FLOOR = 1, W_U = 2, W_REL = 3, W_LAKE = 4, W_GLACIER = 5, W_EDGE = 6, W_ICE = 7, W_RIDGE = 8;
export const W_CHANNELS = 9;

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
  // couloirs down a valley's side: gullies across the valley's length, each valley with its own, that run straight
  // down the fall line (they depend on how far along the valley only: round a valley's head and on the spur outside
  // a bend they fan out), deeper and shallower as they go down (m deep)
  const couloir = (s, u, chain) => {
    const c = 1 - Math.abs(N2.gn(s / 210 + (chain % 997) * 0.731, 0.37));
    return 46 * c * c * c * smooth(25, 170, u) * (0.55 + 0.45 * N3.gn(s / 500, u / 350));
  };
  // node(x, z, out, o): the world's ground and what goes with it at a node
  const node = (x, z, out, o) => {
    const R = relief(x, z), amp = R[0], rg = R[1], edge = R[2], mass = R[3], wx = R.wx, wz = R.wz;
    lowest(net, x, z, amp, tmp, couloir);
    const e = tmp[0], f = tmp[1], u = tmp[2], nd = tmp[4], cou = tmp[8];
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
    // (the lake the valley drains to: wherever the ground is below its level, its water stands; the floors rise
    // from each lake, so that is only round it, and in hollows that hold their own pool at its level)
    out[o + W_LAKE] = net.basin[nd];
    // a glacier in a high valley: its surface (see lowest), where the floor is high enough; where it stands over the
    // ground there is ice (so the ice fills the floor's hummocks and steps, and its surface is smooth)
    const fl = f + lift, gate = smooth(430, 640, fl);
    const top = (tmp[6] + lift) * gate + (fl - 30) * (1 - gate);
    out[o + W_GLACIER] = top; out[o + W_ICE] = Math.max(0, top - h);
    out[o + W_EDGE] = edge;
    out[o + W_RIDGE] = Math.min(200, tmp[9]);
  };
  return { net, node };
}
