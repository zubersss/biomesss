// One floating sun. A cast follows the aim, then coasts to rest over the
// actual surface. Its short thermal gust is sent through the usual wind rings.
const sat=x=>Math.min(1,Math.max(0,x));
export class SunLight {
  constructor(){
    this.visibility=new Uint32Array(16*16);
    this.vertices=new Uint8Array(17*17);
    this.reset();
  }
  reset(){
    this.change=false;
    this.time=this.life=this.power=this.charge=this.delay=0;
    this.x=this.y=this.z=this.vx=this.vy=this.vz=0;
    this.radius=12;
  }
  shift(dx,dz){this.x-=dx;this.z-=dz;}
  place(map,x,z,r,q=0){
    this.x=x;this.z=z;this.vx=this.vy=this.vz=0;
    this.y=(map?.solidAt(x,z)||0)+1.8;
    this.time=this.delay=0;
    this.aim(0,x,z,r,q);
    this.update(0,map);
  }
  aim(dt,x,z,r,q){
    const k=1-Math.exp(-13*dt);
    this.x+=(x-this.x)*k;this.z+=(z-this.z)*k;
    this.radius=r;this.charge=q;this.life=18+20*q;
  }
  launch(dx,dz,speed){this.vx=dx*speed;this.vz=dz*speed;this.vy=2.7;}
  update(dt,map){
    if(this.life<=0)return;
    this.time+=dt;this.life=Math.max(0,this.life-dt);
    this.power=(1+this.charge*1.6)*sat(this.life/2.2);
    // Exact horizontal drag integral. Critically damped height tracking keeps
    // the lamp above slopes even on a long frame.
    const drag=Math.exp(-1.35*dt),step=(1-drag)/1.35;
    this.x+=this.vx*step;this.z+=this.vz*step;this.vx*=drag;this.vz*=drag;
    const floor=map?.solidAt(this.x,this.z)||0;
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
    const a=this.vertices,step=this.radius/8;
    for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++){
      const x=i*step,z=j*step,d=Math.max(Math.abs(i),Math.abs(j));
      const end=map.solidAt(this.x+x,this.z+z);
      let trans=1;
      for(let k=1;k<d && trans>0;k++){
        const t=k/d;
        const margin=this.y+(end-this.y)*t-map.solidAt(this.x+x*t,this.z+z*t);
        trans=Math.min(trans,sat(.69+margin/(.14+.24*t)));
      }
      a[(j+8)*17+i+8]=Math.round(trans*255);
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
