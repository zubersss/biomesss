// Verify the actual startup pose, flight response, map data and visible image.
g.pause(true);
const {player:p,engine:e,world:w,map:m,gpu}=g;
if(!p.flying || Math.abs(p.altitude-300)>6 || !e.aaa.valley)throw Error('missing valley preview');
const k=e.aaa.valley,a=k.pilot;
const v={windX:0,windZ:0};
const tm=e.timer,rows={};
if(tm){
  tm.maxMs=90000;
  tm.onResult=(n,t,b,r)=>tm.names.forEach((s,i)=>{
    if(r[i]&&/pass: picture|sim: wind$|pass: clouds/.test(s))(rows[s]??=[]).push(t[i]);
  });
}
await h.show(2);
await window.__shot('flight');
k.flight(p,v,w,e.worldPos);
console.log('row',m.meta.id,p.altitude,JSON.stringify([...a]),JSON.stringify(v),e.counts.draws,e.counts.tris);
if(!a.every(Number.isFinite)||!a.some(Boolean)||gpu.lost||gpu.errors)throw Error('invalid flow');
console.log('row cost',JSON.stringify(rows));
return {errors:gpu.errors};
