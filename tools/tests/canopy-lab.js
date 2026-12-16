// Hold the phone's lower plant tier at five matched tropical flight heights.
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

const [x,z]=m.meta.start, yaw=m.meta.startYaw||0;
const trees=e.plants.kinds.filter(k=>k.reach>1000);
if(opt.has('checkleaves')){
 if(m.meta.id==='jungle'&&!e.aaa.understorey)throw Error('missing frond atlas');
 if(trees.some(t=>['kapok','broadleaf','birch','oak','thorn'].includes(t.name)&&!t.far?.cutoutCount))throw Error('missing middle leaves');
}
console.log('row levels',JSON.stringify(trees.map(t=>[t.name,t.indexCount/3,t.far?.indexCount/3,t.far?.cutoutCount/3])),e.aaa.hasImpostors,e.aaa.forestLight,e.aaa.folVer);
let cx=x,cz=z,densest=-1;
const n=m.n;
for(let j=230;j<n-230;j+=22)for(let i=230;i<n-230;i+=22){
 let d=0;
 for(let v=j-12;v<j+12;v+=2)for(let u=i-12;u<i+12;u+=2)d+=m.soil[(v*n+u)*4+3];
 if(d>densest){densest=d;cx=i*m.cell;cz=j*m.cell;}
}
console.log('row location',x,z,yaw,cx,cz);
const views=[['home',x,z,yaw,.47,8,54],['crown',cx,cz,.7,.68,8,83],['mid',cx,cz,.7,1.22,8,200],['high',x,z,yaw,.81,8,300],['above',cx,cz,.7,1.24,8,300]];
for(const [k,x,z,yaw,pitch,d,rise] of views){
 p.flying=false;p.flyBlend=0;p.onGround=true;
 h.look(x,z,yaw,pitch,d);p.yaw=yaw;c._d=d;c.update(0,0,0,p,innerWidth/innerHeight,(a,b)=>m.solidAt(a,b));
 if(rise){p.flying=true;p.flyBlend=1;p.airSpeed=p.speed=0;p.fast=false;p.onGround=false;p.y+=rise;p.altitude=rise;p.vz=0;c._fy+=rise;c.update(0,0,0,p,innerWidth/innerHeight,(a,b)=>m.solidAt(a,b));}
 const shown=gpu.framesShown;s.world.time+=s.dt;e.frame(s);await dev.queue.onSubmittedWorkDone();
 for(let i=0;i<200 && gpu.framesShown===shown;i++)await new Promise(r=>setTimeout(r,15));
 if(gpu.errors||gpu.lost||gpu.framesShown===shown||document.getElementById('message').style.display==='flex')throw Error('Frame failed');
 await window.__shot(k);console.log('row trees',k,e.plants.farTrees,e.plants._nSolidRuns,e.plants._nCutRuns);console.log('row '+k,JSON.stringify([e.counts.draws,e.counts.tris,e.renderW,e.renderH]));
}
if(tm)tm.onResult=before;
for(const k of Object.keys(measured))measured[k]=Math.round(measured[k].reduce((a,b)=>a+b,0)/measured[k].length*100)/100;
console.log('row mean',JSON.stringify(measured));
return {errors:gpu.errors,measured};
