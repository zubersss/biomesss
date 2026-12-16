// Let the real particle kernel populate the scene. No seeded particles.
// Freeze just the other simulation fields to make a matched comparison.
g.pause(true);
const {engine:e,world:w,camera:c,scene:s,map:m,gpu}=g,d=gpu.device,sim=e.sim;
await d.queue.onSubmittedWorkDone();
const hide=document.createElement('style');
hide.textContent='body > :not(#view){visibility:hidden!important}';document.head.append(hide);
const stage=sim.stages.find(st=>st.name==='particles');
w.dt=s.dt=s.playerDt=1/30;
const X=1536,Z=1511,Y=m.solidAt(X,Z);
const sample=d.createBuffer({size:32*sim.particleCount,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
const tm=e.timer,time={};
if(tm){
  tm.maxMs=90000;
  tm.onResult=(n,t,b,r)=>tm.names.forEach((k,i)=>{
    if(r[i]&&/pass: picture|pass: particles/.test(k))(time[k]??=[]).push(Math.round(t[i]));
  });
}
for(const name of ['whirl','gather']){
  h.clearBrushes();w.time=0;w.whirls.fill(0);
  const wh=name==='whirl';
  h.look(X,Z+25,0,wh?-.10:.12,8);
  g.player.flying=true;g.player.flyBlend=1;g.player.onGround=false;
  g.player.y+=7;g.player.altitude=7;c._fy=g.player.y;
  c.update(0,0,0,g.player,innerWidth/innerHeight,(x,z)=>m.solidAt(x,z));
  Object.assign(w.cam,{x:c.x,y:c.y,z:c.z,dx:c.dx,dy:c.dy,dz:c.dz});
  if(wh){w.whirls.set([X,Z,15,38]);s.whirlY[0]=Y;s.whirlOn[0]=4;}
  h.brush(0,{kind:wh?1:4,x:X,z:Z,y:Y,r:15,s:wh?38:32,mode:wh?1:2});
  d.queue.writeBuffer(sim.particleBuf,0,new Float32Array(sim.maxParticles*8));
  const start=performance.now();
  const steps=sim.steps;
  for(let i=0;i<54;i++){
    w.time+=w.dt;sim.steps=steps+i;sim.writeUniforms(w);
    const enc=d.createCommandEncoder();enc.clearBuffer(sim.censusBuf);
    const pass=enc.beginComputePass();
    pass.setBindGroup(0,sim.bgU);pass.setPipeline(stage.pipeline);
    pass.setBindGroup(1,stage.groups[steps%stage.groups.length]);
    pass.dispatchWorkgroups(Math.ceil(sim.particleCount/64));pass.end();
    if(i===53)enc.copyBufferToBuffer(sim.particleBuf,0,sample,0,32*sim.particleCount);
    d.queue.submit([enc.finish()]);
  }
  sim.steps=steps;
  await sample.mapAsync(GPUMapMode.READ);
  const data=new Float32Array(sample.getMappedRange());
  let low=0,high=0,spin=0;
  for(let i=0;i<data.length;i+=8){
    if(data[i+3]<=0)continue;
    const x=data[i]-X,z=data[i+2]-Z,r=Math.hypot(x,z),h=data[i+1]-Y;
    if(r>15||h<.15||h>42)continue;
    if(h>4)high++;else low++;
    if(x*data[i+6]-z*data[i+4]>r*4)spin++;
  }
  sample.unmap();
  console.log('row',name,{low,high,spin},JSON.stringify([low,high,spin,sim.particleCount,Math.round(performance.now()-start)]));
  if(!high||!spin||gpu.lost||gpu.errors)throw Error('missing particle motion');
  const shown=gpu.framesShown;
  e.parts.sim=true;e.shown=w.time;e.frame(s);await d.queue.onSubmittedWorkDone();
  for(let i=0;i<300&&gpu.framesShown===shown;i++)await new Promise(r=>setTimeout(r,15));
  if(gpu.errors||gpu.lost||gpu.framesShown===shown)throw Error('no frame');
  await window.__shot(name);
}
sample.destroy();
console.log('row drawn',JSON.stringify(time));
return {errors:gpu.errors};
