// Loose material uses Keep's existing instance pool. Only a Gravity Throw
// can damage a wall. Neither a gust nor a portal arms rubble.
import { BALL_HELD, BALL_THROW, BALL_DRIFT } from './particle-ball.js';
import { EV,V_X1,V_Z1 } from './sword.js';
import { GRIP,SLICK,absorb,ground as bedContact,settleSpin,still } from './tumble.js';

const frozen=(m,x,z)=>{
  if(!m.ice)return false;
  const i=Math.floor(x/m.cell),j=Math.floor(z/m.cell);
  return i>=0&&j>=0&&i<m.n&&j<m.n&&m.ice[j*m.n+i]>.04;
};

const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const FREE=1, ASLEEP=2;
export const FALL=9.81;

// Staggered six-sided rims and off-centre ridges. One pole on each cap
// gives a high face and a sheared side without a flat polygon at the top.
export const CHIP_VERTICES=[
  [.98,-.43,-.04],[.57,-.66,.78],[-.43,-.31,.98],[-.95,-.74,.04],
  [-.51,-.52,-.86],[.41,-.79,-.74],
  [.72,.74,.46],[.04,.42,.94],[-.85,.61,.51],[-.74,.34,-.48],
  [-.12,.59,-.93],[.87,.31,-.53],
  [-.21,-1,.19],[.20,1,-.24],
];
export const CHIP_TRIANGLES=[];
for(let i=0;i<6;i++){
  const j=(i+1)%6;
  CHIP_TRIANGLES.push([i,i+6,j],[i+6,j+6,j],[i,j,12],[i+6,13,j+6]);
}
function shape(b){
  // Match chipCorner in the GPU program. The two poles stay at +/-1.
  const seed=b.tint%1,v=b.chip;
  for(let j=0;j<CHIP_VERTICES.length;j++){
    const p=CHIP_VERTICES[j];
    v[j*3]=p[0]*(.72+.34*((seed*2.47+j*.432)%1))*b.w*.5;
    v[j*3+1]=p[1]*(j>=12?1:.56+.60*((seed*4.74+j*.329)%1))*b.h*.5;
    v[j*3+2]=p[2]*(.74+.32*((seed*7.30+j*.784)%1))*b.d*.5;
  }
}
export function chipSupport(b){
  const x=2*(b.qx*b.qy+b.qz*b.qw),y=1-2*(b.qx*b.qx+b.qz*b.qz),z=2*(b.qy*b.qz-b.qx*b.qw);
  const v=b.chip;
  let low=0;
  for(let j=0;j<v.length;j+=3)low=Math.min(low,x*v[j]+y*v[j+1]+z*v[j+2]);
  return -low;
}

// Sweep one frame through a padded oriented house in its own local axes.
// The return value is the fraction of travel before first contact.
function sweep(p,dt,x,y,z,w,h,d,yaw,limit){
  const a=p.x-x,b=p.z-z,r=p.radius;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  let enter=0,exit=limit;
  for(let i=0;i<3;i++){
    const delta=i===0?a*c+b*s:i===1?p.y-y:b*c-a*s;
    const v=dt*(i===0?p.vx*c+p.vz*s:i===1?p.vy:p.vz*c-p.vx*s);
    const half=(i===0?w:i===1?h:d)*.5+r;
    if(Math.abs(v)<1e-7){if(Math.abs(delta)>half)return limit;continue;}
    const l=(-half-delta)/v,u=(half-delta)/v;
    enter=Math.max(enter,Math.min(l,u));exit=Math.min(exit,Math.max(l,u));
    if(enter>exit)return limit;
  }
  return enter;
}

export class Quarry {
  constructor(){
    this.event=new Float32Array(EV);
    this.plane=new Float32Array(4);
    this.news={kind:'gravity',harm:1,hurt:[null]};
    this.probeBody={};
    this.brushes=new Uint8Array(8);
    this.near=new Array(8).fill(null);this.nearby=0;
    this.air=new Float32Array(2);
    this.reset();
  }
  reset(){
    this.serial=this.hits=this.cool=this.captured=this.flying=this.cursor=0;
    this.active=this.thermal=this.splashDelay=this.splashHit=0;
    this.mode=this.sweeps=0;this.bed=this.cut=-1;this.probe=0;
    this.shot=this.ball=this.target=this.wall=null;
  }
  // Reserve room for a blade to split an intact tower. Reuse sleepers first,
  // then fall back to oldest non-bound/non-held/non-flying rock chips so heavy
  // destruction never stalls even while a Keep is standing.
  slot(k){
    const limit=k.blocks.length-(k.bound?14:0);
    if(k.n<limit)return k.blocks[k.n++];
    for(let i=0;i<k.n;i++){
      const b=k.blocks[(this.serial+i)%k.n];
      if(b.state===ASLEEP)return b;
    }
    for(let i=0;i<k.n;i++){
      const b=k.blocks[(this.serial+i)%k.n];
      if(b.state===FREE&&b.rock&&!b.held&&!b.flight&&!b.fresh)return b;
    }
  }
  // Translucent buoyant ice shards when frozen lakes, glaciers or iced walls shatter.
  blastIce(k,m,x,y,z,r,force,init,orient){
    if(!(r>0&&force>0&&Number.isFinite(x+y+z+r+force)))return 0;
    const power=Math.min(1.5,force),reach=Math.min(22,r);
    const n=clamp(Math.ceil(5+3.5*Math.sqrt(reach)*power),5,18);
    let made=0;
    for(let i=0;i<n;i++){
      const b=this.slot(k);if(!b)break;
      const a=this.serial++*2.39996323,s=Math.sin(a),c=Math.cos(a);
      const f=.62*Math.sqrt((i+.2)/n);
      const px=x+f*reach*s,pz=z+f*reach*c;
      const size=clamp(reach*(.16-.10*f)*(.45+.75*(1-(i*.618034%1))),.22,1.9);
      b.w=size;b.d=size*(.74+.26*Math.cos(a*1.9));b.h=clamp(size*.26,.11,.55);
      b.yaw=a;b.row=0;b.tint=Math.fround(4.5+.32*Math.cos(a*3.7));
      b.x=px;b.z=pz;b.y=y+.15;
      init(b);b.state=FREE;b.radius=.42*Math.cbrt(b.w*b.h*b.d);
      shape(b);b.rock=true;b.fresh=true;b.ice=1;
      b.delay=i===0?0:f*.12;
      orient(b,s,c,.25*Math.cos(a*2.3));
      const speed=(3.0+8.5*power)*(.85+.25*Math.sin(3.1*a))/(.8+b.radius*.38);
      b.vx=s*speed*(.45+f);b.vz=c*speed*(.45+f);
      b.vy=Math.min(9.5,speed*(.68-.3*f)+power*.7);
      b.spin=(2.2+2.4*Math.cos(2.4*a))/(.65+b.radius);
      made++;
    }
    if(made&&(!k.bound||made===k.n)){k.x=x;k.y=y;k.z=z;if(!k.age)k.age=1;}
    k.moving+=made;
    return made;
  }
  // Fit the intact upper face to a tangent of the pre-impact surface.
  blast(k,m,x,y,z,r,force,init,orient){
    if(!(r>0&&force>0&&Number.isFinite(x+y+z+r+force)))return 0;
    const alt=Math.max(0,y-m.solidAt(x,z)),u=Math.min(1,alt/r);
    const power=Math.min(1.5,force)*(1-u*u*(3-2*u));
    const reach=Math.min(25,r*Math.sqrt(1-u*u)),depth=reach*power*.38;
    if(depth<.2)return 0;
    const id=m.meta?.id,kind=id==='desert'?1:id==='snow'?2:id==='jungle'?3:0;
    const n=clamp(Math.ceil(4+5*Math.sqrt(reach)*power),4,28);
    let made=0;
    for(let i=0;i<n;i++){
      const b=this.slot(k);if(!b)break;
      const a=this.serial++*2.39996323,s=Math.sin(a),c=Math.cos(a);
      const f=.55*Math.sqrt((i+.28)/n),t=f*f;
      const px=x+f*reach*s,pz=z+f*reach*c,top=m.solidAt(px,pz);
      const cut=depth*(1-t)**2*(1-2.72*t);
      // A graded distribution: a handful of heavy plates from near
      // the core and many irregular, more mobile chips from the rim.
      const grade=1-(i*.618034%1),scale=.28+1.04*grade*grade;
      const size=clamp(reach*(.174-.13*f)*scale,.22,2.45);
      b.w=size;b.d=size*(.79+.21*Math.cos(a*1.77));
      b.h=clamp(.5*cut,.13,(.62+.23*Math.sin(a*2.13))*size);
      b.yaw=a;b.row=0;b.tint=Math.fround(2.5+kind+.37*Math.cos(a*3.7));
      init(b);b.state=FREE;b.radius=.45*Math.cbrt(b.w*b.h*b.d);
      shape(b);b.rock=true;b.fresh=true;
      b.delay=i===0?0:f*(.168+.025*Math.sin(1.43*a));
      const dx=m.solidAt(px-size,pz)-m.solidAt(px+size,pz);
      const dz=m.solidAt(px,pz-size)-m.solidAt(px,pz+size);
      const slope=Math.hypot(dx,dz);
      if(slope>1e-6){b.ux=dx/slope;b.uz=dz/slope;}
      b.pitch=Math.atan2(slope,2*size);orient(b,b.ux,b.uz,b.pitch);
      const inset=.5*b.h*Math.sin(b.pitch);
      b.x=px-inset*b.ux;b.z=pz-inset*b.uz;b.y=top-.5*b.h*Math.cos(b.pitch);
      b.ox=b.x;b.oy=b.y;b.oz=b.z;
      const speed=(2.6+7.7*power)*(.90+.17*Math.sin(3.57*a))/(.86+.43*b.radius);
      b.vx=s*speed*(.36+f);b.vz=c*speed*(.36+f);
      b.vy=Math.min(8.4,speed*(.74-.42*f)+power*.56);
      b.spin=(1.6+1.9*Math.cos(2.84*a))/(.75+b.radius);
      made++;
    }
    if(made&&(!k.bound||made===k.n)){k.x=x;k.y=y;k.z=z;if(!k.age)k.age=1;}
    k.moving+=made;
    return made;
  }
  prepare(k,dt,pw,map,folk){
    this.sweeps=0;this.cool=Math.max(0,this.cool-dt);
    this.splashHit=0;this.splashDelay=Math.max(0,this.splashDelay-dt);
    this.active=0;
    const field=pw?.b;
    if(field)for(let j=0;j<96;j+=12){
      const kind=field[j+3];
      if(field[j+2]<=0||kind===0)continue;
      if(kind===1&&j&&pw.pulses?.[j/12-1]?.tag==='throwWind')continue;
      if(kind<=7||kind===15)this.brushes[this.active++]=j;
    }
    const a=this.ball=pw?.particleBall?.data;
    const old=this.mode;
    this.mode=a?.[3]>0?a[6]:0;
    this.launch=this.mode===BALL_THROW&&old!==BALL_THROW;
    this.shot=null;
    if(this.mode===BALL_THROW&&pw.pulses)for(let j=0;j<pw.pulses.length;j++){
      const p=pw.pulses[j];if(p.t>0&&p.tag==='throw'){this.shot=p;break;}
    }
    if(this.mode){
      this.sin=Math.sin(a[11]*1.32);this.cos=Math.cos(a[11]*1.32);
    }
    const bed=map.terrainVersion??map.version,sw=pw?.sword;
    // A coarse live snow or sand readback has no revision. Stagger a
    // small sample of those supports, checking all on explicit edits.
    const changed=this.bed!==bed||this.cut!==sw?.gen||this.cap!==k.cap;
    this.bed=bed;this.cut=sw?.gen;this.cap=k.cap;
    const count=changed?k.n:map.live||pw?.waterAt?Math.min(6,k.n):0;
    for(let j=0;j<count;j++){
      const b=k.blocks[(this.probe+j)%k.n];
      if(b.state!==ASLEEP)continue;
      const soil=map.solidAt(b.x,b.z);
      let floor=sw?.count?sw.floorAt(b.x,b.z,soil,false):soil;
      if(k.bound&&(b.x-k.x)**2+(b.z-k.z)**2<8.6&&b.y>=k.cap-.22)floor=Math.max(floor,k.cap);
      let floating=false;
      if(b.afloat&&pw?.windAt){
        const air=pw.windAt(b.x,b.z,this.air)||this.air;
        floating=air[0]*air[0]+air[1]*air[1]>2.25;
      }
      if(floating||Math.abs(floor-b.bed)>.06||(b.tint>=6&&pw?.waterAt&&Math.abs(pw.waterAt(b.x,b.z)-b.depth)>.04)){
        b.state=FREE;b.rest=0;k.moving++;
      }
    }
    this.probe=(this.probe+count)%k.n;
    // What a piece leaned on may have been lifted, cut or recycled.
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
    for(let i=0;i<k.n;i++){
      const b=k.blocks[i];
      if(b.state===FREE){
        x0=Math.min(x0,b.x);x1=Math.max(x1,b.x);z0=Math.min(z0,b.z);z1=Math.max(z1,b.z);
      }
      if(b.state!==ASLEEP||b.on<0)continue;
      const a=k.blocks[b.on];
      const gone=b.on>=k.n||(a.state!==ASLEEP&&a.state!==0);
      const d=gone?0:Math.sqrt((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2);
      if(!b.od&&!gone)b.od=d;
      else if(gone||Math.abs(d-b.od)>.09){b.state=FREE;b.rest=b.late=b.od=0;b.on=-1;k.moving++;}
    }
    this.nearby=0;
    const houses=folk?.houses;
    if(houses&&x1>=x0)for(let i=0;i<houses.length&&this.nearby<8;i++){
      const h=houses[i],r=(h.reach||h.rad||h.w+h.d)+6;
      if(h.x>x0-r&&h.x<x1+r&&h.z>z0-r&&h.z<z1+r)this.near[this.nearby++]=h;
    }
    if(changed&&k.bound){
      let supported=0,feet=0;
      for(let i=0;i<k.n;i++){
        const b=k.blocks[i];
        if(b.state!==0||b.row!==0)continue;
        feet++;
        if(map.solidAt(b.x,b.z)>=b.y-.5*b.h-.26)supported++;
      }
      // The upper masonry cannot stay suspended when an excavation
      // removes most of the ring of load-bearing foundation stones.
      if(feet>0&&supported*2<feet)k.breakAt(k.x,k.y,k.z,3);
    }
  }
  // Sample the existing brush slots, including secondary gusts, fields
  // and travelling rings. No new force is written to the world or caster.
  forces(b,pw,dt){
    const air=1/(.68+.94*b.radius),field=pw?.b;
    let wake=false;
    b.sliding=false;
    b.ice=Math.max(0,b.ice-dt*.12);
    b.heat=Math.max(0,b.heat-dt*.35);
    for(let i=0;i<this.active;i++){
      const j=this.brushes[i],r=field[j+2],x=field[j]-b.x,z=field[j+1]-b.z;
      const rr=x*x+z*z;if(rr>=r*r)continue;
      const kind=field[j+3],mode=field[j+7],s=field[j+6];
      const d=Math.sqrt(rr),u=Math.max(0,2*d/r-1),f=1-u*u*(3-2*u);
      const dx=field[j+4],dz=field[j+5],k=f*dt;
      if(kind===1){
        const speed=s*f*air*(1-.93*b.ice);
        if(speed<3)continue;
        const grip=Math.min(1,dt*4.8*air*f);
        if(mode===1){
          // A continuous eye, rotating skirt and soft ceiling rather
          // than a constant upward impulse that ejects every fragment.
          const eye=clamp(.31*r,.8,12),v=Math.min(20,speed*.46);
          const inward=clamp(2.5*(d-eye)+v*v/(5*Math.max(eye,d)),-v*.7,v);
          const nx=d>.01?x/d:b.gx,nz=d>.01?z/d:b.gz;
          b.vx+=(nx*inward+nz*v-b.vx)*grip;
          b.vz+=(nz*inward-nx*v-b.vz)*grip;
          const head=field[j+10]+Math.min(19,speed*.38)*(1+.45*b.gy);
          b.vy+=(clamp((head-b.y)*1.8,-8,14)-b.vy)*grip+dt*Math.min(FALL,speed*.88);
          b.spin+=(v*.35-b.spin)*grip;
        }else{
          b.vx+=(dx*speed*.63-b.vx)*grip;b.vz+=(dz*speed*.63-b.vz)*grip;
          b.vy+=Math.max(0,speed-25)*dt*.72;
          b.spin+=k*speed*b.gz*.4;
        }
        wake=true;
      }else if(kind===4){
        if(mode===2){
          if(this.mode!==0)continue;
          const pull=k*Math.min(38,s);
          b.vx+=x*pull*.34;b.vz+=z*pull*.34;
          b.vy+=pull*(1+clamp((field[j+10]+3-b.y)*.32,-2,2));
        }else if(mode===3){
          b.vx+=dx*k;b.vz+=dz*k;b.vy-=15*s*k*field[j+11];
        }else b.vy+=(mode===0?FALL:-FALL)*s*k;
        wake=true;
      }else if(kind===2||kind===6){
        if(kind===2&&mode===3){b.heat=0;continue;}
        const heat=Math.min(1.9,kind===6?5*s:s/360)*k;
        // Thermal shock: blasting frozen stone/ice with sudden fire or lightning
        // triggers a violent brittle fracture burst!
        if(b.ice>.25&&heat>.05){
          const shock=Math.min(14,(4+7*b.ice)*air);
          b.vx+=(b.gx||.5)*shock;b.vz+=(b.gz||-.5)*shock;b.vy+=shock*.65;
          b.spin+=5*b.gx;b.ice=0;b.glow=Math.max(b.glow,.75);wake=true;
        }else{
          b.ice=Math.max(0,b.ice-heat*3);
        }
        b.heat=Math.min(1,b.heat+heat);
        if(kind===6){
          const blast=k*220*air/Math.max(1,d);
          b.vx-=x*blast;b.vz-=z*blast;b.vy+=blast*1.26;wake=true;
        }
      }else if(kind===5){
        b.ice=Math.min(1,b.ice+k*(1.15+2.3*mode));
        b.heat=Math.max(0,b.heat-5*k);
      }else if(kind===3||kind===7){
        b.heat=Math.max(0,b.heat-4*k);
        if(kind===3&&(dx||dz)){
          const push=k*air*2.7;
          b.vx+=dx*push;b.vz+=dz*push;wake=true;
        }
      }else if(kind===15){
        const band=1-Math.abs(d-mode)/Math.max(1.5,.11*r);
        if(band<=0)continue;
        const blast=k*band*s*air*98/Math.max(1,d);
        b.vx-=x*blast;b.vz-=z*blast;b.vy+=blast*d*.42;wake=true;
      }
    }
    const hole=pw?.hole;
    if(hole?.on&&hole.reach>0){
      const x=hole.x-b.x,z=hole.z-b.z,d=Math.sqrt(x*x+z*z);
      if(d<hole.reach){
        const pull=dt*115*hole.pull*(1-d/hole.reach)/Math.max(2,d);
        b.vx+=(x+.38*z)*pull;b.vz+=(z-.38*x)*pull;
        b.vy+=pull*clamp(hole.y-b.y,-5,5);wake=true;
      }
    }
    if(b.ice>0){
      const drag=1/(1+32*b.ice*dt);
      b.vx*=drag;b.vz*=drag;b.vy*=drag;b.spin*=drag;
    }
    if(b.heat>0)b.glow=Math.max(b.glow,b.heat*.72);
    if(b.ice>0||b.heat>0||b.glow>0)this.thermal++;
    if(wake){b.state=FREE;b.rest=0;b.sliding=true;}
  }
  water(b,pw,ground,dt,oldBottom){
    const h=b.depth=pw?.waterAt?.(b.x,b.z)||0;
    b.afloat=false;
    if(h<.025)return;
    const wet=clamp((ground+h+b.ey-b.y)/(2*b.ey),0,1);
    if(!wet)return;
    if(this.splashDelay===0&&oldBottom>=ground+h&&b.vy<-3){
      const size=Math.min(1.9,.24+1.42*b.radius);
      if(!this.splashHit||-b.vy*size>this.splashHit*this.splashSize){
        this.splashHit=-b.vy;this.splashSize=size;
        this.splashX=b.x;this.splashZ=b.z;
      }
    }
    // Timber and ice shards displace enough water to float. Mineral fragments
    // and masonry slow beneath the surface and come to rest on the bed.
    const buoyant=b.tint>=6||b.ice>.45,drag=1/(1+dt*wet*(buoyant?7:4));
    b.vy+=FALL*wet*dt*(buoyant?1.82:.38);
    b.vx*=drag;b.vy*=drag;b.vz*=drag;b.spin*=drag;
    // Exposed floating timber/ice follows a small share of the wind at the surface.
    // Use the same damping as the water so the terminal drift is stable.
    let drifting=false;
    if(buoyant&&wet<1&&pw?.windAt){
      const air=pw.windAt(b.x,b.z,this.air)||this.air;
      const exposed=(1-wet)*(b.tint>=6?1-b.ice:.85),gain=.16*exposed*(1-drag);
      b.vx+=clamp(air[0],-22,22)*gain;b.vz+=clamp(air[1],-22,22)*gain;
      drifting=exposed>.15&&air[0]*air[0]+air[1]*air[1]>2.25;
    }
    b.afloat=buoyant&&!drifting&&Math.abs(wet-.55)<.08&&Math.abs(b.vy)<.12;
    b.heat=Math.max(0,b.heat-4*dt*wet);
    if(wet>.5)b.flight=0;
  }
  // Corners meet the tangent of the bed. Cut faces and the tower's own
  // top are level. A grade past the grip lets the stone slide on down.
  land(b,map,dt,k){
    const rebound=b.depth>.08 ? .05 : b.tint>=4&&b.tint<5 ? .09 : b.tint>=6 ? .15 : .24;
    if(b.heat>.55&&b.depth<.05&&b.vy<-2.4&&k?.onHotLand){
      k.onHotLand(b.x,b.z,b.heat);
      b.heat*=.55;
    }
    const height=b.floor-b.ey;
    if(Math.abs(height-b.bed)<.05){
      const h=Math.max(.34,b.radius);
      b.sx=clamp((map.solidAt(b.x+h,b.z)-map.solidAt(b.x-h,b.z))/(2*h),-1.3,1.3);
      b.sz=clamp((map.solidAt(b.x,b.z+h)-map.solidAt(b.x,b.z-h))/(2*h),-1.3,1.3);
    }else b.sx=b.sz=0;
    absorb(b);
    // Ice underfoot, a gust or a frozen face all let it skate.
    const slick=b.sliding||b.ice>.3||frozen(map,b.x,b.z);
    const on=bedContact(b,height,b.sx,b.sz,dt,slick?SLICK:GRIP,rebound);
    b.floor=height+b.ey;
    return on;
  }
  // Settled means still in both senses. A piece wedged between moving
  // neighbours gets a few seconds, then it is allowed to lock.
  calm(b,dt){
    const held=b.support||b.afloat;
    if(held){
      const drag=Math.pow(b.on>=0?.86:b.afloat?.94:.992,dt*60);
      b.vx*=drag;b.vz*=drag;
      const v=b.vx*b.vx+b.vz*b.vz+b.vy*b.vy*.4,w=(b.wx*b.wx+b.wy*b.wy+b.wz*b.wz)*b.radius*b.radius;
      if(!b.sliding&&v+w<.05)b.rest+=dt;
      else b.rest=Math.max(0,b.rest-dt);
      b.late=v+w<.2&&!b.sliding?b.late+dt:0;
    }else if(b.vy<-1)b.rest=b.late=0;
    settleSpin(b);
    if(b.rest<=.16&&b.late<=2.6)return;
    b.state=ASLEEP;b.vx=b.vy=b.vz=0;still(b);
    b.rest=b.late=0;
    if(!b.heat)b.glow=0;
  }
  // Masonry and houses stop loose pieces too. Only an outside face
  // counts, so debris born inside a breaking wall is never flung out.
  walls(k,b,dt,folk){
    const r=b.radius*.8;
    if(k.bound&&b.y<k.cap-.22&&b.y>k.y-2){
      const x=b.x-k.x,z=b.z-k.z,d=Math.sqrt(x*x+z*z)||1e-6;
      const ox=x-b.vx*dt,oz=z-b.vz*dt,was=Math.sqrt(ox*ox+oz*oz);
      const out=was>2.42,limit=out?2.80+r:2.04-r;
      if(out?d<limit:d>limit){
        const s=out?1:-1,nx=s*x/d,nz=s*z/d,v=nx*b.vx+nz*b.vz;
        b.x=k.x+limit*x/d;b.z=k.z+limit*z/d;
        if(v<0){b.vx-=1.26*v*nx;b.vz-=1.26*v*nz;b.spin-=v*.6;}
      }
    }
    const houses=this.near;
    for(let i=0;i<this.nearby;i++){
      const h=houses[i];if(h.cut||h.damage>=.7||b.y>h.y+h.hh+r||b.y<h.y-1)continue;
      const c=Math.cos(h.yaw||0),s=Math.sin(h.yaw||0),x=b.x-h.x,z=b.z-h.z;
      const u=x*c+z*s,v=z*c-x*s,U=h.w*.5+r,V=h.d*.5+r;
      if(Math.abs(u)>=U||Math.abs(v)>=V)continue;
      const du=b.vx*c+b.vz*s,dv=b.vz*c-b.vx*s,u0=u-du*dt,v0=v-dv*dt;
      const side=Math.abs(u0)>=U-.02,front=Math.abs(v0)>=V-.02;
      if(!side&&!front)continue;
      let fu=u,fv=v,gu=du,gv=dv;
      if(side){fu=Math.sign(u0)*U;if(du*u0<0)gu=-.26*du;}
      else{fv=Math.sign(v0)*V;if(dv*v0<0)gv=-.26*dv;}
      b.x=h.x+fu*c-fv*s;b.z=h.z+fu*s+fv*c;
      b.vx=gu*c-gv*s;b.vz=gu*s+gv*c;
      b.spin+=.4*(Math.abs(du-gu)+Math.abs(dv-gv));
    }
  }
  // Feet and a low pass in flight scatter what is small enough to move.
  kick(k,player){
    const speed=Math.hypot(player.vx||0,player.vz||0);
    if(!(speed>.6))return;
    for(let i=0;i<k.n;i++){
      const b=k.blocks[i];
      if((b.state!==FREE&&b.state!==ASLEEP)||b.held||b.flight||b.delay>0)continue;
      const x=b.x-player.x,z=b.z-player.z,r=.34+b.radius;
      if(x*x+z*z>r*r||b.y+b.ey<player.y-.1||b.y-b.ey>player.y+1.7)continue;
      const go=speed*1.25/(1+4*b.mass),along=(b.vx*player.vx+b.vz*player.vz)/speed;
      if(along>=go||go<.35)continue;
      const d=Math.sqrt(x*x+z*z)||1,add=go-Math.max(0,along);
      b.vx+=add*(.75*player.vx/speed+.45*x/d);b.vz+=add*(.75*player.vz/speed+.45*z/d);
      b.vy=Math.max(b.vy,Math.min(3.2,.28*add));b.spin+=add*b.gx*2;
      b.state=FREE;b.rest=b.late=0;k.moving++;
    }
  }
  carry(b,dt){
    const a=this.ball,mode=this.mode;
    if(mode===BALL_HELD||this.launch){
      const dx=a[0]-b.x,dy=a[1]-b.y,dz=a[2]-b.z;
      const reach=this.launch?a[3]*2.6:a[4];
      if(!b.held&&dx*dx+dy*dy+dz*dz<reach*reach){
        b.held=1;b.state=FREE;b.flight=b.rest=0;
      }
    }
    if(b.held){
      if(mode===BALL_HELD||mode===BALL_DRIFT&&a[11]<.32+.63*(b.gy+1)){
        const drift=mode===BALL_DRIFT;
        const radius=a[3]*(drift ? .92+a[11]*.48 : .86);
        const x=a[0]+radius*(b.gx*this.cos-b.gz*this.sin)-b.x;
        const y=a[1]+radius*b.gy-b.y;
        const z=a[2]+radius*(b.gz*this.cos+b.gx*this.sin)-b.z;
        const speed=Math.min(drift?4:12,56/Math.max(.1,Math.sqrt(x*x+y*y+z*z)));
        const follow=1-Math.exp(-dt*22/(.78+.41*b.radius));
        b.vx+=(x*speed-b.vx)*follow;b.vy+=(y*speed-b.vy)*follow;b.vz+=(z*speed-b.vz)*follow;
        b.spin+=(.76+1.2*b.gy-b.spin)*follow;
        return;
      }
      b.held=0;
      if(mode===BALL_THROW&&this.shot){
        b.flight=3.6;
        b.vy=(this.shot.vy??1)+b.gy;
        b.vx=this.shot.vx+2*b.gx;b.vz=this.shot.vz+2*b.gz;
        b.spin+=3*b.gx;
      }else{
        // Release with the bundle's motion. No fresh upward launch or
        // radial burst, even if a new cast interrupted the drift early.
        const speed2=b.vx*b.vx+b.vy*b.vy+b.vz*b.vz;
        const drag=.83/Math.sqrt(1+speed2/64);
        b.vx*=drag;b.vz*=drag;b.vy*=drag;
      }
    }
    if(b.flight>0){
      b.flight=Math.max(0,b.flight-dt);
      if(this.shot){
        const steer=dt*5;
        b.vx+=(this.shot.vx-b.vx)*steer;b.vz+=(this.shot.vz-b.vz)*steer;
      }
    }
  }
  // Full segment for a launched particle mass, short substep for a slab.
  sweep(k,b,dt,folk){
    let t=1,wall=null;
    const reach=b.radius+dt*(Math.abs(b.vx)+Math.abs(b.vz));
    if(k.bound&&Math.abs(b.x-k.x)<reach+4&&Math.abs(b.z-k.z)<reach+4){
      // Cracks and missing battlements remain holes after a cut.
      for(let i=0;i<k.n;i++){
        const p=k.blocks[i];if(p.state!==0)continue;
        const d=sweep(b,dt,p.x,p.y,p.z,p.w,p.h,p.d,-p.yaw,t);
        if(d<t){t=d;wall=k;}
      }
    }
    const houses=folk?.houses;
    if(houses)for(let i=0;i<houses.length;i++){
      const h=houses[i];if(h.cut||h.damage>=.7)continue;
      const dx=b.x-h.x,dz=b.z-h.z,r=(h.reach||h.rad||h.w+h.d)+reach;
      if(dx*dx+dz*dz>r*r)continue;
      const height=h.hh+2;
      const d=sweep(b,dt,h.x,h.y+height*.5,h.z,h.w,height,h.d,h.yaw||0,t);
      if(d<t){t=d;wall=h;}
    }
    this.wall=wall;
    return t;
  }
  hitStructure(k,x,y,z,dx,dy,dz,radius,folk){
    const b=this.probeBody;
    b.x=x;b.y=y;b.z=z;b.vx=dx;b.vy=dy;b.vz=dz;b.radius=radius;
    return this.sweep(k,b,1,folk);
  }
  hitByMass(k,x,y,z,radius,force,folk){
    if(!(radius>0&&force>0&&Number.isFinite(x+y+z+radius+force)))return 0;
    const b=this.probeBody;
    b.x=x;b.y=y;b.z=z;b.radius=radius+.02;
    b.vx=b.vy=b.vz=0;
    // Re-query at impact, not the previous frame's target. The original
    // first contact may already have collapsed or the map may have shifted.
    let count=k.breakAt(x,y,z,radius+.42);
    const houses=folk?.houses;
    if(houses)for(let i=0;i<houses.length;i++){
      const h=houses[i];if(h.cut||h.damage>=.7)continue;
      const height=h.hh+2;
      if(sweep(b,0,h.x,h.y+height*.5,h.z,h.w,height,h.d,h.yaw||0,1)===1)continue;
      this.breach(k,h,x,y,z,h.x-x,h.z-z,Math.min(1,force),folk);
      count++;
    }
    if(count){this.cool=.15;this.hits++;}
    return count;
  }
  // Only a small rotating subset of a just-thrown bundle needs a sweep.
  // One damaging contact per cooldown avoids recutting a building every
  // time another pebble reaches the same impact plane.
  strike(k,b,dt,folk){
    if(this.cool>0||this.sweeps>=12)return;
    this.sweeps++;
    const t=this.sweep(k,b,dt,folk);if(t===1)return;
    this.cool=.15;this.hits++;
    const energy=clamp((b.vx*b.vx+b.vy*b.vy+b.vz*b.vz)*b.radius*.002,.17,1);
    this.target=this.wall;this.vx=b.vx;this.vz=b.vz;
    k.impact=energy;k.ix=b.x+b.vx*t*dt;k.iy=b.y+b.vy*t*dt;k.iz=b.z+b.vz*t*dt;
    b.flight=0;b.vx*=-.17;b.vz*=-.17;b.vy=2+energy;b.spin*=-.5;
  }
  // Avoid changing the size or bond state of the pool during a contact solve.
  resolve(k,folk){
    if(this.target===k)k.breakAt(k.ix,k.iy,k.iz,1.3+2.3*k.impact);
    else this.breach(k,this.target,k.ix,k.iy,k.iz,this.vx,this.vz,k.impact,folk);
    this.target=null;
  }
  breach(k,h,x,y,z,vx,vz,energy,folk){
    const seam=h.y+clamp(y-h.y,.38,h.hh*.9);
    h.damage=Math.min(1,h.damage+energy*1.38);
    if(h.damage>=.7){
      // Reuse the real, textured building halves. A local impact must
      // not create a terrain sword record or hit unrelated bystanders.
      const cut=folk._cut;
      if(cut?._cutHouse){
        this.event[V_X1]=vx;this.event[V_Z1]=vz;
        this.plane[1]=1;this.plane[3]=-seam;
        const n=cut.hurt.length;
        cut._cutHouse(h,this.plane,this.event,0);cut.hurt.length=n;
      }else h.damage=1;
      k.splinters(h,seam);
    }
    this.news.x=x;this.news.z=z;this.news.r=h.rad;this.news.hurt[0]=h;
    folk.happened?.(this.news);this.news.hurt[0]=null;
  }
}
