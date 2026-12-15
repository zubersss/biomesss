import assert from 'node:assert/strict';
// Enable the phone profile before the renderer and quality modules are read.
globalThis.location={search:'?crisp=1&phase=5'};
const {Engine,RES_STEPS,pixelRatio}=await import('../../src/gpu/engine.js');
const {POST,GLOW,GLOW_ON,SHAFTS_ON}=await import('../../src/gpu/wgsl/post.js');
const {phoneScales}=await import('../../src/core/mobile.js');
const e=Object.create(Engine.prototype);
const dpr=pixelRatio(2.7,858,400,true);
assert.equal(dpr,1.5);
e.cw=858*dpr;e.ch=400*dpr;
e.gpu={canvas:{}};
assert.deepEqual(RES_STEPS,phoneScales);
for(let i=0;i<RES_STEPS.length;i++){
  if(i>0)assert.ok(RES_STEPS[i]<RES_STEPS[i-1]);
  e.setResolution(i);e._fitCanvas();
  assert.equal(e.canvasW,e.cw);
  assert.equal(e.canvasH,e.ch);
  assert.ok(e.renderW>=858 && e.renderH>=400);
  assert.equal(e.renderW%2,0);
  assert.ok(e.renderW<=e.cw && e.renderH<=e.ch);
}
assert.equal(GLOW_ON,true);
assert.equal(SHAFTS_ON,false);
assert.match(GLOW,/m \+= highlight\(tap\)/);
assert.match(POST,/isolated/);
globalThis.location.search='?pp=0';
const off=await import('../../src/core/mobile.js?bypass');
assert.equal(off.bypass,true);
assert.equal(off.film,false);
