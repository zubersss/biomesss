import assert from 'node:assert/strict';
import test from 'node:test';
import {whirlMotion} from '../../src/core/whirl-motion.js';
import {SkyBudget,fitSky,skyCapacity} from '../../src/core/cloud-phase.js';
globalThis.location={search:'?dawn=1'};
const {tuftView,FLECKS,SAND_FLECKS}=await import('../../src/gpu/tufts.js');

test('a walking Whirl keeps its own velocity as a second one starts or stops',()=>{
  const u=new Float32Array(20),now=new Float32Array(16);
  const check=(...v)=>{
    whirlMotion(u,0,now,16);
    assert.deepEqual([...u.subarray(16)],v);
    u.set(now);
  };
  now.set([10,12,4,23]);check(0,0,0,0);
  now.set([10,11.5,4.8,70]);check(0,-.5,0,0);
  now.set([26,26,4,23]);now.set([10,11,4.8,70],12);check(0,0,0,-.5);
  now.fill(0);now.set([10.25,10.5,4.8,70]);check(.25,-.5,0,0);
  now[0]+=384;check(0,0,0,0);
});

test('GPU relief requires repeated misses, then recovers in quiet windows',()=>{
  const load=new SkyBudget(),s={frameTarget:1/30};
  const step=(ms,i)=>load.update(Object.assign(s,{playerDt:i/1000,workSeconds:ms/1000}));
  function window(busy,misses){
    let scale;
    for(let i=0;i<24;i++)scale=step(busy,i<misses?50:33.3);
    return scale;
  }
  assert.equal(window(32,1),1);
  assert.equal(window(19,10),1);
  assert.equal(window(35,4),.84);
  assert.equal(window(33,8),.73);
  const sky={};
  skyCapacity(sky,1235,576,.26,512);
  fitSky(sky,1012,472);
  const full=sky.skyCols*sky.skyRows;
  fitSky(sky,1012,472,.73);
  assert.ok(sky.skyCols*sky.skyRows<full*.55 && sky.skyCols*sky.skyRows>full*.51);
  for(let i=0;i<4;i++)assert.equal(window(22,0),.73);
  assert.equal(window(22,0),.84);
  for(let i=0;i<4;i++)assert.equal(window(23,0),.84);
  assert.equal(window(23,0),1);
});

test('grass, petals and mineral flecks preserve coverage across mip levels',()=>{
  const layers=[];
  let bytes=0;
  globalThis.GPUTextureUsage={COPY_DST:2,TEXTURE_BINDING:4};
  try{
    tuftView({
      createTexture:t=>({createView(){assert.equal(t.mipLevelCount,8);}}),
      queue:{writeTexture({mipLevel},data,_,[w,h,n]){
        assert.equal(w,128>>mipLevel);
        assert.equal(data.length,w*h*n*4);
        bytes+=data.length;
        for(let j=0;j<n;j++){
          let sum=0;
          for(let k=j*w*h*4;k<(j+1)*w*h*4;k+=4){
            assert.ok(data[k]<=data[k+3] && data[k+1]<=data[k+3] && data[k+2]<=data[k+3]);
            sum+=data[k+3];
          }
          const area=sum/(w*h*255);
          if(!mipLevel)layers.push(area);
          assert.ok(area>.1 && area<.72 && Math.abs(area-layers[j])<.012);
        }
      }}
    });
  }finally{delete globalThis.GPUTextureUsage;}
  assert.equal(layers.length,8);
  assert.equal(SAND_FLECKS,10*FLECKS);
  assert.ok(bytes<700000);
});
