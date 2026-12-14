// Wind with height (physics round W9, game/shear.js).
//   log law   under 100 m the speed is the log law's, ln((z - d) / z0) / ln(10 / z0), exactly; 1 at the grid's 10 m
//   join      the power law above 100 m starts where the log law ends (no step), and stops at the top, 1 km
//   veer      no turn at 10 m, half the 25 degrees at the geometric middle (100 m), all of it at 1 km and above
//   clouds    the wind the clouds take (at 1 km) is about what the wind 1.5 km up (850 hPa) is over land: 1.6 to 2.6
//             times the 10 m wind over grass, less over smooth snow and desert flats, more over the forest
//   forest    under the forest's top it dies away as exp(-2.5 (1 - z / h)): 8 % of the top's at the ground; no NaN
//   shader    the WGSL shearAt gives what speedAt and veerAt give
// node tools/tests/shear.test.mjs (exits 1 on a failure)
import { speedAt, veerAt, windAtHeight, landOf, PROFILE, shearWGSL } from '../../src/game/shear.js';
const fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const grass = landOf({ id: 'prairie' }), snow = landOf({ id: 'snow' }), forest = landOf({ id: 'jungle' }), desert = landOf({ id: 'desert' });
{ let worst = 0; for (const z of [0.5, 2, 5, 10, 30, 80]) worst = Math.max(worst, Math.abs(speedAt(z, grass.z0) - Math.log(z / grass.z0) / Math.log(10 / grass.z0)));
  out.logErr = worst; check('log law: exact under 100 m, 1 at 10 m', worst < 1e-9 && Math.abs(speedAt(10, grass.z0) - 1) < 1e-12, out); }
{ const a = speedAt(100, grass.z0), b = speedAt(100.001, grass.z0), t = speedAt(1000, grass.z0), t2 = speedAt(3000, grass.z0);
  out.join = { at100: +a.toFixed(4), justOver: +b.toFixed(4), at1k: +t.toFixed(3), at3k: +t2.toFixed(3) };
  check('join: no step at 100 m, flat above 1 km', Math.abs(a - b) < 1e-4 && Math.abs(t - t2) < 1e-12, out.join); }
{ const d = a => a * 180 / Math.PI; out.veer = [10, 100, 1000, 2000].map(z => +d(veerAt(z)).toFixed(2));
  check('veer: 0, 12.5, 25, 25 degrees', Math.abs(out.veer[0]) < 1e-9 && Math.abs(out.veer[1] - 12.5) < 1e-6 && Math.abs(out.veer[2] - 25) < 1e-6 && Math.abs(out.veer[3] - 25) < 1e-6, out.veer);
  const w = windAtHeight(10, 0, 1000, grass.z0); out.turnTest = w.map(v => +v.toFixed(2));
  check('veer: to the right (+x looking along -z): a wind toward -z turns toward +x aloft', windAtHeight(0, -10, 1000, grass.z0)[0] > 0, out); }
{ out.clouds = { grass: +speedAt(PROFILE.top, grass.z0).toFixed(2), snow: +speedAt(PROFILE.top, snow.z0).toFixed(2), desert: +speedAt(PROFILE.top, desert.z0).toFixed(2), forest: +speedAt(PROFILE.top, forest.z0, forest.d).toFixed(2) };
  check('clouds: 1.6 to 2.6 times the 10 m wind over grass; smooth land less, the forest more', out.clouds.grass >= 1.6 && out.clouds.grass <= 2.6 && out.clouds.snow < out.clouds.grass && out.clouds.forest > out.clouds.grass, out.clouds); }
{ let bad = 0, low = Infinity; for (let z = 0; z <= 3000; z += 0.5) { const s = speedAt(z, forest.z0, forest.d); if (!Number.isFinite(s)) bad++; low = Math.min(low, s); }
  out.forestLow = +low.toFixed(4);
  out.forestGround = +(speedAt(0, forest.z0, forest.d) / speedAt(forest.d / 0.7, forest.z0, forest.d)).toFixed(3);
  check('forest: some 8 % of the crown top\'s at the ground, never nought, no NaN', bad === 0 && low > 0.05 && Math.abs(out.forestGround - Math.exp(-2.5)) < 1e-3, out); }
{ // the WGSL, worked out by hand the way the shader does it
  const src = shearWGSL(), num = re => Number(src.match(re)[1]);
  const alpha = num(/pow\(min\(zz, [\d.]+\) \/ [\d.]+, ([\d.]+)\)/), va = num(/let a = ([\d.]+) \*/);
  const wg = (wx, wz, z, z0, d) => { const hc = d / 0.7, zt = d > 0 ? Math.max(z, hc) : z, zz = Math.max(zt - d, z0 * 1.0001), ref = Math.log(10 / z0); let s = Math.max(Math.log(Math.min(zz, 100) / z0), 0.0001) / ref; if (zz > 100) s *= Math.pow(Math.min(zz, 1000) / 100, alpha); if (d > 0 && z < hc) s *= Math.exp(-2.5 * (1 - Math.max(z, 0) / hc));
    const a = va * Math.min(Math.max(Math.log(Math.max(z - d, 10) / 10) / Math.log(100), 0), 1); return [(wx * Math.cos(a) - wz * Math.sin(a)) * s, (wx * Math.sin(a) + wz * Math.cos(a)) * s]; };
  let worst = 0; for (const z of [1, 8, 40, 150, 600, 2000]) for (const L of [grass, forest]) { const a = wg(7, -3, z, L.z0, L.d), b = windAtHeight(7, -3, z, L.z0, L.d); worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1])); }
  out.shaderErr = worst; check('shader: the WGSL matches the CPU to 1e-4 m/s', worst < 1e-4, out); }
// the jungle floor (the lead's check): as a share of the grid's wind, at 0, 1, 2 and 5 m
out.jungleFloor = [0, 1, 2, 5].map(z => +speedAt(z, forest.z0, forest.d).toFixed(3));
check('jungle: the floor keeps some 8 % of the grid\'s wind, rising into the crowns', out.jungleFloor[0] > 0.05 && out.jungleFloor[3] > out.jungleFloor[0], out.jungleFloor);
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('shear: all pass');
