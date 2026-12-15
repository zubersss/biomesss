import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {TravellerMotion,TRAVELLER_FLOATS} from '../../src/game/traveller.js';
import {travellerLevel} from '../../src/gpu/traveller.js';
import {FollowCamera} from '../../src/game/camera.js';

const asset=gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v1.bin.gz',import.meta.url)));
const meta=JSON.parse(asset.toString('utf8',4,4+asset.readUInt32LE(0)));
const motion=new TravellerMotion(meta,asset.buffer,asset.byteOffset+4096);
const u=new Float32Array(TRAVELLER_FLOATS), f=new Float32Array(32), camera=new FollowCamera();
const p={x:0,y:80,z:0,yaw:0,altitude:80,speed:0,airSpeed:0,flying:true,onGround:false,flyBlend:1,vy:0};
const world={castKind:-1,castTap:-1};
f[7]=1;
const step=()=>motion.step(1/30,p,f,world,camera,u);
p.vy=30;p.airSpeed=30;
for(let n=0;n<45;n++)step();
assert.equal(motion.glide,0,'Vertical flight keeps an upright pose');
p.vy=0;p.speed=30;
step();
assert.ok(motion.glide>0&&motion.glide<.3);
for(let n=0;n<55;n++)step();
const j=motion.joints;
assert.ok(j[45]<j[39]&&j[69]>j[63],'Hands stay outside the body');
assert.ok(j[47]>j[41]&&j[71]>j[65],'Both hands trail behind the shoulders');
for(let i=0;i<120;i++){
  f[17]=Math.min(1,i/40);f[18]=.66*Math.sin(i*.09);
  world.castKind=i>40&&i<80?1:-1;
  step();
  assert.ok(u.every(Number.isFinite));
  for(const [index,k] of [[12,45],[16,69]]){
    const palm=Math.hypot(u[index]-j[k],u[index+1]-j[k+1],u[index+2]-j[k+2]);
    assert.ok(palm>.06&&palm<.09);
  }
  camera.update(1/30,0,0,p,2.1,()=>0);
}
assert.ok(camera.flyDist>13 && camera.flyDist<16);
globalThis.location={search:'?chase=1'};
assert.equal((await import('../../src/core/mobile.js?chase')).closeFlight,true);
assert.equal(travellerLevel(62,1),1);
assert.equal(travellerLevel(62,1,false),2);
assert.equal(travellerLevel(40,1),1);
assert.equal(travellerLevel(40,2),2);
assert.equal(travellerLevel(23,1),2);
assert.equal(travellerLevel(360,1),0);
