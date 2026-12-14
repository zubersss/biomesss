// Prints that fill (physics round F9), on the lab's dunes: a foot put down on dry sand (a 3 cm print), then a steady
// 12 m/s wind for 20 s; how much of the print is left, against Owen's flux at the wind the field has there,
// morfac q / (rho L_s) (game/printfill.js). ?fill=0: 0.002 of its depth a second per m/s over 5 m/s.
// node tools/phys.cjs tools/tests/print-fill.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --w 640 --h 360
if (g.map.meta.id !== 'lab') throw Error('Use ?place=lab');
const FC = 0.25, FN = 512, n = g.map.n, cell = g.map.cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0; h.clearBrushes();
const X = 537, Z = 384;
await h.stand(X + 3, Z + 3, 0, 0.6, 6); g.world.footX = g.world.footZ = -1e4; await h.run(4);
const fineAt = (x, z) => { const cx = Math.floor(x / FC), cz = Math.floor(z / FC); return ((((cz % FN) + FN) % FN) * FN + (((cx % FN) + FN) % FN)) * 4; };
g.player.onGround = true; g.world.footX = X + 0.05; g.world.footZ = Z + 0.05; g.world.footDown = 1; g.world.footYaw = 0; await h.run(1);
g.world.footX = g.world.footZ = -1e4; g.world.footDown = 0; await h.run(1);
const d0 = (await h.read('Fi'))[fineAt(X + 0.05, Z + 0.05)];
g.world.wind = [12, 0];
await h.run(120);                                    // (the wind field comes up to speed)
const W = await h.read('wind'), nw = Math.round(Math.sqrt(W.length / 4)), wcs = n * cell / nw, wk = (Math.floor(Z / wcs) * nw + Math.floor(X / wcs)) * 4;
const u = Math.hypot(W[wk], W[wk + 1]);
const d1 = (await h.read('Fi'))[fineAt(X + 0.05, Z + 0.05)];
await h.run(600);
const d2 = (await h.read('Fi'))[fineAt(X + 0.05, Z + 0.05)];
// Owen's flux at that wind (the stand-in's numbers)
const us = 0.4 / Math.log(10 / 1e-4) * u, ust = 0.22, q = us > ust ? 2.6 * 1.2 / 9.81 * us ** 3 * (1 - ust * ust / (us * us)) : 0;
const rate = 100 * q / (1600 * 2);
out.print = { first: +d0.toFixed(4), atWind: +d1.toFixed(4), after20s: +d2.toFixed(4), windHere: +u.toFixed(2), fillPerS: +rate.toExponential(2), expectAfter: +Math.max(d1 - rate * 20, 0).toFixed(4) };
want('the print fills at Owen\'s flux at the wind there (within 3 mm over 20 s)', Math.abs(d2 - Math.max(d1 - rate * 20, 0)) < 0.003, out.print);
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
