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
