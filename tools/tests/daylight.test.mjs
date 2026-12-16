import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {FarLight} from '../../src/gpu/farlight.js';
import {Daylight} from '../../src/game/daylight.js';
import {Powers,LIGHT,areaFor} from '../../src/game/powers.js';
import {readRadiance} from '../../src/gpu/radiance.js';

const map={solidAt:()=>0};
const powers=new Powers(new Float32Array(96));
const pl={x:30,y:0,z:30},aim={x:32,y:0,z:25,hit:true};
const c={hasDir:false,mag:1};
const input={cast:c,sel:LIGHT,area:areaFor(15,LIGHT)};
const tick=()=>powers.update(1/30,input,pl,aim,0,3072);
powers.setMap(map);
function tap(duration=50,cancelled=false){
  Object.assign(c,{pressed:true,down:true,heldMs:0,released:false,cancelled:false});tick();
  Object.assign(c,{pressed:false,down:false,released:true,heldMs:duration,cancelled});tick();
  c.released=false;return powers.light.change;
}
assert.equal(tap(),false);
assert.equal(tap(),true);
tick();assert.equal(powers.light.change,false);
assert.equal(tap(),false);
assert.equal(tap(750),false);
assert.equal(tap(),false);
assert.equal(tap(60,true),false);
assert.equal(tap(),false);
for(let k=0;k<30;k++)tick();
assert.equal(tap(),false);
assert.equal(tap(),true);
const report=JSON.parse(readFileSync('tools/colab/results/sunpath.json'));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5);
for(const id of ['snow','jungle','prairie','desert']){
  const path=gunzipSync(readFileSync('site/assets/aaa/radiance_'+id+'.bin.gz'));
  const decoded=readRadiance(path,id);
  assert.equal(decoded.sunPath.length,1024*1024+512*512);
  assert.equal(createHash('sha256').update(decoded.sunPath).digest('hex'),report.sha256['sunpath_'+id+'.bin']);
  const sunDir=[...decoded.bakeSun.slice(0,3)],original=sunDir.slice(),skyMid=[.65,.49,.4];
  const sky={sunDir,skyMid,sunColor:[1,1,1,1.7],skyTop:[1,.8,.6],skyHorizon:[.7,.5,.3],fog:[.45,.25,.05]};
  const d=new Daylight(sky,()=>{sky.skyMid[0]=.5;sky.sunColor[3]=1;});
  assert.equal(skyMid[0],.65);
  d.toggle();
  for(let i=0;i<151;i++){
    const prev=sunDir[1];d.update(1/30);
    assert.ok(sunDir[1]<=prev);near(Math.hypot(...sunDir),1);
  }
  near(Math.asin(sunDir[1]),report.stats[id].near[0].angle);
  near(sky.sunColor[3],.78);
  d.toggle();d.update(2);
  const h=sunDir[1];d.toggle();d.update(1);assert.ok(sunDir[1]<h);
  d.toggle();d.update(5);
  original.forEach((x,k)=>near(sunDir[k],x));
  near(sky.sunColor[3],1.7);
  near(sky.skyMid[0],.65);
}

// A moving sun should finish a sweep, without increasing dispatches per frame.
let packed=0,writes=0,passes=0;
const far=new FarLight({worldPos:[0,0],map:{size:3072}});
const cp={setPipeline(p){if(p===far.pPack)packed++;},setBindGroup(){},dispatchWorkgroups(){passes++;},end(){}};
const enc={beginComputePass(){return cp;}};
Object.assign(far,{active:true,n:512,cell:42,relief:340,ready:true,
  passes:Array.from({length:12},()=>({})),pPack:{},bgPack:[{},{}],
  device:{queue:{writeBuffer(){writes++;}}}});
far.encode(enc,[0,.6,-.8]);
const block=far._block;
for(let i=1;i<=90;i++)far.encode(enc,[0,Math.sin(.6-i*.0057),-Math.cos(.6-i*.0057)]);
assert.ok(writes>=5&&writes<30&&packed>=4&&passes<=91);
assert.equal(block,far._block);
far.engine.worldPos[0]=128;
far.encode(enc,[0,.08,-.99]);
assert.equal(far.win[0],128);
