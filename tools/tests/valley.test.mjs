import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {ValleyWind,squallWeight} from '../../src/core/valley.js';
import {readRadiance} from '../../src/gpu/radiance.js';
import {Player} from '../../src/game/player.js';
import {WindWake} from '../../src/core/wake.js';
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,a+' expected '+b);
const layer=256*256*4, fixture=new Uint8Array(layer*6);
for(let k=0;k<6;k++){
  for(let i=0;i<layer;i+=4){
    fixture[k*layer+i]=113+k*6;
    fixture[k*layer+i+1]=135+(i/4&255)%16;
    fixture[k*layer+i+2]=130+k*7;
    fixture[k*layer+i+3]=100+k*5;
  }
}
const grid=new ValleyWind(fixture),v=new Float32Array(4);
const here=()=>grid.sample(v,1536,1536,25,0);
assert.equal(here(),1);near(v[0],(113/255-.5)*48);
near(v[1],(142.5/255-.5)*48);
grid.sample(v,1536,1536,62.5,.5);near(v[0],(125/255-.5)*48);
grid.sample(v,1536,1536,300,1);near(v[0],(143/255-.5)*48);
assert.equal(grid.sample(v,0,750,200),0);
assert.equal(grid.sample(v,1024,1400,1),0);
assert.equal(grid.sample(v,1024,1400,530),0);
near(squallWeight({rain:1/2600}),.5);
near(squallWeight({sky:{squall:.82},rain:0}),.82);
const sim={worldPos:new Float32Array([9216,9216])};
const map={meta:{id:'snow'},solidAt:()=>0};
const wake=new WindWake(map,sim);
wake.valley=grid;
const a={x:1500,z:1450,y:300,altitude:300,airSpeed:32,flying:true,vx:32,vy:0,vz:0};
// Flight no longer emits vapour. Seed a puff to test the valley's
// effect on existing airborne material independently of the trail flag.
wake.emit(a.x,a.y,a.z,0,0,0,1,.25,.6,1);
for(let j=0;j<15;j++)wake.update(1/30,a,[2,0],0,1,null,null,null,1);
assert.equal(wake.count,1);
assert.ok(wake.count>0&&wake.data.every(Number.isFinite));
assert.ok(wake.puffs.some(p=>p.life>0&&p.vy>.5));
const world={time:9,sky:{squall:1}};
const around={solid:0,water:0,windX:0,windZ:0,gravity:1,pullX:0,pullY:0,pullZ:0};
grid.flight(a,around,world,sim.worldPos);
const expected=around.windX;
grid.flight({...a,x:a.x-192},around,world,[9408,9216]);
near(around.windX,expected);assert.ok(around.thermal>1);
function fly(thermal,thrust,climb){
  const p=new Player();p.place(1500,300,1450,0);p.takeOff();
  p.y=300;p.altitude=300;p.airSpeed=32;p.vx=32;p.vy=0;
  for(let j=0;j<120;j++)p.update(1/60,{moveX:thrust,jumpHeld:climb},0,{...around,thermal},0);
  assert.ok(Number.isFinite(p.y));return p.y;
}
assert.ok(fly(2,1,false)>fly(0,1,false)+1);
near(fly(2,0,false),fly(0,0,false));near(fly(2,1,true),fly(0,1,true));
if(!process.argv.includes('--fixture')){
  const meta=JSON.parse(readFileSync('tools/colab/results/valley-wind.json'));
  for(const id of ['snow','desert','prairie','jungle']){
    const packed=gunzipSync(readFileSync('site/assets/aaa/radiance_'+id+'.bin.gz'));
    const {windRaw,aloft}=readRadiance(packed,id);
    assert.equal(aloft.length,6*layer);
    const ground=layer*4;
    const digest=createHash('sha256');
    for(let k=0;k<2;k++){
      digest.update(windRaw.subarray(ground*(1+k),ground*(2+k)));
      digest.update(aloft.subarray(3*layer*k,3*layer*(k+1)));
    }
    assert.equal(digest.digest('hex'),meta.sha256['wind_'+id+'.bin']);
    const field=new ValleyWind(aloft);
    for(const storm of [0,.45,1])for(let h=0;h<=520;h+=5){
      const factor=field.sample(v,1010,2240,h,storm);
      assert.ok(v.every(Number.isFinite)&&factor>=0&&factor<=1);
      assert.ok(Math.abs(v[2])<10&&v[3]>=0&&v[3]<=1);
    }
  }
}
