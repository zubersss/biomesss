import {FRAME} from './common.js';

// One strip batch for wind ribbons, pollen, rain and snow. F.worldx spare
// lanes hold the counts, signed rain amount, flight speed and elevation.
// camRight.w carries the direction of motion. No depth copies or samplers.
export const WEATHER=/* wgsl */`
${FRAME}
struct WeatherVertex {
  @builtin(position) pos:vec4f,
  @location(0) shape:vec2f,
  @location(1) light:vec4f
}
@vertex fn vs(@builtin(vertex_index) i:u32,@builtin(instance_index) id:u32,
               @location(0) seed:vec4f)->WeatherVertex{
  let age=F.cam.w;
  let right=F.camRight.xyz;
  let up=F.camUp.xyz;
  let side=f32(i%2u)*2.-1.;
  let t=f32(i/2u)/3.;
  let v=t*2.-1.;
  var p=F.player.xyz;
  let air=F.wind.xy*min(10.,F.wind.z);
  let counts=F.worldx[0];
  var rgba=vec4f(0.);
  if(f32(id)<counts.y){
    // Anchor a repeating volume in world space. Slow settling and a lateral
    // gust create drifting arcs even when the camera is stationary.
    let y=fract(seed.z-age*(.041+.017*seed.w));
    let drift=air*age*.14+vec2f(sin(age*1.6+seed.x*21.),cos(age+seed.y*31.))*.24;
    let d=(fract(seed.xy+(drift-p.xz)/14.)-.5)*14.;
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
    let fall=fract(seed.z+age*(speed/12.));
    let gust=air*age*.56+select(vec2f(0.),.47*vec2f(sin(age+seed.w*32.),cos(age*1.1+seed.z*12.)),snow);
    let d=(fract(seed.xy+(gust-F.cam.xz)/18.)-.5)*18.;
    p=F.cam.xyz+vec3f(d.x,(.5-fall)*12.,d.y);
    let r=max(.008,distance(p,F.cam.xyz)*F.misc.w*.75);
    p+=right*r*side+v*select(vec3f(.56*air.x,-speed,.56*air.y)*.013,up*r*1.45,snow);
    let fade=smoothstep(0.,.14,min(fall,1.-fall))*smoothstep(.6,2.2,length(d));
    rgba=vec4f(.72,.85,1.,fade*select(.34,.79,snow)*(1.-smoothstep(6.,9.,length(d))));
  }
  var o:WeatherVertex;
  o.pos=toClip(p);
  o.shape=vec2f(side,v);
  o.light=rgba;
  return o;
}
@fragment fn fs(i:WeatherVertex)->@location(0) vec4f{
  let a=i.light.a*max(0.,1.-dot(i.shape,i.shape));
  return vec4f(i.light.rgb*a,a);
}
`;
