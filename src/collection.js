// Standalone mobile model study. Only the current item is resident.
import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const items = {
  Trees: {'maple-near':'Maple · near',maple:'Maple · mid','pine-near':'Pine · near',pine:'Pine · mid','fir-near':'Fir · near',fir:'Fir · mid'},
  People: {farmer:'Farmer',weaver:'Weaver',herder:'Herder',dyer:'Dyer'},
  Houses: {cottage:'Roundhouse',courtyard:'Courtyard',adobe:'Adobe',lodge:'Lodge',hall:'Hall'},
  Roads: {stone:'Stone path',pavers:'Paving',slabs:'City street'},
  Plants: {lily:'Water lilies',dandelion:'Dandelion',fern:'Fern',shrub:'Shrub'},
  Wildlife: {wolf:'Wolf',deer:'Deer'}
};
const get=s=>document.querySelector(s);
const canvas=get('canvas'), choices=get('#model'), buttons=[...document.querySelectorAll('nav button')];
const params=new URLSearchParams(location.search);
// Keep old deer/wolf bookmarks working and load only one viewer at a time.
const animated=params.get('animals')!=='0';
const wildlifeURL='../wildlife/'+(params.get('webgl')==='1'?'?webgl=1':'');
const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.03,80);
const controls=new OrbitControls(camera,canvas);
controls.enablePan=false; controls.minPolarAngle=.15;controls.maxPolarAngle=1.65;
const loader=new GLTFLoader();
let current, renderer, group, version=0, dirty=true, spin=false, last=0, abort;
const light=new T.DirectionalLight(0xfff3dd,2.45);
light.position.set(3,6,5);
const fill=new T.DirectionalLight(0xfff4d5,1.8);
fill.position.set(-4,4,-3);
scene.add(light,fill,new T.HemisphereLight(0xf9fcff,0xd5d8be,1.65));
const shadowCanvas=document.createElement('canvas');
shadowCanvas.width=shadowCanvas.height=64;
const ctx=shadowCanvas.getContext('2d');
const gradient=ctx.createRadialGradient(32,32,0,32,32,32);
gradient.addColorStop(0,'#32412d88');gradient.addColorStop(1,'#32412d00');
ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
const shade=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));
shade.rotation.x=-Math.PI/2;scene.add(shade);
const ground=new T.Mesh(new T.PlaneGeometry(70,70),new T.MeshBasicMaterial({color:0xdde5d6}));
ground.rotation.x=-Math.PI/2;scene.add(ground);

function dispose(root) {
  if(!root)return;
  scene.remove(root);
  const resources=new Set();
  root.traverse(o=>{
    if(o.isMesh){
      resources.add(o.geometry);resources.add(o.material);
      for(const t of Object.values(o.material))if(t?.isTexture)resources.add(t);
    }
  });
  for(const r of resources){r.dispose();r.image?.close?.();}
}
function reset(){
  const dir={Trees:[.39,.16,1],People:[.23,.1,1],Roads:[.25,1.1,.85],
    Houses:[.72,.53,1],Wildlife:[.95,.27,.57],Plants:[.68,.74,.82]}[group];
  const distance=4.38*Math.max(1,(group==='People'?.5:1)/camera.aspect);
  camera.position.set(...dir).normalize().multiplyScalar(distance);
  controls.minDistance=.86;controls.maxDistance=distance*2;
  controls.target.set(0,0,0);controls.update();dirty=true;
}
function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();reset();
}
const rate=get('#rate');
let frames=0,started=0;
function paint(t){
  requestAnimationFrame(paint);
  if(!current||document.hidden)return;
  if(!dirty&&(!spin||t-last<31))return;
  if(spin){controls.rotateLeft(Math.min(70,t-last)*.00039);controls.update();}
  last=t;renderer.render(scene,camera);dirty=false;
  if(spin){
    if(!started || t-started>2000){frames=0;started=t;}
    frames++;
    if(t-started>=1000){
      rate.textContent=' · '+Math.round((frames-1)*1000/(t-started))+' fps';
      frames=1;started=t;
    }
  }
}
function toggle(on){
  started=0;rate.textContent='';
  spin=on;get('#spin').textContent=spin?'Pause':'Spin';
}
async function show(id){
  const serial=++version;
  abort?.abort();abort=new AbortController();
  get('#message').textContent='Loading…';get('#metrics').textContent='Preparing model…';
  get('#title').textContent=items[group][id].split(' · ')[0];
  started=0;rate.textContent='';
  get('#index').textContent=group+' / '+String(choices.selectedIndex+1).padStart(2,'0')+' of '+choices.length;
  history.replaceState(null,'','#'+id);
  dispose(current);current=null;canvas.style.visibility='hidden';
  try{
    const response=await fetch('./'+id+'.glb',{signal:abort.signal});
    if(!response.ok)throw Error('Missing model');
    const bytes=await response.arrayBuffer();
    if(serial!==version)return;
    const {scene:root}=await loader.parseAsync(bytes,'');
    if(serial!==version){dispose(root);return;}
    const box=new T.Box3().setFromObject(root,true);
    const house=group==='Houses';
    if(house)box.min.y=0;
    const size=box.getSize(new T.Vector3());
    const scale=2.05/Math.max(size.x,size.y,size.z);
    const holder=new T.Group();
    root.position.sub(box.getCenter(new T.Vector3()));
    holder.add(root);holder.scale.setScalar(scale);
    let tris=0,parts=0;
    root.traverse(m=>{if(m.isMesh){tris+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;parts++;}});
    get('#metrics').textContent=tris.toLocaleString('en-US')+' triangles · '+parts+(parts===1?' part · ':' parts · ')+Math.round(bytes.byteLength/1024)+' KB';
    shade.scale.set(Math.max(.7,size.x*scale*1.33),Math.max(.6,size.z*scale*1.25),1);
    shade.position.y=-size.y*scale/2-.002;
    ground.position.y=shade.position.y-.005; ground.visible=house;
    if (house) { ground.position.y+=.014;shade.position.y+=.014; }
    scene.add(holder);current=holder;reset();
    get('#message').textContent='';canvas.style.visibility='visible';canvas.dataset.model=id;
  }catch(e){
    if(version===serial){get('#message').textContent='Could not load model. Tap the category to retry.';get('#metrics').textContent='';console.error(e);}
  }
}
function select(name,id) {
  if(name==='Wildlife' && animated){location.assign(wildlifeURL);return;}
  group=name;
  for(const b of buttons)b.setAttribute('aria-pressed',b.textContent===group);
  choices.replaceChildren(...Object.entries(items[group]).map(([key,title])=>new Option(title,key)));
  if(id)choices.value=id;
  show(choices.value);
}
async function start(){
  renderer=new T.WebGPURenderer({canvas,alpha:true,antialias:true,forceWebGL:params.get('webgl')==='1'});
  await renderer.init();renderer.setClearColor(0x000000,0);
  get('#api').textContent=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2';
  controls.addEventListener('change',()=>{dirty=true;});
  controls.addEventListener('start',()=>toggle(false));
  for(const b of buttons)b.onclick=()=>select(b.textContent);
  choices.onchange=()=>show(choices.value);
  get('#spin').onclick=()=>toggle(!spin);get('#reset').onclick=()=>{toggle(false);reset();};
  canvas.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){controls.rotateLeft(e.key==='ArrowLeft'?.22:-.22);controls.update();e.preventDefault();}
  };
  const id=location.hash.slice(1);
  const first=Object.keys(items).find(k=>Object.hasOwn(items[k],id));
  select(first||'Trees',first?id:null);
  new ResizeObserver(resize).observe(canvas);resize();requestAnimationFrame(paint);
}
get('#about').onclick=()=>get('dialog').showModal();
if(animated && Object.hasOwn(items.Wildlife,location.hash.slice(1)))location.replace(wildlifeURL);
else start().catch(e=>{get('#message').textContent='3D unavailable. Try Chrome with WebGL2.';console.error(e);});
