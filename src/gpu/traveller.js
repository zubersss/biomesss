import { L, layout, bindGroup, uniformBuffer, renderPipeline, USE } from './util.js';
import { Sim } from './sim.js';
import { figTip } from './figure.js';
import { TravellerMotion, TRAVELLER_FLOATS, warmCasts } from '../game/traveller.js';
import { ABILITIES } from '../game/powers.js';
import { TRAVELLER, HAND_LIGHT } from './wgsl/traveller.js';

// The hands pack (format 2: v1 with two joints on every digit, tools/pack-hands.mjs; each bake a new name), or v1
// when it is not there or cannot be read. ?hands=0 asks for v1 straight away (the hands as they were), ?hero=0 for neither.
const PACKS = ['./assets/hero/traveller-v4.bin.gz', './assets/hero/traveller-v1.bin.gz'];
const query = typeof location === 'undefined' ? null : new URLSearchParams(location.search);
const active = !query || query.get('hero') !== '0';
const oldHands = !!query && query.get('hands') === '0';

async function readPack(url) {
  // The versioned URL can use the browser cache on biome changes. Do not pin an
  // extra decompressed copy of every mip level in the JS heap between loads.
  const response = await fetch(url,{cache:'force-cache'});
  if (!response.ok) throw Error('model request ' + response.status);
  let bytes = await response.arrayBuffer();
  if (new DataView(bytes).getUint16(0) === 0x1f8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = await new Response(stream).arrayBuffer();
  }
  const n = new DataView(bytes).getUint32(0,true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,n)));
  const joints = meta.version === 2 ? 44 : 24;
  if ((meta.version !== 1 && meta.version !== 2) || meta.parents.length !== joints || meta.lod.length !== 3) throw Error('unknown rig');
  if (meta.version === 2 && (meta.digits?.length !== 10 || meta.clipJoints !== 24)) throw Error('unknown hands');
  return {bytes,meta};
}

export async function travellerAsset() {
  if (!active || typeof fetch === 'undefined') return null;
  for (const url of oldHands ? PACKS.slice(1) : PACKS) {
    try { return await readPack(url); }
    catch (err) { console.warn('Traveller pack unavailable: ' + url, err.message); }
  }
  console.warn('Traveller unavailable, using the original robe');
  return null;
}

const vertexLayout = { arrayStride:32, attributes:[
  {shaderLocation:0,offset:0,format:'float32x3'},
  {shaderLocation:1,offset:12,format:'snorm8x4'},
  {shaderLocation:2,offset:16,format:'snorm8x4'},
  {shaderLocation:3,offset:20,format:'unorm16x2'},
  {shaderLocation:4,offset:24,format:'uint8x4'},
  {shaderLocation:5,offset:28,format:'unorm8x4'}
] };

export class Traveller {
  constructor() { this.resources=[]; this.level=1; }
  own(resource) { this.resources.push(resource);return resource; }
  async load(e, asset, depth) {
    const {device,sim}=e, {bytes,meta}=asset;
    this.motion=new TravellerMotion(meta,bytes,4096);
    // (review 6: every cast path run once, hidden, before play: 5000 steps, about 0.35 s on a desktop)
    warmCasts(this.motion,ABILITIES);
    this.clock=new Float32Array(1);
    this.hands=new Float32Array(6); this.rel=new Float32Array(3); this.ahead=new Float32Array(6); this.palmN=new Float32Array(6); this.tips=new Float32Array(6);
    this.palm=new Float32Array(11);
    // (views made once: a subarray a frame is garbage, the lead's rule)
    this.bladeView=this.palm.subarray(6,9); this.aheadOf=[this.ahead.subarray(0,3),this.ahead.subarray(3,6)]; this.palmNOf=[this.palmN.subarray(0,3),this.palmN.subarray(3,6)];
    this.ubo=this.own(uniformBuffer(device,'traveller pose',TRAVELLER_FLOATS));
    const upload=(label,offset,n,usage)=>{
      const b=this.own(device.createBuffer({label,size:Math.ceil(n/4)*4,usage:usage|GPUBufferUsage.COPY_DST}));
      device.queue.writeBuffer(b,0,bytes,4096+offset,Math.ceil(n/4)*4);
      return b;
    };
    this.mesh=meta.lod.map(m=>({
      v:upload('traveller vertices',m.v,32*m.vertices,GPUBufferUsage.VERTEX),
      i:upload('traveller indices',m.i,2*m.indices,GPUBufferUsage.INDEX),
      count:m.indices
    }));
    const maps=meta.textures.map(({name,size,offset,levels})=>{
      const t=this.own(device.createTexture({label:'traveller '+name,size:[size,size],mipLevelCount:levels,
        format:name==='albedo'?'rgba8unorm-srgb':'rgba8unorm',usage:USE.sampled}));
      let at=4096+offset;
      for(let mip=0;mip<levels;mip++){
        const dim=size>>mip;
        device.queue.writeTexture({texture:t,mipLevel:mip},new Uint8Array(bytes,at,dim*dim*4),{bytesPerRow:dim*4},[dim,dim]);
        at+=dim*dim*4;
      }
      return t.createView();
    });
    const group=layout(device,'traveller',[L.ubo(0,'vf'),L.tex(1,'f'),L.samp(2,'f'),L.tex(3,'f'),L.tex(4,'f'),L.samp(5,'f')]);
    this.groups=[];
    for(let k=0;k<Sim.SCHEDULES;k++)for(let c=0;c<Sim.CYCLE;c++){
      this.groups.push(bindGroup(device,'traveller '+k+'.'+c,group,[this.ubo,sim.viewAt('Sh',c,k),e.sLin,maps[0],maps[1],e.sTri]));
    }
    this.pipeline=await renderPipeline(device,'traveller',[e.lFrame,group],TRAVELLER,{
      buffers:[vertexLayout],targets:[{format:e.hdrFormat}],depth,cullMode:'none'
    });
    const additive={srcFactor:'one',dstFactor:'one'};
    this.light=await renderPipeline(device,'traveller light',[e.lFrame,group],HAND_LIGHT,{
      topology:'triangle-strip',targets:[{format:e.hdrFormat,blend:{color:additive,alpha:additive}}],
      depth:{...depth,depthWriteEnabled:false}
    });
  }
  step(e,scene,fu) {
    const u=this.ubo.data, pl=scene.player, cam=scene.camera;
    this.clock[0]=e.time;
    const attached=fu[8]>0 && figTip(fu,this.clock,this.palm,null);
    fu[20]=fu[21]=fu[22]=0;
    this.motion.blade=attached?this.bladeView:null;
    this.motion.step(scene.playerDt??scene.dt??1/30,pl,fu,scene.world,cam,u,attached?this.palm:null);
    // where the hands are in the world, for the powers that start from the casting hand (main.js)
    if(scene.world) {
      scene.world.heroHands=this.motion.handsInWorld(pl,this.hands);
      const c=this.motion.cast;
      const m=this.motion, casting=m.gestures&&c.kind>=0;
      scene.world.heroPalmN=m.handsInWorld(pl,this.palmN,m.palmN,true);
      scene.world.heroTips=m.handsInWorld(pl,this.tips,m.tips);
      m.handsInWorld(pl,this.ahead,m.ahead);
      scene.world.heroCastHand=casting?this.aheadOf[c.lead]:null;
      if(casting){const a=this.ahead;this.rel[0]=a[3*c.lead]-pl.x;this.rel[1]=a[3*c.lead+1]-pl.y;this.rel[2]=a[3*c.lead+2]-pl.z;}
      scene.world.heroCastHandRel=casting?this.rel:null; scene.world.heroCastW=casting?c.arm[c.lead].w:0;
      scene.world.heroBothW=casting?Math.min(c.arm[0].w,c.arm[1].w):0;     // (the water ball in both hands comes in as the weaker arm does)
      scene.world.heroCastPalm=casting?this.palmNOf[c.lead]:null;
      // what the powers let go this frame starts from the palm as drawn (Powers.fromHand, via main.js)
      if(casting) scene.world.fromHand?.(this.hands[3*c.lead],this.hands[3*c.lead+1],this.hands[3*c.lead+2]);
      if(casting) scene.world.holdOnHand?.(this.hands[3*c.lead],this.hands[3*c.lead+1],this.hands[3*c.lead+2],this.palmNOf[c.lead]);
    }
    // Hysteresis stops the cloth changing topology back and forth near a threshold.
    const x=pl.x-cam.x, y=pl.y+.94-cam.y, z=pl.z-cam.z;
    const pixels=e.renderH*.91/(Math.tan(cam.fov*.5)*Math.sqrt(x*x+y*y+z*z+.001));
    if(pixels>(this.level===0?280:320))this.level=0;
    else if(pixels<(this.level===2?102:81))this.level=2;
    else this.level=1;
    u[11]=this.level===2?1:0;
    e.device.queue.writeBuffer(this.ubo,0,u);
  }
  draw(pass,set,c) {
    const m=this.mesh[this.level];
    pass.setPipeline(this.pipeline);pass.setBindGroup(1,this.groups[set]);
    pass.setVertexBuffer(0,m.v);pass.setIndexBuffer(m.i,'uint16');
    pass.drawIndexed(m.count);c.draws++;c.tris+=m.count/3;
  }
  drawLight(pass,set,c) {
    const u=this.ubo.data;
    const n=u[23]>=.005?16:u[27]>.01?4:0;
    if(!n)return;
    pass.setPipeline(this.light);pass.setBindGroup(1,this.groups[set]);
    pass.draw(34,n);c.draws++;c.tris+=n*32;
  }
  destroy() { for(const resource of this.resources)resource.destroy(); this.resources.length=0; }
}
