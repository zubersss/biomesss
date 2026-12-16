// Controlled snow / ice test at the same frozen river as the Light demo.
// Centres a charged light over a real cell. No artificial snow or water.
g.pause(true);
const {engine:e,map:m,powers,scene:s,world:w,gpu}=g;
e.sim.setSchedule(2);h.clearBrushes();
const n=m.n,X=1010,Z=2240,x=(X/m.cell|0)+.5,z=(Z/m.cell|0)+.5;
const j=(z|0)*n+(x|0),time={};
const tm=e.timer,prev=tm?.onResult;
if(tm){
  tm.maxMs=90000;
  tm.onResult=(n,t,b,r)=>tm.names.forEach((k,i)=>{
    if(r[i]&&/ground state|pass: picture|water depth|sim: wind$/.test(k))(time[k]??=[]).push(t[i]);
  });
}
w.dt=s.dt=s.playerDt=1/30;
h.look(X,Z,.6,.46,6);
async function check(label){
  const L=await h.read('L'),S=await h.read('S'),D=await h.read('D'),V=await h.read('V');
  const stats={near:S[4*j+1],far:S[4*(j+12)+1],snow:L[4*j+1],ice:V[4*j+2],water:D[j],fire:S[4*j+3]};
  if(!Object.values(stats).every(Number.isFinite)||gpu.lost||gpu.errors)throw Error('bad surface');
  console.log('row',label,JSON.stringify(stats));return stats;
}
await h.run(4);
const before=await check('before');
powers.light.place(m,x*m.cell,z*m.cell,18,1);
await h.run(72);
const lit=await check('lit');
if(before.ice<.02||powers.light.power<1)throw Error('need frozen cell under active Light');
function untouched(s){
  if(Math.abs(s.near-before.near)>.5||s.fire!==0||s.water>before.water+.001||
     s.ice<before.ice-.001||s.snow<before.snow-.001)throw Error('Light changed frozen cell');
}
untouched(lit);
await h.shot('lit');
powers.light.reset();
await h.run(20);
untouched(await check('clear'));
await h.shot('ice');
if(tm)tm.onResult=prev;
for(const k in time)time[k]=Math.round(100*time[k].reduce((a,b)=>a+b)/time[k].length)/100;
console.log('row timing',JSON.stringify(time));
return {errors:gpu.errors,time};
