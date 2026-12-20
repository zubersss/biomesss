import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.location={search:'?dawn=1'};
const {Powers,GRAVITY,WIND,areaFor,SEND_MS}=await import('../../src/game/powers.js');
const {BALL_HELD,BALL_DRIFT,BALL_THROW}=await import('../../src/game/particle-ball.js');
const {BenchDriver}=await import('../../src/core/bench.js');
const {flowScript}=await import('../../src/game/benchscript.js');

function setup(enabled=true){
  const p=new Powers(new Float32Array(96));
  const a=p.particleBall.data;
  p.particleBall.enabled=enabled;
  p.windAt=(x,z,out)=>{out[0]=4;out[1]=0;return out;};
  const cast={pressed:true,down:true,released:false,heldMs:0,dx:0,dy:0,hasDir:false,peak:0,mag:0};
  const input={sel:GRAVITY,area:areaFor(15,GRAVITY),cast};
  const player={x:500,y:3,z:500,inWater:0},aim={x:500,y:3,z:470,hit:true};
  const tick=(n=1)=>{
    while(n--){
      p.update(1/30,input,player,aim,0,3072);
      cast.pressed=false;cast.released=false;
      if(cast.down)cast.heldMs+=1000/30;
    }
  };
  const release=()=>{cast.released=true;cast.down=false;tick();};
  const flick=()=>Object.assign(cast,{dx:1,dy:0,hasDir:true,mag:1,peak:1});
  return {p,a,cast,tick,release,flick,input,aim};
}
test('a distant throw can land without retaking the second Gather on release',()=>{
  const {p,a,cast,tick,flick,release,aim}=setup();
  tick(45);flick();tick();release();
  const shot=p.pulses.find(q=>q.tag==='throw'&&q.t>0);
  aim.x+=120;
  Object.assign(cast,{pressed:true,down:true,heldMs:0,dx:0,hasDir:false,mag:0,peak:0});
  tick(18);
  assert.equal(a[6],BALL_HELD);
  assert.ok(shot.t>0 && shot.detached);
  release();tick(3);
  assert.equal(a[6],BALL_DRIFT);
  assert.ok(Math.abs(a[0]-aim.x)<1);
});

test('a nearby shot returns to the new Gather gradually without losing its banks',()=>{
  const {p,a,cast,tick,flick,release,aim}=setup();
  tick(45);flick();tick();release();tick(3);
  const old=a[0];
  aim.x=old+10;
  // Begin at the first held frame, after the tap threshold.
  Object.assign(cast,{pressed:true,down:true,heldMs:260,dx:0,hasDir:false,mag:0,peak:0});
  tick();
  assert.equal(a[6],BALL_HELD);
  assert.ok(a[0]>old && a[0]-old<2);
  assert.ok(!p.particleBall.discontinuous);
  tick(28);assert.ok(Math.abs(a[0]-aim.x)<.1);
  assert.ok(!p.pulses.some(q=>q.t>0 && (q.tag==='throw'||q.tag==='throwWind')));
});
test('longer holds carry the walking tornado further and extend a stationary Whirl',()=>{
  function cast(frames,launch){
    const {p,input,tick,flick,release}=setup();
    input.sel=WIND;
    input.area=areaFor(4,WIND);
    tick(frames);
    if(launch){flick();tick();}
    release();
    const q=p.pulses.find(v=>v.t>0 && v.args[3]===1 && v.args[7]===1);
    assert.ok(q);
    return q.T;
  }
  for(const send of [true,false]){
    const short=cast(36,send),medium=cast(150,send),long=cast(450,send);
    assert.ok(short<medium && medium<long);
    assert.equal(long,send?30:24);
  }
});
test('steering a tornado builds lifetime without restarting the swirl',()=>{
  const {p,input,tick,flick,release}=setup();
  input.sel=WIND;
  input.area=areaFor(4,WIND);
  tick(60);flick();tick();
  const q=p.pulses.find(v=>v.tag==='tornado');
  const initial=q.T,age=q.T-q.t;
  tick(60);
  assert.ok(Math.abs(q.T-initial-3)<1e-5);
  assert.ok(Math.abs(q.T-q.t-age-2)<1e-5);
  release();
  const left=q.t;
  tick(30);
  assert.ok(Math.abs(left-q.t-1)<1e-5);
});
test('Gather charges quickly and both releases retain the charge',()=>{
  function run(frames,throwIt){
    const {p,tick,release,flick}=setup();tick(frames);
    if(frames>=120)assert.equal(p.might,1);
    if(throwIt){flick();tick();}
    release();
    if(!throwIt)return p.particleBall.driftSeconds;
    const t=p.pulses.find(q=>q.tag==='throw'&&q.t>0);
    assert.equal(t.T,p.pulses.find(q=>q.tag==='throwWind'&&q.t>0).T);
    return t.T;
  }
  assert.ok(run(32,false)<run(120,false));
  assert.ok(run(32,true)<run(120,true));
});
test('ground gather follows aim, then drifts in the wind without another ground impulse',()=>{
  const {p,a,tick,release}=setup();
  tick(150);
  assert.equal(a[6],BALL_HELD);
  assert.equal(p.shake,0);
  assert.ok(a[3]>2.9 && a[3]<3.2 && a[4]>23);
  const x=a[0],r=a[3];
  release();
  assert.equal(a[6],BALL_DRIFT);
  tick(30);
  assert.ok(a[0]>x+1 && a[0]<x+3);
  assert.equal(a[3],r);
  assert.equal(a[7],1);
  assert.ok(p.pulses.every(b=>b.t<=0));
  const moved=a[0];
  p.shift(96,192);
  assert.equal(a[0],moved-96);
  tick(Math.round((p.particleBall.driftSeconds-2)*30));
  assert.ok(a[7]>0 && a[7]<1);
  tick(32);
  assert.ok(a.every(v=>v===0));
});
for(const when of ['held','up'])test('a flick on '+when+' launches one moving ball',()=>{
  const {a,p,cast,flick,tick,release}=setup();
  tick(90);
  assert.ok(cast.heldMs>SEND_MS);
  const x=a[0];
  flick();
  if(when==='held')tick();
  release();
  assert.equal(a[6],BALL_THROW);
  tick(5);
  assert.ok(a[0]>x+4 && a[8]>0);
  assert.equal(p.pulses.filter(q=>q.tag==='throw'&&q.t>0).length,1);
  p.reset();
  assert.ok(a.every(v=>v===0));
});
test('a driver rejection preserves the ordinary cast',()=>{
  const {a,tick,release,p}=setup(false);
  tick(165);
  release();
  assert.ok(a.every(v=>v===0));
  assert.ok(p.pulses.some(q=>q.t>0));
});
test('a gravity tap does not leave a drifting ball',()=>{
  const {tick,release,a,p}=setup();
  tick(2);
  release();
  assert.equal(a[6],0);
  assert.equal(p.shake,0);
  assert.ok(p.pulses.some(q=>q.tag==='gravityRing' && q.t>0));
});
test('when a gathered water ball lands its splash still reaches the world',()=>{
  const {p}=setup();
  p.wb.list.push({});
  p.wb.update=()=>{p.wb.bursts.push({x:500,z:490,y:3,r:5,n:10,ice:0});};
  p._waterBalls(1/30,-1,{down:false},500,3,490,3072);
  assert.ok(p.pulses.some(q=>q.t>0 && q.args[3]===3));
  assert.ok(p.pulses.some(q=>q.t>0 && q.args[3]===15 && q.tag==='gravityRing'));
});
test('phone throw route packs before the slide, then lands with a world-only shock',()=>{
  const base=flowScript('prairie',true),stress=flowScript('prairie',true,true);
  const seconds=script=>script.reduce((n,s)=>n+s.dur,0);
  assert.equal(seconds(stress),seconds(base));
  const player={x:500,y:3,z:500,inWater:0},aim={x:500,y:3,z:490,hit:true};
  const driver=new BenchDriver(),cam={yaw:0,pitch:.16,sens:1};
  const p=new Powers(new Float32Array(96));
  const shots=stress.filter(seg=>seg.casts?.some(c=>c.slide));
  assert.equal(shots.length,2);
  for(const seg of shots){
    driver.begin(seg);
    let held=0,thrown=0,hit=false;
    for(let i=0;i<Math.round(seg.dur*30);i++){
      driver.update(i/30,1/30,player,cam,i*1000/30);
      p.update(1/30,driver,player,aim,0,3072);
      driver.take();
      const mode=p.particleBall.data[6];
      if(mode===BALL_HELD)held++;
      if(mode===BALL_THROW){
        assert.ok(held>65);
        thrown++;
      }
      if(thrown && p.pulses.some(q=>q.tag==='gravityRing'&&q.t>0))hit=true;
      assert.equal(p.shake,0);
    }
    assert.ok(held>65 && thrown>55 && hit,JSON.stringify({held,thrown,hit}));
  }
});
test('the small Whirl preview launches a walking tornado',()=>{
  const {p,tick,cast}=setup();
  cast.down=cast.pressed=false;
  p.previewFlow(WIND,500,470,0,true);
  tick(30);
  assert.ok(p.pulses.some(q=>q.tag==='previewWhirl' && q.t>0));
  tick(60);
  const q=p.pulses.find(q=>q.tag==='tornado' && q.t>0);
  assert.ok(q && q.vz<-10 && Math.abs(q.args[2]-4.8)<.01);
  assert.ok(q.args[1]<465);
});
for(const launch of [false,true])test('preview releases a '+(launch?'throw':'drifting ball'),()=>{
  const {p,a,tick,cast}=setup();
  cast.down=cast.pressed=false;
  p.previewFlow(GRAVITY,500,470,0,launch);
  tick(90);
  assert.equal(a[6],BALL_HELD);
  tick(66);
  assert.equal(a[6],launch?BALL_THROW:BALL_DRIFT);
  tick(185);
  assert.equal(a[6],0);
});
