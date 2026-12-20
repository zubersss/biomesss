import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.location = { search: '?dawn=1&v=1237' };
const [{ powderDraw }, { PARTICLE_STRUCT }, { particleLookShader, particleDrawShader }] = await Promise.all([
  import('../../src/gpu/wgsl/powder.js'),
  import('../../src/gpu/wgsl/sim.js'),
  import('../../src/gpu/wgsl/particles.js')
]);

test('point colour is independent of the simulation time stamp and landing chord', () => {
  const src = powderDraw(PARTICLE_STRUCT, false, true);
  const match = src.match(/let mask=select\((0x[\da-f]+)u,(0x[\da-f]+)u,hasRise\)/);
  assert.ok(match);
  const [,airMask,hitMask] = match.map(Number);
  assert.match(src,/\(stamp & ~mask\) \| \(\(mask\+1u\)>>1u\)/);
  const value = new Float32Array(1), bits = new Uint32Array(value.buffer);
  for(let material=1;material<=12;material++){
    for(const [mask,hit] of [[airMask,false],[hitMask,true]]){
      value[0]=material+.43;
      const raw=bits[0] & (hit ? 0xfffe0000 : 0xfffff800);
      let expected;
      for(let rise=0;rise<(hit?64:1);rise++){
        for(const ticks of [0,1,128,512,1023]){
          const stamp=raw | (rise<<11) | (hit?1024:0) | ticks;
          bits[0]=(stamp & ~mask) | ((mask+1)>>>1);
          expected ??= value[0];
          assert.equal(value[0], expected);
          assert.equal(Math.floor(value[0]), material);
        }
      }
    }
  }
  assert.doesNotMatch(powderDraw(PARTICLE_STRUCT,false,false),/let stamp=bitcast/);
});

test('free points, fire, lifted dust and packed material retain distinct, smoothly faded opacity', () => {
  for(const flow of [true,false]){
    const vs = powderDraw(PARTICLE_STRUCT,false,flow).split('@vertex fn vs').at(-1);
    assert.match(vs,/windowFade\*smoothstep\(\.55,3\.2,o\.clip\.w\)/);
    assert.match(vs,/let swept=p\.life>=36\./);
    assert.match(vs,/let cover=select\(select\(trail,\.76,mat==10\),cluster,swept\)/);
    assert.match(vs,/if\(!swept && mat!=10\)\{\s+alpha\*=particleSightline/);
    assert.match(vs,/o\.rgba=vec4f\(rgb\*alpha,alpha\)/);
    assert.doesNotMatch(vs,/discard|textureSample\(/);
  }
});

test('tufts use their mip footprint and Growth retains its existing lifetime fades', () => {
  for(const fx of [true,false]){
    const look=particleLookShader(fx,fx), draw=particleDrawShader(fx,fx);
    assert.match(look,/bloomLife\(own\)-pt\.life/);
    assert.match(look,/fade\*=particleSightline\(pt.pos\)/);
    assert.doesNotMatch(look,/step\(0\.2, length\(pt\.vel\)\)/);
    assert.match(draw,/log2\(max\(fw.x,fw.y\)\*64\.\)\+\.18/);
    assert.equal(draw.match(/textureSampleLevel\(tTufts/g).length,1);
    assert.match(draw,/v.color.a\*wisp/);
    assert.match(draw,/let fineCoverage=/);
  }
});

test('the previous build and clear=0 retain the prior look', async () => {
  for(const [index,query,expected] of [[0,'v=1236',false],[1,'v=1237&clear=0',false],[2,'v=1237',true]]){
    globalThis.location={search:'?dawn=1&'+query};
    assert.equal((await import('../../src/core/mobile.js?clarity'+index)).clearLight,expected);
  }
});
