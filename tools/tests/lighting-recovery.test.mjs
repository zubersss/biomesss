import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {readRadiance} from '../../src/gpu/radiance.js';
import {gradePalette} from '../../src/gpu/palette.js';
import {lightingPacks,atmosphere,skyIrradiance} from '../../src/gpu/woodland.js';
import {Daylight} from '../../src/game/daylight.js';
import {forestLayers,frondLayers} from '../../src/gpu/forest-light.js';

const root=new URL('../../site/assets/aaa/',import.meta.url);
const load=name=>readFileSync(new URL(name,root));
const id='?dawn=1';
for(const [search,light,natural] of [
  ['',false,false],[id,true,true],[id+'&penumbra=0',false,false],
  [id+'&gpulight=0',false,false],[id+'&natural=0',true,false],
  [id+'&gpulight=0&natural=1',false,true],[id+'&pp=0',true,false],
  [id+'&grade=0',true,false],['?natural=1',false,false]
]){
  globalThis.location={search};
  const m=await import('../../src/core/mobile.js?lighting='+encodeURIComponent(search));
  assert.deepEqual([m.gpuLight,m.naturalGrade],[light,natural]);
}

const biomes=['prairie','jungle','snow','desert'];
for(const biome of biomes){
  const data=gunzipSync(load('radiance_'+biome+'.bin.gz'));
  const before=readRadiance(data,biome).lutRaw;
  const graded=before.slice();
  assert(gradePalette(graded,32,biome));
  assert.deepEqual(readRadiance(data,biome).lutRaw,before);
  const rgb=(cube,r,g,b)=>cube.subarray((r+32*g+1024*b)*4,(r+32*g+1024*b)*4+3);
  const spread=a=>Math.max(...a)-Math.min(...a);
  assert(spread(rgb(graded,5,21,4))<spread(rgb(before,5,21,4))*.83);
  const petal=rgb(graded,31,24,3);
  assert(petal[0]>petal[1] && petal[1]>petal[2]+95);
  let prev=-1;
  for(let j=0;j<32;j++){
    const grey=rgb(graded,j,j,j);
    assert(spread(grey)<10 && grey[1]>prev);
    prev=grey[1];
  }
  assert.equal(graded[0],0);
  assert.equal(graded.at(-2),255);
  for(let j=3;j<graded.length;j+=4)assert.equal(graded[j],before[j]);
}
assert.equal(gradePalette(new Uint8Array(4),1,'snow'),false);
console.log('Checked the four biome tables, neutral ramp, petal contrast and original cached data.');

assert.equal(skyIrradiance(null),null);
const dome=new Uint8Array(32+80*48*17*4);
new Uint32Array(dome.buffer).set([0x53414d42,1,80,48,17]);
dome.fill(255,32);
const uniform=skyIrradiance(dome);
assert(uniform.every((v,i)=>Math.abs(v-(i%6<3?1:.5))<1e-5));
function checkDusk(bytes){
  const light=skyIrradiance(bytes);
  assert(light.every(v=>Number.isFinite(v)&&v>0&&v<1));
  assert(light[98]>light[96]);
  const s={sunDir:[0,.8,-.6],sunColor:[1,.97,.9,2],skyTop:[.1,.3,.4],skyMid:[.5,.6,.7],
    skyHorizon:[1,1,1],fog:[.3,.5,.7,.00028]};
  const d=new Daylight(s,()=>{},false,true);
  const noon=structuredClone(s);
  d.useScattering(light);
  assert.deepEqual(s,noon);
  d.toggle();
  let last=s.skyTop.slice();
  for(let i=0;i<2;i++){
    for(let frame=0;frame<151;frame++){
      d.update(1/30);
      assert(s.skyTop.every((x,k)=>Number.isFinite(x)&&Math.abs(x-last[k])<.02));
      last=s.skyTop.slice();
      assert.equal(s.fog[3],noon.fog[3]);
    }
    const stop=structuredClone(s);d.apply();assert.deepEqual(stop,s);
    d.toggle();
  }
  assert(s.skyTop[2]>.18);
  d.update(11);
  assert.deepEqual(s,noon);
}

const report=JSON.parse(readFileSync(new URL('../colab/results/penumbra-gpu.json',import.meta.url)));
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(report.stage,'final');
assert.equal(report.version,3);
assert.equal(Object.keys(report.crowns).length,17);
assert.equal(Object.keys(report.packed).length,6);
assert.deepEqual(report.materialLayers,{bark:6,leaves:12});
for(const metric of Object.values(report.crowns)){
  assert(metric.samples>=1024 && metric.rays===metric.samples*metric.probes && metric.light>0);
}
for(const [name,digest] of Object.entries(report.packed)){
  assert.equal(hash(load(name)),digest,name);
}
for(const name of ['forest_foliage_v4.bin','forest_bark_v2.bin','forest_foliage_mobile.bin']){
  assert.equal(hash(load('pen_'+name)),report.sha256[name]);
}

const rows=[
  ['crowns','forest_light_v2.bin','BMIM',2,512,15],
  ['fronds','fronds_v2.bin','BMFN',1,512,2],
  ['bark','forest_bark_mobile.bin','BMBK',1,512,6],
  ['leaves','forest_foliage_mobile.bin','BMFG',3,512,12],
];
const unexpected=()=>assert.fail('missing asset');
globalThis.GPUTextureUsage={TEXTURE_BINDING:4,COPY_DST:2};
const device={createTexture:spec=>spec,queue:{writeTexture(){}}};
for(const mode of ['full','missing','truncated','old']){
  const requested=[];
  const light=lightingPacks(async url=>{
    const name=url.split('/').pop();
    requested.push(name);
    if(name.startsWith('gpu_')){
      if(mode==='missing')return null;
      if(mode==='truncated')return load(name).subarray(0,-1);
    }
    return load(name);
  },true,mode!=='old');
  for(const row of rows){
    const bytes=await light.atlas(...row,unexpected);
    if(row[0]==='crowns')assert.equal(forestLayers(bytes,true).length,12);
    if(row[0]==='fronds')assert.equal(frondLayers(bytes).length,2);
    assert.equal(hash(bytes),hash(load((mode==='full'&&['crowns','fronds'].includes(row[0])?'gpu_':'pen_')+row[1])));
  }
  for(const biome of biomes){
    const bytes=await light.sky(biome);
    if(mode==='full')checkDusk(bytes);
    assert(atmosphere(bytes,device));
    assert.equal(hash(bytes),hash(load((mode==='full'?'gpu_':'pen_')+'atmosphere_'+biome+'.bin')));
    assert(report.skies[biome].samples>=32768);
  }
  assert.equal(requested.length,mode==='full'||mode==='old'?8:14);
  assert.equal(light.colab.length,mode==='full'?6:0);
}
console.log('Checked six Colab outputs and independent fallback without reloading bark or leaves.');
