// What the gravity power does to the clouds, in the game (2026-12-06, the owner on the live build: "the clouds get
// pulled all over the sky by the gravity one"; notes/clouds-small.md, step A2). The Gather is held through the real
// Powers.update with the game's own hand-over of the hole to the world, and the sky is pictured before the hold, at
// set moments of it, and after it is let go.
// node tools/phys.cjs tools/tests/cloud-gather.js --port 8080 --url "?place=prairie&nogov&clouds=3&fx=gather" --out shots/gather.png --w 1204 --h 540
//   fx=<casts>     gather (held, a wide area), hole (the smallest area held until the black hole is born), comma separated
//   at=<s,...>     the moments of the hold pictured (0 is always pictured first)                   (8,18)
//   after=<s,...>  and so long after it is let go                                                   (10,60)
//   views=<list>   g the play camera pitched up (up=), s from 600 m to the side, a from 300 m up looking down, w a
//                  level look from the ground at the aim
//   ahead=<m>      how far ahead the aim is (120)      air=1: the aim in the air, at the clouds' base that far on
//   rest=1         the stages of the simulation the sky does not read rest (a run in a third of the time)
//   rest=2         every stage but the clouds' own and the air's rests (the land and the powers' work on it stand still)
// Returns, a cast: at each picture the brush (strength, radius), the marks map's bounds (burnt, gathered), the hole;
// and whether the GPU reported an error.
const prm = new URLSearchParams(location.search);
const rows = (prm.get('fx') || 'gather').split(',').filter(Boolean);
const AT = (prm.get('at') || '8,18').split(',').filter(Boolean).map(Number), AFTER = (prm.get('after') || '10,60').split(',').filter(Boolean).map(Number);
const views = (prm.get('views') || 'g,s').split(',').filter(Boolean);
const frames = +(prm.get('frames') || 6), AHEAD = +(prm.get('ahead') || 120), AIR = prm.get('air') === '1', DRAW = +(prm.get('draw') || 6), UP = +(prm.get('up') || -0.16);
const P = g.powers, E = g.engine, out = { rows: {} };
const [sx, sz] = g.map.meta.start, yaw = (g.map.meta.startYaw || 0) + (+(prm.get('yaw') || 0));
const GRAVITY = 3;
const narrow = r => Math.log(r / 4) / Math.log(50 / 4);
const ahead = (d, side = 0) => [sx + Math.sin(yaw) * d + Math.cos(yaw) * side, sz - Math.cos(yaw) * d + Math.sin(yaw) * side];
const CASTS = { gather: { sel: GRAVITY, area: narrow(+(prm.get('r') || 40)) }, hole: { sel: GRAVITY, area: 0, hole: 1 } };
let steps = 0;
// (the marks' clock: the engine counts a frame's own seconds for each frame it draws, and this test draws one frame
// in `draw` steps of a thirtieth: so that the marks are stamped and healed at the game's pace, each drawn frame counts
// for all the steps since the last)
{ const ce = E._cloudEdits.bind(E); E._cloudEdits = (scene, u, wx, wz) => { const d = scene.world.dt; scene.world.dt = DRAW / 30; try { return ce(scene, u, wx, wz); } finally { scene.world.dt = d; } }; }
const T0 = performance.now();
if (prm.get('rest') === '1') for (const st of ['sand and snow', 'ground state', 'water depth', 'water flux', 'flowers', 'fine detail']) E.sim.off.add(st);
// (rest=2: every stage but the clouds' own and the air's rests: the marks and the cloud body are what is looked at)
if (prm.get('rest') === '2') { for (const st of E.sim.stages) if (!/cloud|seed|sky|air/i.test(st.name)) E.sim.off.add(st.name); out.on = E.sim.stages.filter(st => !E.sim.off.has(st.name)).map(st => st.name); }
// frames drawn with the powers standing still (the game's loop would let the cast go)
const drawn = async k => {
  const u = P.update; P.update = () => P.hint;
  const rc = g.world.sky.rainCall;
  try { await h.show(k); g.world.sky.rainCall = rc; } finally { P.update = u; }
};
const tick = async (input, aim) => {
  if (AIR) { const a = g.airPoint, [x, z] = ahead(AHEAD); a.on = true; a.cloud = true; a.x = x; a.z = z; a.y = (E.cloudBaseHere || E.cloudBase || 900) + 20; a.dist = AHEAD; }
  P.update(1 / 30, input, g.player, aim, g.camera.yaw, g.map.size, g.camera);
  input.cast.pressed = false; input.cast.released = false;
  const sk = g.world.sky; sk.rainCall = P.sky.rain; sk.rainX = P.sky.rainX; sk.rainZ = P.sky.rainZ; sk.rainRadius = P.sky.radius || 90;
  const hl = g.forced.hole || P.hole, wh = g.world.hole; wh[0] = hl.x; wh[1] = hl.z; wh[2] = hl.reach; wh[3] = hl.pull; wh[4] = hl.eventR; wh[5] = hl.y; wh[6] = Math.min(1, hl.age / 7.5); wh[7] = hl.deep;
  if (++steps % DRAW === 0) await drawn(1); else await h.run(1);
};
const state = () => {
  const B = P._sky && P.skyB && P.skyB[6] > 0 ? P.skyB : P.b, ed = E.cloudEdit;
  return { brush: [Math.round(B[0]), Math.round(B[1]), Math.round(B[2]), B[3], +B[6].toFixed(1), B[7]], sky: !!P._sky, marks: [+ed.bx.toFixed(3), +ed.by.toFixed(3)],
    hole: P.hole.on ? [Math.round(P.hole.x), Math.round(P.hole.z), +P.hole.pull.toFixed(2)] : 0, band: E.cloudBand ? Array.from(E.cloudBand).map(Math.round) : 0, secs: Math.round((performance.now() - T0) / 1000) };
};
const fly = (x, z, H, yw, pitch) => {
  h.look(x, z, yw, pitch, 6.2);
  g.player.y = g.map.solidAt(x, z) + H; g.player.vy = 0; g.player.onGround = false; g.player.flying = true;
  g.camera._fx = undefined; g.camera.update(1 / 30, 0, 0, g.player, innerWidth / innerHeight, (a, b) => g.map.solidAt(a, b));
};
const ground = pitch => { g.player.flying = false; h.look(sx, sz, yaw, pitch, 6.2); };
const pics = async (name, tag) => {
  if (views.includes('s')) { const [x, z] = ahead(AHEAD, 600); fly(x, z, 12, yaw - Math.PI / 2, -0.2); await drawn(frames); await h.shot(`${name}-s${tag}`); }
  if (views.includes('a')) { const [x, z] = ahead(AHEAD - 500); fly(x, z, 300, yaw, 0.45); await drawn(frames); await h.shot(`${name}-a${tag}`); }
  if (views.includes('w')) { ground(-0.02); await drawn(frames); await h.shot(`${name}-w${tag}`); }
  ground(UP);
  if (views.includes('g')) { await drawn(frames); await h.shot(`${name}-g${tag}`); }
  return state();
};
g.pause(true);
for (const name of rows) {
  const c = CASTS[name]; if (!c) { out.rows[name] = 'no such cast'; continue; }
  document.querySelector('#menu [data-act="reset"]').click(); g.pause(true);
  g.airPoint.on = false; await h.stand(sx, sz, yaw, UP, 6.2); await h.run(20); await drawn(4);
  const [ax, az] = ahead(AIR ? 60 : AHEAD), aim = { x: ax, y: g.map.solidAt(ax, az), z: az, hit: true };
  const r = out.rows[name] = {};
  r.t0 = await pics(name, '0');
  const input = { sel: c.sel, area: c.area, cast: { down: true, pressed: true, released: false, heldMs: 0, dx: 0, dy: 0, hasDir: false, mag: 1, peak: 1 } };
  let t = 0, held = 0;
  const hold = async () => { input.cast.heldMs = held; await tick(input, aim); held += 1000 / 30; };
  const free = async () => { input.cast.down = false; await tick(input, aim); };
  const letGo = async () => { input.cast.down = false; input.cast.released = true; input.cast.heldMs = held; await tick(input, aim); };
  if (c.hole) { for (let i = 0; i < 600 && !P.hole.on; i++) await hold(); r.born = +(held / 1000).toFixed(1); }
  for (const T of AT) { for (; t < T; t += 1 / 30) await hold(); r['at' + T] = await pics(name, String(T).replace('.', '_')); }
  await letGo();
  t = 0; for (const T of AFTER) { for (; t < T; t += 1 / 30) await free(); r['after' + T] = await pics(name, 'r' + String(T).replace('.', '_')); }
}
E.sim.off.clear(); out.secs = Math.round((performance.now() - T0) / 1000);
out.errors = g.gpu.errors; out.cloudBand = E.cloudBand; out.base = E.cloudBase; out.baseHere = E.cloudBaseHere;
return out;
