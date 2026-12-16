// Exports the exact 21.5 km coarse heightmaps, surface albedos, canopy drag, and sky/wind metadata
// for all four worlds (desert, prairie, snow, jungle) into tools/colab/world_inputs.bin.gz
// so tools/colab/bake_worlds.ipynb can GPU-bake Multi-Bounce World GI, Terrain CFD Wind, and Cinema 3D LUTs.
// Run: node tools/export_worlds.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = p => import(pathToFileURL(path.join(ROOT, p)).href);

const { WORLD, view } = await imp('src/world/region.js');
const { buildView, homeView } = await imp('src/world/build.js');

const BIOMES = ['desert', 'prairie', 'snow', 'jungle'];
const local = process.argv[2] === '--home';
const N = local ? 1024 : Number(process.argv[2]) || 1024;
const CELL = WORLD / N; // 21 m per cell at 1024 across 21504 m world (exact match with farLight coarse world!)

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// Computes representative surface RGB albedo matching painted.js + biome palette for physically colored GI bounces
function computeAlbedo(meta, d) {
  const P = meta.palette || {};
  const rock = P.rockLight || [0.72, 0.45, 0.27];
  const earth = P.earthLight || [0.50, 0.36, 0.24];
  const sand = P.sandLight || [0.78, 0.50, 0.25];
  const gravel = P.gravelLight || [0.52, 0.42, 0.33];
  const turfDry = P.turfDry || [0.52, 0.42, 0.20];
  const turfGreen = P.turfGreen || [0.20, 0.30, 0.09];
  const snowCol = [0.88, 0.91, 0.95];
  const waterCol = [0.10, 0.22, 0.28];
  const crownCol = meta.id === 'desert' ? [0.14, 0.22, 0.07] : meta.id === 'snow' ? [0.07, 0.14, 0.07] : meta.id === 'jungle' ? [0.08, 0.22, 0.06] : [0.18, 0.26, 0.09];

  const count = N * N;
  const height = new Float32Array(count);
  const albedo = new Uint8Array(count * 3);
  const canopy = new Uint8Array(count);

  const L = d.layers, S = d.soil, Pt = d.paint, Ice = d.ice;
  let hMin = 1e9, hMax = -1e9;
  for (let k = 0; k < count; k++) {
    const sandD = L[k * 4];
    const snowD = L[k * 4 + 1] + (Ice ? Ice[k] : 0);
    const waterD = L[k * 4 + 3];
    const h = d.ground[k] + sandD + snowD + (waterD > 0 ? waterD : 0);
    height[k] = h;
    if (h < hMin) hMin = h;
    if (h > hMax) hMax = h;

    const rockP = Pt ? Pt[k * 4] / 255 : S[k * 4 + 1];
    const gravP = Pt ? Pt[k * 4 + 1] / 255 : 0;
    const greenP = Pt ? Pt[k * 4 + 3] / 255 : 0;
    const fuel = S[k * 4];
    const can = S[k * 4 + 3];
    canopy[k] = Math.round(clamp01(can) * 255);

    let c = earth;
    c = mix3(c, gravel, clamp01(gravP));
    c = mix3(c, rock, clamp01(rockP));
    c = mix3(c, mix3(turfDry, turfGreen, clamp01(greenP)), clamp01(fuel * 0.95 + greenP * 0.5));
    c = mix3(c, sand, clamp01(sandD * 1.4));
    c = mix3(c, snowCol, clamp01(snowD * 1.8));
    c = mix3(c, crownCol, clamp01(can * 0.85));
    if (waterD > 0.05) c = mix3(c, waterCol, clamp01(waterD * 0.8));

    albedo[k * 3]     = Math.round(clamp01(c[0]) * 255);
    albedo[k * 3 + 1] = Math.round(clamp01(c[1]) * 255);
    albedo[k * 3 + 2] = Math.round(clamp01(c[2]) * 255);
  }
  return { height, albedo, canopy, hMin, hMax };
}

const chunks = [];
const manifest = { version: 1, worldSize: WORLD, n: N, cell: CELL, biomes: [] };
// --home exports the exact start window used by mapgen.worker with the
// same guard cells. Crown dimensions are optical proxies in metres.
if (local) Object.assign(manifest,{version:2,cell:3});
const crowns={pine:[12,2.6],douglas:[17,3.1],larch:[11,2.7],birch:[10,2.9],
  oak:[11,5.2],ponderosa:[14,2.8],broadleaf:[14,4.8],kapok:[29,9],
  palm:[10,3.5],leanpalm:[9,3.6],junglepalm:[13,4],thorn:[6,3.2]};
function canopyHeight(d) {
  const heights=new Uint8Array(N*N);
  const a=d.plants.data;
  for(const kind of d.plants.kinds){
    const tree=crowns[kind.name];
    if(!tree)continue;
    const c=kind.chunks;
    for(let i=0;i<c.length;i+=4)for(let j=c[i];j<c[i]+c[i+1];j++){
      const x=a[4*j]/3-.5,z=a[4*j+1]/3-.5,k=a[4*j+2];
      const r=tree[1]*k/3+.45;
      for(let iz=Math.max(0,Math.ceil(z-r));iz<=Math.min(N-1,z+r);iz++)
        for(let ix=Math.max(0,Math.ceil(x-r));ix<=Math.min(N-1,x+r);ix++){
          const t=((ix-x)**2+(iz-z)**2)/(r*r);
          if(t>=1)continue;
          const h=tree[0]*k*(.32+.68*Math.sqrt(1-t));
          heights[iz*N+ix]=Math.max(heights[iz*N+ix],Math.min(255,Math.round(5*h)));
        }
    }
  }
  return heights;
}

for (const id of BIOMES) {
  const t0 = Date.now();
  const place = await imp(`src/world/places/${id}.js`);
  const d = local ? buildView(place,homeView(place.meta),7,64,false) : buildView(place, view(0, 0, N, CELL), 7, 0, true);
  const { height, albedo, canopy, hMin, hMax } = computeAlbedo(place.meta, d);
  const sky = place.meta.sky || {};
  manifest.biomes.push({
    id,
    name: place.meta.name,
    hMin: +hMin.toFixed(2),
    hMax: +hMax.toFixed(2),
    sunDir: norm3(sky.sunDir || [0.5, 0.4, 0.4]),
    sunColor: sky.sunColor || [1, 0.9, 0.8, 2.0],
    skyTop: sky.skyTop || [0.1, 0.28, 0.65],
    skyHorizon: sky.skyHorizon || [0.85, 0.8, 0.72],
    wind: place.meta.wind || [4, 1],
    look: place.meta.look || id,
  });
  chunks.push(Buffer.from(height.buffer, height.byteOffset, height.byteLength));
  chunks.push(Buffer.from(albedo.buffer, albedo.byteOffset, albedo.byteLength));
  chunks.push(Buffer.from(canopy.buffer, canopy.byteOffset, canopy.byteLength));
  if(local) {
    manifest.biomes.at(-1).origin=[d.view.x0,d.view.z0];
    const top=canopyHeight(d);
    chunks.push(Buffer.from(top.buffer));
    console.log(id,'tree samples',top.reduce((s,h)=>s+(h>0),0));
  }
  console.log(`Exported ${id.padEnd(8)} (${N}x${N}) height [${hMin.toFixed(1)}..${hMax.toFixed(1)} m] in ${Date.now() - t0} ms`);
}

// Binary container: 'BMWI' (4) + jsonLen (u32 LE) + manifest UTF-8 JSON + per-biome [height f32, albedo rgb u8, canopy u8]
const jsonBuf = Buffer.from(JSON.stringify(manifest), 'utf8');
const hdr = Buffer.alloc(8);
hdr.write('BMWI', 0, 'ascii');
hdr.writeUInt32LE(jsonBuf.length, 4);
const raw = Buffer.concat([hdr, jsonBuf, ...chunks]);
const gz = zlib.gzipSync(raw, { level: 9 });

const outName = local ? 'home_inputs.bin.gz' : N === 512 ? 'world_inputs.bin.gz' : `world_inputs_${N}.bin.gz`;
const outPath = path.join(ROOT, 'tools/colab', outName);
fs.writeFileSync(outPath, gz);
console.log(`Wrote ${outPath} | raw=${(raw.length / 1e6).toFixed(2)} MB -> gz=${(gz.length / 1e6).toFixed(2)} MB`);
