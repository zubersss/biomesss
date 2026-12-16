// The small camera volume reuses a periodic seed for each instance.
// Accumulate displacements in turns of that volume. At release the
// velocity relaxes, while the accumulated distance remains in the seed.
import {columnAir,carryArc} from './orbit.js';
import {clamp,saturate} from './math.js';
import {MAX_WAKES,STRIDE} from './wake.js';
const tail=4+MAX_WAKES*STRIDE;
export const MOTE_FLOATS=8*(184+14); // rain plus the flight ribbons
const wrap=x=>x-Math.floor(x);
const centre=x=>wrap(x)-.5;

function nearby(list,stride,x,z){
  if(!list)return -1;
  let k=-1,best=0;
  for(let i=0;i<4*stride;i+=stride){
    if(!(list[i+3]>0 && list[i+2]>0))continue;
    const d=Math.hypot(x-list[i],z-list[i+1]);
    const weight=list[i+3]/(12+d);
    if(d<list[i+2]*1.15+18 && weight>best){best=weight;k=i;}
  }
  return k;
}

export class MoteField {
  constructor(seeds,fit,wake){
    this.seeds=seeds;
    this.fit=fit;
    this.wake=wake;
    this.col=new Float32Array(7);
    this.arc=new Float32Array(4);
    this.coast=0;
    this.count=0;this.flush=false;
  }
  prepare(f,n,scene,streams){
    if(!n){
      if(this.count){this.coast=.001;this.flush=true;}
      return 0;
    }
    const {whirls,player}=scene;
    const px=player.x,pz=player.z;
    const dt=clamp(scene.dt*(scene.pace??1),0,.0667);
    const wake=this.wake,g=wake.gravity,a=wake.data;
    const vortex=nearby(whirls,4,px,pz)>=0;
    const gravity=g[3]>0&&Math.hypot(g[0]-px,g[1]-pz)<g[2]*1.25+18;
    const jet=nearby(streams,8,px,pz);
    const ground=player.y-player.altitude;
    const chain=f[417]+f[418],cold=f[419]<0,age=f[35];
    const aloft=wake.valley?.front&&player.altitude>5&&n>chain;
    if(n&&(vortex||gravity||jet>=0||aloft))this.coast=1.1;
    else if(this.coast<=0)return 0;
    else this.coast-=dt;
    // If a quality step hides a tail of the pool, put its streak
    // velocities to rest before those instances return.
    const writes=Math.max(n,this.count);
    for(let i=this.flush?0:n;i<writes;i++){
      const k=tail+8*i;
      a[k+4]=a[k+5]=a[k+6]=0;
    }
    this.flush=false;this.count=n;
    const s=this.seeds;
    const relax=1-Math.exp(-7*dt);
    const air=scene.world.wind;
    for(let i=0;i<n;i++){
      if(i>=f[417]&&i<chain){const k=tail+8*i;a[k+4]=a[k+5]=a[k+6]=0;continue;}
      const j=4*i,k=tail+8*i;
      const pollen=i<f[417],box=pollen?14:18;
      const fit=pollen?this.fit.pollen:cold?this.fit.snow:this.fit.rain;
      const ox=pollen?px:f[32],oz=pollen?pz:f[34];
      const flowX=pollen?.24*Math.sin(age*1.6+s[j]*21):cold?.47*Math.sin(age+s[j+3]*32):0;
      const flowZ=pollen?.24*Math.cos(age+s[j+1]*31):cold?.47*Math.cos(age*1.1+s[j+2]*12):0;
      const x=ox+box*centre(s[j]+a[k]+(f[366]*fit-f[380]-ox+flowX)/box);
      const z=oz+box*centre(s[j+1]+a[k+1]+(f[367]*fit-f[381]-oz+flowZ)/box);
      const start=s[j+2]+a[k+2];
      const fall=cold?1.25+s[j+3]:12+5*s[j+3];
      const y=pollen?player.y+.12+3.2*wrap(start-age*(.041+.017*s[j+3])):
        f[33]-12*centre(start+age*fall/12);
      const h=Math.max(0,y-ground);
      const coupling=pollen?.86:cold?.74:.38;
      let tx=0,tz=0,ty=0,grip=0,dx=0,dz=0;
      if(!pollen&&aloft){
        tx=(a[1]-air[0])*fit;tz=(a[2]-air[1])*fit;
      }
      if(jet>=0){
        const qx=x-streams[jet],qz=z-streams[jet+1],r=streams[jet+2];
        const push=saturate(2-2*Math.sqrt(qx*qx+qz*qz)/r)*streams[jet+3]*saturate(1.5-h/r);
        tx+=push*streams[jet+4]*coupling;tz+=push*streams[jet+5]*coupling;
      }
      if(vortex){
        const c=columnAir(whirls,x,z,h,this.col,wake.map);
        dx=c[4];dz=c[5];grip=c[6]*coupling;
        tx+=c[0]*coupling;tz+=c[1]*coupling;ty+=c[2]*coupling;
      }
      if(gravity){
        const rx=x-g[0],rz=z-g[1],d=Math.sqrt(rx*rx+rz*rz);
        const weight=saturate((1.2-d/g[2])*2)*saturate(2.2-h/g[2])*coupling;
        if(weight>grip){
          const gather=g[4]===2;
          const turn=gather?Math.min(d*4.2,.4*g[3]):0;
          const radial=gather?clamp((.22*g[2]-d)*3,-.6*g[3],.4*g[3]):(g[4]?.21:-.08)*g[3];
          const w=weight/Math.max(.1,d);
          tx+=(rx*radial-rz*turn)*w;tz+=(rz*radial+rx*turn)*w;
          ty+=weight*(gather?clamp((.27*g[2]-h)*2,-7,9):(g[4]?-.4:.37)*g[3]);
          if(gather){dx=rx;dz=rz;grip=weight;}
        }
      }
      const gain=Math.max(relax,grip);
      let vx=a[k+4]+(tx-a[k+4])*gain,vz=a[k+6]+(tz-a[k+6])*gain;
      const vy=a[k+5]+(ty-a[k+5])*relax;
      let mx=vx*dt,mz=vz*dt;
      if(grip>0){
        const move=carryArc(this.arc,dx,dz,vx,vz,dt,grip);
        mx=move[0];mz=move[1];vx=move[2];vz=move[3];
      }
      a[k]=wrap(a[k]+mx/box);a[k+1]=wrap(a[k+1]+mz/box);
      a[k+2]=wrap(a[k+2]+vy*dt/(pollen?3.2:-12));
      if(this.coast>0){a[k+4]=vx;a[k+5]=vy;a[k+6]=vz;}
      else a[k+4]=a[k+5]=a[k+6]=0;
    }
    // The correction has already tilted the streak. Its base velocity
    // in the vertex shader must be the prevailing wind.
    if(aloft){a[1]=air[0];a[2]=air[1];}
    return tail+8*writes;
  }
}
