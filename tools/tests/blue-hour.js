// Dusk in the tropical clearing, the light in flight and a turn under the clouds.
// The camera and tick indices match across variants. The last shots use only sky.
g.pause(true);
const {engine:e,player:p,world:w,camera:c,scene:s,map:m,gpu,powers}=g,dev=gpu.device;
await dev.queue.onSubmittedWorkDone();
const hide=document.createElement('style');
hide.textContent='body > :not(#view){visibility:hidden!important}';document.head.append(hide);
const tm=e.timer,times={},old=tm?.onResult;
if(tm){
  tm.maxMs=90000;
  tm.onResult=(n,t,b,r)=>tm.names.forEach((k,i)=>{
    if(r[i]&&/pass: picture|pass: clouds|pass: cloud history/.test(k))(times[k]??=[]).push(Math.round(t[i]));
  });
}
const yaw=Math.atan2(s.sky.sunDir[0],-s.sky.sunDir[2]), step=1/30;
w.dt=s.dt=s.playerDt=step;w.time=4;e.sim.setSchedule(2);
h.clearBrushes();
h.look(1536,1536,.6,.35,8);
p.takeOff();p.y+=33;p.altitude=33;p.flyBlend=1;c._fy=p.y;
c.update(0,0,0,p,innerWidth/innerHeight,(x,z)=>m.solidAt(x,z));
async function render(key){
  if(!s.sky.fog.every(Number.isFinite))throw Error('invalid fog');
  const n=gpu.framesShown;e.frame(s);await dev.queue.onSubmittedWorkDone();
  for(let i=0;i<250&&gpu.framesShown===n;i++)await new Promise(r=>setTimeout(r,12));
  if(gpu.lost||gpu.errors||n===gpu.framesShown)throw Error('render '+key);
  if(key){console.log('row',key,e.counts.draws,e.counts.tris,e.marchW,e.marchH);await window.__shot(key);}
}
const q=new URLSearchParams(location.search);
if(!q.has('skyonly')){
  await render('clearing');
  powers.light.place(m,p.x+Math.sin(.6)*38,p.z-Math.cos(.6)*38,50,.95);
  await render('lamp');
  powers.light.reset();
}
Object.assign(e.parts,{terrain:false,figure:false,plants:false,folk:false,particles:false,sim:false});
h.look(1536,1536,yaw,-.32,8);
p.y+=40;c._fy=p.y;
let previous, sum=0,count=0,bad=0;
for(let i=0;i<26;i++){
  c.yaw=yaw+Math.max(0,i-15)*.041;
  c.update(0,0,0,p,innerWidth/innerHeight,(x,z)=>m.solidAt(x,z));
  await render(i===15?'sky':i===25?'turn':'');
  if(i<7||i>15)continue;
  const d=await e.cloudProbe();
  if(previous&&d){
    for(let j=0;j<d.lum.length;j++){
      const a=Math.abs(d.lum[j]-previous.lum[j]);
      sum+=a;count++;if(a>.055)bad++;
    }
  }
  previous=d;
}
if(tm)tm.onResult=old;
console.log('row still',sum/count,'outliers',bad/count);
console.log('row stages',JSON.stringify(times));
return {errors:gpu.errors};
