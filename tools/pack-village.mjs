// Rebuild the close-range WebGPU asset from the licensed GLBs. See notes/collection.md.
// No glTF parser, rig solver or image resizer runs on the phone.
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {NodeIO} from '@gltf-transform/core';
import {EXTTextureWebP} from '@gltf-transform/extensions';
import sharp from 'sharp';

const io=new NodeIO().registerExtensions([EXTTextureWebP]);
const root=new URL('../site/',import.meta.url);
const names=['farmer','weaver','herder','dyer','adobe','lodge','courtyard','hall','cottage'];
const docs=await Promise.all(names.map(n=>io.read(fileURLToPath(new URL('collection/'+n+'.glb',root)))));
const clamp=x=>Math.min(1,Math.max(0,x));
const layers=[[],[],[],[]];
const placed=new Set();
async function tile(mat,rect) {
  const [layer,left,top,w,h]=rect;
  const data=mat.getBaseColorTexture().getImage();
  if(placed.has(rect))return;
  placed.add(rect);
  const input=await sharp(data).removeAlpha().resize(w-8,h-8,{fit:'fill'})
    .extend({left:4,right:4,top:4,bottom:4,extendWith:'copy'}).png().toBuffer();
  layers[layer].push({input,left,top});
}
// layer, x, y, width, height. Copy the boundary texels as a gutter.
const timber=[1,0,0,512,512], props=[3,0,256,256,256], trim=[3,256,256,256,256];
const tiles=names.map((_,i)=>[[0,(i&1)*256,(i>>1)*192,256,192],[0,i*128,384,128,128]]);
tiles[4]=[[3,0,0,256,256]];
tiles[5]=tiles[7]=[timber,props,trim];
tiles[6]=[[2,0,0,512,512]];
tiles[8]=[[3,256,0,256,256],props];
// Style, source wall spans and target size in the game's local frame. Source
// meshes include underground foundations, steps and overhanging roof beams.
const fit=[
  [0,13,13,6,5,3.46], [1,9.7,10.8,6,5,4.35], [2,17.5,13.1,7,5.5,4.96],
  [3,9.7,10.8,9,12,7.1], [6,10.2,10.2,5,5,3.75]
];
function skin(i,head,x,y,z) {
  const s=x<0?-1:1, ax=Math.abs(x),skirt=i&1;
  // Same bind pose and elbow, knee and ankle pivots as the game's PeoplePoser.
  // A connected skirt blends both moving legs in the vertex shader.
  let part=0, weight=clamp((y-.94)/.38);
  if(head || y>1.515) {part=1;weight=0;}
  else if (y>.79 && ax>(y<1.01?.209:y<1.29?.17:.153) && y<1.492) {
    part=s<0?4:5;weight=clamp((1.21-y)/.18);
    const hand=clamp((1.29-y)/.39);
    x-=s*.054*hand;y-=.055*hand;z+=.04*hand;
  } else if(y<.92) {
    if(skirt && y>.155) {part=8;weight=clamp((.97-y)/.51);}
    else {part=s<0?2:3;weight=clamp((.58-y)/.16)+clamp((.15-y)/.095);}
  }
  return [x,y,z,part,weight];
}
const chunks=[Buffer.from('HOM1')];
for(const [i,doc] of docs.entries()){
  const human=i<4;
  const parts=doc.getRoot().listMeshes().flatMap(m=>m.listPrimitives());
  const peak=parts[0].getAttribute('POSITION').getMax([])[1];
  const v=[],idx=[],seen=new Map();
  for(const p of parts){
    const mat=p.getMaterial(),slot=Number(mat.getName().at(-1)),rect=tiles[i][slot];
    await tile(mat,rect);
    const [layer,left,top,w,h]=rect;
    const pos=p.getAttribute('POSITION'),norm=p.getAttribute('NORMAL'),uv=p.getAttribute('TEXCOORD_0'),ix=p.getIndices();
    const count=ix?ix.getCount():pos.getCount();
    for(let j=0;j<count;j++) {
      const k=ix?ix.getScalar(j):j;
      let [x,y,z]=pos.getElement(k,[]);
      const [u,t]=uv.getElement(k,[]);
      let part,weight,packed;
      const px=left+4.5+clamp(u)*(w-9), py=top+4.5+clamp(t)*(h-9);
      const b=Buffer.alloc(16);
      if(human) {
        [x,y,z,part,weight]=skin(i,slot,-x*.412,y*.412,-z*.412);
        const [a,c,d]=norm.getElement(k,[]);
        b.writeInt8(Math.round(-127*a),6);b.writeInt8(Math.round(127*c),7);b.writeInt8(Math.round(-127*d),8);
        b[9]=part;b[10]=Math.round(100*weight);
        packed=Math.floor(px)+512*Math.floor(py);
      } else {
        const [style,sw,sd,W,D,H]=fit[i-4];
        x=-x*W/sw;z=-z*D/sd;y=y*H/peak;
        b[6]=style;
        b[7]=y<-.48?1:0;
        b[8]=y>H*(style===0?.66:.46)?1:0;
        packed=Math.round(px*2)+1024*Math.round(py*2)+1048576*layer;
      }
      for(const [j,n] of [x,y,z].entries())b.writeInt16LE(Math.round(n*(human?12000:3000)),2*j);
      b.writeUInt32LE(packed,12);
      const key=b.toString('hex');
      if(!seen.has(key)){seen.set(key,v.length);v.push(b);}
      idx.push(seen.get(key));
    }
  }
  if(v.length>65535 || idx.length>65535 || idx.length%3)throw Error('Mesh exceeds u16 budget');
  const head=Buffer.alloc(4);
  head.writeUInt16LE(v.length);head.writeUInt16LE(idx.length,2);
  chunks.push(head,...v,Buffer.from(Uint16Array.from(idx).buffer));
  console.log(names[i],v.length,'vertices',idx.length/3,'triangles');
}
// Each row contains a 512px base with all smaller levels stacked to its right.
const strip=[];
for(const [layer,tiles] of layers.entries()){
  const sheet=await sharp({create:{width:512,height:512,channels:3,background:'#867764'}}).composite(tiles).png().toBuffer();
  for(let size=512;size>=1;size>>=1) {
    strip.push({input:await sharp(sheet).resize(size,size).png().toBuffer(),
      left:size===512?0:512,top:layer*512+(size===512?0:512-2*size)});
  }
}
chunks.push(await sharp({create:{width:768,height:2048,channels:3,background:'#867764'}})
  .composite(strip).webp({quality:93,effort:6}).toBuffer());
const pack=Buffer.concat(chunks);
await writeFile(new URL('assets/village-v1.bin',root),pack);
console.log('village-v1.bin',pack.length,'bytes');
