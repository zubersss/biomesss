// What a heavy scene costs the page each frame, without the game: the powers and the village life, calm, then under a
// whole-map storm with whole-map rain, wind, mist and slowed time, a wide fire, a wide freeze and a bloom cast on top,
// all let go to run their course (the owner, build 924: "things start to slow down when the storm and a bunch of
// abilities are used through out the whole map"). Timed in node on a made-up map (gentle hills, no water).
// Run: node tools/tests/heavy-page.mjs        (add --cpu-prof to see where the time goes)
let seed = 12345; Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { Folk } = await import('../../src/game/folk.js'), { Powers } = await import('../../src/game/powers.js');
const { FOLK_POINTS, FOLK_OUT } = await import('../../src/gpu/wgsl/sim.js');      // (numbers the simulation answers per creature: FOLK_OUT x 4)
const size = 3072, cell = 3, n = size / cell;
const height = (x, z) => 20 + 4 * Math.sin(x / 90) * Math.cos(z / 70);
const map = { meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n, world: null,
  solidAt: height, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; },
  _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null };
const F = new Folk(map);
const brushes = new Float32Array(96), P = new Powers(brushes); P.setMap(map);
const sim = { resetGen: 0, folkGot: -1, folkSeq: 0, folkData: new Float32Array(FOLK_POINTS * FOLK_OUT * 4), folkPoints: new Float32Array((FOLK_POINTS + 1) * 4), folkN: 0, addFuel() {} };
const v = F.villages[0], player = { x: v.x + 30, y: 0, z: v.z + 20, vx: 0, vy: 0, vz: 0, flying: false, yaw: 0 };
player.y = height(player.x, player.z);
const ctx = { dt: 1 / 30, player, cam: { x: player.x, y: player.y + 3, z: player.z + 6 }, powers: P, sim, world: { sky: { rainCall: 0 } }, leap: { how: '', x: 0, y: 0, z: 0 } };
const input = { sel: -1, area: 0.5, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const aim = { x: v.x, y: height(v.x, v.z), z: v.z, hit: true };
let tP = 0, tF = 0;
const frame = () => { const a = performance.now(); P.update(1 / 30, input, player, aim, 0, size); const b = performance.now(); F.update(ctx); tF += performance.now() - b; tP += b - a; };
const time = frames => { tP = 0; tF = 0; const t0 = performance.now(); for (let i = 0; i < frames; i++) frame(); return { all: (performance.now() - t0) / frames, powers: tP / frames, folk: tF / frames }; };
const hold = (sel, area, ms, dir) => {
  const c = input.cast; input.sel = sel; input.area = area; c.down = true; c.pressed = true; c.hasDir = !!dir; c.dx = dir ? dir[0] : 0; c.dy = dir ? dir[1] : 0;
  for (let t = 0; t <= ms; t += 33.3) { c.heldMs = t; frame(); c.pressed = false; }
  c.down = false; c.released = true; frame(); c.released = false; input.sel = -1;
};
for (let i = 0; i < 400; i++) frame();                 // (the village wakes, herds come, the code warms up)
const c0 = F.count();
const fmt = o => `all ${o.all.toFixed(3)} ms (powers ${o.powers.toFixed(3)}, folk ${o.folk.toFixed(3)})`;
console.log(`folk: ${c0.people} people, ${c0.animals} animals, ${c0.houses} houses`);
console.log('calm:          ' + fmt(time(1500)));
const STEPS = [['storm', 5, 1, 5300], ['rain', 2, 1, 4000], ['wind', 0, 1, 3000, [1, 0]], ['mist', 6, 1, 3000],
  ['time', 8, 1, 2000], ['fire', 1, 0.8, 3000], ['ice', 4, 0.8, 3000], ['bloom', 7, 0.8, 2000]];
for (const [name, sel, area, ms, dir] of STEPS) {
  aim.x = v.x + (Math.random() - 0.5) * 200; aim.z = v.z + (Math.random() - 0.5) * 200; aim.y = height(aim.x, aim.z);
  hold(sel, area, ms, dir);
  console.log(('+' + name + ':').padEnd(15) + fmt(time(600)) + `  hint ${P.hint || ''}`);
}
console.log('at the end:', JSON.stringify(F.count().states));
