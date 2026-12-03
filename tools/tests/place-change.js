// Four places in one page, one after the other (prairie -> desert -> test -> snow) through __game.play, with the
// governor's memory switched on (?govmem=1): no errors, the old engine destroyed cleanly each time, one remembered-levels
// entry per place, and the grey test place starting from the default levels.
// node tools/phys.cjs tools/tests/place-change.js --url "?place=prairie&govmem=1" --out shots/pc.png --w 1204 --h 540
const out = { places: [] };
const problem = () => document.getElementById('message').style.display === 'flex' ? document.getElementById('msgDetail').textContent.slice(0, 400) : '';
const frames = async n => { g.pause(false); const f0 = g.gpu.framesShown || 0, t0 = performance.now(); while ((g.gpu.framesShown || 0) < f0 + n && performance.now() - t0 < 120000) await new Promise(r => setTimeout(r, 50)); };
const KEY = /^biomesss\.levels\./;
for (const k of Object.keys(localStorage)) if (KEY.test(k)) localStorage.removeItem(k);
const visit = async id => {
  if (id) await g.play(id);
  await frames(4);
  const gov = g.governor;
  const defaults = gov.knobs.every(k => k.level === k.def);
  out.places.push({ place: g.map.meta.id, govPlace: gov.place, memory: gov.memory, levels: gov.describe(), defaults, problem: problem() });
  await h.shot(g.map.meta.id);
};
await visit(null);
for (const id of ['desert', 'test', 'snow']) { await visit(id); if (problem()) break; }
g.governor.saveLevels();
out.keys = Object.keys(localStorage).filter(k => KEY.test(k)).sort();
out.entries = Object.fromEntries(out.keys.map(k => [k, localStorage.getItem(k)]));
const want = ['desert', 'prairie', 'snow', 'test'];
const test = out.places.find(p => p.place === 'test');
out.ok = !out.places.some(p => p.problem) && out.places.length === 4 && out.places.every(p => p.govPlace === p.place && p.memory) &&
  want.every(p => out.keys.some(k => k.startsWith('biomesss.levels.' + p + '.'))) && out.keys.length === 4 && !!test && test.defaults;
return out;
