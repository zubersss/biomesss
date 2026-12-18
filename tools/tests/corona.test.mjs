import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const image=readFileSync('site/assets/aaa/corona.webp');
const r=JSON.parse(readFileSync('tools/colab/results/corona.json'));
assert.equal(image.toString('ascii',0,4),'RIFF');
assert.equal(image.toString('ascii',8,12),'WEBP');
assert.equal(image.readUInt32LE(4)+8,image.length);
assert.equal(createHash('sha256').update(image).digest('hex'),r.sha256);
assert.equal(r.frames,64);
assert.ok(r.frameChange>.0005&&r.loopChange<2*r.frameChange);
assert.ok(r.rays>=r.frames*128*128*16&&r.steps>=64);
assert.ok(r.mean.every(x=>x>0&&x<1));

globalThis.location={search:'?dawn=1&firefly=0'};
const {weatherShader}=await import('../../src/gpu/wgsl/weather.js');
const {GROUND}=await import('../../src/gpu/wgsl/sim.js');
const source=weatherShader(null,512,true);
const base=weatherShader(null,512,false);
assert.match(source,/let arches/);
assert.doesNotMatch(base,/let arches/);
assert.doesNotMatch(weatherShader(null,0,true),/let arches/);
assert.equal(source.match(/@binding/g).length,base.match(/@binding/g).length);
assert.doesNotMatch(GROUND,/let flux=U.probes/,'Light cannot warm the terrain');
