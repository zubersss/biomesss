// Rigid contact for loose masonry, timber and stone. A block turns freely
// in the air. On the ground its corners take the load, so it topples onto
// a face, rolls down a bank and holds on anything flatter than its grip.
// Mass cancels against the bed. All scratch space is fixed, nothing is
// allocated per frame.
import { CHIP_VERTICES } from './quarry.js';

const MAX=16;      // eight box corners, or the fourteen of a chip
const px=new Float64Array(MAX),py=new Float64Array(MAX),pz=new Float64Array(MAX);
const gap=new Float64Array(MAX),load=new Float64Array(MAX),aim=new Float64Array(MAX);
const fx=new Float64Array(MAX),fy=new Float64Array(MAX),fz=new Float64Array(MAX);
const touch=new Uint8Array(MAX);
const R=new Float64Array(9),I=new Float64Array(6);
export const GRIP=.62, SLICK=.13;

function axes(b){
  const x=b.qx,y=b.qy,z=b.qz,w=b.qw;
  R[0]=1-2*(y*y+z*z);R[1]=2*(x*y-z*w);R[2]=2*(x*z+y*w);
  R[3]=2*(x*y+z*w);R[4]=1-2*(x*x+z*z);R[5]=2*(y*z-x*w);
  R[6]=2*(x*z-y*w);R[7]=2*(y*z+x*w);R[8]=1-2*(x*x+y*y);
}
// Rotated corners, and the height the centre needs over the plane
// y = sx*x + sz*z that passes under it.
function corners(b,sx,sz){
  axes(b);
  const v=b.rock?b.chip:null,n=v?CHIP_VERTICES.length:8;
  let need=-Infinity;
  for(let i=0;i<n;i++){
    let a,c,d;
    if(v){a=v[i*3];c=v[i*3+1];d=v[i*3+2];}
    else{a=(i&1?.5:-.5)*b.w;c=(i&2?.5:-.5)*b.h;d=(i&4?.5:-.5)*b.d;}
    px[i]=R[0]*a+R[1]*c+R[2]*d;py[i]=R[3]*a+R[4]*c+R[5]*d;pz[i]=R[6]*a+R[7]*c+R[8]*d;
    gap[i]=sx*px[i]+sz*pz[i]-py[i];
    if(gap[i]>need)need=gap[i];
  }
  for(let i=0;i<n;i++)gap[i]=need-gap[i];
  return b.ey=need;
}
export function clearance(b,sx=0,sz=0){return corners(b,sx,sz);}

// Changes other forces made to the plain tumbling rate go to the axle.
export function absorb(b){
  const s=b.spin-b.spun;
  if(!s)return;
  b.wx+=s*b.uz;b.wz-=s*b.ux;b.wy+=.43*s;b.spun=b.spin;
}
export function turn(b,dt){
  absorb(b);
  const l=Math.sqrt(b.wx*b.wx+b.wy*b.wy+b.wz*b.wz);
  if(l>24){const k=24/l;b.wx*=k;b.wy*=k;b.wz*=k;}
  const h=.5*dt,x=b.wx*h,y=b.wy*h,z=b.wz*h;
  const a=b.qx,c=b.qy,d=b.qz,w=b.qw;
  let i=a+x*w+y*d-z*c,j=c+y*w+z*a-x*d,k=d+z*w+x*c-y*a,m=w-x*a-y*c-z*d;
  const n=1/Math.sqrt(i*i+j*j+k*k+m*m);
  b.qx=i*n;b.qy=j*n;b.qz=k*n;b.qw=m*n;
}
export function settleSpin(b){b.spin=b.spun=b.wx*b.uz-b.wz*b.ux;}
export function still(b){b.wx=b.wy=b.wz=b.spin=b.spun=0;}

function inertia(b){
  // A chipped stone fills about two thirds of its box.
  const s=b.rock?14:12,w=b.w*b.w,h=b.h*b.h,d=b.d*b.d;
  const x=s/(h+d),y=s/(w+d),z=s/(w+h);
  I[0]=R[0]*R[0]*x+R[1]*R[1]*y+R[2]*R[2]*z;
  I[1]=R[0]*R[3]*x+R[1]*R[4]*y+R[2]*R[5]*z;
  I[2]=R[0]*R[6]*x+R[1]*R[7]*y+R[2]*R[8]*z;
  I[3]=R[3]*R[3]*x+R[4]*R[4]*y+R[5]*R[5]*z;
  I[4]=R[3]*R[6]*x+R[4]*R[7]*y+R[5]*R[8]*z;
  I[5]=R[6]*R[6]*x+R[7]*R[7]*y+R[8]*R[8]*z;
}
// Impulse j along a unit vector n at corner i.
function push(b,i,nx,ny,nz,j){
  const x=py[i]*nz-pz[i]*ny,y=pz[i]*nx-px[i]*nz,z=px[i]*ny-py[i]*nx;
  b.vx+=nx*j;b.vy+=ny*j;b.vz+=nz*j;
  b.wx+=j*(I[0]*x+I[1]*y+I[2]*z);
  b.wy+=j*(I[1]*x+I[3]*y+I[4]*z);
  b.wz+=j*(I[2]*x+I[4]*y+I[5]*z);
}
function soft(i,nx,ny,nz){
  const x=py[i]*nz-pz[i]*ny,y=pz[i]*nx-px[i]*nz,z=px[i]*ny-py[i]*nx;
  return 1/(1+x*(I[0]*x+I[1]*y+I[2]*z)+y*(I[1]*x+I[3]*y+I[4]*z)+z*(I[2]*x+I[4]*y+I[5]*z));
}

// Bed contact at the current pose. Returns true while the bed carries it.
export function ground(b,height,sx,sz,dt,grip,bounce){
  const need=corners(b,sx,sz);
  if(b.y>height+need+.004)return false;
  if(b.y<height+need)b.y=height+need;
  inertia(b);
  const nn=1/Math.sqrt(1+sx*sx+sz*sz),nx=-sx*nn,ny=nn,nz=-sz*nn;
  const n=b.rock?CHIP_VERTICES.length:8;
  for(let i=0;i<n;i++){
    touch[i]=gap[i]<.018?1:0;load[i]=fx[i]=fy[i]=fz[i]=0;
    if(!touch[i])continue;
    const vn=nx*(b.vx+b.wy*pz[i]-b.wz*py[i])+ny*(b.vy+b.wz*px[i]-b.wx*pz[i])+nz*(b.vz+b.wx*py[i]-b.wy*px[i]);
    aim[i]=vn<-1.1?-bounce*vn:0;
  }
  for(let k=0;k<6;k++)for(let i=0;i<n;i++){
    if(!touch[i])continue;
    let vx=b.vx+b.wy*pz[i]-b.wz*py[i],vy=b.vy+b.wz*px[i]-b.wx*pz[i],vz=b.vz+b.wx*py[i]-b.wy*px[i];
    let vn=nx*vx+ny*vy+nz*vz;
    const before=load[i];
    load[i]=Math.max(0,before+(aim[i]-vn)*soft(i,nx,ny,nz));
    if(load[i]!==before)push(b,i,nx,ny,nz,load[i]-before);
    vx=b.vx+b.wy*pz[i]-b.wz*py[i];vy=b.vy+b.wz*px[i]-b.wx*pz[i];vz=b.vz+b.wx*py[i]-b.wy*px[i];
    vn=nx*vx+ny*vy+nz*vz;
    const tx=vx-nx*vn,ty=vy-ny*vn,tz=vz-nz*vn,t=Math.sqrt(tx*tx+ty*ty+tz*tz);
    let x=fx[i],y=fy[i],z=fz[i];
    if(t>1e-6){
      const j=t*soft(i,tx/t,ty/t,tz/t)/t;
      x-=tx*j;y-=ty*j;z-=tz*j;
    }
    // The whole step's friction at this corner stays inside the cone.
    const most=grip*load[i],size=Math.sqrt(x*x+y*y+z*z);
    if(size>most){const q=size>1e-12?most/size:0;x*=q;y*=q;z*=q;}
    const dx=x-fx[i],dy=y-fy[i],dz=z-fz[i],d=Math.sqrt(dx*dx+dy*dy+dz*dz);
    fx[i]=x;fy[i]=y;fz[i]=z;
    if(d>1e-9)push(b,i,dx/d,dy/d,dz/d,d);
  }
  // Turf and sand give a little, which stops a round stone rolling on.
  const roll=Math.pow(b.rock?.955:.94,dt*60);
  b.wx*=roll;b.wy*=roll;b.wz*=roll;
  return true;
}
// Resting on neighbours rather than the bed: lean toward the nearest face.
export function lean(b,dt){
  axes(b);
  let axis=0,most=0;
  for(let i=0;i<3;i++){const u=R[3+i]*(i===1?1.25:1);if(Math.abs(u)>Math.abs(most)){most=u;axis=i;}}
  const s=most<0?-1:1,x=s*R[axis],z=s*R[6+axis],k=9*dt;
  // (axis) x (up): the turn that brings the face level.
  b.wx-=z*k;b.wz+=x*k;
  const drag=Math.pow(.82,dt*60);
  b.wx*=drag;b.wy*=drag;b.wz*=drag;
}
// Rewound time also stands a block back on its bed joint.
export function upright(b,k){
  const l=Math.hypot(b.qy,b.qw)||1,s=b.qy*b.qy+b.qw*b.qw>0?1:0;
  b.qx-=b.qx*k;b.qz-=b.qz*k;
  b.qy+=(s*b.qy/l-b.qy)*k;b.qw+=(s*b.qw/l-b.qw)*k;
  const n=1/Math.hypot(b.qx,b.qy,b.qz,b.qw);
  b.qx*=n;b.qy*=n;b.qz*=n;b.qw*=n;
  still(b);
}
