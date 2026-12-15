// node tools/phys.cjs tools/tests/meadow-low.js --url "?place=lab&look=prairie&nogov&nofolk&unroll=0"
// A dispatch of 256 workgroups is the lowest particle setting on mobile.
g.pause(true);
const {engine:e,world:w,gpu,scene:s}=g;
await gpu.device.queue.onSubmittedWorkDone();
e.sim.particleCount=16384;
e.setResolution(0);
const x=200,z=560;
h.look(x,z+8,0,.19,3);
h.brush(0,{kind:1,x,z,r:40,s:45,mode:0,dx:1,dz:0,last:1});
await h.run(12);
let peak=0,pollen=0;
const dev=gpu.device;
for(let k=0;k<4;k++){
  s.workSeconds=.042;s.playerDt=.05;s.frameTarget=1/30;s.dt=w.dt=1/30;
  const n=gpu.framesShown;
  e.frame(s);
  await dev.queue.onSubmittedWorkDone();
  for(let i=0;i<200&&gpu.framesShown===n;i++)await new Promise(ok=>setTimeout(ok,15));
  peak=Math.max(peak,e.sim.census[11]);
}
const b=dev.createBuffer({size:16384*32,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
const enc=dev.createCommandEncoder();
enc.copyBufferToBuffer(e.sim.particleBuf,0,b,0,16384*32);
dev.queue.submit([enc.finish()]);
await b.mapAsync(GPUMapMode.READ);
const vals=new Float32Array(b.getMappedRange());
let live=0;
for(let k=0;k<16384;k++){
  const code=vals[k*8+7], own=code-11;
  if (own<0||own>=1||vals[k*8+3]<=0) continue;
  live++;
  if(Math.floor(own*6)!==3 && (own*6)%1<.12)pollen++;
}
b.unmap();b.destroy();
console.log('row low-pool',JSON.stringify({peak,pollen,live,pressure:e.scatter?.pressure}));
await window.__shot('wind');
if(!peak||!pollen||!live) throw Error('Missing airborne material on low');
return {errors:gpu.errors,peak,pollen,live};
