import * as T from 'three';
import { workshop } from './workshop.js';

const tau = Math.PI * 2;
const wood=0x7b4534, dark=0x432d30, panel=0x23565a, teal=0x327474, gold=0xe39c47,
  glint=0xffda82, paint=0xf7d7a1, copper=0xb85e36, black=0x1e3036;
const V=(x,y,z)=>new T.Vector3(x,y,z);

// Pack every untextured part once. The station never spends a frame drawing
// individual leaves, books, rivets or planks as separate objects.
export function batch(parent) {
  parent.updateMatrixWorld(true);
  const parts=[];
  let count=0, size=0;
  parent.traverse(m=>{
    if (!m.isMesh || !m.material.isMeshLambertMaterial || m.material.map ||
        m.material.transparent || m.material.emissive.getHex()) return;
    parts.push(m);
    const g=m.geometry;
    count+=g.attributes.position.count;
    size+=g.index?.count ?? g.attributes.position.count;
  });
  if(!count) return;
  const p=new Float32Array(3*count), n=new Float32Array(3*count),
    c=new Float32Array(3*count), idx=new (count>65535?Uint32Array:Uint16Array)(size);
  const v=new T.Vector3(), normal=new T.Matrix3();
  let offset=0,k=0;
  for(const m of parts) {
    const g=m.geometry, a=g.attributes, l=a.position.count;
    normal.getNormalMatrix(m.matrixWorld);
    for(let i=0;i<l;i++) {
      const j=(i+offset)*3;
      v.fromBufferAttribute(a.position,i).applyMatrix4(m.matrixWorld).toArray(p,j);
      // Darken kickboards, corners and the shaded undersides of props.
      const occlusion=.68+.32*Math.min(1,Math.max(0,v.y)*2.5);
      v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal).toArray(n,j);
      const shade=occlusion*(1+.15*Math.min(0,v.y));
      const col=m.material.color;
      c[j]=shade*col.r; c[j+1]=shade*col.g; c[j+2]=shade*col.b;
    }
    for(let i=0;i<(g.index?.count??l);i++) idx[k++]=offset+(g.index?g.index.array[i]:i);
    offset+=l;
    m.removeFromParent();
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(new T.BufferAttribute(idx,1));
  for(const [name,buf] of [['position',p],['normal',n],['color',c]]) geo.setAttribute(name,new T.BufferAttribute(buf,3));
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const mesh=new T.Mesh(geo,mat);
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
}

function texture(w,h,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

export function architecture(scene) {
  let seed=263;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const fixed=new T.Group();scene.add(fixed);
  const block=new T.BoxGeometry(), ball=new T.SphereGeometry(1,8,5), rod=new T.CylinderGeometry(1,1,1,12);
  const mats=new Map();
  function mesh(g,c,x,y,z,a=1,b=1,d=1,root=fixed) {
    if(!c.isMaterial&&!mats.has(c))mats.set(c,new T.MeshLambertMaterial({color:c}));
    const m=new T.Mesh(g,c.isMaterial?c:mats.get(c));
    m.position.set(x,y,z); m.scale.set(a,b,d);
    root.add(m);return m;
  }
  const box=(x,y,z,a,b,d,c,r)=>mesh(block,c,x,y,z,a,b,d,r);
  const orb=(x,y,z,a,b,d,c,r)=>mesh(ball,c,x,y,z,a,b,d,r);
  const cyl=(x,y,z,a,b,c,r)=>mesh(rod,c,x,y,z,a,b,a,r);
  function bar(a,b,r,c,root) {
    const m=cyl((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,r,a.distanceTo(b),c,root);
    m.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());
    return m;
  }
  const ring=(x,y,z,a,r,c,root=fixed)=>mesh(new T.TorusGeometry(a,r,7,64),c,x,y,z,1,1,1,root);
  const glow=new T.MeshBasicMaterial({color:0xfff5bc});
  const haloMap=texture(128,128,g=>{
    const l=g.createRadialGradient(64,64,0,64,64,64);
    for(const [s,a] of [[0,1],[.2,.5],[.55,.12],[1,0]])l.addColorStop(s,'rgba(255,255,255,'+a+')');
    g.fillStyle=l;g.fillRect(0,0,128,128);
  });
  const haloMat=new T.SpriteMaterial({map:haloMap,color:0xffad4a,opacity:.52,blending:T.AdditiveBlending,depthWrite:false});
  function lamp(x,y,z,h) {
    cyl(x,(y+h)/2,z,.018,h-y,black);
    cyl(x,y,z,.108,.36,glow);
    for(const j of [-1,1])cyl(x,y+j*.19,z,.145,.06,gold);
    mesh(new T.CylinderGeometry(.11,.305,.19,12),panel,x,y+.27,z);
    cyl(x,y+.18,z,.307,.027,gold);
    orb(x,y-.24,z,.075,.11,.075,copper);
    for(let a=0;a<tau;a+=tau/4)cyl(x+Math.sin(a)*.117,y,z+Math.cos(a)*.117,.013,.39,dark);
    const s=new T.Sprite(haloMat);s.position.set(x,y,z+.11);s.scale.setScalar(1.7);fixed.add(s);
  }
  const occlusion=new T.MeshBasicMaterial({map:haloMap,color:0x2c1115,transparent:true,depthWrite:false,opacity:.85});
  function ao(x,z,w,d,y=.014) {
    mesh(new T.PlaneGeometry(w,d),occlusion,x,y,z).rotation.x=-Math.PI/2;
  }
  function print(x,y,z,w,h,ang,draw) {
    const tex=texture(768,Math.round(768*h/w),draw);
    const m=mesh(new T.PlaneGeometry(w,h),new T.MeshLambertMaterial({map:tex}),x,y,z);
    m.rotation.y=ang; m.receiveShadow=true;
  }
  function sign(x,y,z,w,h,ang,label) {
    box(x,y,z,w+.1,h+.1,.085,dark).rotation.y=ang;
    print(x+.05*Math.sin(ang),y,z+.05*Math.cos(ang),w,h,ang,(g,W,H)=>{
      g.fillStyle='#103941'; g.fillRect(0,0,W,H);
      g.strokeStyle='#db9f50';g.lineWidth=5;g.strokeRect(5,5,W-10,H-10);
      g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffe3a8';
      g.font='bold '+Math.min(H*.6,W/label.length*1.15)+'px Georgia,serif';
      g.fillText(label,W/2,H*.53,W*.87);
    });
  }
  function plant(x,y,z,s,flowers=false) {
    mesh(new T.CylinderGeometry(.34,.235,.55,12),copper,x,y+.275*s,z,s,s,s);
    for(const [v,r,col] of [[.47,.37,dark],[.51,.37,gold],[.15,.291,paint],[.06,.27,wood]])
      cyl(x,y+v*s,z,r*s,.045*s,col);
    cyl(x,y+.555*s,z,.318*s,.01*s,dark);
    for(let i=0;i<12;i++){
      const a=i*2.4,r=(.44+random()*.38)*s,b=(.55+random())*s*(1-i/20);
      const p=V(x,y+.52*s,z),q=V(x+Math.sin(a)*r,y+.52*s+b,z+Math.cos(a)*r);
      const m=orb((x+q.x)/2,(p.y+q.y)/2,(z+q.z)/2,.144*s,p.distanceTo(q)*.53,.048*s,
        [0x287560,0x549741,0x99c948,0x207463,0x93b946][i%5]);
      m.rotation.order='YXZ';m.rotation.y=a;m.rotation.x=Math.atan2(r,b);
      if(flowers && i%3===0) {
        bar(p,q,.014*s,0x76893f);
        for(let j=0;j<5;j++)orb(q.x+.078*s*Math.sin(j*tau/5),q.y+.075*s*Math.cos(j*tau/5),q.z,.068*s,.065*s,.045*s,i%2?0xff6544:0xffc152);
        orb(q.x,q.y,q.z+.05*s,.053*s,.052*s,.04*s,glint);
      }
    }
    ao(x,z,1.6*s,1.4*s,y+.012);
  }

  // Herringbone-coloured hardwood boards with a brass border.
  function floor(x,z,w,d) {
    box(x,-.14,z,w,.19,d,dark);
    const planks=[0xae6941,0xb7764a,0xac653a,0xbc774b,0xce8953,0xb6734d,0xc17f51];
    const n=Math.round(d/.355);
    for(let i=0;i<n;i++){
      let left=x-w/2;
      while(left<x+w/2-.001){
        const width=Math.min(x+w/2-left,2.15+random()*2.4);
        box(left+width/2,-.03,z-d/2+(i+.5)*d/n,width-.012,.06,d/n-.009,planks[Math.floor(random()*planks.length)]);
        left+=width;
      }
    }
  }
  floor(0,0,10,12);floor(-8.5,0,7,8);floor(9,0,8,10);
  for(const s of [-1,1]) {
    box(4.59*s,.006,0,.095,.012,11.9,dark);
    box(4.48*s,.006,0,.033,.012,11.9,gold);
    box(0,.006,5.67*s,9.2,.012,.08,dark);
    box(0,.006,5.56*s,9,.012,.04,gold);
    // Floor to ceiling view through a pair of clerestories.
    const z=s*6.08;
    for(const [y,h,c] of [[.42,.84,panel],[.14,.24,dark],[.79,.16,wood],[.885,.03,glint],[4.49,.23,panel],[4.33,.22,dark],[4.21,.05,gold]])
      box(0,y,z,10,h,.28,c);
    for(let j=-4;j<=4;j++){
      box(j,2.57,z,.084,3.52,.136,j%2?panel:wood);
      box(j,.47,z-.15*s,.055,.59,.044,teal);
    }
    for(const y of [1.31,3.65])box(0,y,z,10,.074,.14,wood);
    for(const x of [-4.5,4.5])box(x,2.59,z,1.04,3.46,.18,teal);
    for(let i=-4;i<4;i++) {
      const x=i+.5;
      for(const j of [-1,1])bar(V(x,3.65,z),V(x+j*.47,4.14,z),.027,gold);
    }
    // Timber ribs and glazed roof. Sunlight passes through the skylights.
    const pitch=Math.atan(.52);
    for(const zz of [-5.94,-3,0,3,5.94]){
      box(s*2.5,5.63,zz,5.75,.205,.175,wood).rotation.z=-pitch*s;
      box(s*2.5,5.49,zz,5.75,.045,.18,gold).rotation.z=-pitch*s;
      if(zz===0) continue;
      box(s*4.86,2.23,zz,.255,4.46,.255,panel);
      for(const [v,b,col] of [[.3,.6,dark],[.63,.07,gold],[3.57,.12,gold],[4.15,.36,wood]])box(s*4.86,v,zz,.367,b,.36,col);
      box(s*4.12,4.03,zz,2.08,.155,.19,wood).rotation.z=-.72*s;
    }
    for(let i=1;i<5;i++)box(s*i,6.91-i*.52,0,.074,.09,12,wood);
    if(s===1) for(const zz of [-6,6]) {
      const g=new T.Shape();g.moveTo(-5,4.37);g.lineTo(0,6.93);g.lineTo(5,4.37);
      const face=mesh(new T.ShapeGeometry(g),panel,0,0,zz); face.rotation.y=zz===6?Math.PI:0;
      for(let x=-4;x<=4;x++)box(x,5.57-.26*Math.abs(x),zz-.05*Math.sign(zz),.07,2.47-.52*Math.abs(x),.1,teal);
    }
    box(s*4.89,4.36,0,.29,.25,12,wood);
  }
  box(0,6.88,0,.19,.23,12,dark);
  // On the west side the opening frames the specimen room.
  box(-12.125,2.2,0,.25,4.4,8,0xe6b67f);
  box(-8.5,4.48,0,7,.16,8,paint);
  box(-8.5,2.2,4.115,7,4.4,.23,0xe6b67f);
  for(const [y,h] of [[.625,1.25],[4.14,.52]])box(-8.5,y,-4.1,7,h,.2,panel);
  for(const x of [-11.28,-5.72])box(x,2.2,-4.1,1.45,4.4,.2,panel);
  for(const y of [1.29,3.84])box(-8.5,y,-4,4.37,.135,.28,wood);
  for(const x of [-10.5,-9.5,-8.5,-7.5,-6.5])box(x,2.55,-4,.09,2.68,.14,wood);
  for(let i=-11;i<=-6;i++)box(i,4.34,0,.145,.165,8,wood);
  for(const s of [-1,1]){
    box(-5.11,2.2,4*s,.22,4.4,4,panel);
    box(-4.98,2.13,2.03*s,.245,4.25,.26,wood);
    box(-4.84,2.13,2.03*s,.041,4.25,.047,gold);
    box(-4.94,3.21,1.49*s,.24,.178,1.54,dark).rotation.x=.72*s;
    box(5,2.21,5.52*s,.17,4.42,1.04,panel);
  }
  box(-5,3.965,0,.3,.76,4,wood);
  sign(-4.8,3.93,0,3,.48,Math.PI/2,'HERBARIUM');
  lamp(-7.9,3,0,4.4);
  lamp(-10.6,2.84,1,4.4);
  const west=new T.Group();
  fixed.add(west);workshop(west);

  // Brass orrery. Its open centre lets the traveller step straight through.
  const Z=-3.62, Y=1.91;
  for(const [r,b,z,c] of [[1.98,.13,0,dark],[1.99,.088,.09,gold],[1.875,.04,.085,glint],[1.82,.051,0,teal],[2.16,.034,0,gold]])ring(0,Y,Z+z,r,b,c);
  for(let i=0;i<64;i++){
    const a=i*tau/64, x=Math.sin(a),y=Math.cos(a),big=i%4===0;
    box(x*2.005,Y+y*2.005,Z+.185,big?.066:.032,big?.238:.105,.044,big?glint:wood).rotation.z=-a;
    if(i%8===0) {
      orb(x*2.13,Y+y*2.13,Z+.03,.163,.163,.144,panel);
      orb(x*2.13,Y+y*2.13,Z+.16,.104,.104,.06,glint);
    }
  }
  for(const s of [-1,1]){
    // Flywheel columns and copper supply pipes.
    const x=2.36*s;
    box(x,.19,Z,.88,.38,.99,dark);
    box(x,.38,Z,.81,.094,.93,gold);
    box(x,1.2,Z,.57,1.62,.66,panel);
    for(const [y,r,h,c] of [[.49,.42,.11,copper],[1.86,.432,.23,wood],[2.02,.448,.12,gold],[2.43,.237,.84,glow],[2.85,.361,.13,gold],[2.99,.316,.18,panel],[3.11,.208,.11,copper],[3.25,.053,.25,gold]])cyl(x,y,Z,r,h,c);
    for(let i=0;i<6;i++)cyl(x+.282*Math.cos(i*tau/6),2.45,Z+.282*Math.sin(i*tau/6),.025,.8,black);
    for(let i=0;i<7;i++)box(x,.71+.082*i,Z+.34,.42,.035,.032,black);
    ring(x,1.55,Z+.35,.174,.031,gold);
    cyl(x,1.55,Z+.35,.163,.04,paint).rotation.x=Math.PI/2;
    box(x,1.55,Z+.387,.022,.252,.024,black).rotation.z=.71*s;
    bar(V(x,1.03,Z),V(x*1.61,1.03,Z-.52),.092,copper);
    cyl(x*1.61,.52,Z-.52,.091,1.05,copper);
    orb(x*1.61,1.03,Z-.52,.12,.12,.12,gold);
    ao(x,Z,2.3,2);
    plant(s*3.94,0,-4.92,1.47,true);
    plant(s*3.35,0,-3.71,.82);
    lamp(s*3.46,3.26,-2.97,5.1);
    lamp(s*3.43,3.1,3,5.1);
    // Hand-painted split-tail banners in the window bays.
    const bx=3.43*s;
    const banner=texture(256,704,(g,W,H)=>{
      g.fillStyle='#165664';g.fillRect(0,0,W,H);
      g.strokeStyle='#edb960';g.lineWidth=6;g.strokeRect(13,0,W-26,H-25);
      g.translate(128,291);
      g.beginPath();g.arc(0,0,81,0,tau);g.stroke();
      g.fillStyle='#ffdd85';
      for(let i=0;i<8;i++){
        g.beginPath();g.moveTo(0,-106);g.lineTo(-12,-48);g.lineTo(0,-10);g.lineTo(12,-48);g.fill();
        g.rotate(tau/8);
      }
      for(let j=0;j<5;j++) {
        g.beginPath();g.arc(0,145+j*37,9-j,0,tau);g.fill();
      }
    });
    mesh(new T.PlaneGeometry(.78,2.15),new T.MeshLambertMaterial({map:banner,side:T.DoubleSide}),bx,3.08,-5.51);
    bar(V(bx-.52,4.19,-5.51),V(bx+.52,4.19,-5.51),.055,gold);
  }
  // Inlaid compass mosaic in the floor.
  const dial=texture(1024,1024,g=>{
    g.translate(512,512);
    g.fillStyle='#1b4a50';g.beginPath();g.arc(0,0,510,0,tau);g.fill();
    for(const [r,w,c] of [[502,11,'#a2422f'],[483,17,'#e8a851'],[412,6,'#fbbf63'],[383,3,'#b4874e'],[278,7,'#42807a'],[92,10,'#ffc772']]){
      g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(0,0,r,0,tau);g.stroke();
    }
    for(let i=0;i<96;i++){
      g.fillStyle=i%4?'#b98e5a':'#ffcc72';g.fillRect(-3,425,6,i%4?17:37);g.rotate(tau/96);
    }
    for(let i=0;i<16;i++){
      for(const s of [-1,1]){
        g.fillStyle=s>0?'#bd653d':'#ffcc72';g.beginPath();
        g.moveTo(0,48);g.lineTo(s*47,115);g.lineTo(0,i%2?213:362);g.fill();
      }
      g.rotate(tau/16);
    }
  });
  const mat=new T.MeshLambertMaterial({map:dial,alphaTest:.4});
  const carpet=mesh(new T.PlaneGeometry(4.93,4.93),mat,0,.012,-2.59);
  carpet.rotation.x=-Math.PI/2;carpet.receiveShadow=true;

  // A low daybed on the south side and the cartographer's desk.
  box(-2.45,.265,4.88,3.54,.53,1.16,wood);
  box(-2.45,.87,5.39,3.48,.91,.28,panel);
  for(let i=0;i<3;i++){
    const x=-3.54+i*1.09;
    box(x,.58,4.8,1.06,.245,.966,0x3f8f88);
    box(x,.997,5.195,1.06,.71,.216,teal).rotation.x=.167;
    if(i!==1) {
      const cushion=box(x,1,4.91,.616,.605,.22,i===0?0xf4bc52:0xef6944);
      cushion.rotation.set(-.21,0,i?.27:-.23);
      box(x,1,4.80,.21,.21,.051,paint).rotation.z=.785;
    }
  }
  for(const x of [-4.16,-.74])box(x,.54,4.88,.163,.752,1.22,panel);
  ao(-2.45,4.87,5.5,2.74);
  plant(.16,0,5.2,1.11);
  for(const x of [1.36,4.04])for(const z of [4.59,5.35])box(x,.45,z,.13,.9,.13,dark);
  box(2.72,.85,4.99,3.01,.155,1.08,wood);
  box(2.72,.907,4.99,3.06,.053,1.111,gold);
  // Axis tilted globe and bound field books.
  cyl(3.35,.995,4.99,.234,.137,dark);
  cyl(3.35,1.112,4.99,.046,.166,gold);
  ring(3.35,1.584,4.99,.46,.025,gold);
  orb(3.35,1.584,4.99,.393,.393,.393,0x3b919e);
  for(let j=0;j<5;j++)ring(3.35,1.584,4.99,.397,.007,glint).rotation.set(.32,j*.628,.14);
  for(let i=0;i<16;i++){
    const a=2.4*i,b=1.48*Math.sin(4*i);
    orb(3.35+.338*Math.sin(a)*Math.cos(b),1.584+.338*Math.sin(b),4.99+.338*Math.cos(a)*Math.cos(b),.116,.106,.119,0x8dac55);
  }
  for(let i=0;i<4;i++){
    const a=i*.41;
    box(2,1.011+.106*i,4.99,.6,.095,.47,[wood,teal,copper,dark][i]).rotation.y=a;
    box(2,1.011+.106*i,4.99,.615,.055,.46,paint).rotation.y=a;
  }
  plant(4.04,.94,4.95,.48,true);
  ao(2.7,4.98,4.65,2.11);
  // Balcony, planters and a coin-operated field telescope.
  for(const s of [-1,1]){
    for(let x=5;x<13.2;x+=2)box(x,.48,4.87*s,.157,.96,.157,teal);
    for(const y of [.26,.89])box(9,y,4.87*s,8.19,.088,.17,y>.8?wood:gold);
    for(let i=0;i<3;i++)plant(6+i*2.24,0,4.18*s,.79+i*.13,true);
  }
  for(let z=-4.87;z<5;z+=1.948)box(12.9,.48,z,.157,.96,.157,panel);
  for(const y of [.26,.89])box(12.9,y,0,.15,.088,9.91,y>.8?wood:gold);
  const joint=V(11.23,1.53,-1.76), aim=V(.89,.34,-.26).normalize();
  for(let i=0;i<3;i++)bar(joint,V(joint.x+.65*Math.cos(i*tau/3),0,joint.z+.65*Math.sin(i*tau/3)),.056,wood);
  for(const [a,b,r,c] of [[-.69,-.4,.077,black],[-.42,.09,.128,gold],[0,.83,.157,panel],[.79,.94,.19,gold],[.941,.96,.155,black],[-.46,-.38,.149,copper],[.4,.47,.169,gold]]){
    bar(joint.clone().addScaledVector(aim,a),joint.clone().addScaledVector(aim,b),r,c);
  }
  // Give the frustum culler separate bounds for the two wings. Mixing all
  // three spaces would transform every bench and shelf with our back turned.
  const east=new T.Group(),south=new T.Group();
  for(const m of [...fixed.children]) {
    if(m===west)continue;
    if(m.position.x>5.25)east.add(m);
    else if(m.position.z>3.8)south.add(m);
  }
  west.removeFromParent();
  for(const wing of [east,south,west]){scene.add(wing);batch(wing);}
  batch(fixed);
}
