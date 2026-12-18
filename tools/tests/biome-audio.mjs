// Browser check for the real compressed bank and room changes on one context.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const root = new URL('../../',import.meta.url);
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  const p=await browser.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',route=>{
    const path = new URL(route.request().url()).pathname;
    if(path==='/')return route.fulfill({body:'<button>Enable sound</button>',contentType:'text/html'});
    const script=path==='/src/audio/sound.js';
    if(!script&&path!=='/assets/aaa/audiopack_v1.bin.gz')return route.abort();
    return route.fulfill({path:fileURLToPath(new URL((script?'.':'site')+path,root)),
      contentType:script?'application/javascript':'application/octet-stream'});
  });
  await p.goto('http://localhost/');
  await p.evaluate(async()=>{
    const {Sound}=await import('/src/audio/sound.js');
    window.audio=new Sound();
    document.querySelector('button').onclick=()=>window.audio.start();
  });
  await p.click('button');
  await p.waitForFunction(()=>window.audio._aaa && window.audio.ctx?.state==='running',null,{timeout:15000});
  const stats=await p.evaluate(async()=>{
    const a=window.audio;
    const bank=a._aaa,ctx=a.ctx;
    const profiles=[];
    for(const [i,id] of ['desert','prairie','snow','jungle'].entries()){
      a.setBiome(id);
      if(a.reverb.buffer!==bank.irs[i]||a.reverb.buffer.sampleRate!==ctx.sampleRate)throw Error('wrong room '+id);
      profiles.push(a.reverb.buffer.duration);
    }
    const levels=[];
    for(const b of [bank.wind,bank.water,bank.thunder]){
      const samples=b.getChannelData(0);let sq=0,peak=0;
      for(const s of samples){sq+=s*s;peak=Math.max(peak,Math.abs(s));}
      const rms=Math.sqrt(sq/samples.length);
      if(!(rms>.001&&peak<1))throw Error('invalid loop');
      levels.push({seconds:b.duration,rms,peak});
    }
    a.spell('sun',1,0);a.thunder(2,.7);a.setMix('monsters',.65);
    await ctx.close();
    return {profiles,levels,rate:ctx.sampleRate};
  });
  assert.deepEqual(errors,[]);console.log(stats);
} finally {await browser.close();}
