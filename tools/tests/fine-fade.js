// Footprints and the trail through grass fade as designed (ground-grass port 2): in calm, dry weather one foot comes
// down for one step, then the fine window's trodden (x) and brushed (w) values at that texel are read after 300 steps
// (and 900 with &long=1). Every stage but the wind and the fine detail is switched off (they hand their fields on).
// Expect after 300: brushed 0.895 +- 0.015; after 900: 0.717 +- 0.03. The print is its depth in metres since physics
// round "fine" (5 mm in dry earth), softening at 0.001 a second where nothing fills it: of what it was, 0.990 +- 0.01
// after 300 steps, 0.970 +- 0.02 after 900 (until then a share 0..1 fading at 0.004 a second: 0.961, 0.887).
// node tools/phys.cjs tools/tests/fine-fade.js --url "?place=prairie&nogov&nofolk"
const sim = g.engine.sim, P = new URLSearchParams(location.search), out = {};
const FC = 0.25, FN = 512;
g.world.wind = [0, 0]; g.world.windBase = null; g.world.gust = 0; g.world.rain = 0;
if (g.world.sky) { g.world.sky.rainCall = 0; }
for (const st of sim.stages) if (st.name !== 'wind' && st.name !== 'fine detail') sim.off.add(st.name);
await h.run(20);                                         // (the wind field calms)
const cx = Math.floor(g.player.x / FC) + 3, cz = Math.floor(g.player.z / FC);
const fx = (cx + 0.5) * FC, fz = (cz + 0.5) * FC;
const texel = (((cz % FN) + FN) % FN) * FN + (((cx % FN) + FN) % FN);
const readAt = async () => { const d = await h.read('Fi'); return { tread: +d[texel * 4].toFixed(4), brushed: +d[texel * 4 + 3].toFixed(4) }; };
const wind = await h.read('wind'); const nw = Math.round(Math.sqrt(wind.length / 4)), wcs = g.map.n * g.map.cell / nw;
const wc = Math.floor(g.player.z / wcs) * nw + Math.floor(g.player.x / wcs); out.localWind = +Math.hypot(wind[wc * 4], wind[wc * 4 + 1]).toFixed(2);
// one step with the foot down at the texel's centre (h.run steps the game paused: main.js does not move the foot)
g.player.onGround = true; g.world.footX = fx; g.world.footZ = fz; g.world.footDown = 1;
await h.run(1);
g.world.footDown = 0; g.world.footX = g.world.footZ = -1e4;
out.s0 = await readAt();
await h.run(300); out.s300 = await readAt();
if (P.get('long') === '1') { await h.run(600); out.s900 = await readAt(); }
const fails = [];
out.kept300 = +(out.s300.tread / Math.max(out.s0.tread, 1e-9)).toFixed(4);
if (!(out.s0.tread > 0.003 && out.s0.tread < 0.03)) fails.push('tread@0 (a print in earth, mm)');
if (Math.abs(out.kept300 - 0.990) > 0.01) fails.push('tread@300');
if (Math.abs(out.s300.brushed - 0.895) > 0.015) fails.push('brushed@300');
if (out.s900) { out.kept900 = +(out.s900.tread / Math.max(out.s0.tread, 1e-9)).toFixed(4); if (Math.abs(out.kept900 - 0.970) > 0.02) fails.push('tread@900'); if (Math.abs(out.s900.brushed - 0.717) > 0.03) fails.push('brushed@900'); }
sim.off.clear();
out.result = fails.length ? 'FAIL ' + fails.join(' ') : 'PASS';
return out;
