import assert from 'node:assert/strict';
import {columnAir,carryArc,spinWord} from '../../src/core/orbit.js';
globalThis.location={search:'?dawn=1'};
const {Powers,WIND,GRAVITY}=await import('../../src/game/powers.js');
const {WindWake}=await import('../../src/core/wake.js');
const {funnelAir}=await import('../../src/game/folk.js');
const pose=new Float64Array(7),out=new Float64Array(4);
const w=new Float32Array(16),phase=new Float64Array(4);
w.set([50,80,15,38]);
for(const dt of [1/60,1/30,1/20]){
  let x=4,z=0,vx=0,vz=28,turns=0;
  for(let i=0;i<Math.round(3/dt);i++){
    carryArc(out,x,z,vx,vz,dt,1);
    turns+=Math.atan2(x*out[1]-z*out[0],16+x*out[0]+z*out[1]);
    x+=out[0];z+=out[1];vx=out[2];vz=out[3];
  }
  assert.ok(Math.abs(Math.hypot(x,z)-4)<.0001);
  assert.ok(Math.abs(Math.hypot(vx,vz)-28)<.0001);
  assert.ok(Math.abs(turns-21)<.25);
}
carryArc(out,0,0,12,10,.05,0);
assert.ok(Math.abs(out[0]-.6)<1e-6&&out[1]===.5&&out[2]===12&&out[3]===10);
assert.equal(columnAir(w,51,80,0,pose),pose);
assert.ok(pose[0]>0&&pose[1]>0&&pose[2]>0);
assert.ok(funnelAir(w,59,80,2,pose)[0]<-5);
assert.ok(columnAir(w,50,80,1,pose).every(Number.isFinite));
assert.ok(columnAir(w,51,80,90,pose).every(x=>x===0));
assert.ok(columnAir(w,51,108,2,pose).every(x=>x===0));
for(let i=0;i<450;i++){
  w[3]=7+i%40;
  const prev=phase[0];
  const v=Math.fround(spinWord(phase,0,w,1/30,3,.67));
  assert.ok(Math.abs((phase[0]-prev+1)%1)<=.052);
  assert.equal(Math.floor(v),3);
  assert.ok(Math.abs(Math.floor((v-3)*64)/32-.67)<.016);
}
const state=new Powers(new Float32Array(96));
for(const power of [WIND,GRAVITY]){
  state.reset();state.previewFlow(power,50,80,2);
  const pulse=state.pulses.find(x=>x.t>0);
  assert.equal(pulse.args[3],power===WIND?1:4);
  assert.equal(pulse.t,12);assert.equal(pulse.tail,2);
}
const wake=new WindWake({solidAt:()=>0,inside:()=>true,meta:{id:'prairie'}});
w[3]=38;
const puff={kind:3,x:53,z:80,y:.5,vx:0,vz:0,vy:0,age:0,life:7,spin:0};
const wind=[1,2];
let a0=0,total=0;
for(let i=0;i<72;i++){
  wake.advance(puff,1/30,wind,w);
  const angle=Math.atan2(puff.z-80,puff.x-50);
  total+=Math.atan2(Math.sin(angle-a0),Math.cos(angle-a0));a0=angle;
}
assert.ok(total>Math.PI*2&&puff.y>7&&Math.hypot(puff.x-50,puff.z-80)<15);
const x=puff.x,z=puff.z;
w.fill(0);wake.advance(puff,1/30,wind,w);
assert.ok(Math.hypot(puff.x-x,puff.z-z)>.15);
