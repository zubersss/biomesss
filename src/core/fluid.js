// BMFX stores a colour image and a density image for each 8 x 8 clip.
// Validate all eight slices before decoding any. WebGL needs only two layers.
export function fluidSlices(bytes) {
  if(!bytes || bytes.byteLength<96) return null;
  const h=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(h.getUint32(0,true)!==0x58464d42 || h.getUint32(4,true)!==1 ||
     h.getUint32(12,true)!==1024 || h.getUint32(16,true)!==4 ||
     h.getUint32(20,true)!==8 || h.getUint32(24,true)!==64) return null;
  const slices=[];
  let offset=96;
  for(let i=0;i<8;i++){
    const size=h.getUint32(64+4*i,true);
    if(size<12 || offset+size>bytes.length ||
       h.getUint32(offset,true)!==0x46464952 ||
       h.getUint32(offset+8,true)!==0x50424557) return null;
    slices.push(bytes.subarray(offset,offset+size));
    offset+=size;
  }
  return offset===bytes.length?slices:null;
}

export const fluidUrl='./assets/aaa/fluidfx_v2.bin';
