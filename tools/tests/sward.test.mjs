import assert from 'node:assert/strict';
import test from 'node:test';
globalThis.location={search:'?dawn=1'};
const [mobile,w,{Flowers},{stemLeaves}]=await Promise.all([
  import('../../src/core/mobile.js'),import('../../src/gpu/wgsl/sim.js'),
  import('../../src/gpu/flowers.js'),import('../../src/gpu/meadow-forms.js')
]);

function field(){
  const sim={flora:new Float32Array(4),flora2:new Float32Array(4),flora3:new Float32Array(4),
    flora4:new Float32Array(16),farOn:[]};
  const p=new Flowers({sim});
  p.map={solidAt:()=>0,bloom:true,bloomKind:true,tall:true};
  p.pipeline=true;
  p._kinds=()=>31;
  p._key=new Float64Array(2000);
  for(const key of ['list','list2','list3'])p[key]=new Int32Array(4000);
  p.listF=[new Int32Array(4000),new Int32Array(4000)];
  const planes=new Float32Array(16);
  const at=(y,dx=0,dz=-1,x=804)=>p.prepare({x,y,z:900},{dx,dz},planes,.36);
  return {p,sim,at};
}

test('The meadow and branch comparisons can be switched independently',async()=>{
  assert(mobile.sward && mobile.shoots);
  for(const [name,meadow,tree] of [['shoots',true,false],['sward',false,true],['rooted',false,true]]){
    globalThis.location.search='?dawn=1&'+name+'=0';
    const config=await import('../../src/core/mobile.js?test-'+name);
    assert.deepEqual([config.sward,config.shoots],[meadow,tree]);
  }
  globalThis.location.search='?dawn=1';
});

test('Flight thins the field gradually before relying on the landscape alone',()=>{
  const {p,at,sim}=field();
  at(2);
  assert(p.fade>72 && p.fade2>74 && p.fadeF[1]>145);
  assert(sim.floraOn && sim.giantsOn && sim.grassOn);
  let last=[p.fade,p.fade2,p.fade3,...p.fadeF];
  for(let y=3;y<=155;y++){
    at(y);
    const now=[p.fade,p.fade2,p.fade3,...p.fadeF];
    now.forEach((r,i)=>assert(r>=0 && r<=last[i] && last[i]-r<4,'smooth altitude change '+y+' m'));
    last=now;
    if(y===62)assert(p.count && p.count2 && p.farCount && !p.count3);
    if(y===120)assert(!p.count && p.count2 && !p.farCount);
  }
  for(const y of [200,300]){
    at(y);
    assert.equal(p.count+p.count2+p.count3+p.farCount,0);
    assert.equal(p.fade+p.fade2+p.fade3,0);
    assert(!sim.floraOn && !sim.giantsOn && !sim.grassOn && !sim.farOn.some(Boolean));
  }
});

test('Turning in place leaves the planting window fixed and window moves preserve seeds',()=>{
  const {p,at,sim}=field();
  const snapshot=()=>[...sim.flora,...sim.flora2,...sim.flora3,...sim.flora4];
  for(const [grid,tile] of [[w.FLORA_GRID,w.FLORA_TILE],[w.GIANT_GRID,w.GIANT_TILE]])assert.equal(grid%tile,0);
  for(const y of [2,28,62]){
    at(y);
    const centres=snapshot();
    for(let i=0;i<16;i++){
      at(y,Math.sin(i*.4),Math.cos(i*.4));
      assert.deepEqual(snapshot(),centres);
    }
    const x=p.mid[0],g=p.mid2[0];
    at(y,1,0,804-384);
    assert(Math.abs(x-p.mid[0]-384)<1e-3);
    assert(Math.abs(g-p.mid2[0]-384)<1e-3);
  }
});

test('Each folded leaf has one joint on its own stem and level of detail',()=>{
  for(const sun of [true,false])for(const detail of [0,1,2]){
    const v=[],faces=[];
    const mesh={vert:(...args)=>v.push(args)-1,tri:(...args)=>faces.push(args)};
    stemLeaves(mesh,detail,sun);
    const roots=v.filter(a=>a[0]===0 && a[2]===0);
    assert.equal(roots.length,(sun?[5,3,0]:[3,1,0])[detail]);
    for(const a of v){
      assert(a.every(Number.isFinite));
      assert(a[6]===3 && a[7]===detail && a[1]>0 && a[1]<1);
      assert(roots.some(b=>b[1]===a[1]));
    }
    for(const [a,b,c] of faces)assert(v[a][1]===v[b][1] && v[b][1]===v[c][1]);
  }
});

test('Early exits keep every species, including new growth and cells at the map edge',()=>{
  const {p}=field();
  delete p._kinds;
  const n=64,cell=3,bloom=new Uint8Array(n*n),bloomKind=bloom.slice(),tall=bloom.slice();
  p.map={n,cell,bloom,bloomKind,tall};
  p.block=12;p.nb=16;p.grown=new Uint8Array(16*16);
  for(let k=0;k<n*n;k++){
    if(k%13===2){bloom[k]=107;bloomKind[k]=(k>>3)%4;}
    tall[k]=(k%11<5)?4:55;
  }
  for(const grown of [false,true]){
    if(grown)p.markRect(4,4,16);
    for(let z=-7;z<200;z+=6)for(let x=-5;x<206;x+=8){
      const extent=1.3+Math.abs(x+z)%23;
      const all=p._kinds(x,z,extent);
      for(const layer of [1,14,16])assert.equal(p._kinds(x,z,extent,layer)&layer,all&layer);
    }
  }
});
