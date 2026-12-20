// A second range in the existing position / life / velocity / kind
// buffer. The ordinary pool, its governor and its material cards are
// independent. These are one-pixel grains with persistent world state.
import {longDrift,lantern,grainMotion,grainWork,grainFlow,grainContact,wildPhysics,sandboxV2,grains,swarm,clearLight} from '../../core/mobile.js';
import {FRAME,SKY} from './common.js';
import {driftStep,CLOCK_HZ} from './drift.js';
import {BASE_POOL,BANKS,BANK_SIZE,RESIDENT,DRAW_BANK,SAMPLE_ADVANCE,BANK_DRAW_CAP,BANK_DRAW_STRIDE,pointRank} from '../powder-clock.js';
export const POWDER_DRAW_BINDING=(grains?5:4)+(swarm?1:0);

// Keep loose specks translucent between the eye and the traveller. The
// taper follows the character in world space without a hard screen mask.
export const particleSightline=clearLight ? /* wgsl */`
fn particleSightline(pos:vec3f)->f32{
  let axis=F.player.xyz+vec3f(0.,1.,0.)-F.cam.xyz;
  let delta=pos-F.cam.xyz;
  let t=clamp(dot(delta,axis)/max(.01,dot(axis,axis)),0.,1.);
  let off=delta-t*axis;
  let width=.23+.88*t;
  return .15+.85*smoothstep(.02,width*width,dot(off,off));
}`:'';

// Uses the particle stage's existing terrain and power bindings. Life
// encodes three states: tucked in the ball (8), in a column (4), or
// loose with seconds left (0..3). Material and brightness share kind.
export const powderStep=longDrift ? driftStep(grainWork) : /* wgsl */`
var<workgroup> living:atomic<u32>;
var<workgroup> boundGrains:atomic<u32>;
fn powder(id:u32){
  let i=${BASE_POOL}u+id;
  let ball=U.ball; let mode=U.hold.z;
  let gathering=ball.w>0. && mode==1.;
  let primary=U.whirls[0]; let secondary=U.whirls[3];
  var pt=parts[i];
  let fresh=pt.life<=0.;
  if(fresh && ((!gathering && max(primary.w,secondary.w)<2.) ||
       (id+u32(U.b.w))%37u!=0u)){return;}
  let seed=pcg(id+927u);
  let a=f32(seed&65535u)*(1./65536.);
  let b=f32(seed>>16u)*(1./65536.);
  let f=pcg(seed);
  let c=f32(f&65535u)*(1./65536.);
  let j=f32(f>>16u)*(1./65536.);
  let worldSize=U.a.z*U.a.w;
  let other=secondary.w>1. && (primary.w<1. || select(
      distance(pt.pos.xz,secondary.xy)*primary.z<distance(pt.pos.xz,primary.xy)*secondary.z,
      a<.5,fresh));
  let w=select(primary,secondary,other);
  let follow=select(U.whirlStep.xy,U.whirlStep.zw,other);
  let radius=max(.5,w.z);
  let useBall=gathering && (w.w<2. || (id&7u)!=0u);
  if(fresh){
    let source=select(w.xy,ball.xz,useBall);
    let reach=select(min(38.,radius),min(34.,U.hold.x),useBall);
    if(distance(source,U.cam.xz)>145.+reach){return;}
    let angle=6.283185*a+U.a.y*.55;
    let q0=source+vec2f(cos(angle),sin(angle))*(.19+.70*sqrt(b))*reach;
    if(any(q0<vec2f(0.)) || any(q0>=vec2f(worldSize))){return;}
    let cell=vec2i(q0/U.a.z);
    let sf=surface(q0);
    let loose=textureLoad(tLoose,cell,0).xyz+.001*textureLoad(tA,cell,0).xyz;
    let grass=textureLoad(tGr,cell,0).x;
    let flower=textureLoad(tB,cell,0);
    var material=1.; // ochre dust
    if(loose.z>.0001){material=3.;}
    if(grass>.02 && c<min(1.,grass*1.7)){material=select(3.,4.,useBall);}
    if(j<flower.x*flower.y*(1.-flower.z)){material=5.;}
    if(loose.x>.015 && grass<.1){material=1.;}
    if(loose.y>.002 && loose.y>loose.x){material=2.;}
    if(sf.y>.05){material=select(6.,2.,textureLoad(tV,cell,0).z>.01);}
    pt.kind=material+.5;
    pt.pos=vec3f(q0.x,sf.x+.06+.27*j,q0.y);
    pt.vel=vec3f(0.,.65+2.*c,0.);
    pt.life=1.9;
  }
  let q=pt.pos.xz;
  let time=timeAt(q);
  let dt=min(.067,stepDt()*max(0.,time.x));
  if(time.y>.3 || dt<=0.){
    if(!fresh){atomicAdd(&living,1u);}
    if(!fresh && pt.life>=4.){atomicAdd(&boundGrains,1u);}
    return;
  }
  let material=floor(pt.kind);
  let grit=material==1. || material==6.;
  let delta=U.travel.xyz;
  let offset=pt.pos-(ball.xyz-select(delta,vec3f(0.),fresh));
  let distance2=dot(offset,offset);
  let held=pt.life>=8.;
  let oldWind=pt.life==4.;
  let drift=mode==2.;
  let inRange=distance2<U.hold.x*U.hold.x;
  let column=w.w>1. && distance(w.xy,q)<1.62*radius;
  let caught=ball.w>0. && inRange && (gathering || held) && !(column && drift);
  let letGo=drift && U.travel.w>(.45+2.95*c+.25*a)*select(1.,.76,grit);
  var light=.62;
  if(caught && !letGo){
    // A volume distribution, with differential rotation. An arrival
    // spirals in on its own orbit, then continues rolling under the skin.
    let r=max(.1,ball.w)*select(1.,1.24,material==1.);
    let lat=2.*a-1.;
    let arm=offset.xz;
    let dist=max(.001,length(arm));
    let outward=arm/dist;
    // A rolling ridge travels across the surface. The core stays packed
    // while the exposed outer layers rotate at different angular speeds.
    let wave=outward.x*cos(U.a.y*1.7+lat*5.)+outward.y*sin(U.a.y*1.7+lat*5.);
    let shell=r*pow(max(.0001,b),.333333)*(1.+b*(.065*wave+.036*(j-.5)));
    let spread=select(0.,smoothstep(.25,3.,U.travel.w),drift);
    let goal=shell*sqrt(max(0.,1.-lat*lat))*(1.+spread*.28);
    let spin=dt*(1.12+1.78*(1.-b)+.77*j)*(1.-.68*spread);
    let axis=outward*(1.-.5*spin*spin)+vec2f(-outward.y,outward.x)*spin;
    let k=min(1.,dt*(4.2+5.6*U.hold.y));
    let radial=dist+clamp((goal-dist)*k,-dt*(19.+21.*c),dt*18.);
    let toward=axis*radial-arm;
    let vertical=clamp((lat*shell-offset.y)*k,-dt*23.,dt*20.);
    let motion=vec3f(toward.x,vertical,toward.y);
    pt.vel=motion/dt;
    if(mode==3.){pt.vel+=delta/dt;}
    pt.pos+=motion+select(delta,vec3f(0.),fresh);
    let n=vec3f(axis.x,lat,axis.y);
    light=clamp(.39+.24*lat+.24*dot(n,U.sun.xyz)+.12*wave*b,.065,.98);
    pt.life=8.;
  }else if(column){
    // Preserve spin in the moving reference frame. A narrow waist opens
    // into a rolling lip. Material continues to circulate vertically.
    let step=select(follow,vec2f(0.),fresh);
    let arm=q-w.xy+step;
    let dist=max(.001,length(arm));
    let h=bil(tH,w.xy).x;
    let height=clamp(radius*2.75,8.,54.);
    let t=clamp((pt.pos.y-h)/height,0.,1.);
    let phase=fract(j+U.a.y*(.11+.063*c));
    let layer=1.-abs(phase*2.-1.);
    let direction=arm/dist;
    let pitch=U.a.y*2.2-t*8.3;
    let curl=dot(direction,vec2f(cos(pitch),sin(pitch)));
    let wall=.18+.8*t*t+.30*(1.-smoothstep(.0,.23,t));
    let goal=radius*wall*(.63+.61*b+.24*curl);
    let dr=clamp((goal-dist)*dt*5.,-dt*24.,dt*22.);
    let turn=dt*min(w.w/max(dist,.25),2.7+1.9*a+1.25*(1.-t)+2.2*(1.-curl*curl));
    let axis=direction*(1.-.5*turn*turn)+vec2f(-direction.y,direction.x)*turn;
    let side=axis*(dist+dr)-arm;
    let climb=clamp((h+height*(.04+.94*layer+.084*curl)-pt.pos.y)*2.4,-.31*w.w,.47*w.w);
    pt.vel=vec3f(side.x/dt,climb,side.y/dt);
    pt.pos+=pt.vel*dt+vec3f(step.x,0.,step.y);
    pt.life=4.;
    light=clamp(.25+.35*t+.28*dot(axis,U.sun.xz)+.18*curl,.06,.98);
  }else{
    let uv=q/worldSize;
    if(held || oldWind){
      pt.vel*=select(.65,.29,grit);
      if(held && caught){
        let norm=offset*inverseSqrt(max(.05,distance2));
        pt.vel+=norm*(.6+4.*j)+select(vec3f(0.),delta/dt,drift);
      }
      pt.life=1.25+a*1.72;
    }
    let wind=powerWind(q,textureSampleLevel(tWind,sLin,uv,0.).xy);
    let g=gravityAt(q,textureSampleLevel(tGrav,sLin,uv,0.));
    let drag=select(2.3,1.08,grit)*(.68+.75*b);
    let fall=select(3.6,9.81,grit);
    let air=vec3f(wind.v.x,wind.up,wind.v.y);
    pt.vel+=(air-pt.vel)*min(1.,dt*drag)+dt*vec3f(g.y,-fall*g.x,g.w);
    pt.pos+=pt.vel*dt;
    pt.life-=dt;
    light=.3+.56*c;
  }
  if(any(pt.pos.xz<vec2f(0.)) || any(pt.pos.xz>=vec2f(worldSize)) ||
     distance(pt.pos.xz,U.cam.xz)>200. || (U.extra[0].w>0. && length(vec3f(U.extra[0].x,U.extra[1].y,U.extra[0].y)-pt.pos)<U.extra[1].x*1.3+.4)){
    pt.life=0.;
  }else if(pt.life<4. || !held || distance2>ball.w*ball.w*2.56){
    let floorY=bil(tH,pt.pos.xz).x;
    if(pt.pos.y<floorY){
      if(pt.life<4.){pt.life=0.;}
      pt.pos.y=floorY+.025;
    }
  }
  pt.kind=material+light;
  parts[i]=pt;
  if(pt.life>0.){atomicAdd(&living,1u);}
  if(pt.life>=4.){atomicAdd(&boundGrains,1u);}
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u,@builtin(local_invocation_index) lane:u32){
  powder(gid.x);
  workgroupBarrier();
  if(lane==0u){
    atomicAdd(&census[32],atomicLoad(&living));
    atomicAdd(&census[33],atomicLoad(&boundGrains));
  }
}
`;

// The renderer and motion capture use the same reconstruction. The stored
// velocity is post-bounce, so recover the incoming horizontal component
// and keep a landed grain on the surface until it lifts off again.
export const grainPosition=/* wgsl */`
fn grainPosition(p:Particle,step:vec4f,age:f32)->vec3f{
  if(p.life==32.){return p.pos+p.vel*age;}
  let bits=bitcast<u32>(p.kind);
  let dt=f32(bits&1023u)*(1./${CLOCK_HZ}.);
  ${grainContact?`if(p.life<32. && ${wildPhysics?'true':'p.kind<3.'} && (bits&1024u)!=0u){
    // Compare drift.js. Keep the landing chord through the bank interval.
    let rise=f32((bits>>11u)&63u)-31.;
    return p.pos+vec3f(p.vel.x*dt,rise*abs(rise)/256.,p.vel.z*dt)*step.w;
  }`:''}
  let v=select(p.vel,vec3f(p.vel.x,0.,p.vel.z)*(1./.55),(bits&1024u)!=0u);
  let travel=select(vec3f(0.),step.xyz,p.life>=40. && dt>0.);
  return p.pos+v*(dt*step.w)+travel;
}`;

export function powderDraw(struct,trim=grainWork,flow=grainFlow){
  // Outside the existing fade, the premultiplied colour and alpha are
  // both zero and the point pass never writes depth. Cull before shading.
  const clipDepth=trim?'o.clip.w<=.6 || o.clip.w>=220.':'o.clip.w<=.55 || o.clip.w>=220.';
  const indirect=BANK_DRAW_CAP>0;
  return /* wgsl */`
${FRAME}
${sandboxV2?SKY:''}
${struct}
${flow?grainPosition:''}
${particleSightline}
@group(1) @binding(0) var<storage,read> parts:array<Particle>;
${indirect?`@group(1) @binding(${POWDER_DRAW_BINDING}) var<storage,read> powderDrawIds:array<u32>;`:''}
struct GrainVertex { @builtin(position) clip:vec4f, @location(0) rgba:vec4f }
${pointRank}
${indirect?`@vertex fn vs(@builtin(vertex_index) vertex:u32)->GrainVertex{
  let bank=vertex/${BANK_DRAW_STRIDE}u;
  let i=powderDrawIds[vertex];
  let limit=max(1.,F.flora[7].w);
  let windowFade=1.-smoothstep(.76*limit,limit,f32(pointRank(i-${BASE_POOL}u)));
  let age=${flow?'(1.+F.grainStep[bank].w)*clamp(F.misc.y,0.,.045)*f32('+BANKS+'u)':`f32((u32(F.misc.x)+${BANKS}u-bank)%${BANKS}u)*clamp(F.misc.y,0.,.045)`};
`:longDrift?`@vertex fn vs(@builtin(vertex_index) vertex:u32,@builtin(instance_index) tick:u32)->GrainVertex{
  let bank=vertex%${BANKS}u;
  let slot=vertex/${BANKS}u;
  // Preserve the resident layer. Move the sampling window through all
  // other IDs, feathering the entering and departing edges for continuity.
  let keep=slot<${RESIDENT}u;
  let start=(tick*${SAMPLE_ADVANCE}u)%${BANK_SIZE-RESIDENT}u;
  let local=select(${RESIDENT}u+((slot-${RESIDENT}u+start)%${BANK_SIZE-RESIDENT}u),slot,keep);
  let i=${BASE_POOL}u+bank*${BANK_SIZE}u+local;
  let edge=f32(min(slot-${RESIDENT}u,${DRAW_BANK}u-1u-slot));
  let windowFade=select(smoothstep(0.,2350.,edge),1.,keep);
  let age=f32((tick+${BANKS}u-bank)%${BANKS}u)*clamp(F.misc.y,0.,.045);
`:`@vertex fn vs(@builtin(vertex_index) i:u32)->GrainVertex{`}
  var o:GrainVertex;
  ${longDrift?`// The indirect list includes headroom for the next three
  // frames. Skip currently transparent IDs before fetching their state.
  if(windowFade<=0.){o.clip=vec4f(2.,2.,2.,1.);return o;}`:''}
  let p=parts[i];
  if(p.life<=0.){o.clip=vec4f(2.,2.,2.,1.);return o;}
  ${longDrift?`${flow?`var pos=grainPosition(p,F.grainStep[bank],age);
  if(p.life==36.){
    let a=F.whirls[0]; let b=F.whirls[3];
    let other=b.w>1. && (a.w<=1. || distance(p.pos.xz,b.xy)*a.z<distance(p.pos.xz,a.xy)*b.z);
    let travel=select(F.whirlStep[bank].xy,F.whirlStep[bank].zw,other);
    pos+=vec3f(travel.x,0.,travel.y);
  }` :grainMotion?`// A constrained grain's velocity spans its previous bank interval.
  // Reconstruct the last chord in quarters. Projecting that chord ahead
  // would overshoot a turn and snap back on the next bank update.
  // Linear throws (44) keep direct prediction, preserving launch speed.
  let along=select(age,age-${BANKS-1}.*clamp(F.misc.y,0.,.045),p.life==36. || p.life==40.);
  let pos=p.pos+p.vel*along;`:'let pos=p.pos+p.vel*age;'}
  o.clip=toClip(pos);
  if(${clipDepth} || any(abs(o.clip.xy)>vec2f(o.clip.w))){o.clip=vec4f(2.,2.,2.,1.);return o;}`:'let pos=p.pos; o.clip=toClip(pos);'}
  let mat=i32(p.kind);
  let variation=fract(f32(i)*.618034);
  var tint=F.pal[11].rgb*vec3f(.94,.77,.61);
  if(mat==2){tint=vec3f(.86,.93,1.);}
  if(mat==3){tint=${sandboxV2?'mix(F.leaf.rgb,mix(vec3f(.72,.30,.08),vec3f(.52,.33,.11),variation),F.leaf.a*.65)':'vec3f(.54,.34,.10)'};}
  ${longDrift?'':`if(mat==4){tint=mix(vec3f(.08,.19,.025),vec3f(.49,.55,.12),variation);}
  if(mat==5){tint=mix(vec3f(.98,.11,.025),vec3f(1.,.71,.16),variation);}`}
  if(mat==6){tint=${sandboxV2?'vec3f(.74,.88,.96)':'vec3f(.40,.68,.86)'};}
  ${longDrift?`if(mat==7){tint=${sandboxV2?'mix(F.pal[3].rgb,F.pal[4].rgb,variation)':'mix(vec3f(.18,.09,.045),vec3f(.50,.31,.155),variation)'};}
  if(mat==5){tint=F.flora[min(2,i32(variation*3.))].rgb;}
  if(mat==8){tint=vec3f(.96,.95,.86);}
  if(mat==9){tint=mix(vec3f(.48,.18,.03),vec3f(1.,.74,.10),variation);}
  if(mat==4){tint=mix(F.grass[0].rgb,F.grass[1].rgb,variation)*vec3f(.93,.99,.87);}
  if(mat==10){tint=mix(vec3f(1.6,.22,.02),vec3f(3.2,1.35,.28),clamp(p.life/4.5,0.,1.));}
  if(mat==11){tint=mix(vec3f(.96,.88,.54),vec3f(1.,.96,.72),variation);}
  if(mat==12){
    let tw=pow(max(sin(F.cam.w*(8.+variation*36.)+variation*280.),0.),10.);
    tint=mix(vec3f(.36,.80,.72),vec3f(.70,.98,.93),variation)*(1.+2.8*tw)+vec3f(1.4)*tw;
  }
  if(p.life==32.){tint=vec3f(.97,.79,.43);}`:''}
  ${wildPhysics&&flow?`if(p.life>=40.){
    if(mat==4){tint=mix(tint,vec3f(.105,.119,.028),.46);}
    if(mat==5){tint=mix(tint,vec3f(.51,.17,.062),.16);}
    if(mat==1){tint=mix(F.pal[5].rgb,F.pal[6].rgb,variation);}
  }`:''}
  let light=F.sunColor.rgb*F.sunColor.a*.75+F.skyTop.rgb*.55+F.skyHorizon.rgb*.23;
  ${clearLight?`// Timing and collision data occupy the low mantissa bits.
  // Decode colour separately so a landing can't flash a bright pixel.
  ${flow?`let stamp=bitcast<u32>(p.kind);
  let hasRise=${grainContact?'p.life<32. && '+(wildPhysics?'':'p.kind<3. && ')+'(stamp&1024u)!=0u':'false'};
  let mask=select(0x7ffu,0x1ffffu,hasRise);
  let tone=fract(bitcast<f32>((stamp & ~mask) | ((mask+1u)>>1u)));`:'let tone=fract(p.kind);'}
  let shade=(.41+.96*tone)*(.86+.28*variation);`:
  'let shade=(.28+1.26*fract(p.kind))*(.71+.58*variation);'}
  ${sandboxV2?`let emissive=mat==10;
  var rgb=tint;
  var cs=1.;
  if(!emissive){
    cs=cloudShadowQuick(pos);
    let cloudShade=mix(mix(.38,.18,1.-smoothstep(.08,.34,cs)),1.,cs);
    rgb=tint*light*shade*cloudShade;
  }
  // Subtle sunlit forward scattering on delicate flower pollen & water spray
  let toEye=F.cam.xyz-pos; let de=max(length(toEye),.01); let viewDir=toEye/de;
  if(mat==11 || mat==6){
    let back=pow(max(dot(-viewDir,F.sunDir.xyz),0.),4.);
    rgb+=tint*F.sunColor.rgb*F.sunColor.a*select(.25,.55,mat==11)*back*cs;
  }
  ${lantern?'rgb+=tint*lampFill(pos);':''}
  for(var bi=0;bi<4;bi++){
    let bo=F.bolts[bi]; if(bo.w>0.){let d2=dot(pos-bo.xyz,pos-bo.xyz); rgb+=tint*vec3f(.8,.9,1.35)*(bo.w*240./(d2+32.));}
    let bo2=F.bolts2[bi]; if(bo2.w>0.){let d2=dot(pos-bo2.xyz,pos-bo2.xyz); rgb+=tint*vec3f(.8,.9,1.35)*(bo2.w*240./(d2+32.));}
  }
  if(F.fx.w>0.){rgb=timeTint(rgb,pos.xz);}
  if(de>35.){
    if(emissive){rgb*=hazeThrough(airTau(pos.y,de));}
    else{rgb=hazeOver(rgb,pos,viewDir,de);}
  }
  if(F.fx.z>0.){
    let fogged=fogBanks(rgb,viewDir,de);
    rgb=select(fogged,rgb*.55+fogged*.45,emissive);
  }
  ${longDrift?`// Points are drawn only in the main view. picVP and viewProj
  // are identical here and we have already clipped the warped position.
  let cloudUV=clamp((o.clip.xy/o.clip.w*vec2f(.5,-.5)+.5)*F.sky[0].xy,vec2f(0.),F.sky[0].zw);
  let cb=cloudSheet(cloudUV,de,(pos.y-F.cam.y)/de,false);`:'let cb=cloudsBetween(pos,de);'}`:`var rgb=tint*light*shade;
  ${lantern?'rgb+=tint*lampFill(pos);':''}`}
  ${longDrift?`// Match integrated opacity as the point sample shrinks.
  let density=select(${wildPhysics&&flow?'.76':'.535'},.28,p.life==36.);
  let tail=select(.34,.52,(mat>=2 && mat<=5) || mat>=8);
  var alpha=windowFade*smoothstep(.55,3.2,o.clip.w)*(1.-smoothstep(125.,220.,o.clip.w))*
    smoothstep(0.,2.6,p.life)*select(tail,density,p.life>=36.);`:`let density=select(.16,.095,p.life==4.);
  var alpha=smoothstep(.45,3.,o.clip.w)*smoothstep(0.,.55,p.life)*select(.26,density,p.life>=4.);`}
  ${clearLight && longDrift?`// Points rasterize as exactly one pixel. Attenuate unresolved
  // coverage rather than letting pollen paint an opaque pixel at any
  // distance. A swept-up plume keeps more weight than resting litter.
  let swept=p.life>=36.;
  let speed=dot(p.vel,p.vel);
  let airborne=smoothstep(.09,4.,speed);
  let plume=smoothstep(12.,135.,speed);
  let sizeM=select(.009,.004,mat==1 || mat==7 || mat==11 || mat==12);
  let footprint=sizeM/max(.0001,o.clip.w*F.misc.w);
  let resolved=smoothstep(.06,.95,footprint);
  let loose=mix(.07,.36,airborne)*(.40+.60*resolved);
  let trail=mix(loose,.49,plume);
  let cluster=select(.53,.67,p.life==36.);
  let cover=select(select(trail,.76,mat==10),cluster,swept);
  alpha*=cover;
  if(!swept && mat!=10){
    alpha*=particleSightline(pos)*smoothstep(.8,4.6,o.clip.w);
  }
  // Keep individual highlights below the level of the larger material
  // cards. Retain the cast's hue, including reflected light at night.
  let peak=max(rgb.r,max(rgb.g,rgb.b));
  rgb/=1.+select(.36,.11,mat==10)*max(0.,peak-.44);`:''}
  ${sandboxV2?`if(cb.a>0.){alpha*=(1.-cb.a);}
  if(mat==10){o.rgba=vec4f(rgb*alpha,0.);return o;}`:''}
  o.rgba=vec4f(rgb*alpha,alpha);
  return o;
}
@fragment fn fs(i:GrainVertex)->@location(0) vec4f{return i.rgba;}
`;
}
