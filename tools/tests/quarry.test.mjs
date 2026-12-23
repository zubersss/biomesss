import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1&fusion=1'};
const {Keep,MAX_STONES}=await import('../../src/game/keep.js');
const {CHIP_TRIANGLES,CHIP_VERTICES,chipSupport}=await import('../../src/game/quarry.js');
const {ArcanaDraw}=await import('../../src/gpu/arcana.js');
const {FolkCut}=await import('../../src/game/folkcut.js');
const {ParticleBall,BALL_HELD,BALL_THROW,BALL_DRIFT}=await import('../../src/game/particle-ball.js');

function setup(height=()=>0){
  const k=new Keep(),m={solidAt:height,terrainVersion:0,meta:{id:'snow'}};
  const p={x:0,y:1,z:10},loop={life:0};
  const powers={b:new Float32Array(96),particleBall:new ParticleBall(),pulses:[],hole:{on:false},
    _height:height,timeAt:()=>({scale:1}),windAt:()=>[2,0]};
  const h={x:30,y:0,z:0,hh:3,w:4,d:6,yaw:.3,rad:4,style:1,damage:0,
    seed:.2,char:0,burnt:0,fire:0,ice:0,found:.24,snowRoof:0,v:{on:true}};
  const folk={houses:[h],hits:0,happened(e){assert.equal(e.hurt[0],h);this.hits++;}};
  folk._cut=new FolkCut(folk);
  const pieces=()=>k.blocks.slice(0,k.n);
  function step(n){
    for(let i=0;i<n;i++){
      powers.particleBall.step(powers,1/30);
      k.step(1/30,m,loop,p,powers,folk);
      assert.ok(k.quarry.sweeps<=12&&k.n<=MAX_STONES);
    }
  }
  function gather(){
    powers.b.set([0,0,10,4,0,0,36,2,0,0,0,1]);step(40);
    assert.equal(powers.particleBall.data[6],BALL_HELD);
    assert.ok(k.quarry.captured>=10);
  }
  return {k,m,p,loop,powers,h,folk,step,pieces,gather};
}

test('The cut fits pre-crater snow and falling slabs wake only after the bed changes',()=>{
  let offset=3;
  const {k,m,step,pieces}=setup((x,z)=>offset+.13*x-.08*z);
  assert.equal(k.fractureGround(m,0,25,0,12,1),0);
  assert.ok(k.fractureGround(m,0,3,0,12,1)>15);
  for(const b of pieces()){
    assert.ok(b.tint>4&&b.tint<5);
    const x=b.x+b.ux*Math.sin(b.pitch)*b.h*.5,z=b.z+b.uz*Math.sin(b.pitch)*b.h*.5;
    assert.ok(Math.abs(m.solidAt(x,z)-b.y-Math.cos(b.pitch)*b.h*.5)<1e-5);
  }
  offset=0;m.terrainVersion++;step(220);
  assert.equal(k.moving,0);
  m.terrainVersion++;step(1);assert.equal(k.moving,0);
  const stone=k.blocks[0],y=stone.y;
  offset=-4;m.terrainVersion++;step(6);
  // Six 30 Hz steps of free fall from rest cover 19.62 cm.
  assert.ok(Math.abs(y-stone.y-.1962)<.01);
  step(160);assert.equal(k.moving,0);
});

test('Unpowered rock follows one free-fall arc at different frame rates and glances downhill',()=>{
  for(const hz of [30,60,120]){
    const {k,m,p,loop}=setup((x,z)=>.36*x);
    k.fractureGround(m,0,0,0,6);k.n=1;
    const b=k.blocks[0];
    b.x=b.z=b.vx=b.vy=b.vz=b.spin=0;b.y=8;
    const advance=n=>{for(let i=0;i<n;i++)k.step(1/hz,m,loop,p);};
    advance(hz);
    assert.ok(Math.abs(b.y-(8-4.905))<1e-5);
    assert.ok(Math.abs(b.vy+9.81)<1e-5);
    advance(hz*5);
    assert.ok(b.x<-.2&&b.y>=m.solidAt(b.x,b.z)+b.ey-.001);
    assert.equal(k.moving,0);
  }
});

test('A sleeping beam drifts when a breeze reaches it and rests again as the lake calms',()=>{
  const {k,powers,step}=setup();
  let breeze=0;
  powers.waterAt=()=>2;
  powers.windAt=(x,z,out)=>{out[0]=breeze;out[1]=0;return out;};
  k.splinters({x:0,z:10,y:0,w:6,d:4,hh:3},1.2);k.n=1;
  const b=k.blocks[0];
  step(180);assert.equal(k.moving,0);
  const start=b.x;breeze=7;step(75);
  assert.ok(b.x>start+.5&&b.y>1.6);
  breeze=0;step(180);assert.equal(k.moving,0);
});

test('Chipped stones form outward closed hulls with a bounded launch and vertex contact',()=>{
  const {k,m,pieces,step}=setup();
  k.fractureGround(m,0,0,0,25,1);
  const edges=new Set(),n=CHIP_VERTICES.length;
  assert.equal(CHIP_TRIANGLES.length,24);
  for(const [a,b,c] of CHIP_TRIANGLES){
    edges.add(a*n+b);edges.add(b*n+c);edges.add(c*n+a);
  }
  assert.equal(edges.size,72);
  for(const key of edges)assert.ok(edges.has((key%n)*n+Math.floor(key/n)));
  for(const b of pieces()){
    const v=b.chip;
    assert.ok(b.w<=2.45&&b.vy<=10.4);
    for(const [a,c,d] of CHIP_TRIANGLES){
      const i=3*a,j=3*c,l=3*d;
      const sign=v[i]*(v[j+1]*v[l+2]-v[j+2]*v[l+1])+
        v[i+1]*(v[j+2]*v[l]-v[j]*v[l+2])+v[i+2]*(v[j]*v[l+1]-v[j+1]*v[l]);
      assert.ok(sign>0);
    }
  }
  // An impact can both dig terrain and cut a nearby building. Its
  // newly ejected rocks should receive only one impulse.
  const speed=pieces().map(b=>b.vy);
  k.breakAt(0,0,0,26);
  assert.deepEqual(pieces().map(b=>b.vy),speed);
  step(1);
  assert.ok(pieces().some(b=>b.delay>0)&&pieces().some(b=>b.delay===0));
  step(3);assert.ok(pieces().every(b=>b.delay===0));
  step(236);
  assert.equal(k.moving,0);
  for(const b of pieces())assert.ok(b.y>=chipSupport(b)-1e-5);
});

test('Gather moves real stone, a soft release drifts and a thrown bundle breaks a house into native halves',()=>{
  const {k,m,powers,h,folk,step,pieces,gather}=setup();
  k.fractureGround(m,0,0,0,12);step(200);gather();
  powers.b[0]=5;step(24);
  const picked=pieces().find(b=>b.held);
  assert.ok(Math.abs(picked.x-5)<2.4&&picked.y>1);
  assert.ok(powers.particleBall.release());powers.b.fill(0);step(4);
  assert.equal(powers.particleBall.data[6],BALL_DRIFT);
  assert.ok(picked.held&&k.quarry.flying===0);
  // The bundle drifts for 3.6 s, falls, then the stones roll to a stop.
  step(330);assert.equal(k.moving,0);assert.equal(k.quarry.hits,0);
  gather();powers.b.fill(0);powers.b.set([0,0,10,4,0,0,36,2,0,0,0,1],12);
  powers.pulses.push({tag:'throw',vx:35,vy:4.8,vz:0,t:2});
  for(let i=0;i<32;i++){
    powers.b[12]+=35/30;step(1);
    assert.equal(powers.particleBall.data[6],BALL_THROW);
  }
  assert.equal(h.damage,1);assert.equal(folk.hits,1);assert.equal(k.quarry.hits,1);
  const halves=folk._cut.houseHalves.filter(q=>q.on);
  assert.equal(halves.length,2);
  assert.ok(halves.every(q=>q.row.every(Number.isFinite)));
  assert.ok(pieces().some(b=>b.tint>=6));
  powers.b.fill(0);step(330);assert.equal(k.moving,0);
});

test('The continuous mass query hits the first wall, misses air and only breaks the targeted structure',()=>{
  const {k,m,h,folk,step}=setup();
  k.raise(m,50,0,0);
  assert.equal(k.hitStructure(0,20,0,70,0,0,.7,folk),1);
  const t=k.hitStructure(0,2,0,70,0,0,1,folk);
  assert.ok(t>.34&&t<.42);
  assert.equal(k.hitByMass(t*70,2,0,1,1,folk),1);
  assert.equal(h.damage,1);assert.ok(k.bound>0);
  const u=k.hitStructure(0,2,0,70,0,0,1,folk);
  assert.ok(u>.6&&u<.7);
  assert.ok(k.hitByMass(u*70,2,0,1,1,folk)>0);
  assert.equal(k.bound,0);step(280);assert.equal(k.moving,0);
});

test('A standing keep loses its support when the foundation is excavated',()=>{
  let depth=0;
  const {k,m,step}=setup((x,z)=>x<48?0:-depth);
  k.raise(m,50,0,0);step(1);
  assert.equal(k.n,k.bound);
  depth=6;m.terrainVersion++;step(2);
  assert.equal(k.bound,0);assert.ok(k.moving>0);
  step(260);assert.equal(k.moving,0);
});

test('Wind and a Freefall loop do not arm loose stone or hit buildings. The shared pool stays bounded',()=>{
  const {k,m,loop,powers,h,step}=setup();
  for(let i=0;i<14;i++)k.fractureGround(m,0,0,0,12);
  assert.equal(k.n,MAX_STONES);
  assert.equal(k.fractureGround(m,0,0,0,12),0);
  powers.b.set([0,0,80,1,1,0,36,0,0,0,0,1]);
  Object.assign(loop,{x:0,y:1,z:0,r:35,top:9,life:1});
  step(70);
  assert.equal(k.quarry.hits,0);assert.equal(k.quarry.flying,0);
  assert.equal(h.damage,0);
});

test('Whirl carries real stone around its eye. Lift reverses gravity, and Crush drops the stone',()=>{
  const {k,m,p,powers,step}=setup();p.y=0;
  k.fractureGround(m,0,0,0,5);k.n=1;const b=k.blocks[0];step(100);
  const x=b.x-3,z=b.z,f=powers.b;
  f.set([x,z,9,1,0,0,35,1,x,z,0]);step(30);
  assert.ok(Math.abs(b.z-z)>.7&&b.y>3);
  assert.ok(Math.hypot(b.x-x,b.z-z)<9);
  assert.equal(b.flight,0);
  f.fill(0);step(200);
  f.set([b.x,b.z,18,4,0,0,3,3,b.x,b.z,0,-1]);step(16);
  assert.ok(b.y>2&&b.vy>5);
  f[11]=1;step(20);assert.ok(b.vy<0||b.y<.5);
  f.fill(0);step(160);assert.equal(k.moving,0);
});

test('Timber floats and mineral slabs sink. Ice, fire, and rain change the same debris',()=>{
  const {k,powers,step}=setup();
  k.splinters({x:0,z:10,y:0,w:6,d:4,hh:3},1.2);
  step(120);
  const beam=k.blocks.find(b=>b.tint>=6),stone=k.blocks.find(b=>b.tint<2&&b.tint>0);
  powers.waterAt=()=>2;step(180);
  assert.ok(beam.y>1.6&&stone.y<1);
  powers.waterAt=()=>0;step(160);assert.ok(beam.y<1);
  const f=powers.b;
  f.set([beam.x,beam.z,5,5,0,0,1,1,0,0,0]);step(20);assert.ok(beam.ice>.9);
  f[3]=2;f[6]=900;step(20);
  assert.ok(beam.ice<.01&&beam.glow>.4);
  f[3]=7;f[6]=1;step(25);assert.equal(beam.heat,0);
  f.fill(0);step(90);
  assert.equal(k.moving,0);assert.equal(k.quarry.thermal,0);
});

test('Fast water entries share the splash budget. Resting rocks stay quiet below the surface',()=>{
  const {k,m,powers,step,pieces}=setup();
  powers.waterAt=()=>1;
  let frame=0,hits=0,last=-10;
  k.splash=(x,z,speed,size)=>{
    assert.ok(Number.isFinite(x+z)&&speed>3&&size>0);
    assert.ok(frame-last>=5);last=frame;hits++;
  };
  k.fractureGround(m,0,0,0,12);
  // Start on a shelf above the pond, so the spray comes from falling
  // through the surface and never depends on launching out of deep water.
  for(const b of pieces())b.y+=4;
  for(;frame<210;frame++)step(1);
  assert.ok(hits>0&&hits<10);assert.equal(k.moving,0);
  const settled=hits;
  step(12);assert.equal(hits,settled);
});

test('Bore roof cells are culled and fit beside a full stone pool in one mobile draw',()=>{
  let floats=0;
  const draw=new ArcanaDraw({device:{queue:{writeBuffer(buf,start,data,offset,length){floats=length;}}}});
  const d=new Float32Array(16384/4);draw.ubo={data:d};
  const cam={x:0,y:0,z:0,yaw:0,dx:0,dy:0,dz:-1,proj:[1,0,0,0,0,1]};
  const stone={x:0,y:0,z:-7,w:1,h:1,d:1,tint:.83,qx:0,qy:0,qz:0,qw:1,state:1};
  const keep={blocks:Array(MAX_STONES).fill(stone),n:MAX_STONES};
  const top=new Float32Array([4,6,5,7]),base=new Float32Array([1,2,2,1]);
  const roof={x:0,z:-8,cell:3,biome:2,top,base};
  const visible=[{...roof,z:10},{...roof,x:40},{...roof,z:-1,top:new Float32Array(4).fill(25),base:new Float32Array(4).fill(20)}];
  const game={count:0,keep,strata:{visible}};
  draw.prepare(game,cam);assert.equal(draw.cells,0);
  visible.push(...Array(55).fill(roof));
  draw.prepare(game,cam);
  assert.equal(draw.cells,48);assert.equal(draw.stones,MAX_STONES+48);
  assert.ok(floats*4<=16384);
  assert.deepEqual(Array.from(d.subarray(floats-12,floats)),[0,-8,3,10,...top,...base]);
  const stats={draws:0,tris:0};
  draw.solid({setPipeline(){},setBindGroup(){},draw(n,m){assert.equal(n*m,36*draw.stones);}},stats);
  assert.equal(stats.draws,1);assert.equal(stats.tris,draw.stones*12);
  keep.blocks[10]={...stone,tint:2.43,rock:true};
  keep.blocks[26]={...stone,tint:3.32,rock:true};
  draw.prepare(game,cam);assert.equal(draw.chips,2);
  assert.equal(floats*4,16080);
  const start=floats-12*draw.stones;
  assert.equal(d[start-4],2);
  assert.equal(d[start+3],Math.fround(2.43));assert.equal(d[start+15],Math.fround(3.32));
  draw.solid({setPipeline(){},setBindGroup(){},draw(n,m){assert.equal(n*m,36*(draw.stones+2));}},stats);
  draw.prepare(null,cam);assert.equal(draw.cells,0);assert.equal(draw.stones,0);
});
