// Individual ribbons are made from the same six-vertex primitives as
// circular glyphs. An effect has a fixed tessellation and never spawns
// game particles or asks the CPU to evaluate points along its trajectory.
// Order matches SIGIL through DUST in game/arcana.js.
export const QUADS=[1,18,53,1,1,50,40,25,3,4,16,40,60,16,24,9];

export const seals=runs=>/* wgsl */`
@group(1) @binding(1) var currentTile:texture_2d<f32>;
@group(1) @binding(2) var currentSampler:sampler;
struct SealOut {
  @builtin(position) pos:vec4f,
  @location(0) uv:vec2f,
  @location(1) @interpolate(flat) ink:vec4f,
}
fn hashArc(x:f32)->f32 {
  let p=fract(x*.1031);
  let k=p*(p+33.33);
  return fract(k*(k+k));
}
fn unitArc(v:vec3f,axis:vec3f)->vec3f{
  let d=dot(v,v);
  return select(v*inverseSqrt(max(d,1.e-8)),axis,d<1.e-8);
}
fn boltOffset(j:f32,seed:f32)->vec2f{
  let u=j*.0625;
  let stress=4.*u*(1.-u);
  let kink=vec2f(hashArc(j+seed)-.5,hashArc(j+21.+seed)-.5);
  let fork=vec2f(sin(j*.73+seed),cos(j*.49-.33*seed));
  return (.71*kink+.62*fork)*stress;
}
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->SealOut{
  let token=u32(book.rows[${runs}u+ii/4u][ii%4u]);
  let i=(token/64u)*3u;
  let local=token%64u;
  let p=book.rows[i];let q=book.rows[i+1u];let delta=book.rows[i+2u];
  let kind=q.x;
  let t=F.cam.w;
  let phase=clamp(delta.w,0.,1.);
  let r=p.w;
  let corner=quadCorner(vi);
  let start=p.xyz;
  let dir=delta.xyz;
  let right=F.camRight.xyz;
  let up=F.camUp.xyz;
  let view=unitArc(F.cam.xyz-start,cross(right,up));
  let u=corner.x*.5+.5;
  let idx=f32(local);
  var tip=start;
  var pos=start+(right*corner.x+up*corner.y)*r;
  var o:SealOut;
  o.uv=corner;
  o.ink=vec4f(kind,q.y,q.z,phase);
  if(kind==15.){
    // Distinct lobes, at their own depths. The outer lip lifts fast,
    // while the denser dust in the cavity rises a little later.
    let seed=hashArc(idx+17.4);
    let theta=2.39996*idx+seed*.54;
    let life=clamp((phase-.079*seed)*1.1,0.,1.);
    let lift=1.-(1.-life)*(1.-life);
    let travel=select(.22+.76*lift,.08+.24*lift,local<3u);
    let h=(.15+.50*seed)*lift+.37*life*(1.-life);
    tip=start+vec3f(cos(theta)*travel,h,sin(theta)*travel)*r;
    let width=r*(.12+.36*lift+.088*seed);
    pos=tip+(right*corner.x+up*corner.y*(.66+.26*seed))*width;
    o.ink=vec4f(18.,q.y+seed*.82,q.z*smoothstep(0.,.083,life)*(1.-smoothstep(.28,1.,life)),life);
  }else if(kind==13.){
    // Paired, bowed return strokes with stationary endpoints.
    let v=(f32(local%8u)+u)*.125;
    let lift=4.*v*(1.-v);
    let hand=select(-1.,1.,local>=8u);
    let along=unitArc(dir,up);
    let side=unitArc(cross(along,view),right);
    let k=hashArc(v*23.4+hand+floor(t*9.));
    let arc=vec3f(0,1,0)*min(3.,.14*length(dir))+side*(hand*.71+.87*(k-.5));
    tip=start+dir*v+arc*lift;
    let width=max(r*(.79-.33*v),distance(tip,F.cam.xyz)*F.misc.w);
    pos=tip+side*corner.y*width;
    o.ink=vec4f(6.,q.y,q.z*(1.-.33*phase),phase);o.uv.x=2.*v-1.;
  }else if(kind==14.){
    // Ballistic splash crown. The same arc becomes impact spall on land.
    // Height goes to zero at both ends and each streak follows its tangent.
    let seed=hashArc(idx+14.2);
    let angle=idx*2.39996+.33*seed;
    let radial=vec3f(cos(angle),0,sin(angle));
    let h=hashArc(idx+.73)*.56+.23;
    let slope=radial*(.56+.63*seed);
    let s=clamp(phase*(1.+.22*seed),0.,1.);
    let lift=vec3f(0,h,0);
    let velocity=slope+lift*(3.2-6.4*s);
    let side=unitArc(cross(velocity,view),right);
    tip=start+r*(slope*(s+.08)+lift*(3.2*s*(1.-s)));
    let width=max(r*(.008+.012*h),distance(tip,F.cam.xyz)*F.misc.w);
    pos=tip+velocity*corner.x*r*(.069-.044*s)+side*width*corner.y;
    o.ink=vec4f(11.,q.y,q.z*(1.-smoothstep(.41,1.,s)),phase);
  }else if(kind==3.){
    // Keep the tear in world space as the eye orbits. Roll only the little
    // reflected landscape with the viewer, and flip it across the floor.
    let axis=select(right*corner.x+up*corner.y,vec3f(corner.x,0.,corner.y),q.w>.5);
    pos=start+axis*(1.21*r);
    o.ink.w=dir.y;
    o.ink.y=atan2(right.z,right.x+.00001);
  }else if(kind==0.){
    if(q.w>.5){pos=start+vec3f(corner.x,0.,corner.y)*r;}
    else if(dot(dir,dir)>.0001){
      let n=normalize(dir);
      let side=unitArc(cross(vec3f(0,1,0),n),vec3f(1,0,0));
      pos=start+(side*corner.x+cross(n,side)*corner.y)*r;
    }
  }else if((kind==1.||kind==2.||kind==10.)&&local<16u){
    // A projected spherical cap, clipped by scene depth at each patch.
    // Keep the limb tangent to the eye to avoid folded triangles up close.
    let cell=vec2f(f32(local%4u),f32(local/4u));
    let uv=(cell+(corner+1.)*.5)*.5-1.;
    let side=unitArc(cross(up,view),right);
    let lift=cross(view,side);
    let shock=.18+.77*phase*(2.-phase);
    let size=select(select(.94,.732,kind==2.),shock,kind==10.);
    let h=sqrt(max(0.,size*size-dot(uv,uv)));
    let fill=select(1.,.52+.48*smoothstep(0.,.123,phase),kind==1.);
    let depth=h*r*min(.86,distance(start,F.cam.xyz)*.25/r);
    pos=start+(r*(side*uv.x+lift*uv.y)+view*depth)*fill;
    o.uv=uv;
  }else if(kind==1.){
    // Counterrotating equators wrap the guard instead of drawing a solid disc.
    let s=select(1.,-1.,local==17u);
    let angle=s*(.22+.51*smoothstep(.0,.16,phase))+.27*sin(t*2.6);
    let line=right*cos(angle)+up*sin(angle);
    let axis=up*cos(angle)-right*sin(angle);
    let sweep=s*(.24+.19*sin(t*3.3));
    let rising=.72+.38*smoothstep(.0,.23,phase);
    pos=start+r*rising*(line*corner.x+(view*.91+axis*sweep)*corner.y);
    o.ink=vec4f(13.,q.y,q.z*.78,phase);
  }else if(kind==2.&&local<40u){
    // Three arches of plasma spring from separate rotating footpoints.
    let id=local-16u;
    let v=(f32(id%8u)+u)*.125;
    let arc=f32(id/8u);
    let k=fract(t*.67+arc*.3333);
    let theta=arc*2.094+t*.51+(v-.5)*(.49+.45*k);
    let arch=4.*v*(1.-v);
    let rad=.67+arch*(.114+.30*k);
    let spread=.026*corner.y*(1.+arch)*(.4+.6*(1.-k));
    let axis=right*cos(theta)+up*sin(theta);
    pos=start+r*(axis*(rad+spread)+view*(.06+.13*arch));
    o.ink=vec4f(14.,q.y,q.z*(1.-smoothstep(.44,1.,k)),phase);
    o.uv.x=v*2.-1.;
  }else if(kind==2.&&local==40u){
    let moving=dot(dir,dir)>.1;
    let axis=unitArc(-dir+vec3f(0,.35,0),up);
    let side=unitArc(cross(view,axis),right);
    let lengthScale=select(.96,1.82,moving);
    pos=start+r*(side*corner.x*.64+axis*(.3+(corner.y+1.)*.5*lengthScale));
    o.ink=vec4f(15.,q.y,q.z*select(.33,.76,moving),phase);
  }else if(kind==5.&&local<36u){
    // A bowed advancing front. The rear rank lags at ground level
    // and the upper lip curls forward independently of the foot.
    let side=unitArc(vec3f(dir.z,0,-dir.x),right);
    let rank=f32(local/12u);
    let k=(f32(local%12u)+u)/12.;
    let x=k*2.-1.;
    let v=corner.y*.5+.5;
    let rise=.13+.87*smoothstep(.0,.091,phase);
    let peak=1.24+.25*sin(x*8.+t*3.1)+.15*cos(x*17.-t*5.);
    let shift=rank*.13+.22*x*x;
    let lift=(.68+.51*rise)*peak*v*(1.-.19*rank);
    let curl=lift*(.06-.21*rank);
    pos=start+r*(side*x+vec3f(0,lift-.14,0)+dir*(curl-shift));
    o.uv=vec2f(x,corner.y);
    o.ink=vec4f(5.,rank,q.z*select(.67,1.,rank<.5),phase);
  }else if(kind==11.||kind==2.||kind==5.){
    // Ballistic showers, peeling solar prominences and rising embers.
    let a=hashArc(idx+23.77);
    let b=hashArc(idx+176.6);
    let c=hashArc(idx+68.21);
    var theta=a*6.283185;
    var axis=right*cos(theta)+up*sin(theta);
    var size=r*(.016+.028*b);
    var tail=size*2.4;
    var strength=1.;
    if(kind==11.){
      let speed=.4+1.28*b;
      let v=normalize(axis+view*(c-.5)*1.45);
      tip=start+v*r*speed*(phase*(2.-phase))+
        vec3f(0,r*phase*(.74-.93*phase),0);
      axis=unitArc(v+vec3f(0,.54-1.03*phase,0),axis);
      size*=.46+.54*(1.-phase);
      tail=r*(.025+.36*(1.-phase)*(1.-phase))*speed;
      strength=1.-smoothstep(.56,1.,phase);
    }else if(kind==2.){
      let k=fract(t*(.63+.56*b)+a);
      theta+=t*.42+.49*k;
      axis=right*cos(theta)+up*sin(theta);
      tip=start+axis*r*(.66+.44*k)-dir*(r*.79*k*k);
      strength=4.*k*(1.-k);
      tail*=1.48;
      size*=.58;
    }else{
      let k=fract(t*(.82+.57*b)+c);
      axis=unitArc(vec3f(.32*(a-.5),1,.24*(c-.5))-dir*.37,up);
      tip=start+vec3f(dir.z,0,-dir.x)*(a-.5)*1.93*r+axis*r*k*(.58+.94*c);
      size*=.33;
      strength=4.*k*(1.-k);
    }
    pos=tip+axis*corner.x*tail+unitArc(cross(axis,view),right)*corner.y*size;
    o.ink=vec4f(11.,q.y,q.z*strength,phase);
  }else if(kind==9.&&local>=2u){
    // Split the star into two incandescent, cut faces before it disperses.
    let s=select(1.,-1.,local==2u);
    let k=smoothstep(.23,.74,phase);
    let a=.97+.27*phase;
    let axis=right*cos(a)-up*sin(a);
    let cut=up*cos(a)+right*sin(a);
    pos=start+dir+r*(axis*corner.x+cut*(corner.y*.44+s*(.06+.59*k))+view*.6);
    o.ink=vec4f(16.,q.y,q.z*k*(1.-smoothstep(.64,1.,phase)),phase);
  }else if(kind==6.||kind==7.||kind==8.||kind==9.||kind==12.){
    // A shared index between neighbouring segments produces matching
    // endpoints. Paths terminate on the supplied world-space target.
    let span=length(dir);
    let along=unitArc(dir,vec3f(0,1,0));
    let side=unitArc(cross(along,view),right);
    let axis=cross(side,along);
    var width=r;
    var across=side;
    var strength=1.;
    var travel=u;
    if(kind==6.){
      let seed=floor(t*7.)*.53+fract(dot(start.xz,vec2f(.064,.031)));
      let scale=clamp(.127*span,.45,8.);
      if(local<16u){
        let k=idx+u;
        travel=k/16.;
        let displace=boltOffset(k,seed)*scale;
        tip=start+dir*travel+side*displace.x+axis*displace.y;
        width*=1.83-.54*travel+.16*sin(t*17.+k*1.41);
      }else{
        let n=local-16u;
        let arm=f32(n/6u);
        let k=f32(n%6u)+u;
        travel=k/6.;
        let fork=3.+3.*arm;
        let root=boltOffset(fork,seed)*scale;
        let s=select(-1.,1.,arm==1.||arm==3.);
        let f=travel*(1.-travel);
        let bend=travel*s+f*1.49*(hashArc(k+arm+seed)-.5);
        tip=start+dir*(fork/16.+travel*.22)+side*(root.x+scale*bend*1.56)+axis*(root.y+scale*travel*sin(arm*4.));
        width*=.71*(1.-.84*travel);
        strength=.88;
      }
    }else if(kind==7.){
      tip=start+dir*u;
      width*=1.7;
      if(local>0u){
        let n=local-1u;
        travel=(f32(n%12u)+u)/12.;
        let spin=travel*12.56-t*10.+f32(n/12u)*3.14159;
        let reach=4.*travel*(1.-travel);
        tip=start+dir*travel+r*2.84*reach*(side*cos(spin)+axis*sin(spin));
        width*=.25;strength=.74;
      }
    }else if(kind==8.){
      let s=select(0.,select(-1.,1.,local==1u),local>0u);
      tip=start+dir*u+side*(s*r*(.52+u*.32));
      strength=select(1.,.46,local>0u);
      width*=select(1.,.23,local>0u);
    }else if(kind==9.){
      let s=select(1.,-1.,local>0u);
      let spread=smoothstep(0.,.31,phase-select(0.,.119,local>0u));
      let angle=s*(.53+.106*phase);
      let line=right*cos(angle)+up*sin(angle);
      across=up*cos(angle)-right*sin(angle);
      tip=start+dir+line*(corner.x*r*(1.43+2.*spread))+view*r;
      strength=.2+spread;
      width*=.39;
    }else{
      // Six individual lances curve from the hand, then converge.
      let head=local>=54u;
      let arm=f32(select(local/9u,local-54u,head));
      let point=select((f32(local%9u)+u)/9.,1.,head);
      let a=arm*1.0472;
      travel=clamp(1.44*phase-.42*(1.-point),0.,1.);
      let h=4.*travel*(1.-travel);
      let bow=min(span*.34,12.)*(side*cos(a)+axis*sin(a)*.78+vec3f(0,.52,0));
      tip=start+dir*travel+bow*h;
      // Keep the ribbons broad even when a trail arcs toward the lens.
      let tangent=dir+bow*(4.-8.*travel);
      across=unitArc(cross(tangent,F.cam.xyz-tip),side);
      width*=.25+.86*point;
      strength=.18+.82*point;
      if(head){
        o.ink=vec4f(17.,q.y,q.z*(1.-smoothstep(.67,.78,phase)),phase);
        o.pos=toClipWhole(tip+(right*corner.x+up*corner.y)*r*4.1,tip);
        return o;
      }
    }
    let minimum=distance(F.cam.xyz,tip)*F.misc.w;
    pos=tip+across*max(minimum*1.15,width)*corner.y;
    o.uv.x=travel*2.-1.;
    o.ink.z*=strength;
  }
  o.pos=toClipWhole(pos,tip);
  return o;
}

// All light is premultiplied into the game's existing HDR colour target.
// A hot filament has an additive outer halo and an opaque incandescent core.
fn hair(d:f32,w:f32)->f32{return 1.-smoothstep(.22*w,w,abs(d));}
fn current(x:vec2f)->vec4f{return textureSampleLevel(currentTile,currentSampler,x,0.);}
fn sealInk(uv:vec2f,r:f32,width:f32,phase:f32,t:f32,hue:vec3f)->vec4f{
  // Outer engraved script turns against the inner, interlocked triangles.
  let a=atan2(uv.y,uv.x+.000001);
  let s=(a+.24*t)*3.8197186;
  let cell=fract(s)-.5;
  let glyph=floor(s);
  let y=r-.822;
  let cap=1.-smoothstep(.041,.049,abs(y));
  let flags=fract(glyph*.375);
  let stem=hair(cell*.20+.009,width+.003);
  let rune=hair(y*.72-abs(cell)*.12+.016,width+.002)*step(-.21,cell);
  let cut=hair(abs(y)-.022,width+.002)*step(abs(cell),.23);
  let fork=hair(abs(cell)*.19-abs(y)*.93,width+.002);
  let script=cap*max(stem,select(select(rune,cut,flags>.42),fork,flags>.7));
  let facet=abs(fract((a-.35*t)*.95492966)-.5);
  let tri=r*cos(1.04719755*(1.-facet));
  let star=hair(tri-.335,width+.004);
  let inlay=hair(tri-.302,width);
  let cogs=abs(fract((a+t*.48)*1.909859)-.5);
  let petals2=hair(abs(r-.36)+.18*cogs-.082,width+.001);
  let spokes=hair(.22*cogs,width)*smoothstep(.23,.34,r)*(1.-smoothstep(.42,.49,r));
  let medallion=length(vec2f(6.283185*.109*facet,r-.602));
  let petals=hair(medallion-.087,width+.002)+.65*hair(medallion-.060,width);
  let diamonds=hair(abs(y-.112)+.19*abs(cell)-.021,width)*step(flags,.22);
  let rays=hair(cell*.22,width)*smoothstep(.665,.715,r)*(1.-smoothstep(.725,.753,r));
  let bands=hair(r-.926,width+.005)+hair(r-.89,width)+hair(r-.751,width+.004)+
    hair(r-.711,width)+hair(r-.236,width+.003)+hair(r-.172,width);
  let core=hair(r-(.083+.02*cos(a*4.+t)),width+.006);
  let fine=1.-smoothstep(.018,.047,width);
  let line=bands+star+petals+.95*script+fine*(.59*inlay+.58*rays+diamonds+.8*petals2+.54*spokes)+core;
  let sheen=.082*hair(r-.82,.24)+.12*hair(tri-.335,.09);
  let bright=1.46+.94*phase+.32*sin(3.*a-t*2.);
  let alpha=clamp(.11+.15*line,0.,.68);
  return vec4f(hue*(sheen+bright*min(1.5,line))+.33*line*line*vec3f(.76,.82,1.),alpha)*
    (1.-smoothstep(.932,.998,r));
}

@fragment fn fs(o:SealOut)->@location(0) vec4f{
  let mode=o.ink.x;
  let t=F.cam.w;
  let phase=o.ink.w;
  let uv=o.uv;
  let r=length(uv);
  let width=clamp(fwidth(r),.004,.041);
  let across=clamp(fwidth(uv.y),.004,.52);
  let warm=vec3f(1.,.38,.050);
  let blue=vec3f(.055,.48,1.);
  let red=vec3f(1.,.057,.039);
  let hue=select(select(warm,blue,o.ink.y>.5),red,o.ink.y>1.5);
  let white=mix(hue,vec3f(1.),.82);
  let gain=clamp(o.ink.z,0.,1.4);
  if(mode==18.){
    // Analytic optical path through the ellipsoid, with two moving
    // density scales from the spell tile. No scene copy or raymarch.
    let seed=fract(o.ink.y);
    let flow=current(.31*uv+vec2f(seed,seed*2.1-phase*.29));
    let rho=dot(flow,vec4f(.46,.26,.18,.1));
    let shell=clamp(1.-r*r+(.56-rho)*.72,0.,1.);
    let path=sqrt(shell);
    let alpha=gain*.64*path*smoothstep(.04,.89,shell)*(.31+.9*rho);
    let normal=F.camRight.xyz*uv.x+F.camUp.xyz*uv.y+cross(F.camRight.xyz,F.camUp.xyz)*path;
    let sun=clamp(dot(F.sunDir.xyz,normal)*.44+.56,0.,1.);
    let sky=.22*F.skyHorizon.rgb+.45*F.skyTop.rgb+vec3f(.084);
    let light=sky+F.sunColor.rgb*F.sunColor.a*(.31+.87*sun);
    let mat=floor(o.ink.y);
    var soil=mix(vec3f(.206,.122,.066),vec3f(.49,.36,.213),rho);
    if(mat==1.){soil=vec3f(.77,.505,.247);}
    if(mat==2.){soil=vec3f(.76,.84,.93);}
    if(mat==3.){soil=vec3f(.23,.132,.072);}
    return vec4f(soil*light*(1.-.41*path),1.)*alpha;
  }
  if(mode==5.||mode==15.){
    // Rake the tongues out of the rising column. A thin orange contour
    // encloses a hot amber body, then a paler, broken flame at its foot.
    let v=uv.y*.5+.5;
    let tail=mode==15.;
    let rank=o.ink.y;
    let speed=.39*t+.27*rank;
    let base=current(vec2f(uv.x*.35+.21*rank,v*.17-.43*speed));
    let x=uv.x+v*((base.a-.5)*.23+.058*sin(11.*v-6.*t+rank));
    let flow=current(vec2f(x*.72,v*.21-speed)+.052*(base.ab-.5));
    let raw=.18*flow.b+.41*flow.a+.22*flow.g+.19*base.a;
    let tooth=1.-abs(fract(x*select(5.,2.,tail)+.35*flow.b)*2.-1.);
    let edge=select(.19*abs(x),.76*abs(x),tail);
    let height=.955-v-edge+.73*(raw-.5)-.29*tooth;
    let flame=smoothstep(.014,.062,height);
    let body=smoothstep(.13,.19,height-.082*(base.b-.5));
    let core=smoothstep(.27,.32,height-.19*tooth);
    let plume=vec3f(1.43,.084,.002)*flame+vec3f(.97,.65,.005)*body+vec3f(1.63,1.46,.51)*core;
    let haze=vec3f(1.,.16,.008)*.45*smoothstep(-.22,.31,height);
    let fade=(1.-smoothstep(.78,1.,abs(uv.x)))*(1.-smoothstep(.78,1.,v))*smoothstep(0.,.11,v);
    return vec4f(plume+haze,.88*flame)*gain*fade;
  }
  if(mode==14.){
    let hot=hair(uv.y,.23+across*.67);
    let arc=hair(uv.y,.98);
    return vec4f(hue*2.2*arc+vec3f(2.4,1.17,.088)*hot,.34*hot)*gain;
  }
  if(mode==11.){
    let trail=max(0.,1.-uv.x*uv.x);
    let v=hair(uv.y,.19+.77*trail)*trail;
    return vec4f(2.1*hue+white*1.82*v,.62)*v*gain;
  }
  if((mode>=6.&&mode<=9.)||mode==12.){
    let cut=mode==8.||mode==9.;
    let taper=max(0.,1.-uv.x*uv.x);
    let thickness=select(.11,.202*(.04+taper),cut);
    let y=uv.y+select(.0,.21*taper,cut);
    let heart=hair(y,thickness+.57*across);
    let mantle=hair(y,.35+.29*across);
    let haze=hair(y,.98);
    var bright=hue;
    if(mode==6.){bright=vec3f(.034,.326,1.47);}
    if(mode==9.){bright=vec3f(1.,.65,.2);}
    if(mode==12.){bright=mix(hue,vec3f(.85,.22,1.),.47);}
    let discharge=select(1.,1.15+.43*hair(uv.x-fract(t*4.)*2.+1.,.31),mode==6.);
    let plume=bright*(.50*haze+2.3*mantle)*discharge+vec3f(6.,5.8,5.65)*heart;
    let silhouette=select(0.,.78*hair(y,.67),cut);
    let envelope=select(1.,smoothstep(0.,.24,taper),cut);
    let power=select(1.,.27+.87*taper,cut);
    return vec4f(plume*power,max(silhouette,.71*heart))*gain*envelope;
  }
  if(r>=1.){discard;}
  if(mode==0.){return sealInk(uv,r,width,phase,t,hue)*gain;}
  if(mode==13.){
    let angle=atan2(uv.y,uv.x+.00001);
    let d=abs(fract(5.73*(angle+t*.71))-.5);
    let glyph=hair(abs(r-.862)+.12*d-.046,width+.003);
    let rings=hair(r-.955,width+.013)+hair(r-.788,width+.006);
    return vec4f(vec3f(1.,.58,.176)*(2.1*rings+.74*glyph),.22*rings)*gain;
  }
  if(mode==16.){
    let cut=hair(r-.95,.038+width);
    let streak=current(uv*.48+vec2f(t*.12,0)).b;
    let hot=1.-smoothstep(.2,.84,r-.13*streak);
    let colour=vec3f(1.5,.27,.005)+warm*(streak+hot*3.)+white*(2.4*cut+hot*hot);
    return vec4f(colour,.98)*gain*(1.-smoothstep(.93,1.,r));
  }
  if(mode==17.){
    let tone=mix(hue,vec3f(1.,.25,1.),.64);
    let pulse=hair(r,.4);
    let spark=hair(r-.61,.065+width)+hair(r-.82,.024+width);
    let filament=hair(uv.y,.045+width)+hair(uv.x,.035+width);
    return vec4f(tone*(spark+3.2*pulse)+white*(pulse+.84*filament)*(1.-r),.29*pulse)*gain;
  }
  if(mode==1.){
    let z=sqrt(max(0.,1.-r*r));
    let point=uv*(1.+.66*(1.-z))+.034*vec2f(sin(t),cos(t));
    let p=point*3.5;
    let spacing=vec2f(1.,1.732);
    let c=p-spacing*round(p/spacing);
    let d=p-spacing*(floor(p/spacing)+.5);
    let hex=abs(select(c,d,dot(c,c)>dot(d,d)));
    let edge=.5-max(hex.x,dot(hex,vec2f(.5,.866)));
    let glass=hair(edge,.017+width*3.);
    let rim=hair(r-.947,.020+width);
    let line=hair(r-.876,.008+width);
    let pulse=hair(r-phase*1.48,.19);
    let light=2.4*rim+.37*line+.21*r*r+(.32+.88*pulse+.68*r)*glass;
    let fall=1.-smoothstep(.947,1.,r);
    return vec4f(hue*light+.51*white*rim,.07+.10*light)*gain*fall;
  }
  if(mode==2.){
    // Advect three octaves over the projected stellar sphere, with thin
    // bright folds and ejecta beyond the limb.
    let depth=sqrt(max(0.,1.-1.80*r*r));
    let uvSphere=uv/(1.+depth);
    let plume=current(uvSphere*.53+vec2f(.061*t,-.082*t));
    let eddy=current(uvSphere*1.31+.13*plume.ba-vec2f(.094*t,.03*t));
    let ash=current(uvSphere*2.3+.21*eddy.ba+vec2f(.0,-.14*t));
    let n=dot(eddy,vec4f(.08,.19,.27,.46))+.59*(plume.a-.5)+.22*(ash.b-.5);
    let vein=hair(n-.58,.075);
    let radius=.704+.058*(n-.5);
    let body=1.-smoothstep(radius-width,radius+width,r);
    let rim=hair(r-radius,.046);
    let tongues=hair(r-radius-.09*(eddy.a+plume.b-.64),.056);
    let corona=hair(r-.66,.34)*(.24+.57*n+.51*tongues);
    let surface=dot(vec3f(uv*1.27,depth),vec3f(-.56,.63,.54));
    let hot=mix(vec3f(1.66,.123,.002),vec3f(4.4,1.82,.046),smoothstep(.39,.78,n));
    let crust=(hot+vec3f(2.1,1.56,.23)*vein*(.17+ash.b))*(.79+.39*surface);
    let star=select(crust,crust*vec3f(1.,.36,.85),o.ink.y>1.5);
    let col=star*body+hue*(1.41*corona+1.45*tongues)+vec3f(1.,.61,.076)*1.6*rim;
    return vec4f(col,.98*body+.22*tongues*(1.-body))*gain*(1.-smoothstep(.89,1.,r));
  }
  if(mode==3.){
    // Freefall. Both mouths fracture along the same faces. A slow moving
    // caustic travels over the stationary facets without rotating the hole.
    let facet=abs(vec2f(.94*uv.x+.34*uv.y,.94*uv.y-.34*uv.x));
    let hull=max(max(facet.x*.87+.41*facet.y,facet.y*1.18),.56*facet.x+.89*facet.y);
    let ice=current(uv*.24+vec2f(.009*t,-.014*t));
    let crack=current(.55*uv-.032*ice.ab+vec2f(.01*t,.033*t));
    let edge=hull-.787+.14*(ice.a-.5)+.043*(crack.b-.5);
    let lip=hair(edge,.013+width);
    let shard=hair(edge+.046*(ice.b-.2),.005+.72*width);
    let flash=smoothstep(.52,.84,crack.b)*hair(edge,.112);
    let sparks=smoothstep(.76,.94,crack.r)*hair(edge-.062,.11);
    let glint=vec3f(.26,.94,1.6)*(.46*hair(edge,.153)+.76*shard)+
      vec3f(.93,1.65,2.1)*((.38+2.23*ice.b)*lip+flash+4.*sparks);
    let fade=gain*(1.-smoothstep(.938,1.,r));
    if(phase< -1.5){return vec4f(glint,.21*lip)*fade;}
    // A shallow, tilted window into a meadow and the local sky. Unlike
    // linked upright gates this never needs another offscreen world view.
    let top=phase>0.;
    let yaw=o.ink.y+.24;
    let axis=vec2f(cos(yaw),sin(yaw));
    let lens=uv*(1.+.23*hair(edge,.165)*(ice.a-.17));
    let pane=vec2f(dot(lens,axis),dot(lens,vec2f(-axis.y,axis.x))*select(-1.,1.,top));
    let fog=current(pane*vec2f(.19,.36)+vec2f(-.009*t,.037));
    let ground=pane.y+select(.40,.11,top)+.083*(fog.a-.5);
    let turf=current(vec2f(1.04*(pane.x+.27*ground)+.022*fog.a+.005*sin(t*2.),ground*.15));
    let tuft=.27*(turf.g-.58)+.13*(turf.r-.35);
    let blades=1.-smoothstep(tuft-width,tuft+width,ground);
    let light=clamp(F.sunColor.a,0.,1.);
    let sky=mix(F.skyHorizon.rgb,F.skyTop.rgb,clamp(.24+ground,0.,1.));
    let cloud=smoothstep(.52,.84,fog.a+.23*(fog.b-.5));
    let air=sky+vec3f(.54,.64,.73)*cloud*(.09+.91*light);
    let green=mix(vec3f(.064,.35,.028),F.grass[0].rgb,.49);
    let land=select(F.pal[6].rgb,green,F.grass[1].w>.5);
    let field=land*(.27+light)*(.42+1.11*turf.g+.57*turf.r);
    let body=mix(field,air,1.-blades)+vec3f(.016,.063,.083);
    let mask=1.-smoothstep(-width,width,edge);
    let hollow=1.-.78*hair(edge+.063,.064);
    return vec4f(body*mask*hollow+glint,.96*mask)*fade;
  }
  if(mode==10.){
    // Translucent shock shell with a separate pressure front.
    let shock=.18+.77*phase*(2.-phase);
    let shell=hair(r-shock,.023+width);
    let wake=hair(r-.878*shock,width+.011);
    let lens=1.-smoothstep(shock-.2,shock+.012,r);
    let rim=hair(r-shock,.17);
    let heat=(.05+.22*(1.-phase))*lens;
    let boost=1.-smoothstep(.0,.42,phase);
    let clouds=current(uv*.37+vec2f(.0,-.27*t));
    let billow=boost*lens*smoothstep(.09,.42,clouds.a*clouds.b);
    let col=hue*(heat+.32*rim+1.3*shell+.42*wake+1.7*billow)+white*(.45*shell+.8*billow);
    return vec4f(col,.09*lens+.14*shell+.28*billow)*gain*(1.-smoothstep(.948,1.,r));
  }
  let core=1.-smoothstep(0.,.36,r);
  let streak=hair(uv.x,.036+width)+hair(uv.y,.025+width);
  let blast=hair(r,.94);
  return vec4f(hue*(.74*blast+3.3*core)+white*(2.16*core+.9*streak)*(1.-r),.61*core)*gain;
}
`;
