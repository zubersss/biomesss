// Run in a secure context by importing this module and passing a GPUDevice.
// The game need not be running. Compare ?dawn=1 with ?dawn=1&bounds=0.
// Sample a 512 m square at one metre spacing. Keep a fast crosswind,
// two whirls, a singularity and multiple simultaneous gravity casts.
import * as w from '../../src/gpu/wgsl/sim.js';
import {columnBytes} from '../../src/core/columns.js';
import {columns,localForces} from '../../src/core/mobile.js';
import {powerReach} from '../../src/core/power-reach.js';

const grid=512;
function uniforms(){
  const u=new Float32Array(w.SIM_FLOATS);
  if(columns)new Uint8Array(u.buffer,w.SIM_LIVE*4).set(columnBytes);
  u.set([1/30,4,1,grid]);u[15]=2;u[35]=1;
  u.set([290,220,6,1],w.SIM_EXTRA);
  u.set([1,1,1,1],w.SIM_EXTRA+12);
  u.set([256,255,18,4, 0,0,38,2, 0,0,0,1,
         294,222,11,4, 0,0,2,1, 0,0,0,0,
         233,253,8,4, 0,0,2,0, 0,0,0,0,
         271,271,18,4, -3,1,24,3, 0,0,0,-1],w.SIM_HEAD);
  u.set([241,252,19,41, 250,255,12,30],w.SIM_WHIRLS);
  u.set([246,266,17,40, .6,.8,0,0, 250,260,16,42, -.6,-.8,0,0],w.SIM_STREAMS);
  if(localForces)powerReach(u,w.SIM_SPLASH+8,u.subarray(w.SIM_HEAD),u.subarray(w.SIM_WHIRLS),
    u.subarray(w.SIM_STREAMS),u.subarray(w.SIM_EXTRA));
  return u;
}
const period=s=>s.replaceAll('STAGE_PERIOD','1.0').replaceAll('STAGE_PHASE','0');
export default async function probe(d){
  const u=uniforms();
  for(const k of ['WIND','GRAVITY','GRANULAR','GROUND','FLOWERS','PARTICLES','WATER_DEPTH']){
    const info=await d.createShaderModule({code:period(w[k])}).getCompilationInfo();
    for(const m of info.messages)if(m.type==='error')throw Error(k+' '+m.lineNum+' '+m.message);
  }
  const f=w.PARTICLES;
  const code=period(w.SIM_COMMON+f.slice(f.indexOf('var<private> axis'),f.indexOf('@compute @workgroup_size(64) fn main'))+`
@group(0) @binding(1) var<storage,read_write> result : array<vec4f>;
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id:vec3u){
  let q=vec2f(id.xy)+.5;
  let i=(id.x+id.y*${grid}u)*8u;
  let p=powerWind(q,vec2f(2.,-3.));
  result[i]=gravityWant(q);
  result[i+1]=whirlAt(q,1.);
  result[i+2]=vec4f(p.v,p.up,p.clash);
  result[i+3]=vec4f(gravAir(q),streamClash(q),fieldAt(q));
  result[i+4]=vec4f(lightAt(q),heavyAt(q));
  result[i+5]=funnel(q,3.);
  result[i+6]=gatherDraw(q);
  result[i+7]=gatherBall(q,.77)+vec4f(gatherCore(q),0.,0.);
}`);
  const module=d.createShaderModule({code});
  const pip=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
  const size=grid*grid*128;
  const g=GPUBufferUsage;
  const b=d.createBuffer({size:u.byteLength,usage:g.UNIFORM|g.COPY_DST});
  const out=d.createBuffer({size,usage:g.STORAGE|g.COPY_SRC});
  const read=d.createBuffer({size,usage:g.MAP_READ|g.COPY_DST});
  const bg=d.createBindGroup({layout:pip.getBindGroupLayout(0),
    entries:[b,out].map((buffer,binding)=>({binding,resource:{buffer}}))});
  d.queue.writeBuffer(b,0,u);
  const ms=[];
  for(let i=0;i<7;i++){
    const enc=d.createCommandEncoder();
    const pass=enc.beginComputePass();
    pass.setPipeline(pip);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(grid/8,grid/8);pass.end();
    const cmd=enc.finish(),start=performance.now();
    d.queue.submit([cmd]);await d.queue.onSubmittedWorkDone();
    if(i>0)ms.push(+(performance.now()-start).toFixed(2));
  }
  const enc=d.createCommandEncoder();
  enc.copyBufferToBuffer(out,0,read,0,size);d.queue.submit([enc.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const bytes=read.getMappedRange(),floats=new Float32Array(bytes);
  if(!floats.every(Number.isFinite))throw Error('invalid power sample');
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  read.unmap();read.destroy();out.destroy();b.destroy();
  return {hash,ms};
}
