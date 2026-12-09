// The game as a Claude artifact (a private page on claude.ai the owner opens from the Claude app): the built site
// (dist/, by tools/build.mjs) turned into the artifact's files in OUT. The artifact service wraps the page in its own
// doctype, head and body, so the page keeps only its title, its style, its markup and its scripts; what only a web
// site can use goes (the home-screen manifest and icons, the "a newer build is out" reload, the phone probe's link).
// The bundle and the map builder's worker are published beside the page, by the same names.
//   node tools/build.mjs && node tools/artifact.mjs OUT
// then publish OUT/index.html with the files OUT/files.json lists.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dist = path.join(root, 'dist'), out = path.resolve(process.argv[2] || path.join(root, 'artifact'));
const TITLE = 'Biomes Physics Sandbox';
const SEARCH = 'A 3D physics sandbox game: pick a place such as a dune desert, snow mountain, prairie or jungle and play with ' +
  'powers such as wind, fire, water, ' +
  'ice, lightning, bloom and time, and everything in the world reacts: sand, water, clouds, trees, people and animals. ' +
  'A dark start screen of place cards, then a full-screen 3D world with touch controls. A god game or a 3D powder toy.';

let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const cut = (re, what) => { if (!re.test(html)) throw new Error('artifact: not found in dist/index.html: ' + what); html = html.replace(re, ''); };
cut(/^<!doctype html>\n/i, 'doctype');
cut(/^<html[^>]*>\n/m, '<html>');
cut(/^<head>\n/m, '<head>');
cut(/^<\/head>\n/m, '</head>');
cut(/^<body>\n/m, '<body>');
cut(/^<\/body>\n/m, '</body>');
cut(/^<\/html>\n?/m, '</html>');
cut(/^<meta [^\n]*\n/gm, 'meta tags');
cut(/^<link [^\n]*\n/gm, 'link tags');
cut(/^<!-- The iPhone: opened from the home screen[\s\S]*?-->\n/m, 'home-screen note');
cut(/ *<a class="pill" href="probe\/"[^\n]*<\/a>\n/, 'probe link');
cut(/\/\/ If a newer build has been published[\s\S]*?\}\)\.catch\(function \(\) \{\}\);\n/, 'newer-build reload');
if (!/<title>[^<]*<\/title>/.test(html)) throw new Error('artifact: no <title>');
html = html.replace(/<title>[^<]*<\/title>/, `<title>${TITLE}</title>\n<meta name="claude:search" content="${SEARCH}">\n<meta name="claude:viewport-fit-sides" content="cover">`);

fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
const files = {};
for (const f of fs.readdirSync(dist)) if (/^(main|mapgen\.worker)\.[A-Z0-9]+\.js$/.test(f)) { fs.copyFileSync(path.join(dist, f), path.join(out, f)); files[f] = path.join(out, f); }
for (const f of Object.keys(files)) if (!html.includes(f) && !fs.readFileSync(path.join(dist, Object.keys(files).find(n => n.startsWith('main.'))), 'utf8').includes(f)) throw new Error('artifact: nothing names ' + f);
fs.writeFileSync(path.join(out, 'files.json'), JSON.stringify(files, null, 2) + '\n');
console.log(`artifact: ${out} (index.html ${(html.length / 1024).toFixed(0)} kB, ${Object.keys(files).join(', ')})`);
