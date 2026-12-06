// What the doorways of space cost: a pair made through the real Powers (as tools/tests/portals.js), then the frame
// measured with no doorway, with the way in seen from 10 m and from 40 m in front, and with its oval filling the
// screen (the eye 2.5 m in front, looking at its middle); each with the counts (passes, draws, triangles, the land's
// pieces in the view through, its pixels) and the times: the GPU's stopwatch per pass where there is one (the picture
// and the view through), and the wall clock per frame. Alternating rounds (?rounds, default 2) of ?n frames (default 10).
// node tools/phys.cjs tools/tests/portals-cost.js --url "?place=prairie&nogov&nofolk" --w 1204 --h 540
const prm = new URLSearchParams(location.search), P = g.powers, E = g.engine, out = {};
const n = +(prm.get('n') || 10), rounds = +(prm.get('rounds') || 2), area = +(prm.get('area') || 0.85);
const [sx, sz] = g.map.meta.start, yaw0 = g.map.meta.startYaw || 0;
g.pause(true); await h.run(6);
await h.stand(sx, sz, yaw0, 0.05, 7);
const fwd = [Math.sin(yaw0), -Math.cos(yaw0)], aimAt = [sx + fwd[0] * 20, sz + fwd[1] * 20];
const input = { sel: 9, area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 1, hasDir: true, mag: 0.3, peak: 0.3 } };
const aim = { x: aimAt[0], y: g.map.solidAt(aimAt[0], aimAt[1]), z: aimAt[1] };
const step = () => P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size);
for (let t = 0; t <= 2000; t += 33.3) { input.cast.heldMs = t; step(); input.cast.pressed = false; await h.run(1); }
input.cast.down = false; input.cast.released = true; step(); input.cast.released = false;
for (let i = 0; i < 30; i++) { step(); await h.run(1); }
const pt = P.portals, ya = pt[8], nA = [Math.sin(ya), -Math.cos(ya)], r = pt[2];
out.portals = Array.from(pt).map(v => +v.toFixed(2));
const T = E.timer, names = T ? T.names : [], iPic = names.indexOf('pass: picture'), iPv = names.indexOf('pass: portal view'), onR = T ? T.onResult : null;
out.timer = !!T;
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, -(tz - z));
// the eye d m in front of the way in (the player standing there, the camera behind: d is the player's distance)
const place = async (d, pitch) => { const x = pt[0] + nA[0] * d, z = pt[1] + nA[1] * d; await h.stand(x, z, yawTo(x, z, pt[0], pt[1]), pitch, 4); };
const views = [
  { name: 'none', set: async () => { await place(10, 0.05); pt[3] = 0; } },
  { name: '10 m', set: async () => { pt[3] = 1; await place(10, 0.05); } },
  { name: '40 m', set: async () => { pt[3] = 1; await place(40, 0.05); } },
  { name: 'filling', set: async () => { pt[3] = 1; await place(1.5, -0.1); } },      // (the camera about 6 m behind the player: some 8 m in front of the oval, which fills the picture)
];
const keep = P.update; P.update = () => P.hint;       // (the powers held still while measuring: the pair stays as made)
const rows = {};
try {
  for (let k = 0; k < rounds; k++) for (const v of views) {
    await v.set(); await h.show(3);
    const acc = { pic: 0, pv: 0, k: 0, kpv: 0 };
    if (T) T.onResult = (f, ms) => { acc.pic += ms[iPic] || 0; acc.k++; if (T.ranDone && T.ranDone[iPv]) { acc.pv += ms[iPv] || 0; acc.kpv++; } };
    const t0 = performance.now(); await h.show(n); const wall = (performance.now() - t0) / n;
    if (T) T.onResult = onR;
    const c = E.counts, pv = E.portal, row = rows[v.name] || (rows[v.name] = { wall: [], pic: [], pv: [] });
    row.wall.push(+wall.toFixed(1)); if (acc.k) row.pic.push(+(acc.pic / acc.k).toFixed(2)); if (acc.kpv) row.pv.push(+(acc.pv / acc.kpv).toFixed(2));
    Object.assign(row, { passes: c.passes, draws: c.draws, tris: Math.round(c.tris), drawn: pv.drawn, seen: pv.seen, view: pv.drawn ? [pv.w, pv.h] : 0, pixels: pv.drawn ? pv.w * pv.h : 0,
      pieces: pv.drawn ? pv.pieces : 0, box: Array.from(pv.box).map(x => +x.toFixed(2)) });
  }
} finally { P.update = keep; }
out.rows = rows;
// the governor's knob: the view smaller (0.5) and as a swirl (0), at the filling view
const knob = {};
for (const [s, cs] of [[0.5, 3], [0, 3], [0.75, 2]]) {
  E.portal.scale = s; E.portal.coarse = cs; await views[3].set(); await h.show(3);
  const t0 = performance.now(); await h.show(n);
  knob[s] = { wall: +((performance.now() - t0) / n).toFixed(1), passes: E.counts.passes, draws: E.counts.draws, view: E.portal.drawn ? [E.portal.w, E.portal.h] : 0, pieces: E.portal.drawn ? E.portal.pieces : 0 };
}
out.knob = knob;
return out;
