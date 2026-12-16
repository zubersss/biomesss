// Project the actual tropical understorey into the same hemispherical
// grid used for canopy lighting. Run node tools/understory.mjs.
import sharp from 'sharp';
import {readFile,writeFile} from 'node:fs/promises';
import {TREE_MESHES as trees} from '../src/gpu/plants.js';
const source=await readFile('site/assets/aaa/forest_foliage_v3.bin');
const size=source.readUInt32LE(12);
if(size!==1024||source.readUInt32LE(16)!==12)throw Error('Unexpected foliage layout');
const blocks=[];
let p=64+12*12;
for(let i=0;i<36;i++){
  const n=source.readUInt32LE(64+4*i);
  blocks.push(source.subarray(p,p+n));p+=n;
}
const unit=xyz=>{const length=Math.hypot(...xyz)||1;return xyz.map(a=>a/length);};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const clamp=x=>Math.min(255,Math.max(0,Math.round(x)));
const maps=[];
for(const [name,layer] of [['fern',3],['banana',5]]){
  const [colour,mask]=await Promise.all([0,2].map(i=>sharp(blocks[layer*3+i]).removeAlpha().raw().toBuffer()));
  const {v,idx}=trees.BUILD[name](),origin=trees.TREE_SPHERES[name],radius=origin[3];
  const side=192,n=side*side;
  const zbuf=new Float32Array(n),hi=new Float32Array(7*n);
  const atlas=Array.from({length:3},()=>Buffer.alloc(512*512*3));
  let covered=0;
  for(let view=0;view<64;view++){
    const i=view%8,j=view>>3;
    const u=(i+.5)/4-1,w=(j+.5)/4-1,x=(u+w)/2,z=(u-w)/2;
    const eye=unit([x,1-Math.abs(x)-Math.abs(z),z]);
    const R=unit([eye[2],0,-eye[0]]),U=[eye[1]*R[2],eye[2]*R[0]-eye[0]*R[2],-eye[1]*R[0]];
    const points=[];
    for(let k=0;k<v.length;k+=10){
      const pos=[v[k]-origin[0],v[k+1]-origin[1],v[k+2]-origin[2]];
      points.push([side*.5*(1+dot(pos,R)/radius),side*.5*(1-dot(pos,U)/radius),dot(pos,eye),...v.slice(k+3,k+10)]);
    }
    zbuf.fill(-Infinity);
    for(let h=0;h<idx.length;h+=3){
      const a=points[idx[h]],b=points[idx[h+1]],c=points[idx[h+2]];
      const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],D=dx*ey-dy*ex;
      if(Math.abs(D)<.00001)continue;
      const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(side,Math.ceil(Math.max(a[0],b[0],c[0])));
      const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(side,Math.ceil(Math.max(a[1],b[1],c[1])));
      for(let py=y0;py<y1;py++)for(let px=x0;px<x1;px++){
        const sx=px+.5-a[0],sy=py+.5-a[1],t=(sx*ey-sy*ex)/D,s=(dx*sy-dy*sx)/D;
        if(t<0||s<0||t+s>1)continue;
        const at=k=>a[k]+t*(b[k]-a[k])+s*(c[k]-a[k]);
        const q=py*side+px,depth=at(2);
        if(depth<=zbuf[q])continue;
        const card=a[8]>=0;
        const uv=card?3*(Math.floor(Math.min(1023,at(9)*size))*size+Math.floor(Math.min(1023,at(8)*size))):0;
        if(card&&mask[uv]<86)continue;
        const leaf=Math.floor(a[7])%2===1;
        zbuf[q]=depth;
        const off=q*7;
        const tone=.82+.20*(a[7]%1);
        for(let k=0;k<3;k++)hi[off+k]=card?colour[uv+k]*tone:(leaf?[88,122,41]:[103,83,53])[k];
        const N=unit([at(3),at(4),at(5)]);
        hi[off+3]=N[0];hi[off+4]=N[1];hi[off+5]=N[2];
        hi[off+6]=leaf?184+51*clamp(255*at(8))/255:147;
      }
    }
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      const v=[0,0,0,0,0,0,0];let k=0;
      for(let b=0;b<3;b++)for(let a=0;a<3;a++){
        const q=(y*3+b)*side+x*3+a;
        if(!Number.isFinite(zbuf[q]))continue;
        k++;for(let l=0;l<7;l++)v[l]+=hi[q*7+l];
      }
      const o=3*((64*j+y)*512+i*64+x);
      const norm=unit(v.slice(3,6));
      for(let l=0;l<3;l++){
        atlas[0][o+l]=k?clamp(v[l]/k):[55,91,30][l];
        atlas[1][o+l]=k?clamp(127.5+127.5*norm[l]):[127,255,127][l];
      }
      atlas[2][o]=clamp(k/9*340);
      atlas[2][o+1]=k?clamp(v[6]/k):166;
      atlas[2][o+2]=128;
      if(k>=3)covered++;
    }
  }
  console.log(name,covered/(512*512));
  maps.push(...await Promise.all(atlas.map((bytes,i)=>sharp(bytes,{raw:{width:512,height:512,channels:3}}).webp({quality:i?92:89}).toBuffer())));
}
const header=Buffer.alloc(88);
header.write('BMFN');header.writeUInt32LE(1,4);header.writeUInt32LE(512,12);header.writeUInt32LE(2,16);
maps.forEach((b,i)=>header.writeUInt32LE(b.length,64+i*4));
const file=Buffer.concat([header,...maps]);
await writeFile('site/assets/aaa/fronds.bin',file);
console.log(file.length,'bytes');
