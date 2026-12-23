import { L, layout, bindGroup, renderPipeline, uniformBuffer } from './util.js';
import { buildBoss, soften } from './boss-shapes.js';
import { carved } from '../core/mobile.js';
import { BossPose, POSE_FLOATS } from './boss-rig.js';
import { BOSS } from './wgsl/boss.js';

// Only the current encounter has geometry. All twelve rigs share a single
// pipeline, and the game reuses its existing terrain-aware shadow shader.
export class BossDraw {
  constructor(engine){
    this.engine=engine;
    this.pose=new BossPose();
    this.visible=false;
  }
  async load(format,depth){
    const {device,lFrame}=this.engine;
    const uniforms=layout(device,'boss pose',[L.ubo(0,'vf')]);
    this.pipeline=await renderPipeline(device,'biome guardian',[lFrame,uniforms],BOSS,{
      buffers:[{arrayStride:32,attributes:[
        {shaderLocation:0,offset:0,format:'float32x4'},
        {shaderLocation:1,offset:16,format:'float32x3'},
        {shaderLocation:2,offset:28,format:'unorm8x4'}]}],
      targets:[{format}],depth,cullMode:'back'
    });
    this.uniforms=uniforms;
  }
  _select(b){
    const {device}=this.engine;
    if(!this.ubo){
      this.ubo=uniformBuffer(device,'guardian pose',POSE_FLOATS);
      this.group=bindGroup(device,'guardian',this.uniforms,[this.ubo]);
      this.shadow=new Float32Array(8);
      this.shadowBuffer=device.createBuffer({label:'guardian shadow',size:32,
        usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
    }
    this.mesh?.destroy();
    const {vertices,joints,light}=buildBoss(b.biome,b.index);
    if(carved)soften(vertices);
    this.rig={joints,light,biome:b.biome,index:b.index};
    this.mesh=device.createBuffer({label:b.id,size:vertices.byteLength,
      usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
    device.queue.writeBuffer(this.mesh,0,vertices);
    this.count=vertices.length/8;
    this.pose.time=this.pose.step=0;
  }
  prepare(encounters,cam,dt){
    this.visible=false;
    if(!this.pipeline)return;
    const b=encounters?.boss;
    if(!b||!encounters.active)return;
    const h=b.height;
    // A conservative extent includes the raised fists and orbiting rocks.
    if((b.x-cam.x)*cam.dx+(b.y+.5*h-cam.y)*cam.dy+(b.z-cam.z)*cam.dz < -1.6*h)return;
    if(this.rig?.biome!==b.biome||this.rig?.index!==b.index)this._select(b);
    const queue=this.engine.device.queue;
    this.pose.write(this.ubo.data,this.rig,b,dt);
    queue.writeBuffer(this.ubo,0,this.ubo.data);
    const v=this.shadow;
    v[0]=b.x;v[1]=b.z;v[2]=h*.77;v[3]=b.yaw;
    v[4]=b.index===1?h*.49:h*.28;v[5]=h*.29;v[6]=b.index===2?.17:.4;v[7]=0;
    queue.writeBuffer(this.shadowBuffer,0,v);
    this.visible=true;
  }
  draw(pass,c){
    if(!this.visible||!this.pipeline)return;
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(1,this.group);
    pass.setVertexBuffer(0,this.mesh);
    pass.draw(this.count);
    c.draws++;c.tris+=this.count/3;
  }
  drawShadow(pass,c){
    if(!this.visible)return;
    const folk=this.engine.folk;
    pass.setPipeline(folk.pShadows);
    pass.setBindGroup(1,folk._group());
    pass.setVertexBuffer(0,this.shadowBuffer);
    pass.draw(108);
    c.draws++;c.tris+=36;
  }
  destroy(){
    this.mesh?.destroy();
    this.ubo?.destroy();
    this.shadowBuffer?.destroy();
    this.visible=false;
    this.rig=this.mesh=this.ubo=this.group=this.shadowBuffer=null;
  }
}
