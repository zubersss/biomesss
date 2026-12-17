import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.location={search:'?dawn=1'};
const [mobile,{fieldBlades},s,{terrainPainted},{FLOWER_DRAW},b]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/meadow-forms.js'),
  import('../../src/gpu/wgsl/sim.js'),import('../../src/gpu/wgsl/painted.js'),
  import('../../src/gpu/flowers.js'),import('../../src/gpu/wgsl/breeze.js')
]);

test('The previous meadow is selectable without changing the canopy and power settings',async()=>{
  assert(mobile.breeze && mobile.sward);
  globalThis.location.search='?dawn=1&breeze=0';
  const old=await import('../../src/core/mobile.js?previous-field');
  assert.equal(old.breeze,false);
  for(const key of ['sward','shoots','rooted','lantern','grains'])assert.equal(old[key],mobile[key]);
  for(const mode of ['sward=0','rooted=0','fields=0','wild=0','dawn=0']){
    globalThis.location.search='?dawn=1&'+mode;
    if(mode==='dawn=0')globalThis.location.search='?dawn=0';
    assert.equal((await import('../../src/core/mobile.js?'+mode)).breeze,false);
  }
  globalThis.location.search='?dawn=1';
});

test('A curved blade stays connected from its base to its seed without extra grass triangles',()=>{
  for(let level=0;level<3;level++){
    const v=[],faces=[];
    fieldBlades({vert:(...p)=>v.push(p)-1,tri:(...ids)=>faces.push(ids)},level,true);
    assert.equal(faces.length,[35,16,6][level]);
    assert(v.every(a=>a.length===10 && a.every(Number.isFinite)));
    const seen=new Set();
    for(const face of faces){
      const [a,c,d]=face.map(i=>v[i]);
      assert.equal(a[8],c[8]);assert.equal(c[8],d[8]);
      assert.equal(new Set(face).size,3);
      if(!seen.has(a[8])){
        assert(face.some(i=>v[i][1]===0));
        seen.add(a[8]);
      }
    }
    assert.equal(seen.size,[15,10,6][level]);
    if(!level){
      const tip=v.findIndex(a=>a[8]===0 && a[9]===1 && a[4]===0);
      assert(tip>=0);
      assert.equal(faces.filter(face=>face.includes(tip)).length,3);
    }
  }
});

test('Near grass, rings, flowers and painted meadow use the same travelling wind',()=>{
  for(const code of [s.GRASS_NEAR,...s.GRASS_RING,s.FLOWERS_NEAR,s.GIANTS_NEAR,terrainPainted(true,true)]){
    assert(code.includes(b.fieldWind));
  }
  for(const code of [s.GRASS_NEAR,...s.GRASS_RING]){
    assert(code.includes('pullLean(gr)'));
    assert(code.includes('length(gS.zw)'));
  }
  // No new sampled textures, transparency or fragment rejection in the ribbons.
  const active=code=>code.replace(/\/\/.*$/gm,'');
  for(const code of [b.fieldWind,b.bladeBend,b.bladeColour,b.bladeSurface])assert.doesNotMatch(active(code),/texture(Sample|Load)|\bdiscard\b/);
  assert.equal((active(b.fieldSurface).match(/textureSample/g)||[]).length,1);
  assert(!active(FLOWER_DRAW).includes('discard'));
});
