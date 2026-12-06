// The clouds at other heights, densities and covers, set live, with pictures and what they do to the ground's light
// and to the march's cost (2026-12-06: "increase the density of the clouds and lower them").
// node tools/phys.cjs tools/tests/cloud-sweep.js --url "?place=prairie&nogov&sets=70:0.1:0:0.5&shots=h,p,u,f150" --out shots/sweep.png --w 1204 --h 540
//   sets=base:ext:coverAdd:near[:thickMul[:clock]],...   the layer's base over the clouds' ground (m), extinction per
//        metre, cover added to the place's own, how solid a cloud stays round the eye; "-" for a figure keeps the
//        build's own; clock: the sky's clock put there (s) for this set: its weather systems are other ones every
//        900 s, so the start has another sky over it (a clearer or a cloudier one)
//   shots=h (the start, a little over the horizon), p (as play starts: pitch +0.22), u (looking up), s (toward the sun),
//        fNNN (flying NNN m over the ground, level), aNNN (the same, looking down), x:z (standing at that spot of the
//        window, looking where the start looks)
//   frames=16   frames drawn before each picture (the clouds' picture settles over about that many)
//   cost=N      also the GPU's own stopwatch over N drawn frames in each view: the march, the history, the body
//   sun=deg     the sun put that many degrees over the horizon (a morning or evening light: g.setSun)
//   heap=0.84&deck=0.76:1.06&swing=1.15   the seeds' own figures (gpu/cloudseeds.js: heapMax, deck, swing)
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
  if (prm.get('deck')) sd.deck = prm.get('deck').split(':').map(Number);
  if (prm.get('swing')) sd.swing = +prm.get('swing'); };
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
    const o = ((k * N + j) * N + i) * 4, t = Math.exp(-8 * d[o + 2] / 255); T += t; if (t < 0.5) dark++;
    let any = 0; for (let l = 0; l < L; l++) if (d[((l * N + j) * N + i) * 4] > 34) { any = 1; break; }
    cloudy += any; n++;
  }
  const s = E.cloudSeeds;
  return { sun: +(T / n).toFixed(3), shaded: +(dark / n).toFixed(3), covered: +(cloudy / n).toFixed(3), base: Math.round(E.cloudBase), band: E.cloudBand.map(Math.round), seedLowHigh: [Math.round(s.lowest), Math.round(s.highest)], cloudsGround: Math.round(E.groundMean), startGround: Math.round(g.map.solidAt(sx, sz)) };
};
const stand = async (x, z, yaw, pitch) => { await h.stand(x, z, yaw, pitch, 7); await h.run(2); };
const fly = async (H, yaw, pitch) => {
  h.look(sx, sz, yaw, pitch, 24);
  g.player.y = g.map.solidAt(sx, sz) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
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
{ const gr = g.map.ground, a = []; for (let k = 0; k < gr.length; k += 37) a.push(gr[k]); a.sort((x, y) => x - y);
  const q = fr => Math.round(a[Math.min(a.length - 1, Math.floor(fr * a.length))]);
  out.land = { cloudsGround: Math.round(E.groundMean), p10: q(0.1), p50: q(0.5), p90: q(0.9), p99: q(0.99), max: q(1), size: g.map.size, sea: g.map.meta.seaLevel }; }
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
    else if (s === 's') await stand(sx, sz, sunYaw + 0.35, -0.08);
    else if (s[0] === 'f') await fly(+s.slice(1), yaw0, 0.05);
    else if (s[0] === 'a') await fly(+s.slice(1), yaw0, 0.45);
    else if (s.includes(':')) { const [px, pz] = s.split(':').map(Number); await stand(px, pz, yaw0, -0.05); }
    else continue;
    hold(); await h.show(frames); await h.shot(name + '-' + s.replace(':', '_'));
    for (let k = 1; k <= flick; k++) { await h.show(2); await h.shot(name + '-' + s.replace(':', '_') + '-k' + k); }
    if (costN) o['cost ' + s] = await cost(costN);
  }
}
cl.cover = cover0; cl.thick = thick0; buf.destroy(); sim.off.clear(); out.secs = Math.round((performance.now() - T0) / 1000);
return out;
