import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
globalThis.location={search:'?dawn=1'};
const {columnBytes,readColumn,shelter,columnCover}=await import('../../src/core/columns.js');
const {WindWake,MAX_WAKES}=await import('../../src/core/wake.js');
const {GameMap}=await import('../../src/world/map.js');
const {SIM_FLOATS,SIM_LIVE,SIM_SPLASH}=await import('../../src/gpu/wgsl/sim.js');
const raw=columnBytes;
if(!process.argv.includes('--fixture')){
  const meta=JSON.parse(readFileSync(new URL('../colab/results/columns.json',import.meta.url)));
  assert.equal(createHash('sha256').update(raw).digest('hex'),meta.sha256['columns.bin']||meta.sha256);
  assert.deepEqual(meta.shape,[4,2,9,13,4]);
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,[a,b].join(' vs '));
assert.equal(raw.length,3744);
assert.equal(SIM_LIVE,SIM_SPLASH+8+12+12+4+8+16);
assert.equal(4*(SIM_FLOATS-SIM_LIVE),raw.length);
assert.ok(SIM_FLOATS*4<=16384&&SIM_FLOATS%4===0);
const a=new Float32Array(4),b=new Float32Array(4),c=new Float32Array(4);
for(let mode=0;mode<4;mode++){
  let varying=0,energy=0;
  for(let j=0;j<9;j++)for(let i=0;i<13;i++){
    const x=i/10,y=2.4*(j/8)**2,at=4*(mode*234+j*13+i);
    readColumn(a,mode,x,y,0);readColumn(b,mode,x,y,1);readColumn(c,mode,x,y,.27);
    for(let k=0;k<4;k++){
      const decode=x=>k===3?x/255:(x-128)/88;
      close(a[k],decode(raw[at+k]));
      close(b[k],decode(raw[at+468+k]));
      close(c[k],a[k]*.73+b[k]*.27);
      varying+=Math.abs(a[k]-b[k]);energy+=Math.abs(c[k]);
    }
  }
  assert.ok(varying>.01&&energy>1);
  readColumn(a,mode,1.2,2.4,1);readColumn(b,mode,12,60,1);
  assert.deepEqual(a,b);
}
const n=32,soil=new Float32Array(4*n*n);
const map=new GameMap({meta:{id:'prairie',size:256,n},ground:new Float32Array(n*n),layers:new Float32Array(4*n*n),soil});
for(let i=3;i<soil.length;i+=4)soil[i]=((i/4)|0)%n>=16?.8:0;
close(shelter(map,127,100),.45);
close(shelter(map,129,100),.75);
close(shelter(map,500,100),1);
close(shelter(map,-1,100),0);
const player={x:128,y:.3,z:130,altitude:0,flying:false};
const whirls=new Float32Array(16),streams=new Float32Array(32),brushes=new Float32Array(96);
const u=new Float32Array(SIM_FLOATS);
const bytes=new Uint8Array(u.buffer,SIM_LIVE*4);bytes.set(raw);
whirls.set([180,120,15,25],12);
streams.set([128,120,10,15,1,0,0,0],8);
brushes.set([164,100,15,4,0,0,32,2],84);
columnCover(u,SIM_LIVE-16,map,whirls,streams,brushes);
const fields=u.subarray(SIM_LIVE-16,SIM_LIVE);
for(let i=0;i<16;i++)close(fields[i],i===5?.6:i===3||i===15?1:0);
assert.deepEqual(bytes,raw);
whirls.fill(0);streams.fill(0);
const wake=new WindWake(map),breeze=[.2,.1],buf=wake.data;
for(const [mode,push,strength] of [[0,0,2],[1,0,2],[2,0,32],[3,-1,3],[3,1,5.5]]){
  wake.reset();brushes.fill(0);
  brushes.set([105,109,13,4,0,0,strength,mode,105,109,0,push]);
  const tick=()=>wake.update(1/30,player,breeze,0,1,whirls,streams,null,0,brushes);
  let peak=0,h=0;
  for(let i=0;i<90;i++){
    const count=tick();peak=Math.max(count,peak);
    for(const p of wake.puffs)if(p.life>0)h=Math.max(h,p.y);
    assert.ok(count<=MAX_WAKES&&buf===wake.data&&buf.every(Number.isFinite));
  }
  assert.ok(peak>0);
  if(mode===2||push<0)assert.ok(h>1);
  brushes.fill(0);
  for(let i=0;i<80;i++)tick();
  assert.equal(wake.count,0);
}
console.log('All 936 profile samples, canopy blends and five gravity wake modes checked.');
