// Fingerprints of each place's home map as built (every array a view returns), to show that work on the world beyond
// leaves the hand-made map exactly as it was. Usage: node tools/home-hash.mjs [--from <folder with src/world>] [places...]
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2), fi = args.indexOf('--from');
const root = fi >= 0 ? path.resolve(args[fi + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ids = args.filter((a, i) => !a.startsWith('--') && (fi < 0 || i !== fi + 1));
const { buildView, homeView } = await import(path.join(root, 'src/world/build.js'));
for (const id of ids.length ? ids : ['prairie', 'desert', 'snow']) {
  const place = await import(path.join(root, `src/world/places/${id}.js`));
  const m = buildView(place, homeView(place.meta), 7, place.meta.world ? 64 : 0, false);
  const out = [];
  for (const k of Object.keys(m).sort()) {
    const a = m[k];
    if (a && ArrayBuffer.isView(a)) out.push(k + ':' + crypto.createHash('sha1').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 10));
  }
  out.push('plants:' + crypto.createHash('sha1').update(JSON.stringify(m.plants ? [m.plants.kinds.map(q => q.name), Buffer.from(m.plants.data.buffer).toString('base64')] : null)).digest('hex').slice(0, 10));
  out.push('sources:' + crypto.createHash('sha1').update(JSON.stringify(m.sources)).digest('hex').slice(0, 10));
  console.log(id + ' ' + out.join(' '));
}
