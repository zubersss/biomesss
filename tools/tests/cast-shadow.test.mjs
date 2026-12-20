import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SHADOW_FLOATS, writeCaster } from '../../src/gpu/lamp-shadow.js';

globalThis.location={search:'?dawn=1'};
const {TravellerMotion,TRAVELLER_FLOATS}=await import('../../src/game/traveller.js');
const {FRAME_FLOATS,FRAME}=await import('../../src/gpu/wgsl/common.js');
const {SunLight}=await import('../../src/game/light.js');
const casterStart=868+16+16; // visibility mask, local sky, four Gather and four Whirl offsets
assert.match(FRAME,/whirlStep : array<vec4f,4>/);
assert.equal(FRAME_FLOATS,casterStart+SHADOW_FLOATS);
assert.match(FRAME,/caster : array<vec4f,9>/);
assert.match(FRAME,/vis\*=travellerShade/);
const bin=gunzipSync(readFileSync('site/assets/hero/traveller-v1.bin.gz'));
const rig=JSON.parse(bin.toString('utf8',4,4+bin.readUInt32LE(0)));
const motion=new TravellerMotion(rig,bin.buffer,bin.byteOffset+4096);
const pose=new Float32Array(TRAVELLER_FLOATS),figure=new Float32Array(24);
const p={x:1024,y:34,z:2356,yaw:Math.PI/2,speed:0,onGround:true,flying:false,flyBlend:0,vy:0};
const cam={yaw:p.yaw,pitch:0},world={castKind:-1,castTap:-1};
const u=new Float32Array(FRAME_FLOATS);
u.set([p.x,p.y,p.z,p.yaw],68);
const lamp=new SunLight();
lamp.place({solidAt:()=>33},p.x+3,p.z-2,15,.9);
lamp.write(u,new Uint32Array(u.buffer),63);
u.set([110,220,90,-1],864);
const words=new Uint32Array(u.buffer,0,casterStart),before=words.slice();
function sample() {
  motion.step(1/30,p,figure,world,cam,pose);
  writeCaster(u,motion,p.yaw);
  assert.ok(u.subarray(casterStart).every(Number.isFinite));
  assert.deepEqual(words,before);
  const j=motion.joints;
  // After a quarter turn, local X goes to world Z, local Z to -X.
  for(const [slot,i] of [[0,0],[2,19],[3,3],[5,13],[8,23]]) {
    const b=casterStart+slot*4;
    assert.ok(Math.abs(u[b]+3+j[i*3+2])<.00001);
    const sole=slot===3 ? .12 : 0;
    assert.ok(Math.abs(u[b+1]-p.y+u[601]-j[i*3+1]+sole)<.00001);
    assert.ok(Math.abs(u[b+2]-2-j[i*3])<.00001);
    assert.ok(u[b+3]>0);
  }
}
sample();
const idle=u.slice(casterStart);
p.onGround=false;p.flying=true;p.flyBlend=figure[7]=1;p.speed=p.airSpeed=34;
world.castKind=11;world.castCharge=1;
for(let i=0;i<60;i++)sample();
const delta=i=>Math.hypot(...[0,1,2].map(k=>u[casterStart+4*i+k]-idle[4*i+k]));
assert.ok(delta(2)>.2,'Head follows the dive');
assert.ok(delta(8)>.06,'Wrist follows the cast');
writeCaster(u,null,p.yaw);
assert.equal(u[casterStart+3],0);
assert.equal(u[867],-1,'Clearing the caster must not clear local night');

// The comparison appends one leg after the original storm. A real charge
// must survive the settle plus both rounds of drawing the lamp on and off.
const {costsScript}=await import('../../src/game/benchscript.js');
const {BenchDriver}=await import('../../src/core/bench.js');
const {Powers,benchArea,LIGHT}=await import('../../src/game/powers.js');
const route=costsScript('snow',{light:true});
assert.deepEqual(route.slice(0,-2),costsScript('snow'));
assert.deepEqual(route.at(-1).costs.parts,['lamp']);
const pad=new BenchDriver(),powers=new Powers(new Float32Array(96));
const aim={x:p.x+5,y:p.y,z:p.z,hit:true};
p.flying=false;p.onGround=true;cam.sens=.004;
powers.setMap({solidAt:()=>p.y});pad.areaOf=benchArea;
for(const seg of route.slice(-2)){
  pad.begin(seg);
  for(let t=0;t<(seg.costs ? 18 : seg.dur)*30;t++){
    pad.update(t/30,1/30,p,cam,t*1000/30);
    powers.update(1/30,pad,p,aim,p.yaw,3072);
    pad.take();
    if(seg.costs)assert.ok(powers.light.power>2.5);
  }
}
assert.equal(pad.sel,LIGHT);
globalThis.location.search='?dawn=1&castshadow=0';
assert.equal((await import('../../src/core/mobile.js?plain')).castShadow,false);
globalThis.location.search='?dawn=1&light=0';
assert.equal((await import('../../src/core/mobile.js?off')).castShadow,false);
