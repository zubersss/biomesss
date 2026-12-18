import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Keep,MAX_STONES} from '../../src/game/keep.js';
import {EV,E_CUT,K_LINE,V_TYPE,V_KIND,V_X0,V_X1,V_Z0,V_Z1,V_Y,V_HALF,V_FLAGS,F_PENDING} from '../../src/game/sword.js';

const map={solidAt:(x,z)=>.02*x-.04*z};
const player={x:20,y:5,z:23},loop={life:0};
function tower(){
  const k=new Keep();k.raise(map,20,40,0);
  return k;
}
function finish(k,dt){
  let hit=false;
  for(let i=0;i<10/dt;i++){
    k.step(dt,map,loop,player);
    if(k.impact>0)hit=true;
  }
  assert.ok(hit);
  assert.equal(k.moving,0);
  for(const b of k.blocks.slice(0,k.n)){
    assert.ok(Math.abs(Math.hypot(b.qx,b.qy,b.qz,b.qw)-1)<1e-5);
    if(b.state)assert.ok(b.y-b.ey>=map.solidAt(b.x,b.z)-.001);
  }
}

test('Sever splits actual masonry at the blade plane and preserves its top until contact',()=>{
  const k=tower(),plane=k.y+3.92,n=k.n;
  const volume=()=>k.blocks.slice(0,k.n).reduce((v,b)=>v+b.w*b.h*b.d,0);
  const before=volume();
  k.breakAt(k.x,plane,k.z,8,true);
  assert.ok(k.n>n&&k.n<=MAX_STONES);
  assert.ok(Math.abs(volume()-before)<1e-6);
  const pieces=k.blocks.slice(0,k.n);
  for(const b of pieces)assert.ok(b.state?b.y-.5*b.h>=plane-1e-5:b.y+.5*b.h<=plane+1e-5);
  const upper=pieces.filter(b=>b.state),a=upper[0],b=upper.at(-1);
  const separation=()=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const d=separation();
  for(let i=0;i<24;i++)k.step(1/30,map,loop,player);
  assert.ok(Math.abs(separation()-d)<1e-5&&a.pitch>0);
  assert.equal(k.sections[0].n,upper.length);
  const x=k.sections[0].x;k.shift(3,4);
  assert.equal(k.sections[0].x,x-3);
  k.shift(-3,-4);
  finish(k,1/30);
  assert.ok(Math.abs(separation()-d)>.1);
});

test('Vertical sword cuts release two opposing sections, delayed while time is stopped',()=>{
  const k=tower(),events=new Float32Array(EV),sw={nEvents:1,events};
  events[V_TYPE]=E_CUT;events[V_KIND]=K_LINE;events[V_HALF]=.6;
  events[V_X0]=events[V_X1]=k.x;events[V_Z0]=30;events[V_Z1]=50;events[V_Y]=12;
  events[V_FLAGS]=F_PENDING;k.swordCuts(sw);assert.equal(k.bound,k.n);
  events[V_FLAGS]=0;k.swordCuts(sw);assert.equal(k.bound,0);
  assert.equal(k.sections.filter(g=>g.n).length,2);
  assert.ok(k.sections[0].ux*k.sections[1].ux<0);
  finish(k,.1);
});

test('A blast ejects three independent sectors that settle at either simulation step',()=>{
  for(const dt of [1/30,.1]){
    const k=tower();
    k.breakAt(20,k.y+4.16,40,15);
    assert.equal(k.bound,0);
    assert.equal(k.sections.filter(g=>g.n).length,3);
    finish(k,dt);
    const field=new Float32Array(96);
    field.set([20,40,50,4,0,0,32,2,20,40,10,1]);
    k.step(1/30,map,loop,player,{b:field});
    assert.ok(k.moving>0);
  }
});

test('Two colliding fragments exchange momentum, and loose timbers respect the shared pool',()=>{
  const k=new Keep();
  k.splinters({x:20,z:40,y:0,w:4,d:4,yaw:0},5);
  const a=k.blocks[0],b=k.blocks[1];
  k.n=2;a.x=20;b.x=20.36;
  a.z=b.z=40;a.y=b.y=6;a.vy=b.vy=a.vz=b.vz=0;a.vx=2;b.vx=-2;
  k.step(1/60,map,loop,player);
  assert.ok(a.vx<0&&b.vx>0);
  for(let i=0;i<15;i++)k.splinters({x:20,z:40,y:0,w:4,d:4,yaw:0},5);
  assert.equal(k.n,MAX_STONES);
});
