// Real WGSL, banked simulation, no game or external server. Compare the
// actual storage contents to the counters and the fixed point draw budget.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=new URL('../../',import.meta.url);
const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.hostname!=='localhost')return route.abort();
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<title>Fusion test</title>'});
    if(!/^\/(src|tools\/tests)\/[\w/-]+\.js$/.test(u.pathname))return route.abort();
    return route.fulfill({path:fileURLToPath(new URL('.'+u.pathname,root)),contentType:'text/javascript'});
  });
  for(const params of ['&fusion=0&million=1','','&million=1']){
    await page.goto('http://localhost/?dawn=1&v=1232'+params);
    const result=await page.evaluate(async()=>{
      const [w,c,rig,draw,carry,flags,field]=await Promise.all([
        import('/src/gpu/wgsl/sim.js'),import('/src/gpu/powder-clock.js'),import('/tools/tests/powder.js'),
        import('/src/gpu/wgsl/powder.js'),import('/src/gpu/wgsl/carry.js'),import('/src/core/mobile.js'),
        import('/tools/tests/particle-field.js')]);
      const {BANKS,BANK_SIZE,POWDER_COUNT,BASE_POOL,RESIDENT,SAMPLE_ADVANCE,DRAW_BANK}=c;
      let calls=0,drawn=0;
      c.drawPowder({draw:n=>{drawn=n;calls++;}},{steps:11,powderTime:11});
      const coverage=new Uint8Array(BANK_SIZE);
      coverage.fill(1,0,RESIDENT);
      for(let tick=0;tick<245;tick++){
        for(let i=0;i<DRAW_BANK-RESIDENT;i++)
          coverage[RESIDENT+(tick*SAMPLE_ADVANCE+i)%(BANK_SIZE-RESIDENT)]=1;
      }
      const out={size:POWDER_COUNT,calls,drawn,covered:coverage.every(Boolean),slots:w.CENSUS_SLOTS};
      const adapter=await navigator.gpu.requestAdapter();
      const d=await adapter.requestDevice({requiredFeatures:[...adapter.features].filter(k=>k==='rg11b10ufloat-renderable')});
      const errors=[];d.onuncapturederror=e=>errors.push(e.error.message);
      try{
        const legacy=carry.legacyCarry(w.PARTICLE_CARRY);
        if(legacy.includes('Release is an impulse only')||w.directBankShader(false).includes('solid sphere'))
          throw Error('fallback contains new capture code');
        const code=[w.POWDER,w.directBankShader(false),w.PARTICLE_CARRY,legacy,
          draw.powderDraw(w.PARTICLE_STRUCT),draw.powderDraw(w.PARTICLE_STRUCT,false,false)];
        await Promise.all(code.map(async shader=>{
          const code=shader.replaceAll('STAGE_PERIOD','1.0').replaceAll('STAGE_PHASE','0');
          const info=await d.createShaderModule({code}).getCompilationInfo();
          for(const m of info.messages)if(m.type==='error')throw Error(m.lineNum+' '+m.message);
        }));
        if(!flags.wildPhysics)return out;
        if(!flags.million)await field.default(d);
        d.pushErrorScope('out-of-memory');
        const {state,uniform,pool,counters,pipe,a,b,clock,hold}=await rig.powderFixture(d);
        out.bytes=pool.size;
        out.bindingLimit=d.limits.maxStorageBufferBindingSize;
        if(pool.size>Math.min(d.limits.maxBufferSize,out.bindingLimit)||
          Math.ceil((BASE_POOL+POWDER_COUNT)/64)>d.limits.maxComputeWorkgroupsPerDimension)
          throw Error('Particle pool exceeds device limits');
        const bytes=POWDER_COUNT*32;
        const read=d.createBuffer({size:bytes+12*BANKS,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
        let frame=0;
        async function advance(frames,mode,age){
          hold.set([96,6,96,3,mode===1?24:5,1,mode,1,0,0,0,age]);
          for(let j=0;j<frames;j++,frame++){
            state[7]=frame;state[1]=frame/30;
            clock.write(state,w.SIM_POWDER,frame,state[0],w.SIM_CARRY+8,w.SIM_SWEEP);
            d.queue.writeBuffer(uniform,0,state);
            const enc=d.createCommandEncoder();
            c.clearCounts(enc,counters,frame);
            const pass=enc.beginComputePass();
            pass.setPipeline(pipe);pass.setBindGroup(0,a);pass.setBindGroup(1,b);
            pass.dispatchWorkgroups(Math.ceil(BANK_SIZE/64));pass.end();
            if(j===frames-1){
              enc.copyBufferToBuffer(pool,BASE_POOL*32,read,0,bytes);
              enc.copyBufferToBuffer(counters,128,read,bytes,12*BANKS);
            }
            d.queue.submit([enc.finish()]);
          }
          await read.mapAsync(GPUMapMode.READ);
          const buf=read.getMappedRange(),p=new Float32Array(buf,0,POWDER_COUNT*8),counts=new Uint32Array(buf,bytes);
          let live=0,moving=0,captured=0,core=0,sand=0,snow=0;
          for(let i=0;i<p.length;i+=8){
            if(!Number.isFinite(p[i]+p[i+1]+p[i+2]+p[i+3]+p[i+4]+p[i+5]+p[i+6]+p[i+7]))throw Error('Non-finite state');
            if(p[i+3]<=0)continue;
            live++;
            if(p[i+4]**2+p[i+5]**2+p[i+6]**2>.01)moving++;
            if((p[i]-96)**2+(p[i+1]-6)**2+(p[i+2]-96)**2<2.25)core++;
            if(p[i+3]>=36){
              captured++;
              if(Math.floor(p[i+7])===1)sand++;
              if(Math.floor(p[i+7])===2)snow++;
            }
          }
          for(let i=0;i<BANKS;i++){
            live-=counts[2*i];captured-=counts[2*i+1];moving-=counts[2*BANKS+i];
          }
          if(live||captured||Math.abs(moving)>1)throw Error('Counter discrepancy '+[live,captured,moving]);
          for(let i=0;i<BANKS;i++){
            live+=counts[2*i];captured+=counts[2*i+1];moving+=counts[2*BANKS+i];
          }
          read.unmap();
          return {live,moving,captured,core,sand,snow};
        }
        out.packed=await advance(64,1,2);
        // Reproduce engine.js's actual shared bindings, indirect card draws
        // and subsequent direct point list. The empty card pool ensures the
        // captured pixels must come from the banked grain shader itself.
        async function renderGrains(){
          const [{FRAME_FLOATS,GRAIN_FRAME},{L,uniformBuffer,layout,bindGroup,renderPipeline},
            {grainBuffer,CARD_COMMAND},{particleDrawShader,PART_CARD_BYTES}]=await Promise.all([
            import('/src/gpu/wgsl/common.js'),import('/src/gpu/util.js'),
            import('/src/gpu/wgsl/grain-draw.js'),import('/src/gpu/wgsl/particles.js')]);
          const frame=uniformBuffer(d,'frame',FRAME_FLOATS),f=frame.data;
          f[0]=2;f[5]=2;f[12]=-192;f[13]=-12;f[14]=4;f[15]=8;
          f.set([96,6,108,2],32);f.set([1,1,1,1,.23,.48,.8,0,.8,.94,1,0],40);
          f[73]=1/30;
          clock.presentation(f,GRAIN_FRAME,frameCount,null);
          d.queue.writeBuffer(frame,0,f);
          const img=d.createTexture({format:'rgba8unorm',size:[4,4,2],usage:GPUTextureUsage.TEXTURE_BINDING});
          const view=img.createView(),sampler=d.createSampler();
          const l0=layout(d,'frame',[L.ubo(0,'vf'),L.tex(1,'vf','float','2d-array'),L.samp(2,'vf')]);
          const l1=layout(d,'particles draw',[L.buf(0,'v',true),L.tex(1,'f','float','2d-array'),L.samp(2,'f'),
            L.buf(3,'v',true),L.buf(4,'v',true),L.tex(5,'f','float','2d-array')]);
          const ids=grainBuffer(d,BASE_POOL);
          const cards=d.createBuffer({size:BASE_POOL*PART_CARD_BYTES,usage:GPUBufferUsage.STORAGE});
          const g0=bindGroup(d,'frame',l0,[frame,view,sampler]);
          const g1=bindGroup(d,'particles draw',l1,[pool,view,sampler,cards,ids,view]);
          const formats=['rgba16float'];
          if(d.features.has('rg11b10ufloat-renderable'))formats.push('rg11b10ufloat');
          const pixels={};
          for(const format of formats){
            const blend={srcFactor:'one',dstFactor:'one-minus-src-alpha'};
            const desc={targets:[{format,blend:{color:blend,alpha:blend}}],
              depth:{format:'depth32float',depthWriteEnabled:false,depthCompare:'greater'}};
            const [main,points]=await Promise.all([
              renderPipeline(d,'particles draw',[l0,l1],particleDrawShader(),{...desc,topology:'triangle-strip'}),
              renderPipeline(d,'individual grains',[l0,l1],draw.powderDraw(w.PARTICLE_STRUCT),{...desc,topology:'point-list'})]);
            const stride=format==='rgba16float'?8:4,n=128;
            const color=d.createTexture({format,size:[n,n],usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
            const z=d.createTexture({format:'depth32float',size:[n,n],usage:GPUTextureUsage.RENDER_ATTACHMENT});
            const output=d.createBuffer({size:stride*n*n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
            const enc=d.createCommandEncoder(),pass=enc.beginRenderPass({
              colorAttachments:[{view:color.createView(),loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'}],
              depthStencilAttachment:{view:z.createView(),depthLoadOp:'clear',depthClearValue:0,depthStoreOp:'discard'}});
            pass.setPipeline(main);pass.setBindGroup(0,g0);pass.setBindGroup(1,g1);
            pass.drawIndirect(ids,4*CARD_COMMAND);pass.drawIndirect(ids,0);
            pass.setPipeline(points);c.drawPowder(pass,{steps:frameCount,powderTime:30});pass.end();
            enc.copyTextureToBuffer({texture:color},{buffer:output,bytesPerRow:stride*n},[n,n]);
            d.queue.submit([enc.finish()]);
            await output.mapAsync(GPUMapMode.READ);
            const data=new Uint32Array(output.getMappedRange());
            let lit=0;
            for(let i=0;i<data.length;i+=stride/4)if(data[i])lit++;
            if(lit<400)throw Error('Missing particle draw on '+format+' frame');
            pixels[format]=lit;
            output.unmap();output.destroy();color.destroy();z.destroy();
          }
          img.destroy();cards.destroy();frame.destroy();ids.destroy();
          return pixels;
        }
        const frameCount=frame;
        out.lit=await renderGrains();
        out.gentle=await advance(4,2,.04);
        out.loose=await advance(4,2,1.5);
        out.released=await advance(4,2,3.6);
        // Reuse this compiled bank after the lifecycle checks. Reset the
        // same 64 test grains before every dispatch to cancel seed drift.
        const {powerReach}=await import('/src/core/power-reach.js');
        const input=new Float32Array(64*8);
        const base=w.SIM_HEAD,probe=base+8*12+16;
        for(let k=0;k<64;k++)input.set([98,4,96,16,2,0,0,[1,2,5,6][k%4]+.52],8*k);
        async function single(k,s=1,mode=0,dx=0,far=false){
          state.fill(0);state.set([1/30,2,3,64]);state[15]=1;
          state[w.SIM_POWDER+3]=4/30;
          const x=far?20:96,slot=4; // exercise a nonzero pulse index
          if(k==='mist'){
            state.set([x,96,9,s],w.SIM_FOGS+4*slot);
            state[probe+7]=slot+1;
          }else{
            state.set([x,96,9,k,dx,0,s,mode,x,96,4,0],base+12*slot);
            if([2,3,5,6,7,9].includes(k))state[probe+6]=slot+1;
            if(k===15)state[w.SIM_WORLD+3]=slot+1;
            if(k===16)state[w.SIM_MORE]=1;
          }
          powerReach(state,w.SIM_SPLASH+8,state.subarray(base,base+96),null,state.subarray(w.SIM_STREAMS,w.SIM_STREAMS+32));
          d.queue.writeBuffer(pool,BASE_POOL*32,input);
          d.queue.writeBuffer(uniform,0,state);
          const enc=d.createCommandEncoder();
          c.clearCounts(enc,counters,0);
          const pass=enc.beginComputePass();
          pass.setPipeline(pipe);pass.setBindGroup(0,a);pass.setBindGroup(1,b);
          pass.dispatchWorkgroups(1);pass.end();
          enc.copyBufferToBuffer(pool,BASE_POOL*32,read,0,input.byteLength);
          d.queue.submit([enc.finish()]);
          await read.mapAsync(GPUMapMode.READ,0,input.byteLength);
          const moved=new Float32Array(read.getMappedRange(0,input.byteLength).slice(0));
          read.unmap();
          if(!moved.every(Number.isFinite))throw Error('Nonfinite response '+k);
          for(let i=7;i<moved.length;i+=8)if(Math.floor(moved[i])!==Math.floor(input[i]))throw Error('Changed material');
          return moved;
        }
        const ref=await single(0),burn=await single(2,2200,1),jet=await single(3,1,0,1);
        const freeze=await single(5,1,1),bolt=await single(6),rain=await single(7),bloom=await single(9);
        const fog=await single('mist'),shock=await single(15,1,2);
        const lift=await single(4,3),press=await single(4,4,1),slow=await single(16,.72),rewind=await single(16,1,2);
        const equal=x=>x.every((v,i)=>v===ref[i]);
        const meanY=(m,slot)=>{
          let sum=0;
          for(let i=slot;i<64;i+=4)sum+=m[i*8+5];
          return sum/16;
        };
        out.response={
          gritFallsFirst:meanY(ref,0)<meanY(ref,1)&&meanY(ref,0)<meanY(ref,2),
          flame:burn[21]>ref[21]+1&&burn[21]-ref[21]>burn[5]-ref[5],
          wash:jet[4]>ref[4]&&jet[5]<ref[5]&&rain[21]<ref[21],
          frost:freeze[28]<ref[28]*.4&&freeze[12]<ref[12]*.4,
          spark:bolt[4]>ref[4]+1&&bolt[5]>ref[5],
          petals:bloom[21]>ref[21]&&bloom[5]===ref[5],
          mist:fog[20]<ref[20]&&fog[4]===ref[4],
          gravity:lift[5]>0&&press[5]<ref[5],
          shock:shock[4]>ref[4]+1&&shock[5]>ref[5],
          time:slow[3]>ref[3]&&rewind[0]===input[0]&&rewind[3]===input[3],
          distant:equal(await single(2,2200,1,0,true))&&equal(await single('mist',1,0,0,true)),
          snuffed:equal(await single(2,1,3))
        };
        for(let i=0;i<64;i++)input.set([98,-1,96,16,0,-.15,0,7.52],i*8);
        const soil=await single(0);
        out.response.noPhantomBounce=Math.abs(soil[5])<.001;
        const memoryError=await d.popErrorScope();
        if(memoryError)throw Error(memoryError.message);
        if(errors.length)throw Error(errors.join('\n'));
        return out;
      }finally{d.destroy();}
    });
    console.log(params||'default',result);
    const n=params==='&million=1'?1000000:500000;
    assert.equal(result.size,n);assert.equal(result.drawn,102400);
    assert.equal(result.calls,1);assert.ok(result.covered);
    if(params.includes('fusion=0')){assert.equal(result.slots,40);continue;}
    assert.equal(result.slots,44);
    assert.equal(result.bytes,32*(65536+n));
    assert.ok(result.bytes<=result.bindingLimit);
    assert.equal(result.packed.live,n);assert.equal(result.packed.captured,n);
    assert.ok(result.packed.moving>n*.99&&result.packed.core>n*.15);
    assert.ok(result.packed.sand>n*.4&&result.packed.snow>n*.4);
    assert.ok(result.gentle.captured>n*.99);
    assert.ok(result.loose.captured<result.gentle.captured&&result.loose.sand<result.loose.snow);
    assert.equal(result.released.captured,0);assert.equal(result.released.live,n);
    for(const [key,ok] of Object.entries(result.response))assert.ok(ok,key);
  }
}finally{await browser.close();}
