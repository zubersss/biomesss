import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.location={search:'?dawn=1&v=1235'};
const [{Engine},fx,{GRAIN_FRAME,DYN_FRAME,FRAME_FLOATS,FRAME},clock,{powderDraw},{PARTICLE_STRUCT}] =
  await Promise.all(['gpu/engine','game/arcana','gpu/wgsl/common','gpu/powder-clock','gpu/wgsl/powder','gpu/wgsl/sim']
    .map(path=>import('../../src/'+path+'.js')));

test('spell light follows the real effect types, colours and positions',()=>{
  const u=new Float32Array(FRAME_FLOATS);
  const pack=(...effects)=>{
    Engine.prototype._packDynLights.call({},u,{arcana:{effects,count:effects.length}});
    return u.slice(DYN_FRAME,DYN_FRAME+64);
  };
  const spell=(type,tint)=>({type,tint,x:1,y:2,z:3,r:3,dx:10,dy:0,dz:-2,alpha:1});
  for(const type of [fx.BEAM,fx.BOLT,fx.FORK,fx.STAR,fx.RUPTURE,fx.DOME]){
    const b=pack(spell(type,fx.BLUE));
    assert.ok(b[3]>0 && b[35]>0 && b[34]>b[32]);
    assert.equal(b[0],type===fx.BEAM?9.5:type===fx.BOLT||type===fx.FORK?6:1);
    const r=pack(spell(type,fx.CRIMSON));
    assert.ok(r[32]>r[34]);
  }
  const wall=spell(fx.WALL,fx.WARM);
  const one=pack(wall),two=pack(wall,wall);
  assert.ok(one[32]>one[34] && one[35]>0);
  assert.equal(two[7],0);
  assert.equal(two[35],one[35]);
  assert.equal(pack(spell(fx.SHIELD,fx.BLUE))[3],0);
});

test('four distinct indirect draws work without indirect-first-instance',()=>{
  const {BANKS,BANK_DRAW_CAP,BANK_DRAW_STRIDE,drawPowder,resetPowderIndirect}=clock;
  assert.equal(BANKS,4);
  const ids=new Uint32Array(BANKS*BANK_DRAW_STRIDE);
  resetPowderIndirect({queue:{writeBuffer(buffer,b,arr){buffer.set(arr,b/4);}}},ids);
  let calls=0;
  drawPowder({drawIndirect(buffer,offset){
    assert.equal(buffer,ids);
    const head=offset/4;
    assert.equal(head,calls*BANK_DRAW_STRIDE);
    const [count,n,first,instance]=buffer.slice(head,head+4);
    assert.deepEqual([count,n,first,instance],[0,1,head+4,0]);
    assert.equal(first+BANK_DRAW_CAP,(calls+1)*BANK_DRAW_STRIDE);
    calls++;
  }},{},ids);
  assert.equal(calls,4);
  const code=powderDraw(PARTICLE_STRUCT);
  assert.match(code,/let i=powderDrawIds\[vertex\]/);
  assert.doesNotMatch(code,/@builtin\(instance_index\) bank/);
});

test('when a moving vortex swaps slots, all four banks advance with it',()=>{
  assert.match(FRAME,/whirlStep : array<vec4f,4>/);
  assert.equal(DYN_FRAME,GRAIN_FRAME+32);
  const c=new clock.PowderClock(),frame=new Float32Array(FRAME_FLOATS);
  const input=new Float32Array(32),ball={data:new Float32Array(12)};
  const prev=new Float32Array(16),next=new Float32Array(16);
  prev.set([40,30,10,20]);next.set([41,30,10,20],12);
  input[12]=1; // first column moved one metre on each of the four previous ticks
  for(let k=0;k<4;k++)c.write(input,20,k,1/30,0,12);
  frame.fill(17,DYN_FRAME);
  c.presentation(frame,GRAIN_FRAME,4,ball,next,prev,0);
  for(let k=0;k<4;k++){
    const b=GRAIN_FRAME+16+k*4;
    assert.equal(frame[b],0);
    assert.ok(frame[b+2]>0 && frame[b+2]<=3);
    assert.equal(frame[b+3],0);
  }
  assert.equal(frame[DYN_FRAME],17);
});

test('the same source IDs survive regardless of workgroup order at the cap',()=>{
  const [factor,offset]=[...clock.pointRank.matchAll(/\*(\d+)u/g)].map(m=>Number(m[1]));
  for(const size of [125000,250000])for(let bank=0;bank<4;bank++){
    const ranks=new Uint8Array(size);
    for(let i=0;i<size;i++){
      const rank=((((i+bank*size)*factor+bank*offset)>>>0)%size);
      ranks[rank]++;
    }
    assert.ok(ranks.every(v=>v===1));
  }
});
