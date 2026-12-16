// Position the test eye above a shared terrain vertex, using the actual
// GPU height sample. Do not change the collision floor during play.
g.pause(true);
const {camera:c,map:m,scene:s,player:p,gpu,engine:e,world:w}=g;
const dev=gpu.device;
const t=document.createElement('style');
t.textContent='body > :not(#view){visibility:hidden!important}';document.head.append(t);
h.clearBrushes();
const x=m.meta.id==='snow'?1008:(location.search.includes("sunlit")?1764:1728),z=m.meta.id==='snow'?2208:(location.search.includes("sunlit")?1572:1536);
h.look(x+6,z+6,0,1.25,5);
if (!e.aaa.micro && !new URLSearchParams(location.search).has('relief'))throw Error('Missing terrain relief');
const field=await h.read('H'),j=x/m.cell,k=z/m.cell,n=m.n;
const y=(field[j+k*n]+field[j-1+k*n]+field[j+(k-1)*n]+field[j-1+(k-1)*n])*.25;
if(Math.abs(await e.sim.vertexHeight(j,k)-y)>.0001)throw Error('Macro height mismatch');
const results={};
const tm=e.timer, prev=tm?.onResult;
if(tm){
  tm.maxMs=90000;tm.onResult=(n,t,b,r)=>tm.names.forEach((k,i)=>{
    if(r[i]&&/pass: picture$/.test(k))(results[k]??=[]).push(t[i]);});
}
s.dt=s.playerDt=w.dt=1/30;
e.sim.setSchedule(2);e.landDetail=.65;
async function micro(d,key,pitch){
  c.inspectGround(x,y,z,d,pitch,innerWidth/innerHeight);
  const num=gpu.framesShown;
  e.shown=3-s.dt;w.time=3;
  e.frame(s);await dev.queue.onSubmittedWorkDone();
  for(let i=0;i<250&&gpu.framesShown===num;i++)await new Promise(r=>setTimeout(r,12));
  if(gpu.lost||gpu.errors||gpu.framesShown===num)throw Error('view failed');
  await window.__shot(key);console.log('row',key,d,x,z,y,e.counts.draws,e.counts.tris,e.aaa.groundPack);
}
await micro(1.62,'walk',.65);
await micro(.25,'near',.88);
await micro(.0254,'inch',1.25);
if(tm)tm.onResult=prev;
console.log('row timing',JSON.stringify(results));
return {errors:gpu.errors,results};
