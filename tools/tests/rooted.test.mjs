import assert from 'node:assert/strict';
globalThis.location={search:'?dawn=1'};
const [mobile,w,{terrainPainted},{FLOWER_DRAW,Flowers},{fieldBlades},{GUST_FAN}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/wgsl/sim.js'),import('../../src/gpu/wgsl/painted.js'),
  import('../../src/gpu/flowers.js'),import('../../src/gpu/meadow-forms.js'),import('../../src/game/powers.js')
]);
assert(mobile.rooted && mobile.wild);
for(const [query,roots,flowers] of [['',false,false],['?dawn=1&rooted=0',false,true],['?dawn=1&wild=0',true,false],['?dawn=1&fields=0',false,false]]){
  globalThis.location.search=query;
  const m=await import('../../src/core/mobile.js'+query+'#roots');
  assert.deepEqual([m.rooted,m.wild],[roots,flowers]);
}
assert.equal(w.FLORA_GRID,160);
assert.equal(384/w.FLORA_CELL,Math.round(384/w.FLORA_CELL),'Moving the window preserves flower seeds');
assert.equal(w.FLORA_GRID%w.FLORA_TILE,0);
assert(+w.blossomDensity/(w.FLORA_CELL**2)<.5);
assert(w.FLOWERS_NEAR.includes('b.x * '+w.blossomDensity));
for(const code of [w.FLOWERS,w.GROUND,w.PARTICLES])assert(code.includes('b.e.w=='+GUST_FAN));
assert.doesNotMatch(w.FLOWERS,/max\(u - (15|30)\.0/);
assert.doesNotMatch(w.PARTICLES,/w\[15\] \+= (hit|wl)|length\(wnd\.xy\) - 15\.0/);
assert(w.FLOWERS.includes('pressure.w * 0.85') && w.FLOWERS.includes('pressure.z * 3.0'));
assert(w.FLOWERS.includes('lift * 0.7') && w.FLOWERS.includes('mix(g0v.zw,bendGoal'));
for(const code of [w.GRASS_NEAR,...w.GRASS_RING])assert.match(code,/length\(gS.zw\)/);
assert(FLOWER_DRAW.includes('let laid=clamp(i2.x'));
const land=terrainPainted(true,true);
assert(land.includes('B.x * '+w.blossomDensity) && land.includes('lodged=gS.zw'));
assert.doesNotMatch(land.replace(/\/\/.*$/gm,''),/\bdiscard\b/);
const make=()=>({v:[],idx:[],vert(...a){this.v.push(a);return this.v.length-1;},tri(...a){this.idx.push(...a);}});
let old;
for(let level=0;level<3;level++){
  const m=fieldBlades(make(),level,true);
  const tips=m.v.filter(v=>v[9]===1 && v[4]===0);
  assert.equal(tips.length,[15,10,6][level]);
  if(old)assert.deepEqual(tips,old.slice(0,tips.length),'Every retained tip stays put');
  old=tips;
}
const sim={flora:new Float32Array(4),flora2:new Float32Array(4),flora3:new Float32Array(4),flora4:new Float32Array(16),farOn:[]};
const p=new Flowers({sim});
p.map={solidAt:()=>0,bloom:true};
p.pipeline=true;
p._kinds=()=>1;
p._key=new Float64Array(2000);p._tmp=new Int32Array(4000);
p.list=new Int32Array(4000);
p.listF=[new Int32Array(4000),new Int32Array(4000)];
const look={dx:1,dz:0},planes=new Float32Array(16);
for(const height of [2,11,30,52,82,98]){
  p.prepare({x:660,y:height,z:408},look,planes,.36);
  if(height<=30)assert(p.fade>50);
  if(height>84)assert(!p.count && p.fade===0);
  const cell=sim.flora[0];
  p.prepare({x:660-384,y:height,z:408},look,planes,.36);
  if(p.count)assert.equal(cell-sim.flora[0],384/w.FLORA_CELL);
}
