// Opaque stonework and emissive seals share one small uniform allocation.
// Both are batched into the existing HDR pass. No scene copies or post FX.
import { layout, bindGroup, renderPipeline, uniformBuffer, L } from './util.js';
import { FRAME } from './wgsl/common.js';
import { MAX_STONES } from '../game/keep.js';
const STONE_START=40; // 20 spells, two vec4s each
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
  @location(1) uv:vec2f, @location(2) ink:vec2f }
fn turn(v:vec3f,a:vec2f,b:vec2f)->vec3f{
  let w=vec3f(v.x,v.y*a.y-v.z*a.x,v.y*a.x+v.z*a.y);
  return vec3f(w.x*b.y+w.z*b.x,w.y,w.z*b.y-w.x*b.x);
}
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->Out{
  let k=${STONE_START}u+ii*3u;
  let p=book.rows[k];let extent=book.rows[k+1u];let spin=book.rows[k+2u];
  let uv=quadCorner(vi%6u);let axis=vi/12u;let face=select(-1.,1.,vi%12u>=6u);
  var n=vec3f(0,0,face);var plane=vec3f(uv,face);
  if(axis==1u){n=n.zxy;plane=plane.zxy;}else if(axis==2u){n=n.yzx;plane=plane.yzx;}
  var o:Out;
  o.p=toClipWhole(p.xyz+turn(.5*plane*extent.xyz,spin.xy,spin.zw),p.xyz);
  o.uv=uv;o.normal=turn(n,spin.xy,spin.zw);o.ink=vec2f(p.w,extent.w);return o;
}
@fragment fn fs(o:Out)->@location(0) vec4f{
  let rim=1.-max(abs(o.uv.x),abs(o.uv.y));
  let grain=fract(52.982*fract(dot(o.uv,vec2f(3.04,8.702))));
  let iron=o.ink.x<0.;
  let stone=select(vec3f(.44,.35,.26)*o.ink.x,vec3f(.145,.125,.104),iron);
  let key=clamp(dot(o.normal,F.sunDir.xyz),0.,1.);
  let sky=vec3f(.115)+F.skyTop.rgb*(.48+.26*o.normal.y);
  let light=sky+F.sunColor.rgb*(.86*F.sunColor.a*key);
  let seam=select(0.,1.,iron&&abs(o.uv.y)<.075);
  let col=stone*light*(.68+.34*smoothstep(.0,.088,rim)+.08*grain);
  return vec4f(col+vec3f(1.,.42,.068)*(.58*seam+o.ink.y*.15),1.);
}
`;
const SEALS=COMMON+/*wgsl*/`
struct Out { @builtin(position) p:vec4f,@location(0) uv:vec2f,@location(1) @interpolate(flat) runeInfo:vec4f }
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->Out{
  let p=book.rows[ii*2u];let q=book.rows[ii*2u+1u];
  let uv=quadCorner(vi);
  let view=normalize(F.cam.xyz-p.xyz+vec3f(.0001,0,0));
  let side=normalize(vec3f(view.z,0,-view.x)+vec3f(.00001,0,0));
  let lift=cross(view,side);
  let ofs=select(uv.x*side+uv.y*lift,vec3f(uv.x,0,uv.y),q.w>.5);
  var o:Out;o.uv=uv;o.runeInfo=q;o.p=toClipWhole(p.xyz+ofs*p.w,p.xyz);return o;
}
fn stroke(d:f32,w:f32)->f32{return 1.-smoothstep(w*.32,w,abs(d));}
@fragment fn fs(o:Out)->@location(0) vec4f{
  let r=length(o.uv);
  let w=clamp(fwidth(r),.006,.055);
  if(r>=1.){discard;}
  let mode=o.runeInfo.x;let t=F.cam.w;
  let a=atan2(o.uv.y,o.uv.x+.000001);
  let tint=select(select(vec3f(1.,.46,.09),vec3f(.19,.7,1.),o.runeInfo.y>.5),vec3f(1.,.105,.035),o.runeInfo.y>1.5);
  var col=vec3f(0.);var opacity=0.;
  if(mode==2. || mode==4.){
    let n=o.uv*6.;
    let lava=sin(n.x*2.+t*3.+cos(n.y*2.+t))+sin(n.y*2.3-t*3.+sin(n.x*1.7+t));
    let bands=abs(lava+sin(n.x*3.+n.y*2.-t)*.65);
    let rad=r+.032*lava+.018*sin(a*17.+t*5.);
    let core=1.-smoothstep(.55,.72,rad);
    let plasma=1.-smoothstep(0.,.34,bands);
    col=tint*((1.-r)*(1.-r)*1.8+core*(.8+.54*bands)+plasma*3.*core)+mix(tint,vec3f(1.),.45)*plasma*core;
    opacity=core*.96;
    if(mode==4.){col*=.86;opacity*=.45;}
  }else if(mode==1.){
    let p=vec2f(a*4.4563+t,sqrt(max(0.,1.-r*r))*8.);
    let grid=stroke(fract(p.x+p.y)-.5,.066)+stroke(fract(p.x-p.y)-.5,.066);
    let edge=stroke(r-.935,.045);
    col=tint*(edge*2.2+.38*grid*r+.24*r*r);opacity=.1*r+.25*edge;
  }else{
    let phase=a+t*.62;
    let fold=abs(fract(phase*1.9098593)-.5);
    let rays=stroke(fold,.038)*smoothstep(.25,.75,r);
    let mark=stroke(abs(r-.77)+.21*fold-.078,w+.013);
    let star=stroke(r-(.52+.15*cos(phase*6.)),w+.01);
    let rings=stroke(r-.944,w+.014)+stroke(r-.906,w)+stroke(r-.66,w)+stroke(r-.25,w+.01);
    if(mode==3.){
      let d=r-.85-.033*sin(phase*8.)-.025*sin(a*13.-2.*t);
      col=tint*(2.8*stroke(d,w+.032)+.24*mark+.45*stroke(d,.17)+.07);
      opacity=(1.-smoothstep(.67,.94,r))*.8;
    }else{
      col=tint*(1.3*rings+.76*mark+.44*star+.46*rays+.09)*(1.-smoothstep(.95,1.,r));
      opacity=.15*(1.-r);
    }
  }
  return vec4f(col,opacity)*o.runeInfo.z;
}
`;
export class ArcanaDraw {
  constructor(engine){this.e=engine;this.stones=this.n=0;}
  async load(format,depth) {
    const d=this.e.device,l=layout(d,'arcana',[L.ubo(0,'v')]);
    this.ubo=uniformBuffer(d,'arcana',4*VECTORS);this.bg=bindGroup(d,'arcana',l,[this.ubo]);
    const blend={color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}};
    this.block=await renderPipeline(d,'stone keep',[this.e.lFrame,l],BLOCK,{targets:[{format}],depth});
    this.seal=await renderPipeline(d,'spell seals',[this.e.lFrame,l],SEALS,{targets:[{format,blend}],depth:{...depth,depthWriteEnabled:false}});
  }
  destroy(){this.ubo?.destroy();}
  prepare(game,cam){
    this.stones=this.n=0;if(!game)return;
    const d=this.ubo.data;
    const rightX=Math.cos(cam.yaw),rightZ=Math.sin(cam.yaw);
    const slopeX=1/Math.abs(cam.proj[0]),slopeY=1/Math.abs(cam.proj[5]);
    for(let i=0;i<game.count;i++){
      const f=game.effects[i],x=f.x-cam.x,y=f.y-cam.y,z=f.z-cam.z;
      if(x*cam.dx+y*cam.dy+z*cam.dz<-f.r)continue;
      const o=this.n++*8;
      d[o]=f.x;d[o+1]=f.y;d[o+2]=f.z;d[o+3]=f.r;
      d[o+4]=f.type;d[o+5]=f.tint;d[o+6]=f.alpha;d[o+7]=f.flat?1:0;
    }
    const k=game.keep;
    for(let i=0;i<k.n;i++){
      const b=k.blocks[i],x=b.x-cam.x,y=b.y-cam.y,z=b.z-cam.z;
      const along=x*cam.dx+y*cam.dy+z*cam.dz;
      if(along< -1.5||x*x+y*y+z*z>260*260)continue;
      const upDist=cam.dy*(rightX*z-rightZ*x)+(rightZ*cam.dx-rightX*cam.dz)*y;
      if(Math.abs(rightX*x+rightZ*z)>along*slopeX+3||Math.abs(upDist)>along*slopeY+3)continue;
      const o=STONE_START*4+12*this.stones++;
      const up=Math.max(0,1-(k.age-b.row*.025)*4);
      d[o]=b.x;d[o+1]=b.y-up*up*1.7;d[o+2]=b.z;d[o+3]=b.tint;
      d[o+4]=b.w;d[o+5]=b.h;d[o+6]=b.d;d[o+7]=Math.min(1,up);
      d[o+8]=Math.sin(b.pitch);d[o+9]=Math.cos(b.pitch);
      d[o+10]=Math.sin(b.yaw);d[o+11]=Math.cos(b.yaw);
    }
    if(this.n||this.stones)this.e.device.queue.writeBuffer(this.ubo,0,d,0,this.stones?STONE_START*4+12*this.stones:8*this.n);
  }
  solid(pass,c){
    if(this.stones){pass.setPipeline(this.block);pass.setBindGroup(1,this.bg);pass.draw(36,this.stones);c.draws++;c.tris+=12*this.stones;}
  }
  draw(pass,c){
    if(this.n){pass.setPipeline(this.seal);pass.setBindGroup(1,this.bg);pass.draw(6,this.n);c.draws++;c.tris+=2*this.n;}
  }
}
