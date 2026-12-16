// Prove the actual Light pad can take a world to dusk and back. Skip
// the intervening draws, keeping the same five-second daylight motion.
g.pause(true);
const {engine:e,scene:s,gpu,touch:t,world:w,powers}=g;
await gpu.device.queue.onSubmittedWorkDone();
const d=s.daylight;
if(!d||!t.elLight||d.target!==0)throw Error('open Dawn at midday');
const path=new URLSearchParams(location.search).get('sunpath')!=='0';
if((e.aaa.bakeSun[3]===3)!==path)throw Error('unexpected sun path');
const tm=e.timer,times={},old=tm?.onResult;
if(tm){
  tm.maxMs=90000;
  tm.onResult=(n,t,b,r)=>tm.names.forEach((s,i)=>{
    if(r[i]&&/pass: picture|far light|pass: to screen/.test(s))(times[s]??=[]).push(t[i]);
  });
}
const hide=document.createElement('style');
hide.textContent='body > :not(#view){visibility:hidden!important}';document.head.append(hide);
h.look(1010,2240,.6,.074,7);
w.dt=s.dt=s.playerDt=1/30;
t.setSel(11);
// A previous readback can reach the screen after pausing. Count a step
// only when the input was consumed and that frame is ready to capture.
async function step(){
  const at=powers._padT;
  g.pause(false);
  const until=performance.now()+90000;
  while(powers._padT===at && performance.now()<until)await new Promise(r=>setTimeout(r,10));
  g.pause(true);
  await gpu.device.queue.onSubmittedWorkDone();
  while(gpu.readback?.busy && performance.now()<until)await new Promise(r=>setTimeout(r,20));
  if(powers._padT===at||gpu.readback?.busy)throw Error('frame did not finish');
}
async function tap(){
  Object.assign(t.cast,{pressed:true,released:true,down:false,heldMs:55,hasDir:false,cancelled:false});
  await step();
  if(t.cast.pressed||t.cast.released)throw Error('tap was not consumed');
  console.log('row tap',powers._padT,powers._tapAt,powers.light.change,d.target);
}
async function pose(name){
  powers.light.reset();
  await step();
  console.log('row',name,d.target,d.value,w.sunDir[1],e.counts.tris);
  if(gpu.lost||gpu.errors)throw Error('failed '+name);
  await window.__shot(name);
}
await pose('day');
const high=w.sunDir[1];
await tap();
if(d.target!==0)throw Error('one tap changed daytime');
await tap();
if(d.target!==1)throw Error('double tap missed');
d.update(2.28);
await pose('warm');
if(!(w.sunDir[1]>.075&&w.sunDir[1]<high))throw Error('angle');
d.update(3);
await pose('dusk');
if(Math.abs(w.sunDir[1]-Math.sin(.075))>.0001)throw Error('dusk');
await tap();await tap();
if(d.blue){
  if(d.target!==2)throw Error('night missed');
  d.update(5);await pose('night');
  if(Math.abs(w.sunDir[1]-Math.sin(.355))>.0001)throw Error('moon');
  await tap();await tap();
  d.update(5);
}
if(d.target!==0)throw Error('did not restore the day');
d.update(5);
if(Math.abs(w.sunDir[1]-high)>.0001)throw Error('angle changed');
if(tm)tm.onResult=old;
for(const k in times)times[k]=Math.round(100*times[k].reduce((a,b)=>a+b)/times[k].length)/100;
console.log('row mean',JSON.stringify(times));
return {errors:gpu.errors,times};
