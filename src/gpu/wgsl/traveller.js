import { FRAME, SKY } from './common.js';

// One skinned draw. The albedo is sRGB. The second map packs tangent normal XY,
// roughness and metalness. Both already carry their mip levels in the asset.
const BODY = /* wgsl */ `
${FRAME}
struct Body {
  origin : vec4f, cloth : vec4f, motion : vec4f, left : vec4f, right : vec4f, glow : vec4f,
  effect : vec4f,
  sleeveL : vec4f, sleeveR : vec4f, skirt : vec4f, stream : vec4f,
  air : array<vec4f,11>,
  bone : array<mat4x4f,44>
}
@group(1) @binding(0) var<uniform> B : Body;
// How much of a vertex follows joints a and b.
fn share(j: vec4u, w: vec4f, a: u32, b: u32) -> f32 {
  return dot(select(vec4f(0.0), vec4f(1.0), (j == vec4u(a)) | (j == vec4u(b))), w);
}
fn turn(p: vec3f) -> vec3f {
  let c=cos(B.origin.w); let s=sin(B.origin.w);
  return vec3f(c*p.x-s*p.z, p.y, s*p.x+c*p.z);
}
`;
export const TRAVELLER = /* wgsl */ `
${BODY}
${SKY}
@group(1) @binding(1) var tSh : texture_2d<f32>;
@group(1) @binding(2) var sLin : sampler;
@group(1) @binding(3) var colourMap : texture_2d<f32>;
@group(1) @binding(4) var surfaceMap : texture_2d<f32>;
@group(1) @binding(5) var materialSampler : sampler;
struct Out {
  @builtin(position) clip : vec4f, @location(0) world : vec3f, @location(1) normal : vec3f,
  @location(2) tangent : vec4f, @location(3) uv : vec2f, @location(4) local : vec3f,
}
@vertex fn vs(@location(0) rest: vec3f, @location(1) n: vec4f, @location(2) t: vec4f,
              @location(3) uv: vec2f, @location(4) j: vec4u, @location(5) wt: vec4f) -> Out {
  let w=wt / max(dot(wt,vec4f(1.0)),0.001);
  // (the skirt below the hips drapes: a thigh's or a shin's share moves toward the two legs' mean as the knees spread,
  // so the hem hangs between the knees and does not follow each thigh out into a hoop; all the way down the middle,
  // where the panels on the two legs meet, 0.8 of the way at the sides. tools/tests/skirt.test.mjs does the same sum.)
  let drape=B.skirt.x*(1.0-smoothstep(0.80,1.02,rest.y))*max(0.8,1.0-smoothstep(0.02,0.35,abs(rest.x+0.012)));
  var bones=array<mat4x4f,4>(B.bone[j.x],B.bone[j.y],B.bone[j.z],B.bone[j.w]);
  if (drape>0.001) {
    let thighs=(B.bone[1]+B.bone[5])*0.5; let shins=(B.bone[2]+B.bone[6])*0.5;
    for (var k=0u; k<4u; k++) {
      let jk=j[k];
      if (jk==1u || jk==5u) { bones[k]=bones[k]+(thighs-bones[k])*drape; }
      else if (jk==2u || jk==6u) { bones[k]=bones[k]+(shins-bones[k])*drape; }
    }
  }
  let skin=bones[0]*w.x+bones[1]*w.y+bones[2]*w.z+bones[3]*w.w;
  var p=(skin*vec4f(rest,1.0)).xyz;
  var normal=(skin*vec4f(n.xyz,0.0)).xyz;
  let tangent=(skin*vec4f(t.xyz,0.0)).xyz;
  // Small ripples ride over the delayed hem response. Hair, sleeves and panels have
  // their own falloffs painted in the vertex data. Support points stay with the joints.
  if (n.w>0.005) {
    let fly=B.motion.y;
    let ground=smoothstep(0.0,0.15,p.y);
    let loose=n.w*mix(ground,1.0,fly);
    let wind=B.cloth.xyz;
    let tm=B.motion.x;
    let wave=sin(10.0*rest.x+7.0*rest.y-tm*5.5)+0.44*sin(16.0*rest.z+9.0*rest.y-tm*8.2);
    let ripple=(0.007+0.036*B.cloth.w)*wave;
    let trail=vec2f(wind.x*0.60,wind.z*mix(0.51,0.24,fly));
    // A wave runs down the loose panels as the hands release their charge.
    let pulse=B.effect.y*4.0*(1.0-B.effect.y);
    p+=loose*B.glow.w*pulse*vec3f(rest.x*.21,.09,.10);
    // Sleeves trail the arms through fast moves (springs on the CPU: traveller.js); not the hands' skin (a vertex on
    // the hand or a digit keeps none of it: the cuff's edge stretched over the hand) and at most 6 cm.
    let onHand=dot(select(vec4f(0.0),vec4f(1.0),(j==vec4u(15u))|(j==vec4u(23u))|(j>=vec4u(24u))),w);
    let sleeve=n.w*(1.0-onHand)*(B.sleeveL.xyz*share(j,w,13u,14u)+B.sleeveR.xyz*share(j,w,21u,22u));
    p+=sleeve*min(1.0,.06/max(length(sleeve),1e-4));
    if (B.air[10].y>.5) {
      // H9: the cloth and hair in the world's air (game/clothair.js): each loose vertex goes with its pendulum by how far
      // down it it hangs (a pendulum swings as a line from its anchor), and flutters by the air's dynamic pressure.
      // Hair: down the back (+z), the spine's; the two locks blended across. The hem: the legs' loose cloth, six
      // panels round the waist blended by the vertex's bearing. Sleeves: the forearms' loose cloth, not the hands.
      let legs=share(j,w,1u,2u)+share(j,w,5u,6u);
      let arms=share(j,w,13u,14u)+share(j,w,21u,22u);
      var off=vec3f(0.0); var amp=0.0;
      if (legs>.3) {
        // (the robe, not the legs and boots inside it: only skin a hand's width or more out from the leg moves)
        let fromLeg=length(vec2f(abs(rest.x)-.1,rest.z));
        let down=clamp((1.02-rest.y)/.94,0.0,1.0)*smoothstep(.09,.16,fromLeg);
        let a=atan2(rest.x,rest.z)*(6.0/6.2831853); let i0=u32(floor(a+6.0))%6u; let i1=(i0+1u)%6u; let fa=fract(a+6.0);
        let h=mix(B.air[2u+i0],B.air[2u+i1],fa);
        off=h.xyz*down; amp=h.w*down;
      } else if (arms>.3) {
        let down=clamp((1.28-rest.y)/.27,0.0,1.0)*(1.0-onHand);
        off=(B.air[8].xyz*share(j,w,13u,14u)+B.air[9].xyz*share(j,w,21u,22u))*down; amp=max(B.air[8].w,B.air[9].w)*down;
      } else if (rest.z>.04 && rest.y>.95) {
        let down=clamp((1.47-rest.y)/.45,0.0,1.0)*(1.0-onHand);
        let h=mix(B.air[0],B.air[1],smoothstep(-.06,.06,rest.x));
        off=h.xyz*down; amp=h.w*down;
      }
      let flutter=amp*sin(B.air[10].x+9.0*rest.y+6.0*rest.x+4.0*rest.z);
      p+=off+normal*flutter;
    } else {
    p.x+=loose*(trail.x+ripple);
    p.z+=loose*(trail.y+ripple*0.56);
    p.y+=loose*(min(wind.y,.13)+0.62*dot(trail,trail)+ripple*.38);
    normal.y+=loose*dot(normal.xz,trail)*0.85;
    }
  }
  var o:Out;
  o.local=p; o.world=B.origin.xyz+turn(p);
  o.clip=toClipWhole(o.world,B.origin.xyz);
  o.normal=turn(normal); o.tangent=select(vec4f(turn(tangent),t.w),t,B.motion.w>.5); o.uv=uv;
  return o;
}

// The hand's light on the cloth: about as far as the forearm and no further, so a cast does not tint the whole robe.
fn falloffHand(p: vec3f, hand: vec4f, n: vec3f) -> f32 {
  let d=p-hand.xyz; let r=length(d);
  // (cloth facing the hand takes its light; cloth turned away from it little)
  let facing=saturate(dot(n,-d/max(r,.001))*.75+.25);
  return hand.w*facing/(1.0+r*r*110.0)*(1.0-smoothstep(.12,.30,r));
}
@fragment fn fs(v:Out) -> @location(0) vec4f {
  var albedo=v.tangent.rgb*v.tangent.rgb;
  var surface=vec4f(.5,.5,.82,0.);
  if(B.motion.w<.5) {
    albedo=textureSample(colourMap,materialSampler,v.uv).rgb;
    surface=textureSample(surfaceMap,materialSampler,v.uv);
  }
  let baseN=normalize(v.normal);
  let t=normalize(v.tangent.xyz-dot(v.tangent.xyz,baseN)*baseN+vec3f(0.00001));
  let b=cross(baseN,t)*v.tangent.w;
  let xy=(surface.rg*2.0-1.0)*0.74;
  var n=normalize(t*xy.x+b*xy.y+baseN*sqrt(max(0.1,1.0-dot(xy,xy))));
  let toEye=F.cam.xyz-v.world; let dist=max(length(toEye),.001); let view=toEye/dist;
  n=select(n,-n,dot(n,view)<0.0);
  let S=F.sunDir.xyz; let V=max(dot(view,n),0.0); let L=max(dot(S,n),0.0);
  let sh=textureSampleLevel(tSh,sLin,v.world.xz/F.map.x,0.0);
  let light=(1.0-smoothstep(0.0,1.1,sh.x-v.world.y))*(1.0-0.62*smoothstep(0.0,2.0,sh.w-v.world.y));
  let sun=F.sunColor.rgb*(F.sunColor.a*light);
  let sky=mix(F.skyHorizon.rgb,F.skyTop.rgb,.47+.42*n.y);
  let ground=vec3f(.36,.315,.26);
  let indirect=mix(ground,sky,.50+.48*n.y)*.58;
  let metal=surface.a; let rough=clamp(surface.b,.28,.96);
  let h=normalize(S+view+vec3f(0.0001));
  let r2=rough*rough; let r4=r2*r2;
  let nh=max(dot(n,h),0.0);
  let den=1.0+nh*nh*(r4-1.0);
  let spec=r4/max(.008,3.141593*den*den);
  let edge=pow(1.0-clamp(V,0.0,1.0),4.0);
  let f0=mix(vec3f(.04),albedo,metal);
  let Fh=mix(f0,vec3f(1.0),pow(1.0-max(0.0,dot(h,view)),5.0));
  let fabric=albedo*(1.0-.77*metal);
  let bounce=(.50+.50*smoothstep(-.16,.24,n.y))*sky*.10;
  var col=fabric*(indirect+bounce+sun*(.08+.90*L));
  col+=sun*Fh*min(1.9,spec*L*.44)+sky*f0*(.12+.36*metal);
  col+=edge*sky*(.062+.14*rough)*(.42+.58*light);
  // Hands illuminate nearby folds. The glow follows the bones through turns and release.
  if(B.glow.w>.001) {
    let c0=cos(B.origin.w); let s0=sin(B.origin.w);
    let nl=vec3f(c0*n.x+s0*n.z, n.y, -s0*n.x+c0*n.z);
    let energy=falloffHand(v.local,B.left,nl)+falloffHand(v.local,B.right,nl);
    col+=B.glow.rgb*energy*(albedo*1.3+vec3f(.08*sin(B.motion.x*14.0)));
  }
  return vec4f(airBetween(col,v.world,view,dist),1.0);
}
`;

// The bright core, two moving arcs and a few loose sparks share a strip draw in the
// existing transparent pass. At speed, just two fine threads trail from each sleeve.
export const HAND_LIGHT = /* wgsl */ `
${BODY}
struct Thread {
  @builtin(position) pos : vec4f,
  @location(0) uv : vec2f,
  @location(1) glow : vec3f,
  @location(2) core : f32,
}
@vertex fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> Thread {
  let left=(ii&1u)==0u;
  let hand=select(B.right,B.left,left);
  let side=select(1.,-1.,left);
  let k=ii/2u;
  let f=f32(k);
  let u=f32(vi/2u)/16.;
  let v=f32(vi&1u)*2.-1.;
  let time=B.motion.x;
  let release=B.effect.y;
  let kind=B.effect.z;
  var o:Thread;
  o.uv=vec2f(2.*u-1.,v);
  o.core=0.;
  let origin=B.origin.xyz+turn(hand.xyz);
  let eye=normalize(F.cam.xyz-origin);
  let right=normalize(cross(vec3f(0.,1.,.0001),eye));
  let up=cross(eye,right);
  var p=origin;
  if(B.glow.w<.005) {
    let phase=time*6.+f*3.4+u*6.;
    let speed=B.effect.w;
    let trail=vec3f(side*(.02+u*.13+.045*sin(phase)),.045*cos(phase)+.09*u,u*(.72+.85*speed));
    p+=turn(trail)+up*v*(.016+.009*f)*(1.-.7*u);
    o.glow=vec3f(.39,.70,1.)*speed*(.41-.16*f)*sin(u*3.14159);
  } else {
    // (ball lightning or frost held, HELD.orb / HELD.frost: on that hand the light is the thing held, drawn its own
    // size (B.skirt.z), a little brighter)
    let orb=B.skirt.y>.5 && ((B.skirt.y<1.5)==left);
    let intensity=hand.w*hand.w*select(1.,1.35,orb);
    let radius=select(.102+.07*B.effect.x+.235*release,B.skirt.z,orb);
    let t=time*select(4.,-2.,kind==8.)*side;
    let tint=B.glow.rgb;
    if(k==0u) {
      o.core=1.;
      p+=(right*o.uv.x+up*v)*radius*1.64;
      o.glow=tint*intensity*1.18;
    } else if(k<3u) {
      let a=t*(.7+.23*f)+f*3.14159+u*4.45;
      let arc=vec3f(cos(a),sin(a)*.83,sin(a+f)*.62);
      let jitter=select(0.,.019*sin(89.*u+floor(time*15.)),kind==5.);
      p+=turn(arc*(radius*(.72+.14*f)+jitter+v*(.006+.004*B.effect.x)));
      o.glow=(tint+vec3f(.22))*intensity*2.1*sin(u*3.14159);
    } else if(k>=6u && B.stream.w>.5 && ((u32(B.stream.w+.5)-1u)%2u==1u)!=left && kind!=1. && kind!=4. && kind!=7. && kind!=8.) {
      // the power leaving the casting palm, two threads shaped by what it is (vertex work only): Wind a widening
      // spiral, Water a sagging beaded arc thick at the hand, Gravity dashes running in to a narrowing tip at the palm,
      // Storm jagged and flickering (to the aim on a strike), Mist a faint wide haze fanning +-0.3 m (1.5 m at most), Space straight with a ripple running along it. None but a
      // strike goes past 60 % of the way.
      let full=length(B.stream.xyz);
      let dir=turn(B.stream.xyz/max(full,.0001));
      let side2=normalize(cross(dir,eye)+vec3f(.0001));
      let up2=normalize(cross(side2,dir));
      let g=f-6.;
      var reach=select(min(.6*full,.7+1.4*B.effect.x+2.2*release),full,B.stream.w>2.5);
      if(kind==6.) { reach=min(reach,1.5); }
      let s=u*reach;
      var off=vec3f(0.);
      var width=.010;
      var shine=1.;
      if(kind==0.) {
        let ang=18.85*u-time*6.+g*3.14159;
        off=(side2*cos(ang)+up2*sin(ang))*(.03+.25*u);
        shine=1.-smoothstep(.45,1.,u);
      } else if(kind==2.) {
        off=-vec3f(0.,1.,0.)*.3*(s/5.)*(s/5.)+side2*(g-.5)*.03;
        width=.035*(1.-u)+.008;
        let bead=sin(u*60.-time*10.);
        shine=.55+.45*bead*bead;
      } else if(kind==3.) {
        width=.004+.02*u;
        shine=step(.45,fract(u*7.+time*2.2+g*.5));
      } else if(kind==5.) {
        let tick=floor(time/.07);
        let n=f32(vi/2u)+17.*g;
        let h1=fract(sin((n+tick*31.)*12.9898)*43758.5453)*2.-1.;
        let h2=fract(sin((n+tick*57.)*78.233)*43758.5453)*2.-1.;
        off=(side2*h1+up2*h2)*.06*sin(3.14159*u);
        shine=.5+.5*fract(sin((tick+g*7.)*91.7)*43758.5453);
      } else if(kind==6.) {
        // Mist: no thread, a soft haze fanning out from the palm, the two strips spread to +-0.3 m, wide and faint
        off=side2*(g*2.-1.)*.3*u+up2*.04*sin(u*5.-time*2.+g*2.);
        width=.03+.13*u;
        shine=.07*(1.-.6*u);
      } else {
        off=side2*sin(u*28.-time*14.)*.022*(1.-.3*u);
      }
      p+=dir*s+off+side2*v*width;
      o.glow=(tint+vec3f(.2))*intensity*2.4*sin(u*3.14159)*shine;
    } else {
      o.core=1.;
      let age=fract(time*(.58+f*.064)+f*.618);
      let a=f*2.40+t*.55;
      let spread=radius*(.65+age*1.14);
      let rise=select(.17,.39,kind==1.);
      p+=turn(vec3f(cos(a)*spread,age*rise+.08*sin(a*2.),sin(a)*spread));
      p+=(right*o.uv.x+up*v*1.45)*(.008+.009*fract(f*.37));
      o.glow=(tint+vec3f(.3))*intensity*4.*sin(age*3.14159);
    }
  }
  o.pos=toClipWhole(p,B.origin.xyz);
  return o;
}
@fragment fn fs(i:Thread) -> @location(0) vec4f {
  let d=dot(i.uv,i.uv);
  let falloff=select(1.-abs(i.uv.y),max(0.,1.-d)/(1.+d*6.),i.core>.5);
  return vec4f(i.glow*falloff,0.);
}
`;
