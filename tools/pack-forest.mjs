// Run after extracting forest_light.bin and forest-light.json from Colab.
// Keep the optical coverage, but extend colour and normal data into the
// newly occupied rim of the snow views. The original pack stored black
// outside each silhouette. Precompute this here to avoid runtime work.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {unpackPine} from '../src/gpu/pine.js';
const image=new URL('../site/assets/aaa/forest_light.bin',import.meta.url);
const info=new URL('colab/results/forest-light.json',import.meta.url);
const [raw,report,source]=await Promise.all([readFile(image),readFile(info,'utf8').then(JSON.parse),
  readFile(new URL('../site/assets/pine-v2.bin',import.meta.url))]);
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(raw),report.sha256,'Use the unmodified Colab binary');
assert.equal(sha(source),report.digests['pine-v2.bin']);
const {images}=unpackPine(source);
let cursor=244;
const parts=Array.from({length:45},(_,i)=>{
  const n=raw.readUInt32LE(64+4*i);
  return raw.subarray(cursor,(cursor+=n));
});
assert.equal(cursor,raw.length);
const decode=async bytes=>{
  const {data,info}=await sharp(bytes).removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.ok(info.width===512&&info.height===512&&info.channels===3);
  return data;
};
const queue=new Int32Array(4096);
const parent=new Int32Array(4096);
const repairs=[];
for(let t=0;t<3;t++){
  const i=36+t*3;
  const layer=t===0?8:11+t*3;
  const [rgb,normal,cover,original,needles]=await Promise.all([...parts.slice(i,i+3),images[layer],images[layer-1]].map(decode));
  // A solid envelope sees the sky even where an individual twig is
  // sheltered. Restore the measured within-branch detail before reducing
  // the views to a few pixels. The snow shader uses exposure on the tips.
  for(let k=0;k<cover.length;k+=3){
    if(original[k]<32)continue;
    const ao=178+1.42*(original[k+1]-191)+.76*(cover[k+1]-232);
    cover[k+1]=Math.max(66,Math.min(255,Math.round(ao)));
    for(let d=0;d<3;d++){
      normal[k+d]=Math.round(.66*normal[k+d]+.34*needles[k+d]);
      rgb[k+d]=Math.round(rgb[k+d]*(d===1?.91:.95));
    }
  }
  let repaired=0;
  for(let b=0;b<64;b++){
    const start=(b%8)*64+(b>>3)*64*512;
    const at=j=>3*(start+(j>>6)*512+(j&63));
    parent.fill(-1);
    let head=0,tail=0;
    for(let j=0;j<4096;j++){
      const k=at(j);
      if(original[k]>=122 && rgb[k]+rgb[k+1]+rgb[k+2]>62){
        parent[j]=j;queue[tail++]=j;
      }
    }
    assert.ok(tail>0,'empty '+t+' '+b+' '+start+' '+rgb.length+' '+original.length);
    const step=(from,j)=>{
      if(parent[j]!==-1)return;
      parent[j]=parent[from];queue[tail++]=j;
    };
    while(head<tail){
      const j=queue[head++];
      if(j%64>0)step(j,j-1);
      if(j%64<63)step(j,j+1);
      if(j>=64)step(j,j-64);
      if(j<4032)step(j,j+64);
    }
    for(let j=0;j<4096;j++){
      const k=at(j),from=at(parent[j]);
      if(k===from)continue;
      const f=Math.min(1,original[k]/145)*Math.min(1,(rgb[k]+rgb[k+1]+rgb[k+2])/140);
      const fill=(a,d)=>{a[k+d]=Math.round(a[from+d]*(1-f)+a[k+d]*f);};
      for(let ch=0;ch<3;ch++){fill(rgb,ch);fill(normal,ch);}
      fill(cover,1);
      if(f<.5 && cover[k]>=92)repaired++;
    }
  }
  repairs.push(repaired);
  // Preserve fine alpha boundaries and independent channels of the two
  // material maps. No chroma subsampling across adjacent branches.
  const layers=await Promise.all([rgb,normal,cover].map((pixels,k)=>
    sharp(pixels,{raw:{width:512,height:512,channels:3}})
      .webp(k?{lossless:true,effort:5}:{quality:95,smartSubsample:true}).toBuffer()));
  for(let j=0;j<3;j++)parts[i+j]=layers[j];
}
const header=Buffer.from(raw.subarray(0,244));
for(let i=0;i<45;i++)header.writeUInt32LE(parts[i].length,64+4*i);
const mobile=Buffer.concat([header,...parts]);
report.mobile={sha256:sha(mobile),repairs,bytes:mobile.length};
await Promise.all([writeFile(image,mobile),writeFile(info,JSON.stringify(report,null,2)+'\n')]);
console.log(report.mobile);
