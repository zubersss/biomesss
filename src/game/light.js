// One floating sun. A cast follows the aim, then coasts to rest over the
// actual surface. The visual source never writes a simulation brush.
import { lantern } from '../core/mobile.js';
const sat=x=>Math.min(1,Math.max(0,x));
export const lightModes=['Orb','Day','Night','Clear'];
export const reach=(r,q)=>lantern?r*(1+11*q*q):r;
export const lightCharge=ms=>sat((ms-240)/2200);
// Keep the local shadow grid in metres as the pool of light grows.
export const shadowRadius=24;
function surface(map,x,z){
  const bed=map?.solidAt(x,z)||0;
  if(!lantern || !map?.layers || !map.inside?.(x,z))return bed;
  return bed+Math.max(0,map._bilinear(map.layers,x,z,4,3));
}
export class SunLight {
  constructor(){
    this.visibility=new Uint32Array(16*16);
    this.vertices=new Uint8Array(17*17);
    this.zone=new Float32Array(4);
    this.reset();
  }
  reset(){
    this.zone.fill(0);this.phase=0;
    this.extinguish();
  }
  extinguish(){
    this.change=false;
    this.time=this.life=this.power=this.charge=this.delay=0;
    this.x=this.y=this.z=this.vx=this.vy=this.vz=0;
    this.radius=12;
  }
  shift(dx,dz){this.x-=dx;this.z-=dz;this.zone[0]-=dx;this.zone[1]-=dz;}
  // One persistent local sky. It may coexist with the movable orb.
  setZone(mode,x,z,r){
    if(mode===3){this.phase=0;return;}
    this.zone[0]=x;this.zone[1]=z;this.zone[2]=r;
    this.zone[3]=0;this.phase=mode===1?1:-1;
  }
  place(map,x,z,r,q=0){
    this.x=x;this.z=z;this.vx=this.vy=this.vz=0;
    this.y=surface(map,x,z)+1.8;
    this.fresh=true;
    this.time=this.delay=0;
    this.aim(0,x,z,r,q);
    this.update(0,map);
  }
  aim(dt,x,z,r,q){
    const k=1-Math.exp(-13*dt);
    this.x+=(x-this.x)*k;this.z+=(z-this.z)*k;
    this.charge=sat(q);this.radius=reach(r,this.charge);this.life=18+20*this.charge;
  }
  launch(dx,dz,speed){this.vx=dx*speed;this.vz=dz*speed;this.vy=2.7;}
  // A spell supplies its own world-space pose. Reset the filtered terrain
  // mask after a jump, including a change of altitude over the same spot.
  traceSource(map,x,y,z,dt){
    this.delay-=dt;
    if(Math.abs(this.lastY-y)>2 || Math.hypot(x-this.lastX,z-this.lastZ)>3)this.fresh=true;
    if(!this.fresh && this.delay>0)return;
    this.x=x;this.y=this.lastY=y;this.z=z;
    this.trace(map);
    this.delay=1/12;
  }
  update(dt,map){
    if(this.zone[3]!==this.phase){
      const delta=this.phase-this.zone[3];
      this.zone[3]+=Math.sign(delta)*Math.min(Math.abs(delta),dt*1.65);
    }
    if(this.life<=0)return;
    this.time+=dt;this.life=Math.max(0,this.life-dt);
    this.power=(1+(lantern?9*this.charge*this.charge:this.charge*1.6))*sat(this.life/2.2);
    // Exact horizontal drag integral. Critically damped height tracking keeps
    // the lamp above slopes even on a long frame.
    const drag=Math.exp(-1.35*dt),step=(1-drag)/1.35;
    this.x+=this.vx*step;this.z+=this.vz*step;this.vx*=drag;this.vz*=drag;
    const floor=surface(map,this.x,this.z);
    const target=floor+1.7+.12*Math.sin(this.time*2.7)+this.charge*.67;
    const h=this.y-target, a=this.vy+9*h, f=Math.exp(-9*dt);
    this.y=Math.max(floor+.85,target+(h+a*dt)*f);
    this.vy=(this.vy-9*a*dt)*f;
    this.delay-=dt;
    if(this.delay<=0){
      this.trace(map);
      this.delay=1/12;
    }
  }
  // 17 x 17 short visibility rays against the current height field. Each
  // 16 x 16 cell stores its four corners in a single uniform word. No depth
  // readback or shadow render pass. Only runs during a cast and its afterglow.
  trace(map){
    if(!map){this.visibility.fill(0xffffffff);return;}
    const a=this.vertices,step=(lantern?shadowRadius:this.radius)/8;
    const smooth=lantern && !this.fresh && Math.hypot(this.x-this.lastX,this.z-this.lastZ)<step;
    this.lastX=this.x;this.lastZ=this.z;this.fresh=false;
    for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++){
      const x=i*step,z=j*step,d=Math.max(Math.abs(i),Math.abs(j));
      const end=map.solidAt(this.x+x,this.z+z);
      let trans=1;
      for(let k=1;k<d && trans>0;k++){
        const t=k/d;
        const margin=this.y+(end-this.y)*t-map.solidAt(this.x+x*t,this.z+z*t);
        trans=Math.min(trans,sat(.69+margin/(lantern ? .38+.55*t : .14+.24*t)));
      }
      const index=(j+8)*17+i+8;
      a[index]=Math.round(smooth ? .60*a[index]+.40*trans*255 : trans*255);
    }
    for(let j=0;j<16;j++)for(let i=0;i<16;i++){
      const o=j*17+i;
      this.visibility[j*16+i]=a[o]|a[o+1]<<8|a[o+17]<<16|a[o+18]<<24;
    }
  }
  write(u,words,base){
    u[600]=this.x;u[601]=this.y;u[602]=this.z;u[603]=this.power;
    u[604]=this.radius;u[605]=this.charge;u[606]=this.time;u[607]=base;
    words.set(this.visibility,608);
  }
}
