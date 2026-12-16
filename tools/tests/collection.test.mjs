import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import {NodeIO} from '@gltf-transform/core';
import {EXTTextureWebP} from '@gltf-transform/extensions';

const path=new URL('../../site/collection/',import.meta.url);
const names=(await readdir(path)).filter(s=>s.endsWith('.glb'));
const io=new NodeIO().registerExtensions([EXTTextureWebP]);
assert.equal(names.length,24);
const counts={};
for (const name of names) {
  const data=await readFile(new URL(name,path));
  assert.ok(data.byteLength<2500000);
  const doc=await io.readBinary(data),root=doc.getRoot();
  assert.match(root.getAsset().copyright,/Wildfire Games|LOLIPOP|Poly Haven|Anthony Schemel/);
  let tris=0;
  for (const m of root.listMeshes())for(const p of m.listPrimitives()){
    const uv=p.getAttribute('TEXCOORD_0');
    assert.ok(uv && uv.getCount()===p.getAttribute('POSITION').getCount(),name);
    assert.ok(p.getMaterial().getBaseColorTexture());
    tris+=(p.getIndices()||uv).getCount()/3;
  }
  counts[name]=tris;
  assert.ok(tris>0 && tris<=15000);
  for(const texture of root.listTextures()){
    const meta=await sharp(texture.getImage()).metadata();
    assert.ok(meta.width<=1024 && meta.height<=1024);
    assert.equal(meta.format,'webp');
  }
}
for (const t of ['maple','pine','fir'])assert.ok(counts[t+'-near.glb']>counts[t+'.glb']*2);
