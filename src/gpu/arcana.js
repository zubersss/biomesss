// Opaque stonework and emissive seals share one small uniform allocation.
// Both are batched into the existing HDR pass. No scene copies or post FX.
import { layout, bindGroup, renderPipeline, uniformBuffer, texture2D, USE, L } from './util.js';
import { seals, QUADS } from './wgsl/arcana.js';
import { FRAME } from './wgsl/common.js';
import { MAX_STONES } from '../game/keep.js';
// One effect record per cast, one scalar per sub-quad. All effects and
// the 176 stones fit inside a single minimum-size WebGPU uniform binding.
const MAX_EFFECTS=36, MAX_QUADS=512, RUNS=3*MAX_EFFECTS;
const STONE_START=RUNS+MAX_QUADS/4;
const VECTORS=STONE_START+MAX_STONES*3;
const COMMON=FRAME+/*wgsl*/`
struct Book { rows: array<vec4f, ${VECTORS}> }
@group(1) @binding(0) var<uniform> book:Book;
fn quadCorner(k:u32)->vec2f{
  return vec2f(select(-1.,1.,k==1u||k==4u||k==5u),select(-1.,1.,k==2u||k==3u||k==5u));
}
`;
const BLOCK=COMMON+/*wgsl*/`
struct Out { @builtin(position) p:vec4f, @location(0) normal:vec3f,
  @location(1) uv:vec2f, @location(2) ink:vec2f, @location(3) world:vec3f }
fn turn(v:vec3f,q:vec4f)->vec3f{
  return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
}
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->Out{
  let k=${STONE_START}u+ii*3u;
  let p=book.rows[k];let extent=book.rows[k+1u];let spin=book.rows[k+2u];
  let uv=quadCorner(vi%6u);let axis=vi/12u;let face=select(-1.,1.,vi%12u>=6u);
  var n=vec3f(0,0,face);var plane=vec3f(uv,face);
  if(axis==1u){n=n.zxy;plane=plane.zxy;}else if(axis==2u){n=n.yzx;plane=plane.yzx;}
  var o:Out;
  o.world=p.xyz+turn(.5*plane*extent.xyz,spin);
  o.p=toClipWhole(o.world,p.xyz);
  o.uv=uv;o.normal=turn(n,spin);o.ink=vec2f(p.w,extent.w);return o;
}
@fragment fn fs(o:Out)->@location(0) vec4f{
  let rim=1.-max(abs(o.uv.x),abs(o.uv.y));
  let grain=fract(52.982*fract(dot(o.uv,vec2f(3.04,8.702))));
  let iron=o.ink.x<0.;
  let stone=select(vec3f(.44,.35,.26)*o.ink.x,vec3f(.145,.125,.104),iron);
  let key=clamp(dot(o.normal,F.sunDir.xyz),0.,1.);
  let sky=vec3f(.115)+F.skyTop.rgb*(.48+.26*o.normal.y);
  let light=sky+F.sunColor.rgb*(.86*F.sunColor.a*key)+lampFill(o.world);
  let seam=select(0.,1.,iron&&abs(o.uv.y)<.075);
  let col=stone*light*(.68+.34*smoothstep(.0,.088,rim)+.08*grain);
  let fracture=1.-smoothstep(.004,.17,rim);
  return vec4f(col+vec3f(1.,.42,.068)*(.58*seam+o.ink.y*(.13+2.1*fracture)),1.);
}
`;
// One compact tile supplies three moving scales of convection for the sun,
// fire front and gate. All sampling is local, with no scene colour reads.
function convection(device){
  const n=128, pixels=new Uint8Array(n*n*4), lattice=new Float32Array(n*n);
  let seed=15673;
  for(let i=0;i<lattice.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    lattice[i]=seed>>>24;
  }
  for(let c=0;c<4;c++){
    const size=1<<c,mask=n/size-1;
    for(let i=0;i<n*n;i++){
      const x=(i%128)/size,y=(i>>7)/size;
      const a=x|0,b=y|0,dx=x-a,dy=y-b;
      const u=dx*dx*(3-2*dx),v=dy*dy*(3-2*dy),k=(a+1)&mask,h=((b+1)&mask)*n;
      pixels[i*4+c]=((1-u)*lattice[b*n+a]+u*lattice[b*n+k])*(1-v)+((1-u)*lattice[h+a]+u*lattice[h+k])*v;
    }
  }
  const t=texture2D(device,'spell currents',n,n,'rgba8unorm',USE.sampled);
  device.queue.writeTexture({texture:t},pixels,{bytesPerRow:n*4},[n,n]);
  return t;
}
export class ArcanaDraw {
  constructor(engine){this.e=engine;this.stones=this.n=0;}
  async load(format,depth) {
    const d=this.e.device,l=layout(d,'arcana',[L.ubo(0,'v'),L.tex(1,'f'),L.samp(2,'f')]);
    this.currents=convection(d);
    const sampler=d.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear'});
    this.ubo=uniformBuffer(d,'arcana',4*VECTORS);
    this.bg=bindGroup(d,'arcana',l,[this.ubo,this.currents.view,sampler]);
    const blend={color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}};
    this.block=await renderPipeline(d,'stone keep',[this.e.lFrame,l],BLOCK,{targets:[{format}],depth});
    this.seal=await renderPipeline(d,'spell seals',[this.e.lFrame,l],COMMON+seals(RUNS),{targets:[{format,blend}],depth:{...depth,depthWriteEnabled:false}});
  }
  destroy(){this.ubo?.destroy();this.currents?.destroy();}
  prepare(game,cam){
    this.stones=this.n=0;if(!game)return;
    const d=this.ubo.data;
    const rightX=Math.cos(cam.yaw),rightZ=Math.sin(cam.yaw);
    const slopeX=1/Math.abs(cam.proj[0]),slopeY=1/Math.abs(cam.proj[5]);
    for(let i=0;i<Math.min(MAX_EFFECTS,game.count);i++){
      const f=game.effects[i],x=f.x-cam.x,y=f.y-cam.y,z=f.z-cam.z;
      const dx=f.dx||0,dy=f.dy||0,dz=f.dz||0;
      const ahead=x*cam.dx+y*cam.dy+z*cam.dz;
      if(f.alpha<=0||f.r<=0||ahead+Math.max(0,dx*cam.dx+dy*cam.dy+dz*cam.dz)<-2*f.r)continue;
      const quads=QUADS[f.type]||1;
      if(this.n+quads>MAX_QUADS)continue;
      const o=i*12;
      d[o]=f.x;d[o+1]=f.y;d[o+2]=f.z;d[o+3]=f.r;
      d[o+4]=f.type;d[o+5]=f.tint;d[o+6]=f.alpha;d[o+7]=f.flat?1:0;
      d[o+8]=dx;d[o+9]=dy;d[o+10]=dz;d[o+11]=f.phase||0;
      // Freefall's overhead exit, floor and grass-height marker share one
      // torn outline. Use the spare direction lane of their flat cards.
      const loop=game.loop;
      if(f.flat&&loop?.life>0&&f.x===loop.x&&f.z===loop.z){
        if(f.type===3)d[o+9]=f.y===loop.top?1:-1;
        else if(f.type===0&&f.y===loop.y+1.25){
          d[o+4]=3;d[o+9]=-2;d[o+6]*=.38;
        }
      }
      for(let j=0;j<quads;j++)d[RUNS*4+this.n++]=64*i+j;
    }
    const k=game.keep;
    for(let i=0;i<k.n;i++){
      const b=k.blocks[i],x=b.x-cam.x,y=b.y-cam.y,z=b.z-cam.z;
      const along=x*cam.dx+y*cam.dy+z*cam.dz;
      if(along< -1.5||x*x+y*y+z*z>260*260)continue;
      const upDist=cam.dy*(rightX*z-rightZ*x)+(rightZ*cam.dx-rightX*cam.dz)*y;
      if(Math.abs(rightX*x+rightZ*z)>along*slopeX+3||Math.abs(upDist)>along*slopeY+3)continue;
      const o=STONE_START*4+12*this.stones++;
      const up=b.state===0?Math.max(0,1-(k.age-b.row*.025)*4):0;
      d[o]=b.x;d[o+1]=b.y-up*up*1.7;d[o+2]=b.z;d[o+3]=b.tint;
      d[o+4]=b.w;d[o+5]=b.h;d[o+6]=b.d;d[o+7]=Math.max(b.glow||0,Math.min(1,up));
      if(b.qw!==undefined){
        d[o+8]=b.qx;d[o+9]=b.qy;d[o+10]=b.qz;d[o+11]=b.qw;
      }else{
        const sx=Math.sin(b.pitch*.5),cx=Math.cos(b.pitch*.5);
        const sy=Math.sin(b.yaw*.5),cy=Math.cos(b.yaw*.5);
        d[o+8]=sx*cy;d[o+9]=sy*cx;d[o+10]=-sy*sx;d[o+11]=cx*cy;
      }
    }
    if(this.n||this.stones)this.e.device.queue.writeBuffer(this.ubo,0,d,0,this.stones?STONE_START*4+12*this.stones:RUNS*4+this.n);
  }
  solid(pass,c){
    if(this.stones){pass.setPipeline(this.block);pass.setBindGroup(1,this.bg);pass.draw(36,this.stones);c.draws++;c.tris+=12*this.stones;}
  }
  draw(pass,c){
    if(this.n){pass.setPipeline(this.seal);pass.setBindGroup(1,this.bg);pass.draw(6,this.n);c.draws++;c.tris+=2*this.n;}
  }
}
