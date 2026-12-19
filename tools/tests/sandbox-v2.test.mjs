import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { search: '?dawn=1&v=1233' };

const [
  mobile,
  { POWDER_COUNT, RESIDENT, BANKS, BANK_DRAW_CAP, BANK_DRAW_STRIDE },
  { WeatherBudget },
  { driftStep },
  { powderDraw },
  { FRAME, DYN_FRAME, GRAIN_FRAME, FRAME_FLOATS, SKY },
  { SHADOW_FLOATS },
  { terrainPainted },
  { TERRAIN },
  { POST },
  { Daylight },
  { GameMap },
  { ImpactTerrain },
  { connectImpacts },
  { Keep, MAX_STONES },
  { Powers },
  { WaterBalls },
  { Folk },
] = await Promise.all([
  import('../../src/core/mobile.js'),
  import('../../src/gpu/powder-clock.js'),
  import('../../src/core/weather.js'),
  import('../../src/gpu/wgsl/drift.js'),
  import('../../src/gpu/wgsl/powder.js'),
  import('../../src/gpu/wgsl/common.js'),
  import('../../src/gpu/lamp-shadow.js'),
  import('../../src/gpu/wgsl/painted.js'),
  import('../../src/gpu/wgsl/terrain.js'),
  import('../../src/gpu/wgsl/post.js'),
  import('../../src/game/daylight.js'),
  import('../../src/world/map.js'),
  import('../../src/world/impact.js'),
  import('../../src/game/destruction.js'),
  import('../../src/game/keep.js'),
  import('../../src/game/powers.js'),
  import('../../src/game/waterball.js'),
  import('../../src/game/folk.js'),
]);

function makeMap(n = 64, biome = 'prairie') {
  const cells = n * n;
  const map = new GameMap({
    meta: { n, size: n * 3, id: biome, wind: [4, 2], airTemp: 18, snowLine: 400, seaLevel: -10 },
    ground: new Float32Array(cells).fill(5),
    sources: [],
    soil: new Float32Array(cells * 4),
    layers: new Float32Array(cells * 4),
    ice: new Float32Array(cells),
    bloomKind: new Uint8Array(cells),
    tall: new Uint8Array(cells),
    damp: new Uint8Array(cells),
  });
  map.world = {
    x0: 0, z0: 0, size: 1024,
    coarse: { n: 64, data: new Uint32Array(64 * 64 * 4) },
  };
  return map;
}

function makeFakeSim(map) {
  const n = map.n;
  return {
    tGround: map.ground.slice(),
    tKind: new Uint8Array(n * n * 4),
    dirty: [],
    wakes: 0,
    groundChanged(...r) { this.dirty.push(r); },
    wake() { this.wakes++; },
    device: {
      queue: {
        writeTexture({ texture, origin: [i, j] }, src, { offset = 0, bytesPerRow }, [w, h]) {
          if (texture === map.worldTexMock) { this.worldWrites = (this.worldWrites || 0) + 1; return; }
        },
      },
    },
  };
}

test('Phase 0 & 1: sandboxV2 + 1M particle pool, zero floating camera motes, indirect bank layout', () => {
  assert.equal(mobile.dawn, true);
  assert.equal(mobile.wildPhysics, true);
  assert.equal(mobile.sandboxV2, true);
  assert.equal(mobile.million, true);
  assert.equal(POWDER_COUNT, 1000000);
  assert.equal(RESIDENT, 0);
  assert.equal(BANKS, 4);
  assert.ok(BANK_DRAW_CAP >= 28672);
  assert.equal(BANK_DRAW_STRIDE, 4 + BANK_DRAW_CAP);

  const wb = new WeatherBudget();
  const u = new Float32Array(120);
  const scene = {
    dt: 1 / 30,
    cam: { x: 100, y: 10, z: 100, dx: 0, dy: 0, dz: -1 },
    player: { x: 100, y: 5, z: 100, vx: 0, vy: 0, vz: 0 },
    world: { wind: [2, 1], brushes: new Float32Array(96), time: 1 },
  };
  assert.equal(wb.prepare(u, scene, 0, false), 0, 'No blind floating camera-box motes in sandboxV2');

  const driftCode = driftStep('struct Particle { pos: vec3f, life: f32, vel: vec3f, kind: f32 }', false, true);
  assert.ok(driftCode.includes('U.extra[1].x'), 'Black Hole uses 3D event horizon radius instead of pull reach');
  assert.ok(driftCode.includes('powderDrawIds'), '1M grains emit indirect draw IDs per bank');
  assert.ok(driftCode.includes('shouldEmit'), 'Frozen grains obey frustum + cap draw emission');
  assert.ok(driftCode.includes('let envSlot=local<105000u;'), 'Continuous environment-sourced grain spawner present (42% of 1M)');

  const powderCode = powderDraw('struct Particle { pos: vec3f, life: f32, vel: vec3f, kind: f32 }', true, true);
  assert.ok(powderCode.includes('powderDrawIds'), 'Powder draw fetches compacted indirect IDs');
  assert.ok(powderCode.includes('cloudShadowQuick'), '1M grains receive cloud shadow lighting');
  assert.ok(powderCode.includes('F.bolts2'), '1M grains lit by all 8 lightning bolts');
});

test('Phase 2: Underwater dam-breach craters, ice shatter shards, coarse world scar, negative-coord keys', () => {
  const map = makeMap(64, 'snow');
  map.ice.fill(0.45);
  const sim = makeFakeSim(map);
  const keep = new Keep();
  const pw = new Powers(map);
  pw.waterAt = () => 1.2;
  const splashes = { list: [], add(...a) { this.list.push(a); } };
  const land = connectImpacts(map, sim, null, null, pw, { keep }, null, splashes);

  // Underwater blast breaches the riverbed in sandboxV2 AND shatters ice into buoyant shards!
  const before = map.solidAt(96, 96);
  const ok = pw.groundImpact(96, before + 1.0, 96, 10, 1, 'fireball');
  assert.equal(ok, true, 'Underwater fireball cushions and carves riverbed in sandboxV2');
  assert.ok(map.solidAt(96, 96) < before - 0.5, 'Riverbed was excavated beneath standing water');
  assert.ok(splashes.list.length >= 1, 'Water splash still emitted');
  assert.ok(keep.n > 0, 'Ice shards + rock debris spawned into Keep/Quarry pool');
  assert.ok(keep.blocks.slice(0, keep.n).some(b => b.ice > 0.5), 'Buoyant translucent ice shards created');

  // Coarse world scar updated
  const cwF = new Float32Array(map.world.coarse.data.buffer);
  const ci = Math.floor(96 / (1024 / 64));
  const scarH = Math.min(cwF[(ci * 64 + ci) * 4], cwF[((ci - 1) * 64 + (ci - 1)) * 4]);
  assert.ok(scarH < before - 0.5 && scarH > 0, 'Coarse world texture updated with crater depth for distant visibility');

  // Negative coordinate block/strata keys do not collide
  land.i0 = -100; land.j0 = -100;
  const bA = land.block(0, 0);
  const bB = land.block(16, 0);
  assert.notEqual(bA, bB, 'Negative-coordinate terrain journal blocks stay distinct');
});

test('Phase 2: Keep Time Stop force-stacking, Rewind, and Quarry smart recycling under full Keep', () => {
  const map = makeMap(64);
  const keep = new Keep();
  keep.raise(map, 96, 96, 0);
  const boundBefore = keep.bound;
  assert.ok(boundBefore > 100);

  // Even when a Keep is standing and pool fills up, Quarry.slot() recycles loose moving chips from prior frames
  for (let s = 0; s < 12; s++) keep.fractureGround(map, 60 + s * 2, 5, 60, 8, 0.9);
  keep.step(0.25, map, { life: 0 }, { x: 96, y: 5, z: 96 }, null, null);
  const recycled = keep.quarry.slot(keep);
  assert.ok(recycled, 'Quarry.slot never starves across frames even with standing Keep');

  // Time Stop freezes a falling block while stacking incoming impulse, then releases it on resume
  const b = keep.blocks.find(x => x.state === 1 && x.rock);
  assert.ok(b);
  b.x = 60; b.y = 14; b.z = 60; b.vx = 0; b.vy = 0; b.vz = 0; b.delay = 0;
  const pw = new Powers(map);
  // Brush 0: Time Stop (kind=16, mode=3, strength=1) covering (60,60); Brush 1: Wind gust pushing east
  pw._set(0, 60, 60, 30, 16, 0, 0, 1.0, 3, 60, 60, 5, 1);
  pw._set(1, 60, 60, 30, 1, 1, 0, 45, 0, 60, 60, 5, 1);
  const xFrozen = b.x;
  keep.step(1 / 30, map, { life: 0 }, { x: 60, y: 5, z: 60 }, pw, null);
  assert.equal(b.x, xFrozen, 'Block stays frozen in Time Stop');
  assert.ok(b.qvx > 0.1, 'Incoming wind impulse stacked in qvx while frozen');

  // Release Time Stop -> stacked impulse unleashes!
  pw._clear(0);
  keep.step(1 / 30, map, { life: 0 }, { x: 60, y: 5, z: 60 }, pw, null);
  assert.equal(b.qvx, 0, 'Queued impulse drained on Time resume');
  assert.ok(b.vx > 0.1 && b.x > xFrozen, 'Block rockets forward from stacked impulse');
});

test('Phase 2 & 3: Village house crater grounding, flood damage, thermal shock & breakable fences', () => {
  const map = makeMap(64);
  const folk = new Folk(map);
  const pw = new Powers(map);
  const keep = new Keep();
  folk.keep = keep;
  const v = { id: 'v0', x: 96, z: 96, lx: 96, lz: 96, on: true, fear: 0, angry: 0, houses: [], people: [], seed: 42 };
  const h = {
    v, i: 0, style: 0, x: 96, z: 96, y: 5, y0: 5, tVer: 0, yaw: 0, w: 6, d: 5, hh: 3,
    seed: 0.2, found: 0.6, rad: 3, smoke: null, damage: 0, burnt: 0, char: 0, fire: 0.8,
    lit: true, blamed: false, outT: 0, ice: 0.8, snowRoof: 0, slot: 0, since: -1, long: false, reach: 4,
  };
  v.houses.push(h); folk.houses.push(h);

  // Simulate deep rushing flood + hot thermal shock via sim.folkData
  const fakeSim = { folkGot: 5, folkData: new Float32Array(24) };
  fakeSim.folkData[1] = 1.6; // depth = 1.6 m
  fakeSim.folkData[4] = 180; // temp = 180 C (thermal shock on iced house!)
  fakeSim.folkData[14] = 5.0; // fast flood flow = 5 m/s
  folk._house(h, 0.5, { sim: fakeSim, powers: pw });
  assert.ok(h.damage > 0.15, 'Flood surge + thermal shock damage house');
  assert.ok(h.fire < 0.8, 'Deep floodwater quenches house fire');

  // Crater beneath house drops ground -> house settles & takes foundation collapse damage!
  const dmgBefore = h.damage;
  for (let q = 0; q < map.ground.length; q++) map.ground[q] = 2.0;
  map.terrainVersion = 1;
  folk._house(h, 1 / 30, { sim: { folkGot: -1, folkData: fakeSim.folkData }, powers: pw });
  assert.ok(h.y <= 2.1, 'House settles onto crater floor instead of floating');
  assert.ok(h.damage > dmgBefore + 0.5, 'Undermined foundation collapses house');
});

test('Phase 3: Elemental synergies (steam detonation, portal waterball, molten meteor payload)', () => {
  const map = makeMap(64);
  const pw = new Powers(map);
  pw.steamDetonation(96, 96, 10, 0.9, 0.6);
  assert.ok(pw._fogs.length >= 3, 'Steam detonation spawns rising steam clouds');
  assert.ok(pw.pulses.some(p => p.t > 0 && p.args[3] === 15), 'Steam detonation spawns pressure shockwave ring');

  // Portal teleportation for WaterBalls (stepped at 30 Hz with airborne ball height > 0.5*r + ground)
  const wb = new WaterBalls();
  const ball = wb.form(50, 15, 50, 0.2);
  wb.send(1, 0, 0.1);
  pw.portals.set([55, 50, 14, 1, 120, 120, 20, 1, Math.PI * 1.5, Math.PI * 0.5, 5, 5]);
  for (let f = 0; f < 8; f++) wb.update(1 / 30, null, () => 5, 192, pw);
  assert.ok(ball.warps >= 1 || Math.hypot(ball.x - 120, ball.z - 120) < 35, 'Flying water ball teleports through linked Space Portal');
});

test('Phase 4: Unified 8-slot dynLights UBO layout, midnight GI fix, pre-bloom CAS, reclaimed tC', () => {
  assert.equal(DYN_FRAME % 4, 0, 'DYN_FRAME is 16-byte aligned');
  assert.equal(FRAME_FLOATS, DYN_FRAME + 64 + SHADOW_FLOATS, 'caster remains pinned at exact end of Frame UBO');
  assert.ok(FRAME.includes('dynPos : array<vec4f,8>'), 'Frame struct includes 8 dynamic light positions');
  assert.ok(FRAME.includes('fn dynLightsAt('), 'dynLightsAt helper defined');
  assert.ok(SKY.includes('dynLightsFill('), 'fogBanks scatters colored dynamic world lights');

  const pCode = terrainPainted(true, false, false, false);
  assert.ok(!pCode.includes('var tC : texture_3d<f32>'), 'Dead @binding(7) tC reclaimed from painted.js');
  assert.ok(!TERRAIN.includes('var tC : texture_3d<f32>'), 'Dead @binding(7) tC reclaimed from terrain.js');
  assert.ok(pCode.includes('let dayGI = 1.0 - smoothstep(0.35, 0.88, F.sunDir.w);'), 'Midnight baked GI leak fixed');
  assert.ok(pCode.includes('F.bolts2[max(i - 4, 0)]'), 'Safe clamped indexing for all 8 lightning bolts');
  assert.ok(pCode.includes('dynLightsMirror('), 'Water reflects colored dynamic world lights');

  // Pre-bloom CAS order in POST
  const casIdx = POST.indexOf('c0 *= clamp(r, 0.55, 1.45);');
  const glareIdx = POST.indexOf('if (v.sunVis > 0.001)');
  assert.ok(casIdx > 0 && glareIdx > casIdx, 'CAS sharpen runs BEFORE sun glare, shafts and bloom');

  // Biome-aware Daylight
  const skyD = { sunDir: [0, 0.8, -0.6], sunColor: [1, 0.97, 0.9, 2], skyTop: [0.1, 0.3, 0.4], skyMid: [0.5, 0.6, 0.7], skyHorizon: [1, 1, 1], fog: [0.3, 0.5, 0.7, 0.00028] };
  const skyS = structuredClone(skyD);
  new Daylight(skyD, () => {}, true, true, false, 'desert');
  new Daylight(skyS, () => {}, true, true, false, 'snow');
  assert.ok(skyD.skyHorizon[0] > skyS.skyHorizon[0] && skyS.skyHorizon[2] > skyD.skyHorizon[2], 'Desert dusk is warmer amber while Snow dusk is cooler rose-blue');
});
