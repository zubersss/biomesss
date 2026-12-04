// The wide Water and Ice powers, cast through the real Powers (thumbs faked), with pictures and what the fields did.
// node tools/phys.cjs tools/tests/wide-water-ice.js --url "?place=prairie&nogov&nofolk&power=water&views=held300,slid300,tap300" --out shots/wwi.png --w 1204 --h 540
//   power=water|ice   views=<form><size>,...   form: held | slid | tap   size: a radius in m, or `whole`
//   hold=<s> how long a held or slid form is held at full (3)   after=<steps> run on after letting go, then a second picture
//   aim=<m> how far ahead of the player the middle of the area is (40)   at=x,z,yaw,pitch where to stand
//   up=<m> look from that high above the start instead (a flyer's view)
// Returns per view: the brush as cast, and means over the area before and after (water, wetness, ice, snow, ground
// temperature), the sky map's rain and light at the aim, and how many rain and snow particles are in view.
const q = new URLSearchParams(location.search), P = g.powers;
const WATER = 2, ICE = 4, power = q.get('power') === 'ice' ? ICE : WATER;
const views = (q.get('views') || 'held300').split(',').filter(Boolean);
const holdS = +(q.get('hold') || 3), afterSteps = +(q.get('after') || 0), aimD = +(q.get('aim') || 40), up = +(q.get('up') || 0);
const m = g.map.meta, n = g.map.n, cell = g.map.cell, size = g.map.size;
const at = q.get('at') ? q.get('at').split(',').map(Number) : [m.start[0], m.start[1], m.startYaw || 0, 0.1];
const areaFor = r => (r === 'whole' ? 1 : Math.min(1, Math.log(r / 4) / Math.log(375)) * 0.95 - 1e-6);
const ahead = (x, z, yaw, d) => [x + Math.sin(yaw) * d, z - Math.cos(yaw) * d];
const idle = { sel: power, area: 0.2, cast: { down: false, pressed: false, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false } };
// a picture taken while the powers stand still (the frames it takes to draw would otherwise run them on)
const still = async name => { const u = P.update; P.update = () => P.hint; try { await h.shot(name); } finally { P.update = u; } };
const brush0 = () => { const b = g.brushes; return { x: +b[0].toFixed(1), z: +b[1].toFixed(1), r: +b[2].toFixed(1), kind: b[3], dx: +b[4].toFixed(3), dz: +b[5].toFixed(3), s: +b[6].toFixed(5), mode: +b[7].toFixed(3), cap: +b[11].toFixed(3) }; };
const pulses = () => { const b = g.brushes, o = []; for (let k = 1; k < 8; k++) if (b[k * 12 + 3]) o.push({ kind: b[k * 12 + 3], r: +b[k * 12 + 2].toFixed(1), s: +b[k * 12 + 6].toFixed(5) }); return o; };
// means over a disc (or the whole window): water (mm), cells under water, wetness, ice (mm), iced cells, snow (mm), ground temperature
const stats = async (cx, cz, R) => {
  const D = await h.read('D'), V = await h.read('V'), S = await h.read('S'), L = await h.read('L'), K = await h.read('K');
  const i0 = Math.max(0, Math.floor((cx - R) / cell)), i1 = Math.min(n - 1, Math.ceil((cx + R) / cell)), j0 = Math.max(0, Math.floor((cz - R) / cell)), j1 = Math.min(n - 1, Math.ceil((cz + R) / cell));
  let c = 0, d = 0, under = 0, deep = 0, wet = 0, ice = 0, iced = 0, snow = 0, T = 0, dmax = 0;
  for (let j = j0; j <= j1; j += 2) for (let i = i0; i <= i1; i += 2) {
    if (Math.hypot((i + 0.5) * cell - cx, (j + 0.5) * cell - cz) > R) continue;
    const k = j * n + i; c++; d += D[k]; if (D[k] > 0.012) under++; if (D[k] > 0.3) deep++; if (D[k] > dmax) dmax = D[k];
    wet += S[k * 4]; T += S[k * 4 + 1]; ice += V[k * 4 + 2]; if (V[k * 4 + 2] > 0.01) iced++; snow += L[k * 4 + 1];
  }
  const kn = Math.sqrt(K.length / 4), ki = Math.min(kn - 1, Math.max(0, Math.floor((P.reticle.x / (2 * size) + 0.25) * kn))), kj = Math.min(kn - 1, Math.max(0, Math.floor((P.reticle.z / (2 * size) + 0.25) * kn)));
  const f = (v, e = 1) => +(v / Math.max(c, 1)).toFixed(e);
  return { water_mm: f(d * 1000), under: f(under, 3), over30cm: f(deep, 3), deepest: +dmax.toFixed(2), wet: f(wet, 3), ice_mm: f(ice * 1000), iced: f(iced, 3), snow_mm: f(snow * 1000), T: f(T),
    rainAtAim_mm_s: +(K[(kj * kn + ki) * 4] * 1000).toFixed(3), lightAtAim: +K[(kj * kn + ki) * 4 + 1].toFixed(3) };
};
g.pause(true); await h.run(30);
const out = { place: m.id, power: power === ICE ? 'ice' : 'water' };
for (const v of views) {
  const mt = /^(held|slid|tap)(\d+|whole)$/.exec(v); if (!mt) { out[v] = 'unknown view'; continue; }
  const form = mt[1], r = mt[2] === 'whole' ? 'whole' : +mt[2], R = r === 'whole' ? 1e5 : r;
  g.engine.sim.reset(); g.engine.flowers.clearGrown(); P.reset(); g.engine.resetSky(); await h.run(16);
  await h.stand(at[0], at[1], at[2], at[3], 8);
  if (up) { g.player.y += up; g.player.flying = true; g.camera.pitch = 0.5; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); }
  const [tx, tz] = ahead(at[0], at[1], at[2], aimD), aim = { x: tx, y: g.map.solidAt(tx, tz), z: tz };
  const cx = r === 'whole' ? size / 2 : tx, cz = r === 'whole' ? size / 2 : tz, Rm = r === 'whole' ? size : Math.max(R * 0.5, 6);      // (measured over the inner half, where the power is whole)
  const o = out[v] = { before: await stats(cx, cz, Rm) };
  const dir = form === 'slid' ? [0, 1] : null;
  const input = { sel: power, area: areaFor(r), cast: { down: true, pressed: true, released: false, heldMs: 0, dx: dir ? dir[0] : 0, dy: dir ? dir[1] : 0, hasDir: !!dir, mag: 1, peak: 1 } };
  const one = async () => { P.update(1 / 30, input, g.player, aim, g.camera.yaw, size); input.cast.pressed = false; await h.run(1); };
  if (form === 'tap') {
    await one(); input.cast.down = false; input.cast.released = true; input.cast.heldMs = 120; o.hint = P.update(1 / 30, input, g.player, aim, g.camera.yaw, size); input.cast.released = false;
    o.pulses = pulses();
    for (let i = 0; i < 24; i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, size); await h.run(1); }
    await still(v);
  } else {
    // (the thumb is said to have been down for three seconds from the start: the power is at full within a dozen
    // frames; the rest of the hold runs with the brush as it then stands, which is far faster in the test browser)
    input.cast.heldMs = 3000; for (let i = 0; i < 12; i++) await one();
    o.hint = P.hint; o.brush = brush0();
    await h.run(Math.max(0, Math.round(holdS * 30) - 12));
    await still(v);
    input.cast.down = false; input.cast.released = true; P.update(1 / 30, input, g.player, aim, g.camera.yaw, size); input.cast.released = false;
  }
  const c = g.engine.sim.census; o.rainDrops = c[4]; o.snowFlakes = c[2];
  o.then = await stats(cx, cz, Rm);
  if (afterSteps) {
    // (the pulses a power leaves run their course over the first seconds; then the fields alone)
    for (let i = 0; i < Math.min(afterSteps, 150); i++) { P.update(1 / 30, idle, g.player, aim, g.camera.yaw, size); await h.run(1); }
    if (afterSteps > 150) await h.run(afterSteps - 150);
    await still(v + '-after'); o.after = await stats(cx, cz, Rm);
  }
  o.tris = g.engine.counts.tris; o.draws = g.engine.counts.draws;
}
return out;
