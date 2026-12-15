// Optional offline build. Sources and revision are in notes/village.md.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier as simplify } from 'meshoptimizer';
import { Matrix4, Vector3 } from 'three';

const hashes = {
  "modular_men/Adventurer": "14456cd24345ad437840365396b60e82af653507",
  "modular_men/Farmer": "1bb26933075508de97d04c815032aff00d4b0a53",
  "modular_women/Adventurer": "1f7208c84d68a66527c12a1c541fcecb6d0e8953",
  "modular_women/Medieval": "a1fefb1cde0036c12575e1a186c01b31152cbef3",
  "nature_pack/BirchTree_3": "8f1e717202c17c0b2c62b1e65da39a2db0cd2d3a",
  "nature_pack/Bush_1": "db58091cfc310c34b4ce0339fded9dbd01991e0e",
  "nature_pack/CommonTree_1": "1ec431431a6b9ce4ffcefb5460426457f573eafc",
  "nature_pack/CommonTree_3": "866154043d0d7fd5d8ed69f2cc28567376b74ec6",
  "nature_pack/Flowers": "6f04023b0915f2cdbfac18292c2ef90feaaee866",
  "nature_pack/Grass_Short": "85d44dadd25f940dedeb46a140c79746de9b7c8b",
  "nature_pack/PalmTree_1": "dbaf70ae56b33190b611087f52ef61bcc62d6e9e",
  "nature_pack/PineTree_1": "ad802951468ccc02465a2a0ee1b4a7395acc28fb",
  "nature_pack/PineTree_3": "99b4a0d0c2b588482fc75b6ed11bef14c3c5fbf3",
  "nature_pack/Plant_1": "021644a35acc74bea4c2de457f6f094940327872"
};
const dir = process.argv[2];
if (!dir) throw Error('Pass public/glb from quaternius-showcase');
await simplify.ready;
const io = new NodeIO();
const clamp = v => Math.max(0, Math.min(1, v));
const meshes = {}, palette = [[49,65,78]];
const color = mat => {
  const name = mat.getName();
  if (name === 'Skin') return 1;
  if (/Hair|Eyebrows/.test(name)) return 2;
  if (/Green|LightBlue/.test(name)) return 3;
  const rgb = mat.getBaseColorFactor().slice(0,3).map(v => Math.round(255*Math.pow(v,0.46)));
  const existing = palette.findIndex(p => String(p) === String(rgb));
  return 4 + (existing >= 0 ? existing : palette.push(rgb)-1);
};

// Rotate the bind pose from +Z to -Z. Fold each upper arm from its
// shoulder, remapping the elbow and grip onto the game's joint lengths.
function retarget(p, n, arm, mat, head, garment) {
  let [x,y,z] = p.toArray();
  const side = x < 0 ? 1 : -1;
  x = Math.abs(x);
  const dz = 0.060 - z;
  let part = 0, w = clamp((y-0.95)/0.34);
  let pos = new Vector3(side*x*0.95, y*0.969, dz);
  n.set(-n.x, n.y, -n.z);
  if (head || (y > 1.555 && x < 0.118)) {
    part = 1;
  } else if ((arm > 0.28 || (x > 0.188 && y > 1.22 && z > -0.065)) && x > 0.124 && y > 1.22) {
    part = side > 0 ? 5 : 4;
    const dy = y - 1.437;
    const reach = x < 0.334 ? (x-0.15)*1.52 : 0.28 + (x-0.334)*0.94;
    const bind = clamp((x-0.124)/0.125);
    pos.lerp(new Vector3(side*(0.203 + dy*0.93 + 0.016*clamp(reach*4)),1.40-reach,dz+0.024*clamp(reach*2)),bind);
    n.set(side*n.y, -side*n.x, n.z);
    w = clamp((x-0.287)/0.095);
  } else if (y < 0.89 && (x > 0.025 || y < 0.77)) {
    part = side > 0 ? 3 : 2;
    pos.y = y;
    pos.x *= 0.93;
    w = clamp((0.58-y)/0.16) + clamp((0.175-y)/0.095);
  }
  return [pos,n,part,w,/Pants|Legs/.test(garment) && color(mat)===3 ? 4 : color(mat)];
}

for (const [name, expected] of Object.entries(hashes)) {
  const bytes = await readFile(join(dir,name+'.glb'));
  if (createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex') !== expected) throw Error(name);
  const doc = await io.readBinary(bytes);
  const rig = name.startsWith('modular');
  const key = name.replace('modular_women/', 'F').replace('modular_men/', 'M').replace('nature_pack/','');
  const parts = [];
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    const transform = new Matrix4().fromArray(node.getWorldMatrix());
    const bones = node.getSkin()?.listJoints().map(b => b.getName());
    for (const prim of node.getMesh().listPrimitives()) {
      const mat = prim.getMaterial(), m = mat.getName();
      const v = prim.getAttribute('POSITION'), normal = prim.getAttribute('NORMAL');
      const joints = prim.getAttribute('JOINTS_0'), weights = prim.getAttribute('WEIGHTS_0');
      const vert = [];
      const head = /Head/.test(node.getName());
      const geo = /Wood|White|Black/.test(m) ? 0 : m === 'DarkGreen' ? 2 : m === 'Cyan' ? 3 : m === 'Yellow' ? 4 : 1;
      for (let i=0; i<v.getCount(); ++i) {
        const p = new Vector3().fromArray(v.getElement(i,[])).applyMatrix4(transform);
        const n = new Vector3().fromArray(normal.getElement(i,[])).transformDirection(transform);
        if (rig) {
          const js = joints.getElement(i,[]), ws = weights.getElement(i,[]);
          const arm = js.reduce((a,b,j) => a+(/Arm|Hand|Finger|Thumb|Index|Middle|Ring|Pinky/.test(bones[b]) ? ws[j] : 0),0);
          vert.push(retarget(p,n,arm,mat,head,node.getName()));
        } else vert.push([p,n,geo,0,0]);
      }
      parts.push({vert, idx: new Uint32Array(prim.getIndices().getArray()), geo, head, m});
    }
  }
  if (!rig) parts.sort((a,b) => a.geo-b.geo);
  const total = parts.reduce((s,p)=>s+p.idx.length/3,0);
  const budget = {Grass_Short:42, Flowers:62, Plant_1:40, Bush_1:64}[key] || (rig ? 1840 : 488);
  const vertices = [], indices = [];
  for (const {vert,idx,head,m} of parts) {
    const pos = new Float32Array(vert.flatMap(v=>v[0].toArray()));
    // Weld duplicate positions within a material for simplification and
    // regenerate smooth normals from the surviving faces.
    const remap = simplify.generatePositionRemap(pos,3);
    const same = idx.map(i => remap[i]);
    const ratio = Math.min(1, budget/total*(head ? 1.9 : 1));
    const count = Math.max(rig ? 24 : 6, Math.round(idx.length/3*ratio));
    const [reduced] = simplify.simplify(same,pos,3,Math.min(idx.length,count*3),0.4,['Permissive']);
    if (!reduced.length) throw Error('empty part '+key+' '+m);
    const normals = new Map();
    for (let k=0; k<reduced.length; k+=3) {
      const [a,b,c] = reduced.subarray(k,k+3);
      const d = vert[b][0].clone().sub(vert[a][0]).cross(vert[c][0].clone().sub(vert[a][0])).normalize();
      for (const id of [a,b,c]) {
        if (!normals.has(id)) normals.set(id,new Vector3());
        normals.get(id).add(d);
      }
    }
    for (const [id,n] of normals) if (n.lengthSq()>1e-6) vert[id][1] = n.normalize();
    const ids = new Map();
    for (const j of reduced) {
      if (!ids.has(j)) { ids.set(j,vertices.length); vertices.push(vert[j]); }
      indices.push(ids.get(j));
    }
  }
  const bin = Buffer.alloc(2 + vertices.length*12 + indices.length*2);
  bin.writeUInt16LE(vertices.length);
  let at=2;
  for(const [p,n,part,w,mat] of vertices) {
    for(const val of p.toArray()) { bin.writeInt16LE(Math.round(val*6000),at); at+=2; }
    for(const val of n.toArray()) bin.writeInt8(Math.round(val*127),at++);
    bin[at++]=part; bin[at++]=Math.round(w*100); bin[at++]=mat;
  }
  for(const i of indices) { bin.writeUInt16LE(i,at); at+=2; }
  console.log(key, total, '->',indices.length/3, 'triangles,',bin.length,'bytes');
  meshes[key] = bin.toString('base64');
}
const source = '// Generated by tools/village-models.mjs. Quaternius CC0.\n' +
  'export const palette = '+JSON.stringify(palette)+';\n' +
  'export const models = '+JSON.stringify(meshes,null,2)+';\n';
await writeFile('src/gpu/village-data.js',source);
