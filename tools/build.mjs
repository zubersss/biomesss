// Builds the static site into dist/: copies site/, bundles src/ into hashed files, stamps the build number.
// Usage: node tools/build.mjs
import { build } from 'esbuild';
import { generateLODs } from './tree-lods.mjs';
import { weatherSeeds } from './weather-seeds.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = process.env.DIST ? path.resolve(process.env.DIST) : path.join(root, 'dist');      // (DIST=dir builds elsewhere: a test running on dist/ keeps its files)
const sh = c => execSync(c, { cwd: root }).toString().trim();

const count = +sh('git rev-list --count HEAD');
const dirty = sh('git status --porcelain -- src site tools').length > 0;
const info = {
  build: count + (dirty ? 1 : 0),          // uncommitted work will be the next commit
  sha: sh('git rev-parse --short HEAD') + (dirty ? '+' : ''),
  date: new Date().toISOString().slice(0, 16).replace('T', ' '),
};

fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'site'), dist, { recursive: true });

const common = {
  bundle: true, format: 'esm', target: 'es2022', minify: false, sourcemap: false, logLevel: 'warning',
  loader: { '.wgsl': 'text', '.glsl': 'text' },
  outdir: dist, entryNames: '[name].[hash]',
  define: { __BUILD__: JSON.stringify(info) },
  metafile: true,
};
const outName = (meta, entry) => {
  for (const [out, o] of Object.entries(meta.outputs)) if (o.entryPoint && o.entryPoint.endsWith(entry)) return path.basename(out);
  throw new Error('no output for ' + entry);
};

// Workers first, so the main bundle can be told their file names.
const workers = {};
const workerDir = path.join(root, 'src', 'workers');
if (fs.existsSync(workerDir)) {
  const entries = fs.readdirSync(workerDir).filter(f => f.endsWith('.worker.js'));
  if (entries.length) {
    const r = await build({ ...common, entryPoints: entries.map(f => path.join(workerDir, f)) });
    for (const f of entries) workers[f.replace('.worker.js', '')] = outName(r.metafile, f);
  }
}
let gameJs = '';
if (fs.existsSync(path.join(root, 'src', 'main.js'))) {
  const r = await build({ ...common, splitting:true, chunkNames:'[name].[hash]', entryPoints: [path.join(root, 'src', 'main.js')],
    define: { ...common.define, __WORKERS__: JSON.stringify(workers), __TREES__: JSON.stringify(await generateLODs()),
      __WEATHER__:JSON.stringify(weatherSeeds()) } });
  gameJs = outName(r.metafile, 'main.js');
}

// Standalone study. Do not add the sample models or renderer to a game chunk.
await build({entryPoints:['src/wildlife-preview.js'], bundle:true, format:'esm',
  target:'es2022', minify:true, outfile:path.join(dist,'wildlife','preview.js')});
await build({entryPoints:['src/collection.js'], bundle:true, format:'esm',
  target:'es2022', minify:true, outfile:path.join(dist,'collection','preview.js')});
const indexPath = path.join(dist, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
html = html.replaceAll('%BUILD%', String(info.build)).replaceAll('%SHA%', info.sha).replaceAll('%DATE%', info.date).replaceAll('%GAME_JS%', gameJs);
fs.writeFileSync(indexPath, html);
fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify(info));
const size = f => (fs.statSync(path.join(dist, f)).size / 1024).toFixed(0) + ' kB';
console.log(`build ${info.build} (${info.sha})` + (gameJs ? `  ${gameJs} ${size(gameJs)}` : '') +
  Object.values(workers).map(w => `  ${w} ${size(w)}`).join(''));
