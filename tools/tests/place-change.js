// Places in one page, one after the other (prairie -> desert -> test -> snow -> prairie) through __game.play, with the
// governor's memory switched on (?govmem=1): no errors, one remembered-levels entry per place, the grey test place
// starting from the default levels, and the old engine destroyed cleanly each time: every texture, buffer and query
// set the graphics device makes is counted from the start of the test (tagged with how many places were loaded
// before it), and after each change none made for an earlier place may still be alive, but for an explicit list of
// the device's own (the software presenter's read-back buffer, device.js). Also, at the end, one real window move
// in the prairie: what it makes (reported, not judged). For each change: whether the old place (its map, its engine)
// was still held by the game while the new place's land was being built, and how many bytes of arrays it held
// (performance.memory is reported too, but the test browser rounds it to nothing useful); the GPU memory alive.
// ?selftest: the check checks itself: the old way of Engine.destroy is put back (the clouds' histories and noise
// left alive), one change to the test place is made, and the test passes only if the leak is caught.
// ?marks: heat marks the clouds in each place before it is left (the marks' map painted and read).
// ?cut: a real Sword cut in each place before it is left (a realm-II Heaven Splitter tapped through the touch pad,
// carved into the ground and its faces drawn), and the cuts' state reported after each change.
// node tools/phys.cjs tools/tests/place-change.js --url "?place=prairie&govmem=1" --out shots/pc.png --w 1204 --h 540
const out = { places: [], changes: [] }, SELF = new URLSearchParams(location.search).has('selftest'), MARKS = new URLSearchParams(location.search).has('marks');
const CUT = new URLSearchParams(location.search).has('cut');
// a Heaven Splitter tapped through the touch pad (as a player does), then a few game frames for its carve and faces
const swordCut = async () => {
  const t = g.touch, sw = g.powers.sword, pad = t.buttons.find(b => b.kind === 'pad');
  t.setSword(true); t.setRealm(2); t.setAbility(0); t.setArea(0.6);
  // (waited on the Sword's own frames, with a long timeout: a software frame takes seconds)
  const until = async (ok, ms) => { const t0 = performance.now(); while (!ok() && performance.now() - t0 < ms) await new Promise(r => setTimeout(r, 50)); };
  g.pause(false); { const f = sw._frame; await until(() => sw._frame >= f + 4, 120000); }       // (the Sword warmed: its first frames)
  t._castBegin(performance.now(), pad.cx, pad.cy);
  await until(() => sw.held, 60000);
  t._castEnd(t.cast.since + 100);
  { const f0 = sw._frame; await until(() => sw._frame >= f0 + 16, 240000); }
  const c = g.engine.cuts; t.setSword(false);
  return { records: sw.count, pieces: c ? c.count : null, carveFrames: c ? c.stats.carveFrames : null, queued: c ? c.qCount : null };
};
const problem = () => document.getElementById('message').style.display === 'flex' ? document.getElementById('msgDetail').textContent.slice(0, 400) : '';
const frames = async n => { g.pause(false); const f0 = g.gpu.framesShown || 0, t0 = performance.now(); while ((g.gpu.framesShown || 0) < f0 + n && performance.now() - t0 < 120000) await new Promise(r => setTimeout(r, 50)); };
const KEY = /^biomesss\.levels\./;
for (const k of Object.keys(localStorage)) if (KEY.test(k)) localStorage.removeItem(k);

// ---- every GPU object the device makes from here on, and whether it was destroyed
const dev = g.gpu.device, live = new Set();
let gen = 0, made = null;
const BPT = { r8unorm: 1, r16float: 2, r32float: 4, r32uint: 4, rg16float: 4, rg32float: 8, rgba8unorm: 4, 'rgba8unorm-srgb': 4, bgra8unorm: 4, rgba16float: 8, rgba32float: 16, rgba32uint: 16, rg11b10ufloat: 4, depth32float: 4, depth24plus: 4 };
const sizeOf = (kind, d) => {
  if (kind === 'buffer') return d.size || 0;
  if (kind !== 'texture') return 0;
  const s = Array.isArray(d.size) ? d.size : [d.size.width, d.size.height || 1, d.size.depthOrArrayLayers || 1];
  return (s[0] || 1) * (s[1] || 1) * (s[2] || 1) * (BPT[d.format] || 4);
};
for (const [fn, kind] of [['createTexture', 'texture'], ['createBuffer', 'buffer'], ['createQuerySet', 'query set']]) {
  const orig = dev[fn].bind(dev);
  dev[fn] = d => {
    const o = orig(d), t = { kind, label: (d && d.label) || '', usage: d && d.usage, bytes: sizeOf(kind, d), gen };
    const od = o.destroy.bind(o);
    o.destroy = () => { live.delete(t); return od(); };
    live.add(t); if (made) made.push(t);
    return o;
  };
}
// (the device's own, kept from place to place: the software presenter's read-back buffer has no label and maps)
const allowed = t => t.kind === 'buffer' && !t.label && (t.usage & GPUBufferUsage.MAP_READ);
const sum = list => { const by = {}; for (const t of list) { const k = t.kind + ' ' + (t.label || '(no label)'); by[k] = by[k] || { n: 0, MB: 0 }; by[k].n++; by[k].MB += t.bytes / 1e6; } for (const v of Object.values(by)) v.MB = +v.MB.toFixed(2); return by; };
const mem = () => performance.memory ? +(performance.memory.usedJSHeapSize / 1e6).toFixed(1) : null;
const gpuMB = () => +([...live].reduce((s, t) => s + t.bytes, 0) / 1e6).toFixed(1);

// the bytes of the arrays a map holds (its own, and its plants')
const mapBytes = m => { let b = 0; for (const v of Object.values(m)) if (ArrayBuffer.isView(v)) b += v.byteLength; if (m.plants && m.plants.data) b += m.plants.data.byteLength; return b; };
const loadText = () => document.getElementById('loadText').textContent;
const visit = async id => {
  if (id) {
    const before = { heap: mem(), gpu: gpuMB() };
    let peak = before.heap, peakGpu = before.gpu;
    const oldMap = g.map, oldEngine = g.engine, oldBytes = mapBytes(oldMap) + ((oldEngine.sim && oldEngine.sim.keptBytes) || 0), held = { map: false, engine: false, governor: false, looks: 0 };
    const oldGov = g.governor;
    const tick = setInterval(() => {
      const m = mem(); if (m !== null && m > peak) peak = m; const q = gpuMB(); if (q > peakGpu) peakGpu = q;
      // (while the new land is built: who still holds the old place)
      if (/Building the land/.test(loadText())) { held.looks++; if (g.map === oldMap) held.map = true; if (g.engine === oldEngine) held.engine = true; if (g.governor === oldGov) held.governor = true; }
    }, 20);
    const from = g.map.meta.id;
    const cutBefore = CUT ? await swordCut() : null;
    gen++;
    await g.play(id);
    clearInterval(tick);
    const old = [...live].filter(t => t.gen < gen && !allowed(t));
    out.changes.push({ from, to: id, oldHeldWhileBuilding: held, oldPlaceMB: +(oldBytes / 1e6).toFixed(1), heapMB: { before: before.heap, peak, after: mem() }, gpuMB: { before: before.gpu, peak: +peakGpu.toFixed(1), after: gpuMB() },
      cutBefore, cutAfter: CUT ? { records: g.powers.sword.count, pieces: g.engine.cuts ? g.engine.cuts.count : null, queued: g.engine.cuts ? g.engine.cuts.qCount : null } : null,
      leaked: old.length, leakedMB: +(old.reduce((s, t) => s + t.bytes, 0) / 1e6).toFixed(2), leaks: sum(old) });
  }
  await frames(4);
  // (?marks: heat marks the clouds before each change, so each place is left with its marks' map in use and the marked
  // shaders drawn with)
  if (MARKS) { const [mx, mz] = g.map.meta.start; h.brush(0, { x: mx, z: mz, r: 30, kind: 2, s: 3500, mode: 1, last: 1 }); await frames(4); h.clearBrushes(); await frames(1); }
  const gov = g.governor;
  const defaults = gov.knobs.every(k => k.level === k.def);
  out.places.push({ place: g.map.meta.id, marksLive: g.engine.cloudEdit.live, govPlace: gov.place, memory: gov.memory, levels: gov.describe(), defaults, problem: problem() });
  await h.shot(g.map.meta.id + (out.places.length > 4 ? '2' : ''));
};
await visit(null);
if (SELF) {
  // (Engine.destroy as it was before round 2: the clouds' histories and noise are not destroyed)
  // (first a change made as usual, so the engine to be left behind is one whose objects were all counted)
  await visit('test');
  const E = Object.getPrototypeOf(g.engine), d0 = E.destroy;
  E.destroy = function () { for (const t of [...(this.cloudHist || []), ...Object.values(this.cloudNoise || {})]) if (t) t.destroy = () => {}; return d0.call(this); };
  await visit('test');
  E.destroy = d0;
  out.leaked = out.changes[1].leaked;
  out.ok = out.changes[0].leaked === 0 && out.leaked > 0 && Object.keys(out.changes[1].leaks).some(k => /cloud/.test(k));
  return out;
}
for (const id of ['desert', 'test', 'snow', 'prairie']) { await visit(id); if (problem()) break; }
g.governor.saveLevels();
out.keys = Object.keys(localStorage).filter(k => KEY.test(k)).sort();
out.entries = Object.fromEntries(out.keys.map(k => [k, localStorage.getItem(k)]));

// ---- one real window move in the prairie: what it makes
const st = g.stream;
if (st && !problem()) {
  g.pause(true);
  made = [];
  const m0 = st.moves, t0 = performance.now();
  g.player.x = st.size / 2 + 450; g.player.z = st.size / 2;
  while (st.moves === m0 && performance.now() - t0 < 180000) { g.follow(); await new Promise(r => setTimeout(r, 30)); }
  await frames(3);
  const moved = made; made = null;
  out.windowMove = { moved: st.moves > m0, ms: Math.round(performance.now() - t0), textures: moved.filter(t => t.kind === 'texture').length, buffers: moved.filter(t => t.kind === 'buffer').length,
    querySets: moved.filter(t => t.kind === 'query set').length, stillAlive: sum(moved.filter(t => live.has(t))), made: sum(moved) };
}

const want = ['desert', 'prairie', 'snow', 'test'];
const test = out.places.find(p => p.place === 'test');
out.leaked = out.changes.reduce((s, c) => s + c.leaked, 0);
out.ok = !out.places.some(p => p.problem) && out.places.length === 5 && out.places.every(p => p.govPlace === p.place && p.memory) &&
  want.every(p => out.keys.some(k => k.startsWith('biomesss.levels.' + p + '.'))) && out.keys.length === 4 && !!test && test.defaults &&
  out.changes.length === 4 && out.leaked === 0;
// (?marks: every place must have been left with its marks live, or the run proved nothing about the map)
if (MARKS && !out.places.every(p => p.marksLive)) { out.ok = false; out.marksNeverLive = out.places.filter(p => !p.marksLive).map(p => p.place); }
return out;
