import assert from 'node:assert/strict';
import { whirlMotion } from '../../src/core/whirl-motion.js';
globalThis.location={search:'?dawn=1&v=1224'};
const { ParticleBall }=await import('../../src/game/particle-ball.js');
const { PowderClock }=await import('../../src/gpu/powder-clock.js');
const { grainMotion }=await import('../../src/core/mobile.js');
assert.ok(grainMotion);
const clock=new PowderClock(), u=new Float32Array(32), now=new Float32Array(16);
function step(tick){
  const matches=whirlMotion(u,0,now,16);
  clock.match(matches,false);
  u.set(now);
  clock.write(u,24,tick,1/30,20,16);
  return Array.from(u.slice(28,32));
}
now.set([90,100,4,70]);step(0);
now[0]++;step(1);
now[0]++;step(2);
now.set([93,100,4,70],12);now.set([120,80,4,70]);
assert.deepEqual(step(3),[0,0,3,0]);
now[0]+=1;now[12]++;
assert.deepEqual(step(4),[1,0,4,0]);
now[0]=95;now[1]=100;now.fill(0,12);
assert.deepEqual(step(5),[4,0,0,0]);
now[0]+=384;
assert.deepEqual(step(6),[0,0,0,0]);
const ball=new ParticleBall(), pw={b:new Float32Array(96),pulses:[],_height:()=>0};
pw.b.set([90,100,50,4,0,0,32,2,0,0,1,.5]);
function aim(t,x) {
  pw.b[0]=x;ball.step(pw,1/30);
  clock.match(0,ball.discontinuous);
  u.set(ball.data.subarray(8),20);
  clock.write(u,24,t,1/30,20,16);
  return u[24];
}
assert.equal(aim(7,90),0);assert.equal(aim(8,91),1);
assert.equal(aim(9,92),2);
assert.equal(aim(10,55),0);
assert.equal(aim(11,56),1);
assert.ok(Math.abs(u[27]-4/30)<1e-5);
console.log('Bank motion follows a moving Whirl across slots. Discontinuous aim drops stale translation, retaining elapsed time.');
