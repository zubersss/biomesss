// Trunks, house corners, the eye behind a wall and the forgiving jump.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1&fusion=1'};
const {Solids}=await import('../../src/game/solids.js');
const {Folk}=await import('../../src/game/folk.js');
const {Player,JUMP}=await import('../../src/game/player.js');

const map=(name,rows)=>({solidAt:()=>0,plants:{chunk:64,data:new Float32Array(rows.flat()),kinds:[{name,chunks:new Float32Array([0,rows.length,32,32])}]}});

test('A body slides round a trunk, walks past a felled one and flies over a low crown',()=>{
  const m=map('oak',[[30,30,1,0],[40,30,0,0]]),s=new Solids();
  let x=27,z=30.05;
  for(let i=0;i<80;i++){x+=.16;if(s.trunks(m,x,z,0,.3)){x+=s.out[0];z+=s.out[1];}assert.ok(Math.hypot(x-30,z-30)>.4);}
  assert.ok(x>33,'gets round it');
  assert.equal(s.trunks(m,40,30,0,.3),false);
  assert.equal(s.trunks(m,30,30,9,.3),false);
  assert.equal(s.trunks(map('fern',[[30,30,1,0]]),30,30,0,.3),false);
});

test('A leaning palm stops the head where the trunk is and follows a moved window',()=>{
  const m=map('leanpalm',[[30,30,1,.25]]),s=new Solids();   // a quarter turn: it leans along +z
  assert.equal(s.trunks(m,30,31.32,.2,.3),true);
  assert.equal(s.trunks(m,31.3,30,.2,.3),false);
  m.plants.data[0]=10;s.shift();
  assert.equal(s.trunks(m,10,31.32,.2,.3),true);
});

test('A square house keeps its corners. A round hut and a ruin do not grow any',()=>{
  const h={x:0,y:0,z:0,w:5.6,d:5.6,hh:3,yaw:0,rad:2.8,damage:0,style:2};
  const push=(over,x,z)=>Folk.prototype.pushOut.call({houses:[{...h,...over}]},x,z,0).slice();
  assert.ok(Math.hypot(...push({},2.7,2.7))>.3);
  assert.deepEqual(push({},3.3,3.3),[0,0]);
  assert.deepEqual(push({style:5},2.7,2.7),[0,0]);
  assert.deepEqual(push({damage:1},0,0),[0,0]);
});

test('The eye stops in front of a wall, sees over a low roof and ignores a house it is inside',()=>{
  const s=new Solids(),folk={houses:[{x:0,y:0,z:0,w:6,d:6,hh:3,yaw:.5,damage:0}]};
  const e=(x,y,z,dx,dy,dz)=>s.eye(folk,null,x,y,z,dx,dy,dz,6.2,.3);
  assert.ok(e(5,1.7,0,-1,0,0)<2.6);
  assert.equal(e(5,1.7,0,1,0,0),6.2);
  // Against a plain march along the ray, from all round the house.
  const h=folk.houses[0],c=Math.cos(h.yaw),q=Math.sin(h.yaw),top=h.hh+.18*6+.3;
  const inside=(x,y,z)=>Math.abs(x*c+z*q)<3.3&&Math.abs(z*c-x*q)<3.3&&y<top;
  for(let i=0;i<200;i++){
    const a=i*2.4,x=Math.cos(a)*7,z=Math.sin(a)*7,b=i*1.7,up=.3*Math.sin(i),n=Math.cos(up);
    const d=[Math.cos(b)*n,Math.sin(up),Math.sin(b)*n];
    let t=0;while(t<6.2&&!inside(x+d[0]*t,1.7+d[1]*t,z+d[2]*t))t+=.01;
    assert.ok(Math.abs(e(x,1.7,z,...d)-(t<6.2?Math.max(.8,t-.12):6.2))<.03);
  }
  assert.equal(e(0,1.7,0,1,0,0),6.2);
  const keep={bound:155,x:0,y:0,z:0,cap:10};
  assert.ok(s.eye(null,keep,5,1.7,0,-1,0,0,6.2,.3)<2);
  assert.equal(s.eye(null,{...keep,bound:0},5,1.7,0,-1,0,0,6.2,.3),6.2);
});

test('A press just before landing or just past a ledge still jumps, once',()=>{
  const around={solid:0,water:0,windX:0,windZ:0,gravity:1,pullX:0,pullY:0,pullZ:0,floorAt:()=>0,movement:true};
  const input=o=>({moveX:0,moveY:0,...o}),dt=1/30;
  const p=new Player();p.y=.22;p.vy=-3;p.onGround=false;
  p.update(dt,input({jumpPressed:true}),0,around);let best=p.vy;
  for(let i=0;i<5;i++){p.update(dt,input(),0,around);best=Math.max(best,p.vy);}
  assert.ok(best>JUMP-.5);
  for(let i=0;i<60;i++)p.update(dt,input(),0,around);
  assert.ok(p.onGround&&p.vy<=0,'one press, one jump');
  const q=new Player();q.y=5;q.update(dt,input(),0,around);
  assert.equal(q.onGround,false);
  q.update(dt,input({jumpPressed:true}),0,around);assert.ok(q.vy>4);
  q.update(dt,input({jumpPressed:true}),0,around);const v=q.vy;q.update(dt,input(),0,around);assert.ok(q.vy<v,'no second jump in the air');
});
