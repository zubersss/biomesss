// The Sword's cuts in the ground and on screen (DESIGN.md 3.5, 3.6, 3.8, 12): pictures of each kind of cut, and the
// field compares (two crossing cuts in one frame against two frames; a window move keeps a whole-map line).
// node tools/phys.cjs tools/tests/sword-cuts.js --url "?place=prairie&nogov&nofolk&scn=oneline,splitter" --out shots/sc.png --w 1204 --h 540
// &scn= any of: oneline splitter whole ray range path level bore void pending cross sand water rewind move
// The Sword drawn here is a plain object with the fields of sword-common.txt section 2, set on world.sword (the engine
// reads it from there; powers.sword stays the game's own), with records and events written by hand; frames are drawn
// by hand (the game held), so each event is seen in exactly one frame, as tick leaves them.
const prm = new URLSearchParams(location.search), E = g.engine, map = g.map, want = (prm.get('scn') || 'oneline').split(',');
const out = { place: map.meta.id, build: document.title };
g.pause(true); await new Promise(r => setTimeout(r, 300));
const S = map.size;
const sw = { clock: 0, realm: 1, ability: 0, active: false, warm: 0, records: new Float32Array(512 * 16), count: 0, gen: 0,
  mitre: new Float32Array(1024), events: new Float32Array(16 * 24), nEvents: 0, stamps: new Float32Array(256), nStamps: 0, cloudBase: Infinity,
  fx: new Float32Array(64 * 16), nFx: 0, pose: new Float32Array([0, 0, 0, 1]), post: new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]),
  cam: new Float32Array([1, 0, 0, 0]), ward: new Float32Array(4), push: new Float32Array(2),
  floorAt: (x, z, gr) => gr, pushOut: () => 0, timeAt: () => ({ scale: 1, rewind: 0 }), cuts: () => false };
g.world.sword = sw;      // (the engine reads world.sword; the game's own Sword, powers.sword, is left as it is)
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
const shot = async (name, k = 3) => { await frames(k); await new Promise(r => setTimeout(r, 150)); await window.__shot(name); out[name] = { draws: E.counts.draws, passes: E.counts.passes, pieces: E.cuts.count, land: E.counts.instances, landTris: E.counts.tris, lodCuts: E.lod.cut[0] }; };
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
  if (scn === 'whole' || scn === 'ray' || scn === 'move') {
    // a whole-map Heaven Splitter: kerf 15 m, on through A and B to the window's edges (F_INFINITE), or from A on (F_RAY)
    const [fx, fz] = fwd(sy), px = st[0], pz = st[1], half = 7.5, s0 = half + 4;
    const A = [px + fx * s0, pz + fz * s0], B = [px + fx * (s0 + 100), pz + fz * (s0 + 100)];
    const fl = scn === 'ray' ? F_RAY : F_INFINITE;
    put(0, { x0: A[0], z0: A[1], x1: B[0], z1: B[1], half, depth: 60, flags: F_REALM2 | fl, a0: ylow(A[0], A[1], B[0], B[1], true) - 20 });
    view(px, pz, sy, 0.3, 8);
    ev(1, 0); await frame(); out[scn + 'Carve'] = { ...E.cuts.stats }; await frames(1); out[scn + 'Carve2'] = { ...E.cuts.stats };
    if (scn !== 'move') {
      view(px + fx * 40, pz + fz * 40, sy + Math.PI, 0.5, 30, 300); await shot(scn + '-300m-back');
      view(px - fx * 200, pz - fz * 200, sy, 0.45, 30, 1500); await shot(scn + '-1500m');
    } else {
      // the window moves (the player carried 450 m along the line); the records move with it (as sword.shift would)
      const stm = g.stream; if (!stm) { out.move = 'no stream'; continue; }
      view(px + fx * 300, pz + fz * 300, sy, 0.5, 30, 250); await shot('move-before');
      const x0 = stm.x0, z0 = stm.z0, m0 = stm.moves;
      g.player.x += fx * 450; g.player.z += fz * 450;
      const t0 = performance.now(); while (stm.moves === m0 && performance.now() - t0 < 120000) { g.follow(); await new Promise(r => setTimeout(r, 30)); }
      const dx = stm.x0 - x0, dz = stm.z0 - z0; out.moved = [dx, dz];
      for (let k = 0; k < sw.count; k++) { const o = k * 16; sw.records[o] -= dx; sw.records[o + 1] -= dz; sw.records[o + 2] -= dx; sw.records[o + 3] -= dz; } sw.gen++;
      await frames(2); out.moveRebake = { ...E.cuts.stats };
      view(px + fx * 300 - dx, pz + fz * 300 - dz, sy, 0.5, 30, 250); await shot('move-after');
      view(px + fx * 700 - dx, pz + fz * 700 - dz, sy, 0.5, 30, 250); await shot('move-new');
    }
  }
  if (scn === 'range') {
    // a whole-map line across the highest ground in the window's north-west quarter (the desert's range), its floor
    // capped at the lowest ground on the line - 20 m: the range split to its foot; then water pours in
    let best = [S * 0.25, S * 0.25], hi = -1e9;
    for (let z = 60; z < S * 0.5; z += 24) for (let x = 60; x < S * 0.5; x += 24) { const y = ground(x, z); if (y > hi) { hi = y; best = [x, z]; } }
    const A = [best[0] - 200, best[1] + 120], B = [best[0] + 200, best[1] - 120];
    put(0, { x0: A[0], z0: A[1], x1: B[0], z1: B[1], half: 7.5, depth: 60, flags: F_REALM2 | F_INFINITE, a0: ylow(A[0], A[1], B[0], B[1], true) - 20 });
    out.range = { top: +hi.toFixed(1), at: best.map(v => Math.round(v)), a0: +(ylow(A[0], A[1], B[0], B[1], true) - 20).toFixed(1) };
    const yaw = Math.atan2(B[0] - A[0], -(B[1] - A[1]));
    view(best[0] - 500 * Math.sin(yaw) + 300 * Math.cos(yaw), best[1] + 500 * Math.cos(yaw) + 300 * Math.sin(yaw), yaw + 0.5, 0.25, 30, 200);
    ev(1, 0); await frame(); await shot('range-split');
    await run(150); await shot('range-5s');
    const D = await h.read('D'); let mx = 0, nan = 0; for (let k = 0; k < D.length; k++) { if (!(D[k] === D[k])) nan++; else if (D[k] > mx) mx = D[k]; } out.rangeWater = { maxDepth: +mx.toFixed(1), nan };
  }
  if (scn === 'path') {
    // a Flying Sword groove: three joined records, 30 m each, turning 30 degrees left at each joint (mitre tan 15 deg);
    // and a Ten-Thousand Swords swath (half 12, carved) the same shape, 80 m further
    const [fx, fz] = fwd(sy), px = st[0], pz = st[1], m = Math.tan(Math.PI / 12);
    for (const [k0, half, depth, off, flags] of [[0, 0.3, 6, 6, 0], [3, 12, 12, 60, F_REALM2]]) {
      let x = px + fx * off, z = pz + fz * off, a = Math.atan2(fz, fx);
      for (let j = 0; j < 3; j++) {
        const x1 = x + Math.cos(a) * 30, z1 = z + Math.sin(a) * 30;
        put(k0 + j, { x0: x, z0: z, x1, z1, half, depth, flags: flags | (j > 0 ? F_JOIN_A : 0) | (j < 2 ? F_JOIN_B : 0), y: ground(x, z) + 3 });
        sw.mitre[(k0 + j) * 2] = j > 0 ? m : 0; sw.mitre[(k0 + j) * 2 + 1] = j < 2 ? m : 0;
        ev(1, k0 + j); x = x1; z = z1; a -= Math.PI / 6;       // (left as seen from above: toward (dz, -dx))
      }
    }
    view(px, pz, sy, 0.3, 8); await frame();
    view(px + fx * 20, pz + fz * 20, sy, 1.2, 25, 40); await shot('path-groove');
    view(px + fx * 60, pz + fz * 60, sy, 0.9, 40, 80); await shot('path-swath');
  }
  if (scn === 'level') {
    // a Crescent through a hillock (a full circle, radius 8, at the feet + 1.1 m of a spot at a hillock's foot), and a
    // Leveller over a hill (radius 60, 12 m under its top)
    let hill = [st[0], st[1]], hy = -1e9;
    for (let z = st[1] - 600; z < st[1] + 600; z += 12) for (let x = st[0] - 600; x < st[0] + 600; x += 12) { if (x < 80 || z < 80 || x > S - 80 || z > S - 80) continue; const y = ground(x, z) - 0.25 * (ground(x + 60, z) + ground(x - 60, z) + ground(x, z + 60) + ground(x, z - 60)); if (y > hy) { hy = y; hill = [x, z]; } }
    out.hill = { at: hill.map(Math.round), rise: +hy.toFixed(1), top: +ground(hill[0], hill[1]).toFixed(1) };
    const cy = ground(hill[0] + 40, hill[1]) + 1.1;
    put(0, { x0: hill[0] + 40, z0: hill[1], half: 8, kind: 1, y: Math.max(cy, ground(hill[0] + 40, hill[1]) + 1.1), a0: 0, a1: Math.PI * 2 });
    put(1, { x0: hill[0], z0: hill[1], half: 60, kind: 1, y: ground(hill[0], hill[1]) - 12, a0: 0, a1: Math.PI * 2, flags: F_REALM2 });
    // and a quarter Crescent (a sector) at the far side
    put(2, { x0: hill[0] - 40, z0: hill[1], half: 14, kind: 1, y: ground(hill[0] - 40, hill[1]) + 1.1, a0: -0.4, a1: 1.6 });
    ev(1, 0); ev(1, 1); ev(1, 2);
    view(hill[0] + 75, hill[1] + 20, -Math.PI / 2 - 0.3, 0.35, 10); await frame(); await frames(2);
    out.levelCarve = { ...E.cuts.stats };
    await shot('crescent');
    view(hill[0], hill[1] + 110, 0, 0.3, 12, 20); await shot('leveller-close');
    view(hill[0], hill[1] + 260, 0, 0.5, 30, 160); await shot('leveller-far');
    view(hill[0] - 40, hill[1] + 26, 0, 0.5, 9); await shot('sector');
  }
  if (scn === 'bore') {
    const [fx, fz] = fwd(sy), px = st[0], pz = st[1];
    const b1 = [px + fx * 5, pz + fz * 5], b2 = [px + fx * 60, pz + fz * 60];
    put(0, { x0: b1[0], z0: b1[1], half: 1.2, depth: 6, kind: 2, y: ground(b1[0], b1[1]) + 3 });
    put(1, { x0: b2[0], z0: b2[1], half: 15, depth: 150, kind: 2, flags: F_REALM2 });
    const E0 = await h.read('E'), X0 = await h.read('X'), S0 = await h.read('S');
    ev(1, 0); ev(1, 1); view(px, pz, sy, 0.3, 8); await frame();
    { const E1 = await h.read('E'), X1 = await h.read('X'), S1 = await h.read('S'), pr = [];
      for (const d of [0, 10, 16, 18, 20, 24]) { const k = h.cell(b2[0] + d, b2[1]); pr.push([d, Array.from(E0.slice(k * 4, k * 4 + 4)).map(v => +v.toFixed(3)), Array.from(E1.slice(k * 4, k * 4 + 4)).map(v => +v.toFixed(3)), +X0[k * 4 + 1].toFixed(2), +X1[k * 4 + 1].toFixed(2), +S0[k * 4 + 2].toFixed(2), +S1[k * 4 + 2].toFixed(2)]); }
      out.boreProbe = pr;
      const Hh = await h.read('H'), hp = []; for (const d of [0, 8, 10, 12, 14, 16, 18, 20, 22, 24, 30]) { const k = h.cell(b2[0] + d, b2[1]); hp.push([d, +Hh[k].toFixed(1), +ground(b2[0] + d, b2[1]).toFixed(1)]); }
      out.boreH = hp; await frames(4);
      { const sim = E.sim, res = {}; for (const nm of ['H', 'G', 'E', 'L', 'V', 'S', 'X', 'D', 'F']) { const f = sim.fields[nm], per = f.format === 'r32float' ? 1 : 4, Bp = f.format === 'r32float' ? 4 : 8;
          for (let c = 0; c < 2; c++) { const row = Math.ceil(f.n * Bp / 256) * 256, buf = sim.device.createBuffer({ size: row * f.n, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
            const enc = sim.device.createCommandEncoder(); enc.copyTextureToBuffer({ texture: f.tex[c] }, { buffer: buf, bytesPerRow: row }, [f.n, f.n]); sim.device.queue.submit([enc.finish()]);
            await buf.mapAsync(GPUMapMode.READ); const raw = buf.getMappedRange().slice(0); buf.unmap(); buf.destroy();
            const pts = []; for (const [ox, oz] of [[18, 18], [-18, 18], [19, 0], [30, 30]]) { const i = Math.floor((b2[0] + ox) / 3), j = Math.floor((b2[1] + oz) / 3);
              if (per === 1) pts.push(+new Float32Array(raw, j * row + i * 4, 1)[0].toFixed(2)); else { const u = new Uint16Array(raw, j * row + i * 8, 4); pts.push(Array.from(u).map(x => x.toString(16)).join('.')); } }
            res[nm + 'ab'[c] + (f.curAt(sim.steps, sim.schedule) === c ? '*' : '')] = pts; } } out.diag = res; }
      const H2 = await h.read('H'), hp2 = []; for (const d of [0, 8, 10, 12, 14, 16, 18, 20, 22, 24, 30]) { const k = h.cell(b2[0] + d, b2[1]); hp2.push(+H2[k].toFixed(1)); } out.boreH4 = hp2; }
    view(px, pz, sy, 0.75, 4); await shot('bore');
    view(px + fx * 25, pz + fz * 25, sy, 0.75, 30, 30); await shot('skypiercer');
    if (prm.has('dbg')) { E.parts.sword = false; await shot('skypiercer-nofaces'); E.parts.sword = true; E.parts.terrain = false; await shot('skypiercer-noland'); E.parts.terrain = true; }
  }
  if (scn === 'void' || scn === 'pending') {
    const [fx, fz] = fwd(sy), px = st[0], pz = st[1];
    const A = [px + fx * 6.5, pz + fz * 6.5], B = [px + fx * 126.5, pz + fz * 126.5];
    if (scn === 'void') put(0, { x0: A[0], z0: A[1], x1: B[0], z1: B[1], half: 2.5, depth: 1e4, kind: 3, hold: 6, flags: F_REALM2 });
    else put(0, { x0: A[0], z0: A[1], x1: B[0], z1: B[1], half: 0.15, depth: 12, flags: F_REALM2 | F_PENDING });
    if (scn === 'void') ev(1, 0);
    view(px, pz, sy, 0.3, 8); await frame();
    view(px - fx * 4, pz - fz * 4, sy, 0.5, 8, 6); await shot(scn);
  }
  if (scn === 'cross') {
    // two One Lines crossing: both in one frame, then each in its own frame, the simulation held (only the carve
    // runs); every field the carve writes, both copies, must be bit-equal
    const px = st[0], pz = st[1];
    const L1 = { x0: px - 20, z0: pz - 3, x1: px + 20, z1: pz + 3, half: 0.15, depth: 12, y: ground(px, pz) + 40 };
    const L2 = { x0: px - 4, z0: pz - 20, x1: px + 5, z1: pz + 20, half: 0.6, depth: 12, y: ground(px, pz) + 40 };
    const raw = async () => { const r = {}; for (const f of ['E', 'G', 'H', 'L', 'S', 'X', 'V', 'F']) r[f] = Array.from(await h.read(f)); return r; };
    E.parts.sim = false; view(px, pz, 0, 0.3, 8);
    put(0, L1); put(1, L2); ev(1, 0); ev(1, 1); await frame(); await frame();
    const one = await raw();
    E.sim.reset(); clear(); put(0, L1); ev(1, 0); await frame(); put(1, L2); ev(1, 1); await frame(); await frame();
    const two = await raw();
    E.parts.sim = true;
    const diff = {}; let total = 0;
    for (const f in one) { let d = 0; for (let k = 0; k < one[f].length; k++) if (one[f][k] !== two[f][k] && !(one[f][k] !== one[f][k] && two[f][k] !== two[f][k])) d++; diff[f] = d; total += d; }
    let marked = 0; for (let k = 1; k < one.E.length; k += 4) if (one.E[k] >= 0.016) marked++;
    out.cross = { differing: diff, total, markedCells: marked };
  }
  if (scn === 'sand') {
    // a One Line in dry sand: the walls stand 3 s, then pour into a trough that stays
    const Ly = map.layers; let spot = null;
    for (let r = 0; r < 300 && !spot; r += 6) for (let a = 0; a < 24 && !spot; a++) { const x = st[0] + r * Math.cos(a * 0.26), z = st[1] + r * Math.sin(a * 0.26), k = h.cell(x, z); if (Ly[k * 4] > 0.8 && Ly[k * 4 + 3] === 0) spot = [x, z]; }
    if (!spot) { out.sand = 'no dry sand near the start'; continue; }
    const yaw = 0.6, [fx, fz] = fwd(yaw), A = [spot[0] - fx * 6, spot[1] - fz * 6], B = [spot[0] + fx * 6, spot[1] + fz * 6];
    put(0, { x0: A[0], z0: A[1], x1: B[0], z1: B[1], half: 0.15, depth: 12, y: ground(spot[0], spot[1]) + 40 });
    const H0 = await h.read('H'), k0 = h.cell(spot[0], spot[1]);
    ev(1, 0); const nx = -fz, nz = fx;
    view(spot[0] + nx * 6, spot[1] + nz * 6, Math.atan2(-nx, nz), 0.6, 4);
    await shot('sand-0s', 2);
    await run(60); await shot('sand-2s', 2);
    await run(120); await shot('sand-6s', 2);
    const H6 = await h.read('H');
    // (&sandlong: on to 30 s; by default 12 s, the software GPU's steps being slow)
    const late = prm.has('sandlong') ? 30 : 12;
    await run((late - 6) * 30); await shot('sand-' + late + 's', 2);
    const HL = await h.read('H');
    // the trough: the band along the line against the same cells before
    let drop = 0, n = 0; for (let t = -5; t <= 5; t += 1) { const k = h.cell(spot[0] + fx * t, spot[1] + fz * t); drop += H0[k] - HL[k]; n++; }
    out.sand = { at: spot.map(Math.round), before: +H0[k0].toFixed(2), at6s: +H6[k0].toFixed(2), late, atLate: +HL[k0].toFixed(2), meanTroughAlongLine: +(drop / n).toFixed(2) };
  }
  if (scn === 'water') {
    // a One Line across standing water: parted, then closed over after 1.5 s
    const Ly = map.layers; let spot = null;
    for (let r = 0; r < 1400 && !spot; r += 8) for (let a = 0; a < 32 && !spot; a++) { const x = st[0] + r * Math.cos(a * 0.196), z = st[1] + r * Math.sin(a * 0.196); if (x < 60 || z < 60 || x > S - 60 || z > S - 60) continue; const k = h.cell(x, z); if (Ly[k * 4 + 3] > 1.2) spot = [x, z]; }
    if (!spot) { out.water = 'no water'; continue; }
    const yaw = 0.3, [fx, fz] = fwd(yaw), A = [spot[0] - fx * 10, spot[1] - fz * 10], B = [spot[0] + fx * 10, spot[1] + fz * 10];
    const nx = -fz, nz = fx;
    view(spot[0] + nx * 12, spot[1] + nz * 12, Math.atan2(-nx, nz), 0.7, 6, 6);
    await run(30);
    put(0, { x0: A[0], z0: A[1], x1: B[0], z1: B[1], half: 0.6, depth: 12, y: ground(spot[0], spot[1]) + 40 });
    ev(1, 0); await frame(); await shot('water-parted', 4);
    await run(75); await shot('water-closed', 2);
    out.water = { at: spot.map(Math.round) };
  }
  if (scn === 'rewind') {
    const [fx, fz] = fwd(sy), px = st[0], pz = st[1];
    const A = [px + fx * 2, pz + fz * 2], B = [px + fx * 22, pz + fz * 22];
    put(0, { x0: A[0], z0: A[1], x1: B[0], z1: B[1], half: 0.6, depth: 12, y: ground(px, pz) + 40 });
    ev(1, 0); view(px, pz, sy, 0.5, 6); await frame(); await shot('rewind-0');
    h.brush(0, { kind: 16, x: (A[0] + B[0]) / 2 + fx * 6, z: (A[1] + B[1]) / 2 + fz * 6, r: 12, s: 1, mode: 2 });
    await run(20); await shot('rewind-1s', 2); await run(40); await shot('rewind-2s', 2);
    h.clearBrushes();
  }

  if (scn === 'checks') {
    // review-1's majors, each checked on the real Cuts (sword-cuts.js scn=checks): ok true for each
    const C = E.cuts, cam = g.camera, [fx, fz] = fwd(sy), px = st[0], pz = st[1], R = {};
    view(px, pz, sy, 0.3, 8);
    // ground-3: a whole-map Leveller over a 90 degree sector still draws its two radial edges (clipped to the window)
    put(0, { x0: px, z0: pz, half: 1e5, kind: 1, y: ground(px, pz) - 5, a0: 0, a1: Math.PI / 2, flags: F_REALM2 });
    view(px - 60, pz - 60, Math.PI * 0.75, 0.6, 30, 120); await frame(); await frame();
    { let edges = 0; for (let i = 0; i < C.nPieces; i++) if ((C.pieces[i * 8 + 3] & 15) === 4) edges++; R.wholeLevellerEdges = { pieces: edges, ok: edges > 0 }; }
    clear();
    // ground-4: from the floor of a cleft split to its foot (R_A0 far below depth + 60), the near walls are kept
    { const A = [px + fx * 12, pz + fz * 12], gy = ground(px, pz), a0 = gy - 300;
      put(0, { x0: A[0], z0: A[1], x1: A[0] + fx * 600, z1: A[1] + fz * 600, half: 7.5, depth: 60, flags: F_REALM2, a0 });
      free(A[0] + fx * 60, a0 + 2, A[1] + fz * 60, sy, 0, 4); await frame(); await frame();
      let near = 0; for (let i = 0; i < C.nPieces; i++) { const u0 = C.pieces[i * 8 + 1]; if (u0 > 40 && u0 < 160) near++; }
      R.deepCleftNearPieces = { pieces: near, ok: near > 0 }; }
    clear();
    // ground-2: the eye inside a carved cleft: no raised liner within 28 m of the eye
    { const A = [px + fx * 12, pz + fz * 12], gy = ground(px, pz);
      put(0, { x0: A[0], z0: A[1], x1: A[0] + fx * 600, z1: A[1] + fz * 600, half: 7.5, depth: 60, flags: F_REALM2, a0: 1e4 });
      ev(1, 0); await frame();
      free(A[0] + fx * 100, gy - 10, A[1] + fz * 100, sy, 0, 4); await frame(); await frame();
      let nearRaised = 0, farRaised = 0; const ue = 100 - 4;
      for (let i = 0; i < C.nPieces; i++) { const o = i * 8; if (C.pieces[o + 7] !== 0) { if (C.pieces[o + 2] > ue - 28 && C.pieces[o + 1] < ue + 28) nearRaised++; else farRaised++; } }
      R.raisedLinerNearEye = { near: nearRaised, far: farRaised, ok: nearRaised === 0 }; }
    clear();
    // ground-12: a window move with no level cut does not walk the window for the cap tiles
    { C.capDirty = false; const t0 = performance.now(); C.shift(0, 0); const ms = performance.now() - t0; R.capTilesOnMove = { dirtyAfter: C.capDirty, ms: +ms.toFixed(2), ok: C.capDirty === true && ms < 2 }; }
    // spec-3: the land is drawn finer over a carved cut (LOD over cuts), and exactly as before with none
    { view(px - fx * 60, pz - fz * 60, sy, 0.45, 30, 300); await frames(2); const none = { inst: E.counts.instances, tris: E.counts.tris, cuts: E.lod.cut[0] };
      put(0, { x0: px, z0: pz, x1: px + fx * 100, z1: pz + fz * 100, half: 7.5, depth: 60, flags: F_REALM2 | F_INFINITE, a0: ground(px, pz) - 80 });
      ev(1, 0); await frames(3); const one = { inst: E.counts.instances, tris: E.counts.tris, cuts: E.lod.cut[0] };
      await shot('checks-lod-300m');
      clear(); await frames(2); const back = { inst: E.counts.instances, tris: E.counts.tris, cuts: E.lod.cut[0] };
      R.lodOverCuts = { none, wholeMapLine: one, noneAgain: back, ok: one.cuts > 0 && one.inst >= none.inst && back.inst === none.inst && back.cuts === 0 }; }
    // ground-1: a carved cleft through standing water: its floor is drawn at the water's surface
    { const Ly = map.layers; let spot = null;
      for (let r = 0; r < 1400 && !spot; r += 8) for (let a = 0; a < 32 && !spot; a++) { const x = st[0] + r * Math.cos(a * 0.196), z = st[1] + r * Math.sin(a * 0.196); if (x < 120 || z < 120 || x > S - 120 || z > S - 120) continue; const k = h.cell(x, z); if (Ly[k * 4 + 3] > 1.5) spot = [x, z]; }
      if (spot) {
        put(0, { x0: spot[0] - 60, z0: spot[1], x1: spot[0] + 60, z1: spot[1], half: 7.5, depth: 30, flags: F_REALM2 | 2, a0: 1e4 });
        ev(1, 0); await frame(); await run(240);
        const D = await h.read('D'), k = h.cell(spot[0], spot[1]);
        view(spot[0], spot[1] + 30, Math.PI, 0.75, 20, 25); await shot('checks-lake-cut');
        R.lakeCut = { at: spot.map(Math.round), waterInCleft: +D[k].toFixed(2), ok: D[k] > 0.05 };
      } else R.lakeCut = { ok: true, note: 'no lake near the start' };
      clear(); }
    out.checks = R; out.allOk = Object.values(R).every(v => v.ok);
  }
}
return out;
