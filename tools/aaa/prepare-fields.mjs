// node tools/aaa/prepare-fields.mjs path/to/polypizza-stylized-nature-gltf
// Quaternius, Stylized Nature MegaKit (CC0). Files archived in
// https://github.com/petroulacl/fps-buildings-env-kit/tree/1dd8e932402deb82422920df2e7fd079391e55d3/environment/vegetation/polypizza-stylized-nature-gltf
import {NodeIO} from '@gltf-transform/core';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const io=new NodeIO();
async function shape(file) {
  const doc=await io.read(join(process.argv[2],file+'.glb'));
  const mesh=doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const attr=mesh.getAttribute('POSITION');
  return {p:Array.from({length:attr.getCount()},(_,i)=>attr.getElement(i,[])),idx:mesh.getIndices().getArray()};
}

// Each connected component is a single arching blade. Preserve the root,
// midrib bend, tip and ribbon orientation in place of the full mesh.
function blades({p,idx}) {
  const parent=p.map((_,i)=>i);
  function root(i) { while(i!==parent[i]) i=parent[i]; return i; }
  for(let j=0;j<idx.length;j+=3) {
    const r=root(idx[j]);
    parent[root(idx[j+1])]=r;
    parent[root(idx[j+2])]=r;
  }
  const groups=new Map();
  p.forEach((point,i)=>{
    const id=root(i);
    if (!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(point);
  });
  const scale=1/Math.max(...p.map(v=>v[1]));
  return Array.from(groups.values(),g=>{
    g.sort((a,b)=>a[1]-b[1]);
    const [a,b]=g,tip=g.at(-1),h=tip[1]-a[1];
    const centre=g.filter(v=>Math.abs((v[1]-a[1])/h-.52)<.18);
    const avg=i=>centre.length?centre.reduce((s,v)=>s+v[i],0)/centre.length:(a[i]+tip[i])/2;
    const az=Math.atan2(b[2]-a[2],b[0]-a[0]);
    return [(a[0]+b[0])*.5*scale,(a[2]+b[2])*.5*scale,avg(0)*scale,avg(2)*scale,tip[0]*scale,tip[2]*scale,h*scale,az];
  }).filter(b=>b[6]>.25).sort((a,b)=>b[6]-a[6]);
}
function cup({p,idx}) {
  const rim=p.filter(a=>a[1]>.05);
  if(rim.length!==idx.length/3) throw Error('Expected a radial cup');
  return rim.sort((a,b)=>Math.atan2(a[2],a[0])-Math.atan2(b[2],b[0])).flat();
}
const [tall,thin,petal]=await Promise.all(['Tall Grass','Grass Wispy','Flower Petal-eVE0j49ux9'].map(shape));
const forms={tall:blades(tall),thin:blades(thin),cup:cup(petal)};
await writeFile('src/gpu/meadow-shapes.json',JSON.stringify(forms,(_,n)=>typeof n==='number'?Math.round(n*1000):n)+'\n');
console.log(forms.tall.length,forms.thin.length,forms.cup.length/3);
