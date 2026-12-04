// The Sword's costs on the GPU (DESIGN.md 10), through the engine's own timer (timestamp queries).
// node tools/phys.cjs tools/tests/sword-cost.js --url "?place=prairie&nogov&nofolk&sched=0&swc=stages" --out shots/swc.png --w 1204 --h 540
// &swc= one or more of:
//   stages  every simulation stage with no time brush, a round time brush (dx = dz = 0) and a half-plane one
//   main    the whole main pass ('pass: picture') with 0, 1, 10 and 100 records in view, and from inside a cleft
//   carve   the carve pass for strokes of 60, 300 and 1500 m, a whole-map line and a whole-window Leveller
// &swn=N frames a measure (default 30). Results are means in ms over the frames each slot ran.
// (Before sword-core lands the Sword is a plain stand-in object set on world.sword, records written by hand.)
const prm = new URLSearchParams(location.search), E = g.engine, T = E.timer, want = (prm.get('swc') || 'stages,main,carve').split(',');
const N = +(prm.get('swn') || 30), out = { place: g.map.meta.id, n: N };
if (!T) return { error: 'no timestamp-query on this device' };
g.pause(true); await new Promise(r => setTimeout(r, 300));
const acc = new Float64Array(T.n), cnt = new Int32Array(T.n);
T.onResult = (no, ms, busy, ran) => { for (let i = 0; i < T.n; i++) if (ran[i]) { acc[i] += ms[i]; cnt[i]++; } };
const frames = async k => { for (let i = 0; i < k; i++) { E.frame(g.scene); await E.device.queue.onSubmittedWorkDone(); } await new Promise(r => setTimeout(r, 120)); };
const measure = async (k = N) => { await frames(3); acc.fill(0); cnt.fill(0); await frames(k); const o = {}; for (let i = 0; i < T.n; i++) if (cnt[i]) o[T.names[i]] = +(acc[i] / cnt[i]).toFixed(3); return o; };
const st = g.map.meta.start, sy = g.map.meta.startYaw || 0;
const view = (x, z, yaw, pitch, dist, H = 0) => {
  h.look(x, z, yaw, pitch, dist);
  if (H > 0) { g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true; }
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b)); g.scene.dt = 1 / 30;
};

// ---- the stand-in Sword (sword-common.txt section 2): a plain object, records and events written by hand
const mkSword = () => ({ clock: 0, realm: 1, ability: 0, active: false, warm: 0, records: new Float32Array(512 * 16), count: 0, gen: 0,
  mitre: new Float32Array(1024), events: new Float32Array(16 * 24), nEvents: 0, stamps: new Float32Array(256), nStamps: 0, cloudBase: Infinity,
  fx: new Float32Array(64 * 16), nFx: 0, pose: new Float32Array([0, 0, 0, 1]), post: new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]),
  cam: new Float32Array([1, 0, 0, 0]), ward: new Float32Array(4), push: new Float32Array(2) });
const sw = mkSword();
const put = (k, o) => { const r = sw.records, b = k * 16; r.fill(0, b, b + 16); r[b] = o.x0; r[b + 1] = o.z0; r[b + 2] = o.x1 || 0; r[b + 3] = o.z1 || 0; r[b + 4] = o.half; r[b + 5] = o.depth || 0;
  r[b + 6] = o.y === undefined ? 1e4 : o.y; r[b + 7] = o.kind || 0; r[b + 8] = o.flags || 0; r[b + 9] = o.born === undefined ? sw.clock : o.born; r[b + 10] = o.hold === undefined ? 3 : o.hold;
  r[b + 11] = o.a0 === undefined ? 1e4 : o.a0; r[b + 12] = o.a1 || 0; r[b + 13] = o.gold || 0; r[b + 15] = k + 1; };
const ev = (k, type, rec) => { const e = sw.events, b = k * 24, r = sw.records, o = rec * 16; e.fill(0, b, b + 24); e[b] = type; e[b + 1] = rec; e[b + 2] = r[o + 7]; e[b + 3] = r[o + 13] ? 2 : 1;
  e[b + 4] = r[o]; e[b + 5] = r[o + 1]; e[b + 6] = r[o + 2]; e[b + 7] = r[o + 3]; e[b + 8] = r[o + 4]; e[b + 9] = r[o + 5]; e[b + 10] = r[o + 6]; e[b + 19] = r[o + 11]; e[b + 20] = r[o + 12]; e[b + 23] = r[o + 8]; };
const setSword = on => { g.world.sword = on ? sw : undefined; if (g.powers) g.powers.sword = on ? sw : undefined; };

if (want.includes('stages')) {
  view(st[0], st[1], sy, 0.3, 24);
  setSword(false); h.clearBrushes();
  const stage = o => { const r = {}; for (const k in o) if (k.startsWith('sim: ')) r[k.slice(5)] = o[k]; return r; };
  out.stagesNone = stage(await measure());
  h.brush(0, { kind: 16, x: g.player.x, z: g.player.z, r: 1e5, s: 0.6, mode: 0 });
  out.stagesRound = stage(await measure());
  h.brush(0, { kind: 16, x: g.player.x, z: g.player.z, r: 1e5, s: 0.98, mode: 3, dx: 1, dz: 0 });
  out.stagesHalf = stage(await measure());
  h.clearBrushes();
}
T.onResult = null;
return out;
