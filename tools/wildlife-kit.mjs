// Offline flower rebake. See notes/wildlife.md for the pinned Kenney GLB.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
function readGLB(filename,sha) {
  const b=fs.readFileSync(filename);
  const hash=createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
  if (hash!==sha) throw Error("Expected the source revision in notes/wildlife.md");
  const n=b.readUInt32LE(12), json=JSON.parse(b.toString('utf8',20,20+n));
  function arr(i){
    const a=json.accessors[i],v=json.bufferViews[a.bufferView];
    const t={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    if (v.byteStride) throw Error('interleaved');
    return new t(b.buffer,b.byteOffset+28+n+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC3:3,SCALAR:1}[a.type]));
  }
  function mesh(p){return {pos:arr(p.attributes.POSITION),indices:arr(p.indices),norm:arr(p.attributes.NORMAL)}}
  return {json,mesh};
}

const flowerPath=process.argv[2];
function compact(index,transform) {
  const vertices=[],map=new Map(),faces=[];
  for(const i of index){
    const p=transform(i).map(n=>Math.round(n*1000));
    const key=p.join(',');
    if(!map.has(key)){map.set(key,vertices.length/3);vertices.push(...p);}
    faces.push(map.get(key));
  }
  return {vertices,faces};
}
// Keep just the upper ring of the cup. The game supplies its own moving
// stem, disc and wind. Fit this rim to the same 12 triangle petal budget.
const flower=readGLB(flowerPath,'2497d41b21201cf79549099a94a936e28236bdd7');
const petal=flower.json.meshes[0].primitives.find(p=>flower.json.materials[p.material].name==='colorPurple');
const p=flower.mesh(petal),upper=[];
for(let i=0;i<p.indices.length;i+=3) {
  if(p.norm[p.indices[i]*3+1]>.5) upper.push(p.indices[i],p.indices[i+1],p.indices[i+2]);
}
const cup=compact(upper,i=>{
  const y=p.pos[3*i+1]-.157;
  const r=y<.01 ? .18 : .0715; // Close the ring against the existing seed disc.
  return [(p.pos[3*i]-.0045)/r,y/.0715,p.pos[3*i+2]/r];
});
if (cup.faces.length!==36) throw Error('Unexpected petal geometry');
fs.writeFileSync('src/gpu/wildlife-meshes.json',JSON.stringify({cup})+'\n');
