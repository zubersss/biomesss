import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {frondLayers,forestLayers} from '../../src/gpu/forest-light.js';
globalThis.location={search:'?dawn=1'};
const {TREE_MESHES:{FAR,BUILD}}=await import('../../src/gpu/plants.js');
for(const name of ['oak','birch','broadleaf','kapok','thorn']){
  const m=FAR[name].build(),full=BUILD[name]();
  assert.ok(m.idx.length<full.idx.length && m.v.every(Number.isFinite));
  const cards=m.idx.filter(i=>m.v[10*i+8]>=0);
  assert.ok(cards.length>0&&cards.length<m.idx.length);
  for(const i of cards){
    assert.ok(m.v[10*i+8]<=1 && m.v[10*i+9]>=0 && m.v[10*i+9]<=1);
  }
}
const file=await readFile('site/assets/aaa/fronds.bin');
const layers=frondLayers(file);
assert.equal(layers.length,2);
assert.equal(forestLayers(file),null);
assert.equal(frondLayers(file.subarray(0,-1)),null);
assert.equal(frondLayers(null),null);
for(const row of layers){
  const data=await sharp(row[2]).removeAlpha().raw().toBuffer();
  assert.equal(data.length,512*512*3);
  for(let view=0;view<64;view++){
    let n=0;
    const offset=(view%8)*64+(view>>3)*64*512;
    for(let y=0;y<64;y++)for(let x=0;x<64;x++)n+=data[3*(offset+y*512+x)]>92;
    assert.ok(n>90&&n<2300,'frond view '+view+' area '+n);
  }
}
