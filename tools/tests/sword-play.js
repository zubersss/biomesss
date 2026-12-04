// The real Sword in play, through the real touch pad and frame loop: every ability of both realms once (realm I: One
// Line, Crescent, Flying Sword, Piercing Bore, Iaido Dash, Sword Ward; realm II: Heaven Splitter, a whole-map
// Heaven Splitter, Mountain Leveller, Ten-Thousand Swords held long enough to throw, Sky Piercer, Space Cut until its
// rift opens, Time Cut stroke, stroke, tap), with every creating call of the device counted from after load (no
// compile, no texture, buffer or bind group in play), then every level of every governor knob (as no-compile.js)
// with the cuts still on the ground. Reports each ability's records, events and pieces, and the creations.
// node tools/phys.cjs tools/tests/sword-play.js --url "?place=prairie&nogov&nofolk" --out shots/sp.png --w 1204 --h 540
// (the input helpers are the review run's beh-prelude.js: notes/review-sword-run/scripts on its branch)
const dev = g.gpu.device, gov = g.governor;
const NAMES = ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createShaderModule',
  'createBindGroupLayout', 'createPipelineLayout', 'createBindGroup', 'createTexture', 'createBuffer', 'createSampler', 'createQuerySet'];
const calls = []; let at = 'after load';
const orig = {};
for (const n of NAMES) {
  orig[n] = dev[n];
  dev[n] = function (desc) {
    const where = (new Error().stack || '').split('\n').slice(2, 5).map(s => s.trim().replace(/\(?https?:\/\/[^/]+\//, '(')).join(' < ');
    calls.push({ call: n, at, label: (desc && desc.label) || '', where: where.slice(0, 300) });
    return orig[n].call(this, desc);
  };
}
// prelude: drive the real Sword through the touch interface and the real frame loop
const T0 = performance.now(), BUDGET = (+new URLSearchParams(location.search).get('budget') || 600) * 1000;
const left = () => BUDGET - (performance.now() - T0);
const t = g.touch, s = g.powers.sword, P = g.player, E = g.engine, out = { log: [] };
const say = (...a) => out.log.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
// every event and fx the Sword publishes, kept (logged at the start of the next tick, before it clears them)
const evLog = [];
{ const orig = s.tick.bind(s); s.tick = (...a) => { for (let k = 0; k < s.nEvents; k++) { const o = k * 24; evLog.push({ c: +s.clock.toFixed(2), type: s.events[o], kind: s.events[o + 2], realm: s.events[o + 3], x0: +s.events[o + 4].toFixed(1), z0: +s.events[o + 5].toFixed(1), x1: +s.events[o + 6].toFixed(1), z1: +s.events[o + 7].toFixed(1), half: +s.events[o + 8].toFixed(2), depth: +s.events[o + 9].toFixed(1), y: +s.events[o + 10].toFixed(1) }); } if (s.used >= 0) evLog.push({ used: s.used }); return orig(...a); }; }
const pad = () => t.buttons.find(b => b.kind === 'pad');
const show = async k => { await h.show(k); };
const rec = i => { const r = s.records, o = i * 16; return { x0: +r[o].toFixed(1), z0: +r[o + 1].toFixed(1), x1: +r[o + 2].toFixed(1), z1: +r[o + 3].toFixed(1), half: +r[o + 4].toFixed(2), depth: +r[o + 5].toFixed(1), y: +r[o + 6].toFixed(1), kind: r[o + 7], flags: r[o + 8], born: +r[o + 9].toFixed(2), a0: +r[o + 11].toFixed(2), a1: +r[o + 12].toFixed(2), heal: +r[o + 14].toFixed(2), id: r[o + 15] }; };
const recs = () => { const a = []; for (let i = 0; i < s.count; i++) a.push(rec(i)); return a; };
const choose = (realm, ab, area) => { t.setSword(true); t.setRealm(realm); t.setAbility(ab); if (area !== undefined) t.setArea(area); };
// game frames (the Sword's ticks), not presents: a present can come without a game frame
const tick = async n => { const f0 = s._frame; let guard = 0; while (s._frame < f0 + n && guard++ < n * 6 + 6) await h.show(1); };
const waitHeld = async () => { let g2 = 0; while (!s.held && g2++ < 8) await h.show(1); };
// a tap
const tap = async (after = 6) => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); await waitHeld(); t._castEnd(t.cast.since + 100); await tick(after); };
// a held stroke: k game frames, the view turned by dyaw each frame, then let go
const hold = async (k, dyaw = 0.04, after = 6, dpitch = 0) => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); t.cast.moved = true; await waitHeld();
  for (let i = 0; i < k; i++) { g.camera.yaw += dyaw; g.camera.pitch += dpitch; await tick(1); }
  t._castEnd(Math.max(performance.now(), t.cast.since + 400)); await tick(after); };
// solid height (the field H) around a point, the lowest within r m
const Hmin = async (x, z, r = 3) => { const H = await h.read('H'), n = g.map.n, c = g.map.cell; let lo = 1e9; for (let j = -Math.ceil(r / c); j <= Math.ceil(r / c); j++) for (let i = -Math.ceil(r / c); i <= Math.ceil(r / c); i++) { const k = (Math.floor(z / c) + j) * n + Math.floor(x / c) + i; if (H[k] < lo) lo = H[k]; } return +lo.toFixed(2); };
const cutsState = () => ({ count: s.count, gen: s.gen, pieces: E.cuts.count, carveFrames: E.cuts.stats.carveFrames, rules: E.cuts.stats.rules, qCount: E.cuts.qCount });
const errs = () => document.getElementById('message').style.display === 'flex' ? document.getElementById('msgDetail').textContent.slice(0, 400) : '';
const st = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true);
await h.stand(st[0], st[1], yaw0, 0.35, 7);
await show(2);
const R = {};
const one = async (name, fn) => {
  at = name; const c0 = s.count, e0 = evLog.length, n0 = calls.length, st0 = cutsState();
  try { await fn(); } catch (e) { R[name] = { threw: String(e) }; return; }
  R[name] = { before: st0, after: cutsState(), newRecs: recs().slice(Math.max(0, c0 - 1)).slice(-4).map(r => [r.kind, r.half, r.depth, r.flags]),
    events: evLog.slice(e0).slice(0, 6).map(e => [e.type, e.kind, e.realm]), created: calls.length - n0, err: errs() };
};
try {
  // realm I
  choose(1, 0, 0.5); await one('I1 One Line (hold, turn)', () => hold(4, 0.06, 4));
  choose(1, 1, 0.5); await one('I2 Crescent (tap)', () => tap(6));
  choose(1, 2, 0.5); await one('I3 Flying Sword (hold)', () => hold(8, 0.05, 4));
  choose(1, 2, 0.5); await one('I3 Piercing Bore (tap)', () => tap(4));
  choose(1, 3, 0.3); await one('I4 Iaido Dash (tap)', async () => { const x0 = P.x, z0 = P.z; await tap(8); R._dash = +Math.hypot(P.x - x0, P.z - z0).toFixed(1); });
  choose(1, 4, 0.5); await one('I5 Sword Ward (tap)', async () => { await tap(3); R._wardTap = Array.from(s.ward).map(v => +v.toFixed(2)); });
  choose(1, 4, 0.5); await one('I5 Sword Ward (hold)', async () => { const p = pad(); t._castBegin(performance.now(), p.cx, p.cy); await tick(4); R._wardHold = Array.from(s.ward).map(v => +v.toFixed(2)); t._castEnd(performance.now()); await tick(3); });
  // the One Line again, now that the Sword has been used (the first one, straight after choosing the Sword, made none once)
  g.camera.yaw -= 0.8; await show(1);
  choose(1, 0, 0.5); await one('I1 One Line again (hold, turn)', () => hold(6, 0.06, 6));
  // realm II (turned a quarter between, so the cuts do not pile on one another)
  g.camera.yaw += 1.6; await show(2);
  choose(2, 0, 0.7); await one('II1 Heaven Splitter (tap)', () => tap(14));
  g.camera.yaw += 0.8; await show(1);
  choose(2, 0, 1.0); await one('II1 Heaven Splitter, the whole map (tap)', () => tap(16));
  choose(2, 1, 0.3); await one('II2 Mountain Leveller (tap)', () => tap(14));
  g.camera.yaw += 1.6; await show(2);
  choose(2, 2, 0.5); await one('II3 Ten-Thousand Swords (held 20 frames)', async () => { await hold(20, 0.15, 4); R._swarm = { fly: s._fly ? s._fly.t : null }; });
  choose(2, 2, 0.5); await one('II3 Sky Piercer (tap)', () => tap(12));
  g.camera.yaw += 1.6; await show(2);
  choose(2, 3, 0.4); await one('II4 Space Cut (hold, turn; until the rift opens)', async () => {
    await hold(3, 0.4, 2); const tr = [];
    for (let k = 0; k < 16; k++) { await tick(1); tr.push(s._rift.on ? 1 : 0); if (s._rift.on && tr.length > 3) break; }
    R._rift = { opened: tr.includes(1), trace: tr.join(''), portals: Array.from(g.powers.portals.slice(0, 8)).map(v => +v.toFixed(1)) }; });
  choose(2, 4, 0.9); await one('II5 Time Cut (stroke, stroke, tap)', async () => {
    await hold(4, 0.1, 6); const a = s._stop.on; g.camera.yaw -= 0.4; await hold(4, 0.1, 6); const b = s._stop.on; await tap(6); R._time = { afterStroke1: a, afterStroke2: b, afterTap: s._stop.on }; });
  await h.shot('cuts');
  // every level of every knob with the cuts on the ground (as no-compile.js)
  for (const k of gov.knobs) { for (let l = 0; l < k.levels; l++) { gov.force(k.name, l); at = `${k.name} ${l}`; await h.show(3); } gov.force(k.name, k.def); }
  for (const k of gov.knobs) gov.force(k.name, k.levels - 1); at = 'every knob at its cheapest'; await h.show(4);
  for (const k of gov.knobs) gov.force(k.name, k.def);
} finally {
  at = 'self-check'; const n0 = calls.length;
  dev.createShaderModule({ label: 'self-check', code: '@compute @workgroup_size(1) fn main() {}' });
  var seen = calls.length === n0 + 1; calls.pop();
  for (const n of NAMES) dev[n] = orig[n];
}
out.R = R; out.finalCount = s.count; out.err = errs(); out.gpuNotes = E.gpuNotes || null;
out.result = calls.length === 0 && seen ? 'PASS: 0 creations' : (seen ? `FAIL: ${calls.length} creations` : 'FAIL: the wrapper saw nothing');
out.calls = calls.slice(0, 20);
return out;
