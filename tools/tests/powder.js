// Run the production shader with ?dawn=1 on a flat, mixed-material
// field. Read the complete independent pool, including hidden grains.
import * as w from '../../src/gpu/wgsl/sim.js';
import {BASE_POOL,POWDER_COUNT as N,BANK_SIZE,BANKS,clearCounts,PowderClock,RESIDENT} from '../../src/gpu/powder-clock.js';

export async function powderFixture(d,{kernel=w.POWDER,splitFloor=false}={}){
  if(N<100000)throw Error('Run with ?dawn=1&points=1');
  const g=GPUBufferUsage, state=new Float32Array(w.SIM_FLOATS);
  const buffer=(size,usage)=>d.createBuffer({size,usage});
  const uniform=buffer(state.byteLength,g.UNIFORM|g.COPY_DST);
  const pool=buffer((BASE_POOL+N)*32,g.STORAGE|g.COPY_SRC|g.COPY_DST);
  const counters=buffer(w.CENSUS_SLOTS*4,g.STORAGE|g.COPY_DST|g.COPY_SRC);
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
  const code=kernel.replaceAll('STAGE_PERIOD','1.0').replaceAll('STAGE_PHASE','0');
  const pipe=await d.createComputePipelineAsync({layout:d.createPipelineLayout({bindGroupLayouts:groups}),
    compute:{module:d.createShaderModule({code}),entryPoint:'main'}});
  const group=(i,items)=>d.createBindGroup({layout:groups[i],entries:items.map((resource,binding)=>({resource,binding}))});
  const a=group(0,[{buffer:uniform}]);
  const height=splitFloor?field(20,227):zero;
  const b=group(1,[height,zero,zero,zero,zero,zero,field(71,90),zero,zero,zero,zero,zero,zero,ground,d.createSampler(),{buffer:pool},{buffer:counters}]);
  const clock=new PowderClock();
  state.set([1/30,0,3,64]);state.set([0,1,0,0],12);state.set([96,7,113],20);
  const hold=state.subarray(w.SIM_CARRY,w.SIM_CARRY+12);
  return {state,uniform,pool,counters,pipe,a,b,clock,hold};
}

export default async d=>{
  const {state,uniform,pool,counters,pipe,a,b,clock,hold}=await powderFixture(d);
  const read=d.createBuffer({size:N*32+BANKS*8,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  let tick=0,prev=null;
  async function step(frames,mode,slots=BANK_SIZE){
    const begin=performance.now();
    for(let k=0;k<frames;k++){
      state[7]=tick++;state[1]+=state[0];
      state.fill(0,w.SIM_WHIRLS,w.SIM_WHIRLS+16);
      hold.fill(0);
      if(mode==='gather')hold.set([96,6,96,3,24,1,1,1]);
      if(mode==='throw')hold.set([97+k,6,96,3,8,1,3,1,1]);
      if(mode==='release')hold.set([96,6,96,3,5,1,2,1,0,0,0,k/30]);
      if(mode==='whirl')state.set([96,96,9,45],w.SIM_WHIRLS);
      if(BANKS>1)clock.write(state,w.SIM_POWDER,tick-1,state[0],w.SIM_CARRY+8,w.SIM_SWEEP);
      d.queue.writeBuffer(uniform,0,state);
      const enc=d.createCommandEncoder();clearCounts(enc,counters,tick-1);
      const pass=enc.beginComputePass();
      pass.setPipeline(pipe);pass.setBindGroup(0,a);pass.setBindGroup(1,b);pass.dispatchWorkgroups(Math.ceil(slots/64));pass.end();
      if(k===frames-1){
        enc.copyBufferToBuffer(pool,BASE_POOL*32,read,0,N*32);
        enc.copyBufferToBuffer(counters,32*4,read,N*32,BANKS*8);
      }
      d.queue.submit([enc.finish()]);
    }
    await read.mapAsync(GPUMapMode.READ);
    const ms=(performance.now()-begin)/frames,mem=read.getMappedRange();
    const p=new Float32Array(mem,0,N*8),counts=new Uint32Array(mem,N*32,2*BANKS);
    let count=0,locked=0;
    for(let n=0;n<BANKS;n++){count+=counts[2*n];locked+=counts[2*n+1];}
    let core=0,live=0,moving=0,spin=0,x=0,snow=0,sand=0,inside=0;
    let bound=0, error=0, chordError=0, jumps=0, corrected=0, tracks=0;
    for(let j=0;j<N*8;j+=8){
      if(!(p[j+3]>0))continue;
      if(!Number.isFinite(p[j]+p[j+1]+p[j+2]+p[j+4]+p[j+5]+p[j+6]+p[j+7])||p[j+1]<0)throw Error('invalid position');
      live++;x+=p[j];
      if(p[j+3]>=36)bound++;
      if(BANKS>1 && frames===BANKS && prev && (p[j+3]===36||p[j+3]===40) && prev[j+3]===p[j+3]){
        // End-of-bank mismatch relative to four equal steps between
        // actual endpoints. Compare the old extension of the last step
        // and the reconstruction of the current one using GPU readbacks.
        const dt=BANKS/30;
        const dx=p[j]-prev[j],dy=p[j+1]-prev[j+1],dz=p[j+2]-prev[j+2];
        const miss=Math.hypot(dx-dt*prev[j+4],dy-dt*prev[j+5],dz-dt*prev[j+6]);
        const gap=Math.hypot(dx-dt*p[j+4],dy-dt*p[j+5],dz-dt*p[j+6]);
        tracks++;error+=miss;chordError+=gap;jumps+=+(miss>1);corrected+=+(gap>1);
      }
      if(Math.hypot(p[j]-96,p[j+1]-6,p[j+2]-96)<1.5)core++;
      if(prev && (p[j]!==prev[j] || p[j+1]!==prev[j+1] || p[j+2]!==prev[j+2]))moving++;
      if((p[j]-96)*p[j+6]-(p[j+2]-96)*p[j+4]>0)spin++;
      if(Math.hypot(p[j]-96,p[j+1]-6,p[j+2]-96)<4.1)inside++;
      if(Math.floor(p[j+7])===2)snow++;
      if(Math.floor(p[j+7])===1)sand++;
    }
    prev=p.slice();read.unmap();
    if(count!==live)throw Error('GPU count differs from buffer readback');
    if(locked!==bound)throw Error('GPU locked count differs from buffer readback');
    const chord=tracks?{tracks,oldM:error/tracks,newM:chordError/tracks,jumps,corrected}:undefined;
    return {core,live,moving,locked,spin,snow,sand,inside,x:x/Math.max(1,live),ms:+ms.toFixed(2),chord};
  }
  const ambient=await step(BANKS,'idle');
  await step(64,'gather');
  const packed=await step(BANKS,'gather'),t=await step(12,'throw');
  if(BANKS===1){
    const dead=await step(99,'idle');
    if(dead.live || packed.moving<100000 || t.x<104)throw Error('legacy cast failed');
    return {ambient,packed,t,dead};
  }
  const trail=await step(8,'idle');
  await step(44,'whirl');
  const wh=await step(BANKS,'whirl');
  if(!wh.chord || wh.chord.tracks<N*.65 || wh.chord.newM>wh.chord.oldM*.1)
    throw Error('Bank chord continuity failed '+JSON.stringify(wh));
  // Follow a sparse slice over 30 seconds of actual simulation time.
  // Keep the production timestep, kernel and storage offsets.
  const clean=d.createCommandEncoder();clean.clearBuffer(pool);clean.clearBuffer(counters);d.queue.submit([clean.finish()]);
  const slice=512;
  await step(48,'gather',slice);
  const shed=await step(90,'idle',slice);
  const late=await step(780,'idle',slice);
  const rest=await step(44,'idle',slice);
  const result={ambient,packed,t,trail,wh,shed,late,rest};
  if(shed.live<slice*BANKS*.98 || shed.locked || late.live<=RESIDENT*BANKS ||
    late.live>=shed.live || rest.live!==RESIDENT*BANKS || rest.locked)throw Error(JSON.stringify(result));
  if(ambient.live!==RESIDENT*BANKS || packed.live!==N || packed.locked!==N ||
    packed.moving<N*.99 || packed.inside<N*.95 || packed.core<N*.12 || packed.sand<N*.4 || packed.snow<N*.4 ||
    t.x<105 || t.moving<N*.95 || trail.live<N*.99 || trail.locked || wh.moving<N*.95 || wh.spin<N*.7)
    throw Error(JSON.stringify(result));
  return result;
}
