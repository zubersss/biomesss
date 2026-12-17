import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';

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
    precision:conf.steadySky,fit:conf.skyFit,depth:conf.stillClouds,edge:conf.skyfix,
    moon:sky.includes('fn nightSky('), lamp:sky.includes('localSkyAt(F.cam.xz)'),
    moving:CLOUD_RESOLVE.match(/min\\(moved [^)]*/)[0],
    dense:core.includes('let solidCore ='),soft:core.includes('let gain='),
    banks:VOL_MARCH.split('\\n').filter(s=>/let (AB|sunFac|skyFac) = /.test(s)).map(s=>s.trim()),
    textures:[VOL_MARCH,CLOUD_RESOLVE,sky].map(code=>(code.match(/:\\s*texture_/g)||[]).length)
  }));`,search],{cwd:new URL('../../',import.meta.url),encoding:'utf8'}));

const prairie='?place=prairie&dawn=1';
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
