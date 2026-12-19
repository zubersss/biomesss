import { L, layout, bindGroup, uniformBuffer, renderPipeline, USE } from './util.js';
import { Sim } from './sim.js';
import { figTip } from './figure.js';
import { TravellerMotion, TRAVELLER_FLOATS } from '../game/traveller.js';
import { TRAVELLER, HAND_LIGHT } from './wgsl/traveller.js';
import { pilot } from '../core/mobile.js';

export function travellerLevel(pixels, previous, detailed = pilot) {
  if (pixels > (previous === 0 ? 280 : 320)) return 0;
  // Only the final mesh has collapsed UVs. Keep the cloth and face maps
  // through normal chase distances, with a dead band on both transitions.
  if (pixels < (detailed ? (previous===2 ? 48 : 37) : (previous===2 ? 102 : 81))) return 2;
  return 1;
}

const ASSET = './assets/hero/traveller-v1.bin.gz';
const active = typeof location === 'undefined' || new URLSearchParams(location.search).get('hero') !== '0';

export async function travellerAsset() {
  if (!active || typeof fetch === 'undefined') return null;
  try {
    // The versioned URL can use the browser cache on biome changes. Do not pin an
    // extra decompressed copy of every mip level in the JS heap between loads.
    const response = await fetch(ASSET,{cache:'force-cache'});
    if (!response.ok) throw Error('model request ' + response.status);
    let bytes = await response.arrayBuffer();
    if (new DataView(bytes).getUint16(0) === 0x1f8b) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes = await new Response(stream).arrayBuffer();
    }
    const n = new DataView(bytes).getUint32(0,true);
    const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,n)));
    if (meta.version !== 1 || meta.parents.length !== 24 || meta.lod.length !== 3) throw Error('unknown rig');
    return {bytes,meta};
  } catch (err) {
    console.warn('Traveller unavailable, using the original robe', err.message);
    return null;
  }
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
  static prewarm(device, lFrame, hdrFormat, depth) {
    if (!active) return Promise.resolve();
    const group = layout(device,'traveller',[L.ubo(0,'vf'),L.tex(1,'f'),L.samp(2,'f'),L.tex(3,'f'),L.tex(4,'f'),L.samp(5,'f')]);
    const additive = {srcFactor:'one',dstFactor:'one'};
    return Promise.all([
      renderPipeline(device,'traveller',[lFrame,group],TRAVELLER,{
        buffers:[vertexLayout],targets:[{format:hdrFormat}],depth,cullMode:'none'
      }).catch(() => {}),
      renderPipeline(device,'traveller light',[lFrame,group],HAND_LIGHT,{
        topology:'triangle-strip',targets:[{format:hdrFormat,blend:{color:additive,alpha:additive}}],
        depth:{...depth,depthWriteEnabled:false}
      }).catch(() => {}),
    ]);
  }
  async load(e, asset, depth, opts = null) {
    const deferWave2 = !!(opts && opts.deferWave2);
    const {device,sim}=e, {bytes,meta}=asset;
    this.motion=new TravellerMotion(meta,bytes,4096);
    this.clock=new Float32Array(1);
    this.palm=new Float32Array(6);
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
    const additive={srcFactor:'one',dstFactor:'one'};
    this._lightArgs = deferWave2 ? { device, lFrame: e.lFrame, group, hdrFormat: e.hdrFormat, additive, depth } : null;
    [this.pipeline,this.light]=await Promise.all([
      renderPipeline(device,'traveller',[e.lFrame,group],TRAVELLER,{
        buffers:[vertexLayout],targets:[{format:e.hdrFormat}],depth,cullMode:'none'
      }),
      deferWave2 ? Promise.resolve(null) : renderPipeline(device,'traveller light',[e.lFrame,group],HAND_LIGHT,{
        topology:'triangle-strip',targets:[{format:e.hdrFormat,blend:{color:additive,alpha:additive}}],
        depth:{...depth,depthWriteEnabled:false}
      }),
    ]);
  }
  async loadWave2() {
    const a = this._lightArgs;
    if (!a || this._destroyed) return;
    this._lightArgs = null;
    const p = await renderPipeline(a.device,'traveller light',[a.lFrame,a.group],HAND_LIGHT,{
      topology:'triangle-strip',targets:[{format:a.hdrFormat,blend:{color:a.additive,alpha:a.additive}}],
      depth:{...a.depth,depthWriteEnabled:false}
    });
    if (!this._destroyed) this.light = p;
  }
  step(e,scene,fu) {
    const u=this.ubo.data, pl=scene.player, cam=scene.camera;
    this.clock[0]=e.time;
    const attached=fu[8]>0 && figTip(fu,this.clock,this.palm,null);
    fu[20]=fu[21]=fu[22]=0;
    this.motion.step(scene.playerDt??scene.dt??1/30,pl,fu,scene.world,cam,u,attached?this.palm:null);
    // Hysteresis stops the cloth changing topology back and forth near a threshold.
    const x=pl.x-cam.x, y=pl.y+.94-cam.y, z=pl.z-cam.z;
    const pixels=e.renderH*.91/(Math.tan(cam.fov*.5)*Math.sqrt(x*x+y*y+z*z+.001));
    this.level=travellerLevel(pixels,this.level);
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
    if (!this.light) return;
    const u=this.ubo.data;
    const n=u[23]>=.005?16:u[27]>.01?4:0;
    if(!n)return;
    pass.setPipeline(this.light);pass.setBindGroup(1,this.groups[set]);
    pass.draw(34,n);c.draws++;c.tris+=n*32;
  }
  destroy() { this._destroyed=true; this._lightArgs=null; for(const resource of this.resources)resource.destroy(); this.resources.length=0; }
}
