import {readAtlas} from './forest-light.js';

function isAtmosphere(bytes){
  if(!bytes || bytes.length!==32+80*48*17*4)return false;
  const h=new DataView(bytes.buffer,bytes.byteOffset,32);
  return [0x53414d42,1,80,48,17].every((x,i)=>h.getUint32(i*4,true)===x);
}

// Both bakes use the sun's local frame and 17 dusk-to-moon slices.
export function atmosphere(bytes,device){
  if(!isAtmosphere(bytes))return null;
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

// Pick files once at world load. Keep the same array sizes and samplers.
// A missing or partial download falls back independently for each material.
export function lightingPacks(read,prefer){
  const used=[];
  async function atlas(label,file,tag,version,size,count,previous){
    if(prefer){
      const data=await woodland(read,'pen_'+file,tag,version,size,count,()=>null);
      if(data){used.push(label);return data;}
    }
    // The local bake only has 512 px layers. Larger sheets keep the
    // original 1024 px fallback when explicitly requested.
    return size===512 ? woodland(read,file,tag,version,size,count,previous) : previous();
  }
  async function sky(biome){
    const file='atmosphere_'+biome+'.bin';
    if(prefer){
      const data=await read('./assets/aaa/pen_'+file,false);
      if(isAtmosphere(data)){used.push('sky');return data;}
    }
    return read('./assets/aaa/'+file,false);
  }
  return {atlas,sky,used};
}
