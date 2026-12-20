import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = {search: '?dawn=1&v=1235'};
const {Daylight} = await import('../../src/game/daylight.js');
const {POST, exposureScale} = await import('../../src/gpu/wgsl/post.js');

test('darker exposure follows the same clock through dusk and back', () => {
  const sky={sunDir:[0,.8,-.6],sunColor:[1,1,1,1],skyTop:[1,1,1],skyMid:[1,1,1],skyHorizon:[1,1,1],fog:[1,1,1,.0003]};
  const d=new Daylight(sky,()=>{},false,true,false,'jungle');
  const day = exposureScale(0);
  assert.ok(day < 1 && day > .8);
  assert.ok(exposureScale(1) < day);
  let previous = day;
  for(const [target,steps] of [[1,150],[2,150],[0,300]]){
    d.toggle();
    for(let i=0;i<steps;i++){
      d.update(1/30);
      const scale = exposureScale(sky.twilight);
      assert.ok(Math.abs(scale-previous)<.001);
      previous=scale;
    }
    assert.ok(Math.abs(d.value-target)<1e-5);
  }
  assert.ok(Math.abs(previous-day)<1e-6);
});

test('shadow adjustment follows both tone curves and precedes gameplay feedback',async () => {
  for (const aces of [0,1]) {
    location.search='?dawn=1&v=1235&aces='+aces;
    const {POST:shader} = await import('../../src/gpu/wgsl/post.js?curve='+aces);
    const moon=shader.indexOf('U.band.w');
    assert.ok(shader.indexOf('o = look(o, v.uv)') < moon && moon < shader.indexOf('U.grade.w * side'));
  }
  assert.match(POST,/smoothstep\(\.015, \.165, value\)/);
  location.search='?dawn=1&v=1235&deepgrade=0';
  const old=await import('../../src/gpu/wgsl/post.js?compare');
  assert.equal(old.exposureScale(1),1.24);
  assert.doesNotMatch(old.POST,/U\.band\.w/);
});
