import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.location={search:'?place=prairie&dawn=1&v=1225'};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'Android',maxTouchPoints:5}});
const [settings,{fieldSurface},{terrainPainted}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/wgsl/breeze.js'),
  import('../../src/gpu/wgsl/painted.js')
]);

test('The aerial comparison switches the ground independently of flowers, powers and sky',async()=>{
  assert.equal(settings.meadowAir,true);
  for(const link of ['v=1224','v=1225&meadowair=0','fastland=0','meadowlight=0','direct=0']){
    globalThis.location.search='?place=prairie&dawn=1&'+link;
    const previous=await import('../../src/core/mobile.js?'+link);
    assert.equal(previous.meadowAir,false);
    for(const feature of ['grainMotion','longDrift','smoothClouds','rooted','breeze','wildHerd'])
      assert.equal(previous[feature],settings[feature],feature);
  }
});

test('Both ground pack layouts share one moving front and retain the live petal mask',()=>{
  const sample=fieldSurface.match(/texture(?:Sample|Load)\w*/g);
  assert.deepEqual(sample,['textureSampleLevel']);
  for(const packed of [false,true]){
    const source=terrainPainted(packed,true);
    assert(source.includes(fieldSurface));
    assert(source.includes('front=movingFront(xz+F.world.xy-F.drift.xy)'));
    assert(source.includes('bendInFront(front,flWind(xz,wv))'));
    assert(source.includes('let broad=front.x'));
    assert(source.includes('let tuftFine=nMid.b-.5'));
    assert(source.includes('let petalBed='));
    assert(source.indexOf('flowerMask=clamp(cover*B.y')>source.indexOf('let petalBed='));
    assert.doesNotMatch(terrainPainted(packed,false),/tuftLight|petalBed|front=movingFront/);
  }
});
