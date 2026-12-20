import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location={search:'?dawn=1&v=1237'};
const [flags,{FLOWER_AIR,FLOWER_DRAW},{fieldBlades,fieldSpray}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/flowers.js'),import('../../src/gpu/meadow-forms.js')
]);

test('Daylight is gated by the release and the existing shadow information',async()=>{
  assert(flags.clearLight && flags.breeze);
  for(const query of ['?dawn=1&v=1236','?dawn=1&v=1237&clear=0','?dawn=0&v=1237']){
    location.search=query;
    assert.equal((await import('../../src/core/mobile.js'+query)).clearLight,false);
  }
  const air=FLOWER_AIR.slice(FLOWER_AIR.indexOf('@compute'));
  assert.equal(air.split('cloudShadow(world)').length-1,1);
  assert.match(air,/daylight=.*F.sunDir.y.*F.sunDir.w/);
  assert(air.includes('beam=daylight*cover') && air.includes('F.skyTop.w') && air.includes('p.b.w'));
  assert(air.includes('vec4f(M,beam)'));
  const draw=FLOWER_DRAW.slice(FLOWER_DRAW.indexOf('@vertex')).replace(/\/\/.*$/gm,'');
  assert.doesNotMatch(draw,/texture(?:Load|Sample)|\bdiscard\b|undefined/);
  assert(draw.includes('let day=airM.w*(1.-wilt)'));
  assert(draw.includes('let honey=day*crown') && draw.includes('lift=crest'));
  assert.match(draw,/let sunlit=.*i1.w/);
  assert.match(draw,/let ridge=.*radius.*footprint/);
  assert(draw.includes('detail=mix(1.,ridge,day)'));
  assert(draw.includes('localLit(col,c,airA.w,.65)') && draw.includes('spill.rgb'));
});

test('Normals are stable across all desktop blade and ring meshes',()=>{
  assert.equal(flags.meadowTone,false);
  for(const ring of [-1,0,1]){
    let previous;
    for(let level=0;level<3;level++){
      const v=[];
      const mesh={vert(...args){return v.push(args)-1;},tri(){}};
      if(ring<0)fieldBlades(mesh,level,true);
      else fieldSpray(mesh,level,ring===1,true);
      const tips=v.filter(a=>a[3]===0 && a[4]===0);
      assert(tips.length>0);
      for(const a of v)assert(Math.abs(Math.hypot(a[5],a[7])-1)<1e-9);
      if(previous)assert.deepEqual(tips,previous.slice(0,tips.length));
      previous=tips;
    }
  }
});
