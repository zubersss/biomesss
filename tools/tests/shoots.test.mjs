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
