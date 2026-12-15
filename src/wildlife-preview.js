// This entry is only loaded by the separate wildlife study. The main game
// has no references to these models, the studio or its renderer.
import * as T from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

const canvas=document.querySelector('canvas'), message=document.querySelector('#message');
const choices=[...document.querySelectorAll('nav button')], clips=document.querySelector('select');
const pause=document.querySelector('#pause'), detail=document.querySelector('#detail');
const scene=new T.Scene(), camera=new T.PerspectiveCamera(32,1,.05,100);
const loader=new GLTFLoader(), controls=new OrbitControls(camera,canvas);
controls.enablePan=false;
controls.minPolarAngle=.5;controls.maxPolarAngle=Math.PI*.55;
let renderer,current=null,active=null,request=0,then=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
let dirty=true;
controls.addEventListener('change',()=>{dirty=true;});
const stored=new Map();
function reset(){
  const distance=4.6*Math.max(1,1.24/camera.aspect);
  camera.position.set(.83,.16,.56).normalize().multiplyScalar(distance);
  controls.target.set(0,0,0);
  controls.minDistance=distance*.55;controls.maxDistance=distance*2;
  controls.update();
  dirty=true;
}
function resize(){
  const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
  renderer.setSize(w,h,false);
  camera.aspect=w/h;camera.updateProjectionMatrix();reset();
}
function lighting(){
  scene.add(new T.HemisphereLight(0xfff9ed,0xb3c2c0,1.68));
  const key=new T.DirectionalLight(0xffecd8,2.06);
  key.position.set(2,5,4);
  const rim=new T.DirectionalLight(0xffedd0,2.4);
  rim.position.set(-3,2,-4);
  scene.add(key,rim);
}
function makeShadow(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d'), grad=ctx.createRadialGradient(48,48,2,48,48,48);
  grad.addColorStop(0,'rgba(28,41,31,.36)');grad.addColorStop(1,'rgba(28,41,31,0)');
  ctx.fillStyle=grad;ctx.fillRect(0,0,96,96);
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(c),transparent:true,depthWrite:false,side:T.DoubleSide
  }));
  mesh.rotation.x=-Math.PI/2;scene.add(mesh);
  return mesh;
}
const shade=makeShadow();
async function model(name){
  const gltf=await loader.loadAsync('./'+name+'.glb');
  const root=gltf.scene;
  const mixer=new T.AnimationMixer(root);
  const actions=new Map(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  actions.get('Idle').play();mixer.update(0);root.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(root,true),size=box.getSize(new T.Vector3());
  const scale=1.99/Math.max(size.y,size.z*.88);
  root.scale.multiplyScalar(scale);
  root.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale);
  let tris=0;
  root.traverse(o=>{if(o.isMesh){tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;}});
  return {root,mixer,actions,height:size.y*scale,length:size.z*scale,tris};
}
function action(){
  if(!current)return;
  const next=current.actions.get(clips.value);
  if(active===next)return;
  if(paused||!active)current.mixer.stopAllAction();
  else active.fadeOut(.2);
  next.reset().play();
  if(!paused&&active)next.fadeIn(.2);
  current.mixer.update(0);
  active=next;dirty=true;
}
async function choose(button){
  if(!renderer)return;
  const name=button.textContent,serial=++request;
  choices.forEach(b=>b.setAttribute('aria-pressed',b===button));
  message.textContent='Loading '+name.toLowerCase()+'…';
  try{
    if(!stored.has(name))stored.set(name,model(name));
    const animal=await stored.get(name);
    if(serial!==request)return;
    if(current){scene.remove(current.root);current.mixer.stopAllAction();}
    current=animal;active=null;
    scene.add(animal.root);
    shade.scale.set(1.1,animal.length*1.14,1);
    shade.position.y=-animal.height/2;
    action();reset();
    detail.textContent=name+' · '+animal.tris.toLocaleString('en-US')+' triangles';
    message.textContent='';
  }catch(e){
    stored.delete(name);
    if(serial===request)message.textContent='Could not load this model. Tap it to retry.';
    console.error(e);
  }
}
function playLabel(){pause.textContent=paused?'Play':'Pause';}
function frame(t){
  requestAnimationFrame(frame);
  const dt=t-then;
  if(!current||(!dirty&&(paused||dt<32)))return;
  then=t;
  if(!paused)current.mixer.update(Math.min(dt,67)*.001);
  renderer.render(scene,camera);
  dirty=false;
}
async function start(){
  renderer=new T.WebGPURenderer({canvas,alpha:true,antialias:true,forceWebGL:new URLSearchParams(location.search).get('webgl')==='1'});
  await renderer.init();
  renderer.setClearColor(0x000000,0);
  canvas.dataset.backend=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2';
  lighting();resize();
  new ResizeObserver(resize).observe(canvas);
  playLabel();
  pause.onclick=()=>{paused=!paused;playLabel();dirty=true;};
  clips.onchange=action;
  document.querySelector('#reset').onclick=reset;
  for(const b of choices)b.onclick=()=>choose(b);
  canvas.onkeydown=e=>{
    if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
    e.preventDefault();controls.rotateLeft(e.key==='ArrowRight'?.18:-.18);controls.update();
  };
  await choose(choices[0]);requestAnimationFrame(frame);
}
start().catch(e=>{message.textContent='Could not start 3D. Try reopening in Chrome.';console.error(e);});
