import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {readRadiance} from '../../src/gpu/radiance.js';
import {SunLight} from '../../src/game/light.js';
import {Powers,LIGHT,WIND,areaFor,newsLine} from '../../src/game/powers.js';
import {weatherSeeds} from '../weather-seeds.mjs';
import {WeatherBudget} from '../../src/core/weather.js';
import {MAX_WAKES} from '../../src/core/wake.js';
const report=JSON.parse(readFileSync('tools/colab/results/lighting.json'));
for(const id of ['snow','desert','prairie','jungle']){
  const bytes=gunzipSync(readFileSync('site/assets/aaa/radiance_'+id+'.bin.gz'));
  assert.equal(readRadiance(bytes.subarray(1),id),null);
  assert.equal(readRadiance(bytes,id+'2'),null);
  const parsed=readRadiance(bytes,id);
  assert.ok(parsed?.bakeSun[1]>0);
  assert.equal(parsed.giInterleaved.length,2621440);
  const header=Buffer.from(bytes.subarray(0,64));
  header.writeUint32LE(1,4);
  assert.equal(createHash('sha256').update(header).update(parsed.giInterleaved)
    .update(parsed.lutRaw).digest('hex'),report.sha256['radiance_'+id+'.raw']);
  assert.deepEqual(readRadiance(bytes,id).windRaw,parsed.windRaw);
}
const map={solidAt:(x,z)=>x>=2&&x<=3?6:0};
const sun=new SunLight();
sun.place(map,0,0,8);
assert.equal(sun.vertices[8*17+14],0);
assert.equal(sun.vertices[8*17+2],255);
const u=new Float32Array(864);
sun.write(u,new Uint32Array(u.buffer),190);
assert.equal(u[603],1);
assert.equal(u[607],190);
sun.launch(1,0,20);
for(let k=0;k<200;k++){
  sun.update(1/30,map);
  assert.ok(sun.y>=map.solidAt(sun.x,sun.z)+.84);
}
assert.ok(Math.abs(sun.x-20/1.35)<.01);
const p=new Powers(new Float32Array(96)),pl={x:50,y:0,z:50},aim={x:50,z:46,y:0,hit:true};
const c={pressed:true,down:true,heldMs:0,hasDir:false,mag:1};
const input={cast:c,sel:LIGHT,area:areaFor(16,LIGHT)};
const tick=()=>p.update(1/30,input,pl,aim,0,3072);
p.setMap(map); tick(); c.pressed=false;
assert.equal(p.light.power,1);assert.ok(Math.abs(p.light.radius-16)<1e-6);
for(let i=0;i<90;i++){c.heldMs+=33;tick();}
assert.ok(p.charge>.97&&p.light.power>2.45);
Object.assign(c,{down:false,released:true,hasDir:true,dx:0,dy:1});tick();
assert.equal(p.active,-1);
assert.ok(p.light.vz<0&&p.light.life>33);
assert.ok(p.pulses.every(v=>!(v.t>0)),'Throwing Light must not produce a shock wave');
assert.ok(p.b.every(v=>v===0),'Light never paints simulation brushes');
const z=p.light.z;
p.shift(8,-7);assert.equal(p.light.z,z+7);
input.sel=WIND;c.released=false;tick();
assert.ok(p.light.z<z+7);
p.reset();assert.equal(p.light.power,0);
assert.ok(newsLine(LIGHT).includes('flick'));
const max=new WeatherBudget().prepare(new Float32Array(864),{player:{flying:true,airSpeed:90},world:{rain:1}},1,true);
assert.ok(max+MAX_WAKES+10<=weatherSeeds().length/4);
