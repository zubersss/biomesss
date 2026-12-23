import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {readAtlas} from '../../src/gpu/forest-light.js';
globalThis.location={search:'?dawn=1'};
const [{TREE_MESHES:{BUILD,FAR}},mobile]=await Promise.all([
  import('../../src/gpu/plants.js'),import('../../src/core/mobile.js')
]);

test('each spray starts at a real wood joint and follows its bend',()=>{
  assert(mobile.shoots);
  for(const species of ['oak','birch','broadleaf','kapok','thorn']){
    for(const mesh of [BUILD[species](),FAR[species].build()]){
      const v=mesh.v, pins=[],wood=[];
      for(let i=0;i<v.length;i+=10){
        const part=Math.floor(v[i+7]);
        if(v[i+8]<0 && !(part&1))wood.push([v[i],v[i+1],v[i+2],v[i+6]]);
        if(v[i+8]===0 && [7,11,13,23,25].includes(part)){
          assert.equal(v[i+18],0);assert.equal(v[i+9]+v[i+19],1);
          assert.equal(v[i+6],v[i+16]);
          pins.push([0,1,2,6].map(k=>(v[i+k]+v[i+10+k])*.5));
          i+=10;
        }
      }
      assert.ok(pins.length>=12,species);
      for(const [x,y,z,w] of pins){
        // Tips are points or rings of wood up to 12 cm in radius.
        assert(wood.some(([a,b,c,k])=>Math.abs(w-k)<.00001 && Math.hypot(x-a,y-b,z-c)<.121),
          species+' unattached spray at '+[x,y,z]);
      }
    }
  }
});
test('four shoot materials have connected stem bases and clear gaps between leaves',async()=>{
  const file=await readFile('site/assets/aaa/shoots_v1.bin');
  const parse=bytes=>readAtlas(bytes,0x50534d42,1,4);
  const layers=parse(file);
  assert.equal(layers.length,4);
  assert.equal(parse(file.subarray(0,-1)),null);
  for(const row of layers){
    const mask=await sharp(row[2]).extractChannel(0).raw().toBuffer();
    assert.equal(mask.length,512*512);
    assert(mask[511*512+256]>=128);
    const coverage=mask.reduce((a,b)=>a+(b>=128),0)/mask.length;
    assert(coverage>.27 && coverage<.57);
  }
});
test('the second set grows six layers of small leaves, each in the older layer\'s average colour',async()=>{
  assert(mobile.leafy);
  const file=await readFile('site/assets/aaa/shoots_v2.bin');
  const layers=readAtlas(file,0x50534d42,2,6);
  assert.equal(layers.length,6);assert.equal(readAtlas(file.subarray(0,-1),0x50534d42,2,6),null);
  assert.ok(file.length<1.3e6);
  const first=readAtlas(await readFile('site/assets/aaa/shoots_v1.bin'),0x50534d42,1,4);
  const old=readAtlas(await readFile('site/assets/aaa/pen_forest_foliage_mobile.bin'),0x47464d42,3,12);
  const from=[first[0],first[1],first[2],old[7],first[3],old[11]];
  const read=async row=>{
    const [c,m]=await Promise.all([row[0],row[2]].map(b=>sharp(b).removeAlpha().raw().toBuffer()));
    const sum=[0,0,0];let k=0,cut=0;
    for(let i=0;i<c.length;i+=3)if(m[i]>=128){k++;for(let j=0;j<3;j++)sum[j]+=c[i+j];}
    return {mean:sum.map(x=>x/k),cover:k/512/512,stem:m[3*(511*512+256)]};
  };
  for(let i=0;i<6;i++){
    const [a,b]=await Promise.all([read(layers[i]),read(from[i])]);
    assert(a.stem>=128,'the stalk reaches the pin');
    assert(a.cover>.27&&a.cover<.57,`covers ${a.cover}`);
    a.mean.forEach((x,j)=>assert(Math.abs(x-b.mean[j])<7,`layer ${i}: ${a.mean} against ${b.mean}`));
  }
});
