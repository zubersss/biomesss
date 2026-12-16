// Fixed-camera renders using the actual weather and particle pipelines.
// Run with ?place=snow&pine=1&at=pines&res=2&clouds=3&nogov&nostream&unroll=0
// and again with &tempest=1. Use the same two runs for the desert.
g.pause(true);
const {engine:e,scene:s,player:p,camera:c,map:m,gpu,world:w}=g,dev=gpu.device;
const q=new URLSearchParams(location.search),test=q.get('tempest')==='1',snow=m.meta.id==='snow';
const tm=e.timer,measured={},before=tm?.onResult;
await dev.queue.onSubmittedWorkDone();
if(test&&(!e.wake||!e.aaa.fluidV2)) throw Error('Wind bake unavailable');
if(!test&&e.wake)throw Error('Wake outside trial');
if(q.get('demo')==='vortex'){
  if(!g.devils[0].demo||g.devils[0].life<=0)throw Error('Preview vortex missing');
  await h.show(3);
  if(gpu.lost||gpu.errors||!(w.whirls[7]>0))throw Error('Failed preview');
  console.log('row vortex',w.whirls[7],e.wake?.count||0);
  await window.__shot('demo');
  return {errors:gpu.errors};
}
if(tm){
  tm.maxMs=90000;
  tm.onResult=(n,t,b,r)=>tm.names.forEach((k,i)=>{
    if(r[i]&&/pass: (picture|to screen|clouds|particles air)$/.test(k))(measured[k]??=[]).push(t[i]);
  });
}
const style=document.createElement('style');
style.textContent='body > :not(#view){visibility:hidden!important}';
document.head.append(style);
h.clearBrushes();
s.dt=s.playerDt=w.dt=1/30;e.sim.setSchedule(2);s.pace=1;
e.plantReach=.36;e.treeLetGo=2;e.landDetail=.65;e.farShape=0;e.farFolk=2;e.groveReach=.35;
if(e.plants){e.plants.letGo=0;e.plants.groveR=0;}
const [x,z,yaw]=snow?[1010,2240,.6]:[1714,1543,.4];
const dx=Math.sin(yaw),dz=-Math.cos(yaw);
const put=(rise=0,speed=0,pitch=.10)=>{
  p.flying=false;p.flyBlend=0;p.onGround=true;p.fast=false;p.speed=p.airSpeed=p.altitude=0;
  h.look(x,z,yaw,pitch,7);p.yaw=yaw;c._d=7;
  if(rise){
    p.takeOff();p.y+=rise;p.altitude=rise;p.flyBlend=1;p.vy=0;p.vx=dx*speed;p.vz=dz*speed;
    p.airSpeed=p.speed=speed;c._fy=p.y;
  }
  c.update(0,0,0,p,innerWidth/innerHeight,(a,b)=>m.solidAt(a,b));
};
const advance=(n)=>{
  // Warm the local spray pool without advancing the million-cell terrain.
  if(e.wake)for(let i=0;i<n;i++){
    const off=(n-i)/30;
    p.x=x-p.vx*off;p.z=z-p.vz*off;
    e.wake.update(s.dt,p,w.wind,Math.min(1,w.rain*1300),1,s.whirls,e.sim.streams,null);
  }
  p.x=x;p.z=z;
};
async function capture(key,t) {
  e.shown=t-s.dt;w.time=t;
  w.drift[2]=w.wind[0]*t;w.drift[3]=w.wind[1]*t;
  s.workSeconds=.012;s.frameTarget=1/30;
  const shown=gpu.framesShown;
  e.frame(s);
  await dev.queue.onSubmittedWorkDone();
  for(let i=0;i<250&&gpu.framesShown===shown;i++)await new Promise(r=>setTimeout(r,12));
  if(gpu.errors||gpu.lost||gpu.framesShown===shown)throw Error('GPU failed on '+key);
  await window.__shot(key);
  console.log('row',key,JSON.stringify({draw:e.counts.draws,tris:e.counts.tris,weather:e.weatherCount,wake:e.wake?.count||0,size:[e.renderW,e.renderH]}));
}
console.log('row pack',e.aaa.hasFluidFx,e.aaa.fluidV2||false);
put();
w.wind[0]=m.meta.wind[0];w.wind[1]=m.meta.wind[1];w.rain=0;
advance(60);
await capture('calm',3);
w.rain=1/1300;advance(66);
await capture('gust',5.2);
s.whirls.set([x+dx*18,z+dz*18,6,30],0);s.whirlY[0]=m.solidAt(s.whirls[0],s.whirls[1]);
s.whirlOn[0]=snow?3:0;
advance(48);
await capture('vortex',6.8);
s.whirls.fill(0);w.rain=0;
put(1.35,24,.29);e.wake?.reset();advance(36);
await capture('skim',9);
put(200,53,.65);e.wake?.reset();advance(36);
await capture('high',11);
// Place a known set of fire, smoke and steam cards at the same coordinates
// in both builds. Native compute/draw still handles their motion and light.
put();e.wake?.reset();
const a=new Float32Array(8*120);
for(let j=0;j<120;j++){
  const side=(j%3-1)*3.4+.68*Math.cos(j*2.3),d=9+1.2*Math.sin(j*4.1);
  const x0=x+dx*d-dz*side,z0=z+dz*d+dx*side,y0=m.solidAt(x0,z0);
  const kind=8+j%3,own=(j*.61803)%1;
  a.set([x0,y0+.4+own*(kind===8?1.6:4.5),z0,kind===8?.7-.45*own:kind===9?8-5*own:4.5-3*own,.15,1.1,.4,kind+own],8*j);
}
dev.queue.writeBuffer(e.sim.particleBuf,0,a);
await capture('heat',12);
if(tm)tm.onResult=before;
for(const k in measured)measured[k]=Math.round(100*measured[k].reduce((a,b)=>a+b)/measured[k].length)/100;
console.log('row mean',JSON.stringify(measured));
return {errors:gpu.errors,measured};
