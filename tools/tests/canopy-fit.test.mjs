import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import sharp from 'sharp';
import {forestLayers,includeTreeMip} from '../../src/gpu/forest-light.js';

Object.defineProperty(globalThis,'navigator',{value:{maxTouchPoints:5,userAgent:'Android'},configurable:true});
globalThis.location={search:'?dawn=1'};
const [{Governor},{addKnobs},{canopyFit}]=await Promise.all([
  import('../../src/core/governor.js'),import('../../src/core/knobs.js'),import('../../src/core/mobile.js')
]);
assert.ok(canopyFit);
function start(place,query='',cw=1235,ch=576){
  const g=new Governor({memory:false});
  const engine={cw,ch,map:{meta:{id:place}},resLevel:2,plants:{count:5},portal:{seen:false},
    setResolution(level){this.resLevel=level;},sim:{maxParticles:65536,setSchedule(){}}};
  addKnobs(g,engine,{params:new URLSearchParams(query),resSteps:[1,.96,.92,.87,.82,.75,.68]});
  assert.equal(engine.sim.particleCount,65536);
  g.scene=engine;
  return g;
}
const jungle=start('jungle');
assert.equal(jungle.knob('resolution').level,3);
assert.equal(jungle.knob('plants').level,3);
assert.equal(jungle.knob('resolution').min,0);
assert.equal(jungle.knob('plants').min,0);
assert.equal(start('jungle','',1080,430).knob('resolution').level,2);
for(const query of ['','startfit=0','res=2','nogov']){
  const g=start('jungle',query,1124,447);
  g.scene.cw=1235;g.scene.ch=576;g.scene.onPictureResize();
  assert.equal(g.knob('resolution').level,query?2:3);
}
const g=start('jungle');
g.utilLong=1;g.lateRecent=.12;g.frame=48;
const particles=g.knob('particles'),portals=g.knob('portals');
g.scene.sim.seeThrough=0;
particles.context({},particles);portals.context({},portals);
assert.ok(particles.uselessUntil>g.frame&&portals.uselessUntil>g.frame);
g.frame+=3;
g.scene.sim.seeThrough=.6;g.scene.portal.seen=true;
particles.context({},particles);portals.context({},portals);
assert.ok(particles.uselessUntil<g.frame&&portals.uselessUntil<g.frame);
// Replay two isolated late frames followed by healthy Whirl coverage.
// At 84% busy the two early misses must not cut down the particle pool.
function route(query){
  const gov=start('jungle',query);
  gov.least=65536;
  gov.setReference(.15);
  gov.setContextSource(c=>{c.place='jungle';});
  for(let i=0;i<360;i++){
    gov.scene.sim.seeThrough=i<235?0:.4;
    gov.workSample(28,.15);
    gov.update(i===32||i===70?50:33.34,6,44,16.67);
    gov.least=Math.min(gov.least,gov.scene.sim.particleCount);
  }
  return gov;
}
const stable=route('');
assert.equal(stable.least,65536);
// The fallback policy also counts late frames per 90, so two isolated
// misses no longer drop three quarters of the field (build 1233).
assert.equal(route('poolfit=0').least,65536);
// Genuine pressure can still halve the pool. A trial restores full
// density after the GPU has room again, even at a low thermal estimate.
let firstDrop=0;
for(let i=0;i<80&&!firstDrop;i++){
  stable.workSample(36,.15);
  stable.update(50,6,62,16.67);
  firstDrop=stable.knob('particles').level;
}
assert.equal(firstDrop,1);
for(let i=0;i<540;i++){
  stable.workSample(26,.15);
  stable.update(33.34,5,42,16.67);
}
assert.equal(stable.scene.sim.particleCount,65536);
assert.equal(start('jungle','clarity=1').knob('resolution').level,0);
for(const g of [start('prairie'),start('jungle','nogov'),start('jungle','res=2')]){
  assert.equal(g.knob('resolution').level,2);
  assert.equal(g.knob('plants').level,2);
}
for(const query of ['?dawn=1&canopyfit=0','?dawn=1&pace=0','?dawn=1&boughs=0','']){
  location.search=query;
  assert.equal((await import('../../src/core/mobile.js?test='+encodeURIComponent(query))).canopyFit,false);
}

const boxes=new Uint32Array(12*64);
const bounds=(layer,i)=>[0,8,16,24].map(k=>(boxes[64*layer+i]>>>k&255)/128);
for(const side of [512,256,128,64]){
  const n=side/8, alpha=new Uint8Array(4*side*side);
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    // The edge of a neighbouring view is also a possible bilinear tap.
    const x=i*n+i,y=j*n+j;
    alpha[(y*side+x)*4+3]=93;
  }
  includeTreeMip(boxes,1,alpha,side);
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    const [u,v,U,V]=bounds(1,j*8+i);
    assert.ok(u<=Math.max(0,(i-.5)/n)&&U>=Math.min(1,(i+1.5)/n));
    assert.ok(v<=Math.max(0,1-(j+1.5)/n)&&V>=Math.min(1,1-(j-.5)/n));
  }
}
assert.equal(bounds(1,1)[0],0);
assert.equal(boxes[0],0);

const layers=forestLayers(readFileSync('site/assets/aaa/forest_light_v2.bin'));
let area=0;
for(let layer=0;layer<layers.length;layer++){
  const pixels=await sharp(layers[layer][2]).removeAlpha().raw().toBuffer();
  const rgba=new Uint8ClampedArray(512*512*4);
  for(let i=0;i<512*512;i++)rgba[i*4+3]=pixels[i*3];
  boxes.fill(0,layer*64,layer*64+64);
  includeTreeMip(boxes,layer,rgba,512);
  for(let cell=0;cell<64;cell++){
    const [u,v,U,V]=bounds(layer,cell);
    assert.ok(u>=0&&v>=0&&U<=1&&V<=1&&u<U&&v<V);
    area+=(U-u)*(V-v);
    const first=64*(cell%8)+512*64*(cell>>3);
    for(let y=0;y<64;y++)for(let x=0;x<64;x++)if(rgba[4*(first+y*512+x)+3]>=92){
      assert.ok(x>=64*u && x<64*U && y>=64*(1-V) && y<64*(1-v));
    }
  }
}
assert.ok(area<.70*768);
console.log('All 768 view bounds contain visible texels, mip footprints and phone defaults checked.');
