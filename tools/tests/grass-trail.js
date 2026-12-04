// Grass parted along the trail (ground-grass port 3): in the lab's belt of tall grass the player's feet walk a straight
// 20 m line at 1.9 m/s (the two feet 0.11 m either side of it, a step every 0.72 m), a frame at a time; then the feet
// leave, 30 steps pass and the clumps the grass stage wrote are read back. Within 6 m of the line's middle the clumps
// 0.15-0.5 m off the line should lean away from it: lean . side . sign(lateral) averaging over 0.2, about the same on
// both sides. Walked three ways (east, north-east at 45 degrees, west), each on its own stretch of the belt. No
// not-a-number values; no lean longer than 1.6. Calm air (no wind), and the heavy stages off (they hand their fields on).
// node tools/phys.cjs tools/tests/grass-trail.js --url "?place=lab&nogov&nofolk" --w 1204 --h 540 --out shots/gt.png
// (&walks=0,45,180 picks the walks; &fade=1 also reads the banks again after 1800 more steps; &shots=0 none)
const E = g.engine, sim = E.sim, dev = E.device, P = new URLSearchParams(location.search), out = {}, fails = [];
const n = g.map.n, cell = g.map.cell;
const cellOf = (x, z) => Math.floor(z / cell) * n + Math.floor(x / cell);
const tallAt = (x, z) => g.map.tall[cellOf(x, z)] > 120;
async function readBuf(buf, bytes) {
  const rb = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const e = dev.createCommandEncoder(); e.copyBufferToBuffer(buf, 0, rb, 0, bytes); dev.queue.submit([e.finish()]);
  await rb.mapAsync(GPUMapMode.READ); const f = new Float32Array(rb.getMappedRange().slice(0)); rb.unmap(); rb.destroy();
  return f;
}
// a stretch of the belt of tall grass round the meadow (middle 200, 540) with 28 m of tall grass along the walk
function findStretch(deg, avoid) {
  const a = deg * Math.PI / 180, ux = Math.cos(a), uz = Math.sin(a);
  for (let ang = 0; ang < 360; ang += 7) for (let d = 100; d < 200; d += 3) {
    const sx = 200 + Math.cos(ang * Math.PI / 180) * d, sz = 540 + Math.sin(ang * Math.PI / 180) * d;
    if (avoid.some(p => Math.hypot(p[0] - sx, p[1] - sz) < 45)) continue;
    let ok = true; for (let t = -4; t <= 24 && ok; t += 1) for (const o of [-1.5, 0, 1.5]) if (!tallAt(sx + ux * t - uz * o, sz + uz * t + ux * o)) { ok = false; break; }
    if (ok) return [sx, sz];
  }
  return null;
}
g.world.wind = [0, 0]; g.world.windBase = null; g.world.gust = 0; g.world.rain = 0;
const OFF = ['water flux', 'water depth', 'sand and snow', 'ground state', 'clouds', 'rain and shadow', 'particles', 'flowers', 'flowers near', 'giants near', 'cover', 'light'];
const walks = (P.get('walks') || '0,45,180').split(',').map(Number), used = [];
for (const deg of walks) {
  const s = findStretch(deg, used); if (!s) { fails.push('no stretch of tall grass for ' + deg); continue; }
  used.push(s);
  const a = deg * Math.PI / 180, ux = Math.cos(a), uz = Math.sin(a), nx = -uz, nz = ux;
  await h.stand(s[0] - ux * 3, s[1] - uz * 3, Math.atan2(ux, -uz), 0.35, 6);
  for (const st of OFF) sim.off.add(st);
  await h.run(40);                                    // (the air calms)
  const steps = Math.round(20 / 1.9 * 30);
  let lastStep = -1;
  for (let i = 0; i <= steps; i++) {
    const t = i * 1.9 / 30, stepNo = Math.floor(t / 0.72), side = (stepNo % 2 ? 1 : -1) * 0.11;
    const px = s[0] + ux * t, pz = s[1] + uz * t;
    g.player.x = px; g.player.z = pz; g.player.onGround = true;
    g.world.footX = px + nx * side; g.world.footZ = pz + nz * side; g.world.footDown = stepNo !== lastStep ? 1 : 0; lastStep = stepNo;
    await h.run(1);
  }
  g.world.footDown = 0; g.world.footX = g.world.footZ = -1e4;
  // look back along the trail from its end
  const ex = s[0] + ux * 20, ez = s[1] + uz * 20;
  // (the eye at the trail's end, looking back along it; a couple of drawn frames move the grass square there and
  // switch it on: it follows the eye only on frames that are drawn)
  const eyeTo = () => { g.player.x = ex + ux * 1.5; g.player.z = ez + uz * 1.5; g.player.y = g.map.solidAt(g.player.x, g.player.z); g.player.vx = g.player.vz = g.player.vy = 0; g.player.onGround = true;
    g.camera._fx = undefined; g.camera.yaw = Math.atan2(-ux, uz); g.camera.pitch = 0.45; g.camera.dist = 5;
    g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); };
  eyeTo(); await h.show(2); eyeTo();
  g.world.footDown = 0; g.world.footX = g.world.footZ = -1e4;
  await h.run(30);
  const mx = s[0] + ux * 10, mz = s[1] + uz * 10;
  const measure = async () => {
    const b = await readBuf(sim.grassBuf, sim.grassBuf.size);
    const pos = [], neg = []; let nan = 0, longest = 0, live = 0;
    for (let k = 0; k < b.length; k += 16) {
      if (!(b[k + 3] > 0)) continue; live++;
      const lx = b[k + 4], lz = b[k + 5];
      if (!Number.isFinite(lx) || !Number.isFinite(lz)) { nan++; continue; }
      longest = Math.max(longest, Math.hypot(lx, lz));
      const dx = b[k] - mx, dz = b[k + 2] - mz, al = dx * ux + dz * uz, lat = dx * nx + dz * nz;
      if (Math.abs(al) > 6 || Math.abs(lat) < 0.15 || Math.abs(lat) > 0.5) continue;
      const push = (lx * nx + lz * nz) * Math.sign(lat);
      (lat > 0 ? pos : neg).push(push);
    }
    const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(a.length, 1);
    const med = a => { const c = a.slice().sort((x, y) => x - y); return c.length ? c[c.length >> 1] : 0; };
    return { live, nan, longest: +longest.toFixed(3), n: [pos.length, neg.length], mean: +mean(pos.concat(neg)).toFixed(3),
      plus: { mean: +mean(pos).toFixed(3), median: +med(pos).toFixed(3) }, minus: { mean: +mean(neg).toFixed(3), median: +med(neg).toFixed(3) } };
  };
  const r = await measure(); r.at = s.map(v => +v.toFixed(1));
  if (r.nan) fails.push(deg + ': not-a-number leans ' + r.nan);
  if (r.longest > 1.6) fails.push(deg + ': a lean of ' + r.longest);
  if (!(r.mean > 0.2)) fails.push(deg + ': the banks lean out by ' + r.mean + ' on average (want > 0.2)');
  const p = r.plus.mean, m = r.minus.mean, pm = r.plus.median, mm = r.minus.median;
  if (Math.abs(p - m) > 0.3 * Math.max(p, m) && Math.abs(pm - mm) > 0.3 * Math.max(pm, mm)) fails.push(deg + ': the two sides differ (means ' + p + ' / ' + m + ', medians ' + pm + ' / ' + mm + ')');
  for (const st of OFF) sim.off.delete(st);
  if (P.get('shots') !== '0') {
    eyeTo(); await h.shot('back-' + deg);
  }
  if (P.get('fade') === '1') { for (const st of OFF) sim.off.add(st); await h.run(1800); const f = await measure(); r.after1800 = { mean: f.mean, plus: f.plus, minus: f.minus }; for (const st of OFF) sim.off.delete(st); }
  out['walk ' + deg] = r;
}
out.result = fails.length ? 'FAIL ' + fails.join('; ') : 'PASS';
return out;
