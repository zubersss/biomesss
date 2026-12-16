// BMRT v2/v3/v4. Near and far lighting occupy the existing GI binding. Keep the
// cached compressed-delta buffer untouched when loading the same map again.
const giBytes=(512**2+1024**2)*8, lutBytes=32**3*4, layer=512**2*4;
function decode(buf,start,n,stride) {
  const a=new Uint8Array(buf.subarray(start,start+n));
  for(let i=stride;i<n;i++)a[i]+=a[i-stride];
  return a;
}
export function readRadiance(buf,biome){
  if(!buf||buf.byteLength<64)return null;
  const v=new DataView(buf.buffer,buf.byteOffset,64);
  const version=v.getUint32(4,true), path=version===4, valley=version===3||path;
  if(!valley&&version!==2)return null;
  const start=64+giBytes+lutBytes;
  if(buf.byteLength!==start+(valley?4.5:4)*layer+(path?giBytes/8:0))return null;
  const header=[0x54524d42,version,512,1024,32,9216,3072];
  if(!header.every((x,i)=>v.getUint32(4*i,true)===x))return null;
  if(String.fromCharCode(...buf.subarray(40,56)).replace(/\0+$/,'')!==biome)return null;
  const sun=new Float32Array([v.getFloat32(28,true),v.getFloat32(32,true),v.getFloat32(36,true),1]);
  if(!(Math.abs(Math.hypot(sun[0],sun[1],sun[2])-1)<.002))return null;
  const windRaw=decode(buf,start,(valley?3:4)*layer,4);
  return {giN:1024,windN:512,windLayers:valley?3:4,lutN:32,worldSize:21504,giGain:2,windMax:24,upMax:10,
    giInterleaved:new Uint32Array(decode(buf,64,giBytes,8).buffer),
    lutRaw:decode(buf,64+giBytes,lutBytes,4),windRaw,
    aloft:valley?decode(buf,start+3*layer,layer*1.5,4):null,
    sunPath:path?buf.subarray(start+4.5*layer):null,
    bakeSun:sun};
}
