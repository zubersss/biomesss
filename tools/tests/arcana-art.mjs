// node tools/tests/arcana-art.mjs [output.png]
// Real game pipelines and transforms in a single offscreen pass. No map,
// benchmark, full game, external server, audio or saved player progress.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root=new URL('../../',import.meta.url);
const browser=await chromium.launch({headless:true,channel:'chrome',
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist','--enable-features=Vulkan']});
try{
  const p=await browser.newPage();
  await p.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='localhost')return route.abort();
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<title>Spell test</title>'});
    if(!/^\/(src|tools\/tests)\/[\w/-]+\.js$/.test(url.pathname))return route.abort();
    return route.fulfill({path:fileURLToPath(new URL('.'+url.pathname,root)),contentType:'text/javascript'});
  });
  await p.goto('http://localhost/?dawn=1');
  const report=await p.evaluate(async capture=>{
    const adapter=await navigator.gpu.requestAdapter();
    if(!adapter)throw Error('WebGPU unavailable');
    const d=await adapter.requestDevice({
      requiredFeatures:[...adapter.features].filter(x=>x==='rg11b10ufloat-renderable')
    });
    const errors=[];
    d.onuncapturederror=e=>errors.push(e.error.message);
    const {default:compile}=await import('/tools/tests/arcana-gpu.js');
    const {formats}=await compile(d);
    const {L,uniformBuffer,layout,bindGroup}=await import('/src/gpu/util.js');
    const {ArcanaDraw}=await import('/src/gpu/arcana.js');
    const {QUADS}=await import('/src/gpu/wgsl/arcana.js');
    const {FRAME_FLOATS}=await import('/src/gpu/wgsl/common.js');
    const lFrame=layout(d,'camera',[L.ubo(0,'vf')]);
    const frame=uniformBuffer(d,'frame',FRAME_FLOATS),u=frame.data;
    // 40 metres square. Identity camera at z=150, looking down -Z.
    u[0]=u[5]=.05;u[10]=-.001;u[14]=.5;u[15]=1;
    u[34]=150;u[35]=1.66;u[75]=.00035;u[76]=1;u[81]=1;
    u.set([.98,.91,.8,1,.09,.29,.83,0,.49,.72,.98,0],40);
    u.set([.11,.42,.038,0,.24,.32,.05,1],256);
    const bind=bindGroup(d,'frame',lFrame,[frame]);
    d.queue.writeBuffer(frame,0,u);
    const spell=new ArcanaDraw({device:d,lFrame});
    await spell.load('rgba16float',{format:'depth32float',depthWriteEnabled:true,depthCompare:'greater'});
    const rows=[],add=(type,r,tint=0,dx=0,dy=0,dz=0,phase=.45,ox=0,oy=0)=>{
      const i=rows.length;
      rows.push({type,r,tint,x:-15+(i%4)*10+ox,y:15-Math.floor(i/4)*10+oy,z:0,
        dx,dy,dz,alpha:1,flat:false,phase});
    };
    add(0,4.7,1);add(1,4.15);add(2,4.5);add(3,4.,1,0,1);
    add(4,4.7,1);add(5,4.6,0,0,0,1,.46,0,-2.7);
    add(6,.37,1,0,-9,0,.41,0,4.5);add(7,.24,2,8,-4,0,.4,-4,2);
    add(8,.8,0,8,2,0,.4,-4,-1);add(9,1.27,0,0,0,-1);
    add(10,4.9);add(11,3.6,0,0,0,0,.39);
    add(12,.20,2,8,.5,0,.53,-4,-1);add(0,4.7,2);
    add(2,2.7,0,.46,-.89,0,.74,0,-1.6);add(3,4.,1,0,-1);
    const scene={effects:rows,count:rows.length,keep:{n:0}};
    const cam={x:0,y:0,z:150,dx:0,dy:0,dz:-1,yaw:0,proj:u};
    spell.prepare(scene,cam);
    const count=rows.reduce((n,e)=>n+QUADS[e.type],0);
    if(spell.n!==count||count>512||!spell.ubo.data.every(Number.isFinite))throw Error('Invalid effect batch');
    const w=768,h=768;
    const tex=d.createTexture({size:[w,h],format:'rgba16float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
    const z=d.createTexture({size:[w,h],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT});
    const reader=d.createBuffer({size:w*h*8,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=d.createCommandEncoder(),pass=enc.beginRenderPass({
      colorAttachments:[{view:tex.createView(),clearValue:[.04,.053,.071,1],loadOp:'clear',storeOp:'store'}],
      depthStencilAttachment:{view:z.createView(),depthClearValue:0,depthLoadOp:'clear',depthStoreOp:'discard'}
    });
    const work={draws:0,tris:0};
    pass.setBindGroup(0,bind);spell.draw(pass,work);pass.end();
    if(work.draws!==1||work.tris!==2*count)throw Error('Extra passes or dropped effects');
    enc.copyTextureToBuffer({texture:tex},{buffer:reader,bytesPerRow:w*8},[w,h]);d.queue.submit([enc.finish()]);
    await reader.mapAsync(GPUMapMode.READ);
    const img=new Float16Array(reader.getMappedRange()),lit=Array(16).fill(0);
    const buffer=new ImageData(w,h);
    let meadow=0;
    for(let i=0;i<w*h;i++){
      for(let c=0;c<3;c++){
        const v=img[4*i+c];
        if(!Number.isFinite(v)||v<0)throw Error('Invalid pixel '+i);
        if(capture)buffer.data[i*4+c]=268*Math.sqrt(v/(1+v));
      }
      if(Math.max(img[4*i],img[4*i+1],img[4*i+2])>.5)lit[Math.floor(i*4/(w*h))*4+Math.floor((i%w)*4/w)]++;
      if(i<w*h/4&&i%w>=w*.75&&img[4*i+1]>2*img[4*i]&&img[4*i+1]>1.5*img[4*i+2])meadow++;
      buffer.data[4*i+3]=255;
    }
    reader.unmap();reader.destroy();tex.destroy();z.destroy();spell.destroy();frame.destroy();
    if(errors.length)throw Error(errors.join(' '));
    if(meadow<500)throw Error('Freefall exit is missing the reflected meadow');
    if(lit.some(n=>n<32))throw Error('Missing light in spell sheet '+lit);
    const out={formats,lit,...work};
    if(capture){
      const pic=document.createElement('canvas');pic.width=w;pic.height=h;
      pic.getContext('2d').putImageData(buffer,0,0);
      out.png=pic.toDataURL().split(',')[1];
    }
    return out;
  },!!process.argv[2]);
  if(report.png)await writeFile(process.argv[2],Buffer.from(report.png,'base64'));
  console.log('Spells',report.formats,report.draws,'draw,',report.tris,'triangles, lit pixels',report.lit);
}finally{await browser.close();}
