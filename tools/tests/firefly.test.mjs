import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.location={search:'?dawn=1&v=1220'};
const {weatherShader}=await import('../../src/gpu/wgsl/weather.js');
const {gradePalette}=await import('../../src/gpu/palette.js');
const {LANTERN}=await import('../../src/gpu/wgsl/lantern.js');

test('orb uses the amber emitter with or without the solar atlas',()=>{
  for(const atlas of [true,false]){
    const shade=weatherShader(null,512,atlas);
    assert.match(shade,/let heart=/);
    assert.doesNotMatch(shade,/let arches=/);
  }
  assert.match(LANTERN,/lampTint\(\)\*trail/);
});
test('tone lookup keeps the endpoints and ordered greys with quieter midtones',()=>{
  for(const map of ['prairie','snow','jungle','desert']){
    const data=new Uint8Array(4*32**3);
    const index=j=>4*j*(1+32+32*32);
    for(let j=0;j<32;j++)data.fill(Math.round(255*j/31),index(j),index(j)+4);
    assert.ok(gradePalette(data,32,map));
    for(let c=0;c<3;c++){
      assert.equal(data[c],0);
      assert.equal(data[index(31)+c],255);
      assert.ok(data[index(16)+c]<131);
      for(let j=1;j<32;j++)assert.ok(data[index(j)+c]>data[index(j-1)+c]);
    }
  }
});
test('the previous preview remains selectable',async()=>{
  globalThis.location={search:'?dawn=1&v=1219'};
  const m=await import('../../src/core/mobile.js?previous1219');
  assert.deepEqual([m.steadyTrees,m.softGrade,m.firefly,m.fineDust],[false,false,false,false]);
});
