// CPU continuation for the Penumbra material bake. The 64 tile cameras
// see the same crown, so neighbouring pixels can reuse illumination from
// the same voxel. Run offline. Nothing here runs on a player's phone.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {readAtlas} from '../../src/gpu/forest-light.js';

const W=512,M=W/8,N=112,N2=N*N,raysPerProbe=96;
const names='palm pine thorn broadleaf kapok douglas larch birch oak ponderosa leanpalm junglepalm alpine fir tamarack fern banana'.split(' ');
const clamp=x=>Math.min(1,Math.max(0,x));
const byte=x=>Math.round(255*clamp(x));
const normal=(x,y,z)=>{const r=Math.hypot(x,y,z)||1;return [x/r,y/r,z/r];};
const axes=Array.from({length:64},(_,k)=>{
  const p=((k%8)+.5)/4-1,q=((k>>3)+.5)/4-1;
  const x=(p+q)/2,z=(p-q)/2;
  const [a,b,c]=normal(x,1-Math.abs(x)-Math.abs(z),z);
  const [u,,v]=normal(c+.0001,0,-a);
  return [u,0,v,b*v,c*u-a*v,-b*u,a,b,c];
});
const sphere=Array.from({length:raysPerProbe},(_,k)=>{
  const y=1-(k+.5)*2/raysPerProbe;
  const radius=Math.sqrt(1-y*y),a=2.399963229728653*k;
  return [Math.cos(a)*radius,y,Math.sin(a)*radius];
});

// Resample only within a view. Even the last mip must not pick up
// pale leaf padding or shadows from the next camera.
function footprint(plane){
  const alpha=new Float32Array(W*W),high=new Float32Array(W*W);
  let visible=0;
  for(let i=0;i<alpha.length;i++){
    const a=plane[3*i]/255;
    alpha[i]=a;
    if(a>.425)visible++;
    const x=i%M,y=(i>>9)%M;
    let m=a;
    for(let v=y? -1:0;v<=+(y<M-1);v++)for(let u=x? -1:0;u<=+(x<M-1);u++)
      m=Math.max(m,plane[3*(i+v*W+u)]/255);
    high[i]=m;
  }
  let low=0,top=.72;
  for(let j=0;j<8;j++){
    let count=0;
    const k=.5*(low+top);
    for(let i=0;i<alpha.length;i++)count+=alpha[i]*1.065+k*(high[i]-alpha[i])>.425;
    if(count<=visible*1.14)low=k;else top=k;
  }
  let after=0;
  for(let i=0;i<alpha.length;i++){
    plane[3*i]=byte(alpha[i]*1.065+low*(high[i]-alpha[i]));
    if(plane[3*i]>108)after++;
    high[i]=.33*alpha[i]+.67*high[i];
  }
  assert(after>0 && after<=visible*1.45);
  return {alpha,high,before:visible,after};
}
function reconstruct(mask){
  const vol=new Float32Array(N*N2);
  const scale=M/N;
  const rows=axes.map(row=>row.map(a=>a*scale));
  // Backproject attenuated coverage into a soft visual hull.
  for(let k=0;k<64;k++){
    const [u,,v,r,s,t]=rows[k];
    const base=(k>>3)*M*W+(k&7)*M;
    for(let x=0;x<N;x++)for(let y=0;y<N;y++){
      const a=x+.5-N/2,b=y+.5-N/2;
      const half=Math.sqrt(N2*.2525-a*a-b*b);
      if(!(half>0))continue;
      const x0=M/2+u*a,y0=M/2-r*a-s*b,i=x*N2+y*N;
      for(let z=Math.ceil(N/2-.5-half);z<N/2-.5+half;z++){
        if(z<0||z>=N)continue;
        const c=z+.5-N/2;
        const cx=Math.floor(x0+v*c),cy=Math.floor(y0-t*c);
        if((cx>>>0)<M&&(cy>>>0)<M)vol[i+z]+=mask[base+cx+cy*W]/64;
      }
    }
  }
  let peak=0;
  const smooth=new Float32Array(vol.length);
  for(let x=1;x<N-1;x++)for(let y=1;y<N-1;y++)for(let z=1;z<N-1;z++){
    const i=x*N2+y*N+z;
    const d=(vol[i]*2+vol[i-1]+vol[i+1]+vol[i-N]+vol[i+N]+vol[i-N2]+vol[i+N2])*.125;
    smooth[i]=d;
    if(d>peak)peak=d;
  }
  return {vol:smooth,level:Math.min(.73,Math.max(.31,peak*.78))};
}

// Two segments per bounce. The first sees sky or a porous layer
// of leaves. For a hit, trace a second segment out to the sky and
// accumulate the light reflected back down into the crown.
function illumination(vol,level){
  const seen=new Uint8Array(vol.length),cache=new Float32Array(vol.length*5);
  const stats={probes:0,rays:0,hits:0};
  const cell=(x,y,z)=>(x|0)*N2+(y|0)*N+(z|0);
  function trace(x,y,z,dx,dy,dz){
    stats.rays++;
    for(let i=1;i<=2*N;i+=2){
      const a=x+dx*i,b=y+dy*i,c=z+dz*i;
      if(a<=1||a>=N-1||b<=1||b>=N-1||c<=1||c>=N-1)break;
      const id=cell(a,b,c);
      if(vol[id]>level)return id;
    }
    return 0;
  }
  function sample(id,x,y,z,nx,ny,nz){
    const pos=id*5;
    if(seen[id])return pos;
    seen[id]=1;
    stats.probes++;
    let total=0,sky=0,rebound=0,bx=0,by=0,bz=0;
    for(let k=0;k<raysPerProbe;k++){
      const [a,b,c]=sphere[k],cos=Math.max(0,nx*a+ny*b+nz*c);
      const weight=.19+.81*cos;
      const light=weight*(.26+.74*Math.max(0,b));
      total+=light;
      const hit=trace(x,y,z,a,b,c);
      if(!hit){
        sky+=light;bx+=light*a;by+=light*b;bz+=light*c;
        continue;
      }
      stats.hits++;
      const [u,v,w]=sphere[(37*k+id)%raysPerProbe];
      const hx=vol[hit-N2]-vol[hit+N2],hy=vol[hit-N]-vol[hit+N],hz=vol[hit-1]-vol[hit+1];
      const dir=(hx*a+hy*b+hz*c>0?-1:1)/Math.max(.0001,Math.sqrt(hx*hx+hy*hy+hz*hz));
      const side=(hx*u+hy*v+hz*w)*dir;
      const ray2=trace(Math.floor(hit/N2)+.5+hx*dir*1.8,Math.floor(hit/N)%N+.5+hy*dir*1.8,hit%N+.5+hz*dir*1.8,u,v,w);
      if(!ray2)rebound+=weight*(.26+.74*Math.max(0,v))*(side>0?1.08*side:-.42*side);
    }
    const inv=1/Math.max(.00001,Math.sqrt(bx*bx+by*by+bz*bz));
    cache[pos]=sky/total;cache[pos+1]=rebound/total;
    cache[pos+2]=bx*inv;cache[pos+3]=by*inv;cache[pos+4]=bz*inv;
    return pos;
  }
  return {stats,sample,cache};
}

function lightLayer(channels,conifer){
  const [colour,nrm,oc]=channels;
  const {alpha,high,before,after}=footprint(oc);
  const {vol,level}=reconstruct(high);
  const {stats,sample,cache}=illumination(vol,level);
  let n=0,sun=0,bounced=0;
  for(let i=0;i<W*W;i++){
    if(alpha[i]<.022)continue;
    const j=i*3,col=i%W,row=i>>9;
    const [u,,v,r,s,t,a,b,c]=axes[(row>>6)*8+(col>>6)];
    const px=((col%M+.5)/M-.5)*N,py=(.5-(row%M+.5)/M)*N;
    const x=N/2+px*u+py*r,y=N/2+py*s,z=N/2+px*v+py*t;
    let peak=0,id=0;
    for(let d=N/2;d>=-N/2;d--){
      const ax=x+d*a,ay=y+d*b,az=z+d*c;
      if(ax<=1||ay<=1||az<=1||ax>=N-1||ay>=N-1||az>=N-1)continue;
      const l=(ax|0)*N2+(ay|0)*N+(az|0);
      if(vol[l]>peak){peak=vol[l];id=l;}
      if(peak>=level)break;
    }
    if(!id||peak<.21)continue;
    let strength=clamp((peak-.21)/(level-.2));
    const [gx,gy,gz]=normal(vol[id-N2]-vol[id+N2],vol[id-N]-vol[id+N],vol[id-1]-vol[id+1]);
    const [nx,ny,nz]=normal(gx+a*.25,gy+b*.25,gz+c*.25);
    const ix=Math.floor(id/N2),iy=Math.floor(id/N)%N,iz=id%N;
    const o=sample(id,ix+.5+nx*1.5,iy+.5+ny*1.5,iz+.5+nz*1.5,nx,ny,nz);
    const open=cache[o],bounce=cache[o+1],old=oc[j+1]/255;
    n++;sun+=open;bounced+=bounce;
    const daylight=Math.min(1,.105+.89*open+.71*bounce);
    if(conifer)strength*=.68;
    oc[j+1]=byte(old+(daylight-old)*strength*.72);
    const bend=strength*.36;
    const line=normal((nrm[j]/127.5-1)*(1-bend)+cache[o+2]*bend,
      (nrm[j+1]/127.5-1)*(1-bend)+cache[o+3]*bend,
      (nrm[j+2]/127.5-1)*(1-bend)+cache[o+4]*bend);
    const lift=.82+.50*open;
    const leaf=clamp((colour[j+1]-colour[j])/24);
    for(let z=0;z<3;z++){
      nrm[j+z]=byte(.5+.5*line[z]);
      const scatter=z===1?1.28:z===0?.78:.66;
      const tint=(z===0?.055:z===1?-.014:-.064)+(z===0?.125:z===1?.052:.009)*open*open;
      const gain=1+strength*(Math.sqrt(lift+scatter*bounce)-1+tint*leaf);
      colour[j+z]=byte(colour[j+z]/255*gain);
    }
  }
  assert(n>0 && sun>0);
  // Grow padding into empty texels for mip filtering without expanding
  // their alpha. Do not cross the boundary between two cameras.
  for(let pass=0;pass<3;pass++){
    const prev=alpha.slice();
    for(let i=0;i<W*W;i++){
      if(prev[i]>.3)continue;
      const x=i%M,y=(i>>9)%M;
      let best=i;
      if(x>0&&prev[i-1]>prev[best])best=i-1;
      if(x<M-1&&prev[i+1]>prev[best])best=i+1;
      if(y>0&&prev[i-W]>prev[best])best=i-W;
      if(y<M-1&&prev[i+W]>prev[best])best=i+W;
      if(prev[best]<=.3)continue;
      alpha[i]=prev[best];
      for(let k=0;k<3;k++){
        colour[i*3+k]=colour[best*3+k];nrm[i*3+k]=nrm[best*3+k];
        if(k)oc[i*3+k]=oc[best*3+k];
      }
    }
  }
  return {...stats,samples:raysPerProbe,visible:n,before,after,visibility:+(sun/n).toFixed(4),indirect:+(bounced/n).toFixed(4)};
}

export async function crowns(folder){
  const result={};
  for(const [src,dest,count,version,offset] of [['forest_light.bin','forest_light_v2.bin',15,2,0],['fronds.bin','fronds_v2.bin',2,1,15]]){
    const input=readFileSync(new URL('../../site/assets/aaa/'+src,import.meta.url));
    const planes=readAtlas(input,input.readUInt32LE(),version,count,W);
    assert(planes,src);
    const header=Buffer.from(input.subarray(0,64+count*12)),parts=[header];
    for(let k=0;k<count;k++){
      const channels=await Promise.all(planes[k].map(p=>sharp(p).removeAlpha().raw().toBuffer()));
      const name=names[k+offset];
      const stats=lightLayer(channels,k>=12);
      result[name]={backend:'CPU volume',...stats};
      console.log(name,stats.rays,'rays',stats.visibility,'visible',stats.indirect,'indirect',stats.before,stats.after);
      for(let j=0;j<3;j++){
        const bytes=await sharp(channels[j],{raw:{width:W,height:W,channels:3}}).webp({quality:j===2?96:93,smartSubsample:true,effort:4}).toBuffer();
        header.writeUInt32LE(bytes.length,64+12*k+4*j);
        parts.push(bytes);
      }
    }
    const body=Buffer.concat(parts);
    writeFileSync(resolve(folder,dest),body);
    console.log(dest,body.length,createHash('sha256').update(body).digest('hex').slice(0,12));
  }
  return result;
}
