import assert from 'node:assert/strict';

Object.defineProperty(globalThis,'navigator',{value:{maxTouchPoints:5,userAgent:'Android'},configurable:true});
globalThis.location={search:''};
const [{Governor},{addKnobs,KNOBS_VERSION},mobile,{terrainPainted},{Engine,RES_STEPS, VOL_STEPS}]=await Promise.all([
  import('../../src/core/governor.js'),import('../../src/core/knobs.js'),
  import('../../src/core/mobile.js'),import('../../src/gpu/wgsl/painted.js'),import('../../src/gpu/engine.js')
]);
const profile=async (query)=>{
  globalThis.location.search=query;
  return import('../../src/core/mobile.js?'+query);
};
assert.equal(KNOBS_VERSION,7);
assert.equal(mobile.skyScale,.26);
assert.ok(mobile.phonePace && mobile.mobileLand);
assert.equal(mobile.startResolution,2);
assert.equal((await profile('pace=0')).startResolution,0);
assert.equal((await profile('pace=0')).skyScale,.40);
assert.equal((await profile('budget=1')).skyScale,.30);
assert.equal((await profile('budget=0')).skyScale,.40);
assert.equal((await profile('fastland=0')).mobileLand,false);
assert.equal((await profile('clarity=1')).startResolution,0);
assert.equal((await profile('direct=0')).phonePace,false);
globalThis.location.search='';

function make(query=''){
  const params=new URLSearchParams(query);
  const engine=new Engine({device:{}});
  Object.assign(engine,{cw:1235,ch:576,plants:{count:5},sim:{setSchedule(l){this.level=l;},maxParticles:65536}});
  const governor=new Governor({memory:false});
  addKnobs(governor,engine,{resSteps:RES_STEPS,params});
  return [engine,governor];
}
const [e,g]=make();
const pixels=g.knob('resolution');
assert.equal(pixels.levels,5);
assert.equal(g.phonePixels,pixels);
assert.equal(VOL_STEPS[e.cloudQuality],8);
assert.equal(g.knob('clouds').min,2);
assert.equal(e.sim.level,2);
assert.equal(e.sim.particleCount,65536);
assert.deepEqual([e.renderW,e.renderH],[1136,528]);
assert.equal(make('clouds=0')[1].knob('clouds').min,0);
assert.equal(make('res=0')[1].phonePixels,null);

// Isolate wall-clock fallback from the trial ranking. Reproduce an early
// rejected pixel trial plus long waits while the real phone misses frames.
function feed(gov,n,ms,js=5){
  gov.setReference(.11);
  gov.wait=1000;
  for(let i=0;i<n;i++){
    gov.workSample(24,.11);
    gov.update(ms,js,25,16.67);
  }
}
pixels.uselessUntil=10000;
feed(g,48,33.34);
feed(g,1,91);
assert.equal(e.resLevel,2);
feed(g,12,50);
assert.equal(e.resLevel,3);
feed(g,22,50);
assert.equal(e.resLevel,3);
feed(g,60,50);
assert.equal(e.resLevel,4);
assert.equal(e.renderW,1012);
assert.ok(e.renderH>=472);
const [pinned,locked]=make('clarity=1');
feed(locked,145,60);
assert.equal(pinned.resLevel,0);
const [held,bench]=make();
bench.enabled=false;feed(bench,150,60);
assert.equal(held.resLevel,2);
bench.settle();bench.enabled=true;feed(bench,1,60);
assert.equal(held.resLevel,2,'ignore old benchmark intervals');
const [cpu,jsBusy]=make();
feed(jsBusy,80,55,23);
assert.equal(cpu.resLevel,2);

// The report has aggregate counts, not timestamps. Spread its misses over a
// synthetic warmup with the full trial logic turned on. Hold GPU
// cost constant to exercise rejected trials, then simulate a cool, empty view.
for(const [late,total,work] of [[376,912,35.82],[460,912,43.35],[318,608,47.01]]){
  const [render,auto]=make();
  auto.setReference(.115);
  let first=0;
  for(let i=1;i<=320;i++){
    const miss=Math.floor(late*i/total)>Math.floor(late*(i-1)/total);
    auto.workSample(work,.115);
    auto.update(miss?66.7:33.4,4.93,work+3,16.69);
    assert.ok(render.resLevel<=4);
    if(!first && render.resLevel>2)first=i;
    assert.ok(render.cloudQuality>=2);
  }
  assert.ok(first && first<=120,'respond during warmup');
  assert.equal(render.resLevel,4,'retain a reduction despite noisy estimates');
  for(let i=0;i<1250;i++){
    auto.workSample(16,.115);
    auto.update(33.4,4.93,20,16.69);
  }
  assert.equal(render.resLevel,0,'recover full sharpness when load falls');
}

for(const hw of [true,false]){
  const fast=terrainPainted(hw),original=terrainPainted(hw,false);
  const fs=s=>s.slice(s.indexOf('@fragment fn fs'));
  assert.ok(fast.slice(0,fast.indexOf('@fragment fn fs'))===original.slice(0,original.indexOf('@fragment fn fs')),'unchanged terrain vertex stage');
  assert.ok(!/\bdiscard\b|grassPatch\(|cloudMapSmooth\(/.test(fs(fast)),'avoid heavy samples on phone');
  assert.ok(fs(original).includes('grassPatch('));
  assert.ok(fs(fast).includes('if (visible>.001)'));
  for(const feature of ['waterPackAt','flowerMask','airBetween','groundMark','waveLap','F.rings','F.bolts','F.orb','F.times','crownAt'])assert.ok(fs(fast).includes(feature),feature);
  const taps=s=>fs(s).match(/texture(Sample|Load)/g).length;
  assert.ok(taps(fast)<taps(original));
  const snow=terrainPainted(hw,true,true);
  assert.ok(!/\bdiscard\b/.test(fs(snow)));
  assert.equal(taps(snow),taps(fast)-3);
  assert.equal(snow.slice(0,snow.indexOf('@fragment fn fs')),fast.slice(0,fast.indexOf('@fragment fn fs')));
  assert.ok(fs(snow).includes('smoothstep(2.1, 4.9, dist * F.misc.w'));
}
Object.defineProperty(globalThis,'navigator',{value:{maxTouchPoints:0,userAgent:'Desktop'},configurable:true});
assert.equal((await profile('desktop')).phonePace,false);
