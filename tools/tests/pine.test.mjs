import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { pineTrial, readPine, unpackPine, firCrown, firClose, PINE_STEM } from '../../src/gpu/pine.js';

const asset = new URL('../../site/assets/',import.meta.url);
const [original,fuller,notice] = await Promise.all([readFile(new URL('pine-v1.bin',asset)),readFile(new URL('pine-v2.bin',asset)),readFile(new URL('pine-credits.txt',asset),'utf8')]);
for (const word of ['LOLIPOP','creativecommons.org/licenses/by/4.0','Vestige','simplified']) assert.ok(notice.includes(word));
for (const map of ['desert','jungle','prairie','snow']) {
  assert.equal(pineTrial(map,new URLSearchParams('pine=1')),map==='snow');
  for(const search of ['','pine=0','pine=1&trees=block'])assert.ok(!pineTrial(map,new URLSearchParams(search)));
}
// The dawn look brings the pines with it, typed in the address or on by itself as in the normal game.
assert.ok(pineTrial('snow',new URLSearchParams('dawn=1')));
assert.ok(pineTrial('snow',new URLSearchParams(''),true));
for(const search of ['pine=0','trees=block'])assert.ok(!pineTrial('snow',new URLSearchParams(search),true));
assert.ok(!pineTrial('prairie',new URLSearchParams(''),true));
for(const data of [original,fuller]){
  const canopy=data===fuller;
  assert.ok(data.length<(canopy?1200000:700000));
  for(const n of [1,62,96,1701,data.length-1])assert.throws(()=>unpackPine(data.subarray(0,n)));
  const corrupt=Buffer.from(data);
  corrupt.writeUInt32LE(999999,4);
  assert.throws(()=>unpackPine(corrupt));
  const { close,mid,images,canopy:version2 } = unpackPine(data);
  assert.equal(images.length,canopy?18:9);
  assert.equal(version2,canopy);
  for (const m of [close,mid]) {
    const cardOffset = m===mid?2:0;
    assert.ok(m.idx.length/3<=(m===mid?106:730));
    const heights=[];
    for(let i=0;i<m.idx.length;i++){
      const j=m.idx[i]*10,v=m.v;
      assert.ok(v[j+6]>=0 && v[j+6]<=1);
      assert.ok(Math.abs(1-Math.hypot(v[j+3],v[j+4],v[j+5]))<.001);
      assert.equal(Math.floor(v[j+7]),i<m.trunk?4:5);
      if(i<m.trunk) {assert.equal(v[j+8],-1);heights.push(v[j+1]);}
      else {
        assert.ok(v[j+8]>=0 && v[j+8]<=1);
        const offset=canopy&&m===close&&i>=m.idx.length-24?2:canopy&&m===mid&&i>=m.idx.length-24?4:cardOffset;
        assert.ok(v[j+9]>=offset && v[j+9]<=1+offset);
      }
    }
    assert.ok(Math.min(...heights)<.25 && Math.max(...heights)>8);
  }
  const pictures=await Promise.all(images.map(bytes=>sharp(bytes).removeAlpha().raw().toBuffer({resolveWithObject:true})));
  for(const {info} of pictures)assert.deepEqual([info.width,info.height,info.channels],[512,512,3]);
  // Every angle must contain an actual cutout, including the overhead cells.
  for(const [index,side] of [[2,1],[5,2],[8,8],[11,2],[14,8],[17,8]].slice(0,canopy?6:3)){
    const a=pictures[index].data,n=512/side;
    for(let y=0;y<512;y+=n)for(let x=0;x<512;x+=n){
      let coverage=0;
      for(let v=y;v<y+n;v++)for(let u=x;u<x+n;u++)if(a[(v*512+u)*3]>108)coverage++;
      assert.ok(coverage>n*n*.01 && coverage<n*n*.94,`layer ${index} cell ${x} ${y} coverage ${coverage}`);
    }
  }
  const decoded=await readPine(async path=>{
    assert.equal(path,canopy?'./assets/pine-v2.bin':'./assets/pine-v1.bin');
    return new Uint8Array(data);
  },async(_,size)=>size,1024,512,canopy);
  assert.deepEqual(Object.keys(decoded.foliage),canopy?['2','4','5']:['2','5']);
  assert.deepEqual(Object.keys(decoded.far),canopy?['1','5','6']:['1']);
  for(const t of Object.values(decoded.foliage))assert.deepEqual(t,[1024,1024,1024]);
  for(const t of Object.values(decoded.far))assert.deepEqual(t,[512,512,512]);
  if(canopy)for(const larch of [true,false]){
    const m=firCrown({v:Array(30).fill(0),idx:[0,1,2,2,1,0],trunk:3},mid,larch);
    assert.equal(m.idx.length,63);
    assert.ok(m.v.every(Number.isFinite));
    assert.deepEqual(m.idx.slice(0,3),[0,1,2]);
    for(const i of m.idx.slice(3)){
      assert.ok(i>=3 && i*10<m.v.length);
      assert.equal(Math.floor(m.v[i*10+7]),larch?21:19);
      const offset=i>=m.v.length/10-9?4:2;
      assert.ok(m.v[i*10+9]>=offset && m.v[i*10+9]<=offset+1);
    }
  }
}
assert.equal(await readPine(async()=>null,()=>assert.fail(),512,512),null);
// The offline lighting bake may change only exposure, never coverage or
// mesh data. Check the actual notebook inputs shipped with this version.
const [input,notebook]=await Promise.all([
  readFile(new URL('../colab/snow-surfaces.gz',import.meta.url)),
  readFile(new URL('../colab/snow-canopy.ipynb',import.meta.url),'utf8')
]);
const raw=gunzipSync(input).subarray(3*512*512*3*2);
const code=JSON.parse(notebook).cells.flatMap(c=>c.source).join('');
for(const item of [notice,input,raw])assert.ok(code.includes(createHash('sha256').update(item).digest('hex')));
const base=unpackPine(raw), lit=unpackPine(fuller);
assert.deepEqual(lit.close,base.close);
assert.deepEqual(lit.mid,base.mid);
for(let i=0;i<18;i++){
  if(![8,14,17].includes(i)){assert.deepEqual(lit.images[i],base.images[i]);continue;}
  const [a,b]=await Promise.all([base,lit].map(pack=>sharp(pack.images[i]).removeAlpha().raw().toBuffer()));
  let changed=0;
  for(let j=0;j<a.length;j+=3){
    assert.equal(a[j],b[j]);
    assert.equal(a[j+2],b[j+2]);
    if(a[j]>108&&a[j+1]!==b[j+1])changed++;
  }
  assert.ok(changed>10000);
}
// The near fir and larch: their own trunk, the pine's boughs, and the outline of the middle one they turn into.
{
  const {close,mid}=unpackPine(fuller);
  const own=()=>{
    const v=[],ring=(y,r)=>{for(let i=0;i<4;i++)v.push(r*Math.cos(i*1.571),y,r*Math.sin(i*1.571),0,1,0,0,18.3,-1,0);};
    ring(0,.6);ring(19,.05);
    return {v,idx:[0,4,5, 1,5,6, 2,6,7, 3,7,4, 0,1,2],trunk:12};
  };
  for(const larch of [false,true]){
    const near=firClose(own(),close,larch),far=firCrown(own(),mid,larch);
    assert.deepEqual(near.idx.slice(0,12),own().idx.slice(0,12));
    assert.ok(near.idx.length/3<760 && Math.max(...near.idx)<near.v.length/10);
    const box=m=>{let top=0,low=99,wide=0;for(let i=m.trunk;i<m.idx.length;i++){
      const j=m.idx[i]*10;top=Math.max(top,m.v[j+1]);low=Math.min(low,m.v[j+1]);wide=Math.max(wide,Math.hypot(m.v[j],m.v[j+2]));}
      return [top,low,wide];};
    const a=box(near),b=box({...far,trunk:12});
    assert.ok(Math.abs(a[0]-b[0])<1.1 && Math.abs(a[1]-b[1])<1.1,`crown ${a} against ${b}`);
    for(let i=0;i<near.idx.length;i++){
      const j=near.idx[i]*10,wood=i<near.trunk;
      assert.equal(Math.floor(near.v[j+7]),(larch?20:18)+(i<12?-2*larch:wood?0:1));
      if(!wood)assert.ok(near.v[j+9]>=6 && near.v[j+9]<10);
    }
  }
  assert.ok(PINE_STEM>.5 && PINE_STEM<.7);
}
