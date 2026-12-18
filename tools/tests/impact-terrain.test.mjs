// CPU integration. Only the GPU queue and the tile worker are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1&fusion=1'};
const [{GameMap},{WorldStream,TILE_CELLS},{STEP},{ImpactTerrain},{connectImpacts},
  {sweepMass},{Keep},{Powers},{Player},{Encounters},{casterSafe}] = await Promise.all([
  import('../../src/world/map.js'),import('../../src/world/stream.js'),
  import('../../src/world/region.js'),import('../../src/world/impact.js'),
  import('../../src/game/destruction.js'),import('../../src/game/mass-flight.js'),
  import('../../src/game/keep.js'),import('../../src/game/powers.js'),
  import('../../src/game/player.js'),import('../../src/game/encounters.js'),
  import('../../src/core/mobile.js')]);

function terrain(n=TILE_CELLS) {
  const cells=n*n;
  return {meta:{n,size:n*3,id:'prairie'},ground:new Float32Array(cells),sources:[],
    soil:new Float32Array(cells*4),layers:new Float32Array(cells*4),
    bloomKind:new Uint8Array(cells).fill(3),tall:new Uint8Array(cells).fill(180),
    damp:new Uint8Array(cells).fill(45)};
}

function scene(n=TILE_CELLS) {
  const map=new GameMap(terrain(n));
  const collision={invalid:[],clears:0,invalidate(...rect){this.invalid.push(rect);},clear(){this.clears++;}};
  const sim={tGround:map.ground.slice(),tKind:new Uint8Array(n*n*4),dirty:[],wakes:0,
    groundChanged(...r){this.dirty.push(r);},wake(){this.wakes++;},
    device:{queue:{writeTexture({texture,origin:[i,j]},src,{offset=0,bytesPerRow},[w,h]){
      assert.ok(i>=0&&j>=0&&w>0&&h>0&&i+w<=n&&j+h<=n);
      const data=new Uint8Array(src.buffer,src.byteOffset,src.byteLength);
      const dest=new Uint8Array(texture.buffer);
      for(let y=0;y<h;y++){
        const a=offset+y*bytesPerRow;
        dest.set(data.subarray(a,a+4*w),((j+y)*n+i)*4);
      }
    }}}};
  return {map,sim,collision};
}

function streamed() {
  const {map,sim,collision}=scene(2*TILE_CELLS);
  const stream=new WorldStream(map.meta,0,0,()=>({terminate(){}}));
  map.world={x0:0,z0:0};
  for(let i=0;i<3;i++)for(let j=0;j<2;j++)
    stream.tiles.set(stream._key(i,j),{ti:i,tj:j,state:'ready',data:terrain()});
  const land=new ImpactTerrain(map,sim,collision,stream);
  function move(x){
    assert.equal(stream.ready(x,0),true);
    const dx=x-stream.x0;
    assert.deepEqual(stream.move(map,x,0),[dx,0]);
    map.world.x0=x;
    land.sync('move');
  }
  return {map,sim,collision,stream,land,move};
}

test('A cut survives full eviction, a fresh tile and a move prebuilt before the impact',()=>{
  const {map,sim,collision,stream,land,move}=streamed();
  const q=55*map.n+62, x=62.5*3, z=55.5*3;
  assert.equal(land.cut(x,z,11,1),true);
  const crater=map.ground[q];
  assert.ok(crater<-4);
  assert.deepEqual(sim.tGround,map.ground);
  assert.deepEqual(sim.dirty,collision.invalid);
  assert.deepEqual(Array.from(sim.tKind.slice(q*4,q*4+4)),[3,180,45,255]);
  // Prepare the eastward swap before another strike in the overlap.
  assert.equal(stream.ahead(map,STEP,0,Infinity),true);
  assert.equal(land.cut(x+STEP,z,8,.6),true);
  const overlap=map.ground[q+TILE_CELLS];
  assert.notEqual(overlap,crater);
  move(STEP);
  assert.equal(map.ground[q],overlap);
  assert.equal(stream.tile(0,0).data.ground[q%map.n+55*TILE_CELLS],0);
  // Return through move's direct-copy path rather than ahead's swap.
  move(0);
  assert.equal(map.ground[q],crater);
  assert.equal(map.ground[q+TILE_CELLS],overlap);
  assert.equal(land.count,2);
  assert.equal(stream.moves,2);
  assert.ok(map.terrainVersion>=4);
  assert.deepEqual(sim.dirty,collision.invalid);
  stream.destroy();
});

test('Local time and revive heal progressively and cannot resurrect a cut in a prepared window',()=>{
  const {map,sim,stream,land,move}=streamed();
  const i=TILE_CELLS+40, j=60, x=(i+.5)*3, z=(j+.5)*3, q=j*map.n+i;
  land.cut(x,z,10,1);
  const pit=map.ground[q];
  const p={b:new Float32Array(96),timeAt:()=>({back:.5}),reviveAt:()=>0};
  land.update(p,.5);
  assert.equal(map.ground[q],pit);
  p.b.set([x,z,20,16,0,0,1,2],24);
  land.update(p,.05);
  assert.equal(map.ground[q],pit);
  land.update(p,.05);
  assert.ok(map.ground[q]>pit && map.ground[q]<0);
  assert.equal(stream.ahead(map,STEP,0,Infinity),true);
  assert.ok(stream.next.ground[q-TILE_CELLS]<0);
  p.b.set([x,z,20,9,0,0,1,4],24);
  p.timeAt=()=>({back:0});p.reviveAt=()=>1;
  land.update(p,.4);
  assert.equal(map.ground[q],0);
  assert.equal(stream.next.ground[q-TILE_CELLS],0);
  assert.equal(land.blocks.size,0);
  assert.deepEqual(Array.from(sim.tKind.slice(q*4,q*4+4)),[3,180,45,0]);
  move(STEP);
  assert.ok(map.ground.every(h=>h===0));
  stream.destroy();
});

test('Reset clears loaded and evicted scars, counters and collision caches',()=>{
  const {map,collision,stream,land,move}=streamed();
  land.cut(80,90,14,1);
  move(STEP);
  land.cut(100,70,10,1);
  land.shards=13;land.splashes=2;
  land.sync('reset');
  assert.ok(map.ground.every(h=>h===0));
  assert.equal(collision.clears,1);
  assert.equal(land.count+land.shards+land.splashes+land.blocks.size,0);
  move(0);
  assert.ok(map.ground.every(h=>h===0));
  stream.destroy();
});

function fight(){
  const {map,sim,collision}=scene();
  const pw=new Powers(new Float32Array(96)),player=new Player();
  pw.setMap(map);player.place(100,0,100);
  const keep=new Keep(),encounters=new Encounters(),magic={keep,encounters};
  const folk={houses:[]},water=[];
  const land=connectImpacts(map,sim,collision,null,pw,magic,folk,{add(...hit){water.push(hit);}});
  const form=()=>pw._throw(100,100,4,0,34,1,1,0,1);
  const frame=()=>pw.update(1/30,{sel:-1,area:.4,cast:{down:false,pressed:false,released:false,
    heldMs:0,dx:0,dy:0,hasDir:false,mag:1,peak:1}},player,{x:110,y:0,z:100,hit:true},0,map.size);
  return {map,pw,player,keep,encounters,magic,folk,water,land,form,frame};
}

test('The first contact wins even when a throw crosses a thin wall and a guardian in one frame',()=>{
  const {map,pw,player,encounters,folk,land,form,frame}=fight();
  const wall={x:107,y:0,z:100,hh:4,w:.12,d:5,rad:3,yaw:0,damage:0};
  folk.houses.push(wall);
  assert.ok(encounters.start('prairie',0,player,map));
  const b=encounters.boss; b.x=115;b.z=100;
  const p=form();p.vx=800;
  frame();
  assert.equal(pw.massFlight.hits.wall,1);
  assert.ok(wall.damage>=.7);
  assert.equal(b.hp,b.maxHp);
  assert.equal(pw._tagged('throwWind'),null);
  assert.equal(land.count,0);
  assert.ok(casterSafe);
  assert.equal(pw.shake,0);
  assert.equal(encounters.playerHp,100);
  assert.deepEqual([player.x,player.y,player.z],[100,0,100]);
  const next=form();next.vx=800;
  frame();
  assert.equal(pw.massFlight.hits.guardian,1);
  assert.ok(b.hp<b.maxHp);
  assert.equal(encounters.playerHp,100);
  assert.equal(pw.shake,0);
  assert.equal(land.count,0);
});

test('Vertical sweeps hit the guardian head, miss beneath a floating body, and stop at nearer ground',()=>{
  const {pw,keep,folk}=fight();
  const boss={x:120,y:4,z:100,height:8,radius:2,hp:1},out={};
  assert.equal(sweepMass(pw,keep,folk,boss,120,20,100,0,-20,0,.5,out),'guardian');
  assert.ok(Math.abs(out.y-12.5)<1e-5);
  assert.equal(sweepMass(pw,keep,folk,boss,100,2,100,40,0,0,.5,out),'');
  pw._height=x=>Math.max(0,10-Math.abs(x-110)*6);
  assert.equal(sweepMass(pw,keep,folk,boss,100,6,100,40,0,0,.5,out),'ground');
  assert.ok(Math.abs(out.x-109.25)<.005);
});

test('A launched ball starts at the actual held radius and hits the first dry or wet surface',()=>{
  for(const depth of [0,2]){
    const {pw,land,water,form}=fight();
    pw.waterAt=()=>depth;
    pw.particleBall.data.set([100,7,100,1.25]);
    const p=form();
    assert.equal(p.radius,1.25);
    assert.equal(p.cy,7);
    p.vy=-50;
    pw.massFlight.advance(pw,p,.2);
    assert.equal(p.contact,depth?'water':'ground');
    assert.ok(Math.abs(p.cy-(depth+1.25))<.01);
    assert.equal(land.count,depth?0:1);
    assert.equal(water.length,depth?1:0);
    assert.equal(pw._tagged('throwWind'),null);
    if(depth) assert.ok(Math.abs(water[0][0]-p.args[0])<.001);
  }
});

test('Expired and off-window throws cannot dig holes, reuse an earlier contact or damage the caster',()=>{
  const {pw,land,form,encounters}=fight();
  const p=form();p.t=.01;
  pw.massFlight.advance(pw,p,.01);
  assert.equal(p.contact,'exit');
  const q=form();q.args[0]=-4;
  pw.massFlight.advance(pw,q,.03);
  assert.equal(q.contact,'exit');
  assert.equal(q.args[0],-4);
  assert.equal(land.count,0);
  assert.equal(encounters.playerHp,100);
});

test('Ordinary wet impacts splash, a bore cuts through the bank, and dry blasts eject actual pieces',()=>{
  const {pw,map,magic,land,water}=fight();
  assert.equal(pw.groundImpact,magic.groundImpact);
  assert.equal(pw.groundImpact(NaN,0,0,12,1,'fireball'),false);
  assert.equal(pw.groundImpact(50,30,50,12,1,'fireball'),false);
  assert.equal(land.count,0);
  pw.waterAt=x=>x<80?2:0;
  assert.equal(pw.groundImpact(70,2,100,9,1,'fireball'),false);
  assert.equal(water.length,1);
  assert.equal(land.shards,0);
  assert.equal(magic.bore(70,2,100,1,0,0,9,1),30);
  assert.equal(land.splashes,2);
  assert.ok(map.groundAt(70,100)<0 && map.groundAt(98,100)<0);
  const old=land.shards;
  assert.equal(magic.groundImpact(180,0,180,13,1,'slam'),true);
  assert.equal(land.count,2);
  assert.ok(land.shards>old);
  assert.equal(water.length,2);
  assert.ok(map.groundAt(180,180)<-2);
});

test('A hillside bore has a traversable floor and a breakable roof above it',()=>{
  const {map,pw,land,magic,keep,folk}=fight();
  const roof=land.strata;
  assert.equal(roof,pw.strata);
  assert.equal(roof,magic.strata);
  for(let q=0;q<map.ground.length;q++)
    map.ground[q]=Math.max(0,((q%map.n+.5)*map.cell-106)*.5);
  assert.equal(magic.bore(100,0,100,1,0,0,8,1),30);
  assert.ok(roof.visible.length>0 && roof.visible.length<=48);
  const x=124,z=100,h=roof.at(x,z),out={};
  assert.ok(h);
  const floor=map.solidAt(x,z),lo=roof.height(h,x,z,false),hi=roof.height(h,x,z,true);
  assert.ok(lo-floor>=3 && hi>lo);
  assert.equal(roof.floor(x,z,floor,floor),floor);
  assert.equal(roof.floor(x,z,hi+1,floor),hi);
  assert.equal(roof.block(x,floor+1.5,z,.5),false);
  assert.equal(roof.block(x,(hi+lo)*.5,z),true);
  const player={x,y:lo-.2,z,vy:5};
  roof.ceiling(player,floor);
  assert.ok(Math.abs(player.y+1.8-lo)<1e-6 && player.vy===0);
  // Stop on the upper face. This sweep ends *inside* the open passage.
  assert.equal(sweepMass(pw,keep,folk,null,x,hi+4,z,0,floor+1.5-hi-4,0,.5,out),'roof');
  assert.ok(Math.abs(out.y-hi-.5)<.01);
  const count=land.count;
  assert.equal(pw.groundImpact(x,out.y,z,2,1,'throw'),true);
  assert.ok(roof.removed>0 && !roof.at(x,z));
  assert.equal(land.count,count);
  assert.equal(map.solidAt(x,z),floor);
  land.sync('reset');
  assert.equal(roof.cells.size+roof.visible.length+roof.removed,0);
});

test('A wide horizontal bore through level ground stays open to the sky',()=>{
  const {map,land,magic}=fight();
  assert.equal(magic.bore(100,0,100,1,0,0,18,1),30);
  assert.ok(map.solidAt(118,100)<-4.5);
  assert.equal(land.strata.visible.length+land.strata.cells.size,0);
});
