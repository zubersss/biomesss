// Individual ribbons are made from the same six-vertex primitives as
// circular glyphs. An effect has a fixed tessellation and never spawns
// game particles or asks the CPU to evaluate points along its trajectory.
// Order matches SIGIL through PRISM in game/arcana.js.
export const QUADS=[1,1,15,1,1,15,40,25,3,2,1,40,60];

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
  return vec2f(hashArc(j+seed)-.5,hashArc(j+21.+seed)-.5)*stress;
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
  if(kind==0.||kind==3.){
    if(q.w>.5){pos=start+vec3f(corner.x,0.,corner.y)*r;}
    else if(dot(dir,dir)>.0001){
      let n=normalize(dir);
      let side=unitArc(cross(vec3f(0,1,0),n),vec3f(1,0,0));
      pos=start+(side*corner.x+cross(n,side)*corner.y)*r;
    }
  }else if(kind==1.){
    pos+=view*r*.52;
  }else if(kind==5.&&local==0u){
    let side=unitArc(vec3f(dir.z,0,-dir.x),right);
    let lift=(.56+.19*phase)*r;
    pos=start+side*corner.x*r+vec3f(0,(corner.y+.79)*lift,0)-dir*(.18*r*abs(corner.x));
  }else if(kind==11.||((kind==2.||kind==5.)&&local>0u)){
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
      tip=start+axis*r*(.63+.37*k);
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
      let seed=floor(t*9.)*.53;
      let scale=clamp(.095*span,.45,8.);
      if(local<16u){
        let k=idx+u;
        travel=k/16.;
        let displace=boltOffset(k,seed)*scale;
        tip=start+dir*travel+side*displace.x+axis*displace.y;
        width*=1.48-.72*travel;
      }else{
        let n=local-16u;
        let arm=f32(n/6u);
        let k=f32(n%6u)+u;
        travel=k/6.;
        let fork=6.+2.*arm;
        let root=boltOffset(fork,seed)*scale;
        let s=select(-1.,1.,arm==1.||arm==3.);
        let f=travel*(1.-travel);
        let bend=travel*s+f*1.07*(hashArc(k+arm+seed)-.5);
        tip=start+dir*(fork/16.+travel*.22)+side*(root.x+scale*bend*1.27)+axis*root.y;
        width*=.46*(1.-.79*travel);
        strength=.69;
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
        o.ink=vec4f(4.,q.y,q.z*(1.-smoothstep(.67,.78,phase)),phase);
        o.pos=toClipWhole(tip+(right*corner.x+up*corner.y)*r*2.8,tip);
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
  let script=cap*max(stem,select(rune,cut,flags>.55));
  let facet=abs(fract((a-.35*t)*.95492966)-.5);
  let tri=r*cos(1.04719755*(1.-facet));
  let star=hair(tri-.335,width+.004);
  let inlay=hair(tri-.302,width);
  let medallion=length(vec2f(6.283185*.109*facet,r-.602));
  let petals=hair(medallion-.087,width+.002)+.65*hair(medallion-.060,width);
  let diamonds=hair(abs(y-.112)+.19*abs(cell)-.021,width)*step(flags,.22);
  let rays=hair(cell*.22,width)*smoothstep(.665,.715,r)*(1.-smoothstep(.725,.753,r));
  let bands=hair(r-.926,width+.005)+hair(r-.89,width)+hair(r-.751,width+.004)+
    hair(r-.711,width)+hair(r-.236,width+.003)+hair(r-.172,width);
  let core=hair(r-(.083+.02*cos(a*4.+t)),width+.006);
  let fine=1.-smoothstep(.018,.047,width);
  let line=bands+star+petals+.95*script+fine*(.59*inlay+.58*rays+diamonds)+core;
  let sheen=.082*hair(r-.82,.24)+.12*hair(tri-.335,.09);
  let bright=1.2+.65*phase+.23*sin(3.*a-t*2.);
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
  if(mode==5.){
    // Successive sheets of rising curls share a stationary white-hot foot.
    let v=uv.y*.5+.5;
    let base=current(vec2f(uv.x*.39,v*.18-.54*t));
    let flow=current(vec2f(uv.x*.78,v*.25-.91*t)+.078*(base.ab-.5));
    let raw=dot(flow,vec4f(.04,.15,.26,.55))+.48*(base.a-.5);
    let height=1.04-v-.22*abs(uv.x)+.88*(raw-.5);
    let ember=smoothstep(.12,.32,height);
    let fire=vec3f(1.,.086,.01)*1.1+warm*height+vec3f(1.,.8,.32)*smoothstep(.50,.86,height)*2.;
    let veil=vec3f(1.,.135,.009)*.52*smoothstep(-.13,.4,height);
    let fade=(1.-smoothstep(.77,1.,abs(uv.x)))*(1.-smoothstep(.78,1.,v))*smoothstep(.0,.15,v);
    return vec4f(fire*ember+veil,.89*ember)*gain*fade;
  }
  if(mode==11.){
    let trail=max(0.,1.-uv.x*uv.x);
    let v=hair(uv.y,.19+.77*trail)*trail;
    return vec4f(2.1*hue+white*1.82*v,.62)*v*gain;
  }
  if(mode>=6. && mode!=10.){
    let cut=mode==8.||mode==9.;
    let taper=max(0.,1.-uv.x*uv.x);
    let thickness=select(.11,.202*(.04+taper),cut);
    let y=uv.y+select(.0,.21*taper,cut);
    let heart=hair(y,thickness+.57*across);
    let mantle=hair(y,.35+.29*across);
    let haze=hair(y,.98);
    var bright=hue;
    if(mode==9.){bright=vec3f(1.,.65,.2);}
    if(mode==12.){bright=mix(hue,vec3f(.85,.22,1.),.47);}
    let plume=bright*(.32*haze+2.1*mantle)+vec3f(6.,5.8,5.65)*heart;
    let silhouette=select(0.,.78*hair(y,.67),cut);
    let envelope=select(1.,smoothstep(0.,.24,taper),cut);
    let power=select(1.,.27+.87*taper,cut);
    return vec4f(plume*power,max(silhouette,.71*heart))*gain*envelope;
  }
  if(r>=1.){discard;}
  if(mode==0.){return sealInk(uv,r,width,phase,t,hue)*gain;}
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
    let pulse=hair(r-fract(.52*t),.108);
    let light=2.4*rim+.37*line+.21*r*r+(.31+.81*pulse+.58*r)*glass;
    let fall=1.-smoothstep(.947,1.,r);
    return vec4f(hue*light+.51*white*rim,.07+.10*light)*gain*fall;
  }
  if(mode==2.){
    // Advect three octaves over the projected stellar sphere, with thin
    // bright folds and ejecta beyond the limb.
    let uvSphere=uv/(1.+sqrt(max(0.,1.-1.8*r*r)));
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
    let hot=mix(vec3f(1.65,.16,.005),vec3f(4.8,2.04,.09),smoothstep(.29,.77,n));
    let crust=hot+vec3f(2.,1.25,.17)*vein*(.18+ash.b);
    let star=select(crust,crust*vec3f(1.,.36,.85),o.ink.y>1.5);
    let col=star*body+hue*(1.33*corona+1.45*tongues)+white*.42*rim;
    return vec4f(col,.98*body+.22*tongues*(1.-body))*gain*(1.-smoothstep(.89,1.,r));
  }
  if(mode==3.){
    let angle=atan2(uv.y,uv.x+.00001);
    let k=angle-2.6*r+.82*t;
    let currentUV=vec2f(cos(k),sin(k))*(.33*r+.2);
    let waves=current(currentUV);
    let phaseRing=fract(r*3.1-.97*t+.09*waves.b);
    let tendrils=hair(phaseRing-.39,.14)*(.15+.75*waves.a);
    let edge=r-.859+.046*(waves.b-.5);
    let plasma=hair(edge,.22)*(.15+.72*waves.a)+2.8*hair(edge,.018+width);
    let spiral=(.17+.81*r)*tendrils+hair(r-.937,width+.007);
    let darkness=1.-smoothstep(.61,.88,r);
    return vec4f(hue*(plasma+spiral+.05)+white*.92*hair(edge,.02),.91*darkness+.11*plasma)*
      gain*(1.-smoothstep(.939,1.,r));
  }
  if(mode==10.){
    // Translucent shock shell with a separate pressure front.
    let shock=.18+.77*phase*(2.-phase);
    let shell=hair(r-shock,.023+width);
    let wake=hair(r-.878*shock,width+.011);
    let lens=1.-smoothstep(shock-.2,shock+.012,r);
    let rim=hair(r-shock,.17);
    let heat=(.04+.11*phase)*lens;
    return vec4f(hue*(heat+.29*rim+1.6*shell+.35*wake)+white*.38*shell,
      .13*lens+.13*shell)*gain*(1.-smoothstep(.948,1.,r));
  }
  let core=1.-smoothstep(0.,.36,r);
  let streak=hair(uv.x,.036+width)+hair(uv.y,.025+width);
  let blast=hair(r,.94);
  return vec4f(hue*(.74*blast+3.3*core)+white*(2.16*core+.9*streak)*(1.-r),.61*core)*gain;
}
`;
