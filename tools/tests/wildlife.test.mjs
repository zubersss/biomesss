import assert from 'node:assert/strict';
import shapes from '../../src/gpu/wildlife-meshes.json' with {type:'json'};

for (const [name,triangles] of [['cup',12]]) {
  const {vertices,faces}=shapes[name];
  assert.equal(vertices.length%3,0);
  assert.ok(vertices.every(v=>Number.isInteger(v)&&Math.abs(v)<1500));
  assert.equal(faces.length,3*triangles);
  assert.ok(faces.every(i=>Number.isInteger(i)&&i>=0&&3*i<vertices.length));
  assert.equal(new Set(faces).size,vertices.length/3);
  for(let i=0;i<faces.length;i+=3){
    const [a,b,c]=faces.slice(i,i+3).map(v=>vertices.slice(v*3,v*3+3));
    const [x,y,z]=b.map((v,k)=>v-a[k]),[u,v,w]=c.map((v,k)=>v-a[k]);
    assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>0,name+' degenerate triangle');
  }
}
for(let i=0;i<36;i+=6)assert.equal(new Set(shapes.cup.faces.slice(i,i+6)).size,4);
assert.equal(shapes.antlers,undefined);
globalThis.location={search:'?wild=0'};
assert.equal((await import('../../src/core/mobile.js?off')).wildlife,false);
globalThis.location.search='?wild=1';
assert.equal((await import('../../src/core/mobile.js?on')).wildlife,true);
globalThis.location.search='?v=1220';
assert.equal((await import('../../src/core/mobile.js?before')).wildHerd,false);
globalThis.location.search='?v=1221&wildherd=0';
assert.equal((await import('../../src/core/mobile.js?noherds')).wildHerd,false);
globalThis.location.search='?v=1221';
const { Folk, DEER, HORSE, WOLF, GOAT, SHEEP, MONKEY }=await import('../../src/game/folk.js');
const { folkBody, folkPhaseRate }=await import('../../src/gpu/folk.js');
const p={x:1500,z:1500,yaw:1.3};
const map={meta:{id:'prairie',seed:7,start:[p.x,p.z]},size:3072,n:1024,cell:3,
  solidAt:()=>20,inside:(x,z,r=0)=>x>r && z>r && x<3072-r && z<3072-r,_bilinear:()=>0};
const folk=new Folk(map);
folk._roam(p,true);
assert.deepEqual(folk.herds.map(g=>g.kind),[DEER,HORSE,WOLF]);
assert.equal(folk.creatures.length,9);
for(const g of folk.herds){
  const reach=Math.hypot(g.x-p.x,g.z-p.z);
  const direction=(g.x-p.x)*Math.sin(p.yaw)-(g.z-p.z)*Math.cos(p.yaw);
  assert.ok(direction>reach*0.85,'opening field of view');
  assert.ok(g.kind===WOLF ? reach>90 : reach<70);
  for(const c of g.members){
    assert.equal(c.herd,g);
    assert.ok(Math.hypot(c.x-p.x,c.z-p.z)>Math.max(c.K.shy,c.K.hunter||0));
  }
}
for(let i=0;i<12;i++)folk._roam(p);
assert.equal(folk.herds.length,5);
folk.reset();
map._bilinear=()=>1;
folk._prairieHerds(p);
assert.equal(folk.herds.length,0,'avoid flooded ground');
map._bilinear=()=>0;
folk.city={on:true,near:()=>true};
folk._roam(p,true);
assert.equal(folk.herds.length,0,'stay outside the city');
for (const kind of [GOAT,SHEEP,MONKEY]){
  const b=folkBody(kind);
  assert.ok(b.height>b.middle && b.head>b.middle && b.length>b.width);
  assert.ok(folkPhaseRate(kind,3,1)>0);
}
