// Opaque stonework and emissive seals share one small uniform allocation.
// Both are batched into the existing HDR pass. No scene copies or post FX.
import { layout, bindGroup, renderPipeline, uniformBuffer, texture2D, USE, L } from './util.js';
import { seals, QUADS } from './wgsl/arcana.js';
import { FRAME, SKY } from './wgsl/common.js';
import { lantern } from '../core/mobile.js';
import { MAX_STONES } from '../game/keep.js';
import { CHIP_TRIANGLES, CHIP_VERTICES } from '../game/quarry.js';
// One effect record per cast, one scalar per sub-quad. All effects and
// 208 moving stones and 48 terrain cells fit inside a 16 KiB uniform binding.
const MAX_EFFECTS=36, MAX_QUADS=512, RUNS=3*MAX_EFFECTS;
// One vec4 after the spell indices stores the visible rock count. Each
// rock reuses its single transform for two adjacent groups of 12 faces.
const STONE_START=RUNS+MAX_QUADS/4+1;
const MAX_CELLS=48;
const VECTORS=STONE_START+(MAX_STONES+MAX_CELLS)*3;
const COMMON=FRAME+/*wgsl*/`
struct Book { rows: array<vec4f, ${VECTORS}> }
@group(1) @binding(0) var<uniform> book:Book;
fn quadCorner(k:u32)->vec2f{
  return vec2f(select(-1.,1.,k==1u||k==4u||k==5u),select(-1.,1.,k==2u||k==3u||k==5u));
}
`;
const BLOCK=COMMON+SKY+/*wgsl*/`
struct Out { @builtin(position) p:vec4f, @location(0) normal:vec3f,
  @location(1) uv:vec2f, @location(2) ink:vec3f, @location(3) world:vec3f,
  @location(4) half:vec2f, @location(5) across:vec3f }
fn turn(v:vec3f,q:vec4f)->vec3f{
  return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
}
// Stable coordinates make both the fracture and the soil travel with it.
const chipFaces=array<vec3u,${CHIP_TRIANGLES.length}>(${CHIP_TRIANGLES.map(v=>'vec3u('+v+')').join(',')});
const chipPoints=array<vec3f,${CHIP_VERTICES.length}>(${CHIP_VERTICES.map(v=>'vec3f('+v+')').join(',')});
fn chipCorner(j:u32,seed:f32)->vec3f{
  let d=fract(seed*vec3f(2.47,4.74,7.30)+f32(j)*vec3f(.432,.329,.784));
  let scale=vec3f(.72+.34*d.x,select(.56+.60*d.y,1.,j>=12u),.74+.32*d.z);
  return chipPoints[j]*scale;
}
@group(1) @binding(1) var chipTexture:texture_2d<f32>;
@group(1) @binding(2) var chipSampler:sampler;
// Corner numbers run across X first. Both surfaces share the collision
// diagonal x + z = 1. The remaining eight triangles close the four edges.
const roofFaces=array<vec3u,12>(
  vec3u(0,2,1),vec3u(1,2,3),vec3u(4,5,6),vec3u(5,7,6),
  vec3u(0,1,4),vec3u(1,5,4),vec3u(2,6,3),vec3u(3,6,7),
  vec3u(0,4,2),vec3u(2,4,6),vec3u(1,3,5),vec3u(3,7,5));
fn roofCorner(i:u32,root:vec4f,top:vec4f,base:vec4f)->vec3f{
  let k=i&3u;
  return vec3f(root.x+root.z*f32(k&1u),select(top[k],base[k],i>=4u),root.y+root.z*f32(k>>1u));
}
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->Out{
  let chips=u32(book.rows[${STONE_START-1}u].x);
  let k=${STONE_START}u+select(ii-chips,ii/2u,ii<2u*chips)*3u;
  let p=book.rows[k];let extent=book.rows[k+1u];let spin=book.rows[k+2u];
  var o:Out;
  if(p.w>=8.){
    let tri=roofFaces[vi/3u];
    let a=roofCorner(tri.x,p,extent,spin);let b=roofCorner(tri.y,p,extent,spin);
    let c=roofCorner(tri.z,p,extent,spin);
    let area=cross(b-a,c-a);
    o.normal=area*inverseSqrt(max(1e-12,dot(area,area)));
    o.world=select(select(a,b,vi%3u==1u),c,vi%3u==2u);
    // Warp each corner with the terrain. Adjacent cells meet even when a
    // space bend passes across the tunnel. Repeat the material every 6 m.
    o.p=toClip(o.world);
    var projected=select(o.world.xy,o.world.zy,vi>=24u);
    if(vi<12u){projected=o.world.xz;}
    o.uv=projected/1.98;
    o.ink=vec3f(p.w-5.5,0.,select(.94,-1.,tri[vi%3u]>=4u));
    o.half=vec2f(1.);o.across=vec3f(1.,0.,0.);
    return o;
  }
  var uv=quadCorner(vi%6u);let axis=vi/12u;let face=select(-1.,1.,vi%12u>=6u);
  var n=vec3f(0,0,face);var plane=vec3f(uv,face);
  // Half the face's own two sides in metres, and the way its uv.x runs:
  // the joints and the tooling are then one size on every stone.
  var half=.5*extent.xy;var across=vec3f(1.,0.,0.);
  if(axis==1u){n=n.zxy;plane=plane.zxy;half=.5*extent.yz;across=across.zxy;}
  else if(axis==2u){n=n.yzx;plane=plane.yzx;half=.5*extent.zx;across=across.yzx;}
  if(p.w>=2.&&p.w<6.){
    let tri=chipFaces[vi/3u+12u*(ii&1u)];let seed=fract(p.w);
    let a=chipCorner(tri.x,seed);let b=chipCorner(tri.y,seed);let c=chipCorner(tri.z,seed);
    plane=select(select(a,b,vi%3u==1u),c,vi%3u==2u);
    n=normalize(cross((b-a)*extent.xyz,(c-a)*extent.xyz));
    // Project each facet on its widest plane. A single top projection
    // stretches the rocky grain into long streaks on nearly upright sides.
    let major=abs(n);
    uv=select(plane.xy,plane.zy,major.x>major.z);
    if(major.y>max(major.x,major.z)){uv=plane.xz;}
  }
  o.ink=vec3f(p.w,extent.w,plane.y);
  o.world=p.xyz+turn(.5*plane*extent.xyz,spin);
  o.p=toClipWhole(o.world,p.xyz);
  o.uv=uv;o.normal=turn(n,spin);o.half=half;o.across=turn(across,spin);return o;
}
@fragment fn fs(o:Out)->@location(0) vec4f{
  var rim=1.-max(abs(o.uv.x),abs(o.uv.y));
  var grain=fract(52.982*fract(dot(o.uv,vec2f(3.04,8.702))));
  let iron=o.ink.x<0.;
  var stone=select(vec3f(.44,.35,.26)*o.ink.x,vec3f(.145,.125,.104),iron);
  var normal=o.normal;var wear=-1.;var ember=-1.;
  if(o.ink.x<2.){
    // Dressed stone, from the tile the rock chips already read. Worn
    // arrises, a dark joint, tooling and weather, all in metres. The fine
    // part fades with distance, as the tile carries no smaller copies.
    let q=o.uv*o.half;
    let seed=fract(o.ink.x*37.31+dot(floor(o.half*31.),vec2f(.37,.71)));
    let away=distance(F.cam.xyz,o.world);
    let near=1.-smoothstep(9.,38.,away);
    let broad=textureSampleLevel(chipTexture,chipSampler,q*.17+vec2f(seed,seed*5.31),0.);
    let fine=mix(vec4f(.5),textureSampleLevel(chipTexture,chipSampler,q*.84+vec2f(seed*3.1,seed*7.7),0.),near);
    let grit=dot(fine,vec4f(.16,.24,.30,.30));
    let toEdge=o.half-abs(q);
    let e=min(toEdge.x,toEdge.y)-.016*broad.b-.021*fine.a*near;
    let arris=1.-smoothstep(0.,select(.062,.032,iron),e);
    // (heat bites in from the broken edges, further along the grain, and dies away: no frame round the face)
    ember=exp(-max(e,0.)/(.026+.075*broad.g*broad.g))*(.30+1.1*grit);
    let outward=select(vec2f(0.,sign(q.y)),vec2f(sign(q.x),0.),toEdge.x<toEdge.y);
    let up=cross(o.normal,o.across);
    let bump=(fine.gb-.5)*select(.62,.30,iron)+(broad.ba-.5)*.26+outward*arris*.86;
    normal=normalize(o.normal+o.across*bump.x+up*bump.y);
    let dry=smoothstep(2.4,2.6,F.crown.w);let cold=1.-smoothstep(1.4,1.6,F.crown.w);
    if(iron){
      let rust=smoothstep(.42,.72,.62*broad.b+.38*fine.a);
      stone=mix(vec3f(.082,.084,.088),vec3f(.205,.092,.040),rust)*(.62+.76*grit);
      // Riveted straps, a hand's width apart along both rims of the band.
      let at=vec2f(q.x-.26*round(q.x/.26),toEdge.y-.085);
      let stud=length(at);
      let head=(1.-smoothstep(.024,.034,stud))*near;
      normal=normalize(normal+(o.across*at.x-up*at.y*sign(q.y))*26.*head);
      stone=mix(stone,vec3f(.17,.155,.14),.55*head);
      stone*=1.-.45*near*smoothstep(.030,.036,stud)*(1.-smoothstep(.036,.062,stud));
    }else{
      let warm=mix(vec3f(.425,.372,.292),vec3f(.335,.330,.318),smoothstep(.25,.8,.55*broad.a+.45*fract(seed*7.3)));
      stone=mix(warm,mix(vec3f(.585,.400,.226),vec3f(.470,.292,.160),broad.a),dry);
      stone=mix(stone,mix(vec3f(.300,.318,.342),vec3f(.232,.246,.268),broad.a),cold);
      stone*=(.56+.88*grit)*(.80+.28*broad.b)*(.46+.62*o.ink.x);
      // Pits where grains have fallen out, and streaks under the joints.
      stone*=1.-.42*near*smoothstep(.63,.80,fine.g);
      let damp=(1.-dry)*(1.-cold);
      let moss=damp*smoothstep(.50,.74,.52*broad.a+.30*fine.a+.30*max(o.normal.y,0.)+.10*arris);
      stone=mix(stone,mix(vec3f(.068,.094,.026),vec3f(.170,.196,.062),fine.b),.80*moss);
      let lichen=(1.-moss)*(1.-dry)*smoothstep(.70,.82,.6*broad.g+.4*fine.b);
      stone=mix(stone,vec3f(.500,.505,.430),.42*lichen);
      let cap=cold*smoothstep(.45,.80,o.normal.y+.24*(broad.b-.5));
      stone=mix(stone,vec3f(.79,.85,.92),cap);
    }
    wear=mix(.40,1.,smoothstep(-.006,.020,e))*(.93+.14*grit);
  }
  if(o.ink.x>=2.&&o.ink.x<6.){
    // One tap from the already-bound convection tile yields four scales
    // of pebble mottling, soil pockets and a broken edge to the turf.
    let biome=floor(o.ink.x)-2.;
    let seed=fract(o.ink.x);
    let strata=textureSampleLevel(chipTexture,chipSampler,.33*o.uv+vec2f(seed,seed*4.73),0.);
    grain=strata.r;
    let grit=dot(strata,vec4f(.11,.21,.29,.39));
    let crust=smoothstep(.47,.83,o.ink.z+.87*(grit-.5)+.35*(seed-.5));
    var base=mix(vec3f(.085,.051,.032),vec3f(.253,.177,.113),grit);
    var top=select(vec3f(.141,.189,.052),vec3f(.069,.127,.039),biome==3.);
    if(biome==1.){
      base=mix(vec3f(.243,.089,.029),vec3f(.612,.343,.145),grit);
      top=vec3f(.78,.529,.236);
    }else if(biome==2.){
      base=mix(vec3f(.163,.212,.26),vec3f(.46,.595,.724),grit);
      top=vec3f(.81,.9,.96);
    }
    let fleck=smoothstep(.68,.92,strata.g+.21*(strata.r-.5));
    let exposure=smoothstep(-1.,.36,o.ink.z);
    stone=mix(base,top,crust)*(.52+.34*exposure+.26*seed+.31*grit)+vec3f(.062,.05,.035)*fleck;
    // Scattered mineral highlights on newly exposed faces. Keep the
    // cutting planes sharp while the light rolls across rough facets.
    let halfDir=normalize(F.sunDir.xyz+normalize(F.cam.xyz-o.world));
    let spec=max(0.,dot(halfDir,o.normal));
    let s4=spec*spec*spec*spec;
    stone+=F.sunColor.rgb*F.sunColor.a*(s4*s4)*(.022+.063*fleck)*(1.-.78*crust);
    rim=.075+.10*strata.b;
  }else if(o.ink.x>=6.){
    let seed=fract(o.ink.x);
    let layer=o.ink.z+.08*grain+.055*sin(o.uv.x*4.+seed*9.);
    let fibres=.5+.5*sin(o.uv.y*74.+2.8*sin(o.uv.x*4.)+seed);
    let inside=mix(vec3f(.14,.065,.027),vec3f(.32,.17,.075),fibres);
    let top=inside*1.22;
    stone=mix(inside,top,smoothstep(.51,.79,layer))*(.80+.38*seed);
  }
  let key=clamp(dot(normal,F.sunDir.xyz),0.,1.);
  let sky=vec3f(.085)+F.skyTop.rgb*(.46+.28*normal.y)+F.skyHorizon.rgb*.14;
  let clSh=cloudShadowQuick(o.world);
  let light=sky+F.sunColor.rgb*(.86*F.sunColor.a*key*clSh);
  let seam=select(0.,1.,iron&&abs(o.uv.y)<.075);
  var col=stone*light*select(.68+.34*smoothstep(.0,.088,rim)+.08*grain,wear,wear>=0.);
  ${lantern?'col=localLit(col,stone,localSkyAt(o.world.xz),o.normal.y);':''}
  col+=sunLamp(o.world,o.normal,stone,false);
  let fracture=1.-smoothstep(.004,.17,rim);
  if(o.ink.y<0.){
    let glitter=smoothstep(.58,.96,grain)*(.55+.45*cos(o.world.y*6.-F.cam.w*2.3));
    let frost=vec3f(.26,.66,.95)*(.11+.23*fracture+.19*glitter);
    col=mix(col,col*vec3f(.59,.89,1.1)+frost,-o.ink.y);
  }else{
    // The bands' seam smoulders by day and glows after dark.
    col+=vec3f(1.,.42,.068)*(.10+.48*F.sunDir.w)*seam;
    if(ember<0.){col+=vec3f(1.,.42,.068)*o.ink.y*(.13+2.1*fracture);}
    else{col+=mix(vec3f(.95,.17,.022),vec3f(1.,.50,.11),ember)*o.ink.y*(.05+.17*(1.-grain)*ember+1.9*ember*ember);}
  }
  let toEye=F.cam.xyz-o.world; let dist=max(length(toEye),.001);
  skyShadeDone=true;
  return vec4f(airBetween(col,o.world,toEye/dist,dist),1.);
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
  constructor(engine){
    this.e=engine;this.chips=this.cells=this.stones=this.n=0;
    this.bodyOrder=new Uint16Array(MAX_STONES);
  }
  static prewarm(device, lFrame, format, depth) {
    const l = layout(device,'arcana',[L.ubo(0,'v'),L.tex(1,'f'),L.samp(2,'f')]);
    const blend = {color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}};
    return Promise.all([
      renderPipeline(device,'stone keep',[lFrame,l],BLOCK,{targets:[{format}],depth}).catch(() => {}),
      renderPipeline(device,'spell seals',[lFrame,l],COMMON+seals(RUNS),{targets:[{format,blend}],depth:{...depth,depthWriteEnabled:false}}).catch(() => {}),
    ]);
  }
  async load(format,depth) {
    const d=this.e.device,l=layout(d,'arcana',[L.ubo(0,'v'),L.tex(1,'f'),L.samp(2,'f')]);
    this.currents=convection(d);
    const sampler=d.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear'});
    this.ubo=uniformBuffer(d,'arcana',4*VECTORS);
    this.bg=bindGroup(d,'arcana',l,[this.ubo,this.currents.view,sampler]);
    const blend={color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}};
    [this.block,this.seal]=await Promise.all([
      renderPipeline(d,'stone keep',[this.e.lFrame,l],BLOCK,{targets:[{format}],depth}),
      renderPipeline(d,'spell seals',[this.e.lFrame,l],COMMON+seals(RUNS),{targets:[{format,blend}],depth:{...depth,depthWriteEnabled:false}}),
    ]);
  }
  destroy(){this._destroyed=true;this.ubo?.destroy();this.currents?.destroy();}
  prepare(game,cam){
    this.chips=this.cells=this.stones=this.n=0;if(!game)return;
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
    let back=MAX_STONES;
    for(let i=0;i<k.n;i++){
      const b=k.blocks[i],x=b.x-cam.x,y=b.y-cam.y,z=b.z-cam.z;
      const along=x*cam.dx+y*cam.dy+z*cam.dz;
      if(along< -1.5||x*x+y*y+z*z>260*260)continue;
      const upDist=cam.dy*(rightX*z-rightZ*x)+(rightZ*cam.dx-rightX*cam.dz)*y;
      if(Math.abs(rightX*x+rightZ*z)>along*slopeX+3||Math.abs(upDist)>along*slopeY+3)continue;
      this.bodyOrder[b.rock?this.chips++:--back]=i;
    }
    d[STONE_START*4-4]=this.chips;
    for(let i=0;i<this.chips+MAX_STONES-back;i++){
      const b=k.blocks[this.bodyOrder[i<this.chips?i:MAX_STONES-1-(i-this.chips)]];
      const o=STONE_START*4+12*this.stones++;
      const up=b.state===0?Math.max(0,1-(k.age-b.row*.025)*4):0;
      d[o]=b.x;d[o+1]=b.y-up*up*1.7;d[o+2]=b.z;d[o+3]=b.tint;
      d[o+4]=b.w;d[o+5]=b.h;d[o+6]=b.d;d[o+7]=b.ice>0?-Math.min(1,b.ice):Math.max(b.glow||0,Math.min(1,up));
      if(b.qw!==undefined){
        d[o+8]=b.qx;d[o+9]=b.qy;d[o+10]=b.qz;d[o+11]=b.qw;
      }else{
        const sx=Math.sin(b.pitch*.5),cx=Math.cos(b.pitch*.5);
        const sy=Math.sin(b.yaw*.5),cy=Math.cos(b.yaw*.5);
        d[o+8]=sx*cy;d[o+9]=sy*cx;d[o+10]=-sy*sx;d[o+11]=cx*cy;
      }
    }
    const cells=game.strata?.visible;
    if(cells?.length){
      const padX=Math.sqrt(1+slopeX*slopeX),padY=Math.sqrt(1+slopeY*slopeY);
      for(let i=0;i<cells.length&&this.cells<MAX_CELLS;i++){
        const a=cells[i],t=a.top,b=a.base;
        const hi=Math.max(t[0],t[1],t[2],t[3]),lo=Math.min(b[0],b[1],b[2],b[3]);
        const x=a.x+.5*a.cell-cam.x,z=a.z+.5*a.cell-cam.z,y=.5*(hi+lo)-cam.y;
        const radius=.5*Math.sqrt(2*a.cell*a.cell+(hi-lo)*(hi-lo));
        const ahead=x*cam.dx+y*cam.dy+z*cam.dz;
        if(ahead< -radius||Math.abs(rightX*x+rightZ*z)>ahead*slopeX+radius*padX)continue;
        const up=cam.dy*(rightX*z-rightZ*x)+(rightZ*cam.dx-rightX*cam.dz)*y;
        if(Math.abs(up)>ahead*slopeY+radius*padY)continue;
        const o=STONE_START*4+12*this.stones++;
        d[o]=a.x;d[o+1]=a.z;d[o+2]=a.cell;d[o+3]=8+a.biome;
        d.set(t,o+4);d.set(b,o+8);
        this.cells++;
      }
    }
    if(this.n||this.stones)this.e.device.queue.writeBuffer(this.ubo,0,d,0,this.stones?STONE_START*4+12*this.stones:RUNS*4+this.n);
  }
  solid(pass,c){
    if(this.stones){
      const instances=this.stones+this.chips;
      pass.setPipeline(this.block);pass.setBindGroup(1,this.bg);pass.draw(36,instances);
      c.draws++;c.tris+=12*instances;
    }
  }
  draw(pass,c){
    if(this.n&&this.seal){pass.setPipeline(this.seal);pass.setBindGroup(1,this.bg);pass.draw(6,this.n);c.draws++;c.tris+=2*this.n;}
  }
}
