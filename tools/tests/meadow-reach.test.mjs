import test from 'node:test';
import assert from 'node:assert/strict';
import { makeNoise } from '../../src/gpu/noisetex.js';
import { meadowProfile } from '../../src/game/meadow-profile.js';

globalThis.location={search:'?dawn=1&place=prairie&v=1231'};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'Android',maxTouchPoints:5}});
const [flags,{terrainPainted},{fieldSurface}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/wgsl/painted.js'),import('../../src/gpu/wgsl/breeze.js')
]);

test('The distant meadow has an independent switch and retains the live simulation',async()=>{
  assert.equal(flags.meadowReach,true);
  for(const query of ['v=1230','v=1231&meadowreach=0','v=1231&fieldtexture=0']){
    location.search='?dawn=1&place=prairie&'+query;
    const old=await import('../../src/core/mobile.js?'+query);
    assert.equal(old.meadowReach,false);
    for(const key of ['breeze','meadowTone','rooted','sward','meadowAir','grainContact','smoothClouds'])
      assert.equal(old[key],flags[key],key);
  }
  for(const layout of [true,false]){
    const code=terrainPainted(layout,true);
    assert.ok(code.includes(fieldSurface));
    assert.ok(code.includes('front=movingFront(xz+F.world.xy-F.drift.xy)'));
    assert.ok(code.includes('smoothstep(540.,1350.,dist)'));
    assert.ok(code.includes('let pasture='));
    assert.ok(code.indexOf('flowerMask=clamp(cover*B.y')>code.indexOf('let pasture='));
    assert.ok(code.includes('thickness*(1.-.76*lay)'));
    assert.doesNotMatch(code,/undefined|NaN/);
    assert.doesNotMatch(terrainPainted(layout,false),/let pasture=|let shoulderLight=/);
  }
  assert.equal(fieldSurface.match(/texture(?:Sample|Load)/g).length,1);
  assert.doesNotMatch(fieldSurface.slice(fieldSurface.indexOf('let reach=')),/texture(?:Load|Sample)|discard/);
});

test('The shader uses continuous, bounded interpolation through the five calibrated footprints',()=>{
  assert.equal(meadowProfile.length,5);
  const channels=[...fieldSurface.matchAll(/(\d+\.\d+)\+dot\(intervals,vec4f\(([^)]+)\)\)/g)];
  assert.equal(channels.length,2);
  for(const [index,[,base,deltas]] of channels.entries()){
    const curve=px=>deltas.split(',').reduce((v,k,i)=>v+Number(k)*Math.max(0,Math.min(1,px/(.5*2**i)-1)),Number(base));
    for(let j=0;j<5;j++){
      const px=.5*2**j;
      assert.ok(Math.abs(curve(px)-meadowProfile[j][index])<.00001);
      assert.ok(curve(px)>0 && curve(px)<2);
      assert.ok(Math.abs(curve(px-.001)-curve(px+.001))<.005);
    }
  }
});

test('Grass stands remain distinct and stable across 200, 300 and 400 m flyovers',()=>{
  const levels=makeNoise(256);
  const smooth=(lo,hi,x)=>{const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));return t*t*(3-2*t);};
  const mix=(a,b,t)=>a+(b-a)*t;
  function band(x,z,span,footprint,c){
    const level=Math.max(0,Math.min(8,Math.log2(footprint*256/span)));
    const sample=k=>{
      const size=256>>k,tex=levels[k];
      const u=(x/span+(span===331?.37:0))*size-.5,v=(z/span+(span===331?.11:0))*size-.5;
      const i=Math.floor(u),j=Math.floor(v);
      const at=(a,b)=>tex[4*((a&(size-1))+(b&(size-1))*size)+c]/255;
      return mix(mix(at(i,j),at(i+1,j),u-i),mix(at(i,j+1),at(i+1,j+1),u-i),v-j);
    };
    return mix(sample(Math.floor(level)),sample(Math.ceil(level)),level%1);
  }
  for(const h of [200,300,400]){
    // Centre ray of the Flow climb, 62 degree FOV on the 472px render.
    const stride=2*Math.tan(31*Math.PI/180)*h/472,down=Math.sin(.6);
    const footprint=stride/(down*down),px=1.414*(stride/down+footprint);
    const reach=smooth(.18,.60,px)*(1-smooth(8,19,px));
    assert.ok(reach>.95);
    const stand=(x,z)=>{
      const opening=mix(band(x,z,41,footprint,3),band(x,z,331,footprint,2),.23+.51*smooth(.38,2.7,px));
      const root=.62*band(x,z,331,footprint,1)+.38*band(x,z,41,footprint,0);
      return smooth(.24,.76,opening+.22*(band(x,z,331,footprint,3)-.5)+.13*(root-.5));
    };
    let sum=0,sumSq=0,change=0;
    for(let i=0;i<4096;i++){
      const x=9216+(i%64)*3.1,z=9600+Math.floor(i/64)*3.1;
      const value=stand(x,z);
      sum+=value;sumSq+=value*value;
      change+=Math.abs(stand(x+.15,z)-value);
    }
    const deviation=Math.sqrt(sumSq/4096-(sum/4096)**2);
    assert.ok(deviation>.10 && deviation<.38,'grass clump variation at '+h+'m');
    assert.ok(change/4096<.02,'subpixel motion at '+h+'m');
  }
});
