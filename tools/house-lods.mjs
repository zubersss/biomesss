// Run with node tools/house-lods.mjs from the repository root.
// Keep the original vertices, colours, UV charts and roof codes. Only
// replace the index range for a house at middle and far distances.
import {readFile,writeFile} from 'node:fs/promises';
import {MeshoptSimplifier as opt} from 'meshoptimizer';
import {unpackVillage} from '../src/gpu/homes.js';
await opt.ready;
const source=await readFile('site/assets/village-v1.bin');
const {houses:{v,idx,ranges}}=unpackVillage(Uint8Array.from(source).buffer);
const pos=Float32Array.from(v);
const attr=new Float32Array(v.length/8*5);
for(let i=0;i<pos.length/8;i++){
  const uv=v[8*i+6];
  attr.set([(uv&1023)/1024,((uv>>10)&1023)/1024,uv>>>20,v[8*i+5],v[8*i+3]],i*5);
}
const out=[0x484c,1,v.length/8,idx.length];
for(const [budget,err] of [[565,.035],[185,.083]]){
  for(let i=1;i<ranges.length;i++){
    const {start,count}=ranges[i];
    const base=Uint32Array.from(idx.slice(start,start+count));
    const [faces,error]=opt.simplifyWithAttributes(base,pos,8,attr,5,[.08,.08,1,.18,.25],null,
      budget*3,err,['Sparse','Prune','Permissive']);
    if(!faces.length||faces.length%3||faces.length>count)throw Error('empty or invalid building');
    for(let k=0;k<faces.length;k+=3){
      const tile=a=>v[8*faces[a]+6]>>>20;
      if(tile(k+1)!==tile(k)||tile(k+2)!==tile(k))throw Error('material seam');
    }
    out.push(faces.length,...faces);
    console.log(i,count/3,faces.length/3,error.toFixed(4));
  }
}
if(out.some(v=>v<0||v>65535))throw Error('index overflow');
const file=Buffer.alloc(2*out.length);
out.forEach((v,i)=>file.writeUInt16LE(v,2*i));
await writeFile('site/assets/village-lods.bin',file);
