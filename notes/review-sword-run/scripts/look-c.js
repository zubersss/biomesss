// look-c: a real realm-I One Line tap over dry sand (&mode=sand), dry snow (&mode=snow) or water (&mode=water); pictures at 0 s and ~10 s (sand/snow) or 0 / 3 s (water)
const T0 = Date.now(), left = () => 840000 - (Date.now() - T0);
const prm = new URLSearchParams(location.search), mode = prm.get('mode') || 'sand';
const t = g.touch, s = g.powers.sword, p = g.player, out = { mode }, map = g.map, S = map.size, st = map.meta.start;
const Ly = map.layers; let spot = null;
const ok = k => mode === 'sand' ? (Ly[k * 4] > 0.8 && Ly[k * 4 + 3] === 0) : mode === 'snow' ? (Ly[k * 4 + 1] > 0.8 && Ly[k * 4 + 3] === 0) : Ly[k * 4 + 3] > 1.2;
for (let r = 0; r < 1400 && !spot; r += 6) for (let a = 0; a < 32 && !spot; a++) { const x = st[0] + r * Math.cos(a * 0.196), z = st[1] + r * Math.sin(a * 0.196); if (x < 60 || z < 60 || x > S - 60 || z > S - 60) continue; if (ok(h.cell(x, z))) spot = [x, z]; }
if (!spot) return 'no spot for ' + mode;
out.spot = spot.map(Math.round);
const yaw = 0.6, fx = Math.sin(yaw), fz = -Math.cos(yaw), nx = -fz, nz = fx;
// stand 7 m before the spot (the tap cuts from 1 to 13 m ahead); for water stand on the shore side if possible
const px = spot[0] - fx * 7, pz = spot[1] - fz * 7;
h.look(px, pz, yaw, 0.3, 6); await h.show(2);
t.setSword(true); t.setRealm(1); t.setAbility(0);
const pad = t.buttons.find(b => b.kind === 'pad'), c0 = s.count;
let now = performance.now(); t._castBegin(now, pad.cx, pad.cy); await h.show(1); t._castEnd(now + 60);
for (let k = 0; k < 15 && s.count === c0; k++) await h.show(1);
out.count = s.count;
const b = (s.count - 1) * 16, r = s.records; out.rec = Array.from(r.slice(b, b + 16)).map(v => +v.toFixed(2));
const cx = (r[b] + r[b + 2]) / 2, cz = (r[b + 1] + r[b + 3]) / 2;
const side = () => h.look(cx + nx * 6, cz + nz * 6, Math.atan2(-nx, nz), 0.6, 5);
side(); await h.shot(mode + '-0s');
if (mode === 'water') {
  await h.run(45); s.clock += 1.5; await h.shot(mode + '-1.5s');
  await h.run(45); s.clock += 1.5; await h.show(1); await h.run(30); await h.shot(mode + '-4s');
} else {
  await h.run(90); s.clock += 3; await h.show(1);            // the release (3 s)
  await h.shot(mode + '-3s');
  const n = Math.max(30, Math.min(210, Math.floor((left() - 120000) / 1500)));
  out.lateSteps = n;
  await h.run(n);
  side(); await h.shot(mode + '-late');
  h.look(r[b] - fx * 4, r[b + 1] - fz * 4, yaw, 0.5, 4); await h.shot(mode + '-late-along');
}
out.took = (Date.now() - T0) / 1000;
return out;
