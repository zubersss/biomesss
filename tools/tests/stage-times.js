// Times the GPU's stages and passes over a number of drawn frames (the game's own timestamp timer) and returns
// the median and minimum ms of each slot that ran. Stand where the URL puts the player; ?frames=N in the URL (default 40).
// Usage: node tools/phys.cjs tools/tests/stage-times.js --url "?place=prairie&nogov&nofolk&frames=40" --w 1204 --h 540
const t = g.engine.timer; if (!t) return 'no timer';
const N = +(new URLSearchParams(location.search).get('frames') || 40);
await h.show(10);
const runs = t.names.map(() => []);
let last = -1; const prev = t.onResult;
t.onResult = (frame, ms, busy, ran) => { if (prev) prev(frame, ms, busy, ran); if (frame === last) return; last = frame; for (let i = 0; i < t.n; i++) if (ran[i]) runs[i].push(ms[i]); };
await h.show(N);
t.onResult = prev;
const out = {};
t.names.forEach((n, i) => { const a = runs[i].slice().sort((x, y) => x - y); if (a.length) out[n] = { med: +a[a.length >> 1].toFixed(3), min: +a[0].toFixed(3), runs: a.length }; });
return out;
