import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.location={search:'?v=1236&performance=1&dawn=1'};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{maxTouchPoints:0,userAgent:'Desktop'}});
const [mobile,{Engine,RES_STEPS,pixelRatio},{Governor},{addKnobs,KNOBS_VERSION}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/engine.js'),
  import('../../src/core/governor.js'),import('../../src/core/knobs.js')
]);

function make(query=location.search){
  const e=new Engine({device:{}});
  Object.assign(e,{cw:1250,ch:590,plants:{count:5},sim:{setSchedule(l){this.level=l;},maxParticles:65536}});
  const g=new Governor({memory:false});
  addKnobs(g,e,{params:new URLSearchParams(query),resSteps:RES_STEPS});
  return [e,g];
}

test('link sets the performance budget even in desktop mode',()=>{
  assert.equal(KNOBS_VERSION,8);
  for(const flag of ['performanceMode','directPicture','phonePace','skyFit','mobileLand','skyRelief',
    'lantern','twilight','particleCarry','sandboxV2','wildlife','grainMotion'])assert.ok(mobile[flag],flag);
  assert.equal(mobile.million,false);
  const [e,g]=make();
  assert.equal(g.knob('resolution').levels,7);
  assert.equal(g.knob('resolution').min,4);
  assert.equal(e.resLevel,5);
  assert.equal(e.sim.particleCount,e.sim.maxParticles);
  for(const key of ['clouds','far','simulation','plants']){
    const knob=g.knob(key);
    assert.equal(knob.level,knob.levels-1,key);
    assert.equal(knob.min,knob.level,key);
  }
  assert.deepEqual([e.renderW,e.renderH],[936,442]);
  const ratio=pixelRatio(3,1350,650,true);
  assert.ok(ratio**2*1350*650<=750001);
  assert.equal(pixelRatio(1,800,400,true),1);
  assert.equal(make('clarity=1')[0].resLevel,0);
  assert.equal(make('res=1')[1].phonePixels,null);
  assert.equal(make('clouds=0')[1].knob('clouds').min,0);
  assert.equal(make('sched=1')[0].sim.level,1);
});

test('performance banks keep all four draw lists, with an explicit million-grain comparison',async()=>{
  const c=await import('../../src/gpu/powder-clock.js');
  assert.equal(c.POWDER_COUNT,500000);
  assert.equal(c.BANKS,4);
  assert.equal(c.BANK_DRAW_CAP,28672);
  const clock=new c.PowderClock();
  assert.equal(clock.dispatchGroups(0,false,false,.13),821);
  assert.equal(clock.dispatchGroups(0,true,false,.13),1954);
  const saved=location.search;
  try {
    location.search=saved+'&million=1';
    assert.ok((await import('../../src/core/mobile.js?explicitMillion')).million);
    location.search='?v=1236&dawn=1';
    assert.ok((await import('../../src/core/mobile.js?normalPreset')).million);
  } finally { location.search=saved; }
});

test('GPU pressure reserves room for casts, then a quiet view recovers within the budget',()=>{
  const [e,g]=make();
  g.setReference(.11);
  const feed=(n,busy,interval,js)=>{
    for(let i=0;i<n;i++){
      g.workSample(busy,.11);
      g.update(interval,js,busy+js,16.67);
    }
  };
  g.wait=1000;
  feed(50,10,33.33,4);
  feed(1,12,55,4);
  assert.equal(e.resLevel,5);
  feed(38,31,33.33,4);
  assert.equal(e.resLevel,6);
  feed(840,4,33.33,2);
  assert.equal(e.resLevel,4);
  const [cpu,c]=make();
  c.wait=1000;
  for(let i=0;i<90;i++)c.update(50,26,31);
  assert.equal(cpu.resLevel,5);
});

test('defer before consuming input when the device has a queue',()=>{
  const [e]=make();
  assert.equal(e.queueFull,false);
  e._inFlight=1;
  assert.equal(e.queueFull,false);
  e._inFlight=2;
  assert.equal(e.queueFull,true);
  e._wave2Active=true;
  e._inFlight=1;
  assert.equal(e.queueFull,true);
  e._inFlight=0;
  assert.equal(e.queueFull,false);
});
