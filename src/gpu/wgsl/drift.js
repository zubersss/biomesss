// The mobile kernel runs one bank per frame. Each grain owns its position,
// velocity, material, light and remaining life. States above 30 seconds
// denote a moving constraint. The first few slots can also recycle as pollen.
import { BASE_POOL, BANKS, BANK_SIZE, RESIDENT } from '../powder-clock.js';
import { grainMotion, grainFlow, grainContact, wildPhysics } from '../../core/mobile.js';

// ringForce only exists in the simulation's ?impact=1 variant.
const ringImpacts=typeof location==='undefined'||new URLSearchParams(location.search).get('impact')!=='0';
const grainResponse=/* wgsl */`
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
${grainMotion?'':'var<workgroup> boundGrains:atomic<u32>;'}
${shared?'var<workgroup> heightA:f32; var<workgroup> heightB:f32;':''}
const VORTEX=36.;
const PACKED=40.;
const MOTE=32.;
${contact?`// L4 release fit in tools/colab/biomesss-release.ipynb. The three
// values are launch retention, air response and effective fall.
// Only free grains use them. Flower types 5, 8 and 9 share a profile.
fn flightProfile(id:u32)->vec3f{
  switch id {
    case 1u:{ return vec3f(.7102,1.520,7.5912); } // sand
    case 2u:{ return vec3f(.7099,2.245,3.2360); } // snow
    case 3u:{ return vec3f(.6791,1.810,3.2608); } // litter
    case 4u:{ return vec3f(.6456,2.100,3.3269); } // grass
    case 6u:{ return vec3f(.7319,1.665,7.3898); } // water
    case 7u:{ return vec3f(.8040,1.085,7.7789); } // earth
    default:{ return vec3f(.6417,2.390,2.3490); } // petals
  }
}`:''}
${flow?`fn grainStamp(kind:f32,dt:f32,hit:bool)->f32{
  let ticks=u32(round(dt*${CLOCK_HZ}.));
  return bitcast<f32>((bitcast<u32>(kind)&0xfffff800u) | ticks | select(0u,1024u,hit));
}`:''}
// Each workgroup owns at most 64 grains. A byte each for live, moving
// and constrained avoids another contended atomic on every lane.
fn countLive(locked:bool${fused?',moving:bool':''}){
  ${fused?'atomicAdd(&living,select(1u,65537u,locked)+select(0u,256u,moving));':
    grainMotion?'atomicAdd(&living,select(1u,65537u,locked));':`atomicAdd(&living,1u);
  if(locked){atomicAdd(&boundGrains,1u);}`}
}
fn driftGrain(local:u32, bank:u32){
  let id=bank*${BANK_SIZE}u+local;
  let i=${BASE_POOL}u+id;
  let resident=local<${RESIDENT}u;
  let ball=U.ball;
  let mode=U.hold.z;
  let gather=ball.w>0. && mode==1.;
  let first=U.whirls[0];
  let second=U.whirls[3];
  let sourceOn=gather || max(first.w,second.w)>1.;
  var p=parts[i];
  var fresh=p.life<=0. || (p.life==MOTE && sourceOn);
  let tick=u32(U.b.w)/${BANKS}u;
  if(fresh && !resident && (!sourceOn || (id+tick)%10u!=0u)){return;}
  // A new cast can borrow distant loose grains gradually. Local debris
  // is recaptured where it is, preserving its material and momentum.
  if(sourceOn && !fresh && (id+tick)%12u==0u){
    let nearBall=gather && distance(p.pos,ball.xyz)<U.hold.x;
    let nearFirst=first.w>1. && distance(p.pos.xz,first.xy)<1.65*first.z;
    let nearSecond=second.w>1. && distance(p.pos.xz,second.xy)<1.65*second.z;
    fresh=!nearBall && !nearFirst && !nearSecond && (p.life<VORTEX || (mode!=3. && !gather && p.life>=PACKED));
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
  let useBall=gather && (w.w<=1. || (id&7u)!=0u);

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
    return;
  }
  if(fresh){
    let center=select(w.xy,ball.xz,useBall);
    let reach=select(min(38.,radius),min(57.,U.hold.x),useBall);
    if(distance(center,U.cam.xz)>155.+reach){parts[i].life=0.;return;}
    // Source angle, surface height and final latitude use independent
    // hashes. Correlating them opens a wedge across a wide Gather.
    let launch=pcg(f+3847u);
    let angle=6.283185*f32(launch&65535u)/65536.+U.a.y*.31;
    let q=center+vec2f(cos(angle),sin(angle))*(.07+.82*sqrt(f32(launch>>16u)/65536.))*reach;
    if(any(q<vec2f(0.)) || any(q>=vec2f(span))){parts[i].life=0.;return;}
    let cell=vec2i(q/U.a.z);
    let sf=surface(q);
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
    if(loose.x>.015 && grass<.1){mat=1.;}
    if(loose.y>.002 && loose.y>loose.x){mat=2.;}
    if(sf.y>.05){mat=select(6.,2.,textureLoad(tV,cell,0).z>.01);}
    p.kind=mat+.55;
    p.pos=vec3f(q.x,sf.x+.07+.29*j,q.y);
    p.vel=vec3f(0.,1.+2.*c,0.);
    p.life=8.+22.*b;
  }
  let q=p.pos.xz;
  let rate=timeAt(q);
  let dt=min(.23,U.grainTravel.w*max(0.,rate.x));
  if(rate.y>.3 || dt<=0.){
    if(fresh){parts[i].life=0.;return;}
    ${flow?'parts[i].kind=grainStamp(p.kind,0.,false);':''}
    countLive(p.life>=VORTEX${fused?',false':''});
    return;
  }
  let material=floor(p.kind);
  let heavy=material==1. || material==6. || material==7.;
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
  var shed=(.28+3.12*c+.18*a)*select(1.,.78,heavy);
  if(sand){shed*=1.-.43*b;}
  if(snow){shed=1.45+.28*floor(6.*(1.-b))+.48*c;}
  ${fused?`// The outside of the mass has less support. Grit drains out
  // of the lower hemisphere first. A compact core of snow hangs on.
  if(heavy){shed=max(.21,shed*(1.08-.27*b)+.31*(a-.5));}
  if(snow){shed=min(3.49,shed+.15*(.5-b));}`:''}
  let peel=drift && U.travel.w>shed;`:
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
    let goal=shell*sqrt(max(0.,1.-lat*lat));
    let k=1.-exp(-dt*(6.4+6.*U.hold.y));
    let radial=d+clamp((goal-d)*k,-dt*(27.+20.*c),dt*21.);
    let vertical=clamp((lat*shell-offset.y)*k,-dt*23.,dt*23.);
    let relative=vec3f(axis.x*radial-offset.x,vertical,axis.y*radial-offset.z);
    let chord=relative+shift;
    p.pos+=chord;
    p.vel=chord/dt;
    p.life=select(PACKED,44.,mode==3.);
    let n=vec3f(axis.x*sqrt(max(0.,1.-lat*lat)),lat,axis.y*sqrt(max(0.,1.-lat*lat)));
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
    let dr=clamp((targetR-d)*min(1.,dt*5.),-dt*24.,dt*22.);
    let turn=dt*min(w.w/max(d,.25),2.7+1.9*a+1.25*(1.-t)+2.2*(1.-curl*curl));
    let axis=dir*cos(turn)+vec2f(-dir.y,dir.x)*sin(turn);
    let side=axis*(d+dr)-arm+select(vec2f(0.),sweep,column);
    let climb=clamp((h+height*(.04+.94*layer+.084*curl)-p.pos.y)*2.4,-.31*w.w,.47*w.w);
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
    let g=gravityAt(q,textureSampleLevel(tGrav,sLin,uv,0.));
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
    ${fused&&contact?'p.pos+=(oldVel+p.vel)*(.5*dt);':'p.pos+=p.vel*dt;'}
    p.life=max(0.,p.life-dt);
    light=.31+.55*c;
  }
  ${flow?'var bounced=false;':''}
  ${contact?'var riseCode=0u;':''}
  if(any(p.pos.xz<vec2f(0.)) || any(p.pos.xz>=vec2f(span)) ||
     (U.extra[0].w>0. && distance(p.pos.xz,U.extra[0].xy)<U.extra[0].z)){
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
        // the air at every update. Wind or a new cast may lift it again.
        let normal=normalize(vec3f(-bed.y,1.,-bed.z));
        let speed=max(0.,-dot(p.vel,normal));
        let skid=p.vel+normal*speed;
        let friction=max(0.,1.-speed*.58/max(.001,length(skid)));
        let rebound=select(0.,speed*select(.07,.19,heavy),speed>2.4);
        p.vel=skid*friction*.77+normal*rebound;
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
  ${contact?`if(bounced && granular && p.life<MOTE){
    p.kind=bitcast<f32>((bitcast<u32>(p.kind)&0xfffe07ffu)|(riseCode<<11u));
  }`:''}
  parts[i]=p;
  if(p.life>0.){countLive(p.life>=VORTEX${fused?',dot(p.vel,p.vel)>.01':''});}
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u,@builtin(local_invocation_index) lane:u32){
  let bank=u32(U.b.w)%${BANKS}u;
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
  if(gid.x<${BANK_SIZE}u){driftGrain(gid.x,bank);}
  workgroupBarrier();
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
