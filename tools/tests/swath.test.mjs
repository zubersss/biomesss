import assert from 'node:assert/strict';
globalThis.location = { search: '?dawn=1' };
const [{swath},{fieldSpray},{Flowers,FLOWER_DRAW},s,{terrainPainted}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/meadow-forms.js'),
  import('../../src/gpu/flowers.js'),import('../../src/gpu/wgsl/sim.js'),import('../../src/gpu/wgsl/painted.js')
]);
assert(swath);
for(const query of ['', '?dawn=1&swath=0', '?fields=0&dawn=1', '?dawn=1&meadow=0']) {
  globalThis.location.search=query;
  assert.equal((await import('../../src/core/mobile.js'+query+'#old')).swath,false);
}

for(const outer of [false,true]) {
  let last;
  for(let level=0; level<3; level++) {
    const mesh={v:[],idx:[],vert(...p){this.v.push(p);return this.v.length-1},tri(...i){this.idx.push(...i)}};
    fieldSpray(mesh,level,outer);
    assert(mesh.v.every(v=>v.length===10 && v.every(Number.isFinite)));
    if(last)assert.deepEqual(last.slice(0,mesh.v.length),mesh.v,'Cheaper meshes retain the same stems');
    for(let i=0;i<mesh.idx.length;i+=3) {
      const [a,b,c]=mesh.idx.slice(i,i+3).map(j=>mesh.v[j]);
      assert(c[1]>.3 && a[1]===0 && b[1]===0);
      assert(Math.hypot(a[0]-b[0],a[2]-b[2]) < (outer ? .17 : .08));
      assert(a[8]===b[8] && b[8]===c[8]);
    }
    last=mesh.v;
  }
}
const sim={flora:new Float32Array(4),flora2:new Float32Array(4),flora3:new Float32Array(4),flora4:new Float32Array(16),farOn:[]};
const plants=new Flowers({sim});
plants.map={solidAt:()=>0,bloom:true,tall:true,bloomKind:true};
plants.pipeline=true;
plants._kinds=()=>31;
plants._key=new Float64Array(2000);plants._tmp=new Int32Array(4000);
for(const key of ['list','list2','list3'])plants[key]=new Int32Array(4000);
plants.listF=[new Int32Array(4000),new Int32Array(4000)];
const planes=new Float32Array(16);
const look={dx:1,dz:0};
let last;
for (let i=0;i<120;i++) {
  plants.prepare({x:270+i*.15,y:2,z:312},look,planes,.36);
  const centres=[plants.mid[0],plants.mid2[0],plants.mid3[0],plants.midF[0][0],plants.midF[1][0]];
  if(last)for(const [j,size] of [s.FLORA_CELL,s.GIANT_CELL,.15,.15,.15].entries()) {
    assert(Math.abs(centres[j]-last[j])<=size+1e-4,'A rim must never jump a whole tile');
  }
  for(const [a,n,b] of [[sim.flora,s.FLORA_GRID,plants.mid],[sim.flora2,s.GIANT_GRID,plants.mid2]]) {
    for(const k of [0,1])assert(Math.abs((a[k]+n/2)*a[2]-b[k])<.0001);
  }
  last=centres;
}
plants.prepare({x:280,y:200,z:312},look,planes,.36);
assert.equal(plants.farCount+plants.count+plants.count2+plants.count3,0,'No subpixel meshes overhead');
assert.equal(plants.fade+plants.fade2+plants.fade3,0);
for(const shader of [s.GRASS_NEAR,...s.GRASS_RING,s.FLOWERS_NEAR,s.GIANTS_NEAR,terrainPainted(true,true)]) {
  assert(shader.includes('let fold=sin('));
  assert.doesNotMatch(shader.replace(/\/\/.*$/gm,''),/\bdiscard\b/);
}
assert(s.GRASS_NEAR.includes('let partK='));
assert(!s.GRASS_RING[0].includes('let partK='));
assert.match(terrainPainted(true,true),/let speck=smoothstep/);
assert.match(FLOWER_DRAW,/let farBlade=/);
