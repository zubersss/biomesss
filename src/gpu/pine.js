// Optional snow trial. The normal load never requests the study asset.
// Preprocessed from the licensed gallery model by tools/pack-pine.mjs.
export function pineTrial(biome, query) {
  return biome === 'snow' && query.get('pine') === '1' && query.get('trees') !== 'block';
}

export function unpackPine(bytes) {
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const get=i=>dv.getUint32(4*i,true);
  if(bytes.length<64 || get(0)!==0x314e4950) throw Error('Bad pine header');
  let at=64;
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
  for(let i=7;i<16;i++){
    const length=get(i);
    if(length<16 || at+length>bytes.length)throw Error('Missing pine texture');
    images.push(bytes.subarray(at,at+length));
    at+=length;
  }
  if(at!==bytes.length)throw Error('Extra pine data');
  return {close,mid,images};
}

export async function readPine(fetchBin,decode,folSize,impSize) {
  try {
    const bytes=await fetchBin('./assets/pine-v1.bin',false);
    if(!bytes)return null;
    const {close,mid,images}=unpackPine(bytes);
    const maps=await Promise.all(images.map((b,i)=>decode(b,i<6?folSize:impSize)));
    return {close,mid,nearMaps:maps.slice(0,3),midMaps:maps.slice(3,6),farMaps:maps.slice(6)};
  } catch(error) {
    console.warn('Using original pine',error.message);
    return null;
  }
}
