// Loose masonry as rigid bodies: faces, piles, banks, walls and feet.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1&fusion=1'};
const {Keep}=await import('../../src/game/keep.js');
const {clearance}=await import('../../src/game/tumble.js');

const loop={life:0},far=()=>({x:60,y:0,z:90,vx:0,vz:0});
const land=(f=()=>0)=>({cell:2,n:64,size:128,version:1,terrainVersion:1,solidAt:f,inside:()=>true,meta:{id:'prairie'}});
const run=(k,m,seconds,p=far(),folk=null,hz=30)=>{for(let i=0;i<seconds*hz;i++)k.step(1/hz,m,loop,p,null,folk);};
const loose=k=>k.blocks.slice(0,k.n).filter(b=>b.state!==0);
// Degrees between the vertical and the block's nearest face.
const tilt=b=>{
  const {qx:x,qy:y,qz:z,qw:w}=b;
  return Math.acos(Math.min(1,Math.max(Math.abs(2*(x*y+z*w)),Math.abs(1-2*(x*x+z*z)),Math.abs(2*(y*z-x*w)))))*180/Math.PI;
};
function brick(m,x,y,z,over={}){
  const k=new Keep();k.fenceSplinters(x,z,x+1,z,y);k.n=1;const b=k.blocks[0];
  Object.assign(b,{x,y,z,vx:0,vy:0,vz:0,spin:0,...over});
  return {k,b};
}

test('A fallen tower lies on its faces, still, above the ground and at any frame rate',()=>{
  for(const hz of [30,60]){
    const k=new Keep(),m=land();
    k.raise(m,60,60,0);k.breakAt(60,1,60,3);run(k,m,9,far(),null,hz);
    const all=loose(k),t=all.map(tilt).sort((a,b)=>a-b);
    assert.equal(all.length,155);assert.equal(k.moving,0);
    assert.ok(t[77]<4,`median ${t[77]}`);
    assert.ok(t.filter(v=>v>15).length<all.length*.22);
    for(const b of all){
      assert.ok(Math.abs(Math.hypot(b.qx,b.qy,b.qz,b.qw)-1)<1e-6);
      assert.ok(b.y-clearance(b)>-.01);
    }
  }
});

test('Taking the lower stones lets the ones leaning on them fall',()=>{
  const k=new Keep(),m=land();
  k.raise(m,60,60,0);k.breakAt(60,1,60,3);run(k,m,9);
  const top=loose(k).filter(b=>b.on>=0&&b.y-b.ey>.2).sort((a,b)=>b.y-a.y)[0];
  assert.ok(top,'something rests on something');
  for(const b of loose(k))if(b!==top&&Math.hypot(b.x-top.x,b.z-top.z)<2.5)b.x+=40;
  run(k,m,3);
  assert.ok(top.y-clearance(top)<.02);assert.equal(k.moving,0);
});

test('A grade past the grip carries a beam down. A gentler one holds it',()=>{
  const slope=s=>{
    const m=land(x=>x*s),{k,b}=brick(m,50,50*s+.3,50);
    run(k,m,3,{x:50,y:0,z:80});
    assert.ok(b.y>=m.solidAt(b.x,b.z));
    return [50-b.x,b.state];
  };
  const [steep,moving]=slope(1.19),[gentle,rest]=slope(.42);
  assert.ok(steep>5&&steep<14);assert.equal(moving,1);
  assert.ok(gentle<.3);assert.equal(rest,2);
});

test('Loose stone bounces off a standing tower and a house but falls freely inside a broken one',()=>{
  const m=land(),k=new Keep();
  k.raise(m,60,60,0);k.fractureGround(m,40,0,60,4,1);
  const c=k.blocks[k.n-1];
  Object.assign(c,{delay:0,fresh:false,x:54,y:2,z:60,vx:14,vy:3,vz:0});
  for(let i=0;i<45;i++){k.step(1/30,m,loop,far(),null,null);assert.ok(Math.hypot(c.x-60,c.z-60)>2.4||c.y>k.cap-.3);}
  assert.equal(k.bound,155);

  const h={x:30,y:0,z:60,hh:3,w:4,d:6,yaw:.4,rad:4,damage:0},folk={houses:[h]};
  const {k:q,b}=brick(m,23,1.5,60,{vx:9,vy:2});
  const inside=()=>{const x=b.x-h.x,z=b.z-h.z,c=Math.cos(h.yaw),s=Math.sin(h.yaw);return Math.abs(x*c+z*s)<1.9&&Math.abs(z*c-x*s)<2.9;};
  for(let i=0;i<60;i++){q.step(1/30,m,loop,far(),null,folk);assert.ok(!inside());}
  assert.equal(h.damage,0);
  Object.assign(b,{x:30,y:2,z:60,vx:3,state:1});run(q,m,3,far(),folk);
  assert.ok([b.x,b.y,b.z].every(Number.isFinite));
});

test('Feet scatter light pieces, barely shift a slab, and leave rubble alone when standing',()=>{
  const m=land(),go=(over,vx)=>{
    const {k,b}=brick(m,50,.1,60,over);run(k,m,2);
    const p={x:b.x-1.2,y:0,z:60,vx,vz:0},x=b.x;
    for(let i=0;i<20;i++){p.x+=vx/30;k.step(1/30,m,loop,p,null,null);}
    return b.x-x;
  };
  assert.ok(go({w:.3,h:.2,d:.3,mass:.018},5)>.8);
  assert.ok(go({w:2.2,h:.9,d:2,mass:3.9},5)<.25);
  assert.equal(go({w:.3,h:.2,d:.3,mass:.018},0),0);
});

test('A heavy fall wakes settled rubble and light grit does not',()=>{
  const m=land(),drop=mass=>{
    const {k,b:a}=brick(m,50,.6,60,{w:.9,h:.8,d:.9,radius:.4,mass:.65});
    run(k,m,4);assert.equal(a.state,2);
    k.fenceSplinters(90,60,91,60,0);k.n=2;const b=k.blocks[1];
    Object.assign(b,{x:a.x+.25,y:a.y+3,z:a.z+.1,vx:0,vy:-6,vz:0,spin:0,mass,radius:.4});
    let woken=false;
    for(let i=0;i<30;i++){k.step(1/30,m,loop,far(),null,null);woken||=a.state===1;}
    return woken;
  };
  assert.equal(drop(.03),false);assert.equal(drop(.7),true);
});
