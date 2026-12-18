import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

globalThis.location={search:'?v=1230&dawn=1'};
const [{HOUSES,HOUSES_CUT,FAR_HOUSES},{houseFinish,housePalette},art,config]=await Promise.all([
  import('../../src/gpu/wgsl/folk.js'),import('../../src/gpu/wgsl/settlement.js'),
  import('../../src/gpu/homes.js'),import('../../src/core/mobile.js')
]);

test('House materials switch independently of the geometry and graphics settings',async()=>{
  assert(config.houseTone);
  for(const [q,on] of [['housetone=0',false],['v=1229',false],['v=1229&housetone=1',true],
    ['homes=0',false],['samehomes=0',false],['villagedetail=0',false],['eaves=0',true]]){
    globalThis.location.search='?dawn=1&'+q;
    const mobile=await import('../../src/core/mobile.js?house-'+q);
    assert.equal(mobile.houseTone,on,q);
    if(q==='housetone=0')assert(mobile.joinery&&mobile.eaves);
  }
  globalThis.location.search='?v=1230&dawn=1';
});

test('Only the casement backing uses the night-light UV rectangle at all three levels',async()=>{
  const [data,lod]=await Promise.all(['village-v1','village-lods'].map(async name=>
    Uint8Array.from(await readFile(new URL('../../site/assets/'+name+'.bin',import.meta.url))).buffer));
  const {houses}=art.unpackVillage(data);
  art.addHomeLods(houses,lod);
  const {v,idx,ranges}=houses,first=v.length/8;
  art.fitCasements(houses);
  art.fitEaves(houses);
  for(const slot of [3,8,13]){
    const {start,count}=ranges[slot];
    let panes=0;
    for(let i=start;i<start+count;i+=3){
      const ids=idx.slice(i,i+3);
      const code=ids.map(k=>v[8*k+6]);
      const u=code.map(k=>(k&1023)*.5),t=code.map(k=>(k>>10&1023)*.5);
      // Simplified roof triangles can span the backing's UV rectangle.
      // Only original corners inside the chart identify a window.
      const marked=code.map((k,j)=>(k>>>20)===2&&u[j]>=211&&u[j]<=229&&t[j]>=142&&t[j]<=230);
      if(!marked.some(Boolean))continue;
      assert.ok(marked.every(Boolean));
      assert.ok(ids.every(k=>k>=first),'original building must stay outside the mask');
      assert.ok(code.every(k=>k>>>20===2));
      assert.ok(u.every(x=>x>=211&&x<=229)&&t.every(y=>y>=142&&y<=230));
      panes++;
    }
    assert.equal(panes,slot===13?0:8);
  }
});

test('Intact and cut walls share a finish and the coarse roof keeps the same palette',()=>{
  assert.equal(houseFinish.match(/textureSampleLevel/g)?.length,1);
  for(const shader of [HOUSES,HOUSES_CUT]){
    assert(shader.includes(housePalette));
    assert(shader.includes(houseFinish));
    assert(shader.includes('o.sheet=vec4f(chart,select(0.,1.,lattice))'));
    assert(shader.includes('if(v.sheet.w>.5'));
    assert(shader.includes('F.sunDir.w-localSkyAt(v.world.xz)'));
    assert(shader.includes('windowLight*vec3f'));
    assert(shader.indexOf(houseFinish)<shader.indexOf('let soot ='));
  }
  assert(FAR_HOUSES.includes(housePalette));
  assert.doesNotMatch(FAR_HOUSES,/windowLight|tArtNrm|tVillage/);
});
