import assert from 'node:assert/strict';
import {WorldStream,movePlants} from '../../src/world/stream.js';
import {CHUNK} from '../../src/world/scatter.js';

const size=768;
function plants(n,name='oak'){
  const data=new Float32Array(n*4);
  for(let i=0;i<n;i++){
    data[4*i]=(53*i)%size;
    data[4*i+1]=(23*i)%size;
    data[4*i+2]=i%5===0?0:.5+(i%11)/16;
    data[4*i+3]=(i%999)/999;
  }
  const runs=[];
  for(let k=0;k<n;k+=601)runs.push(k,Math.min(601,n-k),0,0);
  return {data,kinds:[{name,chunks:new Float32Array(runs)}],chunk:CHUNK};
}

// Independent stable bucket order. Include cut trees (zero scale), exact
// borders, entering species and the empty source in the check.
const source=plants(56323),before=source.data.slice();
const extra=[{pl:plants(2338),ox:384,oz:384},{pl:plants(620,'birch'),ox:0,oz:0},{pl:null,ox:0,oz:0}];
for(const [dx,dz] of [[384,0],[0,-384],[-384,384],[0,0]]){
  const expected=[],rows=[];
  for(const name of ['oak','birch']){
    const buckets=new Map();
    for(const {pl,ox,oz} of [{pl:source,ox:-dx,oz:-dz},...extra]){
      if(pl?.kinds[0].name!==name)continue;
      const data=pl.data;
      for(let i=0;i<data.length;i+=4){
        const x=data[i]+ox,z=data[i+1]+oz;
        if(x<0||x>=size||z<0||z>=size)continue;
        const key=Math.floor(z/CHUNK)*8+Math.floor(x/CHUNK);
        if(!buckets.has(key))buckets.set(key,[]);
        buckets.get(key).push(x,z,data[i+2],data[i+3]);
      }
    }
    const chunks=[];
    for(const key of [...buckets.keys()].sort((a,b)=>a-b)){
      const bucket=buckets.get(key);
      chunks.push(expected.length/4,bucket.length/4,(key%8+.5)*CHUNK,((key>>3)+.5)*CHUNK);
      expected.push(...bucket);
    }
    rows.push({name,chunks:new Float32Array(chunks)});
  }
  assert.deepEqual(movePlants(source,dx,dz,size,extra),{data:new Float32Array(expected),kinds:rows,chunk:CHUNK});
}

const stream=new WorldStream({id:'jungle',size,n:256},0,0,()=>({}));
stream._incoming=()=>[];
const map={plants:source,sources:[]};
const old=stream.prepare(map,384,0,true);
assert.equal(stream.ahead(map,384,0,-1),false);
assert.ok(old.work&&!old.plants);
const pre=stream.prepare(map,0,384,true);
let frames=0;
while(pre.work){
  stream.ahead(map,0,384,-1);
  assert.ok(++frames<100);
}
assert.ok(frames>5);
assert.ok(old.work&&!old.plants);
assert.deepEqual(pre.plants,movePlants(source,0,384,size,[]));
assert.deepEqual(source.data,before);
console.log('Plant order, chunk positions, cancelled moves and per-frame batches verified.');
