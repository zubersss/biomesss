// Water hit again and again by the powers (the owner, 2026-12-07: "keep working on the reactions to the powers when a
// lot of water is present it often turns spiky and mountainy if I use powers on it repetitively"). The prairie's pond,
// topped up by a wide pour, then a run of casts on it through the powers' own logic, one after another with no rest
// between (gather, crush, slam, whirl, lift, stream, gather, slam, crush, ...), and after each the water's surface is
// measured: lone spikes (a wet cell's surface over all four neighbours'), the steepest step between wet neighbours,
// how high the surface stands over the still pond, and the ground under the water (sand heaped up, ice).
// node tools/phys.cjs tools/tests/water-spikes.js --url "?place=prairie&nogov&nofolk" --out shots/ws.png --w 1204 --h 540
//   ?casts=  how many of the list (default all)    ?shots=1 pictures after the run (15 m and 80 m up)
//   (LIVE=1 before node prints each row as it comes: the whole run takes the slow test machine an hour)
//   ?why=1 also the first few spikes of each row: where (m from the middle), the ground and the water there and round it
const prm = new URLSearchParams(location.search);
const P = g.powers, n = g.map.n, cell = g.map.cell, out = { rows: [] };
const st = g.stream, home = g.map.meta.home || [0, 0];
const wx0 = st ? home[0] - st.x0 : 0, wz0 = st ? home[1] - st.z0 : 0;
// (?at=x,z: another pond, in window metres; in the lab (?place=lab) its pond at 420, 620, and a step is quick there)
const at = prm.get('at') ? prm.get('at').split(',').map(Number) : /lab/.test(location.search) ? [420, 620] : null;
const X = at ? at[0] : 1487 + wx0, Z = at ? at[1] : 1898 + wz0;
const WIND = 0, WATER = 2, GRAVITY = 3, ICE = 4;
g.world.fogs = P.fogs; g.world.fogRise = P.fogRise; g.world.portals = P.portals;
const holeStep = () => { const o = P.hole, w = g.world.hole; w[0] = o.x; w[1] = o.z; w[2] = o.reach; w[3] = o.pull; w[4] = o.eventR; w[5] = o.y; w[6] = Math.min(1, o.age / 7.5); w[7] = o.deep; };
const cast = async (sel, x, z, area, ms, dir, str = 1) => {
  g.player.x = x - 30; g.player.z = z + 30;
  const input = { sel, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag: str, peak: str } };
  const aim = { x, y: g.map.solidAt(x, z), z, hit: true };
  for (let t = 0; t <= ms; t += 33.3) { input.cast.heldMs = t; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.pressed = false; holeStep(); await h.run(1); }
  input.cast.down = false; input.cast.released = true; input.cast.heldMs = ms; P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size); input.cast.released = false;
  const idle = { sel, area, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
  return async steps => { for (let i = 0; i < steps; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, g.map.size); holeStep(); await h.run(1); } };
};
// the water round (X, Z): R m
const R = 110;
const look = async () => {
  const H = await h.read('H'), D = await h.read('D'), L = await h.read('L');
  const i0 = Math.max(1, Math.floor((X - R) / cell)), i1 = Math.min(n - 2, Math.floor((X + R) / cell)), j0 = Math.max(1, Math.floor((Z - R) / cell)), j1 = Math.min(n - 2, Math.floor((Z + R) / cell));
  let wet = 0, spikes = 0, spike = 0, step = 0, top = -1e9, vol = 0, ice = 0, sand = 0, bad = 0, sum = 0; const why = [];
  const S = k => H[k] + D[k];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * n + i; if (!Number.isFinite(H[k]) || !Number.isFinite(D[k])) { bad++; continue; }
    ice += L[k * 4 + 3] || 0; sand += L[k * 4];
    if (!(D[k] > 0.05)) continue;
    wet++; vol += D[k]; sum += S(k);
    const s = S(k), nb = [k - 1, k + 1, k - n, k + n].filter(q => D[q] > 0.05);
    if (nb.length === 4) {
      const m = Math.max(...nb.map(S)), mean = nb.reduce((a, q) => a + S(q), 0) / 4;
      if (s - m > 0.5) { spikes++; if (why.length < 6) why.push({ at: [Math.round((i + 0.5) * cell - X), Math.round((j + 0.5) * cell - Z)], H: +H[k].toFixed(2), D: +D[k].toFixed(2), nH: [k - 1, k + 1, k - n, k + n].map(q => +H[q].toFixed(2)), nD: [k - 1, k + 1, k - n, k + n].map(q => +D[q].toFixed(2)) }); }
      spike = Math.max(spike, s - mean);
    }
    for (const q of nb) step = Math.max(step, Math.abs(s - S(q)));
    top = Math.max(top, s);
  }
  const mean = sum / Math.max(wet, 1);
  if (prm.get('why') && why.length) console.log('row ' + JSON.stringify({ why }));
  return { wet, vol: Math.round(vol * cell * cell), spikes, spike: +spike.toFixed(2), step: +step.toFixed(2), over: +(top - mean).toFixed(2), ice: Math.round(ice * cell * cell), sand: Math.round(sand * cell * cell), bad };
};
g.pause(true); await h.run(10);
await h.stand(X - 40, Z + 40, -0.8, 0.3, 8); await h.run(4);
out.start = await look();
// top the pond up: a wide pour held a while
{ const f = await cast(WATER, X, Z, 0.95, 6000, null); await f(150); }
out.filled = await look(); console.log('row ' + JSON.stringify({ name: 'filled', ...out.filled }));
// name, power, area 0..1, held ms (60: a tap), slide (null: still), frames after (short: one cast follows another)
const CASTS = [
  ['gather', GRAVITY, 0.8, 3000, null, 10], ['crush', GRAVITY, 0.8, 2000, [0, -1], 10], ['slam', GRAVITY, 0.8, 60, null, 10],
  ['whirl', WIND, 0.3, 3000, null, 10], ['lift', GRAVITY, 0.8, 2000, [0, 1], 10], ['stream', WIND, 0.3, 2500, [1, 0], 10],
  ['gather 2', GRAVITY, 0.8, 3000, null, 10], ['slam 2', GRAVITY, 0.8, 60, null, 10], ['crush 2', GRAVITY, 0.8, 2000, [0, -1], 10],
  ['surge', WATER, 0.8, 2000, [1, 0], 10], ['gather 3', GRAVITY, 0.8, 3000, null, 10], ['slam 3', GRAVITY, 0.8, 60, null, 10],
  ['freeze', ICE, 0.8, 1500, null, 10], ['gather 4', GRAVITY, 0.8, 3000, null, 10], ['slam 4', GRAVITY, 0.8, 60, null, 10],
];
const most = +(prm.get('casts') || CASTS.length);
for (const [name, sel, area, ms, dir, after] of CASTS.slice(0, most)) {
  const f = await cast(sel, X, Z, area, ms, dir); await f(after);
  const r = await look(); r.name = name; out.rows.push(r); console.log('row ' + JSON.stringify(r));
}
// and after it has all been let be for ten seconds
{ const idle = { sel: 0, area: 0, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
  for (let i = 0; i < 300; i++) { P.update(1 / 30, idle, g.player, { x: X, y: 0, z: Z }, g.camera.yaw, g.map.size); holeStep(); await h.run(1); } }
out.rested = await look();
out.worst = { spikes: Math.max(...out.rows.map(r => r.spikes)), spike: Math.max(...out.rows.map(r => r.spike)), step: Math.max(...out.rows.map(r => r.step)), over: Math.max(...out.rows.map(r => r.over)) };
if (prm.get('shots')) {
  await h.stand(X - 60, Z + 60, -0.8, 0.25, 15); await h.show(6); await h.shot('ws-15');
  h.look(X - 120, Z + 120, -0.8, 0.45, 80); g.player.y = g.map.solidAt(X - 120, Z + 120) + 80; g.player.flying = true; await h.show(6); await h.shot('ws-80');
}
out.errors = g.gpu.errors;
return out;
