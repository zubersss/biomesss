import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unpackVillage,addHomeLods,fitCasements} from '../../src/gpu/homes.js';
import {frameVertices,frameIndices} from '../../src/gpu/casement-data.js';

const [file,lods]=await Promise.all(['village-v1','village-lods'].map(async name=>
  Uint8Array.from(await readFile(new URL('../../site/assets/'+name+'.bin',import.meta.url))).buffer));
assert.equal(frameVertices.length%5,0);
assert.equal(frameIndices.length%3,0);
assert.ok(frameIndices.every(i=>i>=0 && i<frameVertices.length/5));
assert.ok(frameIndices.length/3<=200);
for(const useLods of [false,true]){
  const {houses}=unpackVillage(file);
  if(useLods)addHomeLods(houses,lods);
  const {idx,v,ranges}=houses;
  const old=ranges.map(r=>r&&idx.slice(r.start,r.start+r.count));
  const first=v.length/8;
  fitCasements(houses);
  assert.equal(v.length/8,first+2*frameVertices.length/5);
  let cursor=0;
  for(let i=1;i<ranges.length;i++){
    const r=ranges[i];
    assert.equal(r.start,cursor);
    assert.deepEqual(idx.slice(r.start,r.start+old[i].length),old[i]);
    const n=i===3?2*frameIndices.length:i===8?24:0;
    assert.equal(r.count,old[i].length+n);
    if(i===8)assert.ok(idx.slice(r.start+r.count-n,r.start+r.count).every(x=>x>=first && (x-first)%(frameVertices.length/5)<8));
    cursor+=r.count;
  }
  assert.equal(cursor,idx.length);
  assert.ok(idx.every(i=>i>=0&&i<v.length/8));
  for(let i=first*8;i<v.length;i+=8){
    const [x,y,z,part,style,zone,uv]=v.slice(i,i+7);
    assert.ok((x<-.84||x>.3)&&x>=-2.843&&x<=2.288,'clear door and wall ends');
    assert.ok(y>1&&y<3&&z<-3&&z>-3.4);
    assert.deepEqual([part,style,zone,uv>>>20],[0,2,0,2]);
    const u=(uv&1023)/2,py=((uv>>>10)&1023)/2;
    const panel=(i/8-first)%(frameVertices.length/5)<8;
    if(panel)assert.ok(u>=211 && u<=229 && py>=140 && py<=230);
    else assert.ok(u>=80 && u<=115 && py>=260 && py<=501);
  }
}
for(const [q,active] of [['v=1221',false],['v=1222',true],['joinery=0',false],['homes=0',false],['samehomes=0',false]]){
  globalThis.location={search:'?dawn=1&'+q};
  assert.equal((await import('../../src/core/mobile.js?'+q)).joinery,active);
}
console.log('Verified both window tiers, UV range, fallback mesh, and unchanged house indices.');
