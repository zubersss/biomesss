import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {atmosphere,woodland} from '../../src/gpu/woodland.js';
import {frondLayers,forestLayers} from '../../src/gpu/forest-light.js';

globalThis.location={search:'?dawn=1'};
const {skyPass,SKY_PASS}=await import('../../src/gpu/wgsl/terrain.js');
assert.ok(!SKY_PASS.includes('tAtmos'));
const lit=skyPass(true);
assert.equal(lit.match(/textureSampleLevel\(tAtmos/g)?.length,1);
assert.ok(lit.includes('fn nightSky')&&!lit.includes('undefined'));
assert.equal(skyPass(),SKY_PASS);
const hashes=JSON.parse(readFileSync(new URL('../woodlights.json',import.meta.url)));
const read=file=>{
  const raw=readFileSync(new URL('../../site/assets/aaa/'+file,import.meta.url));
  assert.equal(createHash('sha256').update(raw).digest('hex'),hashes[file]);
  return raw;
};
const params=[
  ['forest_bark_mobile.bin','BMBK',1,512,6],
  ['forest_foliage_mobile.bin','BMFG',3,512,12],
  ['forest_light_v2.bin','BMIM',2,512,15],
  ['fronds_v2.bin','BMFN',1,512,2],
];
for(const [file,tag,version,size,count] of params){
  const raw=read(file);
  let attempts=0;
  const load=data=>woodland(async(path,gzip)=>{
    assert.equal(path,'./assets/aaa/'+file);assert.equal(gzip,false);return data;
  },file,tag,version,size,count,()=>{attempts++;return 'old';});
  assert.equal(await load(raw),raw);
  assert.equal(attempts,0);
  assert.equal(await load(null),'old');
  assert.equal(await load(raw.subarray(0,-1)),'old');
  const bad=Buffer.from(raw);bad[64+count*12+8]=0;
  assert.equal(await load(bad),'old');
  assert.equal(attempts,3);
  if(tag==='BMIM'){
    assert.equal(forestLayers(raw,true).length,12);
    assert.equal(forestLayers(raw,false).length,12);
  }
  if(tag==='BMFN')assert.equal(frondLayers(raw).length,2);
}
globalThis.GPUTextureUsage={TEXTURE_BINDING:4,COPY_DST:2};
let writes=0;
const device={
  createTexture:spec=>spec,
  queue:{writeTexture({texture},src,{bytesPerRow,rowsPerImage},size){
    assert.equal(texture.dimension,'3d');assert.equal(texture.format,'rgba8unorm');
    assert.deepEqual(size,[80,48,17]);assert.equal(bytesPerRow,320);assert.equal(rowsPerImage,48);
    assert.equal(src.byteLength,80*48*17*4);
    assert.ok(src.some((x,i)=>i%4!==3&&x>30));
    writes++;
  }}
};
for(const biome of ['jungle','prairie','snow','desert']){
  const raw=read('atmosphere_'+biome+'.bin');
  assert.ok(atmosphere(raw,device));
  assert.equal(atmosphere(raw.subarray(1),device),null);
  const bad=Buffer.from(raw);bad[16]=18;
  assert.equal(atmosphere(bad,device),null);
  const layer=80*48*4;
  const light=z=>{
    const a=raw.subarray(32+z*layer,32+(z+1)*layer);
    let sum=0;
    for(let i=0;i<a.length;i+=4)sum+=a[i+1]**2;
    return sum/(layer/4*255**2);
  };
  assert.ok(light(0)>light(16)*1.7 && light(16)>.002);
}
assert.equal(writes,4);
console.log('Four tree packs, four sky volumes, fallback and sky shader variants checked.');
