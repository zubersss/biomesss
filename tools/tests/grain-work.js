// GPU fixture for ?dawn=1&grainwork=1. A step in the ground at x=96
// distinguishes the two centres. Compare even the last eight valid lanes.
import * as w from '../../src/gpu/wgsl/sim.js';
import {BASE_POOL,BANK_SIZE,BANKS,POWDER_COUNT,clearCounts} from '../../src/gpu/powder-clock.js';
import {powderFixture} from './powder.js';
import {grainFlow} from '../../src/core/mobile.js';
import {CLOCK_HZ} from '../../src/gpu/wgsl/drift.js';

export default async function check(d){
  const plain=w.directBankShader();
  if(BANKS!==4 || w.POWDER===plain)throw Error('Enable grainwork and the banked pool');
  const rigs=await Promise.all([plain,w.POWDER].map(kernel=>powderFixture(d,{kernel,splitFloor:true})));
  const bytes=POWDER_COUNT*32, stride=bytes+8*BANKS;
  const read=d.createBuffer({size:stride*2+bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  let tick=0;
  const result={};
  for(const [mode,frames] of [['gather',44],['primary',12],['both',16],['time',8],['secondary',12],['free',8]]){
    for(let i=0;i<frames;i++,tick++){
      const enc=d.createCommandEncoder();
      // Compare actual positions one complete bank cycle apart. A nonzero
      // stored velocity alone doesn't prove the grain has moved.
      if(i===frames-BANKS)enc.copyBufferToBuffer(rigs[1].pool,BASE_POOL*32,read,stride*2,bytes);
      for(const {state,uniform,pipe,a,b,clock,counters,hold} of rigs){
        state[7]=tick;state[1]=tick/30;
        state.fill(0,w.SIM_WHIRLS,w.SIM_WHIRLS+16);
        state.fill(0,w.SIM_SWEEP,w.SIM_SWEEP+4);hold.fill(0);
        state[w.SIM_MORE]=+(mode==='time');
        if(mode==='time')state.set([89,96,11,16,0,0,1,2],w.SIM_HEAD);
        if(mode==='gather')hold.set([96,9.74,96,6,79,1,1,1]);
        if(mode==='primary'||mode==='both'||mode==='time'){
          state.set([89+i*.23,96,10,44],w.SIM_WHIRLS);state[w.SIM_SWEEP]=.23;
        }
        if(mode==='both'||mode==='secondary'||mode==='time'){
          state.set([103,98-i*.28,11,66],w.SIM_WHIRLS+12);state[w.SIM_SWEEP+3]=-.28;
        }
        clock.write(state,w.SIM_POWDER,tick,state[0],w.SIM_CARRY+8,w.SIM_SWEEP);
        d.queue.writeBuffer(uniform,0,state);
        clearCounts(enc,counters,tick);
        const pass=enc.beginComputePass();
        pass.setPipeline(pipe);pass.setBindGroup(0,a);pass.setBindGroup(1,b);
        pass.dispatchWorkgroups(Math.ceil(BANK_SIZE/64));pass.end();
      }
      d.queue.submit([enc.finish()]);
    }
    const copy=d.createCommandEncoder();
    rigs.forEach(({pool,counters},i)=>{
      copy.copyBufferToBuffer(pool,BASE_POOL*32,read,i*stride,bytes);
      copy.copyBufferToBuffer(counters,128,read,i*stride+bytes,8*BANKS);
    });
    d.queue.submit([copy.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const data=new Uint32Array(read.getMappedRange());
    for(let i=0;i<stride/4;i++)if(data[i]!==data[i+stride/4])throw Error(mode+' changed word '+i);
    let live=0,bound=0;
    for(let i=bytes/4;i<stride/4;i+=2){live+=data[i];bound+=data[i+1];}
    // Rewind intentionally suppresses new births. Check the exact counts
    // against life states even when some slots are awaiting recapture.
    const slots=new Float32Array(data.buffer,0,bytes/4);
    const prev=new Float32Array(data.buffer,stride*2,bytes/4);
    let active=0,locked=0,moving=0,frozen=0;
    for(let i=0;i<slots.length;i+=8){
      if(slots[i+3]<=0)continue;
      active++;locked+=+(slots[i+3]>=36);
      if(grainFlow && slots[i+3]!==32){
        const ticks=data[i+7]&1023;
        if(mode==='time' && ticks===0)frozen++;
        else if(ticks!==CLOCK_HZ*BANKS/30)throw Error(mode+' unexpected integration time '+ticks);
      }
      if(!Number.isFinite(slots[i]+slots[i+1]+slots[i+2]))throw Error(mode+' invalid position');
      if(prev[i+3]>0 && (slots[i]!==prev[i] || slots[i+1]!==prev[i+1] || slots[i+2]!==prev[i+2]))moving++;
    }
    read.unmap();
    if(active!==live || locked!==bound || (mode==='free'?bound!==0:bound===0))throw Error(mode+' unexpected counts '+live+' '+bound);
    if(mode==='gather' && (bound!==POWDER_COUNT || moving<POWDER_COUNT*.99))throw Error('Incomplete capture or motion');
    if(mode==='time' && (live===0 || live===POWDER_COUNT))throw Error('Expected a partially rewound field');
    if(grainFlow && mode==='time' && !(frozen>0 && frozen<live))throw Error('Expected both frozen and moving grains');
    result[mode]={live,moving,bound};
  }
  read.destroy();
  return result;
}
