import {localForces} from '../../core/mobile.js';

// Only the particle kernel evaluates the pressure profiles.
// One word per sample. The two banks describe open and sheltered air.
export const PROFILE_WGSL=/*wgsl*/`
var<private> captured:vec4f;
var<private> wakeFlow:vec3f;
var<private> turbulence:f32;
var<private> parcelH:f32;
fn fieldWord(i:u32)->vec4f{
  return unpack4x8unorm(U.fieldLut[i>>2u][i&3u]);
}
fn sectionTile(i:u32,s:vec2f)->vec4f{
  return mix(mix(fieldWord(i),fieldWord(i+1u),s.x),
             mix(fieldWord(i+13u),fieldWord(i+14u),s.x),s.y);
}
fn atSection(mode:u32,x:f32,y:f32,cover:f32)->vec4f{
  let v=vec2f(clamp(x*10.,0.,12.),8.*sqrt(clamp(y/2.4,0.,1.)));
  let p=min(vec2u(v),vec2u(11u,7u));
  let i=mode*234u+13u*p.y+p.x;
  let f=v-vec2f(p);
  var a=sectionTile(i,f);
  if(cover>.001){a=mix(a,sectionTile(i+117u,f),cover);}
  return vec4f((a.xyz*255.-128.)/88.,a.w);
}
// Depth and shear of a driven stream. Opposing flows retain their
// existing collision response. Each plume loses speed toward its edges.
fn streamField(q:vec2f){
  if(U.extra[3].z<=0.){return;}
  ${localForces?'if(outsidePower(q,U.reach[2])){return;}':''}
  var slow=vec3f(0.);
  var sum=0.;
  for(var i=0;i<4;i++){
    let a=U.streams[2*i];
    if(a.w<=0.){continue;}
    let rel=(q-a.xy)/max(.5,a.z);
    if(dot(rel,rel)>=1.){continue;}
    let aim=U.streams[2*i+1].xy;
    let crossDir=vec2f(-aim.y,aim.x);
    let y=parcelH/max(.5,a.z);
    let u=atSection(3u,.5*dot(rel,aim)+.6,y,U.shelter[1][i]);
    let k=(1.-smoothstep(.5,1.,length(rel)));
    let side=1.-smoothstep(.15,1.,abs(dot(rel,crossDir)));
    let density=side*(1.-smoothstep(.6,2.4,y));
    let bend=aim*(.48*(clamp(1.3*u.x,0.,1.35)*density-1.))+crossDir*clamp(u.y,-.23,.23)*side;
    slow+=vec3f(bend.x,clamp(u.z,-.17,.23)*density,bend.y)*a.w*k;
    turbulence=max(turbulence,u.w*k*density);
    sum+=k;
  }
  wakeFlow+=slow/max(1.,sum);
}
`;
