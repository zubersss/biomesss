// Run Quarks' WebGPU emitter once at build time. The raw WebGPU game consumes
// the batch as instance data, avoiding a second renderer and per-frame uploads.
import {Scene,MeshBasicMaterial} from 'three';
import {BatchedRenderer,ParticleSystem,GridEmitter,IntervalValue,ConstantValue} from 'three.quarks/webgpu';

export function weatherSeeds(){
  const batch=new BatchedRenderer({target:'mobile'});
  const count=batch.profile.initialSpriteCapacity;
  const scene=new Scene(), material=new MeshBasicMaterial();
  const system=new ParticleSystem({
    material,shape:new GridEmitter({width:1,height:1,row:1024,column:1024}),
    startSpeed:new IntervalValue(0,1),startSize:new IntervalValue(0,1),startLife:new ConstantValue(5),
    emissionOverTime:new ConstantValue(0),
    emissionBursts:[{time:0,count:new ConstantValue(count),cycle:1,interval:1,probability:1}]
  });
  scene.add(batch,system.emitter);
  batch.addSystem(system);
  let seed=81351;
  const random=Math.random;
  try{
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    batch.update(1/60);
    batch.update(1/60);
    if(system.particleNum!==count||count<256)throw Error('Unexpected mobile particle budget');
    return system.particles.slice(0,count).flatMap(p=>[p.position.x+.5,p.position.y+.5,p.velocity.z,p.size.x].map(n=>+n.toFixed(5)));
  } finally {
    Math.random=random;
    system.dispose(); material.dispose();
  }
}
