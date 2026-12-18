import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location={search:'?dawn=1&v=1221'};
const [colour,{fieldRays,fieldBlades},{FLOWER_DRAW},{terrainPainted}]=await Promise.all([
  import('../../src/gpu/wgsl/breeze.js'),import('../../src/gpu/meadow-forms.js'),
  import('../../src/gpu/flowers.js'),import('../../src/gpu/wgsl/painted.js')
]);

test('Meadow lighting can be compared without switching off the breeze',async()=>{
  assert.equal(colour.fieldLight,true);
  for(const query of ['v=1220','v=1221&meadowlight=0']){
    globalThis.location.search='?dawn=1&'+query;
    const mobile=await import('../../src/core/mobile.js?'+query);
    assert.equal(mobile.meadowLight,false);
    assert.equal(mobile.breeze,true);
  }
  globalThis.location.search='?dawn=1&v=1221';
});

test('Airborne and near grass share the pigment and the camera no longer paints a shadow',()=>{
  const tip=colour.bladeColour.match(/let tip=([^;]+);/)[1];
  assert(colour.fieldSurface.includes('let tip='+tip+';'));
  assert(!colour.fieldSurface.includes('F.flora[7]'));
  assert.equal(colour.fieldSurface.match(/textureSample/g).length,1);
  for(const fast of [true,false])for(const texture of [true,false]){
    const land=terrainPainted(texture,fast);
    assert.equal(land.includes('let localRelief='),true);
    assert(!land.includes('undefined'));
    assert(land.includes('headLean*headH'));
    if(fast) assert(land.includes(colour.fieldSurface));
  }
  const body=FLOWER_DRAW.slice(FLOWER_DRAW.indexOf('@vertex fn vs'));
  assert(body.includes('@fragment fn fs'));
  assert.doesNotMatch(body.replace(/\/\/.*$/gm,''),/\bdiscard\b|textureSample|textureLoad/);
});

function mesh(){
  return {v:[],faces:[],vert(...p){this.v.push(p);return this.v.length-1;},tri(...f){this.faces.push(f);}};
}

test('Folded rays keep the same tear order, connected faces and mesh budget',()=>{
  for(const sunflower of [false,true])for(const detail of [0,1,2]){
    const m=mesh();
    fieldRays(m,sunflower,detail);
    const n=(sunflower ? [19,10,6] : [15,8,5])[detail];
    assert.equal(m.faces.length,n*(detail ? 1 : 3));
    const rays=new Map();
    for(const face of m.faces){
      const [a,b,c]=face.map(i=>m.v[i]);
      assert.equal(a[7],b[7]);assert.equal(a[7],c[7]);
      const area=(b[3]-a[3])*(c[5]-a[5])-(c[3]-a[3])*(b[5]-a[5]);
      assert(Math.abs(area)>1e-6);
      const previous=rays.get(a[7]);
      if(previous) assert.equal(face.filter(i=>previous.has(i)).length,2);
      rays.set(a[7],new Set(face));
    }
    assert.equal(rays.size,n);
  }
});

test('Bent blades share their tip and root positions across the three meshes',()=>{
  const levels=[0,1,2].map(detail=>{
    const m=mesh();
    fieldBlades(m,detail,true);
    assert.equal(m.faces.length,[35,16,6][detail]);
    return m.v.filter(p=>p[8]<6 && (p[9]===0 || p[9]===1));
  });
  for(let id=0;id<6;id++){
    const points=levels.map(v=>v.filter(p=>p[8]===id));
    for(const [a,b,tip] of points){
      const [l,r,t]=points[0];
      assert.deepEqual(tip,t);
      for(const i of [0,2]) assert(Math.abs(a[i]+b[i]-l[i]-r[i])<1e-8);
    }
  }
});
