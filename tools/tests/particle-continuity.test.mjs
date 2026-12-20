import assert from 'node:assert/strict';
import test from 'node:test';
import { ParticleBudget } from '../../src/core/scatter.js';

globalThis.location = { search: '?dawn=1&v=1234' };
const [{ Sim }, shader, cards, { BASE_POOL, BANK_DRAW_CAP }] = await Promise.all([
  import('../../src/gpu/sim.js'), import('../../src/gpu/wgsl/sim.js'),
  import('../../src/gpu/wgsl/particles.js'), import('../../src/gpu/powder-clock.js')
]);

test('particle slots keep advancing while fading out, and cannot return stale after a tier change', () => {
  const budget = new ParticleBudget(BASE_POOL);
  const particles = new Uint8Array(BASE_POOL + 1).fill(1);
  const enc = { clearBuffer(buffer, offset, size) {
    assert.equal(buffer, particles);
    assert.equal(offset, budget.active * 32);
    assert.equal(offset + size, budget.previous * 32);
    assert.ok(offset >= budget.edge * 32);
    particles.fill(0, offset/32, (offset+size)/32);
  } };
  for (const tier of [1, 2, 0, 2, 1, 0]) {
    const count = BASE_POOL >> tier;
    let draw;
    for (let frame = 0; frame < 36; frame++) {
      const edge = budget.edge;
      draw = budget.update(count, count, 1/30);
      assert.ok(Math.abs(Math.log(budget.edge / edge)) <= .071);
      assert.ok(draw <= budget.active && budget.active <= BASE_POOL);
      assert.equal(draw % 64, 0);
      budget.retire(enc, particles);
    }
    assert.equal(draw, count);
    assert.equal(budget.active, count);
    assert.equal(particles[BASE_POOL], 1, 'first independent grain must survive');
    assert.equal(particles[BASE_POOL - 1], 0, 'old particles must stay cleared');
  }
  assert.ok(budget.edge * .8 >= BASE_POOL, 'full quality shows the complete pool');
});

test('brief pressure can lower draw counts without retiring any live slots', () => {
  const budget = new ParticleBudget(BASE_POOL);
  const enc = { clearBuffer() { assert.fail('pressure alone must not clear the simulation'); } };
  for (const dt of [1/60, 1/30, .15]) {
    for (const goal of [44608, BASE_POOL]) {
      let draw;
      for (let i = 0; i < 40; i++) {
        draw = budget.update(BASE_POOL, goal, dt);
        budget.retire(enc, {});
      }
      assert.equal(draw, goal);
      assert.equal(budget.active, BASE_POOL);
    }
  }
});

test('Bloom taps reach the correct brush slot while the fine grain budget changes gradually', () => {
  const sim = new Sim({ device: { queue: { writeBuffer() {} } } });
  const u = new Float32Array(shader.SIM_FLOATS);
  Object.assign(sim, {
    ubo: { data: u }, n: 64, map: { meta: {}, sources: [], size: 192, cell: 3 },
    fields: { C: { name: 'C', n: 64 } }, finePrev: [0,0], fineOrigin: [0,0],
    streams: new Float32Array(32), probePoints: new Float32Array(8),
    flora: [], flora2: [], flora3: [], flora4: [], powderDrawScale: .38
  });
  const brushes = new Float32Array(96);
  const world = { dt: 1/30, cam: { viewProj: [] }, sea: {}, sky: {}, player: { x: 7, z: 8 },
    wind: [0,0], sunDir: [0,1,0], brushes, whirls: new Float32Array(16) };
  const probe = shader.SIM_HEAD + 8*12 + 16;
  const first = shader.SIM_MORE + 2;
  brushes.set([40,45,6,9,0,0,1,2,40,45], 12*7);
  sim.writeUniforms(world);
  assert.equal(sim.powderSource, true, 'a Bloom tap opens the power reserve');
  assert.equal(u[first], 8);
  assert.ok(u[probe+10] < BANK_DRAW_CAP && u[probe+10] >= .96*BANK_DRAW_CAP);
  brushes.set([44,46,5,9,0,0,.5,0,44,46]);
  sim.writeUniforms(world);
  assert.equal(u[first], 1, 'live hold precedes a tap that is still fading');
  brushes.fill(0);
  for (let i=0; i<20; i++) sim.writeUniforms(world);
  assert.equal(u[first], 0);
  assert.equal(sim.powderSource, false);
  assert.equal(u[probe+10], Math.round(.38*BANK_DRAW_CAP));
  for(let slot=0;slot<4;slot++){
    world.whirls.fill(0);
    world.whirls.set([30,30,10,22], slot*4);
    sim.writeUniforms(world);
    assert.equal(sim.powderSource, true, 'both player whirls and ambient dust devils can spawn');
  }
  world.whirls.fill(0);
  sim.carryReady = true;
  world.particleBall = { data: new Float32Array(12) };
  world.particleBall.data.set([30,3,32,4,20,1,1]);
  sim.writeUniforms(world);
  assert.equal(sim.powderSource, true, 'the ball can collect without a live brush');
  world.particleBall.data.fill(0);
  sim.writeUniforms(world);
  assert.equal(sim.powderSource, false);
});

test('single, split and fallback paths agree on Bloom lifetime and per-cell sprouting', () => {
  for (const code of [shader.PARTICLES, shader.splitParticles()[1], shader.basicParticles()]) {
    assert.match(code, /pt\.life = bloomLife\(own\)/);
    assert.match(code, /U\.brushes\[u32\(U\.more\.z\)-1u\]/);
  }
  for (const code of [shader.FLOWERS_NEAR, shader.GIANTS_NEAR, shader.GRASS_NEAR]) {
    assert.match(code, /all\(previous\.xz == q\)/);
  }
  for (const fx of [false,true]) {
    const look = cards.particleLookShader(fx,fx);
    assert.match(look, /bloomLife\(own\)-pt\.life/);
    assert.match(look, /lit>\.5 && anyLight\(\)/);
    assert.match(look, /smoothstep\(\.8\*poolEdge,poolEdge,f32\(ii\)\)/);
  }
});
