import {FRAME} from './common.js';
import {lightPower,motes,lantern,firefly,sandboxV2} from '../../core/mobile.js';
import {MOTE_FLOATS} from '../../core/motes.js';

import {MAX_WAKES} from '../../core/wake.js';

const resources=/* wgsl */`
struct Puff { centre:vec4f, motion:vec4f, tip:vec4f }
struct Wake { counts:vec4f, cloud:array<Puff,${MAX_WAKES}>${motes?`, gust:array<vec4f,${MOTE_FLOATS/4}>`:''} }
@group(1) @binding(0) var<uniform> W:Wake;
@group(1) @binding(1) var fluid:texture_2d_array<f32>;
@group(1) @binding(2) var linearFx:sampler;
@group(1) @binding(3) var eddies:texture_2d<f32>;
@group(1) @binding(4) var repeatFx:sampler;
`;

// Projected footprint sets both the radius limit and atlas mip. Keep a
// half texel inside the selected cell even at the coarsest trilinear tap.
const drawWake=tile=>/* wgsl */`
  if(id>=u32(W.counts.x)){
    let a=W.cloud[id-u32(W.counts.x)];
    let age=a.motion.x;
    let kind=a.motion.w;
    let trail=kind==1.;
    let mist=trail || kind==2.;
    let clip=toClip(a.centre.xyz);
    if(trail){
      // Each pair of tips belongs to the same world-space trail. Shorten
      // segments near the lens before perspective division during fast turns.
      let front=toClip(a.tip.xyz);
      if(max(clip.w,front.w)<1. || a.motion.z<=0.){
        o.pos=vec4f(2.,2.,0.,1.);
        return o;
      }
      let tail=mix(clip,front,clamp((1.-clip.w)/max(.001,front.w-clip.w),0.,1.));
      let lead=mix(front,clip,clamp((1.-front.w)/max(.001,clip.w-front.w),0.,1.));
      let middle=mix(tail,lead,t);
      // Derive the width direction at the node. Two strips sharing the
      // same point must agree there, including in a steep bank.
      let origin=toClip(F.player.xyz+vec3f(0.,.92,0.));
      let d=(origin.xy/max(origin.w,.1)-middle.xy/middle.w)*F.viewport.xy;
      let across=vec2f(-d.y,d.x)*inverseSqrt(max(1.,dot(d,d)));
      let at=mix(age,a.tip.w,t);
      let r=min(.067*middle.w,a.centre.w*(.13+.87*smoothstep(.0,.42,at)));
      let offset=side*across*r*2.*F.viewport.zw/F.misc.w;
      o.pos=middle+vec4f(offset,0.,0.);
      o.shape=vec2f(side,at);
      o.info=vec4f(floor(30.+17.*sin(F.cam.w*2.4)),1.,1.,.032);
      let alpha=a.motion.z*smoothstep(1.,3.8,middle.w)*smoothstep(0.,.06,at)*(1.-smoothstep(.48,1.,at));
      let hue=select(vec3f(.69,.92,1.14),vec3f(.23,.55,.88),W.counts.w>.5);
      o.light=vec4f(hue*(.58+.31*F.sunColor.a),alpha);
      return o;
    }
    let depth=clip.w;
    let heightAtEye=max(.0001,F.misc.w*F.viewport.y*depth);
    let radius=min(a.centre.w,heightAtEye*.148);
    let near=smoothstep(.85,4.2,depth);
    let dist=1.-smoothstep(85.,165.,depth);
    if(near*dist<.001 || abs(clip.x)>1.38*depth || abs(clip.y)>1.38*depth){
      o.pos=vec4f(2.,2.,0.,1.);
      return o;
    }
    let halfY=select(.52,1.02,kind>=2.);
    let twist=a.motion.y*select(.72,1.62,kind==3.);
    let axis=vec2f(cos(twist),sin(twist));
    let offset=radius*(side*axis+halfY*v*vec2f(-axis.y,axis.x));
    o.pos=toClipWhole(a.centre.xyz+right*offset.x+up*offset.y,a.centre.xyz);
    let texels=${tile}.;
    let lod=clamp(log2(max(1.,texels*F.misc.w*depth/(2.*radius*halfY))),0.,2.);
    let cell=floor(min(age*64.,63.));
    let layer=select(2.,3.,mist);
    o.info=vec4f(cell,layer,lod,.5*exp2(ceil(lod))/texels);
    o.shape=vec2f(side*select(1.,-1.,twist<0.),v);
    let spin0=a.motion.y/(.38+age);
    o.noise=o.shape*vec2f(.47,.33)+vec2f(spin0*3.+age*.25,spin0-age*.36);
    let ambient=F.skyHorizon.rgb*.52+F.skyTop.rgb*.16;
    let light=ambient+F.sunColor.rgb*(.48*F.sunColor.a*(1.-.7*F.skyTop.w));
    let sand=mix(F.pal[11].rgb,vec3f(.93,.64,.38),.28);
    let powder=select(sand,vec3f(.54,.72,.97),W.counts.w>.5);
    let reflectance=select(powder,vec3f(.79,.94,1.09),mist);
    let col=reflectance*(light+select(.06,.26,mist)${motes?'+lampFill(a.centre.xyz)*.36':''});
    o.light=vec4f(col,a.motion.z*near*dist);
    return o;
  }
`;

const shadeWake=/* wgsl */`
  if(i.info.y>0.){
    let cell=u32(i.info.x);
    let corner=vec2f(f32(cell&7u),f32(cell>>3u));
    let trail=i.info.y==1.;
    var uv=select(i.shape*vec2f(.5,-.5)+.5,vec2f(.5+i.shape.x*.35,.32+i.shape.y*.55),trail);
    var turbulence=vec4f(.5);
    if(!trail){
      // Reuse the terrain's tiled field to disturb each volume's outline.
      // The phase moves with that parcel, independent of the camera.
      turbulence=textureSampleLevel(eddies,repeatFx,i.noise,i.info.z+1.);
      uv+=(turbulence.rg-.5)*.21;
    }
    let local=clamp(uv,vec2f(i.info.w),vec2f(1.-i.info.w));
    let f=textureSampleLevel(fluid,linearFx,(corner+local)*.125,select(i32(i.info.y),3,trail),i.info.z);
    if(trail){
      let centre=max(0.,1.-i.shape.x*i.shape.x);
      let a=i.light.a*centre*centre*(.62+.38*f.a);
      let core=1.-smoothstep(0.,.25,abs(i.shape.x));
      return vec4f((i.light.rgb+.35*core)*a,a);
    }
    let sun=vec2f(dot(F.sunDir.xyz,F.camRight.xyz),dot(F.sunDir.xyz,F.camUp.xyz));
    let lit=clamp(.56+.53*f.b+.44*dot(sun,f.rg-.5),.38,1.3);
    let feather=1.-smoothstep(.02,.66,dot(i.shape,i.shape));
    let detail=smoothstep(.15,.86,mix(turbulence.a,turbulence.b,.32));
    let alpha=i.light.a*f.a*feather*detail;
    return vec4f(i.light.rgb*lit*alpha,alpha);
  }
`;

// The wind fit uses the accumulated distance travelled since map load,
// so a turn in the wind changes the slope without teleporting the motes.
export function weatherShader(fit=null,fxN=0,star=false){
  const pollen=fit?`F.drift.zw*${fit.pollen}-F.world.xy`:'air*age*.14';
  const fall=fit?`F.drift.zw*select(${fit.rain},${fit.snow},snow)-F.world.xy`:'air*age*.56';
  const local=motes&&fxN&&fit;
  return /* wgsl */`
${FRAME}
${fxN?resources:''}
struct WeatherVertex {
  @builtin(position) pos:vec4f,
  @location(0) shape:vec2f,
  @location(1) light:vec4f
  ${fxN?', @location(2) @interpolate(flat) info:vec4f, @location(3) noise:vec2f':''}
}
@vertex fn vs(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32,
               @location(0) seed:vec4f)->WeatherVertex{
  let age=F.cam.w;
  let right=F.camRight.xyz;
  let up=F.camUp.xyz;
  let side=f32(i%2u)*2.-1.;
  let t=f32(i/2u)/3.;
  let v=t*2.-1.;
  var o:WeatherVertex;
  ${lightPower?`
  if(F.lamp.w>0. && f32(id)>=F.lampInfo.w){
    let k=f32(id)-F.lampInfo.w;
    let clock=F.lampInfo.z;
    let centre=F.lamp.xyz;
    let far=distance(centre,F.cam.xyz);
    let scale=max(.26+.14*F.lampInfo.y,far*F.misc.w*1.55);
    var point=centre;
    var radius=scale*5.6;
    if(k>0.){
      let a=clock*(1.4+.4*seed.x)+k*2.4;
      let r=scale*(1.55+seed.w+.42*sin(a*1.4));
      point+=r*vec3f(cos(a),.77*sin(a+k*.52),sin(a));
      radius=scale*${star&&fxN?'(.038+.075*seed.y)':'.18'};
    }
    o.pos=toClipWhole(point+radius*(side*right+v*up),centre);
    o.shape=vec2f(side,v);
    o.light=vec4f(k,clock,F.lampInfo.y,-F.lamp.w);
    return o;
  }`:''}
  ${fxN?drawWake(fxN/8):''}
  ${local?'let seedOffset=W.gust[id*2u].xyz;':''}
  var p=F.player.xyz;
  let air=${fxN&&fit?'W.counts.yz':'F.wind.xy*min(10.,F.wind.z)'};
  let counts=F.worldx[0];
  var rgba=vec4f(0.);
  if(f32(id)<counts.y){
    // Anchor a repeating volume in world space. Slow settling and a lateral
    // gust create drifting arcs even when the camera is stationary.
    let y=fract(seed.z-age*(.041+.017*seed.w)${local?'+seedOffset.z':''});
    let drift=${pollen}+vec2f(sin(age*1.6+seed.x*21.),cos(age+seed.y*31.))*.24;
    let d=(fract(seed.xy+(drift-p.xz)/14.${local?'+seedOffset.xy':''})-.5)*14.;
    p+=vec3f(d.x,.12+3.2*y,d.y);
    let r=max(.008,distance(p,F.cam.xyz)*F.misc.w*.92);
    p+=r*(right*side+up*v);
    let fade=smoothstep(0.,.18,min(1.-y,y))*(1.-smoothstep(4.8,7.,length(d)));
    rgba=vec4f(mix(vec3f(.91,.68,.31),vec3f(1.7,1.45,.88),seed.w),.52*fade);
  }else if(f32(id)<counts.y+counts.z){
    let fast=F.worldx[1].z;
    let az=F.camRight.w;
    let el=F.worldx[1].w;
    let forward=vec3f(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
    let a=fract(age*(1.8+seed.w)+seed.z);
    let signK=select(-1.,1.,id%2u==0u);
    let across=signK*(.61+1.4*seed.x+.19*t*t);
    let curve=.15*sin(seed.y*39.+t*2.+age*2.);
    p+=vec3f(0.,1.,0.)+forward*(3.-5.*a-t*(1.6+fast*2.));
    p+=right*(across+side*(.007+.004*fast))+up*((seed.y-.5)*2.+curve);
    let eyeDepth=dot(p-F.cam.xyz,cross(up,right));
    rgba=vec4f(.81,1.09,1.25,.37*fast*sin(3.14159*a)*smoothstep(.9,2.8,eyeDepth));
  }else{
    let snow=counts.w<0.;
    let speed=select(12.+5.*seed.w,1.25+seed.w,snow);
    let fall=fract(seed.z+age*(speed/12.)${local?'+seedOffset.z':''});
    let gust=${fall}+select(vec2f(0.),.47*vec2f(sin(age+seed.w*32.),cos(age*1.1+seed.z*12.)),snow);
    let d=(fract(seed.xy+(gust-F.cam.xz)/18.${local?'+seedOffset.xy':''})-.5)*18.;
    p=F.cam.xyz+vec3f(d.x,(.5-fall)*12.,d.y);
    let r=max(.008,distance(p,F.cam.xyz)*F.misc.w*.75);
    let streak=vec3f(${fit?.rain??.56}*air.x,-speed,${fit?.rain??.56}*air.y)${local?'+W.gust[id*2u+1u].xyz':''};
    p+=right*r*side+v*select(streak*.013,up*r*1.45,snow);
    let groundCut=smoothstep(min(F.player.y,F.cam.y)-1.6,min(F.player.y,F.cam.y)-.1,p.y);
    let fade=groundCut*smoothstep(0.,.14,min(fall,1.-fall))*smoothstep(.6,2.2,length(d));
    rgba=vec4f(.72,.85,1.,fade*select(.34,.79,snow)*(1.-smoothstep(6.,9.,length(d))));
  }
  ${local?`if(F.lamp.w>0.${sandboxV2?'||F.dynPos[0].w>0.':''}){rgba=vec4f(rgba.rgb+lampFill(p)*.3,rgba.a);}`:''}
  o.pos=toClip(p);
  o.shape=vec2f(side,v);
  o.light=rgba;
  return o;
}
@fragment fn fs(i:WeatherVertex)->@location(0) vec4f{
  ${lightPower?`
  if(i.light.w<0.){
    let d2=dot(i.shape,i.shape);
    let amt=${lantern?'(-i.light.w)/(1.+.16*max(0.,-i.light.w-1.))':'-i.light.w'};
    if(i.light.x>.5){
      return vec4f(${firefly?'vec3f(1.7,.47,.06)':'vec3f(2.9,1.5,.4)'}*amt*max(0.,1.-d2),0.);
    }
    let d=sqrt(d2);
    ${firefly?`
    // A tiny warm heart and a soft amber aura. Keep the cast radius,
    // direction and shadow field steady as the luminous centre breathes.
    let pulse=1.+.035*sin(i.light.y*2.3)+.022*sin(i.light.y*3.7);
    let heart=1.-smoothstep(.038,.136,d);
    let feather=1.-smoothstep(.015,.31,d);
    let halo=max(0.,1.-d)/(1.+36.*d2);
    let gain=amt/(1.+.65*amt);
    let warm=vec3f(1.,.146,.017)*(.73*halo+1.24*feather);
    return vec4f((warm+vec3f(2.15,.72,.16)*heart)*gain*pulse,heart*min(1.,amt));
    `:star && fxN?`
    // Emission and extinction are integrated offline for each frame.
    // Only the orb uses these taps. Use the existing weather binding.
    let t=fract(i.light.y*.355)*64.;
    let frame=floor(t);
    let next=frame+1.-64.*step(63.,frame);
    let uv=clamp(vec2f(i.shape.x,-i.shape.y)*1.21+.5,vec2f(.035),vec2f(.965));
    let a=vec2f(frame-8.*floor(frame/8.),floor(frame/8.));
    let b=vec2f(next-8.*floor(next/8.),floor(next/8.));
    var field=vec3f(0.);
    if(d<.408){
      let sampleA=textureSampleLevel(fluid,linearFx,(a+uv)*.125,4,0.).rgb;
      let sampleB=textureSampleLevel(fluid,linearFx,(b+uv)*.125,4,0.).rgb;
      field=mix(sampleA*sampleA,sampleB*sampleB,fract(t));
    }
    let edge=1.-smoothstep(.335,.408,d);
    let plume=field.r*edge;
    let sun=field.g;
    let arches=field.b*edge;
    let glow=max(0.,1.-d);
    // Keep the cooler surface visible through the surrounding glow.
    let core=sun*(vec3f(2.55,.60,.08)+sun*sun*vec3f(5.,4.7,3.3));
    let rays=vec3f(1.,.215,.018)*(plume*1.42+arches*.73)+vec3f(1.,.69,.21)*arches*arches*4.6;
    let air=vec3f(1.,.405,.094)*(.6+.2*i.light.z)*glow*glow/(.13+9.*d2);
    return vec4f(air*amt*mix(.056,.53,smoothstep(.09,.28,d))+(core+rays)*sqrt(amt),min(1.,amt)*smoothstep(.014,.11,sun));
    `:`
    let a=atan2(i.shape.y,i.shape.x+.00001);
    let corona=.19+.018*sin(a*7.+i.light.y*3.)+.009*cos(a*11.-i.light.y*5.);
    let flame=1.-smoothstep(.0,.051,abs(d-corona));
    let core=1.-smoothstep(.12,.18,d);
    let scatter=max(0.,1.-d);
    let glow=scatter*scatter/(.045+8.*d2);
    let hdr=vec3f(1.,.38,.075)*(glow*.78+flame*1.65)+core*vec3f(6.,5.,3.2);
    return vec4f(hdr*amt,core*min(1.,amt));
    `}
  }`:''}
  ${fxN?shadeWake:''}
  let a=i.light.a*max(0.,1.-dot(i.shape,i.shape));
  return vec4f(i.light.rgb*a,a);
}
`;
}
