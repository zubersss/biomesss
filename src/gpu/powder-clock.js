import { fineDust, longDrift } from '../core/mobile.js';

// Consecutive banks preserve coalesced access. The last workgroup may
// straddle a boundary, so the kernel masks its last lanes before the barrier.
export const BASE_POOL=65536;
export const BANKS=longDrift?4:1;
export const BANK_SIZE=longDrift?125000:fineDust?102400:0;
export const POWDER_COUNT=BANK_SIZE*BANKS;
export const RESIDENT=longDrift?128:0;
export const DRAW_BANK=longDrift?25600:BANK_SIZE;
export const SAMPLE_ADVANCE=521;
export const DRIFT_TIME=longDrift?30:3.2;

// Sum displacements, not absolute positions. A moving terrain window
// shifts the particle storage and the power together, with no extra impulse.
export class PowderClock {
  constructor(){this.sums=new Float32Array(BANKS*8);}
  reset(){this.sums.fill(0);}
  write(u,at,tick,dt,travel,whirl){
    const a=this.sums, bank=tick%BANKS;
    for(let n=0;n<BANKS;n++){
      const index=n*8;
      for(let j=0;j<8;j++){
        const d=j<3?u[travel+j]:j===3?dt:u[whirl+j-4];
        a[index+j]+=d;
        if(n===bank){u[at+j]=a[index+j];a[index+j]=0;}
      }
    }
  }
}

export function clearCounts(enc,buf,step){
  if(!longDrift || step===0)enc.clearBuffer(buf);
  else {
    enc.clearBuffer(buf,0,128);
    enc.clearBuffer(buf,128+8*(step%BANKS),8);
  }
}

export function drawPowder(pass,sim){
  if(!longDrift){pass.draw(POWDER_COUNT,1,BASE_POOL);return;}
  // One point draw. The instance id carries a sample window and a
  // clock to the vertex stage without another per-frame buffer write.
  const step=Math.max(0,sim.steps-1);
  pass.draw(BANKS*(sim.powderTime>0?DRAW_BANK:RESIDENT),1,0,
    sim.powderTime>0?step%1000000:1000000+step%BANKS);
}
