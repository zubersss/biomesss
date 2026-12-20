import assert from 'node:assert/strict';
// Baseline history budget and the original one-sample skyfix comparison.
globalThis.location={search:'?dawn=1&v=1236'};
Object.defineProperty(globalThis,'navigator',{value:{maxTouchPoints:5,userAgent:'Android'},configurable:true});
const [{skyfix,skyScale,skyFit,stillClouds},{skyPass,SKY_PASS},{depthSample,reprojectCloud}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/wgsl/terrain.js'),import('../../src/core/cloud-phase.js')
]);
assert(!skyfix && !stillClouds && skyFit);
for(const [q,balance,billow,fit] of [['&balance=1',true,false,true],['&skyfix=1',true,true,true],
  ['&skyfix=1&balance=0',false,false,true],['&skyfit=0',false,false,false]]){
  globalThis.location.search='?dawn=1'+q;
  const mod=await import('../../src/core/mobile.js?flags'+q);
  assert.deepEqual([mod.stillClouds,mod.skyfix,mod.skyFit],[balance,billow,fit]);
}
assert.equal(skyScale,.26);
for(const q of ['', '?dawn=1&steady=0', '?dawn=1&skyfix=0', '?dawn=1&balance=0']){
  globalThis.location.search=q;
  assert.equal((await import('../../src/core/mobile.js'+q+'#skyfix')).skyfix,false);
}
// A voxel follows the prevailing wind through a whole window shift,
// including a reversal of time and a wrap in the noise coordinates.
const r=new Float32Array(112);
r[23]=1;
for(const [shiftX,shiftZ] of [[0,0],[384,0],[-384,384]]){
  for(const [dx,dz] of [[.13,-.3],[0,0],[-1,2.25]]){
    reprojectCloud(r,shiftX,shiftZ,dx,dz,0);
    assert.ok(Math.abs((1800-shiftX+dx)+r[20]-1800)<.00003);
    assert.ok(Math.abs((1500-shiftZ+dz)+r[21]-1500)<.00003);
    assert.equal(r[23],1);
    assert(Math.abs(r[22]-.06)<1e-6);
  }
}
let previous=0;
for(let x=0;x<=30;x+=.25) {
  reprojectCloud(r,0,0,0,0,x);
  assert(r[22]>=previous && r[22]<.16);
  previous=r[22];
}
for(let i=0;i<256;i++){
  const b=depthSample(i,.23);
  assert.equal(b+depthSample(255-i,.23),255);
  assert(b>=98 && b<=157);
}
for(const shader of [skyPass(),skyPass(true),SKY_PASS])assert(!shader.includes('tBillow'));
const shader=skyPass(true,true);
assert(shader.includes('tAtmos'));
assert.equal(shader.match(/textureSampleLevel\(tBillow/g)?.length,1);
assert(shader.includes('F.cam.xz+F.world.xy-F.sky[2].xy'));
assert.doesNotMatch(shader.replace(/\/\/.*$/gm,''),/\bdiscard\b/);
assert((shader.match(/:\s*texture_/g)||[]).length<=24);

const {skyCapacity,fitSky}=await import('../../src/core/cloud-phase.js');
for(const [width,height] of [[447,1124],[1124,447],[1235,576],[960,928],[2011,1001]]){
  const target={};
  skyCapacity(target,width,height,.26,256);
  for(const [w,h] of [[1124,447],[1136,528],[1012,472],[447,1124],[824,560]]){
    fitSky(target,w,h);
    const {skyCols:x,skyRows:y}=target;
    assert(x<=target.halfW && y<=Math.max(256,target.halfH));
    assert(Math.ceil(x/2)<=target.cloudW && Math.ceil(y/2)<=target.cloudH);
    assert(x*y<=target.rayArea+(x+y)/2+1);
    assert(Math.abs(x*h-y*w)<=(w+h)/2+1,'Ray pixels follow the displayed aspect ratio');
    if(width*height===1124*447 && w===1136)assert(x>260 && y>122);
  }
}
