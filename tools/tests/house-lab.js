// Compare the same village atlas and a pair of clipped halves at fixed
// magnification. Only the centres passed to the range sorter move.
g.pause(true);
const {engine:e,map:m,camera:c,player:p,scene:s,gpu}=g,F=e.folk,dev=gpu.device;
await dev.queue.onSubmittedWorkDone();
const hide=document.createElement('style');
hide.textContent='body > :not(#view){visibility:hidden!important}';document.head.append(hide);
const X=1536,Z=1536,Y=.5,sn=Math.sin(Y),cs=Math.cos(Y);
const tm=e.timer,times={},old=tm?.onResult;
if(tm){
  tm.maxMs=90000;
  tm.onResult=(n,t,b,r)=>tm.names.forEach((k,i)=>{
    if(r[i]&&/pass: picture|pass: to screen/.test(k))(times[k]??=[]).push(Math.round(t[i]));
  });
}
s.dt=s.playerDt=s.world.dt=1/30;
F.hold=true;
if(F.sword)F.sword.warm=0;
F.nCreatures=F.nShots=F.nCuts=F.nCutShots=0;
Object.assign(e.parts,{figure:false,plants:false,sim:false,particles:false});
h.look(X,Z,Y,.265,16);
Object.assign(c,{_fx:X-.55*cs,_fz:Z-.55*sn,_fy:p.y,_d:16,fly:0});
c.update(0,0,0,p,innerWidth/innerHeight,(x,z)=>m.solidAt(x,z));
let offset=0;
for(const cache of [F.homeRows,F.homeCutRows]){
  if(!cache)continue;
  const sort=cache.sort;
  cache.sort=function(rows,count,x,y,z){return sort.call(this,rows,count,x,y+offset,z);};
}
const modern=new URLSearchParams(location.search).get('lab')==='new';
if(!F.homeRows||(modern&&F.homeRows.levels!==3))throw Error('building details missing');
const H=F.houses,C=F.cutHouses;
for(let j=0;j<3;j++){
  const x=X+(j-1)*9*cs,z=Z+(j-1)*9*sn;
  const a=[x,m.solidAt(x,z),z,Y+Math.PI-.29,7,5.5,2.8,[1,2,3][j],.16+j*.29,0,0,0,0,0,1.5,0];
  H.set(a,16*j);
  for(let k=0;k<2;k++){
    const b=(2*j+k)*24;
    C.set(a,b);
    C.set([k?-1:1,0,0,0,0,0,0,0],b+16);
  }
}
for(const key of ['close','joined','split','middle','far']){
  offset=key==='middle'?185:key==='far'?420:0;
  const cut=key==='split'||key==='joined';
  if(key==='split')for(let i=0;i<6;i++)C[24*i]+=(i%2?-.72:.72);
  F.nHouses=cut?0:3;F.nCutHouses=cut?6:0;
  const frame=gpu.framesShown;
  e.frame(s);await dev.queue.onSubmittedWorkDone();
  for(let i=0;i<200&&gpu.framesShown===frame;i++)await new Promise(r=>setTimeout(r,15));
  if(gpu.framesShown===frame||gpu.errors||gpu.lost)throw Error('lost '+key);
  if(modern){
    const rows=cut?F.homeCutRows:F.homeRows;
    const count=cut?6:3;
    const tier=offset>339?2:offset>132?1:0;
    for(let j=0;j<count;j++){
      const slot=rows.slot[j];
      if(slot<=5*tier||slot>5*tier+5)throw Error('wrong style or tier '+key+' '+slot);
    }
  }
  console.log('row',key,e.counts.draws,e.counts.tris,F.stats.idxVerts);
  await window.__shot(key);
}
if(tm)tm.onResult=old;
console.log('row stages',JSON.stringify(times));
return {errors:gpu.errors};
