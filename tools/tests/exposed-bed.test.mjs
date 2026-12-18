// Compile the complete painted shaders, then run the exact material block
// on a few representative wall and floor points without booting the game.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
globalThis.location={search:'?dawn=1&fusion=1'};
const {terrainPainted}=await import('../../src/gpu/wgsl/painted.js');
const code=terrainPainted(true,true,true,true);
const bed=code.slice(code.indexOf('// Exposed bed.'),code.indexOf('// End exposed bed.'));
assert.match(bed,/var scar/);
assert.doesNotMatch(bed,/texture(Sample|Load)|dpdx|dpdy|fwidth/);
const probe=`
struct Env { world:vec2f, farMat:vec3f }
struct Vertex { nrm:vec3f }
@group(0) @binding(0) var<storage, read_write> output:array<vec4f>;
@compute @workgroup_size(8) fn main(@builtin(global_invocation_id) id:vec3u){
  let mats=array<vec3f,4>(vec3f(0.,0.,.8),vec3f(2.,0.,0.),vec3f(0.,1.5,.05),vec3f(0.,0.,.95));
  let k=id.x;
  let biome=k%4u;
  let s=k/4u;
  let origin=select(vec2f(0.),vec2f(384.,384.),s==4u);
  let F=Env(origin,mats[biome]);
  let xz=vec2f(627.,824.)-origin;
  let excavated=select(1.,0.,s==0u);
  let slope=select(1.25,0.,s==1u);
  let v=Vertex(normalize(vec3f(slope,1.,0.)));
  let px=.013; let wpxH=.025; let ground=12.1;
  let nMid=vec4f(.5); let nNear=vec4f(.5); let grain=.5;
  let X=vec4f(0.); let wet=select(.0,1.,s==3u);
  let sandCover=.0; let snow=.0; let ice=.0; let glass=.0;
  let hollow=select(-3.,0.,s==5u);
  var n=v.nrm; var c=vec3f(.25); var canopy=1.; var cav=1.;
  ${bed}
  output[k]=vec4f(c,cav);
}`;
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage();
  await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<title>Bed test</title>'}));
  await page.goto('http://localhost/');
  const result=await page.evaluate(async shaders=>{
    const adapter=await navigator.gpu.requestAdapter(),d=await adapter.requestDevice();
    const modules=shaders.map(code=>d.createShaderModule({code}));
    for(const m of modules){
      const info=await m.getCompilationInfo(),fail=info.messages.filter(msg=>msg.type==='error');
      if(fail.length)throw Error(fail.map(msg=>msg.lineNum+' '+msg.message).join('\n'));
    }
    const pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{module:modules.at(-1),entryPoint:'main'}});
    const size=24*16;
    const values=d.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
    const read=d.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=d.createCommandEncoder(),p=enc.beginComputePass();
    p.setPipeline(pipeline);
    p.setBindGroup(0,d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:values}}]}));
    p.dispatchWorkgroups(3);p.end();
    enc.copyBufferToBuffer(values,0,read,0,size);d.queue.submit([enc.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const data=Array.from(new Float32Array(read.getMappedRange()));
    read.unmap();d.destroy();
    return data;
  },[code,terrainPainted(false,false,false,false),probe]);
  const point=(s,k)=>result.slice(s*16+k*4,s*16+k*4+4);
  for(let k=0;k<4;k++){
    const floor=point(1,k),wall=point(2,k),wet=point(3,k);
    assert.deepEqual(point(0,k),[.25,.25,.25,1]);
    assert.ok(floor.slice(0,3).every(x=>x>0&&x<1));
    assert.ok(wall[0]>wet[0]&&Math.abs(wall[0]-floor[0])>.01);
    assert.deepEqual(wall,point(4,k),'streaming must keep the same bedding');
    assert.ok(wall[3]<point(5,k)[3]);
  }
  assert.equal(new Set([0,1,2,3].map(k=>point(2,k).join())).size,4);
  console.log('Painted mobile and buffer shaders compiled. All 24 GPU material probes passed.');
}finally{await browser.close();}
