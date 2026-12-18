import { FRAME, SKY } from './common.js';
import { lantern } from '../../core/mobile.js';
import { MAX_JOINTS } from '../boss-rig.js';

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
}
@vertex fn vs(@location(0) p:vec4f,@location(1) n:vec3f,@location(2) ink:vec4f)->BossVertex{
  var o:BossVertex;
  let bone=B.pose[u32(p.w)];
  let local=(bone*vec4f(p.xyz,1.)).xyz;
  o.world=B.root.xyz+local*B.root.w;
  o.pos=toClipWhole(o.world,B.root.xyz);
  o.normal=(bone*vec4f(n,0.)).xyz;
  o.paint=vec4f(ink.rgb*ink.rgb,ink.a);
  return o;
}
@fragment fn fs(v:BossVertex)->@location(0) vec4f{
  let delta=F.cam.xyz-v.world;
  let dist=max(length(delta),.001);
  let view=delta/dist;
  let n=v.normal;
  let lit=F.sunColor.rgb*F.sunColor.a;
  let sun=clamp(.18+.82*dot(n,F.sunDir.xyz),0.,1.);
  let facet=max(0.,dot(n,normalize(view+F.sunDir.xyz+vec3f(.0001))));
  let shine=facet*facet*facet*facet;
  let rim=1.-clamp(dot(n,view),0.,1.);
  let bounce=mix(vec3f(.079,.062,.055),F.skyTop.rgb*.67,.5+.5*n.y);
  let pulse=B.light.w*(.96+.04*sin(7.*B.state.z+4.*v.world.y));
  let paint=v.paint.rgb;
  var c=paint*(bounce+lit*sun)+lit*shine*shine*shine*.13;
  ${lantern?'c=localLit(c,paint,localSkyAt(v.world.xz),n.y);':''}
  c+=sunLamp(v.world,n,paint,false);
  // Narrow, luminous silhouettes remain legible against night and storms.
  c+=pulse*(B.light.rgb*(.024+.067*B.state.y+.21*rim*rim*rim)+v.paint.a*(paint*2.8+B.light.rgb*.44));
  c+=B.state.x*(vec3f(.62,.29,.14)+paint);
  return vec4f(airBetween(c,v.world,view,dist),1.);
}
`;
