import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {forestLayers} from '../../src/gpu/forest-light.js';
import {readPine,unpackPine} from '../../src/gpu/pine.js';

const buf=readFileSync('site/assets/aaa/forest_light.bin');
const report=JSON.parse(readFileSync('tools/colab/results/forest-light.json'));
assert.equal(createHash('sha256').update(buf).digest('hex'),report.mobile.sha256);
assert.equal(report.mobile.bytes,buf.length);
assert.ok(report.mobile.repairs.every(n=>n>0));
assert.equal(Object.keys(report.stats).length,15);
for(const layer of Object.values(report.stats)){
  assert.ok(layer.rays>=layer.probes*1024);
  assert.ok(layer.visibility>0&&layer.visibility<=1);
  assert.ok(layer.after>.9*layer.before&&layer.after<1.42*layer.before);
}
const dry=forestLayers(buf),wet=forestLayers(buf,unpackPine(readFileSync('site/assets/pine-v2.bin')).canopy);
assert.equal(dry.length,12);
assert.equal(wet.length,12);
for(let j=0;j<12;j++){
  assert.equal(wet[j].length,3);
  assert.equal(dry[j][1].byteOffset!==wet[j][1].byteOffset,[1,5,6].includes(j));
}
for(const a of [null,buf.subarray(0,170),buf.subarray(0,-1),buf.subarray(7),Buffer.alloc(300)])
  assert.equal(forestLayers(a),null);
const bad=Buffer.from(buf);
bad.writeUInt32LE(0xfffffff0,64);assert.equal(forestLayers(bad),null);
bad.writeUInt32LE(buf.readUInt32LE(64),64);bad[244]=0;assert.equal(forestLayers(bad),null);
assert.equal(forestLayers(readFileSync('site/assets/aaa/tree_impostors_v1.bin')),null);

let decodes=0;
const pine=await readPine(async()=>readFileSync('site/assets/pine-v2.bin'),async(b,n)=>{decodes++;return n;},1024,512,true,true);
assert.equal(decodes,9);
assert.deepEqual(pine.foliage[4],[1024,1024,1024]);
assert.equal(pine.fallback(7),null);
assert.deepEqual(await pine.fallback(6),[512,512,512]);
assert.equal(decodes,12);
