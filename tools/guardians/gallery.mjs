// node tools/guardians/gallery.mjs
// Orthographic portraits from the game vertex streams and pose matrices.
// This offline studio uses a key light, a cool rim and the models' emission.
// It incurs no render cost in the game.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { BOSSES } from '../../src/game/encounters.js';
import { BossPose, POSE_FLOATS } from '../../src/gpu/boss-rig.js';
import { buildBoss } from '../../src/gpu/boss-shapes.js';

const dest=fileURLToPath(new URL('../../site/guardians/guardians.webp',import.meta.url));
const W=480,H=400, w=2*W,h=2*H;
const raw={width:w,height:h,channels:3};
const views={
  prairie:[[.39,.13,.33],[.94,.15,.29],[-.13,.11,.51]],
  desert:[[-.33,.14,.47],[-.38,.66,.51],[.24,.11,.37]],
  snow:[[.4,.14,.24],[.94,.23,.18],[-.45,.50,.82]],
  jungle:[[-.31,.16,.59],[-.78,.24,.52],[.22,.15,.14]]
};
const sky=[[119,75,49],[130,64,38],[47,87,133],[39,96,77]];
const sat=x=>Math.max(0,Math.min(x,1));
const byte=x=>Math.round(255*sat(x/255));
const disk=(x,y)=>Math.exp(-(x*x+y*y));

// The same edge equations serve the camera and light depth buffers.
function raster(a,b,c,depth,fn){
  const [x,y,z]=a, [u,v,q]=b, [r,s,t]=c;
  const det=(v-s)*(x-r)+(r-u)*(y-s);
  if(Math.abs(det)<1e-6)return;
  const l=Math.max(0,Math.ceil(Math.min(x,u,r)));
  const right=Math.min(w-1,Math.max(x,u,r));
  const top=Math.max(0,Math.ceil(Math.min(y,v,s)));
  const bottom=Math.min(h-1,Math.max(y,v,s));
  for(let j=top;j<=bottom;j++)for(let i=l;i<=right;i++){
    const f=((v-s)*(i-r)+(r-u)*(j-s))/det;
    const g=((s-y)*(i-r)+(x-r)*(j-s))/det;
    if(f<0||g<0||f+g>1)continue;
    const d=z*f+q*g+t*(1-f-g),k=j*w+i;
    if(d>=depth[k])continue;
    depth[k]=d;
    if(fn)fn(k);
  }
}

async function portrait(spec,row){
  const {biome,index}=spec;
  const [yaw,pitch,time]=views[biome][index];
  const rig=buildBoss(biome,index),v=rig.vertices,bytes=new Uint8Array(v.buffer);
  const bone=new Float32Array(POSE_FLOATS);
  new BossPose().write(bone,rig,{...spec,x:0,y:0,z:0,yaw,action:'approach'},time);
  const co=Math.cos(pitch),si=Math.sin(pitch);
  function transform(i,normal=false){
    const m=12+16*v[i+3];
    if(normal)i+=4;
    const axis=k=>v[i]*bone[m+k]+v[i+1]*bone[m+4+k]+v[i+2]*bone[m+8+k]+(normal?0:bone[m+12+k]);
    const x=axis(0),y=axis(1),z=axis(2);
    return [x,co*y+si*z,-si*y+co*z];
  }

  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  const points=[];
  for(let i=0;i<v.length;i+=8){
    const p=transform(i);
    x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);
    y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);
    points.push(p);
  }
  const scale=Math.min(w*.86/(x1-x0),h*.84/(y1-y0));
  const depth=new Float32Array(w*h).fill(Infinity);
  const shadow=new Float32Array(w*h).fill(Infinity);
  const face=new Int32Array(w*h).fill(-1);
  const project=(x,y,z)=>[(x-.64*z)*.63+.185*w,(y-.92*z)*.63+.185*h,z];
  const light=[];
  for(const p of points){
    p[0]=w*.5+scale*(p[0]-(x0+x1)*.5);
    p[1]=h*.488+scale*((y0+y1)*.5-p[1]);
    p[2]*=scale;
    light.push(project(...p));
  }
  const normals=[];
  for(let i=0;i<points.length;i+=3){
    const n=transform(i*8,true);
    normals[i]=n;
    if(n[2]<0)raster(points[i],points[i+1],points[i+2],depth,k=>face[k]=i);
    raster(light[i],light[i+1],light[i+2],shadow);
  }

  const pixels=Buffer.alloc(w*h*3),emission=Buffer.alloc(w*h*3);
  const floor=.488+.5*(y1-y0)*scale/h;
  const colour=sky[row];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const cell=y*w+x,i=face[cell],dx=x/w-.5,dy=y/h-.5;
    if(i<0){
      const spot=.8*disk((dx+.085)*2.65,(dy+.06)*2.21)+.18*disk((dx-.12)*2.9,dy*1.8);
      const ground=index===2?0:disk(dx*2.3,(y/h-floor)*7);
      const shade=index===2?0:.78*disk(dx*4.1,(y/h-floor+.016)*21);
      for(let c=0;c<3;c++){
        pixels[3*cell+c]=byte((15+5*c+spot*colour[c]+ground*(20+.15*colour[c]))*(1-shade));
      }
      continue;
    }
    const [nx,ny,nz]=normals[i],d=depth[cell];
    const [u,t]=project(x,y,d);
    const key=sat((-.64*nx+.92*ny-nz)*.66);
    let exposed=0;
    for(let j=-1;j<=1;j++)for(let l=-1;l<=1;l++){
      const k=Math.round(t+j)*w+Math.round(u+l);
      if(!(shadow[k]<d-4))exposed+=1/9;
    }
    const edge=(1+nz)**2;
    const shine=sat(-.275*nx+.4*ny-.874*nz)**22;
    const rim=sat(.86*nx+.4*ny+.23*nz)**3;
    const ink=32*i+28,glow=bytes[ink+3]/255;
    for(let c=0;c<3;c++){
      const paint=(bytes[ink+c]/255)**2;
      const direct=(1.69-.20*c)*key*exposed;
      const fill=(.32+.067*c)*(.82+.35*ny);
      const spec=.125*shine*exposed+rim*(.13+.062*c)+(.043+.19*rig.light[c])*edge;
      const luminous=glow*(paint*2.8+.43*rig.light[c]);
      const value=paint*(fill+direct)+spec+luminous;
      pixels[3*cell+c]=byte(272*Math.sqrt(value/(1+.66*value)));
      emission[3*cell+c]=byte(220*luminous);
    }
  }
  const halo=await sharp(emission,{raw}).blur(17).raw().toBuffer();
  for(let i=0;i<halo.length;i++)pixels[i]=byte(pixels[i]+.46*halo[i]);
  return sharp(pixels,{raw}).resize(W,H).png().toBuffer();
}

const panels=[];
for(const [row,roster] of Object.values(BOSSES).entries()){
  for(const spec of roster){
    const input=await portrait(spec,row);
    panels.push({input,left:spec.index*W,top:row*H});
  }
}
const info=await sharp({create:{width:3*W,height:4*H,channels:3,background:'#101922'}})
  .composite(panels).webp({quality:91,effort:5}).toFile(dest);
console.log('Guardian gallery',info.width,info.height,info.size);
