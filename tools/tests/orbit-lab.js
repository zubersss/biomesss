// Controlled particle transport test. Keep the simulated ground fixed
// and use the production WebGPU particle pipeline and uniforms. Compare
// signed rotations, height, release and drift with identical initial data.
g.pause(true);
const {engine:e,map:m,world:w,scene:s,gpu,player:p,camera:c}=g,sim=e.sim,d=gpu.device;
await d.queue.onSubmittedWorkDone();
const X=1536,Z=1517,base=m.solidAt(X,Z),N=384,steps=90;
h.clearBrushes();h.look(X,Z+18,0,-.18,8);
Object.assign(w.cam,{x:X,y:base+5,z:Z+18,dx:0,dy:.17,dz:-.98});
w.dt=s.dt=s.playerDt=1/30;w.time=3;w.wind=[.2,.1];w.gust=0;
const stage=sim.stages.find(st=>st.name==='particles');
const probe=d.createBuffer({size:32*N*steps,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
const seed=new Float32Array(N*8);
for(let i=0;i<N;i++){
  const r=1.85+((i*17)%149)/149*6.2,theta=i*2.3999632;
  const x=X+Math.cos(theta)*r,z=Z+Math.sin(theta)*r;
  seed.set([x,Math.max(m.solidAt(x,z),base)+2,z,15,0,0,0,[1,2,3,5,11,15][i%6]+.14+(i%41)*.017],8*i);
}
const cases=['whirl','gather','stream','lift','heavy','calm'];
const summary={};
for(const kind of cases){
  h.clearBrushes();w.whirls.fill(0);w.time=3;
  if(kind==='whirl'){
    w.whirls.set([X,Z,15,38]);h.brush(0,{kind:1,x:X,z:Z,r:15,s:38,mode:1});
  }
  if(kind==='gather')h.brush(0,{kind:4,x:X,z:Z,r:15,s:32,mode:2});
  if(kind==='stream')h.brush(0,{kind:1,x:X,z:Z,r:15,s:32,mode:0,dx:1,dz:0});
  if(kind==='lift'||kind==='heavy')h.brush(0,{kind:4,x:X,z:Z,r:15,s:2,mode:kind==='lift'?0:1});
  d.queue.writeBuffer(sim.particleBuf,0,seed);
  const start=performance.now();
  for(let i=0;i<steps;i++){
    if(i===72){h.clearBrushes();w.whirls.fill(0);}
    w.time+=w.dt;sim.writeUniforms(w);
    const enc=d.createCommandEncoder();
    enc.clearBuffer(sim.censusBuf);
    const pass=enc.beginComputePass();
    pass.setBindGroup(0,sim.bgU);pass.setPipeline(stage.pipeline);
    pass.setBindGroup(1,stage.groups[sim.steps%stage.groups.length]);
    pass.dispatchWorkgroups(N/64);pass.end();
    enc.copyBufferToBuffer(sim.particleBuf,0,probe,32*N*i,32*N);
    d.queue.submit([enc.finish()]);
  }
  await probe.mapAsync(GPUMapMode.READ);
  const path=new Float32Array(probe.getMappedRange()),ms=performance.now()-start;
  if(!path.every(Number.isFinite)||gpu.errors||gpu.lost)throw Error('GPU transport failed '+kind);
  let rotations=[],height=[],radius=[],travel=[],dx=[],out=0;
  for(let i=0;i<N;i++){
    let x=seed[i*8]-X,z=seed[8*i+2]-Z,turn=0,j=0;
    for(let t=0;t<72;t++){
      j=(t*N+i)*8;
      if(path[j+3]<5)break;
      const rx=path[j]-X,rz=path[j+2]-Z;
      if(Math.hypot(rx,rz)>.1)turn+=Math.atan2(x*rz-z*rx,x*rx+z*rz);
      x=rx;z=rz;
    }
    if(path[j+3]<5)continue;
    rotations.push(turn/(2*Math.PI));height.push(path[j+1]-base);radius.push(Math.hypot(x,z));dx.push(x);
    if(Math.hypot(x,z)>15)out++;
    const k=((steps-1)*N+i)*8;
    if(path[k+3]>5)travel.push(Math.hypot(path[k]-path[j],path[k+2]-path[j+2]));
  }
  const median=a=>a.length?+a.sort((a,b)=>a-b)[a.length>>1].toFixed(3):null;
  const row=summary[kind]={alive:rotations.length,revolutions:median(rotations),circling:rotations.filter(x=>x>1).length,
    height:median(height),radius:median(radius),escaped:out,forward:median(dx),release:median(travel),ms:Math.round(ms)};
  console.log('row',kind,JSON.stringify(row));probe.unmap();
}
probe.destroy();h.clearBrushes();w.whirls.fill(0);
if(new URLSearchParams(location.search).has('checkflow')){
  const {whirl:a,gather:b,lift,heavy,stream}=summary;
  if(a.circling<N*.85||a.escaped>N*.06||a.revolutions<1.5||!(a.release>2))throw Error('whirl transport');
  if(b.alive<N*.8||b.radius>5||b.height<1||b.circling<N*.45||!(b.release>.5))throw Error('gather transport');
  if(lift.height<heavy.height+3||stream.forward<15)throw Error('other fields');
}
return {errors:gpu.errors,summary};
