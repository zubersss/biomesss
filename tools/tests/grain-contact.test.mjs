// Exercise the real GPU solver in-memory, with an identical state for each
// A/B. Add --full for the existing 500k lifecycle and idle pool assertions.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root=new URL('../../',import.meta.url);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist']});
try {
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.hostname!=='localhost')return route.abort();
    if(u.pathname==='/')return route.fulfill({body:'<title>Grain contact</title>',contentType:'text/html'});
    if(!/^\/(src|tools\/tests)\/[\w/-]+\.js$/.test(u.pathname))return route.abort();
    return route.fulfill({path:fileURLToPath(new URL('.'+u.pathname,root)),contentType:'text/javascript'});
  });
  const runs=[];
  for(const mode of ['off','on','fallback']){
    await page.goto('http://localhost/?dawn=1&v=1230&graincontact='+(mode==='off'?0:1));
    const result=await page.evaluate(async ({fallback,full})=>{
      const [w,g,c,flags,draw,{powerReach}]=await Promise.all([import('/src/gpu/wgsl/sim.js'),
        import('/tools/tests/powder.js'),import('/src/gpu/powder-clock.js'),import('/src/core/mobile.js'),
        import('/src/gpu/wgsl/powder.js'),import('/src/core/power-reach.js')]);
      const adapter=await navigator.gpu.requestAdapter(),d=await adapter.requestDevice();
      const errors=[];
      d.onuncapturederror=e=>errors.push(e.error.message);
      try {
        // A rejected optimized pipeline has to revert both endpoints even
        // when graincontact is requested in the URL.
        const solver=fallback?w.directBankShader(false):w.POWDER;
        const code=fallback?draw.powderDraw(w.PARTICLE_STRUCT,false,false):draw.powderDraw(w.PARTICLE_STRUCT);
        const kernel=solver.replaceAll('STAGE_PERIOD','1.0').replaceAll('STAGE_PHASE','0');
        const infos=await Promise.all([code,kernel].map(code=>d.createShaderModule({code}).getCompilationInfo()));
        for (const info of infos) for (const msg of info.messages) if(msg.type==='error')
          throw Error(msg.lineNum+' '+msg.message);
        if(fallback && (/riseCode|grainStamp|flightProfile/.test(solver) || code.includes('grainPosition')))
          throw Error('legacy path includes optimized motion');
        const rig=await g.powderFixture(d,{kernel:solver,splitFloor:true});
        const {state,uniform,pool,pipe,a,b,hold}=rig;
        // The left half is level at 20/255. The right half is at zero.
        // Use a shorter cell for the slope check, with the same height taps.
        const count=2048,off=32*c.BASE_POOL,seed=new Float32Array(count*8);
        const read=d.createBuffer({size:seed.byteLength,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
        const centre=57,bed=20/255+0.018,dt=4/30;
        const brushes=state.subarray(w.SIM_HEAD,w.SIM_HEAD+96);
        const streams=state.subarray(w.SIM_STREAMS,w.SIM_STREAMS+32);
        function load(x,y,life,vx,vy){
          for(let k=0;k<count;k++)seed.set([x,y,x,life,vx,vy,0,1.5+k%2],k*8);
          d.queue.writeBuffer(pool,off,seed);
        }
        async function run(n){
          // Repeat bank 0 only. All slots are independent, with the same
          // 4/30 s integration interval as in a 30 Hz game.
          state[15]=1; // analytical gravity, falling at 1 g
          if(flags.localForces)powerReach(state,w.SIM_SPLASH+8,brushes,null,streams);
          state.set(hold.subarray(8,11),w.SIM_POWDER);
          state[w.SIM_POWDER+3]=dt;
          const enc=d.createCommandEncoder();
          d.queue.writeBuffer(uniform,0,state);
          const pass=enc.beginComputePass();
          pass.setPipeline(pipe); pass.setBindGroup(0,a); pass.setBindGroup(1,b);
          for(let i=0;i<n;i++)pass.dispatchWorkgroups(count/64);
          pass.end();
          enc.copyBufferToBuffer(pool,off,read,0,seed.byteLength);
          d.queue.submit([enc.finish()]);
          await read.mapAsync(GPUMapMode.READ);
          const slots=new Float32Array(read.getMappedRange().slice(0));
          read.unmap();
          if(!slots.every(Number.isFinite))throw Error('nonfinite grain');
          return slots;
        }
        function pair(slots,measure){
          const out=[0,0];
          for(let i=0;i<count;i++)out[i%2]+=measure(slots,i*8)/(count/2);
          return out;
        }
        const held=(s,i)=>+(s[i+3]===40),speed=(s,i)=>Math.hypot(s[i+4],s[i+5],s[i+6]);
        const result={enabled:flags.grainContact&&!fallback,fallback};
        load(centre+0.9,8,40,0,0);
        hold.set([centre,8,centre,3,9,1,1,1]);
        const packed=await run(5);
        hold.set([centre+3,8,centre,3,9,1,3,1,3]);
        const toss=await run(1);
        // Exclude kind's packed light and contact metadata. Fallback
        // uses all the fractional bits for light, with no bank timestamp.
        result.cast=[packed,toss].map(s=>new Uint32Array(s.buffer).reduce((h,x,i)=>
          Math.imul(h^(i%8===7?Math.floor(s[i]):x),16777619),2166136261));
        load(centre+0.9,8,40,0,0);
        hold.set([centre,8,centre,3,9,1,2,1,0,0,0,1.32]);
        result.held=pair(await run(1),held);
        hold.fill(0);
        // Aiming through a time field can carry an entire bank 4 m in
        // 1/60 s of local time. A cancelled hold must not launch a jet.
        // A deliberate throw with the same heading must keep its momentum.
        load(centre,12,40,240,0);
        result.cancel=pair(await run(1),speed);
        load(centre,12,44,80,0);
        result.launched=pair(await run(1),speed);
        load(centre,12,12,10,0);
        const flying=await run(3);
        result.air=pair(flying,(s,i)=>s[i+4]);
        result.fall=pair(flying,(s,i)=>-s[i+5]);
        load(centre,bed+0.4,12,4,-7);
        const landed=await run(1);
        result.rebound=pair(landed,(s,i)=>s[i+5]);
        const bits=new Uint32Array(landed.buffer);
        let maxError=0;
        if(result.enabled)for(let i=0;i<landed.length;i+=8){
          const word=bits[i+7],e=((word>>11)&63)-31;
          if(!(word&1024))throw Error('expected contact');
          maxError=Math.max(maxError,Math.abs(landed[i]-landed[i+4]*dt-centre),
            Math.abs(landed[i+1]-e*Math.abs(e)/256-bed-0.4));
        }
        result.maxError=maxError;
        const rest=await run(35);
        result.speed=pair(rest,speed);
        result.distance=pair(rest,(s,i)=>s[i]-centre);
        result.live=pair(rest,(s,i)=>+(s[i+3]>0));
        // Subject exactly the same settled pile to lift and crosswind.
        // Keep the production brush and the conservative power bounds.
        brushes.set([centre,centre,16,4,0,0,3,0,centre,centre,0,0]);
        result.lift=pair(await run(2),(s,i)=>+(s[i+1]>bed+.08 && s[i+5]>.5));
        brushes.fill(0);
        d.queue.writeBuffer(pool,off,rest);
        streams.set([centre,centre,20,24,1,0,0,0]);
        state[w.SIM_EXTRA+14]=1;
        result.gust=pair(await run(2),(s,i)=>+(s[i+4]>2));
        streams.fill(0);
        state[w.SIM_EXTRA+14]=0;
        result.resettled=pair(await run(20),speed);
        hold.set([centre,4,centre,4,18,1,1,1]);
        result.recaptured=pair(await run(1),held);
        hold.fill(0);
        // Grades of 65%, 87% and 121%. The last exceeds the 100% slope
        // clamp. Momentum should diminish as the grains reach the flat.
        result.slopes=[];
        for(const cell of [.12,.09,.065]){
          state[2]=cell;
          const start=32*state[2];
          load(start,bed-10/255,12,0,0);
          const downhill=pair(await run(1),(s,i)=>s[i+4]);
          const stop=await run(15);
          result.slopes.push({downhill,speed:pair(stop,speed),live:pair(stop,(s,i)=>+(s[i+3]>0))});
        }
        if (full) {
          const p=await g.default(d);
          result.full={held:p.packed.locked,idle:p.rest.live,throw:p.t.moving};
        }
        if(errors.length)throw Error(errors.join('\n'));
        return result;
      } finally { d.destroy(); }
    },{fallback:mode==='fallback',full:mode==='on'&&process.argv.includes('--full')});
    runs.push(result);
    console.log(JSON.stringify(result));
  }
  const [before,after,fallback]=runs;
  assert.equal(before.enabled,false); assert.equal(after.enabled,true);
  assert.equal(fallback.fallback,true);
  assert.deepEqual({...fallback,fallback:false},before,'cheap solver diverged from original physics');
  assert.deepEqual(after.cast,before.cast,'held and thrown motion unchanged');
  for(const sample of [before,after,fallback]){
    assert.ok(sample.cancel.every(v=>v<18),'fast aim became a jet on release');
    assert.ok(sample.launched.every(v=>v>22),'throw lost its momentum');
  }
  assert.ok(after.held[0]<before.held[0] && after.held[1]>before.held[1]);
  assert.ok(after.air[0]>after.air[1] && after.fall[0]>2*after.fall[1],
    'sand should carry farther and fall faster than snow');
  assert.ok(after.rebound[0]>0.5 && after.rebound[1]<0.01);
  // On the steep test patch both can slide. Cohesive snow should creep
  // much more slowly than sand. Both must come to rest on level ground.
  for(const {downhill,speed,live} of after.slopes){
    assert.ok(downhill[1]>0 && downhill[0]>2*downhill[1]);
    assert.ok(speed.every(x=>x<.02),'runaway downhill motion');
    assert.deepEqual(live,[1,1]);
  }
  assert.ok(after.distance[0]>after.distance[1]);
  assert.ok(after.speed.every(x=>x<0.01));
  assert.deepEqual(after.lift,[1,1],'settled grains must respond to gravity');
  assert.deepEqual(after.gust,[1,1],'settled grains must respond to strong wind');
  assert.ok(after.resettled.every(x=>x<.01),'gust must not cause endless sliding');
  assert.ok(after.maxError<0.05);
  assert.deepEqual(after.live,[1,1]); assert.deepEqual(after.recaptured,[1,1]);
} finally { await browser.close(); }
