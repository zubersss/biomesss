import { dawn } from '../core/mobile.js';

// The snow world's own pines, from the licensed gallery model (packed by tools/pack-pine.mjs). They belong to the
// dawn look: asked for by name, or whenever that look is on. (Read from the address alone, as until build 1239, the
// normal game never had them once dawn stopped being typed: since build 1233 it is simply the default.)
export function pineTrial(biome, query, look = dawn) {
  return biome === 'snow' && (query.get('pine') === '1' ||
    ((look || query.get('dawn') === '1') && query.get('pine') !== '0')) && query.get('trees') !== 'block';
}

export function unpackPine(bytes) {
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const get=i=>dv.getUint32(4*i,true);
  if(bytes.length<64 || (get(0)!==0x314e4950 && get(0)!==0x324e4950))throw Error('Bad pine header');
  const canopy=get(0)===0x324e4950, end=canopy?25:16;
  let at=end*4;
  const mesh=k=>{
    const n=get(k),count=get(k+1),trunk=get(k+2);
    if(!n||n>4096||count%3||count>12000||trunk%3||!trunk||trunk>=count||
       at+n*40+count*2>bytes.length)throw Error('Bad pine mesh');
    const v=new Float32Array(bytes.buffer.slice(bytes.byteOffset+at,bytes.byteOffset+at+n*40));
    at+=n*40;
    const idx=Array.from(new Uint16Array(bytes.buffer.slice(bytes.byteOffset+at,bytes.byteOffset+at+count*2)));
    at+=count*2;
    if(!v.every(Number.isFinite)||idx.some(i=>i>=n))throw Error('Bad pine vertex');
    return {v,idx,trunk};
  };
  const close=mesh(1),mid=mesh(4),images=[];
  for(let i=7;i<end;i++){
    const length=get(i);
    if(length<16 || at+length>bytes.length)throw Error('Missing pine texture');
    images.push(bytes.subarray(at,at+length));
    at+=length;
  }
  if(at!==bytes.length)throw Error('Extra pine data');
  return {close,mid,images,canopy};
}

export async function readPine(fetchBin,decode,folSize,impSize,canopy=false,lazyFar=false) {
  try {
    const bytes=await fetchBin(canopy?'./assets/pine-v2.bin':'./assets/pine-v1.bin',false);
    if(!bytes)return null;
    const pack=unpackPine(bytes);
    if(pack.canopy!==canopy)throw Error('Unexpected pine version');
    const {close,mid,images}=pack;
    const maps=await Promise.all(images.map((b,i)=>i<6||(i>=9&&i<12)?decode(b,folSize):
      lazyFar?null:decode(b,impSize)));
    const foliage={5:maps.slice(0,3),2:maps.slice(3,6)},far={};
    if(canopy)foliage[4]=maps.slice(9,12);
    // Skip up to nine 512px decodes when the traced atlas is present.
    const slots=canopy?{1:6,5:12,6:15}:{1:6};
    if(!lazyFar)for(const k in slots)far[k]=maps.slice(slots[k],slots[k]+3);
    function fallback(t){
      const i=slots[t];
      return i===undefined?null:Promise.all(images.slice(i,i+3).map(b=>decode(b,impSize)));
    }
    return {close,mid,canopy,foliage,far,fallback};
  } catch(error) {
    console.warn('Using original pine',error.message);
    return null;
  }
}

// The gallery pine's stem stands this far to one side of the spot it is planted on, m at size 1.
export const PINE_STEM=.58;

// Replace only the closed cones of the two middle meshes. The native
// trunks keep their roots, indices and damage behaviour. The four UV
// islands are shared with the pine template. The top is the last 9 verts.
export function firCrown(mesh,template,larch) {
  const v=mesh.v,idx=mesh.idx;
  idx.length=mesh.trunk;
  const base=v.length/10,first=template.idx[template.trunk];
  const end=template.v.length/10;
  for(let i=first;i<end;i++){
    const [x,y,z,nx,ny,nz,,,,u]=template.v.subarray(i*10,i*10+10);
    const top=i>=end-9;
    const radius=top?4.8/3.86:7.4/4.93;
    const scale=radius*(larch?.60:1);
    const dy=top?19.05-(10.65-y)*2.65:12.5+(y-6.82)*radius;
    const h=larch?1.7+(dy-5.6)*(11.3/13.8):dy;
    v.push((x+PINE_STEM)*scale,h,z*scale,nx,ny,nz,Math.min(.93,h/(larch?13:19.4)),larch?21.45:19.45,template.v[i*10+8],u);
  }
  for(let i=template.trunk;i<template.idx.length;i++)idx.push(base+template.idx[i]-first);
  return mesh;
}

// The same tree close by, for the two tall kinds: this kind's own trunk and roots, with the pine's near limbs and
// boughs on it, stretched to where firCrown puts the middle ones, so a tree keeps its outline as you walk up to it.
// Until build 1240 the near fir and larch were closed green cones with white tiers over them, next to pines made of
// needles. (own: the kind's near mesh, whose trunk is kept.)
export function firClose(own,template,larch) {
  const {v,idx,trunk}=template,radius=7.4/4.93,scale=radius*(larch?.60:1);
  const out=Array.from(own.v),list=own.idx.slice(0,own.trunk),bark=[],boughs=[];
  const place=new Map();
  const at=(i,wood)=>{
    if(place.has(i))return place.get(i);
    const j=i*10,n=out.length/10,dy=12.5+(v[j+1]-6.82)*radius,h=larch?1.7+(dy-5.6)*(11.3/13.8):dy;
    // Six more marks a near bough of these kinds for the shader, over the pine's own two halves of its picture.
    out.push((v[j]+PINE_STEM)*scale,h,v[j+2]*scale,v[j+3],v[j+4],v[j+5],wood?Math.min(.9,h/(larch?13:19.4)):v[j+6],
      (larch?20:18)+(wood?0:1)+v[j+7]%1,v[j+8],v[j+9]+(wood?0:6));
    place.set(i,n);return n;
  };
  for(let i=0;i<idx.length;i+=3){
    const wood=i<trunk;
    // (the pine's own stem below its first boughs would stand beside this trunk)
    if(wood&&Math.min(v[idx[i]*10+1],v[idx[i+1]*10+1],v[idx[i+2]*10+1])<2.6)continue;
    (wood?bark:boughs).push(at(idx[i],wood),at(idx[i+1],wood),at(idx[i+2],wood));
  }
  return {v:out,idx:list.concat(bark,boughs),trunk:list.length+bark.length};
}
