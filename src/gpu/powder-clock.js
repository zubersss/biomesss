import { fineDust, longDrift, grainFlow, million, wildPhysics, sandboxV2, cappedDisplay } from '../core/mobile.js';

// Consecutive banks preserve coalesced access. The last workgroup may
// straddle a boundary, so the kernel masks its last lanes before the barrier.
export const BASE_POOL=65536;
export const BANKS=longDrift?4:1;
// The opt-in route doubles storage and compute, keeping the same four-bank
// presentation clock, coverage budget and number of indirect draws.
export const BANK_SIZE=longDrift?(million?250000:125000):fineDust?102400:0;
export const POWDER_COUNT=BANK_SIZE*BANKS;
export const MOTION_BANKS=wildPhysics&&grainFlow?BANKS:0;
export const RESIDENT=longDrift?(sandboxV2?0:128):0;
export const DRAW_BANK=longDrift?25600:BANK_SIZE;
// Per-bank GPU-compacted indirect draw capacity (100% live, in-frustum, zero shimmer).
export const BANK_DRAW_CAP=sandboxV2&&longDrift?(cappedDisplay?28672:40960):0;
export const BANK_DRAW_STRIDE=BANK_DRAW_CAP?4+BANK_DRAW_CAP:0;
export const SAMPLE_ADVANCE=longDrift&&million?1042:521;
export const DRIFT_TIME=longDrift?30:3.2;

export function powderIndirectBuffer(device){
  if(!BANK_DRAW_CAP)return null;
  const buf=device.createBuffer({
    label:'powder indirect draw',
    size:4*BANKS*BANK_DRAW_STRIDE,
    usage:GPUBufferUsage.STORAGE|GPUBufferUsage.INDIRECT|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC,
  });
  resetPowderIndirect(device,buf);
  return buf;
}

export function resetPowderIndirect(device,buf){
  if(!buf||!BANK_DRAW_CAP)return;
  for(let b=0;b<BANKS;b++){
    device.queue.writeBuffer(buf,4*b*BANK_DRAW_STRIDE,new Uint32Array([0,1,0,b]));
  }
}

// Sum displacements, not absolute positions. A moving terrain window
// shifts the particle storage and the power together, with no extra impulse.
export class PowderClock {
  constructor(){
    this.sums=new Float32Array(BANKS*8);this.last=0;
    if(grainFlow)this.travel=new Float32Array(BANKS*3);
  }
  reset(){this.sums.fill(0);this.travel?.fill(0);this.last=0;}
  // Reuse the same old-centre match as the main particle pool. A
  // travelling Whirl can change slots between two visits to a bank.
  match(matches,resetBall){
    if((matches===9 || matches===1 || matches===8 || matches===0) && matches===this.last && !resetBall)return;
    this.last=matches;
    if(resetBall)this.travel?.fill(0);
    const u=this.sums, first=matches&3, second=matches>>2;
    for(let i=0;i<u.length;i+=8){
      if(resetBall)u[i]=u[i+1]=u[i+2]=0;
      const ax=u[i+4],az=u[i+5],bx=u[i+6],bz=u[i+7];
      u[i+4]=first===1?ax:first===2?bx:0;
      u[i+5]=first===1?az:first===2?bz:0;
      u[i+6]=second===1?ax:second===2?bx:0;
      u[i+7]=second===1?az:second===2?bz:0;
    }
  }
  write(u,at,tick,dt,travel,whirl){
    const a=this.sums, bank=tick%BANKS;
    for(let n=0;n<BANKS;n++){
      const index=n*8;
      for(let j=0;j<8;j++){
        const d=j<3?u[travel+j]:j===3?dt:u[whirl+j-4];
        a[index+j]+=d;
        if(n===bank){
          if(this.travel && j<3)this.travel[n*3+j]=a[index+j];
          u[at+j]=a[index+j];a[index+j]=0;
        }
      }
    }
  }
  // Draw each grain between its last two simulated positions. Translation
  // of the ball itself must arrive now, including a throw that changes
  // direction. Add back the unfinished part of its last bank interval plus
  // subsequent motion. The frame uniform is written before the next step.
  presentation(frame,at,steps,nextBall){
    const tick=nextBall?steps:Math.max(0,steps-1);
    const reset=nextBall?.discontinuous;
    for(let n=0;n<BANKS;n++){
      const age=(tick+BANKS-n)%BANKS;
      const remaining=(BANKS-1-age)/BANKS;
      for(let j=0;j<3;j++){
        const pending=(reset?0:this.sums[8*n+j])+(nextBall?nextBall.data[8+j]:0);
        const carry=nextBall && age===0 ? pending : reset?0:this.travel[3*n+j];
        frame[at+4*n+j]=remaining*carry+(nextBall && age===0?0:pending);
      }
      frame[at+4*n+3]=-remaining;
    }
  }
}

export function clearCounts(enc,buf,step){
  if(!longDrift || step===0)enc.clearBuffer(buf);
  else {
    enc.clearBuffer(buf,0,128);
    enc.clearBuffer(buf,128+8*(step%BANKS),8);
    if(MOTION_BANKS)enc.clearBuffer(buf,128+8*BANKS+4*(step%BANKS),4);
  }
}

export function drawPowder(pass,sim,powderIds=null){
  if(BANK_DRAW_CAP && powderIds){
    for(let b=0;b<BANKS;b++)pass.drawIndirect(powderIds,4*b*BANK_DRAW_STRIDE);
    return;
  }
  if(!longDrift){pass.draw(POWDER_COUNT,1,BASE_POOL);return;}
  // One point draw. The instance id carries a sample window and a
  // clock to the vertex stage without another per-frame buffer write.
  const step=Math.max(0,sim.steps-1);
  pass.draw(BANKS*(sim.powderTime>0?DRAW_BANK:RESIDENT),1,0,
    sim.powderTime>0?step%1000000:1000000+step%BANKS);
}
