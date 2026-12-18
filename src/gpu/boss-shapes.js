// Geometry is generated once when a challenger appears. The palette is
// stored as sRGB bytes. The fourth byte controls self-lighting.
import { MAX_JOINTS } from './boss-rig.js';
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

function giant(m,place){
  const fire=place==='prairie', ice=place==='snow', sun=place==='desert', moss=place==='jungle';
  const trunk=m.joint('body',0,.44,0);
  m.rock(0,.465,0,.135,.131,.107,0);
  m.rock(0,.615,0,.218,.168,.128,1);
  m.rock(0,.58,-.101,.116,.143,.036,4,.58);
  // Overlapping breastplates leave a broken seam over a luminous core.
  for(const s of sides){
    m.rock(s*.105,.657,-.086,.106,.087,.061,1);
    for(let i=0;i<3;i++){
      const y=.443+i*.053;
      m.blade([s*.016,y-.025,-.143],[s*(.12+.02*i),y+.046,-.099],.046,1+(i%2));
    }
    m.blade([0,.594,-.169],[s*.17,.683,-.154],.013,fire?4:3,fire?.68:.08);
  }
  m.blade([0,.52,-.164],[0,.665,-.164],.046,3,.16);
  m.blade([0,.548,-.183],[0,.636,-.183],.025,5,.94);
  if(sun){
    m.halo(.727,.08,.227,.009,3,.3);
    for(let i=-7;i<=7;i++){
      const t=i*.21;
      m.scale([.182*Math.sin(t),.727+.182*Math.cos(t),.08],
        [.296*Math.sin(t),.727+.296*Math.cos(t),.08],.018,3,.12);
    }
    for(const s of sides)for(let i=0;i<3;i++){
      const x=.026+i*.045;
      m.scale([s*x,.46,-.125],[s*x*1.5,.184+.033*i,-.154],.039,2+i%2);
      m.blade([s*x,.447,-.15],[s*x*1.5,.225+.033*i,-.169],.011,0);
    }
  }
  if(fire){
    for(const s of sides)for(let i=0;i<4;i++){
      const x=.076+.021*i;
      m.blade([s*x,.626+.012*i,-.153],[s*(x+.043),.639+.021*i,-.146],.005,4,.84);
    }
  }
  const head=m.joint('neck',0,.734,-.025,trunk);
  m.rock(0,.797,-.066,.102,.096,.091,0);
  m.rock(0,.832,-.074,.111,.057,.094,1);
  m.blade([0,.785,-.175],[0,.914,-.09],.034,sun?3:2);
  eyes(m,.802,-.162,.048,.033,.013);
  for(const s of sides){
    m.blade([s*.019,.793,-.145],[s*.119,.854,-.126],.026,2);
    if(sun){
      m.scale([s*.068,.863,-.137],[s*.173,.68,-.136],.049,3);
      m.scale([s*.095,.846,-.157],[s*.159,.699,-.15],.018,0);
      if(s===1)m.blade([0,.804,-.175],[0,.72,-.201],.025,3);
    }else if(moss){
      const fork=[s*.204,.891,-.032];
      m.rod([s*.062,.822,0],fork,.033,.022,1);
      m.rod(fork,[s*.25,.991,.002],.022,.004,1);
      m.rod(fork,[s*.31,.91,-.019],.017,.005,1);
      m.scale(fork,[s*.157,.982,-.039],.034,2);
      m.scale(fork,[s*.307,.954,-.052],.028,3);
      m.blade([s*.279,.904,-.027],[s*.294,.808,-.027],.009,2);
    }else{
      m.blade([s*.08,.827,-.01],[s*.185,.962,.015],.041,ice?3:2);
    }
    if(ice){
      for(let i=0;i<4;i++){
        const x=.012+i*.019;
        m.blade([s*x,.768,-.139],[s*x*1.39,.59+.032*i,-.194],.018,2+i%2,.11);
      }
      m.blade([s*.029,.844,-.06],[s*.068,1.019,.019],.035,2,.14);
    }
    if(moss)for(let k=0;k<3;k++)m.blade([s*(.045+.02*k),.764,-.128],[s*.059,.655-k*.012,-.16],.015,2);
  }
  if(fire)for(let i=-2;i<=2;i++){
    const z=.872-.009*Math.abs(i);
    m.blade([i*.029,z,-.052],[i*.036+.018,z+.128-.024*Math.abs(i),-.018],.023,4,.83,.012);
  }
  m.joint('jaw',0,.763,-.084,head);
  m.rock(0,.748,-.107,.065,.033,.052,1);
  for(const s of sides){
    const arm=m.joint('arm',s*.226,.687,0,trunk,s);
    m.rock(s*.269,.689,0,.13,.115,.135,1);
    m.rod([s*.247,.645,0],[s*.325,.49,0],.074,.06,0);
    m.rock(s*.301,.555,0,.074,.072,.072,2);
    m.blade([s*.19,.657,-.105],[s*.369,.713,-.103],.015,4,.8);
    for(let i=0;i<(moss?9:5);i++){
      const k=i/(moss?8:4),x=.194+k*.12;
      const a=[s*x,.739,.06-.13*k];
      const b=[s*(x+.04+.145*k),.909-.14*k+(ice&&s===1?.15:0),.056-.12*k];
      if(sun)m.scale([s*.207,.676-.017*i,-.12],[s*(.459-.016*i),.804-.043*i,-.081],.031,2+i%2,.11);
      else if(moss){
        m.scale(a,[s*(.403+k*.072),.816-.206*k,-.095],.05,2+i%2);
        m.blade([s*(.259+.021*i),.716,-.123],[s*(.301+.019*i),.594-.127*(i%3),-.128],.013,2);
      }else m.blade(a,b,.038,ice?3-i%2:i%2?4:1,fire&&i%2?.79:ice?.15:0,s*.016);
    }
    if(fire){
      for(let i=0;i<3;i++){
        const x=s*(.21+i*.046);
        m.joint('flare',x,.741,-.05,arm,s,i);
        m.blade([x,.74,-.06],[x+s*.055,.951-.045*i,-.033],.032,4,.69,.019);
        m.blade([x,.763,-.079],[x+s*.029,.883-.031*i,-.069],.013,5,.76,-.005);
      }
    }
    if(moss){
      for(let j=0;j<7;j++){
        const t=j*TAU/7;
        m.scale([s*.291,.712,-.126],[s*.291+.086*Math.sin(t),.712+.086*Math.cos(t),-.148],.032,3);
      }
      m.orb(s*.291,.712,-.141,.029,.029,.021,5,.54,5);
    }
    m.joint('forearm',s*.325,.496,0,arm,s);
    m.rock(s*.352,.408,-.01,.106,.123,.106,1);
    m.rock(s*.356,.368,-.02,.119,.03,.113,4,.54);
    m.rock(s*.367,.304,-.038,.133,.105,.126,0);
    for(let k=-1;k<=1;k++){
      m.rock(s*(.363+k*.065),.297,-.124,.046,.072,.049,1+(k===0?1:0),0,5);
      m.blade([s*(.363+k*.065),.279,-.171],[s*(.369+k*.065),.331,-.164],.008,4,.53);
      if(fire){
        m.blade([s*(.338+k*.057),.255,-.17],[s*(.365+k*.062),.286,-.178],.006,4,.89);
        m.blade([s*(.408+k*.06),.307,.019],[s*(.432+k*.06),.436,.019],.013,4,.75);
      }
      if(ice)m.blade([s*(.39+k*.043),.322,-.016],[s*(.536+k*.064),.62-.058*k,-.015],.045,k?2:3,.17);
      if(moss)m.blade([s*(.339+k*.058),.267,-.137],[s*(.34+k*.054),.143,-.117],.021,2);
    }
    if(sun)for(const y of [.361,.419,.461])m.rock(s*.351,y,-.01,.114,.014,.114,3,.13);
    m.rock(s*.265,.322,-.054,.05,.063,.06,2,0,5);
    const leg=m.joint('hip',s*.086,.4,0,trunk,s);
    m.rock(s*.111,.318,0,.09,.104,.092,1);
    m.joint('knee',s*.126,.234,0,leg,s);
    m.rock(s*.129,.219,-.014,.088,.068,.091,2);
    m.rod([s*.128,.18,.01],[s*.146,.072,0],.077,.091,0);
    m.rock(s*.14,.125,-.039,.071,.073,.066,1);
    m.rock(s*.148,.059,-.035,.115,.059,.144,1);
    m.blade([s*.121,.182,-.098],[s*.144,.263,-.09],.017,4,.65);
    // Unbound fragments drift about the shoulders, away from the rig.
    for(let i=0;i<3;i++){
      const x=s*(.455+.034*(i%2)), y=.53+i*.128;
      m.joint('shard',x,y,0,trunk,s,2*i+s);
      m.rock(x,y,0,.027,.033,.031,1,0,5);
      m.blade([x,y-.027,-.017],[x,y+.028,-.027],.009,4,.85);
    }
  }
}

function antlers(m,s){
  const limb=[[.06,.716,-.331],[.138,.768,-.311],[.26,.829,-.245],[.28,.915,-.176],[.251,.99,-.109]];
  for(let i=1;i<limb.length;i++){
    const a=limb[i-1],b=limb[i];
    m.rod([a[0]*s,a[1],a[2]],[b[0]*s,b[1],b[2]],.033-.0058*i,.028-.006*i,3,.06);
    const x=s*(b[0]-.043),y=b[1]+.072,z=b[2]-.058;
    if(i<4){
      m.rod([s*b[0],b[1],b[2]],[x,y,z],.014,.005,3);
      m.blade([x,y-.006,z],[x+.003,y+.037,z-.014],.009,5,.6);
      m.blade([s*b[0],b[1],b[2]],[s*(b[0]+.075),b[1]+.061,b[2]-.037],.016,2);
    }
  }
}

function beast(m,place){
  const hart=place==='prairie', wolf=place==='snow';
  const y=hart?.398:.417, headY=hart?.68:.633;
  const body=m.joint('body',0,y,0);
  m.orb(0,y+.02,0,.158,.145,.312,1);
  m.orb(0,y+.052,-.167,.177,.173,.172,hart?1:2);
  m.orb(0,y,.205,.147,.128,.142,1);
  m.loft([0,y+.005,-.185],[0,headY,-.338],.124,.119,[[0,1],[.38,1.2],[1,.71]],1);
  for(const s of sides){
    for(let i=0;i<6;i++){
      const z=-.255+.089*i;
      // The mane lies down the brisket and over each shoulder.
      m.blade([s*.084,y+.172,z],[s*(.2-i*.006),y-.033,z+.095],.058,
        hart ? 2 : wolf ? 2+i%2 : 1,0,-.024,[s,0,0]);
      if(wolf||hart){
        m.blade([s*.08,y+.135,z],[s*.154,y+.22+.029*Math.sin(i),z+.116],.035,
          hart ? 2 : 3,.08,0,[s,0,0]);
        m.blade([s*.155,y+.025,z],[s*.165,y+.104,z+.045],.018,hart?3:1,.16,0,[s,0,0]);
      }else{
        for(let k=0;k<3;k++){
          const a=[s*(.171+.017*(1-k)),y+.123-.049*k,z+.023*k];
          m.blade(a,add(a,[0,.021,.029]),.009,3,.23,0,[s,0,0]);
        }
      }
    }
    for(let i=0;i<4;i++){
      m.blade([s*(.025+i*.022),y+.163,-.299],
        [s*(.061+i*.032),y-.034+.026*i,-.343],.032,hart?2+i%2:wolf?3:2);
    }
    for(const back of [0,1]){
      const z=back?.19:-.186, hip=m.joint('hip',s*.10,y,z,body,s,back);
      m.orb(s*.115,y-.033,z,.084,.142,.105,1);
      const kneeZ=z+(back?.047:-.022);
      m.rod([s*.113,y-.044,z],[s*.116,.2,kneeZ],.064,.038,1);
      m.joint('knee',s*.116,.2,kneeZ,hip,s,back);
      m.rod([s*.116,.202,kneeZ],[s*.12,.073,z+.006],.035,hart?.018:.032,0);
      m.rod([s*.12,.106,z+.012],[s*.12,.084,z+.009],.038,.034,3,.22);
      m.rock(s*.12,.044,z-.024,hart?.038:.059,.044,hart?.061:.086,0,0,6);
      if(!hart)for(let k=-1;k<=1;k++)m.blade([s*.12+k*.028,.049,z-.063],[s*.12+k*.028,.011,z-.14],.012,3,0,0,[0,1,0]);
    }
  }
  const skull=m.joint('neck',0,headY-.046,-.306,body);
  m.orb(0,headY,-.355,.117,.11,.118,1);
  m.rock(0,headY-.04,-.452,.073,.065,hart?.109:.089,hart?1:2);
  m.rock(0,headY-.036,hart?-.552:-.529,.055,.033,.037,0);
  eyes(m,headY+.009,-.453,.062,.032,.012);
  for(const s of sides){
    m.blade([s*.061,headY+.052,-.318],[s*(hart?.208:.128),headY+(hart?.092:wolf?.208:.117),-.277],.047,0);
    m.blade([s*.073,headY+.076,-.345],[s*(hart?.193:.116),headY+(hart?.082:wolf?.17:.108),-.31],.023,3,.14);
    m.blade([s*.027,headY+.011,-.446],[s*.119,headY+.075,-.408],.021,3);
    if(hart){
      antlers(m,s);
      m.blade([s*.018,.752,-.423],[s*.083,.823,-.368],.022,2);
      m.blade([s*.067,.613,-.432],[s*.088,.582,-.443],.008,4,.58);
    }
    else{
      for(let k=0;k<4;k++)m.blade([s*.082,headY+.04-.026*k,-.398],
        [s*(.187-.009*k),headY-.038-.038*k,-.286],.032,wolf?3-k%2:2);
      m.rod([s*.049,headY-.064,-.498],[s*.054,headY-(wolf?.138:.208),-.536],.019,.003,5,.12);
      if(!wolf)m.blade([s*.052,headY+.043,-.362],[s*.087,headY+.212,-.25],.032,4,.25);
    }
  }
  m.blade([0,headY+.015,-.467],[0,headY+.112,-.385],.024,4,.83);
  m.joint('jaw',0,headY-.055,-.402,skull);
  m.rock(0,headY-.084,-.462,.057,.025,.078,0);
  let tail=body;
  const n=hart?1:wolf?4:6;
  for(let i=0;i<n;i++){
    const z=.28+.098*i, h=y+.055+(hart?.007:wolf?-.036:.04)*i;
    tail=m.joint('tail',0,h,z,tail,1,i);
    const r=hart?.046:wolf?.075-.009*i:.023;
    if(!hart&&!wolf){
      // Each end sits precisely on the next joint's pivot, including
      // when the tail curls back through a bounding turn.
      m.rod([0,h,z],[0,h+.04,z+.098],.026,.022,1);
      m.rock(0,h+.04,z+.098,r,r,r,i===n-1?3:1,0,5);
    }else m.orb(0,h,z+.043,r,r,.102,i===n-1?3:1);
    if(wolf)m.blade([0,h,z],[0,h-.105,z+.113],.046,2,0,0,[1,0,0]);
  }
}

function scorpion(m){
  const body=m.joint('body',0,.25,0);
  for(let i=0;i<5;i++){
    const z=-.283+.132*i;
    m.rock(0,.255,z,.204-.013*i,.124-.006*i,.122,1+i%2);
    m.blade([0,.329,z-.052],[0,.44-i*.01,z+.075],.046,3,.18);
    for(const s of sides)m.blade([s*.186,.261,z],[s*.204,.39,z+.087],.029,2);
  }
  eyes(m,.291,-.387,.078,.046);
  for(const s of sides){
    for(let i=0;i<4;i++){
      const z=-.184+.104*i;
      m.joint('leg',s*.126,.24,z,body,s,i);
      const a=[s*.13,.24,z],b=[s*(.366+.032*Math.sin(i)),.312,z+z*.31];
      const c=[s*(.47+.042*Math.sin(i)),.027,z+z*.93];
      m.rod(a,b,.047,.032,1);
      m.rock(...b,.044,.042,.044,3,0,5);
      m.rod(b,c,.043,.006,0);
      m.blade(b,[c[0],.002,c[2]],.025,2);
    }
    m.joint('pincer',s*.163,.27,-.273,body,s);
    m.rod([s*.16,.26,-.26],[s*.361,.21,-.414],.054,.081,1);
    m.rock(s*.365,.263,-.454,.121,.109,.146,2);
    for(const k of sides){
      const x=s*(.365+k*.069),b=[x+s*k*.042,.31+.068*k,-.644];
      m.rod([x,.263,-.482],b,.058,.041,1);
      m.blade(b,[s*(.365+k*.028),.298+.026*k,-.747],.029,3,.12,0,[0,1,0]);
      m.rod([x,.306,-.547],[b[0],.317,-.64],.011,.008,4,.7);
    }
  }
  const arch=[[.261,.251],[.347,.426],[.534,.508],[.721,.488],[.864,.353],[.892,.178],[.843,.046]];
  let parent=body;
  for(let i=1;i<arch.length;i++){
    const a=[0,...arch[i-1]],b=[0,...arch[i]];
    parent=m.joint('tail',...a,parent,0,i);
    m.rod(a,b,.086-.005*i,.066-.005*i,0);
    m.rock(...b,.077,.078,.087,1+i%2);
    m.rock(...add(a,add(b,a,-1),.38),.065,.066,.063,4,.52,6);
  }
  m.blade([0,.843,.046],[0,.582,-.044],.069,3,.3);
  m.blade([0,.812,-.013],[0,.599,-.058],.031,5,.81);
}

function astral(m,place){
  const sun=place==='desert', ice=place==='snow', bloom=place==='jungle';
  const y=ice?.567:.5,body=m.joint('body',0,y,0);
  const xy=(t,r,z)=>[Math.sin(t)*r,y+Math.cos(t)*r,z];
  m.orb(0,y,0,.196,.197,.17,0,0,11);
  m.halo(y,-.041,.191,.012,4,.83);
  // A fixed obsidian face stays trained on the player while the wheels
  // turn past it. Separate planes of light trace the eyes and crown.
  for(const s of sides){
    m.blade([s*.007,y-.055,-.17],[s*.167,y+.112,-.106],.065,1);
    m.blade([s*.026,y-.132,-.111],[s*.181,y+.009,-.092],.042,2);
    m.blade([s*.025,y-.074,-.154],[s*.139,y-.028,-.14],.008,4,.63);
    if(ice){
      m.joint('fan',s*.148,y,0,body,s);
      for(let k=0;k<5;k++){
        m.blade([s*.153,y-.042*k,-.023],[s*(.346-.053*k),.214-.047*k,.114],.046,2+k%2,.16,.055*s);
      }
      m.id=body;
    }
  }
  eyes(m,y-.008,-.188,.081,.063,.027);
  m.blade([0,y+.019,-.18],[0,y+.158,-.118],.024,3);
  m.blade([0,y+.044,-.19],[0,y+.128,-.15],.012,4,.92);
  const count=sun?12:ice?6:bloom?7:8;
  for(let k=0;k<2;k++){
    m.joint('orbit',0,y,0,body,k?1:-1,k);
    const z=k?.056:-.009;
    if(sun||k===1)m.halo(y,z,k?.32:.254,k?.005:.009,3,k?.25:.53);
    for(let i=0;i<count;i++){
      const t=(i+.5*k)*TAU/count;
      const r=(k?.352:(ice?.421:.491))*(i%2===0 ? 1 : .89);
      const end=t+(bloom?.29:sun?.02:.16)*(k?-1:1);
      const w=bloom?.117:sun?.041:ice?.066:.062;
      if(bloom){
        m.scale(xy(t,.145,z),xy(end,r,z+.08),w,k?2:3);
        m.scale(xy(t,.189,z-.036),xy(end,r*.899,z+.038),w*.68,k?1:2);
      }else{
        m.blade(xy(t,.145,z),xy(end,r,z),w,k?2:sun?3:1,k?.09:0,w*.58);
        m.blade(xy(t,.189,z-.036),xy(end,r*.969,z-.012),w*.33,k?1:2,0,w*.45);
      }
      m.blade(xy(t,.193,z-.054),xy(end,r*.88,z-.019),w*.087,4,.76,bloom?0:w*.41);
      if(!k)m.blade(xy(t+.21,.169,z+.052),xy(end+.131,r*.78,z+.079),w*.42,2,.09);
      if(ice)for(const s of sides)m.blade(xy(t,.29,z),xy(t+s*.214,.37,z),.019,4,.41);
    }
  }
  if(ice)for(let i=-3;i<=3;i++){
    m.blade([i*.032,.442,.052],[i*.061,.016+.042*Math.abs(i),.036],.036,2,.24,.025);
    m.blade([i*.032,.36,.03],[i*.06,.044+.042*Math.abs(i),.018],.008,4,.56,.019);
  }
  const belt=m.joint('orbit',0,y,0,body,1,2);
  for(let i=0;i<11;i++){
    const p=xy((i+.17)*TAU/11,.36+.09*(i%3)*.5,i%2?.08:-.096);
    m.joint('shard',...p,belt,i%2?-1:1,i);
    if(!sun)m.rock(...p,.022,.036,.026,1,0,5);
    else m.scale(add(p,[0,-.035,0]),add(p,[0,.035,0]),.018,3,.16);
    m.blade(add(p,[0,-.032,-.018]),add(p,[0,.035,-.022]),.008,4,.89);
  }
}
