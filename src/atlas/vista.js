import * as THREE from 'three';

// Static landscapes use baked vertex colours. The sky, flowing water and swifts
// animate independently of the station, with no depth copies or shadow maps.
const TAU = 2 * Math.PI;
const { sin, cos, sqrt, max, min, abs } = Math;
const clamp = x => min(1, max(0, x));
function randomSequence(s) {
  return () => {
    s = (Math.imul(1664525,s)+1013904223) >>> 0;
    return s/4294967296;
  };
}

function sky(parent) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(246,36,20), new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false,
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main(){
        vRay = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vRay;
      void main(){
        vec3 d = normalize(vRay);
        float sun = max(dot(d,normalize(vec3(9.,7.,-4.))),0.);
        float elev = max(0., d.y);
        vec3 sky = mix(vec3(1.,.896,.69), vec3(.12,.645,.87), smoothstep(-.065, .38,elev));
        sky = mix(sky,vec3(.018,.19,.58),smoothstep(.27,1.03,elev));
        sky = mix(sky,vec3(.38,.79,.88),smoothstep(.0,.47,-d.y));
        sky += vec3(.49,.23,.082)*pow(sun,9.);
        sky += vec3(.62,.47,.21)*pow(sun,87.);
        sky += vec3(1.,1.,.69)*smoothstep(.9984,.99895,sun);
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }
    `
  }));
  dome.name = 'Sunlit sky';
  dome.frustumCulled = false;
  // Opaque wall depth can reject the sky before expensive sun shading.
  dome.renderOrder = 999;
  parent.add(dome);
}

// Keep the memory footprint low on mobile by sharing positions and colours
// between adjacent strips. Baked colours deliberately ignore interior fog.
function brush(parent) {
  const colors = new Map();
  const rgb = value => {
    if (value.isColor) return value;
    if (!colors.has(value)) colors.set(value,new THREE.Color(value));
    return colors.get(value);
  };
  const blend = (a,b,t) => rgb(a).clone().lerp(rgb(b), clamp(t));
  let positions=[], shades=[], indices=[];
  function point(x,y,z,c) {
    const {r,g,b} = rgb(c);
    shades.push(r,g,b);
    return positions.push(x,y,z)/3-1;
  }
  function tri(a,b,c){ indices.push(a,b,c); }
  function quad(a,b,c,d){ indices.push(a,b,c,c,d,a); }
  function mesh(name,group=parent) {
    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
    const mat = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide, fog:false});
    const obj = new THREE.Mesh(geo,mat);
    obj.name = name;
    group.add(obj);
    positions=[]; shades=[]; indices=[];
    return obj;
  }
  return {blend,point,quad,tri,mesh};
}

function ridges(draw) {
  const {blend,point,quad,mesh} = draw;
  // Overlapping ridges, sunlit facets and diagonal ribbons of lingering snow.
  const profiles = [
    [172,.091,.196,0x8dbdd5,0xffefd6,0xffffef],
    [129,.022,.137,0x679ec3,0xf5edd7,0xfff9df],
    [97,-.08,.17,0x538eb1,0xe0efda,0xb7dad9],
    [69,-.25,.18,0x397d95,0xa4d8cd,0x8ec8b1],
  ];
  profiles.forEach(([d,y,amp,cPeak,cFoot,cSun],layer)=>{
    const count = 300;
    let prev;
    for(let i=0;i<=count;i++) {
      const a = TAU*i/count, p = a+layer*2.0123;
      const u = sin(p*5)+.54*sin(p*14+1.4)+.29*sin(p*33+.43)+.15*sin(p*78+1.7)+.09*sin(p*113);
      const h = d*(y+amp*u*.54), r = d*(1+.076*sin(p*8)+.02*sin(p*53));
      const tilt = sin(a+.42), lit = (.66-.29*tilt)*(.42+.25*sin(p*29+1.2)+.22*sin(p*62));
      const shade = blend(cPeak,cSun,lit*.43);
      const snow = layer<2 && h>d*(.17+.012*sin(p*52));
      const color = snow ? blend(0xb1d4e0,0xfff9db,lit*1.6) : shade;
      const drift = .042*sin(p*10)+.012*sin(p*23);
      const summit = point(r*cos(a),h,r*sin(a),color);
      const mid = point((r-1)*cos(a+drift*.32),h-d*(snow?.045:.018), (r-1)*sin(a+drift*.32),color);
      const lower = point((r-2)*cos(a+drift*.36),h-d*(snow?.047:.022), (r-2)*sin(a+drift*.36),shade);
      const base = point((r-8)*cos(a+drift),h*.35-d*.17,(r-8)*sin(a+drift),blend(shade,cFoot,.48));
      const toe = point((r-11)*cos(a),-d*(.47+.16*layer),(r-11)*sin(a),cFoot);
      if(prev){
        quad(prev[0],summit,mid,prev[1]);
        quad(prev[1],mid,lower,prev[2]);
        quad(prev[2],lower,base,prev[3]);
        quad(prev[3],base,toe,prev[4]);
      }
      prev=[summit,mid,lower,base,toe];
    }
  });
  mesh('Blue ridgelines');
}

// Cumulus banks are drawn in narrow painted strips. Each outline is the upper
// envelope of a cluster of asymmetric lobes, with a ragged grey-blue underside.
function clouds(draw,rand) {
  const {blend,point,quad,mesh} = draw;
  function bank(a,r,h,w,H,count) {
    const puffs = [];
    for(let j=0;j<count;j++){
      const x = (j+.5)/count;
      const size = (.66+.52*rand()) * (1-.96*abs(2*x-1));
      puffs.push([x,min(x,1-x,(.81+rand()*.86)/count),size]);
    }
    let prev;
    const n = count*7;
    const sun = .5+.5*cos(a+.42);
    const shadow = blend(0x91c7e3,0xffdbb8,sun*.52);
    const light = blend(0xeaf9ff,0xfff8df,sun);
    for(let i=0;i<=n;i++) {
      const u=i/n;
      let peak=0;
      for(const [x,b,s] of puffs) peak=max(peak,s*sqrt(max(0,1-((u-x)/b)**2)));
      const y=h+.027*H*sin(32*u+4*a), X=w*(u-.5);
      const x=r*cos(a)-sin(a)*X, z=r*sin(a)+cos(a)*X;
      const depth = H*peak;
      const row = [
        point(x,y+depth,z,0xfffdef),
        point(x,y+depth*.84,z,light),
        point(x,y+depth*(.27+.07*sin(u*24)+.08*sin(u*56)),z,blend(light,shadow,.25)),
        point(x,y+depth*(.22+.07*sin(u*24)+.08*sin(u*56)),z,blend(shadow,light,.38)),
        point(x,y-depth*.092,z,shadow),
      ];
      if(prev)for(let k=0;k<4;k++)quad(prev[k],row[k],row[k+1],prev[k+1]);
      prev=row;
    }
  }
  for(let i=0;i<12;i++) {
    const a=TAU*(i+.12)/12;
    bank(a,134,24+rand()*20,43+rand()*49,10+rand()*16,9);
    bank(a+.23,123,19+rand()*33,21+rand()*41,.9+rand()*3,4);
    if(i%2===0)bank(a-.52,103,54+rand()*24,31+rand()*50,8+rand()*12,6);
    bank(a+.14,49,-10-rand()*11,18+rand()*15,3+rand()*5,7);
  }
  mesh('Painted cloud banks');
}

function islands(draw,rand,falls,rotors) {
  const {blend,point,tri,quad,mesh}=draw;
  const sunflower=0xffb447, clay=0xd86645, slate=0x364a66, bark=0x69504c, chalk=0xffeed1;
  const sunAngle=-Math.atan2(4,9);
  function island(x,y,z,r,style) {
    const main=style==='mill', haveWater=main||style==='brook';
    const n=r>5?22:13, direction=Math.atan2(-z,-x);
    // Deeper colour on the land nearest the player, softened to blue in the distance.
    const mist=clamp((Math.hypot(x,z)-28)*.0068);
    const paint=c=>blend(c,0x9acddb,mist);
    const grass = paint(0xbdd454);
    function stack(X,Y,Z,rings,steps=7,angle=.18) {
      let prev;
      for(const [height,radius,c,dx=0,dz=0] of rings){
        const row=[];
        for(let i=0;i<steps;i++){
          const a=angle+i*TAU/steps;
          const shadow=.01+.33*clamp(.5-.53*cos(a-sunAngle));
          const color=paint(blend(c,0x233657,shadow));
          row.push(point(X+radius*cos(a)+dx,Y+height,Z+radius*sin(a)+dz,color));
        }
        if(prev)for(let i=0;i<steps;i++){
          const j=(i+1)%steps;
          quad(prev[i],prev[j],row[j],row[i]);
        }
        prev=row;
      }
    }
    const samples=Array.from({length:n},()=>[.92+.17*rand(),rand(),rand()]);
    let prev;
    for(const [height,radius,variance,c1,c2] of [
      [-1.52,.024,.45,0x57748f,0x7c9ca8],
      [-.89,.55,.23,0x363e63,0x9d7a73],
      [-.53,.84,.14,0x404668,0xc77d60],
      [-.14,.96,.052,0x715262,0xf1ae6b],
      [-.055,1,.042,0x5d7c44,0xc0b946],
      [.0,1,.039,0x839c43,0xe4df59],
      [.058,.52,.058,0xb4cf5a,0xddd554],
      [.096,0,0,0xbdd454,0xbdd454],
    ]){
      const row=[];
      for(let i=0;i<n;i++){
        const a=direction+TAU*i/n;
        const [scale,jitter,tint]=samples[i];
        const f=r*scale*radius;
        const lit=clamp(.45+.34*cos(a-sunAngle)+.64*(tint-.45));
        const X=x+f*cos(a)+r*height*.083;
        const Y=y+r*(height+variance*jitter);
        const Z=z+f*sin(a)+r*height*.047;
        row.push(point(X,Y,Z,paint(blend(c1,c2,lit))));
      }
      if(prev)for(let i=0;i<n;i++){
        const j=(i+1)%n;
        quad(prev[i],prev[j],row[j],row[i]);
      }
      prev=row;
    }
    // Narrow split columns, hanging vines and fragments breaking off the cliff.
    for(let i=0;i<n;i++){
      const a=direction+TAU*i/n;
      if(haveWater && (i===0||i===1||i===n-1))continue;
      const X=x+cos(a)*r*samples[i][0], Z=z+sin(a)*r*samples[i][0];
      if(rand()<.79) {
        const h=(.22+.42*rand())*r;
        stack(X,-.085*r+y,Z,[[-h,.006*r,0x495a79],[-h*.61,.066*r,0x57556d],[-h*.19,.121*r,0x986c5a],[0,.112*r,0x41823a],[.104*r,.004*r,0xaaca41]],4);
      }
      for(let j=0;j<3;j++) {
        const u=(j-1)*.025*r, h=(.12+rand()*.51)*r;
        const p=X+cos(a)*r*.045-sin(a)*u,q=Z+sin(a)*r*.045+cos(a)*u;
        tri(point(p,y+r*.013,q,grass),point(p+sin(a)*.033*r,y,q-cos(a)*.033*r,grass),
          point(p+u,y-h,q+u,paint(0x376e5f)));
      }
    }

    function tree(X,Y,Z,h,round) {
      stack(X,Y,Z,[[0,h*.051,bark],[h*.7,.017*h,bark,h*.11]],4);
      if(round){
        const amber=rand()>.53;
        const top=amber?0xffcc43:0xb8d731, shade=amber?0xec5b31:0x18814a;
        for(let j=0;j<3;j++){
          const scale=h*(j===0?.37:.27), dy=h*(j===0?.72:.60);
          const dx=j===0?.10:(j===1?-.16:.30);
          stack(X+h*dx,Y+dy,Z+h*sin(j*4)*.075,
            [[-scale*.73,scale*.19,0x226765],[-scale*.27,scale,shade],[scale*.53,scale*.83,top],[scale*.88,0,top]],6,j);
        }
      }else{
        const bright=rand()>.58;
        const light=bright?0x8aba39:0x4ca477, shadow=bright?0x25765a:0x1e5962;
        for(let j=0;j<3;j++){
          const width=h*(.23-.039*j);
          stack(X,Y+h*(.21+.19*j),Z,
            [[0,width*.42,0x16485a],[width*.19,width,shadow],[h*.49,0,light,h*.043]],5,j);
        }
      }
    }
    const count=main?26:r>5?23:7;
    for(let i=0;i<count;i++) {
      const a=direction+.43+rand()*(TAU-.86), rad=r*(.46+rand()*.45);
      const h=r*(.16+rand()*.46);
      tree(x+cos(a)*rad,y+.025*r,z+sin(a)*rad,h,rand()>.56);
    }
    if(haveWater) {
      // Chunks of moss along the rim and tiny sunlit scree scatter.
      for(let i=0;i<38;i++){
        const a=direction+.19+rand()*(TAU-.38),s=r*(.035+rand()*.083);
        const rad=r*(.57+.46*rand());
        const X=x+cos(a)*rad,Z=z+sin(a)*rad;
        const Y=y+r*(.07-.031*rad/r);
        const rock=rand()>.68;
        stack(X,Y,Z,[[-s*.4,0,0x374465],[0,s,rock?0x756054:0x427634],[s*.59,s*.76,rock?0xd89264:0x7daf32],[s,.12*s,rock?0xffc684:0xc5df32]],4,a);
      }
      for(let i=0;i<11;i++){
        const a=direction+rand()*TAU,s=r*(.02+rand()*.056);
        const rad=r*(.54+.72*rand());
        const X=x+cos(a)*rad,Z=z+sin(a)*rad;
        const Y=y-r*(.49+rand()*.76);
        stack(X,Y,Z,[[-1.6*s,0,0x374465],[0,s,0x57556d],[.44*s,.7*s,0x876269],[1.1*s,0,0xc7896e]],4,a);
      }
    }
    if(main){
      const h=r*.82;
      const Y=y+r*.076;
      stack(x,Y,z,[[0,h*.29,0xb68b73],[h*.16,h*.24,0xffefb5],[h*.73,h*.19,chalk],
        [h*.78,h*.225,slate],[h*.84,h*.21,clay],[h*1.08,.027*h,0xfa9459],[h*1.23,0,slate]],10);
      stack(x,Y,z,[[h*.34,h*.248,slate],[h*.388,h*.257,clay],[h*.40,h*.21,chalk]],10);
      for(let j=0;j<7;j++){
        const a=direction+j*TAU/7;
        stack(x+.214*h*cos(a),Y+h*.49,z+.214*h*sin(a),[[0,h*.039,0x373d57],[h*.13,h*.031,0x427984]],4);
      }
      const axis=direction+.18;
      rotors.push({x:x+.32*h*cos(axis),y:Y+.73*h,z:z+.32*h*sin(axis),h,axis});
      // A small cluster of red roofs below the mill.
      for(let j=-1;j<=1;j++){
        const a=direction+j*.4;
        const X=x+cos(a)*r*.46,Z=z+sin(a)*r*.46;
        const s=h*(j===0?.19:.14);
        stack(X,Y-.025*r,Z,[[0,s,chalk],[s*1.1,s,chalk],[s*1.15,s*1.33,0xc04238],[s*2,0,sunflower]],4,a+.785);
        stack(X+.69*s*cos(a),Y-.025*r,Z+.69*s*sin(a),[[0,s*.23,slate],[s*.71,s*.2,bark]],4,a);
        for(const side of [-1,1]){
          const Xw=X+.71*s*cos(a)-side*.44*s*sin(a), Zw=Z+.71*s*sin(a)+side*.44*s*cos(a);
          stack(Xw,Y+s*.23,Zw,[[0,s*.114,0x475862],[s*.25,s*.114,0x1a645e]],4,a);
        }
      }
    }
    if(haveWater){
      const dx=cos(direction), dz=sin(direction);
      const length=1.16*r, width=r*.095;
      if(!main){
        const pond=point(x,y+.139*r,z,0x4acce7);
        for(let i=0;i<15;i++){
          const v=a=>point(x+.20*r*cos(a),y+.139*r,z+.184*r*sin(a),0x8fe6ee);
          tri(pond,v(i*TAU/15),v((i+1)*TAU/15));
        }
      }
      let last;
      for(let j=0;j<=9;j++){
        const u=j/9;
        const X=x+length*dx*u, Z=z+length*dz*u;
        const Y=y+r*(.139-.093*u);
        const row=[];
        for(let k=-2;k<=2;k++){
          const du=(k*.5+.27*sin(u*TAU))*width;
          row.push(point(X-dz*du,Y,Z+dx*du,abs(k)===2?0xebffff:0x44d8e9));
        }
        if(last)for(let i=0;i<4;i++)quad(last[i],last[i+1],row[i+1],row[i]);
        last=row;
      }
      falls.push({x:x+length*dx,y:y+.046*r,z:z+length*dz,dx,dz,width,r});
    }
  }

  // Hilltops alternate above and below eye level to preserve an open horizon.
  island(45,-2.7,-13,9.4,'mill');
  island(32,-5.1,12,6.5,'brook');
  island(61,10,21,4.3);
  island(28,7.3,-26,3.1);
  island(7,-4.3,-26,5.3,'brook');
  island(-13,-1.4,-43,8.5,'mill');
  island(-29,5,-17,3);
  island(-39,-5,5,7.1,'brook');
  island(-23,4,28,4.3);
  island(-3,-4.4,32,7.7,'mill');
  island(13,8,48,4.8);
  island(26,-3.8,33,3.3);
  mesh('Sky orchards');
}

function windmills(draw,rotors) {
  const {point,quad,tri,mesh}=draw;
  return rotors.map(({x,y,z,h,axis})=>{
    for(let i=0;i<4;i++){
      const a=i*TAU/4;
      const put=(s,t,d,color)=>point(h*(s*cos(a)-t*sin(a)),h*(s*sin(a)+t*cos(a)),h*d,color);
      const wood=0x5c3942;
      quad(put(0,.015,.01,wood),put(.68,.019,.01,wood),put(.68,-.018,.01,wood),put(0,-.016,.01,wood));
      for(let j=0;j<5;j++){
        const l=.17+.103*j, r=l+.093, c=j===4?0xe46b45:0xffedbc;
        quad(put(l,.016,0,c),put(r,.016,0,c),put(r,.142,-.033,c), put(l,.142,-.033,0xffd77d));
      }
      tri(put(.068,0,.02,0xc56a3c),put(0,.068,.02,0xc56a3c),put(0,0,.078,0xffc361));
    }
    const fan=mesh('Windmill sails');
    fan.position.set(x,y,z);
    fan.rotation.set(0,Math.PI/2-axis,0,'YXZ');
    return fan;
  });
}

function curtains(parent,falls,clock) {
  const pos=[], uv=[], indices=[];
  for(const {x,y,z,r,width,dx,dz} of falls){
    for(let i=0;i<=10;i++){
      const t=i/10;
      const u=r*t*.56;
      const depth=r*3.9*t*t;
      for(const side of [-1,1]){
        const w=side*(1+t*t*.67)*width;
        pos.push(x+dx*u-dz*w,y-depth,z+dz*u+dx*w);
        uv.push(side,t*t);
      }
      const k=pos.length/3-2;
      if(i) indices.push(k-2,k-1,k,k+1,k,k-1);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const mat=new THREE.ShaderMaterial({
    side:THREE.DoubleSide, transparent:true,depthWrite:false,forceSinglePass:true,
    uniforms:{clock},
    vertexShader: /* glsl */ `
      varying vec2 stream;
      void main() {
        stream=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float clock;
      varying vec2 stream;
      void main(){
        float x=stream.x, y=stream.y;
        float flow=y*.84-clock*.29;
        float line=sin(7.*x+flow*7.)*.3+sin(18.*x+flow*11.)*.34+sin(33.*x+sin(flow*27.))*.23;
        float foam=smoothstep(.22,.44,line)+smoothstep(.28,.91,abs(x))+.7*(1.-smoothstep(.0,.04,y));
        vec3 water=mix(vec3(.165,.82,.89),vec3(.98,1.,1.),min(1.,foam));
        float alpha=(1.-smoothstep(.12,.95,y))*(.82+line*.28);
        alpha*=1.-smoothstep(.72,1.0,abs(x)+.06*line);
        gl_FragColor=vec4(water,alpha);
        #include <colorspace_fragment>
      }
    `
  });
  const fallsMesh=new THREE.Mesh(geo,mat);
  fallsMesh.name='Cloudfall';
  parent.add(fallsMesh);
}

function swifts(parent,rand,clock) {
  const pos=[], flocks=[],idx=[];
  for(let i=0;i<24;i++) {
    const group=Math.floor(i/6), k=i%6;
    const id=[group*TAU/4+.052*k, 19+rand()*3+k*.47, 3+group*1.59+k*.27, rand()*TAU];
    for(const side of [-1,1]){
      const n=pos.length/3;
      pos.push(0,0,-.21, 0,.04,.14, .29*side,.12,.06, .58*side,.028,-.10);
      for(let j=0;j<4;j++)flocks.push(...id);
      idx.push(n,n+1,n+2,n+2,n+3,n);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('path',new THREE.Float32BufferAttribute(flocks,4));
  const mat=new THREE.ShaderMaterial({
    side:THREE.DoubleSide, uniforms:{clock},
    vertexShader: /* glsl */ `
      uniform float clock;
      attribute vec4 path;
      void main() {
        float a=path.x+clock*.107;
        float flap=sin(clock*6.9+path.w)*smoothstep(-.4,.3,sin(clock*.84+path.x*3.));
        float r=path.y+.66*cos(clock*.64+path.w)+position.x;
        float y=path.z+position.y+abs(position.x)*flap*.57+.56*sin(4.*a);
        vec3 p=vec3(cos(a)*r-position.z*sin(a),y,sin(a)*r+position.z*cos(a));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      void main(){
        gl_FragColor=vec4(.043,.092,.142,1.);
        #include <colorspace_fragment>
      }
    `
  });
  const flock=new THREE.Mesh(geo,mat);
  flock.frustumCulled=false;
  flock.name='Swifts';
  parent.add(flock);
}

export function vista(parent) {
  const clock={value:0}, rand=randomSequence(27802), draw=brush(parent);
  const falls=[], rotors=[];
  sky(parent);
  ridges(draw);
  clouds(draw,rand);
  islands(draw,rand,falls,rotors);
  const sails=windmills(draw,rotors);
  curtains(parent,falls,clock);
  swifts(parent,rand,clock);
  return t=>{
    clock.value=t;
    for(let i=0;i<sails.length;i++)sails[i].rotation.z=t*(.51+.074*i)+i+.2;
  };
}
