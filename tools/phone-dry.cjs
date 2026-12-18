// Exercise the built site, two real map loads, calibrated GPU pipelines,
// all scripted inputs and the final report. Accelerated frames have no
// benchmark value. Run after node tools/build.mjs from the project root.
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-webgpu','--enable-features=Vulkan',
    '--use-vulkan=swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist']});
  try{
    const p=await b.newPage({viewport:{width:749,height:298},hasTouch:true});
    await p.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.hostname!=='localhost'||u.pathname.includes('..'))return route.abort();
      const fn=path.join('dist',u.pathname==='/'?'index.html':u.pathname);
      return fs.existsSync(fn)?route.fulfill({path:fn}):route.fulfill({status:404,body:'missing'});
    });
    p.on('pageerror',e=>console.log('Error',e.message));
    p.on('console',m=>{if(['warning','error','log'].includes(m.type()))console.log(m.text().slice(0,250))});
    await p.goto('http://localhost/?bench=all&dawn=1&particlepath=basic&fs=0');
    const shots=process.argv.includes('--shots');
    if(shots){
      fs.mkdirSync('shots',{recursive:true});
      await p.exposeFunction('capturePhoneFrame',(key,image)=>fs.writeFileSync('shots/phone-'+key+'.png',Buffer.from(image.split(',')[1],'base64')));
    }
    const data=await p.evaluate(async shots=>{
      const g=window.__game,seen=[],wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const captures=new Set();
      let original,loaded;
      let clock=performance.now(),last,frames=0;
      const deadline=clock+720000;
      g.setClock(()=>clock);
      while(!window.__benchReport && frames<7000){
        if(performance.now()>deadline)throw Error('Stalled at '+document.querySelector('#phoneProgress').textContent);
        if(document.querySelector('#message').style.display==='flex')throw Error(document.querySelector('#msgDetail').textContent.slice(0,500));
        const bench=g.bench;
        if(!bench?.running){await wait(50);continue}
        if(last!==bench){
          last=bench;
          g.pacer.stop();
          g.pause(false);
          const label=g.map.meta.id+(bench.combat?' combat':'');
          console.log('stage',label,bench.duration);
          seen.push(label);
          if(loaded!==g.engine){
            loaded=g.engine;original=g.engine.frame.bind(g.engine);
            g.engine.frame=function(){this.frameNo++;};
          }
          g.engine.sim.probeReady=false;
        }
        if(g.gpu.readback?.busy){await wait(20);continue;}
        clock+=1000/30;
        g.pacer.onFrame(clock,1000/30);
        if(shots&&bench.running){
          const t=bench.elapsed-bench.segStart,seg=bench.script[bench.segIndex];
          const key=seg.hover>=200&&t>2?'alt-'+seg.hover:!bench.combat?'':
            bench.segIndex===0&&t>2.2?'charge':bench.segIndex===1&&t>1?'fire':
            bench.segIndex===2&&t>3.93?'eclipse':bench.segIndex===3&&t>1.21?
            (t>5.55?'rubble':t>3.28?'fall':t>2.14?'split':'tower'):'';
          if(key&&!captures.has(key)){
            captures.add(key);
            console.log('rendering',key);
            original(g.scene);
            await g.gpu.device.queue.onSubmittedWorkDone();
            while(g.gpu.readback?.busy)await wait(15);
            await window.capturePhoneFrame(key,document.querySelector('#view').toDataURL());
          }
        }
        if(++frames%300===0){
          console.log('frame',frames,bench.segIndex,bench.elapsed,document.hidden);
          await wait(0);
        }
      }
      return {seen,report:window.__benchReport,display:document.querySelector('#reportText').value,
        visible:document.querySelector('#report').style.display};
    },shots);
    console.log(data.report);
    assert.deepEqual(data.seen,['prairie','prairie combat','desert']);
    assert.equal(data.report,data.display);
    assert.equal(data.visible,'flex');
    assert.match(data.report,/COMPLETE/);
    assert.equal(data.report.match(/short holds 2\/2 · wide throws 1 · second pull yes · traveling Whirl yes/g)?.length,2);
    assert.equal(data.report.match(/Errors · none/g)?.length,3);
    assert.doesNotMatch(data.report,/NaN|undefined|Infinity/);
    await p.click('#reportClose');
    await p.waitForSelector('#start',{state:'visible'});
    console.log('Rehearsal complete. Ignore the synthetic frame times.');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
