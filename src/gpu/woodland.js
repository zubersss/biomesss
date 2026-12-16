import {readAtlas} from './forest-light.js';

// tools/airpath.mjs uses the sun's local frame. The third texture
// coordinate follows the existing dusk-to-moon transition continuously.
export function atmosphere(bytes,device){
  if(!bytes || bytes.length!==32+80*48*17*4)return null;
  const h=new DataView(bytes.buffer,bytes.byteOffset,32);
  if(![0x53414d42,1,80,48,17].every((x,i)=>h.getUint32(i*4,true)===x))return null;
  const size=[80,48,17];
  const tex=device.createTexture({label:'twilight scattering',size,dimension:'3d',format:'rgba8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  device.queue.writeTexture({texture:tex},bytes.subarray(32),{bytesPerRow:320,rowsPerImage:48},size);
  return tex;
}

// A failed, truncated or wrong pack must leave the earlier model usable.
// Each layer holds albedo, normals and coverage in separate WebP streams.
export async function woodland(read,file,tag,version,size,count,fallback){
  const b=await read('./assets/aaa/'+file,false);
  const magic=tag.charCodeAt(0)|(tag.charCodeAt(1)<<8)|(tag.charCodeAt(2)<<16)|(tag.charCodeAt(3)<<24);
  return readAtlas(b,magic,version,count,size)?b:fallback();
}
