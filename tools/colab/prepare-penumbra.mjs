// Run node tools/colab/prepare-penumbra.mjs to reproduce the hybrid bake
// from the three recovered L4 packs shipped in site/assets/aaa. Supply a
// directory of raw materials for the first import. A complete Colab
// export with its own penumbra.json can also be packed directly. A v3
// refinement with reused surfaces goes to gpu_* and keeps the 1207 files.
// The notebook's full-resolution bark stays available for ?bark=1024.
// Precompute the 512 px bark for phones and keep the original files for A/B.
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {crowns} from './trace-crowns.mjs';
import {skies} from './trace-sky.mjs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {readAtlas} from '../../src/gpu/forest-light.js';

sharp.concurrency(1);
sharp.cache(false);
const dist=fileURLToPath(new URL('../../site/assets/aaa/',import.meta.url));
const source=name=>readFileSync(process.argv[2]?resolve(process.argv[2],name):resolve(dist,'pen_'+name));
const hash=b=>createHash('sha256').update(b).digest('hex');
const outputs=new Map();
const files=[
  'forest_bark_v2.bin','forest_foliage_v4.bin','forest_foliage_mobile.bin',
  'forest_light_v2.bin','fronds_v2.bin',
  ...['prairie','jungle','desert','snow'].map(s=>'atmosphere_'+s+'.bin')
];
const full=process.argv[2] && existsSync(resolve(process.argv[2],'penumbra.json'));
const receipt=full ? JSON.parse(source('penumbra.json')) : {
  version:2,mode:'Recovered L4 surfaces and local CPU lighting',
  notebook:'1a2372962e059e0e193a3395cca935ebdadd9324',
  materialLayers:{bark:6,leaves:12},
  sha256:{
    'forest_bark_v2.bin':'8d6e587428464619120c4205ac818ec4f53ec727a29f378ef736e2415c6ec792',
    'forest_foliage_mobile.bin':'7714d12e25464e7d6750710d1ccf915b944dc1648bef5b376d6454f3e2e9718b',
    'forest_foliage_v4.bin':'c9df308f52d48759a98712f91da1ca88416c360425581ac64b68ed99fe36579c'
  }
};
const materials=files.slice(0,3);
const gpu=full && receipt.version===3;
if(gpu){
  assert.equal(receipt.stage,'final','Refinement has not finished');
  assert.equal(receipt.materialSeconds,0,'Expected the recovered 18 surfaces');
  for(const name of materials){
    const current=readFileSync(resolve(dist,'pen_'+name));
    assert.equal(receipt.sha256[name],hash(current),'Different source material '+name);
  }
  for(const [name,c] of Object.entries(receipt.crowns)){
    assert.equal(c.backend,'CUDA volume');
    assert(c.samples>=1024 && c.probes>0 && c.rays===c.samples*c.probes,name);
    assert(c.visibility>0 && c.visibility<=1 && c.light>0 && c.light<=1,name);
  }
  for(const name of ['prairie','jungle','desert','snow']){
    const s=receipt.skies[name];
    assert(s.samples>=32768 && s.rays===s.samples*80*48*17,name);
    assert(s.dusk.every(x=>Number.isFinite(x)&&x>0) && s.moon.every(x=>Number.isFinite(x)&&x>0),name);
  }
}
if(!full && process.argv[2] && existsSync(resolve(process.argv[2],'surfaces.json'))){
  const part=JSON.parse(source('surfaces.json'));
  receipt.mode='Colab surface checkpoint and local CPU lighting';
  delete receipt.notebook;
  receipt.checkpoint={gpu:part.gpu,source:part.source,materialSeconds:part.materialSeconds};
  receipt.sha256=part.sha256;
}
assert.deepEqual(Object.keys(receipt.sha256).sort(),(full?[...files]:materials).sort());
for(const file of full?files:materials){
  const data=source(file);
  assert.equal(hash(data),receipt.sha256[file],file);
  outputs.set(file,data);
}
for(const [file,tag,ver,layers,size] of [
  ['forest_bark_v2.bin','BMBK',1,6,1024],
  ['forest_foliage_v4.bin','BMFG',3,12,1024],
  ['forest_foliage_mobile.bin','BMFG',3,12,512]
])assert(readAtlas(outputs.get(file),Buffer.from(tag).readUInt32LE(),ver,layers,size));
if(!full){
  const local=fileURLToPath(new URL('../../shots/penumbra/',import.meta.url));
  mkdirSync(local,{recursive:true});
  receipt.crowns=await crowns(local);
  receipt.skies=skies(local);
  for(const file of files.slice(3))outputs.set(file,readFileSync(resolve(local,file)));
}
assert.equal(Object.keys(receipt.crowns).length,17);
assert.equal(Object.keys(receipt.skies).length,4);
assert(readAtlas(outputs.get('fronds_v2.bin'),0x4e464d42,1,2,512));
for(const name of files.slice(5)){
  const data=outputs.get(name);
  assert.equal(data.length,32+80*48*17*4);
  assert.deepEqual([0,4,8,12,16].map(i=>data.readUInt32LE(i)),[0x53414d42,1,80,48,17]);
}

async function transform(name,dest,tag,version,count,side,processPlane){
  const bytes=outputs.get(name);
  const layers=readAtlas(bytes,Buffer.from(tag).readUInt32LE(),version,count,bytes.readUInt32LE(12));
  assert.ok(layers,name);
  const header=Buffer.from(bytes.subarray(0,64+12*count));
  header.writeUInt32LE(side,12);
  const parts=[header];
  for(let layer=0;layer<count;layer++)for(let plane=0;plane<3;plane++){
    const image=await processPlane(layers[layer][plane],layer,plane);
    header.writeUInt32LE(image.length,64+layer*12+plane*4);
    parts.push(image);
  }
  outputs.set(dest,Buffer.concat(parts));
}

if(!gpu)await transform('forest_bark_v2.bin','forest_bark_mobile.bin','BMBK',1,6,512,
  (data,layer,plane)=>sharp(data).removeAlpha().resize(512,512)
    .webp({quality:plane===0?93:96,smartSubsample:true,effort:5}).toBuffer());

// The far-tree shader squares albedo and then multiplies by ambient
// visibility. The volume bake already carries a diffuse response, so
// restore exposure on the open, upward-facing leaves before building
// the mips. Keep the measured normal, visibility and coverage unchanged.
const sat=x=>Math.min(1,Math.max(0,x));
const decode=data=>sharp(data).removeAlpha().raw().toBuffer();
async function expose(name,tag,version,count){
  const layers=readAtlas(outputs.get(name),Buffer.from(tag).readUInt32LE(),version,count,512);
  assert.ok(layers);
  await transform(name,name,tag,version,count,512,async(data,layer,plane)=>{
    const kapok=layer===4;
    if(plane!==0 || (!gpu && !kapok))return data;
    const [raw,nrm,mask]=await Promise.all([decode(data),...(gpu?[decode(layers[layer][1]),decode(layers[layer][2])]:[])]);
    const alpine=layer>=12;
    for(let i=0;i<raw.length;i+=3){
      const leaf=sat((raw[i+1]-raw[i])/32);
      if(kapok){
        // Pale buttresses turn to white specks in the smallest mips.
        const stem=sat((raw[i]-84)/48)*(1-leaf);
        raw[i]=Math.round(raw[i]*(1-.48*stem));
        raw[i+1]=Math.round(raw[i+1]*(1-.55*stem));
        raw[i+2]=Math.round(raw[i+2]*(1-.61*stem));
      }
      if(!gpu)continue;
      const up=sat((nrm[i+1]-96)/150);
      const visible=sat((mask[i+1]-61)/105);
      const open=visible*visible*(3-2*visible);
      const sun=open*(.42+.58*up);
      const lift=alpine ? .12+.20*sun : .21+.48*sun;
      const gain=1+lift*(.35+.65*sat((raw[i+1]-raw[i]+12)/28));
      raw[i]=Math.min(255,Math.round(raw[i]*(gain+.12*leaf*sun)));
      raw[i+1]=Math.min(255,Math.round(raw[i+1]*gain));
      raw[i+2]=Math.min(255,Math.round(raw[i+2]*(gain-.15*leaf*sun)));
    }
    return sharp(raw,{raw:{width:512,height:512,channels:3}})
      .webp({quality:95,lossless:alpine,smartSubsample:true,effort:5}).toBuffer();
  });
}
await expose('forest_light_v2.bin','BMIM',2,15);
if(gpu)await expose('fronds_v2.bin','BMFN',1,2);

const packed={};
for(const [name,bytes] of outputs){
  if(gpu && materials.includes(name))continue;
  const dest=(gpu?'gpu_':'pen_')+name;
  writeFileSync(new URL('../../site/assets/aaa/'+dest,import.meta.url),bytes);
  packed[dest]=hash(bytes);
  console.log(dest,bytes.length,packed[dest].slice(0,12));
}
const report=gpu?'results/penumbra-gpu.json':'results/penumbra.json';
writeFileSync(new URL(report,import.meta.url),JSON.stringify({...receipt,packed},null,2)+'\n');
