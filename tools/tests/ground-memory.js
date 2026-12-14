// Ground that remembers impacts, and a desert that keeps its sand (physics round "ground").
// On the lab (?place=lab&nofolk&nogov&unroll=0):
//   craters  a giant bolt on bare ground and on the dunes, a fireball's biggest burst, and a Slam at full over 12 m:
//            the surface before and some runs after (H: ground, sand, snow, ice). Deepest point, highest point of the
//            lip, what the bowl lost and what the lip holds (within 2 % of each other)
//   whirl    a whirl held 60 s over the pond: the water a power lifts (M.w) and how high it hangs (M.z), and the
//            water in all (the pond's and what hangs over the map), which nothing adds to or takes from
// On the desert (?place=desert&nofolk&nogov&nostream; heavy, run it alone, in the background):
//   sand     a steady 12 m/s wind for &secs= seconds (180 by default): all the sand in the window, on the ground and
//            in the air, every 30 s. Its window's rim lets out what the wind carries over it
// Runs on the build before too (it then digs no crater: the Slam presses its old hollow). Exits 1 when it fails.
// node tools/phys.cjs tools/tests/ground-memory.js --port 8130 --url "?place=lab&nofolk&nogov&unroll=0" --out /tmp/gm.png --w 640 --h 360
g.pause(true);
const { engine, world, gpu, powers, map } = g, { sim } = engine;
const dev = gpu.device, params = new URLSearchParams(location.search);
const n = map.n, cell = map.cell, A = cell * cell, out = {}, fails = [];
const want = (name, ok, info) => { if (!ok) fails.push(name + ' ' + JSON.stringify(info)); };
const digs = !!(world.craters && powers.craters);
out.digs = digs;
// (the phone's schedule: the sand and snow every 4th step, the ground state every 4th two steps later)
sim.setSchedule(2); sim.reset(); powers.reset(); h.clearBrushes();
world.time = 0; world.dt = 1 / 30; world.whirls.fill(0); g.scene.whirlOn?.fill(0);
world.rain = 0; world.gust = 0;
let bad = 0;
const finite = a => { for (let k = 0; k < a.length; k++) if (!Number.isFinite(a[k])) bad++; };

if (map.meta.id === 'lab') {
  world.wind = [0.5, 0.2];
  await h.run(16);
  // ---- craters
  const E_SLAM = (r, s) => s * 9.81 * 1600 * Math.PI * r * r;       // (game/crater.js slamEnergy)
  const sites = [
    { name: 'giant on bare ground', x: 300, z: 420, E: 3e7 },
    { name: 'giant on the dunes', x: 640, z: 400, E: 3e7 },
    { name: 'fireball burst 14 m', x: 360, z: 330, E: 4.184e6 * (14 / 3) ** 3 * 0.0015 },
    { name: 'slam 12 m', x: 440, z: 420, E: E_SLAM(12, 5.5), slam: 12 },
  ];
  out.craters = {};
  for (const c of sites) {
    const R = Math.pow(c.E / (0.3622 * 1600 * 9.81), 0.25), reach = 3.2 * R;
    const H0 = await h.read('H'), L0 = await h.read('L');
    if (c.slam) h.brush(0, { kind: 4, x: c.x, z: c.z, r: c.slam, s: 5.5, mode: 1, last: 0 });
    if (digs) world.craters.add(c.x, c.z, c.E);
    // (the Slam's pulse lasts 1.1 s; then some runs of both stages for the surface to be written)
    await h.run(c.slam ? 33 : 4); h.clearBrushes(); await h.run(12);
    const H1 = await h.read('H'), L1 = await h.read('L');
    finite(H1);
    let dug = 0, lip = 0, deep = 0, high = 0, sandDug = 0, sandLip = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const d = Math.hypot((i + 0.5) * cell - c.x, (j + 0.5) * cell - c.z);
      if (d > reach) continue;
      const k = j * n + i, dz = H1[k] - H0[k], ds = (L1[k * 4] + L1[k * 4 + 1]) - (L0[k * 4] + L0[k * 4 + 1]);
      if (dz < 0) dug -= dz * A; else lip += dz * A;
      if (ds < 0) sandDug -= ds * A; else sandLip += ds * A;
      deep = Math.min(deep, dz); high = Math.max(high, d > R * 0.8 ? dz : 0);
    }
    const row = { R: +R.toFixed(2), deepest: +deep.toFixed(2), wantFloor: +(-0.3037 * R).toFixed(2), lipTop: +high.toFixed(2), wantRim: +(0.0963 * R).toFixed(2),
      dug: +dug.toFixed(1), lip: +lip.toFixed(1), balancePct: dug > 0 ? +(100 * (lip - dug) / dug).toFixed(2) : null, sandSnowDug: +sandDug.toFixed(1), sandSnowLip: +sandLip.toFixed(1) };
    out.craters[c.name] = row;
    if (digs && R >= cell) {
      want(c.name + ': dug and lip within 2 %', dug > 0 && Math.abs(lip - dug) <= 0.02 * dug, row);
      // (a bowl a cell or two wide is sampled at the cells' middles: its floor shows shallower)
      if (R > 2 * cell) want(c.name + ': deepest within 25 % of the floor', Math.abs(deep / (-0.3037 * R) - 1) < 0.25, row);
    }
  }
  // a look at the giant's crater on bare ground, from its south lip (yaw 0 looks toward -z)
  h.look(300, 420 + 20, 0, 0.5, 16);
  await h.shot('crater');
  h.look(440, 420 + 22, 0, 0.5, 16);
  await h.shot('slam');
}
if (map.meta.id === 'lab' && params.get('gm') !== 'craters') {

  // ---- whirl over the pond for 60 s
  sim.reset(); powers.reset(); h.clearBrushes(); world.time = 0;
  world.wind = [3, 1];
  await h.run(60);
  const PX = 420, PZ = 640, box = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot((i + 0.5) * cell - PX, (j + 0.5) * cell - PZ) < 110) box.push(j * n + i);
  const totals = async () => {
    const D = await h.read('D'), M = await h.read('M'), Aa = await h.read('A');
    finite(D); finite(M);
    let pond = 0, lifted = 0, loftMass = 0, mass = 0, dust = 0;
    for (const k of box) pond += D[k] * A;
    for (let k = 0; k < n * n; k++) {
      lifted += M[k * 4 + 3] * A;
      const m = M[k * 4 + 3] * 1000 + Aa[k * 4] + Aa[k * 4 + 1] + Aa[k * 4 + 2];
      loftMass += m * M[k * 4 + 2]; mass += m; dust += (Aa[k * 4] + Aa[k * 4 + 1] + Aa[k * 4 + 2]) / 1000 * A;
    }
    return { pond: +pond.toFixed(2), lifted: +lifted.toFixed(3), all: +(pond + lifted).toFixed(2), meanLoft: +(mass > 0 ? loftMass / mass : 0).toFixed(2), airborneDust: +dust.toFixed(3) };
  };
  const t0 = await totals();
  world.whirls.set([PX, PZ, 16, 36]); if (g.scene.whirlOn) g.scene.whirlOn[0] = 2;
  h.brush(0, { kind: 1, x: PX, z: PZ, r: 16, s: 36, mode: 1 });
  const series = [t0];
  for (let s = 0; s < 4; s++) { await h.run(450); series.push(await totals()); }
  h.clearBrushes(); world.whirls.fill(0); if (g.scene.whirlOn) g.scene.whirlOn.fill(0);
  await h.run(150);
  const tEnd = await totals();
  out.whirl = { every15s: series, fiveSecondsAfter: tEnd,
    waterChangePct: +(100 * (tEnd.all - t0.all) / t0.all).toFixed(3),
    maxLifted: Math.max(...series.map(r => r.lifted)) };
  // (the build before lost 18 % here; what is left, some 3 %, is not in the transport: see the round's notes)
  if (digs) want('whirl: the water in all holds within 5 %', Math.abs(tEnd.all - t0.all) <= 0.05 * t0.all, out.whirl);
} else if (map.meta.id === 'desert') {
  // ---- the desert's sand under a steady 12 m/s wind
  const secs = +(params.get('secs') || 180);
  const mw = map.meta.wind, ml = Math.hypot(mw[0], mw[1]);
  world.wind = [mw[0] / ml * 12, mw[1] / ml * 12]; world.gust = 0;
  const sand = async () => {
    const L = await h.read('L'), Aa = await h.read('A');
    finite(L);
    let bed = 0, air = 0;
    for (let k = 0; k < n * n; k++) { bed += L[k * 4] * A; air += Aa[k * 4] / 1000 * A; }
    return { bed: Math.round(bed), air: +air.toFixed(1), all: Math.round(bed + air) };
  };
  await h.run(8);
  const s0 = await sand(), series = [{ t: 0, ...s0 }];
  const t0 = performance.now();
  for (let t = 30; t <= secs; t += 30) {
    await h.run(900);
    const s = await sand();
    series.push({ t, ...s, lostPct: +(100 * (s0.all - s.all) / s0.all).toFixed(3), wallMin: +((performance.now() - t0) / 60000).toFixed(1) });
    console.log('row ' + JSON.stringify(series[series.length - 1]));
  }
  const last = series[series.length - 1];
  out.sand = { wind: world.wind.map(v => +v.toFixed(2)), series, lostPct: last.lostPct, lostPerMinutePct: +(last.lostPct / (secs / 60)).toFixed(3) };
  if (digs) want('desert: the sand holds within 3 % over the run', Math.abs(last.lostPct) < 3, out.sand);
  h.look(map.size / 2, map.size / 2, 0.4, 0.3, 30);
  await h.shot('desert');
} else if (map.meta.id !== 'lab') throw Error('Use ?place=lab or ?place=desert');

out.notNumbers = bad;
want('every value a number', bad === 0, { bad });
out.errors = gpu.errors || 0;
want('no GPU errors', !out.errors, out.errors);
out.fails = fails; out.verdict = fails.length ? 'FAILED' : 'ALL PASS';
return out;
