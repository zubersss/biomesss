import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.location={search:'?v=1238&atlas=1&quality=ultra&dawn=1'};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{maxTouchPoints:5,userAgent:'Android'}});
const [mobile,{Engine,RES_STEPS,pixelRatio},{Governor},{addKnobs,memoryAllowed}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/engine.js'),
  import('../../src/core/governor.js'),import('../../src/core/knobs.js')
]);
test('Ultra keeps every visual detail at maximum without loading a slower preset',()=>{
  for(const flag of ['ultra','clearLight','million','naturalGrade','terrainDetail','meadowAir','fieldTexture','wildlife','particleCarry','villageDetail','castShadow','skyFit'])assert.equal(mobile[flag],true,flag);
  for(const flag of ['scatter','performanceMode','performancePixels','lowLod','skyRelief'])assert.equal(mobile[flag],false,flag);
  assert.equal(mobile.skyScale,.40);
  assert.equal(mobile.startResolution,0);
  assert.equal(pixelRatio(2,880,400,true),2);
  assert.ok(pixelRatio(4,920,466,true)**2*920*466<=3000001);
  const params=new URLSearchParams(location.search);
  assert.equal(memoryAllowed(params,false),false);
  const e=new Engine({device:{}});
  Object.assign(e,{cw:2400,ch:1080,map:{meta:{id:'jungle'}},plants:{count:5},cuts:{count:1},portal:{},
    sim:{setSchedule(l){this.level=l;},maxParticles:65536}});
  const g=new Governor({memory:false});
  addKnobs(g,e,{params,resSteps:RES_STEPS});
  assert.equal(g.enabled,false);
  for(const name of ['resolution','clouds','plants','far','particles','sword','portals','simulation'])assert.equal(g.knob(name).level,0,name);
  assert.equal(e.sim.particleCount,e.sim.maxParticles);
  assert.equal(e.cloudQuality,0);
  assert.equal(e.plantReach,1);
  assert.equal(e.landDetail,1);
  assert.equal(e.resLevel,0);
});
