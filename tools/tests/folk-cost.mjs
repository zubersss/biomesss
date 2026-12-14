// What the village life costs the page each frame, without the game: a village awake round the player, herds near,
// and the powers at work on them (a made-up map: gentle hills, no water), timed in node.
// Run: node tools/tests/folk-cost.mjs            (prints ms per folk.update for a calm village and for one under the powers)
// (the village life's chance is Math.random, taken when its file is loaded: a fixed sequence put in its place first,
// so that two runs time the same thing)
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
const input = { sel: 0, area: 0.5, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
const aim = { x: v.x, y: height(v.x, v.z), z: v.z, hit: true };
const frame = () => { P.update(1 / 30, input, player, aim, 0, size); F.update(ctx); };
const time = (frames, each) => { const t0 = performance.now(); for (let i = 0; i < frames; i++) { if (each) each(i); frame(); } return (performance.now() - t0) / frames; };
for (let i = 0; i < 400; i++) frame();                 // (the village wakes, herds come, the code warms up)
const c0 = F.count();
const calm = time(3000);
// the powers at work: a storm of lightning held over the village, then mist, then a flame tapped, in turn
const c = input.cast;
const busy = time(3000, i => {
  const k = i % 300;
  c.pressed = k === 0 || k === 150; c.released = k === 120 || k === 290; c.down = (k >= 0 && k < 120) || (k >= 150 && k < 290);
  if (k === 0) input.sel = 5; if (k === 150) input.sel = 6;
  c.heldMs = c.down ? ((k < 150 ? k : k - 150) + 1) * 33.3 : c.heldMs;
  player.flying = i % 900 > 600; player.y = height(player.x, player.z) + (player.flying ? 12 : 0);
});
console.log(`folk: ${c0.people} people, ${c0.animals} animals, ${c0.houses} houses`);
console.log(`calm: ${calm.toFixed(4)} ms a frame; under the powers: ${busy.toFixed(4)} ms a frame`);
console.log('at the end:', JSON.stringify(F.count().states));
