// The spiral is a moving air mass. Positions and velocities use the
// same local rotation so tangential motion does not leak into radius.
// x,z,radius,speed per source. The caller owns the scratch arrays.
import {clamp,smoothstep} from './math.js';
import {columns} from './mobile.js';
import {shelter,readColumn} from './columns.js';
const section=new Float32Array(4);

// A change in wind speed changes the next increment, never the angle
// travelled so far. Pack material, quantised cloud cover and current
// rotation into the existing per-column word.
export function spinWord(phase,i,whirls,dt,kind,roof){
  const speed=whirls[4*i+3],r=whirls[4*i+2];
  if(speed<=0){phase[i]=0;return kind;}
  const turns=clamp(speed/Math.max(.7*Math.PI*r,1),.07,1.53);
  phase[i]=(phase[i]+turns*dt)%1;
  return kind+(Math.round(clamp(roof,0,1)*32)+phase[i])/64;
}

export function columnAir(sources,x,z,height,out,map=null){
  out.fill(0);
  if(!sources)return out;
  for(let j=0;j<16;j+=4){
    const speed=sources[j+3],R=sources[j+2];
    if(!(speed>0&&R>0))continue;
    const dx=x-sources[j],dz=z-sources[j+1],r2=dx*dx+dz*dz;
    if(r2>=1.3225*R*R)continue;
    const d=Math.sqrt(r2),t=clamp(height/clamp(2.6*R,16,260),0,1.2);
    const f=(1-smoothstep(.5,1,d/(1.15*R)))*(1-smoothstep(.83,1.2,t));
    const grip=f*smoothstep(2,14,speed);
    if(grip>out[6]){out[4]=dx;out[5]=dz;out[6]=grip;}
    const ring=R*(.192+.47*t);
    let tangent=Math.min(11*d,speed*Math.min(d/Math.max(.3,ring),ring/Math.max(.3,d)));
    let radial=clamp((ring-d)*4,-speed*.72,speed*.57);
    let rise=speed*.35*(1-.69*smoothstep(.46,1.04,t));
    if(columns){
      const a=readColumn(section,0,d/Math.max(.1,R),height/Math.max(.1,R),shelter(map,sources[j],sources[j+1]));
      tangent+=.29*(Math.min(11*d,speed*Math.max(0,a[1]))-tangent);
      radial+=clamp(a[0]*speed,-3,3)*.55;
      // Preserve the initial lift through ground drag, then let the
      // measured updraft take over as the funnel widens.
      rise+=.36*smoothstep(.04,.29,t)*(speed*clamp(a[2],-.05,.55)-rise);
    }
    const m=f/Math.max(.08,d);
    out[0]+=(dx*radial-dz*tangent)*m;
    out[1]+=(dz*radial+dx*tangent)*m;
    out[2]+=rise*f;
    out[3]+=f;
  }
  return out;
}

// Same tangent half-angle rotation as the particle kernel. Return the
// displacement first, then the velocity in the new frame.
export function carryArc(out,dx,dz,vx,vz,dt,grip){
  const x=vx*dt,z=vz*dt,D=Math.max(.0025,dx*dx+dz*dz);
  const h=clamp(.5*(dx*z-dz*x)/D,-.65,.65);
  const s=2*h/(1+h*h),c=1-h*s;
  const radial=Math.max(.04,1+(dx*x+dz*z)/D);
  out[0]=x+grip*((dx*c-dz*s)*radial-dx-x);
  out[1]=z+grip*((dz*c+dx*s)*radial-dz-z);
  out[2]=vx+grip*(vx*c-vz*s-vx);
  out[3]=vz+grip*(vz*c+vx*s-vz);
  return out;
}
