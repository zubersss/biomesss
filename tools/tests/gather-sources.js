// Check actual material choices at pickup, including terrain at rest.
// Run with ?dawn=1 on a WebGPU device. Add &repeat=1 to follow two
// successive casts through the full basic pool at 30 simulation Hz.
import * as w from '../../src/gpu/wgsl/sim.js';

export default async function checkSources(d){
  const repeat=new URLSearchParams(location.search).has('repeat');
  const g=GPUBufferUsage,N=repeat?65536:16384;
  const buf=(size,usage)=>d.createBuffer({size,usage});
  const f=new Float32Array(w.SIM_FLOATS);
  const u=buf(f.byteLength,g.UNIFORM|g.COPY_DST);
  const pool=buf(N*32,g.STORAGE|g.COPY_SRC|g.COPY_DST);
  const census=buf(128,g.STORAGE|g.COPY_DST);
  const read=buf(pool.size,g.COPY_DST|g.MAP_READ);
  const field=(r=0,s=0,b=0)=>{
    const t=d.createTexture({size:[64,64],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
    const bytes=new Uint8Array(64*64*4);
    for(let i=0;i<bytes.length;i+=4)bytes.set([r,s,b],i);
    d.queue.writeTexture({texture:t},bytes,{bytesPerRow:256},[64,64]);
    return t.createView();
  };
  const bindings=items=>d.createBindGroupLayout({entries:items.map((desc,binding)=>({binding,visibility:GPUShaderStage.COMPUTE,...desc}))});
  const groups=[bindings([{buffer:{}}]),bindings([...Array(14).fill({texture:{}}),
    {sampler:{}},{buffer:{type:'storage'}},{buffer:{type:'storage'}}])];
  const layout=d.createPipelineLayout({bindGroupLayouts:groups});
  const code=w.PARTICLE_CARRY.replaceAll('STAGE_PERIOD','1.0').replaceAll('STAGE_PHASE','0');
  const pipe=await d.createComputePipelineAsync({layout,compute:{module:d.createShaderModule({code}),entryPoint:'main'}});
  const group=(n,items)=>d.createBindGroup({layout:groups[n],entries:items.map((resource,binding)=>({binding,resource}))});
  const a=group(0,[{buffer:u}]),zero=field(),sand=field(127),snow=field(0,127),leaves=field(0,0,127);
  f.set([1/30,3,3,64,0,18,0,3]);f[34]=1;
  f.set([96,5,114,.00185,0,.17,-.98,528],20);f[47]=1136;
  f.set([96,5,96,3,36,1,1,1],w.SIM_CARRY);
  d.queue.writeBuffer(u,0,f);
  const types={};
  for(const [name,fields,want] of [
    ['sand',{13:sand},[1]],['snow',{13:snow},[2]],['litter',{13:leaves},[3]],
    ['water',{1:sand},[14]],['ice',{1:sand,2:leaves},[2]],['grass',{12:sand},[1,15]],
    ['sunflowers',{10:field(255,255),11:field(3),12:sand},[1,11,15]],
    ['spent',{10:field(255,0),12:sand},[1,15]],['scorched',{10:field(255,255,255)},[1]]
  ]){
    const views=Array(14).fill(zero);
    Object.assign(views,fields);
    const b=group(1,[...views,d.createSampler({minFilter:'linear',magFilter:'linear'}),{buffer:pool},{buffer:census}]);
    const e=d.createCommandEncoder();
    e.clearBuffer(pool);e.clearBuffer(census);
    const p=e.beginComputePass();p.setPipeline(pipe);p.setBindGroup(0,a);p.setBindGroup(1,b);
    p.dispatchWorkgroups(N/64);p.end();e.copyBufferToBuffer(pool,0,read,0,pool.size);d.queue.submit([e.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const particles=new Float32Array(read.getMappedRange());
    const kinds=new Set();
    for(let i=7;i<particles.length;i+=8)if(particles[i]<0){
      const material=-particles[i];
      if(Math.floor(material)===11 && material<11+5/6)throw Error('Wrong sunflower colour');
      kinds.add(Math.floor(material));
    }
    read.unmap();
    types[name]=[...kinds].sort((a,b)=>a-b);
    if(types[name].join()!==want.join())throw Error(name+' gave '+types[name]+' expected '+want);
  }
  if(!repeat)return {checks:Object.keys(types).length,types};
  const move=w.basicParticles().replaceAll('STAGE_PERIOD','1.0').replaceAll('STAGE_PHASE','0');
  const step=await d.createComputePipelineAsync({layout,compute:{module:d.createShaderModule({code:move}),entryPoint:'main'}});
  const views=Array(14).fill(zero);
  views[7]=field(255);views[10]=field(255,255);views[12]=field(155);
  const b=group(1,[...views,d.createSampler({minFilter:'linear',magFilter:'linear'}),{buffer:pool},{buffer:census}]);
  f[2]=6;f[20]=192;f[22]=210;
  const packed=[];
  for(let frame=0;frame<270;frame++){
    const at=frame%180,throwing=at>=90 && at<168,holding=at<90;
    const x=192+(throwing?at-89:0);
    if(holding||throwing)f.set([x,5.3,192,3.075,throwing?6.5:38,1,throwing?3:1,1,throwing?1:0,0,0,at/30],w.SIM_CARRY);
    else f.fill(0,w.SIM_CARRY,w.SIM_CARRY+12);
    f[1]=frame/30;f[7]=frame;
    d.queue.writeBuffer(u,0,f);
    const e=d.createCommandEncoder();e.clearBuffer(census);
    if(!frame)e.clearBuffer(pool);
    const p=e.beginComputePass();p.setBindGroup(0,a);p.setBindGroup(1,b);
    if(holding||throwing){p.setPipeline(pipe);p.dispatchWorkgroups(N/64);}
    p.setPipeline(step);p.dispatchWorkgroups(N/64);p.end();
    if(at!==89 && at!==167){d.queue.submit([e.finish()]);continue;}
    e.copyBufferToBuffer(pool,0,read,0,pool.size);d.queue.submit([e.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const pts=new Float32Array(read.getMappedRange());
    let inside=0;
    for(let j=0;j<pts.length;j+=8){
      if(pts[j+7]<0)throw Error('uncleared carry marker');
      if(pts[j+3]>0 && Math.hypot(pts[j]-x,pts[j+1]-5.3,pts[j+2]-192)<3.65)inside++;
    }
    read.unmap();packed.push(inside);
    if(inside<42580)throw Error('sparse ball at step '+(frame+1)+': '+inside);
  }
  return {checks:Object.keys(types).length,types,packed};
}
