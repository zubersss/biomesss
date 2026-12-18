// Run the real compute pipeline on flat ground with known heights,
// materials and starting velocities. No GPU renderer or world required.
import * as w from '../../src/gpu/wgsl/sim.js';
import {powerReach} from '../../src/core/power-reach.js';
import {columnBytes} from '../../src/core/columns.js';
import {columns,localForces,particlePath,particleCarry,dense,swarm} from '../../src/core/mobile.js';
import {ParticleBall} from '../../src/game/particle-ball.js';

export default async d=>{
  const N=384,steps=90,span=32*N,X=96,Z=96,grid=64;
  const g=GPUBufferUsage;
  const data=(size,usage)=>d.createBuffer({size,usage});
  const f=new Float32Array(w.SIM_FLOATS);
  const u=data(f.byteLength,g.UNIFORM|g.COPY_DST);
  const pool=data(span,g.STORAGE|g.COPY_DST|g.COPY_SRC);
  const read=data(span*steps,g.MAP_READ|g.COPY_DST);
  const counters=data(w.CENSUS_SLOTS*4,g.STORAGE|g.COPY_DST);
  const field=(n,value)=>{
    const t=d.createTexture({size:[n,n],format:'rgba8unorm',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    if(value){
      const pixels=new Uint8Array(n*n*4);
      for(let i=0;i<n*n;i++)pixels.set(value,i*4);
      d.queue.writeTexture({texture:t},pixels,{bytesPerRow:4*n},[n,n]);
    }
    return t.createView();
  };
  const zero=field(grid),gravity=field(grid,[255,0,0,0]),air=field(grid,[51,25,0,0]);
  // Use the same group for carry, move and spawn even when one of the
  // shaders only samples a subset of the fields.
  const bindings=items=>d.createBindGroupLayout({entries:items.map((desc,binding)=>
    ({binding,visibility:GPUShaderStage.COMPUTE,...desc}))});
  const groups=[bindings([{buffer:{}}]),bindings([...Array(dense?14:13).fill({texture:{}}),
    {sampler:{}},{buffer:{type:'storage'}},{buffer:{type:'storage'}}])];
  const layout=d.createPipelineLayout({bindGroupLayouts:groups});
  const compile=source=>{
    const code=source.replaceAll('STAGE_PERIOD','1.0').replaceAll('STAGE_PHASE','0');
    return d.createComputePipelineAsync({layout,compute:{module:d.createShaderModule({code}),entryPoint:'main'}});
  };
  const route=particlePath==='split'?w.splitParticles():[particlePath==='basic'?w.basicParticles():w.PARTICLES];
  const pipelines=await Promise.all(route.map(compile));
  const carry=particleCarry?await compile(w.PARTICLE_CARRY):null;
  const group=(i,items)=>d.createBindGroup({layout:groups[i],entries:items.map((resource,binding)=>({binding,resource}))});
  const input=group(0,[{buffer:u}]);
  const world=group(1,[zero,zero,zero,zero,zero,zero,air,gravity,zero,zero,zero,zero,zero,...(dense?[zero]:[]),
    d.createSampler({minFilter:'linear',magFilter:'linear'}),{buffer:pool},{buffer:counters}]);
  const seed=new Float32Array(8*N);
  for(let i=0;i<N;i++){
    const r=1.85+((i*17)%149)/149*6.2,t=i*2.3999632;
    seed.set([X+Math.cos(t)*r,2,Z+Math.sin(t)*r,15,0,0,0,[1,2,3,5,11,15][i%6]+.14+(i%41)*.017],8*i);
  }
  const obs={};
  const b=f.subarray(w.SIM_HEAD,w.SIM_HEAD+96),wh=f.subarray(w.SIM_WHIRLS,w.SIM_WHIRLS+16),st=f.subarray(w.SIM_STREAMS,w.SIM_STREAMS+32);
  const ball=new ParticleBall();
  const forces={b,pulses:[],hole:{on:false},_height:()=>0,timeAt:()=>({scale:1}),windAt:()=>[4,0]};
  const select=kind=>{
    f.fill(0);
    if(columns){
      new Uint8Array(f.buffer,w.SIM_LIVE*4).set(columnBytes);
      if(new URLSearchParams(location.search).has('shelter'))f.fill(1,w.SIM_LIVE-16,w.SIM_LIVE);
    }
    f.set([1/30,3,3,grid,0,18,0,3,.2,.1,0,0,0,1,0,0]);
    f.set([X,5,Z+18,.00185,0,.17,-.98,528],20);f[47]=1136;
    if(kind==='whirl'){wh.set([X,Z,15,38]);f[w.SIM_EXTRA+13]=1;}
    if(kind==='gather'||kind==='lift'||kind==='heavy'){
      b.set([X,Z,15,4,0,0,kind==='gather'?32:2,kind==='gather'?2:kind==='heavy'?1:0,X,Z,0,0]);
      f[15]=kind==='gather'?2:1;f[35]=+(kind==='heavy');
    }
    if(kind==='up'||kind==='down'||kind==='pull'){
      b.set([X,Z,15,4,kind==='pull'?26:0,0,kind==='down'?5.5:3,3,X,Z,0,kind==='pull'?0:kind==='up'?-1:1]);
      f[15]=1;f[35]=+(kind==='down');f[w.SIM_EXTRA+15]=+(kind==='up');
    }
    if(kind==='stream'){st.set([X,Z,15,32,1,0,0,0]);f[w.SIM_EXTRA+14]=1;}
    if(localForces)powerReach(f,w.SIM_SPLASH+8,b,wh,st);
    d.queue.writeBuffer(u,0,f);
  };
  for(let kind of ['whirl','gather',...(carry?['throw']:[]),'stream','lift','heavy','up','down','pull','calm',...(swarm?['drift','walking']:[])]){
    ball.reset();
    select(kind==='throw'||kind==='drift'?'gather':kind);
    d.queue.writeBuffer(pool,0,seed);
    if(kind==='walking'){
      const near=seed.slice();
      for(let k=0;k<near.length;k+=8){
        near[k]=X+.36*(near[k]-X);
        near[k+2]=Z+.36*(near[k+2]-Z);
      }
      d.queue.writeBuffer(pool,0,near);
    }
    const start=performance.now();
    for(let i=0;i<steps;i++){
      if(kind==='walking'){
        const slot=i<42?0:12;
        wh.fill(0);
        if(slot)wh.set([X-20,Z,4,23]);
        wh.set([X+.42*i,Z,4.8,70],slot);
        f.fill(0,w.SIM_SWEEP,w.SIM_SWEEP+4);
        f[w.SIM_SWEEP+(slot?2:0)]=i?.42:0;
        if(localForces)powerReach(f,w.SIM_SPLASH+8,b,wh,st);
      }else if(kind==='drift'){
        if(i===24){select('calm');ball.release();}
      }else if(i===72){
        select('calm');
        if(kind==='gather')ball.release();
        if(kind==='throw')forces.pulses[0]={tag:'throw'};
      }
      if(kind==='throw'&&i>=72)b.set([X+.9*(i-71),Z,15,4,0,0,34,2,X,Z,0,.5],12);
      ball.step(forces,1/30);
      if(carry)f.set(ball.data,w.SIM_CARRY);
      f[1]=3+(i+1)/30;f[7]=i;
      d.queue.writeBuffer(u,0,f);
      const e=d.createCommandEncoder();
      e.clearBuffer(counters);
      const p=e.beginComputePass();
      p.setBindGroup(0,input);p.setBindGroup(1,world);
      if(carry && (wh[3] || ball.data[3])){p.setPipeline(carry);p.dispatchWorkgroups(N/64);}
      for(const pipeline of pipelines){p.setPipeline(pipeline);p.dispatchWorkgroups(N/64);}
      p.end();
      e.copyBufferToBuffer(pool,0,read,span*i,span);d.queue.submit([e.finish()]);
    }
    await read.mapAsync(GPUMapMode.READ);
    const path=new Float32Array(read.getMappedRange());
    if(!path.every(Number.isFinite))throw Error('nonfinite '+kind);
    if(kind==='walking'||kind==='drift'){
      let early=0,late=0,follow=0;
      const offsets=[];
      for(let n=0;n<N;n++){
        early+=+(path[(40*N+n)*8+3]>=16);
        const k=((steps-1)*N+n)*8;
        late+=+(path[k+3]>=16);
        if(path[k+3]>0 && Math.abs(path[k]-wh[12])<8){
          follow++;
          if(path[k+1]>5)offsets.push(path[k+2]-Z);
        }
      }
      offsets.sort((a,b)=>a-b);
      const width=offsets.length?offsets[Math.floor(.9*offsets.length)]-offsets[Math.floor(.1*offsets.length)]:0;
      obs[kind]=kind==='walking'?{follow,width}:{early,late};
      if(kind==='walking' ? follow<N*.8 || width<3 : early<N*.85 || late<1 || late>early*.6)
        throw Error(kind+' '+JSON.stringify(obs[kind]));
      read.unmap();
      continue;
    }
    const ms=Math.round(performance.now()-start);
    let turns=[],rad=[],h=[],release=[],dx=[],gone=0,inside=0;
    for(let j=7;j<path.length;j+=8)if(path[j]<0)throw Error('uncleared carry marker');
    for(let i=0;i<N;i++){
      let x=seed[i*8]-X,z=seed[8*i+2]-Z,t=0,j=0;
      for(let n=0;n<72;n++){
        j=(n*N+i)*8;
        if(path[j+3]<5)break;
        const rx=path[j]-X,rz=path[j+2]-Z;
        if(Math.hypot(rx,rz)>.1)t+=Math.atan2(x*rz-z*rx,x*rx+z*rz);
        x=rx;z=rz;
      }
      if(path[j+3]<5)continue;
      turns.push(t/(2*Math.PI));h.push(path[j+1]);rad.push(Math.hypot(x,z));dx.push(x);
      if(Math.hypot(x,z)>15)gone++;
      const k=((steps-1)*N+i)*8;
      const a=ball.data;
      if(a[3] && path[k+3]>=16 && Math.hypot(path[k]-a[0],path[k+1]-a[1],path[k+2]-a[2])<=a[3]*1.06)inside++;
      if(path[k+3]>5)release.push(Math.hypot(path[k]-path[j],path[k+2]-path[j+2]));
    }
    const median=a=>a.length?+a.sort((a,b)=>a-b)[a.length>>1].toFixed(3):null;
    obs[kind]={live:turns.length,turns:median(turns),circles:turns.filter(x=>x>1).length,rad:median(rad),height:median(h),escaped:gone,drift:median(dx),released:median(release),ms};
    if(carry && kind==='whirl' && (obs[kind].circles<N*.95 || obs[kind].height<8))throw Error('lost vortex '+JSON.stringify(obs[kind]));
    if(carry && (kind==='gather'||kind==='throw')){
      obs[kind].inside=inside;
      obs[kind].centreTravel=+(ball.data[0]-X).toFixed(2);
      if(inside<N*.95 || (kind==='throw' && median(release)<14))throw Error('lost ball '+JSON.stringify(obs[kind]));
    }
    read.unmap();
  }
  return obs;
}
