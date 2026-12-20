import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';

globalThis.location={search:'?dawn=1&v=1237'};
const {CloudSeeds,SEED_COUNT,SEED_FLOATS}=await import('../../src/gpu/cloudseeds.js');
const place={cover:.44,coverK:.9,type:.58,clock0:1050};
const make=(sky,storm=0,rain=0)=>{
  const seeds=new CloudSeeds(place,sky);
  seeds.env.cloudiness=.42;
  seeds.setSun(-.78,.12);
  seeds.setStorms([0,0,1e5,storm,0,0,0,0,0,0,0,rain]);
  seeds.all();
  return seeds;
};
function footprint(seeds) {
  let plan=0,profile=0,solid=0;
  for(let q=0;q<SEED_COUNT;q++){
    const o=q*SEED_FLOATS,d=seeds.data;
    const r=d[o+2],h=d[o+3],strength=d[o+4];
    plan+=r*r*strength;
    profile+=r*h*strength;
    if(strength>.95)solid++;
  }
  return {plan,profile,solid};
}
test('daylight opens gaps in the low banks while keeping dense individual clouds',()=>{
  const sky={twilight:0},seeds=make(sky),base=make(null);
  const day=footprint(seeds),old=footprint(base);
  assert(day.plan<old.plan*.65 && day.profile<old.profile*.55);
  assert(day.solid>old.solid*.25);
  sky.twilight=.31;
  seeds.all();
  const middle=footprint(seeds);
  assert(day.plan<middle.plan && middle.plan<old.plan);
  for(const twilight of [.65,1]){
    sky.twilight=twilight;
    seeds.all();
    assert.deepEqual(seeds.data,base.data);
  }
});
test('storms and rain restore full height and density, including the far sky',()=>{
  for(const rain of [0,1]){
    const original=make(null,1,rain);
    assert.deepEqual(make({twilight:0},1,rain).data,original.data);
  }
});
test('the fallback sky, volume and shadow shaders keep the prior texture sampling budget',()=>{
  const summary=search=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
    globalThis.location={search:process.argv[1]};
    const {VOL_MARCH,VOL_SHADOW,CLOUD_RESOLVE}=await import('./src/gpu/wgsl/clouds.js');
    const {skyPass}=await import('./src/gpu/wgsl/terrain.js');
    const sky=skyPass(true,false);
    const reads=[sky,VOL_MARCH,VOL_SHADOW,CLOUD_RESOLVE].map(s=>(s.match(/texture(?:Sample|Load)/g)||[]).length);
    console.log(JSON.stringify({reads,day:sky.includes('let clearRim'),lit:VOL_MARCH.includes('let crestLight'),
      air:sky.includes('skyGradient(-view,false)'),moon:sky.includes('fn nightSky(')}));`,search],
    {cwd:new URL('../../',import.meta.url),encoding:'utf8'}));
  const before=summary('?dawn=1&v=1236'),after=summary('?dawn=1&v=1237');
  assert.deepEqual(after.reads,before.reads);
  assert(after.day && after.lit && after.air && after.moon);
  assert(!before.day && !before.lit && before.moon);
  assert.deepEqual(summary('?dawn=1&v=1237&clear=0'),before);
});
