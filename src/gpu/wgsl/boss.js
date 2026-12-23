import { FRAME, SKY } from './common.js';
import { lantern, carved } from '../../core/mobile.js';
import { MAX_JOINTS } from '../boss-rig.js';

// The surface of what a guardian is made of, told by its colour: bright warm inks are metal (hammered, scratched, dark
// in its dents), the rest is stone, shell or hide (grain, pitting and fine cracks). It is worked out in the limb's own
// metres, so it neither swims nor stretches; finer than a pixel it fades to its mean. Glowing parts stay as they are.
const RELIEF = /* wgsl */`
struct Skin { normal: vec3f, metal: f32, paint: vec3f, dent: f32 }
fn grit(p: vec3f)->f32 { var q=fract(p*vec3f(.1031,.1130,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
fn lumps(p: vec3f)->f32 {
  let i=floor(p); let f=p-i; let u=f*f*(3.-2.*f);
  let a=mix(vec4f(grit(i),grit(i+vec3f(0.,1.,0.)),grit(i+vec3f(0.,0.,1.)),grit(i+vec3f(0.,1.,1.))),
    vec4f(grit(i+vec3f(1.,0.,0.)),grit(i+vec3f(1.,1.,0.)),grit(i+vec3f(1.,0.,1.)),grit(i+vec3f(1.,1.,1.))),u.x);
  let b=mix(a.xz,a.yw,u.y);
  return mix(b.x,b.y,u.z);
}
fn surface(v: BossVertex,dist: f32)->Skin {
  let n=normalize(v.normal);
  let ax=dpdx(v.world); let ay=dpdy(v.world);
  let px=dist*F.misc.w;
  let ink=v.paint.rgb;
  let warm=ink.r-ink.b;
  let metal=smoothstep(.16,.42,warm)*smoothstep(.30,.42,ink.g/max(ink.r,.001))*(1.-smoothstep(.05,.3,v.paint.a));
  let broad=lumps(v.local*3.1); let mid=lumps(v.local*11.+broad*2.); let fine=lumps(v.local*37.);
  let near=1.-smoothstep(.012,.045,px); let close=1.-smoothstep(.005,.016,px);
  let crack=(1.-smoothstep(.0,.055,abs(lumps(v.local*4.3+mid*.55+9.1)-.5)))*smoothstep(.42,.62,broad)*near*(1.-metal);
  let h=mix(broad*.030+mid*.014*near+fine*.0045*close-crack*.016,mid*.0045*near+fine*.0014*close+broad*.006,metal);
  let hx=dpdx(h); let hy=dpdy(h);
  let r1=cross(ay,n); let r2=cross(n,ax); let det=dot(ax,r1);
  let calm=1.-smoothstep(.02,.4,v.paint.a);
  let bent=normalize(abs(det)*n-sign(det)*(hx*r1+hy*r2)*calm+n*1e-9);
  let grain=mix(.5,mid*.6+fine*.4,near);
  var paint=ink*mix(.74+.34*broad+.26*(grain-.5)*2.,.80+.34*grain,metal);
  paint*=1.-.62*crack;
  paint=mix(ink,paint,calm);
  return Skin(bent,metal,paint,mid);
}`;

export const BOSS = /* wgsl */`
${FRAME}
${SKY}
struct BossUniforms {
  root: vec4f, light: vec4f, state: vec4f,
  pose: array<mat4x4f,${MAX_JOINTS}>,
}
@group(1) @binding(0) var<uniform> B: BossUniforms;
struct BossVertex {
  @builtin(position) pos: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec4f,
  @location(3) local: vec3f,       // where on its own limb (m), so its markings move with it
}${carved?RELIEF:''}
@vertex fn vs(@location(0) p:vec4f,@location(1) n:vec3f,@location(2) ink:vec4f)->BossVertex{
  var o:BossVertex;
  let bone=B.pose[u32(p.w)];
  let local=(bone*vec4f(p.xyz,1.)).xyz;
  o.world=B.root.xyz+local*B.root.w;
  o.pos=toClipWhole(o.world,B.root.xyz);
  o.normal=(bone*vec4f(n,0.)).xyz;
  o.paint=vec4f(ink.rgb*ink.rgb,ink.a);
  o.local=p.xyz*B.root.w+vec3f(p.w*3.7,0.,p.w*1.3);
  return o;
}
@fragment fn fs(v:BossVertex)->@location(0) vec4f{
  let delta=F.cam.xyz-v.world;
  let dist=max(length(delta),.001);
  let view=delta/dist;
  ${carved?'let skin=surface(v,dist);let n=skin.normal;':'let n=v.normal;'}
  let lit=F.sunColor.rgb*F.sunColor.a;
  let sun=clamp(.18+.82*dot(n,F.sunDir.xyz),0.,1.);
  let facet=max(0.,dot(n,normalize(view+F.sunDir.xyz+vec3f(.0001))));
  let shine=facet*facet*facet*facet;
  let rim=1.-clamp(dot(n,view),0.,1.);
  let bounce=mix(vec3f(.079,.062,.055),F.skyTop.rgb*.67,.5+.5*n.y);
  let pulse=B.light.w*(.96+.04*sin(7.*B.state.z+4.*v.world.y));
  let paint=${carved?'skin.paint':'v.paint.rgb'};
  var c=paint*(bounce+lit*sun)+lit*shine*shine*shine*.13;
  ${carved?`// polished metal carries the sky above and the ground below it, and a hard point of sun
  if(skin.metal>.01){
    let r=reflect(-view,n);
    let up=smoothstep(-.18,.32,r.y+.10*(skin.dent-.5));
    let env=mix(vec3f(.085,.066,.050)*(1.+2.*sun),mix(F.skyHorizon.rgb*1.05,F.skyTop.rgb*1.15,smoothstep(.05,.8,r.y)),up);
    let glint=pow(max(dot(r,F.sunDir.xyz),0.),46.);
    c=mix(c,paint*(env*1.75+lit*(sun*.34+glint*4.2)),skin.metal);
  }`:''}
  ${lantern?'c=localLit(c,paint,localSkyAt(v.world.xz),n.y);':''}
  c+=sunLamp(v.world,n,paint,false);
  // Narrow, luminous silhouettes remain legible against night and storms.
  c+=pulse*(B.light.rgb*(.024+.067*B.state.y+.21*rim*rim*rim)+v.paint.a*(paint*2.8+B.light.rgb*.44));
  c+=B.state.x*(vec3f(.62,.29,.14)+paint);
  return vec4f(airBetween(c,v.world,view,dist),1.);
}
`;
