import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1'};
const {MoteField,MOTE_FLOATS}=await import('../../src/core/motes.js');
const {WindWake,STRIDE,MAX_WAKES}=await import('../../src/core/wake.js');
const {weatherShader}=await import('../../src/gpu/wgsl/weather.js');
const {windFit}=await import('../../src/core/weather.js');
const {GameMap}=await import('../../src/world/map.js');
const fit=windFit.prairie;
assert.ok(weatherShader(fit,512).includes('seedOffset'));
assert.ok(!weatherShader().includes('seedOffset'));
const n=32, map=new GameMap({meta:{id:'prairie',size:256,n},
  ground:new Float32Array(n*n),layers:new Float32Array(4*n*n),soil:new Float32Array(4*n*n)});
const wake=new WindWake(map,null,MOTE_FLOATS),base=MAX_WAKES*STRIDE+4;
const player={x:126,y:2,z:126,altitude:2};
const scene={dt:1/30,player,world:{wind:[0,0]},whirls:new Float32Array(16)};
const streams=new Float32Array(32);
const seeds=new Float32Array(4*256);
for(let i=0;i<seeds.length;i++)seeds[i]=(i*1597%673)/673;
const f=new Float32Array(648);
f.set([126,2,126,0],32);f[417]=48;
const u=wake.data;
const pl=new MoteField(seeds,fit,wake);
assert.equal(pl.prepare(f,48,scene,streams),0);
scene.whirls.set([126,126,12,40]);
const wrap=x=>x-Math.floor(x);
const point=i=>{
  const j=i*4,k=base+8*i;
  return [
    (wrap(seeds[j]+u[k]+(.24*Math.sin(f[35]*1.6+seeds[j]*21)-126)/14)-.5)*14,
    (wrap(seeds[j+1]+u[k+1]+(.24*Math.cos(f[35]+seeds[j+1]*31)-126)/14)-.5)*14,
  ];
};
let old=point(0),turns=0;
for(let i=0;i<60;i++){
  f[35]+=scene.dt;
  assert.equal(pl.prepare(f,48,scene,streams),base+48*8);
  const p=point(0);
  turns+=Math.atan2(old[0]*p[1]-old[1]*p[0],old[0]*p[0]+old[1]*p[1]);
  old=p;
}
assert.ok(turns>2*Math.PI,'pollen orbits the whirl');
scene.whirls.fill(0);
const start=u[base];
for(let i=0;i<40;i++)pl.prepare(f,48,scene,streams);
assert.ok(u[base]!==start&&u[base]!==0);
assert.equal(u[base+4],0);
assert.equal(pl.prepare(f,48,scene,streams),0);
f[417]=0;f[418]=14;f[419]=1;
streams.set([126,126,20,24,1,0,0,0]);
assert.equal(pl.prepare(f,198,scene,streams),u.length);
assert.ok(u[base+8*14+4]>0,'wind tilts rain');
assert.equal(u[base+8*13+4],0,'flight ribbon stays aligned');
assert.equal(pl.prepare(f,16,scene,streams),u.length);
assert.equal(u[base+8*16+4],0);
streams.fill(0);
assert.equal(pl.prepare(f,0,scene,streams),0);
pl.prepare(f,198,scene,streams);
assert.equal(u[base+8*14+4],0);
f[419]=-1;
wake.gravity.set([126,126,15,27,2,0]);
for(let i=0;i<30;i++)pl.prepare(f,198,scene,streams);
assert.ok(Math.abs(u[base+8*14+4])+Math.abs(u[base+8*14+6])>.3);
scene.whirls.set([126,126,16,30]);
const startTime=performance.now();
for(let i=0;i<600;i++){f[35]+=scene.dt;pl.prepare(f,198,scene,streams);}
assert.ok(wake.data===u&&u.every(Number.isFinite));
assert.ok(u.length*4<16384);
console.log('Pollen turns',turns/(2*Math.PI),'198 streaks and overlapping forces, mean JS ms',(performance.now()-startTime)/600);
