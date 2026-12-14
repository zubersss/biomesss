// What comes down into water splashes there (game/splash.js; from build 1064): the two slots told to the simulation,
// how big a splash is for what struck and how fast, how it dies away, and that a villager thrown into a pond makes
// one (folk.js _fly). And that the simulation's uniforms hold the slots where the page writes them: the Sim struct's
// fields, read from the shader's own text, laid out as WGSL lays them out, against SIM_FAR, SIM_SPLASH, SIM_FLOATS.
// Run: node tools/tests/splash.test.mjs
let seed = 99; Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const { Splashes, SPLASH } = await import('../../src/game/splash.js');
const { splashOf } = await import('../../src/game/wake.js');
const { Folk } = await import('../../src/game/folk.js');
const W = await import('../../src/gpu/wgsl/sim.js');
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };

// the slots
const S = new Splashes();
S.add(10, 20, 12, 1);
// (sized by its Froude number from physics round F2, game/wake.js: a 3.7 m crown, held to the spray's 1.2, a 0.81 m rim)
check(Math.abs(S.a[2] - Math.min(SPLASH.most, splashOf(12, 1).z)) < 1e-6 && S.a[0] === 10 && S.a[1] === 20 && Math.abs(S.a[3] - splashOf(12, 1).R) < 1e-6, `a villager striking at 12 m/s: size ${S.a[2].toFixed(2)}, radius ${S.a[3].toFixed(2)} m`);
S.add(30, 40, 6, 0.3);
check(S.a[4] === 30 && S.a[6] > 0 && S.a[6] < S.a[2] && S.a[7] < S.a[3], `a rabbit at 6 m/s takes the other slot, smaller (${S.a[6].toFixed(2)}, rim ${S.a[7].toFixed(2)} m)`);
S.add(50, 60, 2, 1);
check(S.a[0] === 10 && S.a[4] === 30, 'a slow touch (2 m/s) makes none');
S.add(70, 80, 30, 3);
check(S.a[4] === 70 && S.a[6] <= SPLASH.most + 1e-6, `a big one takes the fainter slot, no bigger than ${SPLASH.most} (${S.a[6].toFixed(2)})`);
S.add(NaN, 0, 20, 1);
check(S.a[0] === 10 && S.a[4] === 70, 'nothing that is not a number is told');
let n = 0; while (S.a[2] > 0 && n < 100) { S.step(1 / 30); n++; }
check(n >= 8 && n <= 14, `it dies away in a third of a second (${n} frames)`);
S.shift(5, -5);
check(S.a[4] === 65 && S.a[5] === 85, 'it moves with the window');

// a villager thrown into a pond splashes
const size = 3072, cell = 3, n2 = size / cell, ground = 20;
const map = { meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n: n2, world: null,
  solidAt: () => ground, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; },
  _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null };
const F = new Folk(map); F._whirls = null; F._spl = new Splashes();
const c = F.spawn(0, 1000, 1000, {});
c.air = true; c.vx = 6; c.vz = 0; c.vy = -2; c.y = ground + 2 + 6; c.spin = 1;
const pond = { ground, surface: ground + 2, wx: 0, wz: 0, g: 1, px: 0, py: 0, pz: 0, sx: 0, sz: 0, depth: 2 };
for (let i = 0; i < 90 && c.air; i++) F._fly(c, 1 / 30, pond);
check(!c.air && c.wet === 1, 'thrown into a pond 2 m deep, it comes down in the water');
check(F._spl.a[2] > 0.5 && Math.abs(F._spl.a[0] - c.x) < 1, `and splashes where it went in (size ${F._spl.a[2].toFixed(2)})`);

// the uniforms: the struct as WGSL lays it out
const body = W.SIM_COMMON.match(/struct Sim \{([\s\S]*?)\n\}/)[1];
const fields = [...body.matchAll(/^\s*(\w+)\s*:\s*(array<[^>]+>|\w+)\s*,/gm)].map(m => [m[1], m[2].trim()]);
const floats = (t) => { if (t === 'vec4f') return 4; if (t === 'mat4x4f') return 16; const a = t.match(/^array<(\w+),\s*(\d+)>$/); if (a) return (a[1] === 'Brush' ? 12 : floats(a[1])) * +a[2]; throw new Error('type ' + t); };
let off = 0; const at = {};
for (const [name, t] of fields) { at[name] = off; off += floats(t); }
check(at.brushes === W.SIM_HEAD && at.flora4 === W.SIM_FAR && at.splash === W.SIM_SPLASH && off === W.SIM_FLOATS,
  `the uniforms: brushes at ${at.brushes} (${W.SIM_HEAD}), flora4 at ${at.flora4} (${W.SIM_FAR}), splash at ${at.splash} (${W.SIM_SPLASH}), ${off} floats (${W.SIM_FLOATS})`);
// (the foot's heading, physics round "fine": its lane is where the page writes it, whatever other lanes are stacked)
check(at.footDir === W.SIM_FOOT && at.cfd === W.SIM_CFD, `the foot's heading at ${at.footDir} (${W.SIM_FOOT}), the turn of the baked wind at ${at.cfd} (${W.SIM_CFD})`);
process.exit(fails ? 1 : 0);
