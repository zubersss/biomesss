import * as THREE from 'three';

// A cabinet of field studies. Each wall is laid out in its own coordinates,
// with +Z toward the visitor, so the front of each engraving faces the room.
export function workshop(parent) {
  const PI = Math.PI, tau = PI * 2;
  let seed = 931;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const pick = list => list[Math.floor(random() * list.length)];
  const walnut = 0x663a2c, dark = 0x412633, oak = 0xa85934, maple = 0xd68447;
  const brass = 0xefad48, bright = 0xffda82, ivory = 0xffe3a7, teal = 0x145659;
  const books = [0x285b67, 0xb33c37, 0xb9792b, 0x60527a, 0x44846b, 0xcb5938, 0x773449];
  const leaves = [0x4e993d, 0x8db943, 0x469961, 0x1e7757, 0xb0ce59, 0x24704c];
  const materials = new Map(), cube = new THREE.BoxGeometry(), globe = new THREE.SphereGeometry(1, 8, 5);
  function add(p, child, x, y, z, yaw = 0) {
    child.position.set(x, y, z);
    child.rotation.y = yaw;
    p.add(child);
    return child;
  }
  function group(p, x, y, z, yaw) {
    return add(p, new THREE.Group(), x, y, z, yaw);
  }
  function put(p, geometry, color, x, y, z) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshLambertMaterial({color}));
    return add(p, new THREE.Mesh(geometry, materials.get(color)), x, y, z);
  }
  function box(p, x, y, z, w, h, d, color) {
    const m = put(p, cube, color, x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  function bead(p, x, y, z, w, h, d, color) {
    const m = put(p, globe, color, x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  function lathe(p, x, y, z, bottom, top, h, color, n = 10) {
    return put(p, new THREE.CylinderGeometry(top, bottom, h, n), color, x, y, z);
  }
  const up = new THREE.Vector3(0, 1, 0);
  function rod(p, a, b, r, color, n = 6) {
    const diff = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const m = lathe(p, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, r, r, diff.length(), color, n);
    m.quaternion.setFromUnitVectors(up, diff.normalize());
    return m;
  }
  function print(p, x, y, z, w, h, W, H, draw) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    draw(c.getContext('2d'));
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return add(p, new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({map})), x, y, z);
  }
  // A folded, slightly arching blade. Explicit back faces keep the foliage
  // visible from below after it is merged with the woodwork.
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([
    0,0,0, -.5,.14,.32, 0,.27,.37, .5,.14,.32, -.34,.1,.72, 0,.2,.73, .34,.1,.72, 0,0,1
  ],3));
  const tri = [0,1,2, 0,2,3, 1,4,2, 2,4,5, 2,5,3, 3,5,6, 4,7,5, 5,7,6];
  const points = blade.getAttribute('position');
  blade.setAttribute('position', new THREE.Float32BufferAttribute([...points.array,...points.array],3));
  blade.setIndex([...tri,...tri.slice().reverse().map(i=>i+8)]);
  blade.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(32),2));
  blade.computeVertexNormals();
  function leaf(p, x, y, z, angle, tilt, length, w, color = pick(leaves)) {
    const m = put(p, blade, color, x, y, z);
    m.rotation.set(-tilt, angle, random()*.5-.25, 'YXZ');
    m.scale.set(w, length, length);
  }
  function pot(p, x, y, z, r, color, tall = false) {
    const q = group(p,x,y,z);
    q.scale.set(r, r, y === 0 ? .23 : r);
    lathe(q,0,.64,0,.68,1,1.28,color);
    lathe(q,0,1.2,0,1.08,1.08,.21,color);
    lathe(q,0,1.04,0,.96,1,.08,brass);
    lathe(q,0,1.31,0,.95,.95,.03,dark);
    for (let i=0;i<16;i++) {
      const t = i/16, a = i*2.4;
      leaf(q,0,1.3,0,a,-.17+t*1.65,1.45+random()*.45+(tall?2*t:0),.62+random()*.45);
    }
    if (tall) {
      for(let i=0;i<4;i++) {
        const a=i*2.4, u=Math.cos(a)*.7, v=Math.sin(a)*.7, h=4+random()*1.9;
        rod(q,[0,1,0],[u,h,v],.045,0x39793d,5);
        leaf(q,u*.8,h*.8,v*.8,a,.38,1.25,.55);
        for(let j=0;j<5;j++) leaf(q,u,h,v,j*tau/5,.27,.66,.48,i%2?0xff8143:0xe94140);
        bead(q,u,h+.23,v,.22,.19,.22,bright);
      }
    }
  }
  function vine(p, x, y, z, len, side) {
    let last=[x,y,z-.14];
    const n=Math.ceil(len/.16);
    for(let i=0;i<=n;i++) {
      const base=[x+.09*Math.sin(i*.91)+side*.035*i, y-len*i/n,z+.04*Math.sin(i)];
      rod(p,last,base,.016,0x416339,4);
      for(let s of [-1,1]) leaf(p,...base,1.3*s+random()*.44,-.28-random()*.6,.19+random()*.22,.14+random()*.07);
      last=base;
    }
  }
  function bottle(p, x, y, z, h, color) {
    const q=group(p,x,y,z);
    q.scale.setScalar(h);
    lathe(q,0,.25,0,.23,.24,.5,color);
    lathe(q,0,.59,0,.24,.1,.18,color);
    lathe(q,0,.79,0,.1,.1,.26,color);
    lathe(q,0,.87,0,.135,.135,.08,brass);
    lathe(q,0,.95,0,.09,.11,.1,maple);
    lathe(q,0,.29,0,.241,.249,.22,ivory);
    box(q,0,.29,.246,.106,.106,.012,0x9c3432).rotation.z=.785;
    box(q,-.092,.46,.224,.041,.11,.018,0xffefc7);
  }
  function volume(p, x, y, z, w, h, color) {
    box(p,x,y+h/2,z,w,h,.32,color);
    for(const a of [.11,.86]) box(p,x,y+a*h,z+.163,w*.97,.014,.013,brass);
    box(p,x,y+h*.63,z+.164,w*.72,.035,.012,ivory);
  }
  function row(p, x, y, z, span, h) {
    while(span>.084) {
      const w=Math.min(span,.075+random()*.105);
      volume(p,x+w/2,y,z,w-.006,h*(.67+.32*random()),pick(books));
      x+=w;
      span-=w;
    }
  }
  function drawer(p, x, y, z, w, h) {
    box(p,x,y,z,w-.035,h-.03,.072,random()<.35?0x9b4b30:oak);
    box(p,x,y+.02,z+.042,.18,.085,.013,brass);
    box(p,x,y+.023,z+.05,.144,.048,.012,ivory);
    box(p,x,y-.048,z+.085,.127,.031,.085,0xc38535);
  }
  function cabinet(p,x,w,depth,n,tiers) {
    box(p,x,.46,depth/2,w,.89,depth,walnut);
    box(p,x,.09,depth/2,w+.08,.15,depth+.06,dark);
    for(let i=0;i<n;i++)for(let j=0;j<tiers;j++)
      drawer(p,x+w*((i+.5)/n-.5),.16+(j+.5)*.72/tiers,depth,w/n,.72/tiers);
    box(p,x,.915,depth/2,w+.13,.055,depth+.12,brass);
    box(p,x,.97,depth/2,w+.17,.084,depth+.17,maple);
  }
  // West wall. Two book presses flank a framed, hand-drawn field plate.
  const back=group(parent,-11.98,0,0,PI/2);
  const north=group(parent,-8.5,0,-3.98);
  const south=group(parent,-8.5,0,3.98,PI);
  for(const s of [-1,1]) {
    const x=s*2.52;
    box(back,x,1.78,.125,1.9,3.52,.25,0x331f27);
    cabinet(back,x,1.87,.73,3,2);
    for(const dx of [-.9,.9]) {
      box(back,x+dx,2.38,.39,.135,2.84,.62,walnut);
      box(back,x+dx,2.38,.71,.073,2.84,.05,maple);
      for(const y of [1.14,3.58]) box(back,x+dx,y,.705,.145,.085,.09,brass);
    }
    for(let i=0;i<4;i++) {
      const y=1.012+i*.65;
      if(i===(s===1?1:2)) {
        for(let j=-2;j<=2;j++)bottle(back,x+j*.31,y,.49,.33+random()*.26,pick([0x268979,0x44819b,0xb76328,0x99434c]));
      } else {
        row(back,x-.81,y,.453,1.615,.56);
      }
      box(back,x,y+.607,.33,1.85,.086,.655,oak);
      box(back,x,y+.61,.67,1.84,.024,.027,maple);
    }
    box(back,x,3.665,.37,2.02,.13,.75,walnut);
    box(back,x,3.74,.37,2.13,.05,.81,maple);
    pot(back,x+s*.42,3.765,.43,.158,teal);
    vine(back,x+s*.54,3.87,.8,.98,s);
    vine(back,x-s*.66,3.8,.81,1.62,-s);
  }
  cabinet(back,0,2.97,.83,5,3);
  box(back,0,2.59,.08,2.94,2.44,.15,walnut);
  box(back,0,2.59,.162,2.82,2.32,.045,brass);
  print(back,0,2.59,.188,2.75,2.25,990,810,herbarium);
  // Meridian sphere with planetary markers, equator and inclined ecliptic.
  const dial=group(back,.69,1.015,.53,-.24);
  lathe(dial,0,.045,0,.36,.29,.09,walnut,18);
  lathe(dial,0,.1,0,.3,.25,.045,brass,18);
  lathe(dial,0,.19,0,.18,.064,.15,teal);
  const orb=group(dial,0,.73,0);
  orb.rotation.z=-.38;
  for(const [r,a,b,c] of [[.492,0,0,brass],[.429,0,PI/2,bright],[.409,1.57,.02,brass],[.354,1.21,.16,0xff9045]]) {
    const m=put(orb,new THREE.TorusGeometry(r,.021,5,36),c,0,0,0);
    m.rotation.set(a,b,0);
  }
  rod(orb,[0,-.51,0],[0,.55,0],.012,brass);
  bead(orb,0,0,0,.153,.153,.153,0xff993d);
  bead(orb,0,.56,0,.047,.047,.047,bright);
  for(let i=0;i<4;i++)bead(orb,.41*Math.cos(i*1.7),0,.41*Math.sin(i*1.7),.049,.049,.049,i%2?0x5bd6c8:0xef7650);
  pot(back,-1.15,1.012,.42,.22,teal,true);
  bottle(back,-.49,1.012,.36,.54,0x38a884);
  bottle(back,-.24,1.012,.5,.33,0xac4137);
  for(let j=0;j<3;j++) {
    const pile=group(back,-.85,1.012+j*.087,.728,.16*(j-1));
    box(pile,0,.04,0,.53,.086,.27,books[2*j]);
    box(pile,0,.04,.14,.49,.046,.014,ivory);
  }

  // North window. Brass sighting tube on a survey tripod.
  cabinet(north,-.15,3.91,.76,5,2);
  const scope=group(north,.585,1.012,.531,1.3);
  for(let i=0;i<3;i++) {
    const a=tau*i/3;
    rod(scope,[.4*Math.sin(a),0,.4*Math.cos(a)],[0,.61,0],.037,oak,8);
    rod(scope,[.36*Math.sin(a),.063,.36*Math.cos(a)],[0,.2,0],.013,brass);
  }
  bead(scope,0,.64,0,.096,.104,.096,brass);
  const tube=group(scope,0,.775,0);
  tube.rotation.x=-.36;
  for(const [a,b,r,color] of [
    [-.79,-.51,.064,brass],[-.82,-.73,.09,dark],[-.55,-.2,.097,0x985723],[-.52,-.45,.111,bright],
    [-.29,.64,.135,teal],[-.32,-.245,.146,brass],[.01,.071,.143,brass],[.48,.6,.151,brass],
    [.597,.802,.173,brass],[.805,.809,.14,0x4b928e]
  ])rod(tube,[0,0,a],[0,0,b],r,color,14);
  pot(north,-1.71,1.012,.43,.196,0xca5939,true);
  row(north,-1.32,1.012,.39,.67,.38);
  bottle(north,-.57,1.012,.652,.27,0x167271);
  bottle(north,-.79,1.012,.617,.32,0x4e6285);
  pot(north,1.51,1.012,.38,.18,teal);
  pot(north,2.57,0,.59,.387,0xd1613d,true);
  for(const x of [-2.16,2.16]) {
    box(north,x,3.016,.23,.39,1.72,.22,0x923631);
    for(let j=0;j<4;j++)box(north,x+(j-1.5)*.11,3.02,.33,.067,1.75,.072,j%2?0xd15438:0xad3f2b);
    box(north,x,2.37,.34,.45,.109,.13,brass);
    vine(north,x,3.99,.52,1.36,Math.sign(x));
  }
  rod(north,[-2.65,3.94,.248],[2.65,3.94,.248],.04,brass,10);
  for(const s of [-1,1])bead(north,s*2.65,3.94,.248,.114,.114,.114,bright);

  // South map bench, archival rolls, lamp and hanging specimens.
  cabinet(south,.29,4.83,.823,7,2);
  box(south,.24,2.421,.077,4.73,2.48,.135,walnut);
  box(south,.24,2.421,.155,4.56,2.32,.053,oak);
  print(south,.24,2.421,.19,4.41,2.179,1350,668,atlas);
  box(south,.24,3.753,.303,5.19,.124,.59,oak);
  box(south,.24,3.75,.608,5.214,.055,.056,brass);
  for(const s of [-1,1]){
    vine(south,.23+s*2.08,3.84,.72,1.48,s);
    pot(south,.23+s*2.06,3.815,.34,.142,teal);
  }
  for(let j=-2;j<=2;j++){
    const x=.25+j*.37;
    box(south,x,3.989,.266,.345,.349,.438,j%2?0x966136:0x773633);
    box(south,x,3.997,.493,.182,.07,.027,ivory);
  }
  row(south,1.4,1.012,.452,.638,.49);
  pot(south,2.262,1.012,.496,.218,0x276379,true);
  for(let j=0;j<4;j++)bottle(south,-1.867+j*.235,1.012,.5,.25+random()*.26,pick([0xd47937,teal,0x764c70]));
  const lamp=group(south,.969,1.012,.57);
  lathe(lamp,0,.053,0,.252,.172,.106,teal);
  lathe(lamp,0,.129,0,.174,.082,.053,brass);
  rod(lamp,[0,.118,0],[.149,.58,0],.03,brass);
  rod(lamp,[.149,.58,0],[-.316,.94,.02],.027,brass);
  bead(lamp,.149,.58,0,.074,.074,.074,teal);
  lathe(lamp,-.316,.798,.02,.304,.093,.247,0x30936f,16);
  lathe(lamp,-.316,.675,.02,.312,.31,.027,bright,16);
  bead(lamp,-.316,.65,.02,.159,.099,.159,0xffefbf);
  for(let i=0;i<3;i++) {
    const x=-.52+i*.165;
    rod(south,[x,1.102,.282],[x+.071,1.102,.816],.091,i%2?0xffcf88:ivory,12);
    rod(south,[x+.03,1.102,.5],[x+.035,1.102,.544],.097,0x8c3032,12);
    rod(south,[x+.071,1.102,.816],[x+.072,1.102,.824],.039,walnut,10);
  }
  pot(south,-2.679,0,.551,.353,teal,true);
  const mat=print(parent,-8.322,.022,0,4.14,5.02,704,856,rug);
  mat.rotation.x=-PI/2;
}

const parchment = '#ffe0a0', ink = '#372c30', gold = '#f7c967', turquoise = '#186563';

function rect(c, x, y, w, h, fill) {
  c.fillStyle = fill;
  c.fillRect(x,y,w,h);
}
function text(c, label, x, y, size, color, style = 'bold') {
  c.fillStyle = color;
  c.textAlign = 'center';
  c.font = style+' '+size+'px Georgia, serif';
  c.fillText(label,x,y);
}
function oval(c,x,y,w,h,fill,rot=0) {
  c.beginPath();
  c.ellipse(x,y,w,h,rot,0,Math.PI*2);
  c.fillStyle=fill;
  c.fill();
}
function line(c,color,w,...points) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.strokeStyle=color;
  c.lineWidth=w;
  c.stroke();
}
function diamond(c,x,y,w,h,color) {
  c.fillStyle=color;
  c.beginPath();
  c.moveTo(x-w,y);
  c.lineTo(x,y-h);
  c.lineTo(x+w,y);
  c.lineTo(x,y+h);
  c.closePath();
  c.fill();
}
function sprig(c,x,y,angle,scale,color) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.scale(scale,scale);
  line(c,color,6,0,4,0,-224);
  for(let i=0;i<7;i++)for(const s of [-1,1]){
    const k=1.1-i*.107;
    oval(c,s*43*k,-42-i*29,52*k,13*k,color,-.58*s);
    line(c,parchment,1.8,s*16*k,-24-i*29,s*77*k,-64-i*29);
  }
  oval(c,0,-224,10,29,color);
  c.restore();
}
function blossom(c,x,y,r) {
  for(let layer=0;layer<2;layer++)for(let i=0;i<9;i++){
    const angle=i*Math.PI*2/9+layer*.26;
    const len=(.59-.2*layer)*r;
    oval(c,x+Math.cos(angle)*len,y+Math.sin(angle)*len,len*.83,len*.34,layer?'#ff8351':'#c5372b',angle);
  }
  oval(c,x,y,r*.254,r*.254,ink);
  oval(c,x,y,r*.173,r*.173,gold);
}
function herbarium(c) {
  rect(c,0,0,990,810,turquoise);
  rect(c,14,14,962,782,gold);
  rect(c,20,20,950,770,'#103939');
  text(c,'THE HERBARIUM',495,126,84,parchment);
  line(c,gold,3,60,159,930,159);
  rect(c,45,181,900,583,parchment);
  oval(c,495,452,228,228,'#dda43e');
  oval(c,495,452,221,221,'#f6bb5b');
  for(let i=0;i<64;i++){
    const a=i*Math.PI/32, r=i%4===0?255:241;
    line(c,'#9f583a',2,495+Math.cos(a)*232,452+Math.sin(a)*232,495+Math.cos(a)*r,452+Math.sin(a)*r);
  }
  text(c,'I',170,284,40,ink);
  text(c,'II',825,284,40,ink);
  sprig(c,138,546,.24,.92,turquoise);
  blossom(c,821,427,84);
  text(c,'Frond',164,605,36,ink,'italic');
  text(c,'Bloom',817,605,36,ink,'italic');
  sprig(c,493,676,-.76,1.08,turquoise);
  sprig(c,494,677,.74,1.12,'#43724b');
  line(c,'#174740',12,494,676,507,542,487,457,490,391);
  sprig(c,500,511,-.87,.76,'#276156');
  sprig(c,500,481,.93,.74,'#215847');
  blossom(c,491,369,123);
  blossom(c,626,456,47);
  blossom(c,361,454,51);
  text(c,'F L O R A    •    P R A I R I E',495,740,32,ink);
}
function atlas(c) {
  rect(c,0,0,1350,668,'#714435');
  for(let i=0;i<5;i++)rect(c,0,i*134,1350,3,'#552e24');
  function page(x,y,w,h,angle,draw) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    rect(c,6,8,w,h,ink);
    rect(c,0,0,w,h,parchment);
    draw();
    for(const u of [24,w-24]) {
      oval(c,u,19,10,10,ink);
      oval(c,u-1,17,8,8,'#b3392c');
    }
    c.restore();
  }
  page(35,56,726,570,-.032,()=>{
    rect(c,16,16,694,537,'#83bbb0');
    for(let i=1;i<8;i++)line(c,'#47857d',1.3,16+i*86,16,16+i*86,553);
    for(let j=1;j<6;j++)line(c,'#47857d',1.3,16,16+j*90,710,16+j*90);
    for(const [x,y,r] of [[204,200,111],[435,246,114],[284,414,98],[554,431,84]]){
      c.beginPath();
      for(let j=0;j<100;j++){
        const a=j*Math.PI/50;
        const d=r*(.874+.129*Math.cos(a*5+y)+.115*Math.sin(a*3+x)+.05*Math.cos(a*17));
        c.lineTo(x+d*Math.cos(a)*1.12,y+d*Math.sin(a)*.891);
      }
      c.closePath();
      c.strokeStyle='#3d5947'; c.lineWidth=8; c.stroke();
      c.strokeStyle=parchment; c.lineWidth=5; c.stroke();
      c.fillStyle=y===431?'#e0a345':'#b5bf61'; c.fill();
      for(let j=0;j<3;j++){
        const u=x-37+j*29, v=y-12+j%2*11;
        line(c,ink,4,u-17,v,u,v-25,u+17,v);
      }
    }
    c.setLineDash([9,8]);
    line(c,'#b9422f',5,204,241,280,318,443,302,512,342,551,464);
    c.setLineDash([]);
    rect(c,49,29,429,64,parchment);
    text(c,'The Four Lands',263,76,50,ink);
    text(c,'Prairie',206,232,33,ink,'italic');
    text(c,'Jungle',433,276,32,ink,'italic');
    text(c,'Snow',284,444,32,ink,'italic');
    text(c,'Dunes',551,456,32,ink,'italic');
    text(c,'N',618,64,28,ink);
    diamond(c,618,133,13,59,ink);
    diamond(c,618,133,49,9,ink);
    diamond(c,618,133,22,22,'#cd4a30');
    diamond(c,618,133,14,14,parchment);
  });
  page(811,24,510,322,.033,()=>{
    text(c,'The survey glass',255,64,39,ink,'italic');
    line(c,ink,6,226,155,154,267,226,244,304,267,226,155,226,259);
    c.save();
    c.translate(226,155);
    c.rotate(-.296);
    rect(c,-124,-12,113,24,ink);
    rect(c,-113,-7,96,14,gold);
    rect(c,-42,-24,214,48,ink);
    rect(c,-36,-19,204,38,'#c88236');
    for(const x of [-25,37,147])rect(c,x,-24,12,48,ink);
    oval(c,171,0,9,24,ink);
    oval(c,171,0,6,19,'#67ab9e');
    c.restore();
    line(c,ink,2,362,119,405,158,472,158);
    text(c,'Lens',425,191,27,ink,'italic');
    line(c,ink,2,126,198,71,221,32,221);
    text(c,'Eye',67,252,25,ink,'italic');
  });
  page(812,394,208,247,-.062,()=>{
    sprig(c,68,192,.374,.61,turquoise);
    text(c,'Fern',104,224,30,ink,'italic');
  });
  page(1053,380,243,248,.046,()=>{
    blossom(c,121,111,78);
    text(c,'Sun star',121,223,29,ink,'italic');
  });
}
function rug(c) {
  for(const [a,col] of [[0,'#693129'],[12,'#ca5739'],[28,'#e39349'],[34,'#822f30'],[80,'#394846'],[87,'#e49b4b'],[94,'#155054']])
    rect(c,a,a,704-2*a,856-2*a,col);
  for(const x of [57,647])for(let y=58;y<840;y+=46)diamond(c,x,y,16,19,parchment);
  for(const y of [57,799])for(let x=101;x<644;x+=46)diamond(c,x,y,18,14,gold);
  for(let i=0;i<5;i++){
    const w=246-i*32;
    diamond(c,352,428,w,w*1.24,[gold,'#be4538','#e87938','#be4538','#153d41'][i]);
  }
  for(const s of [-1,1])for(const t of [-1,1]){
    sprig(c,352+220*s,428+275*t,-s*.54+(t<0?Math.PI:0),.69,'#df9d57');
  }
  blossom(c,352,428,79);
  for(let y=1;y<856;y+=4)rect(c,0,y,704,2,'rgba(52,22,10,.09)');
}
