import { castShadow, firefly } from '../../core/mobile.js';
import { shadowRadius } from '../../game/light.js';

// Compiled into the existing draw and vegetation preparation shaders.
// A signed radial field changes illumination locally. The actual world
// clock, cloud history and simulation keep running unchanged.
export const LANTERN = /* wgsl */`
fn localSkyAt(xz:vec2f)->f32{
  if(F.zone.w==0.){return 0.;}
  let p=xz-F.zone.xy;
  return F.zone.w*(1.-smoothstep(.23,1.,dot(p,p)/max(1.,F.zone.z*F.zone.z)));
}
fn localLit(col:vec3f,base:vec3f,k:f32,up:f32)->vec3f{
  if(k==0.){return col;}
  // Leave existing material detail and part of the directional shade.
  let noon=base*vec3f(1.72,1.58,1.34)*(.66+.34*max(0.,up))+col*.23;
  let moon=base*vec3f(.096,.161,.295)*(.72+.28*max(0.,up))+col*vec3f(.054,.079,.15);
  return mix(col,select(moon,noon,k>0.),abs(k));
}
fn lampTint()->vec3f{
  return ${firefly?'mix(vec3f(1.,.89,.74),vec3f(1.,.95,.88),F.lampInfo.y)':'mix(vec3f(1.,.52,.202),vec3f(1.,.768,.467),F.lampInfo.y)'};
}
// Direct light has a compact soft core. The wider, indirect component
// carries the gathered light across a field without clipping the centre.
fn lampFalloff(d2:f32,r:f32)->f32{
  let u=d2/(r*r);
  let edge=max(0.,1.-u);
  let core=1.68+.77*F.lampInfo.y;
  let radiance=F.lamp.w*(3.4/(1.+d2/(core*core))+.062/(1.+3.8*u+.007*d2))*edge*edge;
  return radiance/(1.+.22*radiance);
}
fn lampFill(world:vec3f)->vec3f{
  var acc=dynLightsFill(world);
  if(F.lamp.w>0.){
    let d=F.lamp.xyz-world;
    let d2=dot(d,d);
    var vis=1.;
    if(d2<lampGrid*lampGrid){vis=lampBounce(lampMaskAt(d),d2);}
    acc+=lampTint()*lampFalloff(d2,F.lampInfo.x)*.53*vis;
  }
  return acc;
}
// Ground and blades use the same world-space footprint and softness.
// Fade back to unoccluded bounce beyond the small local visibility grid.
const lampGrid=${shadowRadius.toFixed(1)};
fn lampMaskAt(d:vec3f)->f32{
  let cell=clamp(8.-d.xz*(8./lampGrid),vec2f(0.),vec2f(15.999));
  let i=vec2u(cell);
  let a=unpack4x8unorm(F.lampMask[i.y*4u+i.x/4u][i.x%4u]);
  let w=smoothstep(vec2f(0.),vec2f(1.),fract(cell));
  return mix(mix(a.x,a.y,w.x),mix(a.z,a.w,w.x),w.y);
}
fn lampBounce(vis:f32,d2:f32)->f32{
  return mix(.15+.85*vis,1.,smoothstep(.43,1.,d2/(lampGrid*lampGrid)));
}
fn lampGrass(world:vec3f)->vec3f{
  let fill=dynLightsFill(world)*.56;
  if(F.lamp.w<=0.){return fill;}
  let d=F.lamp.xyz-world;
  let d2=dot(d,d);
  let r=F.lampInfo.x;
  if(d2>=r*r){return fill;}
  let dir=d*inverseSqrt(max(.001,d2));
  var vis=1.;
  if(d2<lampGrid*lampGrid){
    vis=lampMaskAt(d);
    ${castShadow?`// One soft silhouette per clump. Fingers and sleeves can
    // otherwise switch a whole cluster between light and dark.
    if(F.caster[0].w>0.){
      let foot=(F.caster[3]+F.caster[4])*.5;
      vis*=1.-.68*limbShade(foot,F.caster[1],-dir,sqrt(max(.001,d2)),.32);
    }`:''}
    vis=lampBounce(vis,d2);
  }
  return fill+lampTint()*lampFalloff(d2,r)*(.40+.31*max(0.,dir.y))*vis;
}
fn sunLamp(world:vec3f, normal:vec3f, base:vec3f, surface:bool)->vec3f{
  var acc=dynLightsAt(world,normal,base);
  if(F.lamp.w<=0.){return acc;}
  let d=F.lamp.xyz-world;
  let d2=dot(d,d);
  let r=F.lampInfo.x;
  if(d2>=r*r){return acc;}
  let dir=d*inverseSqrt(max(.001,d2));
  var vis=1.;
  if(d2<lampGrid*lampGrid){
    vis=lampMaskAt(d);
    ${castShadow?'if(surface){vis*=travellerShade(-dir,sqrt(max(.001,d2)));}':''}
    vis=lampBounce(vis,d2);
  }
  let incidence=clamp(dot(dir,normal)*.78+.22,0.,1.);
  let diffuse=.18+.82*incidence;
  let hv=normalize(dir+normalize(F.cam.xyz-world)+.0001);
  let nh=max(0.,dot(normal,hv));
  let nh4=nh*nh*nh*nh;
  // Keep glitter off dry soil. Wet surfaces get their own reflection.
  let spec=select(.033,.003,surface)*nh4*nh4*nh4;
  let glow=(base*diffuse+spec)*lampTint()*lampFalloff(d2,r)*vis;
  return acc+glow/(1.+.20*max(glow.r,glow.g));
}
// Project the finite orb onto the existing reflected view ray. Broaden
// with distance, pixel footprint and roughness rather than tracing a
// second view. Foam and refraction are applied by the water material.
fn lampMirror(world:vec3f,ray:vec3f,fres:f32,rough:f32,px:f32)->vec3f{
  if(F.lamp.w<=0.){return vec3f(0.);}
  let d=F.lamp.xyz-world;
  let d2=dot(d,d);
  let r=F.lampInfo.x;
  if(d2>=r*r || d.y<=0.){return vec3f(0.);}
  let t=max(0.,dot(d,ray));
  let miss=d-ray*t;
  let radius=.26+.14*F.lampInfo.y;
  let blur=rough*t+.45*min(px,1.5);
  let width=radius+blur;
  let u=dot(miss,miss)/(width*width);
  let core=1.-smoothstep(.24,1.8,u);
  let fringe=1./(1.+.48*u);
  let trail=fringe*fringe;
  let edge=max(0.,1.-d2/(r*r));
  let gain=(.11+.89*fres)*smoothstep(0.,.45,t)*smoothstep(0.,.6,d.y)*edge*edge;
  let energy=radius/width*sqrt(F.lamp.w);
  let glow=vec3f(1.,.97,.91)*(core*4.5)+lampTint()*trail*3.1;
  var vis=1.;
  if(d2<lampGrid*lampGrid){vis=lampBounce(lampMaskAt(d),d2);}
  return (glow*energy*gain+lampTint()*lampFalloff(d2,r)*vec3f(.026,.031,.037))*vis;
}
`;
