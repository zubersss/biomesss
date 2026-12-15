import * as T from 'three';
import {BatchedRenderer,ParticleSystem,ConstantValue,IntervalValue,ConstantColor,GridEmitter,RenderMode} from 'three.quarks';
import {WeatherBudget,rainDemo,weatherOn} from '../core/weather.js';

export function weather(scene,cold){
  if(!weatherOn)return null;
  const batch=new BatchedRenderer({target:'mobile'}),budget=new WeatherBudget();
  const image=document.createElement('canvas');image.width=image.height=32;
  const ctx=image.getContext('2d'),grad=ctx.createRadialGradient(16,16,0,16,16,16);
  grad.addColorStop(0,'white');grad.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=grad;ctx.fillRect(0,0,32,32);
  const map=new T.CanvasTexture(image);
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  scene.add(batch);
  const systems=[];
  function emit(width,life,speed,size,color,mode,settings){
    const rate=new ConstantValue(0);
    const system=new ParticleSystem({
      shape:new GridEmitter({width,height:width,row:100,column:100}),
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
  const dust=rainDemo?null:emit(13,3,.18,.058,[1,.85,.44,.58],RenderMode.BillBoard);
  const rain=rainDemo?emit(15,cold?4:.85,cold?1.8:13,cold?.07:.043,[.8,.91,1,.68],
    cold?RenderMode.BillBoard:RenderMode.StretchedBillBoard,{speedFactor:.016,lengthFactor:1}):null;
  const trail=emit(1.9,.23,0,.036,[.74,.92,1,.36],RenderMode.Trail,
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
      trail.source.position.set(p.x,p.y+1,p.z);
      trail.rate.value=p.flying&&p.airSpeed>7?15*budget.scale:0;
      batch.update(dt);
      last=(performance.now()-start)*.001;
    },
    dispose(){
      for(const system of systems)system.dispose();
      map.dispose();material.dispose();
    }
  };
}
