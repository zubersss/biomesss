import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BOSSES } from '../../src/game/encounters.js';
import { BossPose, MAX_JOINTS, POSE_FLOATS } from '../../src/gpu/boss-rig.js';
import { buildBoss, soften } from '../../src/gpu/boss-shapes.js';
import { BossDraw } from '../../src/gpu/boss.js';

const roster=Object.values(BOSSES).flat();
const make = spec=>({...spec,x:560,y:14,z:239,yaw:0,speed:0,hurt:0,phase:1,progress:0,action:'approach'});

test('Every guardian has a distinct mesh and finite, unit-length normals',()=>{
  const shapes=new Set();
  for(const b of roster){
    const {vertices:v,joints}=buildBoss(b.biome,b.index);
    assert(joints.length<=MAX_JOINTS && joints.length>1);
    assert(v.length%24===0 && v.length/24<=4608);
    for(let j=0;j<joints.length;j++)assert(joints[j].parent<j);
    for(let i=0;i<v.length;i+=8){
      const id=v[i+3];
      assert(Number.isInteger(id)&&id>=0&&id<joints.length);
      assert.equal(id,v[24*Math.floor(i/24)+3]);
      assert(Math.abs(Math.hypot(v[i+4],v[i+5],v[i+6])-1)<1e-5);
      const x=v[i]+joints[id].x,y=v[i+1]+joints[id].y,z=v[i+2]+joints[id].z;
      assert(Math.hypot(x,y-.5,z)<1.25);
      v[i+7]=0; // Compare geometry independent of palette.
    }
    shapes.add(createHash('sha256').update(v).digest('hex'));
  }
  assert.equal(shapes.size,12);
});

test('Pose matrices stay rigid through attacks and face the encounter yaw',()=>{
  for(const spec of roster){
    const b=make(spec), m=buildBoss(b.biome,b.index);
    const pose=new BossPose(), out=new Float32Array(POSE_FLOATS);
    b.yaw=Math.PI*.5;
    pose.write(out,m,b,0);
    assert(Math.abs(out[20]+1)<1e-6);
    const neutral=out.slice();
    for(const action of ['approach','windup','attack','recover']){
      b.action=action;
      b.attack=['stomp','leap','ring'][b.index];
      b.speed=action==='approach'?4:0;
      for(let k=0;k<=12;k++){
        b.progress=k/12;
        pose.write(out,m,b,1/30);
        assert(out.every(Number.isFinite));
        for(let j=0;j<m.joints.length;j++){
          const t=12+j*16;
          for(let i=t;i<t+12;i+=4)assert(Math.abs(Math.hypot(out[i],out[i+1],out[i+2])-1)<1e-5);
          assert.equal(out[t+15],1);
        }
        if(action==='windup'&&k===12)assert.notDeepEqual(out.subarray(12),neutral.subarray(12));
      }
    }
  }
});

test('No idle draw work, only one resident guardian, geometry uploads once',async()=>{
  const buffers=[], draws=[], writes=[];
  globalThis.GPUBufferUsage={UNIFORM:1,COPY_DST:2,VERTEX:4};
  globalThis.GPUBuffer=class {destroy(){this.destroyed=true;}};
  const device={
    createBuffer(){const b=new GPUBuffer();buffers.push(b);return b;},
    createBindGroupLayout:()=>({}),createBindGroup:()=>({}),createPipelineLayout:()=>({}),
    createShaderModule:()=>({getCompilationInfo:async()=>({messages:[]})}),
    createRenderPipelineAsync:async()=>({}),
    queue:{writeBuffer(b){assert(!b.destroyed);writes.push(b);}}
  };
  const renderer=new BossDraw({device,folk:{_group:()=>({}),pShadows:{}}});
  await renderer.load('rg11b10ufloat',{format:'depth32float'});
  const c={draws:0,tris:0},pass={setPipeline(){},setBindGroup(){},setVertexBuffer(){},draw(n){draws.push(n);}};
  const enc={active:false,boss:make(roster[0])};
  const cam={x:560,y:16,z:250,dx:0,dy:0,dz:-1};
  function frame(){renderer.prepare(enc,cam,1/30);renderer.draw(pass,c);renderer.drawShadow(pass,c);}
  frame();
  assert.equal(buffers.length+writes.length+draws.length,0);
  enc.active=true;
  frame();
  const first=renderer.mesh;
  assert.deepEqual(draws,[renderer.count,108]);
  assert.equal(c.tris,renderer.count/3+36);
  const old=writes.length;
  frame();
  assert.equal(renderer.mesh,first);
  assert.equal(writes.length-old,2);
  enc.boss=make(roster[11]);
  frame();
  assert(first.destroyed);
  const end=writes.length;
  enc.active=false;
  frame();
  assert.equal(writes.length,end);
  assert.equal(c.draws,6);
  renderer.destroy();
  assert(buffers.every(b=>b.destroyed));
});

test('Softened normals round the curves and keep the cut edges',()=>{
  for(const b of roster){
    const raw=buildBoss(b.biome,b.index).vertices.slice(), v=soften(raw.slice());
    let turned=0,kept=0;
    for(let i=0;i<v.length;i+=8){
      assert(Math.abs(Math.hypot(v[i+4],v[i+5],v[i+6])-1)<1e-5);
      for(const k of [0,1,2,3])assert.equal(v[i+k],raw[i+k]);
      const d=v[i+4]*raw[i+4]+v[i+5]*raw[i+5]+v[i+6]*raw[i+6];
      assert(d>.55,'a corner never leans far off its own triangle');
      if(d<.999)turned++;else kept++;
    }
    assert(turned>v.length/8*.2 && kept>0,b.id+' '+turned+' '+kept);
  }
});
