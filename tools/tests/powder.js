// Run the production shader with ?dawn=1 on a flat, mixed-material
// field. Read the complete independent pool, including hidden grains.
import * as w from '../../src/gpu/wgsl/sim.js';
import {BASE_POOL,POWDER_COUNT as N} from '../../src/gpu/wgsl/powder.js';

export default async d=>{
  if(N<100000)throw Error('Run with ?dawn=1&points=1');
  const g=GPUBufferUsage, state=new Float32Array(w.SIM_FLOATS);
  const buffer=(size,usage)=>d.createBuffer({size,usage});
  const uniform=buffer(state.byteLength,g.UNIFORM|g.COPY_DST);
  const pool=buffer((BASE_POOL+N)*32,g.STORAGE|g.COPY_SRC|g.COPY_DST);
  const counters=buffer(w.CENSUS_SLOTS*4,g.STORAGE|g.COPY_DST|g.COPY_SRC);
  const read=buffer(N*32+8,g.MAP_READ|g.COPY_DST);
  function field(left=0,right=0){
    const img=d.createTexture({size:[64,64],format:'rgba8unorm',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    const a=new Uint8Array(64*64*4);
    for(let k=0;k<4096;k++)a[k*4+(k%64<32?0:1)]=k%64<32?left:right;
    d.queue.writeTexture({texture:img},a,{bytesPerRow:256},[64,64]);
    return img.createView();
  }
  const zero=field(),ground=field(255,255);
  const layout=items=>d.createBindGroupLayout({entries:items.map((t,binding)=>({binding,visibility:GPUShaderStage.COMPUTE,...t}))});
  const groups=[layout([{buffer:{}}]),layout([...Array(14).fill({texture:{}}),{sampler:{}},{buffer:{type:'storage'}},{buffer:{type:'storage'}}])];
  const code=w.POWDER.replaceAll('STAGE_PERIOD','1.0').replaceAll('STAGE_PHASE','0');
  const pipe=await d.createComputePipelineAsync({layout:d.createPipelineLayout({bindGroupLayouts:groups}),
    compute:{module:d.createShaderModule({code}),entryPoint:'main'}});
  const group=(i,items)=>d.createBindGroup({layout:groups[i],entries:items.map((resource,binding)=>({resource,binding}))});
  const a=group(0,[{buffer:uniform}]);
  const b=group(1,[zero,zero,zero,zero,zero,zero,field(71,90),zero,zero,zero,zero,zero,zero,ground,d.createSampler(),{buffer:pool},{buffer:counters}]);
  let tick=0,prev=null;
  state.set([1/30,0,3,64]);state.set([0,1,0,0],12);state.set([96,7,113],20);
  const hold=state.subarray(w.SIM_CARRY,w.SIM_CARRY+12);
  async function step(frames,mode){
    const begin=performance.now();
    for(let k=0;k<frames;k++){
      state[7]=tick++;state[1]=tick/30;
      hold.fill(0);
      if(mode==='gather')hold.set([96,6,96,3,24,1,1,1]);
      if(mode==='throw')hold.set([97+k,6,96,3,8,1,3,1,1]);
      if(mode==='release')hold.set([96,6,96,3,5,1,2,1,0,0,0,k/30]);
      if(mode==='whirl')state.set([96,96,9,45],w.SIM_WHIRLS);
      d.queue.writeBuffer(uniform,0,state);
      const enc=d.createCommandEncoder();enc.clearBuffer(counters);
      const pass=enc.beginComputePass();
      pass.setPipeline(pipe);pass.setBindGroup(0,a);pass.setBindGroup(1,b);pass.dispatchWorkgroups(N/64);pass.end();
      if(k===frames-1){
        enc.copyBufferToBuffer(pool,BASE_POOL*32,read,0,N*32);
        enc.copyBufferToBuffer(counters,32*4,read,N*32,8);
      }
      d.queue.submit([enc.finish()]);
    }
    await read.mapAsync(GPUMapMode.READ);
    const ms=(performance.now()-begin)/frames,mem=read.getMappedRange();
    const p=new Float32Array(mem,0,N*8),[count,locked]=new Uint32Array(mem,N*32,2);
    let live=0,moving=0,spin=0,x=0,snow=0,sand=0,inside=0;
    for(let j=0;j<N*8;j+=8){
      if(!(p[j+3]>0))continue;
      if(!Number.isFinite(p[j]+p[j+1]+p[j+2]+p[j+4]+p[j+5]+p[j+6]+p[j+7])||p[j+1]<0)throw Error('invalid position');
      live++;x+=p[j];
      if(prev && (p[j]!==prev[j] || p[j+1]!==prev[j+1] || p[j+2]!==prev[j+2]))moving++;
      if((p[j]-96)*p[j+6]-(p[j+2]-96)*p[j+4]>0)spin++;
      if(Math.hypot(p[j]-96,p[j+1]-6,p[j+2]-96)<4.1)inside++;
      if(Math.floor(p[j+7])===2)snow++;
      if(Math.floor(p[j+7])===1)sand++;
    }
    prev=p.slice();read.unmap();
    if(count!==live)throw Error('GPU count differs from buffer readback');
    return {live,moving,locked,spin,snow,sand,inside,x:x/Math.max(1,live),ms:+ms.toFixed(2)};
  }
  await step(65,'gather');
  const packed=await step(1,'gather'),t=await step(9,'throw');
  const dead=await step(99,'idle');
  await step(46,'whirl');
  const wh=await step(1,'whirl');
  const result={packed,t,dead,wh};
  if(packed.moving<100000 || packed.inside<99000 || packed.sand<40000 || packed.snow<40000 ||
    t.x<104 || t.moving<100000 || dead.live || wh.moving<100000 || wh.spin<99000)
    throw Error(JSON.stringify(result));
  return result;
}
