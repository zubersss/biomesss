import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {groundLayersFor} from '../../src/gpu/aaapacks.js';
import {FollowCamera} from '../../src/game/camera.js';
const report=JSON.parse(readFileSync('tools/colab/results/relief.json'));
const digest=b=>createHash('sha256').update(b).digest('hex');
function planes(n,count,sha){
  const raw=readFileSync('site/assets/aaa/pbrpack_v'+n+'.bin');
  assert.equal(digest(raw),sha);
  assert.equal(raw.readUInt32LE(16),count);
  let a=[],offset=64+count*12;
  for(let i=0;i<count*3;i++){
    const bytes=raw.readUInt32LE(64+i*4);
    assert.equal(raw.toString('ascii',offset+8,offset+12),'WEBP');
    a.push(raw.subarray(offset,offset+bytes));offset+=bytes;
  }
  assert.equal(offset,raw.length);
  return a;
}
const old=planes(4,9,report.digest),next=planes(5,13,report.sha256);
for(let i=0;i<27;i+=3){
  assert.equal(digest(next[i]),digest(old[i]));
  assert.notEqual(digest(next[i+1]),digest(old[i+1]));
}
for(const [n,id] of ['desert','snow','prairie','jungle'].entries()){
  const before=groundLayersFor(id,9);
  before[n===0?7:1]=n+9;
  assert.deepEqual(groundLayersFor(id,13),before);
}
const c=new FollowCamera();
for(const d of [.0254,.25,1.62]){
  c.inspectGround(1008,70,2208,d,1.25,2.15);
  assert.ok(c.near<d&&c.near>0);
  assert.ok(Math.abs(c.y-70-d)<1e-6);
  assert.ok(c.viewProj.every(Number.isFinite)&&c.invViewProj.every(Number.isFinite));
  assert.ok(c.aim.dist>=d&&c.aim.hit);
}
