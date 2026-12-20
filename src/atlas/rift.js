import * as T from 'three';

// Tiny original landscape paintings for the portal. Generating these locally
// avoids holding a second simulation or a second scene target in GPU memory.
function postcard(id) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=640;
  const g=canvas.getContext('2d');
  let seed=77;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const dry=id==='desert',cold=id==='snow', wet=id==='jungle';
  function gradient(y,end,...colors){
    const grad=g.createLinearGradient(0,y,0,end);
    colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
    return grad;
  }
  function ellipse(x,y,w,h,color,a=0){
    g.fillStyle=color; g.beginPath();g.ellipse(x,y,w,h,a,0,Math.PI*2);g.fill();
  }
  function poly(color,...p) {
    g.fillStyle=color;g.beginPath();
    for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
    g.fill();
  }
  g.fillStyle=gradient(0,366,...(dry?['#b95765','#ffa557','#ffd889']:['#1166bd','#58ccf4','#fff4c3']));
  g.fillRect(0,0,640,640);
  for(let i=0;i<18;i++){
    let x=rand()*640,y=108+rand()*160;
    for(let j=0;j<4;j++)ellipse(x+rand()*95,y-j*4,30+rand()*54,6+rand()*13,'#fffbeac4');
  }
  ellipse(375,205,48,48,'#fffcd8');
  for(let i=0;i<9;i++){
    const x=i*92-42,y=(cold?83:196)+rand()*133;
    poly(dry?'#df7351':'#638db6',x-180,395,x-67,y+75,x-35,y+68,x,y,x+183,395);
    poly(dry?'#ffc47b':'#a0c6d6',x+165,395,x,y,x+212,395);
    if(!dry)poly('#f4f8ef',x-68,y+76,x-38,y+66,x,y,x+58,y+58,x+11,y+40,x-8,y+60,x-24,y+51);
  }
  const palette=dry?['#e06b38','#faad46','#ca5231','#ffbc65','#cb6337']:
    cold?['#376891','#84c5da','#e5f8f9','#a5d6f7','#fffaff']:
    wet?['#539674','#3aa489','#3fbbac','#477a3f','#0d543c']:['#699a6b','#b5d85f','#7ea73c','#ffcc53','#77a934'];
  for(let i=0;i<5;i++){
    let edge=x=>324+i*47+Math.sin(x*.011+i*4)*25+Math.cos(x*.019+i*.6)*11;
    let points=[0,640];
    for(let x=0;x<=640;x+=4) points.push(x,edge(x));
    poly(palette[i],...points,640,640);
    if(!dry && (i===0||i===1||i===3)){
      for(let j=0;j<36;j++){
        const x=rand()*640,y=edge(x)+8,h=12+rand()*(i===3?119:45)*(wet?1.8:1);
        if(i>0&&x>210&&x<420)continue;
        g.fillStyle='#49342e';g.fillRect(x-h*.039,y-h,h*.078,h);
        if(cold){
          for(let k=0;k<3;k++)poly(k%2?'#29617a':'#144663',x-h*(.26-k*.05),y-h*(.14+k*.21),x,y-h*(.73+k*.19),x+h*(.26-k*.05),y-h*(.14+k*.21));
        }else{
          ellipse(x,y-h,h*.48,h*.47,i===0?'#437566':wet?'#0d5741':'#42733f');
          ellipse(x+h*.066,y-1.12*h,h*.406,h*.31,i===0?'#6a9757':wet?'#20875c':'#679b46');
        }
      }
    }
  }
  if(dry) {
    for(const x of [174,468,523]){
      g.fillStyle='#693733';g.fillRect(x-6,285,12,130);
      for(let j=-3;j<=3;j++) ellipse(x+j*13,269+Math.abs(j)*6,39,10,'#355945',j*.37);
    }
  }
  for(let i=0;i<280;i++){
    let x=rand()*640,y=447+rand()*150,r=1+rand()*5;
    ellipse(x,y,r*(dry?4:1),r,dry?'#ffd36a':cold?'#fff':i%2?'#ff9c28':'#fff5c7');
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

export function createRift(scene) {
  const maps=new Map();
  const clock={value:0}, glow={value:new T.Color()}, view={value:null}, power={value:0}, turn={value:new T.Vector2()};
  const mat=new T.ShaderMaterial({
    uniforms:{clock,glow,view,power,turn},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      varying vec2 coords;
      void main(){coords=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 coords;
      uniform sampler2D view;
      uniform vec3 glow;
      uniform vec2 turn;
      uniform float clock,power;
      void main(){
        vec2 q=(coords-.5)*2.6;
        float theta=atan(q.y,q.x);
        float r=length(q);
        float a=theta*3.-clock*2.7+r*10.;
        float s=sin(a+1.1*sin(theta*5.+clock*2.+r*8.));
        float d=r+.022*s+.012*cos(9.*theta+clock+r*9.);
        float band=cos(64.*d-5.*theta+clock*6.+1.7*s);
        float edge=abs(d-.913);
        vec2 uv=.5+(q*.469+turn*.115)*(1.+.044*s*r*r);
        vec3 land=texture2D(view,uv).rgb;
        float filament=smoothstep(.63,.99,band)*smoothstep(.43,.91,r);
        vec3 ink=mix(land,glow*.08,smoothstep(.63,.985,r));
        vec3 col=mix(ink,glow*.18,smoothstep(.91,1.02,d));
        col+=glow*(.023/(.027+edge*edge*13.)+.73*filament+.14*(s+1.)*r)
          +vec3(.98,1.,.81)*(1.-smoothstep(.012,.036,edge))*1.48;
        float alpha=1.-smoothstep(.945,1.19+.028*band,d);
        gl_FragColor=vec4(col,alpha*power);
        #include <colorspace_fragment>
      }`
  });
  const disc=new T.Mesh(new T.PlaneGeometry(2.6,2.6),mat);
  disc.renderOrder=4;
  scene.add(disc);
  const light=new T.PointLight(0xffffff,5,5);
  scene.add(light);
  const stars=new T.BufferGeometry();
  const xyz=new Float32Array(156*3);
  stars.setAttribute('position',new T.BufferAttribute(xyz,3));
  const spark=new T.Points(stars,new T.PointsMaterial({color:0xffffff,size:.037,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  spark.frustumCulled=false;
  disc.add(spark);
  // At rest the orrery holds a small living window. Fired portals can be
  // positioned anywhere on a clear patch of floor, including the balcony.
  let age=0,active=false,full=false;
  // A bright core and translucent jacket trace the shot to the new opening.
  const ray=new T.Group(),origin=new T.Vector3(),mid=new T.Vector3();
  const beam=new T.CylinderGeometry(1,1,1,8);
  for(const width of [.017,.059]){
    const mesh=new T.Mesh(beam,new T.MeshBasicMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
    mesh.scale.set(width,1,width);
    ray.add(mesh);
  }
  scene.add(ray);
  const up=new T.Vector3(0,1,0);
  function place(x,z,yaw,large) {
    disc.position.set(x,large?1.9:1.44,z);
    disc.rotation.y=yaw;
    age=0;active=true;full=large;
  }
  function update(t,dt,camera,biome) {
    age+=dt;
    if(!maps.has(biome.id))maps.set(biome.id,postcard(biome.id));
    view.value=maps.get(biome.id);
    clock.value=t;
    glow.value.setHex(biome.color);
    ray.visible=active && age<.26;
    if(ray.visible){
      if(age===dt){
        camera.updateMatrixWorld();
        origin.set(.22,-.19,-.87).applyMatrix4(camera.matrixWorld);
      }
      const v=Math.min(1,age/.15);
      mid.lerpVectors(origin,disc.position,v);
      ray.position.lerpVectors(origin,mid,.5);
      ray.scale.y=mid.distanceTo(origin);
      ray.quaternion.setFromUnitVectors(up,mid.sub(origin).normalize());
      ray.children[1].material.color.copy(glow.value);
      ray.children[0].material.opacity=Math.min(1,2.6-age*10);
      ray.children[1].material.opacity=.55*ray.children[0].material.opacity;
    }
    const u=Math.max(0,Math.min(1,(age-(active?.115:0))*2.35));
    const grow=1-(1-u)**3;
    if(!active) {
      disc.position.set(0,1.91+Math.sin(t*1.71)*.065,-3.57);
      disc.rotation.y=0;
    }
    const size=(active?full?1.85:1.49:1.08)*Math.max(.0001,grow);
    disc.scale.set(size*(active&&!full?.75:1),size,1);
    const dx=camera.position.x-disc.position.x,dz=camera.position.z-disc.position.z;
    turn.value.set(Math.sin(Math.atan2(dx,dz)-disc.rotation.y),.12*Math.cos(t*.77));
    power.value=grow;
    light.color.copy(glow.value);
    light.position.copy(disc.position);
    light.intensity=(active?11:5)*grow*(1+.13*Math.sin(t*3));
    spark.material.color.copy(glow.value).multiplyScalar(1.65);
    for(let i=0;i<xyz.length;i+=3){
      const a=i*2.42+t*(.43+(i%5)*.073),r=.91+.34*(.5+.5*Math.sin(i*11.12+t*1.9));
      xyz[i]=Math.cos(a)*r;xyz[i+1]=Math.sin(a)*r;xyz[i+2]=.1+.07*Math.sin(a*6);
    }
    stars.attributes.position.needsUpdate=true;
  }
  return {update,place,reset(){active=false;age=0;},dispose(){for(const m of maps.values())m.dispose();}};
}
