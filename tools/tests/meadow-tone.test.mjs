import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location={search:'?place=prairie&dawn=1&v=1229'};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'Android',maxTouchPoints:5}});
const [settings,{fieldBlades,fieldSpray},{bladeColour,fieldSurface},{FLOWER_DRAW}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/meadow-forms.js'),
  import('../../src/gpu/wgsl/breeze.js'),import('../../src/gpu/flowers.js')
]);

test('Prairie light comparison preserves the wind, flower and grain paths',async()=>{
  assert.equal(settings.meadowTone,true);
  for(const query of ['v=1228','v=1229&meadowtone=0','v=1229&meadowair=0']){
    location.search='?place=prairie&dawn=1&'+query;
    const other=await import('../../src/core/mobile.js?'+query);
    assert.equal(other.meadowTone,false);
    for(const k of ['breeze','rooted','sward','meadowLight','grainFlow','longDrift'])
      assert.equal(other[k],settings[k],k);
  }
  const tip=bladeColour.match(/let tip=(.*?);/)[1];
  assert.ok(fieldSurface.includes('let tip='+tip+';'));
  assert.ok(tip.includes('F.grass[0].w'));
  assert.equal(fieldSurface.match(/textureSample/g).length,1);
  assert.doesNotMatch(FLOWER_DRAW.slice(FLOWER_DRAW.indexOf('@vertex fn vs')).replace(/\/\/.*$/gm,''),/texture(?:Load|Sample)|\bdiscard\b/);
});

test('Each grass mesh carries unit normals perpendicular to the blade across all quality levels',()=>{
  for(const ring of [-1,0,1])for(let level=0;level<3;level++){
    const vertices=[],triangles=[];
    const mesh={vert(...args){return vertices.push(args)-1;},tri(...ids){triangles.push(ids);}};
    if(ring<0)fieldBlades(mesh,level,true);
    else fieldSpray(mesh,level,ring===1,true);
    assert.equal(triangles.length,[[35,16,6],[14,11,9],[8,6,4]][ring+1][level]);
    let widths=0;
    for(const v of vertices){
      assert.equal(v.length,10);
      assert.ok(Math.abs(Math.hypot(v[5],v[7])-1)<1e-6);
      if(v[3]!==-1 || v[4]!==0)continue;
      const right=vertices.find(r=>r[8]===v[8] && r[3]===1 && r[9]===v[9]);
      assert.ok(right);
      assert.ok(Math.abs((right[0]-v[0])*v[5]+(right[2]-v[2])*v[7])<1e-6);
      widths++;
    }
    assert.ok(widths>0);
  }
});
