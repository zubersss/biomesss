import assert from 'node:assert/strict';
import test from 'node:test';
import {Folk, DEER} from '../../src/game/folk.js';
import {folkBody} from '../../src/gpu/folk.js';
import {Powers} from '../../src/game/powers.js';

const map = {meta:{id:'test'}, size:1024, inside:()=>true, solidAt:()=>0};
const dt = 1/30;

test('Herd spacing survives a steering calculation and excludes departed animals', () => {
  const f = new Folk(map);
  const herd = {kind:DEER, members:[], gx:180, gz:100, mode:'graze', t:30, scared:0};
  const gap = folkBody(DEER).length * 1.4;
  const a = f.spawn(DEER,100,100,{herd});
  const b = f.spawn(DEER,100 + gap/2,100,{herd});
  herd.members.push(a, b, {x:900,z:900,gone:true});
  f._herd(herd,dt,null);
  assert.equal(herd.alive,2);
  assert.equal(herd.x,(a.x + b.x)/2);
  assert.equal(herd.gap,gap);
  Object.assign(a,{gx:100,gz:110,t:2});
  const velocity = f._think(a,dt,{x:700,z:700},0);
  assert.ok(Math.abs(velocity[0]+.75)<1e-12);
  assert.equal(velocity[1],a.K.walk);
  b.gone = true;
  const next = f._think(a,dt,{x:700,z:700},0);
  assert.equal(next,velocity);
  assert.deepEqual(next,[0,a.K.walk]);
});

test('Vacant probes before the last occupied slot cannot retain a previous occupant', () => {
  const f = new Folk(map);
  const a = f.spawn(DEER,100,100), b = f.spawn(DEER,120,130);
  const sim = {folkPoints:new Float32Array(16).fill(7),folkSeq:9};
  f._remove(a,0);
  f._ask(sim);
  assert.equal(sim.folkN,b.slot+1);
  assert.deepEqual([...sim.folkPoints],[7,7,7,7, 1,1,0,7, 120,130,.5,7, 7,7,7,7]);
});

test('Expired fog and lightning compact in place, preserving draw order and clearing stale data', () => {
  const p = new Powers(new Float32Array(96));
  const bolts = p._bolts, fogs = p._fogs;
  for (const x of [40,50,60,70]) {
    p._sheet(x,100,1);
    p._puff(x,100,6,.8,3,0,0,x===70);
  }
  bolts[1].age = bolts[2].age = 1;
  fogs[1].life = 0;
  fogs[2].d = 0;
  const input = {sel:0,area:.5,cast:{down:false,pressed:false,released:false,heldMs:0,dx:0,dy:0,mag:0,peak:0}};
  const step = () => p.update(dt,input,{x:100,y:0,z:100},{x:100,y:0,z:90,hit:true},0,map.size);
  step();
  assert.equal(p._bolts,bolts);
  assert.equal(p._fogs,fogs);
  assert.deepEqual(bolts.map(b=>b.x),[40,70]);
  assert.deepEqual([p.bolts[0],p.bolts[4],p.bolts[8]],[70,40,0]);
  assert.deepEqual([p.fogs[0],p.fogs[4],p.fogs[8]],[40,70,0]);
  assert.deepEqual([...p.fogSteam.slice(0,3)],[0,1,0]);
  for (const b of bolts) b.age = 1;
  for (const puff of fogs) puff.life = 0;
  step();
  for (const data of [p.bolts,p.bolts2,p.boltx,p.fogs,p.fogRise,p.fogSteam]) assert.ok(data.every(x=>x===0));
});
