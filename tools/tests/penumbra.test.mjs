// Penumbra swaps inputs at load time. Test the same loader that backs
// both the phone and the isolated sky/forest comparisons.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {lightingPacks,atmosphere} from '../../src/gpu/woodland.js';
import {forestLayers,frondLayers} from '../../src/gpu/forest-light.js';

const root=new URL('../../site/assets/aaa/',import.meta.url);
const read=name=>readFileSync(new URL(name,root));
for(const [search,enabled] of [['',false],['?penumbra=1',false],['?dawn=1',true],['?dawn=1&penumbra=0',false]]){
  globalThis.location={search};
  const mobile=await import('../../src/core/mobile.js?test='+encodeURIComponent(search));
  assert.equal(mobile.penumbra,enabled);
}
const inputs=[
  ['leaves','forest_foliage_mobile.bin','BMFG',3,512,12],
  ['bark','forest_bark_mobile.bin','BMBK',1,512,6],
  ['crowns','forest_light_v2.bin','BMIM',2,512,15],
  ['fronds','fronds_v2.bin','BMFN',1,512,2],
];
const high=[
  ['leaves','forest_foliage_v4.bin','BMFG',3,1024,12],
  ['bark','forest_bark_v2.bin','BMBK',1,1024,6],
];
const biomes=['prairie','jungle','snow','desert'];
const requests=[];
function reader(lookup){
  return async (url,compressed)=>{
    assert.equal(compressed,false);
    assert.match(url,/^\.\/assets\/aaa\/[a-z0-9_]+\.bin$/);
    const name=url.split('/').pop();
    requests.push(name);
    return lookup(name);
  };
}
const unexpected=()=>assert.fail('unexpected fallback');
for(const prefer of [false,true]){
  const local=lightingPacks(reader(name=>{
    if(!name.startsWith('pen_'))return read(name);
    if(name.includes('bark')||name.includes('fronds'))return null;
    return read(name.slice(4)).subarray(0,-1);
  }),prefer);
  for(const row of inputs){
    requests.length=0;
    const bytes=await local.atlas(...row,unexpected);
    assert.deepEqual(requests,prefer?['pen_'+row[1],row[1]]:[row[1]]);
    assert.deepEqual(bytes,read(row[1]));
  }
  for(const biome of biomes){
    requests.length=0;
    const name='atmosphere_'+biome+'.bin';
    assert.deepEqual(await local.sky(biome),read(name));
    assert.deepEqual(requests,prefer?['pen_'+name,name]:[name]);
  }
  assert.deepEqual(local.used,[]);
}
const missing=lightingPacks(reader(()=>null),true);
for(const row of [...inputs,...high]){
  requests.length=0;
  assert.equal(await missing.atlas(...row,()=>42),42);
  assert.equal(requests.length,row[4]===512?2:1);
}
assert.equal(await missing.sky('snow'),null);
assert.deepEqual(missing.used,[]);
console.log('Verified missing and partial downloads, previous lighting and query flags.');

const receipt=JSON.parse(readFileSync(new URL('../colab/results/penumbra.json',import.meta.url)));
if(receipt.version===2){
  assert.deepEqual(receipt.materialLayers,{bark:6,leaves:12});
  for(const [source,digest] of Object.entries(receipt.sha256))assert.equal(receipt.packed['pen_'+source],digest);
  for(const tree of Object.values(receipt.crowns)){
    assert.equal(tree.backend,'CPU volume');
    assert(tree.rays>tree.probes && tree.hits>0 && tree.indirect>0);
    assert(tree.after>tree.before && tree.after<tree.before*1.25);
  }
  for(const sky of Object.values(receipt.skies)){
    assert.equal(sky.backend,'CPU quadrature');
    assert(sky.sunRays>sky.paths && sky.groundHits>0);
    assert.equal(sky.brightness.length,17);
  }
} else {
  assert.equal(receipt.version,1);assert.equal(receipt.materials.length,18);
}
assert.equal(Object.keys(receipt.crowns).length,17);
assert.equal(Object.keys(receipt.packed).length,10);
const chosen=lightingPacks(reader(name=>{
  const bytes=read(name);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),receipt.packed[name],name);
  return bytes;
}),true);
for(const row of [...inputs,...high]){
  requests.length=0;
  const bytes=await chosen.atlas(...row,unexpected);
  assert.deepEqual(requests,['pen_'+row[1]]);
  if(row[0]==='crowns')for(const snow of [false,true])assert.equal(forestLayers(bytes,snow).length,12);
  if(row[0]==='fronds')assert.equal(frondLayers(bytes).length,2);
}
globalThis.GPUTextureUsage={TEXTURE_BINDING:4,COPY_DST:2};
const device={createTexture:spec=>spec,queue:{writeTexture({texture},raw){
  assert.equal(texture.dimension,'3d');
  assert.deepEqual(texture.size,[80,48,17]);
  assert.equal(raw.length,80*48*17*4);
  assert.ok(raw.some((x,i)=>i%4!==3&&x>40));
}}};
for(const biome of biomes){
  requests.length=0;
  const file='pen_atmosphere_'+biome+'.bin';
  assert.ok(atmosphere(await chosen.sky(biome),device));
  assert.deepEqual(requests,[file]);
  assert.ok(receipt.skies[biome].samples>0);
}
assert.equal(chosen.used.length,10);
console.log('Verified the packed tree materials and four dusk-to-moon tables.');
