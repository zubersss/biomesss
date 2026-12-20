import * as T from 'three';
import { ultra } from '../core/mobile.js';
import { architecture } from './architecture.js';
import { createDevice } from './device.js';
import { vista } from './vista.js';
import { createRift } from './rift.js';

export function stationScene(canvas) {
  const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
  renderer.autoClear=false;
  renderer.info.autoReset=false;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  // Only the architecture casts shadows. Cache this map across every camera angle.
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(64,2,.04,300);
  scene.fog=new T.FogExp2(0xffe8cb,.01);
  scene.background=new T.Color(0x7fceff);
  const sun=new T.DirectionalLight(0xffe2ad,2.56);
  sun.position.set(18,14,-8);
  sun.castShadow=true;
  sun.shadow.mapSize.setScalar(ultra?2048:1536);
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:13,bottom:-12,near:3,far:47});
  sun.shadow.normalBias=.024;
  sun.shadow.bias=-.00035;
  sun.shadow.radius=1.6;
  scene.add(sun,new T.HemisphereLight(0xfff2ee,0xffc39a,1.93));
  const cool=new T.DirectionalLight(0xb3e1ff,.89);
  cool.position.set(-3,5,3);scene.add(cool);
  architecture(scene);
  const sky=vista(scene), device=createDevice(), gate=createRift(scene);
  const dust=new Float32Array(3*310);
  for(let i=0;i<dust.length;i+=3){
    dust[i]=Math.random()*19-10;
    dust[i+1]=Math.random()*4;
    dust[i+2]=Math.random()*11-5.5;
  }
  const motes=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(dust,3)),
    new T.PointsMaterial({size:.013,color:0xffeda2,transparent:true,opacity:.7,depthWrite:false,blending:T.AdditiveBlending}));
  scene.add(motes);
  let w,h;
  function resize(width,height,scale) {
    camera.aspect=width/height;
    camera.fov=64;
    camera.updateProjectionMatrix();
    const dpr=Math.min(devicePixelRatio,Math.sqrt((ultra?3000000:1340000)/(width*height)))*scale;
    w=Math.round(width*dpr); h=Math.round(height*dpr);
    if(canvas.width!==w || canvas.height!==h) renderer.setSize(w,h,false);
  }
  function draw(p,t,dt,stride,recoil,biome,dyaw,dpitch) {
    camera.position.set(p.x,1.62+Math.sin(p.steps*2)*stride*.026,p.z);
    camera.rotation.set(p.pitch,p.yaw,.005*stride*Math.cos(p.steps),'YXZ');
    motes.position.set(Math.sin(t*.26)*.6,.3*Math.cos(.31*t),.24*Math.sin(.41*t));
    sky(t);
    gate.update(t,dt,camera,biome);
    device.update(t,dt,camera.aspect,stride,recoil,biome.color,dyaw,dpitch);
    renderer.info.reset();
    renderer.clear(); renderer.render(scene,camera);
    renderer.clearDepth(); renderer.render(device.scene,device.camera);
  }
  function dispose() {
    for(const root of [scene,device.scene])root.traverse(o=>{
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.gradientMap?.dispose();
      o.material?.dispose();
      o.shadow?.dispose();
    });
    gate.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return {dispose,draw,gate,resize,info:renderer.info};
}
