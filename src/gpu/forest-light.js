// Fifteen inputs but only twelve resident layers. Preserve the previous
// species order so the same instances, damage states and LODs survive.
export function forestLayers(buf,snow=false){
  if(!buf||buf.length<244)return null;
  const v=new DataView(buf.buffer,buf.byteOffset,buf.length);
  if(v.getUint32(0,true)!==0x4d494d42||v.getUint32(4,true)!==2||
      v.getUint32(12,true)!==512||v.getUint32(16,true)!==15||v.getUint32(20,true)!==8)return null;
  let off=244;
  const layers=[];
  for(let t=0;t<15;t++){
    const row=[];
    for(let i=0;i<3;i++){
      const n=v.getUint32(64+12*t+i*4,true);
      if(n<16||off+n>buf.length||v.getUint32(off,true)!==0x46464952||
         v.getUint32(off+8,true)!==0x50424557)return null;
      row.push(buf.subarray(off,off+n));off+=n;
    }
    layers.push(row);
  }
  if(off!==buf.length)return null;
  if(snow){layers[1]=layers[12];layers[5]=layers[13];layers[6]=layers[14];}
  return layers.slice(0,12);
}
