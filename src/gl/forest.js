import * as T from 'three';
import {InstancedMesh2} from '@three.ez/instanced-mesh';
import {phaseOn,lowLod} from '../core/mobile.js';

const trees=__TREES__;
function meshLevel({vertices,indices,colors}){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices); g.computeVertexNormals(); return g;
}
// Paint the generated crown once, from its actual silhouette, for one distant quad.
function card(model){
  const image=document.createElement('canvas');
  image.width=image.height=128;
  const ctx=image.getContext('2d'), {vertices:v,indices,colors}=model;
  for(let i=0;i<indices.length;i+=3){
    ctx.beginPath();
    for(let j=i;j<i+3;j++){
      const n=indices[j]*3;
      ctx.lineTo(64+v[n]*10,128-v[n+1]*10);
    }
    ctx.fillStyle=new T.Color().fromArray(colors,indices[i]*3).getStyle();
    ctx.fill();
  }
  const tex=new T.CanvasTexture(image);tex.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map:tex,alphaTest:.38,side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 across=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));
      vec3 transformed=across*position.x+vec3(0.,position.y,0.);
    `);
  };
  return mat;
}
export function forest(scene,map,renderer){
  if(!map.plants||!phaseOn(3,'foliage'))return;
  const {data,kinds}=map.plants;
  const rows=[], cold=map.meta.id==='snow';
  // Deterministic sample across the full playable window. Tiny ground vegetation is
  // encoded into the terrain colours in this mode.
  let seen=0;
  for(const {name,chunks} of kinds){
    if(!/^(pine|thorn|oak|douglas|larch|birch|ponderosa|broadleaf|kapok|.*palm)$/.test(name))continue;
    for(let j=0;j<chunks.length;j+=4){
      for(let i=chunks[j];i<chunks[j]+chunks[j+1];i++){
        const k=i*4;
        if(data[k+2]<=0)continue;
        const at=seen<12000?seen:Math.floor(data[k+3]*(seen+1));
        if(at<12000)rows[at]=k;
        seen++;
      }
    }
  }
  if(!rows.length)return;
  const model=trees[+cold], near=meshLevel(model[0]), mid=meshLevel(model[1]);
  const far=new T.PlaneGeometry(12.8,12.8).translate(0,6.4,0);
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const batch=new InstancedMesh2(near,mat,{capacity:rows.length,renderer});
  batch.addLOD(mid,mat,lowLod?24:40,.1);
  batch.addLOD(far,card(model[0]),lowLod?60:108,.1);
  batch.addShadowLOD(mid,0);
  batch.addShadowLOD(far,40,.1);
  batch.addInstances(rows.length,(item,i)=>{
    const k=rows[i],x=data[k],z=data[k+1];
    item.position.set(x,map.solidAt(x,z)-.18,z);
    item.scale.setScalar(data[k+2]*(cold?1.25:.9));
  });
  batch.computeBVH({margin:0});
  scene.add(batch);
}
