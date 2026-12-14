// Offline conversion of the supplied uncompressed glTF 2.0 binary. Runtime needs only the packed asset.
// node tools/pack-traveller.mjs <glb> <path to meshoptimizer 1.3 index.js> <python with numpy and OpenImageIO>
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
const [source, meshopt, python] = process.argv.slice(2);
const { MeshoptSimplifier: S, MeshoptEncoder: E } = await import(pathToFileURL(resolve(meshopt)));
await Promise.all([S.ready, E.ready]);
const raw = readFileSync(source), len = raw.readUInt32LE(12);
assert.equal(raw.toString('ascii',0,4),'glTF');
const doc = JSON.parse(raw.toString('utf8',20,20+len)), bin = raw.subarray(28+len);
function accessor(i) {
  const a=doc.accessors[i], b=doc.bufferViews[a.bufferView];
  assert(!b.byteStride && !a.sparse && !b.extensions);
  const C=({5126:Float32Array,5123:Uint16Array,5121:Uint8Array,5125:Uint32Array})[a.componentType];
  return new C(bin.buffer,bin.byteOffset+(a.byteOffset||0)+(b.byteOffset||0),a.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16})[a.type]);
}
const prim=doc.meshes[0].primitives[0], attrs=prim.attributes;
const pos=accessor(attrs.POSITION), normal=accessor(attrs.NORMAL), uv=accessor(attrs.TEXCOORD_0);
const tangent=accessor(attrs.TANGENT), joint=accessor(attrs.JOINTS_0), weight=accessor(attrs.WEIGHTS_0);
const indices=accessor(prim.indices);
const skin=doc.skins[0], nodes=skin.joints, ibm=accessor(skin.inverseBindMatrices);
const names=nodes.map(id=>doc.nodes[id].name.replace('mixamorig:',''));
assert.equal(nodes.length,24);
assert.equal(names[0],'Hips'); assert.equal(names[21],'RightArm'); assert.equal(names[15],'LeftHand');
const sign=[-1,1,-1], scale=1.10;
const parents=nodes.map(n=>nodes.findIndex(p=>doc.nodes[p].children?.includes(n)));
const pieces=[], meta={ version:1, names, parents, joints:[], clips:{}, lod:[], textures:[] };
let cursor=0;
function add(buf) {
  const b=Buffer.from(buf.buffer,buf.byteOffset,buf.byteLength), offset=cursor, pad=(-b.length)&3;
  pieces.push(b,Buffer.alloc(pad)); cursor+=b.length+pad;
  return offset;
}
function mul([x,y,z,w],[a,b,c,d]) { return [w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b-y*a,w*d-x*a-y*b-z*c]; }
const turn=q=>[-q[0],q[1],-q[2],q[3]];
const inverse=q=>[-q[0],-q[1],-q[2],q[3]];
const bind=[], identity=[0,0,0,1];
for(let b=0;b<nodes.length;b++) {
  const p=parents[b]; assert(p<b);
  bind.push(mul(p<0?identity:bind[p],turn(doc.nodes[nodes[b]].rotation||identity)));
  const m=ibm.subarray(16*b,16*b+16);
  for(let k=0;k<3;k++) meta.joints.push(-sign[k]*scale*(m[4*k]*m[12]+m[4*k+1]*m[13]+m[4*k+2]*m[14])/10000);
}
// Rotations relative to the bind pose in a common coordinate system. The game owns root travel.
// Deliberate allowlist. Hover, glide, climbing, diving and turns are all animated at runtime.
for(const label of ['Idle','Walk','Run','Sprint','Jump','Landing']) {
  const clip=doc.animations.find(a=>a.name===label);
  const track=(node,path)=>clip.samplers[clip.channels.find(c=>c.target.node===node && c.target.path===path).sampler];
  const root=track(nodes[0],'translation'), tr=accessor(root.output), times=accessor(root.input);
  const frames=times.length, rotations=nodes.map(n=>accessor(track(n,'rotation').output));
  const pose=new Float32Array(frames*97);
  for(let f=0;f<frames;f++) {
    pose[f*97]=tr[3*f+1]*scale*.01;
    for(let b=0;b<24;b++){
      const r=rotations[b];assert(r.length===frames*4 || r.length===8);
      const rf=r.length===8?0:f*4;
      let q=mul(mul(b?bind[parents[b]]:identity,turn(r.subarray(rf,rf+4))),inverse(bind[b]));
      const norm=Math.hypot(...q); assert(norm>.95 && norm<1.05);
      for(let k=0;k<4;k++)pose[f*97+1+b*4+k]=q[k]/norm;
    }
  }
  meta.clips[label]={offset:add(pose),frames,duration:times.at(-1)};
}
// Collapse split normals on coincident vertices when their UVs match. Keep seams as separate vertices.
// The two textured meshes must preserve the UV islands, even on the smallest sleeve details.
const weld=new Map(), remap=new Uint32Array(pos.length/3), src=[];
const key=i=>[pos[i*3],pos[i*3+1],pos[i*3+2],uv[i*2],uv[i*2+1]].join(',');
for (let v=0;v<remap.length;v++) {
  const k=key(v);
  if(!weld.has(k)) {weld.set(k,src.length);src.push(v);}
  remap[v]=weld.get(k);
}
const P=new Float32Array(src.length*3), A=new Float32Array(src.length*6);
for(let i=0;i<src.length;i++) {
  const j=src[i];
  P.set(pos.subarray(3*j,3*j+3),3*i);
  A.set([normal[3*j],normal[3*j+1],normal[3*j+2],uv[2*j],uv[2*j+1],weight[4*j]],6*i);
}
const I=Uint32Array.from(indices,i=>remap[i]);
const sat=x=>Math.min(1,Math.max(0,x));
let farVertices;
for (const goal of [28500,14000,4000]) {
  // At distance we can collapse seams. Store the local fabric colour in the unused tangent
  // instead of filtering an atlas across a collapsed seam, which can streak hair across cloth.
  const far=goal===4000, flags=far?['Permissive','RegularizeLight']:['RegularizeLight'];
  const [idx,error]=S.simplifyWithAttributes(I,P,3,A,6,[.061,.061,.061,.65,.65,.009],null,3*goal,far?.04:.007,flags);
  const [order,count]=E.reorderMesh(idx,true,true);
  assert(count<=65535 && count>1000);
  const vb=Buffer.alloc(count*32);
  if(far)farVertices=vb;
  for(let k=0;k<order.length;k++) {
    const dest=order[k]; if(dest===4294967295) continue;
    const j=src[k], o=dest*32, x=pos[3*j],y=pos[3*j+1],z=pos[3*j+2];
    for(let l=0;l<3;l++) {
      vb.writeFloatLE(sign[l]*pos[3*j+l]*scale,o+l*4);
      vb.writeInt8(Math.round(sign[l]*normal[3*j+l]*127),o+12+l);
      vb.writeInt8(Math.round(sign[l]*tangent[4*j+l]*127),o+16+l);
    }
    // Lower the influence on boots and the torso. Loose hems, outer sleeves and trailing hair move freely.
    const hem=sat((.99-y)*1.12)*sat((.02-z+Math.abs(x)*.48+.16)*5.5);
    const sleeve=sat((Math.abs(x)-.235)*7)*sat((1.31-y)*2.7);
    const hair=sat((y-.82)*4)*sat((1.68-y)*4)*sat((-z-.06)*11);
    vb.writeInt8(Math.round(127*Math.max(hem*hem,.58*sleeve,.57*hair)),o+15);
    vb.writeInt8(tangent[4*j+3]<0?-127:127,o+19);
    vb.writeUInt16LE(Math.round(sat(uv[2*j])*65535),o+20);
    vb.writeUInt16LE(Math.round(sat(uv[2*j+1])*65535),o+22);
    let total=0;
    for(let l=0;l<4;l++){
      vb[o+24+l]=joint[4*j+l];
      const w=Math.round(sat(weight[4*j+l])*255); total+=w; vb[o+28+l]=w;
    }
    assert(Math.abs(total-255)<=2);
  }
  const ib=Uint16Array.from(idx);
  meta.lod.push({vertices:count, indices:ib.length, v:add(vb), i:add(ib)});
  console.log('LOD',goal,'actual',idx.length/3,'vertices',count,'error',error);
}
const temp=mkdtempSync(join(tmpdir(),'traveller-'));
try {
  for(let i=0;i<3;i++){
    const b=doc.bufferViews[doc.images[i].bufferView];
    writeFileSync(join(temp,i+'.png'),bin.subarray(b.byteOffset,b.byteOffset+b.byteLength));
  }
  execFileSync(python,['-B',fileURLToPath(new URL('traveller-materials.py',import.meta.url)),temp],{stdio:'inherit'});
  for(const [name,size] of [['albedo',1536],['surface',768]]) {
    const mips=readFileSync(join(temp,name+'.rgba'));
    if(name==='albedo') {
      const dim=size>>1;
      for(let at=0;at<farVertices.length;at+=32) {
        const texel=i=>Math.min(dim-1,Math.floor(dim*farVertices.readUInt16LE(at+i)/65535));
        const sample=(size*size+texel(22)*dim+texel(20))*4;
        for(let k=0;k<3;k++)farVertices[at+16+k]=Math.round(mips[sample+k]*127/255);
      }
    }
    meta.textures.push({name,size,offset:add(mips),levels:7});
  }
} finally { rmSync(temp,{recursive:true,force:true}); }
const header=Buffer.from(JSON.stringify(meta)), start=Buffer.alloc(4096);
assert(header.length<=4092);
start.writeUInt32LE(header.length,0);header.copy(start,4);
const packed=gzipSync(Buffer.concat([start,...pieces]),{level:7});
mkdirSync('site/assets/hero',{recursive:true});
writeFileSync('site/assets/hero/traveller-v1.bin.gz',packed);
console.log('Packed',packed.length,'bytes. Clips',Object.keys(meta.clips).join(', '));
