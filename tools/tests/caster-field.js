// Flat-ground WebGPU check for both ?dawn=1 and &selfgravity=1.
// Sample the player and the aim at the very same point.
import * as w from '../../src/gpu/wgsl/sim.js';
import {casterSafe,localForces} from '../../src/core/mobile.js';
import {powerReach} from '../../src/core/power-reach.js';

export default async function checkCaster(d){
  const g=GPUBufferUsage;
  const buf=(size,usage)=>d.createBuffer({size,usage});
  const f=new Float32Array(w.SIM_FLOATS);
  const u=buf(f.byteLength,g.UNIFORM|g.COPY_DST);
  const result=buf(256,g.STORAGE|g.COPY_SRC);
  const read=buf(256,g.COPY_DST|g.MAP_READ);
  const code=w.PROBE.replaceAll('STAGE_PERIOD','1.0').replaceAll('STAGE_PHASE','0');
  const pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{module:d.createShaderModule({code}),entryPoint:'main'}});
  const group=(n,items)=>d.createBindGroup({layout:pipeline.getBindGroupLayout(n),entries:items.map((resource,binding)=>({binding,resource}))});
  const a=group(0,[{buffer:u}]);
  const z=d.createTexture({size:[64,64],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING}).createView();
  const b=group(1,[...Array(10).fill(z),d.createSampler({minFilter:'linear',magFilter:'linear'}),{buffer:result}]);
  const X=96,Z=96;
  const test=async (mode,ring,stream,hole=false)=>{
    f.fill(0);
    f.set([1/30,1,3,64]);f[15]=2;
    const brush=f.subarray(w.SIM_HEAD,w.SIM_HEAD+96);
    if(!hole)brush.set([X+5,Z,15,4,mode===3?14:0,0,mode===2?34:2,mode,X,Z,0,mode===3?0:.5]);
    brush.set([X-5,Z,20,15,0,0,1,5,X-5,Z,0,ring],12);
    f[w.SIM_MORE+1]=1;
    for(let k=0;k<3;k++)f.set([X,Z],w.SIM_HEAD+112+4*k);
    const st=f.subarray(w.SIM_STREAMS,w.SIM_STREAMS+32);
    st.set([X,Z,12,20,1,0,0,stream]);f[w.SIM_EXTRA+14]=1;
    const bh=hole?[X+6,Z,60,1]:[0,0,0,0];
    f.set(bh,w.SIM_EXTRA);
    if(localForces)powerReach(f,w.SIM_SPLASH+8,brush,new Float32Array(16),st,bh);
    d.queue.writeBuffer(u,0,f);
    const enc=d.createCommandEncoder(),pass=enc.beginComputePass();
    pass.setPipeline(pipeline);pass.setBindGroup(0,a);pass.setBindGroup(1,b);
    pass.dispatchWorkgroups(1);pass.end();enc.copyBufferToBuffer(result,0,read,0,256);
    d.queue.submit([enc.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const v=new Float32Array(read.getMappedRange()).slice();
    read.unmap();
    const gravity=k=>Math.abs(v[k+6]-1)+Math.abs(v[k+8])+Math.abs(v[k+9])+Math.abs(v[k+10]);
    const blocked=casterSafe && stream===1;
    if(!v.every(Number.isFinite) || gravity(16)<.1 || (gravity(0)<.001)!==casterSafe ||
      (v[58]===0)!==blocked || (v[4]===0)!==blocked || v[20]<19){
      throw Error(JSON.stringify({mode,hole,ring,stream,player:gravity(0),aim:gravity(16),shock:v[58],wind:v[4],otherWind:v[20]}));
    }
  };
  for(const mode of [0,1,2,3])await test(mode,-1,1);
  await test(2,-1,1,true);
  await test(2,0,0);
  return {checks:6,casterSafe};
}
