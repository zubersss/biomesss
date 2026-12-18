import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HomeRows, unpackVillage, addHomeLods, fitCasements, fitEaves } from '../../src/gpu/homes.js';

const [pack,lods]=await Promise.all(['village-v1','village-lods'].map(async name=>
  Uint8Array.from(await readFile(new URL('../../site/assets/'+name+'.bin',import.meta.url))).buffer));
for(const extended of [false,true]){
  const {houses}=unpackVillage(pack);
  if(extended)addHomeLods(houses,lods);
  fitCasements(houses);
  const {v,idx,ranges}=houses;
  const before=ranges.map(r=>r&&idx.slice(r.start,r.start+r.count));
  const first=v.length/8;
  fitEaves(houses);
  let pos=0;
  for(let i=1;i<ranges.length;i++){
    const {start,count}=ranges[i];
    assert.equal(start,pos);
    assert.deepEqual(idx.slice(start,start+before[i].length),before[i]);
    const added=idx.slice(start+before[i].length,start+count);
    if(i===3)assert.ok(added.length>0 && added.length<=320*3);
    else if(i===8)assert.equal(added.length,18*3);
    else assert.equal(added.length,0);
    assert.ok(added.every(k=>k>=first && k<v.length/8 && k<65536));
    if(i===8)assert.ok(added.every(k=>k<first+36));
    pos+=count;
  }
  assert.equal(pos,idx.length);
  for(let i=first*8;i<v.length;i+=8){
    const [x,y,z,part,style,zone,uv]=v.slice(i,i+7);
    const u=(uv&1023)/2, t=(uv>>10&1023)/2;
    assert.deepEqual([style,zone,uv>>>20],[2,t<234?9:0,2]);
    assert.ok(Math.fround(uv)===uv && (part===0||part===1));
    assert.ok(x>=-3.14 && x<=2.59 && z>=-3.65 && z<0 && y>.48 && y<=4.44);
    if(t<234){
      assert.equal(part,1);
      assert.ok(u>=47 && u<=152 && t>=85 && t<=215);
      // The roof curves at the join between the two painted slopes.
      const d=z< -1.77 ? -z-1.933 : z+1.608;
      const level=d<.818 ? 4.44-d*.804/.818 : 3.636-(d-.818)*.371/.817;
      assert.ok(y>level-.008 && y<level+.041);
    }else{
      assert.ok(t>=265 && t<=497 && u>=82 && u<=111);
      if(y<1.92)assert.ok(x<=-.671||x>=.118,'door clear');
    }
  }
  // Corner posts meet the wall plate even on the sheltered side
  // when snow lifts the roof, including on the shortest standing house.
  for(const edge of [-2.76,2.21]){
    let corner=0,plate=Infinity;
    for(let i=first*8;i<v.length;i+=8){
      const [x,y,z,part]=v.slice(i,i+4);
      if(!part && Math.abs(x-edge)<.09)corner=Math.max(corner,y);
      if(part && z> -3.3 && Math.abs(x-edge)>.15 && Math.abs(x-edge)<.22 && y>2.9 && y<3)plate=Math.min(plate,y);
    }
    assert.ok(corner-plate>.235);
  }
}
// The cut and intact meshes should select the same tiers and respect
// the alternate lodge. Passing through a boundary leaves both cuts intact.
for(const stride of [16,24]){
  const rows=new Float32Array(stride*2);
  rows[7]=rows[stride+7]=2; rows[stride+8]=.1;
  if(stride===24)rows.set([1,0,0,0,0,0,1,-.2],16);
  const sorter=new HomeRows(2,stride,3);
  for(const [distance,slot] of [[131,3],[132,8],[338,8],[339,13]]){
    const sorted=sorter.sort(rows,2,0,distance,0);
    assert.deepEqual([...sorter.slot],[slot,slot-1]);
    assert.deepEqual(sorted.slice(stride),rows.slice(0,stride));
  }
}
for(const [q,enabled] of [['v=1226',false],['v=1227',true],['eaves=0',false],['joinery=0',false],['homes=0',false]]){
  globalThis.location={search:'?dawn=1&'+q};
  assert.equal((await import('../../src/core/mobile.js?'+q)).eaves,enabled);
}
