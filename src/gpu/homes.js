// Source and license in site/assets/village-credits.txt. Each building
// uses the same vertices and UVs for the original and the two lighter
// index ranges. Slot zero holds wells, tents and collapsed buildings.
const styles=[0,1,2,3,6];
export const homeRadius=100;
export function unpackVillage(buf) {
  const b=new DataView(buf);
  if(b.getUint32(0)!==0x484f4d31)throw Error('Unknown village pack');
  let offset=4;
  const people=[],houses={v:[],idx:[],ranges:[null]};
  for(let i=0;i<4+styles.length;i++){
    const person=i<4;
    const m=person?{v:[],idx:[]}:houses;
    const base=m.v.length/8,start=m.idx.length;
    const nv=b.getUint16(offset,true),ni=b.getUint16(offset+2,true);
    if(!nv || !ni || ni%3)throw Error('Bad village mesh size');
    offset+=4;
    for(let j=0;j<nv;j++,offset+=16){
      const scale=person?12000:3000;
      for(let a=0;a<6;a+=2)m.v.push(b.getInt16(offset+a,true)/scale);
      const uv=b.getUint32(offset+12,true);
      if(person){
        for(let a=6;a<=8;a++)m.v.push(b.getInt8(offset+a)/127);
        // Bit 23 distinguishes a mapped corner, low five bits name the limb.
        m.v.push(8388608+uv*32+b.getUint8(offset+9),b.getUint8(offset+10)*.01);
      }else{
        if(b.getUint8(offset+6)!==styles[i-4])throw Error('Unexpected house style');
        m.v.push(b.getUint8(offset+8),styles[i-4],b.getUint8(offset+7),uv,0);
      }
    }
    for(let k=0;k<ni;k++,offset+=2){
      const id=b.getUint16(offset,true);
      if(id>=nv)throw Error('Bad village index');
      m.idx.push(id+base);
    }
    if(person)people.push(m);
    else m.ranges.push({start,count:ni});
  }
  return {people,houses,strip:new Uint8Array(buf,offset)};
}

export function addHomeLods(houses,buf){
  const a=new Uint16Array(buf);
  if(a[0]!==0x484c||a[1]!==1||a[2]!==houses.v.length/8||a[3]!==houses.idx.length)
    throw Error('Village detail levels do not match buildings');
  let p=4;
  const idx=[],ranges=[];
  for(let i=0;i<styles.length*2;i++){
    const count=a[p++];
    if(!count||count%3||p+count>a.length||count>houses.ranges[i%styles.length+1].count)
      throw Error('Invalid village index range');
    ranges.push({start:houses.idx.length+idx.length,count});
    for(let j=0;j<count;j++){
      const v=a[p++];
      if(v>=a[2]||houses.v[v*8+4]!==styles[i%styles.length])throw Error('Invalid building vertex');
      idx.push(v);
    }
  }
  if(p!==a.length)throw Error('Extra village data');
  houses.idx.push(...idx);
  houses.ranges.push(...ranges);
}

export async function loadVillage(device,extended=false) {
  let bitmap,texture;
  try{
    const [r,detail]=await Promise.all([fetch('./assets/village-v1.bin'),
      extended ? fetch('./assets/village-lods.bin').catch(()=>null) : null]);
    if(!r.ok)throw Error('Village HTTP '+r.status);
    const {people,houses,strip}=unpackVillage(await r.arrayBuffer());
    if(detail?.ok){
      try{addHomeLods(houses,await detail.arrayBuffer());}
      catch(e){console.warn('Using full village models',e);}
    }
    bitmap=await createImageBitmap(new Blob([strip],{type:'image/webp'}),{colorSpaceConversion:'none'});
    if(bitmap.width!==768 || bitmap.height!==2048)throw Error('Bad village texture dimensions');
    texture=device.createTexture({label:'Village materials',size:[512,512,4],format:'rgba8unorm-srgb',mipLevelCount:10,
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
    for(let z=0;z<4;z++)for(let m=0;m<10;m++){
      const n=512>>m;
      const origin=[m?512:0,z*512+(m?512-2*n:0)];
      device.queue.copyExternalImageToTexture({source:bitmap,origin},{texture,mipLevel:m,origin:[0,0,z]},[n,n]);
    }
    return {people,houses,texture};
  }catch(e){
    texture?.destroy();
    console.warn('Using the built-in village models',e);
    return null;
  }finally{bitmap?.close();}
}

// The row cache and offsets are allocated once. Keep instance order stable
// within a style and never submit all the imported geometry for every house.
export class HomeRows {
  constructor(capacity,stride=16,levels=0) {
    this.stride=stride;
    this.levels=levels;
    this.data=new Float32Array(capacity*stride);
    this.slot=new Uint8Array(capacity);
    this.ends=new Uint32Array(1+styles.length*Math.max(1,levels));
  }
  sort(rows,count,x,y,z) {
    const {data,slot,ends,stride,levels}=this;
    ends.fill(0);
    for(let i=0;i<count;i++){
      const a=i*stride, dx=rows[a]-x, dy=rows[a+1]-y, dz=rows[a+2]-z;
      const d2=dx*dx+dy*dy+dz*dz;
      let style=rows[a+7];
      // A prairie hamlet often contains just one house type. Keep the
      // doorway facing the path, with a stable mix of two roof profiles.
      if(style===2 && rows[a+8]*7.13%1>.53)style=1;
      let j=1+styles.indexOf(style);
      if(levels){
        if(rows[a+9]>=.94)j=0;
        // A six metre wall spans about 20 and 8 pixels respectively
        // on the target phone. The texture's mips keep fading throughout.
        else if(j&&levels===3)j+=styles.length*(d2<132*132?0:d2<339*339?1:2);
      }else if(d2>=homeRadius*homeRadius||rows[a+9]>=.5)j=0;
      slot[i]=j;ends[j]++;
    }
    let at=0;
    for(let i=0;i<ends.length;i++){const n=ends[i];ends[i]=at;at+=n;}
    for(let i=0;i<count;i++){
      const dst=stride*ends[slot[i]]++;
      for(let k=0;k<stride;k++)data[dst+k]=rows[stride*i+k];
    }
    return data;
  }
}

export function localOutfit(rows,o){
  const fem=(rows[o+47]>>>9)&1;
  const child=(rows[o+11]&3)===1;
  return fem+((child || rows[o+5]*13.13%1>.5)?2:0);
}
