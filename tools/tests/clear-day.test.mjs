import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1&v=1237&performance=1'};
const [{Daylight},mobile,{POST},{skyPass},{TRAVELLER},{terrainPainted}]=await Promise.all([
  import('../../src/game/daylight.js'),import('../../src/core/mobile.js'),import('../../src/gpu/wgsl/post.js'),
  import('../../src/gpu/wgsl/terrain.js'),import('../../src/gpu/wgsl/traveller.js'),import('../../src/gpu/wgsl/painted.js'),
]);

test('daylight stays on the baked bearing and returns to exactly the same light after night',()=>{
  const base={sunDir:[-.8,.48,.36],sunColor:[1,.85,.66,2.35],skyTop:[.08,.24,.58],skyMid:[.44,.60,.82],skyHorizon:[.92,.82,.68],fog:[.80,.76,.68,.00017]};
  for (const name of ['prairie','jungle','desert','snow']){
    const sky=structuredClone(base), control=structuredClone(base);
    const day=new Daylight(sky,()=>{},false,true,false,name);
    const reference=new Daylight(control,()=>{},false,true,false,'');
    const capture=structuredClone(sky);
    assert.ok(sky.sunColor[3]>base.sunColor[3]);
    assert.ok(Math.abs(sky.sunDir[0]/sky.sunDir[2]-base.sunDir[0]/base.sunDir[2])<1e-6);
    if(name==='prairie')assert.ok(sky.fog[3]<base.fog[3]*.75 && sky.fog[2]>sky.fog[0]);
    for(let i=0;i<3;i++){
      day.toggle();reference.toggle();
      for(let j=0;j<320;j++){
        const before=sky.sunColor[3];
        day.update(1/30);reference.update(1/30);
        assert.ok(Math.abs(sky.sunColor[3]-before)<.04);
        assert.ok(sky.fog.every(Number.isFinite));
      }
      if(i===1)assert.equal(sky.fog[3],control.fog[3]);
    }
    assert.deepEqual(sky,capture);
  }
});

test('daytime cloud detail follows the wind and respects both intensity and coverage',()=>{
  assert.equal(mobile.clearLight,true);
  assert.equal(mobile.skyScale,.315);
  assert.ok(mobile.skyRelief);
  const sky=skyPass(true,true);
  assert.match(sky,/F\.cam\.xz\+F\.world\.xy-F\.sky\[2\]\.xy/);
  assert.match(sky,/strength=clearDay\(\)/);
  assert.equal(sky.match(/textureSampleLevel\(tBillow/g).length,4);
  assert.match(sky,/skyColour\*cl.a\+cl.rgb/);
  assert.doesNotMatch(skyPass(true,false),/tBillow/);
  assert.match(sky,/alpha\/a/);
  assert.equal(32768%1024,0);
});

test('reconstruction reuses the original five scene samples and preserves the HUD and night',()=>{
  assert.match(POST,/mix\(detail,clamp\(clean/);
  assert.match(POST,/mix\(clamp\(daylight,vec3f\(0\.\),vec3f\(1\.\)\),o,U.band.w\)/);
  const screen=POST.slice(POST.indexOf('var c0 = textureSampleLevel(tColor'));
  assert.equal(screen.match(/textureSampleLevel\(tColor/g).length,5);
  assert.ok(screen.indexOf('let daylight=')<screen.indexOf('U.grade.w * side'));
  assert.match(TRAVELLER,/textureSampleBias\(surfaceMap/);
  assert.match(terrainPainted(true,true),/length\(fieldLean\)/);
});

test('numbered comparisons still select the earlier look',async()=>{
  const saved=location.search;
  try{
    for(const [query,active] of [['?v=1236&dawn=1',false],['?v=1237&dawn=1&clear=0',false],
      ['?dawn=1',true],['?dawn=0&clear=1',false],['?v=1236&dawn=1&clear=1',true]]){
      location.search=query;
      const flags=await import('../../src/core/mobile.js'+query);
      assert.equal(flags.clearLight,active);
    }
  }finally{location.search=saved;}
});
