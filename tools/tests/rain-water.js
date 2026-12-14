// Rain on water (physics round F8), on the lab pond: rain at 10 and at 50 mm/h for 5 s each; the ripples' RMS height and
// the pond's mean over the wet cells within 6 m. Marshall-Palmer drops each pushing aside their crater (game/rainwater.js):
// heavier rain roughens the pond more, by its craters' water, and the level stays (the push is balanced cell by cell).
// ?rainwater=0: a fixed push of 0.5 m/s on a twentieth of the cells, whatever the rain.
// node tools/phys.cjs tools/tests/rain-water.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const FC = 0.25, FN = 512, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0; h.clearBrushes();
g.world.footX = g.world.footZ = -1e4; g.world.footDown = 0; g.world.wade = 0;
const X = 420, Z = 640;
await h.stand(X, Z + 20, 0, 0.6, 10); g.world.footX = g.world.footZ = -1e4; await h.run(60);
const fineAt = (x, z) => { const cx = Math.floor(x / FC), cz = Math.floor(z / FC); return ((((cz % FN) + FN) % FN) * FN + (((cx % FN) + FN) % FN)) * 4; };
const stat = async () => { const Fi = await h.read('Fi'); let s = 0, s2 = 0, c = 0; for (let dz = -6; dz <= 6; dz += FC) for (let dx = -6; dx <= 6; dx += FC) { const k = fineAt(X + dx, Z + dz); if (Fi[k + 2] > 2048) continue; s += Fi[k + 1]; s2 += Fi[k + 1] ** 2; c++; } return { rmsMm: +(1000 * Math.sqrt(s2 / Math.max(c, 1))).toFixed(3), meanMm: +(1000 * s / Math.max(c, 1)).toFixed(3) }; };
await h.run(300);                                  // (the pond settles from being stood beside)
out.calm = await stat();
for (const R of [10, 50]) { g.world.rain = R / 3.6e6; await h.run(150); out['r' + R] = await stat(); }
g.world.rain = 0;
want('heavier rain roughens the pond more', out.r50.rmsMm > out.r10.rmsMm && out.r10.rmsMm > out.calm.rmsMm, out);
want('rain leaves the pond\'s level (under 2 mm)', Math.abs(out.r50.meanMm) < 2, out);
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
