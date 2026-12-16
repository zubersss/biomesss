// Validate every WebP span before handing any of them to the decoder.
export function readAtlas(buf,magic,version,n,size=512){
  let off=64+n*12;
  if(!buf||buf.length<off)return null;
  const v=new DataView(buf.buffer,buf.byteOffset,buf.length);
  if(v.getUint32(0,true)!==magic||v.getUint32(4,true)!==version||
      v.getUint32(12,true)!==size||v.getUint32(16,true)!==n||
      (n===15&&v.getUint32(20,true)!==8))return null;
  const layers=[];
  for(let t=0;t<n;t++){
    const row=[];
    for(let i=0;i<3;i++){
      const n=v.getUint32(64+12*t+i*4,true);
      if(n<16||off+n>buf.length||v.getUint32(off,true)!==0x46464952||
         v.getUint32(off+8,true)!==0x50424557)return null;
      row.push(buf.subarray(off,off+n));off+=n;
    }
    layers.push(row);
  }
  return off===buf.length?layers:null;
}
export const frondLayers=buf=>readAtlas(buf,0x4e464d42,1,2);
// Fifteen inputs but only twelve resident layers. Preserve the previous
// species order so the same instances, damage states and LODs survive.
export function forestLayers(buf,snow=false){
  const layers=readAtlas(buf,0x4d494d42,2,15);
  if(!layers)return null;
  if(snow){layers[1]=layers[12];layers[5]=layers[13];layers[6]=layers[14];}
  return layers.slice(0,12);
}
