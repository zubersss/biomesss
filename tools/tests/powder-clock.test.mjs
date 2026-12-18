import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1&v=1221'};
const {PowderClock,drawPowder,clearCounts,BANKS,BANK_SIZE,POWDER_COUNT,RESIDENT,DRAW_BANK,SAMPLE_ADVANCE}=await import('../../src/gpu/powder-clock.js');
assert.equal(POWDER_COUNT,500000);
assert.equal(BANKS*BANK_SIZE,POWDER_COUNT);
assert.equal(Math.ceil(BANK_SIZE/64)*64-BANK_SIZE,56);
const clock=new PowderClock(), data=new Float32Array(16);
for(let frame=0;frame<12;frame++){
  data.set([frame+1,0,-1,1,1,-2,3,5]);
  clock.write(data,8,frame,1/32,0,4);
  const n=Math.min(frame+1,BANKS);
  assert.deepEqual([...data.slice(8)],[(2*frame-n+3)*n/2,0,-n,n/32,n,-2*n,3*n,5*n]);
}
clock.reset();
clock.write(data,8,12,1/30,0,4);
assert.equal(data[8],12);
const clear=[],draw=[];
clearCounts({clearBuffer:(...args)=>clear.push(args)},'buf',11);
assert.deepEqual(clear,[['buf',0,128],['buf',128+3*8,8]]);
for(const steps of [1,17,1000004]){
  for(const powderTime of [30,0]){
    drawPowder({draw:(...args)=>draw.push(args)},{steps,powderTime});
    const [n,m,base,idx]=draw.at(-1);
    assert.equal(n,(powderTime?DRAW_BANK:RESIDENT)*BANKS);
    assert.equal(m,1);assert.equal(base,0);assert.equal(idx%BANKS,(steps-1)%BANKS);
  }
}
// Every simulated slot enters the point sample, with smooth edge turnover.
const visible=new Uint8Array(BANK_SIZE);
visible.fill(1,0,RESIDENT);
for(let n=0;n<245;n++){
  const start=n*SAMPLE_ADVANCE;
  for(let j=0;j<DRAW_BANK-RESIDENT;j++)visible[RESIDENT+(start+j)%(BANK_SIZE-RESIDENT)]=1;
}
assert.ok(visible.every(Boolean));
console.log('Checked bank travel, partial groups, reset, resident draw, and moving sample coverage.');
