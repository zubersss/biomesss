// Fixed real gameplay poses, optional demo with the touch controls visible.
g.pause(true);
const {engine:e,scene:s,player:p,camera:c,map:m,gpu,world:w}=g,dev=gpu.device;
const q=new URLSearchParams(location.search),test=q.get('dawn')==='1',snow=m.meta.id==='snow';
const tm=e.timer,measured={},before=tm?.onResult;
await dev.queue.onSubmittedWorkDone();

if(test&&(!e.aaa.radiance||!g.touch.elLight)) throw Error('Dawn pack missing');
if(q.get('demo')==='light'){
  await h.show(3);
  console.log('row demo',g.touch.sel,g.powers.light?.power);
  if(g.touch.sel!==11||!(g.powers.light?.power>0))throw Error('Light preview failed');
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
const [x,z,yaw]=snow?[1010,2240,.6]:[m.meta.start[0],m.meta.start[1],m.meta.startYaw||0];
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

await capture('ground',3);
function lamp(){
  if(!test)return;
  const t=g.touch, a={x:x+dx*4-dz*1.8,z:z+dz*4+dx*1.8,hit:true};
  a.y=m.solidAt(a.x,a.z);
  t.setSel(11);
  for(let j=0;j<=46;j++){
    Object.assign(t.cast,{pressed:j===0,down:j<46,released:j===46,heldMs:j*33});
    g.powers.update(1/30,t,p,a,yaw,m.size,c);
  }
  Object.assign(t.cast,{released:false,heldMs:0});
  if(g.powers.active!==-1||!(g.powers.light.power>0))throw Error('Cast failed');
}
lamp();
await capture('lamp',4);
g.powers.light?.reset();g.touch.setSel(0);
put(200,0,.68);
await capture('canopy',7);
put(300,0,.81);
await capture('high',9);
put();w.rain=1/1300;
await capture('storm',12);
if(tm)tm.onResult=before;
for(const k in measured)measured[k]=Math.round(100*measured[k].reduce((a,b)=>a+b)/measured[k].length)/100;
console.log('row mean',JSON.stringify(measured));
return {errors:gpu.errors,measured};
