import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {unpackVillage,HomeRows,localOutfit,loadVillage,addHomeLods} from '../../src/gpu/homes.js';
import {dressPeople} from '../../src/gpu/village-models.js';
import {HOUSES,HOUSES_CUT,FAR_HOUSES,PEOPLE,BEASTS,SMALL} from '../../src/gpu/wgsl/folk.js';
import {houseFinish,housePalette} from '../../src/gpu/wgsl/settlement.js';

const site=new URL('../../site/',import.meta.url);
const file=await readFile(new URL('assets/village-v1.bin',site));
assert.ok(file.length<1100000);
const {people,houses,strip}=unpackVillage(Uint8Array.from(file).buffer);
const info=await sharp(strip).metadata();
assert.equal(info.width,768);assert.equal(info.height,2048);
assert.throws(()=>unpackVillage(new ArrayBuffer(16)));
const crowd=dressPeople({v:[],idx:[]},people);
assert.deepEqual(crowd.ranges.map(r=>r.count/3),[1052,1187,1030,1187]);
for(const mesh of [crowd,houses]){
  assert.ok(mesh.idx.every(j=>j>=0&&j<mesh.v.length/8));
  assert.ok(mesh.v.every(Number.isFinite));
}
for(const m of people){
  const parts=new Set();
  for(let j=0;j<m.v.length;j+=8){
    const code=m.v[j+6],part=code%32;
    assert.ok(code>=8388608 && Math.fround(code)===code && code<=16777215);
    assert.ok(m.v[j+7]>=0 && m.v[j+7]<=2);
    parts.add(part);
  }
  for(const p of [0,1,2,3,4,5])assert.ok(parts.has(p));
}
assert.equal(houses.ranges.length,6);
assert.ok(houses.ranges.slice(1).every(r=>r.count/3<2100));
assert.match(PEOPLE,/localPaint/);
assert.match(HOUSES,/localPaint/);
for(const shader of [BEASTS,SMALL])assert.doesNotMatch(shader,/tVillage/);
for(const shader of [PEOPLE,HOUSES])assert.doesNotMatch(shader,/\bdiscard\s*;/);
const sort=new HomeRows(8);
const rows=new Float32Array(8*16);
for(let i=0;i<8;i++){rows[16*i]=i;rows[16*i+7]=[6,1,0,5,2,3,1,1][i];}
rows[6*16+2]=110;rows[7*16+9]=.6;
const result=sort.sort(rows,8,0,0,0);
assert.deepEqual(Array.from(sort.ends),[3,4,5,6,7,8]);
assert.deepEqual(Array.from(result.filter((x,i)=>!(i%16))),[3,6,7,2,1,4,5,0]);
assert.equal(result,sort.sort(rows,1,100,0,0));
// Near walls and separated wall pieces select the same material at all
// three distances. Keep both clipping planes intact when batching by mesh.
const lod=Uint8Array.from(await readFile(new URL('assets/village-lods.bin',site))).buffer;
assert.throws(()=>addHomeLods(houses,lod.slice(0,-2)));
assert.equal(houses.ranges.length,6);
const vertices=houses.v;
addHomeLods(houses,lod);
assert.equal(houses.v,vertices);
assert.equal(houses.ranges.length,16);
// All tiers must keep the same atlas layer across a triangle. The
// fragment shader reads that layer to distinguish props, tile and straw.
for(const {start,count} of houses.ranges.slice(1)) {
  const sheet=i=>houses.v[8*houses.idx[i]+6]>>>20;
  for(let i=start;i<start+count;i+=3){
    assert.ok(sheet(i)>=1 && sheet(i)<=3);
    assert.equal(sheet(i),sheet(i+1));
    assert.equal(sheet(i),sheet(i+2));
  }
}
for(const shader of [HOUSES,HOUSES_CUT]){
  assert.ok(shader.includes(housePalette));
  const paint=shader.indexOf('let paint=localPaint(');
  const finish=shader.indexOf(houseFinish);
  assert.ok(paint>=0 && paint<finish && finish<shader.indexOf('let soot =',finish));
}
assert.ok(FAR_HOUSES.includes(housePalette));
assert.doesNotMatch(FAR_HOUSES,/tArtNrm|tVillage/);
for(let i=6;i<16;i++){
  const {count,start}=houses.ranges[i];
  assert.ok(count<=3*(i>10?250:600));
  const near=houses.ranges[(i-1)%5+1];
  const set=new Set(houses.idx.slice(near.start,near.start+near.count));
  assert.ok(houses.idx.slice(start,start+count).every(v=>set.has(v)));
}
const intact=new HomeRows(8,16,3),split=new HomeRows(8,24,3);
const parts=new Float32Array(24*8);
for(let i=0;i<8;i++){
  parts.set(rows.subarray(i*16,i*16+16),i*24);
  for(let j=16;j<24;j++)parts[i*24+j]=100*i+j;
}
for(const y of [0,200,410]){
  const a=intact.sort(rows,8,0,y,0),b=split.sort(parts,8,0,y,0);
  assert.deepEqual(split.slot,intact.slot);
  assert.equal(intact.ends[0],1);
  assert.equal(intact.slot[0],y===0?5:y===200?10:15);
  for(let i=0;i<8;i++){
    assert.deepEqual(a.subarray(i*16,i*16+16),b.subarray(i*24,i*24+16));
    for(let j=16;j<24;j++)assert.equal(b[24*i+j],100*b[24*i]+j);
  }
}
assert.equal(split.ends.at(-1),8);
// Two prairie rows with the same gameplay style and different seeds
// must retain the selected model after a cut and on both LOD changes.
for(const [seed,model] of [[.16,3],[.23,2]]) {
  rows[7]=2; rows[8]=seed; parts.set(rows.subarray(0,16));
  for(const [tier,d] of [0,140,350].entries()){
    intact.sort(rows,1,0,d,0);
    split.sort(parts,1,0,d,0);
    assert.equal(intact.slot[0],model+5*tier);
    assert.equal(split.slot[0],intact.slot[0]);
  }
}
assert.deepEqual(Array.from(sort.ends),[1,1,1,1,1,1]);
const pose=new Float32Array(48);
for(let i=0;i<4;i++){pose[47]=(i&1)*512;pose[5]=i>1?.05:0;assert.equal(localOutfit(pose,0),i);}
const orig=globalThis.fetch, warn=console.warn;
try{
  globalThis.fetch=async()=>({ok:false,status:404});console.warn=()=>{};
  assert.equal(await loadVillage({}),null);
}finally{globalThis.fetch=orig;console.warn=warn;}
globalThis.location={search:'?homes=0'};
assert.equal((await import('../../src/core/mobile.js?previous')).homes,false);

// Original animated Quaternius downloads, pinned before the static study.
const animals={
  Stag:'C8AF00556B3419D94602C5072C97AD78BC9C17A382B7D7C9646AC08658FD297F',
  Deer:'8879D3751CC1C99973A6BC57F73E86588F10EEE203184536DF835925391B49F1',
  Wolf:'6873EAFA455A69A97AD512ECD23A8735492CE0C384F511F7320C12CB22D8248E',
  Horse:'9B77DD73A78F90542506D352CAE80BA9E552F4DC6E86AF64B7F0A82A3ED82B1D'
};
for(const [name,digest] of Object.entries(animals)){
  const glb=await readFile(new URL('wildlife/'+name+'.glb',site));
  assert.equal(createHash('sha256').update(glb).digest('hex').toUpperCase(),digest);
}
