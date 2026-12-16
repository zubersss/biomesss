// WebGPU readback. Serve sources from the repository root with
// ?dawn=1. Pass a GPUDevice, and optionally a decoded biome wind file.
import {Front, SURFACE_OFFSET, FRONT_BYTES} from '../../src/core/front.js';
import {WIND} from '../../src/gpu/wgsl/sim.js';

export default async function check(d,bytes){
  if(!bytes){
    bytes=new Uint8Array(FRONT_BYTES);
    for(let i=0;i<bytes.length;i++)bytes[i]=(i*73+(i>>>11)*19)&255;
  }
  const air=new Front(bytes);
  const a=air.extend(new Uint8Array(SURFACE_OFFSET));
  const g=GPUBufferUsage;
  const wind=d.createBuffer({size:a.byteLength,usage:g.STORAGE|g.COPY_DST});
  d.queue.writeBuffer(wind,0,a);
  const size=64*64*4*Float32Array.BYTES_PER_ELEMENT;
  const out=d.createBuffer({size,usage:g.STORAGE|g.COPY_SRC});
  const read=d.createBuffer({size,usage:g.MAP_READ|g.COPY_DST});
  const src=WIND.slice(WIND.indexOf('fn frontCell('),WIND.indexOf('fn cfdGroundAt('));
  const code=`@group(0) @binding(0) var<storage,read> windCfd:array<u32>;
@group(0) @binding(1) var<storage,read_write> dst:array<vec4f>;
${src}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id:vec3u){
 let f=frontCell(vec2f(id.xy)*48.+24.);
 dst[id.x+64u*id.y]=vec4f((f.xyz-.5)*vec3f(48.,48.,20.),f.w);
}`;
  const module=d.createShaderModule({code});
  const p=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
  const bg=d.createBindGroup({layout:p.getBindGroupLayout(0),
    entries:[wind,out].map((buffer,binding)=>({binding,resource:{buffer}}))});
  let max=0;
  for(const [time,weather] of [[0,0],[9,1],[23.8,.5],[24.15,.14]]){
    if(air.prepare(time,weather))d.queue.writeBuffer(wind,SURFACE_OFFSET,air.surface);
    const e=d.createCommandEncoder(),pass=e.beginComputePass();
    pass.setPipeline(p);pass.setBindGroup(0,bg);pass.dispatchWorkgroups(8,8);pass.end();
    e.copyBufferToBuffer(out,0,read,0,read.size);d.queue.submit([e.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const x=new Float32Array(read.getMappedRange());
    for(let i=0;i<x.length;i++){
      const channel=i&3;
      const ref=channel===3?air.surface[i]/255:(air.surface[i]-128)/(channel===2?12:6);
      max=Math.max(max,Math.abs(ref-x[i]));
    }
    read.unmap();
  }
  read.destroy();wind.destroy();out.destroy();
  if(!(max<.001))throw Error('wind conversion '+max);
  return {max,points:4096*4};
}
