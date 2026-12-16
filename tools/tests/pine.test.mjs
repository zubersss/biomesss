import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { pineTrial, readPine, unpackPine } from '../../src/gpu/pine.js';

const asset = new URL('../../site/assets/',import.meta.url);
const [data,notice] = await Promise.all([readFile(new URL('pine-v1.bin',asset)),readFile(new URL('pine-credits.txt',asset),'utf8')]);
for (const word of ['LOLIPOP','creativecommons.org/licenses/by/4.0','Vestige','simplified']) assert.ok(notice.includes(word));
for (const map of ['desert','jungle','prairie','snow']) {
  assert.equal(pineTrial(map,new URLSearchParams('pine=1')),map==='snow');
  for(const search of ['','pine=0','pine=1&trees=block'])assert.ok(!pineTrial(map,new URLSearchParams(search)));
}
assert.ok(data.length<700000);
for(const n of [1,62,96,1701,data.length-1])assert.throws(()=>unpackPine(data.subarray(0,n)));
const corrupt=Buffer.from(data);
corrupt.writeUInt32LE(999999,4);
assert.throws(()=>unpackPine(corrupt));
const { close,mid,images } = unpackPine(data);
assert.equal(images.length,9);
for (const m of [close,mid]) {
  const cardOffset = m===mid?2:0;
  assert.ok(m.idx.length/3<=(m===mid?106:730));
  const heights=[];
  for(let i=0;i<m.idx.length;i++){
    const j=m.idx[i]*10,v=m.v;
    assert.ok(v[j+6]>=0 && v[j+6]<=1);
    assert.ok(Math.abs(1-Math.hypot(v[j+3],v[j+4],v[j+5]))<.001);
    assert.equal(Math.floor(v[j+7]),i<m.trunk?4:5);
    if(i<m.trunk) {assert.equal(v[j+8],-1);heights.push(v[j+1]);}
    else {
      assert.ok(v[j+8]>=0 && v[j+8]<=1);
      assert.ok(v[j+9]>=cardOffset && v[j+9]<=1+cardOffset);
    }
  }
  assert.ok(Math.min(...heights)<.25 && Math.max(...heights)>8);
}
const pictures=await Promise.all(images.map(bytes=>sharp(bytes).removeAlpha().raw().toBuffer({resolveWithObject:true})));
for(const {info} of pictures)assert.deepEqual([info.width,info.height,info.channels],[512,512,3]);
// Every angle must contain an actual cutout, including the overhead cells.
for(const [index,side] of [[2,1],[5,2],[8,8]]){
  const a=pictures[index].data,n=512/side;
  for(let y=0;y<512;y+=n)for(let x=0;x<512;x+=n){
    let coverage=0;
    for(let v=y;v<y+n;v++)for(let u=x;u<x+n;u++)if(a[(v*512+u)*3]>108)coverage++;
    assert.ok(coverage>n*n*.01 && coverage<n*n*.94,`layer ${index} cell ${x} ${y} coverage ${coverage}`);
  }
}
const decoded=await readPine(async()=>new Uint8Array(data),async(_,size)=>size,1024,512);
assert.deepEqual(decoded.nearMaps,[1024,1024,1024]);
assert.deepEqual(decoded.midMaps,[1024,1024,1024]);
assert.deepEqual(decoded.farMaps,[512,512,512]);
assert.equal(await readPine(async()=>null,()=>assert.fail(),512,512),null);
