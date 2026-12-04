// The Sword's cuts in the ground and on screen (DESIGN.md 3.5, 3.6, 3.8, 12): pictures of each kind of cut, and the
// field compares (two crossing cuts in one frame against two frames; a window move keeps a whole-map line).
// node tools/phys.cjs tools/tests/sword-cuts.js --url "?place=prairie&nogov&nofolk&scn=oneline,splitter" --out shots/sc.png --w 1204 --h 540
// &scn= any of: oneline splitter whole ray range path level bore void pending cross sand water rewind move
// Before sword-core lands, the Sword is a plain stand-in object (sword-common.txt section 2) set on world.sword and
// powers.sword, with records and events written by hand; frames are drawn by hand (the game held), so the stand-in's
// events are seen in exactly one frame, as tick would leave them.
const prm = new URLSearchParams(location.search), E = g.engine, map = g.map, want = (prm.get('scn') || 'oneline').split(',');
const out = { place: map.meta.id, build: document.title };
g.pause(true); await new Promise(r => setTimeout(r, 300));
const S = map.size;
const sw = { clock: 0, realm: 1, ability: 0, active: false, warm: 0, records: new Float32Array(512 * 16), count: 0, gen: 0,
  mitre: new Float32Array(1024), events: new Float32Array(16 * 24), nEvents: 0, stamps: new Float32Array(256), nStamps: 0, cloudBase: Infinity,
  fx: new Float32Array(64 * 16), nFx: 0, pose: new Float32Array([0, 0, 0, 1]), post: new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]),
  cam: new Float32Array([1, 0, 0, 0]), ward: new Float32Array(4), push: new Float32Array(2),
  floorAt: (x, z, gr) => gr, pushOut: () => 0, timeAt: () => ({ scale: 1, rewind: 0 }), cuts: () => false };
g.world.sword = sw; if (g.powers) g.powers.sword = sw;
const F_REALM2 = 4, F_INFINITE = 8, F_PENDING = 16, F_JOIN_A = 32, F_JOIN_B = 64, F_RAY = 256;
const ground = (x, z) => map.solidAt(Math.max(1, Math.min(S - 1, x)), Math.max(1, Math.min(S - 1, z)));
// a record (DESIGN.md 3.1) at index k; returns k
const put = (k, o) => { const r = sw.records, b = k * 16; r.fill(0, b, b + 16);
  r[b] = o.x0; r[b + 1] = o.z0; r[b + 2] = o.x1 || 0; r[b + 3] = o.z1 || 0; r[b + 4] = o.half; r[b + 5] = o.depth || 0;
  r[b + 6] = o.y === undefined ? 1e4 : o.y; r[b + 7] = o.kind || 0; r[b + 8] = o.flags || 0; r[b + 9] = o.born === undefined ? sw.clock : o.born;
  r[b + 10] = o.hold === undefined ? ((o.flags || 0) & F_REALM2 ? 20 : 3) : o.hold; r[b + 11] = o.a0 === undefined ? 1e4 : o.a0; r[b + 12] = o.a1 || 0;
  r[b + 13] = (o.flags || 0) & F_REALM2 ? 1 : 0; r[b + 15] = k + 1;
  sw.count = Math.max(sw.count, k + 1); sw.gen++; return k; };
// an event of record k (E_CUT 1, E_RELEASE 2), into this frame's list
const ev = (type, k) => { const e = sw.events, b = sw.nEvents++ * 24, r = sw.records, o = k * 16; e.fill(0, b, b + 24);
  e[b] = type; e[b + 1] = k; e[b + 2] = r[o + 7]; e[b + 3] = r[o + 13] ? 2 : 1; e[b + 4] = r[o]; e[b + 5] = r[o + 1]; e[b + 6] = r[o + 2]; e[b + 7] = r[o + 3];
  e[b + 8] = r[o + 4]; e[b + 9] = r[o + 5]; e[b + 10] = r[o + 6]; e[b + 19] = r[o + 11]; e[b + 20] = r[o + 12]; e[b + 23] = r[o + 8]; };
const clear = () => { sw.count = 0; sw.gen++; sw.nEvents = 0; sw.clock = 0; E.cuts.reset(); };
const frame = async () => { E.frame(g.scene); sw.nEvents = 0; sw.clock += 1 / 30; await E.device.queue.onSubmittedWorkDone(); };
const frames = async k => { for (let i = 0; i < k; i++) await frame(); };
// the releases due (born + hold) up to the clock: as the core's tick would emit them
const released = new Set();
const releases = () => { for (let k = 0; k < sw.count; k++) { const o = k * 16, kind = sw.records[o + 7]; if (kind !== 0 && kind !== 2) continue;
  if (!released.has(k) && sw.clock >= sw.records[o + 9] + sw.records[o + 10]) { released.add(k); ev(2, k); sw.records[o + 8] |= 2; sw.gen++; } } };
// steps of the simulation without drawing, with the clock and the releases following
const run = async n => { for (let i = 0; i < n; i += 15) { const k = Math.min(15, n - i); await h.run(k); sw.clock += k / 30; releases(); if (sw.nEvents) await frame(); } };
// the lowest built ground on a line inside the window, every 24 m (Heaven Splitter's floor cap: Ylow - 20, R_A0)
const ylow = (x0, z0, x1, z1, inf) => { let lo = 1e9; const L = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / L, tz = (z1 - z0) / L;
  for (let u = inf ? -2 * S : 0; u <= (inf ? 2 * S : L); u += 24) { const x = x0 + tx * u, z = z0 + tz * u; if (x < 0 || z < 0 || x > S || z > S) continue; lo = Math.min(lo, ground(x, z)); } return lo; };
// the eye: the player at (x, z) facing yaw, the camera pitch and distance; H above the ground (flying); the camera's
// own ground test can be given (to put the eye inside a cleft)
const view = (x, z, yaw, pitch, dist, H = 0, heightAt) => {
  h.look(x, z, yaw, pitch, dist);
  const hA = heightAt || ((a, b) => ground(a, b));
  if (H) { g.player.y = ground(x, z) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = H > 3; }
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, hA); g.scene.dt = 1 / 30;
  g.scene.heightAt = hA;
};
const fwd = yaw => [Math.sin(yaw), -Math.cos(yaw)];
// the camera placed freely: the player at (x, y, z), the eye dist m back along the view (no ground pushes it)
const free = (x, y, z, yaw, pitch, dist) => {
  h.look(x, z, yaw, pitch, dist);
  const P = g.player, C = g.camera; P.x = x; P.y = y; P.z = z; P.flying = false; P.onGround = true; P.speed = 0; P.airSpeed = undefined;
  C.fly = 0; C._fx = undefined; C._d = dist; C.dist = dist; C.yaw = yaw; C.pitch = pitch;
  C.update(1 / 30, 0, 0, P, innerWidth / innerHeight, () => -1e4); g.scene.dt = 1 / 30;
};
const shot = async (name, k = 3) => { await frames(k); await new Promise(r => setTimeout(r, 150)); await window.__shot(name); out[name] = { draws: E.counts.draws, passes: E.counts.passes, pieces: E.cuts.count }; };
const st = map.meta.start, sy = map.meta.startYaw || 0;

for (const scn of want) {
  E.sim.reset(); clear(); released.clear();
  if (scn === 'oneline') {
    // a realm-I One Line in grass: 12 m along the view from 1 m ahead of the feet, kerf 0.3 m, depth 12 m
    const [fx, fz] = fwd(sy), px = st[0], pz = st[1];
    view(px, pz, sy, 0.35, 6);
    const A = [px + fx * 1, pz + fz * 1], B = [px + fx * 13, pz + fz * 13];
    put(0, { x0: A[0], z0: A[1], x1: B[0], z1: B[1], half: 0.15, depth: 12, y: ground(px, pz) + 40 });
    ev(1, 0); await frame();
    // across it, from 2 m, 50 m and 300 m (looking at its middle from the side)
    const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, nx = -fz, nz = fx;
    view(mx + nx * 2.5, mz + nz * 2.5, Math.atan2(-nx, nz), 0.55, 2.2); await shot('oneline-2m');
    view(mx + nx * 50, mz + nz * 50, Math.atan2(-nx, nz), 0.18, 4); await shot('oneline-50m');
    view(mx + nx * 300, mz + nz * 300, Math.atan2(-nx, nz), 0.12, 6, 40); await shot('oneline-300m');
    view(px - fx * 3, pz - fz * 3, sy, 0.45, 5); await shot('oneline-along');
  }
  if (scn === 'splitter' || scn === 'inside') {
    // a realm-II Heaven Splitter tapped at 600 m: kerf 15 m (half 7.5... clamp(600/10, 1.5, 15) = 15 m, half 7.5),
    // from half + 4 m ahead of the feet, floor min(rim - 60, Ylow - 20)
    const [fx, fz] = fwd(sy), px = st[0], pz = st[1], half = 7.5, s0 = half + 4;
    const A = [px + fx * s0, pz + fz * s0], B = [px + fx * (s0 + 600), pz + fz * (s0 + 600)];
    put(0, { x0: A[0], z0: A[1], x1: B[0], z1: B[1], half, depth: 60, flags: F_REALM2, a0: ylow(A[0], A[1], B[0], B[1]) - 20 });
    view(px, pz, sy, 0.3, 8);
    ev(1, 0); await frame(); await frames(2);
    out.splitterCarve = { ...E.cuts.stats };
    { const H = await h.read('H'), Ef = await h.read('E'), nx = -fz, nz = fx, m0 = [px + fx * (s0 + 60), pz + fz * (s0 + 60)], prof = [];
      for (let v = -15; v <= 15; v += 1.5) { const x = m0[0] + nx * v, z = m0[1] + nz * v, k = h.cell(x, z); prof.push([v, +H[k].toFixed(1), +Ef[k * 4 + 1].toFixed(2), +ground(x, z).toFixed(1)]); }
      out.profile = prof; }
    const nx = -fz, nz = fx, m = [px + fx * (s0 + 60), pz + fz * (s0 + 60)];
    if (scn === 'splitter') {
      // from the rim, looking along it; from 300 m up
      view(m[0] + nx * (half + 3), m[1] + nz * (half + 3), sy, 0.42, 7); await shot('splitter-rim');
      view(px - fx * 60, pz - fz * 60, sy, 0.55, 30, 300); await shot('splitter-300m');
      // water: a pond poured beside it drains in
      await run(60); await shot('splitter-2s');
    }
    // the eye 3 m below the rim inside the cleft, looking along it and up (the player 4 m ahead of it)
    const ex = m[0], ez = m[1], gy = ground(ex, ez);
    free(ex + fx * 4, gy - 3 - 1.72 - 4 * Math.sin(-0.25), ez + fz * 4, sy, -0.25, 4);
    await shot('inside-3m');
    if (prm.has('noland')) { E.parts.terrain = false; await shot('inside-3m-noland'); E.parts.terrain = true; }
    // the player standing on the cleft's floor, seen from above the rim
    const fy = Math.min(gy - 60, ylow(A[0], A[1], B[0], B[1]) - 20);
    free(ex, fy, ez, sy, 0.95, 110);
    await shot('inside-player');
  }
}
return out;
