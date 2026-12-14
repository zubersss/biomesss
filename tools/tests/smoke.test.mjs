// Smoke that matters (physics round L7, game/smoke.js): the air box's smoke in mg/m3 of PM2.5 from the fuel burnt
// (Andreae 2019), dimming the sun by Beer and Lambert (mee 4 m2/g, Reid et al. 2005) and reddening it (Angstrom), and
// the fire's water lifted with it into a cap of cloud. Checks the numbers against their sources, the CPU twin of a
// column of the box, and that ?smoke=0 leaves the two stages as they were, text for text.
// Run: node tools/tests/smoke.test.mjs
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert';
import crypto from 'node:crypto';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const imp = p => import(pathToFileURL(path.join(root, p)).href);
const S = await imp('src/game/smoke.js');
const F = await imp('src/game/fire.js');
const W = await imp('src/gpu/wgsl/sim.js');
const { AERO } = S;
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (tol ${tol})`);

ok('units: the old smoke unit is the mg/m3 that dims a 110 m step alike', () => {
  near(AERO.oldUnit, 1.636, 0.001, 'old unit mg/m3');
  // one old unit through a step: exp(-0.9 x 0.8) then, exp(-mee x rho x 110) now
  near(S.through(S.smokeTau(AERO.oldUnit, AERO.step)), Math.exp(-0.72), 1e-9, 'one unit through a step');
  near(S.smokeTau(1000, 1), AERO.mee, 1e-12, 'a g/m3 over a metre is mee');
});

ok('sources: emission factors, extinction, Angstrom, water of burning', () => {
  assert.deepStrictEqual(AERO.ef, { grass: 6.7, tropical: 8.3, boreal: 18.7, temperate: 18.5 });     // Andreae 2019 Table 1
  assert.strictEqual(S.forestEF('jungle'), 8.3); assert.strictEqual(S.forestEF('snow'), 18.7); assert.strictEqual(S.forestEF('prairie'), 18.5);
  assert.strictEqual(AERO.mee, 4.0); assert.strictEqual(AERO.dustMee, 0.6);
  assert.ok(AERO.angstrom >= 1.5 && AERO.angstrom <= 2.0);
  near(AERO.water, 0.556, 0.001, 'cellulose water, kg/kg');
  near(AERO.heat, 18608, 1, 'heat content kJ/kg');
  // saturation vapour density, g/m3 (tables: 30.4 at 30 C, 17.3 at 20 C, 4.85 at 0 C)
  near(S.rhoSat(30), 30.4, 0.2, 'rho_sat 30 C'); near(S.rhoSat(20), 17.3, 0.1, 'rho_sat 20 C'); near(S.rhoSat(0), 4.85, 0.05, 'rho_sat 0 C');
});

ok('burning: fuel consumed is the reaction intensity over the heat content; the power burns past extinction', () => {
  for (const [model, m] of [[0, 0.06], [1, 0.12], [0, 0.2]]) {
    const r = S.burnRate(model, m, 1);
    near(r, F.reaction(model, m) / AERO.heat, 1e-12, `model ${model} m ${m}`);
    assert.ok(r > 0.005 && r < 0.06, `a few hundredths of a kg a m2 a second: ${r}`);
    near(S.smokeFlux(model, m, 0.5, 8.3), 0.5 * r * (model === 1 ? 8.3 : 6.7), 1e-12, 'half alight, its EF');
    near(S.waterFlux(model, m, 1), r * (AERO.water + m), 1e-12, 'water: burning plus moisture');
  }
  near(S.burnRate(1, 0.4, 1), F.PLUME.power / F.PLUME.convective / AERO.heat, 1e-12, 'past extinction: the power release');
  for (const v of [NaN, Infinity, -1]) { assert.ok(Number.isFinite(S.burnRate(0, v, 1))); assert.ok(Number.isFinite(S.burnRate(0, 0.1, v))); }
  assert.strictEqual(S.burnRate(0, 0.06, 0), 0);
});

ok('colour: red kept, green and blue taken down by Angstrom, more with a lower sun, none without smoke', () => {
  assert.deepStrictEqual(S.smokeTint(0, 0.6), [1, 1, 1]);
  const t = S.smokeTint(1, 0.64), lo = S.smokeTint(1, 0.2);
  assert.strictEqual(t[0], 1); assert.ok(t[1] < 1 && t[2] < t[1], `orange: ${t}`);
  assert.ok(lo[1] < t[1] && lo[2] < t[2], 'lower sun, deeper orange');
  near(S.angstromRatio(450) / S.angstromRatio(650), Math.pow(450 / 650, -AERO.angstrom), 1e-12, 'Angstrom law');
  for (const v of [NaN, Infinity, -3]) S.smokeTint(v, v).forEach(c => assert.ok(Number.isFinite(c) && c <= 1 && c >= 0));
  near(S.aod(1, 10), AERO.mee + 10 * AERO.dustMee, 1e-12, 'aod of a g/m2 of smoke and 10 of dust');
});

// the twin: a column of the box over a fire, two minutes at the box's 4-frame step
function run(place, burning, smoke = true) {
  const p = { jungle: [0.88, 29, 1, 0.15, 8.3], prairie: [0.55, 24, 0, 0.07, 18.5] }[place];
  const c = new S.Column(p[0], p[1]);
  for (let i = 0; i < 30 * 120; i++) c.step(4 / 30, burning, p[2], p[3], p[4], smoke);
  return { c, sky: c.sky(0.64, smoke) };
}
ok('twin: no fire, the same air as before (no smoke, the same light)', () => {
  for (const place of ['jungle', 'prairie']) {
    const a = run(place, 0, true), b = run(place, 0, false);
    assert.deepStrictEqual(Array.from(a.c.vap), Array.from(b.c.vap)); assert.deepStrictEqual(Array.from(a.c.cloud), Array.from(b.c.cloud));
    assert.strictEqual(a.sky.light, b.sky.light); assert.strictEqual(a.sky.aod, 0);
  }
});
ok('twin: a big fire grows a cap of cloud, a small one does not; on the prairie only the fire\'s own water does it', () => {
  const CAP = 0.3;      // (a layer's cloud the cloud body draws as a solid lump: 1.6 x cloud - 0.3 over its own)
  for (const place of ['jungle', 'prairie']) {
    const big = run(place, 0.3), small = run(place, 0.005);
    assert.ok(big.sky.cloudTop.most > CAP && big.sky.cloudTop.at >= 200, `${place} big: ${JSON.stringify(big.sky.cloudTop)}`);
    assert.ok(small.sky.cloudTop.most < 0.05, `${place} small: ${JSON.stringify(small.sky.cloudTop)}`);
    assert.ok(big.sky.light < 0.01 && small.sky.light > 0.6, `${place} light under: ${big.sky.light}, ${small.sky.light}`);
  }
  assert.ok(run('prairie', 0.3, false).sky.cloudTop.most < 0.01, 'the old law (no water from the fire): no cap on the prairie');
  for (const place of ['jungle', 'prairie']) for (const k of run(place, 0.3).c.smoke) assert.ok(k >= 0 && k <= AERO.most);
});

const sha = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
ok('?smoke=0: the clouds and sky map stages text for text as before round L7', () => {
  assert.strictEqual(sha(W.cloudsStage(false)), '5e8860fa1bb33ae4');
  assert.strictEqual(sha(W.sky2dStage(false)), '4916f60ccd60dc42');
});
ok('GPU numbers: the stages carry the twin\'s constants', () => {
  const c = W.cloudsStage(true), k = W.sky2dStage(true);
  assert.ok(c.includes(`* ${(1000 / AERO.layer).toFixed(4)};`), 'smoke into the layer, mg/m3 per g/m2');
  assert.ok(c.includes(`${(AERO.mee / 1000 * AERO.step).toFixed(4)} * step(`), 'Beer-Lambert per 110 m step');
  assert.ok(c.includes(`select(${AERO.ef.grass.toFixed(2)}, U.fuel.z, model == 1)`), 'grass EF, forest EF from the CPU');
  assert.ok(c.includes(`/ ${AERO.oldUnit.toFixed(4)}, 2.0) * 1.6`), 'its lift in the old unit');
  assert.ok(c.includes('binding(8) var oC'), 'X bound before the output');
  assert.ok(k.includes('fn dustColumn(p : vec2i) -> f32'), 'the dust read for the ground helper');
  assert.ok(k.includes(`${(AERO.mee / 1000 * AERO.layer).toFixed(4)} / max(U.sun.y, 0.15)`), 'slant path per layer');
  assert.ok(!/NaN|undefined/.test(c + k));
});
console.log(`smoke: ${n} tests passed`);
