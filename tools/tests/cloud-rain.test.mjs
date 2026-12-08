// The rain clouds and the thunderhead's weather (game/cloudpush.js RAIN_CLOUD, HEAD_SKY; the owner on build 950: "the
// storm clouds should be darker and have rain and actually lighting coming out of them same for the rain ones", and
// "the clouds I gather should first make a storm cloud"): a cloud the Water soaked rains out of its base through a
// storm slot the storms leave free, and strikes out of its base; the thunderhead rains and strikes from its first
// seconds; nothing rains where nothing is loaded; a storm's slot is never taken.   node tools/tests/cloud-rain.test.mjs
const root = process.env.CLOUD_ROOT || new URL('../../', import.meta.url).pathname;
const { CloudSeeds, SEED_COUNT, SEED_FLOATS } = await import(root + 'src/gpu/cloudseeds.js');
const { CloudBodies, FORCE_FLOATS, FORCE_MAX, F_WET, F_GATHER } = await import(root + 'src/gpu/cloudbodies.js');
const { CloudPush, RAIN_CLOUD, HEAD_SKY } = await import(root + 'src/game/cloudpush.js');
const { CLOUD_BOLT, PLAIN, Powers } = await import(root + 'src/game/powers.js');

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL: ' + m); } else if (process.env.V) console.log('PASS ' + m); };
const F = new Float32Array(FORCE_MAX * FORCE_FLOATS);
const put = (i, kind, x, z, r, k, m = 0) => { const o = i * FORCE_FLOATS; F.fill(0, o, o + FORCE_FLOATS); F[o] = kind; F[o + 1] = x; F[o + 2] = z; F[o + 3] = r; F[o + 4] = k; F[o + 7] = m; };
const X = 8000, Z = 9000, BASE = 500, GROUND = 0;
const onCloud = (sd, x, z) => { let bx = x, bz = z, best = 1e9; for (let q = 0; q < SEED_COUNT; q++) { const o = q * SEED_FLOATS; if (sd.data[o + 4] < 0.3) continue; const d = Math.hypot(sd.data[o] - x, sd.data[o + 1] - z); if (d < best) { best = d; bx = sd.data[o]; bz = sd.data[o + 1]; } } return [bx, bz]; };
// (the powers as cloudpush reads and writes them: the brushes (none), the storm slots, what falls, the strikes)
const powers = () => {
  const P = { b: new Float32Array(96), storms: new Float32Array(48), falls: new Float32Array(4), strikes: [], sheets: [] };
  P._strike = (x, z, power, look, lit, how, top) => P.strikes.push({ x, z, top });
  P._sheet = (x, z) => P.sheets.push({ x, z });
  P._height = () => GROUND;
  P.cloudTop = (x, z, base = null) => Powers.prototype.cloudTop.call(P, x, z, base);      // (the powers' own)
  return P;
};
const setup = () => {
  const sd = new CloudSeeds({ cover: 0.44, type: 0.58 }); sd.all();
  const bd = new CloudBodies(sd);
  const E = { cloudForces: new Float32Array(FORCE_MAX * FORCE_FLOATS), cloudSeeds: sd, worldPos: new Float32Array(4), cloudBase: BASE };
  return { sd, bd, E, cp: new CloudPush(), P: powers(), cam: { x: X, z: Z } };
};
// (a frame: the powers have written their storms afresh (o.fill(0) in Powers._stormsStep), the bodies step, then cloudpush)
const frame = (s, n, storms = null, dt = 1 / 30) => {
  s.P.storms.fill(0); s.P.falls[3] = 0; if (storms) storms(s.P);
  s.bd.step(dt, F, n);
  s.cp.update(dt, s.P, {}, s.E, s.cam);
};
const slots = P => [0, 1, 2, 3].filter(i => P.storms[i * 12 + 3] > 0 && P.storms[i * 12 + 11] === 1);

// ---- where a bolt out of a cloud starts (Powers.cloudTop) and where a flash inside one stands (Powers._sheet), with
// the clouds' base known and before the clouds are out (cloudpush's base is null then: no number, though null > -1e6
// holds in JS)
{
  const Q = { _height: () => 40, cloudBaseAt: () => 130, _bolts: [], flash: 0 };
  ok(Powers.prototype.cloudTop.call(Q, 0, 0) === 130 - 40 + CLOUD_BOLT.into, 'cloudTop: ' + CLOUD_BOLT.into + ' m into the cloud over its base (' + Powers.prototype.cloudTop.call(Q, 0, 0) + ')');
  ok(Powers.prototype.cloudTop.call(Q, 0, 0, 2000) === CLOUD_BOLT.most, 'cloudTop: never over ' + CLOUD_BOLT.most + ' m');
  Q.cloudBaseAt = () => null;
  ok(Powers.prototype.cloudTop.call(Q, 0, 0) === PLAIN.top, 'cloudTop: no clouds yet, the plain height (' + Powers.prototype.cloudTop.call(Q, 0, 0) + ')');
  Powers.prototype._sheet.call(Q, 0, 0, 1, 1);
  const bt = Q._bolts[0];
  ok(bt && bt.top === 0 && Math.abs(bt.y - (40 + PLAIN.top - 60)) < 1e-6, 'sheet: no clouds yet, it stands where a plain bolt would come from (' + (bt && bt.y) + ')');
  Q.cloudBaseAt = () => 130; Powers.prototype._sheet.call(Q, 0, 0, 1, 1);
  ok(Math.abs(Q._bolts[1].y - 70) < 1e-6, 'sheet: 60 m under the clouds\' base (' + Q._bolts[1].y + ')');
}

// ---- nothing loaded: nothing rains, nothing strikes
{
  const s = setup();
  for (let t = 0; t < 5; t += 1 / 30) frame(s, 0);
  ok(slots(s.P).length === 0 && s.P.strikes.length === 0 && s.P.sheets.length === 0, 'idle: no rain, no bolt, no flash');
}

// ---- the Water poured into a cloud: it rains out of its base, then strikes out of it
{
  const s = setup(), [cx, cz] = onCloud(s.sd, X, Z);
  put(0, F_WET, cx, cz, 60, 1);
  for (let t = 0; t < 3; t += 1 / 30) frame(s, 1);
  const k = slots(s.P);
  ok(k.length >= 1, 'water: the soaked cloud rains (' + k.length + ' slot)');
  if (k.length) {
    const j = k[0] * 12, d = Math.hypot(s.P.storms[j] - cx, s.P.storms[j + 1] - cz);
    ok(d < 120, 'water: its rain falls under it (' + d.toFixed(0) + ' m off)');
    ok(s.P.storms[j + 3] <= 0.02, 'water: as rain only, too weak to stack the seeds or stand a thundercloud (' + s.P.storms[j + 3] + ')');
    ok(s.P.storms[j + 10] >= RAIN_CLOUD.call[0] && s.P.falls[k[0]] > 0, 'water: it calls rain down (' + s.P.storms[j + 10].toFixed(2) + ') and some falls besides (' + (s.P.falls[k[0]] * 1000).toFixed(2) + ' mm/s)');
    ok(s.P.storms[j + 8] === 0, 'water: its slot is not held (the sky\'s storm tower stays a storm\'s)');
  }
  // let go: it rains on, and strikes out of its base
  F.fill(0);
  for (let t = 0; t < 20; t += 1 / 30) frame(s, 0);
  ok(slots(s.P).length >= 1, 'water: 20 s after the pour it still rains');
  ok(s.P.strikes.length >= 2, 'water: the soaked cloud strikes (' + s.P.strikes.length + ' bolts in 20 s)');
  ok(s.P.sheets.length >= 4, 'water: and flashes inside between (' + s.P.sheets.length + ')');
  const tops = s.P.strikes.map(b => b.top);
  ok(tops.every(t => t > BASE - GROUND && t <= CLOUD_BOLT.most), 'water: each bolt starts in the cloud, over its base (' + tops.map(t => t.toFixed(0)).join(', ') + ' m; base ' + BASE + ' m)');
  // a storm's slots are never taken; with all four taken, it does not rain
  const busy = P => { for (let i = 0; i < 4; i++) { P.storms[i * 12 + 3] = 0.6; P.storms[i * 12 + 11] = i === 3 ? 1 : 0; } };
  frame(s, 0, busy);
  ok([0, 1, 2].every(i => s.P.storms[i * 12 + 11] === 0 && Math.abs(s.P.storms[i * 12 + 3] - 0.6) < 1e-6), 'water: a storm\'s slot is left to it');
}

// ---- the Gather: a storm cloud from its first seconds, raining and striking, before any ball
{
  const s = setup(), [cx, cz] = onCloud(s.sd, X, Z);
  put(0, F_GATHER, cx, cz, 300, 1, 1);
  let rained = -1, struck = -1, sq = 0;
  for (let t = 0; t < 5; t += 1 / 30) {
    frame(s, 1);
    if (rained < 0 && s.P.storms[3 * 12 + 3] > 0 && s.P.falls[3] > 0) rained = t;
    if (struck < 0 && s.P.strikes.length) struck = t;
    if (t < 4.5) sq = Math.max(sq, s.bd.head.sq || 0);
  }
  ok(rained >= 0 && rained < 2.5, 'gather: the thunderhead rains within 2.5 s (' + rained.toFixed(1) + ' s; its call ' + s.P.storms[46].toFixed(2) + ')');
  ok(struck >= 0 && struck < 5, 'gather: and strikes before 5 s (' + struck.toFixed(1) + ' s; ' + s.P.strikes.length + ' bolts)');
  ok(sq === 0, 'gather: none of it squeezed into a ball in its first 4.5 s');
  ok(s.P.strikes.every(b => b.top > BASE - GROUND - 60), 'gather: its bolts start in it (' + s.P.strikes.map(b => b.top.toFixed(0)).join(', ') + ' m)');
  ok(s.cp.head.k >= HEAD_SKY.bolt, 'gather: dark enough to strike (k ' + s.cp.head.k.toFixed(2) + ')');
}

if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('cloud-rain: all passed');
