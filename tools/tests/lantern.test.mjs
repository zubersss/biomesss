import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.location={search:'?dawn=1'};
const {SunLight,lightCharge,reach}=await import('../../src/game/light.js');
const {Powers,LIGHT,WIND}=await import('../../src/game/powers.js');
const {TouchControls}=await import('../../src/ui/touch.js');
const flat={solidAt:()=>0};
const aim={x:51,z:52,y:0,hit:true},player={x:50,z:50,y:0};
function rig(){
  const p=new Powers(new Float32Array(96));
  p.setMap(flat);
  const input={sel:LIGHT,area:1,lightMode:0,cast:{}};
  const tick=(down=false,ms=0,pressed=false,released=false,cancelled=false,dir=false)=>{
    Object.assign(input.cast,{down,pressed,heldMs:ms,hasDir:dir,released,cancelled,dx:0,dy:1,mag:.12});
    p.update(1/30,input,player,aim,0,3072);
  };
  const tap=mode=>{input.lightMode=mode;tick(true,0,true);tick(false,50,false,true);};
  return {p,l:p.light,tick,input,tap};
}

test('gather increases reach and intensity continuously, even with a small flick',()=>{
  const {l,tick,p}=rig();
  tick(true,0,true);
  assert.equal(l.radius,50);assert.equal(l.power,1);
  for(let i=1;i<=75;i++){
    const old=l.radius,before=l.power;
    tick(true,i*1000/30,false,false,false,i>50);
    assert.ok(l.radius>=old && l.power>=before && l.radius===p.reticle.r);
  }
  tick(false,2510,false,true,false,true);
  assert.equal(l.radius,600);assert.equal(l.power,10);assert.ok(l.vz<0);
  assert.ok(p.b.every(x=>x===0));
  assert.ok(p.pulses.every(s=>!(s.t>0)));
  assert.equal(lightCharge(240),0);assert.equal(lightCharge(2440),1);
  assert.equal(reach(4,1),48);
});
test('a local sky can outlast the orb, shift across windows and clear independently',()=>{
  const {p,l,tick,tap,input}=rig();
  tap(0);tap(1);
  assert.ok(l.power>0 && !l.change && l.phase===1);
  assert.deepEqual([...l.zone.slice(0,3)],[51,52,50]);
  input.sel=WIND;for(let j=0;j<600;j++)tick();
  assert.equal(l.power,0);assert.equal(l.zone[3],1);
  p.shift(8,-7);assert.deepEqual([...l.zone],[43,59,50,1]);
  input.sel=LIGHT;input.lightMode=2;
  tick(true,0,true);tick(false,100,false,true,true);
  assert.deepEqual([...l.zone],[43,59,50,1]);
  tick(true,0,true);tick(false,2450,false,true);
  for(let j=0;j<22;j++)tick();
  assert.deepEqual([...l.zone],[51,52,600,-1]);
  tap(0);tap(0);assert.equal(l.change,true);
  assert.equal(l.phase,-1);tap(3);
  for(let j=0;j<22;j++)tick();
  assert.equal(l.zone[3],0);assert.equal(l.change,false);assert.ok(l.power>0);
  p.reset();assert.equal(l.phase,0);assert.ok(l.zone.every(x=>x===0));
});
test('the orb clears a deep lake and its shadow footprint stays fixed during charge',()=>{
  const lake={solidAt:()=>-9,layers:[0,0,0,10],inside:()=>true,_bilinear:(_a,_x,_z,s,c)=>{assert.equal(s,4);assert.equal(c,3);return 10;}};
  const l=new SunLight();
  l.place(lake,10,14,20);
  for(let i=0;i<60;i++){l.update(1/30,lake);assert.ok(l.y>=1.85);}
  const hill={solidAt:(x,z)=>x===6?8:0};
  l.place(hill,0,0,50,0);
  const first=l.visibility.slice();
  assert.equal(l.vertices[8*17+14],0);assert.equal(l.vertices[8*17+2],255);
  l.aim(0,0,0,50,1);l.trace(hill);assert.deepEqual(first,l.visibility);
  l.trace(flat);assert.ok(l.vertices[8*17+14]>0&&l.vertices[8*17+14]<255);
});
test('the small sun switches modes only between casts',()=>{
  const t=Object.create(TouchControls.prototype);
  Object.assign(t,{cast:{down:false},sel:LIGHT,lightMode:0,_showSel(){}});
  for(const mode of [1,2,3,0]){t.selectLight();assert.equal(t.lightMode,mode);}
  t.cast.down=true;t.selectLight();assert.equal(t.lightMode,0);
});
