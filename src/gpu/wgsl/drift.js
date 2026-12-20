// The mobile kernel runs one bank per frame. Each grain owns its position,
// velocity, material, light and remaining life. States above 30 seconds
// denote a moving constraint. The first few slots can also recycle as pollen.
import { BASE_POOL, BANKS, BANK_SIZE, ENV_SLOTS, RESIDENT, BANK_DRAW_CAP, BANK_DRAW_STRIDE, pointRank } from '../powder-clock.js';
import { grainMotion, grainFlow, grainContact, wildPhysics, sandboxV2 } from '../../core/mobile.js';

// ringForce only exists in the simulation's ?impact=1 variant.
const ringImpacts=typeof location==='undefined'||new URLSearchParams(location.search).get('impact')!=='0';
const grainResponse=sandboxV2 ? /* wgsl */`
// All active elemental brushes (8-bit mask in probes[1].z), fog damping,
// gravity fields and both circular shockwaves & directed tap fans act on 1M grains.
let elemMask=u32(U.probes[1].z)&255u;
if(elemMask!=0u){
  for(var bi=0u; bi<8u; bi++){
    if((elemMask&(1u<<bi))==0u){continue;}
    let brush=U.brushes[bi];
    let k=brush.p.w;
    let dist=strokeDist(brush,q);
    let height=abs(p.pos.y-brush.e.z);
    let near=areaOf(height,max(8.,1.2*brush.p.z));
    let fraction=areaOf(dist,brush.p.z)*select(near,1.,k==7.);
    if(fraction<=0.){continue;}
    let step=dt*fraction;
    let power=brush.d.z;
    if(k==2. && brush.d.w<2.5){
      let draft=step*min(1.5,power*.0022)*select(18.+10.*b,4.5,heavy);
      p.vel.y+=draft;
    }else if(k==3. || k==7.){
      let water=step*min(1.,power*3.5);
      let jet=brush.d.xy*select(14.,7.5,heavy);
      p.vel=mix(p.vel,vec3f(jet.x,-3.8,jet.y),min(.8,water*3.));
    }else if(k==4. && (brush.d.w<1.5 || brush.d.w>2.5)){
      let dirG=select(select(-power,power,brush.d.w>.5),power*brush.e.w,brush.d.w>2.5);
      p.vel.y-=dirG*step*select(9.5,6.2,heavy);
      if(brush.d.w>2.5){p.vel.x+=brush.d.x*step*1.2;p.vel.z+=brush.d.y*step*1.2;}
    }else if(k==5.){
      let frost=step*clamp(.35+.65*brush.d.w,0.,1.);
      p.vel*=1.-min(.84,frost*select(3.,6.,material==2. || material==6.));
    }else if(k==6.){
      let away=q-brush.p.xy;
      let side=away/max(.35,length(away));
      p.vel+=vec3f(side.x,.52+.48*j,side.y)*(step*min(1.4,power)*select(42.,24.,heavy));
    }else if(k==9. && (material==5. || material==8. || material==9. || material==11. || material==4.)){
      p.vel.y+=step*min(1.,power)*(8.+6.*c);
    }
  }
}
if(U.probes[1].w>0. && !heavy){
  let mist=U.fogs[u32(U.probes[1].w)-1u];
  let damp=areaOf(distance(q,mist.xy),mist.z)*clamp(mist.w,0.,1.)*dt;
  p.vel*=1.-.93*damp;
  p.vel.y-=1.15*damp;
}
${ringImpacts?`if(U.world.w>0.){
  let pulse=U.brushes[u32(U.world.w)-1u];
  let shock=ringForce(pulse,q);
  p.vel+=vec3f(shock.x,.58*shock.z,shock.y)*(dt*select(30.,17.,heavy));
}`:''}
` : /* wgsl */`
// The CPU has already selected a brush, a fog patch and a running front.
// Share their uniforms across the bank, with no per-grain searches or
// extra textures. Soft debris catches a rising column faster than grit.
let selected=U.probes[1].zw;
if(selected.x>0.){
  let brush=U.brushes[u32(selected.x)-1u];
  let k=brush.p.w;
  let dist=strokeDist(brush,q);
  let height=abs(p.pos.y-brush.e.z);
  let near=areaOf(height,max(6.,1.15*brush.p.z));
  let fraction=areaOf(dist,brush.p.z)*select(near,1.,k==7.);
  if(fraction>0.){
    let step=dt*fraction;
    let power=brush.d.z;
    if(k==2. && brush.d.w<2.5){
      let draft=step*min(1.,power*.0016)*select(15.+9.*b,3.,heavy);
      p.vel.y+=draft;
    }else if(k==3. || k==7.){
      // Surge entrains the light fraction, while rain washes it down.
      let water=step*min(1.,power*3.5);
      let jet=brush.d.xy*select(12.,6.,heavy);
      p.vel=mix(p.vel,vec3f(jet.x,-3.8,jet.y),min(.8,water*3.));
    }else if(k==5.){
      let frost=step*clamp(.35+.65*brush.d.w,0.,1.);
      p.vel*=1.-min(.84,frost*select(3.,6.,material==2. || material==6.));
    }else if(k==6.){
      let away=q-brush.p.xy;
      let side=away/max(.35,length(away));
      p.vel+=vec3f(side.x,.46+.42*j,side.y)*(step*min(1.3,power)*select(39.,21.,heavy));
    }else if(k==9. && (material==5. || material>=8.)){
      p.vel.y+=step*min(1.,power)*(7.+5.*c);
    }
  }
}
if(selected.y>0. && !heavy){
  let mist=U.fogs[u32(selected.y)-1u];
  let damp=areaOf(distance(q,mist.xy),mist.z)*clamp(mist.w,0.,1.)*dt;
  p.vel*=1.-.93*damp;
  p.vel.y-=1.15*damp;
}
${ringImpacts?`if(U.world.w>0.){
  let pulse=U.brushes[u32(U.world.w)-1u];
  // Leave directed wind fans to powerWind. Only circular shocks lift
  // settled grit, and only where their moving crest crosses the grain.
  if(pulse.e.w<=0.){
    let shock=ringForce(pulse,q);
    p.vel+=vec3f(shock.x,.54*shock.z,shock.y)*(dt*select(27.,15.,heavy));
  }
}`:''}
`;

// Ten bits for ticks cover the longest step (.23 s) and represent a 30 Hz
// frame exactly. One more bit marks a terrain impact. Even on the highest
// material ID, replacing these low mantissa bits changes light by <.002.
export const CLOCK_HZ=3840;
export const driftStep=(shared,flow=grainFlow,contact=flow && grainContact,fused=wildPhysics && flow)=>/* wgsl */`
var<workgroup> living:atomic<u32>;
${BANK_DRAW_CAP?'var<workgroup> emitMask:array<atomic<u32>,2>; var<workgroup> emitBase:u32;':''}
${grainMotion?'':'var<workgroup> boundGrains:atomic<u32>;'}
${shared?'var<workgroup> heightA:f32; var<workgroup> heightB:f32;':''}
const VORTEX=36.;
const PACKED=40.;
const MOTE=32.;
${contact?`// L4 release fit in tools/colab/biomesss-release.ipynb. The three
// values are launch retention, air response and effective fall.
// Only free grains use them. Flower types 5, 8, 9 and pollen 11 share airy drift.
fn flightProfile(id:u32)->vec3f{
  switch id {
    case 1u:{ return vec3f(.7102,1.520,7.5912); } // sand
    case 2u:{ return vec3f(.7099,2.245,3.2360); } // snow
    case 3u:{ return vec3f(.6791,1.810,3.2608); } // litter / leaves
    case 4u:{ return vec3f(.6456,2.100,3.3269); } // grass
    case 6u:{ return vec3f(.7319,1.665,7.3898); } // water spray
    case 7u:{ return vec3f(.8040,1.085,7.7789); } // earth / crater dirt
    case 10u:{ return vec3f(.68,2.65,-.85); }     // rising fire embers
    case 11u:{ return vec3f(.62,3.10,.55); }      // light flower pollen
    case 12u:{ return vec3f(.76,1.35,8.20); }     // shattered glass grit
    default:{ return vec3f(.6417,2.390,2.3490); } // petals
  }
}`:''}
${flow?`fn grainStamp(kind:f32,dt:f32,hit:bool)->f32{
  let ticks=min(1023u,u32(round(max(0.,dt)*${CLOCK_HZ}.)));
  return bitcast<f32>((bitcast<u32>(kind)&0xfffff800u) | ticks | select(0u,1024u,hit));
}`:''}
${pointRank}
${BANK_DRAW_CAP?`fn shouldEmit(p:Particle,id:u32)->bool{
  if(p.life<=0.){return false;}
  // A bank waits up to three more frames for its next turn. Admit the
  // next four steps of the eased budget while the vertex stage fades
  // those IDs in or out every frame. No bank can exceed its allocation.
  let ceiling=min(${BANK_DRAW_CAP}u,u32(U.probes[2].z)+${Math.ceil(BANK_DRAW_CAP*.21)}u);
  if(pointRank(id)>=ceiling){return false;}
  let clip=U.viewProj*vec4f(p.pos,1.);
  if(clip.w<=-4. || clip.w>225. || abs(clip.x)>max(clip.w,1.)*1.48 || abs(clip.y)>max(clip.w,1.)*1.48){return false;}
  return true;
}`:''}
// Each workgroup owns at most 64 grains. A byte each for live, moving
// and constrained avoids another contended atomic on every lane.
fn countLive(locked:bool${fused?',moving:bool':''}){
  ${fused?'atomicAdd(&living,select(1u,65537u,locked)+select(0u,256u,moving));':
    grainMotion?'atomicAdd(&living,select(1u,65537u,locked));':`atomicAdd(&living,1u);
  if(locked){atomicAdd(&boundGrains,1u);}`}
}
fn driftGrain(local:u32, bank:u32)${BANK_DRAW_CAP?'->bool':''}{
  let id=bank*${BANK_SIZE}u+local;
  let i=${BASE_POOL}u+id;
  let resident=local<${RESIDENT}u;
  ${sandboxV2?`let envSlot=local<${ENV_SLOTS}u;`:''}
  let ball=U.ball;
  let mode=U.hold.z;
  let gather=ball.w>0. && mode==1.;
  let first=U.whirls[0];
  let second=U.whirls[3];
  ${sandboxV2?`let anyDevil=max(U.whirls[1].w,U.whirls[2].w)>1.;
  let anyForce=U.probes[0].w>.5 || anyDevil;`:''}
  let sourceOn=gather || max(first.w,second.w)>1.;
  var p=parts[i];
  var fresh=p.life<=0. || (p.life==MOTE && sourceOn);
  let tick=u32(U.b.w)/${BANKS}u;
  ${sandboxV2?`// Recycle far-behind or expired environmental grains naturally so the entire map stays alive.
  if(!fresh && envSlot && p.life<VORTEX && distance(p.pos.xz,U.cam.xz)>225.){fresh=true;}
  if(fresh && !envSlot && ((!sourceOn && !anyForce) || (id+tick)%8u!=0u)){return ${BANK_DRAW_CAP?'false':''};}
  if(fresh && envSlot && !sourceOn && (id+tick)%14u!=0u){return ${BANK_DRAW_CAP?'false':''};}`:
  `if(fresh && !resident && (!sourceOn || (id+tick)%10u!=0u)){return ${BANK_DRAW_CAP?'false':''};}`}
  // A new cast can borrow distant loose grains gradually. Local debris
  // is recaptured where it is, preserving its material and momentum.
  if(sourceOn && !fresh && (id+tick)%12u==0u){
    let nearBall=gather && distance(p.pos,ball.xyz)<U.hold.x;
    let nearFirst=first.w>1. && distance(p.pos.xz,first.xy)<1.65*first.z;
    let nearSecond=second.w>1. && distance(p.pos.xz,second.xy)<1.65*second.z;
    let driftingBall=mode==2. && ball.w>0. && p.life>=PACKED;
    fresh=!nearBall && !nearFirst && !nearSecond && !driftingBall && (p.life<VORTEX || (mode!=3. && !gather && p.life>=PACKED));
  }
  let seed=pcg(id+927u);
  let f=pcg(seed);
  let a=f32(seed&65535u)*(1./65536.);
  let b=f32(seed>>16u)*(1./65536.);
  let c=f32(f&65535u)*(1./65536.);
  let j=f32(f>>16u)*(1./65536.);
  let span=U.a.z*U.a.w;
  let other=second.w>1. && (first.w<=1. || select(
    distance(p.pos.xz,second.xy)*first.z<distance(p.pos.xz,first.xy)*second.z,a<.5,fresh));
  let w=select(first,second,other);
  let sweep=select(U.grainWhirl.xy,U.grainWhirl.zw,other);
  let radius=max(.5,w.z);
  // Birth is staggered by id % 8. Use an independent hash for source
  // choice so a live tornado gets some debris on every Gather step.
  let useBall=gather && (w.w<=1. || (f&7u)!=0u);

  ${sandboxV2?`// Whole-map strictly environment-sourced spawning (ZERO blind floating motes!).
  // Every ambient grain originates from real local water, sand, snow, flowers, grass, canopy, earth or fire.
  if(fresh && envSlot && (!sourceOn || (id&3u)==0u)){
    let launch=pcg(f+tick*7919u+3847u);
    let ang=6.283185*f32(launch&65535u)/65536.;
    let rr=sqrt(f32(launch>>16u)/65536.);
    // 65% near detail ring (2..72 m), 35% wide landscape wind-swept ring (65..210 m)
    let rad=select(65.+145.*rr,2.+70.*rr,a<.65);
    let q0=U.cam.xz+vec2f(cos(ang),sin(ang))*rad;
    if(any(q0<vec2f(1.)) || any(q0>=vec2f(span-1.))){parts[i].life=0.;return ${BANK_DRAW_CAP?'false':''};}
    let cell=vec2i(q0/U.a.z);
    // Only height and depth are needed. Read flow at the source cell
    // below for water instead of also filtering a velocity for every birth.
    let depth=bil(tD,q0).x;
    let sf=vec2f(bil(tH,q0).x+depth,depth);
    let loose=textureLoad(tLoose,cell,0);
    let airSample=textureSampleLevel(tWind,sLin,q0/span,0.).xy;
    let wAir=powerWind(q0,airSample);
    let wSpd=length(wAir.v);
    let sVal=textureLoad(tS,cell,0);
    let xVal=textureLoad(tX,cell,0);
    let gr=textureLoad(tGr,cell,0).x;
    let bl=textureLoad(tB,cell,0);
    let kd=textureLoad(tKind,cell,0);
    var mat=0.;
    var y0=sf.x+.04;
    var v0=vec3f(wAir.v.x*.45,.25,wAir.v.y*.45);
    var life0=7.+15.*b;
    let nearFoot=distance(q0,U.foot.xy)<2.8 && U.foot.z>.1;
    // 1. Active fire / glowing embers & rising ash
    if(sVal.w>.08 || sVal.y>260.){
      mat=select(3.,10.,c<.72);
      y0=sf.x+.12+.9*j;
      v0=vec3f(wAir.v.x*.55+(c-.5)*1.4,1.8+3.6*b,wAir.v.y*.55+(j-.5)*1.4);
      life0=2.8+5.2*b;
    // 2. Water spindrift, rapids/shoreline spray, rain splash or blowing ice frost (calm still lake spawns nothing!)
    }else if(sf.y>.04){
      let vVal=textureLoad(tV,cell,0);
      let wFlow=length(vVal.xy);
      let shore=sf.y<.45 && wSpd>1.8;
      let churn=wFlow>.50 || shore || wSpd>3.6 || U.wind.w>.00008 || (distance(q0,U.foot.xy)<3. && U.foot.w>.1);
      if(vVal.z>.02 && wSpd>2.4){
        mat=2.; y0=sf.x+.04+.22*j; v0=vec3f(wAir.v.x*.75,.35+.6*c,wAir.v.y*.75);
      }else if(churn && j<clamp(.18+wFlow*.55+wSpd*.06+U.wind.w*600.,.12,.92)){
        mat=6.; y0=sf.x+.03+.18*c;
        v0=vec3f(wAir.v.x*.65+vVal.x*.45,.55+1.8*c+wFlow*.5,wAir.v.y*.65+vVal.y*.45);
        life0=2.4+4.2*b;
      }
    // 3. Live blooming flowers -> true species-matched petals & delicate flower pollen
    }else if(bl.x*bl.y*(1.-bl.z)>.06 && j<min(.92,bl.x*bl.y*(1.-bl.z)*(.55+.16*wSpd+select(0.,.6,nearFoot)))){
      let fk=round(kd.x*255.);
      if(c<.38){
        mat=11.; // real flower pollen
        y0=sf.x+.18+.52*j;
        v0=vec3f(wAir.v.x*.52,.18+.55*b,wAir.v.y*.52);
        life0=9.+14.*b;
      }else{
        mat=select(5.,select(8.,9.,fk>=3.),fk>0.);
        y0=sf.x+.14+.42*j;
        v0=vec3f(wAir.v.x*.65,.45+1.1*b,wAir.v.y*.65);
        life0=8.+15.*b;
      }
    // 4. Loose sand saltation & shattered glass grit
    }else if(loose.x>.015 && gr<.14 && (wSpd>2.0 || nearFoot)){
      if(xVal.z<-.02 && c<.45){ mat=12.; } else { mat=1.; }
      y0=sf.x+.02+.26*j;
      v0=vec3f(wAir.v.x*.82,.25+min(2.2,wSpd*.14)*c+select(0.,1.5,nearFoot),wAir.v.y*.82);
      life0=4.5+9.*b;
    // 5. Snowpack spindrift blowing off slopes & ridges
    }else if(loose.y>.008 && (wSpd>1.8 || nearFoot)){
      mat=2.;
      y0=sf.x+.03+.38*j;
      v0=vec3f(wAir.v.x*.80,.28+min(2.0,wSpd*.15)*c,wAir.v.y*.80);
      life0=6.+13.*b;
    // 6. Tree canopy leaf drift (actually falls from tree canopy height!)
    }else if(xVal.y>.15 && j<clamp((.14+.11*wSpd)*max(.35,U.extra[3].x),.10,.88)){
      mat=3.;
      y0=sf.x+3.2+8.5*c;
      v0=vec3f(wAir.v.x*.55,-.15+.35*b,wAir.v.y*.55);
      life0=9.+16.*b;
    // 7. Live grass gusts & meadow clippings
    }else if(gr>.12 && (wSpd>3.2 || nearFoot) && j<clamp(gr*(.18+.08*wSpd+select(0.,.7,nearFoot)),.08,.85)){
      mat=4.;
      y0=sf.x+.08+.36*c;
      v0=vec3f(wAir.v.x*.72,.35+1.2*c,wAir.v.y*.72);
      life0=6.+11.*b;
    // 8. Crater / exposed earth / fallen litter dust in strong gusts or disturbances
    }else if((kd.a>.05 || loose.z>.001 || nearFoot) && (wSpd>3.8 || kd.a>.15 || nearFoot)){
      mat=select(7.,3.,loose.z>.002 && c<.5);
      y0=sf.x+.03+.24*j;
      v0=vec3f(wAir.v.x*.65,.4+1.4*c,wAir.v.y*.65);
      life0=5.+9.*b;
    }
    if(mat<=0.){parts[i].life=0.;return ${BANK_DRAW_CAP?'false':''};}
    p.kind=mat+.55;
    p.pos=vec3f(q0.x,y0,q0.y);
    p.vel=v0;
    p.life=life0;
    fresh=false;
  }`:`
  // A rolling volume of scattered seeds remains near the camera, even
  // before casting. Recycle beyond the view rather than clearing the sky.
  if(resident && !sourceOn && (fresh || p.life==MOTE)){
    let dt=U.grainTravel.w;
    if(fresh || distance(p.pos,U.cam.xyz)>22.){
      p.pos=U.cam.xyz+vec3f(34.*(c-.5),8.*(j-.5),34.*(a-.5));
      let clamped=clamp(p.pos.xz,vec2f(.1),vec2f(span-.1));
      p.pos=vec3f(clamped.x,p.pos.y,clamped.y);
      p.vel=vec3f(0.);
      p.kind=3.45+.5*b;
    }
    let air=textureSampleLevel(tWind,sLin,p.pos.xz/span,0.).xy;
    p.vel=mix(p.vel,vec3f(air.x*.58,.25*sin(3.*U.a.y+22.*a),air.y*.58),min(1.,1.8*dt));
    p.pos+=p.vel*dt;
    p.pos.y=max(p.pos.y,bil(tH,p.pos.xz).x+.22+.7*b);
    p.life=MOTE;
    parts[i]=p;
    ${fused?'countLive(false,dot(p.vel,p.vel)>.01);':'atomicAdd(&living,1u);'}
    return ${BANK_DRAW_CAP?'true':''};
  }`}
  if(fresh){
    var center=select(w.xy,ball.xz,useBall);
    var reach=select(min(38.,radius),min(57.,U.hold.x),useBall);
    ${sandboxV2?`var surgeMat=0.;
    if(!sourceOn){
      // Spawn power-surge grains directly at Black Hole, dust devils, splashes, shockwaves, or active elemental brushes!
      if(U.extra[0].w>0.){
        center=U.extra[0].xy; reach=min(85.,U.extra[0].z*.65);
      }else if(anyDevil){
        let dv=select(U.whirls[1],U.whirls[2],U.whirls[2].w>U.whirls[1].w);
        center=dv.xy; reach=min(32.,dv.z*1.3);
      }else if(U.splash[0].z>.05){
        center=U.splash[0].xy; reach=max(3.,U.splash[0].w*1.6); surgeMat=6.;
      }else if(U.world.w>0.){
        let rb=U.brushes[u32(U.world.w)-1u];
        center=rb.p.xy; reach=clamp(rb.d.w+4.,5.,48.);
      }else{
        let em=u32(round(U.probes[1].z));
        var picked=false;
        for(var bi=0u; bi<8u; bi++){
          if((em&(1u<<bi))!=0u){
            let bb=U.brushes[bi];
            center=bb.p.xy; reach=clamp(bb.p.z,4.,52.);
            if(bb.p.w==2. && bb.d.w<2.5){surgeMat=10.;}
            else if(bb.p.w==3. || bb.p.w==7.){surgeMat=6.;}
            else if(bb.p.w==5.){surgeMat=2.;}
            else if(bb.p.w==6.){surgeMat=10.;}
            picked=true;
            if(fract(a*7.3+f32(bi)*.37)<.5){break;}
          }
        }
        if(!picked){parts[i].life=0.;return ${BANK_DRAW_CAP?'false':''};}
      }
    }`:''}
    if(distance(center,U.cam.xz)>175.+reach){parts[i].life=0.;return ${BANK_DRAW_CAP?'false':''};}
    // Source angle, surface height and final latitude use independent
    // hashes. Correlating them opens a wedge across a wide Gather.
    let launch=pcg(f+3847u);
    let angle=6.283185*f32(launch&65535u)/65536.+U.a.y*.31;
    let q=center+vec2f(cos(angle),sin(angle))*(.07+.82*sqrt(f32(launch>>16u)/65536.))*reach;
    if(any(q<vec2f(0.)) || any(q>=vec2f(span))){parts[i].life=0.;return ${BANK_DRAW_CAP?'false':''};}
    let cell=vec2i(q/U.a.z);
    let depth=bil(tD,q).x;
    let sf=vec2f(bil(tH,q).x+depth,depth);
    let loose=textureLoad(tLoose,cell,0).xyz+.001*textureLoad(tA,cell,0).xyz;
    let grass=textureLoad(tGr,cell,0).x;
    let bloom=textureLoad(tB,cell,0);
    var mat=7.; // exposed earth
    if(loose.z>.0001){mat=3.;}
    if(grass>.02 && c<min(1.,grass*1.7)){mat=select(3.,4.,useBall);}
    ${fused?`// Clippings are mixed with litter and earth. A flower must
    // actually be open on this patch to supply petals or pollen.
    if(useBall && mat==4. && a>.84){mat=select(7.,3.,loose.z>.0001);}
    let flowerShare=select(.62,.24,useBall);`:'let flowerShare=.62;'}
    if(j<min(flowerShare,bloom.x*bloom.y*(1.-bloom.z)*1.36)){
      let kind=round(textureLoad(tKind,cell,0).x*255.);
      mat=select(5.,select(8.,9.,kind>=3.),kind>0.);
    }
    if(loose.x>.015 && grass<.1){
      mat=${sandboxV2?'select(1.,12.,textureLoad(tX,cell,0).z<-.02 && c<.45)':'1.'};
    }
    if(loose.y>.002 && loose.y>loose.x){mat=2.;}
    if(sf.y>.05){mat=select(6.,2.,textureLoad(tV,cell,0).z>.01);}
    ${sandboxV2?`if(textureLoad(tS,cell,0).w>.12 && c<.55){mat=10.;}
    if(surgeMat>0. && c<.62){mat=surgeMat;}`:''}
    p.kind=mat+.55;
    p.pos=vec3f(q.x,sf.x+.07+.29*j,q.y);
    p.vel=vec3f(0.,1.+2.*c,0.);
    p.life=8.+22.*b;
  }
  let q=p.pos.xz;
  let rate=timeAt(q);
  let dt=min(.23,U.grainTravel.w*max(0.,rate.x));
  if(rate.y>.3 || dt<=0.){
    if(fresh){parts[i].life=0.;return ${BANK_DRAW_CAP?'false':''};}
    ${flow?'parts[i].kind=grainStamp(p.kind,0.,false);':''}
    countLive(p.life>=VORTEX${fused?',false':''});
    return ${BANK_DRAW_CAP?'shouldEmit(p,id)':''};
  }
  let material=floor(p.kind);
  let heavy=material==1. || material==6. || material==7. || material==12.;
  let held=p.life>=PACKED;
  let column=p.life==VORTEX;
  let drift=mode==2.;
  let shift=select(vec3f(0.),U.grainTravel.xyz,held);
  let offset=p.pos+shift-ball.xyz;
  let dist2=dot(offset,offset);
  let arm=q-w.xy+select(vec2f(0.),sweep,column);
  let spinning=w.w>1. && length(arm)<1.65*radius;
  let caught=ball.w>0. && (gather || held) && (dist2<U.hold.x*U.hold.x || (fresh && useBall)) &&
    !(spinning && drift);
  ${contact?`let sand=material==1.;
  let snow=material==2.;
  let granular=sand || snow;
  let touched=granular && p.life<MOTE && (bitcast<u32>(p.kind)&1024u)!=0u;
  // Loose grit sheets off the outside first. Snow keeps a compact core
  // and separates in bands as the centre loses its grip.
  var peel=false;
  if(drift && caught){
    var shed=(.28+3.12*c+.18*a)*select(1.,.78,heavy);
    if(sand){shed*=1.-.43*b;}
    if(snow){shed=1.45+.28*floor(6.*(1.-b))+.48*c;}
    ${fused?`// The outside of the mass has less support. Grit drains out
    // of the lower hemisphere first. A compact core of snow hangs on.
    if(heavy){shed=max(.21,shed*(1.08-.27*b)+.31*(a-.5));}
    if(snow){shed=min(3.49,shed+.15*(.5-b));}`:''}
    peel=U.travel.w>shed;
  }`:
    'let peel=drift && U.travel.w>(.28+3.12*c+.18*a)*select(1.,.78,heavy);'}
  var light=.58;
  if(caught && !peel){
    ${fused?`// Wild's solid sphere. Keep volume radius, latitude, azimuth and
    // launch patch independent. The angular step is a unit rotation in
    // the translating frame, so a held ball cannot gain radial energy.
    let radius3=max(.1,ball.w);
    let d=max(.001,length(offset.xz));
    let dir=select(offset.xz/d,vec2f(1.,0.),d<=.001);
    let latitude=2.*a-1.;
    let spread=select(0.,smoothstep(.31,3.48,U.travel.w),drift);
    let cling=select(select(.81,1.35,material==1.),.31,material==2.);
    let halfTurn=.5*dt*min(.80+1.56*(1.-b)+.83*j,16./d)*(1.-.55*spread);
    let sine=2.*halfTurn/(1.+halfTurn*halfTurn);
    let axis=dir*(1.-halfTurn*sine)+vec2f(-dir.y,dir.x)*sine;
    let lat=latitude+.12*(axis.x-axis.y)*(1.-latitude*latitude);
    let ripple=(axis.x*axis.y+.33*lat)*.071;
    let shell=radius3*pow(max(.0001,b),.333333)*
      (.79+.215*b+b*ripple+.041*(j-.5)+cling*spread*(.16+.27*j));
    let width=sqrt(max(0.,1.-lat*lat));
    let goal=shell*width;
    let k=1.-exp(-dt*(6.4+6.*U.hold.y));
    let radial=d+clamp((goal-d)*k,-dt*(27.+20.*c),dt*21.);
    let vertical=clamp((lat*shell-offset.y)*k,-dt*23.,dt*23.);
    let relative=vec3f(axis.x*radial-offset.x,vertical,axis.y*radial-offset.z);
    let chord=relative+shift;
    p.pos+=chord;
    p.vel=chord/dt;
    p.life=select(PACKED,44.,mode==3.);
    let n=vec3f(axis.x*width,lat,axis.y*width);
    light=clamp(.31+.21*lat+.29*dot(n,U.sun.xyz)+.13*j+.058*b,.055,.95);`:`
    let lat=2.*a-1.;
    let r=max(.1,ball.w);
    let d=max(.001,length(offset.xz));
    let dir=offset.xz/d;
    let roll=U.a.y*1.53+lat*4.6;
    let wave=dot(dir,vec2f(cos(roll),sin(roll)));
    // Packed centre, rough rotating shoulders and a few loose satellites.
    let spread=select(0.,smoothstep(.25,3.35,U.travel.w),drift)${contact?'*select(1.,.24,snow)':''};
    let shell=r*pow(max(b,.0001),.41)*(.95+.13*wave*b+.09*(j-.5)
       +.35*smoothstep(.93,1.,b)+spread*(.14+.62*j));
    let targetR=shell*sqrt(max(0.,1.-lat*lat));
    let spin=dt*min(1.08+1.65*(1.-b)+.72*j,17./d)*(1.-.60*spread);
    let axis=dir*cos(spin)+vec2f(-dir.y,dir.x)*sin(spin);
    let k=1.-exp(-dt*(4.6+5.7*U.hold.y));
    let radial=d+clamp((targetR-d)*k,-dt*(26.+22.*c),dt*21.);
    let h=clamp((lat*shell-offset.y)*k,-dt*23.,dt*23.);
    let motion=vec3f(axis.x*radial-offset.x,h,axis.y*radial-offset.z);
    p.pos+=motion+shift;
    p.vel=(motion+shift)/dt;
    p.life=${grainMotion?'select(PACKED,44.,mode==3.)':'PACKED'};
    let n=vec3f(axis.x,lat,axis.y);
    light=clamp(.36+.17*lat+.26*dot(n,U.sun.xyz)+.16*wave*b+.13*j,.055,.98);`}
  }else if(spinning){
    let d=max(.001,length(arm));
    let h=${shared?'select(heightA,heightB,other)':'bil(tH,w.xy).x'};
    let height=clamp(radius*2.75,8.,54.);
    let t=clamp((p.pos.y-h)/height,0.,1.);
    let phase=fract(j+U.a.y*(.11+.063*c));
    let layer=1.-abs(phase*2.-1.);
    let dir=arm/d;
    let pitch=U.a.y*2.2-t*8.3;
    let curl=dot(dir,vec2f(cos(pitch),sin(pitch)));
    let wall=.23+.70*t*t+.32*(1.-smoothstep(.0,.23,t));
    let targetR=radius*wall*(.60+.69*b+.23*curl);
    let dr=clamp((targetR-d)*(1.-exp(-dt*5.)),-dt*24.,dt*22.);
    let turn=dt*min(w.w/max(d,.25),2.7+1.9*a+1.25*(1.-t)+2.2*(1.-curl*curl));
    let axis=dir*cos(turn)+vec2f(-dir.y,dir.x)*sin(turn);
    let side=axis*(d+dr)-arm+select(vec2f(0.),sweep,column);
    let wanted=clamp((h+height*(.04+.94*layer+.084*curl)-p.pos.y)*2.4,-.31*w.w,.47*w.w);
    let climb=mix(clamp(p.vel.y,-.31*w.w,.47*w.w),wanted,1.-exp(-dt*7.));
    p.vel=vec3f(side.x/dt,climb,side.y/dt);
    p.pos+=p.vel*dt;
    p.life=VORTEX;
    light=clamp(.24+.32*t+.27*dot(axis,U.sun.xz)+.2*curl,.06,.98);
  }else{
    ${contact?'let flight=flightProfile(u32(material));':''}
    if(held || column){
      // While constrained, velocity includes the aim displacement for
      // bank interpolation. A quick turn or slow local clock can make
      // that chord hundreds of m/s. Break it into a fan when the hold
      // slips. The throw state (44) and a travelling Whirl keep momentum.
      ${fused?`if(held){
        let thrown=p.life==44.;
        let phi=6.283185*j;
        let y=a*2.-1.;
        let spread=sqrt(max(0.,1.-y*y));
        let fan=vec3f(cos(phi)*spread,y,sin(phi)*spread);
        // A promoted throw has a travel chord. A cancelled or interrupted
        // grip has no live centre, so never aim away from the map origin.
        let radial=select(fan,offset*inverseSqrt(max(.05,dist2)),caught);
        let limit=select(select(11.,4.8,drift),78.,thrown);
        let speed=dot(p.vel,p.vel);
        let keep=min(1.,limit*inverseSqrt(max(.001,speed)));
        let retention=${contact?'flight.x':'select(.74,.47,heavy)'};
        p.vel*=keep*retention*select(.71,.86+.29*b,thrown);
        if(thrown && ball.w<=0.){p.pos+=shift;}
        let breakup=select(select(1.,1.35,material==1.),.49,material==2.);
        let strength=select(select(3.4,1.68,drift),8.9,thrown);
        p.vel+=mix(radial,fan,.43)*breakup*strength*(.32+.68*c);
        // Keep sand ballistic and let dry clippings drift independently.
        if(drift){
          // Slip off the rotating mass with tangential momentum. Do not
          // give a gently released spray the impulse of a fired shot.
          p.vel+=U.travel.xyz/max(.001,stepDt())*(.28+.28*j);
          p.vel.y-=select(.13,.55+1.18*b,heavy);
          p.vel+=vec3f(-radial.z,0.,radial.x)*(.18+.61*b);
        }
      }else{
        p.vel*=${contact?'flight.x':'select(.74,.47,heavy)'};
      }
      p.life=select(7.+23.*a,17.+13.*a,held);`:`
      if(p.life==PACKED){
        let speed2=dot(p.vel,p.vel);
        if(speed2>324.){
          p.vel=p.vel*((9.+7.*b)*inverseSqrt(speed2))+
            vec3f(a-.5,j-.5,c-.5)*6.;
        }
      }
      p.vel*=${contact?'flight.x':'select(.74,.47,heavy)'};
      ${flow?`// The last few frames of flight have already been displayed.
      // Commit that travel once when the throw expires.
      if(p.life==44. && ball.w<=0.){p.pos+=shift;}`:''}
      // A bank can still hold packed grains when the cast is cancelled
      // or replaced. Peel radially only inside the live release field.
      // Otherwise keep momentum, without a push from the map corner.
      if(held && caught){
        let norm=offset*inverseSqrt(max(.05,dist2));
        p.vel+=norm*(${contact?'select(1.+6.*j,.12+.55*j,snow)':'1.+6.*j'});
      }
      ${contact?`if(held && sand){
        // Random deviation from the cast velocity, independent of world origin.
        p.vel+=vec3f(c-.5,.32*(b-.5),j-.5)*3.2;
      }else if(held && snow){
        // A short pull toward nearby flurries as the ball breaks apart.
        // Jitter their centres without a neighbour list or a grid pass.
        let pocket=p.pos*.86;
        let cell=vec3u(floor(max(pocket+vec3f(2048.),vec3f(0.))));
        let key=pcg(cell.x+cell.y*8191u+cell.z*131071u);
        let centre=vec3f(f32(key&255u),f32((key>>8u)&255u),f32((key>>16u)&255u))/510.+.25;
        p.vel+=(centre-fract(pocket))*1.9;
      }`:''}
      p.life=7.+23.*a;`}
    }
    let uv=q/span;
    let air=powerWind(q,textureSampleLevel(tWind,sLin,uv,0.).xy);
    // While any gravity power acts, gravityAt replaces the field entirely.
    var g:vec4f;
    if(U.sun.w>.5){g=gravityWant(q);}
    else{g=textureSampleLevel(tGrav,sLin,uv,0.);}
    let drag=${contact?'flight.y':'select(2.2,1.35,heavy)'}*(.64+.81*b);
    let fall=${contact?'flight.z*(.65+.70*c)':'select(1.5+2.2*c,5.+4.81*c,heavy)'};
    let flutter=sin(U.a.y*(1.7+1.1*b)+j*22.);
    ${contact?`var wind=vec3f(air.v.x+.67*flutter,air.up+flutter*(.3+c),air.v.y-.52*flutter);
    if(touched){
      // Shelter below the wind shear layer until a gust rises. Gravity
      // and vertical lift still act directly, even on a settled grain.
      let gust=smoothstep(8.,19.,length(air.v));
      wind=vec3f(air.v.x,air.up,air.v.y)*vec3f(.06+.94*gust,1.,.06+.94*gust);
    }`:'let wind=vec3f(air.v.x+.67*flutter,air.up+flutter*(.3+c),air.v.y-.52*flutter);'}
    ${fused&&contact?`// Trapezoidal air resistance avoids losing speed in jumps
    // when a bank catches up. Leaves sail, something dense falls cleanly.
    let roll=flutter*(1.-abs(flutter));
    let sail=select(.81+.43*c,.08,heavy);
    let breeze=vec3f(air.v.x,air.up,air.v.y);
    let targetAir=select(mix(breeze,wind,sail)+sail*vec3f(roll,0.,1.47*roll),wind,touched);
    let dragStep=drag*dt;
    let accel=vec3f(g.y,-fall*g.x,g.w);
    let oldVel=p.vel;
    p.vel+=((targetAir-p.vel)*dragStep+accel*dt)/(1.+.5*dragStep);`:
    'p.vel+=(wind-p.vel)*min(1.,dt*drag)+dt*vec3f(g.y,-fall*g.x,g.w);'}
    ${fused?grainResponse:''}
    if(U.extra[0].w>0.){
      let toH=vec3f(U.extra[0].x,U.extra[1].y,U.extra[0].y)-p.pos;
      let hd=length(toH);
      if(hd<U.extra[0].z){
        let hk=1.-hd/max(1.,U.extra[0].z);
        let hdir=toH/max(hd,.2);
        let swirl=cross(vec3f(0.,1.,0.),hdir);
        let vin=min(55.,sqrt(18000.*max(1./max(hd,1.)-1./max(1.,U.extra[0].z),0.)));
        let vt=min(45.,250./(hd+3.))*smoothstep(0.,.3,hk);
        let wantH=hdir*(6.+.45*vin)+swirl*vt;
        p.vel=mix(p.vel,wantH,min(1.,dt*(3.+7.*hk)*U.extra[0].w));
      }
    }
    let oldPos=p.pos;
    ${sandboxV2?`// Natural dust devils (whirls[1..2]) + Space Portals act on free 1M grains too!
    if(anyDevil){
      let hag=max(0.,p.pos.y-bil(tH,q).x);
      let fnl=funnel(q,hag);
      if(fnl.w>0.){p.vel=mix(p.vel,fnl.xyz,min(1.,dt*3.8*fnl.w));}
    }
    if(U.sun.w>.5){
      // Only the scalar acceleration is used here. The height-dependent
      // column wake written by fieldAt is only read in the card solver.
      let fg=fieldAt(q);
      if(abs(fg)>.01){p.vel.y-=fg*fall*dt;}
    }`:''}
    ${fused&&contact?'p.pos+=(oldVel+p.vel)*(.5*dt);':'p.pos+=p.vel*dt;'}
    ${sandboxV2?`if(U.portal[0].w>.05){
      let p0=portalPass(oldPos,p.pos,p.vel,0.);
      if(p0.w>.5){p.pos=p0.xyz;p.vel=portalTurn(p.vel,0.);}
      else{
        let p1=portalPass(oldPos,p.pos,p.vel,1.);
        if(p1.w>.5){p.pos=p1.xyz;p.vel=portalTurn(p.vel,1.);}
      }
    }`:''}
    p.life=max(0.,p.life-dt);
    light=.31+.55*c;
  }
  ${flow?'var bounced=false;':''}
  ${contact?'var riseCode=0u;':''}
  let swallowed=U.extra[0].w>0. && length(vec3f(U.extra[0].x,U.extra[1].y,U.extra[0].y)-p.pos)<U.extra[1].x*1.3+.4;
  if(any(p.pos.xz<vec2f(0.)) || any(p.pos.xz>=vec2f(span)) || swallowed){
    p.life=0.;
  }else if(p.life<PACKED || !held || dist2>ball.w*ball.w*2.56){
    ${contact?`let bed=bil(tH,p.pos.xz);
    let floorY=bed.x;`:'let floorY=bil(tH,p.pos.xz).x;'}
    if(p.pos.y<floorY+.018){
      ${flow?'bounced=true;':''}
      ${contact?`if(granular && p.life<MOTE){
        // bil supplies the gradient of the same four heights. Project
        // momentum onto that tangent plane, then apply dry friction.
        let n=normalize(vec3f(-bed.y,1.,-bed.z));
        let closing=max(0.,-dot(p.vel,n));
        let tangent=p.vel+n*closing;
        let friction=select(.43+.13*a,.86+.16*a,snow);
        let slip=max(0.,1.-friction*closing/max(.001,length(tangent)));
        // Only energetic hits rebound. Snow crushes and sticks instead.
        let skip=select(0.,(.13+.16*b)*closing,sand && closing>2.8);
        let outgoing=tangent*(slip*select(.96,.48,snow))+n*skip;
        // Resolve only the fraction of this bank interval after contact.
        // The horizontal velocity is also the chord used for presentation.
        let depth=floorY+.018-p.pos.y;
        let fraction=select(clamp(depth*n.y/max(.001,dt*closing),0.,1.),1.,touched);
        let dv=(outgoing.xz-p.vel.xz)*fraction;
        let offsetY=dot(bed.yz,dv)*dt;
        let dy=p.vel.y*dt+depth+offsetY;
        let xz=p.pos.xz+dv*dt;
        p.pos=vec3f(xz.x,floorY+.018+offsetY,xz.y);
        p.vel=vec3f(p.vel.x+dv.x,outgoing.y,p.vel.z+dv.y);
        // The outgoing vertical velocity cannot describe the landing.
        // Six low shade bits on contact preserve the actual signed rise.
        riseCode=u32(31.+sign(dy)*min(31.,round(16.*sqrt(abs(dy)))));
      }else{`:''}
      ${fused&&contact?`if(p.life<MOTE){
        // Dissipate energy instead of kicking a resting grain back into
        // the air at every update. Record signed landing chord so presentation
        // stays continuous without dividing by the legacy .55 bounce factor.
        let normal=normalize(vec3f(-bed.y,1.,-bed.z));
        let speed=max(0.,-dot(p.vel,normal));
        let skid=p.vel+normal*speed;
        let friction=max(0.,1.-speed*.58/max(.001,length(skid)));
        let rebound=select(0.,speed*select(.07,.19,heavy),speed>2.4);
        let depth=floorY+.018-p.pos.y;
        let dy=p.vel.y*dt+depth;
        p.vel=skid*friction*.77+normal*rebound;
        riseCode=u32(31.+sign(dy)*min(31.,round(16.*sqrt(abs(dy)))));
      }else{`:''}
      let lift=select(.28+.7*j,.10+.23*j,heavy);
      p.vel=vec3f(p.vel.x*.55,max(-p.vel.y*.23,lift),p.vel.z*.55);
      ${fused&&contact?'}':''}
      p.pos.y=floorY+.018;
      ${contact?'}':''}
      light*=.66;
    }
  }
  p.kind=${flow?'grainStamp(material+light,dt,bounced)':'material+light'};
  ${contact?`if(bounced && (${fused?'true':'granular'}) && p.life<MOTE){
    p.kind=bitcast<f32>((bitcast<u32>(p.kind)&0xfffe07ffu)|(riseCode<<11u));
  }`:''}
  parts[i]=p;
  if(p.life>0.){countLive(p.life>=VORTEX${fused?',dot(p.vel,p.vel)>.01':''});}
  ${BANK_DRAW_CAP?'return shouldEmit(p,id);':''}
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u,@builtin(local_invocation_index) lane:u32){
  let bank=u32(U.b.w)%${BANKS}u;
  ${BANK_DRAW_CAP?`if(lane==0u){atomicStore(&emitMask[0],0u);atomicStore(&emitMask[1],0u);}
  workgroupBarrier();`:''}
  ${shared?`// All 64 grains use at most two vortex centres. The condition
  // is uniform, including the last partial group. Keep the per-grain
  // collision sample at the new position in driftGrain.
  if(max(U.whirls[0].w,U.whirls[3].w)>1.){
    if(lane==0u){
      if(U.whirls[0].w>1.){heightA=bil(tH,U.whirls[0].xy).x;}
      if(U.whirls[3].w>1.){heightB=bil(tH,U.whirls[3].xy).x;}
    }
    workgroupBarrier();
  }`:''}
  ${BANK_DRAW_CAP?`var show=false;
  if(gid.x<${BANK_SIZE}u){show=driftGrain(gid.x,bank);}
  if(show){atomicOr(&emitMask[lane>>5u],1u<<(lane&31u));}
  workgroupBarrier();
  let lo=atomicLoad(&emitMask[0]);let hi=atomicLoad(&emitMask[1]);
  let total=countOneBits(lo)+countOneBits(hi);
  let cap=${BANK_DRAW_CAP}u;
  let hdr=bank*${BANK_DRAW_STRIDE}u;
  if(lane==0u && total>0u){
    // Stable ranks normally guarantee the bound. Also guard the indirect
    // count and storage offset at the GPU boundary.
    emitBase=atomicAdd(&powderDrawIds[hdr],total);
    if(emitBase+total>cap){atomicMin(&powderDrawIds[hdr],cap);}
  }
  workgroupBarrier();
  if(show){
    let mask=select(lo,hi,lane>=32u);
    let bit=1u<<(lane&31u);
    let off=emitBase+countOneBits(mask&(bit-1u))+select(0u,countOneBits(lo),lane>=32u);
    if(off<cap){atomicStore(&powderDrawIds[hdr+4u+off],${BASE_POOL}u+bank*${BANK_SIZE}u+gid.x);}
  }`:`if(gid.x<${BANK_SIZE}u){driftGrain(gid.x,bank);}
  workgroupBarrier();`}
  if(lane==0u){
    ${grainMotion?`let both=atomicLoad(&living);
    if(both!=0u){atomicAdd(&census[32u+2u*bank],both&${fused?'255u':'65535u'});}
    ${fused?`let moving=(both>>8u)&255u;
    if(moving!=0u){atomicAdd(&census[${32+2*BANKS}u+bank],moving);}`:''}
    if(both>=65536u){atomicAdd(&census[33u+2u*bank],both>>16u);}`:`atomicAdd(&census[32u+2u*bank],atomicLoad(&living));
    atomicAdd(&census[33u+2u*bank],atomicLoad(&boundGrains));`}
  }
}
`;
