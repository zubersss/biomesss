// Adapt the upper surfaces of two CC0 Quaternius flowers. Their centres
// and stems are animated by the existing instanced flower shader.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {NodeIO} from '@gltf-transform/core';
import {Matrix4,Vector3} from 'three';
const io=new NodeIO(), shapes=[];
for(const [name,hash] of [['Flower_3','b9088996007dd4e100d32f28037d875f39e218a8'],['Flower_4','e377e7d25d9c32d8ff6f92ca993f869ac56ac8ac']]){
  const data=await readFile(join(process.argv[2],name+'.glb'));
  if(createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex')!==hash)throw Error(name);
  const doc=await io.readBinary(data), tris=[];
  for(const n of doc.getRoot().listNodes())if(n.getMesh())for(const p of n.getMesh().listPrimitives()){
    if(p.getMaterial().getName()!=='Cyan')continue;
    const v=p.getAttribute('POSITION'), m=new Matrix4().fromArray(n.getWorldMatrix());
    const pos=i=>new Vector3().fromArray(v.getElement(i,[])).applyMatrix4(m);
    const idx=p.getIndices().getArray();
    for(let i=0;i<idx.length;i+=3){
      const a=pos(idx[i]),b=pos(idx[i+1]),c=pos(idx[i+2]);
      const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if(normal.y>.30)tris.push([a,b,c]);
    }
  }
  const all=tris.flat();
  const extent=k=>[Math.min(...all.map(p=>p[k])),Math.max(...all.map(p=>p[k]))];
  const avg=([a,b])=>(a+b)/2;
  const x=avg(extent('x')),z=avg(extent('z')),y=extent('y')[0];
  const radius=Math.max(...all.map(p=>Math.hypot(p.x-x,p.z-z)));
  const faces=tris.map(t=>t.flatMap(p=>[p.x-x,p.y-y,p.z-z].map(c=>Math.round(1000*c/radius))));
  const rings=Array.from({length:4},()=>[]);
  for(const t of faces){
    const area=(t[5]-t[2])*(t[6]-t[0])-(t[3]-t[0])*(t[8]-t[2]);
    if(area<18500 || Math.max(...[0,3,6].map(i=>Math.hypot(t[i],t[i+2])))<390)continue;
    const quadrant=(Math.round(Math.atan2(t[2]+t[5]+t[8],t[0]+t[3]+t[6])*2/Math.PI)+4)%4;
    rings[quadrant].push(t);
  }
  console.log(name,rings.map(a=>a.length));
  shapes.push(rings);
}
await writeFile('src/gpu/petals.json',JSON.stringify(shapes)+'\n');
