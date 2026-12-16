// Compare the phone render paths at fixed 1160 simulation and foliage
// levels. Covers the first frames of a storm. For sustained all-power load,
// use the full Costs run on hardware.
// node tools/phys.cjs tools/tests/phone-pace.js --url "?place=prairie&nogov&nostream&unroll=0&pace=1" --out shots/pace.png --w 640 --h 320 --dpr 1.5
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
h.clearBrushes();
s.dt=s.playerDt=1/30;s.world.dt=1/30;e.shown=1;e.sim.setSchedule(2);
e.plantReach=.36;e.treeLetGo=2;e.landDetail=.65;e.farShape=0;e.farFolk=2;e.groveReach=.35;
// Apply those levels immediately instead of inheriting a different half-
// finished transition from each preset's loading screen.
if(e.plants){e.plants.letGo=0;e.plants.groveR=0;}
const opt=new URLSearchParams(location.search);
if(m.meta.id!==opt.get('place'))throw Error('Unexpected biome '+m.meta.id);
console.log('row settings',e.resLevel,e.cloudQuality,e.halfW,e.halfH);
const views=[['ground',.06,.13,5.8],['flight',.98,.29,7.6],['high',.6,.47,8],['storm',.06,.13,5.8]];
for(const [k,yaw,pitch,d] of views){
 if(opt.has('quick') && k!=='ground'&&k!=='high')continue;
 p.flying=false;p.flyBlend=0;p.onGround=true;
 h.look(x,z,yaw,pitch,d);p.yaw=yaw;c._d=d;c.update(0,0,0,p,2,(a,b)=>m.solidAt(a,b));
 if(k==='flight'||k==='high') {const rise=k==='high'?300:18;p.flying=true;p.flyBlend=1;p.airSpeed=p.speed=0;p.fast=false;p.onGround=false;p.y+=rise;p.vz=0;c._fy+=rise;c.update(0,0,0,p,2,(a,b)=>m.solidAt(a,b));}
 if(k==='storm'){
   const input={sel:5,area:1,cast:{down:true,pressed:true,released:false,heldMs:0,dx:0,dy:0,mag:1,peak:1}};
   const aim={x:x+3,y:m.solidAt(x+3,z-60),z:z-60};
   g.powers.update(1/30,input,p,aim,yaw,m.size);
   Object.assign(input.cast,{pressed:false,heldMs:5100});
   g.powers.update(1/30,input,p,aim,yaw,m.size);
   Object.assign(input.cast,{down:false,released:true});
   g.powers.update(1/30,input,p,aim,yaw,m.size);
   await h.run(5);s.world.rain=1;
   console.log('row storm strength',g.powers.storms[3]);
 }
 const shown=gpu.framesShown;s.world.time+=s.dt;e.frame(s);await dev.queue.onSubmittedWorkDone();
 for(let i=0;i<200 && gpu.framesShown===shown;i++)await new Promise(r=>setTimeout(r,15));
 if(gpu.errors||gpu.lost||gpu.framesShown===shown||document.getElementById('message').style.display==='flex')throw Error('Frame failed');
 await window.__shot(k);console.log('row dims',e.cw,e.ch);console.log('row '+k,JSON.stringify([e.counts.draws,e.counts.tris,e.renderW,e.renderH]));
}
if(tm)tm.onResult=before;
for(const k of Object.keys(measured))measured[k]=Math.round(measured[k].reduce((a,b)=>a+b,0)/measured[k].length*100)/100;
console.log('row mean',JSON.stringify(measured));
return {errors:gpu.errors,measured};
