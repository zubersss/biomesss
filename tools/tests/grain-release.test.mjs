// Short holds, immediate interruption and rapid repeats at world coordinates
// far from the origin. Run against real WGSL and the four-bank game clock.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root=new URL('../../',import.meta.url);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist']});
try {
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='localhost')return route.abort();
    if(url.pathname==='/')return route.fulfill({body:'<title>Gather release</title>',contentType:'text/html'});
    if(!/^\/(src|tools\/tests)\/[\w/-]+\.js$/.test(url.pathname))return route.abort();
    return route.fulfill({path:fileURLToPath(new URL('.'+url.pathname,root)),contentType:'text/javascript'});
  });
  for(const params of ['v=1229','v=1230','v=1230&grainflow=0']){
    await page.goto('http://localhost/?dawn=1&'+params);
    const summary=await page.evaluate(async ()=>{
      const [w,g,c,{ParticleBall},{powerReach},flags]=await Promise.all([
        import('/src/gpu/wgsl/sim.js'),import('/tools/tests/powder.js'),import('/src/gpu/powder-clock.js'),
        import('/src/game/particle-ball.js'),import('/src/core/power-reach.js'),import('/src/core/mobile.js')]);
      const adapter=await navigator.gpu.requestAdapter(),d=await adapter.requestDevice();
      const errors=[];
      d.onuncapturederror=e=>errors.push(e.error.message);
      try{
        const {BANKS,BANK_SIZE,BASE_POOL,RESIDENT}=c;
        const slots=512,frames=111,bytes=slots*32;
        // Both worlds have identical flat sand and wind. Compare shots
        // facing opposite bearings from the local (0,0) corner.
        async function capture(x,z){
          const {state,uniform,pool,pipe,a,b,clock,hold}=await g.powderFixture(d);
          const read=d.createBuffer({size:bytes*frames,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
          const ball=new ParticleBall(),steps=new Float32Array(frames*BANKS*4);
          const pw={b:state.subarray(w.SIM_HEAD,w.SIM_HEAD+96),hole:{on:false},pulses:[],
            _height:()=>0,timeAt:()=>({scale:1}),windAt:()=>[.28,0]};
          state[2]=48; // 64 cells span the same 3072 m moving terrain window.
          state.set([x,7,z+10],20);
          state.set([9216,9600],w.SIM_WORLD);
          let maxCarry=0,shift=0;
          for(let t=0;t<frames;t++){
            if(t===27){
              // Move the map by one window increment mid-hold. As in
              // SHIFT_PARTICLES, move only live slots and retain velocity.
              shift=384;ball.shift(0,-shift);
              state[w.SIM_WORLD+1]-=shift;
              state[22]+=shift;
              await read.mapAsync(GPUMapMode.READ);
              const previous=new Float32Array(read.getMappedRange().slice(bytes*(t-BANKS),bytes*t));
              read.unmap();
              for(let i=0;i<previous.length;i+=8)if(previous[i+3]>0)previous[i+2]+=shift;
              for(let k=0;k<BANKS;k++)d.queue.writeBuffer(pool,
                32*(BASE_POOL+(t+k)%BANKS*BANK_SIZE+RESIDENT),previous.buffer,k*bytes,bytes);
            }
            const active=t<8 || t>=22&&t<36 || t>=42&&t<52 || t>=56&&t<64 || t>=68&&t<78;
            const aim=x+(t<42?0:t<56?2:t<68?-2:4);
            state[7]=t; state[1]=t/30; state[15]=active?2:1;
            pw.b.fill(0);
            if(active)pw.b.set([aim,z+shift,4,4,0,0,21,2,aim,z+shift,0,0]);
            else if(t===36)ball.reset(); // interrupted, without the drift field
            else ball.release();
            ball.step(pw,1/30);
            hold.set(ball.data);
            if(flags.localForces)powerReach(state,w.SIM_SPLASH+8,pw.b,null,state.subarray(w.SIM_STREAMS,w.SIM_STREAMS+32));
            if(flags.grainFlow)clock.presentation(steps,4*t*BANKS,t,ball);
            clock.match(0,ball.discontinuous);
            clock.write(state,w.SIM_POWDER,t,1/30,w.SIM_CARRY+8,w.SIM_SWEEP);
            for(let k=4*t*BANKS;k<4*(t+1)*BANKS;k++)if(k%4!==3)maxCarry=Math.max(maxCarry,Math.abs(steps[k]));
            d.queue.writeBuffer(uniform,0,state);
            const enc=d.createCommandEncoder(),pass=enc.beginComputePass();
            pass.setPipeline(pipe);pass.setBindGroup(0,a);pass.setBindGroup(1,b);
            pass.dispatchWorkgroups((slots+RESIDENT)/64);pass.end();
            // The active bank is sampled just after its update. No neighbour reads.
            enc.copyBufferToBuffer(pool,32*(BASE_POOL+t%BANKS*BANK_SIZE+RESIDENT),read,bytes*t,bytes);
            d.queue.submit([enc.finish()]);
          }
          await read.mapAsync(GPUMapMode.READ);
          const records=new Float32Array(read.getMappedRange().slice(0));
          read.unmap();read.destroy();pool.destroy();
          return {records,bits:new Uint32Array(records.buffer),steps,x,z,maxCarry};
        }
        const left=await capture(272,2581),right=await capture(1328,268);
        let live=0,maxRadius=0,displayRadius=0,peakSpeed=0,released=0,biasX=0,biasZ=0;
        for(let t=0;t<frames;t++)for(let j=0;j<slots;j++){
          const i=8*(t*slots+j);
          for(const {records:p,bits,steps,x,z} of [left,right]){
            if(p[i+3]<=0)continue;
            live++;
            const dx=p[i]-x,dz=p[i+2]-z-(t>=27?384:0);
            maxRadius=Math.max(maxRadius,Math.hypot(dx,dz));
            peakSpeed=Math.max(peakSpeed,Math.hypot(p[i+4],p[i+5],p[i+6]));
            // Check all four visible positions on the last held chord.
            if(flags.grainFlow&&p[i+3]===40)for(let f=t;f<Math.min(frames,t+BANKS);f++){
              const k=4*(f*BANKS+t%BANKS);
              const dt=(bits[i+7]&1023)*steps[k+3]/3840;
              displayRadius=Math.max(displayRadius,Math.hypot(dx+dt*p[i+4]+steps[k],dz+dt*p[i+6]+steps[k+2]));
            }
          }
          if(t<36 || t>=40)continue;
          const a=left.records,b=right.records,prev=i-8*slots*BANKS;
          if(a[prev+3]!==40 || b[prev+3]!==40)continue;
          released++;
          biasX+=a[i+4]-b[i+4];
          biasZ+=a[i+6]-b[i+6];
        }
        if(errors.length)throw Error(errors.join('\n'));
        return {live,maxRadius,displayRadius,peakSpeed,released,maxCarry:Math.max(left.maxCarry,right.maxCarry),
          directionalBias:Math.hypot(biasX,biasZ)/released};
      }finally { d.destroy(); }
    });
    console.log(params,summary);
    assert.ok(summary.live>40000&&summary.released>100,'expected a populated Gather');
    assert.ok(summary.maxRadius<40 && summary.peakSpeed<65,'escaped the local field');
    assert.ok(summary.displayRadius<16,'presented grain left the held ball');
    assert.ok(summary.maxCarry<4.1,'clock followed a discontinuous jump');
    assert.ok(summary.directionalBias<.05,'interrupted Gather responds to the map origin');
  }
}finally{await browser.close();}
