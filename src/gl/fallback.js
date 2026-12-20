// Lazy WebGL2 exploration renderer. Uses the same map worker, avatar, input and movement.
import * as T from 'three';
import {forest} from './forest.js';
import {avatar} from './traveller.js';
import {weather} from './weather.js';
import {finish} from './post.js';
import {lowLod,terrainDetail,dawn,lightPower,wideLight,twilight,lantern,sward} from '../core/mobile.js';
import {SunLight,reach,lightCharge} from '../game/light.js';
import {LIGHT,radiusOf} from '../game/powers.js';

function landscape(scene,map,light){
  const tile=map.size/16, n=lowLod?16:32;
  const grain=new Uint8Array(128*128*4);
  for(let k=0;k<grain.length;k+=4){
    const v=166+Math.floor(Math.abs(Math.sin(k*22.31)*6539)%90);
    grain[k]=grain[k+1]=grain[k+2]=v;grain[k+3]=255;
  }
  const flecks=new T.DataTexture(grain,128,128);
  flecks.wrapS=flecks.wrapT=T.RepeatWrapping;
  flecks.repeat.set(16,16);flecks.magFilter=T.LinearFilter;flecks.minFilter=T.LinearMipmapLinearFilter;
  flecks.generateMipmaps=true;flecks.needsUpdate=true;
  const mat=new T.MeshLambertMaterial({vertexColors:true,map:flecks});
  if(light)mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,light);
    shader.vertexShader='attribute float lakeDepth; varying vec4 surfacePoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      surfacePoint=vec4((modelMatrix*vec4(transformed,1.)).xyz,lakeDepth);`);
    shader.fragmentShader=`varying vec4 surfacePoint;
      uniform vec4 orbLight,orbZone;
      uniform vec2 orbState;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 off=surfacePoint.xz-orbZone.xy;
      float signedDay=orbZone.w*(1.-smoothstep(.23,1.,dot(off,off)/max(1.,orbZone.z*orbZone.z)));
      vec3 illumination=signedDay<0.?vec3(.096,.161,.295):vec3(1.64,1.51,1.34);
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*illumination,abs(signedDay)*.94);
      if(orbLight.w>0.){
        vec3 d=orbLight.xyz-surfacePoint.xyz;
        float d2=dot(d,d);
        float u=d2/max(1.,orbLight.w*orbLight.w);
        float f=max(0.,1.-u);
        // Add only a little bounced light to the direct point light.
        // A wider cast should still leave distant trees in shadow.
        outgoingLight+=diffuseColor.rgb*vec3(1.,.94,.84)*(.09*sqrt(orbState.x)*f*f/(1.+3.8*u+.012*d2));
        if(surfacePoint.w>.005 && d.y>0. && f>0.){
          vec3 viewDir=normalize(cameraPosition-surfacePoint.xyz);
          vec2 rip=sin(surfacePoint.xz*vec2(3.7,9.)+orbState.y*vec2(.9,-1.3));
          vec3 ray=reflect(-viewDir,normalize(vec3(.022*rip.x,1.,.039*rip.y)));
          float t=max(0.,dot(ray,d));
          vec3 miss=d-ray*t;
          float radius=.33+.046*t;
          float spot=1./(1.+dot(miss,miss)/(radius*radius));
          outgoingLight+=vec3(1.,.96,.89)*sqrt(orbState.x)*spot*spot*f*f*
            smoothstep(.005,.16,surfacePoint.w)*(.72+3.*pow(1.-clamp(viewDir.y,0.,1.),5.));
        }
      }
      #include <opaque_fragment>`);
  };
  const grass=new T.Color(map.meta.id==='jungle'?0x53803f:0x99a455);
  const rock=new T.Color(0x87796a),sand=new T.Color(0xdbb776),snow=new T.Color(0xf3f5fe);
  const c=new T.Color(),water=new T.Color(0x477e92);
  const turf=new T.Color(0x7e9f43);
  const flowers=[0xd9af52,0xf4eadb,0xffefc1,0xe8ad32].map(rgb=>new T.Color(rgb));
  for(let z=0;z<16;z++)for(let x=0;x<16;x++){
    const g=new T.PlaneGeometry(tile,tile,n,n).rotateX(-Math.PI/2);
    const p=g.attributes.position, colors=new Float32Array(p.count*3);
    const depths=light?new Float32Array(p.count):null;
    const cx=(x+.5)*tile,cz=(z+.5)*tile;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i)+cx,b=p.getZ(i)+cz,h=map.solidAt(a,b);
      const wet=map._bilinear(map.layers,a,b,4,3);
      if(depths)depths[i]=wet;
      p.setY(i,h+wet);
      c.copy(grass);
      // WebGL visits use the same planting map, baked into the terrain once.
      if(sward && map.tall)c.lerp(turf,.78*map._bilinear(map.tall,a,b)/255);
      if(sward && map.bloom){
        const x0=Math.min(map.n-1,Math.max(0,Math.floor(a/map.cell)));
        const z0=Math.min(map.n-1,Math.max(0,Math.floor(b/map.cell)));
        const kind=map.bloomKind?.[z0*map.n+x0] || 0;
        c.lerp(flowers[kind] || flowers[0],(kind ? .52 : .18)*map._bilinear(map.bloom,a,b)/255);
      }
      c.lerp(sand,Math.min(1,map._bilinear(map.layers,a,b,4,0)*2));
      c.multiplyScalar(.76+.14*Math.sin(a*.114+b*.073)+.12*Math.cos(b*.18-a*.12));
      if(terrainDetail){
        const slope=Math.hypot(map.solidAt(a+3,b)-h,map.solidAt(a,b+3)-h)/3;
        c.lerp(rock,T.MathUtils.smoothstep(slope,.35,.95));
        c.lerp(snow,Math.min(1,map._bilinear(map.layers,a,b,4,1)*6)*(1-T.MathUtils.smoothstep(slope,.4,1)));
      }
      c.lerp(water,Math.min(1,wet*3)).toArray(colors,i*3);
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    if(depths)g.setAttribute('lakeDepth',new T.BufferAttribute(depths,1));
    g.computeVertexNormals();
    const patch=new T.Mesh(g,mat);
    patch.position.set(cx,0,cz);patch.receiveShadow=true;scene.add(patch);
  }
}

export function explore({canvas,map,asset,around,player,camera,touch,shell}){
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(65,1,.05,700);
  scene.background=new T.Color(0xb8d5df);
  scene.fog=new T.FogExp2(scene.background,.0038);
  const sun=new T.DirectionalLight(0xffecc8,1.85);
  const fill=dawn?new T.HemisphereLight(0xc2dbff,0xbb9774,1.35):new T.HemisphereLight(0xeaf5ff,0xb2a384,1.6);
  scene.add(sun,sun.target,fill);
  const hour=new URLSearchParams(location.search).get('hour');
  const skies=[0xabc9d5,0x956766,0x1d2d46].map(x=>new T.Color(x));
  const background=new T.Color().copy(scene.background);
  const keys=[0xffecc8,0xff9b65,0x86acff].map(x=>new T.Color(x));
  let target=twilight?(hour==='night'?2:hour==='dusk'?1:0):0,value=target,lastTap=-Infinity;
  function grade(){
    const a=value>1?1:0,t=value-a,k=t*t*(3-2*t);
    background.lerpColors(skies[a],skies[a+1],k);
    scene.background.copy(background);
    scene.fog.color.copy(scene.background);
    sun.color.lerpColors(keys[a],keys[a+1],k);
    sun.intensity=(1.85-.69*value)*(.92-.08*value);
    fill.intensity=(1.35-.53*value)*(.90-.12*value);
  }
  if(twilight)grade();
  const globe=lightPower?new SunLight():null;
  let point,bulb;
  if(globe){
    point=new T.PointLight(0xfff6e9,0,12);
    bulb=new T.Mesh(new T.IcosahedronGeometry(.24,1),new T.MeshBasicMaterial({color:0xfffaf2}));
    scene.add(point,bulb); touch.setSel(LIGHT);
  }
  sun.castShadow=true;
  sun.shadow.mapSize.set(512,512);
  Object.assign(sun.shadow.camera,{left:-65,right:65,bottom:-65,top:65,far:320});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.15;
  renderer.shadowMap.enabled=!lowLod;
  renderer.shadowMap.autoUpdate=false;
  const light=lantern?{orbLight:{value:new T.Vector4()},orbZone:{value:globe.zone},orbState:{value:new T.Vector2()}}:null;
  landscape(scene,map,light);
  forest(scene,map,renderer);
  const pose=avatar(scene,asset),floor=around.floorAt;
  const air=weather(scene,map);
  const composer=finish(renderer,scene,eye);
  const style=document.createElement('style');
  style.textContent=(lantern?'':globe?'.tc-btn.tc-sun,':'.tc-pad,.tc-size,.tc-aim,')+'.tc-page,.tc-sel,.tc-sword,.tc-more'+(lantern?'':',.tc-meter')+'{display:none!important}';
  document.head.appendChild(style);
  camera.zeroToOne=false;camera.far=700;
  let width=0,height=0,frames=0,elapsed=0;
  function reset(){
    const [x,z]=map.meta.start;
    player.place(x,floor(x,z),z,map.meta.startYaw||0);
    camera.snap(player);
    globe?.reset();
    renderer.shadowMap.needsUpdate=true;
  }
  reset();
  return {reset,draw(t,ms){
    if(canvas.clientWidth!==width || canvas.clientHeight!==height){
      width=canvas.clientWidth;height=canvas.clientHeight;
      if(!width||!height)return;
      renderer.setSize(width,height,false);
      composer?.setSize(width,height,false);
    }
    const dt=Math.min(.05,ms*.001),{x,z}=player;
    around.collision?.update(x,z);
    around.solid=floor(x,z);
    around.water=map._bilinear(map.layers,x,z,4,3);
    around.slopeX=(floor(x+.7,z)-floor(x-.7,z))/1.4;
    around.slopeZ=(floor(x,z+.7)-floor(x,z-.7))/1.4;
    player.update(dt,touch,camera.yaw,around,camera.pitch);
    player.stormWall(dt,map.size,80,null);
    touch.setFlying(player.flying,player.fast);
    camera.update(dt,touch.lookDX,touch.lookDY,player,width/Math.max(1,height),floor);
    if(globe){
      const c=touch.cast,a=camera.yaw,sn=Math.sin(a),cs=Math.cos(a);
      const d=camera.aim.hit?Math.min(24,Math.hypot(camera.aim.x-x,camera.aim.z-z)):6;
      const r=radiusOf(touch.area,LIGHT);
      const q=lantern?lightCharge(c.heldMs):Math.min(1,c.heldMs/2200);
      if(lantern)touch.setCharge(q);
      if(lantern && touch.lightMode){
        lastTap=-Infinity;
        if(c.released && !c.cancelled)globe.setZone(touch.lightMode,x+sn*d,z-cs*d,reach(r,q));
      }else{
        if(c.pressed)globe.place(map,x+sn*d,z-cs*d,r);
        if(c.down || c.released)globe.aim(dt,x+sn*d,z-cs*d,r,q);
      }
      if(c.released && !touch.lightMode){
        if(c.cancelled)globe.extinguish();
        else if(c.hasDir)globe.launch(c.dx*cs+c.dy*sn,c.dx*sn-c.dy*cs,12+24*c.mag);
        else if(twilight&&c.heldMs<250){
          if(t-lastTap<360){target=(target+1)%3;lastTap=-Infinity;}
          else lastTap=t;
        }
      }
      globe.update(dt,map);
      point.position.set(globe.x,globe.y,globe.z);
      point.intensity=lantern?47*Math.sqrt(globe.power):globe.power*(wideLight?47+.085*globe.radius*globe.radius:47);
      point.distance=globe.radius;
      if(light){
        light.orbLight.value.set(globe.x,globe.y,globe.z,globe.power?globe.radius:0);
        light.orbState.value.set(globe.power,globe.time);
        bulb.scale.setScalar(1.+globe.charge*.65);
      }
      bulb.visible=globe.power>0;bulb.position.copy(point.position);
    }
    if(value!==target){
      value+=Math.sign(target-value)*Math.min(Math.abs(target-value),dt/5);
      grade();
    }
    touch.take(t);
    eye.matrixWorld.fromArray(camera.view).invert();
    eye.matrixWorld.decompose(eye.position,eye.quaternion,eye.scale);
    if(lantern){
      const zone=globe.zone;
      const dx=eye.position.x-zone[0],dz=eye.position.z-zone[1];
      const f=1-T.MathUtils.smoothstep((dx*dx+dz*dz)/Math.max(1,zone[2]*zone[2]),.23,1);
      scene.background.lerpColors(background,skies[zone[3]>0?0:2],f*Math.abs(zone[3]));
    }
    eye.projectionMatrix.fromArray(camera.proj);
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    if(renderer.shadowMap.needsUpdate||Math.hypot(x-sun.target.position.x,z-sun.target.position.z)>25){
      sun.target.position.set(x,around.solid,z);
      sun.position.set(x+62,around.solid+115,z+48);
      renderer.shadowMap.needsUpdate=true;
    }
    pose(dt,player,camera);
    air?.update(dt,player,ms);
    if(composer)composer.render(dt);
    else renderer.render(scene,eye);
    elapsed+=ms;
    if(++frames===15){
      if(shell.meterOn)shell.meter(`WebGL2 · ${(15000/elapsed).toFixed(1)} fps · ${renderer.info.render.calls} draws`);
      frames=elapsed=0;
    }
  },dispose(){
    style.remove();
    air?.dispose();
    composer?.dispose();
    const resources=new Set();
    scene.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      if(o.material){
        resources.add(o.material);
        if(o.material.map)resources.add(o.material.map);
        if(o.material.uniforms?.albedo)resources.add(o.material.uniforms.albedo.value);
      }
      if(o.isInstancedMesh)resources.add(o);
    });
    for(const r of resources)r.dispose();
    sun.shadow.dispose();renderer.dispose();
  }};
}
