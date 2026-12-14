// Ripples that know the depth, and real footprints (physics round "fine"): on the lab, the fine window's rings and prints.
//   speed    a splash in the pond's most even shallow and deep water (0.55 m and 1.56 m: it is 1.6 m at most); the
//            time its ring's leading trough takes from 1 m out to 3 m: long waves run at sqrt(g h), 2.3 and 3.9 m/s
//            (until this round every depth ran at one speed: 1.76 m/s measured here)
//   bank     a splash 2 m from the bank: the height half-way to it over 80 steps (reported only: see below)
//   level    30 s of wading in the pond: its ripples' mean height after (round 1: +102 mm; now 0.6)
//   wash     the share of a gentle wash foamed (reported only: see below)
//   prints   a foot put down on earth, sand and deep snow (the lab's dunes and its snowy hill): the print's depth in m
//            (until this round 0.59 everywhere: a share, not a depth); and a trail of six steps: its long axis
//            against the heading
// node tools/phys.cjs tools/tests/fine-waves.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/fw.png --w 640 --h 360
// The same script on ?place=snow measures a print in that map's snow. Run it on the build before as well (the numbers,
// not the verdict, are what to compare); it exits 1 when it fails.
const sim = g.engine.sim, map = g.map, n = map.n, cell = map.cell, FN = 512, FC = 0.25;
const out = {}, fails = [];
const say = (...a) => console.log('row ' + a.map(v => typeof v === 'string' ? v : JSON.stringify(v)).join(' '));
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
g.world.wind = [0.01, 0]; g.world.gust = 0; g.world.rain = 0;
const noFeet = () => { g.world.footX = g.world.footZ = -1e4; g.world.footDown = 0; g.world.wade = 0; };
noFeet(); h.clearBrushes();
// (the game's splashes keep their own array, which the drawn frame steps: written in place)
const splashes = a => { if (g.world.splashes && g.world.splashes.a) g.world.splashes.a.set(a.slice(0, g.world.splashes.a.length)); };
const fineAt = (Fi, x, z) => { const cx = Math.floor(x / FC), cz = Math.floor(z / FC); const i = ((cx % FN) + FN) % FN, j = ((cz % FN) + FN) % FN; return (j * FN + i) * 4; };
let D = null;
const depthAt = (x, z) => D[Math.min(n - 1, Math.max(0, Math.floor(z / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor(x / cell)))];

if (map.meta.id === 'lab') {
  await h.stand(420, 640, 0, 0.6, 20); noFeet();
  await h.run(240); D = await h.read('D');
  // the most even water: spots whose depth stays within 20% of its mean out to r; the shallowest and the deepest
  // (the lab's pond is 1.6 m at most and its margins steep: the sea round it is deeper, but has swell)
  const spots = r => {
    const all = [];
    for (let z = 580; z <= 700; z += 1.5) for (let x = 360; x <= 480; x += 1.5) {
      const v = []; for (let a = 0; a < 16; a++) for (const rr of [0, r * 0.5, r]) v.push(depthAt(x + rr * Math.cos(a * Math.PI / 8), z + rr * Math.sin(a * Math.PI / 8)));
      const m = v.reduce((s, w) => s + w, 0) / v.length;
      if (m > 0.15 && v.every(w => Math.abs(w - m) < 0.2 * m)) all.push({ x, z, mean: m });
    }
    all.sort((a, b) => a.mean - b.mean);
    return all.length ? [all[0], all[all.length - 1]] : [null, null];
  };
  // the time the ring's crest passes radii r1 and r2 (the mean height over 24 bearings at its lowest: the splash
  // pushes the water down, so the leading crest is a trough)
  const ring = async (p, r1, r2, steps) => {
    await h.run(30);
    const dt = g.world.dt, rec = [];
    for (let s = 0; s < steps; s++) {
      splashes(s < 4 ? [p.x, p.z, 1, 0.5, 0, 0, 0, 0] : [0, 0, 0, 0, 0, 0, 0, 0]);
      await h.run(1);
      const Fi = await h.read('Fi');
      const avg = r => { let t = 0; for (let a = 0; a < 24; a++) t += Fi[fineAt(Fi, p.x + r * Math.cos(a * Math.PI / 12), p.z + r * Math.sin(a * Math.PI / 12)) + 1]; return t / 24; };
      rec.push([avg(r1), avg(r2)]);
    }
    splashes([0, 0, 0, 0, 0, 0, 0, 0]);
    // the first trough at each radius: the step where the mean height first falls to its lowest before rising again
    const first = col => { const lo = Math.min(...rec.map(v => v[col])); let k = rec.findIndex(v => v[col] < 0.5 * lo); if (k < 0) return NaN; while (k + 1 < rec.length && rec[k + 1][col] < rec[k][col]) k++; return k; };
    // (between steps by a parabola through the lowest and its two neighbours)
    const sub = (col, k) => { if (k <= 0 || k >= rec.length - 1) return k; const a = rec[k - 1][col], b = rec[k][col], c = rec[k + 1][col], d = a - 2 * b + c; return d > 0 ? k + 0.5 * (a - c) / d : k; };
    const t1 = sub(0, first(0)), t2 = sub(1, first(1));
    return { at: [p.x, p.z], depth: +p.mean.toFixed(2), steps: [+t1.toFixed(2), +t2.toFixed(2)], speed: +((r2 - r1) / ((t2 - t1) * dt)).toFixed(2), series: rec.map(v => v.map(w => +(w * 1000).toFixed(2)).join('/')).join(' ') };
  };
  const [sh, dp] = spots(3.2); say('spots', sh, dp);
  out.speed = {};
  if (sh) out.speed.shallow = await ring(sh, 1.0, 3.0, 70); else want('a spot of even water', false, {});
  if (dp) out.speed.deep = await ring(dp, 1.0, 3.0, 70);
  if (sh && dp) {
    // (water's own speed for the 2 m waves the rings are mostly made of: sqrt(g tanh(k h) / k), k = pi)
    const cw = d => Math.sqrt(9.81 * Math.tanh(Math.PI * d) / Math.PI);
    const a = out.speed.shallow.speed, b = out.speed.deep.speed, ga = cw(out.speed.shallow.depth), gb = cw(out.speed.deep.depth);
    out.speed.expected = [+ga.toFixed(2), +gb.toFixed(2)];
    want('speed: the shallow ring runs at water\'s own speed within 25%', Math.abs(a / ga - 1) < 0.25, out.speed);
    want('speed: the deep ring runs at water\'s own speed within 25%', Math.abs(b / gb - 1) < 0.25, out.speed);
  }

  // level: wading for 30 s in the middle of the pond (the stir pushes one way); the ripples' mean height over the wet
  // cells within 6 m after it (round 1 lifted a 1 m pond some 25 cm a minute)
  {
    g.world.footX = 420; g.world.footZ = 640; g.world.footDown = 0; g.world.wade = 1;
    await h.run(900); noFeet();
    const Fi = await h.read('Fi'); let s = 0, c = 0;
    for (let dz = -6; dz <= 6; dz += FC) for (let dx = -6; dx <= 6; dx += FC) { const k = fineAt(Fi, 420 + dx, 640 + dz); if (Fi[k + 2] > 2048) continue; s += Fi[k + 1]; c++; }
    out.level = { meanMm: +(1000 * s / Math.max(c, 1)).toFixed(1), cells: c };
    want('level: 30 s of wading moves the pond\'s mean under 2 cm', Math.abs(out.level.meanMm) < 20, out.level);
  }
  // bank: a wet cell 2 m from the nearest dry one, on the bearing toward it; the height half-way (1 m out, a patch
  // of 3 x 3 cells) over 80 steps
  let bank = null;
  for (let z = 580; z <= 700 && !bank; z += 1) for (let x = 360; x <= 480 && !bank; x += 1) {
    if (depthAt(x, z) < 0.3) continue;
    for (let a = 0; a < 16; a++) { const c = Math.cos(a * Math.PI / 8), s = Math.sin(a * Math.PI / 8); if (depthAt(x + 2 * c, z + 2 * s) < 0.02 && depthAt(x + 1.2 * c, z + 1.2 * s) > 0.1) { bank = { x, z, c, s }; break; } }
  }
  say('speed', out.speed, 'bank', bank);
  if (bank) {
    await h.run(30);
    const px = bank.x + bank.c, pz = bank.z + bank.s, rec = [];
    for (let st = 0; st < 80; st++) {
      splashes(st < 4 ? [bank.x, bank.z, 1, 0.5, 0, 0, 0, 0] : [0, 0, 0, 0, 0, 0, 0, 0]);
      await h.run(1);
      const Fi = await h.read('Fi'); let t = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) t += Fi[fineAt(Fi, px + i * FC, pz + j * FC) + 1];
      rec.push(t / 9);
    }
    splashes([0, 0, 0, 0, 0, 0, 0, 0]);
    // (reported, not judged: the lab pond's margin shoals over 3 to 6 m, so a ring slows to under half a metre a
    // second and the damping takes it before it is back; both builds show the same damped swing here. The wall itself
    // is checked in tools/tests/fine-waves.test.mjs, in a trough with a dry cell at each end)
    let k1 = 0; for (let k = 0; k < rec.length; k++) if (rec[k] < rec[k1]) k1 = k;
    out.bank = { at: [bank.x, bank.z], outMm: +(rec[k1] * 1000).toFixed(3), step: k1, series: rec.map(v => +(v * 1000).toFixed(2)).join(' ') };
  } else want('a spot by the bank', false, {});
}

// wash (reported, not judged): water poured gently (0.3) high on the hill's south flank runs down it for 15 s; within
// 20 m of the player at its foot, the share of wet cells holding foam over 0.3. The flank is a chute (3 m/s at 16 cm,
// Froude 2.6) that breaks white, and its foam rides some 8 s down the wash: most of the wet cells hold some. Round 1
// foamed every cell of the same wash at once, chute or not; the white disc the review saw near the player was the
// drawing's (painted.js now draws the window's foam only beyond its own froth).
if (map.meta.id === 'lab') {
  await h.stand(384, 262, 0, 0.6, 20); noFeet();
  h.brush(0, { kind: 3, x: 384, z: 222, r: 5, s: 0.3 });
  await h.run(450); h.clearBrushes();
  const Fi = await h.read('Fi'); let wet = 0, white = 0;
  for (let dz = -20; dz <= 20; dz += FC) for (let dx = -20; dx <= 20; dx += FC) { const k = fineAt(Fi, 384 + dx, 262 + dz); if (Fi[k + 2] > 2048) continue; wet++; if (Math.abs(Fi[k + 3]) > 0.3) white++; }
  out.wash = { wetCells: wet, foamedShare: +(white / Math.max(wet, 1)).toFixed(3) };
}

// prints: put a foot down on what lies at (x, z), heading yaw; the print's deepest cell and its long axis
const L = await h.read('L'), S = await h.read('S');
const lay = (x, z) => { const k = (Math.floor(z / cell) * n + Math.floor(x / cell)) * 4; return { sand: L[k], snow: L[k + 1], wet: S[k], temp: S[k + 1] }; };
const findSpot = test => { for (let r = 0; r < 380; r += 3) for (let a = 0; a < 24; a++) { const x = map.n * cell / 2 + r * Math.cos(a * Math.PI / 12), z = map.n * cell / 2 + r * Math.sin(a * Math.PI / 12); if (x < 20 || z < 20 || x > n * cell - 20 || z > n * cell - 20) continue; const d = depthAt0(x, z); if (d > 0.001) continue; let ok = true; for (const [ox, oz] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) if (!test(lay(x + ox, z + oz))) ok = false; if (ok) return { x, z }; } return null; };
let D0 = await h.read('D'); const depthAt0 = (x, z) => D0[Math.floor(z / cell) * n + Math.floor(x / cell)];
const print = async (name, p, yaw, expect) => {
  await h.stand(p.x + 3, p.z + 3, 0, 0.6, 8); noFeet(); await h.run(2);
  const fx = p.x + 0.05, fz = p.z + 0.05;
  g.world.footX = fx; g.world.footZ = fz; g.world.footDown = 1; g.world.footYaw = yaw; await h.run(1); noFeet(); await h.run(2);
  const Fi = await h.read('Fi');
  let deepest = 0;
  for (let dz = -0.75; dz <= 0.75; dz += FC) for (let dx = -0.75; dx <= 0.75; dx += FC) deepest = Math.max(deepest, Fi[fineAt(Fi, fx + dx, fz + dz)]);
  const r = { at: [+p.x.toFixed(1), +p.z.toFixed(1)], ground: Object.fromEntries(Object.entries(lay(p.x, p.z)).map(([k, v]) => [k, +v.toFixed(3)])), depth: +deepest.toFixed(4), expect };
  out['print_' + name] = r; say('print', name, r);
  if (expect !== undefined) want('print on ' + name + ': depth within 30% of ' + expect + ' m', Math.abs(deepest / expect - 1) < 0.3, r);
  return r;
};
if (map.meta.id === 'lab') {
  const earth = findSpot(l => l.sand < 0.001 && l.snow < 0.001 && l.wet < 0.1);
  const sand = findSpot(l => l.sand > 0.2 && l.snow < 0.001 && l.wet < 0.1);
  const snow = findSpot(l => l.snow > 0.8);
  if (earth) await print('earth', earth, 0.6, 0.005);
  else want('a spot of bare earth', false, {});
  if (sand) await print('sand', sand, 2.2, 0.03); else want('a spot of sand', false, {});
  if (snow) await print('deep snow', snow, -0.9, 0.35); else want('a spot of deep snow', false, {});
  // a trail of six steps on the sand, heading 0.9 rad: the long axis of the prints together (their second moments)
  // against the heading (a single boot, 28 x 10 cm, lies inside one or two of the window's 25 cm cells: one print
  // cannot show which way it points, the trail does); then a shot looking down on it
  if (sand) {
    const yaw = 0.9, fwd = [Math.sin(yaw), -Math.cos(yaw)], side = [Math.cos(yaw), Math.sin(yaw)];
    await h.stand(sand.x + 3, sand.z + 3, 0, 0.9, 4); noFeet();
    for (let i = 0; i < 6; i++) { const s = (i & 1) ? 0.11 : -0.11, t = (i - 2.5) * 0.72; g.world.footX = sand.x + fwd[0] * t + side[0] * s; g.world.footZ = sand.z + fwd[1] * t + side[1] * s; g.world.footDown = 1; g.world.footYaw = yaw; await h.run(1); }
    noFeet(); await h.run(2);
    const Fi = await h.read('Fi');
    let sw = 0, mx = 0, mz = 0, sxx = 0, szz = 0, sxz = 0;
    for (let dz = -3; dz <= 3; dz += FC) for (let dx = -3; dx <= 3; dx += FC) { const t = Fi[fineAt(Fi, sand.x + dx, sand.z + dz)]; sw += t; mx += t * dx; mz += t * dz; sxx += t * dx * dx; szz += t * dz * dz; sxz += t * dx * dz; }
    mx /= sw; mz /= sw; sxx = sxx / sw - mx * mx; szz = szz / sw - mz * mz; sxz = sxz / sw - mx * mz;
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ax = [Math.cos(ang), Math.sin(ang)];
    const off = Math.acos(Math.min(1, Math.abs(ax[0] * fwd[0] + ax[1] * fwd[1]))) * 180 / Math.PI;
    out.trail = { heading: yaw, axisOffDeg: +off.toFixed(1) };
    want('trail: its long axis follows the heading within 10 degrees', off < 10, out.trail);
    h.look(sand.x - 0.6, sand.z + 3.2, 0, 1.0, 3.5);
    await h.shot('sand-trail');
  }
} else {
  const snow = findSpot(l => l.snow > 0.8);
  if (snow) await print('deep snow', snow, -0.9, 0.35); else want('a spot of deep snow', false, {});
  const thin = findSpot(l => l.snow > 0.02 && l.snow < 0.15 && l.temp < 0);
  if (thin) await print('thin snow', thin, 0.4, Math.min(0.6 * lay(thin.x, thin.z).snow, 0.35));
  if (snow) { await h.stand(snow.x + 1.2, snow.z + 1.2, 0.8, 0.8, 4); noFeet(); await h.shot('snow-print'); }
}
const Fz = await h.read('Fi'); let bad = 0; for (let k = 0; k < Fz.length; k++) if (!Number.isFinite(Fz[k])) bad++;
want('every value of the fine window a number', bad === 0, { bad });
out.errors = g.gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
