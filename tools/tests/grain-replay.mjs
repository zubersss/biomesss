// Regenerate the two fine-grain captures using the production WebGPU kernel.
// Follow the same 96 particles from each bank, including when they move
// outside the rotating point sample. Positions in the player are metres/256.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root=new URL('../../',import.meta.url);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='localhost')return route.abort();
    if(url.pathname==='/')return route.fulfill({body:'<title>Grain capture</title>',contentType:'text/html'});
    if(!/^\/(src|tools\/tests)\/[\w/-]+\.js$/.test(url.pathname))return route.abort();
    return route.fulfill({path:fileURLToPath(new URL('.'+url.pathname,root)),contentType:'text/javascript'});
  });
  const previous={};
  for(const phase of ['before','after']){
    await page.goto('http://localhost/?dawn=1&v=1224&grainmotion='+(phase==='after'?1:0));
    const tracks=await page.evaluate(async()=>{
      const [w,g,clock,flags]=await Promise.all([import('/src/gpu/wgsl/sim.js'),import('/tools/tests/powder.js'),
        import('/src/gpu/powder-clock.js'),import('/src/core/mobile.js')]);
      const {BANKS,BANK_SIZE,BASE_POOL,clearCounts}=clock;
      const adapter=await navigator.gpu.requestAdapter(),d=await adapter.requestDevice();
      const out={},errors=[];
      d.onuncapturederror=e=>errors.push(e.error.message);
      try {
        for(const mode of ['vortex','centre']){
          const {state,uniform,pool,counters,pipe,a,b,clock:timer,hold}=await g.powderFixture(d);
          const warm=64,frames=90,group=96,per=group*BANKS;
          const read=d.createBuffer({size:frames*per*32,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
          for(let n=0;n<warm+frames;n++){
            const frame=n-warm;
            state[7]=n;state[1]+=state[0];
            if(frame<72){
              if(mode==='centre')hold.set([96,9.74,96,6,79,1,1,1]);
              else state.set([96,96,8,70],w.SIM_WHIRLS);
            }else{
              hold.fill(0);state.fill(0,w.SIM_WHIRLS,w.SIM_WHIRLS+16);
            }
            timer.write(state,w.SIM_POWDER,n,state[0],w.SIM_CARRY+8,w.SIM_SWEEP);
            d.queue.writeBuffer(uniform,0,state);
            const enc=d.createCommandEncoder();clearCounts(enc,counters,n);
            const pass=enc.beginComputePass();
            pass.setPipeline(pipe);pass.setBindGroup(0,a);pass.setBindGroup(1,b);
            // No neighbour reads. The selected IDs match the full pool.
            pass.dispatchWorkgroups(8);pass.end();
            if(frame>=0)for(let k=0;k<BANKS;k++)
              enc.copyBufferToBuffer(pool,32*(BASE_POOL+BANK_SIZE*k+256),read,32*(frame*per+group*k),group*32);
            d.queue.submit([enc.finish()]);
          }
          await read.mapAsync(GPUMapMode.READ);
          const raw=new Float32Array(read.getMappedRange()),encoded=new Int16Array(frames*per*3);
          for(let frame=0;frame<frames;frame++)for(let j=0;j<per;j++){
            const k=frame*per+j,i=8*k,life=raw[i+3];
            if(!(life>0))throw Error('empty slot '+k);
            const age=(frame+warm+BANKS-Math.floor(j/group))%BANKS;
            const dt=(age-(flags.grainMotion&&(life===36||life===40)?BANKS-1:0))/30;
            for(let c=0;c<3;c++){
              const metres=raw[i+c]+dt*raw[i+c+4]-(c===1?0:96);
              if(!Number.isFinite(metres)||Math.abs(metres)>127)throw Error('invalid track');
              encoded[k*3+c]=Math.round(256*metres);
            }
          }
          read.unmap();read.destroy();pool.destroy();uniform.destroy();counters.destroy();
          out[mode]=Array.from(encoded);
        }
        if(errors.length)throw Error(errors.join('\n'));
        return out;
      }finally{d.destroy();}
    });
    for(const [mode,values] of Object.entries(tracks)){
      assert.equal(values.length,90*384*3);
      let jerk=0;
      for(let k=2*384*3;k<72*384*3;k++)
        jerk+=Math.abs(values[k]-2*values[k-1152]+values[k-2304]);
      if(phase==='before')previous[mode]=jerk;
      else assert.ok(jerk<previous[mode]*.7,mode+' large changes in speed');
      const path=new URL('site/compare/motion/tracks-'+mode+'-'+phase+'.bin',root);
      await writeFile(path,Buffer.from(Int16Array.from(values).buffer));
      console.log(mode,phase,'mean absolute second difference per axis in metres',jerk/(70*1152*256));
    }
  }
}finally{await browser.close();}
