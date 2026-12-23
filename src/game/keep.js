// A tower stays bonded in sections until they hit terrain. The same fixed
// instance pool supplies rotating masonry, village timbers and fragments.
import { EV, E_CUT, E_THING, V_TYPE, V_DELAY, V_FLAGS, F_PENDING, eventHits, eventPlane } from './sword.js';
import { wildPhysics } from '../core/mobile.js';
import { Quarry,chipSupport,CHIP_VERTICES,FALL } from './quarry.js';
import { clearance,lean,turn,upright } from './tumble.js';
export const MAX_STONES = wildPhysics ? 208 : 176;
const N = 14, R = 2.42, H = 0.84, TAU = 2*Math.PI;
const FIXED=0, FREE=1, ASLEEP=2, BONDED=3;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
// Tilt about the horizontal axle perpendicular to travel, after the
// brick's original yaw. The same rotation gives its vertical half extent.
function orient(b,ux,uz,angle){
  const s=Math.sin(.5*angle),c=Math.cos(.5*angle),u=Math.sin(.5*b.yaw),v=Math.cos(.5*b.yaw);
  b.qx=s*(uz*v+ux*u);b.qy=c*u;b.qz=s*(uz*u-ux*v);b.qw=c*v;
  if(b.rock){b.ey=chipSupport(b);return;}
  const rx=Math.abs(ux*(v*v-u*u)-uz*2*u*v),rz=Math.abs(ux*2*u*v+uz*(v*v-u*u));
  b.ey=.5*(Math.abs(c*c-s*s)*b.h+Math.abs(2*s*c)*(rx*b.w+rz*b.d));
}
function init(b){
  b.vx=b.vy=b.vz=b.spin=b.pitch=b.rest=b.glow=0;
  b.qvx=b.qvy=b.qvz=0;
  b.ox=b.x;b.oy=b.y;b.oz=b.z;
  b.pgen=0;b.ps0=NaN;b.ps1=NaN;
  b.held=b.flight=b.ice=b.heat=b.depth=b.delay=0;
  b.sliding=b.afloat=b.rock=b.fresh=false;
  b.wx=b.wy=b.wz=b.spun=b.sx=b.sz=0;b.on=-1;b.od=b.late=b.prop=0;
  // Oak weighs about a third of the same volume of stone.
  b.mass=Math.max(.004,b.w*b.h*b.d*(b.tint>=6?.35:1));
  b.state=FIXED;b.ux=1;b.uz=0;b.radius=Math.min(.56,Math.max(.16,.43*Math.min(b.w,b.h+b.d*.22)));
  orient(b,1,0,0);
}
export class Keep {
  constructor() {
    this.quarry=wildPhysics?new Quarry():null;
    this.blocks = Array.from({length: MAX_STONES}, (_,i) => {
      // Low-discrepancy volume samples keep a packed bundle from
      // collapsing to a point without solving hundreds of inner pairs.
      const u=(i+1)*.754877666%1*2-1,d=Math.cbrt((i+1)*.569840296%1);
      const r=d*Math.sqrt(1-u*u);
      return {gx:r*Math.sin(i*2.39996),gy:d*u,gz:r*Math.cos(i*2.39996),
        chip:this.quarry?new Float32Array(3*CHIP_VERTICES.length):null};
    });
    this.sections=Array.from({length:5},()=>({}));
    this.head=new Int16Array(32*32);
    this.next=new Int16Array(MAX_STONES);
    this.plane=new Float32Array(4);
    this.reset();
  }
  reset() {
    this.n=this.bound=this.age=this.moving=this.courses=this.impact=this.queued=0;
    this.quarry?.reset();
    this.cap=0;
    for(const g of this.sections)g.n=0;
  }
  fractureGround(map,x,y,z,r,force=1){
    return this.quarry?.blast(this,map,x,y,z,r,force,init,orient)??0;
  }
  fractureIce(map,x,y,z,r,force=1){
    return this.quarry?.blastIce(this,map,x,y,z,r,force,init,orient)??0;
  }
  fenceSplinters(ax,az,bx,bz,y,dirX=0,dirZ=0){
    if(!this.quarry)return 0;
    const mx=.5*(ax+bx),mz=.5*(az+bz),yaw=Math.atan2(bz-az,bx-ax);
    if(!this.n){this.x=mx;this.y=y;this.z=mz;this.age=1;}
    let made=0;
    for(let i=0;i<3;i++){
      const b=this.quarry.slot(this);if(!b)break;
      const t=(i+.5)/3;
      b.x=ax+(bx-ax)*t;b.z=az+(bz-az)*t;b.y=y+.45+.2*i;
      b.yaw=-yaw+(i-1)*.25;b.row=0;
      b.w=.95+.35*(i%2);b.h=.13;b.d=.14;
      b.tint=6.5+.24*Math.sin(i*4.3);
      init(b);b.state=FREE;b.rock=false;b.glow=.12;
      const a=i*2.1+yaw;
      b.vx=dirX*4+Math.cos(a)*2.6;b.vz=dirZ*4+Math.sin(a)*2.6;
      b.vy=2.2+1.4*(i%2);b.spin=3.2*(i-1||1);
      this.moving++;made++;
    }
    return made;
  }
  hitStructure(x,y,z,dx,dy,dz,radius,folk){
    return this.quarry?.hitStructure(this,x,y,z,dx,dy,dz,radius,folk)??1;
  }
  hitByMass(x,y,z,radius,force,folk){
    return this.quarry?.hitByMass(this,x,y,z,radius,force,folk)??0;
  }
  raise(map,x,z,angle) {
    this.reset(); this.x=x; this.z=z; this.y=map.solidAt(x,z); this.courses=12;this.cap=this.y+12*H;
    for(let j=0;j<12;j++){
      const band=j===0||j===8||j===10;
      for(let i=0;i<N;i++) {
        if(j===11 && i%2)continue;
        if((j===5||j===6||j===9) && (i===0||i===7))continue;
        const a=angle + (i+(j%2 && j<10?.5:0))*TAU/N;
        const b=this.blocks[this.n++];
        b.x=x+Math.sin(a)*R; b.z=z+Math.cos(a)*R;
        b.y=this.y+(j+.5)*H; b.row=j; b.yaw=a; b.pitch=0;
        b.column=i;
        b.w=band?1.25:1.11; b.h=H-.024; b.d=band?1.04:.68;
        b.tint=band?-.15:.72+.26*(.5+.5*Math.sin(i*23.5+j*74.3));
        if(j===0) { const foot=Math.min(this.y,map.solidAt(b.x,b.z))-.24; b.h+=this.y-foot; b.y-=(this.y-foot)*.5; }
        init(b);
      }
    }
    this.bound=this.n;
  }
  shift(dx,dz) {
    if(!this.n)return;
    this.x-=dx;this.z-=dz;
    for(let i=0;i<this.n;i++){const b=this.blocks[i];b.x-=dx;b.z-=dz;if(b.ox!==undefined){b.ox-=dx;b.oz-=dz;}}
    for(const g of this.sections)if(g.n){g.x-=dx;g.z-=dz;}
  }
  // Test the original masonry cylinder, not the surrounding air.
  ray(cam,limit) {
    if(!this.bound)return 0;
    const x=cam.x-this.x,z=cam.z-this.z,a=cam.dx**2+cam.dz**2;
    const h=x*cam.dx+z*cam.dz,d=h*h-a*(x*x+z*z-8.41);
    if(d<0)return 0;
    if(a<.00001){
      const t=(this.cap-cam.y)/cam.dy;
      return x*x+z*z<8.41&&t>.2&&t<=limit?t:0;
    }
    const near=Math.max(.2,(-h-Math.sqrt(d))/a),far=Math.min(limit,(-h+Math.sqrt(d))/a);
    const top=this.cap;
    const t=cam.dy<0?Math.max(near,(top-cam.y)/cam.dy):near;
    const y=cam.y+t*cam.dy;
    return t<=far&&y>=this.y-.35&&y<=top+.01?t:0;
  }
  // One rigid section, tracked by its centre and a single tipping axis.
  _section(ux,uz,speed,up,spin,wait=0){
    for(const g of this.sections)if(!g.n){
      const len=Math.hypot(ux,uz);
      g.ux=len>.0001?ux/len:1;g.uz=len>.0001?uz/len:0;g.speed=speed;g.vy=up;g.spin=spin;
      g.t=-wait;g.x=g.y=g.z=g.angle=0;g.hinge=false;
      return g;
    }
    return null;
  }
  _bind(b,g){
    b.state=BONDED;b.g=g;g.n++;g.x+=b.x;g.y+=b.y;g.z+=b.z;
    b.ux=g.ux;b.uz=g.uz;
  }
  _centre(g){
    if(!g?.n)return;
    g.x/=g.n;g.y/=g.n;g.z/=g.n;
    for(let i=0;i<this.n;i++){
      const b=this.blocks[i];
      if(b.state!==BONDED||b.g!==g)continue;
      b.rx=b.x-g.x;b.ry=b.y-g.y;b.rz=b.z-g.z;
    }
  }
  _release(g,impact){
    if(impact>this.impact){
      this.impact=impact;this.ix=g.x;this.iy=g.y;this.iz=g.z;
    }
    for(let i=0;i<this.n;i++){
      const b=this.blocks[i];
      if(b.state!==BONDED||b.g!==g)continue;
      const outward=.46+.35*Math.sin(i*1.7);
      b.state=FREE;b.g=null;b.rest=0;
      // Retain the section's linear and angular momentum at the seam.
      b.vx+=outward*(b.x-g.x);b.vz+=outward*(b.z-g.z);
      b.vy=Math.max(b.vy*.56,-8)+.75+.53*Math.sin(i*2.8);
      b.spin=g.spin+2*Math.sin(i*4.1);
    }
    g.n=0;
  }
  // A blade passes through a course at the exact contact height. A brick
  // crossed by the plane becomes a lower and upper solid with matching faces.
  _split(b,y){
    const bot=b.y-b.h*.5,top=b.y+b.h*.5;
    if(bot>=y-.055||top<=y+.055||this.n===MAX_STONES)return b;
    const upper=this.blocks[this.n++];
    upper.row=b.row;upper.column=b.column;upper.yaw=b.yaw;upper.tint=b.tint;
    upper.w=b.w;upper.d=b.d;upper.h=top-y;
    upper.x=b.x;upper.z=b.z;upper.y=(top+y)*.5;
    init(upper);this.bound++;
    b.h=y-bot;b.y=(bot+y)*.5;
    init(b);b.glow=1;
    return upper;
  }
  breakAt(x,y,z,r,blade=false,ux=1,uz=0,wait=0){
    if(!this.n)return 0;
    const hit=this.bound&&Math.hypot(this.x-x,this.z-z)<=r+2.9&&y<this.cap+r&&y>=this.y-r;
    let count=0;
    const end=this.n;
    // A second impact can break a moving section before it lands.
    for(let i=0;i<end;i++){
      const b=this.blocks[i];
      // Spells can excavate the hill and split nearby buildings in the
      // same frame. Their freshly excavated stones already have momentum.
      if(b.state===FIXED||b.fresh||Math.hypot(b.x-x,b.y-y,b.z-z)>r+.6)continue;
      if(b.state===BONDED)this._release(b.g,0);
      const scale=blade?1.3:2.3;
      b.state=FREE;b.rest=0;b.spin+=scale*Math.sin(i*7.1);
      b.vx=clamp(b.vx+(b.x-x)*scale,-16,16);
      b.vz=clamp(b.vz+(b.z-z)*scale,-16,16);
      b.vy=clamp(Math.max(0,b.vy)+2*scale,0,14);count++;
    }
    if(hit){
      if(blade){
        const g=this._section(ux,uz,2.65,.42,.36,.13+wait);
        // Subsequent cuts can exhaust the spare split instances. Use a
        // mortar joint in that case so the whole ledge stays planar.
        const plane=this.n+N<=MAX_STONES?y:this.y+H*Math.round((y-this.y)/H);
        for(let i=0;i<end;i++){
          if(this.blocks[i].state!==FIXED)continue;
          const b=this._split(this.blocks[i],plane);
          if(b.y<plane)continue;
          if(b.y-b.h*.5<plane+.09)b.glow=1;
          if(g)this._bind(b,g);
          else {b.state=FREE;b.vx=ux*3;b.vz=uz*3;}
          this.bound--;count++;
        }
        this._centre(g);
        this.cap=Math.min(this.cap,plane);
      }else{
        // The strike punches through the lower courses first. The three
        // wall sectors above them part as units, then break on landing.
        const bottom=clamp(Math.floor((y-this.y-r)/H),0,11);
        for(let sector=0;sector<3;sector++){
          const a=sector*TAU/3+.72,force=clamp(r*.52,2,7);
          const g=this._section(Math.sin(a),Math.cos(a),force,force*(.7+.17*sector),.7+sector*.36,.045*sector);
          for(let i=0;i<end;i++){
            const b=this.blocks[i];
            if(b.state!==FIXED||b.row<bottom||Math.floor(3*b.column/N)!==sector)continue;
            if(b.row>bottom+1&&g)this._bind(b,g);
            else {
              b.state=FREE;b.vx=force*(b.x-this.x)*.71;b.vz=force*(b.z-this.z)*.71;
              b.vy=force*(1+.65*Math.sin(i*8.1));b.spin=4*Math.cos(i*3.1);
            }
            b.glow=.78;this.bound--;count++;
          }
          this._centre(g);
        }
        this.cap=Math.min(this.cap,this.y+bottom*H);
      }
      this.courses=Math.max(0,(this.cap-this.y)/H);
    }
    if(count)this.moving=count;
    return count;
  }
  // A near-vertical sword stroke parts the tower into two tall shell
  // sections along its plane, preserving the stonework on either side.
  _cleave(nx,nz,d,wait){
    const x=this.x,z=this.z,sign=Math.abs(nx*x+nz*z+d)>2.1?-(nx*x+nz*z):d;
    const n=this.bound;
    for(let s=-1;s<=1;s+=2){
      const g=this._section(nx*s,nz*s,1.82,.42,.64,.1+wait);
      if(!g)continue;
      g.hinge=true;
      for(let i=0;i<this.n;i++){
        const b=this.blocks[i];
        if(b.state!==FIXED||s*(nx*b.x+nz*b.z+sign)<0)continue;
        this._bind(b,g);this.bound--;
      }
      this._centre(g);
    }
    this.moving=n-this.bound;
    if(!this.bound){this.cap=this.y;this.courses=0;}
  }
  // Read only the frame's existing sword events, before Arcana writes
  // its own events. A stopped-time event waits for the sword to release it.
  swordCuts(sw,folk){
    if(!sw?.nEvents)return;
    const ev=sw.events;
    for(let i=0;i<sw.nEvents;i++){
      const o=i*EV,type=ev[o+V_TYPE];
      if((type!==E_CUT&&type!==E_THING)||(ev[o+V_FLAGS]&F_PENDING))continue;
      if(this.bound&&eventHits(ev,i,this.x,this.y,this.cap,this.z,2.91)){
        const a=eventPlane(ev,i,this.x,(this.y+this.cap)*.5,this.z,.5,this.plane);
        if(Math.abs(a[1])>.55){
          const y=-(a[0]*this.x+a[2]*this.z+a[3])/a[1];
          this.breakAt(this.x,y,this.z,3,true,1,0,ev[o+V_DELAY]);
        }else this._cleave(a[0],a[2],a[3]+a[1]*(this.y+this.cap)*.5,ev[o+V_DELAY]);
      }
      if(folk?.houses)for(const h of folk.houses){
        if(!h.cut&&h.damage<.7&&eventHits(ev,i,h.x,h.y,h.y+h.hh+2.5,h.z,h.rad)){
          this.splinters(h,h.y+h.hh*.58);break;
        }
      }
    }
  }
  // FolkCut still owns both real halves of a building. Send only a few
  // loose timbers and stone chips off its outer walls into this solver.
  splinters(h,y){
    if(this.quarry){
      if(!this.n){this.x=h.x;this.y=h.y;this.z=h.z;this.age=1;}
      const yaw=h.yaw||0,c=Math.cos(yaw),s=Math.sin(yaw);
      for(let i=0;i<20;i++){
        const b=this.quarry.slot(this);if(!b)break;
        const side=i%4,u=((i>>2)-2)*.2;
        const w=h.w||4,d=h.d||4;
        const x=side%2?(side===1 ? .5 : -.5)*w:u*w;
        const z=side%2?u*d:(side===2 ? .5 : -.5)*d;
        const beam=(i%3===0||i>=16)&&h.style!==0&&h.style!==4;
        b.x=h.x+c*x-s*z;b.z=h.z+s*x+c*z;
        b.y=i>=16?h.y+(h.hh||3):y+.32*Math.sin(i*1.3);
        b.yaw=-yaw+side*Math.PI*.5;b.row=0;
        b.w=beam?Math.min(2,(side%2?d:w)*.38):.57;b.h=beam ? .16 : .33;b.d=beam ? .21 : .38;
        b.tint=beam?6.5+.31*Math.sin(i*5):.86+.11*Math.sin(i*3.1);
        init(b);b.state=FREE;b.glow=.22;
        b.vx=1.5*(b.x-h.x);b.vz=1.5*(b.z-h.z);
        b.vy=2.6+2.05*Math.sin(5.34*i);b.spin=2.44*Math.cos(i*3.21);
        this.moving++;
      }
      return;
    }
    if(this.n&&!this.bound&&!this.moving&&Math.hypot(h.x-this.x,h.z-this.z)>20)this.reset();
    if(!this.n){this.x=h.x;this.y=h.y;this.z=h.z;this.age=1;}
    if(Math.hypot(h.x-this.x,h.z-this.z)>20)return;
    const yaw=h.yaw||0,c=Math.cos(yaw),s=Math.sin(yaw);
    for(let i=0;i<20&&this.n<MAX_STONES-(this.bound?N:0);i++){
      const b=this.blocks[this.n++],a=i*2.39996;
      const u=Math.sin(a),v=Math.cos(a),r=.5/Math.max(Math.abs(u),Math.abs(v));
      const x=r*u*(h.w||4),z=r*v*(h.d||4);
      b.x=h.x+c*x-s*z;b.z=h.z+s*x+c*z;b.y=y+.32*Math.sin(i*1.3);
      b.yaw=a;b.w=i%3===0?1.34:.44;b.h=i%3===0?.18:.36;b.d=.3;
      b.row=0;b.tint=i%3===0?.48:.93;
      init(b);b.state=FREE;b.glow=.42;
      b.vx=2.1*(b.x-h.x);b.vz=2.1*(b.z-h.z);
      b.vy=2.6+2.05*Math.sin(5.34*i);b.spin=2.44*Math.cos(i*3.21);
      this.moving++;
    }
  }
  _fall(g,dt,map,sw){
    if((g.t+=dt)<=0)return;
    g.spin=Math.min(2.4,g.spin+dt*.93);
    g.angle+=dt*g.spin;
    g.vy-=dt*13;g.y+=dt*g.vy;
    g.x+=dt*g.speed*g.ux;g.z+=dt*g.speed*g.uz;
    const c=Math.cos(g.angle),s=Math.sin(g.angle);
    let contact=false,lift=0;
    for(let i=0;i<this.n;i++){
      const b=this.blocks[i];if(b.state!==BONDED||b.g!==g)continue;
      const d=b.rx*g.ux+b.rz*g.uz;
      const slide=d*(c-1)+b.ry*s,h=b.ry*c-d*s;
      b.x=g.x+b.rx+g.ux*slide;b.y=g.y+h;b.z=g.z+b.rz+g.uz*slide;
      b.pitch=g.angle;
      orient(b,g.ux,g.uz,g.angle);
      b.vx=g.ux*(g.speed+h*g.spin);b.vz=g.uz*(g.speed+h*g.spin);
      b.vy=g.vy-(d+slide)*g.spin;
      const base=b.y-b.ey;
      const terrain=map.solidAt(b.x,b.z);
      const floor=sw?.count?sw.floorAt(b.x,b.z,terrain,false):terrain;
      if(g.hinge&&g.t<.78)lift=Math.max(lift,floor-base);
      else if(base<=floor&&b.vy<0)contact=true;
      if(this.bound&&base<this.cap&&(b.x-this.x)**2+(b.z-this.z)**2<8.7){
        lift=Math.max(lift,this.cap-base);
      }
    }
    if(contact||g.t>3){
      this._release(g,Math.min(1,.32+Math.abs(g.vy)*.06));
    }else if(lift>0){
      // While part of the severed top still rests on the stump, its
      // lowest touching stone supports it. Gravity takes over at the lip.
      g.y+=lift;g.vy=Math.max(0,g.vy);
      g.speed+=dt*Math.min(6,1+g.angle*5);
      for(let i=0;i<this.n;i++){
        const b=this.blocks[i];if(b.state===BONDED&&b.g===g)b.y+=lift;
      }
    }
  }
  _field(b,dt,field){
    if(!field)return;
    for(let j=0;j<96;j+=12){
      const kind=field[j+3];if(kind!==4&&kind!==1)continue;
      const x=field[j]-b.x,z=field[j+1]-b.z,r=field[j+2],s=Math.hypot(x,z);
      if(s>=r||r<=0)continue;
      const f=dt*(1-s/r)*Math.min(38,Math.abs(field[j+6]));
      if(kind===4&&field[j+7]===2&&f>0){
        b.vx+=x*f*.34;b.vz+=z*f*.34;b.vy+=f*(1+clamp((field[j+10]+3-b.y)*.32,-2,2));
      }else if(kind===1&&f>dt*13){
        const whirl=field[j+7]===1;
        b.vx+=f*(whirl?z/(s||1):field[j+4]);b.vz+=f*(whirl?-x/(s||1):field[j+5]);
        if(whirl)b.vy+=f*.74;
      }else continue;
      b.state=FREE;b.rest=0;
    }
  }
  // One 1.5 m cell per moving piece. Resolve each contacting pair once.
  // Sleeping supports are static until a spell picks them up again.
  _contacts(i,b){
    // A throw crosses the old 48 m contact window in just over a second.
    // Wrapped bins cover distant rubble without allocating a world grid.
    const x=this.quarry?Math.floor(b.x/3.4)&31:Math.floor((b.x-this.x)/1.5)+16;
    const z=this.quarry?Math.floor(b.z/3.4)&31:Math.floor((b.z-this.z)/1.5)+16;
    if(!this.quarry&&(x<=0||z<=0||x>=31||z>=31))return;
    const cell=x+32*z;
    for(let iz=-32;iz<=32;iz+=32)for(let ix=-1;ix<=1;ix++){
      const neighbour=((x+ix)&31)+((32*z+iz)&992);
      for(let j=this.head[neighbour];j>=0;j=this.next[j]){
        const a=this.blocks[j];
        if(b.state===ASLEEP&&a.state===ASLEEP)continue;
        const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,r=b.radius+a.radius;
        const d2=dx*dx+dy*dy+dz*dz;
        if(d2>=r*r||d2<1e-8)continue;
        const d=Math.sqrt(d2),nx=dx/d,ny=dy/d,nz=dz/d;
        const vn=nx*(b.vx-a.vx)+ny*(b.vy-a.vy)+nz*(b.vz-a.vz);
        const push=.78*(r-d),bounce=Math.max(0,-1.13*vn);
        if(this.quarry&&vn<-1.5){
          // A hard knock disturbs settled rubble.
          if(a.state===ASLEEP&&b.mass>.12*a.mass){a.state=FREE;a.rest=a.late=0;}
          else if(b.state===ASLEEP&&a.mass>.12*b.mass){b.state=FREE;b.rest=b.late=0;}
        }
        const kb=b.state===ASLEEP?0:a.state===ASLEEP?1:this.quarry?a.mass/(a.mass+b.mass):.5,ka=1-kb;
        b.x+=kb*nx*push;b.y+=kb*ny*push;b.z+=kb*nz*push;
        a.x-=ka*nx*push;a.y-=ka*ny*push;a.z-=ka*nz*push;
        b.vx+=kb*nx*bounce;b.vy+=kb*ny*bounce;b.vz+=kb*nz*bounce;
        a.vx-=ka*nx*bounce;a.vy-=ka*ny*bounce;a.vz-=ka*nz*bounce;
        // Two oblique contacts can wedge a block between neighbours.
        if(ny>.06){b.support=true;if(ny>b.prop){b.prop=ny;b.on=j;}}
        if(ny<-.06){a.support=true;if(-ny>a.prop){a.prop=-ny;a.on=i;}}
      }
    }
    this.next[i]=this.head[cell];this.head[cell]=i;
  }
  _tick(dt,map,loop,pw,folk){
    this.head.fill(-1);this.moving=0;this.queued=0;
    const q=this.quarry;
    if(q)q.captured=q.flying=q.thermal=0;
    const sw=pw?.sword;
    let timeBent=false;
    const pb=pw?.b;
    if(pb&&pw?.timeAt)for(let j=0;j<96;j+=12)if(pb[j+3]===16&&pb[j+6]>0){timeBent=true;break;}
    const portalOn=!!(pw?.portalSide&&pw.portals?.[7]>0);
    for(let i=0;i<this.sections.length;i++){
      const g=this.sections[i];if(!g.n)continue;
      let gdt=dt;
      if(timeBent){const tm=pw.timeAt(g.x,g.z);gdt=dt*clamp(tm.scale,0,12);}
      if(gdt>1e-4)this._fall(g,gdt,map,sw);
      else this.moving++;
    }
    const n=this.n;
    for(let j=0;j<n;j++){
      const i=q?(j+q.cursor)%n:j,b=this.blocks[i];
      let bdt=dt,rw=0;
      if(timeBent){
        const tm=pw.timeAt(b.x,b.z);
        bdt=dt*clamp(tm.scale,0,12);
        rw=Math.max(tm.rewind||0,tm.back||0);
      }
      if(b.glow>0)b.glow=Math.max(0,b.glow-bdt*1.6);
      if(!b.state)continue;
      // Rewind lifts and guides scattered rubble smoothly back toward its origin.
      if(rw>.05&&b.ox!==undefined){
        const k=Math.min(1,dt*rw*3.2);
        b.x+=(b.ox-b.x)*k;b.y+=(b.oy-b.y)*k;b.z+=(b.oz-b.z)*k;
        b.vx*=.5;b.vy*=.5;b.vz*=.5;b.spin*=.5;b.pitch*=(1-k);
        if(q){upright(b,k);clearance(b);}
        else orient(b,b.ux,b.uz,b.pitch);
        b.state=FREE;b.rest=0;this.moving++;
        continue;
      }
      // Time Stop freezes the block in place while stacking incoming spell impulses
      // into (qvx, qvy, qvz), unleashing all stored force simultaneously on resume.
      if(bdt<1e-4){
        if(b.state===FREE||b.state===ASLEEP){
          const vx0=b.vx,vy0=b.vy,vz0=b.vz,st0=b.state;
          if(q&&(q.active||pw?.hole?.on))q.forces(b,pw,dt);
          else if(!q)this._field(b,dt,pb);
          const dvx=b.vx-vx0,dvy=b.vy-vy0,dvz=b.vz-vz0;
          if(dvx*dvx+dvy*dvy+dvz*dvz>1e-6){
            b.qvx=clamp((b.qvx||0)+dvx,-42,42);
            b.qvy=clamp((b.qvy||0)+dvy,-26,34);
            b.qvz=clamp((b.qvz||0)+dvz,-42,42);
            b.glow=Math.max(b.glow,.55);
          }
          b.vx=vx0;b.vy=vy0;b.vz=vz0;b.state=st0;
        }
        if(b.qvx||b.qvy||b.qvz)this.queued++;
        this.moving++;
        continue;
      }
      if(b.qvx||b.qvy||b.qvz){
        b.vx=clamp(b.vx+b.qvx,-48,48);
        b.vy=clamp(b.vy+b.qvy,-30,38);
        b.vz=clamp(b.vz+b.qvz,-48,48);
        b.qvx=b.qvy=b.qvz=0;
        b.state=FREE;b.rest=0;b.glow=Math.max(b.glow,.9);
      }
      // Leave the outer chips at their source until the fracture front
      // reaches them. A direct Gather can take them immediately.
      if(b.delay>0){
        b.delay=q?.mode?0:Math.max(0,b.delay-bdt);
        if(b.delay>0)continue;
      }
      b.fresh=false;
      if(b.state===BONDED){this.moving++;continue;}
      if(loop.life>0&&Math.abs(b.y-loop.y)<1.1&&(b.x-loop.x)**2+(b.z-loop.z)**2<loop.r*loop.r&&b.vy<=0){
        b.y=loop.top;b.vy=Math.max(-26,b.vy);b.spin+=.4;b.state=FREE;b.rest=0;
      }
      if(q&&(b.held||b.flight||q.mode))q.carry(b,bdt);
      if(!b.held){
        if(q){
          if(q.active||b.ice||b.heat||b.glow||pw?.hole?.on)q.forces(b,pw,bdt);
          else b.sliding=false;
        }else this._field(b,bdt,pb);
      }
      if(b.state===FREE){
        // Sample the midpoint velocity for free fall, including the
        // sweep. A thrown rock follows the same arc after drive expires.
        const half=q&&!b.held?bdt*FALL*.5:0;
        if(!b.held)b.vy-=q?half:bdt*15;
        if(b.flight)q.strike(this,b,bdt,folk);
        const oldBottom=b.y-b.ey;
        b.x+=bdt*b.vx;b.y+=bdt*b.vy;b.z+=bdt*b.vz;
        b.vy-=half;
        if(q){
          turn(b,bdt);
          // Corners matter near the bed. High up the last height will do.
          if(b.y-(b.bed??-1e9)<b.w+b.h+b.d+.05*Math.abs(b.vy))clearance(b,b.sx,b.sz);
        }
        else{
          b.pitch+=bdt*b.spin;b.yaw+=bdt*b.spin*.43;
          orient(b,b.ux,b.uz,b.pitch);
        }
        if(b.held)continue;
        if(q)q.walls(this,b,bdt,folk);
        // Space Portals: flying rubble & stones pass seamlessly through linked doorways.
        if(portalOn){
          if(b.pgen!==pw.portalGen){b.pgen=pw.portalGen;b.ps0=NaN;b.ps1=NaN;}
          for(let pk=0;pk<2;pk++){
            const s1=pw.portalSide(pk,b.x,b.z),s0=pk?b.ps1:b.ps0;
            if(pk)b.ps1=s1;else b.ps0=s1;
            if(!pw.portalCross(pk,s0,s1,b.x,b.y,b.z))continue;
            const tr=pw.portalCarry(pk,b.x,b.y,b.z,b.vx,b.vz);
            b.x=tr.x;b.y=tr.y;b.z=tr.z;b.vx=tr.vx;b.vz=tr.vz;
            b.ps0=pw.portalSide(0,b.x,b.z);b.ps1=pw.portalSide(1,b.x,b.z);
            break;
          }
        }
        const ground=map.solidAt(b.x,b.z);
        b.bed=ground;
        if(q)q.water(b,pw,ground,bdt,oldBottom);
        b.floor=(sw?.count?sw.floorAt(b.x,b.z,ground,false):ground)+b.ey;
        if(this.bound&&(b.x-this.x)**2+(b.z-this.z)**2<8.6&&b.y>=this.cap-.22)
          b.floor=Math.max(b.floor,this.cap+b.ey);
        b.support=false;b.prop=0;
      }
      if(!b.flight)this._contacts(i,b);
    }
    if(q&&q.sweeps>=12)q.cursor=(q.cursor+17)%n;
    for(let i=0;i<n;i++){
      const b=this.blocks[i];if(b.state!==FREE)continue;
      let bdt=dt;
      if(timeBent){
        const tm=pw.timeAt(b.x,b.z);
        bdt=dt*clamp(tm.scale,0,12);
        if(bdt<1e-4){this.moving++;continue;}
      }
      if(b.delay>0){this.moving++;continue;}
      if(b.held){this.moving++;q.captured++;continue;}
      if(q){
        if(b.y<=b.floor+.06&&q.land(b,map,bdt,this)){b.support=true;b.flight=0;b.on=-1;}
        else if(b.support)lean(b,bdt);
        if(b.flight)q.flying++;
        q.calm(b,bdt);
        if(b.state===FREE)this.moving++;
        continue;
      }
      if(b.y<=b.floor){
        b.y=b.floor;b.support=true;b.flight=0;
        if(b.vy<0)b.vy*=-.23;
      }
      if(b.support||b.afloat){
        b.vx*=.69;b.vz*=.69;b.spin*=.62;
        if(Math.abs(b.vy)<.84&&Math.abs(b.vx)+Math.abs(b.vz)<1.4)b.rest+=bdt;
      }else if(b.vy<-1)b.rest=0;
      if(b.rest>.14){
        const ground=map.solidAt(b.x,b.z);
        b.y=Math.max(b.y,(sw?.count?sw.floorAt(b.x,b.z,ground,false):ground)+b.ey);
        b.bed=b.floor-b.ey;
        b.state=ASLEEP;b.vx=b.vy=b.vz=b.spin=0;
        if(!b.heat)b.glow=0;
      }else this.moving++;
    }
  }
  step(dt,map,loop,player,powers,folk) {
    this.impact=0;
    if(!this.n)return;
    this.age+=dt;
    const dx=player.x-this.x,dz=player.z-this.z,d=Math.hypot(dx,dz);
    if(d>280){
      if(!this.quarry||this.bound){this.reset();return;}
      let near=false;
      for(let i=0;i<this.n;i++){
        const b=this.blocks[i];
        if((player.x-b.x)**2+(player.z-b.z)**2<=280*280){
          near=true;this.x=b.x;this.y=b.y;this.z=b.z;break;
        }
      }
      if(!near){this.reset();return;}
    }
    if(this.bound&&d<3.26&&player.y<this.cap&&player.y>this.y-2){
      player.x=this.x+(d?dx/d:1)*3.26;player.z=this.z+(d?dz/d:0)*3.26;
    }
    if(this.quarry){this.quarry.kick(this,player);this.quarry.prepare(this,dt,powers,map,folk);}
    if(this.bound===this.n)return;
    if(!this.moving&&!loop.life){
      const q=this.quarry;
      let disturbed=this.queued>0||(q&&(q.mode||q.active||q.thermal||powers?.hole?.on));
      if(!disturbed&&powers?.b)for(let j=3;j<96;j+=12)if(powers.b[j]===4||powers.b[j]===1||powers.b[j]===16){disturbed=true;break;}
      if(!disturbed)return;
    }
    // At most two contact solves per frame even in a busy storm.
    const steps=dt>1/60?2:1;
    for(let i=0;i<steps;i++){
      this._tick(Math.min(dt/steps,1/30),map,loop,powers,folk);
      if(this.quarry?.target)this.quarry.resolve(this,folk);
      if(this.quarry)this.quarry.launch=false;
    }
    const q=this.quarry;
    if(q?.splashHit){
      this.splash?.(q.splashX,q.splashZ,q.splashHit,q.splashSize);
      q.splashDelay=.15;
    }
  }
}
