// Geometry is generated once when a challenger appears. The palette is
// stored as sRGB bytes. The fourth byte controls self-lighting.
import { MAX_JOINTS } from './boss-rig.js';
import bodies from './beast-bodies.js';
const TAU=2*Math.PI;
const add=(p,q,k=1)=>[p[0]+q[0]*k,p[1]+q[1]*k,p[2]+q[2]*k];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const l=Math.sqrt(v[0]**2+v[1]**2+v[2]**2)||1;return [v[0]/l,v[1]/l,v[2]/l];};
const rgb=n=>[(n>>16)&255,(n>>8)&255,n&255];
const sides=[-1,1];
const flat=[[0,.58],[.18,1],[.68,1],[1,.61]];
const rounded=[[0,.24],[.22,.81],[.54,1],[.84,.74],[1,.24]];

class Shape {
  constructor(palette){
    this.joints=[];
    this.v=new Float32Array(4608*3*8);
    this.u=new Uint32Array(this.v.buffer);
    this.offset=0;
    this.colours=palette.map(rgb);
    this.light=this.colours[4].map(c=>(c/255)**2);
  }
  joint(type,x,y,z,parent=-1,side=0,order=0){
    if(this.joints.length>=MAX_JOINTS)throw Error('Boss joint budget exceeded');
    this.id=this.joints.length;
    this.joints.push({type,x,y,z,parent,side,order,angle:0});
    return this.id;
  }
  vertex(p,n,colour){
    const b=this.joints[this.id],v=this.v,i=this.offset;
    v[i]=p[0]-b.x;v[i+1]=p[1]-b.y;v[i+2]=p[2]-b.z;v[i+3]=this.id;
    v[i+4]=n[0];v[i+5]=n[1];v[i+6]=n[2];this.u[i+7]=colour;
    this.offset+=8;
  }
  face(a,b,c,ink,glow=0) {
    const n=unit(cross(add(b,a,-1),add(c,a,-1)));
    const colour=this.colours[ink];
    // Vertex-independent variation keeps the cut facets visible in shade.
    const k=.94+.06*n[1]+.06*n[0];
    const byte=i=>Math.min(255,Math.round(colour[i]*k));
    const packed=byte(0)|(byte(1)<<8)|(byte(2)<<16)|(Math.round(glow*255)<<24);
    this.vertex(a,n,packed);this.vertex(b,n,packed);this.vertex(c,n,packed);
  }
  // Cross sections of a carved solid, from the foot to the tip.
  loft(a,b,rx,rz,profile,ink,glow=0,n=6,twist=0){
    const axis=add(b,a,-1),dir=unit(axis);
    const x=unit(cross(dir,Math.abs(dir[2])<.9 ? [0,0,1] : [0,1,0]));
    const z=cross(dir,x);
    let prev;
    for(let j=0;j<profile.length;j++){
      const [t,r]=profile[j],p=add(a,axis,t),ring=[];
      for(let i=0;i<n;i++){
        const angle=TAU*i/n+twist*t;
        ring.push(add(add(p,x,Math.cos(angle)*r*rx),z,Math.sin(angle)*r*rz));
      }
      for(let i=0;i<n;i++){
        const k=(i+1)%n;
        if(prev){
          this.face(prev[i],prev[k],ring[i],ink,glow);
          this.face(ring[i],prev[k],ring[k],ink,glow);
        }
        if(i>0&&i<n-1){
          if(!j)this.face(ring[0],ring[k],ring[i],ink,glow);
          if(j===profile.length-1)this.face(ring[0],ring[i],ring[k],ink,glow);
        }
      }
      prev=ring;
    }
  }
  rock(x,y,z,w,h,d,ink,glow=0,n=7) {
    this.loft([x,y-h,z],[x,y+h,z],w,d,flat,ink,glow,n,.44);
  }
  orb(x,y,z,w,h,d,ink,glow=0,n=8){
    this.loft([x,y-h,z],[x,y+h,z],w,d,rounded,ink,glow,n,.15);
  }
  rod(a,b,w,end,ink,glow=0,n=5){
    this.loft(a,b,w,w,[[0,1],[1,end/w]],ink,glow,n);
  }
  // Two ridges make each blade or petal a solid with a readable side
  // profile. Skew sweeps the tip without changing where it attaches.
  blade(a,b,width,ink,glow=0,skew=0,front=[0,0,-1]){
    const d=add(b,a,-1),side=unit(cross(front,d)),ridge=unit(cross(d,side));
    const mid=add(add(a,d,.42),side,skew);
    const p=add(mid,side,width),q=add(mid,side,-width);
    const u=add(mid,ridge,.54*width),v=add(mid,ridge,-.54*width);
    this.face(a,u,p,ink,glow);this.face(a,p,v,ink,glow);
    this.face(a,v,q,ink,glow);this.face(a,q,u,ink,glow);
    this.face(b,p,u,ink,glow);this.face(b,v,p,ink,glow);
    this.face(b,q,v,ink,glow);this.face(b,u,q,ink,glow);
  }
  // Broad overlapping scales. One raised ridge catches directional light.
  scale(a,b,width,ink,glow=0){
    const d=add(b,a,-1),side=unit(cross([0,0,-1],d)),ridge=unit(cross(d,side));
    const mid=add(a,d,.55),l=add(mid,side,width),r=add(mid,side,-width);
    const end=add(a,d,.91),u=add(end,side,.62*width),v=add(end,side,-.62*width);
    const keel=add(mid,ridge,width*.39);
    const rim=[a,r,v,b,u,l];
    for(let i=0;i<6;i++){
      const next=(i+1)%6;
      this.face(keel,rim[i],rim[next],ink,glow);
      this.face(mid,rim[next],rim[i],ink,glow);
    }
  }
  halo(y,z,r,w,ink,glow,n=28) {
    let prev=[r,y,z];
    for(let i=1;i<=n;i++){
      const t=TAU*i/n,next=[Math.cos(t)*r,y+Math.sin(t)*r,z];
      this.rod(prev,next,w,w,ink,glow,4);
      prev=next;
    }
  }
  finish(){
    if(this.offset>this.v.length)throw Error('Boss triangle budget exceeded');
    return {vertices:this.v.subarray(0,this.offset),light:this.light,joints:this.joints};
  }
}

// Core, mantle, rim, ornament, elemental light, white-hot highlight.
const palettes={
  prairie:[[0x211826,0x433441,0x79524d,0xb87c45,0xff4b10,0xffdd76],
           [0x2c2527,0x7a4e35,0x425d37,0xc8924c,0xe5ae35,0xffefb1],
           [0x0d0b1b,0x21182f,0x452443,0xb33f43,0xff2009,0xffbb49]],
  desert:[[0x132733,0x355758,0xb77936,0xffce68,0xff9821,0xffedba],
          [0x261927,0x63332a,0xba5d31,0xffad48,0xff630c,0xffe58b],
          [0x1d121e,0x452437,0x924429,0xf7b643,0xff8019,0xfff4a5]],
  snow:[[0x0c253d,0x24587c,0x77b9cf,0xe2f3fd,0x3fe2ff,0xe1ffff],
        [0x152238,0x475679,0x9aafcf,0xe5f0f1,0x6bc4ff,0xfbffff],
        [0x101737,0x2d3978,0x5960b2,0x9c87f3,0x30ffd2,0xd6fffe]],
  jungle:[[0x162c2c,0x4e5232,0x529249,0xbac75c,0x6aeb85,0xffeca2],
          [0x151529,0x342741,0x286256,0xe6a044,0xff703e,0xffdfa0],
          [0x180e2a,0x392049,0x842169,0xde567f,0xff4195,0xffdeb9]]
};

function eyes(m,y,z,gap,w,tilt=.018){
  for(const s of sides){
    const socket=[s*(gap-w),y-tilt,z],tip=[s*(gap+w),y+tilt,z];
    m.blade(socket,tip,w*.69,0);
    m.blade(add(socket,[0,0,-w*.33]),add(tip,[0,0,-w*.33]),w*.41,4,.95);
    m.orb(s*gap,y,z-w*.56,w*.23,w*.22,w*.15,5,1,5);
  }
}

export function buildBoss(biome,index){
  const m=new Shape(palettes[biome][index]);
  if(index===0) giant(m,biome);
  else if(index===1) {
    if(biome==='desert') scorpion(m);
    else beast(m,biome);
  }else astral(m,biome);
  return m.finish();
}

import { greatForms } from './boss-forge.js';

// Blender exports indexed runs of up to 255 points per joint, quantized
// to 1/4096 of body height. Expand only when this guardian is summoned.
function baked(m,model){
  const {palette,joints}=model;
  m.colours=palette.map(([hex])=>rgb(parseInt(hex,16)));
  m.light=m.colours[4].map(c=>(c/255)**2);
  for(const [type,x,y,z,parent,side,order,encoded] of joints){
    m.joint(type,x,y,z,parent,side,order);
    const raw=atob(encoded);
    let at=0;
    const byte=()=>raw.charCodeAt(at++);
    const word=()=>byte()|(byte()<<8);
    const coord=()=>((word()<<16)>>16)/4096;
    while(at<raw.length){
      const np=byte(),nt=word(),points=[];
      for(let i=0;i<np;i++)points.push([coord(),coord(),coord()]);
      for(let i=0;i<nt;i++){
        const a=points[byte()],b=points[byte()],c=points[byte()],ink=byte();
        m.face(a,b,c,ink,palette[ink][1]);
      }
    }
  }
}

function giant(m,place){
  baked(m,greatForms[place]);
}

function antlers(m,s) {
  // Uneven, curved forks and budding tips grow from a single brow beam.
  const beam=[[.055,.801,-.368],[.124,.852,-.384],[.216,.891,-.324],
    [.313,.928,-.199],[.366,1.02,-.112],[.342,1.094,-.077]];
  for(let i=1;i<beam.length;i++){
    const [ax,ay,az]=beam[i-1], [x,y,z]=beam[i], p=[s*x,y,z];
    m.rod([s*ax,ay,az],p,.037-.005*i,.033-.0056*i,3,.05,6);
    const tip=[s*(x-.03),y+.052,z-.024];
    if(i===5){m.blade(p,tip,.013,5,.82);continue;}
    const fork=[s*(x-.045),y+.083,z-.053];
    m.rod(p,fork,.019,.012,3,.045);
    m.rod(fork,[s*(x-.064),y+.153,z-.048],.012,.002,5,.19);
    m.blade(fork,[s*(x-.004),y+.155,z-.085],.012,4,.70);
    m.blade(p,[s*(x+.076),y+.083,z-.066],.022,2,0,.008*s);
    if(i<4)m.blade(p,[s*(x+.077),y+.023,z-.072],.015,3,.08);
  }
}

function beast(m,place) {
  const stag=place==='prairie', wolf=place==='snow', cat=place==='jungle';
  const y=stag?.485:wolf?.442:cat?.336:.221;
  const body=m.joint('body',0,y,0);
  const [points,indices]=bodies[place];
  const v=points.map(([x,y,z])=>[x*.001,y*.001,z*.001]);
  for(let i=0;i<indices.length;i+=4){
    m.face(v[indices[i]],v[indices[i+1]],v[indices[i+2]],indices[i+3]);
  }
  if(place==='desert')return body;

  const headY=stag?.756:wolf?.576:.404, headZ=stag?-.397:wolf?-.447:-.504;
  const throat=stag?.082:wolf?.14:.123;
  const fore=stag?-.188:wolf?-.226:-.298, hind=stag?.216:wolf?.253:.294;
  m.loft([0,y+.035,fore],[0,headY,headZ+.021],throat*1.24,throat,
    [[0,1.32],[.39,1.16],[.81,.78],[1,.63]],wolf?2:1,0,9);
  for(const s of sides){
    m.id=body;
    if(stag){
      // A wreath of leaves descends over the brisket in paired sprays.
      for(let i=0;i<6;i++){
        const z=-.323+i*.061;
        m.blade([s*.062,.608,z],[s*(.172-.005*i),.367+.019*i,z+.077],.051,2,.015,-s*.019,[s,0,0]);
        m.scale([s*.092,.599,z],[s*.173,.489+.012*i,z+.014],.034,3,.12);
      }
      for(let i=0;i<5;i++){
        const x=.018+i*.016;
        m.blade([s*x,.648,-.341],[s*(.034+i*.019),.383+i*.042,-.362],.022,i%2?3:2,.03);
      }
    }else if(wolf){
      // Layered winter ruff, overhanging the broad chest. Clear the jaw.
      for(let i=0;i<9;i++){
        const z=-.343+i*.073, h=.637-.18*Math.max(0,z+.14);
        m.blade([s*.066,h,z],[s*(.215-.008*i),h-.255,z+.092],.068,2+i%2,0,-s*.026,[s,0,0]);
        m.blade([s*.105,h-.09,z],[s*.191,h-.224,z+.17],.047,1+i%2,0,.014,[s,0,0]);
        if(i<6)m.blade([s*.061,h-.07,z],[s*.106,h+.131-.014*i,z+.126],.048,3,.095,0,[s,0,0]);
      }
      for(let i=0;i<5;i++){
        m.blade([s*(.03+.024*i),.538,-.369],[s*(.04+.036*i),.237+.031*i,-.379+.02*i],.042,3);
      }
    }else{
      // The unfurling fan attaches to each shoulder. Paired blade edges
      // meet along a short spine and leave space between the outer thorns.
      for(let i=0;i<9;i++){
        const z=-.276+i*.066;
        const x=.098+.038*Math.abs(z)*3;
        for(let j=0;j<3;j++){
          const a=[s*(x+.012),y+.069-.057*j,z+.016*j];
          m.blade(a,add(a,[s*.012,.017,.041]),.01,3,.1,0,[s,0,0]);
        }
      }
      for(let j=0;j<2;j++){
        const z=-.27+j*.148;
        m.joint('quill',s*.098,.433,z,body,s,j);
        for(let i=0;i<5;i++){
          const root=[s*(.072+.019*i),.437,z+.015*i];
          const tip=[s*(.15+.089*i-.025*j),.815-.059*i-.112*j,z+.27+.024*i];
          m.blade(root,tip,.062-j*.012,2,.025,-s*.018);
          m.blade(add(root,[0,0,-.014]),add(tip,[s*.031,.058,-.009]),.019,3,.24);
          m.blade(add(tip,[0,-.035,-.016]),add(tip,[s*.035,.068,-.007]),.012,4,.84);
        }
      }
    }

    for(const back of [0,1]){
      const z=back?hind:fore, x=s*(stag?.094:wolf?.116:.137);
      const kneeY=y*(stag?.51:.54), kneeZ=z+(back?.065:-.038);
      const pawZ=z+(back?.014:-.036), pawX=x+s*.013;
      const hip=m.joint('hip',x,y,z,body,s,back);
      m.orb(x,y-.018,z,stag?.065:.091,stag?.115:.127,back?.109:.099,wolf?2:1);
      m.loft([x,y-.012,z],[x,kneeY,kneeZ],stag?.049:.073,.063,
        [[0,1.19],[.28,1.17],[.86,.56],[1,.66]],wolf?2:1,0,6);
      const knee=m.joint('knee',x,kneeY,kneeZ,hip,s,back);
      const ankle=[pawX,.076,pawZ];
      m.rod([x,kneeY+.007,kneeZ],ankle,stag?.027:.041,stag?.016:.034,wolf?3:0);
      m.rod([x,kneeY,kneeZ],add([x,kneeY,kneeZ],add(ankle,[x,kneeY,kneeZ],-1),.19),.036,.039,3,.18);
      m.joint('paw',...ankle,knee,s,back);
      if(stag){
        for(const toe of sides) m.rock(pawX+.017*toe,.039,pawZ-.014,.019,.039,.048,0,0,5);
      }else{
        m.rock(pawX,.045,pawZ-.028,.068,.046,.089,wolf?2:1);
        for(let toe=-1;toe<=1;toe++){
          const ax=pawX+toe*.035;
          m.blade([ax,.047,pawZ-.075],[ax,.012,pawZ-.147+.014*Math.abs(toe)],.016,3,.04,0,[0,1,0]);
        }
      }
    }
  }
  const skull=m.joint('neck',0,headY-.035,headZ+.049,body);
  const r=stag?.102:wolf?.137:.147, snout=stag?.21:wolf?.252:.174;
  m.orb(0,headY,headZ,r,r*.88,r,1,0,10);
  const nose=headZ-snout;
  m.loft([0,headY-.008,headZ-.057],[0,headY-.048,nose],r*.74,r*.46,
    [[0,1],[.45,.88],[.86,.59],[1,.41]],wolf?3:1,0,8);
  m.rock(0,headY-.041,nose,r*.42,r*.22,.035,0);
  eyes(m,headY+.004,headZ-r*.9,r*.54,r*.33,.014);
  for(const s of sides){
    m.id=skull;
    m.blade([s*.024,headY+.014,headZ-r*.93],[s*r*1.02,headY+.068,headZ-.026],.025,3);
    if(stag){
      antlers(m,s);
      m.scale([s*.039,.731,-.491],[s*.085,.848,-.407],.025,2);
    }else{
      for(let i=0;i<5;i++)m.blade([s*.092,headY+.066-.026*i,headZ-.044],
        [s*(.226-i*.01),headY-.021-.043*i,headZ+.096],.038,wolf?3-i%2:2);
      m.rod([s*.052,headY-.058,nose+.035],[s*.059,headY-(wolf?.139:.198),nose-.012],.02,.003,5,.11);
      if(cat)for(let i=0;i<3;i++)m.rod([s*.052,headY-.05,nose+.025],
        [s*(.219+.01*i),headY-.088+.035*i,nose-.015],.003,.001,3,.12,3);
    }
    m.joint('ear',s*r*.61,headY+.046,headZ+.024,skull,s);
    const base=[s*r*.52,headY+.033,headZ+.013];
    const tip=[s*(stag?.226:wolf?.159:.199),headY+(stag?.102:wolf?.226:.143),headZ+.12];
    m.blade(base,tip,wolf?.059:.046,0);
    m.blade(add(base,[0,0,-.021]),add(tip,[0,-.025,-.03]),.023,3,.09);
  }
  m.id=skull;
  m.blade([0,headY+.015,headZ-r],[0,headY+.127,headZ-.041],.027,4,.71);
  m.joint('jaw',0,headY-.049,headZ-.054,skull);
  m.loft([0,headY-.054,headZ-.063],[0,headY-.086,nose+.01],r*.47,.024,
    [[0,1.1],[.7,1],[1,.64]],wolf?2:0,0,6);

  let tail=body;
  const count=stag?1:wolf?4:6;
  for(let i=0;i<count;i++){
    const z=(stag?.276:wolf?.346:.402)+.098*i, h=y+.048+(wolf?-.051:.035)*i;
    tail=m.joint('tail',0,h,z,tail,0,i);
    if(cat){
      m.rod([0,h,z],[0,h+.035,z+.098],.028,.022,1);
      m.rock(0,h+.035,z+.098,.024,.026,.024,i===5?4:3,.12,5);
      if(i===5)for(const s of sides)m.blade([0,h+.035,z+.086],[s*.05,h+.129,z+.148],.032,3,.13);
    }else{
      const w=stag?.043:.057+.026*Math.sin(i);
      m.orb(0,h,z+.056,w,w,.102,i===count-1?3:1);
      if(wolf)m.blade([0,h,z],[0,h-.126,z+.114],.061,2,0,0,[1,0,0]);
    }
  }
}

function scorpion(m){
  const body=beast(m,'desert');
  for(let i=0;i<5;i++){
    const z=-.25+.122*i;
    m.rock(0,.267,z,.224-.016*i,.105-.005*i,.104,1+i%2);
    m.blade([0,.322,z-.052],[0,.439-i*.013,z+.066],.048,3,.18);
    for(const s of sides)m.blade([s*(.207-.016*i),.244,z],[s*(.249-.018*i),.378,z+.087],.032,2);
  }
  eyes(m,.296,-.368,.082,.047);
  for(const s of sides){
    for(let i=0;i<4;i++){
      const z=-.199+.12*i;
      const hip=m.joint('leg',s*.157,.226,z,body,s,i);
      const a=[s*.151,.228,z],b=[s*(.394+.052*Math.sin(i)),.329,z*1.39];
      const c=[s*(.524+.087*Math.sin(i)),.013,z*2.21];
      m.rod(a,b,.054,.031,1);
      m.rock(...b,.052,.049,.052,3,.04,5);
      m.joint('tarsus',...b,hip,s,i);
      m.rod(b,c,.044,.009,0);
      m.blade(b,[c[0],.003,c[2]],.034,2);
      m.blade(b,[b[0]+s*.06,.409,b[2]-.02],.019,3,.09);
    }
    const palm=m.joint('pincer',s*.178,.234,-.269,body,s);
    m.rod([s*.17,.24,-.26],[s*.39,.206,-.47],.069,.096,1);
    m.rock(s*.399,.233,-.483,.128,.103,.169,2);
    for(let i=0;i<4;i++)m.blade([s*.411,.264,-.376-.05*i],
      [s*.552,.324,-.425-.064*i],.027,3,.16);
    for(const k of sides){
      const base=[s*(.385+k*.067),.237,-.521];
      m.joint('claw',...base,palm,s*k);
      const hinge=[s*(.385+k*.117),.249+.054*k,-.716], tip=[s*(.385+k*.02),.239,-.822];
      m.rod(base,hinge,.068,.044,1);
      m.blade(hinge,tip,.039,3,.09,0,[0,1,0]);
      m.rod(add(base,[0,.041,0]),add(hinge,[0,.036,0]),.013,.008,4,.7);
    }
  }
  const arch=[[.224,.254],[.309,.461],[.51,.548],[.74,.514],[.911,.363],[.959,.144],[.893,-.039]];
  let parent=body;
  for(let i=1;i<arch.length;i++){
    const a=[0,...arch[i-1]],b=[0,...arch[i]];
    parent=m.joint('sting',...a,parent,0,i);
    m.rod(a,b,.09-.005*i,.066-.005*i,0);
    m.rock(...b,.079,.081,.092,1+i%2);
    m.rock(...add(a,add(b,a,-1),.38),.065,.066,.063,4,.52,6);
  }
  m.blade([0,.89,-.04],[0,.62,-.28],.091,3,.27,0,[1,0,0]);
  m.blade([0,.88,-.087],[0,.615,-.294],.044,5,.83,0,[1,0,0]);
}

// The meshes come faceted, every triangle with a normal of its own and a shade by the way it faces. Here the facets
// that were cut from one curve share their light again: at each point a corner takes the mean of the triangles round it
// that turn less than the crease from its own, so an orb is round and a blade keeps its ridge. Changes v in place.
export function soften(v,crease=.62){
  const u=new Uint32Array(v.buffer,v.byteOffset,v.length),count=v.length/8;
  const N=new Float32Array(count),at=new Map(),face=new Float32Array(count);   // N: twice the triangle's area
  for(let t=0;t<count;t+=3){
    const a=t*8,b=a+8,c=a+16;
    const x1=v[b]-v[a],y1=v[b+1]-v[a+1],z1=v[b+2]-v[a+2],x2=v[c]-v[a],y2=v[c+1]-v[a+1],z2=v[c+2]-v[a+2];
    const area=Math.hypot(y1*z2-z1*y2,z1*x2-x1*z2,x1*y2-y1*x2);
    for(let i=t;i<t+3;i++){
      N[i]=area;face[i]=.94+.06*v[a+5]+.06*v[a+4];
      const j=i*8,key=v[j+3]+','+Math.round(v[j]*4096)+','+Math.round(v[j+1]*4096)+','+Math.round(v[j+2]*4096);
      const list=at.get(key);if(list)list.push(i);else at.set(key,[i]);
    }
  }
  const out=new Float32Array(count*3);
  for(const list of at.values())for(const i of list){
    const a=i*8+4;let x=0,y=0,z=0;
    for(const k of list){
      const b=k*8+4;
      if(v[a]*v[b]+v[a+1]*v[b+1]+v[a+2]*v[b+2]<crease)continue;
      x+=v[b]*N[k];y+=v[b+1]*N[k];z+=v[b+2]*N[k];
    }
    const l=Math.hypot(x,y,z);
    if(l>1e-9){out[i*3]=x/l;out[i*3+1]=y/l;out[i*3+2]=z/l;}
    else {out[i*3]=v[a];out[i*3+1]=v[a+1];out[i*3+2]=v[a+2];}
  }
  for(let i=0;i<count;i++){
    const a=i*8,c=u[a+7],k=face[i],byte=s=>Math.min(255,Math.round((c>>>s&255)/k));
    v[a+4]=out[i*3];v[a+5]=out[i*3+1];v[a+6]=out[i*3+2];
    u[a+7]=(byte(0)|byte(8)<<8|byte(16)<<16|(c>>>24)<<24)>>>0;
  }
  return v;
}

import { astrals } from './boss-astrals.js';

function astral(m,place){
  baked(m,astrals[place]);
}
