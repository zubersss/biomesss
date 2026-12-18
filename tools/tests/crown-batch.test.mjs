import assert from 'node:assert/strict';
import test from 'node:test';
import {CrownBatch,CROWN_CAP} from '../../src/gpu/crown-batch.js';
import {TREE_TALL} from '../../src/gpu/plants.js';

test('the same grove stays populated during a forward and reverse LOD crossing',()=>{
  const n=128, rows=new Float32Array(4*n);
  for(let i=0;i<n;i++)rows.set([i/100,0,1,(i+.5)/n],4*i);
  const batch=new CrownBatch(rows);
  const visible=()=>true;
  for(const species in TREE_TALL){
    const at=TREE_TALL[species]*5;
    batch.reset(rows);
    let previous=n,largest=0;
    for(let z=at-24;z<at+24;z+=.25){
      batch.begin();
      batch.add(0,n,{x:0,z},0,at,10,visible);
      const count=batch.front+CROWN_CAP-batch.back;
      assert.equal(count,n);
      assert.ok(batch.front<=previous);
      largest=Math.max(largest,previous-batch.front);
      previous=batch.front;
    }
    assert.equal(previous,0);
    assert.ok(largest<n*.13,species);
    batch.begin();batch.add(0,n,{x:0,z:at},0,at,10,visible);
    const inside=batch.front;
    for(let j=0;j<40;j++){
      batch.begin();batch.add(0,n,{x:0,z:at+(j%2?0:.22)},0,at,10,visible);
      assert.equal(batch.front,inside);
    }
  }
});

test('edge visibility uses crown width, excludes cut trees and leaves map indices intact',()=>{
  const data=Float32Array.from([11,0,1,.2, 0,0,0,.6, 0,110,1,.8, 25,0,1,.3]);
  const batch=new CrownBatch(data), uploads=[];
  batch.add(0,4,{x:0,z:0},0,66,5,x=>x<=6);
  batch.upload({writeBuffer:(_,offset,buf,first,len)=>uploads.push([offset,...buf.slice(first,first+len)])},null,4);
  assert.deepEqual(uploads,[[64,...data.slice(0,4)],[(4+CROWN_CAP-1)*16,...data.slice(8,12)]]);
  batch.reset(data);
  assert.ok(batch.last.every(v=>v===0));
  assert.equal(batch.front,0);
  assert.equal(batch.back,CROWN_CAP);
});
