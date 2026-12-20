import {clamp} from '../core/math.js';
import {surge} from '../core/mobile.js';

// A ground gather can drive a compact field even before it reaches Great
// Gather. After release this centre steers only the particles already near
// it. It never writes a brush that could excavate more ground or hurt folk.
export const DRIFT_SECONDS = 3.6;
export const BALL_HELD = 1, BALL_DRIFT = 2, BALL_THROW = 3;

export class ParticleBall {
  constructor(){
    // xyz and radius, reach / strength / mode / remaining cohesion,
    // centre displacement this step and elapsed seconds.
    this.data = new Float32Array(12);
    this.enabled = true;
    this._impactTravel = null;
    this.reset();
  }
  reset(){
    this.data.fill(0);
    this.discontinuous=false;
    this.returning=false;
    this.driftSeconds=DRIFT_SECONDS;
    this.elapsed = 0;
    this.vx = this.vz = 0;
    this.fireHeat = 0;
    this.waterMass = 0;
    this.iceMass = 0;
  }
  shift(x,z){
    if(this.data[3]>0){this.data[0]-=x;this.data[2]-=z;}
  }
  noteImpactTravel(dx,dy,dz){
    this._impactTravel=[dx,dy,dz];
  }
  release(){
    const a=this.data;
    if(!this.enabled || a[6]!==BALL_HELD)return false;
    a[6]=BALL_DRIFT;
    // A charged field lasts longer. Keep the shader's age normalised
    // so material continues to peel away throughout the longer release.
    this.driftSeconds=DRIFT_SECONDS+(surge ? Math.min(2.4,this.elapsed*.6) : 0);
    a[4]=a[3]*1.65;
    this.elapsed=0;
    return true;
  }
  step(powers,dt){
    if(!this.enabled)return;
    const a=this.data,b=powers.b;
    const x=a[0],y=a[1],z=a[2],live=a[3]>0;
    let slot=-1;
    for(let i=0;i<96;i+=12){
      if(b[i+3]!==4 || b[i+7]!==2 || b[i+6]<=0)continue;
      if(i && powers.pulses[i/12-1]?.tag==='throw' && powers.pulses[i/12-1].detached)continue;
      slot=i;break;
    }
    if(slot!==-1){
      const r=b[slot+2],strength=clamp(b[slot+6]/32,.08,1);
      const thrown=slot!==0 && powers.pulses[slot/12-1]?.tag==='throw';
      const mode=thrown?BALL_THROW:BALL_HELD;
      if(!live || a[6]!==mode){
        this.returning=live && mode===BALL_HELD &&
          Math.hypot(x-b[slot],z-b[slot+1]) < r*(1.6+clamp(b[slot+11],0,1));
        this.elapsed=0;
        this.vx=this.vz=0;
        if(mode===BALL_HELD){this.fireHeat=0;this.waterMass=0;this.iceMass=0;}
      }
      this.elapsed+=dt;
      const radius=clamp(r*.205,.88,6)*(.72+.28*strength);
      a[0]=b[slot];a[2]=b[slot+1];a[3]=radius;
      const floor=thrown?powers._height(a[0],a[2]):b[slot+10];
      const height=floor+1.52*radius+.62;
      a[1]=thrown && powers.massFlight ? powers.pulses[slot/12-1].cy
        : thrown && live ? Math.max(floor+radius+.2,y+(height-y)*Math.min(1,dt*5)) : height;
      if(this.returning){
        // Ease an in-range recapture back to the hand. Keep translations
        // small enough that all four staggered banks follow the same arc.
        const distance=Math.hypot(a[0]-x,a[1]-y,a[2]-z);
        if(distance<.05 || distance>r*3.5)this.returning=false;
        else{
          const k=Math.min(1-Math.exp(-10*dt),38*dt/distance);
          a[0]=x+(a[0]-x)*k;a[2]=z+(a[2]-z)*k;
          a[1]=Math.max(y+(a[1]-y)*k,powers._height(a[0],a[2])+radius+.2);
        }
      }
      a[4]=thrown?radius*2.15:Math.min(79,r*(1.6+clamp(b[slot+11],0,1)));
      a[5]=strength;a[6]=mode;a[7]=1;
      // Track elemental material gathered into the orb (molten meteor, glacier bomb, tidal boulder).
      if(mode===BALL_HELD){
        const aim=powers.aimIs;
        if(aim&&(aim.fire>.1||aim.heat>260))this.fireHeat=Math.min(1,this.fireHeat+dt*(.6+aim.fire));
        const depth=powers.waterAt?.(a[0],a[2])||0;
        if(depth>.12)this.waterMass=Math.min(1,this.waterMass+dt*.75);
        const m=powers.map;
        const iceH=m?.ice&&m.inside(a[0],a[2])?m._bilinear(m.ice,a[0],a[2],1,0):0;
        if(iceH>.03)this.iceMass=Math.min(1,this.iceMass+dt*.85);
        // Also absorb overlapping active elemental brushes (Fire, Water, Ice).
        for(let j=0;j<96;j+=12){
          const k=b[j+3],s=b[j+6]; if(!k||s<=0)continue;
          const d=Math.hypot(b[j]-a[0],b[j+1]-a[2]);
          if(d>b[j+2]+a[4])continue;
          if(k===2&&b[j+7]<2.5)this.fireHeat=Math.min(1,this.fireHeat+dt*.9);
          else if(k===5)this.iceMass=Math.min(1,this.iceMass+dt*.95);
          else if(k===3)this.waterMass=Math.min(1,this.waterMass+dt*.85);
        }
        // Fire and ice cancel thermally inside the orb.
        if(this.fireHeat>0&&this.iceMass>0){const q=Math.min(this.fireHeat,this.iceMass);this.fireHeat-=q;this.iceMass-=q;this.waterMass=Math.min(1,this.waterMass+q*.6);}
      }
    }else if(a[6]===BALL_DRIFT && !powers.hole.on){
      const t=dt*clamp(powers.timeAt(x,z).scale,0,3);
      this.elapsed+=t;
      if(this.elapsed>=this.driftSeconds){this.reset();return;}
      const air=powers.windAt(x,z,powers._w)||powers._w;
      const speed=Math.min(.49,5/Math.max(.1,Math.sqrt(air[0]*air[0]+air[1]*air[1])));
      const k=1-Math.exp(-3.8*t);
      this.vx+=(air[0]*speed-this.vx)*k;
      this.vz+=(air[1]*speed-this.vz)*k;
      a[0]+=this.vx*t;a[2]+=this.vz*t;
      a[7]=clamp((this.driftSeconds-this.elapsed)/1.35,0,1);
      a[1]=Math.max(powers._height(a[0],a[2])+a[3],y+t*(.38-.24*this.elapsed));
    }else{
      if(live){
        this.reset();
        if(this._impactTravel){
          a[8]=this._impactTravel[0];a[9]=this._impactTravel[1];a[10]=this._impactTravel[2];
          this._impactTravel=null;
        }
      }else if(a[8]||a[9]||a[10]){a[8]=a[9]=a[10]=0;}
      return;
    }
    this._impactTravel=null;
    // Follow the centre through flight and terrain shifts. A jump in aim
    // over a hill starts a new capture instead of teleporting the old one.
    const dx=a[0]-x,dy=a[1]-y,dz=a[2]-z;
    const follow=live && dx*dx+dy*dy+dz*dz<Math.max(25,4*a[3]*a[3]);
    this.discontinuous=!follow;
    a[8]=follow?a[0]-x:0;a[9]=follow?a[1]-y:0;a[10]=follow?a[2]-z:0;
    a[11]=a[6]===BALL_DRIFT ? this.elapsed*(DRIFT_SECONDS/this.driftSeconds) : this.elapsed;
  }
}
