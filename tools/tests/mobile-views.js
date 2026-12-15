g.pause(true);
const {engine:e,scene:s,player:p,camera:c,map:m,gpu}=g;
const dev=gpu.device,tm=e.timer,measured={};
await dev.queue.onSubmittedWorkDone();
if(g.around.collision && !new URLSearchParams(location.search).has('bvh')){
  for(let k=0;k<100 && !g.around.collision.tiles.size;k++)await new Promise(ok=>setTimeout(ok,25));
  if(!g.around.collision.tiles.size)throw Error('missing collision tiles');
  console.log('row collision',g.around.collision.report());
}
const before=tm?.onResult;
if(tm){tm.maxMs=90000;tm.onResult=(n,t,b,r)=>{tm.names.forEach((k,i)=>{if(r[i]&&/picture|post|screen|glow|particles$|clouds$/.test(k))(measured[k]??=[]).push(t[i])})}}
const [x,z]=m.meta.start;
const sty=document.createElement('style');sty.textContent='body > :not(#view){visibility:hidden!important}';document.head.append(sty);
h.clearBrushes();e.setResolution(0);
s.dt=s.playerDt=1/30;s.world.dt=1/30;e.shown=1;e.sim.setSchedule(2);
for(const [k,yaw,pitch,d] of [['ground',.3,.44,4.25],['hill',-.3,.13,6.4]]){
 h.look(x,z,yaw,pitch,d);p.yaw=yaw;c._d=d;c.update(0,0,0,p,2,(a,b)=>m.solidAt(a,b));
 if(new URLSearchParams(location.search).has('demoFx')) {p.flying=true;p.flyBlend=1;p.airSpeed=p.speed=65;p.fast=true;p.onGround=false;p.y+=2;p.vz=-60;c._fy+=2;c.update(0,0,0,p,2,(a,b)=>m.solidAt(a,b));s.world.rain=1;}
 const shown=gpu.framesShown;s.world.time+=s.dt;e.frame(s);await dev.queue.onSubmittedWorkDone();
 for(let i=0;i<200 && gpu.framesShown===shown;i++)await new Promise(r=>setTimeout(r,15));
 if(gpu.errors||gpu.lost||gpu.framesShown===shown||document.getElementById('message').style.display==='flex')throw Error('Frame failed');
 await window.__shot(k);console.log('row '+k,JSON.stringify([e.counts.draws,e.counts.tris,e.renderW,e.renderH]));
}
if(tm)tm.onResult=before;
for(const k of Object.keys(measured))measured[k]=Math.round(measured[k].reduce((a,b)=>a+b,0)/measured[k].length*100)/100;
console.log('row mean',JSON.stringify(measured));
return {errors:gpu.errors,measured};
