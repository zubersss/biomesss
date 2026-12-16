// Show the same charged sun at arm's length and across the frozen river.
g.pause(true);
const {engine:e,world:w,scene:s,camera:c,powers,gpu}=g;
const tm=e.timer,counts={};
const hide=document.createElement('style');
hide.textContent='body > :not(#view){visibility:hidden!important}';document.head.append(hide);
await gpu.device.queue.onSubmittedWorkDone();
const a=.6;
h.look(1010,2240,a,.1,6.5);h.clearBrushes();
w.dt=s.dt=s.playerDt=1/30;w.time=2;e.sim.setSchedule(2);
if(tm){
  tm.maxMs=90000;tm.onResult=(n,t,b,r)=>tm.names.forEach((k,i)=>{
    if(r[i]&&/pass: picture|pass: to screen|pass: particles air/.test(k))(counts[k]??=[]).push(t[i]);
  });
}
if(location.search.includes('expectArc')&&!e.aaa.corona)throw Error('Missing corona bake');
async function picture(key,d,t){
  const l=powers.light;
  l.place(g.map,c.x+c.dx*d+Math.cos(a)*d*.15,c.z+c.dz*d+Math.sin(a)*d*.15,15,.95);
  l.y=c.y+c.dy*d+.08*d;l.time=t;l.trace(g.map);
  const n=gpu.framesShown;
  e.shown=t-s.dt;e.frame(s);
  await gpu.device.queue.onSubmittedWorkDone();
  for(let i=0;i<250&&gpu.framesShown===n;i++)await new Promise(r=>setTimeout(r,12));
  if(gpu.errors||gpu.lost||gpu.framesShown===n)throw Error('GPU failed on '+key);
  console.log('row',key,t,d,!!e.aaa.corona,e.counts.draws,e.counts.tris);
  await window.__shot(key);
}
await picture('near',2.45,2.414);
await picture('turn',2.45,2.83);
await picture('far',9,3.20);
console.log('row stages',JSON.stringify(counts));
return {errors:gpu.errors};
