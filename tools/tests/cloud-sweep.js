// The clouds at other heights, densities and covers, set live, with pictures and what they do to the ground's light
// and to the march's cost (2026-12-06: "increase the density of the clouds and lower them").
// node tools/phys.cjs tools/tests/cloud-sweep.js --url "?place=prairie&nogov&sets=70:0.1:0:0.5&shots=h,p,u,f150" --out shots/sweep.png --w 1204 --h 540
//   sets=base:ext:coverAdd:near[:thickMul[:clock]],...   the layer's base over the clouds' ground (m), extinction per
//        metre, cover added to the place's own, how solid a cloud stays round the eye; "-" for a figure keeps the
//        build's own; clock: the sky's clock put there (s) for this set: its weather systems are other ones every
//        900 s, so the start has another sky over it (a clearer or a cloudier one)
//   shots=h (the start, a little over the horizon), p (as play starts: pitch +0.22), u (looking up), s (toward the sun),
//        b (standing right under the nearest cloud, looking up),
//        fNNN (flying NNN m over the ground, level), aNNN (the same, looking down), gNNN (the same, level, the sun
//        behind: the clouds' lit sides), tNNN (level, toward the sun: their shaded sides), x:z (standing at that spot of the
//        window, looking where the start looks), mNNN (flying NNN m up, level, the camera turning 1.1 degrees and going
//        forward 1.5 m every frame, as a player does: the history hides grain only while the view holds still),
//        iNNN (flying NNN m up inside the nearest cloud there is at that height), oNNN (flying NNN m up in the
//        nearest clear air between the clouds, level; qNNN: the same with the sun behind; nNNN: the same with the
//        camera turning and going forward as in mNNN)
//   frames=16   frames drawn before each picture (the clouds' picture settles over about that many)
//   cost=N      also the GPU's own stopwatch over N drawn frames in each view: the march, the history, the body
//   levels=1    the cost at each of the governor's four cloud levels in turn (the pictures stay at the address' level)
//   sun=deg     the sun put that many degrees over the horizon (a morning or evening light: g.setSun)
//   heap=0.97&least=0.8&fill=0.2&deck=0.55:1&wide=0.42:0.2&deckup=70&swing=0.35   the seeds' own figures
//        (gpu/cloudseeds.js: heapMax, least, fill, deckShare, wide, deckUp, swing; and puffs=0.45&small=80:20&
//        big=110:60&low=60:130: the share of small puffs, a puff's and a heap's radius, m (least and spread), and
//        their thickness, m (least and most))
//   cloudy=x    the day's cloudiness held at x (the weather's clock turns it between about 0.30 and 0.54 in the
//               prairie, to 0.74 in a squall)
//   flick=N     N more pictures two frames apart in each view (name-kN): what changes from one to the next is the
//               sparkle (look at it at the phone's quality, &clouds=3)
//   whole=1     the whole simulation runs (as it is, the stages the clouds do not read rest: sand and snow, the
//               ground's state, the water, the flowers and the particles are three quarters of a step on this rig)
// Returns per set: `sun` the mean share of sunlight left at the floor of the band the clouds stand in over the near
// box, `shaded` the share of it with under half the sun, `covered` the share of columns that hold cloud; the land's
// heights against the clouds' ground; per view the costs asked for.
const prm = new URLSearchParams(location.search);
const E = g.engine, sim = E.sim, dev = sim.device, f = sim.fields.CV, N = f.n, L = f.depth;
const cl = g.scene.sky.clouds, cover0 = cl.cover, thick0 = cl.thick;
const num = (s, d) => (s === undefined || s === '' || s === '-' ? d : +s);
const sets = (prm.get('sets') || '-:-:0:-').split(',').map(s => { const a = s.split(':'); return [num(a[0], E.cloudBaseM), num(a[1], E.cloudExt), num(a[2], 0), num(a[3], E.cloudNear), num(a[4], 1), num(a[5], -1)]; });
const shots = (prm.get('shots') || 'h,u').split(',').filter(Boolean);
const frames = +(prm.get('frames') || 16), costN = +(prm.get('cost') || 0), flick = +(prm.get('flick') || 0);
const [sx, sz] = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
if (prm.get('sun')) g.setSun(+prm.get('sun') * Math.PI / 180);
// (the day's cloudiness held: the weather's own turn of it is put to sleep by holding its clock's figure each frame)
const cloudy = prm.get('cloudy') === null ? null : +prm.get('cloudy');
const hold = () => { if (cloudy !== null) { g.world.sky.cloudiness = cloudy; if (g.weather) g.weather.cloud = cloudy - 0.12 * Math.sin(g.weather.clock / 61 + 2); } };
const tune = () => { const sd = E.cloudSeeds; if (!sd) return;
  if (prm.get('heap')) sd.heapMax = +prm.get('heap');
  if (prm.get('deck')) sd.deckShare = prm.get('deck').split(':').map(Number);
  if (prm.get('least')) sd.least = +prm.get('least');
  if (prm.get('fill')) sd.fill = +prm.get('fill');
  if (prm.get('wide')) sd.wide = prm.get('wide').split(':').map(Number);
  if (prm.get('deckup')) sd.deckUp = +prm.get('deckup');
  if (prm.get('swing')) sd.swing = +prm.get('swing');
  if (prm.get('small')) sd.small = prm.get('small').split(':').map(Number);
  if (prm.get('big')) sd.big = prm.get('big').split(':').map(Number);
  if (prm.get('puffs')) sd.puffs = +prm.get('puffs');
  if (prm.get('low')) sd.low = prm.get('low').split(':').map(Number); };
const sd = g.scene.sky.sunDir, sunYaw = Math.atan2(sd[0], -sd[2]);
const buf = dev.createBuffer({ size: N * 4 * N * L, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const read = async () => {
  const enc = dev.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: f.tex[f.curAt(sim.steps, sim.schedule)] }, { buffer: buf, bytesPerRow: N * 4, rowsPerImage: N }, [N, N, L]);
  dev.queue.submit([enc.finish()]); await buf.mapAsync(GPUMapMode.READ);
  const d = new Uint8Array(buf.getMappedRange()).slice(); buf.unmap(); return d;
};
// (the layer a height lies in: volW of wgsl/cloudbody.js)
const volW = (y, y0) => { const hh = Math.min(1, Math.max(0, (y - y0) / 1600)); return (Math.sqrt(0.09 + 2.8 * hh) - 0.3) / 1.4; };
const stats = async () => {
  const d = await read(), cp = E._cpData, y0 = cp[4];
  const k = Math.min(L - 1, Math.max(0, Math.floor(volW(E.cloudBand[0], y0) * L)));
  let T = 0, dark = 0, cloudy = 0, n = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = ((k * N + j) * N + i) * 4, t = Math.exp(-1.4 * 8 * d[o + 2] / 255); T += t; if (t < 0.5) dark++;
    let any = 0; for (let l = 0; l < L; l++) if (d[((l * N + j) * N + i) * 4] > 34) { any = 1; break; }
    cloudy += any; n++;
  }
  const s = E.cloudSeeds;
  return { sun: +(T / n).toFixed(3), shaded: +(dark / n).toFixed(3), covered: +(cloudy / n).toFixed(3), base: Math.round(E.cloudBase), band: E.cloudBand.map(Math.round), seedLowHigh: [Math.round(s.lowest), Math.round(s.highest)], cloudsGround: Math.round(E.groundMean), startGround: Math.round(g.map.solidAt(sx, sz)) };
};
const stand = async (x, z, yaw, pitch) => { await h.stand(x, z, yaw, pitch, 7); await h.run(2); };
const fly = async (H, yaw, pitch, px = sx, pz = sz) => {
  h.look(px, pz, yaw, pitch, 24);
  g.player.y = g.map.solidAt(px, pz) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
};
// The camera turned and carried forward a little on every drawn frame (see mNNN), while `moving`.
let moving = false, seenFrame = -1;
const mover = () => { const n = g.gpu.framesShown || 0;
  if (moving && n !== seenFrame) { seenFrame = n; g.camera.yaw += 0.02; g.player.yaw = g.camera.yaw; g.player.x += Math.sin(g.camera.yaw) * 1.5; g.player.z -= Math.cos(g.camera.yaw) * 1.5; g.player.vx = g.player.vy = g.player.vz = 0; }
  if (mover.on) requestAnimationFrame(mover); };
mover.on = true; requestAnimationFrame(mover);
// The nearest spot to the start whose column holds cloud at H m over the start's ground (from the body itself).
const cloudSpot = async H => {
  const d = await read(), cp = E._cpData, y0 = cp[4], y = g.map.solidAt(sx, sz) + H;
  const k = Math.min(L - 1, Math.max(0, Math.floor(volW(y, y0) * L))), half = g.map.size / 2;
  let best = null, bd = 1e9;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (d[((k * N + j) * N + i) * 4] < 120) continue;
    // (cell i holds the drifting frame's point (i + 0.5) * 48: put nearest the window's middle, as the body does)
    let x = (i + 0.5) * 48 - cp[0] - half, z = (j + 0.5) * 48 - cp[1] - half;
    x -= 6144 * Math.floor(x / 6144 + 0.5); z -= 6144 * Math.floor(z / 6144 + 0.5); x += half; z += half;
    if (x < 200 || z < 200 || x > g.map.size - 200 || z > g.map.size - 200) continue;
    const dd = Math.hypot(x - sx, z - sz); if (dd < bd) { bd = dd; best = [x, z]; }
  }
  return best;
};
// The nearest spot to the start with clear air at H m over the start's ground, and for 120 m round it and 40 m over
// and under it (from the body itself): where a flyer between the clouds is.
const clearSpot = async H => {
  const d = await read(), cp = E._cpData, y0 = cp[4], y = g.map.solidAt(sx, sz) + H;
  const k0 = Math.max(0, Math.floor(volW(y - 40, y0) * L)), k1 = Math.min(L - 1, Math.floor(volW(y + 40, y0) * L)), half = g.map.size / 2;
  const wet = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let k = k0; k <= k1; k++) if (d[((k * N + j) * N + i) * 4] > 20) { wet[j * N + i] = 1; break; }
  let best = null, bd = 1e9;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let any = 0; for (let b = -3; b <= 3 && !any; b++) for (let a = -3; a <= 3; a++) if (wet[((j + b + N) % N) * N + (i + a + N) % N]) { any = 1; break; }
    if (any) continue;
    let x = (i + 0.5) * 48 - cp[0] - half, z = (j + 0.5) * 48 - cp[1] - half;
    x -= 6144 * Math.floor(x / 6144 + 0.5); z -= 6144 * Math.floor(z / 6144 + 0.5); x += half; z += half;
    if (x < 200 || z < 200 || x > g.map.size - 200 || z > g.map.size - 200) continue;
    const dd = Math.hypot(x - sx, z - sz); if (dd < bd) { bd = dd; best = [x, z]; }
  }
  return best;
};
// the GPU's stopwatch over n drawn frames (mean ms of the cloud passes; the body's stage runs on the simulation's steps)
const T = E.timer, names = T ? T.names || [] : [];
const want = names.map((s, i) => [s, i]).filter(([s]) => /cloud/.test(s));
const cost = async n => {
  if (!T) return null;
  const acc = new Float64Array(names.length); let k = 0; const prev = T.onResult;
  T.onResult = (fr, ms, ...rest) => { if (prev) prev(fr, ms, ...rest); for (let i = 0; i < names.length; i++) acc[i] += ms[i] || 0; k++; };
  await h.show(n); T.onResult = prev;
  const o = {}; for (const [s, i] of want) o[s.replace(/^(pass|sim): /, '')] = +(acc[i] / Math.max(k, 1)).toFixed(2); o.frames = k; return o;
};
g.pause(true); await h.run(30);
if (!prm.get('whole')) for (const st of ['sand and snow', 'ground state', 'water depth', 'water flux', 'flowers', 'particles', 'fine detail']) sim.off.add(st);
const out = {}; const T0 = performance.now();
// (the weather's wind where the game starts and how fast the clouds drift in it, m/s)
out.drift = { wind: +Math.hypot(g.world.wind[0], g.world.wind[1]).toFixed(2), clouds: +Math.hypot(E._driftV[0], E._driftV[1]).toFixed(2), seeds: E.cloudSeeds ? E.cloudSeeds.data.length / 8 : 0 };
{ const gr = g.map.ground, a = []; for (let k = 0; k < gr.length; k += 37) a.push(gr[k]); a.sort((x, y) => x - y);
  const q = fr => Math.round(a[Math.min(a.length - 1, Math.floor(fr * a.length))]);
  out.land = { cloudsGround: Math.round(E.groundMean), p10: q(0.1), p50: q(0.5), p90: q(0.9), p99: q(0.99), max: q(1), size: g.map.size, sea: g.map.meta.seaLevel };
  // (the whole world's land against the clouds' ground, in blocks of about 670 m: how far a base fixed for the world
  // stands off the land elsewhere)
  const W = g.map.world, cg = E.cloudGround;
  if (W && W.coarse) { const n = W.coarse.n, cf = new Float32Array(W.coarse.data.buffer, W.coarse.data.byteOffset, n * n * 4), sea = g.map.meta.seaLevel || 0, st = Math.max(1, Math.round(n / 32)), b = [];
    for (let j = 0; j + st <= n; j += st) for (let i = 0; i + st <= n; i += st) { let m = 0, c = 0; for (let v = 0; v < st; v += 2) for (let u = 0; u < st; u += 2) { m += Math.max(cf[((j + v) * n + i + u) * 4], sea); c++; } b.push(m / c - E.groundMean); }
    b.sort((x, y) => x - y); const qb = fr => Math.round(b[Math.min(b.length - 1, Math.floor(fr * b.length))]);
    out.world = { size: W.size, spread: Math.round(cg.spread || 0), follows: +(cg.k || 0).toFixed(2), blocks: { min: qb(0), p05: qb(0.05), p25: qb(0.25), p50: qb(0.5), p75: qb(0.75), p95: qb(0.95), max: qb(1) } }; } }
for (const [b, x, c, nr, tm, ck] of sets) {
  const name = [b, x, c, nr, tm].join('_') + (ck >= 0 ? '_t' + ck : '');
  if (ck >= 0 && E.cloudSeeds) E.cloudSeeds.clock = ck;
  E.cloudBaseM = b; E.cloudExt = x; E.cloudNear = nr; cl.cover = cover0 + c; cl.thick = thick0 * tm;
  hold(); tune(); E.cloudSeeds.all(); E._volFresh = sim.steps + 20;
  // (the body's numbers go to the GPU on drawn frames only: a frame, the steps that set it afresh, a frame, the steps
  // that carry its light through, frames)
  await stand(sx, sz, yaw0, -0.10); await h.show(2); await h.run(14); await h.show(2); await h.run(40); await h.show(3);
  const o = out[name] = await stats();
  for (const s of shots) {
    if (s === 'h') await stand(sx, sz, yaw0, -0.10);
    else if (s === 'p') await stand(sx, sz, yaw0, 0.22);
    else if (s === 'u') await stand(sx, sz, yaw0 + 1.2, -0.75);
    else if (s === 'b') { const c = await cloudSpot(110); o['under'] = c ? c.map(Math.round) : 'no cloud 110 m up'; if (!c) continue; await stand(c[0], c[1], yaw0, -0.7); }
    else if (s === 's') await stand(sx, sz, sunYaw + 0.35, -0.08);
    else if (s[0] === 'f') await fly(+s.slice(1), yaw0, 0.05);
    else if (s[0] === 'a') await fly(+s.slice(1), yaw0, 0.45);
    else if (s[0] === 'g') await fly(+s.slice(1), sunYaw + Math.PI + 0.3, 0.05);
    else if (s[0] === 't') await fly(+s.slice(1), sunYaw + 0.5, 0.05);
    else if (s[0] === 'm') { await fly(+s.slice(1), yaw0 - 0.02 * (frames + 2), 0.05); moving = true; }
    else if (s[0] === 'n') { const c = await clearSpot(+s.slice(1)); if (!c) continue; await fly(+s.slice(1), yaw0 - 0.02 * (frames + 2), 0.05, c[0], c[1]); moving = true; }
    else if (s[0] === 'i') { const c = await cloudSpot(+s.slice(1)); o['in ' + s] = c ? c.map(Math.round) : 'no cloud at that height'; if (!c) continue; await fly(+s.slice(1), yaw0, 0.05, c[0], c[1]); }
    else if (s[0] === 'o' || s[0] === 'q') { const c = await clearSpot(+s.slice(1)); o['clear ' + s] = c ? c.map(Math.round) : 'no clear air at that height'; if (!c) continue; await fly(+s.slice(1), s[0] === 'o' ? yaw0 : sunYaw + Math.PI + 0.3, 0.05, c[0], c[1]); }
    else if (s.includes(':')) { const [px, pz] = s.split(':').map(Number); await stand(px, pz, yaw0, -0.05); }
    else continue;
    hold(); await h.show(frames); await h.shot(name + '-' + s.replace(':', '_'));
    for (let k = 1; k <= flick; k++) { await h.show(2); await h.shot(name + '-' + s.replace(':', '_') + '-k' + k); }
    moving = false;
    if (costN && !prm.get('levels')) o['cost ' + s] = await cost(costN);
    if (costN && prm.get('levels')) { const q0 = E.cloudQuality; for (let l = 0; l < 4; l++) { E.cloudQuality = l; await h.show(2); o['cost ' + s + ' level ' + l] = await cost(costN); } E.cloudQuality = q0; }
  }
}
mover.on = false; cl.cover = cover0; cl.thick = thick0; buf.destroy(); sim.off.clear(); out.secs = Math.round((performance.now() - T0) / 1000);
return out;
