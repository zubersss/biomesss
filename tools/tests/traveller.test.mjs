// The same unpacked bytes and joint palette used in the game. No browser required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { TravellerMotion, PALETTE_OFFSET, TRAVELLER_FLOATS } from '../../src/game/traveller.js';
import { figTip } from '../../src/gpu/figure.js';

const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v1.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
assert.equal(meta.version, 1);
assert.deepEqual(Object.keys(meta.clips), ['Idle','Walk','Run','Sprint','Jump','Landing']);
assert.equal(meta.parents.length, 24);
assert.equal(meta.lod.length, 3);
let previous = 30000;
for (const m of meta.lod) {
  assert.ok(m.indices % 3 === 0 && m.indices/3 < previous);
  previous = m.indices / 3;
  for (let i = 0; i < m.indices; i++)
    assert.ok(bin.readUInt16LE(4096 + m.i + i*2) < m.vertices);
  // Stray edges crossing an atlas boundary put purple streaks on the light cloth.
  if(m !== meta.lod[2]) {
    let area = 0;
    const uv = (n,axis) => bin.readUInt16LE(4096+m.v+32*bin.readUInt16LE(4096+m.i+2*n)+20+2*axis)/65535;
    for(let i=0;i<m.indices;i+=3) {
      const x=uv(i,0), y=uv(i,1), ax=uv(i+1,0)-x, ay=uv(i+1,1)-y;
      const bx=uv(i+2,0)-x, by=uv(i+2,1)-y;
      area+=Math.abs(ax*by-ay*bx)*.5;
    }
    assert.ok(area>.51 && area<.65, 'UV area '+area);
  }
  for (let i = 0; i < m.vertices; i++) {
    const at = 4096 + m.v + i*32;
    let total = 0;
    for (let k = 0; k < 4; k++) {
      assert.ok(bin[at+24+k] < 24);
      total += bin[at+28+k];
    }
    assert.ok(Math.abs(total - 255) <= 2);
  }
}
for (const m of meta.textures) {
  let end = 4096 + m.offset;
  for (let i = 0; i < m.levels; i++) end += (m.size >> i) ** 2 * 4;
  assert.ok(end <= bin.length);
}
const motion = new TravellerMotion(meta, bin.buffer, bin.byteOffset+4096);
const pl = { x:10, y:4, z:200, yaw:0, speed:0, onGround:true, flying:false, flyBlend:0, vy:0 };
const cam = { yaw:0, pitch:0 };
const world = { castKind:-1, castTap:-1, castCharge:0 };
const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
const j = motion.joints, rest = motion.bind;
const len = (p,a,b) => Math.hypot(p[a]-p[b], p[a+1]-p[b+1], p[a+2]-p[b+2]);
function frames(n) {
  for (let i = 0; i < n; i++) {
    fu[7] = pl.flyBlend;
    motion.step(1/30, pl, fu, world, cam, u);
    assert.ok(u.every(Number.isFinite));
    assert.equal(u[1],pl.y);
    for(let b=1;b<24;b++) {
      const a = meta.parents[b]*3, d = b*3, m = PALETTE_OFFSET+16*b;
      assert.ok(Math.abs(len(j,a,d)-len(rest,a,d)) < 1e-5);
      for(let k=0;k<3;k++) {
        const actual = u[m+k]*rest[d]+u[m+k+4]*rest[d+1]+u[m+k+8]*rest[d+2]+u[m+k+12];
        assert.ok(Math.abs(actual-j[d+k]) < 1e-5);
      }
    }
  }
}
frames(90);
assert.ok(j[19*3+1] > 1.65 && j[19*3+1] < 1.9);
assert.ok(j[18*3+2] < j[17*3+2]);
for(const v of [1.9,4.8,8,0]) { pl.speed=v; frames(40); }
pl.onGround=false;
for(let i=0;i<33;i++) {pl.vy=5.4-9.81*i/30;frames(1);}
pl.onGround=true;pl.vy=0;pl.landed=8;frames(1);pl.landed=0;
frames(5);
assert.ok(motion.force > .5 && j[1] < .92);
frames(33);
assert.ok(j[1] > 1);
pl.onGround=false;pl.flying=true;
for(let i=1;i<=15;i++){pl.flyBlend=i/15;frames(1);}
frames(30);
const hover = j.slice();
frames(14);
assert.ok(Math.abs(hover[1]-j[1]) > .01);
assert.ok(j[13] > j[25]);
pl.speed=pl.airSpeed=30;
frames(50);
assert.ok(j[19*3+2]<-.35 && j[4*3+2]>.55);
const reach = Math.abs(j[45]-j[69]);
fu[17]=1;frames(8);
assert.ok(Math.abs(j[45]-j[69]) < reach && j[19*3+2] < -.52);
fu[18]=.65;frames(1);
const right=j[19*3];
fu[18]=-.65;frames(1);
assert.ok(right-j[19*3]>.45);
fu[17]=fu[18]=pl.airSpeed=pl.speed=pl.flyBlend=0;
pl.flying=false;pl.onGround=true;
const gestures = new Set();
for(let a=0;a<10;a++) {
  world.castKind=a;world.castCharge=.8;
  frames(14);
  assert.ok(u[23]>.9 && u[15]+u[19]>.5);
  gestures.add([j[45],j[46],j[69],j[70]].map(v=>v.toFixed(2)).join(','));
  world.castKind=-1;frames(30);
  assert.equal(u[23],0);
  world.castTap=a;frames(1);world.castTap=-1;
  assert.ok(u[23]>.5);frames(32);
  assert.equal(u[23],0);
}
assert.equal(gestures.size,10);
// Check the original equipment animation still tracks the palm for both stances.
const anchor=new Float32Array(6), actual=new Float32Array(3), clock=[0];
fu[8]=1;fu[0]=pl.x;fu[1]=pl.y;fu[2]=pl.z;
for(const stance of [1,2])for(let k=0;k<=10;k++)for(let phase=0;phase<=20;phase++) {
  fu[11]=stance;fu[10]=k;fu[9]=phase/20;
  const attached=figTip(fu,clock,anchor,null);
  fu[20]=fu[21]=fu[22]=0;
  motion.step(1/30,pl,fu,world,cam,u,attached?anchor:null);
  assert.ok(u.every(Number.isFinite) && fu.every(Number.isFinite));
  if(attached && anchor[3]===1) {
    assert.ok(figTip(fu,clock,actual,-.075));
    for(let l=0;l<3;l++) {
      const palm=j[69+l]+.34*(j[69+l]-j[66+l]);
      assert.ok(Math.abs(actual[l]-fu[l]-palm)<.0001);
    }
  }
}
console.log('Traveller OK. Three meshes, six clips, procedural flight and ten casting gestures.');
