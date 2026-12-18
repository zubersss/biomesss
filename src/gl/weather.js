import * as T from 'three';
import {BatchedRenderer,ParticleSystem,ConstantValue,IntervalValue,ConstantColor,GridEmitter,RenderMode} from 'three.quarks';
import {WeatherBudget,rainDemo,weatherOn,windProfile,tempest} from '../core/weather.js';
import {flightTrails} from '../core/mobile.js';
import {flightWake} from './wake.js';

class DriftGrid extends GridEmitter{
  constructor(options,wind,weight){
    super(options);
    this.dx=wind[0]*weight;
    this.dz=wind[1]*weight;
  }
  initialize(particle){
    super.initialize(particle);
    // Rotation about X takes local Y to world Z and Z to downward.
    particle.velocity.x+=this.dx;
    particle.velocity.y+=this.dz;
  }
}

export function weather(scene,land){
  if(!weatherOn)return null;
  const cold=land.meta.id==='snow',fit=windProfile(land.meta.id);
  const wake=tempest?flightWake(scene,land):null;
  const batch=new BatchedRenderer({target:'mobile'}),budget=new WeatherBudget();
  const image=document.createElement('canvas');image.width=image.height=32;
  const ctx=image.getContext('2d'),grad=ctx.createRadialGradient(16,16,0,16,16,16);
  grad.addColorStop(0,'white');grad.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=grad;ctx.fillRect(0,0,32,32);
  const map=new T.CanvasTexture(image);
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  scene.add(batch);
  const systems=[];
  function emit(width,life,speed,size,color,mode,settings,drift){
    const rate=new ConstantValue(0);
    const options={width,height:width,row:100,column:100};
    const system=new ParticleSystem({
      shape:drift?new DriftGrid(options,land.meta.wind,drift):new GridEmitter(options),
      startLife:new ConstantValue(life),startSpeed:new ConstantValue(speed),
      startColor:new ConstantColor(new T.Vector4(...color)),startSize:new IntervalValue(size*.7,size*1.25),
      emissionOverTime:rate,worldSpace:true,looping:true,duration:4,
      material,renderMode:mode,rendererEmitterSettings:settings
    });
    scene.add(system.emitter);batch.addSystem(system);
    system.emitter.rotation.x=Math.PI*.5;
    systems.push(system);
    return {rate,source:system.emitter};
  }
  const dust=rainDemo?null:emit(13,3,.18,.058,[1,.85,.44,.58],RenderMode.BillBoard,undefined,fit?.pollen);
  const rain=rainDemo?emit(15,cold?4:.85,cold?1.8:13,cold?.07:.043,[.8,.91,1,.68],
    cold?RenderMode.BillBoard:RenderMode.StretchedBillBoard,{speedFactor:.016,lengthFactor:1},cold?fit?.snow:fit?.rain):null;
  const trail=flightTrails && emit(1.9,.23,0,.036,[.74,.92,1,.36],RenderMode.Trail,
    {startLength:new ConstantValue(6),followLocalOrigin:true});
  let last=0;
  return {
    update(dt,p,ms){
      budget.update(ms*.001,last);
      const start=performance.now();
      if(dust){
        dust.source.position.set(p.x,p.y+1.4,p.z);
        dust.rate.value=p.onGround?16*budget.scale:0;
      }
      if(rain){
        rain.source.position.set(p.x,p.y+5,p.z);
        rain.rate.value=(cold?42:185)*budget.scale;
      }
      if(trail){
        trail.source.position.set(p.x,p.y+1,p.z);
        trail.rate.value=p.flying&&p.airSpeed>7?15*budget.scale:0;
      }
      batch.update(dt);
      wake?.update(dt,p,land.meta.wind,rainDemo?1:0,budget.scale);
      last=(performance.now()-start)*.001;
    },
    dispose(){
      wake?.dispose();
      for(const system of systems)system.dispose();
      map.dispose();material.dispose();
    }
  };
}
