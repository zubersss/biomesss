// What a held Gather costs the simulation: the game's own timer over drawn frames, with no power, with a gather as
// it was (34 m/s2, no might), with a great gather at the full (75 m/s2, might 1) and, to compare, with a lift.
// The software GPU's milliseconds are not the phone's: read them against each other.
// Usage: node tools/phys.cjs tools/tests/gather-cost.js --url "?place=prairie&nogov&nofolk&frames=30" --w 1204 --h 540
const t = g.engine.timer; if (!t) return 'no timer';
const N = +(new URLSearchParams(location.search).get('frames') || 30);
const x = g.player.x + 30, z = g.player.z - 30;
const measure = async () => {
  await h.show(6);
  const runs = t.names.map(() => []); let last = -1; const prev = t.onResult;
  t.onResult = (frame, ms, busy, ran) => { if (prev) prev(frame, ms, busy, ran); if (frame === last) return; last = frame; for (let i = 0; i < t.n; i++) if (ran[i]) runs[i].push(ms[i]); };
  await h.show(N);
  t.onResult = prev;
  const o = {}; let sum = 0;
  // (per frame: a stage that runs every other frame counts half)
  t.names.forEach((n, i) => { const a = runs[i].slice().sort((p, q) => p - q); if (a.length) { o[n] = +a[a.length >> 1].toFixed(2); sum += a[a.length >> 1] * a.length / N; } });
  o.perFrame = +sum.toFixed(2);
  return o;
};
const out = {};
h.clearBrushes(); out.none = await measure();
h.brush(0, { kind: 4, x, z, r: 50, s: 34, mode: 2, last: 0 }); out.gather = await measure();
h.brush(0, { kind: 4, x, z, r: 50, s: 74.8, mode: 2, last: 1 }); out.great = await measure();
h.brush(0, { kind: 4, x, z, r: 50, s: 3, mode: 3, last: -1 }); out.lift = await measure();
h.clearBrushes();
// only the simulation's stages and the total, side by side
const keys = Object.keys(out.none).filter(k => Object.values(out).some(o => Math.abs((o[k] || 0) - (out.none[k] || 0)) > 0.3) || k === 'perFrame');
const table = {}; for (const k of keys) table[k] = Object.fromEntries(Object.entries(out).map(([n, o]) => [n, o[k]]));
return table;
