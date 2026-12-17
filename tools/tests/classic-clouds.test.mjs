import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {depthPhase, pairedDepth} from '../../src/core/cloud-phase.js';

// These imports generate WGSL at module load, once per page. Use a clean
// module graph for each link, including the compatibility link for 1213.
const snapshot=search=>JSON.parse(execFileSync(process.execPath,[
  '--input-type=module','-e',`
  globalThis.location={search:process.argv[1]};
  const [conf,{VOL_MARCH,CLOUD_RESOLVE},{SKY},{skyPass}]=await Promise.all([
    import('./src/core/mobile.js'),import('./src/gpu/wgsl/clouds.js'),
    import('./src/gpu/wgsl/common.js'),import('./src/gpu/wgsl/terrain.js')
  ]);
  const sky=skyPass(true,conf.skyfix);
  const core=SKY.slice(SKY.indexOf('fn cloudCrisp('),SKY.indexOf('fn cloudsBetween('));
  console.log(JSON.stringify({
    mode:conf.classicClouds, weight:conf.cloudHistoryWeight,
    smooth:conf.smoothClouds,turn:core.includes('F.lod.w'),phase:core.includes('F.sunDir.w'),
    precision:conf.steadySky,fit:conf.skyFit,depth:conf.stillClouds,edge:conf.skyfix,
    moon:sky.includes('fn nightSky('), lamp:sky.includes('localSkyAt(F.cam.xz)'),
    moving:CLOUD_RESOLVE.match(/min\\(moved [^)]*/)[0],
    dense:core.includes('let solidCore ='),soft:core.includes('let gain='),
    banks:VOL_MARCH.split('\\n').filter(s=>/let (AB|sunFac|skyFac) = /.test(s)).map(s=>s.trim()),
    textures:[VOL_MARCH,CLOUD_RESOLVE,sky].map(code=>(code.match(/:\\s*texture_/g)||[]).length)
  }));`,search],{cwd:new URL('../../',import.meta.url),encoding:'utf8'}));

const prairie='?place=prairie&dawn=1';
test('Day and moonlight keep a continuous rim while turning, with the classic shadow detail',()=>{
  const base=snapshot(prairie),classic=snapshot(prairie+'&v=1214');
  assert(base.mode && base.smooth && !base.turn && base.phase);
  assert(base.precision && base.fit && base.moon && base.lamp);
  assert(!base.depth && !base.edge && !base.dense);
  assert.equal(base.weight,.06);
  assert.equal(base.moving,'min(moved * 0.0016, 0.035');
  assert.deepEqual(base.banks,classic.banks);
  assert.deepEqual(base.textures,classic.textures);
  assert.deepEqual(base,snapshot(prairie+'&hour=night&smoothclouds=1&v=1215'));
  assert.deepEqual(classic,snapshot(prairie+'&smoothclouds=0&v=1215'));
  assert.deepEqual(classic,snapshot(prairie+'&classicclouds=1'));
  assert(!snapshot(prairie+'&classicclouds=0&smoothclouds=1').smooth);
});
test('Each 2 by 2 footprint samples both depths without jumping across a step',()=>{
  const offsets=[0,.5,.25,.75];
  for(let v=0;v<256;v++){
    const lo=pairedDepth(v,0,0),hi=pairedDepth(v,0,1);
    assert.equal(lo,pairedDepth(v,1,1));
    assert.equal(hi,pairedDepth(v,1,0));
    assert.equal(hi,pairedDepth(v,63,0));
    assert.equal(lo+pairedDepth(255-v,0,1),255);
    assert(lo/255>.29 && lo/255<.39 && hi/255>.61 && hi/255<.71);
    for(const a of [lo/255,hi/255])for(let i=0;i<4;i++){
      const angle=(Math.imul(depthPhase(i)>>>2,2654435769)>>>8)/16777216;
      assert(Math.abs((a+offsets[i]+angle)%1-a)<.0004);
    }
  }
});
test('Pre-lighting clouds keep separate near and distant banks at the same mobile budget',()=>{
  const old=snapshot(prairie+'&v=1214');
  assert(old.mode && old.dense && !old.soft);
  assert(old.precision && old.fit && old.moon && old.lamp);
  assert(!old.depth && !old.edge);
  assert.equal(old.weight,.10);
  assert.equal(old.moving,'min(moved * 0.004, 0.08');
  const banks=old.banks.join(' ');
  for(const value of ['300.0 *','mix(0.36, 1.44','0.3 * N.y','220.0 *','mix(0.28, 1.22','0.22 * N.y'])
    assert(banks.includes(value),value);
  assert(old.textures.every(n=>n>0 && n<=24));
  assert.deepEqual(old.textures,snapshot(prairie+'&classicclouds=0').textures);
  assert.deepEqual(old,snapshot(prairie+'&v=1213&classicclouds=1'));
});
test('Build 1213 and the fallback switch produce the same cloud settings',()=>{
  const saved=snapshot(prairie+'&v=1213');
  assert.deepEqual(saved,snapshot(prairie+'&classicclouds=0'));
  assert(!saved.mode && !saved.dense && saved.soft && saved.precision && saved.fit);
  assert.equal(saved.weight,.06);
  assert.equal(saved.moving,'min(moved * 0.0016, 0.035');
  assert.match(saved.banks.join(' '),/mix\(0\.6, 1\.19/);
  assert(!saved.depth && !saved.edge);
});
test('Explicit cloud sampling experiments keep their original settings',()=>{
  for(const name of ['balance','skyfix']){
    const choice=snapshot(prairie+'&'+name+'=1');
    assert(!choice.mode && choice.depth && choice.soft);
    assert.equal(choice.edge,name==='skyfix');
  }
  const legacy=snapshot(prairie+'&steady=0');
  assert(legacy.mode && !legacy.precision && !legacy.fit);
});
