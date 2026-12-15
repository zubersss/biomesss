import assert from 'node:assert/strict';
import {models,palette} from '../../src/gpu/village-data.js';
import {dressPeople,meadowModel,outfitIndex,outfits,plantModel,unpackModel} from '../../src/gpu/village-models.js';
import {PEOPLE,PEOPLE_CUT} from '../../src/gpu/wgsl/folk.js';
import {TREE_TALL} from '../../src/gpu/plants.js';

assert.equal(Object.keys(models).length,14);
for (const key of Object.keys(models)) {
  const {v,idx}=unpackModel(key);
  assert.ok(idx.length>0 && idx.length%3===0);
  assert.ok(idx.every(id=>id<v.length));
  for (const [x,y,z,nx,ny,nz,part,w,material] of v) {
    assert.ok(Math.abs(Math.hypot(nx,ny,nz)-1)<0.03,key+' normal');
    assert.ok(Number.isFinite(x+y+z));
    if (outfits.includes(key)) {
      assert.ok(part<=5 && w>=0 && w<=2);
      assert.ok(material>0 && material<4+palette.length);
    }
  }
}
const people=dressPeople({v:[],idx:[]});
assert.equal(people.ranges.length,4);
const row=new Float32Array(48);
for(let i=0; i<4; i++){
  row[11]=16*3+4+(i>>1)*2;
  row[47]=512*(i&1);
  assert.equal(outfitIndex(row,0),i);
  const {count,start}=people.ranges[i];
  assert.ok(count>3000 && count<=7800);
  assert.equal(count,unpackModel(outfits[i]).idx.length);
  assert.ok(people.idx.slice(start,start+count).every(k=>k<people.v.length/8));
}
assert.match(PEOPLE,/let fabric =/);
assert.match(PEOPLE_CUT,/let fabric =/);
for (const [name,h] of Object.entries(TREE_TALL)) {
  if (name==='fern'||name==='banana') continue;
  const {v,idx,trunk}=plantModel(name);
  assert.ok(idx.length/3<=500);
  assert.ok(trunk>0 && trunk<idx.length && trunk%3===0);
  let max=0;
  for(let i=0;i<v.length;i+=10) {
    assert.ok(v[i+8]<-0.5);
    assert.ok(v[i+6]>=0 && v[i+6]<=1);
    max=Math.max(max,v[i+1]);
  }
  assert.ok(Math.abs(max-h)<0.01);
}
for(const grass of [false,true]){
  const m=meadowModel({v:[],idx:[],vert(...p){this.v.push(p);}},grass);
  assert.ok(m.idx.every(k=>k<m.v.length));
  assert.ok(m.v.every(v=>v.length===10 && v.every(Number.isFinite)));
  assert.ok(m.idx.length/3<=(grass?45:66));
  if(!grass)assert.ok(m.v.some(v=>v[6]===1 && Math.abs(v[3])>0.05));
}
globalThis.location={search:'?pilot=0&village=0&chase=1&clarity=0'};
const off=await import('../../src/core/mobile.js?prior');
assert.ok(!off.village && !off.pilot && !off.closeFlight && !off.clarity);
