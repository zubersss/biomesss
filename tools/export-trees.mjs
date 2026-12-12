// Exports all 12 rebuilt hero 3D tree meshes + exact unit bounding spheres to tools/colab/tree_meshes_v3.json.gz
// for GPU 8x8 Hemispherical Octahedral Impostor baking in tools/colab/bake_forest_mega.ipynb.
import fs from 'fs';
import zlib from 'zlib';
import { TREE_MESHES } from '../src/gpu/plants.js';

const { BUILD, TREE_SPHERES, IMPOSTOR_SPECIES } = TREE_MESHES;
const round3 = x => Math.round(x * 1000) / 1000;

const trees = {};
for (const name of IMPOSTOR_SPECIES) {
  const m = BUILD[name]();
  const sphere = TREE_SPHERES[name].map(round3);
  // Quantize vertex floats cleanly to 3 decimals for ultra-compact JSON.gz (~120 KB total for all 12 species!)
  const v = Array.from(m.v, round3);
  trees[name] = {
    sphere,
    vertCount: m.v.length / 10,
    triCount: m.idx.length / 3,
    v,
    idx: m.idx,
  };
}

const payload = { version: 3, species: IMPOSTOR_SPECIES, trees };
const gz = zlib.gzipSync(Buffer.from(JSON.stringify(payload)), { level: 9 });
fs.mkdirSync('tools/colab', { recursive: true });
fs.writeFileSync('tools/colab/tree_meshes_v3.json.gz', gz);
console.log(`Exported ${IMPOSTOR_SPECIES.length} hero 3D tree meshes -> tools/colab/tree_meshes_v3.json.gz (${(gz.byteLength / 1024).toFixed(1)} KB)`);
for (const name of IMPOSTOR_SPECIES) {
  const t = trees[name];
  console.log(`  ${name.padEnd(11)} verts=${String(t.vertCount).padStart(4)} tris=${String(t.triCount).padStart(4)} sphere=[${t.sphere.join(', ')}]`);
}
