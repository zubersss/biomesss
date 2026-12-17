import {dense} from '../../core/mobile.js';

// Executed inside the existing particle compute pass. A captured slot
// advances once here. The ordinary step clears the sign and skips it.
// The sign never reaches rendering or a window shift.
export const carriedSlot = /* wgsl */`
  if (pt.kind < 0.) { parts[i].kind = -pt.kind; return; }
  // Normal lifetimes end at 15 s. A packed grain retains its state until
  // it slips free, is thrown, or the pocket of air disperses.
  if (pt.life >= 16.) {
    pt.life-=16.;
    ${dense?`// A throw can leave most of the pool at the impact site.
    // Fade fine debris in waves as it settles, keeping a longer trail
    // in one lane out of sixteen. No change while held or drifting.
    let oldKind=i32(pt.kind);
    if((i&7u)<6u && (i&15u)!=0u && (oldKind<=3 || oldKind==11 || oldKind==14 || oldKind==15)){
      pt.life=min(pt.life,.34+.56*fract(f32(i)*.3678794));
    }`:''}
  }
`;

export const carryStep = /* wgsl */`
  let ball=U.ball; let hold=U.hold; let travel=U.travel;
  let loose=pt.life<=0.;
  let bound=pt.life>=16.;
  let frame=u32(U.b.w);
  // The reserve scales with the pool. Only empty slots may be used.
  ${dense ? `let collect=ball.w>0. && (i&7u)<6u;
  let incoming=ball.w>0. && (i&7u)==6u && i<24576u;
  let windSlot=(i&7u)==7u && i<32768u;
  let reserve=collect || windSlot || incoming;
  // Three quarters of the current tier at most, over two seconds.
  // Keep separate wind slots even when two casts overlap.
  if(loose && (!reserve || (i+frame)%select(37u,61u,collect)!=0u)){return;}` :
  `let reserve=(i&7u)==3u && (i>>3u)<1152u;
  if(loose && (!reserve || ((i>>3u)+frame)%36u!=0u)){return;}`}
  if(dt<=0.){return;}
  let primary=U.whirls[0];let secondary=U.whirls[3];
  var column=primary;
  if(secondary.w>0. && (primary.w<=0. || distance(pt.pos.xz,secondary.xy)/max(secondary.z,.1) <
    distance(pt.pos.xz,primary.xy)/max(primary.z,.1))){column=secondary;}
  let hasBall=ball.w>0.;
  let birthBall=hasBall && hold.z==1. && ${dense?'(collect || incoming)':'(column.w<=0. || (seed&1u)==0u)'};
  if(loose){
    ${dense?'if((collect || incoming) && !birthBall){return;}':''}
    if(!birthBall && column.w<3.){return;}
    let centre=select(column.xy,ball.xz,birthBall);
    let reach=select(min(40.,column.z),min(37.,hold.x),birthBall);
    if(distance(centre,cam.xz)>112.+reach || reach<.1){return;}
    let r=f32(seed&65535u)/65536.;
    if(fract(r*139.7)>=U.rainAt.z){return;}
    var theta=f32(seed>>16u)*(6.283185/65536.);
    ${dense?`// Narrower currents draw material from arcs of the same terrain.
    if(incoming){theta=time*.85+1.570796*floor(theta*.63662)+.33*fract(theta*1.21);}`:''}
    let at=centre+vec2f(cos(theta),sin(theta))*reach*(.27+.56*sqrt(r));
    if(any(at<vec2f(0.)) || any(at>=vec2f(size)) || distance(at,cam.xz)>116.){return;}
    let uv=at/size;
    let sf=surface(at);
    let growth=textureSampleLevel(tB,sLin,uv,0.);
    let grass=textureSampleLevel(tGr,sLin,uv,0.).x;
    ${dense?`// Loose depths are metres. Airborne material is recorded in mm.
    let bed=textureSampleLevel(tLoose,sLin,uv,0.).xyz;
    let airborne=textureSampleLevel(tA,sLin,uv,0.).xyz*.001;
    let cover=bed+airborne;`:`let bed=textureSampleLevel(tM,sLin,uv,0.).xy;
    let airborne=textureSampleLevel(tA,sLin,uv,0.).xy;`}
    let pick=fract(r*47.71);
    // Wind takes petals, seeds and loose litter. Only gravity tears grass.
    var material=1.;
    ${dense?`// Sample the actual patch. Bare ground supplies grit, wind
    // brings up litter, and Gather can also lift blades and petals.
    let petals=clamp(1.55*growth.x*growth.y*(1.-clamp(growth.z,0.,1.)),0.,.63);
    if(cover.z>.0001){material=3.;}
    if(birthBall && grass>.02 && pick<min(.98,grass*1.65)){material=15.;}
    if(pick<petals){material=11.;}
    if(cover.x>.015 && cover.x>=cover.y && grass<.1){material=1.;}
    if(cover.y>.002 && cover.y>cover.x){material=2.;}
    if(sf.y>.06){material=select(14.,2.,textureSampleLevel(tV,sLin,uv,0.).z>.01);}`:`if(grass>.02 || growth.x>.01){
      material=select(3.,15.,birthBall && pick<.22);
      if(pick<min(.82,1.8*growth.x*growth.y)){material=11.;}
    }
    if(bed.y+airborne.y>.008 && bed.y+airborne.y>bed.x+airborne.x){material=2.;}
    if(sf.y>.06){material=14.;}`}
    let own0=fract(r*113.1);
    var tint=own0*.89;
    if(material==11.){
      let flower=round(textureLoad(tKind,vec2i(at/U.a.z),0).x*255.);
      tint=select(own0*.49,(min(flower,3.)+2.+own0*.98)/6.,flower>0.);
    }
    pt.kind=material+tint;
    ${dense?`let lift=select(.045+.10*pick,.22+.48*grass,material==11. || material==15.);
    pt.pos=vec3f(at.x,sf.x+lift,at.y);`:'pt.pos=vec3f(at.x,sf.x+.15+.63*pick,at.y);'}
    pt.vel=vec3f(0.,.8,0.);
    pt.life=${dense?'select(3.1+2.6*own0,1.35+.8*pick,incoming)':'3.1+2.6*own0'};
  }
  let q=pt.pos.xz;
  let off=q-column.xy;
  let R=max(.5,column.z);
  let vortex=column.w>1. && dot(off,off)<1.56*R*R;
  let prev=ball.xyz-travel.xyz;
  let offset=pt.pos-prev;
  let distance2=dot(offset,offset);
  let capture=hasBall && distance2<hold.x*hold.x && (hold.z!=2. || bound);
  if(!vortex && !capture){return;}
  let tp=timeAt(q);
  if(tp.y>.3 || tp.x<=0. || (U.extra[0].w>0. && distance(q,U.extra[0].xy)<U.extra[0].z)){return;}
  let tick=min(.1,dt*tp.x);
  let kind=i32(pt.kind);let own=fract(pt.kind);
  let dry=kind<=3 || kind==11 || kind==15;
  let mist=kind==8 || kind==9 || kind==10;
  let rand=pcg(i+71u);
  let h=f32(rand&65535u)/65536.; let j=f32(rand>>16u)/65536.;
  var axis=off;var radius=length(off);var goal=0.;
  var up=0.;var omega=0.;var rate=0.;var grip=0.;
  var stepCentre=vec3f(0.);
  var packed=false;
  ${dense?`// The packed centre has already been cleared above terrain
  // by ParticleBall. Only incoming or loose particles need a ground query.
  var base=ball.y-ball.w-.25;
  if(!bound || !capture || vortex){base=surface(q).x;}`:'let base=surface(q).x;'}
  if(capture && !(hold.z==2. && vortex)){
    let r=ball.w;
    let dist=sqrt(distance2);
    let proximity=1.-smoothstep(r*1.1,hold.x,dist);
    let drift=hold.z==2.;
    // Independent latitude and volume radius keep the poles populated.
    // Rotate about the moving centre even during a steered throw.
    let lat=grainLatitude(own);
    let reach=r*sqrt(.08+.92*j);
    goal=reach*sqrt(max(0.,1.-lat*lat));
    axis=offset.xz;radius=length(axis);
    stepCentre=travel.xyz;
    let lock=select(.4+.6*hold.y,1.,bound || hold.z==3.);
    grip=lock*(.35+.65*proximity);
    if(drift){
      let crumble=select(.2,.74,kind==1);
      if(hold.w<crumble*h){return;}
      grip=hold.w;
    }
    packed=!mist && dist<r*1.65;
    rate=(4.4+5.6*grip);
    up=(reach*lat-offset.y)*rate;
    omega=mix(1.35+.42*own,3.2,1.-proximity)*select(1.,.35,drift);
  }else{
    // Each grain climbs towards a different part of the widening column.
    // Tangential motion and the return to the wall are integrated separately.
    let H=clamp(2.15*R,10.,58.);
    let altitude=max(0.,pt.pos.y-base);
    let t=clamp(altitude/H,0.,1.);
    grip=smoothstep(1.,13.,column.w)*(1.-smoothstep(.82,1.25,radius/R))*(1.-smoothstep(.98,1.28,t));
    if(grip<.018){return;}
    goal=max(.18,R*(.165+.38*t)*(.62+.73*j));
    let speed=column.w*(.67+.37*own);
    omega=min(8.2,speed/max(.38,max(radius,goal)));
    up=clamp((H*(.06+.90*h)-altitude)*1.9,-.31*speed,.43*speed);
    rate=3.3;
  }
  // Use a tangent half-angle rotation. A full turn cannot inject energy
  // into the radial spring even at the 30 Hz simulation step.
  let dir=select(vec2f(1.,0.),axis/max(.001,radius),radius>.001);
  let angle=.5*omega*tick;
  let sn=2.*angle/(1.+angle*angle);
  let rotated=dir*(1.-angle*sn)+vec2f(-dir.y,dir.x)*sn;
  var limit=select(28.,46.,capture);
  ${dense?'if(incoming && hold.z==1. && !bound){limit=13.+5.*j;}':''}
  let r1=radius+clamp((goal-radius)*min(1.,rate*tick),-limit*tick,limit*tick);
  let horizontal=rotated*r1-axis;
  let delta=vec3f(horizontal.x,clamp(up,-24.,24.)*tick,horizontal.y)+stepCentre;
  let factor=select(grip,min(1.,grip*1.65),capture && hold.z!=2.);
  let shift=mix(pt.vel*tick,delta,factor);
  var pos=pt.pos+shift;
  if(any(pos.xz<vec2f(0.)) || any(pos.xz>=vec2f(size)) || distance(pos.xz,cam.xz)>120.){return;}
  pos.y=max(pos.y,base+.05);
  let v=(pos-pt.pos)/max(.00001,tick);
  // Existing debris ages more slowly while carried. Only the small reserve
  // is sustained. A long hold in a storm must not retain every raindrop.
  var life=select(pt.life,pt.life-16.,bound)-tick*select(1.,.67,dry && grip>.23);
  if(reserve && (dry || kind==14) && grip>.23 && ${dense?'!incoming && (bound || U.rainAt.z>.05)':'U.rainAt.z>.05'}){
    life=max(life,2.9+2.*own);
  }
  if(life<=0.){return;}
  ${dense?'atomicAdd(&census[0],1u);':''}
  pt.pos=pos;pt.life=select(life,16.+life,packed);pt.vel=v;
  pt.kind=-pt.kind;
`;
