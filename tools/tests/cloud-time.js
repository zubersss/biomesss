// What the clouds cost on the GPU's own stopwatch, view by view (the software GPU's times mean nothing by
// themselves; compare a build with another, per run, the same views): the median over the frames drawn of the
// march, the history, and the simulation's cloud stages (ms a run), and the march's size.
// node tools/phys.cjs tools/tests/cloud-time.js --url "?place=prairie&nogov&clouds=2" --w 1204 --h 540
// ?views= ground, up, a300, a600, down (from 1000 m), inside. ?frames= frames timed per view (default 24).
const prm = new URLSearchParams(location.search);
const only = (prm.get('views') || 'ground,up,a300,down').split(',').filter(Boolean);
const frames = +(prm.get('frames') || 24);
const [sx, sz] = (prm.get('at') || g.map.meta.start.join(',')).split(',').map(Number);
const yaw0 = prm.has('yaw') ? +prm.get('yaw') : (g.map.meta.startYaw || 0);
const e = g.engine, tm = e.timer;
if (!tm) return 'no timestamp queries here';
const want = tm.names.map((n, i) => [n, i]).filter(([n]) => /cloud|rain and shadow|sim: sky|sim: air/.test(n));
const med = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return +s[s.length >> 1].toFixed(3); };
const fly = async (H, yaw, pitch) => {
  h.look(sx, sz, yaw, pitch, 24);
  if (H > 0) { g.player.y = g.map.solidAt(sx, sz) + H; g.player.vy = 0; g.player.onGround = false; if ('flying' in g.player) g.player.flying = true; }
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
  await h.run(2);
};
const V = { ground: [0, yaw0, -0.10], up: [0, yaw0, -0.6], a300: [300, yaw0, 0.12], a600: [600, yaw0, 0.25], down: [1000, yaw0, 0.9], inside: [520, yaw0, 0.05] };
g.pause(true); await h.run(24);
const out = { march: [Math.ceil(Math.ceil(e.renderW / 2) / 2), Math.ceil(Math.ceil(e.renderH / 2) / 2)], steps: e.frameUBO.data[399] };
for (const v of only) {
  if (!V[v]) continue;
  await fly(...V[v]); await h.show(6);
  const got = Object.fromEntries(want.map(([n]) => [n, []]));
  const prev = tm.onResult;
  tm.onResult = (f, ms, sum, ran) => { for (const [n, i] of want) if (ran[i]) got[n].push(ms[i]); if (prev) prev(f, ms, sum, ran); };
  await h.show(frames);
  await new Promise(r => setTimeout(r, 300));
  tm.onResult = prev;
  out[v] = Object.fromEntries(want.map(([n]) => [n, med(got[n]) + ' x' + got[n].length]));
}
return out;
