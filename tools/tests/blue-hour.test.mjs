import assert from 'node:assert/strict';
import {Daylight,skyRays} from '../../src/game/daylight.js';
import {mat4,perspectiveZO,lookAt,mul,invert} from '../../src/core/math.js';

const sky={sunDir:[.6,.8,0],sunColor:[1,.97,.9,2],skyTop:[.1,.3,.4],skyMid:[.5,.6,.7],
  skyHorizon:[1,1,1],fog:[.3,.5,.7,.00028]};
const base=structuredClone(sky);
const d=new Daylight(sky,()=>{},true,true,true);
assert.equal(sky.twilight,1);
assert.equal(sky.fog[3],base.fog[3]);
assert.ok(Math.abs(sky.sunDir[1]-Math.sin(.355))<1e-6 && sky.skyTop[2]>sky.skyTop[0]);
d.toggle();
for(let i=0;i<310;i++){
  d.update(1/30);
  assert.ok(Math.abs(Math.hypot(...sky.sunDir)-1)<1e-6);
  assert.ok(sky.twilight>=0&&sky.twilight<=1);
  for(const key in base)assert.ok(sky[key].every(Number.isFinite));
}
assert.equal(sky.twilight,0);
for(const key in base)base[key].forEach((x,i)=>assert.ok(Math.abs(sky[key][i]-x)<1e-6));
d.toggle();d.update(6);assert.equal(sky.twilight,.65);
d.toggle();d.update(6);assert.equal(sky.twilight,1);
d.toggle();d.update(10);assert.equal(sky.twilight,0);

// Check the inverse against a conventional inverse at the origin, then
// move the camera kilometres away without changing its orientation.
const view=mat4(),proj=mat4(),vp=mat4(),inv=mat4(),out=new Float32Array(33).fill(-1);
for(const aspect of [2.1,.55]){
  perspectiveZO(proj,1.1,aspect,.25,14000);
  lookAt(view,0,0,0,-3,1,2);
  mul(vp,proj,view);invert(inv,vp);
  for(const p of [0,17000]){
    lookAt(view,p,200,p,p-3,201,p+2);
    skyRays(out,{view,proj});
    for(let i=0;i<16;i++)assert.ok(Math.abs(out[16+i]-inv[i])<5e-6);
    assert.equal(out[15],-1);assert.equal(out[32],-1);
  }
}
