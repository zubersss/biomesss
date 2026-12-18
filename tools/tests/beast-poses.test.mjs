import { test } from 'node:test';
import assert from 'node:assert/strict';
import bodies from '../../src/gpu/beast-bodies.js';
import { buildBoss } from '../../src/gpu/boss-shapes.js';
import { BossPose, MAX_JOINTS, POSE_FLOATS } from '../../src/gpu/boss-rig.js';

test('Blender body shells have closed seams, oriented triangles and usable palette indices',()=>{
  for(const [points,faces] of Object.values(bodies)){
    const edges=new Map();
    for(let i=0;i<faces.length;i+=4){
      const [a,b,c,ink]=faces.slice(i,i+4);
      assert.ok(points[a] && points[b] && points[c] && ink>=0 && ink<=5);
      for(const [p,q] of [[a,b],[b,c],[c,a]]){
        const key=p+','+q;
        assert.ok(p!==q && !edges.has(key));
        edges.set(key,q+','+p);
      }
    }
    for(const reverse of edges.values())assert.ok(edges.has(reverse));
  }
});

test('Species use independent locomotion, raised paws, pincers and defensive fans',()=>{
  const signatures=new Set();
  for(const biome of Object.keys(bodies)){
    const rig=buildBoss(biome,1);
    const tags=rig.joints.map(j=>j.type);
    assert.ok(tags.length<=MAX_JOINTS && rig.vertices.length<=4608*24);
    if(biome==='desert'){
      assert.equal(tags.filter(t=>t==='tarsus').length,8);
      assert.equal(tags.filter(t=>t==='claw').length,4);
      assert.equal(tags.filter(t=>t==='sting').length,6);
    }else{
      assert.equal(tags.filter(t=>t==='paw').length,4);
      assert.equal(tags.filter(t=>t==='ear').length,2);
      if(biome==='jungle')assert.equal(tags.filter(t=>t==='quill').length,4);
    }
    const motion=new BossPose(),pose=new Float32Array(POSE_FLOATS);
    const boss={biome,index:1,height:6,yaw:0,x:0,y:0,z:0,hurt:0,phase:1,action:'approach',speed:4};
    const jointType=biome==='desert'?'leg':'hip';
    const frame=12+16*tags.indexOf(jointType);
    const angles=[];
    for(let k=0;k<24;k++){
      motion.write(pose,rig,boss,1/30);
      angles.push(Math.round(1000*pose[frame+(biome==='desert'?2:6)]));
    }
    assert.ok(Math.max(...angles)-Math.min(...angles)>100);
    signatures.add(angles.join(','));
    boss.speed=0;
    for(const action of ['windup','attack','recover']){
      boss.action=action;
      for(const attack of ['leap','dash']){
        boss.attack=attack;
        for(const progress of [0,.25,.5,.75,1]){
          boss.progress=progress;
          motion.write(pose,rig,boss,1/30);
          assert.ok(pose.every(Number.isFinite));
          const v=rig.vertices;
          let lowest=Infinity;
          for(let i=0;i<v.length;i+=8){
            const j=12+v[i+3]*16;
            lowest=Math.min(lowest,pose[j+1]*v[i]+pose[j+5]*v[i+1]+pose[j+9]*v[i+2]+pose[j+13]);
          }
          assert.ok(lowest>-.05,biome+' '+action+' '+attack+' sinks '+lowest);
        }
      }
    }
  }
  assert.equal(signatures.size,4);
});
