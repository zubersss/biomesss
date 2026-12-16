// Compare the snow valley and the same grove at several altitudes.
// node tools/phys.cjs tools/tests/pine-flight.js --url "?place=snow&pine=1&res=2&nogov&nostream&unroll=0" --out shots/pine.png --w 640 --h 320 --dpr 1.5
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
if(tm){tm.maxMs=90000;tm.onResult=(n,t,b,r)=>{tm.names.forEach((k,i)=>{if(r[i]&&/sand and snow|picture|post|screen|glow|particles$|clouds$/.test(k))(measured[k]??=[]).push(t[i])})}}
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
const pine=e.plants.kinds.find(k=>k.name==='pine');
console.log('row pine',pine.indexCount/3,pine.far.indexCount/3,e.aaa.groundPack, e.aaa.pine?'matched':'standard');
if(opt.get('pine')==='1' && !e.aaa.pine)throw Error('pine not loaded');
if(opt.get('at')==='canopy'){
  const height=p.y-m.solidAt(p.x,p.z);
  console.log('row spawn',height,p.flying,c.pitch);
  if(!p.flying||Math.abs(height-200)>3)throw Error('expected 200 m hover');
}
if(e.aaa.pine && e.aaa.pine.canopy!==(opt.get('canopy')!=='0'))throw Error('wrong pack');
const views=[
 ['valley',1392,1716,.72,.04,6.2,0],
 ['grove',1010,2240,.6,.05,6.2,0],
 ['near',1010,2240,.6,-.17,5,0],
 ['rise',1010,2240,.6,.31,8,22],
 ['tops',1010,2240,.6,.75,8,76],
 ['lookout',1010,2240,.6,.61,8,200],
 ['down',1010,2240,.6,1.28,8,200],
 ['high',1010,2240,.6,.47,8,300]
];
for(const [k,x,z,yaw,pitch,d,rise] of views){
 p.flying=false;p.flyBlend=0;p.onGround=true;
 h.look(x,z,yaw,pitch,d);p.yaw=yaw;c._d=d;c.update(0,0,0,p,2,(a,b)=>m.solidAt(a,b));
 if(rise){p.flying=true;p.flyBlend=1;p.airSpeed=p.speed=0;p.fast=false;p.onGround=false;p.y+=rise;p.vz=0;c._fy+=rise;c.update(0,0,0,p,2,(a,b)=>m.solidAt(a,b));}
 const shown=gpu.framesShown;s.world.time+=s.dt;e.frame(s);await dev.queue.onSubmittedWorkDone();
 for(let i=0;i<200 && gpu.framesShown===shown;i++)await new Promise(r=>setTimeout(r,15));
 if(gpu.errors||gpu.lost||gpu.framesShown===shown||document.getElementById('message').style.display==='flex')throw Error('Frame failed');
 await window.__shot(k);console.log('row trees',k,e.plants.farTrees,e.plants._nSolidRuns,e.plants._nCutRuns);console.log('row '+k,JSON.stringify([e.counts.draws,e.counts.tris,e.renderW,e.renderH]));
}
if(tm)tm.onResult=before;
for(const k of Object.keys(measured))measured[k]=Math.round(measured[k].reduce((a,b)=>a+b,0)/measured[k].length*100)/100;
console.log('row mean',JSON.stringify(measured));
return {errors:gpu.errors,measured};
