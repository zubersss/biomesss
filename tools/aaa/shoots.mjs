// Build the four leafy material layers for the existing tree meshes.
// Run from the repository root with node tools/aaa/shoots.mjs.
// Use the repository's Penumbra foliage for colour, fine relief and
// transmission. Grow twigs in local UV space. The petiole is always
// at (0.5,1) so one mesh edge can be pinned to the branch endpoint.
import { readFile,writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { readAtlas } from '../../src/gpu/forest-light.js';

const old=readAtlas(await readFile('site/assets/aaa/pen_forest_foliage_mobile.bin'),0x47464d42,3,12);
const n=512;
const types=[
  // layer, side shoots, leaves on each, length, width / length, midrib colour
  [0,12,10,72,.59,[76,132,43]],     // lobed oak
  [4,15,15,46,.39,[109,144,61]],   // paired leaflets on the thorn
  [6,13,12,61,.62,[111,154,52]],   // birch, shorter and saw toothed
  [9,11,10,78,.51,[45,121,58]],    // rainforest trees
];
const clamp=x=>Math.max(0,Math.min(255,Math.round(x)));
const curve=(a,b,c,t)=>(1-t)*((1-t)*a+t*b)+t*((1-t)*b+t*c);
const at=(p,t)=>[curve(p[0],p[2],p[4],t),curve(p[1],p[3],p[5],t)];
const tangent=(p,t)=>Math.atan2((1-t)*(p[3]-p[1])+t*(p[5]-p[3]),(1-t)*(p[2]-p[0])+t*(p[4]-p[2]));
async function bake([kind,count,leafCount,size,ratio,tone]){
  const [rgb,normal,mask]=await Promise.all(old[kind].map(buf=>sharp(buf).removeAlpha().raw().toBuffer()));
  const data=new Uint8ClampedArray(n*n*3),xyz=data.slice(),cut=data.slice();
  let seed=11473+kind;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const off=(x,y)=>3*(y*n+x);
  const twigs=[],leaves=[];
  const paired=kind===4;
  function grow(path,width,total,k,order){
    twigs.push({path,width});
    for(let i=0;i<total;i++){
      const side=(i%2===0?1:-1)*order;
      const f=paired?Math.floor(i/2)/Math.ceil(total/2):(i+random()*.32)/total;
      const t=.12+.84*f;
      const angle=tangent(path,t)+side*(1.17-.46*t+.34*(random()-.5));
      leaves.push({base:at(path,t),angle,length:size*k*(.77+random()*.38)*(1-.16*t),
        tilt:.56+.47*random(),light:.69+.36*random()+.12*t,curl:(random()-.5)*.30,z:random()*.6+.4*t});
    }
    leaves.push({base:at(path,.975),angle:tangent(path,1),length:.86*size*k,tilt:.85,light:1.15,curl:.035,z:.62});
  }
  const main=[256,512,238,308,268,64];
  grow(main,6,16,.86,1);
  for(let i=0;i<count;i++){
    const f=(i+.18*random())/count,t=.094+.846*f,side=i%2?1:-1;
    const [x,y]=at(main,t);
    const dx=side*(175+35*random())*(1-.68*Math.pow(f,2.45));
    const dy=(75+46*random())*Math.min(1,(y-70)/95);
    const p=[x,y,x+dx*.58,y-dy*.23,x+dx,y-dy];
    grow(p,2.75-f,leafCount,1-.20*f,side);
    if(f<.67){
      const [a,b]=at(p,.48);
      grow([a,b,a+.22*dx,b-dy*.47,a+.22*dx,b-dy*.87],1.6,5,.76,-side);
    }
  }
  for(const {path,width} of twigs){
    for(let i=0;i<=768;i++){
      const t=i/768,[x,y]=at(path,t),r=Math.max(.82,width*(1-.76*t));
      for(let b=Math.max(0,Math.floor(y-r));b<=Math.min(n-1,y+r);b++)
        for(let a=Math.max(0,Math.floor(x-r));a<=Math.min(n-1,x+r);a++){
          const d=Math.hypot(x-a,y-b);
          if(d>r)continue;
          const j=off(a,b),f=1-.42*d/r+.07*Math.sin(.7*i);
          data.set([115*f,80*f,43*f],j);xyz.set([128,140,168],j);cut.set([255,12,214],j);
        }
    }
  }
  // Paint back to front, one connected blade per leaf. Local normals
  // distinguish the two sides of the fold. Smaller veins follow the edge.
  leaves.sort((a,b)=>a.z-b.z);
  for(const {base:[x,y],angle,length:L,light,tilt,curl} of leaves){
    const dx=Math.cos(angle),dy=Math.sin(angle);
    const half=L*ratio*.5*tilt;
    let sx,sy;
    for(let tries=0;tries<50;tries++){
      sx=48+Math.floor(random()*416);sy=48+Math.floor(random()*416);
      if(mask[off(sx,sy)]>230&&rgb[off(sx,sy)+1]>40)break;
    }
    const pad=half+L*.19;
    const x0=Math.max(0,Math.floor(x+Math.min(0,L*dx)-pad));
    const y0=Math.max(0,Math.floor(y+Math.min(0,L*dy)-pad));
    const x1=Math.min(n-1,x+Math.max(0,L*dx)+pad);
    const y1=Math.min(n-1,y+Math.max(0,L*dy)+pad);
    for(let b=y0;b<=y1;b++)for(let a=x0;a<=x1;a++){
      const t=((a-x)*dx+(b-y)*dy)/L;
      if(t<0||t>=1)continue;
      const across=(b-y)*dx-(a-x)*dy-L*curl*t*t;
      const side=across>0?1:-1;
      const s=Math.max(0,(t-.095)/.905);
      let width=Math.pow(Math.sin(s*Math.PI),kind===6 ? .81:.68);
      if(kind===0)width*= (.84+.16*Math.sin(31*s+.63*side))*(.62+.76*s);
      if(kind===6)width*= (1.28-.68*s)*(.96+.04*Math.sin(87*s+.47*side));
      if(kind===9)width*=1.15-.4*s;
      const radius=Math.max(t<.20 ? .84:0,half*width);
      if(Math.abs(across)>radius||radius<=0)continue;
      const u=across/radius,v=Math.abs(u);
      const j=off(a,b);
      const index=off(sx+Math.round(across),sy+Math.round((t-.5)*L));
      const valid=mask[index]>195;
      const fibre=valid?Math.max(-.5,Math.min(.5,(rgb[index+1]-tone[1])/134)):0;
      const mid=Math.exp(-across*across*.95);
      const vein=Math.pow(.5+.5*Math.cos(s*35-Math.abs(across)*.59),9)*(1-v);
      const lum=light*(.91+.17*fibre+.09*u+.14*s+.30*mid+.115*vein-.12*v*v);
      const tint=(kind===4 ? .3:.18)*s;
      data[j]=clamp(tone[0]*lum*(1+tint));
      data[j+1]=clamp(tone[1]*lum);
      data[j+2]=clamp(tone[2]*lum*(1-.21*s));
      const bump=side*(.19+.28*v-.19*mid);
      xyz[j]=clamp(128-99*dy*bump+(valid ? .24*(normal[index]-128):0));
      xyz[j+1]=clamp(128+99*dx*bump+(valid ? .24*(normal[index+1]-128):0));
      xyz[j+2]=clamp(160+55*s+24*light+(valid ? .19*(normal[index+2]-160):0));
      cut[j]=255;cut[j+1]=clamp((valid ? .5*mask[index+1]:48)+84+31*s);cut[j+2]=178;
    }
  }
  let countOn=0;
  // Extend paint into transparent texels to remove black fringes at distance.
  const filled=new Uint8Array(n*n);
  for(let i=0;i<n*n;i++)if(cut[3*i]){filled[i]=1;countOn++;}
  for(let step=1;step<=7;step++){
    for(let i=0;i<n*n;i++){
      if(filled[i])continue;
      let from=-1;
      for(const k of [i-n,i+n,i-1,i+1])if(filled[k]&&filled[k]<=step){from=k;break;}
      if(from<0)continue;
      filled[i]=step+1;
      for(let c=0;c<3;c++){
        data[i*3+c]=data[from*3+c];xyz[3*i+c]=xyz[3*from+c];
        if(c>0)cut[i*3+c]=cut[from*3+c];
      }
    }
  }
  for(let i=0;i<n*n;i++)if(!filled[i]){data.set(tone,3*i);xyz.set([128,128,189],3*i);cut.set([0,122,178],3*i);}
  console.log(kind,leaves.length,'leaves, coverage',+(countOn/n/n).toFixed(3));
  const encode=(pixels,mask)=>sharp(Buffer.from(pixels.buffer),{raw:{width:n,height:n,channels:3}})
    .webp(mask?{lossless:true,effort:5}:{quality:89,effort:5}).toBuffer();
  return Promise.all([encode(data,false),encode(xyz,false),encode(cut,true)]);
}

const header=Buffer.alloc(64+types.length*12);
header.write('BMSP');header.writeUInt32LE(1,4);header.writeUInt32LE(n,12);header.writeUInt32LE(types.length,16);
const blocks=[];
for(const type of types)for(const stream of await bake(type)){
  header.writeUInt32LE(stream.length,64+4*blocks.length);blocks.push(stream);
}
await writeFile('site/assets/aaa/shoots_v1.bin',Buffer.concat([header,...blocks]));
