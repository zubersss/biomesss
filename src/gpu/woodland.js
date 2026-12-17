import {readAtlas} from './forest-light.js';

function isAtmosphere(bytes){
  if(!bytes || bytes.length!==32+80*48*17*4)return false;
  const h=new DataView(bytes.buffer,bytes.byteOffset,32);
  return [0x53414d42,1,80,48,17].every((x,i)=>h.getUint32(i*4,true)===x);
}

// Integrate the same radiance seen in the sky onto up-facing surfaces
// and vertical surfaces. Height is sin(elevation) = v² in the bake, so
// the solid angle per step scales with v. Azimuth spans half the dome
// mirrored around the solar bearing. Average the vertical response over
// all surface bearings. The sun disc is already a separate direct light.
export function skyIrradiance(bytes){
  if(!isAtmosphere(bytes))return null;
  const light=new Float32Array(17*6);
  let upSum=0,sideSum=0;
  for(let row=1;row<48;row++){
    const v=row/47,h=v*v;
    const area=(row===47 ? .5 : 1)*v;
    const up=h*area,side=Math.sqrt(1-h*h)*area;
    upSum+=up;sideSum+=side;
    for(let slice=0;slice<17;slice++){
      const offset=32+(slice*48+row)*320,j=slice*6;
      let r=0,g=0,b=0;
      for(let x=0;x<80;x++){
        const p=offset+x*4,w=(x===0||x===79) ? .5 : 1;
        r+=w*bytes[p]**2;g+=w*bytes[p+1]**2;b+=w*bytes[p+2]**2;
      }
      light[j]+=r*up;light[j+1]+=g*up;light[j+2]+=b*up;
      light[j+3]+=r*side;light[j+4]+=g*side;light[j+5]+=b*side;
    }
  }
  for(let i=0;i<light.length;i++){
    light[i]/=79*255**2*(i%6<3?upSum:2*sideSum);
  }
  return light;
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
export function lightingPacks(read,prefer,gpuLight=false){
  const used=[],colab=[];
  async function atlas(label,file,tag,version,size,count,previous){
    if(prefer){
      if(gpuLight && (label==='crowns' || label==='fronds')){
        const data=await woodland(read,'gpu_'+file,tag,version,size,count,()=>null);
        if(data){colab.push(label);return data;}
      }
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
      if(gpuLight){
        const data=await read('./assets/aaa/gpu_'+file,false);
        if(isAtmosphere(data)){colab.push('sky');return data;}
      }
      const data=await read('./assets/aaa/pen_'+file,false);
      if(isAtmosphere(data)){used.push('sky');return data;}
    }
    return read('./assets/aaa/'+file,false);
  }
  return {atlas,sky,used,colab};
}
