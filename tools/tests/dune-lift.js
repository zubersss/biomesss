// Run the game's actual sand stage over a small dune with a flat summit.
// Exercise full-strength, partial and empty beds, plus a nearby vortex.
import * as w from '../../src/gpu/wgsl/sim.js';
import {surge,localForces} from '../../src/core/mobile.js';
import {powerReach} from '../../src/core/power-reach.js';

export default async function duneTest(d){
  const n=64,centre=32*n+32,origin=97.5;
  const code=w.GRANULAR.replaceAll('STAGE_PERIOD','4.0').replaceAll('STAGE_PHASE','0');
  const pipe=await d.createComputePipelineAsync({layout:'auto',
    compute:{module:d.createShaderModule({code}),entryPoint:'main'}});
  const u=new Float32Array(w.SIM_FLOATS),g=GPUBufferUsage,t=GPUTextureUsage;
  const uniforms=d.createBuffer({size:u.byteLength,usage:g.UNIFORM|g.COPY_DST});
  const texture=(format='rgba16float')=>d.createTexture({size:[n,n],format,
    usage:t.TEXTURE_BINDING|t.STORAGE_BINDING|t.COPY_SRC|t.COPY_DST});
  function fill(tex,c){
    const a=new Float16Array(n*n*4);
    for(let i=0;i<a.length;i+=4)a.set(c,i);
    d.queue.writeTexture({texture:tex},a,{bytesPerRow:8*n},[n,n]);
  }
  const inputs=Array.from({length:12},()=>texture());
  const outputs=[texture(),texture(),texture(),texture('r32float')];
  const stride=8*n*n,read=d.createBuffer({size:4*stride,usage:g.MAP_READ|g.COPY_DST});
  const group=(i,list)=>d.createBindGroup({layout:pipe.getBindGroupLayout(i),
    entries:list.map((resource,binding)=>({resource,binding}))});
  const a=group(0,[{buffer:uniforms}]);
  const b=group(1,[...inputs.map(x=>x.createView()),d.createSampler({minFilter:'linear',magFilter:'linear'}),
    ...outputs.map(x=>x.createView())]);
  fill(inputs[8],[1,0,0,0]);
  fill(inputs[3],[0,24,0,0]);
  async function sample(depth,mode){
    fill(inputs[1],[depth,0,0,0]);
    u.fill(0);u.set([1/30,4,3,n]);
    const brush=u.subarray(w.SIM_HEAD,w.SIM_HEAD+96);
    const wh=u.subarray(w.SIM_WHIRLS,w.SIM_WHIRLS+16);
    if(mode==='gather' || mode==='uncharged'){
      brush.set([origin,origin,15,4,0,0,34,2,origin,origin,0,mode==='gather'?1:0]);
      u[15]=2;
    }
    if(mode==='whirl'){
      wh.set([origin,origin,15,48]);u[w.SIM_EXTRA+13]=1;
    }
    if(localForces)powerReach(u,w.SIM_SPLASH+8,brush,wh,u.subarray(w.SIM_STREAMS),u.subarray(w.SIM_EXTRA));
    d.queue.writeBuffer(uniforms,0,u);
    const enc=d.createCommandEncoder(),p=enc.beginComputePass();
    p.setPipeline(pipe);p.setBindGroup(0,a);p.setBindGroup(1,b);p.dispatchWorkgroups(n/8,n/8);p.end();
    outputs.forEach((texture,i)=>enc.copyTextureToBuffer({texture},{buffer:read,bytesPerRow:(i===3?4:8)*n,offset:i*stride},[n,n]));
    d.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);
    const data=read.getMappedRange();
    const bed=new Float16Array(data,0,stride/2),air=new Float16Array(data,stride,stride/2);
    const heights=new Float32Array(data,3*stride,n*n);
    // Gravity moves sand across cell boundaries. Compare the sum over
    // the closed grid, allowing for the stochastic half-float rounding.
    let change=0,volume=0,edited=0;
    for(let k=0;k<n*n;k++){
      const sand=bed[4*k],lift=air[4*k]/1000;
      if(!(sand>=0 && lift>=0 && heights[k]===sand))throw Error('Invalid sand or height at '+k);
      if(sand!==depth || lift>0)edited++;
      change+=sand+lift-depth;
      volume+=lift*9;
    }
    const centreMm=air[4*centre];
    read.unmap();
    const error=Math.abs(change);
    if(error>Math.max(.0001,.0015*edited))throw Error('sand imbalance '+error);
    return {centreMm,volume,error};
  }
  const held=await sample(8,'gather'),spin=await sample(8,'whirl');
  const uncharged=await sample(8,'uncharged');
  const thin=await sample(.125,'gather'),bare=await sample(0,'gather');
  const expected=(surge?2700:270)*2.7*.9*4/30;
  if(Math.abs(held.centreMm-expected)>1 || bare.volume || thin.centreMm>30.05 || !spin.volume)
    throw Error(JSON.stringify({held,spin,thin,bare,expected}));
  return {held,spin,thin,bare,uncharged,net:held.volume-uncharged.volume};
}
