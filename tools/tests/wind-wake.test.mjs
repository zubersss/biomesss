import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {WindWake,MAX_WAKES,STRIDE} from '../../src/core/wake.js';
import {GameMap} from '../../src/world/map.js';
import {windFit,WeatherBudget,rainStrength} from '../../src/core/weather.js';
import {weatherShader} from '../../src/gpu/wgsl/weather.js';
import {fluidSlices} from '../../src/core/fluid.js';
import {weatherSeeds} from '../weather-seeds.mjs';

// The fit is for these three near-field populations only. The validation
// seeds do not enter the fitting run. Check every measured case separately.
const read=path=>readFileSync(new URL(path,import.meta.url));
const ref=JSON.parse(read('../colab/results/particle-reference.json'));
assert.deepEqual(windFit,ref.biomes);
const rows=read('../colab/results/particle-validation.csv').toString().trim().split(/\r?\n/).slice(1);
assert.equal(rows.length,12);
for(const row of rows){
  const [biome,kind,baseline,fit,oldError,newError]=row.split(',');
  assert.equal(+fit,windFit[biome][kind]);
  assert.equal(+baseline,kind==='pollen'?.14:.56);
  assert.ok(+newError<+oldError,row);
}
for(const fit of Object.values(windFit)){
  const s=weatherShader(fit,512);
  assert.ok(s.includes('F.drift.zw*'+fit.pollen));
  assert.ok(s.includes('select('+fit.rain+','+fit.snow+',snow)'));
  assert.ok(!s.includes('air*age'));
  assert.ok(!s.includes('undefined'));
}
assert.ok(!weatherShader().includes('var<uniform> W:Wake'));
assert.ok(!weatherShader(windFit.snow).includes('var<uniform> W:Wake'));
assert.ok(weatherShader().includes('air*age*.14'));
assert.equal(rainStrength(1/1300),1);
assert.equal(rainStrength(0),0);
assert.equal(rainStrength(1),1);

// The optional pack must be structurally compatible with the original and
// fit in the original texture array. No partial bank should reach the GPU.
for(const v of [1,2]){
  const buf=read('../../site/assets/aaa/fluidfx_v'+v+'.bin');
  const clips=fluidSlices(buf);
  assert.equal(clips.length,8);
  assert.ok(clips.every(x=>x.length>12));
  assert.equal(fluidSlices(buf.subarray(0,95)),null);
  assert.equal(fluidSlices(buf.subarray(0,buf.length-1)),null);
  const bad=Buffer.from(buf);bad[16]=3;
  assert.equal(fluidSlices(bad),null);
  bad[16]=4;bad[96]=0;
  assert.equal(fluidSlices(bad),null);
  if(v===2){
    const run=JSON.parse(read('../colab/results/fluid-v2.json'));
    assert.equal(createHash('sha256').update(buf).digest('hex'),run.sha256);
    assert.equal(buf.length,run.bytes);
    for(const name of ['fire','smoke','dust','splash'])assert.ok(run.details[name].peak>.008);
  }
}

const n=32;
const map=new GameMap({meta:{id:'desert',size:256,n},
  ground:new Float32Array(n*n),layers:new Float32Array(4*n*n),soil:new Float32Array(4*n*n)});
const p={x:110,y:1.4,z:100,vx:22,vy:0,vz:0,yaw:Math.PI/2,altitude:1.4,airSpeed:22,flying:true};
const wake=new WindWake(map);
const data=wake.data, wind=[4,0], whirls=new Float32Array(16),streams=new Float32Array(32),rings=new Float32Array(16);
const update=(ticks,scale=1,wet=0,dt=1/30)=>{
  for(let i=0;i<ticks;i++){
    const count=wake.update(dt,p,wind,wet,scale,whirls,streams,rings);
    assert.ok(count>=0 && count<=MAX_WAKES);
    assert.equal(data,wake.data);
    assert.ok(data.every(Number.isFinite));
    for(let j=4;j<4+count*STRIDE;j+=STRIDE){
      assert.ok(data[j+4]>=0 && data[j+4]<=1);
      assert.ok(data[j+6]>=0 && data[j+6]<=1);
      if(data[j+7]===1)assert.ok(data[j+11]<=data[j+4]);
    }
  }
  return wake.count;
};
const hasKind=kind=>wake.puffs.some(a=>a.life>0 && a.kind===kind);
const max=new WeatherBudget().prepare(new Float32Array(596),{
  player:{flying:true,airSpeed:80},world:{rain:1},playerDt:1/30},1,false);
assert.ok(max+MAX_WAKES<=weatherSeeds().length/4);
for(let i=0;i<30;i++){p.x+=p.vx/30;update(1);}
assert.ok(!hasKind(1)&&hasKind(0));
const snapshot=data.slice();
update(1,1,0,0);
assert.deepEqual(data,snapshot);
wake.shift(16,-8);p.x-=16;p.z+=8;update(1,1,0,0);
assert.ok(Math.abs(data[4]-snapshot[4]+16)<.001);
assert.ok(Math.abs(data[6]-snapshot[6]-8)<.001);
p.y+=200;p.altitude+=200;
update(30);
assert.ok(!hasKind(1)&&!hasKind(0));
p.flying=false;p.altitude=p.y=0;assert.equal(update(30),0);
whirls.set([p.x+8,p.z,8,36]);update(54);
assert.ok(hasKind(3));
assert.ok(wake.puffs.some(a=>a.life>0 && a.y>1.5));
whirls.fill(0);wake.reset();
streams.set([p.x,p.z,6,20,1,0,0,0]);
update(15);assert.ok(hasKind(0));
streams.fill(0);wake.reset();
rings.set([p.x,p.z,6,.85]);update(8);
assert.ok(hasKind(0));
rings.fill(0);assert.equal(update(90),0);
map.layers.fill(.4);update(40,1,1);assert.ok(hasKind(2));
map.layers.fill(0);wake.reset();
const full=update(90,1,1);
wake.reset();
const reduced=update(90,.25,1);
assert.ok(reduced>0 && reduced<full);
wake.reset();assert.equal(update(4,1,0,4),0);
p.flying=true;whirls.set([p.x,p.z+10,6,42]);
update(300,1,1);
p.x+=74;p.flying=false;whirls.fill(0);
assert.equal(update(1),0);
