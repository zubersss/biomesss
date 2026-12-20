import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pacer, lateThreshold } from '../../src/core/pacer.js';

function display(hz){
  const queued=new Map();
  let next=0, now=0;
  globalThis.requestAnimationFrame=fn=>{queued.set(++next,fn);return next;};
  globalThis.cancelAnimationFrame=id=>queued.delete(id);
  return {
    queued,
    tick(){
      now+=1000/hz;
      const batch=[...queued.values()];
      queued.clear();
      for(const fn of batch)fn(now);
    },
  };
}

for(const hz of [48,60,72,80,90,120,144,165]){
  test('30 FPS cadence on '+hz+' Hz',async()=>{
    const p=new Pacer(), screen=display(hz);
    const calibration=p.calibrate(18);
    for(let i=0;i<18;i++){screen.tick(); await Promise.resolve();}
    await calibration;
    const intervals=[];
    p.start((t,dt)=>intervals.push(dt));
    for(let i=0;i<hz*4;i++)screen.tick();
    p.stop();
    assert.equal(p.frames,120);
    assert.equal(screen.queued.size,0);
    const lateAt=lateThreshold(p.target,p.refresh);
    for(const dt of intervals)assert.ok(dt<=lateAt && Math.abs(dt-1000/30)<1000/hz+.001);
    assert.ok(Math.max(...intervals)+1000/hz>lateAt);
  });
}

test('a restart retains one RAF, deferred frames keep their elapsed time',()=>{
  const p=new Pacer(), screen=display(60);
  p.start(()=>assert.fail('stale frame'));
  p.stop();
  const calls=[];
  p.start((t,interval)=>{calls.push(Math.round(interval));return calls.length!==2;});
  assert.equal(screen.queued.size,1);
  for(let i=0;i<6;i++)screen.tick();
  assert.deepEqual(calls,[33,33,50,33]);
  assert.equal(p.frames,3);
  p.stop();
  assert.equal(screen.queued.size,0);
});
