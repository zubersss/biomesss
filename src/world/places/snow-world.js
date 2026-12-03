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

// Horns: lone peaks far higher than the ridges round them, each with four arêtes running down from its summit between
// steep faces (where the snow cannot stay: dark rock), the snow lying on the arêtes and in the hollows between. The
// first stands where the game first looks, 6 km up the valley and to the right of its peak, over the home map's ridges.
// (x, z, height over the range there, radius at its foot, the arêtes' turn)
const HORNS = [{ x: 15650, z: 7700, h: 950, r: 1700, a: 0.5 }, { x: 4300, z: 12300, h: 700, r: 1400, a: 1.1 }].map((H, i) => ({ ...H, i }));
function hornH(H, dx, dz, d) {
  const th = Math.atan2(dz, dx) - H.a, c = 0.5 + 0.5 * Math.cos(4 * th);
  // (along an arête the peak reaches further out, so its height falls more slowly there; the summit and the arêtes
  // rounded over some tens of metres, so that the coarse whole's lattice can follow them)
  const reach = H.r * (0.64 + 0.36 * c * c);
  const t = Math.max(0, 1 - (Math.sqrt(d * d + 90 * 90) - 90) / reach);
  return H.h * Math.pow(t, 1.4);
}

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
  // (for each horn, the lowest valley floor within its reach)
  const hb = HORNS.map(H => { let lo = Infinity; for (let q = 0; q < 96; q++) { const a = q * 0.4, rr = H.r * (0.3 + 0.7 * ((q * 7) % 12) / 11); lowest(net, H.x + Math.cos(a) * rr, H.z + Math.sin(a) * rr, relief(H.x, H.z)[0], tmp); lo = Math.min(lo, tmp[1]); } return lo; });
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
    // the horns: great pyramids of rock standing over the range (rising only well above the valley floors, so that
    // none is dammed: by the height of the valley sides there over the lowest valley floor round the horn, which
    // changes smoothly, unlike the height over the floor of whichever valley is nearest); their faces broken into
    // buttresses and gullies
    for (const H of HORNS) { const dx = x - H.x, dz = z - H.z, d2 = dx * dx + dz * dz; if (d2 < H.r * H.r) { const hc = hornH(H, dx, dz, Math.sqrt(d2)) * smooth(hb[H.i] + 20, hb[H.i] + 260, e); h += hc * (1 + 0.16 * (N3.ridged(x / 300 + 5.5, z / 300, 2) - 0.45)); } }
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
