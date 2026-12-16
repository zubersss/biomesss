// 4 local flows × open/sheltered × 9 heights × 13 distances.
// Profiles are radial, tangential, vertical and RMS speed. A straight
// jet uses along and across in place of radial and tangential.
import {packedColumns} from './column-pack.js';
import {columns} from './mobile.js';
export const columnBytes=columns ? Uint8Array.from(atob(packedColumns),c=>c.charCodeAt(0)) : null;
const mix=(x,y,t)=>x+(y-x)*t;

export function shelter(map,x,z){
  if(!map?.soil)return 0;
  const n=map.n,s=map.soil;
  const u=Math.max(0,Math.min(n-1,x/map.cell-.5)),v=Math.max(0,Math.min(n-1,z/map.cell-.5));
  const i=Math.min(n-2,u|0),j=Math.min(n-2,v|0);
  const a=4*(i+j*n)+3,b=a+4*n;
  const cover=mix(mix(s[a],s[a+4],u-i),mix(s[b],s[b+4],u-i),v-j);
  return Math.min(1,Math.max(0,cover*1.5));
}
export function columnCover(u,base,map,whirls,streams,b){
  // Sample cover once per active emitter. The particle shader reuses it
  // for the entire column, without sampling the ground for every leaf.
  for(let i=0;i<4;i++){
    const w=4*i,k=8*i;
    u[base+i]=whirls?.[w+3]>0?shelter(map,whirls[w],whirls[w+1]):0;
    u[base+4+i]=streams[k+3]>0?shelter(map,streams[k],streams[k+1]):0;
  }
  for(let i=0;i<8;i++){
    const k=12*i;
    u[base+8+i]=b[k+3]===4?shelter(map,b[k],b[k+1]):0;
  }
}

export function readColumn(out,mode,x,y,cover,src=columnBytes){
  const u=Math.min(12,Math.max(0,10*x));
  const v=8*Math.sqrt(Math.min(1,Math.max(0,y/2.4)));
  const i=Math.min(11,u|0),j=Math.min(7,v|0);
  let at=4*(mode*234+j*13+i);
  for(let c=0;c<4;c++,at++){
    const a=mix(mix(src[at],src[at+4],u-i),mix(src[at+52],src[at+56],u-i),v-j);
    const b=at+468;
    const e=mix(mix(src[b],src[b+4],u-i),mix(src[b+52],src[b+56],u-i),v-j);
    const f=mix(a,e,cover);
    out[c]=c===3?f/255:(f-128)/88;
  }
  return out;
}
