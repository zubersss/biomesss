// The traveller's 24-joint skeleton, in game axes (+X right, +Y up, -Z forward).
// A sample has the height of the pelvis and one quaternion per joint relative to the bind pose.
// The player owns travel, collision and jump height. No root travel is added by an animation.
import { pilot } from '../core/mobile.js';
const sat = x => Math.max(0,Math.min(1,x));
const smooth = (a,b,x) => { const t=sat((x-a)/(b-a)); return t*t*(3-2*t); };
const { sin, cos, min, max, sqrt } = Math;
const STRIDE = 97, COUNT = 24;
export const PALETTE_OFFSET = 28;
export const TRAVELLER_FLOATS = PALETTE_OFFSET + 16*COUNT;

// Shoulder elevation, opening and elbow bend on each side, torso turn and hand light.
// The hands converge for Gravity, spread for Mist and rise together for Storm.
const GESTURES = [
  [1.12,.10,.42, 1.18,.08,.37, .06, .41,.90,1.00], // Wind
  [.16,.30,.72, 1.16,.06,.51, -.28, 1.0,.24,.035], // Fire
  [.65,.65,.76, 1.22,.50,.20, -.16, .075,.50,1.0], // Water
  [.75,-.04,.80, .75,-.04,.80, .0, .55,.21,1.0], // Gravity
  [1.33,.18,.24, .15,.44,.70, .24, .40,.80,1.0], // Ice
  [2.04,.62,.35, 2.31,.44,.32, .0, .67,.77,1.0], // Storm
  [.52,1.02,.28, .52,1.02,.28, .0, .70,.94,.97], // Mist
  [.62,.48,1.00, .62,.48,1.00, .0, .27,1.0,.26], // Bloom
  [.03,.31,.73, 1.71,.16,.33, -.28, 1.0,.68,.18], // Time
  [1.36,.56,.24, 1.39,.56,.26, .04, .35,.33,1.0], // Space
  null,
  [.81,.47,.91, 1.62,.20,.38, -.16, 1.0,.61,.19] // Light
];

function quaternion(p, i, x=0, y=0, z=0) {
  const cx=cos(x*.5), sx=sin(x*.5), cy=cos(y*.5), sy=sin(y*.5), cz=cos(z*.5), sz=sin(z*.5);
  const k=1+4*i; // Y X Z, the opening of the arm before its upward sweep.
  p[k]=cy*sx*cz+sy*cx*sz; p[k+1]=sy*cx*cz-cy*sx*sz;
  p[k+2]=cy*cx*sz-sy*sx*cz; p[k+3]=cy*cx*cz+sy*sx*sz;
}
function blend(a,i,b,j,t) {
  const d=a[i]*b[j]+a[i+1]*b[j+1]+a[i+2]*b[j+2]+a[i+3]*b[j+3];
  const u=1-t, v=d<0?-t:t;
  const x=u*a[i]+v*b[j], y=u*a[i+1]+v*b[j+1], z=u*a[i+2]+v*b[j+2], w=u*a[i+3]+v*b[j+3];
  const inv=1/sqrt(x*x+y*y+z*z+w*w);
  a[i]=x*inv; a[i+1]=y*inv; a[i+2]=z*inv; a[i+3]=w*inv;
}
function sample(c, phase, out) {
  const q=sat(phase)*(c.frames-1), lo=Math.floor(q), a=lo*STRIDE, b=min(lo+1,c.frames-1)*STRIDE, t=q-lo;
  const src=c.data;
  out[0]=src[a]*(1-t)+src[b]*t;
  for (let i=1;i<STRIDE;i+=4) {
    out[i]=src[a+i];out[i+1]=src[a+i+1];out[i+2]=src[a+i+2];out[i+3]=src[a+i+3];
    blend(out,i,src,b+i,t);
  }
}
function blendAll(p,target,t) {
  p[0]+=(target[0]-p[0])*t;
  for(let i=1;i<STRIDE;i+=4)blend(p,i,target,i,t);
}
function overlay(p,t,i,amount) {
  const k=1+4*i;
  blend(p,k,t,k,sat(amount));
}
function resetPose(out) {
  out.fill(0);
  for(let i=4;i<STRIDE;i+=4) out[i]=1;
}

// Flight is authored from the rest skeleton. The motion follows speed, climb rate and turn,
// with different lead and trailing sides, rather than sampling a pre-recorded animation.
function soar(p, player, fu, clock, liftOff, flight) {
  resetPose(p);
  const speed=player.airSpeed || player.speed || 0;
  const glide=pilot ? flight.glide : smooth(1.2,19,speed), fast=fu[17], bank=fu[18];
  const bob=sin(clock*2.35), sweep=sin(clock*2.35-.82);
  const climb=pilot ? flight.climb : Math.atan2(player.vy||0,max(8,player.speed||0));
  const pitch=-.065-glide*(.93+.28*fast)+climb*.58;
  p[0]=1.105+.054*bob*(1-glide)+.065*liftOff;
  quaternion(p,0,pitch,bank*.10,-bank*.95);
  quaternion(p,9,-.045*glide,.075+.066*sweep,0);
  quaternion(p,11,.08*glide,-.18*glide+.045*bob,.14*bank);
  quaternion(p,16,.30*glide-.20*climb,.08*bank,.13*bank);
  quaternion(p,17,.43*glide-.25*climb-.04*bob,.12*glide,.21*bank);
  // The near knee lifts as the feet leave the ground. Legs lengthen into the slipstream.
  quaternion(p,1,(.39+.54*liftOff)*(1-glide)+.04*sweep,0,.095*glide);
  quaternion(p,2,-.78+.66*glide-.22*liftOff+.075*bob);
  quaternion(p,3,-.17-.24*glide);
  quaternion(p,5,-.10+.055*bob,0,-.085*glide);
  quaternion(p,6,-.27+.15*glide+.035*sweep);
  quaternion(p,7,-.12-.26*glide);
  if (pilot) {
    // Both arms start in an A pose. A small counter-rotation brings them
    // near the hips at rest. Lead a turn from the shoulder, then follow
    // with the forearm. Keep the wrists nearly in line with the forearms.
    const spread=.22+.34*liftOff+glide*(.74-.60*fast);
    const trail=glide*(.31+.055*fast);
    for(let side=-1;side<=1;side+=2){
      const shoulder=side<0 ? 12 : 20;
      const steer=side*bank;
      quaternion(p,shoulder,0,side*(.035+trail*.16),side*(.08*spread+.045*steer));
      quaternion(p,shoulder+1,.035-trail+.038*sweep+.11*steer,
        side*(.06+.12*glide), side*(spread-.46+.19*steer+.022*bob));
      quaternion(p,shoulder+2,.29-.16*glide+.045*sweep+.06*steer,0,-side*.07);
      quaternion(p,shoulder+3,-.055+.028*glide,side*(.06+.10*glide),side*.025);
    }
    return;
  }
  // Original flight for ?pilot=0.
  const wide=(.65*glide+.36*liftOff)*(1-.74*fast);
  quaternion(p,13,.20+(2.23+.28*fast)*glide+.06*bob,-.18*glide,-.07-wide-.22*bank);
  quaternion(p,14,.32-.17*glide+.08*sweep,0,.13);
  quaternion(p,15,.12+.09*bob,-.14,.04);
  quaternion(p,21,-.27-.18*glide+.09*sweep,.12,.13+wide-.21*bank);
  quaternion(p,22,.39-.22*glide+.06*bob,0,-.13);
  quaternion(p,23,-.08,.15,.09);
}

export class TravellerMotion {
  constructor(meta,bytes,offset) {
    this.parent=meta.parents;
    this.bind=new Float32Array(meta.joints);
    this.clips={};
    for(const [name,c] of Object.entries(meta.clips)) {
      // Retain just the samples after the GPU has received the mesh and textures.
      this.clips[name]={frames:c.frames,duration:c.duration,data:new Float32Array(bytes,offset+c.offset,c.frames*STRIDE).slice()};
    }
    this.pose=new Float32Array(STRIDE);
    this.temp=new Float32Array(STRIDE);
    this.global=new Float32Array(COUNT*4);
    this.joints=new Float32Array(COUNT*3);
    this.reset();
  }
  reset() {
    this.glide=0;this.climb=0;
    this.time=0;this.cycle=0;this.speed=0;this.air=0;this.take=0;this.landing=2;this.force=0;
    this.action=-1;this.press=0;this.weight=0;this.release=1;this.held=false;this.charge=0;
    this.previousFly=false;this.previousGround=true;
  }
  step(dt, pl, fu, world, cam, u, palm=null) {
    dt=min(.1,max(0,dt));
    const c=this.clips, p=this.pose, q=this.temp;
    this.time+=dt;
    const speed=pl.speed||0;
    this.speed+=(speed-this.speed)*(1-Math.exp(-dt*12));
    const run=smooth(2.45,4.5,this.speed), sprint=smooth(5.1,7.6,this.speed);
    const length=(2.05+run*.99)*(1-sprint)+3.73*sprint;
    this.cycle=(this.cycle+dt*min(speed,9.5)/length)%1;
    sample(c.Idle,(this.time/c.Idle.duration)%1,p);
    const walk=smooth(.04,1.25,this.speed);
    if(walk>0){
      sample(c.Walk,this.cycle,q);blendAll(p,q,walk);
      if(run>0) { sample(c.Run,this.cycle,q);blendAll(p,q,run); }
      if(sprint>0) { sample(c.Sprint,this.cycle,q);blendAll(p,q,sprint); }
    }
    if(pl.flying && !this.previousFly) this.take=0;
    this.previousFly=pl.flying;
    this.take+=dt;
    if(!pl.onGround && !pl.flying && !pl.swimming) {
      this.air+=dt;
      const jump=.28+.33*sat((5.4-(pl.vy||0))/10.8);
      sample(c.Jump,jump,q);q[0]=min(1.04,q[0]);
      blendAll(p,q,smooth(0,.10,this.air));
    } else this.air=0;
    if(pl.landed>1.9 && !this.previousGround) {
      this.landing=0;this.force=sat((pl.landed-1.6)/9);
    }
    this.previousGround=pl.onGround;
    this.landing+=dt;
    if(this.landing<.89 && pl.onGround){
      sample(c.Landing,(39+min(1,this.landing/.89)*44)/(c.Landing.frames-1),q);
      q[0]=min(q[0],1.08);
      blendAll(p,q,this.force*smooth(0,.095,this.landing)*(1-smooth(.32,.89,this.landing))*(1-.52*run));
    }
    const fly=sat(pl.flyBlend || 0);
    if(fly>0){
      if(pilot) {
        // Straight ascents should read as lifting off, never as a forward dive.
        const follow=1-Math.exp(-dt*8.5);
        this.glide+=(smooth(1.2,19,speed)-this.glide)*follow;
        this.climb+=(Math.atan2(pl.vy||0,max(8,speed))*this.glide-this.climb)*follow;
      }
      soar(q,pl,fu,this.time,1-smooth(.1,.86,this.take),this);
      blendAll(p,q,smooth(0,1,fly));
    } else this.glide=this.climb=0;
    this.gesture(dt,world,cam,pl,fu,u);
    if(palm) {
      const amount=palm[3]*sat(fu[8]*2);
      quaternion(q,11,0,palm[4],0);
      overlay(p,q,11,amount);
      if(palm[5]) {
        const s=sin(palm[5]*.5), c=cos(palm[5]*.5);
        const x=p[1],y=p[2],z=p[3],w=p[4];
        p[1]=c*x+s*z;p[2]=c*y+s*w;p[3]=c*z-s*x;p[4]=c*w-s*y;
      }
    }
    this.skeleton(u,palm,fu);
    u[0]=pl.x;u[1]=pl.y;u[2]=pl.z;u[3]=pl.yaw;
    u[4]=fu[12];u[5]=fu[13];u[6]=fu[14];u[7]=fu[15];
    u[8]=this.time;u[9]=fly;u[10]=fu[18];u[11]=0;
    const j=this.joints;
    u[12]=j[45];u[13]=j[46];u[14]=j[47];
    u[16]=j[69];u[17]=j[70];u[18]=j[71];
    if(pilot) {
      // The rig ends at the wrist. Project the palm offset using the actual
      // hand orientation so glows and trails follow the hand through banking.
      for(let hand=15;hand<=23;hand+=8) {
        const b=hand*3, m=PALETTE_OFFSET+16*hand, i=hand===15?12:16;
        const x=(this.bind[b]-this.bind[b-3])*.31;
        const y=(this.bind[b+1]-this.bind[b-2])*.31;
        const z=(this.bind[b+2]-this.bind[b-1])*.31;
        for(let k=0;k<3;k++)u[i+k]+=u[m+k]*x+u[m+k+4]*y+u[m+k+8]*z;
      }
    }
    u[24]=this.charge;u[25]=smooth(0,.43,this.release);u[26]=this.action;
    u[27]=fly*smooth(13,41,pl.airSpeed||0);
  }
  gesture(dt,world,cam,pl,fu,u) {
    const a=world.castKind??-1, tap=world.castTap??-1;
    const held=!!GESTURES[a], pulse=!!GESTURES[tap];
    if(held || pulse) {
      const kind=held?a:tap;
      if(kind!==this.action || !this.held){this.press=0;this.weight=min(this.weight,.32);this.charge=0;}
      this.action=kind;this.press+=dt;this.release=0;
      this.weight=min(1,this.weight+dt*7.6);
      if(pulse){this.weight=max(this.weight,.9);this.press=.22;}
    } else {
      this.release+=dt;
      this.weight*=Math.exp(-dt*(this.release<.13?1.8:8.4));
      if(this.weight<.004){this.action=-1;this.weight=0;}
    }
    this.held=held;
    u[15]=0;u[19]=0;u[20]=u[21]=u[22]=u[23]=0;
    if(this.action<0 || fu[8]>.01) return;
    const style=GESTURES[this.action], t=this.temp, p=this.pose;
    this.charge+=((held?sat(world.castCharge||0):0)-this.charge)*min(1,dt*(held?9:4));
    const w=this.weight, strength=this.charge, undulate=sin(this.time*3.8);
    const lift=.09*undulate+.18*strength, attack=1-smooth(.01,.21,this.press);
    const push=(held?0:1-smooth(0,.18,this.release))*.25;
    const view=cam.yaw-pl.yaw, twist=max(-.67,min(.67,-Math.atan2(sin(view),cos(view))))+style[6];
    const up=max(-.54,min(.78,-cam.pitch))+(pilot ? this.glide*(.94+.25*fu[17]-.54*this.climb) : .88)*fu[7];
    quaternion(t,11,-.07*strength-push*.36,twist,.045*undulate);
    overlay(p,t,11,w*.8);
    quaternion(t,17,.11+up*.38,-style[6]*.78,0);
    overlay(p,t,17,w*.72);
    for(let side=-1;side<=1;side+=2) {
      const i=side<0?13:21, k=side<0?0:3, reach=style[k];
      const effort=smooth(.1,.94,reach);
      quaternion(t,i,reach+effort*(up+lift+push-.66*attack),-.2*side*effort,side*(style[k+1]-.43+.14*attack));
      quaternion(t,i+1,style[k+2]+.66*attack-push,0,-side*.10);
      quaternion(t,i+2,(pilot?-.16:-.31)*effort,side*.17,side*.06);
      overlay(p,t,i,w);overlay(p,t,i+1,w);overlay(p,t,i+2,w);
      u[side<0?15:19]=w*max(.14,effort)*(.72+strength*.45+push*2);
    }
    u[20]=style[7];u[21]=style[8];u[22]=style[9];u[23]=w;
  }
  // Retarget the original carry animation in shoulder space. Reach with a bent elbow.
  // A small residual goes to the prop so the mesh never has to stretch to match another rig.
  reach(palm,u,amount) {
    const p=this.pose, q=this.temp, j=this.joints, bind=this.bind;
    const x=palm[0]-j[63],y=palm[1]-j[64],z=palm[2]-j[65],r=PALETTE_OFFSET+20*16;
    const X=u[r]*x+u[r+1]*y+u[r+2]*z, Y=u[r+4]*x+u[r+5]*y+u[r+6]*z, Z=u[r+8]*x+u[r+9]*y+u[r+10]*z;
    const dist=Math.hypot(X,Y,Z), bend=.12+1.52*(1-smooth(.25,.59,dist));
    quaternion(q,22,bend);quaternion(q,23);
    const vy=(bind[70]-bind[67])*1.34, vz=(bind[71]-bind[68])*1.34;
    const a=bind[66]-bind[63]+(bind[69]-bind[66])*1.34;
    const b=bind[67]-bind[64]+vy*cos(bend)-vz*sin(bend);
    const c=bind[68]-bind[65]+vy*sin(bend)+vz*cos(bend);
    const i=1+21*4;
    q[i]=b*Z-c*Y;q[i+1]=c*X-a*Z;q[i+2]=a*Y-b*X;
    q[i+3]=Math.hypot(a,b,c)*dist+a*X+b*Y+c*Z;
    const len=Math.hypot(q[i],q[i+1],q[i+2],q[i+3]);
    if(len<1e-6)quaternion(q,21,Math.PI);
    else for(let k=0;k<4;k++)q[i+k]/=len;
    for(let k=21;k<=23;k++)overlay(p,q,k,amount);
  }
  skeleton(u,palm,fu) {
    const p=this.pose, g=this.global, bind=this.bind, j=this.joints;
    for(let b=0;b<COUNT;b++){
      const parent=this.parent[b], k=b*4, i=b*3, m=PALETTE_OFFSET+b*16;
      let x=p[k+1],y=p[k+2],z=p[k+3],w=p[k+4];
      if(parent<0) {
        j[i]=0;j[i+1]=p[0];j[i+2]=0;
      } else {
        const a=parent*4,r=PALETTE_OFFSET+parent*16;
        const dx=bind[i],dy=bind[i+1],dz=bind[i+2];
        j[i]=u[r]*dx+u[r+4]*dy+u[r+8]*dz+u[r+12];
        j[i+1]=u[r+1]*dx+u[r+5]*dy+u[r+9]*dz+u[r+13];
        j[i+2]=u[r+2]*dx+u[r+6]*dy+u[r+10]*dz+u[r+14];
        if(b===21 && palm) {
          this.reach(palm,u,palm[3]*sat(fu[8]*2));
          x=p[k+1];y=p[k+2];z=p[k+3];w=p[k+4];
        }
        const X=g[a],Y=g[a+1],Z=g[a+2],W=g[a+3];
        const xx=W*x+X*w+Y*z-Z*y, yy=W*y+Y*w+Z*x-X*z, zz=W*z+Z*w+X*y-Y*x;
        w=W*w-X*x-Y*y-Z*z; x=xx;y=yy;z=zz;
      }
      g[k]=x;g[k+1]=y;g[k+2]=z;g[k+3]=w;
      u[m]=1-2*(y*y+z*z);u[m+1]=2*(x*y+w*z);u[m+2]=2*(x*z-w*y);u[m+3]=0;
      u[m+4]=2*(x*y-w*z);u[m+5]=1-2*(x*x+z*z);u[m+6]=2*(y*z+w*x);u[m+7]=0;
      u[m+8]=2*(x*z+w*y);u[m+9]=2*(y*z-w*x);u[m+10]=1-2*(x*x+y*y);u[m+11]=0;
      for(let l=0;l<3;l++)u[m+12+l]=j[i+l]-u[m+l]*bind[i]-u[m+4+l]*bind[i+1]-u[m+8+l]*bind[i+2];
      u[m+15]=1;
    }
    if(palm)for(let k=0;k<3;k++)fu[20+k]=palm[3]*(j[69+k]+.34*(j[69+k]-j[66+k])-palm[k]);
  }
}
