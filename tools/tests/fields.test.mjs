import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1'};
const [{fields},{mapWorker},prairie,{view,HOME},{buildView},shapes,w,{FLOWER_DRAW},{terrainPainted}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/world/map.js'),
  import('../../src/world/places/prairie.js'),import('../../src/world/region.js'),import('../../src/world/build.js'),
  import('../../src/gpu/meadow-forms.js'),import('../../src/gpu/wgsl/sim.js'),import('../../src/gpu/flowers.js'),
  import('../../src/gpu/wgsl/painted.js')
]);
assert.equal(fields,true);
globalThis.Worker=class { constructor(url){this.url=url;} };
globalThis.__WORKERS__={mapgen:'mapgen.js'};
assert.equal(mapWorker().url.search,'?fields=1');
for(const [query,expect] of [['',false],['?fields=1',true],['?fields=1&meadow=0',false],['?dawn=1&fields=0',false]]) {
  globalThis.location.search=query;
  assert.equal((await import('../../src/core/mobile.js'+query+'#flag')).fields,expect);
}
const make=()=>({v:[],idx:[],vert(...p){this.v.push(p);return this.v.length-1},tri(...t){this.idx.push(...t);}});
for(let detail=0;detail<3;detail++){
  const m=shapes.fieldBlades(make(),detail);
  assert.equal(m.idx.length/3,[42,18,4][detail]);
  assert(m.v.every(v=>v.length===10 && v.every(Number.isFinite)));
  const tips=m.v.filter(v=>v[9]===1 && v[4]===0);
  assert.equal(tips.length,[18,10,4][detail]);
  assert(new Set(tips.map(v=>v[1])).size>=4);
  for(let i=0;i<m.idx.length;i+=3) {
    const face=m.idx.slice(i,i+3).map(index=>m.v[index]);
    assert.equal(new Set(face.map(v=>v[8])).size,1,'One bend phase per blade');
  }
  for(const sunflower of [false,true]) {
    const head=make();
    shapes.fieldRays(head,sunflower,detail);
    shapes.fieldCup(head,0,0,1,2);
    for(let i=0;i<head.idx.length;i+=3){
      const face=head.idx.slice(i,i+3).map(index=>head.v[index]);
      assert.equal(new Set(face.map(v=>v[7])).size,1,'Tear each petal as a unit');
    }
  }
}
for(const shader of [w.GRASS_NEAR,w.FLOWERS_NEAR,w.GIANTS_NEAR,...w.GRASS_RING]) {
  assert(shader.includes('meadowFront'));
  assert(shader.includes('powerWind(q, wF.xy)'));
}
assert(w.FLOWERS_NEAR.includes('b.x * '+w.blossomDensity));
const fast=terrainPainted(true,true);
assert(fast.includes('B.x * '+w.blossomDensity));
assert(fast.includes('patchWeight') && fast.includes('0.3 + 0.7 * B.y'));
assert.doesNotMatch(FLOWER_DRAW.replace(/\/\/.*$/gm,''),/\bdiscard\b/);
const corner=HOME+1152;
const a=buildView(prairie,view(corner,corner,256,3),7,32);
const b=buildView(prairie,view(corner+384,corner,128,3),7,32);
let n=0,g=0,p=0,heads=0;
for(let i=0;i<a.tall.length;i++) {
  const x=i%256,z=i>>8;
  if(a.layers[i*4+3]>.01) assert.equal(a.bloom[i],0);
  if(Math.hypot(3*x-384,3*z-408)<45){n++;g+=a.tall[i];p+=a.bloom[i]}
  if(a.bloomKind[i]===3 && a.bloom[i]>100) heads++;
  if(x>140 && x<242 && z>12 && z<114) {
    for(const k of ['tall','bloom','bloomKind']) assert.equal(a[k][i],b[k][128*z+x-128],k+' drift at '+x+','+z);
  }
}
assert(g/n/255>.5 && p/n/255>.73 && heads>500);
console.log('Meadow near start', {grass:g/n/255,flowers:p/n/255,heads});
