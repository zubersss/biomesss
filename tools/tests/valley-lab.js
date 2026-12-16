// Compare &dawn=1 on the same device before/after the valley bake.
// An actual wind-grid readback. This runs only in the headless lab.
g.pause(true);
const {engine:e,player:p,scene:s,gpu,world:w,map:m,camera:c}=g;
const timer=e.timer, times={},initial=timer?.onResult;
if(timer){
  timer.maxMs=90000;
  timer.onResult=(n,t,b,r)=>timer.names.forEach((k,i)=>{
    if(r[i]&&/pass: picture|sim: wind$|sim: particles$/.test(k))(times[k]??=[]).push(t[i]);
  });
}
const params=new URLSearchParams(location.search);
const actual=!!e.aaa.valley;
if(params.has('expectWind')&&!actual)throw Error('missing flight data');
if(params.get('flow')==='0'&&actual)throw Error('airflow flag failed');
const n=e.sim.fields.wind.n, cell=m.size/n;
const x=84.5*cell,z=186.5*cell;
const at=(186*n+84)*4;
h.clearBrushes();h.look(x,z,.6,.20,7);
w.time=2;w.dt=s.dt=s.playerDt=1/30;
e.sim.setSchedule(2);w.rain=0;w.sky.squall=0;
const wind=async (label,nsteps)=>{
  await h.run(nsteps);
  const v=await h.read('wind');
  if(!v.every(Number.isFinite)||gpu.errors||gpu.lost)throw Error('wind failed '+label);
  let total=0;
  for(let k=0;k<v.length;k+=4)total+=Math.hypot(v[k],v[k+1]);
  console.log('row',label,total/(n*n),JSON.stringify([...v.slice(at,at+4)]));
  return v[at+3];
};
const low=await wind('calm',4);
g.powers.light.place(m,x,z,20,.92);
const high=await wind('warm',5);
if(actual&&Math.abs(high-low)>.45)throw Error('Light disturbed the wind');
p.takeOff();p.y+=1.5;p.altitude=1.5;p.flyBlend=1;p.vy=0;p.vx=23;p.vz=-28;
p.airSpeed=p.speed=36;
w.rain=1/1300;w.sky.squall=1;
c._fy=p.y;c.update(0,0,0,p,innerWidth/innerHeight,(a,b)=>m.solidAt(a,b));
await wind('squall',5);
for(let j=0;j<19;j++)e.wake?.update(s.dt,p,w.wind,1,1,s.whirls,e.sim.streams,null,1);
await h.show(2);
await window.__shot('squall');
console.log('row solver',actual,e.wake?.count,e.counts.tris);
if(timer)timer.onResult=initial;
for(const k in times)times[k]=Math.round(100*times[k].reduce((a,b)=>a+b)/times[k].length)/100;
console.log('row mean',JSON.stringify(times));
return {errors:gpu.errors,times};
