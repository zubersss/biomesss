import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {groundLayersFor} from '../../src/gpu/aaapacks.js';

const proof=JSON.parse(readFileSync('tools/colab/results/drift.json'));
const digest=b=>createHash('sha256').update(b).digest('hex');
function unpack(v,sha){
  const b=readFileSync('site/assets/aaa/pbrpack_v'+v+'.bin');
  assert.equal(digest(b),sha);
  assert.equal(b.readUInt32LE(16),13);
  const out=[];
  let off=220;
  for(let i=0;i<39;i++){
    const n=b.readUInt32LE(64+i*4);
    assert.ok(n>16&&off+n<=b.length);
    assert.equal(b.toString('ascii',off,off+4),'RIFF');
    assert.equal(b.toString('ascii',off+8,off+12),'WEBP');
    out.push(digest(b.subarray(off,off+n)));off+=n;
  }
  assert.equal(off,b.length);
  return out;
}
const prev=unpack(5,proof.digest),baked=unpack(6,proof.sha256);
assert.equal(proof.stats.length,13);
for(const [i,s] of proof.stats.entries()){
  assert.equal(i,s.layer);
  assert.ok(s.samples>0&&s.meanSky>0&&s.meanSky<=1&&s.meanBounce>=0);
  assert.equal(s.rays,s.samples*s.grid*s.grid);
  assert.notEqual(prev[i*3],baked[i*3]);
  assert.notEqual(prev[i*3+1],baked[i*3+1]);
}
for(const [i,name] of ['desert','snow','prairie','jungle'].entries()){
  const slots=groundLayersFor(name,13);
  assert.ok(slots.includes(9+i)&&slots.length===8);
  assert.ok(slots.every(j=>j>=0&&j<13));
}
