// Build the optional snow pine using the same source for all views.
// LOLIPOP, CC BY 4.0. See site/assets/pine-credits.txt.
import { readFile, writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import assert from 'node:assert/strict';

const io = new NodeIO().registerExtensions([EXTTextureWebP]);
const root = new URL('../site/', import.meta.url);
const [bytes] = await Promise.all([readFile(new URL('collection/pine.glb',root)), MeshoptSimplifier.ready]);
const doc = await io.readBinary(new Uint8Array(bytes));
const clamp = (x,hi=1) => Math.min(hi,Math.max(0,x));
const unit = (x,y,z) => {const n=Math.hypot(x,y,z)||1;return [x/n,y/n,z/n]};
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const meshes = doc.getRoot().listNodes().filter(n=>n.getMesh());
const [wood, leaves] = meshes.map(node=>{
  const p=node.getMesh().listPrimitives()[0],mat=p.getMaterial(),card=mat.getAlphaMode()==='MASK';
  const verts=p.getAttribute('POSITION'), normals=p.getAttribute('NORMAL'), uv=p.getAttribute('TEXCOORD_0');
  const tx=node.getWorldMatrix();
  const points=[];
  for(let i=0;i<verts.getCount();i++) {
    const pos=verts.getElement(i,[]),norm=normals.getElement(i,[]);
    const transform=(a,w)=>[0,1,2].map(j=>tx[j]*a[0]+tx[4+j]*a[1]+tx[8+j]*a[2]+tx[12+j]*w);
    const [x,y,z]=transform(pos,1).map((v,c)=>c===1?v*.825-.12:v*.936);
    const [nx,ny,nz]=transform(norm,0),[u,v]=uv.getElement(i,[]);
    const [rx,,rz]=unit(x,0,z);
    const normal=card?unit(.5*nx+.62*rx,.33+.44*ny,.5*nz+.62*rz):unit(nx,ny,nz);
    const wind=clamp(y/11.4)*(card?.91:.61);
    const tone=clamp(.45+.17*Math.sin(y*4+x*.7+z*2.3));
    points.push([x,y,z,...normal,wind,(card?5:4)+tone,card?1-v:-1,card?u:0]);
  }
  return {points,mat,idx:new Uint32Array(p.getIndices().getArray()),card};
});
assert(!wood.card && leaves.card && wood.idx.length+leaves.idx.length===1253*3);

const rgba = image=>sharp(image).ensureAlpha().resize(512,512,{fit:'fill'}).raw().toBuffer();
const [albedo,normal] = await Promise.all([rgba(leaves.mat.getBaseColorTexture().getImage()),rgba(leaves.mat.getNormalTexture().getImage())]);
// One shared, packed branch layer. UV axes correspond to the existing
// leaf shader's (across, 1 - along). Preserve the cutout on lower mips.
const near = planes();
for(let i=0,j=0;i<albedo.length;i+=4,j+=3){
  near[0][j]=albedo[i]*.63;near[0][j+1]=albedo[i+1]*.71;near[0][j+2]=albedo[i+2]*.92;
  near[1][j]=normal[i];near[1][j+1]=normal[i+1];near[1][j+2]=215;
  near[2][j]=clamp(albedo[i+3]*1.12,255);near[2][j+1]=148;
}
function planes() { return Array.from({length:3},()=>Buffer.alloc(512*512*3)); }

// Orthographic, supersampled software rasterizer. All projections use the
// exact source tree. The middle layer includes only the needle clusters,
// leaving the trunk free to bend and take damage in the native tree batch.
function project(out, meshes, square, eye, center, radius, distant) {
  const [left,top,size]=square, W=size*2;
  const dir=unit(...eye), right=unit(dir[2]||1e-8,0,-dir[0]),up=cross(dir,right);
  const depth=new Float32Array(W*W).fill(-Infinity), rgb=new Uint8ClampedArray(W*W*6);
  const scale=W/(2*radius);
  for(const mesh of meshes){
    const pts=mesh.points.map(p=>{
      const r=[p[0]-center[0],p[1]-center[1],p[2]-center[2]];
      return [W*.5+dot(r,right)*scale,W*.5-dot(r,up)*scale,dot(r,dir),p[3],p[4],p[5],p[9],1-p[8]];
    });
    for(let k=0;k<mesh.idx.length;k+=3) {
      const a=pts[mesh.idx[k]],b=pts[mesh.idx[k+1]],c=pts[mesh.idx[k+2]];
      const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1];
      const det=dx*ey-dy*ex;
      if(Math.abs(det)<1e-7)continue;
      const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(W,Math.ceil(Math.max(a[0],b[0],c[0])));
      const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(W,Math.ceil(Math.max(a[1],b[1],c[1])));
      for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) {
        const X=x+.5-a[0],Y=y+.5-a[1];
        const B=(X*ey-Y*ex)/det,C=(Y*dx-X*dy)/det,A=1-B-C;
        if(A<0||B<0||C<0)continue;
        const at=y*W+x,z=A*a[2]+B*b[2]+C*c[2];
        if(depth[at]>=z)continue;
        const tex=4*(clamp(Math.floor(512*(A*a[6]+B*b[6]+C*c[6])),511)+512*clamp(Math.floor(512*(A*a[7]+B*b[7]+C*c[7])),511));
        if(mesh.card&&albedo[tex+3]<105)continue;
        depth[at]=z;
        for(let j=0;j<3;j++){
          rgb[6*at+j]=mesh.card?near[0][3*(tex/4)+j]:[94,74,54][j];
          rgb[6*at+3+j]=127.5*(1+A*a[3+j]+B*b[3+j]+C*c[3+j]);
        }
      }
    }
  }
  const offsets=[0,1,W,W+1],sum=new Float32Array(6);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let hits=0;sum.fill(0);
    for(const d of offsets){
      const p=(2*y*W+2*x)+d;
      if(depth[p]===-Infinity)continue;
      for(let i=0;i<6;i++)sum[i]+=rgb[6*p+i];
      hits++;
    }
    if(!hits)continue;
    const off=3*((top+y)*512+left+x);
    for(let j=0;j<3;j++){
      out[0][off+j]=sum[j]/hits;
      out[1][off+j]=distant?sum[3+j]/hits:(j===2?207:128);
    }
    out[2][off]=clamp(255*(hits/4)**.69,255);
    out[2][off+1]=distant?211:147;
  }
}

// Meshoptimizer collapses woody geometry alone. Keep the original leaf
// cards intact in the close mesh, including UVs and fine branch outlines.
function trunk(triangles) {
  const v=[],idx=[],remap=new Map();
  const pos=Float32Array.from(wood.points.flatMap(p=>p.slice(0,3)));
  const [indices]=MeshoptSimplifier.simplify(wood.idx,pos,3,triangles*3,.018,['Permissive']);
  for(const n of indices) {
    if(!remap.has(n)){remap.set(n,v.length/10);v.push(...wood.points[n]);}
    idx.push(remap.get(n));
  }
  return {v,idx,trunk:idx.length};
}
const close=trunk(280),middle=trunk(48);
const base=close.v.length/10;
for(const v of leaves.points)close.v.push(...v);
for(const j of leaves.idx)close.idx.push(j+base);
const mid=planes(),far=planes();
for(let i=0;i<4;i++){
  const angle=i*Math.PI/3;
  const d=i<3?[Math.sin(angle),0,Math.cos(angle)]:[0,1,0];
  const r=i<3?[d[2],0,-d[0]]:[1,0,0],u=cross(d,r);
  const left=i%2,top=i>>1,rad=4.1;
  project(mid,[leaves],[256*left,256*top,256],d,[0,7.47,0],rad,false);
  // Raise the centre of the overhead projection into the crown. A flat
  // sheet here would make a horizontal seam when seen from the ground.
  const start=middle.v.length/10,rows=i===3?2:1;
  for(let row=0;row<=rows;row++)for(let col=0;col<=2;col++){
    const a=col-1,b=2*row/rows-1;
    const skew=i===3?0:.38*(1-a*a)*Math.sin(i*1.7+b*2);
    const x=(a*r[0]+b*u[0])*rad+skew*d[0],z=(a*r[2]+b*u[2])*rad+skew*d[2];
    const y=i===3?10.65-4.25*Math.max(Math.abs(a),Math.abs(b)):7.47+b*rad;
    const n=unit(x*.45+.35*d[0],i===3?.72:.26+.18*b,z*.45+.35*d[2]);
    middle.v.push(x,y,z,...n,clamp(y/11.4)*.91,5.45,1-(top+(1-b)*.5)*.5,2+(left+(a+1)*.5)*.5);
    if(row&&col){
      const k=start+row*3+col;
      middle.idx.push(k-4,k-3,k-1,k-1,k-3,k);
    }
  }
}
// Inverse of hemiOctEncode. Reuse the game's existing radius, centre,
// orientation, normal convention and 8 x 8 grid for the distant pine.
for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const a=(x+.5)/4-1,b=(y+.5)/4-1,dx=(a+b)*.5,dz=(a-b)*.5;
  project(far,[wood,leaves],[x*64,y*64,64],[dx,1-Math.abs(dx)-Math.abs(dz),dz],[.113,5.753,-.307],6.591,true);
}
const pictures=await Promise.all([...near,...mid,...far].map((pixels,i)=>
  sharp(pixels,{raw:{width:512,height:512,channels:3}}).webp({quality:i%3===2?94:85,effort:5}).toBuffer()));
const header=[0x314e4950];
const chunks=[];
for(const mesh of [close,middle]){
  assert(mesh.idx.every(i=>i>=0&&i<mesh.v.length/10)&&mesh.v.every(Number.isFinite));
  header.push(mesh.v.length/10,mesh.idx.length,mesh.trunk);
  chunks.push(Buffer.from(new Float32Array(mesh.v).buffer),Buffer.from(new Uint16Array(mesh.idx).buffer));
  console.log(mesh.trunk/3,'wood +',(mesh.idx.length-mesh.trunk)/3,'leaf triangles');
}
const data=Buffer.concat([Buffer.from(new Uint32Array([...header,...pictures.map(p=>p.length)]).buffer),...chunks,...pictures]);
await writeFile(new URL('assets/pine-v1.bin',root),data);
console.log(data.length,'bytes');
