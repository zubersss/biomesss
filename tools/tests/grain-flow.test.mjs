import assert from 'node:assert/strict';

for (const [params,enabled] of [['v=1227',false],['v=1228&grainflow=0',false],
  ['grainmotion=0&grainflow=1',false],['v=1228',true],['grainflow=1',true]]) {
  globalThis.location={search:'?dawn=1&'+params};
  assert.equal((await import('../../src/core/mobile.js'+location.search)).grainFlow,enabled);
}
const {PowderClock,BANKS}=await import('../../src/gpu/powder-clock.js');
assert.equal(BANKS,4);

// A grain fixed relative to the held ball should follow it exactly even
// before its own bank next runs. Verify both frame preparation and pause.
const clock=new PowderClock(), ball={data:new Float32Array(12),discontinuous:false};
const sim=new Float32Array(20), offset=new Float32Array(16), paused=new Float32Array(16);
const position=new Float32Array(3), bankPos=new Float32Array(12), delta=new Float32Array(12);
for (let tick=0;tick<32;tick++){
  const k=tick%BANKS;
  ball.data.set([tick<8?0:tick<14?1:-.75,tick%3-1,tick%5*.25],8);
  clock.presentation(offset,0,tick,ball);
  sim.set(ball.data.subarray(8,11),8);
  clock.write(sim,0,tick,1/30,8,12);
  clock.presentation(paused,0,tick+1,null);
  assert.deepEqual(paused,offset);
  for(let j=0;j<3;j++){
    position[j]+=ball.data[8+j];
    delta[3*k+j]=sim[j];
    bankPos[3*k+j]+=sim[j];
    for(let n=0;n<BANKS;n++){
      const i=3*n+j;
      const projected=bankPos[i]+delta[i]*offset[4*n+3]+offset[4*n+j];
      assert.equal(projected,position[j]);
    }
  }
}
ball.discontinuous=true;
ball.data.fill(0);
clock.presentation(offset,0,32,ball);
clock.match(0,true);
clock.presentation(paused,0,32,ball);
assert.deepEqual(paused,offset);
for(let i=0;i<16;i++)if(i%4!==3)assert.equal(offset[i],0);
clock.reset();
assert.ok(!clock.travel.some(Boolean) && !clock.sums.some(Boolean));
