// Seedcaster view model. Local +Z points toward the player. Distances are in
// camera space so the hand stays clear of terrain during flight and landing.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const pi = Math.PI, turn = 2 * pi;
const ink = 0x102737, gasket = 0x193f4b, petrol = 0x156775, lagoon = 0x249b98;
const jade = 0x8ae2c6, cream = 0xfff1c7, gold = 0xe4a13d, honey = 0xffcd6a;
const copper = 0xa95b2c, white = 0xfffdef;
const v = (x,y,z) => new THREE.Vector3(x,y,z);

// Geometry is authored in little pieces but drawn once per finish per moving
// part. Keep vertex indices, discard unused UVs and bake each local transform.
function makeBatch(parent, materials) {
  const groups = new Map();
  function put(geo, color, finish = 'paint') {
    geo.deleteAttribute('uv');
    const n = geo.attributes.position.count;
    if (!geo.index) geo.setIndex(Array.from({length:n}, (_,i) => i));
    const colors = new Float32Array(3 * n), tint = new THREE.Color(color);
    for (let i = 0; i < n; ++i) tint.toArray(colors, 3*i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!groups.has(finish)) groups.set(finish, []);
    groups.get(finish).push(geo);
  }
  function bake() {
    for (const [key, pieces] of groups) {
      const geo = mergeGeometries(pieces, false);
      parent.add(new THREE.Mesh(geo, materials[key]));
      for (const piece of pieces) piece.dispose();
    }
    groups.clear();
  }
  return { put, bake };
}

export function createDevice() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 2, .08, 8);
  const body = new THREE.Group();
  scene.add(body);
  scene.add(new THREE.HemisphereLight(0xe3faff, 0xceacc0, 1.4));
  const key = new THREE.DirectionalLight(0xfff0d3, 2.56);
  key.position.set(-4,5,3);
  const edge = new THREE.DirectionalLight(0xa2f8ff, 1.66);
  edge.position.set(3,3,-4);
  scene.add(key, edge);

  const ramp = new THREE.DataTexture(new Uint8Array([7,7,7,13,90,142,180,252]), 8,1, THREE.RedFormat);
  ramp.needsUpdate = true;
  const materials = {
    paint: new THREE.MeshToonMaterial({vertexColors:true, gradientMap:ramp}),
    brass: new THREE.MeshPhongMaterial({vertexColors:true, specular:0xffdc86, shininess:32}),
    line: new THREE.MeshBasicMaterial({vertexColors:true}),
    halo: new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false}),
    shell: new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.BackSide}),
  };
  const {put, bake} = makeBatch(body, materials);
  // Roll a beveled sheet about Z. End caps are optional for stacked collars.
  function roll(z0,z1,r,b,color,finish='paint',cap=false,outline=false,x=0,y=0,n=32) {
    b = Math.min(b, (z1-z0)*.45);
    const points = b ? [[r-b,z0],[r,z0+b],[r,z1-b],[r-b,z1]] : [[r,z0],[r,z1]];
    const g = new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)),n).rotateX(pi/2);
    if (outline) {
      const s=1+.011/r;
      put(g.clone().scale(s,s,1).translate(x,y,0),ink,'shell');
    }
    put(g.translate(x,y,0), color, finish);
    if (cap) put(new THREE.CircleGeometry(r-b,n).translate(x,y,z1),color,finish);
  }
  function band(z,r,width,color,finish='brass') {
    roll(z-width*.5,z+width*.5,r,.005,color,finish,true);
  }
  function hoop(x,y,z,r,tube,color,finish='brass',start=0,arc=turn) {
    put(new THREE.TorusGeometry(r,tube,6,32,arc).rotateZ(start).translate(x,y,z),color,finish);
  }
  function box(x,y,z,w,h,d,angle,color,finish='paint',bevel=0) {
    const g=bevel ? new RoundedBoxGeometry(w,h,d,1,bevel) : new THREE.BoxGeometry(w,h,d);
    put(g.rotateZ(angle).translate(x,y,z),color,finish);
  }
  function panel(a,r,z,w,h,d,color,finish='paint',bevel=0) {
    box(Math.cos(a)*r, Math.sin(a)*r, z,w,h,d,a-pi/2,color,finish,bevel);
  }
  function oval(p,s,color,finish='paint',angle=0,outline=0) {
    const g = new THREE.SphereGeometry(1,12,8);
    if (outline) put(g.clone().scale(...s.map(t=>t+outline)).rotateZ(angle).translate(...p),ink,'shell');
    put(g.scale(...s).rotateZ(angle).translate(...p),color,finish);
  }
  function pipe(points,r,color,finish='paint',n=12) {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>v(...p)));
    put(new THREE.TubeGeometry(curve,n,r,7,false),color,finish);
  }
  function stud(x,y,z,r,angle) {
    roll(z,z+.014,r,.004,honey,'brass',true,false,x,y,8);
    box(x,y,z+.015,r*1.32,.006,.003,angle,ink,'line');
  }

  // The front bell has a rolled lip, a luminous pressure seal and a crown
  // of ribs over the dark cooling slots.
  roll(-2.31,-1.76,.225,.027,gasket,'paint',true,true);
  roll(-2.28,-2.08,.259,.026,petrol,'paint',true,true);
  band(-2.25,.269,.041,gold);
  band(-2.16,.264,.016,honey);
  band(-2.07,.25,.036,ink,'line');
  band(-2.035,.244,.042,white,'halo');
  roll(-2,-1.73,.231,.018,copper,'brass');
  for (let i=0; i<16; ++i) {
    const a=i*turn/16;
    panel(a,.229,-1.873,.058,.013,.213,ink,'line');
    panel(a+.17,.243,-1.873,.033,.03,.217,honey,'brass');
  }
  band(-2,.259,.032,gold);
  band(-1.756,.263,.054,gold);
  roll(-1.74,-1.53,.257,.028,jade,'paint',true,true);
  band(-1.685,.26,.019,cream,'line');
  band(-1.552,.263,.032,ink,'line');

  // Split barrel and two external capillaries feeding the chamber.
  roll(-1.56,-.52,.226,.021,petrol,'paint',true,true);
  for (const a of [0.62, 2.82]) {
    panel(a,.229,-1.075,.116,.039,.947,gasket,'paint',.017);
    panel(a,.257,-1.075,.057,.018,.881,white,'halo',.008);
    for (const z of [-1.46,-1.35,-.78,-.67])
      panel(a,.256,z,.129,.043,.032,gold,'brass',.007);
  }
  band(-1.477,.238,.026,gold);
  band(-.683,.248,.036,copper);
  band(-.645,.251,.05,white,'halo');
  roll(-.618,-.035,.321,.043,cream,'paint',true,true);
  band(-.584,.319,.042,gasket,'line');
  band(-.542,.332,.042,gold);
  band(-.491,.326,.019,lagoon,'paint');
  band(-.168,.328,.013,ink,'line');
  roll(-.151,.052,.338,.031,petrol,'paint',true,true);
  band(-.123,.34,.02,jade,'paint');
  band(-.075,.344,.024,ink,'line');
  band(-.036,.345,.043,gold);
  band(.004,.341,.019,honey);
  for (let i=0; i<7; ++i) {
    const a=1.02+i*.296;
    panel(a,.320,-.325,.052,.021,.198,ink,'line',.01);
    panel(a,.33,-.315,.021,.01,.142,lagoon,'paint');
  }
  for (const a of [.59,3.22]) {
    panel(a,.321,-.354,.116,.055,.301,petrol,'paint',.026);
    panel(a,.353,-.35,.046,.017,.225,honey,'brass',.008);
  }

  // A slightly off-axis pressure dial leaves room for the purge switch.
  const gx=-.064, gy=.064;
  roll(.043,.067,.296,.01,gasket,'paint',true);
  hoop(0,0,.065,.295,.008,jade,'paint');
  roll(.064,.097,.207,.012,ink,'line',true,false,gx,gy);
  roll(.083,.123,.195,.012,honey,'brass',true,false,gx,gy);
  hoop(gx,gy,.123,.177,.012,gold);
  roll(.122,.128,.166,0,0x113446,'line',true,false,gx,gy);
  hoop(gx,gy,.13,.147,.006,jade,'line',.02*pi,.96*pi);
  hoop(gx,gy,.131,.148,.009,white,'halo',.49*pi,.51*pi);
  hoop(gx,gy,.131,.147,.007,0xff703c,'line',-.19*pi,.20*pi);
  for (let i=0; i<=18; ++i) {
    const a=pi*(1.2-1.4*i/18), major=i%3===0;
    box(gx+.121*Math.cos(a),gy+.121*Math.sin(a),.132,major ? .028 : .015,
      major ? .009 : .006,.005,a,major?cream:jade,'line');
  }
  roll(.138,.16,.028,.005,honey,'brass',true,false,gx,gy,16);
  const needle=new THREE.Group();
  needle.position.set(gx, gy, .139);
  const arrow=new THREE.Mesh(new THREE.ConeGeometry(.014,.16,5).rotateZ(-pi/2).translate(.048,0,0),
    new THREE.MeshBasicMaterial({color:0xff834a}));
  needle.add(arrow);
  body.add(needle);
  for (const a of [.24,1.24,1.91,2.58,3.32])
    stud(.274*Math.cos(a),.274*Math.sin(a),.067,.016,a+.6);
  box(.205,-.053,.076,.079,.151,.049,-.23,ink,'line',.018);
  for (let i=-1;i<=1;i++) box(.205+.009*i,-.053+.041*i,.104,.047,.019,.016,-.23,
    i===-1?copper:white,i===-1?'brass':'halo');
  // Paired cotyledons stamped into the face of the instrument.
  for (const s of [-1,1]) oval([gx+.025*s,gy-.072,.132],[.014,.035,.005],
    jade,'line',-.81*s);

  // A brass cradle leaves the levitating seed exposed. The frame opens
  // toward the player so the pip can be read even on a small screen.
  const cx=-.118, cy=.373, cz=-1.08;
  box(-.077,.212,cz,.209,.092,.43,.34,ink,'line',.027);
  box(-.083,.244,cz,.19,.053,.399,.34,lagoon,'paint',.024);
  for (const dz of [-.218,.218]) {
    pipe([[-.249,.013,cz+dz],[-.256,.145,cz+dz],[-.185,.23,cz+dz],
          [-.041,.271,cz+dz],[.123,.199,cz+dz]],.022,gold,'brass');
  }
  hoop(cx,cy,cz-.156,.198,.015,copper);
  hoop(cx,cy,cz-.143,.198,.008,honey);
  hoop(cx,cy,cz-.139,.168,.009,white,'halo',-.14*pi,1.18*pi);
  for(const s of [-1,1]) {
    const x=cx+s*.191;
    pipe([[x,cy,cz-.17],[x,cy,cz+.021],[x-.015*s,cy-.032,cz+.119],
      [x-.05*s,cy-.121,cz+.165]],.014,honey,'brass');
    stud(x,cy,cz+.028,.024,.24*s);
  }
  const heart=new THREE.Group();
  heart.position.set(cx,cy,cz);
  body.add(heart);
  const sprout=makeBatch(heart,materials);
  sprout.put(new THREE.OctahedronGeometry(.087,1).scale(.87,1.31,.87),white,'halo');
  sprout.put(new THREE.OctahedronGeometry(.096,1).scale(.87,1.31,.87),ink,'shell');
  for (let i=0;i<4;++i) {
    const a=i*pi*.5;
    sprout.put(new THREE.SphereGeometry(1,8,6).scale(.027,.105,.048)
      .rotateZ(-.79).translate(.079,-.042,0).rotateY(a),i%2?jade:lagoon);
    sprout.put(new THREE.SphereGeometry(1,6,4).scale(.008,.082,.009)
      .rotateZ(-.79).translate(.096,-.046,0).rotateY(a),honey,'brass');
    sprout.put(new THREE.OctahedronGeometry(.016).scale(.75,1.6,.75)
      .translate(.125,.065+(i%2)*.046,0).rotateY(a),white,'halo');
  }
  sprout.put(new THREE.TorusGeometry(.125,.006,5,28).rotateX(1.28).rotateZ(.32),white,'halo');
  sprout.bake();

  // Left glove with a folded cuff. The wrist and fingers follow the
  // foregrip, including the recoil about the rear of the instrument.
  const wrist=v(-.352,-.285,-1.156), axis=v(.30,.81,-.49).normalize();
  const align=new THREE.Quaternion().setFromUnitVectors(v(0,1,0),axis);
  function cuff(a,b,r0,r1,tint,finish='paint') {
    const p=wrist.clone().addScaledVector(axis,(a+b)*.5);
    const geo=new THREE.CylinderGeometry(r1,r0,b-a,18).applyQuaternion(align);
    put(geo.translate(p.x,p.y,p.z),tint,finish);
  }
  cuff(-.87,-.228,.247,.178,petrol);
  cuff(-.318,-.25,.194,.21,gasket);
  cuff(-.252,-.195,.21,.177,lagoon);
  cuff(-.197,-.171,.182,.181,ink,'line');
  cuff(-.178,-.087,.181,.172,jade);
  cuff(-.104,-.064,.178,.174,gold,'brass');
  cuff(-.066,.006,.16,.141,ink,'line');
  cuff(.006,.083,.141,.146,0x8b4633);
  oval([-.282,-.165,-1.273],[.161,.168,.219],0xa35837,'paint',-.62,.009);
  oval([-.335,-.145,-1.293],[.123,.141,.174],0xcb7841,'paint',-.43,.007);
  for(let i=0;i<3;++i) {
    const z=-1.456+i*.102;
    oval([-.239,-.121,z],[.09,.143,.065],0x773c30,'paint',-.53,.006);
  }
  // A soft leather thumb curls around the near side, with an inset knuckle.
  pipe([[-.381,-.146,-1.292],[-.358,-.077,-1.25],[-.313,.024,-1.151],
        [-.287,.06,-1.04]],.081,0x764235);
  oval([-.293,.041,-1.072],[.081,.084,.124],0xc87848,'paint',-.2,.007);
  oval([-.354,.061,-1.065],[.032,.048,.085],0x553631,'paint',-.21);
  pipe([[-.421,-.149,-1.378],[-.445,-.111,-1.302],[-.426,-.092,-1.235]],
    .009,0xf3c683,'paint',6);
  bake();

  let swayX=0,swayY=0,lastAspect=0,walk=0;
  function update(t,dt,aspect,stride=0,recoil=0,color=0x5affd7,yawDelta=0,pitchDelta=0) {
    if (aspect>0 && lastAspect!==aspect) {
      lastAspect=aspect;
      // An off-axis frustum anchors the dial across phone aspect ratios.
      camera.zoom=Math.min(1.075,aspect*.515);
      camera.setViewOffset(aspect,1,.25*(2*camera.zoom-aspect),.38*(camera.zoom-1),aspect,1);
    }
    const delta=Math.min(.07,Math.max(dt,0)), damp=Math.exp(-11*delta);
    swayX=THREE.MathUtils.clamp(swayX*damp-yawDelta*.26,-.042,.042);
    swayY=THREE.MathUtils.clamp(swayY*damp+pitchDelta*.22,-.04,.04);
    walk+=delta*(6+stride*3.5);
    body.position.set(.965+swayX+.017*Math.sin(walk)*stride,
      -.823+swayY+.008*Math.sin(t*2.3)+.018*Math.sin(walk*2)*stride,
      -2.52+.072*recoil);
    body.rotation.set(.073+.081*recoil-.26*swayY,.036-.24*swayX,
      -.019*stride*Math.cos(walk)+swayX*.52);
    heart.rotation.set(Math.sin(t*1.8)*.19, t*1.83+recoil*.47,.21*Math.cos(t*1.7));
    heart.position.y=cy+.013*Math.sin(t*3.6)+.018*recoil;
    heart.scale.setScalar(.965+.05*Math.sin(t*4.1)+.1*recoil);
    materials.halo.color.setHex(color).multiplyScalar(1.13+.15*Math.sin(t*4.1)+.7*recoil);
    needle.rotation.z=1.96+Math.sin(t*3.4)*.055-stride*.13-recoil*1.94;
  }
  update(0,0,2);
  return {scene,camera,update};
}
